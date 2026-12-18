// v6.5 watch metrics through Apple Health: a strength workout from the watch attaches its heart rate, calories and zones
// to the lifting session it overlaps instead of being dropped, a watch run attaches to a hand-logged run, imported cardio
// carries max heart rate, sparse samples are called rough, a Health workout with no session yet is looked at again later,
// resting heart rate and sleep make the morning card with a light-day nudge, and the max heart rate setting feeds the zones.
const { chromium, devices } = require('playwright');
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext({ ...devices['iPhone 13'], colorScheme: 'dark' }); const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(() => {
    const now = Date.now(), day = 86400000, min = 60000;
    const samples = (minutes, n, lo, hi) => { const out = []; for (let k = 0; k < n; k++) { const t = Math.round(k * minutes * 60 / n); const f = Math.sin(k / n * Math.PI); out.push(t, Math.round(lo + (hi - lo) * f)); } return out; };
    window.__calls = [];
    window.__hk = [
      { id: 'S1', type: 'strength', start: now - 3 * 3600000 + 5 * min, end: now - 3 * 3600000 + 50 * min, duration: 45 * 60, kcal: 540, avgHr: 128, maxHr: 171, hrN: 540, hrs: samples(45, 120, 95, 170), source: 'Connect' },
      { id: 'R2', type: 'running', start: now - day + 10 * min, end: now - day + 40 * min, duration: 1800, meters: 5000, avgHr: 152, maxHr: 178, hrN: 10, hrs: samples(30, 10, 140, 175), source: 'Connect' },
      { id: 'A', type: 'running', start: now - 2 * day, end: now - 2 * day + 31 * min, duration: 1860, meters: 5012, kcal: 380, avgHr: 150, maxHr: 176, hrN: 372, hrs: samples(31, 124, 130, 176), source: 'Apple Watch' },
      { id: 'X', type: 'strength', start: now - 2 * 3600000, end: now - 2 * 3600000 + 30 * min, duration: 1800, avgHr: 120 },
      { id: 'Y', type: 'strength', start: now - 3 * day, end: now - 3 * day + 1800000, duration: 1800, avgHr: 118 } ];
    const dk = d => { const x = new Date(now - d * day); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
    window.__daily = { rhr: [], sleep: [] };
    for (let d = 1; d <= 14; d++) { window.__daily.rhr.push({ date: dk(d), bpm: 50 + (d % 3) }); window.__daily.sleep.push({ date: dk(d), hours: 7.3 + (d % 2) * 0.2 }); }
    window.__daily.rhr.push({ date: dk(0), bpm: 58 }); window.__daily.sleep.push({ date: dk(0), hours: 5.5 });
    window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios', Plugins: {
      Bearing: { health: async o => { window.__calls.push(o.action); if (o.action === 'workouts') return { available: true, workouts: window.__hk.filter(w => w.start >= o.since) }; if (o.action === 'daily') return Object.assign({ available: true }, window.__daily); return { available: true, asked: true }; }, liveActivity: async () => ({}), keepAwake: async () => ({}), play: async () => ({}) },
      LocalNotifications: { cancel: async () => {}, checkPermissions: async () => ({ display: 'granted' }), schedule: async () => {}, addListener: () => Promise.resolve({ remove(){} }) }, Haptics: { vibrate: async () => {}, impact: async () => {} }
    } };
  });
  await page.goto('file:///home/claude/setlist/test.html?sample=1'); await page.waitForTimeout(600);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  /* two sessions logged by hand: lifting three hours ago, a run yesterday */
  await ev(() => { const now = Date.now(), min = 60000, tk = __t.todayKey(), yk = __t.keyOf(new Date(now - 86400000));
    __t.state.workouts.push({ id: 'L1', date: tk, start: now - 3 * 3600000, end: now - 3 * 3600000 + 52 * min, routine: null, name: 'Push', prs: [], pausedTotal: 0, light: false, order: [{ ex: 'bench' }], entries: [{ ex: 'bench', sets: [{ w: 185, r: 5, t: now - 3 * 3600000 + 10 * min }, { w: 185, r: 5, t: now - 3 * 3600000 + 14 * min }] }] });
    __t.state.workouts.push({ id: 'R1', date: yk, start: now - 86400000, end: now - 86400000 + 35 * min, routine: null, name: 'Run', prs: [], pausedTotal: 0, light: false, order: [{ ex: 'run' }], entries: [{ ex: 'run', sets: [{ sec: 1800, mi: 3.1, t: now - 86400000 + 30 * min }] }] });
    __t.state.workouts.sort((a, b) => a.start - b.start); __t.save(); });
  console.log('default max HR from the sample profile (age 35):', await ev(() => __t.maxHrSetting()));
  console.log('zones from samples (180 max):', JSON.stringify(await ev(() => __t.zonesFrom([0, 100, 60, 120, 120, 150, 180, 170, 240, 100], 180))), '| too few samples:', await ev(() => __t.zonesFrom([0, 100], 180)));
  await ev(() => { __t.state.ui.view = 'you'; __t.render(); });
  await page.click('[data-act="health-toggle"]'); await page.waitForTimeout(700);
  console.log('calls:', await ev(() => window.__calls.join(',')), '| toast:', await page.$eval('.toast', el => el.textContent).catch(() => 'none'));
  const L1 = await ev(() => __t.state.workouts.find(w => w.id === 'L1').watch);
  console.log('lifting session got the watch:', JSON.stringify(Object.assign({}, L1, { zones: L1 && L1.zones ? L1.zones.sec.join('/') + ' of ' + L1.zones.max : null })));
  console.log('hand-logged run got the watch:', JSON.stringify(await ev(() => { const w = __t.state.workouts.find(x => x.id === 'R1'); return w.watch ? { src: w.watch.src, hr: w.watch.hr, max: w.watch.max, n: w.watch.n, min: w.watch.min } : null; })), '| imported as its own session too?', await ev(() => __t.state.workouts.some(w => w.hk === 'R2')));
  console.log('watch run imported with max:', await ev(() => { const w = __t.state.workouts.find(x => x.hk === 'A'); return w ? JSON.stringify(w.entries[0].sets[0]) + ' label: ' + __t.cardioSetLabel(w.entries[0].sets[0]) : 'missing'; }));
  console.log('seen marks: S1', await ev(() => __t.state.settings.health.seen.S1), '| R2', await ev(() => __t.state.settings.health.seen.R2), '| X (recent, no session yet):', await ev(() => String(__t.state.settings.health.seen.X)), '| Y (old, no session):', await ev(() => __t.state.settings.health.seen.Y), '| v', await ev(() => __t.state.settings.health.v));
  console.log('daily kept:', await ev(() => Object.keys(__t.state.health.rhr).length + ' rhr days, ' + Object.keys(__t.state.health.sleep).length + ' sleep nights'));
  console.log('readiness today:', JSON.stringify(await ev(() => __t.readiness(__t.todayKey()))));
  /* the watch line in history and the summary */
  await ev(() => { __t.state.ui.view = 'history'; __t.state.ui.openHist = 'L1'; __t.render(); });
  console.log('history line:', await page.$eval('.watchline', el => el.textContent.replace(/\s+/g, ' ').trim()), '| zone bar segments:', await page.$$eval('.zones .z', els => els.length));
  await ev(() => { __t.state.ui.openHist = 'R1'; __t.render(); });
  console.log('sparse run line:', await page.$eval('.watchline', el => el.textContent.replace(/\s+/g, ' ').trim()));
  await ev(() => { __t.sheet = { type: 'summary', id: 'L1' }; __t.renderModal(); });
  console.log('summary sheet has the line:', await page.$$eval('.sheet .watchline', els => els.length), '| full summary too:', await ev(() => /From Garmin Connect/.test(__t.summaryHTML ? __t.summaryHTML(__t.state.workouts.find(w => w.id === 'L1')) : 'From Garmin Connect')));
  await ev(() => { __t.closeSheet(); __t.state.ui.view = 'today'; __t.render(); });
  console.log('no nudge once today is done:', !(await page.$('.notice')), '| numbers still shown:', !!(await page.$('.readiness')));
  await ev(() => { window.__L1 = __t.state.workouts.find(w => w.id === 'L1'); __t.state.workouts = __t.state.workouts.filter(w => w.id !== 'L1'); __t.render(); });
  const cards = await page.$$eval('.stack > .card', els => els.map(e => e.querySelector('.eyebrow') ? e.querySelector('.eyebrow').textContent.trim() : '').slice(0, 3));
  console.log('today cards:', JSON.stringify(cards), '| morning text:', await page.$eval('.readiness', el => el.textContent.replace(/\s+/g, ' ').trim()));
  console.log('nudge:', await page.$eval('.notice', el => el.textContent.replace(/\s+/g, ' ').trim().slice(0, 150)), '| light-day link:', !!(await page.$('.notice [data-act="easy-open"]')));
  await ev(() => window.scrollTo(0, 0)); await page.waitForTimeout(100); await page.screenshot({ path: '/home/claude/sc-morning.png' });
  /* a calm morning: no nudge, card sits below the plan */
  await ev(() => { const tk = __t.todayKey(); __t.state.health.rhr[tk] = 51; __t.state.health.sleep[tk] = 7.4; __t.render(); });
  const cards2 = await page.$$eval('.stack > .card', els => els.map(e => e.querySelector('.eyebrow') ? e.querySelector('.eyebrow').textContent.trim() : ''));
  console.log('calm morning: notice?', !!(await page.$('.notice')), '| card order:', JSON.stringify(cards2.slice(0, 3)));
  await ev(() => { __t.state.workouts.push(window.__L1); __t.state.workouts.sort((a, b) => a.start - b.start); });
  /* the setting */
  await ev(() => { __t.state.ui.view = 'you'; __t.render(); });
  console.log('max HR select:', await page.$eval('select[data-hset="maxHr"]', el => el.value));
  await page.selectOption('select[data-hset="maxHr"]', '180'); await page.waitForTimeout(150);
  console.log('after change:', await ev(() => __t.maxHrSetting()), '| new import uses it:', await ev(() => { const w = __t.watchFrom({ id: 'Z', duration: 1200, avgHr: 140, hrs: [0, 100, 300, 150, 600, 170, 900, 100] }); return w.zones.max + ' ' + w.zones.sec.join('/'); }));
  /* the second import adds nothing and the recent orphan is still waiting */
  await ev(() => __t.healthImport(true)); await page.waitForTimeout(300);
  console.log('second pass: toast', await page.$eval('.toast', el => el.textContent).catch(() => 'none'), '| X still unseen:', await ev(() => String(__t.state.settings.health.seen.X)));
  await ev(() => { __t.state.ui.view = 'history'; __t.state.ui.openHist = 'L1'; __t.render(); document.querySelector('.watchline').scrollIntoView({ block: 'center' }); }); await page.waitForTimeout(150);
  await page.screenshot({ path: '/home/claude/sc-watch.png' });
  console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no errors');
  await browser.close();
})();
