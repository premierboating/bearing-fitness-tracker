// Bearing: "Import a program". Reads a workout program (a PDF, a photo or screenshot, or pasted text) with Claude and
// returns it as days and exercises for the app's review sheet. Nothing from the document is stored; the only row written
// is a timestamp per import so one account cannot run up the bill.
//
// Deploy from the Supabase dashboard: Edge Functions > Deploy a new function > Via Editor, name it import-program, paste
// this file, Deploy. On the function's page turn OFF "Verify JWT" (the platform check only understands legacy keys; this
// code checks the login itself). Under Edge Function Secrets add ANTHROPIC_API_KEY. Run supabase/import_log.sql once in
// the SQL editor. The app calls POST /functions/v1/import-program with the signed-in user's token.

const MODEL = 'claude-sonnet-5-5';
const API_VERSION = '2026-10-21';
const DAILY_CAP = 10;                  // imports per account per rolling 24 hours
const MAX_DATA = 9 * 1024 * 1024;      // base64 characters for a PDF or image (about 6.7 MB of file)
const MAX_TEXT = 60000;                // characters of pasted text
const MAX_TOKENS = 16000;

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

/* The shape the model must return. Every object closes additionalProperties and lists every property as required,
   which is what structured outputs demand; "none" is an empty string or 0 rather than null to keep the schema plain. */
const SCHEMA = {
  type: 'object', additionalProperties: false, required: ['found', 'name', 'notes', 'days'],
  properties: {
    found: { type: 'boolean', description: 'true only when the input contains a workout program with named exercises' },
    name: { type: 'string', description: 'The program title as written, or an empty string' },
    notes: { type: 'string', description: 'Whatever applies to the whole program: how weeks progress, deloads, rest guidance, warm-up advice. Empty string if none.' },
    days: {
      type: 'array', description: 'Training days in the order the program lists them, rest days included when the program lays them out',
      items: {
        type: 'object', additionalProperties: false, required: ['name', 'weekday', 'rest', 'circuits', 'exercises'],
        properties: {
          name: { type: 'string', description: 'The day\'s title as written: "Push", "Day 1", "Upper A", "Monday"' },
          weekday: { type: 'integer', description: '0 for Sunday through 6 for Saturday when the program assigns the day to a weekday, otherwise -1' },
          rest: { type: 'boolean', description: 'true for a rest day in a repeating sequence; such a day has no exercises' },
          circuits: {
            type: 'array', description: 'One entry per circuit on this day, in order: a group of exercises done together as rounds, as an AMRAP, for time or as an EMOM. Empty when the day has none.',
            items: {
              type: 'object', additionalProperties: false, required: ['circuit', 'mode', 'rounds', 'minutes', 'rest_seconds', 'scheme'],
              properties: {
                circuit: { type: 'integer', description: 'The number the exercises of this circuit carry: 1 for the first circuit of the day, 2 for the next' },
                mode: { type: 'string', enum: ['rounds', 'amrap', 'fortime', 'emom'], description: 'rounds: a set number of rounds, resting between. amrap: as many rounds (or reps) as possible before a time cap. fortime: the rounds are done as fast as possible and the time is the score; a rep ladder like 21-15-9 is for time. emom: every minute on the minute.' },
                rounds: { type: 'integer', description: 'Rounds to complete for rounds and for time; 0 when a scheme gives them, for AMRAP and EMOM, or when not given' },
                minutes: { type: 'integer', description: 'The AMRAP time cap, or the total length of an EMOM, in minutes; 0 otherwise' },
                rest_seconds: { type: 'integer', description: 'Rest between rounds; 0 when none or not given' },
                scheme: { type: 'string', description: 'A rep ladder done for time, as written with hyphens: "21-15-9", "10-9-8-7-6-5-4-3-2-1"; empty otherwise' },
              },
            },
          },
          exercises: {
            type: 'array',
            items: {
              type: 'object', additionalProperties: false,
              required: ['name', 'kind', 'muscle', 'equipment', 'circuit', 'sets', 'reps_lo', 'reps_hi', 'to_failure', 'seconds', 'minutes', 'distance', 'distance_unit', 'pace', 'superset_with_next', 'rest_seconds', 'tempo', 'note'],
              properties: {
                name: { type: 'string', description: 'The exercise name exactly as written, without the sets and reps' },
                kind: { type: 'string', enum: ['lift', 'cardio', 'other'] },
                muscle: { type: 'string', enum: ['chest', 'shoulders', 'back', 'arms', 'legs', 'core', 'full body', 'cardio', 'other'] },
                equipment: { type: 'string', enum: ['barbell', 'dumbbell', 'cable', 'machine', 'bodyweight', 'kettlebell', 'band', 'smith', 'other', ''] },
                circuit: { type: 'integer', description: 'The number of the circuit this exercise belongs to, matching an entry in the day\'s circuits; 0 when the exercise stands alone' },
                sets: { type: 'integer', description: 'Working sets; 0 when not given, and 0 inside a circuit, whose rounds are given once in circuits' },
                reps_lo: { type: 'integer', description: 'Reps, or the low end of a range; inside a circuit the reps per round; 0 when not given, when the work is timed, or when a circuit\'s scheme gives the reps' },
                reps_hi: { type: 'integer', description: 'High end of a rep range; 0 when a single number is given' },
                to_failure: { type: 'boolean', description: 'true for a set taken to failure or an AMRAP set of a single exercise; a timed AMRAP of several minutes is a circuit instead' },
                seconds: { type: 'integer', description: 'Seconds per set (or per round) for timed holds such as planks; 0 otherwise' },
                minutes: { type: 'integer', description: 'Minutes for cardio or conditioning blocks, per round inside a circuit; 0 otherwise' },
                distance: { type: 'number', description: 'Distance for a run, walk, ride, row or carry, in the unit given, per round inside a circuit; 0 when none' },
                distance_unit: { type: 'string', enum: ['mi', 'km', 'm', ''], description: 'Unit of distance as written; empty when no distance' },
                pace: { type: 'string', description: 'Pace or speed target as written, e.g. "9:30/mi", "5:40 per km", "easy"; empty when none' },
                superset_with_next: { type: 'boolean', description: 'true when this exercise is paired with the next one (A1/A2, "superset with") for a fixed number of sets; false inside a circuit' },
                rest_seconds: { type: 'integer', description: 'Prescribed rest between sets; 0 when not given' },
                tempo: { type: 'string', description: 'Tempo as written, e.g. 3-1-1; empty when not given' },
                note: { type: 'string', description: 'RPE, percent of max, load guidance, cues, or anything else attached to this exercise; empty when none' },
              },
            },
          },
        },
      },
    },
  },
};

