const { spawnSync } = require("node:child_process");
const { mkdirSync } = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const dir = path.join(root, "public", "wasm");
mkdirSync(dir, { recursive: true });
const result = spawnSync(process.env.RUSTC || "rustc", [
  "--edition=2021", "--crate-type=cdylib", "--crate-name=planner_calendar",
  "--target=wasm32-unknown-unknown", "-C", "opt-level=z", "-C", "panic=abort",
  "-C", "strip=symbols", "-C", "target-cpu=mvp",
  path.join(root, "rust", "calendar", "lib.rs"), "-o", path.join(dir, "planner-calendar.wasm"),
], { stdio: "inherit" });
if (result.error) throw result.error;
process.exitCode = result.status === null ? 1 : result.status;
