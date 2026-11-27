// Hand-worked checks of calc.js. Every expected value below is derived in the comments by arithmetic,
// not by calling the engine.   Run:  node test.js ./calc.js
const { estimate, pitchFactor } = require(process.argv[2] || './calc.js').RoofCalc;
const TODAY = new Date('2026-11-25T12:00:00');
let fails = 0;
function eq(name, got, exp, tol) {
  tol = tol === undefined ? 1e-6 : tol;
  const ok = Math.abs(got - exp) <= tol;
  if (!ok) fails++;
  console.log((ok ? 'ok   ' : 'FAIL ') + name + ': got ' + got + (ok ? '' : ', expected ' + exp));
}
const byKey = r => { const o = {}; r.materials.lines.forEach(l => o[l.key] = l); return o; };
const PRICES = { panelPerLF: 3.50, ridgePiece: 36, eavePiece: 22, rakePiece: 26, valleyPiece: 34, sidewallPiece: 24, endwallPiece: 26, transitionPiece: 24,
  closure: 2.90, ridgeVentFt: 3.50, underlaymentRoll: 110, iceWaterRoll: 95, screwBag: 27, stitchBag: 24, clip: 0.60, pancakeBag: 22, butylRoll: 11, sealantTube: 9,
  chimneyKit: 180, skylightKit: 120, pipeBoot: 24, snowGuard: 8, touchUp: 18, strappingBoard: 5, strappingScrewBag: 28 };
const RUNS0 = { ridge: 0, hip: 0, valley: 0, eave: 0, rake: 0, sidewall: 0, endwall: 0, transition: 0 };
const DORM = { dormerGableW: 6, dormerGableD: 8, dormerShedW: 10, dormerShedD: 8, dormerShedPitch: 3 };
const main = Object.assign({ name: 'Main', shape: 'gable', length: 40, width: 28, pitch: 6, eaveOverhangIn: 12, rakeOverhangIn: 12, joins: 0, dormersGable: 0, dormersShed: 0 }, DORM);
const base = {
  mode: 'sections', sections: [main], extraRuns: RUNS0, measuredAreaSqFt: 0, measuredEaveFt: 0, measuredRidgeFt: 0,
  directAreaSqFt: 0, directPitch: 6, directSlopeFt: 0, directRuns: RUNS0,
  chimneys: 0, skylights: 0, pipeBoots: 2, snowGuards: 0, ridgeVent: false,
  overExisting: false, layers: 1, deckUnknown: true, deckSheets: 2, rotAllowancePct: 50, deckSheetType: 'OSB', deckSheetPrice: 45,
  strappingSpacingIn: 24, strappingBoardFt: 8,
  system: 'exposed', gaugeLabel: '29 ga', coverageIn: 36, wastePct: 5, lengthIncrementIn: 12, maxPanelFt: 40, screwsPerSquare: 80, clipSpacingIn: 24,
  stitchSideLaps: false, butylSideLaps: false, iceWater: true,
  deliveryFee: 150, taxPct: 5.5, contingencyPct: 10,
  screwsPerBag: 250, butylRollFt: 45, underlaymentRollSqFt: 1000, underlaymentLapPct: 10, iceWaterRollSqFt: 200, priceAsOf: '2026-11-25', prices: PRICES };
const PF6 = Math.sqrt(1.25);

