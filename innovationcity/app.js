/* Innovation City performance dashboard. Plain JS, no build step. */
{
  const D = window.IC;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } },
  };

  /* ---------- formats ---------- */
  const gb = (v, dp = 0) => Number(v).toLocaleString('en-GB', { minimumFractionDigits: dp, maximumFractionDigits: dp });
  const F = {
    aed: v => 'AED ' + gb(Math.round(v)),
    aed2: v => 'AED ' + gb(v, 2),
    int: v => gb(Math.round(v)),
    p0: v => Math.round(v) + '%',
    p1: v => gb(v, 1) + '%',
    p2: v => gb(v, 2) + '%',
    big: v => v >= 1e6 ? gb(v / 1e6, 2) + 'M' : v >= 1e4 ? gb(Math.round(v / 1e3)) + 'K' : gb(Math.round(v)),
    d1: v => gb(v, 1),
    d2: v => gb(v, 2),
    hrs: v => gb(v, 1) + ' hrs',
    sec: v => gb(v, 1) + ' s',
    mmss: v => Math.floor(v / 60) + ':' + String(Math.round(v % 60)).padStart(2, '0'),
    score: v => gb(v, 1) + '/10',
  };

  /* ---------- model ---------- */
  const T = D.ytd, S = D.series, J = 5;
  const by = (arr, f) => arr.map((_, i) => f(i));
  const cpl = by(T.spend, i => T.spend[i] / T.leads[i]);
  const cpo = by(T.spend, i => T.spend[i] / T.opps[i]);
  const cac = by(T.spend, i => T.spend[i] / T.lic[i]);
  const l2o = by(T.spend, i => T.opps[i] / T.leads[i] * 100);
  const qrate = by(T.spend, i => T.qual[i] / T.leads[i] * 100);
  const cpql = by(T.spend, i => T.spend[i] / T.qual[i]);
  const o2l = by(T.spend, i => T.lic[i] / T.opps[i] * 100);
  const clicks = by(T.spend, i => S.impr[i] * S.ctr[i] / 100);
  const cpc = by(T.spend, i => T.spend[i] / clicks[i]);
  const c2l = by(T.spend, i => T.leads[i] / clicks[i] * 100);
  const lerp = (a, b, t) => a + (b - a) * t;

  // Split a total across rows in proportion to their June share, keeping the sum exact.
  function share(base, total) {
    const sum = base.reduce((a, b) => a + b, 0) || 1;
    const raw = base.map(b => b / sum * total);
    const out = raw.map(Math.floor);
    let left = total - out.reduce((a, b) => a + b, 0);
    raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { out[i]++; left--; } });
    return out;
  }

  function plat(m) {
    const P = D.platforms;
    const sp = share(P.map(p => p.spend / 100), T.spend[m] / 100).map(v => v * 100);
    const ld = share(P.map(p => p.leads), T.leads[m]);
    const op = share(P.map(p => p.opps), T.opps[m]);
    const li = share(P.map(p => p.lic), T.lic[m]);
    const qf = (T.qual[m] / T.leads[m]) / (T.qual[J] / T.leads[J]);
    const rows = P.map((p, i) => {
      const impr = Math.round(p.impr * S.impr[m] / S.impr[J]);
      const ctr = p.ctr * S.ctr[m] / S.ctr[J];
      const cl = impr * ctr / 100;
      const q = Math.min(85, p.q * qf);
      return { p: p.p, spend: sp[i], impr, ctr, cpc: sp[i] / cl, clicks: cl, leads: ld[i], cpl: sp[i] / ld[i], q, opps: op[i], cpo: op[i] ? sp[i] / op[i] : null, lic: li[i] };
    });
    const tot = { p: 'Total', spend: T.spend[m], impr: rows.reduce((a, r) => a + r.impr, 0), clicks: rows.reduce((a, r) => a + r.clicks, 0), leads: T.leads[m], q: qrate[m], opps: T.opps[m], lic: T.lic[m] };
    tot.ctr = tot.clicks / tot.impr * 100; tot.cpc = tot.spend / tot.clicks; tot.cpl = cpl[m]; tot.cpo = cpo[m];
    return { rows, tot };
  }

  function plan(m) {
    const { rows, tot } = plat(m);
    return rows.map(r => {
      let next = r.spend, why = 'CPO near average';
      if (r.cpo !== null && r.cpo < tot.cpo * 0.9) { next = Math.round(r.spend * 1.1 / 100) * 100; why = 'CPO below average'; }
      else if (r.cpo === null || r.cpo > tot.cpo * 1.25) { next = Math.round(r.spend * 0.85 / 100) * 100; why = r.cpo === null ? 'No opportunities yet' : 'CPO above average'; }
      return { p: r.p, now: r.spend, next, ch: next - r.spend, why };
    });
  }

  /* ---------- state ---------- */
  const TABS = [
    ['overview', 'Overview'], ['paid-ads', 'Paid ads'], ['lead-quality', 'Lead quality'],
    ['social-video', 'Social and video'], ['seo', 'SEO'], ['landing-pages', 'Landing pages'], ['tracking', 'Tracking'],
  ];
  const st = { m: J, tab: 'overview', focus: null, sort: {} };
  const prevVals = new Map();
  let lines = [];
  const tables = {};

  /* ---------- building blocks ---------- */
  const mon = i => D.MONTHS[i];
  function delta(arr, m, good) {
    if (m === 0) return '<span>First month of the year</span>';
    const ch = (arr[m] - arr[m - 1]) / arr[m - 1];
    const up = ch >= 0;
    const cls = (up && good === 'up') || (!up && good === 'down') ? 'up-good' : 'up-bad';
    return `<span class="${cls}">${up ? '▲' : '▼'} ${Math.abs(Math.round(ch * 100))}%</span> vs ${D.SHORT[m - 1]}`;
  }
  function kpis(list) {
    return `<section class="kpis" id="${st.tab}-kpis">${list.map(k => `
      <div class="kpi${k.lead ? ' lead' : ''}">
        <div class="l" title="${esc(k.l)}">${esc(k.l)}</div>
        <div class="v" id="k-${k.id}" data-to="${k.vals[st.m]}" data-f="${k.f}">${vh(F[k.f](k.vals[st.m]))}</div>
        <div class="d">${k.note || delta(k.vals, st.m, k.good)}</div>
      </div>`).join('')}</section>`;
  }
  const vh = t => esc(t).replace(/^AED /, '<small>AED</small> ').replace(/ (hrs|s)$/, ' <small>$1</small>').replace(/\/10$/, '<small>/10</small>');
  const hero = (h, p, acc) => {
    const label = TABS.find(t => t[0] === st.tab)[1];
    const H = acc && h.includes(acc) ? esc(h).replace(esc(acc), `<span class="g">${esc(acc)}</span>`) : esc(h);
    return `<section class="hero rise" id="${st.tab}-head"><div><span class="eyebrow">${esc(label)} · ${mon(st.m)} ${D.YEAR}</span><h1>${H}</h1></div><p>${esc(p)}</p></section>`;
  };
  const panel = (id, cls, title, sub, body) => `<section class="panel ${cls} rise" id="${id}">
      <div class="ph"><div><h2>${esc(title)}</h2>${sub ? `<p>${esc(sub)}</p>` : ''}</div>
      <button class="info" type="button" data-info="${id}" aria-label="Explain ${esc(title)}">i</button></div>${body}</section>`;
  const grid = inner => `<div class="grid">${inner}</div>`;

  function hbars(rows, o = {}) {
    const max = Math.max(...rows.map(r => r.v || 0)) || 1;
    return `<div class="hb${o.top ? ' stk' : ''}">${rows.map(r => `<div class="row"${r.p ? ` data-p="${esc(r.p)}"` : ''} data-tip="${esc(r.tip || '')}">
      <span class="name" title="${esc(r.n)}"${r.ar ? ' dir="rtl"' : ''}>${esc(r.n)}</span>
      <span class="track"><span class="fill ${o.cls || ''}" data-w="${(r.v || 0) / max * 100}"></span></span>
      <span class="val">${r.vt !== undefined ? esc(r.vt) : esc((o.f || F.int)(r.v))}</span></div>`).join('')}</div>`;
  }

  function lineSvg(id, vals, f, color) {
    lines.push({ id, vals, f, color });
    return `<svg class="lc" id="${id}" role="img" aria-label="Line chart"></svg>`;
  }

  function drawLine(c) {
    const svg = document.getElementById(c.id);
    if (!svg) return;
    const W = svg.clientWidth || 320, H = Math.max(200, svg.clientHeight || 200), pl = 12, pr = 12, pt = 30, pb = 26;
    const v = c.vals, n = v.length;
    let lo = Math.min(...v), hi = Math.max(...v);
    const span = (hi - lo) || hi * 0.2 || 1;
    lo -= span * 0.25; hi += span * 0.25;
    const x = i => n === 1 ? W / 2 : pl + 34 + i * (W - pl - pr - 68) / (n - 1);
    const y = val => pt + (1 - (val - lo) / (hi - lo)) * (H - pt - pb);
    const pts = v.map((val, i) => [x(i), y(val)]);
    const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    const area = n > 1 ? `${d} L${pts[n - 1][0]} ${H - pb} L${pts[0][0]} ${H - pb} Z` : '';
    const gid = 'g-' + c.id;
    const gl = [0, 1, 2].map(i => { const yy = pt + i * (H - pt - pb) / 2; return `<line class="grid-l" x1="${pl}" x2="${W - pr}" y1="${yy}" y2="${yy}"/>`; }).join('');
    const ax = v.map((_, i) => `<text class="ax" x="${x(i)}" y="${H - 6}" text-anchor="middle">${D.SHORT[i]}</text>`).join('');
    const lab = i => `<text class="lab" x="${x(i)}" y="${pts[i][1] - 12}" text-anchor="middle">${esc(c.f(v[i]))}</text>`;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = `<defs><linearGradient id="${gid}" x1="0" x2="1"><stop offset="0" stop-color="#85D2DB"/><stop offset=".55" stop-color="#7165AD"/><stop offset="1" stop-color="#5752A3"/></linearGradient>
      <linearGradient id="${gid}a" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#85D2DB"/><stop offset="1" stop-color="#85D2DB" stop-opacity="0"/></linearGradient></defs>
      ${gl}${area ? `<path class="area" d="${area}" fill="url(#${gid}a)"/>` : ''}<path class="ln" d="${d}" stroke="url(#${gid})"/>
      ${pts.map((p, i) => `<circle class="pt${i === n - 1 ? ' on' : ''}" cx="${p[0]}" cy="${p[1]}" r="${i === n - 1 ? 6 : 4.5}"/>`).join('')}
      ${lab(0)}${n > 1 ? lab(n - 1) : ''}${ax}
      ${pts.map((p, i) => `<circle class="hit" cx="${p[0]}" cy="${p[1]}" r="18" data-tip="${esc(D.MONTHS[i] + '|' + c.f(v[i]))}"/>`).join('')}`;
    if (!c.done && !reduce) {
      const path = svg.querySelector('.ln');
      const len = path.getTotalLength();
      svg.style.setProperty('--len', len);
      svg.classList.add('draw');
      c.done = true;
    }
  }
  const ro = new ResizeObserver(() => lines.forEach(drawLine));

  function donut(parts) {
    const colors = ['#85D2DB', '#7CA2C7', '#7165AD', '#4A4E7A'];
    const tot = parts.reduce((a, p) => a + p[1], 0);
    let acc = 0;
    const segs = parts.map((p, i) => {
      const pc = p[1] / tot * 100, off = 25 - acc;
      acc += pc;
      return `<circle cx="21" cy="21" r="15.915" stroke="${colors[i]}" stroke-dasharray="0 100" data-da="${Math.max(0, pc - 0.6).toFixed(2)} ${(100 - Math.max(0, pc - 0.6)).toFixed(2)}" stroke-dashoffset="${off}" data-tip="${esc(p[0] + '|' + F.int(p[1]) + ' leads, ' + Math.round(pc) + '%')}"/>`;
    }).join('');
    const pcs = share(parts.map(p => p[1]), 100);
    return `<div class="donut-wrap"><svg class="donut" viewBox="0 0 42 42" role="img" aria-label="Lead status split">
      <circle cx="21" cy="21" r="15.915" stroke="rgba(255,255,255,.06)"/>${segs}
      <text x="21" y="21.2" text-anchor="middle" fill="#F2F6F7" style="font:700 6.4px Montserrat,sans-serif">${F.int(tot)}</text>
      <text x="21" y="26" text-anchor="middle" fill="#A2B3B8" style="font:500 2.8px Montserrat,sans-serif">leads</text></svg>
      <div class="legend">${parts.map((p, i) => `<div data-tip="${esc(p[0] + '|' + F.int(p[1]) + ' leads, ' + pcs[i] + '%')}"><i style="background:${colors[i]}"></i><span>${esc(p[0])}</span><b>${F.int(p[1])}</b><em>${pcs[i]}%</em></div>`).join('')}
      <div class="legend-tot"><span>Total</span><b>${F.int(tot)}</b><em>100%</em></div></div></div>`;
  }

  /* tables: cols = {k, l, f, n (numeric), s (sortable)} */
  function table(id, cols, rows, o = {}) {
    tables[id] = { cols, rows, o };
    return `<div class="${o.stack === false ? 'scroll' : 'scroll'}" id="${id}-wrap">${tableHtml(id)}</div>`;
  }
  function tableHtml(id) {
    const { cols, rows, o } = tables[id];
    const s = st.sort[id];
    let r = rows.slice();
    if (s) {
      const c = cols.find(c => c.k === s.k);
      const val = row => (c.sv ? c.sv(row) : row[c.k]);
      r.sort((a, b) => {
        const A = val(a), B = val(b);
        if (A === null || A === undefined) return 1;
        if (B === null || B === undefined) return -1;
        return (typeof A === 'string' ? A.localeCompare(B) : A - B) * s.dir;
      });
    }
    const head = cols.map(c => {
      const on = s && s.k === c.k;
      const sortable = c.s !== false;
      return `<th class="${c.n ? 'n' : ''}${sortable ? ' s' : ''}" ${sortable ? `data-sort="${id}|${c.k}" tabindex="0" aria-sort="${on ? (s.dir > 0 ? 'ascending' : 'descending') : 'none'}"` : ''}>${esc(c.l)}${on ? `<span class="ar">${s.dir > 0 ? '▲' : '▼'}</span>` : ''}</th>`;
    }).join('');
    const cell = (c, row) => {
      const v = row[c.k];
      const html = c.f ? c.f(v, row) : esc(v);
      return `<td class="${c.n ? 'n' : ''}" data-l="${esc(c.l)}">${html}</td>`;
    };
    const body = r.map(row => `<tr${o.pKey && row[o.pKey] ? ` data-p="${esc(row[o.pKey])}"` : ''}${row.hl ? ' class="hl"' : ''}>${cols.map(c => cell(c, row)).join('')}</tr>`).join('');
    const tot = o.total ? `<tr class="tot">${cols.map(c => cell(c, o.total)).join('')}</tr>` : '';
    return `<table class="${o.stack === false ? '' : 'stack'}${cols.length >= 7 ? ' wide' : cols.length <= 3 ? ' n3' : ' n6'}"><thead><tr>${head}</tr></thead><tbody>${body}${tot}</tbody></table>`;
  }
  const cpoCell = v => v === null ? '<span class="muted">None yet</span>' : F.aed(v);
  const tick = t => `<span class="ok">✓ ${esc(t)}</span>`;

  /* ---------- pages ---------- */
  const pages = {};

  pages.overview = m => {
    const { rows } = plat(m);
    const withOpps = rows.filter(r => r.cpo !== null).sort((a, b) => a.cpo - b.cpo);
    const best = withOpps[0];
    const drop = Math.round((1 - cpo[m] / cpo[0]) * 100);
    const h = m === 0 ? `An opportunity costs ${F.aed(cpo[0])} as the year starts` : `Each opportunity costs ${drop}% less than in January`;
    const funnel = [['Leads', T.leads[m], '100%'], ['Qualified', T.qual[m], F.p0(qrate[m])], ['Opportunities', T.opps[m], F.p0(T.opps[m] / T.qual[m] * 100)], ['Licences', T.lic[m], F.p0(o2l[m])]];
    const cpoRows = withOpps.map(r => ({ n: r.p, p: r.p, v: r.cpo, vt: F.int(r.cpo), tip: `${r.p}|${F.aed(r.cpo)} per opportunity, ${r.opps} opportunities` }))
      .concat(rows.filter(r => r.cpo === null).map(r => ({ n: r.p, p: r.p, v: 0, vt: 'None yet', tip: `${r.p}|No opportunities yet this month` })));
    const ytdRows = D.MONTHS.slice(0, m + 1).map((mo, i) => ({ mo, i, spend: T.spend[i], leads: T.leads[i], cpl: cpl[i], qual: T.qual[i], opps: T.opps[i], cpo: cpo[i], lic: T.lic[i], cac: cac[i] }));
    return hero(h, `${mon(m)} ${D.YEAR}. ${T.leads[m]} leads became ${T.opps[m]} Salesforce opportunities and ${T.lic[m]} licences. ${best.p} has the lowest cost per opportunity, at ${F.aed(best.cpo)}.`, m === 0 ? F.aed(cpo[0]) : `${drop}% less`)
      + kpis([
        { id: 'cpl', l: 'Cost per lead', vals: cpl, f: 'aed', good: 'down', lead: 1 },
        { id: 'cpo', l: 'Cost per opportunity', vals: cpo, f: 'aed', good: 'down', lead: 1 },
        { id: 'cac', l: 'CAC', vals: cac, f: 'aed', good: 'down', lead: 1 },
        { id: 'spend', l: 'Media spend', vals: T.spend, f: 'aed', note: `${Math.round(T.spend[m] / D.PLAN * 100)}% of the AED 62,000 plan` },
        { id: 'leads', l: 'Leads', vals: T.leads, f: 'int', good: 'up' },
        { id: 'qual', l: 'Qualified leads', vals: T.qual, f: 'int', good: 'up' },
        { id: 'l2o', l: 'Lead to opportunity', vals: l2o, f: 'p1', good: 'up' },
      ])
      + grid(
        panel('ov-funnel', 'c4', 'Lead to licence', 'Share of the step before, from Salesforce',
          `<div class="fun">${funnel.map((f, i) => `<div class="frow" data-tip="${esc(f[0] + '|' + F.int(f[1]) + (i ? ', ' + f[2] + ' of the step before' : ''))}">
            <div class="fhd"><span>${f[0]}</span><b>${F.int(f[1])}</b></div>
            <span class="track"><span class="fill f${i}" data-w="${f[1] / T.leads[m] * 100}"></span></span>
            <span class="fpc">${i ? f[2] + ' of the step before' : 'All leads this month'}</span></div>`).join('')}</div>`)
        + panel('ov-cpl', 'c4', 'Cost per lead', 'AED, all platforms', lineSvg('lc-cpl', cpl.slice(0, m + 1), F.aed, 'teal'))
        + panel('ov-cpo', 'c4', 'Cost per opportunity', 'AED, all platforms', lineSvg('lc-cpo', cpo.slice(0, m + 1), F.aed, 'teal'))
        + panel('ov-leads', 'c4', 'Leads by platform', 'Ranked by volume', hbars(rows.slice().sort((a, b) => b.leads - a.leads).map(r => ({ n: r.p, p: r.p, v: r.leads, tip: `${r.p}|${r.leads} leads at ${F.aed(r.cpl)} each` }))))
        + panel('ov-cpop', 'c4', 'Cost per opportunity by platform', 'AED, lowest first', hbars(cpoRows, { cls: 'alt' }))
        + panel('ov-next', 'c4', 'What we do next', 'Agreed in the weekly review', `<div class="actions">${D.nextSteps.map(s => `<div><b>${esc(s[0])}</b><span>${esc(s[1])}</span></div>`).join('')}</div>`)
        + panel('ov-ytd', 'c12', 'Month by month', 'Year to date', table('t-ytd', [
          { k: 'mo', l: 'Month', sv: r => r.i }, { k: 'spend', l: 'Spend', f: F.aed, n: 1 }, { k: 'leads', l: 'Leads', f: F.int, n: 1 }, { k: 'cpl', l: 'CPL', f: F.aed, n: 1 },
          { k: 'qual', l: 'Qualified', f: F.int, n: 1 }, { k: 'opps', l: 'Opportunities', f: F.int, n: 1 }, { k: 'cpo', l: 'CPO', f: F.aed, n: 1 }, { k: 'lic', l: 'Licences', f: F.int, n: 1 }, { k: 'cac', l: 'CAC', f: F.aed, n: 1 },
        ], ytdRows))
      );
  };

  pages['paid-ads'] = m => {
    const { rows, tot } = plat(m);
    const cf = cpl[m] / cpl[J], vf = T.leads[m] / T.leads[J], qf = qrate[m] / qrate[J];
    const pc = [
      { k: 'p', l: 'Platform' }, { k: 'spend', l: 'Spend', f: F.aed, n: 1 }, { k: 'impr', l: 'Impressions', f: F.big, n: 1 }, { k: 'ctr', l: 'CTR', f: F.p2, n: 1 },
      { k: 'cpc', l: 'CPC', f: F.d2, n: 1 }, { k: 'leads', l: 'Leads', f: F.int, n: 1 }, { k: 'cpl', l: 'CPL', f: F.aed, n: 1 }, { k: 'q', l: 'Qualified', f: F.p0, n: 1 },
      { k: 'opps', l: 'Opportunities', f: F.int, n: 1 }, { k: 'cpo', l: 'CPO', f: cpoCell, n: 1 },
    ];
    return hero('Google brings the most leads. Quality decides the budget.', 'All eight platforms side by side, from the first impression to the Salesforce opportunity.', 'Quality decides the budget.')
      + kpis([
        { id: 'impr', l: 'Impressions', vals: S.impr, f: 'big', good: 'up' },
        { id: 'clicks', l: 'Clicks', vals: clicks, f: 'big', good: 'up' },
        { id: 'ctr', l: 'Click-through rate', vals: S.ctr, f: 'p2', good: 'up' },
        { id: 'cpc', l: 'Cost per click', vals: cpc, f: 'aed2', good: 'down' },
        { id: 'c2l', l: 'Click to lead', vals: c2l, f: 'p1', good: 'up' },
        { id: 'freq', l: 'Ad frequency', vals: S.freq, f: 'd1', good: 'down' },
      ])
      + grid(
        panel('pa-platforms', 'c12', 'Platform performance', 'Google includes Search and retargeting. Click a column to sort.', table('t-plat', pc, rows, { total: tot, pKey: 'p' }))
        + panel('pa-keywords', 'c6', 'Google Search keywords', 'Top terms by qualified lead', table('t-kw', [
          { k: 'k', l: 'Keyword', f: (v, r) => r.ar ? `<span dir="rtl">${esc(v)}</span><span class="ar-tag">${esc(r.ar)}</span>` : esc(v) },
          { k: 'clicks', l: 'Clicks', f: F.int, n: 1 }, { k: 'ctr', l: 'CTR', f: F.p1, n: 1 }, { k: 'cpl', l: 'CPL', f: F.aed, n: 1 }, { k: 'qs', l: 'Quality score', f: v => v + '/10', n: 1 },
        ], D.keywords.map(k => ({ ...k, clicks: k.clicks * vf, cpl: k.cpl * cf }))) + `<p class="note">Search impression share: ${Math.round(lerp(48, 63, m / 5))}%</p>`)
        + panel('pa-aud', 'c6', 'Audiences', 'Who the budget reaches, and what a lead costs', table('t-aud', [
          { k: 'a', l: 'Audience' }, { k: 'share', l: 'Share of spend', f: F.p0, n: 1 }, { k: 'cpl', l: 'CPL', f: F.aed, n: 1 }, { k: 'q', l: 'Qualified', f: F.p0, n: 1 },
        ], D.audiences.map(a => ({ ...a, cpl: a.cpl * cf, q: Math.min(85, a.q * qf) }))))
        + panel('pa-creative', 'c7', 'Creative leaderboard', 'Best ads and videos by cost per lead', table('t-cr', [
          { k: 'c', l: 'Creative', f: (v, r) => r.ar ? `<span dir="rtl">${esc(v)}</span><span class="ar-tag">${esc(r.ar)}</span>` : esc(v) },
          { k: 'f', l: 'Format' }, { k: 'l', l: 'Language' }, { k: 'hook', l: 'Hook rate', f: v => v === null ? 'n/a' : F.p0(v), n: 1 }, { k: 'ctr', l: 'CTR', f: F.p1, n: 1 }, { k: 'cpl', l: 'CPL', f: F.aed, n: 1 },
        ], D.creatives.map(c => ({ ...c, cpl: c.cpl * cf })).sort((a, b) => a.cpl - b.cpl)))
        + panel('pa-ab', 'c5', 'A/B tests', 'Creative, audience and message', table('t-ab', [
          { k: 't', l: 'Test' }, { k: 'w', l: 'Winner', f: v => v === 'Running' ? `<span class="run">${v}</span>` : esc(v) }, { k: 'ch', l: 'CPL change', n: 1, s: false, f: v => v.startsWith('-') ? `<span class="ok">${esc(v)}</span>` : esc(v) },
        ], D.abtests))
      );
  };

  pages['lead-quality'] = m => {
    const { rows } = plat(m);
    const vf = T.leads[m] / T.leads[J];
    const dq = share(D.disq.map(d => d[1]), Math.round(132 * vf));
    const disqTotal = dq.reduce((a, b) => a + b, 0);
    const notReached = Math.round(32 * vf);
    const status = [['Qualified', T.qual[m]], ['Contacted, in progress', T.leads[m] - T.qual[m] - disqTotal - notReached], ['Not reached yet', notReached], ['Disqualified', disqTotal]];
    return hero(`${T.qual[m]} of ${T.leads[m]} leads were worth a sales call`, 'Read from Salesforce, with the sales team\'s own notes on every lead.', 'worth a sales call')
      + kpis([
        { id: 'qrate', l: 'Qualified rate', vals: qrate, f: 'p0', good: 'up', lead: 1 },
        { id: 'l2o2', l: 'Lead to opportunity', vals: l2o, f: 'p1', good: 'up', lead: 1 },
        { id: 'cpql', l: 'Cost per qualified lead', vals: cpql, f: 'aed', good: 'down' },
        { id: 'o2l', l: 'Opportunity to licence', vals: o2l, f: 'p0', good: 'up' },
        { id: 'tfc', l: 'Time to first call', vals: S.tfc, f: 'hrs', good: 'down' },
        { id: 'cac2', l: 'CAC', vals: cac, f: 'aed', good: 'down' },
      ])
      + grid(
        panel('lq-status', 'c4', 'Lead status in Salesforce', `${T.leads[m]} leads this month`, donut(status))
        + panel('lq-disq', 'c4', 'Why leads were disqualified', `${disqTotal} leads. This feeds next week's targeting.`, hbars(D.disq.map((d, i) => ({ n: d[0], v: dq[i], tip: `${d[0]}|${dq[i]} leads` })), { cls: 'alt', top: 1 }))
        + panel('lq-rate', 'c4 md12', 'Lead to opportunity rate', 'All platforms', lineSvg('lc-l2o', l2o.slice(0, m + 1), F.p1, 'teal'))
        + panel('lq-platform', 'c7', 'Quality by platform', 'A low cost per lead can hide a high cost per opportunity', table('t-q', [
          { k: 'p', l: 'Platform' }, { k: 'cpl', l: 'CPL', f: F.aed, n: 1 }, { k: 'q', l: 'Qualified rate', f: F.p0, n: 1 }, { k: 'opps', l: 'Opportunities', f: F.int, n: 1 },
          { k: 'cpo', l: 'CPO', f: cpoCell, n: 1 }, { k: 'lic', l: 'Licences', f: F.int, n: 1 },
        ], rows.slice().sort((a, b) => b.q - a.q), { pKey: 'p' }))
        + panel('lq-feedback', 'c5', 'Sales feedback', 'What the sales team told us, and what changed', `<div class="actions">${D.feedback.map(f => `<div><b>${esc(f[0])}</b><span>${esc(f[1])}</span></div>`).join('')}</div>`)
      );
  };

  pages['social-video'] = m => {
    const ff = S.followers[m] / S.followers[J], rf = S.reach[m] / S.reach[J], vw = S.views[m] / S.views[J], vf = T.leads[m] / T.leads[J];
    const t = m / 5;
    const L = D.lang.map(([n, a, e]) => [n, lerp(a[0], a[1], t), lerp(e[0], e[1], t)]);
    const arWins = L[1][1] > L[1][2];
    return hero(arWins ? 'Arabic video now holds attention longer than English' : 'English video still holds attention longer than Arabic', 'Monthly creative output, what people watched, and which posts sent them to a lead form.', arWins ? 'Arabic video' : 'English video')
      + kpis([
        { id: 'reach', l: 'Reach', vals: S.reach, f: 'big', good: 'up', lead: 1 },
        { id: 'fol', l: 'Followers', vals: S.followers, f: 'int', good: 'up' },
        { id: 'eng', l: 'Engagement rate', vals: S.eng, f: 'p1', good: 'up' },
        { id: 'views', l: 'Video views', vals: S.views, f: 'big', good: 'up' },
        { id: 'hook', l: '3-second hook rate', vals: S.hook, f: 'p0', good: 'up' },
        { id: 'end', l: 'Watched to the end', vals: S.end, f: 'p0', good: 'up' },
        { id: 'saves', l: 'Saves and shares', vals: S.saves, f: 'int', good: 'up' },
      ])
      + grid(
        panel('sv-delivered', 'c5', 'Delivered this month', 'Against the retainer', table('t-del', [
          { k: 0, l: 'Item', s: false }, { k: 1, l: 'Done', s: false, n: 1 }, { k: 2, l: 'Status', s: false, f: () => tick('Complete') },
        ], D.delivered.map(d => ({ 0: d[0], 1: d[1], 2: '' }))))
        + panel('sv-platforms', 'c7', 'By platform', 'Audience and engagement', table('t-soc', [
          { k: 'p', l: 'Platform' }, { k: 'f', l: 'Followers', f: F.int, n: 1 }, { k: 'r', l: 'Reach', f: F.big, n: 1 }, { k: 'e', l: 'Engagement rate', f: F.p1, n: 1 }, { k: 'c', l: 'Link clicks', f: F.int, n: 1 },
        ], D.social.map(s => ({ ...s, f: s.f * ff, r: s.r * rf, c: s.c * rf })), { pKey: 'p' }))
        + panel('sv-lang', 'c5', 'Arabic and English video', 'Share of viewers still watching',
          `<div class="key"><span><i style="background:#85D2DB"></i>Arabic</span><span><i style="background:#7165AD"></i>English</span></div>
           <div class="cmp">${L.map(([n, a, e]) => `<div class="row"><div class="hd"><span>${n}</span><span><b>${Math.round(a)}%</b> / ${Math.round(e)}%</span></div>
           <div class="pair"><span class="track" data-tip="Arabic|${Math.round(a)}% ${n.toLowerCase()}"><span class="fill" style="background:#85D2DB" data-w="${a * 2}"></span></span>
           <span class="track" data-tip="English|${Math.round(e)}% ${n.toLowerCase()}"><span class="fill" style="background:#7165AD" data-w="${e * 2}"></span></span></div></div>`).join('')}</div>`)
        + panel('sv-videos', 'c7', 'Top videos', 'By leads', table('t-vid', [
          { k: 'v', l: 'Video', f: (v, r) => r.ar ? `<span dir="rtl">${esc(v)}</span><span class="ar-tag">${esc(r.ar)}</span>` : esc(v) },
          { k: 'l', l: 'Language' }, { k: 'views', l: 'Views', f: F.big, n: 1 }, { k: 'hook', l: 'Hook rate', f: F.p0, n: 1 }, { k: 'leads', l: 'Leads', f: F.int, n: 1 },
        ], D.videos.map(v => ({ ...v, views: v.views * vw, leads: Math.max(1, Math.round(v.leads * vf)) }))))
      );
  };

  pages.seo = m => {
    const t = (S.top3[m] - S.top3[0]) / (S.top3[J] - S.top3[0]);
    const vf = S.visits[m] / S.visits[J], lf = S.oleads[m] / S.oleads[J];
    const kw = D.kwpos.map(k => { const now = Math.round(lerp(k.jan, k.jun, t)); return { ...k, now, ch: k.jan - now }; });
    const tech = D.tech.map(([c, a, b, target, u, higher]) => { const now = lerp(a, b, m / 5); const pass = higher ? now >= target : now <= target; return { c, now, target, u, pass }; });
    const tf = (v, r) => (r.u === ' ms' ? Math.round(v) : r.u === '%' ? Math.round(v) : r.u === '' ? gb(v, 2) : gb(v, 1)) + r.u;
    return hero(`${Math.round(S.top3[m])} keywords rank in Google's top three`, 'Rankings, content and technical health, plus how often AI assistants name Innovation City.', 'top three')
      + kpis([
        { id: 'ov', l: 'Organic visits', vals: S.visits, f: 'int', good: 'up', lead: 1 },
        { id: 'ol', l: 'Organic leads', vals: S.oleads, f: 'int', good: 'up' },
        { id: 't10', l: 'Top 10 keywords', vals: S.top10, f: 'int', good: 'up' },
        { id: 'si', l: 'Search impressions', vals: S.simpr, f: 'big', good: 'up' },
        { id: 'sc', l: 'Search CTR', vals: S.sctr, f: 'p1', good: 'up' },
        { id: 'rd', l: 'Referring domains', vals: S.domains, f: 'int', good: 'up' },
        { id: 'ai', l: 'AI answer mentions', vals: S.ai, f: 'p0', good: 'up', lead: 1 },
      ])
      + grid(
        panel('seo-kw', 'c7', 'Keyword positions', 'Position in Google UAE. Lower is better.', table('t-pos', [
          { k: 'k', l: 'Keyword', f: (v, r) => r.ar ? `<span dir="rtl">${esc(v)}</span><span class="ar-tag">${esc(r.ar)}</span>` : esc(v) },
          { k: 's', l: 'Searches a month', f: F.int, n: 1 }, { k: 'jan', l: 'January', n: 1 }, { k: 'now', l: D.MONTHS[m], n: 1 },
          { k: 'ch', l: 'Change', n: 1, f: v => m === 0 ? 'Starting point' : v > 0 ? `<span class="ok">✓ Up ${v}</span>` : 'No change' },
        ], kw))
        + panel('seo-tech', 'c5', 'Technical health', 'Mobile, from Search Console and PageSpeed', table('t-tech', [
          { k: 'c', l: 'Check', s: false }, { k: 'now', l: 'Now', f: tf, n: 1, s: false }, { k: 'target', l: 'Target', f: tf, n: 1, s: false },
          { k: 'pass', l: 'Status', s: false, f: v => v ? tick('Pass') : '<span class="neg">Below target</span>' },
        ], tech))
        + panel('seo-blog', 'c7', 'Blog articles', '2 of 2 published this month. Top articles so far:', table('t-blog', [
          { k: 'a', l: 'Article', f: (v, r) => r.ar ? `<span dir="rtl">${esc(v)}</span><span class="ar-tag">${esc(r.ar)}</span>` : esc(v) },
          { k: 'v', l: 'Visits', f: F.int, n: 1 }, { k: 't', l: 'Time on page', n: 1, s: false }, { k: 'l', l: 'Leads', f: F.int, n: 1 },
        ], D.blog.map(b => ({ ...b, v: b.v * vf, l: Math.max(1, Math.round(b.l * lf)) }))))
        + panel('seo-off', 'c5', 'Off-page work', 'Links and citations this month', `<div class="stat-list">${D.offpage.map(o => `<div><span>${esc(o[0])}</span><b>${o[1]}</b></div>`).join('')}</div>`)
      );
  };

  pages['landing-pages'] = m => {
    const L = T.leads[m], started = Math.round(L / (S.comp[m] / 100) * (2150 * S.comp[J] / 100 / T.leads[J]));
    const drop = [['Saw the form', Math.round(started * 4500 / 2150)], ['Started it', started], ['Gave a phone number', Math.round(started * 1010 / 2150)], ['Submitted', L]];
    const cf = cpl[m] / cpl[J], vf = T.leads[m] / T.leads[J], kf = S.conv[m] / S.conv[J], bf = S.bounce[m] / S.bounce[J];
    return hero(`Landing pages ${m ? 'now ' : ''}convert at ${F.p1(S.conv[m])}`, 'Where visitors come from, where they drop out, and which version of the page wins.', F.p1(S.conv[m]))
      + kpis([
        { id: 'conv', l: 'Conversion rate', vals: S.conv, f: 'p1', good: 'up', lead: 1 },
        { id: 'comp', l: 'Form completion', vals: S.comp, f: 'p0', good: 'up' },
        { id: 'bounce', l: 'Bounce rate', vals: S.bounce, f: 'p0', good: 'down' },
        { id: 'top', l: 'Time on page', vals: S.top, f: 'mmss', good: 'up' },
        { id: 'mconv', l: 'Mobile conversion', vals: S.mconv, f: 'p1', good: 'up' },
        { id: 'load', l: 'Page load, mobile', vals: S.load, f: 'sec', good: 'down' },
      ])
      + grid(
        panel('lp-drop', 'c5', 'Lead form drop-off', 'Visitors left at each step', hbars(drop.map((d, i) => ({ n: d[0], v: d[1], tip: `${d[0]}|${F.int(d[1])}${i ? ', ' + Math.round(d[1] / drop[i - 1][1] * 100) + '% of the step before' : ''}` })), { top: 1 }))
        + panel('lp-pages', 'c7', 'Pages', 'Sorted by leads', table('t-pages', [
          { k: 'u', l: 'Landing page' }, { k: 'v', l: 'Visits', f: F.int, n: 1 }, { k: 'c', l: 'Conversion', f: F.p1, n: 1 }, { k: 'cpl', l: 'CPL', f: F.aed, n: 1 }, { k: 'b', l: 'Bounce', f: F.p0, n: 1 },
        ], D.pages.map(p => ({ ...p, v: p.v * vf, c: p.c * kf, cpl: p.cpl * cf, b: p.b * bf }))))
        + panel('lp-tests', 'c7', 'Page tests', 'Each runs until the result is reliable', table('t-pt', [
          { k: 't', l: 'Test' }, { k: 'b', l: 'Version B' }, { k: 'ch', l: 'Conversion change', n: 1, s: false, f: v => v.startsWith('+') ? `<span class="ok">${esc(v)}</span>` : esc(v) },
          { k: 's', l: 'Status', f: v => v === 'Live' ? tick('Live') : `<span class="run">${esc(v)}</span>` },
        ], D.pagetests))
        + panel('lp-journey', 'c5', 'User journey', 'Most common routes to a lead', hbars(D.journeys.map(j => ({ n: j[0], v: j[1], vt: j[1] + '% of leads', tip: `${j[0]}|${j[1]}% of leads` })), { top: 1 }))
      );
  };

  pages.tracking = m => {
    const pl = plan(m);
    const early = m < 2;
    const conv = D.tracking.map(s => {
      const settingUp = early && (s === 'X' || s === 'ChatGPT Ads');
      return { s, ev: 'Live', sf: s === 'GA4 and GTM' ? 'n/a' : settingUp ? 'Setting up' : 'Live', ok: !settingUp };
    });
    const sla = D.sla.map(([i, avg, agreed, u]) => {
      const a = avg === 'urgent' ? S.urgent[m] : avg * (1 + (5 - m) * 0.04);
      return { i, a, agreed, u, met: a <= agreed };
    });
    const totNow = pl.reduce((a, r) => a + r.now, 0), totNext = pl.reduce((a, r) => a + r.next, 0);
    return hero(`${Math.round(S.matched[m])}% of leads can be traced to the ad that won them`, 'If the tracking is wrong, every other number here is wrong. So it gets its own page.', `${Math.round(S.matched[m])}% of leads`)
      + kpis([
        { id: 'match', l: 'Leads matched to an ad', vals: S.matched, f: 'p0', good: 'up', lead: 1 },
        { id: 'utm', l: 'UTM coverage', vals: S.utm, f: 'p0', good: 'up' },
        { id: 'emq', l: 'Meta match quality', vals: S.emq, f: 'score', good: 'up' },
        { id: 'off', l: 'Offline conversions sent', vals: S.offline, f: 'int', good: 'up' },
        { id: 'gap', l: 'GA4 against Salesforce', vals: S.gap, f: 'p0', good: 'down', note: delta(S.gap, m, 'down') + ' gap' },
        { id: 'urg', l: 'Urgent response', vals: S.urgent, f: 'hrs', note: 'Target: 4 working hours' },
      ])
      + grid(
        panel('tr-conv', 'c7', 'Conversion tracking', 'Checked every day', table('t-conv', [
          { k: 's', l: 'Source', s: false }, { k: 'ev', l: 'Lead event', s: false }, { k: 'sf', l: 'Salesforce outcome sent back', s: false },
          { k: 'ok', l: 'Status', s: false, f: v => v ? tick('Healthy') : '<span class="run">In progress</span>' },
        ], conv))
        + panel('tr-sla', 'c5', 'Service levels', 'This month against the agreed times', table('t-sla', [
          { k: 'i', l: 'Item', s: false }, { k: 'a', l: 'Average', s: false, n: 1, f: (v, r) => gb(v, 1) + ' ' + r.u }, { k: 'agreed', l: 'Agreed', s: false, n: 1, f: (v, r) => v + ' ' + r.u },
          { k: 'met', l: 'Status', s: false, f: v => v ? tick('Met') : '<span class="neg">Missed</span>' },
        ], sla))
        + panel('tr-plan', 'c12', 'Next month\'s media plan', 'Our recommendation, based on cost per opportunity', table('t-plan', [
          { k: 'p', l: 'Platform' }, { k: 'now', l: 'This month', f: F.aed, n: 1 }, { k: 'next', l: 'Next month', f: F.aed, n: 1 },
          { k: 'ch', l: 'Change', n: 1, f: v => v > 0 ? `<span class="ok">+${F.aed(v)}</span>` : v < 0 ? `<span class="neg">-${F.aed(-v)}</span>` : 'Hold' },
          { k: 'why', l: 'Why' },
        ], pl, { pKey: 'p', total: { p: 'Total', now: totNow, next: totNext, ch: totNext - totNow, why: '' } }))
      );
  };

  /* ---------- render ---------- */
  function animate(root) {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      $$('[data-w]', root).forEach(e => { e.style.width = Math.max(0, Math.min(100, +e.dataset.w)) + '%'; });
      $$('[data-h]', root).forEach(e => { e.style.height = Math.max(2, +e.dataset.h) + '%'; });
      $$('[data-da]', root).forEach(e => { e.setAttribute('stroke-dasharray', e.dataset.da); });
    }));
    $$('.kpi .v', root).forEach(el => {
      const to = +el.dataset.to, f = F[el.dataset.f];
      const from = prevVals.has(el.id) ? prevVals.get(el.id) : to * 0.6;
      prevVals.set(el.id, to);
      if (reduce || from === to) { el.innerHTML = vh(f(to)); return; }
      const t0 = performance.now(), dur = 900;
      const step = now => {
        const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
        el.innerHTML = vh(f(from + (to - from) * e));
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  function render() {
    lines = [];
    ro.disconnect();
    const main = $('#main');
    main.innerHTML = pages[st.tab](st.m);
    $$('#tabs a').forEach(a => a.setAttribute('aria-current', a.dataset.tab === st.tab ? 'page' : 'false'));
    lines.forEach(c => { const el = document.getElementById(c.id); if (el) { ro.observe(el); drawLine(c); } });
    applyFocus();
    animate(main);
    if (tour.on) tour.place();
  }

  function applyFocus() {
    $$('[data-p]').forEach(el => el.classList.toggle('dim', !!st.focus && el.dataset.p !== st.focus));
    $('#focus-bar').hidden = !st.focus;
    $('#focus-name').textContent = st.focus || '';
  }

  function go(tab, push = true) {
    if (!pages[tab]) tab = 'overview';
    st.tab = tab;
    if (push && location.hash !== '#' + tab) history.replaceState(null, '', '#' + tab);
    store.set('ic-tab', tab);
    render();
  }

  /* ---------- tooltip ---------- */
  const tip = $('#tip');
  function showTip(e, text) {
    const [h, b] = text.split('|');
    tip.innerHTML = `<b>${esc(h)}</b>${b ? esc(b) : ''}`;
    tip.hidden = false;
    const x = Math.min(innerWidth - tip.offsetWidth - 8, e.clientX + 14), y = Math.max(8, e.clientY - tip.offsetHeight - 12);
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  }
  document.addEventListener('pointermove', e => {
    const t = e.target.closest && e.target.closest('[data-tip]');
    if (t && t.dataset.tip) showTip(e, t.dataset.tip); else tip.hidden = true;
  });
  document.addEventListener('pointerleave', () => { tip.hidden = true; });

  /* ---------- tour ---------- */
  const W = 'Why it matters for Innovation City: ';
  const STEPS = [
    { tab: 'overview', intro: true, ch: 'Welcome', t: 'Your marketing, from first impression to licence issued', acc: 'licence issued', b: 'This is a working demo of the performance dashboard we would run for Innovation City. Every page answers one question: which spend turns into Salesforce opportunities and licences, and what we change next because of it.', why: 'All figures are sample data. Take the guided tour, or jump straight to a section below.' },
    { tab: 'overview', el: '#controls', ch: 'Getting around', t: 'Pick the month', b: 'Every page follows the month you choose here. Numbers count up, charts redraw and each change is measured against the month before.', why: 'The demo runs January to June 2027. The tag on the left is a reminder that every figure on this page is sample data.' },
    { tab: 'overview', el: '#tabs', ch: 'Getting around', t: 'Seven pages, one story', b: 'Overview gives the headline. Paid ads, lead quality, social and video, SEO and landing pages show what drives it. Tracking proves the numbers can be trusted.', why: 'Click any platform name, on any page, to follow that platform through every chart and table.' },
    { tab: 'overview', el: '#overview-head', ch: 'Overview', t: 'The finding comes first', b: 'Each page opens with one sentence that says what happened, written from the data, not a title. Here it is the fall in cost per Salesforce opportunity since January.', why: W + 'leadership sees the answer in five seconds, before reading a single chart.' },
    { tab: 'overview', el: '#overview-kpis', ch: 'Overview', t: 'The numbers the board asks about', b: 'Cost per lead, cost per opportunity and CAC lead the row, because they tie media spend to Salesforce outcomes. Spend is shown against the monthly plan.', why: W + 'cheap leads mean little. The real measure is what it costs to win a company that takes a licence.' },
    { tab: 'overview', el: '#ov-funnel', ch: 'Overview', t: 'Lead to licence', b: 'The full journey in one view: leads, qualified leads, opportunities and licences issued, each shown as a share of the step before.', why: W + 'it shows exactly where prospects drop out, so sales and marketing fix the right step.' },
    { tab: 'overview', el: '#ov-cpl', ch: 'Overview', t: 'Cost per lead over time', b: 'Year to date, across every platform. Hover any point for the month and the figure.', why: W + 'a steady fall shows the budget is getting more efficient, month on month.' },
    { tab: 'overview', el: '#ov-cpo', ch: 'Overview', t: 'Cost per opportunity over time', b: 'The same view for Salesforce opportunities. This is the line we manage the account by.', why: W + 'it connects ad spend directly to the sales pipeline, not to clicks or likes.' },
    { tab: 'overview', el: '#ov-leads', ch: 'Overview', t: 'Leads by platform', b: 'Volume from each of the eight platforms, ranked. Click a platform name to highlight it across the whole dashboard.', why: W + 'it shows where demand comes from today.' },
    { tab: 'overview', el: '#ov-cpop', ch: 'Overview', t: 'Cost per opportunity by platform', b: 'The same platforms, ranked by what an opportunity costs. The order is often very different from the volume chart beside it.', why: W + 'budget follows opportunities, not lead volume.' },
    { tab: 'overview', el: '#ov-next', ch: 'Overview', t: 'What we do next', b: 'Every report ends in decisions, agreed in the weekly review, so the data always leads to an action.', why: W + 'a dashboard that only describes the past is a report. This one sets the next move.' },
    { tab: 'overview', el: '#ov-ytd', ch: 'Overview', t: 'Month by month', b: 'The full year-to-date table, from spend to CAC. Click any column heading to sort.', why: W + 'it gives finance and procurement the audit trail behind every headline.' },

    { tab: 'paid-ads', el: '#paid-ads-kpis', ch: 'Paid ads', t: 'Paid media at a glance', b: 'Impressions, clicks, click-through rate, cost per click, click to lead and frequency across every platform.', why: W + 'frequency guards against showing the same ad to the same founders too often.' },
    { tab: 'paid-ads', el: '#pa-platforms', ch: 'Paid ads', t: 'All eight platforms side by side', b: 'Google, Instagram, LinkedIn, Facebook, TikTok, YouTube, X and ChatGPT Ads, from first impression to Salesforce opportunity. Sort by any column.', why: W + 'one table answers which channel earns its budget.' },
    { tab: 'paid-ads', el: '#pa-keywords', ch: 'Paid ads', t: 'Google Search keywords', b: 'The terms that bring qualified leads, in English and Arabic, with quality score and search impression share.', why: W + 'founders searching for a licence are the warmest audience there is.' },
    { tab: 'paid-ads', el: '#pa-aud', ch: 'Paid ads', t: 'Audiences', b: 'Who the budget reaches, including lookalikes of licence holders and custom lists from Salesforce, with cost per lead and qualified rate.', why: W + 'it shows we use your own customer data to find more companies like your best ones.' },
    { tab: 'paid-ads', el: '#pa-creative', ch: 'Paid ads', t: 'Creative leaderboard', b: 'The best ads and videos by cost per lead, with format, language and hook rate.', why: W + 'it shows which messages and languages win, so new creative builds on proof.' },
    { tab: 'paid-ads', el: '#pa-ab', ch: 'Paid ads', t: 'A/B tests', b: 'Every live test on creative, audience and message, with the winner and the change in cost per lead.', why: W + 'improvement is planned and measured, not guessed.' },

    { tab: 'lead-quality', el: '#lead-quality-kpis', ch: 'Lead quality', t: 'Quality, read from Salesforce', b: 'Qualified rate, lead to opportunity, cost per qualified lead, opportunity to licence, time to first call and CAC.', why: W + 'time to first call shows how quickly your sales team reaches a new lead, which drives conversion.' },
    { tab: 'lead-quality', el: '#lq-status', ch: 'Lead quality', t: 'Lead status in Salesforce', b: 'Where every lead from this month stands: qualified, in progress, not reached yet or disqualified. Hover the ring for detail.', why: W + 'nothing is lost between marketing and sales.' },
    { tab: 'lead-quality', el: '#lq-disq', ch: 'Lead quality', t: 'Why leads were disqualified', b: 'The reasons the sales team gives, counted. This feeds straight into next week\'s targeting.', why: W + 'job seekers and companies outside the target sectors are filtered out of the next campaign.' },
    { tab: 'lead-quality', el: '#lq-rate', ch: 'Lead quality', t: 'Lead to opportunity rate', b: 'The share of leads that become Salesforce opportunities, month by month.', why: W + 'a rising line means marketing is sending better companies, not just more names.' },
    { tab: 'lead-quality', el: '#lq-platform', ch: 'Lead quality', t: 'Quality by platform', b: 'A low cost per lead can hide a high cost per opportunity. This table shows both, with licences issued.', why: W + 'it stops budget drifting to platforms that look cheap but rarely close.' },
    { tab: 'lead-quality', el: '#lq-feedback', ch: 'Lead quality', t: 'Sales feedback', b: 'What the sales team told us, in their words, and the change we made because of it.', why: W + 'marketing and sales work as one team, with a visible loop between them.' },

    { tab: 'social-video', el: '#social-video-kpis', ch: 'Social and video', t: 'Social and video at a glance', b: 'Reach, followers, engagement, video views, hook rate, completion and saves and shares.', why: W + 'it shows attention earned, not just posts published.' },
    { tab: 'social-video', el: '#sv-delivered', ch: 'Social and video', t: 'Delivered this month', b: 'Ad creatives, short videos, shoots and the content calendar, checked against the retainer.', why: W + 'you can see at a glance that everything agreed was delivered.' },
    { tab: 'social-video', el: '#sv-platforms', ch: 'Social and video', t: 'By platform', b: 'Followers, reach, engagement rate and link clicks for each organic channel.', why: W + 'link clicks show which channels send people towards a licence, not just likes.' },
    { tab: 'social-video', el: '#sv-lang', ch: 'Social and video', t: 'Arabic and English video', b: 'How many viewers are still watching at three seconds and at the end, by language. Change the month to watch the gap move.', why: W + 'content for the region is judged in both languages, side by side.' },
    { tab: 'social-video', el: '#sv-videos', ch: 'Social and video', t: 'Top videos by leads', b: 'The videos that sent people to a lead form, with views and hook rate.', why: W + 'video is measured by the business it brings in.' },

    { tab: 'seo', el: '#seo-kpis', ch: 'SEO', t: 'Search at a glance', b: 'Organic visits and leads, top 10 keywords, impressions, click-through rate, referring domains and AI answer mentions.', why: W + 'AI answer mentions track how often assistants such as ChatGPT name Innovation City when founders ask where to set up.' },
    { tab: 'seo', el: '#seo-kw', ch: 'SEO', t: 'Keyword positions', b: 'Position in Google UAE for the terms that matter, against January. Lower is better.', why: W + 'it covers the AI, web3, gaming and tech licence searches in English and Arabic.' },
    { tab: 'seo', el: '#seo-tech', ch: 'SEO', t: 'Technical health', b: 'Core Web Vitals and indexing on mobile, from Search Console and PageSpeed, against target.', why: W + 'a fast, indexed site underpins every other channel.' },
    { tab: 'seo', el: '#seo-blog', ch: 'SEO', t: 'Blog articles', b: 'Articles published this month and the best performers, with visits, time on page and leads.', why: W + 'content is judged by the leads it brings, in both languages.' },
    { tab: 'seo', el: '#seo-off', ch: 'SEO', t: 'Off-page work', b: 'Citations fixed, new links earned and harmful links removed this month.', why: W + 'authority work is visible, not hidden in a monthly invoice.' },

    { tab: 'landing-pages', el: '#landing-pages-kpis', ch: 'Landing pages', t: 'Landing pages at a glance', b: 'Conversion rate, form completion, bounce rate, time on page, mobile conversion and mobile load time.', why: W + 'most founders arrive on a phone, so mobile gets its own numbers.' },
    { tab: 'landing-pages', el: '#lp-drop', ch: 'Landing pages', t: 'Lead form drop-off', b: 'How many visitors saw the form, started it, gave a phone number and submitted it.', why: W + 'it shows the exact field where people give up.' },
    { tab: 'landing-pages', el: '#lp-pages', ch: 'Landing pages', t: 'Pages', b: 'Each landing page, English and Arabic, with visits, conversion, cost per lead and bounce rate.', why: W + 'it shows which offer and which language convert best.' },
    { tab: 'landing-pages', el: '#lp-tests', ch: 'Landing pages', t: 'Page tests', b: 'Every test on the pages, from form length to a WhatsApp button, with the result and whether it is live.', why: W + 'each test runs until the result is reliable, then the winner goes live.' },
    { tab: 'landing-pages', el: '#lp-journey', ch: 'Landing pages', t: 'User journey', b: 'The most common routes to a lead, across ads, pages and content.', why: W + 'it shows how channels work together, not in isolation.' },

    { tab: 'tracking', el: '#tracking-kpis', ch: 'Tracking', t: 'Can the numbers be trusted?', b: 'Leads matched to an ad, UTM coverage, Meta match quality, offline conversions sent, the gap between GA4 and Salesforce, and urgent response time.', why: W + 'if the tracking is wrong, every other number is wrong. So it gets its own page.' },
    { tab: 'tracking', el: '#tr-conv', ch: 'Tracking', t: 'Conversion tracking', b: 'Every source, checked daily: is the lead event live, and is the Salesforce outcome sent back to the platform?', why: W + 'sending outcomes back lets each platform learn which leads become licences.' },
    { tab: 'tracking', el: '#tr-sla', ch: 'Tracking', t: 'Service levels', b: 'Our response times this month against the times we agreed, from urgent requests to amends.', why: W + 'you hold us to account on speed as well as results.' },
    { tab: 'tracking', el: '#tr-plan', ch: 'Tracking', t: 'Next month\'s media plan', b: 'Our recommendation for each platform, based on cost per opportunity: grow what works, hold what is average, trim what costs too much.', why: W + 'the data turns directly into next month\'s budget, with the reason on every line.' },
    { tab: 'tracking', el: '#tour-btn', ch: 'Finish', t: 'That is the tour', b: 'Explore freely now. The i button on any panel explains it again, and this button restarts the tour.', why: 'Live, this dashboard would connect to Innovation City\'s ad accounts, GA4, Search Console and Salesforce, and refresh every day.' },
  ];
  const CHAPTERS = [...new Set(STEPS.map(s => s.ch))];

  const tour = {
    on: false, i: 0,
    open(i = 0) {
      this.on = true; this.i = i;
      $('#tour').hidden = false;
      document.body.style.overflow = '';
      this.show();
      $('#tour-next').focus();
    },
    close() {
      this.on = false;
      store.set('ic-welcome', '1');
      $('#tour').hidden = true;
      $$('.lit').forEach(e => e.classList.remove('lit'));
      $('#tour-btn').focus();
    },
    show() {
      const s = STEPS[this.i];
      if (s.tab !== st.tab) go(s.tab);
      $('#tour-chapter').textContent = s.ch;
      $('#tour-title').innerHTML = s.acc ? esc(s.t).replace(esc(s.acc), `<span class="g">${esc(s.acc)}</span>`) : esc(s.t);
      $('#tour-body').textContent = s.b;
      const why = $('#tour-why');
      why.innerHTML = s.why.startsWith(W) ? `<b>Why it matters for Innovation City:</b> ${esc(s.why.slice(W.length))}` : esc(s.why);
      $('#tour-prev').hidden = this.i === 0;
      $('#tour-skip').hidden = !s.intro;
      $('#tour-mark').hidden = !s.intro;
      $('#tour-chips').hidden = !s.intro;
      $('#tour-card').classList.toggle('intro', !!s.intro);
      $('#tour-count').textContent = s.intro ? `${STEPS.length - 1} short steps` : `${this.i} of ${STEPS.length - 1}`;
      $('#tour-bar').style.width = (this.i / (STEPS.length - 1) * 100) + '%';
      $('#tour-next').textContent = s.intro ? 'Start the tour' : this.i === STEPS.length - 1 ? 'Finish' : 'Next';
      if (s.intro) { scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }); this.place(); return; }
      const el = $(s.el);
      if (el) {
        const r = el.getBoundingClientRect();
        const header = $('.top').offsetHeight;
        const inView = r.top >= header + 10 && r.bottom <= innerHeight - 10;
        if (!inView) {
          const target = scrollY + r.top - header - Math.max(16, (innerHeight - header - Math.min(r.height, innerHeight * 0.55) - 240) / 2);
          scrollTo({ top: Math.max(0, target), behavior: reduce ? 'auto' : 'smooth' });
        }
      }
      setTimeout(() => this.place(), reduce ? 0 : 420);
      this.place();
    },
    place() {
      if (!this.on) return;
      const s = STEPS[this.i], spot = $('#spot'), card = $('#tour-card');
      if (s.intro) {
        Object.assign(spot.style, { left: innerWidth / 2 + 'px', top: innerHeight / 2 + 'px', width: '0px', height: '0px' });
        card.style.left = Math.max(12, (innerWidth - card.offsetWidth) / 2) + 'px';
        card.style.top = Math.max(12, (innerHeight - card.offsetHeight) / 2) + 'px';
        return;
      }
      const el = $(s.el);
      if (!el) return;
      const r = el.getBoundingClientRect(), pad = 8;
      Object.assign(spot.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px' });
      const cw = card.offsetWidth, chh = card.offsetHeight, gap = 18;
      let top, left;
      if (innerWidth < 640) { left = (innerWidth - cw) / 2; top = innerHeight - chh - 12; }
      else if (r.bottom + gap + chh < innerHeight) { top = r.bottom + gap; left = r.left; }
      else if (r.top - gap - chh > 70) { top = r.top - gap - chh; left = r.left; }
      else if (r.right + gap + cw < innerWidth) { left = r.right + gap; top = r.top; }
      else if (r.left - gap - cw > 0) { left = r.left - gap - cw; top = r.top; }
      else { left = (innerWidth - cw) / 2; top = innerHeight - chh - 16; }
      left = Math.max(12, Math.min(innerWidth - cw - 12, left));
      top = Math.max(12, Math.min(innerHeight - chh - 12, top));
      card.style.left = left + 'px'; card.style.top = top + 'px';
    },
    next() { if (this.i < STEPS.length - 1) { this.i++; this.show(); } else { this.close(); store.set('ic-toured', '1'); } },
    prev() { if (this.i > 0) { this.i--; this.show(); } },
  };

  /* ---------- wiring ---------- */
  $('#month').innerHTML = D.MONTHS.map((mo, i) => `<option value="${i}"${i === st.m ? ' selected' : ''}>${mo} ${D.YEAR}</option>`).join('');
  $('#month').addEventListener('change', e => { st.m = +e.target.value; render(); });
  $('#tabs').innerHTML = TABS.map(([id, n]) => `<a href="#${id}" data-tab="${id}">${n}</a>`).join('');
  $('#tabs').addEventListener('click', e => {
    const a = e.target.closest('a[data-tab]');
    if (!a) return;
    e.preventDefault();
    go(a.dataset.tab);
    scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  });
  addEventListener('hashchange', () => { const h = location.hash.slice(1); if (h && h !== st.tab && pages[h]) go(h, false); });

  $('#main').addEventListener('click', e => {
    const info = e.target.closest('[data-info]');
    if (info) { const i = STEPS.findIndex(s => s.el === '#' + info.dataset.info); if (i >= 0) tour.open(i); return; }
    const th = e.target.closest('[data-sort]');
    if (th) { sortBy(th.dataset.sort); return; }
    const p = e.target.closest('[data-p]');
    if (p) { st.focus = st.focus === p.dataset.p ? null : p.dataset.p; applyFocus(); }
  });
  $('#main').addEventListener('keydown', e => {
    const th = e.target.closest('[data-sort]');
    if (th && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); sortBy(th.dataset.sort); }
  });
  function sortBy(key) {
    const [id, k] = key.split('|');
    const cur = st.sort[id];
    st.sort[id] = cur && cur.k === k ? { k, dir: -cur.dir } : { k, dir: tables[id].cols.find(c => c.k == k).n ? -1 : 1 };
    st.sort[id].k = tables[id].cols.find(c => String(c.k) === k).k;
    $('#' + id + '-wrap').innerHTML = tableHtml(id);
    applyFocus();
  }
  $('#focus-clear').addEventListener('click', () => { st.focus = null; applyFocus(); });

  $('#tour-btn').addEventListener('click', () => tour.open(0));
  $('#tour-next').addEventListener('click', () => tour.next());
  $('#tour-prev').addEventListener('click', () => tour.prev());
  $('#tour-close').addEventListener('click', () => tour.close());
  
  addEventListener('keydown', e => {
    if (!tour.on) return;
    if (e.key === 'Escape') tour.close();
    else if (e.key === 'ArrowRight') tour.next();
    else if (e.key === 'ArrowLeft') tour.prev();
  });
  addEventListener('resize', () => tour.place());
  addEventListener('scroll', () => tour.place(), { passive: true });

  $('#tour-chips').innerHTML = CHAPTERS.filter(c => c !== 'Finish' && c !== 'Welcome').map(c => `<button type="button" data-ch="${esc(c)}">${esc(c)}</button>`).join('');
  $('#tour-chips').addEventListener('click', e => {
    const b = e.target.closest('[data-ch]');
    if (b) { tour.i = STEPS.findIndex(s => s.ch === b.dataset.ch); tour.show(); }
  });
  $('#tour-skip').addEventListener('click', () => tour.close());

  /* ---------- start ---------- */
  const start = location.hash.slice(1);
  go(pages[start] ? start : 'overview', false);
  if (!store.get('ic-welcome')) setTimeout(() => tour.open(0), reduce ? 0 : 600);
}
