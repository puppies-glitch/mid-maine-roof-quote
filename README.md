# Mid Maine Metal: roof quote page

A customer shows us their roof one of three ways and gets a rough **materials-only** quote for a metal roof, on
screen and by email. No labor. Built for Mid Maine Metal Roofing Supply, Newport, Maine.

1. **Find it on the satellite picture.** Address lookup against Maine's E911 rooftop points, the State's own aerial
   photos, and the roof outline loaded automatically from the national building records (FEMA/ORNL USA Structures),
   with the corners left draggable for a check against the picture, or a by-hand trace if nothing is on record.
   Peaked ends are marked per side, the pitch is picked, and the roof planes are generated from the outline
   (straight skeleton), so any footprint works. Instant quote.
2. **Pick a shape and type sizes.** Peak, peak with a wing, hip, one slope, gambrel. Instant quote.
3. **Send photos and the address.** The yard measures from the satellite picture and emails the quote.

## Files

| File | What it is |
|---|---|
| `index.html`, `app.js` | The step-by-step page: how to show the roof, then trace / shape and size / photos, pitch, what is on the roof, panel and color, delivery and contact, quote. |
| `trace.js`, `roofgeom.js` | Satellite tracing (Leaflet map, corner tapping, straighten, peaked ends) and the roof-from-outline geometry. |
| `vendor/` | Leaflet 1.9.4 (BSD) and straight-skeleton 3.0.0 (MIT, CGAL in WebAssembly). |
| `demo-tiles.js` | Sample satellite tiles of a Newport block so the shareable demo can show tracing without loading outside images. |
| `config.js` | The yard's prices, items, quantity rules, delivery tiers, contact details, and the email endpoint. **This is the file to edit when prices change.** |
| `calc.js` | Roof geometry and panel cut list (pure math, tested by `test.js`). |
| `yard.js` | Turns the answers into the order the yard sells: panels by length, trim in 10 ft pieces, screws by the yard's rule, and so on. |
| `email.js` | Builds the customer email (HTML and text) and the yard's copy. |
| `checks.html` | "How this calculator was checked", linked from the page footer. Regenerate with `node validate.js -v \| python3 -I check/make-checks-page.py`. |
| `mailer/` | The WordPress plugin that actually sends the email, and how to install it. |
| `jobs/`, `validate.js` | The house checks. `house-NN.json` were recomputed from scratch by `check/independent.py`; add real past orders from `REAL-JOB-TEMPLATE.json`. |
| `test.js` | The geometry engine's own hand-worked tests (`node test.js ./calc.js`). |
| `check/trace-check.js` | Hand-worked tests of the roof-from-outline geometry (`node check/trace-check.js`). |

## Running it

Open `index.html` in a browser, or serve the folder (`python3 -m http.server`). Everything runs in the browser.

## Demo mode and real sending

`config.js` has `endpoint: ''` and `demo: true`. In that state the "Email me this quote" button shows the email on
screen instead of sending it, with an "Open in my email app" fallback. To send for real, install `mailer/mmm-quote-mailer.php`
on the WordPress site and set the endpoint (see `mailer/README.md`).

## Checking it

    node test.js ./calc.js      # geometry engine, hand-worked
    node validate.js            # every house in jobs/ against the quote page's numbers
    node validate.js -v         # same, every value
    node check/trace-check.js   # roof from a traced outline against hand numbers

Adding a real job: copy `jobs/REAL-JOB-TEMPLATE.json`, type in what the customer would answer and what the invoice
shows, run `node validate.js`. The tolerance for real jobs is 10%.

## Imagery and address lookup on the live site

Where the State of Maine's own aerial photos cover the address (Maine GeoLibrary regional orthoimagery, 2018 to 2022,
free and public, 6-inch to 1.5-foot pixels), the page uses them: after an address lookup it asks each year's image
service whether it has a picture at that point and takes the newest. Elsewhere it falls back to Esri World Imagery
tiles with attribution. Address lookup uses Maine's E911 address points first (a point on the actual rooftop for most addresses; a house number that does not exist is reported with the nearest numbers instead of guessed), then OpenStreetMap's Nominatim as a fallback. All free at low volume. For the live site register a free ArcGIS Location Platform key (2 million tiles a month free) and put the
key in `trace.js`, or switch the tile URL to Google with a billing account. Nominatim asks for under one lookup a second
and a real contact in the user agent; the WordPress mailer can proxy the US Census geocoder instead if volume grows.
Imagery can be a year or two old: a new addition may be missing, which is one more reason the yard confirms.

## Known simplifications

- Shape path: gable, gable with one wing, hip, shed (high side against a wall, another roof, or open), gambrel with fixed 24/12 lower and 6/12 upper slopes breaking at mid-span. Dormers are added by count with typical sizes (6x8 gable, 10x8 shed).
- Trace path: one pitch for the whole roof; a peaked end is only possible on a side whose roof face is a triangle (a wing flush with the main end wall is refused with a message); dormers by count as above.
- Equal pitch on the main roof and the wing.
- Panels capped at 22 ft (the online store's longest); longer slopes get two panels with a 6 in. lap. Change `maxPanelFt` in `config.js` if the yard cuts longer.
- Sales tax is applied to materials; delivery is listed separately and untaxed.
- Ice and water shield is not sold by the yard and is not in the quote.
