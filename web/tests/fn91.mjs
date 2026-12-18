// Runs the import-program Edge Function under Node with a Deno shim and a fake network: login check, the daily cap,
// input validation, the model call shape, and the response mapping. Run: node --experimental-strip-types tests/fn91.mjs
let handler = null;
const env = { SUPABASE_URL: 'https://proj.supabase.co', SUPABASE_PUBLISHABLE_KEYS: JSON.stringify({ default: 'sb_publishable_x' }), SUPABASE_SECRET_KEYS: JSON.stringify({ default: 'sb_secret_x' }), ANTHROPIC_API_KEY: 'sk-ant-test' };
globalThis.Deno = { env: { get: k => env[k] }, serve: fn => { handler = fn; } };
const calls = []; let logRows = 0, modelReply = null, modelStatus = 200, userOk = true;
globalThis.fetch = async (url, opts) => {
  opts = opts || {}; calls.push([url, opts]);
  const j = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  if (url.endsWith('/auth/v1/user')) return userOk && /Bearer good/.test(opts.headers.Authorization) ? j(200, { id: 'u1' }) : j(401, { msg: 'bad' });
  if (url.includes('/rest/v1/import_log')) { if (opts.method === 'POST') { logRows++; return new Response('', { status: 201 }); } return j(200, Array.from({ length: logRows }, () => ({ at: 'x' }))); }
  if (url.includes('api.anthropic.com')) return j(modelStatus, modelReply);
  throw new Error('unexpected ' + url);
};
await import('../../supabase/functions/import-program/index.ts');
const post = (body, token) => handler(new Request('https://proj.supabase.co/functions/v1/import-program', { method: 'POST', headers: { authorization: 'Bearer ' + (token || 'good'), 'content-type': 'application/json' }, body: JSON.stringify(body) }));
const show = async (label, res) => { const b = await res.json().catch(() => null); console.log(label + ':', res.status, b && (b.error || (b.program ? 'program ' + b.program.days.length + ' days' : JSON.stringify(b)))); return b; };

const good = { found: true, name: 'PPL', notes: 'Add 5 lb when you hit the top of the range.', days: [
  { name: 'Push', weekday: 1, rest: false, exercises: [
    { name: 'Barbell Bench Press', kind: 'lift', muscle: 'chest', equipment: 'barbell', sets: 4, reps_lo: 6, reps_hi: 8, to_failure: false, seconds: 0, minutes: 0, superset_with_next: false, rest_seconds: 180, tempo: '', note: 'RPE 8' },
    { name: 'DB Incline Press', kind: 'lift', muscle: 'chest', equipment: 'dumbbell', sets: 3, reps_lo: 8, reps_hi: 12, to_failure: false, seconds: 0, minutes: 0, superset_with_next: true, rest_seconds: 0, tempo: '3-1-1', note: '' },
    { name: 'Lateral Raise', kind: 'lift', muscle: 'shoulders', equipment: 'dumbbell', sets: 3, reps_lo: 15, reps_hi: 0, to_failure: false, seconds: 0, minutes: 0, superset_with_next: false, rest_seconds: 0, tempo: '', note: '' },
    { name: 'Plank', kind: 'lift', muscle: 'core', equipment: 'bodyweight', sets: 3, reps_lo: 0, reps_hi: 0, to_failure: false, seconds: 60, minutes: 0, superset_with_next: false, rest_seconds: 0, tempo: '', note: '' } ] },
  { name: 'Rest', weekday: -1, rest: true, exercises: [] },
  { name: 'Legs', weekday: 3, rest: false, exercises: [
    { name: 'Back Squat', kind: 'lift', muscle: 'legs', equipment: 'barbell', sets: 5, reps_lo: 5, reps_hi: 0, to_failure: false, seconds: 0, minutes: 0, superset_with_next: false, rest_seconds: 0, tempo: '', note: '80% of 1RM' },
    { name: 'Zone 2 bike', kind: 'cardio', muscle: 'cardio', equipment: '', sets: 1, reps_lo: 0, reps_hi: 0, to_failure: false, seconds: 0, minutes: 20, superset_with_next: false, rest_seconds: 0, tempo: '', note: '' } ] } ] };
