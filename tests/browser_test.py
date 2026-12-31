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
 const f=document.createElement('div');f.id='fakevideo';f.style.cssText='width:100%;height:100%;background:#345';el.replaceWith(f);
 setTimeout(()=>o.events.onReady({}),20);setInterval(()=>{if(this.s===1){this.t+=.1*this.r;if(this.t>=this.len())this.set(0)}},100)}
 len(){return this.id==='shortsong01'?4:200} set(s){this.s=s;this.o.events.onStateChange({data:s})}
 loadVideoById(id){this.id=id;this.t=0;this.calls.push(id);if(id==='blocked0001')setTimeout(()=>this.o.events.onError({data:150}),50);else setTimeout(()=>this.id===id&&this.set(1),50)}
 playVideo(){this.set(1)} pauseVideo(){this.set(2)} stopVideo(){this.s=5;this.id=null} seekTo(t){this.t=t}
 setVolume(v){this.vol=v} unMute(){} setPlaybackRate(r){this.r=r} getPlaybackRate(){return this.r} getDuration(){return this.id?this.len():0} getCurrentTime(){return this.t}}};
window.onYouTubeIframeAPIReady();"""

def rec(i, track, artist, first=8, **k):
    lines = [f'This is made up line {n} for {track}' for n in range(9)]
    lrc = '\n'.join(f'[00:{first + n * 3:02d}.00]{t}' for n, t in enumerate(lines)) + '\n[01:30.00]One more after the solo'
    return dict(id=i, name=track, trackName=track, artistName=artist, albumName='', duration=200, instrumental=False,
                hasWordSync=False, plainLyrics='\n'.join(lines), syncedLyrics=lrc, lyricsfile=None, **k)
RECS = [rec(1, 'Test Song', 'The Testers'), rec(2, 'Test Song', 'Other People'), rec(3, 'Short One', 'The Testers', 1)]
plain = rec(4, 'Untimed Tune', 'The Testers'); plain['syncedLyrics'] = None; RECS.append(plain)

TITLES = {'testsong001': 'The Testers - Test Song (Official Video)', 'shortsong01': 'The Testers - Short One',
          'blocked0001': 'The Testers - Blocked', 'nolyrics001': 'Nobody - Zzyzx Qwfp', 'untimed0001': 'The Testers - Untimed Tune',
          'xsssong0001': 'The Testers - <img src=x onerror=window.pwned=1> Test Song'}
TITLES['longname001'] = 'The Testers - ' + 'Extremely Long Name ' * 12
state = {'lrc_down': False, 'keys': []}
CORS = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*'}

def handler(route):
    u = urlparse(route.request.url); q = {k: v[0] for k, v in parse_qs(u.query).items()}
    def js(body, status=200): route.fulfill(status=status, headers=CORS, content_type='application/json', body=json.dumps(body))
    if u.path == '/iframe_api': return route.fulfill(content_type='text/javascript', body=FAKE_YT)
    if u.path == '/oembed':
        vid = parse_qs(urlparse(q['url']).query)['v'][0]
        return js({'title': TITLES[vid], 'author_name': 'The Testers'}) if vid in TITLES else js({}, 404)
    if u.netloc == 'lrclib.net':
        if state['lrc_down']: return route.abort()
        if '/get/' in u.path: return js(next(r for r in RECS if r['id'] == int(u.path.split('/')[-1])))
        text = ' '.join([q.get('track_name', ''), q.get('artist_name', ''), q.get('q', '')]).lower()
        return js([r for r in RECS if r['trackName'].lower() in text])
    if u.netloc == 'www.googleapis.com':
        if route.request.method == 'OPTIONS': return route.fulfill(status=204, headers=CORS)
        key = route.request.headers.get('x-goog-api-key'); state['keys'].append(key)
        if key != 'goodkey': return js({'error': {'message': 'API key not valid.', 'errors': [{'reason': 'badRequest'}]}}, 400)
        if u.path.endswith('/search'):
            state['q'] = q['q']
            return js({'items': [{'id': {'videoId': v}, 'snippet': {'title': t.replace('<', '&lt;'), 'channelTitle': 'The Testers'}} for v, t in TITLES.items()]})
        return js({'items': [{'id': v, 'contentDetails': {'duration': 'PT3M20S'}} for v in TITLES]})
    if 'ytimg' in u.netloc:
        return route.fulfill(content_type='image/svg+xml', body='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"><rect width="16" height="9" fill="#678"/></svg>')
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
    def link(v): page.fill('#q', f'https://youtu.be/{v}'); page.press('#q', 'Enter')
    def until(expr, timeout=8000):  # wait_for_function needs eval, which the app's security policy forbids
        for _ in range(timeout // 50):
            if page.evaluate(f'(()=>{{const fake=window.fake;return !!({expr})}})()'): return
            page.wait_for_timeout(50)
        raise AssertionError(f'never became true: {expr}')
    fake = lambda expr: page.evaluate(f'window.fake.{expr}')
    page.goto(URL); expect(page.get_by_text('Who’s up first?')).to_be_visible(); shot('1-start'); ok('opens clean')

    page.fill('#q', 'abba')
    with ctx.expect_page() as pop: page.press('#q', 'Enter')
    assert 'search_query=abba' in pop.value.url; pop.value.close()
    expect(page.get_by_text('YouTube opened in a new tab')).to_be_visible(); ok('without a key, search opens YouTube')

    page.fill('#singer', 'Sam'); link('testsong001')
    btn('Add to queue').click(); expect(page.locator('#queueCount')).to_have_text('1')
    expect(page.locator('#card')).to_contain_text('Sam, you’re up'); expect(page.locator('#card .big')).to_have_text('Test Song'); shot('2-upnext')
    btn('Start singing').click()
    until('window.fake?.s===1'); expect(page.locator('.lyrics')).to_contain_text('made up line 0'); ok('queued song plays with lyrics')
    fake('seekTo(6)'); page.wait_for_selector('.dots:not([hidden])'); ok('count-in before the first line')
    fake('seekTo(12)'); page.wait_for_timeout(500)
    ps = page.eval_on_selector_all('.lyrics .w', "e=>e.map(x=>parseFloat(x.style.getPropertyValue('--p')))")
    assert ps[0] == 100 and ps[-1] == 0 and any(0 < x for x in ps) and ps == sorted(ps, reverse=True), ps; shot('3-singing'); ok('words fill left to right')
    over = page.evaluate("(()=>{const l=document.querySelector('.lyrics');return [l.scrollWidth-l.clientWidth,l.scrollHeight-l.clientHeight]})()")
    assert max(over) <= 1, over; ok('lyrics fit the strip')
    v, l = page.locator('#video').bounding_box(), page.locator('#lyrics').bounding_box()
    assert v['y'] + v['height'] <= l['y'] + 1 and abs(v['width'] / v['height'] - 16 / 9) < .02; ok('video is 16:9 and never covered')
    fake('seekTo(50)'); expect(page.locator('.break')).to_contain_text('Singing starts in'); ok('instrumental break countdown')

    page.locator('#play').click(); assert fake('s') == 2; expect(page.locator('#play')).to_have_text('Play')
    page.evaluate('document.activeElement.blur()')
    page.keyboard.press('Space'); assert fake('s') == 1
    t = fake('t'); page.keyboard.press('ArrowRight'); assert fake('t') > t + 4; ok('pause and keyboard shortcuts')
    page.select_option('#tempo', '1.25'); assert fake('r') == 1.25; page.select_option('#tempo', '1')
    page.evaluate("(()=>{const v=document.querySelector('#volume');v.value=40;v.dispatchEvent(new Event('input'))})()"); assert fake('vol') == 40; ok('speed and volume')
    page.evaluate("(()=>{const v=document.querySelector('#seek');v.value=500;v.dispatchEvent(new Event('input'));v.dispatchEvent(new Event('change'))})()"); assert abs(fake('t') - 100) < 1; ok('seek bar')

    fake('seekTo(30)'); page.locator('#openLyrics').click(); expect(page.locator('#versions button')).to_have_count(2)
    btn('Show later').click(); expect(page.locator('#offset')).to_have_text('0.25s later'); btn('Reset').click()
    page.locator('#lineList button').nth(1).click()
    page.wait_for_timeout(200); expect(page.locator('#lineList button.on')).to_contain_text('line 1'); shot('4-fix'); ok('clicking a line re-times the lyrics')
    page.locator('#versions button').nth(1).click(); expect(page.locator('#versions button').nth(1)).to_have_attribute('aria-pressed', 'true')
    page.get_by_text('Paste your own lyrics').click(); page.fill('#ownText', '[00:01.00]My own words\n[00:05.00]Second'); btn('Use these lyrics').click()
    page.locator('#lyricsDlg [data-close]').click(); fake('seekTo(2)'); expect(page.locator('.lyrics')).to_contain_text('My own words'); ok('swap or paste lyrics')

    for v in ('shortsong01', 'untimed0001', 'nolyrics001'): link(v); until(f"document.querySelector('.song .name')?.textContent==={json.dumps(TITLES[v])}"); btn('Add to queue').click()
    page.get_by_role('tab', name='Queue').click(); expect(page.locator('.song')).to_have_count(3)
    page.get_by_role('button', name='Move Untimed Tune up').click(); expect(page.locator('.song .name').first).to_contain_text('Untimed')
    page.get_by_role('button', name='Move Untimed Tune down').click()
    page.get_by_label('Singer for Untimed Tune').fill('Kim'); page.get_by_label('Singer for Untimed Tune').press('Tab'); expect(page.get_by_label('Singer for Untimed Tune')).to_have_value('Kim'); shot('5-queue'); ok('reorder and rename singers')
    page.reload(); page.wait_for_selector('.song'); expect(page.locator('.song')).to_have_count(4); ok('queue survives a reload, current song included')
    btn('Start singing').click(); until('window.fake?.s===1'); expect(page.locator('.lyrics')).to_contain_text('own words'); ok('fixed lyrics are remembered')
    page.locator('#skip').click(); until("fake.id==='shortsong01'")
    expect(page.locator('#left')).to_contain_text('Starts in', timeout=9000); expect(page.locator('.lyrics .line')).to_have_count(0); ok('song ends, next singer announced')
    until("fake.id==='untimed0001'", timeout=14000); expect(page.locator('.lyrics')).to_contain_text('have no timing'); ok('next song starts by itself, untimed lyrics scroll')
    page.locator('#skip').click(); expect(page.locator('.lyrics')).to_contain_text('No lyrics found'); ok('no lyrics is explained')
    page.get_by_role('tab', name='Sung before').click(); expect(page.locator('.song')).to_have_count(1); expect(page.locator('.song')).to_contain_text('Sung once'); ok('sung songs are kept')
    page.locator('#skip').click(); expect(page.get_by_text('Who’s up first?')).to_be_visible()

    link('blocked0001'); btn('Play now').click(); expect(page.get_by_text('This one won’t play')).to_be_visible(); shot('6-blocked')
    expect(page.locator('#play')).to_be_disabled(); ok('blocked video explained')
    link('longname001'); expect(page.locator('.song')).to_have_count(1); btn('Play now').click(); page.wait_for_timeout(300)
    for sel in ('#full', '#seek', '#lyrics'):
        r = page.locator(sel).bounding_box(); assert r['x'] + r['width'] <= 1366, sel
    ok('a very long title keeps every button on screen')
    link('missing0001'); expect(page.get_by_text('no video at that link')).to_be_visible(); ok('bad link explained')
    state['lrc_down'] = True; link('xsssong0001'); btn('Play now').click(); expect(btn('Try again')).to_be_visible(timeout=20000)
    state['lrc_down'] = False; btn('Try again').click(); expect(page.locator('.lyrics')).not_to_contain_text('didn’t answer'); assert not page.evaluate('window.pwned'); ok('lyrics outage recovers, titles are safe')

    page.locator('#openSettings').click(); shot('7-settings'); page.fill('#key', 'bad'); btn('Save settings').click()
    page.fill('#q', 'test'); page.press('#q', 'Enter'); expect(page.get_by_text('didn’t accept your search key')).to_be_visible()
    page.locator('#openSettings').click(); page.fill('#key', 'goodkey'); btn('Save settings').click()
    page.press('#q', 'Enter'); expect(page.locator('.song')).to_have_count(7); expect(page.locator('.song').first).to_contain_text('3:20')
    page.get_by_text('No vocals').click(); page.wait_for_timeout(300); assert state['q'] == 'test karaoke'; shot('8-results'); ok('search inside the app, music video or no vocals')

    link('testsong001'); until("document.querySelectorAll('.song').length===1"); btn('Play now').click(); until("fake.id==='testsong001'&&fake.s===1")
    link('shortsong01'); until("document.querySelector('.song .name')?.textContent.includes('Short')"); btn('Play now').click(); page.wait_for_timeout(700)
    expect(page.locator('.lyrics')).to_contain_text('Short One'); ok('switching fast keeps the right lyrics')
    link('testsong001'); until("document.querySelector('.song .name')?.textContent.includes('Test Song')"); btn('Play now').click(); page.evaluate('localStorage.removeItem("karaoke-box:songs")')
    until("fake.id==='testsong001'&&fake.s===1"); page.locator('#full').click(); page.wait_for_timeout(300); fake('seekTo(4)'); page.wait_for_timeout(300)
    assert page.evaluate('!!document.fullscreenElement'); shot('9-full'); page.keyboard.press('f'); until('!document.fullscreenElement'); ok('full screen')
    for w, hh in ((1024, 600), (1920, 1080), (600, 900)):
        page.set_viewport_size({'width': w, 'height': hh}); page.wait_for_timeout(150)
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'), (w, hh)
        assert page.evaluate("(()=>{const l=document.querySelector('.lyrics');return l.scrollWidth<=l.clientWidth+1&&l.scrollHeight<=l.clientHeight+1})()"), (w, hh)
        shot(f'w{w}')
    ok('fits small and large screens')
    assert not errors, errors; ok('no errors in the console')
    b.close()
print(f'{passed} checks passed')
