const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../module-summary.js');

const TODAY = '2026-12-01';

test('scheduleSummary: counts and amounts per follow-up tab', () => {
  const rows = [
    { tab: 'due', nextDate: '2026-12-01', alreadyDue: 1000, outstanding: 1500, history: [] },
    { tab: 'overdue', nextDate: '2026-11-20', alreadyDue: 5000, outstanding: 5000, history: [] },
    { tab: 'overdue', nextDate: '2026-11-28', alreadyDue: 0, outstanding: 700, history: [] },
    { tab: 'upcoming', nextDate: '2026-12-05', alreadyDue: 0, outstanding: 900, history: [] },
    { tab: 'upcoming', nextDate: '2026-12-20', alreadyDue: 0, outstanding: 400, history: [] },
    { tab: 'upcoming', nextDate: '', alreadyDue: 0, outstanding: 0, history: [] }
  ];
  const s = S.scheduleSummary(rows, TODAY);
  assert.equal(s.parties, 6);
  assert.deepEqual(s.dueToday, { count: 1, amount: 1000 });
  assert.deepEqual(s.overdue, { count: 2, amount: 5000 });
  assert.deepEqual(s.next7, { count: 1, amount: 900 }, 'next follow-up in the next 7 days only');
  assert.equal(s.alreadyDue, 6000);
  assert.equal(s.outstanding, 8500);
});

test('scheduleSummary: today\'s work from history (follow-ups, promises, payments)', () => {
  const rows = [
    { tab: 'upcoming', nextDate: '2026-12-09', alreadyDue: 0, outstanding: 100, history: [
      { type: 'followup', date: '2026-12-01', status: 'Promise to Pay', expected: 20000 },
      { type: 'followup', date: '2026-11-30', status: 'Promise to Pay', expected: 99999 },
      { type: 'payment', date: '2026-12-01T10:30', status: 'Payment Received', amount: 15000 },
      { type: 'erp-clear', date: '2026-12-01', clearedAmount: 5000 },
      { type: 'note', date: '2026-12-01', status: 'Follow-up Resumed' },
      null
    ] },
    { tab: 'due', nextDate: '2026-12-01', alreadyDue: 0, outstanding: 0, history: [
      { type: 'followup', date: '2026-12-01', status: 'Call Not Picked' }
    ] }
  ];
  const s = S.scheduleSummary(rows, TODAY);
  assert.equal(s.doneToday.entries, 3, 'follow-ups and payments; ERP sync and notes are not counted');
  assert.equal(s.doneToday.parties, 2);
  assert.deepEqual(s.doneToday.ptp, { count: 1, amount: 20000 });
  assert.deepEqual(s.doneToday.paid, { count: 1, amount: 15000 });
});

test('scheduleSummary: empty or missing list', () => {
  const s = S.scheduleSummary(null, TODAY);
  assert.equal(s.parties, 0);
  assert.deepEqual(s.overdue, { count: 0, amount: 0 });
  assert.equal(s.doneToday.entries, 0);
});

test('scheduleSummary: FMS and help-ticket lines are not counted as follow-ups done', () => {
  const s = S.scheduleSummary([{ tab: 'upcoming', nextDate: '', history: [
    { type: 'followup', date: '2026-12-01', status: 'FMS Task Completed' },
    { type: 'followup', date: '2026-12-01', status: 'Help Ticket Raised' },
    { type: 'followup', date: '2026-12-01', status: 'Call Not Picked' }
  ] }], TODAY);
  assert.equal(s.doneToday.entries, 1);
});

