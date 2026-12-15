// v5.9 import a program: the Plan entry point, pasted text and files to the import service, the review sheet (matches as
// dropdowns, sets and reps, search, create, skip, supersets), weekday and repeating-order schedules, notes, and the errors.
const { chromium, devices } = require('playwright');
const PROGRAM = { found: true, name: 'Upper / Lower', notes: 'Add 5 lb to the bar whenever you hit the top of the range two sessions in a row. Deload every fifth week.', days: [
  { name: 'Upper A', weekday: 1, rest: false, exercises: [
    { name: 'Bench Press', kind: 'lift', muscle: 'chest', equipment: 'barbell', sets: 4, reps_lo: 6, reps_hi: 8, to_failure: false, seconds: 0, minutes: 0, superset_with_next: false, rest_seconds: 180, tempo: '', note: 'RPE 8, leave one in the tank' },
    { name: 'DB Incline Press', kind: 'lift', muscle: 'chest', equipment: 'dumbbell', sets: 3, reps_lo: 8, reps_hi: 12, to_failure: false, seconds: 0, minutes: 0, superset_with_next: true, rest_seconds: 0, tempo: '3-1-1', note: '' },
    { name: 'Chest Supported Row', kind: 'lift', muscle: 'back', equipment: 'machine', sets: 3, reps_lo: 10, reps_hi: 12, to_failure: false, seconds: 0, minutes: 0, superset_with_next: false, rest_seconds: 0, tempo: '', note: '' },
    { name: 'Spanish Squat', kind: 'lift', muscle: 'legs', equipment: 'band', sets: 3, reps_lo: 12, reps_hi: 0, to_failure: false, seconds: 0, minutes: 0, superset_with_next: false, rest_seconds: 0, tempo: '', note: 'knees forward, band behind' },
    { name: 'Plank', kind: 'lift', muscle: 'core', equipment: 'bodyweight', sets: 3, reps_lo: 0, reps_hi: 0, to_failure: false, seconds: 45, minutes: 0, superset_with_next: false, rest_seconds: 0, tempo: '', note: '' } ] },
  { name: 'Rest', weekday: -1, rest: true, exercises: [] },
  { name: 'Lower A', weekday: 3, rest: false, exercises: [
    { name: 'Squats', kind: 'lift', muscle: 'legs', equipment: 'barbell', sets: 5, reps_lo: 5, reps_hi: 0, to_failure: false, seconds: 0, minutes: 0, superset_with_next: false, rest_seconds: 240, tempo: '', note: '80% of 1RM' },
    { name: 'Walking Lunges', kind: 'lift', muscle: 'legs', equipment: 'dumbbell', sets: 3, reps_lo: 10, reps_hi: 0, to_failure: true, seconds: 0, minutes: 0, superset_with_next: false, rest_seconds: 0, tempo: '', note: '' },
    { name: 'Zone 2 bike', kind: 'cardio', muscle: 'cardio', equipment: '', sets: 1, reps_lo: 0, reps_hi: 0, to_failure: false, seconds: 0, minutes: 25, superset_with_next: false, rest_seconds: 0, tempo: '', note: '' } ] } ] };
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext({ ...devices['iPhone 13'], colorScheme: 'dark' }); const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(() => { window.BEARING_SYNC_URL = 'https://sync.test'; window.BEARING_SYNC_KEY = 'test-anon-key'; try { localStorage.setItem('setlist.auth', JSON.stringify({ access: 'tok', refresh: 'ref', email: 'ben@example.com', uid: 'u1', exp: Date.now() + 3600000 })); } catch (e) {} });
  let reply = { status: 200, body: { program: PROGRAM } }, lastReq = null;
  await page.route('**/rest/v1/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await page.route('**/auth/v1/**', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.route('**/functions/v1/import-program', async r => { lastReq = { headers: r.request().headers(), body: r.request().postDataJSON() }; await new Promise(res => setTimeout(res, 300)); r.fulfill({ status: reply.status, contentType: 'application/json', body: JSON.stringify(reply.body) }); });
  await page.goto('file:///home/claude/setlist/test.html?sample=1'); await page.waitForTimeout(600);
  const ev = fn => page.evaluate(fn);
  await ev(() => { __t.state.ui.view = 'plan'; __t.render(); });
  console.log('Plan has Import:', !!(await page.$('[data-act="import-open"]')), '| routines before:', await ev(() => __t.state.routines.length));
  await page.click('[data-act="import-open"]'); await page.waitForTimeout(200);
  console.log('pick sheet:', await page.$eval('.sheet .h2', el => el.textContent), '| read enabled:', await page.$eval('[data-act="import-read"]', el => !el.disabled), '| file input:', !!(await page.$('#impfile')));
  await page.click('[data-act="import-read"]'); await page.waitForTimeout(150);
  console.log('nothing chosen:', await page.$eval('.notice.bad', el => el.textContent));
  await page.fill('#imptext', 'Upper A\nBench 4x6-8\nDB incline 3x8-12'); await page.click('[data-act="import-read"]'); await page.waitForTimeout(100);
  console.log('busy sheet:', await page.$eval('.sheet .h2', el => el.textContent), '| spinner:', !!(await page.$('.spinner')));
  await page.waitForTimeout(500);
  console.log('request:', Object.keys(lastReq.body).join(','), '| auth header:', /Bearer tok/.test(lastReq.headers.authorization), '| apikey:', !!lastReq.headers.apikey);
  console.log('review sheet:', await page.$eval('.sheet .h2', el => el.textContent), '| name:', await page.$eval('input[data-imp="name"]', el => el.value), '| day cards:', await page.$$eval('.impday', els => els.length), '| rows:', await page.$$eval('.improw', els => els.length), '| needing a pick:', await page.$$eval('.improw.needs', els => els.length));
  console.log('summary:', await page.$eval('.sheet .small.muted', el => el.textContent.trim()));
  console.log('program notes shown:', /Deload every fifth week/.test(await page.$eval('.sheet', el => el.textContent)));
  const picks = await page.$$eval('select[data-imp-ex]', els => els.map(e => e.options[e.selectedIndex].textContent.split(' · ')[0]));
  console.log('matches:', picks.join(' | '));
  console.log('written line:', await page.$eval('.improw .tiny', el => el.textContent.trim()));
  console.log('bench row controls:', await page.$$eval('.improw .opts label', els => els.slice(0, 3).map(e => e.textContent.trim() + '=' + e.querySelector('select').value).join(', ')));
  console.log('plank row (timed):', await page.$$eval('.improw', els => { const r = els.find(e => /Plank/.test(e.textContent)); return Array.from(r.querySelectorAll('.opts label')).map(e => e.textContent.trim() + '=' + e.querySelector('select').value).join(', '); }));
  console.log('bike row (cardio):', await page.$$eval('.improw', els => { const r = els.find(e => /Zone 2 bike/.test(e.textContent)); return Array.from(r.querySelectorAll('.opts label')).map(e => e.textContent.trim() + '=' + e.querySelector('select').value).join(', '); }));
  console.log('lunges to failure:', await page.$$eval('.improw', els => { const r = els.find(e => /Walking Lunges/.test(e.textContent)); return Array.from(r.querySelectorAll('.opts label')).map(e => e.textContent.trim() + '=' + e.querySelector('select').value).join(', '); }));
  console.log('superset marker on DB incline:', await page.$$eval('.improw', els => els.filter(e => /Superset with the next/.test(e.textContent)).map(e => e.querySelector('.tiny').textContent.slice(0, 18)).join(',')));
  console.log('schedule mode:', await page.$eval('[data-act="imp-mode"].on', el => el.textContent), '| weekday selects:', await page.$$eval('select[data-imp-week]', els => els.map(e => e.options[e.selectedIndex].textContent).join(',')));
  // The unmatched row: create it as a new exercise. Change bench to 5 x 5. Skip the row. Search for another.
  await page.selectOption('select[data-imp-ex="0:3"]', 'new'); await page.waitForTimeout(150);
  console.log('after create pick: needs', await page.$$eval('.improw.needs', els => els.length), '| create option selected:', await page.$eval('select[data-imp-ex="0:3"]', el => el.options[el.selectedIndex].textContent));
  await page.selectOption('select[data-imp-set="0:0:sets"]', '5'); await page.selectOption('select[data-imp-set="0:0:reps"]', '5'); await page.waitForTimeout(150);
  console.log('bench now:', await page.$$eval('.improw .opts label', els => els.slice(0, 3).map(e => e.textContent.trim() + '=' + e.querySelector('select').value).join(', ')));
  await page.selectOption('select[data-imp-ex="0:2"]', 'skip'); await page.waitForTimeout(150);
  console.log('button after skip:', await page.$eval('[data-act="imp-save"]', el => el.textContent));
  await page.selectOption('select[data-imp-ex="0:1"]', 'search'); await page.waitForTimeout(200);
  console.log('picker opened:', await page.$eval('.sheet .h2', el => el.textContent), '| query prefilled:', await page.$eval('#exsearch', el => el.value), '| back label:', await page.$eval('[data-act="import-review"]', el => el.textContent));
  await page.fill('#exsearch', 'incline barbell'); await page.waitForTimeout(150); await page.click('#exlist [data-act="pick-ex"]'); await page.waitForTimeout(200);
  console.log('back on review with:', await page.$eval('select[data-imp-ex="0:1"]', el => el.options[el.selectedIndex].textContent.split(' · ')[0]));
  await page.selectOption('select[data-imp-week="2"]', '4'); await page.waitForTimeout(100);
  const before = await ev(() => ({ routines: __t.state.routines.length, custom: __t.state.custom.length }));
  await page.click('[data-act="imp-save"]'); await page.waitForTimeout(300);
  const after = await ev(() => { const rs = __t.state.routines.slice(-2); return { routines: __t.state.routines.length, custom: __t.state.custom.length, names: rs.map(r => r.name), items: rs.map(r => r.items.map(it => { const e = __t.state.custom.find(c => c.id === it.ex) || __t.CATALOG.find(c => c.id === it.ex); return e.name + ':' + JSON.stringify(it).replace(/"ex":"[^"]*",?/, ''); })), plan: Object.keys(__t.state.plan).map(d => d + '=' + __t.state.plan[d].map(id => __t.state.routines.find(r => r.id === id).name).join('+')).filter(x => !/=$/.test(x)).join(' '), cycleOn: __t.state.cycle.on, rest: __t.state.exRest, tempo: __t.state.exTempo, notes: Object.values(__t.state.exNotes).filter(n => /RPE 8|80% of 1RM|knees forward/.test(n)) }; });
  console.log('saved: routines', before.routines, '→', after.routines, '| custom', before.custom, '→', after.custom, '| names:', after.names.join(', '));
  console.log('Upper A items:', after.items[0].join(' ; '));
  console.log('Lower A items:', after.items[1].join(' ; '));
  console.log('plan:', after.plan, '| cycle on:', after.cycleOn, '| rest set:', JSON.stringify(after.rest), '| tempo:', JSON.stringify(after.tempo), '| notes kept:', after.notes.length);
  console.log('sheet closed:', !(await page.$('.sheet')), '| toast:', await page.$eval('.toast', el => el.textContent).catch(() => 'none'));
  // Repeating order, notes off, from a PDF upload.
  await page.click('[data-act="import-open"]'); await page.waitForTimeout(150);
  await page.setInputFiles('#impfile', { name: 'program.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 fake') }); await page.waitForTimeout(200);
  console.log('file shown:', await page.$eval('.sheet', el => (el.textContent.match(/program\.pdf[^\n]*?KB/) || ['none'])[0]));
  await page.click('[data-act="import-read"]'); await page.waitForTimeout(700);
  console.log('pdf request key:', Object.keys(lastReq.body).join(','), '| base64 of the file:', lastReq.body.pdf === Buffer.from('%PDF-1.4 fake').toString('base64'));
  await page.click('[data-act="imp-mode"][data-v="order"]'); await page.waitForTimeout(150);
  console.log('order list:', await page.$$eval('.sheet .eyebrow', els => els.filter(e => /^Day/.test(e.textContent)).map(e => e.textContent + ' ' + e.nextElementSibling.textContent).join(' | ')));
  await page.click('[data-act="imp-keep"]'); await page.waitForTimeout(100); await page.selectOption('select[data-imp-ex="0:3"]', 'skip'); await page.waitForTimeout(100);
  await ev(() => { __t.state.exNotes = {}; __t.state.exRest = {}; });
  await page.click('[data-act="imp-save"]'); await page.waitForTimeout(300);
  console.log('order saved: cycle', await ev(() => JSON.stringify({ on: __t.state.cycle.on, seq: __t.state.cycle.seq.map(s => s.map(id => __t.state.routines.find(r => r.id === id).name).join('+') || 'rest') })), '| notes kept with toggle off:', await ev(() => Object.keys(__t.state.exNotes).length), '| rest kept:', await ev(() => Object.keys(__t.state.exRest).length));
  // Photo upload goes through the canvas and lands as a JPEG.
  await page.click('[data-act="import-open"]'); await page.waitForTimeout(150);
  await page.setInputFiles('#impfile', { name: 'IMG_1.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64') }); await page.waitForTimeout(400);
  console.log('photo shown:', /IMG_1\.png/.test(await page.$eval('.sheet', el => el.textContent)));
  await page.click('[data-act="import-read"]'); await page.waitForTimeout(700);
  console.log('image request:', lastReq.body.image ? lastReq.body.image.media + ' ' + lastReq.body.image.data.length + ' chars' : 'none');
  await page.click('[data-act="import-back"]'); await page.waitForTimeout(100);
  // Errors from the service land on the pick sheet.
  reply = { status: 429, body: { error: 'That is 10 imports in a day for this account. Try again tomorrow.' } };
  await page.click('[data-act="import-read"]'); await page.waitForTimeout(700);
  console.log('cap error:', await page.$eval('.notice.bad', el => el.textContent));
  reply = { status: 422, body: { error: 'No workout program found in that.' } }; await page.click('[data-act="import-read"]'); await page.waitForTimeout(700);
  console.log('not found:', await page.$eval('.notice.bad', el => el.textContent));
  reply = { status: 404, body: { code: 'NOT_FOUND', message: 'Requested function was not found' } }; await page.click('[data-act="import-read"]'); await page.waitForTimeout(700);
  console.log('function missing:', await page.$eval('.notice.bad', el => el.textContent.slice(0, 60)));
  reply = { status: 401, body: { code: 401, message: 'Invalid JWT' } }; await page.click('[data-act="import-read"]'); await page.waitForTimeout(700);
  console.log('verify jwt still on:', await page.$eval('.notice.bad', el => el.textContent.slice(0, 70)));
  reply = { status: 401, body: { error: 'Sign in again, then retry.' } }; await page.click('[data-act="import-read"]'); await page.waitForTimeout(700);
  console.log('function says sign in:', await page.$eval('.notice.bad', el => el.textContent));
  await page.click('[data-act="close"]'); await page.waitForTimeout(100);
  // No account service in this build (the plain website): the sheet says so and the button is off.
  await ev(() => { __t.sheet = null; __t.renderModal(); });
  const ctx2 = await browser.newContext({ ...devices['iPhone 13'], colorScheme: 'dark' }); const p2 = await ctx2.newPage(); p2.on('pageerror', e => errs.push(e.message));
  await p2.goto('file:///home/claude/setlist/test.html?sample=1'); await p2.waitForTimeout(500); await p2.evaluate(() => { __t.state.ui.view = 'plan'; __t.render(); }); await p2.click('[data-act="import-open"]'); await p2.waitForTimeout(150);
  console.log('no sync config:', await p2.$eval('.notice', el => el.textContent.slice(0, 44)), '| read disabled:', await p2.$eval('[data-act="import-read"]', el => el.disabled));
  await page.screenshot({ path: '/home/claude/sc-import-done.png' });
  console.log(errs.length ? 'ERRORS: ' + errs.join('\n') : 'no errors'); await browser.close();
})();
