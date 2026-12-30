const {execFileSync}=require("node:child_process");
process.env.PLAYWRIGHT_MODULE="/tmp/mobile-ux/node_modules/playwright";
for(const f of ["tests/plannerSubtaskSearch.browser.cjs","tests/plannerTaskMenu.browser.cjs","tests/plannerListOrder.browser.cjs"])execFileSync(process.execPath,[f],{env:process.env,stdio:"inherit"});
