// Checks roofgeom.js (roof from a traced outline) against hand-worked numbers.  Run:  node check/trace-check.js
// The skeleton library is a browser build, so this pretends to be a browser.
global.window = global; global.self = global; global.document = { currentScript: null, createElement: () => ({}) }; global.location = { href: 'http://localhost/' };
const path = require('path');
const { SkeletonBuilder } = require(path.join(__dirname, '..', 'vendor', 'straight-skeleton.js'));
const G = require(path.join(__dirname, '..', 'roofgeom.js')).MMM_ROOFGEOM;
const k8 = 8 / 12, PF8 = Math.sqrt(1 + k8 * k8), PF6 = Math.sqrt(1.25);
let fails = 0, n = 0;
function eq(name, got, exp) { n++; const ok = Math.abs(got - exp) <= 1e-3 * Math.max(1, Math.abs(exp)); if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + name + ': ' + got.toFixed(3) + (ok ? '' : ' expected ' + exp.toFixed(3))); }
(async () => {
  await SkeletonBuilder.init();
  const build = (poly, gables, pitch) => G.build(poly, SkeletonBuilder.buildFromPolygon([poly.concat([poly[0]])]), gables, pitch);
  // Offset L: main 40x28, wing 20 wide at x 10..30 reaching 20 ft past the back wall. Peaked ends on both main ends and the wing end.
  // Hand: plan 1120+400 = 1520; ridge = 40 (main, wall to wall) + 30 (wing, from its end wall to where it meets the main slope at y = 28-10 = 18) = 70;
  // valleys 2 x 10*sqrt(2+k^2); eave = 40 + 10 + 10 + 20 + 20 = 100; rakes: main 2 ends x 2 x 14*PF + wing 2 x 10*PF = 76*PF
  let r = build([[0,0],[40,0],[40,28],[30,28],[30,48],[10,48],[10,28],[0,28]], [1, 4, 7], 8);
  console.log('-- offset L, three peaked ends, 8/12');
  eq('area', r.area, 1520 * PF8); eq('ridge', r.runs.ridge, 70); eq('valley', r.runs.valley, 20 * Math.sqrt(2 + k8 * k8)); eq('eave', r.runs.eave, 100); eq('rake', r.runs.rake, 76 * PF8); eq('hip', r.runs.hip, 0);
  eq('planes', r.planes.length, 4); eq('front plane width', r.planes.filter(p => p.shape === 'rect')[0].width, 40);
  // same outline, hips everywhere: main ridge 40-28 = 12, wing ridge 48-28-10+... = from y 38 (hip apex) to y 18 = 20 -> 32; hips 4 x 14 + 2 x 10 at sqrt(2+k^2); eave = perimeter 176
  r = build([[0,0],[40,0],[40,28],[30,28],[30,48],[10,48],[10,28],[0,28]], [], 8);
  console.log('-- offset L, hips everywhere, 8/12');
  eq('area', r.area, 1520 * PF8); eq('ridge', r.runs.ridge, 32); eq('hip', r.runs.hip, 76 * Math.sqrt(2 + k8 * k8)); eq('valley', r.runs.valley, 20 * Math.sqrt(2 + k8 * k8)); eq('eave', r.runs.eave, 176); eq('rake', r.runs.rake, 0);
  // plain 40x28 rectangle, two peaked ends, 6/12: area 1120*PF, ridge 40, eave 80, rake 4 x 14*PF
  r = build([[0,0],[40,0],[40,28],[0,28]], [1, 3], 6);
  console.log('-- 40x28 rectangle, two peaked ends, 6/12');
  eq('area', r.area, 1120 * PF6); eq('ridge', r.runs.ridge, 40); eq('eave', r.runs.eave, 80); eq('rake', r.runs.rake, 56 * PF6); eq('planes', r.planes.length, 2); eq('plane slope', r.planes[0].slope, 14 * PF6);
  // same rectangle as a hip roof: ridge 12, four hips 14*sqrt(2.25) = 21 each, eave 136
  r = build([[0,0],[40,0],[40,28],[0,28]], [], 6);
  console.log('-- 40x28 rectangle, hip, 6/12');
  eq('area', r.area, 1120 * PF6); eq('ridge', r.runs.ridge, 12); eq('hip', r.runs.hip, 84); eq('eave', r.runs.eave, 136); eq('planes', r.planes.length, 4);
  // T shape: main 60x28, wing 24 wide centered, 22 ft out the back; peaks on the main ends and the wing end
  // ridge: main 60 + wing (22 + 28/2 - 12 = 24): wing ridge at z=12 meets the main slope at y = 28 - 12 = 16 -> from y 50 to 16 = 34
  // valleys 2 x 12*sqrt(2+k^2); eave = 60 + 18 + 18 + 22 + 22 = 140; rake = 2x2x14*PF + 2x12*PF = 80*PF; plan = 1680 + 528 = 2208
  r = build([[0,0],[60,0],[60,28],[42,28],[42,50],[18,50],[18,28],[0,28]], [1, 4, 7], 8);
  console.log('-- T shape, three peaked ends, 8/12');
  eq('area', r.area, 2208 * PF8); eq('ridge', r.runs.ridge, 60 + 34); eq('valley', r.runs.valley, 24 * Math.sqrt(2 + k8 * k8)); eq('eave', r.runs.eave, 140); eq('rake', r.runs.rake, 80 * PF8); eq('hip', r.runs.hip, 0);
  // a peaked end asked for on a side that cannot take one (flush wing) is refused, not silently wrong
  r = build([[0,0],[40,0],[40,28],[24,28],[24,52],[0,52],[0,28]], [1, 4, 6], 8);
  console.log('-- flush L: main-left side cannot be peaked');
  eq('notes', r.notes.length, 1); eq('area still exact', r.area, 1696 * PF8);
  console.log('\n' + n + ' checks, ' + fails + ' failed');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error('ERR', e); process.exit(1); });
