const test = require('node:test');
const assert = require('node:assert');
const DP = require('../decent-payments.js');
const PaymentReverse = require('../payment-reverse.js');

const TODAY = '2026-12-04';
const AS_OF = '2026-12-04T05:00:00.000Z'; // the Excel was made at 10:30 in the morning (IST)
const BEFORE = '2026-12-03T11:00:00+05:30';
const AFTER = '2026-12-04T12:24:22+05:30';
const money = n => '₹' + n;
// A sync already ran on an earlier day, so receipts entered yesterday still come in.
const SYNCED = [{ id: 'dv_0', source: 'decent', markaId: 'other', addedOn: '2026-12-01', date: '2026-12-01', amount: 1 }];
const clone = x => JSON.parse(JSON.stringify(x));

const bill = (id, no, date, balance, due) => ({ id, firstDate: date, balance, sourceAmount: balance, erpBalance: balance, billNos: [no], policyDate: due });
function party(x = {}) {
  return {
    id: 'p1', marka: 'DEMO TEX', markaCode: 'DMX', master: 'DEMO MASTER', history: [], nextDate: '2026-12-04', lastDate: '2026-12-03', erpAsOf: AS_OF,
    bills: [bill(1, '6001', '2026-08-05', 41000, '2026-12-01'), bill(2, '6002/H', '2026-08-06', 14000, '2026-12-02'), bill(3, '6003', '2026-10-06', 90000, '2026-12-16')],
    ...x
  };
}
const line = (no, date, billAmount, paid, x = {}) => ({ type: 'GatePass', billNos: [no + '/H', no], date, billAmount, paid, disc: 0, rd: 0, claim: 0, tds: 0, less: 0, add: 0, ...x });
function receipt(x = {}) {
  return {
    voucherId: '900000000001', voucherNo: '9001', date: '2026-12-03', enteredAt: AFTER, party: 'DEMO TEX', marka: 'DMX', master: 'DEMO MASTER',
    mode: 'Cheque', ref: '123456', amount: 53000, approved: true,
    lines: [line('6001', '2026-08-05', 41000, 39000, { tds: 2000 }), line('6002', '2026-08-06', 14000, 14000)], ...x
  };
}
const plan = (rows, x = {}) => DP.plan(rows, { markas: [party()], payments: [], today: TODAY, money, ...x });
const apply = (item, x = {}) => DP.apply(item, { today: TODAY, money, uid: () => 'u1', nextDateFor: () => '2026-12-11', ...x });

test('a new receipt settles exactly the bills Decent settled, with its deductions', () => {
  const m = party();
  const [item] = plan([receipt()], { markas: [m] });
  assert.equal(item.status, 'ready');
  assert.equal(item.settle, 55000);
  assert.equal(item.deductions, 2000);
  assert.deepEqual(m, party(), 'planning changes nothing');
  const p = apply(item);
  assert.deepEqual(m.bills.map(b => b.balance), [0, 0, 90000]);
  assert.equal(p.id, 'dv_900000000001');
  assert.equal(p.amount, 53000, 'the money received, without the deductions');
  assert.equal(p.source, 'decent');
  assert.equal(p.mode, 'cheque');
  assert.deepEqual(p.allocations.map(a => [a.billId, a.amount]), [[1, 41000], [2, 14000]]);
  assert.equal(m.nextDate, '2026-12-11');
  assert.equal(m.history.length, 1, 'one history line for one payment');
  assert.deepEqual([m.history[0].type, m.history[0].amount, m.history[0].paymentId], ['payment', 53000, p.id]);
});

test('bills are settled as Decent says, not oldest first', () => {
  const m = party();
  const [item] = plan([receipt({ amount: 90000, lines: [line('6003', '2026-10-06', 90000, 90000)] })], { markas: [m] });
  assert.equal(item.status, 'ready');
  apply(item);
  assert.deepEqual(m.bills.map(b => b.balance), [41000, 14000, 0]);
});

test('entered in Decent before the last Excel: recorded, but the balance is not cut again', () => {
  const m = party();
  const before = clone(m);
  const [item] = plan([receipt({ enteredAt: BEFORE })], { markas: [m], payments: SYNCED });
  assert.equal(item.status, 'record');
  const p = apply(item);
  assert.deepEqual(m.bills, before.bills);
  assert.deepEqual([m.nextDate, m.lastDate], [before.nextDate, before.lastDate]);
  assert.deepEqual(p.allocations, []);
  assert.equal(p.amount, 53000);
  assert.equal(m.history.length, 1);
});

