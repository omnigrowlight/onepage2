// PHP for includes/sync.php in the OmniGrow Connector plugin. String.raw keeps backslashes literal.
export const WP_SYNC_AGENT_PHP = String.raw`<?php
// OmniGrow Sync: pulls releases from the OmniGrow app and reports site state back.
if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

add_filter( 'cron_schedules', function ( $s ) {
	$s['omnigrow_5min'] = array( 'interval' => 300, 'display' => 'Every 5 minutes' );
	return $s;
} );

add_action( 'init', function () {
	if ( get_option( 'omnigrow_sync_key' ) && ! wp_next_scheduled( 'omnigrow_sync_event' ) ) {
		wp_schedule_event( time() + 60, 'omnigrow_5min', 'omnigrow_sync_event' );
	}
} );

add_action( 'omnigrow_sync_event', function () {
	omnigrow_sync_run( false );
} );

register_deactivation_hook( OMNIGROW_CONNECTOR_FILE, function () {
	wp_clear_scheduled_hook( 'omnigrow_sync_event' );
} );

function omnigrow_sync_request( $method, $path, $body = null ) {
	$base = untrailingslashit( (string) get_option( 'omnigrow_sync_url' ) );
	$key  = (string) get_option( 'omnigrow_sync_key' );
	if ( 0 !== strpos( $base, 'https://' ) || '' === $key ) {
		return new WP_Error( 'omnigrow_config', 'Enter an https app URL and a sync key.' );
	}
	$args = array(
		'method'      => $method,
		'timeout'     => 30,
		'redirection' => 0,
		'headers'     => array( 'Authorization' => 'Bearer ' . $key, 'Content-Type' => 'application/json' ),
	);
	if ( null !== $body ) {
		$args['body'] = wp_json_encode( $body );
	}
	$res = wp_safe_remote_request( $base . $path, $args );
	if ( is_wp_error( $res ) ) {
		return $res;
	}
	$code = wp_remote_retrieve_response_code( $res );
	$json = json_decode( wp_remote_retrieve_body( $res ), true );
	if ( $code < 200 || $code > 299 || ! is_array( $json ) ) {
		return new WP_Error( 'omnigrow_http', 'App returned HTTP ' . $code );
	}
	return $json;
}

function omnigrow_sync_copy( $from, $to ) {
	if ( ! wp_mkdir_p( $to ) ) {
		return false;
	}
	foreach ( array_diff( scandir( $from ), array( '.', '..' ) ) as $name ) {
		$src = $from . '/' . $name;
		$ok  = is_dir( $src ) ? omnigrow_sync_copy( $src, $to . '/' . $name ) : copy( $src, $to . '/' . $name );
		if ( ! $ok ) {
			return false;
		}
	}
	return true;
}

function omnigrow_sync_delete( $dir ) {
	if ( ! is_dir( $dir ) ) {
		return;
	}
	foreach ( array_diff( scandir( $dir ), array( '.', '..' ) ) as $name ) {
		$p = $dir . '/' . $name;
		if ( is_dir( $p ) && ! is_link( $p ) ) {
			omnigrow_sync_delete( $p );
		} else {
			unlink( $p );
		}
	}
	rmdir( $dir );
}

// Returns array( ok, message, conflicts ).
function omnigrow_sync_theme( $theme, $force ) {
	$slug = (string) $theme['slug'];
	if ( ! preg_match( '/^[a-z0-9][a-z0-9_-]{1,63}$/', $slug ) ) {
		return array( false, 'Invalid theme slug.', array() );
	}
	$live      = get_theme_root() . '/' . $slug;
	$all       = (array) get_option( 'omnigrow_sync_hashes', array() );
	$known     = isset( $all[ $slug ] ) ? $all[ $slug ] : array();
	$conflicts = array();

	foreach ( $theme['files'] as $f ) {
		$path = (string) $f['path'];
		if ( false !== strpos( $path, '..' ) || ! preg_match( '#^[A-Za-z0-9._/-]+\.(php|css|js|json|md|txt|svg)$#', $path ) || '/' === $path[0] ) {
			return array( false, 'Unsafe file path: ' . $path, array() );
		}
		if ( '.php' === substr( $path, -4 ) ) {
			try {
				token_get_all( $f['content'], TOKEN_PARSE );
			} catch ( ParseError $e ) {
				return array( false, 'PHP syntax error in ' . $path . ': ' . $e->getMessage(), array() );
			}
		}
		$current = $live . '/' . $path;
		if ( isset( $known[ $path ] ) && is_file( $current ) && md5_file( $current ) !== $known[ $path ] && md5_file( $current ) !== md5( $f['content'] ) ) {
			$conflicts[] = $path;
		}
	}
	if ( $conflicts && ! $force ) {
		return array( false, 'Theme not updated: files were edited in WordPress.', $conflicts );
	}

	$staging = WP_CONTENT_DIR . '/omnigrow-staging/' . $slug;
	$backup  = WP_CONTENT_DIR . '/omnigrow-backups/' . $slug;
	omnigrow_sync_delete( $staging );
	// Start from the live theme so images and extra files are kept.
	$ready = is_dir( $live ) ? omnigrow_sync_copy( $live, $staging ) : wp_mkdir_p( $staging );
	if ( ! $ready ) {
		return array( false, 'Could not prepare the staging folder. Check file permissions.', array() );
	}
	$hashes = array();
	foreach ( $theme['files'] as $f ) {
		$target = $staging . '/' . $f['path'];
		if ( ! wp_mkdir_p( dirname( $target ) ) || false === file_put_contents( $target, $f['content'] ) ) {
			return array( false, 'Could not write ' . $f['path'], array() );
		}
		$hashes[ $f['path'] ] = md5( $f['content'] );
	}

	$assets = isset( $theme['assets'] ) ? $theme['assets'] : array();
	foreach ( $assets as $a ) {
		if ( ! preg_match( '#^assets/images/[A-Za-z0-9-]+\.(png|jpe?g|webp|gif)$#i', (string) $a['path'] ) ) {
			return array( false, 'Unsafe image path.', array() );
		}
		$target = $staging . '/' . $a['path'];
		$bytes  = base64_decode( $a['base64'], true );
		if ( false === $bytes || ! wp_mkdir_p( dirname( $target ) ) || false === file_put_contents( $target, $bytes ) ) {
			return array( false, 'Could not write ' . $a['path'], array() );
		}
	}

	wp_mkdir_p( dirname( $backup ) );
	omnigrow_sync_delete( $backup );
	$had_live = is_dir( $live );
	if ( $had_live && ! rename( $live, $backup ) ) {
		return array( false, 'Could not back up the current theme.', array() );
	}
	if ( ! rename( $staging, $live ) ) {
		if ( $had_live ) {
			rename( $backup, $live );
		}
		return array( false, 'Could not install the new theme files.', array() );
	}
	if ( function_exists( 'opcache_reset' ) ) {
		@opcache_reset();
	}

	wp_clean_themes_cache();
	$previous = get_stylesheet();
	// Activate on the first sync only, so a later manual theme switch is respected.
	if ( ! $known && $previous !== $slug ) {
		switch_theme( $slug );
	}

	$probe = wp_remote_get( add_query_arg( 'omnigrow_check', time(), home_url( '/' ) ), array( 'timeout' => 15 ) );
	if ( ! is_wp_error( $probe ) && wp_remote_retrieve_response_code( $probe ) >= 500 ) {
		omnigrow_sync_delete( $live );
		if ( $had_live ) {
			rename( $backup, $live );
		}
		if ( get_stylesheet() !== $previous ) {
			switch_theme( $previous );
		}
		return array( false, 'Site returned an error after the update, so it was rolled back.', array() );
	}

	$all[ $slug ] = $hashes;
	update_option( 'omnigrow_sync_hashes', $all, false );
	return array( true, 'Theme updated.', array() );
}

function omnigrow_sync_find_plugin( $slug ) {
	foreach ( array_keys( get_plugins() ) as $file ) {
		if ( dirname( $file ) === $slug ) {
			return $file;
		}
	}
	return '';
}

// Installs and activates WordPress.org plugins. Never deactivates or deletes any.
function omnigrow_sync_plugins( $slugs ) {
	require_once ABSPATH . 'wp-admin/includes/plugin-install.php';
	require_once ABSPATH . 'wp-admin/includes/class-wp-upgrader.php';
	$errors = array();
	foreach ( $slugs as $slug ) {
		$slug = sanitize_key( $slug );
		if ( 'omnigrow-connector' === $slug ) {
			continue;
		}
		$file = omnigrow_sync_find_plugin( $slug );
		if ( ! $file ) {
			$info = plugins_api( 'plugin_information', array( 'slug' => $slug, 'fields' => array( 'sections' => false ) ) );
			if ( is_wp_error( $info ) ) {
				$errors[] = $slug . ': ' . $info->get_error_message();
				continue;
			}
			$upgrader = new Plugin_Upgrader( new Automatic_Upgrader_Skin() );
			$upgrader->install( $info->download_link );
			wp_clean_plugins_cache();
			$file = omnigrow_sync_find_plugin( $slug );
		}
		if ( ! $file ) {
			$errors[] = $slug . ': install failed';
			continue;
		}
		if ( ! is_plugin_active( $file ) ) {
			$result = activate_plugin( $file );
			if ( is_wp_error( $result ) ) {
				$errors[] = $slug . ': ' . $result->get_error_message();
			}
		}
	}
	return $errors;
}

function omnigrow_sync_run( $force ) {
	if ( get_transient( 'omnigrow_sync_lock' ) ) {
		return 'A sync is already running.';
	}
	set_transient( 'omnigrow_sync_lock', 1, 300 );
	require_once ABSPATH . 'wp-admin/includes/file.php';
	require_once ABSPATH . 'wp-admin/includes/misc.php';
	require_once ABSPATH . 'wp-admin/includes/plugin.php';

	$manifest  = omnigrow_sync_request( 'GET', '/api/wp-sync/manifest' );
	$conflicts = array();
	$theme_id  = '';
	if ( is_wp_error( $manifest ) ) {
		$message = $manifest->get_error_message();
	} else {
		$messages = array();
		$theme    = isset( $manifest['theme'] ) ? $manifest['theme'] : null;
		if ( $theme ) {
			$id = $theme['releaseId'];
			if ( ! $force && get_option( 'omnigrow_sync_applied' ) === $id ) {
				$theme_id   = $id;
				$messages[] = 'Theme is up to date.';
			} elseif ( ! $force && get_option( 'omnigrow_sync_failed' ) === $id ) {
				$messages[] = 'This release failed earlier. Use Sync now to retry.';
			} else {
				list( $ok, $msg, $conflicts ) = omnigrow_sync_theme( $theme, 'overwrite' === $force );
				$messages[] = $msg;
				if ( $ok ) {
					$theme_id = $id;
					update_option( 'omnigrow_sync_applied', $id, false );
					delete_option( 'omnigrow_sync_failed' );
				} elseif ( ! $conflicts ) {
					update_option( 'omnigrow_sync_failed', $id, false );
				}
			}
		} else {
			$messages[] = 'No theme release for this domain yet.';
		}
		$errors = omnigrow_sync_plugins( isset( $manifest['plugins'] ) ? $manifest['plugins'] : array() );
		if ( $errors ) {
			$messages[] = 'Plugin problems: ' . implode( '; ', $errors );
		}
		$message = implode( ' ', $messages );
	}

	$installed = array();
	foreach ( get_plugins() as $file => $p ) {
		$installed[] = array( 'slug' => dirname( $file ), 'name' => $p['Name'], 'version' => $p['Version'], 'active' => is_plugin_active( $file ) );
	}
	$current = wp_get_theme();
	omnigrow_sync_request( 'POST', '/api/wp-sync/report', array(
		'siteUrl'        => home_url(),
		'wpVersion'      => get_bloginfo( 'version' ),
		'themeSlug'      => $current->get_stylesheet(),
		'themeVersion'   => $current->get( 'Version' ),
		'appliedThemeId' => $theme_id,
		'message'        => $message,
		'conflicts'      => $conflicts,
		'plugins'        => $installed,
	) );

	delete_transient( 'omnigrow_public_site_cache' );
	update_option( 'omnigrow_sync_last', current_time( 'mysql' ) . ' - ' . $message, false );
	delete_transient( 'omnigrow_sync_lock' );
	return $message;
}

add_action( 'admin_menu', function () {
	add_options_page( 'OmniGrow Sync', 'OmniGrow Sync', 'manage_options', 'omnigrow-sync', 'omnigrow_sync_page' );
} );

function omnigrow_sync_page() {
	if ( ! current_user_can( 'manage_options' ) ) {
		return;
	}
	if ( isset( $_POST['omnigrow_action'] ) && check_admin_referer( 'omnigrow_sync' ) ) {
		$action = sanitize_key( $_POST['omnigrow_action'] );
		if ( 'save' === $action ) {
			update_option( 'omnigrow_sync_url', esc_url_raw( wp_unslash( $_POST['url'] ) ), false );
			$key = sanitize_text_field( wp_unslash( $_POST['key'] ) );
			if ( $key ) {
				update_option( 'omnigrow_sync_key', $key, false );
			}
		}
		$mode = 'overwrite' === $action ? 'overwrite' : true;
		echo '<div class="notice notice-info"><p>' . esc_html( omnigrow_sync_run( $mode ) ) . '</p></div>';
	}
	?>
	<div class="wrap">
		<h1>OmniGrow Sync</h1>
		<p>Last sync: <?php echo esc_html( get_option( 'omnigrow_sync_last', 'never' ) ); ?></p>
		<form method="post">
			<?php wp_nonce_field( 'omnigrow_sync' ); ?>
			<p><label>App URL<br><input type="url" name="url" class="regular-text" value="<?php echo esc_attr( get_option( 'omnigrow_sync_url' ) ); ?>"></label></p>
			<p><label>Sync key (leave blank to keep the saved key)<br><input type="password" name="key" class="regular-text" autocomplete="off"></label></p>
			<p>
				<button class="button button-primary" name="omnigrow_action" value="save">Save and sync</button>
				<button class="button" name="omnigrow_action" value="sync">Sync now</button>
				<button class="button" name="omnigrow_action" value="overwrite">Overwrite WordPress edits</button>
			</p>
		</form>
	</div>
	<?php
}
`;
