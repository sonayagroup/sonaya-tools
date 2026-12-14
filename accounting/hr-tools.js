/* Accounting add-on: Human Resources tabs ("Del Taco payroll check", "Great Clips overtime").
 * Loaded by accounting/index.html after its own script. Self-contained: it adds two buttons to #tabs and two
 * sections to <main>, and does not change any Accounting data or code. Files are read in the browser; only the
 * run log (who/when/file names/counts) and the overtime workbook (for the Drive folder) are stored.
 * Needs: xlsx@0.18.5, exceljs@4.4.0, pdfjs-dist@3.11.174 loaded before this file.
 */
(function () {
  'use strict';
  const SB_URL = 'https://vcukhvjwsuaqxgqzotwb.supabase.co';
  const SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZjdWtodmp3c3VhcXhncXpvdHdiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODYxODM0MzcsImV4cCI6MjEwMTc1OTQzN30.Ae-OUd1ZF9kxficp2U17flloRZ43xkcrbP_QqufhVXE';
  const ALLOWED_ROLES = ['owner', 'finance'];
  const TABS = [['payroll', 'Payroll Tools']]; // one menu item; DT payroll check + GC overtime are picked inside it (Pranav 2026-12-14)
  const SUBS = [['payroll', 'DT Payroll Check'], ['overtime', 'GC Overtime']];
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt2 = n => (Math.round(n * 100) / 100).toFixed(2);
  // Accounting's own client and state are top-level `const`s (not on window), so read them by name.
  const acctSb = () => { try { return (typeof sb !== 'undefined' && sb && sb.auth) ? sb : null; } catch (e) { return null; } };
  const acctS = () => { try { return typeof S !== 'undefined' ? S : null; } catch (e) { return null; } };
  const client = () => acctSb() || (window.__hrSb = window.__hrSb || window.supabase.createClient(SB_URL, SB_KEY));
  if (window.pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';

  /* ---------- page integration ---------- */
  const nav = $('tabs'), main = nav && document.querySelector('main');
  if (!nav || !main || $('tab-payroll')) return;
  const style = document.createElement('style'); style.textContent = `

.hrx *{box-sizing:border-box}
.hrx body{margin:0;background:var(--bg);color:var(--ink);font-family:-apple-system,system-ui,"Segoe UI",Arial,sans-serif;font-size:14px;line-height:1.45}
.hrx header{background:#fff;border-bottom:1px solid var(--line)}
.hrx .wrap{max-width:1100px;margin:0 auto;padding:0 16px}




.hrx .who{font-size:13px;color:var(--muted)}
.hrx .btn{font:inherit;font-size:13px;font-weight:600;border:1px solid var(--line);background:#fff;color:var(--ink);border-radius:7px;padding:7px 12px;cursor:pointer}
.hrx .btn.pri{background:var(--navy);border-color:var(--navy);color:#fff}
.hrx .btn:disabled{opacity:.5;cursor:default}



.hrx main{padding:20px 0 40px}
.hrx .card,.hrx.card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:18px;margin-bottom:16px}
.hrx .card h2{font-size:16px;margin:0 0 4px;color:var(--navy)}
.hrx .card p.sub{margin:0 0 14px;color:var(--muted)}
.hrx .drop{border:2px dashed #c9d2de;border-radius:10px;padding:26px 16px;text-align:center;background:var(--soft);cursor:pointer;transition:border-color .15s,background .15s}
.hrx .drop.over{border-color:var(--accent);background:#eef3fb}
.hrx .drop b{color:var(--navy)}
.hrx .drop small{display:block;color:var(--muted);margin-top:6px}
.hrx .slots{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-top:12px}
.hrx .slot{border:1px solid var(--line);border-radius:8px;padding:10px 12px;background:#fff}
.hrx .slot .k{font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:var(--muted)}
.hrx .slot .v{font-weight:600;word-break:break-all}
.hrx .slot.ok{border-color:#9fd3a8;background:#f3fbf4}
.hrx .slot.miss .v{color:var(--muted);font-weight:400}
.hrx .actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px;align-items:center}
.hrx .note{font-size:12px;color:var(--muted)}
.hrx .err{background:var(--redbg);color:var(--red);border-radius:8px;padding:10px 12px;margin-top:12px;display:none}
.hrx .checks{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;margin:4px 0 16px}
.hrx .check{border-radius:10px;padding:14px;border:1px solid}
.hrx .check.good{background:#f3fbf4;border-color:#9fd3a8}
.hrx .check.bad{background:#fff4f5;border-color:#f0a8b0}
.hrx .check.warn{background:#fffaeb;border-color:#f0d58a}
.hrx .check .t{font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:var(--muted)}
.hrx .check .n{font-size:26px;font-weight:700;margin:2px 0}
.hrx .check.good .n{color:var(--green)}
.hrx .check.bad .n{color:var(--red)}
.hrx .check.warn .n{color:var(--amber)}
.hrx .check .d{font-size:13px;color:var(--ink2)}
.hrx table{border-collapse:collapse;width:100%;font-size:13px}
.hrx th,.hrx td{border-bottom:1px solid var(--line);padding:7px 8px;text-align:left;vertical-align:top}
.hrx th{background:var(--soft);font-size:12px;color:var(--ink2)}
.hrx td.num,.hrx th.num{text-align:right;font-variant-numeric:tabular-nums}
.hrx tr.yellow td{background:#fff8dc}
.hrx tr.green td{background:#eefaf0}
.hrx tr.red td{background:#fff1f2}
.hrx .pill{display:inline-block;font-size:11px;font-weight:700;border-radius:20px;padding:2px 8px}
.hrx .pill.y{background:var(--amberbg);color:var(--amber)}
.hrx .pill.g{background:var(--greenbg);color:var(--green)}
.hrx .pill.r{background:var(--redbg);color:var(--red)}
.hrx h3{font-size:14px;margin:18px 0 6px}
.hrx .files{font-size:12px;color:var(--muted);margin-bottom:10px}
.hrx .tw{overflow-x:auto}


.hrx .hide{display:none!important}
.hrx footer{text-align:center;color:var(--muted);font-size:12px;padding:20px 0}
`; document.head.appendChild(style);
  const panes = `
    <!-- ============ Del Taco payroll check ============ -->
    <section id="tab-payroll" class="hrx hidden">
      <div class="subsw"><span class="lbl">Tool:</span>${SUBS.map(([k, l]) => `<button type="button" data-hrsub="${k}">${l}</button>`).join('')}</div>
      <div class="card">
        <h2>Del Taco payroll check</h2>
        <p class="sub">Drop the three files for the pay period. The check confirms everyone in the Import was paid, that every paid employee is on the Paychex roster, and that anyone paid outside the Import is salaried.</p>
        <div class="drop" id="hr_pDrop"><b>Drop files here</b> or click to choose<small>Import CSV (…Import.csv) · Paychex Employee Listing (.xlsx) · Payroll Journal (.pdf)</small></div>
        <input type="file" id="hr_pFile" multiple accept=".csv,.xlsx,.xls,.pdf" class="hidden">
        <div class="slots">
          <div class="slot miss" id="hr_slotImport"><div class="k">Import CSV</div><div class="v">not added yet</div></div>
          <div class="slot miss" id="hr_slotRoster"><div class="k">Employee Listing</div><div class="v">not added yet</div></div>
          <div class="slot miss" id="hr_slotJournal"><div class="k">Payroll Journal</div><div class="v">not added yet</div></div>
        </div>
        <div class="actions">
          <button class="btn pri" id="hr_pRun" disabled>Run check</button>
          <button class="btn" id="hr_pClear">Clear</button>
          <span class="note">Files are read in this browser only. Only the counts are logged.</span>
        </div>
        <div class="err" id="hr_pErr"></div>
      </div>
      <div class="card hidden" id="hr_pOut"></div>
    </section>

    <!-- ============ Great Clips overtime ============ -->
    <section id="tab-overtime" class="hrx hidden">
      <div class="subsw"><span class="lbl">Tool:</span>${SUBS.map(([k, l]) => `<button type="button" data-hrsub="${k}">${l}</button>`).join('')}</div>
      <div class="card">
        <h2>Great Clips overtime</h2>
        <p class="sub">Drop the weekly hours CSVs (one per week ending). Stylists are added up across every salon they worked, so overtime that only shows when salons are combined is flagged in yellow.</p>
        <div class="drop" id="hr_oDrop"><b>Drop weekly CSVs here</b> or click to choose<small>e.g. Payroll Consolidated 2026-12-04.csv or 20261204.csv · one or more weeks</small></div>
        <input type="file" id="hr_oFile" multiple accept=".csv" class="hidden">
        <div class="err" id="hr_oErr"></div>
      </div>
      <div id="hr_oOut"></div>
    </section>
  `;
  const foot = main.querySelector('#syncFoot'); foot ? foot.insertAdjacentHTML('beforebegin', panes) : main.insertAdjacentHTML('beforeend', panes);
  const myBtns = TABS.map(([k, label]) => {
    const b = document.createElement('button'); b.dataset.tab = k; b.textContent = label; b.className = 'hidden hrx-tab'; b.type = 'button';
    nav.insertBefore(b, $('tabUsers') || null); return b;
  });
  const myPanes = SUBS.map(([k]) => $('tab-' + k));
  function openTab(b, sub) {
    if (!sub) { try { sub = localStorage.getItem('hrSub'); } catch (e) {} }
    if (!SUBS.some(([k]) => k === sub)) sub = 'payroll';
    try { localStorage.setItem('hrSub', sub); } catch (e) {}
    try { const st = acctS(); if (st) st.tab = b.dataset.tab; } catch (e) {}
    window.scrollTo(0, 0);
    nav.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    main.querySelectorAll(':scope > section[id^="tab-"]').forEach(s => s.classList.toggle('hidden', s.id !== 'tab-' + sub));
    const hs = document.getElementById('histSw'); if (hs) hs.classList.add('hidden');
    main.querySelectorAll('[data-hrsub]').forEach(x => x.classList.toggle('on', x.dataset.hrsub === sub));
    const sel = $('selCompany'); if (sel && sel.parentElement) sel.parentElement.classList.add('hidden');
    try { history.replaceState(null, '', '#' + sub); } catch (e) {}
  }
  main.querySelectorAll('[data-hrsub]').forEach(x => x.addEventListener('click', () => openTab(myBtns[0], x.dataset.hrsub)));
  myBtns.forEach(b => b.addEventListener('click', () => openTab(b)));
  // Accounting's own tab buttons: hide our sections when one of them is clicked
  nav.addEventListener('click', e => { const b = e.target.closest('button'); if (b && !myBtns.includes(b)) myPanes.forEach(p => p.classList.add('hidden')); }, true);

  /* ---------- access: owner / finance (same rule as Accounting) ---------- */
  let me = null;
  (async function waitForLogin() {
    for (let i = 0; i < 600; i++) {
      const st = acctS(), s = st && st.me;
      if (s) { me = s; break; }
      if (window.__HR_TEST_ME) { me = window.__HR_TEST_ME; break; }
      await new Promise(r => setTimeout(r, 500));
    }
    if (!me || me.active === false || !ALLOWED_ROLES.includes(me.role)) return;
    myBtns.forEach(b => b.classList.remove('hidden'));
    const h = location.hash.slice(1); if (SUBS.some(([k]) => k === h)) openTab(myBtns[0], h);
  })();

  /* ---------- run log (hr_runs) ---------- */
  async function logRun(tool, info, extra) {
    try {
      const sess = (await client().auth.getSession()).data.session;
      const row = { tool, period: info.period || null, files: info.files || null, counts: info.counts || null, flagged: info.flagged ?? null,
        run_email: (sess && sess.user.email) || (me && me.email) || null, ...(extra || {}) };
      const { data, error } = await client().from('hr_runs').insert(row).select('id').single();
      if (error) throw error;
      return data.id;
    } catch (e) { console.warn('HR run log failed', e); return null; }
  }

  /* ---------- Great Clips overtime → Drive "Overtime Calculations" (saved by the HR Drive Saver script) ---------- */
  function driveLine(r) {
    const d = r.drive || {};
    if (d.state === 'saving') return 'Saving to Drive…';
    if (d.state === 'queued') return 'Queued for the Overtime Calculations folder in Drive (usually within a minute)…';
    if (d.state === 'saved') return `Saved to Drive ✓ ${d.link ? `<a href="${esc(d.link)}" target="_blank" rel="noopener">open</a>` : ''}`;
    if (d.state === 'error') return `<span style="color:var(--red)">Couldn’t save to Drive: ${esc(d.msg || '')}</span> — download it instead.`;
    return '';
  }
  function paintDrive(r) { const i = otResults.indexOf(r); const el = document.querySelector(`[data-drive="${i}"]`); if (el) el.innerHTML = driveLine(r); }
  async function saveOvertime(r) {
    const name = `${(r.week || 'overtime').replace(/-/g, '')}.xlsx`;
    try {
      const wb = await overtimeWorkbook(r);
      const buf = await wb.xlsx.writeBuffer();
      const path = `overtime/${name.replace('.xlsx', '')}-${Date.now()}.xlsx`;
      const up = await client().storage.from('hr-files').upload(path, new Blob([buf]), { contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', upsert: false });
      if (up.error) throw up.error;
      const multi = r.ot.filter(x => x.multi).length;
      const id = await logRun('gc_overtime', { period: r.week, files: { csv: r.fileName }, counts: { stylists: r.stylists, salons: r.salonCount, overtime: r.ot.length, multi_salon: multi }, flagged: multi },
        { file_path: path, file_name: name, drive_status: 'pending' });
      if (!id) throw new Error('could not record the run');
      r.drive = { state: 'queued', id }; paintDrive(r); pollDrive(r);
    } catch (e) { r.drive = { state: 'error', msg: e.message || String(e) }; paintDrive(r); }
  }
  async function pollDrive(r) {
    for (let i = 0; i < 60 && r.drive.state === 'queued'; i++) {
      await new Promise(res => setTimeout(res, 5000));
      const { data } = await client().from('hr_runs').select('drive_status,drive_link,drive_note').eq('id', r.drive.id).maybeSingle();
      if (data && data.drive_status === 'saved') r.drive = { state: 'saved', link: data.drive_link };
      else if (data && data.drive_status === 'error') r.drive = { state: 'error', msg: data.drive_note };
      paintDrive(r);
    }
    if (r.drive.state === 'queued') { r.drive = { state: 'queued' }; const el = document.querySelector(`[data-drive="${otResults.indexOf(r)}"]`); if (el) el.innerHTML = 'Queued for Drive — it will appear in Overtime Calculations once the saver runs.'; }
  }

/* ===================== shared helpers ===================== */
function wireDrop(drop, input, onFiles) {
  drop.onclick = () => input.click();
  input.onchange = () => { onFiles([...input.files]); input.value = ''; };
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => onFiles([...e.dataTransfer.files]));
}
const readText = f => f.text().then(t => t.replace(/^﻿/, ''));
function parseCSV(text) {               // returns array of objects keyed by header
  const wb = XLSX.read(text, { type: 'string', raw: true });
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' });
  const hdr = rows[0].map(h => String(h).trim());
  return { hdr, rows: rows.slice(1).filter(r => r.some(c => String(c).trim() !== '')).map(r => Object.fromEntries(hdr.map((h, i) => [h, r[i] == null ? '' : String(r[i])]))), raw: rows };
}
async function pdfLines(file) {          // rebuild text lines (by y position) the way the journal prints them
  const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
  const out = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const vp = page.getViewport({ scale: 1 });           // handles rotated (landscape) pages
    const items = (await page.getTextContent()).items.filter(i => i.str && i.str.trim());
    const rows = [];
    for (const it of items) {
      const t = pdfjsLib.Util.transform(vp.transform, it.transform);
      const x = t[4], y = t[5];                            // screen space: y grows downward
      const w = (it.width || 0) * Math.hypot(vp.transform[0], vp.transform[1]);
      let row = rows.find(r => Math.abs(r.y - y) <= 2.5);
      if (!row) rows.push(row = { y, parts: [] });
      row.parts.push({ x, s: it.str, w });
    }
    rows.sort((a, b) => a.y - b.y);
    for (const r of rows) {
      r.parts.sort((a, b) => a.x - b.x);
      let line = '', end = null;
      for (const pt of r.parts) { line += (end != null && pt.x - end > 1.5 ? ' ' : '') + pt.s; end = pt.x + pt.w; }
      out.push(line);
    }
  }
  return out;
}
async function download(wb, name) {
  const buf = await wb.xlsx.writeBuffer();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
const HDR = { font: { bold: true, color: { argb: 'FFFFFFFF' } }, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F3864' } } };
function styleHeader(ws) { ws.getRow(1).eachCell(c => { c.font = HDR.font; c.fill = HDR.fill; }); ws.views = [{ state: 'frozen', ySplit: 1 }]; }
const FILL = argb => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });

/* ===================== Del Taco payroll check ===================== */
const P = { imp: null, roster: null, journal: null };
function classifyPayroll(f) {
  const n = f.name.toLowerCase();
  if (n.endsWith('.pdf')) return 'journal';
  if (n.endsWith('.xlsx') || n.endsWith('.xls')) return 'roster';
  if (n.endsWith('.csv')) return 'imp';
  return null;
}
function paintSlots() {
  const set = (id, f) => { const s = $(id); s.classList.toggle('ok', !!f); s.classList.toggle('miss', !f); s.querySelector('.v').textContent = f ? f.name : 'not added yet'; };
  set('hr_slotImport', P.imp); set('hr_slotRoster', P.roster); set('hr_slotJournal', P.journal);
  $('hr_pRun').disabled = !(P.imp && P.roster && P.journal);
}
wireDrop($('hr_pDrop'), $('hr_pFile'), files => {
  $('hr_pErr').style.display = 'none';
  const bad = [];
  files.forEach(f => { const k = classifyPayroll(f); if (k) P[k] = f; else bad.push(f.name); });
  if (bad.length) { $('hr_pErr').textContent = 'Not used (wrong type): ' + bad.join(', '); $('hr_pErr').style.display = 'block'; }
  paintSlots();
  if (P.imp && P.roster && P.journal) runPayroll();
});
$('hr_pClear').onclick = () => { P.imp = P.roster = P.journal = null; paintSlots(); $('hr_pOut').classList.add('hidden'); $('hr_pErr').style.display = 'none'; };
$('hr_pRun').onclick = runPayroll;

async function payrollCompute(impText, rosterBuf, journalLines) {
  // Import: one row per pay component; Worker ID repeats
  const imp = parseCSV(impText);
  if (!imp.hdr.includes('Worker ID')) throw new Error('The Import CSV has no "Worker ID" column — is it the right file?');
  const importRows = {};
  for (const r of imp.rows) { const w = String(r['Worker ID']).trim(); if (w) (importRows[w] = importRows[w] || []).push(r); }
  // Roster: "Data" sheet
  const wb = XLSX.read(rosterBuf, { type: 'array' });
  const sheet = wb.Sheets['Data'] || wb.Sheets[wb.SheetNames.find(n => n.toLowerCase() !== 'header') || wb.SheetNames[0]];
  const rr = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '' });
  const h = rr[0].map(x => String(x).trim());
  const iId = h.indexOf('Employee ID'), iNm = h.indexOf('Full name'), iSt = h.indexOf('Status');
  if (iId < 0) throw new Error('The Employee Listing has no "Employee ID" column on its Data sheet — is it the Paychex Employee Listing?');
  const emp = {};
  for (const r of rr.slice(1)) { const id = String(r[iId] || '').trim(); if (id) emp[id] = { name: r[iNm] || '', status: r[iSt] || '' }; }
  // Journal: 7-digit ID starting with 1 on its own line; name + Salary/Hourly on the line above
  const journal = {};
  journalLines.forEach((l, i) => {
    const m = l.match(/^\s*(1\d{6})\b/); if (!m) return;
    const prev = journalLines[i - 1] || '';
    const type = /Salary/.test(prev) ? 'Salary' : /Hourly/.test(prev) ? 'Hourly' : '?';
    const nm = (prev.match(/^(.*?)\s*(?:Salary|Hourly)\b/) || [])[1] || '';
    journal[m[1]] = { type, name: nm.trim() };
  });
  if (!Object.keys(journal).length) throw new Error('No employee IDs found in the Payroll Journal PDF — is it the Paychex Payroll Journal?');
  const hours = w => importRows[w].reduce((a, r) => a + (parseFloat(r['Hours']) || 0), 0);
  const store = w => importRows[w][0]['Labor Override'] || '';
  const nameOf = id => (emp[id] && emp[id].name) || (journal[id] && journal[id].name) || '';
  const ids = Object.keys(importRows);
  const notPaid = ids.filter(w => !journal[w]).sort().map(w => ({ id: w, name: nameOf(w), store: store(w), hours: hours(w) }));
  const notRoster = ids.filter(w => !emp[w]).sort().map(w => ({ id: w, name: nameOf(w), store: store(w), hours: hours(w), paid: !!journal[w] }));
  const extras = Object.keys(journal).filter(j => !importRows[j]).sort().map(j => ({ id: j, type: journal[j].type, name: nameOf(j) || '(not in roster)' }));
  return { counts: { imp: ids.length, roster: Object.keys(emp).length, journal: Object.keys(journal).length }, notPaid, notRoster, extras, anomalies: extras.filter(e => e.type !== 'Salary') };
}

let lastPayroll = null;
async function runPayroll() {
  $('hr_pErr').style.display = 'none'; $('hr_pRun').disabled = true; $('hr_pRun').textContent = 'Checking…';
  try {
    const r = await payrollCompute(await readText(P.imp), await P.roster.arrayBuffer(), await pdfLines(P.journal));
    r.files = { imp: P.imp.name, roster: P.roster.name, journal: P.journal.name };
    r.period = (P.imp.name.match(/(20\d{6})/) || P.journal.name.match(/(20\d{6})/) || [, ''])[1];
    lastPayroll = r; renderPayroll(r);
    logRun('dt_payroll', { period: r.period, files: r.files, counts: { ...r.counts, not_paid: r.notPaid.length, not_on_roster: r.notRoster.length, paid_not_in_import: r.extras.length, not_salaried: r.anomalies.length }, flagged: r.notPaid.length + r.notRoster.length + r.anomalies.length });
  } catch (e) { $('hr_pErr').textContent = e.message || String(e); $('hr_pErr').style.display = 'block'; $('hr_pOut').classList.add('hidden'); console.error(e); }
  $('hr_pRun').textContent = 'Run check'; paintSlots();
}
function renderPayroll(r) {
  const c1 = r.notPaid.length, c2 = r.notRoster.length, c3 = r.anomalies.length;
  const tbl = (rows, cols) => rows.length ? `<div class="tw"><table><thead><tr>${cols.map(c => `<th class="${c.num ? 'num' : ''}">${c.h}</th>`).join('')}</tr></thead><tbody>${rows.map(x => `<tr class="${x._cls || ''}">${cols.map(c => `<td class="${c.num ? 'num' : ''}">${c.f(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '';
  $('hr_pOut').innerHTML = `
    <h2>Pay period ${esc(r.period ? r.period.replace(/(\d{4})(\d\d)(\d\d)/, '$2/$3/$1') : '')}</h2>
    <div class="files">${esc(r.files.imp)} · ${esc(r.files.roster)} · ${esc(r.files.journal)} — ${r.counts.imp} employees in the Import, ${r.counts.roster} on the roster, ${r.counts.journal} paid in the Journal</div>
    <div class="checks">
      <div class="check ${c1 ? 'bad' : 'good'}"><div class="t">1 · Everyone in the Import was paid</div><div class="n">${c1 ? c1 + ' NOT paid' : 'All paid ✓'}</div><div class="d">${c1 ? 'Submitted for pay but missing from the Payroll Journal. Check with Paychex before the pay date.' : 'Every Worker ID in the Import appears in the Journal.'}</div></div>
      <div class="check ${c2 ? 'warn' : 'good'}"><div class="t">2 · On the Paychex roster</div><div class="n">${c2 ? c2 + ' missing' : 'All on roster ✓'}</div><div class="d">${c2 ? 'In the Import but not in the Employee Listing — usually new hires. Add them to Paychex records.' : 'Every Worker ID is in the Employee Listing.'}</div></div>
      <div class="check ${c3 ? 'bad' : 'good'}"><div class="t">3 · Paid outside the Import are salaried</div><div class="n">${r.extras.length} paid, ${c3 ? c3 + ' not salaried' : 'all salaried ✓'}</div><div class="d">${c3 ? 'Hourly employees were paid without being in the Import. Review these.' : 'Everyone paid outside the hourly Import is on salary, as expected.'}</div></div>
    </div>
    ${c1 ? `<h3>⚠️ Not paid</h3>` + tbl(r.notPaid.map(x => ({ ...x, _cls: 'red' })), [{ h: 'Worker ID', f: x => esc(x.id) }, { h: 'Name', f: x => esc(x.name || '—') }, { h: 'Store', f: x => esc(x.store) }, { h: 'Hours', num: 1, f: x => fmt2(x.hours) }]) : ''}
    ${c2 ? `<h3>Missing from the Paychex roster</h3>` + tbl(r.notRoster, [{ h: 'Worker ID', f: x => esc(x.id) }, { h: 'Name (from Journal)', f: x => esc(x.name || '—') }, { h: 'Store', f: x => esc(x.store) }, { h: 'Hours', num: 1, f: x => fmt2(x.hours) }, { h: 'Paid?', f: x => x.paid ? 'Yes' : '<span class="pill r">No</span>' }]) : ''}
    ${r.extras.length ? `<h3>Paid but not in the Import</h3>` + tbl(r.extras.map(x => ({ ...x, _cls: x.type === 'Salary' ? '' : 'red' })), [{ h: 'Employee ID', f: x => esc(x.id) }, { h: 'Name', f: x => esc(x.name) }, { h: 'Pay type', f: x => x.type === 'Salary' ? 'Salary' : `<span class="pill r">${esc(x.type)}</span>` }]) : ''}
    <div class="actions"><button class="btn pri" id="hr_pDl">Download report (.xlsx)</button><button class="btn" id="hr_pCopy">Copy summary</button></div>`;
  $('hr_pOut').classList.remove('hidden');
  $('hr_pDl').onclick = () => payrollWorkbook(r).then(wb => download(wb, `Del Taco Payroll Check ${r.period || ''}.xlsx`.replace(' .xlsx', '.xlsx')));
  $('hr_pCopy').onclick = () => navigator.clipboard.writeText(payrollSummaryText(r)).then(() => { $('hr_pCopy').textContent = 'Copied ✓'; setTimeout(() => $('hr_pCopy').textContent = 'Copy summary', 1500); });
}
function payrollSummaryText(r) {
  const L = [`Del Taco payroll check — pay period ${r.period}`, `Import ${r.counts.imp} · Roster ${r.counts.roster} · Journal ${r.counts.journal}`, ''];
  L.push(r.notPaid.length ? `1. NOT PAID (${r.notPaid.length}): ` + r.notPaid.map(x => `${x.id} ${x.name || ''} (store ${x.store}, ${fmt2(x.hours)} hrs)`).join('; ') : '1. Everyone in the Import was paid.');
  L.push(r.notRoster.length ? `2. Missing from Paychex roster (${r.notRoster.length}): ` + r.notRoster.map(x => `${x.id} ${x.name || ''} (store ${x.store})`).join('; ') : '2. Everyone is on the Paychex roster.');
  L.push(r.anomalies.length ? `3. Paid outside the Import but NOT salaried (${r.anomalies.length}): ` + r.anomalies.map(x => `${x.id} ${x.name} (${x.type})`).join('; ') : `3. ${r.extras.length} paid outside the Import — all salaried.`);
  return L.join('\n');
}
async function payrollWorkbook(r) {
  const wb = new ExcelJS.Workbook();
  const s = wb.addWorksheet('Summary');
  s.columns = [{ width: 46 }, { width: 18 }, { width: 70 }];
  s.addRow(['Check', 'Result', 'Notes']);
  const row = (a, b, c, bad) => { const x = s.addRow([a, b, c]); x.getCell(2).fill = FILL(bad ? 'FFFFC7CE' : 'FFC6EFCE'); };
  row('1. Everyone in the Import was paid', r.notPaid.length ? `${r.notPaid.length} NOT paid` : 'All paid', 'Import Worker IDs missing from the Payroll Journal', r.notPaid.length);
  row('2. On the Paychex roster', r.notRoster.length ? `${r.notRoster.length} missing` : 'All on roster', 'Import Worker IDs missing from the Employee Listing', r.notRoster.length);
  row('3. Paid outside the Import are salaried', r.anomalies.length ? `${r.anomalies.length} not salaried` : 'All salaried', `${r.extras.length} paid but not in the Import`, r.anomalies.length);
  s.addRow([]); s.addRow(['Files', '', `${r.files.imp} · ${r.files.roster} · ${r.files.journal}`]);
  s.addRow(['Counts', '', `Import ${r.counts.imp} · Roster ${r.counts.roster} · Journal ${r.counts.journal}`]);
  styleHeader(s);
  const add = (name, cols, rows, red) => { const w = wb.addWorksheet(name); w.columns = cols.map(c => ({ header: c[0], key: c[1], width: c[2] })); rows.forEach(x => { const rr = w.addRow(x); if (red && red(x)) rr.eachCell(c => c.fill = FILL('FFFFC7CE')); }); styleHeader(w); };
  add('Not paid', [['Worker ID', 'id', 12], ['Name', 'name', 30], ['Store', 'store', 10], ['Hours', 'hours', 10]], r.notPaid, () => true);
  add('Missing from roster', [['Worker ID', 'id', 12], ['Name (from Journal)', 'name', 30], ['Store', 'store', 10], ['Hours', 'hours', 10], ['Paid?', 'paidTxt', 8]], r.notRoster.map(x => ({ ...x, paidTxt: x.paid ? 'Yes' : 'No' })));
  add('Paid not in Import', [['Employee ID', 'id', 12], ['Name', 'name', 30], ['Pay type', 'type', 10]], r.extras, x => x.type !== 'Salary');
  return wb;
}

/* ===================== Great Clips overtime ===================== */
const NAME = 'Employee Name', SALON = 'Salon #', HOURS = 'Total Hours Worked', WEEK = 'Week Ending';
function overtimeCompute(csv, fileName) {
  const { hdr, rows, raw } = csv;
  for (const k of [NAME, SALON, HOURS]) if (!hdr.includes(k)) throw new Error(`${fileName}: no "${k}" column — is it the weekly hours export?`);
  const weeks = [...new Set(rows.map(r => r[WEEK]).filter(Boolean))];
  let week = weeks.length === 1 ? weeks[0] : '';
  if (!week) { const m = fileName.match(/(20\d{2})-?(\d{2})-?(\d{2})/); if (m) week = `${m[1]}-${m[2]}-${m[3]}`; }
  const per = new Map();                  // name -> {total, salons: Map(salon -> hours)}
  for (const r of rows) {
    const n = String(r[NAME]).trim(); if (!n) continue;
    const h = parseFloat(String(r[HOURS]).replace(/,/g, '')) || 0;
    const p = per.get(n) || { total: 0, salons: new Map() }; p.total += h;
    if (h) p.salons.set(String(r[SALON]).trim(), (p.salons.get(String(r[SALON]).trim()) || 0) + h);
    per.set(n, p);
  }
  const ot = [...per].filter(([, p]) => p.total > 40 + 1e-9).map(([n, p]) => ({
    name: n, salons: p.salons.size, breakdown: [...p.salons].sort((a, b) => b[1] - a[1]).map(([s, h]) => `${s} (${fmt2(h)})`).join(', '),
    total: Math.round(p.total * 100) / 100, ot: Math.round((p.total - 40) * 100) / 100, multi: p.salons.size > 1
  })).sort((a, b) => (b.multi - a.multi) || (b.ot - a.ot));
  return { week, weeks, fileName, hdr, raw, rows: rows.length, ot, stylists: per.size, salonCount: new Set(rows.map(r => r[SALON])).size };
}
async function overtimeWorkbook(r) {
  const wb = new ExcelJS.Workbook();
  const src = wb.addWorksheet('Hours (source)');
  r.raw.filter((row, i) => i === 0 || row.some(c => String(c).trim() !== '')).forEach((row, i) =>
    src.addRow(i === 0 ? row : row.map(v => (v !== '' && !isNaN(v) && /^-?\d*\.?\d+$/.test(String(v).trim())) ? Number(v) : v)));
  styleHeader(src); src.columns.forEach(c => c.width = 14); src.getColumn(1).width = 26;
  const o = wb.addWorksheet('Overtime');
  o.columns = [{ header: 'Stylist', width: 28 }, { header: '# Salons Worked', width: 15 }, { header: 'Hours by Salon', width: 40 }, { header: 'Total Hours (all salons)', width: 22 }, { header: 'Overtime Hours', width: 15 }, { header: 'Flag', width: 40 }];
  r.ot.forEach(x => { const row = o.addRow([x.name, x.salons, x.breakdown, x.total, x.ot, x.multi ? 'Multi-salon — OT only visible combined' : 'Single salon']); row.eachCell(c => c.fill = FILL(x.multi ? 'FFFFEB9C' : 'FFC6EFCE')); });
  if (!r.ot.length) o.addRow(['No one over 40 hours this week']);
  styleHeader(o);
  return wb;
}
const otResults = [];
wireDrop($('hr_oDrop'), $('hr_oFile'), async files => {
  $('hr_oErr').style.display = 'none';
  const errs = [];
  for (const f of files) {
    if (!f.name.toLowerCase().endsWith('.csv')) { errs.push(`${f.name}: not a CSV`); continue; }
    try {
      const r = overtimeCompute(parseCSV(await readText(f)), f.name);
      const i = otResults.findIndex(x => x.week === r.week); if (i >= 0) otResults.splice(i, 1);
      otResults.push(r); r.drive = { state: 'saving' }; saveOvertime(r);
    } catch (e) { errs.push(e.message || String(e)); }
  }
  otResults.sort((a, b) => String(b.week).localeCompare(String(a.week)));
  if (errs.length) { $('hr_oErr').innerHTML = errs.map(esc).join('<br>'); $('hr_oErr').style.display = 'block'; }
  renderOvertime();
});
function renderOvertime() {
  $('hr_oOut').innerHTML = otResults.map((r, i) => {
    const multi = r.ot.filter(x => x.multi), single = r.ot.filter(x => !x.multi);
    const wk = r.week ? new Date(r.week + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : '(week not found)';
    return `<div class="card">
      <h2>Week ending ${esc(wk)}</h2>
      <div class="files">${esc(r.fileName)} — ${r.stylists} stylists across ${r.salonCount} salons${r.weeks.length > 1 ? ` · <b style="color:var(--red)">file has ${r.weeks.length} week-ending dates</b>` : ''}</div>
      <div class="checks">
        <div class="check ${multi.length ? 'warn' : 'good'}"><div class="t">Multi-salon overtime</div><div class="n">${multi.length}</div><div class="d">${multi.length ? 'Over 40 only when their salons are added together — payroll won’t see this at any one salon.' : 'No one goes over 40 by working at more than one salon.'}</div></div>
        <div class="check good"><div class="t">Single-salon overtime</div><div class="n">${single.length}</div><div class="d">Over 40 at one salon — shows on that salon’s payroll.</div></div>
      </div>
      ${r.ot.length ? `<div class="tw"><table><thead><tr><th>Stylist</th><th class="num">Salons</th><th>Hours by salon</th><th class="num">Total hours</th><th class="num">Overtime</th><th></th></tr></thead><tbody>
        ${r.ot.map(x => `<tr class="${x.multi ? 'yellow' : 'green'}"><td>${esc(x.name)}</td><td class="num">${x.salons}</td><td>${esc(x.breakdown)}</td><td class="num">${fmt2(x.total)}</td><td class="num"><b>${fmt2(x.ot)}</b></td><td>${x.multi ? '<span class="pill y">Multi-salon</span>' : '<span class="pill g">Single salon</span>'}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="note">No one worked more than 40 hours this week.</p>'}
      <div class="actions"><button class="btn pri" data-dl="${i}">Download ${esc((r.week || 'week').replace(/-/g, ''))}.xlsx</button><span class="note" data-drive="${i}">${driveLine(r)}</span></div>
    </div>`;
  }).join('');
  $('hr_oOut').querySelectorAll('[data-dl]').forEach(b => b.onclick = async () => { const r = otResults[+b.dataset.dl]; download(await overtimeWorkbook(r), `${(r.week || 'overtime').replace(/-/g, '')}.xlsx`); });
}


  window.HRX = { get lastPayroll() { return lastPayroll; }, otResults };
})();
