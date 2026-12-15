const loopback = (host) => ["localhost", "127.0.0.1", "[::1]"].includes(host);
const error = (code) => Object.assign(new Error(code), { code });
export const webDavFile = "WeekToDo-sync.json";

export function syncEndpoint(input, originHost = "") {
  let url;
  try { url = new URL(input.trim()); } catch { throw error("badAddress"); }
  const local = url.protocol === "http:" && loopback(url.hostname) && loopback(originHost);
  if (!(url.protocol === "https:" || local) || url.search || url.hash || url.username || url.password) throw error("badAddress");
  url.pathname = url.pathname.replace(/\/+$/, "") + "/" + webDavFile;
  return url.href;
}

export function validRevision(value) {
  return /^"[^"\x00-\x20\x7F]+"$/.test(value || "");
}

export function authorizationFor(user, secret) {
  if (!secret) throw error("missingToken");
  if (!user.trim() || user.includes(":")) throw error("davAccount");
  const bytes = new TextEncoder().encode(user.trim() + ":" + secret);
  let ascii = "";
  for (const byte of bytes) ascii += String.fromCharCode(byte);
  return "Basic " + btoa(ascii);
}
