# Deploying "hi, nerdy!" to production

This guide takes the local project and puts it on the public internet with a
permanent HTTPS URL. Readers can browse and read every published PDF without
logging in; only you (the publisher) can upload or delete.

## What you get
- A permanent public URL with **HTTPS**.
- **Persistent storage** — uploaded PDFs survive restarts and redeploys.
- **Private admin** — your password lives only in the host's environment, never
  in code or the browser. All upload/delete endpoints are protected server-side.

## 1. Push the project to a Git repository
Create a private repo on GitHub (or GitLab/Bitbucket) and push this folder:
```bash
git init
git add .
git commit -m "hi, nerdy! — production ready"
git branch -M main
git remote add origin https://github.com/YOUR_USER/nerdy.git
git push -u origin main
```
> The repo includes a `Dockerfile`, so hosts can build and run it automatically.
> `.env`, `data/`, and `node_modules/` are gitignored — your password never
> reaches the repo.

## 2. Environment variables (set these in your host, NOT in the repo)
| Variable | Required | Notes |
|---|---|---|
| `ADMIN_PASSWORD` | yes | Your publisher password. Use a long, unique one. |
| `SESSION_SECRET` | yes | Long random string: `openssl rand -hex 32` |
| `NODE_ENV` | yes | Set to `production` (enables secure cookies + proxy trust). |
| `PORT` | no | Defaults to `3000`. |
| `DATA_DIR` | no | Data folder path; defaults to `/app/data` in the container. |

---

## Option A — Railway (recommended for ease)
1. Go to [railway.app](https://railway.app) → **New Project** → **Deploy from
   GitHub repo** → select your repo.
2. Railway auto-detects the `Dockerfile`. Open **Variables** and add:
   `ADMIN_PASSWORD`, `SESSION_SECRET`, `NODE_ENV=production`.
3. Add a **Volume** (Settings → Volumes) mounted at `/app/data`. This is what
   makes uploads permanent. (The Dockerfile intentionally does NOT declare
   `VOLUME` — Railway rejects that instruction; volumes are attached only from
   the dashboard.)
4. Click **Deploy**. Railway gives you a `*.up.railway.app` HTTPS URL
   immediately.

## Option B — Render
1. Go to [render.com](https://render.com) → **New** → **Web Service** → connect
   your GitHub repo. Render auto-detects the `Dockerfile`.
2. Add environment variables: `ADMIN_PASSWORD`, `SESSION_SECRET`,
   `NODE_ENV=production`.
3. Add a **Disk** mounted at `/app/data` (paid plans).
4. Deploy → you get a `*.onrender.com` HTTPS URL.

## Option C — VPS + Docker + Caddy (most control, cheapest permanent storage)
1. Get a small VPS (e.g. DigitalOcean $6/mo droplet, Ubuntu 22.04).
2. SSH in and install Docker + Caddy:
   ```bash
   apt update && apt install -y docker.io caddy
   ```
3. Copy the project to the server (e.g. `git clone` your repo).
4. Build and run:
   ```bash
   cd nerdy
   docker build -t nerdy .
   docker run -d --name nerdy \
     -p 127.0.0.1:3000:3000 \
     -v /var/lib/nerdy-data:/app/data \
     -e ADMIN_PASSWORD='your-strong-password' \
     -e SESSION_SECRET='a-long-random-string' \
     -e NODE_ENV=production \
     --restart unless-stopped \
     nerdy
   ```
   The volume `-v /var/lib/nerdy-data:/app/data` keeps PDFs permanent.
5. Caddy gives free auto-HTTPS (Let's Encrypt) and custom-domain support. Create
   `/etc/caddy/Caddyfile`:
   ```
   nerdy.example.com {
       reverse_proxy 127.0.0.1:3000
   }
   ```
   Then `systemctl reload caddy`.

---

## 3. Custom domain (any option)
1. Buy the domain at a registrar.
2. In your host's dashboard, add the domain to your service. The host shows you
   a target (e.g. `something.up.railway.app` or a load-balancer IP).
3. At your registrar, add DNS records:
   - `CNAME` for `www` → your host's target.
   - For the bare domain (`@`): use a `CNAME` if your registrar supports it at
     the apex, otherwise an `A` record → your host's IP.
4. Wait for DNS to propagate (minutes–hours). The host automatically provisions
   an HTTPS certificate for your domain.
5. Visit `https://yourdomain.com`.

---

## 4. Verify after deploying
1. Open your public URL → the homepage loads over HTTPS.
2. Scroll to the bottom → **Publisher access** → sign in with `ADMIN_PASSWORD`.
3. Upload a PDF → it appears as **This week's issue** and as the READ NOW target.
4. Open the same URL in a private/incognito window (not signed in) → you can
   read the PDF without logging in.
5. Restart/redeploy the service → the uploaded PDF is still there (volume
   persisted it).

## Troubleshooting
- **Login fails in production** → make sure HTTPS is active and
  `NODE_ENV=production` (the session cookie requires HTTPS). If you must test
  over plain HTTP, temporarily set `NODE_ENV=development`.
- **PDFs disappear after redeploy** → the volume isn't attached or is mounted at
  the wrong path; verify the `/app/data` mount.
- **Upload rejected** → the file must be `.pdf` and ≤ 40 MB.
- **Rate-limited** → login is limited to 8 attempts per 15 minutes per IP.

## Keeping admin private — checklist
- [ ] `ADMIN_PASSWORD` and `SESSION_SECRET` are set only in the host's env.
- [ ] The repo contains no `.env` and no password.
- [ ] You use HTTPS (required for the secure admin cookie).
- [ ] Only you know the password; change it anytime by updating the host env and
      redeploying.
