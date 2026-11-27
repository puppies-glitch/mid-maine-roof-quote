/* Mid Maine Metal order list. Turns the customer's answers into the engine's job, runs the engine for the
   roof geometry and panel cut list, then prices the order the way the yard sells it (its own store items
   and quantity rules, from config.js). Pure functions, no page code: node can run it. */
(function (root) {
  'use strict';
  var RoofCalc = root.RoofCalc, CFG = root.MMM_CONFIG;
  if (typeof require === 'function') { RoofCalc = RoofCalc || require('./calc.js').RoofCalc; CFG = CFG || require('./config.js').MMM_CONFIG; }

  function num(v) { v = parseFloat(v); return isNaN(v) ? 0 : v; }
  function ceil(n) { return Math.ceil(n - 1e-9); }
  function money(v) { return '$' + (Math.round(v * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function money0(v) { return '$' + Math.round(v).toLocaleString('en-US'); }

  var DEFAULTS = {
    mode: 'shape', traceGeom: null, address: '', highSide: 'wall',
    shape: 'gable', length: 40, width: 28, wingLength: 0, wingWidth: 0, overhangIn: 12, measuredBy: 'tape',
    pitch: 8, pipes: 2, chimneys: 0, skylights: 0, dormersGable: 0, dormersShed: 0, doors: 0,
    ridgeVent: true, underlayment: true, overShingles: false,
    panel: 'painted', color: 'Charcoal Gray', screws: 'std', miles: 0,
    name: '', email: '', phone: '', town: ''
  };

  function answers(a) { var o = {}; Object.keys(DEFAULTS).forEach(function (k) { o[k] = (a && a[k] !== undefined && a[k] !== null && a[k] !== '') ? a[k] : DEFAULTS[k]; }); return o; }
  function panelSpec(a) { return CFG.panels.filter(function (p) { return p.id === a.panel; })[0] || CFG.panels[0]; }

  /* customer answers -> engine job */
  function toJob(a) {
    a = answers(a);
    var ps = panelSpec(a);
    var pitch = num(a.pitch) > 0 ? num(a.pitch) : 8;
    var dorm = { dormerGableW: 6, dormerGableD: 8, dormerShedW: 10, dormerShedD: 8, dormerShedPitch: 3 };
    var base = { pitch: pitch, eaveOverhangIn: num(a.overhangIn), rakeOverhangIn: num(a.overhangIn), joins: 0, dormersGable: num(a.dormersGable), dormersShed: num(a.dormersShed) };
    var sections = [];
    var mainShape = a.shape === 'lshape' ? 'gable' : a.shape;
    sections.push(Object.assign({ name: 'Main roof', shape: mainShape, length: num(a.length), width: num(a.width), highSide: a.highSide || 'wall', lowPitch: 24, upPitch: 6, breakFrac: 0.5 }, base, dorm));
    if (a.shape === 'lshape' && num(a.wingLength) > 0 && num(a.wingWidth) > 0) {
      sections.push(Object.assign({ name: 'Wing', shape: 'gable', length: num(a.wingLength), width: num(a.wingWidth) }, base, dorm, { joins: 1, dormersGable: 0, dormersShed: 0 }));
    }
    return {
      mode: 'sections', sections: sections, extraRuns: {},
      chimneys: num(a.chimneys), skylights: num(a.skylights), pipeBoots: num(a.pipes), snowGuards: 0, ridgeVent: !!a.ridgeVent,
      overExisting: !!a.overShingles, layers: 1, deckUnknown: false, deckSheets: 0, rotAllowancePct: 0, deckSheetPrice: 0,
      strappingSpacingIn: CFG.rules.strappingSpacingIn, strappingBoardFt: 10,
      system: ps.system, gaugeLabel: ps.name, coverageIn: ps.coverageIn, wastePct: CFG.wastePct, lengthIncrementIn: CFG.lengthIncrementIn, maxPanelFt: CFG.maxPanelFt,
      screwsPerSquare: 100, clipSpacingIn: 24, stitchSideLaps: false, butylSideLaps: false, iceWater: false,
      deliveryFee: 0, taxPct: CFG.taxPct, contingencyPct: 0,
      screwsPerBag: 250, butylRollFt: 45, underlaymentRollSqFt: 950, underlaymentLapPct: CFG.rules.underlaymentLapPct, iceWaterRollSqFt: 200,
      priceAsOf: CFG.PRICE_DATE, prices: { panelPerLF: ps.perLF }
    };
  }

  /* engine result + answers -> the order as the yard sells it */
  function orderList(a, today) {
    a = answers(a);
    var job = toJob(a), est, g, p;
    if (a.mode === 'trace' && a.traceGeom && a.traceGeom.planes) {
      // roof traced on the satellite picture: planes and runs come from roofgeom.js, the engine only cuts the panels
      var tg = a.traceGeom;
      g = { mode: 'trace', planes: tg.planes.map(function (pl) { return RoofCalc.planeGeometry(pl); }), runs: Object.assign({ ridge: 0, hip: 0, valley: 0, eave: 0, rake: 0, sidewall: 0, endwall: 0, transition: 0 }, tg.runs),
            area: 0, footprintSqFt: tg.footprintSqFt, dormers: 0, sections: 1, typicalSlope: tg.typicalSlope };
      g.planes.forEach(function (pl) { g.area += pl.area; });
      // dormers on a traced roof: add their planes and runs with the engine's dormer rule on a zero-size section
      var dn = num(a.dormersGable) + num(a.dormersShed);
      if (dn > 0) {
        var ds = RoofCalc.sectionPlanes(Object.assign({ name: 'Dormers', shape: 'gable', length: 0.001, width: 0.001, pitch: num(a.pitch) || 8, eaveOverhangIn: 0, rakeOverhangIn: 0, joins: 0, dormersGable: num(a.dormersGable), dormersShed: num(a.dormersShed) }, job.sections[0]));
        ds.planes.forEach(function (pl) { if (pl.width > 1) { var pg = RoofCalc.planeGeometry(pl); g.planes.push(pg); g.area += pg.area; } });
        Object.keys(ds.runs).forEach(function (k) { g.runs[k] += ds.runs[k]; }); g.dormers = dn;
      }
      g.squares = g.area / 100;
      p = RoofCalc.panelPlan(job, g);
      est = { geometry: g, panels: p, checks: [], hasWarnings: false };
      if (g.area < 100) est.checks.push({ id: 'small', level: 'warn', msg: 'The traced roof is under 100 sq ft. Check the outline.' });
      if (g.area > 20000) est.checks.push({ id: 'large', level: 'warn', msg: 'The traced roof is over 20,000 sq ft. Check the outline.' });
      est.hasWarnings = est.checks.length > 0;
    } else {
      est = RoofCalc.estimate(job, today); g = est.geometry; p = est.panels;
    }
    var R = g.runs, I = CFG.items, RU = CFG.rules, ps = panelSpec(a);
    var lines = [];
    function add(key, name, qty, unit, unitPrice, note) {
      if (qty <= 0) return null;
      var quoted = unitPrice === null || unitPrice === undefined;
      var l = { key: key, name: name, qty: qty, unit: unit, unitPrice: quoted ? null : unitPrice, total: quoted ? 0 : qty * unitPrice, quoted: quoted, note: note || '' };
      lines.push(l); return l;
    }
    var fmtLen = RoofCalc.fmtLen;

    // panels, grouped by cut length
    p.groups.forEach(function (gr, idx) {
      var colorTxt = ps.colors ? (ps.id === 'ss' ? '' : ', ' + a.color) : '';
      add('panels' + (idx || ''), ps.name + colorTxt + ', ' + fmtLen(gr.lenIn) + ' long', gr.pieces, 'panels', gr.lenFt * ps.perLF,
        gr.lf.toFixed(0) + ' ft at ' + money(ps.perLF) + ' a foot' + (idx === 0 && p.extraRuns ? ', includes ' + p.extraRuns + ' spare' : ''));
    });

    var trimPrice = function (it) { return ps.trimPriced ? it.price : null; };
    var ridgePieces = ceil((R.ridge + R.hip) / I.ridgeCap.per);
    add('ridge', R.hip ? 'Ridge and hip cap, 10 ft' : I.ridgeCap.name, ridgePieces, 'pieces', trimPrice(I.ridgeCap), (R.ridge + R.hip).toFixed(0) + ' ft of ridge' + (R.hip ? ' and hip' : ''));
    if (a.ridgeVent && R.ridge > 0) add('ridgeVent', I.ridgeVent.name, 2 * ceil(R.ridge / 10), 'rolls', trimPrice(I.ridgeVent), 'one roll each side of the ridge');
    var upperLF = (a.ridgeVent ? 0 : 2 * R.ridge) + R.endwall;
    add('upperClosure', I.upperClosure.name, ceil(upperLF / 3), 'strips', trimPrice(I.upperClosure), upperLF.toFixed(0) + ' ft');
    add('lowerClosure', I.lowerClosure.name, ceil(R.eave / 3), 'strips', trimPrice(I.lowerClosure), R.eave.toFixed(0) + ' ft of eave');
    var sealLF = 2 * R.hip + 2 * R.valley;
    add('foamSeal', I.foamSeal.name, ceil(sealLF / I.foamSeal.per), 'rolls', trimPrice(I.foamSeal), sealLF.toFixed(0) + ' ft');
    add('drip', I.dripEdge.name, ceil(R.eave / 10), 'pieces', trimPrice(I.dripEdge), R.eave.toFixed(0) + ' ft of eave');
    add('rake', I.rake.name, ceil(R.rake / 10), 'pieces', trimPrice(I.rake), R.rake.toFixed(0) + ' ft of gable edge');
    add('valley', I.valley.name, ceil(R.valley / 10), 'pieces', trimPrice(I.valley), R.valley.toFixed(0) + ' ft');
    add('sidewall', I.sidewall.name, ceil(R.sidewall / 10), 'pieces', trimPrice(I.sidewall), R.sidewall.toFixed(0) + ' ft');
    add('endwall', I.endwall.name, ceil(R.endwall / 10), 'pieces', trimPrice(I.endwall), R.endwall.toFixed(0) + ' ft');
    add('transition', I.transition.name, ceil(R.transition / 10), 'pieces', trimPrice(I.transition), R.transition.toFixed(0) + ' ft');

    // screws: the yard's rule
    if (ps.system === 'exposed') {
      var screws = g.area * RU.screwsPerSqFt + ridgePieces * RU.screwsPerRidgePiece;
      if (R.hip + R.valley > 0) screws *= 1 + RU.hipValleyScrewExtraPct / 100;
      var sc = a.screws === 'zxl' ? I.screwsZXL : I.screws;
      add('screws', sc.name + (a.overShingles ? ', 2 in.' : ', 1.5 in.'), ceil(screws / sc.per), 'bags', sc.price, Math.round(screws) + ' screws: 1 per sq ft plus 30 per ridge cap' + (R.hip + R.valley > 0 ? ', extra for hips and valleys' : ''));
    } else {
      add('clips', 'Standing seam clips and fasteners', 1, 'lot', null, 'quoted with your pre-order');
    }

    if (a.underlayment) add('underlayment', I.underlayment.name, ceil(g.area * (1 + RU.underlaymentLapPct / 100) / I.underlayment.per), 'rolls', I.underlayment.price, g.area.toFixed(0) + ' sq ft plus 10% overlap');
    add('boots', I.boot.name, num(a.pipes), 'each', I.boot.price, 'plumbing vent pipes');
    add('chimney', I.chimneyKit.name, num(a.chimneys), 'each', I.chimneyKit.price, 'made to your chimney at the yard');
    if (num(a.skylights) > 0) add('skylight', 'Skylight flashing', num(a.skylights), 'each', null, 'depends on the skylight; quoted at the yard');
    add('snowBars', I.snowBar.name, num(a.doors), 'each', I.snowBar.price, 'one per doorway or walkway');
    var trimLF = 2 * R.ridge + 2 * R.hip + R.eave + R.rake + 2 * R.valley + R.sidewall + R.endwall + R.transition;
    add('caulk', I.caulk.name, Math.max(1, ceil(trimLF / 100 * RU.caulkTubesPer100ftTrim)), 'tubes', I.caulk.price, '');
    if (ps.colors) add('touchUp', I.touchUp.name, 1, 'can', I.touchUp.price, '');

    if (a.overShingles) {
      var strapLF = g.area / (RU.strappingSpacingIn / 12);
      add('strapping', I.strapping.name + ' (' + RU.strappingSpacingIn + ' in. on center over the shingles)', ceil(strapLF * 1.05 / I.strapping.per), 'boards', I.strapping.price, strapLF.toFixed(0) + ' ft plus 5%');
      add('strapScrews', I.strapScrews.name, ceil(strapLF / (16 / 12) / I.strapScrews.per), 'bags', I.strapScrews.price, 'one every 16 in. into the rafters');
    }

    // totals
    var materials = 0; lines.forEach(function (l) { materials += l.total; });
    var tax = materials * CFG.taxPct / 100;
    var del = CFG.delivery(a.miles);
    var total = materials + tax + (del.cost || 0);

    // range: how sure the numbers are
    var lowPct = 10, highPct = 15, reasons = [];
    if (a.mode === 'trace') reasons.push('Roof outline traced on the satellite picture; the yard confirms it against the house.');
    if (num(a.pitch) <= 0) { highPct += 10; reasons.push('Roof steepness was not known, so 8/12 was assumed.'); }
    if (a.measuredBy === 'guess') { lowPct += 5; highPct += 10; reasons.push('House size was estimated, not measured.'); }
    else if (a.measuredBy === 'report' || a.measuredBy === 'card') reasons.push('House size came from a report or town record, not a tape.');
    if (g.dormers > 0) { highPct += 10; reasons.push('Dormers are figured from a count; their valleys and walls need to be measured.'); }
    if (a.overShingles) { highPct += 5; reasons.push('Going over shingles: soft spots found when strapping may need extra wood.'); }
    if (num(a.chimneys) > 0) reasons.push('Chimney flashing is made to the chimney and priced at the yard.');
    if (!ps.trimPriced) { highPct += 20; reasons.push('Standing seam trim and clips are quoted with the pre-order, so the real total is higher than the panels alone.'); }
    if (est.hasWarnings) { lowPct += 5; highPct += 10; reasons.push('Some of the numbers look unusual; the yard will check them.'); }
    var quotedLines = lines.filter(function (l) { return l.quoted; });

    return {
      answers: a, job: job, estimate: est, panelSpec: ps,
      lines: lines, quotedLines: quotedLines,
      area: g.area, squares: g.area / 100, runs: R, panels: p,
      materials: materials, tax: tax, delivery: del, total: total,
      lowPct: lowPct, highPct: Math.min(highPct, 60), low: total * (1 - lowPct / 100), high: total * (1 + Math.min(highPct, 60) / 100),
      reasons: reasons,
      notIncluded: ['Labor and installation', 'Tear-off and dumpster', 'Ice and water shield, plywood or any lumber other than strapping', 'Anything the yard has to see first (chimney kits, skylights, odd shapes)'],
      warnings: est.checks.filter(function (c) { return c.level === 'warn' && c.id !== 'prices'; })
    };
  }

  root.MMM_YARD = { DEFAULTS: DEFAULTS, answers: answers, toJob: toJob, orderList: orderList, money: money, money0: money0, panelSpec: panelSpec };
})(typeof module !== 'undefined' ? module.exports : window);
