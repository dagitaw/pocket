// Pocket — simple monthly money tracker: income, bills, spending. Data and accounts in Supabase (REST, no SDK).
// Two currencies: USD and ETB. Each account has a main currency (detected from location at sign-up) and one
// Birr rate (ETB per 1 USD) used to convert everything into the main currency.
const SB_URL = 'https://caixinoemxmoeudpqsuc.supabase.co';
const SB_KEY = 'sb_publishable_hyYuYBDBDK8AAunk4xRPtA_NlxM-wWK';
const PIE = ['#3a78ff', '#8cc2ff', '#2245b0', '#a5b4fc', '#38bdf8', '#6366f1', '#c7d2fe', '#64748b'];
const DEFAULT_CATS = [['Food', '🍲'], ['Groceries', '🛒'], ['Transport', '🚗'], ['Shopping', '🛍️'], ['Fun', '🎮'], ['Health', '💊'], ['Other', '•']].map(([name, icon]) => ({ name, icon }));

/* ---------- data ---------- */
async function api(path, { method = 'GET', body, prefer = 'return=representation' } = {}) {
  const res = await fetch(`${SB_URL}/rest/v1/${path}`, {
    method, headers: { apikey: SB_KEY, Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json', Prefer: prefer },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(text || res.statusText);
  return text ? JSON.parse(text) : null;
}
const db = {
  list: (t, q = '') => api(`${t}?select=*${q}`),
  insert: (t, row) => api(t, { method: 'POST', body: row }).then(r => (Array.isArray(row) ? r : r[0])),
  update: (t, id, patch) => api(`${t}?id=eq.${id}`, { method: 'PATCH', body: patch }).then(r => r[0]),
  remove: (t, id) => api(`${t}?id=eq.${id}`, { method: 'DELETE', prefer: 'return=minimal' }),
  profile: patch => api(`profiles?user_id=eq.${session.user.id}`, { method: 'PATCH', body: patch, prefer: 'return=minimal' }),
};
async function listAll(t, q) {
  let all = [];
  for (let off = 0; ; off += 1000) {
    const rows = await db.list(t, `${q}&limit=1000&offset=${off}`);
    all = all.concat(rows);
    if (rows.length < 1000) return all;
  }
}

/* ---------- accounts (Supabase Auth over REST) ---------- */
let session = null, refreshing = null;
try { session = JSON.parse(localStorage.getItem('pocket.session')); } catch {}
function saveSession(s) {
  session = s && { access_token: s.access_token, refresh_token: s.refresh_token, user: s.user, expires_at: num(s.expires_at) || Math.floor(Date.now() / 1000) + num(s.expires_in) };
  session ? localStorage.setItem('pocket.session', JSON.stringify(session)) : localStorage.removeItem('pocket.session');
}
async function auth(path, { method = 'POST', body, token: t } = {}) {
  const res = await fetch(`${SB_URL}/auth/v1/${path}`, {
    method, headers: { apikey: SB_KEY, 'Content-Type': 'application/json', ...(t && { Authorization: `Bearer ${t}` }) },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.msg || data.error_description || data.message || 'Something went wrong');
  return data;
}
async function token() {
  if (!session) throw new Error('Signed out');
  if (session.expires_at - 60 < Date.now() / 1000) {
    refreshing ||= auth('token?grant_type=refresh_token', { body: { refresh_token: session.refresh_token } })
      .then(saveSession, e => { if (!(e instanceof TypeError)) { saveSession(null); location.reload(); } throw e; })
      .finally(() => (refreshing = null));
    await refreshing;
  }
  return session.access_token;
}
const backHere = () => `redirect_to=${encodeURIComponent(location.origin)}`;
const friendly = e => (e instanceof TypeError ? "Couldn't reach the server. Check your connection."
  : /invalid login/i.test(e.message) ? 'Wrong email or password.'
  : /not confirmed/i.test(e.message) ? 'Confirm your email first. The link is in your inbox (check spam too).'
  : e.message);
// Links in sign-up and reset emails come back with the session in the URL hash.
async function readAuthRedirect() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.get('error_description')) { history.replaceState(null, '', location.pathname); return { error: h.get('error_description').replace(/\+/g, ' ') }; }
  if (!h.get('access_token')) return {};
  const s = Object.fromEntries(h);
  s.user = await auth('user', { method: 'GET', token: s.access_token });
  saveSession(s);
  history.replaceState(null, '', location.pathname + '#home');
  return { type: h.get('type') };
}

/* ---------- state & helpers ---------- */
const today = () => new Date().toLocaleDateString('en-CA');
const S = { profile: {}, cats: [], recurring: [], done: new Set(), entries: [], month: today().slice(0, 7), view: 'home', tab: 'spend' };
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = v => (Number.isFinite(+v) ? +v : 0);
const fmt = n => Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const SYM = { USD: '$', ETB: 'Br\u00a0' };
const money = (n, cur = main()) => (n < 0 ? '-' : '') + SYM[cur] + fmt(n);
const sum = (list, f) => list.reduce((s, x) => s + f(x), 0);
const addMonth = (ym, d) => { const t = new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + d, 1); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`; };
const monthName = (ym, o = { month: 'long', year: 'numeric' }) => new Date(ym + '-01T00:00').toLocaleDateString('en-US', o);
const daysIn = ym => new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0).getDate();
const dayName = d => new Date(d + 'T00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const byId = (list, id) => list.find(x => x.id === id);
const isThisMonth = () => S.month === today().slice(0, 7);

const main = () => S.profile.main_currency || 'USD';
const other = () => (main() === 'USD' ? 'ETB' : 'USD');
const birr = () => num(S.profile.birr_rate) || 1; // ETB per 1 USD
const conv = (amount, cur, to = main()) => (cur === to ? num(amount) : to === 'USD' ? num(amount) / birr() : num(amount) * birr());

// A monthly item (bill or income) shows from the month it was added; ticking it marks that one month done.
const items = kind => S.recurring.filter(r => r.kind === kind && r.start_month <= S.month).sort((a, b) => a.day - b.day);
const isDone = r => S.done.has(`${r.id}|${S.month}`);
const dueDate = r => `${S.month}-${String(Math.min(r.day, daysIn(S.month))).padStart(2, '0')}`;
const monthEntries = kind => S.entries.filter(e => e.kind === kind && e.date.startsWith(S.month));
function totals() {
  const incomes = items('income'), bills = items('bill'), extra = monthEntries('income'), spends = monthEntries('spend');
  const income = sum(incomes, r => conv(r.amount, r.currency)) + sum(extra, e => conv(e.amount, e.currency));
  const billsTotal = sum(bills, r => conv(r.amount, r.currency));
  const spent = sum(spends, e => conv(e.amount, e.currency));
  return { incomes, bills, extra, spends, income, billsTotal, spent, left: income - billsTotal - spent };
}

let toastT;
function toast(msg, err = false) {
  const t = $('#toast');
  t.textContent = msg; t.className = 'show' + (err ? ' err' : '');
  clearTimeout(toastT); toastT = setTimeout(() => (t.className = ''), 2600);
}
async function run(fn, ok) {
  try { await fn(); if (ok) toast(ok); render(); return true; }
  catch (e) { console.error(e); toast("Couldn't save. Check your connection and try again.", true); return false; }
}

/* ---------- pieces ---------- */
const bar = (pct, cls = '') => `<div class="bar ${cls}"><i style="width:${Math.min(Math.max(pct, 0), 100).toFixed(1)}%"></i></div>`;
const empty = msg => `<div class="empty">${msg}</div>`;
const alt = (amount, cur) => (cur !== main() ? `<small>${money(conv(amount, cur))}</small>` : '');

function tile(r) {
  const done = isDone(r), bill = r.kind === 'bill', late = bill && !done && isThisMonth() && dueDate(r) < today();
  const status = done ? (bill ? 'Paid' : 'Received') : late ? '<span class="out">Overdue</span>' : `${bill ? 'Due' : 'Expected'} ${dayName(dueDate(r))}`;
  return `<div class="tile ${done ? 'done' : ''}">
    <button type="button" class="day" data-act="tick" data-id="${r.id}" aria-pressed="${done}" aria-label="Mark ${esc(r.name)} as ${bill ? 'paid' : 'received'}">${done ? '✓' : +dueDate(r).slice(8)}</button>
    <span class="nm" data-act="edit-item" data-id="${r.id}"><b>${esc(r.name)}</b><small>${status}</small></span>
    <span class="amt ${bill ? '' : 'in'}">${money(num(r.amount), r.currency)}${alt(r.amount, r.currency)}</span></div>`;
}
function line(e) {
  const c = byId(S.cats, e.category_id), inc = e.kind === 'income';
  return `<button type="button" class="line" data-act="edit-entry" data-id="${e.id}"><span class="emoji">${esc(inc ? '+' : c?.icon || '•')}</span>
    <span class="nm"><b>${esc(e.note || c?.name || (inc ? 'Extra income' : 'Spending'))}</b><small>${inc ? 'One-time' : esc(c?.name || 'No category')}, ${dayName(e.date)}</small></span>
    <span class="amt ${inc ? 'in' : ''}">${inc ? '+' : ''}${money(num(e.amount), e.currency)}${alt(e.amount, e.currency)}</span></button>`;
}
function pie(parts, total) {
  const r = 52, C = 2 * Math.PI * r;
  let off = 0;
  return `<svg viewBox="0 0 148 148" role="img" aria-label="Spending by category"><circle r="${r}" cx="74" cy="74" fill="none" stroke="var(--sunk)" stroke-width="20"/>${parts.map((p, i) => {
    const len = (p.value / total) * C;
    const s = `<circle r="${r}" cx="74" cy="74" fill="none" stroke="${PIE[i % PIE.length]}" stroke-width="20" stroke-dasharray="${Math.max(len - (parts.length > 1 ? 2 : 0), 0.01)} ${C}" stroke-dashoffset="${-off}" transform="rotate(-90 74 74)"><title>${esc(p.name)}: ${money(p.value)}</title></circle>`;
    off += len; return s;
  }).join('')}</svg>`;
}

/* ---------- views ---------- */
const V = {};

V.home = () => {
  const t = totals(), budget = num(S.profile.budget), m = monthName(S.month, { month: 'long' });
  const byCat = {};
  for (const e of t.spends) byCat[e.category_id || ''] = (byCat[e.category_id || ''] || 0) + conv(e.amount, e.currency);
  const parts = Object.entries(byCat).map(([id, value]) => ({ name: byId(S.cats, id)?.name || 'No category', icon: byId(S.cats, id)?.icon || '•', value })).sort((a, b) => b.value - a.value);
  const billsLeft = sum(t.bills.filter(r => !isDone(r)), r => conv(r.amount, r.currency));
  const got = sum(t.incomes.filter(isDone), r => conv(r.amount, r.currency)) + sum(t.extra, e => conv(e.amount, e.currency));
  // Split bar: income divided into bills / spent / left (red when spending goes past income).
  const whole = Math.max(t.income, t.billsTotal + t.spent) || 1, w = v => `${(Math.max(v, 0) / whole * 100).toFixed(2)}%`;
  const over = t.billsTotal + t.spent - t.income;
  const col = (key, title, sub, act, body) => `<section class="col ${S.tab === key ? 'on' : ''}">
    <header><div><h2>${title}</h2><small>${sub}</small></div><button type="button" class="add" data-act="${act}" aria-label="Add ${title.toLowerCase()}">+</button></header>${body}</section>`;
  const budgetLine = budget
    ? t.spent > budget ? `<span class="out">${money(t.spent - budget)} over your ${money(budget)} budget</span>` : `${money(budget - t.spent)} left of ${money(budget)}`
    : '<a href="#settings">Set a monthly budget</a>';

  return `<section class="summary">
      <div>
        <p class="label">${t.left >= 0 ? `Left in ${m}` : `Over in ${m}`}</p>
        <div class="huge ${t.left < 0 ? 'neg' : ''}"><small>${SYM[main()].trim()}</small>${fmt(t.left)}</div>
        <p class="alt">About ${money(conv(Math.abs(t.left), main(), other()), other())}</p>
      </div>
      <div>
        <div class="income-line"><span class="quiet">Income</span><b class="num">${money(t.income)}</b></div>
        <div class="flow" role="img" aria-label="Income split into bills, spending and what's left">
          <i class="f-bills" style="width:${w(t.billsTotal)}"></i><i class="f-spent" style="width:${w(t.spent)}"></i>${over > 0 ? `<i class="f-over" style="width:${w(over)}"></i>` : `<i class="f-left" style="width:${w(t.left)}"></i>`}
        </div>
        <div class="keys">
          <div style="--k:var(--deep)"><small>Bills</small><b>${money(t.billsTotal)}</b></div>
          <div style="--k:var(--blue)"><small>Spent</small><b>${money(t.spent)}</b></div>
          <div style="--k:${t.left < 0 ? 'var(--red)' : 'var(--sky)'}"><small>${t.left < 0 ? 'Over' : 'Left'}</small><b>${money(Math.abs(t.left))}</b></div>
        </div>
      </div>
    </section>

    <nav class="mtabs" aria-label="Sections">${[['income', 'Income'], ['bills', 'Bills'], ['spend', 'Spending']].map(([k, l]) => `<button type="button" class="${S.tab === k ? 'on' : ''}" data-act="tab" data-k="${k}">${l}</button>`).join('')}</nav>

    <div class="board">
      ${col('income', 'Income', t.incomes.length || t.extra.length ? `${money(got)} received so far` : 'What you earn', 'add-income',
        t.incomes.length || t.extra.length
          ? `<div class="stack">${t.incomes.map(tile).join('')}</div>${t.extra.length ? `<p class="sublabel">One-time</p>${t.extra.map(line).join('')}` : ''}`
          : empty('Add what you earn every month, like your salary or YouTube payments.'))}
      ${col('bills', 'Bills', t.bills.length ? `${t.bills.filter(isDone).length} of ${t.bills.length} paid${billsLeft ? `, ${money(billsLeft)} to go` : ''}` : 'Paid every month', 'add-bill',
        t.bills.length ? `<div class="stack">${t.bills.map(tile).join('')}</div>` : empty('Add the things you pay every month, like rent, phone or subscriptions.'))}
      ${col('spend', 'Spending', t.spends.length ? `${t.spends.length} purchase${t.spends.length > 1 ? 's' : ''}` : 'Everyday purchases', 'add-spend', `
        <div class="ring">${pie(parts, t.spent || 1)}<div><b class="num">${money(t.spent)}</b><small>${budgetLine}</small>${budget ? bar(t.spent / budget * 100, t.spent > budget ? 'over' : t.spent > budget * .85 ? 'warn' : '') : ''}</div></div>
        ${parts.length ? `<ul class="cats">${parts.map((p, i) => `<li><span>${esc(p.icon)} ${esc(p.name)}</span><b class="num">${money(p.value)}</b><div class="bar"><i style="width:${(p.value / t.spent * 100).toFixed(1)}%;background:${PIE[i % PIE.length]}"></i></div></li>`).join('')}</ul>` : ''}
        ${t.spends.map(line).join('') || empty('Nothing spent yet. Use the bar at the bottom to add something.')}`)}
    </div>

    <form class="quick" id="quick" autocomplete="off">
      <input name="amount" type="number" step="any" min="0" required inputmode="decimal" placeholder="Amount" aria-label="Amount spent">
      <select name="currency" aria-label="Currency">${[main(), other()].map(c => `<option>${c}</option>`).join('')}</select>
      <select name="category_id" aria-label="Category">${S.cats.map(c => `<option value="${c.id}" ${c.id === S.lastCat ? 'selected' : ''}>${esc(c.icon)} ${esc(c.name)}</option>`).join('')}<option value="">No category</option></select>
      <button class="btn solid">Add</button>
    </form>`;
};

V.settings = () => {
  return `<h2 class="sec">Money</h2>
    <div class="group">
      <div class="row"><span class="main"><b>Main currency</b><small>Totals are shown in this</small></span>
        <select style="max-width:110px" data-setting="main_currency" aria-label="Main currency">${['USD', 'ETB'].map(c => `<option ${c === main() ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
      <div class="row"><span class="main"><b>Birr rate</b><small>How many Birr for $1</small></span>
        <input style="max-width:110px" type="number" min="0" step="any" inputmode="decimal" value="${num(S.profile.birr_rate) || ''}" data-setting="birr_rate" aria-label="Birr per dollar"></div>
      <div class="row"><span class="main"><b>Monthly spending budget</b><small>In ${main()}, not counting bills</small></span>
        <input style="max-width:110px" type="number" min="0" step="any" inputmode="decimal" value="${num(S.profile.budget) || ''}" placeholder="None" data-setting="budget" aria-label="Monthly spending budget"></div>
    </div>

    <h2 class="sec">Spending categories <button type="button" data-act="edit-cat">Add category</button></h2>
    <div class="group">${S.cats.map(c => `<button type="button" class="row" data-act="edit-cat" data-id="${c.id}"><span class="emoji">${esc(c.icon)}</span><span class="main"><b>${esc(c.name)}</b></span></button>`).join('') || empty('No categories yet.')}</div>

    <h2 class="sec">Account</h2>
    <div class="group">
      <div class="row"><span class="main"><b>${esc(session.user.email)}</b><small>Signed in</small></span><button type="button" class="btn small" data-act="sign-out">Sign out</button></div>
      <div class="row"><span class="main"><b>Password</b></span><button type="button" class="btn small" data-act="change-pw">Change</button></div>
    </div>
    <p class="center" style="padding:28px 0"><a class="btn solid" href="#home">Done</a></p>`;
};

/* ---------- forms ---------- */
const dlg = $('#modal'), form = $('#modal-form');
let onSave = null, onDelete = null;
function openForm(html, save, del, saveLabel = 'Save') {
  form.innerHTML = `${html}<div class="actions">${del ? '<button type="button" class="btn danger" data-act="del">Delete</button>' : ''}<button type="button" class="btn" data-act="close">Cancel</button><button class="btn solid">${saveLabel}</button></div>`;
  onSave = save; onDelete = del; form.oninput = null; dlg.showModal();
  form.querySelector('input[name=amount], input[name=name], input[type=password]')?.focus();
}
form.addEventListener('submit', async e => {
  e.preventDefault();
  const btn = form.querySelector('.solid'); btn.disabled = true;
  if (await run(() => onSave(Object.fromEntries(new FormData(form))), 'Saved')) dlg.close();
  btn.disabled = false;
});
const seg = (name, opts, sel) => `<div class="seg">${opts.map(([v, l]) => `<input type="radio" name="${name}" id="${name}-${v}" value="${v}" ${v === sel ? 'checked' : ''}><label for="${name}-${v}">${l}</label>`).join('')}</div>`;
const amountField = (amount, cur) => `<div class="amount"><input name="amount" type="number" step="any" min="0" required inputmode="decimal" placeholder="0" value="${amount ?? ''}" aria-label="Amount">
  <select name="currency" aria-label="Currency">${[main(), other()].map(c => `<option ${c === (cur || main()) ? 'selected' : ''}>${c}</option>`).join('')}</select></div>`;
const replace = (list, row) => (list.some(x => x.id === row.id) ? list.map(x => (x.id === row.id ? row : x)) : [...list, row]);

// Monthly bill or income
function itemForm(kind, r = {}) {
  const bill = kind === 'bill';
  openForm(`<h3>${r.id ? 'Edit' : 'Add'} ${bill ? 'monthly bill' : 'monthly income'}</h3>
    <label>Name<input name="name" required maxlength="60" value="${esc(r.name || '')}" placeholder="${bill ? 'Rent, phone, Netflix…' : 'Salary, YouTube…'}"></label>
    ${amountField(r.amount, r.currency)}
    <label>${bill ? 'Due on day' : 'Usually comes on day'}<input name="day" type="number" min="1" max="31" required value="${r.day ?? 1}"></label>
    ${r.id ? '' : `<p class="hint">Shows up every month from ${monthName(S.month)}. Tick it when it's ${bill ? 'paid' : 'received'}.</p>`}`,
    async fd => {
      const row = { name: fd.name.trim(), amount: num(fd.amount), currency: fd.currency, day: num(fd.day) };
      const saved = r.id ? await db.update('recurring', r.id, row) : await db.insert('recurring', { ...row, kind, start_month: S.month });
      S.recurring = replace(S.recurring, saved);
    },
    r.id && (async () => { await db.remove('recurring', r.id); S.recurring = S.recurring.filter(x => x.id !== r.id); }));
}
// One-time spending or income
function entryForm(kind, e = {}) {
  const spend = kind === 'spend';
  openForm(`<h3>${e.id ? 'Edit' : 'Add'} ${spend ? 'spending' : 'one-time income'}</h3>
    ${amountField(e.amount, e.currency)}
    ${spend ? `<div class="chips" role="radiogroup" aria-label="Category">${S.cats.map(c => `<input type="radio" name="category_id" id="c-${c.id}" value="${c.id}" ${c.id === e.category_id ? 'checked' : ''}><label for="c-${c.id}">${esc(c.icon)} ${esc(c.name)}</label>`).join('')}</div>` : ''}
    <div class="pair"><label>Date<input name="date" type="date" required value="${e.date || (isThisMonth() ? today() : S.month + '-01')}"></label>
      <label>Note<input name="note" maxlength="120" value="${esc(e.note || '')}" placeholder="${spend ? 'Optional' : 'Gift, refund…'}"></label></div>`,
    async fd => {
      const row = { kind, amount: num(fd.amount), currency: fd.currency, date: fd.date, note: fd.note.trim(), category_id: fd.category_id || null };
      const saved = e.id ? await db.update('entries', e.id, row) : await db.insert('entries', row);
      S.entries = replace(S.entries, saved).sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at));
    },
    e.id && (async () => { await db.remove('entries', e.id); S.entries = S.entries.filter(x => x.id !== e.id); }));
}
function incomeChoice() {
  form.innerHTML = `<h3>Add income</h3>
    <button type="button" class="choice" data-act="income-monthly"><b>Every month</b><small>Regular pay, like a salary or YouTube payments</small></button>
    <button type="button" class="choice" data-act="income-once"><b>Just once</b><small>Extras, like a gift or a refund</small></button>
    <div class="actions"><button type="button" class="btn" data-act="close">Cancel</button></div>`;
  form.oninput = null; dlg.showModal();
}
const catForm = (c = {}) => openForm(`<h3>${c.id ? 'Edit' : 'New'} category</h3>
    <div class="amount" style="grid-template-columns:72px 1fr"><input name="icon" maxlength="4" value="${esc(c.icon || '•')}" aria-label="Emoji" style="text-align:center;font-size:22px"><input name="name" required maxlength="30" value="${esc(c.name || '')}" placeholder="Name" aria-label="Name"></div>`,
  async fd => {
    const row = { name: fd.name.trim(), icon: fd.icon.trim() || '•' };
    S.cats = replace(S.cats, c.id ? await db.update('categories', c.id, row) : await db.insert('categories', row));
  },
  c.id && (async () => { await db.remove('categories', c.id); S.cats = S.cats.filter(x => x.id !== c.id); S.entries.forEach(e => e.category_id === c.id && (e.category_id = null)); }));

/* ---------- actions ---------- */
const actions = {
  month: el => { S.month = +el.dataset.d ? addMonth(S.month, +el.dataset.d) : today().slice(0, 7); render(); },
  close: () => dlg.close(),
  del: async () => { if (onDelete && confirm('Delete this? This can’t be undone.') && await run(onDelete, 'Deleted')) dlg.close(); },
  'add-spend': () => entryForm('spend'),
  tab: el => { S.tab = el.dataset.k; render(); },
  'add-income': incomeChoice,
  'income-monthly': () => { dlg.close(); itemForm('income'); },
  'income-once': () => { dlg.close(); entryForm('income'); },
  'add-bill': () => itemForm('bill'),
  'edit-item': el => { const r = byId(S.recurring, el.dataset.id); itemForm(r.kind, r); },
  'edit-entry': el => { const e = byId(S.entries, el.dataset.id); entryForm(e.kind, e); },
  'edit-cat': el => catForm(byId(S.cats, el.dataset.id)),
  tick: el => {
    const r = byId(S.recurring, el.dataset.id), key = `${r.id}|${S.month}`;
    if (isDone(r)) return run(async () => { await api(`recurring_done?recurring_id=eq.${r.id}&month=eq.${S.month}`, { method: 'DELETE', prefer: 'return=minimal' }); S.done.delete(key); });
    return run(async () => { await api('recurring_done', { method: 'POST', body: { recurring_id: r.id, month: S.month }, prefer: 'return=minimal' }); S.done.add(key); },
      r.kind === 'bill' ? `${r.name} paid` : `${r.name} received`);
  },
  'sign-out': async () => {
    try { await auth('logout', { token: session.access_token }); } catch {}
    saveSession(null); history.replaceState(null, '', location.pathname); location.reload();
  },
  'change-pw': () => openForm(`<h3>Change password</h3><label>New password<input name="password" type="password" minlength="6" autocomplete="new-password" required></label>`,
    async fd => { await auth('user', { method: 'PUT', body: { password: fd.password }, token: await token() }); }, null, 'Change password'),
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || !actions[el.dataset.act]) return;
  if (el.type === 'checkbox') e.preventDefault();
  actions[el.dataset.act](el);
});
document.addEventListener('submit', async e => {
  if (e.target.id !== 'quick') return;
  e.preventDefault();
  const fd = Object.fromEntries(new FormData(e.target)), c = byId(S.cats, fd.category_id);
  S.lastCat = fd.category_id;
  const row = { kind: 'spend', amount: num(fd.amount), currency: fd.currency, category_id: fd.category_id || null, date: isThisMonth() ? today() : S.month + '-01', note: '' };
  await run(async () => { S.entries = [await db.insert('entries', row), ...S.entries]; S.tab = 'spend'; }, `Added ${money(row.amount, row.currency)}${c ? ` for ${c.name}` : ''}`);
  $('#quick input[name=amount]')?.focus();
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.setting) {
    const k = el.dataset.setting, patch = { [k]: k === 'main_currency' ? el.value : el.value === '' ? null : num(el.value) };
    if (k === 'birr_rate' && !num(el.value)) { toast('Enter how many Birr you get for $1', true); return render(); }
    // The budget is kept in the main currency, so convert it when the main currency changes.
    if (k === 'main_currency' && num(S.profile.budget)) patch.budget = Math.round(conv(S.profile.budget, main(), el.value) * 100) / 100;
    run(async () => { await db.profile(patch); Object.assign(S.profile, patch); }, 'Saved');
  }
});

