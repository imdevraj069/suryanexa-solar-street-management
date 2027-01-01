import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type OcrDocType = "eway_bill" | "dl" | "vehicle_plate";

const PROMPTS: Record<OcrDocType, string> = {
  eway_bill: `Extract fields from this Indian E-Way Bill document (image or PDF).
Return ONLY valid JSON with these exact keys (use null if not clearly visible):
{
  "ewayBillNumber": "12-digit string without spaces or null",
  "validityDate": "YYYY-MM-DD string or null",
  "fromState": "Indian state name (e.g. Uttar Pradesh, Maharashtra) or null",
  "toState": "Indian state name or null",
  "invoiceValue": number (total invoice/assessable value in INR without commas) or null,
  "vehicleNumber": "uppercase registration number without spaces or null"
}`,
  dl: `Extract fields from this Indian Driving Licence (DL) photo or PDF.
Return ONLY valid JSON with these exact keys (use null if not clearly visible):
{
  "name": "driver full name in Title Case or null",
  "licenceNumber": "Indian DL number (uppercase) or null",
  "licenceExpiryDate": "YYYY-MM-DD validity/expiry date (prefer Transport/TR validity if shown, else NT validity) or null"
}`,
  vehicle_plate: `Read the vehicle license / number plate from this image.
Return ONLY valid JSON with this exact key (use null if unreadable):
{
  "registrationNumber": "Indian vehicle registration number in UPPERCASE without spaces (e.g. UP14AB1234 or 22BH1234AB) or null"
}`,
};

async function callGemini(
  apiKey: string,
  model: string,
  mimeType: string,
  base64Data: string,
  prompt: string
): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);
  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType,
                  data: base64Data,
                },
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Gemini ${model} HTTP ${res.status}: ${errText.slice(0, 200)}`);
    }

    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    const cleaned = rawText
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```$/i, "")
      .trim();
    return JSON.parse(cleaned) as Record<string, unknown>;
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function POST(req: NextRequest) {
  const startedAt = Date.now();

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const formData = await req.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json({ ok: false, error: "Invalid multipart form data" }, { status: 400 });
  }

  const file = formData.get("file");
  const docType = String(formData.get("type") ?? "") as OcrDocType;

  if (!file || !(file instanceof File)) {
    return NextResponse.json({ ok: false, error: "File is required" }, { status: 400 });
  }
  if (!["eway_bill", "dl", "vehicle_plate"].includes(docType)) {
    return NextResponse.json({ ok: false, error: "Invalid OCR document type" }, { status: 400 });
  }

  const mimeType = file.type || "image/jpeg";
  if (!mimeType.startsWith("image/") && mimeType !== "application/pdf") {
    return NextResponse.json(
      { ok: false, error: "Only image or PDF files are supported for OCR" },
      { status: 400 }
    );
  }
  if (file.size > 10 * 1024 * 1024) {
    return NextResponse.json(
      { ok: false, error: "File exceeds 10 MB OCR limit" },
      { status: 400 }
    );
  }

  const suryacalcUrl = (process.env.SURYACALC_URL || "https://suryacalc.suryasangam.com").replace(/\/+$/, "");
  const suryacalcKey = process.env.SURYACALC_MASTER_KEY;

  if (suryacalcKey) {
    try {
      const taskMap: Record<OcrDocType, string> = {
        eway_bill: "eway_bill",
        dl: "driving_licence",
        vehicle_plate: "vehicle_plate",
      };
      const upstream = new FormData();
      upstream.append("file", file);
      upstream.append("task", taskMap[docType]);
      upstream.append("app_id", "trader-portal");

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 20000);
      try {
        const res = await fetch(`${suryacalcUrl}/extract`, {
          method: "POST",
          headers: { "X-API-Key": suryacalcKey },
          body: upstream,
          signal: controller.signal,
        });
        const json = (await res.json().catch(() => null)) as {
          ok?: boolean;
          model?: string;
          duration_ms?: number;
          data?: Record<string, unknown>;
          detail?: string;
        } | null;

        if (res.ok && json?.ok && json.data) {
          return NextResponse.json({
            ok: true,
            type: docType,
            model: json.model || "suryacalc-extract",
            durationMs: json.duration_ms ?? Date.now() - startedAt,
            fields: json.data,
          });
        }
        return NextResponse.json(
          {
            ok: false,
            error: "Could not read details clearly. Please enter manually.",
            detail: json?.detail || `suryacalc HTTP ${res.status}`,
            durationMs: Date.now() - startedAt,
          },
          { status: 200 }
        );
      } finally {
        clearTimeout(timeoutId);
      }
    } catch (err) {
      return NextResponse.json(
        {
          ok: false,
          error: "Could not reach OCR service. Please enter manually.",
          detail: err instanceof Error ? err.message : String(err),
          durationMs: Date.now() - startedAt,
        },
        { status: 200 }
      );
    }
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { ok: false, error: "OCR service is not configured yet (missing SURYACALC_MASTER_KEY / GEMINI_API_KEY)." },
      { status: 503 }
    );
  }

  const arrayBuf = await file.arrayBuffer();
  const base64Data = Buffer.from(arrayBuf).toString("base64");
  const prompt = PROMPTS[docType];

  const models = ["gemini-3.1-flash-lite", "gemini-3.5-flash-lite"];
  let lastError = "OCR extraction failed";

  for (const model of models) {
    try {
      const fields = await callGemini(apiKey, model, mimeType, base64Data, prompt);
      return NextResponse.json({
        ok: true,
        type: docType,
        model,
        durationMs: Date.now() - startedAt,
        fields,
      });
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }

  return NextResponse.json(
    {
      ok: false,
      error: "Could not read details clearly. Please enter manually.",
      detail: lastError,
      durationMs: Date.now() - startedAt,
    },
    { status: 200 }
  );
}