const SYSTEM = 'You read workout programs and return them as structured data for a training log. Return only what the document says: never invent exercises, sets, reps or days. Keep exercise names exactly as written. When the program spans several weeks or phases with different sets and reps, return the first week or phase and describe the progression in notes. When a line gives both reps and a time, prefer reps. Running plans give distances ("6 miles easy", "long run 14", "10 km") and sometimes paces; put those in distance, distance_unit and pace rather than minutes. ' +
  'Programs often group exercises into a circuit: "3 rounds of", "complete 4 rounds", "circuit A", "AMRAP 12 min", "as many rounds as possible in 10 minutes", "for time", "21-15-9", "EMOM 10", "every minute on the minute", or a bracket joining several lines. Describe each such group once in the day\'s circuits and give every exercise in it that circuit\'s number, in the order the group lists them; leave sets 0 on those exercises and put the reps per round in reps_lo, a distance per round in distance, seconds per round in seconds. A rep ladder such as 21-15-9 is a for-time circuit with the ladder in scheme and reps_lo 0 on its exercises. A timed AMRAP is a circuit even when it holds one exercise; to_failure is only for a single set taken to failure. Two exercises alternated for a fixed number of sets (A1/A2, "superset") are superset_with_next, not a circuit. Exercises outside any circuit carry circuit 0. ' +
  'A day with no exercises that the program calls rest is a rest day. Use weekday only when the program names days of the week. If the input is not a workout program, set found to false and return no days.';

const INSTRUCTION = 'Extract the workout program from this document into the required structure.';

