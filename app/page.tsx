"use client";

import { useMemo, useState, useTransition } from "react";
import { eventsToIcs } from "@/lib/ics";
import { parseNotice, slugifyFilename, type ParsedEvent } from "@/lib/parseNotice";

function formatWhen(event: ParsedEvent): string {
  if (event.allDay) {
    return event.start.toLocaleDateString(undefined, {
      weekday: "short",
      year: "numeric",
      month: "short",
      day: "numeric",
    }) + " (all day)";
  }
  const opts: Intl.DateTimeFormatOptions = {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  };
  return `${event.start.toLocaleString(undefined, opts)} → ${event.end.toLocaleTimeString(
    undefined,
    { hour: "2-digit", minute: "2-digit" }
  )}`;
}

function downloadIcs(filename: string, body: string) {
  const blob = new Blob([body], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function HomePage() {
  const [text, setText] = useState("");
  const [status, setStatus] = useState<{ kind: "ok" | "err" | ""; msg: string }>({
    kind: "",
    msg: "",
  });
  const [pending, startTransition] = useTransition();

  const events = useMemo(() => {
    if (!text.trim()) return [];
    return parseNotice(text);
  }, [text]);

  function onDownload() {
    if (!text.trim()) {
      setStatus({ kind: "err", msg: "Paste a notice (or extract one from a file) first." });
      return;
    }
    try {
      const parsed = parseNotice(text);
      const ics = eventsToIcs(parsed);
      downloadIcs(slugifyFilename(parsed[0]?.summary || "notice"), ics);
      setStatus({
        kind: "ok",
        msg: `Downloaded ${parsed.length} event${parsed.length === 1 ? "" : "s"} as .ics`,
      });
    } catch (err) {
      setStatus({
        kind: "err",
        msg: err instanceof Error ? err.message : "Could not build .ics",
      });
    }
  }

  async function onFile(file: File | null) {
    if (!file) return;
    setStatus({ kind: "", msg: "" });
    startTransition(async () => {
      try {
        const form = new FormData();
        form.set("file", file);
        const res = await fetch("/api/extract", { method: "POST", body: form });
        const data = (await res.json()) as {
          success: boolean;
          message: string;
          payload: { text: string };
        };
        if (!data.success || !data.payload.text) {
          setStatus({ kind: "err", msg: data.message });
          return;
        }
        setText(data.payload.text);
        setStatus({ kind: "ok", msg: data.message + " — review and download .ics." });
      } catch {
        setStatus({
          kind: "err",
          msg: "Upload failed. Paste the notice text instead.",
        });
      }
    });
  }

  return (
    <main className="shell">
      <h1 className="brand">notice-ics</h1>
      <p className="lede">
        One municipal, school, club, or load-shedding notice in — one clean{" "}
        <code>.ics</code> out. No account. Paste text works offline of any OCR key.
      </p>

      <section className="panel" aria-label="Convert notice">
        <label className="block" htmlFor="notice">
          Notice text
        </label>
        <textarea
          id="notice"
          className="notice"
          placeholder={`Example:\nWater Outage — Ward 4\nDate: 15 March 2025\nTime: 08:00 - 14:00\nPlease store water.`}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (status.msg) setStatus({ kind: "", msg: "" });
          }}
        />

        <div className="row">
          <button type="button" className="btn" onClick={onDownload} disabled={!text.trim()}>
            Download .ics
          </button>
          <label className="btn ghost file">
            {pending ? "Reading file…" : "Upload PDF / text"}
            <input
              type="file"
              accept=".pdf,.txt,.md,application/pdf,text/plain,image/*"
              disabled={pending}
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                void onFile(f);
                e.target.value = "";
              }}
            />
          </label>
        </div>

        <p className={`status ${status.kind}`} role="status">
          {status.msg}
        </p>
      </section>

      {events.length > 0 && (
        <section className="preview" aria-live="polite">
          <h2>Preview ({events.length})</h2>
          <ul className="event-list">
            {events.map((ev, i) => (
              <li key={`${ev.start.toISOString()}-${i}`}>
                <strong>{ev.summary}</strong>
                <span>{formatWhen(ev)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <footer className="foot">
        <p>
          Free one-notice path. Batch paywall is off — no login, no seats, no monthly SKU.
        </p>
        <p>
          PDF text extract is best-effort. Photos need paste (OCR API key optional, not
          required). MIT licensed.
        </p>
      </footer>
    </main>
  );
}
