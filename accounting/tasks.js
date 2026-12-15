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
      case 'weekdays': return 'Every weekday';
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
  st.textContent = `.tk-bar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px}
  .tk-bar select{padding:5px 8px;border:1px solid #d6dbe2;border-radius:8px;font-size:13px}
  .tk-grp{margin:14px 0 6px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:#6b7480}.tk-grp.red{color:#9C0006}
  .tk-row{display:flex;gap:12px;align-items:flex-start;padding:10px 12px;border:1px solid #e8eaed;border-radius:10px;background:#fff;margin-bottom:6px}
  .tk-row.over{border-color:#FFC7CE;background:#FFF5F6}.tk-row.done{opacity:.75}
  .tk-row input[type=checkbox]{width:18px;height:18px;margin-top:2px;cursor:pointer;flex:none}
  .tk-main{flex:1;min-width:0}.tk-t{font-weight:600;color:#1F3864}.tk-m{font-size:12px;color:#6b7480;margin-top:2px}
  .tk-how{font-size:12.5px;color:#444;margin-top:6px;display:none;white-space:pre-wrap}.tk-row.open-how .tk-how{display:block}
  .tk-pill{display:inline-block;padding:1px 8px;border-radius:999px;font-size:11.5px;font-weight:600}
  .tk-p-Claude{background:#E9DDF7;color:#5B2C91}.tk-p-Alejandra{background:#DCE9F8;color:#1F4E89}.tk-p-Pranav{background:#FBE3CF;color:#8A4A12}
  .tk-due{font-size:12.5px;white-space:nowrap;color:#444}.tk-due.red{color:#9C0006;font-weight:700}
  .tk-auto{font-size:11px;color:#5B2C91}
  .tk-strip{display:flex;gap:10px;align-items:center;padding:9px 14px;border-radius:10px;margin-bottom:12px;background:#F4F6FA;border:1px solid #e3e7ee;font-size:13.5px}
  .tk-strip.red{background:#FFF5F6;border-color:#FFC7CE}.tk-strip b{color:#1F3864}
  .tk-tbl td{vertical-align:top}.tk-need{background:#FFF8E1}`;
  document.head.appendChild(st);

  let view = 'open', fOwner = '', fCo = '', tasks = [], templates = [];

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
  function dueNow() { const t = today(); return tasks.filter(x => x.status === 'open' && x.due_date <= t); }
  function badge() {
    const n = dueNow().filter(x => x.owner !== 'Claude').length, c = $('tasksCount');
    if (c) { c.textContent = n; c.classList.toggle('hidden', !n); }
  }
  // Daily Review strip (called by index.html after it renders Daily Review)
  window.TasksStrip = function () {
    const host = $('tab-todo'); if (!host || !tasks.length) return;
    let el = $('tkStrip'); if (!el) { el = document.createElement('div'); el.id = 'tkStrip'; }
    if (host.firstChild !== el) host.insertBefore(el, host.firstChild);
    const t = today(), mine = myName();
    const open = tasks.filter(x => x.status === 'open' && x.owner !== 'Claude');
    const over = open.filter(x => x.due_date < t), tod = open.filter(x => x.due_date === t);
    const claudeLate = tasks.filter(x => x.status === 'open' && x.owner === 'Claude' && x.due_date < t);
    if (!over.length && !tod.length && !claudeLate.length) { el.className = 'tk-strip'; el.innerHTML = `<b>Tasks</b> <span>nothing due today</span><a href="#tasks" data-gototasks style="margin-left:auto">Open Tasks →</a>`; }
    else {
      const mineN = mine ? open.filter(x => x.owner === mine && x.due_date <= t).length : 0;
      el.className = 'tk-strip' + (over.length || claudeLate.length ? ' red' : '');
      el.innerHTML = `<b>Tasks</b> <span>${over.length ? `<b style="color:#9C0006">${over.length} overdue</b> · ` : ''}${tod.length} due today${mine ? ` · ${mineN} yours` : ''}${claudeLate.length ? ` · <span style="color:#9C0006">${claudeLate.length} of Claude’s late</span>` : ''}</span><a href="#tasks" data-gototasks style="margin-left:auto">Open Tasks →</a>`;
    }
    el.querySelector('[data-gototasks]').onclick = ev => { ev.preventDefault(); document.querySelector('#tabs [data-tab=tasks]').click(); };
  };

  function filtered(list) { return list.filter(x => (!fOwner || x.owner === fOwner) && (!fCo || x.company === fCo)); }
  function render() {
    const sec = $('tab-tasks'); if (!sec) return;
    const cos = [...new Set(templates.map(x => x.company))].sort((a, b) => (a === 'Cross-company') - (b === 'Cross-company') || 0);
    let h = `<div class="card"><div class="tk-bar"><h2 style="margin:0">Tasks</h2>
      <div class="subsw" style="margin:0 0 0 8px">${[['open', 'Open'], ['done', 'Done'], ['rec', 'Recurring']].map(([k, l]) => `<button type="button" data-tkv="${k}" class="${view === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <span style="margin-left:auto;display:flex;gap:6px;align-items:center">
        <select id="tkOwner"><option value="">Everyone</option>${OWNERS.map(o => `<option${fOwner === o ? ' selected' : ''}>${o}</option>`).join('')}</select>
        <select id="tkCo"><option value="">All companies</option>${cos.map(c => `<option${fCo === c ? ' selected' : ''}>${e(c)}</option>`).join('')}</select>
        ${view !== 'rec' ? '<button class="btn sm" id="tkAdd">+ One-off task</button>' : ''}</span></div>`;
    if (view === 'open') h += openHtml(); else if (view === 'done') h += doneHtml(); else h += recHtml();
    h += `</div>`;
    sec.innerHTML = h;
    sec.querySelectorAll('[data-tkv]').forEach(b => b.onclick = () => { view = b.dataset.tkv; render(); });
    $('tkOwner').onchange = ev => { fOwner = ev.target.value; render(); };
    $('tkCo').onchange = ev => { fCo = ev.target.value; render(); };
    if ($('tkAdd')) $('tkAdd').onclick = addOneOff;
    sec.querySelectorAll('[data-tkdone]').forEach(cb => cb.onchange = () => markDone(+cb.dataset.tkdone, cb));
    sec.querySelectorAll('[data-tkreopen]').forEach(b => b.onclick = () => reopen(+b.dataset.tkreopen));
    sec.querySelectorAll('[data-tkhow]').forEach(b => b.onclick = () => b.closest('.tk-row').classList.toggle('open-how'));
    sec.querySelectorAll('[data-tkedit]').forEach(b => b.onclick = () => editTemplate(+b.dataset.tkedit));
  }
  function row(x, opts) {
    const t = today(), over = x.status === 'open' && x.due_date < t, tp = templates.find(y => y.id === x.template_id) || {};
    const how = tp.how || '';
    return `<div class="tk-row${over ? ' over' : ''}${x.status === 'done' ? ' done' : ''}">
      ${x.status === 'open' ? `<input type="checkbox" data-tkdone="${x.id}" title="Mark done">` : '<span style="width:18px;flex:none;color:#0B6A0B;font-weight:700">✓</span>'}
      <div class="tk-main"><div class="tk-t">${e(x.title)}</div>
        <div class="tk-m">${e(x.company)} · <span class="tk-pill tk-p-${e(x.owner)}">${e(x.owner)}</span>${x.auto_key || x.owner === 'Claude' ? ' <span class="tk-auto">· closes itself</span>' : ''}${how ? ` · <a href="javascript:void 0" data-tkhow>how</a>` : ''}
        ${x.status === 'done' ? ` · done ${fdt(x.done_at)} by ${e(PEOPLE[(x.done_email || '').toLowerCase()] || (x.done_email === 'claude' ? 'Claude' : x.done_email || ''))}${x.done_note ? ' — ' + e(x.done_note) : ''} · <a href="javascript:void 0" data-tkreopen="${x.id}">reopen</a>` : ''}</div>
        ${how ? `<div class="tk-how">${e(how)}</div>` : ''}</div>
      <div class="tk-due${over ? ' red' : ''}">${over ? 'Overdue · ' : ''}${fd(x.due_date)}</div></div>`;
  }
  function openHtml() {
    const t = today(), wk = addDays(t, 7), list = filtered(tasks.filter(x => x.status === 'open'));
    if (!list.length) return '<p class="hint">Nothing open. 🎉</p>';
    const groups = [['Overdue', x => x.due_date < t, 'red'], ['Due today', x => x.due_date === t], ['Next 7 days', x => x.due_date > t && x.due_date <= wk], ['Later', x => x.due_date > wk]];
    return groups.map(([n, f, cls]) => { const g = list.filter(f); return g.length ? `<div class="tk-grp ${cls || ''}">${n} · ${g.length}</div>` + g.map(x => row(x)).join('') : ''; }).join('');
  }
  function doneHtml() {
    const list = filtered(tasks.filter(x => x.status === 'done')).sort((a, b) => String(b.done_at).localeCompare(String(a.done_at)));
    return list.length ? `<p class="hint">Done in the last 60 days.</p>` + list.map(x => row(x)).join('') : '<p class="hint">Nothing done in the last 60 days.</p>';
  }
  function recHtml() {
    const list = templates.filter(x => (!fOwner || x.owner === fOwner) && (!fCo || x.company === fCo));
    const need = list.filter(x => x.active && (!x.schedule || !x.schedule.type || x.schedule.type === 'none'));
    let h = `<p class="hint">The recurring list. Each one makes its next task on its own${isOwnerRole() ? '; click Edit to change the owner, schedule or instructions' : ''}.${need.length ? ` <b style="color:#7F6000">${need.length} still need a date</b> — they won’t appear until one is set.` : ''}</p>`;
    h += `<div class="scroll"><table class="tbl tk-tbl"><thead><tr><th>Company</th><th>Task</th><th>Owner</th><th>Schedule</th><th>Notes</th>${isOwnerRole() ? '<th></th>' : ''}</tr></thead><tbody>`;
    list.forEach(x => { const nd = !x.schedule || x.schedule.type === 'none';
      h += `<tr class="${nd && x.active ? 'tk-need' : ''}" style="${x.active ? '' : 'opacity:.5'}"><td class="small">${e(x.company)}</td><td><b>${e(x.title)}</b>${x.active ? '' : ' <span class="muted small">(off)</span>'}</td><td><span class="tk-pill tk-p-${e(x.owner)}">${e(x.owner)}</span></td><td class="small">${e(schedText(x.schedule))}</td><td class="small">${e(x.how || '')}</td>${isOwnerRole() ? `<td><button class="btn sm" data-tkedit="${x.id}">Edit</button></td>` : ''}</tr>`; });
    return h + `</tbody></table></div>${isOwnerRole() ? '<p style="margin-top:8px"><button class="btn sm" data-tkedit="0">+ New recurring task</button></p>' : ''}`;
  }

  async function markDone(id, cb) {
    const x = tasks.find(y => y.id === id); if (!x) return;
    const note = (window.prompt('Done — add a note? (optional)', '') ?? null);
    if (note === null) { cb.checked = false; return; }
    const { error } = await sb.from('acct_tasks').update({ status: 'done', done_at: new Date().toISOString(), done_email: me().email || null, done_note: note.trim() || null }).eq('id', id);
    if (error) { cb.checked = false; return toast('Couldn’t save: ' + error.message, 5000); }
    toast('Done ✓'); load(true);
  }
  async function reopen(id) {
    const { error } = await sb.from('acct_tasks').update({ status: 'open', done_at: null, done_email: null, done_note: null }).eq('id', id);
    if (error) return toast('Couldn’t save: ' + error.message, 5000);
    load(true);
  }
  function addOneOff() {
    const cos = [...new Set(templates.map(x => x.company))];
    openModal(`<h2 style="margin-top:0">New one-off task</h2>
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
  function editTemplate(id) {
    const x = templates.find(y => y.id === id) || { company: fCo || 'Sonaya Group', title: '', owner: 'Alejandra', schedule: { type: 'monthly', day: 1 }, how: '', active: true };
    const s = x.schedule || { type: 'none' }, cos = [...new Set(templates.map(y => y.company))];
    const types = [['weekdays', 'Every weekday'], ['weekly', 'Weekly'], ['biweekly', 'Every other week'], ['monthly', 'Monthly on a day'], ['monthly_dow_after', 'Monthly, first weekday on/after a day'], ['yearly', 'Yearly'], ['once', 'Once'], ['covered', 'Covered by the daily run'], ['none', 'Needs a date']];
    openModal(`<h2 style="margin-top:0">${id ? 'Edit recurring task' : 'New recurring task'}</h2>
      <p><label>Task<br><input id="teT" style="width:100%" value="${e(x.title)}"></label></p>
      <p style="display:flex;gap:10px;flex-wrap:wrap"><label>Company<br><input id="teC" list="teCl" value="${e(x.company)}"><datalist id="teCl">${cos.map(c => `<option>${e(c)}</option>`).join('')}</datalist></label>
      <label>Owner<br><select id="teO">${OWNERS.map(o => `<option${o === x.owner ? ' selected' : ''}>${o}</option>`).join('')}</select></label>
      <label>Active<br><select id="teA"><option value="1"${x.active ? ' selected' : ''}>On</option><option value="0"${x.active ? '' : ' selected'}>Off</option></select></label></p>
      <p style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end"><label>Repeats<br><select id="teY">${types.map(([k, l]) => `<option value="${k}"${k === s.type ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      <label data-f="day">Day of month<br><input id="teDay" type="number" min="1" max="31" style="width:70px" value="${e(s.day || '')}"></label>
      <label data-f="dow">Weekday<br><select id="teDow">${DOW.slice(1).map((d, i) => `<option value="${i + 1}"${+s.dow === i + 1 ? ' selected' : ''}>${d}</option>`).join('')}</select></label>
      <label data-f="anchor">A payroll date<br><input id="teAnc" type="date" value="${e(s.anchor || '')}"></label>
      <label data-f="dates">Dates (MM-DD, comma)<br><input id="teDates" value="${e((s.dates || []).join(', '))}"></label>
      <label data-f="date">Date<br><input id="teDate" type="date" value="${e(s.date || '')}"></label>
      <label data-f="roll">If weekend<br><select id="teRoll"><option value="prev"${s.roll !== 'next' ? ' selected' : ''}>Friday before</option><option value="next"${s.roll === 'next' ? ' selected' : ''}>Monday after</option></select></label></p>
      <p><label>How to do it / notes<br><textarea id="teH" rows="3" style="width:100%">${e(x.how || '')}</textarea></label></p>
      <div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn" id="teX">Cancel</button><button class="btn primary" id="teS">Save</button></div>`);
    const show = () => { const t = $('teY').value, need = { weekly: ['dow'], biweekly: ['anchor'], monthly: ['day', 'roll'], monthly_dow_after: ['day', 'dow'], yearly: ['dates', 'roll'], once: ['date'] }[t] || [];
      document.querySelectorAll('#modalBox [data-f]').forEach(l => l.style.display = need.includes(l.dataset.f) ? '' : 'none'); };
    $('teY').onchange = show; show();
    $('teX').onclick = closeModal;
    $('teS').onclick = async () => {
      const t = $('teY').value, sc = { type: t };
      if (t === 'weekly') sc.dow = +$('teDow').value;
      if (t === 'biweekly') { if (!$('teAnc').value) return toast('Pick one payroll date', 2500); sc.anchor = $('teAnc').value; }
      if (t === 'monthly') { sc.day = +$('teDay').value; if (!sc.day) return toast('Day of month?', 2500); if ($('teRoll').value === 'next') sc.roll = 'next'; }
      if (t === 'monthly_dow_after') { sc.day = +$('teDay').value; sc.dow = +$('teDow').value; }
      if (t === 'yearly') { sc.dates = $('teDates').value.split(',').map(z => z.trim()).filter(z => /^\d\d-\d\d$/.test(z)); if (!sc.dates.length) return toast('Dates as MM-DD', 2500); if ($('teRoll').value === 'next') sc.roll = 'next'; }
      if (t === 'once') { if (!$('teDate').value) return toast('Pick the date', 2500); sc.date = $('teDate').value; }
      const row = { title: $('teT').value.trim(), company: $('teC').value.trim(), owner: $('teO').value, schedule: sc, how: $('teH').value.trim() || null, active: $('teA').value === '1', updated_at: new Date().toISOString(), updated_email: me().email || null };
      if (!row.title || !row.company) return toast('Task and company are needed', 2500);
      const q = id ? sb.from('acct_task_templates').update(row).eq('id', id) : sb.from('acct_task_templates').insert({ ...row, sort: 1000 });
      const { error } = await q; if (error) return toast('Couldn’t save: ' + error.message, 5000);
      if (id) await sb.from('acct_tasks').update({ owner: row.owner }).eq('template_id', id).eq('status', 'open');
      closeModal(); toast('Saved'); load(true);
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
