-- OmniGrow Self-Hosting PostgreSQL Schema (Migration 001)
-- Compatible with PostgreSQL 14+ (Docker, VPS, RDS, Supabase, Neon, Cloud SQL).
--
-- Core invariants:
--   * All money is stored as BIGINT whole cents (never FLOAT/DOUBLE).
--   * Per-tenant idempotency via UNIQUE (tenant_id, external_key) and
--     UNIQUE (tenant_id, idempotency_key).
--   * Financial history tables use ON DELETE RESTRICT to prevent orphaned records.
--   * String IDs preserve existing OmniGrow IDs (ten_*, usr_*, tpl_*, aud_*, inv_*, pay_*).

BEGIN;

-- ---------------------------------------------------------------------------
-- Shared trigger helper for updated_at timestamps
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ---------------------------------------------------------------------------
-- 1. Platform & SaaS Core (migrated from data/saas-store.json & sector-templates.json)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS platform_settings (
  id                  TEXT PRIMARY KEY,
  platform_name       VARCHAR(120) NOT NULL,
  support_email       VARCHAR(160) NOT NULL DEFAULT '',
  support_whatsapp    VARCHAR(40)  NOT NULL DEFAULT '',
  default_country     CHAR(2)      NOT NULL DEFAULT 'ZA',
  default_trial_days  INTEGER      NOT NULL DEFAULT 14 CHECK (default_trial_days >= 0),
  allow_self_signup   BOOLEAN      NOT NULL DEFAULT TRUE,
  maintenance_banner  VARCHAR(400) NOT NULL DEFAULT '',
  default_dam_plan    VARCHAR(60)  NOT NULL DEFAULT 'starter_500mb',
  updated_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tenants (
  id                TEXT PRIMARY KEY,
  slug              VARCHAR(120)  NOT NULL UNIQUE,
  business_name     VARCHAR(160)  NOT NULL,
  sector            VARCHAR(40)   NOT NULL,
  country           CHAR(2)       NOT NULL DEFAULT 'ZA',
  plan              VARCHAR(40)   NOT NULL DEFAULT 'free',
  status            VARCHAR(40)   NOT NULL DEFAULT 'active',
  owner_name        VARCHAR(160)  NOT NULL DEFAULT '',
  owner_email       VARCHAR(160)  NOT NULL DEFAULT '',
  whatsapp_number   VARCHAR(40)   NOT NULL DEFAULT '',
  domain            VARCHAR(160)  NOT NULL DEFAULT '',
  estimated_size    VARCHAR(60)   NOT NULL DEFAULT '',
  dam_storage_plan  VARCHAR(60)   NOT NULL DEFAULT 'starter_500mb',
  pilot_ends_at     VARCHAR(40),
  chair_count       INTEGER CHECK (chair_count IS NULL OR chair_count >= 0),
  suspended_reason  VARCHAR(240),
  notes             VARCHAR(1000) NOT NULL DEFAULT '',
  created_at        TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tenants_status_sector ON tenants (status, sector);

DROP TRIGGER IF EXISTS trg_tenants_updated_at ON tenants;
CREATE TRIGGER trg_tenants_updated_at
  BEFORE UPDATE ON tenants
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS workspaces (
  tenant_id       TEXT PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  business_name   VARCHAR(160) NOT NULL,
  sector          VARCHAR(40)  NOT NULL,
  country         CHAR(2)      NOT NULL DEFAULT 'ZA',
  schema_version  INTEGER      NOT NULL DEFAULT 1 CHECK (schema_version >= 1),
  payload         JSONB        NOT NULL DEFAULT '{}'::jsonb,
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workspaces_payload_gin ON workspaces USING GIN (payload);

DROP TRIGGER IF EXISTS trg_workspaces_updated_at ON workspaces;
CREATE TRIGGER trg_workspaces_updated_at
  BEFORE UPDATE ON workspaces
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS users (
  id             TEXT PRIMARY KEY,
  tenant_id      TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name           VARCHAR(160) NOT NULL,
  email          VARCHAR(160) NOT NULL,
  role           VARCHAR(40)  NOT NULL DEFAULT 'staff',
  status         VARCHAR(20)  NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  -- Server-only credential columns (never exposed to clients or exported by default)
  password_hash  TEXT,
  password_salt  TEXT,
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, email)
);

CREATE INDEX IF NOT EXISTS idx_users_tenant_role ON users (tenant_id, role);

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS sector_templates (
  id                  TEXT PRIMARY KEY,
  slug                VARCHAR(120)  NOT NULL UNIQUE,
  name                VARCHAR(160)  NOT NULL,
  category            VARCHAR(60)   NOT NULL,
  tagline             VARCHAR(240)  NOT NULL DEFAULT '',
  description         VARCHAR(1000) NOT NULL DEFAULT '',
  base_sector         VARCHAR(40)   NOT NULL,
  enabled             BOOLEAN       NOT NULL DEFAULT TRUE,
  is_built_in         BOOLEAN       NOT NULL DEFAULT FALSE,
  terminology         JSONB         NOT NULL DEFAULT '{}'::jsonb,
  reservation_config  JSONB         NOT NULL DEFAULT '{}'::jsonb,
  billing_config      JSONB         NOT NULL DEFAULT '{}'::jsonb,
  enabled_modules     JSONB         NOT NULL DEFAULT '{}'::jsonb,
  roles               JSONB         NOT NULL DEFAULT '[]'::jsonb,
  wizard_steps        JSONB         NOT NULL DEFAULT '[]'::jsonb,
  created_at          TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_sector_templates_updated_at ON sector_templates;
CREATE TRIGGER trg_sector_templates_updated_at
  BEFORE UPDATE ON sector_templates
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS audit_logs (
  id                  TEXT PRIMARY KEY,
  event_timestamp     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  actor_email         VARCHAR(160) NOT NULL DEFAULT '',
  actor_role          VARCHAR(40)  NOT NULL DEFAULT '',
  action              VARCHAR(120) NOT NULL,
  target_tenant_id    TEXT,
  target_tenant_name  VARCHAR(160) NOT NULL DEFAULT '',
  detail              VARCHAR(600) NOT NULL DEFAULT '',
  created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_ts ON audit_logs (target_tenant_id, event_timestamp DESC);

-- ---------------------------------------------------------------------------
-- 2. Customer Credits & Whole-Cents Billing Ledger
--    Matches the tenant-isolated integer-cents design:
--      contacts, invoices, invoice_lines, payments, allocations,
--      credit_notes, usage_charges, credit_packs, pack_redemptions
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ledger_contacts (
  id            TEXT PRIMARY KEY,
  tenant_id     TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  name          VARCHAR(160) NOT NULL,
  phone         VARCHAR(40)  NOT NULL DEFAULT '',
  email         VARCHAR(160) NOT NULL DEFAULT '',
  source_type   VARCHAR(20)  NOT NULL CHECK (source_type IN ('customer', 'client', 'learner')),
  external_ref  VARCHAR(120) NOT NULL DEFAULT '',
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ledger_contacts_tenant ON ledger_contacts (tenant_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_ledger_contacts_ext_ref
  ON ledger_contacts (tenant_id, external_ref)
  WHERE external_ref <> '';

DROP TRIGGER IF EXISTS trg_ledger_contacts_updated_at ON ledger_contacts;
CREATE TRIGGER trg_ledger_contacts_updated_at
  BEFORE UPDATE ON ledger_contacts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS invoices (
  id              TEXT PRIMARY KEY,
  tenant_id       TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  contact_id      TEXT NOT NULL REFERENCES ledger_contacts(id) ON DELETE RESTRICT,
  external_key    VARCHAR(120) NOT NULL,
  invoice_number  VARCHAR(60)  NOT NULL,
  currency        CHAR(3)      NOT NULL CHECK (currency IN ('ZAR', 'UGX', 'USD', 'GBP', 'EUR')),
  total_cents     BIGINT       NOT NULL CHECK (total_cents >= 0),
  due_date        DATE         NOT NULL,
  status          VARCHAR(20)  NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'partial', 'paid', 'credited', 'void')),
  notes           VARCHAR(500) NOT NULL DEFAULT '',
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, external_key)
);

CREATE INDEX IF NOT EXISTS idx_invoices_tenant_contact_due
  ON invoices (tenant_id, contact_id, due_date ASC);
CREATE INDEX IF NOT EXISTS idx_invoices_tenant_status_due
  ON invoices (tenant_id, status, due_date ASC);

DROP TRIGGER IF EXISTS trg_invoices_updated_at ON invoices;
CREATE TRIGGER trg_invoices_updated_at
  BEFORE UPDATE ON invoices
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS usage_charges (
  id                 TEXT PRIMARY KEY,
  tenant_id          TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  contact_id         TEXT NOT NULL REFERENCES ledger_contacts(id) ON DELETE RESTRICT,
  service_name       VARCHAR(120) NOT NULL,
  description        VARCHAR(240) NOT NULL,
  qty                INTEGER      NOT NULL CHECK (qty >= 1),
  unit_amount_cents  BIGINT       NOT NULL CHECK (unit_amount_cents >= 0),
  amount_cents       BIGINT       NOT NULL CHECK (amount_cents >= 0 AND amount_cents = qty * unit_amount_cents),
  currency           CHAR(3)      NOT NULL CHECK (currency IN ('ZAR', 'UGX', 'USD', 'GBP', 'EUR')),
  occurred_at        DATE         NOT NULL,
  status             VARCHAR(24)  NOT NULL DEFAULT 'unbilled'
                     CHECK (status IN ('unbilled', 'invoiced', 'covered_by_pack', 'waived')),
  invoice_id         TEXT REFERENCES invoices(id) ON DELETE RESTRICT,
  pack_id            TEXT,
  created_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_usage_charges_unbilled
  ON usage_charges (tenant_id, contact_id, status)
  WHERE status = 'unbilled';

DROP TRIGGER IF EXISTS trg_usage_charges_updated_at ON usage_charges;
CREATE TRIGGER trg_usage_charges_updated_at
  BEFORE UPDATE ON usage_charges
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS invoice_lines (
  id                 TEXT PRIMARY KEY,
  invoice_id         TEXT NOT NULL REFERENCES invoices(id) ON DELETE RESTRICT,
  description        VARCHAR(240) NOT NULL,
  qty                INTEGER      NOT NULL CHECK (qty >= 1),
  unit_amount_cents  BIGINT       NOT NULL CHECK (unit_amount_cents >= 0),
  amount_cents       BIGINT       NOT NULL CHECK (amount_cents >= 0 AND amount_cents = qty * unit_amount_cents),
  usage_charge_id    TEXT REFERENCES usage_charges(id) ON DELETE RESTRICT,
  created_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_invoice_lines_invoice ON invoice_lines (invoice_id);

CREATE TABLE IF NOT EXISTS payments (
  id               TEXT PRIMARY KEY,
  tenant_id        TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  contact_id       TEXT NOT NULL REFERENCES ledger_contacts(id) ON DELETE RESTRICT,
  idempotency_key  VARCHAR(120) NOT NULL,
  method           VARCHAR(30)  NOT NULL
                   CHECK (method IN ('cash', 'eft', 'card', 'mobile_money', 'bank_transfer', 'online_link', 'credit_pack')),
  currency         CHAR(3)      NOT NULL CHECK (currency IN ('ZAR', 'UGX', 'USD', 'GBP', 'EUR')),
  amount_cents     BIGINT       NOT NULL CHECK (amount_cents > 0),
  reference        VARCHAR(120) NOT NULL DEFAULT '',
  received_date    DATE         NOT NULL,
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_payments_tenant_contact_date
  ON payments (tenant_id, contact_id, received_date ASC);

CREATE TABLE IF NOT EXISTS allocations (
  id            TEXT PRIMARY KEY,
  payment_id    TEXT NOT NULL REFERENCES payments(id) ON DELETE RESTRICT,
  invoice_id    TEXT NOT NULL REFERENCES invoices(id) ON DELETE RESTRICT,
  amount_cents  BIGINT NOT NULL CHECK (amount_cents > 0),
  mode          VARCHAR(16) NOT NULL CHECK (mode IN ('fifo', 'manual')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_allocations_payment ON allocations (payment_id);
CREATE INDEX IF NOT EXISTS idx_allocations_invoice ON allocations (invoice_id);

CREATE TABLE IF NOT EXISTS credit_notes (
  id             TEXT PRIMARY KEY,
  invoice_id     TEXT NOT NULL REFERENCES invoices(id) ON DELETE RESTRICT,
  credit_number  VARCHAR(60)  NOT NULL,
  amount_cents   BIGINT       NOT NULL CHECK (amount_cents > 0),
  reason         VARCHAR(240) NOT NULL,
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_credit_notes_invoice ON credit_notes (invoice_id);

CREATE TABLE IF NOT EXISTS credit_packs (
  id                  TEXT PRIMARY KEY,
  tenant_id           TEXT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  contact_id          TEXT NOT NULL REFERENCES ledger_contacts(id) ON DELETE RESTRICT,
  service_name        VARCHAR(120) NOT NULL,
  pack_label          VARCHAR(120) NOT NULL,
  total_sessions      INTEGER      NOT NULL CHECK (total_sessions >= 1),
  remaining_sessions  INTEGER      NOT NULL CHECK (remaining_sessions >= 0 AND remaining_sessions <= total_sessions),
  price_cents         BIGINT       NOT NULL CHECK (price_cents >= 0),
  currency            CHAR(3)      NOT NULL CHECK (currency IN ('ZAR', 'UGX', 'USD', 'GBP', 'EUR')),
  expires_at          DATE,
  status              VARCHAR(20)  NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'exhausted', 'expired')),
  created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_credit_packs_active_expiry
  ON credit_packs (tenant_id, status, expires_at);

DROP TRIGGER IF EXISTS trg_credit_packs_updated_at ON credit_packs;
CREATE TRIGGER trg_credit_packs_updated_at
  BEFORE UPDATE ON credit_packs
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

ALTER TABLE usage_charges
  DROP CONSTRAINT IF EXISTS fk_usage_charges_pack;
ALTER TABLE usage_charges
  ADD CONSTRAINT fk_usage_charges_pack
  FOREIGN KEY (pack_id) REFERENCES credit_packs(id) ON DELETE RESTRICT;

CREATE TABLE IF NOT EXISTS pack_redemptions (
  id               TEXT PRIMARY KEY,
  pack_id          TEXT NOT NULL REFERENCES credit_packs(id) ON DELETE RESTRICT,
  contact_id       TEXT NOT NULL REFERENCES ledger_contacts(id) ON DELETE RESTRICT,
  service_name     VARCHAR(120) NOT NULL,
  sessions_used    INTEGER      NOT NULL CHECK (sessions_used >= 1),
  note             VARCHAR(240) NOT NULL DEFAULT '',
  usage_charge_id  TEXT REFERENCES usage_charges(id) ON DELETE RESTRICT,
  redeemed_at      DATE         NOT NULL,
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pack_redemptions_pack ON pack_redemptions (pack_id);

-- ---------------------------------------------------------------------------
-- 3. Convenience View: Live Whole-Cents Invoice Balances
-- ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW invoice_balances AS
SELECT
  i.id AS invoice_id,
  i.tenant_id,
  i.contact_id,
  i.invoice_number,
  i.external_key,
  i.currency,
  i.total_cents,
  i.due_date,
  i.status,
  COALESCE(a.allocated_cents, 0)::BIGINT AS allocated_cents,
  COALESCE(c.credited_cents, 0)::BIGINT  AS credited_cents,
  GREATEST(0, i.total_cents - COALESCE(a.allocated_cents, 0) - COALESCE(c.credited_cents, 0))::BIGINT AS balance_due_cents
FROM invoices i
LEFT JOIN (
  SELECT invoice_id, SUM(amount_cents) AS allocated_cents
  FROM allocations
  GROUP BY invoice_id
) a ON a.invoice_id = i.id
LEFT JOIN (
  SELECT invoice_id, SUM(amount_cents) AS credited_cents
  FROM credit_notes
  GROUP BY invoice_id
) c ON c.invoice_id = i.id;

COMMIT;
