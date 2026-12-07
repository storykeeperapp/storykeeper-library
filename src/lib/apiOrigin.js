// The phone apps load the app from the device, where /api/... doesn't exist,
// so server calls there need the full website address. On the website it's "".
import { Capacitor } from "@capacitor/core";

export function apiOrigin() {
  try { if (Capacitor.isNativePlatform()) return "https://www.thestorykeeper.co"; } catch {}
  return "";
}
