/* Builds the quote email (customer copy and yard copy) from an order list. Pure, no page code. */
(function (root) {
  'use strict';
  var CFG = root.MMM_CONFIG, Y = root.MMM_YARD;
  if (typeof require === 'function') { CFG = CFG || require('./config.js').MMM_CONFIG; Y = Y || require('./yard.js').MMM_YARD; }
  var money = Y.money, money0 = Y.money0;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function n(v) { return Number(v) || 0; }

  var SHAPES = { gable: 'simple peaked roof', lshape: 'peaked roof with a wing', hip: 'hip roof', shed: 'single-slope roof', gambrel: 'gambrel (barn-style) roof' };
  function describe(a) {
    if (a.mode === 'trace' && a.traceGeom) {
      var tgx = [];
      if (n(a.dormersGable) + n(a.dormersShed) > 0) tgx.push((n(a.dormersGable) + n(a.dormersShed)) + ' dormer' + (n(a.dormersGable) + n(a.dormersShed) > 1 ? 's' : ''));
      if (n(a.chimneys) > 0) tgx.push(n(a.chimneys) + ' chimney' + (n(a.chimneys) > 1 ? 's' : ''));
      if (n(a.pipes) > 0) tgx.push(n(a.pipes) + ' vent pipe' + (n(a.pipes) > 1 ? 's' : ''));
      if (a.overShingles) tgx.push('going over the old shingles');
      return 'roof outline traced on the satellite picture' + (a.address ? ' at ' + a.address : '') + ', ' + Math.round(a.traceGeom.footprintSqFt) + ' sq ft footprint with ' + (a.traceGeom.gableCount || 0) + ' peaked end' + ((a.traceGeom.gableCount || 0) === 1 ? '' : 's') + ', ' + (n(a.pitch) > 0 ? n(a.pitch) + '/12 pitch' : 'pitch not known (8/12 assumed)') + (tgx.length ? ', ' + tgx.join(', ') : '');
    }
    var s = SHAPES[a.shape] || a.shape;
    var size = n(a.length) + ' x ' + n(a.width) + ' ft';
    if (a.shape === 'lshape' && n(a.wingLength) > 0) size += ' with a ' + n(a.wingLength) + ' x ' + n(a.wingWidth) + ' ft wing';
    var pitch = n(a.pitch) > 0 ? n(a.pitch) + '/12 pitch' : 'pitch not known (8/12 assumed)';
    var extras = [];
    if (n(a.dormersGable) + n(a.dormersShed) > 0) extras.push((n(a.dormersGable) + n(a.dormersShed)) + ' dormer' + (n(a.dormersGable) + n(a.dormersShed) > 1 ? 's' : ''));
    if (n(a.chimneys) > 0) extras.push(n(a.chimneys) + ' chimney' + (n(a.chimneys) > 1 ? 's' : ''));
    if (n(a.pipes) > 0) extras.push(n(a.pipes) + ' vent pipe' + (n(a.pipes) > 1 ? 's' : ''));
    if (n(a.skylights) > 0) extras.push(n(a.skylights) + ' skylight' + (n(a.skylights) > 1 ? 's' : ''));
    if (a.overShingles) extras.push('going over the old shingles');
    return s + ', ' + size + ', ' + n(a.overhangIn) + ' in. overhang, ' + pitch + (extras.length ? ', ' + extras.join(', ') : '');
  }

  function build(order) {
    var a = order.answers, ps = order.panelSpec, yard = CFG.yard;
    var first = (a.name || '').trim().split(/\s+/)[0] || 'there';
    var subject = 'Your rough metal roof quote: about ' + money0(order.low) + ' to ' + money0(order.high) + ' in materials';
    var panelTxt = ps.name + (ps.colors && ps.id !== 'ss' ? ' in ' + a.color : '');

    // ---- plain text
    var t = [];
    t.push('Hi ' + first + ',');
    t.push('');
    t.push('Here is the rough materials quote you asked for from ' + yard.name + '. It is a starting point, not a bid: we will check your measurements before anything is cut.');
    t.push('');
    t.push('ROUGH TOTAL: ' + money0(order.low) + ' to ' + money0(order.high) + ' (materials, tax' + (order.delivery.cost ? ' and delivery' : '') + ')');
    t.push('Middle figure: ' + money(order.total));
    t.push('');
    t.push('YOUR ROOF: ' + describe(a));
    t.push('About ' + Math.round(order.area) + ' sq ft of roof (' + (order.area / 100).toFixed(1) + ' squares). ' + panelTxt + '.');
    t.push('');
    t.push('WHAT THAT BUYS');
    order.lines.forEach(function (l) {
      t.push('  ' + String(l.qty).padStart(4) + ' ' + l.unit.padEnd(7) + ' ' + l.name + (l.quoted ? '  (quoted at the yard)' : '  ' + money(l.total)) + (l.note ? '  [' + l.note + ']' : ''));
    });
    t.push('');
    t.push('  Materials ' + money(order.materials));
    t.push('  Maine sales tax ' + CFG.taxPct + '% ' + money(order.tax));
    t.push('  Delivery: ' + order.delivery.label + (order.delivery.cost ? ' ' + money(order.delivery.cost) : ''));
    t.push('  Total ' + money(order.total));
    t.push('');
    t.push('NOT INCLUDED: ' + order.notIncluded.join('; ') + '.');
    if (order.reasons.length) { t.push(''); t.push('WHY A RANGE'); order.reasons.forEach(function (r) { t.push('  - ' + r); }); }
    t.push('');
    t.push('NEXT STEP');
    t.push('Call ' + yard.phone + ' or reply to this email with your address. We will confirm the measurements (a quick visit or an aerial measurement), lock in panel lengths, and give you a firm number. Panels are cut to the inch and usually ready in 1 to 2 days.');
    t.push('');
    t.push(yard.name);
    t.push(yard.address);
    t.push(yard.phone + '  |  ' + yard.email + '  |  ' + yard.site);
    t.push('');
    t.push('Prices from our price list dated ' + CFG.PRICE_DATE + '. Quote reference ' + order.ref + '.');
    var text = t.join('\n');

    // ---- html (table-based, inline styles, for email clients)
    var S = { body: 'margin:0;padding:0;background:#f3f4f6;', wrap: 'max-width:600px;margin:0 auto;background:#ffffff;', pad: 'padding:24px 28px;', h: 'font-family:Helvetica,Arial,sans-serif;color:#1a1d20;',
      small: 'font-family:Helvetica,Arial,sans-serif;font-size:13px;line-height:1.5;color:#646769;', p: 'font-family:Helvetica,Arial,sans-serif;font-size:15px;line-height:1.55;color:#1a1d20;margin:0 0 14px;',
      td: 'font-family:Helvetica,Arial,sans-serif;font-size:13px;line-height:1.4;color:#1a1d20;padding:7px 0;border-bottom:1px solid #e5e7eb;vertical-align:top;',
      lab: 'font-family:Helvetica,Arial,sans-serif;font-size:11px;letter-spacing:.04em;text-transform:uppercase;color:#646769;' };
    var rows = order.lines.map(function (l) {
      return '<tr><td style="' + S.td + 'width:36px;text-align:right;padding-right:10px;">' + l.qty + '</td>' +
        '<td style="' + S.td + '">' + esc(l.name) + (l.note ? '<br><span style="color:#646769;font-size:12px;">' + esc(l.note) + '</span>' : '') + '</td>' +
        '<td style="' + S.td + 'text-align:right;white-space:nowrap;">' + (l.quoted ? '<span style="color:#646769;">quoted</span>' : money(l.total)) + '</td></tr>';
    }).join('');
    var html = '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>' + esc(subject) + '</title></head>' +
      '<body style="' + S.body + '"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="' + S.body + '"><tr><td style="padding:24px 12px;">' +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="' + S.wrap + 'border:1px solid #e5e7eb;">' +
      '<tr><td style="' + S.pad + 'border-bottom:1px solid #e5e7eb;"><div style="' + S.h + 'font-size:17px;font-weight:600;">' + esc(yard.name) + '</div><div style="' + S.small + '">' + esc(yard.address) + ' &middot; ' + esc(yard.phone) + '</div></td></tr>' +
      '<tr><td style="' + S.pad + '"><p style="' + S.p + '">Hi ' + esc(first) + ',</p>' +
      '<p style="' + S.p + '">Here is the rough materials quote you asked for. It is a starting point, not a bid: we check your measurements before anything is cut.</p>' +
      '<div style="' + S.lab + 'margin-top:20px;">Rough total, materials' + (order.delivery.cost ? ', tax and delivery' : ' and tax') + '</div>' +
      '<div style="' + S.h + 'font-size:34px;font-weight:600;letter-spacing:-.02em;margin:4px 0 2px;">' + money0(order.low) + ' <span style="font-weight:400;color:#646769;">to</span> ' + money0(order.high) + '</div>' +
      '<div style="' + S.small + 'margin-bottom:20px;">Middle figure ' + money(order.total) + '. No labor in this number.</div>' +
      '<div style="' + S.lab + '">Your roof</div><p style="' + S.p + 'margin-top:4px;">' + esc(describe(a)) + '.<br>About ' + Math.round(order.area).toLocaleString('en-US') + ' sq ft of roof. ' + esc(panelTxt) + '.</p>' +
      '<div style="' + S.lab + 'margin-top:20px;">What that buys</div>' +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:6px;">' + rows +
      '<tr><td></td><td style="' + S.td + 'border:0;padding-top:12px;">Materials</td><td style="' + S.td + 'border:0;padding-top:12px;text-align:right;">' + money(order.materials) + '</td></tr>' +
      '<tr><td></td><td style="' + S.td + 'border:0;">Maine sales tax ' + CFG.taxPct + '%</td><td style="' + S.td + 'border:0;text-align:right;">' + money(order.tax) + '</td></tr>' +
      '<tr><td></td><td style="' + S.td + 'border:0;">' + esc(order.delivery.label) + '</td><td style="' + S.td + 'border:0;text-align:right;">' + (order.delivery.cost == null ? 'call' : money(order.delivery.cost)) + '</td></tr>' +
      '<tr><td></td><td style="' + S.td + 'border:0;border-top:1px solid #1a1d20;font-weight:600;">Total</td><td style="' + S.td + 'border:0;border-top:1px solid #1a1d20;text-align:right;font-weight:600;">' + money(order.total) + '</td></tr></table>' +
      '<div style="' + S.lab + 'margin-top:22px;">Not included</div><p style="' + S.p + 'margin-top:4px;font-size:13px;color:#646769;">' + esc(order.notIncluded.join('. ')) + '.</p>' +
      (order.reasons.length ? '<div style="' + S.lab + '">Why a range</div><ul style="' + S.p + 'font-size:13px;color:#646769;padding-left:18px;margin-top:4px;">' + order.reasons.map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('') + '</ul>' : '') +
      '<div style="' + S.lab + 'margin-top:8px;">Next step</div><p style="' + S.p + 'margin-top:4px;">Call <a href="' + yard.phoneHref + '" style="color:#1a1d20;">' + esc(yard.phone) + '</a> or reply to this email with your address. We confirm the measurements, lock in panel lengths, and give you a firm number. Panels are cut to the inch and usually ready in 1 to 2 days.</p>' +
      '</td></tr>' +
      '<tr><td style="' + S.pad + 'border-top:1px solid #e5e7eb;' + S.small + '">' + esc(yard.name) + ' &middot; ' + esc(yard.address) + '<br>' + esc(yard.phone) + ' &middot; ' + esc(yard.email) + ' &middot; ' + esc(yard.site.replace(/^https?:\/\//, '')) + '<br>Prices from our price list dated ' + CFG.PRICE_DATE + '. Quote reference ' + esc(order.ref) + '.</td></tr>' +
      '</table></td></tr></table></body></html>';

    // ---- yard copy: everything the customer typed, so the yard can call them back
    var y = [];
    y.push('New rough quote from the website: ' + money0(order.low) + ' to ' + money0(order.high));
    y.push('');
    y.push('Customer: ' + (a.name || '(no name)') + '  ' + (a.email || '') + '  ' + (a.phone || ''));
    y.push('Job town: ' + (a.town || '(not given)') + '   Delivery: ' + order.delivery.label);
    y.push('Roof: ' + describe(a));
    y.push('Measured by: ' + ({ tape: 'tape on the ground', card: 'town assessor card', report: 'aerial report / plans', guess: 'estimated' }[a.measuredBy] || a.measuredBy));
    y.push('Panel: ' + panelTxt + '   Screws: ' + (a.screws === 'zxl' ? 'ZXL 40-year' : 'standard') + '   Ridge vent: ' + (a.ridgeVent ? 'yes' : 'no') + '   Underlayment: ' + (a.underlayment ? 'yes' : 'no'));
    y.push('Roof area ' + Math.round(order.area) + ' sq ft; ridge ' + Math.round(order.runs.ridge) + ', eave ' + Math.round(order.runs.eave) + ', rake ' + Math.round(order.runs.rake) + ', valley ' + Math.round(order.runs.valley) + ', hip ' + Math.round(order.runs.hip) + ' ft');
    y.push('');
    order.lines.forEach(function (l) { y.push('  ' + String(l.qty).padStart(4) + ' ' + l.unit.padEnd(7) + ' ' + l.name + (l.quoted ? '  (quoted)' : '  ' + money(l.total))); });
    y.push('  Materials ' + money(order.materials) + '  tax ' + money(order.tax) + '  delivery ' + (order.delivery.cost == null ? 'call' : money(order.delivery.cost)) + '  total ' + money(order.total));
    if (order.warnings.length) { y.push(''); y.push('CHECK: ' + order.warnings.map(function (w) { return w.msg; }).join(' ')); }
    y.push(''); y.push('Reference ' + order.ref + '. Raw answers: ' + JSON.stringify(a));

    return { subject: subject, text: text, html: html, yardSubject: 'Website quote: ' + (a.name || 'no name') + ', ' + (a.town || '?') + ', ' + money0(order.total), yardText: y.join('\n') };
  }

  root.MMM_EMAIL = { build: build, describe: describe };
})(typeof module !== 'undefined' ? module.exports : window);
