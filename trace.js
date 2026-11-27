/* Trace the roof on a satellite picture. Leaflet map, tap the corners, straighten, mark peaked ends, then
   the outline goes to the skeleton library and roofgeom.js for the roof planes.
   mount(el, opts) -> controller.  opts.tiles: 'esri' (live imagery) or { data: {'z/x/y': dataURI}, center:[lat,lon], zoom } for the demo. */
(function (root) {
  'use strict';
  var G = root.MMM_ROOFGEOM;
  var ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
  var ESRI_ATTR = 'Imagery &copy; Esri, Maxar, Earthstar Geographics, and the GIS User Community';
  /* Maine's own aerial photos (Maine GeoLibrary), free and public, much sharper than the worldwide basemap where they
     cover. Newest first; the page asks each one whether it has a picture at the house and uses the first that does. */
  var MAINE = [
    { id: 'orthoRegional2022', year: 2022, url: 'https://gis.maine.gov/image/rest/services/Regional/orthoRegional2022/ImageServer' },
    { id: 'orthoRegional2021', year: 2021, url: 'https://gis.maine.gov/image/rest/services/Regional/orthoRegional2021/ImageServer' },
    { id: 'orthoRegional2020', year: 2020, url: 'https://gis.maine.gov/image/rest/services/Regional/orthoRegional2020/ImageServer' },
    { id: 'orthoRegional2019', year: 2019, url: 'https://gis.maine.gov/image/rest/services/Regional/orthoRegional2019/ImageServer' },
    { id: 'orthoRegional2018', year: 2018, url: 'https://gis.maine.gov/image/rest/services/Regional/orthoRegional2018/ImageServer' }
  ];
  var R_EARTH = 6378137;
  /* An ArcGIS image service as map tiles: each tile is one exportImage request for that tile's Web Mercator box,
     rendered at 512 px so it is sharp on a phone screen. */
  var MaineLayer = L.TileLayer.extend({
    getTileUrl: function (c) {
      var n = Math.pow(2, c.z), size = 2 * Math.PI * R_EARTH / n, x0 = -Math.PI * R_EARTH + c.x * size, y0 = Math.PI * R_EARTH - (c.y + 1) * size;
      return this.options.service + '/exportImage?bbox=' + [x0, y0, x0 + size, y0 + size].join(',') + '&bboxSR=3857&imageSR=3857&size=512,512&format=jpg&interpolation=RSP_BilinearInterpolation&f=image';
    }
  });
  function maineCoverage(lat, lon) {
    var geom = encodeURIComponent(JSON.stringify({ x: lon, y: lat, spatialReference: { wkid: 4326 } }));
    return Promise.all(MAINE.map(function (m) {
      return fetch(m.url + '/identify?geometry=' + geom + '&geometryType=esriGeometryPoint&returnGeometry=false&returnCatalogItems=false&f=json')
        .then(function (r) { return r.json(); }).then(function (d) { return d && d.value && d.value !== 'NoData' ? m : null; }).catch(function () { return null; });
    })).then(function (list) { return list.filter(Boolean)[0] || null; });
  }
  var BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAMLCwgAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==';

  function mount(el, opts) {
    opts = opts || {};
    var map = L.map(el, { zoomControl: true, attributionControl: true, tap: true, doubleClickZoom: false, maxZoom: 21 });
    var tiles, source = { name: 'Esri', label: 'Esri worldwide imagery' };
    if (opts.tiles && opts.tiles.data) {
      var Data = L.TileLayer.extend({ getTileUrl: function (c) { return opts.tiles.data[c.z + '/' + c.x + '/' + c.y] || BLANK; } });
      tiles = new Data('', { maxNativeZoom: 19, maxZoom: 21, attribution: (opts.tiles.attribution || ESRI_ATTR) + ' (sample area)' });
      source = { name: 'sample', label: opts.tiles.label || 'sample area' };
      map.setView(opts.tiles.center, opts.tiles.zoom || 19);
    } else {
      tiles = L.tileLayer(ESRI, { maxNativeZoom: 19, maxZoom: 21, attribution: ESRI_ATTR });
      map.setView(opts.center || [44.8352, -69.274], opts.zoom || 19);
    }
    tiles.addTo(map);
    /* swap in Maine's imagery where it covers the spot */
    function useMaine(lat, lon) {
      return maineCoverage(lat, lon).then(function (m) {
        if (!m) return null;
        map.removeLayer(tiles);
        tiles = new MaineLayer('', { service: m.url, maxZoom: 21, maxNativeZoom: 21, attribution: 'Imagery: Maine GeoLibrary, ' + m.year + ' regional orthoimagery' });
        tiles.addTo(map); tiles.bringToBack();
        source = { name: 'maine', label: 'Maine state aerial photos, ' + m.year };
        if (opts.onSource) opts.onSource(source);
        return m;
      });
    }
    // tell the page whether imagery actually arrives (the claude.ai preview blocks outside images)
    var gotTile = false;
    tiles.on('tileload', function () { if (!gotTile) { gotTile = true; if (opts.onTiles) opts.onTiles(true); } });
    tiles.on('tileerror', function () { if (!gotTile && opts.onTiles) opts.onTiles(false); });

    var C = { map: map, points: [], closed: false, gables: {}, geom: null, pitch: 8, onChange: opts.onChange || function () {} };
    var markers = [], shapeLayer = L.layerGroup().addTo(map), edgeLayer = L.layerGroup().addTo(map), roofLayer = L.layerGroup().addTo(map);

    function feet() { return C.points.length >= 3 ? G.toFeet(C.points) : []; }
    function sideLengths() {
      var f = feet(), out = [];
      for (var i = 0; i < f.length; i++) { var j = (i + 1) % f.length; if (!C.closed && j === 0) break; out.push(Math.hypot(f[j][0] - f[i][0], f[j][1] - f[i][1])); }
      return out;
    }
    function area() { var f = feet(); return C.closed && f.length >= 3 ? Math.abs(G.shoelace(f)) : 0; }
    function fmtFt(v) { return Math.round(v) + "'"; }

    function redraw() {
      shapeLayer.clearLayers(); edgeLayer.clearLayers(); roofLayer.clearLayers();
      markers.forEach(function (m) { map.removeLayer(m); }); markers = [];
      C.points.forEach(function (p, i) {
        var m = L.marker(p, { draggable: true, icon: L.divIcon({ className: 'tr-pt', iconSize: [18, 18], html: '<i></i>' }), keyboard: false }).addTo(map);
        m.on('drag', function (e) { C.points[i] = [e.latlng.lat, e.latlng.lng]; drawLines(); });
        m.on('dragend', function () { if (C.closed) C.geom = null; notify(); redraw(); });
        if (i === 0 && !C.closed) m.on('click', function () { if (C.points.length >= 3) close(); });
        markers.push(m);
      });
      drawLines();
    }
    function drawLines() {
      shapeLayer.clearLayers(); edgeLayer.clearLayers();
      if (C.points.length < 2) return;
      if (C.closed) {
        L.polygon(C.points, { color: '#ffffff', weight: 1, fillColor: '#3b4b5c', fillOpacity: 0.18, interactive: false }).addTo(shapeLayer);
        var f = feet();
        C.points.forEach(function (p, i) {
          var q = C.points[(i + 1) % C.points.length], g = !!C.gables[i];
          var line = L.polyline([p, q], { color: g ? '#f4c33c' : '#ffffff', weight: g ? 6 : 4, opacity: 0.95 }).addTo(edgeLayer);
          line.on('click', function (ev) { L.DomEvent.stop(ev); toggleGable(i); });
          var mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
          var len = Math.hypot(f[(i + 1) % f.length][0] - f[i][0], f[(i + 1) % f.length][1] - f[i][1]);
          L.marker(mid, { interactive: false, icon: L.divIcon({ className: 'tr-lab' + (g ? ' g' : ''), html: fmtFt(len) + (g ? ' peak' : ''), iconSize: null }) }).addTo(edgeLayer);
        });
      } else {
        L.polyline(C.points, { color: '#ffffff', weight: 3, dashArray: '6 6', interactive: false }).addTo(shapeLayer);
        var f2 = feet();
        if (f2.length) for (var i = 0; i < C.points.length - 1; i++) {
          var p = C.points[i], q = C.points[i + 1], mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
          var len = Math.hypot(f2[i + 1][0] - f2[i][0], f2[i + 1][1] - f2[i][1]);
          L.marker(mid, { interactive: false, icon: L.divIcon({ className: 'tr-lab', html: fmtFt(len), iconSize: null }) }).addTo(edgeLayer);
        }
      }
    }
    function drawRoof(geom) {
      roofLayer.clearLayers();
      if (!geom) return;
      // skeleton arcs back to lat/lon for drawing: invert toFeet
      var lat0 = C.points[0][0], lon0 = C.points[0][1], ftLat = 364566, ftLon = 364566 * Math.cos(lat0 * Math.PI / 180);
      var toLL = function (xy) { return [lat0 + xy[1] / ftLat, lon0 + xy[0] / ftLon]; };
      var V = geom._vertices;
      geom.arcs.forEach(function (a) {
        if (a.kind === 'seam') return;
        var col = { ridge: '#f4c33c', hip: '#9ad0ff', valley: '#ff8a8a' }[a.kind] || '#fff';
        L.polyline([toLL(V[a.a]), toLL(V[a.b])], { color: col, weight: 3, opacity: 0.95, interactive: false }).addTo(roofLayer);
      });
      // gable ridge extensions: apex to the middle of the peaked side
      geom.faces.forEach(function (f) {
        if (!f.gable) return;
        var P = geom.poly[f.edge], Q = geom.poly[(f.edge + 1) % geom.poly.length], A = V[f.apex];
        L.polyline([toLL(A), toLL([(P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2])], { color: '#f4c33c', weight: 3, opacity: 0.95, interactive: false }).addTo(roofLayer);
      });
    }
    function notify() { C.onChange({ points: C.points.slice(), closed: C.closed, sides: sideLengths(), area: area(), gables: Object.keys(C.gables).map(Number), geom: C.geom, auto: !!C.auto }); }

    map.on('click', function (e) {
      if (C.closed) return;
      if (!C.points.length && !C.manual) {
        C.onChange({ busy: true });
        footprintAt(e.latlng.lat, e.latlng.lng).then(function (ring) {
          if (ring) { setOutline(ring); C.onChange({ loaded: 'tap' }); }
          else { C.points.push([e.latlng.lat, e.latlng.lng]); redraw(); notify(); }
        });
        return;
      }
      C.points.push([e.latlng.lat, e.latlng.lng]);
      redraw(); notify();
    });

    function close() {
      if (C.points.length < 3) return false;
      C.closed = true; C.geom = null;
      // peaked ends by default on every short side that can take one
      autoGables();
      redraw(); notify(); return true;
    }
    function autoGables() {
      var f = G.normalize(feet()); C.gables = {};
      try {
        var sk = SkeletonBuilder.buildFromPolygon([f.concat([f[0]])]);
        if (!sk) return;
        var r = G.build(f, sk, [], C.pitch);
        r.faces.forEach(function (face) { if (face.tri) C.gables[face.edge] = true; });
        C._order = f;
      } catch (e) {}
    }
    function toggleGable(i) {
      if (!C.closed) return;
      var f = G.normalize(feet());
      try {
        var sk = SkeletonBuilder.buildFromPolygon([f.concat([f[0]])]);
        var r = G.build(f, sk, [], C.pitch);
        var face = r.faces.filter(function (x) { return x.edge === i; })[0];
        if (!face || !face.tri) { C.onChange({ note: 'That side cannot be a peaked end as drawn. If only part of it is under a peak, add a corner where the peak ends, or use the shape path.' }); return; }
      } catch (e) {}
      if (C.gables[i]) delete C.gables[i]; else C.gables[i] = true;
      C.geom = null; redraw(); notify();
    }
    function compute(pitch) {
      C.pitch = pitch > 0 ? pitch : 8;
      if (!C.closed) return null;
      var f = G.normalize(feet());
      var sk = SkeletonBuilder.buildFromPolygon([f.concat([f[0]])]);
      if (!sk) return null;
      var r = G.build(f, sk, Object.keys(C.gables).map(Number), C.pitch);
      r._vertices = sk.vertices; r.gableCount = r.faces.filter(function (x) { return x.gable; }).length;
      C.geom = r; drawRoof(r); notify(); return r;
    }
    function undo() { if (C.closed) { C.closed = false; C.gables = {}; C.geom = null; roofLayer.clearLayers(); } else C.points.pop(); redraw(); notify(); }
    function clear(manual) { C.points = []; C.closed = false; C.gables = {}; C.geom = null; C.auto = false; C.manual = !!manual; roofLayer.clearLayers(); redraw(); notify(); }
    function straighten() {
      if (C.points.length < 3) return;
      var f = G.straighten(feet()), lat0 = C.points[0][0], lon0 = C.points[0][1], ftLat = 364566, ftLon = 364566 * Math.cos(lat0 * Math.PI / 180);
      // straighten() returns the ring counter-clockwise; keep that order
      C.points = f.map(function (xy) { return [lat0 + xy[1] / ftLat, lon0 + xy[0] / ftLon]; });
      C.gables = {}; C.geom = null; if (C.closed) autoGables(); redraw(); notify();
    }
    /* Address lookup. First choice: the State of Maine's E911 address points, which sit on the actual rooftop.
       Fallback: OpenStreetMap, which guesses a spot along the road from the house number. */
    var E911 = 'https://services1.arcgis.com/RbMX0mRVOFNTdLzd/arcgis/rest/services/Maine_E911_Addresses_Feature/FeatureServer/0/query';
    var SUFFIX = { road: 'rd', rd: 'rd', street: 'st', st: 'st', avenue: 'ave', ave: 'ave', lane: 'ln', ln: 'ln', drive: 'dr', dr: 'dr', way: 'way', circle: 'cir', cir: 'cir', court: 'ct', ct: 'ct', trail: 'trl', trl: 'trl', highway: 'hwy', hwy: 'hwy', place: 'pl', pl: 'pl', terrace: 'ter', ter: 'ter', boulevard: 'blvd', blvd: 'blvd', route: 'rte', rte: 'rte', hill: 'hl', hl: 'hl', loop: 'loop', path: 'path', run: 'run', point: 'pt', pt: 'pt' };
    function parseAddress(q) {
      var parts = q.replace(/\b(maine|me)\b/gi, '').replace(/\d{5}(-\d{4})?/g, '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
      var first = parts[0] || '', town = parts[1] || '';
      var m = first.match(/^(\d+)[a-z]?\s+(.+)$/i);
      if (!m) { var w = first.split(/\s+/); if (!town && w.length > 3) { town = w.slice(-1)[0]; } return null; }
      var number = parseInt(m[1], 10), words = m[2].trim().split(/\s+/);
      if (!town && words.length >= 3) { town = words.pop(); }                      // "77 Middle Road Bradford"
      var suf = words.length > 1 ? SUFFIX[words[words.length - 1].toLowerCase().replace('.', '')] : null;
      var name = (suf ? words.slice(0, -1) : words).join(' ');
      return { number: number, name: name, suffix: suf, town: town.replace(/\./g, '') };
    }
    function e911(q) {
      var a = parseAddress(q); if (!a || !a.name) return Promise.resolve(null);
      var esc = function (v) { return String(v).replace(/'/g, "''").toUpperCase(); };
      // RDNAME holds "N Tasker Rd" style names, so match the start of it and prefer the typed suffix
      var where = "UPPER(RDNAME) LIKE '" + esc(a.name) + " %'" + (a.town ? " AND UPPER(TOWN)='" + esc(a.town) + "'" : '');
      var url = E911 + '?' + 'where=' + encodeURIComponent(where) + '&outFields=ADDRESS,TOWN,RDNAME,PLACEMENT&returnGeometry=true&outSR=4326&orderByFields=ADDRESS_NUMBER&resultRecordCount=400&f=json';
      return fetch(url).then(function (r) { return r.json(); }).then(function (d) {
        var f = (d && d.features) || []; if (!f.length) return null;
        var pts = f.map(function (x) { return { n: parseInt(x.attributes.ADDRESS, 10), address: x.attributes.ADDRESS, town: x.attributes.TOWN, road: x.attributes.RDNAME, placement: x.attributes.PLACEMENT, lat: x.geometry.y, lon: x.geometry.x }; });
        if (a.suffix) { var same = pts.filter(function (p) { return (p.road || '').toLowerCase().split(' ').pop() === a.suffix; }); if (same.length) pts = same; }
        var exact = pts.filter(function (p) { return p.n === a.number; })[0];
        if (exact) return { exact: true, pt: exact };
        pts.sort(function (p, q2) { return Math.abs(p.n - a.number) - Math.abs(q2.n - a.number); });
        return { exact: false, pt: pts[0], nearest: pts.slice(0, 2).map(function (p) { return p.address; }), asked: a.number + ' ' + (pts[0].road || a.name) };
      }).catch(function () { return null; });
    }
    /* Building outlines, already traced from aerial imagery: FEMA/ORNL USA Structures (public, whole country).
       Live: queried at a point. Sample block: the outlines shipped with the demo. */
    var FOOTPRINTS = 'https://services2.arcgis.com/FiaPA4ga0iQKduv3/arcgis/rest/services/USA_Structures_View/FeatureServer/0/query';
    function inside(pt, ring) {   // point in polygon, [lat,lon]
      var x = pt[1], y = pt[0], ok = false;
      for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        var xi = ring[i][1], yi = ring[i][0], xj = ring[j][1], yj = ring[j][0];
        if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) ok = !ok;
      }
      return ok;
    }
    function centroidDist(pt, ring) { var la = 0, lo = 0; ring.forEach(function (p) { la += p[0]; lo += p[1]; }); la /= ring.length; lo /= ring.length; return Math.hypot((la - pt[0]) * 364566, (lo - pt[1]) * 364566 * Math.cos(pt[0] * Math.PI / 180)); }
    function pickRing(pt, rings, maxFt) {
      var hit = rings.filter(function (r) { return inside(pt, r); })[0];
      if (hit) return hit;
      var best = null, bd = Infinity;
      rings.forEach(function (r) { var d = centroidDist(pt, r); if (d < bd) { bd = d; best = r; } });
      return bd <= (maxFt || 60) ? best : null;
    }
    function footprintAt(lat, lon) {
      var pt = [lat, lon];
      if (opts.tiles && opts.tiles.footprints) return Promise.resolve(pickRing(pt, opts.tiles.footprints, 60));
      var qs = 'geometry=' + encodeURIComponent(JSON.stringify({ x: lon, y: lat, spatialReference: { wkid: 4326 } })) + '&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&distance=25&units=esriSRUnit_Meter&outFields=BUILD_ID&returnGeometry=true&outSR=4326&geometryPrecision=7&f=json';
      return fetch(FOOTPRINTS + '?' + qs).then(function (r) { return r.json(); }).then(function (d) {
        var rings = ((d && d.features) || []).filter(function (f) { return f.geometry && f.geometry.rings && f.geometry.rings[0]; })
          .map(function (f) { var r = f.geometry.rings[0].map(function (xy) { return [xy[1], xy[0]]; }); if (r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1]) r.pop(); return r; });
        return pickRing(pt, rings, 80);
      }).catch(function () { return null; });
    }
    function setOutline(ring) {
      C.points = ring.map(function (p) { return [p[0], p[1]]; }); C.closed = true; C.gables = {}; C.geom = null; C.auto = true;
      autoGables(); redraw(); notify();
    }
    var pin = null;
    function dropPin(lat, lon, text) {
      if (pin) map.removeLayer(pin);
      pin = L.marker([lat, lon], { interactive: false, icon: L.divIcon({ className: 'tr-pin', html: '<i></i><span>' + text + '</span>', iconSize: null }) }).addTo(map);
    }
    function geocode(q) {
      return e911(q).then(function (hit) {
        if (hit) {
          var p = hit.pt; map.setView([p.lat, p.lon], 20);
          dropPin(p.lat, p.lon, hit.exact ? p.address + ' (911 records)' : 'nearest: ' + p.address);
          return useMaine(p.lat, p.lon).then(function (m) {
            return { lat: p.lat, lon: p.lon, label: p.address + ', ' + p.town, imagery: m ? 'Maine ' + m.year : 'Esri', source: 'e911', exact: hit.exact, nearest: hit.nearest, asked: hit.asked,
              onRoof: /Rooftop/i.test(p.placement || '') };
          });
        }
        var url = 'https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=us&q=' + encodeURIComponent(q);
        return fetch(url, { headers: { 'Accept': 'application/json' } }).then(function (r) { return r.json(); }).then(function (d) {
          if (!d || !d.length) throw new Error('Address not found. Try "number street, town", or zoom and drag the map to the house.');
          var lat = +d[0].lat, lon = +d[0].lon; map.setView([lat, lon], 20);
          dropPin(lat, lon, 'about here (road guess)');
          return useMaine(lat, lon).then(function (m) { return { lat: lat, lon: lon, label: d[0].display_name, imagery: m ? 'Maine ' + m.year : 'Esri', source: 'osm', exact: false }; });
        });
      });
    }
    C.source = function () { return source; };
    Object.assign(C, { close: close, undo: undo, clear: clear, straighten: straighten, toggleGable: toggleGable, compute: compute, geocode: geocode, redraw: redraw, feet: feet, footprintAt: footprintAt, setOutline: setOutline, invalidate: function () { map.invalidateSize(); } });
    setTimeout(function () { map.invalidateSize(); }, 50);
    return C;
  }
  root.MMM_TRACE = { mount: mount, ESRI_ATTR: ESRI_ATTR };
})(window);
