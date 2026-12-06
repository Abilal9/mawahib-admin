# APD environment preparation

Date: 2026-12-06  
Scope: repository configuration only. No DNS, hosting, or Pages project changes.

## Current staging destination

| Item | Value |
|---|---|
| Public origin | `https://admin.mawahib.io` |
| Workflow | `.github/workflows/pages.yml` on `main` → `gh-pages` |
| Staff Auth project | `rjqazivpwvhztgfbqjkq` (`VITE_SUPABASE_URL`) |
| API | `https://mawahib-backend-production.up.railway.app/api/v1` |
| Label | `VITE_APP_ENV=staging` |

Browser config is public. Database URLs, service-role keys, and Nest secrets must never enter `VITE_*` or the Pages build.

## Logical app environment

| `VITE_APP_ENV` | Behavior |
|---|---|
| unset / `staging` | Current shared stack. Localhost allowed for local Vite. |
| `production` | Fail closed via `scripts/assert-portal-env.mjs`: non-localhost staff URL + API, publishable key required, known staging staff/API fingerprints refused. |

`npm run build` runs the assert script before TypeScript and Vite.

## Proposed production APD (not applied)

- Separate Pages project or branch publish target, for example a future `admin-prod.mawahib.io` / `admin.mawahib.app` hostname.
- Distinct staff Auth project (or explicit owner-approved shared staff Auth with membership isolation).
- Distinct production API base URL and CORS origin on the API.
- Do not rename `admin.mawahib.io` as isolation. Do not change DNS in this batch.

## Verification

```bash
npm run check:portal-env
VITE_APP_ENV=staging npm run build   # with local or CI public values
```

Staff issuer checks remain on the Nest API (`STAFF_SUPABASE_*` + membership). The portal only ships the staff publishable URL/key and API base.
