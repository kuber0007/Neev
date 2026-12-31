# 🏡 Neev | Real Estate Management Platform

A full-stack, multi-tenant SaaS platform that helps real estate offices manage properties, engage buyers and streamline their daily operations.

Dealers can share personalized property shortlists through a single link, allowing buyers to explore listings, provide feedback and schedule site visits without creating an account.

**🌐 [Live Website](https://neev.agentxk.in)**

## ✨ Key Features

- **Super Admin:** Create, edit and delete client offices; manage access, modules and storage quotas.
- **Dealer Dashboard:** Manage properties, clients, photo galleries and video tours.
- **Buyer Portal:** Private share links, property feedback and site visit booking.
- **Real-time Updates:** Server-Sent Events, WhatsApp follow-up drafts and activity logs.
- **Smart Media Storage:** WebP compression, Cloudinary video processing, background jobs, storage replication and recovery.
- **Security:** Tenant isolation, role-based access, hashed passwords, protected media and rate limiting.

## 🛠️ Tech Stack

| Frontend | Backend | Database | Media & Storage |
| --- | --- | --- | --- |
| React, Vite, Tailwind CSS | Node.js, Express | SQLite (WAL) | Sharp, FFmpeg, Cloudinary, S3/R2 |

**Testing:** Node.js test runner, Playwright  
**Deployment:** Namecheap, cPanel

## 🚀 Run Locally

Requires Node.js 24.14+ and FFmpeg for local video processing.

```bash
npm run setup
npm run build
```

Copy `server/.env.example` to `server/.env` and configure your own admin email and password (12+ characters).

```bash
npm start
```

- Office portal: http://localhost:4100
- Super Admin: http://localhost:4100/admin

Run `npm test` for the API and cloud-video tests and see [STORAGE.md](STORAGE.md) for storage configuration.

> Built to simplify property management and create a better buying experience, from the first shortlist to the site visit.
