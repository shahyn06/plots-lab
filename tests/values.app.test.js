/* App-level check of the values table: runs the real index.html in jsdom with a stubbed canvas.
   Needs jsdom:  npm i --no-save jsdom   then   node tests/values.app.test.js */
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let failed = 0;
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) failed++; };

function open(search) {
  const errors = [], downloads = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => errors.push((e.detail && e.detail.stack || e.message).split('\n').slice(0, 3).join(' | ')));
  vc.on('error', e => errors.push('console.error: ' + e));
  const dom = new JSDOM(html, {
    url: 'https://example.test/plots-lab/index.html' + search,
    runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      const ctx = new Proxy({}, { get(t, k) {
        if (k === 'measureText') return () => ({ width: 10 });
        if (k === 'canvas') return {};
        if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop() {} });
        if (k === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
        if (k in t) return t[k];
        return function () {};
      }, set(t, k, v) { t[k] = v; return true; } });
      w.HTMLCanvasElement.prototype.getContext = () => ctx;
      w.matchMedia = w.matchMedia || (q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
      w.ResizeObserver = class { observe() {} disconnect() {} };
      w.Worker = undefined;
      Object.defineProperty(w.HTMLElement.prototype, 'clientWidth', { get() { return 800; } });
      Object.defineProperty(w.HTMLElement.prototype, 'clientHeight', { get() { return 500; } });
      w.HTMLElement.prototype.getBoundingClientRect = function () { return { left: 0, top: 0, width: 800, height: 500, right: 800, bottom: 500 }; };
      w.HTMLElement.prototype.scrollIntoView = function () {};
      // catch the CSV download instead of navigating
      w.URL.createObjectURL = blob => { downloads.push({ blob }); return 'blob:test'; };
      w.URL.revokeObjectURL = () => {};
      w.HTMLAnchorElement.prototype.click = function () { if (this.download) downloads[downloads.length - 1].name = this.download; };
    }
  });
  return { w: dom.window, d: dom.window.document, errors, downloads };
}
const rows = d => [...d.querySelectorAll('#valuesTable tbody tr')].map(tr => [...tr.children].map(td => td.textContent));
const readBlob = (w, blob) => new Promise(res => { const r = new w.FileReader(); r.onload = () => res(r.result); r.readAsText(blob); });   // note: this drops a UTF-8 BOM
const readBytes = (w, blob) => new Promise(res => { const r = new w.FileReader(); r.onload = () => res(new Uint8Array(r.result)); r.readAsArrayBuffer(blob); });
const change = (w, el, v) => { el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); };

(async () => {
  console.log('Values table, one function');
  let { w, d, errors, downloads } = open('?f=sin(x)*exp(-x^2/6)');
  await sleep(700);
  const panel = d.getElementById('valuesPanel'), btn = d.getElementById('valuesBtn');
  ok(!panel.classList.contains('open') && btn.getAttribute('aria-pressed') === 'false', 'table starts closed');
  btn.click(); await sleep(300);
  ok(panel.classList.contains('open') && btn.getAttribute('aria-pressed') === 'true', 'Table button opens the panel');
  ok(d.getElementById('vFrom').value === '-6' && d.getElementById('vTo').value === '6' && d.getElementById('vStep').value === '1', 'range follows the visible x-range: -6 .. 6 step 1');
  let r = rows(d);
  ok(r.length === 13 && r[0][0] === '−6' && r[6][0] === '0', '13 rows, from −6 to 6: first ' + r[0][0] + ', middle ' + r[6][0]);
  ok(Math.abs(parseFloat(r[7][1]) - Math.sin(1) * Math.exp(-1 / 6)) < 1e-6, 'f(1) matches sin(1)·exp(−1/6) = ' + (Math.sin(1) * Math.exp(-1 / 6)).toFixed(7));
  ok(d.getElementById('vInfo').textContent === '13 rows', 'row count is reported');

  change(w, d.getElementById('vStep'), '0.5'); await sleep(300);
  ok(rows(d).length === 25, 'step 0.5 -> 25 rows');
  change(w, d.getElementById('vStep'), '0'); await sleep(300);
  ok(rows(d).length === 0 && d.getElementById('vStep').classList.contains('invalid'), 'step 0 -> empty table and a flagged input, no crash');
  change(w, d.getElementById('vStep'), '1'); change(w, d.getElementById('vFrom'), '2'); await sleep(300);
  ok(rows(d).length === 5 && !d.getElementById('vStep').classList.contains('invalid'), 'from 2 to 6 -> 5 rows, flag cleared');
  d.querySelector('[data-action="valuesview"]').click(); await sleep(300);
  ok(d.getElementById('vFrom').value === '-6' && rows(d).length === 13, 'View button goes back to the visible range');

  console.log('CSV');
  d.querySelector('[data-action="valuescsv"]').click(); await sleep(100);
  ok(downloads.length === 1 && downloads[0].name === 'plots-lab-values.csv', 'CSV download starts with a sensible file name');
  const csv = await readBlob(w, downloads[0].blob);
  const bytes = await readBytes(w, downloads[0].blob);
  ok(bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF, 'CSV starts with a UTF-8 BOM (Excel)');
  ok(csv.split('\r\n')[0] === 'x,f(x)' && csv.trim().split('\r\n').length === 14, 'CSV has header "x,f(x)" and 13 data rows');

  console.log('3D hides the table');
  d.getElementById('tab3d').click(); await sleep(300);
  ok(w.getComputedStyle(panel).display === 'none', 'panel is hidden in 3D');
  d.getElementById('tab2d').click(); await sleep(500);
  ok(panel.classList.contains('open') && rows(d).length > 0 && w.getComputedStyle(panel).display === 'block', 'and is back in 2D with its rows');
  ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' ; ') : ''));
  w.close();

  console.log('Several functions, slider constants, undefined values');
  ({ w, d, errors, downloads } = open('?f=a*x&f2=1/x&p=a:2'));
  await sleep(700);
  d.getElementById('valuesBtn').click(); await sleep(300);
  const heads = [...d.querySelectorAll('#valuesTable thead th')];
  ok(heads.length === 3, 'one column per function (x, f, g): ' + heads.map(h => h.textContent).join(' | '));
  r = rows(d);
  const at = x => r.find(row => row[0] === (x < 0 ? '−' + (-x) : '' + x));
  ok(at(3)[1] === '6' && at(3)[2] === '0.3333333', 'f(3) = 6 and g(3) = 1/3');
  ok(at(0)[1] === '0' && at(0)[2] === '—', 'g(0) = 1/0 is shown as an em dash');
  const rangeA = d.getElementById('prange-a'); change(w, rangeA, '5'); await sleep(450);
  ok(at.call(null, 3) && rows(d).find(row => row[0] === '3')[1] === '15', 'moving the slider updates the table (f(3) = 15)');
  d.querySelector('[data-action="valuescsv"]').click(); await sleep(100);
  const csv2 = (await readBlob(w, downloads[0].blob)).split('\r\n');
  ok(csv2[0] === 'x,f(x),g(x)' && csv2.includes('0,0,') && csv2.includes('3,15,0.333333333333'), 'CSV: two columns, blank for the undefined value, full precision');
  ok(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' ; ') : ''));
  w.close();

  console.log('\n' + (failed ? failed + ' FAILED' : 'all passed'));
  process.exit(failed ? 1 : 0);
})();
