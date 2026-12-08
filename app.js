// CollectIQ - Payment Collection System - V4 Complete Rewrite
// Daily Rokad Version

// ==========================================
// UTILITY FUNCTIONS & CONSTANTS
// ==========================================
const today = new Date();

function money(n) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(n || 0);
}

function iso(d) {
  if (!d) return '';
  if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  const date = typeof d === 'string' ? new Date(d) : d;
  if (isNaN(date.getTime())) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function fmt(d) {
  if (!d) return '—';
  if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) {
    const [y, m, day] = d.split('-');
    const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    return `${day}-${months[parseInt(m, 10) - 1]}-${y}`;
  }
  const date = typeof d === 'string' ? new Date(d) : d;
  if (isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ /g, '-');
}

// Days from a date to today. The lists ask this for every bill of every party on
// each screen refresh (tens of thousands of calls), and `today` is fixed while the
// app is open, so each date string is worked out once.
const daysCache = new Map();
function days(d) {
  if (!d) return 0;
  if (typeof d === 'string') {
    let n = daysCache.get(d);
    if (n === undefined) {
      n = daysUncached(d);
      if (daysCache.size > 20000) daysCache.clear();
      daysCache.set(d, n);
    }
    return n;
  }
  return daysUncached(d);
}

function daysUncached(d) {
  let target;
  if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) {
    const [y, m, day] = d.split('-').map(Number);
    target = new Date(y, m - 1, day);
  } else {
    target = new Date(d);
  }
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const end = new Date(target.getFullYear(), target.getMonth(), target.getDate());
  return Math.floor((start - end) / (1000 * 60 * 60 * 24));
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 5);
}

// Marka code first, then the party's full name ("RDY · DYNAMIC FABRIC").
function partyLabel(m) {
  const name = (m && m.marka) || '';
  const code = (m && m.markaCode) || '';
  return code && code.toUpperCase() !== name.toUpperCase() ? `${code} · ${name}` : name;
}

// The party a help ticket or CRM row belongs to: by id, else by name when
// that name is one party only. Used to show the marka next to the party name.
function ticketParty(t) {
  if (!t) return null;
  const list = markas || [];
  if (t.markaId) {
    const byId = list.find(m => String(m.id) === String(t.markaId));
    if (byId) return byId;
  }
  const name = String(t.markaName || '').trim().toLowerCase();
  if (!name) return null;
  const hits = list.filter(m => String(m.marka || '').trim().toLowerCase() === name);
  return hits.length === 1 ? hits[0] : null;
}

// "MARKA · Party name" for text (search, export, titles); just the name when
// the ticket has no party or the party has no separate marka.
function ticketPartyLabel(t, fallback) {
  const m = ticketParty(t);
  return m ? partyLabel(m) : ((t && t.markaName) || fallback || '');
}

// The same with the marka in bold, for tables and cards.
function ticketPartyHtml(t, fallback) {
  const m = ticketParty(t);
  return m ? partyNameHtml(m) : escapeHtml((t && t.markaName) || fallback || '');
}

function partyNameHtml(m) {
  const name = (m && m.marka) || '';
  const code = (m && m.markaCode) || '';
  if (!code || code.toUpperCase() === name.toUpperCase()) return escapeHtml(name);
  return `<b class="marka-code">${escapeHtml(code)}</b> <span class="party-full-name">${escapeHtml(name)}</span>`;
}

function escapeHtml(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const FIXED_HELP_TARGETS = ['Bhavesh Bhai', 'Saurav Bhai', 'Sales HOD', 'Accounts', 'CRM'];
function helpTargets() {
  return [...new Set([...FIXED_HELP_TARGETS, ...allFollowpers().filter(f => f !== 'Unassigned'), ...allMasters()])];
}
function escalationTargets() {
  return helpTargets();
}

// Master-wise Accountable Person (Followper / Junior) Default Mapping
const DEFAULT_MASTER_FOLLOWPERS = {
  'MANISH MASTER': 'Girdharilal',
  'RAJESH MASTER': 'Girdharilal',
  'RIPETSH MASTER': 'Girdharilal',
  'RIPTESH MASTER': 'Girdharilal',
  'KUNAL MASTER': 'Mahavir',
  'GUDDU MASTER': 'Mahavir',
  'KALPESH MASTER': 'Sajjan',
  'BABLU MASTER': 'Surendra',
  'BABLU SHERA MASTER': 'Surendra',
  '11': 'Girdharilal'
};

// Master-wise Senior CRR Person Default Mapping
const DEFAULT_MASTER_CRR = {
  'BABLU MASTER': 'Ravi Bhai',
  'BABLU SHERA MASTER': 'Ravi Bhai',
  'KALPESH MASTER': 'Ravi Bhai',
  'RAJESH MASTER': 'Nayan Bhai',
  'RIPETSH MASTER': 'Nayan Bhai',
  'RIPTESH MASTER': 'Nayan Bhai',
  'MANISH MASTER': 'Nayan Bhai',
  'KUNAL MASTER': 'Mahendra Bhai',
  'GUDDU MASTER': 'Mahendra Bhai',
  '11': 'Nayan Bhai'
};

let masterFollowpers = { ...DEFAULT_MASTER_FOLLOWPERS };
let masterCrrs = { ...DEFAULT_MASTER_CRR };

function getMasterFollowper(masterName) {
  if (!masterName || typeof masterName !== 'string') return 'Unassigned';
  const clean = masterName.trim().toUpperCase();
  if (!clean || clean === 'UNASSIGNED MASTER' || clean === 'UNASSIGNED') return 'Unassigned';

  // 1. Exact match in current masterFollowpers map
  for (const [k, v] of Object.entries(masterFollowpers || {})) {
    if (k.trim().toUpperCase() === clean && v && v !== 'Unassigned') {
      return v.trim();
    }
  }
  // 2. Substring match in current masterFollowpers map
  for (const [k, v] of Object.entries(masterFollowpers || {})) {
    const kClean = k.trim().toUpperCase();
    if (kClean && (clean.includes(kClean) || kClean.includes(clean)) && v && v !== 'Unassigned') {
      return v.trim();
    }
  }
  // 3. Fallback to DEFAULT_MASTER_FOLLOWPERS
  for (const [k, v] of Object.entries(DEFAULT_MASTER_FOLLOWPERS || {})) {
    const kClean = k.trim().toUpperCase();
    if (kClean && (clean === kClean || clean.includes(kClean) || kClean.includes(clean))) {
      return v.trim();
    }
  }
  return 'Unassigned';
}

function getMasterCrr(masterName) {
  if (!masterName || typeof masterName !== 'string') return 'Unassigned';
  const clean = masterName.trim().toUpperCase();
  if (!clean || clean === 'UNASSIGNED MASTER' || clean === 'UNASSIGNED') return 'Unassigned';

  // 1. Exact match in masterCrrs map
  for (const [k, v] of Object.entries(masterCrrs || {})) {
    if (k.trim().toUpperCase() === clean && v && v !== 'Unassigned') {
      return v.trim();
    }
  }
  // 2. Substring match
  for (const [k, v] of Object.entries(masterCrrs || {})) {
    const kClean = k.trim().toUpperCase();
    if (kClean && (clean.includes(kClean) || kClean.includes(clean)) && v && v !== 'Unassigned') {
      return v.trim();
    }
  }
  // 3. Fallback to DEFAULT_MASTER_CRR
  for (const [k, v] of Object.entries(DEFAULT_MASTER_CRR || {})) {
    const kClean = k.trim().toUpperCase();
    if (kClean && (clean === kClean || clean.includes(kClean) || kClean.includes(clean))) {
      return v.trim();
    }
  }
  return 'Unassigned';
}

function crrOf(m) {
  if (!m) return 'Unassigned';
  const direct = (m.crr || '').trim();
  if (direct && direct !== 'Unassigned' && direct.toLowerCase() !== 'null' && direct.toLowerCase() !== 'undefined') {
    return direct;
  }
  const masterCrr = getMasterCrr(m.master);
  if (masterCrr && masterCrr !== 'Unassigned' && masterCrr.trim()) {
    return masterCrr.trim();
  }
  return 'Unassigned';
}

// ==========================================
// DATA LAYER & STATE
// ==========================================
let markas = [];
let payments = [];
let helpTickets = [];
let users = [];
let currentUser = null;
let tab = 'all';
let markaSubtab = 'markas';
// All party records as saved in the live database (filled by the Firestore listener).
const cloudPartyDocs = new Map();
let cloudPartyDocsLoaded = false;
// The party as the live database last sent it, per record ID (see party-sync.js).
const cloudBase = new Map();
// Saves of one party run one after another, each on top of the one before.
const partySaveQueue = new Map();
let F = { followper: 'all', master: 'all', marka: '', min: '', max: '', minCount: '', maxCount: '', from: '', to: '', dateField: 'next', year: '', status: 'all', minDue: '', maxDue: '' };

// Staff names used for the doer lists until the staff list (cq_staff) has loaded.
// Logins and passwords are in Supabase Auth, never here.
const DEFAULT_USERS = [
  { email: 'devlope.vishal@gmail.com', role: 'admin', followperName: 'all' },
  { email: 'admin@collectiq.com', role: 'admin', followperName: 'all' },
  { email: 'accounts@collectiq.com', role: 'accounts', followperName: 'Account Team' },
  { email: 'crm@collectiq.com', role: 'crm', followperName: 'CRM' },
  { email: 'sales.hod@collectiq.com', role: 'superuser', followperName: 'Sales HOD' },
  { email: 'saurav@collectiq.com', role: 'superuser', followperName: 'Saurav Bhai' },
  { email: 'saurav@bhaskarsilkmills.in', role: 'superuser', followperName: 'Saurav Bhai' },
  { email: 'bhavesh@collectiq.com', role: 'superuser', followperName: 'Bhavesh Bhai' },
  { email: 'nayan@collectiq.com', role: 'crr', followperName: 'Nayan Bhai' },
  { email: 'ravi@collectiq.com', role: 'crr', followperName: 'Ravi Bhai' },
  { email: 'mahendra@collectiq.com', role: 'crr', followperName: 'Mahendra Bhai' },
  { email: 'pc@collectiq.com', role: 'pc', followperName: 'Process Coordinator (PC)' },
  { email: 'surendra@collectiq.com', role: 'user', followperName: 'Surendra' },
  { email: 'mahavir@collectiq.com', role: 'user', followperName: 'Mahavir' },
  { email: 'girdharilal@collectiq.com', role: 'user', followperName: 'Girdharilal' },
  { email: 'sajjan@collectiq.com', role: 'user', followperName: 'Sajjan' },
  { email: 'anil.sharma@collectiq.com', role: 'user', followperName: 'Anil Sharma' },
  { email: 'manish.agarwal@collectiq.com', role: 'user', followperName: 'Manish Agarwal' },
  { email: 'ravi.sharma@collectiq.com', role: 'user', followperName: 'Ravi Kant Sharma' }
];

let hasLoadedCloudData = false;

function isLocalServer() {
  const host = (window.location && window.location.hostname) || '';
  const port = (window.location && window.location.port) || '';
  return (host === 'localhost' || host === '127.0.0.1' || host === '0.0.0.0' || port === '3000' || port === '3899' || port === '3911' || host.startsWith('192.168.') || host.startsWith('10.') || host.startsWith('172.'));
}

function isOnlineMode() {
  return isLocalServer();
}

function checkAuth() {
  const storedUser = localStorage.getItem('collectiq_current_user');
  if (storedUser) {
    currentUser = JSON.parse(storedUser);
    window.currentUser = currentUser;
    document.getElementById('loginOverlay').style.display = 'none';
    document.getElementById('userEmail').textContent = currentUser.email;
    document.getElementById('userAvatar').textContent = currentUser.email.substring(0, 2).toUpperCase();
    
    const isAdmin = currentUser.role === 'admin' || currentUser.role === 'superuser';
    // Access comes from the role on the staff list only, never from the email or name.
    const isMasterAdmin = currentUser.role === 'admin';
    const isPcOrAdmin = isAdmin || currentUser.role === 'pc';
    const isCrm = currentUser.role === 'crm';
    const isAccounts = currentUser.role === 'accounts';
    const isCrr = currentUser.role === 'crr';
    if (typeof showDecentButtons === 'function') showDecentButtons();

    // FMS Pre-planned is only for PC / Admin
    document.querySelectorAll('.nav[data-view="fms"], .b-nav[data-view="fms"]').forEach(el => {
      el.style.display = isPcOrAdmin ? '' : 'none';
    });

    if (!isAdmin) {
      document.getElementById('setupSection').style.display = 'none';
      if (document.getElementById('navUsers')) document.getElementById('navUsers').style.display = 'none';
      if (document.getElementById('resetBillsBtn')) document.getElementById('resetBillsBtn').style.display = 'none';
      if (isCrm || isAccounts || isCrr) {
        F.followper = 'all';
      } else {
        F.followper = currentUser.followperName || 'Unassigned';
      }
    } else {
      document.getElementById('setupSection').style.display = 'block';
      if (document.getElementById('navUsers')) document.getElementById('navUsers').style.display = 'block';
      if (document.getElementById('resetBillsBtn')) document.getElementById('resetBillsBtn').style.display = isMasterAdmin ? 'inline-flex' : 'none';
    }
  } else {
    currentUser = null;
    window.currentUser = null;
    document.getElementById('loginOverlay').style.display = 'flex';
  }
}

function showLoginAlert(type, title, message) {
  const alertEl = document.getElementById('loginAlert');
  if (!alertEl) return;
  alertEl.className = 'login-alert ' + (type || 'error');
  
  const icon = type === 'warning' ? `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>
  ` : type === 'info' ? `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>
  ` : `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>
  `;

  alertEl.innerHTML = `${icon}<div><strong>${escapeHtml(title)}</strong><span>${escapeHtml(message)}</span></div>`;
  alertEl.style.display = 'flex';
}
window.showLoginAlert = showLoginAlert;

function clearLoginAlert() {
  const alertEl = document.getElementById('loginAlert');
  if (alertEl) {
    alertEl.style.display = 'none';
    alertEl.innerHTML = '';
  }
}
window.clearLoginAlert = clearLoginAlert;

async function handleLoginSubmit(e) {
  if (e && typeof e.preventDefault === 'function') e.preventDefault();
  clearLoginAlert();

  const inputVal = (document.getElementById('loginEmail').value || '').trim().toLowerCase();
  const password = (document.getElementById('loginPassword').value || '').trim();
  
  if (!inputVal) {
    showLoginAlert('error', 'Username or Email Required', 'Please enter your registered email address or username.');
    return toast('Please enter your email or username.');
  }
  if (!password) {
    showLoginAlert('error', 'Password Required', 'Please enter your account password.');
    return toast('Please enter your password.');
  }

  // Generate or retrieve current device session ID
  let currentDeviceId = localStorage.getItem('collectiq_device_id');
  if (!currentDeviceId) {
    currentDeviceId = 'dev_' + Date.now().toString(36) + '_' + Math.random().toString(36).substr(2, 6);
    localSet('collectiq_device_id', currentDeviceId);
  }

  // 1. Office SQLite server (LAN mode), only when the app is not on Supabase
  if (isOnlineMode() && !useSupabase()) {
    try {
      const response = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: inputVal, password, deviceId: currentDeviceId })
      });
      if (response.ok) {
        const data = await response.json();
        currentUser = { ...data.user, deviceId: currentDeviceId };
        window.currentUser = currentUser;
        localSet('collectiq_current_user', JSON.stringify(currentUser));
        checkAuth();
        await syncWithDatabase();
        renderAll();
        return toast('Logged in successfully!');
      } else {
        const data = await response.json();
        const errMsg = data.error || 'Authentication failed.';
        if (errMsg.toLowerCase().includes('not exist') || errMsg.toLowerCase().includes('not found')) {
          showLoginAlert('error', 'User Account Not Found', `No user exists with username or email "${inputVal}". Please verify your credentials.`);
        } else if (errMsg.toLowerCase().includes('password')) {
          showLoginAlert('error', 'Incorrect Password', 'The password you entered does not match our records. Please try again.');
        } else {
          showLoginAlert('error', 'Login Failed', errMsg);
        }
        return toast(errMsg);
      }
    } catch (err) {
      console.warn('Local SQLite API unreachable, checking cloud / memory accounts:', err);
    }
  }

  // 2. Supabase Auth: the password is checked by Supabase, and the role comes
  // from the staff list in the database.
  if (!useSupabase()) {
    showLoginAlert('error', 'Live Database Not Set Up', 'The live database is not configured (db-config.js). Please contact Admin.');
    return;
  }
  const btn = document.getElementById('loginSubmitBtn');
  if (btn) btn.disabled = true;
  try {
    const user = await getStaffAuth().signIn(inputVal, password);
    openSignedInSession(user);
    toast(`Welcome, ${user.followperName && user.followperName !== 'all' ? user.followperName : user.email}! Logged in successfully.`);
  } catch (err) {
    if (err && err.code === 'bad-login') {
      showLoginAlert('error', 'Incorrect Login', 'The email/username or password is wrong. Please try again, or ask the Admin to reset your password.');
    } else if (err && err.code === 'no-access') {
      showLoginAlert('error', 'No Access', err.message);
    } else if (err && err.code === 'network') {
      showLoginAlert('warning', 'No Internet', 'Could not reach the live database. Please check the internet and try again.');
    } else {
      showLoginAlert('error', 'Login Failed', (err && err.message) || 'Please try again.');
    }
  } finally {
    if (btn) btn.disabled = false;
  }
}

// After a login (or a saved login when the app opens): show the person's
// screens, open the live database with their login, load the staff list.
function openSignedInSession(user) {
  currentUser = { email: user.email, role: user.role, followperName: user.followperName, decentSync: user.decentSync === true };
  window.currentUser = currentUser;
  localSet('collectiq_current_user', JSON.stringify(currentUser));
  signedIn = true;
  checkAuth();
  initFirebase();
  loadStaffList();
  renderAll();
}

// When the app opens: a saved login opens the live database; without one the
// login screen shows. Offline, the role saved at the last login is used and
// saves wait on this device until the internet is back.
async function startSession() {
  if (!useSupabase()) {
    initFirebase();
    return;
  }
  const auth = getStaffAuth();
  let session = null;
  try { session = await auth.session(); } catch (e) { session = null; }
  if (!session) {
    localStorage.removeItem('collectiq_current_user');
    currentUser = null;
    window.currentUser = null;
    checkAuth();
    return;
  }
  try {
    const user = await auth.profile();
    if (!user) {
      await auth.signOut();
      localStorage.removeItem('collectiq_current_user');
      currentUser = null;
      window.currentUser = null;
      checkAuth();
      showLoginAlert('error', 'No Access', 'This login is not on the CollectIQ staff list any more. Please ask the Admin.');
      return;
    }
    openSignedInSession(user);
  } catch (err) {
    if (!currentUser) { checkAuth(); return; }
    signedIn = true;
    initFirebase();
  }
}

// The staff list (emails, roles, doer names; no passwords).
async function loadStaffList() {
  if (!useSupabase() || !signedIn) return;
  try {
    const list = await getStaffAuth().listStaff();
    if (!list.length) return;
    users = list;
    window.users = users;
    localSet('collectiq_users_v4', JSON.stringify(users));
    if (currentActiveView === 'users' || currentActiveView === 'userManagement') usersView();
  } catch (e) {
    console.warn('Staff list not loaded:', e);
  }
}

async function logout() {
  const pending = firestoreDb && typeof firestoreDb.pendingSaves === 'function' ? firestoreDb.pendingSaves() : 0;
  if (pending && !confirm(`${pending} change(s) on this device are still waiting for the internet and are not in the live database yet.\n\nIf you log out now they are lost. Log out anyway?`)) return;
  if (useSupabase()) await getStaffAuth().signOut();
  // Nothing of the company's data stays on this device after logging out.
  ['collectiq_current_user', 'collectiq_markas_v4', 'collectiq_rokad_v4', 'collectiq_help_tickets_v4',
   'collectiq_users_v4', 'collectiq_supabase_outbox'].forEach(k => localStorage.removeItem(k));
  currentUser = null;
  window.currentUser = null;
  window.location.reload();
}
window.handleLoginSubmit = handleLoginSubmit;
window.logout = logout;

// Admin: downloads every collection of the live database as one file. Only
// reads; nothing is changed. Take one before any big change to the data.
async function downloadBackup() {
  const isAdmin = currentUser && (currentUser.role === 'admin' || currentUser.role === 'superuser');
  if (!isAdmin) return toast('❌ Only an admin can download the backup.', 6000);
  const btn = document.getElementById('backupBtn');
  const label = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = 'Preparing backup…'; }
  try {
    let collections;
    let source;
    if (firestoreDb) {
      collections = {};
      for (const name of ['collectiq_markas', 'collectiq_payments', 'collectiq_help_tickets', 'collectiq_config']) {
        // Straight from the server, never this PC's cached copy.
        const snap = await firestoreDb.collection(name).get({ source: 'server' });
        collections[name] = snap.docs.map(d => ({ _docId: d.id, ...d.data() }));
      }
      source = 'live database';
    } else {
      collections = {
        collectiq_markas: markas,
        collectiq_payments: payments,
        collectiq_help_tickets: helpTickets,
        collectiq_config: [{ masterFollowpers, masterCrrs, users }]
      };
      source = 'this browser only (live database not connected)';
    }
    const now = new Date();
    const appScript = document.querySelector('script[src*="app.js"]');
    const appVersion = appScript ? (appScript.getAttribute('src').match(/v=([\d.]+)/) || [])[1] || '' : '';
    const payload = SaveGuard.backupPayload(collections, { source, now, appVersion });
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = SaveGuard.backupFileName(now);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    if (firestoreDb) backupTakenAt = Date.now();
    const c = payload.counts;
    toast(`✓ Backup downloaded (${source}): ${c.collectiq_markas} party records, ${c.collectiq_payments} payments, ${c.collectiq_help_tickets} help tickets.`, 9000);
  } catch (err) {
    console.warn('Backup failed:', err);
    toast(`❌ Backup failed (${String((err && err.message) || err).slice(0, 80)}). Check the internet and try again.`, 10000);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = label; }
  }
}
window.downloadBackup = downloadBackup;

// This device's browser copy of the data. If the browser storage is full, say so
// once and carry on, so the change still goes to the live database.
// Only small things are kept here (login, staff names, settings, help tickets,
// saves waiting for the internet). The party list and payments are NOT copied
// into the browser any more: they come straight from the live database.
let storageFullWarned = false;
function localSet(key, value) {
  const r = SaveGuard.safeSet(window.localStorage, key, value);
  if (!r.ok && r.full && !storageFullWarned) {
    storageFullWarned = true;
    toast("⚠️ This device's browser storage is full. Changes still go to the live database, but the offline copy on this device may be old.", 9000);
  }
  return r.ok;
}

// A save the live database did not take is shown on screen, not only in the console.
let lastCloudErrorAt = 0;
function reportCloudSaveError(err, label) {
  console.warn('Live database save error:', label, err);
  if (err && (err.code === 'permission-denied' || String(err).includes('permission'))) {
    updateDbStatusBadge('firebase_permission_denied');
  }
  if (Date.now() - lastCloudErrorAt < 4000) return;
  lastCloudErrorAt = Date.now();
  toast(SaveGuard.cloudErrorText(err, label), 10000);
}

function save(skipRemoteSync = false) {
  window.markas = markas;
  window.helpTickets = helpTickets;
  window.users = users;
  localSet('collectiq_help_tickets_v4', JSON.stringify(helpTickets));
  localSet('collectiq_master_followpers_v4', JSON.stringify(masterFollowpers));
  localSet('collectiq_master_crrs_v4', JSON.stringify(masterCrrs));
  localSet('collectiq_users_v4', JSON.stringify(users));
  
  if (!skipRemoteSync) {
    saveCloud();
    syncToServer();
  }
}

function migrateV3(oldCases) {
  const markaMap = new Map();
  oldCases.forEach(c => {
    if (!markaMap.has(c.marka)) {
      markaMap.set(c.marka, { cases: [] });
    }
    markaMap.get(c.marka).cases.push(c);
  });
  
  const newMarkas = [];
  markaMap.forEach((data, markaName) => {
    const cases = data.cases;
    const first = cases[0];
    const masterName = first.master || 'Unassigned Master';
    const initialOwner = (first.owner && first.owner !== 'Unassigned') ? first.owner : getMasterFollowper(masterName);
    
    let history = [];
    cases.forEach(c => {
      if (c.history && Array.isArray(c.history)) {
        history.push(...c.history);
      }
    });
    history.sort((a, b) => new Date(a.date) - new Date(b.date));
    
    const bills = cases.map((c, i) => ({
      id: Date.now() + i,
      firstDate: c.firstDate,
      balance: c.balance,
      sourceAmount: c.sourceAmount,
      billCount: c.billCount || 1,
      billNos: c.billNos || [],
      policyDate: c.policyDate || '',
      policyName: c.policyName || ''
    }));
    
    const activeCases = cases.filter(c => c.balance > 0);
    let nextDate = '';
    activeCases.forEach(c => {
      if (c.nextDate && (!nextDate || new Date(c.nextDate) < new Date(nextDate))) {
        nextDate = c.nextDate;
      }
    });
    
    let lastDate = '';
    let lastStatus = '';
    let remark = '';
    let ptp = '';
    let expected = 0;
    
    if (history.length > 0) {
      const last = history[history.length - 1];
      lastDate = last.date;
      lastStatus = last.status;
      remark = last.remark;
      ptp = last.promise;
      expected = last.expected;
    } else {
      cases.forEach(c => {
        if (c.lastDate && (!lastDate || new Date(c.lastDate) > new Date(lastDate))) {
          lastDate = c.lastDate;
          lastStatus = c.lastStatus;
          remark = c.remark;
          ptp = c.ptp;
          expected = c.expected;
        }
      });
    }

    newMarkas.push({
      id: uid(),
      marka: markaName,
      master: masterName,
      owner: initialOwner,
      nextDate: nextDate,
      lastDate: lastDate,
      lastStatus: lastStatus,
      remark: remark,
      ptp: ptp,
      expected: expected,
      history: history,
      bills: bills,
      escalations: []
    });
  });
  
  return newMarkas;
}

// Changing this clears every device's own copy of the party list once (v9: the
// copies mixed with the old Excel file are dropped; the live database refills it).
const APP_STORAGE_VERSION = 'v9_live_database_only_2026_10_28';

function load() {
  try {
    const currentStoredVer = localStorage.getItem('collectiq_storage_version');
    if (currentStoredVer !== APP_STORAGE_VERSION) {
      localStorage.removeItem('collectiq_markas_v4');
      localStorage.removeItem('collectiq_admin_cleared');
      localSet('collectiq_storage_version', APP_STORAGE_VERSION);
    }
    const mf = localStorage.getItem('collectiq_master_followpers_v4');
    if (mf) {
      try { masterFollowpers = { ...DEFAULT_MASTER_FOLLOWPERS, ...JSON.parse(mf) }; } catch(e) { masterFollowpers = { ...DEFAULT_MASTER_FOLLOWPERS }; }
    } else {
      masterFollowpers = { ...DEFAULT_MASTER_FOLLOWPERS };
    }

    const mc = localStorage.getItem('collectiq_master_crrs_v4');
    if (mc) {
      try { masterCrrs = { ...DEFAULT_MASTER_CRR, ...JSON.parse(mc) }; } catch(e) { masterCrrs = { ...DEFAULT_MASTER_CRR }; }
    } else {
      masterCrrs = { ...DEFAULT_MASTER_CRR };
    }

    // Parties and payments come straight from the live database (it fills them
    // in a few seconds after login). The old copies this browser used to keep
    // are removed here: they filled its storage so nothing else could be saved.
    const freed = SaveGuard.dropOldCopies(window.localStorage);
    if (freed.length) console.info('[CollectIQ] Removed the old browser copy (' + freed.join(', ') + '); data now comes from the live database.');
    markas = [];
    payments = [];

    const ht4 = localStorage.getItem('collectiq_help_tickets_v4');
    if (ht4) {
      try {
        const parsedHt = JSON.parse(ht4);
        if (Array.isArray(parsedHt)) {
          helpTickets = parsedHt.filter(t => t && (!t.subject || !t.subject.startsWith('[Ticket Reassigned]')));
        } else {
          helpTickets = [];
        }
      } catch(e) {
        console.warn('Error reading cached helpTickets:', e);
        helpTickets = [];
      }
    } else {
      helpTickets = [];
    }
    localSet('collectiq_help_tickets_v4', JSON.stringify(helpTickets));
    window.helpTickets = helpTickets;

    // Staff names for the doer lists, from the last staff list this device saw
    // (no passwords: logins are checked by Supabase Auth).
    let storedUsers = [];
    try { storedUsers = JSON.parse(localStorage.getItem('collectiq_users_v4') || '[]'); } catch (e) { storedUsers = []; }
    users = (Array.isArray(storedUsers) && storedUsers.length ? storedUsers : DEFAULT_USERS)
      .filter(u => u && u.email)
      .map(u => ({ email: u.email, role: u.role || 'user', followperName: u.followperName || '', active: u.active !== false, hasLogin: !!u.hasLogin }));
    localSet('collectiq_users_v4', JSON.stringify(users));
    window.users = users;
    checkAuth();
  } catch (e) {
    console.error('Error loading data:', e);
    markas = [];
    payments = [];
  }
}

// ==========================================
// COMPUTED HELPERS
// ==========================================
function totalOutstanding(m) {
  return (m.bills || []).reduce((sum, b) => sum + (b.balance || 0), 0);
}

function alreadyDueAmount(m) {
  const bills = m.bills || [];
  let sum = 0;
  for (let i = 0; i < bills.length; i++) {
    const b = bills[i];
    if (b.balance > 0 && days(b.policyDate || b.firstDate) >= 0) sum += b.balance;
  }
  return sum;
}

function upcomingDueAmount(m) {
  const bills = m.bills || [];
  let sum = 0;
  for (let i = 0; i < bills.length; i++) {
    const b = bills[i];
    if (b.balance > 0 && days(b.policyDate || b.firstDate) < 0) sum += b.balance;
  }
  return sum;
}

function activeBills(m) {
  return (m.bills || []).filter(b => b.balance > 0);
}

function oldestDueDate(m) {
  const active = activeBills(m);
  if (!active.length) return '';
  let oldest = '';
  active.forEach(b => {
    const d = b.policyDate || b.firstDate;
    if (d && (!oldest || d < oldest)) oldest = d;
  });
  return oldest || active[0].firstDate || '';
}

function oldestBillDate(m) {
  const active = activeBills(m);
  if (!active.length) return '';
  let oldest = active[0].firstDate;
  active.forEach(b => {
    if (b.firstDate && b.firstDate < oldest) oldest = b.firstDate;
  });
  return oldest;
}

function isLocked(m) {
  const oldest = oldestDueDate(m);
  return totalOutstanding(m) > 0 && oldest && days(oldest) > 19;
}

// Default next follow-up: 5 days before the oldest due date (at least `minDays` from today).
function autoNextDate(m, minDays) {
  // A party in Case / PPL gets no next date until its follow-up is resumed.
  if (m && m.casePpl) return '';
  return FollowupActions.autoNextDate(oldestDueDate(m), iso(today), minDays);
}

// Next follow-up the Follow-up page shows: 5 days before the due date while
// nothing is due yet (FollowupActions.shownNextDate). Display only.
function nextOf(m) {
  return FollowupActions.shownNextDate({
    nextDate: m.nextDate, dueDate: oldestDueDate(m), lastDate: m.lastDate,
    alreadyDue: alreadyDueAmount(m), outstanding: totalOutstanding(m), casePpl: m.casePpl,
    lastStatus: m.lastStatus, ptp: m.ptp, today: iso(today)
  });
}

function followUpCount(m) {
  return (m.history || []).filter(h => h.type === 'followup').length;
}

function activeMarkas() {
  return markas.filter(m => totalOutstanding(m) > 0);
}

// Marka names used under more than one master, cached until the next render.
let sharedNamesCache = null;
function sharedMarkaNames() {
  if (!sharedNamesCache || sharedNamesCache.list !== markas || sharedNamesCache.size !== markas.length) {
    sharedNamesCache = { list: markas, size: markas.length, names: PartyCheck.sharedNameSet(markas) };
  }
  return sharedNamesCache.names;
}

// A help ticket's party: its saved party ID, or its name when that name is one party
// (the same marka under two masters is two parties, so a bare name cannot pick one).
function ticketIsFor(t, m) {
  if (!t || !m) return false;
  if (t.markaId && String(t.markaId) === String(m.id)) return true;
  const name = PartyCheck.normKey(t.markaName);
  return !!name && name === PartyCheck.normKey(m.marka) && !sharedMarkaNames().has(name);
}

function ownerOf(m) {
  if (!m) return 'Unassigned';
  const direct = (m.owner || '').trim();
  if (direct && direct !== 'Unassigned' && direct.toLowerCase() !== 'null' && direct.toLowerCase() !== 'undefined') {
    return direct;
  }
  const masterOwner = getMasterFollowper(m.master);
  if (masterOwner && masterOwner !== 'Unassigned' && masterOwner.trim()) {
    return masterOwner.trim();
  }
  return 'Unassigned';
}

function allFollowpers() {
  const rawList = [
    ...(users || []).map(u => (u.followperName && u.followperName.toLowerCase() !== 'all' && u.followperName !== 'Unassigned' && !u.followperName.includes('@')) ? u.followperName.trim() : ''),
    ...(markas || []).map(ownerOf),
    ...Object.values(masterFollowpers || {}),
    ...Object.values(DEFAULT_MASTER_FOLLOWPERS || {}),
    ...(markas || []).flatMap(m => (m.history || []).map(h => (h.followper || '').trim())),
    ...(helpTickets || []).flatMap(t => [t.requestedBy, t.assignedHelper, t.resolvedBy]),
    ...(markas || []).flatMap(m => (m.escalations || []).flatMap(e => [e.followper, e.escalatedTo, e.resolvedBy])),
    'Surendra', 'Sajjan', 'Mahavir', 'Girdharilal', 'Anil Sharma', 'Manish Agarwal', 'Ravi Kant Sharma',
    'Bhavesh Bhai', 'Saurav Bhai', 'Sales HOD', 'Account Team', 'CRM', 'Process Coordinator (PC)'
  ];

  const nameMap = new Map();
  rawList.forEach(raw => {
    if (!raw || typeof raw !== 'string') return;
    const trimmed = raw.trim();
    if (!trimmed || trimmed === 'Unassigned' || trimmed.toLowerCase() === 'all' || trimmed.toLowerCase() === 'null' || trimmed.includes('@')) return;
    const lower = trimmed.toLowerCase();
    if (!nameMap.has(lower)) {
      nameMap.set(lower, trimmed);
    }
  });

  return Array.from(nameMap.values()).sort((a, b) => a.localeCompare(b));
}

function allCrrs() {
  const rawList = [
    'Ravi Bhai', 'Nayan Bhai', 'Mahendra Bhai',
    ...(users || []).filter(u => u.role === 'crr').map(u => (u.followperName && !u.followperName.includes('@')) ? u.followperName.trim() : ''),
    ...Object.values(masterCrrs || {}),
    ...Object.values(DEFAULT_MASTER_CRR || {}),
    ...(markas || []).map(crrOf)
  ];

  const nameMap = new Map();
  rawList.forEach(raw => {
    if (!raw || typeof raw !== 'string') return;
    const trimmed = raw.trim();
    if (!trimmed || trimmed === 'Unassigned' || trimmed.toLowerCase() === 'all' || trimmed.toLowerCase() === 'null' || trimmed.includes('@')) return;
    const lower = trimmed.toLowerCase();
    if (!nameMap.has(lower)) {
      nameMap.set(lower, trimmed);
    }
  });

  return Array.from(nameMap.values()).sort((a, b) => a.localeCompare(b));
}

function allMasters() {
  const rawList = [
    ...(markas || []).map(m => m.master),
    ...Object.keys(masterFollowpers || {}),
    ...Object.keys(DEFAULT_MASTER_FOLLOWPERS || {})
  ];
  const masterMap = new Map();
  rawList.forEach(raw => {
    if (!raw || typeof raw !== 'string') return;
    const trimmed = raw.trim();
    if (!trimmed || trimmed === 'Unassigned Master' || trimmed.toLowerCase() === 'null') return;
    const lower = trimmed.toLowerCase();
    if (!masterMap.has(lower)) {
      masterMap.set(lower, trimmed);
    }
  });
  return Array.from(masterMap.values()).sort((a, b) => a.localeCompare(b));
}

// ==========================================
// TABLE SORTING SYSTEM
// ==========================================
const SORTS = {
  schedule: { col: 'nextDate', dir: 'asc' },
  fms: { col: 'plannedDate', dir: 'asc' },
  gplock: { col: 'days', dir: 'desc' },
  escalations: { col: 'date', dir: 'desc' },
  helpTickets: { col: 'date', dir: 'desc' },
  markas: { col: 'marka', dir: 'asc' },
  bills: { col: 'firstDate', dir: 'asc' },
  users: { col: 'email', dir: 'asc' }
};

function sortTable(view, col) {
  if (!SORTS[view]) SORTS[view] = { col, dir: 'asc' };
  if (SORTS[view].col === col) {
    SORTS[view].dir = SORTS[view].dir === 'asc' ? 'desc' : 'asc';
  } else {
    SORTS[view].col = col;
    SORTS[view].dir = 'asc';
  }
  updateSortIcons(view);
  if (view === 'schedule') schedule();
  else if (view === 'fms') fmsView();
  else if (view === 'gplock') locks();
  else if (view === 'escalations' || view === 'helpTickets') helpTicketsView();
  else if (view === 'markas') markaView();
  else if (view === 'users') usersView();
  else if (view === 'bills') {
    const modal = document.getElementById('billModal');
    if (modal && modal.dataset.markaId) openBillDetails(modal.dataset.markaId);
  }
}

// ==========================================
// FMS (FLOW MANAGEMENT SYSTEM) DEFINITIONS & HELPERS
// ==========================================
const FMS_DEFINITIONS = FollowupActions.FMS_DEFINITIONS;

function addDaysToIso(isoDateStr, numDays) {
  if (!isoDateStr) return '';
  const d = new Date(isoDateStr + 'T00:00:00');
  d.setDate(d.getDate() + numDays);
  return iso(d);
}

function getFmsTasks(m) {
  const baseDueDate = oldestDueDate(m);
  if (!baseDueDate) return [];
  const tasks = [];
  const todayIso = iso(today);

  // A step done for older dues (before this bill was raised) does not count here.
  const cycle = FollowupActions.fmsCycle(m.bills);
  if (!cycle.base) cycle.base = baseDueDate;
  if (!cycle.start) cycle.start = baseDueDate;

  FMS_DEFINITIONS.forEach(def => {
    const plannedDate = addDaysToIso(baseDueDate, def.offset);

    // Check if task exists in m.fmsTasks (pick latest)
    let saved = [...(m.fmsTasks || [])].reverse().find(t => (t.taskCode === def.code || t.code === def.code));
    if (saved && (saved.actualDate || saved.dueDate) && !FollowupActions.fmsDoneInCycle(saved, cycle)) saved = null;

    // Also check if there is a matching history log entry
    if (!saved && m.history) {
      const histMatch = [...m.history].reverse().find(h =>
        (h.status === 'FMS Task Completed' || h.status === 'FMS Milestone' || h.status === 'FMS Milestone Done') &&
        h.remark && (h.remark.includes(`[${def.code}`) || h.remark.includes(`[${def.code} COMPLETED]`))
      );
      if (histMatch && FollowupActions.fmsDoneInCycle({ actualDate: histMatch.date }, cycle)) {
        const isDelayed = histMatch.date > plannedDate;
        saved = {
          taskCode: def.code,
          code: def.code,
          taskName: def.name,
          responsibleRole: def.role,
          offsetDays: def.offset,
          dueDate: baseDueDate,
          plannedDate: plannedDate,
          actualDate: histMatch.date,
          status: isDelayed ? 'Done (Delayed)' : 'Done (On-Time)',
          score: isDelayed ? 0.5 : 1.0,
          completedBy: histMatch.followper || 'Admin',
          remark: histMatch.remark,
          done: true
        };
      }
    }

    const defaultResponsibleName = def.role === 'Master' ? m.master : (def.role.includes('PC') || def.role.includes('Process Coordinator')) ? 'Process Coordinator (PC)' : 'Account Team';

    if (saved && (saved.actualDate || saved.done)) {
      const actDate = saved.actualDate || iso(today);
      const isDelayed = actDate > plannedDate;
      const delayDays = Math.max(0, days(plannedDate) - days(actDate));
      const score = (typeof saved.score === 'number') ? saved.score : (isDelayed ? 0.5 : 1.0);
      const status = saved.status || (isDelayed ? 'Done (Delayed)' : 'Done (On-Time)');
      tasks.push({
        code: def.code,
        name: def.name,
        desc: def.desc,
        role: def.role,
        responsibleName: saved.responsibleName || defaultResponsibleName,
        offset: def.offset,
        dueDate: baseDueDate,
        plannedDate: plannedDate,
        actualDate: actDate,
        delay: isDelayed ? Math.max(1, delayDays) : 0,
        score: score,
        status: status,
        completedBy: saved.completedBy || '',
        remark: saved.remark || '',
        isDone: true
      });
    } else {
      const isPast = todayIso > plannedDate;
      const delayDays = isPast ? days(plannedDate) : 0;
      tasks.push({
        code: def.code,
        name: def.name,
        desc: def.desc,
        role: def.role,
        responsibleName: defaultResponsibleName,
        offset: def.offset,
        dueDate: baseDueDate,
        plannedDate: plannedDate,
        actualDate: '',
        delay: delayDays,
        score: 0,
        status: isPast ? 'Overdue' : 'Pending',
        completedBy: '',
        remark: '',
        isDone: false
      });
    }
  });

  return tasks;
}

function updateSortIcons(view) {
  if (!SORTS[view]) return;
  document.querySelectorAll(`[id^="sort_${view}_"]`).forEach(el => {
    const col = el.id.replace(`sort_${view}_`, '');
    if (SORTS[view].col === col) {
      el.textContent = SORTS[view].dir === 'asc' ? '▲' : '▼';
      if (el.parentElement) el.parentElement.classList.add('sort-active');
    } else {
      el.textContent = '⇅';
      if (el.parentElement) el.parentElement.classList.remove('sort-active');
    }
  });
}

function compareVal(a, b, dir) {
  if (a == null && b == null) return 0;
  if (a == null || a === '') return dir === 'asc' ? 1 : -1;
  if (b == null || b === '') return dir === 'asc' ? -1 : 1;
  if (typeof a === 'number' && typeof b === 'number') {
    return dir === 'asc' ? a - b : b - a;
  }
  const sa = String(a).toLowerCase();
  const sb = String(b).toLowerCase();
  return dir === 'asc' ? sa.localeCompare(sb) : sb.localeCompare(sa);
}

// ==========================================
// FILTER SYSTEM
// ==========================================
const FILTER_DATE_FIELDS = { next: 'Next follow-up', last: 'Last contact', due: 'Due date (policy)' };
const FILTER_STATUSES = { locked: 'GP locked', overdue: 'Overdue', today: 'Due today', upcoming: 'Upcoming', closed: 'Closed (no next date)' };

function filterDateOf(m) {
  if (F.dateField === 'due') return oldestDueDate(m);
  if (F.dateField === 'last') return m.lastDate || '';
  return nextOf(m) || '';
}

// One status per party, the same one the STATUS column shows.
function statusOf(m) {
  const next = nextOf(m);
  return ListFilters.partyStatus({ locked: isLocked(m), nextDate: next, daysPast: next ? days(next) : 0 });
}

// Follow-up schedule tab from the next follow-up date alone: a GP-locked party
// whose next follow-up is in the future is Upcoming, not Overdue.
function followupTabOf(m) {
  const next = nextOf(m);
  return ListFilters.scheduleTab(ListFilters.partyStatus({ locked: false, nextDate: next, daysPast: next ? days(next) : 0 }));
}

function matchesStatus(m, status) {
  return !status || status === 'all' || statusOf(m) === status;
}

function filtered(list = activeMarkas()) {
  if (currentUser) {
    if (currentUser.role === 'user') {
      const uName = (currentUser.followperName || '').toLowerCase().trim();
      const hasSearch = (F.marka || '').trim().length > 0;
      if (!hasSearch && F.followper !== 'all') {
        list = list.filter(m => {
          const o = (ownerOf(m) || '').toLowerCase().trim();
          return o === uName || (uName && o && (o.includes(uName) || uName.includes(o)));
        });
      }
    } else if (currentUser.role === 'crr') {
      const uName = (currentUser.followperName || '').toLowerCase().trim();
      const uEmail = (currentUser.email || '').toLowerCase().trim();
      if (uName.includes('mahendra') || uName === 'all' || uEmail.includes('mahendra')) {
        // Mahendra Bhai sees all masters
      } else {
        list = list.filter(m => {
          const c = (crrOf(m) || '').toLowerCase().trim();
          return c === uName || (uName && c && (c.includes(uName) || uName.includes(c)));
        });
      }
    }
  }
  return list.filter(m => {
    // 1. Followper filter (exact name: "Anil" is not "Anil Sharma")
    if (!ListFilters.followperMatches(ownerOf(m), F.followper, currentUser)) return false;

    // 2. Master filter (exact name: master "1" is not master "11")
    if (F.master && F.master !== 'all' && !ListFilters.sameName(m.master, F.master)) return false;

    // 3. Marka / Search text filter
    if (F.marka && F.marka.trim()) {
      const q = F.marka.toLowerCase().trim();
      const mMarka = (m.marka || '').toLowerCase();
      const mCode = (m.markaCode || '').toLowerCase();
      const mMaster = (m.master || '').toLowerCase();
      const mOwner = (ownerOf(m) || '').toLowerCase();
      const mRemark = (m.remark || '').toLowerCase();
      if (!mMarka.includes(q) && !mCode.includes(q) && !mMaster.includes(q) && !mOwner.includes(q) && !mRemark.includes(q)) {
        return false;
      }
    }

    // 4. Amount Range filter
    const bal = totalOutstanding(m);
    if (F.min !== '' && F.min !== null && !isNaN(+F.min) && bal < +F.min) return false;
    if (F.max !== '' && F.max !== null && !isNaN(+F.max) && bal > +F.max) return false;

    // 5. Follow-up count filter
    const count = followUpCount(m);
    if (F.minCount !== '' && F.minCount !== null && !isNaN(+F.minCount) && count < +F.minCount) return false;
    if (F.maxCount !== '' && F.maxCount !== null && !isNaN(+F.maxCount) && count > +F.maxCount) return false;

    // 6. Already-due range
    if (F.minDue || F.maxDue) {
      const ad = alreadyDueAmount(m);
      if (F.minDue !== '' && !isNaN(+F.minDue) && ad < +F.minDue) return false;
      if (F.maxDue !== '' && F.maxDue != null && !isNaN(+F.maxDue) && ad > +F.maxDue) return false;
    }

    // 7. Date range / year on the chosen date (next follow-up, last contact or due date)
    if (F.from || F.to || F.year) {
      const dv = filterDateOf(m);
      if (!dv) return false;
      if (F.from && dv < F.from) return false;
      if (F.to && dv > F.to) return false;
      if (F.year && String(dv).slice(0, 4) !== String(F.year)) return false;
    }

    // 8. Status
    if (F.status && F.status !== 'all' && !matchesStatus(m, F.status)) return false;

    return true;
  });
}

function filterYears() {
  const y = today.getFullYear();
  return [y + 1, y, y - 1, y - 2, y - 3, y - 4];
}

// Small removable chips for every filter that is switched on.
function filterChipsHtml() {
  const chips = [];
  const add = (label, keys) => chips.push(`<button type="button" class="filter-chip" onclick="clearF('${keys}')">${escapeHtml(label)} <b>✕</b></button>`);
  const dateName = FILTER_DATE_FIELDS[F.dateField] || FILTER_DATE_FIELDS.next;
  if (F.from || F.to) add(`${dateName}: ${F.from ? fmt(F.from) : '…'} → ${F.to ? fmt(F.to) : '…'}`, 'from,to');
  if (F.year) add(`${dateName}: year ${F.year}`, 'year');
  if (F.status && F.status !== 'all') add(`Status: ${FILTER_STATUSES[F.status] || F.status}`, 'status');
  if (F.minDue || F.maxDue) add(`Already due: ${F.minDue ? money(+F.minDue) : '0'} – ${F.maxDue ? money(+F.maxDue) : 'any'}`, 'minDue,maxDue');
  if (F.min || F.max) add(`Outstanding: ${F.min ? money(+F.min) : '0'} – ${F.max ? money(+F.max) : 'any'}`, 'min,max');
  if (F.minCount || F.maxCount) add(`Follow-ups: ${F.minCount || 0} – ${F.maxCount || 'any'}`, 'minCount,maxCount');
  if (F.followper && F.followper !== 'all' && !(currentUser && currentUser.role === 'user')) add(`Followper: ${F.followper}`, 'followper');
  if (F.master && F.master !== 'all') add(`Master: ${F.master}`, 'master');
  if (F.marka) add(`Search: ${F.marka}`, 'marka');
  if (!chips.length) return '';
  return chips.join('') + '<button type="button" class="filter-chip clear" onclick="clearFilters()">Clear all</button>';
}

function filterActiveCount() {
  return ['from', 'to', 'year', 'minDue', 'maxDue', 'min', 'max', 'minCount', 'maxCount'].filter(k => F[k]).length +
    (F.status && F.status !== 'all' ? 1 : 0) +
    (F.master && F.master !== 'all' ? 1 : 0) +
    (F.followper && F.followper !== 'all' && !(currentUser && currentUser.role === 'user') ? 1 : 0);
}

function filters(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const isUserRole = currentUser && currentUser.role === 'user';

  // The chosen master / followper stays in its list even if no party has it now,
  // so the dropdown always shows the filter that is really applied.
  const withCurrent = (list, current) => (current && current !== 'all' && !list.includes(current) ? [current, ...list] : list);
  const masters = withCurrent(allMasters(), F.master);
  const followpers = withCurrent(allFollowpers(), F.followper);

  // If already rendered, do in-place value sync without destroying active input focus
  const existingInputs = container.querySelectorAll('.filter-input');
  if (existingInputs && existingInputs.length >= 8) {
    // New masters / followpers (e.g. after the live data loads) are added to the lists.
    const refreshOptions = (k, first, values) => {
      const sel = container.querySelector(`select.filter-input[data-k="${k}"]`);
      if (!sel || document.activeElement === sel) return;
      const want = [first, ...values].join('\u0001');
      if ([...sel.options].map(o => o.value).join('\u0001') === want) return;
      sel.innerHTML = `<option value="${first}">${first === 'all' && k === 'master' ? 'All Masters' : 'All Followpers'}</option>` +
        values.map(v => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('');
    };
    refreshOptions('master', 'all', masters);
    if (!isUserRole) refreshOptions('followper', 'all', followpers);
    existingInputs.forEach(el => {
      if (document.activeElement === el) return; // do not disturb current focused input
      const k = el.dataset.k;
      if (k && F[k] !== undefined) {
        if (el.value !== F[k]) el.value = F[k];
      }
    });
    const chipsEl = container.querySelector('.filter-chips');
    if (chipsEl) chipsEl.innerHTML = filterChipsHtml();
    const countEl = container.querySelector('.filter-count');
    if (countEl) countEl.textContent = filterActiveCount() ? String(filterActiveCount()) : '';
    const toggleBtn = container.querySelector('.filter-adv-toggle-btn');
    if (toggleBtn) toggleBtn.classList.toggle('has-active', filterActiveCount() > 0);
    return;
  }

  const followperOptions = isUserRole
    ? `<option value="${escapeHtml(currentUser.followperName)}" ${F.followper === currentUser.followperName ? 'selected' : ''}>My Markas (${escapeHtml(currentUser.followperName)})</option><option value="all" ${F.followper === 'all' ? 'selected' : ''}>All Team Markas</option>`
    : `<option value="all">All Followpers</option>` + followpers.map(f => `<option value="${escapeHtml(f)}" ${F.followper === f ? 'selected' : ''}>${escapeHtml(f)}</option>`).join('');

  const opt = (value, label, current) => `<option value="${escapeHtml(String(value))}" ${String(current) === String(value) ? 'selected' : ''}>${escapeHtml(label)}</option>`;
  const num = (k, label) => `<label class="f-field"><span>${label}</span><input class="filter-input" type="number" min="0" data-k="${k}" value="${escapeHtml(String(F[k] || ''))}" oninput="setF(this)"></label>`;
  const active = filterActiveCount();
  container.innerHTML = `
    <div class="filter-mobile-search-row">
      <input class="filter-input search-input" type="text" data-k="marka" placeholder="🔍 Search Party / Marka name..." value="${escapeHtml(F.marka || '')}" oninput="setF(this)">
      <button type="button" class="filter-adv-toggle-btn ${active ? 'has-active' : ''}" onclick="toggleAdvFilters(this)">
        ⚙ Filters <span class="filter-caret">▾</span> <span class="filter-count">${active || ''}</span>
      </button>
    </div>
    <div class="filter-primary-row">
      <label class="f-field"><span>Followper</span><select class="filter-input" data-k="followper" onchange="setF(this)" ${isUserRole ? 'disabled' : ''}>${followperOptions}</select></label>
      <label class="f-field"><span>Master</span><select class="filter-input" data-k="master" onchange="setF(this)"><option value="all">All Masters</option>${masters.map(m => `<option value="${escapeHtml(m)}" ${F.master === m ? 'selected' : ''}>${escapeHtml(m)}</option>`).join('')}</select></label>
      <label class="f-field"><span>Status</span><select class="filter-input" data-k="status" onchange="setF(this)">${opt('all', 'All statuses', F.status)}${Object.keys(FILTER_STATUSES).map(k => opt(k, FILTER_STATUSES[k], F.status)).join('')}</select></label>
      <label class="f-field"><span>Date by</span><select class="filter-input" data-k="dateField" onchange="setF(this)">${Object.keys(FILTER_DATE_FIELDS).map(k => opt(k, FILTER_DATE_FIELDS[k], F.dateField || 'next')).join('')}</select></label>
      <label class="f-field"><span>From</span><input class="filter-input" type="date" data-k="from" value="${F.from || ''}" onchange="setF(this)"></label>
      <label class="f-field"><span>To</span><input class="filter-input" type="date" data-k="to" value="${F.to || ''}" onchange="setF(this)"></label>
      <label class="f-field"><span>Year</span><select class="filter-input" data-k="year" onchange="setF(this)">${opt('', 'All years', F.year)}${filterYears().map(y => opt(y, String(y), F.year)).join('')}</select></label>
    </div>
    <div class="filter-quick-row">
      <span>Quick:</span>
      <button type="button" class="filter-quick" onclick="setRange('today')">Today</button>
      <button type="button" class="filter-quick" onclick="setRange('week')">This week</button>
      <button type="button" class="filter-quick" onclick="setRange('month')">This month</button>
      <button type="button" class="filter-quick" onclick="setRange('lastmonth')">Last month</button>
      <button type="button" class="filter-quick" onclick="setRange('year')">This year</button>
    </div>
    <div class="filter-adv-panel">
      ${num('minDue', 'Already due min ₹')}${num('maxDue', 'Already due max ₹')}
      ${num('min', 'Outstanding min ₹')}${num('max', 'Outstanding max ₹')}
      ${num('minCount', 'Follow-ups min')}${num('maxCount', 'Follow-ups max')}
    </div>
    <div class="filter-chips">${filterChipsHtml()}</div>
  `;
}

// Quick date periods on the chosen date field.
function setRange(kind) {
  const d0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  let from = d0, to = d0;
  if (kind === 'week') {
    const dow = (d0.getDay() + 6) % 7;
    from = new Date(d0.getTime() - dow * 86400000);
    to = new Date(from.getTime() + 6 * 86400000);
  } else if (kind === 'month') {
    from = new Date(d0.getFullYear(), d0.getMonth(), 1);
    to = new Date(d0.getFullYear(), d0.getMonth() + 1, 0);
  } else if (kind === 'lastmonth') {
    from = new Date(d0.getFullYear(), d0.getMonth() - 1, 1);
    to = new Date(d0.getFullYear(), d0.getMonth(), 0);
  } else if (kind === 'year') {
    from = new Date(d0.getFullYear(), 0, 1);
    to = new Date(d0.getFullYear(), 11, 31);
  }
  F.from = iso(from);
  F.to = iso(to);
  F.year = '';
  if (typeof PAGINATION !== 'undefined' && PAGINATION.schedule) PAGINATION.schedule.page = 1;
  renderAll();
}
window.setRange = setRange;

// Removes one filter (chip ✕).
function clearF(keys) {
  String(keys).split(',').forEach(k => {
    if (k === 'followper') F[k] = (currentUser && currentUser.role === 'user') ? currentUser.followperName : 'all';
    else F[k] = (k === 'status' || k === 'master') ? 'all' : '';
  });
  renderAll();
}
window.clearF = clearF;

// ---------- Column header filters (Follow-up schedule) ----------
const COL_FILTERS = {
  marka: { title: 'Marka / party', keys: 'marka' },
  master: { title: 'Master', keys: 'master' },
  due: { title: 'Due date (policy)', date: 'due' },
  alreadyDue: { title: 'Already due', keys: 'minDue,maxDue' },
  outstanding: { title: 'Total outstanding', keys: 'min,max' },
  followper: { title: 'Followper', keys: 'followper' },
  followups: { title: 'Follow-ups', keys: 'minCount,maxCount' },
  next: { title: 'Next follow-up', date: 'next' },
  last: { title: 'Last contact', date: 'last' },
  status: { title: 'Status', keys: 'status' }
};

function colFilterActive(col) {
  const c = COL_FILTERS[col];
  if (!c) return false;
  if (c.date) return F.dateField === c.date && Boolean(F.from || F.to || F.year);
  return c.keys.split(',').some(k => {
    if (k === 'master' || k === 'status') return F[k] && F[k] !== 'all';
    if (k === 'followper') return F[k] && F[k] !== 'all' && !(currentUser && currentUser.role === 'user');
    return Boolean(F[k]);
  });
}

function updateColFilterIcons() {
  document.querySelectorAll('.th-filter').forEach(b => b.classList.toggle('active', colFilterActive(b.dataset.col)));
}

function colFilterBody(col) {
  const c = COL_FILTERS[col];
  const num = (k, label) => `<label><span>${label}</span><input type="number" min="0" data-k="${k}" value="${escapeHtml(String(F[k] || ''))}" oninput="setF(this)"></label>`;
  const opt = (value, label, current) => `<option value="${escapeHtml(String(value))}" ${String(current) === String(value) ? 'selected' : ''}>${escapeHtml(label)}</option>`;
  if (c.date) {
    const mine = F.dateField === c.date;
    const v = k => (mine ? F[k] || '' : '');
    return `
      <label><span>From</span><input type="date" value="${v('from')}" onchange="setColDate('${c.date}', 'from', this.value)"></label>
      <label><span>To</span><input type="date" value="${v('to')}" onchange="setColDate('${c.date}', 'to', this.value)"></label>
      <label><span>Year</span><select onchange="setColDate('${c.date}', 'year', this.value)">${opt('', 'All years', v('year'))}${filterYears().map(y => opt(y, String(y), v('year'))).join('')}</select></label>
      <div class="col-filter-quick">
        <button type="button" onclick="setColQuick('${c.date}', 'today')">Today</button>
        <button type="button" onclick="setColQuick('${c.date}', 'week')">This week</button>
        <button type="button" onclick="setColQuick('${c.date}', 'month')">This month</button>
        <button type="button" onclick="setColQuick('${c.date}', 'lastmonth')">Last month</button>
        <button type="button" onclick="setColQuick('${c.date}', 'year')">This year</button>
      </div>`;
  }
  if (col === 'marka') return `<label><span>Search</span><input type="text" data-k="marka" placeholder="Party, master or remark" value="${escapeHtml(F.marka || '')}" oninput="setF(this)"></label>`;
  if (col === 'master') return `<label><span>Master</span><select data-k="master" onchange="setF(this)">${opt('all', 'All masters', F.master)}${[...new Set([...(F.master && F.master !== 'all' ? [F.master] : []), ...allMasters()])].map(m => opt(m, m, F.master)).join('')}</select></label>`;
  if (col === 'followper') {
    const locked = currentUser && currentUser.role === 'user';
    return `<label><span>Followper</span><select data-k="followper" onchange="setF(this)" ${locked ? 'disabled' : ''}>${opt('all', 'All followpers', F.followper)}${[...new Set([...(F.followper && F.followper !== 'all' ? [F.followper] : []), ...allFollowpers()])].map(f => opt(f, f, F.followper)).join('')}</select></label>`;
  }
  if (col === 'status') return `<label><span>Status</span><select data-k="status" onchange="setF(this)">${opt('all', 'All statuses', F.status)}${Object.keys(FILTER_STATUSES).map(k => opt(k, FILTER_STATUSES[k], F.status)).join('')}</select></label>`;
  if (col === 'alreadyDue') return num('minDue', 'Min ₹') + num('maxDue', 'Max ₹');
  if (col === 'outstanding') return num('min', 'Min ₹') + num('max', 'Max ₹');
  if (col === 'followups') return num('minCount', 'Min') + num('maxCount', 'Max');
  return '';
}

function closeColFilter() {
  const pop = document.getElementById('colFilterPop');
  if (pop) pop.remove();
  document.removeEventListener('mousedown', colFilterOutside, true);
  document.removeEventListener('keydown', colFilterEsc, true);
}
window.closeColFilter = closeColFilter;

function colFilterOutside(e) {
  const pop = document.getElementById('colFilterPop');
  if (pop && !pop.contains(e.target) && !e.target.closest('.th-filter')) closeColFilter();
}

function colFilterEsc(e) {
  if (e.key === 'Escape') closeColFilter();
}

function openColFilter(ev, col) {
  ev.stopPropagation();
  ev.preventDefault();
  const already = document.getElementById('colFilterPop');
  const sameCol = already && already.dataset.col === col;
  closeColFilter();
  if (sameCol || !COL_FILTERS[col]) return;
  const btn = ev.currentTarget || ev.target;
  const rect = btn.getBoundingClientRect();
  const pop = document.createElement('div');
  pop.id = 'colFilterPop';
  pop.className = 'col-filter-pop';
  pop.dataset.col = col;
  pop.innerHTML = `
    <div class="col-filter-head"><b>${escapeHtml(COL_FILTERS[col].title)}</b><button type="button" onclick="closeColFilter()" aria-label="Close">✕</button></div>
    <div class="col-filter-body">${colFilterBody(col)}</div>
    <div class="col-filter-foot"><button type="button" class="col-clear" onclick="clearColFilter('${col}')">Clear</button><button type="button" class="col-done" onclick="closeColFilter()">Done</button></div>`;
  document.body.appendChild(pop);
  const w = pop.offsetWidth;
  pop.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, rect.left)) + 'px';
  pop.style.top = Math.min(window.innerHeight - pop.offsetHeight - 8, rect.bottom + 6) + 'px';
  const first = pop.querySelector('input, select');
  if (first) first.focus();
  document.addEventListener('mousedown', colFilterOutside, true);
  document.addEventListener('keydown', colFilterEsc, true);
}
window.openColFilter = openColFilter;

function refreshColFilter() {
  const pop = document.getElementById('colFilterPop');
  if (pop) pop.querySelector('.col-filter-body').innerHTML = colFilterBody(pop.dataset.col);
}

// A date column filter: switching to another date column starts a fresh range.
function setColDate(field, part, value) {
  if (F.dateField !== field) { F.from = ''; F.to = ''; F.year = ''; F.dateField = field; }
  F[part] = value;
  if (part === 'year' && value) { F.from = ''; F.to = ''; }
  if (part !== 'year' && value) F.year = '';
  if (typeof PAGINATION !== 'undefined' && PAGINATION.schedule) PAGINATION.schedule.page = 1;
  refreshColFilter();
  renderAll();
}
window.setColDate = setColDate;

function setColQuick(field, kind) {
  F.dateField = field;
  setRange(kind);
  refreshColFilter();
}
window.setColQuick = setColQuick;

function clearColFilter(col) {
  const c = COL_FILTERS[col];
  if (c.date) { if (F.dateField === c.date) clearF('from,to,year'); }
  else clearF(c.keys);
  closeColFilter();
}
window.clearColFilter = clearColFilter;

function toggleHeaderMore(e) {
  if (e) e.stopPropagation();
  const box = document.getElementById('headerMore');
  if (!box) return;
  const open = !box.classList.contains('open');
  box.classList.toggle('open', open);
  const btn = box.querySelector('.hdr-more-btn');
  if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
}
document.addEventListener('click', e => {
  const box = document.getElementById('headerMore');
  if (!box || !box.classList.contains('open')) return;
  // A click on a menu item runs it and closes the menu; a click outside just closes it.
  if (!e.target.closest('.hdr-more-btn')) {
    box.classList.remove('open');
    const btn = box.querySelector('.hdr-more-btn');
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }
});

function toggleAdvFilters(btn) {
  const bar = btn.closest('.filterbar');
  if (!bar) return;
  const open = !bar.classList.contains('adv-open');
  bar.classList.toggle('adv-open', open);
  btn.classList.toggle('active', open);
}

let setFDebounceTimer = null;
function setF(el) {
  F[el.dataset.k] = el.value;
  if (typeof PAGINATION !== 'undefined') {
    if (PAGINATION.schedule) PAGINATION.schedule.page = 1;
    if (PAGINATION.markas) PAGINATION.markas.page = 1;
    if (PAGINATION.gplock) PAGINATION.gplock.page = 1;
    if (PAGINATION.fms) PAGINATION.fms.page = 1;
  }

  if (el.tagName === 'INPUT' && (el.type === 'text' || el.type === 'number')) {
    clearTimeout(setFDebounceTimer);
    setFDebounceTimer = setTimeout(() => {
      renderAll();
    }, 160);
  } else {
    renderAll();
  }
}

function clearFilters() {
  F = {
    followper: (currentUser && currentUser.role === 'user') ? currentUser.followperName : 'all',
    master: 'all', marka: '', min: '', max: '', minCount: '', maxCount: '', from: '', to: '',
    dateField: F.dateField || 'next', year: '', status: 'all', minDue: '', maxDue: ''
  };
  ['filterBar', 'lockFilters', 'rokadFilters', 'analysisFilters', 'markaFilters', 'fmsFilters'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = '';
  });
  renderAll();
}

// ==========================================
// VIEWS
// ==========================================
// Pages without the full filter bar (Dashboard, FMS, Field Visits) still use the
// shared filters; this line shows which ones are on, with ✕ to remove them, and
// whose parties a user / CRR login is limited to.
function renderFilterNote(id) {
  const el = document.getElementById(id);
  if (!el) return;
  const chips = filterChipsHtml();
  let scope = '';
  if (currentUser && currentUser.role === 'user' && F.followper !== 'all') {
    scope = `Showing only ${escapeHtml(currentUser.followperName || '')}'s parties (your login).`;
  } else if (currentUser && currentUser.role === 'crr') {
    const n = (currentUser.followperName || '').toLowerCase().trim();
    const seesAll = n.includes('mahendra') || n === 'all' || (currentUser.email || '').toLowerCase().includes('mahendra');
    if (!seesAll) scope = `Showing only parties where ${escapeHtml(currentUser.followperName || '')} is the CRR (your login).`;
  }
  el.innerHTML = (scope ? `<span class="dash-filter-scope">👤 ${scope}</span>` : '') +
    (chips ? `<span class="dash-filter-label">Filters on:</span>${chips}` : '');
  el.style.display = scope || chips ? '' : 'none';
}
window.renderFilterNote = renderFilterNote;

function dashboard() {
  const dash = document.getElementById('dashboard');
  if (!dash) return;
  renderFilterNote('dashFilterNote');
  renderPaymentTicketsPanel();

  let active = filtered();
  const locks = active.filter(isLocked);
  const unassigned = active.filter(m => ownerOf(m) === 'Unassigned');
  
  let totalOut = 0;
  let alreadyDueTotal = 0;
  let upcomingDueTotal = 0;
  
  active.forEach(m => {
    totalOut += totalOutstanding(m);
    alreadyDueTotal += alreadyDueAmount(m);
    upcomingDueTotal += upcomingDueAmount(m);
  });
  
  const scheduledCount = active.filter(m => m.nextDate && days(m.nextDate) >= 0).length || active.length;
  
  let openEscalations = 0;
  active.forEach(m => {
    openEscalations += (m.escalations || []).filter(e => e.status === 'Open').length;
  });
  
  // Attention
  const att = document.getElementById('attention');
  if (att) {
    if (locks.length > 0 || unassigned.length > 0) {
      att.style.display = 'flex';
      let msg = '';
      let btn = '';
      if (locks.length > 0 && unassigned.length > 0) {
        msg = `<strong>Control alert:</strong> ${locks.length} Marka${locks.length !== 1 ? 's are' : ' is'} in GP lock; ${unassigned.length} need a Followper assignment.`;
        btn = `<button onclick="switchView('gplock')">Review GP lock →</button>`;
      } else if (locks.length > 0) {
        msg = `<strong>Control alert:</strong> ${locks.length} Marka${locks.length !== 1 ? 's are' : ' is'} under GP lock (billing & dispatch suspended).`;
        btn = `<button onclick="switchView('gplock')">Review GP lock →</button>`;
      } else {
        msg = `<strong>Control alert:</strong> ${unassigned.length} Marka${unassigned.length !== 1 ? 's need' : ' needs'} a Followper assignment.`;
        btn = `<button onclick="switchView('markas')">Assign Followpers →</button>`;
      }
      att.innerHTML = `<span>⚠️</span> <div>${msg}</div> ${btn}`;
    } else {
      att.style.display = 'none';
      att.innerHTML = '';
    }
  }
  
  // Metrics
  document.getElementById('metrics').innerHTML = [
    ['TOTAL OUTSTANDING', money(totalOut), `${active.length.toLocaleString('en-IN')} active Marka profiles`, ''],
    ['ALREADY DUE (POLICY)', money(alreadyDueTotal), `Due as of today (${money(upcomingDueTotal)} upcoming)`, alreadyDueTotal ? 'bad' : ''],
    ['SCHEDULED FOLLOW-UPS', scheduledCount.toLocaleString('en-IN'), 'Ascending next-date order', ''],
    ['HELP & ESCALATIONS', openEscalations.toLocaleString('en-IN'), 'Open tickets & complaints', openEscalations ? 'bad' : '']
  ].map(x => `
    <div class="metric" onclick="${x[0] === 'HELP & ESCALATIONS' ? "switchView('helpTickets')" : ''}" style="${x[0] === 'HELP & ESCALATIONS' ? 'cursor:pointer;' : ''}">
      <div class="metric-top"><span>${x[0]}</span><span class="${x[3]}">${x[3] ? '●' : ''}</span></div>
      <strong>${x[1]}</strong>
      <small>${x[2]}</small>
    </div>
  `).join('');
  
  // Priority List
  const priority = active.slice().sort((a, b) => new Date(a.nextDate || '9999-12-31') - new Date(b.nextDate || '9999-12-31')).slice(0, 6);
  
  document.getElementById('priorityList').innerHTML = priority.length ? priority.map(m => {
    const d = days(m.nextDate);
    const dotColor = d > 0 ? 'red' : d === 0 ? 'orange' : 'green';
    const dueAmt = alreadyDueAmount(m);
    return `
      <div class="queue-item">
        <span class="due-dot ${dotColor}"></span>
        <div>
          <b>${escapeHtml(partyLabel(m))} · ${escapeHtml(m.master)}</b>
          <small>Due (Policy): ${fmt(oldestDueDate(m))} · ${escapeHtml(ownerOf(m))} · ${followUpCount(m)} follow-ups</small>
        </div>
        <div>
          <span class="queue-amount">${money(totalOutstanding(m))}${dueAmt > 0 ? ' <small style="color:#c44d48;">(Due: ' + money(dueAmt) + ')</small>' : ''}</span>
          <button class="tiny-btn" onclick="openFollowup('${m.id}')">Update</button>
        </div>
      </div>
    `;
  }).join('') : '<p class="modal-copy">No priority cases match active filters.</p>';
  
  // Risk bars
  const dueToday = active.filter(m => m.nextDate && days(m.nextDate) === 0).length;
  const overdue1to19 = active.filter(m => m.nextDate && days(m.nextDate) > 0 && days(m.nextDate) <= 19).length;
  
  const r = [
    ['Due today', dueToday, '#78b39b'],
    ['1–19 days overdue', overdue1to19, '#e9bf64'],
    ['GP locked (19+)', locks.length, '#d85a54']
  ];
  document.getElementById('riskList').innerHTML = r.map(x => `
    <div class="age-row">
      <span>${x[0]}</span>
      <div><i style="background:${x[2]};width:${Math.min(100, Math.round(x[1] / Math.max(1, active.length) * 250))}%"></i></div>
      <strong>${x[1]}</strong>
    </div>
  `).join('');
  
  // Score List
  const scores = {};
  active.forEach(m => {
    const owner = ownerOf(m);
    if (!scores[owner]) scores[owner] = { actions: 0, ptp: 0, overdue: 0, balance: 0 };
    scores[owner].balance += totalOutstanding(m);
    (m.history || []).forEach(h => {
      if (h.type === 'followup') scores[owner].actions++;
      if (h.status === 'Promise to Pay') scores[owner].ptp++;
    });
    if (m.nextDate && days(m.nextDate) > 0) scores[owner].overdue++;
  });
  
  const scoreArr = Object.keys(scores).map(k => ({
    name: k,
    ...scores[k],
    score: (scores[k].actions * 10) + (scores[k].ptp * 6) - (scores[k].overdue * 4)
  })).sort((a, b) => b.score - a.score).slice(0, 5);
  
  document.getElementById('scoreList').innerHTML = scoreArr.length ? scoreArr.map(s => `
    <div class="ptp">
      <div class="ptp-date">${s.score}<br>PTS</div>
      <div>
        <b>${escapeHtml(s.name)}</b>
        <small>${s.actions} actions · ${s.ptp} PTP · ${s.overdue} overdue</small>
      </div>
      <span>${money(s.balance)}</span>
    </div>
  `).join('') : '<p class="modal-copy">No activity logged yet.</p>';
  
  // Activity List
  let allHist = [];
  active.forEach(m => {
    (m.history || []).forEach(h => {
      allHist.push({ ...h, marka: partyLabel(m) });
    });
  });
  allHist.sort((a, b) => new Date(b.date) - new Date(a.date));
  
  document.getElementById('activityList').innerHTML = allHist.slice(0, 5).map(h => {
    const icon = h.type === 'payment' ? '₹' : (h.status === 'Claim Matter' || h.status === 'WhatsApp Complaint' || h.status === 'Claim / Complaint') ? '⚠' : (h.status === 'Escalated' || h.status === 'Help Ticket') ? '↗' : '✓';
    return `
      <div class="timeline">
        <span class="time-icon">${icon}</span>
        <div>
          <b>${escapeHtml(h.marka)} · ${escapeHtml(h.status || h.type)}</b>
          <p>${escapeHtml(h.remark || 'No remark entered.')}</p>
        </div>
        <time>${fmt(h.date)}</time>
      </div>
    `;
  }).join('') || '<p class="modal-copy">No follow-up conversations logged.</p>';
}

// ==========================================
// PAGINATION & MOBILE PERFORMANCE ENGINE
// ==========================================
const PAGINATION = {
  schedule: { page: 1, pageSize: 25 },
  markas: { page: 1, pageSize: 25 },
  gplock: { page: 1, pageSize: 25 },
  fms: { page: 1, pageSize: 25 }
};

function renderPaginationControls(containerId, totalItems, stateKey, onPageChangeCallbackName) {
  const container = document.getElementById(containerId);
  if (!container) return;
  const state = PAGINATION[stateKey];
  if (!state) return;

  if (totalItems <= 0) {
    container.innerHTML = '';
    return;
  }

  const isAll = state.pageSize === 'all';
  const effectiveSize = isAll ? totalItems : state.pageSize;
  const totalPages = isAll ? 1 : Math.ceil(totalItems / effectiveSize);
  if (!isAll && state.page > totalPages) state.page = Math.max(1, totalPages);

  const startItem = isAll ? 1 : (state.page - 1) * effectiveSize + 1;
  const endItem = isAll ? totalItems : Math.min(totalItems, state.page * effectiveSize);

  container.innerHTML = `
    <div class="pagination-info">
      Showing <b>${startItem.toLocaleString('en-IN')}–${endItem.toLocaleString('en-IN')}</b> of <b>${totalItems.toLocaleString('en-IN')}</b>
    </div>
    <div class="pagination-actions">
      <button class="pag-btn" ${state.page <= 1 || isAll ? 'disabled' : ''} onclick="${onPageChangeCallbackName}(${state.page - 1})">‹ Prev</button>
      <span class="pag-page-label">Page ${isAll ? 1 : state.page} of ${totalPages}</span>
      <button class="pag-btn" ${state.page >= totalPages || isAll ? 'disabled' : ''} onclick="${onPageChangeCallbackName}(${state.page + 1})">Next ›</button>
      <select class="pag-select" onchange="changePageSize('${stateKey}', this.value)">
        <option value="25" ${state.pageSize === 25 ? 'selected' : ''}>25 / page</option>
        <option value="50" ${state.pageSize === 50 ? 'selected' : ''}>50 / page</option>
        <option value="100" ${state.pageSize === 100 ? 'selected' : ''}>100 / page</option>
        <option value="all" ${isAll ? 'selected' : ''}>Show All</option>
      </select>
    </div>
  `;
}

function changePageSize(stateKey, newSize) {
  PAGINATION[stateKey].pageSize = newSize === 'all' ? 'all' : parseInt(newSize, 10);
  PAGINATION[stateKey].page = 1;
  if (stateKey === 'schedule') schedule();
  else if (stateKey === 'markas') markaView();
  else if (stateKey === 'gplock') locks();
  else if (stateKey === 'fms') fmsView();
}

function changeSchedulePage(newPage) {
  PAGINATION.schedule.page = Math.max(1, newPage);
  schedule();
  const el = document.getElementById('schedule');
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function changeMarkaPage(newPage) {
  PAGINATION.markas.page = Math.max(1, newPage);
  markaView();
  const el = document.getElementById('markas');
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function changeFmsPage(newPage) {
  PAGINATION.fms.page = Math.max(1, newPage);
  fmsView();
  const el = document.getElementById('fms');
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
window.changeFmsPage = changeFmsPage;

function changeLockPage(newPage) {
  PAGINATION.gplock.page = Math.max(1, newPage);
  locks();
  const el = document.getElementById('gplock');
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function filterBillModalRows(query) {
  const q = (query || '').toLowerCase().trim();
  const rows = document.querySelectorAll('#billTable tr');
  rows.forEach(r => {
    if (!q) {
      r.style.display = '';
    } else {
      const txt = r.textContent.toLowerCase();
      r.style.display = txt.includes(q) ? '' : 'none';
    }
  });
}

// ---- Row "⋯ More" menu: one main button stays on the row, the rest open here ----
const ROW_ACTIONS = {
  followup: { icon: '📞', label: 'Update Follow-up', color: '#087454', run: id => openFollowup(id) },
  bills: { icon: '📄', label: 'Bills', color: '#2563eb', run: id => openBillDetails(id) },
  payments: { icon: '₹', label: 'Payments', color: '#0f766e', run: id => openPaymentHistory(id) },
  history: { icon: '🕘', label: 'History', color: '#7c3aed', run: id => openHistory(id) },
  health: { icon: '🩺', label: 'Health', color: '#db2777', run: id => openPartyHealth(id) },
  hod: { icon: '⚖️', label: 'HOD Action', color: '#b91c1c', run: id => openSalesHodModal(id) },
  reassignTicket: { icon: '🔁', label: 'Reassign', color: '#2563eb', run: id => openReassignTicketModal(id) },
  escDetails: { icon: '👁️', label: 'Details', color: '#d97706', run: (markaId, escId) => openEscalationDetails(markaId, escId) }
};

// items: [[actionName, ...args]], e.g. [['history', 'm_12']]. Unknown or empty entries are skipped.
function rowMoreButton(items) {
  const list = (items || []).filter(x => x && ROW_ACTIONS[x[0]] && x[1] != null && x[1] !== '');
  if (!list.length) return '';
  return `<button type="button" class="row-action row-more-btn" data-more="${escapeHtml(JSON.stringify(list))}" onclick="openRowMore(event, this)" aria-haspopup="menu" aria-expanded="false" title="More actions">⋯ <span class="row-more-label">More</span></button>`;
}

// The usual party buttons: Bills, Payments, History, Health.
function partyMoreButton(id, extra) {
  return rowMoreButton([...(extra || []), ['bills', id], ['payments', id], ['history', id], ['health', id]]);
}

function closeRowMore() {
  const menu = document.getElementById('rowMoreMenu');
  if (menu) menu.remove();
  document.querySelectorAll('.row-more-btn[aria-expanded="true"]').forEach(b => {
    b.setAttribute('aria-expanded', 'false');
    b.classList.remove('open');
  });
}

function openRowMore(event, btn) {
  if (event) event.stopPropagation();
  const wasOpen = btn.getAttribute('aria-expanded') === 'true';
  closeRowMore();
  if (wasOpen) return;
  let entries = [];
  try { entries = JSON.parse(btn.dataset.more || '[]'); } catch (e) { entries = []; }
  const menu = document.createElement('div');
  menu.id = 'rowMoreMenu';
  menu.className = 'row-more-menu';
  menu.setAttribute('role', 'menu');
  entries.forEach(([name, ...args]) => {
    const a = ROW_ACTIONS[name];
    if (!a) return;
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'row-more-item';
    item.setAttribute('role', 'menuitem');
    item.style.setProperty('--more-color', a.color);
    item.innerHTML = `<span class="row-more-icon">${a.icon}</span><span>${escapeHtml(a.label)}</span>`;
    item.onclick = e => { e.stopPropagation(); closeRowMore(); a.run(...args); };
    menu.appendChild(item);
  });
  document.body.appendChild(menu);
  btn.setAttribute('aria-expanded', 'true');
  btn.classList.add('open');
  // Fixed position next to the button, kept inside the screen.
  const r = btn.getBoundingClientRect();
  const w = menu.offsetWidth, h = menu.offsetHeight;
  let left = Math.min(r.right - w, window.innerWidth - w - 8);
  left = Math.max(8, left);
  let top = r.bottom + 6;
  if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 6);
  menu.style.left = left + 'px';
  menu.style.top = top + 'px';
}
document.addEventListener('click', e => {
  if (!e.target.closest('#rowMoreMenu')) closeRowMore();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeRowMore(); });
window.addEventListener('scroll', closeRowMore, true);
window.addEventListener('resize', closeRowMore);

// ---- Page dashboards: a "Dashboard" toggle at the top of a page ----
function moduleDashOpen(page) {
  try { return localStorage.getItem('collectiq_dash_' + page) === '1'; } catch (e) { return false; }
}

function toggleModuleDash(page) {
  const open = !moduleDashOpen(page);
  try { localStorage.setItem('collectiq_dash_' + page, open ? '1' : '0'); } catch (e) { /* view still toggles */ }
  renderAll();
}

function renderModuleDash(page, build) {
  const box = document.getElementById(page + 'Dash');
  const btn = document.getElementById(page + 'DashBtn');
  if (!box) return;
  const open = moduleDashOpen(page);
  if (btn) {
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    btn.classList.toggle('open', open);
  }
  box.hidden = !open;
  if (open) box.innerHTML = build();
}

function dashCard({ tone, icon, label, value, sub, onclick }) {
  const click = onclick ? ` onclick="${onclick}" role="button" tabindex="0"` : '';
  return `<div class="mdash-card tone-${tone}${onclick ? ' is-link' : ''}"${click}>
    <div class="mdash-top"><span class="mdash-icon">${icon}</span><span class="mdash-label">${label}</span></div>
    <strong>${value}</strong>
    <small>${sub || ''}</small>
  </div>`;
}

const dashNum = v => (Number(v) || 0).toLocaleString('en-IN');

function dashGrid(cards, foot) {
  return `<div class="mdash-grid cols-${Math.min(cards.length, 6)}">${cards.map(dashCard).join('')}</div>${foot ? `<div class="mdash-foot">${foot}</div>` : ''}`;
}

function scheduleTabClick(name) {
  const t = document.querySelector(`.tab[data-filter="${name}"]`);
  if (t) t.click();
}

function scheduleDashHtml(active, tabOf) {
  const s = ModuleSummary.scheduleSummary(active.map(m => ({
    tab: tabOf.get(m),
    nextDate: nextOf(m),
    alreadyDue: alreadyDueAmount(m),
    outstanding: totalOutstanding(m),
    history: m.history
  })), iso(today));
  // Parties that paid in full today are no longer on the list; their work and money still count.
  s.doneToday = ModuleSummary.scheduleSummary(filtered(markas).filter(m => !m.casePpl).map(m => ({ history: m.history })), iso(today)).doneToday;
  const n = v => Number(v).toLocaleString('en-IN');
  return `<div class="mdash-grid">
    ${dashCard({ tone: 'amber', icon: '📞', label: 'Due today', value: n(s.dueToday.count), sub: `parties · due ${money(s.dueToday.amount)}`, onclick: "openScheduleDetail('due')" })}
    ${dashCard({ tone: 'red', icon: '⏰', label: 'Overdue', value: n(s.overdue.count), sub: `parties · due ${money(s.overdue.amount)}`, onclick: "openScheduleDetail('overdue')" })}
    ${dashCard({ tone: 'blue', icon: '📅', label: 'Next 7 days', value: n(s.next7.count), sub: `parties · ${money(s.next7.amount)}`, onclick: "openScheduleDetail('next7')" })}
    ${dashCard({ tone: 'green', icon: '✅', label: 'Done today', value: n(s.doneToday.entries), sub: `entries · ${n(s.doneToday.parties)} parties`, onclick: "openScheduleDetail('done')" })}
    ${dashCard({ tone: 'purple', icon: '🤝', label: 'Promises today', value: n(s.doneToday.ptp.count), sub: !s.doneToday.ptp.count ? 'no promises yet' : s.doneToday.ptp.amount ? money(s.doneToday.ptp.amount) : 'amount not entered', onclick: "openScheduleDetail('promises')" })}
    ${dashCard({ tone: 'teal', icon: '💰', label: 'Collected today', value: money(s.doneToday.paid.amount), sub: `${n(s.doneToday.paid.count)} payments`, onclick: "openScheduleDetail('payments')" })}
  </div>
  <div class="mdash-foot">Total ${n(s.parties)} parties · Already due ${money(s.alreadyDue)} · Outstanding ${money(s.outstanding)}</div>`;
}

// Pop-up behind each Follow-up schedule dashboard card: the parties or today's
// entries that card counts (same rules, ModuleSummary.scheduleDetails).
// Display only — nothing here saves or changes data.
const SCHED_DETAIL = { kind: '', q: '' };
const SCHED_DETAIL_META = {
  due: { key: 'dueToday', title: 'Due today', eyebrow: 'PARTIES WITH FOLLOW-UP DUE TODAY', tab: 'due', type: 'party' },
  overdue: { key: 'overdue', title: 'Overdue', eyebrow: 'FOLLOW-UP DATE HAS PASSED', tab: 'overdue', type: 'party' },
  next7: { key: 'next7', title: 'Next 7 days', eyebrow: 'NEXT FOLLOW-UP IN THE COMING 7 DAYS', tab: 'upcoming', type: 'party' },
  done: { key: 'done', title: 'Done today', eyebrow: "TODAY'S FOLLOW-UP AND PAYMENT ENTRIES", type: 'entry' },
  promises: { key: 'promises', title: 'Promises today', eyebrow: 'PROMISE TO PAY TAKEN TODAY', type: 'entry' },
  payments: { key: 'payments', title: 'Collected today', eyebrow: 'PAYMENTS RECORDED TODAY', type: 'entry' }
};

function scheduleDetailData() {
  const t = iso(today);
  const parties = ModuleSummary.scheduleDetails(filtered().filter(m => !m.casePpl).map(m => ({
    id: m.id, m, tab: followupTabOf(m), nextDate: nextOf(m), alreadyDue: alreadyDueAmount(m), outstanding: totalOutstanding(m)
  })), t);
  // Today's work also counts parties that paid in full today (same as the card).
  const work = ModuleSummary.scheduleDetails(filtered(markas).filter(m => !m.casePpl).map(m => ({ id: m.id, m, history: m.history })), t);
  return { dueToday: parties.dueToday, overdue: parties.overdue, next7: parties.next7, done: work.done, promises: work.promises, payments: work.payments };
}

function openScheduleDetail(kind) {
  if (!SCHED_DETAIL_META[kind]) return;
  SCHED_DETAIL.kind = kind;
  SCHED_DETAIL.q = '';
  const meta = SCHED_DETAIL_META[kind];
  document.getElementById('dashDetailEyebrow').textContent = meta.eyebrow;
  document.getElementById('dashDetailTitle').textContent = meta.title;
  const search = document.getElementById('dashDetailSearch');
  if (search) search.value = '';
  const foot = document.getElementById('dashDetailFoot');
  if (foot) {
    foot.innerHTML = (meta.tab ? `<button type="button" class="btn secondary" onclick="closeModal('dashDetailModal'); scheduleTabClick('${meta.tab}')">Show in table (${meta.tab === 'upcoming' ? 'Upcoming' : meta.title} tab)</button>` : '') +
      `<button type="button" class="btn" onclick="closeModal('dashDetailModal')">Close</button>`;
  }
  renderScheduleDetail();
  openModal('dashDetailModal');
}

function renderScheduleDetail() {
  const meta = SCHED_DETAIL_META[SCHED_DETAIL.kind];
  const wrap = document.getElementById('dashDetailList');
  const totalEl = document.getElementById('dashDetailTotal');
  if (!meta || !wrap) return;
  const all = scheduleDetailData()[meta.key];
  const partyOf = x => (x.entry ? x.row.m : x.m) || {};
  const q = (SCHED_DETAIL.q || '').toLowerCase().trim();
  const list = !q ? all.slice() : all.filter(x => {
    const m = partyOf(x), h = x.entry || {};
    return [partyLabel(m), m.master, ownerOf(m), h.followper, h.remark, h.status, h.mode, h.ref].join(' ').toLowerCase().includes(q);
  });
  const n = v => Number(v || 0).toLocaleString('en-IN');
  const sum = (arr, f) => arr.reduce((s, x) => s + (Number(f(x)) || 0), 0);
  const partyBtn = m => `<button type="button" class="dd-party" data-id="${escapeHtml(String(m.id || ''))}" onclick="openHistory(this.dataset.id)" title="Open history">${escapeHtml(partyLabel(m) || '—')}</button>`;
  const by = h => escapeHtml(h.followper || (h.via || (h.paymentId ? 'Daily payment upload' : '—')));
  const when = h => { const s = String(h.date || ''); return s.length > 10 ? escapeHtml(s.slice(11, 16)) : ''; };
  const remark = h => `<td class="dd-remark">${escapeHtml(h.remark || '')}</td>`;

  let total = '', head = '', rows = '';
  if (meta.type === 'party') {
    if (SCHED_DETAIL.kind === 'next7') list.sort((a, b) => String(a.nextDate || '').localeCompare(String(b.nextDate || '')));
    else list.sort((a, b) => (Number(b.alreadyDue) || 0) - (Number(a.alreadyDue) || 0));
    total = `${n(list.length)} parties · Already due ${money(sum(list, x => x.alreadyDue))} · Outstanding ${money(sum(list, x => x.outstanding))}`;
    head = '<th>Party</th><th>Master</th><th>Followper</th><th>Next follow-up</th><th class="num">Already due</th><th class="num">Outstanding</th>';
    rows = list.map(x => `<tr><td>${partyBtn(x.m)}</td><td>${escapeHtml(x.m.master || '—')}</td><td>${escapeHtml(ownerOf(x.m) || '—')}</td><td>${x.nextDate ? fmt(x.nextDate) : '—'}</td><td class="num">${money(x.alreadyDue || 0)}</td><td class="num">${money(x.outstanding || 0)}</td></tr>`).join('');
  } else {
    list.sort((a, b) => String(b.entry.date || '').localeCompare(String(a.entry.date || '')));
    if (SCHED_DETAIL.kind === 'promises') {
      const noAmt = list.filter(x => !(Number(x.entry.expected) > 0)).length;
      total = `${n(list.length)} promises · ${money(sum(list, x => x.entry.expected))}${noAmt ? ` · ${n(noAmt)} without amount` : ''}`;
      head = '<th>Party</th><th>Taken by</th><th>Mode</th><th>Pay by</th><th class="num">Amount</th><th>Remark</th>';
      rows = list.map(x => { const h = x.entry; return `<tr><td>${partyBtn(x.row.m)}</td><td>${by(h)}</td><td>${escapeHtml(h.mode || '—')}</td><td>${h.promise ? fmt(h.promise) : '—'}</td><td class="num">${Number(h.expected) > 0 ? money(h.expected) : '<span class="dd-muted">not entered</span>'}</td>${remark(h)}</tr>`; }).join('');
    } else if (SCHED_DETAIL.kind === 'payments') {
      const uploaded = list.filter(x => !x.entry.followper && !x.entry.via && x.entry.paymentId).length;
      const fromDecent = list.filter(x => x.entry.via === 'Decent sync').length;
      total = `${n(list.length)} payment entries · ${money(sum(list, x => x.entry.amount))}${uploaded ? ` · ${n(uploaded)} from Daily payment upload` : ''}${fromDecent ? ` · ${n(fromDecent)} from Decent sync` : ''}`;
      head = '<th>Party</th><th>Recorded by</th><th>Status</th><th>Cheque / UTR</th><th class="num">Amount</th><th>Remark</th>';
      rows = list.map(x => { const h = x.entry; return `<tr><td>${partyBtn(x.row.m)}</td><td>${by(h)}</td><td>${escapeHtml(h.status || '—')}</td><td>${escapeHtml(h.ref || '—')}</td><td class="num">${money(h.amount || 0)}</td>${remark(h)}</tr>`; }).join('');
    } else {
      const pays = list.filter(x => x.entry.type === 'payment').length;
      const ptp = list.filter(x => x.entry.type !== 'payment' && x.entry.status === 'Promise to Pay').length;
      const parties = new Set(list.map(x => x.id)).size;
      total = `${n(list.length)} entries · ${n(parties)} parties — ${n(list.length - pays - ptp)} follow-ups, ${n(ptp)} promises, ${n(pays)} payments`;
      head = '<th>Time</th><th>Party</th><th>By</th><th>Entry</th><th>Mode</th><th class="num">Amount</th><th>Remark</th>';
      rows = list.map(x => { const h = x.entry; const amt = h.type === 'payment' ? money(h.amount || 0) : Number(h.expected) > 0 ? money(h.expected) : ''; return `<tr><td>${when(h)}</td><td>${partyBtn(x.row.m)}</td><td>${by(h)}</td><td>${escapeHtml(h.type === 'payment' ? 'Payment · ' + (h.status || '') : (h.status || 'Follow-up'))}</td><td>${escapeHtml(h.mode || '—')}</td><td class="num">${amt}</td>${remark(h)}</tr>`; }).join('');
    }
  }
  if (totalEl) totalEl.textContent = q ? `Search: ${total}` : total;
  wrap.innerHTML = list.length
    ? `<table class="dd-table"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>`
    : `<div class="dd-empty">${all.length ? 'No match for this search.' : 'Nothing here today.'}</div>`;
  // Column names on each cell, so phones can show every row as a small card.
  const heads = [...wrap.querySelectorAll('thead th')].map(th => th.textContent);
  wrap.querySelectorAll('tbody tr').forEach(tr => [...tr.children].forEach((td, i) => { td.dataset.label = heads[i] || ''; }));
}
window.openScheduleDetail = openScheduleDetail;
window.renderScheduleDetail = renderScheduleDetail;

function schedule() {
  const container = document.getElementById('schedule');
  if (!container) return;
  
  filters('filterBar');
  // Parties in Case / PPL are not followed up; they are listed in their own tab.
  const active = filtered().filter(m => !m.casePpl);
  
  // Each party sits in exactly one tab, so Overdue + Due today + Upcoming = All.
  const tabOf = new Map(active.map(m => [m, followupTabOf(m)]));
  const inTab = t => active.filter(m => tabOf.get(m) === t);
  const allCount = active.length;
  const dueCount = inTab('due').length;
  const overdueCount = inTab('overdue').length;
  const upcomingCount = inTab('upcoming').length;
  
  const tabAll = document.querySelector('.tab[data-filter="all"]');
  if (tabAll) tabAll.innerHTML = `All <span>${allCount}</span>`;
  const tabDue = document.querySelector('.tab[data-filter="due"]');
  if (tabDue) tabDue.innerHTML = `Due today <span>${dueCount}</span>`;
  const tabOverdue = document.querySelector('.tab[data-filter="overdue"]');
  if (tabOverdue) tabOverdue.innerHTML = `Overdue <span>${overdueCount}</span>`;
  const tabUpcoming = document.querySelector('.tab[data-filter="upcoming"]');
  if (tabUpcoming) tabUpcoming.innerHTML = `Upcoming <span>${upcomingCount}</span>`;
  
  renderModuleDash('schedule', () => scheduleDashHtml(active, tabOf));

  let list = active;
  if (tab === 'due' || tab === 'overdue' || tab === 'upcoming') list = inTab(tab);

  const { col, dir } = SORTS.schedule;
  const nx = new Map(list.map(m => [m, nextOf(m)]));
  list.sort((a, b) => {
    let va, vb;
    if (col === 'marka') { va = a.marka; vb = b.marka; }
    else if (col === 'master') { va = a.master; vb = b.master; }
    else if (col === 'oldestDue') { va = oldestDueDate(a); vb = oldestDueDate(b); }
    else if (col === 'alreadyDue') { va = alreadyDueAmount(a); vb = alreadyDueAmount(b); }
    else if (col === 'balance') { va = totalOutstanding(a); vb = totalOutstanding(b); }
    else if (col === 'owner') { va = ownerOf(a); vb = ownerOf(b); }
    else if (col === 'count') { va = followUpCount(a); vb = followUpCount(b); }
    else if (col === 'nextDate') { va = nx.get(a) || '9999-12-31'; vb = nx.get(b) || '9999-12-31'; }
    else if (col === 'lastDate') { va = a.lastDate || ''; vb = b.lastDate || ''; }
    else if (col === 'status') {
      const getStatusRank = m => { const n = nx.get(m); return isLocked(m) ? 0 : !n ? 4 : days(n) > 0 ? 1 : days(n) === 0 ? 2 : 3; };
      va = getStatusRank(a); vb = getStatusRank(b);
    } else {
      va = a.marka; vb = b.marka;
    }
    return compareVal(va, vb, dir);
  });
  
  updateSortIcons('schedule');
  const totalCount = list.length;
  document.getElementById('scheduleSummary').textContent = `${totalCount.toLocaleString('en-IN')} cases · sorted by ${col} (${dir})`;
  
  let pageList = list;
  if (PAGINATION.schedule.pageSize !== 'all') {
    const start = (PAGINATION.schedule.page - 1) * PAGINATION.schedule.pageSize;
    pageList = list.slice(start, start + PAGINATION.schedule.pageSize);
  }
  
  document.getElementById('scheduleTable').innerHTML = pageList.length ? pageList.map(m => {
    const locked = isLocked(m);
    const next = nextOf(m);
    const d = days(next);
    const oldest = oldestDueDate(m);
    let badge;
    const out = totalOutstanding(m);
    if (out < 0) {
      badge = `<span class="status advance" style="background:#e8f4ef; color:#087454; font-weight:800; border:1px solid #c0e7d5;">ADVANCE (${money(Math.abs(out))})</span>`;
    } else if (locked) {
      badge = `<span class="status overdue" style="background:#faeceb; color:#c44d48; font-weight:800; border:1px solid #f5c6cb;">⊘ GP LOCKED (${days(oldest)}d)</span>`;
    } else if (!next) {
      badge = '<span class="status closed">CLOSED</span>';
    } else if (d > 0) {
      badge = `<span class="status overdue">OVERDUE (${d}d)</span>`;
    } else if (d === 0) {
      badge = `<span class="status active" style="background:#fff3cd; color:#856404; font-weight:800;">DUE TODAY</span>`;
    } else {
      badge = `<span class="status active">UPCOMING</span>`;
    }
    const due = alreadyDueAmount(m);
    const balDisplay = out < 0 ? `<b style="color:#087454;">-${money(Math.abs(out))} (Adv)</b>` : money(out);
    return `
      <tr class="case-row">
        <td class="col-marka">
          <div class="m-card-top-header">
            <div>
              <span class="case-name">${partyNameHtml(m)}</span>
              <span onclick="openBillDetails('${m.id}')" class="bills-pill" title="Click to view all ${(m.bills||[]).length} bills">📄 ${(m.bills||[]).length} Bills ▾</span>
              ${erpTags(m)}
            </div>
            <div class="m-card-badge-mobile">${badge}</div>
          </div>
          ${(() => {
            const openTicket = (helpTickets || []).find(t => ticketIsFor(t, m) && (t.status || 'Open').toLowerCase() !== 'resolved');
            if (!openTicket) return '';
            return `
              <div style="margin-top:4px;">
                <span class="status overdue" style="background:#fef2f2;color:#991b1b;border:1px solid #fecaca;font-size:10.5px;font-weight:700;padding:2px 7px;border-radius:4px;cursor:pointer;display:inline-flex;align-items:center;gap:4px;" onclick="openResolveTicketModal('${openTicket.id}')" title="Click to view / act on Help Ticket">
                  🆘 Help Ticket: ${escapeHtml(openTicket.subject || 'Assistance Needed')} <span style="font-weight:500;color:#7f1d1d;">(To: ${escapeHtml(openTicket.assignedHelper || 'Helper')})</span>
                </span>
              </div>
            `;
          })()}
        </td>
        <td class="col-master" data-label="Master"><span class="m-val">${escapeHtml(m.master)}</span></td>
        <td class="col-oldest" data-label="Policy Due Date"><span class="m-val">${fmt(oldestDueDate(m))}</span></td>
        <td class="money col-due ${due > 0 ? 'is-overdue' : ''}" data-label="Already Due"><span class="m-val">${money(due)}</span></td>
        <td class="money col-balance" data-label="Total Outstanding"><span class="m-val">${balDisplay}</span></td>
        <td class="col-owner" data-label="Followper"><span class="m-val">${escapeHtml(ownerOf(m))}</span></td>
        <td class="col-count hide-on-mobile" data-label="Follow-ups"><span class="m-val">${followUpCount(m)}</span></td>
        <td class="col-next" data-label="Next Follow-up"><span class="m-val font-bold">${fmt(next)}</span></td>
        <td class="col-last hide-on-mobile" data-label="Last Contact"><span class="m-val">${fmt(m.lastDate)}</span></td>
        <td class="col-status hide-on-mobile">${badge}</td>
        <td class="col-actions">
          <div class="m-card-actions-grid has-more">
            <button onclick="openFollowup('${m.id}')" class="row-action btn-update-primary" style="background:#087454;color:#fff;font-weight:800;">Update Follow-up</button>
            ${partyMoreButton(m.id)}
          </div>
        </td>
      </tr>
    `;
  }).join('') : '<tr><td colspan="11" style="text-align:center;color:#788882;padding:24px;">No cases match these filters.</td></tr>';
  renderPaginationControls('schedulePagination', totalCount, 'schedule', 'changeSchedulePage');
  updateColFilterIcons();
}

// Case / PPL: parties whose follow-ups were stopped from Update Follow-up.
function casePplView() {
  const tbody = document.getElementById('casePplTable');
  if (!tbody) return;
  const list = filtered().filter(m => m.casePpl)
    .sort((a, b) => String(b.casePpl.date || '').localeCompare(String(a.casePpl.date || '')));
  renderModuleDash('casePpl', () => {
    const s = ModuleSummary.casePplSummary(list.map(m => ({ outstanding: totalOutstanding(m), movedDate: m.casePpl.date, history: m.history })), iso(today));
    s.paidToday = ModuleSummary.casePplSummary(filtered(markas).filter(m => m.casePpl).map(m => ({ history: m.history })), iso(today)).paidToday;
    return dashGrid([
      { tone: 'purple', icon: '📁', label: 'Case / PPL parties', value: dashNum(s.parties.count), sub: money(s.parties.amount) },
      { tone: 'amber', icon: '🆕', label: 'Moved today', value: dashNum(s.movedToday), sub: 'parties moved today' },
      { tone: 'blue', icon: '📅', label: 'Moved this month', value: dashNum(s.movedThisMonth), sub: 'parties this month' },
      { tone: 'teal', icon: '💰', label: 'Collected today', value: money(s.paidToday.amount), sub: `${dashNum(s.paidToday.count)} payments` }
    ]);
  });
  const metricsEl = document.getElementById('casePplMetrics');
  if (metricsEl) {
    const amt = list.reduce((s, m) => s + totalOutstanding(m), 0);
    metricsEl.innerHTML = [
      ['CASE / PPL PARTIES', list.length.toLocaleString('en-IN'), 'Follow-ups stopped'],
      ['OUTSTANDING IN CASE / PPL', money(amt), 'Not on the follow-up schedule']
    ].map(x => `
      <div class="metric">
        <div class="metric-top"><span>${x[0]}</span></div>
        <strong>${x[1]}</strong>
        <small>${x[2]}</small>
      </div>
    `).join('');
  }
  tbody.innerHTML = list.length ? list.map(m => `
    <tr class="case-row">
      <td class="col-marka">
        <span class="case-name">${partyNameHtml(m)}</span>
        <span class="case-sub">${escapeHtml(m.master || '')}</span>
      </td>
      <td class="col-oldest" data-label="First Due Date"><span class="m-val">${fmt(oldestDueDate(m))}</span></td>
      <td class="money col-balance" data-label="Outstanding"><span class="m-val font-bold">${money(totalOutstanding(m))}</span></td>
      <td class="col-owner" data-label="Followper"><span class="m-val">${escapeHtml(ownerOf(m))}</span></td>
      <td data-label="Moved On"><span class="m-val">${fmt(m.casePpl.date)}<br><small style="color:#788882;">by ${escapeHtml(m.casePpl.by || '')}</small></span></td>
      <td data-label="Remark"><span class="m-val">${escapeHtml(m.casePpl.remark || '—')}</span></td>
      <td class="col-actions">
        <div class="m-card-actions-grid has-more">
          <button onclick="resumeCaseFollowup('${m.id}')" class="row-action btn-update-primary">Resume follow-up</button>
          ${partyMoreButton(m.id)}
        </div>
      </td>
    </tr>
  `).join('') : '<tr><td colspan="7" style="text-align:center;color:#788882;padding:24px;">No parties in Case / PPL.</td></tr>';
}

// Puts a Case / PPL party back on the follow-up schedule.
function resumeCaseFollowup(id) {
  const m = markas.find(x => String(x.id) === String(id));
  if (!m || !m.casePpl) return;
  const suggested = FollowupActions.autoNextDate(oldestDueDate(m), iso(today), 1);
  const next = window.prompt(`Resume follow-ups for ${m.marka}?\nNext follow-up date (YYYY-MM-DD):`, suggested);
  if (next == null) return;
  const r = FollowupActions.resumeCaseFollowup(m, {
    date: iso(today),
    by: (currentUser && currentUser.followperName) || ownerOf(m) || 'Admin',
    nextDate: String(next).trim()
  });
  if (r.error) return toast(r.error);
  save();
  saveMarkaCloud(m);
  renderAll();
  toast(`✓ ${m.marka} is back on the follow-up schedule. Next follow-up ${fmt(m.nextDate)}.`);
}
window.resumeCaseFollowup = resumeCaseFollowup;

function locks() {
  const container = document.getElementById('gplock');
  if (!container) return;
  
  filters('lockFilters');
  const lockedList = filtered().filter(isLocked);
  const { col, dir } = SORTS.gplock;
  
  lockedList.sort((a, b) => {
    let va, vb;
    if (col === 'marka') { va = a.marka; vb = b.marka; }
    else if (col === 'oldest') { va = oldestDueDate(a); vb = oldestDueDate(b); }
    else if (col === 'lockDate') { va = addDaysToIso(oldestDueDate(a), 19); vb = addDaysToIso(oldestDueDate(b), 19); }
    else if (col === 'days') { va = days(oldestDueDate(a)); vb = days(oldestDueDate(b)); }
    else if (col === 'balance') { va = totalOutstanding(a); vb = totalOutstanding(b); }
    else if (col === 'owner') { va = ownerOf(a); vb = ownerOf(b); }
    else if (col === 'lastDate') { va = a.lastDate || ''; vb = b.lastDate || ''; }
    else { va = days(oldestDueDate(a)); vb = days(oldestDueDate(b)); }
    return compareVal(va, vb, dir);
  });
  
  updateSortIcons('gplock');

  renderModuleDash('gplock', () => {
    const s = ModuleSummary.gplockSummary(filtered().filter(m => !m.casePpl || isLocked(m)).map(m => {
      const oldest = oldestDueDate(m);
      return {
        locked: !!isLocked(m),
        lockDate: oldest ? addDaysToIso(oldest, 19) : '',
        outstanding: totalOutstanding(m),
        hod: !!(m.salesHodAction && m.salesHodAction.action),
        history: m.history
      };
    }), iso(today));
    return dashGrid([
      { tone: 'red', icon: '🔒', label: 'GP locked', value: dashNum(s.locked.count), sub: money(s.locked.amount) },
      { tone: 'amber', icon: '⚠️', label: 'Locking in 7 days', value: dashNum(s.soon.count), sub: `act now · ${money(s.soon.amount)}` },
      { tone: 'purple', icon: '⚖️', label: 'HOD action pending', value: dashNum(s.hodPending), sub: 'locked, no HOD directive' },
      { tone: 'blue', icon: '📞', label: 'Contacted today', value: dashNum(s.talkedToday), sub: 'locked parties contacted' },
      { tone: 'teal', icon: '💰', label: 'Collected today', value: money(s.paidToday.amount), sub: `${dashNum(s.paidToday.count)} payments from locked` }
    ]);
  });

  const metricsEl = document.getElementById('lockMetrics');
  if (metricsEl) {
    const totalLockedAmt = lockedList.reduce((s, m) => s + totalOutstanding(m), 0);
    const hodActionCount = lockedList.filter(m => m.salesHodAction && m.salesHodAction.action).length;
    const maxOverdue = lockedList.reduce((max, m) => Math.max(max, days(oldestDueDate(m))), 0);
    metricsEl.innerHTML = [
      ['GP LOCKED CASES (19+ DAYS)', lockedList.length.toLocaleString('en-IN'), 'Billing & dispatch suspended'],
      ['LOCKED OUTSTANDING', money(totalLockedAmt), 'Immediate recovery required'],
      ['MAX OVERDUE DAYS', `${maxOverdue} Days`, 'From oldest unpaid invoice'],
      ['SALES HOD DIRECTIVES', `${hodActionCount} Updated`, 'Legal & recovery actions initiated']
    ].map(x => `
      <div class="metric">
        <div class="metric-top"><span>${x[0]}</span></div>
        <strong>${x[1]}</strong>
        <small>${x[2]}</small>
      </div>
    `).join('');
  }
  
  const tbody = document.getElementById('lockTable');
  if (tbody) {
    const totalLockCount = lockedList.length;
    let pageList = lockedList;
    if (PAGINATION.gplock.pageSize !== 'all') {
      const start = (PAGINATION.gplock.page - 1) * PAGINATION.gplock.pageSize;
      pageList = lockedList.slice(start, start + PAGINATION.gplock.pageSize);
    }
    tbody.innerHTML = pageList.length ? pageList.map(m => {
      const oldest = oldestDueDate(m);
      const gpLockDate = addDaysToIso(oldest, 19);
      const daysLocked = Math.max(1, days(gpLockDate));
      const totalOverdueDays = days(oldest);
      const hod = m.salesHodAction;
      let hodBadge = hod ? `
        <div style="background:#fff8f4; border:1px solid #fed7c3; border-radius:6px; padding:4px 8px; font-size:11px;">
          <b style="color:#b45309; display:block;">⚠️ ${escapeHtml(hod.action)}</b>
          <small style="color:#6d827a; font-size:10px;">${escapeHtml(hod.remark || '')} · <b>${fmt(hod.date)}</b></small>
        </div>
      ` : '<span style="color:#9ab0a6; font-size:11px;">निर्णय प्रतीक्षारत (Pending HOD)</span>';

      return `
        <tr class="case-row">
          <td class="col-marka">
            <div class="m-card-top-header">
              <div>
                <span class="case-name">${partyNameHtml(m)}</span>
                <span class="case-sub">${escapeHtml(m.master)}</span>
              </div>
              <span class="status overdue" style="font-weight:800;">${totalOverdueDays}D OVERDUE</span>
            </div>
          </td>
          <td class="col-oldest" data-label="First Due Date"><span class="m-val">${fmt(oldest)}</span></td>
          <td class="col-lockdate" data-label="GP Lock Date"><span class="m-val" style="color:#991b1b; font-weight:800;">${fmt(gpLockDate)} (${daysLocked}d ago)</span></td>
          <td class="col-days hide-on-mobile" data-label="Overdue Days"><span class="m-val" style="color:#991b1b; font-weight:800;">${totalOverdueDays} days</span></td>
          <td class="money col-balance" data-label="Total Outstanding"><span class="m-val" style="font-size:15px; font-weight:800; color:#b91c1c;">${money(totalOutstanding(m))}</span></td>
          <td class="col-owner" data-label="Followper"><span class="m-val">${escapeHtml(ownerOf(m))}</span></td>
          <td class="col-hod" data-label="HOD Directive" style="max-width:100%;"><div class="m-val">${hodBadge}</div></td>
          <td class="col-last hide-on-mobile" data-label="Last Contact"><span class="m-val">${fmt(m.lastDate)}</span></td>
          <td class="col-actions">
            <div class="m-card-actions-grid has-more">
              <button onclick="openPayment('${m.id}')" class="row-action btn-update-primary" style="background:#087454; color:#fff; font-weight:700;">+ Clear Payment ₹</button>
              ${partyMoreButton(m.id, [['hod', m.id]])}
            </div>
          </td>
        </tr>
      `;
    }).join('') : '<tr><td colspan="9" style="text-align:center;color:#788882;padding:24px;">No Marka is currently in GP lock.</td></tr>';
  }
}

function openSalesHodModal(markaId) {
  const m = markas.find(x => x.id === markaId);
  if (!m) return toast('Marka not found.');

  const oldest = oldestDueDate(m);
  const gpLockDate = addDaysToIso(oldest, 19);
  const daysLocked = Math.max(1, days(gpLockDate));
  const totalOverdueDays = days(oldest);

  document.getElementById('salesHodMarkaId').value = markaId;
  document.getElementById('salesHodDate').value = iso(today);
  document.getElementById('salesHodBy').value = (currentUser ? currentUser.followperName : 'Sales HOD') || 'Sales HOD';
  document.getElementById('salesHodPartyInfo').innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center;">
      <h3 style="margin:0; font-size:15px; color:#991b1b;">⊘ GP LOCKED · ${escapeHtml(partyLabel(m))} · ${escapeHtml(m.master)}</h3>
      <span class="status overdue" style="font-weight:800;">${totalOverdueDays} DAYS OVERDUE</span>
    </div>
    <div style="margin-top:8px; font-size:12px; color:#495d56; display:grid; grid-template-columns:1fr 1fr; gap:6px; background:#fff; padding:8px; border-radius:4px; border:1px solid #fed7c3;">
      <span>First Invoice Due: <b>${fmt(oldest)}</b></span>
      <span>GP Lock Date: <b style="color:#b91c1c;">${fmt(gpLockDate)} (${daysLocked}d in lock)</b></span>
      <span>Total Outstanding: <b style="color:#087454;">${money(totalOutstanding(m))}</b></span>
      <span>Assigned Doer: <b>${escapeHtml(ownerOf(m))}</b></span>
    </div>
  `;

  if (m.salesHodAction) {
    document.getElementById('salesHodActionSelect').value = m.salesHodAction.action || 'पेमेंट वाले से फॉलोअप लेना है';
    document.getElementById('salesHodRemark').value = m.salesHodAction.remark || '';
  } else {
    document.getElementById('salesHodActionSelect').value = 'पेमेंट वाले से फॉलोअप लेना है';
    document.getElementById('salesHodRemark').value = '';
  }

  openModal('salesHodModal');
}
window.openSalesHodModal = openSalesHodModal;

async function saveSalesHodAction(e) {
  e.preventDefault();
  const markaId = document.getElementById('salesHodMarkaId').value;
  const m = markas.find(x => x.id === markaId);
  if (!m) return toast('Marka not found.');

  const actionDate = document.getElementById('salesHodDate').value;
  const decisionBy = document.getElementById('salesHodBy').value;
  const action = document.getElementById('salesHodActionSelect').value;
  const remark = document.getElementById('salesHodRemark').value.trim();

  if (!action) return toast('Please select an action.');
  if (!remark) return toast('Please enter action remarks / details.');

  m.salesHodAction = {
    action,
    date: actionDate,
    remark,
    setBy: decisionBy
  };

  if (!m.history) m.history = [];
  m.history.push({
    type: 'followup',
    date: actionDate,
    followper: decisionBy,
    status: 'Sales HOD Action',
    remark: `[Sales HOD Directive: ${action}] ${remark}`
  });

  save();
  saveMarkaCloud(m);
  closeModal('salesHodModal');
  renderAll();
  toast(`✓ Sales HOD Action (${action}) saved successfully!`);
}
window.saveSalesHodAction = saveSalesHodAction;

function rokad() {
  const container = document.getElementById('rokad');
  if (!container) return;

  filters('rokadFilters');
  
  const from = F.from;
  const to = F.to;
  let filteredPayments = payments.slice();
  if (from) filteredPayments = filteredPayments.filter(p => p.date >= from);
  if (to) filteredPayments = filteredPayments.filter(p => p.date <= to);
  if (F.marka) filteredPayments = filteredPayments.filter(p => (p.marka || '').toLowerCase().includes(F.marka.toLowerCase()));
  if (F.followper && F.followper !== 'all') {
    const fOwner = F.followper.toLowerCase().trim();
    filteredPayments = filteredPayments.filter(p => {
      const m = PartyCheck.partyOfPayment(p, markas);
      return m && (ownerOf(m) || '').toLowerCase().trim() === fOwner;
    });
  }
  if (F.master && F.master !== 'all') {
    const fMaster = F.master.toLowerCase().trim();
    filteredPayments = filteredPayments.filter(p => {
      const m = PartyCheck.partyOfPayment(p, markas);
      return m && (m.master || '').toLowerCase().trim() === fMaster;
    });
  }
  if (F.min !== '' && !isNaN(+F.min)) {
    filteredPayments = filteredPayments.filter(p => (p.amount || 0) >= +F.min);
  }
  if (F.max !== '' && !isNaN(+F.max)) {
    filteredPayments = filteredPayments.filter(p => (p.amount || 0) <= +F.max);
  }

  const todayIso = iso(today);
  const todayReceived = payments.filter(p => p.date === todayIso).reduce((s, p) => s + (p.amount || 0), 0);
  const totalFiltered = filteredPayments.reduce((s, p) => s + (p.amount || 0), 0);
  const totalAllocations = filteredPayments.reduce((s, p) => s + (p.allocations || []).length, 0);

  const metricsEl = document.getElementById('rokadMetrics');
  if (metricsEl) {
    metricsEl.innerHTML = [
      ["TODAY'S COLLECTIONS", money(todayReceived), 'Cash / Bank / UPI received today'],
      ['FILTERED RECEIPTS', money(totalFiltered), `${filteredPayments.length} transactions recorded`],
      ['INVOICES SETTLED', totalAllocations.toLocaleString('en-IN'), 'Bill allocations applied'],
      ['TOTAL ROKAD POSTINGS', payments.length.toLocaleString('en-IN'), 'Lifetime collection records']
    ].map(x => `
      <div class="metric">
        <div class="metric-top"><span>${x[0]}</span></div>
        <strong>${x[1]}</strong>
        <small>${x[2]}</small>
      </div>
    `).join('');
  }

  const tbody = document.getElementById('rokadTable');
  if (tbody) {
    tbody.innerHTML = filteredPayments.length ? filteredPayments.slice().reverse().map(p => {
      const isSettled = (p.allocations || []).every(a => a.settled);
      const allocText = (p.allocations || []).map(a => `Bill #${a.billId}: ${money(a.amount)}${a.settled ? ' ✓' : ''}`).join(', ') || 'General Allocation';
      const receiptBtn = p.receiptImage ? `
        <button onclick="openReceiptViewer('${escapeHtml(p.ref || 'Receipt')}', '${p.receiptImage}')" class="row-action" style="background:#edf7f2; color:#087454; border:1px solid #c0e7d5; padding:2px 6px; font-size:10px; margin-left:6px;">🖼️ Receipt</button>
      ` : '';

      return `
        <tr>
          <td>
            <b style="font-family:'DM Mono', monospace;">${escapeHtml(p.ref || '—')}</b>
            ${receiptBtn}
          </td>
          <td>${fmt(p.date)}</td>
          <td><span style="background:#e8f4ef; color:#087454; padding:2px 6px; border-radius:4px; font-weight:700; font-size:11px; text-transform:uppercase;">${escapeHtml(p.mode || 'cheque')}</span></td>
          <td class="money"><b>${money(p.amount)}</b></td>
          <td>
            <span class="case-name">${escapeHtml(p.marka || '—')}</span>
            <small style="display:block; color:#6d827a; font-size:11px;">${escapeHtml(allocText)}</small>
          </td>
          <td><span class="status ${isSettled ? 'closed' : 'active'}">${isSettled ? 'SETTLED ✓' : 'PART ◐'}</span></td>
        </tr>
      `;
    }).join('') : '<tr><td colspan="6" style="text-align:center;color:#788882;padding:24px;">No payment receipts recorded in Daily Rokad.</td></tr>';
  }
}
window.rokad = rokad;

// Re-draws a filter row without throwing the cursor out of the box being typed in.
function redrawKeepingFocus(el, html) {
  if (!el) return;
  const active = document.activeElement;
  const fields = () => [...el.querySelectorAll('input, select, textarea')];
  const idx = active && el.contains(active) ? fields().indexOf(active) : -1;
  let start = null, end = null;
  if (idx !== -1) { try { start = active.selectionStart; end = active.selectionEnd; } catch (e) { /* not a text box */ } }
  el.innerHTML = html;
  const again = idx !== -1 ? fields()[idx] : null;
  if (!again) return;
  again.focus();
  try { if (start != null) again.setSelectionRange(start, end); } catch (e) { /* not a text box */ }
}

function fmsView() {
  const container = document.getElementById('fms');
  if (!container) return;

  const curRole = (F.fmsRole || 'all').trim();
  const curStep = (F.fmsStep || 'all').trim();
  const curStatus = (F.fmsStatus || 'all').trim();

  // Search + "Filters" button; Role / Step / Status open on click (same as the other pages).
  const fmsActive = [curRole, curStep, curStatus].filter(v => v !== 'all').length;
  const fmsChips = [
    curRole !== 'all' ? ['Role: ' + curRole, "F.fmsRole = 'all'"] : null,
    curStep !== 'all' ? ['Step: ' + curStep, "F.fmsStep = 'all'"] : null,
    curStatus !== 'all' ? ['Status: ' + ({ Pending: 'Pending & Overdue', DoneOnTime: 'Done On-Time', DoneDelayed: 'Done Delayed' }[curStatus] || curStatus), "F.fmsStatus = 'all'"] : null
  ].filter(Boolean);
  redrawKeepingFocus(document.getElementById('fmsFilters'), `
    <div class="filter-mobile-search-row">
      <input type="text" class="filter-input search-input" placeholder="🔍 Search Party / Marka name..." value="${escapeHtml(F.marka || '')}" oninput="F.marka = this.value; PAGINATION.fms.page = 1; fmsView();">
      <button type="button" class="filter-adv-toggle-btn ${fmsActive ? 'has-active' : ''}" onclick="toggleAdvFilters(this)">
        ⚙ Filters <span class="filter-caret">▾</span> <span class="filter-count">${fmsActive || ''}</span>
      </button>
      <button id="fmsBulkBtn" onclick="openBulkFmsModal()" class="btn primary" style="padding:6px 14px; font-size:12px; font-weight:700; display:none; margin-left:auto;">✓ Mark Selected Done (0)</button>
    </div>
    <div class="filter-primary-row">
      <label class="f-field"><span>Responsible role</span>
        <select class="filter-input" onchange="F.fmsRole = this.value; PAGINATION.fms.page = 1; fmsView();">
          <option value="all" ${curRole === 'all' ? 'selected' : ''}>All Roles</option>
          <option value="Account Team" ${curRole === 'Account Team' ? 'selected' : ''}>Account Team</option>
          <option value="Process Coordinator (PC)" ${curRole === 'Process Coordinator (PC)' || curRole === 'Process Coordinator' || curRole === 'PC' ? 'selected' : ''}>Process Coordinator (PC)</option>
          <option value="Master" ${curRole === 'Master' ? 'selected' : ''}>Master</option>
        </select>
      </label>
      <label class="f-field"><span>Milestone step</span>
        <select class="filter-input" onchange="F.fmsStep = this.value; PAGINATION.fms.page = 1; fmsView();">
          <option value="all" ${curStep === 'all' ? 'selected' : ''}>All Milestone Steps</option>
          <option value="FMS-1" ${curStep === 'FMS-1' ? 'selected' : ''}>FMS-1: Account Update (Due + 2d)</option>
          <option value="FMS-2" ${curStep === 'FMS-2' ? 'selected' : ''}>FMS-2: Master Intimation (Due + 5d)</option>
          <option value="FMS-3" ${curStep === 'FMS-3' ? 'selected' : ''}>FMS-3: Master Sign (Due + 14d)</option>
          <option value="FMS-4" ${curStep === 'FMS-4' ? 'selected' : ''}>FMS-4: Sales HOD Escalation (Due + 15d)</option>
        </select>
      </label>
      <label class="f-field"><span>Status</span>
        <select class="filter-input" onchange="F.fmsStatus = this.value; PAGINATION.fms.page = 1; fmsView();">
          <option value="all" ${curStatus === 'all' ? 'selected' : ''}>All Statuses</option>
          <option value="Pending" ${curStatus === 'Pending' ? 'selected' : ''}>Pending &amp; Overdue</option>
          <option value="DoneOnTime" ${curStatus === 'DoneOnTime' ? 'selected' : ''}>Done On-Time (1.0 pt)</option>
          <option value="DoneDelayed" ${curStatus === 'DoneDelayed' ? 'selected' : ''}>Done Delayed (0.5 pt)</option>
        </select>
      </label>
    </div>
    <div class="filter-chips">${fmsChips.map(([label, reset]) => `<button type="button" class="filter-chip" onclick="${reset}; PAGINATION.fms.page = 1; fmsView();">${escapeHtml(label)} <b>✕</b></button>`).join('')}</div>
    <div id="fmsFilterNote" class="dash-filter-note" style="display:none;"></div>
  `);
  renderFilterNote('fmsFilterNote');

  // Gather all FMS tasks across active markas
  const activeList = filtered(activeMarkas());
  let allTasks = [];
  let totalTasksCount = 0;
  let onTimeCount = 0;
  let delayedCount = 0;
  let pendingCount = 0;

  activeList.forEach(m => {
    const tasks = getFmsTasks(m);
    tasks.forEach(t => {
      // Filter check
      if (curRole !== 'all' && t.role !== curRole) return;
      if (curStep !== 'all' && t.code !== curStep) return;
      if (curStatus === 'Pending' && t.isDone) return;
      // Same rule as the counts below: full score = on time, anything less = delayed.
      if (curStatus === 'DoneOnTime' && (!t.isDone || !(t.score >= 1))) return;
      if (curStatus === 'DoneDelayed' && (!t.isDone || t.score >= 1)) return;

      totalTasksCount++;
      if (t.isDone) {
        if (t.score >= 1) onTimeCount++;
        else delayedCount++;
      } else {
        pendingCount++;
      }

      allTasks.push({
        ...t,
        markaId: m.id,
        markaName: m.marka,
        masterName: m.master,
        totalBalance: totalOutstanding(m)
      });
    });
  });

  // Overall boxes (all milestones on screen). The on-time share is out of the
  // tasks already done; tasks not done yet are neither on time nor late.
  const doneCount = onTimeCount + delayedCount;
  const fmsOverall = [
    ['TOTAL FMS MILESTONES', totalTasksCount.toLocaleString('en-IN'), 'Filtered collection milestones'],
    ['ON-TIME DONE (1.0 PT)', onTimeCount.toLocaleString('en-IN'), `${doneCount ? Math.round((onTimeCount / doneCount) * 100) : 0}% of done tasks were on time`],
    ['DELAYED DONE (0.5 PT)', delayedCount.toLocaleString('en-IN'), 'Completed past planned date'],
    ['PENDING / OVERDUE', pendingCount.toLocaleString('en-IN'), 'Immediate action required']
  ].map(x => `
    <div class="metric">
      <div class="metric-top"><span>${x[0]}</span></div>
      <strong>${x[1]}</strong>
      <small>${x[2]}</small>
    </div>
  `).join('');

  renderModuleDash('fms', () => {
    const s = ModuleSummary.fmsSummary(allTasks, iso(today));
    return dashGrid([
      { tone: 'amber', icon: '📌', label: 'Tasks today', value: dashNum(s.today), sub: 'planned for today' },
      { tone: 'red', icon: '⏰', label: 'Overdue tasks', value: dashNum(s.late), sub: 'planned date passed' },
      { tone: 'blue', icon: '📅', label: 'Next 7 days', value: dashNum(s.next7), sub: 'tasks coming up' },
      { tone: 'green', icon: '✅', label: 'Done today', value: dashNum(s.doneToday), sub: 'tasks marked done today' },
      { tone: 'purple', icon: '⭐', label: 'On-time rate', value: `${s.onTime.pct}%`, sub: `${dashNum(s.onTime.onTime)} of ${dashNum(s.onTime.done)} done tasks` }
    ]) + `<div class="mdash-sub">Overall</div><div class="metrics mini mdash-overall">${fmsOverall}</div>`;
  });

  // Sorting
  const { col, dir } = SORTS.fms || { col: 'plannedDate', dir: 'asc' };
  allTasks.sort((a, b) => {
    let va = a[col] || '', vb = b[col] || '';
    if (col === 'marka') { va = a.markaName; vb = b.markaName; }
    else if (col === 'balance') { va = a.totalBalance; vb = b.totalBalance; }
    else if (col === 'taskCode') { va = a.code; vb = b.code; }
    return compareVal(va, vb, dir);
  });

  updateSortIcons('fms');

  // Render Table
  const tbody = document.getElementById('fmsTable');
  if (!tbody) return;

  // Render one page at a time: all milestones at once (1,700+ rows) froze phones.
  let pageTasks = allTasks;
  if (PAGINATION.fms.pageSize !== 'all') {
    const totalPages = Math.max(1, Math.ceil(allTasks.length / PAGINATION.fms.pageSize));
    if (PAGINATION.fms.page > totalPages) PAGINATION.fms.page = totalPages;
    const start = (PAGINATION.fms.page - 1) * PAGINATION.fms.pageSize;
    pageTasks = allTasks.slice(start, start + PAGINATION.fms.pageSize);
  }

  tbody.innerHTML = pageTasks.length ? pageTasks.map(t => {
    let statusBadge;
    if (t.isDone) {
      statusBadge = t.score === 1.0
        ? '<span class="fms-badge b-ontime">ON TIME</span>'
        : '<span class="fms-badge b-delayed">DELAYED</span>';
    } else if (t.status === 'Overdue') {
      statusBadge = '<span class="fms-badge b-late">OVERDUE</span>';
    } else {
      statusBadge = '<span class="fms-badge b-pending">PENDING</span>';
    }
    // The person's name only when it adds something to the role ("Account Team" twice says nothing).
    const who = String(t.responsibleName || '').trim();
    const showWho = who && who.toLowerCase() !== String(t.role || '').trim().toLowerCase();
    const scoreClass = t.score === 1.0 ? 's-full' : t.score === 0.5 ? 's-half' : 's-none';

    return `
      <tr class="fms-row${t.isDone ? ' is-done' : ''}">
        <td class="fms-check">
          ${!t.isDone
            ? `<input type="checkbox" class="fms-select-item" data-marka="${t.markaId}" data-code="${t.code}" onchange="updateFmsBulkButton()" aria-label="Select this task">`
            : '<span class="fms-tick" title="Done">✓</span>'}
        </td>
        <td class="fms-party">
          <span class="case-name">${escapeHtml(t.markaName)}</span>
          <span class="case-sub">${escapeHtml(t.masterName)}</span>
        </td>
        <td class="fms-nowrap">${fmt(t.dueDate)}</td>
        <td class="money fms-nowrap"><b>${money(t.totalBalance)}</b></td>
        <td class="fms-task" title="${escapeHtml(t.desc)}">
          <span class="fms-code">${t.code}</span><span class="fms-task-name">${escapeHtml(t.name)}</span>
          <small class="fms-desc">${escapeHtml(t.desc)}</small>
        </td>
        <td class="fms-who"><b>${escapeHtml(t.role)}</b>${showWho ? `<small>${escapeHtml(who)}</small>` : ''}</td>
        <td class="fms-when"><b>${fmt(t.plannedDate)}</b><small>Due + ${t.offset}d</small></td>
        <td class="fms-when">${t.actualDate ? `<b>${fmt(t.actualDate)}</b><small>by ${escapeHtml(t.completedBy || 'Admin')}</small>` : '<span class="fms-dash">—</span>'}</td>
        <td class="fms-delay${t.delay > 0 ? ' is-late' : ''}">${t.delay > 0 ? `+${t.delay}d` : '0d'}</td>
        <td class="fms-score ${scoreClass}">${t.score > 0 ? t.score.toFixed(1) : '—'}</td>
        <td class="fms-nowrap">${statusBadge}</td>
        <td>
          <div class="row-actions-inline">
          ${t.isDone
            ? `<button onclick="openFmsModal('${t.markaId}', '${t.code}')" class="row-action fms-act-view" title="View or edit this done task">✎ View / Edit</button>`
            : `<button onclick="openFmsModal('${t.markaId}', '${t.code}')" class="row-action fms-act-done" title="Mark this task done">✓ Done</button>`}
          ${partyMoreButton(t.markaId)}
          </div>
        </td>
      </tr>
    `;
  }).join('') : '<tr><td colspan="12" style="text-align:center;color:#788882;padding:24px;">No FMS milestone tasks found.</td></tr>';
  renderPaginationControls('fmsPagination', allTasks.length, 'fms', 'changeFmsPage');
}

function toggleAllFmsSelect(masterCheckbox) {
  const isChecked = masterCheckbox.checked;
  document.querySelectorAll('.fms-select-item').forEach(cb => cb.checked = isChecked);
  updateFmsBulkButton();
}
window.toggleAllFmsSelect = toggleAllFmsSelect;

function updateFmsBulkButton() {
  const checked = document.querySelectorAll('.fms-select-item:checked');
  const btn = document.getElementById('fmsBulkBtn');
  if (btn) {
    btn.style.display = checked.length > 0 ? 'inline-flex' : 'none';
    btn.textContent = `✓ Mark Selected Done (${checked.length})`;
  }
  const selectAllCb = document.getElementById('fmsSelectAll');
  const allCbs = document.querySelectorAll('.fms-select-item');
  if (selectAllCb && allCbs.length > 0) {
    selectAllCb.checked = checked.length === allCbs.length;
  }
}
window.updateFmsBulkButton = updateFmsBulkButton;

function openBulkFmsModal() {
  const checked = document.querySelectorAll('.fms-select-item:checked');
  if (!checked.length) return toast('No milestone tasks selected.');
  
  document.getElementById('bulkFmsCount').textContent = checked.length;
  document.getElementById('bulkFmsDate').value = iso(today);
  document.getElementById('bulkFmsCompletedBy').value = (currentUser ? currentUser.followperName : 'Admin') || 'Admin';
  document.getElementById('bulkFmsRemark').value = '';
  openModal('bulkFmsModal');
}
window.openBulkFmsModal = openBulkFmsModal;

async function saveBulkFmsDone(e) {
  e.preventDefault();
  const checked = document.querySelectorAll('.fms-select-item:checked');
  if (!checked.length) return toast('No milestone tasks selected.');

  const actualDate = document.getElementById('bulkFmsDate').value;
  const completedBy = document.getElementById('bulkFmsCompletedBy').value.trim() || 'Admin';
  const remark = document.getElementById('bulkFmsRemark').value.trim();

  if (!remark) return toast('Please enter completion remark.');

  let count = 0;
  checked.forEach(cb => {
    const m = markas.find(x => x.id === cb.dataset.marka);
    if (!m) return;
    const r = FollowupActions.completeFmsTask(m, cb.dataset.code, {
      baseDueDate: oldestDueDate(m), actualDate, completedBy, remark, now: Date.now(), allowRedo: true
    });
    if (!r.error) count++;
  });

  save();
  checked.forEach(cb => {
    const m = markas.find(x => x.id === cb.dataset.marka);
    if (m) saveMarkaCloud(m);
  });
  closeModal('bulkFmsModal');
  renderAll();
  toast(`✓ Successfully marked ${count} FMS milestone tasks as Done!`);
}
window.saveBulkFmsDone = saveBulkFmsDone;

function openFmsModal(markaId, taskCode) {
  const m = markas.find(x => x.id === markaId);
  if (!m) return toast('Marka not found.');
  const tasks = getFmsTasks(m);
  const t = tasks.find(x => x.code === taskCode);
  if (!t) return toast('Milestone task not found.');

  document.getElementById('fmsMarkaId').value = markaId;
  document.getElementById('fmsTaskCode').value = taskCode;
  document.getElementById('fmsDueDate').value = t.dueDate;
  document.getElementById('fmsOffsetDays').value = t.offset;
  document.getElementById('fmsPlannedDate').value = t.plannedDate;
  document.getElementById('fmsActualDate').value = t.actualDate || iso(today);
  document.getElementById('fmsResponsibleRole').value = `${t.role} (${t.responsibleName})`;
  document.getElementById('fmsCompletedBy').value = t.completedBy || (window.currentUser ? (window.currentUser.followperName || window.currentUser.email) : 'Admin');
  document.getElementById('fmsRemark').value = t.remark || '';

  document.getElementById('fmsModalTitle').textContent = `Complete ${t.code} · ${escapeHtml(partyLabel(m))} · ${escapeHtml(m.master)}`;
  document.getElementById('fmsTaskInfo').innerHTML = `
    <div style="font-weight:700; color:#182e25; font-size:13px;"><span style="color:#087454; font-family:'DM Mono', monospace; margin-right:6px;">${t.code}</span>${escapeHtml(t.name)}</div>
    <div style="color:#495d56; font-size:11px; margin-top:2px;">${escapeHtml(t.desc)}</div>
    <div style="display:flex; justify-content:space-between; margin-top:6px; font-size:11px; color:#6d827a;">
      <span>Invoice Due Date: <b>${fmt(t.dueDate)}</b></span>
      <span>Target (Due + ${t.offset}d): <b>${fmt(t.plannedDate)}</b></span>
      <span>Total Due: <b style="color:#087454;">${money(t.totalBalance || totalOutstanding(m))}</b></span>
    </div>
  `;

  updateFmsScorePreview();
  openModal('fmsModal');
}
window.openFmsModal = openFmsModal;

function updateFmsScorePreview() {
  const pDate = document.getElementById('fmsPlannedDate').value;
  const aDate = document.getElementById('fmsActualDate').value;
  const previewEl = document.getElementById('fmsScorePreview');
  if (!previewEl || !pDate || !aDate) return;

  const isDelayed = aDate > pDate;
  if (isDelayed) {
    const delayDays = Math.max(1, days(pDate) - days(aDate));
    previewEl.style.background = '#fef3eb';
    previewEl.style.color = '#b45309';
    previewEl.style.border = '1px solid #fed7aa';
    previewEl.innerHTML = `⚠️ Score: <b>0.5 points</b> (Delayed completion by ${delayDays} day${delayDays > 1 ? 's' : ''})`;
  } else {
    previewEl.style.background = '#edf7f2';
    previewEl.style.color = '#087454';
    previewEl.style.border = '1px solid #c0e7d5';
    previewEl.innerHTML = `✓ Score: <b>1.0 point</b> (On-Time completion adhering to planned date)`;
  }
}
window.updateFmsScorePreview = updateFmsScorePreview;

async function saveFmsTask(e) {
  e.preventDefault();
  const markaId = document.getElementById('fmsMarkaId').value;
  const taskCode = document.getElementById('fmsTaskCode').value;
  const dueDate = document.getElementById('fmsDueDate').value;
  const actualDate = document.getElementById('fmsActualDate').value;
  const completedBy = document.getElementById('fmsCompletedBy').value.trim() || 'Admin';
  const remark = document.getElementById('fmsRemark').value.trim();

  const m = markas.find(x => x.id === markaId);
  if (!m) return toast('Marka not found.');
  const r = FollowupActions.completeFmsTask(m, taskCode, {
    baseDueDate: dueDate, actualDate, completedBy, remark, now: Date.now(), allowRedo: true
  });
  if (r.error) return toast(r.error);
  const score = r.task.score;

  save();
  saveMarkaCloud(m);
  closeModal('fmsModal');
  renderAll();
  toast(`✓ ${taskCode} marked done (${score} pt).`);
}
window.saveFmsTask = saveFmsTask;

function analysis() {
  const container = document.getElementById('analysis');
  if (!container) return;
  
  filters('analysisFilters');
  const list = filtered();
  
  let actions = 0, ptps = 0, locks = 0, escs = 0;
  let totalFmsCompleted = 0, totalFmsOnTime = 0, totalFmsDelayed = 0;
  
  const ownerStats = {};
  const fmsStepStats = {
    'FMS-1': { name: 'FMS-1: Account Update (Due+2d)', role: 'Account Team', onTime: 0, delayed: 0, pending: 0 },
    'FMS-2': { name: 'FMS-2: Master Intimate (Due+5d)', role: 'Process Coordinator (PC)', onTime: 0, delayed: 0, pending: 0 },
    'FMS-3': { name: 'FMS-3: Master Sign (Due+14d)', role: 'Master', onTime: 0, delayed: 0, pending: 0 },
    'FMS-4': { name: 'FMS-4: Sales HOD Escalation (Due+15d)', role: 'Process Coordinator (PC)', onTime: 0, delayed: 0, pending: 0 }
  };
  
  list.forEach(m => {
    if (isLocked(m)) locks++;
    escs += (m.escalations || []).filter(e => e.status === 'Open').length;
    
    const owner = ownerOf(m);
    if (!ownerStats[owner]) {
      ownerStats[owner] = {
        actions: 0,
        calls: 0,
        visits: 0,
        wa: 0,
        ptp: 0,
        ptpAmount: 0,
        collected: 0,
        overdue: 0,
        balance: 0,
        markaCount: 0,
        fmsOnTime: 0,
        fmsDelayed: 0,
        fmsOverdue: 0,
        helpResolved: 0,
        helpFollowups: 0,
        crmResolved: 0,
        totalPoints: 0
      };
    }
    ownerStats[owner].balance += totalOutstanding(m);
    ownerStats[owner].markaCount++;
    if (m.nextDate && days(m.nextDate) > 0) ownerStats[owner].overdue++;
    
    // Process FMS milestone tasks for this marka
    const fmsTasks = getFmsTasks(m);
    fmsTasks.forEach(t => {
      if (fmsStepStats[t.code]) {
        if (t.isDone) {
          if (t.score === 1.0) fmsStepStats[t.code].onTime++;
          else fmsStepStats[t.code].delayed++;
        } else {
          fmsStepStats[t.code].pending++;
        }
      }

      if (t.isDone) {
        totalFmsCompleted++;
        if (t.score === 1.0) {
          totalFmsOnTime++;
          ownerStats[owner].fmsOnTime++;
          ownerStats[owner].totalPoints += 1.0;
        } else {
          totalFmsDelayed++;
          ownerStats[owner].fmsDelayed++;
          ownerStats[owner].totalPoints += 0.5;
        }
      } else {
        if (t.status === 'Overdue') ownerStats[owner].fmsOverdue++;
      }
    });

    (m.history || []).forEach(h => {
      if (h.type === 'followup') {
        actions++;
        ownerStats[owner].actions++;
        const isV = h.mode && (h.mode.toLowerCase().includes('person') || h.mode.toLowerCase().includes('visit'));
        const isC = h.mode && h.mode.toLowerCase().includes('phone');
        const isW = h.mode && h.mode.toLowerCase().includes('whatsapp');
        if (isV) ownerStats[owner].visits++;
        else if (isW) ownerStats[owner].wa++;
        else ownerStats[owner].calls++;

        if (h.status === 'Promise to Pay') {
          ptps++;
          ownerStats[owner].ptp++;
          ownerStats[owner].ptpAmount += (h.expected || 0);
        }
      } else if (h.type === 'payment') {
        ownerStats[owner].collected += (h.amount || 0);
      }
    });
  });

  // Ensure all active followpers exist in ownerStats
  allFollowpers().filter(x => x !== 'Unassigned').forEach(d => {
    if (!ownerStats[d]) {
      ownerStats[d] = {
        actions: 0, calls: 0, visits: 0, wa: 0, ptp: 0, ptpAmount: 0,
        collected: 0, overdue: 0, balance: 0, markaCount: 0,
        fmsOnTime: 0, fmsDelayed: 0, fmsOverdue: 0, helpResolved: 0,
        helpFollowups: 0, crmResolved: 0, totalPoints: 0
      };
    }
  });

  // Process Help Tickets for scoring
  (helpTickets || []).forEach(t => {
    const isDone = (t.status || '').toLowerCase() === 'resolved';
    const doer = t.resolvedBy || t.assignedHelper;
    if (doer && ownerStats[doer]) {
      if (isDone) ownerStats[doer].helpResolved++;
    }
    (t.history || []).forEach(h => {
      if (h.followper && ownerStats[h.followper] && h.actionType === 'Interim Follow-up') {
        ownerStats[h.followper].helpFollowups++;
      }
    });
  });

  // Process CRM Escalations for scoring
  markas.forEach(m => {
    (m.escalations || []).forEach(e => {
      const isDone = (e.status || '').toLowerCase() === 'resolved';
      const doer = e.resolvedBy || e.escalatedTo || e.followper;
      if (isDone && doer && ownerStats[doer]) {
        ownerStats[doer].crmResolved++;
      }
    });
  });
  
  const adherenceRate = totalFmsCompleted > 0 ? Math.round(((totalFmsOnTime * 1.0 + totalFmsDelayed * 0.5) / totalFmsCompleted) * 100) : 100;

  document.getElementById('analysisMetrics').innerHTML = [
    ['PLANNED VS ACTUAL ADHERENCE', `${adherenceRate}%`, `${totalFmsOnTime} on-time (1.0) · ${totalFmsDelayed} delayed (0.5)`],
    ['FMS ON-TIME TASKS (1.0 PT)', totalFmsOnTime.toLocaleString('en-IN'), '1.0 point earned per on-time task'],
    ['HELP & CRM ACTIONS (+15 PTS)', `${(helpTickets || []).filter(t => t.status === 'Resolved').length} Help · ${markas.reduce((n, m) => n + (m.escalations || []).filter(e => e.status === 'Resolved').length, 0)} CRM`, 'Assistance & claim settlements'],
    ['FOLLOW-UP ACTIONS & PTP', `${actions} / ${ptps}`, 'Conversations & commitments']
  ].map(x => `
    <div class="metric">
      <div class="metric-top"><span>${x[0]}</span></div>
      <strong>${x[1]}</strong>
      <small>${x[2]}</small>
    </div>
  `).join('');
  
  const ownerArr = Object.keys(ownerStats).map(k => {
    const s = ownerStats[k];
    const doneTasks = s.fmsOnTime + s.fmsDelayed;
    const taskAdherence = doneTasks > 0 ? Math.round(((s.fmsOnTime * 1.0 + s.fmsDelayed * 0.5) / doneTasks) * 100) : 100;
    const overallScore = Math.round(
      (s.calls * 5) + 
      (s.visits * 15) + 
      (s.wa * 5) + 
      (s.ptp * 10) + 
      (s.fmsOnTime * 20) + 
      (s.fmsDelayed * 10) + 
      (s.helpResolved * 15) + 
      (s.helpFollowups * 5) + 
      (s.crmResolved * 15) + 
      Math.round(s.collected / 10000) - 
      (s.overdue * 5)
    );
    return {
      name: k,
      ...s,
      taskAdherence,
      overallScore
    };
  }).sort((a, b) => b.overallScore - a.overallScore);
  
  // Render Doer Leaderboard
  const leaderboardEl = document.getElementById('doerLeaderboardContainer');
  if (leaderboardEl) {
    leaderboardEl.innerHTML = `
      <table style="width:100%;">
        <thead>
          <tr>
            <th style="width:50px; text-align:center;">RANK</th>
            <th>DOER / SALES PERSON</th>
            <th>ASSIGNED PORTFOLIO</th>
            <th style="text-align:center;">CALLS</th>
            <th style="text-align:center;">FIELD VISITS</th>
            <th style="text-align:center;">WHATSAPP</th>
            <th style="text-align:center;">PTP</th>
            <th style="text-align:center;">FMS TASK</th>
            <th style="text-align:center;">HELP DONE</th>
            <th style="text-align:center;">CRM SETTLED</th>
            <th style="text-align:center;">TOTAL SCORE</th>
            <th>PERFORMANCE</th>
          </tr>
        </thead>
        <tbody>
          ${ownerArr.map((x, idx) => {
            const medals = ['🥇', '🥈', '🥉'];
            const rankIcon = idx < 3 ? medals[idx] : `#${idx + 1}`;
            const perfBadge = x.overallScore >= 100 ? '🔥 Top Performer' : x.overallScore >= 50 ? '⭐ High Achiever' : x.overallScore >= 0 ? '👍 Active' : '⚠️ Needs Focus';
            const badgeBg = x.overallScore >= 100 ? '#edf7f2' : x.overallScore >= 50 ? '#f0f7ff' : x.overallScore >= 0 ? '#fafafa' : '#faeceb';
            const badgeColor = x.overallScore >= 100 ? '#087454' : x.overallScore >= 50 ? '#1d4ed8' : (x.overallScore >= 0 ? '#495d56' : '#c44d48');
            const isCurrent = currentUser && (currentUser.followperName || '').toLowerCase().trim() === (x.name || '').toLowerCase().trim();

            return `
              <tr style="${isCurrent ? 'background:#f0faf5; font-weight:700;' : ''}">
                <td style="text-align:center; font-size:16px;">${rankIcon}</td>
                <td>
                  <span class="person-name" style="font-weight:700; color:#182e25; font-size:13px;">${escapeHtml(x.name)}</span>
                  ${isCurrent ? '<span style="font-size:10px; background:#087454; color:#fff; padding:1px 5px; border-radius:3px; margin-left:6px;">YOU</span>' : ''}
                </td>
                <td>
                  <b>${money(x.balance)}</b>
                  <small style="color:#788882; display:block;">${x.markaCount} Markas</small>
                </td>
                <td style="text-align:center; font-family:'DM Mono',monospace;">${x.calls}</td>
                <td style="text-align:center; font-family:'DM Mono',monospace; font-weight:700; color:#087454;">${x.visits}</td>
                <td style="text-align:center; font-family:'DM Mono',monospace;">${x.wa}</td>
                <td style="text-align:center; font-family:'DM Mono',monospace; font-weight:700;">${x.ptp}</td>
                <td style="text-align:center;">
                  <span style="font-weight:700; color:#087454; font-family:'DM Mono',monospace;">${x.taskAdherence}%</span>
                  <small style="display:block; font-size:10px; color:#6d827a;">${x.fmsOnTime} on-time</small>
                </td>
                <td style="text-align:center; font-family:'DM Mono',monospace; font-weight:700; color:#087454;">${x.helpResolved}${x.helpFollowups > 0 ? ` <small style="color:#6d827a;">(+${x.helpFollowups})</small>` : ''}</td>
                <td style="text-align:center; font-family:'DM Mono',monospace; font-weight:700; color:#087454;">${x.crmResolved}</td>
                <td style="text-align:center;">
                  <span class="status ${x.overallScore < 0 ? 'overdue' : 'active'}" style="font-weight:800; font-family:'DM Mono', monospace; font-size:12px; padding:3px 10px;">${x.overallScore} PTS</span>
                </td>
                <td>
                  <span style="background:${badgeBg}; color:${badgeColor}; font-weight:700; font-size:11px; padding:3px 8px; border-radius:4px; border:1px solid ${badgeColor}33;">
                    ${perfBadge}
                  </span>
                </td>
              </tr>
            `;
          }).join('') || '<tr><td colspan="12" style="text-align:center;color:#788882;padding:24px;">No Doer performance data.</td></tr>'}
        </tbody>
      </table>
    `;
  }
  
  document.getElementById('ownerReport').innerHTML = ownerArr.map(x => `
    <div class="owner-row" style="display:flex; justify-content:space-between; align-items:center; padding:10px 12px; border-bottom:1px solid #f0f4f2;">
      <div>
        <span class="person-name" style="font-weight:700; color:#182e25; font-size:13px;">${escapeHtml(x.name)}</span>
        <span class="case-sub" style="font-size:11px; color:#788882;">${x.markaCount} Markas · ${money(x.balance)} · ${x.visits} visits · ${x.calls} calls</span>
      </div>
      <div style="display:flex; gap:12px; align-items:center;">
        <div style="text-align:right;">
          <div style="font-size:11px; font-weight:700; color:#087454;">Adherence: ${x.taskAdherence}%</div>
          <small style="font-size:10px; color:#6d827a;">${x.fmsOnTime} on-time (1.0) · ${x.fmsDelayed} delayed (0.5)</small>
        </div>
        <span class="status ${x.overallScore < 0 ? 'overdue' : 'active'}" style="font-weight:800; font-family:'DM Mono', monospace; min-width:70px; text-align:center;">${x.overallScore} PTS</span>
      </div>
    </div>
  `).join('') || '<p class="modal-copy">No Followper data.</p>';
  
  document.getElementById('actionReport').innerHTML = Object.keys(fmsStepStats).map(code => {
    const step = fmsStepStats[code];
    const totalStep = step.onTime + step.delayed + step.pending;
    const onTimePct = totalStep > 0 ? Math.round((step.onTime / totalStep) * 100) : 0;
    return `
      <div class="owner-row" style="display:flex; justify-content:space-between; align-items:center; padding:10px 12px; border-bottom:1px solid #f0f4f2;">
        <div>
          <span class="person-name" style="font-weight:700; color:#182e25; font-size:13px;">${escapeHtml(step.name)}</span>
          <span class="case-sub" style="font-size:11px; color:#087454;">Responsible: <b>${escapeHtml(step.role)}</b></span>
        </div>
        <div style="display:flex; gap:8px; align-items:center;">
          <span style="font-size:11px; color:#087454; font-weight:700;">${step.onTime} On-Time (1.0)</span>
          <span style="font-size:11px; color:#b45309; font-weight:700;">${step.delayed} Delayed (0.5)</span>
          <span style="font-size:11px; color:#c44d48;">${step.pending} Pending</span>
          <span class="status closed" style="font-size:10px; font-family:'DM Mono', monospace;">${onTimePct}%</span>
        </div>
      </div>
    `;
  }).join('');
}

function switchMarkaSubtab(subtab) {
  markaSubtab = subtab;
  const btnMarkas = document.getElementById('tabMarkaView');
  const btnMasters = document.getElementById('tabMasterView');
  const divMarkas = document.getElementById('markaSubtabMarkas');
  const divMasters = document.getElementById('markaSubtabMasters');
  const btnDupes = document.getElementById('tabDupeView');
  const divDupes = document.getElementById('markaSubtabDupes');

  if (btnMarkas) btnMarkas.classList.toggle('active', subtab === 'markas');
  if (btnMasters) btnMasters.classList.toggle('active', subtab === 'masters');
  if (btnDupes) btnDupes.classList.toggle('active', subtab === 'dupes');
  if (divMarkas) divMarkas.style.display = subtab === 'markas' ? '' : 'none';
  if (divMasters) divMasters.style.display = subtab === 'masters' ? '' : 'none';
  if (divDupes) divDupes.style.display = subtab === 'dupes' ? '' : 'none';

  markaView();
}

// Read-only report: a party is Master + Marka. Lists the same party saved more
// than once and one marka name used under several masters. Changes nothing.
function renderDuplicateParties() {
  const box = document.getElementById('dupePartiesBody');
  if (!box || typeof PartyCheck === 'undefined') return;
  const fromCloud = cloudPartyDocsLoaded && cloudPartyDocs.size > 0;
  const docs = fromCloud ? [...cloudPartyDocs.values()] : markas;
  const shownIds = new Set(markas.map(m => String(m.id)));
  const r = PartyCheck.checkParties(docs, { shownIds, payments });
  const sharedIds = PartyCheck.findSharedIds(markas, window.latestReportCases || [], fromCloud ? docs : []);
  const fewerBills = fromCloud ? PartyCheck.fewerBillsThanFile(docs, window.latestReportCases || []) : [];
  // Fix buttons only for an admin on the live database (each asks before changing anything).
  const canFix = fromCloud && isAdminUser();
  const n = v => Number(v).toLocaleString('en-IN');
  const when = d => (d ? fmt(d) : '—');
  const seen = c => c.shown
    ? '<span class="dupe-badge shown">Shown in app</span>'
    : '<span class="dupe-badge hidden">Hidden</span>';

  const cards = `
    <div class="dupe-cards">
      <div class="dupe-card"><span>Saved records</span><b>${n(r.records)}</b><small>${fromCloud ? 'Live database' : 'This browser only (live database not connected)'}</small></div>
      <div class="dupe-card"><span>Unique parties (Master + Marka)</span><b>${n(r.parties)}</b><small>Each counted once</small></div>
      <div class="dupe-card ${r.duplicates.length ? 'warn' : 'ok'}"><span>Same party saved twice or more</span><b>${n(r.duplicates.length)}</b><small>${n(r.extraCopies)} extra ${r.extraCopies === 1 ? 'copy' : 'copies'}</small></div>
      <div class="dupe-card ${r.sharedNames.length ? 'info' : 'ok'}"><span>Same marka name, different masters</span><b>${n(r.sharedNames.length)}</b><small>Different parties with one name</small></div>
      <div class="dupe-card ${sharedIds.length ? 'warn' : 'ok'}"><span>One record ID, two parties</span><b>${n(sharedIds.length)}</b><small>They overwrite each other when saved</small></div>
    </div>`;

  const idClash = sharedIds.length ? `
    <table class="dupe-table">
      <thead><tr><th>RECORD ID</th><th>PARTIES USING IT</th>${canFix ? '<th>FIX</th>' : ''}</tr></thead>
      <tbody>${sharedIds.map(s => `
        <tr><td class="dupe-id">${escapeHtml(s.id)}</td><td>${s.parties.map(p => `<b>${escapeHtml(p.marka)}</b> <small>${escapeHtml(p.master || '(no master)')}</small>`).join(' &nbsp;·&nbsp; ')}</td>${canFix ? `<td><button type="button" class="dupe-action" data-id="${escapeHtml(s.id)}" onclick="splitSharedRecord(this.dataset.id)">Give each its own record</button></td>` : ''}</tr>`).join('')}
      </tbody>
    </table>` : '<p class="dupe-empty">✓ Every party has its own record ID.</p>';

  const dupes = r.duplicates.length ? r.duplicates.map(g => `
    <div class="dupe-group">
      <div class="dupe-group-head"><b>${escapeHtml(g.marka)}</b> <small>${escapeHtml(g.master || '(no master)')}</small><span>${g.copies.length} copies</span>${canFix ? `<button type="button" class="dupe-action" data-key="${escapeHtml(PartyCheck.partyKey(g.marka, g.master))}" onclick="mergeDuplicateParty(this.dataset.key)">Merge into copy #1</button>` : ''}</div>
      <table class="dupe-table">
        <thead><tr><th>COPY</th><th>RECORD ID</th><th>FOLLOWPER</th><th>BILLS</th><th>OUTSTANDING</th><th>HISTORY ENTRIES</th><th>LAST ENTRY</th><th>PAYMENTS</th><th>IN APP</th></tr></thead>
        <tbody>${g.copies.map((c, i) => `
          <tr>
            <td><b>#${i + 1}</b>${i === 0 ? ' <small class="dupe-most">most data</small>' : ''}</td>
            <td class="dupe-id">${escapeHtml(c.id)}</td>
            <td>${escapeHtml(c.owner || '—')}</td>
            <td>${n(c.bills)}</td>
            <td class="money">${money(c.outstanding)}</td>
            <td>${n(c.history)}</td>
            <td>${when(c.lastEntry)}</td>
            <td>${n(c.payments)}</td>
            <td>${seen(c)}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>`).join('') : '<p class="dupe-empty">✓ No party is saved twice. Every Master + Marka appears once.</p>';

  const shared = r.sharedNames.length ? `
    <table class="dupe-table">
      <thead><tr><th>MARKA</th><th>MASTER</th><th>OUTSTANDING</th><th>LAST ENTRY</th><th>IN APP</th></tr></thead>
      <tbody>${r.sharedNames.map(s => s.parties.map((p, i) => `
        <tr${i === 0 ? ' class="dupe-first"' : ''}>
          <td>${i === 0 ? `<b>${escapeHtml(s.marka)}</b>` : ''}</td>
          <td>${escapeHtml(p.master || '(no master)')}${p.copies > 1 ? ` <small>(${p.copies} copies)</small>` : ''}</td>
          <td class="money">${money(p.outstanding)}</td>
          <td>${when(p.lastEntry)}</td>
          <td>${seen(p)}</td>
        </tr>`).join('')).join('')}
      </tbody>
    </table>` : '<p class="dupe-empty">✓ No marka name is used under two masters.</p>';

  box.innerHTML = `${cards}
    ${sharedIds.length ? `<div class="panel dupe-section">
      <h3>One record ID used by two parties</h3>
      <p class="dupe-note">The live database saves each party under its record ID. These parties share one ID, so saving one can overwrite the other's bills and history.</p>
      ${idClash}
    </div>` : ''}
    <div class="panel dupe-section">
      <h3>Same party saved twice or more</h3>
      <p class="dupe-note">Same Master and same Marka, saved as separate records. Copy #1 has the most data. "Hidden" means the app shows another copy instead of this one.</p>
      ${dupes}
    </div>
    <div class="panel dupe-section">
      <h3>Same marka name under different masters</h3>
      <p class="dupe-note">These are different parties that share a name. The app keeps them separate (Master + Marka). "Hidden" = not shown in the app.</p>
      ${shared}
    </div>
    ${fromCloud ? `<div class="panel dupe-section">
      <h3>Fewer bills than the old Excel file</h3>
      <p class="dupe-note">The app now shows bills exactly as saved in the live database. These parties have fewer bills there than in the old Excel file built into the app. Check them; a new Sync Outstanding upload brings in the latest bills.</p>
      ${fewerBills.length ? `<table class="dupe-table">
        <thead><tr><th>MARKA</th><th>MASTER</th><th>BILLS IN LIVE DATABASE</th><th>BILLS IN OLD FILE</th></tr></thead>
        <tbody>${fewerBills.map(f => `<tr><td><b>${escapeHtml(f.marka)}</b></td><td>${escapeHtml(f.master || '(no master)')}</td><td>${n(f.live)}</td><td>${n(f.file)}</td></tr>`).join('')}</tbody>
      </table>` : '<p class="dupe-empty">✓ Every party has at least as many bills as the old file.</p>'}
    </div>` : ''}`;
}
window.renderDuplicateParties = renderDuplicateParties;

// ---------- Tools that change live data (admin, fresh backup, confirm) ----------
let backupTakenAt = 0;

function isAdminUser() {
  return !!(currentUser && (currentUser.role === 'admin' || currentUser.role === 'superuser'));
}

// Live-data tools run only for an admin, with the live database connected and a
// backup of the live database downloaded in the last hour.
function liveToolAllowed(what) {
  if (!isAdminUser()) { toast(`❌ Only an admin can ${what}.`, 6000); return false; }
  if (!firestoreDb) { toast('❌ The live database is not connected.', 6000); return false; }
  if (Date.now() - backupTakenAt > 60 * 60 * 1000) {
    toast('⚠️ First download a backup (⬇ Backup all data, top of this page), then try again.', 10000);
    return false;
  }
  return true;
}

// The same, for a change the database's change log keeps a full copy of (so no
// backup download is asked for first).
function liveToolAllowedNoBackup(what) {
  if (!isAdminUser()) { toast(`❌ Only an admin can ${what}.`, 6000); return false; }
  if (!firestoreDb) { toast('❌ The live database is not connected.', 6000); return false; }
  return true;
}

// Payments and help tickets of a record that moved now point to its new record.
function repointRecords(fromId, toId, markaName) {
  const sameName = n => !markaName || PartyCheck.normKey(n) === PartyCheck.normKey(markaName);
  (payments || []).forEach(p => {
    if (p && String(p.markaId) === String(fromId) && sameName(p.marka)) { p.markaId = toId; savePaymentCloud(p); }
  });
  (helpTickets || []).forEach(t => {
    if (t && String(t.markaId) === String(fromId) && sameName(t.markaName)) { t.markaId = toId; saveHelpTicketCloud(t); }
  });
}

// One party saved as several records: everything goes into the copy with the
// most data, then the extra copies are deleted. All in one database transaction.
async function mergeDuplicateParty(groupKey) {
  if (!liveToolAllowed('merge parties')) return;
  const col = firestoreDb.collection('collectiq_markas');
  const ids = [...cloudPartyDocs.entries()]
    .filter(([, d]) => d && PartyCheck.partyKey(d.marka, d.master) === groupKey).map(([id]) => id);
  if (ids.length < 2) return toast('Nothing to merge: this party has one record.');
  try {
    const snaps = await Promise.all(ids.map(id => col.doc(id).get({ source: 'server' })));
    const size = v => (Array.isArray(v) ? v.length : 0);
    const copies = snaps.filter(s => s.exists).map(s => ({ ...s.data(), _docId: s.id }))
      .sort((a, b) => size(b.history) - size(a.history) || size(b.bills) - size(a.bills) || a._docId.localeCompare(b._docId));
    if (copies.length < 2) return toast('Nothing to merge: only one record is left.');
    const keepId = copies[0]._docId;
    const { summary } = PartySync.mergeCopies(copies);
    const ok = confirm(`Merge ${copies[0].marka} · ${copies[0].master}?\n\n` +
      `Keep record ${keepId} and add from the other ${copies.length - 1} cop${copies.length === 2 ? 'y' : 'ies'}:\n` +
      `• ${summary.historyAdded} follow-up lines\n• ${summary.billsAdded} bills\n• ${summary.escalationsAdded} complaints\n• ${summary.fmsAdded} FMS tasks\n` +
      (summary.billConflicts ? `• ${summary.billConflicts} bills exist in both with different amounts: record ${keepId}'s amount is kept\n` : '') +
      `\nThen delete: ${copies.slice(1).map(c => c._docId).join(', ')}.\nThis cannot be undone (your backup is the safety copy). Continue?`);
    if (!ok) return;
    let removed = [];
    await firestoreDb.runTransaction(async tx => {
      const fresh = [];
      for (const c of copies) {
        const s = await tx.get(col.doc(c._docId));
        if (s.exists) fresh.push({ ...s.data(), _docId: s.id });
      }
      if (!fresh.length || fresh[0]._docId !== keepId) throw new Error('The record to keep changed; please try again.');
      const { merged } = PartySync.mergeCopies(fresh);
      delete merged._docId;
      merged.id = keepId;
      tx.set(col.doc(keepId), merged);
      removed = fresh.slice(1).map(c => c._docId);
      removed.forEach(id => tx.delete(col.doc(id)));
    });
    removed.forEach(id => repointRecords(id, keepId));
    toast(`✓ Merged into ${keepId}: ${summary.historyAdded} follow-ups, ${summary.billsAdded} bills added; ${removed.length} extra cop${removed.length === 1 ? 'y' : 'ies'} deleted.`, 10000);
  } catch (err) {
    reportCloudSaveError(err, 'Merge');
  }
}
window.mergeDuplicateParty = mergeDuplicateParty;

// Two parties sharing one record ID: the party in the live record keeps it, the
// other gets its own record "<id>~<MARKA>" with this PC's copy of it.
async function splitSharedRecord(id) {
  if (!liveToolAllowed('split records')) return;
  const col = firestoreDb.collection('collectiq_markas');
  try {
    const snap = await col.doc(String(id)).get({ source: 'server' });
    const liveDoc = snap.exists ? snap.data() : null;
    // This PC's copies first, then the old file, for parties not on this PC.
    const parties = [...markas, ...(window.latestReportCases || [])].filter(p => p && String(p.id) === String(id));
    const { keeper, moves } = PartyCheck.planIdSplit(String(id), parties, liveDoc);
    if (!keeper || !moves.length) return toast('Nothing to split: this record belongs to one party.');
    const size = v => (Array.isArray(v) ? v.length : 0);
    const ok = confirm(`Record ${id} is shared.\n\n• ${keeper.marka} · ${keeper.master} keeps record ${id}` +
      (liveDoc ? ' (as saved in the live database).' : ' (this PC\'s copy).') + '\n' +
      moves.map(mv => `• ${mv.party.marka} · ${mv.party.master} gets its own record ${mv.newId} with this PC's copy (${size(mv.party.history)} follow-ups, ${size(mv.party.bills)} bills).`).join('\n') +
      `\n\nIts payments and help tickets will point to the new record. Continue?`);
    if (!ok) return;
    if (!liveDoc) await col.doc(String(id)).set({ ...PartySync.clone(keeper), id: String(id) });
    for (const mv of moves) {
      const exists = (await col.doc(mv.newId).get({ source: 'server' })).exists;
      if (!exists) await col.doc(mv.newId).set({ ...PartySync.clone(mv.party), id: mv.newId });
      markas.filter(m => String(m.id) === String(id) && PartyCheck.partyKey(m.marka, m.master) === PartyCheck.partyKey(mv.party.marka, mv.party.master))
        .forEach(m => { m.id = mv.newId; });
      repointRecords(id, mv.newId, mv.party.marka);
    }
    save(true);
    renderAll();
    toast(`✓ Record ${id} split: ${moves.map(mv => `${mv.party.marka} → ${mv.newId}`).join(', ')}.`, 10000);
  } catch (err) {
    reportCloudSaveError(err, 'Split');
  }
}
window.splitSharedRecord = splitSharedRecord;

// Moving to Supabase: copies every collection of the Firebase live database
// into Supabase, so Supabase becomes an exact copy (records only in Supabase
// are removed), then counts both sides. Firebase is only read, never changed,
// so this can be run again.
const LIVE_COLLECTIONS = ['collectiq_markas', 'collectiq_payments', 'collectiq_help_tickets', 'collectiq_config', 'collectiq_receipts', 'collectiq'];
async function copyLiveDataToSupabase() {
  if (useSupabase()) return toast('Supabase is already the live database.', 6000);
  if (!supabaseConfigured()) return toast('❌ Supabase is not set up yet (db-config.js).', 8000);
  if (!liveToolAllowed('copy the data to Supabase')) return;
  if (!confirm('Copy ALL live data from Firebase into the new Supabase database?\n\nFirebase is only read and is not changed. Supabase is made an exact copy of Firebase (what is in Supabase now is replaced).')) return;
  const btn = document.getElementById('copyToSupabaseBtn');
  const label = btn ? btn.textContent : '';
  const target = openSupabaseStore();
  const report = [];
  try {
    for (const name of LIVE_COLLECTIONS) {
      if (btn) { btn.disabled = true; btn.textContent = `Copying ${name.replace('collectiq_', '')}…`; }
      const snap = await firestoreDb.collection(name).get({ source: 'server' });
      const docs = snap.docs.map(d => ({ id: d.id, data: JSON.parse(JSON.stringify(d.data())) }));
      // Receipt photos are large: fewer per request.
      const size = name === 'collectiq_receipts' ? 10 : 200;
      for (let i = 0; i < docs.length; i += size) {
        const b = target.batch();
        docs.slice(i, i + size).forEach(d => b.set(target.collection(name).doc(d.id), d.data));
        await b.commit();
      }
      const keep = new Set(docs.map(d => String(d.id)));
      const extra = (await target.fetchRows(name)).filter(r => !keep.has(String(r.id)));
      for (let i = 0; i < extra.length; i += 200) {
        const b = target.batch();
        extra.slice(i, i + 200).forEach(r => b.delete(target.collection(name).doc(r.id)));
        await b.commit();
      }
      const copied = (await target.fetchRows(name)).length;
      report.push({ name, firebase: docs.length, supabase: copied });
    }
    const bad = report.filter(r => r.supabase !== r.firebase);
    const lines = report.map(r => `${r.name === 'collectiq' ? 'legacy' : r.name.replace('collectiq_', '')}: Firebase ${r.firebase}, Supabase ${r.supabase}`).join('\n');
    alert((bad.length ? '⚠️ The counts do not match. Run the copy again.\n\n' : '✓ All data copied to Supabase.\n\n') + lines);
  } catch (err) {
    reportCloudSaveError(err, 'Copy to Supabase');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = label; }
  }
}
window.copyLiveDataToSupabase = copyLiveDataToSupabase;

function markaView() {
  const container = document.getElementById('markas');
  if (!container) return;
  const backupBtn = document.getElementById('backupBtn');
  if (backupBtn) backupBtn.style.display = currentUser && (currentUser.role === 'admin' || currentUser.role === 'superuser') ? '' : 'none';
  const copyBtn = document.getElementById('copyToSupabaseBtn');
  if (copyBtn) copyBtn.style.display = isAdminUser() && supabaseConfigured() && !useSupabase() ? '' : 'none';
  if (markaSubtab === 'dupes') {
    try { renderDuplicateParties(); } catch (err) { console.error('Duplicate parties check failed:', err); }
  }

  filters('markaFilters');
  const list = filtered();
  
  const { col, dir } = SORTS.markas;
  list.sort((a, b) => {
    let va, vb;
    if (col === 'marka') { va = a.marka; vb = b.marka; }
    else if (col === 'master') { va = a.master; vb = b.master; }
    else if (col === 'oldest') { va = oldestDueDate(a); vb = oldestDueDate(b); }
    else if (col === 'alreadyDue') { va = alreadyDueAmount(a); vb = alreadyDueAmount(b); }
    else if (col === 'balance') { va = totalOutstanding(a); vb = totalOutstanding(b); }
    else if (col === 'bills') { va = activeBills(a).length; vb = activeBills(b).length; }
    else if (col === 'owner') { va = ownerOf(a); vb = ownerOf(b); }
    else { va = a.marka; vb = b.marka; }
    return compareVal(va, vb, dir);
  });
  
  updateSortIcons('markas');

  renderModuleDash('markas', () => {
    const s = ModuleSummary.markaSummary(list.map(m => ({ owner: ownerOf(m), crr: crrOf(m), outstanding: totalOutstanding(m), alreadyDue: alreadyDueAmount(m), locked: !!isLocked(m) })));
    return dashGrid([
      { tone: 'blue', icon: '🏢', label: 'Parties', value: dashNum(s.parties.count), sub: money(s.parties.amount) },
      { tone: 'red', icon: '🙋', label: 'No followper', value: dashNum(s.unassigned), sub: 'parties unassigned' },
      { tone: 'amber', icon: '👔', label: 'No CRR person', value: dashNum(s.noCrr), sub: 'no senior (CRR) person' },
      { tone: 'purple', icon: '⏰', label: 'Already due', value: money(s.alreadyDue), sub: 'due date passed' },
      { tone: 'teal', icon: '🔒', label: 'GP locked', value: dashNum(s.locked), sub: 'parties 19+ days overdue' }
    ]);
  });
  
  const accSummary = document.getElementById('accountabilitySummary');
  if (accSummary) {
    const mastersCount = allMasters().length;
    accSummary.textContent = `${list.length} Markas · ${mastersCount} Masters mapped`;
  }
  
  // 1. Marka-wise table
  const markaTbody = document.getElementById('markaTable');
  if (markaTbody) {
    const totalMarkaCount = list.length;
    let pageList = list;
    if (PAGINATION.markas.pageSize !== 'all') {
      const start = (PAGINATION.markas.page - 1) * PAGINATION.markas.pageSize;
      pageList = list.slice(start, start + PAGINATION.markas.pageSize);
    }
    markaTbody.innerHTML = pageList.length ? pageList.map(m => {
      const due = alreadyDueAmount(m);
      const out = totalOutstanding(m);
      const balDisplay = out < 0 ? `<b style="color:#087454;">-${money(Math.abs(out))} (Adv)</b>` : money(out);
      return `
        <tr class="case-row">
          <td class="col-marka">
            <div class="m-card-top-header">
              <div>
                <span class="case-name">${partyNameHtml(m)}</span>
                <span onclick="openBillDetails('${m.id}')" class="bills-pill" title="Click to view all ${(m.bills||[]).length} bills">📄 ${(m.bills||[]).length} Bills ▾</span>
              </div>
              <span class="status ${ownerOf(m) === 'Unassigned' ? 'overdue' : 'active'}">${escapeHtml(ownerOf(m))}</span>
            </div>
            ${(() => {
              const openTicket = (helpTickets || []).find(t => ticketIsFor(t, m) && (t.status || 'Open').toLowerCase() !== 'resolved');
              if (!openTicket) return '';
              return `
                <div style="margin-top:4px;">
                  <span class="status overdue" style="background:#fef2f2;color:#991b1b;border:1px solid #fecaca;font-size:10.5px;font-weight:700;padding:2px 7px;border-radius:4px;cursor:pointer;display:inline-flex;align-items:center;gap:4px;" onclick="openResolveTicketModal('${openTicket.id}')" title="Click to view / act on Help Ticket">
                    🆘 Help Ticket: ${escapeHtml(openTicket.subject || 'Assistance Needed')} <span style="font-weight:500;color:#7f1d1d;">(To: ${escapeHtml(openTicket.assignedHelper || 'Helper')})</span>
                  </span>
                </div>
              `;
            })()}
          </td>
          <td class="col-master" data-label="Master"><span class="m-val">${escapeHtml(m.master)}</span></td>
          <td class="col-oldest" data-label="Due & Next Follow-up"><span class="m-val">Due: ${fmt(oldestDueDate(m))}<br><small style="color:#788882;">Next: ${fmt(m.nextDate)}</small></span></td>
          <td class="money col-due ${due > 0 ? 'is-overdue' : ''}" data-label="Already Due"><span class="m-val">${money(due)}</span></td>
          <td class="money col-balance" data-label="Total Outstanding"><span class="m-val">${balDisplay}</span></td>
          <td class="col-count" data-label="Active Bills"><span class="m-val">${activeBills(m).length} Bills</span></td>
          <td class="col-owner hide-on-mobile" data-label="Followper"><span class="status ${ownerOf(m) === 'Unassigned' ? 'overdue' : 'active'}">${escapeHtml(ownerOf(m))}</span></td>
          <td class="col-crr" data-label="CRR Person"><span class="status active" style="background:#e8f4ef; color:#087454; font-weight:700;">${escapeHtml(crrOf(m))}</span></td>
          <td class="col-actions">
            <div class="m-card-actions-grid has-more">
            <button onclick="assign('${escapeHtml(m.marka).replace(/'/g, "\\'")}', '${escapeHtml(ownerOf(m)).replace(/'/g, "\\'")}', '${escapeHtml(crrOf(m)).replace(/'/g, "\\'")}')" class="row-action btn-update-primary" style="background:#087454;color:#fff;font-weight:700;">${ownerOf(m) === 'Unassigned' ? 'Assign Personnel' : 'Reassign Personnel'}</button>
            ${partyMoreButton(m.id, [['followup', m.id]])}
            </div>
          </td>
        </tr>
      `;
    }).join('') : '<tr><td colspan="9" style="text-align:center;color:#788882;padding:24px;">No Markas found.</td></tr>';
    renderPaginationControls('markaPagination', totalMarkaCount, 'markas', 'changeMarkaPage');
  }
  
  // 2. Master-wise table
  const masterTbody = document.getElementById('masterTable');
  if (masterTbody) {
    const masters = allMasters();
    masterTbody.innerHTML = masters.map(masterName => {
      const masterMarkas = markas.filter(m => m.master === masterName);
      const activeMasterMarkas = masterMarkas.filter(m => totalOutstanding(m) > 0);
      const masterTotal = masterMarkas.reduce((s, m) => s + totalOutstanding(m), 0);
      const masterDue = masterMarkas.reduce((s, m) => s + alreadyDueAmount(m), 0);
      const accountablePerson = getMasterFollowper(masterName);
      const seniorCrr = getMasterCrr(masterName);
      
      return `
        <tr>
          <td><b>${escapeHtml(masterName)}</b></td>
          <td><span class="status active" style="font-weight:600;">${escapeHtml(accountablePerson)}</span></td>
          <td><span class="status active" style="font-weight:700; color:#087454; background:#e8f4ef;">${escapeHtml(seniorCrr)}</span></td>
          <td>${activeMasterMarkas.length} active (${masterMarkas.length} total)</td>
          <td class="money" style="${masterDue > 0 ? 'font-weight:700;color:#c44d48;' : ''}">${money(masterDue)}</td>
          <td class="money"><b>${money(masterTotal)}</b></td>
          <td>
            <button onclick="openMasterAssignment('${escapeHtml(masterName).replace(/'/g, "\\'")}')" class="row-action" style="background:#087454;color:#fff;">Change Personnel</button>
          </td>
        </tr>
      `;
    }).join('');
  }
}

// ==========================================
// HELP TICKETS (INTERNAL TEAM ASSISTANCE)
// ==========================================
// An open help ticket whose party has paid since it was raised.
function paymentWaitingOn(t) {
  return !!(t && t.paymentReceived && (t.status || 'Open').toLowerCase() !== 'resolved');
}

// Tickets the logged-in person raised or must work on (admin: all).
function isMyTicket(t) {
  if (!currentUser) return false;
  if (currentUser.role === 'admin' || currentUser.role === 'superuser') return true;
  const me = currentUser.followperName;
  return ListFilters.sameName(t.requestedBy, me) || ListFilters.sameName(t.assignedHelper, me);
}

// Dashboard: "payment received - check these help tickets", for the person who
// raised each ticket and its helper.
function renderPaymentTicketsPanel() {
  const el = document.getElementById('dashPaymentTickets');
  if (!el) return;
  const list = (helpTickets || []).filter(t => paymentWaitingOn(t) && isMyTicket(t))
    .sort((a, b) => String(b.paymentReceived.date || '').localeCompare(String(a.paymentReceived.date || '')));
  if (!list.length) { el.innerHTML = ''; el.style.display = 'none'; return; }
  const shown = list.slice(0, 8);
  el.style.display = '';
  el.innerHTML = `
    <div class="pay-ticket-head"><b>💰 Payment received: check these help tickets</b><span>${list.length}</span></div>
    ${shown.map(t => `
      <div class="pay-ticket-row">
        <div class="pay-ticket-main">
          <b>${ticketPartyHtml(t, 'General')}</b> <small>${escapeHtml(t.subject || 'Help ticket')}</small>
          <div class="pay-ticket-meta">${money(t.paymentReceived.amount)} on ${fmt(t.paymentReceived.date)} · raised by ${escapeHtml(t.requestedBy || '—')} · helper ${escapeHtml(t.assignedHelper || '—')}</div>
        </div>
        <button type="button" class="row-action" data-id="${escapeHtml(String(t.id))}" onclick="openResolveTicketModal(this.dataset.id)">Open ticket</button>
      </div>`).join('')}
    ${list.length > shown.length ? `<div class="pay-ticket-more">and ${list.length - shown.length} more in Help Tickets</div>` : ''}`;
}

function helpTicketsView() {
  const container = document.getElementById('helpTickets');
  if (!container) return;
  
  const curStatus = (F.htStatus || 'All').trim();
  const curPriority = (F.htPriority || 'all').trim();
  const curScope = (F.htScope || 'all').trim();
  const isCrmUser = currentUser && currentUser.role === 'crm';
  const isAdmin = currentUser && (currentUser.role === 'admin' || currentUser.role === 'superuser');
  const isUserRole = currentUser && currentUser.role === 'user' && !isCrmUser && !isAdmin;
  
  const filterEl = document.getElementById('helpTicketFilters');
  if (filterEl) {
    // Search + "Filters" button; Scope / Status / Priority open on click (same as the other pages).
    // "+ Create Help Ticket" stays in the page header above.
    const statusNames = { Active: 'Open & In-Progress', Open: 'Open & In-Progress', 'In Progress': 'In-Progress', Resolved: 'Done / Resolved' };
    const htChips = [
      curScope !== 'all' ? ['Scope: Assigned to / created by me', "F.htScope = 'all'"] : null,
      curStatus !== 'All' ? ['Status: ' + (statusNames[curStatus] || curStatus), "F.htStatus = 'All'"] : null,
      curPriority !== 'all' ? ['Priority: ' + curPriority, "F.htPriority = 'all'"] : null
    ].filter(Boolean);
    redrawKeepingFocus(filterEl, `
      <div class="filter-mobile-search-row">
        <input type="text" class="filter-input search-input" placeholder="🔍 Search party / subject..." value="${escapeHtml(F.htSearch || '')}" oninput="F.htSearch = this.value; helpTicketsView();">
        <button type="button" class="filter-adv-toggle-btn ${htChips.length ? 'has-active' : ''}" onclick="toggleAdvFilters(this)">
          ⚙ Filters <span class="filter-caret">▾</span> <span class="filter-count">${htChips.length || ''}</span>
        </button>
      </div>
      <div class="filter-primary-row">
        <label class="f-field"><span>View scope</span>
          <select class="filter-input" onchange="F.htScope = this.value; helpTicketsView();">
            <option value="all" ${curScope === 'all' ? 'selected' : ''}>All Team Tickets</option>
            <option value="mine" ${curScope === 'mine' ? 'selected' : ''}>Assigned to Me / Created by Me</option>
          </select>
        </label>
        <label class="f-field"><span>Status</span>
          <select class="filter-input" onchange="F.htStatus = this.value; helpTicketsView();">
            <option value="All" ${curStatus === 'All' ? 'selected' : ''}>All Statuses</option>
            <option value="Active" ${curStatus === 'Active' || curStatus === 'Open' ? 'selected' : ''}>Open &amp; In-Progress (Pending)</option>
            <option value="In Progress" ${curStatus === 'In Progress' ? 'selected' : ''}>In-Progress (Re-planned Follow-up)</option>
            <option value="Resolved" ${curStatus === 'Resolved' ? 'selected' : ''}>Done / Resolved</option>
          </select>
        </label>
        <label class="f-field"><span>Priority</span>
          <select class="filter-input" onchange="F.htPriority = this.value; helpTicketsView();">
            <option value="all" ${curPriority === 'all' ? 'selected' : ''}>All Priorities</option>
            <option value="Critical" ${curPriority === 'Critical' ? 'selected' : ''}>Critical</option>
            <option value="High" ${curPriority === 'High' ? 'selected' : ''}>High</option>
            <option value="Normal" ${curPriority === 'Normal' ? 'selected' : ''}>Normal</option>
          </select>
        </label>
      </div>
      <div class="filter-chips">${htChips.map(([label, reset]) => `<button type="button" class="filter-chip" onclick="${reset}; helpTicketsView();">${escapeHtml(label)} <b>✕</b></button>`).join('')}</div>
    `);
  }

  // Filter out any corrupted duplicate tickets safely
  helpTickets = (helpTickets || []).filter(t => t && (!t.subject || !t.subject.startsWith('[Ticket Reassigned]')));
  let list = [...(helpTickets || [])];

  // Two-Way Visibility Filter: If filtered by 'mine', match requester, helper, resolver, or party owner flexibly
  if (curScope === 'mine' && currentUser) {
    const uName = (currentUser.followperName || '').toLowerCase().trim();
    const uEmail = (currentUser.email || '').toLowerCase().trim();
    const uPrefix = uEmail ? uEmail.split('@')[0] : '';
    const matchUser = (val) => {
      if (!val) return false;
      const v = String(val).toLowerCase().trim();
      return (uName && (v === uName || v.includes(uName) || uName.includes(v))) ||
             (uEmail && (v === uEmail || v.includes(uEmail))) ||
             (uPrefix && (v.includes(uPrefix) || uPrefix.includes(v)));
    };

    list = list.filter(t => 
      matchUser(t.requestedBy) || 
      matchUser(t.assignedHelper) || 
      matchUser(t.resolvedBy) ||
      markas.some(m => ticketIsFor(t, m) && matchUser(ownerOf(m)))
    );
  }

  // Filter by status & priority & search
  const q = (F.htSearch || '').toLowerCase().trim();
  const todayStr = iso(today);
  list = list.filter(t => {
    const st = (t.status || 'Open').toLowerCase();
    let statusMatch = true;
    if (curStatus === 'Active' || curStatus === 'Open') {
      statusMatch = st === 'open' || st === 'in progress';
    } else if (curStatus === 'In Progress') {
      statusMatch = st === 'in progress';
    } else if (curStatus === 'Resolved') {
      statusMatch = st === 'resolved';
    }
    const priorityMatch = curPriority === 'all' || (t.priority || 'Normal').toLowerCase() === curPriority.toLowerCase();
    const searchMatch = !q || ticketPartyLabel(t).toLowerCase().includes(q) || (t.subject || '').toLowerCase().includes(q) || (t.remark || '').toLowerCase().includes(q);
    return statusMatch && priorityMatch && searchMatch;
  });

  // Sort
  const { col, dir } = SORTS.helpTickets || { col: 'date', dir: 'desc' };
  list.sort((a, b) => {
    let va = a[col] || '', vb = b[col] || '';
    if (col === 'marka') { va = ticketPartyLabel(a); vb = ticketPartyLabel(b); }
    return compareVal(va, vb, dir);
  });
  // Open tickets whose party has paid come first, so they are checked and closed.
  list = [...list.filter(paymentWaitingOn), ...list.filter(t => !paymentWaitingOn(t))];
  updateSortIcons('helpTickets');

  let openCount = 0, assignedToMe = 0, highCount = 0, resolvedCount = 0;
  list.forEach(t => {
    const isOpen = (t.status || 'Open').toLowerCase() === 'open' || (t.status || '').toLowerCase() === 'in progress';
    if (isOpen) {
      openCount++;
      if (isUserRole && (t.assignedHelper || '').toLowerCase().trim() === (currentUser.followperName || '').toLowerCase().trim()) assignedToMe++;
      if (t.priority === 'Critical' || t.priority === 'High') highCount++;
    } else {
      resolvedCount++;
    }
  });

  const ticketOverall = [
    ['OPEN / IN PROGRESS', openCount.toLocaleString('en-IN'), 'Active helper tasks pending resolution'],
    [isUserRole ? 'ASSIGNED TO ME' : 'CRITICAL / HIGH', isUserRole ? assignedToMe.toLocaleString('en-IN') : highCount.toLocaleString('en-IN'), isUserRole ? 'My helper action tasks' : 'Urgent tickets'],
    ['RESOLVED & DONE', resolvedCount.toLocaleString('en-IN'), 'Representative actions completed'],
    ['TOTAL TICKETS', list.length.toLocaleString('en-IN'), 'Total tickets in system']
  ].map(x => `
    <div class="metric">
      <div class="metric-top"><span>${x[0]}</span></div>
      <strong>${x[1]}</strong>
      <small>${x[2]}</small>
    </div>
  `).join('');

  renderModuleDash('helpTickets', () => {
    const s = ModuleSummary.ticketSummary(list, todayStr);
    return dashGrid([
      { tone: 'blue', icon: '🎫', label: 'Open tickets', value: dashNum(s.open), sub: 'open / in progress' },
      { tone: 'red', icon: '🚨', label: 'Urgent', value: dashNum(s.urgent), sub: 'critical / high, open' },
      { tone: 'amber', icon: '⏳', label: 'Follow-up due', value: dashNum(s.followDue), sub: 'next date today or passed' },
      { tone: 'purple', icon: '🆕', label: 'Raised today', value: dashNum(s.newToday), sub: 'tickets raised today' },
      { tone: 'green', icon: '✅', label: 'Resolved today', value: dashNum(s.resolvedToday), sub: 'tickets resolved today' }
    ]) + `<div class="mdash-sub">Overall</div><div class="metrics mini mdash-overall">${ticketOverall}</div>`;
  });

  const tableEl = document.getElementById('helpTicketTable');
  if (tableEl) {
    tableEl.innerHTML = list.length ? list.map(t => {
      const isResolved = (t.status || '').toLowerCase() === 'resolved';
      const isInProg = (t.status || '').toLowerCase() === 'in progress';
      const isOverdueProg = isInProg && t.nextDate && t.nextDate < todayStr;
      const priColor = t.priority === 'Critical' ? '#c44d48' : t.priority === 'High' ? '#b45309' : '#087454';
      const priBg = t.priority === 'Critical' ? '#faeceb' : t.priority === 'High' ? '#fdf2e9' : '#edf7f2';

      let statusBadge = `<span class="status overdue">OPEN</span>`;
      if (isInProg) {
        statusBadge = isOverdueProg ? 
          `<span class="status overdue" style="font-weight:800;">OVERDUE IN-PROGRESS ⚠️</span>` :
          `<span class="status active" style="background:#fff3cd; color:#856404; font-weight:800;">IN PROGRESS ⏳</span>`;
        if (t.nextDate) {
          statusBadge += `<small style="display:block; font-size:10px; font-weight:700; color:${isOverdueProg ? '#c44d48' : '#856404'}; margin-top:2px;">Next: <b>${fmt(t.nextDate)}</b></small>`;
        }
      } else if (isResolved) {
        statusBadge = `<span class="status closed" style="background:#e8f7ee; color:#087454; font-weight:800;">DONE ✓</span>`;
      }

      const cycleCount = (t.history || []).length;

      return `
        <tr>
          <td>${fmt(t.date)}</td>
          <td><span class="case-name">${ticketPartyHtml(t, 'General')}</span>${paymentWaitingOn(t) ? `<div class="ht-pay-badge">💰 Payment received ${money(t.paymentReceived.amount)} · ${fmt(t.paymentReceived.date)}</div>` : ''}</td>
          <td>
            <span style="background:${priBg}; color:${priColor}; font-weight:700; font-size:11px; padding:2px 8px; border-radius:4px; border:1px solid ${priColor}44;">
              ${escapeHtml(t.priority || 'Normal')}
            </span>
          </td>
          <td style="max-width:340px; font-size:12px;">
            <div style="font-weight:700; color:#182e25;">${escapeHtml(t.subject || 'Task Request')}</div>
            <div style="color:#495d56; margin-top:2px;">${escapeHtml(t.remark || '')}</div>
            ${isInProg && t.nextDate ? `
              <div style="margin-top:5px; padding:5px 8px; background:#fefce8; border:1px solid #fef08a; border-radius:5px; font-size:11px; color:#854d0e;">
                ⏳ <b>In-Progress Follow-up:</b> Next planned for <b>${fmt(t.nextDate)}</b> ${cycleCount > 0 ? `(Re-plan #${cycleCount})` : ''}
              </div>
            ` : ''}
            ${isResolved ? `
              <div style="margin-top:6px; padding:6px 10px; background:#f0faf5; border-radius:6px; border:1px solid #c0e7d5; font-size:11px; color:#087454;">
                <div style="font-weight:700;">✓ Representative Action: ${escapeHtml(t.resolutionType || 'Action Completed')}</div>
                <div style="color:#2a453b; margin-top:2px;">${escapeHtml(t.resolutionNote || 'Completed')}</div>
                <small style="color:#6d827a; font-size:10px;">By Representative: <b>${escapeHtml(t.resolvedBy || 'Helper')}</b> ${t.resolvedAt ? '· ' + fmt(t.resolvedAt.slice(0, 10)) : ''}</small>
              </div>
            ` : ''}
            ${t.history && t.history.length > 0 ? `
              <div style="margin-top:4px; font-size:10px; color:#6d827a;">
                <b>Follow-up Trail (${t.history.length}):</b> ${escapeHtml(t.history[t.history.length - 1].note || '')} <span style="color:#087454;">· by ${escapeHtml(t.history[t.history.length - 1].followper || '')}</span>
              </div>
            ` : ''}
          </td>
          <td>${escapeHtml(t.requestedBy || '—')}</td>
          <td><b style="color:#087454;">${escapeHtml(t.assignedHelper || '—')}</b></td>
          <td>${statusBadge}</td>
          <td>
            <div class="row-actions-inline">
              ${!isResolved ? `
                <button onclick="openResolveTicketModal('${t.id}')" class="row-action" style="background:#087454; color:#fff; font-weight:700; font-size:11px; padding:4px 8px;">Action / Follow-up ⏳</button>
              ` : `
                <button onclick="openResolveTicketModal('${t.id}')" class="row-action" style="background:#edf7f2; color:#087454; border:1px solid #c0e7d5; font-size:11px; padding:4px 8px;">👁️ Action Details</button>
              `}
              ${rowMoreButton([
                (!isResolved && currentUser && (currentUser.role === 'admin' || currentUser.role === 'superuser' || currentUser.email === 'devlope.vishal@gmail.com')) ? ['reassignTicket', t.id] : null,
                t.markaId ? ['history', t.markaId] : null,
                t.markaId ? ['bills', t.markaId] : null,
                t.markaId ? ['health', t.markaId] : null
              ])}
            </div>
          </td>
        </tr>
      `;
    }).join('') : '<tr><td colspan="8" style="text-align:center;color:#788882;padding:24px;">No help tickets found.</td></tr>';
  }
}

function getAllAssigneesList() {
  const set = new Set();
  // 1. All Doers / Followpers (clean names only)
  allFollowpers().forEach(f => {
    if (f && f !== 'Unassigned' && f !== 'all' && !f.includes('@')) set.add(f.trim());
  });
  // 2. All Senior CRR Persons
  allCrrs().forEach(c => {
    if (c && c !== 'Unassigned' && c !== 'all' && !c.includes('@')) set.add(c.trim());
  });
  // 3. All Masters
  allMasters().forEach(m => {
    if (m && m !== 'Unassigned' && m !== 'all' && !m.includes('@')) set.add(m.trim());
  });
  // 4. All Users (names only)
  const userList = (users && users.length > 0) ? users : DEFAULT_USERS;
  userList.forEach(u => {
    if (u.followperName && u.followperName !== 'all' && u.followperName !== 'Unassigned' && !u.followperName.includes('@')) {
      set.add(u.followperName.trim());
    }
  });
  ['Surendra', 'Sajjan', 'Mahavir', 'Girdharilal', 'Anil Sharma', 'Manish Agarwal', 'Ravi Kant Sharma',
   'Ravi Bhai', 'Nayan Bhai', 'Mahendra Bhai', 'Saurav Bhai', 'Bhavesh Bhai', 'Sales HOD', 'Account Team', 'CRM', 'Process Coordinator (PC)'].forEach(r => set.add(r));
  return Array.from(set).filter(n => n && !n.includes('@')).sort((a, b) => a.localeCompare(b));
}
window.getAllAssigneesList = getAllAssigneesList;

function openHelpTicketModal(optionalMarkaId) {
  const dt = document.getElementById('htDate');
  if (dt) dt.value = iso(today);
  
  const reqBy = document.getElementById('htRequestedBy');
  if (reqBy) reqBy.value = (currentUser ? (currentUser.followperName || currentUser.email) : 'Admin') || 'Admin';
  
  const mSelect = document.getElementById('htMarka');
  if (mSelect) {
    const list = [...activeMarkas()].sort((a, b) => (a.marka || '').localeCompare(b.marka || ''));
    mSelect.innerHTML = '<option value="">General (Not Specific to a Single Marka)...</option>' + 
      list.map(m => `<option value="${m.id}" ${optionalMarkaId === m.id ? 'selected' : ''}>${escapeHtml(partyLabel(m))} · ${escapeHtml(m.master)} (${escapeHtml(ownerOf(m))}) - ₹${money(totalOutstanding(m))}</option>`).join('');
    if (optionalMarkaId) mSelect.value = optionalMarkaId;
  }

  const helperSelect = document.getElementById('htAssignedHelper');
  if (helperSelect) {
    const helpers = getAllAssigneesList();
    helperSelect.innerHTML = '<option value="">Select Helper / Doer / Master / Admin...</option>' + 
      helpers.map(h => `<option value="${escapeHtml(h)}">${escapeHtml(h)}</option>`).join('');
  }

  const subj = document.getElementById('htSubject');
  if (subj) subj.value = '';
  const rem = document.getElementById('htRemark');
  if (rem) rem.value = '';

  openModal('helpTicketModal');
}
window.openHelpTicketModal = openHelpTicketModal;

function openReassignTicketModal(ticketId) {
  const t = (helpTickets || []).find(x => x.id === ticketId);
  if (!t) return toast('Ticket not found.');

  document.getElementById('reassignTicketId').value = ticketId;
  const sel = document.getElementById('reassignNewHelper');
  if (sel) {
    const list = getAllAssigneesList();
    sel.innerHTML = '<option value="">Select Assignee (Doer / User / Master)...</option>' + 
      list.map(h => `<option value="${escapeHtml(h)}" ${h === t.assignedHelper ? 'selected' : ''}>${escapeHtml(h)}</option>`).join('');
  }
  const noteEl = document.getElementById('reassignNote');
  if (noteEl) noteEl.value = '';

  openModal('reassignTicketModal');
}
window.openReassignTicketModal = openReassignTicketModal;

// Saves a help-ticket change made by a form or by the AI Assistant.
async function persistTicketChange({ ticket, marka, op }) {
  window.helpTickets = helpTickets;
  save();
  saveHelpTicketCloud(ticket);
  if (marka) saveMarkaCloud(marka);
  if (!isLocalServer()) return;
  try {
    if (op === 'create') {
      await fetch('/api/help-tickets/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ticket)
      });
    } else if (op === 'progress' || op === 'done') {
      const last = (ticket.history || [])[ticket.history.length - 1] || {};
      await fetch('/api/help-tickets/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: ticket.id,
          resolvedBy: last.followper || '',
          resolutionType: op === 'progress' ? 'Interim Follow-up' : ticket.resolutionType,
          resolutionNote: last.note || '',
          date: last.date || '',
          nextDate: op === 'progress' ? ticket.nextDate : '',
          markaId: ticket.markaId || '',
          logToHistory: !!marka,
          actionType: op
        })
      });
      await syncWithDatabase();
    }
  } catch (err) {
    console.warn('API error:', err);
  }
}
window.persistTicketChange = persistTicketChange;

async function saveReassignTicket(e) {
  e.preventDefault();
  if (!TicketActions.canReassign(currentUser)) return toast('Only admin or superuser can reassign tickets.');
  const ticketId = document.getElementById('reassignTicketId').value;
  const newHelper = document.getElementById('reassignNewHelper').value;
  const note = document.getElementById('reassignNote').value.trim();

  const r = TicketActions.reassignTicket({ helpTickets: helpTickets || [], markas }, ticketId, {
    newHelper,
    note,
    by: (currentUser ? currentUser.followperName : 'Admin') || 'Admin',
    date: iso(today)
  });
  if (r.error) return toast(r.error);

  await persistTicketChange({ ticket: r.ticket, marka: r.marka, op: 'reassign' });
  closeModal('reassignTicketModal');
  renderAll();
  toast(`✓ Help ticket successfully reassigned to ${newHelper}.`);
}
window.saveReassignTicket = saveReassignTicket;

async function saveHelpTicket(e) {
  e.preventDefault();
  if (!helpTickets) helpTickets = [];
  const assignedHelper = document.getElementById('htAssignedHelper').value;
  const r = TicketActions.createTicket({ helpTickets, markas }, {
    markaId: document.getElementById('htMarka').value || '',
    date: document.getElementById('htDate').value || iso(today),
    requestedBy: document.getElementById('htRequestedBy').value || (currentUser ? (currentUser.followperName || currentUser.email) : 'User') || 'User',
    assignedHelper,
    priority: document.getElementById('htPriority').value || 'Normal',
    subject: document.getElementById('htSubject').value,
    remark: document.getElementById('htRemark').value,
    now: Date.now()
  });
  if (r.error) return toast(r.error);

  await persistTicketChange({ ticket: r.ticket, marka: r.marka, op: 'create' });
  closeModal('helpTicketModal');
  renderAll();
  toast(`✓ Help ticket created and assigned to ${assignedHelper}.`);
}
window.saveHelpTicket = saveHelpTicket;

function switchTicketActionMode(mode) {
  const modeInput = document.getElementById('resolveTicketActionMode');
  if (modeInput) modeInput.value = mode;
  const isDone = mode === 'done';
  
  const btnDone = document.getElementById('btnTicketModeDone');
  const btnProg = document.getElementById('btnTicketModeProgress');
  if (btnDone) {
    btnDone.style.background = isDone ? '#087454' : '#e5e7eb';
    btnDone.style.color = isDone ? '#ffffff' : '#374151';
    btnDone.style.border = isDone ? '2px solid #087454' : '1px solid #d1d5db';
  }
  if (btnProg) {
    btnProg.style.background = !isDone ? '#d97706' : '#e5e7eb';
    btnProg.style.color = !isDone ? '#ffffff' : '#374151';
    btnProg.style.border = !isDone ? '2px solid #d97706' : '1px solid #d1d5db';
  }
  
  const helpText = document.getElementById('ticketModeHelpText');
  if (helpText) {
    if (isDone) {
      helpText.style.color = '#087454';
      helpText.innerHTML = '✓ Ticket will be marked as <b>COMPLETED / DONE</b>. No next follow-up date needed.';
    } else {
      helpText.style.color = '#b45309';
      helpText.innerHTML = '⏳ Ticket will stay <b>IN-PROGRESS</b>. Enter the next planned follow-up date.';
    }
  }

  const doneFields = document.getElementById('ticketDoneFields');
  if (doneFields) doneFields.style.display = isDone ? 'block' : 'none';
  
  const progFields = document.getElementById('ticketProgressFields');
  if (progFields) progFields.style.display = isDone ? 'none' : 'block';
  
  const nextDateInput = document.getElementById('resolveTicketNextDate');
  if (nextDateInput) {
    nextDateInput.required = !isDone;
    if (isDone) nextDateInput.value = '';
  }

  const submitBtn = document.getElementById('btnSubmitTicketAction');
  if (submitBtn) {
    submitBtn.textContent = isDone ? 'Mark Done (Action Completed) ✓' : 'Save In-Progress & Set Next Date ⏳';
    submitBtn.style.background = isDone ? '#087454' : '#d97706';
    submitBtn.style.color = '#ffffff';
  }

  const noteInput = document.getElementById('resolveTicketNote');
  if (noteInput) {
    noteInput.placeholder = isDone ? 'Explain the completed representative action...' : 'Explain the in-progress discussion and why next date is needed...';
  }
}
window.switchTicketActionMode = switchTicketActionMode;

function openResolveTicketModal(ticketId) {
  const t = (helpTickets || []).find(x => String(x.id) === String(ticketId));
  if (!t) {
    toast('Ticket not found.');
    return;
  }

  document.getElementById('resolveTicketId').value = t.id;
  document.getElementById('resolveTicketTitle').textContent = `Ticket: ${t.subject || 'Action'} · Party: ${ticketPartyLabel(t, 'General')} (Priority: ${t.priority || 'Normal'})`;
  document.getElementById('resolveTicketDate').value = iso(today);
  
  const nextDateInput = document.getElementById('resolveTicketNextDate');
  if (nextDateInput) {
    nextDateInput.value = t.nextDate || iso(new Date(today.getTime() + 2 * 86400000));
  }

  const sel = document.getElementById('resolveTicketBy');
  if (sel) {
    const helpers = allFollowpers().filter(x => x !== 'Unassigned');
    const defaultBy = t.assignedHelper || (currentUser ? currentUser.followperName : 'Admin') || 'Admin';
    sel.innerHTML = helpers.map(h => `<option value="${escapeHtml(h)}" ${h === defaultBy ? 'selected' : ''}>${escapeHtml(h)}</option>`).join('');
  }

  const actTypeSelect = document.getElementById('resolveTicketActionType');
  if (actTypeSelect) {
    actTypeSelect.value = t.resolutionType || 'Physical Field Visit & Discussion Completed';
  }

  const noteInput = document.getElementById('resolveTicketNote');
  if (noteInput) {
    noteInput.value = t.resolutionNote || t.remark || '';
  }

  const isAlreadyDone = (t.status || '').toLowerCase() === 'resolved';
  switchTicketActionMode(isAlreadyDone ? 'done' : 'progress');
  openModal('resolveTicketModal');
}
window.openResolveTicketModal = openResolveTicketModal;

async function saveResolveTicket(e) {
  e.preventDefault();
  const id = document.getElementById('resolveTicketId').value;
  const actionType = document.getElementById('resolveTicketActionMode')?.value || 'done';
  const date = document.getElementById('resolveTicketDate').value || iso(today);
  const resolvedBy = document.getElementById('resolveTicketBy').value;
  const resolutionType = document.getElementById('resolveTicketActionType')?.value || 'Other Representative Action';
  const resolutionNote = document.getElementById('resolveTicketNote').value.trim();
  const nextDate = actionType === 'done' ? '' : (document.getElementById('resolveTicketNextDate')?.value || '');
  const logToHistory = document.getElementById('resolveTicketLogToHistory')?.checked !== false;

  const store = { helpTickets: helpTickets || [], markas };
  const r = actionType === 'progress'
    ? TicketActions.progressTicket(store, id, { date, by: resolvedBy, note: resolutionNote, nextDate, logToHistory, allowResolved: true })
    : TicketActions.completeTicket(store, id, { date, by: resolvedBy, resolutionType, note: resolutionNote, logToHistory, now: Date.now(), allowResolved: true });
  if (r.error) return toast(r.error);

  await persistTicketChange({ ticket: r.ticket, marka: logToHistory ? r.marka : null, op: actionType === 'progress' ? 'progress' : 'done' });
  closeModal('resolveTicketModal');
  renderAll();
  toast(actionType === 'progress' ?
    `✓ In-Progress follow-up saved. Next follow-up re-planned for ${fmt(nextDate)}.` :
    `✓ Help Ticket marked Done with representative action (${resolutionType})!`
  );
}
window.saveResolveTicket = saveResolveTicket;

// ==========================================
// CRM ESCALATIONS (CLIENT COMPLAINTS & CLAIMS)
// ==========================================
function crmEscalationsView() {
  const container = document.getElementById('crmEscalations');
  if (!container) return;

  const curStatus = (F.crmStatus || 'All').trim();
  const curType = (F.crmType || 'all').trim();
  const isCrmUser = currentUser && currentUser.role === 'crm';
  const isAdmin = currentUser && (currentUser.role === 'admin' || currentUser.role === 'superuser');
  const isUserRole = currentUser && currentUser.role === 'user' && !isCrmUser && !isAdmin;

  const filterEl = document.getElementById('crmEscFilters');
  if (filterEl) {
    // Search + "Filters" button; Status / Category open on click (same as the other pages).
    const typeNames = { 'Claim Matter': 'Claim Matter', 'WhatsApp Complaint': 'WhatsApp Complaint', Escalated: 'Management Escalations' };
    const crmChips = [
      curStatus !== 'All' ? ['Status: ' + curStatus, "F.crmStatus = 'All'"] : null,
      curType !== 'all' ? ['Category: ' + (typeNames[curType] || curType), "F.crmType = 'all'"] : null
    ].filter(Boolean);
    redrawKeepingFocus(filterEl, `
      <div class="filter-mobile-search-row">
        <input type="text" class="filter-input search-input" placeholder="🔍 Search party / claim no. / remark..." value="${escapeHtml(F.crmSearch || '')}" oninput="F.crmSearch = this.value; crmEscalationsView();">
        <button type="button" class="filter-adv-toggle-btn ${crmChips.length ? 'has-active' : ''}" onclick="toggleAdvFilters(this)">
          ⚙ Filters <span class="filter-caret">▾</span> <span class="filter-count">${crmChips.length || ''}</span>
        </button>
      </div>
      <div class="filter-primary-row">
        <label class="f-field"><span>Status</span>
          <select class="filter-input" onchange="F.crmStatus = this.value; crmEscalationsView();">
            <option value="All" ${curStatus === 'All' ? 'selected' : ''}>All Statuses</option>
            <option value="Open" ${curStatus === 'Open' ? 'selected' : ''}>Open</option>
            <option value="Resolved" ${curStatus === 'Resolved' ? 'selected' : ''}>Resolved</option>
          </select>
        </label>
        <label class="f-field"><span>Category</span>
          <select class="filter-input" onchange="F.crmType = this.value; crmEscalationsView();">
            <option value="all" ${curType === 'all' ? 'selected' : ''}>All Types</option>
            <option value="Claim Matter" ${curType === 'Claim Matter' ? 'selected' : ''}>Claim Matter</option>
            <option value="WhatsApp Complaint" ${curType === 'WhatsApp Complaint' ? 'selected' : ''}>WhatsApp Complaint</option>
            <option value="Escalated" ${curType === 'Escalated' ? 'selected' : ''}>Management Escalations</option>
          </select>
        </label>
      </div>
      <div class="filter-chips">${crmChips.map(([label, reset]) => `<button type="button" class="filter-chip" onclick="${reset}; crmEscalationsView();">${escapeHtml(label)} <b>✕</b></button>`).join('')}</div>
    `);
  }

  // Each complaint once, with the status of its saved escalation (see list-filters.js).
  let allEscs = ListFilters.crmItems(markas, ownerOf);

  // Strict User Data Security: Two-Way Visibility for who created it, who is assigned to solve it, who resolved it, or party owner
  if (isUserRole) {
    const uName = (currentUser.followperName || '').toLowerCase().trim();
    allEscs = allEscs.filter(e => 
      (e.followper || '').toLowerCase().trim() === uName ||
      (e.escalatedTo || '').toLowerCase().trim() === uName ||
      (e.resolvedBy || '').toLowerCase().trim() === uName ||
      markas.some(m => m.id === e.markaId && (ownerOf(m) || '').toLowerCase().trim() === uName)
    );
  }

  // Filters
  const q = (F.crmSearch || '').toLowerCase().trim();
  let filteredEscs = allEscs.filter(e => {
    const statusMatch = curStatus === 'All' || (e.status || 'Open').toLowerCase() === curStatus.toLowerCase();
    const eType = (e.type || '').toLowerCase();
    let typeMatch = true;
    if (curType === 'Claim Matter') {
      typeMatch = eType.includes('claim') || eType.includes('matter');
    } else if (curType === 'WhatsApp Complaint') {
      typeMatch = eType.includes('whatsapp') || eType.includes('complaint');
    } else if (curType === 'Escalated') {
      typeMatch = eType.includes('escalat') || eType.includes('management');
    } else if (curType !== 'all') {
      typeMatch = eType === curType.toLowerCase();
    }
    const searchMatch = !q || ticketPartyLabel(e).toLowerCase().includes(q) || (e.remark || '').toLowerCase().includes(q) || (e.claimNumber || '').toLowerCase().includes(q);
    return statusMatch && typeMatch && searchMatch;
  });

  const { col, dir } = SORTS.crmEscalations || { col: 'date', dir: 'desc' };
  filteredEscs.sort((a, b) => {
    let va = a[col] || '', vb = b[col] || '';
    if (col === 'marka') { va = ticketPartyLabel(a); vb = ticketPartyLabel(b); }
    return compareVal(va, vb, dir);
  });
  updateSortIcons('crmEscalations');

  let openClaims = 0, openWa = 0, openEscs = 0, resolvedCount = 0;
  filteredEscs.forEach(e => {
    const isOpen = (e.status || 'Open').toLowerCase() === 'open';
    if (isOpen) {
      if (e.type === 'Claim Matter' || e.type === 'Claim / Complaint') openClaims++;
      else if (e.type === 'WhatsApp Complaint') openWa++;
      else openEscs++;
    } else {
      resolvedCount++;
    }
  });

  const crmOverall = [
    ['OPEN CLAIMS', openClaims.toLocaleString('en-IN'), 'Billing & rate claims'],
    ['OPEN WA COMPLAINTS', openWa.toLocaleString('en-IN'), 'WhatsApp customer tickets'],
    ['MANAGEMENT ESCALATIONS', openEscs.toLocaleString('en-IN'), 'Sales HOD / Master escalations'],
    ['RESOLVED & SETTLED', resolvedCount.toLocaleString('en-IN'), 'Settled complaints']
  ].map(x => `
    <div class="metric">
      <div class="metric-top"><span>${x[0]}</span></div>
      <strong>${x[1]}</strong>
      <small>${x[2]}</small>
    </div>
  `).join('');

  renderModuleDash('crmEscalations', () => {
    const s = ModuleSummary.crmSummary(filteredEscs, iso(today));
    return dashGrid([
      { tone: 'red', icon: '📢', label: 'Open complaints', value: dashNum(s.open), sub: 'claims / complaints open' },
      { tone: 'amber', icon: '🐢', label: 'Open 7+ days', value: dashNum(s.old), sub: 'open for a week or more' },
      { tone: 'blue', icon: '🆕', label: 'Logged today', value: dashNum(s.newToday), sub: 'logged today' },
      { tone: 'green', icon: '✅', label: 'Resolved today', value: dashNum(s.resolvedToday), sub: 'settled today' }
    ]) + `<div class="mdash-sub">Overall</div><div class="metrics mini mdash-overall">${crmOverall}</div>`;
  });

  const tableEl = document.getElementById('crmEscTable');
  if (tableEl) {
    tableEl.innerHTML = filteredEscs.length ? filteredEscs.map(e => {
      const isOpen = (e.status || 'Open').toLowerCase() === 'open';
      const badgeClass = (e.type === 'Claim Matter' || e.type === 'Claim / Complaint') ? 'overdue' : e.type === 'WhatsApp Complaint' ? 'active' : 'escalated';

      let refText = e.claimNumber || e.waComplaintNo || e.remark || '—';
      if (e.billIds && e.billIds.length > 0 && e.billsList) {
        const dates = e.billsList.filter(b => e.billIds.includes(b.id)).map(b => fmt(b.firstDate));
        if (dates.length > 0) refText += ` (Bills: ${dates.join(', ')})`;
      }

      return `
        <tr>
          <td>${fmt(e.date)}</td>
          <td><span class="case-name">${ticketPartyHtml(e)}</span></td>
          <td><span class="status ${badgeClass}">${escapeHtml(e.type)}</span></td>
          <td style="max-width:300px; font-size:12px;">
            <div style="font-weight:600; color:#182e25;">${escapeHtml(refText)}</div>
            <small style="color:#6d827a;">${escapeHtml(e.remark || '')}</small>
          </td>
          <td>${escapeHtml(e.followper)}</td>
          <td><b style="color:#087454;">${escapeHtml(e.escalatedTo || '—')}</b></td>
          <td><span class="status ${isOpen ? 'overdue' : 'closed'}">${isOpen ? 'OPEN' : 'RESOLVED ✓'}</span></td>
          <td style="font-size:11px;">
            ${!isOpen ? `
              <div style="color:#087454; font-weight:700;">${escapeHtml(e.resolutionType || 'Resolved')} ${e.settledAmount > 0 ? `(₹${e.settledAmount.toLocaleString('en-IN')})` : ''}</div>
              <div style="color:#495d56;">${escapeHtml(e.resolutionNote || 'Settled')}</div>
              <small style="color:#788882;">By ${escapeHtml(e.resolvedBy || 'Admin')} on ${fmt(e.resolvedDate)}</small>
            ` : '<span style="color:#788882;">Pending resolution</span>'}
          </td>
          <td>
            <div class="row-actions-inline">
              ${isOpen ? `
                <button onclick="openResolution('${e.markaId}', '${e.id}')" class="row-action" style="background:#087454; color:#fff; font-weight:700;">Resolve & Settle</button>
              ` : `
                <button onclick="openEscalationDetails('${e.markaId}', '${e.id}')" class="row-action" style="background:#edf7f2; color:#087454; border:1px solid #c0e7d5;">👁️ Details</button>
              `}
              ${rowMoreButton([['history', e.markaId], ['bills', e.markaId], ['health', e.markaId]])}
            </div>
          </td>
        </tr>
      `;
    }).join('') : '<tr><td colspan="9" style="text-align:center;color:#788882;padding:24px;">No CRM escalations found.</td></tr>';
  }
}

function openResolveEscalationModal(markaId, escId) {
  return openResolution(markaId, escId);
}
window.openResolveEscalationModal = openResolveEscalationModal;

async function saveResolveEscalation(e) {
  e.preventDefault();
  const markaId = document.getElementById('resolveEscMarkaId').value;
  const escId = document.getElementById('resolveEscId').value;
  const resolutionType = document.getElementById('resolveEscType').value;
  const settledAmount = +document.getElementById('resolveEscAmount').value || 0;
  const resolvedBy = document.getElementById('resolveEscBy').value;
  const resolutionNote = document.getElementById('resolveEscNote').value.trim();

  if (!resolutionNote) return toast('Please enter the resolution terms.');

  const m = markas.find(x => x.id === markaId);
  if (m) {
    if (!m.escalations) m.escalations = [];
    const esc = m.escalations.find(x => x.id === escId);
    if (esc) {
      esc.status = 'Resolved';
      esc.resolvedDate = iso(today);
      esc.resolutionType = resolutionType;
      esc.settledAmount = settledAmount;
      esc.resolutionNote = resolutionNote;
      esc.resolvedBy = resolvedBy;
    }

    if (!m.history) m.history = [];
    m.history.push({
      type: 'followup',
      date: iso(today),
      followper: resolvedBy,
      status: 'Claim Resolved',
      remark: `[${resolutionType}] ${resolutionNote} (Settled: ₹${money(settledAmount)}). Resolved by ${resolvedBy}.`
    });
    save();
    saveMarkaCloud(m);
  }

  if (isOnlineMode()) {
    try {
      await fetch('/api/escalations/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: escId, resolvedBy, resolutionNote, resolutionType, settledAmount })
      });
      await syncWithDatabase();
    } catch (err) {
      console.warn('API error:', err);
    }
  }

  closeModal('resolveEscModal');
  renderAll();
  toast('✓ CRM Escalation resolved and audit trail recorded.');
}
window.saveResolveEscalation = saveResolveEscalation;

// ==========================================
// FIELD VISITS & PARTY-WISE FOLLOW-UP HUB
// ==========================================
let visitSubtab = 'log';

function switchVisitSubtab(tab) {
  visitSubtab = tab;
  document.getElementById('tabVisitLog')?.classList.toggle('active', tab === 'log');
  document.getElementById('tabPartyMatrix')?.classList.toggle('active', tab === 'matrix');
  document.getElementById('tabDailySummary')?.classList.toggle('active', tab === 'summary');

  const logDiv = document.getElementById('visitSubtabLog');
  if (logDiv) logDiv.style.display = tab === 'log' ? '' : 'none';
  const matrixDiv = document.getElementById('visitSubtabMatrix');
  if (matrixDiv) matrixDiv.style.display = tab === 'matrix' ? '' : 'none';
  const summaryDiv = document.getElementById('visitSubtabSummary');
  if (summaryDiv) summaryDiv.style.display = tab === 'summary' ? '' : 'none';

  visitsView();
}
window.switchVisitSubtab = switchVisitSubtab;

function visitsView() {
  const container = document.getElementById('visits');
  if (!container) return;

  const isUserRole = currentUser && currentUser.role === 'user';
  const followpers = allFollowpers();
  const curDoer = (F.visitDoer || 'all').trim();

  const filterEl = document.getElementById('visitFilters');
  if (filterEl) {
    // Search + "Filters" button; Doer / dates open on click (same as the other pages).
    const visitActive = (!isUserRole && curDoer !== 'all' ? 1 : 0) + (F.visitFrom ? 1 : 0) + (F.visitTo ? 1 : 0);
    const visitChips = [
      !isUserRole && curDoer !== 'all' ? ['Doer: ' + curDoer, "F.visitDoer = 'all'"] : null,
      F.visitFrom || F.visitTo ? [`Date: ${F.visitFrom ? fmt(F.visitFrom) : '…'} → ${F.visitTo ? fmt(F.visitTo) : '…'}`, "F.visitFrom = ''; F.visitTo = ''"] : null
    ].filter(Boolean);
    redrawKeepingFocus(filterEl, `
      <div class="filter-mobile-search-row">
        <input type="text" class="filter-input search-input" placeholder="🔍 Search Party / Marka name..." value="${escapeHtml(F.visitSearch || '')}" oninput="F.visitSearch = this.value; visitsView();">
        <button type="button" class="filter-adv-toggle-btn ${visitActive ? 'has-active' : ''}" onclick="toggleAdvFilters(this)">
          ⚙ Filters <span class="filter-caret">▾</span> <span class="filter-count">${visitActive || ''}</span>
        </button>
      </div>
      <div class="filter-primary-row">
        <label class="f-field"><span>Doer / visitor</span>
          <select class="filter-input" onchange="F.visitDoer = this.value; visitsView();" ${isUserRole ? 'disabled' : ''}>
            ${isUserRole ? `<option value="${escapeHtml(currentUser.followperName)}">${escapeHtml(currentUser.followperName)}</option>` : `<option value="all">All Doers</option>` + followpers.map(f => `<option value="${escapeHtml(f)}" ${curDoer === f ? 'selected' : ''}>${escapeHtml(f)}</option>`).join('')}
          </select>
        </label>
        <label class="f-field"><span>From date</span>
          <input type="date" class="filter-input" value="${F.visitFrom || ''}" onchange="F.visitFrom = this.value; visitsView();">
        </label>
        <label class="f-field"><span>To date</span>
          <input type="date" class="filter-input" value="${F.visitTo || ''}" onchange="F.visitTo = this.value; visitsView();">
        </label>
        <button type="button" onclick="F.visitDoer='all'; F.visitFrom=''; F.visitTo=''; F.visitSearch=''; visitsView();" class="tiny-btn" style="margin:0; align-self:flex-end;">Clear</button>
      </div>
      <div class="filter-chips">${visitChips.map(([label, reset]) => `<button type="button" class="filter-chip" onclick="${reset}; visitsView();">${escapeHtml(label)} <b>✕</b></button>`).join('')}</div>
      <div id="visitFilterNote" class="dash-filter-note" style="display:none;"></div>
    `);
    renderFilterNote('visitFilterNote');
  }

  const activeMarkaList = filtered(activeMarkas());
  let allVisits = [];
  const todayIso = iso(today);

  markas.forEach(m => {
    (m.history || []).forEach((h, hIdx) => {
      const isVisit = (h.mode && (h.mode.toLowerCase().includes('person') || h.mode.toLowerCase().includes('visit')));
      if (isVisit) {
        allVisits.push({
          id: 'v_' + m.id + '_' + hIdx,
          markaId: m.id,
          marka: m.marka,
          master: m.master,
          owner: m.owner || ownerOf(m),
          date: ActivityLog.isoDate(h.date) || String(h.date || ''),
          followper: h.followper || ownerOf(m),
          contact: h.contact || h.visitPersonMet || 'Party In-charge',
          purpose: h.visitPurpose || (h.status === 'Promise to Pay' ? 'Payment Follow-up' : h.status === 'Payment Received' ? 'Payment Collection' : 'Field Discussion'),
          notes: h.visitNotes || h.remark || '',
          status: h.status,
          expected: h.expected || 0,
          promise: h.promise || '',
          amount: h.amount || 0,
          balance: totalOutstanding(m)
        });
      }
    });
  });

  if (isUserRole) {
    const uName = (currentUser.followperName || '').toLowerCase().trim();
    allVisits = allVisits.filter(v => (v.followper || '').toLowerCase().trim() === uName || (v.owner || '').toLowerCase().trim() === uName);
  }

  const q = (F.visitSearch || '').toLowerCase().trim();
  let filteredVisits = allVisits.filter(v => {
    const doerMatch = (curDoer === 'all' || ListFilters.sameName(v.followper, curDoer));
    const fromMatch = !F.visitFrom || v.date >= F.visitFrom;
    const toMatch = !F.visitTo || v.date <= F.visitTo;
    const searchMatch = !q || [v.marka, v.master, v.contact, v.notes].some(x => String(x || '').toLowerCase().includes(q));
    return doerMatch && fromMatch && toMatch && searchMatch;
  });

  const { col, dir } = SORTS.visits || { col: 'date', dir: 'desc' };
  filteredVisits.sort((a, b) => {
    let va = a[col] || '', vb = b[col] || '';
    if (col === 'marka') { va = a.marka; vb = b.marka; }
    return compareVal(va, vb, dir);
  });
  updateSortIcons('visits');

  const todayVisitsCount = filteredVisits.filter(v => v.date === todayIso).length;
  const uniquePartiesVisited = new Set(filteredVisits.map(v => v.marka)).size;
  const ptpsFromVisits = filteredVisits.filter(v => v.status === 'Promise to Pay').length;

  const visitOverall = [
    ['TOTAL FIELD VISITS', filteredVisits.length.toLocaleString('en-IN'), 'Filtered in-person visits'],
    ["TODAY'S FIELD VISITS", todayVisitsCount.toLocaleString('en-IN'), 'Visits completed today'],
    ['PARTIES VISITED', uniquePartiesVisited.toLocaleString('en-IN'), 'Distinct client locations'],
    ['PTP SECURED ON VISIT', ptpsFromVisits.toLocaleString('en-IN'), 'Commitments collected in person']
  ].map(x => `
    <div class="metric">
      <div class="metric-top"><span>${x[0]}</span></div>
      <strong>${x[1]}</strong>
      <small>${x[2]}</small>
    </div>
  `).join('');

  renderModuleDash('visits', () => {
    // Every party, also ones that paid in full today (their money counts too).
    const rows = ActivityLog.collectActivity(filtered(markas), { from: todayIso, to: todayIso, doer: curDoer === 'all' ? '' : curDoer, ownerOf });
    const c = ModuleSummary.contactCounts(rows);
    const ptpSub = !c.ptp.count ? 'no promises yet'
      : c.ptp.withAmount ? `${money(c.ptp.amount)} (${dashNum(c.ptp.withAmount)} with amount)`
      : 'amount not entered';
    return dashGrid([
      { tone: 'green', icon: '🚶', label: 'Visits today', value: dashNum(c.visits), sub: 'field visits today' },
      { tone: 'blue', icon: '📞', label: 'Calls today', value: dashNum(c.calls), sub: 'phone calls today' },
      { tone: 'teal', icon: '💬', label: 'WhatsApp today', value: dashNum(c.whatsapp), sub: 'WhatsApp follow-ups' },
      { tone: 'purple', icon: '🤝', label: 'Promises today', value: dashNum(c.ptp.count), sub: ptpSub },
      { tone: 'amber', icon: '💰', label: 'Collected today', value: money(c.paid.amount), sub: `${dashNum(c.paid.count)} payments` },
      { tone: 'red', icon: '📋', label: 'Total activity', value: dashNum(c.total), sub: 'all entries today' }
    ]) + `<div class="mdash-sub">Overall (visit log)</div><div class="metrics mini mdash-overall">${visitOverall}</div>`;
  });

  // Subtab 1: Daily Visit Log
  const visitTbody = document.getElementById('visitTable');
  if (visitTbody) {
    visitTbody.innerHTML = filteredVisits.length ? filteredVisits.map(v => {
      const isPtp = v.status === 'Promise to Pay';
      const isPaid = v.status === 'Payment Received';
      const badgeClass = isPaid ? 'closed' : isPtp ? 'active' : 'overdue';

      return `
        <tr>
          <td><b>${fmt(v.date)}</b></td>
          <td><b style="color:#087454;">${escapeHtml(v.followper)}</b></td>
          <td><span class="case-name">${escapeHtml(v.marka)}</span></td>
          <td>${escapeHtml(v.master)}</td>
          <td>${escapeHtml(v.contact)}</td>
          <td><span style="background:#e8f4ef; color:#087454; padding:2px 6px; border-radius:4px; font-weight:700; font-size:11px;">${escapeHtml(v.purpose)}</span></td>
          <td style="max-width:280px; font-size:12px;">
            <div style="color:#182e25; font-weight:500;">${escapeHtml(v.notes || 'Field visit completed.')}</div>
            ${isPtp && v.promise ? `<div style="color:#087454; font-size:11px; margin-top:2px;"><b>Promised:</b> ${money(v.expected)} on ${fmt(v.promise)}</div>` : ''}
            ${isPaid && v.amount ? `<div style="color:#087454; font-size:11px; margin-top:2px;"><b>Collected:</b> ${money(v.amount)}</div>` : ''}
          </td>
          <td><span class="status ${badgeClass}">${escapeHtml(v.status || 'Visited')}</span></td>
          <td>
            <div class="row-actions-inline">
            <button onclick="openFollowup('${v.markaId}')" class="row-action" style="background:#087454; color:#fff; font-weight:700;">+ Next Action</button>
            ${partyMoreButton(v.markaId)}
            </div>
          </td>
        </tr>
      `;
    }).join('') : '<tr><td colspan="9" style="text-align:center;color:#788882;padding:24px;">No field visits logged for the selected period.</td></tr>';
  }

  // Subtab 2: Party-wise (Marka-wise) Matrix — the Doer and Search boxes above apply here too
  const matrixTbody = document.getElementById('partyMatrixTable');
  // Only build the matrix (one row per party, thousands of cells) while its tab is open.
  if (matrixTbody && visitSubtab === 'matrix') {
    const matrixList = activeMarkaList.filter(m =>
      (curDoer === 'all' || ListFilters.sameName(ownerOf(m), curDoer)) &&
      (!q || [m.marka, m.master].some(x => String(x || '').toLowerCase().includes(q))));
    matrixTbody.innerHTML = matrixList.map(m => {
      const hist = m.history || [];
      const visits = hist.filter(h => h.mode && (h.mode.toLowerCase().includes('person') || h.mode.toLowerCase().includes('visit')));
      const calls = hist.filter(h => h.mode && h.mode.toLowerCase().includes('phone'));
      const wa = hist.filter(h => h.mode && h.mode.toLowerCase().includes('whatsapp'));
      const ptp = hist.filter(h => h.status === 'Promise to Pay');
      
      const lastVisit = visits.length ? visits[visits.length - 1].date : '';
      const lastFollow = hist.length ? hist[hist.length - 1].date : '';

      return `
        <tr>
          <td>
          <span class="case-name">${partyNameHtml(m)}</span>
          <span onclick="openBillDetails('${m.id}')" style="display:inline-block;margin-left:6px;cursor:pointer;background:#e8f4f0;color:#087454;padding:2px 7px;border-radius:10px;font-size:11px;font-weight:700;border:1px solid #bfe7d4;" title="Click to view all ${(m.bills||[]).length} bills">📄 ${(m.bills||[]).length} Bills ▾</span>
        </td>
          <td>${escapeHtml(m.master)}</td>
          <td><b style="color:#087454;">${escapeHtml(ownerOf(m))}</b></td>
          <td style="text-align:center; font-weight:700; ${visits.length > 0 ? 'color:#087454;' : 'color:#9ab0a6;'}">${visits.length}</td>
          <td style="text-align:center; color:#334d43;">${calls.length}</td>
          <td style="text-align:center; color:#334d43;">${wa.length}</td>
          <td>${lastVisit ? fmt(lastVisit) : '<span style="color:#9ab0a6;">—</span>'}</td>
          <td>${lastFollow ? fmt(lastFollow) : '<span style="color:#9ab0a6;">—</span>'}</td>
          <td style="text-align:center; font-weight:700;">${ptp.length}</td>
          <td class="money"><b>${money(totalOutstanding(m))}</b></td>
          <td>
            <div class="row-actions-inline">
            <button onclick="openFollowup('${m.id}')" class="row-action" style="background:#edf7f2; color:#087454; border:1px solid #c0e7d5; font-weight:700;">+ Visit / Call</button>
            ${partyMoreButton(m.id)}
            </div>
          </td>
        </tr>
      `;
    }).join('') || '<tr><td colspan="11" style="text-align:center;color:#788882;padding:24px;">No active parties found.</td></tr>';
  }

  // Subtab 3: Daily Activity Summary — counts per doer + every history entry
  const sumTbody = document.getElementById('dailySummaryTable');
  if (sumTbody) {
    try {
      renderActivitySummary(sumTbody, { isUserRole, curDoer, todayIso });
    } catch (err) {
      console.error('Daily activity summary failed:', err);
      sumTbody.innerHTML = '<tr><td colspan="9" style="text-align:center;color:#c44d48;padding:24px;">Could not build the activity summary. Please refresh the page; if it continues, send a screenshot.</td></tr>';
      const logEl = document.getElementById('activityLog');
      if (logEl) logEl.innerHTML = '';
    }
  }
}

// Quick periods for the Daily Activity Summary (they also set the page's From / To).
function setActivityRange(kind) {
  const d0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const days = n => iso(new Date(d0.getTime() - n * 86400000));
  if (kind === 'today') { F.visitFrom = iso(d0); F.visitTo = iso(d0); }
  else if (kind === 'week') { F.visitFrom = ''; F.visitTo = ''; }
  else if (kind === 'month') { F.visitFrom = iso(new Date(d0.getFullYear(), d0.getMonth(), 1)); F.visitTo = iso(d0); }
  else if (kind === 'quarter') { F.visitFrom = days(90); F.visitTo = iso(d0); }
  visitsView();
}
window.setActivityRange = setActivityRange;

const ACTIVITY_ICONS = { call: '📞', whatsapp: '💬', email: '✉️', visit: '🚶', payment: '💰', complaint: '⚠️', help: '🎫', fms: '✅', other: '📝' };
const ACTIVITY_LIMIT = 300;
const ACTIVITY_KIND_LABELS = { payment: 'Payment', ptp: 'PTP', call: 'Call', whatsapp: 'WhatsApp', visit: 'Visit', email: 'Email', complaint: 'Complaint', help: 'Help ticket', fms: 'FMS', other: 'Other' };
// Filters inside the activity history (type buttons, master, search, doer click).
const AF = { kind: 'all', master: '', search: '', doer: '' };
let lastActivityArgs = null;

function setActivityFilter(key, value) {
  if (key === 'doer' && AF.doer === value) value = '';
  if (key === 'clear') { AF.kind = 'all'; AF.master = ''; AF.search = ''; AF.doer = ''; }
  else AF[key] = value || (key === 'kind' ? 'all' : '');
  const sumTbody = document.getElementById('dailySummaryTable');
  if (sumTbody && lastActivityArgs) renderActivitySummary(sumTbody, lastActivityArgs);
}
window.setActivityFilter = setActivityFilter;

function renderActivitySummary(sumTbody, { isUserRole, curDoer, todayIso }) {
  lastActivityArgs = { isUserRole, curDoer, todayIso };
  // No dates chosen = the last 7 days; one date chosen = open range on the other side.
  const weekAgo = iso(new Date(today.getTime() - 6 * 86400000));
  const from = F.visitFrom || (F.visitTo ? '' : weekAgo);
  const to = F.visitTo || (F.visitFrom ? '' : todayIso);
  const doer = isUserRole ? (currentUser.followperName || '') : (curDoer === 'all' ? '' : curDoer);
  const allRows = ActivityLog.collectActivity(markas, { from, to, doer, search: F.visitSearch || '', ownerOf });
  // Master + search narrow everything; doer click + type buttons narrow the history.
  const scoped = ActivityLog.filterActivity(allRows, { master: AF.master, search: AF.search });
  const byDoer = ActivityLog.filterActivity(scoped, { doer: AF.doer });
  const rows = ActivityLog.filterActivity(byDoer, { kind: AF.kind });
  const summary = ActivityLog.summarize(scoped);
  renderActivityFilters(allRows, byDoer, rows);

  const label = document.getElementById('activityRangeLabel');
  if (label) {
    label.textContent = !F.visitFrom && !F.visitTo ? `Last 7 days · ${fmt(from)} → ${fmt(to)}`
      : from && to && from === to ? (from === todayIso ? `Today · ${fmt(from)}` : fmt(from))
      : `${from ? fmt(from) : 'Start'} → ${to ? fmt(to) : 'Today'}`;
  }

  const n = v => `<td style="text-align:center;${v ? 'font-weight:700;color:#087454;' : 'color:#9ab0a6;'}">${v}</td>`;
  sumTbody.innerHTML = summary.map(s => `
    <tr class="activity-doer-row${AF.doer && AF.doer.toLowerCase() === s.doer.toLowerCase() ? ' active' : ''}" data-doer="${escapeHtml(s.doer)}" onclick="setActivityFilter('doer', this.dataset.doer)" title="Show only ${escapeHtml(s.doer)}'s entries below">
      <td><b style="color:#087454;">${escapeHtml(s.doer)}</b></td>
      ${n(s.calls)}${n(s.whatsapp)}${n(s.visits)}${n(s.ptp)}
      <td style="text-align:center;${s.payments ? 'font-weight:700;color:#087454;' : 'color:#9ab0a6;'}">${s.payments ? `${s.payments} · ${money(s.paymentAmount)}` : 0}</td>
      ${n(s.complaints)}${n(s.help)}
      <td style="text-align:center;font-weight:800;">${s.total}</td>
    </tr>`).join('') || '<tr><td colspan="9" style="text-align:center;color:#788882;padding:24px;">No activity logged for this period.</td></tr>';

  const countEl = document.getElementById('activityCount');
  const plural = n => `${n.toLocaleString('en-IN')} ${n === 1 ? 'entry' : 'entries'}`;
  if (countEl) countEl.textContent = rows.length === allRows.length ? (rows.length ? plural(rows.length) : '') : `${rows.length.toLocaleString('en-IN')} of ${plural(allRows.length)}`;
  const logEl = document.getElementById('activityLog');
  if (!logEl) return;
  if (!rows.length) {
    logEl.innerHTML = allRows.length
      ? '<p class="activity-empty">No entries match these filters. <button type="button" class="filter-quick" onclick="setActivityFilter(&quot;clear&quot;)">Clear filters</button></p>'
      : '<p class="activity-empty">No follow-up history for this period. Pick other dates in From / To above.</p>';
    return;
  }
  const shown = rows.slice(0, ACTIVITY_LIMIT);
  const byDay = {};
  shown.forEach(r => { (byDay[r.date] = byDay[r.date] || []).push(r); });
  logEl.innerHTML = Object.keys(byDay).sort().reverse().map(day => `
    <div class="activity-day">
      <div class="activity-day-head">${fmt(day)} <span>${byDay[day].length} ${byDay[day].length === 1 ? 'entry' : 'entries'}</span></div>
      ${byDay[day].map(r => `
        <div class="activity-item kind-${r.kind}">
          <span class="activity-icon" aria-hidden="true">${ACTIVITY_ICONS[r.kind] || '📝'}</span>
          <div class="activity-main">
            <div class="activity-top">
              <button type="button" class="activity-party" onclick="openHistory('${escapeHtml(String(r.markaId))}')" title="Open this party's history">${escapeHtml(r.marka)}</button>
              <small>${escapeHtml(r.master)}</small>
              <span class="activity-status">${escapeHtml(r.status || r.kind)}</span>
            </div>
            <div class="activity-meta">by <b>${escapeHtml(r.doer)}</b>${r.mode ? ' · ' + escapeHtml(r.mode) : ''}${r.contact ? ' · with ' + escapeHtml(r.contact) : ''}</div>
            ${r.ptp && r.promise ? `<div class="activity-extra">PTP ${r.expected ? money(r.expected) + ' ' : ''}on ${fmt(r.promise)}</div>` : ''}
            ${r.kind === 'payment' && r.amount ? `<div class="activity-extra">Collected ${money(r.amount)}${r.ref ? ' · ref ' + escapeHtml(r.ref) : ''}</div>` : ''}
            ${r.remark ? `<div class="activity-remark">${escapeHtml(r.remark)}</div>` : ''}
          </div>
          <div class="activity-side">
            ${r.next ? `<small>Next: <b>${fmt(r.next)}</b></small>` : ''}
            <button type="button" onclick="openFollowup('${escapeHtml(String(r.markaId))}')" class="row-action">+ Next Action</button>
          </div>
        </div>`).join('')}
    </div>`).join('') + (rows.length > ACTIVITY_LIMIT ? `<p class="activity-empty">Showing the latest ${ACTIVITY_LIMIT} of ${rows.length.toLocaleString('en-IN')} entries. Narrow the dates to see the rest.</p>` : '');
}
window.visitsView = visitsView;

// Type buttons with counts, master list, doer chip and money totals.
function renderActivityFilters(allRows, byDoer, rows) {
  const counts = ActivityLog.kindCounts(byDoer);
  const kindsEl = document.getElementById('activityKinds');
  if (kindsEl) {
    const btn = (k, label, icon) => `<button type="button" class="activity-kind${AF.kind === k ? ' active' : ''}" onclick="setActivityFilter('kind', '${k}')">${icon ? icon + ' ' : ''}${label} <span>${counts[k].toLocaleString('en-IN')}</span></button>`;
    kindsEl.innerHTML = btn('all', 'All') + ActivityLog.KINDS
      .filter(k => counts[k] || AF.kind === k)
      .map(k => btn(k, ACTIVITY_KIND_LABELS[k], k === 'ptp' ? '🤝' : ACTIVITY_ICONS[k])).join('');
  }

  const masterEl = document.getElementById('activityMaster');
  if (masterEl) {
    const masters = [...new Set(allRows.map(r => r.master).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    if (AF.master && !masters.some(m => m.toLowerCase() === AF.master.toLowerCase())) masters.unshift(AF.master);
    masterEl.innerHTML = '<option value="">All masters</option>' + masters.map(m => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join('');
    masterEl.value = AF.master;
  }

  const searchEl = document.getElementById('activitySearch');
  if (searchEl && searchEl.value !== AF.search) searchEl.value = AF.search;

  const doerEl = document.getElementById('activityDoerChip');
  if (doerEl) {
    const filtered = AF.kind !== 'all' || AF.master || AF.search || AF.doer;
    doerEl.innerHTML = (AF.doer ? `<button type="button" class="filter-chip" onclick="setActivityFilter('doer', '')" title="Show everyone">Doer: ${escapeHtml(AF.doer)} ✕</button>` : '')
      + (filtered ? '<button type="button" class="filter-quick" onclick="setActivityFilter(&quot;clear&quot;)">Clear filters</button>' : '');
  }

  const totalsEl = document.getElementById('activityTotals');
  if (totalsEl) {
    const t = ActivityLog.totals(rows);
    const parts = [];
    if (t.payments) parts.push(`💰 ${t.payments} ${t.payments === 1 ? 'payment' : 'payments'} · <b>${money(t.collected)}</b> collected`);
    if (t.ptps) parts.push(`🤝 ${t.ptps} ${t.ptps === 1 ? 'promise' : 'promises'}${t.expected ? ` · <b>${money(t.expected)}</b> expected` : ''}`);
    totalsEl.innerHTML = parts.join('<span class="activity-totals-sep">|</span>');
    totalsEl.style.display = parts.length ? '' : 'none';
  }
}

function exportVisitsExcel() {
  const activeMarkaList = filtered(activeMarkas());
  const rows = [];
  activeMarkaList.forEach(m => {
    (m.history || []).forEach(h => {
      if (h.mode && (h.mode.toLowerCase().includes('person') || h.mode.toLowerCase().includes('visit'))) {
        rows.push({
          date: h.date,
          doer: h.followper || ownerOf(m),
          marka: m.marka,
          master: m.master,
          contact: h.contact || h.visitPersonMet || 'Party Rep',
          purpose: h.visitPurpose || 'Collection Follow-up',
          remarks: h.remark || '',
          status: h.status,
          balance: totalOutstanding(m)
        });
      }
    });
  });

  const table = `<table><tr><th>Visit Date</th><th>Doer (Visitor)</th><th>Marka / Party</th><th>Master</th><th>Person Met</th><th>Purpose</th><th>Remarks</th><th>Result</th><th>Outstanding (₹)</th></tr>${rows.map(r => `<tr><td>${r.date}</td><td>${r.doer}</td><td>${r.marka}</td><td>${r.master}</td><td>${r.contact}</td><td>${r.purpose}</td><td>${r.remarks}</td><td>${r.status}</td><td>${r.balance}</td></tr>`).join('')}</table>`;
  const blob = new Blob(['\ufeff' + table], { type: 'application/vnd.ms-excel' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `field-visits-report-${iso(today)}.xls`;
  a.click();
  URL.revokeObjectURL(a.href);
}
window.exportVisitsExcel = exportVisitsExcel;

function exportPartyMatrixExcel() {
  const list = filtered(activeMarkas());
  const rows = list.map(m => {
    const hist = m.history || [];
    const visits = hist.filter(h => h.mode && (h.mode.toLowerCase().includes('person') || h.mode.toLowerCase().includes('visit')));
    const calls = hist.filter(h => h.mode && h.mode.toLowerCase().includes('phone'));
    const wa = hist.filter(h => h.mode && h.mode.toLowerCase().includes('whatsapp'));
    return {
      marka: partyLabel(m),
      master: m.master,
      owner: ownerOf(m),
      visits: visits.length,
      calls: calls.length,
      wa: wa.length,
      lastVisit: visits.length ? visits[visits.length - 1].date : '',
      lastFollow: hist.length ? hist[hist.length - 1].date : '',
      balance: totalOutstanding(m)
    };
  });

  const table = `<table><tr><th>Marka / Party</th><th>Master</th><th>Assigned Doer</th><th>Total Visits</th><th>Total Calls</th><th>Total WhatsApp</th><th>Last Visit Date</th><th>Last Follow-up</th><th>Total Outstanding (₹)</th></tr>${rows.map(r => `<tr><td>${r.marka}</td><td>${r.master}</td><td>${r.owner}</td><td>${r.visits}</td><td>${r.calls}</td><td>${r.wa}</td><td>${r.lastVisit}</td><td>${r.lastFollow}</td><td>${r.balance}</td></tr>`).join('')}</table>`;
  const blob = new Blob(['\ufeff' + table], { type: 'application/vnd.ms-excel' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `party-wise-visit-matrix-${iso(today)}.xls`;
  a.click();
  URL.revokeObjectURL(a.href);
}
window.exportPartyMatrixExcel = exportPartyMatrixExcel;

// ==========================================
// MODALS & ACTIONS
// ==========================================

function openFollowup(markaId) {
  let m;
  if (markaId) {
    m = markas.find(x => x.id === markaId);
  } else {
    const active = activeMarkas();
    active.sort((a, b) => new Date(a.nextDate || '9999-12-31') - new Date(b.nextDate || '9999-12-31'));
    m = active[0];
  }
  if (!m) return toast('No Marka found.');
  
  populateFollowperDropdowns();

  const oldest = oldestDueDate(m);
  const gpDate = isLocked(m) ? addDaysToIso(oldest, 19) : null;
  const markaIdEl = document.getElementById('markaId');
  if (markaIdEl) markaIdEl.value = m.id;
  document.getElementById('followTitle').textContent = isLocked(m) 
    ? `⊘ GP LOCKED (${days(oldest)}d overdue) · Lock Date: ${fmt(gpDate)} · ${partyLabel(m)} · ${m.master} · Total: ${money(totalOutstanding(m))}`
    : `${partyLabel(m)} · ${m.master} · Oldest due: ${fmt(oldest)} · Total: ${money(totalOutstanding(m))}`;
  document.getElementById('plannedDate').value = m.nextDate || '';
  document.getElementById('followDate').value = iso(today);

  const followperEl = document.getElementById('followper');
  const currentOwner = ownerOf(m) === 'Unassigned' ? '' : ownerOf(m);
  if (followperEl) {
    if (currentOwner && !Array.from(followperEl.options).some(o => o.value === currentOwner)) {
      const opt = document.createElement('option');
      opt.value = currentOwner;
      opt.textContent = currentOwner;
      followperEl.appendChild(opt);
    }
    followperEl.value = currentOwner;
  }

  document.getElementById('contactPerson').value = '';
  document.getElementById('contactMode').value = 'Phone call';
  document.getElementById('actionStatus').value = 'Promise to Pay';
  document.getElementById('expected').value = m.expected || '';
  // An old promise date that has already passed is not offered again: PTP
  // copies the promise date into the next follow-up date.
  const promiseEl = document.getElementById('promiseDate');
  promiseEl.value = m.ptp && m.ptp >= iso(today) ? m.ptp : '';
  promiseEl.min = iso(today);
  
  // Next follow-up: 5 days before the first due date (2 days ahead when that
  // is close or past); only future dates can be picked.
  const nextEl = document.getElementById('nextDate');
  nextEl.value = FollowupActions.defaultNextDate(iso(today), oldest);
  nextEl.dataset.planned = nextEl.value;
  nextEl.min = addDaysToIso(iso(today), 1);
  delete nextEl.dataset.picked;
  delete nextEl.dataset.fromPayment;
  
  document.getElementById('remark').value = '';
  document.getElementById('claimNumber').value = '';
  if (document.getElementById('helpTicketSubject')) document.getElementById('helpTicketSubject').value = '';
  if (document.getElementById('helpTicketHelper')) document.getElementById('helpTicketHelper').value = '';
  if (document.getElementById('helpTicketPriority')) document.getElementById('helpTicketPriority').value = 'Normal';
  if (document.getElementById('escalateTo')) document.getElementById('escalateTo').value = '';
  if (document.getElementById('visitPersonMet')) document.getElementById('visitPersonMet').value = '';
  if (document.getElementById('visitNotes')) document.getElementById('visitNotes').value = '';
  
  // Populate All Invoices & Policy Due Dates table inside Follow-up Modal
  const fBillsWrap = document.getElementById('followupBillsTableWrap');
  const fBadge = document.getElementById('followupBillsCountBadge');
  if (fBillsWrap) {
    const bList = (m.bills || []).slice();
    if (fBadge) fBadge.textContent = `${bList.length} Invoices · Total: ${money(totalOutstanding(m))}`;
    if (!bList.length) {
      fBillsWrap.innerHTML = '<p style="color:#788882;margin:4px 0;">No invoices found for this Marka.</p>';
    } else {
      fBillsWrap.innerHTML = `
        <table style="width:100%;border-collapse:collapse;font-size:11.5px;">
          <thead>
            <tr style="border-bottom:1px solid #cbe7da;color:#355347;text-align:left;">
              <th style="padding:4px 6px;">BILL NO</th>
              <th style="padding:4px 6px;">BILL DATE</th>
              <th style="padding:4px 6px;">POLICY DUE</th>
              <th style="padding:4px 6px;">POLICY</th>
              <th style="padding:4px 6px;text-align:right;">BALANCE</th>
              <th style="padding:4px 6px;text-align:center;">STATUS</th>
            </tr>
          </thead>
          <tbody>
            ${bList.map(b => {
              const d = days(b.policyDate || b.firstDate);
              const statusStr = b.balance <= 0 ? '<span style="color:#087454;font-weight:700;">CLEARED</span>' :
                d > 0 ? `<span style="color:#c44d48;font-weight:700;">OVERDUE (${d}d)</span>` :
                d === 0 ? `<span style="color:#d97706;font-weight:700;">DUE TODAY</span>` :
                `<span style="color:#186149;font-weight:700;">UPCOMING (${Math.abs(d)}d)</span>`;
              return `
                <tr style="border-bottom:1px solid #eef5f1;">
                  <td style="padding:4px 6px;font-weight:700;">${(b.billNos || []).join(', ') || '—'}</td>
                  <td style="padding:4px 6px;">${fmt(b.firstDate)}</td>
                  <td style="padding:4px 6px;"><b>${fmt(b.policyDate || b.firstDate)}</b></td>
                  <td style="padding:4px 6px;">${escapeHtml(b.policyName || 'NET')}</td>
                  <td style="padding:4px 6px;text-align:right;font-weight:700;">${money(b.balance)}</td>
                  <td style="padding:4px 6px;text-align:center;">${statusStr}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      `;
    }
  }

  // Payment fields reset
  const payRefInput = document.getElementById('followPayRef');
  if (payRefInput) payRefInput.value = '';
  const payAmtInput = document.getElementById('followPayAmount');
  if (payAmtInput) payAmtInput.value = totalOutstanding(m) || '';
  const payTypeSelect = document.getElementById('followPayType');
  if (payTypeSelect) payTypeSelect.value = 'Full Payment';
  const payModeSelect = document.getElementById('followPayMode');
  if (payModeSelect) payModeSelect.value = 'cheque';
  const followReceiptFile = document.getElementById('followPayReceiptFile');
  if (followReceiptFile) followReceiptFile.value = '';
  const followReceiptPreview = document.getElementById('followPayReceiptPreview');
  if (followReceiptPreview) {
    followReceiptPreview.innerHTML = '';
    followReceiptPreview.style.display = 'none';
    delete followReceiptPreview.dataset.base64;
  }
  onFollowPayModeChange();
  
  // Render active bills for claim/complaint selection checklist
  const actBills = activeBills(m).sort((a,b) => a.firstDate.localeCompare(b.firstDate));
  const billChecklistHtml = actBills.map(b => `
    <div class="settle-bill-item" style="grid-template-columns: 28px 1fr 1fr; border-bottom:1px solid #edf1ef; padding:6px 0;">
      <input type="checkbox" class="claim-bill-check" data-bill-id="${b.id}">
      <div><b>Bill ${fmt(b.firstDate)}</b> <small>${(b.billNos || []).map(escapeHtml).join(', ')}</small></div>
      <div style="text-align:right;">Bal: ${money(b.balance)}</div>
    </div>
  `).join('');
  document.getElementById('claimComplaintBillList').innerHTML = billChecklistHtml || '<p class="modal-copy">No active bills to select.</p>';

  // FMS Pre-planned milestones is exclusively for PC / Admin. Hide from regular followpers.
  const isPcOrAdmin = currentUser && (currentUser.role === 'admin' || currentUser.role === 'superuser' || currentUser.role === 'pc');
  const fmsWidgetGroup = document.getElementById('followFmsMilestonesGroup');
  if (fmsWidgetGroup) {
    fmsWidgetGroup.style.display = isPcOrAdmin ? 'block' : 'none';
  }

  if (isPcOrAdmin) {
    const fmsTasks = getFmsTasks(m);
    const doneTasks = fmsTasks.filter(t => t.isDone).length;
    const badgeEl = document.getElementById('followFmsSummaryBadge');
    if (badgeEl) {
      badgeEl.textContent = `${doneTasks}/4 MILESTONES COMPLETED`;
    }
    const fmsListEl = document.getElementById('followFmsList');
    if (fmsListEl) {
      fmsListEl.innerHTML = fmsTasks.map(t => {
        let badge = '';
        if (t.isDone) {
          badge = `<span class="status closed" style="font-size:10px; padding:1px 6px;">✓ DONE (${t.score} pt)</span>`;
        } else if (t.status === 'Overdue') {
          badge = `<span class="status overdue" style="font-size:10px; padding:1px 6px;">OVERDUE (${t.delay}d)</span>`;
        } else {
          badge = `<span class="status" style="font-size:10px; padding:1px 6px; background:#e0ebe6; color:#2d4239;">PLANNED ${fmt(t.plannedDate)}</span>`;
        }

        return `
          <div style="flex:1; display:flex; justify-content:space-between; align-items:center; background:#fff; border:1px solid #e1eee8; border-radius:6px; padding:6px 10px; font-size:12px;">
            <div style="flex:1; min-width:0;">
              <div style="font-weight:700; color:#182e25;"><span style="color:#087454; font-family:'DM Mono', monospace; margin-right:4px;">${t.code}</span>${escapeHtml(t.name)}</div>
              <small style="color:#6d827a; font-size:10px;">Due +${t.offset}d (${fmt(t.plannedDate)}) · Responsible: <b>${escapeHtml(t.role)}</b> (${escapeHtml(t.responsibleName)})</small>
            </div>
            <div style="display:flex; align-items:center; gap:8px; margin-left:10px;">
              ${badge}
              ${t.isDone ? '' : `<button type="button" onclick="openFmsModal('${m.id}', '${t.code}')" style="background:#087454; color:#fff; border:none; border-radius:4px; padding:3px 8px; font-size:11px; cursor:pointer; font-weight:700;">Mark Done</button>`}
            </div>
          </div>
        `;
      }).join('');
    }
  }

  populateFollowPayBills(m);
  toggleConditionalFields();
  
  document.getElementById('modalHistory').innerHTML = renderHistoryTimeline(m);
  openModal('followupModal');
}

function openVisitModal(optionalMarkaId) {
  openFollowup(optionalMarkaId);
  const modeSelect = document.getElementById('contactMode');
  if (modeSelect) {
    modeSelect.value = 'In person (Field Visit)';
    toggleConditionalFields();
  }
}
window.openVisitModal = openVisitModal;

function onFollowPayModeChange() {
  const mode = document.getElementById('followPayMode') ? document.getElementById('followPayMode').value : 'cheque';
  const lbl = document.getElementById('followPayRefLabel');
  if (lbl) {
    if (mode === 'cheque') lbl.textContent = 'Cheque Number (Optional)';
    else if (mode === 'RTGS' || mode === 'NEFT' || mode === 'UPI') lbl.textContent = 'UTR / Transaction ID (Optional)';
    else if (mode === 'cash') lbl.textContent = 'Cash Receipt / Voucher No (Optional)';
    else lbl.textContent = 'Transaction / Cheque ID (Optional)';
  }
}

function onFollowPayTypeChange() {
  const pType = document.getElementById('followPayType') ? document.getElementById('followPayType').value : 'Full Payment';
  const mId = document.getElementById('markaId').value;
  const m = markas.find(x => x.id === mId || String(x.id) === String(mId));
  if (!m) return;
  const tot = totalOutstanding(m);
  const amtInput = document.getElementById('followPayAmount');
  if (!amtInput) return;
  
  if (pType === 'Full Payment') {
    amtInput.value = tot;
    updateFollowPayAllocations('amount');
  } else {
    if (+amtInput.value >= tot || !amtInput.value) {
      amtInput.value = Math.max(1, Math.floor(tot / 2));
    }
    updateFollowPayAllocations('amount');
  }
}

function populateFollowPayBills(m) {
  const container = document.getElementById('followPayBillsList');
  if (!container || !m) return;
  
  const bills = activeBills(m).sort((a, b) => a.firstDate.localeCompare(b.firstDate));
  const tot = totalOutstanding(m);
  if (!bills.length) {
    const advText = tot < 0 ? `Current Marka Balance: <b style="color:#087454;">Advance Credit ${money(Math.abs(tot))}</b>` : 'No pending unpaid invoices for this Marka.';
    container.innerHTML = `
      <div style="background:#edf7f2; border:1px solid #c0e7d5; padding:8px 10px; border-radius:6px; font-size:12px; color:#087454;">
        ${advText}
        <div style="margin-top:2px; font-size:11px; color:#334d43;">Payment received will be recorded as an <b>Advance Payment Credit</b>.</div>
      </div>
    `;
    return;
  }

  container.innerHTML = bills.map(b => `
    <div class="settle-bill-item" style="grid-template-columns: 28px 1fr 1fr 1fr; border-bottom:1px solid #edf1ef; padding:8px 0; align-items:center;">
      <input type="checkbox" class="follow-pay-check" data-bill-id="${b.id}" onchange="updateFollowPayAllocations('check')">
      <div>
        <b style="font-size:12px;">Bill ${fmt(b.firstDate)}</b>
        <small style="display:block; color:#75847e;">${(b.billNos || []).map(escapeHtml).join(', ') || 'No invoice ref'}</small>
      </div>
      <div style="font-size:12px; color:#495d56;">Bal: <b>${money(b.balance)}</b></div>
      <input type="number" class="follow-pay-amt" data-bill-id="${b.id}" value="0" min="0" max="${b.balance}" placeholder="Alloc amt" oninput="updateFollowPayAllocations('custom')" style="font-size:11px; padding:4px 6px;">
    </div>
  `).join('');
}

function updateFollowPayAllocations(source = 'amount') {
  const mId = document.getElementById('markaId').value;
  const m = markas.find(x => x.id === mId || String(x.id) === String(mId));
  if (!m) return;
  const bills = activeBills(m).sort((a,b) => a.firstDate.localeCompare(b.firstDate));
  const amtInput = document.getElementById('followPayAmount');
  if (!amtInput) return;
  let totalReceived = +amtInput.value || 0;
  
  if (source === 'amount') {
    let rem = totalReceived;
    bills.forEach(b => {
      const chk = document.querySelector(`.follow-pay-check[data-bill-id="${b.id}"]`);
      const input = document.querySelector(`.follow-pay-amt[data-bill-id="${b.id}"]`);
      if (!chk || !input) return;
      if (rem > 0) {
        const alloc = Math.min(rem, b.balance);
        chk.checked = true;
        input.value = alloc;
        rem -= alloc;
      } else {
        chk.checked = false;
        input.value = 0;
      }
    });
  } else if (source === 'check') {
    // When a checkbox state changes, zero out any unselected bill input
    bills.forEach(b => {
      const chk = document.querySelector(`.follow-pay-check[data-bill-id="${b.id}"]`);
      const input = document.querySelector(`.follow-pay-amt[data-bill-id="${b.id}"]`);
      if (chk && input) {
        if (!chk.checked) {
          input.value = 0;
        } else if (+input.value === 0) {
          input.value = b.balance;
        }
      }
    });
  } else if (source === 'custom') {
    bills.forEach(b => {
      const chk = document.querySelector(`.follow-pay-check[data-bill-id="${b.id}"]`);
      const input = document.querySelector(`.follow-pay-amt[data-bill-id="${b.id}"]`);
      if (chk && input) {
        const val = +input.value || 0;
        if (val > 0) chk.checked = true;
      }
    });
  }

  planNextAfterPayment(m);

  let allocatedSum = 0;
  let checkedCount = 0;
  document.querySelectorAll('.follow-pay-check:checked').forEach(chk => {
    const bId = chk.dataset.billId;
    const inp = document.querySelector(`.follow-pay-amt[data-bill-id="${bId}"]`);
    allocatedSum += inp ? (+inp.value || 0) : 0;
    checkedCount++;
  });
  
  const summaryEl = document.getElementById('followAllocationSummary');
  if (summaryEl) {
    const diff = totalReceived - allocatedSum;
    if (diff > 0) {
      if (allocatedSum > 0) {
        summaryEl.textContent = `${money(allocatedSum)} allocated across ${checkedCount} invoice(s) · ${money(diff)} Advance Credit · Matched ✓`;
      } else {
        summaryEl.textContent = `${money(diff)} Advance Payment Credit · Matched ✓`;
      }
      summaryEl.style.color = '#287553';
    } else if (diff === 0 && totalReceived > 0) {
      summaryEl.textContent = `${money(allocatedSum)} allocated across ${checkedCount} invoice(s) · Matched ✓`;
      summaryEl.style.color = '#287553';
    } else {
      summaryEl.textContent = `${money(allocatedSum)} allocated across ${checkedCount} invoice(s) · ${money(Math.abs(diff))} remaining`;
      summaryEl.style.color = '#c44d48';
    }
  }
}

// The bills ticked in the follow-up form's payment section, with their amounts.
function followPayAllocations() {
  return Array.from(document.querySelectorAll('.follow-pay-check:checked')).map(chk => {
    const inp = document.querySelector(`.follow-pay-amt[data-bill-id="${chk.dataset.billId}"]`);
    return { billId: chk.dataset.billId, amount: inp ? (+inp.value || 0) : 0 };
  });
}

// "Payment Received": the next follow-up date follows the bills this payment
// leaves open (no date when all dues are paid). A date the user picked stays.
function planNextAfterPayment(m) {
  const nd = document.getElementById('nextDate');
  if (!nd || !document.getElementById('actionStatus').value.includes('Payment Received')) return;
  const next = FollowupActions.nextAfterPayment(m.bills, {
    allocations: followPayAllocations(),
    payAmount: +(document.getElementById('followPayAmount')?.value || 0),
    today: iso(today)
  });
  nd.required = !!next;
  if (nd.dataset.picked) return;
  nd.value = next;
  nd.dataset.fromPayment = '1';
}

function previewReceiptImage(input, previewContainerId) {
  const container = document.getElementById(previewContainerId);
  if (!container) return;
  if (input.files && input.files[0]) {
    const file = input.files[0];
    const reader = new FileReader();
    reader.onload = function(e) {
      const rawDataUrl = e.target.result;
      const img = new Image();
      img.onload = function() {
        try {
          const maxDim = 800;
          let w = img.width, h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w > h) { h = Math.round((h * maxDim) / w); w = maxDim; }
            else { w = Math.round((w * maxDim) / h); h = maxDim; }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.65);
          
          container.innerHTML = `
            <div style="display:inline-flex; align-items:center; gap:8px; background:#edf7f2; border:1px solid #c0e7d5; padding:6px 10px; border-radius:6px; margin-top:4px;">
              <img src="${compressedDataUrl}" style="width:36px; height:36px; object-fit:cover; border-radius:4px; border:1px solid #087454;" alt="Receipt Preview">
              <div style="font-size:11px; text-align:left;">
                <b style="color:#087454;">✓ ${escapeHtml(file.name)}</b>
                <small style="display:block; color:#5b7067;">Optimized for fast sync</small>
              </div>
              <button type="button" onclick="openReceiptViewer('${escapeHtml(file.name)}', '${compressedDataUrl}')" class="btn-sm row-action" style="margin-left:auto;">👁️ View</button>
            </div>
          `;
          container.style.display = 'block';
          container.dataset.base64 = compressedDataUrl;
        } catch(err) {
          container.dataset.base64 = rawDataUrl;
          container.style.display = 'block';
        }
      };
      img.onerror = function() {
        container.dataset.base64 = rawDataUrl;
        container.style.display = 'block';
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  } else {
    container.innerHTML = '';
    container.style.display = 'none';
    delete container.dataset.base64;
  }
}
window.previewReceiptImage = previewReceiptImage;

// Receipt photos are saved in their own records (collectiq_receipts), not inside
// the party, so a party never grows past the live database's 1 MB limit. The
// party and the payment keep only a short reference "receipt:<id>".
const receiptCache = new Map();
function stashReceipt(dataUrl) {
  if (!dataUrl || !String(dataUrl).startsWith('data:image/') || !firestoreDb) return dataUrl || '';
  const id = 'rc_' + uid();
  receiptCache.set(id, dataUrl);
  firestoreDb.collection('collectiq_receipts').doc(id).set({
    id, image: dataUrl, createdAt: new Date().toISOString(),
    by: currentUser ? (currentUser.followperName || currentUser.email || '') : ''
  }).catch(err => reportCloudSaveError(err, 'Receipt photo'));
  return 'receipt:' + id;
}

// A receipt reference (or an old photo saved inside the party) as an image source.
async function receiptSrc(ref) {
  const r = String(ref || '');
  if (!r.startsWith('receipt:')) return r;
  const id = r.slice('receipt:'.length);
  if (receiptCache.has(id)) return receiptCache.get(id);
  if (!firestoreDb) return '';
  const snap = await firestoreDb.collection('collectiq_receipts').doc(id).get();
  const img = snap.exists ? (snap.data().image || '') : '';
  if (img) receiptCache.set(id, img);
  return img;
}

async function openReceiptViewer(title, imgSrc) {
  const tEl = document.getElementById('receiptViewTitle');
  const bEl = document.getElementById('receiptViewBody');
  if (tEl) tEl.textContent = title || 'Transaction Receipt';
  if (bEl) bEl.innerHTML = '<p class="modal-copy">Loading photo…</p>';
  openModal('receiptViewModal');
  let src = '';
  try { src = await receiptSrc(imgSrc); } catch (err) { console.warn('Receipt load failed:', err); }
  if (!bEl) return;
  bEl.innerHTML = /^data:image\//.test(src)
    ? `<img src="${src}" style="max-width:100%; max-height:440px; object-fit:contain; border-radius:8px; box-shadow:0 4px 16px rgba(0,0,0,0.15);" alt="Receipt">`
    : '<p class="modal-copy">Photo not found (check the internet and try again).</p>';
}
window.openReceiptViewer = openReceiptViewer;

function renderHistoryTimeline(m) {
  if (!m) return '<p class="modal-copy">No party selected.</p>';
  const hist = (m.history || []).slice();
  
  // Ensure all payments from payments array belonging to this Marka are displayed in timeline
  (payments || []).forEach(p => {
    if (p && PartyCheck.paymentBelongs(p, m, markas)) {
      const alreadyLogged = hist.some(h => (h.type === 'payment' || (h.amount && h.amount > 0)) && h.date === p.date && (+h.amount === +p.amount || (p.ref && p.ref !== 'N/A' && h.ref === p.ref)));
      if (!alreadyLogged) {
        hist.push({
          type: 'payment',
          date: p.date,
          status: 'Payment Received',
          remark: `Payment of ${money(p.amount)} recorded (${p.mode || 'Payment'} ref: ${p.ref || 'N/A'})`,
          amount: p.amount,
          ref: p.ref,
          receiptImage: p.receiptImage,
          followper: p.followper || ownerOf(m)
        });
      }
    }
  });

  const entries = hist.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  if (!entries.length) return '<p class="modal-copy">No conversations logged for this Marka.</p>';
  return entries.map(h => {
    const isResolved = h.status === 'Claim Resolved' || h.status === 'Resolved';
    const icon = h.type === 'payment' ? '₹' :
                 isResolved ? '✓' :
                 (h.status === 'Claim Matter' || h.status === 'WhatsApp Complaint' || h.status === 'Claim / Complaint') ? '⚠' :
                 (h.status === 'Escalated' || h.status === 'Help Ticket') ? '↗' : '✓';
    const iconClass = h.type === 'payment' ? 'payment' :
                      isResolved ? 'closed' :
                      (h.status === 'Claim Matter' || h.status === 'WhatsApp Complaint' || h.status === 'Claim / Complaint' || h.status === 'Escalated' || h.status === 'Help Ticket') ? 'escalated' : '';
    let meta = '';
    meta += `<span class="hist-meta"><b>Actual Date:</b> ${fmt(h.date)}</span> `;
    if (h.mode) meta += `<span class="hist-meta"><b>Mode:</b> ${escapeHtml(h.mode)}</span> `;
    if (h.contact) meta += `<span class="hist-meta"><b>Contact:</b> ${escapeHtml(h.contact)}</span> `;
    if (h.promise) meta += `<span class="hist-meta" style="color:#a86915;"><b>PTP Promise:</b> ${fmt(h.promise)}</span> `;
    if (h.expected) meta += `<span class="hist-meta"><b>Expected:</b> ${money(h.expected)}</span> `;
    if (h.claimNumber) meta += `<span class="hist-meta" style="color:#d85a54;"><b>Claim No:</b> ${escapeHtml(h.claimNumber)}</span> `;
    if (h.waComplaintNo) meta += `<span class="hist-meta" style="color:#d85a54;"><b>WA Complaint No:</b> ${escapeHtml(h.waComplaintNo)}</span> `;
    if (h.escalatedTo) meta += `<span class="hist-meta" style="color:#a86915;"><b>Escalated to:</b> ${escapeHtml(h.escalatedTo)}</span> `;
    if (h.amount) meta += `<span class="hist-meta" style="color:#2b5da6;"><b>Paid Amount:</b> ${money(h.amount)}</span> `;
    
    return `<div class="timeline" ${isResolved ? 'style="border-left: 3px solid #087454; background: #f7fbf9; padding: 10px; border-radius: 6px; margin-bottom: 8px;"' : ''}>
      <span class="time-icon ${iconClass}">${icon}</span>
      <div>
        <div style="display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:4px;">
          <div style="display:flex;align-items:center;gap:6px;">
            <b>${escapeHtml(h.status || h.type)} · ${escapeHtml(h.followper || h.via || ownerOf(m))}</b>
            ${isResolved ? '<span class="status closed" style="font-size:10px; padding:1px 6px;">RESOLVED ✓</span>' : ''}
          </div>
          <span style="font:600 11px 'DM Mono', monospace;color:#087454;">Actual: ${fmt(h.date)}</span>
        </div>
        <div style="margin: 4px 0 6px 0;">${meta}</div>
        <p style="margin: 4px 0; color:#334d43; line-height: 1.4;">${escapeHtml(h.remark || '')}</p>
      </div>
      <time style="font-size:10px;">${h.next ? 'Next Planned: ' + fmt(h.next) : h.type === 'erp-clear' ? 'From ERP sync' : 'Closed'}</time>
    </div>`;
  }).join('');
}

function toggleConditionalFields() {
  const val = document.getElementById('actionStatus').value;
  const isPtp = val.includes('Promise to Pay') || val === 'PTP';
  const isComplaint = val.includes('Complaint') || val.includes('Claim') || val.includes('Escalat');
  const isHelp = val.includes('Help Ticket') || val.includes('Internal Help') || val === 'Help';
  const isPayment = val.includes('Payment Received');

  const pGrp = document.getElementById('promiseGroup');
  if (pGrp) pGrp.style.display = isPtp ? '' : 'none';

  const cGrp = document.getElementById('complaintGroup');
  if (cGrp) cGrp.style.display = isComplaint ? '' : 'none';

  const hGrp = document.getElementById('helpTicketGroup');
  if (hGrp) hGrp.style.display = isHelp ? '' : 'none';

  // Case / PPL stops follow-ups, so it has no next date.
  const isCase = val === FollowupActions.CASE_STATUS;
  const nextInput = document.getElementById('nextDate');
  if (nextInput) {
    nextInput.required = !isCase;
    const nextLabel = nextInput.closest('label');
    if (nextLabel) nextLabel.style.display = isCase ? 'none' : '';
    // Not a payment after all: drop the date that was planned from it.
    if (!isPayment && nextInput.dataset.fromPayment) {
      delete nextInput.dataset.fromPayment;
      if (!nextInput.dataset.picked) nextInput.value = nextInput.dataset.planned || FollowupActions.defaultNextDate(iso(today));
    }
  }

  const modeVal = document.getElementById('contactMode') ? document.getElementById('contactMode').value : '';
  const visitGrp = document.getElementById('visitDetailsGroup');
  if (visitGrp) {
    visitGrp.style.display = (modeVal === 'In person (Field Visit)' || modeVal === 'In person') ? '' : 'none';
  }

  const payGroup = document.getElementById('followPaymentGroup');
  if (payGroup) {
    payGroup.style.display = isPayment ? '' : 'none';
    if (isPayment) {
      const pTypeSelect = document.getElementById('followPayType');
      if (pTypeSelect) {
        pTypeSelect.value = val === 'Payment Received' ? 'Full Payment' : 'Part Payment';
        onFollowPayTypeChange();
      }
    }
  }

  if (isPtp) {
    enforcePtpDate();
  }

  if (isComplaint) {
    const nd = document.getElementById('nextDate');
    if (nd) {
      const d5 = new Date(today.getTime() + 5 * 86400000);
      nd.value = iso(d5);
    }
    const sel = document.getElementById('escalateTo');
    if (sel) {
      sel.innerHTML = '<option value="">None (Keep with current Followper)</option>' +
        escalationTargets().map(t => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('');
    }
    const mId = document.getElementById('markaId').value;
    const m = markas.find(x => x.id === mId);
    const container = document.getElementById('claimComplaintBillList');
    if (container && m) {
      const bills = activeBills(m).sort((a,b) => a.firstDate.localeCompare(b.firstDate));
      container.innerHTML = bills.map(b => `
        <label style="display:flex; align-items:center; gap:8px; padding:4px 0; border-bottom:1px solid #f2e2de; font-size:12px; font-weight:normal; cursor:pointer;">
          <input type="checkbox" class="claim-bill-check" data-bill-id="${b.id}">
          <span>Bill ${fmt(b.firstDate)} (${(b.billNos || []).map(escapeHtml).join(', ') || 'Invoice'}) · Due: ${money(b.balance)}</span>
        </label>
      `).join('') || '<p class="modal-copy">No active bills.</p>';
    }
  }

  if (isHelp) {
    const hSel = document.getElementById('helpTicketHelper');
    if (hSel) {
      const helpers = getAllAssigneesList();
      hSel.innerHTML = '<option value="">Select Helper / Doer / Master...</option>' +
        helpers.map(h => `<option value="${escapeHtml(h)}">${escapeHtml(h)}</option>`).join('');
    }
  }
}

function enforcePtpDate() {
  const pd = document.getElementById('promiseDate');
  const nd = document.getElementById('nextDate');
  const stat = document.getElementById('actionStatus');
  if (stat && stat.value === 'Promise to Pay' && pd && pd.value) {
    // Follow up on the promised day; a promise for today is checked tomorrow.
    const tomorrow = addDaysToIso(iso(today), 1);
    nd.value = pd.value < tomorrow ? tomorrow : pd.value;
  }
}

// Saves a follow-up or FMS change made by a form or by the AI Assistant.
// Resolves to the message the forms show.
// A payment changes the party's bills, so the payment record is saved only after
// the party (with its reduced bills) is safely in the live database. If the
// database refuses, this PC goes back to the saved party, so the screen and the
// database agree, and staff are told to enter the payment again.
async function savePartyWithPayment(m, payment) {
  const ok = await saveMarkaCloud(m, payment);
  if (ok) {
    if (payment) {
      // Open help tickets of this party show "payment received" to the person
      // who raised them and the helper, with a line in the ticket history.
      const touched = TicketActions.notePaymentOnTickets({ markas, helpTickets }, m, payment, { money });
      if (touched.length) {
        touched.forEach(t => saveHelpTicketCloud(t));
        save(true);
        renderAll();
      }
    }
    return true;
  }
  const seen = cloudBase.get(String(m.id));
  if (seen) {
    const i = markas.indexOf(m);
    if (i !== -1) markas[i] = PartySync.clone(seen);
    if (payment) payments = payments.filter(p => p !== payment && String(p.id) !== String(payment.id));
    save(true);
    renderAll();
  }
  if (payment && payment.source === DecentPayments.SOURCE) return false; // the sync window lists these
  toast(`❌ Payment for ${m.marka} was NOT saved in the live database. Please check the internet and enter it again.`, 12000);
  return false;
}

async function persistFollowupChange({ marka, payload, payment }) {
  save();
  if (payment) {
    if (!(await savePartyWithPayment(marka, payment))) return '❌ Payment NOT saved. Please enter it again.';
  } else {
    saveMarkaCloud(marka);
  }
  if (!payload) return '✓ Saved.';
  if (isLocalServer()) {
    try {
      const res = await fetch('/api/followup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        await syncWithDatabase();
        return '✓ Follow-up conversation saved to SQLite database.';
      }
      const err = await res.json().catch(() => ({}));
      return 'Notice: ' + (err.error || 'Saved');
    } catch (err) {
      console.warn('SQLite sync notice:', err);
      return '✓ Follow-up conversation saved.';
    }
  }
  return firestoreDb ? '✓ Follow-up conversation saved & synced to Cloud DB.' : '✓ Follow-up conversation saved.';
}
window.persistFollowupChange = persistFollowupChange;

async function saveFollowup(e) {
  e.preventDefault();
  const mId = document.getElementById('markaId')?.value;
  let m = markas.find(x => x.id === mId || String(x.id) === String(mId));
  if (!m) {
    return toast('Error: Please select or re-open the follow-up dialog.');
  }
  
  const statusVal = document.getElementById('actionStatus').value;
  const followper = document.getElementById('followper').value;
  const followDate = document.getElementById('followDate').value;
  const contactPerson = document.getElementById('contactPerson').value;
  const contactMode = document.getElementById('contactMode').value;
  const remark = document.getElementById('remark').value;
  const expected = +document.getElementById('expected').value || 0;
  const promiseDate = document.getElementById('promiseDate').value || '';
  const nextDate = document.getElementById('nextDate').value;

  const isPtp = statusVal.includes('Promise to Pay') || statusVal === 'PTP';
  const isComplaint = statusVal.includes('Complaint') || statusVal.includes('Claim') || statusVal.includes('Escalat');
  const isHelp = statusVal.includes('Help Ticket') || statusVal.includes('Internal Help') || statusVal === 'Help';
  const isPayment = statusVal.includes('Payment Received');

  const claimNumber = (document.getElementById('claimNumber')?.value || '').trim();
  let escalateTo = (document.getElementById('escalateTo')?.value || '').trim();
  if (isComplaint && !escalateTo) {
    escalateTo = 'CRM';
  }

  const helperName = document.getElementById('helpTicketHelper')?.value || '';
  const helpPriority = document.getElementById('helpTicketPriority')?.value || 'Normal';
  const helpSubject = (document.getElementById('helpTicketSubject')?.value || '').trim() || remark.slice(0, 50) || 'Task Assistance Request';

  if (isHelp && !helperName) {
    return toast('Please select who to assign the Help Ticket to.');
  }

  if (isPtp && !promiseDate) {
    return toast('Promise date is required for PTP.');
  }

  if (statusVal === FollowupActions.CASE_STATUS) {
    const r = FollowupActions.applyCaseFollowup(m, {
      date: followDate, followper, contactPerson, contactMode, remark, ownerFallback: ownerOf(m),
      visit: {
        purpose: document.getElementById('visitPurpose')?.value || '',
        personMet: document.getElementById('visitPersonMet')?.value || '',
        notes: document.getElementById('visitNotes')?.value || ''
      }
    });
    if (r.error) return toast(r.error);
    const saving = persistFollowupChange({ marka: m, payload: r.payload });
    closeModal('followupModal');
    renderAll();
    const msg = await saving;
    toast(`${msg} ${m.marka} moved to Case / PPL; follow-ups stopped.`);
    return;
  }

  // Only a payment that clears all dues closes the follow-up; otherwise a next date is needed.
  const closesFollowup = isPayment && (+(document.getElementById('followPayAmount')?.value || 0)) >= totalOutstanding(m);
  const dateError = FollowupActions.checkFollowupDates({ today: iso(today), promiseDate, nextDate: nextDate || (isPtp ? promiseDate : ''), isPtp, nextRequired: !closesFollowup });
  if (dateError) return toast(dateError);

  if (isPtp) {
    const r = FollowupActions.applyPtpFollowup(m, {
      today: iso(today), date: followDate, followper, contactPerson, contactMode, expected, promiseDate, nextDate, remark,
      ownerFallback: ownerOf(m),
      visit: {
        purpose: document.getElementById('visitPurpose')?.value || '',
        personMet: document.getElementById('visitPersonMet')?.value || '',
        notes: document.getElementById('visitNotes')?.value || ''
      }
    });
    if (r.error) return toast(r.error);
    const saving = persistFollowupChange({ marka: m, payload: r.payload });
    closeModal('followupModal');
    renderAll();
    toast(await saving);
    return;
  }

  const visit = {
    purpose: document.getElementById('visitPurpose')?.value || '',
    personMet: document.getElementById('visitPersonMet')?.value || '',
    notes: document.getElementById('visitNotes')?.value || ''
  };

  if (isPayment) {
    const allocations = followPayAllocations();
    const r = FollowupActions.applyPaymentFollowup(m, payments, {
      today: iso(today), date: followDate, followper, contactPerson, contactMode, remark, expected, promiseDate, nextDate,
      payRef: document.getElementById('followPayRef')?.value || '',
      payMode: document.getElementById('followPayMode')?.value || 'cheque',
      payType: document.getElementById('followPayType')?.value || 'Part Payment',
      payAmount: +(document.getElementById('followPayAmount')?.value || 0),
      allocations,
      receiptImage: document.getElementById('followPayReceiptPreview')?.dataset?.base64 || '',
      ownerFallback: ownerOf(m),
      paymentFollowperFallback: (currentUser ? currentUser.followperName : '') || ownerOf(m),
      newId: uid, money, now: Date.now(), visit
    });
    if (r.error) return toast(r.error);
    // The photo goes to its own record; the payment and the history line keep a reference.
    if (r.payment && r.payment.receiptImage) {
      const ref = stashReceipt(r.payment.receiptImage);
      r.payment.receiptImage = ref;
      if (r.entry) r.entry.receiptImage = ref;
    }
    const saving = persistFollowupChange({ marka: m, payload: r.payload, payment: r.payment });
    closeModal('followupModal');
    renderAll();
    toast(await saving);
    return;
  }

  if (isComplaint) {
    const r = FollowupActions.applyComplaintFollowup(m, {
      status: statusVal, date: followDate, followper, contactPerson, contactMode, remark, expected, promiseDate, nextDate,
      claimNumber, escalateTo,
      billIds: Array.from(document.querySelectorAll('.claim-bill-check:checked')).map(el => isNaN(+el.dataset.billId) ? el.dataset.billId : +el.dataset.billId),
      minNext: iso(new Date(today.getTime() + 5 * 86400000)),
      newEscId: () => 'e_' + Date.now().toString(36) + Math.random().toString(36).substr(2, 4),
      visit
    });
    if (r.error) return toast(r.error);
    const saving = persistFollowupChange({ marka: m, payload: r.payload });
    closeModal('followupModal');
    renderAll();
    toast(await saving);
    return;
  }

  // Gather selected bill IDs for Complaint / Claim
  let billIds = [];
  if (isComplaint) {
    const checked = document.querySelectorAll('.claim-bill-check:checked');
    billIds = Array.from(checked).map(el => isNaN(+el.dataset.billId) ? el.dataset.billId : +el.dataset.billId);
  }

  // Gather Payment Allocations if Payment Received / Part Payment
  let payRef = '';
  let payMode = 'cheque';
  let payType = 'Part Payment';
  let payAmount = 0;
  let allocations = [];

  if (isPayment) {
    payRef = (document.getElementById('followPayRef')?.value || '').trim() || 'N/A';
    payMode = document.getElementById('followPayMode')?.value || 'cheque';
    payType = document.getElementById('followPayType')?.value || 'Part Payment';
    payAmount = +(document.getElementById('followPayAmount')?.value || 0);

    if (payAmount <= 0) {
      return toast('Please enter a valid received payment amount.');
    }

    const checks = document.querySelectorAll('.follow-pay-check:checked');
    checks.forEach(chk => {
      const bId = chk.dataset.billId;
      const b = m.bills.find(x => String(x.id) === String(bId));
      const inp = document.querySelector(`.follow-pay-amt[data-bill-id="${bId}"]`);
      const amt = inp ? Math.min(+inp.value || 0, b.balance) : 0;
      if (b && amt > 0) {
        allocations.push({ billId: b.id, amount: amt, settled: (b.balance - amt) === 0 });
      }
    });

    const totalAllocated = allocations.reduce((sum, a) => sum + a.amount, 0);
    if (activeBills(m).length > 0 && allocations.length === 0 && payAmount < totalOutstanding(m)) {
      return toast('Please allocate payment against at least one invoice.');
    }

    const advanceAmount = Math.max(0, payAmount - totalAllocated);
    if (advanceAmount > 0) {
      const advBillId = 'adv_' + uid();
      if (!m.bills) m.bills = [];
      const advRefNo = (payRef && payRef !== 'N/A') ? `ADV/${payRef}` : `ADV/${Date.now().toString().slice(-4)}`;
      m.bills.push({
        id: advBillId,
        firstDate: followDate,
        balance: -advanceAmount,
        sourceAmount: -advanceAmount,
        billCount: 1,
        billNos: [advRefNo],
        policyDate: followDate,
        policyName: 'ADVANCE PAYMENT'
      });
      allocations.push({
        billId: advBillId,
        amount: advanceAmount,
        settled: true,
        isAdvance: true
      });
    }
  }

  const receiptImage = stashReceipt(document.getElementById('followPayReceiptPreview')?.dataset?.base64 || '');
  // Apply updates locally and save to localStorage immediately
  let newPaymentRecord = null;
  if (isPayment) {
    allocations.forEach(a => {
      const b = m.bills.find(x => String(x.id) === String(a.billId));
      if (b && !a.isAdvance) {
        b.balance = Math.max(0, b.balance - a.amount);
      }
    });

    newPaymentRecord = {
      id: uid(),
      date: followDate,
      ref: payRef,
      mode: payMode,
      amount: payAmount,
      marka: m.marka,
      markaId: m.id,
      master: m.master || '',
      receiptImage: receiptImage,
      followper: followper || (currentUser ? currentUser.followperName : '') || ownerOf(m),
      allocations: allocations.map(a => ({
        billId: a.billId,
        amount: a.amount,
        settled: !!a.settled,
        isAdvance: !!a.isAdvance
      }))
    };
    payments.push(newPaymentRecord);
  }

  const stillDue = totalOutstanding(m);
  let finalStatus = statusVal;
  let finalNext = nextDate || (isPtp ? promiseDate : autoNextDate(m, 2));
  let finalRemark = remark;

  if (isComplaint) {
    const min5Date = iso(new Date(today.getTime() + 5 * 86400000));
    if (!finalNext || finalNext < min5Date) {
      finalNext = min5Date;
    }
  }

  if (isHelp) {
    finalRemark = `[Help Ticket: ${helpSubject}] Assigned to: ${helperName}. ${remark ? 'Note: ' + remark : ''}`.trim();
  }

  if (isPayment) {
    if (stillDue < 0) {
      finalStatus = 'Advance Payment';
      finalNext = '';
      finalRemark = finalRemark || `Payment ${money(payAmount)} received (${payMode} ref: ${payRef}). Advance credit balance: ${money(Math.abs(stillDue))}. Follow-up closed.`;
    } else if (stillDue === 0) {
      finalStatus = 'Payment Received';
      finalNext = '';
      finalRemark = finalRemark || `Full payment ${money(payAmount)} received (${payMode} ref: ${payRef}). All dues cleared.`;
    } else {
      finalStatus = 'Payment Received';
      finalNext = nextDate || autoNextDate(m, 2);
      finalRemark = finalRemark || `Payment ${money(payAmount)} received (${payMode} ref: ${payRef}); ${money(stillDue)} still due.`;
    }
  }

  const isFieldVisit = (contactMode && (contactMode.toLowerCase().includes('person') || contactMode.toLowerCase().includes('visit')));
  const visitPurpose = isFieldVisit ? (document.getElementById('visitPurpose')?.value || 'Payment Collection') : '';
  const visitPersonMet = isFieldVisit ? (document.getElementById('visitPersonMet')?.value || contactPerson || '') : '';
  const visitNotes = isFieldVisit ? (document.getElementById('visitNotes')?.value || '') : '';

  const h = {
    type: isPayment ? 'payment' : 'followup',
    date: followDate,
    followper,
    status: finalStatus,
    contact: contactPerson,
    mode: contactMode,
    remark: finalRemark,
    expected,
    promise: promiseDate,
    next: finalNext,
    claimNumber: isComplaint ? (claimNumber || remark.slice(0, 50)) : '',
    waComplaintNo: (statusVal === 'WhatsApp Complaint' ? claimNumber : ''),
    escalatedTo: isComplaint ? escalateTo : '',
    visitPurpose,
    visitPersonMet,
    visitNotes,
    billIds,
    amount: payAmount || 0,
    ref: payRef,
    receiptImage: receiptImage,
    allocations
  };

  m.lastDate = h.date;
  m.lastStatus = h.status;
  m.remark = h.remark;
  m.expected = h.expected;
  m.ptp = h.promise;
  m.nextDate = m.casePpl ? '' : h.next;
  
  if (isComplaint && escalateTo) {
    m.owner = escalateTo;
  } else if (!isHelp) {
    m.owner = h.followper || ownerOf(m) || 'Unassigned';
  }
  if (!m.history) m.history = [];
  m.history.push(h);

  // 1. If Internal Help Ticket -> STRICTLY save into helpTickets table / array
  let ticketObj = null;
  if (isHelp) {
    ticketObj = {
      id: 'ht_' + Date.now().toString(36) + Math.random().toString(36).substr(2, 4),
      markaId: m.id,
      markaName: m.marka,
      date: followDate,
      requestedBy: followper || (currentUser ? currentUser.followperName : 'User') || 'User',
      assignedHelper: helperName,
      priority: helpPriority,
      subject: helpSubject,
      remark: remark,
      status: 'Open',
      createdAt: new Date().toISOString()
    };
    if (!helpTickets) helpTickets = [];
    helpTickets.unshift(ticketObj);
    localSet('collectiq_help_tickets_v4', JSON.stringify(helpTickets));
    window.helpTickets = helpTickets;
    m.activeHelpTicketId = ticketObj.id;
    if (isOnlineMode()) {
      fetch('/api/help-tickets/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ticketObj)
      }).catch(err => console.warn('API error:', err));
    }
  } 
  // 2. If Customer Complaint / Claim / Management Escalation -> STRICTLY save into m.escalations
  else if (isComplaint) {
    if (!m.escalations) m.escalations = [];
    const escType = (statusVal === 'WhatsApp Complaint') ? 'WhatsApp Complaint' :
                    (statusVal.includes('Escalat')) ? 'Escalated' : 'Claim Matter';
    const generatedEscId = 'e_' + Date.now().toString(36) + Math.random().toString(36).substr(2, 4);
    m.escalations.push({
      id: generatedEscId,
      date: h.date,
      type: escType,
      claimNumber: claimNumber || remark.slice(0, 50),
      waComplaintNo: (statusVal === 'WhatsApp Complaint' ? claimNumber : ''),
      escalatedTo: escalateTo,
      followper: h.followper,
      status: 'Open',
      remark: h.remark,
      billIds
    });
  }

  save();
  if (isPayment && newPaymentRecord) savePartyWithPayment(m, newPaymentRecord);
  else saveMarkaCloud(m);
  if (isHelp && ticketObj) {
    saveHelpTicketCloud(ticketObj);
  }
  closeModal('followupModal');
  renderAll();

  const payload = {
    markaId: m.id,
    escId: isComplaint ? (m.escalations[m.escalations.length - 1]?.id) : undefined,
    followDate,
    followper,
    contactPerson,
    contactMode,
    actionStatus: statusVal,
    expected,
    promiseDate,
    nextDate: finalNext,
    remark: finalRemark,
    claimNumber: isComplaint ? (claimNumber || remark.slice(0, 50)) : '',
    waComplaintNo: (statusVal === 'WhatsApp Complaint' ? claimNumber : ''),
    escalateTo: isComplaint ? escalateTo : '',
    billIds,
    payRef,
    payMode,
    payType,
    payAmount,
    allocations
  };

  if (isLocalServer()) {
    try {
      const res = await fetch('/api/followup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        await syncWithDatabase();
        toast('✓ Follow-up conversation saved to SQLite database.');
      } else {
        const err = await res.json();
        toast('Notice: ' + (err.error || 'Saved'));
      }
    } catch (err) {
      console.warn('SQLite sync notice:', err);
      toast('✓ Follow-up conversation saved.');
    }
  } else if (firestoreDb) {
    toast('✓ Follow-up conversation saved & synced to Cloud DB.');
  } else {
    toast('✓ Follow-up conversation saved.');
  }
}

function openPayment(optionalMarkaId) {
  document.getElementById('payDate').value = iso(today);
  document.getElementById('payRef').value = '';
  document.getElementById('payAmount').value = '';
  document.getElementById('payType').value = 'Part';
  document.getElementById('payMode').value = 'cheque';
  const payReceiptFile = document.getElementById('payReceiptFile');
  if (payReceiptFile) payReceiptFile.value = '';
  const payReceiptPreview = document.getElementById('payReceiptPreview');
  if (payReceiptPreview) {
    payReceiptPreview.innerHTML = '';
    payReceiptPreview.style.display = 'none';
    delete payReceiptPreview.dataset.base64;
  }
  onPayModeChange();
  
  const sel = document.getElementById('payMarkaSelect');
  sel.innerHTML = '<option value="">Choose Marka...</option>' + markas.slice().sort((a,b) => (a.marka || '').localeCompare(b.marka || '')).map(m => {
    const out = totalOutstanding(m);
    const labelText = out < 0 ? `ADVANCE (${money(Math.abs(out))})` : money(out);
    return `<option value="${m.id}">${escapeHtml(partyLabel(m))} · ${escapeHtml(m.master)} · ${labelText}</option>`;
  }).join('');
  
  if (optionalMarkaId) {
    sel.value = optionalMarkaId;
    onPayMarkaSelectChange();
  } else {
    document.getElementById('payBillsContainer').style.display = 'none';
  }
  
  openModal('paymentModal');
}

function openPaymentFromBills() {
  const modal = document.getElementById('billModal');
  const mId = modal ? modal.dataset.markaId : '';
  if (mId) {
    closeModal('billModal');
    openPayment(mId);
  } else {
    toast('No Marka selected.');
  }
}

function onPayModeChange() {
  const mode = document.getElementById('payMode') ? document.getElementById('payMode').value : 'cheque';
  const lbl = document.getElementById('payRefLabel');
  if (lbl) {
    if (mode === 'cheque') lbl.textContent = 'Cheque Number (Optional)';
    else if (mode === 'RTGS' || mode === 'NEFT' || mode === 'UPI') lbl.textContent = 'UTR / Transaction ID (Optional)';
    else if (mode === 'cash') lbl.textContent = 'Cash Receipt / Voucher No (Optional)';
    else lbl.textContent = 'Transaction / Cheque ID (Optional)';
  }
}

function onPayTypeChange() {
  const pType = document.getElementById('payType').value;
  const mId = document.getElementById('payMarkaSelect').value;
  const m = markas.find(x => x.id === mId);
  if (!m) return;
  const tot = totalOutstanding(m);
  const amtInput = document.getElementById('payAmount');
  if (pType === 'Full') {
    amtInput.value = tot > 0 ? tot : '';
    updatePayAllocations('amount');
  } else {
    if ((+amtInput.value >= tot || !amtInput.value) && tot > 0) {
      amtInput.value = Math.max(1, Math.floor(tot / 2));
    }
    updatePayAllocations('amount');
  }
}

function onPayMarkaSelectChange() {
  const mId = document.getElementById('payMarkaSelect').value;
  const m = markas.find(x => x.id === mId);
  const container = document.getElementById('payBillsContainer');
  if (!m) {
    if (container) container.style.display = 'none';
    return;
  }
  
  if (container) container.style.display = 'block';
  const list = document.getElementById('payBillsList');
  const bills = activeBills(m).sort((a, b) => a.firstDate.localeCompare(b.firstDate));
  const tot = totalOutstanding(m);
  
  if (list) {
    if (bills.length > 0) {
      list.innerHTML = bills.map(b => `
        <div class="pay-bill-item">
          <input type="checkbox" class="pay-bill-check" data-bill-id="${b.id}" checked onchange="updatePayAllocations('check')">
          <div>
            <b>Bill ${fmt(b.firstDate)}</b>
            <small>${(b.billNos || []).map(escapeHtml).join(', ') || 'No invoice ref'}</small>
          </div>
          <div style="font-family:'DM Mono',monospace; font-size:11px;">Due: ${money(b.balance)}</div>
          <div>
            <input type="number" class="pay-bill-alloc" data-bill-id="${b.id}" min="0" max="${b.balance}" value="${b.balance}" oninput="onPayBillAllocInput('${b.id}', this.value)">
          </div>
        </div>
      `).join('');
    } else {
      const advText = tot < 0 ? `Current Marka Balance: <b style="color:#087454;">Advance Credit ${money(Math.abs(tot))}</b>` : 'No pending unpaid invoices for this Marka.';
      list.innerHTML = `
        <div style="background:#edf7f2; border:1px solid #c0e7d5; padding:10px; border-radius:6px; font-size:12px; color:#087454;">
          ${advText}
          <div style="margin-top:4px; font-size:11px; color:#334d43;">Any payment entered will be recorded as an <b>Advance Payment Credit</b>.</div>
        </div>
      `;
    }
  }
  
  onPayTypeChange();
}

function onPayBillAllocInput(billId, val) {
  val = +val || 0;
  const chk = document.querySelector(`.pay-bill-check[data-bill-id="${billId}"]`);
  if (chk) {
    chk.checked = val > 0;
  }
  updatePayAllocations('manual');
}

function updatePayAllocations(triggerSource) {
  const mId = document.getElementById('payMarkaSelect').value;
  const m = markas.find(x => x.id === mId);
  if (!m) return;
  
  const type = document.getElementById('payType').value;
  const payAmountInput = document.getElementById('payAmount');
  
  if (triggerSource === 'amount') {
    const totalAmount = +payAmountInput.value || 0;
    let remaining = totalAmount;
    
    const activeList = activeBills(m).sort((a, b) => a.firstDate.localeCompare(b.firstDate));
    activeList.forEach(b => {
      const chk = document.querySelector(`.pay-bill-check[data-bill-id="${b.id}"]`);
      const inp = document.querySelector(`.pay-bill-alloc[data-bill-id="${b.id}"]`);
      if (remaining <= 0) {
        if (chk) chk.checked = false;
        if (inp) inp.value = 0;
      } else {
        const alloc = Math.min(remaining, b.balance);
        remaining -= alloc;
        if (chk) chk.checked = true;
        if (inp) inp.value = alloc;
      }
    });
  } else if (triggerSource === 'check') {
    // When a checkbox is toggled, update its allocation input accordingly
    const activeList = activeBills(m);
    activeList.forEach(b => {
      const chk = document.querySelector(`.pay-bill-check[data-bill-id="${b.id}"]`);
      const inp = document.querySelector(`.pay-bill-alloc[data-bill-id="${b.id}"]`);
      if (chk && inp) {
        if (!chk.checked) {
          inp.value = 0;
        } else if (+inp.value === 0) {
          inp.value = b.balance;
        }
      }
    });
  }
  
  // Calculate allocations sum
  const checks = document.querySelectorAll('.pay-bill-check');
  let sumAllocated = 0;
  checks.forEach(c => {
    if (c.checked) {
      const billId = c.dataset.billId;
      const inp = document.querySelector(`.pay-bill-alloc[data-bill-id="${billId}"]`);
      const val = +inp.value || 0;
      sumAllocated += val;
    } else {
      const billId = c.dataset.billId;
      const inp = document.querySelector(`.pay-bill-alloc[data-bill-id="${billId}"]`);
      if (inp) inp.value = 0;
    }
  });
  
  const summaryEl = document.getElementById('allocationSummary');
  if (type === 'Full') {
    payAmountInput.value = sumAllocated;
    summaryEl.textContent = `${money(sumAllocated)} allocated`;
    summaryEl.style.color = '';
  } else {
    const totalEntered = +payAmountInput.value || 0;
    const diff = totalEntered - sumAllocated;
    if (diff > 0) {
      if (sumAllocated > 0) {
        summaryEl.textContent = `${money(sumAllocated)} applied to bills · ${money(diff)} Advance Credit · Matched ✓`;
      } else {
        summaryEl.textContent = `${money(diff)} Advance Payment Credit · Matched ✓`;
      }
      summaryEl.style.color = '#287553';
    } else if (diff === 0 && totalEntered > 0) {
      summaryEl.textContent = `${money(sumAllocated)} allocated · matched ✓`;
      summaryEl.style.color = '#287553';
    } else {
      summaryEl.textContent = `${money(sumAllocated)} allocated · ${money(Math.abs(diff))} remaining`;
      summaryEl.style.color = '#c44d48';
    }
  }
}

async function savePayment(e) {
  e.preventDefault();
  const mId = document.getElementById('payMarkaSelect').value;
  const m = markas.find(x => x.id === mId);
  if (!m) return toast('Select a Marka.');
  
  const payType = document.getElementById('payType').value;
  const payDate = document.getElementById('payDate').value;
  const payMode = document.getElementById('payMode').value;
  const payRef = (document.getElementById('payRef').value || '').trim() || 'N/A';
  const payAmount = +document.getElementById('payAmount').value || 0;
  const receiptImage = stashReceipt(document.getElementById('payReceiptPreview')?.dataset?.base64 || '');
  
  if (!payAmount || payAmount <= 0) return toast('Enter a valid payment amount.');
  
  // Gather allocations
  const allocations = [];
  const checks = document.querySelectorAll('.pay-bill-check:checked');
  checks.forEach(c => {
    const billId = c.dataset.billId;
    const inp = document.querySelector(`.pay-bill-alloc[data-bill-id="${billId}"]`);
    const amt = +inp.value || 0;
    if (amt > 0) {
      allocations.push({ billId: isNaN(+billId) ? billId : +billId, amount: amt });
    }
  });
  
  const totalAllocated = allocations.reduce((sum, a) => sum + a.amount, 0);
  if (payType === 'Part' && totalAllocated > payAmount) {
    return toast(`Allocated sum (${money(totalAllocated)}) cannot exceed Total Received (${money(payAmount)}).`);
  }
  
  if (activeBills(m).length > 0 && allocations.length === 0 && payAmount < totalOutstanding(m)) {
    return toast('Please select at least one bill and enter allocation.');
  }

  // Handle overpayment / pure advance
  const advanceAmount = Math.max(0, payAmount - totalAllocated);
  let advBillId = null;
  if (advanceAmount > 0) {
    advBillId = 'adv_' + uid();
    if (!m.bills) m.bills = [];
    const advRefNo = (payRef && payRef !== 'N/A') ? `ADV/${payRef}` : `ADV/${Date.now().toString().slice(-4)}`;
    m.bills.push({
      id: advBillId,
      firstDate: payDate,
      balance: -advanceAmount,
      sourceAmount: -advanceAmount,
      billCount: 1,
      billNos: [advRefNo],
      policyDate: payDate,
      policyName: 'ADVANCE PAYMENT'
    });
    allocations.push({
      billId: advBillId,
      amount: advanceAmount,
      settled: true,
      isAdvance: true
    });
  }
  
  const payload = {
    markaId: m.id,
    payDate,
    payMode,
    payRef,
    payAmount,
    receiptImage,
    allocations
  };
  
  // Apply allocations locally and save
  if (!m.history) m.history = [];
  const paymentId = uid();
  allocations.forEach(a => {
    const b = m.bills.find(x => String(x.id) === String(a.billId));
    if (b) {
      if (!a.isAdvance) {
        b.balance = Math.max(0, b.balance - a.amount);
        m.history.push({
          type: 'payment',
          date: payDate,
          status: b.balance === 0 ? 'Payment Received' : 'Part Payment',
          remark: `Payment of ${money(a.amount)} received (${payMode} ref: ${payRef}) allocated to bill ${fmt(b.firstDate)}.`,
          amount: a.amount,
          ref: payRef,
          receiptImage: receiptImage,
          billId: b.id,
          paymentId
        });
      } else {
        m.history.push({
          type: 'payment',
          date: payDate,
          status: 'Advance Payment',
          remark: `Advance payment credit of ${money(a.amount)} recorded (${payMode} ref: ${payRef}).`,
          amount: a.amount,
          ref: payRef,
          receiptImage: receiptImage,
          billId: b.id,
          paymentId
        });
      }
    }
  });
  
  const stillDue = totalOutstanding(m);
  if (stillDue > 0) {
    m.nextDate = autoNextDate(m, 2);
    m.remark = `Payment ${money(payAmount)} received; ${money(stillDue)} still due. Next follow-up ${fmt(m.nextDate)}.`;
    m.lastStatus = 'Payment Received';
  } else if (stillDue < 0) {
    m.nextDate = '';
    m.remark = `Payment ${money(payAmount)} received. Advance balance: ${money(Math.abs(stillDue))}. Follow-up closed.`;
    m.lastStatus = 'Advance Payment';
  } else {
    m.nextDate = '';
    m.remark = 'All dues cleared. Follow-up closed.';
    m.lastStatus = 'Payment Received';
  }
  m.lastDate = payDate;
  
  payments.push({
    id: paymentId,
    date: payDate,
    ref: payRef,
    mode: payMode,
    amount: payAmount,
    marka: m.marka,
    markaId: m.id,
    master: m.master || '',
    receiptImage: receiptImage,
    allocations: allocations.map(a => {
      const b = m.bills.find(x => String(x.id) === String(a.billId));
      return { billId: a.billId, amount: a.amount, settled: b ? b.balance <= 0 : false, isAdvance: !!a.isAdvance };
    })
  });
  
  save();
  savePartyWithPayment(m, payments[payments.length - 1]);
  closeModal('paymentModal');
  renderAll();

  if (isLocalServer()) {
    try {
      const res = await fetch('/api/payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        await syncWithDatabase();
        toast('✓ Payment saved to SQLite database.');
      } else {
        const err = await res.json();
        toast('Notice: ' + (err.error || 'Saved'));
      }
    } catch (err) {
      toast('✓ Payment saved.');
    }
  } else if (firestoreDb) {
    toast('✓ Payment saved & synced to Cloud DB.');
  } else {
    toast('✓ Payment saved.');
  }
}

// ---- Daily payments bulk upload (Sales Payment Performance Report) ----
let paymentUpload = { rows: [], items: [], fileName: '' };

function openPaymentUpload() {
  paymentUpload = { rows: [], items: [], fileName: '' };
  document.getElementById('puDate').value = iso(today);
  document.getElementById('puMode').value = 'RTGS';
  document.getElementById('puRef').value = '';
  document.getElementById('puFile').value = '';
  document.getElementById('puFileName').textContent = '';
  renderPaymentUploadPlan();
  openModal('paymentUploadModal');
}

// The Excel engine (about 900 KB) is only needed for uploads and downloads, so it
// is fetched after the app has opened instead of holding up the first screen.
const XLSX_URL = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
let xlsxLoading = null;
function loadXlsx() {
  if (typeof XLSX !== 'undefined') return Promise.resolve();
  if (!xlsxLoading) {
    xlsxLoading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = XLSX_URL;
      s.onload = () => resolve();
      s.onerror = () => { xlsxLoading = null; s.remove(); reject(new Error('Excel engine did not load')); };
      document.head.appendChild(s);
    });
  }
  return xlsxLoading;
}
window.loadXlsx = loadXlsx;
function withXlsx(fn) {
  toast('Loading Excel engine...');
  loadXlsx().then(fn, () => toast('❌ Excel engine could not load. Check the internet and try again.', 8000));
}
window.addEventListener('load', () => {
  const later = () => loadXlsx().catch(() => {});
  if (typeof requestIdleCallback === 'function') setTimeout(() => requestIdleCallback(later, { timeout: 8000 }), 2500);
  else setTimeout(later, 4000);
});

function onPaymentUploadFile(e) {
  const f = e.target.files[0];
  if (!f) return;
  if (typeof XLSX === 'undefined') { withXlsx(() => onPaymentUploadFile(e)); return; }
  const reader = new FileReader();
  reader.onload = evt => {
    try {
      const wb = XLSX.read(new Uint8Array(evt.target.result), { type: 'array', cellDates: true });
      let parsed = { error: 'No sheet found in the file.', rows: [] };
      for (const name of wb.SheetNames || []) {
        const grid = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '', raw: true });
        parsed = PaymentUpload.parseGrid(grid);
        if (!parsed.error) break;
      }
      if (parsed.error) {
        paymentUpload = { rows: [], items: [], fileName: '' };
        renderPaymentUploadPlan();
        return toast(parsed.error, 8000);
      }
      paymentUpload.rows = parsed.rows;
      paymentUpload.fileName = f.name;
      document.getElementById('puFileName').textContent = `${f.name} · ${parsed.rows.length} rows`;
      refreshPaymentUploadPlan();
    } catch (err) {
      console.error('Payment upload read error:', err);
      toast('Could not read the file: ' + err.message);
    }
  };
  reader.readAsArrayBuffer(f);
}

function refreshPaymentUploadPlan() {
  const date = document.getElementById('puDate').value || iso(today);
  paymentUpload.items = PaymentUpload.plan(paymentUpload.rows, { markas, payments, date, money });
  renderPaymentUploadPlan();
}

function renderPaymentUploadPlan() {
  const items = paymentUpload.items || [];
  const box = document.getElementById('puPreview');
  const sum = document.getElementById('puSummary');
  const btn = document.getElementById('puSaveBtn');
  const ready = PaymentUpload.toSave(items);
  btn.disabled = !ready.length;
  btn.textContent = ready.length ? `Save ${ready.length} payment${ready.length === 1 ? '' : 's'}` : 'Save payments';
  if (!items.length) {
    sum.style.display = 'none';
    box.innerHTML = '<div class="pay-upload-empty">Choose the daily payment file to see a preview here.</div>';
    return;
  }
  const total = ready.reduce((s, i) => s + i.row.paid, 0);
  const ded = ready.reduce((s, i) => s + i.row.deductions, 0);
  const skipped = items.length - ready.length;
  const doubtful = items.filter(i => i.status === 'possibleDup' && !i.include).length;
  sum.style.display = '';
  sum.innerHTML = `<span><b>${ready.length}</b> ready</span><span>Paid <b>${money(total)}</b></span><span>Deductions <b>${money(ded)}</b></span>` +
    (skipped ? `<span class="pu-warn"><b>${skipped}</b> will be skipped</span>` : '') +
    (doubtful ? `<span class="pu-warn"><b>${doubtful}</b> possible duplicate${doubtful === 1 ? '' : 's'} already entered by hand. Tick only if it is a new payment.</span>` : '');
  const label = { ready: 'Ready', notFound: 'Not found', noAmount: 'No amount', duplicate: 'Already saved', possibleDup: 'Possible duplicate' };
  box.innerHTML = `<table class="pay-upload-table">
    <thead><tr><th>ROW</th><th>MARKA</th><th>MASTER</th><th>POLICY</th><th class="num">BILL</th><th class="num">DEDUCTIONS</th><th class="num">PAID</th><th class="num">OUTSTANDING</th><th>STATUS</th></tr></thead>
    <tbody>${items.map((i, idx) => `<tr class="pu-${i.status}${i.include ? ' pu-included' : ''}">
      <td data-label="Row">${i.row.rowNo}</td>
      <td data-label="Marka"><b>${escapeHtml(i.row.marka)}</b></td>
      <td data-label="Master">${escapeHtml(i.party ? i.party.master : i.row.master)}</td>
      <td data-label="Policy">${escapeHtml(i.row.policy)}</td>
      <td data-label="Bill" class="num">${money(i.row.billAmount)}</td>
      <td data-label="Deductions" class="num">${money(i.row.deductions)}</td>
      <td data-label="Paid" class="num"><b>${money(i.row.paid)}</b></td>
      <td data-label="Outstanding" class="num">${i.party ? money(i.outstanding) : '—'}</td>
      <td data-label="Status"><span class="pu-badge">${label[i.status]}</span>${i.note && i.status !== 'ready' ? `<small>${escapeHtml(i.note)}</small>` : ''}${i.status === 'possibleDup' ? `<label class="pu-include"><input type="checkbox" ${i.include ? 'checked' : ''} onchange="togglePaymentUploadRow(${idx}, this.checked)"> Save anyway</label>` : ''}</td>
    </tr>`).join('')}</tbody></table>`;
}

function togglePaymentUploadRow(idx, on) {
  const item = (paymentUpload.items || [])[idx];
  if (!item || item.status !== 'possibleDup') return;
  item.include = !!on;
  renderPaymentUploadPlan();
}
window.togglePaymentUploadRow = togglePaymentUploadRow;

async function savePaymentUpload() {
  const ready = PaymentUpload.toSave(paymentUpload.items);
  if (!ready.length) return toast('No payment rows ready to save.');
  const btn = document.getElementById('puSaveBtn');
  btn.disabled = true;
  btn.textContent = 'Saving...';
  const mode = document.getElementById('puMode').value;
  const ref = (document.getElementById('puRef').value || '').trim();
  const done = [];
  for (const item of ready) {
    const payment = PaymentUpload.apply(item, { mode, ref, today: iso(today), uid, money, fileName: paymentUpload.fileName, nextDateFor: m => autoNextDate(m, 2) });
    payments.push(payment);
    done.push({ m: item.party, payment });
  }
  save();
  renderAll();
  let failed = 0;
  for (const d of done) {
    if (!(await savePartyWithPayment(d.m, d.payment))) failed++;
  }
  closeModal('paymentUploadModal');
  renderAll();
  const total = done.reduce((s, d) => s + d.payment.amount, 0);
  if (failed) toast(`⚠ ${done.length - failed} payments saved, ${failed} NOT saved. Please upload the file again for the rest.`, 12000);
  else toast(`✓ ${done.length} payments saved (${money(total)}).`, 6000);
}

function downloadPaymentUploadTemplate() {
  if (typeof XLSX === 'undefined') { withXlsx(() => downloadPaymentUploadTemplate()); return; }
  const ws = XLSX.utils.aoa_to_sheet([PaymentUpload.TEMPLATE_HEADERS, ['AKSHAY TEX', 'AKYT', '3% PARTY', 153006, 0, 0, 0, 2916, 150090, 79, 'BABLU SHERA MASTER']]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Daily Payments');
  XLSX.writeFile(wb, 'Daily_Payments_Upload_Format.xlsx');
}

window.openPaymentUpload = openPaymentUpload;
window.onPaymentUploadFile = onPaymentUploadFile;
window.refreshPaymentUploadPlan = refreshPaymentUploadPlan;
window.savePaymentUpload = savePaymentUpload;
window.downloadPaymentUploadTemplate = downloadPaymentUploadTemplate;

function openBillDetails(markaId) {
  const m = markas.find(x => x.id === markaId);
  if (!m) return;
  
  const modal = document.getElementById('billModal');
  if (modal) modal.dataset.markaId = markaId;
  document.getElementById('billTitle').textContent = `Bill Details · ${escapeHtml(partyLabel(m))} · ${escapeHtml(m.master)}`;
  
  const bills = (m.bills || []).slice();
  const { col, dir } = SORTS.bills;
  bills.sort((a, b) => {
    let va, vb;
    if (col === 'firstDate') { va = a.firstDate; vb = b.firstDate; }
    else if (col === 'policyDate') { va = a.policyDate || a.firstDate; vb = b.policyDate || b.firstDate; }
    else if (col === 'policyName') { va = a.policyName || ''; vb = b.policyName || ''; }
    else if (col === 'sourceAmount') { va = a.sourceAmount; vb = b.sourceAmount; }
    else if (col === 'balance') { va = a.balance; vb = b.balance; }
    else if (col === 'status') { va = a.balance > 0 ? 1 : a.balance < 0 ? -1 : 0; vb = b.balance > 0 ? 1 : b.balance < 0 ? -1 : 0; }
    else { va = a.firstDate; vb = b.firstDate; }
    return compareVal(va, vb, dir);
  });
  
  updateSortIcons('bills');
  
  document.getElementById('billTable').innerHTML = bills.map(b => {
    const d = days(b.policyDate || b.firstDate);
    const statusBadge = b.balance < 0 ?
      `<span class="status advance">ADVANCE (${money(Math.abs(b.balance))})</span>` :
      b.balance === 0 ?
      '<span class="status closed">CLEARED</span>' :
      d > 0 ?
      `<span class="status overdue">OVERDUE (${d}d)</span>` :
      d === 0 ?
      '<span class="status active">DUE TODAY</span>' :
      `<span class="status closed" style="background:#e8f4f0;color:#186149;">UPCOMING (${Math.abs(d)}d)</span>`;

    const payBtn = b.balance > 0 ? 
      `<button onclick="event.stopPropagation(); paySpecificBill('${m.id}', ${b.id}, ${b.balance})" class="btn-xs primary" style="margin-left:6px;padding:2px 7px;font-size:11px;border-radius:4px;cursor:pointer;">Pay</button>` : '';

    return `
      <tr style="${b.balance === 0 ? 'opacity:0.65;background:#fafafa;' : ''}">
        <td>${fmt(b.firstDate)}</td>
        <td><b>${fmt(b.policyDate || b.firstDate)}</b></td>
        <td>${escapeHtml(b.policyName || 'NET')}</td>
        <td>${(b.billNos || []).map(escapeHtml).join(', ') || '—'}</td>
        <td class="money">${money(b.sourceAmount)}</td>
        <td class="money" style="${b.balance < 0 ? 'color:#512da8;font-weight:700;' : ''}">${money(b.balance)}</td>
        <td>${statusBadge} ${payBtn}</td>
      </tr>
    `;
  }).join('');
  
  const total = totalOutstanding(m);
  const due = alreadyDueAmount(m);
  const upcoming = upcomingDueAmount(m);
  const activeCount = activeBills(m).length;
  
  document.getElementById('billSummary').innerHTML =
    `<div class="bill-total">
      <strong>Total Outstanding: ${money(total)}</strong> 
      <span style="margin-left:8px;font-size:12px;color:#5a7066;">(${money(due)} Already Due · ${money(upcoming)} Upcoming) across ${activeCount} active bills of ${bills.length} total</span>
    </div>`;
  openModal('billModal');
}

function openHistory(markaId) {
  const m = markas.find(x => x.id === markaId);
  if (!m) return;
  document.getElementById('historyTitle').textContent = `Conversation History · ${escapeHtml(partyLabel(m))} · ${escapeHtml(m.master)}`;
  document.getElementById('historyTimeline').innerHTML = renderHistoryTimeline(m);
  openModal('historyModal');
}

function assign(markaName, currentOwner, currentCrr) {
  populateFollowperDropdowns();
  document.getElementById('assignmentMarka').value = markaName;
  const sel = document.getElementById('assignmentFollowper');
  if (sel) {
    if (currentOwner && currentOwner !== 'Unassigned' && !Array.from(sel.options).some(o => o.value === currentOwner)) {
      const opt = document.createElement('option');
      opt.value = currentOwner;
      opt.textContent = currentOwner;
      sel.appendChild(opt);
    }
    sel.value = currentOwner === 'Unassigned' ? '' : currentOwner;
  }
  const crrSel = document.getElementById('assignmentCrr');
  if (crrSel) {
    if (currentCrr && currentCrr !== 'Unassigned' && !Array.from(crrSel.options).some(o => o.value === currentCrr)) {
      const opt = document.createElement('option');
      opt.value = currentCrr;
      opt.textContent = currentCrr;
      crrSel.appendChild(opt);
    }
    crrSel.value = currentCrr === 'Unassigned' ? '' : currentCrr;
  }
  document.getElementById('assignmentTitle').textContent = 'Assign Followper & CRR Person · ' + markaName;
  openModal('assignmentModal');
}

function saveAssignment(e) {
  e.preventDefault();
  const markaName = (document.getElementById('assignmentMarka')?.value || '').trim();
  const newOwner = (document.getElementById('assignmentFollowper')?.value || '').trim() || 'Unassigned';
  const newCrr = (document.getElementById('assignmentCrr')?.value || '').trim() || 'Unassigned';
  let count = 0;
  markas.forEach(m => {
    if ((m.marka || '').trim().toLowerCase() === markaName.toLowerCase()) {
      m.owner = newOwner;
      m.crr = newCrr;
      count++;
    }
  });
  save();
  markas.filter(m => (m.marka || '').trim().toLowerCase() === markaName.toLowerCase()).forEach(m => saveMarkaCloud(m));
  closeModal('assignmentModal');
  renderAll();
  toast(`✓ Personnel assigned to ${count} Marka profile(s) for ${markaName}.`);
}

function openMasterAssignment(masterName) {
  populateFollowperDropdowns();
  document.getElementById('assignmentMasterName').value = masterName;
  document.getElementById('masterAssignmentTitle').textContent = `Assign Accountable Personnel · ${masterName}`;
  const currentOwner = getMasterFollowper(masterName);
  const currentCrr = getMasterCrr(masterName);
  document.getElementById('masterAssignmentCopy').textContent = `Set the default accountable Doer (Followper) and Senior CRR Person for all current and future Markas under ${masterName}.`;
  
  const sel = document.getElementById('masterAssignmentFollowper');
  if (sel) {
    if (currentOwner && currentOwner !== 'Unassigned' && !Array.from(sel.options).some(o => o.value === currentOwner)) {
      const opt = document.createElement('option');
      opt.value = currentOwner;
      opt.textContent = currentOwner;
      sel.appendChild(opt);
    }
    sel.value = currentOwner === 'Unassigned' ? '' : currentOwner;
  }

  const crrSel = document.getElementById('masterAssignmentCrr');
  if (crrSel) {
    if (currentCrr && currentCrr !== 'Unassigned' && !Array.from(crrSel.options).some(o => o.value === currentCrr)) {
      const opt = document.createElement('option');
      opt.value = currentCrr;
      opt.textContent = currentCrr;
      crrSel.appendChild(opt);
    }
    crrSel.value = currentCrr === 'Unassigned' ? '' : currentCrr;
  }

  document.getElementById('syncMasterMarkas').checked = true;
  openModal('masterAssignmentModal');
}

function saveMasterAssignment(e) {
  e.preventDefault();
  const masterName = (document.getElementById('assignmentMasterName')?.value || '').trim();
  const newFollowper = (document.getElementById('masterAssignmentFollowper')?.value || '').trim() || 'Unassigned';
  const newCrr = (document.getElementById('masterAssignmentCrr')?.value || '').trim() || 'Unassigned';
  const syncMarkas = document.getElementById('syncMasterMarkas')?.checked;
  
  masterFollowpers[masterName] = newFollowper;
  masterCrrs[masterName] = newCrr;
  
  let count = 0;
  if (syncMarkas) {
    markas.forEach(m => {
      const mMaster = (m.master || '').trim().toLowerCase();
      const targetMaster = masterName.toLowerCase();
      if (mMaster === targetMaster || mMaster.includes(targetMaster) || targetMaster.includes(mMaster)) {
        m.owner = newFollowper;
        m.crr = newCrr;
        count++;
      }
    });
  }
  
  save();
  saveConfigCloud();
  if (syncMarkas) {
    const affected = markas.filter(m => {
      const mMaster = (m.master || '').trim().toLowerCase();
      const targetMaster = masterName.toLowerCase();
      return mMaster === targetMaster || mMaster.includes(targetMaster) || targetMaster.includes(mMaster);
    });
    saveAllMarkasCloud(affected);
  }
  closeModal('masterAssignmentModal');
  renderAll();
  toast(`Master accountability saved: ${masterName} → Followper: ${newFollowper}, CRR: ${newCrr}${syncMarkas ? ` (${count} Markas updated)` : ''}`);
}

function openPaymentHistory(markaId) {
  const m = markas.find(x => x.id === markaId || String(x.id) === String(markaId));
  if (!m) return toast('Marka not found.');
  
  const modal = document.getElementById('paymentHistoryModal');
  if (modal) modal.dataset.markaId = markaId;
  
  document.getElementById('payHistTitle').textContent = `Payment Ledger · ${escapeHtml(partyLabel(m))} · ${escapeHtml(m.master)}`;
  
  // Combine payments from payments array and payment entries from m.history
  const markaPayments = [...(payments || []).filter(p => PartyCheck.paymentBelongs(p, m, markas))];
  
  (m.history || []).filter(h => h.type === 'payment' || (h.amount && h.amount > 0)).forEach(h => {
    const exists = markaPayments.some(p => p.date === h.date && (+p.amount === +h.amount || (h.ref && h.ref !== 'N/A' && p.ref === h.ref)));
    if (!exists) {
      markaPayments.push({
        id: 'h_pay_' + (h.date || '') + '_' + (h.amount || 0),
        date: h.date,
        ref: h.ref || 'N/A',
        mode: h.mode || 'Payment',
        amount: h.amount,
        marka: m.marka,
        receiptImage: h.receiptImage,
        allocations: h.allocations || []
      });
    }
  });

  markaPayments.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  
  const totalPaid = markaPayments.reduce((s, p) => s + (p.amount || 0), 0);
  const outStanding = totalOutstanding(m);
  const clearedBillsCount = (m.bills || []).filter(b => b.balance === 0).length;
  
  document.getElementById('payHistMetrics').innerHTML = [
    ['LIFETIME PAYMENTS', money(totalPaid), `${markaPayments.length} recorded payments`],
    ['CURRENT OUTSTANDING', money(outStanding), `${activeBills(m).length} active bills`],
    ['CLEARED INVOICES', clearedBillsCount.toLocaleString('en-IN'), `of ${(m.bills || []).length} total bills`]
  ].map(x => `
    <div class="metric">
      <div class="metric-top"><span>${x[0]}</span></div>
      <strong>${x[1]}</strong>
      <small>${x[2]}</small>
    </div>
  `).join('');
  
  document.getElementById('payHistTable').innerHTML = markaPayments.length ? markaPayments.map(p => {
    const allocDetails = (p.allocations || []).map(a => {
      const b = (m.bills || []).find(x => x.id === a.billId);
      const bDate = b ? fmt(b.firstDate) : 'Bill';
      return `<small style="display:block;color:#5a7066;">${bDate}: ${money(a.amount)} (${a.settled ? 'Settled ✓' : 'Part ◐'})</small>`;
    }).join('');
    
    return `
      <tr>
        <td><b>${fmt(p.date)}</b></td>
        <td><code>${escapeHtml(p.ref || '—')}</code></td>
        <td><span class="status active">${escapeHtml(p.mode || 'Bank transfer')}</span></td>
        <td class="money" style="font-weight:700;color:#087454;">${money(p.amount)}</td>
        <td>${allocDetails || '<small>Direct receipt</small>'}</td>
        <td><span class="status closed">RECORDED</span>${p.receiptImage ? ` <button type="button" class="row-action" data-receipt="${escapeHtml(String(p.receiptImage))}" onclick="openReceiptViewer('Receipt', this.dataset.receipt)">🖼️ Receipt</button>` : ''}${isAdminUser() && p.id && !String(p.id).startsWith('h_pay_') ? ` <button type="button" class="row-action" style="color:#b42318;" data-pay-id="${escapeHtml(String(p.id))}" onclick="reversePayment(this.dataset.payId)" title="Undo a payment entered by mistake">↶ Reverse</button>` : ''}</td>
      </tr>
    `;
  }).join('') : '<tr><td colspan="6" style="text-align:center;color:#788882;padding:24px;">No payments recorded yet for this Marka in Daily Rokad.</td></tr>';
  
  const payEntries = (m.history || []).filter(h => h.type === 'payment').slice().reverse();
  document.getElementById('payHistTimeline').innerHTML = payEntries.length ? payEntries.map(h => `
    <div class="timeline">
      <span class="time-icon payment">₹</span>
      <div>
        <div style="display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:4px;">
          <b>${escapeHtml(h.status || 'Payment Received')} · ${money(h.amount || 0)}</b>
          <span style="font:600 11px 'DM Mono', monospace;color:#087454;">Actual: ${fmt(h.date)}</span>
        </div>
        <p style="margin:4px 0;color:#334d43;">${escapeHtml(h.remark || '')}</p>
      </div>
      <time>${fmt(h.date)}</time>
    </div>
  `).join('') : '<p class="modal-copy">No payment conversation logs for this Marka.</p>';
  
  openModal('paymentHistoryModal');
}

// Admin: undo a payment entered by mistake. The party's bills get back what the
// payment took, and the party and the payment record are saved together in
// one step on the latest saved copy of the party.
async function reversePayment(paymentId) {
  if (!liveToolAllowedNoBackup('reverse a payment')) return;
  const p = (payments || []).find(x => String(x.id) === String(paymentId));
  if (!p) return toast('Payment not found.');
  const m = markas.find(x => String(x.id) === String(p.markaId) && PartyCheck.paymentBelongs(p, x, markas)) ||
    markas.find(x => PartyCheck.paymentBelongs(p, x, markas));
  if (!m) return toast('The party of this payment was not found.');
  const check = PaymentReverse.check(m, p);
  if (check.error) return toast(`❌ ${check.error}`, 10000);
  const reason = prompt(`Reverse the payment of ${money(p.amount)} dated ${fmt(p.date)} (${p.mode || 'Payment'} ref: ${p.ref || 'N/A'}) for ${m.marka}?\n\nThe bills get this amount back as due. Please write why:`);
  if (reason === null) return;
  if (!reason.trim()) return toast('Please write why the payment is reversed.');

  const by = (currentUser && (currentUser.followperName !== 'all' ? currentUser.followperName : currentUser.email)) || 'Admin';
  const partyRef = firestoreDb.collection('collectiq_markas').doc(String(m.id));
  const payRef = firestoreDb.collection('collectiq_payments').doc(String(p.id));
  let fresh = null;
  try {
    await firestoreDb.runTransaction(async tx => {
      const snap = await tx.get(partyRef);
      if (!snap.exists) throw new Error('The party is not in the live database.');
      fresh = snap.data();
      const r = PaymentReverse.reverse(fresh, p, { today: iso(today), by, reason, money });
      if (r.error) throw new Error(r.error);
      tx.set(partyRef, fresh);
      tx.delete(payRef);
    });
  } catch (err) {
    return toast(`❌ Payment NOT reversed: ${err.message || err}`, 10000);
  }
  const i = markas.indexOf(m);
  if (i !== -1) markas[i] = fresh;
  cloudBase.set(String(m.id), PartySync.clone(fresh));
  payments = payments.filter(x => String(x.id) !== String(p.id));
  save(true);
  renderAll();
  openPaymentHistory(m.id);
  toast(`✓ Payment of ${money(p.amount)} reversed for ${m.marka}.`, 8000);
}
window.reversePayment = reversePayment;

function openPaymentHistoryFromBills() {
  const modal = document.getElementById('billModal');
  const mId = modal ? modal.dataset.markaId : '';
  if (mId) {
    closeModal('billModal');
    openPaymentHistory(mId);
  }
}

function exportMarkaPaymentExcel() {
  const modal = document.getElementById('paymentHistoryModal');
  const mId = modal ? modal.dataset.markaId : '';
  const m = markas.find(x => x.id === mId);
  if (!m) return toast('No Marka selected.');
  
  const markaPayments = payments.filter(p => PartyCheck.paymentBelongs(p, m, markas));
  const rows = markaPayments.map(p => ({
    marka: partyLabel(m),
    master: m.master,
    followper: ownerOf(m),
    date: p.date,
    ref: p.ref,
    mode: p.mode,
    amount: p.amount
  }));
  
  const table = `<table><tr><th>Marka</th><th>Master</th><th>Followper</th><th>Payment Date</th><th>Receipt / UTR</th><th>Mode</th><th>Amount Received (INR)</th></tr>${rows.map(r => `<tr><td>${escapeHtml(r.marka)}</td><td>${escapeHtml(r.master)}</td><td>${escapeHtml(r.followper)}</td><td>${r.date}</td><td>${escapeHtml(r.ref)}</td><td>${escapeHtml(r.mode)}</td><td>${r.amount}</td></tr>`).join('')}</table>`;
  const blob = new Blob(['\ufeff' + table], { type: 'application/vnd.ms-excel' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `payment-ledger-${m.marka}.xls`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function exportMarkaBillsExcel() {
  const modal = document.getElementById('billModal');
  const mId = modal ? modal.dataset.markaId : '';
  const m = markas.find(x => x.id === mId);
  if (!m) return toast('No Marka selected.');
  
  const rows = (m.bills || []).map(b => {
    const d = days(b.policyDate || b.firstDate);
    const dueStatus = b.balance < 0 ? 'Advance' : b.balance === 0 ? 'Cleared' : d > 0 ? `Overdue (${d} days)` : d === 0 ? 'Due Today' : `Upcoming (${Math.abs(d)} days)`;
    return {
      marka: partyLabel(m),
      master: m.master,
      billDate: b.firstDate,
      policyDate: b.policyDate || b.firstDate,
      policyName: b.policyName || 'NET',
      billNos: (b.billNos || []).join(', '),
      sourceAmount: b.sourceAmount,
      balance: b.balance,
      status: dueStatus
    };
  });
  
  const table = `<table><tr><th>Marka</th><th>Master</th><th>Bill Date</th><th>Due Date (Policy)</th><th>Policy</th><th>Bill Numbers</th><th>Original Amount (INR)</th><th>Current Balance (INR)</th><th>Status</th></tr>${rows.map(r => `<tr><td>${escapeHtml(r.marka)}</td><td>${escapeHtml(r.master)}</td><td>${r.billDate}</td><td>${r.policyDate}</td><td>${escapeHtml(r.policyName)}</td><td>${escapeHtml(r.billNos)}</td><td>${r.sourceAmount}</td><td>${r.balance}</td><td>${escapeHtml(r.status)}</td></tr>`).join('')}</table>`;
  const blob = new Blob(['\ufeff' + table], { type: 'application/vnd.ms-excel' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `bill-statement-${m.marka}.xls`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function printBillStatement() {
  window.print();
}

// ==========================================
// CRM ESCALATION RESOLUTION & CLAIM SETTLEMENT
// ==========================================
function openResolution(markaId, escId) {
  let m = markas.find(x => x.id === markaId || x.marka === markaId);
  if (!m) m = markas[0];
  if (!m) return toast('Marka not found.');
  
  if (!m.escalations) m.escalations = [];
  let esc = m.escalations.find(e => String(e.id) === String(escId));
  
  if (!esc) {
    const histIdx = String(escId).startsWith('h_crm_') ? parseInt(String(escId).split('_').pop(), 10) : -1;
    const h = (histIdx >= 0 && m.history) ? m.history[histIdx] : null;
    esc = {
      id: escId,
      date: h ? h.date : iso(today),
      type: (h ? h.status : null) || 'Claim Matter',
      claimNumber: h ? (h.claimNumber || '') : '',
      waComplaintNo: h ? (h.waComplaintNo || '') : '',
      escalatedTo: h ? (h.escalatedTo || '') : '',
      followper: (h ? h.followper : null) || ownerOf(m),
      status: 'Open',
      remark: h ? (h.remark || '') : '',
      billIds: h ? (h.billIds || []) : []
    };
    m.escalations.push(esc);
    save();
  }
  
  document.getElementById('resolveMarkaId').value = m.id;
  document.getElementById('resolveEscId').value = esc.id;
  document.getElementById('resolveTitle').textContent = `Resolve ${esc.type} · ${escapeHtml(partyLabel(m))} ${esc.claimNumber || esc.waComplaintNo ? '· (' + (esc.claimNumber || esc.waComplaintNo) + ')' : ''}`;
  document.getElementById('resolveDate').value = iso(today);
  document.getElementById('resolveRemark').value = esc.remark || '';
  document.getElementById('resolveType').value = 'Discount / Debit Note';
  
  const coverInput = document.getElementById('resolveCoverAmount');
  if (coverInput) coverInput.value = '';

  const bills = activeBills(m).sort((a, b) => (a.policyDate || a.firstDate).localeCompare(b.policyDate || b.firstDate));
  const container = document.getElementById('settleBillList');
  if (!bills.length) {
    container.innerHTML = '<p class="modal-copy">No active unpaid bills for this Marka.</p>';
  } else {
    container.innerHTML = bills.map(b => `
      <div class="settle-bill-item">
        <input type="checkbox" class="settle-check" data-bill-id="${b.id}" onchange="updateSettleSummary()">
        <div>
          <b>Bill ${fmt(b.firstDate)}</b> (Due: ${fmt(b.policyDate || b.firstDate)})
          <small style="display:block;color:#75847e;">${(b.billNos || []).join(', ') || 'No invoice ref'}</small>
        </div>
        <span>Due: ${money(b.balance)}</span>
        <input type="number" class="settle-amt" data-bill-id="${b.id}" value="${b.balance}" max="${b.balance}" min="0" oninput="updateSettleSummary()" placeholder="Settle amt">
      </div>
    `).join('');
  }
  toggleResolutionType();
  updateSettleSummary();
  openModal('resolveModal');
}

function onResolveCoverAmountInput() {
  const coverAmt = +document.getElementById('resolveCoverAmount')?.value || 0;
  const markaId = document.getElementById('resolveMarkaId').value;
  const m = markas.find(x => x.id === markaId);
  if (!m) return;

  const bills = activeBills(m).sort((a, b) => (a.policyDate || a.firstDate).localeCompare(b.policyDate || b.firstDate));
  
  if (coverAmt > 0) {
    let remaining = coverAmt;
    bills.forEach(b => {
      const chk = document.querySelector(`.settle-check[data-bill-id="${b.id}"]`);
      const inp = document.querySelector(`.settle-amt[data-bill-id="${b.id}"]`);
      if (!chk || !inp) return;
      if (remaining <= 0) {
        chk.checked = false;
        inp.value = 0;
      } else {
        const alloc = Math.min(remaining, b.balance);
        remaining -= alloc;
        chk.checked = true;
        inp.value = alloc;
      }
    });
  } else {
    bills.forEach(b => {
      const chk = document.querySelector(`.settle-check[data-bill-id="${b.id}"]`);
      const inp = document.querySelector(`.settle-amt[data-bill-id="${b.id}"]`);
      if (chk && inp) {
        chk.checked = false;
        inp.value = b.balance;
      }
    });
  }
  updateSettleSummary();
}
window.onResolveCoverAmountInput = onResolveCoverAmountInput;

function toggleResolutionType() {
  const mode = document.getElementById('resolveType').value;
  const container = document.getElementById('settleBillsContainer');
  if (mode === 'Resolved without Adjustment' || mode === 'Direct Refund') {
    container.style.display = 'none';
  } else {
    container.style.display = 'block';
  }
  updateSettleSummary();
}

function selectAllSettleBills(select) {
  document.querySelectorAll('.settle-check').forEach(chk => chk.checked = select);
  updateSettleSummary();
}

function updateSettleSummary() {
  const mode = document.getElementById('resolveType').value;
  if (mode === 'Resolved without Adjustment' || mode === 'Direct Refund') {
    document.getElementById('settleSummary').textContent = `${mode} — No balance reduction on bills.`;
    return;
  }
  let total = 0;
  let count = 0;
  document.querySelectorAll('.settle-check:checked').forEach(chk => {
    const bId = chk.dataset.billId;
    const input = document.querySelector(`.settle-amt[data-bill-id="${bId}"]`);
    const amt = input ? (+input.value || 0) : 0;
    total += amt;
    count++;
  });
  document.getElementById('settleSummary').textContent =
    count > 0 ? `Total settlement: ${money(total)} across ${count} selected bill${count > 1 ? 's' : ''}` : 'No bills selected for settlement adjustment.';
}

function openEscalationDetails(markaId, escId) {
  let m = markas.find(x => x.id === markaId || x.marka === markaId);
  if (!m) m = markas[0];
  if (!m) return toast('Marka not found.');
  if (!m.escalations) m.escalations = [];
  let esc = m.escalations.find(e => String(e.id) === String(escId));
  if (!esc) {
    const histIdx = String(escId).startsWith('h_crm_') ? parseInt(String(escId).split('_').pop(), 10) : -1;
    const h = (histIdx >= 0 && m.history) ? m.history[histIdx] : null;
    esc = {
      id: escId,
      date: h ? h.date : iso(today),
      type: (h ? h.status : null) || 'Claim Matter',
      claimNumber: h ? (h.claimNumber || '') : '',
      waComplaintNo: h ? (h.waComplaintNo || '') : '',
      escalatedTo: h ? (h.escalatedTo || '') : '',
      followper: (h ? h.followper : null) || ownerOf(m),
      status: 'Resolved',
      remark: h ? (h.remark || '') : '',
      resolutionType: 'Resolved without Adjustment',
      resolutionNote: h ? (h.remark || 'Settled') : 'Settled'
    };
  }

  document.getElementById('escDetailsTitle').textContent = `${esc.type} Details · ${escapeHtml(partyLabel(m))} · ${escapeHtml(m.master)}`;
  
  const isOpen = (esc.status || 'Open').toLowerCase() === 'open';
  let taggedBillsHtml = '';
  if (esc.billIds && esc.billIds.length > 0) {
    const tagged = (m.bills || []).filter(b => esc.billIds.includes(b.id));
    if (tagged.length > 0) {
      taggedBillsHtml = `
        <div style="margin-top:10px;">
          <b style="font-size:11px; color:#495d56; text-transform:uppercase;">TAGGED INVOICES:</b>
          <div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:4px;">
            ${tagged.map(b => `<span style="background:#edf6f2; border:1px solid #c0e7d5; padding:3px 8px; border-radius:4px; font-size:11px; font-family:'DM Mono',monospace;">Bill ${fmt(b.firstDate)} ${(b.billNos || []).join(', ')} · Due: ${money(b.balance)}</span>`).join('')}
          </div>
        </div>
      `;
    }
  }

  let resolutionHtml = '';
  if (!isOpen) {
    let settledBreakdown = '';
    if (esc.settledBills && esc.settledBills.length > 0) {
      settledBreakdown = `
        <div style="margin-top:10px;">
          <b style="font-size:11px; color:#087454; text-transform:uppercase;">SETTLED INVOICES BREAKDOWN:</b>
          <div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:4px;">
            ${esc.settledBills.map(s => `<span style="background:#fff; border:1px solid #a4dfc4; padding:3px 8px; border-radius:4px; font-size:11px; font-family:'DM Mono',monospace; color:#087454;">Bill ${fmt(s.date || s.firstDate)} · Settled: ${money(s.amount)}</span>`).join('')}
          </div>
        </div>
      `;
    }

    resolutionHtml = `
      <div style="background:#f0faf5; border:1px solid #bce4d2; border-radius:8px; padding:14px 16px; margin-top:14px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; margin-bottom:10px;">
          <span style="font-size:11px; font-weight:800; color:#087454; letter-spacing:0.5px; text-transform:uppercase;">✓ RESOLUTION &amp; SETTLEMENT AUDIT TRAIL</span>
          <span class="status closed" style="font-weight:700;">RESOLVED</span>
        </div>
        <div class="form-grid" style="grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap:10px; margin-bottom:10px;">
          <div><small style="color:#6d827a; display:block;">Action / Decision</small><b>${escapeHtml(esc.resolutionType || 'Resolved')}</b></div>
          <div><small style="color:#6d827a; display:block;">Resolution Date</small><b>${fmt(esc.resolvedDate)}</b></div>
          <div><small style="color:#6d827a; display:block;">Resolved By</small><b>${escapeHtml(esc.resolvedBy || esc.followper || 'Admin')}</b></div>
          <div><small style="color:#6d827a; display:block;">Settled / Adjusted Amount</small><b style="font-family:'DM Mono',monospace; color:#087454; font-size:14px;">${money(esc.settledAmount || 0)}</b></div>
        </div>
        <div style="background:#fff; border:1px solid #d7ebe1; border-radius:6px; padding:10px; margin-top:6px;">
          <small style="color:#6d827a; display:block; margin-bottom:2px;">Resolution Remarks / Settlement Note:</small>
          <div style="color:#1d3d31; font-size:12px; line-height:1.4;">${escapeHtml(esc.resolutionNote || esc.remark || 'Resolved and closed.')}</div>
        </div>
        ${settledBreakdown}
      </div>
    `;
  } else {
    resolutionHtml = `
      <div style="background:#fff8f4; border:1px solid #fed7c3; border-radius:8px; padding:12px 16px; margin-top:14px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
        <div>
          <span class="status overdue" style="font-weight:700;">OPEN &amp; PENDING ACTION</span>
          <span style="font-size:12px; color:#a1471f; margin-left:8px;">This ticket is currently active and requires resolution.</span>
        </div>
        <button type="button" class="btn primary" onclick="closeModal('escDetailsModal'); openResolution('${m.id}', '${esc.id}')">Resolve &amp; Settle Ticket</button>
      </div>
    `;
  }

  document.getElementById('escDetailsBody').innerHTML = `
    <div style="background:#fff; border:1px solid #e1e9e5; border-radius:8px; padding:14px 16px;">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; margin-bottom:10px; border-bottom:1px solid #f0f4f2; padding-bottom:8px;">
        <div>
          <span style="font-size:11px; font-weight:800; color:#495d56; letter-spacing:0.5px; text-transform:uppercase;">TICKET INFORMATION</span>
          <h3 style="margin:2px 0 0; font-size:16px; color:#182e25;">${escapeHtml(partyLabel(m))} · ${escapeHtml(m.master)}</h3>
        </div>
        <div style="display:flex; gap:6px; align-items:center;">
          <span class="status active">${escapeHtml(esc.type)}</span>
          <span class="status ${isOpen ? 'overdue' : 'closed'}">${isOpen ? 'OPEN' : 'RESOLVED'}</span>
        </div>
      </div>

      <div class="form-grid" style="grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap:10px;">
        <div><small style="color:#788882; display:block;">Date Logged</small><b>${fmt(esc.date)}</b></div>
        <div><small style="color:#788882; display:block;">Created By</small><b>${escapeHtml(esc.followper || '—')}</b></div>
        <div><small style="color:#788882; display:block;">Assigned / Escalated To</small><b style="color:#087454;">${escapeHtml(esc.escalatedTo || '—')}</b></div>
        <div><small style="color:#788882; display:block;">Ref / Ticket No</small><b style="font-family:'DM Mono',monospace;">${escapeHtml(esc.claimNumber || esc.waComplaintNo || '—')}</b></div>
      </div>

      <div style="margin-top:10px; background:#f9fbfa; border:1px solid #edf2f0; border-radius:6px; padding:10px;">
        <small style="color:#788882; display:block; margin-bottom:2px;">Original Issue / Reason / Conversation Remark:</small>
        <div style="color:#2b4238; font-size:12px; line-height:1.4;">${escapeHtml(esc.remark || 'No description provided.')}</div>
      </div>

      ${taggedBillsHtml}
    </div>

    ${resolutionHtml}
  `;

  document.getElementById('escDetailsTimeline').innerHTML = renderHistoryTimeline(m);

  const footerActions = document.getElementById('escDetailsFooterActions');
  if (footerActions) {
    if (isOpen) {
      footerActions.innerHTML = `<button type="button" class="btn primary" onclick="closeModal('escDetailsModal'); openResolution('${m.id}', '${esc.id}')">Resolve &amp; Settle</button>`;
    } else {
      footerActions.innerHTML = `<button type="button" class="btn secondary" onclick="closeModal('escDetailsModal'); openHistory('${m.id}')">View Full Marka History</button>`;
    }
  }

  openModal('escDetailsModal');
}
window.openEscalationDetails = openEscalationDetails;

async function saveResolution(e) {
  e.preventDefault();
  const markaId = document.getElementById('resolveMarkaId').value;
  const escId = document.getElementById('resolveEscId').value;
  const m = markas.find(x => x.id === markaId);
  if (!m) return toast('Marka not found.');
  const esc = (m.escalations || []).find(e => e.id === escId);
  if (!esc) return toast('Escalation not found.');
  
  const resDate = document.getElementById('resolveDate').value;
  const resType = document.getElementById('resolveType').value;
  const resRemark = document.getElementById('resolveRemark').value.trim();
  const coverAmount = +document.getElementById('resolveCoverAmount')?.value || 0;
  const resolvedBy = (window.currentUser && window.currentUser.followperName && window.currentUser.followperName !== 'all') ? window.currentUser.followperName : (window.currentUser && window.currentUser.email ? window.currentUser.email : 'Admin');
  
  let totalSettled = 0;
  const settledBills = [];
  
  if (resType !== 'Resolved without Adjustment' && resType !== 'Direct Refund') {
    const checks = document.querySelectorAll('.settle-check:checked');
    checks.forEach(chk => {
      const bId = chk.dataset.billId;
      const b = m.bills.find(x => String(x.id) === String(bId));
      const input = document.querySelector(`.settle-amt[data-bill-id="${bId}"]`);
      const amt = input ? Math.min(+input.value || 0, b ? b.balance : 0) : 0;
      if (b && amt > 0) {
        settledBills.push({ billId: b.id, date: b.firstDate, amount: amt, settled: (b.balance - amt) === 0 });
        totalSettled += amt;
      }
    });
  }
  
  if (isOnlineMode()) {
    const payload = {
      markaId,
      escId,
      resolveDate: resDate,
      resolveType: resType,
      resolveRemark: resRemark,
      resolvedBy: resolvedBy,
      coverAmount: coverAmount,
      settlements: settledBills.map(b => ({ billId: b.billId, amount: b.amount }))
    };
    try {
      const res = await fetch('/api/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        closeModal('resolveModal');
        await syncWithDatabase();
        toast('Escalation resolved in SQLite database.');
      } else {
        const err = await res.json();
        toast('Error: ' + err.error);
      }
    } catch (err) {
      toast('API error: ' + err.message);
    }
  } else {
    // Local / offline resolution
    if (settledBills.length > 0) {
      settledBills.forEach(s => {
        const b = m.bills.find(x => String(x.id) === String(s.billId));
        if (b) b.balance = Math.max(0, b.balance - s.amount);
      });
    }
    
    esc.status = 'Resolved';
    esc.resolvedDate = resDate;
    esc.resolutionType = resType;
    esc.settledAmount = totalSettled;
    esc.coverAmount = coverAmount;
    esc.settledBills = settledBills;
    esc.resolutionNote = resRemark;
    esc.resolvedBy = resolvedBy;
    
    const historyRemark = totalSettled > 0 ?
      `[${esc.type} RESOLVED] ${resType}: ${money(totalSettled)} settled across ${settledBills.length} bill(s). Note: ${resRemark}` :
      `[${esc.type} RESOLVED] ${resType}. Note: ${resRemark}`;
    
    m.history.push({
      type: 'followup',
      date: resDate,
      followper: resolvedBy,
      status: 'Claim Resolved',
      contact: 'CRM Resolution',
      mode: 'Email',
      remark: historyRemark,
      expected: 0,
      promise: '',
      next: totalOutstanding(m) > 0 ? autoNextDate(m, 2) : ''
    });
    
    const remainingDue = totalOutstanding(m);
    if (remainingDue <= 0) {
      m.nextDate = '';
      m.lastStatus = 'Payment Received';
      m.remark = 'All outstanding dues cleared after claim settlement.';
    } else {
      m.nextDate = autoNextDate(m, 2);
      m.lastStatus = 'Claim Resolved';
      m.remark = `Claim resolved with ${money(totalSettled)} settlement. ${money(remainingDue)} remaining.`;
    }
    m.lastDate = resDate;
    
    save();
    closeModal('resolveModal');
    renderAll();
    toast(`${esc.type} resolved locally; balance updated.`);
  }
}

// ==========================================
// IMPORT & EXPORT
// ==========================================
// CSV Parser Helpers
function parseCsvLine(text) {
  const result = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') {
      if (inQuotes && text[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += char;
    }
  }
  result.push(cur.trim());
  return result;
}

function parseAmount(val) {
  if (typeof val === 'number') return val;
  if (!val) return 0;
  let clean = String(val).replace(/[₹\s'"]/g, '').trim();
  clean = clean.replace(/,/g, '');
  const n = parseFloat(clean);
  return isNaN(n) ? 0 : n;
}

function parseCsvDate(str) {
  if (!str) return '';
  str = String(str).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  
  // Excel serial number date (e.g. 45532)
  if (/^\d{5}$/.test(str)) {
    const d = new Date((parseInt(str, 10) - 25569) * 86400 * 1000);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  // Handle month names: 01-Sep-2026, 15-Aug-26, 01/September/2026
  const monthMap = {
    jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
    jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
    january: '01', february: '02', march: '03', april: '04', may: '05', june: '06',
    july: '07', august: '08', september: '09', october: '10', november: '11', december: '12'
  };

  const parts = str.split(/[\/\-\.\s]+/);
  if (parts.length === 3) {
    let p1 = parts[0].toLowerCase();
    let p2 = parts[1].toLowerCase();
    let p3 = parts[2].toLowerCase();

    // Check if middle part is month name (e.g. 01-Sep-2026 or 01-Sep-26)
    if (monthMap[p2]) {
      const day = String(parseInt(p1, 10)).padStart(2, '0');
      const mon = monthMap[p2];
      let yr = parseInt(p3, 10);
      if (yr < 100) yr += 2000;
      return `${yr}-${mon}-${day}`;
    }
    // Check if first part is month name (e.g. Sep-01-2026)
    if (monthMap[p1]) {
      const mon = monthMap[p1];
      const day = String(parseInt(p2, 10)).padStart(2, '0');
      let yr = parseInt(p3, 10);
      if (yr < 100) yr += 2000;
      return `${yr}-${mon}-${day}`;
    }

    // Numeric parts
    const n1 = parseInt(p1, 10);
    const n2 = parseInt(p2, 10);
    let n3 = parseInt(p3, 10);
    if (n3 < 100) n3 += 2000;

    if (parts[0].length === 4) { // YYYY-MM-DD
      return `${parts[0]}-${String(n2).padStart(2, '0')}-${String(n3).padStart(2, '0')}`;
    }
    // DD-MM-YYYY or MM-DD-YYYY
    if (n1 > 12 && n2 <= 12) {
      return `${n3}-${String(n2).padStart(2, '0')}-${String(n1).padStart(2, '0')}`;
    } else if (n2 > 12 && n1 <= 12) {
      return `${n3}-${String(n1).padStart(2, '0')}-${String(n2).padStart(2, '0')}`;
    } else {
      // Default to DD-MM-YYYY (Indian format)
      return `${n3}-${String(n2).padStart(2, '0')}-${String(n1).padStart(2, '0')}`;
    }
  }

  const d = new Date(str);
  if (!isNaN(d.getTime())) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  return '';
}

// Universal CSV parser supporting comma, semicolon, tab and quoted multiline values
function parseUniversalCsv(text) {
  if (!text) return [];
  const sample = text.slice(0, 2000);
  const countComma = (sample.match(/,/g) || []).length;
  const countSemi = (sample.match(/;/g) || []).length;
  const countTab = (sample.match(/\t/g) || []).length;
  let delim = ',';
  if (countSemi > countComma && countSemi > countTab) delim = ';';
  else if (countTab > countComma && countTab > countSemi) delim = '\t';

  const rows = [];
  let row = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const next = text[i + 1];
    if (char === '"') {
      if (inQuotes && next === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === delim && !inQuotes) {
      row.push(cur.trim());
      cur = '';
    } else if ((char === '\r' || char === '\n') && !inQuotes) {
      if (char === '\r' && next === '\n') i++;
      row.push(cur.trim());
      cur = '';
      if (row.length > 0 && row.some(cell => cell !== '')) {
        rows.push(row);
      }
      row = [];
    } else {
      cur += char;
    }
  }
  if (cur || row.length > 0) {
    row.push(cur.trim());
    if (row.some(cell => cell !== '')) {
      rows.push(row);
    }
  }
  return rows;
}

window.parseCsvLine = parseCsvLine;
window.parseAmount = parseAmount;
window.parseCsvDate = parseCsvDate;
window.parseUniversalCsv = parseUniversalCsv;

function importFile(e) {
  const f = e.target.files[0];
  if (!f) return;
  
  toast('Processing ' + f.name + '...');

  const parseWithXlsx = (buffer) => {
    try {
      const workbook = XLSX.read(buffer, { type: 'array', cellDates: true, raw: false });
      
      let bestSheet = null;
      let maxRows = 0;
      (workbook.SheetNames || []).forEach(sName => {
        const s = workbook.Sheets[sName];
        if (s) {
          const rows = XLSX.utils.sheet_to_json(s, { header: 1, defval: '', raw: false });
          if (rows && rows.length > maxRows) {
            maxRows = rows.length;
            bestSheet = s;
          }
        }
      });

      if (!bestSheet || maxRows === 0) {
        return parseAsTextFallback();
      }

      const grid = XLSX.utils.sheet_to_json(bestSheet, { header: 1, defval: '', raw: false });
      if (!grid || !grid.length) {
        return parseAsTextFallback();
      }

      processImportedRows(grid, f.name, f.lastModified);
    } catch (err) {
      console.warn('XLSX engine notice:', err);
      parseAsTextFallback();
    }
  };

  const parseAsTextFallback = () => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = reader.result;
        const grid = parseUniversalCsv(text);
        if (!grid || !grid.length) return toast('Empty file or unreadable format.');
        processImportedRows(grid, f.name, f.lastModified);
      } catch (err) {
        console.error('Fallback CSV parsing error:', err);
        toast('Failed to parse file: ' + err.message);
      }
    };
    reader.readAsText(f);
  };

  const reader = new FileReader();
  reader.onload = (evt) => {
    const data = new Uint8Array(evt.target.result);
    if (e.target) e.target.value = '';
    if (typeof XLSX !== 'undefined') {
      parseWithXlsx(data);
    } else {
      toast('Loading Excel engine...');
      loadXlsx().then(() => parseWithXlsx(data), () => parseAsTextFallback());
    }
  };
  reader.readAsArrayBuffer(f);
}

const importCSV = importFile;
window.importFile = importFile;
window.importCSV = importCSV;

function processImportedRows(rawInput, fileName = 'Imported File', fileTime = 0) {
  if (!rawInput || !rawInput.length) {
    return toast('The uploaded file is empty.');
  }
  window._explicitAdminReset = false;
  localStorage.removeItem('collectiq_admin_cleared');
  localSet('collectiq_live_mode', 'true');

  let rowsToProcess = [];

  // 1. If input is 2D array of rows
  if (Array.isArray(rawInput) && rawInput.length > 0 && Array.isArray(rawInput[0])) {
    let headerRowIdx = -1;
    for (let i = 0; i < Math.min(15, rawInput.length); i++) {
      const lineStr = rawInput[i].map(c => String(c || '').toLowerCase()).join(' ');
      if (
        (lineStr.includes('marka') || lineStr.includes('party') || lineStr.includes('group') || lineStr.includes('customer') || lineStr.includes('ledger')) ||
        (lineStr.includes('balance') || lineStr.includes('outstanding') || lineStr.includes('amount') || lineStr.includes('bill')) ||
        (lineStr.includes('master') || lineStr.includes('policy'))
      ) {
        headerRowIdx = i;
        break;
      }
    }

    if (headerRowIdx === -1) headerRowIdx = 0;

    const rawHeaders = rawInput[headerRowIdx].map(h => String(h || '').trim());
    const cleanHeaders = rawHeaders.map(h => h.toLowerCase().replace(/[^a-z0-9]/g, ''));

    for (let r = headerRowIdx + 1; r < rawInput.length; r++) {
      const line = rawInput[r];
      if (!line || !line.some(c => String(c || '').trim() !== '')) continue;
      const rowObj = {};
      cleanHeaders.forEach((h, colIdx) => {
        if (h) rowObj[h] = line[colIdx] !== undefined ? line[colIdx] : '';
        else rowObj['col_' + colIdx] = line[colIdx] !== undefined ? line[colIdx] : '';
      });
      rowObj._rawLine = line;
      rowsToProcess.push(rowObj);
    }
  } 
  // 2. If input is array of objects
  else if (Array.isArray(rawInput) && rawInput.length > 0 && typeof rawInput[0] === 'object') {
    rowsToProcess = rawInput;
  }

  if (!rowsToProcess.length) {
    return toast('No data rows found to process in ' + fileName);
  }

  const markaMap = new Map();
  let totalBillsCount = 0;

  rowsToProcess.forEach(rawRow => {
    const row = {};
    for (const [k, v] of Object.entries(rawRow)) {
      if (k === '_rawLine') continue;
      const cleanKey = String(k).toLowerCase().trim().replace(/[^a-z0-9]/g, '');
      row[cleanKey] = v;
    }

    // Extract Party: the full party name; the marka / group code is kept beside it
    // (one marka code can cover several parties).
    let markaCode = String(
      row['markagroup'] || row['markagrou'] || row['marka'] || row['group'] || row['markaname'] || ''
    ).trim();
    let markaName = (
      row['party'] || row['partyname'] || row['customername'] || row['accountname'] || row['particulars'] || row['ledger'] || row['name'] || ''
    );
    // Positional fallback: Column B (index 1) or Column C (index 2)
    if (!markaName && rawRow._rawLine && Array.isArray(rawRow._rawLine)) {
      if (rawRow._rawLine[1] && String(rawRow._rawLine[1]).trim()) {
        markaName = String(rawRow._rawLine[1]);
      } else if (rawRow._rawLine[2] && String(rawRow._rawLine[2]).trim()) {
        markaName = String(rawRow._rawLine[2]);
      }
    }
    if (!markaName) markaName = markaCode;

    markaName = String(markaName || '').replace(/\s+/g, ' ').trim();
    if (!markaName) return;

    // Extract Bill Date
    let rawBillDate = (
      row['billdate'] || row['date'] || row['firstdate'] || row['invoicedate'] || row['voucherdate'] || row['invdate'] || row['docdate'] || ''
    );
    if (!rawBillDate && rawRow._rawLine && rawRow._rawLine[3]) rawBillDate = rawRow._rawLine[3];
    const billDate = parseCsvDate(rawBillDate) || iso(today);

    // Extract Balance
    let rawBalance = (
      row['balance'] !== undefined && row['balance'] !== '' ? row['balance'] :
      row['outstanding'] !== undefined && row['outstanding'] !== '' ? row['outstanding'] :
      row['balamt'] !== undefined && row['balamt'] !== '' ? row['balamt'] :
      row['netbalance'] !== undefined && row['netbalance'] !== '' ? row['netbalance'] :
      row['billamt'] !== undefined && row['billamt'] !== '' ? row['billamt'] :
      row['debit'] !== undefined && row['debit'] !== '' ? row['debit'] :
      row['dramount'] !== undefined && row['dramount'] !== '' ? row['dramount'] :
      row['amount'] !== undefined && row['amount'] !== '' ? row['amount'] : 0
    );
    if (rawBalance === 0 && rawRow._rawLine && rawRow._rawLine[14] !== undefined) {
      rawBalance = rawRow._rawLine[14];
    }
    const balance = parseAmount(rawBalance);

    // Extract Master
    let master = (
      row['master'] || row['mastername'] || row['salesmaster'] || row['agent'] || row['broker'] || ''
    );
    if (!master && rawRow._rawLine && rawRow._rawLine[17]) master = rawRow._rawLine[17];
    master = String(master || 'Unassigned Master').trim();

    // Extract Collection Person / Followper
    let own = (
      row['collectionperson'] || row['collectionp'] || row['collection'] || row['followper'] || row['doer'] || row['salesperson'] || row['assignedto'] || row['executive'] || ''
    );
    if (!own && rawRow._rawLine && rawRow._rawLine[18]) own = rawRow._rawLine[18];
    own = String(own || '').trim();

    // Extract Bill No
    let billNo = (
      row['billno'] || row['invoiceno'] || row['vchno'] || row['refno'] || row['billnumber'] || row['invno'] || ''
    );
    if (!billNo && rawRow._rawLine && rawRow._rawLine[4]) billNo = rawRow._rawLine[4];
    billNo = String(billNo || '').trim();

    // Extract Policy Date
    let rawPolicyDate = (
      row['policydate'] || row['policyduedate'] || row['duedate'] || row['dueon'] || ''
    );
    if (!rawPolicyDate && rawRow._rawLine && rawRow._rawLine[20]) rawPolicyDate = rawRow._rawLine[20];
    const policyDate = parseCsvDate(rawPolicyDate) || billDate;

    // Extract Policy Name
    let policyName = (
      row['policyname'] || row['policy'] || ''
    );
    if (!policyName && rawRow._rawLine && rawRow._rawLine[21]) policyName = rawRow._rawLine[21];
    policyName = String(policyName || 'NET').trim();

    totalBillsCount++;

    const cleanMarkaKey = PartyCheck.partyKey(markaName, master);
    if (!markaMap.has(cleanMarkaKey)) {
      markaMap.set(cleanMarkaKey, { marka: markaName, markaCode, master, own, bills: [] });
    }
    const mg = markaMap.get(cleanMarkaKey);

    // Smart in-file bill deduplication
    const existingInMg = mg.bills.find(b => 
      (billNo && b.firstDate === billDate && (b.billNos || []).includes(billNo)) ||
      (!billNo && b.firstDate === billDate && Math.abs(b.balance - balance) < 0.01)
    );
    if (existingInMg) {
      existingInMg.balance = balance;
      existingInMg.sourceAmount = balance;
      existingInMg.policyDate = policyDate;
      existingInMg.policyName = policyName;
      if (billNo && !existingInMg.billNos.includes(billNo)) {
        existingInMg.billNos.push(billNo);
      }
    } else {
      mg.bills.push({
        firstDate: billDate,
        balance: balance,
        sourceAmount: balance,
        billCount: 1,
        billNos: billNo ? [billNo] : [],
        policyDate: policyDate,
        policyName: policyName
      });
    }
  });

  if (markaMap.size === 0) {
    return toast('⚠️ No valid Markas found in file. Please ensure columns include Marka / Party.');
  }

  const syncModeEl = document.querySelector('input[name="importSyncMode"]:checked');
  const syncMode = syncModeEl ? syncModeEl.value : 'sync';

  let updated = 0;
  let addedBills = 0;
  let updatedBills = 0;
  let clearedBills = 0;
  let heldParties = 0;
  let heldAmount = 0;
  let lateParties = 0;
  const seenIds = new Set(); // parties this file listed
  const partyPayments = paymentsByParty();
  // Kept on each party: "Sync from Decent" must not take a payment off again
  // that this report already has.
  const asOf = OutstandingSync.reportTime(fileTime);

  markaMap.forEach((data, cleanMarkaKey) => {
    const targetMarkaName = data.marka;
    // Same master + full name; by name alone only when that name is one party.
    let m = markas.find(x => x.marka && PartyCheck.partyKey(x.marka, x.master) === cleanMarkaKey);
    if (!m) {
      const sameName = markas.filter(x => PartyCheck.normKey(x.marka) === PartyCheck.normKey(targetMarkaName));
      if (sameName.length === 1) m = sameName[0];
    }
    if (m) {
      seenIds.add(String(m.id));
      // Payments recorded here that the ERP does not have yet are kept.
      const r = OutstandingSync.applyReport(m, data.bills, {
        mode: syncMode,
        payments: partyPayments.get(m) || [],
        today: iso(new Date()),
        asOf,
        makeId: () => Date.now() + updated + addedBills++
      });
      updatedBills += r.updated;
      clearedBills += r.cleared.length;
      const erpCleared = r.cleared;
      if (r.held) { heldParties++; heldAmount += r.held; }
      if (r.late) lateParties++;
      // A part file leaves the other bills at an older date: then it is not known.
      if (syncMode === 'sync') m.erpAsOf = asOf; else delete m.erpAsOf;

      m.master = data.master || m.master;
      if (data.markaCode) m.markaCode = data.markaCode;
      if (ownerOf(m) === 'Unassigned' && data.own) m.owner = data.own;
      // No date yet, or nobody has followed up yet: plan from the due date
      if (totalOutstanding(m) > 0 && (!m.nextDate || followUpCount(m) === 0)) {
        m.nextDate = autoNextDate(m, 1);
      } else if (totalOutstanding(m) === 0) {
        m.nextDate = '';
      }
      // Dues paid in the ERP: say so in the party's history and plan the next
      // follow-up from the bills still open (not the date set for the old dues).
      if (erpCleared.length) {
        const now = iso(new Date());
        FollowupActions.noteErpClear(m, { date: now, today: now, bills: erpCleared, money });
      }
    } else {
      const existingOwner = markas.find(x => PartyCheck.normKey(x.master) === PartyCheck.normKey(data.master) &&
        data.markaCode && PartyCheck.normKey(x.markaCode || x.marka) === PartyCheck.normKey(data.markaCode));
      const bills = [];
      data.bills.forEach((b) => {
        bills.push(OutstandingSync.newBill(b, Date.now() + updated + bills.length));
      });
      markas.push({
        id: uid(),
        marka: targetMarkaName,
        markaCode: data.markaCode || '',
        master: data.master,
        owner: data.own || (existingOwner && ownerOf(existingOwner)) || getMasterFollowper(data.master) || 'Unassigned',
        nextDate: '',
        lastDate: '',
        lastStatus: '',
        remark: 'New outstanding sync.',
        ptp: '',
        expected: 0,
        history: [],
        bills: bills,
        erpAsOf: asOf,
        escalations: []
      });
      const added = markas[markas.length - 1];
      seenIds.add(String(added.id));
      added.nextDate = autoNextDate(added, 1);
    }
    updated++;
  });

  // Parties that still owe here but were not in the file: marked, so the list
  // stays on the Sync outstanding page until somebody has checked them.
  const missingMark = syncMode === 'sync' ? OutstandingSync.markMissing(markas, seenIds, { today: iso(new Date()), file: fileName }) : null;

  save();
  saveAllMarkasCloud(markas);
  closeModal('importModal');
  renderAll();
  switchView('schedule');

  toast(`✓ Successfully imported ${updated} Markas (${totalBillsCount} bills processed) from ${fileName}!` +
    (heldParties ? ` ${money(heldAmount)} paid by ${heldParties} ${heldParties === 1 ? 'party' : 'parties'} is not in the ERP yet and was kept as paid.` : '') +
    (lateParties ? ` ${lateParties} ${lateParties === 1 ? 'party has' : 'parties have'} older payments missing in the ERP; see Sync outstanding.` : ''), heldParties || lateParties ? 12000 : undefined);

  // Parties that still owe in the app but were not in this file: shown for a
  // person to check and clear (never cleared on their own).
  if (missingMark) {
    const missing = PartyCheck.missingFromReport(markas, seenIds);
    if (missing.parties.length) openErpMissingReview(missing.parties, fileName, seenIds.size, missingMark.partial);
  }
}

// ---- Parties an ERP outstanding file did not list ----
let erpMissingList = [];
function openErpMissingReview(parties, fileName, seenCount, partial, reopened = false) {
  erpMissingList = parties;
  const total = parties.reduce((s, p) => s + p.amount, 0);
  const share = seenCount + parties.length ? Math.round((seenCount / (seenCount + parties.length)) * 100) : 0;
  const tick = !partial && !reopened;
  const box = document.getElementById('erpMissingBody');
  if (!box) return;
  const rows = parties.map((p, i) => {
    const d = p.oldestDue ? days(p.oldestDue) : 0;
    return `<tr>
      <td><input type="checkbox" class="erp-missing-pick" data-i="${i}" ${tick && !p.casePpl ? 'checked' : ''} aria-label="Clear ${escapeHtml(p.marka)}"></td>
      <td><b>${escapeHtml(p.markaCode || '')}</b> ${escapeHtml(p.marka || '')}${p.casePpl ? ' <small style="color:#a86915;">(Case / PPL)</small>' : ''}<br><small style="color:#6d827a;">${escapeHtml(p.master || '')}</small></td>
      <td style="text-align:right;">${money(p.amount)}<br><small style="color:#6d827a;">${p.bills} bill${p.bills === 1 ? '' : 's'}</small></td>
      <td>${fmt(p.oldestDue)}<br><small style="color:#6d827a;">${d > 0 ? d + ' days' : ''}</small></td>
    </tr>`;
  }).join('');
  box.innerHTML = `
    <p class="modal-copy"><b>${parties.length}</b> parties still owe <b>${money(total)}</b> in CollectIQ but are <b>not in ${reopened ? 'the last ERP outstanding report' : `"${escapeHtml(fileName)}"`}</b>.
      A full ERP outstanding report leaves a party out only when it owes nothing, so these were most likely paid in full in the ERP.</p>
    ${partial ? `<p class="modal-copy" style="background:#fef2f2;border:1px solid #fecaca;color:#991b1b;padding:8px 10px;border-radius:6px;">⚠️ This file listed only ${seenCount} of ${seenCount + parties.length} parties with dues (${share}%). It may be a part report (one master only). Clear only parties you have checked in the ERP.</p>` : ''}
    <p class="modal-copy">Tick the parties whose dues are ₹0 in the ERP. Their bills are marked cleared and a "Bills Cleared in ERP" line goes in their history. Untick anything you are not sure about; nothing is cleared until you press the button.</p>
    <div style="display:flex;gap:8px;align-items:center;margin:6px 0;">
      <label style="font-size:13px;display:inline-flex;gap:6px;align-items:center;margin:0;"><input type="checkbox" style="width:auto;margin:0;" id="erpMissingAll" onchange="toggleErpMissingAll(this.checked)" ${tick ? 'checked' : ''}> Select all</label>
    </div>
    <div style="max-height:46vh;overflow:auto;border:1px solid #dfe7e3;border-radius:8px;">
      <table style="width:100%;font-size:13px;"><thead><tr><th></th><th>Party / Master</th><th style="text-align:right;">Unpaid</th><th>Oldest due</th></tr></thead><tbody>${rows}</tbody></table>
    </div>`;
  openModal('erpMissingModal');
}

// The same list again, from the marks the last full sync left on the parties.
function erpMissingParties() {
  return PartyCheck.missingFromReport(markas.filter(m => m && m.erpMissing), []).parties;
}
function reopenErpMissingReview() {
  const parties = erpMissingParties();
  if (!parties.length) return toast('No parties are waiting for this check.');
  openErpMissingReview(parties, '', 0, false, true);
}
window.reopenErpMissingReview = reopenErpMissingReview;

// Payment records by party. Payments that came from the ERP's own report are
// left out: the ERP always has them.
function paymentsByParty() {
  const byId = new Map();
  markas.forEach(m => { if (m) byId.set(String(m.id), byId.has(String(m.id)) ? null : m); });
  const map = new Map();
  (payments || []).forEach(p => {
    if (!p || p.source === 'bulk-upload') return;
    const m = byId.get(String(p.markaId)) || PartyCheck.partyOfPayment(p, markas);
    if (!m) return;
    if (!map.has(m)) map.set(m, []);
    map.get(m).push(p);
  });
  return map;
}

// Sync outstanding page: what differs between CollectIQ and the ERP after the
// last sync. Display only.
function erpCheckView() {
  const box = document.getElementById('erpCheckPanel');
  if (!box) return;
  const byParty = paymentsByParty();
  const t = iso(new Date());
  const rows = [];
  markas.forEach(m => {
    if (!m) return;
    if (m.erpLate) rows.push({ m, late: true, amount: Number(m.erpLate.amount) || 0, date: m.erpLate.since });
    const open = OutstandingSync.unposted(m, byParty.get(m) || [], t);
    if (open) rows.push({ m, late: false, amount: open.amount, date: open.date });
  });
  rows.sort((a, b) => (b.late - a.late) || String(a.date).localeCompare(String(b.date)));
  const sum = list => list.reduce((s, x) => s + x.amount, 0);
  const missing = erpMissingParties();
  const count = n => `${n.toLocaleString('en-IN')} ${n === 1 ? 'party' : 'parties'}`;
  box.innerHTML = `
    <div class="panel erp-check">
      <div class="panel-head"><h2>Not in the last ERP report</h2><span class="erp-check-sum">${count(missing.length)} · ${money(sum(missing))}</span></div>
      <p>These parties owe in CollectIQ but were not in the last full outstanding report, so they have most likely paid in the ERP. They stay here until they are checked.</p>
      ${missing.length ? '<button type="button" class="btn" onclick="reopenErpMissingReview()">Review and clear</button>' : '<p class="erp-check-ok">Nothing to check.</p>'}
    </div>
    <div class="panel erp-check">
      <div class="panel-head"><h2>Paid in CollectIQ, not in the ERP yet</h2><span class="erp-check-sum">${count(new Set(rows.map(r => r.m)).size)} · ${money(sum(rows))}</span></div>
      <p>The accounts team should enter these payments in the ERP. A payment is kept as paid for ${OutstandingSync.HOLD_DAYS} days; after that the ERP balance is used and the party is due again.</p>
      ${rows.length ? `<div class="erp-check-list"><table class="dd-table"><thead><tr><th>Party</th><th>Master</th><th>Followper</th><th>Status</th><th class="num">Amount</th></tr></thead><tbody>${rows.map(r => `<tr>
        <td data-label="Party"><button type="button" class="dd-party" data-id="${escapeHtml(String(r.m.id))}" onclick="openHistory(this.dataset.id)" title="Open history">${escapeHtml(partyLabel(r.m))}</button></td>
        <td data-label="Master">${escapeHtml(r.m.master || '—')}</td>
        <td data-label="Followper">${escapeHtml(ownerOf(r.m) || '—')}</td>
        <td data-label="Status">${r.late ? `<span class="erp-tag late">Due again since ${fmt(r.date)}</span>` : `Paid ${fmt(r.date)}`}</td>
        <td data-label="Amount" class="num">${money(r.amount)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="erp-check-ok">Nothing is waiting.</p>'}
    </div>`;
}

// Small tags beside a party whose dues should be checked before calling.
function erpTags(m) {
  return (m.erpMissing ? '<span class="erp-tag" title="This party was not in the last ERP outstanding report. It may have paid; check before calling.">Not in ERP report – check</span>' : '') +
    (m.erpLate ? `<span class="erp-tag late" title="A payment recorded in CollectIQ is not in the ERP, so it is shown as due again. Check with accounts before calling.">${money(m.erpLate.amount)} paid, not in ERP</span>` : '');
}

window.openErpMissingReview = openErpMissingReview;

function toggleErpMissingAll(on) {
  document.querySelectorAll('#erpMissingBody .erp-missing-pick').forEach(c => { c.checked = on; });
}
window.toggleErpMissingAll = toggleErpMissingAll;

function clearErpMissingParties() {
  const picked = [...document.querySelectorAll('#erpMissingBody .erp-missing-pick')]
    .filter(c => c.checked).map(c => erpMissingList[Number(c.dataset.i)]).filter(Boolean);
  if (!picked.length) return toast('Tick at least one party to clear.', 5000);
  if (!liveToolAllowed('clear the bills of parties missing from the ERP file')) return;
  const total = picked.reduce((s, p) => s + p.amount, 0);
  if (!confirm(`Mark the unpaid bills of ${picked.length} parties (${money(total)}) as cleared in the ERP?\n\nEach party gets a "Bills Cleared in ERP" line in its history. Check these parties are ₹0 in the ERP first.`)) return;
  const now = iso(new Date());
  let done = 0;
  picked.forEach(p => {
    const m = markas.find(x => String(x.id) === String(p.id));
    if (!m) return;
    const cleared = [];
    (m.bills || []).forEach(b => {
      if (Number(b.balance) > 0) { cleared.push({ amount: Number(b.balance), billNos: b.billNos || [] }); b.balance = 0; b.erpBalance = 0; }
    });
    delete m.erpMissing;
    delete m.erpLate;
    if (cleared.length) { FollowupActions.noteErpClear(m, { date: now, today: now, bills: cleared, money }); done++; }
  });
  save();
  saveAllMarkasCloud(markas);
  closeModal('erpMissingModal');
  renderAll();
  toast(`✓ Bills cleared for ${done} parties (${money(total)}). Each has a "Bills Cleared in ERP" line in its history.`, 9000);
}
window.clearErpMissingParties = clearErpMissingParties;

async function clearAllData() {
  const isMasterAdmin = !!currentUser && currentUser.role === 'admin';

  if (!isMasterAdmin) {
    return toast('Access Denied: Only an Admin can reset/clear bills data.');
  }

  if (!confirm('⚠️ Are you sure you want to clear all existing Markas, Bills, and Collection Data?\n\nThis will give you a clean slate to upload your new dataset. (User logins and accounts will be preserved).')) {
    return;
  }

  window._explicitAdminReset = true;
  localSet('collectiq_admin_cleared', 'true');
  markas = [];
  payments = [];
  helpTickets = [];
  localStorage.removeItem('collectiq_markas_v4');
  localStorage.removeItem('collectiq_rokad_v4');
  localStorage.removeItem('collectiq_markas_v3');
  localStorage.removeItem('collectiq_rojkad_v3');
  localStorage.removeItem('collectiq_help_tickets_v4');

  if (firestoreDb) {
    try {
      const mSnap = await firestoreDb.collection('collectiq_markas').get();
      const batches = [];
      let curBatch = firestoreDb.batch();
      let opCount = 0;
      mSnap.docs.forEach(doc => {
        curBatch.delete(doc.ref);
        opCount++;
        if (opCount >= 400) {
          batches.push(curBatch);
          curBatch = firestoreDb.batch();
          opCount = 0;
        }
      });
      if (opCount > 0) batches.push(curBatch);
      for (const b of batches) {
        await b.commit();
      }

      const htSnap = await firestoreDb.collection('collectiq_help_tickets').get();
      const htBatch = firestoreDb.batch();
      htSnap.docs.forEach(doc => htBatch.delete(doc.ref));
      await htBatch.commit();

      const pSnap = await firestoreDb.collection('collectiq_payments').get();
      const pBatch = firestoreDb.batch();
      pSnap.docs.forEach(doc => pBatch.delete(doc.ref));
      await pBatch.commit();

      const clearTimestamp = new Date().toISOString();
      localSet('collectiq_last_cleared_at', clearTimestamp);
      await firestoreDb.collection('collectiq_config').doc('settings').set({
        masterFollowpers,
        masterCrrs,
        lastClearedAt: clearTimestamp,
        version: APP_STORAGE_VERSION,
        updatedAt: clearTimestamp
      });

      await firestoreDb.collection('collectiq').doc('main').set({
        markas: [],
        payments: [],
        helpTickets: [],
        masterFollowpers: masterFollowpers,
        updatedAt: clearTimestamp
      });

      toast('✓ Cloud DB collections completely cleared.');
    } catch (e) {
      console.warn('Cloud DB clear error:', e);
    }
  }

  if (isLocalServer()) {
    try {
      const res = await fetch('/api/clear-all-data', { method: 'POST' });
      if (res.ok) {
        toast('✓ All database collection records cleared.');
      }
    } catch (e) {
      console.warn('Backend clear notice:', e);
    }
  }

  save();
  renderAll();
  switchView('import');
  const modal = document.querySelector('#importModal');
  if (modal) modal.classList.add('open');
  toast('Clean slate ready! Choose your new Excel or CSV file to upload.');
}
function exportExcel() {
  const list = filtered();
  const rows = list.flatMap(m => m.bills.map(b => {
    const d = days(b.policyDate || b.firstDate);
    const dueStatus = b.balance < 0 ? 'Advance' : b.balance === 0 ? 'Cleared' : d > 0 ? `Overdue (${d} days)` : d === 0 ? 'Due Today' : `Upcoming (${Math.abs(d)} days)`;
    return {
      marka: partyLabel(m),
      master: m.master,
      masterFollowper: getMasterFollowper(m.master),
      markaFollowper: ownerOf(m),
      billDate: b.firstDate,
      policyDate: b.policyDate || b.firstDate,
      policyName: b.policyName || 'NET',
      billNos: (b.billNos || []).join(', ') || '—',
      originalAmount: b.sourceAmount,
      balance: b.balance,
      dueStatus: dueStatus,
      overdueDays: d > 0 ? d : 0,
      totalOutstanding: totalOutstanding(m),
      alreadyDueAmount: alreadyDueAmount(m),
      followUps: followUpCount(m),
      lastDate: m.lastDate || '—',
      nextDate: m.nextDate || '—',
      lastStatus: m.lastStatus || '—',
      remark: m.remark || '',
      ptp: m.ptp || '—',
      expected: m.expected || 0,
      gpLock: isLocked(m) ? 'Yes' : 'No'
    };
  }));
  
  const table = `<table><tr>
    <th>Marka</th>
    <th>Master</th>
    <th>Master Accountable Followper</th>
    <th>Marka Followper</th>
    <th>Bill Date (Invoice)</th>
    <th>Due Date (Policy)</th>
    <th>Policy</th>
    <th>Bill Numbers</th>
    <th>Original Amount (INR)</th>
    <th>Current Balance (INR)</th>
    <th>Due Status</th>
    <th>Overdue Days</th>
    <th>Marka Total Outstanding</th>
    <th>Marka Already Due</th>
    <th>Follow-up Count</th>
    <th>Last Contact Date (Actual)</th>
    <th>Next Scheduled Follow-up</th>
    <th>Last Status</th>
    <th>Last Remark</th>
    <th>PTP Promise Date</th>
    <th>Expected Amount</th>
    <th>GP Lock</th>
  </tr>${rows.map(r => `<tr>
    <td>${escapeHtml(r.marka)}</td>
    <td>${escapeHtml(r.master)}</td>
    <td>${escapeHtml(r.masterFollowper)}</td>
    <td>${escapeHtml(r.markaFollowper)}</td>
    <td>${r.billDate}</td>
    <td>${r.policyDate}</td>
    <td>${escapeHtml(r.policyName)}</td>
    <td>${escapeHtml(r.billNos)}</td>
    <td>${r.originalAmount}</td>
    <td>${r.balance}</td>
    <td>${escapeHtml(r.dueStatus)}</td>
    <td>${r.overdueDays}</td>
    <td>${r.totalOutstanding}</td>
    <td>${r.alreadyDueAmount}</td>
    <td>${r.followUps}</td>
    <td>${r.lastDate}</td>
    <td>${r.nextDate}</td>
    <td>${escapeHtml(r.lastStatus)}</td>
    <td>${escapeHtml(r.remark)}</td>
    <td>${r.ptp}</td>
    <td>${r.expected}</td>
    <td>${r.gpLock}</td>
  </tr>`).join('')}</table>`;
  
  const blob = new Blob(['\ufeff' + table], { type: 'application/vnd.ms-excel' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `collectiq-full-receivables-${iso(today)}.xls`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function exportDailySummaryExcel() {
  const activeMarkaList = filtered(activeMarkas());
  const doerMap = {};
  activeMarkaList.forEach(m => {
    const d = ownerOf(m);
    if (!doerMap[d]) doerMap[d] = { markas: 0, todayVisits: 0, todayCalls: 0, todayWa: 0, todayPtp: 0, totalVisits: 0, totalActions: 0 };
    doerMap[d].markas++;
    (m.history || []).forEach(h => {
      doerMap[d].totalActions++;
      const isV = h.mode && (h.mode.toLowerCase().includes('person') || h.mode.toLowerCase().includes('visit'));
      const isC = h.mode && h.mode.toLowerCase().includes('phone');
      const isW = h.mode && h.mode.toLowerCase().includes('whatsapp');
      const isP = h.status === 'Promise to Pay';
      if (isV) doerMap[d].totalVisits++;
      if (h.date === iso(today)) {
        if (isV) doerMap[d].todayVisits++;
        if (isC) doerMap[d].todayCalls++;
        if (isW) doerMap[d].todayWa++;
        if (isP) doerMap[d].todayPtp++;
      }
    });
  });

  const rows = Object.keys(doerMap).map(d => ({
    doer: d,
    markas: doerMap[d].markas,
    todayVisits: doerMap[d].todayVisits,
    todayCalls: doerMap[d].todayCalls,
    todayWa: doerMap[d].todayWa,
    todayPtp: doerMap[d].todayPtp,
    totalVisits: doerMap[d].totalVisits,
    totalActions: doerMap[d].totalActions
  }));

  const table = `<table><tr><th>Doer / Sales Person</th><th>Assigned Markas</th><th>Today Visits</th><th>Today Calls</th><th>Today WhatsApp</th><th>Today PTPs</th><th>Total Visits Logged</th><th>Total Actions Logged</th></tr>${rows.map(r => `<tr><td>${escapeHtml(r.doer)}</td><td>${r.markas}</td><td>${r.todayVisits}</td><td>${r.todayCalls}</td><td>${r.todayWa}</td><td>${r.todayPtp}</td><td>${r.totalVisits}</td><td>${r.totalActions}</td></tr>`).join('')}</table>`;
  const blob = new Blob(['\ufeff' + table], { type: 'application/vnd.ms-excel' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `collectiq-daily-activity-summary-${iso(today)}.xls`;
  a.click();
  URL.revokeObjectURL(a.href);
}
window.exportDailySummaryExcel = exportDailySummaryExcel;

function exportHelpTicketsExcel() {
  const isUserRole = currentUser && currentUser.role === 'user';
  let list = (helpTickets || []).slice();
  if (isUserRole) {
    const uName = (currentUser.followperName || '').toLowerCase().trim();
    list = list.filter(t => 
      (t.requestedBy || '').toLowerCase().trim() === uName || 
      (t.assignedHelper || '').toLowerCase().trim() === uName ||
      (t.resolvedBy || '').toLowerCase().trim() === uName ||
      markas.some(m => m.id === t.markaId && (ownerOf(m) || '').toLowerCase().trim() === uName)
    );
  }

  const rows = list.map(t => ({
    date: t.date || '—',
    marka: ticketPartyLabel(t, 'General'),
    priority: t.priority || 'Normal',
    subject: t.subject || '',
    remark: t.remark || '',
    requestedBy: t.requestedBy || '',
    assignedHelper: t.assignedHelper || '',
    status: t.status || 'Open',
    nextDate: t.nextDate || '—',
    resolutionType: t.resolutionType || '',
    resolutionNote: t.resolutionNote || '',
    resolvedBy: t.resolvedBy || '',
    resolvedAt: t.resolvedAt ? t.resolvedAt.slice(0, 10) : ''
  }));

  const table = `<table><tr><th>Date</th><th>Marka / Party</th><th>Priority</th><th>Subject</th><th>Remark / Details</th><th>Requested By</th><th>Assigned Helper</th><th>Status</th><th>Next Follow-up Date</th><th>Resolution Action Taken</th><th>Resolution Note</th><th>Resolved By</th><th>Resolved Date</th></tr>${rows.map(r => `<tr><td>${r.date}</td><td>${escapeHtml(r.marka)}</td><td>${escapeHtml(r.priority)}</td><td>${escapeHtml(r.subject)}</td><td>${escapeHtml(r.remark)}</td><td>${escapeHtml(r.requestedBy)}</td><td>${escapeHtml(r.assignedHelper)}</td><td>${escapeHtml(r.status)}</td><td>${r.nextDate}</td><td>${escapeHtml(r.resolutionType)}</td><td>${escapeHtml(r.resolutionNote)}</td><td>${escapeHtml(r.resolvedBy)}</td><td>${r.resolvedAt}</td></tr>`).join('')}</table>`;
  const blob = new Blob(['\ufeff' + table], { type: 'application/vnd.ms-excel' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `collectiq-help-tickets-report-${iso(today)}.xls`;
  a.click();
  URL.revokeObjectURL(a.href);
}
window.exportHelpTicketsExcel = exportHelpTicketsExcel;

function exportEscalationsExcel() {
  const isUserRole = currentUser && currentUser.role === 'user';
  let list = [];
  markas.forEach(m => {
    (m.escalations || []).forEach(e => {
      list.push({
        date: e.date,
        marka: partyLabel(m),
        master: m.master,
        type: e.type,
        ref: e.claimNumber || e.waComplaintNo || '—',
        followper: e.followper || ownerOf(m),
        escalatedTo: e.escalatedTo || '—',
        status: e.status || 'Open',
        settledAmount: e.settledAmount || 0,
        coverAmount: e.coverAmount || 0,
        resolutionNote: e.resolutionNote || e.remark || '',
        resolvedBy: e.resolvedBy || '—',
        resolvedDate: e.resolvedDate || '—'
      });
    });
  });

  if (isUserRole) {
    const uName = (currentUser.followperName || '').toLowerCase().trim();
    list = list.filter(e => 
      (e.followper || '').toLowerCase().trim() === uName ||
      (e.escalatedTo || '').toLowerCase().trim() === uName ||
      (e.resolvedBy || '').toLowerCase().trim() === uName
    );
  }

  const table = `<table><tr><th>Date</th><th>Marka / Party</th><th>Master</th><th>Type</th><th>Claim / Complaint Ref</th><th>Created By</th><th>Escalated To</th><th>Status</th><th>Settled Amount (INR)</th><th>Cover Amount (INR)</th><th>Resolution Note</th><th>Resolved By</th><th>Resolved Date</th></tr>${list.map(r => `<tr><td>${r.date}</td><td>${escapeHtml(r.marka)}</td><td>${escapeHtml(r.master)}</td><td>${escapeHtml(r.type)}</td><td>${escapeHtml(r.ref)}</td><td>${escapeHtml(r.followper)}</td><td>${escapeHtml(r.escalatedTo)}</td><td>${escapeHtml(r.status)}</td><td>${r.settledAmount}</td><td>${r.coverAmount}</td><td>${escapeHtml(r.resolutionNote)}</td><td>${escapeHtml(r.resolvedBy)}</td><td>${r.resolvedDate}</td></tr>`).join('')}</table>`;
  const blob = new Blob(['\ufeff' + table], { type: 'application/vnd.ms-excel' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `collectiq-crm-escalations-report-${iso(today)}.xls`;
  a.click();
  URL.revokeObjectURL(a.href);
}
window.exportEscalationsExcel = exportEscalationsExcel;

function exportFmsExcel() {
  const activeList = filtered(activeMarkas());
  const rows = [];
  activeList.forEach(m => {
    const tasks = getFmsTasks(m);
    tasks.forEach(t => {
      rows.push({
        marka: partyLabel(m),
        master: m.master,
        dueDate: oldestDueDate(m),
        outstanding: totalOutstanding(m),
        taskCode: t.code,
        taskName: t.name,
        role: t.role,
        responsible: t.responsible || ownerOf(m),
        plannedDate: t.plannedDate,
        actualDate: t.actualDate || '—',
        delayDays: t.delayDays || 0,
        score: t.score || 0,
        status: t.status,
        completedBy: t.completedBy || '—',
        remark: t.remark || ''
      });
    });
  });

  const table = `<table><tr><th>Marka</th><th>Master</th><th>Due Date (Policy)</th><th>Outstanding (INR)</th><th>Task Code</th><th>Task Milestone</th><th>Responsible Role</th><th>Responsible Person</th><th>Planned Date</th><th>Actual Date</th><th>Delay Days</th><th>Score</th><th>Status</th><th>Completed By</th><th>Remarks</th></tr>${rows.map(r => `<tr><td>${escapeHtml(r.marka)}</td><td>${escapeHtml(r.master)}</td><td>${r.dueDate}</td><td>${r.outstanding}</td><td>${r.taskCode}</td><td>${escapeHtml(r.taskName)}</td><td>${escapeHtml(r.role)}</td><td>${escapeHtml(r.responsible)}</td><td>${r.plannedDate}</td><td>${r.actualDate}</td><td>${r.delayDays}</td><td>${r.score}</td><td>${escapeHtml(r.status)}</td><td>${escapeHtml(r.completedBy)}</td><td>${escapeHtml(r.remark)}</td></tr>`).join('')}</table>`;
  const blob = new Blob(['\ufeff' + table], { type: 'application/vnd.ms-excel' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `collectiq-fms-milestones-report-${iso(today)}.xls`;
  a.click();
  URL.revokeObjectURL(a.href);
}
window.exportFmsExcel = exportFmsExcel;

function exportDoerAnalysisExcel() {
  const list = filtered();
  const ownerStats = {};
  
  list.forEach(m => {
    const owner = ownerOf(m);
    if (!ownerStats[owner]) {
      ownerStats[owner] = {
        actions: 0, calls: 0, visits: 0, wa: 0, ptp: 0, ptpAmount: 0,
        collected: 0, overdue: 0, balance: 0, markaCount: 0,
        fmsOnTime: 0, fmsDelayed: 0, fmsOverdue: 0, helpResolved: 0,
        helpFollowups: 0, crmResolved: 0, totalPoints: 0
      };
    }
    ownerStats[owner].balance += totalOutstanding(m);
    ownerStats[owner].markaCount++;
    if (m.nextDate && days(m.nextDate) > 0) ownerStats[owner].overdue++;

    const fmsTasks = getFmsTasks(m);
    fmsTasks.forEach(t => {
      if (t.isDone) {
        if (t.score === 1.0) ownerStats[owner].fmsOnTime++;
        else ownerStats[owner].fmsDelayed++;
      } else {
        if (t.status === 'Overdue') ownerStats[owner].fmsOverdue++;
      }
    });

    (m.history || []).forEach(h => {
      if (h.type === 'followup') {
        ownerStats[owner].actions++;
        const isV = h.mode && (h.mode.toLowerCase().includes('person') || h.mode.toLowerCase().includes('visit'));
        const isC = h.mode && h.mode.toLowerCase().includes('phone');
        const isW = h.mode && h.mode.toLowerCase().includes('whatsapp');
        if (isV) ownerStats[owner].visits++;
        else if (isW) ownerStats[owner].wa++;
        else ownerStats[owner].calls++;

        if (h.status === 'Promise to Pay') {
          ownerStats[owner].ptp++;
          ownerStats[owner].ptpAmount += (h.expected || 0);
        }
      } else if (h.type === 'payment') {
        ownerStats[owner].collected += (h.amount || 0);
      }
    });
  });

  allFollowpers().filter(x => x !== 'Unassigned').forEach(d => {
    if (!ownerStats[d]) {
      ownerStats[d] = {
        actions: 0, calls: 0, visits: 0, wa: 0, ptp: 0, ptpAmount: 0,
        collected: 0, overdue: 0, balance: 0, markaCount: 0,
        fmsOnTime: 0, fmsDelayed: 0, fmsOverdue: 0, helpResolved: 0,
        helpFollowups: 0, crmResolved: 0, totalPoints: 0
      };
    }
  });

  (helpTickets || []).forEach(t => {
    const isDone = (t.status || '').toLowerCase() === 'resolved';
    const doer = t.resolvedBy || t.assignedHelper;
    if (doer && ownerStats[doer]) {
      if (isDone) ownerStats[doer].helpResolved++;
    }
    (t.history || []).forEach(h => {
      if (h.followper && ownerStats[h.followper] && (h.actionType === 'Interim Follow-up' || (h.actionType && h.actionType.includes('Follow-up')) || h.status === 'In Progress')) {
        ownerStats[h.followper].helpFollowups++;
      }
    });
  });

  markas.forEach(m => {
    (m.escalations || []).forEach(e => {
      const isDone = (e.status || '').toLowerCase() === 'resolved';
      const doer = e.resolvedBy || e.escalatedTo || e.followper;
      if (isDone && doer && ownerStats[doer]) {
        ownerStats[doer].crmResolved++;
      }
    });
  });

  const rows = Object.keys(ownerStats).map(k => {
    const s = ownerStats[k];
    const doneTasks = s.fmsOnTime + s.fmsDelayed;
    const taskAdherence = doneTasks > 0 ? Math.round(((s.fmsOnTime * 1.0 + s.fmsDelayed * 0.5) / doneTasks) * 100) : 100;
    const overallScore = Math.round(
      (s.calls * 5) + (s.visits * 15) + (s.wa * 5) + (s.ptp * 10) +
      (s.fmsOnTime * 20) + (s.fmsDelayed * 10) + (s.helpResolved * 15) +
      (s.helpFollowups * 5) + (s.crmResolved * 15) + Math.round(s.collected / 10000) - (s.overdue * 5)
    );
    const tier = overallScore >= 100 ? 'Top Performer' : overallScore >= 50 ? 'High Achiever' : overallScore >= 0 ? 'Active' : 'Needs Focus';

    return {
      name: k,
      markas: s.markaCount,
      balance: s.balance,
      calls: s.calls,
      visits: s.visits,
      wa: s.wa,
      ptp: s.ptp,
      ptpAmount: s.ptpAmount,
      fmsOnTime: s.fmsOnTime,
      fmsDelayed: s.fmsDelayed,
      taskAdherence: taskAdherence,
      helpResolved: s.helpResolved,
      helpFollowups: s.helpFollowups,
      crmResolved: s.crmResolved,
      collected: s.collected,
      overdue: s.overdue,
      overallScore: overallScore,
      tier: tier
    };
  }).sort((a, b) => b.overallScore - a.overallScore);

  const table = `<table><tr><th>Rank</th><th>Doer / Sales Person</th><th>Markas Count</th><th>Portfolio Balance (INR)</th><th>Calls</th><th>Field Visits</th><th>WhatsApp</th><th>PTP Count</th><th>PTP Amount (INR)</th><th>FMS On-time</th><th>FMS Delayed</th><th>Task Adherence %</th><th>Help Resolved (+15)</th><th>Help Re-plans (+5)</th><th>CRM Resolved (+15)</th><th>Collected Amount (INR)</th><th>Overdue Markas</th><th>Overall Total Score</th><th>Performance Tier</th></tr>${rows.map((r, i) => `<tr><td>#${i + 1}</td><td>${escapeHtml(r.name)}</td><td>${r.markas}</td><td>${r.balance}</td><td>${r.calls}</td><td>${r.visits}</td><td>${r.wa}</td><td>${r.ptp}</td><td>${r.ptpAmount}</td><td>${r.fmsOnTime}</td><td>${r.fmsDelayed}</td><td>${r.taskAdherence}%</td><td>${r.helpResolved}</td><td>${r.helpFollowups}</td><td>${r.crmResolved}</td><td>${r.collected}</td><td>${r.overdue}</td><td>${r.overallScore}</td><td>${escapeHtml(r.tier)}</td></tr>`).join('')}</table>`;
  const blob = new Blob(['\ufeff' + table], { type: 'application/vnd.ms-excel' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `collectiq-doer-scorecard-leaderboard-${iso(today)}.xls`;
  a.click();
  URL.revokeObjectURL(a.href);
}
window.exportDoerAnalysisExcel = exportDoerAnalysisExcel;

function exportMarkasExcel() {
  const list = filtered(activeMarkas());
  const rows = list.map(m => ({
    marka: partyLabel(m),
    master: m.master,
    masterFollowper: getMasterFollowper(m.master),
    owner: ownerOf(m),
    crr: crrOf(m),
    dueDate: oldestDueDate(m),
    alreadyDue: alreadyDueAmount(m),
    balance: totalOutstanding(m),
    activeBills: activeBills(m).length,
    totalBills: m.bills.length,
    lastDate: m.lastDate || '—',
    nextDate: m.nextDate || '—',
    lastStatus: m.lastStatus || '—'
  }));

  const table = `<table><tr><th>Marka</th><th>Master</th><th>Master Followper</th><th>Assigned Followper (Junior)</th><th>Senior CRR Person</th><th>Due Date (Policy)</th><th>Already Due Amount (INR)</th><th>Total Outstanding (INR)</th><th>Active Bills</th><th>Total Bills</th><th>Last Follow-up</th><th>Next Follow-up</th><th>Last Status</th></tr>${rows.map(r => `<tr><td>${escapeHtml(r.marka)}</td><td>${escapeHtml(r.master)}</td><td>${escapeHtml(r.masterFollowper)}</td><td>${escapeHtml(r.owner)}</td><td>${escapeHtml(r.crr)}</td><td>${r.dueDate}</td><td>${r.alreadyDue}</td><td>${r.balance}</td><td>${r.activeBills}</td><td>${r.totalBills}</td><td>${r.lastDate}</td><td>${r.nextDate}</td><td>${escapeHtml(r.lastStatus)}</td></tr>`).join('')}</table>`;
  const blob = new Blob(['\ufeff' + table], { type: 'application/vnd.ms-excel' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `collectiq-marka-assignment-report-${iso(today)}.xls`;
  a.click();
  URL.revokeObjectURL(a.href);
}
window.exportMarkasExcel = exportMarkasExcel;

function exportMastersExcel() {
  const masterStats = {};
  activeMarkas().forEach(m => {
    if (!masterStats[m.master]) masterStats[m.master] = { count: 0, balance: 0, alreadyDue: 0 };
    masterStats[m.master].count++;
    masterStats[m.master].balance += totalOutstanding(m);
    masterStats[m.master].alreadyDue += alreadyDueAmount(m);
  });

  const rows = Object.keys(masterStats).map(m => ({
    master: m,
    followper: getMasterFollowper(m),
    crr: getMasterCrr(m),
    count: masterStats[m].count,
    alreadyDue: masterStats[m].alreadyDue,
    balance: masterStats[m].balance
  })).sort((a, b) => b.balance - a.balance);

  const table = `<table><tr><th>Master Name</th><th>Default Followper (Junior)</th><th>Senior CRR Person</th><th>Active Markas</th><th>Already Due Amount (INR)</th><th>Total Outstanding (INR)</th></tr>${rows.map(r => `<tr><td>${escapeHtml(r.master)}</td><td>${escapeHtml(r.followper)}</td><td>${escapeHtml(r.crr)}</td><td>${r.count}</td><td>${r.alreadyDue}</td><td>${r.balance}</td></tr>`).join('')}</table>`;
  const blob = new Blob(['\ufeff' + table], { type: 'application/vnd.ms-excel' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `collectiq-master-accountability-report-${iso(today)}.xls`;
  a.click();
  URL.revokeObjectURL(a.href);
}
window.exportMastersExcel = exportMastersExcel;

// ==========================================
// USER ACCOUNTS & CREDENTIALS MANAGEMENT
// ==========================================
const SVG_EYE = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;
const SVG_EYE_OFF = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>`;

function usersView() {
  const container = document.getElementById('userManagement') || document.getElementById('users');
  if (!container) return;

  const tbody = document.getElementById('usersTableBody');
  if (tbody) {
    const me = currentUser ? currentUser.email.toLowerCase() : '';
    tbody.innerHTML = (users || []).map(u => {
      const roleBadge = u.role === 'admin' ?
        '<span class="status overdue" style="font-weight:800; padding:2px 8px;">ADMIN</span>' :
        (u.role === 'superuser' || u.role === 'super doer') ?
        '<span class="status closed" style="background:#fef3c7; color:#92400e; font-weight:800; border:1px solid #fde68a; padding:2px 8px;">SUPER DOER</span>' :
        `<span class="status active" style="font-weight:700; padding:2px 8px;">${escapeHtml((u.role || 'user') === 'user' ? 'DOER' : String(u.role).toUpperCase())}</span>`;
      const login = u.hasLogin
        ? '<span class="status active" style="padding:2px 8px;">✓ Has login</span>'
        : '<span class="status overdue" style="padding:2px 8px;">No login yet</span>';
      const isMe = u.email.toLowerCase() === me;
      return `
        <tr>
          <td><b>${escapeHtml(u.email)}</b></td>
          <td>${login}</td>
          <td>${roleBadge}</td>
          <td><b style="color:#087454;">${escapeHtml(u.followperName || '—')}</b></td>
          <td>
            <button type="button" data-email="${escapeHtml(u.email)}" onclick="openEditUser(this.dataset.email)" class="row-action" style="background:#087454;color:#fff;border:none;padding:4px 8px;border-radius:4px;cursor:pointer;margin-right:4px;">Edit Access</button>
            ${u.hasLogin ? `<button type="button" data-email="${escapeHtml(u.email)}" onclick="openChangePassword(this.dataset.email)" class="row-action" style="padding:4px 8px;border-radius:4px;cursor:pointer;margin-right:4px;">${isMe ? 'Change Password' : 'Reset Password'}</button>` : ''}
            ${isMe
              ? '<span style="color:#75847e; font-size:11px;">You</span>'
              : `<button type="button" data-email="${escapeHtml(u.email)}" onclick="deleteUser(this.dataset.email)" class="row-action" style="background:#d85a54;color:#fff;border:none;padding:4px 8px;border-radius:4px;cursor:pointer;">Remove</button>`}
          </td>
        </tr>
      `;
    }).join('');
  }

  const missing = (users || []).filter(u => u.active !== false && !u.hasLogin).length;
  const bulk = document.getElementById('usersBulkBar');
  if (bulk) {
    bulk.innerHTML = missing
      ? `<button type="button" class="btn primary" onclick="createMissingLogins()">Create logins for ${missing} staff without one</button>`
      : '';
  }

  const newPw = document.getElementById('newUserPassword');
  if (newPw && !newPw.value) newPw.value = CollectIQAuth.generatePassword();

  const dList = document.getElementById('doersDatalist');
  if (dList) {
    dList.innerHTML = allFollowpers().filter(f => f !== 'Unassigned').map(d => `<option value="${escapeHtml(d)}">`).join('');
  }
}

function togglePasswordVisibility(inputId, btnEl) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const isPass = input.type === 'password';
  input.type = isPass ? 'text' : 'password';
  if (btnEl) {
    btnEl.innerHTML = isPass ? SVG_EYE_OFF : SVG_EYE;
    btnEl.style.color = isPass ? '#087454' : '#64748b';
    btnEl.title = isPass ? 'Hide Password' : 'Show Password';
  }
}
window.togglePasswordVisibility = togglePasswordVisibility;

// Logins are managed in Supabase (only an admin can), so these screens need
// the live database.
function staffAdminReady() {
  if (!isAdminUser()) { toast('❌ Only an admin can manage logins.', 6000); return false; }
  if (!useSupabase() || !signedIn) { toast('❌ The live database is not connected.', 6000); return false; }
  return true;
}

function fullStaffEmail(v) {
  const e = String(v || '').trim().toLowerCase();
  return !e ? '' : e.includes('@') ? e : e.replace(/\s+/g, '.') + CollectIQAuth.DEFAULT_DOMAIN;
}

function openEditUser(email) {
  const user = (users || []).find(u => u.email.toLowerCase() === String(email).toLowerCase());
  if (!user) return toast('User not found.');

  document.getElementById('editUserOriginalEmail').value = user.email;
  document.getElementById('editUserEmail').value = user.email;
  document.getElementById('editUserRole').value = user.role || 'user';
  document.getElementById('editUserFollowper').value = user.followperName === 'all' ? '' : (user.followperName || '');

  onEditUserRoleChange();
  openModal('editUserModal');
}
window.openEditUser = openEditUser;

function onEditUserRoleChange() {
  const role = document.getElementById('editUserRole').value;
  const container = document.getElementById('editUserFollowperContainer');
  if (container) {
    container.style.display = (role === 'admin') ? 'none' : 'block';
  }
}
window.onEditUserRoleChange = onEditUserRoleChange;

async function handleSaveEditUser(e) {
  if (e && typeof e.preventDefault === 'function') e.preventDefault();
  if (!staffAdminReady()) return;
  const email = document.getElementById('editUserOriginalEmail').value.trim().toLowerCase();
  const role = document.getElementById('editUserRole').value;
  const fName = document.getElementById('editUserFollowper') ? document.getElementById('editUserFollowper').value.trim() : '';
  const user = (users || []).find(u => u.email.toLowerCase() === email);
  if (!user) return toast('User not found.');
  const followperName = role === 'admin' ? 'all' : (fName || email.split('@')[0]);

  try {
    await getStaffAuth().saveStaff({ email, role, followperName, active: user.active !== false });
  } catch (err) {
    return toast(`❌ Not saved: ${err.message}`, 8000);
  }
  if (currentUser && currentUser.email.toLowerCase() === email) {
    currentUser.role = role;
    currentUser.followperName = followperName;
    localSet('collectiq_current_user', JSON.stringify(currentUser));
    checkAuth();
  }
  closeModal('editUserModal');
  await loadStaffList();
  renderAll();
  toast(`✓ Access for ${email} saved.`);
}
window.handleSaveEditUser = handleSaveEditUser;

function openChangePassword(targetEmail) {
  const emailToChange = targetEmail || (currentUser ? currentUser.email : '');
  if (!emailToChange) return toast('Please log in first.');

  const isSelf = currentUser && currentUser.email.toLowerCase() === emailToChange.toLowerCase();
  const isAdminReset = isAdminUser() && !isSelf;
  if (!isSelf && !isAdminReset) return toast('❌ Only an admin can reset another person\'s password.');

  document.getElementById('changePasswordTargetEmail').value = emailToChange;
  document.getElementById('changePasswordIsAdminReset').value = isAdminReset ? 'true' : 'false';

  const titleEl = document.getElementById('changePasswordModalTitle');
  if (titleEl) titleEl.textContent = isAdminReset ? 'Reset User Password' : 'Change Your Password';

  const labelEl = document.getElementById('changePasswordUserLabel');
  if (labelEl) labelEl.textContent = `Account: ${emailToChange} (${isAdminReset ? 'Admin Reset' : 'Self Update'})`;

  const currGroup = document.getElementById('currentPasswordGroup');
  if (currGroup) currGroup.style.display = isAdminReset ? 'none' : 'block';

  const currInput = document.getElementById('currentPasswordInput');
  if (currInput) {
    currInput.value = '';
    currInput.type = 'password';
    currInput.required = !isAdminReset;
  }

  const newInput = document.getElementById('newPasswordInput');
  if (newInput) {
    newInput.value = isAdminReset ? CollectIQAuth.generatePassword() : '';
    newInput.type = isAdminReset ? 'text' : 'password';
  }

  const confirmInput = document.getElementById('confirmNewPasswordInput');
  if (confirmInput) {
    confirmInput.value = isAdminReset ? newInput.value : '';
    confirmInput.type = isAdminReset ? 'text' : 'password';
  }

  document.querySelectorAll('#changePasswordModal .pwd-toggle-btn').forEach(btn => {
    btn.innerHTML = SVG_EYE;
    btn.style.color = '#71807b';
  });

  openModal('changePasswordModal');
}
window.openChangePassword = openChangePassword;

async function handleChangePasswordSubmit(e) {
  e.preventDefault();
  const targetEmail = document.getElementById('changePasswordTargetEmail').value.trim();
  const isAdminReset = document.getElementById('changePasswordIsAdminReset').value === 'true';
  const currentPassword = document.getElementById('currentPasswordInput') ? document.getElementById('currentPasswordInput').value : '';
  const newPassword = document.getElementById('newPasswordInput').value.trim();
  const confirmNewPassword = document.getElementById('confirmNewPasswordInput').value.trim();

  if (!newPassword) return toast('Please enter a new password.');
  if (newPassword.length < 8) return toast('The password must be at least 8 characters.');
  if (newPassword !== confirmNewPassword) return toast('New password and confirmation do not match.');
  if (!useSupabase() || !signedIn) return toast('❌ The live database is not connected.', 6000);

  try {
    if (isAdminReset) {
      if (!staffAdminReady()) return;
      await getStaffAuth().setPassword(targetEmail, newPassword);
    } else {
      await getStaffAuth().changeOwnPassword(currentPassword, newPassword);
    }
  } catch (err) {
    return toast(`❌ ${err.message}`, 8000);
  }

  closeModal('changePasswordModal');
  toast(isAdminReset ? `✓ New password set for ${targetEmail}. Give it to them in person or on the phone.` : '✓ Your password is changed.', 8000);
}
window.handleChangePasswordSubmit = handleChangePasswordSubmit;

function onUserRoleChange() {
  const role = document.getElementById('newUserRole').value;
  const container = document.getElementById('newUserFollowperContainer');
  if (container) {
    container.style.display = (role === 'admin') ? 'none' : 'block';
  }
}
window.onUserRoleChange = onUserRoleChange;

async function handleCreateUser(e) {
  if (e && typeof e.preventDefault === 'function') e.preventDefault();
  if (!staffAdminReady()) return;
  const email = fullStaffEmail(document.getElementById('newUserEmail').value);
  const password = document.getElementById('newUserPassword') ? document.getElementById('newUserPassword').value.trim() : '';
  const role = document.getElementById('newUserRole').value;
  const fName = document.getElementById('newUserFollowper') ? document.getElementById('newUserFollowper').value.trim() : '';

  if (!email) return toast('Email address or username is required.');
  if (password.length < 8) return toast('The password must be at least 8 characters.');
  const followperName = role === 'admin' ? 'all' : (fName || email.split('@')[0]);

  try {
    await getStaffAuth().createLogin({ email, role, followperName }, password);
  } catch (err) {
    return toast(`❌ Login not created: ${err.message}`, 8000);
  }

  document.getElementById('newUserEmail').value = '';
  if (document.getElementById('newUserPassword')) document.getElementById('newUserPassword').value = '';
  if (document.getElementById('newUserFollowper')) document.getElementById('newUserFollowper').value = '';
  await loadStaffList();
  renderAll();
  showNewLogins([{ email, followperName, password }]);
}
window.handleCreateUser = handleCreateUser;

async function deleteUser(email) {
  if (!staffAdminReady()) return;
  if (currentUser && currentUser.email.toLowerCase() === String(email).toLowerCase()) return toast('You cannot remove your own login.');
  if (!confirm(`Remove ${email}?\n\nTheir login stops working at once. Their parties, follow-ups and payments stay as they are.`)) return;
  try {
    await getStaffAuth().removeLogin(email);
  } catch (err) {
    return toast(`❌ Not removed: ${err.message}`, 8000);
  }
  await loadStaffList();
  renderAll();
  toast(`✓ ${email} removed.`);
}
window.deleteUser = deleteUser;

// For the move to the new logins: one login with its own password for each
// person on the staff list who has none yet. The passwords are shown once.
async function createMissingLogins() {
  if (!staffAdminReady()) return;
  const todo = (users || []).filter(u => u.active !== false && !u.hasLogin);
  if (!todo.length) return toast('Everyone on the staff list already has a login.');
  if (!confirm(`Create logins for ${todo.length} people?\n\nEach gets a new password, shown once on the next screen. Download it and give each person their own password.`)) return;
  const made = [];
  const failed = [];
  for (const u of todo) {
    const password = CollectIQAuth.generatePassword();
    try {
      await getStaffAuth().createLogin(u, password);
      made.push({ email: u.email, followperName: u.followperName, password });
    } catch (err) {
      failed.push(`${u.email}: ${err.message}`);
    }
  }
  await loadStaffList();
  renderAll();
  if (made.length) showNewLogins(made);
  if (failed.length) toast(`⚠ ${failed.length} not created:\n${failed.join('\n')}`, 15000);
}
window.createMissingLogins = createMissingLogins;

const CHANGE_LOG_KINDS = {
  collectiq_markas: 'Party', collectiq_payments: 'Payment', collectiq_help_tickets: 'Help ticket',
  collectiq_config: 'Settings', collectiq_receipts: 'Receipt photo', collectiq: 'Old main record', cq_staff: 'Staff / login'
};

// One line saying what a change did: the fields changed, the follow-up lines
// and bills added or removed, or the amount of a payment added or deleted.
function changeLogSummary(row) {
  const c = row.changes || {};
  if (row.op === 'insert' || row.op === 'delete') {
    const d = c.created || c.deleted || {};
    const verb = row.op === 'insert' ? 'Added' : 'Deleted';
    return d.amount != null ? `${verb}: ${money(+d.amount || 0)} ${d.date ? 'dated ' + fmt(d.date) : ''}` : verb;
  }
  return Object.keys(c).map(k => {
    const v = c[k] || {};
    if (Array.isArray(v.added) || Array.isArray(v.removed)) {
      const a = (v.added || []).length;
      const r = (v.removed || []).length;
      return `${k}: ${a ? '+' + a : ''}${a && r ? ' / ' : ''}${r ? '−' + r : ''}`;
    }
    const show = x => (x === null || x === undefined || x === '' ? '—' : typeof x === 'object' ? '…' : String(x).slice(0, 40));
    return `${k}: ${show(v.old)} → ${show(v.new)}`;
  }).join('; ');
}

function openChangeLog() {
  if (!staffAdminReady()) return;
  openModal('changeLogModal');
  loadChangeLog();
}
window.openChangeLog = openChangeLog;

async function loadChangeLog() {
  const body = document.getElementById('changeLogBody');
  if (!body) return;
  body.innerHTML = '<tr><td colspan="5">Loading…</td></tr>';
  const term = (document.getElementById('changeLogSearch').value || '').trim().replace(/[%,()]/g, ' ');
  let q = getSupabaseClient().from('cq_audit').select('*').order('at', { ascending: false }).limit(200);
  if (term) q = q.or(`label.ilike.%${term}%,actor_email.ilike.%${term}%,doc_id.ilike.%${term}%`);
  const { data, error } = await q;
  if (error) {
    body.innerHTML = `<tr><td colspan="5">❌ ${escapeHtml(error.message)}</td></tr>`;
    return;
  }
  body.innerHTML = (data || []).length ? data.map(r => `
    <tr>
      <td style="white-space:nowrap;">${escapeHtml(new Date(r.at).toLocaleString('en-IN'))}</td>
      <td>${escapeHtml(r.actor_email || 'System')}</td>
      <td>${escapeHtml(CHANGE_LOG_KINDS[r.collection] || r.collection)} · ${escapeHtml(r.op)}</td>
      <td>${escapeHtml(r.label || r.doc_id)}</td>
      <td><small>${escapeHtml(changeLogSummary(r))}</small></td>
    </tr>`).join('') : '<tr><td colspan="5">No changes found.</td></tr>';
}
window.loadChangeLog = loadChangeLog;

let newLoginsShown = [];
function showNewLogins(list) {
  newLoginsShown = list;
  const body = document.getElementById('newLoginsBody');
  if (body) {
    body.innerHTML = list.map(l => `<tr><td>${escapeHtml(l.followperName || '')}</td><td><b>${escapeHtml(l.email)}</b></td><td><code>${escapeHtml(l.password)}</code></td></tr>`).join('');
  }
  openModal('newLoginsModal');
}

function downloadNewLogins() {
  if (!newLoginsShown.length) return;
  if (typeof XLSX === 'undefined') { withXlsx(() => downloadNewLogins()); return; }
  const ws = XLSX.utils.aoa_to_sheet([['Name', 'Login (email)', 'Password'], ...newLoginsShown.map(l => [l.followperName || '', l.email, l.password])]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Logins');
  XLSX.writeFile(wb, `collectiq-new-logins-${iso(today)}.xlsx`);
}
window.downloadNewLogins = downloadNewLogins;

// ==========================================
// NAVIGATION & INIT
// ==========================================
let currentActiveView = 'dashboard';
window.currentActiveView = currentActiveView;

function switchView(id) {
  currentActiveView = id;
  window.currentActiveView = id;
  if ((id === 'users' || id === 'markas' || id === 'import') && currentUser && currentUser.role === 'user') {
    toast('Access restricted to Admin users.');
    id = 'dashboard';
  }
  document.querySelectorAll('.view').forEach(x => x.classList.remove('active'));
  document.querySelectorAll('.nav').forEach(x => {
    if (x.dataset.view === id) x.classList.add('active');
    else x.classList.remove('active');
  });
  document.querySelectorAll('.b-nav').forEach(x => {
    if (x.dataset.view === id) x.classList.add('active');
    else x.classList.remove('active');
  });
  const targetId = (id === 'users') ? 'userManagement' : id;
  const viewEl = document.getElementById(targetId) || document.getElementById(id);
  if (viewEl) viewEl.classList.add('active');
  
  if (id === 'visits') visitsView();
  else if (id === 'helpTickets') helpTicketsView();
  else if (id === 'crmEscalations') crmEscalationsView();
  else if (id === 'fms') fmsView();
  else if (id === 'schedule') schedule();
  else if (id === 'dashboard') dashboard();
  else if (id === 'gplock') locks();
  else if (id === 'casePpl') casePplView();
  else if (id === 'analysis') analysis();
  else if (id === 'import') erpCheckView();
  else if (id === 'markas') markaView();
  else if (id === 'users' || id === 'userManagement') usersView();
  else if (id === 'aiAssistant' && typeof aiAssistantView === 'function') aiAssistantView();
  else if (id === 'partyHealth' && typeof partyHealthView === 'function') partyHealthView();

  const titles = {
    dashboard: 'Collection command center',
    schedule: 'Scheduled follow-ups',
    fms: 'Flow Management System (FMS) Pre-planned Tasks',
    visits: 'Field Visits, Daily Logs & Party Matrix',
    helpTickets: 'Internal Team Assistance (Help Tickets)',
    crmEscalations: 'Customer Claims & CRM Escalations',
    partyHealth: 'Party current status & health report',
    gplock: 'GP lock control',
    casePpl: 'Case / PPL parties (follow-ups stopped)',
    analysis: 'Analysis & reports',
    markas: 'Marka & Followper assignment',
    import: 'Outstanding report sync',
    users: 'Doer & Access Control Management',
    aiAssistant: 'CollectIQ AI Assistant'
  };
  // Phones show a short title that fits the app bar.
  const shortTitles = {
    dashboard: 'Command center',
    schedule: 'Follow-ups',
    fms: 'FMS tasks',
    visits: 'Field visits',
    helpTickets: 'Help tickets',
    crmEscalations: 'CRM escalations',
    partyHealth: 'Party status',
    gplock: 'GP lock',
    casePpl: 'Case / PPL',
    analysis: 'Reports',
    markas: 'Marka assignment',
    import: 'Outstanding sync',
    users: 'Users & access',
    aiAssistant: 'AI assistant'
  };
  const phone = window.matchMedia && window.matchMedia('(max-width: 768px)').matches;
  const titleEl = document.getElementById('pageTitle');
  if (titleEl) titleEl.textContent = (phone && shortTitles[id]) || titles[id] || 'CollectIQ';
}
window.switchView = switchView;

function toggleMobileFab() {
  const menu = document.getElementById('mobileFabMenu');
  const btn = document.getElementById('mobileFabBtn');
  const icon = document.getElementById('fabIcon');
  if (!menu || !btn) return;
  const isOpen = menu.classList.contains('open');
  if (isOpen) {
    menu.classList.remove('open');
    btn.classList.remove('open');
    if (icon) icon.textContent = '+';
  } else {
    menu.classList.add('open');
    btn.classList.add('open');
    if (icon) icon.textContent = '×';
  }
}
window.toggleMobileFab = toggleMobileFab;

function closeMobileFab() {
  const menu = document.getElementById('mobileFabMenu');
  const btn = document.getElementById('mobileFabBtn');
  const icon = document.getElementById('fabIcon');
  if (menu) menu.classList.remove('open');
  if (btn) btn.classList.remove('open');
  if (icon) icon.textContent = '+';
}
window.closeMobileFab = closeMobileFab;

// Changes from other devices arrive one by one (a bulk upload sends hundreds).
// Redrawing the screen for each froze phones, so they are gathered: at most one
// redraw every LIVE_RENDER_GAP ms, and none while the app is in the background
// (it is redrawn once when it comes back).
const LIVE_RENDER_GAP = 700;
let liveRenderTimer = null;
let lastLiveRender = 0;
let renderWhenVisible = false;
function renderAllLive() {
  if (document.hidden) { renderWhenVisible = true; return; }
  if (liveRenderTimer) return;
  const wait = Math.max(0, LIVE_RENDER_GAP - (Date.now() - lastLiveRender));
  liveRenderTimer = setTimeout(() => {
    liveRenderTimer = null;
    lastLiveRender = Date.now();
    renderAll();
  }, wait);
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && renderWhenVisible) { renderWhenVisible = false; renderAll(); }
});

let renderPending = false;
function renderAll() {
  sharedNamesCache = null;
  if (renderPending) return;
  renderPending = true;
  requestAnimationFrame(() => {
    renderPending = false;
    _executeRenderAll();
  });
}

function _executeRenderAll() {
  const lbl = document.getElementById('todayLabel');
  if (lbl) lbl.textContent = 'REPORT DATE · ' + fmt(today);
  
  const cur = window.currentActiveView || 'dashboard';
  if (cur === 'visits') visitsView();
  else if (cur === 'helpTickets') helpTicketsView();
  else if (cur === 'crmEscalations') crmEscalationsView();
  else if (cur === 'fms') fmsView();
  else if (cur === 'schedule') schedule();
  else if (cur === 'dashboard') dashboard();
  else if (cur === 'gplock') locks();
  else if (cur === 'casePpl') casePplView();
  else if (cur === 'analysis') analysis();
  else if (cur === 'import') erpCheckView();
  else if (cur === 'markas') markaView();
  else if (cur === 'rokad') rokad();
  else if (cur === 'users' || cur === 'userManagement') usersView();
  else if (cur === 'partyHealth' && typeof partyHealthView === 'function') partyHealthView();

  // If payment history modal is currently open, live-refresh it
  const payModal = document.getElementById('paymentHistoryModal');
  if (payModal && payModal.classList.contains('open') && payModal.dataset.markaId) {
    openPaymentHistory(payModal.dataset.markaId);
  }
  // If conversation history modal is currently open, live-refresh it
  const histModal = document.getElementById('historyModal');
  if (histModal && histModal.classList.contains('open') && histModal.dataset.markaId) {
    openHistory(histModal.dataset.markaId);
  }
  
  const filteredList = filtered();
  const todayIso = iso(today);
  
  // Single-pass high-performance badge counter
  let schedCount = 0;
  let pendingFms = 0;
  let todayVis = 0;
  let openEscs = 0;
  let lockCount = 0;
  let caseCount = 0;

  for (let i = 0; i < filteredList.length; i++) {
    const m = filteredList[i];
    const locked = isLocked(m);
    if (locked) lockCount++;
    if (m.casePpl) caseCount++;
    else if (locked || (m.nextDate && days(m.nextDate) >= 0)) schedCount++;

    if (m.bills && m.bills.length) {
      const tasks = getFmsTasks(m);
      for (let j = 0; j < tasks.length; j++) {
        if (!tasks[j].isDone) pendingFms++;
      }
    }

    if (m.history && m.history.length) {
      for (let j = 0; j < m.history.length; j++) {
        const h = m.history[j];
        if (h.date === todayIso && h.mode && (h.mode.toLowerCase().includes('person') || h.mode.toLowerCase().includes('visit'))) {
          todayVis++;
        }
      }
    }

    if (m.escalations && m.escalations.length) {
      for (let j = 0; j < m.escalations.length; j++) {
        const e = m.escalations[j];
        if (e.type !== 'Help Ticket' && e.type !== 'Help' && (e.status || 'Open').toLowerCase() === 'open') {
          openEscs++;
        }
      }
    }
  }

  const sb = document.getElementById('scheduleBadge');
  if (sb) sb.textContent = schedCount || filteredList.length;
  const mobSb = document.getElementById('mobScheduleBadge');
  if (mobSb) mobSb.textContent = sb ? sb.textContent : '0';

  const fb = document.getElementById('fmsBadge');
  if (fb) fb.textContent = pendingFms;
  const mobFb = document.getElementById('mobFmsBadge');
  if (mobFb) mobFb.textContent = pendingFms;

  const vb = document.getElementById('visitsBadge');
  if (vb) vb.textContent = todayVis;

  const hb = document.getElementById('helpBadge');
  if (hb) {
    let openH = (helpTickets || []).filter(t => (t.status || 'Open').toLowerCase() === 'open' || (t.status || '').toLowerCase() === 'in progress').length;
    hb.textContent = openH;
    const mobHb = document.getElementById('mobHelpBadge');
    if (mobHb) mobHb.textContent = openH;
  }

  const eb = document.getElementById('escalationBadge');
  if (eb) eb.textContent = openEscs;
  const mobCb = document.getElementById('mobCrmBadge');
  if (mobCb) mobCb.textContent = openEscs;

  const lb = document.getElementById('lockBadge');
  if (lb) lb.textContent = lockCount;
  const cb = document.getElementById('caseBadge');
  if (cb) cb.textContent = caseCount;
  
  populateFollowperDropdowns();
}

// The person lists are rebuilt on every screen refresh. Rewriting a list that has
// not changed closed an open drop-down on phones (and cost time), so it is only
// rewritten when its options are different.
function setOptionsIfChanged(el, html) {
  if (el._cqOptionsHtml === html) return;
  const prevVal = el.value;
  el.innerHTML = html;
  el._cqOptionsHtml = html;
  if (prevVal) el.value = prevVal;
}

function populateFollowperDropdowns() {
  const doers = allFollowpers().filter(x => x !== 'Unassigned' && !x.includes('@'));
  const crrs = allCrrs().filter(x => x !== 'Unassigned' && !x.includes('@'));
  const helpers = getAllAssigneesList();

  const optionsHtml = '<option value="">Select Sales Person / Doer...</option>' + 
    doers.map(x => `<option value="${escapeHtml(x)}">${escapeHtml(x)}</option>`).join('');
  const crrOptionsHtml = '<option value="">Select Senior CRR Person...</option>' + 
    crrs.map(x => `<option value="${escapeHtml(x)}">${escapeHtml(x)}</option>`).join('');
  const helperOptionsHtml = '<option value="">Select Helper Person...</option>' + 
    helpers.map(x => `<option value="${escapeHtml(x)}">${escapeHtml(x)}</option>`).join('');
    
  const doerIds = ['followper', 'assignmentFollowper', 'masterAssignmentFollowper', 'userFollowper', 'resolveTicketBy'];
  doerIds.forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      setOptionsIfChanged(el, optionsHtml);
    }
  });

  const crrIds = ['assignmentCrr', 'masterAssignmentCrr'];
  crrIds.forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      setOptionsIfChanged(el, crrOptionsHtml);
    }
  });

  const helperIds = ['helpTicketHelper', 'htAssignedHelper', 'reassignNewHelper'];
  helperIds.forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      setOptionsIfChanged(el, helperOptionsHtml);
    }
  });

  const dList = document.getElementById('doersDatalist');
  if (dList) setOptionsIfChanged(dList, doers.map(d => `<option value="${escapeHtml(d)}">`).join(''));
  const fList = document.getElementById('followperList');
  if (fList) setOptionsIfChanged(fList, doers.map(d => `<option value="${escapeHtml(d)}">`).join(''));
}

function openModal(id) {
  const m = document.getElementById(id);
  if (m) {
    m.classList.add('open');
    document.body.classList.add('modal-open');
    const fab = document.getElementById('mobileQuickFab');
    if (fab) fab.style.display = 'none';
  }
}

function closeModal(id) {
  const m = document.getElementById(id);
  if (m) {
    m.classList.remove('open');
    const hasOtherOpen = document.querySelectorAll('.modal-backdrop.open').length > 0;
    if (!hasOtherOpen) {
      document.body.classList.remove('modal-open');
      const fab = document.getElementById('mobileQuickFab');
      if (fab) fab.style.display = '';
    }
  }
}

let toastTimer = null;
function toast(msg, ms = 3500) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.toggle('toast-error', /^[❌⚠]/.test(String(msg)));
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

// Only the Follow-up schedule tabs (All / Due today / Overdue / Upcoming).
// Other toolbars (e.g. Field Visits) keep their own onclick handlers.
document.querySelectorAll('.tab[data-filter]').forEach(x => {
  x.onclick = () => {
    if (!x.dataset.filter) return;
    document.querySelectorAll('.tab[data-filter]').forEach(y => y.classList.remove('active'));
    x.classList.add('active');
    tab = x.dataset.filter;
    schedule();
  };
});

function toggleMobileMenu(e) {
  if (e && typeof e.stopPropagation === 'function') {
    e.stopPropagation();
  }
  const sidebar = document.querySelector('.sidebar') || document.querySelector('aside');
  const overlay = document.getElementById('sidebarOverlay');
  if (!sidebar) return;
  
  const willOpen = !sidebar.classList.contains('open') && sidebar.style.left !== '0px';
  if (willOpen) {
    sidebar.classList.add('open');
    sidebar.style.setProperty('left', '0px', 'important');
    if (overlay) {
      overlay.classList.add('open');
      overlay.style.display = 'block';
    }
  } else {
    sidebar.classList.remove('open');
    sidebar.style.setProperty('left', '-280px', 'important');
    if (overlay) {
      overlay.classList.remove('open');
      overlay.style.display = 'none';
    }
  }
}

// Nav clicks close mobile menu
document.querySelectorAll('.nav').forEach(x => {
  x.onclick = () => {
    switchView(x.dataset.view);
    const sidebar = document.querySelector('.sidebar') || document.querySelector('aside');
    const overlay = document.getElementById('sidebarOverlay');
    if (sidebar && (sidebar.classList.contains('open') || sidebar.style.left === '0px')) {
      sidebar.classList.remove('open');
      sidebar.style.setProperty('left', '-280px', 'important');
      if (overlay) {
        overlay.classList.remove('open');
        overlay.style.display = 'none';
      }
    }
  };
});

const pdInput = document.getElementById('promiseDate');
if (pdInput) pdInput.addEventListener('change', enforcePtpDate);
const asInput = document.getElementById('actionStatus');
if (asInput) asInput.addEventListener('change', toggleConditionalFields);

// Close a pop-up and, once none is left open, unlock page scrolling again.
// (Removing only 'open' left body.modal-open on, so after tapping outside a
// pop-up the page could no longer scroll and the phone tab bar stayed hidden.)
function closeModalEl(mb) {
  if (mb.id) closeModal(mb.id);
  else {
    mb.classList.remove('open');
    if (!document.querySelector('.modal-backdrop.open')) document.body.classList.remove('modal-open');
  }
}

// Close modal on backdrop click
document.querySelectorAll('.modal-backdrop').forEach(mb => {
  mb.addEventListener('click', (e) => {
    if (e.target === mb) closeModalEl(mb);
  });
});

// Close modal on Escape key
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    document.querySelectorAll('.modal-backdrop.open').forEach(closeModalEl);
  }
});

let isServerConnected = false;
let firestoreDb = null;

const DEFAULT_FIREBASE_CONFIG = {
  apiKey: "AIzaSyAjzN8DcBXMfd7Y0K4a3KFkbiDtl4Y89_0",
  authDomain: "collectiq-ba467.firebaseapp.com",
  projectId: "collectiq-ba467",
  storageBucket: "collectiq-ba467.firebasestorage.app",
  messagingSenderId: "880783090580",
  appId: "1:880783090580:web:8c974a2c760baa06e46581",
  measurementId: "G-B6WQ23YQX8"
};

function getCloudConfig() {
  return DEFAULT_FIREBASE_CONFIG;
}

// Supabase (Postgres + Realtime) is used instead of Firebase when db-config.js
// says so. The Supabase store takes the same calls as Firestore.
function liveDbConfig() {
  return window.COLLECTIQ_DB || { provider: 'firebase' };
}
function supabaseConfigured() {
  const c = liveDbConfig();
  return !!(c.supabaseUrl && c.supabaseAnonKey && window.supabase && window.SupabaseStore);
}
function useSupabase() {
  return liveDbConfig().provider === 'supabase' && supabaseConfigured();
}
// One Supabase client for the login and the live database, so every read and
// save carries the person's login (the database checks it on each one).
let supabaseClient = null;
let staffAuth = null;
let signedIn = false;
function getSupabaseClient() {
  if (!supabaseClient) {
    const c = liveDbConfig();
    supabaseClient = window.supabase.createClient(c.supabaseUrl, c.supabaseAnonKey, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: 'collectiq_auth' }
    });
  }
  return supabaseClient;
}
function getStaffAuth() {
  if (!staffAuth) staffAuth = CollectIQAuth.create(getSupabaseClient());
  return staffAuth;
}
function openSupabaseStore() {
  return SupabaseStore.create(getSupabaseClient(), {
    onDropped: (err, op) => reportCloudSaveError(err, `Saved offline (${op.coll.replace('collectiq_', '')} ${op.id})`)
  });
}

// Granular Ultra-Fast Cloud Database Helpers (<100ms writes)
// One record from the live database (added / modified / removed). Only the
// database's own records are kept here; the party list is rebuilt from them
// by showCloudParties().
function applyCloudPartyChange(type, docId, data) {
  // Every saved record, duplicates included, for the Duplicate Parties check.
  if (type === 'removed') { cloudPartyDocs.delete(docId); cloudBase.delete(docId); return true; }
  if (!data) return false;
  cloudPartyDocs.set(docId, data);
  if (!data.id) return true;

  if (!data.escalations) data.escalations = [];
  if (!data.history) data.history = [];
  if (!data.bills) data.bills = [];
  if (!data.fmsTasks) data.fmsTasks = [];
  if (!data.owner || data.owner === 'Unassigned') {
    const defaultOwner = getMasterFollowper(data.master);
    if (defaultOwner && defaultOwner !== 'Unassigned') data.owner = defaultOwner;
  }
  if (!data.crr || data.crr === 'Unassigned') {
    const defaultCrr = getMasterCrr(data.master);
    if (defaultCrr && defaultCrr !== 'Unassigned') data.crr = defaultCrr;
  }

  // Remember the party exactly as the database sent it, so a save can send only what changed.
  cloudBase.set(docId, PartySync.clone(data));
  return true;
}

// Records of a collection saved on this device that the live database has not got yet.
function pendingCloudIds(coll) {
  return firestoreDb && firestoreDb.pendingIds ? firestoreDb.pendingIds(coll) : new Set();
}

// The live database is the only truth: every device shows exactly the parties
// saved there, one copy per party, picked by the same rule on every device
// (PartyCheck.shownParties). Parties left in this browser's own copy, or from
// the old Excel file in the code, are not shown. Only a party saved on this
// device and still waiting for the internet stays until it is sent.
// Returns true when the list changed.
function showCloudParties() {
  const shown = PartyCheck.shownParties([...cloudPartyDocs.values()].filter(d => d && d.id));
  const ids = new Set(shown.map(m => String(m.id)));
  const waiting = pendingCloudIds('collectiq_markas');
  if (waiting.size) markas.forEach(m => { if (m && waiting.has(String(m.id)) && !ids.has(String(m.id))) shown.push(m); });
  const changed = shown.length !== markas.length || shown.some((m, i) => m !== markas[i]);
  markas = shown;
  window.markas = markas;
  return changed;
}

// Payments / help tickets: the live database's list, plus the ones saved on this
// device that are still waiting to be sent. Nothing else from this browser's copy.
function keepCloudOnly(list, snapshot, coll) {
  const ids = new Set(snapshot.docs.map(d => String(d.id)));
  const waiting = pendingCloudIds(coll);
  const kept = list.filter(x => x && x.id != null && (ids.has(String(x.id)) || waiting.has(String(x.id))));
  return kept.length === list.length ? list : kept;
}

// Saves a party by sending only what this PC changed, so two people working on
// the same party at the same time keep each other's entries and payments.
// Resolves true when the live database has the change (or will send it when the
// internet is back), false when it refused it (the reason is shown on screen).
// With a payment, the party (its reduced bills) and the payment record are
// saved together in one step: both are saved, or neither is.
function saveMarkaCloud(m, payment) {
  if (!firestoreDb || !m || !m.id) return Promise.resolve(true);
  const id = String(m.id);
  const run = (partySaveQueue.get(id) || Promise.resolve()).catch(() => {}).then(() => saveMarkaNow(m, payment));
  partySaveQueue.set(id, run);
  return run;
}

function cloudUpdateFor(plan, m) {
  const FV = firestoreDb.FieldValue || firebase.firestore.FieldValue;
  const upd = {};
  Object.keys(plan.fields).forEach(k => { upd[k] = plan.fields[k] === undefined ? FV.delete() : plan.fields[k]; });
  if (plan.history.removed.length) upd.history = PartySync.clone(m.history || []);
  else if (plan.history.added.length) upd.history = FV.arrayUnion(...plan.history.added);
  return upd;
}

async function saveMarkaNow(m, payment) {
  const id = String(m.id);
  const ref = firestoreDb.collection('collectiq_markas').doc(id);
  const payRef = payment && payment.id ? firestoreDb.collection('collectiq_payments').doc(String(payment.id)) : null;
  const seen = cloudBase.get(id);
  const known = seen && PartyCheck.partyKey(seen.marka, seen.master) === PartyCheck.partyKey(m.marka, m.master);
  // A payment read from Decent is saved only once, and only on the bills it was
  // planned for; two admins may press the button at the same time.
  const fromDecent = !!payRef && payment.source === DecentPayments.SOURCE;
  const decentStop = why => Object.assign(new Error(why), { code: 'decent-stop' });
  try {
    if (fromDecent && !known) throw decentStop(DecentPayments.saveProblem(null, null, false));
    if (!known) {
      // Not in the live database yet: saved whole, as before.
      if (payRef) await firestoreDb.batch().set(ref, m).set(payRef, payment).commit();
      else await ref.set(m);
    } else {
      PartySync.tagNewHistory(seen, m, uid);
      const plan = PartySync.diffParty(seen, m);
      if (plan.empty && !payRef) return true;
      if (plan.simple && !payRef) {
        // Only new follow-up lines and changed fields: added to the saved party
        // without reading it first, so it also works without internet (sent later).
        cloudBase.set(id, PartySync.applyPlan(seen, plan));
        ref.update(cloudUpdateFor(plan, m)).catch(err => {
          if (err && err.code === 'not-found') return ref.set(m).catch(e => reportCloudSaveError(e, m.marka));
          reportCloudSaveError(err, m.marka);
        });
      } else {
        // Bills, complaints or FMS changed: read the latest saved party and put
        // this change on top of it (payments add up instead of replacing).
        let merged = null;
        await firestoreDb.runTransaction(async tx => {
          const snap = await tx.get(ref);
          if (fromDecent) {
            const problem = DecentPayments.saveProblem(seen, snap.exists ? snap.data() : null, (await tx.get(payRef)).exists);
            if (problem) throw decentStop(problem);
          }
          merged = snap.exists ? PartySync.applyPlan(snap.data(), plan) : PartySync.clone(m);
          tx.set(ref, merged);
          if (payRef) tx.set(payRef, payment);
        });
        cloudBase.set(id, PartySync.clone(merged));
      }
    }
    updateDbStatusBadge('firebase');
    return true;
  } catch (err) {
    if (err && err.code === 'decent-stop') { decentStopped.set(String(payment.id), err.message); return false; }
    reportCloudSaveError(err, m.marka);
    return false;
  }
}
// Payments from Decent that were not saved, and why (shown by the sync window).
const decentStopped = new Map();

async function saveHelpTicketCloud(t) {
  if (!firestoreDb || !t || !t.id) return;
  try {
    await firestoreDb.collection('collectiq_help_tickets').doc(String(t.id)).set(t);
    updateDbStatusBadge('firebase');
  } catch (err) {
    reportCloudSaveError(err, 'Help ticket' + (t.markaName ? ' ' + t.markaName : ''));
  }
}

async function savePaymentCloud(p) {
  if (!firestoreDb || !p || !p.id) return;
  try {
    await firestoreDb.collection('collectiq_payments').doc(String(p.id)).set(p);
    updateDbStatusBadge('firebase');
  } catch (err) {
    reportCloudSaveError(err, 'Payment' + (p.marka ? ' ' + p.marka : ''));
  }
}

async function saveConfigCloud() {
  if (!firestoreDb) return;
  try {
    await firestoreDb.collection('collectiq_config').doc('settings').set({
      masterFollowpers,
      masterCrrs,
      version: APP_STORAGE_VERSION,
      updatedAt: new Date().toISOString()
    });
    updateDbStatusBadge('firebase');
  } catch (err) {
    reportCloudSaveError(err, 'Settings');
  }
}

// Many parties at once (Excel upload, first upload of the data). Parties already
// in the live database get only what changed: bills and fields are updated and
// new follow-up lines added; history saved by others is never overwritten.
// Unchanged parties are skipped.
async function saveAllMarkasCloud(list) {
  if (!firestoreDb || !Array.isArray(list) || list.length === 0) return;
  const writes = [];
  list.forEach(m => {
    if (!m || !m.id) return;
    const id = String(m.id);
    const seen = cloudBase.get(id);
    if (!seen || PartyCheck.partyKey(seen.marka, seen.master) !== PartyCheck.partyKey(m.marka, m.master)) {
      writes.push({ id, m, kind: 'set' });
      return;
    }
    PartySync.tagNewHistory(seen, m, uid);
    const plan = PartySync.diffParty(seen, m);
    if (plan.empty) return;
    const upd = cloudUpdateFor(plan, m);
    const changedList = p => p.added.length + p.removed.length + (p.changed ? p.changed.length : 0);
    if (changedList(plan.bills)) upd.bills = PartySync.clone(m.bills || []);
    if (changedList(plan.escalations)) upd.escalations = PartySync.clone(m.escalations || []);
    if (changedList(plan.fmsTasks)) upd.fmsTasks = PartySync.clone(m.fmsTasks || []);
    writes.push({ id, m, kind: 'update', upd, expected: PartySync.applyPlan(seen, plan) });
  });
  const CHUNK_SIZE = 400;
  let failed = 0;
  for (let i = 0; i < writes.length; i += CHUNK_SIZE) {
    const chunk = writes.slice(i, i + CHUNK_SIZE);
    const batch = firestoreDb.batch();
    chunk.forEach(w => {
      const ref = firestoreDb.collection('collectiq_markas').doc(w.id);
      if (w.kind === 'set') batch.set(ref, w.m); else batch.update(ref, w.upd);
    });
    try {
      await batch.commit();
      chunk.forEach(w => { if (w.kind === 'update') cloudBase.set(w.id, w.expected); });
    } catch (err) {
      // One bad party fails the whole batch: save this chunk one by one instead.
      console.warn('Bulk save batch failed, saving one by one:', err);
      for (const w of chunk) { if (!(await saveMarkaCloud(w.m))) failed++; }
    }
  }
  if (failed) toast(`❌ ${failed} ${failed === 1 ? 'party was' : 'parties were'} NOT saved in the live database. Please upload again.`, 12000);
  else updateDbStatusBadge('firebase');
}

async function saveCloud(options = {}) {
  if (!firestoreDb) return;
  if (options && options.marka) return saveMarkaCloud(options.marka);
  if (options && options.ticket) return saveHelpTicketCloud(options.ticket);
  if (options && options.payment) return savePaymentCloud(options.payment);
  if (options && options.configOnly) return saveConfigCloud();

  // For routine local saves, avoid overwhelming the client / mobile network with a 449-case batch upload.
  // Granular helpers (saveMarkaCloud, savePaymentCloud, saveHelpTicketCloud) handle instant sync.
  if (!options || !options.fullSync) {
    return;
  }

  if (markas.length === 0 && !window._explicitAdminReset) {
    console.warn('saveCloud skipped: preventing empty wipe of Firestore DB.');
    return;
  }

  try {
    await saveAllMarkasCloud(markas);
    await saveConfigCloud();
    for (const t of (helpTickets || [])) {
      await saveHelpTicketCloud(t);
    }
    for (const p of (payments || [])) {
      await savePaymentCloud(p);
    }
    updateDbStatusBadge('firebase');
  } catch (err) {
    console.error('Error writing to Firestore:', err);
    if (err && (err.code === 'permission-denied' || String(err).includes('permission'))) {
      updateDbStatusBadge('firebase_permission_denied');
    }
  }
}

let isInitialMarkasCloudLoaded = false;
// The live database listeners are started once per page. Starting them again
// (the 3-second sync timer used to) stacks copies that never stop, so every
// save made by anyone was processed hundreds of times and the app hung.
let firebaseStarted = false;

function initFirebase() {
  if (firebaseStarted) return true;
  const supa = useSupabase();
  // The live database opens only after a login: without one it gives nothing.
  if (supa && !signedIn) return false;
  const cfg = getCloudConfig();
  if (!supa && (!cfg || typeof firebase === 'undefined')) return false;
  try {
    if (supa) {
      firestoreDb = openSupabaseStore();
    } else {
      if (!firebase.apps.length) {
        firebase.initializeApp(cfg);
      }
      firestoreDb = firebase.firestore();
    }
    try {
      firestoreDb.enablePersistence({ synchronizeTabs: true }).catch(() => {});
    } catch(e) {}
    
    // Check initial seed state & version sync
    firestoreDb.collection('collectiq_config').doc('settings').get().then(doc => {
      const d = doc.exists ? doc.data() : null;
      if (!d) {
        saveConfigCloud();
      }
    }).catch(e => console.warn('Config version check error:', e));

    firestoreDb.collection('collectiq_markas').limit(5).get().then(snapshot => {
      if (snapshot.empty && !supa) {
        // Check legacy single-doc main
        firestoreDb.collection('collectiq').doc('main').get().then(legacyDoc => {
          if (legacyDoc.exists && legacyDoc.data() && Array.isArray(legacyDoc.data().markas) && legacyDoc.data().markas.length > 0) {
            console.log('⚡ Migrating ' + legacyDoc.data().markas.length + ' Markas to real-time SaaS cloud collections...');
            const d = legacyDoc.data();
            markas = d.markas;
            saveAllMarkasCloud(markas);
            if (Array.isArray(d.helpTickets)) {
              helpTickets = d.helpTickets;
              helpTickets.forEach(t => saveHelpTicketCloud(t));
            }
            if (Array.isArray(d.payments)) {
              payments = d.payments;
              payments.forEach(p => savePaymentCloud(p));
            }
            saveConfigCloud();
          }
          // An empty live database is never filled from this device's own copy
          // (that is how old copies came back as duplicates). Parties come in
          // only through an upload (Sync outstanding / Excel import).
        }).catch(err => console.warn('Legacy data check:', err));
      }
    }).catch(err => {
      console.warn('Firestore initial check:', err);
      if (err && (err.code === 'permission-denied' || String(err).includes('permission'))) {
        updateDbStatusBadge('firebase_permission_denied');
      }
    });

    // 1. Real-time Live Listener for Markas (Updates within <1-2s across all devices)
    firestoreDb.collection('collectiq_markas').onSnapshot(snapshot => {
      hasLoadedCloudData = true;
      cloudPartyDocsLoaded = true;
      if (snapshot.empty) {
        cloudPartyDocs.clear();
        cloudBase.clear();
        if (markas.length > 0) {
          markas = [];
          window.markas = markas;
          localStorage.removeItem('collectiq_markas_v4');
          renderAllLive();
        }
        updateDbStatusBadge('firebase');
        return;
      }
      
      snapshot.docChanges().forEach(change => {
        applyCloudPartyChange(change.type, change.doc.id, change.doc.data());
      });

      if (showCloudParties()) {
        renderAllLive();
      }
      updateDbStatusBadge('firebase');
    }, err => {
      console.warn('Firestore markas listener error:', err);
      if (err && (err.code === 'permission-denied' || String(err).includes('permission'))) {
        updateDbStatusBadge('firebase_permission_denied');
      }
    });

    // 2. Real-time Live Listener for Help Tickets
    firestoreDb.collection('collectiq_help_tickets').onSnapshot(snapshot => {
      // Only the live database's tickets are shown (never re-uploaded from this device).
      const keptTickets = keepCloudOnly(helpTickets, snapshot, 'collectiq_help_tickets');
      let hasChanges = keptTickets !== helpTickets;
      helpTickets = keptTickets;
      snapshot.docChanges().forEach(change => {
        const data = change.doc.data();
        if (!data || !data.id) return;
        const idx = helpTickets.findIndex(t => String(t.id) === String(data.id));
        if (change.type === 'removed') {
          if (idx !== -1) {
            helpTickets.splice(idx, 1);
            hasChanges = true;
          }
        } else {
          if (idx !== -1) {
            helpTickets[idx] = data;
          } else {
            helpTickets.unshift(data);
          }
          hasChanges = true;
        }
      });
      if (hasChanges) {
        localSet('collectiq_help_tickets_v4', JSON.stringify(helpTickets));
        window.helpTickets = helpTickets;
        renderAllLive();
      }
    }, err => {
      console.warn('Firestore help_tickets listener error:', err);
    });

    // 3. Real-time Live Listener for Payments (Rokad)
    firestoreDb.collection('collectiq_payments').onSnapshot(snapshot => {
      // Only the live database's payments are shown (never re-uploaded from this device).
      const keptPayments = keepCloudOnly(payments, snapshot, 'collectiq_payments');
      let hasChanges = keptPayments !== payments;
      payments = keptPayments;
      snapshot.docChanges().forEach(change => {
        const data = change.doc.data();
        if (!data || !data.id) return;
        const idx = payments.findIndex(p => String(p.id) === String(data.id));
        if (change.type === 'removed') {
          if (idx !== -1) {
            payments.splice(idx, 1);
            hasChanges = true;
          }
        } else {
          if (idx !== -1) {
            payments[idx] = data;
          } else {
            payments.unshift(data);
          }
          hasChanges = true;
        }
      });
      if (hasChanges) {
        renderAllLive();
      }
    }, err => {
      console.warn('Firestore payments listener error:', err);
    });

    // 4. Real-time Live Listener for Settings / Account Mappings / Users
    firestoreDb.collection('collectiq_config').doc('settings').onSnapshot(doc => {
      if (doc.exists) {
        const d = doc.data();
        if (d) {
          // React immediately to global clear broadcasts across all user sessions
          if (d.lastClearedAt) {
            const localClearedAt = localStorage.getItem('collectiq_last_cleared_at');
            if (!localClearedAt || new Date(d.lastClearedAt) > new Date(localClearedAt)) {
              localSet('collectiq_last_cleared_at', d.lastClearedAt);
              if (markas.length > 0) {
                markas = [];
                payments = [];
                helpTickets = [];
                localStorage.removeItem('collectiq_markas_v4');
                localStorage.removeItem('collectiq_rokad_v4');
                localStorage.removeItem('collectiq_help_tickets_v4');
                renderAllLive();
              }
            }
          }
          if (d.masterFollowpers) {
            masterFollowpers = { ...DEFAULT_MASTER_FOLLOWPERS, ...d.masterFollowpers };
            localSet('collectiq_master_followpers_v4', JSON.stringify(masterFollowpers));
          }
          if (d.masterCrrs) {
            masterCrrs = { ...DEFAULT_MASTER_CRR, ...d.masterCrrs };
            localSet('collectiq_master_crrs_v4', JSON.stringify(masterCrrs));
          }
          renderAllLive();
        }
      }
    }, err => {
      console.warn('Firestore config listener error:', err);
    });

    firebaseStarted = true;
    updateDbStatusBadge('firebase');
    return true;
  } catch (err) {
    console.error('Failed to init Firebase:', err);
    return false;
  }
}

async function syncToServer() {
  const serverUrl = getActiveServerUrl();
  if (serverUrl === null) return;

  try {
    const res = await fetch(`${serverUrl}/api/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        markas,
        payments,
        helpTickets,
        masterFollowpers,
        masterCrrs,
        users
      })
    });
    if (res.ok) {
      updateDbStatusBadge('sqlite');
    }
  } catch (err) {
    console.warn('Backend server sync notice:', err);
  }
}

function getActiveServerUrl() {
  const custom = localStorage.getItem('collectiq_custom_backend_url');
  if (custom && custom.trim()) {
    return custom.trim().replace(/\/+$/, '');
  }
  if (isLocalServer()) {
    return '';
  }
  return null;
}

function openCloudModal() {
  const modal = document.getElementById('cloudModal');
  if (!modal) return;

  const currentUrl = localStorage.getItem('collectiq_custom_backend_url') || '';
  const inputEl = document.getElementById('customBackendUrl');
  if (inputEl) inputEl.value = currentUrl;

  openModal('cloudModal');
}
window.openCloudModal = openCloudModal;

async function saveCloudConfig(e) {
  if (e && typeof e.preventDefault === 'function') e.preventDefault();
  const inputEl = document.getElementById('customBackendUrl');
  const urlVal = (inputEl ? inputEl.value : '').trim().replace(/\/+$/, '');

  if (urlVal) {
    localSet('collectiq_custom_backend_url', urlVal);
    toast('Testing connection to: ' + urlVal + ' ...');
    try {
      const res = await fetch(`${urlVal}/api/data`);
      if (res.ok) {
        toast('✓ Connected successfully to central SaaS cloud server!');
        closeModal('cloudModal');
        await syncWithDatabase();
        return;
      } else {
        toast('⚠️ Server responded with error status: ' + res.status);
      }
    } catch (err) {
      toast('⚠️ Could not connect to server: ' + err.message);
    }
  } else {
    localStorage.removeItem('collectiq_custom_backend_url');
    toast('Reset to default direct connection mode.');
    closeModal('cloudModal');
    syncWithDatabase();
  }
}
window.saveCloudConfig = saveCloudConfig;

async function pushToCloud() {
  toast('Synchronizing all records to central cloud database...');
  await saveCloud();
  await syncToServer();
  toast('✓ All records synchronized to central database!');
}
window.pushToCloud = pushToCloud;

function disconnectCloud() {
  toast('Direct database connection is active.');
}

let isSyncing = false;

async function syncWithDatabase() {
  if (isSyncing) return;

  const serverUrl = getActiveServerUrl();

  // 1. Sync with central SQLite server (local or hosted cloud)
  if (serverUrl !== null) {
    try {
      isSyncing = true;
      const res = await fetch(`${serverUrl}/api/data`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.markas) && data.markas.length > 0) {
          markas = data.markas;
          markas.forEach(m => {
            if (!m.escalations) m.escalations = [];
            if (!m.history) m.history = [];
            if (!m.bills) m.bills = [];
            if (!m.fmsTasks) m.fmsTasks = [];
          });
          payments = data.payments || [];
          masterFollowpers = { ...DEFAULT_MASTER_FOLLOWPERS, ...(data.masterFollowpers || {}) };
          masterCrrs = { ...DEFAULT_MASTER_CRR, ...(data.masterCrrs || {}) };
          if (Array.isArray(data.helpTickets)) {
            helpTickets = data.helpTickets;
            localSet('collectiq_help_tickets_v4', JSON.stringify(helpTickets));
          }
          if (Array.isArray(data.users)) {
            users = data.users;
            window.users = users;
            localSet('collectiq_users_v4', JSON.stringify(users));
          }
          isServerConnected = true;
          window.isServerConnected = true;
          save(true); // skip remote sync on incoming read
          renderAll();
          updateDbStatusBadge('sqlite');
          return;
        }
      }
    } catch (e) {
      console.warn('Central database server offline; using local cache.', e);
    } finally {
      isSyncing = false;
    }
  }

  // 2. Try Firebase (for Web / GitHub Pages deployment)
  if (initFirebase()) {
    return;
  }
}

function updateDbStatusBadge(mode) {
  const el = document.getElementById('dbBadge');
  if (el) {
    if (mode === 'firebase') {
      el.innerHTML = '<span style="color:#4ba779;">●</span> Live Cloud Database (Connected)';
      el.title = 'Real-time live multi-device sync active via ' + (useSupabase() ? 'Supabase' : 'Cloud Firestore');
      el.onclick = openCloudModal;
      el.style.cursor = 'pointer';
    } else if (mode === 'firebase_permission_denied') {
      el.innerHTML = '<span style="color:#e97954;">⚠️</span> Cloud Sync (Rules Needed - Click)';
      el.title = 'Click here to view the 1-step Firestore rules setup guide';
      el.onclick = openCloudModal;
      el.style.cursor = 'pointer';
    } else if (mode === 'sqlite' || mode === true) {
      el.innerHTML = '<span style="color:#4ba779;">●</span> Live Central Database (Connected)';
      el.title = 'Real-time multi-device sync active via central SaaS server';
      el.onclick = openCloudModal;
      el.style.cursor = 'pointer';
    } else {
      el.innerHTML = '<span style="color:#4ba779;">●</span> Live Database (Connecting...)';
      el.title = 'Connecting to central live database...';
      el.onclick = openCloudModal;
      el.style.cursor = 'pointer';
    }
  }
}

// Start
load();
startSession();
renderAll();
syncWithDatabase();

// Every 3 seconds: reload from the central SQLite server when one is in use.
// The live cloud database pushes changes by itself, so it is only started here
// if it could not start yet (it is never started twice).
setInterval(() => {
  if (!document.hidden) {
    syncWithDatabase();
  }
}, 3000);


function paySpecificBill(markaId, billId, billBalance) {
  closeModal('billModal');
  openPayment(markaId);
  const amtInput = document.getElementById('payAmount');
  if (amtInput) {
    amtInput.value = billBalance > 0 ? billBalance : '';
    if (typeof updatePayAllocations === 'function') updatePayAllocations('amount');
  }
}
window.paySpecificBill = paySpecificBill;


// ==========================================
// PWA INSTALLATION PROMPT HANDLER
// ==========================================
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  const btn1 = document.getElementById('installAppBtn');
  const btn2 = document.getElementById('sideInstallAppBtn');
  if (btn1) btn1.style.display = 'inline-flex';
  if (btn2) btn2.style.display = 'flex';
});

window.addEventListener('appinstalled', () => {
  deferredPrompt = null;
  const btn1 = document.getElementById('installAppBtn');
  const btn2 = document.getElementById('sideInstallAppBtn');
  if (btn1) btn1.style.display = 'none';
  if (btn2) btn2.style.display = 'none';
  if (typeof showToast === 'function') showToast('✓ CollectIQ installed as Mobile App!');
});

function triggerInstallPrompt() {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    deferredPrompt.userChoice.then(choiceResult => {
      if (choiceResult.outcome === 'accepted') {
        if (typeof showToast === 'function') showToast('Installing CollectIQ...');
      }
      deferredPrompt = null;
    });
  } else {
    const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
    if (isIos) {
      alert("To install CollectIQ on iPhone / iPad:\n\n1. Tap the Safari Share button ⎋ at bottom\n2. Tap 'Add to Home Screen' ➕\n3. Tap 'Add' in top right.");
    } else {
      alert("To install CollectIQ on Android:\n\n1. Tap the three dots (⋮) in Chrome\n2. Select 'Add to Home screen' or 'Install app'.");
    }
  }
}
