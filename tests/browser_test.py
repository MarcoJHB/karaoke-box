"""Runs the whole app in Chromium against a simulated YouTube and LRCLIB.
   python3 tests/browser_test.py [folder for screenshots]"""
import functools, http.server, json, pathlib, sys, threading
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright, expect

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{srv.server_port}/'

FAKE_YT = """
window.YT={Player:class{constructor(el,o){this.o=o;this.t=0;this.r=1;this.s=-1;window.fake=this;this.calls=[];
 const f=document.createElement('div');f.id='fakevideo';f.style.cssText='width:100%;height:100%;background:linear-gradient(135deg,#d8b48a,#557)';el.replaceWith(f);
 setTimeout(()=>o.events.onReady({}),20);setInterval(()=>{if(this.s===1){this.t+=.1*this.r;if(this.t>=this.len())this.set(0)}},100)}
 len(){return this.id==='shortsong01'?4:200} set(s){this.s=s;this.o.events.onStateChange({data:s})}
 loadVideoById(id){this.id=id;this.t=0;this.calls.push(id);if(id==='blocked0001')setTimeout(()=>this.o.events.onError({data:150}),50);else setTimeout(()=>this.id===id&&this.set(1),50)}
 playVideo(){this.set(1)} pauseVideo(){this.set(2)} stopVideo(){this.s=5;this.id=null} seekTo(t){this.t=t}
 setVolume(v){this.vol=v} unMute(){} setPlaybackRate(r){this.r=r} getPlaybackRate(){return this.r} getDuration(){return this.id?this.len():0} getCurrentTime(){return this.t}}};
window.onYouTubeIframeAPIReady();"""

def rec(i, track, artist, first=8, **k):
    lines = [f'Made up line {n} for {track}' for n in range(9)]
    lrc = '\n'.join(f'[00:{first + n * 3:02d}.00]{t}' for n, t in enumerate(lines)) + '\n[01:30.00]One more after the solo'
    return {**dict(id=i, name=track, trackName=track, artistName=artist, albumName='', duration=200, instrumental=False,
                hasWordSync=False, plainLyrics='\n'.join(lines), syncedLyrics=lrc, lyricsfile=None), **k}
RECS = [rec(1, 'Test Song', 'The Testers'), rec(2, 'Test Song', 'Other People'), rec(3, 'Short One', 'The Testers', 1, duration=4, syncedLyrics='[00:01.00]Made up Short One'),
        rec(4, 'Untimed Tune', 'The Testers', syncedLyrics=None), rec(5, 'Intro Known', 'The Testers', duration=180), rec(6, 'Intro Unknown', 'The Testers', duration=180)]
TITLES = {'testsong001': 'The Testers - Test Song (Official Video)', 'shortsong01': 'The Testers - Short One',
          'blocked0001': 'The Testers - Blocked', 'nolyrics001': 'Nobody - Zzyzx Qwfp', 'untimed0001': 'The Testers - Untimed Tune',
          'introknown1': 'The Testers - Intro Known', 'introunkno1': 'The Testers - Intro Unknown', 'karaoke0001': 'Test Song karaoke The Testers',
          'xsssong0001': 'The Testers - <img src=x onerror=window.pwned=1> Test Song', 'longname001': 'The Testers - ' + 'Extremely Long Name ' * 12}
CATALOG = {'Test Song': 'testsong001', 'Short One': 'shortsong01', 'Untimed Tune': 'untimed0001', 'Intro Known': 'introknown1', 'Intro Unknown': 'introunkno1', 'Obscure Song': None}
state = {'lrc_down': False, 'itunes_down': False, 'searches': [], 'yt': []}
CORS = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*'}

