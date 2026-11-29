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
  return String(rounded === 0 ? 0 : rounded);
}
