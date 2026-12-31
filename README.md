# Karaoke Box

Karaoke for your laptop. Search for a song, and its music video plays with the lyrics on top like subtitles, filling in word by word.

**Open it here: https://marcojhb.github.io/karaoke-box/**

In Chrome or Edge, use "Install" in the address bar to get it as an app.

## What it does

- Searches songs live as you type and finds the official video by itself
- Shows the line being sung with the next one under it, a count-in, and a countdown during solos
- Lines lyrics up with music videos that have intros or skits
- Keeps a queue with a name for each singer, and announces who is next
- Lets you fix timing, swap lyrics, paste your own, or change the video. It remembers your fixes
- Shuffle for random popular songs, full screen, and a list of songs you have sung

## Hitster mode

A timeline party game for up to 12 people, inspired by the Hitster card game.

1. Open the Hitster tab on the laptop. Everyone scans the QR code and enters a name.
2. Anyone presses Start. Each player begins with one song on their timeline.
3. On your turn, 30 seconds of a mystery song plays, from a minute in. Drag it into the right place on your phone and press Send. Wrong place, and you don't keep it.
4. Name the song and artist too, and you get to sing the rest of it.
5. First to 10 songs wins, then the awards come out. The card everyone starts with doesn't count.

Player pictures are from [DiceBear](https://www.dicebear.com) and [Open Peeps](https://www.openpeeps.com/), free to use (CC0).

Anyone can pause between songs or during a turn. Clips can't be replayed.

There are about 400 US hits, with several from every year since 1960. Phones talk straight to the laptop. [PeerJS](https://peerjs.com)'s free service only introduces them. On networks that block that, the same messages go through a public relay, encrypted with a key made from the game code. There is no account and nothing is stored online.

## Blind Test mode

Everyone's phone is a buzzer. A hidden song plays, the first to buzz stops it and has 20 seconds to type the song and artist, for a point each. Miss, and you're out for that song while the music carries on. First to 10 points wins. Each song plays for 30 seconds at most. The screen shows who buzzed when, three right in a row sets you on fire, and the game ends with stats and silly awards. Anyone can pause between answers. Phones on slower connections get their delay taken into account, so close races stay fair.

## Lyric timing

Lyrics are timed to the album recording, but music videos often add footage. The app uses [SponsorBlock](https://sponsor.ajay.app) data to know which parts of a video aren't music. When a video is a different cut that nobody has marked, the app shows a few lines and asks you to click the one you hear. It only asks once per video.

## Connect YouTube search (optional)

Without a key, videos come from TheAudioDB and Wikidata, which cover most well-known songs. A free YouTube key adds everything else, and No vocals versions. Settings in the app has the steps. The key stays in your browser and is never in this repo. Limit it to your site's address and to YouTube Data API v3, so it is useless to anyone else.

## Good to know

- **Ads:** videos play in YouTube's own player. They are ad free if your browser is signed in to YouTube Premium. Otherwise YouTube may show an ad.
- **Lyrics on the video:** YouTube's developer rules ask sites not to cover the player. Settings has an option to put lyrics under the video instead.
- **Key change and removing vocals** aren't possible with YouTube's player.
- Some owners don't let their videos play outside YouTube.

## Keyboard

| Key | Action |
| --- | --- |
| Space | Play or pause |
| Left / Right | Back or forward 5 seconds |
| N | Next song |
| F | Full screen |
| S | The next line starts now (or the first line, when the app asks) |
| Up / Down | Lyrics a bit sooner or later |
| R | Shuffle on or off |
| V | Vocals on or off (swaps to a karaoke version) |
| C | Show or hide lyrics |
| L | Fix lyrics or change the video |
| / | Search |

## Run it yourself

There is no build step.

```
npm start            # then open http://localhost:5173
npm test             # logic tests
npm run test:browser # whole app, needs Python and Playwright
python3 tests/game_browser_test.py # a full Hitster game, also needs: npm i peer aedes ws
python3 tests/blind_browser_test.py # a full Blind Test game
node tools/stamp.mjs  # run before each release
```

MIT licence for the code. Includes [js-yaml](https://github.com/nodeca/js-yaml) (MIT), [PeerJS](https://github.com/peers/peerjs) (MIT), [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT) and the [Figtree](https://github.com/erikdkennedy/figtree) font (OFL).

Lyrics by [LRCLIB](https://lrclib.net). Song search by Apple. Video links by [TheAudioDB](https://www.theaudiodb.com) and [Wikidata](https://www.wikidata.org). Uses SponsorBlock data, licensed [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/), from https://sponsor.ajay.app/.
