/* The step-by-step quote page. Three ways in: trace the roof on the satellite picture, pick a shape and type
   sizes, or send photos for the yard to measure. State -> steps -> order list -> email. */
(function () {
  'use strict';
  var CFG = window.MMM_CONFIG, Y = window.MMM_YARD, E = window.MMM_EMAIL, T = window.MMM_TRACE;
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var money = Y.money, money0 = Y.money0;

  var state = Object.assign({}, Y.DEFAULTS, { mode: '', shape: '', highSide: 'wall', length: '', width: '', wingLength: '', wingWidth: '', pitch: null, pipes: 2, chimneys: 0, skylights: 0, dormersGable: 0, dormersShed: 0, doors: 0, delivery: 'pickup', miles: '',
    address: '', tracePoints: [], traceClosed: false, traceGables: [], traceGeom: null, sample: !!window.MMM_DEMO_TILES, notes: '' });
  try { Object.assign(state, JSON.parse(sessionStorage.getItem('mmm.quote') || '{}')); } catch (e) {}
  var photos = [];                       // data URLs, not persisted
  var stepIdx = 0, order = null, mail = null, tracer = null, skeletonReady = false;
  function save() { try { var s = Object.assign({}, state); delete s.traceGeom; sessionStorage.setItem('mmm.quote', JSON.stringify(s)); } catch (e) {} }

  if (CFG.demo || !CFG.endpoint) { $('#demoBar').hidden = false; $('#demoDate').textContent = CFG.PRICE_DATE; }
  $('#phoneLink').href = CFG.yard.phoneHref; $('#phoneLink').textContent = CFG.yard.phone;
  var netOK = null;   // null = not known yet, true = outside lookups work, false = blocked (claude.ai preview)
  try { fetch('https://nominatim.openstreetmap.org/status.php?format=json', { mode: 'cors' }).then(function (r) { netOK = r.ok; }).catch(function () { netOK = false; }); } catch (e) { netOK = false; }
  var skeletonFailed = false;
  if (window.SkeletonBuilder) SkeletonBuilder.init().then(function () { skeletonReady = true; }).catch(function () { skeletonFailed = true; }); else skeletonFailed = true;

  var FLOWS = { trace: ['how', 'trace', 'pitch', 'details', 'panel', 'delivery'], shape: ['how', 'shape', 'size', 'pitch', 'details', 'panel', 'delivery'], measure: ['how', 'measure'] };
  function flow() { return FLOWS[state.mode] || ['how']; }
  function stepName() { return flow()[stepIdx]; }

  /* ---------- drawings ---------- */
  var ST = 'fill:none;stroke:#1a1d20;stroke-width:1.4;stroke-linejoin:round;stroke-linecap:round';
  var DASH = ST + ';stroke-dasharray:4 3;stroke-width:1.1;stroke:#646769';
  var DIM = 'stroke:#3b4b5c;stroke-width:1;fill:none';
  var TXT = 'font:500 11px Figtree,system-ui,sans-serif;fill:#3b4b5c';
  var SHAPE_SVG = {
    gable: '<svg viewBox="0 0 160 96" aria-hidden="true"><g style="' + ST + '"><path d="M20 70h120M20 70V40L80 12l60 28v30"/><path d="M34 70V52h16v18M94 70V50h24v12H94"/><path d="M58 70V46h14v24"/></g><text x="80" y="90" text-anchor="middle" style="' + TXT + '">seen from the end: a triangle</text></svg>',
    lshape: '<svg viewBox="0 0 160 96" aria-hidden="true"><g style="' + ST + '"><path d="M14 12h132v36H98v26H62V48H14z"/></g><g style="' + DASH + '"><path d="M14 30h132M80 74V30M62 48l18-18M98 48L80 30"/></g><text x="80" y="90" text-anchor="middle" style="' + TXT + '">from above: a peak with a wing off it</text></svg>',
    hip: '<svg viewBox="0 0 160 96" aria-hidden="true"><g style="' + ST + '"><path d="M14 14h132v56H14z"/></g><g style="' + DASH + '"><path d="M14 14l28 28h76l28-28M14 70l28-28M146 70l-28-28"/></g><text x="80" y="90" text-anchor="middle" style="' + TXT + '">from above: slopes on all four sides</text></svg>',
    shed: '<svg viewBox="0 0 160 96" aria-hidden="true"><g style="' + ST + '"><path d="M24 70h112M24 70V46l112-22v46"/><path d="M50 70V54h18v16M100 70V46h22v12h-22"/></g><text x="80" y="90" text-anchor="middle" style="' + TXT + '">one slope, high side to low side</text></svg>',
    gambrel: '<svg viewBox="0 0 160 96" aria-hidden="true"><g style="' + ST + '"><path d="M20 70h120M20 70V44l20-24 40-10 40 10 20 24v26"/><path d="M60 70V50h18v20M92 70V52h22v18"/></g><text x="80" y="90" text-anchor="middle" style="' + TXT + '">barn roof: steep below, shallow above</text></svg>'
  };
  function measureSvg(shape) {
    if (shape === 'lshape') return '<svg viewBox="0 0 320 156" aria-label="Where to measure an L-shaped house"><g style="' + ST + '"><path d="M40 30h220v50H160v50H40z"/></g><g style="' + DASH + '"><path d="M32 22h236v66H168v58H32z"/></g>' +
      '<g style="' + DIM + '"><path d="M40 14v-6M260 14v-6M40 11h220M20 30h-6M20 130h-6M17 30v100M275 80v6M275 130v6M160 142v6M260 142v6M160 145h100"/><path d="M266 80h12M266 130h12M272 80v50"/></g>' +
      '<text x="150" y="9" text-anchor="middle" style="' + TXT + '">A  main length, wall to wall</text><text x="12" y="80" text-anchor="middle" transform="rotate(-90 12 80)" style="' + TXT + '">B  main width</text>' +
      '<text x="210" y="138" text-anchor="middle" style="' + TXT + '">D  wing width</text><text x="292" y="105" text-anchor="middle" transform="rotate(-90 292 105)" style="' + TXT + '">C  wing length</text>' +
      '<text x="100" y="60" text-anchor="middle" style="' + TXT + ';fill:#646769">main house</text><text x="210" y="112" text-anchor="middle" style="' + TXT + ';fill:#646769">wing or garage</text></svg>';
    return '<svg viewBox="0 0 320 130" aria-label="Where to measure the house"><g style="' + ST + '"><path d="M50 30h220v70H50z"/></g><g style="' + DASH + '"><path d="M42 22h236v86H42z"/></g>' +
      '<g style="' + DIM + '"><path d="M50 14v-6M270 14v-6M50 11h220M30 30h-6M30 100h-6M27 30v70"/></g>' +
      '<text x="160" y="9" text-anchor="middle" style="' + TXT + '">A  length, wall to wall (the long side)</text><text x="18" y="65" text-anchor="middle" transform="rotate(-90 18 65)" style="' + TXT + '">B  width</text>' +
      '<text x="160" y="69" text-anchor="middle" style="' + TXT + ';fill:#646769">the house, seen from above</text><text x="278" y="124" text-anchor="end" style="' + TXT + ';fill:#646769">dashed line: the roof edge (overhang)</text></svg>';
  }
  function pitchSvg(p) {
    var rise = p * 4, run = 48, x0 = 20, y0 = 60;
    return '<svg viewBox="0 0 100 78" aria-hidden="true"><g style="' + ST + '"><path d="M' + x0 + ' ' + y0 + 'h' + run + 'v-' + rise + 'z"/></g><g style="' + DIM + '"><path d="M' + x0 + ' ' + (y0 + 5) + 'h' + run + '"/></g><text x="' + (x0 + run / 2) + '" y="' + (y0 + 14) + '" text-anchor="middle" style="' + TXT + '">12</text><text x="' + (x0 + run + 5) + '" y="' + (y0 - rise / 2 + 4) + '" style="' + TXT + '">' + p + '</text></svg>';
  }

  /* ---------- steps ---------- */
  var PITCHES = [{ p: 3, l: 'Low', d: 'Camps and additions' }, { p: 4, l: 'Gentle', d: 'Ranch, walkable' }, { p: 6, l: 'Medium', d: 'Most ranches and garages' }, { p: 8, l: 'Steep-ish', d: 'Colonials' }, { p: 10, l: 'Steep', d: 'Capes, farmhouses' }, { p: 12, l: 'Very steep', d: 'Classic cape, 45 degrees' }];
  function cnt(key, label, small, max) { return '<div class="cnt"><div class="l">' + label + (small ? '<small>' + small + '</small>' : '') + '</div><div class="c"><button type="button" data-cnt="' + key + '" data-d="-1" aria-label="fewer">&minus;</button><output>' + (state[key] || 0) + '</output><button type="button" data-cnt="' + key + '" data-d="1" data-max="' + (max || 20) + '" aria-label="more">+</button></div></div>'; }
  function tog(key, label, small) { return '<div class="tog' + (state[key] ? ' on' : '') + '" data-tog="' + key + '" role="switch" aria-checked="' + (!!state[key]) + '" tabindex="0"><div class="l">' + label + (small ? '<small>' + small + '</small>' : '') + '</div><span class="sw"></span></div>'; }
  function chips(attr, items, cur) { return '<div class="chips">' + items.map(function (m) { return '<button type="button" class="chip' + (String(cur) === String(m[0]) ? ' on' : '') + '" data-' + attr + '="' + esc(m[0]) + '">' + m[1] + '</button>'; }).join('') + '</div>'; }

  var steps = {
    how: function () {
      return '<h1>Rough quote for a metal roof, in about five minutes</h1><p class="lead">Materials only, no labor. Everything is measured from the ground or from the satellite picture; no ladder.</p>' +
        '<h3>How do you want to show us the roof?</h3><div class="opts">' +
        '<button type="button" class="opt' + (state.mode === 'trace' ? ' on' : '') + '" data-mode="trace"><span class="nm">Trace it on the satellite picture</span><span class="ds">Type your address, tap the corners of the roof, pick the steepness. Works for any shape. Instant quote.</span></button>' +
        '<button type="button" class="opt' + (state.mode === 'shape' ? ' on' : '') + '" data-mode="shape"><span class="nm">Pick a shape and type the sizes</span><span class="ds">For a plain house, garage, barn or addition: a peak, a peak with a wing, a hip, one slope, or a gambrel. Instant quote.</span></button>' +
        '<button type="button" class="opt' + (state.mode === 'measure' ? ' on' : '') + '" data-mode="measure"><span class="nm">Send photos and let the yard measure</span><span class="ds">Your address and a few phone photos. We figure the roof and email you a quote, usually the same day.</span></button>' +
        '</div><p class="help">Not sure? Trace it. If a side cannot be drawn the way your roof is built, the page will say so and you can switch.</p>';
    },
    trace: function () {
      var sample = !!window.MMM_DEMO_TILES && state.sample;
      return '<h2>Find your house</h2><p class="lead">Type the address. The roof outline loads by itself from the building records; you just check it against the picture.</p>' +
        '<div class="addr"><input class="in" id="address" data-k="address" type="text" autocomplete="street-address" placeholder="Street address, town" value="' + esc(state.address) + '"><button type="button" class="btn" id="findBtn">Find it</button></div>' +
        (window.MMM_DEMO_TILES ? '<p class="hint" style="margin:0 0 10px">' + (sample ? (netOK === false ? '<b>This preview cannot look up addresses or load live maps.</b> It shows a sample block in Newport, Maine from the State\'s 2022 aerial photos: trace any building on it to see how the quote works. On the website, any Maine address works.' : 'Showing a <b>sample block in Newport, Maine</b> from the State of Maine\'s 2022 aerial photos. Tap any building on it and its outline loads, or type an address and press Find it.') : '<span id="imgSrc">Live imagery. </span><button type="button" class="chip" id="useSample">Use the sample block</button>') + '</p>' : '') +
        (skeletonFailed ? '<div class="warn">The roof tool could not load in this viewer. You can still trace the outline to measure it, but for a quote use "Pick a shape" or "Send photos".</div>' : '') +
        '<div class="map" id="map"></div>' +
        '<div class="toolbar"><button type="button" class="btn" id="trUndo">Undo</button><button type="button" class="btn" id="trStraight">Straighten corners</button><button type="button" class="btn" id="trClose">Finish outline</button><button type="button" class="btn" id="trClear">Start over</button></div>' +
        '<div class="status" id="trStatus"></div>' +
        '<div class="legend"><span><i style="background:#f4c33c"></i>peaked end (gable)</span><span><i style="background:#fff;border:1px solid #999"></i>eave side</span><span><i style="background:#ff8a8a"></i>valley</span><span><i style="background:#9ad0ff"></i>hip</span></div>' +
        '<p class="help"><b>Tips:</b> the red pin comes from Maine\'s 911 address records and should sit on the house; if it does not, drag the map to the right roof. Zoom in as far as it goes. Trace the edge of the roof, not the walls. Porches and attached garages are part of the outline. After you finish, yellow sides are peaked ends; tap a side to change it. "Straighten corners" squares up a wobbly trace.</p><div class="err" id="err"></div>';
    },
    shape: function () {
      return '<h2>Which looks most like the roof?</h2><p class="lead">Pick the closest. The sizes come next.</p><div class="opts">' + ['gable', 'lshape', 'hip', 'shed', 'gambrel'].map(function (k) {
          var nm = { gable: 'Simple peak', lshape: 'Peak with a wing or garage', hip: 'Hip roof', shed: 'One slope', gambrel: 'Gambrel (barn)' }[k];
          var ds = { gable: 'Two slopes meeting at a ridge. Ranches, capes, garages, barns.', lshape: 'An L or T: a main peak with a second peak running into it.', hip: 'No gable ends; the roof slopes down on all four sides.', shed: 'A single slope: a porch, an addition, a lean-to.', gambrel: 'Steep lower slope, shallow upper slope. Barns and some garages.' }[k];
          return '<button type="button" class="opt' + (state.shape === k ? ' on' : '') + '" data-shape="' + k + '">' + SHAPE_SVG[k] + '<span class="nm">' + nm + '</span><span class="ds">' + ds + '</span></button>';
        }).join('') + '</div><p class="help">More than one wing, or additions at different pitches? Go back and trace it on the satellite picture instead, or call <b>' + CFG.yard.phone + '</b>.</p>';
    },
    size: function () {
      var l = state.shape === 'lshape', sh = state.shape === 'shed';
      return '<h2>How big is it?</h2><p class="lead">Measure the outside walls on the ground with a tape or by pacing (one big step is about 3 feet). Do not include the roof overhang; we add that next.</p>' +
        '<div class="fig">' + measureSvg(state.shape) + '</div>' +
        '<div class="row"><div><label class="f" for="length">A &middot; Length, the long side' + (sh ? ' (along the high wall)' : '') + '</label><div class="unit"><input class="in" id="length" data-k="length" type="number" inputmode="decimal" min="4" max="300" step="1" value="' + esc(state.length) + '" placeholder="40"><span>feet</span></div></div>' +
        '<div><label class="f" for="width">B &middot; Width' + (sh ? ' (high wall to low edge)' : ', the short side') + '</label><div class="unit"><input class="in" id="width" data-k="width" type="number" inputmode="decimal" min="4" max="150" step="1" value="' + esc(state.width) + '" placeholder="28"><span>feet</span></div></div></div>' +
        (l ? '<div class="row" style="margin-top:12px"><div><label class="f" for="wingLength">C &middot; Wing length, from the main wall to its end</label><div class="unit"><input class="in" id="wingLength" data-k="wingLength" type="number" inputmode="decimal" min="4" max="100" step="1" value="' + esc(state.wingLength) + '" placeholder="24"><span>feet</span></div></div>' +
          '<div><label class="f" for="wingWidth">D &middot; Wing width</label><div class="unit"><input class="in" id="wingWidth" data-k="wingWidth" type="number" inputmode="decimal" min="4" max="60" step="1" value="' + esc(state.wingWidth) + '" placeholder="24"><span>feet</span></div></div></div>' : '') +
        (sh ? '<h3>What does the high side meet?</h3>' + chips('hs', [['wall', 'The house wall (porch, addition)'], ['roof', 'Another roof'], ['open', 'Nothing, it stands alone']], state.highSide) : '') +
        '<h3>How far does the roof stick out past the walls?</h3>' + chips('oh', [[6, '6 in.'], [12, '12 in. (most houses)'], [18, '18 in.'], [24, '24 in.']], state.overhangIn) +
        '<p class="help">Look up at the eave from below: the distance from the wall out to the edge of the roof. About a foot is typical in Maine.</p>' +
        '<h3>Where did these numbers come from?</h3>' + chips('mb', [['tape', 'Tape or pacing'], ['card', 'Town assessor card'], ['report', 'Plans or aerial report'], ['guess', 'Best guess']], state.measuredBy) +
        '<p class="help">No tape? Your town\'s <b>assessor property card</b> lists the building size and is free online: search for your town plus "Maine assessor property card".</p><div class="err" id="err"></div>';
    },
    pitch: function () {
      return '<h2>How steep is the roof?</h2><p class="lead">Pitch is how many inches the roof rises for every 12 inches it runs. Pick the closest. If you are not sure, say so and we assume 8/12.</p>' +
        '<div class="opts pitch">' + PITCHES.map(function (q) { return '<button type="button" class="opt sm' + (Number(state.pitch) === q.p ? ' on' : '') + '" data-pitch="' + q.p + '">' + pitchSvg(q.p) + '<span class="nm">' + q.p + '/12 &middot; ' + q.l + '</span><span class="ds">' + q.d + '</span></button>'; }).join('') +
        '<button type="button" class="opt sm' + (state.pitch === 0 ? ' on' : '') + '" data-pitch="0"><svg viewBox="0 0 100 78" aria-hidden="true"><text x="50" y="46" text-anchor="middle" style="font:500 26px Bricolage Grotesque,system-ui,sans-serif;fill:#646769">?</text></svg><span class="nm">Not sure</span><span class="ds">We assume 8/12 and widen the range</span></button></div>' +
        '<p class="help"><b>How to tell:</b> stand back and look at the gable end. A 45-degree triangle is 12/12. Half that steep is 6/12. Or hold a phone level app flat against the gable trim and read the angle: 18&deg; is 4/12, 27&deg; is 6/12, 34&deg; is 8/12, 45&deg; is 12/12.</p><div class="err" id="err"></div>';
    },
    details: function () {
      return '<h2>What is on the roof?</h2><p class="lead">Count what you can see from the ground. Zero is fine.</p><div class="stack">' +
        cnt('pipes', 'Plumbing vent pipes', 'The 2 to 4 in. pipes sticking up; most houses have 1 or 2', 10) + cnt('chimneys', 'Chimneys', 'Brick or metal; flashing is made to fit at the yard', 4) +
        cnt('skylights', 'Skylights', '', 6) + cnt('dormersGable', 'Peaked dormers', 'Small peaked windows poking out of the roof', 6) + cnt('dormersShed', 'Shed dormers', 'A dormer with a flat single slope, often the whole back of a cape', 4) +
        cnt('doors', 'Doorways or walkways under the eave', 'A snow bar above each one keeps sliding snow off people', 8) + '</div>' +
        '<h3>Options</h3><div class="stack">' + tog('ridgeVent', 'Vented ridge', 'Lets the attic breathe. Recommended; foam closures otherwise') + tog('underlayment', 'Synthetic underlayment', 'A water-shedding layer under the metal. Recommended for a house') + tog('overShingles', 'Going over the old shingles', 'Adds wood strapping and longer screws. One layer only') + '</div>';
    },
    panel: function () {
      var ps = Y.panelSpec(state);
      return '<h2>Which panel, and what color?</h2><p class="lead">All panels are cut to your exact lengths at the yard in Newport.</p><div class="opts three">' + CFG.panels.map(function (p) {
          return '<button type="button" class="opt sm' + (state.panel === p.id ? ' on' : '') + '" data-panel="' + p.id + '"><span class="nm">' + esc(p.name) + '</span><span class="ds"><b style="color:#1a1d20;font-weight:500">' + money(p.perLF) + ' a foot</b> &middot; ' + esc(p.blurb) + '</span></button>';
        }).join('') + '</div>' +
        (ps.colors && ps.id !== 'ss' ? '<h3>Color</h3><div class="swatches">' + CFG.colors.map(function (c) { return '<button type="button" class="swatch' + (state.color === c ? ' on' : '') + '" data-color="' + esc(c) + '"><i style="background:' + (CFG.swatch[c] || '#888') + '"></i>' + esc(c) + '</button>'; }).join('') + '</div><p class="help">Screen colors are approximate; the yard has real samples.</p>' : '') +
        (ps.system === 'exposed' ? '<h3>Screws</h3>' + chips('screws', [['std', 'Standard, ' + money(CFG.items.screws.price) + ' a bag'], ['zxl', 'ZXL 40-year, ' + money(CFG.items.screwsZXL.price) + ' a bag']], state.screws === 'zxl' ? 'zxl' : 'std') + '<p class="help">Both are color-matched. ZXL screws carry the same 40-year warranty as the paint.</p>' : '');
    },
    delivery: function () {
      return '<h2>Delivery, and where to send the quote</h2><p class="lead">Pick up at the yard in Newport, or we deliver anywhere in Maine.</p>' +
        chips('del', [['pickup', "I'll pick it up"], ['deliver', 'Deliver it']], state.delivery === 'deliver' ? 'deliver' : 'pickup') +
        (state.delivery === 'deliver' ? '<div class="row" style="margin-top:12px"><div><label class="f" for="miles">One-way road miles from Newport</label><div class="unit"><input class="in" id="miles" data-k="miles" type="number" inputmode="numeric" min="1" max="300" value="' + esc(state.miles) + '" placeholder="25"><span>miles</span></div><p class="help" id="delHelp"></p></div></div>' : '') +
        contactFields() + '<p class="help">We use this to send your quote and to call if a measurement looks off. Nothing else.</p><div class="err" id="err"></div>';
    },
    measure: function () {
      return '<h2>Send us the house, we do the measuring</h2><p class="lead">Your address and a few photos from the ground are enough for us to figure the roof from the satellite picture. You get a rough quote by email, usually the same day.</p>' +
        '<label class="f" for="address">Street address of the roof</label><input class="in" id="address" data-k="address" type="text" autocomplete="street-address" placeholder="Street address, town" value="' + esc(state.address) + '">' +
        '<h3>Photos</h3><label class="file"><input type="file" id="photoIn" accept="image/*" multiple capture="environment">Tap to add photos: each side of the house, and anything odd (dormers, chimneys, additions). Up to 6.</label><div class="thumbs" id="thumbs"></div>' +
        '<h3>Anything we should know?</h3><textarea class="in" id="notes" data-k="notes" rows="3" placeholder="Going over shingles, which parts of the roof, color you like, when you want to do it">' + esc(state.notes) + '</textarea>' +
        '<h3>Panel you are thinking of</h3>' + chips('panel', CFG.panels.map(function (p) { return [p.id, p.name]; }), state.panel) +
        contactFields() + '<div class="err" id="err"></div>';
    }
  };
  function contactFields() {
    return '<h3>Your details</h3><div class="row"><div><label class="f" for="name">Name</label><input class="in" id="name" data-k="name" type="text" autocomplete="name" value="' + esc(state.name) + '"></div><div><label class="f" for="email">Email, where the quote goes</label><input class="in" id="email" data-k="email" type="email" autocomplete="email" inputmode="email" value="' + esc(state.email) + '"></div></div>' +
      '<div class="row" style="margin-top:12px"><div><label class="f" for="phone">Phone (optional)</label><input class="in" id="phone" data-k="phone" type="tel" autocomplete="tel" inputmode="tel" value="' + esc(state.phone) + '"></div><div><label class="f" for="town">Town the roof is in</label><input class="in" id="town" data-k="town" type="text" autocomplete="address-level2" value="' + esc(state.town) + '"></div></div>';
  }

  function summaryLine() {
    var name = stepName();
    if (name === 'how' || name === 'trace' || name === 'shape' || name === 'size' || name === 'measure') return '';
    var a = answersNow(); var parts = [E.describe(a)];
    if (name === 'delivery') parts.push(Y.panelSpec(state).name + (Y.panelSpec(state).colors && state.panel !== 'ss' ? ' in ' + state.color : ''));
    return '<p class="sum"><b>So far:</b> ' + esc(parts.join('. ')) + '.</p>';
  }
  function answersNow() { return Object.assign({}, state, { miles: state.delivery === 'deliver' ? state.miles : 0, pitch: state.pitch === null ? 0 : state.pitch }); }

  function render() {
    var card = $('#card'), name = stepName(), total = flow().length;
    $('#prog').hidden = false; $('#progTxt').textContent = 'Step ' + (stepIdx + 1) + ' of ' + total; $('#progBar').style.width = ((stepIdx + 1) / total * 100) + '%';
    var last = stepIdx === total - 1;
    var nextLabel = name === 'how' ? 'Next' : name === 'measure' ? 'Send to the yard' : last ? 'See my quote' : 'Next';
    card.innerHTML = summaryLine() + steps[name]() +
      '<div class="nav">' + (stepIdx > 0 ? '<button type="button" class="btn" data-nav="-1">Back</button>' : '<span></span>') +
      '<button type="button" class="btn p" data-nav="1">' + nextLabel + '</button></div>';
    if (name === 'delivery') updateDelHelp();
    if (name === 'trace') mountTrace();
    if (name === 'measure') drawThumbs();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function updateDelHelp() { var h = $('#delHelp'); if (!h) return; var d = CFG.delivery(state.miles); h.textContent = state.miles ? d.label + (d.cost != null ? ': ' + money(d.cost) : '') : 'Flat $50 up to 30 miles, then by the mile. Not sure? Guess; we confirm before delivery.'; }

  /* ---------- tracing ---------- */
  function mountTrace() {
    var sample = !!window.MMM_DEMO_TILES && state.sample;
    var tileFailed = false;
    tracer = T.mount($('#map'), { tiles: sample ? window.MMM_DEMO_TILES : 'esri', center: window.MMM_DEMO_TILES ? window.MMM_DEMO_TILES.center : undefined, onChange: onTrace,
      onTiles: function (ok) {
        if (ok) { netOK = netOK === null ? true : netOK; return; }
        if (tileFailed || sample || !window.MMM_DEMO_TILES) return;
        tileFailed = true; netOK = false;
        // live imagery is blocked here (the claude.ai preview): back to the sample block, once
        state.sample = true; save(); render();
        $('#err').textContent = 'Live satellite imagery cannot load inside this preview, so the sample block is shown. On the website, any Maine address works.';
      } });
    tracer.points = state.tracePoints.slice(); tracer.closed = !!state.traceClosed && tracer.points.length >= 3;
    state.traceGables.forEach(function (i) { tracer.gables[i] = true; });
    tracer.pitch = state.pitch > 0 ? state.pitch : 8;
    tracer.redraw();
    if (tracer.closed) { try { tracer.compute(tracer.pitch); } catch (e) {} }
    onTrace({ points: tracer.points, closed: tracer.closed, sides: [], area: 0, gables: state.traceGables });
    $('#trUndo').onclick = function () { if (tracer.auto) tracer.clear(false); else tracer.undo(); };
    $('#trClear').onclick = function () { tracer.clear(false); $('#err').textContent = ''; setStatus('<b>Tap your house on the picture</b> and its outline loads. To trace by hand instead, tap each corner of the roof edge and finish on the first corner.'); };
    $('#trStraight').onclick = function () { tracer.straighten(); };
    $('#trClose').onclick = function () { if (!tracer.close()) toast('Tap at least three corners first.'); };
    $('#findBtn').onclick = function () {
      var q = (state.address || '').trim(); if (!q) { toast('Type the address first.'); return; }
      if (netOK === false) { $('#err').textContent = 'Address search is not available in this preview. Trace a building on the sample block here; on the website this finds any Maine address.'; return; }
      if (window.MMM_DEMO_TILES && state.sample) { state.sample = false; save(); render(); }   // live imagery from here on
      $('#findBtn').disabled = true; $('#findBtn').textContent = 'Finding…';
      tracer.geocode(q + (/maine|\bme\b/i.test(q) ? '' : ', Maine')).then(function (r) {
          tracer.clear();
          var h = $('#imgSrc'); if (h) h.textContent = (r.imagery && r.imagery !== 'Esri' ? 'Maine state aerial photos, ' + r.imagery.replace('Maine ', '') + '. ' : 'Worldwide imagery (no state photos here). ');
          var where = r.source === 'e911' && r.exact ? 'Found ' + r.label + ' in the 911 records.'
            : r.source === 'e911' ? 'There is no ' + r.asked + ' in the 911 records for that town; the nearest numbers are ' + r.nearest.join(' and ') + '. Using ' + r.label + '.'
            : 'That address is not in the 911 records, so the spot is a guess along the road.';
          if (r.source !== 'e911' || !r.exact) $('#err').textContent = where + ' If the outlined house is not yours, press Start over and tap the right one.';
          setStatus(where + ' Loading the roof outline…');
          tracer.footprintAt(r.lat, r.lon).then(function (ring) {
            if (ring) { tracer.setOutline(ring); announceAuto(); }
            else setStatus('<b>' + where + ' No building outline is on record at that spot.</b> Tap the house on the picture to try there, or tap each corner of the roof.');
          });
        })
        .catch(function (e) {
          if (/fetch|network/i.test(e.message)) { netOK = false; if (window.MMM_DEMO_TILES) { state.sample = true; save(); render(); } $('#err').textContent = 'Address search is blocked here, so the sample block is shown. On the website, any Maine address works.'; }
          else $('#err').textContent = e.message;
        })
        .then(function () { var b = $('#findBtn'); if (b) { b.disabled = false; b.textContent = 'Find it'; } });
    };
    var us = $('#useSample'); if (us) us.onclick = function () { state.sample = true; state.tracePoints = []; state.traceClosed = false; state.traceGables = []; save(); render(); };
  }
  function setStatus(html) { var st = $('#trStatus'); if (st) st.innerHTML = html; }
  function announceAuto() { toast('Outline loaded from the building records. Check it against the picture.'); }
  function onTrace(s) {
    if (s.note) { toast(s.note); return; }
    if (s.busy) { setStatus('Looking up the building outline…'); return; }
    if (s.loaded) { announceAuto(); return; }
    state.tracePoints = s.points; state.traceClosed = s.closed; state.traceGables = s.gables || []; state.traceGeom = null; save();
    var st = $('#trStatus'); if (!st) return;
    if (!s.points.length) st.innerHTML = '<b>Tap your house on the picture.</b> Its outline loads from the building records. If nothing is on record, tap each corner of the roof instead.';
    else if (!s.closed) st.innerHTML = '<b>' + s.points.length + ' corner' + (s.points.length > 1 ? 's' : '') + '.</b> ' + (s.sides.length ? 'Sides so far: ' + s.sides.map(function (v) { return Math.round(v) + "'"; }).join(', ') + '. ' : '') + (s.points.length >= 3 ? 'Tap the first corner again, or press Finish outline.' : 'Keep going around the house.');
    else st.innerHTML = '<b>' + (s.auto ? 'Outline from the building records: ' : 'Outline done: ') + 'about ' + Math.round(s.area).toLocaleString('en-US') + ' sq ft of footprint, ' + s.points.length + ' sides, ' + (s.gables || []).length + ' peaked end' + ((s.gables || []).length === 1 ? '' : 's') + '.</b> ' + (s.auto ? 'Does it match the roof in the picture? Drag a corner to fix it, tap a side to change a peaked end, or Start over to trace by hand. ' : 'Tap a side to switch it between peaked end and eave. ') + 'Then press Next.';
  }
  function computeTrace() {
    if (!tracer || !state.traceClosed) return false;
    if (skeletonFailed) { toast('The roof tool could not load here. Use "Pick a shape" or "Send photos" instead.'); return false; }
    if (!skeletonReady) { toast('Still loading the roof tool, try again in a second.'); return false; }
    var r = tracer.compute(state.pitch > 0 ? state.pitch : 8);
    if (!r) return false;
    state.traceGeom = { planes: r.planes.map(function (p) { return { name: p.name, shape: p.shape, width: p.width, topWidth: p.topWidth, slope: p.slope }; }), runs: r.runs, footprintSqFt: r.footprintSqFt, typicalSlope: r.typicalSlope, gableCount: r.gableCount, sides: state.tracePoints.length };
    if (r.notes.length) toast(r.notes[0]);
    return true;
  }

  /* ---------- photos ---------- */
  function addPhotos(files) {
    Array.prototype.slice.call(files).slice(0, 6 - photos.length).forEach(function (f) {
      var img = new Image(), url = URL.createObjectURL(f);
      img.onload = function () {
        var max = 1280, sc = Math.min(1, max / Math.max(img.width, img.height));
        var c = document.createElement('canvas'); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        photos.push(c.toDataURL('image/jpeg', 0.8)); URL.revokeObjectURL(url); drawThumbs();
      };
      img.src = url;
    });
  }
  function drawThumbs() { var t = $('#thumbs'); if (t) t.innerHTML = photos.map(function (p, i) { return '<img src="' + p + '" alt="photo ' + (i + 1) + '">'; }).join(''); }

  function validate() {
    var err = $('#err'); if (err) err.textContent = '';
    var name = stepName();
    if (name === 'how' && !state.mode) { toast('Pick one of the three ways.'); return false; }
    if (name === 'trace') { if (!state.traceClosed || state.tracePoints.length < 3) { err.textContent = 'No roof outline yet. Type the address and press Find it, or tap the house on the picture.'; return false; } }
    if (name === 'shape' && !state.shape) { toast('Pick the roof shape that looks closest.'); return false; }
    if (name === 'size') {
      var L = Number(state.length), W = Number(state.width), msg = '';
      if (!(L >= 4 && W >= 4)) msg = 'Enter the length and width in feet.';
      else if (L > 300 || W > 150) msg = 'That is very large. Check the numbers are in feet.';
      else if (state.shape === 'lshape' && !(Number(state.wingLength) >= 4 && Number(state.wingWidth) >= 4)) msg = 'Enter the wing size too, or go back and pick "Simple peak".';
      else if (state.shape === 'lshape' && Number(state.wingWidth) > W) msg = 'The wing is wider than the main house. Swap them: the wider part is the main roof.';
      if (msg) { err.textContent = msg; return false; }
    }
    if (name === 'pitch') { if (state.pitch === null) { err.textContent = 'Pick a steepness, or "Not sure".'; return false; } if (state.mode === 'trace' && !computeTrace()) { err.textContent = 'The roof could not be figured from the outline. Go back and check the corners.'; return false; } }
    if (name === 'delivery' && state.delivery === 'deliver' && !(Number(state.miles) > 0)) { err.textContent = 'How many miles from Newport? A guess is fine.'; return false; }
    if (name === 'measure') {
      if (!(state.address || '').trim()) { err.textContent = 'We need the street address to find the roof.'; return false; }
      if (!validEmail(state.email)) { err.textContent = 'Enter the email address the quote should go to.'; return false; }
    }
    return true;
  }

  /* ---------- results ---------- */
  function ref() { var d = new Date(); return 'MMM-' + d.getFullYear().toString().slice(2) + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2) + '-' + Math.random().toString(36).slice(2, 6).toUpperCase(); }
  function results() {
    order = Y.orderList(answersNow()); order.ref = ref(); mail = E.build(order);
    $('#prog').hidden = true;
    var ps = order.panelSpec;
    var rows = order.lines.map(function (l) { return '<tr><td class="q">' + l.qty + '</td><td>' + esc(l.name) + (l.note ? '<span class="n">' + esc(l.note) + '</span>' : '') + '</td><td class="a">' + (l.quoted ? '<span class="quoted">quoted at the yard</span>' : money(l.total)) + '</td></tr>'; }).join('');
    var R = order.runs;
    $('#card').innerHTML =
      '<div class="hero"><span class="k">Rough total for materials' + (order.delivery.cost ? ', tax and delivery' : ' and tax') + '</span><span class="v">' + money0(order.low) + ' <span>to</span> ' + money0(order.high) + '</span><span class="m">Middle figure ' + money(order.total) + '. No labor in this number. We check your measurements before anything is cut.</span></div>' +
      (order.warnings.length ? '<div class="warn">' + esc(order.warnings.map(function (w) { return w.msg; }).join(' ')) + '</div>' : '') +
      '<p style="margin:0 0 4px"><b style="font-weight:500">Your roof:</b> ' + esc(E.describe(order.answers)) + '.</p><p class="note" style="margin:0">About ' + Math.round(order.area).toLocaleString('en-US') + ' sq ft of roof: ' + Math.round(R.ridge + R.hip) + ' ft of ridge and hip, ' + Math.round(R.eave) + ' ft of eave, ' + Math.round(R.rake) + ' ft of gable edge' + (R.valley > 0 ? ', ' + Math.round(R.valley) + ' ft of valley' : '') + '. ' + esc(ps.name) + (ps.colors && ps.id !== 'ss' ? ' in ' + esc(order.answers.color) : '') + '. Prices from the yard\'s list dated ' + CFG.PRICE_DATE + '.</p>' +
      '<h3>What that buys</h3><table class="lines">' + rows +
      '<tr class="t"><td></td><td>Materials</td><td class="a">' + money(order.materials) + '</td></tr><tr class="t"><td></td><td>Maine sales tax ' + CFG.taxPct + '%</td><td class="a">' + money(order.tax) + '</td></tr>' +
      '<tr class="t"><td></td><td>' + esc(order.delivery.label) + '</td><td class="a">' + (order.delivery.cost == null ? 'call' : money(order.delivery.cost)) + '</td></tr><tr class="tt"><td></td><td>Total</td><td class="a">' + money(order.total) + '</td></tr></table>' +
      '<h3>Not included</h3><ul class="plain">' + order.notIncluded.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>' +
      (order.reasons.length ? '<h3>Why a range</h3><ul class="plain">' + order.reasons.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>' : '') +
      '<div class="acts"><button type="button" class="btn p big" id="sendBtn">Email me this quote</button><button type="button" class="btn" id="copyBtn">Copy as text</button><button type="button" class="btn" data-goto="' + (flow().length - 1) + '">Change something</button><button type="button" class="btn" id="restart">Start over</button></div>' +
      '<div class="err" id="err"></div><div id="previewHost"></div>';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function validEmail(s) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(s || '').trim()); }
  function send() {
    var err = $('#err'); err.textContent = '';
    if (!validEmail(state.email)) { err.innerHTML = 'Enter the email address the quote should go to. <button type="button" class="btn" data-goto="' + (flow().length - 1) + '" style="margin-left:8px;padding:6px 10px">Add my email</button>'; return; }
    var btn = $('#sendBtn'); btn.disabled = true; btn.textContent = 'Sending…';
    var payload = { kind: 'quote', to: state.email.trim(), name: state.name, phone: state.phone, town: state.town, subject: mail.subject, text: mail.text, html: mail.html, yardSubject: mail.yardSubject, yardText: mail.yardText, ref: order.ref, answers: order.answers, website: '' };
    if (!CFG.endpoint) { showPreview('demo'); btn.disabled = false; btn.textContent = 'Email me this quote'; return; }
    fetch(CFG.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status)); })
      .then(function () { showPreview('sent'); btn.textContent = 'Sent'; })
      .catch(function () { btn.disabled = false; btn.textContent = 'Email me this quote'; showPreview('failed'); });
  }
  function showPreview(mode) {
    var host = $('#previewHost');
    var head = mode === 'sent' ? '<b>Sent to ' + esc(state.email) + '.</b> A copy went to the yard. Here is what it looks like:' :
      mode === 'failed' ? '<b>The email could not be sent just now.</b> Call ' + esc(CFG.yard.phone) + ' or use the link below to send it from your own email:' :
      '<b>Demo: this is the email ' + (state.email ? esc(state.email) : 'the customer') + ' would receive.</b> The yard gets a copy with the measurements and a callback number.';
    var mailto = 'mailto:' + encodeURIComponent(state.email || '') + '?cc=' + encodeURIComponent(CFG.yard.email) + '&subject=' + encodeURIComponent(mail.subject) + '&body=' + encodeURIComponent(mail.text);
    var body = ''; try { body = new DOMParser().parseFromString(mail.html, 'text/html').body.innerHTML; } catch (e) { body = '<pre>' + esc(mail.text) + '</pre>'; }
    host.innerHTML = '<div class="preview"><div class="ph"><span>' + head + '</span>' + (mode !== 'sent' ? '<span><a class="btn" style="padding:5px 10px;font-size:13px" href="' + mailto + '">Open in my email app</a></span>' : '') + '</div><div class="pb">' + body + '</div></div>' +
      '<details style="margin-top:12px;font-size:13px;color:#646769"><summary>What the yard receives</summary><pre style="white-space:pre-wrap;font:12px/1.5 ui-monospace,Menlo,monospace;background:#fafbfc;border:1px solid #e3e5e8;padding:10px;border-radius:6px">' + esc(mail.yardText) + '</pre></details>';
    host.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ---------- "measure it for me" ---------- */
  function sendMeasure() {
    var ps = Y.panelSpec(state), lines = [];
    lines.push('Roof measurement request from the website');
    lines.push('Customer: ' + (state.name || '(no name)') + '  ' + state.email + '  ' + (state.phone || ''));
    lines.push('Address: ' + state.address + (state.town ? ', ' + state.town : ''));
    lines.push('Panel they are thinking of: ' + ps.name);
    lines.push('Notes: ' + (state.notes || '(none)'));
    lines.push('Photos attached: ' + photos.length);
    lines.push('Satellite: https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(state.address + ', Maine'));
    var yardText = lines.join('\n'), subject = 'Measure request: ' + (state.name || 'no name') + ', ' + (state.town || state.address);
    var payload = { kind: 'measure', to: state.email.trim(), name: state.name, phone: state.phone, town: state.town, address: state.address, yardSubject: subject, yardText: yardText, photos: photos, website: '' };
    var btn = $('[data-nav="1"]'); btn.disabled = true; btn.textContent = 'Sending…';
    var done = function (mode) {
      $('#prog').hidden = true;
      $('#card').innerHTML = '<h2>' + (mode === 'sent' ? 'Got it. We will email you a rough quote, usually the same day.' : mode === 'demo' ? 'Demo: this is what the yard would receive' : 'The request could not be sent just now') + '</h2>' +
        (mode === 'failed' ? '<p class="lead">Call ' + esc(CFG.yard.phone) + ' or email the photos to ' + esc(CFG.yard.email) + '.</p>' : '<p class="lead">' + (mode === 'sent' ? 'A confirmation went to ' + esc(state.email) + '.' : 'The customer gets a short confirmation email; the yard gets this, with the photos attached:') + '</p>') +
        '<pre style="white-space:pre-wrap;font:12.5px/1.5 ui-monospace,Menlo,monospace;background:#fafbfc;border:1px solid #e3e5e8;padding:10px;border-radius:6px">' + esc(yardText) + '</pre><div class="thumbs">' + photos.map(function (p) { return '<img src="' + p + '" alt="">'; }).join('') + '</div>' +
        '<div class="acts"><button type="button" class="btn" id="restart">Start over</button></div>';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    if (!CFG.endpoint) { done('demo'); return; }
    fetch(CFG.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status)); })
      .then(function () { done('sent'); }).catch(function () { done('failed'); });
  }

  function copyText() {
    var ok = function () { toast('Copied.'); }, fail = function () { toast('Could not copy; select the text instead.'); };
    try { navigator.clipboard.writeText(mail.text).then(ok, fail); } catch (e) { fail(); }
  }
  var toastT; function toast(m) { var t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('on'); }, 2600); }

  /* ---------- events ---------- */
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-mode],[data-shape],[data-hs],[data-oh],[data-mb],[data-pitch],[data-cnt],[data-tog],[data-panel],[data-color],[data-screws],[data-del],[data-nav],[data-goto],#sendBtn,#copyBtn,#restart');
    if (!t) return;
    var d = t.dataset, on = function (sel) { $$(sel).forEach(function (b) { b.classList.toggle('on', b === t); }); };
    if (d.mode) { state.mode = d.mode; on('[data-mode]'); }
    else if (d.shape) { state.shape = d.shape; on('[data-shape]'); }
    else if (d.hs) { state.highSide = d.hs; on('[data-hs]'); }
    else if (d.oh) { state.overhangIn = Number(d.oh); on('[data-oh]'); }
    else if (d.mb) { state.measuredBy = d.mb; on('[data-mb]'); }
    else if (d.pitch !== undefined) { state.pitch = Number(d.pitch); state.traceGeom = null; on('[data-pitch]'); }
    else if (d.cnt) { var v = Math.max(0, Math.min(Number(d.max) || 20, (Number(state[d.cnt]) || 0) + Number(d.d))); state[d.cnt] = v; $('output', t.parentNode).textContent = v; }
    else if (d.tog) { state[d.tog] = !state[d.tog]; t.classList.toggle('on', state[d.tog]); t.setAttribute('aria-checked', String(state[d.tog])); }
    else if (d.panel) { state.panel = d.panel; if (stepName() === 'panel') render(); else on('[data-panel]'); }
    else if (d.color) { state.color = d.color; on('[data-color]'); }
    else if (d.screws) { state.screws = d.screws; on('[data-screws]'); }
    else if (d.del) { state.delivery = d.del; render(); }
    else if (d.nav) {
      var dir = Number(d.nav);
      if (dir > 0 && !validate()) return;
      if (dir > 0 && stepName() === 'measure') { save(); sendMeasure(); return; }
      stepIdx += dir;
      if (stepIdx >= flow().length) { stepIdx = flow().length - 1; results(); } else render();
    }
    else if (d.goto !== undefined) { stepIdx = Number(d.goto); render(); }
    else if (t.id === 'sendBtn') send();
    else if (t.id === 'copyBtn') copyText();
    else if (t.id === 'restart') { try { sessionStorage.removeItem('mmm.quote'); } catch (e) {} location.reload(); }
    save();
  });
  document.addEventListener('keydown', function (ev) { var t = ev.target; if (t.dataset && t.dataset.tog && (ev.key === ' ' || ev.key === 'Enter')) { ev.preventDefault(); t.click(); } });
  document.addEventListener('input', function (ev) { var t = ev.target; if (!t.dataset || !t.dataset.k) return; state[t.dataset.k] = t.value; if (t.dataset.k === 'miles') updateDelHelp(); save(); });
  document.addEventListener('change', function (ev) { if (ev.target.id === 'photoIn') addPhotos(ev.target.files); });
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && ev.target.id === 'address' && $('#findBtn')) { ev.preventDefault(); $('#findBtn').click(); } });

  render();
})();
