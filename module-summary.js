// CollectIQ page dashboards: the numbers shown when a page's "Dashboard"
// toggle is opened. Pure functions, no DOM; the app passes rows it has
// already worked out (tab, amounts, history) so the rules stay in one place.
(function (root) {
  const num = v => Number(v) || 0;
  const day = v => String(v == null ? '' : v).slice(0, 10);

  function addDays(isoDay, n) {
    const d = new Date(isoDay + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }

  // A follow-up or payment line; FMS and help-ticket lines are other work.
  function isContact(h) {
    if (!h || (h.type !== 'followup' && h.type !== 'payment')) return false;
    return !/fms|help ticket/i.test(String(h.status || ''));
  }

  function paidOn(history, today) {
    const out = { count: 0, amount: 0 };
    (Array.isArray(history) ? history : []).forEach(h => {
      if (h && h.type === 'payment' && day(h.date) === today) { out.count++; out.amount += num(h.amount); }
    });
    return out;
  }

  const contactedOn = (history, today) =>
    (Array.isArray(history) ? history : []).some(h => isContact(h) && day(h.date) === today);

  // The lists behind the schedule dashboard cards (same rules as scheduleSummary),
  // for the pop-up that opens when a card is clicked.
  // rows: as scheduleSummary, plus any fields the app wants back (e.g. id).
  function scheduleDetails(rows, today) {
    const week = addDays(today, 7);
    const out = { dueToday: [], overdue: [], next7: [], done: [], promises: [], payments: [] };
    (rows || []).filter(Boolean).forEach(r => {
      if (r.tab === 'due') out.dueToday.push(r);
      else if (r.tab === 'overdue') out.overdue.push(r);
      else if (r.nextDate && day(r.nextDate) > today && day(r.nextDate) <= week) out.next7.push(r);
      (Array.isArray(r.history) ? r.history : []).forEach(h => {
        if (!h || day(h.date) !== today || !isContact(h)) return;
        const item = { id: r.id, row: r, entry: h };
        out.done.push(item);
        if (h.type === 'payment') out.payments.push(item);
        else if (h.status === 'Promise to Pay') out.promises.push(item);
      });
    });
    return out;
  }

  // Follow-up schedule.
  // rows: [{ tab: 'due'|'overdue'|'upcoming', nextDate, alreadyDue, outstanding, history }]
  function scheduleSummary(rows, today) {
    const list = (rows || []).filter(Boolean);
    const week = addDays(today, 7);
    const out = {
      parties: list.length,
      dueToday: { count: 0, amount: 0 },
      overdue: { count: 0, amount: 0 },
      next7: { count: 0, amount: 0 },
      alreadyDue: 0,
      outstanding: 0,
      doneToday: { entries: 0, parties: 0, ptp: { count: 0, amount: 0 }, paid: { count: 0, amount: 0 } }
    };
    list.forEach(r => {
      const due = num(r.alreadyDue);
      out.alreadyDue += due;
      out.outstanding += num(r.outstanding);
      if (r.tab === 'due') { out.dueToday.count++; out.dueToday.amount += due; }
      else if (r.tab === 'overdue') { out.overdue.count++; out.overdue.amount += due; }
      else if (r.nextDate && day(r.nextDate) > today && day(r.nextDate) <= week) {
        out.next7.count++;
        out.next7.amount += num(r.outstanding);
      }
      let touched = false;
      (Array.isArray(r.history) ? r.history : []).forEach(h => {
        if (!h || day(h.date) !== today) return;
        if (!isContact(h)) return;
        touched = true;
        out.doneToday.entries++;
        if (h.type === 'payment') { out.doneToday.paid.count++; out.doneToday.paid.amount += num(h.amount); }
        else if (h.status === 'Promise to Pay') { out.doneToday.ptp.count++; out.doneToday.ptp.amount += num(h.expected); }
      });
      if (touched) out.doneToday.parties++;
    });
    return out;
  }

  // GP lock. rows: [{ locked, lockDate, outstanding, hod, history }] for every
  // party on screen (locked or not), so "locking in 7 days" can be counted.
  function gplockSummary(rows, today) {
    const week = addDays(today, 7);
    const out = { locked: { count: 0, amount: 0 }, soon: { count: 0, amount: 0 }, hodPending: 0, talkedToday: 0, paidToday: { count: 0, amount: 0 } };
    (rows || []).filter(Boolean).forEach(r => {
      const amt = num(r.outstanding);
      if (r.locked) {
        out.locked.count++; out.locked.amount += amt;
        if (!r.hod) out.hodPending++;
        if (contactedOn(r.history, today)) out.talkedToday++;
        const p = paidOn(r.history, today);
        out.paidToday.count += p.count; out.paidToday.amount += p.amount;
      } else if (amt > 0 && r.lockDate && day(r.lockDate) >= today && day(r.lockDate) <= week) {
        out.soon.count++; out.soon.amount += amt;
      }
    });
    return out;
  }

  // Case / PPL. rows: [{ outstanding, movedDate, history }]
  function casePplSummary(rows, today) {
    const month = today.slice(0, 7);
    const out = { parties: { count: 0, amount: 0 }, movedToday: 0, movedThisMonth: 0, paidToday: { count: 0, amount: 0 } };
    (rows || []).filter(Boolean).forEach(r => {
      out.parties.count++; out.parties.amount += num(r.outstanding);
      const moved = day(r.movedDate);
      if (moved === today) out.movedToday++;
      if (moved.slice(0, 7) === month) out.movedThisMonth++;
      const p = paidOn(r.history, today);
      out.paidToday.count += p.count; out.paidToday.amount += p.amount;
    });
    return out;
  }

  // FMS tasks. tasks: [{ isDone, plannedDate, actualDate, score }]
  function fmsSummary(tasks, today) {
    const week = addDays(today, 7);
    const out = { today: 0, late: 0, next7: 0, doneToday: 0, onTime: { done: 0, onTime: 0, pct: 0 } };
    (tasks || []).filter(Boolean).forEach(t => {
      const planned = day(t.plannedDate);
      if (t.isDone) {
        out.onTime.done++;
        if (num(t.score) >= 1) out.onTime.onTime++;
        if (day(t.actualDate) === today) out.doneToday++;
      } else if (planned === today) out.today++;
      else if (planned && planned < today) out.late++;
      else if (planned && planned <= week) out.next7++;
    });
    out.onTime.pct = out.onTime.done ? Math.round(out.onTime.onTime * 100 / out.onTime.done) : 0;
    return out;
  }

  // Help tickets. tickets: [{ status, priority, date, resolvedAt, nextDate }]
  function ticketSummary(tickets, today) {
    const out = { open: 0, urgent: 0, newToday: 0, resolvedToday: 0, followDue: 0 };
    (tickets || []).filter(Boolean).forEach(t => {
      const st = String(t.status || 'Open').toLowerCase();
      const open = st === 'open' || st === 'in progress';
      if (day(t.date) === today) out.newToday++;
      if (open) {
        out.open++;
        if (t.priority === 'Critical' || t.priority === 'High') out.urgent++;
        if (t.nextDate && day(t.nextDate) <= today) out.followDue++;
      } else if (st === 'resolved' && day(t.resolvedAt) === today) out.resolvedToday++;
    });
    return out;
  }

  // CRM complaints / claims. items: [{ status, date, resolvedDate }]
  function crmSummary(items, today) {
    const weekAgo = addDays(today, -7);
    const out = { open: 0, newToday: 0, resolvedToday: 0, old: 0 };
    (items || []).filter(Boolean).forEach(e => {
      const open = String(e.status || 'Open').toLowerCase() === 'open';
      if (day(e.date) === today) out.newToday++;
      if (open) {
        out.open++;
        if (day(e.date) && day(e.date) <= weekAgo) out.old++;
      } else if (day(e.resolvedDate) === today) out.resolvedToday++;
    });
    return out;
  }

  // Marka & followper. rows: [{ owner, crr, outstanding, alreadyDue, locked }]
  function markaSummary(rows) {
    const none = v => !String(v || '').trim() || String(v).trim().toLowerCase() === 'unassigned';
    const out = { parties: { count: 0, amount: 0 }, unassigned: 0, noCrr: 0, alreadyDue: 0, locked: 0 };
    (rows || []).filter(Boolean).forEach(r => {
      out.parties.count++; out.parties.amount += num(r.outstanding);
      if (none(r.owner)) out.unassigned++;
      if (none(r.crr)) out.noCrr++;
      out.alreadyDue += num(r.alreadyDue);
      if (r.locked) out.locked++;
    });
    return out;
  }

  // Field Visits: today's activity rows (ActivityLog.collectActivity) counted by
  // how the party was contacted, whatever the outcome (a visit where money was
  // collected is still a visit). Same mode words as the visit log.
  function contactCounts(rows) {
    const out = { visits: 0, calls: 0, whatsapp: 0, total: 0, ptp: { count: 0, amount: 0, withAmount: 0 }, paid: { count: 0, amount: 0 } };
    (rows || []).filter(Boolean).forEach(r => {
      out.total++;
      const mode = String(r.mode || '').toLowerCase();
      if (mode.includes('person') || mode.includes('visit')) out.visits++;
      else if (mode.includes('whatsapp')) out.whatsapp++;
      else if (mode.includes('phone') || mode.includes('call')) out.calls++;
      if (r.ptp) {
        out.ptp.count++;
        out.ptp.amount += num(r.expected);
        if (num(r.expected) > 0) out.ptp.withAmount++;
      }
      if (r.kind === 'payment') { out.paid.count++; out.paid.amount += num(r.amount); }
    });
    return out;
  }

  const api = { contactCounts, scheduleSummary, scheduleDetails, gplockSummary, casePplSummary, fmsSummary, ticketSummary, crmSummary, markaSummary };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ModuleSummary = api;
})(typeof window !== 'undefined' ? window : globalThis);
