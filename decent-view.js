// "Sync from Decent": the button and its window. Pressing it asks the office PC
// to read the recent payment receipts from the Decent software; the rules in
// decent-payments.js decide what each one does. Nothing is added to CollectIQ
// until "Add payments" is pressed.
const DS = { run: 0, stage: 'idle', message: '', result: null, items: [], removed: [], ticked: new Set(), done: null };
const DS_POLL_MS = 3000;
const DS_TIMEOUT_MS = 3 * 60 * 1000;
const DS_PC_SILENT = 90; // seconds without a sign from the office PC

function decentSyncOn() {
  return !!liveDbConfig().decentSync && CollectIQAuth.canDecentSync(currentUser);
}
function showDecentButtons() {
  document.querySelectorAll('.decent-sync-btn').forEach(b => { b.style.display = decentSyncOn() ? '' : 'none'; });
}

// The only way to the sync service (Edge Function decent-sync).
let decentCall = async body => {
  const { data, error } = await getStaffAuth().client.functions.invoke('decent-sync', { body });
  if (!error) return data;
  let msg = 'The sync service could not be reached. Check the internet and try again.';
  try {
    const ctx = error.context && typeof error.context.json === 'function' ? await error.context.json() : null;
    if (ctx && ctx.error) msg = ctx.error;
  } catch (e) { /* keep the first message */ }
  throw new Error(msg);
};

function dsPlan() {
  return DecentPayments.plan(DS.result ? DS.result.rows : [], { markas, payments, today: iso(new Date()), money, ticked: DS.ticked });
}

async function openDecentSync() {
  if (!decentSyncOn()) return toast('❌ You do not have permission to sync payments from Decent.', 6000);
  if (DS.stage === 'saving') return openModal('decentSyncModal');
  const run = ++DS.run;
  const mine = () => run === DS.run && document.getElementById('decentSyncModal').classList.contains('open');
  Object.assign(DS, { stage: 'reading', message: 'Asking the office PC…', result: null, items: [], removed: [], ticked: new Set(), done: null });
  openModal('decentSyncModal');
  renderDecentSync();
  try {
    if (!firestoreDb) throw new Error('The live database is not connected.');
    const started = Date.now();
    const { jobId } = await decentCall({ action: 'request' });
    for (;;) {
      await new Promise(r => setTimeout(r, DS_POLL_MS));
      if (!mine()) return;
      const s = await decentCall({ action: 'status', jobId });
      if (!mine()) return;
      if (s.status === 'done') { DS.result = s.result; break; }
      if (s.status === 'failed') throw new Error(`The office PC could not read Decent: ${s.error}`);
      if (s.status === 'replaced') throw new Error('Another sync was started at the same time. Please try again.');
      const silent = s.pcSeconds === null || s.pcSeconds > DS_PC_SILENT;
      if (silent && Date.now() - started > 30000) throw new Error('The office PC is not connected. Check that it is switched on and has internet, then try again.');
      if (s.status === 'late' || Date.now() - started > DS_TIMEOUT_MS) throw new Error('The office PC did not answer in time. Please try again.');
      DS.message = s.status === 'reading' ? 'Reading payments from Decent…' : 'Waiting for the office PC…';
      renderDecentSync();
    }
    DS.items = dsPlan();
    DS.removed = DecentPayments.removed(DS.result.rows, payments, DS.result.from);
    DS.stage = 'review';
  } catch (err) {
    if (!mine()) return;
    DS.stage = 'error';
    DS.message = err.message;
  }
  renderDecentSync();
}
window.openDecentSync = openDecentSync;

function toggleDecentRow(voucherId, on) {
  if (DS.stage !== 'review') return;
  if (on) DS.ticked.add(voucherId); else DS.ticked.delete(voucherId);
  DS.items = dsPlan(); // a ticked receipt uses up dues the later ones would have taken
  renderDecentSync();
}
window.toggleDecentRow = toggleDecentRow;

