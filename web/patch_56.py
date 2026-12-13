# v5.6: goals (lift, club, body weight, workouts a week, a run, total distance, drinks a week) with pace lines on Progress,
# and a drinks tracker on Today with a weekly number, dry-day streaks, tiles and two badges.
def sub(src, old, new):
    assert old in src, 'anchor missing: ' + old[:110]
    assert src.count(old) == 1, 'anchor not unique: ' + old[:110]
    return src.replace(old, new, 1)

p2 = open('part2.js', encoding='utf-8').read()
p2 = sub(p2, "const APP_VERSION = '5.5',", "const APP_VERSION = '5.6',")
p2 = sub(p2, "    custom: [], recovery: [], water: {}, ach: {earned: {}}, cycle:", "    custom: [], recovery: [], water: {}, drinks: {}, goals: [], ach: {earned: {}}, cycle:")
p2 = sub(p2, "water: {on: false, goal: 0, bonus: true}, lightUntil: null, setupDone: !!withSample},",
             "water: {on: false, goal: 0, bonus: true}, alcohol: {on: false, weekly: 7, since: null}, lightUntil: null, setupDone: !!withSample},")
p2 = sub(p2, "    s.ach = Object.assign({earned: {}}, s.ach || {}); if (!s.ach.earned || typeof s.ach.earned !== 'object') s.ach.earned = {};",
             "    s.ach = Object.assign({earned: {}}, s.ach || {}); if (!s.ach.earned || typeof s.ach.earned !== 'object') s.ach.earned = {};\n    s.goals = Array.isArray(s.goals) ? s.goals : []; s.drinks = s.drinks && typeof s.drinks === 'object' ? s.drinks : {}; s.settings.alcohol = Object.assign({on: false, weekly: 7, since: null}, s.settings.alcohol || {});")
# two badges for dry stretches
p2 = sub(p2, "const ACHV_CATS = [['consistency', 'Consistency'], ['strength', 'Strength'], ['volume', 'Volume'], ['cardio', 'Cardio'], ['hydration', 'Hydration']];",
             "const ACHV_CATS = [['consistency', 'Consistency'], ['strength', 'Strength'], ['volume', 'Volume'], ['cardio', 'Cardio'], ['hydration', 'Hydration'], ['drinks', 'Drinks']];")
p2 = sub(p2, "  add('h30', 'hydration', 'Hydrated month', 'Hit your water goal thirty days in a row', 'drop', () => hydrationRun(30));",
             "  add('h30', 'hydration', 'Hydrated month', 'Hit your water goal thirty days in a row', 'drop', () => hydrationRun(30));\n  add('dry7', 'drinks', 'Dry week', 'Seven days in a row without a drink', 'leaf', () => dryRun(7));\n  add('dry30', 'drinks', 'Dry month', 'Thirty days in a row without a drink', 'leaf', () => dryRun(30));")
p2 = p2.rstrip('\n') + '\n' + open('engine_56.js', encoding='utf-8').read()
open('part2.js', 'w', encoding='utf-8').write(p2)

p3 = open('part3.js', encoding='utf-8').read()
p3 = sub(p3, "/* ---------- the 1000 lb club card ---------- */", open('ui_56.js', encoding='utf-8').read().lstrip('\n') + "\n/* ---------- the 1000 lb club card ---------- */")
p3 = sub(p3, "  drop: '<path d=\"M14 3s7 8 7 13a7 7 0 0 1-14 0c0-5 7-13 7-13z\"/>'\n};",
             "  drop: '<path d=\"M14 3s7 8 7 13a7 7 0 0 1-14 0c0-5 7-13 7-13z\"/>',\n  leaf: '<path d=\"M5 23C5 12 12 5 23 5c0 11-7 18-18 18z\"/><path d=\"M5 23L17 11\"/>'\n};")
# Progress: goals lead
p3 = sub(p3, "(scoreOn() ? scoreCard() : (liftOn() ? standardsCard(true) : '')) + (liftOn() ? clubCard() : '') + achievementsCard() + picksCard() +",
             "(scoreOn() ? scoreCard() : (liftOn() ? standardsCard(true) : '')) + goalsCard() + (liftOn() ? clubCard() : '') + achievementsCard() + picksCard() +")
