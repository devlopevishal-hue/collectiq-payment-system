const test = require('node:test');
const assert = require('node:assert');
const OS = require('../outstanding-sync.js');

const T = '2026-12-03';
let n = 0;
const makeId = () => 'new' + (++n);
const bill = (id, balance, x = {}) => ({ id, firstDate: '2026-10-01', balance, sourceAmount: balance, billNos: ['B' + id], policyDate: '2026-11-01', policyName: 'NET', ...x });
const rep = (id, balance, x = {}) => ({ firstDate: '2026-10-01', balance, sourceAmount: balance, billCount: 1, billNos: ['B' + id], policyDate: '2026-11-01', policyName: 'NET', ...x });
const party = (bills, x = {}) => ({ id: 'p1', marka: 'ABC TEX', master: 'M', bills, history: [], ...x });
const pay = (amount, billId, date = '2026-12-02', x = {}) => ({ id: 'pay' + (++n), markaId: 'p1', date, amount, allocations: [{ billId, amount }], ...x });
const run = (m, reported, payments = [], x = {}) => OS.applyReport(m, reported, { mode: 'sync', payments, today: T, makeId, ...x });
const bal = m => Object.fromEntries(m.bills.map(b => [b.id, b.balance]));

test('a payment not yet in the ERP stays paid when the report still shows the bill', () => {
  const m = party([bill(1, 0, { sourceAmount: 1000, erpBalance: 1000 })]);
  const r = run(m, [rep(1, 1000)], [pay(1000, 1)]);
  assert.deepStrictEqual(bal(m), { 1: 0 });
  assert.strictEqual(m.bills[0].erpBalance, 1000);
  assert.strictEqual(r.held, 1000);
});

test('the same for bills saved before erpBalance existed', () => {
  const m = party([bill(1, 400, { sourceAmount: 1000 })]);
  const r = run(m, [rep(1, 1000)], [pay(600, 1)]);
  assert.deepStrictEqual(bal(m), { 1: 400 });
  assert.strictEqual(r.held, 600);
});

test('once the ERP shows the payment nothing is taken off twice', () => {
  const m = party([bill(1, 400, { sourceAmount: 1000, erpBalance: 1000 })]);
  const r = run(m, [rep(1, 400)], [pay(600, 1)]);
  assert.deepStrictEqual(bal(m), { 1: 400 });
  assert.strictEqual(r.held, 0);
  run(m, [rep(1, 400)], [pay(600, 1)]);
  assert.deepStrictEqual(bal(m), { 1: 400 });
});

test('two payments, the ERP has only one of them', () => {
  const m = party([bill(1, 0, { sourceAmount: 1000, erpBalance: 1000 })]);
  const r = run(m, [rep(1, 700)], [pay(300, 1), pay(700, 1)]);
  assert.deepStrictEqual(bal(m), { 1: 0 });
  assert.strictEqual(r.held, 700);
});

test('the ERP adjusted the payment against another bill', () => {
  const m = party([bill(1, 0, { sourceAmount: 1000, erpBalance: 1000 }), bill(2, 1000)]);
  const r = run(m, [rep(1, 1000)], [pay(1000, 1)]);
  assert.deepStrictEqual(bal(m), { 1: 1000, 2: 0 });
  assert.strictEqual(r.held, 0);
});

test('the ERP keeps the payment on account (a new credit row)', () => {
  const m = party([bill(1, 0, { sourceAmount: 1000, erpBalance: 1000 })]);
  const r = run(m, [rep(1, 1000), rep(9, -1000)], [pay(1000, 1)]);
  assert.strictEqual(m.bills.reduce((s, b) => s + b.balance, 0), 0);
  assert.strictEqual(r.held, 0);
});

test('a new bill is added in full beside a held payment', () => {
  const m = party([bill(1, 0, { sourceAmount: 1000, erpBalance: 1000 })]);
  const r = run(m, [rep(1, 1000), rep(2, 500)], [pay(1000, 1)]);
  assert.deepStrictEqual(m.bills.map(b => b.balance), [0, 500]);
  assert.strictEqual(m.bills[1].erpBalance, 500);
  assert.strictEqual(r.added, 1);
});

test('a bounced payment (ERP balance goes up again) is pending again', () => {
  const m = party([bill(1, 0, { sourceAmount: 1000, erpBalance: 0 })]);
  const r = run(m, [rep(1, 1000)], [pay(1000, 1)]);
  assert.deepStrictEqual(bal(m), { 1: 1000 });
  assert.strictEqual(r.held, 0);
});

