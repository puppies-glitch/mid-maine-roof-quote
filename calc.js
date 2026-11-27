/* Metal roof estimator: calculation engine (v3.1: gambrel sections, shed high-side options).
   Pure functions, no DOM. Loaded by index.html, test.js and validate.js.

   Two ways in:
     mode 'sections': any number of roof SECTIONS (gable / hip / shed, each with its own length, width,
                      pitch, overhangs, joins to the main roof and dormer counts). Each section expands into
                      measured PLANES (rect / trap / tri) and TRIM RUNS, and everything is summed.
     mode 'direct':   an aerial report: roof area plus ridge, hip, valley, eave, rake, wall footage.
   Then one common path: panels, trim, closures, underlayment, fasteners, deck sheathing or strapping, details,
   tax, delivery, contingency, an uncertainty-widened range, and cross-checks. Materials only: no labor. */
(function (root) {
  'use strict';

  var TRIM_PIECE_FT = 10;      // trim comes in 10'6" pieces; 10 ft usable after the 6" lap
  var CLOSURE_PIECE_FT = 3;    // foam closure strips are 3 ft long
  var SPLICE_LAP_FT = 0.5;     // 6" end lap when a slope needs two panels
  var PRICE_STALE_DAYS = 90;


  function pitchFactor(rise) { return Math.sqrt(1 + (rise / 12) * (rise / 12)); }
  function ceil(n) { return Math.ceil(n - 1e-9); }
  function num(v) { v = parseFloat(v); return isNaN(v) ? 0 : v; }
  function emptyRuns() { return { ridge: 0, hip: 0, valley: 0, eave: 0, rake: 0, sidewall: 0, endwall: 0, transition: 0 }; }
  function addRuns(a, b) { Object.keys(a).forEach(function (k) { a[k] += num(b[k]); }); }

  /* ---------- One section: simple shape -> planes and runs ----------
     length is along the ridge. For a wing that joins the main roof, measure length to the main wall;
     each joined end drops its rakes/eave, extends the ridge by half the width and adds two valleys. */
  function sectionPlanes(s) {
    var eo = num(s.eaveOverhangIn) / 12, ro = num(s.rakeOverhangIn) / 12;
    var pitch = num(s.pitch), pf = pitchFactor(pitch);
    var planes = [], runs = emptyRuns();
    var L = num(s.length), W = num(s.width), name = s.name || 'Section';
    var joins = Math.min(Math.max(Math.round(num(s.joins)), 0), 2);
    var footprint = 0;
    if (s.shape === 'gable') {
      var run = W / 2 + eo, slope = run * pf, eave = L + 2 * ro * (1 - joins / 2);   // a joined end has no rake overhang
      planes.push({ name: name + ' front', shape: 'rect', width: eave, topWidth: 0, slope: slope });
      planes.push({ name: name + ' back', shape: 'rect', width: eave, topWidth: 0, slope: slope });
      runs.ridge = eave + joins * (W / 2);
      runs.eave = 2 * eave;
      runs.rake = (4 - 2 * joins) * slope;
      runs.valley = joins * 2 * run * Math.sqrt(2 + (pitch / 12) * (pitch / 12));
      footprint = eave * (W + 2 * eo);
    } else if (s.shape === 'shed') {
      var runS = W + 2 * eo, slopeS = runS * pf, eaveS = L + 2 * ro * (1 - joins / 2);
      planes.push({ name: name, shape: 'rect', width: eaveS, topWidth: 0, slope: slopeS });
      runs.eave = eaveS; runs.rake = (2 - joins) * slopeS;
      if (s.highSide === 'wall') runs.endwall = eaveS;          // porch or addition roof: high edge flashed to a wall
      else if (s.highSide === 'open') runs.ridge = eaveS;        // freestanding lean-to: capped high edge
      else runs.transition = eaveS;                              // high edge runs under another roof
      runs.sidewall = joins * slopeS;                            // a side that runs along a wall
      footprint = eaveS * (W + 2 * eo);
    } else if (s.shape === 'gambrel') {
      // lower (steep) slope covers breakFrac of the half-width, upper (shallow) slope the rest; both run the full length
      var bf = Math.min(Math.max(num(s.breakFrac) || 0.5, 0.2), 0.8), lowP = num(s.lowPitch) || 24, upP = num(s.upPitch) || 6;
      var half = W / 2, lowRun = half * bf + eo, upRun = half * (1 - bf);
      var lowSlope = lowRun * pitchFactor(lowP), upSlope = upRun * pitchFactor(upP), eaveG = L + 2 * ro * (1 - joins / 2);
      planes.push({ name: name + ' front lower', shape: 'rect', width: eaveG, topWidth: 0, slope: lowSlope });
      planes.push({ name: name + ' back lower', shape: 'rect', width: eaveG, topWidth: 0, slope: lowSlope });
      planes.push({ name: name + ' front upper', shape: 'rect', width: eaveG, topWidth: 0, slope: upSlope });
      planes.push({ name: name + ' back upper', shape: 'rect', width: eaveG, topWidth: 0, slope: upSlope });
      runs.ridge = eaveG + joins * (W / 2);
      runs.eave = 2 * eaveG;
      runs.rake = (4 - 2 * joins) * (lowSlope + upSlope);
      runs.transition = 2 * eaveG;                       // gambrel transition trim at the pitch break, both sides
      runs.valley = joins * 2 * (lowRun + upRun) * Math.sqrt(2 + (upP / 12) * (upP / 12));
      footprint = eaveG * (W + 2 * eo);
    } else {   // hip
      var Lh = Math.max(L, W), Wh = Math.min(L, W);
      var runH = Wh / 2 + eo, slopeH = runH * pf;
      var eaveLong = Lh + 2 * eo, eaveShort = Wh + 2 * eo, ridge = Lh - Wh;
      planes.push({ name: name + ' front', shape: 'trap', width: eaveLong, topWidth: ridge, slope: slopeH });
      planes.push({ name: name + ' back', shape: 'trap', width: eaveLong, topWidth: ridge, slope: slopeH });
      var hipLen = runH * Math.sqrt(2 + (pitch / 12) * (pitch / 12));
      var ends = 2 - joins;
      for (var e = 0; e < ends; e++) planes.push({ name: name + (e ? ' right end' : ' left end'), shape: 'tri', width: eaveShort, topWidth: 0, slope: slopeH });
      runs.ridge = ridge + joins * (Wh / 2);
      runs.hip = 4 * hipLen * ends / 2;
      runs.eave = 2 * eaveLong + ends * eaveShort;
      runs.valley = joins * 2 * runH * Math.sqrt(2 + (pitch / 12) * (pitch / 12));
      footprint = eaveLong * eaveShort;
    }
    // dormers: each adds its own small planes and runs; the main roof under it is not subtracted (conservative)
    var dg = Math.max(Math.round(num(s.dormersGable)), 0), ds = Math.max(Math.round(num(s.dormersShed)), 0);
    var gw = num(s.dormerGableW) || 6, gd = num(s.dormerGableD) || 8, sw = num(s.dormerShedW) || 10, sd = num(s.dormerShedD) || 8, sp = num(s.dormerShedPitch) || 3;
    for (var i = 0; i < dg; i++) {
      var dRun = gw / 2, dSlope = dRun * pf;
      planes.push({ name: name + ' gable dormer ' + (i + 1) + ' L', shape: 'rect', width: gd, topWidth: 0, slope: dSlope });
      planes.push({ name: name + ' gable dormer ' + (i + 1) + ' R', shape: 'rect', width: gd, topWidth: 0, slope: dSlope });
      runs.ridge += gd; runs.rake += 2 * dSlope; runs.eave += 2 * gd;
      runs.valley += 2 * gd * Math.sqrt(1 + (pitch / 12) * (pitch / 12)) * 1.1;    // dormer-to-main valleys, approx
      runs.endwall += gw;                                                             // main roof meets dormer face wall
    }
    for (var j = 0; j < ds; j++) {
      var sSlope = sd * pitchFactor(sp);
      planes.push({ name: name + ' shed dormer ' + (j + 1), shape: 'rect', width: sw, topWidth: 0, slope: sSlope });
      runs.eave += sw; runs.transition += sw; runs.rake += 2 * sSlope;
      runs.sidewall += 2 * sd * pf;                                                  // main roof meets dormer side walls
    }
    return { planes: planes, runs: runs, footprintSqFt: footprint, dormers: dg + ds };
  }

  /* ---------- Geometry ---------- */
  function planeGeometry(p) {
    var w = num(p.width), t = p.shape === 'trap' ? num(p.topWidth) : 0, s = num(p.slope);
    var g = { name: p.name || 'Plane', shape: p.shape, width: w, topWidth: t, slope: s };
    if (p.shape === 'rect') { g.area = w * s; g.top = w; g.side = s; }
    else if (p.shape === 'trap') { g.area = (w + t) / 2 * s; g.top = t; g.side = Math.sqrt(s * s + Math.pow((w - t) / 2, 2)); }
    else { g.area = w / 2 * s; g.top = 0; g.side = Math.sqrt(s * s + Math.pow(w / 2, 2)); }
    g.sides = 2 * g.side;
    return g;
  }

  function geometry(job) {
    var g = { mode: job.mode === 'direct' ? 'direct' : 'sections', planes: [], runs: emptyRuns(), area: 0, footprintSqFt: 0, dormers: 0, sections: 0 };
    if (g.mode === 'sections') {
      (job.sections || []).forEach(function (s) {
        if (num(s.length) <= 0 || num(s.width) <= 0) return;
        var sp = sectionPlanes(s);
        g.sections++;
        sp.planes.forEach(function (p) { g.planes.push(planeGeometry(p)); });
        addRuns(g.runs, sp.runs);
        g.footprintSqFt += sp.footprintSqFt; g.dormers += sp.dormers;
      });
      // extra runs measured on site that the shapes cannot know (walls, pitch changes, extra valleys)
      if (job.extraRuns) addRuns(g.runs, job.extraRuns);
      g.planes.forEach(function (p) { g.area += p.area; });
      g.typicalSlope = g.planes.length ? Math.max.apply(null, g.planes.map(function (p) { return p.slope; })) : 0;
    } else {
      g.area = num(job.directAreaSqFt);
      if (job.directRuns) addRuns(g.runs, job.directRuns);
      g.typicalSlope = num(job.directSlopeFt) > 0 ? num(job.directSlopeFt) : (g.runs.eave > 0 ? g.area / g.runs.eave : 0);
    }
    g.squares = g.area / 100;
    g.eaveEdges = 0; g.topEdges = 0; g.sideEdges = 0;
    g.planes.forEach(function (p) { g.eaveEdges += p.width; g.topEdges += p.top; g.sideEdges += p.sides; });
    return g;
  }

  /* ---------- Panels ---------- */
  function orderLength(slope, i) {
    var pieces = 1, pieceLen = slope;
    var maxFt = Math.max(num(i.maxPanelFt), 1);
    if (slope > maxFt) { pieces = ceil(slope / maxFt); pieceLen = slope / pieces + SPLICE_LAP_FT; }
    var incIn = num(i.lengthIncrementIn) || 1;
    var lenIn = ceil(pieceLen * 12 / incIn) * incIn;
    return { pieces: pieces, lenIn: lenIn, lenFt: lenIn / 12 };
  }

  function panelPlan(i, g) {
    var covFt = Math.max(num(i.coverageIn), 1) / 12;
    var groups = {}, perPlane = [], baseRuns = 0, totalPieces = 0, totalLF = 0;
    function take(name, shape, runs, slope, cut) {
      var o = orderLength(slope, i);
      if (!groups[o.lenIn]) groups[o.lenIn] = { lenIn: o.lenIn, lenFt: o.lenFt, piecesPerRun: o.pieces, runs: 0, cutRuns: 0 };
      groups[o.lenIn].runs += runs; if (cut) groups[o.lenIn].cutRuns += runs;
      perPlane.push({ name: name, shape: shape, runs: runs, lenIn: o.lenIn, pieces: o.pieces, cut: cut });
      baseRuns += runs;
    }
    if (g.planes.length) {
      g.planes.forEach(function (p) {
        if (p.shape === 'rect') take(p.name, 'rect', ceil(p.width / covFt), p.slope, false);
        else take(p.name, p.shape, ceil(p.area / covFt / p.slope), p.slope, true);   // area-based: cut-list panels
      });
    } else if (g.area > 0 && g.typicalSlope > 0) {
      take('Whole roof (aerial)', 'area', ceil(g.area / covFt / g.typicalSlope), g.typicalSlope, true);
    }
    var extraRuns = ceil(baseRuns * num(i.wastePct) / 100);
    var list = Object.keys(groups).map(function (k) { return groups[k]; }).sort(function (a, b) { return b.lenIn - a.lenIn; });
    if (list.length && extraRuns) list[0].runs += extraRuns;      // spares at the longest length (can be cut down)
    list.forEach(function (gr) { gr.pieces = gr.runs * gr.piecesPerRun; gr.lf = gr.pieces * gr.lenFt; totalPieces += gr.pieces; totalLF += gr.lf; });
    var extraLF = list.length ? extraRuns * list[0].piecesPerRun * list[0].lenFt : 0;
    return { coverageFt: covFt, groups: list, perPlane: perPlane, baseRuns: baseRuns, extraRuns: extraRuns, totalRuns: baseRuns + extraRuns,
      totalPieces: totalPieces, totalLF: totalLF, extraLF: extraLF, coveredArea: totalLF * covFt,
      splitRuns: perPlane.some(function (p) { return p.pieces > 1; }) };
  }

  /* ---------- Existing roof: deck sheathing, or strapping over the old shingles (materials only) ---------- */
  function existingRoof(i, g) {
    var x = { over: !!i.overExisting, deckSheets: 0, strappingBoards: 0, strappingLF: 0, strappingScrews: 0 };
    var sheets = Math.max(Math.round(num(i.deckSheets)), 0);
    var rot = Math.max(num(i.rotAllowancePct), 0);
    x.deckSheets = ceil(sheets * (1 + rot / 100));
    if (x.over) {
      var spacingFt = Math.max(num(i.strappingSpacingIn), 6) / 12;
      x.strappingLF = g.area / spacingFt;                       // horizontal strapping across every plane
      var boardFt = Math.max(num(i.strappingBoardFt), 4);
      x.strappingBoards = ceil(x.strappingLF * 1.05 / boardFt);
      x.strappingScrews = x.strappingLF / (16 / 12);            // one screw every 16" into rafters
    }
    return x;
  }

  /* ---------- Materials ---------- */
  function materials(i, g, p, x) {
    var lines = [];
    var P = i.prices || {};
    var price = function (k) { return Math.max(num(P[k]), 0); };
    function add(key, item, qty, unit, unitPrice, note) {
      if (qty <= 0) return;
      lines.push({ key: key, item: item, qty: qty, unit: unit, unitPrice: unitPrice, total: qty * unitPrice, note: note || '' });
    }
    var ss = i.system === 'standing';
    var R = g.runs;
    var bag = Math.max(num(i.screwsPerBag), 1);

    p.groups.forEach(function (gr, idx) {
      add('panels' + (idx ? idx : ''), (ss ? 'Standing seam panels' : 'Ribbed roof panels') + ' (' + (i.gaugeLabel || 'panel') + ', ' + num(i.coverageIn) + '" coverage)',
        gr.pieces, 'panels @ ' + fmtLen(gr.lenIn), gr.lenFt * price('panelPerLF'),
        gr.lf.toFixed(0) + ' linear ft @ $' + price('panelPerLF').toFixed(2) + '/ft' +
        (gr.cutRuns ? ', ' + gr.cutRuns * gr.piecesPerRun + ' are cut-list panels (hip, triangle or aerial)' : '') +
        (idx === 0 && p.extraRuns ? ', incl. ' + p.extraRuns + ' extra for waste' : ''));
    });

    // trim
    var ridgeVent = !!i.ridgeVent;
    add('ridge', R.hip ? 'Ridge & hip cap' : 'Ridge cap', ceil((R.ridge + R.hip) / TRIM_PIECE_FT), "10'6\" pieces", price('ridgePiece'), (R.ridge + R.hip).toFixed(0) + ' ft');
    add('eave', 'Eave trim / drip edge', ceil(R.eave / TRIM_PIECE_FT), "10'6\" pieces", price('eavePiece'), R.eave.toFixed(0) + ' ft');
    add('rake', 'Gable (rake) trim', ceil(R.rake / TRIM_PIECE_FT), "10'6\" pieces", price('rakePiece'), R.rake.toFixed(0) + ' ft');
    add('valley', 'Valley flashing', ceil(R.valley / TRIM_PIECE_FT), "10'6\" pieces", price('valleyPiece'), R.valley.toFixed(0) + ' ft');
    add('sidewall', 'Sidewall flashing', ceil(R.sidewall / TRIM_PIECE_FT), "10'6\" pieces", price('sidewallPiece'), R.sidewall.toFixed(0) + ' ft');
    add('endwall', 'Endwall flashing', ceil(R.endwall / TRIM_PIECE_FT), "10'6\" pieces", price('endwallPiece'), R.endwall.toFixed(0) + ' ft');
    add('transition', 'High-side / pitch-change transition', ceil(R.transition / TRIM_PIECE_FT), "10'6\" pieces", price('transitionPiece'), R.transition.toFixed(0) + ' ft');

    // closures: ridge gets vented closure when a ridge vent is chosen, foam otherwise
    add('closureIn', 'Inside closure strips (eave)', ceil(R.eave / CLOSURE_PIECE_FT), '3 ft strips', price('closure'), 'seal under panel at eave');
    var outLF = R.hip * 2 + R.endwall + R.transition + (ridgeVent ? 0 : R.ridge * 2);
    add('closureOut', 'Outside closure strips (' + (ridgeVent ? '' : 'ridge, ') + 'hip, endwall, transition)', ceil(outLF / CLOSURE_PIECE_FT), '3 ft strips', price('closure'), outLF.toFixed(0) + ' ft');
    if (ridgeVent) add('ridgeVent', 'Vented ridge closure (profile vent)', ceil(R.ridge * 2), 'ft', price('ridgeVentFt'), 'both sides of ' + R.ridge.toFixed(0) + ' ft ridge');

    // underlayment
    var lap = num(i.underlaymentLapPct), rollU = Math.max(num(i.underlaymentRollSqFt), 1);
    add('underlayment', 'Synthetic underlayment', ceil(g.area * (1 + lap / 100) / rollU), rollU + ' sq ft rolls', price('underlaymentRoll'), g.area.toFixed(0) + ' sq ft + ' + lap + '% lap');
    if (i.iceWater) {
      var iwArea = R.eave * 6 + R.valley * 3 + (R.sidewall + R.endwall) * 2 + num(i.chimneys) * 40 + num(i.skylights) * 30;
      var rollI = Math.max(num(i.iceWaterRollSqFt), 1);
      add('iceWater', 'Ice & water shield (6 ft up eaves, 3 ft valleys, 2 ft at walls, around chimneys and skylights)', ceil(iwArea * 1.05 / rollI), rollI + ' sq ft rolls', price('iceWaterRoll'), iwArea.toFixed(0) + ' sq ft');
    }

    // fasteners
    var trimLF = R.ridge * 2 + R.hip * 2 + R.eave + R.rake + R.valley * 2 + R.sidewall + R.endwall + R.transition;
    if (ss) {
      var clips = 0;
      p.groups.forEach(function (gr) { clips += gr.pieces * (ceil(gr.lenFt / (Math.max(num(i.clipSpacingIn), 1) / 12)) + 1); });
      add('clips', 'Panel clips (' + num(i.clipSpacingIn) + '" o.c.)', clips, 'each', price('clip'), '');
      add('pancake', 'Pancake head clip screws (2 per clip)', ceil(clips * 2 / bag), 'bags of ' + bag, price('pancakeBag'), '');
    } else {
      var panelScrews = p.coveredArea / 100 * num(i.screwsPerSquare);
      var screwLen = x.over ? ' (long enough to reach the strapping)' : '';
      add('screws', 'Metal-to-wood panel screws (' + num(i.screwsPerSquare) + ' per square)' + screwLen, ceil(panelScrews / bag), 'bags of ' + bag, price('screwBag'), Math.round(panelScrews) + ' screws');
    }
    var stitchCount = trimLF;
    if (!ss && i.stitchSideLaps) stitchCount += p.totalLF / 2;
    add('stitch', 'Stitch / trim screws (12" o.c. on trim' + (!ss && i.stitchSideLaps ? ', 24" o.c. side laps' : '') + ')', ceil(stitchCount / bag), 'bags of ' + bag, price('stitchBag'), Math.round(stitchCount) + ' screws');

    // sealants
    var butylLF = R.ridge * 2 + R.hip * 2 + R.endwall + R.transition;
    p.groups.forEach(function (gr) { if (gr.piecesPerRun > 1) butylLF += gr.runs * (gr.piecesPerRun - 1) * p.coverageFt; });
    if (!ss && i.butylSideLaps) butylLF += p.totalLF;
    var rollB = Math.max(num(i.butylRollFt), 1);
    add('butyl', 'Butyl sealant tape', ceil(butylLF / rollB), rollB + ' ft rolls', price('butylRoll'), butylLF.toFixed(0) + ' ft');
    add('sealant', 'Metal roof sealant', Math.max(2, ceil((trimLF + num(i.chimneys) * 30 + num(i.skylights) * 20) / 60)), 'tubes', price('sealantTube'), '');

    // details
    add('chimneyKits', 'Chimney flashing (step, apron, cricket, counterflashing)', Math.max(Math.round(num(i.chimneys)), 0), 'each', price('chimneyKit'), 'step, apron, cricket and counterflashing material');
    add('skylightKits', 'Skylight flashing kit', Math.max(Math.round(num(i.skylights)), 0), 'each', price('skylightKit'), '');
    add('boots', 'Pipe boot flashings', Math.max(Math.round(num(i.pipeBoots)), 0), 'each', price('pipeBoot'), '');
    add('snowGuards', 'Snow guards', Math.max(Math.round(num(i.snowGuards)), 0), 'each', price('snowGuard'), '');
    add('paint', 'Touch-up paint', 1, 'can', price('touchUp'), '');

    // existing-roof materials
    if (x.over) {
      add('strapping', 'Strapping / purlins (' + num(i.strappingSpacingIn) + '" o.c.)', x.strappingBoards, num(i.strappingBoardFt) + ' ft boards', price('strappingBoard'), x.strappingLF.toFixed(0) + ' ft + 5%');
      add('strappingScrews', 'Strapping screws (3", 16" o.c.)', ceil(x.strappingScrews / bag), 'bags of ' + bag, price('strappingScrewBag'), Math.round(x.strappingScrews) + ' screws');
    }
    if (x.deckSheets > 0) {
      add('deck', 'Deck repair sheathing (4×8 ' + (i.deckSheetType || 'OSB') + ')', x.deckSheets, 'sheets', num(i.deckSheetPrice), 'incl. ' + num(i.rotAllowancePct) + '% rot allowance');
    }

    var subtotal = 0;
    lines.forEach(function (l) { subtotal += l.total; });
    return { lines: lines, subtotal: subtotal, trimLF: trimLF };
  }

  /* ---------- Costs and range (materials only) ---------- */
  function costs(i, g, m, x, checks) {
    var c = {};
    c.materials = m.subtotal;
    c.tax = c.materials * num(i.taxPct) / 100;
    c.delivery = num(i.deliveryFee);
    c.beforeContingency = c.materials + c.tax + c.delivery;
    c.contingency = c.beforeContingency * num(i.contingencyPct) / 100;
    c.total = c.beforeContingency + c.contingency;
    c.perSqFt = g.area > 0 ? c.total / g.area : 0;
    c.materialsPerSquare = g.squares > 0 ? (c.materials + c.tax) / g.squares : 0;

    // range widens with what is not known yet
    var lowPct = 10, highPct = 15, unknowns = [];
    if (g.mode === 'direct') { lowPct += 5; highPct += 10; unknowns.push('Measurements are from an aerial report, not a site measurement.'); }
    if (i.deckUnknown) { highPct += 10; unknowns.push('Deck condition is unknown until the old roof is off; sheathing is priced per sheet.'); }
    else if (x.deckSheets > 0) unknowns.push('Deck repair is estimated at ' + x.deckSheets + ' sheets; the real count is known once the roof is open.');
    if (x.over) { highPct += 5; unknowns.push('Going over the old roof: soft spots found when strapping need extra sheathing.'); }
    if (num(i.chimneys) > 0) unknowns.push('Chimney flashing and masonry condition (' + Math.round(num(i.chimneys)) + ').');
    if (num(i.skylights) > 0) unknowns.push('Skylight condition; replacing a unit is not included (' + Math.round(num(i.skylights)) + ').');
    if (checks && checks.some(function (k) { return k.level === 'warn'; })) { lowPct += 5; highPct += 10; unknowns.push('The inputs did not all reconcile; see Checks.'); }
    if (g.dormers > 0) unknowns.push('Dormer valleys and wall flashing are approximated from counts; measure them on site.');
    c.lowPct = lowPct; c.highPct = Math.min(highPct, 60);
    c.low = c.total * (1 - lowPct / 100);
    c.high = c.total * (1 + c.highPct / 100);
    c.unknowns = unknowns;
    return c;
  }

  /* ---------- Cross-checks ---------- */
  function checks(i, g, p, today) {
    var out = [];
    var R = g.runs;
    function push(id, level, msg) { out.push({ id: id, level: level, msg: msg }); }
    function pct(a, b) { return b > 0 ? Math.abs(a - b) / b * 100 : (a > 0 ? 100 : 0); }

    if (g.area <= 0) { push('none', 'warn', g.mode === 'direct' ? 'Enter the roof area from the report.' : 'No roof sections entered.'); return out; }

    if (g.mode === 'sections') {
      push('sections', 'ok', g.sections + ' section' + (g.sections === 1 ? '' : 's') + (g.dormers ? ' and ' + g.dormers + ' dormer' + (g.dormers === 1 ? '' : 's') : '') + ' expanded to ' + g.planes.length + ' planes, ' + g.area.toFixed(0) + ' sq ft.');
      var mA = num(i.measuredAreaSqFt), mE = num(i.measuredEaveFt), mR = num(i.measuredRidgeFt);
      if (mA > 0) { var dA = pct(g.area, mA); push('mArea', dA > 10 ? 'warn' : 'ok', 'Sections give ' + g.area.toFixed(0) + ' sq ft; the report or site measure says ' + mA.toFixed(0) + ' sq ft (' + dA.toFixed(0) + '% apart).' + (dA > 10 ? ' Re-check section sizes, pitches and overhangs.' : '')); }
      if (mE > 0) { var dE = pct(R.eave, mE); push('mEave', dE > 10 ? 'warn' : 'ok', 'Sections give ' + R.eave.toFixed(0) + ' ft of eave; measured ' + mE.toFixed(0) + ' ft (' + dE.toFixed(0) + '% apart).'); }
      if (mR > 0) { var dR = pct(R.ridge, mR); push('mRidge', dR > 10 ? 'warn' : 'ok', 'Sections give ' + R.ridge.toFixed(0) + ' ft of ridge; measured ' + mR.toFixed(0) + ' ft (' + dR.toFixed(0) + '% apart).'); }
      if (!(mA > 0 || mE > 0 || mR > 0)) push('measured', 'info', 'No measured totals entered. Enter the roof area, eave or ridge footage from a site measure or aerial report to cross-check the sections.');
    } else {
      // direct mode: sanity between area and footage
      if (R.eave > 0) {
        var slopeEst = g.area / R.eave;
        push('dSlope', slopeEst < 4 || slopeEst > 45 ? 'warn' : 'ok', 'Area ÷ eave footage implies an average eave-to-ridge run of ' + slopeEst.toFixed(1) + ' ft' + (slopeEst < 4 || slopeEst > 45 ? ', which is implausible. Check the area and the eave footage.' : '.'));
      } else push('dEave', 'warn', 'No eave footage entered; eave trim, closures and ice & water will be zero.');
      if (R.ridge + R.hip === 0) push('dRidge', 'warn', 'No ridge or hip footage entered; ridge cap will be zero.');
      if (R.rake + R.hip === 0) push('dRake', 'warn', 'No rake or hip footage: every roof has one or the other.');
      if (R.ridge > R.eave / 2 + 1) push('dRidgeLong', 'warn', 'Ridge footage is more than half the eave footage, which is unusual. Check both.');
      if (num(i.directSlopeFt) <= 0) push('dLen', 'info', 'No typical panel length given, so panels are figured at area ÷ eave footage = ' + g.typicalSlope.toFixed(1) + ' ft. Enter the eave-to-ridge length from the report for a better cut list.');
    }

    // panel coverage covers the area
    var covNoWaste = (p.totalLF - p.extraLF) * p.coverageFt;
    push('coverage', covNoWaste + 1e-6 >= g.area ? 'ok' : 'warn', 'Ordered panels cover ' + p.coveredArea.toFixed(0) + ' sq ft (' + covNoWaste.toFixed(0) + ' before waste) against ' + g.area.toFixed(0) + ' sq ft of roof.');

    // plausibility
    g.planes.forEach(function (pl, idx) {
      if (pl.slope > 60) push('slope' + idx, 'warn', pl.name + ': slope ' + pl.slope.toFixed(1) + ' ft is longer than almost any residential roof. Check it.');
      if (pl.width > 200) push('width' + idx, 'warn', pl.name + ': width ' + pl.width.toFixed(0) + ' ft is unusual. Check it.');
    });
    if (g.area < 100) push('small', 'warn', 'Roof area under 100 sq ft. Check the units (feet, not inches).');
    if (g.area > 20000) push('large', 'warn', 'Roof area over 20,000 sq ft. Check the units.');
    if (p.splitRuns) push('split', 'info', 'At least one slope is longer than the longest panel (' + num(i.maxPanelFt) + ' ft), so those runs are split with a 6" end lap.');
    if (i.system === 'standing' && num(i.coverageIn) > 24) push('ss', 'warn', 'Standing seam panels are normally 12" to 20" wide; check the coverage width.');
    var minPitch = g.mode === 'sections' ? Math.min.apply(null, (i.sections || []).map(function (s) { return num(s.pitch); }).concat([99])) : num(i.directPitch);
    if (i.system === 'exposed' && minPitch > 0 && minPitch < 3 && !i.butylSideLaps) push('lowslope', 'warn', 'Pitch under 3/12 with exposed fasteners: most panels want sealed side laps. Consider butyl tape at side laps.');
    if (i.overExisting && num(i.layers) >= 2) push('over2', 'warn', 'Going over two or more existing layers is not allowed by most codes. Plan a tear-off.');

    var asOf = i.priceAsOf ? new Date(i.priceAsOf) : null;
    if (asOf && !isNaN(asOf.getTime())) {
      var days = Math.floor(((today || new Date()) - asOf) / 86400000);
      push('prices', days > PRICE_STALE_DAYS ? 'warn' : 'ok', 'Price list dated ' + i.priceAsOf + ' (' + days + ' days old)' + (days > PRICE_STALE_DAYS ? '. Over ' + PRICE_STALE_DAYS + ' days: get a fresh quote before using this number.' : '.'));
    } else push('prices', 'warn', 'No price list date. Enter the date of the quote these prices came from.');
    return out;
  }

  function estimate(job, today) {
    var g = geometry(job);
    var p = panelPlan(job, g);
    var x = existingRoof(job, g);
    var m = materials(job, g, p, x);
    var k = checks(job, g, p, today);
    var c = costs(job, g, m, x, k);
    return { geometry: g, panels: p, existing: x, materials: m, costs: c, checks: k, hasWarnings: k.some(function (q) { return q.level === 'warn'; }) };
  }

  function fmtLen(inches) {
    var ft = Math.floor(inches / 12), inn = Math.round(inches - ft * 12);
    if (inn === 12) { ft += 1; inn = 0; }
    return ft + "' " + inn + '"';
  }

  root.RoofCalc = { pitchFactor: pitchFactor, sectionPlanes: sectionPlanes, planeGeometry: planeGeometry, geometry: geometry, orderLength: orderLength,
    panelPlan: panelPlan, existingRoof: existingRoof, materials: materials, costs: costs, checks: checks, estimate: estimate, fmtLen: fmtLen, PRICE_STALE_DAYS: PRICE_STALE_DAYS };
})(typeof module !== 'undefined' ? module.exports : window);
