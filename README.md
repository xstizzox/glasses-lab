# glasses-lab

Small web apps for Meta Ray-Ban Display glasses, served with GitHub Pages.

| App | Address | What it is |
|---|---|---|
| Glasses Lab | https://xstizzox.github.io/glasses-lab/ | First test page: display size, clock, last gesture, and four buttons (select counter, battery, speak, head tilt). |
| Calc+ | https://xstizzox.github.io/glasses-lab/calculator/ | Calculator, unit and currency conversions, bill tools, scientific functions and memory. |

## Loading an app on the glasses

If you already have Calculator on your glasses, restart it while connected. The same address serves Calc+. For a new installation, add the calculator URL under Web Apps in the Meta AI app.

## Calc+

Run `npm run preview` to create a single file for desktop testing. Open `dist/Calc+.html` in Chrome or Edge. Use arrows to move, Enter to select, Escape to go back, or click the controls. Type numbers and operators directly, or select the pencil and type a complete expression.

- Enter an amount once. The shortcut row above the keypad opens **Units**, **Currency**, **Scientific** or **More**. Scientific uses degrees for trigonometry.
- In **Currency**, select **From** or **To**. Pick a shortcut or browse 154 currencies by region. Swipe to see a code’s full name. Dubai’s dirham (AED) is two swipes right of EUR. Select the date to refresh [Frankfurter reference rates](https://frankfurter.dev/). Offline, check the date of the saved rates.
- In Units and Deals, swipe to highlight a button, then pinch to select it. Select the category name for the full list, or either arrow beside it for the previous or next option. Swipe down from Discount to edit the percentage. **Use result** puts the answer back on the keypad. Back leaves the original calculation intact.
- Try writing `100 F to C`, `12,5 km in miles` or `120 - 25% USD to EUR`. Use three-letter currency codes. The pencil also accepts spoken arithmetic in English through the system input panel.
- Pin up to four pairs. **More → Favourites** compares the current result across those pairs. **More** also has **Deals & bills**, session memory and private mode.
- **More → Sound** is off by default. Turn it on to hear a preview click. Swiping ticks when the highlight moves, pinching clicks, and **=** plays a soft confirmation for a completed calculation. Your device remembers the setting.

The [implementation notes](docs/superpowers/specs/2026-12-16-calc-plus.md) include the offline flow, rate source, privacy details and on-glasses test plan.

## Tests

```
npm install
npm test          # the calculating logic
npm run check     # the page in headless Chrome at 600 x 600, moved by arrow keys
npm run verify    # both
```

`npm run check` uses installed Chrome. Set `CHROME_PATH` for installations outside the standard Windows or Linux paths.
