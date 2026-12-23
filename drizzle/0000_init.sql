CREATE TABLE `account` (
	`id` varchar(36) NOT NULL,
	`account_id` text NOT NULL,
	`provider_id` text NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`access_token` text,
	`refresh_token` text,
	`id_token` text,
	`access_token_expires_at` datetime(3),
	`refresh_token_expires_at` datetime(3),
	`scope` text,
	`password` text,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `account_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `rate_limit` (
	`id` varchar(36) NOT NULL,
	`key` varchar(255) NOT NULL,
	`count` int NOT NULL,
	`last_request` bigint NOT NULL,
	CONSTRAINT `rate_limit_id` PRIMARY KEY(`id`),
	CONSTRAINT `rate_limit_key_unique` UNIQUE(`key`)
);
--> statement-breakpoint
CREATE TABLE `session` (
	`id` varchar(36) NOT NULL,
	`expires_at` datetime(3) NOT NULL,
	`token` varchar(255) NOT NULL,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`ip_address` text,
	`user_agent` text,
	`user_id` varchar(36) NOT NULL,
	`impersonated_by` text,
	CONSTRAINT `session_id` PRIMARY KEY(`id`),
	CONSTRAINT `session_token_unique` UNIQUE(`token`)
);
--> statement-breakpoint
CREATE TABLE `user` (
	`id` varchar(36) NOT NULL,
	`name` text NOT NULL,
	`email` varchar(255) NOT NULL,
	`email_verified` boolean NOT NULL DEFAULT false,
	`image` text,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	`role` text,
	`banned` boolean DEFAULT false,
	`ban_reason` text,
	`ban_expires` datetime(3),
	CONSTRAINT `user_id` PRIMARY KEY(`id`),
	CONSTRAINT `user_email_unique` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE TABLE `verification` (
	`id` varchar(36) NOT NULL,
	`identifier` varchar(255) NOT NULL,
	`value` text NOT NULL,
	`expires_at` datetime(3) NOT NULL,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `verification_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `installs` (
	`install_id` varchar(64) NOT NULL,
	`version` text NOT NULL,
	`client_timestamp` bigint NOT NULL,
	`os` text NOT NULL,
	`server_name` text,
	`player_slots` int NOT NULL,
	`current_players` int NOT NULL,
	`project_name` text,
	`game_name` text,
	`cfx_id` text,
	`total_unique_players` int NOT NULL,
	`total_play_time_seconds` bigint NOT NULL,
	`inventory_total` int,
	`inventory_started` int,
	`inventory_stopped` int,
	`inventory_labels` json,
	`inventory_entries` json,
	`fxs_version` int,
	`locale` text,
	`panel_uptime_seconds` int,
	`panel_url` text,
	`admin_count` int,
	`feature_discord_bot` boolean,
	`feature_banlist` boolean,
	`feature_whitelist` boolean,
	`feature_menu_enabled` boolean,
	`moderation_bans` int,
	`moderation_warns` int,
	`moderation_kicks` int,
	`moderation_whitelists` int,
	`first_seen_at` datetime(3) NOT NULL,
	`last_seen_at` datetime(3) NOT NULL,
	CONSTRAINT `installs_install_id` PRIMARY KEY(`install_id`)
);
--> statement-breakpoint
CREATE TABLE `stats_rate_limits` (
	`ip` varchar(64) NOT NULL,
	`window_start` datetime(3) NOT NULL,
	`count` int NOT NULL DEFAULT 0,
	CONSTRAINT `stats_rate_limits_ip` PRIMARY KEY(`ip`)
);
--> statement-breakpoint
CREATE TABLE `diagnostic_reports` (
	`report_id` varchar(8) NOT NULL,
	`payload_hash` varchar(64) NOT NULL,
	`schema_version` int,
	`tx_version` text,
	`fx_version` text,
	`provider` text,
	`generated_at` datetime(3),
	`json_bytes` int,
	`gzip_bytes` int,
	`failed_sections` json,
	`payload` json NOT NULL,
	`submitter_ip` text,
	`received_at` datetime(3) NOT NULL,
	`expires_at` datetime(3) NOT NULL,
	CONSTRAINT `diagnostic_reports_report_id` PRIMARY KEY(`report_id`),
	CONSTRAINT `diagnostic_reports_payload_hash_idx` UNIQUE(`payload_hash`)
);
--> statement-breakpoint
CREATE TABLE `diagnostics_rate_limits` (
	`ip` varchar(64) NOT NULL,
	`window_start` datetime(3) NOT NULL,
	`count` int NOT NULL DEFAULT 0,
	CONSTRAINT `diagnostics_rate_limits_ip` PRIMARY KEY(`ip`)
);
--> statement-breakpoint
ALTER TABLE `account` ADD CONSTRAINT `account_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `session` ADD CONSTRAINT `session_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `account_userId_idx` ON `account` (`user_id`);--> statement-breakpoint
CREATE INDEX `session_userId_idx` ON `session` (`user_id`);--> statement-breakpoint
CREATE INDEX `verification_identifier_idx` ON `verification` (`identifier`);--> statement-breakpoint
CREATE INDEX `installs_last_seen_at_idx` ON `installs` (`last_seen_at`);--> statement-breakpoint
CREATE INDEX `diagnostic_reports_received_at_idx` ON `diagnostic_reports` (`received_at`);--> statement-breakpoint
CREATE INDEX `diagnostic_reports_expires_at_idx` ON `diagnostic_reports` (`expires_at`);