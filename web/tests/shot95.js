// v6.2 Apple Health: the You switch asks Health and imports, workouts map to the library (indoor variants, skipped strength),
// duplicates by Health id and by a hand-logged session nearby are left out, imports count toward plan runs, and the website shows why it is phone-only.
const { chromium, devices } = require('playwright');
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext({ ...devices['iPhone 13'], colorScheme: 'dark' }); const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(() => {
    window.__calls = []; const now = Date.now(), day = 86400000;
    window.__hk = [
      { id: 'A', type: 'running', start: now - 2 * day, end: now - 2 * day + 1860000, duration: 1860, meters: 5012, kcal: 380, avgHr: 152, source: 'Apple Watch' },
      { id: 'B', type: 'running', indoor: true, start: now - 1 * day, end: now - 1 * day + 1500000, duration: 1500, meters: 4000, source: 'Apple Watch' },
      { id: 'C', type: 'cycling', start: now - 3 * day, end: now - 3 * day + 3600000, duration: 3600, meters: 32000, avgHr: 138 },
      { id: 'D', type: 'strength', start: now - 3 * day + 7200000, end: now - 3 * day + 9000000, duration: 1800 },
      { id: 'E', type: 'swimming', start: now - 4 * day, end: now - 4 * day + 1800000, duration: 1800, meters: 1500 },
      { id: 'F', type: 'other', start: now - 5 * day, end: now - 5 * day + 600000, duration: 600 } ];
    window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios', Plugins: {
      Bearing: { health: async o => { window.__calls.push(o.action); if (o.action === 'workouts') return { available: true, workouts: window.__hk.filter(w => w.start >= o.since) }; return { available: true, asked: true }; }, liveActivity: async () => ({}), keepAwake: async () => ({}), play: async () => ({}) },
      LocalNotifications: { cancel: async () => {}, checkPermissions: async () => ({ display: 'granted' }), schedule: async () => {}, addListener: () => Promise.resolve({ remove(){} }) }, Haptics: { vibrate: async () => {}, impact: async () => {} }
    } };
  });
  await page.goto('file:///home/claude/setlist/test.html?sample=1'); await page.waitForTimeout(600);
  const ev = fn => page.evaluate(fn);
  console.log('boot calls with Health off:', await ev(() => window.__calls.join(',')) || 'none');
  await ev(() => { __t.state.ui.view = 'you'; __t.render(); });
  console.log('settings row:', await page.$eval('[data-act="health-toggle"]', el => el.closest('.between').textContent.replace(/\s+/g, ' ').trim().slice(0, 90)));
  const before = await ev(() => __t.state.workouts.length);
  await page.click('[data-act="health-toggle"]'); await page.waitForTimeout(600);
  console.log('toggle calls:', await ev(() => window.__calls.join(',')), '| on:', await ev(() => __t.healthOn()), '| toast:', await page.$eval('.toast', el => el.textContent).catch(() => 'none'));
  const added = await ev(() => __t.state.workouts.filter(w => w.hk).map(w => w.entries[0].ex + ':' + w.entries[0].sets[0].sec + 's:' + w.entries[0].sets[0].mi + 'mi' + (w.entries[0].sets[0].hr ? ':' + w.entries[0].sets[0].hr + 'bpm' : '') + ':' + w.hk));
  console.log('imported:', added.join(' | '), '| total', before, '→', await ev(() => __t.state.workouts.length));
  console.log('seen map:', await ev(() => JSON.stringify(__t.state.settings.health.seen)), '| count:', await ev(() => __t.state.settings.health.count));
  console.log('settings row now:', await page.$eval('[data-act="health-toggle"]', el => el.closest('.between').textContent.replace(/\s+/g, ' ').trim().slice(0, 110)), '| check now:', !!(await page.$('[data-act="health-import"]')));
  await page.click('[data-act="health-import"]'); await page.waitForTimeout(400);
  console.log('second import adds nothing:', await ev(() => __t.state.workouts.filter(w => w.hk).length), '| toast:', await page.$eval('.toast', el => el.textContent).catch(() => 'none'));
  // A new Health run near a hand-logged one is skipped; a brand new one lands
  await ev(() => { const now = Date.now(); const hand = { id: 'hand1', date: __t.todayKey(), start: now - 3600000, end: now - 1800000, routine: null, name: 'Run', prs: [], pausedTotal: 0, light: false, order: [{ ex: 'run' }], entries: [{ ex: 'run', sets: [{ sec: 1800, mi: 3.2, t: now - 1800000 }] }] }; __t.state.workouts.push(hand);
    window.__hk.push({ id: 'G', type: 'running', start: now - 3600000 + 300000, end: now - 1800000, duration: 1500, meters: 5000 }); window.__hk.push({ id: 'H', type: 'walking', start: now - 20000000, end: now - 18000000, duration: 2000, meters: 2500 }); });
  await ev(() => __t.healthImport(true)); await page.waitForTimeout(300);
  console.log('near-duplicate skipped, walk added:', await ev(() => __t.state.workouts.filter(w => w.hk).map(w => w.hk).join(',')), '| G marked seen:', await ev(() => __t.state.settings.health.seen.G));
  console.log('set label with HR:', await ev(() => { const w = __t.state.workouts.find(x => x.hk === 'A'); return document.body.textContent.includes('152 bpm') || (w && w.entries[0].sets[0].hr === 152); }));
  // A plan run counts as done when Health brings the run in
  await ev(() => { const d = new Date(); d.setDate(d.getDate() + 7 * 12); const p = __t.buildProgram({ dist: 13.1, date: d.toISOString().slice(0, 10), base: 15, days: 4, longDow: new Date().getDay(), recent: null }); __t.state.program = p; });
  console.log('plan run today before:', await ev(() => { const r = __t.programRunOn(__t.todayKey()); return r ? r.kind + ' ' + r.mi + ' done=' + !!__t.runDone(r) : 'none'; }));
  await ev(() => { const now = Date.now(); const r = __t.programRunOn(__t.todayKey()); window.__hk.push({ id: 'I', type: 'running', start: now - 10000000, end: now - 10000000 + 3600000, duration: 3600, meters: (r ? r.mi : 6) * 1609.34 }); });
  await ev(() => __t.healthImport(true)); await page.waitForTimeout(300);
  console.log('plan run after Health import:', await ev(() => { const r = __t.programRunOn(__t.todayKey()); return r ? 'done=' + !!__t.runDone(r) : 'none'; }));
  await page.click('[data-act="health-toggle"]'); await page.waitForTimeout(200); console.log('off again:', await ev(() => !__t.healthOn()));
  // Website build: the row explains, no toggle
  const ctx2 = await browser.newContext({ ...devices['iPhone 13'], colorScheme: 'dark' }); const p2 = await ctx2.newPage(); p2.on('pageerror', e => errs.push(e.message));
  await p2.goto('file:///home/claude/setlist/test.html?sample=1'); await p2.waitForTimeout(500); await p2.evaluate(() => { __t.state.ui.view = 'you'; __t.render(); });
  console.log('website:', await p2.evaluate(() => { const el = Array.from(document.querySelectorAll('.between')).find(e => /Apple Health/.test(e.textContent)); return el ? el.textContent.replace(/\s+/g, ' ').trim().slice(0, 80) + ' | toggle: ' + !!el.querySelector('[data-act="health-toggle"]') : 'missing'; }));
  console.log(errs.length ? 'ERRORS: ' + errs.join('\n') : 'no errors'); await browser.close();
})();
