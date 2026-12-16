// Each row holds a stable key, picker label, display symbol and scale in
// the group's base unit. The first pair is the default in the picker.
// Reference: NIST SP 811, Appendix B.8, and the international foot.
// https://www.nist.gov/pml/special-publication-811/nist-guide-si-appendix-b-conversion-factors/nist-guide-si-appendix-b8
// https://www.nist.gov/pml/us-surveyfoot/revised-unit-conversion-factors
// https://physics.nist.gov/cuu/Units/binary.html

const MILE_KM = 1.609344;
const FOOT_M = 0.3048;
const INCH_M = 0.0254;
const POUND_KG = 0.45359237;
const GRAVITY = 9.80665;
const US_GALLON_L = 3.785411784;
const IMP_GALLON_L = 4.54609;

const catalogue = [
  {
    id: 'temperature', title: 'Temperature',
    // Here the fourth field is the minimum legal input in that scale.
    units: [
      ['c', 'Celsius', '°C', -273.15],
      ['f', 'Fahrenheit', '°F', -459.67],
      ['k', 'Kelvin', 'K', 0],
    ],
  },
  {
    id: 'length', title: 'Length',
    units: [
      ['km', 'Kilometres', 'km', 1000],
      ['mi', 'Miles', 'mi', MILE_KM * 1000],
      ['m', 'Metres', 'm', 1],
      ['ft', 'Feet', 'ft', FOOT_M],
      ['cm', 'Centimetres', 'cm', 0.01],
      ['in', 'Inches', 'in', INCH_M],
      ['mm', 'Millimetres', 'mm', 0.001],
      ['yd', 'Yards', 'yd', 0.9144],
      ['nmi', 'Nautical miles', 'nmi', 1852],
    ],
  },
  {
    id: 'mass', title: 'Mass',
    units: [
      ['kg', 'Kilograms', 'kg', 1],
      ['lb', 'Pounds', 'lb', POUND_KG],
      ['g', 'Grams', 'g', 0.001],
      ['oz', 'Ounces', 'oz', POUND_KG / 16],
      ['mg', 'Milligrams', 'mg', 1e-6],
      ['st', 'Stone', 'st', POUND_KG * 14],
      ['t', 'Metric tonnes', 't', 1000],
      ['tonUS', 'US short tons', 'US ton', POUND_KG * 2000],
    ],
  },
  {
    id: 'volume', title: 'Volume',
    units: [
      ['l', 'Litres', 'L', 1],
      ['galUS', 'US gallons', 'US gal', US_GALLON_L],
      ['galImp', 'Imperial gallons', 'Imp gal', IMP_GALLON_L],
      ['ml', 'Millilitres', 'mL', 0.001],
      ['flozUS', 'US fluid ounces', 'US fl oz', US_GALLON_L / 128],
      ['flozImp', 'Imp fluid ounces', 'Imp fl oz', IMP_GALLON_L / 160],
      ['ptUS', 'US liquid pints', 'US pt', US_GALLON_L / 8],
      ['ptImp', 'Imperial pints', 'Imp pt', IMP_GALLON_L / 8],
      ['cupUS', 'US cups', 'US cup', US_GALLON_L / 16],
      ['tbspUS', 'US tablespoons', 'US tbsp', US_GALLON_L / 256],
      ['tspUS', 'US teaspoons', 'US tsp', US_GALLON_L / 768],
      ['m3', 'Cubic metres', 'm³', 1000],
    ],
  },
  {
    id: 'speed', title: 'Speed',
    units: [
      ['kmh', 'Kilometres/hour', 'km/h', 1],
      ['mph', 'Miles/hour', 'mph', MILE_KM],
      ['ms', 'Metres/second', 'm/s', 3.6],
      ['fts', 'Feet/second', 'ft/s', FOOT_M * 3.6],
      ['kn', 'Knots', 'kn', 1.852],
    ],
  },
  {
    id: 'area', title: 'Area',
    units: [
      ['m2', 'Square metres', 'm²', 1],
      ['ft2', 'Square feet', 'ft²', FOOT_M ** 2],
      ['ha', 'Hectares', 'ha', 10000],
      ['ac', 'Acres', 'ac', 43560 * FOOT_M ** 2],
      ['km2', 'Square kilometres', 'km²', 1e6],
      ['mi2', 'Square miles', 'mi²', (MILE_KM * 1000) ** 2],
      ['cm2', 'Square centimetres', 'cm²', 1e-4],
      ['in2', 'Square inches', 'in²', INCH_M ** 2],
      ['yd2', 'Square yards', 'yd²', 0.9144 ** 2],
    ],
  },
  {
    id: 'time', title: 'Time',
    units: [
      ['h', 'Hours', 'h', 3600],
      ['min', 'Minutes', 'min', 60],
      ['s', 'Seconds', 's', 1],
      ['ms', 'Milliseconds', 'ms', 0.001],
      ['d', 'Days', 'd', 86400],
      ['wk', 'Weeks', 'wk', 7 * 86400],
    ],
  },
  {
    id: 'data', title: 'Data size',
    units: [
      ['GB', 'Gigabytes', 'GB', 1e9],
      ['GiB', 'Gibibytes', 'GiB', 2 ** 30],
      ['MB', 'Megabytes', 'MB', 1e6],
      ['MiB', 'Mebibytes', 'MiB', 2 ** 20],
      ['TB', 'Terabytes', 'TB', 1e12],
      ['TiB', 'Tebibytes', 'TiB', 2 ** 40],
      ['kB', 'Kilobytes', 'kB', 1e3],
      ['KiB', 'Kibibytes', 'KiB', 1024],
      ['B', 'Bytes', 'B', 1],
      ['bit', 'Bits', 'bit', 1 / 8],
    ],
  },
  {
    id: 'dataRate', title: 'Data rate',
    units: [
      ['Mbps', 'Megabits/s', 'Mbit/s', 1e6],
      ['MBps', 'Megabytes/s', 'MB/s', 8e6],
      ['Gbps', 'Gigabits/s', 'Gbit/s', 1e9],
      ['GBps', 'Gigabytes/s', 'GB/s', 8e9],
      ['kbps', 'Kilobits/s', 'kbit/s', 1e3],
      ['kBps', 'Kilobytes/s', 'kB/s', 8e3],
      ['MiBps', 'Mebibytes/s', 'MiB/s', 8 * 2 ** 20],
      ['bps', 'Bits/s', 'bit/s', 1],
    ],
  },
  {
    id: 'energy', title: 'Energy',
    units: [
      ['kWh', 'Kilowatt-hours', 'kWh', 3600000],
      ['kJ', 'Kilojoules', 'kJ', 1000],
      ['J', 'Joules', 'J', 1],
      ['Wh', 'Watt-hours', 'Wh', 3600],
      ['MJ', 'Megajoules', 'MJ', 1e6],
      ['kcal', 'Kilocalories', 'kcal', 4184],
      ['cal', 'Calories', 'cal', 4.184],
      ['Btu', 'BTU (IT)', 'Btu', 1055.05585262],
    ],
  },
  {
    id: 'pressure', title: 'Pressure',
    units: [
      ['bar', 'Bar', 'bar', 1e5],
      ['psi', 'Pounds/square in', 'psi', POUND_KG * GRAVITY / INCH_M ** 2],
      ['Pa', 'Pascals', 'Pa', 1],
      ['kPa', 'Kilopascals', 'kPa', 1e3],
      ['hPa', 'Hectopascals', 'hPa', 100],
      ['mbar', 'Millibars', 'mbar', 100],
      ['atm', 'Atmospheres', 'atm', 101325],
      ['Torr', 'Torr', 'Torr', 101325 / 760],
    ],
  },
  {
    id: 'power', title: 'Power',
    units: [
      ['kW', 'Kilowatts', 'kW', 1e3],
      ['hp', 'Mechanical hp', 'hp', 550 * FOOT_M * POUND_KG * GRAVITY],
      ['PS', 'Metric hp', 'PS', 75 * GRAVITY],
      ['W', 'Watts', 'W', 1],
      ['mW', 'Milliwatts', 'mW', 0.001],
      ['MW', 'Megawatts', 'MW', 1e6],
    ],
  },
  {
    id: 'fuel', title: 'Fuel economy',
    // All but L/100 km are distances per unit volume, relative to km/L.
    units: [
      ['l100km', 'Litres/100 km', 'L/100 km', 100],
      ['mpgUS', 'Miles/US gallon', 'US mpg', MILE_KM / US_GALLON_L],
      ['mpgImp', 'Miles/imp gallon', 'Imp mpg', MILE_KM / IMP_GALLON_L],
      ['kmpl', 'Kilometres/litre', 'km/L', 1],
    ],
  },
];

