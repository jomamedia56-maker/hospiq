/**
 * Shared runtime configuration for web, PWA and Capacitor builds.
 * Capacitor's native platform check is important because Android commonly
 * serves the bundled app over https://localhost rather than capacitor://.
 */
import { Capacitor } from "@capacitor/core";

const isNative =
  Capacitor.isNativePlatform() ||
  (typeof window !== "undefined" &&
    (window.location.protocol === "capacitor:" ||
      window.location.protocol === "ionic:"));

export const API_BASE_URL = (
  import.meta.env.VITE_API_URL ||
  (isNative ? "https://hospiq.name.ng" : window.location.origin)
).replace(/\\/+$/, "");

export const PUBLIC_API_BASE_URL = API_BASE_URL;
export const isNativeRuntime = isNative;
