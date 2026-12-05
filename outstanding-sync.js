// CollectIQ outstanding sync: puts the ERP's bill balances on a party without
// undoing a payment that is recorded in CollectIQ but not entered in the ERP yet.
//   party dues = what the ERP reports - payments the ERP has not shown so far
// Worked out for the whole party, because the ERP may adjust a payment against
// a different bill. Each bill keeps `erpBalance`, the balance the ERP last
// reported. Used by the Excel sync; the direct ERP sync will use the same rule.
// Pure functions; no DOM, no database.
(function (root) {
  const ADVANCE = 'ADVANCE PAYMENT';
  const HOLD_DAYS = 7;   // a payment not in the ERP is trusted this long; then the ERP figure is used
  const LATE_DAYS = 60;  // older payments are not looked at any more
  const FULL_REPORT = 0.6; // a file with fewer of the parties that owe is a part report
  // These payments came from the ERP itself, so the ERP always has them.
  const FROM_ERP = ['bulk-upload', 'decent'];
  // The Excel is saved a little after its figures were read.
  const READ_BEFORE = 20 * 60000;

  const num = v => Number(v) || 0;
  const round2 = v => Math.round(v * 100) / 100;
  const isAdvance = b => b.policyName === ADVANCE || /^adv_/.test(String(b.id));
  const hasErp = b => b.erpBalance !== undefined && b.erpBalance !== null;
  // Bills saved before erpBalance existed: the sync wrote the reported balance as sourceAmount.
  const erpOf = b => (hasErp(b) ? num(b.erpBalance) : b.sourceAmount == null ? num(b.balance) : num(b.sourceAmount));
  const gapOf = b => (num(b.balance) >= 0 ? Math.max(0, erpOf(b) - num(b.balance)) : 0);
  const byAge = (a, b) => String(a.firstDate || '').localeCompare(String(b.firstDate || ''));

  function ageInDays(date, today) {
    const t = d => Date.parse(String(d || '').slice(0, 10) + 'T00:00:00Z');
    return Math.round((t(today) - t(date)) / 86400000);
  }

  // Money typed into CollectIQ against bills: within the hold time / older.
  function ownPayments(payments, today) {
    const out = { recent: 0, older: 0, date: '' };
    (payments || []).forEach(p => {
      if (!p || FROM_ERP.includes(p.source)) return;
      const age = ageInDays(p.date, today);
      if (!(age <= LATE_DAYS)) return; // also skips a missing date
      const amt = (Array.isArray(p.allocations) ? p.allocations : []).reduce((s, a) => s + (a && !a.isAdvance ? num(a.amount) : 0), 0);
      if (age > HOLD_DAYS) { out.older += amt; return; }
      out.recent += amt;
      const d = String(p.date).slice(0, 10);
      if (amt > 0 && (!out.date || d < out.date)) out.date = d;
    });
    return out;
  }

  // "Sync from Decent" payments entered after this report's figures were read:
  // the report cannot have them yet. By bill, and in total.
  function notInReport(payments, asOf) {
    const byBill = new Map();
    let total = 0;
    const read = Date.parse(asOf) - READ_BEFORE;
    if (!isNaN(read)) (payments || []).forEach(p => {
      if (!p || p.source !== 'decent' || !(Date.parse(p.enteredAt) > read)) return;
      (p.allocations || []).forEach(a => {
        if (!a || a.isAdvance) return;
        total += num(a.amount);
        byBill.set(String(a.billId), (byBill.get(String(a.billId)) || 0) + num(a.amount));
      });
    });
    return { byBill, total };
  }

  // Which saved bill each reported bill is: number and date, then number, then
  // date and amount. A saved bill is used once.
  function matchBills(bills, reported) {
    const used = new Set();
    const match = new Map();
    const sameNo = (b, r) => (r.billNos || []).some(no => (b.billNos || []).includes(no));
    const sameAmount = (b, r) => b.firstDate === r.firstDate && Math.abs((num(b.sourceAmount) || num(b.balance)) - num(r.balance)) < 0.01;
    [
      (b, r) => sameNo(b, r) && b.firstDate === r.firstDate,
      sameNo,
      sameAmount
    ].forEach(rule => reported.forEach(r => {
      if (match.has(r)) return;
      const b = bills.find(x => x && !used.has(x) && !isAdvance(x) && rule(x, r));
      if (b) { used.add(b); match.set(r, b); }
    }));
    return match;
  }

  // Puts one party's reported bills on the party. mode 'sync' = the report is
  // complete, so a bill it leaves out is cleared; 'append' = other bills stay.
  // payments: this party's own payment records. asOf: when the report was made.
  function applyReport(m, reported, { mode = 'sync', payments = [], today = '', asOf = '', makeId } = {}) {
    if (!Array.isArray(m.bills)) m.bills = [];
    const before = m.bills.slice();
    const match = matchBills(before, reported);
    const matched = new Set(match.values());
    const result = { updated: 0, added: 0, cleared: [], held: 0, late: 0 };

    // Saved bill -> balance the ERP reports for it now.
    const now = new Map();
    match.forEach((b, r) => now.set(b, num(r.balance)));
    if (mode === 'sync') before.forEach(b => {
      if (!b || matched.has(b) || isAdvance(b)) return;
      if (num(b.balance) >= 0 || (hasErp(b) && num(b.erpBalance) < 0)) now.set(b, 0);
    });

    let gap = 0;   // taken off in CollectIQ, not in the ERP at the last sync
    let drop = 0;  // how much the ERP figure came down since then
    const gaps = new Map();
    const newer = notInReport(payments, asOf);
    now.forEach((erp, b) => {
      const g = gapOf(b);
      gaps.set(b, g + (newer.byBill.get(String(b.id)) || 0));
      gap += g;
      drop += erpOf(b) - erp;
    });
    // A payment the ERP keeps on account shows as a new credit row.
    reported.forEach(r => { if (!match.has(r) && num(r.balance) < 0) drop -= num(r.balance); });

    const own = ownPayments(payments, today);
    const open = Math.max(0, gap - Math.max(-newer.total, drop));
    let hold = round2(Math.min(open, own.recent + newer.total));
    if (hold < 1) hold = 0;
    let late = round2(Math.min(open - hold, own.older));
    if (late < 1) late = 0;

    // The ERP's figures, bill by bill.
    now.forEach((erp, b) => {
      if (mode === 'sync' && !matched.has(b) && num(b.balance) > 0) {
        result.cleared.push({ amount: num(b.balance), billNos: b.billNos || [] });
      }
      b.balance = erp;
      b.erpBalance = erp;
    });
    match.forEach((b, r) => {
      b.sourceAmount = r.sourceAmount || b.sourceAmount;
      if (r.policyDate) b.policyDate = r.policyDate;
      if (r.policyName) b.policyName = r.policyName;
      if ((r.billNos || []).length) {
        b.billNos = b.billNos || [];
        r.billNos.forEach(no => { if (!b.billNos.includes(no)) b.billNos.push(no); });
      }
      result.updated++;
    });
    reported.forEach(r => {
      if (match.has(r)) return;
      m.bills.push(newBill(r, makeId()));
      result.added++;
    });

    // Then the payments the ERP does not have yet: first off the bills they were
    // recorded on, then off the oldest bills.
    if (hold) {
      let left = hold;
      const take = (b, most) => {
        const amt = Math.min(left, Math.max(0, num(b.balance)), most);
        if (amt <= 0) return;
        b.balance = round2(num(b.balance) - amt);
        left = round2(left - amt);
      };
      const bills = [...now.keys()].filter(b => num(b.balance) > 0).sort(byAge);
      bills.forEach(b => take(b, gaps.get(b)));
      bills.forEach(b => take(b, Infinity));
      result.held = round2(hold - left);
    }

    // Payments still not in the ERP after the hold time: due again, and marked
    // until the ERP figure comes down by that much.
    const was = m.erpLate ? num(m.erpLate.amount) : 0;
    const stillLate = round2(Math.max(0, was - Math.max(0, drop - gap)) + late);
    if (stillLate >= 1) {
      if (!m.erpLate || was !== stillLate) m.erpLate = { amount: stillLate, since: (m.erpLate && m.erpLate.since) || today };
    } else delete m.erpLate;
    result.late = late;
    return result;
  }

  function newBill(r, id) {
    return {
      id,
      firstDate: r.firstDate,
      balance: r.balance,
      sourceAmount: r.sourceAmount,
      erpBalance: r.balance,
      billCount: r.billCount || 1,
      billNos: r.billNos || [],
      policyDate: r.policyDate,
      policyName: r.policyName
    };
  }

  // Paid in CollectIQ but not in the ERP at the last sync: { amount, date } or null.
  function unposted(m, payments, today) {
    const gap = ((m && m.bills) || []).reduce((s, b) => s + (b && hasErp(b) && !isAdvance(b) ? gapOf(b) : 0), 0);
    if (gap < 1) return null;
    const own = ownPayments(payments, today);
    const amount = round2(Math.min(gap, own.recent));
    return amount >= 1 ? { amount, date: own.date } : null;
  }

  // When an Excel was made: the file's own time, or now when it is not known.
  function reportTime(modified, now = new Date()) {
    const t = Number(modified);
    return new Date(t > 0 && t <= now.getTime() ? t : now.getTime()).toISOString();
  }

  const owes = m => (m.bills || []).some(b => b && num(b.balance) > 0);

  // After a full report: marks the parties that owe but were not in it, so the
  // list stays until somebody has checked them. A part report marks nobody.
  function markMissing(list, seenIds, { today = '', file = '' } = {}) {
    const seen = new Set([...(seenIds || [])].map(String));
    const due = (list || []).filter(m => m && m.id && owes(m));
    const missing = due.filter(m => !seen.has(String(m.id)));
    const partial = due.length > 0 && (due.length - missing.length) / due.length < FULL_REPORT;
    (list || []).forEach(m => {
      if (m && m.erpMissing && (seen.has(String(m.id)) || !owes(m))) delete m.erpMissing;
    });
    if (!partial) missing.forEach(m => { if (!m.erpMissing) m.erpMissing = { since: today, file }; });
    return { partial, missing: missing.length };
  }

  const api = { applyReport, newBill, unposted, markMissing, owes, reportTime, HOLD_DAYS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.OutstandingSync = api;
})(typeof window !== 'undefined' ? window : globalThis);
