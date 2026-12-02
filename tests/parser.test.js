/* Run:  node tests/parser.test.js   (no dependencies) */
const assert = require('assert');
const S = require('./load.js');

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok   ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + e.message); }
}
const ev = (expr, x, y) => S.compile(expr, y === undefined ? 'x' : 'xy').f(x === undefined ? 0.3 : x, y);
const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= (tol || 1e-9), a + ' != ' + b);
const throwsMsg = (expr, re, vars) => {
  try { S.compile(expr, vars || 'x'); } catch (e) { assert.ok(re.test(e.message), 'message was: ' + e.message); return e; }
  assert.fail('expected "' + expr + '" to throw');
};

console.log('Operator precedence');
test('2+3*4 = 14', () => near(ev('2+3*4'), 14));
test('(2+3)*4 = 20', () => near(ev('(2+3)*4'), 20));
test('minus is left-associative: 10-4-3 = 3', () => near(ev('10-4-3'), 3));
test('division is left-associative: 8/4/2 = 1', () => near(ev('8/4/2'), 1));
test('power is right-associative: 2^3^2 = 512', () => near(ev('2^3^2'), 512));
test('regression: -x^2 is -(x^2)', () => { near(ev('-x^2', 3), -9); near(ev('-x^2', -3), -9); });
test('(-x)^2 is 9', () => near(ev('(-x)^2', 3), 9));
test('-2^2 = -4', () => near(ev('-2^2'), -4));
test('2^-1 = 0.5', () => near(ev('2^-1'), 0.5));
test('2*-3 = -6', () => near(ev('2*-3'), -6));
test('--x = x and +x = x', () => { near(ev('--x', 4), 4); near(ev('+x', 4), 4); });
test('7%3 = 1', () => near(ev('7%3'), 1));

console.log('Constants, functions, input forms');
test('pi and e', () => { near(ev('pi'), Math.PI); near(ev('e'), Math.E); });
test('sin(pi/2) = 1', () => near(ev('sin(pi/2)'), 1));
test('nested: sqrt(abs(-16)) = 4', () => near(ev('sqrt(abs(-16))'), 4));
test('log10(1000) = 3', () => near(ev('log10(1000)'), 3, 1e-12));
test('log and ln are both natural: ln(e) = log(e) = 1', () => { near(ev('ln(e)'), 1); near(ev('log(e)'), 1); });
test('spaces and upper case are fine: SIN( X ) + 1', () => near(ev('SIN( X ) + 1', 0), 1));
test('unicode keys: 2×3÷6 − π', () => near(ev('2×3÷6 − π'), 1 - Math.PI));
test('every FN_TABLE entry is callable', () => {
  Object.keys(S.FN_TABLE).forEach(k => assert.strictEqual(typeof S.FN_TABLE[k], 'function', k));
});
test('3D: x and y both usable', () => near(ev('x^2 + y^2', 3, 4), 25));

