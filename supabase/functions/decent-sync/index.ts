// "Sync from Decent". The app asks, the office PC answers; nothing is read from
// Decent unless an admin pressed the button. This function only passes the
// receipts on: it never changes a party, a bill or a payment.
//
//   App (admin login)                 Office PC (header x-decent-key)
//   { action: 'request' }             { action: 'poll' }
//   { action: 'status', jobId }       { action: 'deliver', jobId, result }
//                                     { action: 'fail', jobId, error }
//
// Secret DECENT_SYNC_KEY: at least 32 characters, the same key on the office PC.
// Change it to shut the PC out. Table: supabase/decent-sync.sql.
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

// --- rules (plain JavaScript, tested in tests/decent-sync.test.js) ---
const MIN_KEY = 32;
const JOB_MS = 3 * 60 * 1000;       // an unanswered request is dropped after this
const KEEP_MS = 60 * 60 * 1000;     // receipts are not kept longer than this
const MAX_ROWS = 3000;
const MAX_LINES = 500;
const MAX_BYTES = 4 * 1024 * 1024;
const WAITING = ['requested', 'reading'];

function keyOk(given, expected) {
  const a = String(given || ''), b = String(expected || '');
  if (b.length < MIN_KEY || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < b.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// Only the fields the app uses go through, in the shape it expects.
function cleanResult(input) {
  const text = (v, max = 120) => String(v == null ? '' : v).slice(0, max);
  const num = v => (v === null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
  const rows = input && Array.isArray(input.rows) ? input.rows : null;
  if (!rows) return { error: 'Send result.rows.' };
  if (rows.length > MAX_ROWS) return { error: `More than ${MAX_ROWS} receipts.` };
  if (isNaN(Date.parse(input.from)) || isNaN(Date.parse(input.readAt))) return { error: 'Send result.from and result.readAt.' };
  const line = l => ({
    type: text(l && l.type, 40), date: text(l && l.date, 10),
    billNos: (l && Array.isArray(l.billNos) ? l.billNos : []).slice(0, 5).map(x => text(x, 40)).filter(Boolean),
    billAmount: num(l && l.billAmount), paid: num(l && l.paid), disc: num(l && l.disc), rd: num(l && l.rd),
    claim: num(l && l.claim), tds: num(l && l.tds), less: num(l && l.less), add: num(l && l.add)
  });
  const row = r => {
    const lines = r && Array.isArray(r.lines) ? r.lines : [];
    if (lines.length > MAX_LINES) throw new Error('too many lines');
    return {
      voucherId: text(r && r.voucherId, 40), voucherNo: text(r && r.voucherNo, 40), date: text(r && r.date, 10), enteredAt: text(r && r.enteredAt, 40),
      party: text(r && r.party, 200), marka: text(r && r.marka, 80), master: text(r && r.master, 120), mode: text(r && r.mode, 40), ref: text(r && r.ref, 80),
      amount: num(r && r.amount), sameNames: num(r && r.sameNames), justNow: !!(r && r.justNow), approved: !(r && r.approved === false), lines: lines.map(line)
    };
  };
  try { return { result: { from: text(input.from, 40), readAt: text(input.readAt, 40), rows: rows.map(row) } }; }
  catch { return { error: `A receipt has more than ${MAX_LINES} lines.` }; }
}

const fresh = (job, now) => WAITING.includes(job.status) && now - Date.parse(job.requested_at) < JOB_MS;
const pcSeconds = (job, now) => (job.pc_seen_at ? Math.max(0, Math.round((now - Date.parse(job.pc_seen_at)) / 1000)) : null);
const iso = now => new Date(now).toISOString();

// store: { get(): the row, set(fields, onlyIfJob): true when it was changed }
async function appAction(body, { store, who, now, newId }) {
  const job = await store.get();
  if (body.action === 'request') {
    let id = job.job_id;
    if (!fresh(job, now)) {
      id = newId();
      await store.set({ job_id: id, status: 'requested', requested_by: who, requested_at: iso(now), finished_at: null, result: null, error: null });
    }
    return { status: 200, body: { jobId: id, pcSeconds: pcSeconds(job, now) } };
  }
  if (body.action === 'status') {
    const out = { status: job.status, pcSeconds: pcSeconds(job, now) };
    if (!body.jobId || body.jobId !== job.job_id) return { status: 200, body: { ...out, status: 'replaced' } };
    if (WAITING.includes(job.status) && !fresh(job, now)) return { status: 200, body: { ...out, status: 'late' } };
    if (job.status === 'done') out.result = job.result;
    if (job.status === 'failed') out.error = job.error;
    return { status: 200, body: out };
  }
  return { status: 400, body: { error: 'Unknown action.' } };
}

async function pcAction(body, { store, now }) {
  const job = await store.get();
  if (body.action === 'poll') {
    const seen = { pc_seen_at: iso(now) };
    if (fresh(job, now)) {
      // 'reading' is given again too: the PC may have restarted in between.
      await store.set({ ...seen, status: 'reading' }, job.job_id);
      return { status: 200, body: { jobId: job.job_id } };
    }
    if (job.result && now - Date.parse(job.finished_at) > KEEP_MS) await store.set({ ...seen, status: 'idle', result: null }, job.job_id);
    else await store.set(seen);
    return { status: 200, body: { jobId: null } };
  }
  if (body.action === 'deliver' || body.action === 'fail') {
    if (!body.jobId || body.jobId !== job.job_id || !fresh(job, now)) return { status: 409, body: { error: 'This request is over.' } };
    const end = { finished_at: iso(now), pc_seen_at: iso(now) };
    if (body.action === 'fail') {
      await store.set({ ...end, status: 'failed', result: null, error: String(body.error || 'Could not read Decent.').slice(0, 300) }, job.job_id);
      return { status: 200, body: { ok: true } };
    }
    const clean = cleanResult(body.result);
    if (clean.error) return { status: 400, body: { error: clean.error } };
    await store.set({ ...end, status: 'done', error: null, result: clean.result }, job.job_id);
    return { status: 200, body: { ok: true, rows: clean.result.rows.length } };
  }
  return { status: 400, body: { error: 'Unknown action.' } };
}
// --- end of rules ---

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};
function reply(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'Use POST.' });
  const url = Deno.env.get('SUPABASE_URL')!;
  try {
    const key = req.headers.get('x-decent-key');
    let who = '';
    if (key !== null) {
      if (!keyOk(key, Deno.env.get('DECENT_SYNC_KEY'))) return reply(401, { error: 'Wrong key.' });
    } else {
      // The person's own login, checked by the database's own rule.
      const asCaller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
        global: { headers: { Authorization: req.headers.get('Authorization') || '' } }, auth: { persistSession: false }
      });
      const { data: caller } = await asCaller.auth.getUser();
      if (!caller || !caller.user) return reply(401, { error: 'Please log in again.' });
      const { data: allowed, error } = await asCaller.rpc('cq_can_decent_sync');
      if (error || !allowed) return reply(403, { error: 'You do not have permission to sync payments from Decent.' });
      who = caller.user.email || '';
    }

    const raw = await req.text();
    if (raw.length > MAX_BYTES) return reply(413, { error: 'Too much data.' });
    let body;
    try { body = JSON.parse(raw); } catch { return reply(400, { error: 'Bad request.' }); }
    if (!body || typeof body !== 'object') return reply(400, { error: 'Bad request.' });

    const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
    const store = {
      async get() {
        const { data, error } = await db.from('cq_decent_job').select('*').eq('id', 1).single();
        if (error) throw error;
        return data;
      },
      async set(fields: Record<string, unknown>, onlyIfJob?: string) {
        let q = db.from('cq_decent_job').update(fields).eq('id', 1);
        if (onlyIfJob) q = q.eq('job_id', onlyIfJob);
        const { error } = await q;
        if (error) throw error;
      }
    };
    const now = Date.now();
    const out = key !== null
      ? await pcAction(body, { store, now })
      : await appAction(body, { store, who, now, newId: () => crypto.randomUUID() });
    return reply(out.status, out.body);
  } catch (e) {
    console.error(e);
    return reply(500, { error: 'The sync service had a problem. Nothing was changed.' });
  }
});
