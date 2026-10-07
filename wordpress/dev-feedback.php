<?php
/**
 * Plugin Name: Dev feedback overlay (local only)
 * Description: Loads the design-feedback overlay on localhost. Drop into wp-content/mu-plugins/ and delete before the site leaves your machine.
 */
add_action(
	'wp_footer',
	function () {
		$host = wp_parse_url( home_url(), PHP_URL_HOST );

		if ( in_array( $host, array( 'localhost', '127.0.0.1' ), true ) ) {
			echo '<script src="http://localhost:8099/_feedback/overlay.js" data-api="http://localhost:8099/__feedback" defer></script>';
		}
	}
);
