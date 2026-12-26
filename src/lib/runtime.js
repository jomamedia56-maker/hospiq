/**
 * Shared runtime configuration for web, PWA and Capacitor builds.
 * Native builds use the production HOSPIQ Worker/API unless overridden at build time.
 */
const isNative =
  typeof window !== 'undefined' &&
  (window.location.protocol === 'capacitor:' ||
    window.location.protocol === 'ionic:');

export const API_BASE_URL = (
  import.meta.env.VITE_API_URL ||
  (isNative ? 'https://hospiq.name.ng' : window.location.origin)
).replace(/\/+$/, '');

export const PUBLIC_API_BASE_URL = API_BASE_URL;
export const isNativeRuntime = isNative;
