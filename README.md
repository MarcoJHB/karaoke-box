# Karaoke Box

Karaoke for your laptop. Pick any song on YouTube and sing along with the music video on top and the lyrics filling in word by word underneath.

**Open it here: https://marcojhb.github.io/karaoke-box/**

In Chrome or Edge, use "Install" in the address bar to get it as an app.

## What it does

- Finds a song by search or from a pasted YouTube link
- Shows synced lyrics four lines at a time, with a count-in and a countdown during solos
- Keeps a queue with a name for each singer, and announces who is next
- Has a "No vocals" search for backing tracks
- Lets you fix timing by clicking the line being sung, swap to other lyrics or paste your own. It remembers your fixes
- Slower and faster speeds, full screen, and a list of songs you have sung

## Search inside the app

YouTube only allows this with a free key. Settings in the app has the steps. The key stays in your browser and is not in this repo. Without a key, search opens YouTube in a new tab and you paste the link back.

## Good to know

- **Ads:** videos play in YouTube's own player. They are ad free if your browser is signed in to YouTube Premium. Otherwise YouTube may show an ad.
- **Key change and removing vocals** aren't possible with YouTube's player. Use "No vocals" to find a backing track instead.
- Some owners don't let their videos play outside YouTube. The app tells you and helps you find another version.
- Lyrics come from [LRCLIB](https://lrclib.net), a free community library, so some songs are missing.

## Keyboard

| Key | Action |
| --- | --- |
| Space | Play or pause |
| Left / Right | Back or forward 5 seconds |
| N | Next song |
| F | Full screen |
| L | Fix lyrics |
| / | Search |

## Run it yourself

There is no build step.

```
npm start            # then open http://localhost:5173
npm test             # logic tests
npm run test:browser # whole app, needs Python and Playwright
```

MIT licence. Includes [js-yaml](https://github.com/nodeca/js-yaml) (MIT) and the [Rubik](https://github.com/googlefonts/rubik) font (OFL).
