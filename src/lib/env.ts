export type DataSourceMode = "mock" | "api";

const rawSource = (process.env.NEXT_PUBLIC_DATA_SOURCE || "mock")
  .trim()
  .toLowerCase();

export const DATA_SOURCE: DataSourceMode = rawSource === "api" ? "api" : "mock";
export const IS_LIVE_API = DATA_SOURCE === "api";
export const IS_MOCK_MODE = DATA_SOURCE === "mock";

export const API_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL || "")
  .trim()
  .replace(/\/+$/, "");

const parsedTimeout = Number(process.env.NEXT_PUBLIC_API_TIMEOUT_MS);
export const API_TIMEOUT_MS =
  Number.isFinite(parsedTimeout) && parsedTimeout >= 1000
    ? parsedTimeout
    : 15000;

export const WS_TRACKING_URL = (
  process.env.NEXT_PUBLIC_WS_TRACKING_URL || ""
)
  .trim()
  .replace(/\/+$/, "");

export const APP_ENV =
  (process.env.NEXT_PUBLIC_APP_ENV || process.env.NODE_ENV || "development").trim();

export function getEnvironmentConfig() {
  return {
    dataSource: DATA_SOURCE,
    isLiveApi: IS_LIVE_API,
    isMockMode: IS_MOCK_MODE,
    apiBaseUrl: API_BASE_URL,
    timeoutMs: API_TIMEOUT_MS,
    wsTrackingUrl: WS_TRACKING_URL,
    appEnv: APP_ENV,
  };
}
