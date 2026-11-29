# Al Haseeb Electric Store - Supabase API guide

Everything reads and writes one table: `public.synced_records` (`table_name`, `record_key`, `data` JSONB, `row_hash`, `device_id`, `updated_at`, `deleted`).
The **PC sync agent** keeps it in step with Access; the **web server** (this project) is the only thing that holds the Supabase service-role key.

```
Access .accdb <-> PC sync agent <-> Supabase synced_records <-> Express API (Vercel) <-> React app / Flutter app
```

Machine-readable docs: `docs/openapi.json` (also live at `GET /api/openapi.json`), `docs/al-haseeb.postman_collection.json`, `docs/api.http`.
Regenerate after editing `scripts/generate-api-docs.mjs`: `npm run docs:api`.

## Authentication
`POST /api/auth/login {username,password}` returns `token`. Send `Authorization: Bearer <token>` (browsers also get an HttpOnly cookie). Errors are `{ "success": false, "message": "..." }`.

## What was added

| Group | Endpoints | Who |
|---|---|---|
| Flutter aliases | `GET /api/metrics`, `GET /api/products`, `GET /api/config`, `PATCH /api/orders/:id/review` | same as the originals |
| Raw Access tables | `GET /api/supabase/tables` - list tables/columns<br>`GET /api/supabase/tables/:table` - rows (`limit offset search filter sort since`)<br>`GET /api/supabase/tables/:table/:key`<br>`POST` / `PATCH` / `DELETE` | read: per-table permission; write: admin only |
| Al Haseeb data | `GET /api/access/products` `customers` `suppliers` `sales` `sales/:invNo` `purchases` `purchases/:id` `expenses` `summary` | existing permission flags |
| Sync | `GET /api/supabase/overview` `GET /api/supabase/agent` `POST /api/supabase/sync/refresh` `POST /api/supabase/sync/push-products` | admin |

### Table query examples
```
GET /api/supabase/tables/Pro?search=cable&filter=Type:eq:Cables&sort=Sale:desc&limit=20
GET /api/supabase/tables/SInv?filter=Date:gte:2026-11-01&filter=Date:lte:2026-11-30T23:59:59
GET /api/supabase/tables/Pro?filter=Pro_Code:in:1|2|3
GET /api/supabase/tables/Pro?since=2026-11-29T00:00:00Z          # changed since
```
Filter operators: `eq neq gt gte lt lte like in`. Range operators work on text/date columns; numeric and boolean columns support `eq neq in` only (a range on a number would compare as text).

### Writing (admin)
```
PATCH /api/supabase/tables/Pro/12     { "data": { "Sale": 1850 } }
POST  /api/supabase/tables/Pricing    { "data": { "Pro_Code": 7, "Purchase_Price": 10, "Sale_Price": 12 } }
```
The row is stored with `device_id = ALHASEEB_WEB`; the PC agent applies it to Access on its next cycle (default 60 s). Rules:

* Only tables in `MIRROR_WRITABLE_TABLES` (default `Pro,Stock,Pricing,Company,Store`).
* **No creates on AutoNumber tables** (`Pro`, `Stock`, `Customer`, ...): Access would assign a different ID than the mirror row. Create those in Access.
* `PATCH` is compare-and-set: `409` if the row changed after it was read.
* Dates are local time without time zone: `2026-11-29` or `2026-11-29T14:30:00`.
* `DELETE` needs `MIRROR_ALLOW_DELETE=true`; rows are tombstoned (`deleted=true`), never removed.

### Security rules baked in
* `Fees` (Access logins + plaintext passwords) is never served by any endpoint.
* Tables without an explicit permission group (Employee, Terms, clinic tables) are admin-only.
* The service-role key stays on the server. Consider `supabase/hardening.sql` to remove the public anon policies.

## Keeping the schema in sync
When the Access schema changes, copy the agent's new `schema_metadata.json` to `scripts/schema_metadata.source.json` and run `npm run schema:access`.

## Testing
* `npm run test:api` - 31 end-to-end tests against an offline mock of Supabase (`scripts/mock-supabase.mjs`).
* `npm run smoke:live` - read-only check that **your** Supabase project accepts every query shape the API uses.
* `npm run mock:supabase` - run the app offline against demo data.

## Optional: agent heartbeat
Copy `agent_patch/supabase_client.py` and `agent_patch/main.py` over the agent's files and restart it. The agent then writes one row per PC to `__agent_heartbeat__`, which powers `GET /api/supabase/agent` (online, Access reachable, last error).
