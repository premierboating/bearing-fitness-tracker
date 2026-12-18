// v6.1 Hyrox: the Plan card and division loads, a timed session through the sequence (next, undo, finish, saved splits),
// a past race by hand, the Progress card (best full, best case, run split vs fresh pace, station table), badges and the goal.
const { chromium, devices } = require('playwright');
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext({ ...devices['iPhone 13'], colorScheme: 'dark' }); const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file:///home/claude/setlist/test.html?sample=1'); await page.waitForTimeout(500);
  const ev = fn => page.evaluate(fn);
  await ev(() => { __t.state.ui.view = 'plan'; __t.render(); });
  console.log('plan card:', await page.$eval('[data-hx="division"]', el => el.closest('.card').textContent.replace(/\s+/g, ' ').trim().slice(0, 200)));
  await page.selectOption('select[data-hx="division"]', 'pro_m'); await page.waitForTimeout(150);
  console.log('pro loads:', await page.$eval('[data-hx="division"]', el => (el.closest('.card').textContent.match(/Sled push[^.]*\./) || [''])[0]), '| setting:', await ev(() => __t.state.settings.hyrox.division));
  console.log('seq full:', await ev(() => __t.hyroxSeq('full').map(s => s.key).join(',')), '| half2:', await ev(() => __t.hyroxSeq('half2').map(s => s.name).join(',')), '| stations:', await ev(() => __t.hyroxSeq('stations').length));
  console.log('library:', await ev(() => ['hyrox', 'bbjump', 'sandbaglunge', 'farmers', 'wallball', 'sledpull', 'skierg', 'rower', 'sledpush'].map(id => __t.CATALOG.some(e => e.id === id)).join(',')));
  // Time a first-half session, with a fake clock so the splits are deterministic
  await ev(() => { window.__now = Date.now(); const real = Date.now; Date.now = () => window.__now; window.__realNow = real; });
  await page.click('[data-act="hx-start"][data-type="half1"]'); await page.waitForTimeout(250);
  console.log('session:', await ev(() => ({ view: __t.state.ui.view, name: __t.state.active.name, seq: __t.state.active.hx.seq.length, division: __t.state.active.hx.division })), '| screen:', await page.$eval('.card.focus', el => el.textContent.replace(/\s+/g, ' ').trim().slice(0, 120)));
  console.log('splits list rows:', await page.$$eval('.card .between.small', els => els.length), '| live line:', await ev(() => JSON.stringify(__t.liveLine(__t.state.active))));
  const step = async (sec) => { await page.evaluate(s => { window.__now += s * 1000; }, sec); await page.click('[data-act="hx-next"]'); await page.waitForTimeout(80); };
  await step(290); await step(245); await step(305); await step(150);
  console.log('after 4 splits:', await ev(() => __t.state.active.hx.splits.map(s => s.key + ':' + s.sec).join(' ')), '| current:', await page.$eval('.card.focus .h2', el => el.textContent));
  await page.click('[data-act="hx-undo"]'); await page.waitForTimeout(80); console.log('undo:', await ev(() => __t.state.active.hx.splits.length + ' splits, segAt ' + __t.state.active.hx.segAt));
  await step(150); await step(300); await step(330); await step(310); await step(240); await page.waitForTimeout(100);
  console.log('all in:', await ev(() => __t.state.active.hx.splits.length), '| screen says:', await page.$eval('.card.focus .eyebrow', el => el.textContent), '| next button gone:', !(await page.$('[data-act="hx-next"]')));
  await ev(() => __t.finish()); await page.waitForTimeout(300);
  console.log('saved:', await ev(() => { const w = __t.state.workouts[__t.state.workouts.length - 1]; return JSON.stringify({ name: w.name, ex: w.entries[0].ex, sec: w.entries[0].sets[0].sec, type: w.hyrox.type, complete: w.hyrox.complete, total: w.hyrox.total, splits: w.hyrox.splits.length }); }));
  await ev(() => { __t.sheet = null; __t.renderModal(); Date.now = window.__realNow; });
  // A past full race by hand
  await ev(() => { __t.state.ui.view = 'plan'; __t.render(); }); await page.click('[data-act="hx-past"]'); await page.waitForTimeout(200);
  console.log('past sheet:', await page.$eval('.sheet .h2', el => el.textContent), '| save disabled at 0:', await page.$eval('[data-act="hx-past-save"]', el => el.disabled));
  await page.selectOption('select[data-hxp="h"]', '1'); await page.selectOption('select[data-hxp="m"]', '28'); await page.selectOption('select[data-hxp="s"]', '40'); await page.waitForTimeout(100);
  const past = (() => { const d = new Date(); d.setDate(d.getDate() - 40); return d.toISOString().slice(0, 10); })();
  await page.fill('input[data-hxp="date"]', past); await page.dispatchEvent('input[data-hxp="date"]', 'change');
  console.log('save enabled:', await page.$eval('[data-act="hx-past-save"]', el => !el.disabled));
  await page.click('[data-act="hx-past-save"]'); await page.waitForTimeout(300);
  console.log('past saved:', await ev(() => { const f = __t.hyroxFulls(); return f.length + ' full, best ' + (__t.hyroxBestFull() ? __t.hyroxBestFull().hyrox.total : 'none'); }), '| toast:', await page.$eval('.toast', el => el.textContent).catch(() => 'none'));
  // Progress card
  await ev(() => { __t.state.ui.view = 'progress'; __t.render(); }); await page.waitForTimeout(200);
  const card = await page.$eval('[data-act="hx-open"]', el => el.closest('.card').textContent.replace(/\s+/g, ' ').trim());
  console.log('progress card:', card.slice(0, 260));
  console.log('projection:', await ev(() => JSON.stringify(__t.hyroxProjection())), '| compromised /km:', await ev(() => Math.round(__t.compromisedPaceKm())), '| fresh /km:', await ev(() => Math.round(__t.freshRunPaceKm())));
  // Badges and goal
  console.log('badges:', await ev(() => __t.achievements().all.filter(a => a.cat === 'hyrox').map(a => a.id + ':' + a.done + ':' + a.line).join(' | ')));
  console.log('goal:', await ev(() => { const g = __t.newGoal('hyrox'); __t.state.goals.push(g); const p = __t.goalProgress(g); return __t.goalTitle(g) + ' || ' + p.line + ' || ' + p.pace + ' || done ' + p.done; }));
  console.log('goal with a faster past race:', await ev(() => { const g = __t.state.goals[__t.state.goals.length - 1]; g.created = '2020-01-01'; const p = __t.goalProgress(g); return p.line + ' || done ' + p.done; }));
  await ev(() => { __t.state.ui.view = 'progress'; __t.render(); }); await page.waitForTimeout(100);
  await page.$eval('[data-act="hx-open"]', el => el.scrollIntoView({ block: 'start' })); await page.waitForTimeout(150); await page.screenshot({ path: '/home/claude/sc-hyrox-card.png' });
  console.log(errs.length ? 'ERRORS: ' + errs.join('\n') : 'no errors'); await browser.close();
})();
