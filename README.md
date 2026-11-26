# [Japanese Number Listening Practice](https://brendena.github.io/practicing_japanese_numbers/)

The computer says a Japanese number out loud and you type what you heard. It covers plain numbers,
money, phone numbers, clock times, dates, and the common counters (本, 匹, 人, 日, 月, 歳…),
including their irregular sound changes.

## Run it

```
./start.sh
```

This opens `index.html` in its own Google Chrome window. You can also open `index.html` in Chrome
directly. Nothing needs to be installed or served.

The speech comes from the browser's built-in text-to-speech. In Google Chrome that's the
"Google 日本語" voice, which needs an internet connection. Chromium and Firefox on Linux only have
a robotic eSpeak voice. On Windows or macOS, any browser works with the system's Japanese voices.

## Install it on a phone or desktop (home-screen app)

The app is a progressive web app. Browsers only allow installing from an `https://` address (or
`localhost`), so it has to be hosted first. Any static host works: GitHub Pages, Netlify,
Cloudflare Pages. Upload the whole folder as-is. Then:

- **iPhone / iPad (Safari):** Share → Add to Home Screen
- **Android (Chrome):** ⋮ menu → Add to Home screen / Install app
- **Desktop Chrome:** the install icon in the address bar

Once installed, it opens in its own window and works offline. On phones the system's Japanese voices
also work offline: Kyoko/Otoya on iOS, Google's speech engine on Android (download the Japanese voice data in
Settings → Text-to-speech).

To try installing on this computer: `python3 -m http.server 8000`, then open
http://localhost:8000 in Chrome.

After you change the files, the installed app shows the new version the second time it's opened
(the first launch loads the stored copy, then refreshes it in the background).

## Files

- `index.html`, `style.css`: page layout and styling
- `app.js`: practice flow, settings, speech, reference page
- `japanese.js`: number and counter readings, question generation, answer parsing
- `tests/readings.test.js`: checks the readings (`node tests/readings.test.js`)
- `manifest.webmanifest`, `sw.js`, `icons/`: home-screen install and offline copy

Settings and progress are saved in the browser's local storage.
