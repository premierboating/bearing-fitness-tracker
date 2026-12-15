// v5.8 food log: off by default, targets from the macro card with an override, search/add with servings, edit, delete with a tombstone,
// quick numbers, custom foods, copy yesterday, the week sheet, tiles, the two badges and the sync merge.
const { chromium, devices } = require('playwright');
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext({ ...devices['iPhone 13'], colorScheme: 'dark' }); const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file:///home/claude/setlist/test.html?sample=1'); await page.waitForTimeout(500);
  const ev = fn => page.evaluate(fn);
  const logs = () => ev(() => __t.mealLogs(__t.todayKey()).map(x => x.slot + ':' + x.name + '×' + x.qty + '=' + x.kcal + (x.food ? '' : ' (typed)')).join(' | ') || '(none)');

  // Off by default: no card on Today, settings row on You.
  console.log('food off: card on Today?', !!(await page.$('[data-act="food-pick"]')), '| foodOn:', await ev(() => __t.foodOn()));
  await ev(() => { __t.state.ui.view = 'you'; __t.render(); });
  console.log('settings row text:', await page.$eval('[data-act="food-toggle"]', el => el.closest('.between').textContent.trim().slice(0, 90)));
  await page.click('[data-act="food-toggle"]'); await page.waitForTimeout(200);
  const tg0 = await ev(() => __t.foodTargets());
  console.log('on → targets from macro card:', JSON.stringify(tg0), '| chip:', await page.$eval('[data-act="food-own"]', el => el.textContent));
  await page.click('[data-act="food-own"]'); await page.waitForTimeout(200);
  console.log('own targets:', JSON.stringify(await ev(() => __t.foodTargets())), '| chip:', await page.$eval('[data-act="food-own"]', el => el.textContent));
  await page.click('[data-act="food-target"][data-k="cal"][data-d="50"]'); await page.waitForTimeout(150);
  await page.click('[data-act="food-target"][data-k="p"][data-d="-5"]'); await page.waitForTimeout(150);
  console.log('steppers:', JSON.stringify(await ev(() => __t.state.settings.food.targets)));
  await page.fill('input[data-food-target="c"]', '300'); await page.dispatchEvent('input[data-food-target="c"]', 'change'); await page.waitForTimeout(150);
  console.log('typed carbs:', JSON.stringify(await ev(() => __t.foodTargets())));
  await page.click('[data-act="food-own"]'); await page.waitForTimeout(150);
  console.log('back to macro card:', JSON.stringify(await ev(() => __t.foodTargets())) === JSON.stringify(tg0));

  // Today: pick a catalog food for breakfast with 1.5 servings.
  await ev(() => { __t.state.ui.view = 'today'; __t.render(); }); await page.waitForTimeout(200);
  console.log('card on Today:', !!(await page.$('[data-act="food-pick"]')), '| kcal line:', await page.$eval('[data-act="food-week"]', el => el.closest('.card').textContent.replace(/\s+/g, ' ').trim().slice(0, 70)));
  await page.click('[data-act="food-pick"][data-slot="b"]'); await page.waitForTimeout(250);
  console.log('pick sheet: focused search?', await ev(() => document.activeElement && document.activeElement.id), '| tabs:', await page.$$eval('[data-act="food-tab"]', els => els.map(e => e.textContent).join(',')), '| recent empty:', await page.$eval('#foodlist', el => el.textContent.trim().slice(0, 40)));
  await page.click('[data-act="food-tab"][data-t="all"]'); await page.waitForTimeout(150);
  console.log('all foods: chips', await page.$$eval('[data-act="food-cat"]', els => els.length), '| first:', await page.$eval('#foodlist .item', el => el.textContent.trim().slice(0, 40)));
  await page.click('[data-act="food-cat"][data-c="Protein"]'); await page.waitForTimeout(150);
  console.log('Protein chip first:', await page.$eval('#foodlist .item', el => el.textContent.trim().slice(0, 40)));
  await page.fill('#foodsearch', 'chicken br'); await page.waitForTimeout(200);
  const hits = await page.$$eval('#foodlist .item', els => els.map(e => e.textContent.trim().split('\n')[0].slice(0, 30)));
  console.log('search "chicken br":', hits.slice(0, 3).join(' / '), '| create/quick row:', !!(await page.$('[data-act="food-new"]')));
  await page.click('#foodlist .item'); await page.waitForTimeout(250);
  const chosen = await ev(() => ({ name: __t.sheet.food.name, kcal: __t.sheet.food.kcal }));
  console.log('add sheet:', await page.$eval('.sheet .h2', el => el.textContent), '| save label:', await page.$eval('[data-act="food-save"]', el => el.textContent));
  await page.click('[data-act="food-qty"][data-d="1"]'); await page.waitForTimeout(150);
  console.log('qty after +:', await page.$eval('input[data-food-qty]', el => el.value), '| live kcal:', await page.$eval('.sheet', el => (el.textContent.match(/(\d[\d,]*) kcal/) || [])[1]));
  await page.click('[data-act="food-save"]'); await page.waitForTimeout(300);
  console.log('logged:', await logs(), '| expected kcal', Math.round(chosen.kcal * 1.5), '| card shows:', await page.$eval('.foodrow', el => el.textContent.trim()));
  console.log('day totals:', JSON.stringify(await ev(() => __t.dayTotals(__t.todayKey()))));

  // Edit: 2 servings, moved to lunch. Then delete.
  await page.click('.foodrow'); await page.waitForTimeout(250);
  console.log('edit sheet:', await page.$eval('.sheet .eyebrow', el => el.textContent), '| slot select:', !!(await page.$('select[data-food-slot]')), '| delete:', !!(await page.$('[data-act="food-delete"]')));
  await page.selectOption('select[data-food-slot]', 'l'); await page.fill('input[data-food-qty]', '2'); console.log('live totals follow typing:', await page.$eval('#foodtot .v', el => el.textContent)); await page.click('[data-act="food-save"]'); await page.waitForTimeout(300);
  console.log('after edit:', await logs());
  await page.click('.foodrow'); await page.waitForTimeout(200); await page.click('[data-act="food-delete"]'); await page.waitForTimeout(300);
  console.log('after delete:', await logs(), '| tombstones:', await ev(() => Object.keys(__t.state.deleted.m).length));

  // Just the numbers for a snack.
  await page.click('[data-act="food-pick"][data-slot="s"]'); await page.waitForTimeout(200); await page.click('[data-act="food-quick"]'); await page.waitForTimeout(200);
  console.log('quick sheet:', await page.$eval('.sheet .h2', el => el.textContent), '| fields:', await page.$$eval('input[data-food-f]', els => els.map(e => e.dataset.foodF).join(',')));
  await page.click('[data-act="food-numbers-save"]'); await page.waitForTimeout(200);
  console.log('empty save blocked (sheet still open):', !!(await page.$('[data-act="food-numbers-save"]')));
  await page.fill('input[data-food-f="name"]', 'Gas station burrito'); await page.fill('input[data-food-f="p"]', '20'); await page.fill('input[data-food-f="c"]', '60'); await page.fill('input[data-food-f="f"]', '18');
  await page.click('[data-act="food-numbers-save"]'); await page.waitForTimeout(300);
  console.log('quick add (kcal from macros):', await logs());

  // Create a custom food from a search with no hits.
  await page.click('[data-act="food-pick"][data-slot="d"]'); await page.waitForTimeout(200); await page.fill('#foodsearch', 'Nana\'s lasagna'); await page.waitForTimeout(200);
  console.log('no hits:', await page.$eval('#foodlist', el => el.textContent.trim().slice(0, 25)), '| create label:', await page.$eval('[data-act="food-new"]', el => el.textContent));
  await page.click('[data-act="food-new"]'); await page.waitForTimeout(200);
  console.log('new sheet name prefilled:', await page.$eval('input[data-food-f="name"]', el => el.value), '| serving field:', !!(await page.$('input[data-food-f="serving"]')));
  await page.fill('input[data-food-f="serving"]', '1 slice'); await page.fill('input[data-food-f="kcal"]', '420'); await page.fill('input[data-food-f="p"]', '24'); await page.fill('input[data-food-f="c"]', '35'); await page.fill('input[data-food-f="f"]', '20');
  await page.click('[data-act="food-numbers-save"]'); await page.waitForTimeout(300);
  console.log('custom saved:', JSON.stringify(await ev(() => __t.state.foods.map(f => [f.name, f.serving, f.kcal, f.custom, !!f.id]))), '| logged:', await logs());
  console.log('search finds it:', await ev(() => __t.foodSearch('lasagna').map(f => f.name).join(',')), '| recent kinds (chicken was deleted):', await ev(() => __t.recentFoods(10).length));
  await page.click('[data-act="food-pick"][data-slot="d"]'); await page.waitForTimeout(200); await page.click('[data-act="food-tab"][data-t="custom"]'); await page.waitForTimeout(150);
  console.log('Mine tab:', await page.$eval('#foodlist', el => el.textContent.trim().slice(0, 30)));
  await page.click('[data-act="food-tab"][data-t="recent"]'); await page.waitForTimeout(150);
  console.log('Recent tab shows typed item for re-add:', !!(await page.$('[data-act="food-again"]')), '| and catalog item:', !!(await page.$('[data-act="food-choose"]')));
  await page.click('[data-act="food-again"]'); await page.waitForTimeout(200);
  console.log('re-add sheet from typed item:', await page.$eval('.sheet .h2', el => el.textContent));
  await page.click('[data-act="food-back"]'); await page.waitForTimeout(150); console.log('back lands on pick sheet:', !!(await page.$('#foodsearch')));
  await page.click('[data-act="close"]').catch(() => {}); await ev(() => { __t.sheet = null; __t.renderModal && __t.renderModal(); __t.render(); }); await page.waitForTimeout(150);

  // Copy yesterday's dinner.
  await ev(() => { const y = new Date(); y.setDate(y.getDate() - 1); const yk = y.getFullYear() + '-' + String(y.getMonth() + 1).padStart(2, '0') + '-' + String(y.getDate()).padStart(2, '0'); __t.mealAdd(yk, __t.mealItem(__t.foodById('salmon'), 1, 'd')); __t.mealAdd(yk, __t.mealItem(__t.foodById('rice'), 2, 'd')); __t.mealAdd(yk, __t.mealItem(__t.foodById('oats'), 1, 'b')); __t.render(); });
  await page.click('[data-act="food-pick"][data-slot="d"]'); await page.waitForTimeout(200);
  console.log('copy button:', await page.$eval('[data-act="food-copy"]', el => el.textContent));
  await page.click('[data-act="food-copy"]'); await page.waitForTimeout(300);
  console.log('after copy:', await logs());
  console.log('copies have new ids:', await ev(() => { const ids = []; for (const d in __t.state.meals) for (const x of __t.state.meals[d]) ids.push(x.id); return new Set(ids).size === ids.length; }));

  // Week sheet and tiles.
  await page.click('[data-act="food-week"]'); await page.waitForTimeout(250);
  console.log('week sheet rows:', await page.$$eval('.sheet .prline', els => els.length), '| mentions average:', /verage/.test(await page.$eval('.sheet', el => el.textContent)));
  await ev(() => { __t.sheet = null; __t.state.settings.metrics.foodKcal = true; __t.state.settings.metrics.foodProtein = true; __t.state.settings.metrics.foodAvg = true; __t.state.ui.view = 'today'; __t.render(); }); await page.waitForTimeout(200);
  console.log('tiles:', await page.$$eval('.tile', els => els.filter(e => /Calories|Protein/.test(e.textContent)).map(e => e.textContent.replace(/\s+/g, ' ').trim()).join(' | ')));
  await ev(() => { __t.state.settings.food.on = false; __t.render(); }); await page.waitForTimeout(150);
  console.log('tiles hidden when food off:', await page.$$eval('.tile', els => els.filter(e => /Calories|Protein/.test(e.textContent)).length) === 0);
  await ev(() => { __t.state.settings.food.on = true; });

  // Badges: seven days in a row logged, with protein at target.
  const before = await ev(() => __t.achievements().all.filter(a => a.cat === 'food').map(a => a.id + ':' + a.done + ':' + a.line).join(' | '));
  console.log('food badges before:', before);
  await ev(() => { const tg = __t.foodTargets(); for (let k = 1; k <= 6; k++) { const d = new Date(); d.setDate(d.getDate() - k); const dk = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); __t.mealAdd(dk, __t.mealItem({ name: 'Protein day', serving: '1 day', kcal: 2000, p: tg.p + 5, c: 200, f: 60 }, 1, 'd')); } __t.mealAdd(__t.todayKey(), __t.mealItem({ name: 'Protein top-up', serving: '1', kcal: 300, p: tg.p, c: 10, f: 5 }, 1, 's')); });
  console.log('food badges after:', await ev(() => { const a = __t.achievements(); return a.all.filter(x => x.cat === 'food').map(x => x.id + ':' + x.done + ':' + x.line).join(' | ') + ' | fresh: ' + a.fresh.join(','); }));

  // Merge: local item + tombstone, remote items, custom food by newest update.
  console.log('merge:', await ev(() => {
    const mk = (id, name) => ({ id, food: null, name, serving: '1', qty: 1, kcal: 100, p: 1, c: 1, f: 1, slot: 'l', t: 1 });
    const local = { meals: { '2026-01-02': [mk('a', 'A'), mk('b', 'B')] }, foods: [{ id: 'f1', name: 'Old name', updated: 1 }], deleted: { w: {}, r: {}, m: { c: 1 } } };
    const remote = { meals: { '2026-01-02': [mk('b', 'B'), mk('c', 'C')], '2026-01-03': [mk('d', 'D')] }, foods: [{ id: 'f1', name: 'New name', updated: 2 }, { id: 'f2', name: 'Remote only', updated: 1 }], deleted: { w: {}, r: {}, m: { a: 1 } } };
    const out = __t.mergeStates(local, remote);
    return Object.keys(out.meals).sort().map(d => d + '=' + out.meals[d].map(x => x.id).sort().join('')).join(' ') + ' | foods ' + out.foods.map(f => f.id + ':' + f.name).join(',') + ' | dead ' + Object.keys(out.deleted.m).sort().join('');
  }));
  await page.screenshot({ path: '/home/claude/sc-food.png' });
  console.log(errs.length ? 'ERRORS: ' + errs.join('\n') : 'no errors'); await browser.close();
})();