export const groups = catalogue.map(({ id, title, units }) => ({
  id, title, units: units.map(([id, label, symbol]) => ({ id, label, symbol })),
}));

function temperature(value, from, to, sourceMin, targetMin) {
  if (value < sourceMin) throw new RangeError('Below absolute zero');
  if (value === sourceMin) return targetMin;
  if (from === to) return value;
  if (from === 'c') return to === 'f' ? value * 1.8 + 32 : value + 273.15;
  if (from === 'f') return to === 'c' ? (value - 32) / 1.8 : (value + 459.67) / 1.8;
  return to === 'c' ? value - 273.15 : (value - 273.15) * 1.8 + 32;
}

// Keep full precision until the caller formats the answer. Compute ratios
// before multiplying so an intermediate base value cannot overflow.
export function convert(value, groupId, fromId, toId) {
  if (!Number.isFinite(value)) throw new RangeError('Enter a number');
  const group = catalogue.find(({ id }) => id === groupId);
  const scale = key => group?.units.find(([id]) => id === key)?.[3];
  const from = scale(fromId);
  const to = scale(toId);
  if (from === undefined || to === undefined) throw new RangeError('Check units');

  let result;
  if (groupId === 'temperature') {
    result = temperature(value, fromId, toId, from, to);
  } else {
    if (groupId === 'fuel' && value <= 0) throw new RangeError('Use a positive value');
    if (fromId === toId) return value === 0 ? 0 : value;
    if (fromId === 'l100km') result = (from / to) / value;
    else if (toId === 'l100km') result = (to / from) / value;
    else result = value * (from / to);
    if (result === 0 && value !== 0) throw new RangeError('Too small');
  }
  if (!Number.isFinite(result)) throw new RangeError('Too large');
  return result === 0 ? 0 : result;
}
