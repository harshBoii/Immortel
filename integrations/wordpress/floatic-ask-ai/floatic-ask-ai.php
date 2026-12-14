<?php
/**
 * Plugin Name:       Floatic Ask AI
 * Description:       Adds the "Ask AI about your brand" footer (real ChatGPT / Perplexity / Gemini answers), lets Floatic publish JSON-LD and llms.txt, and logs real AI-crawler visits.
 * Version:           1.1.0
 * Requires at least: 6.0
 * Requires PHP:      7.4
 * Author:            Floatic
 * License:           GPL-2.0-or-later
 * Text Domain:       floatic-ask-ai
 */

if (!defined('ABSPATH')) { exit; }

const FLOATIC_AA_OPT = 'floatic_ask_ai';
const FLOATIC_AA_BOTS_OPT = 'floatic_ask_ai_bot_visits';
const FLOATIC_AA_LLMS_OPT = 'floatic_ask_ai_llms_txt';
const FLOATIC_AA_SCHEMA_OPT = 'floatic_ask_ai_schema_urls';
/** The Floatic app this copy was downloaded from (filled in at download time). */
const FLOATIC_AA_DEFAULT_URL = 'https://immortel.vercel.app';
/** Option names used before the rename to Floatic: read as a fallback so existing settings and data carry over. */
const FLOATIC_AA_LEGACY_PREFIX = 'immortel_ask_ai';
const FLOATIC_AA_BOT_RE = '/(GPTBot|OAI-SearchBot|ChatGPT-User|ClaudeBot|Claude-SearchBot|Claude-User|anthropic-ai|PerplexityBot|Perplexity-User|Google-Extended|Applebot-Extended|CCBot|Bytespider|meta-externalagent)/i';

/** Empty, or the placeholder address 1.0.0 shipped with (it never existed), means "the app this copy came from". */
function floatic_aa_app_url($url) {
    $url = rtrim(trim((string) $url), '/');
    return ($url === '' || $url === 'https://app.immortel.ai') ? FLOATIC_AA_DEFAULT_URL : $url;
}

/** get_option() for one of our options, falling back to its pre-rename (immortel_*) copy. */
function floatic_aa_option($name, $default) {
    $v = get_option($name, null);
    if ($v !== null) { return $v; }
    return get_option(FLOATIC_AA_LEGACY_PREFIX . substr($name, strlen('floatic_ask_ai')), $default);
}

function floatic_aa_settings() {
    $o = floatic_aa_option(FLOATIC_AA_OPT, array());
    $s = wp_parse_args(is_array($o) ? $o : array(), array(
        'site_key' => '', 'app_url' => FLOATIC_AA_DEFAULT_URL, 'enabled' => '1', 'anchor' => '', 'log_bots' => '1',
    ));
    $s['app_url'] = floatic_aa_app_url($s['app_url']);
    return $s;
}

/* ── Footer script (works in classic and block themes via wp_footer) ───────────────────── */
function floatic_aa_script_tag($anchor = '') {
    $s = floatic_aa_settings();
    if (empty($s['site_key'])) { return ''; }
    $src = esc_url(rtrim($s['app_url'], '/') . '/widget/ask-ai.js');
    $anchor_attr = $anchor ? ' data-anchor="' . esc_attr($anchor) . '"' : (!empty($s['anchor']) ? ' data-anchor="' . esc_attr($s['anchor']) . '"' : '');
    return '<script src="' . $src . '" data-site-key="' . esc_attr($s['site_key']) . '"' . $anchor_attr . ' async></script>';
}

add_action('wp_footer', function () {
    $s = floatic_aa_settings();
    if ($s['enabled'] !== '1' || is_admin() || !empty($GLOBALS['floatic_aa_rendered'])) { return; }
    echo floatic_aa_script_tag(); // phpcs:ignore WordPress.Security.EscapeOutput -- escaped above
});

/* Shortcode [floatic_ask_ai] — place it (e.g. in a footer template part) to choose the exact position.
   [immortel_ask_ai] (the name before the rename) keeps working on pages that already use it. */
$floatic_aa_shortcode = function () {
    $GLOBALS['floatic_aa_rendered'] = true;
    return '<div id="floatic-ask-ai-anchor"></div>' . floatic_aa_script_tag('#floatic-ask-ai-anchor');
};
add_shortcode('floatic_ask_ai', $floatic_aa_shortcode);
add_shortcode('immortel_ask_ai', $floatic_aa_shortcode);

