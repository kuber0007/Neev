# Neev office management update

This update is for the existing Neev Stellar deployment, not a fresh installation.

## What changed
Super Admin > Offices > expand an office:
- Edit Office: change office name, city, owner's name, phone, login email and optionally password/modules. Existing office ID, links, and portfolio remain. Changing email/password signs that office out.
- Delete Office: type the exact office name in the confirmation dialog. The selected office, login/sessions, properties, buyers/share links, visits, WhatsApp logs, quota, completed media processing records and associated request receipts are removed. Local media is removed by the durable deletion queue; tracked remote media copies are scheduled for deletion by the existing storage worker. If a media upload is processing, deletion is refused until it completes. Backup snapshots outside the app are not erased.
- No changes to hosting, DNS, domain, environment variables, Cloudinary configuration or dependency versions.

## Install the deployment ZIP
1. In cPanel > Setup Node.js App, stop the existing neev-app (brief downtime).
2. In File Manager, make private backups of the current app files and /home/CPANEL_USER/neev-data (entire directory, including the database and its WAL/SHM files if present, and uploads) outside document roots. Do not share the backups.
3. In /home/CPANEL_USER/neev-app, rename the existing dist directory to a private backup location, or move it into the private backup directory. Upload Neev-Office-Update.zip into neev-app and extract it here. Overwrite server/src/index.js, server/src/jobs.js, server/src/storage.js. Confirm dist/index.html and dist/assets are inside neev-app/dist, not inside an extra nested folder. Do not replace the whole app directory, its env, node_modules, or neev-data.
4. Start/restart the same Node.js application. Existing database is migrated automatically (one new local deletion queue table); no reset or npm install needed.
5. Open https://your-subdomain.example.com/api/health, then the admin panel /admin after HTTPS is valid. Hard refresh. Register two throwaway test offices, edit one, create a test property and buyer link, delete only that office, check its login and link stop working and the second office still works. Check storage worker removes any remote copies and logs show no errors. Do not use real client data for testing.
6. If the update fails, stop the app and restore the backed-up code and dist, then restart. A hard-deleted office cannot be undone with a code rollback. Restoring a database backup would also revert other writes after that backup; never do so casually.

## Verification
Local build, existing API lifecycle and production security tests, new two-office edit and delete isolation test (including uploaded media, local folder backup, visits, revoked sessions and buyer links), existing browser flow and new edit/delete UI browser flow passed. Live cPanel deployment and actual Cloudinary remote deletion have not been tested. The source ZIP is for local development only, not cPanel upload. Install dependencies locally using npm run setup; npm run build; node --test tests/flows.test.js tests/offices.test.js.
