# Namecheap Stellar deployment
Use a dedicated Node.js 24.14+ application root outside public_html. The compiled
frontend is in dist. The server requires persistent SQLite and uploads directories;
do not enable demo mode or place the database / secrets in a document root.

The deployment package uses the server's production package.json/lock at its root
and app.cjs as the Passenger startup file. Select production and Node 24.x,
configure ALLOWED_ORIGINS=https://your-subdomain.example.com, DEMO_MODE=false,
TRUST_PROXY=loopback only if the provider's proxy is loopback, and a unique
ADMIN_EMAIL / ADMIN_PASSWORD (at least 12 characters) for bootstrap; remove the
bootstrap values after the first successful private sign-in.
Leave the application port as managed by the hosting provider.

Cloudinary: create or select a free environment. Set NEEV_CLOUDINARY_NAME,
NEEV_CLOUDINARY_KEY, NEEV_CLOUDINARY_SECRET and VIDEO_CLOUD_PROFILE=cloudA in
the server configuration. The video worker uses authenticated temporary assets,
validates duration/dimensions, requests an H.264 MP4 eager transformation and
downloads the bounded result to private persistent storage, then deletes the
temporary asset. Live video tests are required. When the Cloudinary budget check
fails or usage approaches 25 credits, conversion pauses. Usage reporting can lag.
Do not attach payment information or upgrade. Keep the local processed media as
the durable primary until the cloud backup inventory has been separately verified.
Cloudinary's free raw-asset maximum is 10 MB; avoid assuming large videos have
a remote raw backup just because a local copy displays successfully.

Test actual Node startup, an HTTPS login, a small image and real synthetic video
upload, mobile buyer link seeking, persistence after restart, and restore before
claiming full deployment. Shared hosting can stop idle processes or constrain
SSE and background work; a successful webpage alone is not sufficient.
