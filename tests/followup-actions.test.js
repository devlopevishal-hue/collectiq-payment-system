const test = require('node:test');
const assert = require('node:assert/strict');
const FA = require('../followup-actions.js');

const NOW = Date.parse('2026-10-03T10:00:00Z');
const clone = x => JSON.parse(JSON.stringify(x));

function party() {
  return { id: 'a', marka: 'JGG', master: 'BABLU SHERA MASTER', owner: 'Girdharilal', history: [], fmsTasks: [] };
}

function ptp(extra = {}) {
  return {
    date: '2026-10-03', followper: 'Girdharilal', contactPerson: 'Ramesh ji', contactMode: 'Phone call',
    expected: 50000, promiseDate: '2026-10-15', nextDate: '', remark: '15 ko denge', ownerFallback: 'Girdharilal', ...extra
  };
}

test('applyPtpFollowup writes the same entry and party fields as the form', () => {
  const m = party();
  const r = FA.applyPtpFollowup(m, ptp());
  assert.equal(r.error, undefined);
  assert.deepEqual(r.entry, {
    type: 'followup', date: '2026-10-03', followper: 'Girdharilal', status: 'Promise to Pay', contact: 'Ramesh ji',
    mode: 'Phone call', remark: '15 ko denge', expected: 50000, promise: '2026-10-15', next: '2026-10-15',
    claimNumber: '', waComplaintNo: '', escalatedTo: '', visitPurpose: '', visitPersonMet: '', visitNotes: '',
    billIds: [], amount: 0, ref: '', receiptImage: '', allocations: []
  });
  assert.deepEqual(
    { lastDate: m.lastDate, lastStatus: m.lastStatus, remark: m.remark, expected: m.expected, ptp: m.ptp, nextDate: m.nextDate, owner: m.owner },
    { lastDate: '2026-10-03', lastStatus: 'Promise to Pay', remark: '15 ko denge', expected: 50000, ptp: '2026-10-15', nextDate: '2026-10-15', owner: 'Girdharilal' }
  );
  assert.equal(m.history.at(-1), r.entry);
  assert.deepEqual(r.payload, {
    markaId: 'a', followDate: '2026-10-03', followper: 'Girdharilal', contactPerson: 'Ramesh ji', contactMode: 'Phone call',
    actionStatus: 'Promise to Pay', expected: 50000, promiseDate: '2026-10-15', nextDate: '2026-10-15', remark: '15 ko denge',
    claimNumber: '', waComplaintNo: '', escalateTo: '', billIds: [], payRef: '', payMode: 'cheque', payType: 'Part Payment',
    payAmount: 0, allocations: []
  });
});

test('applyPtpFollowup keeps an explicit next date and falls back for the owner', () => {
  const m = party();
  assert.equal(FA.applyPtpFollowup(m, ptp({ nextDate: '2026-10-12' })).entry.next, '2026-10-12');
  const m2 = party();
  FA.applyPtpFollowup(m2, ptp({ followper: '', ownerFallback: 'Surendra' }));
  assert.equal(m2.owner, 'Surendra');
  const m3 = party();
  FA.applyPtpFollowup(m3, ptp({ followper: '', ownerFallback: '' }));
  assert.equal(m3.owner, 'Unassigned');
});

test('applyPtpFollowup fills visit fields for a field visit', () => {
  const plain = FA.applyPtpFollowup(party(), ptp({ contactMode: 'In person (Field Visit)' })).entry;
  assert.deepEqual([plain.visitPurpose, plain.visitPersonMet, plain.visitNotes], ['Payment Collection', 'Ramesh ji', '']);
  const given = FA.applyPtpFollowup(party(), ptp({ contactMode: 'In person (Field Visit)', visit: { purpose: 'Statement Signing', personMet: 'Owner', notes: 'shop' } })).entry;
  assert.deepEqual([given.visitPurpose, given.visitPersonMet, given.visitNotes], ['Statement Signing', 'Owner', 'shop']);
});

