<?php
/**
 * Plugin Name: Mid Maine Metal quote mailer
 * Description: Receives a rough roof quote from the quote page and emails it to the customer and the yard.
 * Version: 1.0
 *
 * Install: copy this file to wp-content/mu-plugins/ (create the folder if needed). Nothing to activate.
 * Then in the quote page's config.js set  endpoint: 'https://midmainemetal.com/wp-json/mmm/v1/quote'  and demo: false.
 * Mail goes out through WordPress's normal mail (wp_mail). If the site already uses an SMTP plugin, it is used too.
 */
if (!defined('ABSPATH')) exit;

define('MMM_QUOTE_YARD_EMAIL', 'midmainemetal@gmail.com');   // where the yard's copy goes
define('MMM_QUOTE_FROM_NAME', 'Mid Maine Metal Roofing Supply');
define('MMM_QUOTE_PER_HOUR', 5);                              // per IP, stops abuse

add_action('rest_api_init', function () {
    register_rest_route('mmm/v1', '/quote', array(
        'methods'  => 'POST',
        'callback' => 'mmm_quote_send',
        'permission_callback' => '__return_true',
    ));
});

function mmm_quote_send(WP_REST_Request $req) {
    $p = $req->get_json_params();
    if (!is_array($p)) return new WP_Error('bad', 'No data', array('status' => 400));
    if (!empty($p['website'])) return rest_ensure_response(array('ok' => true));          // honeypot: bots fill it, people do not

    $ip  = isset($_SERVER['REMOTE_ADDR']) ? $_SERVER['REMOTE_ADDR'] : '0';
    $key = 'mmm_quote_' . md5($ip);
    $n   = (int) get_transient($key);
    if ($n >= MMM_QUOTE_PER_HOUR) return new WP_Error('slow', 'Too many quotes from this address; please call the yard.', array('status' => 429));
    set_transient($key, $n + 1, HOUR_IN_SECONDS);

    // "measure my roof" requests: address, notes and photos go to the yard; the customer gets a short confirmation
    if (isset($p['kind']) && $p['kind'] === 'measure') return mmm_quote_measure($p);

    $to = sanitize_email(isset($p['to']) ? $p['to'] : '');
    if (!is_email($to)) return new WP_Error('email', 'Bad email address', array('status' => 400));
    $subject = sanitize_text_field(substr(isset($p['subject']) ? $p['subject'] : 'Your rough metal roof quote', 0, 150));
    $text    = isset($p['text']) ? wp_strip_all_tags((string) $p['text']) : '';
    $html    = isset($p['html']) ? (string) $p['html'] : '';
    $html    = wp_kses($html, mmm_quote_allowed_html());
    if (strlen($text) > 20000 || strlen($html) > 60000) return new WP_Error('big', 'Too large', array('status' => 413));

    $from = get_option('admin_email');
    $headers = array('From: ' . MMM_QUOTE_FROM_NAME . ' <' . $from . '>', 'Reply-To: ' . MMM_QUOTE_YARD_EMAIL);

    // customer copy: HTML with a text fallback
    $sent = wp_mail($to, $subject, $html ? $html : $text, array_merge($headers, array('Content-Type: text/html; charset=UTF-8')));

    // yard copy: plain text with everything the customer typed
    $ysub  = sanitize_text_field(substr(isset($p['yardSubject']) ? $p['yardSubject'] : 'Website quote', 0, 150));
    $ytext = isset($p['yardText']) ? wp_strip_all_tags((string) $p['yardText']) : $text;
    $ytext .= "\n\nReply to the customer: " . $to . (empty($p['phone']) ? '' : "   phone " . sanitize_text_field($p['phone']));
    wp_mail(MMM_QUOTE_YARD_EMAIL, $ysub, $ytext, array('From: ' . MMM_QUOTE_FROM_NAME . ' <' . $from . '>', 'Reply-To: ' . $to, 'Content-Type: text/plain; charset=UTF-8'));

    if (!$sent) return new WP_Error('mail', 'Mail could not be sent', array('status' => 500));
    return rest_ensure_response(array('ok' => true));
}

function mmm_quote_allowed_html() {
    $a = array('style' => true, 'width' => true, 'cellpadding' => true, 'cellspacing' => true, 'role' => true, 'href' => true, 'align' => true);
    return array('table' => $a, 'tr' => $a, 'td' => $a, 'div' => $a, 'span' => $a, 'p' => $a, 'a' => $a, 'ul' => $a, 'li' => $a, 'br' => array(), 'b' => $a, 'strong' => $a);
}

function mmm_quote_measure($p) {
    $to = sanitize_email(isset($p['to']) ? $p['to'] : '');
    if (!is_email($to)) return new WP_Error('email', 'Bad email address', array('status' => 400));
    $text = isset($p['yardText']) ? wp_strip_all_tags((string) $p['yardText']) : '';
    if (strlen($text) > 20000) return new WP_Error('big', 'Too large', array('status' => 413));
    $photos = isset($p['photos']) && is_array($p['photos']) ? array_slice($p['photos'], 0, 6) : array();
    $files = array(); $dir = get_temp_dir();
    foreach ($photos as $i => $dataUri) {
        if (!is_string($dataUri) || !preg_match('#^data:image/(jpeg|png);base64,#', $dataUri, $m)) continue;
        $bin = base64_decode(substr($dataUri, strpos($dataUri, ',') + 1), true);
        if ($bin === false || strlen($bin) > 2500000) continue;
        $f = $dir . 'roof-photo-' . wp_generate_password(8, false) . '-' . ($i + 1) . '.' . ($m[1] === 'png' ? 'png' : 'jpg');
        if (file_put_contents($f, $bin) !== false) $files[] = $f;
    }
    $from = get_option('admin_email');
    $ysub = sanitize_text_field(substr(isset($p['yardSubject']) ? $p['yardSubject'] : 'Roof measurement request', 0, 150));
    $sent = wp_mail(MMM_QUOTE_YARD_EMAIL, $ysub, $text . "\n\nReply to the customer: " . $to, array('From: ' . MMM_QUOTE_FROM_NAME . ' <' . $from . '>', 'Reply-To: ' . $to, 'Content-Type: text/plain; charset=UTF-8'), $files);
    foreach ($files as $f) @unlink($f);
    $name = sanitize_text_field(isset($p['name']) ? $p['name'] : '');
    $first = $name ? explode(' ', trim($name))[0] : 'there';
    wp_mail($to, 'We got your roof photos', "Hi $first,\n\nThanks, we have your address and photos. We will look at the roof on the satellite picture, figure the materials, and email you a rough quote, usually the same day.\n\nQuestions in the meantime: (207) 278-2520.\n\n" . MMM_QUOTE_FROM_NAME, array('From: ' . MMM_QUOTE_FROM_NAME . ' <' . $from . '>', 'Reply-To: ' . MMM_QUOTE_YARD_EMAIL, 'Content-Type: text/plain; charset=UTF-8'));
    if (!$sent) return new WP_Error('mail', 'Mail could not be sent', array('status' => 500));
    return rest_ensure_response(array('ok' => true));
}
