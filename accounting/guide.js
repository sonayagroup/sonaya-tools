// Accounting dashboard — guided tour + help guide (accounting/guide.js). Added 2026-12-14.
// Tour: spotlight walk-through of the real screen. Auto-starts on a person's first sign-in; "? Guide" button reopens it.
(function () {
  const $ = id => document.getElementById(id);
  const css = `
  #tgBtn{margin-left:2px}
  .tg-dim{position:fixed;inset:0;z-index:900;pointer-events:auto}
  .tg-hole{position:fixed;z-index:901;border-radius:10px;box-shadow:0 0 0 9999px rgba(20,28,40,.58);transition:all .25s ease;pointer-events:none;outline:3px solid #4A7CC9;outline-offset:2px}
  .tg-pop{position:fixed;z-index:902;background:#fff;color:#1c2430;border-radius:12px;box-shadow:0 12px 40px rgba(0,0,0,.28);width:min(380px,calc(100vw - 24px));padding:16px 18px 14px;font-size:14px;line-height:1.5}
  .tg-pop h3{margin:0 0 6px;font-size:16px;color:#1F3864}
  .tg-pop p{margin:0 0 8px}.tg-pop ul{margin:0 0 8px;padding-left:18px}.tg-pop li{margin:2px 0}
  .tg-nav{display:flex;align-items:center;gap:8px;margin-top:10px}
  .tg-nav .ct{margin-right:auto;color:#6b7480;font-size:12px}
  .tg-dots{display:flex;gap:4px;margin-top:8px}.tg-dots i{width:6px;height:6px;border-radius:50%;background:#dfe3e8}.tg-dots i.on{background:#1F3864}
  .gd h2{margin:0 0 4px}.gd .lead{color:#6b7480;margin:0 0 14px}
  .gd details{border:1px solid #e8eaed;border-radius:10px;margin:0 0 8px;background:#fff}
  .gd summary{cursor:pointer;padding:10px 14px;font-weight:700;color:#1F3864;list-style:none}
  .gd summary::-webkit-details-marker{display:none}.gd summary:before{content:'▸ ';color:#4A7CC9}.gd details[open] summary:before{content:'▾ '}
  .gd .b{padding:0 14px 12px}.gd .b p{margin:6px 0}.gd .b ul,.gd .b ol{margin:6px 0;padding-left:20px}.gd .b li{margin:3px 0}
  .gd kbd{border:1px solid #cfd6df;border-bottom-width:2px;border-radius:4px;padding:0 5px;font-size:12px;background:#f3f5f8}
  .gd .row{display:flex;gap:8px;margin-top:14px;flex-wrap:wrap}
  .gd .legend span{display:inline-block;padding:1px 8px;border-radius:999px;font-size:12px;font-weight:600;margin-right:4px}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  const tab = t => () => { const b = document.querySelector(`#tabs [data-tab="${t}"]`); if (b && !b.classList.contains('on')) b.click(); };
  const isOwner = () => { const u = document.getElementById('tabUsers'); return u && !u.classList.contains('hidden'); };

  // Each step: el = selector (first visible match), before = run first (switch tab), title, body (HTML).
  const STEPS = [
    { el: null, before: tab('todo'), title: 'Welcome to Accounting 👋',
      body: `<p>This is where we review the books for all 20 companies (15 Great Clips salons, Del Taco, Koala, Sonaya, Paisano and Real Estate).</p>
      <p><b>Claude does the data entry</b> — invoices, bank clearing, reconciliations. <b>Your job</b> is to answer its questions, check what it flags, and sign off each company every day.</p>
      <p>This 2-minute tour shows where everything is. You can reopen it anytime with <b>Guide</b> at the top.</p>` },
    { el: '#selCompany', before: tab('todo'), title: 'Pick a company',
      body: `<p>Every tab follows this picker. <b>All companies</b> shows everything; pick one to see only its items.</p>` },
    { el: '.dr-top', before: tab('todo'), title: 'Today’s progress',
      body: `<p>How many companies are signed off today and how many items are still open.</p>
      <p>The chip on the right should be green (<b>● Invoices synced</b>). If it turns red, invoices aren’t reaching the dashboard — tell Pranav.</p>` },
    { el: '.board', before: tab('todo'), title: 'The company board',
      body: `<p>One tile per company. Colors tell you where to start:</p>
      <ul><li><b style="color:#9C0006">Red</b> — reconciliation issues or questions waiting on you. Do these first.</li>
      <li><b style="color:#7F6000">Amber</b> — other open items (missing bills, links, bills to record).</li>
      <li><b style="color:#0B6A0B">Green ✓</b> — reviewed today, nothing open.</li></ul>
      <p><b>bank late</b> on a tile means Claude didn’t clear that company’s bank on its scheduled day — tell Pranav.</p>
      <p>The bottom line shows who reviewed it and when the bank was last cleared. <b>Click a tile</b> to work that company.</p>
      <p class="small">Claude clears Del Taco and Koala Mon–Fri, Great Clips Tue–Fri, and Sonaya, Paisano and Real Estate on Wednesdays — so “bank 2 days ago” on those is normal.</p>` },
    { el: '.focusbar', before: tab('todo'), title: 'Work one company, then sign it off',
      body: `<p>With a company picked, clear its items below, then click <b>✓ Mark reviewed for today</b>.</p>
      <p><b>Next →</b> jumps to the next company that isn’t signed off. Keyboard: <kbd>N</kbd> next, <kbd>R</kbd> mark reviewed, <kbd>A</kbd> all companies.</p>` },
    { el: 'details.sec.amber:not([data-sec])', before: tab('todo'), title: 'From Claude',
      body: `<p>Notes from Claude: things it needs help with (🙋), suggestions (💡) or something it learned (📘). Read them, bring anything unclear to Pranav, then click <b>Done</b> or <b>Dismiss</b>.</p>` },
    { el: 'details.sec[data-sec]', before: tab('todo'), title: 'The review sections (top = most urgent)',
      body: `<ul><li><b>Reconciliation issues</b> — bank and QuickBooks disagree, grouped by company. Click <b>Resolve</b>, or <b>Asked GM</b> to park a cash difference until the GM answers. The green bar accepts every cash difference under $1 in one click.</li>
      <li><b>Questions to answer</b> — Claude needs a decision. Click the answer button (or <b>Something else…</b> and type it).</li>
      <li><b>Missing or unusually high bills</b> — check with the vendor, then <b>Done</b>.</li>
      <li><b>Invoice not attached</b> — download it from the vendor link, forward to accounting@sonayagroup.com, then <b>Done</b>. <b>Company unknown</b> rows: pick the company, or click <b>Not an invoice</b>.</li>
      <li><b>In QuickBooks — review & record</b> — Del Taco bills Claude codes and records itself — no review needed; they tick off once recorded. Bills Claude isn’t sure how to code come to you as questions instead.</li></ul>
      <p>Tick several rows and use the green button to mark them in one go.</p>` },
    { el: '#btnUpload', before: tab('todo'), title: 'Upload',
      body: `<p>For anything that doesn’t come by email:</p>
      <ul><li><b>Invoice</b> from a vendor portal</li><li><b>Delivery / catering payout report</b> (DoorDash, Uber Eats, Grubhub, ezCater, Olo)</li>
      <li><b>AMEX statement</b> (asked for from the 1st of each month)</li><li><b>Bank statement</b></li></ul>
      <p>Claude picks it up within about 15 minutes and enters it like an emailed invoice. Never email passwords or card numbers.</p>` },
    { el: '#tabs [data-tab="bank"]', before: tab('bank'), title: 'Bank clearing',
      body: `<p>Claude matches every Wells Fargo transaction to QuickBooks each weekday morning.</p>
      <p><b>Needs a look</b> lists what didn’t match. Click <b>Resolve</b> and either:</p>
      <ul><li><b>Resolve – Claude does it</b>: tell Claude what to do (for a cash deposit difference, type the amount the GM confirmed). Claude fixes it in QuickBooks on its next run.</li>
      <li><b>Mark resolved</b>: you already fixed it yourself.</li></ul>
      <p><b>Waiting for Claude</b> shows instructions you’ve sent that aren’t done yet.</p>` },
    { el: '#tabs [data-tab="log"]', before: tab('log'), title: 'All invoices',
      body: `<p>Every invoice the system has received, with its status, company, amount and a link to the PDF. Use the search box to find one — <kbd>/</kbd> jumps here from anywhere.</p>` },
    { el: '#tabs [data-tab="hist"]', before: tab('hist'), title: 'History',
      body: `<p>Who did what and when: answers, items marked done, bills reviewed, and what Claude entered in QuickBooks. Filter by person or type. Use it to check something was handled before doing it twice.</p>` },
    { el: '#tabs [data-tab="chase"]', before: tab('todo'), title: 'Chase reimbursement',
      body: `<p>Each month: what every company owes Pranav for business charges on his Chase card, checked three ways (monthly workbook = stamped journal rows = the QuickBooks entry). Shows what's entered, what's paid from the bank, and the charges left as Pranav's. <b>Copy ACH list</b> gives the amounts to send.</p>` },
    { el: '#tabs [data-tab="grt"]', before: tab('todo'), title: 'Gross receipts tax',
      body: `<p>One tab for both brands — switch between <b>Great Clips</b> and <b>Del Taco</b> at the top. Great Clips: upload the Salon Summary – Calendar Month CSV. Del Taco: upload the month's Power BI sales summary plus the DoorDash, Uber Eats and GrubHub files (and the QuickBooks P&L for a sales check). You see every salon/store's taxable sales and GRT due before saving; Claude updates the Drive workbooks, and payments show as they clear Wells Fargo.</p>` },
    { el: '#tabs [data-tab="cam"]', before: tab('todo'), title: 'CAM reconciliation',
      body: `<p>Common-area (CAM) expenses and year-end tenant statements for the Paisano building and the other properties. Pick the property and year, then use its own tabs: Summary, Add invoices, To review, All invoices, Tenant statements, Setup. Claude adds CAM expenses automatically whenever it enters a bill for Patel Paisano or Patel Real Estate. Only people with CAM access see the data.</p>` },
    { el: '#tabs [data-tab="payroll"]', before: tab('todo'), title: 'DT payroll check',
      body: `<p>Before each Del Taco payroll: drop in the Paychex Import CSV, the Employee Listing and the Payroll Journal PDF, then <b>Run check</b>. It confirms every employee ID matches and everyone in the import was paid, and gives a summary to copy.</p>` },
    { el: '#tabs [data-tab="overtime"]', before: tab('todo'), title: 'GC overtime',
      body: `<p>Weekly Great Clips overtime: load each salon’s hours files and it shows who worked over 40 hours across salons.</p>` },
    { el: '#tabs [data-tab="users"]', owner: true, before: tab('todo'), title: 'Users (owners only)',
      body: `<p>Invite people (they get an email to set a password), choose <b>Owner</b> or <b>Finance</b>, give CAM access, or switch someone off.</p>` },
    { el: '#tgBtn', before: tab('todo'), title: 'That’s it',
      body: `<p>A normal day: <b>red tiles first → answer questions → resolve bank items → clear the rest → Mark reviewed</b> for each company.</p>
      <p>Not sure about something? Leave it open and ask Pranav — Claude will keep it on the list. The full guide is under <b>Guide</b>.</p>` },
  ];

  let i = 0, steps = [], dim, hole, pop;
  const visible = el => el && el.offsetParent !== null && el.getBoundingClientRect().width > 0;
  const find = sel => sel ? [...document.querySelectorAll(sel)].find(visible) : null;
  function close() { [dim, hole, pop].forEach(x => x && x.remove()); dim = hole = pop = null; document.removeEventListener('keydown', key, true); window.removeEventListener('resize', place); markSeen(); }
  function key(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); go(i + 1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); go(i - 1); } }
  function place() {
    const s = steps[i]; const el = find(s.el);
    if (el) {
      el.scrollIntoView({ block: 'center', behavior: 'instant' in document.documentElement.style ? 'instant' : 'auto' });
      dim.style.background = 'transparent'; const r = el.getBoundingClientRect(), pad = 6;
      Object.assign(hole.style, { display: 'block', left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: Math.min(r.height, innerHeight * 0.6) + pad * 2 + 'px' });
      const pw = pop.offsetWidth, ph = pop.offsetHeight, below = r.top + Math.min(r.height, innerHeight * 0.6) + 16;
      let top = below + ph < innerHeight ? below : r.top - ph - 16; if (top < 8) top = Math.max(8, innerHeight - ph - 12);
      let left = Math.min(Math.max(8, r.left), innerWidth - pw - 12);
      Object.assign(pop.style, { top: top + 'px', left: left + 'px', transform: 'none' });
    } else {
      hole.style.display = 'none'; dim.style.background = 'rgba(20,28,40,.58)';
      Object.assign(pop.style, { top: '50%', left: '50%', transform: 'translate(-50%,-50%)' });
    }
  }
  function go(n) {
    if (n < 0) return; if (n >= steps.length) return close();
    i = n; const s = steps[i];
    try { s.before && s.before(); } catch (e) {}
    setTimeout(() => {
      pop.innerHTML = `<h3>${s.title}</h3>${s.body}<div class="tg-dots">${steps.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>
        <div class="tg-nav"><span class="ct">${i + 1} of ${steps.length}</span>
        ${i ? '<button class="btn sm" data-tg="back">Back</button>' : '<button class="btn sm" data-tg="skip">Skip tour</button>'}
        <button class="btn sm primary" data-tg="next">${i === steps.length - 1 ? 'Finish' : 'Next'}</button></div>`;
      pop.querySelector('[data-tg=next]').onclick = () => go(i + 1);
      const b = pop.querySelector('[data-tg=back]'); if (b) b.onclick = () => go(i - 1);
      const sk = pop.querySelector('[data-tg=skip]'); if (sk) sk.onclick = close;
      place();
    }, 180);
  }
  function startTour() {
    close(); const m = document.getElementById('modal'); if (m) m.style.display = 'none';
    steps = STEPS.filter(s => !s.owner || isOwner());
    dim = document.createElement('div'); dim.className = 'tg-dim'; dim.onclick = e => e.stopPropagation();
    hole = document.createElement('div'); hole.className = 'tg-hole';
    pop = document.createElement('div'); pop.className = 'tg-pop'; pop.setAttribute('role', 'dialog');
    document.body.append(dim, hole, pop);
    document.addEventListener('keydown', key, true); window.addEventListener('resize', place);
    go(0);
  }

  // ---------- written guide (modal) ----------
  const GUIDE = `<div class="gd"><h2>How to use Accounting</h2><p class="lead">Claude enters invoices, clears the bank and reconciles every weekday. You review, answer and sign off.</p>
  <details open><summary>Your daily routine (10–20 minutes)</summary><div class="b"><ol>
    <li>Open <b>Daily review</b>. Check the sync chip is green.</li>
    <li>Click the first <b>red</b> tile. Fix <b>Reconciliation issues</b> and answer <b>Questions</b> first.</li>
    <li>Work the amber sections (missing bills, links, bills to record).</li>
    <li>Click <b>✓ Mark reviewed for today</b>, then <b>Next →</b> (or press <kbd>N</kbd>).</li>
    <li>Repeat until the bar says all companies are reviewed.</li></ol></div></details>
  <details><summary>When Claude updates each company</summary><div class="b"><ul>
    <li><b>Del Taco</b> — every weekday morning, plus bill coding every hour during the day.</li>
    <li><b>Koala</b> — every weekday morning.</li>
    <li><b>Great Clips (15 salons)</b> — Tuesday to Friday (managers deposit Mondays and Fridays).</li>
    <li><b>Sonaya Group, Patel Paisano, Patel Real Estate</b> — Wednesdays only.</li></ul>
    <p>Review a company on the days it was updated; on other days its tile usually has nothing new.</p></div></details>
  <details><summary>Tile colors</summary><div class="b legend"><p><span style="background:#FFC7CE;color:#9C0006">Red</span> reconciliation issue or question — urgent.
    <span style="background:#FFEB9C;color:#7F6000">Amber</span> other open items. <span style="background:#C6EFCE;color:#0B6A0B">Green</span> reviewed, nothing open. A <b>bank late</b> tag means the bank wasn’t cleared on that company’s scheduled day.
    Each tile also shows who signed it off and how many days since the bank was cleared.</p></div></details>
  <details><summary>Answering Claude’s questions</summary><div class="b"><p>Click the answer button (or <i>Something else…</i>, type it and press Enter). The row shows <i>Saved — applies in ≤15 min</i>; Claude routes the invoice on its next pass. You don’t need to do anything in QuickBooks.</p></div></details>
  <details><summary>Bank clearing — Resolve</summary><div class="b"><ul>
    <li><b>In the bank, not in QuickBooks</b> — a charge or deposit nobody entered. Tell Claude what it is (vendor, account, company) with <b>Resolve – Claude does it</b>.</li>
    <li><b>In QuickBooks, not cleared at the bank yet</b> — usually just timing (a check not cashed). Mark resolved once you’ve confirmed.</li>
    <li><b>Amount doesn’t match</b> — tell Claude the correct amount and why.</li>
    <li><b>Cash deposit doesn’t match</b> — confirm the deposit with the GM / salon manager, then enter the confirmed amount. While you wait for the GM, click <b>Asked GM</b>: it moves to <b>Waiting on GM</b> so it stops cluttering the urgent list. When they answer, click <b>GM answered → Resolve</b>.</li>
    <li><b>Small differences</b> — the green <b>Accept N small cash differences under $1</b> bar closes them all at once (click twice to confirm). Ones Claude already booked to Cash Over/Short close immediately; the rest Claude books on its next run.</li></ul>
    <p>If you already fixed it in QuickBooks yourself, use <b>Mark resolved</b> and say what you did. <b>Undo</b> takes back an instruction Claude hasn’t applied yet.</p></div></details>
  <details><summary>Bills in QuickBooks (Del Taco)</summary><div class="b"><p>Claude codes each bill (vendor, account, store class, attachment) in QuickBooks → Expenses → Bills → <b>For review</b>, checks for duplicates and records it. The dashboard ticks it off automatically within the hour. If something looks wrong on a recorded bill, leave a note for Pranav — don’t delete it.</p></div></details>
  <details><summary>Missing bills and invoice links</summary><div class="b"><p><b>Missing / unusually high</b>: a regular bill didn’t arrive or is much higher than normal — check with the vendor, then <b>Done</b>.<br>
    <b>Invoice not attached</b>: the email only had a link. A yellow <b>Company unknown</b> tag means the email didn’t say which company — open it, then pick the company in <b>Assign company…</b> (Claude files it there), or click <b>Not an invoice</b> (twice to confirm) for receipts that aren’t business invoices. Open it, download the PDF, forward it to <b>accounting@sonayagroup.com</b> (or use <b>Upload</b>), then <b>Done</b>.</p></div></details>
  <details><summary>Uploading files</summary><div class="b"><p><b>⬆ Upload</b> takes invoices from vendor portals, delivery/catering payout reports, the monthly AMEX statement and bank statements (PDF, image, CSV, Excel). Pick the company, drop the file, Upload. <i>Recent uploads</i> shows when Claude picked it up.</p></div></details>
  <details><summary>Finding something</summary><div class="b"><p><b>All invoices</b> lists everything received (press <kbd>/</kbd> to search). <b>History</b> shows who answered, resolved or entered what — check it before redoing something.</p></div></details>
  <details><summary>Other tabs</summary><div class="b"><ul><li><b>DT payroll check</b> — before each Del Taco payroll, drop the Paychex Import CSV, Employee Listing and Payroll Journal PDF, then <b>Run check</b>.</li>
    <li><b>GC overtime</b> — weekly Great Clips hours files → who went over 40 hours across salons.</li>
    <li><b>CAM reconciliation</b> — Paisano building common-area charges (CAM access only).</li>
    <li><b>Users</b> — owners only: invite people, set Owner/Finance, switch access off.</li></ul></div></details>
  <details><summary>Gross receipts tax (GRT) — Great Clips and Del Taco</summary><div class="b"><p>Pick <b>Great Clips</b> or <b>Del Taco</b> at the top of the tab; the month list, upload and history follow that choice.</p><p><b>Great Clips upload:</b> run <i>Salon Summary – Calendar Month</i> for all 15 salons for last month, export as CSV, and use <b>Upload Salon Summary CSV</b>. Claude enters the sales in each salon's Monthly Calculations workbook, adds the month to GRT Confirmations.xlsx and emails Alejandra. Alejandra clicks <b>Mark entered</b> as she files each LLC.</p><p><b>Del Taco upload:</b> use <b>Upload the month's files</b> and drop them all at once — the Power BI sales summary (.xlsx, Export sheet), DoorDash, Uber Eats and GrubHub CSVs (EZ Cater if any) and, optionally, the QuickBooks P&L CSV for the sales check. Each file is recognised by its columns. Net taxable = Power BI net food sales − delivery-app sales; GRT due = net taxable × the store's rate. Claude builds the month's tab in 2026 Monthly Calculations (Del Taco › Accounting › CRS Tax › 2026). The county table shows what was filed in TAP once Claude records it.</p><p><b>Paid:</b> due the 25th of the next month. Claude matches the state's “TAX_REV_GRT … TRD PMNT” debit in Wells Fargo and books the month-end adjustment and the payment in QuickBooks by copying last month's entries. A red amount means the bank debit differs from GRT due. <b>12-month history</b> shows every salon or store side by side.</p></div></details>
  <details><summary>Chase reimbursement</summary><div class="b"><p>Read-only. Each company’s line must show ✓ in all three columns (workbook, journal, QuickBooks). The green bar at the top confirms companies + Pranav’s share = the Chase bill. Click a company to see its QuickBooks lines. Charges at the bottom aren’t coded to any company — if one is a business expense, add it to that company’s transaction journal and tell Claude.</p></div></details>
  <details><summary>Keyboard shortcuts</summary><div class="b"><p><kbd>N</kbd> next company · <kbd>A</kbd> all companies · <kbd>R</kbd> mark reviewed · <kbd>/</kbd> search invoices · <kbd>Esc</kbd> closes any pop-up. On long pages, <b>↑ Top</b> (bottom right) jumps back up.</p></div></details>
  <details><summary>Rules</summary><div class="b"><ul><li>Don’t pay or schedule payments from the dashboard or QuickBooks — that stays with Pranav’s process.</li>
    <li>Don’t edit reconciled (R) transactions in QuickBooks; send Claude an instruction instead.</li>
    <li>Not sure? Leave the item open and ask Pranav. Nothing is lost by waiting a day.</li></ul></div></details>
  <div class="row"><button class="btn primary" id="gdTour">Take the tour</button><button class="btn" id="gdClose">Close</button></div></div>`;
  function openGuide() {
    const m = $('modal'), box = $('modalBox'); if (!m || !box) return startTour();
    box.innerHTML = GUIDE; m.style.display = 'flex';
    const b = document.getElementById('modalBox');
    b.querySelector('#gdTour').onclick = () => { m.style.display = 'none'; startTour(); };
    b.querySelector('#gdClose').onclick = () => { m.style.display = 'none'; };
  }

  // ---------- first-time auto start (per person, per browser) ----------
  const who = () => (document.getElementById('whoami') || {}).textContent || '';
  const seenKey = () => 'acctTourSeen:' + who().replace(/^Signed in as /, '');
  function seen() { try { return localStorage.getItem(seenKey()) === '1'; } catch (e) { return true; } }
  function markSeen() { try { localStorage.setItem(seenKey(), '1'); } catch (e) {} }

  function addButton() {
    if ($('tgBtn')) return; const anchor = $('btnRefresh'); if (!anchor) return;
    const b = document.createElement('button'); b.className = 'btn sm'; b.id = 'tgBtn'; b.textContent = 'Guide'; b.title = 'How to use this dashboard';
    b.onclick = openGuide; anchor.parentNode.insertBefore(b, anchor);
  }
  addButton();
  if (location.hash === '#tour') setTimeout(startTour, 1500);
  // wait until signed in and the board has rendered, then auto-start once
  let tries = 0; const t = setInterval(() => {
    tries++; const ready = who() && document.querySelector('.board');
    if (ready) { clearInterval(t); if (!seen() && location.hash !== '#tour') setTimeout(startTour, 600); }
    if (tries > 120) clearInterval(t);
  }, 500);
  window.acctTour = startTour; window.acctGuide = openGuide;
})();
