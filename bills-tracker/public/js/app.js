const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const state = { user: null, today: '', cats: [], freqs: {}, base: 'NGN', bills: null, view: '' };

// ---------- formatting ----------
const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const money = (n, c) => n == null ? '—' : `${c ? c + ' ' : ''}${nf.format(n)}`;
const short = n => n == null ? '—' : Math.abs(n) >= 1e6 ? nf.format(Math.round(n / 1e5) / 10) + 'M' : Math.abs(n) >= 1e4 ? nf.format(Math.round(n / 1e3)) + 'k' : nf.format(Math.round(n));
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fdate = d => d ? `${Number(d.slice(8))} ${MON[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}` : '—';
const monthName = d => `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
const STATUS = { overdue: 'Overdue', due_soon: 'Due soon', upcoming: 'Upcoming', paid: 'Paid', scheduled: 'Scheduled', paused: 'Paused', cancelled: 'Cancelled' };
const badge = s => `<span class="badge b-${s}">${STATUS[s] || s}</span>`;
const dueText = d => d < 0 ? `${-d} day${d === -1 ? '' : 's'} overdue` : d === 0 ? 'Due today' : d === 1 ? 'Due tomorrow' : `In ${d} days`;
const dayNum = s => Math.round(Date.parse(s + 'T00:00:00Z') / 86400000);
function addMonths(s, n, anchor) {
  const [y, m, d] = s.split('-').map(Number), t = y * 12 + m - 1 + n, ny = Math.floor(t / 12), nm = t % 12;
  const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  return `${ny}-${String(nm + 1).padStart(2, '0')}-${String(Math.min(anchor || d, last)).padStart(2, '0')}`;
}

// ---------- api ----------
async function api(path, { method = 'GET', body } = {}) {
  const r = await fetch('api/' + path, { method, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'hausaly-bills' }, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== 'login') { showLogin(); throw new Error('Please sign in'); }
  if (!r.ok) throw new Error(data.error || `Request failed (${r.status})`);
  return data;
}
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 3500); }
const paint = root => $$('[data-w]', root).forEach(e => { e.style.width = e.dataset.w + '%'; });
const paintH = root => $$('[data-h]', root).forEach(e => { e.style.height = e.dataset.h + '%'; });

// ---------- shell ----------
function showLogin() { $('#app').hidden = true; $('#login').hidden = false; $('#loginForm [name=password]').value = ''; }
async function boot() {
  const s = await fetch('api/session', { credentials: 'same-origin' }).then(r => r.json());
  if (!s.user) return showLogin();
  Object.assign(state, { user: s.user, today: s.today, cats: s.categories, freqs: s.frequencies, base: s.baseCurrency });
  $('#login').hidden = true; $('#app').hidden = false; $('#who').textContent = s.user.email;
  route();
}
$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target, btn = $('button', f); $('#loginErr').textContent = ''; btn.disabled = true;
  try { await api('login', { method: 'POST', body: { email: f.email.value, password: f.password.value } }); await boot(); }
  catch (err) { $('#loginErr').textContent = err.message; } finally { btn.disabled = false; }
});

const ROUTES = { dashboard: ['Dashboard', dashboard], bills: ['All Bills', allBills], renewals: ['Upcoming Renewals', renewals], history: ['Payment History', history], settings: ['Settings', settingsView] };
async function route() {
  if (!state.user) return;
  const name = (location.hash.match(/^#\/(\w+)/) || [])[1];
  const key = ROUTES[name] ? name : 'dashboard';
  state.view = key; $('#title').textContent = ROUTES[key][0]; document.title = `${ROUTES[key][0]} · Hausaly Bills`;
  $$('#nav a').forEach(a => a.classList.toggle('on', a.dataset.route === key));
  $('#view').innerHTML = '<p class="muted">Loading…</p>';
  try { await ROUTES[key][1]($('#view')); } catch (e) { $('#view').innerHTML = `<div class="card"><b>Could not load this page.</b><p class="err">${esc(e.message)}</p></div>`; }
  window.scrollTo(0, 0);
  refreshBell();
}
addEventListener('hashchange', route);

// ---------- shared components ----------
function scheduleRow(b) {
  const d = b.nextDue;
  return `<div class="row"><div class="date ${b.status}"><b>${Number(d.slice(8))}</b><span>${MON[Number(d.slice(5, 7)) - 1]}</span></div>
    <div class="info"><b>${esc(b.name)}</b><small>${esc(b.provider || b.category)} · ${esc(b.frequencyLabel)}</small></div>
    <div class="amt"><b>${money(b.amount, b.currency)}</b><small>${dueText(b.daysToDue)}</small></div>
    <div class="go"><button class="btn sm ${b.daysToDue <= 10 ? 'primary' : ''}" data-act="pay" data-id="${b.id}">Mark paid</button></div></div>`;
}
const empty = (t, s) => `<div class="empty"><b>${t}</b>${s || ''}</div>`;
async function loadBills(force) { if (force || !state.bills) state.bills = (await api('bills')).bills; return state.bills; }

// ---------- dashboard ----------
async function dashboard(el) {
  const d = await api('dashboard'), st = d.stats, base = d.base;
  const max = Math.max(1, ...d.outlook.map(m => m.amountBase)), catMax = Math.max(1, ...d.byCategory.map(c => c.annualBase));
  const a = d.analysis;
  el.innerHTML = `
  ${st.overdue.count ? `<div class="banner"><span>⚠ ${st.overdue.count} overdue ${st.overdue.count === 1 ? 'bill' : 'bills'} — ${money(st.overdue.amountBase, base)} needs paying now</span><a href="#/renewals" data-range="overdue">View overdue</a></div>` : ''}
  ${d.missingRates.length ? `<div class="banner warn"><span>Set an exchange rate for ${d.missingRates.map(esc).join(', ')} so totals include these bills.</span><a href="#/settings">Open Settings</a></div>` : ''}
  <div class="grid kpis">
    <a class="kpi" href="#/bills"><div class="l">Active bills</div><div class="v">${st.active}</div><div class="s">${st.paused ? st.paused + ' paused/cancelled' : 'all tracked'}</div></a>
    <a class="kpi" href="#/renewals"><div class="l">Upcoming (60 days)</div><div class="v">${st.upcoming.count}</div><div class="s">${money(st.upcoming.amountBase, base)}</div></a>
    <a class="kpi amber" href="#/renewals"><div class="l">Due in 30 days</div><div class="v">${st.due30.count}</div><div class="s">${money(st.due30.amountBase, base)}</div></a>
    <a class="kpi ${st.overdue.count ? 'red' : ''}" href="#/renewals" data-range="overdue"><div class="l">Overdue</div><div class="v">${st.overdue.count}</div><div class="s">${st.overdue.count ? money(st.overdue.amountBase, base) : 'nothing late'}</div></a>
    <div class="kpi"><div class="l">Monthly commitment</div><div class="v">${short(st.monthlyBase)}</div><div class="s">${base} · estimate</div></div>
    <div class="kpi"><div class="l">Annual commitment</div><div class="v">${short(st.annualBase)}</div><div class="s">${base} · estimate</div></div>
  </div>
  <div class="cols">
    <div class="grid">
      <section class="card"><h2>Upcoming payment schedule <span class="muted small">next 90 days</span></h2>
        <div class="rows">${d.schedule.length ? d.schedule.map(scheduleRow).join('') : empty('Nothing due in the next 90 days', 'Add bills to see them here.')}</div></section>
      <section class="card"><h2>Cash needed, next 12 months <span class="muted small">${base}</span></h2>
        <div class="outlook">${d.outlook.map((m, i) => `<div class="${i === 0 ? 'now' : ''}" title="${monthName(m.month)}: ${money(m.amountBase, base)} (${m.count} payments)"><i data-h="${Math.round(m.amountBase / max * 100)}"></i><span>${MON[Number(m.month.slice(5, 7)) - 1]}</span></div>`).join('')}</div>
        <p class="outlook-note">Includes every recurring payment falling in each month; overdue items count in the current month (amber). Peak month: ${money(max === 1 ? 0 : max, base)}.</p></section>
    </div>
    <div class="grid stack">
      <section class="card"><h2>Where to cut costs <span class="muted small">top 3</span></h2>
        ${a.opportunities.length ? a.opportunities.map((o, i) => `<div class="opp"><div><span class="n">${i + 1}</span><b>${esc(o.title)}</b></div>
          <p>${esc(o.detail)}</p><p><span class="sv">Save up to ${money(o.saving, base)} / year</span> <span class="muted small">(${o.savingPctOfTotal}% of recurring spend)</span></p><p class="basis">${esc(o.basis)}</p></div>`).join('') : ''}
        ${a.note ? `<p class="muted small">${esc(a.note)}</p>` : ''}</section>
      <section class="card"><h2>Annual cost by category <span class="muted small">${base}</span></h2>
        <div class="bars">${d.byCategory.length ? d.byCategory.map(c => `<div class="bar-row"><div class="top2"><span>${esc(c.category)} <span class="muted">(${c.count})</span></span><b>${short(c.annualBase)}</b></div><div class="track"><i data-w="${Math.round(c.annualBase / catMax * 100)}"></i></div></div>`).join('') : '<p class="muted">No active bills yet.</p>'}</div></section>
      <button class="btn" data-act="print">Print this overview</button>
    </div>
  </div>`;
  paint(el); paintH(el);
  $$('[data-range]', el).forEach(a => a.addEventListener('click', () => { state.range = 'overdue'; }));
}

// ---------- all bills ----------
async function allBills(el) {
  const bills = await loadBills(true);
  el.innerHTML = `<div class="tools">
    <label class="grow">Search<input id="q" type="search" placeholder="Bill or provider"></label>
    <label>Category<select id="fc"><option value="">All categories</option>${state.cats.map(c => `<option>${esc(c)}</option>`).join('')}</select></label>
    <label>Status<select id="fs"><option value="">All statuses</option>${Object.entries(STATUS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
    <a class="btn fit" href="api/export/bills.csv" download>Export CSV</a></div>
    <div class="tablewrap"><table><thead><tr><th>Bill</th><th>Category</th><th>Amount</th><th>Last payment</th><th>Next due</th><th>Status</th><th></th></tr></thead><tbody id="tb"></tbody></table></div>`;
  const draw = () => {
    const q = $('#q').value.toLowerCase(), c = $('#fc').value, s = $('#fs').value;
    const list = bills.filter(b => (!q || (b.name + ' ' + b.provider).toLowerCase().includes(q)) && (!c || b.category === c) && (!s || b.status === s));
    $('#tb').innerHTML = list.length ? list.map(b => `<tr class="click" data-act="detail" data-id="${b.id}">
      <td class="first">${esc(b.name)}<span class="sub">${esc(b.provider || '—')}</span></td><td data-l="Category">${esc(b.category)}</td>
      <td data-l="Amount" class="nowrap">${money(b.amount, b.currency)}<span class="sub">${esc(b.frequencyLabel)}</span></td>
      <td data-l="Last payment" class="nowrap">${b.lastPaymentDate ? fdate(b.lastPaymentDate) + `<span class="sub">${money(b.lastPaymentAmount, b.currency)}</span>` : '<span class="muted">None recorded</span>'}</td>
      <td data-l="Next due" class="nowrap">${fdate(b.nextDue)}<span class="sub">${b.state === 'active' ? dueText(b.daysToDue) : ''}</span></td>
      <td data-l="Status">${badge(b.status)}</td>
      <td class="acts nowrap">${b.state === 'active' ? `<button class="btn sm" data-act="pay" data-id="${b.id}">Mark paid</button>` : ''}<button class="btn sm" data-act="edit" data-id="${b.id}">Edit</button></td></tr>`).join('')
      : `<tr><td colspan="7">${bills.length ? empty('No bills match your filters') : empty('No bills yet', 'Click “+ Add bill” to record your first recurring obligation.')}</td></tr>`;
  };
  ['q', 'fc', 'fs'].forEach(i => $('#' + i).addEventListener('input', draw)); draw();
}

// ---------- renewals ----------
state.range = 60;
async function renewals(el) {
  const bills = (await loadBills(true)).filter(b => b.state === 'active');
  const opts = [['overdue', 'Overdue'], [30, 'Next 30 days'], [60, 'Next 60 days'], [90, '90 days'], [180, '6 months'], [365, '12 months']];
  const draw = () => {
    const r = state.range, list = bills.filter(b => r === 'overdue' ? b.daysToDue < 0 : b.daysToDue <= r);
    const total = list.reduce((t, b) => t + (b.amountBase || 0), 0);
    let out = '', last = '';
    for (const b of list) { const m = b.daysToDue < 0 ? 'Overdue' : monthName(b.nextDue); if (m !== last) { out += `<div class="mhead">${m}</div>`; last = m; } out += scheduleRow(b); }
    $('#rl').innerHTML = list.length ? `<p class="muted small">${list.length} ${list.length === 1 ? 'bill' : 'bills'} · ${money(total, state.base)}</p><div class="card"><div class="rows">${out}</div></div>` : `<div class="card">${empty(r === 'overdue' ? 'Nothing is overdue' : 'Nothing due in this period', 'You are up to date.')}</div>`;
    $$('.pill', el).forEach(p => p.classList.toggle('on', String(p.dataset.r) === String(r)));
  };
  el.innerHTML = `<div class="pills">${opts.map(([v, l]) => `<button class="pill" data-r="${v}">${l}</button>`).join('')}<a class="btn sm" href="api/export/schedule.csv" download>Export 12-month schedule</a></div><div id="rl"></div>`;
  $$('.pill', el).forEach(p => p.addEventListener('click', () => { state.range = p.dataset.r === 'overdue' ? 'overdue' : Number(p.dataset.r); draw(); }));
  draw();
}

// ---------- history ----------
async function history(el) {
  const bills = await loadBills(true);
  el.innerHTML = `<div class="tools">
    <label class="grow">Search<input id="hq" type="search" placeholder="Bill, provider or reference"></label>
    <label>Bill<select id="hb"><option value="">All bills</option>${bills.map(b => `<option value="${b.id}">${esc(b.name)}</option>`).join('')}</select></label>
    <label>From<input id="hf" type="date"></label><label>To<input id="ht" type="date"></label>
    <a class="btn fit" id="hx" href="api/export/payments.csv" download>Export CSV</a></div>
    <div class="tablewrap"><table><thead><tr><th>Date</th><th>Bill</th><th>Amount</th><th>Reference</th><th>Receipt</th><th>Next due set</th></tr></thead><tbody id="hb2"></tbody><tfoot id="ht2"></tfoot></table></div>
    <p class="muted small">Payment records are permanent: they cannot be edited or deleted, even if the bill is later changed or cancelled.</p>`;
  const draw = async () => {
    const qs = new URLSearchParams(); [['q', 'hq'], ['billId', 'hb'], ['from', 'hf'], ['to', 'ht']].forEach(([k, i]) => $('#' + i).value && qs.set(k, $('#' + i).value));
    $('#hx').href = 'api/export/payments.csv' + (qs.toString() ? '?' + qs : '');
    const { payments, totals } = await api('payments?' + qs);
    $('#hb2').innerHTML = payments.length ? payments.map(p => `<tr><td class="first nowrap">${fdate(p.paidDate)}</td>
      <td data-l="Bill">${esc(p.billName)}<span class="sub">${esc(p.provider || p.category)}${p.renewal ? ' · renewal' : ''}</span></td>
      <td data-l="Amount" class="nowrap">${money(p.amount, p.currency)}</td><td data-l="Reference">${esc(p.reference || '—')}</td>
      <td data-l="Receipt">${p.fileId ? `<a href="api/files/${p.fileId}" target="_blank" rel="noopener">${esc(p.fileName || 'View')}</a>` : '<span class="muted">—</span>'}</td>
      <td data-l="Next due set" class="nowrap">${fdate(p.nextDueAfter)}</td></tr>`).join('')
      : `<tr><td colspan="6">${empty('No payments recorded', 'Use “Mark paid” on any bill to create a permanent record.')}</td></tr>`;
    $('#ht2').innerHTML = payments.length ? `<tr><td colspan="6">${payments.length} payment${payments.length === 1 ? '' : 's'} · ${Object.entries(totals).map(([c, v]) => money(v, c)).join(' + ')}</td></tr>` : '';
  };
  ['hq', 'hb', 'hf', 'ht'].forEach(i => $('#' + i).addEventListener('input', draw)); draw();
}

// ---------- dialogs ----------
const dlg = $('#dlg');
function openDialog(html) { dlg.innerHTML = html; if (!dlg.open) dlg.showModal(); }
const closeDialog = () => dlg.open && dlg.close();
dlg.addEventListener('click', e => { if (e.target === dlg) closeDialog(); });

async function uploadFile(input) {
  const f = input.files[0]; if (!f) return null;
  if (f.size > 5 * 1024 * 1024) throw new Error('Files must be 5 MB or smaller');
  const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(f); });
  return (await api('upload', { method: 'POST', body: { name: f.name, type: f.type, data } })).file.id;
}
const formData = form => Object.fromEntries(new FormData(form));

async function billDetail(id) {
  const { bill: b, payments, file } = await api('bills/' + id);
  openDialog(`<div class="dhead"><h2>${esc(b.name)}</h2><button class="btn sm" data-act="close">Close</button></div><div class="dbody">
    <div class="kv"><div><small>Status</small>${badge(b.status)}</div><div><small>Category</small>${esc(b.category)}</div>
    <div><small>Provider</small>${esc(b.provider || '—')}</div><div><small>Amount</small>${money(b.amount, b.currency)} · ${esc(b.frequencyLabel)}</div>
    <div><small>Next due</small>${fdate(b.nextDue)}${b.state === 'active' ? ' · ' + dueText(b.daysToDue) : ''}</div><div><small>Annual cost</small>${money(b.annualNative, b.currency)}${b.currency !== state.base && b.annualBase != null ? ` (≈ ${money(b.annualBase, state.base)})` : ''}</div>
    <div><small>Last payment</small>${b.lastPaymentDate ? `${fdate(b.lastPaymentDate)} · ${money(b.lastPaymentAmount, b.currency)}` : 'None recorded'}</div><div><small>Last renewal</small>${fdate(b.lastRenewalDate)}</div>
    ${file ? `<div><small>Attachment</small><a href="api/files/${file.id}" target="_blank" rel="noopener">${esc(file.name)}</a></div>` : ''}</div>
    ${b.notes ? `<p class="note">${esc(b.notes)}</p>` : ''}
    <h3 class="mt16">Payment history</h3>
    ${payments.length ? `<div class="tablewrap"><table><thead><tr><th>Date</th><th>Amount</th><th>Reference</th><th>Receipt</th></tr></thead><tbody>${payments.map(p => `<tr><td class="first nowrap">${fdate(p.paidDate)}</td><td data-l="Amount">${money(p.amount, p.currency)}</td><td data-l="Reference">${esc(p.reference || '—')}</td><td data-l="Receipt">${p.fileId ? `<a href="api/files/${p.fileId}" target="_blank" rel="noopener">View</a>` : '—'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No payments recorded yet.</p>'}
  </div><div class="dfoot"><button class="btn" data-act="edit" data-id="${b.id}">Edit</button>${b.state === 'active' ? `<button class="btn primary" data-act="pay" data-id="${b.id}">Mark as paid</button>` : ''}</div>`);
}

async function billForm(id) {
  const b = id ? (await api('bills/' + id)).bill : null, file = id ? (await api('bills/' + id)).file : null;
  const v = (k, d = '') => esc(b ? (b[k] ?? d) : d);
  openDialog(`<form id="bf"><div class="dhead"><h2>${b ? 'Edit bill' : 'Add recurring bill'}</h2><button type="button" class="btn sm" data-act="close">Cancel</button></div><div class="dbody"><div class="form">
    <label class="full">Bill / service name<input name="name" required maxlength="120" value="${v('name')}" placeholder="e.g. Office rent, VPS hosting, CAC annual returns"></label>
    <label>Category<select name="category" required><option value="">Choose…</option>${state.cats.map(c => `<option ${b && b.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
    <label>Service provider<input name="provider" maxlength="120" value="${v('provider')}"></label>
    <label>Amount<input name="amount" type="number" min="0" step="0.01" required value="${v('amount')}"></label>
    <label>Currency<input name="currency" required maxlength="3" list="curs" value="${v('currency', state.base)}" class="upper"><datalist id="curs"><option>NGN</option><option>USD</option><option>GBP</option><option>EUR</option><option>SAR</option></datalist></label>
    <label>Payment frequency<select name="frequency" required>${Object.entries(state.freqs).map(([k, l]) => `<option value="${k}" ${(b ? b.frequency : 'annual') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label>Next due / renewal date<input name="nextDue" type="date" required value="${v('nextDue')}"></label>
    ${b ? `<label>Last renewal date<input name="lastRenewalDate" type="date" value="${v('lastRenewalDate')}"></label>
      <label>Status<select name="state">${['active', 'paused', 'cancelled'].map(s => `<option value="${s}" ${b.state === s ? 'selected' : ''}>${{ active: 'Active', paused: 'Paused', cancelled: 'Cancelled' }[s]}</option>`).join('')}</select></label>
      <p class="full note small">Last payment: ${b.lastPaymentDate ? `${fdate(b.lastPaymentDate)} · ${money(b.lastPaymentAmount, b.currency)}` : 'none'}. Payments are recorded with “Mark paid” so history stays accurate.</p>`
      : `<label>Last payment date <span class="muted">(optional)</span><input name="lastPaymentDate" type="date" max="${state.today}"></label>
      <label>Last payment amount<input name="lastPaymentAmount" type="number" min="0" step="0.01" placeholder="Same as amount"></label>
      <label>Last renewal date <span class="muted">(optional)</span><input name="lastRenewalDate" type="date"></label>`}
    <label class="full">Notes<textarea name="notes" maxlength="2000">${v('notes')}</textarea></label>
    <label class="full">Receipt / contract attachment <span class="muted">(PDF, PNG, JPG · max 5 MB)</span><input name="file" type="file" accept="application/pdf,image/png,image/jpeg,image/webp">${file ? `<span class="hint">Current: <a href="api/files/${file.id}" target="_blank" rel="noopener">${esc(file.name)}</a> — choose a new file to replace it.</span>` : ''}</label>
  </div><p id="fe" class="err" role="alert"></p></div>
  <div class="dfoot">${b ? '<button type="button" class="btn danger left" data-act="delete" data-id="' + b.id + '">Delete</button>' : ''}<button class="btn primary" type="submit">${b ? 'Save changes' : 'Add bill'}</button></div></form>`);
  $('#bf').addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target, btn = $('[type=submit]', f); btn.disabled = true; $('#fe').textContent = '';
    try {
      const d = formData(f); delete d.file; d.currency = d.currency.toUpperCase();
      d.fileId = (await uploadFile(f.file)) || (file ? file.id : '');
      await api(b ? 'bills/' + b.id : 'bills', { method: b ? 'PUT' : 'POST', body: d });
      closeDialog(); state.bills = null; toast(b ? 'Bill updated' : 'Bill added'); route();
    } catch (err) { $('#fe').textContent = err.message; btn.disabled = false; }
  });
}

async function payForm(id) {
  const { bill: b } = await api('bills/' + id);
  const next = addMonths(b.nextDue, b.intervalMonths, Number(b.nextDue.slice(8)));
  openDialog(`<form id="pf"><div class="dhead"><h2>Record payment</h2><button type="button" class="btn sm" data-act="close">Cancel</button></div><div class="dbody">
    <p class="note"><b>${esc(b.name)}</b> — settling the payment due <b>${fdate(b.nextDue)}</b> (${money(b.amount, b.currency)}, ${esc(b.frequencyLabel.toLowerCase())}).</p>
    <div class="form mt12">
    <label>Payment date<input name="paidDate" type="date" required max="${state.today}" value="${state.today}"></label>
    <label>Amount paid<input name="amount" type="number" min="0" step="0.01" required value="${b.amount}"></label>
    <label>Currency<input name="currency" required maxlength="3" value="${esc(b.currency)}"></label>
    <label>Payment reference<input name="reference" maxlength="120" placeholder="Transfer / receipt / invoice no."></label>
    <label>Next due date<input name="nextDue" type="date" required value="${next}"><span class="hint">Suggested from the billing cycle. Change it if the provider set a different date.</span></label>
    <label>Receipt <span class="muted">(optional)</span><input name="file" type="file" accept="application/pdf,image/png,image/jpeg,image/webp"></label>
    <label class="check full"><input type="checkbox" name="renewal" ${b.intervalMonths >= 12 ? 'checked' : ''}><span>This payment renewed the service <span class="muted">(updates “last renewal date”)</span></span></label>
    <label class="check full" id="ua" hidden><input type="checkbox" name="updateAmount"><span>Use this amount as the new recurring amount</span></label>
    <label class="full">Notes<textarea name="notes" maxlength="1000"></textarea></label></div>
    <p class="muted small">Saving creates a permanent history record. Earlier records are never changed.</p><p id="fe" class="err" role="alert"></p></div>
    <div class="dfoot"><button class="btn primary" type="submit">Confirm payment</button></div></form>`);
  const f = $('#pf'), chk = () => { $('#ua').hidden = !(Number(f.amount.value) !== b.amount || f.currency.value.toUpperCase() !== b.currency); };
  f.amount.addEventListener('input', chk); f.currency.addEventListener('input', chk);
  f.addEventListener('submit', async e => {
    e.preventDefault(); const btn = $('[type=submit]', f); btn.disabled = true; $('#fe').textContent = '';
    try {
      const d = formData(f); delete d.file; d.renewal = f.renewal.checked; d.updateAmount = f.updateAmount.checked; d.currency = d.currency.toUpperCase();
      d.fileId = await uploadFile(f.file);
      await api(`bills/${b.id}/pay`, { method: 'POST', body: d });
      closeDialog(); state.bills = null; toast(`Payment recorded · next due ${fdate(d.nextDue)}`); route();
    } catch (err) { $('#fe').textContent = err.message; btn.disabled = false; }
  });
}

// ---------- settings ----------
async function settingsView(el) {
  const [s, bills, { users }] = await Promise.all([api('settings'), loadBills(true), api('users')]);
  const curs = [...new Set([...bills.map(b => b.currency), ...Object.keys(s.rates)])].filter(c => c !== s.baseCurrency).sort();
  el.innerHTML = `<form id="sf" class="card sect"><h2>Currency &amp; schedule</h2><p class="muted small">Totals on the dashboard are shown in the base currency. Enter how many ${esc(s.baseCurrency)} one unit of each foreign currency costs.</p>
    <div class="form"><label>Base currency<input name="baseCurrency" maxlength="3" value="${esc(s.baseCurrency)}" class="upper"></label>
    <label>Time zone<input name="timezone" value="${esc(s.timezone)}"><span class="hint">Decides what “today” means. e.g. Africa/Lagos</span></label>
    <div class="full" id="rates">${curs.length ? curs.map(c => `<div class="rate"><span>1 ${esc(c)} =</span><input data-cur="${esc(c)}" type="number" min="0" step="0.0001" value="${s.rates[c] || ''}" placeholder="rate"><span>${esc(s.baseCurrency)}</span></div>`).join('') : '<p class="muted small">All your bills use the base currency — no rates needed.</p>'}</div>
    <label>Annual-billing discount assumed (%)<input name="annualDiscountPct" type="number" min="0" max="50" step="1" value="${s.annualDiscountPct}"><span class="hint">Only used for the cost-saving estimate.</span></label></div>
    <h2 class="mt18">Reminders</h2>
    <p class="muted small">Sent <b>60, 30 and 10 days before</b> the due date (shorter cycles skip windows that don't fit, e.g. monthly bills get 10 days), <b>on the due date</b>, and <b>every week after</b> while unpaid. Each appears in the bell and, if email is set up, in one digest email.</p>
    <div class="form"><label class="full">Email recipients <span class="muted">(one per line)</span><textarea name="emails" placeholder="finance@hausaly.com">${esc(s.emails.join('\n'))}</textarea></label>
    <label>Send reminders after (hour, 0–23)<input name="reminderHour" type="number" min="0" max="23" value="${s.reminderHour}"></label>
    <label class="check selfend"><input type="checkbox" name="emailEnabled" ${s.emailEnabled ? 'checked' : ''}><span>Send email reminders</span></label></div>
    <p class="note small mt10">${s.emailConfigured ? `Email is connected (${esc(s.smtpHost)}, sending as ${esc(s.mailFrom)}).` : 'Email is <b>not connected</b> yet: set SMTP_HOST, SMTP_USER, SMTP_PASS and MAIL_FROM on the server (see README). In-app reminders work regardless.'}</p>
    <p id="se" class="err" role="alert"></p>
    <div class="actions"><button class="btn primary" type="submit">Save settings</button><button class="btn" type="button" data-act="test-email">Send test email</button><button class="btn" type="button" data-act="run-reminders">Run reminder check now</button></div></form>
  <section class="card sect"><h2>Exports &amp; reports</h2><p class="muted small">Open in Excel or Google Sheets. Payment history can also be filtered and exported from the History page.</p>
    <div class="actions"><a class="btn" href="api/export/payments.csv" download>Payment history</a><a class="btn" href="api/export/bills.csv" download>Bills register &amp; commitments</a><a class="btn" href="api/export/schedule.csv" download>12-month payment schedule</a></div></section>
  <section class="card sect"><h2>Administrators</h2><div id="ul">${users.map(u => `<div class="userline"><span>${esc(u.name)} <span class="muted">· ${esc(u.email)}</span></span>${u.email === state.user.email ? '<span class="muted small">you</span>' : `<button class="btn sm danger" data-act="rm-user" data-id="${u.id}">Remove</button>`}</div>`).join('')}</div>
    <form id="uf" class="form mt12"><label>Name<input name="name" required maxlength="80"></label><label>Email<input name="email" type="email" required></label>
    <label class="full">Temporary password <span class="muted">(min 10 characters)</span><input name="password" type="password" minlength="10" required autocomplete="new-password"></label><div class="full"><button class="btn" type="submit">Add administrator</button> <span id="ue" class="err"></span></div></form></section>
  <form id="pw" class="card sect"><h2>Change my password</h2><div class="form"><label>Current password<input name="currentPassword" type="password" required autocomplete="current-password"></label>
    <label>New password <span class="muted">(min 10)</span><input name="newPassword" type="password" minlength="10" required autocomplete="new-password"></label></div><p id="pe" class="err" role="alert"></p><button class="btn" type="submit">Change password</button></form>
  <p class="muted small">${esc(s.company)} · Bills Tracker build ${esc(s.build)} · Back up by copying the data folder (bills.db and receipts/).</p>`;
  $('#sf').addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target; $('#se').textContent = '';
    const rates = {}; $$('[data-cur]', f).forEach(i => { if (i.value) rates[i.dataset.cur] = i.value; });
    try {
      await api('settings', { method: 'PUT', body: { baseCurrency: f.baseCurrency.value.toUpperCase(), timezone: f.timezone.value, rates, annualDiscountPct: f.annualDiscountPct.value,
        emails: f.emails.value.split(/[\n,;]+/).map(x => x.trim()).filter(Boolean), reminderHour: Number(f.reminderHour.value), emailEnabled: f.emailEnabled.checked } });
      state.base = f.baseCurrency.value.toUpperCase(); toast('Settings saved'); route();
    } catch (err) { $('#se').textContent = err.message; }
  });
  $('#uf').addEventListener('submit', async e => { e.preventDefault(); try { await api('users', { method: 'POST', body: formData(e.target) }); toast('Administrator added'); route(); } catch (err) { $('#ue').textContent = err.message; } });
  $('#pw').addEventListener('submit', async e => {
    e.preventDefault(); try { await api('account/password', { method: 'POST', body: formData(e.target) }); toast('Password changed — please sign in again'); showLogin(); } catch (err) { $('#pe').textContent = err.message; }
  });
}

// ---------- notifications ----------
async function refreshBell() {
  try { const { unread } = await api('notifications'); const b = $('#badge'); b.hidden = !unread; b.textContent = unread > 99 ? '99+' : unread; } catch {}
}
async function toggleNotifs() {
  const p = $('#notifs'); if (!p.hidden) { p.hidden = true; return; }
  const { items, unread } = await api('notifications');
  p.innerHTML = `<header><span>Reminders</span>${unread ? '<button class="btn sm" data-act="read-all">Mark all read</button>' : ''}</header>` +
    (items.length ? items.map(n => `<div class="n-item ${n.level} ${n.readAt ? '' : 'unread'}"><b>${esc(n.title)}</b>${esc(n.body)}<small>${esc(n.createdAt.slice(0, 10))}${n.emailStatus === 'sent' ? ' · emailed' : n.emailStatus === 'failed' ? ' · email failed, will retry' : ''}</small></div>`).join('') : empty('No reminders yet', 'They appear 60, 30 and 10 days before a due date.'));
  p.hidden = false;
}
$('#bell').addEventListener('click', e => { e.stopPropagation(); toggleNotifs(); });
document.addEventListener('click', e => { if (!e.target.closest('.bell-wrap')) $('#notifs').hidden = true; });

// ---------- actions ----------
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-act]'); if (!t) return;
  const id = t.dataset.id, act = t.dataset.act;
  if (act === 'detail' && e.target.closest('button,a')) return;
  e.stopPropagation();
  try {
    if (act === 'pay') { closeDialog(); await payForm(id); }
    else if (act === 'edit') { closeDialog(); await billForm(id); }
    else if (act === 'detail') await billDetail(id);
    else if (act === 'add-bill') await billForm();
    else if (act === 'close') closeDialog();
    else if (act === 'logout') { await api('logout', { method: 'POST' }); state.user = null; state.bills = null; showLogin(); }
    else if (act === 'print') print();
    else if (act === 'read-all') { await api('notifications/read', { method: 'POST' }); $('#notifs').hidden = true; refreshBell(); }
    else if (act === 'delete') { if (confirm('Delete this bill? This only works for bills with no payment history.')) { await api('bills/' + id, { method: 'DELETE' }); closeDialog(); state.bills = null; toast('Bill deleted'); route(); } }
    else if (act === 'rm-user') { if (confirm('Remove this administrator?')) { await api('users/' + id, { method: 'DELETE' }); route(); } }
    else if (act === 'test-email') { t.disabled = true; try { const r = await api('settings/test-email', { method: 'POST' }); toast('Test email sent to ' + r.sentTo.join(', ')); } finally { t.disabled = false; } }
    else if (act === 'run-reminders') {
      t.disabled = true; try { const r = await api('reminders/run', { method: 'POST' }); toast(`${r.created} new reminder${r.created === 1 ? '' : 's'}${r.emailed ? `, ${r.emailed} emailed` : ''}${r.emailError ? ' — email failed: ' + r.emailError : ''}`); refreshBell(); } finally { t.disabled = false; }
    }
  } catch (err) { toast(err.message); }
});

boot();
