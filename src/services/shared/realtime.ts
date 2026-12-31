import { IS_LIVE_API, WS_TRACKING_URL } from "@/lib/env";

export type RealtimeTopic =
  | "consignments"
  | "notifications"
  | "vendor-notifications"
  | "tracking"
  | "alerts";

export type ConnectionState = "connected" | "polling" | "reconnecting" | "offline" | "paused";

export interface RealtimeSubscriptionOptions<TPayload = unknown> {
  topic: RealtimeTopic;
  onMessage: (payload?: TPayload) => void;
  onStatusChange?: (status: ConnectionState) => void;
  pollIntervalMs?: number;
  pollFn?: () => Promise<TPayload | void>;
}

const TOPIC_TO_EVENT: Record<RealtimeTopic, string> = {
  consignments: "suryanexa:consignments-updated",
  notifications: "suryanexa:notifications-updated",
  "vendor-notifications": "suryanexa:vendor-notifications-updated",
  tracking: "suryanexa:tracking-updated",
  alerts: "suryanexa:alerts-updated",
};

/**
 * Unified realtime subscription abstraction.
 * - Mock mode: listens to in-tab CustomEvents + cross-tab storage events.
 * - Live mode: attempts WebSocket (when WS_TRACKING_URL is configured) with exponential backoff
 *   and falls back gracefully to polling. Automatically pauses when the tab is hidden.
 */
export function subscribeRealtime<TPayload = unknown>(
  options: RealtimeSubscriptionOptions<TPayload>
): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  const { topic, onMessage, onStatusChange, pollIntervalMs = 10000, pollFn } = options;
  let disposed = false;
  let ws: WebSocket | null = null;
  let reconnectAttempt = 0;
  let reconnectTimer: number | null = null;
  let pollTimer: number | null = null;

  const setState = (s: ConnectionState) => {
    if (!disposed) onStatusChange?.(s);
  };

  const stopPolling = () => {
    if (pollTimer !== null) {
      window.clearInterval(pollTimer);
      pollTimer = null;
    }
  };

  const startPolling = () => {
    if (!pollFn || pollTimer !== null || disposed) return;
    setState("polling");
    pollTimer = window.setInterval(() => {
      if (document.hidden || !navigator.onLine || disposed) return;
      void pollFn().then((res) => {
        if (!disposed && res !== undefined) onMessage(res as TPayload);
      });
    }, pollIntervalMs);
  };

  // Mock / cross-tab event listener (always useful for instant local UI sync)
  const eventName = TOPIC_TO_EVENT[topic];
  const onCustom = (e: Event) => {
    if (disposed) return;
    const detail = (e as CustomEvent<TPayload>).detail;
    onMessage(detail);
  };
  const onStorage = () => {
    if (disposed) return;
    onMessage(undefined);
  };

  window.addEventListener(eventName, onCustom);
  window.addEventListener("storage", onStorage);

  const connectLiveWs = () => {
    if (disposed || !IS_LIVE_API || !WS_TRACKING_URL || topic !== "tracking") {
      if (IS_LIVE_API && pollFn) startPolling();
      else setState(navigator.onLine ? "connected" : "offline");
      return;
    }

    if (!navigator.onLine) {
      setState("offline");
      return;
    }

    try {
      ws = new WebSocket(`${WS_TRACKING_URL}?topic=${encodeURIComponent(topic)}`);
      ws.onopen = () => {
        reconnectAttempt = 0;
        stopPolling();
        setState("connected");
      };
      ws.onmessage = (evt) => {
        if (disposed) return;
        try {
          onMessage(JSON.parse(String(evt.data)) as TPayload);
        } catch {
          // ignore malformed frame
        }
      };
      ws.onclose = () => {
        if (disposed || document.hidden) return;
        startPolling();
        const backoff = Math.min(30000, 1000 * 2 ** reconnectAttempt);
        reconnectAttempt += 1;
        setState("reconnecting");
        reconnectTimer = window.setTimeout(connectLiveWs, backoff);
      };
      ws.onerror = () => {
        ws?.close();
      };
    } catch {
      startPolling();
    }
  };

  const onVisibility = () => {
    if (document.hidden) {
      stopPolling();
      ws?.close();
      setState("paused");
    } else if (navigator.onLine) {
      connectLiveWs();
    }
  };

  const onOnline = () => {
    if (!disposed && !document.hidden) connectLiveWs();
  };
  const onOffline = () => {
    stopPolling();
    ws?.close();
    setState("offline");
  };

  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("online", onOnline);
  window.addEventListener("offline", onOffline);

  connectLiveWs();

  return () => {
    disposed = true;
    stopPolling();
    if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
    ws?.close();
    window.removeEventListener(eventName, onCustom);
    window.removeEventListener("storage", onStorage);
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("online", onOnline);
    window.removeEventListener("offline", onOffline);
  };
}
