const path = require("node:path");
const VueCliService = require("@vue/cli-service/lib/Service");
const pkg = require("../package.json");

// Vue CLI 4 loads each plugin before processing --skip-plugins. For the web
// build, leave out the desktop plugin so it never requires an Electron binary.
const devDependencies = { ...pkg.devDependencies };
delete devDependencies["vue-cli-plugin-electron-builder"];
const service = new VueCliService(path.resolve(__dirname, ".."), {
  pkg: { ...pkg, devDependencies },
});

service.run("build", { _: ["build"] }).then(() => {
  const { buildServiceWorker } = require("./pwa-assets.cjs");
  buildServiceWorker(path.resolve(__dirname, "../dist"));
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
