// ═══ Koala commission & payout math — ONE copy, used by the Estimator App (built in) and the Koala Dashboard
// (loaded as koala-comm-math.js). Pure functions, no page globals. Amounts are never rounded here — round only for display (to the cent).
(function (G) {
  const n = v => { const x = parseFloat(v); return isFinite(x) ? x : 0; };
  const clone = o => JSON.parse(JSON.stringify(o));
  const merge = (base, over) => {
    if (!over || typeof over !== 'object' || Array.isArray(over)) return over === undefined ? base : over;
    const out = Array.isArray(base) ? [] : { ...(base || {}) };
    Object.keys(over).forEach(k => { out[k] = (base && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) ? merge(base[k], over[k]) : over[k]; });
    return out;
  };
  const TYPES = ['Residential (Retrofit)', 'Residential (New Construction/Remodel)', 'Commercial (Retrofit)', 'Commercial (New Construction/Remodel)'];
  const MATERIAL_SALE = 'Material Sale';

  // Current plan = Jacob Martin's Actuals Build Form (Dec 2026). Pay months before `since` use `before` on top
  // (the March–November 2026 trackers: no 60% Retrofit tier, paired crew leads each got the full bonus), so past payouts never change.
  const DEFAULT_PLAN = {
    since: '2026-12',
    tiers: {
      'Residential (Retrofit)': [{ min: 40, rate: 1 }, { min: 50, rate: 2 }, { min: 60, rate: 3 }],
      'Residential (New Construction/Remodel)': [{ min: 20, rate: 1 }, { min: 30, rate: 2 }, { min: 40, rate: 3 }],
      'Commercial (Retrofit)': [{ min: 20, rate: 1 }, { min: 30, rate: 2 }, { min: 40, rate: 3 }],
      'Commercial (New Construction/Remodel)': [{ min: 20, rate: 1 }, { min: 30, rate: 2 }, { min: 40, rate: 3 }],
    },
    overrides: { Brian: { 'Residential (Retrofit)': [{ min: 50, rate: 3 }] } },   // Brian's separate plan
    crewLead: { minBeatPts: 5, sharePct: 5, pairEachFull: false },                // two crew leads split 50/50
    materialSale: { pct: 5 },                                                      // 5% of Total Income, split between estimators, out of averages
    crewBonusSplit: 'even',                                                        // estimate crew bonuses split evenly across everyone on the job
    before: { tiers: { 'Residential (Retrofit)': [{ min: 40, rate: 1 }, { min: 50, rate: 2 }] }, crewLead: { pairEachFull: true } },
    people: [],
  };
  const fullPlan = stored => merge(clone(DEFAULT_PLAN), stored || {});
  const planFor = (plan, month) => (plan.since && month && month < plan.since && plan.before) ? merge(clone(plan), plan.before) : plan;

  function jobCalc(j, plan) {
    const rbf = n(j.rbf), aL = n(j.actual_labor), aM = n(j.actual_material), eL = n(j.est_labor), eM = n(j.est_material);
    const complete = rbf > 0 && j.actual_labor != null && j.actual_labor !== '' && j.actual_material != null && j.actual_material !== '';
    const addl = n((j.detail || {}).addlDiff);   // Job Costing: additional cost (trip / fuel / per diem / lodging) estimate − actual counts against the job
    const income = rbf - aL - aM + addl;
    const actual = complete ? income / rbf * 100 : null;
    const quoted = j.quoted_margin == null || j.quoted_margin === '' ? null : n(j.quoted_margin);
    const beat = actual != null && quoted != null ? actual - quoted : null;
    const laborDiff = eL - aL, matDiff = eM - aM, overShort = laborDiff + matDiff + addl;
    const cl = plan.crewLead || DEFAULT_PLAN.crewLead;
    const bonus = beat != null && beat >= n(cl.minBeatPts) - 1e-9 && !j.callback ? Math.max(0, overShort * n(cl.sharePct) / 100) : 0;
    return { rbf, income, actual, quoted, beat, marginDiff: beat != null && beat >= n(cl.minBeatPts) - 1e-9 ? beat : 0, laborDiff, matDiff, overShort, bonus, complete, materialSale: j.project_type === MATERIAL_SALE };
  }
  function rate(plan, person, type, avg) {
    const t = ((plan.overrides || {})[person] || {})[type] || (plan.tiers || {})[type] || [];
    let r = 0;
    t.slice().sort((a, b) => n(a.min) - n(b.min)).forEach(x => { if (avg >= n(x.min) - 1e-9) r = n(x.rate); });
    return r;
  }
  const groupName = ests => (ests || []).filter(Boolean).join(' & ') || '(no estimator)';
  const splitNames = s => String(s || '').split(/\s*&\s*/).map(x => x.trim()).filter(x => x && !/^no crew lead$/i.test(x));

  // jobs = koala_commission_jobs rows of ONE pay month; plan = full plan (planFor is applied here)
  function report(jobs, planIn, month) {
    const plan = planFor(planIn, month || (jobs[0] && jobs[0].pay_month));
    const groups = new Map(), warn = [], payouts = {}, leads = {}, sales = {}, crew = {};
    const add = (obj, who, amt, extra) => { const p = obj[who] = obj[who] || { total: 0, jobs: 0, rbf: 0, income: 0, lines: [] }; p.total += amt; p.jobs++; if (extra) Object.keys(extra).forEach(k => { if (k === 'line') p.lines.push(extra.line); else p[k] += extra[k]; }); };
    jobs.forEach(j => {
      const c = jobCalc(j, plan), name = j.customer || '(no name)', ests = (j.estimators || []).filter(Boolean);
      if (!c.complete) { warn.push(`${name}: missing Revenue Before Fees or actual labor/material — not counted.`); return; }
      if (!j.project_type) { warn.push(`${name}: no project type — not counted.`); return; }
      if (!ests.length) warn.push(`${name}: no sales estimator — commission not assigned.`);
      // crew lead bonus
      const dd = j.detail || {}, leadNames = (dd.crewLeads || []).filter(Boolean).length ? dd.crewLeads.filter(Boolean) : splitNames(j.crew_lead);   // Job Costing sends full names
      if (c.bonus && leadNames.length) {
        const each = plan.crewLead && plan.crewLead.pairEachFull === false ? c.bonus / leadNames.length : c.bonus;
        leadNames.forEach(who => add(leads, who, each, { line: { customer: name, amount: each, jobBonus: c.bonus } }));
      }
      // crew bonuses on the estimate, split evenly across everyone who worked the job
      const d = j.detail || {}, cb = n(d.crewBonus), people = (d.crewOnJob || []).filter(Boolean);
      if (cb > 0) {
        if (!people.length) warn.push(`${name}: crew bonus ${cb.toFixed(2)} but no crew hours logged — not split.`);
        else { const each = cb / people.length; people.forEach(who => add(crew, who, each, { line: { customer: name, amount: each, jobBonus: cb } })); }
      }
      // Material Sale: 5% of Total Income, split between the estimators, kept out of the margin averages
      if (c.materialSale) {
        const pct = n((plan.materialSale || {}).pct), amt = Math.max(0, c.income) * pct / 100, per = ests.length ? amt / ests.length : 0;
        ests.forEach(who => add(sales, who, per, { income: c.income / ests.length, line: { customer: name, amount: per, income: c.income } }));
        return;
      }
      const key = groupName(ests) + '|' + j.project_type;
      if (!groups.has(key)) groups.set(key, { people: ests, type: j.project_type, jobs: [], sumA: 0, sumQ: 0, nQ: 0, rbf: 0 });
      const g = groups.get(key); g.jobs.push(j); g.sumA += c.actual; if (c.quoted != null) { g.sumQ += c.quoted; g.nQ++; } g.rbf += c.rbf;
    });
    const rows = [...groups.values()].map(g => {
      g.avgActual = g.sumA / g.jobs.length; g.avgQuoted = g.nQ ? g.sumQ / g.nQ : null;
      const cnt = Math.max(1, g.people.length);
      g.shares = (g.people.length ? g.people : ['(no estimator)']).map(p => { const r = rate(plan, p, g.type, g.avgActual); return { person: p, rate: r, amount: g.rbf * r / 100 / cnt }; });
      g.rate = g.shares[0].rate; g.commission = g.shares.reduce((a, s) => a + s.amount, 0);
      g.shares.forEach(s => { if (!g.people.length) return; const p = payouts[s.person] = payouts[s.person] || { total: 0, rbf: 0, jobs: 0, lines: [] }; p.total += s.amount; p.rbf += g.rbf / cnt; p.jobs += g.jobs.length; p.lines.push({ g, s }); });
      return g;
    }).sort((a, b) => groupName(a.people).localeCompare(groupName(b.people)) || a.type.localeCompare(b.type));
    // one line per person: everything owed for the month
    const people = {};
    const put = (obj, k) => Object.entries(obj).forEach(([who, v]) => { const p = people[who] = people[who] || { commission: 0, materialSale: 0, crewLead: 0, crewBonus: 0, total: 0 }; p[k] += v.total; p.total += v.total; });
    put(payouts, 'commission'); put(sales, 'materialSale'); put(leads, 'crewLead'); put(crew, 'crewBonus');
    return { plan, rows, payouts, leads, sales, crew, people, warn };
  }
  G.KoalaCommMath = { DEFAULT_PLAN, TYPES, MATERIAL_SALE, fullPlan, planFor, jobCalc, rate, report, groupName, splitNames };
})(typeof window !== 'undefined' ? window : globalThis);
