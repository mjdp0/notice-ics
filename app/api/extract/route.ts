import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

const MAX_BYTES = 8 * 1024 * 1024;

type ExtractPayload = {
  success: boolean;
  message: string;
  payload: { text: string };
};

export async function POST(req: NextRequest): Promise<NextResponse<ExtractPayload>> {
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        {
          success: false,
          message: "No file uploaded",
          payload: { text: "" },
        },
        { status: 400 }
      );
    }

    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        {
          success: false,
          message: "File too large (max 8 MB)",
          payload: { text: "" },
        },
        { status: 400 }
      );
    }

    const name = file.name.toLowerCase();
    const type = file.type.toLowerCase();
    const buffer = Buffer.from(await file.arrayBuffer());

    if (
      type.startsWith("text/") ||
      name.endsWith(".txt") ||
      name.endsWith(".md") ||
      name.endsWith(".csv")
    ) {
      const text = buffer.toString("utf8");
      return NextResponse.json({
        success: true,
        message: "Text file read",
        payload: { text },
      });
    }

    if (type === "application/pdf" || name.endsWith(".pdf")) {
      // pdf-parse is CommonJS; dynamic import keeps Next happy
      const pdfParse = (await import("pdf-parse")).default as (
        data: Buffer
      ) => Promise<{ text: string }>;
      const result = await pdfParse(buffer);
      const text = (result.text || "").trim();
      if (!text) {
        return NextResponse.json({
          success: false,
          message:
            "PDF had no extractable text (likely a scan). Paste the notice text instead.",
          payload: { text: "" },
        });
      }
      return NextResponse.json({
        success: true,
        message: "PDF text extracted",
        payload: { text },
      });
    }

    if (type.startsWith("image/") || /\.(png|jpe?g|webp|gif|heic)$/i.test(name)) {
      return NextResponse.json({
        success: false,
        message:
          "Photo OCR is optional and not configured. Paste the notice text (or upload a text PDF).",
        payload: { text: "" },
      });
    }

    return NextResponse.json(
      {
        success: false,
        message: "Unsupported file type. Use PDF, text, or paste the notice.",
        payload: { text: "" },
      },
      { status: 400 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Extract failed";
    return NextResponse.json(
      {
        success: false,
        message,
        payload: { text: "" },
      },
      { status: 500 }
    );
  }
}
