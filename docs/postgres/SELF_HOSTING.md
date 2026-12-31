# Self-Hosting OmniGrow with PostgreSQL

When you deploy OmniGrow to your own infrastructure (VPS, Docker, RDS, Supabase, Neon, or Cloud SQL), you can initialize a full PostgreSQL database using the included schema and export script.

## 1. Apply the schema

```bash
export DATABASE_URL="postgres://user:pass@host:5432/omnigrow"
psql "$DATABASE_URL" -f docs/postgres/001_omnigrow_schema.sql
```

This creates:
- **Platform & workspace tables:** `platform_settings`, `tenants`, `workspaces` (`JSONB`), `users` (with server-only credential columns), `sector_templates` (`JSONB`), `audit_logs`
- **Whole-cents Customer Credits & Ledger tables:** `ledger_contacts`, `invoices`, `invoice_lines`, `payments`, `allocations`, `credit_notes`, `usage_charges`, `credit_packs`, `pack_redemptions`
- **Live balance view:** `invoice_balances`

All money columns use `BIGINT` whole cents with database-level `CHECK` constraints and per-tenant unique keys (`(tenant_id, external_key)` on `invoices` and `(tenant_id, idempotency_key)` on `payments`).

## 2. Export current local JSON data to SQL

```bash
node scripts/export-to-postgres-sql.mjs > /tmp/omnigrow_seed.sql
psql "$DATABASE_URL" -f /tmp/omnigrow_seed.sql
```

The script is idempotent (`ON CONFLICT ... DO UPDATE` / `DO NOTHING`), uses dollar-quoted literals, and excludes all API keys, webhook secrets, and authentication hashes.

## 3. Collection & table mapping

| Current source | PostgreSQL table |
| :--- | :--- |
| `data/saas-store.json` → `platformSettings` | `platform_settings` |
| `data/saas-store.json` → `tenants` | `tenants` |
| `data/saas-store.json` → `workspaces` | `workspaces` |
| `data/saas-store.json` → `users` | `users` |
| `data/saas-store.json` → `audit` | `audit_logs` |
| `data/sector-templates.json` → `templates` | `sector_templates` |
| Firestore `/ledgers/{id}/contacts` | `ledger_contacts` |
| Firestore `/ledgers/{id}/invoices` | `invoices` |
| Firestore `/ledgers/{id}/invoice_lines` | `invoice_lines` |
| Firestore `/ledgers/{id}/payments` | `payments` |
| Firestore `/ledgers/{id}/allocations` | `allocations` |
| Firestore `/ledgers/{id}/credit_notes` | `credit_notes` |
| Firestore `/ledgers/{id}/usage_charges` | `usage_charges` |
| Firestore `/ledgers/{id}/credit_packs` | `credit_packs` |
| Firestore `/ledgers/{id}/pack_redemptions` | `pack_redemptions` |

## 4. Production checklist
- Keep `DATABASE_URL`, payment gateway secrets, webhook secrets, and password hashes strictly in server environment variables or a secret manager.
- Use parameterized queries (`pg` / Drizzle / Prisma) in your Express API routes and scope every query by authenticated `tenant_id`.
- Add PostgreSQL Row-Level Security (RLS) policies on tenant-scoped tables if multiple tenants share one database role.
- Wrap invoice roll-ups, payment allocations, batch credit reconciliations, and session pack redemptions in `BEGIN ... COMMIT` transactions with `SELECT ... FOR UPDATE` on modified invoices and packs.
