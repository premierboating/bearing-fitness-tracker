// v5.7 drinks reminder: scheduled as a daily repeat at the chosen time, moved when the time changes, cancelled when off, and a tap lands on the card.
const { chromium, devices } = require('playwright');
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext({ ...devices['iPhone 13'], colorScheme: 'dark' }); const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(() => {
    window.__calls = []; window.__tap = null;
    window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios', Plugins: {
      LocalNotifications: { cancel: async o => { window.__calls.push(['cancel', o.notifications.map(n => n.id)]); }, checkPermissions: async () => ({display: 'granted'}), schedule: async o => { window.__calls.push(['schedule', o.notifications.map(n => n.id + '@' + JSON.stringify(n.schedule))]); }, addListener: (ev, fn) => { window.__tap = fn; return Promise.resolve({remove(){}}); } },
      Haptics: { vibrate: async () => {}, impact: async () => {} }, Bearing: { liveActivity: async () => ({}), keepAwake: async () => ({}), play: async () => ({}) }
    } };
  });
  await page.goto('file:///home/claude/setlist/test.html?sample=1'); await page.waitForTimeout(500);
  const calls = () => page.evaluate(() => { const c = window.__calls.slice(); window.__calls.length = 0; return c.map(x => x[0] + ':' + JSON.stringify(x[1])).join(' | '); });
  console.log('boot:', await calls());
  await page.evaluate(() => { __t.state.ui.view = 'you'; __t.render(); });
  console.log('reminder row before drinks on:', !!(await page.$('[data-act="drinks-remind"]')));
  await page.click('[data-act="drinks-toggle"]'); await page.waitForTimeout(300); console.log('drinks on:', await calls(), '| row:', !!(await page.$('[data-act="drinks-remind"]')));
  await page.click('[data-act="drinks-remind"]'); await page.waitForTimeout(300); console.log('remind on:', await calls(), '| time select:', await page.$eval('[data-set="drinksRemindAt"]', el => el.options[el.selectedIndex].textContent));
  await page.selectOption('[data-set="drinksRemindAt"]', '1290'); await page.waitForTimeout(300); console.log('time 9:30 PM:', await calls());
  await page.evaluate(() => { __t.state.ui.view = 'you'; __t.render(); }); await page.click('[data-act="drinks-remind"]'); await page.waitForTimeout(300); console.log('remind off:', await calls());
  await page.click('[data-act="drinks-remind"]'); await page.waitForTimeout(300); await page.click('[data-act="drinks-toggle"]'); await page.waitForTimeout(300); console.log('drinks off cancels:', await calls());
  await page.click('[data-act="drinks-toggle"]'); await page.waitForTimeout(300); console.log('drinks back on reschedules:', await calls());
  await page.evaluate(() => { __t.state.ui.view = 'progress'; __t.render(); window.__tap({notification: {id: 8}}); }); await page.waitForTimeout(400);
  console.log('tap lands on:', await page.evaluate(() => __t.state.ui.view), '| drinks card visible:', !!(await page.$('[data-act="drink-add"]')));
  console.log(errs.length ? 'ERRORS: ' + errs.join('\n') : 'no errors'); await browser.close();
})();