/* ---- S1: one gable 40x28, 6/12, 12" overhangs, 2 deck sheets +50%, deck unknown
   run 15, slope 15*1.118034 = 16.770510; eave 42; planes 2 x 42 x 16.77051 = 1408.7228 sq ft = 14.087228 sq
   ridge 42, eaves 84, rakes 4 x 16.7705 = 67.0820
   panels ceil(42/3)=14 per plane, 28; +ceil(1.4)=2 -> 30 @ 17' (201.25" -> 204") = 510 lf -> $1785
   ridge ceil(42/10)=5 x 36 = 180; eave ceil(84/10)=9 x 22 = 198; rake ceil(67.08/10)=7 x 26 = 182
   closures in ceil(84/3)=28, out ceil(84/3)=28 -> 56 x 2.90 = 162.40
   underlayment ceil(1408.72 x 1.1 / 1000) = 2 x 110 = 220
   ice&water 84 x 6 = 504 x 1.05 = 529.2 / 200 -> 3 x 95 = 285
   screws 510 x 3 = 1530 sq ft -> 15.3 x 80 = 1224 -> 5 bags x 27 = 135
   stitch trimLF = 84 + 84 + 67.082 = 235.08 -> 1 bag = 24; butyl 84 ft -> 2 rolls = 22; sealant max(2, ceil(235.08/60)=4) = 36
   boots 48; paint 18; deck sheets ceil(2 x 1.5) = 3 x 45 = 135
   materials = 1785+180+198+182+162.40+220+285+135+24+22+36+48+18+135 = 3430.40; tax 188.672; delivery 150
   before contingency 3430.40 + 188.672 + 150 = 3769.072; total x 1.10 = 4145.979
   range: low 10%, high 15 + 10 (deck unknown) = 25% */
{
  const r = estimate(base, TODAY), g = r.geometry, p = r.panels, c = r.costs, k = byKey(r);
  const area = 2 * 42 * 15 * PF6;
  eq('s1 area', g.area, area); eq('s1 ridge', g.runs.ridge, 42); eq('s1 eave', g.runs.eave, 84); eq('s1 rake', g.runs.rake, 60 * PF6); eq('s1 valley', g.runs.valley, 0);
  eq('s1 panels', p.totalPieces, 30); eq('s1 extra', p.extraRuns, 2); eq('s1 len in', p.groups[0].lenIn, 204); eq('s1 lf', p.totalLF, 510);
  eq('s1 panels $', k.panels.total, 1785); eq('s1 ridge qty', k.ridge.qty, 5); eq('s1 eave qty', k.eave.qty, 9); eq('s1 rake qty', k.rake.qty, 7);
  eq('s1 closures', k.closureIn.qty + k.closureOut.qty, 56); eq('s1 underlayment', k.underlayment.qty, 2); eq('s1 ice&water', k.iceWater.qty, 3);
  eq('s1 screw bags', k.screws.qty, 5); eq('s1 stitch', k.stitch.qty, 1); eq('s1 butyl', k.butyl.qty, 2); eq('s1 sealant', k.sealant.qty, 4);
  eq('s1 deck sheets', k.deck.qty, 3); eq('s1 deck $', k.deck.total, 135);
  eq('s1 materials', r.materials.subtotal, 3430.40, 1e-6);
  const before = 3430.40 * 1.055 + 150;
  eq('s1 before contingency', c.beforeContingency, before, 1e-6); eq('s1 total', c.total, before * 1.1, 1e-6); eq('s1 total literal', c.total, 4145.9792, 1e-3);
  eq('s1 lowPct', c.lowPct, 10); eq('s1 highPct', c.highPct, 25); eq('s1 low', c.low, before * 1.1 * 0.9, 1e-6); eq('s1 high', c.high, before * 1.1 * 1.25, 1e-6);
  eq('s1 unknowns', c.unknowns.length, 1); eq('s1 no warnings', r.hasWarnings ? 1 : 0, 0);
}

