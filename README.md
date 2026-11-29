# glasses-lab

Small web apps for Meta Ray-Ban Display glasses, served with GitHub Pages.

| App | Address | What it is |
|---|---|---|
| Glasses Lab | https://xstizzox.github.io/glasses-lab/ | First test page: display size, clock, last gesture, and four buttons (select counter, battery, speak, head tilt). |
| Calculator | https://xstizzox.github.io/glasses-lab/calculator/ | A calculator with a swipe-and-pinch keypad and a pencil key for writing or saying the sum. |

## Loading an app on the glasses

Developer mode must be on in the Meta AI app. Then: App Settings, Apps, Web Apps, Connect Web App, and enter the address. The app appears at the bottom of the app grid on the glasses. After an update, use Restart in the app's menu.

## Calculator

- `calculator/calc.js` holds all the reading and calculating, with no access to the page.
- `calculator/app.js` connects it to the keys, the pencil field and the display.
- `calculator/nav.js` makes the highlight wrap around at the edges of the keypad.
- `calculator/sw.js` keeps a copy of the app on the glasses so it opens without a connection. Online it always asks for the newest files first.
- The current sum is remembered on the glasses only, under the name `calculator:state`. Nothing is sent anywhere; the only network requests are for the app's own files.
- Design: `docs/superpowers/specs/2026-11-29-calculator-design.md`

## Tests

```
npm install
npm test          # the calculating logic
npm run check     # the page in headless Chrome at 600 x 600, moved by arrow keys
npm run verify    # both
```

`npm run check` needs Chrome; set `CHROME_PATH` if it is not at `/usr/bin/google-chrome`.
