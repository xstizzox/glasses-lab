# Glasses calculator: design

Date: 2026-11-29
Status: waiting for Riccardo's approval
Sketch: https://claude.ai/artifact/LnCTzoxXnizzoW6Eo6NmUN (four frames at 600 × 600)

Lines marked **(Claude's call)** were filled in by Claude and not discussed in detail. Everything else was agreed with Riccardo.

## Intent

A calculator for Meta Ray-Ban Display glasses, because the glasses ship without one. It is also the next experiment after the test page: the first app of ours that takes written or spoken input. It is a showcase, not something to sell.

## Goals

- Do everyday sums in the lens with one hand: add, subtract, multiply, divide, percent, decimals.
- Two ways in: a keypad worked by swipe and pinch, and a pencil key that opens the glasses' own writing and dictation panel.
- Find out how well handwriting and dictation work inside a web app, symbols especially.

## Not in the first version

History, memory keys, scientific functions, brackets on the keypad, reading the answer aloud, dictated words in languages other than English, currency or unit conversion.

## What would make it a failure

- A misread sum quietly giving a wrong answer. The app always shows the sum as it understood it.
- Depending on the pencil. Every sum must be possible with the keys alone.
- Anything hard to read on the see-through display: dark on dark, or large bright areas.

## Constraints

- A web app for the 600 × 600 additive display. Black background, lit elements only.
- Gestures arrive as single arrow steps and select. The browser moves the highlight between real buttons. No page-wide key handler and no simulated clicks.
- Text can only come in through a text field, which opens the system panel; the page reads the finished text afterwards.
- Hosted with GitHub Pages in `xstizzox/glasses-lab` as its own page at `/calculator/`, added to the glasses as a second app beside the test page.
- Runs with developer mode; no Developer Center project needed.

## Approaches considered

1. **Keys only.** Always works. Long sums take many swipes.
2. **Write or say only.** Fastest when read correctly. A misread leaves you stuck.
3. **Both.** Keypad always present; the pencil key opens the system panel.

Chosen: **both**, picked by Riccardo on 2026-11-29 on Claude's recommendation. How well the panel reads symbols such as × and ÷ is unknown until tried, and the keypad means a misread never blocks a sum.

## Design

### Screen

One screen, as in the sketch.

- Top: a small line with the sum as understood, and the answer in large type, both right-aligned.
- Below: a keypad of four columns and five rows.

```
 C    ⌫    %    ÷
 7    8    9    ×
 4    5    6    −
 1    2    3    +
 ✎    0    .    =
```

- Digits white, operators green, "=" the one solid green key, quieter outline for C, ⌫ and ✎.
- The highlighted key has a white ring. The highlight starts on 5 and stays on the key just pressed.
- First open shows the hint "Swipe to move, pinch to press" where the sum line goes.
- At an edge of the keypad, one more swipe wraps to the opposite side of the same row or column: left from 4 lands on −, up from ⌫ lands on 0. Asked for by Riccardo on 2026-11-29 after trying the first version on the glasses. The browser still moves the highlight everywhere else; a listener on the keypad only (not page-wide) takes over for the swipe that would run off the edge.

### Keys

- The answer updates after every key. A simple sum needs no "=".
- "=" keeps the answer. A digit pressed next starts a new sum; an operator pressed next continues from the answer. **(Claude's call)**
- ⌫ removes the last character. C clears everything.
- Multiplication and division are worked out before addition and subtraction, as in school maths: 2 + 3 × 4 gives 14. **(Claude's call)**
- Percent follows pocket-calculator habit:
  - 240 × 18 % gives 43.2
  - 240 ÷ 18 % gives 1333.33…
  - 240 + 18 % gives 283.2
  - 240 − 18 % gives 196.8
  - 18 % alone gives 0.18
- Answers are shown with up to 12 significant digits, rounded so that 0.1 + 0.2 shows 0.3. Long answers shrink to fit. **(Claude's call)**
- Dividing by zero shows "Can't divide by 0" in place of the answer. **(Claude's call)**
- Decimals are shown with a point.

### Pencil key

- Pressing ✎ opens the system panel for handwriting, dictation or its keyboard. When the panel closes, the page reads the text and works it out.
- The sum line then shows "Read from your writing" and the sum as understood, with the answer below.
- Accepted when written:
  - digits, spaces
  - `+`; `-` or `−`; `x`, `X`, `*`, `×` or `·`; `/`, `÷` or `:`; `%`; brackets
  - a point or a comma as the decimal mark, with these rules **(Claude's call, refined during the build on 2026-11-29)**:
    - a point is always the decimal mark: `1.000` is one;
    - a comma is the decimal mark (`12,5`, `0,125`), except in the shape `1,000` or `12,345` (one to three digits, a comma, exactly three digits), which is read as thousands. English dictation writes one thousand as `1,000`, and reading that as 1 would be a silent wrong answer;
    - with both marks in one number, the last one is the decimal mark and the other separates thousands: `1.000,50` and `1,000.50` are both 1000.50;
    - the same mark more than once separates thousands: `1.000.000` is one million.
- Accepted when said, English only in this version: "plus", "minus", "times", "multiplied by", "divided by", "over", "percent", "percent of", "point". Numbers spoken as words are read from zero to ninety-nine ("two plus two", "twenty-one"), because dictation often spells small numbers out. "18% of 240" is read like "18 percent of 240". A leading "what is" and a trailing "equals", question mark or full stop are ignored. **(Claude's call on the word list)**
- If the text cannot be understood, the app shows the text it received and "Couldn't read that". Nothing is calculated. The keys still work, and the next key press starts fresh. **(Claude's call)**

### Remembering

The current sum is kept on the glasses and restored when the app is reopened. Agreed with Riccardo on 2026-11-29.

- It is stored only in the browser on that pair of glasses. Nothing is sent anywhere; the app has no server. Other people's glasses keep their own sums.
- All pages under `xstizzox.github.io` share one storage area, so the calculator's entry gets a name of its own (starting with `calculator:`) to avoid collisions with the test page or later apps.
- If storing fails, the app carries on without it.

### Without a connection

Added on 2026-11-29 at Riccardo's request, after he named "no internet" and "discreet" as the reasons to have a calculator when Meta AI can already do sums.

- A helper script (`calculator/sw.js`, a service worker) is installed the first time the app is opened with a connection. It keeps a copy of the app's files on the glasses.
- With a connection the newest files are always asked for first, so an update arrives on the next start.
- With no connection, the saved copy opens. If the connection hangs, the saved copy is used after about 2.5 seconds.
- The keypad and the remembered sum work fully without a connection. Writing and speaking go through the glasses' own panel and may need a connection; that is outside the app.
- The saved copy is named `calculator-v1`. Other apps on the same address keep their own.

### Not used

Drag, motion sensors, sound. The only network requests are for the app's own files.

## Testing

- The reading and calculating logic sits in its own file with automated tests: percent rules, order of operations, decimals, written and spoken forms, errors.
- A check in headless Chrome at 600 × 600 with arrow-key navigation: nothing overflows, all 20 keys can be reached, pressing keys gives the expected answers.
- On the glasses, by Riccardo: how the keypad feels; whether the pencil opens the panel; what handwriting and dictation deliver for sums such as `240x18`, `240 × 18 %` and `12,5 + 3`; how readable it is against bright surroundings.

## Left to the builder

File layout, how the reading logic is written, exact sizes, message wording, the app icon.

## To learn on the glasses

- What the system panel returns for symbols, and whether the highlight comes back to the page when the panel closes.
- Whether the text field has to be visible on screen for the panel to open. If so, the sum line becomes the field.