def handler(route):
    u = urlparse(route.request.url); q = {k: v[0] for k, v in parse_qs(u.query).items()}
    def js(body, status=200): route.fulfill(status=status, headers=CORS, content_type='application/json', body=json.dumps(body))
    if u.path == '/iframe_api': return route.fulfill(content_type='text/javascript', body=FAKE_YT)
    if u.path == '/oembed':
        vid = parse_qs(urlparse(q['url']).query)['v'][0]
        return js({'title': TITLES[vid], 'author_name': 'The Testers'}) if vid in TITLES else js({}, 404)
    if u.netloc == 'itunes.apple.com':
        state['searches'].append(q['term'])
        if state['itunes_down']: return js({}, 403)
        return js({'results': [{'trackName': t, 'artistName': 'The Testers', 'trackTimeMillis': 200000, 'artworkUrl100': 'https://is1-ssl.mzstatic.com/a/100x100bb.jpg'} for t in CATALOG if q['term'].lower() in f'{t} the testers'.lower()]})
    if u.netloc == 'www.theaudiodb.com':
        v = CATALOG.get(q['t']); return js({'track': [{'strTrack': q['t'], 'strMusicVid': f'https://www.youtube.com/watch?v={v}'}] if v and q['t'] != 'Untimed Tune' else None})
    if u.netloc == 'www.wikidata.org':
        hit = 'Untimed' in q.get('srsearch', '')
        return js({'query': {'search': [{'title': 'Q1'}] if hit else []}} if q['action'] == 'query' else {'entities': {'Q1': {'claims': {'P1651': [{'mainsnak': {'datavalue': {'value': 'untimed0001'}}}]}}}})
    if u.netloc == 'sponsor.ajay.app':
        return js([{'segment': [0, 15], 'videoDuration': 200}, {'segment': [195, 200], 'videoDuration': 200}]) if q['videoID'] == 'introknown1' else js('Not Found', 404)
    if u.netloc == 'lrclib.net':
        if state['lrc_down']: return route.abort()
        if '/get/' in u.path: return js(next(r for r in RECS if r['id'] == int(u.path.split('/')[-1])))
        text = ' '.join([q.get('track_name', ''), q.get('artist_name', ''), q.get('q', '')]).lower()
        return js([r for r in RECS if r['trackName'].lower() in text])
    if u.netloc == 'www.googleapis.com':
        if route.request.method == 'OPTIONS': return route.fulfill(status=204, headers=CORS)
        if route.request.headers.get('x-goog-api-key') != 'goodkey': return js({'error': {'message': 'API key not valid.', 'errors': [{'reason': 'badRequest'}]}}, 400)
        if u.path.endswith('/search'):
            state['yt'].append(q['q'])
            ids = ['karaoke0001'] if 'karaoke' in q['q'] else list(TITLES)
            return js({'items': [{'id': {'videoId': v}, 'snippet': {'title': TITLES[v].replace('<', '&lt;'), 'channelTitle': 'The Testers'}} for v in ids]})
        return js({'items': [{'id': v, 'contentDetails': {'duration': 'PT3M20S'}} for v in TITLES]})
    if 'ytimg' in u.netloc or 'mzstatic' in u.netloc:
        return route.fulfill(content_type='image/svg+xml', body='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><rect width="9" height="9" fill="#a4c"/></svg>')
    if u.netloc == 'www.youtube.com': return route.fulfill(content_type='text/html', body='yt')
    route.abort()