/* ---- S2: L-shape: main gable 40x28 + wing gable 20x16, 6/12, 12"/12", wing joins one end
   wing run 8+1 = 9, slope 9 x 1.118034 = 10.062306; eave = 20 + 2 x 1 x (1 - 1/2) = 21; planes 2 x 21 x 10.0623 = 422.6169
   wing ridge 21 + 8 = 29; eave 42; rakes (4-2) x 10.0623 = 20.1246; valleys 2 x 9 x sqrt(2.25) = 27
   totals: area 1408.7228 + 422.6169 = 1831.3397; ridge 71; eave 126; rake 87.2066; valley 27
   panels: main 28 @ 17'; wing ceil(21/3)=7 x 2 = 14 @ 11' (120.75" -> 132"); base 42; extra ceil(2.1) = 3 at 17'
   groups: 17' x 31 = 527 lf, 11' x 14 = 154 lf; total 45 panels, 681 lf
   ridge ceil(71/10)=8; eave ceil(126/10)=13; rake ceil(87.2/10)=9; valley ceil(27/10)=3
   ice&water (126 x 6 + 27 x 3) = 837 x 1.05 = 878.85 -> 5 rolls */
{
  const wing = Object.assign({}, main, { name: 'Wing', length: 20, width: 16, joins: 1 });
  const r = estimate(Object.assign({}, base, { sections: [main, wing] }), TODAY), g = r.geometry, p = r.panels, k = byKey(r);
  eq('s2 area', g.area, 2 * 42 * 15 * PF6 + 2 * 21 * 9 * PF6, 1e-6); eq('s2 ridge', g.runs.ridge, 71); eq('s2 eave', g.runs.eave, 126);
  eq('s2 rake', g.runs.rake, 60 * PF6 + 18 * PF6, 1e-6); eq('s2 valley', g.runs.valley, 27, 1e-9);
  eq('s2 groups', p.groups.length, 2); eq('s2 long group', p.groups[0].pieces, 31); eq('s2 short group', p.groups[1].pieces, 14); eq('s2 short len', p.groups[1].lenIn, 132);
  eq('s2 panels', p.totalPieces, 45); eq('s2 lf', p.totalLF, 681);
  eq('s2 ridge qty', k.ridge.qty, 8); eq('s2 eave qty', k.eave.qty, 13); eq('s2 rake qty', k.rake.qty, 9); eq('s2 valley qty', k.valley.qty, 3); eq('s2 ice&water', k.iceWater.qty, 5);
  eq('s2 no warnings', r.hasWarnings ? 1 : 0, 0);
}

/* ---- S3: hip 50x30, 4/12, 18" eave overhang, 15% waste, deck known
   run 16.5, pf sqrt(1+1/9) = 1.0540926, slope 17.392528; eaveLong 53, eaveShort 33, ridge 20
   trapezoid (53+20)/2 x 17.3925 = 634.827 x 2; triangle 33/2 x 17.3925 = 286.977 x 2; area 1843.608; 18.43608 sq
   hips 4 x 16.5 x sqrt(2 + 1/9) = 95.8958; eaves 2x53 + 2x33 = 172; rakes 0
   panels, cut-list per plane: trapezoid ceil(634.827/3/17.3925) = ceil(12.17) = 13 x 2; triangle ceil(286.977/3/17.3925) = ceil(5.50) = 6 x 2 -> 38
   +ceil(38 x 0.15 = 5.7) = 6 -> 44 @ 18' (208.7" -> 216") = 792 lf
   ridge+hip cap ceil(115.9/10) = 12; outside closures ceil((40 + 191.79)/3) = 78; inside ceil(172/3) = 58
   range high 15 (deck known, 0 sheets) */
{
  const hip = Object.assign({}, main, { name: 'Hip', shape: 'hip', length: 50, width: 30, pitch: 4, eaveOverhangIn: 18, rakeOverhangIn: 0 });
  const r = estimate(Object.assign({}, base, { sections: [hip], wastePct: 15, deckUnknown: false, deckSheets: 0 }), TODAY);
  const g = r.geometry, p = r.panels, c = r.costs, k = byKey(r);
  const pf = Math.sqrt(1 + 1 / 9), slope = 16.5 * pf, area = 2 * 73 / 2 * slope + 2 * 16.5 * slope;
  eq('s3 area', g.area, area, 1e-6); eq('s3 ridge', g.runs.ridge, 20); eq('s3 hips', g.runs.hip, 4 * 16.5 * Math.sqrt(2 + 1 / 9), 1e-6); eq('s3 eave', g.runs.eave, 172); eq('s3 rake', g.runs.rake, 0);
  eq('s3 planes', g.planes.length, 4); eq('s3 base runs', p.baseRuns, 38); eq('s3 extra', p.extraRuns, 6); eq('s3 panels', p.totalPieces, 44); eq('s3 len in', p.groups[0].lenIn, 216); eq('s3 lf', p.totalLF, 792); eq('s3 cut-list', p.groups[0].cutRuns, 38);
  eq('s3 ridge/hip cap', k.ridge.qty, 12); eq('s3 out closures', k.closureOut.qty, 78); eq('s3 in closures', k.closureIn.qty, 58); eq('s3 no rake line', k.rake ? 1 : 0, 0);
  eq('s3 highPct', c.highPct, 15); eq('s3 lowPct', c.lowPct, 10); eq('s3 deck line absent', k.deck ? 1 : 0, 0); eq('s3 unknowns', c.unknowns.length, 0);
  const r2 = estimate(Object.assign({}, base, { sections: [Object.assign({}, hip, { length: 30, width: 50 })] }), TODAY);
  eq('s3 swapped dims same area', r2.geometry.area, g.area, 1e-9);
}

