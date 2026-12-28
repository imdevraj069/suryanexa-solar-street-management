"use client";

import { useCallback, useState } from "react";
import { toast } from "sonner";

export type OcrDocType = "eway_bill" | "dl" | "vehicle_plate";

export interface OcrResult {
  type: OcrDocType;
  model: string;
  durationMs: number;
  fields: Record<string, unknown>;
}

/**
 * Non-blocking OCR hook. Always fires in the background so file upload and
 * form navigation are never delayed or blocked if OCR is slow or fails.
 */
export function useDocumentOcr() {
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<OcrResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const scanFile = useCallback(async (file: File, type: OcrDocType) => {
    setScanning(true);
    setError(null);
    setResult(null);

    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("type", type);

      const res = await fetch("/api/trader/ocr", {
        method: "POST",
        body: fd,
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        model?: string;
        durationMs?: number;
        fields?: Record<string, unknown>;
        error?: string;
      } | null;

      if (!res.ok || !json?.ok || !json.fields) {
        const msg = json?.error || "Could not auto-read document. Continue manually.";
        setError(msg);
        return null;
      }

      const hasAnyValue = Object.values(json.fields).some(
        (v) => v !== null && v !== undefined && String(v).trim() !== ""
      );
      if (!hasAnyValue) {
        setError("No readable fields found. Please enter manually.");
        return null;
      }

      const out: OcrResult = {
        type,
        model: json.model || "gemini-3.1-flash-lite",
        durationMs: json.durationMs ?? 0,
        fields: json.fields,
      };
      setResult(out);
      return out;
    } catch {
      const msg = "OCR scan unavailable. Continue manually.";
      setError(msg);
      toast.message(msg);
      return null;
    } finally {
      setScanning(false);
    }
  }, []);

  const clearResult = useCallback(() => {
    setResult(null);
    setError(null);
  }, []);

  return { scanning, result, error, scanFile, clearResult };
}
