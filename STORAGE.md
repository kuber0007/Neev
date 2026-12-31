# Storage and deployment

## Run a private installation

Use Node 24.14+ in the 24.x line and FFmpeg with ffprobe, libx264, AAC, libvpx and libopus on PATH. Extract the ZIP, open PowerShell in the folder containing package.json and run the following once.

```powershell
npm run setup
npm run build
Copy-Item server/.env.example server/.env
```

Edit server/.env. Set ADMIN_EMAIL and ADMIN_PASSWORD to your own login with a unique random password of at least 12 characters. Do not overwrite an existing configuration. For local use keep DEMO_MODE=false and open http://127.0.0.1:4100/admin after running npm start. Use http://127.0.0.1:4100/ for the office. Remove bootstrap credentials after the first successful start. For production follow README.md for HTTPS and persistent directories. Demo mode deliberately ignores production storage.

## Connect a provider

1. Create server/storage.json. Copy just the desired entries from server/storage.example.json into a single JSON object. Remove unused examples. For a local rehearsal use two folder profiles pointing at different private directories outside the public web root. A folder on the same disk cannot protect against loss of that disk.
2. Set STORAGE_FILE=./storage.json in server/.env. This path is relative to server. For production prefer an absolute path to a private, read-only secret mount. Restrict access to the service user. Never put credentials in browser code, public/, dist/, VITE_ variables or source control.
3. Start the API with npm start. Open Super Admin → Media storage. Click Test connection. The test uploads a random temporary object, reads it back, compares it and removes it. Verify a representative WebP and a real video including your largest expected file. Provider plan limits, permissions or raw file restrictions can prevent transfers even when a small test passes.
4. Select Make primary. Check the verified count against the total and inspect failures. Select Use as backup on a different destination for an additional copy of existing and future media. The default office quota is 2048 MiB of processed local files. Change it under Office limits. Lowering a quota does not erase files.

Example for one Cloudinary account

```json
{
  "cloudA": {
    "type": "cloudinary",
    "cloudName": "YOUR_CLOUD_NAME",
    "apiKey": "YOUR_API_KEY",
    "apiSecret": "YOUR_API_SECRET"
  }
}
```

Cloudinary stores the already compressed files as authenticated raw objects under neev/. This preserves exact bytes for verification. The server signs retrieval requests. Delivery uses the application domain. Cloudinary image transformations and direct CDN playback are not used. S3 and R2 need private buckets and credentials scoped to read, write and delete neev/ objects. Reserve distinct buckets or cloud environments for different deployments.

## Switch providers

Add a new name such as cloudB to the same JSON object, keeping cloudA. Click Reload accounts, Test connection and Make primary. Changing keys for the same destination is fine. A different destination requires a fresh name. The profile name and destination are bound in SQLite. Credentials are loaded from the private server file. Never point a folder profile at an existing uploads directory.

New writes go to the durable local volume first. Each primary or backup change automatically queues missing copies of existing media. Every new copy is downloaded and checked against a SHA-256 digest before it becomes eligible for recovery. This verification can consume bandwidth. Previous copies remain available. A missing local file triggers a verified restore using the preferred remote then other ready copies. An inaccessible disk, unavailable database or lack of a verified copy can still interrupt playback. Local media storage must be sized for the full library.

Use Retry after fixing credentials or permissions. Copy failures use exponential backoff. Three consecutive provider failures open a 60-second circuit and can restore the prior primary. After six unsuccessful copy attempts a job is marked failed. Roll back changes the replication target and queues missing files. It cannot recover a deleted account. A successful copy is a point-in-time check. Before retiring the previous account verify coverage, recent uploads, a backup restoration and playback from a separate test installation. Keep the old provider through a suitable retention period. Remove copies permanently deletes tracked objects on the selected inactive profile, including rollback copies. Wait for pending deletions to finish before removing the profile from the file.

## Operational limits

- Back up the SQLite database, WAL, uploads and configuration together before upgrading. Stop writes for a consistent snapshot. Reuse DB_PATH and UPLOAD_DIR. Older registered media is indexed gradually. Unregistered files need a separate ownership review. SQLite contains paths, hashes, sizes, job status and provider names. It does not hold photo or video bytes.
- Run one API writer. The SQLite queue handles one conversion and one replication at a time. Uploads return HTTP 202 with a job ID. The editor polls the authenticated job endpoint and allows editing while it waits. Keep it open until processing finishes. Remote replication is independent of saving a listing. Monitor the 24-job limit, remaining disk space, failed copies and the oldest job. Back up recently uploaded files even if replication is pending.
- Optional on the same host, start npm run reader in another terminal using the same database and disk after the API has started. Enable the second upstream in deploy/nginx.conf.example. Check nginx -t before reloading. Nginx balances media reads only. Keep ports 4100 and 4101 private. Writes and events depend on the main API. Configure supervision and disk alerts.
- The directory pages render 24 results at a time. Bootstrap still retrieves the whole office dataset. The short application cache is scoped to the authenticated user and invalidated by database writes. Media requires authorization on revalidation. Rate limits on the API are process-local. Test expected concurrent usage before expanding. SQLite is a single-host constraint.
- Create and response operations support Idempotency-Key for 24 hours. Reuse a key only for the same operation and body. Network retries use the same key. These receipts are separate from the underlying write and cannot guarantee exactly-once behavior across an abrupt process crash. Storage rollback covers replication errors. Release rollback needs the prior code and a matching database snapshot.
- Run npm test for isolated API, migration, rollback and media reader tests. Run npx playwright install chromium then npm run test:browser for the desktop and mobile workflow. Test ports are 4397–4399 and 4401. No live cloud credentials are needed for these tests.

