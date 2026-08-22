# notice-ics

One notice in, one calendar file out. Paste text or upload a text PDF, preview the events, download a clean `.ics`.

Free. No account. No payment.

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

```bash
npm test
npm run build
npm start
```

## How it works

1. Paste notice text, or upload a text PDF / `.txt`.
2. Preview shows title and when for each parsed event.
3. Download `.ics` (enabled only when at least one event is previewed). The file matches the preview.

Scanned PDFs with no extractable text: paste the wording instead.

## Deploy

```bash
npm run build && npm start
```

Or connect the repo to Vercel with zero env vars.

## License

MIT
