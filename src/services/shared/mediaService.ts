import { createClient as createSupabaseClient } from "@/lib/supabase/client";
import { createStore, del, get, set } from "idb-keyval";
import type { MediaAsset, MediaAssetKind } from "@/types";
import { isBrowser, simulateLatency } from "./localStore";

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

function buildSeededDocumentBlob(
  assetId: string,
  title: string,
  subtitle: string
): Blob {
  const safeTitle = title.replace(/[<>&"]/g, "");
  const safeSubtitle = subtitle.replace(/[<>&"]/g, "");
  const safeId = assetId.replace(/[<>&"]/g, "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="520" viewBox="0 0 800 520">
    <rect width="800" height="520" rx="24" fill="#FAF8F3"/>
    <rect x="28" y="28" width="744" height="464" rx="18" fill="#FFFFFF" stroke="#E5E1D4" stroke-width="2"/>
    <rect x="28" y="28" width="744" height="84" rx="18" fill="#16232E"/>
    <text x="58" y="76" font-family="system-ui, sans-serif" font-size="24" font-weight="700" fill="#FFFFFF">SuryaNEXA Verification Evidence Specimen</text>
    <text x="58" y="160" font-family="monospace" font-size="20" font-weight="700" fill="#047857">${safeTitle}</text>
    <text x="58" y="198" font-family="system-ui, sans-serif" font-size="16" fill="#52525B">Asset Reference: ${safeId}</text>
    <rect x="58" y="236" width="684" height="190" rx="14" fill="#ECFDF5" stroke="#A7F3D0" stroke-width="1.5"/>
    <text x="86" y="295" font-family="system-ui, sans-serif" font-size="18" font-weight="600" fill="#065F46">${safeSubtitle}</text>
    <text x="86" y="330" font-family="system-ui, sans-serif" font-size="14" fill="#047857">Binary proof assets are stored directly in IndexedDB via idb-keyval.</text>
    <text x="86" y="362" font-family="system-ui, sans-serif" font-size="14" fill="#047857">Live camera captures and uploaded evidence render identically in console &amp; portal.</text>
  </svg>`;
  return new Blob([svg], { type: "image/svg+xml" });
}

function inferSeedKind(id: string): {
  kind: MediaAssetKind;
  title: string;
  subtitle: string;
} {
  if (id.includes("unloading")) {
    return {
      kind: "unloading_video",
      title: "Site Unloading & Receipt Proof",
      subtitle: "Geo-tagged Unloading Inspection Specimen",
    };
  }
  if (id.includes("vid")) {
    return {
      kind: "loading_video",
      title: "Yard Loading Video Proof",
      subtitle: "60-180s Continuous Loading Specimen",
    };
  }
  if (id.includes("stage")) {
    return {
      kind: "installation_photo",
      title: "Field Installation Stage Photo",
      subtitle: "Geo-tagged Installation Verification Photo",
    };
  }
  if (id.includes("disc")) {
    return {
      kind: "discrepancy_evidence",
      title: "Discrepancy Inspection Evidence",
      subtitle: "Shortage / Damage Site Claim Photo",
    };
  }
  if (id.includes("veh")) {
    return {
      kind: "vehicle_photo",
      title: "Vehicle Number Plate Proof",
      subtitle: "Pre-Seeded Vehicle Tailgate Specimen",
    };
  }
  if (id.includes("drv")) {
    return {
      kind: "driver_photo",
      title: "Driver Verification Photo",
      subtitle: "Pre-Seeded Driver KYC Specimen",
    };
  }
  return {
    kind: "eway_bill",
    title: "E-Way Bill Specimen",
    subtitle: "Pre-Seeded GST E-Way Bill Document",
  };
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

    // Upload to Google Drive via Supabase Edge Functions when authenticated
    try {
      const supabase = createSupabaseClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const entityType = input.kind === "eway_bill" ? "eway_bill" : input.kind.includes("unloading") ? "delivery_receipt" : "consignment";
        const { data: sessData } = await supabase.functions.invoke("create-upload-session", {
          body: {
            entityType,
            entityId: id,
            fileName: input.fileName || `${id}.bin`,
            mimeType: meta.mimeType,
            fileSize: blob.size,
          },
        });
        const uploadUrl = sessData?.uploadUrl as string | undefined;
        if (uploadUrl) {
          const putRes = await fetch(uploadUrl, {
            method: "PUT",
            headers: { "Content-Type": meta.mimeType },
            body: blob,
          });
          if (putRes.ok) {
            const putJson = await putRes.json().catch(() => ({}));
            const driveFileId = putJson?.id as string | undefined;
            if (driveFileId) {
              await supabase.functions.invoke("finalize-upload", {
                body: {
                  entityType,
                  entityId: id,
                  driveFileId,
                  fileName: meta.fileName,
                  fileSize: blob.size,
                  makePublic: entityType !== "eway_bill",
                },
              });
              meta.id = driveFileId;
            }
          }
        }
      }
    } catch (e) {
      console.warn("Drive upload skipped/fallback to local cache:", e);
    }

    await set(meta.id, { blob, meta } satisfies StoredMediaRecord, mediaStore);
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
      const inferred = inferSeedKind(id);

      if (
        inferred.kind === "loading_video" ||
        inferred.kind === "unloading_video"
      ) {
        const { blob } = await this.generateDevSampleVideo(
          inferred.kind === "unloading_video" ? 36 : 68,
          inferred.kind === "unloading_video"
            ? "SuryaNEXA Site Unloading Proof (Sample)"
            : "SuryaNEXA Loading Yard Proof (Sample)"
        );
        const meta: MediaAsset = {
          id,
          kind: inferred.kind,
          mimeType: blob.type || "video/webm",
          fileName: `${id}.webm`,
          sizeBytes: blob.size,
          durationSeconds: inferred.kind === "unloading_video" ? 36 : 68,
          capturedAt: new Date().toISOString(),
          latitude: 25.4358,
          longitude: 81.8463,
          locationMissing: false,
          isSimulated: true,
          createdAt: new Date().toISOString(),
        };
        await set(id, { blob, meta } satisfies StoredMediaRecord, mediaStore);
        return { blob, meta };
      }

      const blob = buildSeededDocumentBlob(
        id,
        inferred.title,
        inferred.subtitle
      );
      const meta: MediaAsset = {
        id,
        kind: inferred.kind,
        mimeType: "image/svg+xml",
        fileName: `${id}.svg`,
        sizeBytes: blob.size,
        capturedAt: new Date().toISOString(),
        latitude: 25.4358,
        longitude: 81.8463,
        locationMissing: false,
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
    simulatedDurationSeconds = 64,
    bannerText = "SuryaNEXA Loading Yard Proof (Sample)"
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
            ctx.font = "bold 17px sans-serif";
            ctx.fillText(bannerText, 42, 32);

            ctx.fillStyle = "#F59E0B";
            ctx.fillRect(28 + ((frame * 12) % 360), 108, 72, 46);

            ctx.fillStyle = "#D1FAE5";
            ctx.font = "14px monospace";
            ctx.fillText(`Plate: UP16AT4821 · Solar Street-Light Kit`, 28, 205);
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
            }, 950);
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
