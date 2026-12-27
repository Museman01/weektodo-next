const success = new Set(["current", "uploaded", "downloaded"]);
const warnings = new Set(["conflict", "remoteMissing", "autoNeedsSetup", "badAddress", "missingToken",
  "unreachable", "denied", "changed", "tooLarge", "invalidData", "davFolder", "davAccount",
  "davRevision", "failed"]);

/** Only claim a live connection after this session has actually checked it. */
export function syncPresentation({ address, account, token, status, busy, autoEnabled, online = true }) {
  if (busy) return { label: "syncing", icon: "bi-arrow-repeat", tone: "working" };
  if (!address || !account?.trim()) return { label: "off", icon: "bi-cloud", tone: "neutral" };
  if (status === "remoteAvailable") return { label: "pending", icon: "bi-cloud-download", tone: "warning" };
  if (warnings.has(status)) return { label: "warning", icon: "bi-exclamation-triangle", tone: "warning" };
  if (!online) return { label: "offline", icon: "bi-cloud-slash", tone: "warning" };
  if (status === "syncBusy") return { label: "pending", icon: "bi-clock", tone: "working" };
  if (!token) return { label: "reconnect", icon: "bi-cloud-slash", tone: "neutral" };
  if (autoEnabled) return { label: "automatic", icon: "bi-cloud-check", tone: "success" };
  if (success.has(status)) return { label: "synced", icon: "bi-cloud-check", tone: "success" };
  if (status === "connectionReady" || status === "davConnectionEmpty") {
    return { label: "connected", icon: "bi-cloud-check", tone: "neutral" };
  }
  return { label: "ready", icon: "bi-cloud", tone: "neutral" };
}

export function formatSyncTime(timestamp, locale) {
  if (!Number.isFinite(timestamp) || timestamp <= 0 || !Number.isFinite(new Date(timestamp).getTime())) return "";
  return new Intl.DateTimeFormat(locale, {
    month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
  }).format(timestamp);
}