test('after 7 days the ERP figure wins and the party is marked for checking', () => {
  const m = party([bill(1, 0, { sourceAmount: 1000, erpBalance: 1000 })]);
  const r = run(m, [rep(1, 1000)], [pay(1000, 1, '2026-11-25')]);
  assert.deepStrictEqual(bal(m), { 1: 1000 });
  assert.deepStrictEqual(m.erpLate, { amount: 1000, since: T });
  assert.strictEqual(r.late, 1000);
  // Still not entered on the next sync: the mark stays. Entered: it goes.
  run(m, [rep(1, 1000)], [pay(1000, 1, '2026-11-25')], { today: '2026-12-04' });
  assert.deepStrictEqual(m.erpLate, { amount: 1000, since: T });
  run(m, [rep(1, 0)], [pay(1000, 1, '2026-11-25')], { today: '2026-12-05' });
  assert.ok(!('erpLate' in m));
});

test('a payment exactly 7 days old is still held', () => {
  const m = party([bill(1, 0, { sourceAmount: 1000, erpBalance: 1000 })]);
  run(m, [rep(1, 1000)], [pay(1000, 1, '2026-11-26')]);
  assert.deepStrictEqual(bal(m), { 1: 0 });
});

test('payments from the daily ERP report are already in the ERP, so never held', () => {
  const m = party([bill(1, 0, { sourceAmount: 1000, erpBalance: 1000 })]);
  const r = run(m, [rep(1, 1000)], [pay(1000, 1, '2026-12-02', { source: 'bulk-upload' })]);
  assert.deepStrictEqual(bal(m), { 1: 1000 });
  assert.strictEqual(r.held, 0);
  assert.ok(!('erpLate' in m));
});

test('no payment recorded: the ERP figure is used as before', () => {
  const m = party([bill(1, 300, { sourceAmount: 1000 })]);
  run(m, [rep(1, 1000)]);
  assert.deepStrictEqual(bal(m), { 1: 1000 });
});

test('bills not in a full report are cleared and reported', () => {
  const m = party([bill(1, 1000), bill(2, 500)]);
  const r = run(m, [rep(2, 500)]);
  assert.deepStrictEqual(bal(m), { 1: 0, 2: 500 });
  assert.strictEqual(m.bills[0].erpBalance, 0);
  assert.deepStrictEqual(r.cleared, [{ amount: 1000, billNos: ['B1'] }]);
});

test('append mode leaves unlisted bills alone and still holds payments', () => {
  const m = party([bill(1, 1000), bill(2, 0, { sourceAmount: 500, erpBalance: 500 })]);
  const r = run(m, [rep(2, 500)], [pay(500, 2)], { mode: 'append' });
  assert.deepStrictEqual(bal(m), { 1: 1000, 2: 0 });
  assert.strictEqual(r.cleared.length, 0);
});

test('CollectIQ advances are not touched', () => {
  const adv = { id: 'adv1', firstDate: T, balance: -200, sourceAmount: -200, billNos: ['ADV/1'], policyName: 'ADVANCE PAYMENT' };
  const m = party([bill(1, 0, { sourceAmount: 1000, erpBalance: 1000 }), { ...adv }]);
  run(m, [rep(1, 1000)], [{ ...pay(1200, 1), allocations: [{ billId: 1, amount: 1000 }, { billId: 'adv1', amount: 200, isAdvance: true }] }]);
  assert.strictEqual(m.bills[0].balance, 0);
  assert.deepStrictEqual(m.bills[1], adv);
});

test('two bills of one day and amount stay two bills', () => {
  const m = party([bill(1, 1000), bill(2, 1000)]);
  const r = run(m, [rep(2, 1000), rep(1, 1000)]);
  assert.deepStrictEqual(bal(m), { 1: 1000, 2: 1000 });
  assert.strictEqual(r.added, 0);
  assert.strictEqual(r.updated, 2);
});

test('old bills without numbers match on date and amount, and get the number', () => {
  const m = party([bill(1, 1000, { billNos: [] })]);
  const r = run(m, [rep(7, 1000)]);
  assert.strictEqual(r.added, 0);
  assert.deepStrictEqual(m.bills[0].billNos, ['B7']);
});

test('unposted: what CollectIQ shows as paid but the ERP did not show at the last sync', () => {
  const m = party([bill(1, 0, { sourceAmount: 1000, erpBalance: 1000 }), bill(2, 500, { erpBalance: 500 })]);
  assert.deepStrictEqual(OS.unposted(m, [pay(1000, 1), pay(50, 2, '2026-10-01')], T), { amount: 1000, date: '2026-12-02' });
  assert.strictEqual(OS.unposted(m, [], T), null);
  // Bills never synced with the new rule are not guessed at.
  assert.strictEqual(OS.unposted(party([bill(1, 0, { sourceAmount: 1000 })]), [pay(1000, 1)], T), null);
});