/* ---- S4: same gable as S1, installed over existing shingles with strapping
   strapping lf = 1408.7228 / 2 = 704.3614; boards ceil(704.3614 x 1.05 / 8) = ceil(92.447) = 93 x 5 = 465
   screws 704.3614 / (16/12) = 528.27 -> 3 bags x 28 = 84; labor 14.087228 x 60 = 845.23
   deck known, 0 sheets; materials = 3295.40 + 465 + 84 = 3844.40; range high 15 + 5 = 20 */
{
  const r = estimate(Object.assign({}, base, { overExisting: true, layers: 1, deckUnknown: false, deckSheets: 0 }), TODAY), c = r.costs, x = r.existing, k = byKey(r);
  const area = 2 * 42 * 15 * PF6;
  eq('s4 strapping lf', x.strappingLF, area / 2, 1e-6); eq('s4 boards', k.strapping.qty, 93); eq('s4 strap screws', k.strappingScrews.qty, 3);
  eq('s4 no deck', k.deck ? 1 : 0, 0); eq('s4 unknowns', c.unknowns.length, 1);
  const two = estimate(Object.assign({}, base, { overExisting: true, layers: 2 }), TODAY);
  eq('s4 two layers warn', two.checks.find(q => q.id === 'over2') ? 1 : 0, 1);
  eq('s4 materials', r.materials.subtotal, 3295.40 + 465 + 84, 1e-6); eq('s4 highPct', c.highPct, 20); eq('s4 lowPct', c.lowPct, 10);
}

/* ---- S5: direct mode from an aerial report: 2400 sq ft, eave 120, ridge 50, valley 20, rake 60, slope 20 ft
   chimney 1, skylight 1, vented ridge
   panels ceil(2400 / 3 / 20) = 40; +2 = 42 @ 20' = 840 lf
   ice&water 120x6 + 20x3 + 40 + 30 = 850 x 1.05 = 892.5 -> 5 rolls
   trimLF = 100 + 0 + 120 + 60 + 40 = 320; sealant max(2, ceil((320+30+20)/60)) = 7
   vented ridge: outside closures 0 (no hips/walls) -> no line; ridge vent ceil(100) = 100 ft x 3.50 = 350
   chimney kit 180, skylight kit 120
   range: low 15, high 25 (deck known); unknowns: aerial, chimney, skylight = 3 */
{
  const r = estimate(Object.assign({}, base, { mode: 'direct', directAreaSqFt: 2400, directSlopeFt: 20, directRuns: Object.assign({}, RUNS0, { ridge: 50, valley: 20, eave: 120, rake: 60 }),
    chimneys: 1, skylights: 1, ridgeVent: true, deckUnknown: false, deckSheets: 0 }), TODAY);
  const g = r.geometry, p = r.panels, c = r.costs, k = byKey(r);
  eq('s5 area', g.area, 2400); eq('s5 planes', g.planes.length, 0); eq('s5 panels', p.totalPieces, 42); eq('s5 len', p.groups[0].lenIn, 240); eq('s5 lf', p.totalLF, 840);
  eq('s5 ice&water', k.iceWater.qty, 5); eq('s5 sealant', k.sealant.qty, 7); eq('s5 no out closures', k.closureOut ? 1 : 0, 0); eq('s5 ridge vent ft', k.ridgeVent.qty, 100); eq('s5 ridge vent $', k.ridgeVent.total, 350);
  eq('s5 chimney kit', k.chimneyKits.total, 180); eq('s5 skylight kit', k.skylightKits.total, 120);
  eq('s5 lowPct', c.lowPct, 15); eq('s5 highPct', c.highPct, 25); eq('s5 unknowns', c.unknowns.length, 3);
  eq('s5 no warnings', r.hasWarnings ? 1 : 0, 0);
}

