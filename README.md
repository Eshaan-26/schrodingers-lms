# Capacity Connect

Capacity Connect is a learning portal for the P15 Smart Education challenge. It uses Node.js 24, SQLite, and plain HTML, CSS, and JavaScript. It has no package dependencies.

## Run the demo

From this directory, run:

```powershell
node server.mjs
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). The demo opens as trainee Aditi Sharma. Use the **Demo workspace** menu in the sidebar to switch between Trainee, Trainer, and Admin. On a narrow screen, open the navigation menu first.

- **Trainee** can update a professional profile, browse and enroll in courses, complete lessons, attempt an assessment, submit feedback, and print a completion certificate.
- **Trainer** can publish courses and timed multiple-choice questionnaires, upload recordings, presentations and study materials, and review participation, scores, and feedback for their courses.
- **Admin** can approve, suspend, and assign roles to users, monitor learning activity, match approved trainers to skills and subjects, and publish campus updates.

The demo uses fictitious people and sample training material. Local changes persist in `data/demo`.

## Run with real accounts

Use a separate directory for live data. Set the initial administrator's credentials in the process environment and start live mode:

```powershell
$env:CAPACITY_ADMIN_EMAIL = 'admin@example.org'
$env:CAPACITY_ADMIN_PASSWORD = Read-Host 'Initial admin password' -MaskInput
node server.mjs --live
```

The initial administrator password must contain at least 12 characters. After the first boot the administrator account is stored in the database. The bootstrap value does not reset an existing account. Sign in as the administrator to approve new Trainee and Trainer registrations. Live mode disables demo access and uses `data/live` by default.

Optional configuration includes `PORT`, `CAPACITY_HOST`, `CAPACITY_ORIGIN`, and `CAPACITY_DATA`. For network deployment, put the application behind an HTTPS reverse proxy, set `CAPACITY_ORIGIN` to the external HTTPS origin, and arrange regular backups of the database and uploads. The local deployment uses a single SQLite database. The private Sites demo build uses D1 and R2.

## Source layout

- `public/` contains the browser interface.
- `api.mjs` holds access controls and the application API.
- `schema.sql` defines the data model.
- `server.mjs` runs the standalone Node server.
- `worker.mjs` and `build-site.mjs` package the private hosted demo. Hosted visitors authenticate through Sites and use sample role switching. Real account signup runs in the standalone live deployment.