test('applyPtpFollowup rejects bad input without touching the party', () => {
  for (const bad of [{ promiseDate: '' }, { promiseDate: '15-10-2026' }, { contactMode: 'Fax' }, { expected: -1 }, { nextDate: '12/10/2026' }]) {
    const m = party();
    const before = clone(m);
    assert.ok(FA.applyPtpFollowup(m, ptp(bad)).error, JSON.stringify(bad));
    assert.deepEqual(m, before);
  }
});

function fms(m, code, extra = {}) {
  return FA.completeFmsTask(m, code, { baseDueDate: '2026-07-16', actualDate: '2026-10-03', completedBy: 'Surendra', remark: 'rokad updated', now: NOW, ...extra });
}

test('completeFmsTask: late milestone gets 0.5 and the form history text', () => {
  const m = party();
  const r = fms(m, 'FMS-1');
  assert.deepEqual(r.task, {
    id: 'fms_a_FMS-1', code: 'FMS-1', taskCode: 'FMS-1', taskName: 'Update Payment in System / Rokad',
    responsibleRole: 'Account Team', responsibleName: 'Account Team', offsetDays: 2, dueDate: '2026-07-16',
    plannedDate: '2026-07-18', actualDate: '2026-10-03', status: 'Done (Delayed)', score: 0.5, remark: 'rokad updated',
    completedBy: 'Surendra', done: true, completedAt: new Date(NOW).toISOString()
  });
  assert.deepEqual(r.entry, {
    type: 'followup', date: '2026-10-03', followper: 'Surendra', status: 'FMS Task Completed',
    remark: '[FMS-1 COMPLETED] Update Payment in System / Rokad. Planned: 2026-07-18, Actual: 2026-10-03 (Delayed: 0.5 pt). Responsible: Account Team (Surendra). Note: rokad updated'
  });
  assert.equal(m.fmsTasks.at(-1), r.task);
  assert.equal(m.history.at(-1), r.entry);
});

test('completeFmsTask: on time, default note, responsible names', () => {
  const r = fms(party(), 'FMS-1', { actualDate: '2026-07-18', remark: '' });
  assert.equal(r.task.status, 'Done (On-Time)');
  assert.equal(r.task.score, 1.0);
  assert.match(r.entry.remark, /\(On-Time: 1\.0 pt\)/);
  assert.match(r.entry.remark, /Note: Milestone achieved\.$/);
  assert.equal(fms(party(), 'FMS-3').task.responsibleName, 'BABLU SHERA MASTER');
  assert.equal(fms(party(), 'FMS-2').task.responsibleName, 'Process Coordinator (PC)');
});

test('completeFmsTask replaces a saved task with the same code', () => {
  const m = party();
  m.fmsTasks.push({ code: 'FMS-2', taskCode: 'FMS-2', done: false }, { code: 'FMS-1', taskCode: 'FMS-1', done: false });
  fms(m, 'FMS-1');
  assert.equal(m.fmsTasks.length, 2);
  assert.equal(m.fmsTasks[1].status, 'Done (Delayed)');
});

test('completeFmsTask errors leave the party unchanged; allowRedo re-marks', () => {
  for (const [code, extra] of [['FMS-9', {}], ['FMS-1', { baseDueDate: '' }], ['FMS-1', { isDone: true }], ['FMS-1', { actualDate: '' }]]) {
    const m = party();
    const before = clone(m);
    assert.ok(fms(m, code, extra).error, code + JSON.stringify(extra));
    assert.deepEqual(m, before);
  }
  assert.equal(fms(party(), 'FMS-1', { isDone: true, allowRedo: true }).error, undefined);
});

test('FMS definitions and contact modes match the app', () => {
  assert.deepEqual(FA.FMS_DEFINITIONS.map(d => [d.code, d.offset, d.role]), [
    ['FMS-1', 2, 'Account Team'], ['FMS-2', 5, 'Process Coordinator (PC)'], ['FMS-3', 14, 'Master'], ['FMS-4', 15, 'Process Coordinator (PC)']
  ]);
  assert.deepEqual(FA.CONTACT_MODES, ['Phone call', 'WhatsApp', 'Email', 'In person (Field Visit)']);
});

// ---- Payment Received (Update Follow-up form) ----

