const repository = "Museman01/weektodo-next";
export const latestReleaseEndpoint = `https://api.github.com/repos/${repository}/releases/latest`;
const baseReleaseUrl = `https://github.com/${repository}/releases/tag/`;

function parseVersion(version) {
  if (typeof version !== "string") throw new Error("Invalid release version");
  const parts = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([\dA-Za-z-]+(?:\.[\dA-Za-z-]+)*))?(?:\+[\dA-Za-z-]+(?:\.[\dA-Za-z-]+)*)?$/.exec(version);
  if (!parts) throw new Error("Invalid release version");
  return { core: parts.slice(1, 4).map(BigInt), pre: parts[4]?.split(".") };
}

export function compareReleaseVersions(a, b) {
  const x = parseVersion(a), y = parseVersion(b);
  for (let i = 0; i < 3; i++) {
    if (x.core[i] !== y.core[i]) return x.core[i] > y.core[i] ? 1 : -1;
  }
  if (!x.pre || !y.pre) return Number(!x.pre) - Number(!y.pre);
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const p = x.pre[i], q = y.pre[i];
    if (p === q) continue;
    if (p == null || q == null) return p == null ? -1 : 1;
    const digits = /^\d+$/;
    if (digits.test(p) && digits.test(q)) {
      if (BigInt(p) === BigInt(q)) continue;
      return BigInt(p) > BigInt(q) ? 1 : -1;
    }
    if (digits.test(p) !== digits.test(q)) return digits.test(p) ? -1 : 1;
    return p > q ? 1 : -1;
  }
  return 0;
}

export async function checkLatestRelease(currentVersion, signal, request = fetch) {
  const response = await request(latestReleaseEndpoint, { signal, cache: "no-store" });
  if (!response.ok) throw new Error("Release check failed");
  const release = await response.json();
  if (!release || release.draft || release.prerelease) throw new Error("Invalid stable release");
  const tag = release.tag_name;
  const newer = compareReleaseVersions(tag, currentVersion) > 0;
  return { newer, latest: tag.replace(/^v/, ""), url: baseReleaseUrl + encodeURIComponent(tag) };
}
