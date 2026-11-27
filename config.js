/* Mid Maine Metal roof quote: the yard's own numbers. Everything a customer is quoted comes from here.
   Prices were read from the midmainemetal.com online store on 2026-11-27. Update PRICE_DATE when you change them. */
(function (root) {
  'use strict';
  root.MMM_CONFIG = {
    yard: {
      name: 'Mid Maine Metal Roofing Supply',
      short: 'Mid Maine Metal',
      address: '967 Moosehead Trail, Newport, Maine',
      phone: '(207) 278-2520',
      phoneHref: 'tel:+12072782520',
      email: 'midmainemetal@gmail.com',
      site: 'https://midmainemetal.com'
    },

    /* Where "Email me my quote" sends. Empty = demo mode: the page shows the email on screen and offers
       an "open in my email" link instead of sending. Set to the WordPress endpoint from mailer/README
       (https://midmainemetal.com/wp-json/mmm/v1/quote) once the mailer plugin is installed. */
    endpoint: '',
    demo: true,

    PRICE_DATE: '2026-11-27',
    taxPct: 5.5,                 // Maine sales tax on materials

    panels: [
      { id: 'painted', name: '29ga painted screw-down', blurb: 'The yard\'s most popular panel. 40-year paint warranty, 20 colors, cut to the inch.', perLF: 3.45, coverageIn: 36, system: 'exposed', trimPriced: true, colors: true },
      { id: 'galv', name: '#1 Galvalume (unpainted)', blurb: 'Same panel, bare silver finish. 25-year warranty.', perLF: 2.70, coverageIn: 36, system: 'exposed', trimPriced: true, colors: false },
      { id: 'ss', name: '24ga standing seam', blurb: 'Hidden fasteners, 16-inch panels. Panels priced here; trim and clips are quoted with your pre-order.', perLF: 6.00, coverageIn: 16, system: 'standing', trimPriced: false, colors: true }
    ],
    colors: ['Black', 'Charcoal Gray', 'Pewter Gray', 'Slate Blue', 'Gallery Blue', 'Forest Green', 'Evergreen', 'Bronze', 'Brown', 'Burgundy', 'Barn Red', 'Colonial Red', 'Scarlet Red', 'Clay', 'Tan', 'Light Stone', 'Bright White'],
    swatch: { 'Black': '#222426', 'Charcoal Gray': '#4A4F55', 'Pewter Gray': '#7E858B', 'Slate Blue': '#4E6378', 'Gallery Blue': '#2F4B73', 'Forest Green': '#2E4A3C', 'Evergreen': '#1F3A2A', 'Bronze': '#5A4A3B', 'Brown': '#4A3A2E', 'Burgundy': '#5A2430', 'Barn Red': '#6E2A26', 'Colonial Red': '#7D3A32', 'Scarlet Red': '#9A2B2B', 'Clay': '#8A7A66', 'Tan': '#B7A98D', 'Light Stone': '#C9C3B3', 'Bright White': '#F2F2F0' },

    maxPanelFt: 22,              // longest length in the online store; longer by phone
    lengthIncrementIn: 1,        // sold by the foot and inch
    wastePct: 3,                 // spare panels, rounded up, at the longest length

    /* Store items, $ each, with the yard's own quantity rules */
    items: {
      ridgeCap:      { name: 'Ridge cap, 10 ft', price: 28.00, per: 10 },
      ridgeVent:     { name: 'Ridge vent roll, 10 ft (2 per 10 ft of ridge)', price: 14.00 },
      upperClosure:  { name: 'Upper foam closure, 3 ft (under ridge cap and endwall)', price: 0.95 },
      lowerClosure:  { name: 'Lower foam closure, 3 ft (at the eave)', price: 0.95 },
      foamSeal:      { name: 'Expanding foam seal, 20 ft roll (hips and valleys)', price: 19.00, per: 20 },
      dripEdge:      { name: 'Drip edge 2.5 in, 10 ft', price: 12.50, per: 10 },
      rake:          { name: 'Residential rake trim, 10 ft', price: 22.50, per: 10 },
      valley:        { name: 'W valley pan, 10 ft', price: 28.00, per: 10 },
      sidewall:      { name: 'Sidewall flashing, 10 ft', price: 21.00, per: 10 },
      endwall:       { name: 'Endwall flashing, 10 ft', price: 21.00, per: 10 },
      transition:    { name: 'Transition trim, 10 ft', price: 23.00, per: 10 },
      screws:        { name: 'ST Woodbinder screws, 250 ct', price: 19.50, per: 250 },
      screwsZXL:     { name: 'ZXL 40-year screws, 250 ct', price: 55.75, per: 250 },
      strapScrews:   { name: '3 in. strapping screws, 250 ct', price: 33.50, per: 250 },
      underlayment:  { name: 'Synthetic underlayment, 950 sq ft roll', price: 79.00, per: 950 },
      boot:          { name: 'Pipe boot', price: 14.50 },
      chimneyKit:    { name: 'Custom chimney flashing kit', price: null },      // quoted at the yard
      snowBar:       { name: 'Snow bar, 10 ft (above a door or walkway)', price: 29.50 },
      caulk:         { name: 'Novaflex metal roof caulk', price: 8.50 },
      touchUp:       { name: 'Touch-up paint', price: 8.50 },
      strapping:     { name: '1x4x10 spruce strapping', price: 2.80, per: 10 }
    },
    rules: {
      screwsPerSqFt: 1,          // the yard: about 1 screw per sq ft of roofing
      screwsPerRidgePiece: 30,   // and about 30 per 10 ft ridge cap
      hipValleyScrewExtraPct: 10,
      underlaymentLapPct: 10,
      strappingSpacingIn: 24,
      caulkTubesPer100ftTrim: 1.25
    },

    /* Delivery, one-way road miles from Newport, Maine only */
    delivery: function (miles) {
      miles = Number(miles) || 0;
      if (miles <= 0) return { cost: 0, label: 'Pick up at the yard in Newport' };
      if (miles <= 30) return { cost: 50, label: 'Local delivery, flat $50 up to 30 miles' };
      if (miles <= 55) return { cost: Math.round(miles * 3.20 * 100) / 100, label: '$3.20 a mile, 31 to 55 miles' };
      if (miles <= 150) return { cost: Math.round(miles * 3.75 * 100) / 100, label: '$3.75 a mile, 56 to 150 miles' };
      return { cost: null, label: 'Over 150 miles: call the yard for delivery' };
    }
  };
})(typeof module !== 'undefined' ? module.exports : window);
