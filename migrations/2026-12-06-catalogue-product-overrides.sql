-- Catalogue Studio forward-only migration proposal.
-- Apply only after explicit owner approval. This file is not run automatically.
CREATE TABLE IF NOT EXISTS catalogue_product_overrides (
  product_id VARCHAR(191) NOT NULL,
  override_json LONGTEXT NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  updated_by VARCHAR(191) NULL,
  PRIMARY KEY (product_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
