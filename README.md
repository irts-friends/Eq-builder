# EQ Request Builder & Travelling Allowance Journal

Web-based utility for Indian Railways officers featuring three integrated tools:

1. **Create Request** — Extract booking details from IRCTC ticket PDFs or 139 SMS replies, generate Emergency Quota (EQ) WhatsApp messages, look up Sr. DCM CUG contacts, and inspect halting train routes via RailRadar.
2. **Verify Request** — Verify incoming EQ requests against the IRMS (Traffic) officer roster.
3. **Prepare TA Bill** — Prepare monthly Northern Railway Travelling Allowance (TA) Journals with persistent employee details (excluding Month), add/edit journey entries, import rows from existing TA bill PDFs, auto-sort entries chronologically, preview the formatted 2-page A4 sheet, and download as PDF.

## Repository Structure

- `index.html` — Page structure and UI layout for all three tabs
- `styles.css` — Light/dark theme tokens, form states, train route timeline styles, and A4 TA Journal preview styles
- `app.js` — Tab routing, ticket PDF & 139 SMS parser, EQ message builder, request verifier, and `directory-data.xlsx` reader
- `secure-store.js` — Encrypts personal details (employee details, remembered requester) with AES-256-GCM before they are stored in `localStorage`; the key is a non-extractable key kept in IndexedDB. Nothing is stored in plain text
- `pdf-guard.js` — Opens every uploaded PDF with limits (max 5 pages, max 1 MB) and clear error messages
- `pdfjs-loader.js` and `vendor/pdfjs/` — Self-hosted PDF.js (6.2.108, Apache-2.0). No third-party scripts are loaded
- `route-cache.js` — Shared 90-day browser cache for train routes (used by both tabs, so each train is fetched at most once per browser)
- `train-route.js` — RailRadar train route lookup (`haltsOnly=true`), show/hide toggle, and shared 90-day `localStorage` cache (`route-cache.js`, also used by the TA bill tab)
- `ta-bill.js` — Monthly TA Bill builder, encrypted employee persistence (excluding Month); the signature photo is kept in memory only and is never saved, shared add/edit journey form, TA bill PDF row importer, chronological date sorting, live A4 preview, and PDF export
- `_headers` — Security headers (CSP, HSTS, frame blocking, etc.) for hosts that support them (Cloudflare Pages, Netlify). GitHub Pages ignores it; the page also carries a `<meta>` Content-Security-Policy
- `directory-data.xlsx` — Excel workbook containing `IRTS_Officers` and `Sr_DCM_Contacts`

## GitHub Pages Deployment

1. Upload `index.html`, `styles.css`, `app.js`, `secure-store.js`, `pdf-guard.js`, `pdfjs-loader.js`, `route-cache.js`, `train-route.js`, `ta-bill.js`, `directory-data.xlsx`, `_headers`, `README.md` and the whole `vendor/` folder to the root of your GitHub repository.
2. Go to **Settings → Pages**, select your branch (`main`) and `/ (root)` folder, and save.

## Limits and Security Notes

- **PDF uploads:** at most 5 pages and 1 MB. **Signature photo:** JPG, PNG or WebP, at most 2 MB and 4000 × 4000 px. The limits are constants at the top of `pdf-guard.js` and `ta-bill.js` (`SIG_MAX_BYTES`, `SIG_MAX_DIM`).
- **Updating PDF.js:** run `npm i pdfjs-dist`, then copy `legacy/build/pdf.min.mjs` and `legacy/build/pdf.worker.min.mjs` from the package into `vendor/pdfjs/`, renaming them to `pdf.min.js` and `pdf.worker.min.js` (they are ES modules; the `.js` name makes every host serve them correctly). Keep the `LICENSE`. Re-test a TA bill PDF import afterwards.
- **Security headers:** GitHub Pages cannot set HTTP headers, so only the `<meta>` Content-Security-Policy applies there. For HSTS, `frame-ancestors` and the rest, host the site on Cloudflare Pages or Netlify (they read `_headers`) or put Cloudflare in front of it.
- **`directory-data.xlsx` is a public file** on any static host: anyone who knows the address can download it.
