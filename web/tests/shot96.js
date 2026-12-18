// v6.3 circuits: grouping in the routine editor (modes, rounds, rest, scheme, add, split), rounds with rest in a workout,
// AMRAP against the clock with time-up and extra reps, for time with a 21-15-9 scheme, EMOM minutes, results in the summary,
// and a routine rebuilt from the workout keeping its circuits.
const { chromium, devices } = require('playwright');
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext({ ...devices['iPhone 13'], colorScheme: 'dark' }); const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file:///home/claude/setlist/test.html?sample=1'); await page.waitForTimeout(500);
  const ev = fn => page.evaluate(fn);
  // Editor: group the sample Push routine's first two items into a circuit, then add a third
  await ev(() => { __t.state.ui.view = 'plan'; __t.render(); });
  await page.click('[data-act="edit-routine"][data-rid="push"]'); await page.waitForTimeout(200);
  console.log('links:', await page.$$eval('.pairlink button', els => els.map(e => e.textContent.trim()).slice(0, 3).join(' | ')));
  await page.click('[data-act="ritem-circuit"][data-idx="0"]'); await page.waitForTimeout(200);
  console.log('circuit made:', await ev(() => { const r = __t.state.routines.find(x => x.id === 'push'); return JSON.stringify({ grps: r.items.map(it => it.grp || '-'), blocks: Object.values(r.blocks) }); }));
  console.log('editor shows:', await page.$eval('.superset.circuit .eyebrow', el => el.textContent), '| controls:', await page.$$eval('.blkopts label', els => els.map(e => e.textContent.trim().split(/[A-Z0-9]/)[0]).join(',')), '| item rows:', await page.$$eval('.blkitem', els => els.length));
  await page.selectOption('select[data-blkset="rest"]', '30'); await page.selectOption('select[data-blkset="rounds"]', '2'); await page.waitForTimeout(150);
  console.log('rounds 2, rest 30:', await ev(() => { const r = __t.state.routines.find(x => x.id === 'push'); return JSON.stringify(Object.values(r.blocks)[0]); }), '| label:', await page.$eval('.superset.circuit .eyebrow', el => el.textContent));
  await page.click('[data-act="blk-add"]'); await page.waitForTimeout(200); await page.fill('#exsearch', 'burpee'); await page.waitForTimeout(150); await page.click('#exlist [data-act="pick-ex"]'); await page.waitForTimeout(200);
  console.log('after add:', await ev(() => { const r = __t.state.routines.find(x => x.id === 'push'); return r.items.map(it => it.ex + (it.grp ? '*' : '')).join(','); }));
  await page.selectOption('select[data-ritem="reps"][data-idx="2"]', '12'); await page.waitForTimeout(100);
  console.log('reps per round set:', await ev(() => __t.state.routines.find(x => x.id === 'push').items[2].reps));
  // Mode switches
  await page.selectOption('select[data-blkset="mode"]', 'fortime'); await page.waitForTimeout(150); await page.selectOption('select[data-blkset="scheme"]', '21-15-9'); await page.waitForTimeout(150);
  console.log('for time 21-15-9:', await page.$eval('.superset.circuit .eyebrow', el => el.textContent), '| rounds from scheme:', await ev(() => __t.blockRounds(Object.values(__t.state.routines.find(x => x.id === 'push').blocks)[0])), '| reps label:', await page.$$eval('.blkitem .opts label', els => els[0].textContent.trim().slice(0, 12)));
  await page.selectOption('select[data-blkset="mode"]', 'emom'); await page.waitForTimeout(150); console.log('emom:', await page.$eval('.superset.circuit .eyebrow', el => el.textContent));
  await page.selectOption('select[data-blkset="mode"]', 'amrap'); await page.selectOption('select[data-blkset="cap"]', '8'); await page.waitForTimeout(150); console.log('amrap:', await page.$eval('.superset.circuit .eyebrow', el => el.textContent));
  await page.selectOption('select[data-blkset="mode"]', 'rounds'); await page.selectOption('select[data-blkset="rounds"]', '2'); await page.selectOption('select[data-blkset="rest"]', '30'); await page.waitForTimeout(150);
  await page.click('[data-act="close"]'); await page.waitForTimeout(100);
  // Workout: rounds mode with rest
  await ev(() => { window.__now = Date.now(); window.__real = Date.now; Date.now = () => window.__now; });
  await ev(() => __t.startWorkout('push')); await page.waitForTimeout(300);
  console.log('workout blocks:', await ev(() => JSON.stringify(Object.values(__t.state.active.blocks).map(b => ({ mode: b.mode, rounds: b.rounds, rest: b.rest, round: b.round })))), '| grp entries:', await ev(() => __t.state.active.entries.filter(e => e.grp).length), '| targets:', await ev(() => __t.state.active.entries.filter(e => e.grp).map(e => e.target.sets + 'x' + e.target.reps).join(',')));
  console.log('card:', await page.$eval('.blockcard .eyebrow', el => el.textContent), '|', await page.$eval('.blockcard .h2', el => el.textContent), '| rows:', await page.$$eval('.blkrow', els => els.length), '| current row:', await page.$eval('.blkrow.cur .nm', el => el.textContent));
  const logCur = async () => { const i = await page.$eval('.blkrow.cur [data-act="blk-log"]', el => el.dataset.i); await page.click('.blkrow.cur [data-act="blk-log"]'); await page.waitForTimeout(120); return i; };
  await page.fill('.blkrow.cur input[data-blk-r]', '9'); await logCur(); console.log('after 1st log: round', await ev(() => Object.values(__t.state.active.blocks)[0].round), '| set:', await ev(() => JSON.stringify(__t.state.active.entries[0].sets[0]).replace(/"t":\d+,?/, '')), '| cur:', await page.$eval('.blkrow.cur .nm', el => el.textContent));
  await logCur(); await logCur(); await page.waitForTimeout(150);
  console.log('round 1 complete: round', await ev(() => Object.values(__t.state.active.blocks)[0].round), '| rest timer:', await ev(() => __t.state.timer ? __t.state.timer.kind + ' ' + __t.state.timer.total + 's' : 'none'), '| head:', await page.$eval('.blockcard .h2', el => el.textContent));
  await ev(() => { window.__now += 40000; __t.state.timer = null; }); await logCur(); await logCur(); await logCur(); await page.waitForTimeout(200);
  console.log('block done:', await ev(() => { const b = Object.values(__t.state.active.blocks)[0]; return b.done + ' ' + JSON.stringify(b.result); }), '| head:', await page.$eval('.blockcard .h2', el => el.textContent), '| toast:', await page.$eval('.toast', el => el.textContent).catch(() => 'none'));
  console.log('live line after block:', await ev(() => JSON.stringify(__t.liveLine(__t.state.active))));
  await ev(() => __t.finish()); await page.waitForTimeout(300);
  console.log('saved blocks:', await ev(() => { const w = __t.state.workouts[__t.state.workouts.length - 1]; return JSON.stringify(w.blocks) + ' | grp on order: ' + w.order.filter(o => o.grp).length + ' | sets tagged: ' + w.entries.filter(e => e.grp).reduce((n, e) => n + e.sets.filter(s => s.blk).length, 0); }));
  console.log('summary line:', await page.$eval('.sheet', el => (el.textContent.match(/Rounds[^·]*in \d+:\d\d/) || ['none'])[0]));
  console.log('routine from workout keeps circuit:', await ev(() => { const w = __t.state.workouts[__t.state.workouts.length - 1]; const r = __t.routineFromWorkout(w); return r.items.map(it => it.ex + (it.grp ? '*' : '')).join(',') + ' ' + JSON.stringify(Object.values(r.blocks)); }));
  await ev(() => { __t.sheet = null; __t.renderModal(); });
  // AMRAP: cap 1 min on the fake clock, two exercises, time up then extra reps
  await ev(() => { const r = __t.state.routines.find(x => x.id === 'push'); const id = Object.keys(r.blocks)[0]; r.blocks[id] = Object.assign(__t.newBlock('amrap'), { cap: 1 }); __t.startWorkout('push'); });
  await page.waitForTimeout(250);
  console.log('amrap card:', await page.$eval('.blockcard .eyebrow', el => el.textContent), '| clock:', await page.$eval('.blockcard .num', el => el.textContent), '| start button:', !!(await page.$('[data-act="blk-start"]')));
  await page.click('[data-act="blk-start"]'); await page.waitForTimeout(150);
  await logCur(); await logCur(); await logCur(); console.log('one round in: round', await ev(() => Object.values(__t.state.active.blocks)[0].round));
  await ev(() => { window.__now += 61000; }); await page.waitForTimeout(1300);
  console.log('time up:', await ev(() => Object.values(__t.state.active.blocks)[0].timeUp), '| status shown:', /Time is up/.test(await page.$eval('.blockcard', el => el.textContent)), '| done button:', await page.$eval('[data-act="blk-done"]', el => el.textContent));
  await page.fill('.blkrow.cur input[data-blk-r]', '7'); await logCur(); await page.click('[data-act="blk-done"]'); await page.waitForTimeout(200);
  console.log('amrap result:', await ev(() => JSON.stringify(Object.values(__t.state.active.blocks)[0].result)), '|', await ev(() => __t.blockResultLine(Object.values(__t.state.active.blocks)[0])));
  await ev(() => { __t.state.active = null; __t.state.timer = null; });
  // For time with 21-15-9
  await ev(() => { const r = __t.state.routines.find(x => x.id === 'push'); const id = Object.keys(r.blocks)[0]; r.blocks[id] = Object.assign(__t.newBlock('fortime'), { scheme: '21-15-9' }); __t.startWorkout('push'); });
  await page.waitForTimeout(250);
  console.log('for time: head', await page.$eval('.blockcard .h2', el => el.textContent), '| first reps prefilled:', await page.$eval('.blkrow.cur input[data-blk-r]', el => el.value));
  for (let k = 0; k < 3; k++) await logCur();
  console.log('round 2 reps prefilled:', await page.$eval('.blkrow.cur input[data-blk-r]', el => el.value), '| no rest in for-time:', await ev(() => !__t.state.timer));
  await ev(() => { window.__now += 200000; }); for (let k = 0; k < 6; k++) await logCur(); await page.waitForTimeout(150);
  console.log('for time result:', await ev(() => __t.blockResultLine(Object.values(__t.state.active.blocks)[0])), '| sets per exercise:', await ev(() => __t.state.active.entries.filter(e => e.grp).map(e => e.sets.map(s => s.r).join('/')).join(' ; ')));
  await ev(() => { __t.state.active = null; });
  // EMOM: 4 rounds x 3 exercises = 12 minutes; minutes advance the current exercise
  await ev(() => { const r = __t.state.routines.find(x => x.id === 'push'); const id = Object.keys(r.blocks)[0]; r.blocks[id] = Object.assign(__t.newBlock('emom'), { rounds: 4 }); __t.startWorkout('push'); });
  await page.waitForTimeout(250); console.log('emom card:', await page.$eval('.blockcard .eyebrow', el => el.textContent), '| head:', await page.$eval('.blockcard .h2', el => el.textContent));
  await page.click('[data-act="blk-start"]'); await page.waitForTimeout(150); const first = await page.$eval('.blkrow.cur .nm', el => el.textContent);
  await logCur(); await ev(() => { window.__now += 61000; }); await page.waitForTimeout(1300);
  console.log('minute 2:', await page.$eval('.blockcard .h2', el => el.textContent), '| current moved:', first !== await page.$eval('.blkrow.cur .nm', el => el.textContent));
  await ev(() => { window.__now += 11 * 60000; }); await page.waitForTimeout(1300);
  console.log('emom finished by the clock:', await ev(() => { const b = Object.values(__t.state.active.blocks)[0]; return b.done + ' ' + __t.blockResultLine(b); }));
  await ev(() => { Date.now = window.__real; __t.state.active = null; });
  await page.screenshot({ path: '/home/claude/sc-circuit.png' });
  console.log(errs.length ? 'ERRORS: ' + errs.join('\n') : 'no errors'); await browser.close();
})();
