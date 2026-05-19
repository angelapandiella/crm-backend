<?php
/**
 * Plugin Name: CRM Dev — WordPress sandbox bootstrap
 * Description: Two dev-only tweaks that make the bundled WP sandbox usable by
 *              the CRM backend:
 *              1. Force-enables the Application Passwords UI over plain HTTP
 *                 (WordPress hides it on non-HTTPS by default).
 *              2. Activates pretty permalinks on first run so the REST API at
 *                 /wp-json/wp/v2/... resolves instead of 404-ing.
 *              DO NOT use this plugin in production.
 */

add_filter('wp_is_application_passwords_available', '__return_true');

// Plain permalinks make /wp-json routes 404. Switch to /%postname%/ on first
// run and flush the rewrite rules so .htaccess gets regenerated. The condition
// self-disables once the option is set, so this runs at most once.
add_action('init', function () {
    if (get_option('permalink_structure') === '') {
        update_option('permalink_structure', '/%postname%/');
        flush_rewrite_rules(true);
    }
});