test('entered around the time the Excel was made, or no Excel time known: a person decides', () => {
  assert.equal(plan([receipt({ enteredAt: '2026-12-04T10:20:00+05:30' })])[0].status, 'check');
  assert.equal(plan([receipt({ enteredAt: '2026-12-04T10:33:00+05:30' })])[0].status, 'check');
  const m = party(); delete m.erpAsOf;
  const [item] = plan([receipt()], { markas: [m] });
  assert.equal(item.status, 'check');
  assert.match(item.note, /Excel/);
  assert.deepEqual(DP.toSave([item]), [], 'nothing doubtful is saved on its own');
});

test('the same voucher is never added twice', () => {
  const m = party();
  const p = apply(plan([receipt()], { markas: [m] })[0]);
  const after = clone(m);
  const again = plan([receipt(), receipt()], { markas: [m], payments: [p] });
  assert.deepEqual(again.map(i => i.status), ['added', 'added']);
  assert.deepEqual(DP.toSave(again), []);
  assert.deepEqual(m, after);
  assert.deepEqual(plan([receipt(), receipt()]).map(i => i.status), ['ready', 'added'], 'twice in one answer');
});

test('already typed in by hand or uploaded: not added unless a person says so', () => {
  const hand = { id: 'h1', markaId: 'p1', date: '2026-12-02', amount: 53000, mode: 'cheque', ref: '' };
  const rows = [receipt(), receipt({ voucherId: '2', voucherNo: '9002' })];
  const items = plan(rows, { payments: [hand] });
  assert.equal(items[0].status, 'dup');
  assert.notEqual(items[1].status, 'dup', 'one saved payment explains one receipt');
  assert.equal(plan([receipt()], { payments: [{ ...hand, amount: 55000, source: 'bulk-upload' }] })[0].status, 'dup', 'with deductions, from the daily upload');
  assert.equal(plan([receipt()], { payments: [{ ...hand, date: '2026-11-10', ref: 'chq 123456' }] })[0].status, 'dup', 'same cheque number, older date');
  assert.equal(plan([receipt()], { payments: [{ ...hand, date: '2026-11-10' }] })[0].status, 'ready');
  assert.equal(plan([receipt()], { payments: [{ ...hand, markaId: 'p2' }] })[0].status, 'ready', 'another party');
});

test('party names must match; a marka code alone is not enough', () => {
  assert.equal(plan([receipt({ party: 'DEMO TEXTILE' })])[0].status, 'notFound');
  assert.equal(plan([receipt({ party: ' demo  tex ' })])[0].status, 'ready');
  const two = [party(), party({ id: 'p2', master: 'OTHER MASTER' })];
  assert.equal(plan([receipt({ master: 'OTHER MASTER' })], { markas: two })[0].party.id, 'p2');
  assert.equal(plan([receipt({ master: 'OTHER' })], { markas: two })[0].status, 'notFound');
});

test('a bill that is not in CollectIQ, or more money than the dues: a person decides', () => {
  assert.equal(plan([receipt({ amount: 100, lines: [line('99999', '2026-12-03', 100, 100)] })])[0].status, 'check');
  assert.equal(plan([receipt({ amount: 500000, lines: [] })])[0].status, 'check');
  const short = party(); short.bills[0].balance = 1000;
  assert.equal(plan([receipt()], { markas: [short] })[0].status, 'check', 'the bill has less open than was paid');
  assert.equal(plan([receipt({ approved: false })])[0].status, 'check');
});

test('a doubtful receipt that a person ticks is added; the extra becomes an advance', () => {
  const m = party();
  const [item] = plan([receipt({ amount: 150000, lines: [] })], { markas: [m] });
  item.include = true;
  assert.equal(DP.toSave([item]).length, 1);
  apply(item);
  assert.equal(m.bills.reduce((s, b) => s + b.balance, 0), 145000 - 150000);
  assert.equal(m.bills.at(-1).policyName, 'ADVANCE PAYMENT');
});

test('money kept on account in Decent clears the oldest bills; using it later is not counted again', () => {
  const m = party();
  const onAccount = receipt({ voucherId: '1', amount: 41000, lines: [] });
  const later = receipt({
    voucherId: '2', amount: 14000, enteredAt: '2026-12-04T12:30:00+05:30',
    lines: [line('6001', '2026-08-05', 41000, 41000), line('6002', '2026-08-06', 14000, 14000), { ...line('9003', '2026-12-03', 0, -41000), type: 'BankReceipt' }]
  });
  const items = plan([later, onAccount], { markas: [m] });
  assert.deepEqual(items.map(i => [i.row.voucherId, i.status]), [['1', 'ready'], ['2', 'ready']], 'in the order they were entered');
  items.forEach(i => apply(i));
  assert.deepEqual(m.bills.map(b => b.balance), [0, 0, 90000]);
});

