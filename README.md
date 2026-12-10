# Capacity Connect

Capacity Connect is a role-based learning portal for the P15 Smart Education challenge. The Supabase-backed version uses Node.js 24 and plain HTML, CSS, and JavaScript. It has no package dependencies.

## Open the Supabase-backed preview

1. Install Node.js 24 if needed, extract the project ZIP, and open PowerShell in the extracted `capacity-connect` folder.
2. Create `.env.local` in the project folder. Set `CAPACITY_SUPABASE_URL` to your Supabase project URL and `CAPACITY_SUPABASE_PUBLISHABLE_KEY` to that project's publishable key. Git ignores this file.
3. Run `node start-supabase.mjs`. The terminal prints a short SQL statement and waits.
4. Open the Capacity Connect project in Supabase. Choose **SQL Editor**, open a new query, paste the statement, and click **Run**. This pairs your running preview with the project using a separate local key.
5. Return to PowerShell and press Enter. Open [http://127.0.0.1:4173](http://127.0.0.1:4173). Keep PowerShell open while you test.

Anyone can request Student or Teacher access from **Create an account**. An admin approves the request before sign-in. Choose the account's assigned role on the sign-in screen. Signed-in users can change their password under **My profile → Change password**. A password change signs out all existing sessions for that account.

The student catalog and library start empty. Sign in as Main Trainer and use **Create course** to publish a course or **Trainer library → Upload resource** to add a file. Sign out and sign in as the student to see the published content. Student progress, assessment attempts, and certificates belong to that student account.

## Course certificates

Teachers choose automatic issuance or teacher approval when publishing a course. Open an existing course and select **Certificate settings** to change the policy for future completions. **Certificate reviews** shows which students are waiting for approval and which certificates have been issued.

Students can open their credentials from **Certificates**, print them, or use the browser’s **Save as PDF** option. Certificates are private until the student enables a verification link. Anyone with the link can view the recipient, course, issuing teacher, and credential details. Disabling sharing invalidates the link.

## Run in a hosting environment

Configure these environment settings on the server:

- `CAPACITY_SUPABASE_URL` is the Supabase project URL.
- `CAPACITY_SUPABASE_PUBLISHABLE_KEY` is the project's publishable API key.
- `CAPACITY_SUPABASE_SECRET` is a 64-character lowercase hexadecimal server key. Store the raw key only in the hosting provider's secret settings. Its SHA-256 hash belongs in a named row in `capacity_private.workspace_host_keys`. For a new host, generate a fresh server key and register it using the SQL shape printed by the local preview command, with a distinct name.
- For a Node server, set `CAPACITY_ORIGIN` to the final HTTPS URL and configure `CAPACITY_HOST` and `PORT` for the reverse proxy or host.

Vercel serves the live app using `vercel.json`. Run `node server.mjs` on other Node hosts. For the original Sites preview, `node build-site.mjs` builds a Worker bundle and stages its hosting configuration from `deploy/sites-hosting.json`.

For a new Supabase project, apply the migrations in `supabase/migrations/` in order and insert a `capacity_private.workspace_configuration` row containing the SHA-256 hash of your server key before starting the app. The LMS stores bcrypt password hashes in the private schema and uses its own accounts.

The database stores profiles, sessions, courses, assessments, resource metadata, and file contents. Application tables are in a private schema. The server calls a fixed allowlist of database operations through a secret-protected function. `supabase/queries.json` maps each server query to a fixed operation in the migrations. When changing these queries, keep the mapping and the database function in sync with an additional migration.

## Offline development

Use `node server.mjs --demo` for an isolated local SQLite demo. To use SQLite with real local accounts, set `CAPACITY_ADMIN_EMAIL` and `CAPACITY_ADMIN_PASSWORD` and run `node server.mjs --live`. Its database and uploads use `data/live` unless you set `CAPACITY_DATA`.

