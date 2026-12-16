// Each operation takes the current calculator result. Only the display rounds it.
export const science = [
  { id: 'sqrt',       label: '√x',   title: 'Square root' },
  { id: 'square',     label: 'x²',   title: 'Square' },
  { id: 'cube',       label: 'x³',   title: 'Cube' },
  { id: 'sin',        label: 'sin',  title: 'Sine (degrees)' },
  { id: 'cos',        label: 'cos',  title: 'Cosine (degrees)' },
  { id: 'tan',        label: 'tan',  title: 'Tangent (degrees)' },
  { id: 'log10',      label: 'log',  title: 'Base 10 log' },
  { id: 'ln',         label: 'ln',   title: 'Natural log' },
  { id: 'exp',        label: 'eˣ',   title: 'Exponential' },
  { id: 'reciprocal', label: '1/x',  title: 'Reciprocal' },
  { id: 'abs',        label: '|x|',  title: 'Absolute value' },
  { id: 'negate',     label: '±',    title: 'Change sign' },
];

function checked(value) {
  if (!Number.isFinite(value)) throw new RangeError('Too large');
  return value === 0 ? 0 : value;
}

// Measure from the nearest right angle so e.g. cos(90°) is exactly zero,
// and angles very close to a pole of tan keep their small difference.
function trig(id, degrees) {
  const angle = degrees % 360;
  const turns = Math.round(angle / 90);
  const radians = (angle - turns * 90) * Math.PI / 180;
  const s = Math.sin(radians);
  const c = Math.cos(radians);
  const quadrant = (turns + 4) % 4;
  const sin = [s, c, -s, -c][quadrant];
  const cos = [c, -s, -c, s][quadrant];
  if (id === 'sin') return sin;
  if (id === 'cos') return cos;
  if (cos === 0) throw new RangeError('Tangent undefined');
  return sin / cos;
}

export function scientific(id, value) {
  if (!Number.isFinite(value)) throw new RangeError('Enter a number');
  switch (id) {
    case 'sin':
    case 'cos':
    case 'tan':
      return checked(trig(id, value));
    case 'sqrt':
      if (value < 0) throw new RangeError('Use zero or more');
      return checked(Math.sqrt(value));
    case 'square': return checked(value ** 2);
    case 'cube': return checked(value ** 3);
    case 'reciprocal':
      if (value === 0) throw new RangeError("Can't divide by 0");
      return checked(1 / value);
    case 'log10':
    case 'ln':
      if (value <= 0) throw new RangeError('Use a positive number');
      return id === 'log10' ? Math.log10(value) : Math.log(value);
    case 'exp': return checked(Math.exp(value));
    case 'abs': return Math.abs(value);
    case 'negate': return checked(-value);
    default: throw new RangeError('Unknown function');
  }
}

function amounts(result, detail, detailLabel) {
  return { result: checked(result), detail: checked(detail), detailLabel };
}

// Pass percentages as points, e.g. 19 for 19%. The input to markup and
// margin is cost. Markup is a share of cost, margin a share of sale price.
export function trade(id, amount, percent, people = 1) {
  if (!Number.isFinite(amount) || amount < 0) throw new RangeError('Use zero or more');
  if (!Number.isFinite(percent) || percent < 0) throw new RangeError('Invalid percent');
  const rate = percent / 100;
  const change = amount * rate;
  const remaining = (100 - percent) / 100;
  switch (id) {
    case 'discount':
    case 'share':
      if (percent > 100) throw new RangeError('Maximum is 100%');
      return id === 'discount'
        ? amounts(amount * remaining, change, 'Saved')
        : amounts(change, amount * remaining, 'Remainder');
    case 'tax-add': return amounts(amount + change, change, 'Tax');
    case 'tax-remove': {
      const net = amount / (1 + rate);
      return amounts(net, net * rate, 'Tax');
    }
    case 'tip': return amounts(amount + change, change, 'Tip');
    case 'split': {
      if (!Number.isInteger(people) || people < 1 || people > 999) {
        throw new RangeError('Use 1–999 people');
      }
      const total = amount + change;
      return amounts(total / people, total, 'Total incl. tip');
    }
    case 'markup': return amounts(amount + change, change, 'Profit');
    case 'margin': {
      if (percent >= 100) throw new RangeError('Use less than 100%');
      const price = amount / remaining;
      return amounts(price, price * rate, 'Profit');
    }
    default: throw new RangeError('Unknown tool');
  }
}