test('a rupee of rounding does not leave a bill open', () => {
  const m = party({ bills: [bill(1, '6001', '2026-08-05', 41001, '2026-12-01')] });
  const [item] = plan([receipt({ amount: 39000, lines: [line('6001', '2026-08-05', 41000, 39000, { tds: 2000 })] })], { markas: [m] });
  assert.equal(item.status, 'ready');
  apply(item);
  assert.equal(m.bills[0].balance, 0);
});

test('two receipts for one bill: the second one does not take money that is not open', () => {
  const one = receipt({ voucherId: '1', amount: 14000, lines: [line('6002', '2026-08-06', 14000, 14000)] });
  const two = { ...one, voucherId: '2', ref: '999999' };
  assert.deepEqual(plan([one, two]).map(i => i.status), ['ready', 'check']);
});

test('nothing open in CollectIQ: recorded, no advance is made', () => {
  const m = party(); m.bills.forEach(b => { b.balance = 0; }); m.nextDate = '';
  const [item] = plan([receipt()], { markas: [m] });
  assert.equal(item.status, 'record');
  apply(item);
  assert.equal(m.bills.length, 3);
  assert.equal(m.nextDate, '');
});

test('changed or removed in Decent after it was added: shown, not altered', () => {
  const m = party();
  const p = apply(plan([receipt()], { markas: [m] })[0]);
  const after = clone(m);
  const [item] = plan([receipt({ amount: 50000 })], { markas: [m], payments: [p] });
  assert.equal(item.status, 'changed');
  assert.match(item.note, /53000.*50000/);
  assert.deepEqual(DP.toSave([item]), []);
  assert.deepEqual(m, after);
  assert.deepEqual(DP.removed([], [p], '2026-12-01T00:00:00+05:30').map(x => x.id), [p.id]);
  assert.deepEqual(DP.removed([receipt()], [p], '2026-12-01T00:00:00+05:30'), []);
  assert.deepEqual(DP.removed([], [p], '2026-12-04T13:00:00+05:30'), [], 'older than what was read');
});

test('reversed in CollectIQ: does not come back on its own', () => {
  const m = party();
  const p = apply(plan([receipt()], { markas: [m] })[0]);
  assert.equal(PaymentReverse.reverse(m, p, { today: TODAY, by: 'A', reason: 'wrong', money }).ok, true);
  assert.deepEqual(m.bills.map(b => b.balance), [41000, 14000, 90000], 'reversal gives back the exact amounts');
  const [item] = plan([receipt()], { markas: [m] });
  assert.equal(item.status, 'reversed');
  assert.deepEqual(DP.toSave([item]), []);
});

test('older receipts are left out: only from the day of the first sync', () => {
  const old = receipt({ voucherId: '9', enteredAt: '2026-11-20T11:00:00+05:30' });
  const yesterday = receipt({ voucherId: '8', enteredAt: '2026-12-03T23:30:00+05:30' });
  const earlyToday = receipt({ voucherId: '7', enteredAt: '2026-12-04T00:05:00+05:30' });
  assert.deepEqual(plan([old, yesterday, earlyToday, receipt()]).map(i => i.row.voucherId), ['7', '900000000001']);
  assert.equal(DP.startFrom([], TODAY), new Date('2026-12-04T00:00:00').getTime());
  const first = { id: 'dv_5', source: 'decent', markaId: 'x', enteredAt: '2026-11-18T11:00:00+05:30', date: '2026-11-17', amount: 1 };
  assert.equal(plan([old, receipt()], { payments: [first] }).length, 2);
});

test('the last follow-up date never goes back', () => {
  const m = party({ lastDate: '2026-12-04' });
  apply(plan([receipt()], { markas: [m] })[0]);
  assert.equal(m.lastDate, '2026-12-04');
});

test('a broken row is never added', () => {
  const bad = [receipt({ voucherId: '' }), receipt({ voucherId: 'a', amount: 'x' }), receipt({ voucherId: 'b', amount: -5 }), receipt({ voucherId: 'c', date: '' }), receipt({ voucherId: 'd', enteredAt: '' }), null];
  assert.deepEqual(DP.toSave(plan(bad)), []);
});

test('the ERP balance kept on each bill comes down too, because Decent has the payment', () => {
  const m = party();
  apply(plan([receipt()], { markas: [m] })[0]);
  assert.deepEqual(m.bills.map(b => b.erpBalance), [0, 0, 90000]);
});