const money = n => '₹' + n;
let seq = 0;
const newId = () => 'id' + (++seq);

function billedParty() {
  return {
    id: 'p', marka: 'RKC', master: 'KALPESH MASTER', owner: 'Sajjan', expected: 0, ptp: '', history: [], fmsTasks: [],
    bills: [
      { id: 2, firstDate: '2026-07-15', balance: 20000 },
      { id: 1, firstDate: '2026-07-01', balance: 30000 },
      { id: 3, firstDate: '2026-06-01', balance: 0 }
    ]
  };
}

function pay(extra = {}) {
  seq = 0;
  return {
    date: '2026-10-03', followper: 'Sajjan', contactPerson: '', contactMode: 'Phone call', remark: '', expected: 0, promiseDate: '',
    nextDate: '', payRef: '123456', payMode: 'cheque', payType: 'Part Payment', payAmount: 40000, ownerFallback: 'Sajjan',
    paymentFollowperFallback: 'Sajjan', defaultNext: '2026-10-05', newId, money, now: Date.parse('2026-10-03T10:00:00Z'), ...extra
  };
}

test('applyPaymentFollowup: part payment clears oldest bills first', () => {
  const m = billedParty();
  const payments = [];
  const r = FA.applyPaymentFollowup(m, payments, pay());
  assert.equal(r.error, undefined);
  assert.deepEqual(m.bills.map(b => [b.id, b.balance]), [[2, 10000], [1, 0], [3, 0]]);
  assert.deepEqual(r.entry.allocations, [{ billId: 1, amount: 30000, settled: true }, { billId: 2, amount: 10000, settled: false }]);
  assert.deepEqual(
    { type: r.entry.type, status: r.entry.status, next: r.entry.next, amount: r.entry.amount, ref: r.entry.ref, remark: r.entry.remark, followper: r.entry.followper },
    { type: 'payment', status: 'Payment Received', next: '2026-10-05', amount: 40000, ref: '123456', remark: 'Payment ₹40000 received (cheque ref: 123456); ₹10000 still due.', followper: 'Sajjan' }
  );
  assert.deepEqual(payments, [r.payment]);
  assert.deepEqual(r.payment, {
    id: 'id1', date: '2026-10-03', ref: '123456', mode: 'cheque', amount: 40000, marka: 'RKC', markaId: 'p', master: 'KALPESH MASTER', receiptImage: '', followper: 'Sajjan',
    allocations: [{ billId: 1, amount: 30000, settled: true, isAdvance: false }, { billId: 2, amount: 10000, settled: false, isAdvance: false }]
  });
  assert.deepEqual({ next: m.nextDate, status: m.lastStatus, owner: m.owner, last: m.lastDate }, { next: '2026-10-05', status: 'Payment Received', owner: 'Sajjan', last: '2026-10-03' });
  assert.equal(m.history.at(-1), r.entry);
  assert.equal(r.payload.actionStatus, 'Payment Received');
  assert.equal(r.payload.payAmount, 40000);
});

test('applyPaymentFollowup: full payment closes the follow-up; extra becomes advance', () => {
  const full = billedParty();
  const r1 = FA.applyPaymentFollowup(full, [], pay({ payAmount: 50000, payType: 'Full Payment' }));
  assert.equal(r1.entry.next, '');
  assert.equal(r1.entry.status, 'Payment Received');
  assert.equal(r1.entry.remark, 'Full payment ₹50000 received (cheque ref: 123456). All dues cleared.');
  const over = billedParty();
  const r2 = FA.applyPaymentFollowup(over, [], pay({ payAmount: 55000, payType: 'Full Payment' }));
  const adv = over.bills.at(-1);
  assert.deepEqual(adv, { id: 'adv_id1', firstDate: '2026-10-03', balance: -5000, sourceAmount: -5000, billCount: 1, billNos: ['ADV/123456'], policyDate: '2026-10-03', policyName: 'ADVANCE PAYMENT' });
  assert.deepEqual(r2.entry.allocations.at(-1), { billId: 'adv_id1', amount: 5000, settled: true, isAdvance: true });
  assert.equal(r2.entry.status, 'Advance Payment');
  assert.equal(r2.entry.next, '');
});

