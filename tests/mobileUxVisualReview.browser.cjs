const {execFileSync}=require("node:child_process");
process.env.PLAYWRIGHT_MODULE="/tmp/mobile-ux/node_modules/playwright";
for(const file of ["tests/plannerSubtaskSearch.browser.cjs","tests/plannerOverlayDrawer.browser.cjs"])execFileSync(process.execPath,[file],{env:process.env,stdio:"inherit"});