function dsEffect(i) {
  if (i.effect === 'record') return 'Recorded only; balance stays';
  return `Dues reduce by ${money(i.settle)}`;
}

function dsTable(list) {
  const tick = i => `<label class="pu-include"><input type="checkbox" data-v="${escapeHtml(String(i.row.voucherId))}" ${i.include ? 'checked' : ''} onchange="toggleDecentRow(this.dataset.v, this.checked)"> Add it</label>`;
  return `<div class="pay-upload-preview ds-list"><table class="pay-upload-table ds-table">
    <thead><tr><th>PARTY</th><th>RECEIPT</th><th class="num">RECEIVED</th><th class="num">DEDUCTIONS</th><th>WHAT HAPPENS</th></tr></thead>
    <tbody>${list.map(i => {
      const on = i.status === 'ready' || i.status === 'record' || i.include;
      const what = on ? `<b>${dsEffect(i)}</b>` : '';
      const note = i.note ? `<small>${escapeHtml(i.note)}</small>` : '';
      return `<tr class="${on ? 'ds-on' : ''}">
        <td data-label="Party"><b>${escapeHtml(i.row.party || '—')}</b><small>${escapeHtml((i.party && i.party.master) || i.row.master || '')}</small></td>
        <td data-label="Receipt">${fmt(i.row.date)}<small>No. ${escapeHtml(String(i.row.voucherNo || '—'))} · ${escapeHtml(i.row.mode || '')}${i.row.ref ? ' ' + escapeHtml(i.row.ref) : ''}</small></td>
        <td data-label="Received" class="num"><b>${money(Number(i.row.amount) || 0)}</b></td>
        <td data-label="Deductions" class="num">${i.deductions ? money(i.deductions) : '—'}</td>
        <td data-label="What happens" class="ds-what">${what}${note}${DecentPayments.canTick(i) ? tick(i) : ''}</td>
      </tr>`;
    }).join('')}</tbody></table></div>`;
}

function dsSection(title, help, list, open) {
  if (!list.length) return '';
  return `<details class="ds-section" ${open ? 'open' : ''}><summary>${title} <b>${list.length}</b></summary><p>${help}</p>${dsTable(list)}</details>`;
}

