/* Accounting add-on: "Chase reimbursement" tab (accounting/chase.js). Added 2026-12-14.
   Reads acct_chase_months + acct_chase_reimb (written by Claude each month). Read-only for the team. */
(function () {
  const $ = id => document.getElementById(id);
  const e = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const m = n => (n === null || n === undefined || n === '') ? '' : (Number(n) < 0 ? '-' : '') + '$' + Math.abs(Number(n)).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const d = s => { if (!s) return ''; const x = new Date(String(s).length === 10 ? s + 'T12:00:00' : s); return isNaN(x) ? '' : x.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
  const st = document.createElement('style');
  st.textContent = `.cr-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-bottom:14px}
  .cr-kpi{background:#fff;border:1px solid #e8eaed;border-radius:10px;padding:10px 14px}.cr-kpi .l{font-size:11.5px;color:#6b7480;font-weight:600;text-transform:uppercase;letter-spacing:.03em}.cr-kpi .v{font-size:22px;font-weight:700;color:#1F3864}.cr-kpi .s{font-size:12px;color:#6b7480}
  .cr-ok{color:#0B6A0B;font-weight:700}.cr-bad{color:#9C0006;font-weight:700}.cr-wait{color:#7F6000;font-weight:700}
  .cr-tie{padding:10px 14px;border-radius:10px;margin-bottom:14px;font-weight:600}.cr-tie.ok{background:#C6EFCE;color:#0B6A0B}.cr-tie.bad{background:#FFC7CE;color:#9C0006}
  .cr-lines td{background:#fafbfc;font-size:12.5px}.cr-lines td:first-child{padding-left:28px}
  tr.cr-row{cursor:pointer}.cr-cp{border:1px solid #d6dbe2;background:#fff;border-radius:6px;font-size:11px;padding:1px 6px;margin-left:6px;cursor:pointer;color:#1F3864}.cr-cp:hover{background:#eef3fa}.cr-cp.ok{background:#C6EFCE;color:#0B6A0B;border-color:#C6EFCE}tr.cr-row:hover td{background:#f5f8fc}`;
  document.head.appendChild(st);

  const cpb = v => `<button type="button" class="cr-cp" data-crcopy="${Number(v || 0).toFixed(2)}" title="Copy amount">Copy</button>`;
  function init() {
    const nav = $('tabs'), main = document.querySelector('main');
    if (!nav || !main || $('tab-chase')) return;
    const btn = document.createElement('button'); btn.dataset.tab = 'chase'; btn.type = 'button'; btn.textContent = 'Chase reimbursement';
    nav.insertBefore(btn, nav.querySelector('[data-tab=cam]') || null);
    const sec = document.createElement('section'); sec.id = 'tab-chase'; sec.className = 'hidden';
    const foot = $('syncFoot'); foot ? main.insertBefore(sec, foot) : main.appendChild(sec);
    btn.addEventListener('click', () => {
      window.scrollTo(0, 0);
      nav.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === btn));
      main.querySelectorAll(':scope > section[id^="tab-"]').forEach(s => s.classList.toggle('hidden', s !== sec));
      try { history.replaceState(null, '', '#chase'); } catch (er) {}
      render();
    });
    nav.addEventListener('click', ev => { const b = ev.target.closest('button'); if (b && b !== btn) sec.classList.add('hidden'); }, true);
    if (location.hash === '#chase') setTimeout(() => btn.click(), 1200);
  }

  let month = null;
  async function render() {
    const sec = $('tab-chase'); sec.innerHTML = '<div class="card"><p class="hint">Loading…</p></div>';
    const months = await sb.from('acct_chase_months').select('*').order('statement_date', { ascending: false });
    if (months.error) { sec.innerHTML = `<div class="card"><h2>Couldn’t load</h2><p class="hint">${e(months.error.message)}</p></div>`; return; }
    if (!months.data.length) { sec.innerHTML = '<div class="card"><h2>No months yet</h2></div>'; return; }
    if (!month) month = months.data[0].month;
    const M = months.data.find(x => x.month === month) || months.data[0];
    const r = await sb.from('acct_chase_reimb').select('*').eq('month', M.month).order('sort');
    const rows = (r.data || []).filter(x => Number(x.workbook_amount) || x.status !== 'nothing');
    const total = rows.reduce((s, x) => s + Number(x.workbook_amount || 0), 0);
    const entered = rows.filter(x => x.qbo_verified), paid = rows.filter(x => x.bank_paid_date);
    const mism = rows.filter(x => Math.abs(Number(x.workbook_amount || 0) - Number(x.journal_total || 0)) > 0.005 || (x.qbo_amount != null && Math.abs(Number(x.qbo_amount) - Number(x.workbook_amount)) > 0.005));
    const tieOk = Math.abs(total + Number(M.personal_total || 0) - Number(M.chase_bill || 0)) < 0.01;
    let h = `<div class="card" style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><h2 style="margin:0">Chase reimbursement</h2>
      <select id="crMonth">${months.data.map(x => `<option${x.month === M.month ? ' selected' : ''}>${e(x.month)}</option>`).join('')}</select>
      <span class="hint" style="margin:0">Statement ${d(M.statement_date)} · journals stamped ${d(M.run_date)} · QuickBooks entries dated ${d(M.pay_date)}</span>
      <span style="margin-left:auto"><button class="btn sm primary" id="crCopy">Copy ACH list</button></span></div>`;
    h += `<div class="cr-kpis">
      <div class="cr-kpi"><div class="l">Chase bill</div><div class="v">${m(M.chase_bill)}</div><div class="s">statement new balance</div></div>
      <div class="cr-kpi"><div class="l">Companies owe Pranav</div><div class="v">${m(total)}</div><div class="s">${rows.length} companies · matches the monthly workbook</div></div>
      <div class="cr-kpi"><div class="l">Pranav’s share</div><div class="v">${m(M.personal_total)}</div><div class="s">personal / not coded (list below)</div></div>
      <div class="cr-kpi"><div class="l">In QuickBooks</div><div class="v ${entered.length === rows.length ? 'cr-ok' : 'cr-wait'}">${entered.length} / ${rows.length}</div><div class="s">entered &amp; checked in the register</div></div>
      <div class="cr-kpi"><div class="l">Paid from bank</div><div class="v ${paid.length === rows.length ? 'cr-ok' : 'cr-wait'}">${paid.length} / ${rows.length}</div><div class="s">Bill Pay cleared Wells Fargo</div></div></div>`;
    h += `<div class="cr-tie ${tieOk && !mism.length ? 'ok' : 'bad'}">${tieOk ? '✓' : '✗'} Companies ${m(total)} + Pranav’s share ${m(M.personal_total)} = ${m(total + Number(M.personal_total || 0))} ${tieOk ? '=' : '≠'} Chase bill ${m(M.chase_bill)}${mism.length ? ` · ${mism.length} company total(s) don’t match` : ' · every company ties to the workbook, its journal and QuickBooks'}</div>`;
    h += `<div class="card"><div class="scroll"><table class="tbl"><thead><tr><th>Company</th><th class="n">Workbook</th><th class="n">Journal (rows)</th><th class="n">QuickBooks</th><th>Entry</th><th>Bank paid</th><th>Status</th></tr></thead><tbody>`;
    rows.forEach(x => {
      const okJ = Math.abs(Number(x.workbook_amount) - Number(x.journal_total)) < 0.005;
      const okQ = x.qbo_amount != null && Math.abs(Number(x.qbo_amount) - Number(x.workbook_amount)) < 0.005;
      const stt = x.bank_paid_date ? '<span class="pill ok">Paid</span>' : x.qbo_verified ? '<span class="pill ok">Entered</span>' : x.status === 'flagged' ? '<span class="pill review">Needs a look</span>' : '<span class="pill blue">Pending</span>';
      h += `<tr class="cr-row" data-cr="${x.id}"><td><b>${e(x.company)}</b></td><td class="n nw">${m(x.workbook_amount)}${cpb(x.workbook_amount)}</td>
        <td class="n ${okJ ? '' : 'cr-bad'}">${m(x.journal_total)} <span class="muted small">(${x.journal_rows})</span> ${okJ ? '<span class="cr-ok">✓</span>' : '✗'}</td>
        <td class="n">${x.qbo_amount != null ? `${m(x.qbo_amount)} ${okQ ? '<span class="cr-ok">✓</span>' : '<span class="cr-bad">✗</span>'}` : '<span class="muted">—</span>'}</td>
        <td class="small">${x.qbo_date ? `${d(x.qbo_date)} · ${e(x.qbo_payee || '')}${x.qbo_verified ? ' · <span class="cr-ok">in register</span>' : ''}` : `<span class="muted">${e(x.note || '')}</span>`}</td>
        <td class="small">${x.bank_paid_date ? d(x.bank_paid_date) : '<span class="muted">not yet</span>'}</td><td>${stt}</td></tr>`;
      h += `<tr class="cr-lines hidden" data-crl="${x.id}"><td colspan="7"><table style="width:100%">${(x.lines || []).map(l => `<tr><td style="padding:2px 8px">${e(l.description)}</td><td style="padding:2px 8px">${e(l.account)}</td><td style="padding:2px 8px;text-align:right">${m(l.amount)}</td></tr>`).join('') || '<tr><td>No lines</td></tr>'}</table></td></tr>`;
    });
    h += `<tr class="total"><td>Companies total</td><td class="n">${m(total)}</td><td class="n">${m(rows.reduce((s, x) => s + Number(x.journal_total || 0), 0))}</td><td class="n">${m(rows.reduce((s, x) => s + Number(x.qbo_amount || 0), 0))}</td><td colspan="3"></td></tr>
      <tr><td><b>You owe personally</b></td><td class="n nw"><b>${m(M.personal_total)}</b>${cpb(M.personal_total)}</td><td colspan="5" class="small muted">personal / not charged to a company (${(M.exceptions || []).length} items, list below)</td></tr>
      <tr class="total"><td>Chase bill</td><td class="n nw">${m(M.chase_bill)}${cpb(M.chase_bill)}</td><td colspan="5" class="small">${tieOk ? '<span class="cr-ok">✓ companies + your share = statement new balance</span>' : `<span class="cr-bad">✗ off by ${m(Number(M.chase_bill || 0) - total - Number(M.personal_total || 0))}</span>`} · statement ${d(M.statement_date)}</td></tr></tbody></table></div>
      <p class="hint" style="margin-top:8px">Click a company to see its QuickBooks lines. Workbook = “Pranav Monthly Credit Card Reimbursement” (Sonaya Group › Accounting), journal = rows stamped with the reimbursement date.</p></div>`;
    const ex = M.exceptions || [];
    if (ex.length) h += `<details class="sec amber" open><summary>On the statement but not charged to a company <span class="n">${ex.length}</span><span class="why">${m(ex.reduce((s, x) => s + Number(x.amount || 0), 0))} — counted as Pranav’s. If one is a business expense, add it to that company’s journal and tell Claude.</span></summary><div class="secbody"><div class="scroll"><table class="tbl"><thead><tr><th>Date</th><th>Merchant</th><th class="n">Amount</th></tr></thead><tbody>${ex.map(x => `<tr><td class="nw">${e(x.date)}</td><td>${e(x.merchant)}</td><td class="n">${m(x.amount)}</td></tr>`).join('')}</tbody></table></div></div></details>`;
    if (M.note) h += `<p class="small muted">${e(M.note)}</p>`;
    sec.innerHTML = h;
    $('crMonth').onchange = ev => { month = ev.target.value; render(); };
    // Copy toggles: first click copies + stays checked (remembered per month in this browser); clicking again unchecks
    const ck = 'crCopied:' + M.month; let done = {}; try { done = JSON.parse(localStorage.getItem(ck) || '{}'); } catch (er) {}
    const paint = b => { const on = !!done[b.dataset.crkey]; b.textContent = on ? 'Copied ✓' : 'Copy'; b.classList.toggle('ok', on); b.title = on ? 'Click to uncheck' : 'Copy amount'; };
    sec.querySelectorAll('[data-crcopy]').forEach((b, i) => { b.dataset.crkey = (b.closest('tr').dataset.cr || b.closest('tr').innerText.split('\t')[0].trim() || i); paint(b);
      b.onclick = async ev => { ev.stopPropagation();
        if (done[b.dataset.crkey]) { delete done[b.dataset.crkey]; }
        else { try { await navigator.clipboard.writeText(b.dataset.crcopy); } catch (er) { (typeof toast === 'function' ? toast('Copy blocked by the browser', 3000) : alert('Copy blocked')); return; } done[b.dataset.crkey] = 1; }
        try { localStorage.setItem(ck, JSON.stringify(done)); } catch (er) {} paint(b); }; });
    sec.querySelectorAll('[data-cr]').forEach(tr => tr.onclick = () => sec.querySelector(`[data-crl="${tr.dataset.cr}"]`).classList.toggle('hidden'));
    $('crCopy').onclick = async () => {
      const txt = rows.filter(x => Number(x.workbook_amount)).map(x => `${x.company}\t${Number(x.workbook_amount).toFixed(2)}`).join('\n') + `\nTOTAL\t${total.toFixed(2)}`;
      try { await navigator.clipboard.writeText(txt); $('crCopy').textContent = 'Copied ✓'; setTimeout(() => $('crCopy') && ($('crCopy').textContent = 'Copy ACH list'), 1800); } catch (er) { if (typeof toast === 'function') toast('Copy blocked by the browser — select the table instead', 4000); }
    };
  }
  let tries = 0; const t = setInterval(() => { tries++; if ($('tabs') && document.querySelector('main') && typeof sb !== 'undefined') { clearInterval(t); init(); } if (tries > 60) clearInterval(t); }, 300);
})();