# Today: drinks under water; You: the setting under water
p3 = sub(p3, "recoveryCard(tk) + waterCard(tk) + installCard()", "recoveryCard(tk) + waterCard(tk) + drinksCard(tk) + installCard()")
p3 = sub(p3, "    waterSettings() +\n", "    waterSettings() + alcoholSettings() +\n")
# sheets
p3 = sub(p3, "  } else if (sheet.type === 'achv') {\n    inner = achievementsSheet();",
             "  } else if (sheet.type === 'goal') {\n    inner = goalSheet();\n  } else if (sheet.type === 'achv') {\n    inner = achievementsSheet();")
p3 = sub(p3, "(w.prs.length ? '<div style=\"margin-top:12px\">' + prLines(w) + '</div>' : '') + newBadgesHTML(w.ach) +",
             "(w.prs.length ? '<div style=\"margin-top:12px\">' + prLines(w) + '</div>' : '') + newBadgesHTML(w.ach) + goalsReachedHTML(w.goalsDone) +")
p3 = sub(p3, "  try { w.ach = achievements().fresh; } catch (e) { w.ach = []; }",
             "  try { w.ach = achievements().fresh; } catch (e) { w.ach = []; }\n  try { w.goalsDone = goalsCheck().map(g => g.id); } catch (e) { w.goalsDone = []; }")
# body weight logged: goals may land
p3 = sub(p3, "if (ex0) Object.assign(ex0, entry); else state.bodyweights.push(entry); toast('Logged ' + dispW(p.bw) + ' ' + wUnit()); render(); break; }",
             "if (ex0) Object.assign(ex0, entry); else state.bodyweights.push(entry); toast('Logged ' + dispW(p.bw) + ' ' + wUnit()); render(); try { toastGoals(goalsCheck()); } catch (e) {} break; }")
# click handlers
p3 = sub(p3, "    case 'achv-open': sheet = {type: 'achv'}; renderModal(); break;",
             """    case 'achv-open': sheet = {type: 'achv'}; renderModal(); break;
    case 'goal-new': sheet = {type: 'goal', id: null, draft: newGoal('lift')}; renderModal(); break;
    case 'goal-edit': { const g = (state.goals || []).find(x => x.id === t.dataset.id); if (!g) break; sheet = {type: 'goal', id: g.id, draft: JSON.parse(JSON.stringify(g))}; renderModal(); break; }
    case 'goal-step': { const d = sheet && sheet.draft; if (!d) break; const step = d.type === 'bw' ? (isKg() ? 0.5 * LB_PER_KG : 1) : (isKg() ? 2.5 * LB_PER_KG : 5); d.target = Math.max(0, Math.round((d.target + step * +t.dataset.d) * 100) / 100); const inp = $('input[data-goal="target"]'); if (inp) inp.value = dispW(d.target); break; }
    case 'goal-save': { const d = sheet && sheet.draft; if (!d) break; const inp = $('input[data-goal="target"]'); if (inp && !isNaN(parseFloat(inp.value))) d.target = Math.max(0, toLb(parseFloat(inp.value))); if (!state.goals) state.goals = []; d.updated = Date.now(); const i = state.goals.findIndex(x => x.id === d.id); if (i >= 0) state.goals[i] = d; else state.goals.push(d); const p = goalProgress(d); if (p.done && !d.done) d.done = todayKey(); const msg = p.done ? 'Already there: ' + goalTitle(d) : (i >= 0 ? 'Goal saved' : 'Goal added: ' + goalTitle(d)); closeSheet(); save(); render(); toast(msg); break; }
    case 'goal-remove': { const g = sheet && (state.goals || []).find(x => x.id === sheet.id); if (g) { g.removed = true; g.updated = Date.now(); } closeSheet(); save(); render(); toast('Goal removed'); break; }
    case 'drinks-toggle': { const a = state.settings.alcohol; a.on = !a.on; if (a.on && !a.since) a.since = todayKey(); save(); render(); break; }
    case 'drink-add': { const n = +t.dataset.n || 1; drinkAdd(todayKey(), n, t.dataset.k); render(); const wk = drinksWeek(todayKey()), max = drinksWeekly(); toast(max ? fmtDrinks(wk) + ' of ' + max + ' this week' : fmtDrinks(drinksTotal(todayKey())) + ' today'); break; }
    case 'drink-undo': { const l = state.drinks && state.drinks[todayKey()]; if (l && l.length) { l.pop(); save(); render(); } break; }""")
