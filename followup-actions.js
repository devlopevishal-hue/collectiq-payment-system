// CollectIQ follow-up and FMS actions.
// Pure functions shared by the Update Follow-up / FMS forms and the AI
// Assistant: they validate, then mutate the passed Marka the same way the
// forms always have. No DOM, no network, no saving - callers persist with
// persistFollowupChange().
(function (root) {
  const CONTACT_MODES = ['Phone call', 'WhatsApp', 'Email', 'In person (Field Visit)'];

  const FMS_DEFINITIONS = [
    {
      code: 'FMS-1',
      offset: 2,
      role: 'Account Team',
      name: 'Update Payment in System / Rokad',
      desc: 'If still payment not received, account person will verify bank/cash & update payment'
    },
    {
      code: 'FMS-2',
      offset: 5,
      role: 'Process Coordinator (PC)',
      name: 'Intimate to Master about Pending Payment',
      desc: 'If still payment not received, Process Coordinator (PC) must intimate master'
    },
    {
      code: 'FMS-3',
      offset: 14,
      role: 'Master',
      name: 'Get Sign of Master on Outstanding Statement',
      desc: 'Get physical or digital sign of master on current outstanding statement'
    },
    {
      code: 'FMS-4',
      offset: 15,
      role: 'Process Coordinator (PC)',
      name: 'Update to Sales HOD about Critical Outstanding',
      desc: 'If still payment not received, Process Coordinator (PC) must update and escalate to Sales HOD'
    }
  ];

  const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

  function text(v) {
    return String(v == null ? '' : v).trim();
  }

  function addDays(isoDate, n) {
    return new Date(Date.parse(isoDate + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  }

  function isFieldVisit(mode) {
    const m = text(mode).toLowerCase();
    return m.includes('person') || m.includes('visit');
  }

  // Next follow-up date rules of the Update Follow-up form: it is required
  // (except when a full payment closes the follow-up) and must be a future
  // date, so no plan is saved in the past. A promise date cannot be in the
  // past either: the form used to open with the party's old promise date, and
  // PTP copies it into the next date.
  // The form opens 5 days before the party's first due date, or 2 days ahead
  // when that is already close or past.
  const DEFAULT_NEXT_DAYS = 2;
  function defaultNextDate(todayIso, dueDate) {
    return autoNextDate(dueDate, todayIso, DEFAULT_NEXT_DAYS);
  }

  function checkFollowupDates({ today, promiseDate, nextDate, isPtp, nextRequired = true }) {
    const now = text(today);
    const next = text(nextDate);
    const promise = text(promiseDate);
    if (isPtp && ISO_DATE.test(promise) && ISO_DATE.test(now) && promise < now) {
      return 'Promise date is in the past. Please enter the new date the party promised.';
    }
    if (!next) return nextRequired ? 'Next follow-up date is required.' : '';
    if (!ISO_DATE.test(next)) return 'Next date must be in YYYY-MM-DD format.';
    if (ISO_DATE.test(now) && next <= now) return 'Next follow-up date must be a future date (tomorrow or later).';
    return '';
  }

  // Status "Promise to Pay" of the Update Follow-up form.
  function applyPtpFollowup(marka, input) {
    const promiseDate = text(input.promiseDate);
    const mode = text(input.contactMode);
    const expected = Number(input.expected || 0);
    if (!promiseDate) return { error: 'Promise date is required for PTP.' };
    if (!ISO_DATE.test(promiseDate)) return { error: 'Promise date must be in YYYY-MM-DD format.' };
    if (input.nextDate && !ISO_DATE.test(text(input.nextDate))) return { error: 'Next date must be in YYYY-MM-DD format.' };
    const today = text(input.today) || text(input.date);
    // Follow up on the promised day; a promise for today is checked the next day.
    const ptpNext = ISO_DATE.test(today) && promiseDate <= today ? addDays(today, 1) : promiseDate;
    const dateError = checkFollowupDates({ today, promiseDate, nextDate: text(input.nextDate) || ptpNext, isPtp: true });
    if (dateError) return { error: dateError };
    if (!CONTACT_MODES.includes(mode)) return { error: `Contact mode must be one of: ${CONTACT_MODES.join(', ')}` };
    if (!Number.isFinite(expected) || expected < 0) return { error: 'Expected amount must be a valid amount.' };

    const followper = text(input.followper);
    const contact = text(input.contactPerson);
    const remark = String(input.remark == null ? '' : input.remark);
    const next = text(input.nextDate) || ptpNext;
    const visit = input.visit || {};
    const field = isFieldVisit(mode);
    const entry = {
      type: 'followup',
      date: input.date,
      followper,
      status: 'Promise to Pay',
      contact,
      mode,
      remark,
      expected,
      promise: promiseDate,
      next,
      claimNumber: '',
      waComplaintNo: '',
      escalatedTo: '',
      visitPurpose: field ? (visit.purpose || 'Payment Collection') : '',
      visitPersonMet: field ? (visit.personMet || contact || '') : '',
      visitNotes: field ? (visit.notes || '') : '',
      billIds: [],
      amount: 0,
      ref: '',
      receiptImage: '',
      allocations: []
    };

    marka.lastDate = entry.date;
    marka.lastStatus = entry.status;
    marka.remark = entry.remark;
    marka.expected = entry.expected;
    marka.ptp = entry.promise;
    marka.nextDate = marka.casePpl ? '' : entry.next;
    marka.owner = followper || text(input.ownerFallback) || 'Unassigned';
    if (!marka.history) marka.history = [];
    marka.history.push(entry);

    const payload = {
      markaId: marka.id,
      followDate: entry.date,
      followper,
      contactPerson: contact,
      contactMode: mode,
      actionStatus: 'Promise to Pay',
      expected,
      promiseDate,
      nextDate: next,
      remark,
      claimNumber: '',
      waComplaintNo: '',
      escalateTo: '',
      billIds: [],
      payRef: '',
      payMode: 'cheque',
      payType: 'Part Payment',
      payAmount: 0,
      allocations: []
    };
    return { entry, payload };
  }

  const PAY_MODES = ['cheque', 'RTGS', 'cash', 'NEFT', 'UPI'];
  const PAY_TYPES = ['Part Payment', 'Full Payment'];
  const COMPLAINT_STATUS = 'WhatsApp Complaint / Claim Matter';

  function visitFields(mode, contact, visit) {
    if (!isFieldVisit(mode)) return { visitPurpose: '', visitPersonMet: '', visitNotes: '' };
    const v = visit || {};
    return { visitPurpose: v.purpose || 'Payment Collection', visitPersonMet: v.personMet || contact || '', visitNotes: v.notes || '' };
  }

  function outstanding(marka) {
    return (marka.bills || []).reduce((sum, b) => sum + (b.balance || 0), 0);
  }

  // Oldest bill first, as the form fills the bill list when an amount is typed.
  function autoAllocations(marka, amount) {
    let rest = amount;
    return (marka.bills || []).filter(b => b.balance > 0)
      .sort((a, b) => String(a.firstDate).localeCompare(String(b.firstDate)))
      .map(b => {
        const amt = Math.min(rest, b.balance);
        rest -= amt;
        return { billId: b.id, amount: amt };
      }).filter(a => a.amount > 0);
  }

  function updateParty(marka, entry, owner) {
    marka.lastDate = entry.date;
    marka.lastStatus = entry.status;
    marka.remark = entry.remark;
    marka.expected = entry.expected;
    marka.ptp = entry.promise;
    // A party in Case / PPL stays off the schedule until its follow-up is resumed.
    marka.nextDate = marka.casePpl ? '' : entry.next;
    marka.owner = owner;
    if (!marka.history) marka.history = [];
    marka.history.push(entry);
  }

  // Status "Payment Received" of the Update Follow-up form.
  function applyPaymentFollowup(marka, payments, input) {
    const payAmount = Number(input.payAmount || 0);
    const payMode = text(input.payMode) || 'cheque';
    const payType = text(input.payType) || 'Part Payment';
    const payRef = text(input.payRef) || 'N/A';
    const mode = text(input.contactMode);
    if (!(payAmount > 0)) return { error: 'Please enter a valid received payment amount.' };
    if (!PAY_MODES.includes(payMode)) return { error: `Payment mode must be one of: ${PAY_MODES.join(', ')}` };
    if (!PAY_TYPES.includes(payType)) return { error: `Payment type must be one of: ${PAY_TYPES.join(', ')}` };
    if (!CONTACT_MODES.includes(mode)) return { error: `Contact mode must be one of: ${CONTACT_MODES.join(', ')}` };

    const bills = marka.bills || [];
    const wanted = Array.isArray(input.allocations) ? input.allocations : autoAllocations(marka, payAmount);
    const allocations = [];
    wanted.forEach(a => {
      const b = bills.find(x => String(x.id) === String(a.billId));
      const amt = b ? Math.min(Number(a.amount) || 0, b.balance) : 0;
      if (b && amt > 0) allocations.push({ billId: b.id, amount: amt, settled: (b.balance - amt) === 0 });
    });
    const totalAllocated = allocations.reduce((s, a) => s + a.amount, 0);
    const hasOpenBills = bills.some(b => b.balance > 0);
    if (hasOpenBills && !allocations.length && payAmount < outstanding(marka)) return { error: 'Please allocate payment against at least one invoice.' };
    if (totalAllocated > payAmount) return { error: 'Allocated amount cannot be more than the amount received.' };

    const advanceAmount = Math.max(0, payAmount - totalAllocated);
    if (advanceAmount > 0) {
      const advBillId = 'adv_' + input.newId();
      if (!marka.bills) marka.bills = [];
      marka.bills.push({
        id: advBillId,
        firstDate: input.date,
        balance: -advanceAmount,
        sourceAmount: -advanceAmount,
        billCount: 1,
        billNos: [payRef !== 'N/A' ? `ADV/${payRef}` : `ADV/${String(input.now).slice(-4)}`],
        policyDate: input.date,
        policyName: 'ADVANCE PAYMENT'
      });
      allocations.push({ billId: advBillId, amount: advanceAmount, settled: true, isAdvance: true });
    }
    allocations.forEach(a => {
      const b = marka.bills.find(x => String(x.id) === String(a.billId));
      if (b && !a.isAdvance) b.balance = Math.max(0, b.balance - a.amount);
    });

    const followper = text(input.followper);
    const receiptImage = input.receiptImage || '';
    const payment = {
      id: input.newId(),
      date: input.date,
      ref: payRef,
      mode: payMode,
      amount: payAmount,
      marka: marka.marka,
      markaId: marka.id,
      master: marka.master || '',
      receiptImage,
      followper: followper || text(input.paymentFollowperFallback),
      allocations: allocations.map(a => ({ billId: a.billId, amount: a.amount, settled: !!a.settled, isAdvance: !!a.isAdvance }))
    };
    payments.push(payment);

    const money = input.money;
    const stillDue = outstanding(marka);
    const remark = String(input.remark == null ? '' : input.remark);
    let status = 'Payment Received';
    let next;
    let finalRemark = remark;
    if (stillDue < 0) {
      status = 'Advance Payment';
      next = '';
      finalRemark = finalRemark || `Payment ${money(payAmount)} received (${payMode} ref: ${payRef}). Advance credit balance: ${money(Math.abs(stillDue))}. Follow-up closed.`;
    } else if (stillDue === 0) {
      // Only a payment that clears every due closes the follow-up. "Full
      // Payment" with dues still open (one bill paid in full, or a smaller
      // amount than the total) keeps the party on the schedule.
      next = '';
      finalRemark = finalRemark || `Full payment ${money(payAmount)} received (${payMode} ref: ${payRef}). All dues cleared.`;
    } else {
      // Planned from the bills still open now, after this payment.
      next = text(input.nextDate) || input.defaultNext || nextAfterPayment(marka.bills, { today: text(input.today) || text(input.date) });
      finalRemark = finalRemark || `Payment ${money(payAmount)} received (${payMode} ref: ${payRef}); ${money(stillDue)} still due.`;
    }

    const contact = text(input.contactPerson);
    const expected = Number(input.expected || 0);
    const promiseDate = text(input.promiseDate);
    const entry = {
      type: 'payment',
      date: input.date,
      followper,
      status,
      contact,
      mode,
      remark: finalRemark,
      expected,
      promise: promiseDate,
      next,
      claimNumber: '',
      waComplaintNo: '',
      escalatedTo: '',
      ...visitFields(mode, contact, input.visit),
      billIds: [],
      amount: payAmount,
      ref: payRef,
      receiptImage,
      allocations
    };
    updateParty(marka, entry, followper || text(input.ownerFallback) || 'Unassigned');

    const payload = {
      markaId: marka.id, followDate: input.date, followper, contactPerson: contact, contactMode: mode,
      actionStatus: 'Payment Received', expected, promiseDate, nextDate: next, remark: finalRemark,
      claimNumber: '', waComplaintNo: '', escalateTo: '', billIds: [], payRef, payMode, payType, payAmount, allocations
    };
    return { entry, payment, payload };
  }

  // Status "WhatsApp Complaint / Claim Matter": opens an escalation and hands
  // the party to the escalation owner (CRM by default).
  function applyComplaintFollowup(marka, input) {
    const statusVal = text(input.status) || COMPLAINT_STATUS;
    const mode = text(input.contactMode);
    const remark = String(input.remark == null ? '' : input.remark);
    const claim = text(input.claimNumber);
    if (!CONTACT_MODES.includes(mode)) return { error: `Contact mode must be one of: ${CONTACT_MODES.join(', ')}` };
    if (input.nextDate && !ISO_DATE.test(text(input.nextDate))) return { error: 'Next date must be in YYYY-MM-DD format.' };
    if (input.requireDetail && !claim && !text(remark)) return { error: 'Tell me the complaint / claim details or number.' };

    const escalateTo = text(input.escalateTo) || 'CRM';
    const minNext = input.minNext;
    let next = text(input.nextDate) || minNext;
    if (next < minNext) next = minNext;
    const followper = text(input.followper);
    const contact = text(input.contactPerson);
    const claimNumber = claim || remark.slice(0, 50);
    const waComplaintNo = statusVal === 'WhatsApp Complaint' ? claim : '';
    const billIds = Array.isArray(input.billIds) ? input.billIds.slice() : [];
    const entry = {
      type: 'followup',
      date: input.date,
      followper,
      status: statusVal,
      contact,
      mode,
      remark,
      expected: Number(input.expected || 0),
      promise: text(input.promiseDate),
      next,
      claimNumber,
      waComplaintNo,
      escalatedTo: escalateTo,
      ...visitFields(mode, contact, input.visit),
      billIds,
      amount: 0,
      ref: '',
      receiptImage: '',
      allocations: []
    };
    updateParty(marka, entry, escalateTo);
    const escalation = {
      id: input.newEscId(),
      date: input.date,
      type: statusVal === 'WhatsApp Complaint' ? 'WhatsApp Complaint' : statusVal.includes('Escalat') ? 'Escalated' : 'Claim Matter',
      claimNumber,
      waComplaintNo,
      escalatedTo: escalateTo,
      followper,
      status: 'Open',
      remark,
      billIds
    };
    if (!marka.escalations) marka.escalations = [];
    marka.escalations.push(escalation);
    const payload = {
      markaId: marka.id, escId: escalation.id, followDate: input.date, followper, contactPerson: contact, contactMode: mode,
      actionStatus: statusVal, expected: entry.expected, promiseDate: entry.promise, nextDate: next, remark,
      claimNumber, waComplaintNo, escalateTo, billIds, payRef: '', payMode: 'cheque', payType: 'Part Payment', payAmount: 0, allocations: []
    };
    return { entry, escalation, payload };
  }

  // FMS milestone "Mark Done" (single and bulk forms).
  function completeFmsTask(marka, code, { baseDueDate, actualDate, completedBy, remark, now, isDone = false, allowRedo = false }) {
    const def = FMS_DEFINITIONS.find(d => d.code === code);
    if (!def) return { error: `Unknown FMS milestone: ${code}` };
    if (!baseDueDate) return { error: 'This party has no due bills, so it has no FMS milestones.' };
    if (!ISO_DATE.test(text(actualDate))) return { error: 'Completion date must be in YYYY-MM-DD format.' };
    if (isDone && !allowRedo) return { error: `${code} is already done.` };

    const plannedDate = addDays(baseDueDate, def.offset);
    const isDelayed = actualDate > plannedDate;
    const by = text(completedBy) || 'Admin';
    const note = text(remark);
    const responsibleName = def.role === 'Master' ? marka.master
      : (def.role.includes('PC') || def.role.includes('Process Coordinator')) ? 'Process Coordinator (PC)' : 'Account Team';
    const task = {
      id: 'fms_' + marka.id + '_' + code,
      code,
      taskCode: code,
      taskName: def.name,
      responsibleRole: def.role,
      responsibleName,
      offsetDays: def.offset,
      dueDate: baseDueDate,
      plannedDate,
      actualDate,
      status: isDelayed ? 'Done (Delayed)' : 'Done (On-Time)',
      score: isDelayed ? 0.5 : 1.0,
      remark: note,
      completedBy: by,
      done: true,
      completedAt: new Date(now).toISOString()
    };
    const entry = {
      type: 'followup',
      date: actualDate,
      followper: by,
      status: 'FMS Task Completed',
      remark: `[${code} COMPLETED] ${def.name}. Planned: ${plannedDate}, Actual: ${actualDate} (${isDelayed ? 'Delayed: 0.5 pt' : 'On-Time: 1.0 pt'}). Responsible: ${def.role} (${by}). Note: ${note || 'Milestone achieved.'}`
    };

    if (!marka.fmsTasks) marka.fmsTasks = [];
    const idx = marka.fmsTasks.findIndex(t => t.taskCode === code || t.code === code);
    if (idx >= 0) marka.fmsTasks[idx] = task;
    else marka.fmsTasks.push(task);
    if (!marka.history) marka.history = [];
    marka.history.push(entry);
    return { task, entry };
  }

  // Status "Case / PPL": the party goes to the Case / PPL list and its
  // follow-ups stop (no next date) until someone resumes them.
  const CASE_STATUS = 'Case / PPL';
  function applyCaseFollowup(marka, input) {
    const mode = text(input.contactMode);
    const remark = String(input.remark == null ? '' : input.remark);
    if (!ISO_DATE.test(text(input.date))) return { error: 'Date must be in YYYY-MM-DD format.' };
    if (mode && !CONTACT_MODES.includes(mode)) return { error: `Contact mode must be one of: ${CONTACT_MODES.join(', ')}` };
    const followper = text(input.followper);
    const contact = text(input.contactPerson);
    const entry = {
      type: 'followup',
      date: input.date,
      followper,
      status: CASE_STATUS,
      contact,
      mode,
      remark: remark || 'Moved to Case / PPL. Follow-ups stopped.',
      expected: 0,
      promise: '',
      next: '',
      claimNumber: '',
      waComplaintNo: '',
      escalatedTo: '',
      ...visitFields(mode, contact, input.visit),
      billIds: [],
      amount: 0,
      ref: '',
      receiptImage: '',
      allocations: []
    };
    marka.casePpl = { date: entry.date, by: followper || text(input.ownerFallback) || 'Admin', remark: text(remark) };
    updateParty(marka, entry, text(input.ownerFallback) || followper || 'Unassigned');
    const payload = {
      markaId: marka.id, followDate: entry.date, followper, contactPerson: contact, contactMode: mode,
      actionStatus: CASE_STATUS, expected: 0, promiseDate: '', nextDate: '', remark: entry.remark,
      claimNumber: '', waComplaintNo: '', escalateTo: '', billIds: [], payRef: '', payMode: 'cheque', payType: 'Part Payment', payAmount: 0, allocations: []
    };
    return { entry, payload };
  }

  // Takes a party out of Case / PPL and puts it back on the follow-up schedule.
  function resumeCaseFollowup(marka, { date, by, nextDate, remark }) {
    if (!marka.casePpl) return { error: 'This party is not in Case / PPL.' };
    const next = text(nextDate);
    if (!ISO_DATE.test(next)) return { error: 'Next follow-up date must be in YYYY-MM-DD format.' };
    if (ISO_DATE.test(text(date)) && next <= text(date)) return { error: 'Next follow-up date must be a future date (tomorrow or later).' };
    delete marka.casePpl;
    const note = text(remark);
    const entry = {
      type: 'note',
      date,
      followper: text(by) || 'Admin',
      status: 'Follow-up Resumed',
      remark: `Taken out of Case / PPL by ${text(by) || 'Admin'}. Next follow-up ${next}.${note ? ' Note: ' + note : ''}`,
      next
    };
    marka.lastDate = date;
    marka.lastStatus = entry.status;
    marka.remark = entry.remark;
    marka.nextDate = next;
    if (!marka.history) marka.history = [];
    marka.history.push(entry);
    return { entry };
  }

  // Next follow-up date for a party: 5 days before its due date, so calls start
  // before the bill falls due. Never earlier than `minDays` from today (an
  // already-close or overdue due date falls back to that).
  const DAYS_BEFORE_DUE = 5;
  function autoNextDate(dueDate, todayIso, minDays = 0) {
    const min = addDays(todayIso, minDays);
    const target = ISO_DATE.test(text(dueDate)) ? addDays(dueDate, -DAYS_BEFORE_DUE) : '';
    return target && target > min ? target : min;
  }

  // Next follow-up the lists show. While nothing is due yet, the party is called
  // 5 days before its first due date, whatever date was saved, until someone
  // follows up from that day; then the saved date shows. A running Promise to
  // Pay (promise day not passed, no payment since) also keeps the saved date.
  // Otherwise the saved date shows. Display only: nothing is saved.
  function shownNextDate({ nextDate, dueDate, lastDate, alreadyDue, outstanding, casePpl, lastStatus, ptp, today }) {
    const saved = text(nextDate);
    const due = text(dueDate);
    if (casePpl || !(Number(outstanding) > 0) || Number(alreadyDue) > 0 || !ISO_DATE.test(due)) return saved;
    const promise = text(ptp);
    if (/promise to pay/i.test(text(lastStatus)) && ISO_DATE.test(promise) && promise >= text(today)) return saved || promise;
    const planned = addDays(due, -DAYS_BEFORE_DUE);
    return text(lastDate) >= planned ? saved : planned;
  }

  // Next follow-up after a payment, from the bills it leaves open: 5 days before
  // the next bill falls due, or 2 days ahead while a bill is still due. '' when
  // nothing is left to collect. Changes nothing, so the form can show the date
  // while the payment is being entered.
  function nextAfterPayment(bills, { allocations = [], payAmount = 0, today }) {
    const paid = new Map();
    (allocations || []).forEach(a => paid.set(String(a.billId), (paid.get(String(a.billId)) || 0) + (Number(a.amount) || 0)));
    if (outstanding({ bills }) - (Number(payAmount) || 0) <= 0) return '';
    const left = (bills || []).map(b => ({ ...b, balance: (Number(b.balance) || 0) - (paid.get(String(b.id)) || 0) }));
    return autoNextDate(fmsCycle(left).base, today, DEFAULT_NEXT_DAYS);
  }

  // The bill the FMS steps run from: the open bill due first. `base` is its due
  // date (the steps are planned from it), `start` the day the bill was raised.
  function fmsCycle(bills) {
    let first = null;
    (bills || []).forEach(b => {
      if (!b || !(Number(b.balance) > 0)) return;
      const due = text(b.policyDate) || text(b.firstDate);
      if (ISO_DATE.test(due) && (!first || due < first.due)) first = { due, raised: text(b.firstDate) || due };
    });
    return first ? { base: first.due, start: first.raised } : { base: '', start: '' };
  }

  // A step done for these dues counts; a step done before the bill it would run
  // from was even raised was for older dues (already paid) and does not.
  function fmsDoneInCycle(done, cycle) {
    if (!done || !cycle || !cycle.base) return false;
    if (text(done.dueDate) && text(done.dueDate) === cycle.base) return true;
    const when = text(done.actualDate).slice(0, 10);
    return !!when && when >= cycle.start;
  }

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function showDate(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text(iso));
    return m ? `${m[3]}-${MONTHS[Number(m[2]) - 1]}-${m[1]}` : text(iso);
  }

  // Bills the ERP no longer lists (paid or settled there) that an outstanding
  // sync has just marked cleared. One history line says so; it has no amount
  // and no next date of its own, so it is never read as a payment or a call.
  // The next follow-up is planned again from the bills still open, so a date
  // set for the old dues does not make the party overdue on a new bill; a
  // later date someone already set is kept. bills: [{ amount, billNos }].
  function noteErpClear(marka, { date, today, bills, money }) {
    const cleared = (bills || []).filter(b => b && Number(b.amount) > 0);
    if (!marka || !cleared.length) return null;
    const show = money || (n => String(n));
    const total = cleared.reduce((s, b) => s + Number(b.amount), 0);
    const billNos = [...new Set(cleared.flatMap(b => b.billNos || []).map(text).filter(Boolean))];
    let next;
    if (marka.casePpl) next = text(marka.nextDate);
    else if (outstanding(marka) <= 0) next = '';
    else {
      const plan = autoNextDate(fmsCycle(marka.bills).base, today, 1);
      const set = text(marka.nextDate);
      next = set && set > plan ? set : plan;
    }
    marka.nextDate = next;
    const what = `${cleared.length} bill${cleared.length === 1 ? '' : 's'} worth ${show(total)}${billNos.length ? ` (${billNos.join(', ')})` : ''}`;
    const after = marka.casePpl ? 'Party is in Case / PPL.'
      : next ? `Next follow-up planned for ${showDate(next)} from the bills still open.`
      : 'No dues left; follow-up closed.';
    const entry = {
      type: 'erp-clear',
      date,
      followper: 'ERP Sync',
      status: 'Bills Cleared in ERP',
      remark: `${what} no longer in the ERP outstanding report, so marked cleared (paid or settled in the ERP). ${after}`,
      clearedAmount: total,
      billNos
    };
    if (!marka.history) marka.history = [];
    marka.history.push(entry);
    return { entry, total, next };
  }

  const api = { applyCaseFollowup, resumeCaseFollowup, CASE_STATUS, applyPtpFollowup, checkFollowupDates, defaultNextDate, DEFAULT_NEXT_DAYS, autoNextDate, shownNextDate, nextAfterPayment, DAYS_BEFORE_DUE, applyPaymentFollowup, applyComplaintFollowup, completeFmsTask, FMS_DEFINITIONS, CONTACT_MODES, PAY_MODES, COMPLAINT_STATUS, noteErpClear, fmsCycle, fmsDoneInCycle };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FollowupActions = api;
})(typeof window !== 'undefined' ? window : globalThis);