function renderDecentSync() {
  const box = document.getElementById('dsBody');
  const btn = document.getElementById('dsSaveBtn');
  const again = document.getElementById('dsAgainBtn');
  if (!box) return;
  const opened = new Set([...box.querySelectorAll('details')].filter(d => d.open).map(d => d.dataset.k));
  const first = !box.querySelector('details');
  btn.hidden = DS.stage !== 'review' && DS.stage !== 'saving';
  again.hidden = DS.stage !== 'error' && DS.stage !== 'done';
  if (DS.stage === 'reading') {
    box.innerHTML = `<div class="ds-wait"><span class="ds-spin" aria-hidden="true"></span><b>${escapeHtml(DS.message)}</b><small>This takes up to a minute. Nothing is added until you confirm.</small></div>`;
    return;
  }
  if (DS.stage === 'error') {
    box.innerHTML = `<div class="ds-error"><b>Not synced</b>${escapeHtml(DS.message)}<small>Nothing was added or changed.</small></div>`;
    return;
  }
  if (DS.stage === 'done') {
    const d = DS.done;
    box.innerHTML = `<div class="ds-done"><b>${d.added.length} payment${d.added.length === 1 ? '' : 's'} added</b>${money(d.added.reduce((s, p) => s + p.amount, 0))} received</div>` +
      (d.failed.length ? `<div class="ds-error"><b>${d.failed.length} not added</b><ul>${d.failed.map(f => `<li>${escapeHtml(f.party)} ${money(f.amount)}: ${escapeHtml(f.why)}</li>`).join('')}</ul><small>Press "Sync again" to see them again.</small></div>` : '');
    return;
  }

  const by = (...st) => DS.items.filter(i => st.includes(i.status));
  const ready = by('ready', 'record');
  const going = DecentPayments.toSave(DS.items);
  const old = by('added').length;
  btn.disabled = DS.stage === 'saving' || !going.length;
  btn.textContent = DS.stage === 'saving' ? DS.message : going.length ? `Add ${going.length} payment${going.length === 1 ? '' : 's'}` : 'Nothing to add';
  const gone = DS.removed.length ? `<details class="ds-section" open><summary>Removed in Decent <b>${DS.removed.length}</b></summary>
    <p>These payments were added earlier but are no longer in Decent (for example a returned cheque). CollectIQ was not changed. Check with accounts, then reverse the payment from the party's history.</p>
    <ul class="ds-gone">${DS.removed.map(p => `<li><b>${escapeHtml(p.marka || '')}</b> ${money(p.amount)} · ${fmt(p.date)} · No. ${escapeHtml(String(p.voucherNo || '—'))}</li>`).join('')}</ul></details>` : '';
  box.innerHTML = `
    <div class="pay-upload-summary">
      <span><b>${going.length}</b> to add · <b>${money(going.reduce((s, i) => s + i.row.amount, 0))}</b></span>
      ${old ? `<span>${old} already added</span>` : ''}
      <span>Read from Decent ${new Date(DS.result.readAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>
    </div>
    ${ready.length ? '' : '<div class="pay-upload-empty">No new payments in Decent.</div>'}
    ${dsSection('New payments', 'These are certain and will be added when you press the button below.', ready, true)}
    ${dsSection('Please check', 'These are not certain, so they are not added on their own. Tick one only after checking it in Decent.', by('check', 'reversed'), true)}
    ${dsSection('Changed in Decent', 'Added earlier, but the entry in Decent is different now. CollectIQ was not changed. The next outstanding Excel brings the right balance.', by('changed'), true)}
    ${gone}
    ${dsSection('Already entered by hand or upload', 'The same payment is already in CollectIQ, so it is left out. Tick one only if it is a second, separate payment.', by('dup'), false)}
    ${dsSection('Party not found', 'These parties are not in CollectIQ under this name. They come in with the next outstanding Excel if they owe anything.', by('notFound', 'bad'), false)}`;
  box.querySelectorAll('details').forEach((d, n) => {
    d.dataset.k = d.querySelector('summary').firstChild.textContent.trim();
    if (!first) d.open = opened.has(d.dataset.k);
  });
  if (DS.stage === 'saving') box.querySelectorAll('input').forEach(i => { i.disabled = true; });
}

// One receipt at a time: planned again on the newest data, put on the party and
// saved together with its payment record before the next one starts.
async function saveDecentSync() {
  if (DS.stage !== 'review' || !liveToolAllowedNoBackup('add payments from Decent')) return;
  const chosen = DecentPayments.toSave(DS.items);
  if (!chosen.length) return;
  DS.stage = 'saving';
  DS.done = { added: [], failed: [] };
  for (const shown of chosen) {
    DS.message = `Adding ${DS.done.added.length + DS.done.failed.length + 1} of ${chosen.length}…`;
    renderDecentSync();
    const fail = why => DS.done.failed.push({ party: shown.row.party, amount: shown.row.amount, why });
    try {
      const now = dsPlan().find(i => i.row.voucherId === shown.row.voucherId);
      if (!DecentPayments.sameDecision(shown, now)) { fail('the party changed while this window was open'); continue; }
      const payment = DecentPayments.apply(now, { today: iso(new Date()), money, nextDateFor: m => FollowupActions.nextAfterPayment(m.bills, { today: iso(new Date()) }) });
      payment.addedBy = (currentUser && currentUser.email) || '';
      payments.push(payment);
      if (await savePartyWithPayment(now.party, payment)) DS.done.added.push(payment);
      else fail(decentStopped.get(String(payment.id)) || 'the live database did not save it');
    } catch (err) {
      console.error('Decent sync:', err);
      fail('it could not be saved');
    }
  }
  save();
  DS.stage = 'done';
  renderAll();
  renderDecentSync();
}
window.saveDecentSync = saveDecentSync;
