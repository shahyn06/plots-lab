/* Run: node tests/values.test.js — the maths behind the values table and its CSV (no dependencies). */
const assert = require('assert');
const S = require('./load.js');
let passed = 0, failed = 0;
function test(name, fn) { try { fn(); passed++; console.log('  ok   ' + name); } catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + e.message); } }
const f = expr => S.compile(expr, 'x').f;

console.log('Step and range');
test('valuesStep gives 1-2-5 steps', () => {
  [[1.2, 1], [0.6, 0.5], [2, 2], [4, 5], [9, 10], [0.02, 0.02], [30, 20], [0, 1], [NaN, 1], [-3, 1]].forEach(([raw, want]) => assert.strictEqual(S.valuesStep(raw), want, 'valuesStep(' + raw + ')'));
});
test('range follows the view: [-6, 6] -> -6..6 step 1', () => assert.deepStrictEqual(Object.assign({}, S.valuesRange(-6, 6)), { from: -6, to: 6, step: 1 }));
test('range lands on multiples of the step: [-3.14, 3.14] -> -3..3 step 0.5', () => assert.deepStrictEqual(Object.assign({}, S.valuesRange(-3.14, 3.14)), { from: -3, to: 3, step: 0.5 }));
test('no floating-point dust in the numbers: 0..1 step 0.1 has x = 0.3 exactly', () => {
  const t = S.valuesTable([f('x')], 0, 1, 0.1, 1000);
  assert.strictEqual(t.xs.length, 11); assert.strictEqual(t.xs[3], 0.3); assert.strictEqual(t.xs[10], 1);
});

console.log('Table');
test('13 rows for -6..6 step 1, and the values are right', () => {
  const t = S.valuesTable([f('sin(x)'), f('x^2')], -6, 6, 1, 1000);
  assert.strictEqual(t.xs.length, 13); assert.strictEqual(t.cols.length, 2);
  assert.ok(Math.abs(t.cols[0][6]) < 1e-15);                 // sin(0)
  assert.strictEqual(t.cols[1][0], 36); assert.strictEqual(t.cols[1][12], 36);
});
test('undefined values become null: 1/x at 0, sqrt of a negative, a function that throws', () => {
  const t = S.valuesTable([f('1/x'), f('sqrt(x)'), () => { throw new Error('boom'); }], -1, 1, 1, 1000);
  assert.deepStrictEqual(Array.from(t.cols[0]), [-1, null, 1]);   // Array.from: the sandbox has its own Array prototype
  assert.deepStrictEqual(Array.from(t.cols[1]), [null, 0, 1]);
  assert.deepStrictEqual(Array.from(t.cols[2]), [null, null, null]);
});
test('bad inputs are an error, not an exception', () => {
  [[0, 1, 0], [0, 1, -1], [5, 1, 1], [NaN, 1, 1], [0, Infinity, 1], [0, 1, NaN]].forEach(a => {
    const t = S.valuesTable([f('x')], a[0], a[1], a[2], 1000); assert.strictEqual(t.error, true, JSON.stringify(a)); assert.strictEqual(t.xs.length, 0);
  });
});
test('a huge range is cut at the row limit and says so', () => {
  const t = S.valuesTable([f('x')], 0, 1e6, 1, S.VALUES_MAX_ROWS);
  assert.strictEqual(t.xs.length, S.VALUES_MAX_ROWS); assert.strictEqual(t.clamped, true);
  assert.strictEqual(S.valuesTable([f('x')], 0, 10, 1, 1000).clamped, false);
});
test('works with the slider constants folded in', () => {
  const P = { values: { a: 3, b: 1, c: 1, d: 1 }, used: {} };
  const t = S.valuesTable([S.compile('a*x^2', 'x', P).f], 0, 2, 1, 1000);
  assert.deepStrictEqual(Array.from(t.cols[0]), [0, 3, 12]);
});

console.log('Cell formatting');
test('fmtCell', () => {
  const c = S.fmtCell;
  assert.strictEqual(c(null), '—'); assert.strictEqual(c(0), '0'); assert.strictEqual(c(0.1 + 0.2), '0.3');
  assert.strictEqual(c(-1.5), '−1.5'); assert.strictEqual(c(1 / 3), '0.3333333'); assert.strictEqual(c(1234567.891), '1234568');
  assert.strictEqual(c(12345678), '1.2346e7'); assert.strictEqual(c(0.00001234), '1.234e−5'); assert.strictEqual(c(1e-9), '1e−9');
});

console.log('CSV');
test('header, BOM, CRLF, blanks for undefined values', () => {
  const t = S.valuesTable([f('1/x')], -1, 1, 1, 1000), csv = S.valuesCSV(['f(x)'], t);
  assert.strictEqual(csv.charCodeAt(0), 0xFEFF);
  assert.strictEqual(csv.slice(1), 'x,f(x)\r\n-1,-1\r\n0,\r\n1,1\r\n');
});
test('numbers keep 12 significant digits, not display rounding', () => {
  const t = S.valuesTable([f('x/3')], 1, 1, 1, 1000);
  assert.ok(S.valuesCSV(['f(x)'], t).includes('1,0.333333333333'));
});
test('headers with commas or quotes are escaped', () => {
  assert.strictEqual(S.csvCell('a,b'), '"a,b"'); assert.strictEqual(S.csvCell('say "hi"'), '"say ""hi"""'); assert.strictEqual(S.csvCell('plain'), 'plain');
});
test('one line per row plus the header', () => {
  const t = S.valuesTable([f('x'), f('x^2')], -6, 6, 1, 1000);
  assert.strictEqual(S.valuesCSV(['f(x)', 'g(x)'], t).trim().split('\r\n').length, 14);
});

console.log('\n' + passed + ' passed, ' + failed + ' failed'); process.exit(failed ? 1 : 0);