test('applyPaymentFollowup: "Full Payment" that leaves dues open keeps the party scheduled', () => {
  const m = billedParty();
  const r = FA.applyPaymentFollowup(m, [], pay({ payAmount: 40000, payType: 'Full Payment', nextDate: '2026-10-08' }));
  assert.equal(r.entry.next, '2026-10-08');
  assert.equal(m.nextDate, '2026-10-08');
  assert.equal(r.entry.remark, 'Payment ₹40000 received (cheque ref: 123456); ₹10000 still due.');
  const noDate = billedParty();
  const r2 = FA.applyPaymentFollowup(noDate, [], pay({ payAmount: 40000, payType: 'Full Payment' }));
  assert.equal(r2.entry.next, '2026-10-05');
});

// A party with one bill already due and one due on 16-Dec (asked by the owner 2026-12-04).
function dueParty() {
  return {
    id: 'p', marka: 'PVO', master: 'M', owner: 'Manish', history: [], nextDate: '2026-12-04',
    bills: [
      { id: 1, firstDate: '2026-09-10', policyDate: '2026-12-01', balance: 50000 },
      { id: 2, firstDate: '2026-10-05', policyDate: '2026-12-16', balance: 90000 },
      { id: 3, firstDate: '2026-11-05', policyDate: '2027-01-16', balance: 70000 }
    ]
  };
}
const paidOn4Dec = extra => pay({ date: '2026-12-04', today: '2026-12-04', defaultNext: undefined, payAmount: 50000, ...extra });

test('applyPaymentFollowup: nothing due any more plans 5 days before the next bill falls due', () => {
  const m = dueParty();
  const r = FA.applyPaymentFollowup(m, [], paidOn4Dec());
  assert.equal(r.entry.next, '2026-12-11');
  assert.equal(m.nextDate, '2026-12-11');
  assert.equal(r.payload.nextDate, '2026-12-11');
});

test('applyPaymentFollowup: dues still open plan 2 days ahead; a date the staff picked is kept; all paid has no date', () => {
  const open = dueParty();
  FA.applyPaymentFollowup(open, [], paidOn4Dec({ payAmount: 20000 }));
  assert.equal(open.nextDate, '2026-12-06');
  const picked = dueParty();
  FA.applyPaymentFollowup(picked, [], paidOn4Dec({ nextDate: '2026-12-09' }));
  assert.equal(picked.nextDate, '2026-12-09');
  const paid = dueParty();
  FA.applyPaymentFollowup(paid, [], paidOn4Dec({ payAmount: 210000 }));
  assert.equal(paid.nextDate, '');
});

test('nextAfterPayment: the date the form shows is the date that gets saved', () => {
  const bills = dueParty().bills;
  const before = clone(bills);
  const next = (allocations, payAmount, today = '2026-12-04') => FA.nextAfterPayment(bills, { allocations, payAmount, today });
  assert.equal(next([{ billId: '1', amount: 50000 }], 50000), '2026-12-11');
  assert.equal(next([{ billId: 1, amount: 50000 }, { billId: 2, amount: 90000 }], 140000), '2027-01-11');
  assert.equal(next([{ billId: 1, amount: 20000 }], 20000), '2026-12-06', 'part of the due bill is still open');
  assert.equal(next([{ billId: 2, amount: 50000 }], 50000), '2026-12-06', 'paid against a later bill: the due one is still open');
  assert.equal(next([{ billId: 1, amount: 50000 }], 50000, '2026-12-13'), '2026-12-15', 'due in 3 days: 2 days ahead');
  assert.equal(next([{ billId: 1, amount: 50000 }], 210000), '', 'rest is advance: nothing left to collect');
  assert.deepEqual(bills, before, 'only a preview: no balance changes');
});

test('applyPaymentFollowup: given allocations (form) are used and capped at the bill balance', () => {
  const m = billedParty();
  const r = FA.applyPaymentFollowup(m, [], pay({ payAmount: 25000, allocations: [{ billId: 2, amount: 25000 }] }));
  assert.deepEqual(r.entry.allocations[0], { billId: 2, amount: 20000, settled: true });
  assert.equal(r.entry.allocations[1].isAdvance, true);
  assert.equal(r.entry.allocations[1].amount, 5000);
});

