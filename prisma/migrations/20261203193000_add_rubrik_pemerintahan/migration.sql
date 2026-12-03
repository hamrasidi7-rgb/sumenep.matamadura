-- Add Rubrik "Pemerintahan" (6th editorial column) idempotently without modifying existing sections.
INSERT INTO `section` (`id`, `kind`, `slug`, `name`, `description`, `sort_order`, `is_active`, `created_at`, `updated_at`)
SELECT
  UUID(),
  'RUBRIK',
  'pemerintahan',
  'Pemerintahan',
  'Kebijakan, layanan publik, dan tata kelola pemerintahan Kabupaten Sumenep.',
  5,
  true,
  CURRENT_TIMESTAMP(3),
  CURRENT_TIMESTAMP(3)
FROM DUAL
WHERE NOT EXISTS (
  SELECT 1 FROM `section` WHERE `kind` = 'RUBRIK' AND `slug` = 'pemerintahan'
);
