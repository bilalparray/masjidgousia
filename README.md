# Gousia Masjid Shareef

A community website for checking monthly family contributions. Administrators register families and record payments collected outside the website. The public list shows each family head's name and payment status. Phone numbers are restricted to administrators.

The frontend uses React, TypeScript and Vite. The API uses Express, Mongoose and MongoDB. The landing page works independently of the API.

## Run locally

Use Node.js 24 and npm. From the repository root, install dependencies and start the frontend alone:

```powershell
npm ci
npm run dev -w frontend
```

Open [localhost:5173](http://localhost:5173/). The homepage and About section load without MongoDB. The payment section offers a retry when the API is unavailable.

For the full application, stop the frontend with Ctrl+C. Create the backend environment file once and generate a private JWT secret:

```powershell
Copy-Item backend/.env.example backend/.env
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
notepad backend/.env
```

Set JWT_SECRET to the generated value and MONGODB_URI to the Atlas connection string with the database name. Keep FRONTEND_URL=http://localhost:5173 and PORT=10000 for local development. If your network refuses Atlas SRV lookups, set ATLAS_DNS_SERVER to a trusted DNS resolver. Never commit environment files.

```powershell
npm run dev
```

This starts both services or reuses running instances. The backend runs TypeScript directly. Vite forwards /api and /health to port 10000.

- [Home](http://localhost:5173/)
- [Payments](http://localhost:5173/payments)
- [Admin login](http://localhost:5173/login)
- [Admin panel](http://localhost:5173/admin)
- [Health check](http://localhost:5173/health)

## Create or reset an administrator

Run the backend build from the repository root, then add ADMIN_EMAIL and ADMIN_PASSWORD temporarily to backend/.env. Use a unique password of at least eight characters and at most 72 UTF-8 bytes. Enclose the value in double quotes. An unquoted # starts a comment and truncates the password.

```powershell
npm run build -w backend
npm run admin -w backend
```

For an existing account use the same email and run the reset command instead:

```powershell
npm run reset-admin -w backend
```

The reset command verifies the stored password and tests login through localhost:5173 when the services are running. Clear both temporary variables after setup. The application stores bcrypt hashes and invalidates existing sessions on reset.

## Monthly payments

1. Open the admin panel and select **Add family**. Enter the family head's name and phone number. The joining month defaults to the current month in Asia/Kolkata.
2. Choose a month and search by name or phone. Filter by All, Paid or Pending. Both lists show 10 records per page.
3. Select **Mark paid** to settle the remaining balance for the selected month.
4. For a custom amount, select **Record payment**, enter the amount and choose **Calculate months**. Review the allocation and confirm. At ₹200 per month, ₹1,200 covers six full months when there are no partial balances or rate changes.
5. Use **Settings** to update the default rate from a future month, control public amounts and dashboard availability, or change your password.

Use **Edit** on a family row to change the head's name or phone number. This updates the private ID and retains linked payments. **Delete** permanently removes a family without payments or exemptions after confirmation. For families with history, **Archive** ends obligations after the current month or the last saved month, whichever is later.

Automatic allocation starts with the oldest eligible unpaid balance and continues up to 120 months ahead. Excess stays as unapplied credit. The API stores money in integer paise, so 20000 represents ₹200. Monthly amounts already saved remain fixed. The public total received is based on payment dates, including advances. Individual statuses reflect allocations for the selected month.

The public table displays full family head names. Search uses names only. An administrator can view phone numbers. Private family IDs combine the name and phone without whitespace and must stay out of public responses.

## Verification

```powershell
npm run lint
npm run check
npm test
npm run build
```

Node runs the ledger tests directly from TypeScript. The integration test requires TEST_MONGODB_URI pointing to an isolated replica set. It creates and drops a randomly named test database. GitHub Actions runs this test against a disposable MongoDB container. Without the variable the integration test is skipped.

## API

The service exposes GET /health and the following routes under /api/v1. JSON errors use an error string. Paginated responses contain items, total and page. Payment lists contain 10 items per page. Responses include pageSize. Use the returned bearer token for protected requests. The browser can also use a remembered session cookie. The API includes reporting, CSV import, exemptions and reversals beyond the simplified monthly payment interface.

| Method | Path | Parameters |
| --- | --- | --- |
| GET | /public/settings | Site details and privacy |
| GET | /public/announcements | Currently published notices |
| GET | /public/contributions | month, q, status, page |
| GET | /public/contributions/summary | month |
| POST | /auth/login | email, password, optional remember |
| GET | /auth/me | Current email |
| POST | /auth/logout | Empty object |
| POST | /auth/change-password | old, password |
| GET | /families | q, status, page, export=1 |
| POST | /families | head, phone |
| GET, PATCH | /families/:id | Profile or complete family fields including inactive |
| POST | /families/import | csv, confirm |
| GET | /monthly | month, q, status (All, Paid, Pending), page |
| POST | /families/:id/rate | month, amount in paise |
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
$body = @{head='Example family';phone='9876543210'} | ConvertTo-Json
Invoke-RestMethod "$api/families" -Headers $headers -Method Post -ContentType application/json -Body $body
```

Payment example. Generate a new UUID for each distinct payment and reuse the key on retry. Send the preview hash returned by the preview endpoint with the final request.

```json
{"family":"Examplefamily9876543210","date":"2026-03-12","amount":30000,"method":"Cash","months":["2026-01","2026-02"],"key":"68e48d44-9067-4bcd-be38-f35c66994ef2"}
```

## Atlas setup

1. Create a project and choose the free cluster. Create a dedicated database user with readWrite on the application database only.
2. Add the administrator's current IP temporarily. Add the outbound IP ranges for the Render service from its Connect panel. Restrict access to those ranges.
3. Copy the driver connection string, URL-encode the password and specify the database name GousiaMasjidShareef. Use TLS and keep the URI in secret configuration.
4. Run the first-admin CLI and remove temporary network access. Check the indexes on family ID, family/month, receipt and payment key.

Free clusters have resource limits and require manual backup planning. [Atlas limitations](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/) · [Free cluster backups](https://www.mongodb.com/docs/atlas/backup/cloud-backup/free-cluster-backup/)

## Render

1. Initialize a Git repository, commit the reviewed source and lockfile and push to GitHub. Keep all environment files and archives outside Git.
2. Create a Render Blueprint from the repository. Choose the free service and enter MONGODB_URI and FRONTEND_URL. For GitHub Pages the origin is https://bilalparray.github.io without the repository path. The blueprint generates JWT_SECRET and sets the Node version. Render supplies PORT.
3. Check the build logs and the HTTPS /health endpoint. Confirm the Atlas network settings if startup fails.
4. Confirm that the API responds to the intended origin and that unauthenticated requests to /api/v1/families receive 401.

Render free services sleep after 15 minutes of inactivity. Cold starts can take roughly a minute. The frontend retries reads and offers manual retry. The 750 monthly instance hours are shared across the workspace. Review usage and spending limits. [Render free services](https://render.com/docs/free)

## GitHub Pages

To serve both the Render static site and GitHub Pages, set the Render **backend** environment variable to `FRONTEND_URL=https://masjidgousia.onrender.com,https://bilalparray.github.io`. Use exact origins without paths or trailing slashes. Set the GitHub Actions variable `VITE_API_BASE_URL` to the same API URL used by the Render static site, including `/api/v1`. Redeploy the backend and rerun the frontend workflow.

1. Open [Pages settings](https://github.com/bilalparray/masjidgousia/settings/pages) and select **GitHub Actions** as the source. GitHub Free requires a public repository for Pages.
2. Push to main or run **Verify and deploy** from [Actions](https://github.com/bilalparray/masjidgousia/actions). The workflow checks frontend types and builds before deploying frontend/dist. **Verify backend** runs lint and database tests independently.
3. Open [the homepage](https://bilalparray.github.io/masjidgousia/). The static site can deploy before the backend. Until the API is configured, payment records and login are unavailable.
4. After deploying Render, add the repository variable VITE_API_BASE_URL under **Settings → Secrets and variables → Actions → Variables**. Use the public HTTPS service URL ending in /api/v1. Rerun the workflow because Vite embeds this URL during the build.
5. Check [payments](https://bilalparray.github.io/masjidgousia/#/payments) and [admin login](https://bilalparray.github.io/masjidgousia/#/login). Hash routes support refreshing pages on static hosting. For a custom domain update FRONTEND_URL in Render to the new origin.

[GitHub Pages workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) · [Vite static deployment](https://vite.dev/guide/static-deploy.html)
## Backup and restore

Install MongoDB Database Tools. Pause writes and export the application database to an encrypted location outside the repository. Use an interactive password prompt or a private tools configuration file. Avoid secrets in shell history. Example commands with the Atlas host and username substituted:

```text
mongodump --uri=mongodb+srv://CLUSTER_HOST --username=BACKUP_USER --db=GousiaMasjidShareef --archive=gausia.archive --gzip
mongorestore --uri=mongodb+srv://CLUSTER_HOST --username=RESTORE_USER --archive=gausia.archive --gzip --nsFrom="GousiaMasjidShareef.*" --nsTo="gausia_restore.*"
```

Restore to an empty isolated database. Compare family and receipt counts, indexes, outstanding totals and sampled allocations. Switch the service URI only after verification. Rotate JWT_SECRET after recovery and revoke temporary access. Test restores periodically.

## Sessions and privacy

By default, the browser holds a 30-minute bearer token in memory. **Remember me** uses a seven-day HttpOnly cookie. Logout and password changes invalidate previous sessions. Browsers that block cross-site cookies may require a fresh login when GitHub Pages and Render use separate domains.

Keep the database URI, administrator credentials and JWT signing key out of Git and frontend variables. The public payment list exposes family head names and payment status. The dashboard and displayed amounts can be disabled in Settings. The API uses origin checks, bounded request bodies and rate limits.
