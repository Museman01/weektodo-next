/* Run against the web preview: PREVIEW_URL=http://127.0.0.1:8080 node tests/primaryScenes.browser.cjs.
 * Optional PLAYWRIGHT_MODULE and CHROMIUM_PATH select a local installation. */
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = process.env.PREVIEW_URL || 'http://127.0.0.1:8080/';
const options = { executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox', '--disable-dev-shm-usage'] };
const motion = (target) => target.evaluate(el => ({
  keyframes: el.getAnimations().flatMap(animation => animation.effect.getKeyframes()),
  styles: getComputedStyle(el).animationName,
}));
(async () => {
  const browser = await chromium.launch(options);
  try {
    for (const reducedMotion of ['no-preference', 'reduce']) {
      const enabled = reducedMotion === 'no-preference';
      const context = await browser.newContext({
        viewport: { width: 390, height: 840 }, isMobile: true, hasTouch: true, locale: 'en-US', reducedMotion,
      });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.goto(url);
      const mobile = page.locator('.phone-planner');
      const tabs = mobile.locator('.phone-dock-destinations button');
      const heading = mobile.locator('.phone-title h1');
      await mobile.locator('.phone-add').waitFor();
      const today = await heading.textContent();
      await tabs.nth(1).click();
      assert.notEqual(await heading.textContent(), today);
      assert.equal((await motion(mobile.locator('.phone-title'))).styles !== 'none', enabled);
      const date = mobile.locator('.phone-week-grid button[aria-pressed=true]');
      const before = await date.getAttribute('aria-label');
      await mobile.locator('.phone-week-heading button').last().click();
      assert.notEqual(await date.getAttribute('aria-label'), before);
      const grid = await motion(mobile.locator('.phone-week-grid'));
      assert.equal(grid.styles !== 'none', enabled);
      if (enabled) assert.ok(grid.keyframes[0].transform.includes('10px'));
      await mobile.locator('.phone-week-heading button').first().click();
      assert.equal(await date.getAttribute('aria-label'), before);
      if (enabled) assert.ok((await motion(mobile.locator('.phone-week-grid'))).keyframes[0].transform.includes('-10px'));
      await tabs.nth(2).click();
      const index = mobile.locator('.phone-list-index');
      await index.waitFor();
      const firstList = index.locator('.phone-list-card').first();
      await firstList.click();
      const detail = mobile.locator('.phone-tasks');
      assert.equal((await motion(detail)).styles !== 'none', enabled);
      await detail.locator('.phone-section-title button').first().click();
      await index.waitFor();
      assert.equal((await motion(index)).styles !== 'none', enabled);
      assert.deepEqual(errors, []);
      await context.close();

      const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion, locale: 'en-US' });
      await desktop.goto(url);
      await desktop.locator('.desktop-quick-add').waitFor();
      await desktop.locator('.dated-panel > button').last().click();
      const rail = desktop.locator('#desktop-week-rail');
      if (enabled) await desktop.waitForTimeout(450);
      const beforeReturn = await rail.locator(':scope > *').nth(1).getAttribute('id');
      await desktop.locator('.rail-today').click();
      const todayList = rail.locator(':scope > *').nth(1);
      assert.notEqual(await todayList.getAttribute('id'), beforeReturn);
      assert.equal((await motion(rail)).keyframes.length > 0, enabled);
      assert.equal(await todayList.locator('.new-todo-input').evaluate(el => el === document.activeElement), true);
      assert.equal(await desktop.locator('#desktop-custom-rail').evaluate(el => getComputedStyle(el).scrollBehavior), enabled ? 'smooth' : 'auto');
      await desktop.close();
      console.log('Mobile navigation and desktop date jump:', reducedMotion);
    }
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
