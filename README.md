# Gousia Masjid Shareef

React and Vite public site and administration panel, Express API and MongoDB ledger. Payments are collected externally. The application records receipts and allocations.

## Local development

Use Node 24, npm and a MongoDB replica set. A standalone MongoDB server cannot run the transactions. Use an isolated development database. From the workspace root in PowerShell:

```powershell
npm install
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

Put the generated value in backend/.env as JWT_SECRET. Set MONGODB_URI to a connection string with a named database. Set FRONTEND_URL to the exact browser origin including scheme and port. Keep the frontend API URL ending in /api/v1 without a trailing slash. The templates use localhost ports 5173 and 10000.

```powershell
npm run lint
npm run check
npm test
npm run build
```

The default tests run with Node's built-in TypeScript stripping. For the integration test set TEST_MONGODB_URI to an isolated test replica set. The test creates and drops a randomly named database. Use a separate test account with permission to do this. The GitHub workflow starts a disposable replica set. Commit the generated package-lock.json after verifying dependency resolution. Run npm ci for subsequent reproducible builds.

## First administrator

Set ADMIN_EMAIL and ADMIN_PASSWORD temporarily in backend/.env. Use a password manager to generate a unique password of at least 8 characters and at most 72 UTF-8 bytes. Keep the file private. Run from the workspace root after the build:

```powershell
npm run admin -w backend
```

Remove both variables immediately. The CLI inserts an administrator with bcrypt cost 12 and fails on an existing email. For production run this locally with the production Atlas URI and temporary network access. The service requires no administrator credentials at startup.

Start each command in a separate terminal:

```powershell
npm run dev -w backend
npm run dev -w frontend
```

Rebuild the backend after source edits. Open http://localhost:5173/login. The public dashboard is at /contributions and the admin panel is at /admin. Vite forwards /api and /health to the local backend on port 10000. GitHub Pages uses hash routes. Configure the Masjid details, HTTPS image, contact information and privacy settings before publishing.

## Ledger and operations

Calendar keys are YYYY-MM in Asia/Kolkata. Money uses integer paise. CSV exports use paise. A family owes from its joining month up to the month before its first inactive month. The archive action schedules a future cutoff. A fixed family rate overrides the site schedule. Site changes apply from a future month. The currency setting changes display units without conversion.

Reconcile from Monthly Contributions to persist missing obligations through the current month. Public requests project missing rows from the same schedule. Recording a payment also materializes obligations through the latest selected month. The unique family/month index and transactional family revision protect concurrent changes.

Payment dates describe cash received. Allocation months describe obligations settled. Empty selections pay the oldest unpaid obligations first and continue into future months up to 120 months ahead. Explicit selections restrict allocation to those months. Review the preview before confirmation. Excess remains as identifiable receipt credit. Reversal restores the allocated balances and removes the receipt from received totals and credit. To correct a transaction, reverse it with a reason and enter a replacement. Print from Payment History.

Exemptions apply to unpaid obligations and require a reason. The audit log records the administrator, timestamp, action and target. Archive retains historical debt. The profile shows the payment timeline, monthly balances and annual status grid.

Add a family with the head's name and phone number. The private ID combines both without whitespace. The public ID uses the GM sequence. New families join in the current Kolkata month and use the default rate. Import up to 100 families at a time using UTF-8 CSV. Required columns are head and phone. Optional columns include joined, name, address, notes, rate, consent and inactive. Example header:

```csv
head,joined,name,phone,address,notes,rate,consent,inactive
```

Leave rate blank for the site schedule. Preview before confirming. Public names require both site visibility and documented family consent. Keep exported files private.

## API

The service exposes GET /health and the following routes under /api/v1. JSON errors use an error string. Paginated responses contain items, total and page. Pages contain 20 items. Use the Authorization header with Bearer and the returned token for protected requests.

| Method | Path | Parameters |
| --- | --- | --- |
| GET | /public/settings | Site details and privacy |
| GET | /public/announcements | Currently published notices |
| GET | /public/contributions | month, q, status, page |
| GET | /public/contributions/summary | month |
| POST | /auth/login | email, password |
| GET | /auth/me | Current email |
| POST | /auth/logout | Empty object |
| POST | /auth/change-password | old, password |
| GET | /families | q, status, page, export=1 |
| POST | /families | Family fields |
| GET, PATCH | /families/:id | Profile or complete family fields including inactive |
| POST | /families/import | csv, confirm |
| GET | /dashboard, /reports, /contributions | month |
| POST | /contributions/reconcile | Empty object |
| POST | /contributions/exempt | id, month, reason |
| POST | /payments/preview | Payment payload |
| POST | /payments | Same payload plus preview |
| POST | /payments/:receipt/reverse | reason |
| GET | /payments | from, to, family, month, year, method, page |
| GET, POST | /announcements | title, description, category, publish, expiry, published, archived, optional id |
| GET, POST | /settings | name, description, address, contact, branding, image, currency, enabled, names, amounts, optional rate |
| GET | /audit | page |

Examples using a local API and an existing administrator token held in a shell variable:

```powershell
$api = 'http://localhost:10000/api/v1'
Invoke-RestMethod "$api/public/contributions?month=2026-03&status=Partial"
$headers = @{Authorization="Bearer $token"}
$body = @{head='Example family';joined='2026-01';consent=$false} | ConvertTo-Json
Invoke-RestMethod "$api/families" -Headers $headers -Method Post -ContentType application/json -Body $body
```

Payment example. Generate a new UUID for each distinct payment and reuse the key on retry. Send the preview hash returned by the preview endpoint with the final request.

```json
{"family":"GM-0001","date":"2026-03-12","amount":30000,"method":"Cash","months":["2026-01","2026-02"],"key":"68e48d44-9067-4bcd-be38-f35c66994ef2"}
```

## Atlas setup

1. Create a project and choose the free cluster. Create a dedicated database user with readWrite on the application database only.
2. Add the administrator's current IP temporarily. Add the outbound IP ranges for the Render service from its Connect panel. Restrict access to those ranges.
3. Copy the driver connection string, URL-encode the password and specify the database name. Use TLS and keep the URI in secret configuration.
4. Run the first-admin CLI and remove temporary network access. Check the indexes on family ID, family/month, receipt and payment key.

Free clusters have resource limits and require manual backup planning. [Atlas limitations](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/) · [Free cluster backups](https://www.mongodb.com/docs/atlas/backup/cloud-backup/free-cluster-backup/)

## Render

1. Initialize a Git repository, commit the reviewed source and lockfile and push to GitHub. Keep all environment files and archives outside Git.
2. Create a Render Blueprint from the repository. Choose the free service and enter MONGODB_URI and FRONTEND_URL. For GitHub Pages the origin is https://USERNAME.github.io without the repository path. The blueprint generates JWT_SECRET and sets the Node version. Render supplies PORT.
3. Check the build logs and the HTTPS /health endpoint. Confirm the Atlas network settings if startup fails.
4. Confirm that the API responds to the intended origin and that unauthenticated requests to /api/v1/families receive 401.

Render free services sleep after 15 minutes of inactivity. Cold starts can take roughly a minute. The frontend retries reads and offers manual retry. The 750 monthly instance hours are shared across the workspace. Review usage and spending limits. [Render free services](https://render.com/docs/free)

## GitHub Pages

1. Enable GitHub Actions as the Pages source in repository settings. Use a public repository for free Pages hosting.
2. Set the repository Actions variable VITE_API_BASE_URL to https://YOUR-SERVICE.onrender.com/api/v1. This value is public.
3. Push to main or run the workflow manually on main. The workflow checks lint, types, tests and builds before publishing frontend/dist.
4. Visit https://USERNAME.github.io/REPOSITORY/#/contributions and refresh. Verify login, family registration, a payment preview and receipt printing in a separate test environment.
5. For a custom domain, configure Pages DNS and HTTPS and update FRONTEND_URL to the exact new origin. The relative Vite base and hash routes work under either path.

[GitHub Pages workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) · [Vite static deployment](https://vite.dev/guide/static-deploy.html)

## Backup and restore

Install MongoDB Database Tools. Pause writes and export the application database to an encrypted location outside the repository. Use an interactive password prompt or a private tools configuration file. Avoid secrets in shell history. Example commands with the Atlas host and username substituted:

```text
mongodump --uri=mongodb+srv://CLUSTER_HOST --username=BACKUP_USER --db=gausia --archive=gausia.archive --gzip
mongorestore --uri=mongodb+srv://CLUSTER_HOST --username=RESTORE_USER --archive=gausia.archive --gzip --nsFrom="gausia.*" --nsTo="gausia_restore.*"
```

Restore to an empty isolated database. Compare family and receipt counts, indexes, outstanding totals and sampled allocations. Switch the service URI only after verification. Rotate JWT_SECRET after recovery and revoke temporary access. Test restores periodically.

## Security and verification limits

The browser keeps the 30-minute JWT in memory. Refreshing requires another login. Logout and password changes invalidate all sessions for that administrator. The API uses explicit bearer headers without cookies, origin restrictions, Helmet, bounded JSON bodies and rate limits. Rate limits reset on process restart. Public names and amounts can be disabled independently. The public API and UI require review before sharing family data.

The administrative reports load ledger data in memory and are intended for a small community. Credit is tracked but requires a reversal and replacement to reallocate. The payment preview must be renewed after a balance change. The production build, dependency compatibility, browser behavior and database integration require verification in a network-enabled environment before deployment.
