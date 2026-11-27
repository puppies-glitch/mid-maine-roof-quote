# Sending the quote email

The quote page builds the email itself (customer copy in HTML and text, plus a plain-text copy for the yard with
everything the customer typed). It needs one small server-side piece to actually send mail, because a web page
cannot send email on its own.

## Option A: the WordPress site (recommended, free)

midmainemetal.com runs WordPress, so the simplest sender is a tiny plugin that uses the site's own mail:

1. Copy `mmm-quote-mailer.php` into `wp-content/mu-plugins/` on the site (make the folder if it is not there).
   Nothing to activate; mu-plugins load on their own.
2. In `config.js` set `endpoint: 'https://midmainemetal.com/wp-json/mmm/v1/quote'` and `demo: false`.
3. Upload the quote page files (index.html, config.js, calc.js, yard.js, email.js, app.js, checks.html) to a folder
   on the site, for example `/quote/`, or paste the page into a WordPress page with the scripts.
4. Send one test quote to yourself. If it does not arrive, the site's outgoing mail is the usual culprit:
   installing an SMTP plugin (WP Mail SMTP with the Gmail account) fixes it and the mailer uses it automatically.

The mailer limits each visitor to 5 quotes an hour and ignores bot submissions (hidden honeypot field).

## Option B: a form service (no server work, a few dollars a month)

Formspree, Web3Forms or Basin accept a JSON POST and can auto-reply to the submitter. Set `endpoint` to the form's
URL. Their auto-reply templates are plain text, so the customer gets the text version of the quote, not the HTML one.

## Until one of these is set up

With `endpoint` empty the page runs in demo mode: the email is shown on screen exactly as it would arrive, and an
"Open in my email app" link lets the customer send it to themselves with the yard copied.
