// Reading and working out sums. No access to the page: everything here is
// plain functions so it can be tested without a browser.

// ---------------------------------------------------------------------------
// Working out a sum
//
// A sum arrives in "canonical" form: digits, a point as the decimal mark,
// + - * / %, brackets, and no spaces. Example: 240*18%
// ---------------------------------------------------------------------------

class SumError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

const NUMBER = /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/;

function tokenize(expr) {
  const tokens = [];
  let rest = expr;
  while (rest.length > 0) {
    const number = rest.match(NUMBER);
    if (number) {
      tokens.push({ type: 'number', value: Number(number[0]) });
      rest = rest.slice(number[0].length);
    } else if ('+-*/%()'.includes(rest[0])) {
      tokens.push({ type: rest[0] });
      rest = rest.slice(1);
    } else {
      throw new SumError('syntax');
    }
  }
  return tokens;
}

function parse(tokens) {
  let position = 0;
  const peek = () => (position < tokens.length ? tokens[position].type : null);
  const take = () => tokens[position++];

  // number | ( sum )
  function primary() {
    const next = peek();
    if (next === null) throw new SumError('incomplete');
    if (next === 'number') return take().value;
    if (next === '(') {
      take();
      const inner = sum();
      if (peek() === null) throw new SumError('incomplete');
      if (peek() !== ')') throw new SumError('syntax');
      take();
      return inner;
    }
    throw new SumError('syntax');
  }

  // An operand, possibly negative, possibly followed by %.
  function operand() {
    if (peek() === '-') {
      take();
      const inner = operand();
      return { value: -inner.value, percent: inner.percent };
    }
    let value = primary();
    let percent = false;
    while (peek() === '%') {
      take();
      if (percent) value /= 100;
      percent = true;
    }
    return { value, percent };
  }

  // Operands joined by * and /. A lone "18%" is reported as a bare percent so
  // that the sum around it can apply the pocket-calculator rule.
  function product() {
    const first = operand();
    let value = first.percent ? first.value / 100 : first.value;
    let barePercent = first.percent ? first.value : null;
    while (peek() === '*' || peek() === '/' || peek() === '(') {
      const operator = peek() === '(' ? '*' : take().type;
      const next = operand();
      const factor = next.percent ? next.value / 100 : next.value;
      if (operator === '/') {
        if (factor === 0) throw new SumError('divide-by-zero');
        value /= factor;
      } else {
        value *= factor;
      }
      barePercent = null;
    }
    return { value, barePercent };
  }

  // Products joined by + and -. "240 + 18%" adds 18 percent of the running
  // total, the way a pocket calculator does.
  function sum() {
    let total = product().value;
    while (peek() === '+' || peek() === '-') {
      const operator = take().type;
      const next = product();
      const amount = next.barePercent === null ? next.value : (total * next.barePercent) / 100;
      total = operator === '+' ? total + amount : total - amount;
    }
    return total;
  }

  const result = sum();
  if (peek() !== null) throw new SumError('syntax');
  return result;
}

export function evaluate(expr) {
  if (expr.length > 200) return { ok:false, error:'too-large' };
  try {
    const value = parse(tokenize(expr));
    if (!Number.isFinite(value)) return { ok: false, error: 'too-large' };
    return { ok: true, value };
  } catch (error) {
    if (error instanceof SumError) return { ok: false, error: error.code };
    throw error;
  }
}

// At most 12 significant digits, so 0.1 + 0.2 shows 0.3.
export function format(value) {
  const rounded = Number(value.toPrecision(12));
  return String(Number.isFinite(rounded) ? rounded : value);
}

// ---------------------------------------------------------------------------
// Reading a written or spoken sum
//
// Text from the glasses' writing and dictation panel can look like
// "240x18", "12,5 + 3" or "two plus two". normalise() turns it into the
// canonical form above, or returns null when it cannot be read.
// ---------------------------------------------------------------------------

const UNITS = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen',
];
const TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

const TENS_WORD = new RegExp(`\\b(${TENS.join('|')})(?:[\\s-]+(${UNITS.slice(1, 10).join('|')}))?\\b`, 'g');
const UNIT_WORD = new RegExp(`\\b(${UNITS.join('|')})\\b`, 'g');

