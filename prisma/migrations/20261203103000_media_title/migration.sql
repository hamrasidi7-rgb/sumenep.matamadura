-- Add nullable editorial title metadata column to media.
-- Existing rows remain untouched (title = NULL) and stay fully usable.
ALTER TABLE `media` ADD COLUMN `title` VARCHAR(255) NULL AFTER `original_name`;