test('applyPaymentFollowup: bad input changes nothing', () => {
  for (const bad of [{ payAmount: 0 }, { payMode: 'bitcoin' }, { payType: 'Half' }, { allocations: [] }]) {
    const m = billedParty();
    const before = clone(m);
    const payments = [];
    assert.ok(FA.applyPaymentFollowup(m, payments, pay(bad)).error, JSON.stringify(bad));
    assert.deepEqual(m, before);
    assert.equal(payments.length, 0);
  }
});

// ---- WhatsApp Complaint / Claim Matter ----

function complaint(extra = {}) {
  return {
    date: '2026-10-03', followper: 'Sajjan', contactPerson: 'Seth ji', contactMode: 'WhatsApp', remark: 'Rate difference on 2 bills',
    expected: 0, promiseDate: '', nextDate: '', claimNumber: 'CLM-102', escalateTo: '', billIds: [1], minNext: '2026-10-08',
    newEscId: () => 'e_1', ...extra
  };
}

test('applyComplaintFollowup: escalation, owner moves, next date at least +5', () => {
  const m = billedParty();
  const r = FA.applyComplaintFollowup(m, complaint());
  assert.deepEqual(m.escalations, [{ id: 'e_1', date: '2026-10-03', type: 'Claim Matter', claimNumber: 'CLM-102', waComplaintNo: '', escalatedTo: 'CRM', followper: 'Sajjan', status: 'Open', remark: 'Rate difference on 2 bills', billIds: [1] }]);
  assert.deepEqual(
    { status: r.entry.status, next: r.entry.next, claim: r.entry.claimNumber, esc: r.entry.escalatedTo, billIds: r.entry.billIds, type: r.entry.type },
    { status: 'WhatsApp Complaint / Claim Matter', next: '2026-10-08', claim: 'CLM-102', esc: 'CRM', billIds: [1], type: 'followup' }
  );
  assert.equal(m.owner, 'CRM');
  assert.equal(m.nextDate, '2026-10-08');
  assert.equal(r.payload.escId, 'e_1');
  const later = FA.applyComplaintFollowup(billedParty(), complaint({ nextDate: '2026-10-20', escalateTo: 'Account Team', claimNumber: '' }));
  assert.equal(later.entry.next, '2026-10-20');
  assert.equal(later.entry.claimNumber, 'Rate difference on 2 bills');
  assert.equal(later.escalation.escalatedTo, 'Account Team');
});

test('applyComplaintFollowup: needs a claim number or a remark', () => {
  const m = billedParty();
  const before = clone(m);
  assert.ok(FA.applyComplaintFollowup(m, complaint({ claimNumber: '', remark: '', requireDetail: true })).error);
  assert.equal(FA.applyComplaintFollowup(billedParty(), complaint({ claimNumber: '', remark: '' })).error, undefined);
  assert.deepEqual(m, before);
});

test('autoNextDate plans the follow-up 5 days before the due date', () => {
  assert.equal(FA.autoNextDate('2026-11-20', '2026-10-28', 1), '2026-11-15');
  assert.equal(FA.autoNextDate('2026-11-01', '2026-10-28', 2), '2026-10-30'); // 5 days before is already past
  assert.equal(FA.autoNextDate('2026-10-01', '2026-10-28', 1), '2026-10-29'); // overdue
  assert.equal(FA.autoNextDate('', '2026-10-28', 2), '2026-10-30'); // no due date
});

test('defaultNextDate: the form opens 5 days before the due date, else 2 days ahead', () => {
  assert.equal(FA.defaultNextDate('2026-12-04', '2026-12-16'), '2026-12-11'); // nothing due yet
  assert.equal(FA.defaultNextDate('2026-12-08', '2026-12-12'), '2026-12-10'); // 5 days before is past: 2 days ahead
  assert.equal(FA.defaultNextDate('2026-12-08', '2026-11-20'), '2026-12-10'); // already due: 2 days ahead
  assert.equal(FA.defaultNextDate('2026-12-08', ''), '2026-12-10'); // no due date
  assert.equal(FA.defaultNextDate('2026-12-08'), '2026-12-10');
});

