"use client";

import { useMemo, useState, useTransition } from "react";
import { eventsToIcs } from "@/lib/ics";
import { parseNotice, slugifyFilename, type ParsedEvent } from "@/lib/parseNotice";

function formatWhen(event: ParsedEvent): string {
  if (event.allDay) {
    return (
      event.start.toLocaleDateString(undefined, {
        weekday: "short",
        year: "numeric",
        month: "short",
        day: "numeric",
      }) + " (all day)"
    );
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
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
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

  const canDownload = events.length > 0;

  function onDownload() {
    if (!canDownload) {
      setStatus({ kind: "err", msg: "Paste a notice first so events can be previewed." });
      return;
    }
    try {
      const ics = eventsToIcs(events);
      downloadIcs(slugifyFilename(events[0].summary), ics);
      setStatus({
        kind: "ok",
        msg: `Downloaded ${events.length} event${events.length === 1 ? "" : "s"} as .ics`,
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
        setStatus({ kind: "ok", msg: data.message + " — preview below, then download." });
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
      <p className="lede">One notice in, one calendar file out. Free. No account.</p>

      <section className="panel" aria-label="Convert notice">
        <label className="block" htmlFor="notice">
          Notice text
        </label>
        <textarea
          id="notice"
          className="notice"
          placeholder={`Example:\nWater Outage Ward 4, 15 March 2025, 08:00-16:00`}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (status.msg) setStatus({ kind: "", msg: "" });
          }}
        />

        <div className="row">
          <label className="btn ghost file">
            {pending ? "Reading file…" : "Upload text PDF"}
            <input
              type="file"
              accept=".pdf,.txt,.md,application/pdf,text/plain"
              disabled={pending}
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                void onFile(f);
                e.target.value = "";
              }}
            />
          </label>
        </div>

        {canDownload ? (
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
        ) : (
          <p className="preview-empty" aria-live="polite">
            Paste a notice to preview events here.
          </p>
        )}

        <div className="row">
          <button type="button" className="btn" onClick={onDownload} disabled={!canDownload}>
            Download .ics
          </button>
        </div>

        <p className={`status ${status.kind}`} role="status">
          {status.msg}
        </p>
      </section>

      <footer className="foot">
        <p>Paste text or upload a text PDF. No login, no payment.</p>
      </footer>
    </main>
  );
}
