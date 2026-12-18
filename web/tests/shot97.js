// v6.4 import circuits: a program whose days hold rounds, a 21-15-9 for time, an AMRAP and an EMOM comes back from the
// reader with circuit numbers; the review shows each circuit as a box with the editor's rule selects and per-round rows,
// rules can be changed or the circuit split, and saving makes routines with blocks that start as circuit workouts.
const { chromium, devices } = require('playwright');
const X = (o) => Object.assign({ kind: 'lift', muscle: 'full body', equipment: 'bodyweight', circuit: 0, sets: 0, reps_lo: 0, reps_hi: 0, to_failure: false, seconds: 0, minutes: 0, distance: 0, distance_unit: '', pace: '', superset_with_next: false, rest_seconds: 0, tempo: '', note: '' }, o);
const PROGRAM = { found: true, name: 'Engine Builder', notes: 'Scale loads so every round is unbroken.', days: [
  { name: 'Conditioning', weekday: 1, rest: false, circuits: [{ circuit: 1, mode: 'rounds', rounds: 3, minutes: 0, rest_seconds: 90, scheme: '' }], exercises: [
    X({ name: 'Plank', muscle: 'core', sets: 3, seconds: 45, superset_with_next: true, rest_seconds: 60 }),
    X({ name: 'Kettlebell Swing', equipment: 'kettlebell', circuit: 1, reps_lo: 15, note: '53 lb', rest_seconds: 60 }),
    X({ name: 'Push-up', muscle: 'chest', circuit: 1, reps_lo: 10 }),
    X({ name: 'Run', kind: 'cardio', muscle: 'cardio', equipment: '', circuit: 1, distance: 400, distance_unit: 'm' }) ] },
  { name: 'Rest', weekday: -1, rest: true, circuits: [], exercises: [] },
  { name: 'Benchmark', weekday: 3, rest: false, circuits: [
      { circuit: 1, mode: 'fortime', rounds: 0, minutes: 0, rest_seconds: 0, scheme: '21-15-9' },
      { circuit: 2, mode: 'amrap', rounds: 0, minutes: 12, rest_seconds: 0, scheme: '' } ], exercises: [
    X({ name: 'Thruster', equipment: 'barbell', circuit: 1, note: '95 lb' }),
    X({ name: 'Pull-up', muscle: 'back', circuit: 1 }),
    X({ name: 'Burpee', circuit: 2, reps_lo: 5 }),
    X({ name: 'Box Jump', muscle: 'legs', circuit: 2, reps_lo: 10 }),
    X({ name: 'Rowing Machine', kind: 'cardio', muscle: 'cardio', equipment: '', circuit: 2, distance: 250, distance_unit: 'm' }),
    X({ name: 'Decline Sit-up', muscle: 'core', circuit: 1, sets: 3, reps_lo: 20 }) ] },
  { name: 'EMOM', weekday: 5, rest: false, circuits: [{ circuit: 1, mode: 'emom', rounds: 0, minutes: 12, rest_seconds: 0, scheme: '' }], exercises: [
    X({ name: 'Goblet Squat', muscle: 'legs', equipment: 'kettlebell', circuit: 1, reps_lo: 10 }),
    X({ name: 'Kettlebell Swing', equipment: 'kettlebell', circuit: 1, reps_lo: 15 }),
    X({ name: 'Suitcase Carry', equipment: 'kettlebell', circuit: 2, sets: 4, seconds: 40 }) ] } ] };
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext({ ...devices['iPhone 13'], colorScheme: 'dark' }); const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(() => { window.BEARING_SYNC_URL = 'https://sync.test'; window.BEARING_SYNC_KEY = 'test-anon-key'; try { localStorage.setItem('setlist.auth', JSON.stringify({ access: 'tok', refresh: 'ref', email: 'ben@example.com', uid: 'u1', exp: Date.now() + 3600000 })); } catch (e) {} });
  await page.route('**/rest/v1/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.route('**/auth/v1/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.route('**/functions/v1/import-program', async r => { await new Promise(res => setTimeout(res, 200)); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ program: PROGRAM }) }); });
  await page.goto('file:///home/claude/setlist/test.html?sample=1'); await page.waitForTimeout(600);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const labels = sel => page.$$eval(sel, els => els.map(e => Array.from(e.querySelectorAll('.opts label')).map(l => { const s = l.querySelector('select'); return l.firstChild.textContent.trim() + '=' + (s ? s.options[s.selectedIndex].textContent : l.querySelector('span').textContent); }).join(', ')));

  /* the engine on its own: block rules from what the reader says, and the shapes it clamps */
  console.log('impBlock rounds:', JSON.stringify(await ev(() => __t.impBlock({ circuit: 1, mode: 'rounds', rounds: 7, minutes: 0, rest_seconds: 100, scheme: '' }, [{ src: {} }]))));
  console.log('impBlock ladder in rounds mode becomes for time:', JSON.stringify(await ev(() => __t.impBlock({ mode: 'rounds', rounds: 3, scheme: '12-9-6' }, [{ src: {} }]))));
  console.log('impBlock emom 12 min over 3 exercises:', JSON.stringify(await ev(() => __t.impBlock({ mode: 'emom', minutes: 12 }, [{ src: {} }, { src: {} }, { src: {} }]))));
  console.log('impBlock amrap 9 | nonsense mode, no rules, rows say 4 sets:', JSON.stringify(await ev(() => __t.impBlock({ mode: 'amrap', minutes: 9 }, []))), JSON.stringify(await ev(() => __t.impBlock({ mode: 'ladder', scheme: 'abc' }, [{ src: { sets: 4 } }]))));
  const prep = await ev(p => { const out = __t.impPrepare(p); return out.days.map(d => d.rest ? 'rest' : d.ex.map(r => r.grp).join('') + ' blocks ' + JSON.stringify(d.blocks)); }, PROGRAM);
  console.log('prepared groups per day:', JSON.stringify(prep));
  console.log('legacy reply without circuit fields still prepares:', await ev(() => { const out = __t.impPrepare({ days: [{ name: 'A', exercises: [{ name: 'Bench Press', kind: 'lift', sets: 3, reps_lo: 8 }] }] }); return out.days[0].ex[0].grp + ' ' + JSON.stringify(out.days[0].blocks); }));

  /* the review sheet */
  await ev(() => { __t.state.ui.view = 'plan'; __t.render(); });
  await page.click('[data-act="import-open"]'); await page.waitForTimeout(150);
  await page.fill('#imptext', 'Conditioning: 3 rounds of ...'); await page.click('[data-act="import-read"]'); await page.waitForTimeout(700);
  console.log('summary:', await page.$eval('.sheet .small.muted', el => el.textContent.trim()));
  console.log('circuit boxes:', await page.$$eval('.impblk', els => els.length), '| labels:', JSON.stringify(await page.$$eval('.impblk .eyebrow', els => els.map(e => e.textContent))));
  console.log('rows in circuits:', JSON.stringify(await labels('.impblk .improw')));
  console.log('plain rows:', JSON.stringify(await page.$$eval('.impday > .improw', els => els.map(e => e.querySelector('.tiny').textContent.trim().slice(0, 30)))));
  console.log('plank lost its superset marker:', !(await page.$('[data-act="imp-pair"]')), '| straggler sit-up is plain:', await page.$$eval('.impday > .improw', els => els.some(e => /Sit-up/.test(e.textContent))));
  const rules = () => page.$$eval('.impblk', els => els.map(b => Array.from(b.querySelectorAll('.blkopts label')).map(l => l.firstChild.textContent.trim() + '=' + l.querySelector('select').options[l.querySelector('select').selectedIndex].textContent).join(', ')));
  console.log('rule selects per circuit:', JSON.stringify(await rules()));
  await page.selectOption('select[data-imp-blk="0:1:rounds"]', '5'); await page.waitForTimeout(120);
  console.log('after rounds 5:', await page.$eval('.impblk .eyebrow', el => el.textContent));
  await page.selectOption('select[data-imp-blk="0:1:mode"]', 'amrap'); await page.waitForTimeout(120);
  console.log('after mode amrap:', await page.$eval('.impblk .eyebrow', el => el.textContent), '| its rules:', (await rules())[0]);
  await page.selectOption('select[data-imp-blk="0:1:mode"]', 'rounds'); await page.waitForTimeout(120);
  await page.selectOption('select[data-imp-set="0:1:reps"]', '20'); await page.waitForTimeout(120);
  console.log('swing reps per round now:', (await labels('.impblk .improw'))[0]);
  const emomBox = await page.$$eval('.impblk', els => els.length);
  await page.click('[data-act="imp-split"][data-key="3:1"]'); await page.waitForTimeout(150);
  console.log('split the EMOM: boxes', emomBox, '->', await page.$$eval('.impblk', els => els.length), '| goblet row now plain:', JSON.stringify(await page.$$eval('.impday > .improw', els => els.filter(e => /Goblet/.test(e.textContent)).map(e => Array.from(e.querySelectorAll('.opts label')).map(l => l.firstChild.textContent.trim() + '=' + l.querySelector('select').value).join(', ')))));
  await page.click('[data-act="imp-save"]'); await page.waitForTimeout(300);
  const made = await ev(() => __t.state.routines.slice(-3).map(r => ({ name: r.name, items: r.items.map(it => (it.grp ? '[' + it.grp.slice(0, 1) + ']' : '') + it.ex + ':' + JSON.stringify(Object.assign({}, it, { ex: undefined, grp: undefined }))), blocks: r.blocks ? Object.keys(r.blocks).map(k => __t.blockLabel(r.blocks[k], r.items.filter(it => it.grp === k).length)) : [] })));
  console.log('routines made:', JSON.stringify(made, null, 0));
  console.log('rest kept only off the circuit rows:', JSON.stringify(await ev(() => ({ plank: __t.state.exRest.plank || 0, kbswing: __t.state.exRest.kbswing || 0 }))));
  /* the saved routine starts as a circuit workout */
  await ev(() => { const r = __t.state.routines.find(x => x.name === 'Benchmark'); __t.startWorkout(r.id); });
  await page.waitForTimeout(250);
  console.log('workout blocks:', JSON.stringify(await ev(() => Object.values(__t.state.active.blocks).map(b => b.mode + '/' + (b.scheme || b.cap || b.rounds)))), '| circuit cards:', await page.$$eval('.blkrow', els => els.length), '| plain entry sit-up target sets:', await ev(() => __t.state.active.entries.find(en => en.ex === 'declinesitup').target.sets));
  await page.screenshot({ path: '/home/claude/sc-imp-circuit.png' });
  console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no errors');
  await browser.close();
})();
