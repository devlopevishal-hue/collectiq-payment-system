// Payments read from the Decent software when "Sync from Decent" is pressed:
// decides what each receipt does in CollectIQ, and puts the confirmed ones on
// the parties. Nothing is added unless it is certain; anything doubtful waits
// for a person to tick it.
//
//   ready    new receipt: settles the bills Decent settled
//   record   the last outstanding Excel already has it: saved as a payment, the
//            balance is not cut again (m.erpAsOf = when that Excel was made)
//   check    not certain, with the reason           (added only when ticked)
//   dup      probably typed in or uploaded already  (added only when ticked)
//   reversed added before and reversed by an admin  (added only when ticked)
//   notFound the party is not in CollectIQ
//   added / changed   already in CollectIQ; changed = Decent shows it differently now
//   bad      a row that cannot be read
// Pure functions; no DOM, no database.
(function (root) {
  const SOURCE = 'decent';
  const ADVANCE = 'ADVANCE PAYMENT';
  const MINUTE = 60000;
  // The Excel is saved a little after its figures were read, and two PCs' clocks
  // differ: receipts entered this close to it cannot be placed for certain.
  const BEFORE_EXCEL = 20 * MINUTE;
  const AFTER_EXCEL = 5 * MINUTE;
  const DUP_DAYS = 7;
  const DUP_REF_DAYS = 45;
  const BILL_TYPES = ['GatePass', 'SalesInvoice'];
  const MODES = { cheque: 'cheque', rtgs: 'RTGS', neft: 'NEFT', upi: 'UPI', cash: 'cash', online: 'Online' };

  const num = v => Number(v) || 0;
  const round2 = v => Math.round(v * 100) / 100;
  const norm = v => String(v == null ? '' : v).toUpperCase().replace(/\s+/g, ' ').trim();
  const billNo = v => norm(v).replace(/\/[A-Z]+$/, '');
  const paymentId = voucherId => 'dv_' + voucherId;
  const byAge = (a, b) => String(a.firstDate || '').localeCompare(String(b.firstDate || ''));
  const deductionsOf = l => num(l.disc) + num(l.rd) + num(l.claim) + num(l.tds) + num(l.less) - num(l.add);
  const settledBy = l => round2(num(l.paid) + deductionsOf(l));
  // A line's `paid` is + for a bill it settles and - for older money or credit it
  // uses, so the lines of a receipt add up to its amount.
  const isBillLine = l => num(l.paid) >= 0;

  function daysApart(a, b) {
    const t = d => Date.parse(String(d).slice(0, 10) + 'T00:00:00Z');
    return Math.abs(t(a) - t(b)) / 86400000;
  }

  function readable(row) {
    return !!row && !!row.voucherId && /^\d{4}-\d{2}-\d{2}$/.test(String(row.date || '')) &&
      !isNaN(Date.parse(row.enteredAt)) && Number.isFinite(Number(row.amount)) && Number(row.amount) > 0 && !!norm(row.party);
  }

  // The full party name must match; the master decides between parties of one name.
  function findParty(byName, row) {
    const named = byName.get(norm(row.party)) || [];
    if (named.length === 1) return { party: named[0] };
    if (!named.length) return { note: 'Party not found in CollectIQ' };
    const same = named.filter(m => norm(m.master) === norm(row.master));
    return same.length === 1 ? { party: same[0] } : { note: `${named.length} parties have this name; the master does not match one of them` };
  }

  // A payment already saved by hand or by the daily upload that is this receipt.
  function savedTwin(payments, m, row, settle, used) {
    const amounts = [num(row.amount), settle];
    const ref = String(row.ref || '').replace(/\D/g, '');
    return (payments || []).find(p => {
      if (!p || p.source === SOURCE || used.has(p) || String(p.markaId) !== String(m.id) || !p.date) return false;
      if (!amounts.some(a => Math.abs(num(p.amount) - a) <= 1)) return false;
      const apart = daysApart(p.date, row.date);
      const sameRef = ref.length >= 4 && String(p.ref || '').replace(/\D/g, '') === ref;
      return apart <= DUP_DAYS || (sameRef && apart <= DUP_REF_DAYS);
    }) || null;
  }

  // The saved bill a Decent bill line is about: number and date, or else the
  // only bill of that date with that amount.
  function billOf(bills, l) {
    const nos = (l.billNos || []).map(billNo).filter(Boolean);
    const sameDay = bills.filter(b => b && b.policyName !== ADVANCE && b.firstDate === l.date);
    const byNo = sameDay.find(b => (b.billNos || []).some(n => nos.includes(billNo(n))));
    if (byNo) return byNo;
    const byAmount = sameDay.filter(b => !(b.billNos || []).length && Math.abs(num(b.sourceAmount) - num(l.billAmount)) <= 1);
    return byAmount.length === 1 ? byAmount[0] : null;
  }

  // Which bill gets how much: the bills Decent settled first, then the oldest.
  // `open` gives a bill's balance (the plan works on a copy, saving on the bills).
  function allocate(bills, row, settle, open) {
    const taken = new Map();
    const left = b => round2(open(b) - (taken.get(b) || 0));
    let rest = settle;
    (row.lines || []).filter(isBillLine).forEach(l => {
      const b = billOf(bills, l);
      const want = round2(Math.min(settledBy(l), rest));
      if (!b || want <= 0 || left(b) <= 0) return;
      // A rupee of rounding does not leave the bill open or touch another bill.
      const whole = Math.abs(left(b) - want) <= 1;
      const amt = whole ? left(b) : Math.min(want, left(b));
      taken.set(b, round2((taken.get(b) || 0) + amt));
      rest = round2(rest - (whole ? want : amt));
    });
    if (rest > 1) {
      bills.filter(b => b && left(b) > 0).sort(byAge).forEach(b => {
        const amt = Math.min(rest, left(b));
        if (amt <= 0) return;
        taken.set(b, round2((taken.get(b) || 0) + amt));
        rest = round2(rest - amt);
      });
    }
    return { taken, rest: rest > 1 ? rest : 0 };
  }

  // Why a receipt entered after the Excel cannot be added on its own ('' = it can).
  function doubt(m, row, settle, open, money) {
    const bills = (m.bills || []).filter(Boolean);
    const total = round2(bills.reduce((s, b) => s + Math.max(0, open(b)), 0));
    const lines = (row.lines || []).filter(isBillLine);
    if (row.approved === false) return 'Not approved in Decent yet';
    if (lines.some(l => num(l.less) || num(l.add) || (num(l.billAmount) > 0 && settledBy(l) > num(l.billAmount) + 1))) return 'The bill amounts in Decent do not add up';
    if (settle > total + 1) return `More than the open dues in CollectIQ (${money(total)}); the rest would become an advance`;
    if (round2((row.lines || []).reduce((s, l) => s + num(l.paid), 0)) > num(row.amount) + 2) return 'The bill amounts in Decent are more than the receipt';
    const missing = lines.filter(l => BILL_TYPES.includes(l.type) && !billOf(bills, l));
    if (missing.length) return `${missing.length} of ${lines.length} bills are not in CollectIQ (${missing.slice(0, 3).map(l => (l.billNos || [])[0] || '?').join(', ')})`;
    // Older on-account money has already cleared the oldest bills here.
    const usesOlderMoney = (row.lines || []).some(l => num(l.paid) < -1);
    if (!usesOlderMoney) {
      const need = new Map();
      lines.forEach(l => { const b = billOf(bills, l); if (b) need.set(b, round2((need.get(b) || 0) + settledBy(l))); });
      const short = [...need].filter(([b, want]) => Math.max(0, open(b)) < want - 1);
      if (short.length) return `Bill ${(short[0][0].billNos || [])[0] || ''} has only ${money(Math.max(0, open(short[0][0])))} open in CollectIQ`;
    }
    return '';
  }

  // Receipts entered before this are left alone: the start of the day of the first
  // sync (the owner's choice: nothing entered before the sync went live comes in).
  // It stays there, so a receipt left for later is shown again in the next sync.
  function startFrom(payments, today) {
    const days = (payments || []).filter(p => p && p.source === SOURCE).map(p => String(p.addedOn || p.enteredAt || '').slice(0, 10)).filter(d => /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(d));
    return new Date([...days, today].sort()[0] + 'T00:00:00').getTime();
  }

  function plan(rows, { markas = [], payments = [], today = '', money = n => String(n), ticked = new Set() } = {}) {
    const saved = new Map((payments || []).filter(p => p && p.source === SOURCE).map(p => [String(p.id), p]));
    const reversed = new Set();
    (markas || []).forEach(m => ((m && m.history) || []).forEach(h => { if (h && h.reversedPaymentId) reversed.add(String(h.reversedPaymentId)); }));
    const byName = new Map();
    (markas || []).forEach(m => { if (m) byName.set(norm(m.marka), [...(byName.get(norm(m.marka)) || []), m]); });
    const from = startFrom(payments, today);
    const seen = new Set();
    const used = new Set();
    const working = new Map(); // bill -> balance after the receipts planned before it
    const open = b => (working.has(b) ? working.get(b) : num(b.balance));

    const list = (rows || []).slice().sort((a, b) => (Date.parse(a && a.enteredAt) || 0) - (Date.parse(b && b.enteredAt) || 0));
    const items = [];
    list.forEach(row => {
      if (!readable(row)) { items.push({ row: row || {}, party: null, settle: 0, deductions: 0, status: 'bad', note: 'This entry could not be read', include: false, effect: '' }); return; }
      const id = paymentId(row.voucherId);
      const deductions = round2((row.lines || []).filter(isBillLine).reduce((s, l) => s + deductionsOf(l), 0));
      const settle = round2(num(row.amount) + deductions);
      const item = { row, party: null, settle, deductions, status: '', note: '', include: ticked.has(String(row.voucherId)), effect: 'cut' };
      const old = saved.get(id);
      if (!old && Date.parse(row.enteredAt) < from) return;
      items.push(item);
      const set = (status, note = '') => { item.status = status; item.note = note; };

      if (old) {
        const was = old.decent || {};
        item.party = (markas || []).find(m => m && String(m.id) === String(old.markaId)) || null;
        const diff = [];
        if (Math.abs(num(was.amount) - num(row.amount)) > 0.5) diff.push(`amount ${money(num(was.amount))} is now ${money(num(row.amount))}`);
        if (Math.abs(num(was.settle) - settle) > 0.5 && !diff.length) diff.push(`deductions ${money(round2(num(was.settle) - num(was.amount)))} are now ${money(deductions)}`);
        if (norm(was.party) !== norm(row.party)) diff.push(`party ${was.party} is now ${row.party}`);
        return diff.length ? set('changed', `Changed in Decent: ${diff.join('; ')}`) : set('added', 'Already added');
      }
      if (seen.has(id)) return set('added', 'Listed twice');
      seen.add(id);

      const found = findParty(byName, row);
      if (!found.party) return set('notFound', found.note);
      const m = item.party = found.party;
      const entered = Date.parse(row.enteredAt);
      const asOf = Date.parse(m.erpAsOf);
      const bills = (m.bills || []).filter(Boolean);
      const anyOpen = bills.some(b => open(b) >= 1);
      // Whatever the status: money the balance already has is never taken off again.
      const inExcel = entered < asOf - BEFORE_EXCEL;
      if (!anyOpen || inExcel) item.effect = 'record';
      const twin = savedTwin(payments, m, row, settle, used);

      if (twin) { used.add(twin); set('dup', `Already entered: ${money(num(twin.amount))} on ${String(twin.date).slice(0, 10)}${twin.ref && twin.ref !== 'N/A' ? ` (ref ${twin.ref})` : ''}`); }
      else if (reversed.has(id)) set('reversed', 'Was added before and reversed in CollectIQ');
      else if (num(row.sameNames) > 1 && norm(m.master) !== norm(row.master)) set('check', `${row.sameNames} parties have this name in Decent; this one is under ${row.master || 'no master'}`);
      else if (row.justNow) set('check', 'Entered or changed in Decent a moment ago; sync again in a few minutes');
      else if (!anyOpen) set('record', 'No dues are open in CollectIQ; only the payment is recorded');
      else if (isNaN(asOf)) set('check', 'Balance date not known. Sync the outstanding Excel once, then sync from Decent');
      else if (inExcel) set('record', 'Already in the balance from the last Excel; only the payment is recorded');
      else if (entered <= asOf + AFTER_EXCEL) set('check', 'Entered in Decent at about the time the Excel was made, so the balance may already have it');
      else {
        const why = doubt(m, row, settle, open, money);
        set(why ? 'check' : 'ready', why);
      }
      if (item.effect === 'cut' && willSave(item)) {
        allocate(bills, row, settle, open).taken.forEach((amt, b) => working.set(b, round2(open(b) - amt)));
      }
    });
    return items;
  }

  const canTick = i => ['check', 'dup', 'reversed'].includes(i.status);
  const willSave = i => i.status === 'ready' || i.status === 'record' || (canTick(i) && !!i.include);
  const toSave = items => (items || []).filter(willSave);

  // Puts one planned receipt on its party and returns the payment record.
  function apply(item, { today = '', money = n => String(n), nextDateFor = null } = {}) {
    const m = item.party;
    const row = item.row;
    const id = paymentId(row.voucherId);
    const ref = String(row.ref || '').trim() || 'N/A';
    const mode = MODES[String(row.mode || '').toLowerCase()] || String(row.mode || '') || 'Bank';
    if (!Array.isArray(m.bills)) m.bills = [];
    if (!Array.isArray(m.history)) m.history = [];
    const allocations = [];
    const ded = item.deductions > 0 ? ` + ${money(item.deductions)} deductions` : '';
    const tag = `Decent receipt no. ${row.voucherNo || row.voucherId}, ${mode} ref: ${ref}`;
    let status = 'Payment Received';
    let remark;

    if (item.effect === 'record') {
      remark = `Payment ${money(num(row.amount))}${ded} (${tag}). The balance already had it, so it was not cut again.`;
    } else {
      const { taken, rest } = allocate(m.bills.filter(Boolean), row, item.settle, b => num(b.balance));
      taken.forEach((amt, b) => {
        b.balance = round2(num(b.balance) - amt);
        // Decent has this payment, so the ERP's own figure is lower as well.
        if (b.erpBalance != null) b.erpBalance = round2(num(b.erpBalance) - amt);
        allocations.push({ billId: b.id, amount: amt, settled: b.balance <= 0, isAdvance: false });
      });
      if (rest) {
        const advId = 'adv_' + id;
        m.bills.push({ id: advId, firstDate: row.date, balance: -rest, sourceAmount: -rest, billCount: 1, billNos: [`ADV/${row.voucherNo || ref}`], policyDate: row.date, policyName: ADVANCE });
        allocations.push({ billId: advId, amount: rest, settled: true, isAdvance: true });
      }
      const stillDue = round2(m.bills.reduce((s, b) => s + num(b && b.balance), 0));
      if (stillDue > 0 && !allocations.some(a => a.settled)) status = 'Part Payment';
      if (stillDue < 0) status = 'Advance Payment';
      remark = `Payment ${money(num(row.amount))}${ded} on ${allocations.length} bill${allocations.length === 1 ? '' : 's'} (${tag}). ${stillDue > 0 ? `${money(stillDue)} still due.` : stillDue < 0 ? `Advance balance ${money(-stillDue)}.` : 'All dues cleared.'}`;
      m.nextDate = stillDue > 0 && !m.casePpl ? (nextDateFor ? nextDateFor(m) : m.nextDate || '') : '';
      m.lastStatus = stillDue < 0 ? 'Advance Payment' : 'Payment Received';
      m.remark = remark;
      if (String(row.date) > String(m.lastDate || '')) m.lastDate = row.date;
    }

    m.history.push({ type: 'payment', date: row.date, status, remark, amount: num(row.amount), ref, paymentId: id, via: 'Decent sync' });
    const sum = k => round2((row.lines || []).filter(isBillLine).reduce((s, l) => s + num(l[k]), 0));
    return {
      id, date: row.date, ref, mode, amount: num(row.amount),
      marka: m.marka, markaId: m.id, master: m.master || '', receiptImage: '',
      source: SOURCE, voucherNo: String(row.voucherNo || ''), enteredAt: row.enteredAt, addedOn: today, recordOnly: item.effect === 'record',
      deductions: { disc: sum('disc'), rd: sum('rd'), claim: sum('claim'), tds: sum('tds') },
      decent: { amount: num(row.amount), settle: item.settle, party: row.party },
      allocations
    };
  }

  // Added from Decent, entered since `from`, but no longer in Decent.
  function removed(rows, payments, from) {
    const ids = new Set((rows || []).filter(Boolean).map(r => paymentId(r.voucherId)));
    const start = Date.parse(from);
    if (isNaN(start)) return [];
    return (payments || []).filter(p => p && p.source === SOURCE && Date.parse(p.enteredAt) >= start && !ids.has(String(p.id)));
  }

  // The receipt that was confirmed on screen and the same one planned again just
  // before saving: anything different means it must be shown again first.
  function sameDecision(shown, now) {
    return !!shown && !!now && shown.status === now.status && shown.effect === now.effect && shown.settle === now.settle &&
      num(shown.row.amount) === num(now.row.amount) && String(shown.party && shown.party.id) === String(now.party && now.party.id);
  }

  // Checked inside the database save: `seen` is the party this PC worked from,
  // `live` the party in the database now. '' = safe to save.
  function saveProblem(seen, live, alreadySaved) {
    if (alreadySaved) return 'This payment was already added by someone else';
    if (!seen || !live) return 'The party was not found in the live database';
    const bills = m => JSON.stringify((m.bills || []).filter(Boolean).map(b => [String(b.id), round2(num(b.balance))]).sort((a, b) => (a[0] < b[0] ? -1 : 1)));
    if (bills(seen) !== bills(live) || String(seen.erpAsOf || '') !== String(live.erpAsOf || '')) return 'The party\'s bills changed at the same moment';
    return '';
  }

  const api = { plan, sameDecision, saveProblem, toSave, canTick, apply, removed, startFrom, paymentId, SOURCE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DecentPayments = api;
})(typeof window !== 'undefined' ? window : globalThis);