test('at saving time the live database must still be as it was when the payment was planned', () => {
  const seen = party();
  const p = { id: 'dv_1', marka: 'DEMO TEX' };
  assert.equal(DP.saveProblem(seen, clone(seen), false), '');
  assert.match(DP.saveProblem(seen, clone(seen), true), /already/);
  assert.match(DP.saveProblem(seen, null, false), /not found/);
  assert.match(DP.saveProblem(null, clone(seen), false), /not found/);
  const cut = clone(seen); cut.bills[2].balance = 10;
  assert.match(DP.saveProblem(seen, cut, false), /changed/);
  const excel = clone(seen); excel.erpAsOf = '2026-12-04T08:00:00.000Z';
  assert.match(DP.saveProblem(seen, excel, false), /changed/);
  const more = clone(seen); more.bills.push(bill(9, '5', '2026-12-01', 10, '2026-12-30'));
  assert.match(DP.saveProblem(seen, more, false), /changed/);
  const talk = clone(seen); talk.history.push({ type: 'followup' }); talk.nextDate = '2026-12-20';
  assert.equal(DP.saveProblem(seen, talk, false), '', 'a follow-up by somebody else does not matter');
});

test('what was confirmed is what is saved: the same decision for the same receipt', () => {
  const a = plan([receipt()])[0];
  assert.equal(DP.sameDecision(a, plan([receipt()])[0]), true);
  assert.equal(DP.sameDecision(a, undefined), false);
  const older = party({ erpAsOf: '2026-12-04T12:00:00.000Z' });
  assert.equal(DP.sameDecision(a, plan([receipt()], { markas: [older] })[0]), false, 'an Excel came in between');
  assert.equal(DP.sameDecision(a, plan([receipt({ amount: 53001 })])[0]), false);
});

test('bill amounts that add up to more than the receipt: a person decides', () => {
  assert.equal(plan([receipt({ amount: 50000 })])[0].status, 'check');
  assert.equal(plan([receipt({ amount: 52999 })])[0].status, 'ready', 'a rupee of rounding');
});

test('two parties of one name in Decent, one in CollectIQ: the master must match', () => {
  assert.equal(plan([receipt({ sameNames: 2 })])[0].status, 'ready');
  assert.equal(plan([receipt({ sameNames: 2, master: 'OTHER MASTER' })])[0].status, 'check');
  assert.equal(plan([receipt({ sameNames: 2, master: 'OTHER MASTER', enteredAt: BEFORE })], { payments: SYNCED })[0].status, 'check', 'not even recorded');
  assert.equal(plan([receipt({ sameNames: 1, master: 'OTHER MASTER' })])[0].status, 'ready', 'the name is one party in Decent');
});

test('a credit of a rupee used in the receipt does not stop it', () => {
  const r = receipt({ lines: [line('6001', '2026-08-05', 41000, 39000, { tds: 2000 }), line('6002', '2026-08-06', 14000, 14001), { ...line('1', '2026-08-06', 1, -1), type: 'JV (Credit)' }] });
  assert.equal(plan([r])[0].status, 'ready');
});

test('ticking a doubtful receipt that the last Excel already has only records it', () => {
  const hand = { id: 'h1', markaId: 'p1', date: '2026-12-02', amount: 53000, ref: '' };
  for (const [row, x, status] of [
    [receipt({ enteredAt: BEFORE }), { payments: [hand, ...SYNCED] }, 'dup'],
    [receipt({ enteredAt: BEFORE, sameNames: 2, master: 'OTHER' }), { payments: SYNCED }, 'check']
  ]) {
    const m = party();
    const before = clone(m.bills);
    const [item] = plan([row], { markas: [m], ...x, ticked: new Set([row.voucherId]) });
    assert.deepEqual([item.status, item.include, item.effect], [status, true, 'record']);
    apply(item);
    assert.deepEqual(m.bills, before);
  }
});

test('a doubtful receipt left for later is still there in the next sync', () => {
  const m = party();
  const doubtful = receipt({ voucherId: '1', amount: 100, approved: false, lines: [], enteredAt: '2026-12-04T09:00:00+05:30' });
  m.erpAsOf = '2026-12-04T03:00:00.000Z';
  const rows = [doubtful, receipt()];
  const items = plan(rows, { markas: [m] });
  assert.deepEqual(items.map(i => i.status), ['check', 'ready']);
  const p = apply(items[1]);
  for (const today of ['2026-12-04', '2026-12-09']) {
    assert.deepEqual(plan(rows, { markas: [m], payments: [p], today }).map(i => i.status), ['check', 'added']);
  }
});

test('a receipt that is being typed at this moment waits for the next sync', () => {
  const [item] = plan([receipt({ justNow: true })]);
  assert.equal(item.status, 'check');
  assert.match(item.note, /again/);
});
