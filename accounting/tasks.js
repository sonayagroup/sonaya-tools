/* Accounting add-on: "Tasks" tab (accounting/tasks.js). Added 2026-12-14 for Pranav.
   Recurring tasks are open or done (no pipeline). Templates in acct_task_templates; each period's task in acct_tasks.
   acct_tasks_refresh() creates the coming tasks and closes the ones whose work the dashboard can prove (GRT, Chase).
   Claude closes its other tasks during its runs. */
(function () {
  const $ = id => document.getElementById(id);
  const e = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DOW = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const PEOPLE = { 'pranav@sonayagroup.com': 'Pranav', 'ale@sonayagroup.com': 'Alejandra' };
  const OWNERS = ['Alejandra', 'Pranav', 'Claude'];
  const today = () => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`; };
  const addDays = (iso, k) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + k); return d.toISOString().slice(0, 10); };
  const fd = iso => iso ? new Date(String(iso).length === 10 ? iso + 'T12:00:00' : iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : '';
  const fdt = iso => iso ? new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
  const toast = (t, ms) => (typeof window.toast === 'function' ? window.toast(t, ms) : console.log(t));
  const me = () => (typeof S !== 'undefined' && S.me) || {};
  const myName = () => PEOPLE[(me().email || '').toLowerCase()] || null;
  const isOwnerRole = () => (me().role || '') === 'owner';
  const ord = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
  function schedText(s) {
    s = s || {}; const roll = s.roll === 'next' ? ' (next business day)' : '';
    switch (s.type) {
      case 'daily': return 'Every day';
      case 'weekdays': return (s.days && s.days.length && s.days.join() !== '1,2,3,4,5') ? 'Every ' + s.days.map(d => DOW[d]).join(', ') : 'Every weekday';
      case 'weekly': return 'Every ' + DOW[s.dow];
      case 'biweekly': return s.anchor ? 'Every other ' + DOW[new Date(s.anchor + 'T12:00:00').getDay() || 7] + ' (from ' + fd(s.anchor) + ')' : 'Every other week — needs a date';
      case 'monthly': return 'Monthly on the ' + ord(+s.day) + roll;
      case 'monthly_dow_after': return 'Monthly, first ' + DOW[s.dow] + ' on/after the ' + ord(+s.day);
      case 'yearly': return 'Yearly: ' + (s.dates || []).map(x => new Date('2026-' + x + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })).join(', ');
      case 'once': return 'Once: ' + fd(s.date);
      case 'covered': return 'Covered by the daily run';
      default: return 'Needs a date' + (s.needs ? ' (' + s.needs + ')' : '');
    }
  }
  const st = document.createElement('style');
  st.textContent = `
  .tk-head{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin-bottom:14px}
  .tk-head h2{margin:0}
  .tk-seg{display:inline-flex;background:#eef1f5;border-radius:10px;padding:3px}
  .tk-seg button{border:0;background:transparent;padding:6px 14px;border-radius:8px;font-weight:600;font-size:13px;color:#42505f;cursor:pointer}
  .tk-seg button.on{background:#fff;color:#1F3864;box-shadow:0 1px 2px rgba(0,0,0,.12)}
  .tk-seg .n{font-weight:500;color:#8a94a0;margin-left:5px}
  .tk-seg button.on .n{color:#6b7480}
  .tk-act{margin-left:auto}
  .tk-filt{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:10px 0 4px;border-top:1px solid #eef0f3}
  .tk-chip{display:inline-flex;align-items:center;gap:6px;border:1px solid #dfe3e8;background:#fff;border-radius:999px;padding:3px 11px 3px 4px;font-size:12.5px;font-weight:600;color:#42505f;cursor:pointer}
  .tk-chip.all{padding:4px 12px}
  .tk-chip.on{border-color:#1F3864;background:#1F3864;color:#fff}
  .tk-chip .c{font-weight:500;opacity:.7}
  .tk-filt select{margin-left:auto;padding:5px 8px;border:1px solid #dfe3e8;border-radius:8px;font-size:12.5px;color:#42505f;background:#fff}
  .tk-av{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;font-size:11px;font-weight:700;flex:none}
  .tk-av-Claude{background:#EDE4F8;color:#5B2C91}.tk-av-Alejandra{background:#DCE9F8;color:#1F4E89}.tk-av-Pranav{background:#FBE7D6;color:#8A4A12}
  .tk-chip.on .tk-av{box-shadow:0 0 0 2px #fff}
  .tk-grp{display:flex;align-items:center;gap:8px;margin:18px 0 6px;font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:#8a94a0}
  .tk-grp.red{color:#B42318}.tk-grp .n{background:#eef1f5;color:#6b7480;border-radius:999px;padding:0 7px;font-size:11px}
  .tk-grp.red .n{background:#FDE8E8;color:#B42318}
  .tk-list{border:1px solid #e8eaed;border-radius:10px;overflow:hidden;background:#fff}
  .tk-item{border-top:1px solid #f0f2f5}.tk-item:first-child{border-top:0}
  .tk-line{display:flex;align-items:center;gap:12px;padding:9px 14px;min-height:24px}
  .tk-line:hover{background:#fafbfc}
  .tk-ck{width:18px;height:18px;border:2px solid #c3cad3;border-radius:50%;background:#fff;cursor:pointer;flex:none;display:flex;align-items:center;justify-content:center;color:#fff;font-size:11px;padding:0}
  .tk-ck:hover{border-color:#2e7d32;color:#2e7d32}
  .tk-ck.dn{background:#2e7d32;border-color:#2e7d32;color:#fff}
  .tk-body{flex:1;min-width:0;cursor:pointer}
  .tk-t{color:#1c2430;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .tk-sub{font-size:12px;color:#8a94a0;margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .tk-item.dn .tk-t{color:#8a94a0;text-decoration:line-through}
  .tk-auto{font-size:11px;color:#6b4fa0;background:#F4EEFB;border-radius:4px;padding:0 5px;margin-left:6px;font-weight:600}
  .tk-due{font-size:12.5px;color:#6b7480;white-space:nowrap;min-width:84px;text-align:right}
  .tk-due.red{color:#B42318;font-weight:600}.tk-due.today{color:#1F3864;font-weight:600}
  .tk-chev{color:#b0b8c2;font-size:11px;width:12px;transition:transform .15s}
  .tk-item.open .tk-chev{transform:rotate(90deg)}
  .tk-det{display:none;padding:0 14px 12px 44px;font-size:12.5px;color:#42505f}
  .tk-item.open .tk-det{display:block}
  .tk-det .how{white-space:pre-wrap;background:#f7f8fa;border-radius:8px;padding:8px 10px;margin-bottom:6px}
  .tk-det a{margin-right:12px}
  .tk-empty{padding:28px;text-align:center;color:#8a94a0}
  .tk-need{font-size:11px;font-weight:700;color:#8a5a00;background:#FFF1D6;border-radius:4px;padding:1px 6px}
  .tk-rec .tk-line{cursor:default}.tk-rec.edit .tk-line{cursor:pointer}
  .tk-sched{font-size:12.5px;color:#6b7480;white-space:nowrap;text-align:right}
  .tk-strip{display:flex;gap:10px;align-items:center;padding:9px 14px;border-radius:10px;margin-bottom:12px;background:#F4F6FA;border:1px solid #e3e7ee;font-size:13.5px}
  .tk-strip.red{background:#FFF5F6;border-color:#FFC7CE}.tk-strip b{color:#1F3864}
  .tk-undo{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#1c2430;color:#fff;border-radius:10px;padding:10px 14px;font-size:13.5px;display:flex;gap:14px;align-items:center;box-shadow:0 6px 20px rgba(0,0,0,.2);z-index:999}
  .tk-undo button{background:none;border:0;color:#9EC1FF;font-weight:700;cursor:pointer;font-size:13.5px}`;
  document.head.appendChild(st);

  let view = 'open', fOwner = '', fCo = '', tasks = [], templates = [];
  const openIds = new Set();
  const av = o => `<span class="tk-av tk-av-${e(o)}" title="${e(o)}">${e((o || '?')[0])}</span>`;
  const AUTO_TXT = { grt_gc_upload: 'when the month is uploaded on the GRT tab', grt_dt_upload: 'when the month is uploaded on the GRT tab', grt_gc_filed: 'when every salon is marked filed', grt_dt_filed: 'when it is marked filed', grt_gc_paid: 'when every salon shows paid', grt_dt_paid: 'when it shows paid', chase_tie: 'when the Chase tab ties out and every entry is in QuickBooks' };

  function init() {
    const nav = $('tabs'), main = document.querySelector('main');
    if (!nav || !main || $('tab-tasks')) return;
    const btn = document.createElement('button'); btn.dataset.tab = 'tasks'; btn.type = 'button';
    btn.innerHTML = 'Tasks<span class="count hidden" id="tasksCount"></span>';
    nav.insertBefore(btn, nav.querySelector('[data-tab=bank]') || null);
    const sec = document.createElement('section'); sec.id = 'tab-tasks'; sec.className = 'hidden';
    const foot = $('syncFoot'); foot ? main.insertBefore(sec, foot) : main.appendChild(sec);
    btn.addEventListener('click', () => {
      window.scrollTo(0, 0);
      nav.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === btn));
      main.querySelectorAll(':scope > section[id^="tab-"]').forEach(s => s.classList.toggle('hidden', s !== sec));
      const hs = $('histSw'); if (hs) hs.classList.add('hidden');
      const sel = $('selCompany'); if (sel && sel.parentElement) sel.parentElement.classList.add('hidden');
      try { history.replaceState(null, '', '#tasks'); } catch (er) {}
      load(true);
    });
    nav.addEventListener('click', ev => { const b = ev.target.closest('button'); if (b && b !== btn) { sec.classList.add('hidden'); const sel = $('selCompany'); if (sel && sel.parentElement && b.dataset.tab !== 'cam' && b.dataset.tab !== 'users') sel.parentElement.classList.remove('hidden'); } }, true);
    if (location.hash === '#tasks') setTimeout(() => btn.click(), 1200);
    setTimeout(() => load(false), 1500);
  }

  async function load(show) {
    if (typeof sb === 'undefined') return;
    try { await sb.rpc('acct_tasks_refresh'); } catch (er) {}
    const since = addDays(today(), -60);
    const [t, tp] = await Promise.all([
      sb.from('acct_tasks').select('*').or(`status.eq.open,done_at.gte.${since}`).order('due_date', { ascending: true }).limit(1000),
      sb.from('acct_task_templates').select('*').order('sort'),
    ]);
    if (t.error) { if (show) $('tab-tasks').innerHTML = `<div class="card"><h2>Couldn’t load tasks</h2><p class="hint">${e(t.error.message)}</p></div>`; return; }
    tasks = t.data || []; templates = tp.data || [];
    badge(); if (window.TasksStrip) TasksStrip();
    if (show || !$('tab-tasks').classList.contains('hidden')) render();
  }
  function badge() {
    const t = today(), n = tasks.filter(x => x.status === 'open' && x.due_date <= t && x.owner !== 'Claude').length, c = $('tasksCount');
    if (c) { c.textContent = n; c.classList.toggle('hidden', !n); }
  }
  // Daily Review card: today's progress ring + per-person bars + what's left
  const rst = document.createElement('style');
  rst.textContent = `
  .tkc{display:flex;gap:22px;align-items:center;flex-wrap:wrap;background:#fff;border:1px solid #e3e7ee;border-radius:14px;padding:16px 20px;margin-bottom:14px;box-shadow:0 1px 2px rgba(16,24,40,.04)}
  .tkc.late{border-color:#F5C2C0;background:linear-gradient(90deg,#FFF7F7,#fff 40%)}
  .tkc.alldone{border-color:#BFE3C4;background:linear-gradient(90deg,#F3FBF4,#fff 40%)}
  .tkc-ring{position:relative;width:84px;height:84px;flex:none}
  .tkc-ring svg{transform:rotate(-90deg)}
  .tkc-ring .ctr{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center}
  .tkc-ring .pct{font-size:20px;font-weight:800;color:#1F3864;line-height:1}
  .tkc-ring .of{font-size:11px;color:#8a94a0;margin-top:3px}
  .tkc-sum{min-width:170px}
  .tkc-sum h3{margin:0 0 3px;font-size:16px;color:#1F3864}
  .tkc-sum .s{font-size:13px;color:#6b7480}.tkc-sum .s b.red{color:#B42318}
  .tkc-ppl{display:flex;flex-direction:column;gap:7px;min-width:190px}
  .tkc-p{display:flex;align-items:center;gap:8px;font-size:12.5px;color:#42505f}
  .tkc-p .bar{flex:1;height:6px;background:#eef1f5;border-radius:999px;overflow:hidden;min-width:80px}
  .tkc-p .bar i{display:block;height:100%;border-radius:999px;background:#2E5496}
  .tkc-p .n{width:34px;text-align:right;font-variant-numeric:tabular-nums;color:#6b7480}
  .tkc-left{flex:1;min-width:260px;border-left:1px solid #eef0f3;padding-left:20px;display:flex;flex-direction:column;gap:4px}
  .tkc-left .hd{display:flex;justify-content:space-between;align-items:center;font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:#8a94a0;margin-bottom:2px}
  .tkc-it{display:flex;align-items:center;gap:9px;font-size:13px;color:#1c2430;padding:3px 0}
  .tkc-it .t{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .tkc-it .d{font-size:11.5px;color:#8a94a0;white-space:nowrap}.tkc-it .d.red{color:#B42318;font-weight:600}
  .tkc-it .tk-ck{width:16px;height:16px;font-size:9px}
  .tkc-more{font-size:12.5px}
  @media(max-width:760px){.tkc-left{border-left:0;padding-left:0}}`;
  document.head.appendChild(rst);

  function todaySet() {
    const t = today(), doneToday = x => x.status === 'done' && x.done_at && new Date(x.done_at).toLocaleDateString('en-CA') === t;
    return tasks.filter(x => x.due_date <= t && (x.status === 'open' || doneToday(x)));
  }
  function ring(pct, color, size) {
    const r = (size - 10) / 2, c = 2 * Math.PI * r, off = c * (1 - pct);
    return `<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="#eef1f5" stroke-width="9"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" style="transition:stroke-dashoffset .5s"/></svg>`;
  }
  window.TasksStrip = function () {
    const host = $('tab-todo'); if (!host || !tasks.length) return;
    const old = $('tkStrip'); if (old && !old.classList.contains('tkc')) old.remove();
    let el = $('tkStrip'); if (!el) { el = document.createElement('div'); el.id = 'tkStrip'; }
    if (host.firstChild !== el) host.insertBefore(el, host.firstChild);
    const t = today(), set = todaySet(), done = set.filter(x => x.status === 'done'), left = set.filter(x => x.status === 'open');
    const late = left.filter(x => x.due_date < t), total = set.length, pct = total ? done.length / total : 1;
    const color = !total || pct === 1 ? '#2e7d32' : late.length ? '#D9534F' : '#2E5496';
    const mine = myName();
    const ppl = OWNERS.map(o => { const a = set.filter(x => x.owner === o); return { o, n: a.length, d: a.filter(x => x.status === 'done').length }; }).filter(p => p.n);
    const order = (a, b) => (a.due_date < b.due_date ? -1 : a.due_date > b.due_date ? 1 : 0) || ((b.owner === mine) - (a.owner === mine));
    const show = left.slice().sort(order).slice(0, 5);
    el.className = 'tkc' + (total && pct === 1 ? ' alldone' : late.length ? ' late' : '');
    el.innerHTML = `
      <div class="tkc-ring">${ring(pct, color, 84)}<div class="ctr"><div class="pct">${total ? Math.round(pct * 100) + '%' : '✓'}</div><div class="of">${total ? done.length + ' of ' + total : 'none due'}</div></div></div>
      <div class="tkc-sum"><h3>${!total ? 'Nothing due today' : pct === 1 ? 'All done for today 🎉' : 'Today’s tasks'}</h3>
        <div class="s">${total && pct < 1 ? `${left.length} left${late.length ? ` · <b class="red">${late.length} overdue</b>` : ''}${mine ? ` · ${left.filter(x => x.owner === mine).length} yours` : ''}` : 'Nice work.'}</div></div>
      ${ppl.length ? `<div class="tkc-ppl">${ppl.map(p => `<div class="tkc-p">${av(p.o)}<span style="width:62px">${p.o}</span><span class="bar"><i style="width:${(p.d / p.n * 100).toFixed(0)}%;${p.d === p.n ? 'background:#2e7d32' : ''}"></i></span><span class="n">${p.d}/${p.n}</span></div>`).join('')}</div>` : ''}
      <div class="tkc-left"><div class="hd"><span>${left.length ? 'Still to do' : 'Up next'}</span><a href="#tasks" data-gototasks class="tkc-more" style="text-transform:none;letter-spacing:0;font-weight:600">Open Tasks →</a></div>
        ${left.length ? show.map(x => { const d = dueLabel(x.due_date); return `<div class="tkc-it"><button type="button" class="tk-ck" data-tkck="${x.id}" title="Mark done">✓</button><span class="t">${e(x.title)} <span class="muted" style="font-size:11.5px">· ${e(x.company)}</span></span>${av(x.owner)}<span class="d ${d.cls}">${d.txt}</span></div>`; }).join('') + (left.length > 5 ? `<div class="muted" style="font-size:12px">+ ${left.length - 5} more</div>` : '')
          : (() => { const nx = tasks.filter(x => x.status === 'open' && x.due_date > t).slice(0, 3); return nx.length ? nx.map(x => { const d = dueLabel(x.due_date); return `<div class="tkc-it"><span class="t">${e(x.title)} <span class="muted" style="font-size:11.5px">· ${e(x.company)}</span></span>${av(x.owner)}<span class="d">${d.txt}</span></div>`; }).join('') : '<div class="muted" style="font-size:13px">Nothing coming up.</div>'; })()}
      </div>`;
    el.querySelector('[data-gototasks]').onclick = ev => { ev.preventDefault(); document.querySelector('#tabs [data-tab=tasks]').click(); };
    el.querySelectorAll('[data-tkck]').forEach(b => b.onclick = ev => { ev.stopPropagation(); markDone(+b.dataset.tkck); });
  };

  function dueLabel(iso, done) {
    const t = today(), diff = Math.round((new Date(iso + 'T12:00:00') - new Date(t + 'T12:00:00')) / 864e5);
    if (done) return { txt: fd(iso), cls: '' };
    if (diff < 0) return { txt: diff === -1 ? '1 day late' : (-diff) + ' days late', cls: 'red' };
    if (diff === 0) return { txt: 'Today', cls: 'today' };
    if (diff === 1) return { txt: 'Tomorrow', cls: '' };
    if (diff < 7) return { txt: new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long' }), cls: '' };
    return { txt: new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), cls: '' };
  }
  const passOwner = x => !fOwner || x.owner === fOwner;
  const passCo = x => !fCo || x.company === fCo;

  function render() {
    const sec = $('tab-tasks'); if (!sec) return;
    const cos = [...new Set(templates.map(x => x.company))].sort((a, b) => (a === 'Cross-company') - (b === 'Cross-company'));
    const nOpen = tasks.filter(x => x.status === 'open').length, nRec = templates.filter(x => x.active).length;
    const pool = view === 'rec' ? templates.filter(x => x.active) : tasks.filter(x => x.status === (view === 'done' ? 'done' : 'open'));
    const cnt = o => pool.filter(x => (!o || x.owner === o) && passCo(x)).length;
    const action = view === 'rec' ? (isOwnerRole() ? '<button class="btn primary" data-tkedit="0">+ New recurring task</button>' : '') : '<button class="btn primary" id="tkAdd">+ Add task</button>';
    let h = `<div class="card">
      <div class="tk-head"><h2>Tasks</h2>
        <div class="tk-seg">${[['open', 'Open', nOpen], ['done', 'Done', ''], ['rec', 'Recurring', nRec]].map(([k, l, n]) => `<button type="button" data-tkv="${k}" class="${view === k ? 'on' : ''}">${l}${n !== '' ? `<span class="n">${n}</span>` : ''}</button>`).join('')}</div>
        <span class="tk-act">${action}</span></div>
      <div class="tk-filt">
        <button type="button" class="tk-chip all${!fOwner ? ' on' : ''}" data-tkown="">Everyone <span class="c">${cnt('')}</span></button>
        ${OWNERS.map(o => `<button type="button" class="tk-chip${fOwner === o ? ' on' : ''}" data-tkown="${o}">${av(o)}${o}${o === myName() ? ' (me)' : ''} <span class="c">${cnt(o)}</span></button>`).join('')}
        <select id="tkCo"><option value="">All companies</option>${cos.map(c => `<option${fCo === c ? ' selected' : ''}>${e(c)}</option>`).join('')}</select>
      </div>`;
    h += view === 'open' ? openHtml() : view === 'done' ? doneHtml() : recHtml();
    sec.innerHTML = h + '</div>';
    sec.querySelectorAll('[data-tkv]').forEach(b => b.onclick = () => { view = b.dataset.tkv; render(); });
    sec.querySelectorAll('[data-tkown]').forEach(b => b.onclick = () => { fOwner = b.dataset.tkown; render(); });
    $('tkCo').onchange = ev => { fCo = ev.target.value; render(); };
    if ($('tkAdd')) $('tkAdd').onclick = addOneOff;
    sec.querySelectorAll('[data-tkck]').forEach(b => b.onclick = ev => { ev.stopPropagation(); markDone(+b.dataset.tkck); });
    sec.querySelectorAll('[data-tkun]').forEach(b => b.onclick = ev => { ev.stopPropagation(); reopen(+b.dataset.tkun); });
    sec.querySelectorAll('[data-tkopen]').forEach(b => b.onclick = () => { const id = b.dataset.tkopen; openIds.has(id) ? openIds.delete(id) : openIds.add(id); b.closest('.tk-item').classList.toggle('open'); });
    sec.querySelectorAll('[data-tkedit]').forEach(b => b.onclick = ev => { ev.stopPropagation(); editTemplate(+b.dataset.tkedit); });
    sec.querySelectorAll('[data-tknote]').forEach(b => b.onclick = ev => { ev.preventDefault(); addNote(+b.dataset.tknote); });
    sec.querySelectorAll('[data-tkmove]').forEach(b => b.onclick = ev => { ev.preventDefault(); moveDate(+b.dataset.tkmove); });
  }

  function item(x) {
    const done = x.status === 'done', d = dueLabel(x.due_date, done), tp = templates.find(y => y.id === x.template_id) || {};
    const auto = x.auto_key && AUTO_TXT[x.auto_key];
    const sub = done
      ? `Done ${fdt(x.done_at)} by ${e(PEOPLE[(x.done_email || '').toLowerCase()] || (x.done_email === 'claude' ? 'Claude' : x.done_email || ''))}${x.done_note ? ' — ' + e(x.done_note) : ''}`
      : e(x.company);
    const det = [
      tp.how ? `<div class="how">${e(tp.how)}</div>` : '',
      auto && !done ? `<div style="margin-bottom:6px">Closes automatically ${e(auto)}.</div>` : '',
      tp.schedule ? `<div class="muted" style="margin-bottom:6px">${e(schedText(tp.schedule))} · ${e(x.owner)}</div>` : `<div class="muted" style="margin-bottom:6px">One-off · ${e(x.owner)}</div>`,
      done ? `<a href="javascript:void 0" data-tkun="${x.id}">Reopen</a>` : `<a href="javascript:void 0" data-tknote="${x.id}">Done with a note…</a><a href="javascript:void 0" data-tkmove="${x.id}">Change due date</a>`,
    ].join('');
    const k = 't' + x.id;
    return `<div class="tk-item${done ? ' dn' : ''}${openIds.has(k) ? ' open' : ''}"><div class="tk-line">
      <button type="button" class="tk-ck${done ? ' dn' : ''}" ${done ? `data-tkun="${x.id}" title="Reopen"` : `data-tkck="${x.id}" title="Mark done"`}>✓</button>
      <div class="tk-body" data-tkopen="${k}"><div class="tk-t">${e(x.title)}${auto && !done ? '<span class="tk-auto" title="Closes automatically">auto</span>' : ''}</div><div class="tk-sub">${sub}</div></div>
      ${av(x.owner)}<span class="tk-due ${d.cls}">${d.txt}</span><span class="tk-chev" data-tkopen="${k}">▶</span></div>
      <div class="tk-det">${det}</div></div>`;
  }
  const group = (name, list, cls) => list.length ? `<div class="tk-grp ${cls || ''}">${name}<span class="n">${list.length}</span></div><div class="tk-list">${list.map(item).join('')}</div>` : '';

  function openHtml() {
    const t = today(), wk = addDays(t, 7), list = tasks.filter(x => x.status === 'open' && passOwner(x) && passCo(x));
    if (!list.length) return '<div class="tk-empty">Nothing open 🎉</div>';
    return group('Overdue', list.filter(x => x.due_date < t), 'red') + group('Today', list.filter(x => x.due_date === t)) +
      group('This week', list.filter(x => x.due_date > t && x.due_date <= wk)) + group('Later', list.filter(x => x.due_date > wk));
  }
  function doneHtml() {
    const t = today(), y = addDays(t, -1), day = x => String(new Date(x.done_at).toLocaleDateString('en-CA'));
    const list = tasks.filter(x => x.status === 'done' && passOwner(x) && passCo(x)).sort((a, b) => String(b.done_at).localeCompare(String(a.done_at)));
    if (!list.length) return '<div class="tk-empty">Nothing done in the last 60 days.</div>';
    return group('Today', list.filter(x => day(x) === t)) + group('Yesterday', list.filter(x => day(x) === y)) + group('Earlier (last 60 days)', list.filter(x => day(x) < y));
  }
  function recHtml() {
    const list = templates.filter(x => passOwner(x) && passCo(x)), edit = isOwnerRole();
    if (!list.length) return '<div class="tk-empty">No recurring tasks.</div>';
    const cos = [...new Set(list.map(x => x.company))].sort((a, b) => (a === 'Cross-company') - (b === 'Cross-company'));
    const need = list.filter(x => x.active && (!x.schedule || x.schedule.type === 'none')).length;
    let h = need ? `<p class="hint" style="margin:12px 0 0">${need} still need a date — they won’t show up under Open until one is set.${edit ? ' Click a row to set it.' : ''}</p>` : '';
    cos.forEach(c => {
      const rows = list.filter(x => x.company === c);
      h += `<div class="tk-grp">${e(c)}<span class="n">${rows.length}</span></div><div class="tk-list">` + rows.map(x => {
        const nd = !x.schedule || x.schedule.type === 'none';
        return `<div class="tk-item tk-rec${edit ? ' edit' : ''}"${x.active ? '' : ' style="opacity:.5"'}><div class="tk-line" ${edit ? `data-tkedit="${x.id}" title="Edit"` : ''}>
          <div class="tk-body" style="cursor:inherit"><div class="tk-t">${e(x.title)}${x.auto_key && AUTO_TXT[x.auto_key] ? '<span class="tk-auto">auto</span>' : ''}${x.active ? '' : ' <span class="muted">(off)</span>'}</div>${x.how ? `<div class="tk-sub">${e(x.how)}</div>` : ''}</div>
          ${av(x.owner)}<span class="tk-sched">${nd ? '<span class="tk-need">Needs a date</span>' : e(schedText(x.schedule))}</span>${edit ? '<span class="tk-chev">✎</span>' : ''}</div></div>`;
      }).join('') + '</div>';
    });
    return h;
  }

  function undoBar(text, fn) {
    document.querySelectorAll('.tk-undo').forEach(x => x.remove());
    const b = document.createElement('div'); b.className = 'tk-undo'; b.innerHTML = `<span>${e(text)}</span><button type="button">Undo</button>`;
    document.body.appendChild(b); const tm = setTimeout(() => b.remove(), 6000);
    b.querySelector('button').onclick = () => { clearTimeout(tm); b.remove(); fn(); };
  }
  async function setDone(id, note) {
    const { error } = await sb.from('acct_tasks').update({ status: 'done', done_at: new Date().toISOString(), done_email: me().email || null, done_note: note || null }).eq('id', id);
    if (error) { toast('Couldn’t save: ' + error.message, 5000); return false; }
    const x = tasks.find(y => y.id === id); if (x) Object.assign(x, { status: 'done', done_at: new Date().toISOString(), done_email: me().email, done_note: note || null });
    badge(); render(); if (window.TasksStrip) TasksStrip(); return true;
  }
  async function markDone(id) {
    const x = tasks.find(y => y.id === id); if (!x) return;
    if (await setDone(id, null)) undoBar('Done: ' + x.title, () => reopen(id));
  }
  function addNote(id) {
    const x = tasks.find(y => y.id === id); if (!x) return;
    openModal(`<h2 style="margin-top:0">Mark done</h2><p class="muted" style="margin-top:-6px">${e(x.title)}</p>
      <p><textarea id="tkN" rows="3" style="width:100%" placeholder="Note (e.g. paid 12/17, conf #1234)"></textarea></p>
      <div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn" id="tkNx">Cancel</button><button class="btn primary" id="tkNs">Mark done</button></div>`);
    $('tkNx').onclick = closeModal; setTimeout(() => $('tkN').focus(), 50);
    $('tkNs').onclick = async () => { if (await setDone(id, $('tkN').value.trim())) closeModal(); };
  }
  function moveDate(id) {
    const x = tasks.find(y => y.id === id); if (!x) return;
    openModal(`<h2 style="margin-top:0">Change due date</h2><p class="muted" style="margin-top:-6px">${e(x.title)} — just this one. Edit the recurring task to change every month.</p>
      <p><input type="date" id="tkMd" value="${x.due_date}"></p>
      <div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn" id="tkMx">Cancel</button><button class="btn primary" id="tkMs">Save</button></div>`);
    $('tkMx').onclick = closeModal;
    $('tkMs').onclick = async () => {
      const { error } = await sb.from('acct_tasks').update({ due_date: $('tkMd').value }).eq('id', id);
      if (error) return toast('Couldn’t save: ' + error.message, 5000);
      closeModal(); load(true);
    };
  }
  async function reopen(id) {
    const { error } = await sb.from('acct_tasks').update({ status: 'open', done_at: null, done_email: null, done_note: null }).eq('id', id);
    if (error) return toast('Couldn’t save: ' + error.message, 5000);
    load(true);
  }
  function addOneOff() {
    const cos = [...new Set(templates.map(x => x.company))];
    openModal(`<h2 style="margin-top:0">Add a task</h2><p class="muted" style="margin-top:-6px">A one-time task. For something that repeats, use Recurring → + New recurring task.</p>
      <p><label>Task<br><input id="tkT" style="width:100%"></label></p>
      <p style="display:flex;gap:10px;flex-wrap:wrap"><label>Company<br><select id="tkC">${cos.map(c => `<option>${e(c)}</option>`).join('')}</select></label>
      <label>Owner<br><select id="tkO">${OWNERS.map(o => `<option${o === myName() ? ' selected' : ''}>${o}</option>`).join('')}</select></label>
      <label>Due<br><input type="date" id="tkD" value="${today()}"></label></p>
      <div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn" id="tkX">Cancel</button><button class="btn primary" id="tkS">Add</button></div>`);
    $('tkX').onclick = closeModal;
    $('tkS').onclick = async () => {
      const title = $('tkT').value.trim(); if (!title) return toast('Type the task', 2500);
      const { error } = await sb.from('acct_tasks').insert({ title, company: $('tkC').value, owner: $('tkO').value, due_date: $('tkD').value });
      if (error) return toast('Couldn’t save: ' + error.message, 5000);
      closeModal(); toast('Added'); load(true);
    };
  }
  // ---- recurring task editor ----
  const tst = document.createElement('style');
  tst.textContent = `
  .te{display:flex;flex-direction:column;gap:16px}
  .te h2{margin:0;font-size:19px}
  .te-sub{margin:-12px 0 0;color:#8a94a0;font-size:13px}
  .te-f{display:flex;flex-direction:column;gap:5px;min-width:0}
  .te-f>span{font-size:12px;font-weight:600;color:#6b7480;text-transform:uppercase;letter-spacing:.04em}
  .te input[type=text],.te input[type=date],.te select,.te textarea{width:100%;box-sizing:border-box;padding:9px 11px;border:1px solid #d6dbe2;border-radius:8px;font:inherit;font-size:14px;background:#fff;color:#1c2430}
  .te input:focus,.te select:focus,.te textarea:focus{outline:none;border-color:#4A7CC9;box-shadow:0 0 0 3px rgba(74,124,201,.15)}
  .te-row{display:grid;grid-template-columns:1.4fr 1fr;gap:12px}
  .te-sched{background:#f6f8fb;border:1px solid #e8ecf1;border-radius:12px;padding:14px 16px;display:flex;flex-direction:column;gap:12px}
  .te-sched h3{margin:0;font-size:13px;color:#1F3864}
  .te-opts{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;align-items:end}
  .te-own{display:flex;gap:6px;flex-wrap:wrap}
  .te-own label{display:inline-flex;align-items:center;gap:6px;border:1px solid #d6dbe2;border-radius:999px;padding:4px 12px 4px 5px;cursor:pointer;font-size:13px;font-weight:600;color:#42505f;background:#fff}
  .te-own input{display:none}.te-own label.on{border-color:#1F3864;background:#1F3864;color:#fff}
  .te-dw label{padding:4px 12px}
  .te-dates{display:flex;flex-direction:column;gap:6px}
  .te-dr{display:flex;gap:6px;align-items:center}.te-dr select{width:auto}
  .te-dr .x{border:0;background:none;color:#8a94a0;font-size:18px;cursor:pointer;padding:0 4px}.te-dr .x:hover{color:#B42318}
  .te-link{border:0;background:none;color:#2E5496;font-weight:600;font-size:13px;cursor:pointer;padding:0;text-align:left}
  .te-prev{font-size:13px;color:#42505f;border-top:1px dashed #dbe1e8;padding-top:10px}
  .te-prev b{color:#1F3864}
  .te-foot{display:flex;align-items:center;gap:8px}
  .te-sw{display:inline-flex;align-items:center;gap:8px;font-size:13px;color:#42505f;cursor:pointer;margin-right:auto}
  .te-sw input{width:34px;height:20px;appearance:none;background:#cfd6df;border-radius:999px;position:relative;cursor:pointer;margin:0;transition:background .15s}
  .te-sw input:checked{background:#2e7d32}
  .te-sw input::after{content:'';position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:#fff;transition:left .15s}
  .te-sw input:checked::after{left:16px}
  @media(max-width:560px){.te-row{grid-template-columns:1fr}}`;
  document.head.appendChild(tst);

  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  // same rules as acct_sched_hit / acct_roll in the database, for the "next due" preview
  function nextDates(sc, n) {
    const out = [], start = new Date(today() + 'T12:00:00'), iso = d => d.toISOString().slice(0, 10);
    const isoDow = d => d.getDay() || 7, lastDay = d => new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    const roll = sc.roll || (sc.type === 'daily' || sc.type === 'weekdays' || sc.type === 'weekly' ? 'none' : 'prev');
    for (let i = 0; i < 800 && out.length < n; i++) {
      const d = new Date(start); d.setDate(d.getDate() + i); let hit = false;
      switch (sc.type) {
        case 'daily': hit = true; break;
        case 'weekdays': hit = (sc.days && sc.days.length ? sc.days : [1, 2, 3, 4, 5]).includes(isoDow(d)); break;
        case 'weekly': hit = isoDow(d) === +sc.dow; break;
        case 'biweekly': hit = !!sc.anchor && Math.round((d - new Date(sc.anchor + 'T12:00:00')) / 864e5) % 14 === 0; break;
        case 'monthly': hit = d.getDate() === Math.min(+sc.day, lastDay(d)); break;
        case 'monthly_dow_after': hit = isoDow(d) === +sc.dow && d.getDate() >= +sc.day && d.getDate() <= +sc.day + 6; break;
        case 'yearly': hit = (sc.dates || []).includes(iso(d).slice(5)); break;
        case 'once': hit = iso(d) === sc.date; break;
      }
      if (!hit) continue;
      const w = isoDow(d), r = new Date(d);
      if (roll === 'prev' && w > 5) r.setDate(r.getDate() - (w - 5));
      if (roll === 'next' && w > 5) r.setDate(r.getDate() + (8 - w));
      if (iso(r) >= today() && !out.includes(iso(r))) out.push(iso(r));
    }
    return out;
  }

  function editTemplate(id) {
    const x = templates.find(y => y.id === id) || { company: fCo || '', title: '', owner: myName() === 'Pranav' ? 'Alejandra' : (myName() || 'Alejandra'), schedule: { type: 'monthly', day: 1 }, how: '', active: true };
    const s0 = x.schedule || { type: 'none' };
    const s = (s0.type === 'weekdays' && s0.days && s0.days.length && s0.days.join() !== '1,2,3,4,5') ? { ...s0, type: 'days' } : s0;
    const cos = [...new Set(['Sonaya Group', 'Great Clips', 'Koala', 'Del Taco', 'Patel Paisano', 'Patel Real Estate', 'Taxes', 'Cross-company', ...templates.map(y => y.company)])];
    const types = [['monthly', 'Monthly'], ['monthly_dow_after', 'Monthly on a weekday'], ['daily', 'Daily'], ['weekdays', 'Every weekday'], ['days', 'Certain days of the week'], ['weekly', 'Weekly'], ['biweekly', 'Every other week'], ['yearly', 'Yearly'], ['once', 'One time'], ['covered', 'Covered by the daily run (no reminders)'], ['none', 'No date yet']];
    const dowSel = (idv, v) => `<select id="${idv}">${DOW.slice(1).map((d, i) => `<option value="${i + 1}"${+v === i + 1 ? ' selected' : ''}>${['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][i]}</option>`).join('')}</select>`;
    const daySel = v => `<select id="teDay">${Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}"${+v === i + 1 ? ' selected' : ''}>${ord(i + 1)}</option>`).join('')}</select>`;
    openModal(`<div class="te">
      <h2>${id ? 'Edit recurring task' : 'New recurring task'}</h2>
      <p class="te-sub">${id ? 'Changes apply to future tasks. Open tasks move to the new owner.' : 'Shows up under Open ahead of each due date.'}</p>
      <label class="te-f"><span>Task</span><input type="text" id="teT" value="${e(x.title)}" placeholder="e.g. Print checks"></label>
      <div class="te-row">
        <label class="te-f"><span>Company</span><select id="teC">${!x.company ? '<option value="">Choose a company…</option>' : ''}${cos.map(c => `<option${c === x.company ? ' selected' : ''}>${e(c)}</option>`).join('')}<option value="__new">+ New company…</option></select>
          <input type="text" id="teCn" placeholder="Company name" style="display:none;margin-top:6px"></label>
        <div class="te-f"><span>Owner</span><div class="te-own">${OWNERS.map(o => `<label class="${o === x.owner ? 'on' : ''}"><input type="radio" name="teO" value="${o}"${o === x.owner ? ' checked' : ''}>${av(o)}${o}</label>`).join('')}</div></div>
      </div>
      <div class="te-sched"><h3>Schedule</h3>
        <div class="te-opts">
          <label class="te-f"><span>Repeats</span><select id="teY">${types.map(([k, l]) => `<option value="${k}"${k === s.type ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
          <label class="te-f" data-f="day"><span id="teDayL">On the</span>${daySel(s.day || 1)}</label>
          <label class="te-f" data-f="dow"><span id="teDowL">On</span>${dowSel('teDow', s.dow || 1)}</label>
          <label class="te-f" data-f="anchor"><span>Any one due date</span><input type="date" id="teAnc" value="${e(s.anchor || '')}"></label>
          <label class="te-f" data-f="date"><span>Date</span><input type="date" id="teDate" value="${e(s.date || '')}"></label>
          <label class="te-f" data-f="roll"><span>If it lands on a weekend</span><select id="teRoll"><option value="prev"${s.roll !== 'next' ? ' selected' : ''}>Friday before</option><option value="next"${s.roll === 'next' ? ' selected' : ''}>Monday after</option></select></label>
        </div>
        <div class="te-f" data-f="days"><span>On these days</span><div class="te-own te-dw" id="teDays">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d, i) => `<label class="${(s.days || []).includes(i + 1) ? 'on' : ''}"><input type="checkbox" value="${i + 1}"${(s.days || []).includes(i + 1) ? ' checked' : ''}>${d}</label>`).join('')}</div></div>
        <div class="te-f" data-f="dates"><span>Dates each year</span><div class="te-dates" id="teDl"></div><button type="button" class="te-link" id="teDadd">+ Add another date</button></div>
        <div class="te-prev" id="tePrev"></div>
      </div>
      <label class="te-f"><span>How to do it <i style="text-transform:none;font-weight:400">(optional)</i></span><textarea id="teH" rows="3" placeholder="Steps, links, who to send it to…">${e(x.how || '')}</textarea></label>
      <div class="te-foot"><label class="te-sw"><input type="checkbox" id="teA"${x.active ? ' checked' : ''}> Active</label>
        <button class="btn" id="teX">Cancel</button><button class="btn primary" id="teS">${id ? 'Save changes' : 'Create task'}</button></div>
    </div>`);
    document.querySelectorAll('.te-own:not(.te-dw) label').forEach(l => l.onclick = () => { document.querySelectorAll('.te-own:not(.te-dw) label').forEach(z => z.classList.toggle('on', z === l)); });
    document.querySelectorAll('#teDays input').forEach(z => z.addEventListener('change', () => z.parentElement.classList.toggle('on', z.checked)));
    $('teC').onchange = () => { const nw = $('teC').value === '__new'; $('teCn').style.display = nw ? '' : 'none'; if (nw) $('teCn').focus(); };
    const dRow = v => { const [m, d] = (v || '01-01').split('-').map(Number), r = document.createElement('div'); r.className = 'te-dr';
      r.innerHTML = `<select class="te-m">${MON.map((z, i) => `<option value="${i + 1}"${i + 1 === m ? ' selected' : ''}>${z}</option>`).join('')}</select><select class="te-d">${Array.from({ length: 31 }, (_, i) => `<option${i + 1 === d ? ' selected' : ''}>${i + 1}</option>`).join('')}</select><button type="button" class="x" title="Remove">×</button>`;
      r.querySelector('.x').onclick = () => { if (document.querySelectorAll('#teDl .te-dr').length > 1) { r.remove(); preview(); } };
      r.querySelectorAll('select').forEach(z => z.onchange = preview);
      $('teDl').appendChild(r); };
    (s.dates && s.dates.length ? s.dates : [null]).forEach(dRow);
    $('teDadd').onclick = () => { dRow(null); preview(); };
    const collect = () => {
      const t = $('teY').value, sc = { type: t };
      if (t === 'days') { sc.type = 'weekdays'; sc.days = [...document.querySelectorAll('#teDays input:checked')].map(z => +z.value).sort((a, b) => a - b); }
      if (t === 'weekly') sc.dow = +$('teDow').value;
      if (t === 'biweekly' && $('teAnc').value) sc.anchor = $('teAnc').value;
      if (t === 'monthly') { sc.day = +$('teDay').value; if ($('teRoll').value === 'next') sc.roll = 'next'; }
      if (t === 'monthly_dow_after') { sc.day = +$('teDay').value; sc.dow = +$('teDow').value; }
      if (t === 'yearly') { sc.dates = [...new Set([...document.querySelectorAll('#teDl .te-dr')].map(r => String(r.querySelector('.te-m').value).padStart(2, '0') + '-' + String(r.querySelector('.te-d').value).padStart(2, '0')))].sort(); if ($('teRoll').value === 'next') sc.roll = 'next'; }
      if (t === 'once' && $('teDate').value) sc.date = $('teDate').value;
      return sc;
    };
    function preview() {
      const t = $('teY').value, need = { days: ['days'], weekly: ['dow'], biweekly: ['anchor'], monthly: ['day', 'roll'], monthly_dow_after: ['day', 'dow'], yearly: ['dates', 'roll'], once: ['date'] }[t] || [];
      document.querySelectorAll('#modalBox [data-f]').forEach(l => l.style.display = need.includes(l.dataset.f) ? '' : 'none');
      $('teDayL').textContent = t === 'monthly_dow_after' ? 'On or after the' : 'On the';
      $('teDowL').textContent = t === 'monthly_dow_after' ? 'First' : 'Every';
      const p = $('tePrev');
      if (t === 'covered') { p.innerHTML = 'No reminders — this is part of Claude’s daily run.'; return; }
      if (t === 'none') { p.innerHTML = 'No reminders until a schedule is set.'; return; }
      const sc = collect();
      if (t === 'biweekly' && !sc.anchor) { p.innerHTML = 'Pick any one due date in the cycle.'; return; }
      if (t === 'once' && !sc.date) { p.innerHTML = 'Pick the date.'; return; }
      if (t === 'days' && !sc.days.length) { p.innerHTML = 'Pick at least one day.'; return; }
      const nd = nextDates(sc, 3);
      p.innerHTML = nd.length ? `<b>${e(schedText(sc))}</b> · next due ${nd.map(d => e(fd(d))).join(', ')}` : `<b>${e(schedText(sc))}</b> · no upcoming dates`;
    }
    $('modalBox').querySelectorAll('.te-sched select, .te-sched input').forEach(z => z.addEventListener('change', preview));
    preview(); setTimeout(() => { if (!id) $('teT').focus(); }, 50);
    $('teX').onclick = closeModal;
    $('teS').onclick = async () => {
      const t = $('teY').value, sc = collect();
      if (t === 'biweekly' && !sc.anchor) return toast('Pick any one due date in the cycle', 2500);
      if (t === 'once' && !sc.date) return toast('Pick the date', 2500);
      if (t === 'days' && !sc.days.length) return toast('Pick at least one day', 2500);
      const company = $('teC').value === '__new' ? $('teCn').value.trim() : $('teC').value;
      const owner = (document.querySelector('input[name=teO]:checked') || {}).value;
      const row = { title: $('teT').value.trim(), company, owner, schedule: sc, how: $('teH').value.trim() || null, active: $('teA').checked, updated_at: new Date().toISOString(), updated_email: me().email || null };
      if (!row.title) return toast('Give the task a name', 2500);
      if (!row.company) return toast('Choose a company', 2500);
      if (!row.owner) return toast('Choose an owner', 2500);
      const q = id ? sb.from('acct_task_templates').update(row).eq('id', id) : sb.from('acct_task_templates').insert({ ...row, sort: 1000 });
      const { error } = await q; if (error) return toast('Couldn’t save: ' + error.message, 5000);
      if (id) {
        await sb.from('acct_tasks').update({ owner: row.owner }).eq('template_id', id).eq('status', 'open');
        // schedule or on/off changed: drop the upcoming open ones so they are rebuilt on the new schedule
        if (JSON.stringify(x.schedule || {}) !== JSON.stringify(sc) || !!x.active !== row.active)
          await sb.from('acct_tasks').delete().eq('template_id', id).eq('status', 'open').gt('due_date', today());
      }
      closeModal(); toast(id ? 'Saved' : 'Created'); load(true);
    };
  }


  // New-version banner: if the dashboard was updated since this page loaded, offer a reload
  (function () {
    const mine = (document.querySelector('script[src^="tasks.js"]') || {}).getAttribute ? document.querySelector('script[src^="tasks.js"]').getAttribute('src') : '';
    async function check() {
      try {
        const t = await (await fetch('./?vcheck=' + Date.now(), { cache: 'no-store' })).text();
        const live = (t.match(/tasks\.js\?v=\w+/) || [])[0];
        if (live && mine && live !== mine && !document.getElementById('tkNewVer')) {
          const b = document.createElement('div'); b.id = 'tkNewVer'; b.className = 'tk-undo';
          b.innerHTML = '<span>A new version of the dashboard is ready.</span><button type="button">Reload</button>';
          b.querySelector('button').onclick = () => location.reload();
          document.body.appendChild(b);
        }
      } catch (er) {}
    }
    setInterval(check, 5 * 60 * 1000); document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  })();

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