function numberWordsToDigits(text) {
  return text
    .replace(TENS_WORD, (_, tens, unit) => String((TENS.indexOf(tens) + 2) * 10 + (unit ? UNITS.indexOf(unit) : 0)))
    .replace(UNIT_WORD, (_, unit) => String(UNITS.indexOf(unit)));
}

// One run of digits, points and commas, turned into a number with a point as
// its decimal mark. Returns null when the marks make no sense.
function readNumber(run) {
  if (!/\d/.test(run)) return null;
  const points = run.split('.').length - 1;
  const commas = run.split(',').length - 1;

  if (points > 0 && commas > 0) {
    // Both marks: the last one is the decimal mark, the other separates thousands.
    const decimal = run.lastIndexOf('.') > run.lastIndexOf(',') ? '.' : ',';
    if ((decimal === '.' ? points : commas) > 1) return null;
    const other = decimal === '.' ? ',' : '.';
    const [integer,fraction] = run.split(decimal);
    if (!/^\d{1,3}([.,]\d{3})+$/.test(integer) || !/^\d+$/.test(fraction)) return null;
    return run.split(other).join('').replace(decimal, '.');
  }
  if (points + commas > 1) {
    // The same mark several times can only be thousands separators.
    if (!/^\d{1,3}([.,]\d{3})+$/.test(run)) return null;
    return run.replace(/[.,]/g, '');
  }
  if (commas === 1) {
    // "1,000" as dictated in English is one thousand; "12,5" and "0,125" are decimals.
    const thousands = run.match(/^(\d{1,3}),(\d{3})$/);
    if (thousands && !/^0+$/.test(thousands[1])) return thousands[1] + thousands[2];
    return run.replace(',', '.');
  }
  return run;
}

