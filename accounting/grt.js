/* Accounting add-on: "GC gross receipts tax" tab (accounting/grt.js). Added 2026-12-14.
   Upload the Great Clips "Salon Summary - Calendar Month (15 salons)" CSV, see each salon's gross receipts and GRT due,
   mark what Alejandra has entered in the TRD portal, and see which payments cleared Wells Fargo.
   Tables: acct_grt_salons, acct_grt_rates, acct_grt_months, acct_grt_entries. Claude updates the Drive workbooks
   (Monthly Calculations + GRT Confirmations.xlsx), emails Alejandra and matches the TRD payments during bank clearing. */
(function () {
  const $ = id => document.getElementById(id);
  const e = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const m = n => (n === null || n === undefined || n === '') ? '' : (Number(n) < 0 ? '-' : '') + '$' + Math.abs(Number(n)).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const m0 = n => '$' + Math.round(Number(n || 0)).toLocaleString('en-US');
  const pct = r => r == null ? '' : (Number(r) * 100).toFixed(4).replace(/0+$/, '').replace(/\.$/, '') + '%';
  const d = s => { if (!s) return ''; const x = new Date(String(s).length === 10 ? s + 'T12:00:00' : s); return isNaN(x) ? '' : x.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
  const MN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const monLabel = s => { const [y, mo] = String(s).split('-'); return MN[Number(mo) - 1] + ' ' + y; };
  const monShort = s => { const [y, mo] = String(s).split('-'); return MN[Number(mo) - 1].slice(0, 3) + ' ' + y.slice(2); };
  const dueDate = s => { const [y, mo] = String(s).split('-').map(Number); const n = new Date(y, mo, 25); return n; }; // 25th of the following month
  const TRACK_FROM = '2026-08-01'; // first month whose payment is in the bank files we keep
  const toastf = (t, ms) => (typeof toast === 'function' ? toast(t, ms) : alert(t));
  // Bank date = TRD portal payment date + 2 days, then rolled to the next business day (weekends + Federal Reserve holidays)
  const iso = x => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  const nthDow = (y, mo, dow, n) => { const f = new Date(y, mo, 1); const day = 1 + ((dow - f.getDay() + 7) % 7) + (n - 1) * 7; return new Date(y, mo, day); };
  const lastDow = (y, mo, dow) => { const l = new Date(y, mo + 1, 0); return new Date(y, mo, l.getDate() - ((l.getDay() - dow + 7) % 7)); };
  function fedHolidays(y) {
    const fixed = [[0, 1], [5, 19], [6, 4], [10, 11], [11, 25]].map(([mo, dd]) => { const x = new Date(y, mo, dd); if (x.getDay() === 0) x.setDate(x.getDate() + 1); return x; }); // Sunday → Monday; Saturday not observed by the Fed
    const moving = [nthDow(y, 0, 1, 3), nthDow(y, 1, 1, 3), lastDow(y, 4, 1), nthDow(y, 8, 1, 1), nthDow(y, 9, 1, 2), nthDow(y, 10, 4, 4)];
    return new Set(fixed.concat(moving).map(iso));
  }
  const isBizDay = x => x.getDay() !== 0 && x.getDay() !== 6 && !fedHolidays(x.getFullYear()).has(iso(x));
  function bankDateFor(payIso) { const x = new Date(payIso + 'T12:00:00'); x.setDate(x.getDate() + 2); while (!isBizDay(x)) x.setDate(x.getDate() + 1); return iso(x); }
  window.grtBankDateFor = bankDateFor;

  const st = document.createElement('style');
  st.textContent = `.gt-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:14px}
  .gt-kpi{background:#fff;border:1px solid #e8eaed;border-radius:10px;padding:10px 14px}.gt-kpi .l{font-size:11.5px;color:#6b7480;font-weight:600;text-transform:uppercase;letter-spacing:.03em}.gt-kpi .v{font-size:22px;font-weight:700;color:#1F3864}.gt-kpi .s{font-size:12px;color:#6b7480}
  .gt-ok{color:#0B6A0B;font-weight:700}.gt-bad{color:#9C0006;font-weight:700}.gt-wait{color:#7F6000;font-weight:700}
  .gt-steps{display:flex;gap:0;margin:0 0 14px;flex-wrap:wrap;background:#fff;border:1px solid #e8eaed;border-radius:10px;overflow:hidden}
  .gt-step{flex:1 1 150px;padding:10px 14px;border-right:1px solid #eef0f3;font-size:13px}.gt-step:last-child{border-right:0}
  .gt-step b{display:block;font-size:12px;text-transform:uppercase;letter-spacing:.03em;color:#6b7480}.gt-step.done{background:#eef8f0}.gt-step.done b{color:#0B6A0B}.gt-step.now{background:#fff8e6}.gt-step.now b{color:#7F6000}
  .gt-sub{display:flex;gap:6px;margin-left:auto}.gt-sub .btn.on{background:#1F3864;color:#fff;border-color:#1F3864}
  .gt-hist td,.gt-hist th{font-size:12.5px}.gt-hist td.n{white-space:nowrap}.gt-dot{display:inline-block;width:7px;height:7px;border-radius:50%;margin-left:4px;vertical-align:middle}.gt-dot.ok{background:#1E7B34}.gt-dot.no{background:#C9A227}.gt-dot.bad{background:#C00000}
  .gt-chg{font-size:11.5px}.gt-drop{border:2px dashed #b8c3d1;border-radius:12px;padding:22px;text-align:center;color:#5a6675;cursor:pointer;background:#fafbfc}.gt-drop.over{background:#eef3fb;border-color:#1F3864}
  .gt-warn{background:#FFF2CC;color:#7F6000;padding:8px 12px;border-radius:8px;margin:8px 0;font-size:13px}.gt-err{background:#FFC7CE;color:#9C0006;padding:8px 12px;border-radius:8px;margin:8px 0;font-size:13px}`;
  document.head.appendChild(st);

  let G = { salons: [], rates: [], months: [], month: null, view: 'month', brand: (()=>{ try { return localStorage.getItem('grtBrand') || 'greatclips'; } catch (e) { return 'greatclips'; } })() };
  const DT = () => G.brand === 'deltaco';

  function init() {
    const nav = $('tabs'), main = document.querySelector('main');
    if (!nav || !main || $('tab-grt')) return;
    const btn = document.createElement('button'); btn.dataset.tab = 'grt'; btn.type = 'button'; btn.textContent = 'Gross receipts tax';
    nav.insertBefore(btn, nav.querySelector('[data-tab=cam]') || null);
    const sec = document.createElement('section'); sec.id = 'tab-grt'; sec.className = 'hidden';
    const foot = $('syncFoot'); foot ? main.insertBefore(sec, foot) : main.appendChild(sec);
    btn.addEventListener('click', () => {
      window.scrollTo(0, 0);
      nav.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === btn));
      main.querySelectorAll(':scope > section[id^="tab-"]').forEach(s => s.classList.toggle('hidden', s !== sec));
      try { history.replaceState(null, '', '#grt'); } catch (er) {}
      render();
    });
    nav.addEventListener('click', ev => { const b = ev.target.closest('button'); if (b && b !== btn) sec.classList.add('hidden'); }, true);
    if (location.hash === '#grt') setTimeout(() => btn.click(), 1200);
  }

  async function loadBase() {
    const [a, b, c] = await Promise.all([
      sb.from('acct_grt_salons').select('*').eq('brand', G.brand).order('sort'),
      sb.from('acct_grt_rates').select('*').order('effective_from', { ascending: false }),
      sb.from('acct_grt_months').select('*').eq('brand', G.brand).order('month', { ascending: false })]);
    const err = a.error || b.error || c.error; if (err) throw err;
    G.salons = a.data; G.rates = b.data; G.months = c.data;
  }
  const rateFor = (sn, mon) => { const r = G.rates.filter(x => x.salon_no === sn && x.effective_from <= mon).sort((a, b) => a.effective_from < b.effective_from ? 1 : -1)[0]; return r ? Number(r.rate) : null; };
  const salon = sn => G.salons.find(x => x.salon_no === sn);

  async function render() {
    const sec = $('tab-grt'); sec.innerHTML = '<div class="card"><p class="hint">Loading…</p></div>';
    try { await loadBase(); } catch (er) { sec.innerHTML = `<div class="card"><h2>Couldn’t load</h2><p class="hint">${e(er.message)}</p></div>`; return; }
    if (!G.month || !G.months.find(x => x.month === G.month)) G.month = G.months[0] && G.months[0].month;
    let h = `<div class="card" style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><h2 style="margin:0">Gross receipts tax</h2>
      <span class="gt-sub" style="margin-left:0"><button class="btn sm ${G.brand === 'greatclips' ? 'on' : ''}" data-gtb="greatclips">Great Clips</button><button class="btn sm ${G.brand === 'deltaco' ? 'on' : ''}" data-gtb="deltaco">Del Taco</button></span>
      ${G.view === 'month' ? `<select id="gtMonth">${G.months.map(x => `<option value="${x.month}"${x.month === G.month ? ' selected' : ''}>${monLabel(x.month)}</option>`).join('')}</select>` : ''}
      <span class="gt-sub"><button class="btn sm ${G.view === 'month' ? 'on' : ''}" data-gtv="month">Month</button><button class="btn sm ${G.view === 'hist' ? 'on' : ''}" data-gtv="hist">12-month history</button>
      <button class="btn sm primary" id="gtUp">${DT() ? '⬆ Upload the month’s files' : '⬆ Upload Salon Summary CSV'}</button></span></div>`;
    sec.innerHTML = h + '<div id="gtBody"><div class="card"><p class="hint">Loading…</p></div></div>';
    sec.querySelectorAll('[data-gtv]').forEach(b => b.onclick = () => { G.view = b.dataset.gtv; render(); });
    sec.querySelectorAll('[data-gtb]').forEach(b => b.onclick = () => { if (G.brand === b.dataset.gtb) return; G.brand = b.dataset.gtb; G.month = null; try { localStorage.setItem('grtBrand', G.brand); } catch (e) {} render(); });
    $('gtUp').onclick = () => DT() ? openUploadDT() : openUpload();
    if ($('gtMonth')) $('gtMonth').onchange = ev => { G.month = ev.target.value; DT() ? renderMonthDT() : renderMonth(); };
    if (!G.months.length) { $('gtBody').innerHTML = '<div class="card"><h2>No months yet</h2><p class="hint">Upload the month’s files to start.</p></div>'; return; }
    G.view === 'hist' ? renderHist() : (DT() ? renderMonthDT() : renderMonth());
  }

  async function renderMonth() {
    const body = $('gtBody'); const M = G.months.find(x => x.month === G.month);
    const r = await sb.from('acct_grt_entries').select('*').eq('brand', G.brand).eq('month', M.month);
    if (r.error) { body.innerHTML = `<div class="card"><p class="hint">${e(r.error.message)}</p></div>`; return; }
    const prevMon = G.months.find(x => x.month < M.month);
    const prev = prevMon ? (await sb.from('acct_grt_entries').select('salon_no,gross,grt_due').eq('brand', G.brand).eq('month', prevMon.month)).data || [] : [];
    const rows = r.data.slice().sort((a, b) => (salon(a.salon_no) || {}).sort - (salon(b.salon_no) || {}).sort);
    const tot = k => rows.reduce((s, x) => s + Number(x[k] || 0), 0);
    const tracked = M.month >= TRACK_FROM;
    const paid = rows.filter(x => x.paid_date), filed = rows.filter(x => x.filed_at || x.paid_date);
    const due = dueDate(M.month), today = new Date(), late = tracked && today > new Date(due.getFullYear(), due.getMonth(), due.getDate() + 4) && paid.length < rows.length;
    const diffs = paid.filter(x => Math.abs(Number(x.paid_amount) - Number(x.grt_due)) > 0.005);
    const stepCls = (done, now) => done ? 'done' : now ? 'now' : '';
    const wbDone = ['workbooks_updated', 'sent'].includes(M.status), sentDone = M.status === 'sent';
    let h = `<div class="gt-steps">
      <div class="gt-step done"><b>1 · Sales uploaded</b>${M.uploaded_at ? `${d(M.uploaded_at)} · ${e(M.uploaded_email || '')}` : 'from the workbooks'}</div>
      <div class="gt-step ${stepCls(wbDone, !wbDone)}"><b>2 · Drive workbooks</b>${wbDone ? (M.workbooks_at ? 'Updated ' + d(M.workbooks_at) : 'In the workbooks') : 'Claude updates the 15 Monthly Calculations files'}</div>
      <div class="gt-step ${stepCls(sentDone, wbDone && !sentDone)}"><b>3 · Sent to Alejandra</b>${sentDone ? 'Emailed ' + d(M.emailed_at) : tracked ? 'Confirmation workbook + email' : '—'}</div>
      <div class="gt-step ${stepCls(filed.length === rows.length, sentDone && filed.length < rows.length)}"><b>4 · Entered in TRD portal</b>${filed.length} / ${rows.length}${tracked ? '' : ' (before tracking)'}</div>
      <div class="gt-step ${stepCls(paid.length === rows.length, filed.length && paid.length < rows.length)}"><b>5 · Paid (Wells Fargo)</b>${tracked ? `${paid.length} / ${rows.length} · due ${d(due.toISOString().slice(0, 10))}` : 'before bank tracking'}</div></div>`;
    if (M.status === 'error' || (M.note && M.status === 'uploaded')) h += `<div class="${M.status === 'error' ? 'gt-err' : 'gt-warn'}">${e(M.note)}</div>`;
    if (late) h += `<div class="gt-err">GRT for ${monLabel(M.month)} was due ${d(due.toISOString().slice(0, 10))} — ${rows.length - paid.length} salon(s) have no payment in Wells Fargo yet.</div>`;
    h += `<div class="gt-kpis">
      <div class="gt-kpi"><div class="l">Gross receipts</div><div class="v">${m0(tot('gross'))}</div><div class="s">service ${m0(tot('service'))} · product ${m0(tot('product'))}</div></div>
      <div class="gt-kpi"><div class="l">GRT due</div><div class="v">${m(tot('grt_due'))}</div><div class="s">${prev.length ? chg(tot('grt_due'), prev.reduce((s, x) => s + Number(x.grt_due || 0), 0)) + ' vs ' + monLabel(prevMon.month) : ''}</div></div>
      <div class="gt-kpi"><div class="l">Paid</div><div class="v ${tracked ? (paid.length === rows.length ? 'gt-ok' : 'gt-wait') : ''}">${tracked ? m(paid.reduce((s, x) => s + Number(x.paid_amount || 0), 0)) : '—'}</div><div class="s">${tracked ? `${paid.length} of ${rows.length} salons${diffs.length ? ` · <span class="gt-bad">${diffs.length} differ</span>` : ''}` : 'payments before Aug 2026 aren’t tracked'}</div></div>
      <div class="gt-kpi"><div class="l">Still to pay</div><div class="v ${tracked && paid.length < rows.length ? 'gt-wait' : ''}">${tracked ? m(rows.filter(x => !x.paid_date).reduce((s, x) => s + Number(x.grt_due || 0), 0)) : '—'}</div><div class="s">due the 25th of the next month</div></div></div>`;
    h += `<div class="card"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px"><b>By salon</b>
      <span class="hint" style="margin:0">Alejandra reports <b>Gross receipts</b> on each LLC’s CRS return; the portal computes the tax — check it against GRT due.</span>
      <span style="margin-left:auto;display:flex;gap:6px">${tracked && filed.length < rows.length ? '<button class="btn sm" id="gtAllFiled">Mark all entered in portal</button>' : ''}<button class="btn sm" id="gtCopy">Copy for the portal</button></span></div>
      <div class="scroll"><table class="tbl"><thead><tr><th>#</th><th>Entity (CRS filer)</th><th>Salon</th><th>Location</th><th class="n">Service</th><th class="n">Product</th><th class="n">Gross receipts</th><th class="n">vs last mo.</th><th class="n">Rate</th><th class="n">GRT due</th><th>Entered in portal</th><th>Paid</th></tr></thead><tbody>`;
    rows.forEach(x => {
      const s = salon(x.salon_no) || {}; const p = prev.find(y => y.salon_no === x.salon_no);
      const pd = x.paid_date ? (Math.abs(Number(x.paid_amount) - Number(x.grt_due)) < 0.005 ? `<span class="gt-ok">✓ ${d(x.paid_date)}</span>` : `<span class="gt-bad" title="Bank ${m(x.paid_amount)} vs due ${m(x.grt_due)}">${d(x.paid_date)} · ${m(x.paid_amount)}</span>`) : tracked ? (x.bank_date ? `<span class="gt-wait" title="Expected Wells Fargo debit">expected ${d(x.bank_date)}</span>` : '<span class="muted">not yet</span>') : '<span class="muted">—</span>';
      const fl = x.filed_at ? `<span class="gt-ok" title="${e(x.filed_email || '')} · entered ${d(x.filed_at)}">✓ ${x.pay_date ? 'pays ' + d(x.pay_date) : d(x.filed_at)}</span>${x.bank_date ? ` <span class="small muted">bank ${d(x.bank_date)}</span>` : ''} <button class="btn sm" data-gtun="${x.id}" title="Undo">↺</button>` : x.paid_date ? '<span class="gt-ok">✓ (paid)</span>' : tracked ? `<button class="btn sm" data-gtfile="${x.id}">Mark entered</button>` : '<span class="muted">—</span>';
      h += `<tr><td>${s.folder_no || ''}</td><td><b>${e(s.entity || x.salon_no)}</b></td><td>${e(s.salon_name || '')} <span class="muted small">#${e(x.salon_no)}</span></td><td class="small">${e(s.location_name || '')} <span class="muted">${e(s.location_code || '')}</span></td>
        <td class="n">${m(x.service)}</td><td class="n">${m(x.product)}</td><td class="n"><b>${m(x.gross)}</b></td><td class="n gt-chg">${p ? chg(x.gross, p.gross) : ''}</td><td class="n">${pct(x.rate)}</td><td class="n"><b>${m(x.grt_due)}</b></td><td class="nw">${fl}</td><td class="nw">${pd}</td></tr>`;
    });
    h += `<tr class="total"><td></td><td>Total</td><td colspan="2"></td><td class="n">${m(tot('service'))}</td><td class="n">${m(tot('product'))}</td><td class="n">${m(tot('gross'))}</td><td class="n gt-chg">${prev.length ? chg(tot('gross'), prev.reduce((s, x) => s + Number(x.gross || 0), 0)) : ''}</td><td></td><td class="n">${m(tot('grt_due'))}</td><td></td><td></td></tr></tbody></table></div>
      <p class="hint" style="margin-top:8px">Source: ${e(M.source_file || 'Monthly Calculations workbooks')}${M.period_text ? ' · ' + e(M.period_text) : ''}. Drive copies: each salon’s <i>Monthly Calculations.xlsx</i> and <i>GRT Confirmations.xlsx</i> (0-Great Clips › 0-Common Files › Accounting › GRT Monthly Filing). Payments are matched by Claude from the “TAX_REV_GRT … TRD PMNT” debit in each salon’s Wells Fargo account.</p></div>`;
    body.innerHTML = h;
    body.querySelectorAll('[data-gtfile]').forEach(b => b.onclick = () => setFiled([Number(b.dataset.gtfile)], true));
    body.querySelectorAll('[data-gtun]').forEach(b => b.onclick = () => setFiled([Number(b.dataset.gtun)], false));
    if ($('gtAllFiled')) $('gtAllFiled').onclick = () => setFiled(rows.filter(x => !x.filed_at && !x.paid_date).map(x => x.id), true);
    $('gtCopy').onclick = async () => {
      const txt = ['Entity\tSalon\tGross receipts\tGRT due'].concat(rows.map(x => { const s = salon(x.salon_no) || {}; return `${s.entity}\t${s.salon_name} #${x.salon_no}\t${Number(x.gross).toFixed(2)}\t${Number(x.grt_due).toFixed(2)}`; })).join('\n');
      try { await navigator.clipboard.writeText(txt); $('gtCopy').textContent = 'Copied ✓'; setTimeout(() => $('gtCopy') && ($('gtCopy').textContent = 'Copy for the portal'), 1800); } catch (er) { toastf('Copy blocked by the browser', 3000); }
    };
  }
  const chg = (a, b) => { a = Number(a); b = Number(b); if (!b) return ''; const p = (a - b) / b * 100; return `<span style="color:${p >= 0 ? '#0B6A0B' : '#9C0006'}">${p >= 0 ? '▲' : '▼'} ${Math.abs(p).toFixed(1)}%</span>`; };

  function askPayDate(n) {
    return new Promise(res => {
      const M = G.months.find(x => x.month === G.month) || {}; const due = M.month ? iso(dueDate(M.month)) : iso(new Date());
      const def = iso(new Date()) > due ? iso(new Date()) : due;
      openModal(`<h2 style="margin-top:0">${DT() ? 'Filed in TAP' : 'Entered in the TRD portal'}${n > 1 ? ` — ${n} ${DT() ? 'stores' : 'salons'}` : ''}</h2>
        <p class="hint">Pick the payment date you scheduled in the portal. The money leaves Wells Fargo two days later, or the next business day if that falls on a weekend or bank holiday. Claude books the QuickBooks payment on that bank date and checks it against the actual debit.</p>
        <div style="display:flex;gap:18px;align-items:flex-end;flex-wrap:wrap;margin:12px 0"><label><div class="small muted">Payment date (portal)</div><input type="date" id="gtPay" value="${def}"></label>
        <div><div class="small muted">Comes out of the bank</div><div id="gtBank" style="font-weight:600;font-size:16px"></div></div></div>
        <div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn" id="gtPc">Cancel</button><button class="btn primary" id="gtPs">Save</button></div>`);
      const show = () => { const v = $('gtPay').value; $('gtBank').textContent = v ? new Date(bankDateFor(v) + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : '—'; $('gtPs').disabled = !v; };
      $('gtPay').oninput = show; show();
      $('gtPc').onclick = () => { closeModal(); res(null); };
      $('gtPs').onclick = () => { const v = $('gtPay').value; closeModal(); res({ pay_date: v, bank_date: bankDateFor(v) }); };
    });
  }
  async function setFiled(ids, on) {
    if (!ids.length) return;
    const me = (typeof S !== 'undefined' && S.me) || {};
    let pd = null; if (on) { pd = await askPayDate(ids.length); if (!pd) return; }
    const { error } = await sb.from('acct_grt_entries').update(on ? { filed_at: new Date().toISOString(), filed_email: me.email || null, pay_date: pd.pay_date, bank_date: pd.bank_date, updated_at: new Date().toISOString() } : { filed_at: null, filed_email: null, pay_date: null, bank_date: null, updated_at: new Date().toISOString() }).in('id', ids);
    if (error) return toastf('Couldn’t save: ' + error.message, 5000);
    toastf(on ? (ids.length > 1 ? ids.length + ' marked entered' : 'Marked entered in the portal') : 'Undone'); DT() ? renderMonthDT() : renderMonth();
  }

  async function renderHist() {
    const body = $('gtBody'); const mons = G.months.slice(0, 12).map(x => x.month).reverse();
    const r = await sb.from('acct_grt_entries').select('month,salon_no,gross,grt_due,paid_date,paid_amount').eq('brand', G.brand).in('month', mons);
    if (r.error) { body.innerHTML = `<div class="card"><p class="hint">${e(r.error.message)}</p></div>`; return; }
    const get = (sn, mo) => r.data.find(x => x.salon_no === sn && x.month === mo);
    const dot = x => { if (!x || x.month < TRACK_FROM) return ''; if (!x.paid_date) return '<span class="gt-dot no" title="Not paid yet"></span>'; return Math.abs(Number(x.paid_amount) - Number(x.grt_due)) < 0.005 ? '<span class="gt-dot ok" title="Paid, matches"></span>' : '<span class="gt-dot bad" title="Paid amount differs"></span>'; };
    let h = `<div class="card"><p class="hint" style="margin-top:0">GRT due by salon, last ${mons.length} months. Dot: <span class="gt-dot ok"></span> paid &amp; matches · <span class="gt-dot no"></span> not paid yet · <span class="gt-dot bad"></span> paid amount differs (payments tracked from Aug 2026). Click a month to open it.</p>
      <div class="scroll"><table class="tbl gt-hist"><thead><tr><th>Salon</th>${mons.map(mo => `<th class="n"><a href="#" data-gtm="${mo}">${monShort(mo)}</a></th>`).join('')}<th class="n">Total</th></tr></thead><tbody>`;
    G.salons.forEach(s => {
      let t = 0; h += `<tr><td class="nw"><b>${e(s.salon_name)}</b> <span class="muted small">${DT() ? e(s.location_code) : e(s.entity.replace(', LLC', ''))}</span></td>`;
      mons.forEach(mo => { const x = get(s.salon_no, mo); t += x ? Number(x.grt_due) : 0; h += `<td class="n">${x ? m0(x.grt_due) + dot(x) : '<span class="muted">—</span>'}</td>`; });
      h += `<td class="n"><b>${m0(t)}</b></td></tr>`;
    });
    h += `<tr class="total"><td>GRT due</td>${mons.map(mo => `<td class="n">${m0(r.data.filter(x => x.month === mo).reduce((a, x) => a + Number(x.grt_due), 0))}</td>`).join('')}<td class="n">${m0(r.data.reduce((a, x) => a + Number(x.grt_due), 0))}</td></tr>
      <tr class="total"><td>${DT() ? 'Net taxable' : 'Gross receipts'}</td>${mons.map(mo => `<td class="n">${m0(r.data.filter(x => x.month === mo).reduce((a, x) => a + Number(x.gross), 0))}</td>`).join('')}<td class="n">${m0(r.data.reduce((a, x) => a + Number(x.gross), 0))}</td></tr></tbody></table></div></div>`;
    body.innerHTML = h;
    body.querySelectorAll('[data-gtm]').forEach(a => a.onclick = ev => { ev.preventDefault(); G.month = a.dataset.gtm; G.view = 'month'; render(); });
  }

  // ---------------------------------------------------------------- Del Taco (Patel DT LLC) — 10 stores
  const DSP = [['ez', 'EZ Cater'], ['ue', 'Uber Eats'], ['gh', 'GrubHub'], ['dd', 'DoorDash']];
  const COUNTIES = ['Bernalillo', 'Valencia', 'Sandoval (Rio Rancho)', 'Sandoval (Bernalillo)', 'Otero', 'McKinley', 'Sierra'];
  async function renderMonthDT() {
    const body = $('gtBody'); const M = G.months.find(x => x.month === G.month);
    const r = await sb.from('acct_grt_entries').select('*').eq('brand', 'deltaco').eq('month', M.month);
    if (r.error) { body.innerHTML = `<div class="card"><p class="hint">${e(r.error.message)}</p></div>`; return; }
    const prevMon = G.months.find(x => x.month < M.month);
    const prev = prevMon ? (await sb.from('acct_grt_entries').select('salon_no,gross,grt_due').eq('brand', 'deltaco').eq('month', prevMon.month)).data || [] : [];
    const rows = r.data.slice().sort((a, b) => (salon(a.salon_no) || {}).sort - (salon(b.salon_no) || {}).sort);
    const D = (x, k) => Number(((x.detail || {})[k]) || 0);
    const tot = k => rows.reduce((s, x) => s + Number(x[k] || 0), 0), totD = k => rows.reduce((s, x) => s + D(x, k), 0);
    const tracked = M.month >= TRACK_FROM, paid = rows.filter(x => x.paid_date), filed = rows.filter(x => x.filed_at || x.paid_date);
    const due = dueDate(M.month), late = tracked && new Date() > new Date(due.getFullYear(), due.getMonth(), due.getDate() + 4) && paid.length < rows.length;
    const wbDone = ['workbooks_updated', 'sent'].includes(M.status);
    const stepCls = (done, now) => done ? 'done' : now ? 'now' : '';
    let h = `<div class="gt-steps">
      <div class="gt-step done"><b>1 · Files uploaded</b>${M.uploaded_at ? `${d(M.uploaded_at)} · ${e(M.uploaded_email || '')}` : 'from the workbook'}</div>
      <div class="gt-step ${stepCls(wbDone, !wbDone)}"><b>2 · Drive workbook</b>${wbDone ? (M.workbooks_at ? 'Tab built ' + d(M.workbooks_at) : 'In 2026 Monthly Calculations') : 'Claude builds the month tab'}</div>
      <div class="gt-step ${stepCls(filed.length === rows.length, wbDone && filed.length < rows.length)}"><b>3 · Filed (TAP)</b>${filed.length === rows.length ? (rows[0] && rows[0].pay_date ? 'Pays ' + d(rows[0].pay_date) + ' · bank ' + d(rows[0].bank_date) + ` <button class="btn sm" id="gtUnDT" title="Undo">↺</button>` : 'Filed') : 'Not filed yet'}</div>
      <div class="gt-step ${stepCls(paid.length === rows.length, filed.length && paid.length < rows.length)}"><b>4 · Paid (Wells Fargo)</b>${paid.length ? d(paid[0].paid_date) + ' · ' + m(paid.reduce((s, x) => s + Number(x.paid_amount || 0), 0)) : 'due ' + d(due.toISOString().slice(0, 10))}</div></div>`;
    if (M.status === 'error' || (M.note && M.status === 'uploaded')) h += `<div class="${M.status === 'error' ? 'gt-err' : 'gt-warn'}">${e(M.note)}</div>`;
    if (late) h += `<div class="gt-err">GRT for ${monLabel(M.month)} was due ${d(due.toISOString().slice(0, 10))} — no TRD payment in Patel DT's Wells Fargo yet.</div>`;
    const dsp = DSP.reduce((s, [k]) => s + totD(k), 0);
    h += `<div class="gt-kpis">
      <div class="gt-kpi"><div class="l">Food sales (Power BI)</div><div class="v">${m0(totD('food'))}</div><div class="s">10 stores · net food sales</div></div>
      <div class="gt-kpi"><div class="l">Less DSP sales</div><div class="v">${m0(dsp)}</div><div class="s">${DSP.map(([k, l]) => l + ' ' + m0(totD(k))).join(' · ')}</div></div>
      <div class="gt-kpi"><div class="l">Net taxable</div><div class="v">${m0(tot('gross'))}</div><div class="s">${prev.length ? chg(tot('gross'), prev.reduce((s, x) => s + Number(x.gross || 0), 0)) + ' vs ' + monLabel(prevMon.month) : ''}</div></div>
      <div class="gt-kpi"><div class="l">GRT due</div><div class="v">${m(tot('grt_due'))}</div><div class="s">${paid.length === rows.length ? '<span class="gt-ok">paid ✓</span>' : 'due the 25th of the next month'}</div></div></div>`;
    h += `<div class="card"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px"><b>By store</b><span class="hint" style="margin:0">Net taxable = Power BI net food sales − DSP sales (the delivery apps remit their own tax). GRT due = net taxable × the store's rate.</span>
      <span style="margin-left:auto;display:flex;gap:6px">${tracked && filed.length < rows.length ? '<button class="btn sm" id="gtAllFiled">Mark filed in TAP</button>' : ''}<button class="btn sm" id="gtCopy">Copy table</button></span></div>
      <div class="scroll"><table class="tbl"><thead><tr><th>Store</th><th>County</th><th class="n">Food sales</th>${DSP.map(([, l]) => `<th class="n">${l}</th>`).join('')}<th class="n">Net taxable</th><th class="n">vs last mo.</th><th class="n">Rate</th><th class="n">GRT due</th><th>Paid</th></tr></thead><tbody>`;
    rows.forEach(x => {
      const s = salon(x.salon_no) || {}; const p = prev.find(y => y.salon_no === x.salon_no);
      const pd = x.paid_date ? (Math.abs(Number(x.paid_amount) - Number(x.grt_due)) < 0.005 ? `<span class="gt-ok">✓ ${d(x.paid_date)}</span>` : `<span class="gt-bad">${d(x.paid_date)} · ${m(x.paid_amount)}</span>`) : tracked ? (x.bank_date ? `<span class="gt-wait" title="Expected Wells Fargo debit">expected ${d(x.bank_date)}</span>` : '<span class="muted">not yet</span>') : '—';
      h += `<tr><td class="nw"><b>${e(s.salon_name || x.salon_no)}</b></td><td class="small">${e(s.location_code || '')}</td><td class="n">${m(D(x, 'food'))}</td>${DSP.map(([k]) => `<td class="n">${D(x, k) ? m(D(x, k)) : '<span class="muted">—</span>'}</td>`).join('')}
        <td class="n"><b>${m(x.gross)}</b></td><td class="n gt-chg">${p ? chg(x.gross, p.gross) : ''}</td><td class="n">${pct(x.rate)}</td><td class="n"><b>${m(x.grt_due)}</b></td><td class="nw">${pd}</td></tr>`;
    });
    h += `<tr class="total"><td>Total</td><td></td><td class="n">${m(totD('food'))}</td>${DSP.map(([k]) => `<td class="n">${m(totD(k))}</td>`).join('')}<td class="n">${m(tot('gross'))}</td><td></td><td></td><td class="n">${m(tot('grt_due'))}</td><td></td></tr></tbody></table></div></div>`;
    // county summary + TAP
    const tap = M.tap || {};
    h += `<div class="card"><b>By county (as filed in TAP)</b><div class="scroll" style="margin-top:8px"><table class="tbl"><thead><tr><th>County</th><th>Stores</th><th class="n">Net taxable</th><th class="n">GRT due</th><th class="n">Per TAP</th><th class="n">Difference</th></tr></thead><tbody>`;
    let tT = 0, tD = 0, tG = 0;
    COUNTIES.forEach(c => { const rs = rows.filter(x => (salon(x.salon_no) || {}).location_code === c); const g = rs.reduce((s, x) => s + Number(x.gross), 0), du = rs.reduce((s, x) => s + Number(x.grt_due), 0); const t = tap[c]; tG += g; tD += du; if (t != null) tT += Number(t);
      h += `<tr><td>${e(c)}</td><td class="small">${rs.map(x => x.salon_no).join(', ')}</td><td class="n">${m(g)}</td><td class="n">${m(du)}</td><td class="n">${t != null ? m(t) : '<span class="muted">not filed</span>'}</td><td class="n">${t != null ? (Math.abs(t - du) < 0.005 ? '<span class="gt-ok">✓</span>' : `<span class="gt-bad">${m(t - du)}</span>`) : ''}</td></tr>`; });
    h += `<tr class="total"><td>Total</td><td></td><td class="n">${m(tG)}</td><td class="n">${m(tD)}</td><td class="n">${Object.keys(tap).length ? m(tT) : ''}</td><td></td></tr></tbody></table></div>
      <p class="hint" style="margin-top:8px">QuickBooks: Claude books the month-end Sales Tax Adjustment (22000 Sales Tax Payable ↔ 69350, class Corporate) so the payable equals GRT due, and the payment journal (Checking → 22000 per store class) when the TRD debit clears.</p></div>`;
    const qv = M.qbo_variance;
    if (qv && qv.stores) {
      h += `<div class="card"><b>QuickBooks check</b> <span class="hint" style="margin:0">QBO P&L total income less 40600 Other Income vs Power BI net food sales</span><div class="scroll" style="margin-top:8px"><table class="tbl"><thead><tr><th>Store</th><th class="n">QuickBooks</th><th class="n">Power BI</th><th class="n">Difference</th></tr></thead><tbody>`;
      Object.keys(qv.stores).forEach(sid => { const v = qv.stores[sid]; const df = v.qbo - v.pbi; h += `<tr><td>${e((salon(sid) || {}).salon_name || sid)}</td><td class="n">${m(v.qbo)}</td><td class="n">${m(v.pbi)}</td><td class="n ${Math.abs(df) < 1 ? 'gt-ok' : 'gt-bad'}">${m(df)}</td></tr>`; });
      h += `</tbody></table></div></div>`;
    }
    h += `<p class="hint">Source: ${e(M.source_file || '2026 Monthly Calculations workbook')}${M.note && M.status !== 'uploaded' ? ' · ' + e(M.note) : ''}</p>`;
    body.innerHTML = h;
    if ($('gtAllFiled')) $('gtAllFiled').onclick = () => setFiled(rows.filter(x => !x.filed_at && !x.paid_date).map(x => x.id), true);
    if ($('gtUnDT')) $('gtUnDT').onclick = () => setFiled(rows.filter(x => x.filed_at && !x.paid_date).map(x => x.id), false);
    $('gtCopy').onclick = async () => {
      const txt = ['Store\tCounty\tFood sales\tEZ Cater\tUber Eats\tGrubHub\tDoorDash\tNet taxable\tRate\tGRT due'].concat(rows.map(x => { const s = salon(x.salon_no) || {}; return [s.salon_name, s.location_code, D(x, 'food'), D(x, 'ez'), D(x, 'ue'), D(x, 'gh'), D(x, 'dd'), x.gross, x.rate, x.grt_due].join('\t'); })).join('\n');
      try { await navigator.clipboard.writeText(txt); $('gtCopy').textContent = 'Copied ✓'; setTimeout(() => $('gtCopy') && ($('gtCopy').textContent = 'Copy table'), 1800); } catch (er) { toastf('Copy blocked by the browser', 3000); }
    };
  }

  function loadXLSX() { return new Promise((res, rej) => { if (window.XLSX) return res(); const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; s.onload = res; s.onerror = () => rej(new Error('Could not load the Excel reader')); document.head.appendChild(s); }); }
  const num = v => { const n = parseFloat(String(v ?? '').replace(/[$,\s"]/g, '')); return isNaN(n) ? 0 : n; };
  const sid = s => { const mm = /(\d{3,4})/.exec(String(s || '')); return mm ? String(Number(mm[1])) : null; };
  function rowsToObjs(rows) { const hi = rows.findIndex(r => r.filter(Boolean).length > 3); const H = rows[hi].map(x => String(x || '').replace(/^﻿/, '').trim()); return rows.slice(hi + 1).filter(r => r.some(v => v !== '' && v != null)).map(r => Object.fromEntries(H.map((h, i) => [h, r[i]]))); }
  async function readDTFile(f) {
    if (/\.xlsx?$/i.test(f.name)) {
      await loadXLSX(); const wb = XLSX.read(await f.arrayBuffer(), { type: 'array', cellDates: true });
      const ws = wb.Sheets['Export'] || wb.Sheets[wb.SheetNames[0]]; const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
      const objs = rowsToObjs(rows); if (objs.length && 'Net Food Sales' in objs[0] && 'Store Location' in objs[0]) return { kind: 'pbi', objs, size: f.size };
      return { kind: 'unknown', note: 'Excel file without an “Export” sheet / Net Food Sales column' };
    }
    const text = (await f.text()).replace(/^﻿/, ''); const rows = parseCSV(text);
    if (rows.some(r => r[0] === 'Total Income' || /Profit and Loss/i.test(r.join(' ')))) return { kind: 'qbo', rows };
    const objs = rowsToObjs(rows); const H = Object.keys(objs[0] || {});
    if (H.includes('Sales (excl. tax)')) return { kind: 'ue', objs };
    if (H.includes('Store name') && H.includes('Subtotal')) return { kind: 'dd', objs };
    if (H.includes('Restaurant') && H.includes('Subtotal')) return { kind: 'gh', objs };
    if (/cater/i.test(f.name) || H.some(h => /ezcater|caterer/i.test(h))) return { kind: 'ez', objs };
    return { kind: 'unknown', note: 'Columns not recognised: ' + H.slice(0, 6).join(', ') };
  }
  const KIND = { pbi: 'Power BI sales summary', dd: 'DoorDash', gh: 'GrubHub', ue: 'Uber Eats', ez: 'EZ Cater', qbo: 'QuickBooks P&L (check only)', unknown: 'Not recognised' };
  function computeDT(files) {
    const stores = G.salons.map(s => s.salon_no); const data = {}; const warn = [];
    const pbi = files.find(x => x.kind === 'pbi'); if (!pbi) throw new Error('The Power BI sales summary (.xlsx) is required.');
    const dates = pbi.objs.map(o => o.Date).filter(Boolean).map(v => v instanceof Date ? v : typeof v === 'number' ? new Date(Math.round((v - 25569) * 86400000) + 43200000) : new Date(v)).filter(x => !isNaN(x) && x.getFullYear() > 2000);
    if (!dates.length) throw new Error('No dates found in the Power BI file (Date column).');
    const mk = dates.map(x => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0')); const month = mk.sort((a, b) => mk.filter(v => v === b).length - mk.filter(v => v === a).length)[0];
    if (new Set(mk).size > 1) warn.push('The Power BI file has dates from more than one month — only ' + month + ' should be in it.');
    pbi.objs.forEach(o => { const k = sid(o['Store Location']); if (!k || !stores.includes(k)) return; data[k] = data[k] || { food: 0, ez: 0, ue: 0, gh: 0, dd: 0 }; data[k].food += num(o['Net Food Sales']); });
    const add = (kind, keyFn, amtCol) => { const f = files.find(x => x.kind === kind); if (!f) { if (kind !== 'ez') warn.push(KIND[kind] + ' file is missing — counted as $0.'); return; } f.objs.forEach(o => { const k = keyFn(o); if (k && data[k]) data[k][kind] += num(o[amtCol]); else if (k && !stores.includes(k)) warn.push(KIND[kind] + ': unknown store ' + k); }); };
    add('dd', o => { const mm = /\((\d{3,4})\)/.exec(String(o['Store name'] || '')); return mm ? String(Number(mm[1])) : sid(o['Merchant store ID']); }, 'Subtotal');
    add('gh', o => sid(o['Restaurant']), 'Subtotal');
    add('ue', o => { const mm = /\| (\d{3,4})\)/.exec(String(o['Store Name'] || '')); return mm ? String(Number(mm[1])) : sid(o['Store ID'] || o['External Store ID']); }, 'Sales (excl. tax)');
    const ez = files.find(x => x.kind === 'ez'); if (ez) { const col = Object.keys(ez.objs[0] || {}).find(h => /subtotal|food|sales/i.test(h)); ez.objs.forEach(o => { const k = sid(Object.values(o).join(' ')); if (k && data[k] && col) data[k].ez += num(o[col]); }); if (!col) warn.push('EZ Cater: no subtotal column found — check it.'); }
    stores.forEach(k => { if (!data[k]) warn.push('Store ' + k + ' is not in the Power BI file.'); });
    const mon = month + '-01';
    Object.entries(data).forEach(([k, x]) => { Object.keys(x).forEach(c => x[c] = Math.round(x[c] * 100) / 100); x.net = Math.round((x.food - x.ez - x.ue - x.gh - x.dd) * 100) / 100; x.rate = rateFor(k, mon); x.due = x.rate != null ? Math.round(x.net * x.rate * 100) / 100 : null; });
    let qv = null; const q = files.find(x => x.kind === 'qbo');
    if (q) { try { const hi = q.rows.findIndex(r => r.filter(v => sid(v)).length >= 5); const H = q.rows[hi]; const col = {}; H.forEach((v, i) => { const k = sid(v); if (k && data[k] && col[k] == null) col[k] = i; });
      const ti = q.rows.find(r => String(r[0]).trim() === 'Total Income'); const oi = q.rows.find(r => /40600/.test(r[0] + ' ' + r[1]) && /Other Income/i.test(r[0] + ' ' + r[1]));
      qv = { stores: {} }; Object.entries(col).forEach(([k, i]) => { qv.stores[k] = { qbo: Math.round((num(ti && ti[i]) - num(oi && oi[i])) * 100) / 100, pbi: data[k].food }; }); } catch (er) { warn.push('Couldn’t read the QuickBooks P&L: ' + er.message); } }
    return { month: mon, data, warn, qv };
  }
  function openUploadDT() {
    openModal(`<h2 style="margin-top:0">Del Taco — upload the month's files</h2>
      <p class="hint">Drop all of them at once: <b>Power BI sales summary</b> (.xlsx, Export sheet), <b>DoorDash</b>, <b>Uber Eats</b> and <b>GrubHub</b> CSVs — plus EZ Cater if there was any, and the <b>QuickBooks P&L</b> CSV if you want the sales check. Each file is recognised by its columns and the numbers are shown before anything is saved.</p>
      <label class="gt-drop" id="gtDrop">Drop the files here or <u>choose files</u><input type="file" id="gtFile" multiple accept=".csv,.xlsx,.xls" style="display:none"></label>
      <div id="gtPrev"></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn" id="gtCancel">Cancel</button><button class="btn primary" id="gtSave" disabled>Save month</button></div>`);
    let files = [], res = null, existing = [];
    const drop = $('gtDrop'); $('gtCancel').onclick = closeModal;
    $('gtFile').onchange = ev => take([...ev.target.files]);
    drop.ondragover = ev => { ev.preventDefault(); drop.classList.add('over'); }; drop.ondragleave = () => drop.classList.remove('over');
    drop.ondrop = ev => { ev.preventDefault(); drop.classList.remove('over'); take([...ev.dataTransfer.files]); };
    async function take(list) {
      const pv = $('gtPrev'); $('gtSave').disabled = true; pv.innerHTML = '<p class="hint">Reading…</p>';
      for (const f of list) { try { const r = await readDTFile(f); r.file = f; files = files.filter(x => x.kind === 'unknown' || x.kind !== r.kind); files.push(r); } catch (er) { files.push({ kind: 'unknown', file: f, note: er.message }); } }
      let h = `<table class="tbl" style="margin:10px 0"><thead><tr><th>File</th><th>Recognised as</th></tr></thead><tbody>${files.map(x => `<tr><td class="small">${e(x.file.name)}</td><td>${x.kind === 'unknown' ? `<span class="gt-bad">${e(KIND.unknown)}</span> <span class="small muted">${e(x.note || '')}</span>` : e(KIND[x.kind])}</td></tr>`).join('')}</tbody></table>`;
      try { res = computeDT(files); } catch (er) { pv.innerHTML = h + `<div class="gt-err">${e(er.message)}</div>`; return; }
      const ex = await sb.from('acct_grt_entries').select('*').eq('brand', 'deltaco').eq('month', res.month); existing = ex.data || [];
      const M = G.months.find(x => x.month === res.month);
      h += `<p style="margin:8px 0"><b>${monLabel(res.month)}</b>${existing.length ? ' — already saved; saving replaces it' + (M && M.status === 'sent' ? ' (already filed — Claude will flag the change)' : '') : ''}</p>`;
      res.warn.forEach(w => h += `<div class="gt-warn">${e(w)}</div>`);
      let tN = 0, tD = 0;
      h += `<div class="scroll" style="max-height:330px"><table class="tbl"><thead><tr><th>Store</th><th class="n">Food</th><th class="n">DSP</th><th class="n">Net taxable</th><th class="n">Rate</th><th class="n">GRT due</th></tr></thead><tbody>`;
      G.salons.forEach(s => { const x = res.data[s.salon_no]; if (!x) return; const old = existing.find(y => y.salon_no === s.salon_no); const diff = old && Math.abs(Number(old.grt_due) - x.due) > 0.005; tN += x.net; tD += x.due || 0;
        h += `<tr${diff ? ' style="background:#FFF2CC"' : ''}><td>${e(s.salon_name)}${diff ? `<div class="small gt-bad">was ${m(old.grt_due)}</div>` : ''}</td><td class="n">${m(x.food)}</td><td class="n">${m(x.ez + x.ue + x.gh + x.dd)}</td><td class="n">${m(x.net)}</td><td class="n">${x.rate != null ? pct(x.rate) : '<span class="gt-bad">no rate</span>'}</td><td class="n">${m(x.due)}</td></tr>`; });
      h += `<tr class="total"><td>Total</td><td></td><td></td><td class="n">${m(tN)}</td><td></td><td class="n">${m(tD)}</td></tr></tbody></table></div>`;
      if (res.qv) h += `<p class="small muted">QuickBooks P&L check included (${Object.keys(res.qv.stores).length} stores).</p>`;
      pv.innerHTML = h;
      const missing = G.salons.filter(s => !res.data[s.salon_no]).length;
      $('gtSave').disabled = !!missing; $('gtSave').textContent = (existing.length ? 'Replace ' : 'Save ') + monLabel(res.month);
    }
    $('gtSave').onclick = async () => {
      const b = $('gtSave'); b.disabled = true; b.textContent = 'Saving…';
      try {
        const { data: { session } } = await sb.auth.getSession(); const email = ((typeof S !== 'undefined' && S.me) || {}).email || session.user.email; const now = new Date().toISOString();
        const stamp = Date.now(); const paths = [];
        for (const x of files.filter(x => x.kind !== 'unknown')) { const p = `grt/deltaco/${res.month.slice(0, 7)}/${stamp}-${x.kind}-${x.file.name.replace(/[^\w.() -]+/g, '_').slice(-80)}`; const up = await sb.storage.from('acct-uploads').upload(p, x.file, { upsert: false }); if (up.error) throw up.error; paths.push(p); }
        const M = G.months.find(x => x.month === res.month);
        const mrow = { period_text: monLabel(res.month), source_file: files.filter(x => x.kind !== 'unknown').map(x => x.file.name).join(' · '), csv_path: paths.join('\n'), uploaded_email: email, uploaded_at: now, status: 'uploaded', updated_at: now, qbo_variance: res.qv,
          note: (M ? `Re-uploaded by ${email} — ` : '') + 'Waiting for Claude to build the month tab in 2026 Monthly Calculations.' + (res.warn.length ? ' Warnings: ' + res.warn.join(' / ') : '') };
        const r1 = M ? await sb.from('acct_grt_months').update(mrow).eq('brand', 'deltaco').eq('month', res.month) : await sb.from('acct_grt_months').insert({ brand: 'deltaco', month: res.month, ...mrow });
        if (r1.error) throw r1.error;
        for (const s of G.salons) {
          const x = res.data[s.salon_no]; if (!x) continue;
          const vals = { service: x.net, product: 0, rate: x.rate, grt_due: x.due, detail: { food: x.food, ez: x.ez, ue: x.ue, gh: x.gh, dd: x.dd }, workbook_status: 'Waiting for Drive update', updated_at: now };
          const old = existing.find(y => y.salon_no === s.salon_no);
          const r2 = old ? await sb.from('acct_grt_entries').update(vals).eq('id', old.id) : await sb.from('acct_grt_entries').insert({ brand: 'deltaco', month: res.month, salon_no: s.salon_no, ...vals });
          if (r2.error) throw r2.error;
        }
        closeModal(); toastf(`${monLabel(res.month)} saved — Claude will build the workbook tab`, 5000); G.month = res.month; G.view = 'month'; render();
      } catch (er) { b.disabled = false; b.textContent = 'Try again'; $('gtPrev').insertAdjacentHTML('afterbegin', `<div class="gt-err">Couldn’t save: ${e(er.message)}</div>`); }
    };
  }

  // ---------------------------------------------------------------- upload
  function parseCSV(text) {
    const rows = []; let row = [], f = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
      else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; } else f += c;
    }
    if (f !== '' || row.length) { row.push(f); rows.push(row); }
    return rows;
  }
  function parseSummary(text) {
    const rows = parseCSV(text.replace(/^﻿/, '')); const out = {}; let cur = null, period = null; const warn = [];
    for (const r of rows) {
      if (r[0] === 'Salon Summary Report - Calendar Month') { cur = r[1]; period = r[2]; }
      else if (r[0] === 'Totals/Averages' && cur) {
        const mm = /#(\d{4})/.exec(cur); if (!mm) { warn.push('No salon number in “' + cur + '”'); cur = null; continue; }
        const [svc, prod, tot] = r.slice(1, 4).map(x => Math.round(parseFloat(String(x).replace(/,/g, '')) * 100) / 100);
        if (Math.abs(svc + prod - tot) > 0.011) warn.push(`${cur}: service + product (${m(svc + prod)}) ≠ total sales (${m(tot)})`);
        out[mm[1]] = { name: cur.split(' #')[0], num: mm[1], svc, prod, total: tot }; cur = null;
      }
    }
    const dd = [...String(period || '').matchAll(/(\d{1,2})\/(\d{1,2})\/(\d{4})/g)];
    if (!dd.length) throw new Error('This doesn’t look like the “Salon Summary - Calendar Month” report — no report period found.');
    const [a, b] = [dd[0], dd[dd.length - 1]]; const mo = Number(a[1]), y = Number(a[3]);
    const last = new Date(y, mo, 0).getDate();
    if (a[2] !== '1' || Number(b[1]) !== mo || Number(b[3]) !== y || Number(b[2]) !== last) throw new Error(`The report covers ${period} — it must be one full calendar month (the 1st to the ${last}th).`);
    return { month: `${y}-${String(mo).padStart(2, '0')}-01`, period, salons: out, warn };
  }

  function openUpload() {
    openModal(`<h2 style="margin-top:0">Upload the Salon Summary</h2>
      <p class="hint">In the Great Clips reports, run <b>Salon Summary – Calendar Month</b> for all 15 salons for last month and export it as CSV. Drop it here — the numbers are checked before anything is saved.</p>
      <label class="gt-drop" id="gtDrop">Drop the CSV here or <u>choose a file</u><input type="file" id="gtFile" accept=".csv,text/csv" style="display:none"></label>
      <div id="gtPrev"></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn" id="gtCancel">Cancel</button><button class="btn primary" id="gtSave" disabled>Save month</button></div>`);
    let parsed = null, file = null, existing = [];
    const drop = $('gtDrop');
    $('gtCancel').onclick = closeModal;
    $('gtFile').onchange = ev => ev.target.files[0] && take(ev.target.files[0]);
    drop.ondragover = ev => { ev.preventDefault(); drop.classList.add('over'); };
    drop.ondragleave = () => drop.classList.remove('over');
    drop.ondrop = ev => { ev.preventDefault(); drop.classList.remove('over'); ev.dataTransfer.files[0] && take(ev.dataTransfer.files[0]); };
    async function take(f) {
      file = f; parsed = null; $('gtSave').disabled = true; const pv = $('gtPrev');
      try { parsed = parseSummary(await f.text()); } catch (er) { pv.innerHTML = `<div class="gt-err">${e(er.message)}</div>`; return; }
      const known = G.salons.map(s => s.salon_no), got = Object.keys(parsed.salons);
      const missing = known.filter(k => !got.includes(k)), extra = got.filter(k => !known.includes(k));
      const ex = await sb.from('acct_grt_entries').select('*').eq('brand', 'greatclips').eq('month', parsed.month); existing = ex.data || [];
      const M = G.months.find(x => x.month === parsed.month);
      let h = `<p style="margin:12px 0 6px"><b>${monLabel(parsed.month)}</b> · ${e(parsed.period)} · ${got.length} salons · ${e(f.name)}</p>`;
      parsed.warn.forEach(w => h += `<div class="gt-warn">${e(w)}</div>`);
      if (missing.length) h += `<div class="gt-err">Missing from the report: ${missing.map(k => e((salon(k) || {}).salon_name + ' #' + k)).join(', ')}. Re-run the report for all 15 salons.</div>`;
      if (extra.length) h += `<div class="gt-warn">Not set up for GRT yet (will be skipped — tell Claude): ${extra.map(k => e(parsed.salons[k].name + ' #' + k)).join(', ')}</div>`;
      const changed = existing.filter(x => { const p = parsed.salons[x.salon_no]; return p && (Math.abs(p.svc - x.service) > 0.005 || Math.abs(p.prod - x.product) > 0.005); });
      if (existing.length && !changed.length) h += `<div class="gt-warn">${monLabel(parsed.month)} is already saved with these exact numbers — nothing will change.</div>`;
      if (changed.length) h += `<div class="gt-err">${monLabel(parsed.month)} is already saved and ${changed.length} salon(s) differ (shown below). Saving replaces them${M && M.status === 'sent' ? ' — Alejandra already has this month, so Claude will re-send a corrected confirmation' : ''}.</div>`;
      let tg = 0, tt = 0;
      h += `<div class="scroll" style="max-height:340px"><table class="tbl"><thead><tr><th>Salon</th><th class="n">Service</th><th class="n">Product</th><th class="n">Gross</th><th class="n">Rate</th><th class="n">GRT due</th></tr></thead><tbody>`;
      G.salons.forEach(s => {
        const p = parsed.salons[s.salon_no]; if (!p) return; const rt = rateFor(s.salon_no, parsed.month); const g = Math.round((p.svc + p.prod) * 100) / 100, due = rt != null ? Math.round(g * rt * 100) / 100 : null;
        tg += g; tt += due || 0; const old = existing.find(x => x.salon_no === s.salon_no); const diff = old && (Math.abs(old.service - p.svc) > 0.005 || Math.abs(old.product - p.prod) > 0.005);
        h += `<tr${diff ? ' style="background:#FFF2CC"' : ''}><td>${e(s.salon_name)} <span class="muted small">#${s.salon_no}</span>${diff ? `<div class="small gt-bad">was ${m(old.service)} / ${m(old.product)}</div>` : ''}</td><td class="n">${m(p.svc)}</td><td class="n">${m(p.prod)}</td><td class="n">${m(g)}</td><td class="n">${rt != null ? pct(rt) : '<span class="gt-bad">no rate</span>'}</td><td class="n">${m(due)}</td></tr>`;
      });
      h += `<tr class="total"><td>Total</td><td></td><td></td><td class="n">${m(tg)}</td><td></td><td class="n">${m(tt)}</td></tr></tbody></table></div>`;
      pv.innerHTML = h;
      $('gtSave').disabled = !!missing.length || (existing.length && !changed.length);
      $('gtSave').textContent = changed.length ? 'Replace ' + monLabel(parsed.month) : 'Save ' + monLabel(parsed.month);
    }
    $('gtSave').onclick = async () => {
      const b = $('gtSave'); b.disabled = true; b.textContent = 'Saving…';
      try {
        const { data: { session } } = await sb.auth.getSession(); const email = ((typeof S !== 'undefined' && S.me) || {}).email || session.user.email; const now = new Date().toISOString();
        const path = 'grt/' + parsed.month.slice(0, 7) + '-' + Date.now() + '-' + file.name.replace(/[^\w.() -]+/g, '_').slice(-80);
        const up = await sb.storage.from('acct-uploads').upload(path, file, { contentType: 'text/csv', upsert: false }); if (up.error) throw up.error;
        const M = G.months.find(x => x.month === parsed.month);
        const changedN = existing.filter(x => { const p = parsed.salons[x.salon_no]; return p && (Math.abs(p.svc - x.service) > 0.005 || Math.abs(p.prod - x.product) > 0.005); }).length;
        const mrow = { period_text: parsed.period, source_file: file.name, csv_path: path, uploaded_email: email, uploaded_at: now, status: 'uploaded', updated_at: now,
          note: M ? `Re-uploaded by ${email} — ${changedN} salon(s) changed; Claude will update the Drive workbooks${M.status === 'sent' ? ' and re-send Alejandra’s confirmation' : ''}.` : 'Waiting for Claude to update the Drive workbooks and email Alejandra.' };
        const r1 = M ? await sb.from('acct_grt_months').update(mrow).eq('brand', 'greatclips').eq('month', parsed.month) : await sb.from('acct_grt_months').insert({ month: parsed.month, ...mrow });
        if (r1.error) throw r1.error;
        for (const s of G.salons) {
          const p = parsed.salons[s.salon_no]; if (!p) continue; const rt = rateFor(s.salon_no, parsed.month);
          const vals = { service: p.svc, product: p.prod, rate: rt, grt_due: rt != null ? Math.round((p.svc + p.prod) * rt * 100) / 100 : null, workbook_status: 'Waiting for Drive update', updated_at: now };
          const old = existing.find(x => x.salon_no === s.salon_no);
          const r2 = old ? await sb.from('acct_grt_entries').update(vals).eq('id', old.id) : await sb.from('acct_grt_entries').insert({ month: parsed.month, salon_no: s.salon_no, ...vals });
          if (r2.error) throw r2.error;
        }
        closeModal(); toastf(`${monLabel(parsed.month)} saved — Claude will update the Drive workbooks and email Alejandra`, 5000);
        G.month = parsed.month; G.view = 'month'; render();
      } catch (er) { b.disabled = false; b.textContent = 'Try again'; $('gtPrev').insertAdjacentHTML('afterbegin', `<div class="gt-err">Couldn’t save: ${e(er.message)}</div>`); }
    };
  }

  let tries = 0; const t = setInterval(() => { tries++; if ($('tabs') && document.querySelector('main') && typeof sb !== 'undefined') { clearInterval(t); init(); } if (tries > 60) clearInterval(t); }, 300);
})();
