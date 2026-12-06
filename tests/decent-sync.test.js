const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

// The function is one file so it can be pasted into Supabase; its rules are
// plain JavaScript between two marks and are tested from that same file.
const src = fs.readFileSync(path.join(__dirname, '../supabase/functions/decent-sync/index.ts'), 'utf8');
const rules = src.split('// --- rules')[1].split('// --- end of rules')[0].replace(/^.*\n/, '');
const { keyOk, cleanResult, appAction, pcAction } = new Function(rules + '\nreturn { keyOk, cleanResult, appAction, pcAction };')();

const T0 = Date.parse('2026-12-04T06:00:00.000Z');
const MIN = 60000;
function setup() {
  const row = { job_id: null, status: 'idle', requested_at: null, finished_at: null, result: null, error: null, pc_seen_at: null };
  const store = {
    row,
    async get() { return { ...row }; },
    async set(f, onlyIf) { if (!onlyIf || row.job_id === onlyIf) Object.assign(row, f); }
  };
  let n = 0;
  return {
    row,
    app: (body, now = T0) => appAction(body, { store, who: 'admin@x', now, newId: () => 'job' + (++n) }),
    pc: (body, now = T0) => pcAction(body, { store, now })
  };
}
const result = rows => ({ from: '2026-11-04T00:00:00+05:30', readAt: '2026-12-04T11:30:00+05:30', rows });

test('the key must be long and exactly right', () => {
  const key = 'k'.repeat(40);
  assert.equal(keyOk(key, key), true);
  assert.equal(keyOk('k'.repeat(39) + 'x', key), false);
  assert.equal(keyOk('', ''), false);
  assert.equal(keyOk('short', 'short'), false);
  assert.equal(keyOk(undefined, undefined), false);
});

test('the office PC gets work only after the button was pressed', async () => {
  const s = setup();
  assert.deepEqual((await s.pc({ action: 'poll' })).body, { jobId: null });
  const { jobId, pcSeconds } = (await s.app({ action: 'request' }, T0 + 5000)).body;
  assert.equal(pcSeconds, 5);
  assert.equal((await s.pc({ action: 'poll' }, T0 + 10000)).body.jobId, jobId);
  assert.equal((await s.app({ action: 'status', jobId }, T0 + 11000)).body.status, 'reading');
  assert.equal((await s.pc({ action: 'deliver', jobId, result: result([]) }, T0 + 12000)).status, 200);
  const done = (await s.app({ action: 'status', jobId }, T0 + 13000)).body;
  assert.deepEqual([done.status, done.result.rows], ['done', []]);
  assert.deepEqual((await s.pc({ action: 'poll' }, T0 + 20000)).body, { jobId: null }, 'one press, one read');
});

test('two admins pressing together share one request; an old one is replaced', async () => {
  const s = setup();
  const a = (await s.app({ action: 'request' })).body.jobId;
  assert.equal((await s.app({ action: 'request' }, T0 + MIN)).body.jobId, a);
  const b = (await s.app({ action: 'request' }, T0 + 4 * MIN)).body.jobId;
  assert.notEqual(b, a);
  assert.equal((await s.app({ action: 'status', jobId: a }, T0 + 4 * MIN)).body.status, 'replaced');
});

test('an answer that comes too late, or for another request, is refused', async () => {
  const s = setup();
  const jobId = (await s.app({ action: 'request' })).body.jobId;
  assert.equal((await s.pc({ action: 'deliver', jobId: 'x', result: result([]) })).status, 409);
  assert.equal((await s.pc({ action: 'deliver', jobId, result: result([]) }, T0 + 4 * MIN)).status, 409);
  assert.equal((await s.app({ action: 'status', jobId }, T0 + 4 * MIN)).body.status, 'late');
  assert.equal((await s.pc({ action: 'poll' }, T0 + 4 * MIN)).body.jobId, null);
});

test('a problem on the office PC is shown in the app', async () => {
  const s = setup();
  const jobId = (await s.app({ action: 'request' })).body.jobId;
  await s.pc({ action: 'fail', jobId, error: 'Could not connect to Decent' });
  assert.deepEqual((await s.app({ action: 'status', jobId })).body, { status: 'failed', pcSeconds: 0, error: 'Could not connect to Decent' });
});

test('receipts are not kept for more than an hour', async () => {
  const s = setup();
  const jobId = (await s.app({ action: 'request' })).body.jobId;
  await s.pc({ action: 'deliver', jobId, result: result([{ voucherId: '1' }]) });
  await s.pc({ action: 'poll' }, T0 + 30 * MIN);
  assert.ok(s.row.result);
  await s.pc({ action: 'poll' }, T0 + 61 * MIN);
  assert.equal(s.row.result, null);
});

test('only known fields pass, and a broken number is not turned into 0', () => {
  const { result: r } = cleanResult(result([{ voucherId: 26, amount: 'abc', party: 'A', phone: '99', lines: [{ type: 'GatePass', paid: '10.5', tds: null, billNos: ['1/H', '', null], pan: 'x' }] }]));
  assert.equal(r.rows[0].voucherId, '26');
  assert.equal(r.rows[0].amount, null);
  assert.equal('phone' in r.rows[0], false);
  assert.deepEqual(r.rows[0].lines[0].billNos, ['1/H']);
  assert.equal(r.rows[0].lines[0].paid, 10.5);
  assert.equal('pan' in r.rows[0].lines[0], false);
  assert.ok(cleanResult({ rows: 'x' }).error);
  assert.ok(cleanResult({ rows: [] }).error, 'the read window is needed');
  assert.ok(cleanResult(result(new Array(3001).fill({}))).error);
});

test('unknown actions are refused', async () => {
  const s = setup();
  assert.equal((await s.app({ action: 'deliver' })).status, 400);
  assert.equal((await s.pc({ action: 'request' })).status, 400);
});

test('the button is checked by the database: admin, or staff given the Decent sync permission', () => {
  const fn = src.split('// --- end of rules')[1];
  assert.match(fn, /rpc\('cq_can_decent_sync'\)/);
  assert.doesNotMatch(fn, /rpc\('cq_is_admin'\)/);
  const sql = fs.readFileSync(path.join(__dirname, '../supabase/decent-sync.sql'), 'utf8');
  assert.match(sql, /add column if not exists decent_sync boolean not null default false/);
  assert.match(sql, /function public\.cq_can_decent_sync\(\)/);
  assert.match(sql, /public\.cq_is_admin\(\)\s+or\s+exists/);
  assert.match(sql, /user_id = auth\.uid\(\) and active and decent_sync/);
  assert.match(sql, /revoke execute on function public\.cq_can_decent_sync\(\) from public, anon/);
  assert.match(sql, /grant execute on function public\.cq_can_decent_sync\(\) to authenticated/);
  assert.doesNotMatch(sql, /@/, 'no staff email in the public repo');
});
