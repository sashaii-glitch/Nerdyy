# Project notes

## Run
- `npm install && npm start` (or `node server.js`). Serves on port 3000.
- `.env` is auto-loaded by `server.js` (no dotenv dependency). It holds `ADMIN_PASSWORD`, `SESSION_SECRET`, `PORT`.
- Admin password is generated at setup and stored only in `.env` (gitignored). Never put it in frontend code.

## Data / persistence
- Issues metadata lives in `data/issues.json`; PDF files in `data/issues/`. Both are the source of truth and must be backed up / kept on persistent disk.

## Real PDF covers
- `public/vendor/pdfjs/` holds the PDF.js legacy build (`pdf.mjs`, `pdf.worker.mjs`), downloaded directly from unpkg (not via npm — the npm install of `pdfjs-dist` was unreliable in this sandbox).
- `public/app.js` renders the first PDF page as each cover via `renderRealCover()`; grid covers render lazily with IntersectionObserver. Placeholder covers show while loading / on error.

## Verification
- Full admin flow (login → upload → list → delete → serve PDF) verified against the running server with a Node fetch script (`tmp/api-test.js`). `curl` is not installed in the sandbox.

## Deploy
- `Dockerfile` + `.dockerignore` included; `npm ci --omit=dev` (no dev deps) then `node server.js`.
- The Dockerfile must NOT use `VOLUME` (Railway rejects it). Persistence is done via a Railway Volume mounted at `/app/data` from the dashboard.
- Hosts: Railway/Render auto-detect the Dockerfile; or VPS + Docker + Caddy. Full step-by-step guide in `DEPLOYMENT.md`.
- Required env vars: `ADMIN_PASSWORD`, `SESSION_SECRET`, `NODE_ENV=production`. Mount a persistent volume at `/app/data` (the `DATA_DIR` default) so PDFs survive redeploys.
- `server.js` sets `trust proxy` when `NODE_ENV=production` (needed for secure cookies behind a TLS proxy).