test('shownNextDate: nothing due shows 5 days before the due date until a follow-up is done from that day', () => {
  const p = extra => ({ nextDate: '2026-12-05', dueDate: '2026-12-16', lastDate: '2026-12-04', alreadyDue: 0, outstanding: 2081897, ...extra });
  assert.equal(FA.shownNextDate(p()), '2026-12-11'); // staff's earlier date is not shown
  assert.equal(FA.shownNextDate(p({ nextDate: '2026-12-14' })), '2026-12-11'); // nor a later one
  assert.equal(FA.shownNextDate(p({ nextDate: '' })), '2026-12-11');
  assert.equal(FA.shownNextDate(p({ lastDate: '2026-12-11', nextDate: '2026-12-14' })), '2026-12-14'); // done on the day: staff's date
  assert.equal(FA.shownNextDate(p({ lastDate: '2026-12-12', nextDate: '2026-12-14' })), '2026-12-14');
  assert.equal(FA.shownNextDate(p({ dueDate: '2026-12-10', lastDate: '' })), '2026-12-05'); // the call day has passed: still shown, so it is overdue
});

test('shownNextDate: a running Promise to Pay keeps its saved date; after the promise day or a payment the rule is back', () => {
  const p = extra => ({ nextDate: '2026-12-09', dueDate: '2027-02-01', lastDate: '2026-12-04', alreadyDue: 0, outstanding: 500000,
    lastStatus: 'Promise to Pay', ptp: '2026-12-09', today: '2026-12-08', ...extra });
  assert.equal(FA.shownNextDate(p()), '2026-12-09');
  assert.equal(FA.shownNextDate(p({ today: '2026-12-09' })), '2026-12-09'); // the promise day itself
  assert.equal(FA.shownNextDate(p({ today: '2026-12-10' })), '2027-01-27'); // promise day passed
  assert.equal(FA.shownNextDate(p({ lastStatus: 'Payment Received' })), '2027-01-27'); // paid early
  assert.equal(FA.shownNextDate(p({ nextDate: '' })), '2026-12-09');
});

test('shownNextDate: the saved date stays when a bill is due, nothing is owed, a Case/PPL, or no due date', () => {
  const p = extra => ({ nextDate: '2026-12-07', dueDate: '2026-12-01', lastDate: '2026-12-03', alreadyDue: 130415, outstanding: 1430280, ...extra });
  assert.equal(FA.shownNextDate(p()), '2026-12-07');
  assert.equal(FA.shownNextDate(p({ dueDate: '2026-12-16', alreadyDue: 0, outstanding: 0 })), '2026-12-07');
  assert.equal(FA.shownNextDate(p({ dueDate: '2026-12-16', alreadyDue: 0, casePpl: true, nextDate: '' })), '');
  assert.equal(FA.shownNextDate(p({ dueDate: '', alreadyDue: 0 })), '2026-12-07');
});

test('checkFollowupDates: next date is required and must be in the future; promise cannot be in the past', () => {
  const today = '2026-11-01';
  assert.match(FA.checkFollowupDates({ today, nextDate: '', isPtp: false }), /required/);
  assert.equal(FA.checkFollowupDates({ today, nextDate: '', isPtp: false, nextRequired: false }), '');
  assert.match(FA.checkFollowupDates({ today, nextDate: '2026-10-19', isPtp: false }), /future date/);
  assert.match(FA.checkFollowupDates({ today, nextDate: today, isPtp: false }), /future date/);
  assert.equal(FA.checkFollowupDates({ today, nextDate: '2026-11-02', isPtp: false }), '');
  assert.match(FA.checkFollowupDates({ today, promiseDate: '2026-10-19', nextDate: '2026-11-03', isPtp: true }), /Promise date is in the past/);
  assert.equal(FA.checkFollowupDates({ today, promiseDate: '2026-10-19', nextDate: '2026-11-03', isPtp: false }), '');
  assert.equal(FA.defaultNextDate(today), '2026-11-03');
});

