const revision = "__BUILD_REVISION__";
const assets = ["__BUILD_ASSETS__"];
const optionalFonts = new Set(["__OPTIONAL_FONTS__"].map((name) => new URL(name, self.registration.scope).href));
const prefix = "weektodo-shell-" + self.registration.scope + ":";
const key = prefix + revision;
const home = new URL(self.registration.scope).href;
const index = new URL("index.html", home).href;
// Cache the canonical directory URL, not the redirected index file.
// Redirected responses cannot be replayed for manual-redirect navigations.
const urls = new Set(assets.map((name) => new URL(name, home).href).map((url) => url === index ? home : url));
const entryPath = new URL(home).pathname;
const indexPath = new URL(index).pathname;

const entryAliases = ["mobile", "mobile-glass", "demo", "sync-preview", "motion", "settings-preview", "theme-preview", "about-preview", "webdav-preview", "controls-preview", "controls-demo", "tasks-preview", "tasks-demo", "planner-preview", "planner-demo", "press-demo", "press-preview", "workspace-preview", "workspace-demo", "settings-layout", "settings-layout-demo", "sidebar-preview", "sidebar-demo", "font-preview", "font-demo", "appearance-preview", "appearance-demo", "color-mode-preview", "color-mode-demo", "planner-help-preview", "planner-help-demo", "type-preview", "type-demo"];
const entries = new Set([entryPath, indexPath, ...entryAliases.map((path) => entryPath + path)]);
// This dedicated preview uses a stable review alias. Do not change the production scope.
if (entryPath === "/next-preview-20270101-glass/") entries.add(entryPath + "review");

self.addEventListener("message", (event) => {
  if (event.data?.type !== "verify-offline" || !event.ports?.[0]) return;
  const send = (ready) => event.ports[0].postMessage({ ready });
  if (!entries.has(event.data.path)) { send(false); return; }
  event.waitUntil(caches.open(key)
    .then((cache) => cache.match(home))
    .then((response) => send(Boolean(response)), () => send(false)));
});

self.addEventListener("install", (event) => {
  if (revision === "__BUILD_REVISION" + "__") {
    event.waitUntil(Promise.reject(new Error("Offline shell has not been built.")));
    return;
  }
  event.waitUntil(caches.open(key).then((cache) =>
    cache.addAll([...urls].map((url) => new Request(url, { cache: "reload" })))
  ));
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((name) => name.startsWith(prefix) && name !== key)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || request.headers.has("range")) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Serve a coherent shell, never a mixture of bundles from two revisions.
  if (request.mode === "navigate" && entries.has(url.pathname)) {
    event.respondWith(caches.open(key).then(async (cache) => {
      const cached = await cache.match(home);
      return cached && !cached.redirected ? cached : fetch(request);
    }));
  } else if (optionalFonts.has(url.href)) {
    event.respondWith(caches.open(key).then(async (cache) => {
      const hit = await cache.match(request);
      if (hit) return hit;
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone()).catch(() => {});
      return response;
    }).catch(() => fetch(request)));
  } else if (urls.has(url.href)) {
    event.respondWith(caches.open(key).then(async (cache) => (await cache.match(request)) || fetch(request)));
  }
});
