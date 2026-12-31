"""A full game: one laptop, two phones, real peer connections through a local PeerJS server, simulated YouTube.
   python3 tests/game_browser_test.py [folder for screenshots]   (needs: npm i peer aedes ws)"""
import functools, http.server, os, pathlib, subprocess, sys, threading, time, json, re
from playwright.sync_api import sync_playwright, expect
ROOT = pathlib.Path(__file__).resolve().parent.parent
SHOTS = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
PORT = 9100 + os.getpid() % 800
broker = subprocess.Popen(['npx', 'peerjs', '--port', str(PORT), '--host', '127.0.0.1'], cwd=os.environ.get('PEER_DIR', str(ROOT)), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
RELAY = PORT + 1000
relay = subprocess.Popen(['node', '-e', f"const {{Aedes}}=require('aedes');const ws=require('ws');const http=require('http');const go=a=>{{const s=http.createServer();new ws.WebSocketServer({{server:s,handleProtocols:()=>'mqtt'}}).on('connection',c=>a.handle(ws.createWebSocketStream(c)));s.listen({RELAY},'127.0.0.1')}};Aedes.createBroker?Aedes.createBroker().then(go):go(new Aedes())"], cwd=os.environ.get('PEER_DIR', str(ROOT)))
time.sleep(2.5)
BASE = f'http://127.0.0.1:{srv.server_port}/'
FAKE_YT = re.search(r'FAKE_YT = """(.*?)"""', (ROOT / 'tests/browser_test.py').read_text(), re.S).group(1).replace('loadVideoById(id){this.id=id;this.t=0;', 'loadVideoById(o){const id=o.videoId||o;this.id=id;this.t=o.startSeconds||0;this.from=this.t;')
YEARS = [1961 + i * 5 for i in range(13)]
SONGS = [[f'Artist {i} {n}', f'Tune {i} {n}', y + n % 3, f'song{i:03d}{n:04d}'] for i, y in enumerate(YEARS) for n in range(6)]
SONGS[0] = ['Artist 0 0', 'Tune 0 0', 1961, 'blocked0001']
passed = 0
def ok(n):
    global passed; passed += 1; print('ok  ', n)
def route(ctx):
    def handle(r):
        u = r.request.url
        if u.startswith(BASE):
            path = u[len(BASE):].split('?')[0]
            if path in ('', 'play.html'): return r.fulfill(content_type='text/html', body=(ROOT / (path or 'index.html')).read_text().replace("connect-src 'self'", f"connect-src 'self' http://127.0.0.1:{PORT} ws://127.0.0.1:{PORT} ws://127.0.0.1:{RELAY}"))
            if path == 'js/songs.js': return r.fulfill(content_type='text/javascript', body=f'export const SONGS={json.dumps(SONGS)}.map(([artist,title,year,id])=>({{artist,title,year,id}}));')
            return r.continue_()
        if u.startswith(f'http://127.0.0.1:{PORT}') : return r.continue_()
        if 'iframe_api' in u: return r.fulfill(content_type='text/javascript', body=FAKE_YT)
        if 'ytimg' in u: return r.fulfill(content_type='image/svg+xml', body='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"><rect width="16" height="9" fill="#a4c"/></svg>')
        if 'lrclib' in u: return r.fulfill(headers={'access-control-allow-origin': '*'}, content_type='application/json', body=json.dumps([dict(id=1, trackName='x', artistName='x', duration=200, syncedLyrics='', plainLyrics='')]))
        if 'sponsor.ajay' in u: return r.fulfill(status=404, headers={'access-control-allow-origin': '*'}, body='')
        r.abort()
    ctx.route(lambda u: True, handle)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(args=['--disable-features=WebRtcHideLocalIpsWithMdns,LocalNetworkAccessChecks'])
    errors = []
    def new(size, mobile=False):
        c = b.new_context(viewport={'width': size[0], 'height': size[1]}, has_touch=mobile, is_mobile=mobile, device_scale_factor=2 if mobile else 1); route(c); pg = c.new_page()
        pg.on('pageerror', lambda e: errors.append(str(e))); pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'ERR_FAILED' not in m.text and '404' not in m.text else None); return pg
    host = new((1280, 620)); shot = lambda pg, n: SHOTS and pg.screenshot(path=str(SHOTS / f'g{n}.png'))
    host.goto(f'{BASE}?peer={PORT}&relay={RELAY}'); host.get_by_role('button', name='Hitster').click()

    expect(host.locator('.join svg.qr')).to_be_visible(timeout=15000); code = host.locator('.code b').first.inner_text(); assert re.fullmatch('[A-Z2-9]{6}', code); shot(host, 1); ok('QR code and room open')
    phones = {}
    for name in ('Marco', 'Camille'):
        ph = new((390, 780), True); ph.goto(f"{BASE}play.html?peer={PORT}&relay={RELAY}{'&direct=0' if name == 'Camille' else ''}#{code}"); ph.get_by_placeholder('Your name').fill(name); ph.get_by_role('button', name='Join').click()
        expect(ph.get_by_text('You’re in!')).to_be_visible(timeout=15000); phones[name] = ph
    expect(host.locator('.names')).to_contain_text('Marco'); expect(host.locator('.names')).to_contain_text('Camille'); shot(host, 2); shot(phones['Marco'], 3); ok('phones join, one directly and one through the relay')
    m = phones['Marco']; m.get_by_role('button', name='Change picture').click(); shot(m, 19); tile = m.get_by_role('radio', name='Critters'); want = tile.locator('.face').get_attribute('src'); tile.tap(); assert m.locator('.pic .face').get_attribute('src') == want; m.get_by_role('button', name='Another one').tap(); src = m.locator('.pic .face').get_attribute('src'); assert 'critters' in src; m.get_by_role('button', name='Join').click(); expect(m.get_by_text('You’re in!')).to_be_visible(timeout=15000)
    expect(host.locator(f'.names .face[src="{src}"]')).to_have_count(1); expect(host.locator('.gplayer')).to_have_count(2); assert host.locator('.names .face').first.evaluate('e=>e.complete && e.naturalWidth > 0'); ok('pick a style and change picture while waiting')
    same = lambda: [[x.locator('#score span', has_text=t).locator('.face').get_attribute('src') for t in (('You', 'Camille') if k == 'Marco' else ('Marco', 'You'))] for k, x in phones.items()]
    big = [host.locator('.gplayer', has_text=t).locator('.face').get_attribute('src') for t in ('Marco', 'Camille')]; assert same() == [big, big] and big[0] == src, (same(), big); ok('everyone sees the same pictures, on phones and big screen')
    bad = new((390, 780), True); bad.goto(f'{BASE}play.html?peer={PORT}&relay={RELAY}#ZZZZZZ'); bad.get_by_placeholder('Your name').fill('X'); bad.get_by_role('button', name='Join').click(); expect(bad.get_by_text('No game with that code')).to_be_visible(timeout=20000); bad.close(); ok('wrong code explained')
    # A laptop that hasn't been refreshed all evening: phones still get in, are told if they can't show the game, and the laptop updates itself.
    old = new((1280, 620)); old.goto(f'{BASE}?peer={PORT}&relay={RELAY}'); OV = old.evaluate("document.querySelector('meta[name=build]').content")
    old.evaluate('''async([v])=>{const K=await import('./js/link.js?v='+v);window.__r=K.openRoom('LDVERS',{ready(){},trouble(){},left(){},message(c,m){if(m.t==='hello'){window.__c=c;__r.send(c,{t:'state',game:'hitster',phase:'lobby',round:0,goal:10,players:[{name:'X',me:true,count:0,on:true}],cards:[]})}}})}''', [OV])
    x = new((390, 780), True); x.goto(f'{BASE}play.html?peer={PORT}&relay={RELAY}#LDVERS'); x.get_by_placeholder('Your name').fill('X'); x.get_by_role('button', name='Join').click(); expect(x.get_by_text('You’re in!')).to_be_visible(timeout=15000)
    old.evaluate("__r.send(__c,{t:'state',phase:'listen',round:1,mine:true})"); expect(x.get_by_text('Press Ctrl + R')).to_be_visible(); x.context.close(); old.context.close(); ok('an old laptop page never leaves a phone stuck')
    loads = []; host.on('load', lambda *_: loads.append(1)); host.context.route('**/js/fresh.js', lambda q: q.fulfill(content_type='text/javascript', body="export const BUILD = 'newer1';")); host.wait_for_timeout(3200); host.evaluate("dispatchEvent(new Event('karaoke-version'))"); [host.wait_for_timeout(500) for _ in range(24) if not loads]; assert len(loads) == 1, loads; host.wait_for_timeout(3500); host.evaluate("dispatchEvent(new Event('karaoke-version'))"); host.wait_for_timeout(1500); assert len(loads) == 1; expect(host.locator('#update')).to_be_visible(); shot(host, 20); host.context.unroute('**/js/fresh.js'); ok('the laptop moves to a new version by itself, once')
    host.reload(); expect(host.locator('.join svg.qr')).to_be_visible(timeout=15000); assert host.locator('.code b').first.inner_text() == code
    for x in phones.values(): expect(x.get_by_text('You’re in!')).to_be_visible(timeout=20000)
    expect(host.locator('.gplayer.off')).to_have_count(0, timeout=30000); expect(host.locator('.gplayer')).to_have_count(2); ok('refreshing the laptop before a game keeps the code and everyone in it')
    phones['Camille'].get_by_role('button', name='Start game').click(); expect(host.locator('.gplayer.turn')).to_have_count(1, timeout=15000); assert same() == [big, big] and host.locator('.gplayer > b').all_inner_texts() == ['0', '0'] and phones['Marco'].locator('#score b').all_inner_texts() == ['0', '0']; ok('everyone starts at zero')

    def turn():
        expect(host.locator('.bars:not(.still)')).to_be_visible(timeout=15000)
        who = host.locator('.gplayer.turn span').inner_text(); return who, phones[who]
    def truth(): return host.evaluate("fetch('js/songs.js').then(()=>window.fake.id)")
    def year_of(vid): return next(s for s in SONGS if s[3] == vid)
    def right_slot(ph, y): return sum(1 for t in ph.locator('.line .card b').all_inner_texts() if int(t) < y)
    turns = 0; sang = False; wrong = False; dropped = False
    while True:
        who, ph = turn(); other = phones['Camille' if who == 'Marco' else 'Marco']
        song = year_of(truth()); turns += 1
        if turns == 1:
            t0 = host.evaluate('fake.from'); assert t0 == 60, t0; ok('the clip starts a minute in')
            seen = host.inner_text('body') + host.title() + ph.inner_text('body') + other.inner_text('body')
            assert song[1] not in seen and song[3] not in host.content().split('id="game"')[1].split('</main>')[0], 'title leaked'; assert not host.locator('#fakevideo').evaluate("e=>{const r=e.getBoundingClientRect();const t=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return e.contains(t)}"); ok('nothing gives the song away')
            faces = host.locator('#gamePanel .face').first.get_attribute('src'); mine = ph.locator('#score .turn .face').get_attribute('src')
            host.wait_for_timeout(2100); host.evaluate('fake.seekTo(87.5)'); vols = []
            for _ in range(28): host.wait_for_timeout(100); vols.append(host.evaluate('fake.vol'))
            down = [v for v in vols if v < 100]; assert len(down) > 8 and down == sorted(down, reverse=True) and len(set(down)) > 6, vols; ok('the clip fades out'); host.wait_for_timeout(1500); assert not host.locator('#game button').count(); assert host.evaluate('fake.s') == 2 and host.evaluate('fake.t') < 91
            assert not ph.get_by_role('button', name='Replay').count() and host.evaluate('fake.vol') == 100; host.locator('#play').click(); expect(host.locator('#game')).to_contain_text('Paused'); host.locator('#play').click(); expect(host.locator('#game')).not_to_contain_text('Paused'); host.wait_for_timeout(300); assert host.evaluate('fake.s') == 2; assert host.locator('#gamePanel .face').first.get_attribute('src') == faces and host.locator('#game .big .face').get_attribute('src') == mine; ok('30 seconds and no replay, not even with the play button')
            assert all(x.evaluate("document.documentElement.translate===false") for x in (host, ph)); ok('browsers are told not to translate')
            expect(other.get_by_text('is guessing')).to_be_visible(); expect(ph.get_by_role('button', name='Place the song first')).to_be_disabled()
        if turns == 4:
            ph.locator('.gap').first.click(); ph.get_by_label('Song').fill('half typed'); at = host.evaluate('fake.t'); other.get_by_role('button', name='Pause').click()
            expect(host.locator('#game')).to_contain_text('Paused'); expect(ph.locator('#over')).to_be_visible(); assert host.evaluate('fake.s') == 2; host.wait_for_timeout(900); assert host.evaluate('fake.t') - at < .6; shot(host, 15); shot(ph, 16)
            ph.locator('#over').get_by_role('button', name='Carry on').click(); expect(ph.locator('#over')).to_have_count(0); expect(ph.get_by_label('Song')).to_have_value('half typed'); expect(ph.locator('.line .mine')).to_be_visible(); expect(host.locator('.bars:not(.still)')).to_be_visible(); assert host.evaluate('fake.s') == 1; ph.get_by_label('Song').fill(''); ok('pause from any phone; what you were doing is still there')
        expect(ph.locator('#mine')).to_be_visible(); y = song[2]; slot = right_slot(ph, y); n = ph.locator('.line .card').count()
        if turns == 3 and not wrong: slot = n if slot == 0 else 0; wrong = True; is_wrong = True
        else: is_wrong = False
        if turns <= 2:  # drag with a finger-like pointer
            m = ph.locator('#mine').bounding_box(); g = ph.locator(f'.gap[data-slot="{slot}"]').bounding_box()
            ph.mouse.move(m['x'] + 40, m['y'] + 20); ph.mouse.down(); ph.mouse.move(m['x'] + 60, m['y'] + 80, steps=4); ph.mouse.move(g['x'] + 90, g['y'] + g['height'] / 2, steps=8); ph.wait_for_timeout(80)
            if turns == 1: shot(ph, 4)
            ph.mouse.up()
        elif ph.locator(f'.gap[data-slot="{slot}"]').count(): ph.locator(f'.gap[data-slot="{slot}"]').click()  # no gap: the pause check already put it there
        expect(ph.locator('.line .mine')).to_be_visible(); expect(host.locator('.gcard.mystery')).to_be_visible()
        if turns == 1: shot(ph, 5); shot(host, 6); ok('drag into the timeline, shown live on the big screen')
        sing = turns == 2 or turns == 5
        if sing: ph.get_by_label('Song').fill(song[1].lower()); ph.get_by_label('Artist').fill(song[0].lower())
        elif turns == 4: ph.get_by_label('Song').fill('no idea')
        ph.get_by_role('button', name='Send').click()
        final = not is_wrong and n >= 10
        if final: break
        expect(host.locator('#game .big')).to_have_text('Wrong place' if is_wrong else 'Right place!')
        expect(host.locator('.reveal')).to_contain_text(song[1]); expect(host.locator('.reveal b')).to_have_text(str(y)); expect(ph.locator('main h1')).to_have_text('Wrong place' if is_wrong else 'Right place!')
        count = int(host.locator('.gplayer.turn > b').inner_text()); assert count == (n - 1 if is_wrong else n)
        if is_wrong: shot(host, 7); ok('wrong place: not kept')
        if turns == 1: shot(host, 8); shot(ph, 9); ok('right place: kept')
        if turns == 4: expect(host.locator('#game')).to_contain_text('said no idea'); expect(host.get_by_role('button', name='Count their answer anyway')).to_be_visible()
        if sing:
            shot(host, 10); ph.get_by_role('button', name='Sing it').click(); expect(host.locator('#game')).to_be_hidden(); expect(host.locator('#title')).to_have_text(song[1]); at = host.evaluate('fake.t'); assert at >= 60 and host.evaluate('fake.id') == song[3]
            expect(other.get_by_text('is singing')).to_be_visible()
            host.wait_for_timeout(200); assert host.evaluate('fake.s') == 1
            if not sang: sang = True; shot(host, 11); ok('song and artist right: the video shows and they sing on from there')
            if turns == 5: host.evaluate('fake.seekTo(199.9)'); ok('singing to the end moves on by itself')
            else: ph.get_by_role('button', name='Done singing').click()
        elif turns == 6: w0 = host.locator('.nextbar i').evaluate('e=>e.offsetWidth'); assert not host.locator('#game button').count(); other.get_by_role('button', name='Pause').click(); host.wait_for_timeout(13000); expect(host.locator('#game')).to_contain_text('Paused'); ph.locator('#over').get_by_role('button', name='Carry on').click(); expect(host.locator('.nextbar')).to_be_visible(); assert host.locator('.nextbar i').evaluate('e=>e.offsetWidth') < 60; ok('pausing also holds the next turn'); host.wait_for_timeout(2500); assert host.locator('.nextbar i').evaluate('e=>e.offsetWidth') > w0 and 'Next turn in' not in host.inner_text('#game'); shot(host, 14); ok('a bar fills up instead of a countdown')
        else: ph.get_by_role('button', name='Next turn').click()
        if turns == 6:
            expect(host.locator('.bars')).to_be_visible(timeout=16000); ok('next turn starts by itself')
            who2, p2 = turn(); keep = p2.locator('#score .turn .face').get_attribute('src'); p2.reload(); expect(p2.get_by_text('When is this from?')).to_be_visible(timeout=15000); assert p2.locator('.line .card').count() >= 1; assert p2.locator('#score .turn .face').get_attribute('src') == keep; ok('a phone that reloads gets its cards and face back')
        if turns == 8:
            turn(); before = host.locator('.gplayer > b').all_inner_texts(); host.reload(); expect(host.get_by_text('Game paused')).to_be_visible(); [expect(x.get_by_text('Press Carry on')).to_be_visible(timeout=20000) for x in phones.values()]; ok('phones are back before anyone presses Carry on'); host.get_by_role('button', name='Carry on').click(); turn(); assert host.locator('.gplayer > b').all_inner_texts() == before
            for x in phones.values(): expect(x.locator('#status')).to_have_text('', timeout=30000)
            expect(host.locator('.gplayer.off')).to_have_count(0, timeout=30000); ok('the laptop can reload mid-game')
        if turns == 9:
            turn(); seen = {}
            for k, x in phones.items():
                x.evaluate("window.__said=[]; new MutationObserver(()=>{const t=document.querySelector('#status').textContent; if(t) __said.push(t)}).observe(document.querySelector('#status'),{childList:true,characterData:true,subtree:true}); Object.defineProperty(document,'hidden',{configurable:true,get:()=>window.__hid}); window.__hid=true; document.dispatchEvent(new Event('visibilitychange'))")
                seen[k] = x.context.new_cdp_session(x); seen[k].send('Page.setWebLifecycleState', {'state': 'frozen'})
            host.wait_for_timeout(26000); assert host.locator('.gplayer.off').count() == 0
            for k, x in phones.items(): seen[k].send('Page.setWebLifecycleState', {'state': 'active'}); x.evaluate("window.__hid=false; document.dispatchEvent(new Event('visibilitychange'))")
            who2, p2 = turn(); host.wait_for_timeout(3000); p2.locator('.gap').first.click(); expect(host.locator('.gcard.mystery')).to_be_visible(); print({k: x.evaluate('__said') for k, x in phones.items()}); assert not any(x.evaluate('__said') for x in phones.values()); ok('phones asleep for 26 seconds keep their place and carry on')
        if turns > 60: raise AssertionError('game never ends')
    G = host.locator('#game'); expect(G).to_contain_text(f'{who} wins!'); expect(G).to_contain_text('Song number 10'); expect(ph.get_by_text('You win!')).to_be_visible(); expect(other.get_by_text(f'{who} wins!')).to_be_visible(); assert not ph.locator('.award').count(); ok(f'first to ten wins (after {turns} turns)')
    F = host.locator('.finaleSong'); expect(F).to_have_text(re.compile('^♪ Tune')); first = F.inner_text(); assert host.evaluate('fake.s') == 1 and host.evaluate('fake.vol') < 60, host.evaluate('fake.vol'); fid = host.evaluate('fake.id'); expect(host.locator('#title')).not_to_have_text('Mystery song')
    host.evaluate('fake.t = fake.from + 29'); expect(F).not_to_have_text(first, timeout=8000); expect(F).to_have_text(re.compile('^♪ Tune'), timeout=8000); assert host.evaluate('fake.id') != fid and host.evaluate('fake.s') == 1 and host.evaluate('fake.vol') < 60
    host.locator('#play').click(); host.wait_for_timeout(300); assert host.evaluate('fake.s') == 2; host.locator('#play').click(); host.wait_for_timeout(300); assert host.evaluate('fake.s') == 1; ok('quiet music from the game plays under the awards, one song after another')
    assert not G.locator('button').count(); ph.get_by_role('button', name='Next award').click(); expect(G.locator('.emoji')).to_be_visible(); host.wait_for_timeout(1300); shot(host, 12)
    for _ in range(12):
        if ph.get_by_role('button', name='Next award').count(): ph.get_by_role('button', name='Next award').click(); host.wait_for_timeout(250)
    expect(G.locator('.awards')).to_be_visible(); print(G.locator('.awards').inner_text().replace('\n', ' | ')); shot(host, 17); assert ph.locator('.award').count() and other.locator('.award').count(); shot(ph, 13)
    expect(G.locator('.stats tr')).to_have_count(3, timeout=16000); assert not G.locator('button').count(); expect(ph.get_by_role('button', name='Lobby')).to_be_visible(); expect(G.locator('.gcard')).to_have_count(11); shot(host, 18); ok('awards for everyone, then stats and the winning timeline')
    other.get_by_role('button', name='Play again').click(); turn(); assert host.locator('.gplayer > b').all_inner_texts() == ['0', '0'] and host.evaluate('fake.vol') == 100; ok('play again starts fresh, at full volume')
    host.get_by_role('button', name='Karaoke').click(); expect(host.locator('#q')).to_be_visible(); expect(host.locator('#game')).to_be_visible(); host.get_by_role('button', name='Hitster').click()
    host.get_by_role('button', name='End game').click(); expect(host.get_by_text('Scan to play')).to_be_visible(); assert host.evaluate('fake.s') != 1; expect(phones['Marco'].get_by_text('You’re in!')).to_be_visible(); ok('ending goes back to the lobby and stops the music')
    host.get_by_role('button', name='Karaoke').click(); assert host.evaluate("localStorage['karaoke-box:queue']||'[]'") == '[]' ; ok('the karaoke queue is untouched')
    # small phone, ten cards
    phones['Marco'].set_viewport_size({'width': 340, 'height': 560}); assert phones['Marco'].evaluate('document.documentElement.scrollWidth<=innerWidth'); ok('fits a small phone')
    assert not errors, errors; ok('no errors in the console')
    b.close()
finally:
    broker.terminate(); relay.terminate()
print(f'{passed} checks passed')