/* ---------- sign in ---------- */
function authView(mode = 'in', msg = '', isError = false) {
  document.body.classList.add('signed-out');
  const [title, button] = { in: ['Sign in', 'Sign in'], up: ['Create your account', 'Create account'], reset: ['Reset your password', 'Send reset link'], newpw: ['Choose a new password', 'Save password'] }[mode];
  $('#view').innerHTML = `<form class="auth" id="auth-form" data-mode="${mode}">
    <h1>${title}</h1>
    ${mode === 'up' ? '<p class="quiet">Track your monthly income, bills and spending.</p>' : ''}
    ${mode === 'reset' ? "<p class=\"quiet\">We'll email you a link to choose a new password.</p>" : ''}
    ${mode !== 'newpw' ? '<label>Email<input name="email" type="email" autocomplete="email" required></label>' : ''}
    ${mode !== 'reset' ? `<label>Password<input name="password" type="password" minlength="6" autocomplete="${mode === 'in' ? 'current-password' : 'new-password'}" required></label>` : ''}
    <p class="msg ${isError ? 'out' : ''}" role="alert">${esc(msg)}</p>
    <button class="btn solid">${button}</button>
    <div class="switch">${mode === 'in' ? '<button type="button" data-auth="reset">Forgot password?</button><button type="button" data-auth="up">Create an account</button>'
      : mode === 'newpw' ? '' : '<button type="button" data-auth="in">Back to sign in</button>'}</div>
  </form>`;
  $('#auth-form input')?.focus();
}
document.addEventListener('click', e => { const b = e.target.closest('[data-auth]'); if (b) authView(b.dataset.auth); });
document.addEventListener('submit', async e => {
  if (e.target.id !== 'auth-form') return;
  e.preventDefault();
  const f = e.target, mode = f.dataset.mode, d = Object.fromEntries(new FormData(f)), btn = f.querySelector('.solid');
  btn.disabled = true;
  try {
    if (mode === 'in') { saveSession(await auth('token?grant_type=password', { body: d })); return enter(); }
    if (mode === 'up') {
      const r = await auth(`signup?${backHere()}`, { body: d });
      if (r.access_token) { saveSession(r); return enter(); }
      return authView('in', `Almost done. Open the link we sent to ${d.email}, then sign in here.`);
    }
    if (mode === 'reset') { await auth(`recover?${backHere()}`, { body: d }); return authView('in', `If ${d.email} has an account, a reset link is on its way.`); }
    if (mode === 'newpw') { await auth('user', { method: 'PUT', body: { password: d.password }, token: await token() }); toast('Password changed'); return enter(); }
  } catch (err) { const m = f.querySelector('.msg'); m.textContent = friendly(err); m.classList.add('out'); }
  btn.disabled = false;
});