console.log('Errors (message and position)');
test('empty box', () => throwsMsg('', /empty/i));
test('2x -> asks for 2*x', () => throwsMsg('2x', /2\*x/));
test('sin x -> needs brackets', () => throwsMsg('sin x', /brackets/i));
test('(1+2 -> Expected ) at the end', () => { const e = throwsMsg('(1+2', /Expected \)/); assert.strictEqual(e.pos, 4); });
test('1+ -> unexpected end', () => throwsMsg('1+', /Unexpected end/));
test('foo(1) -> unknown name with position', () => { const e = throwsMsg('foo(1)', /Unknown name "foo"/); assert.strictEqual(e.pos, 0); });
test('1 + $ -> illegal character with position', () => { const e = throwsMsg('1 + $', /isn't allowed/); assert.strictEqual(e.pos, 4); });
test('() is an error', () => throwsMsg('()', /Unexpected/));
test('y alone in 2D explains itself', () => throwsMsg('y + 1', /belongs in an inequality/));
test('1 2 -> unexpected, not silently accepted', () => throwsMsg('1 2', /Unexpected/));

console.log('Domain problems never crash');
test('1/0 is Infinity, ln(-1) and sqrt(-4) are NaN', () => {
  assert.strictEqual(ev('1/0'), Infinity);
  assert.ok(isNaN(ev('ln(-1)', 0)));
  assert.ok(isNaN(ev('sqrt(-4)', 0)));
});
test('sampleFn turns non-finite values into gaps (null)', () => {
  const s = S.sampleFn(S.compile('1/x', 'x').f, -1, 1, 20);   // x=0 is sampled exactly
  assert.strictEqual(s.pts[10].y, null);
  assert.ok(s.pts.filter(p => p.y !== null).length === 20);
  assert.ok(isFinite(s.mn) && isFinite(s.mx));
});

console.log('Inequalities');
test('splitIneq basics', () => {
  const r = S.splitIneq('y > x^2');
  assert.deepStrictEqual([r.lhs.trim(), r.op, r.rhs.trim()], ['y', '>', 'x^2']);
  assert.strictEqual(S.splitIneq('y <= x').op, '<=');
  assert.strictEqual(S.splitIneq('y ≥ x').op, '>=');
  assert.strictEqual(S.splitIneq('sin(x)'), null);
});
test('only one sign allowed; both sides required', () => {
  assert.throws(() => S.splitIneq('1 < x < 3'));
  assert.throws(() => S.splitIneq('y >'));
});
test('ineqTest', () => {
  const e = { op: '>', lf: S.compile('y', 'xy').f, rf: S.compile('x^2', 'xy').f };
  assert.strictEqual(S.ineqTest(e, 1, 2), true);
  assert.strictEqual(S.ineqTest(e, 1, 0.5), false);
  assert.strictEqual(S.ineqTest({ op: '>', lf: () => NaN, rf: () => 0 }, 0, 0), false);
});

console.log('Calculus helpers');
test('cumulative: integral of x from 0 is x^2/2', () => {
  const pts = S.sampleFn(x => x, 0, 4, 400).pts;
  const c = S.cumulative(pts);
  near(c[c.length - 1].y, 8, 1e-9);
});
test('derivSeries: (x^3)\' = 3x^2 and (x^3)\'\' = 6x, including both ends', () => {
  const pts = S.sampleFn(x => x * x * x, -2, 2, 200).pts, d = S.derivSeries(pts);
  d.d1.forEach(p => near(p.y, 3 * p.x * p.x, 1e-3));          // central error is h^2 * f''' / 6
  d.d2.forEach(p => near(p.y, 6 * p.x, 1e-6));
  assert.ok(d.d1[0].y !== null && d.d1[d.d1.length - 1].y !== null, 'ends are filled');
});
test('derivSeries: sin -> cos', () => {
  const d = S.derivSeries(S.sampleFn(Math.sin, 0, 6, 600).pts);
  d.d1.forEach(p => near(p.y, Math.cos(p.x), 1e-3));
  d.d2.forEach(p => near(p.y, -Math.sin(p.x), 1e-3));
});
test('derivSeries leaves a gap next to a gap', () => {
  const pts = S.sampleFn(x => (x === 0 ? NaN : x), -1, 1, 20).pts, d = S.derivSeries(pts);
  assert.strictEqual(d.d1[9].y, null); assert.strictEqual(d.d1[10].y, null); assert.strictEqual(d.d1[11].y, null);
});
test('simpson: integral of sin over [0, pi] = 2', () => near(S.simpson(Math.sin, 0, Math.PI, 2000), 2, 1e-9));

console.log('Auto-scale (robustRange)');
const rr = (expr, a, b) => S.robustRange(S.sampleFn(S.compile(expr, 'x').f, a, b, 400).pts.map(p => p.y));
test('tan(x): view is a sane window, not +-418', () => { const r = rr('tan(x)', -6, 6); assert.ok(r.mx < 15 && r.mn > -15, JSON.stringify(r)); });
test('1/x and 1/x^2 are clipped to the bulk', () => {
  const a = rr('1/x', -6, 6), b = rr('1/(x^2)', -6, 6);
  assert.ok(a.mx < 8 && a.mn > -8, JSON.stringify(a));
  assert.ok(b.mx < 8, JSON.stringify(b));
});
test('ordinary curves keep their exact min/max', () => {
  ['sin(x)', 'x^3', 'x^2', 'exp(x)', 'sin(x)*exp(-x^2/6)', 'abs(x)'].forEach(e => {
    const raw = S.sampleFn(S.compile(e, 'x').f, -6, 6, 400), r = rr(e, -6, 6);
    near(r.mn, raw.mn, 1e-12); near(r.mx, raw.mx, 1e-12);
  });
});
test('a narrow spike keeps its peak: exp(-100x^2)', () => { near(rr('exp(-100*x^2)', -6, 6).mx, 1, 1e-9); });
test('degenerate inputs', () => {
  assert.strictEqual(S.robustRange([]).mn, Infinity);
  assert.deepStrictEqual(Object.assign({}, S.robustRange([1, 2, null, NaN])), { mn: 1, mx: 2 });
});

console.log('Constants a, b, c, d (sliders)');
const withP = (expr, vals, vars) => {
  const P = { values: Object.assign({ a: 1, b: 1, c: 1, d: 1 }, vals), used: {} };
  return { c: S.compile(expr, vars || 'x', P), P };
};
test('a*sin(b*x) uses the slider values', () => {
  const r = withP('a*sin(b*x)', { a: 2, b: 3 });
  near(r.c.f(0.5), 2 * Math.sin(1.5));
  assert.deepStrictEqual(Object.keys(r.P.used).sort(), ['a', 'b']);
});
test('only the constants that appear are reported', () => {
  assert.deepStrictEqual(Object.keys(withP('x^2 + c', {}).P.used), ['c']);
  assert.deepStrictEqual(Object.keys(withP('sin(x)', {}).P.used), []);
});
test('new value means a new compile with the new number', () => {
  near(withP('a*x', { a: 5 }).c.f(2), 10);
  near(withP('a*x', { a: -1.5 }).c.f(2), -3);
});
test('function names are not mistaken for constants (abs, ceil, cosh)', () => {
  const r = withP('abs(x) + ceil(x) + cosh(x)', {});
  assert.deepStrictEqual(Object.keys(r.P.used), []);
});
test('works in 3D and inside inequalities', () => {
  near(withP('a*x + b*y', { a: 2, b: 3 }, 'xy').c.f(1, 1), 5);
  near(withP('a', { a: 4 }, 'xy').c.f(0, 0), 4);
});
test('e and pi are still constants, and without a params object a is unknown', () => {
  near(withP('e + pi', {}).c.f(0), Math.E + Math.PI);
  throwsMsg('a*x', /Unknown name "a"/);
});
test('2a asks for 2*a', () => { try { withP('2a', {}); assert.fail('no throw'); } catch (e) { assert.ok(/2\*x/.test(e.message)); } });

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
