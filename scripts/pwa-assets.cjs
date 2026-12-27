const { createHash } = require("node:crypto");
const { readFileSync, readdirSync, writeFileSync } = require("node:fs");
const path = require("node:path");

function scan(directory, prefix = "") {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith(".") || entry.name === "sw.js" || /\.(map|zip)$/.test(entry.name)) return [];
    return entry.isDirectory()
      ? scan(path.join(directory, entry.name), prefix + entry.name + "/")
      : [prefix + entry.name];
  });
}

function buildServiceWorker(dist) {
  const all = scan(dist).sort();
  const optionalFonts = all.filter((name) => name === "fonts/planner-cjk.css" || /^fonts\/cjk\/.*\.woff2$/.test(name));
  // Desktop tray assets are not used by the web application. Some hosts redirect Unicode/encoded paths across scopes.
  const assets = all.filter((name) => !optionalFonts.includes(name) && !/^trayIcon.*\.(?:png|ico)$/i.test(name));
  if (!assets.includes("index.html") || !assets.some((name) => /^js\/app\..+\.js$/.test(name))) {
    throw new Error("Offline builds require index.html and the webpack application bundle.");
  }
  let template = readFileSync(path.join(__dirname, "../public/sw.js"), "utf8");
  // Preview deployments change frequently. Activate the coherently cached shell
  // immediately, while production keeps its existing offline update behavior.
  if (process.env.VUE_APP_WEBDAV_PREVIEW === "1") {
    const install = 'cache.addAll([...urls].map((url) => new Request(url, { cache: "reload" })))';
    if (!template.includes(install)) throw new Error("Preview service worker install hook not found.");
    template = template.replace(install, install + ".then(() => self.skipWaiting())");
  }
  const hash = createHash("sha256").update(template);
  all.forEach((name) => hash.update(name + "\0").update(readFileSync(path.join(dist, name))));
  const revision = hash.digest("hex").slice(0, 16);
  writeFileSync(path.join(dist, "sw.js"), template
    .replace('"__BUILD_REVISION__"', JSON.stringify(revision))
    .replace('["__BUILD_ASSETS__"]', JSON.stringify(assets))
    .replace('["__OPTIONAL_FONTS__"]', JSON.stringify(optionalFonts)));
  return { revision, assets };
}

module.exports = { buildServiceWorker };
