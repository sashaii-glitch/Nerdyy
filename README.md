# hi, nerdy! — PDF reading library

A responsive, notebook-inspired reading site with a private publisher area.

## Run locally

1. Install Node.js 18 or newer.
2. Copy `.env.example` to `.env`.
3. Set a strong, unique `ADMIN_PASSWORD` and a long random `SESSION_SECRET`.
4. In this folder, run:

   ```bash
   npm install
   npm start
   ```

5. Open `http://localhost:3000`.
6. Open **Publisher access** at the bottom of the page, sign in with your password, and upload a PDF with a title.

## How it works

- Visitors can browse issues and read PDFs in the built-in reader.
- Only a publisher who has signed in can upload or delete issues (deletion endpoint is protected; the public UI intentionally has no delete control).
- The newest uploaded PDF appears as **This week's issue** and the **read now** destination.
- Each issue shows its real PDF cover (first page) rendered in the browser with a bundled copy of PDF.js (`public/vendor/pdfjs/`); a styled placeholder appears while it loads.
- PDF files and issue metadata are stored in `data/issues/` and `data/issues.json`.

## Before putting it on the public internet

This is a self-hosted starter project, not a hosted service. Deploy it to a Node.js host with persistent disk storage. Set `NODE_ENV=production`, use HTTPS, set a strong `SESSION_SECRET` and `ADMIN_PASSWORD`, and configure a persistent session store (the default Express MemoryStore is suitable only for local testing / a small prototype). Back up the `data/` directory. The hosting provider must preserve uploaded files and `data/issues.json` across restarts.

The visual design loads Playfair Display and DM Sans from Google Fonts; if those fonts are unavailable, the page falls back to system serif/sans-serif fonts.