export function normalise(text) {
  if (text.length > 500) return null;
  let s = text.toLowerCase().trim();
  s = s.replace(/^what(?:'s|’s| is)\s+/, '');
  let before;
  do {
    before = s;
    s = s.replace(/\s*(?:=|\?|\.|!|\bequals|\bis)\s*$/, '');
  } while (s !== before);

  s = numberWordsToDigits(s);

  s = s
    .replace(/\bmultiplied\s+by\b/g, '*')
    .replace(/\bdivided\s+by\b/g, '/')
    .replace(/\bper\s?cent\s+of\b/g, '%*')
    .replace(/\bper\s?cent\b/g, '%')
    .replace(/\btimes\b/g, '*')
    .replace(/\bplus\b/g, '+')
    .replace(/\bminus\b/g, '-')
    .replace(/\bover\b/g, '/')
    .replace(/(\d)\s*\bpoint\b\s*(\d)/g, '$1.$2')
    .replace(/%\s*of\b/g, '%*'); // dictation writes "18% of 240"

  s = s
    .replace(/[×·]/g, '*')
    .replace(/(\d|\)|%)\s*x\s*(?=\d|\(|\.|-)/g, '$1*')
    .replace(/[÷:]/g, '/')
    .replace(/[−–—]/g, '-');

  if (!/^[\d.,+\-*/%()\s]*$/.test(s)) return null;

  let unreadable = false;
  s = s.replace(/[\d.,]+/g, (run) => {
    const number = readNumber(run);
    if (number === null) unreadable = true;
    return number ?? run;
  });
  if (unreadable) return null;

  // Two numbers with only a space between them are not a sum.
  if (/[\d.]\s+[\d.]/.test(s)) return null;

  const expr = s.replace(/\s+/g, '');
  const result = evaluate(expr);
  if (!result.ok && (result.error === 'syntax' || result.error === 'incomplete')) return null;
  return expr;
}

// Canonical form to what the display shows: 240*18% becomes 240 × 18 %
export function pretty(expr) {
  const SIGNS = { '*': '×', '/': '÷', '+': '+', '-': '−' };
  let out = '';
  for (let i = 0; i < expr.length; i += 1) {
    const char = expr[i];
    const previous = i > 0 ? expr[i - 1] : null;
    if (char === '%') {
      out += ' %';
    } else if (!(char in SIGNS)) {
      out += char;
    } else if (previous === 'e') {
      out += char; // the sign inside 1e+21
    } else if (char === '-' && (previous === null || '+-*/('.includes(previous))) {
      out += '−'; // a minus sign in front of a number
    } else {
      out += ` ${SIGNS[char]} `;
    }
  }
  return out.trim();
}

// ---------------------------------------------------------------------------
// Keys, display text and remembering
//
// The calculator's whole state is one small object:
//   expr  the sum so far, in canonical form
//   done  true after "=" or after a written sum was read
//   note  null, 'written' or 'unreadable' (what the pencil last did)
//   raw   the text the pencil delivered
// ---------------------------------------------------------------------------

export function createState() {
  return { expr: '', done: false, note: null, raw: '' };
}

// The answer of a finished sum as text, or null when it has no number.
function answerOf(expr) {
  const result = evaluate(expr);
  return result.ok ? String(result.value) : null;
}

export function press(state, key) {
  const { expr, done } = state.note === 'unreadable' ? createState() : state;
  const next = (newExpr, newDone = false) => ({ expr: newExpr, done: newDone, note: null, raw: '' });
  const ignore = () => next(expr, done);
  const last = expr.slice(-1);
  const currentNumber = expr.match(/[\d.]*$/)[0];

  if (key === 'clear') return createState();
  if (key === 'back') return next(expr.slice(0, -1));
  if (key === '=') return evaluate(expr).ok ? next(expr, true) : ignore();

  if (/^\d$/.test(key)) {
    if (done) return next(key);
    if (last === '%' || last === ')') return ignore();
    if (currentNumber === '0') return next(expr.slice(0, -1) + key);
    return next(expr + key);
  }

  if (key === '.') {
    if (done) return next('0.');
    if (last === '%' || last === ')') return ignore();
    if (currentNumber.includes('.')) return ignore();
    return next(expr + (currentNumber === '' ? '0.' : '.'));
  }

  if (key === '%' || '+-*/'.includes(key)) {
    // After "=", carry on from the answer.
    let base = expr;
    if (done) {
      const answer = answerOf(expr);
      if (answer === null) return ignore();
      base = answer;
    }
    base = base.replace(/\.$/, '');

    if (key === '%') return /[\d)]$/.test(base) ? next(base + '%') : ignore();

    if (/[+\-*/]$/.test(base)) {
      // An operator after an operator replaces it.
      const withoutOperator = base.replace(/[+\-*/]+$/, '');
      if (withoutOperator === '') return key === '-' ? next('-') : ignore();
      return next(withoutOperator + key);
    }
    if (base === '' || base.endsWith('(')) return key === '-' ? next(base + '-') : ignore();
    return next(base + key);
  }

  return ignore();
}

// The pencil delivered some text.
export function write(state, text) {
  const expr = normalise(text);
  if (expr === null) return { expr: '', done: false, note: 'unreadable', raw: text };
  return { expr, done: true, note: 'written', raw: text };
}

// The answer to show for a sum that may still be unfinished: the answer of
// the longest beginning of it that works out.
function answerText(expr) {
  let rest = expr;
  for (;;) {
    const result = evaluate(rest);
    if (result.ok) return format(result.value);
    if (result.error === 'divide-by-zero') return "Can't divide by 0";
    if (result.error === 'too-large') return 'Too large';
    if (rest === '') return '0';
    rest = rest.slice(0, -1);
  }
}

export function view(state) {
  if (state.note === 'unreadable') {
    const raw = state.raw.trim();
    return {
      label: "Couldn't read that",
      line: raw.length > 40 ? `${raw.slice(0, 39)}…` : raw,
      answer: '—',
    };
  }
  let label = '';
  if (state.note === 'written') label = 'Read from your writing';
  else if (state.expr === '') label = 'Swipe to move, pinch to press';
  return { label, line: pretty(state.expr), answer: answerText(state.expr) };
}

export function save(state) {
  return JSON.stringify({ expr: state.expr, done: state.done });
}

// Anything damaged or unexpected gives an empty calculator.
export function restore(json) {
  try {
    const data = JSON.parse(json);
    if (data === null || typeof data !== 'object' || Array.isArray(data)) return createState();
    if (typeof data.expr !== 'string' || typeof data.done !== 'boolean') return createState();
    if (data.expr.length > 200 || !/^[\d.+\-*/%()e]*$/.test(data.expr)) return createState();
    return { expr: data.expr, done: data.done && evaluate(data.expr).ok, note: null, raw: '' };
  } catch {
    return createState();
  }
}