/* ── JSON-LD in <head> (set by Floatic per post / URL) ────────────────────────────────── */
add_action('wp_head', function () {
    $blocks = array();
    if (is_singular()) {
        $j = get_post_meta(get_the_ID(), '_floatic_jsonld', true) ?: get_post_meta(get_the_ID(), '_immortel_jsonld', true);
        if ($j) { $blocks[] = $j; }
    }
    $by_url = floatic_aa_option(FLOATIC_AA_SCHEMA_OPT, array());
    $path = trailingslashit(wp_parse_url(home_url(add_query_arg(array())), PHP_URL_PATH) ?: '/');
    if (is_array($by_url) && isset($by_url[$path])) { $blocks[] = $by_url[$path]; }
    foreach ($blocks as $json) {
        echo "\n<script type=\"application/ld+json\">" . wp_json_encode(json_decode($json, true), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "</script>\n"; // phpcs:ignore
    }
});

/* ── /llms.txt ─────────────────────────────────────────────────────────────────────────── */
add_action('parse_request', function () {
    $uri = isset($_SERVER['REQUEST_URI']) ? strtok(wp_unslash($_SERVER['REQUEST_URI']), '?') : '';
    if ($uri !== '/llms.txt') { return; }
    $txt = floatic_aa_option(FLOATIC_AA_LLMS_OPT, '');
    if (!$txt) { return; }
    header('Content-Type: text/plain; charset=utf-8');
    echo $txt; // phpcs:ignore -- plain text
    exit;
});

/* ── Real AI-crawler visit log (ring buffer of the last 500 hits) ──────────────────────── */
add_action('template_redirect', function () {
    $s = floatic_aa_settings();
    if ($s['log_bots'] !== '1') { return; }
    $ua = isset($_SERVER['HTTP_USER_AGENT']) ? wp_unslash($_SERVER['HTTP_USER_AGENT']) : '';
    if (!$ua || !preg_match(FLOATIC_AA_BOT_RE, $ua, $m)) { return; }
    $log = floatic_aa_option(FLOATIC_AA_BOTS_OPT, array());
    if (!is_array($log)) { $log = array(); }
    $log[] = array(
        'bot'    => $m[1],
        'path'   => isset($_SERVER['REQUEST_URI']) ? substr(wp_unslash($_SERVER['REQUEST_URI']), 0, 300) : '',
        'status' => is_404() ? 404 : 200,
        'at'     => gmdate('c'),
    );
    if (count($log) > 500) { $log = array_slice($log, -500); }
    update_option(FLOATIC_AA_BOTS_OPT, $log, false);
});

/* ── REST API for Floatic (application-password user with manage_options) ─────────────── */
add_action('rest_api_init', function () {
    // floatic/v1 is current; immortel/v1 is kept so a Floatic server that predates the rename still reaches this plugin.
    foreach (array('floatic/v1', 'immortel/v1') as $ns) { floatic_aa_register_routes($ns); }
});
function floatic_aa_register_routes($ns) {
    $can = function () { return current_user_can('manage_options'); };
    register_rest_route($ns, '/status', array('methods' => 'GET', 'permission_callback' => $can, 'callback' => function () {
        $s = floatic_aa_settings();
        return array('version' => '1.1.0', 'siteKey' => $s['site_key'] ? true : false, 'footer' => $s['enabled'] === '1');
    }));
    register_rest_route($ns, '/schema', array('methods' => 'POST', 'permission_callback' => $can, 'callback' => function (WP_REST_Request $r) {
        $jsonld = $r->get_param('jsonld');
        if (!is_array($jsonld) || empty($jsonld['@type'])) { return new WP_Error('invalid', 'jsonld must be an object with @type', array('status' => 400)); }
        $json = wp_json_encode($jsonld);
        $post_id = (int) $r->get_param('post_id');
        $url = (string) $r->get_param('url');
        if (!$post_id && $url) { $post_id = url_to_postid($url); }
        if ($post_id) { update_post_meta($post_id, '_floatic_jsonld', $json); return array('ok' => true, 'post_id' => $post_id); }
        if ($url) {
            $map = floatic_aa_option(FLOATIC_AA_SCHEMA_OPT, array());
            $path = trailingslashit(wp_parse_url($url, PHP_URL_PATH) ?: '/');
            $map[$path] = $json;
            update_option(FLOATIC_AA_SCHEMA_OPT, $map, false);
            return array('ok' => true, 'path' => $path);
        }
        return new WP_Error('invalid', 'post_id or url required', array('status' => 400));
    }));
    register_rest_route($ns, '/llms', array('methods' => 'POST', 'permission_callback' => $can, 'callback' => function (WP_REST_Request $r) {
        $txt = (string) $r->get_param('llms_txt');
        if (strlen($txt) > 100000) { return new WP_Error('too_large', 'llms.txt too large', array('status' => 400)); }
        update_option(FLOATIC_AA_LLMS_OPT, sanitize_textarea_field($txt), false);
        return array('ok' => true);
    }));
    register_rest_route($ns, '/bot-visits', array('methods' => 'GET', 'permission_callback' => $can, 'callback' => function () {
        return array('visits' => array_reverse((array) floatic_aa_option(FLOATIC_AA_BOTS_OPT, array())));
    }));
}

/* ── Settings page ─────────────────────────────────────────────────────────────────────── */
add_action('admin_menu', function () {
    add_options_page('Floatic Ask AI', 'Floatic Ask AI', 'manage_options', 'floatic-ask-ai', 'floatic_aa_settings_page');
});
add_action('admin_init', function () {
    register_setting('floatic_ask_ai', FLOATIC_AA_OPT, array('sanitize_callback' => function ($in) {
        return array(
            'site_key' => preg_replace('/[^A-Za-z0-9_\-]/', '', (string) ($in['site_key'] ?? '')),
            'app_url'  => floatic_aa_app_url(esc_url_raw((string) ($in['app_url'] ?? ''))),
            'enabled'  => !empty($in['enabled']) ? '1' : '0',
            'anchor'   => sanitize_text_field((string) ($in['anchor'] ?? '')),
            'log_bots' => !empty($in['log_bots']) ? '1' : '0',
        );
    }));
});
function floatic_aa_settings_page() {
    $s = floatic_aa_settings();
    $visits = array_slice(array_reverse((array) floatic_aa_option(FLOATIC_AA_BOTS_OPT, array())), 0, 10);
    ?>
    <div class="wrap">
      <h1>Floatic Ask AI</h1>
      <p>Paste the site key from Floatic → Ask AI → Widget setup. The “Ask AI about your brand” row is added to every page’s footer.</p>
      <form method="post" action="options.php">
        <?php settings_fields('floatic_ask_ai'); ?>
        <table class="form-table" role="presentation">
          <tr><th scope="row"><label for="ia-key">Site key</label></th><td><input id="ia-key" class="regular-text" name="<?php echo esc_attr(FLOATIC_AA_OPT); ?>[site_key]" value="<?php echo esc_attr($s['site_key']); ?>" placeholder="pk_…" /></td></tr>
          <tr><th scope="row">Footer row</th><td><label><input type="checkbox" name="<?php echo esc_attr(FLOATIC_AA_OPT); ?>[enabled]" value="1" <?php checked($s['enabled'], '1'); ?> /> Show on every page</label><p class="description">Or place the shortcode <code>[floatic_ask_ai]</code> (e.g. in your footer template part) to choose the exact spot.</p></td></tr>
          <tr><th scope="row"><label for="ia-anchor">Anchor (optional)</label></th><td><input id="ia-anchor" class="regular-text" name="<?php echo esc_attr(FLOATIC_AA_OPT); ?>[anchor]" value="<?php echo esc_attr($s['anchor']); ?>" placeholder="#colophon" /></td></tr>
          <tr><th scope="row"><label for="ia-url">Floatic URL</label></th><td><input id="ia-url" class="regular-text" name="<?php echo esc_attr(FLOATIC_AA_OPT); ?>[app_url]" value="<?php echo esc_attr($s['app_url']); ?>" /><p class="description">Leave as is unless Floatic support tells you otherwise.</p></td></tr>
          <tr><th scope="row">AI-crawler log</th><td><label><input type="checkbox" name="<?php echo esc_attr(FLOATIC_AA_OPT); ?>[log_bots]" value="1" <?php checked($s['log_bots'], '1'); ?> /> Record visits from GPTBot, ClaudeBot, PerplexityBot and others (no personal data)</label></td></tr>
        </table>
        <?php submit_button(); ?>
      </form>
      <h2>Recent AI-crawler visits</h2>
      <?php if (!$visits) : ?><p>None recorded yet.</p><?php else : ?>
      <table class="widefat striped"><thead><tr><th>Bot</th><th>Path</th><th>Status</th><th>When (UTC)</th></tr></thead><tbody>
      <?php foreach ($visits as $v) : ?><tr><td><?php echo esc_html($v['bot']); ?></td><td><?php echo esc_html($v['path']); ?></td><td><?php echo esc_html($v['status']); ?></td><td><?php echo esc_html($v['at']); ?></td></tr><?php endforeach; ?>
      </tbody></table><?php endif; ?>
    </div>
    <?php
}
