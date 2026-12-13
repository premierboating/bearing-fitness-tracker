// v5.6 goals and drinks: every goal type on the sample data, pace lines, the sheet, completion at finish, the drinks card and streaks, merge rules.
const { chromium, devices } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], colorScheme: 'dark' });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file:///home/claude/setlist/test.html?sample=1'); await page.waitForTimeout(400);
  // engine: one of each type
  const types = await page.evaluate(() => {
    const out = {};
    for (const t of ['lift', 'club', 'bw', 'freq', 'run', 'miles', 'drinks']) { const g = __t.newGoal(t); if (t === 'lift') { g.ex = 'bench'; g.target = 240; } if (t === 'bw') { g.target = g.start - 8; } if (t === 'run') g.mi = 3.1; if (t === 'miles') g.mi = 25; const p = __t.goalProgress(g); out[t] = {title: __t.goalTitle(g), prog: Math.round(p.prog * 100), line: p.line, pace: p.pace, done: p.done}; }
    return out;
  });
  for (const t in types) console.log(t + ':', JSON.stringify(types[t]));
  // the sheet: add a lift goal, change its target, save; it shows on Progress with a pace line
  await page.evaluate(() => { __t.state.ui.view = 'progress'; __t.render(); window.scrollTo(0, 0); }); await page.waitForTimeout(200);
  console.log('goals card empty text:', await page.$eval('.card .empty', el => el.textContent.slice(0, 50)).catch(() => 'none'));
  await page.click('[data-act="goal-new"]'); await page.waitForTimeout(200);
  console.log('sheet:', await page.$eval('.sheet .h2', el => el.textContent), '| type options:', await page.$$eval('[data-goal="type"] option', os => os.length), '| ex preselected:', await page.$eval('[data-goal="ex"]', el => el.value), '| target:', await page.$eval('[data-goal="target"]', el => el.value));
  await page.selectOption('[data-goal="ex"]', 'squat'); await page.waitForTimeout(150);
  await page.selectOption('[data-goal="by"]', { index: 3 }); await page.waitForTimeout(150);
  await page.fill('[data-goal="target"]', '300'); await page.dispatchEvent('[data-goal="target"]', 'change'); await page.waitForTimeout(100);
  await page.click('[data-act="goal-save"]'); await page.waitForTimeout(300);
  console.log('after save:', await page.$eval('.toast', t => t.textContent).catch(() => 'no toast'), '| goals:', await page.evaluate(() => __t.goalsList().map(g => __t.goalTitle(g) + ' by ' + g.by)));
  console.log('row:', await page.$eval('.goalrow', el => el.textContent.replace(/\s+/g, ' ').slice(0, 160)));
  // edit it, switch type to body weight, remove
  await page.click('.goalrow'); await page.waitForTimeout(200); console.log('edit sheet:', await page.$eval('.sheet .h2', el => el.textContent));
  await page.selectOption('[data-goal="type"]', 'bw'); await page.waitForTimeout(150);
  console.log('switched to bw, start:', await page.evaluate(() => __t.sheet.draft.start + ' target ' + __t.sheet.draft.target));
  await page.click('[data-act="goal-remove"]'); await page.waitForTimeout(200);
  console.log('after remove:', await page.evaluate(() => __t.goalsList().length), 'active |', await page.evaluate(() => (__t.state.goals || []).length), 'stored');
  // a goal that is already met finishes at once; one reached by a workout celebrates at finish
  await page.evaluate(() => { const g = __t.newGoal('lift'); g.ex = 'bench'; g.target = 100; __t.state.goals.push(g); const f = __t.newGoal('freq'); f.n = 1; f.weeks = 1; __t.state.goals.push(f); __t.save(); });
  await page.evaluate(() => { __t.startWorkout('push'); }); await page.waitForTimeout(300); await page.click('[data-act="log"]'); await page.waitForTimeout(300);
  await page.evaluate(() => { __t.finish(); }); await page.waitForTimeout(400);
  console.log('finish:', await page.evaluate(() => { const w = __t.state.workouts[__t.state.workouts.length - 1]; return {goalsDone: w.goalsDone.length, banner: (document.querySelector('.newbadge') || {}).textContent || ''}; }));
  // drinks: off by default, on with since; log and undo; week total; dry run
  await page.evaluate(() => { __t.closeSheet(); __t.state.ui.view = 'today'; __t.render(); });
  console.log('drinks card before on:', !!(await page.$('[data-act="drink-add"]')));
  await page.evaluate(() => { __t.state.ui.view = 'you'; __t.render(); }); await page.click('[data-act="drinks-toggle"]'); await page.waitForTimeout(200);
  console.log('alcohol setting:', JSON.stringify(await page.evaluate(() => __t.state.settings.alcohol)), '| weekly select:', !!(await page.$('[data-set="drinksWeekly"]')));
  await page.selectOption('[data-set="drinksWeekly"]', '5'); await page.waitForTimeout(150);
  await page.evaluate(() => { __t.state.ui.view = 'today'; __t.render(); }); await page.waitForTimeout(150);
  await page.click('[data-act="drink-add"][data-k="beer"]'); await page.waitForTimeout(150); await page.click('[data-act="drink-add"][data-k="wine"]'); await page.waitForTimeout(150); await page.click('[data-act="drink-add"][data-k="other"]'); await page.waitForTimeout(200);
  console.log('today:', await page.evaluate(() => __t.drinksTotal(__t.todayKey())), '| week:', await page.evaluate(() => __t.drinksWeek(__t.todayKey())), '| toast:', await page.$eval('.toast', t => t.textContent).catch(() => ''), '| card big:', await page.$eval('.card .big', el => el.textContent).catch(() => ''));
  await page.click('[data-act="drink-undo"]'); await page.waitForTimeout(150);
  console.log('after undo:', await page.evaluate(() => __t.drinksTotal(__t.todayKey())));
  const dry = await page.evaluate(() => { const a = __t.state.settings.alcohol; a.since = __t.keyOf(__t.addDays(new Date(), -10)); __t.state.drinks = {}; const r7 = __t.dryRun(7); __t.drinkAdd(__t.keyOf(__t.addDays(new Date(), -3)), 1, 'beer'); const r7b = __t.dryRun(7); return {clean: r7, broken: r7b}; });
  console.log('dry run clean:', JSON.stringify(dry.clean), '| after a drink 3 days ago:', JSON.stringify(dry.broken));
  // tiles and badges exist for drinks
  await page.evaluate(() => { __t.state.settings.metrics.drinks7 = true; __t.state.settings.metrics.dry30 = true; __t.state.ui.view = 'today'; __t.render(); });
  console.log('tiles:', await page.$$eval('.tile .k', els => els.map(e => e.textContent).filter(t => /Drinks|Dry/.test(t)).join(', ')), '| badges:', await page.evaluate(() => __t.achvList().filter(a => a.cat === 'drinks').map(a => a.id + ':' + a.fn().line).join(' | ')));
  // merge: goals by newest edit, drinks union
  const merged = await page.evaluate(() => {
    const mk = () => JSON.parse(JSON.stringify(__t.fresh(false)));
    const a = mk(), b = mk(); const g1 = {id: 'g1', type: 'club', target: 1000, created: '2026-12-01', updated: 10, by: ''}; a.goals = [g1]; b.goals = [Object.assign({}, g1, {target: 1200, updated: 20}), {id: 'g2', type: 'run', mi: 6.2, created: '2026-12-01', updated: 5}];
    a.drinks = {'2026-12-10': [{t: 1, n: 1, kind: 'beer'}]}; b.drinks = {'2026-12-10': [{t: 2, n: 1, kind: 'wine'}], '2026-12-11': [{t: 3, n: 0.5, kind: 'other'}]};
    // mergeStates is inside the closure; reach it through the sync merge the way syncPull does
    const out = __t.mergeStates(a, b); return {goals: out.goals.map(g => g.id + ':' + (g.target || g.mi) + '@' + g.updated), drinks: Object.keys(out.drinks).map(d => d + '=' + out.drinks[d].length).join(',')};
  }).catch(e => 'merge not reachable: ' + e.message);
  console.log('merge:', JSON.stringify(merged));
  await page.evaluate(() => { __t.state.ui.view = 'progress'; __t.render(); window.scrollTo(0, 0); }); await page.waitForTimeout(200);
  await page.evaluate(() => { const el = document.querySelector('.goalrow'); el && el.scrollIntoView(); window.scrollBy(0, -140); }); await page.waitForTimeout(150);
  await page.screenshot({ path: 'sc-goals.png' });
  await page.click('[data-act="goal-new"]'); await page.waitForTimeout(250); await page.screenshot({ path: 'sc-goal-sheet.png' });
  await page.evaluate(() => { __t.closeSheet(); __t.state.ui.view = 'today'; __t.render(); }); await page.waitForTimeout(150);
  await page.evaluate(() => { const el = document.querySelector('[data-act="drink-add"]'); el && el.scrollIntoView(); window.scrollBy(0, -200); }); await page.waitForTimeout(150);
  await page.screenshot({ path: 'sc-drinks.png' });
  console.log(errs.length ? 'ERRORS: ' + errs.join('\n') : 'no errors'); await browser.close();
})();
