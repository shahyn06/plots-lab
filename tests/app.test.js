/* App-level smoke test of the sliders: runs the real index.html in jsdom with a stubbed canvas.
   Needs jsdom:  npm i --no-save jsdom   then   node tests/app.test.js */
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs');
const html = fs.readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8');
const errors = [];
const vc = new VirtualConsole();
vc.on('jsdomError', e => errors.push('jsdomError: ' + (e.detail && e.detail.stack || e.message).split('\n').slice(0,3).join(' | ')));
vc.on('error', e => errors.push('console.error: ' + e));
const dom = new JSDOM(html, {
  url: 'https://example.test/plots-lab/index.html?f=a*sin(b*x)&p=a:2.5,b:3',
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
    w.HTMLCanvasElement.prototype.toBlob = function (cb) { cb(new w.Blob([''])); };
    w.matchMedia = w.matchMedia || (q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
    w.ResizeObserver = class { observe() {} disconnect() {} };
    w.Worker = undefined;                       // force the main-thread fallback for 3D
    Object.defineProperty(w.HTMLElement.prototype, 'clientWidth', { get() { return 800; } });
    Object.defineProperty(w.HTMLElement.prototype, 'clientHeight', { get() { return 500; } });
    w.HTMLElement.prototype.getBoundingClientRect = function () { return { left: 0, top: 0, width: 800, height: 500, right: 800, bottom: 500 }; };
    w.HTMLElement.prototype.scrollIntoView = function () {};
  }
});
const w = dom.window, d = w.document;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) process.exitCode = 1; };
(async () => {
  await sleep(900);
  const panel = d.getElementById('paramPanel');
  ok(panel.style.display === 'block', 'panel is shown for a*sin(b*x) opened from a share link');
  ok(d.getElementById('prange-a') && d.getElementById('prange-b') && !d.getElementById('prange-c'), 'one slider for a and one for b, none for c');
  ok(d.getElementById('pnum-a').value === '2.5' && d.getElementById('pnum-b').value === '3', 'values from ?p=a:2.5,b:3 are applied');
  ok(/a = 2\.5, b = 3/.test(d.getElementById('plotTitle').textContent), 'plot title shows the values: ' + d.getElementById('plotTitle').textContent.trim());

  const rangeA = d.getElementById('prange-a');
  const before = rangeA;
  rangeA.value = '4'; rangeA.dispatchEvent(new w.Event('input', { bubbles: true }));
  await sleep(100);
  ok(d.getElementById('prange-a') === before, 'dragging does not rebuild the slider element');
  ok(/a = 4/.test(d.getElementById('plotTitle').textContent), 're-plotted with a = 4');
  await sleep(600);
  ok(/p=a%3A4%2Cb%3A3|p=a:4,b:3/.test(w.location.search), 'share link updated after a pause: ' + w.location.search);

  const num = d.getElementById('pnum-b');
  num.value = '-2.25'; num.dispatchEvent(new w.Event('input', { bubbles: true }));
  await sleep(100);
  ok(/b = -2\.25/.test(d.getElementById('plotTitle').textContent) && d.getElementById('prange-b').value === '-2.25', 'typing an exact value moves the slider too');

  // animation
  d.querySelector('[data-param="a"]').click();
  const a0 = d.getElementById('pnum-a').value;
  await sleep(500);
  const a1 = d.getElementById('pnum-a').value;
  ok(a0 !== a1 && d.querySelector('[data-param="a"]').textContent === '⏸', 'animation moves a (' + a0 + ' -> ' + a1 + ') and shows pause');
  d.querySelector('[data-param="a"]').click();
  const stopAt = d.getElementById('pnum-a').value; await sleep(300);
  ok(d.getElementById('pnum-a').value === stopAt && d.querySelector('[data-param="a"]').textContent === '▶', 'pause stops it');

  // editing the formula changes which sliders exist
  const inp = d.getElementById('expr');
  inp.value = 'a*x^2 + c'; inp.dispatchEvent(new w.Event('input', { bubbles: true }));
  await sleep(700);
  ok(d.getElementById('prange-c') && !d.getElementById('prange-b'), 'sliders follow the formula (a, c now)');
  ok(d.getElementById('pnum-a').value === stopAt, 'a keeps its value (' + stopAt + ') across the rebuild');
  inp.value = 'sin(x)'; inp.dispatchEvent(new w.Event('input', { bubbles: true }));
  await sleep(700);
  ok(panel.style.display === 'none' && !/p=/.test(w.location.search), 'no constants -> panel hidden and no p= in the link');

  // invalid input keeps the last panel (no flicker while typing)
  inp.value = 'a*sin(b*'; inp.dispatchEvent(new w.Event('input', { bubbles: true })); await sleep(700);
  ok(inp.classList.contains('invalid'), 'half-typed expression is flagged invalid without crashing');

  // help lives behind the glowing bulb button in the corner
  const helpBtn = d.getElementById('helpBtn'), helpOv = d.getElementById('helpOverlay');
  ok(helpBtn && helpOv && !helpOv.classList.contains('open'), 'tutorial is hidden until the bulb is pressed');
  helpBtn.click();
  ok(helpOv.classList.contains('open') && helpBtn.getAttribute('aria-expanded') === 'true', 'pressing the bulb opens the tutorial');
  d.getElementById('helpClose').click();
  ok(!helpOv.classList.contains('open'), 'the close button hides the tutorial again');

  // pretty math: chips, plot title and the under-input preview are typeset
  const chipX2 = d.querySelector('#examples .chip[data-example="x^2"]');
  ok(chipX2 && chipX2.innerHTML.indexOf('<sup>2</sup>') > -1, 'example chip x^2 is typeset with a superscript');
  ok(d.getElementById('plotTitle').innerHTML.indexOf('class="fn"') > -1, 'plot title is typeset (upright function names)');
  inp.value = '1/x'; inp.dispatchEvent(new w.Event('input', { bubbles: true })); await sleep(700);
  const pv = d.querySelector('.fn-pretty');
  ok(pv && pv.innerHTML.indexOf('class="frac"') > -1, 'typing 1/x shows a stacked fraction in the preview under the input');

  // definite integral marks a shaded region between the bounds
  inp.value = 'x^2'; inp.dispatchEvent(new w.Event('input', { bubbles: true })); await sleep(700);
  d.querySelector('[data-action="intdef"]').click(); await sleep(100);
  ok(w.intRegion && w.intRegion.a === -6 && w.intRegion.b === 6, 'pressing ∫ₐᵇ marks the integral region between the range bounds');
  ok(d.getElementById('intResult').textContent.indexOf('∫ from -6 to 6') > -1, 'the integral value is reported for the same bounds');

  // the 2D integral follows its own bounds inputs
  d.getElementById('ibX0').value = '0'; d.getElementById('ibX1').value = '3';
  d.querySelector('[data-action="intdef"]').click(); await sleep(100);
  ok(w.intRegion && w.intRegion.a === 0 && w.intRegion.b === 3, 'the 2D integral uses the integral bounds, not the plot range');

  // …and can integrate a single chosen curve
  d.querySelector('[data-action="addfn"]').click(); await sleep(100);
  const inp2 = d.querySelectorAll('.fn-input')[1];
  inp2.value = 'x'; inp2.dispatchEvent(new w.Event('input', { bubbles: true })); await sleep(700);
  const curveSel2 = d.getElementById('ibCurve');
  ok(curveSel2 && curveSel2.options.length === 3, 'the curve picker lists All + both curves');
  curveSel2.value = '1';
  d.querySelector('[data-action="intdef"]').click(); await sleep(100);
  ok(w.intRegion && w.intRegion.ci === 1, 'the glow follows the chosen curve only');
  const itxt2 = d.getElementById('intResult').textContent;
  ok(itxt2.indexOf('g(x)') > -1 && itxt2.indexOf('f(x) dx') === -1, 'only the chosen curve is integrated and reported');

  // derivative curves carry their own colours: yellow f′ and green f″
  d.querySelector('[data-action="deriv"]').click(); await sleep(100);
  const dtxt = d.getElementById('intResult').textContent;
  ok(dtxt.indexOf('Yellow dashed') > -1 && dtxt.indexOf('Green dash-dot') > -1, 'derivative curves are labelled yellow (f′) and green (f″), not the function blue');
  d.querySelector('[data-action="deriv"]').click(); await sleep(50);

  // 3D with a constant
  d.getElementById('tab3d').click(); await sleep(200);
  inp.value = 'sin(a*x)*cos(b*y)'; inp.dispatchEvent(new w.Event('input', { bubbles: true })); await sleep(900);
  ok(d.getElementById('prange-a') && d.getElementById('prange-b'), '3D mode shows sliders too');
  const r = d.getElementById('prange-b'); r.value = '2'; r.dispatchEvent(new w.Event('input', { bubbles: true })); await sleep(300);
  ok(/b = 2/.test(d.getElementById('plotTitle').textContent), '3D surface rebuilt after moving a slider');

  // in 3D, the integral button says ∬ and lights the volume under the surface
  ok(d.getElementById('intDefBtn').textContent === '∬', 'in 3D the integral button shows ∬ (it computes a volume)');
  d.querySelector('[data-action="intdef"]').click(); await sleep(150);
  ok(w.intRegion3 && w.intRegion3.kind === 'vol' && w.intRegion3.x0 === -3 && w.intRegion3.x1 === 3 && w.intRegion3.y0 === -3 && w.intRegion3.y1 === 3, 'pressing ∬ in 3D marks the volume under the surface');
  ok(d.getElementById('intResult').textContent.indexOf('volume under the surface') > -1, 'the 3D integral reports the volume for the same region');

  // the highlight follows the integral bounds the user sets, not the plot range
  d.getElementById('ibX0').value = '0'; d.getElementById('ibX1').value = '2';
  d.getElementById('ibY0').value = '-1'; d.getElementById('ibY1').value = '1';
  d.querySelector('[data-action="intdef"]').click(); await sleep(150);
  ok(w.intRegion3 && w.intRegion3.x0 === 0 && w.intRegion3.x1 === 2 && w.intRegion3.y0 === -1 && w.intRegion3.y1 === 1, 'the 3D integral uses the integral bounds, not the plot range');
  ok(d.getElementById('intResult').textContent.indexOf('x∈[0, 2]') > -1, 'the reported volume is over the chosen bounds');

  // single integral: a slice at fixed y
  const kindSel = d.getElementById('ibKind');
  kindSel.value = 'sliceX'; kindSel.dispatchEvent(new w.Event('change', { bubbles: true }));
  d.getElementById('ibFixed').value = '0';
  d.querySelector('[data-action="intdef"]').click(); await sleep(150);
  ok(w.intRegion3 && w.intRegion3.kind === 'sliceX' && w.intRegion3.c === 0, 'the single-integral slice is marked at y = 0');
  ok(d.getElementById('intResult').textContent.indexOf('single integral') > -1, 'the slice result is reported as a single integral');

  // 3D auto-range: an off-centre bell gets a range fitted around it, not ±3
  inp.value = '0.013*exp(-((x-14)^2+(y-13)^2)/25)'; inp.dispatchEvent(new w.Event('input', { bubbles: true })); await sleep(900);
  const ax0 = parseFloat(d.getElementById('xmin').value), ax1 = parseFloat(d.getElementById('xmax').value);
  const ay0 = parseFloat(d.getElementById('ymin').value), ay1 = parseFloat(d.getElementById('ymax').value);
  ok(ax0 < 14 && ax1 > 14 && ay0 < 13 && ay1 > 13, 'auto-range frames the off-centre bell (got x [' + ax0 + ', ' + ax1 + '], y [' + ay0 + ', ' + ay1 + '])');
  ok(w.surf && w.surf.N === 96, 'the 3D surface is sampled on the finer 96-grid for smoothness');
  // the axes cross at the DATA origin (0, 0, 0): for the range [2.5, 25]² the
  // origin sits at display (-4.4, -4.4), and z = 0 at the bottom of the bell
  ok(w.surfOrigin && Math.abs(w.surfOrigin.x + 4.4) < 0.05 && Math.abs(w.surfOrigin.y + 4.4) < 0.05 && Math.abs(w.surfOrigin.z + 1.55) < 0.05, 'the 3D axes meet at the data origin, not the centre of the range');

  // …but a range the user types is respected, not overridden
  const xminEl = d.getElementById('xmin');
  xminEl.value = '-1'; xminEl.dispatchEvent(new w.Event('input', { bubbles: true })); await sleep(700);
  inp.value = '0.013*exp(-((x-14)^2+(y-13)^2)/25)'; inp.dispatchEvent(new w.Event('input', { bubbles: true })); await sleep(900);
  ok(parseFloat(d.getElementById('xmin').value) === -1, 'a user-typed range is kept even when the expression is re-entered');

  // integral bounds are live: editing one redraws the region without ∫ₐᵇ
  d.getElementById('ibKind').value = 'vol';
  d.querySelector('[data-action="intdef"]').click(); await sleep(200);
  const ib1 = d.getElementById('ibX1');
  ib1.value = '10'; ib1.dispatchEvent(new w.Event('input', { bubbles: true })); await sleep(700);
  ok(w.intRegion3 && w.intRegion3.kind === 'vol' && w.intRegion3.x1 === 10, 'editing an integral bound updates the lit region at once');
  ok(d.getElementById('intResult').textContent.indexOf('10') > -1, 'the integral value is recomputed live too');

  // cold–warm colour scale with a user-set range and a legend bar
  const cwBox = d.getElementById('optColdWarm');
  cwBox.checked = true; cwBox.dispatchEvent(new w.Event('change', { bubbles: true })); await sleep(150);
  ok(d.getElementById('cwRange').style.display === 'inline-flex', 'cold–warm reveals its range boxes');
  ok(w.coolWarmColor(0) === 'rgb(59,76,192)' && w.coolWarmColor(1) === 'rgb(180,4,38)', 'cold–warm runs from cold blue to warm red');
  const cwMaxEl = d.getElementById('cwMax');
  d.getElementById('cwMin').value = '-5'; cwMaxEl.value = '5';
  cwMaxEl.dispatchEvent(new w.Event('input', { bubbles: true })); await sleep(150);
  ok(errors.length === 0, 'drawing with a user-set colour range raises no errors');

  // keypad keys
  ok(d.querySelectorAll('#kp-adv [data-ins="a"], #kp-adv [data-ins="b"], #kp-adv [data-ins="c"], #kp-adv [data-ins="d"]').length === 4, 'keypad has a b c d keys');

  console.log(errors.length ? '\nPAGE ERRORS:\n' + errors.join('\n') : '\nno page errors');
  if (errors.length) process.exitCode = 1;
  process.exit();
})();
