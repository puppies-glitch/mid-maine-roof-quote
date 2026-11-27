// Checks the quote against every house in jobs/.  Run:  node validate.js
// A house file holds the customer's answers (what they would type into the page) and the expected order.
// Two kinds live side by side:
//   - house-NN.json: expected numbers recomputed from scratch by check/independent.py (tolerance 0.5%)
//   - real jobs: copy jobs/REAL-JOB-TEMPLATE.json, type in the house and what the invoice actually shows (tolerance ~10%)
const fs = require('fs'), path = require('path');
const Y = require('./yard.js').MMM_YARD;
const dir = path.join(__dirname, 'jobs');
const files = fs.readdirSync(dir).filter(f => f.endsWith('.json') && !/TEMPLATE/i.test(f)).sort();
let fails = 0, compared = 0;
const lineQty = (r, key) => { const l = r.lines.find(l => l.key === key); return l ? l.qty : 0; };
const GET = {
  area: r => r.area, ridge: r => r.runs.ridge, eave: r => r.runs.eave, rake: r => r.runs.rake, valley: r => r.runs.valley, hip: r => r.runs.hip,
  panels: r => r.panels.totalPieces, panelsLF: r => r.panels.totalLF, longestPanelIn: r => r.panels.groups[0] ? r.panels.groups[0].lenIn : 0,
  ridgePieces: r => lineQty(r, 'ridge'), ridgeVentRolls: r => lineQty(r, 'ridgeVent'), lowerClosures: r => lineQty(r, 'lowerClosure'),
  upperClosures: r => lineQty(r, 'upperClosure'), foamRolls: r => lineQty(r, 'foamSeal'), dripPieces: r => lineQty(r, 'drip'),
  rakePieces: r => lineQty(r, 'rake'), valleyPieces: r => lineQty(r, 'valley'), endwallPieces: r => lineQty(r, 'endwall'),
  transitionPieces: r => lineQty(r, 'transition'), screwBags: r => lineQty(r, 'screws'), underRolls: r => lineQty(r, 'underlayment'),
  materials: r => r.materials, tax: r => r.tax, total: r => r.total
};
for (const f of files) {
  const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  if (!j.answers) { console.log('skip ' + f + ': no answers'); continue; }
  const r = Y.orderList(j.answers, new Date(j.asOf || '2026-11-27'));
  const tol = j.tolerancePct === undefined ? 10 : j.tolerancePct;
  console.log('\n' + (j.name || f) + '   [' + (j.source || 'no source given') + ', tolerance ' + tol + '%]');
  let worst = 0;
  for (const [key, exp] of Object.entries(j.expected || {})) {
    if (exp === null || exp === undefined || !GET[key]) continue;
    const got = GET[key](r);
    const diff = exp ? Math.abs(got - exp) / Math.abs(exp) * 100 : (got ? 100 : 0);
    const ok = diff <= tol; compared++; if (!ok) fails++; worst = Math.max(worst, diff);
    if (!ok || process.argv.includes('-v')) console.log('  ' + (ok ? 'ok  ' : 'FAIL') + ' ' + key.padEnd(16) + ' quote ' + String(Math.round(got * 100) / 100).padStart(10) + '   expected ' + String(exp).padStart(10) + '   ' + diff.toFixed(2) + '% off');
  }
  console.log('  ' + Object.keys(j.expected || {}).length + ' values checked, worst difference ' + worst.toFixed(2) + '%' + (worst <= tol ? '' : '  <-- FAIL'));
}
console.log('\n' + compared + ' comparisons across ' + files.length + ' houses, ' + fails + ' outside tolerance');
process.exit(fails ? 1 : 0);