type Keys = { url: string; pub: string; secret: string };
function keys(): Keys {
  const url = Deno.env.get('SUPABASE_URL') || '';
  let pub = Deno.env.get('SUPABASE_ANON_KEY') || '', secret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  const pick = (raw: string | undefined, fallback: string) => {
    if (!raw) return fallback;
    try { const d = JSON.parse(raw); if (d && typeof d === 'object') { if (typeof d.default === 'string') return d.default; const first = Object.values(d).find(v => typeof v === 'string'); if (first) return first as string; } } catch (_) { /* legacy key */ }
    return fallback;
  };
  pub = pick(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS'), pub);
  secret = pick(Deno.env.get('SUPABASE_SECRET_KEYS'), secret);
  return { url, pub, secret };
}

/* Who is calling: the user's own token, checked against the auth service. */
async function userFrom(req: Request, k: Keys): Promise<string | null> {
  const authz = req.headers.get('authorization') || '';
  if (!/^Bearer\s+\S+/i.test(authz)) return null;
  try {
    const res = await fetch(k.url + '/auth/v1/user', { headers: { apikey: k.pub, Authorization: authz } });
    if (!res.ok) return null;
    const u = await res.json();
    return u && typeof u.id === 'string' ? u.id : null;
  } catch (_) { return null; }
}

/* The cap: count this account's imports in the last 24 hours, then record this one before the model runs. */
async function underCap(uid: string, k: Keys): Promise<{ ok: boolean; setup?: boolean }> {
  const h = { apikey: k.secret, Authorization: 'Bearer ' + k.secret, 'Content-Type': 'application/json' };
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const res = await fetch(k.url + '/rest/v1/import_log?select=at&user_id=eq.' + uid + '&at=gte.' + encodeURIComponent(since) + '&limit=' + (DAILY_CAP + 1), { headers: h });
  if (!res.ok) return { ok: false, setup: true };
  const rows = await res.json();
  if (!Array.isArray(rows)) return { ok: false, setup: true };
  if (rows.length >= DAILY_CAP) return { ok: false };
  const ins = await fetch(k.url + '/rest/v1/import_log', { method: 'POST', headers: { ...h, Prefer: 'return=minimal' }, body: JSON.stringify({ user_id: uid }) });
  if (!ins.ok) return { ok: false, setup: true };
  return { ok: true };
}

type Block = Record<string, unknown>;
/* What the app sent: one of pdf (base64), image {media, data} or text. */
function blockFrom(body: Record<string, unknown>): { block?: Block; error?: string; status?: number } {
  const b64 = /^[A-Za-z0-9+/=\s]+$/;
  if (typeof body.pdf === 'string') {
    if (body.pdf.length > MAX_DATA) return { error: 'That PDF is too big. Try a photo of each page, or paste the text.', status: 413 };
    if (!b64.test(body.pdf)) return { error: 'The PDF did not come through as expected.', status: 400 };
    return { block: { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: body.pdf } } };
  }
  const img = body.image as Record<string, unknown> | undefined;
  if (img && typeof img.data === 'string') {
    const media = String(img.media || 'image/jpeg');
    if (['image/jpeg', 'image/png', 'image/webp', 'image/gif'].indexOf(media) < 0) return { error: 'Use a JPEG, PNG or WebP image.', status: 400 };
    if (img.data.length > MAX_DATA) return { error: 'That image is too big.', status: 413 };
    if (!b64.test(img.data)) return { error: 'The image did not come through as expected.', status: 400 };
    return { block: { type: 'image', source: { type: 'base64', media_type: media, data: img.data } } };
  }
  if (typeof body.text === 'string') {
    const text = body.text.trim();
    if (!text) return { error: 'Paste the program first.', status: 400 };
    if (text.length > MAX_TEXT) return { error: 'That is more text than one program needs. Paste one program at a time.', status: 413 };
    return { block: { type: 'text', text: 'The program, as pasted:\n\n' + text } };
  }
  return { error: 'Send a PDF, an image or text.', status: 400 };
}

async function readProgram(block: Block, apiKey: string): Promise<{ program?: Record<string, unknown>; usage?: unknown; error?: string; status?: number }> {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': apiKey, 'anthropic-version': API_VERSION, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: MODEL, max_tokens: MAX_TOKENS, system: SYSTEM,
      messages: [{ role: 'user', content: [block, { type: 'text', text: INSTRUCTION }] }],
      output_config: { format: { type: 'json_schema', schema: SCHEMA } },
    }),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = body && body.error && body.error.message ? String(body.error.message) : 'status ' + res.status;
    console.error('model call failed:', res.status, msg);
    if (res.status === 429 || res.status === 529) return { error: 'The reader is busy right now. Try again in a minute.', status: 503 };
    if (res.status === 401) return { error: 'The import service is not set up (the API key was refused).', status: 500 };
    return { error: 'The reader could not handle that file (' + msg.slice(0, 120) + ').', status: 502 };
  }
  const text = (body.content || []).filter((c: Block) => c.type === 'text').map((c: Block) => c.text).join('');
  let program: Record<string, unknown> | null = null;
  try { program = JSON.parse(text); } catch (_) { program = null; }
  if (!program || typeof program !== 'object') return { error: 'The reader returned something unexpected. Try again.', status: 502 };
  if (body.stop_reason === 'max_tokens') return { error: 'That program is longer than one import can hold. Split it and try again.', status: 422 };
  return { program, usage: body.usage };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply(405, { error: 'POST only' });
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) return reply(500, { error: 'The import service is not set up (no API key).' });
  const k = keys();
  const uid = await userFrom(req, k);
  if (!uid) return reply(401, { error: 'Sign in again, then retry.' });

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch (_) { return reply(400, { error: 'Bad request body.' }); }
  const input = blockFrom(body || {});
  if (!input.block) return reply(input.status || 400, { error: input.error });

  const cap = await underCap(uid, k);
  if (!cap.ok) return cap.setup ? reply(500, { error: 'The import service is not set up (import log).' }) : reply(429, { error: 'That is ' + DAILY_CAP + ' imports in a day for this account. Try again tomorrow.' });

  const out = await readProgram(input.block, apiKey);
  if (!out.program) return reply(out.status || 502, { error: out.error });
  if (!out.program.found || !Array.isArray(out.program.days) || !out.program.days.length) return reply(422, { error: 'No workout program found in that. Try a clearer photo, or paste the text.' });
  return reply(200, { program: out.program, usage: out.usage });
});