# change handlers: the goal sheet's fields, the weekly drinks number
p3 = sub(p3, "  if (el.dataset.tgt) {\n",
             """  if (el.dataset.goal !== undefined && sheet && sheet.type === 'goal') {
    const d = sheet.draft, k = el.dataset.goal;
    if (k === 'type') { const nd = newGoal(el.value); nd.id = d.id; nd.created = d.created; sheet.draft = nd; }
    else if (k === 'ex') d.ex = el.value;
    else if (k === 'target') { if (d.type === 'club') d.target = +el.value; else { const v = parseFloat(el.value); if (!isNaN(v)) d.target = Math.max(0, toLb(v)); return; } }
    else if (k === 'n' || k === 'weeks' || k === 'max') d[k] = +el.value;
    else if (k === 'mi') d.mi = +el.value;
    else if (k === 'by') d.by = el.value;
    renderModal(); return;
  }
  if (el.dataset.tgt) {
""")
p3 = sub(p3, "    else if (k === 'tone') {", "    else if (k === 'drinksWeekly') state.settings.alcohol.weekly = +el.value;\n    else if (k === 'tone') {")
# tiles
p3 = sub(p3, "  for (const k of recKinds()) { if (m[k[0] + '7']) {",
             "  if (m.drinks7 && drinksOn()) tiles.push(tile(fmtDrinks(drinksBetween(d7, todayKey())), 'Drinks', 'last 7 days' + (drinksWeekly() ? ', your number is ' + drinksWeekly() + ' a week' : '')));\n  if (m.dry30 && drinksOn()) tiles.push(tile(dryDaysSince(d30), 'Dry days', 'last 30 days'));\n  for (const k of recKinds()) { if (m[k[0] + '7']) {")
p3 = sub(p3, "['hot7', 'Hot tub, 7 days', 'rec:hot']];", "['hot7', 'Hot tub, 7 days', 'rec:hot'], ['drinks7', 'Drinks, 7 days', 'drinks'], ['dry30', 'Dry days, 30 days', 'drinks']];")
p3 = sub(p3, "(x[2] === 'lift' ? liftOn() : x[2] === 'cardio' ? cardioOn() : !!(state.settings.rec && state.settings.rec[x[2].slice(4)]))",
             "(x[2] === 'lift' ? liftOn() : x[2] === 'cardio' ? cardioOn() : x[2] === 'drinks' ? drinksOn() : !!(state.settings.rec && state.settings.rec[x[2].slice(4)]))")
# sync: goals by id, newest edit wins; drinks like water
p3 = sub(p3, "  out.water = out.water || {}; for (const d in (local.water || {})) { out.water[d] = out.water[d] || []; union(out.water[d], local.water[d], x => String(x.t)); }",
             "  out.water = out.water || {}; for (const d in (local.water || {})) { out.water[d] = out.water[d] || []; union(out.water[d], local.water[d], x => String(x.t)); }\n  out.drinks = out.drinks || {}; for (const d in (local.drinks || {})) { out.drinks[d] = out.drinks[d] || []; union(out.drinks[d], local.drinks[d], x => String(x.t)); }\n  out.goals = out.goals || []; for (const g of (local.goals || [])) { const i = out.goals.findIndex(x => x.id === g.id); if (i < 0) out.goals.push(g); else if ((g.updated || 0) > (out.goals[i].updated || 0)) out.goals[i] = g; }")
open('part3.js', 'w', encoding='utf-8').write(p3)

p1 = open('part1.html', encoding='utf-8').read()
p1 = sub(p1, "\n  /* Chart */\n", """
  /* goals and drinks */
  .goalrow{display:block; width:100%; text-align:left; background:var(--surface-2); border:1px solid var(--border); border-radius:var(--radius-sm); padding:10px 12px; color:var(--text); font:inherit; cursor:pointer}
  .goalrow .nm{font-weight:700; font-size:15px} .goalrow .pbar{margin:8px 0 6px}
  .pbar.done i{background:var(--good)}
  .lvlbar.over i{background:var(--warn)}
  .wday.had i::after{background:var(--warn); opacity:.85} .wday.dry.today i{outline:1px solid var(--accent)}
  .goalopts label{display:flex; flex-direction:column; gap:4px; font-size:13px; color:var(--muted); margin-bottom:10px} .goalopts select{width:100%; color:var(--text)} .goalopts .stepper-wrap{margin-bottom:10px}

  /* Chart */
""")
open('part1.html', 'w', encoding='utf-8').write(p1)
print('patched 5.6')
