/* ── Number origins (Developer level only) ──────────────────────────────────────────────────────
   Rest the cursor on any number and a card floats beside it: the workbook cells it starts from, the sum with its real
   values, and threads back to the number. Click to keep it open. On a phone, tap a number. It only reads: it changes no
   number, no setting and no rule.

   Numeric explanations use the Python records embedded in this release. */
const NUMTRACE = (() => {
  const DATA = JSON.parse(document.getElementById('number-origins').textContent);
  const WB = DATA.workbook;
  const MONTH_ROWS = WB.months ?? [];
  const SCOPE = '#page, #prov';
  const SKIP = '.nt-panel, .step-jump, .step-pill, .dstack-count, .dstack-bar, .dcard-head, .src-link, .prov-line, .tags, .topbar, .foot, .home, .guide-knob, .light > span, .hb > span, .art, [data-art], .stage-head, .cyc > b';
  const STATIONS = [['xl', 'Master workbook', '--nt-xl'], ['py', 'Python model', '--nt-py'], ['snap', 'Saved snapshot', '--nt-snap'], ['ui', 'Screen', '--nt-ui']];
  const RM_ = () => MOTION.reduce;

  /* ── Finding a number in text ── */
  const NUM = String.raw`(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?`;
  const AFTER = String.raw`(?![\p{L}])`;
  const TOKEN = new RegExp(String.raw`(?<![\p{L}\p{N}.,_/])(?<!\d[-−])(?<!\p{L}[-−])(?:[−+-]\s?)?(?:(?:RM|USD)\s?[−-]?${NUM}(?:\s?(?:mn|bn|billion)${AFTER})?(?:\s?\/\s?(?:t|bbl|tonne)${AFTER})?|${NUM}(?:-(?:month|year)${AFTER}|\s?%|×|\s?mn t${AFTER}|\s?bn L${AFTER}|\s?mn${AFTER}|\s?(?:months?|mo|years?)${AFTER})?)(?![\p{L}\p{N}])`, 'gu');
  // "Objective 2", "Step 3", "Lag 1" are names, not numbers.
  const NAMED = /(?:Objectives?|OBJ|Steps?|steps?|Cards?|Checks?|check|Lags?|Rank|Case)\s$/;
  const isDate = t => /^(19|20)\d\d$/.test(t) || /^(19|20)\d\d-\d\d$/.test(t);
  const canon = t => String(t).replace(/[\s   ]/g, '').replace(/−/g, '-').toLowerCase();
  function tokensIn(text) {
    const out = [];
    for (const m of String(text).matchAll(TOKEN)) { const t = m[0].trim(); if (isDate(t) || (/^\d+$/.test(t) && NAMED.test(String(text).slice(Math.max(0, m.index - 12), m.index)))) continue; out.push({ text: t, start: m.index, end: m.index + m[0].length }); }
    return out;
  }
  function parseToken(t) {
    const s = canon(t);
    const m = s.match(/^([+-]?)(?:rm|usd)?([+-]?)(\d[\d,]*)(\.\d+)?(.*)$/);
    if (!m) return null;
    const sign = m[1] === '-' || m[2] === '-' ? -1 : 1;
    const d = m[4] ? m[4].length - 1 : 0;
    return { v: sign * Number(m[3].replace(/,/g, '') + (m[4] ?? '')), abs: Number(m[3].replace(/,/g, '') + (m[4] ?? '')), d, unit: m[5], pct: m[5].startsWith('%'), money: /^[+-]?(rm|usd)/.test(s), isUsd: /^[+-]?usd/.test(s), signed: /^[+-]/.test(s) };
  }

  /* ── Small builders, same card shapes as the audio guide ── */
  const e = s => String(s ?? '').replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  const raw = v => v == null || v === '' ? '' : typeof v === 'number' ? v.toLocaleString('en-MY', { maximumFractionDigits: 12 }) : String(v);
  const term = (l, v, s = '', a = null, t = '') => ({ l, v, s, a, t });
  const calc = (title, terms, ops, res, work = '') => ({ type: 'calc', title, terms, ops, res, work });
  const note = (head, body, tone = 'info') => ({ type: 'note', head, body, tone });
  const table = (title, head, rows, hl = null, foot = '') => ({ type: 'table', title, head, rows, hl, foot });
  const wbRow = n => MONTH_ROWS.find(m => m.row === n);
  const lastRow = () => MONTH_ROWS.at(-1);
  // A window of MONTHLY DATA, shown like the sheet itself.
  function sheet(cols, rows, hl = [], { title = '', total = null, rg = [] } = {}) {
    const found = rows.map(wbRow).filter(Boolean);
    if (!found.length) return null;
    return { type: 'cells', sheet: 'MONTHLY DATA', title: title || WB.file, cols: ['A', ...cols], names: ['Month', ...cols.map(c => WB.headers[c] ?? c)],
      rows: found.map(m => ({ r: m.row, v: [m.p, ...cols.map(c => raw(m.v[c]))] })), hl, rg, total };
  }
  const rowsN = n => MONTH_ROWS.slice(-n).map(m => m.row);
  const ROW_COL = { mopsRmT: 'H', pmeRmT: 'I', cpoRmT: 'D', viabilityGapRmT: 'J' };
  function context(el, text) {
    const q = sel => el.closest?.(sel);
    const txt = (root, sel) => root?.querySelector?.(sel)?.textContent?.trim() ?? '';
    const x = { el, text, near: '', label: '', queries: [], rowIdx: null, rowCount: null, step: S.step[S.tab], out: q('[data-out]')?.dataset?.out };
    if (!parseToken(text) && q('[data-chip]')) x.out = '__chip';
    const card = q('.dcard'); const td = q('td');
    const chip = q('[data-chip]'); if (chip) x.step = Number(chip.dataset.chip);
    if (td) {
      const table = td.closest('table'); const tr = td.closest('tr');
      const th = table.tHead?.rows?.[0]?.cells?.[td.cellIndex]?.textContent?.trim() ?? td.dataset.label ?? '';
      const first = (tr.cells[0]?.querySelector('b')?.textContent ?? tr.cells[0]?.textContent ?? '').trim().split('\n')[0];
      x.label = [first, th].filter(Boolean).join(' · ');
      x.header = (th.split('\n')[0] || '').replace(/\s+[A-Z_]+$/, '').trim() || th; x.cellText = td.textContent.trim();
      if (td.dataset.label) x.header = td.dataset.label;
      const body = table.tBodies[0]; if (body) { x.rowIdx = [...body.rows].indexOf(tr); x.rowCount = body.rows.length; }
    } else if (q('.compare th[scope="row"]')) {
      x.label = txt(q('th'), 'b');
    } else if (q('dd')) x.label = q('dd').parentElement.querySelector('dt')?.textContent?.trim() ?? '';
    else if (q('dt')) x.label = q('dt').textContent.trim();
    else if (q('.kcard')) x.label = txt(q('.kcard'), 'span');
    else if (q('.out')) x.label = txt(q('.out'), '.out-label');
    else if (q('.eq-term')) x.label = txt(q('.eq-term'), 'span');
    else if (q('.gauge')) x.label = q('.gauge-top')?.querySelector('span')?.textContent?.trim() ?? txt(q('.gauge'), '.gauge-top span');
    else if (q('.light')) x.label = txt(q('.light'), 'span');
    else if (q('.build > div')) x.label = txt(q('.build > div'), 'span');
    else if (q('.control')) x.label = txt(q('.control'), 'label');
    else if (q('.vbar')) x.label = txt(q('.vbar'), 'span');
    else if (q('.hb')) x.label = txt(q('.hb'), 'span');
    else if (q('.mini-case')) x.label = txt(q('.mini-case'), 'span');
    else if (q('.sum')) x.label = `${txt(q('.sum'), 'span')} · ${txt(q('.sum'), 'small')}`;
    else if (q('.bc')) { x.label = 'Saved levy grid'; const m = q('.bc').dataset.hl?.match(/_(\d+)$/); const row = m && Q.rq3_bsl.rows[Number(m[1])]; if (row) x.row = { id: 'rq3_bsl', row }; }
    else if (q('.moneyin-row')) x.label = txt(q('.moneyin-row'), 'b');
    else if (q('.cyc')) x.label = txt(q('.cyc'), 'strong');
    else if (q('[data-chip]')) x.label = tabById(S.tab).steps[x.step]?.short ?? '';
    else if (q('.choice')) x.label = q('.choice').querySelector('strong')?.textContent?.trim() ?? '';
    if (!x.label) x.label = card ? txt(card, '.dcard-t b') : tabById(S.tab).steps[S.step[S.tab]]?.short ?? '';
    const fin = q('.compare tbody tr');
    if (fin) { const name = txt(fin, 'th b'); const row = Q.rq3_financing.rows.find(r => String(r.Instrument).startsWith(name)); if (row) x.row = { id: 'rq3_financing', row }; if (!x.queries.length) x.queries.push('rq3_financing'); }
    const para = q('p, li, small, .out-sub, .note, .code, .alert, th, td, dd, dt, em, b, span') ?? el;
    x.near = (para.closest?.('p, li, .out, .kcard, .alert, .hbars, .code, tr, dl > div') ?? para).textContent ?? '';
    if (card) {
      const srcText = txt(card, '.dcard-t code');
      x.queries = String(srcText).split(/\s*·\s*|\s+/).filter(id => Q[id]);
      if (/rq2_scenarios/.test(srcText)) x.queries.push(`rq2_scenarios_${S.horizon}m`, 'rq2_scenarios_9m', 'rq2_scenarios_60m');
      if (/^model_assumptions/.test(srcText) && !x.queries.length) x.queries.push('model_assumptions');
      if (srcText === 'Saved results') x.queries.push(...({ obj1: ['rq1_monthly'], obj2: ['rq3_financing', 'rq3_competitiveness', 'rq3_bsl'], obj3: ['rq2_scenarios_9m', 'rq2_scenarios_60m', 'rq2_seed'], obj4: ['rq4_summary'] }[S.tab] ?? []));
    }
    if (q('#prov')) { const id = $('#prov-body [data-prov-active]')?.dataset.provActive ?? provOpen(); if (id && Q[id]) x.queries.push(id); }
    return x;
  }
  const provOpen = () => { const m = ($('#prov-title')?.textContent ?? '').match(/^\s*(\w+)/); return m && Q[m[1]] ? m[1] : Object.keys(Q).find(id => ($('#prov-body')?.textContent ?? '').includes(id)); };

  const DEV_ONLY = { obj3: [5], obj4: [4] };
  function whereShown(el) {
    if (el.closest?.('#prov')) return 'Sources and provenance';
    const card = el.closest?.('.dcard');
    if (card) {
      // The User level shows these two on the step itself; here they sit in a Detail card.
      const title = card.querySelector('.dcard-t b')?.textContent?.trim() ?? '';
      const onUser = { 'obj4:3': 'Price map', 'decision:1': 'Money coming in' }[`${S.tab}:${S.step[S.tab]}`] === title;
      if (!onUser) return 'Developer level only · Detail card';
    }
    if (el.closest?.('.dstack') && !card) return 'Developer level only · Detail card';
    const chip = el.closest?.('[data-chip]');
    const step = chip ? Number(chip.dataset.chip) : S.step[S.tab];
    const skipped = DEV_ONLY[S.tab] ?? [];
    if (skipped.includes(step)) return 'Developer level only';
    return `Also on the User level · ${tabById(S.tab).label} step ${step + 1 - skipped.filter(k => k < step).length}`;
  }
  // Only records published by Python may supply results to the walkthrough.
  const evidence = SNAP.evidence;
  const source = key => evidence?.sources[key];
  const proposal = key => {
    const ref = evidence?.proposal[key];
    const page = {cost:10,gap:10,trace:10,fund:10,survival:11,levy:11,rule:12,volatility:12}[key];
    const image = DATA.proposalImages?.[key];
    const picture = image ? `<p>Proposal excerpt · page ${page} of 20</p><a href="${image}" download="proposal-page-${page}.png" aria-label="Download proposal page ${page} excerpt"><img class="nt-proposal-image" src="${image}" alt="Proposal excerpt, page ${page}"></a><p class="small">Select the image to download it. Source: Borang Permohonan Geran MPOB-UKM__REVISED.docx.</p>` : '';
    return ref && note('Proposal \u00b7 Methodology', '<p>' + e(ref[0]) + '</p><p><b>' + e(ref[1]) + '</b></p><p>' + e(ref[2]) + '</p>' + picture);
  };
  const regressionTable = () => table('OLS-HAC regression · saved coefficients', ['Variable','Coefficient','p-value','5%'],
    Q.rq1_coefficients.rows.map(r => [e(({const:'Constant',cpo_lag1:'CPO (t−1)',meoh_rm:'Methanol',gly_rm:'Glycerol'})[r.Variable] ?? r.Variable),
      fx(r.Coefficient,4), r['p-value'] == null ? 'Not available' : Number(r['p-value']) === 0 ? '&lt;0.0001' : fx(r['p-value'],4), String(r.Sig ?? '').includes('**') ? 'Significant' : 'Not significant']),
    null, 'HAC standard errors; saved p-values are rounded. Simulated PME costs; significance does not independently validate the model.');
  const calibrationCards = key => {
    const c = evidence?.calibration;
    if (!c) return [];
    const rows = [['MOPS/USD intercept',fx(c.mops_intercept_usd,4)],['MOPS/USD slope on Brent',fx(c.mops_slope_usd,4)]];
    if (key === 'prices') rows.push(['Simulated PME intercept',fx(c.pme_intercept,4)],['Simulated PME slope on CPO',fx(c.pme_slope_cpo,4)],['CPO annual volatility',fx(c.cpo_sigma,4)],['Brent annual volatility',fx(c.brent_sigma,4)]);
    return [table('Calibrated price relationships', ['Parameter','Python value'], rows),
      note('How Python estimates these values', '<p>MOPS/USD = intercept + slope × Brent. Python fits this straight line to the master history. The fund simulation separately fits PME = intercept + slope × CPO; it is a reduced-form simulation relationship, distinct from the three-input cost regression.</p><p class="small">Source: codex_pipeline/rq2_bsf_resilience.py, calibrate(); break-even uses the corresponding fit in rq1_apm_bio.py. The master PME and MOPS inputs are simulated.</p>')];
  };
  const showSource = (id, key, what, cards = [], reference = key, links = [], referenceFirst = false) => {
    const code = source(key);
    const ref = proposal(reference);
    const includesSheet = cards.some(c => c?.type === 'cells');
    const rail = [...(includesSheet ? ['xl'] : []), 'py', 'snap', 'ui'];
    const lines = [{ say: what, card: -1, rail }];
    const body = cards.filter(Boolean);
    if (body.some(c => c.type === 'calc')) body.push(note('Display precision', '<p>The screen and this walkthrough may show different numbers of decimal places. Python uses the stored input precision, including any coefficients already rounded in the snapshot; displayed intermediate values may be rounded.</p>'));
    if (key === 'prices' || key === 'breakEven') body.push(...calibrationCards(key));
    const method = {cost:`Python uses ${META.sampleSize} observations and fits PME on lagged CPO, methanol and glycerol by ordinary least squares. HAC standard errors use up to 12 lags.`,
      gap:'The proposal calls the prices P diesel and P bio. The dashboard represents diesel with MOPS and biodiesel with PME. The gap is MOPS minus PME.',
      levy:'Python multiplies the latest 12-month CPO production by the selected levy rate. The rate is a scenario assumption.',
      fund:'Python adds savings and assumed revenue to the prior balance, subtracts support and floors the balance at zero.',
      survival:'Python counts the proportion of simulated paths whose fund remains positive throughout the chosen period.',
      rule:'The model checks the viability gap, fund threshold and B30 approval. B15 is a proposed safeguard.',
      volatility:'The dashboard compares monthly backtest costs with scaled fixed-blend costs; this differs from the annual volatility stated in the proposal.',
      trace:'Python computes a Johansen diagnostic; it does not determine the mandate decision.',
      breakEven:'Python fits a diesel benchmark relationship to Brent and exchange rate, then solves the fitted PME equation for the break-even CPO price.',
      prices:'Python calibrates price changes and reduced-form price relationships from the master history; it then simulates the scenario paths.'}[key];
    if (method) lines.push({say:method,card:-1,rail:['py']});
    if (ref) { if (referenceFirst) body.unshift(ref); else body.push(ref); lines.push({say:'Proposal context and dashboard changes: ' + evidence.proposal[reference][2],card:referenceFirst ? 0 : body.length-1,rail:['snap']}); }
    if (code) {
      lines.push({ say: 'The Python source is ' + code.file.split('/').at(-1) + '.', card: body.length, rail: ['py'] });
      body.push(code);
    }
    return { kind: 'saved', what, src: id ? [id] : [], cards: body, rail, lines, links };
  };
  const unavailable = what => ({ kind: 'unknown', what, cards: [], rail: ['ui'], links: [], src: [] });
  const rowNow = () => lastRow()?.row;
  const workbookCell = (col, row) => sheet([col], [row], [col + row]);
  const priceCells = () => sheet(['H','I'], [rowNow()], ['H' + rowNow(), 'I' + rowNow()]);
  const costCells = () => sheet(['D','E','F','I'], [rowNow()-1, rowNow()], ['D' + (rowNow()-1), 'E' + rowNow(), 'F' + rowNow(), 'I' + rowNow()]);
  const cases = { rq1_monthly: 'gap', rq1_coefficients: 'cost', rq1_apmbio_diagnostic: 'cost',
    rq1_breakeven: 'breakEven', rq1_proposal_tests: 'cost', rq2_scenarios_9m: 'survival',
    rq2_scenarios_60m: 'survival', rq2_capture: 'survival', rq2_seed: 'seed', rq2_fund_grid: 'grid',
    rq3_bsl: 'levy', rq3_financing: 'levy', rq3_competitiveness: 'incidence', rq3_wpl: 'wpl',
    rq4_summary: 'volatility', rq4_matrix: 'matrix', rq4_map: 'map', b30_impact: 'impact',
    model_assumptions: 'limit', decision_snapshot: 'rule' };
  const savedRow = (id, row, field) => {
    if (!row) return unavailable('No matching Python record for this setting.');
    const entries = Object.entries(row).filter(([, v]) => v != null && typeof v !== 'object');
    const card = table(Q[id].source.label, ['Field', 'Python value'],
      entries.map(([k,v]) => [e(k), id === 'rq1_coefficients' && k === 'p-value' && Number(v) === 0 ? '&lt;0.0001' : e(raw(v))]), entries.findIndex(([k]) => k === field));
    const key = id === 'rq3_financing' && /Savings/i.test(row.Instrument) ? 'savings' : cases[id];
    let explanation = Q[id].source.label + '.';
    if (id === 'rq2_scenarios_9m' || id === 'rq2_scenarios_60m' || id === 'rq2_fund_grid' || id === 'rq2_capture') {
      const counts = evidence.runs[id][Q[id].rows.indexOf(row)];
      const six = /6m|6 months|p6_months/i.test(field ?? '');
      const n = six ? counts.six : counts.whole;
      explanation = (six ? 'First six months. ' : 'Whole test period. ') + n.toLocaleString('en-MY') + ' of ' +
        A.mcPaths.toLocaleString('en-MY') + ' paths kept a positive balance throughout.';
      if (/var95|median|mean_min/.test(field ?? '')) explanation = 'The Python simulation reports this statistic for the selected paths.';
    }
    const examples = [card];
    if ((id === 'rq2_scenarios_9m' || id === 'rq2_scenarios_60m' || id === 'rq2_fund_grid' || id === 'rq2_capture') && !/var95|cvar|median|mean_min/i.test(field ?? '')) {
      const counts = evidence.runs[id]?.[Q[id].rows.indexOf(row)];
      if (counts) {
        const six = /6m|6 months|p6_months/i.test(field ?? '');
        const n = six ? counts.six : counts.whole;
        examples.push(calc('Survival probability', [term('Paths with positive balance', raw(n)), term('Simulated paths', raw(A.mcPaths))], ['÷'], term('Survival', fx(100*n/A.mcPaths, 2)+'%')));
      }
    }
    const distribution = evidence.distributions?.[id === 'rq2_scenarios_9m' ? 'short' : id === 'rq2_scenarios_60m' ? 'long' : 'none']?.[row.Scenario];
    if (distribution && field === 'var95_rm_m') examples.push(note('95th percentile · actual simulated drawdowns',
      `<p>${fx(distribution.lower,8)} + ${fx(distribution.weight,8)} × (${fx(distribution.upper,8)} − ${fx(distribution.lower,8)}) = <b>${fx(row.var95_rm_m,4)} RM million</b></p><p class="small">Python interpolates between the two adjacent ordered path totals; displayed operands are rounded.</p>`));
    if (distribution && field === 'cvar95_rm_m') examples.push(calc('Average of paths at or above VaR',
      [term('Sum of tail drawdowns',rmMn(distribution.tail_sum,6)),term('Tail paths',raw(distribution.tail_count))], ['÷'],term('CVaR',rmMn(row.cvar95_rm_m,4))));
    if (distribution && field === 'median_end') examples.push(note('Median final fund · actual simulated paths',
      `<p>(${fx(distribution.median_low,8)} + ${fx(distribution.median_high,8)}) ÷ 2 = <b>${fx(row.median_end,4)} RM million</b></p><p class="small">These are the middle ordered final balances; operands are rounded for display.</p>`));
    if (distribution && field === 'mean_min_fund') examples.push(calc('Mean of path minimum balances',
      [term('Sum of path minima',rmMn(distribution.minimum_sum,6)),term('Paths',raw(distribution.paths))], ['÷'],term('Mean minimum',rmMn(row.mean_min_fund,4))));
    const mx = id === 'rq4_matrix' && evidence.matrixEvidence?.find(v => v.energy === row.Energy && v.geopolitics === row.Geopolitics && v.ceiling === row.Ceiling);
    if (mx) {
      examples.push(calc('Mean five-year cost', [term('Sum of simulated costs',rmMn(mx.cost_sum,6)),term('Paths',raw(mx.paths))], ['÷'],term('Mean',rmMn(row['Net fiscal cost 5y (RM mn, mean)'],1))),
        note('95th percentile · actual simulated costs', `<p>${fx(mx.p95_low,8)} + ${fx(mx.p95_weight,8)} × (${fx(mx.p95_high,8)} − ${fx(mx.p95_low,8)}) = <b>${fx(row['Net fiscal cost 5y (RM mn, p95)'],1)} RM million</b></p><p class="small">Interpolation of adjacent ordered paths; displayed operands are rounded.</p>`),
        note('Cost standard deviation', `<p>√(${fx(mx.squared_deviation_sum,6)} ÷ ${raw(mx.paths)}) = <b>${fx(row['Fiscal cost sigma (RM mn)'],1)} RM million</b></p><p class="small">The numerator is the sum of squared differences from the mean, across all simulated paths.</p>`),
        calc('Average biodiesel blended over five years', [term('Sum across paths',fx(mx.absorbed_sum,6)+' mn t'),term('Paths',raw(mx.paths))], ['÷'],term('Mean',fx(row['CPO absorbed (mn t/5y)'],3)+' mn t')),
        note('Switches per year', `<p>${fx(mx.switches_sum,4)} switches ÷ ${raw(mx.paths)} paths ÷ ${raw(mx.years)} years = <b>${fx(row['Switches per year'],2)}</b></p>`),
        note('Median final fund', `<p>(${fx(mx.end_low,8)} + ${fx(mx.end_high,8)}) ÷ 2 = <b>${fx(row['End fund median (RM mn)'],1)} RM million</b></p>`),
        calc('Mean simulated Brent price', [term('Sum of monthly path prices','USD '+fx(mx.brent_sum,4)),term('Monthly path observations',raw(mx.brent_count))], ['÷'],term('Mean','USD '+fx(row['Brent mean (USD/bbl)'],0)+'/bbl')));
    }
    const info = showSource(id, key, explanation, examples, key === 'grid' ? 'survival' : key);
    if (mx) info.lines.splice(1,0,{say:`For this scenario, ${raw(mx.paths)} simulated paths have a total cost of ${fx(mx.cost_sum,4)} million ringgit. Dividing by the number of paths gives a mean of ${fx(row['Net fiscal cost 5y (RM mn, mean)'],1)} million ringgit. The following cards show the percentile, variation, switches and final fund.`,card:1,rail:['py']});
    if (distribution && field === 'var95_rm_m') info.lines.splice(1,0,{say:`The 95th percentile interpolates between ${fx(distribution.lower,4)} and ${fx(distribution.upper,4)}, with a weight of ${fx(distribution.weight,4)}, giving ${fx(row.var95_rm_m,4)} million ringgit.`,card:1,rail:['py']});
    if (distribution && field === 'cvar95_rm_m') info.lines.splice(1,0,{say:`The tail drawdowns sum to ${fx(distribution.tail_sum,4)} million ringgit across ${distribution.tail_count} paths. Dividing gives ${fx(row.cvar95_rm_m,4)} million ringgit.`,card:1,rail:['py']});
    if (distribution && field === 'median_end') info.lines.splice(1,0,{say:`The middle final balances are ${fx(distribution.median_low,4)} and ${fx(distribution.median_high,4)} million ringgit. Their average is ${fx(row.median_end,4)} million ringgit.`,card:1,rail:['py']});
    if (id === 'rq2_scenarios_9m' || id === 'rq2_scenarios_60m' || id === 'rq2_fund_grid') {
      info.cards.push(source('fund'),source('prices'));
    }
    if (id === 'rq4_matrix') info.cards.push(source('prices'),source('rule'));
    if (id === 'rq3_financing') {
      info.cards.push(note('Worked example: cost to growers', '<p>In the saved RM 25/t comparison, the assumed grower share is | -0.10 | / (0.25 + | -0.10 |) = 0.285714... or 28.57%, using demand and supply elasticities.</p><p>BSL: RM 25 x 0.285714... = RM 7.14/t. Export levy: RM 25 x 0.285714... x (1 - 0.50) = RM 3.57/t, assuming 50% buyer pass-through. Production tax: RM 25 x 100% = RM 25.00/t, assuming full grower burden. Subsidy savings: RM 0.00/t direct charge. WPL is not estimated.</p><p>These are illustrative assumptions, not measured grower payments; unrounded values are used. The saved comparison does not change with the Step 1 BSL slider.</p>'),source('cv'),source('incidence'));
    }
    if (id === 'rq4_map') info.cards.push(source('rule'));
    if (id === 'rq3_financing' && /Savings/i.test(row.Instrument)) {
      info.cards.push(table('Annual savings \u00b7 RM million', ['Year', 'Savings'],
        Object.entries(evidence.annualSavings).map(([year, amount]) => [year, fx(amount, 2)])));
    }
    return info;
  };
  function johansen(id, x) {
    const record = id === 'rq1_johansen' ? Q[id].rows[x.rowIdx ?? 0] : Q[id].rows[0];
    const test = id === 'rq1_johansen' ? evidence.export.tests.find(t => t.lagDifferences === record?.kArDiff) : record;
    if (!test) return unavailable('Select a saved diagnostic row.');
    const row = id === 'rq1_johansen' ? record : test.rows[x.rowIdx ?? 0];
    const inputs = id === 'rq1_johansen' ? 'G, D and B \u00d7 C in natural logs' :
      id === 'rq1_h1_johansen' ? 'I, H and B in levels' : 'I, previous D, E and F in levels';
    const cards = [note('Monthly data', '<p>' + e(inputs) + ' \u00b7 ' + e(test.sampleStart) + ' to ' + e(test.sampleEnd) + '</p>')];
    if (row) {
      cards.push(table('Trace comparison', ['Null', 'Trace', '5% critical'], [[e(row.nullRank), fx(row.statistic, 4), fx(row.critical5Pct, 4)]]));
      cards.push(note('Inputs to the trace statistic', '<p>T = ' + test.effectiveN + ' \u00b7 \u03bb = ' + test.eigenvalues.map(v => v.toPrecision(15)).join(', ') + '</p>'));
    }
    return showSource(id, 'trace', test.variables + '. ' + test.status + '. ' + test.reason, cards);
  }

  const requestInputs = () => Object.fromEntries(Object.keys(evidence.base.defaults).map(key => [key, S[key]]));
  let recent = null;
  const scenarioKey = () => JSON.stringify({ inputs: requestInputs(), overrides: S.dec, fingerprint: SNAP.releaseFingerprint });
  function scenarioRecord() {
    if (!sharedEdits().length && !decEdits().length) return evidence.saved;
    return recent?.key === scenarioKey() ? recent.record : null;
  }
  const fitOutputs = ['fitConst', 'fitCpo', 'fitMeoh', 'fitGly', 'fitTotal', 'fitResid', 'fitAdjustment'];
  const moneyOutputs = ['legSeedShort','stackSeedT','legSeed','stackExpT','legExp','combinedSub','dProd','dSeed','production','eqProd','prodYearT','stackProdT','legProd','bslRevenue','legBsl','stackBslT',
    'paidSavings','stackSavT','legSav','moneyYearT','moneyYear','combined','fundingEstimate','dFunding','dBsl','dSav','bslSub','savingsSub'];
  const policyOutputs = ['gap','gapWord','gapSentence','gapShort','dGap','dGapShort','priceWord','dPriceWord',
    'fundWord','dFundWord','mandate','dMandate','mandateTag','dMandateTag','reason','dReason','dChecks','dReport'];
  function fitted(record) {
    const [k,a,b,g] = evidence.base.coefficients;
    const v = record.objective.values;
    const initial = ['cpoLag','methanol','glycerol'].every(key => same(v[key],evidence.base.defaults[key]));
    const cards = [regressionTable(), initial ? costCells() : null, calc('Estimated PME \u00b7 RM per tonne', [
      term('Constant', fx(k,4)), term('Lagged CPO', fx(a,4) + ' \u00d7 ' + raw(v.cpoLag), 'D', 'cpo'),
      term('Methanol', fx(b,4) + ' \u00d7 ' + raw(v.methanol), 'E', 'me'), term('Glycerol', fx(g,4) + ' \u00d7 ' + raw(v.glycerol), 'F', 'gl')
    ], ['+','+','+'], term('Fitted PME', rmT(record.fitted,2), 'Python', 'res')),
    table('Contribution \u00b7 RM per tonne', ['Term','Value'], [['Constant',fx(record.terms[0],2)],['CPO',fx(record.terms[1],2)],
      ['Methanol',fx(record.terms[2],2)],['Glycerol',fx(record.terms[3],2)],['Master minus fitted',fx(record.residual,2)]]),
    calc('Reconciliation to displayed cost', [term('Fitted PME',rmT(record.fitted,2)),term('Reconciliation difference',signedRmT(record.objective.reconciliation))], ['+'], term('Displayed cost',rmT(record.objective.values.pme,2))),
    note('Meaning of the adjustment','<p>At unchanged snapshot settings this is the workbook value minus fitted PME. With edited settings it is a reconciliation difference, not an estimated residual. In ingredient mode it is zero.</p>'), source('reconcile'), source('cost')];
    const links = [['cell:D'+(rowNow()-1),'t:cpo'],['cell:E'+rowNow(),'t:me'],['cell:F'+rowNow(),'t:gl']];
    const info = showSource('rq1_coefficients','scenario','The fitted cost is ' + rmT(record.fitted,2) +
      '. Python uses the displayed coefficients and the three ingredient prices. The master cost is a separate input.',
      cards,'cost', initial ? links : []);
    info.lines.splice(1,0,{say:'The fitted estimate plus the reconciliation difference of ' + signedRmT(record.objective.reconciliation) + ' equals the displayed biodiesel cost of ' + rmT(record.objective.values.pme,2) + '. The difference is not a new regression coefficient.',card:-1,rail:['py']});
    return info;
  }
  function fundingRecord(record, output) {
    const m = record.money, v = record.values;
    const cards = [sheet(['K','L'],rowsN(12)),
      calc('Annual CPO production', [term('Base production', fx(evidence.base.production,6)+' mn t'), term('Production setting', fx(v.productionPct/100,4))], ['×'], term('Production', fx(m.production,6)+' mn t')),
      calc('Production tax', [term('Base production tax', rmMn(evidence.base.tax,2)), term('Production setting', fx(v.productionPct/100,4))], ['×'], term('Tax', rmMn(m.tax,2))),
      calc('BSL receipts',[term('CPO production',fx(m.production,6)+' mn t'),term('Rate',rmT(v.bslRate))],['×'],term('BSL',rmMn(m.levy,2))),
      calc('Captured savings',[term('Base savings',rmMn(evidence.base.savings,2)),term('Capture share',fx(v.capture,4))],['×'],term('Savings',rmMn(m.savings,2))),
      calc('BSL and savings subtotal',[term('BSL',rmMn(m.levy,4)),term('Captured savings',rmMn(m.savings,4))],['+'],term('Subtotal',rmMn(m.subtotal,2))),
      calc('Annual receipts',[term('Export levy',rmMn(evidence.base.exports,2)),term('Production tax',rmMn(m.tax,4)),term('BSL',rmMn(m.levy,4)),term('Savings',rmMn(m.savings,4))],['+','+','+'],term('Annual total',rmMn(m.annual,2))),
      calc('Annual receipts and one-off starting money',[term('Annual receipts',rmMn(m.annual,4)),term('One-off starting money',rmMn(v.governmentSeed,2))],['+'],term('Combined',rmMn(m.combined,2))),
      table('Funding \u00b7 RM million per year',['Source','Amount'],[
      ['Export levy',fx(evidence.base.exports,2)],['Production tax',fx(m.tax,2)],['BSL',fx(m.levy,2)],
      ['Savings',fx(m.savings,2)],['Annual total',fx(m.annual,2)],['Starting money once',fx(v.governmentSeed,2)],
      ['Annual total plus starting money',fx(m.combined,2)]]),
      note('How the base savings are estimated','<p>For each month, the viability gap is MOPS Diesel minus PME cost. Negative gaps are set to zero. The model multiplies the positive gap by an estimated monthly B20 volume. It estimates annual B20 volume in million tonnes as the last 12 months average monthly diesel use multiplied by 12, 20% and 0.88, then divided by 1,000. Dividing by 12 gives monthly volume. Monthly savings are summed by calendar year and all calendar-year totals are averaged, including zero-savings and partial years.</p>'),
      table('Calendar-year savings in RM million', ['Year','Savings'], Object.entries(evidence.annualSavings).map(([year, amount]) => [year, fx(amount, 2)])),
      calc('Average yearly savings', [term('Sum of yearly savings',rmMn(Object.values(evidence.annualSavings).reduce((sum, amount) => sum + Number(amount), 0), 4)),term('Calendar years',raw(Object.keys(evidence.annualSavings).length))], ['\u00f7'], term('Average',rmMn(evidence.base.savings,2))),
      source('levy'),source('savings')];
    const details = {
      production:'Annual CPO production is '+fx(m.production,6)+' million tonnes.', eqProd:'Annual CPO production is '+fx(m.production,6)+' million tonnes.', dProd:'Production is set to '+raw(v.productionPct)+'% of the base, giving '+fx(m.production,6)+' million tonnes.',
      fundingEstimate:'BSL and captured savings total '+rmMn(m.subtotal,2)+' per year.',
      bslRevenue:'BSL receipts are '+rmMn(m.levy,2)+' per year.', dBsl:'BSL receipts are '+rmMn(m.levy,2)+' per year.', bslSub:'BSL receipts are '+rmMn(m.levy,2)+' per year.',
      paidSavings:'Captured savings are '+rmMn(m.savings,2)+' per year.', dSav:'Captured savings are '+rmMn(m.savings,2)+' per year.', savingsSub:'Captured savings are '+rmMn(m.savings,2)+' per year.',
      combined:'Annual receipts plus one-off starting money total '+rmMn(m.combined,2)+'.', combinedSub:'Starting money is '+rmMn(v.governmentSeed,2)+' paid once.',
      dSeed:'Starting money is '+rmMn(v.governmentSeed,2)+' paid once.', legSeedShort:'Starting money is '+rmMn(v.governmentSeed,2)+' paid once.', legSeed:'Starting money is '+rmMn(v.governmentSeed,2)+' paid once.', stackSeedT:'Starting money is '+rmMn(v.governmentSeed,2)+' paid once.',
      stackExpT:'Export-point levy receipts are '+rmMn(evidence.base.exports,2)+' per year.', legExp:'Export-point levy receipts are '+rmMn(evidence.base.exports,2)+' per year.',
      prodYearT:'Production tax receipts are '+rmMn(m.tax,2)+' per year.', stackProdT:'Production tax receipts are '+rmMn(m.tax,2)+' per year.', legProd:'Production tax receipts are '+rmMn(m.tax,2)+' per year.',
      stackBslT:'BSL receipts are '+rmMn(m.levy,2)+' per year.', legBsl:'BSL receipts are '+rmMn(m.levy,2)+' per year.',
      stackSavT:'Captured savings are '+rmMn(m.savings,2)+' per year.', legSav:'Captured savings are '+rmMn(m.savings,2)+' per year.'
    };
    const info = showSource('rq3_financing','money',details[output] ?? ('Annual receipts are ' + rmMn(m.annual,2) + '. The starting amount is a separate one-off payment.'),cards,'levy');
    info.lines.splice(1, 0,
      {say:'Production of ' + fx(m.production,6) + ' million tonnes multiplied by the levy of ' + rmT(v.bslRate) + ' gives ' + rmMn(m.levy,2) + ' in BSL receipts.', card:3, rail:['xl','py']},
      {say:'Base savings of ' + rmMn(evidence.base.savings,2) + ' multiplied by a capture share of ' + fx(v.capture,4) + ' gives ' + rmMn(m.savings,2) + '.',card:4,rail:['py']},
      {say:'Adding the export levy, production tax, BSL and captured savings gives ' + rmMn(m.annual,2) + ' per year. Adding the one-off starting money gives ' + rmMn(m.combined,2) + '.',card:6,rail:['py']});
    return info;
  }
  function limitCards() {
    const historySum = evidence.history.reduce((sum, r) => sum + Number(r.fiscal_cost), 0);
    return [table('Drawdowns in the backtest',['Month','Blend','RM million'],evidence.history.map(r =>
      [e(r.period), e(r.mandate), fx(r.fiscal_cost, 4)])),
      calc('Average drawdown in the saved backtest', [term('Sum of listed drawdowns',rmMn(historySum,6)),term('Months',raw(evidence.history.length))], ['÷'], term('Mean drawdown',rmMn(A.rolling12AvgB20DrawdownRmMn,4))),
      calc('Fund threshold',[term('Multiple',raw(A.fundSafetyMultiple)),term('Mean drawdown',rmMn(A.rolling12AvgB20DrawdownRmMn,4))],
        ['\u00d7'],term('Threshold',rmMn(evidence.base.limit,2))),source('history')];
  }
  function ruleRecord(record, output) {
    const v = record.values;
    const gap = calc('Viability gap',[term('MOPS',rmT(v.mops,2),'H','m'), term('PME',rmT(v.pme,2),'I','p')],
      ['\u2212'],term('Gap',signedRmT(record.gap),'Python','res'));
    const bridge = note('Proposal notation and dashboard notation', '<p>Proposal: VG<sub>t</sub> = P<sub>diesel,t</sub> − P<sub>bio,t</sub>. Dashboard: VG<sub>t</sub> = P<sub>MOPS,t</sub> − P<sub>PME,t</sub>.</p><p>MOPS represents diesel; PME (palm methyl ester) represents biodiesel. The subtraction and sign convention are unchanged.</p>');
    const cards = sharedEdits().length || decEdits().length ? [gap,bridge,source('gapScenario')] : [priceCells(),gap,bridge,source('gapScenario')];
    if (/gap/i.test(output)) {
      return showSource('decision_snapshot','scenario','Diesel costs ' + rmT(v.mops,2) + '. Biodiesel costs ' +
        rmT(v.pme,2) + '. The viability gap is ' + signedRmT(record.gap) + '.',cards,'gap',
        sharedEdits().length || decEdits().length ? [] : [['cell:H'+rowNow(),'t:m'],['cell:I'+rowNow(),'t:p']]);
    }
    cards.push(table('The rule, in order',['Check','Value','Result'],[
      ['Viability gap',signedRmT(record.gap),record.pricePass?'Pass':'Fail'],
      ['Fund',rmMn(v.fund,2),record.fundSafe?'Pass':'Fail'],['Approval','B30',v.b30Auth?'On':'Off']]),
      calc('B30 checks passed', [term('Viability gap',raw(Number(record.pricePass))),term('Fund check',raw(Number(record.fundSafe))),term('Approval',raw(Number(Boolean(v.b30Auth))))], ['+','+'],term('Checks passed',raw(record.checks)+' of 3'), '1 = passed; 0 = not passed.'),
      ...limitCards(),source('limit'));
    const summary = output === 'dChecks' ? raw(record.checks)+' of 3 B30 checks pass. ' : '';
    return showSource('model_assumptions','rule',summary + record.mandate + '. ' + record.reason +
      ' The fund must exceed ' + rmMn(evidence.base.limit,2) + '.',cards,'rule');
  }
  function outputRecord(x, key) {
    const decision = S.tab === 'decision';
    const result = scenarioRecord();
    const record = result?.[decision ? 'decision' : 'objective'];
    if (key === 'mops' || key === 'pme' && S.pmeMode === 'latest') {
      const col = key === 'mops' ? 'H' : 'I';
      const value = evidence.base.defaults[key];
      if (!same(S[key],value)) return unavailable('This is your scenario input.');
      return showSource('decision_snapshot',key === 'pme' ? 'cost' : 'gap',
        (key === 'pme' ? 'PME cost' : 'MOPS Diesel') + ' is ' + rmT(value,2) + ' in cell ' + col + rowNow() + '.',
        [workbookCell(col,rowNow())],key === 'pme' ? 'cost' : 'gap');
    }
    if (fitOutputs.includes(key) || key === 'pme' || moneyOutputs.includes(key) || policyOutputs.includes(key) || /^w(Pen|East)/.test(key)) {
      if (!record) return unavailable('This scenario needs a Python calculation. Open it in the web or Windows app for a live explanation.');
      if (fitOutputs.includes(key) || key === 'pme') return fitted(result);
      if (moneyOutputs.includes(key)) return fundingRecord(record,key);
      if (/^w(Pen|East)/.test(key)) {
        const zone = key.startsWith('wPen') ? 'PEN' : 'EAST';
        const w = result[zone];
        const threshold = evidence.base.wpl[`WPL_THRESHOLD_${zone}_RM_T`];
        const message = key.endsWith('Ex') ? 'CPO above the regional threshold is ' + rmT(w.excess_rm_t,2) + ', with negative differences floored at zero.' :
          key.endsWith('Base') ? 'The baseline WPL levy is ' + rmT(w.baseline_rm_per_ffb_t,2) + '.' : 'The selected WPL levy is ' + rmT(w.selected_rm_per_ffb_t,2) + '.';
        return showSource('rq3_wpl','wpl',message+' The WPL is a reference for comparison.',
          [calc('CPO price above threshold', [term('CPO price','max(0, '+rmT(S.wplCpo,2)),term('Regional threshold',rmT(threshold,2)+')')], ['−'], term('Excess',rmT(w.excess_rm_t,2))),
           calc('Baseline WPL', [term('Excess',rmT(w.excess_rm_t,2)),term('Baseline rate',fx(evidence.base.wpl.WPL_BASELINE_RATE,4))], ['×'], term('Baseline WPL',rmT(w.baseline_rm_per_ffb_t,2))),
           calc('Selected WPL', [term('Excess',rmT(w.excess_rm_t,2)),term('Selected rate',fx(S.wplRate/100,4))], ['×'], term('WPL',rmT(w.selected_rm_per_ffb_t,2))),
           table('WPL \u00b7 RM per tonne',['Excess','Baseline','Selected'],[[fx(w.excess_rm_t,2),fx(w.baseline_rm_per_ffb_t,2),fx(w.selected_rm_per_ffb_t,2)]])]);
      }
      return ruleRecord(record,key);
    }
    if (key === 'fundT' || key === 'dFund' || key === 'dFundShort' || key === 'approvalWord' || key === 'dApprovalWord')
      return record ? ruleRecord(record,key) : unavailable('This is your policy setting.');
    if (/^be/.test(key)) {
      const i = Q.rq1_breakeven.rows.findIndex(r => r['Brent (USD/bbl)'] === S.brent);
      const row = Q.rq1_breakeven.rows[i], p = evidence.prices[i];
      if (!row) return unavailable('Choose a saved Brent price.');
      const b = evidence.breakEven, d = b?.rows.find(r => r.brent === S.brent), c = b?.coefficients;
      const build = d && c ? [
        calc('1 · Diesel benchmark from Brent', [
          term('Fitted MOPS/USD line', `${fx(b.mops_intercept,8)} + ${fx(b.mops_slope,8)} × ${raw(d.brent)}`, `Python · ${evidence.counts.months}-month fit`),
          term('Exchange rate', fx(b.fx,8), 'Master workbook · C' + rowNow())], ['×'],
          term('Diesel benchmark', rmT(d.mops,1), 'Python uses unrounded values')),
        note('2 · Solve the PME equation for break-even CPO',
          `<p><b>CPO = (MOPS − constant − β<sub>methanol</sub> × methanol − β<sub>glycerol</sub> × glycerol) ÷ β<sub>CPO</sub></b></p>` +
          `<p>(${fx(d.mops,8)} − ${fx(c.const,8)} − (${fx(c.meoh_rm,8)} × ${fx(b.methanol,6)}) − (${fx(c.gly_rm,8)} × ${fx(b.glycerol,6)})) ÷ ${fx(c.cpo_lag1,8)}</p>` +
          `<p><b>= ${rmT(d.cpo,1)}</b></p><p class="small">Inputs are displayed rounded for reading; Python calculates using the full-precision estimates. Methanol and glycerol are the saved snapshot-month values, not changed scenario sliders.</p>`)
      ] : [note('Calculation unavailable','<p>Re-run the study to save the full-precision Python inputs for this calculation.</p>')];
      const info = showSource('rq1_breakeven','breakEven','The break-even CPO price is ' + rmT(row['Break-even CPO (RM/t)'],1) +
        ' at Brent USD ' + S.brent + ' per barrel.',[...build,
        calc('3 · Distance from latest CPO', [term('Latest CPO','| '+rmT(Q.rq1_monthly.rows.at(-1).cpoRmT,1),'Master workbook · D'+rowNow()), term('Break-even CPO',rmT(row['Break-even CPO (RM/t)'],1)+' |','Python · saved grid')],
          ['−'],term('Absolute distance',rmT(p.distance,1),'Absolute difference; above or below depends on the sign'), 'Absolute value of latest CPO minus the break-even price.'),
        source('priceDistance'), workbookCell('C',rowNow()), costCells(),table('Break-even \u00b7 RM per tonne',['Diesel','CPO at parity','Distance from latest CPO'],
        [[fx(row['MOPS diesel (RM/t)'],1),fx(row['Break-even CPO (RM/t)'],1),fx(p.distance,1)]])],'cost');
      if (d && c) info.lines = [
        {say:`At Brent ${raw(d.brent)} dollars, the fitted relationship and exchange rate give a diesel benchmark of ${fx(d.mops,1)} ringgit per tonne.`,card:0,rail:['xl','py']},
        {say:`Python subtracts the constant and the methanol and glycerol terms, then divides by the CPO coefficient. Break-even CPO is ${fx(d.cpo,1)} ringgit per tonne.`,card:1,rail:['py']},
        {say:`The latest CPO price of ${fx(Q.rq1_monthly.rows.at(-1).cpoRmT,1)} minus the break-even price of ${fx(row['Break-even CPO (RM/t)'],1)} gives a distance of ${fx(p.distance,1)} ringgit per tonne. The displayed distance is the absolute difference.`,card:2,rail:['xl','py']},
        {say:'The source code and proposal context follow below.',card:-1,rail:['py']}];
      return info;
    }
    if (/^(s6|sol|rq2|stVar|stCvar|stMed|mcv_|m6v_)/.test(key)) {
      const pick = fundPick(key.includes('_') ? key.split('_')[1] : S.scenario);
      return savedRow(pick.queryId,pick.row,/^(s6|m6v)/.test(key) ? 'p6_months' : ({stVar:'var95_rm_m',stCvar:'cvar95_rm_m',stMed:'median_end'}[key] ?? 'solvency_prob'));
    }
    if (/^(mMean|mP95|mEnd|mCpo|mSwitch|mBrent|mSigma|cmp)/.test(key)) {
      const ceiling = key.startsWith('cmp20') ? 'B20' : key.startsWith('cmp30') ? 'B30' : S.ceiling;
      const row = Q.rq4_matrix.rows.find(r => r.Energy === S.energy && r.Geopolitics === geoNow().anchor && r.Ceiling === ceiling);
      return savedRow('rq4_matrix',row);
    }
    return null;
  }
  function lookup(token, el) {
    const x = context(el,token);
    const outputLabels = {bslRevenue:'BSL receipts', production:'CPO production', paidSavings:'Captured savings', moneyYear:'Annual receipts', combined:'Annual receipts plus one-off starting money', fitAdjustment:'Reconciliation adjustment', fitTotal:'Fitted PME', wPenEx:'Peninsular CPO above threshold', wPenBase:'Peninsular baseline WPL', wPenSel:'Peninsular selected WPL', wEastEx:'East Malaysia CPO above threshold', wEastBase:'East Malaysia baseline WPL', wEastSel:'East Malaysia selected WPL'};
    const named = info => ({value:token, name:outputLabels[x.out] ?? x.label, ...info});
    if (!evidence) return named(unavailable('Run the study to generate Python explanations for this workbook.'));
    const equationKey = el.closest('[data-proposal-equation]')?.dataset.proposalEquation;
    if (equationKey && evidence.proposal[equationKey]) return named(showSource(equationKey === 'cost' ? 'rq1_coefficients' : null,equationKey,
      equationKey === 'cost' ? 'The proposal specifies the pricing equation. The current OLS regression omits a separate operating-cost term; its estimated coefficients and p-values are shown here.' : 'The proposal excerpt and the dashboard calculation are shown here.', equationKey === 'cost' ? [regressionTable()] : [], equationKey, [], true));
    const id = x.queries[0];
    const ref = el.closest('td')?.querySelector('small')?.textContent?.trim()?.match(/^([A-Z])(\d+)$/);
    if (ref && wbRow(Number(ref[2]))) {
      const cell = workbookCell(ref[1],Number(ref[2]));
      return named(showSource('rq1_monthly', ['H','J'].includes(ref[1]) ? 'gap' : 'cost',
        'The workbook entry is ' + ref[0] + ' in MONTHLY DATA.', [cell]));
    }
    const choice = el.closest('[data-set], [data-select]')?.dataset;
    const choiceKey = choice?.set ?? choice?.select;
    if (choiceKey === 'bslRate' || choiceKey === 'governmentSeed' || choiceKey === 'capture' || choiceKey === 'horizon') {
      const field = {bslRate:'BSL',governmentSeed:'Seed',capture:'Capture',horizon:'Months'}[choiceKey];
      const value = Number(choice.val ?? el.value);
      const row = Q.rq2_fund_grid.rows.find(r => r[field] === value);
      if (row) return named(showSource('rq2_fund_grid','grid','This setting selects a saved simulation. The model uses ' +
        field + ' ' + raw(row[field]) + '.', [table('Saved setting',['Field','Value'],[[field,raw(row[field])]])],'survival'));
    }
    if (choiceKey === 'brent') {
      const row = Q.rq1_breakeven.rows.find(r => r['Brent (USD/bbl)'] === Number(choice.val));
      return named(savedRow('rq1_breakeven',row));
    }
    if (choiceKey === 'scenario' && !x.out) {
      const key = Object.keys(evidence.scenarios).find(k => k.startsWith(choice.val));
      const settings = evidence.scenarios[key];
      if (settings) return named(showSource('model_assumptions','prices','The oil-price assumptions are set in v3_config.py.',
        [table(key,['Input','Value'],Object.entries(settings).map(([k,v])=>[e(k),e(JSON.stringify(v))]))],'fund'));
    }
    if (el.closest('.out-sub') && ['obj4','decision'].includes(S.tab) && x.step === 0)
      return named(showSource('model_assumptions','rule','The B30 threshold is ' + rmT(A.b30GapThreshold) + '.',[],'rule'));
    if (el.closest('.out-sub') && S.tab === 'obj2' && x.step === 1) return named(outputRecord(x,'bslRevenue'));
    if (S.tab === 'obj2' && x.step === 1 && el.closest('.note, .kv'))
      return named(showSource('model_assumptions','levy','Production over the last twelve months is ' + raw(evidence.base.production) + ' million tonnes.',[sheet(['K'],rowsN(12))]));
    if (S.tab === 'obj2' && x.step === 3 && el.closest('.out-sub, .note') && !x.out)
      return named(showSource('rq3_financing','levy','The comparison uses the saved rates and annual volume.',[sheet(['K','L'],rowsN(12))]));
    if (S.tab === 'obj3' && x.step === 4 && el.closest('.note, .run-badge, .gauge, .gb-lines') && !x.out)
      return named(showSource('model_assumptions','fund','Solvency is assessed over the selected period.',[],'survival'));
    if (S.tab === 'obj3' && (x.out === 'runBadge' || x.out === 'fullLabel' || x.step === 2))
      return named(showSource('model_assumptions','survival','The simulation covers ' + raw(A.mcPaths) + ' paths. The selected period is ' + S.horizon + ' months.'));
    if (S.tab === 'obj4' && x.step === 4 && el.closest('.kv') && !x.out) return named(outputRecord(x,'mMean'));
    if (S.tab === 'decision' && x.step === 3 && el.closest('.code, .note'))
      return named(showSource('model_assumptions','rule','The mandate uses the viability gap, the fund balance and approval.',limitCards()));
    if (id === 'rq3_financing' && S.tab === 'obj2' && x.step === 2)
      return named(savedRow(id,FIN('Subsidy savings'),'Annual revenue (RM mn)'));
    if (id === 'rq3_competitiveness' && el.closest('.hb')) {
      const n = [...el.closest('.hbars').querySelectorAll('.hb')].indexOf(el.closest('.hb'));
      return named(savedRow(id,Q[id].rows[n],'Margin reduction (%)'));
    }
    if (id === 'rq4_summary' && el.closest('.hb')) return named(savedRow(id,RQ4));
    if (id === 'rq1_breakeven' && el.closest('td')?.cellIndex === 3 && !el.closest('#prov')) {
      const row = Q[id].rows[x.rowIdx], values = evidence.prices[x.rowIdx];
      return named(showSource(id,'breakEven','The difference between the two displayed prices is ' +
        rmT(values.difference,1) + '.',[table('Grid · RM per tonne',['CPO','MOPS','Difference'],[[fx(row['Break-even CPO (RM/t)'],1),fx(row['MOPS diesel (RM/t)'],1),fx(values.difference,1)]])],'cost'));
    }
    if (id?.startsWith('rq1_') && id.endsWith('johansen')) return named(johansen(id,x));
    if (el.closest('.control-meta')) return named({ ...unavailable('This is an interface limit for the slider.'),kind:'fixed' });
    if (el.closest('[data-num]')) {
      const setting = el.closest('[data-num]').dataset.num;
      const cols = {mops:'H',pme:'I',methanol:'E',glycerol:'F',cpoLag:'D'};
      if (cols[setting] && same(S[setting], DEFAULTS[setting])) {
        const col = cols[setting], row = setting === 'cpoLag' ? rowNow()-1 : rowNow();
        return named(showSource('rq1_monthly',setting === 'mops' ? 'gap':'cost',
          'The starting value is in cell ' + col + row + ' of MONTHLY DATA.',[workbookCell(col,row)]));
      }
      return named({...unavailable('This is an input to your scenario.'),kind:'setting'});
    }
    if (S.tab === 'obj1' && x.step === 0 && el.closest('.note') && !id)
      return named(showSource('rq1_monthly','gap','This table is a sample of the latest monthly workbook rows.',[sheet(['H','I','J'],rowsN(5))]));
    if (S.tab === 'decision' && x.step === 1 && el.closest('.kv') && !x.out && !id)
      return named(outputRecord(x,'dFunding'));
    if (x.out && x.out !== '__chip') {
      const info = outputRecord(x,x.out);
      if (info) return named(info);
    }
    if (x.row) return named(savedRow(x.row.id,x.row.row));
    if (id === 'rq1_monthly' && S.tab === 'obj1' && x.step === 2 && el.closest('.kv'))
      return named(showSource(id,'gap','The monthly history is summarized in Python.',[table('Viability gap',['Positive','Below floor','Lowest','Highest'],
        [[evidence.counts.positive,evidence.counts.deep,signedRmT(evidence.counts.lowest),signedRmT(evidence.counts.highest)]])]));
    if (id === 'model_assumptions' && S.tab === 'obj2' && x.step === 1)
      return named(showSource(id,'levy','The annual CPO total uses column K.', [sheet(['K'],rowsN(12))]));
    if (id && x.rowIdx != null && Q[id]?.rows.length === x.rowCount) {
      const row = Q[id].rows[x.rowIdx];
      const field = Object.keys(row)[el.closest('td')?.cellIndex];
      return named(savedRow(id,row,field));
    }
    if (el.closest('.map .cell')) {
      const match = x.label.match(/RM ([\d,]+) \u00b7 USD (\d+)/);
      const row = match && Q.rq4_map.rows.find(r => r['CPO (RM/t)'] === Number(match[1].replace(/,/g,'')) && r['Brent (USD/bbl)'] === Number(match[2]));
      return named(savedRow('rq4_map',row));
    }
    if (el.closest('.out-sub') && ['obj4','decision'].includes(S.tab) && x.step === 1 || id === 'model_assumptions' && /fund limit|drawdown/i.test(x.near))
      return named(showSource('model_assumptions','limit','The threshold is ' + rmMn(evidence.base.limit,2) + '.', limitCards(),'rule'));
    if (el.closest('.code') && id === 'rq1_coefficients') return named(fitted(evidence.saved));
    if (id === 'rq3_wpl') return named(savedRow(id,Q[id].rows[0]));
    if (id === 'rq2_seed' && x.rowIdx == null) return named(showSource(id,'seed','The search tests successive starting balances up to the cap.'));
    if (id && cases[id]) return named(showSource(id,cases[id], Q[id].source.label + '.'));
    const counts = evidence.counts;
    if (S.tab === 'obj4' && x.step === 6) {
      const row = Q.b30_impact.rows[[...el.closest('.cards4')?.children ?? []].indexOf(el.closest('.kcard'))];
      if (row) return named(savedRow('b30_impact',row));
    }
    if (S.tab === 'obj3' && x.step === 5) return named(showSource('rq2_seed','seed','Python searches for the first starting balance that meets the target.',
      [table('Low oil \u00b7 RM million',['Blend','Search result'],Q.rq2_seed.rows.filter(r=>r.Scenario.startsWith('A')).map(r=>[r.Mandate,raw(r['Optimal F0 (RM mn)'])]))]));
    if (el.closest('.sum') && S.tab === 'decision') return named(showSource('rq2_scenarios_60m','survival',
      counts.longPass + ' cases meet the five-year target under the default settings.'));
    if (S.tab === 'obj3' && x.step === 1) return named(showSource('model_assumptions','prices','The scenario settings come from v3_config.py.'));
    if (S.tab === 'obj3' && x.step === 0) return named(showSource('rq2_scenarios_9m','fund','The simulation uses ' + raw(A.mcPaths) + ' price paths.'));
    if (S.tab === 'obj4' && x.step === 5) return named(savedRow('rq4_summary',RQ4));
    if (S.tab === 'obj1' && x.step === 3) return named(outputRecord(x,'beCpo'));
    if (S.tab === 'obj1' && x.step === 1) return named(showSource('rq1_coefficients','cost','The regression uses ' + META.sampleSize + ' observations.',[costCells()]));
    if (el.closest('.chart, [data-chart]')) return named({...unavailable('Chart scale. Select a point to inspect its saved record.'),kind:'fixed'});
    if (x.out === '__chip' && (S.tab === 'obj4' || S.tab === 'decision')) return named(outputRecord(x,'mandate'));
    return named(unavailable('This label or setting has no individual Python result.'));
  }

  function finish(info,el) {
    return {...info, where:whereShown(el), lines:info.lines ?? [{say:info.what,card:-1,rail:info.rail}],
      auto:info.kind === 'saved' && !el.closest('.control-meta, .chart, [data-chart]')};
  }
  const resolve = (token, el) => finish(lookup(token,el),el);

  // The web and Windows hosts calculate edited scenarios on demand.
  async function loadScenario(hit, now) {
    const key = scenarioKey();
    const request = await fetch('/explain', {method:'POST',headers:{'Content-Type':'application/json','X-MPOB':'1'},body:key});
    if (!request.ok) return;
    const record = await request.json();
    if (current !== hit || key !== scenarioKey()) return;
    recent = {key,record};
    show(hit,resolve(hit.text,hit.el),now);
  }
  /* ── Drawing the cards ── */
  function renderCard(c) {
    const card = document.createElement('div');
    card.className = `nt-card ${c.type}${c.tone ? ` ${c.tone}` : ''}`;
    if (c.type === 'calc') {
      let h = `<h3>${e(c.title)}</h3><div class="nt-eq">`;
      c.terms.forEach((t, i) => {
        h += `<div class="nt-term"${t.a ? ` data-a="t:${t.a}"` : ''}><span>${e(t.l)}</span>${t.v ? `<b>${e(t.v)}</b>` : ''}${t.s ? `<em>${e(t.s)}</em>` : ''}</div>`;
        if (i < c.terms.length - 1 || c.terms.length === 1) { const op = c.ops[i] || '='; h += `<i class="nt-op${op.length > 2 && !op.startsWith('&') ? ' word' : ''}">${op}</i>`; }
      });
      if (c.terms.length > 1) h += '<i class="nt-op">=</i>';
      const r = c.res;
      h += `<div class="nt-term nt-res ${r.t || ''}"${r.a ? ` data-a="t:${r.a}"` : ''}><span>${e(r.l)}</span><b>${e(r.v)}</b>${r.s ? `<em>${e(r.s)}</em>` : ''}</div></div>`;
      if (c.work) h += `<pre class="nt-work">${c.work.split('\n').map(l => `<span>${e(l)}</span>`).join('')}</pre>`;
      card.innerHTML = h;
    } else if (c.type === 'note') {
      card.innerHTML = `<h3>${e(c.head)}</h3>${c.body}${c.work ? `<pre class="nt-work">${c.work.split('\n').map(l => `<span>${e(l)}</span>`).join('')}</pre>` : ''}`;
    } else if (c.type === 'verdict') {
      card.innerHTML = `<div class="nt-verdict" data-a="t:verdict">${e(c.big)}</div>${c.sub ? `<small>${e(c.sub)}</small>` : ''}`;
    } else if (c.type === 'table') {
      card.innerHTML = `<h3>${e(c.title)}</h3><table class="nt-t"><thead><tr>${c.head.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${c.rows.map((r, i) => `<tr data-a="row:${i}"${i === c.hl ? ' class="hl"' : ''}>${r.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table>${c.foot ? `<p class="nt-cap">${c.foot}</p>` : ''}`;
    } else if (c.type === 'cells') {
      const nm = c.names ? `<tr class="nm"><th></th>${c.names.map(x => `<th>${e(x)}</th>`).join('')}</tr>` : '';
      const rg = c.rg || [];
      const tot = c.total ? `<tr class="tot"><th>${e(c.total.label)}</th>${c.cols.map(col => c.total.cells[col] == null ? '<td></td>' : `<td class="on" data-a="tot:${col}">${e(c.total.cells[col])}</td>`).join('')}</tr>` : '';
      const fold = c.rows.length > 5;
      const moreRow = fold ? `<tr class="nt-more"><th>⋮</th><td colspan="${c.cols.length}"><button type="button" data-nt-more>Show all ${c.rows.length} rows</button></td></tr>` : '';
      card.innerHTML = `<div class="nt-sheet"><b>${e(c.sheet)}</b><span>${e(c.title)}</span></div><div class="nt-xl"><table><tr><th></th>${c.cols.map(x => `<th>${x}</th>`).join('')}</tr>${nm}${c.rows.map((r, n) => `${fold && n === 2 ? moreRow : ''}<tr${fold && n >= 2 && n < c.rows.length - 2 ? ' class="nt-fold" hidden' : ''}><th>${r.r}</th>${r.v.map((v, i) => { const ref = c.cols[i] + r.r; const cls = c.hl?.includes(ref) ? 'hl' : rg.includes(ref) ? 'rg' : ''; return `<td data-a="cell:${ref}"${cls ? ` class="${cls}"` : ''}>${e(v)}</td>`; }).join('')}</tr>`).join('')}${tot}</table></div>`;
    } else if (c.type === 'bars') {
      card.innerHTML = `<h3>${e(c.title)}</h3>${c.items.map((b, i) => `<div class="nt-bar" data-a="bar:${i}"><span>${e(b.l)}</span><div class="nt-track"><div class="nt-fill ${b.t || ''}" style="transform:scaleX(${b.p})"></div>${i === 0 && c.line ? `<div class="nt-mark" style="left:${c.line.p * 100}%"></div>` : ''}</div><b>${e(b.v)}</b></div>`).join('')}${c.foot ? `<p class="nt-cap">${c.foot}</p>` : ''}`;
    } else if (c.type === 'code') {
      card.innerHTML = `<h3>${e(c.file)} · line ${c.start}</h3><pre class="nt-code">${c.lines.map((l, i) => `<div${c.hl?.includes(i) ? ' class="hl"' : ''}><i>${c.start + i}</i>${e(l)}</div>`).join('')}</pre>`;
    }
    return card;
  }

  /* ── The panel ── */
  const panel = Object.assign(document.createElement('div'), { className: 'nt-panel', id: 'nt-panel' });
  panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Where this number comes from');
  panel.innerHTML = `<div class="nt-inner"><div class="nt-head"><span class="nt-val"></span><span class="nt-name"></span><button type="button" class="nt-close" aria-label="Close">×</button></div>
    <ol class="nt-rail">${STATIONS.map(([id, label, color]) => `<li data-st="${id}" style="--c:var(${color})"><i></i>${label}</li>`).join('')}</ol>
    <div class="nt-player" role="group" aria-label="Voice"><button type="button" class="nt-play" aria-label="Play the explanation"></button><button type="button" class="nt-voice" aria-pressed="true"></button><button type="button" class="nt-rate" aria-label="Voice speed">1×</button><select class="nt-narr" aria-label="Choose the narrator"></select></div>
    <p class="nt-hint" hidden>Click anywhere once to let the browser play the voice.</p>
    <div class="nt-scroll"><div class="nt-tags"><span class="nt-kind"></span><span class="nt-where"></span></div><div class="nt-say"></div><div class="nt-cards"></div><svg class="nt-threads" aria-hidden="true"></svg></div>
    <div class="nt-foot"><div class="nt-tour" hidden><button type="button" data-nt-prev>‹ Back</button><b></b><button type="button" data-nt-next>Next ›</button></div><span>Simulated, not official MPOB figures.</span><em class="nt-sources" style="font-style:normal"></em><button type="button" class="nt-off">Turn off</button></div></div>`;
  const over = Object.assign(document.createElement('div'), { className: 'nt-over', innerHTML: '<div class="nt-ring" hidden></div><svg class="nt-wire" aria-hidden="true"></svg>' });
  const POP = 'showPopover' in HTMLElement.prototype;
  if (POP) { panel.setAttribute('popover', 'manual'); over.setAttribute('popover', 'manual'); }
  document.body.append(over, panel);
  const ring = over.querySelector('.nt-ring'), wire = over.querySelector('.nt-wire');
  const NS = 'http://www.w3.org/2000/svg';
  const shown = el => { if (POP && !el.matches(':popover-open')) el.showPopover(); else if (!POP) el.style.display = 'block'; };
  const unshown = el => { if (POP && el.matches(':popover-open')) el.hidePopover(); else if (!POP) el.style.display = 'none'; };
  if (!POP) { panel.style.display = 'none'; over.style.display = 'none'; }

  let openNow = false, current = null, pinned = false, lastClosed = 0, pointer = null;
  const KEY = 'mpob-number-origins';
  const store = { read(k) { try { return localStorage.getItem(k); } catch { return null; } }, write(k, v) { try { localStorage.setItem(k, v); } catch { /* the setting just lasts for this visit */ } } };
  let enabled = store.read(KEY) !== 'off';
  const toggleBtn = document.getElementById('nt-toggle');
  const paintToggle = () => { toggleBtn.textContent = `Number origins: ${enabled ? 'on' : 'off'}`; toggleBtn.setAttribute('aria-pressed', String(enabled)); };
  paintToggle();
  const setEnabled = on => { enabled = on; store.write(KEY, on ? 'on' : 'off'); paintToggle(); if (!on) close(true); };

  const setRail = lit => panel.querySelectorAll('.nt-rail li').forEach(li => li.classList.toggle('on', lit.has(li.dataset.st)));

  /* ── The voice: the same browser voices as the audio guide, English only ── */
  const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
  const VOICE_KEY = `${KEY}-voice`, NARR_KEY = `${KEY}-narrator`, RATE_KEY = `${KEY}-rate`;
  const RATES = [1, 1.25, 1.5, 2];
  let voices = [], speaking = false, speakTok = 0, rate = RATES.includes(Number(store.read(RATE_KEY))) ? Number(store.read(RATE_KEY)) : 1, voiceOn = store.read(VOICE_KEY) !== 'off', closeAfter = 0;
  const isNatural = v => /natural|online|neural/i.test(v.name);
  const prettyName = v => v.name.replace(/^Microsoft\s+/i, '').replace(/\s+Online\s*\(Natural\)/i, '').replace(/\s+-\s+.*$/, '').replace(/\(Natural\)/i, '').trim();
  function defaultVoice() {
    const pref = ['en-MY', 'en-SG', 'en-GB', 'en-AU', 'en-US', 'en-IN', 'en'];
    const score = v => { const l = v.lang.replace('_', '-').toLowerCase(); let n = 0; const i = pref.findIndex(x => l.startsWith(x.toLowerCase())); if (i >= 0) n += 100 - i * 5; if (isNatural(v)) n += 60; if (/luna/i.test(v.name)) n += 5; if (/multilingual/i.test(v.name)) n -= 10; return n; };
    return [...voices].sort((a, b) => score(b) - score(a))[0] ?? null;
  }
  const currentVoice = () => voices.find(v => v.voiceURI === store.read(NARR_KEY)) ?? defaultVoice();
  function loadVoices() {
    voices = synth ? synth.getVoices().filter(v => v.lang.toLowerCase().startsWith('en')) : [];
    const sel = panel.querySelector('.nt-narr'), now = currentVoice();
    sel.innerHTML = [...voices].sort((a, b) => Number(isNatural(b)) - Number(isNatural(a)) || a.lang.localeCompare(b.lang)).map(v => `<option value="${e(v.voiceURI)}"${v === now ? ' selected' : ''}>${e(prettyName(v))} · ${e(v.lang.split(/[-_]/)[1] ?? v.lang)}</option>`).join('');
    panel.querySelector('.nt-player').hidden = !voices.length;
  }
  if (synth) { loadVoices(); synth.addEventListener?.('voiceschanged', loadVoices); } else panel.querySelector('.nt-player').hidden = true;
  const toSpeech = t => String(t)
    .replace(/([−+]\s?)?RM\s?[−-](\d[\d,]*(?:\.\d+)?)(\/t)?/g, (m, sg, a, pt) => `minus ${a} ringgit${pt ? ' per tonne' : ''}`)
    .replace(/([−+]\s?)?RM\s?([\d,]+(?:\.\d+)?)(?:\s?(mn|bn))?(\/t)?/g, (m, sg, a, u, pt) => `${sg?.trim() === '−' ? 'minus ' : sg?.trim() === '+' ? 'plus ' : ''}${a}${u ? (u === 'mn' ? ' million' : ' billion') : ''} ringgit${pt ? ' per tonne' : ''}`)
    .replace(/USD\s?([\d,]+(?:\.\d+)?)(\/bbl)?/g, (m, a, b) => `${a} US dollars${b ? ' a barrel' : ''}`)
    .replace(/([\d.,]+)\s?mn t\b/g, '$1 million tonnes').replace(/([\d.,]+)\s?bn L\b/g, '$1 billion litres').replace(/(\d)%/g, '$1 percent')
    .replace(/\s−\s/g, ' minus ').replace(/−(?=\d)/g, 'minus ').replace(/(\d)×/g, '$1 times').replace(/×/g, ' times ').replace(/÷/g, ' divided by ')
    .replace(/\s=\s/g, ' equals ').replace(/\bVG\b/g, 'V G').replace(/\bOBJ\s?(\d)/g, 'Objective $1').replace(/\bmn\b/g, 'million').replace(/\/t\b/g, ' per tonne')
    .replace(/\bP95\b/g, 'P 95').replace(/\.js\b/g, ' dot J S').replace(/\.py\b/g, ' dot P Y').replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\s·\s/g, ', ').replace(/[“”]/g, '');
  const activated = () => navigator.userActivation?.hasBeenActive ?? true;
  const voiceWanted = () => voiceOn && !SOUND.muted;
  const ICON_PLAY = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>', ICON_STOP = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="1.5"/></svg>';
  function paintPlayer() {
    const play = panel.querySelector('.nt-play');
    play.innerHTML = speaking ? ICON_STOP : ICON_PLAY;
    play.setAttribute('aria-label', speaking ? 'Stop the voice' : 'Play the explanation');
    play.title = speaking ? 'Stop the voice' : 'Play the explanation';
    const v = panel.querySelector('.nt-voice');
    v.textContent = voiceWanted() ? 'Voice on' : 'Voice off';
    v.setAttribute('aria-pressed', String(voiceWanted()));
    panel.querySelector('.nt-rate').textContent = `${rate}×`;
    panel.querySelector('.nt-hint').hidden = activated() || !voiceWanted() || !voices.length || !current?.info?.auto;
  }
  function clearPlayback() {
    panel.querySelectorAll('.nt-now, .nt-dim, .nt-seq, .past').forEach(n => n.classList.remove('nt-now', 'nt-dim', 'nt-seq', 'past'));
    if (current?.info?.railAll) setRail(current.info.railAll);
  }
  function stopVoice() {
    speakTok++; clearTimeout(closeAfter);
    if (speaking && synth) synth.cancel();
    speaking = false; clearPlayback(); paintPlayer();
  }
  function speakLine(text, tok, onProgress) {
    return new Promise(resolve => {
      const said = toSpeech(text), v = currentVoice();
      let ended = false, watchdog = 0;
      const done = err => { if (ended) return; ended = true; clearTimeout(watchdog); resolve(err); };
      if (!synth || !v) return done('no-voice');
      const u = new SpeechSynthesisUtterance(said);
      u.voice = v; u.lang = v.lang; u.rate = rate; u.pitch = 1;
      u.onboundary = ev => { if (tok === speakTok) onProgress((ev.charIndex + (ev.charLength || 1)) / said.length); };
      u.onend = () => done(); u.onerror = ev => done(ev.error ?? 'error');
      watchdog = setTimeout(() => done(), Math.max(2600, said.split(/\s+/).length * 400 / rate) * 2.4 + 8000); // some engines drop onend
      synth.cancel(); synth.speak(u);
    });
  }
  function showLine(info, i) {
    const line = info.lines[i];
    panel.querySelectorAll('.nt-line').forEach(p => { const n = Number(p.dataset.line); p.classList.toggle('nt-now', n === i); p.classList.toggle('nt-dim', n !== i && !line.spokenOnly); if (n !== i) p.querySelectorAll('.w').forEach(w => w.classList.toggle('past', n < i)); });
    const cardEls = [...panel.querySelectorAll('.nt-cards .nt-card')];
    const on = line.card >= 0 ? cardEls[line.card] : null;
    if (on) { cardEls.forEach(c => { c.classList.toggle('nt-now', c === on); c.classList.toggle('nt-dim', c !== on); }); on.scrollIntoView({ block: 'nearest', behavior: RM_() ? 'auto' : 'smooth' }); on.querySelectorAll('.nt-xl td.hl').forEach(td => { if (!RM_()) td.animate([{ outlineWidth: '2px' }, { outlineWidth: '5px', backgroundColor: 'var(--nt-origin)' }, { outlineWidth: '2px' }], { duration: 900, easing: 'ease-out' }); }); }
    else { const p = panel.querySelector(`.nt-line[data-line="${i}"]`); p?.scrollIntoView({ block: 'nearest', behavior: RM_() ? 'auto' : 'smooth' }); }
    if (!RM_()) on?.querySelectorAll('.nt-fill').forEach((f, n) => f.animate([{ transform: 'scaleX(0)' }, {}], { duration: 700, delay: n * 220, easing: 'cubic-bezier(.23,1,.32,1)', fill: 'backwards' }));
    if (line.rail?.length) setRail(new Set([...line.rail, 'ui']));
    const eq = on?.classList.contains('calc') ? on.querySelector('.nt-eq') : null;
    if (eq) eq.classList.add('nt-seq');
    const parts = eq ? [...eq.children] : [];
    const words = [...(panel.querySelector(`.nt-line[data-line="${i}"]`)?.querySelectorAll('.w') ?? [])];
    words.forEach(w => w.classList.remove('past'));
    return p => {
      const k = Math.ceil(Math.min(1, p) * parts.length);
      parts.forEach((x, n) => x.classList.toggle('past', n < k));
      const w = Math.ceil(Math.min(1, p) * words.length);
      words.forEach((x, n) => x.classList.toggle('past', n < w));
    };
  }
  async function narrate(info, delay = 0) {
    const tok = ++speakTok;
    clearTimeout(closeAfter);
    if (speaking && synth) synth.cancel();
    speaking = true; paintPlayer();
    if (delay) { await new Promise(r => setTimeout(r, delay)); if (tok !== speakTok) return; }
    for (let i = 0; i < info.lines.length; i++) {
      const progress = showLine(info, i);
      const err = await speakLine(info.lines[i].say, tok, progress);
      if (tok !== speakTok) return;
      progress(1);
      if (err === 'not-allowed') break;
      await new Promise(r => setTimeout(r, 130 / rate));
      if (tok !== speakTok) return;
    }
    speaking = false; clearPlayback(); paintPlayer();
    if (tour?.auto) { tourTimer = setTimeout(() => tourGo(tour.i + 1), 450 / rate); return; }
    // Finished, and the cursor has moved away: the card goes too.
    closeAfter = setTimeout(() => { if (!pinned && openNow && pointer) { const top = document.elementFromPoint(pointer.x, pointer.y); if (!top?.closest('.nt-panel') && !sameHit(hitAt(pointer.x, pointer.y), current)) close(); } }, 1400);
  }

  function fill(info) {
    panel.querySelector('.nt-val').textContent = info.value;
    panel.querySelector('.nt-name').textContent = info.name ?? '';
    const lit = new Set(info.rail);
    if (info.cards.some(c => c.type === 'cells')) lit.add('xl');
    if (info.cards.some(c => c.type === 'code' && /\.py/.test(c.file ?? ''))) lit.add('py');
    if (info.cards.some(c => c.type === 'code' && /\.js/.test(c.file ?? ''))) lit.add('js');
    lit.add('ui');
    info.railAll = lit;
    setRail(lit);
    const kind = panel.querySelector('.nt-kind');
    const label = { saved: 'Python result', workbook: 'Read from the master workbook', setting: 'Your setting', choice: 'A saved choice', fixed: 'Fixed setting or target', unknown: 'No recorded origin' }[info.kind];
    kind.textContent = label; kind.className = `nt-kind${info.kind === 'live' ? ' live' : ''}`;
    panel.querySelector('.nt-where').textContent = info.where ?? '';
    const say = panel.querySelector('.nt-say'); say.innerHTML = '';
    info.lines.forEach((l, i) => {
      if (l.spokenOnly) return;
      const p = document.createElement('p'); p.className = 'nt-line'; p.dataset.line = i;
      l.say.split(/(\s+)/).forEach(w => { const sp = document.createElement('span'); sp.textContent = w; if (/\S/.test(w)) sp.className = 'w'; p.appendChild(sp); });
      say.appendChild(p);
    });
    const box = panel.querySelector('.nt-cards'); box.innerHTML = '';
    info.cards.forEach(c => box.appendChild(renderCard(c)));
    panel.querySelector('.nt-sources').innerHTML = (info.src ?? []).filter(id => Q[id]).slice(0, 2).map(id => `<button type="button" data-prov="${id}">Open ${id}</button>`).join(' ');
    panel.querySelector('.nt-scroll').scrollTop = 0;
  }
  function place(rect) {
    const iw = innerWidth, ih = innerHeight, W = panel.offsetWidth, H = panel.offsetHeight;
    if (iw <= 640) return { x: 8, y: ih - H - 8, side: 'sheet' };
    const gap = 26;
    let x, side;
    if (rect.right + gap + W <= iw - 10) { x = rect.right + gap; side = 'right'; }
    else if (rect.left - gap - W >= 10) { x = rect.left - gap - W; side = 'left'; }
    if (x !== undefined) return { x, y: Math.max(10, Math.min(ih - H - 10, rect.top + rect.height / 2 - 48)), side };
    x = Math.max(10, Math.min(iw - W - 10, rect.left + rect.width / 2 - W / 2));
    const below = rect.bottom + gap + H <= ih - 10;
    return { x, y: below ? rect.bottom + gap : Math.max(10, rect.top - gap - H), side: below ? 'below' : 'above' };
  }
  function drawRing(rect) {
    ring.hidden = false;
    ring.style.width = `${rect.width + 4}px`; ring.style.height = `${rect.height + 2}px`;
    ring.style.transform = `translate(${rect.left - 2}px, ${rect.top - 1}px)`;
  }
  // The thread from the number on screen to the card, drawn the way the guide draws them.
  function drawWire(rect, pos) {
    wire.innerHTML = '';
    if (pos.side === 'sheet') return;
    const W = panel.offsetWidth;
    const from = pos.side === 'right' ? { x: rect.right + 3, y: rect.top + rect.height / 2 } : pos.side === 'left' ? { x: rect.left - 3, y: rect.top + rect.height / 2 } : { x: rect.left + rect.width / 2, y: pos.side === 'below' ? rect.bottom + 2 : rect.top - 2 };
    const to = pos.side === 'right' ? { x: pos.x, y: pos.y + 26 } : pos.side === 'left' ? { x: pos.x + W, y: pos.y + 26 } : { x: pos.x + W / 2, y: pos.side === 'below' ? pos.y : pos.y + panel.offsetHeight };
    const horizontal = pos.side === 'right' || pos.side === 'left';
    const dx = (to.x - from.x) * .5, dy = (to.y - from.y) * .5;
    const d = horizontal ? `M${from.x},${from.y} C${from.x + dx},${from.y} ${to.x - dx},${to.y} ${to.x},${to.y}` : `M${from.x},${from.y} C${from.x},${from.y + dy} ${to.x},${to.y - dy} ${to.x},${to.y}`;
    thread(wire, d, [from], !RM_());
  }
  function thread(svg, d, dots, animate) {
    const path = document.createElementNS(NS, 'path'); path.setAttribute('d', d); path.setAttribute('class', 't'); svg.appendChild(path);
    const flow = document.createElementNS(NS, 'path'); flow.setAttribute('d', d); flow.setAttribute('class', 'flow'); svg.appendChild(flow);
    dots.forEach(p => { const c = document.createElementNS(NS, 'circle'); c.setAttribute('cx', p.x); c.setAttribute('cy', p.y); c.setAttribute('r', 3.5); svg.appendChild(c); });
    if (animate) { const len = path.getTotalLength(); flow.style.opacity = 0; path.style.strokeDasharray = len; path.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: 300, easing: 'cubic-bezier(.77,0,.175,1)' }).finished.then(() => { path.style.strokeDasharray = ''; flow.style.opacity = ''; }).catch(() => {}); }
    return path;
  }
  // Threads inside the card: workbook cell to sum term, as the guide links them.
  function drawInner(info, animate) {
    const svg = panel.querySelector('.nt-threads'); svg.innerHTML = '';
    const scroll = panel.querySelector('.nt-scroll'); const base = scroll.getBoundingClientRect();
    svg.style.height = `${scroll.scrollHeight}px`;
    const point = r => ({ x: r.left - base.left + scroll.scrollLeft, y: r.top - base.top + scroll.scrollTop });
    (info.links ?? []).forEach(([from, to, , own], i) => {
      if (String(to).startsWith('spot:') || String(from).startsWith('spot:')) return;
      const a = scroll.querySelector(`[data-a="${CSS.escape(from)}"]`), b = scroll.querySelector(`[data-a="${CSS.escape(to)}"]`);
      if (!a || !b) return;
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      const p1 = point({ left: ra.left + ra.width / 2, top: ra.bottom }), p2 = point({ left: rb.left + rb.width / 2, top: rb.top });
      const dy = (p2.y - p1.y) * .5;
      thread(svg, `M${p1.x},${p1.y} C${p1.x},${p1.y + dy} ${p2.x},${p2.y - dy} ${p2.x},${p2.y}`, [p1, p2], animate);
      const label = own || (from.startsWith('cell:') ? `origin · cell ${from.slice(5)}` : from.startsWith('tot:') ? `origin · column ${from.slice(4)}` : '');
      if (label) {
        const g = document.createElementNS(NS, 'g'); g.setAttribute('class', 'tag');
        const tx = document.createElementNS(NS, 'text'); tx.textContent = label; g.appendChild(tx); svg.appendChild(g);
        const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 + (i % 2 ? 8 : -2) };
        const bb = tx.getBBox(); tx.setAttribute('x', mid.x - bb.width / 2); tx.setAttribute('y', mid.y + 3);
        const rc = document.createElementNS(NS, 'rect'); rc.setAttribute('x', mid.x - bb.width / 2 - 5); rc.setAttribute('y', mid.y - 7); rc.setAttribute('width', bb.width + 10); rc.setAttribute('height', 14); rc.setAttribute('rx', 7);
        g.insertBefore(rc, tx);
      }
    });
  }
  function enter(animate, pos) {
    if (RM_() || !animate) return;
    const inner = panel.querySelector('.nt-inner');
    inner.style.transformOrigin = pos.side === 'left' ? '100% 26px' : pos.side === 'right' ? '0 26px' : '50% 100%';
    inner.animate([{ opacity: 0, transform: 'scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.34,1.3,.64,1)' });
    // The sum lights up term by term, the way the guide does it in time with the voice.
    panel.querySelectorAll('.nt-cards .nt-term, .nt-cards .nt-op').forEach((p, i) => p.animate([{ opacity: .15, transform: 'translateY(5px)' }, { opacity: 1, transform: 'none' }], { duration: 220, delay: 70 + i * 40, easing: 'cubic-bezier(.23,1,.32,1)', fill: 'backwards' }));
    panel.querySelectorAll('.nt-cards .nt-fill').forEach((p, i) => p.animate([{ transform: 'scaleX(0)' }, {}], { duration: 600, delay: 150 + i * 90, easing: 'cubic-bezier(.23,1,.32,1)', fill: 'backwards' }));
    panel.querySelectorAll('.nt-res').forEach(p => p.animate([{ transform: 'scale(.94)' }, { transform: 'none' }], { duration: 300, delay: 120, easing: 'cubic-bezier(.34,1.56,.64,1)' }));
  }
  function show(hit, info, now = false) {
    const host = document.getElementById('prov')?.open ? document.getElementById('prov') : document.body;
    if (panel.parentNode !== host) { unshown(panel); unshown(over); host.append(over, panel); openNow = false; }
    const sliding = openNow && !RM_();
    stopVoice();
    current = hit; current.info = info;
    shown(over); shown(panel);
    fill(info);
    panel.classList.toggle('no-slide', !sliding);
    const rect = hit.rect();
    const pos = place(rect);
    panel.style.transform = `translate(${pos.x}px, ${pos.y}px)`;
    drawRing(rect); drawWire(rect, pos);
    requestAnimationFrame(() => drawInner(info, !RM_()));
    enter(!sliding && performance.now() - lastClosed > 300, pos);
    openNow = true;
    paintPlayer();
    hideCoach();
    // It speaks once the cursor has settled, so sweeping across numbers stays quiet.
    if (info.auto && voiceWanted() && voices.length && activated()) narrate(info, now ? 0 : 340);
  }
  function close(force = false) {
    if (!openNow) return;
    if (pinned && !force) return;
    stopVoice();
    clearTimeout(tourTimer); tour = null; paintTour();
    pinned = false; openNow = false; current = null; lastClosed = performance.now();
    ring.hidden = true; wire.innerHTML = '';
    unshown(panel); unshown(over);
    document.documentElement.classList.remove('nt-hit');
  }

  /* ── Explain: walk through every number and result word on this step, with the voice ── */
  let tour = null, ignoreScrollUntil = 0;
  function tourItems() {
    const root = document.querySelector('.stage:not(.is-leaving) .stage-body');
    if (!root) return [];
    const items = [], seen = new Set();
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let next = walker.nextNode(); next; next = walker.nextNode()) {
      const node = next;
      const owner = node.parentElement;
      if (!owner || owner.closest(SKIP) || owner.closest('.control-meta, [hidden], [inert], option, style, script')) continue;
      const tokens = tokensIn(node.data);
      for (const t of tokens) {
        const key = (owner.closest('[data-out]')?.dataset.out ?? '') + ':' + canon(t.text);
        if (seen.has(key)) continue;
        seen.add(key);
        const range = document.createRange(); range.setStart(node, t.start); range.setEnd(node, t.end);
        if (!range.getBoundingClientRect().width) continue;
        items.push({ el: owner, text: t.text, node, id: `${t.start}:${t.text}`, rect: () => (node.isConnected ? range.getBoundingClientRect() : new DOMRect(-99, -99, 0, 0)) });
      }
      const out = owner.closest('[data-out]');
      if (!tokens.length && out && WORD_OUT.has(out.dataset.out) && node.data.trim() && !seen.has(out.dataset.out)) {
        seen.add(out.dataset.out);
        if (out.getBoundingClientRect().width) items.push({ el: out, text: out.textContent.trim(), id: `word:${out.dataset.out}`, word: true, rect: () => (out.isConnected ? out.getBoundingClientRect() : new DOMRect(-99, -99, 0, 0)) });
      }
    }
    return items;
  }
  function paintTour() {
    const box = panel.querySelector('.nt-tour');
    box.hidden = !tour;
    if (!tour) return;
    box.querySelector('b').textContent = `${tour.i + 1} of ${tour.items.length} on this step`;
    box.querySelector('[data-nt-prev]').disabled = tour.i === 0;
    box.querySelector('[data-nt-next]').textContent = tour.i === tour.items.length - 1 ? 'Finish' : 'Next ›';
  }
  let tourTimer = 0;
  function tourGo(i) {
    clearTimeout(tourTimer);
    if (!tour) return;
    if (i < 0 || i >= tour.items.length) { close(true); return; }
    tour.i = i;
    const item = tour.items[i];
    ignoreScrollUntil = performance.now() + 400;
    item.el.scrollIntoView({ block: 'center', behavior: 'instant' });
    pinned = false; open(item, true); pinned = true;
    paintTour();
    // Nothing to read aloud here: move on after a pause long enough to read the card.
    if (!speaking && tour.auto) tourTimer = setTimeout(() => tourGo(tour.i + 1), 3500);
  }
  function startTour() {
    if (!enabled) setEnabled(true);
    if (!voiceOn) { voiceOn = true; store.write(VOICE_KEY, 'on'); }
    if (SOUND.muted) SOUND.enable();
    const items = tourItems();
    if (!items.length) return;
    tour = { items, i: 0, auto: true };
    tourGo(0);
  }

  /* ── What is under the pointer? ── */
  const WORD_OUT = new Set(['priceWord', 'dPriceWord', 'fundWord', 'dFundWord', 'approvalWord', 'dApprovalWord', 'mandate', 'dMandate', 'mandateTag', 'dMandateTag', 'reason', 'dReason', 'gapWord', 'rq2Head', 's6word', 'solword']);
  function hitAt(x, y) {
    const el = document.elementFromPoint(x, y);
    if (!el || !enabled || S.tab === 'home' || !el.closest(SCOPE) || el.closest(SKIP)) return null;
    if (el.closest('.nt-panel')) return null;
    const equation = el.closest('[data-proposal-equation]');
    if (equation) return { el: equation, text: 'Pricing equation', id: 'proposal-equation', rect: () => equation.getBoundingClientRect() };
    if (el.matches?.('input[data-num]')) return el.value && /\d/.test(el.value) ? { el, text: tokensIn(el.value)[0]?.text ?? el.value, id: `input:${el.id}:${el.value}`, rect: () => el.getBoundingClientRect() } : null;
    if (el.matches?.('select[data-select]')) { const text = el.options[el.selectedIndex]?.textContent ?? ''; const t = tokensIn(text)[0]; return t ? { el, text: t.text, id: `select:${el.dataset.select}:${text}`, rect: () => el.getBoundingClientRect() } : null; }
    let node = null, offset = 0;
    if (document.caretPositionFromPoint) { const pos = document.caretPositionFromPoint(x, y); node = pos?.offsetNode; offset = pos?.offset ?? 0; }
    else if (document.caretRangeFromPoint) { const pos = document.caretRangeFromPoint(x, y); node = pos?.startContainer; offset = pos?.startOffset ?? 0; }
    if (el.namespaceURI === NS && el.tagName.toLowerCase() === 'text') { const t = tokensIn(el.textContent)[0]; return t ? { el, text: t.text, id: `svg:${el.textContent}:${el.getAttribute('x')}:${el.getAttribute('y')}`, rect: () => el.getBoundingClientRect() } : null; }
    if (!node || node.nodeType !== 3) return null;
    const owner = node.parentElement;
    if (!owner?.closest(SCOPE) || owner.closest(SKIP)) return null;
    const tokens = tokensIn(node.data);
    const t = tokens.find(k => offset >= k.start && offset <= k.end);
    if (!t) {
      // No number here. A result word still has a reason.
      const out = owner.closest('[data-out]');
      const box = (out && WORD_OUT.has(out.dataset.out) && out) || owner.closest('[data-chip], .pill, .map .cell, .compare td, .dstack td');
      if (!box || box.closest(SKIP)) return null;
      const text = box.matches('.map .cell') ? box.firstChild?.textContent?.trim() : box.textContent.trim();
      if (!text || text.length > 160) return null;
      const range = document.createRange(); range.selectNodeContents(node);
      const r = range.getBoundingClientRect();
      if (x < r.left - 3 || x > r.right + 3 || y < r.top - 3 || y > r.bottom + 3) return null;
      return { el: box, text, id: `word:${text}`, word: true, rect: () => (box.isConnected ? box.getBoundingClientRect() : new DOMRect(-99, -99, 0, 0)) };
    }
    const range = document.createRange(); range.setStart(node, t.start); range.setEnd(node, t.end);
    const rect = () => (node.isConnected ? range.getBoundingClientRect() : new DOMRect(-99, -99, 0, 0));
    const r = rect();
    if (x < r.left - 3 || x > r.right + 3 || y < r.top - 3 || y > r.bottom + 3) return null;
    return { el: owner, text: t.text, node, id: `${t.start}:${t.text}`, rect };
  }
  const sameHit = (a, b) => a && b && a.el === b.el && a.id === b.id && (a.node ?? null) === (b.node ?? null);
  const interactive = el => el.closest('button, a, input, select, summary, label, [role="switch"]');

  /* ── Hover ── */
  let raf = 0, restTimer = 0, hideTimer = 0, waiting = null;
  const REST = 110; // the card opens once the cursor rests, so sweeping across a table does not flash cards
  function onMove(ev) {
    if (ev.pointerType === 'touch' || ev.buttons) return;
    pointer = { x: ev.clientX, y: ev.clientY };
    if (raf) return;
    raf = requestAnimationFrame(() => { raf = 0; check(); });
  }
  function check() {
    if (!pointer || !enabled) return;
    if (current && !current.el.isConnected) close(true);
    const top = document.elementFromPoint(pointer.x, pointer.y);
    if (top?.closest('.nt-panel')) { clearTimeout(hideTimer); clearTimeout(restTimer); waiting = null; return; }
    const hit = hitAt(pointer.x, pointer.y);
    document.documentElement.classList.toggle('nt-hit', Boolean(hit));
    if (hit) clearTimeout(hideTimer);
    if (S.tab !== 'home') showCoachOnce();
    if (pinned) return;
    if (hit && sameHit(hit, current)) { clearTimeout(restTimer); waiting = null; return; }
    if (hit) {
      if (!sameHit(hit, waiting)) waiting = hit;
      clearTimeout(restTimer);
      restTimer = setTimeout(() => { if (waiting && sameHit(waiting, hit)) { open(hit); waiting = null; } }, openNow ? 90 : REST);
      return;
    }
    waiting = null; clearTimeout(restTimer);
    // While the voice is talking, the cursor can wander without cutting it off.
    if (openNow && !speaking) { clearTimeout(hideTimer); hideTimer = setTimeout(() => { if (!speaking) close(); }, 260); }
  }
  function open(hit, now = false) {
    try {
      const info = resolve(hit.text, hit.el);
      if (hit.word && info.kind === 'unknown' && !hit.el.closest('[data-out]')) return;
      show(hit, info, now);
      if (info.kind === 'unknown' && evidence && !scenarioRecord() && ['/view/developer','/view/developer-original'].includes(location.pathname)) {
        loadScenario(hit,now).catch(() => {});
      }
    }
    catch (err) { console.warn(`Number origins could not trace ${hit.text}: ${err.message}`); }
  }
  document.addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('focusin', ev => {
    const el = ev.target.closest?.('[data-proposal-equation]');
    if (el && enabled) open({el, text:'Pricing equation', id:'proposal-equation', rect:() => el.getBoundingClientRect()}, true);
  });
  document.addEventListener('scroll', event => {
    if (panel.contains(event.target) || performance.now() < ignoreScrollUntil) return;
    if (pinned && current) { const r = current.rect(); drawRing(r); wire.innerHTML = ''; return; }
    close();
  }, { passive: true, capture: true });
  window.addEventListener('resize', () => close(true));
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && openNow) { ev.stopPropagation(); close(true); } }, true);
  document.addEventListener('input', () => { if (!panel.contains(document.activeElement)) close(true); }, true);
  panel.querySelector('.nt-narr').addEventListener('change', ev => { store.write(NARR_KEY, ev.target.value); if (current?.info) narrate(current.info); });
  document.addEventListener('pointerdown', ev => {
    if (panel.contains(ev.target)) return;
    if (ev.target.closest?.('select')) { close(true); return; }
    if (ev.target.closest?.('input[type="range"]')) close(true);
  }, true);

  /* ── Click: keep it open. Touch: tap a number. ── */
  document.addEventListener('click', ev => {
    if (panel.contains(ev.target)) {
      if (ev.target.closest('.nt-close')) return close(true);
      if (ev.target.closest('.nt-off')) return setEnabled(false);
      if (ev.target.closest('[data-prov]')) return close(true);
      if (ev.target.closest('[data-nt-next]')) return tourGo(tour.i + 1);
      if (ev.target.closest('[data-nt-prev]')) return tourGo(tour.i - 1);
      if (ev.target.closest('.nt-play')) { if (speaking) { stopVoice(); clearTimeout(tourTimer); if (tour) tour.auto = false; } else if (current?.info) { if (tour) tour.auto = true; narrate(current.info); } return; }
      if (ev.target.closest('.nt-voice')) {
        if (voiceWanted()) { voiceOn = false; store.write(VOICE_KEY, 'off'); stopVoice(); }
        else { voiceOn = true; store.write(VOICE_KEY, 'on'); if (SOUND.muted) SOUND.enable(); if (current?.info) narrate(current.info); }
        return paintPlayer();
      }
      if (ev.target.closest('.nt-rate')) { rate = RATES[(RATES.indexOf(rate) + 1) % RATES.length]; store.write(RATE_KEY, String(rate)); return paintPlayer(); }
      const more = ev.target.closest('[data-nt-more]');
      if (more) { const table = more.closest('table'); table.querySelectorAll('.nt-fold').forEach(tr => { tr.hidden = false; }); more.closest('tr').remove(); if (current?.info) drawInner(current.info, false); }
      return;
    }
    if (ev.target === toggleBtn) return setEnabled(!enabled);
    if (ev.target.closest?.('#nt-explain')) return startTour();
    const chart = ev.target.closest?.('[data-chart]');
    if (chart && enabled && ev.pointerType !== 'touch' && CH[chart.dataset.chart]) return openChart(chart, ev);
    if (!enabled || S.tab === 'home') return;
    if (String(getSelection?.() ?? '').length) return;
    const hit = hitAt(ev.clientX, ev.clientY);
    if (hit && !interactive(hit.el)) {
      if (openNow && sameHit(hit, current)) { pinned = true; if (!speaking && current.info?.auto && voiceWanted() && voices.length) narrate(current.info); return; }
      clearTimeout(tourTimer); tour = null; paintTour();
      pinned = false; open(hit, true); pinned = true; return;
    }
    if (openNow) close(true);
  });
  // Changing step or tab removes the number the card is about.
  addEventListener('hashchange', () => close(true));

  /* ── A point on a chart ── */
  function openChart(wrap, ev) {
    const cfg = CH[wrap.dataset.chart];
    const row = cfg.rows[cfg.idx ?? 0]; if (!row) return;
    const rec = MONTH_ROWS.find(m => m.p === row.period);
    const cols = cfg.series.map(s => ROW_COL[s.k]).filter(Boolean);
    const stack = wrap.closest('.dcard');
    const id = stack?.querySelector('.dcard-t code')?.textContent?.trim();
    const info = { auto: false, value: cfg.tipX(row), name: stack?.querySelector('.dcard-t b')?.textContent?.trim() ?? '', kind: 'saved', rail: rec && cols.length ? ['xl', 'snap', 'ui'] : ['py', 'snap', 'ui'], src: Q[id] ? [id] : [], links: [],
      what: `The saved values behind this point of the chart${Q[id] ? `, from ${id}` : ''}.`,
      cards: [rec && cols.length ? sheet(cols, [rec.row - 1, rec.row, rec.row + 1].filter(wbRow), cols.map(col => `${col}${rec.row}`)) : table('Saved row', ['Series', 'Saved value'], cfg.series.map(s => [e(s.label), e(cfg.yFmt(row[s.k]))])), source(cases[id])].filter(Boolean) };
    const x = ev.clientX, y = ev.clientY;
    pinned = false; show({ el: wrap, id: `chart:${cfg.idx}`, text: info.value, rect: () => new DOMRect(x - 4, y - 4, 8, 8) }, { ...finish(info, wrap), auto: false }); pinned = true;
    hideTip();
  }

  /* ── First-time hint ── */
  let coach = null, coachTimer = 0;
  function showCoachOnce() {
    if (coach || store.read(`${KEY}-seen`)) return;
    store.write(`${KEY}-seen`, '1');
    coach = Object.assign(document.createElement('div'), { className: 'nt-coach', textContent: 'Press Explain at the top, or rest the cursor on any number, to hear where it comes from.' });
    coach.setAttribute('role', 'status');
    document.body.appendChild(coach);
    coachTimer = setTimeout(hideCoach, 6000);
  }
  function hideCoach() { if (coach && coach !== 'done') { clearTimeout(coachTimer); coach.remove(); coach = 'done'; } }

  return { tokensIn, resolve, isOpen: () => openNow, close: () => close(true), info: () => current?.info ?? null, hitAt, setEnabled, sceneCount: 0,
    speaking: () => speaking, tourAt: () => (tour ? [tour.i, tour.items.length] : null), voice: on => { voiceOn = on; if (!on) stopVoice(); }, toSpeech };
})();