test('applyPtpFollowup: an old promise date carried into the form is refused and the party is unchanged', () => {
  const m = { id: 'j', marka: 'JHC', nextDate: '2026-10-19', ptp: '2026-10-19', history: [] };
  const r = FA.applyPtpFollowup(m, { date: '2026-10-22', followper: 'Girdharilal', contactMode: 'Phone call', promiseDate: '2026-10-19', remark: '22/10 ko payment aayega' });
  assert.match(r.error, /Promise date is in the past/);
  assert.equal(m.history.length, 0);
  assert.equal(m.nextDate, '2026-10-19');
});

test('applyCaseFollowup: Case / PPL stops follow-ups and keeps the followper', () => {
  const m = billedParty();
  m.nextDate = '2026-10-05';
  m.owner = 'Sajjan';
  const r = FA.applyCaseFollowup(m, { date: '2026-10-03', followper: 'Anil', contactMode: 'Phone call', remark: 'Legal notice sent', ownerFallback: 'Sajjan' });
  assert.equal(r.error, undefined);
  assert.equal(m.nextDate, '');
  assert.equal(m.lastStatus, 'Case / PPL');
  assert.equal(m.owner, 'Sajjan');
  assert.deepEqual(m.casePpl, { date: '2026-10-03', by: 'Anil', remark: 'Legal notice sent' });
  assert.equal(m.history.at(-1).next, '');
  assert.equal(r.payload.actionStatus, 'Case / PPL');
});

test('Case / PPL party stays off the schedule after a payment or promise, until resumed', () => {
  const m = billedParty();
  FA.applyCaseFollowup(m, { date: '2026-10-03', followper: 'Anil', contactMode: 'Phone call', remark: '' });
  FA.applyPaymentFollowup(m, [], pay({ payAmount: 10000, nextDate: '2026-10-08' }));
  assert.equal(m.nextDate, '');
  FA.applyPtpFollowup(m, { today: '2026-10-03', date: '2026-10-03', promiseDate: '2026-10-10', contactMode: 'Phone call' });
  assert.equal(m.nextDate, '');
  assert.match(FA.resumeCaseFollowup(m, { date: '2026-10-03', by: 'Anil', nextDate: '2026-10-03' }).error, /future/);
  const r = FA.resumeCaseFollowup(m, { date: '2026-10-03', by: 'Anil', nextDate: '2026-10-06' });
  assert.equal(r.error, undefined);
  assert.equal(m.casePpl, undefined);
  assert.equal(m.nextDate, '2026-10-06');
  assert.equal(m.lastStatus, 'Follow-up Resumed');
  assert.ok(FA.resumeCaseFollowup(m, { date: '2026-10-03', nextDate: '2026-10-06' }).error);
});

// ---- Bills cleared by an ERP outstanding sync ----
const rupees = n => '₹' + Number(n).toLocaleString('en-IN');
function erpParty(extra = {}) {
  return {
    id: 'jbm', marka: 'JBM BHOJALRAM FABRICS', master: 'MANISH MASTER', owner: 'Girdharilal',
    lastDate: '2026-11-07', nextDate: '2026-11-20',
    bills: [
      { id: 'old1', firstDate: '2026-09-01', policyDate: '2026-10-01', balance: 0, billNos: ['A/101'] },
      { id: 'new1', firstDate: '2026-11-16', policyDate: '2026-11-16', balance: 73523, billNos: ['A/207'] }
    ],
    history: [{ type: 'followup', date: '2026-11-07', followper: 'Girdharilal', status: 'Promise to Pay', next: '2026-11-20' }],
    fmsTasks: [], ...extra
  };
}