passed = 0
def ok(name):
    global passed; passed += 1; print('ok  ', name)

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1366, 'height': 680})
    ctx.route(lambda u: not u.startswith(URL), handler)
    page = ctx.new_page(); errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'ERR_FAILED' not in m.text and 'status of 4' not in m.text else None)
    shot = lambda n: SHOTS and page.screenshot(path=str(SHOTS / f'{n}.png'))
    btn = lambda n, **k: page.get_by_role('button', name=n, exact=True, **k)
    def until(expr, timeout=8000):  # wait_for_function needs eval, which the app's security policy forbids
        for _ in range(timeout // 50):
            if page.evaluate(f'(()=>{{const fake=window.fake;return !!({expr})}})()'): return
            page.wait_for_timeout(50)
        raise AssertionError(f'never became true: {expr}')
    fake = lambda expr: page.evaluate(f'window.fake.{expr}')
    ly = page.locator('#lyrics')
    def find(text, n=1):
        page.fill('#q', text); expect(page.locator('#list .song')).to_have_count(n)
    def play_now(name): page.get_by_role('button', name=f'Play {name} now', exact=True).click()
    def queue_up(name): page.get_by_role('button', name=f'Add to queue: {name}', exact=True).click()
    def playing(vid): until(f"fake&&fake.id==='{vid}'&&fake.s===1")
    def seek(t): fake(f'seekTo({t})'); page.wait_for_timeout(250)
    def link(v):
        page.fill('#q', f'https://youtu.be/{v}'); until(f"document.querySelector('#list .name')?.textContent==={json.dumps(TITLES[v])}")
    page.goto(URL); expect(page.get_by_text('Who’s up first?')).to_be_visible(); shot('1-start'); ok('opens clean')

    old = (ROOT / 'index.html').read_text().replace('id="sooner"', 'id="gone"').replace('name="build"', 'name="older"')
    p2 = ctx.new_page(); served = []
    p2.route(URL, lambda r: (served.append(1), r.fulfill(content_type='text/html', body=old) if len(served) == 1 else r.continue_()))
    p2.goto(URL); expect(p2.locator('#sooner')).to_be_visible(); expect(p2.get_by_text('Who’s up first?')).to_be_visible(); p2.close(); ok('an outdated page refreshes itself')
    tabs = len(ctx.pages)
    page.locator('#q').press_sequentially('testers', delay=40); expect(page.locator('#list .song')).to_have_count(6); shot('2-search')
    assert state['searches'] == ['testers'] and len(ctx.pages) == tabs, state['searches']; ok('results appear while typing, with no new tab')
    state['itunes_down'] = True; find('test song', 2); state['itunes_down'] = False; ok('search still works when Apple is busy')

    page.fill('#singer', 'Sam'); find('test so'); queue_up('Test Song')
    expect(page.locator('#card')).to_contain_text('Sam, you’re up'); expect(page.locator('#card .big')).to_have_text('Test Song'); shot('3-upnext')
    btn('Start singing').click(); playing('testsong001'); seek(8.2); expect(ly).to_contain_text('Made up line 0'); ok('the video is found and plays with lyrics')
    seek(6); expect(page.locator('.dots')).to_be_visible(); ok('count-in before the first line')
    seek(12); ps = page.eval_on_selector_all('#lyrics .w', "e=>e.map(x=>parseFloat(x.style.getPropertyValue('--p')))")
    assert ps == sorted(ps, reverse=True) and ps[0] == 100 and ps[-1] < 100, ps
    expect(page.locator('#lyrics .next')).to_contain_text('line 2'); shot('4-singing'); ok('words fill left to right, next line underneath')
    v, l, st = (page.locator(x).bounding_box() for x in ('#video', '#lyrics .line >> nth=0', '#stage'))
    assert v['x'] <= l['x'] and l['y'] > v['y'] + v['height'] / 2 and l['y'] + l['height'] < v['y'] + v['height']; ok('lyrics sit on the video like subtitles')
    assert abs(v['width'] / v['height'] - 16 / 9) < .02 and (v['height'] > st['height'] - 2 or v['width'] > st['width'] - 2), (v, st); ok('video fills its space')
    seek(50); expect(ly).to_contain_text('Singing starts in 40'); btn('Skip ahead').click(); page.wait_for_timeout(200); assert 84 < fake('t') < 87; ok('solo countdown and skip')

    btn('Pause').click(); assert fake('s') == 2; expect(page.locator('#paused')).to_be_visible(); expect(page.locator('#fakevideo')).to_be_hidden(); shot('4b-paused')
    btn('Keep singing').click(); assert fake('s') == 1; expect(page.locator('#paused')).to_be_hidden(); page.wait_for_timeout(200)
    assert page.evaluate("getComputedStyle(document.querySelector('#fakevideo')).pointerEvents") == 'none'
    page.locator('#video').click(position={'x': 300, 'y': 60}); until('fake.s===2'); btn('Keep singing').click(); ok('YouTube buttons stay hidden, clicking the video pauses')
    page.evaluate("window.fake.getCurrentTime=()=>50"); page.wait_for_timeout(1300); assert page.evaluate("getComputedStyle(document.querySelector('#fakevideo')).pointerEvents") == 'auto'; page.evaluate("delete window.fake.getCurrentTime"); ok('during an ad the mouse reaches YouTube')
    btn('Pause').click(); assert fake('s') == 2
    page.evaluate('document.activeElement.blur()'); page.keyboard.press('Space'); assert fake('s') == 1
    t = fake('t'); page.keyboard.press('ArrowRight'); assert fake('t') > t + 4
    page.keyboard.press('c'); seek(12); expect(ly).to_have_text(''); page.keyboard.press('c'); expect(ly).to_contain_text('line 1')
    page.evaluate('document.activeElement.blur()'); [page.keyboard.press('ArrowDown') for _ in range(4)]; assert page.evaluate("JSON.parse(localStorage['karaoke-box:songs']).testsong001.offset") == 1; btn('Lyrics sooner').click(click_count=1); assert page.evaluate("JSON.parse(localStorage['karaoke-box:songs']).testsong001.offset") == .75; page.evaluate('document.activeElement.blur()'); page.keyboard.press('ArrowUp'); page.keyboard.press('ArrowUp'); page.keyboard.press('ArrowUp'); ok('pause and keyboard shortcuts')
    page.evaluate("(()=>{const v=document.querySelector('#volume');v.value=40;v.dispatchEvent(new Event('input'))})()"); assert fake('vol') == 40
    page.evaluate("(()=>{const v=document.querySelector('#seek');v.value=500;v.dispatchEvent(new Event('input'));v.dispatchEvent(new Event('change'))})()"); assert abs(fake('t') - 100) < 1; ok('volume and seek')

    find('intro known'); play_now('Intro Known'); playing('introknown1'); page.wait_for_timeout(500)
    seek(8.5); expect(page.locator('#lyrics .line')).to_have_count(0); expect(ly).to_contain_text('Singing starts in')
    seek(23.3); expect(page.locator('#lyrics .line').first).to_contain_text('line 0'); ps = page.locator('#lyrics .w').first.evaluate("e=>parseFloat(e.style.getPropertyValue('--p'))"); assert ps > 0; ok('known intro: lyrics wait for the music')
    find('intro unknown'); play_now('Intro Unknown'); playing('introunkno1'); page.wait_for_timeout(500)
    seek(9); expect(ly).to_contain_text('Click the line as you hear it'); expect(page.locator('.choice')).to_have_count(4); shot('5-ask')
    seek(20); page.locator('.choice', has_text='line 1').click(); expect(ly).not_to_contain_text('Click the line'); page.wait_for_timeout(200)
    expect(page.locator('#lyrics .line').first).to_contain_text('line 1'); ok('different cut: click the line you hear and it lines up')
    page.locator('#restart').click(); page.wait_for_timeout(200); seek(17.2); expect(page.locator('#lyrics .line').first).to_contain_text('line 0'); ok('the click is remembered')
    page.locator('#openLyrics').click(); btn('Automatic').click(); page.locator('#lyricsDlg [data-close]').click(); seek(11); expect(page.locator('.choice')).to_have_count(4)
    page.evaluate('document.activeElement.blur()'); page.keyboard.press('s'); expect(page.locator('#lyrics .line').first).to_contain_text('line 0'); ok('S picks the first line')

    find('test so'); play_now('Test Song'); playing('testsong001'); seek(30)
    page.locator('#openLyrics').click(); expect(page.locator('#versions button')).to_have_count(2)
    btn('Later').click(); expect(page.locator('#offset')).to_have_text('0.25s later'); btn('Automatic').click(); expect(page.locator('#offset')).to_have_text('Automatic')
    page.locator('#lineList button').nth(1).click(); page.wait_for_timeout(200); expect(page.locator('#lineList button.on')).to_contain_text('line 1'); shot('6-fix'); ok('clicking a line re-times the lyrics')
    page.locator('#versions button').nth(1).click(); expect(page.locator('#versions button').nth(1)).to_have_attribute('aria-pressed', 'true')
    page.get_by_text('Paste your own lyrics').click(); page.fill('#ownText', '[00:01.00]My own words\n[00:05.00]Second'); btn('Use these lyrics').click()
    page.locator('#lyricsDlg [data-close]').click(); seek(2); expect(ly).to_contain_text('My own words'); ok('swap or paste lyrics')

    find('testers', 6); queue_up('Short One'); queue_up('Untimed Tune'); link('nolyrics001'); page.get_by_role('button', name='Add to queue').click()
    page.get_by_role('tab', name='Queue').click(); expect(page.locator('.song')).to_have_count(3)
    page.get_by_role('button', name='Move up: Untimed Tune').click(); expect(page.locator('.song .name').first).to_contain_text('Untimed'); page.get_by_role('button', name='Move down: Untimed Tune').click()
    page.get_by_label('Singer for Untimed Tune').fill('Kim'); page.get_by_label('Singer for Untimed Tune').press('Tab'); shot('7-queue'); ok('reorder and rename singers')
    page.reload(); expect(page.locator('.song')).to_have_count(4); expect(page.get_by_label('Singer for Untimed Tune')).to_have_value('Kim'); ok('queue survives a reload, current song included')
    btn('Start singing').click(); playing('testsong001'); seek(2); expect(ly).to_contain_text('own words'); ok('fixed lyrics are remembered')
    btn('Next song').click(); until("fake.id==='shortsong01'"); expect(page.locator('#left')).to_contain_text('Starts in', timeout=9000); ok('song ends, next singer announced')
    until("fake.id==='untimed0001'", 14000); expect(ly).to_contain_text('No timing for these'); ok('next song starts by itself, untimed lyrics scroll')
    btn('Next song').click(); expect(ly).to_contain_text('No lyrics found'); ok('no lyrics is explained')
    page.get_by_role('tab', name='Sung before').click(); expect(page.locator('.song')).to_have_count(1); expect(page.locator('.song')).to_contain_text('sung once'); ok('sung songs are kept')
    btn('Next song').click(); expect(page.get_by_text('Who’s up first?')).to_be_visible()

    link('blocked0001'); page.locator('.art').click(); expect(page.get_by_text('This video won’t play')).to_be_visible(); ok('blocked video explained')
    page.fill('#q', 'https://youtu.be/missing0001'); expect(page.get_by_text('no video at that link')).to_be_visible(); ok('bad link explained')
    find('obscure'); play_now('Obscure Song'); expect(page.get_by_text('No video found')).to_be_visible(); shot('8-novideo')
    page.locator('#card input').fill('https://youtu.be/testsong001'); btn('Use link').click(); playing('testsong001'); ok('no video found: paste a link and it plays')
    find('obscure'); play_now('Obscure Song'); playing('testsong001'); ok('and that choice is remembered')
    page.evaluate("localStorage.removeItem('karaoke-box:videos')")
    state['lrc_down'] = True; link('xsssong0001'); page.locator('.art').click(); expect(btn('Try again')).to_be_visible(timeout=20000)
    state['lrc_down'] = False; btn('Try again').click(); expect(ly).not_to_contain_text('didn’t answer'); assert not page.evaluate('window.pwned'); ok('lyrics outage recovers, titles are safe')
    link('longname001'); page.locator('.art').click(); page.wait_for_timeout(300)
    for sel in ('#full', '#seek', '#stage'):
        r = page.locator(sel).bounding_box(); assert r['x'] + r['width'] <= 1366, sel
    ok('a very long title keeps every button on screen')

    page.get_by_text('No vocals', exact=True).click(); expect(page.locator('#settingsDlg')).to_be_visible(); shot('9-settings')
    page.fill('#key', 'goodkey'); btn('Save').click()
    page.locator('#openSettings').click(); assert page.input_value('#key') == '' and 'goodkey' not in page.content(); btn('Save').click(); assert page.evaluate("JSON.parse(localStorage['karaoke-box:settings']).key") == 'goodkey'; ok('a saved key is never shown again')
    find('test so'); page.get_by_text('No vocals', exact=True).click(); play_now('Test Song'); playing('karaoke0001'); seek(9); expect(page.locator('#lyrics .line')).to_have_count(0); ok('no vocals finds a karaoke video and leaves its own lyrics alone')
    page.get_by_text('Music video', exact=True).click(); find('test so'); play_now('Test Song'); playing('testsong001'); expect(btn('Vocals')).to_have_attribute('aria-pressed', 'true')
    btn('Vocals').click(); playing('karaoke0001'); expect(btn('Vocals')).to_have_attribute('aria-pressed', 'false'); page.evaluate('document.activeElement.blur()'); page.keyboard.press('v'); playing('testsong001'); expect(btn('Vocals')).to_have_attribute('aria-pressed', 'true'); ok('vocals off swaps to a karaoke version, and back')
    find('obscure'); play_now('Obscure Song'); until("fake.s===1&&fake.id!=='karaoke0001'"); assert any('Obscure Song' in x for x in state['yt']); ok('with a key, any song is searched on YouTube')

    while page.locator('#queueCount').inner_text(): btn('Next song').click(); page.wait_for_timeout(200)
    btn('Next song').click(); expect(page.get_by_text('Who’s up first?')).to_be_visible()
    sh = btn('Shuffle popular songs'); expect(sh).to_have_attribute('aria-pressed', 'false'); sh.click(); until('fake.s===1'); one = fake('id'); expect(sh).to_have_attribute('aria-pressed', 'true'); assert one not in TITLES; shot('12-shuffle')
    fake('seekTo(199.9)'); until(f"fake.id&&fake.id!=='{one}'&&fake.s===1"); two = fake('id'); btn('Next song').click(); until(f"fake.id&&fake.id!=='{two}'&&fake.s===1"); ok('shuffle keeps random hits coming')
    find('test so'); queue_up('Test Song'); fake('seekTo(199.9)'); expect(page.locator('#left')).to_contain_text('Starts in'); btn('Next song').click(); playing('testsong001'); ok('the queue goes before shuffle')
    fake('o.events.onError({data:150})'); expect(page.get_by_text('This video won’t play')).to_be_visible(); btn('Next song').click(); until("fake.s===1&&fake.id!=='testsong001'"); bad = fake('id'); fake('o.events.onError({data:150})'); until(f"fake.s===1&&fake.id!=='{bad}'"); ok('a shuffled song that won’t play is skipped')
    sh.click(); expect(sh).to_have_attribute('aria-pressed', 'false'); fake('seekTo(199.9)'); expect(page.get_by_text('Who’s up first?')).to_be_visible(); ok('shuffle off stops after the song')
    find('testers', 6); play_now('Test Song'); play_now('Short One'); page.wait_for_timeout(900); assert fake('id') in ('shortsong01', None); assert 'Test Song' not in ly.inner_text(); ok('switching fast keeps the right song')
    page.evaluate("localStorage.removeItem('karaoke-box:songs')"); page.reload(); find('testers', 6); play_now('Test Song'); playing('testsong001')
    page.locator('#full').click(); page.wait_for_timeout(300); page.mouse.move(700, 300); seek(12); page.wait_for_timeout(2700); assert page.evaluate('!!document.fullscreenElement'); shot('10-full')
    v = page.locator('#video').bounding_box(); assert v['height'] > 670 or v['width'] > 1360, v
    page.evaluate('document.activeElement.blur()'); page.keyboard.press('f'); until('!document.fullscreenElement'); ok('full screen is all video')
    page.locator('#openSettings').click(); page.locator('#under').check(); btn('Save').click(); seek(12)
    v, l = page.locator('#video').bounding_box(), page.locator('#lyrics .line').first.bounding_box(); assert l['y'] >= v['y'] + v['height'] - 1; shot('11-under'); ok('lyrics can go under the video instead')
    page.locator('#openSettings').click(); page.locator('#under').uncheck(); btn('Save').click()
    for w, hh in ((1024, 600), (1280, 551), (1920, 1080), (600, 900)):
        page.set_viewport_size({'width': w, 'height': hh}); page.wait_for_timeout(200); seek(12)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'), (w, hh)
        assert page.evaluate("[...document.querySelectorAll('#lyrics .line')].every(l=>l.scrollWidth<=l.clientWidth+1)"), (w, hh)
        shot(f'w{w}')
    ok('fits small and large screens')
    evil = ctx.new_page(); evil.route('**/evil.html', lambda r: r.fulfill(content_type='text/html', body=f'<iframe src="{URL}"></iframe>')); evil.goto(URL + 'evil.html'); evil.wait_for_timeout(800); assert evil.frames[1].locator('body').inner_text().strip() == ''; evil.close(); ok('other sites cannot embed the app')
    assert not errors, errors; ok('no errors in the console')
    b.close()
print(f'{passed} checks passed')