test('gplockSummary: locked, locking in 7 days, HOD pending, talked and paid today', () => {
  const s = S.gplockSummary([
    { locked: true, lockDate: '2026-11-10', outstanding: 5000, hod: false, history: [{ type: 'followup', date: '2026-12-01', status: 'Call Not Picked' }] },
    { locked: true, lockDate: '2026-11-20', outstanding: 3000, hod: true, history: [{ type: 'payment', date: '2026-12-01', amount: 1200 }] },
    { locked: false, lockDate: '2026-12-01', outstanding: 800, history: [] },
    { locked: false, lockDate: '2026-12-08', outstanding: 900, history: [] },
    { locked: false, lockDate: '2026-12-09', outstanding: 700, history: [] },
    { locked: false, lockDate: '2026-12-03', outstanding: 0, history: [] },
    null
  ], TODAY);
  assert.deepEqual(s.locked, { count: 2, amount: 8000 });
  assert.deepEqual(s.soon, { count: 2, amount: 1700 }, 'lock date today .. today+7, with money still due');
  assert.equal(s.hodPending, 1);
  assert.equal(s.talkedToday, 2);
  assert.deepEqual(s.paidToday, { count: 1, amount: 1200 });
});

test('casePplSummary: parties, moved today / this month, paid today', () => {
  const s = S.casePplSummary([
    { outstanding: 1000, movedDate: '2026-12-01', history: [{ type: 'payment', date: '2026-12-01', amount: 300 }] },
    { outstanding: 2000, movedDate: '2026-11-15', history: [] },
    { outstanding: 500, movedDate: '2026-12-01T09:00', history: [] }
  ], TODAY);
  assert.deepEqual(s.parties, { count: 3, amount: 3500 });
  assert.equal(s.movedToday, 2);
  assert.equal(s.movedThisMonth, 2);
  assert.deepEqual(s.paidToday, { count: 1, amount: 300 });
});

test('fmsSummary: today, late, next 7 days, done today, on-time share', () => {
  const s = S.fmsSummary([
    { isDone: false, plannedDate: '2026-12-01' },
    { isDone: false, plannedDate: '2026-11-25' },
    { isDone: false, plannedDate: '2026-11-30' },
    { isDone: false, plannedDate: '2026-12-05' },
    { isDone: false, plannedDate: '2026-12-15' },
    { isDone: true, plannedDate: '2026-11-28', actualDate: '2026-12-01', score: 0.5 },
    { isDone: true, plannedDate: '2026-11-20', actualDate: '2026-11-20', score: 1 },
    { isDone: true, plannedDate: '2026-11-21', actualDate: '2026-11-19', score: 1 }
  ], TODAY);
  assert.equal(s.today, 1);
  assert.equal(s.late, 2);
  assert.equal(s.next7, 1);
  assert.equal(s.doneToday, 1);
  assert.deepEqual(s.onTime, { done: 3, onTime: 2, pct: 67 });
  assert.deepEqual(S.fmsSummary([], TODAY).onTime, { done: 0, onTime: 0, pct: 0 });
});

test('ticketSummary: open, urgent, new today, resolved today, follow-up due', () => {
  const s = S.ticketSummary([
    { status: 'Open', priority: 'High', date: '2026-12-01' },
    { status: 'In Progress', priority: 'Normal', date: '2026-11-20', nextDate: '2026-11-30' },
    { status: 'In Progress', priority: 'Critical', date: '2026-11-25', nextDate: '2026-12-04' },
    { status: 'Resolved', priority: 'High', date: '2026-11-28', resolvedAt: '2026-12-01T11:00:00Z' },
    { priority: 'Normal', date: '2026-11-29' }
  ], TODAY);
  assert.equal(s.open, 4, 'no status counts as Open');
  assert.equal(s.urgent, 2);
  assert.equal(s.newToday, 1);
  assert.equal(s.resolvedToday, 1);
  assert.equal(s.followDue, 1);
});

test('crmSummary: open, new today, resolved today, open for 7+ days', () => {
  const s = S.crmSummary([
    { status: 'Open', date: '2026-12-01' },
    { status: 'Open', date: '2026-11-24' },
    { status: 'Open', date: '2026-11-25' },
    { status: 'Resolved', date: '2026-11-01', resolvedDate: '2026-12-01' },
    { status: 'Resolved', date: '2026-11-01', resolvedDate: '2026-11-02' }
  ], TODAY);
  assert.equal(s.open, 3);
  assert.equal(s.newToday, 1);
  assert.equal(s.resolvedToday, 1);
  assert.equal(s.old, 1, 'open since 2026-11-24 or earlier');
});