test('noteErpClear: logs the cleared bills and re-plans a stale next date from the bills still open', () => {
  const m = erpParty();
  const out = FA.noteErpClear(m, { date: '2026-11-30', today: '2026-11-30', bills: [{ amount: 50000, billNos: ['A/101'] }], money: rupees });
  const line = m.history[m.history.length - 1];
  assert.equal(line.type, 'erp-clear');
  assert.equal(line.status, 'Bills Cleared in ERP');
  assert.equal(line.followper, 'ERP Sync');
  assert.equal(line.clearedAmount, 50000);
  assert.deepEqual(line.billNos, ['A/101']);
  assert.equal(line.amount, undefined, 'not a payment amount: must not hide or double a real payment');
  assert.equal(line.next, undefined, 'the app-made date is not a person plan');
  assert.match(line.remark, /₹50,000/);
  assert.equal(m.nextDate, '2026-12-01', 'new bill already due: tomorrow');
  assert.equal(m.lastDate, '2026-11-07', 'a sync is not a contact with the party');
  assert.equal(out.next, '2026-12-01');
});

test('noteErpClear: keeps a later date someone set, and moves an earlier one out to the new bill', () => {
  const later = erpParty({ nextDate: '2026-12-20' });
  later.bills[1].policyDate = '2026-12-10';
  FA.noteErpClear(later, { date: '2026-11-30', today: '2026-11-30', bills: [{ amount: 1 }], money: rupees });
  assert.equal(later.nextDate, '2026-12-20');

  const earlier = erpParty({ nextDate: '2026-12-02' });
  earlier.bills[1].policyDate = '2027-01-15';
  FA.noteErpClear(earlier, { date: '2026-11-30', today: '2026-11-30', bills: [{ amount: 1 }], money: rupees });
  assert.equal(earlier.nextDate, '2027-01-10', '5 days before the new bill is due');
});

test('noteErpClear: all dues cleared closes the follow-up; nothing cleared changes nothing; Case / PPL stays off the schedule', () => {
  const paid = erpParty();
  paid.bills[1].balance = 0;
  FA.noteErpClear(paid, { date: '2026-11-30', today: '2026-11-30', bills: [{ amount: 73523 }], money: rupees });
  assert.equal(paid.nextDate, '');
  assert.match(paid.history[paid.history.length - 1].remark, /closed/i);

  const same = erpParty();
  const before = clone(same);
  assert.equal(FA.noteErpClear(same, { date: '2026-11-30', today: '2026-11-30', bills: [], money: rupees }), null);
  assert.deepEqual(same, before);

  const ppl = erpParty({ casePpl: { date: '2026-11-01' }, nextDate: '' });
  FA.noteErpClear(ppl, { date: '2026-11-30', today: '2026-11-30', bills: [{ amount: 5 }], money: rupees });
  assert.equal(ppl.nextDate, '');
});

test('fmsDoneInCycle: a step done before the open bills existed belongs to the old dues', () => {
  const bills = [
    { firstDate: '2026-09-01', policyDate: '2026-10-01', balance: 0 },
    { firstDate: '2026-11-16', policyDate: '2026-11-16', balance: 73523 }
  ];
  const cycle = FA.fmsCycle(bills);
  assert.deepEqual(cycle, { base: '2026-11-16', start: '2026-11-16' });
  assert.equal(FA.fmsDoneInCycle({ dueDate: '2026-10-01', actualDate: '2026-10-05' }, cycle), false, 'old dues');
  assert.equal(FA.fmsDoneInCycle({ actualDate: '2026-10-05' }, cycle), false, 'old record without a due date');
  assert.equal(FA.fmsDoneInCycle({ dueDate: '2026-11-16', actualDate: '2026-11-10' }, cycle), true, 'done for this due date');
  assert.equal(FA.fmsDoneInCycle({ actualDate: '2026-11-20' }, cycle), true, 'done after the bill existed');
  // Oldest bill paid, next one was already open when the step was done: still counts.
  const shifted = FA.fmsCycle([
    { firstDate: '2026-08-01', policyDate: '2026-09-01', balance: 0 },
    { firstDate: '2026-08-20', policyDate: '2026-09-20', balance: 500 }
  ]);
  assert.equal(FA.fmsDoneInCycle({ dueDate: '2026-09-01', actualDate: '2026-09-05' }, shifted), true);
  assert.deepEqual(FA.fmsCycle([{ firstDate: '2026-08-01', balance: 0 }]), { base: '', start: '' });
});
