"""A full blind test: one laptop, two phones. Uses the setup from game_browser_test.py."""
import pathlib
__file__ = str(pathlib.Path(__file__).resolve())
exec((pathlib.Path(__file__).parent / 'game_browser_test.py').read_text().split("try:\n  with sync_playwright")[0])
try:
  with sync_playwright() as p:
    b = p.chromium.launch(args=['--disable-features=WebRtcHideLocalIpsWithMdns,LocalNetworkAccessChecks', '--autoplay-policy=no-user-gesture-required']); errors = []
    def new(size, mobile=False):
        c = b.new_context(viewport={'width': size[0], 'height': size[1]}, has_touch=mobile, is_mobile=mobile); route(c); pg = c.new_page()
        pg.on('pageerror', lambda e: errors.append(str(e))); pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'ERR_FAILED' not in m.text and '404' not in m.text else None); return pg
    host = new((1280, 620)); shot = lambda pg, n: SHOTS and pg.screenshot(path=str(SHOTS / f'b{n}.png'))
    Q = f'?peer={PORT}&relay={RELAY}'
    host.goto(BASE + Q); host.get_by_role('button', name='Blind Test').click(); L = host.locator('#blind')
    expect(L.locator('svg.qr')).to_be_visible(timeout=15000); code = L.locator('.code b').inner_text(); ph = {}
    for n in ('Marco', 'Camille'):
        x = new((390, 780), True); x.goto(f"{BASE}play.html{Q}{'&direct=0' if n == 'Camille' else ''}#{code}"); x.get_by_placeholder('Your name').fill(n)
        if n == 'Marco':
            was = x.locator('.pic .face').get_attribute('src'); [x.get_by_role('button', name='Another one').tap() for _ in range(3)]; assert x.locator('.pic .face').get_attribute('src') != was; x.get_by_role('radio', name='Colour 5').tap(); expect(x.get_by_role('radio', name='Colour 5')).to_have_attribute('aria-checked', 'true'); mine = x.locator('.pic .face').get_attribute('src'); assert '157, 139, 255' in x.locator('.pic .face').get_attribute('style'); shot(x, 15)
        x.get_by_role('button', name='Join').click(); expect(x.get_by_text('You’re in!')).to_be_visible(timeout=15000); ph[n] = x
    M, C = ph['Marco'], ph['Camille']; assert L.locator('.names .face').first.get_attribute('src') == mine; shot(host, 1); ok('both phones join, with the face and colour they chose')
    assert not host.locator('.gplayer .mini').count()
    names = host.locator('.sounds button').all_inner_texts(); assert len(names) == 9; host.get_by_role('radio', name='Duck').click(); expect(host.get_by_role('radio', name='Duck')).to_have_attribute('aria-checked', 'true'); assert host.evaluate("localStorage['karaoke-box:buzzer']") == '"duck"'
    loud = host.evaluate('''async()=>{const v=document.querySelector('meta[name=build]').content;const {SOUNDS}=await import('./js/sounds.js?v='+v);const o={};for(const s of SOUNDS){const c=new OfflineAudioContext(1,44100*1.6,44100);s.play(c,c.destination,0.01);const d=(await c.startRendering()).getChannelData(0);let p=0,e=0;for(const x of d){p=Math.max(p,Math.abs(x));e+=x*x}o[s.name]=[+p.toFixed(2),+Math.sqrt(e/22050).toFixed(3)]}return o}''')
    print(loud); assert all(p > .15 and r > .02 for p, r in loud.values()); ok('nine buzzer sounds, all audible')
    M.get_by_role('button', name='Start game').click()
    song = lambda: next(s for s in SONGS if s[3] == host.evaluate('window.fake.id'))
    buzz = lambda x: x.get_by_role('button', name='BUZZ', exact=True)
    def ready(): expect(L.locator('.bars:not(.still)')).to_be_visible(timeout=15000); expect(buzz(M)).to_be_enabled()
    def say(x, t, a): x.get_by_label('Song').fill(t); x.get_by_label('Artist').fill(a); x.get_by_role('button', name='Send').click()
    ready(); s = song(); assert host.evaluate('fake.from') == 60
    assert s[1] not in host.inner_text('body') + host.title() + M.inner_text('body'); shot(host, 2); shot(M, 3); ok('hidden song plays, buzzers live')
    P = lambda x: x.get_by_role('button', name='Pause')
    host.wait_for_timeout(1500); P(M).tap(); expect(L).to_contain_text('Paused'); assert host.evaluate('fake.s') == 2; at = host.evaluate('fake.t'); expect(C.get_by_text('Nobody can buzz')).to_be_visible(); host.wait_for_timeout(1200); assert host.evaluate('fake.t') == at; shot(host, 10)
    C.get_by_role('button', name='Carry on').tap(); expect(buzz(M)).to_be_enabled(); assert host.evaluate('fake.s') == 1; host.get_by_role('button', name='Pause game').click(); expect(L).to_contain_text('Paused'); assert not L.locator('button').count(); host.get_by_role('button', name='Carry on').click(); ready(); ok('pause and carry on, from a phone or the laptop')
    buzz(M).tap(); expect(L).to_contain_text('Marco buzzed!'); assert host.evaluate('fake.s') == 2; shot(M, 5); ok('buzz stops the music')
    C.get_by_role('button', name='BUZZ').count() and buzz(C).tap(); expect(L.locator('.order span')).to_have_count(2); expect(L.locator('.order')).to_contain_text('Camille+'); shot(host, 4); ok('buzz order shows who was second, and by how much')
    say(M, 'wrong', 'answer'); expect(L).to_contain_text('Anyone else?'); assert host.evaluate('fake.s') == 1; expect(M.get_by_role('button', name='You’re out')).to_be_disabled(); ok('a miss locks you out and the music carries on')
    buzz(C).tap(); say(C, s[1].lower(), s[0].lower()); expect(L).to_contain_text('2 points for Camille!'); expect(L.locator('.reveal')).to_contain_text(s[1]); assert host.evaluate('fake.s') == 1; assert host.locator('.racer em').all_inner_texts() == ['Camille', 'Marco']; expect(L).to_contain_text('Camille takes the lead!'); host.wait_for_timeout(350); shot(host, 6); assert host.evaluate("document.querySelector('#blind .race').getAnimations({subtree:true}).length") >= 3; host.wait_for_timeout(1000); shot(host, 9); shot(C, 7); ok('the other player steals it for 2 points')
    C.get_by_role('button', name='Sing it').click(); expect(L).to_be_hidden(); expect(host.locator('#title')).to_have_text(s[1]); C.get_by_role('button', name='Done singing').click(); ok('and can sing it')
    ready(); host.wait_for_timeout(2100); host.evaluate('fake.seekTo(89)'); expect(L).to_contain_text('Nobody got it', timeout=5000); assert host.evaluate('fake.s') == 2 and host.evaluate('fake.t') < 91; ok('music stops for good after 30 seconds')
    big, small = (L.locator(f'.reveal {x}').evaluate('e=>parseFloat(getComputedStyle(e).fontSize)') for x in ('b', 'small')); assert L.locator('.reveal b').inner_text().startswith('Tune') and L.locator('.reveal small').inner_text().isdigit() and big > small * 1.7; ok('song and artist big, year small')
    M.get_by_role('button', name='Next song').click()
    ready(); s = song(); buzz(M).tap(); say(M, s[1], ''); expect(L).to_contain_text('1 point for Marco!'); expect(L).to_contain_text('Got the song, not the artist'); M.get_by_role('button', name='Next song').click(); ok('half an answer is 1 point')
    ready()  # both press at once: the slower line must not lose for being slow
    M.evaluate("window.go=()=>document.querySelector('.buzz button').dispatchEvent(new PointerEvent('pointerdown'))"); C.evaluate("window.go=()=>document.querySelector('.buzz button').dispatchEvent(new PointerEvent('pointerdown'))")
    M.evaluate('go()'); C.evaluate('go()'); expect(L).to_contain_text('buzzed!'); assert L.locator('.racer.hot').count() == 1; ok('two buzzes at once: exactly one wins')
    w = M if 'Marco' in L.locator('.big').inner_text() else C; o = C if w is M else M
    say(w, 'nope', ''); buzz(o).tap(); say(o, 'close enough', ''); expect(L).to_contain_text('Nobody got it'); host.get_by_role('button', name='close enough').click(); expect(L).to_contain_text('2 points for'); ok('everyone misses: revealed, and a near miss can be counted')
    expect(L.locator('.bars:not(.still)')).to_be_visible(timeout=20000); ok('next song starts by itself')
    ready(); before = L.locator('.racer b').all_inner_texts(); host.reload(); expect(host.get_by_text('Game paused')).to_be_visible(); L.get_by_role('button', name='Carry on').click(); expect(L.locator('.bars:not(.still)')).to_be_visible(timeout=20000); assert L.locator('.racer b').all_inner_texts() == before
    expect(host.locator('.gplayer.off')).to_have_count(0, timeout=30000); ok('the laptop can reload mid-game')
    host.get_by_role('button', name='Hitster').click(); expect(host.locator('#game')).to_contain_text('Scan to play'); host.get_by_role('button', name='Blind Test').click(); expect(L).to_be_visible(); ok('looking at Hitster doesn’t disturb the game')
    ready(); buzz(M).tap(); expect(M.get_by_label('Song')).to_be_visible(); assert '1 right' not in host.locator('#blindPanel').inner_text(); host.evaluate('''()=>{window.ticks=[];const o=AudioContext.prototype.createOscillator;AudioContext.prototype.createOscillator=function(){const x=o.call(this);const s=x.frequency.setValueAtTime.bind(x.frequency);x.frequency.setValueAtTime=(f,t)=>{window.ticks.push([f,performance.now()]);return s(f,t)};return x}}'''); M.get_by_label('Song').fill(song()[1]); expect(L).to_contain_text('for Marco!' , timeout=26000); ok('time runs out: what was typed still counts')
    tk = host.evaluate('window.ticks'); assert [x[0] for x in tk] == [1150, 1150, 1720] and all(900 < b[1] - a[1] < 1150 for a, b in zip(tk, tk[1:])), tk; ok('three ticks, one a second, at the end')
    fired = False
    for _ in range(11):
        if 'wins!' in L.inner_text(): break
        M.get_by_role('button', name='Next song').click(); ready(); s = song(); buzz(M).tap(); say(M, s[1], s[0]); expect(L.locator('.reveal, .awards, .spot').first).to_be_visible()
        if 'on fire' in L.inner_text() and not fired: fired = True; expect(M.get_by_text('You’re on fire!')).to_be_visible(); assert L.locator('.fire').count() == 1; host.wait_for_timeout(1200); shot(host, 13); shot(M, 14); ok('three in a row catches fire')
    expect(L).to_contain_text('Marco wins!'); assert M.locator('.award').count() == 0; shot(host, 16); M.get_by_role('button', name='Next award').click(); expect(L.locator('.emoji')).to_be_visible(); host.wait_for_timeout(1500); shot(host, 17); one = L.locator('.title').inner_text()
    host.wait_for_timeout(4600); assert L.locator('.title').inner_text() != one; ok('awards come one at a time, by themselves')
    for _ in range(12):
        if M.get_by_role('button', name='Next award').count(): M.get_by_role('button', name='Next award').click(); host.wait_for_timeout(250)
    expect(L.locator('.awards')).to_be_visible(); print(L.locator('.awards').inner_text().replace('\n', ' | ')); assert L.locator('.award').count() >= 3; expect(M.locator('.award').first).to_be_visible(); assert M.locator('.award').count() >= 1 and C.locator('.award').count() >= 1; shot(M, 11)
    shot(host, 8); expect(L.locator('.stats tr')).to_have_count(3, timeout=16000); assert not L.locator('button').count(); shot(host, 12); ok('awards for everyone, then the stats table'); expect(M.get_by_text('You win!')).to_be_visible(); ok('first to ten wins')
    C.get_by_role('button', name='Play again').click(); ready(); assert L.locator('.racer b').all_inner_texts() == ['0', '0']; ok('play again')
    host.get_by_role('button', name='End game').click(); expect(L).to_contain_text('Scan to buzz'); assert host.evaluate('fake.s') != 1; ok('ending stops the music')
    assert not errors, errors; ok('no errors in the console'); b.close()
finally:
    broker.terminate(); relay.terminate()
assert fired
print(f'{passed} checks passed')