/* ---------- start ---------- */
// New accounts: main currency from location (Ethiopia → Birr, anywhere else → dollars), Birr rate from the live rate.
async function newProfile() {
  const get = url => fetch(url).then(r => r.json()).catch(() => ({}));
  const [where, fx] = await Promise.all([get('https://ipapi.co/json/'), get('https://open.er-api.com/v6/latest/USD')]);
  return db.insert('profiles', { main_currency: where.country_code === 'ET' ? 'ETB' : 'USD', birr_rate: Math.round(num(fx.rates?.ETB) * 100) / 100 || 155 });
}
async function load() {
  let [profile] = await db.list('profiles');
  const isNew = !profile;
  if (isNew) profile = await newProfile();
  let [cats, recurring, done, entries] = await Promise.all([
    db.list('categories', '&order=name'), db.list('recurring', '&order=day'), listAll('recurring_done', '&select=recurring_id,month'),
    listAll('entries', '&order=date.desc,created_at.desc'),
  ]);
  if (isNew && !cats.length) cats = await db.insert('categories', DEFAULT_CATS);
  Object.assign(S, { profile, cats, recurring, entries, done: new Set(done.map(d => `${d.recurring_id}|${d.month}`)) });
}
function render() {
  document.body.classList.toggle('on-settings', S.view === 'settings');
  $('#month-label').textContent = monthName(S.month, S.month.slice(0, 4) === today().slice(0, 4) ? { month: 'long' } : undefined);
  $('#view').innerHTML = V[S.view]();
}
const viewFromHash = () => (location.hash === '#settings' ? 'settings' : 'home');
window.addEventListener('hashchange', () => { if (!session || document.body.classList.contains('signed-out')) return; S.view = viewFromHash(); render(); scrollTo(0, 0); });
async function enter() {
  document.body.classList.remove('signed-out');
  S.view = viewFromHash();
  $('#view').innerHTML = '<p class="quiet center">Loading…</p>';
  try { await load(); render(); }
  catch (e) {
    console.error(e);
    if (!session) return authView('in');
    $('#view').innerHTML = `<div class="empty">Couldn't load your data. Check your connection.<br><button class="btn small" onclick="location.reload()">Try again</button></div>`;
  }
}
async function start() {
  const r = await readAuthRedirect().catch(e => ({ error: friendly(e) }));
  if (r.type === 'recovery') return authView('newpw');
  if (!session) return authView('in', r.error || '', !!r.error);
  enter();
}
start();