/* ---- S7: cross-checks and range widening
   measured area 1400 vs 1408.7 -> 0.6% ok; measured area 1000 -> 41% -> warn -> low 15, high 15 + 10 (deck) + 10 = 35 and an extra unknown
   stale price date: 2026-01-01 is 328 days before 2026-11-25 -> warn */
{
  const ok = estimate(Object.assign({}, base, { measuredAreaSqFt: 1400 }), TODAY);
  eq('s7 measured ok', ok.checks.find(q => q.id === 'mArea').level === 'ok' ? 1 : 0, 1); eq('s7 no warnings', ok.hasWarnings ? 1 : 0, 0);
  const bad = estimate(Object.assign({}, base, { measuredAreaSqFt: 1000 }), TODAY);
  eq('s7 measured warn', bad.checks.find(q => q.id === 'mArea').level === 'warn' ? 1 : 0, 1); eq('s7 lowPct', bad.costs.lowPct, 15); eq('s7 highPct', bad.costs.highPct, 35); eq('s7 unknowns', bad.costs.unknowns.length, 2);
  const stale = estimate(Object.assign({}, base, { priceAsOf: '2026-01-01' }), TODAY);
  eq('s7 stale prices warn', stale.checks.find(q => q.id === 'prices').level === 'warn' ? 1 : 0, 1);
}

/* ---- S8: dormers: one gable dormer 6 wide x 8 deep on the 6/12 main
   dormer slope = 3 x 1.118034 = 3.354102; planes 2 x 8 x 3.3541 = 53.666 sq ft; ridge +8; rakes +6.7082; eaves +16
   valleys + 2 x 8 x 1.118034 x 1.1 = 19.677; endwall +6 */
{
  const r = estimate(Object.assign({}, base, { sections: [Object.assign({}, main, { dormersGable: 1 })] }), TODAY), g = r.geometry;
  eq('s8 planes', g.planes.length, 4); eq('s8 area', g.area, 2 * 42 * 15 * PF6 + 2 * 8 * 3 * PF6, 1e-6);
  eq('s8 ridge', g.runs.ridge, 50); eq('s8 rake', g.runs.rake, 60 * PF6 + 6 * PF6, 1e-6); eq('s8 eave', g.runs.eave, 100);
  eq('s8 valley', g.runs.valley, 2 * 8 * PF6 * 1.1, 1e-6); eq('s8 endwall', g.runs.endwall, 6); eq('s8 dormers', g.dormers, 1);
}

/* ---- S9: every line total = qty x price; subtotal = sum; materials-only path */
{
  const r = estimate(Object.assign({}, base, { deliveryFee: 0, taxPct: 0, contingencyPct: 0, deckSheets: 0, iceWater: false }), TODAY);
  eq('s9 total = materials', r.costs.total, r.materials.subtotal, 1e-9);
  eq('s9 lines consistent', r.materials.lines.every(l => Math.abs(l.total - l.qty * l.unitPrice) < 1e-9) ? 1 : 0, 1);
  eq('s9 subtotal = sum', r.materials.subtotal, r.materials.lines.reduce((s, l) => s + l.total, 0), 1e-9);
}

console.log(fails ? '\n' + fails + ' FAILURE(S)' : '\nall checks passed');
process.exit(fails ? 1 : 0);