test('missing parties are marked until seen again, paid, or cleared', () => {
  const a = party([bill(1, 100)], { id: 'a' });
  const b = party([bill(1, 100)], { id: 'b', erpMissing: { since: '2026-12-01', file: 'old.xlsx' } });
  const c = party([bill(1, 100)], { id: 'c', erpMissing: { since: '2026-12-01', file: 'old.xlsx' } });
  const d = party([bill(1, 0)], { id: 'd', erpMissing: { since: '2026-12-01', file: 'old.xlsx' } });
  const big = Array.from({ length: 10 }, (_, i) => party([bill(1, 5)], { id: 's' + i }));
  const list = [a, b, c, d, ...big];
  const seen = new Set(['c', ...big.map(x => x.id)]);
  const r = OS.markMissing(list, seen, { today: T, file: 'new.xlsx' });
  assert.strictEqual(r.partial, false);
  assert.deepStrictEqual(a.erpMissing, { since: T, file: 'new.xlsx' });
  assert.deepStrictEqual(b.erpMissing, { since: '2026-12-01', file: 'old.xlsx' });
  assert.ok(!('erpMissing' in c));
  assert.ok(!('erpMissing' in d));
});

test('a part report (one master only) marks nobody', () => {
  const list = ['a', 'b', 'c'].map(id => party([bill(1, 100)], { id }));
  const r = OS.markMissing(list, new Set(['a']), { today: T, file: 'part.xlsx' });
  assert.strictEqual(r.partial, true);
  assert.ok(list.every(m => !m.erpMissing));
});

test('an ERP credit row goes away when a full report no longer has it', () => {
  const m = party([bill(1, 1000), bill(9, -1000, { erpBalance: -1000 })]);
  run(m, []);
  assert.deepStrictEqual(bal(m), { 1: 0, 9: 0 });
  const old = party([bill(9, -1000)]);
  run(old, []);
  assert.deepStrictEqual(bal(old), { 9: -1000 }); // where it came from is not known
});

// ---- Payments added by "Sync from Decent" ----
const decentPay = (amount, billId, enteredAt, x = {}) => pay(amount, billId, '2026-12-02', { source: 'decent', enteredAt, ...x });
const paidByDecent = () => party([bill(1, 0, { sourceAmount: 1000, erpBalance: 0 }), bill(2, 500)]); // Decent has it, so erpBalance came down too

test('an Excel older than a Decent payment does not bring the paid bill back', () => {
  const m = paidByDecent();
  const payments = [decentPay(1000, 1, '2026-12-03T12:00:00+05:30')];
  const r = run(m, [rep(1, 1000), rep(2, 500)], payments, { asOf: '2026-12-03T05:00:00.000Z' }); // 10:30 IST
  assert.deepStrictEqual(bal(m), { 1: 0, 2: 500 });
  assert.strictEqual(r.held, 1000);
  // and the next Excel, which has it, takes nothing off twice
  run(m, [rep(2, 500)], payments, { asOf: '2026-12-03T10:00:00.000Z' });
  assert.deepStrictEqual(bal(m), { 1: 0, 2: 500 });
});

test('an Excel newer than a Decent payment is used as it is', () => {
  const m = paidByDecent();
  const r = run(m, [rep(1, 1000), rep(2, 500)], [decentPay(1000, 1, '2026-12-03T10:00:00+05:30')], { asOf: '2026-12-03T10:00:00.000Z' });
  assert.deepStrictEqual(bal(m), { 1: 1000, 2: 500 }, 'removed in Decent: due again');
  assert.strictEqual(r.held, 0);
});

test('a hand payment and a Decent payment, both missing in an older Excel, are both kept', () => {
  const m = party([bill(1, 0, { sourceAmount: 1000, erpBalance: 0 }), bill(2, 200, { sourceAmount: 500, erpBalance: 500 })]);
  const r = run(m, [rep(1, 1000), rep(2, 500)], [decentPay(1000, 1, '2026-12-03T12:00:00+05:30'), pay(300, 2)], { asOf: '2026-12-03T05:00:00.000Z' });
  assert.deepStrictEqual(bal(m), { 1: 0, 2: 200 });
  assert.strictEqual(r.held, 1300);
});

test('a Decent payment is not shown as missing in the ERP', () => {
  const m = paidByDecent();
  assert.strictEqual(OS.unposted(m, [decentPay(1000, 1, '2026-12-03T12:00:00+05:30'), pay(700, 2, '2026-12-01')], T), null);
});

test('the time of an Excel: the file\'s own time, never in the future', () => {
  const now = new Date('2026-12-04T06:00:00.000Z');
  assert.strictEqual(OS.reportTime(Date.parse('2026-12-04T05:00:00.000Z'), now), '2026-12-04T05:00:00.000Z');
  assert.strictEqual(OS.reportTime(Date.parse('2027-01-01T05:00:00.000Z'), now), now.toISOString());
  assert.strictEqual(OS.reportTime(undefined, now), now.toISOString());
  assert.strictEqual(OS.reportTime(0, now), now.toISOString());
});
