/* Loads the pure-math parts of index.html into a Node vm sandbox so they can be
   tested without a browser. The app stays a single file; nothing is duplicated. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function slice(from, to) {
  const a = html.indexOf(from);
  const b = html.indexOf(to, a);
  if (a < 0 || b < 0) throw new Error('marker not found: ' + (a < 0 ? from : to));
  return html.slice(a, b);
}

const code = [
  slice('var FN_TABLE', '/* ---------- function rows'),          // parser, fmt, inequalities
  slice('function sampleFn', 'function fitView2'),                // sampling, cumulative, derivSeries
  slice('function simpson', 'function definiteIntegral'),
  html.indexOf('/*@@values-begin@@*/') > -1
    ? slice('/*@@values-begin@@*/', '/*@@values-end@@*/') : '',
  html.indexOf('/*@@robust-range-begin@@*/') > -1
    ? slice('/*@@robust-range-begin@@*/', '/*@@robust-range-end@@*/') : ''
].join('\n');

const sandbox = { Math, console };
vm.createContext(sandbox);
vm.runInContext(code, sandbox);
module.exports = sandbox;