test('markaSummary: parties, unassigned, no CRR, already due, GP locked', () => {
  const s = S.markaSummary([
    { owner: 'Rahul', crr: 'Vishal', outstanding: 1000, alreadyDue: 400, locked: true },
    { owner: 'Unassigned', crr: '', outstanding: 500, alreadyDue: 0, locked: false },
    { owner: '', crr: 'Unassigned', outstanding: 0, alreadyDue: 0, locked: false }
  ]);
  assert.deepEqual(s.parties, { count: 3, amount: 1500 });
  assert.equal(s.unassigned, 2);
  assert.equal(s.noCrr, 2);
  assert.equal(s.alreadyDue, 400);
  assert.equal(s.locked, 1);
});

test('contactCounts: visits, calls and WhatsApp by how the party was contacted, whatever the outcome', () => {
  const c = S.contactCounts([
    { mode: 'In Person Visit', kind: 'payment', ptp: false, expected: 0, amount: 40000 },
    { mode: 'In Person Visit', kind: 'visit', ptp: true, expected: 0, amount: 0 },
    { mode: 'Phone Call', kind: 'payment', ptp: false, expected: 0, amount: 5000 },
    { mode: 'Phone Call', kind: 'call', ptp: true, expected: 20000, amount: 0 },
    { mode: 'WhatsApp', kind: 'whatsapp', ptp: false, expected: 0, amount: 0 },
    { mode: '', kind: 'other', ptp: false, expected: 0, amount: 0 },
    null
  ]);
  assert.equal(c.visits, 2, 'a visit where payment was collected is still a visit');
  assert.equal(c.calls, 2);
  assert.equal(c.whatsapp, 1);
  assert.equal(c.total, 6);
  assert.deepEqual(c.ptp, { count: 2, amount: 20000, withAmount: 1 });
  assert.deepEqual(c.paid, { count: 2, amount: 45000 });
});

test('scheduleDetails: the lists behind each schedule dashboard card match its numbers', () => {
  const rows = [
    { id: 'a', tab: 'due', nextDate: '2026-12-01', alreadyDue: 1000, outstanding: 1500, history: [
      { type: 'followup', date: '2026-12-01', status: 'Promise to Pay', expected: 20000 },
      { type: 'followup', date: '2026-11-30', status: 'Promise to Pay', expected: 99999 },
      { type: 'followup', date: '2026-12-01', status: 'FMS: Bill sent' }
    ] },
    { id: 'b', tab: 'overdue', nextDate: '2026-11-20', alreadyDue: 5000, outstanding: 5000, history: [
      { type: 'payment', date: '2026-12-01T10:30', status: 'Payment Received', amount: 15000 },
      { type: 'followup', date: '2026-12-01', status: 'Call Not Picked' }
    ] },
    { id: 'c', tab: 'upcoming', nextDate: '2026-12-05', alreadyDue: 0, outstanding: 900, history: [] },
    { id: 'd', tab: 'upcoming', nextDate: '2026-12-20', alreadyDue: 0, outstanding: 400, history: [] }
  ];
  const d = S.scheduleDetails(rows, TODAY);
  const s = S.scheduleSummary(rows, TODAY);
  assert.deepEqual(d.dueToday.map(r => r.id), ['a']);
  assert.deepEqual(d.overdue.map(r => r.id), ['b']);
  assert.deepEqual(d.next7.map(r => r.id), ['c'], 'only next follow-up within 7 days, like the card');
  assert.equal(d.done.length, s.doneToday.entries);
  assert.equal(d.promises.length, s.doneToday.ptp.count);
  assert.equal(d.payments.length, s.doneToday.paid.count);
  assert.deepEqual(d.promises.map(x => [x.id, x.entry.expected]), [['a', 20000]]);
  assert.deepEqual(d.payments.map(x => [x.id, x.entry.amount]), [['b', 15000]]);
  assert.ok(d.done.every(x => !/fms/i.test(x.entry.status)), 'FMS lines are not follow-up work');
});
