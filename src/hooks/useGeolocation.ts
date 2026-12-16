"use client";

import { useCallback, useState } from "react";

export type GeolocationStatus =
  | "idle"
  | "requesting"
  | "granted"
  | "denied"
  | "unavailable";

export interface GeolocationState {
  status: GeolocationStatus;
  latitude?: number;
  longitude?: number;
  locationMissing: boolean;
  errorMessage?: string;
}

export function useGeolocation() {
  const [geo, setGeo] = useState<GeolocationState>({
    status: "idle",
    locationMissing: false,
  });

  const requestLocation = useCallback((): Promise<GeolocationState> => {
    if (
      typeof navigator === "undefined" ||
      !("geolocation" in navigator)
    ) {
      const state: GeolocationState = {
        status: "unavailable",
        locationMissing: true,
        errorMessage: "Geolocation is not supported on this browser/device.",
      };
      setGeo(state);
      return Promise.resolve(state);
    }

    setGeo((prev) => ({ ...prev, status: "requesting", errorMessage: undefined }));

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const state: GeolocationState = {
            status: "granted",
            latitude: Number(pos.coords.latitude.toFixed(6)),
            longitude: Number(pos.coords.longitude.toFixed(6)),
            locationMissing: false,
          };
          setGeo(state);
          resolve(state);
        },
        (err) => {
          const denied = err.code === err.PERMISSION_DENIED;
          const state: GeolocationState = {
            status: denied ? "denied" : "unavailable",
            locationMissing: true,
            errorMessage: denied
              ? "Location permission denied. Recording will be flagged as location missing."
              : "GPS signal unavailable. Recording will be flagged as location missing.",
          };
          setGeo(state);
          resolve(state);
        },
        {
          enableHighAccuracy: true,
          timeout: 8000,
          maximumAge: 60000,
        }
      );
    });
  }, []);

  const resetLocation = useCallback(() => {
    setGeo({ status: "idle", locationMissing: false });
  }, []);

  return {
    geo,
    requestLocation,
    resetLocation,
  };
}