const modelOk = { content: [{ type: 'text', text: JSON.stringify(good) }], stop_reason: 'end_turn', usage: { input_tokens: 4000, output_tokens: 900 } };

console.log('OPTIONS:', (await handler(new Request('https://x/', { method: 'OPTIONS' }))).status);
await show('no token', await post({ text: 'Day 1: squat 3x5' }, 'bad'));
await show('bad body', await post({}));
await show('empty text', await post({ text: '   ' }));
await show('bad media', await post({ image: { media: 'image/bmp', data: 'AAAA' } }));
await show('too big pdf', await post({ pdf: 'A'.repeat(9 * 1024 * 1024 + 1) }));
modelReply = modelOk;
const ok = await show('text program', await post({ text: 'Day 1: Push\nBench 4x6-8' }));
const req = calls.filter(c => c[0].includes('api.anthropic.com')).pop(); const sent = JSON.parse(req[1].body);
console.log('model request:', sent.model, '| version', req[1].headers['anthropic-version'], '| key header set', !!req[1].headers['x-api-key'], '| output_config', JSON.stringify(sent.output_config).slice(0, 40), '| blocks', sent.messages[0].content.map(b => b.type).join('+'), '| no tool_choice', sent.tool_choice === undefined, '| usage returned', JSON.stringify(ok.usage));
console.log('log rows after one import:', logRows);
await post({ pdf: 'QUJD' }); const pdfReq = JSON.parse(calls.filter(c => c[0].includes('api.anthropic.com')).pop()[1].body); console.log('pdf block:', JSON.stringify(pdfReq.messages[0].content[0]).slice(0, 90));
await post({ image: { media: 'image/jpeg', data: 'QUJD' } }); const imgReq = JSON.parse(calls.filter(c => c[0].includes('api.anthropic.com')).pop()[1].body); console.log('image block:', JSON.stringify(imgReq.messages[0].content[0]).slice(0, 90));
logRows = 10; await show('cap reached', await post({ text: 'x' })); logRows = 0;
modelReply = { content: [{ type: 'text', text: JSON.stringify({ found: false, name: '', notes: '', days: [] }) }], stop_reason: 'end_turn' }; await show('not a program', await post({ text: 'grocery list' }));
modelReply = { content: [{ type: 'text', text: JSON.stringify(good) }], stop_reason: 'max_tokens' }; await show('truncated', await post({ text: 'x' }));
modelStatus = 429; modelReply = { error: { message: 'rate' } }; await show('model busy', await post({ text: 'x' }));
modelStatus = 401; await show('key refused', await post({ text: 'x' }));
modelStatus = 400; modelReply = { error: { message: 'Could not process PDF' } }; await show('model 400', await post({ text: 'x' }));
env.ANTHROPIC_API_KEY = ''; await show('no key', await post({ text: 'x' }));
/* 6.4: the schema carries circuits, and every object in it closes additionalProperties and requires every property, as structured outputs demand. */
const schema = sent.output_config.format.schema; const bad = [];
(function walk(node, path) { if (!node || typeof node !== 'object') return; if (node.type === 'object') { if (node.additionalProperties !== false) bad.push(path + ': open'); const keys = Object.keys(node.properties || {}); if (!node.required || keys.some(k => node.required.indexOf(k) < 0) || node.required.some(k => keys.indexOf(k) < 0)) bad.push(path + ': required mismatch'); for (const k of keys) walk(node.properties[k], path + '.' + k); } if (node.type === 'array') walk(node.items, path + '[]'); })(schema, 'root');
const day = schema.properties.days.items.properties, exProps = day.exercises.items.properties, circ = day.circuits.items.properties;
console.log('schema: exercise.circuit', exProps.circuit.type, '| day.circuits fields', Object.keys(circ).join(','), '| modes', circ.mode.enum.join('/'), '| strict', bad.length ? bad.join('; ') : 'ok', '| prompt mentions circuits', /circuit/.test(sent.system));
