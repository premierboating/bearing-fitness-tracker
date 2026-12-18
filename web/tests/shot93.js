// v6.0 running: the race plan (builder, preview, save, today's run, done marks, edit and remove), distance and pace targets
// in routines and the workout screen, the race goal, the weekly run tile, distance-aware imports, and the sync merge.
const { chromium, devices } = require('playwright');
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext({ ...devices['iPhone 13'], colorScheme: 'dark' }); const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file:///home/claude/setlist/test.html?sample=1'); await page.waitForTimeout(500);
  const ev = fn => page.evaluate(fn);
  const today = await ev(() => __t.todayKey()), dow = new Date(today + 'T12:00:00').getDay();
  const raceDate = (() => { const d = new Date(today + 'T12:00:00'); d.setDate(d.getDate() + 7 * 18); return d.toISOString().slice(0, 10); })();
  await ev(() => { __t.state.ui.view = 'plan'; __t.render(); });
  console.log('race card:', await page.$eval('[data-act="race-build"]', el => el.closest('.card').textContent.replace(/\s+/g, ' ').trim().slice(0, 80)));
  await page.click('[data-act="race-build"]'); await page.waitForTimeout(200);
  console.log('builder:', await page.$eval('.sheet .h2', el => el.textContent), '| fields:', await page.$$eval('[data-race]', els => els.map(e => e.dataset.race).join(',')));
  await page.selectOption('select[data-race="dist"]', '26.2'); await page.fill('input[data-race="date"]', raceDate); await page.dispatchEvent('input[data-race="date"]', 'change');
  await page.selectOption('select[data-race="base"]', '20'); await page.selectOption('select[data-race="days"]', '5'); await page.selectOption('select[data-race="longDow"]', String(dow));
  await page.selectOption('select[data-race="recentMi"]', '6.2'); await page.waitForTimeout(150);
  console.log('time selects shown:', await page.$$eval('select[data-race="h"], select[data-race="m"], select[data-race="s"]', els => els.length));
  await page.selectOption('select[data-race="m"]', '52'); await page.waitForTimeout(100);
  console.log('draft:', await ev(() => JSON.stringify({ dist: __t.sheet.draft.dist, base: __t.sheet.draft.base, days: __t.sheet.draft.days, longDow: __t.sheet.draft.longDow, recentMi: __t.sheet.draft.recentMi, recentSec: __t.sheet.draft.recentSec })));
  await page.click('[data-act="race-preview"]'); await page.waitForTimeout(250);
  console.log('preview:', await page.$eval('.sheet .h2', el => el.textContent), '|', await page.$eval('.sheet p.small', el => el.textContent.slice(0, 120)));
  console.log('paces box:', await page.$eval('.sheet .notice', el => el.textContent.slice(0, 160)));
  console.log('week rows:', await page.$$eval('.sheet .prline', els => els.length), '| first:', await page.$eval('.sheet .prline', el => el.textContent.replace(/\s+/g, ' ').trim().slice(0, 110)));
  await page.click('[data-act="race-save"]'); await page.waitForTimeout(300);
  console.log('saved:', await ev(() => { const p = __t.program(); return p ? p.name + ' ' + p.weeks + 'w peak ' + p.peak + ' runs ' + p.runs.length : 'none'; }), '| race goal:', await ev(() => (__t.state.goals.filter(g => g.type === 'race').map(g => __t.goalTitle(g)))[0] || 'none'), '| toast:', await page.$eval('.toast', el => el.textContent).catch(() => 'none'));
  console.log('plan card:', await page.$eval('[data-act="race-open"]', el => el.closest('.card').textContent.replace(/\s+/g, ' ').trim().slice(0, 140)));
  // Today: the long run falls today
  await ev(() => { __t.state.ui.view = 'today'; __t.render(); }); await page.waitForTimeout(150);
  const pr = await ev(() => { const r = __t.programRunOn(__t.todayKey()); return r ? { kind: r.kind, mi: r.mi, pace: r.pace } : null; });
  console.log('today run:', JSON.stringify(pr), '| title:', await page.$eval('.title', el => el.textContent), '| card:', await page.$eval('[data-act="start-run"]', el => el.closest('.card').textContent.replace(/\s+/g, ' ').trim().slice(0, 150)));
  await page.click('[data-act="start-run"]'); await page.waitForTimeout(300);
  console.log('workout:', await ev(() => ({ view: __t.state.ui.view, name: __t.state.active.name, pr: !!__t.state.active.pr, entries: __t.state.active.entries.length, draft: __t.state.active.entries[0].draft.mi + ' mi ' + __t.state.active.entries[0].draft.min + ' min', rec: __t.state.active.entries[0].rec.code })));
  console.log('eyebrow:', await page.$eval('.card.focus .eyebrow', el => el.textContent), '| today line:', await page.$eval('.tl .today', el => el.textContent), '| why:', await page.$eval('.tl .why', el => el.textContent.slice(0, 90)));
  await page.click('[data-act="log"]'); await page.waitForTimeout(200); console.log('logged set:', await ev(() => JSON.stringify(__t.state.active.entries[0].sets[0]).replace(/"t":\d+,?/, '')));
  await ev(() => __t.finish()); await page.waitForTimeout(300);
  console.log('after finish: w.pr', await ev(() => !!__t.state.workouts[__t.state.workouts.length - 1].pr), '| run done:', await ev(() => !!__t.runDone(__t.programRunOn(__t.todayKey()))), '| today card gone:', !(await page.$('[data-act="start-run"]')));
  await ev(() => { __t.sheet = null; __t.renderModal(); __t.state.ui.view = 'plan'; __t.render(); }); await page.waitForTimeout(150);
  console.log('plan card after run:', /✓/.test(await page.$eval('[data-act="race-open"]', el => el.closest('.card').textContent)));
  // Race goal progress with a projection from that run
  console.log('race goal:', await ev(() => { const g = __t.state.goals.find(x => x.type === 'race'); const p = __t.goalProgress(g); return p.line + ' || ' + p.pace; }));
  // Whole plan sheet, edit, remove
  await page.click('[data-act="race-open"]'); await page.waitForTimeout(200);
  console.log('plan sheet weeks:', await page.$$eval('.sheet .prline', els => els.length), '| edit/remove:', !!(await page.$('[data-act="race-edit"]')), !!(await page.$('[data-act="race-remove"]')));
  await page.click('[data-act="race-edit"]'); await page.waitForTimeout(200);
  console.log('edit prefilled:', await ev(() => JSON.stringify({ dist: __t.sheet.draft.dist, base: __t.sheet.draft.base, recentSec: __t.sheet.draft.recentSec })), '| header:', await page.$eval('.sheet .h2', el => el.textContent));
  await page.click('[data-act="close"]'); await page.waitForTimeout(100);
  // Routine editor: distance and pace selects on the sample Run routine
  await page.click('[data-act="edit-routine"][data-rid="run"]'); await page.waitForTimeout(200);
  console.log('run routine opts:', await page.$$eval('.rrow.cardio .opts label', els => els.map(e => e.textContent.trim().split(/\d|Open/)[0]).join(',')));
  await page.selectOption('select[data-ritem="mi"]', '6.2'); await page.waitForTimeout(150);
  console.log('after distance: pace select', !!(await page.$('select[data-ritem="pace"]')), '| item:', await ev(() => JSON.stringify(__t.state.routines.find(r => r.id === 'run').items[0])));
  await page.selectOption('select[data-ritem="pace"]', '570'); await page.waitForTimeout(150);
  console.log('after pace:', await ev(() => JSON.stringify(__t.state.routines.find(r => r.id === 'run').items[0])));
  await page.click('[data-act="close"]'); await page.waitForTimeout(100);
  await ev(() => { __t.state.plan[new Date().getDay()] = ['run']; const tk = __t.todayKey(); window.__keep = __t.state.workouts.filter(w => w.date === tk); __t.state.workouts = __t.state.workouts.filter(w => w.date !== tk); __t.state.ui.view = 'today'; __t.render(); }); await page.waitForTimeout(150);
  console.log('plan item line:', await page.$$eval('.between .num', els => els.map(e => e.textContent).filter(t => /mi|km/.test(t))[0]));
  await ev(() => { __t.state.workouts = __t.state.workouts.concat(window.__keep); });
  // The weekly run tile
  await ev(() => { __t.state.settings.metrics.runWeek = true; __t.render(); }); await page.waitForTimeout(100);
  console.log('run tile:', await page.$$eval('.tile', els => els.filter(e => /Run this week/.test(e.textContent)).map(e => e.textContent.replace(/\s+/g, ' ').trim()).join(' | ')));
  // Imports understand distance and pace
  console.log('import distance:', await ev(() => JSON.stringify([__t.impMiles({ distance: 6, distance_unit: 'mi' }), __t.impMiles({ distance: 10, distance_unit: 'km' }), __t.impMiles({ distance: 1000, distance_unit: 'm' }), __t.impPace({ pace: '9:30/mi' }), __t.impPace({ pace: '5:40 per km' }), __t.impPace({ pace: 'easy' })])));
  console.log('import row:', await ev(() => { const p = __t.impPrepare({ name: 'Plan', notes: '', days: [{ name: 'Tue', weekday: 2, rest: false, exercises: [{ name: 'Run', kind: 'cardio', muscle: 'cardio', equipment: '', sets: 1, reps_lo: 0, reps_hi: 0, to_failure: false, seconds: 0, minutes: 0, distance: 6, distance_unit: 'mi', pace: '9:30/mi', superset_with_next: false, rest_seconds: 0, tempo: '', note: '' }] }] }); const row = p.days[0].ex[0]; return JSON.stringify({ choice: row.choice, mi: row.mi, pace: row.pace, item: __t.impItem(row, row.choice) }); }));
  // Merge: the newer plan wins
  console.log('merge:', await ev(() => { const out = __t.mergeStates({ program: { id: 'a', updated: 5, weekRows: [], runs: [] }, deleted: { w: {}, r: {}, m: {} } }, { program: { id: 'b', updated: 3, weekRows: [], runs: [] }, deleted: { w: {}, r: {}, m: {} } }); const out2 = __t.mergeStates({ program: null, deleted: { w: {}, r: {}, m: {} } }, { program: { id: 'c', updated: 9, weekRows: [], runs: [] }, deleted: { w: {}, r: {}, m: {} } }); return out.program.id + ' ' + out2.program.id; }));
  // Remove
  await ev(() => { __t.state.ui.view = 'plan'; __t.render(); }); await page.click('[data-act="race-open"]'); await page.waitForTimeout(150); await page.click('[data-act="race-remove"]'); await page.waitForTimeout(100);
  console.log('remove asks twice:', await page.$eval('[data-act="race-remove"]', el => el.textContent)); await page.click('[data-act="race-remove"]'); await page.waitForTimeout(200);
  console.log('removed:', await ev(() => !__t.program()), '| card offers Build:', !!(await page.$('[data-act="race-build"]')));
  await page.screenshot({ path: '/home/claude/sc-race-plan.png' });
  console.log(errs.length ? 'ERRORS: ' + errs.join('\n') : 'no errors'); await browser.close();
})();
