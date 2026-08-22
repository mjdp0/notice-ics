# notice-ics

Paste or upload **one** municipal, school, club, or load-shedding notice and download a clean `.ics`.

No account. No login. Free one-notice path (paywall off). Not a calendar product, marketplace, or club OS.

## Run locally

No secrets required. Paste → `.ics` works without any API keys.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Other scripts:

```bash
npm test      # parser / ICS unit tests
npm run build
npm start     # after build
```

## How it works

1. Paste notice text (primary path), or upload a text PDF / `.txt`.
2. Dates and time ranges are parsed best-effort.
3. Download a valid `VCALENDAR` `.ics` for your calendar app.

If a photo or scanned PDF has no extractable text, paste the wording — OCR is optional and not required to run.

## Deploy

Any Node host that runs Next.js (Vercel, Railway, a VPS, etc.):

```bash
npm run build && npm start
```

Or connect the repo to Vercel with zero env vars.

## License

MIT
