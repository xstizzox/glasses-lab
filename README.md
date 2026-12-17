# glasses-lab

Small web apps for Meta Ray-Ban Display glasses, served with GitHub Pages.

| App | Address | What it is |
|---|---|---|
| Glasses Lab | https://xstizzox.github.io/glasses-lab/ | First test page: display size, clock, last gesture, and four buttons (select counter, battery, speak, head tilt). |
| Calc+ | https://xstizzox.github.io/glasses-lab/calculator/ | Calculator, unit and currency conversions, bill tools, scientific functions and memory. |
| Flex | https://xstizzox.github.io/glasses-lab/flex/ | A seated one-minute break with optional head and wrist tracking. |

## Loading an app on the glasses

If you already have Calculator on your glasses, restart it while connected. The same address serves Calc+. For a new installation, add the calculator URL under Web Apps in the Meta AI app.

## Flex

Add [Flex](https://xstizzox.github.io/glasses-lab/flex/) as a web app in Meta AI. Open it online once to cache its files. For a standalone desktop preview run `npm run preview:flex` and open `dist/Flex.html` in Chrome or Edge.

- With **Start** highlighted, swipe left or right to switch between **Desk reset** (one minute) and the separate 20-second moves. Pinch to select. Arrow keys and Enter also work. The sound button toggles quiet cue tones.
- Sit comfortably. Keep the movement small and stop if you feel pain or dizziness. Choose **Timer only** for a guided break without motion access.
- **Use motion** requests permission on selection. For Head turns, face forward to set the centre. For Wrist rolls, rest your elbow, hold your forearm level and start thumb up. Keep still until the dial appears. Pause and resume from this position to reset the centre.
- **Live dial** shows the angle from that starting position. Follow the white marker. The green segment is the target for the current cue. Yellow asks for a small adjustment. Red indicates the wrong direction, an overshoot or too much movement on another axis. Follow the text below the dial for corrections.
- **Head turns** guide 10°–25° on the requested side and a return within 4° of centre. The lower bar measures combined lean and nod relative to the starting position. Tilt through 5° is green and above 10° is red. Turning the entire body can also move the glasses.
- **Wrist rolls** accept a 16°–50° roll in either direction and a return within 6°. The lower bar measures the change in forearm direction. Swing through 8° is green and above 15° is red. The band measures relative rotation, so Flex does not infer that the palm is facing up.
- **Matched** counts up to two returns per tracked step. Both indicators must be green for at least 240 ms during the outward cue and again during its matching return cue. A red reading cancels a pending return. The summary separates these matches from guided time. These ranges are visual guides. Stay within a comfortable range even if that means leaving the marker outside green.
- During Hand stretch, pinch **Log** as you relax to confirm each stretch once. This is optional. A pinch, temple tap or keyboard press is a confirmation, not a sensor measurement.
- **Pause** stops sensing. Back pauses a running break and exits a paused break. Hiding the page also pauses it. **Skip** skips a step without crediting its time. **Stop** discards the unfinished session.
- **Today** shows the last seven local calendar days. Only daily counts of full breaks, time from completed steps at the end of a routine, and the sound setting are saved. No readings leave the device or enter persistent storage. The current session's return and hand counts end with the summary. Use **Clear history** to remove Flex totals.

The head listener uses [device orientation](https://wearables.developer.meta.com/docs/develop/webapps/build/sensors-and-location/). The [wrist API](https://wearables.developer.meta.com/docs/develop/webapps/build/wrist/) is optional and can be unavailable even with a paired band. Only Meta's wrist wrapper is accepted. A missing, denied or interrupted signal leaves a timed route. The routine is a general movement break with no medical assessment.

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
npm run check:flex # Flex preview, simulated motion, navigation and offline cache
npm run verify    # all unit and browser tests
```

`npm run check` uses installed Chrome. Set `CHROME_PATH` for installations outside the standard Windows or Linux paths.
