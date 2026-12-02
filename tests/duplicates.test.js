/* Run: node tests/duplicates.test.js — in a classic <script>, a second function with the same name
   silently replaces the first (hoisting). This fails if that ever happens in index.html. */
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
let bad = 0;
scripts.forEach((code, i) => {
  const seen = {};
  for (const m of code.matchAll(/^function\s+([A-Za-z_$][\w$]*)\s*\(/gm)) seen[m[1]] = (seen[m[1]] || 0) + 1;   // top-level only (column 0)
  Object.keys(seen).filter(k => seen[k] > 1).forEach(k => { bad++; console.log('  FAIL function ' + k + '() is declared ' + seen[k] + ' times in script block ' + i); });
});
console.log(bad ? '\n' + bad + ' duplicate(s)' : '  ok   no duplicate top-level functions in ' + scripts.length + ' script blocks');
process.exit(bad ? 1 : 0);
