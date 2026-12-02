/* Run: node tests/pwa.test.js — checks the install files agree with each other.
   (cache.addAll() fails the whole service-worker install if one listed file is missing.) */
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
let passed = 0, failed = 0;
function test(name, fn) { try { fn(); passed++; console.log('  ok   ' + name); } catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + e.message); } }
const pngSize = f => { const b = fs.readFileSync(path.join(root, f)); assert.strictEqual(b.slice(1, 4).toString(), 'PNG', f + ' is not a PNG'); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
const norm = u => u.replace(/^\.\//, '');

const html = read('index.html'), manifest = JSON.parse(read('manifest.webmanifest')), sw = read('sw.js');

test('manifest icons exist and have the sizes they claim', () => {
  manifest.icons.forEach(i => {
    assert.ok(fs.existsSync(path.join(root, norm(i.src))), i.src + ' is missing');
    if (i.type === 'image/png') { const [w, h] = pngSize(norm(i.src)); assert.strictEqual(w + 'x' + h, i.sizes, i.src); }
  });
});
test('there is a 192, a 512 and a maskable icon', () => {
  const has = (size, purpose) => manifest.icons.some(i => i.sizes === size && i.purpose === purpose);
  assert.ok(has('192x192', 'any') && has('512x512', 'any') && has('512x512', 'maskable'));
});
test('apple-touch-icon is 180x180 and linked from the page', () => {
  const m = /<link rel="apple-touch-icon" href="([^"]+)"/.exec(html); assert.ok(m, 'no apple-touch-icon link');
  assert.deepStrictEqual(pngSize(norm(m[1])), [180, 180]);
});
test('the iOS and maskable icons are opaque in the corner (iOS paints transparency black)', () => {
  const zlib = require('zlib');
  const firstPixel = f => {                       // first pixel never depends on a neighbour, whatever the row filter
    const b = fs.readFileSync(path.join(root, f)); let o = 8, idat = [], type;
    while (o < b.length) { const len = b.readUInt32BE(o); type = b.slice(o + 4, o + 8).toString(); if (type === 'IDAT') idat.push(b.slice(o + 8, o + 8 + len)); o += 12 + len; }
    const raw = zlib.inflateSync(Buffer.concat(idat)), ch = b[25] === 6 ? 4 : 3;
    return Array.from(raw.slice(1, 1 + ch));
  };
  ['icons/apple-touch-icon.png', 'icons/maskable-512.png'].forEach(f => { const px = firstPixel(f); assert.ok(px.length === 3 || px[3] === 255, f + ' corner pixel ' + px); });
  const any = firstPixel('icons/icon-512.png'); assert.strictEqual(any[3], 0, 'the "any" icon keeps its rounded transparent corners');
});
test('theme colour matches between page and manifest', () => {
  const m = /<meta name="theme-color" content="([^"]+)"/.exec(html);
  assert.strictEqual(m[1].toLowerCase(), manifest.theme_color.toLowerCase());
});
test('viewport covers the notch and the page pads for safe areas', () => {
  assert.ok(/viewport-fit=cover/.test(html));
  assert.ok(/env\(safe-area-inset-top\)/.test(html) && /env\(safe-area-inset-bottom\)/.test(html));
});
test('every file in the page head icons and manifest is pre-cached by the service worker', () => {
  const listed = (/const ASSETS = \[([\s\S]*?)\];/.exec(sw)[1].match(/"([^"]+)"/g) || []).map(x => norm(x.slice(1, -1)));
  manifest.icons.forEach(i => assert.ok(listed.includes(norm(i.src)), i.src + ' not in ASSETS'));
  assert.ok(listed.includes('icons/apple-touch-icon.png') && listed.includes('manifest.webmanifest') && listed.includes('index.html'));
  listed.filter(x => x && x !== '').forEach(x => assert.ok(fs.existsSync(path.join(root, x)), x + ' listed but missing'));
});
test('no empty data: favicon overriding the SVG icon', () => assert.ok(!/rel="icon" href="data:,"/.test(html)));
test('service worker has a version string', () => assert.ok(/const VERSION = "v\d+"/.test(sw)));
test('fonts are self-hosted: no Google Fonts requests anywhere', () => {
  assert.ok(!/fonts\.googleapis\.com|fonts\.gstatic\.com/.test(html), 'index.html still loads Google Fonts');
  assert.ok(!/fonts\.googleapis\.com|fonts\.gstatic\.com/.test(sw), 'sw.js still special-cases Google Fonts');
});
test('every @font-face file exists locally and is pre-cached by the service worker', () => {
  const srcs = [...html.matchAll(/@font-face\s*{[^}]*?src:\s*url\((\.\/[^)]+\.woff2)\)/g)].map(m => norm(m[1]));
  assert.ok(srcs.length >= 3, 'expected at least 3 local @font-face files, found ' + srcs.length);
  const listed = (/const ASSETS = \[([\s\S]*?)\];/.exec(sw)[1].match(/"([^"]+)"/g) || []).map(x => norm(x.slice(1, -1)));
  srcs.forEach(s => {
    assert.ok(fs.existsSync(path.join(root, s)), s + ' is missing');
    assert.ok(listed.includes(s), s + ' not in ASSETS (it would not be cached for offline)');
  });
});
console.log('\n' + passed + ' passed, ' + failed + ' failed'); process.exit(failed ? 1 : 0);
