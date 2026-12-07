# Capacity Connect

Capacity Connect is a role-based learning portal for the P15 Smart Education challenge. The Supabase-backed version uses Node.js 24 and plain HTML, CSS, and JavaScript. It has no package dependencies.

## Open the Supabase-backed preview

1. Install Node.js 24 if needed, extract the project ZIP, and open PowerShell in the extracted `capacity-connect` folder.
2. Create a file named `.env.local` in the project folder. Add `CAPACITY_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY`, using the publishable key from **Supabase → Settings → API Keys**. The file is ignored by Git. You can also add `CAPACITY_SUPABASE_URL` if using a different project.
3. Run `node start-supabase.mjs`. The terminal prints a short SQL statement and waits.
4. Open the Capacity Connect project in Supabase. Choose **SQL Editor**, open a new query, paste the statement, and click **Run**. This pairs your running preview with the project using a separate local key.
5. Return to PowerShell and press Enter. Open [http://127.0.0.1:4173](http://127.0.0.1:4173). Keep PowerShell open while you test.

The supplied Admin, Trainer, and Trainee test accounts are already approved. Anyone can request Trainee or Trainer access from **Create an account**. An admin approves the request before sign-in. Choose the account's assigned role on the sign-in screen. The server checks that role and scopes each account's data.

The student catalog and library start empty. Sign in as Main Trainer and use **Create course** to publish a course or **Trainer library → Upload resource** to add a file. Sign out and sign in as the student to see the published content. Student progress, assessment attempts, and certificates belong to that student account.

## Run in a hosting environment

Configure these environment settings on the server:

- `CAPACITY_SUPABASE_URL` is the Supabase project URL.
- `CAPACITY_SUPABASE_PUBLISHABLE_KEY` is the project's publishable API key.
- `CAPACITY_SUPABASE_SECRET` is a 64-character lowercase hexadecimal server key. Store the raw key only in the hosting provider's secret settings. Its SHA-256 hash belongs in a named row in `capacity_private.workspace_host_keys`. For a new host, generate a fresh server key and register it using the SQL shape printed by the local preview command, with a distinct name.
- For a Node server, set `CAPACITY_ORIGIN` to the final HTTPS URL and configure `CAPACITY_HOST` and `PORT` for the reverse proxy or host.

Run `node server.mjs` on Node hosting. For the existing Sites project, run `node build-site.mjs` to build the Worker. Publish the updated build before changing Site access from owner-only to public. The new build enforces Capacity Connect sign-in on application data.

Both Supabase migrations in `supabase/migrations/` are already applied to the configured project. On a fresh project, apply them in order and insert a `capacity_private.workspace_configuration` row containing the SHA-256 hash of your server key before starting the app. The existing test accounts use this app's login, with bcrypt password hashes in the private schema. They are app accounts rather than Supabase Dashboard accounts.

The database stores profiles, sessions, courses, assessments, resource metadata, and file contents. Application tables are in a private schema. The server calls a fixed allowlist of database operations through a secret-protected function. `supabase/queries.json` maps each server query to a fixed operation in the migrations. When changing these queries, keep the mapping and the database function in sync with an additional migration.

## Google sign-in

1. In Google Auth Platform, create an OAuth client of type **Web application**. Add the callback URL shown by your Supabase Google provider under Google's **Authorized redirect URIs** (for this project, `https://ehhikjlcaoifosniymot.supabase.co/auth/v1/callback`).
2. In Supabase **Authentication → URL Configuration**, add `https://schrodingers-lms.vercel.app/api/auth/google/callback` to **Redirect URLs**.
3. In Supabase **Authentication → Sign In / Providers**, enable Google and save the Google client ID and client secret there.
4. Set `CAPACITY_GOOGLE_ORIGIN=https://schrodingers-lms.vercel.app` in Vercel's Production environment. The button appears on that origin when Supabase reports Google sign-in is enabled. Existing users can connect a Google account with the same verified email from **My profile**. A first Google sign-in with a new email creates a pending Student account.


## Offline development

Use `node server.mjs --demo` for an isolated local SQLite demo. To use SQLite with real local accounts, set `CAPACITY_ADMIN_EMAIL` and `CAPACITY_ADMIN_PASSWORD` and run `node server.mjs --live`. Its database and uploads use `data/live` unless you set `CAPACITY_DATA`.

