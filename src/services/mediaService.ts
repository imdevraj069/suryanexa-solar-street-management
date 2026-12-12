import { createStore, del, get, set } from "idb-keyval";
import type { MediaAsset, MediaAssetKind } from "@/types";
import { isBrowser, simulateLatency } from "./storage/localStore";

interface StoredMediaRecord {
  blob: Blob;
  meta: MediaAsset;
}

const mediaStore = isBrowser()
  ? createStore("suryanexa_trader_media_db_v1", "media_assets")
  : null;

export interface SaveMediaInput {
  id?: string;
  kind: MediaAssetKind;
  fileName: string;
  mimeType?: string;
  durationSeconds?: number;
  capturedAt?: string;
  latitude?: number;
  longitude?: number;
  locationMissing?: boolean;
  isSimulated?: boolean;
}

function buildSeededDocumentBlob(assetId: string, label: string): Blob {
  const safeLabel = label.replace(/[<>&"]/g, "");
  const safeId = assetId.replace(/[<>&"]/g, "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="520" viewBox="0 0 800 520">
    <rect width="800" height="520" rx="24" fill="#FAF8F3"/>
    <rect x="28" y="28" width="744" height="464" rx="18" fill="#FFFFFF" stroke="#E5E1D4" stroke-width="2"/>
    <rect x="28" y="28" width="744" height="84" rx="18" fill="#16232E"/>
    <text x="58" y="76" font-family="system-ui, sans-serif" font-size="24" font-weight="700" fill="#FFFFFF">SuryaNEXA Demo Verification Document</text>
    <text x="58" y="160" font-family="monospace" font-size="20" font-weight="700" fill="#047857">${safeLabel}</text>
    <text x="58" y="198" font-family="system-ui, sans-serif" font-size="16" fill="#52525B">Asset Reference: ${safeId}</text>
    <rect x="58" y="236" width="684" height="190" rx="14" fill="#ECFDF5" stroke="#A7F3D0" stroke-width="1.5"/>
    <text x="86" y="295" font-family="system-ui, sans-serif" font-size="18" font-weight="600" fill="#065F46">Pre-Seeded Consignment Specimen</text>
    <text x="86" y="330" font-family="system-ui, sans-serif" font-size="14" fill="#047857">Uploaded PDFs, photos, and live 60-180s yard videos are persisted in IndexedDB.</text>
    <text x="86" y="362" font-family="system-ui, sans-serif" font-size="14" fill="#047857">Create a new consignment to attach live camera captures and files.</text>
  </svg>`;
  return new Blob([svg], { type: "image/svg+xml" });
}

export const mediaService = {
  async saveBlob(blob: Blob, input: SaveMediaInput): Promise<MediaAsset> {
    await simulateLatency(220, 450);
    if (!isBrowser() || !mediaStore) {
      throw new Error("Media storage is only available in browser.");
    }

    const now = new Date().toISOString();
    const id =
      input.id ||
      `media-${input.kind}-${Date.now().toString(36)}-${Math.random()
        .toString(36)
        .slice(2, 6)}`;

    const meta: MediaAsset = {
      id,
      kind: input.kind,
      mimeType: input.mimeType || blob.type || "application/octet-stream",
      fileName: input.fileName,
      sizeBytes: blob.size,
      durationSeconds: input.durationSeconds,
      capturedAt: input.capturedAt || now,
      latitude: input.latitude,
      longitude: input.longitude,
      locationMissing: input.locationMissing,
      isSimulated: input.isSimulated,
      createdAt: now,
    };

    await set(id, { blob, meta } satisfies StoredMediaRecord, mediaStore);
    return meta;
  },

  async getBlob(
    id: string
  ): Promise<{ blob: Blob; meta: MediaAsset } | null> {
    await simulateLatency(120, 260);
    if (!isBrowser() || !mediaStore) return null;

    const record = await get<StoredMediaRecord>(id, mediaStore);
    if (record) return record;

    // Provide deterministic specimen preview for pre-seeded demo assets
    if (id.startsWith("seed-")) {
      const kind: MediaAssetKind = id.includes("vid")
        ? "loading_video"
        : id.includes("veh")
        ? "vehicle_photo"
        : id.includes("drv")
        ? "driver_photo"
        : "eway_bill";

      if (kind === "loading_video") {
        const { blob } = await this.generateDevSampleVideo(68);
        const meta: MediaAsset = {
          id,
          kind,
          mimeType: blob.type || "video/webm",
          fileName: `${id}.webm`,
          sizeBytes: blob.size,
          durationSeconds: 68,
          capturedAt: new Date().toISOString(),
          isSimulated: true,
          createdAt: new Date().toISOString(),
        };
        await set(id, { blob, meta } satisfies StoredMediaRecord, mediaStore);
        return { blob, meta };
      }

      const label =
        kind === "vehicle_photo"
          ? "Vehicle Number Plate Proof"
          : kind === "driver_photo"
          ? "Driver Verification Photo"
          : "E-Way Bill Specimen";
      const blob = buildSeededDocumentBlob(id, label);
      const meta: MediaAsset = {
        id,
        kind,
        mimeType: "image/svg+xml",
        fileName: `${id}.svg`,
        sizeBytes: blob.size,
        capturedAt: new Date().toISOString(),
        isSimulated: true,
        createdAt: new Date().toISOString(),
      };
      await set(id, { blob, meta } satisfies StoredMediaRecord, mediaStore);
      return { blob, meta };
    }

    return null;
  },

  async deleteBlob(id: string): Promise<void> {
    await simulateLatency(120, 240);
    if (!isBrowser() || !mediaStore || !id) return;
    await del(id, mediaStore);
  },

  async getObjectUrl(id: string): Promise<string | null> {
    const record = await this.getBlob(id);
    if (!record || !isBrowser()) return null;
    return URL.createObjectURL(record.blob);
  },

  revokeObjectUrl(url?: string | null): void {
    if (!url || !isBrowser()) return;
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  },

  async generateDevSampleVideo(
    simulatedDurationSeconds = 64
  ): Promise<{ blob: Blob; durationSeconds: number }> {
    if (!isBrowser()) {
      return {
        blob: new Blob([], { type: "video/webm" }),
        durationSeconds: simulatedDurationSeconds,
      };
    }

    if (
      typeof document !== "undefined" &&
      typeof MediaRecorder !== "undefined"
    ) {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 480;
        canvas.height = 270;
        const ctx = canvas.getContext("2d");
        const stream = canvas.captureStream?.(12);

        if (ctx && stream) {
          const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp8")
            ? "video/webm;codecs=vp8"
            : MediaRecorder.isTypeSupported("video/webm")
            ? "video/webm"
            : "";

          const recorder = mimeType
            ? new MediaRecorder(stream, { mimeType })
            : new MediaRecorder(stream);

          const chunks: BlobPart[] = [];
          recorder.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) chunks.push(e.data);
          };

          const drawFrame = (frame: number) => {
            ctx.fillStyle = "#16232E";
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            ctx.fillStyle = "#10B981";
            ctx.fillRect(20, 20, 12, 12);

            ctx.fillStyle = "#FFFFFF";
            ctx.font = "bold 18px sans-serif";
            ctx.fillText("SuryaNEXA Loading Yard Proof (Sample)", 42, 32);

            ctx.fillStyle = "#F59E0B";
            ctx.fillRect(28 + ((frame * 12) % 360), 108, 72, 46);

            ctx.fillStyle = "#D1FAE5";
            ctx.font = "14px monospace";
            ctx.fillText(
              `Plate: UP16AT4821 · Solar Street-Light Kit`,
              28,
              205
            );
            ctx.fillText(
              `Simulated QA Clip (${simulatedDurationSeconds}s tag)`,
              28,
              232
            );
          };

          let frame = 0;
          drawFrame(frame);
          const interval = window.setInterval(() => {
            frame += 1;
            drawFrame(frame);
          }, 120);

          const blob = await new Promise<Blob>((resolve) => {
            recorder.onstop = () => {
              window.clearInterval(interval);
              stream.getTracks().forEach((t) => t.stop());
              resolve(
                new Blob(chunks, {
                  type: recorder.mimeType || "video/webm",
                })
              );
            };
            recorder.start(250);
            window.setTimeout(() => {
              if (recorder.state !== "inactive") {
                recorder.stop();
              }
            }, 1100);
          });

          if (blob.size > 0) {
            return { blob, durationSeconds: simulatedDurationSeconds };
          }
        }
      } catch {
        // Fallback below if canvas capture isn't supported
      }
    }

    return {
      blob: new Blob(["SURYANEXA-DEV-VIDEO-PLACEHOLDER"], {
        type: "video/webm",
      }),
      durationSeconds: simulatedDurationSeconds,
    };
  },
};
