/* Roof from a traced outline. Takes the roof-edge polygon in feet (counter-clockwise), the straight skeleton of it
   (from vendor/straight-skeleton.js: vertices [x,y,z] where z is the inset distance, polygons = one face per edge),
   which edges are peaked (gable) ends, and the pitch. Returns the planes and edge runs the yard list needs.
   Pure functions; the skeleton itself is computed by the page (it is WebAssembly). */
(function (root) {
  'use strict';
  function pf(p) { return Math.sqrt(1 + (p / 12) * (p / 12)); }
  function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }
  function shoelace(pts) { var a = 0; for (var i = 0; i < pts.length; i++) { var p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }
  function unit(a, b) { var d = dist(a, b) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; }

  /* Make the ring counter-clockwise and drop a closing duplicate. */
  function normalize(poly) {
    var p = poly.slice();
    if (p.length > 1 && dist(p[0], p[p.length - 1]) < 1e-9) p.pop();
    if (shoelace(p) < 0) p.reverse();
    return p;
  }

  function build(poly, skel, gables, pitch) {
    poly = normalize(poly);
    var n = poly.length, k = pitch / 12, PF = pf(pitch);
    var V = skel.vertices, faces = [];
    gables = gables || [];
    // one face per edge; find which edge each face sits on
    skel.polygons.forEach(function (F) {
      var edge = -1;
      for (var i = 0; i < F.length; i++) {
        var a = F[i], b = F[(i + 1) % F.length];
        if (a < n && b < n) { if ((a + 1) % n === b) edge = a; else if ((b + 1) % n === a) edge = b; }
      }
      var maxZ = 0; F.forEach(function (vi) { maxZ = Math.max(maxZ, V[vi][2]); });
      var apex = F.length === 3 ? F.filter(function (vi) { return vi >= n; })[0] : null;
      faces.push({ edge: edge, verts: F, tri: F.length === 3, apex: apex, maxZ: maxZ, gable: false, planArea: Math.abs(shoelace(F.map(function (vi) { return V[vi]; }))), eaveLen: edge >= 0 ? dist(poly[edge], poly[(edge + 1) % n]) : 0 });
    });
    var byEdge = {}; faces.forEach(function (f) { if (f.edge >= 0) byEdge[f.edge] = f; });

    // arcs: every face side that is not the base edge, keyed by vertex pair
    var arcs = {};
    faces.forEach(function (f, fi) {
      var F = f.verts;
      for (var i = 0; i < F.length; i++) {
        var a = F[i], b = F[(i + 1) % F.length];
        if (a < n && b < n) continue;
        var key = a < b ? a + '-' + b : b + '-' + a;
        if (!arcs[key]) arcs[key] = { a: Math.min(a, b), b: Math.max(a, b), faces: [] };
        arcs[key].faces.push(fi);
      }
    });

    var runs = { ridge: 0, hip: 0, valley: 0, eave: 0, rake: 0, sidewall: 0, endwall: 0, transition: 0 };
    var removedArcs = {}, notes = [];

    // gables: a peaked end replaces a triangular end face with a vertical wall
    gables.forEach(function (e) {
      var f = byEdge[e];
      if (!f || !f.tri) { notes.push('Side ' + (e + 1) + ' cannot be a peaked end as drawn; it stays an eave.'); return; }
      f.gable = true;
      var P = poly[e], Q = poly[(e + 1) % n], za = V[f.apex][2], half = dist(P, Q) / 2;
      runs.rake += 2 * Math.hypot(half, za * k);
      runs.ridge += za;                                   // ridge runs on from the apex to the end wall
      var prev = byEdge[(e + n - 1) % n], next = byEdge[(e + 1) % n];
      if (prev) prev.planArea += f.planArea / 2;
      if (next) next.planArea += f.planArea / 2;
      removedArcs[Math.min(e, f.apex) + '-' + Math.max(e, f.apex)] = true;
      var q = (e + 1) % n; removedArcs[Math.min(q, f.apex) + '-' + Math.max(q, f.apex)] = true;
    });

    // classify the remaining arcs
    var arcList = [];
    Object.keys(arcs).forEach(function (key) {
      if (removedArcs[key]) return;
      var arc = arcs[key], A = V[arc.a], B = V[arc.b];
      var len = Math.hypot(A[0] - B[0], A[1] - B[1], (A[2] - B[2]) * k);
      var kind = 'ridge';
      if (arc.faces.length === 2) {
        var e1 = faces[arc.faces[0]].edge, e2 = faces[arc.faces[1]].edge;
        var adjacent = (e1 + 1) % n === e2 || (e2 + 1) % n === e1;
        if (adjacent) {
          var c = (e1 + 1) % n === e2 ? e2 : e1;                          // the shared corner vertex
          var u1 = unit(poly[(c + n - 1) % n], poly[c]), u2 = unit(poly[c], poly[(c + 1) % n]);
          var cross = u1[0] * u2[1] - u1[1] * u2[0];
          if (Math.abs(cross) < 1e-6 && u1[0] * u2[0] + u1[1] * u2[1] > 0) kind = 'seam';   // straight wall split at a point
          else kind = cross > 0 ? 'hip' : 'valley';
        } else {
          var d1 = unit(poly[e1], poly[(e1 + 1) % n]), d2 = unit(poly[e2], poly[(e2 + 1) % n]);
          if (Math.abs(d1[0] * d2[1] - d1[1] * d2[0]) < 1e-6 && d1[0] * d2[0] + d1[1] * d2[1] > 0) kind = 'seam';
        }
      }
      if (kind !== 'seam') runs[kind] += len;
      arcList.push({ a: arc.a, b: arc.b, kind: kind, len: len });
    });
    runs.eave = faces.reduce(function (s, f) { return s + (f.gable ? 0 : f.eaveLen); }, 0);

    // planes for the panel cut list: merge faces that lie in one plane (same direction, joined by a seam)
    var planes = [], used = {};
    faces.forEach(function (f, fi) {
      if (f.gable || used[fi]) return;
      var group = [fi]; used[fi] = true;
      var d0 = unit(poly[f.edge], poly[(f.edge + 1) % n]);
      faces.forEach(function (g, gi) {
        if (used[gi] || g.gable) return;
        var d1 = unit(poly[g.edge], poly[(g.edge + 1) % n]);
        if (Math.abs(d0[0] * d1[1] - d0[1] * d1[0]) < 1e-6 && d0[0] * d1[0] + d0[1] * d1[1] > 0 && Math.abs(f.maxZ - g.maxZ) < 1e-6 && sharesSeam(fi, gi)) { group.push(gi); used[gi] = true; }
      });
      var planArea = 0, width = 0, maxZ = 0;
      group.forEach(function (gi) { planArea += faces[gi].planArea; width += faces[gi].eaveLen; maxZ = Math.max(maxZ, faces[gi].maxZ); });
      var slope = maxZ * PF, top = Math.max(0, 2 * planArea / maxZ - width);
      planes.push({ name: 'Side ' + group.map(function (gi) { return faces[gi].edge + 1; }).join('+'), shape: Math.abs(top - width) < 0.5 ? 'rect' : 'trap', width: width, topWidth: top, slope: slope, area: planArea * PF, planArea: planArea });
    });
    function sharesSeam(fi, gi) { return arcList.some(function (a) { return a.kind === 'seam' && arcs[a.a + '-' + a.b].faces.indexOf(fi) >= 0 && arcs[a.a + '-' + a.b].faces.indexOf(gi) >= 0; }); }

    var footprint = Math.abs(shoelace(poly));
    return { poly: poly, faces: faces, arcs: arcList, planes: planes, runs: runs, footprintSqFt: footprint, area: footprint * PF, pitchFactor: PF, notes: notes,
      typicalSlope: planes.length ? Math.max.apply(null, planes.map(function (p) { return p.slope; })) : 0 };
  }

  /* Lat/lon ring -> local feet, origin at the first point. Good to well under a foot across a house. */
  function toFeet(latlngs) {
    var lat0 = latlngs[0][0], lon0 = latlngs[0][1], ftLat = 364566, ftLon = 364566 * Math.cos(lat0 * Math.PI / 180);
    return latlngs.map(function (ll) { return [(ll[1] - lon0) * ftLon, (ll[0] - lat0) * ftLat]; });
  }
  /* Snap corners to right angles relative to the longest side (most houses are rectangular). */
  function straighten(pts) {
    pts = normalize(pts); var n = pts.length; if (n < 3) return pts;
    var best = 0, bestLen = 0;
    for (var i = 0; i < n; i++) { var L = dist(pts[i], pts[(i + 1) % n]); if (L > bestLen) { bestLen = L; best = i; } }
    var u = unit(pts[best], pts[(best + 1) % n]), v = [-u[1], u[0]], o = pts[best];
    var local = pts.map(function (p) { var dx = p[0] - o[0], dy = p[1] - o[1]; return [dx * u[0] + dy * u[1], dx * v[0] + dy * v[1]]; });
    // walk the ring, forcing each side to be horizontal or vertical in the rotated frame
    var out = [local[0].slice()];
    for (var j = 1; j < n; j++) {
      var prev = out[j - 1], cur = local[j], dx2 = cur[0] - prev[0], dy2 = cur[1] - prev[1];
      out.push(Math.abs(dx2) >= Math.abs(dy2) ? [cur[0], prev[1]] : [prev[0], cur[1]]);
    }
    // close the ring consistently: last side back to the first point
    var last = out[n - 1], first = out[0];
    if (Math.abs(last[0] - first[0]) < Math.abs(last[1] - first[1])) last[0] = first[0]; else last[1] = first[1];
    return out.map(function (p) { return [o[0] + p[0] * u[0] + p[1] * v[0], o[1] + p[0] * u[1] + p[1] * v[1]]; });
  }
  root.MMM_ROOFGEOM = { build: build, toFeet: toFeet, straighten: straighten, normalize: normalize, shoelace: shoelace };
})(typeof module !== 'undefined' ? module.exports : window);
