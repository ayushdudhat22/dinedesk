(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  const hhmm = (d) => new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  const dt = (d) => new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  const mins = (d) => Math.max(0, Math.floor((Date.now() - new Date(d)) / 60000));
  const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} }, del: (k) => { try { localStorage.removeItem(k); } catch {} } };

  const S = { token: store.get('dd_token'), user: JSON.parse(store.get('dd_user') || 'null'), config: { name: 'DineDesk', gst: 5 }, es: null, live: false, refresh: null };

  async function api(path, opts = {}) {
    const res = await fetch('/api' + path, {
      method: opts.method || 'GET',
      headers: { 'Content-Type': 'application/json', ...(S.token ? { Authorization: 'Bearer ' + S.token } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && S.token) { logout(); throw new Error(data.error || 'Please login again'); }
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  }
  const act = async (fn, okMsg) => { try { const r = await fn(); if (okMsg) toast(okMsg); return r; } catch (e) { toast(e.message, true); return null; } };

  function toast(msg, bad) {
    const t = document.createElement('div');
    t.className = 'toast' + (bad ? ' bad' : ''); t.textContent = msg;
    $('#toasts').append(t); setTimeout(() => t.remove(), 3200);
  }

  function modal(title, bodyHtml, onSubmit, submitLabel = 'Save') {
    const root = $('#modal-root');
    root.innerHTML = `<div class="overlay"><form class="modal"><h2>${esc(title)}</h2>${bodyHtml}
      <div class="actions"><button type="button" class="btn" data-x>Cancel</button><button class="btn primary">${esc(submitLabel)}</button></div></form></div>`;
    const close = () => (root.innerHTML = '');
    $('[data-x]', root).onclick = close;
    $('.overlay', root).addEventListener('mousedown', e => { if (e.target.classList.contains('overlay')) close(); });
    const f = $('form', root);
    const first = $('input,select', f); if (first) first.focus();
    f.onsubmit = async (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(f).entries());
      $$('input[type=checkbox]', f).forEach(c => (data[c.name] = c.checked));
      const ok = await onSubmit(data);
      if (ok !== false) close();
    };
  }
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  const NAV = [
    ['#/dashboard', 'Dashboard', ['admin']],
    ['#/floor', 'Floor', ['admin', 'waiter']],
    ['#/kitchen', 'Kitchen', ['admin', 'chef', 'waiter']],
    ['#/menu', 'Menu', ['admin', 'chef']],
    ['#/reservations', 'Reservations', ['admin', 'waiter']],
    ['#/inventory', 'Inventory', ['admin', 'chef']],
    ['#/staff', 'Staff', ['admin']],
  ];
  const home = () => (S.user.role === 'admin' ? '#/dashboard' : S.user.role === 'chef' ? '#/kitchen' : '#/floor');

  function logout() {
    store.del('dd_token'); store.del('dd_user'); S.token = null; S.user = null;
    if (S.es) S.es.close(); S.es = null; location.hash = '#/login'; route();
  }

  function connectEvents() {
    if (S.es) S.es.close();
    S.es = new EventSource('/api/events?token=' + encodeURIComponent(S.token));
    S.es.onopen = () => { S.live = true; setLive(); };
    S.es.onerror = () => { S.live = false; setLive(); };
    const ping = () => S.refresh && S.refresh();
    S.es.addEventListener('tables', ping); S.es.addEventListener('kitchen', ping);
  }
  const setLive = () => { const d = $('#live'); if (d) d.className = 'live' + (S.live ? '' : ' off'); };

  function shell(active, inner) {
    const links = NAV.filter(n => n[2].includes(S.user.role)).map(n => `<a href="${n[0]}" class="${n[0] === active ? 'on' : ''}">${n[1]}</a>`).join('');
    $('#app').innerHTML = `<header class="topbar"><div class="brand"><i></i>${esc(S.config.name)}</div><nav class="nav">${links}</nav>
      <div class="who"><span id="live" class="live ${S.live ? '' : 'off'}" title="Live updates"></span><div><b>${esc(S.user.name)}</b><span class="muted">${esc(S.user.role)}</span></div>
      <button class="btn sm" id="logout">Logout</button></div></header><main id="view"></main>`;
    $('#logout').onclick = logout;
    return $('#view');
  }

  async function route() {
    S.refresh = null;
    const [, page, arg] = (location.hash || '').split('/');
    if (!S.token || !S.user) return loginView();
    if (!page || page === 'login') { location.hash = home(); return; }
    const views = { dashboard, floor, pos, kitchen, menu, reservations, inventory, staff };
    const allowed = NAV.find(n => n[0] === '#/' + page);
    if (page !== 'pos' && (!views[page] || (allowed && !allowed[2].includes(S.user.role)))) { location.hash = home(); return; }
    if (page === 'pos' && S.user.role === 'chef') { location.hash = home(); return; }
    if (!S.es) connectEvents();
    try { await views[page](arg); } catch (e) { toast(e.message, true); }
  }

  function loginView() {
    $('#app').innerHTML = `<div class="login"><section class="login-art"><div class="brand" style="color:#f5efe3"><i></i>${esc(S.config.name)}</div>
      <div><h1>Every table, every order, one calm screen.</h1><p>Floor plan, kitchen display, billing and stock — built for the pace of a real dinner rush.</p></div>
      <small style="opacity:.6">Tables · POS · KDS · Reservations · Inventory</small></section>
      <section class="login-form"><form id="lf"><h2>Welcome back</h2><p class="muted" style="margin:0 0 22px">Sign in to start your shift.</p>
      <div class="field"><label>Username</label><input name="username" autocomplete="username" required></div>
      <div class="field"><label>Password</label><input name="password" type="password" autocomplete="current-password" required></div>
      <div class="err" id="lerr"></div><button class="btn primary block">Sign in</button>
      <div class="demo">Demo logins: <button type="button" data-u="admin:admin123">admin</button><button type="button" data-u="waiter:waiter123">waiter</button><button type="button" data-u="chef:chef123">chef</button></div></form></section></div>`;
    $$('.demo button').forEach(b => b.onclick = () => { const [u, p] = b.dataset.u.split(':'); $('[name=username]').value = u; $('[name=password]').value = p; });
    $('#lf').onsubmit = async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      try {
        const r = await api('/auth/login', { method: 'POST', body: f });
        S.token = r.token; S.user = r.user; store.set('dd_token', r.token); store.set('dd_user', JSON.stringify(r.user));
        location.hash = home(); route();
      } catch (err) { $('#lerr').textContent = err.message; }
    };
  }

  async function dashboard() {
    const v = shell('#/dashboard', '');
    v.innerHTML = '<p class="muted">Loading…</p>';
    const load = async () => {
      const d = await api('/reports/summary');
      const maxRev = Math.max(1, ...d.days.map(x => x.revenue));
      const maxQty = Math.max(1, ...d.topItems.map(x => x.qty));
      const payTotal = d.payments.reduce((s, p) => s + p.total, 0) || 1;
      const t = d.tables; const totalTables = (t.free || 0) + (t.occupied || 0) + (t.reserved || 0);
      v.innerHTML = `<div class="page-head"><div><h1>Today at a glance</h1><p>${new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</p></div></div>
      <div class="grid g4" style="margin-bottom:18px">
        <div class="card kpi"><small>Revenue today</small><b>${money(d.today.revenue)}</b><span>${d.today.orders} bills paid</span></div>
        <div class="card kpi"><small>Average bill</small><b>${money(d.today.avgBill)}</b><span>${d.today.guests} guests served</span></div>
        <div class="card kpi"><small>Running orders</small><b>${d.openOrders}</b><span>on the floor right now</span></div>
        <div class="card kpi"><small>Tables busy</small><b>${t.occupied || 0}/${totalTables}</b><span>${t.reserved || 0} reserved · ${t.free || 0} free</span></div>
      </div>
      <div class="grid" style="grid-template-columns:2fr 1fr;margin-bottom:18px">
        <div class="card"><h3>Revenue · last 7 days</h3><div class="bars">${d.days.map((x, i) => `<div class="bar ${i === 6 ? 'today' : ''}"><em>${x.revenue ? Math.round(x.revenue / 100) / 10 + 'k' : ''}</em><div style="height:${(x.revenue / maxRev) * 100}%"></div>${new Date(x.date).toLocaleDateString('en-IN', { weekday: 'short' })}</div>`).join('')}</div></div>
        <div class="card"><h3>How guests paid</h3>${d.payments.length ? d.payments.map(p => `<div class="hbar"><div class="top"><span style="text-transform:capitalize">${esc(p._id)}</span><b>${money(p.total)}</b></div><div class="track"><div class="fill" style="width:${p.total / payTotal * 100}%;background:var(--green)"></div></div></div>`).join('') : '<div class="empty">No payments yet</div>'}</div>
      </div>
      <div class="grid g3">
        <div class="card"><h3>Best sellers (7 days)</h3>${d.topItems.map(i => `<div class="hbar"><div class="top"><span>${esc(i._id)}</span><b>${i.qty} sold</b></div><div class="track"><div class="fill" style="width:${i.qty / maxQty * 100}%"></div></div></div>`).join('') || '<div class="empty">No data yet</div>'}</div>
        <div class="card"><h3>Running low</h3>${d.lowStock.map(i => `<div class="list-line"><span>${esc(i.name)}</span><span class="pill new">${i.stock} ${esc(i.unit)} left</span></div>`).join('') || '<div class="empty">Stock looks healthy 👍</div>'}</div>
        <div class="card"><h3>Next reservations</h3>${d.upcoming.map(r => `<div class="list-line"><span><b>${esc(r.guestName)}</b><br><small class="muted">${r.guests} guests${r.table ? ' · T' + r.table.number : ''}</small></span><span class="muted">${dt(r.time)}</span></div>`).join('') || '<div class="empty">Nothing booked</div>'}</div>
      </div>`;
    };
    await load(); S.refresh = load;
  }

  async function floor() {
    const v = shell('#/floor', '');
    const load = async () => {
      const tables = await api('/tables');
      const zones = [...new Set(tables.map(t => t.zone))];
      const label = { free: 'Free', occupied: 'Occupied', reserved: 'Reserved' };
      v.innerHTML = `<div class="page-head"><div><h1>Floor</h1><p>Tap a table to open it or continue its order.</p></div>
        <div class="legend"><span><i style="background:var(--free)"></i>Free</span><span><i style="background:var(--busy)"></i>Occupied</span><span><i style="background:var(--held)"></i>Reserved</span></div></div>
        ${zones.map(z => `<section class="zone"><h3>${esc(z)}</h3><div class="tables">${tables.filter(t => t.zone === z).map(t => `
          <button class="tbl ${t.status}" data-id="${t._id}" data-status="${t.status}" data-n="${t.number}" data-order="${t.currentOrder?._id || ''}">
            <div class="n">${t.number}</div>
            <div class="meta"><span>${t.seats} seats<br>${label[t.status]}</span>${t.currentOrder ? `<span class="amt">${money(t.currentOrder.total)}<br><small class="muted">${mins(t.currentOrder.createdAt)} min</small></span>` : ''}</div>
          </button>`).join('')}</div></section>`).join('') || '<div class="empty">No tables yet. Add some from the Staff/Setup screen.</div>'}`;
      $$('.tbl', v).forEach(b => b.onclick = () => {
        if (b.dataset.status === 'occupied') return (location.hash = '#/pos/' + b.dataset.id);
        modal(`Open table ${b.dataset.n}`, `<div class="field"><label>Number of guests</label><input name="guests" type="number" min="1" value="2" required></div>
          ${b.dataset.status === 'reserved' ? '<p class="muted">This table is marked reserved. Opening it will seat the guests now.</p>' : ''}`,
          async (f) => { const o = await act(() => api('/orders', { method: 'POST', body: { table: b.dataset.id, guests: f.guests } })); if (!o) return false; location.hash = '#/pos/' + b.dataset.id; }, 'Open table');
      });
    };
    await load(); S.refresh = load;
  }

  async function pos(tableId) {
    const v = shell('#/floor', '');
    const [menu, tables] = await Promise.all([api('/menu'), api('/tables')]);
    const table = tables.find(t => t._id === tableId);
    if (!table || !table.currentOrder) { toast('This table has no running order', true); location.hash = '#/floor'; return; }
    const cats = [...new Set(menu.map(m => m.category))];
    let cat = cats[0], q = '', order = null; const draft = new Map();

    const loadOrder = async () => { order = await api('/orders/' + table.currentOrder._id); };
    const draftTotal = () => [...draft.values()].reduce((s, d) => s + d.item.price * d.qty, 0);

    function draw() {
      const shown = menu.filter(m => (q ? m.name.toLowerCase().includes(q.toLowerCase()) : m.category === cat));
      const sent = order.items;
      v.innerHTML = `<div class="page-head"><div><h1>Table ${table.number}</h1><p>${table.seats} seats · ${esc(table.zone)}</p></div><a class="btn" href="#/floor">← Back to floor</a></div>
      <div class="pos"><section>
        <div class="field"><input id="q" placeholder="Search dishes…" value="${esc(q)}"></div>
        <div class="cats">${cats.map(c => `<button class="chip ${!q && c === cat ? 'on' : ''}" data-c="${esc(c)}">${esc(c)}</button>`).join('')}</div>
        <div class="menu-grid">${shown.map(m => `<button class="dish" data-id="${m._id}" ${m.available ? '' : 'disabled'}>
          <b><span class="vegdot ${m.veg ? '' : 'nv'}"></span>${esc(m.name)}</b><span>${m.available ? money(m.price) : 'Sold out'}</span></button>`).join('') || '<div class="empty">No dishes found</div>'}</div>
      </section>
      <aside class="card ticket"><h2>Order #${order.number}</h2><div class="sub">${order.guests} guests · opened ${hhmm(order.createdAt)}</div>
        ${sent.length ? `<div class="sect">With the kitchen</div>${sent.map(l => `<div class="line"><div><b>${l.qty}×</b> ${esc(l.name)}${l.note ? `<br><small class="muted">${esc(l.note)}</small>` : ''}</div>
          <div><span class="pill ${l.status}">${l.status}</span>${l.status === 'new' ? ` <button class="btn sm warn" data-rm="${l._id}" title="Remove">✕</button>` : ''}</div></div>`).join('')}` : ''}
        ${draft.size ? `<div class="sect">New items (not sent)</div>${[...draft.values()].map(d => `<div class="line"><div class="q"><b>${esc(d.item.name)}</b></div>
          <div class="qty"><button data-dec="${d.item._id}">−</button><span>${d.qty}</span><button data-inc="${d.item._id}">+</button></div>
          <input data-note="${d.item._id}" placeholder="Note (less spicy, no onion…)" value="${esc(d.note)}"></div>`).join('')}
          <button class="btn primary block" id="send" style="margin-top:12px">Send to kitchen · ${money(draftTotal())}</button>` : ''}
        <div class="sect">Bill</div>
        <div class="totals"><div><span>Subtotal</span><span>${money(order.subtotal)}</span></div>
          <div><span>Discount ${order.discountPercent ? `(${order.discountPercent}%)` : ''} ${S.user.role === 'admin' ? '<a href="#" id="disc">change</a>' : ''}</span><span>−${money(order.discount)}</span></div>
          <div><span>GST ${S.config.gst}%</span><span>${money(order.tax)}</span></div><div class="grand"><span>Total</span><span>${money(order.total)}</span></div></div>
        <div class="pay"><button class="btn primary" data-pay="cash">Cash</button><button class="btn primary" data-pay="upi">UPI</button><button class="btn primary" data-pay="card">Card</button></div>
        <div style="display:flex;gap:8px;margin-top:8px"><button class="btn sm block" id="print">Print bill</button>${S.user.role === 'admin' ? '<button class="btn sm warn block" id="cancel">Cancel order</button>' : ''}</div>
      </aside></div>`;

      $('#q').oninput = (e) => { q = e.target.value; const pos = e.target.selectionStart; draw(); const n = $('#q'); n.focus(); n.setSelectionRange(pos, pos); };
      $$('.chip', v).forEach(c => c.onclick = () => { q = ''; cat = c.dataset.c; draw(); });
      $$('.dish', v).forEach(d => d.onclick = () => { const item = menu.find(m => m._id === d.dataset.id); const e = draft.get(item._id); e ? e.qty++ : draft.set(item._id, { item, qty: 1, note: '' }); draw(); });
      $$('[data-inc]', v).forEach(b => b.onclick = () => { draft.get(b.dataset.inc).qty++; draw(); });
      $$('[data-dec]', v).forEach(b => b.onclick = () => { const e = draft.get(b.dataset.dec); if (--e.qty <= 0) draft.delete(b.dataset.dec); draw(); });
      $$('[data-note]', v).forEach(i => i.oninput = () => (draft.get(i.dataset.note).note = i.value));
      $$('[data-rm]', v).forEach(b => b.onclick = async () => { if (await act(() => api(`/orders/${order._id}/items/${b.dataset.rm}`, { method: 'DELETE' }))) { await loadOrder(); draw(); } });
      const send = $('#send');
      if (send) send.onclick = async () => {
        send.disabled = true;
        const items = [...draft.values()].map(d => ({ menuItem: d.item._id, qty: d.qty, note: d.note }));
        const r = await act(() => api(`/orders/${order._id}/items`, { method: 'POST', body: { items } }), 'Sent to kitchen');
        if (r) { draft.clear(); order = r; } draw();
      };
      $$('[data-pay]', v).forEach(b => b.onclick = async () => {
        if (draft.size) return toast('Send or remove the unsent items first', true);
        if (!confirm(`Take ${money(order.total)} by ${b.dataset.pay.toUpperCase()} and close the table?`)) return;
        const r = await act(() => api(`/orders/${order._id}/pay`, { method: 'POST', body: { method: b.dataset.pay } }), 'Payment received. Table is free again.');
        if (r) { printBill(r); location.hash = '#/floor'; }
      });
      $('#print').onclick = () => printBill(order);
      const disc = $('#disc'); if (disc) disc.onclick = (e) => { e.preventDefault(); const p = prompt('Discount % (0-100)', order.discountPercent); if (p === null) return; act(async () => { order = await api(`/orders/${order._id}/discount`, { method: 'PATCH', body: { percent: p } }); draw(); }); };
      const cn = $('#cancel'); if (cn) cn.onclick = async () => { if (confirm('Cancel this whole order?') && await act(() => api(`/orders/${order._id}/cancel`, { method: 'POST' }), 'Order cancelled')) location.hash = '#/floor'; };
    }
    await loadOrder(); draw();
    S.refresh = async () => { if (document.activeElement && document.activeElement.id === 'q') return; await loadOrder(); draw(); };
  }

  function printBill(o) {
    $('#print-area').innerHTML = `<h2>${esc(S.config.name)}</h2><div class="c">Table ${o.tableNumber} · Bill #${o.number}<br>${dt(o.paidAt || Date.now())}</div><hr>
      ${o.items.map(i => `<div class="r"><span>${i.qty} × ${esc(i.name)}</span><span>${(i.qty * i.price).toFixed(2)}</span></div>`).join('')}<hr>
      <div class="r"><span>Subtotal</span><span>${o.subtotal.toFixed(2)}</span></div>
      ${o.discount ? `<div class="r"><span>Discount</span><span>-${o.discount.toFixed(2)}</span></div>` : ''}
      <div class="r"><span>GST ${S.config.gst}%</span><span>${o.tax.toFixed(2)}</span></div><hr>
      <div class="r"><b>TOTAL</b><b>₹${o.total.toFixed(2)}</b></div>${o.paymentMethod ? `<div class="c">Paid by ${o.paymentMethod.toUpperCase()}</div>` : ''}<hr><div class="c">Thank you, visit again!</div>`;
    setTimeout(() => window.print(), 50);
  }

  async function kitchen() {
    const v = shell('#/kitchen', '');
    const role = S.user.role;
    const canDo = (status) => role === 'admin' || (status === 'ready' ? role === 'waiter' : role === 'chef');
    const verb = { new: 'Start cooking', preparing: 'Mark ready', ready: 'Mark served' };
    const load = async () => {
      const lines = await api('/orders/kitchen/board');
      const col = (status, title) => {
        const list = lines.filter(l => l.status === status);
        return `<div class="col"><h3>${title}<span class="pill">${list.length}</span></h3>${list.map(l => `<div class="kcard ${mins(l.sentAt) > 15 && status !== 'ready' ? 'late' : ''}">
          <div class="h"><b>Table ${l.tableNumber}</b><span>#${l.orderNumber} · ${mins(l.sentAt)} min</span></div>
          <div class="d"><em>${l.qty}×</em> ${esc(l.name)}</div>${l.note ? `<div class="note">${esc(l.note)}</div>` : ''}
          ${canDo(status) ? `<button class="btn ${status === 'ready' ? '' : 'primary'} block" data-o="${l.orderId}" data-l="${l.lineId}">${verb[status]}</button>` : ''}</div>`).join('') || '<div class="empty">Nothing here</div>'}</div>`;
      };
      v.innerHTML = `<div class="page-head"><div><h1>Kitchen</h1><p>Live tickets. Red edge means waiting over 15 minutes.</p></div></div>
        <div class="kds">${col('new', 'New')}${col('preparing', 'Cooking')}${col('ready', 'Ready to serve')}</div>`;
      $$('[data-l]', v).forEach(b => b.onclick = () => act(() => api(`/orders/${b.dataset.o}/items/${b.dataset.l}/advance`, { method: 'PATCH' })).then(load));
    };
    await load(); S.refresh = load;
    const tick = setInterval(() => { if (location.hash !== '#/kitchen') clearInterval(tick); else load(); }, 30000);
  }

  const canEdit = () => S.user.role === 'admin';

  async function menu() {
    const v = shell('#/menu', '');
    const load = async () => {
      const items = await api('/menu');
      const cats = [...new Set(items.map(i => i.category))];
      v.innerHTML = `<div class="page-head"><div><h1>Menu</h1><p>${items.length} dishes in ${cats.length} categories. Chefs can mark dishes sold out.</p></div>${canEdit() ? '<button class="btn primary" id="add">+ Add dish</button>' : ''}</div>
        ${cats.map(c => `<div class="card" style="margin-bottom:18px"><h3>${esc(c)}</h3><table class="t"><tbody>${items.filter(i => i.category === c).map(i => `<tr>
          <td><span class="vegdot ${i.veg ? '' : 'nv'}"></span><b>${esc(i.name)}</b></td><td class="muted">${i.prepMinutes} min</td><td class="num">${money(i.price)}</td>
          <td class="num"><label style="display:inline-flex;gap:6px;align-items:center;margin:0;text-transform:none;letter-spacing:0;font-size:13px"><input type="checkbox" style="width:auto" data-av="${i._id}" ${i.available ? 'checked' : ''}> Available</label>
          ${canEdit() ? ` <button class="btn sm" data-e="${i._id}">Edit</button> <button class="btn sm warn" data-d="${i._id}">Delete</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`).join('')}`;
      const form = (i = {}) => `<div class="field"><label>Name</label><input name="name" required value="${esc(i.name)}"></div>
        <div class="row"><div class="field"><label>Category</label><input name="category" required list="cl" value="${esc(i.category)}"><datalist id="cl">${cats.map(c => `<option value="${esc(c)}">`).join('')}</datalist></div>
        <div class="field"><label>Price (₹)</label><input name="price" type="number" min="0" step="0.5" required value="${i.price ?? ''}"></div></div>
        <div class="row"><div class="field"><label>Prep minutes</label><input name="prepMinutes" type="number" min="1" value="${i.prepMinutes ?? 10}"></div>
        <div class="field"><label>Type</label><select name="veg"><option value="true" ${i.veg !== false ? 'selected' : ''}>Veg</option><option value="false" ${i.veg === false ? 'selected' : ''}>Non-veg</option></select></div></div>`;
      const add = $('#add'); if (add) add.onclick = () => modal('Add dish', form(), (f) => act(() => api('/menu', { method: 'POST', body: f }), 'Dish added').then(r => { if (r) load(); return !!r; }));
      $$('[data-e]', v).forEach(b => b.onclick = () => { const i = items.find(x => x._id === b.dataset.e); modal('Edit dish', form(i), (f) => act(() => api('/menu/' + i._id, { method: 'PUT', body: f }), 'Saved').then(r => { if (r) load(); return !!r; })); });
      $$('[data-d]', v).forEach(b => b.onclick = () => confirm('Delete this dish?') && act(() => api('/menu/' + b.dataset.d, { method: 'DELETE' }), 'Deleted').then(load));
      $$('[data-av]', v).forEach(c => c.onchange = () => act(() => api('/menu/' + c.dataset.av, { method: 'PUT', body: { available: c.checked } })));
    };
    await load();
  }

  async function reservations() {
    const v = shell('#/reservations', '');
    const load = async () => {
      const [list, tables] = await Promise.all([api('/reservations?from=' + encodeURIComponent(new Date(Date.now() - 86400000).toISOString())), api('/tables')]);
      v.innerHTML = `<div class="page-head"><div><h1>Reservations</h1><p>Bookings from yesterday onwards.</p></div><button class="btn primary" id="add">+ New booking</button></div>
        <div class="card"><table class="t"><thead><tr><th>When</th><th>Guest</th><th>Party</th><th>Table</th><th>Status</th><th></th></tr></thead><tbody>
        ${list.map(r => `<tr><td>${dt(r.time)}</td><td><b>${esc(r.guestName)}</b><br><small class="muted">${esc(r.phone)}${r.notes ? ' · ' + esc(r.notes) : ''}</small></td><td>${r.guests}</td><td>${r.table ? 'T' + r.table.number : '—'}</td>
        <td><span class="pill ${r.status}">${r.status}</span></td><td class="num">${r.status === 'booked' ? `<button class="btn sm" data-s="seated" data-id="${r._id}">Seat</button> <button class="btn sm" data-s="no-show" data-id="${r._id}">No-show</button> <button class="btn sm warn" data-s="cancelled" data-id="${r._id}">Cancel</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">No bookings</td></tr>'}</tbody></table></div>`;
      $('#add').onclick = () => {
        const d = new Date(Date.now() + 3600000); d.setMinutes(0, 0, 0); const val = new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
        modal('New booking', `<div class="row"><div class="field"><label>Guest name</label><input name="guestName" required></div><div class="field"><label>Phone</label><input name="phone" required></div></div>
          <div class="row"><div class="field"><label>Date & time</label><input name="time" type="datetime-local" value="${val}" required></div><div class="field"><label>Guests</label><input name="guests" type="number" min="1" value="2" required></div></div>
          <div class="field"><label>Table (optional)</label><select name="table"><option value="">Assign later</option>${tables.map(t => `<option value="${t._id}">Table ${t.number} · ${t.seats} seats</option>`).join('')}</select></div>
          <div class="field"><label>Notes</label><input name="notes"></div>`,
          (f) => act(() => api('/reservations', { method: 'POST', body: { ...f, time: new Date(f.time).toISOString() } }), 'Booking saved').then(r => { if (r) load(); return !!r; }));
      };
      $$('[data-s]', v).forEach(b => b.onclick = () => act(() => api(`/reservations/${b.dataset.id}/status`, { method: 'PATCH', body: { status: b.dataset.s } })).then(load));
    };
    await load();
  }

  async function inventory() {
    const v = shell('#/inventory', '');
    const load = async () => {
      const items = await api('/inventory');
      v.innerHTML = `<div class="page-head"><div><h1>Inventory</h1><p>${items.filter(i => i.stock <= i.reorderLevel).length} item(s) at or below reorder level.</p></div><button class="btn primary" id="add">+ Add ingredient</button></div>
        <div class="card"><table class="t"><thead><tr><th>Ingredient</th><th class="num">In stock</th><th class="num">Reorder at</th><th>Supplier</th><th class="num">Adjust</th></tr></thead><tbody>
        ${items.map(i => `<tr><td><b>${esc(i.name)}</b></td><td class="num"><span class="pill ${i.stock <= i.reorderLevel ? 'new' : 'ready'}">${i.stock} ${esc(i.unit)}</span></td><td class="num">${i.reorderLevel} ${esc(i.unit)}</td><td class="muted">${esc(i.supplier) || '—'}</td>
        <td class="num"><button class="btn sm" data-a="-1" data-id="${i._id}">−1</button> <button class="btn sm" data-a="1" data-id="${i._id}">+1</button> <button class="btn sm" data-a="10" data-id="${i._id}">+10</button>
        ${canEdit() ? ` <button class="btn sm warn" data-d="${i._id}">✕</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Nothing tracked yet</td></tr>'}</tbody></table></div>`;
      $('#add').onclick = () => modal('Add ingredient', `<div class="field"><label>Name</label><input name="name" required></div>
        <div class="row"><div class="field"><label>Unit</label><input name="unit" value="kg"></div><div class="field"><label>Opening stock</label><input name="stock" type="number" min="0" step="any" value="0"></div></div>
        <div class="row"><div class="field"><label>Reorder level</label><input name="reorderLevel" type="number" min="0" step="any" value="5"></div><div class="field"><label>Cost / unit (₹)</label><input name="costPerUnit" type="number" min="0" value="0"></div></div>
        <div class="field"><label>Supplier</label><input name="supplier"></div>`, (f) => act(() => api('/inventory', { method: 'POST', body: f }), 'Added').then(r => { if (r) load(); return !!r; }));
      $$('[data-a]', v).forEach(b => b.onclick = () => act(() => api(`/inventory/${b.dataset.id}/adjust`, { method: 'PATCH', body: { delta: b.dataset.a } })).then(load));
      $$('[data-d]', v).forEach(b => b.onclick = () => confirm('Remove this ingredient?') && act(() => api('/inventory/' + b.dataset.d, { method: 'DELETE' })).then(load));
    };
    await load();
  }

  async function staff() {
    const v = shell('#/staff', '');
    const load = async () => {
      const [users, tables] = await Promise.all([api('/staff'), api('/tables')]);
      v.innerHTML = `<div class="page-head"><div><h1>Staff & tables</h1><p>Create logins and set up your floor.</p></div><div style="display:flex;gap:8px"><button class="btn" id="addt">+ Table</button><button class="btn primary" id="addu">+ Staff member</button></div></div>
        <div class="grid g2"><div class="card"><h3>Team</h3><table class="t"><tbody>${users.map(u => `<tr><td><b>${esc(u.name)}</b><br><small class="muted">@${esc(u.username)}</small></td><td><span class="pill ${u.role}">${u.role}</span></td>
          <td class="num">${String(u._id) === S.user.id ? '<span class="muted">you</span>' : `<button class="btn sm" data-pw="${u._id}">Reset password</button> <button class="btn sm ${u.active ? 'warn' : ''}" data-t="${u._id}" data-active="${u.active}">${u.active ? 'Deactivate' : 'Activate'}</button>`}</td></tr>`).join('')}</tbody></table></div>
        <div class="card"><h3>Tables (${tables.length})</h3><table class="t"><tbody>${tables.map(t => `<tr><td><b>Table ${t.number}</b></td><td class="muted">${t.seats} seats · ${esc(t.zone)}</td><td class="num"><button class="btn sm warn" data-dt="${t._id}">Delete</button></td></tr>`).join('')}</tbody></table></div></div>`;
      $('#addu').onclick = () => modal('New staff member', `<div class="field"><label>Full name</label><input name="name" required></div><div class="row"><div class="field"><label>Username</label><input name="username" required></div>
        <div class="field"><label>Role</label><select name="role"><option>waiter</option><option>chef</option><option>admin</option></select></div></div><div class="field"><label>Password (min 6)</label><input name="password" type="password" minlength="6" required></div>`,
        (f) => act(() => api('/staff', { method: 'POST', body: f }), 'Staff added').then(r => { if (r) load(); return !!r; }));
      $('#addt').onclick = () => modal('New table', `<div class="row"><div class="field"><label>Table number</label><input name="number" type="number" min="1" required></div><div class="field"><label>Seats</label><input name="seats" type="number" min="1" value="4" required></div></div>
        <div class="field"><label>Zone</label><input name="zone" value="Main Hall"></div>`, (f) => act(() => api('/tables', { method: 'POST', body: f }), 'Table added').then(r => { if (r) load(); return !!r; }));
      $$('[data-pw]', v).forEach(b => b.onclick = () => { const p = prompt('New password (min 6 characters)'); if (p) act(() => api('/staff/' + b.dataset.pw, { method: 'PATCH', body: { password: p } }), 'Password updated'); });
      $$('[data-t]', v).forEach(b => b.onclick = () => act(() => api('/staff/' + b.dataset.t, { method: 'PATCH', body: { active: b.dataset.active !== 'true' } })).then(load));
      $$('[data-dt]', v).forEach(b => b.onclick = () => confirm('Delete this table?') && act(() => api('/tables/' + b.dataset.dt, { method: 'DELETE' })).then(load));
    };
    await load();
  }

  window.addEventListener('hashchange', route);
  fetch('/api/config').then(r => r.json()).then(c => { S.config = c; document.title = c.name + ' · Restaurant Management'; }).catch(() => {}).finally(route);
})();
