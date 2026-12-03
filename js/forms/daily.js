// 1. 작업일보
(function () {
  const { h, F } = UI;

  // 출력 칸 배치: 직종 줄에 적은 작업내용은 같은 줄에, '그 밖의 작업 내용'은 남는 줄에 차례로
  function slots(d) {
    const out = Array(27).fill(null);
    const ws = (d.workers || []).filter((w) => w.trade || w.count || w.work).slice(0, 26);
    ws.forEach((w, i) => { if (w.work && w.work.trim()) out[i] = w.work.trim(); });
    const extra = d.works || [];
    // 직종 줄에 작업내용을 하나라도 적었으면, 그 밖의 내용은 마지막 직종 줄 아래부터 (다른 직종 줄에 섞이지 않게)
    const start = out.some((x) => x !== null) ? ws.length : 0;
    let k = 0;
    for (let i = start; i < 27 && k < extra.length; i++) if (out[i] === null) out[i] = extra[k++];
    for (let i = 0; i < 27 && k < extra.length; i++) if (out[i] === null) out[i] = extra[k++]; // 칸이 모자랄 때만
    return { rows: out, overflow: extra.length - k };
  }
  // 작업내용 전체 (안전일지로 가져갈 때 등)
  const allWorks = (d) => (d.workers || []).map((w) => (w.work || '').trim()).filter(Boolean).concat((d.works || []).filter((x) => x && x.trim()));

  FORMS.daily = {
    allWorks, slots,
    type: 'daily', name: '작업일보', icon: '📋', freq: '매일', oncePerDay: true, needsTotals: true,
    desc: '출력인원·작업내용·장비·자재',

    blank(ctx) {
      const info = ctx.site.info || {};
      return { writer: info.writer || info.agentName || '', weather: '맑음', workers: [], works: [], equip: [], mats: [], note: '' };
    },
    fromPrev(p, ctx) {
      const d = this.blank(ctx);
      d.writer = p.writer || d.writer;
      d.workers = (p.workers || []).map((w) => ({ trade: w.trade, count: w.count, work: w.work || '' }));
      d.works = (p.works || []).slice();
      d.equip = (p.equip || []).map((e) => ({ name: e.name, spec: e.spec, today: e.today }));
      return d;
    },
    title(doc) {
      const d = doc.data || {};
      const tot = (d.workers || []).reduce((a, w) => a + P.num(w.count), 0);
      return `출력 ${tot}명 · ${allWorks(d)[0] || ''}`;
    },

    editor(doc, ctx) {
      const d = doc.data; const info = ctx.site.info || {};
      const trades = (info.trades && info.trades.length ? info.trades : DEFAULT_TRADES);
      const equipQuick = (info.equipList || []).map((s) => { const [name, spec] = s.split('|'); return { label: name + (spec ? ' ' + spec : ''), vals: { name, spec: spec || '', today: '1' } }; });
      const sum = h('b');
      let tbl = null;
      const prevBox = h('div', { class: 'prevbox' });
      let lastT = null;
      // 전에 나왔던 직종: 오늘 입력 안 해도 출력에 누계와 함께 자동으로 나옴 → 오늘 일했으면 눌러서 추가
      const drawPrev = () => {
        prevBox.innerHTML = '';
        if (!lastT) return;
        const pl = FORMS.daily.plan(doc, { site: ctx.site, totals: lastT });
        if (!pl.prevTrades.length) return;
        prevBox.append(
          h('div', { class: 'hint' }, '아래 직종은 오늘 입력하지 않아도 출력에 누계와 함께 자동으로 나옵니다. 오늘 일했으면 눌러서 추가하세요.'),
          h('div', { class: 'chips' }, pl.prevTrades.map((p) => h('button', {
            type: 'button', class: 'chip sm prev',
            onclick: () => { d.workers.push({ trade: p.k, count: '' }); tbl.rerender(); F.changed(); upd(); const ins = tbl.querySelectorAll('.row-item:last-child .stepper input'); ins[0] && ins[0].focus(); },
          }, `+ ${p.k} (누계 ${P.n(p.cum)})`))));
      };
      const upd = () => { sum.textContent = (d.workers || []).reduce((a, w) => a + P.num(w.count), 0) + '명'; drawPrev(); };
      API.totals(ctx.site.id, doc.doc_date).then((t) => { lastT = t; drawPrev(); }).catch(() => {});
      upd();
      return h('div', null,
        F.datalist('dl-trades', trades.concat(ctx.history.trades || [])),
        F.datalist('dl-equip', (ctx.history.equip || []).concat((info.equipList || []).map((s) => s.split('|')[0]))),
        F.datalist('dl-mats', ctx.history.mats || []),
        F.datalist('dl-dwork', ctx.history.works || []),
        F.section('기본', [
          F.row(F.text(d, 'writer', '작성자'), null),
          F.chips(d, 'weather', '날씨', WEATHER, { custom: true }),
        ]),
        F.section(h('span', null, '출력 내용 · 작업 내용 · 합계 ', sum), [
          prevBox,
          tbl = F.table(d, 'workers', '', [
            { key: 'trade', label: '직종', list: 'dl-trades' },
            { key: 'count', label: '인원', type: 'step' },
            { key: 'work', label: '작업내용', full: true, list: 'dl-dwork', placeholder: '작업내용 (예: 기초 거푸집 설치)' },
          ], { max: 26, addText: '직종 추가', quick: trades, onChange: upd, hint: '직종 아래 칸에 적은 작업내용은 출력할 때 그 직종과 같은 줄에 들어갑니다. 누계는 지난 작업일보를 합산해 자동 계산됩니다.' }),
        ]),
        F.section('그 밖의 작업 내용', [F.lines(d, 'works', '', { rows: 3, placeholder: '직종과 관계없는 내용만 적으세요\n예) 레미콘 타설 검측 (감리 입회)', hint: '직종 줄의 작업내용 다음 빈 줄부터 차례로 출력됩니다' })], { open: (d.works || []).length > 0 }),
        F.section('장비 사용 현황', [
          F.table(d, 'equip', '', [
            { key: 'name', label: '장비명', list: 'dl-equip' },
            { key: 'spec', label: '규격', flex: '0 0 70px' },
            { key: 'today', label: '금일', type: 'num', flex: '0 0 54px' },
          ], { max: 14, addText: '장비 추가', quick: equipQuick }),
        ]),
        F.section('자재 구매 현황', [
          F.table(d, 'mats', '', [
            { key: 'name', label: '품명', list: 'dl-mats' },
            { key: 'spec', label: '규격', flex: '0 0 70px' },
            { key: 'qty', label: '입고', type: 'num', flex: '0 0 54px' },
          ], { max: 14, addText: '자재 추가' }),
        ], { open: (d.mats || []).length > 0 }),
        F.section('특기 사항', [F.area(d, 'note', '', { rows: 3 })], { open: !!d.note }),
      );
    },

    history(docs) {
      const H = { trades: [], equip: [], mats: [], works: [] };
      docs.forEach((x) => {
        const d = x.data || {};
        (d.workers || []).forEach((w) => { w.trade && H.trades.push(w.trade); w.work && H.works.push(w.work.trim()); });
        (d.works || []).forEach((x) => x && x.trim() && H.works.push(x.trim()));
        (d.equip || []).forEach((e) => e.name && H.equip.push(e.name));
        (d.mats || []).forEach((m) => m.name && H.mats.push(m.name));
      });
      return H;
    },

    // 출력 계획: 오늘 입력 + 전에 나왔던 항목(누계>0)을 처음 나온 순서대로 → 엑셀처럼 공정이 빠지지 않게
    plan(doc, ctx) {
      const d = doc.data || {}; const info = (ctx.site || {}).info || {};
      const T = ctx.totals || {}; const base = info.base || {}; const ord = T.order || {};
      const tIdx = (k) => { const i = (info.trades || []).indexOf(k); return i < 0 ? 999 : i; };
      const sortT = (a) => a.slice().sort((x, y) => tIdx(x) - tIdx(y) || x.localeCompare(y, 'ko'));
      const pick = (todayKeys, hist, cap) => {
        const list = [];
        hist.concat(todayKeys).forEach((k) => { if (!list.includes(k)) list.push(k); });
        for (let i = 0; list.length > cap && i < list.length;) { if (!todayKeys.includes(list[i])) list.splice(i, 1); else i++; }
        return list.slice(0, cap);
      };
      // --- 직종 ---
      const Tw = T.workers || {}, Bw = base.workers || {};
      const today = new Map(); const loose = [];
      (d.workers || []).forEach((w) => {
        const t = (w.trade || '').trim();
        if (!t) { if (w.work && w.work.trim()) loose.push(w.work.trim()); return; }
        const o = today.get(t) || { count: 0, works: [] };
        o.count += P.num(w.count); if (w.work && w.work.trim()) o.works.push(w.work.trim());
        today.set(t, o);
      });
      const prevW = (k) => P.num(Bw[k]) + P.num(Tw[k]);
      const histW = sortT(Object.keys(Bw)).concat(ord.workers || sortT(Object.keys(Tw))).filter((k) => prevW(k) > 0);
      let list = pick([...today.keys()], histW, 26);
      const pinned = list.filter((k) => k === '장비'); list = list.filter((k) => k !== '장비');
      const tr = Array(26).fill(null);
      list.forEach((k, i) => (tr[i] = k));
      pinned.forEach((k, j) => (tr[26 - pinned.length + j] = k)); // 장비는 엑셀처럼 맨 아랫줄
      const work = Array(27).fill(null);
      tr.forEach((k, i) => { const o = k && today.get(k); if (o && o.works.length) work[i] = o.works.join(', '); });
      const extra = (d.works || []).concat(loose);
      const tradeWork = [...today.values()].some((o) => o.works.length);
      let x = 0;
      if (tradeWork) for (let i = 0; i < 27 && x < extra.length; i++) if (work[i] === null && !(i < 26 && tr[i])) work[i] = extra[x++];
      for (let i = 0; i < 27 && x < extra.length; i++) if (work[i] === null) work[i] = extra[x++];
      const rows = tr.map((k) => (k ? { trade: k, count: today.has(k) ? today.get(k).count : 0, cum: prevW(k) + (today.has(k) ? today.get(k).count : 0) } : null));
      const all = new Set([...Object.keys(Bw), ...Object.keys(Tw), ...today.keys()]);
      let sumCum = 0; all.forEach((k) => (sumCum += prevW(k) + (today.has(k) ? today.get(k).count : 0)));
      const sumToday = [...today.values()].reduce((a, o) => a + o.count, 0);
      // --- 장비 · 자재 (같은 장비명끼리 모아서) ---
      const items = (arr, qk, Tm, Bm, ordList) => {
        const td = new Map();
        (arr || []).forEach((e) => {
          if (!(e.name || '').trim()) return;
          const k = e.name.trim() + '|' + (e.spec || '').trim();
          const o = td.get(k) || { name: e.name.trim(), spec: (e.spec || '').trim(), q: 0, raw: [], unit: '' };
          o.q += P.num(e[qk]); if (e[qk] !== '' && e[qk] != null) o.raw.push(String(e[qk]).trim());
          o.unit = o.unit || String(e[qk] == null ? '' : e[qk]).replace(/^[\s\d.,-]+/, '').trim();
          td.set(k, o);
        });
        const prev = (k) => P.num((Bm || {})[k]) + P.num((Tm || {})[k]);
        const hist = Object.keys(Bm || {}).concat(ordList || Object.keys(Tm || {})).filter((k) => prev(k) > 0);
        const l = pick([...td.keys()], hist, 14);
        const pos = Object.fromEntries(l.map((k, i) => [k, i])); const rank = {};
        l.forEach((k, i) => { const n = k.split('|')[0]; if (!(n in rank)) rank[n] = i; });
        l.sort((a, b) => rank[a.split('|')[0]] - rank[b.split('|')[0]] || pos[a] - pos[b]);
        return l.map((k, i) => {
          const o = td.get(k); const [name, ...sp] = k.split('|'); const c = prev(k) + (o ? o.q : 0);
          return { name, spec: sp.join('|'), showName: i === 0 || l[i - 1].split('|')[0] !== name,
            today: o ? (o.raw.length === 1 ? o.raw[0] : P.n(o.q) + o.unit) : '', cum: c ? P.n(c) + (o ? o.unit : '') : '' };
        });
      };
      return {
        rows, work, sumToday, sumCum,
        equip: items(d.equip, 'today', T.equip, base.equip, ord.equip),
        mats: items(d.mats, 'qty', T.mats, base.mats, ord.mats),
        prevTrades: histW.filter((k) => !today.has(k)).map((k) => ({ k, cum: prevW(k) })),
      };
    },

    render(doc, ctx) {
      const d = doc.data || {}; const site = ctx.site || {};
      const pl = this.plan(doc, ctx);
      let rows = '';
      for (let i = 0; i < 26; i++) {
        const r = pl.rows[i];
        rows += `<tr class="rw">${r ? `<td class="c">${P.t(r.trade)}</td><td class="r">${P.n(r.count)}</td><td class="r">${P.n(r.cum)}</td>` : '<td></td><td></td><td></td>'}<td colspan="9" class="c">${P.t(pl.work[i])}</td></tr>`;
      }
      const totRow = `<tr class="rh"><td class="c b">계</td><td class="r b">${P.n(pl.sumToday)}</td><td class="r b">${P.n(pl.sumCum)}</td><td colspan="9" class="c">${P.t(pl.work[26])}</td></tr>`;
      let low = '';
      for (let i = 0; i < 14; i++) {
        const e = pl.equip[i], m = pl.mats[i];
        low += `<tr class="rw">${i === 0 ? `<td colspan="3" rowspan="14" class="note">${P.lines(d.note)}</td>` : ''}
          <td class="c">${e && e.showName ? P.t(e.name) : ''}</td><td class="c">${e ? P.t(e.spec) : ''}</td><td class="r">${e ? P.t(e.today) : ''}</td><td class="r">${e ? P.t(e.cum) : ''}</td>
          <td colspan="2" class="c">${m && m.showName ? P.t(m.name) : ''}</td><td class="c">${m ? P.t(m.spec) : ''}</td><td class="r">${m ? P.t(m.today) : ''}</td><td class="r">${m ? P.t(m.cum) : ''}</td></tr>`;
      }
      const html = `
        <div class="daily-title">${P.sp('작업일보').replace(/ /g, '&nbsp;&nbsp;')}</div>
        <table class="f daily">${P.cols(Array(12).fill(100 / 12))}
          <tr class="r2"><td colspan="12" class="l">계약공사명 : ${P.t(P.siteProject(site))}</td></tr>
          <tr class="r2"><td class="c">작성자</td><td colspan="2" class="c">${P.t(d.writer)}</td><td class="c">일 자</td>
            <td colspan="3" class="c">${P.date.ko(doc.doc_date)}</td><td class="c">${P.date.wd(doc.doc_date)}</td><td class="c">요일</td>
            <td colspan="2" class="c">날씨</td><td class="c">${P.t(d.weather)}</td></tr>
          <tr class="rh"><td colspan="3" class="c">${P.sp('출력내용')}</td><td colspan="9" rowspan="2" class="c">${P.sp('오늘작업내용')}</td></tr>
          <tr class="rh"><td class="c">직 종</td><td class="c">인 원</td><td class="c">누 계</td></tr>
          ${rows}${totRow}
          <tr class="rh"><td colspan="3" rowspan="2" class="c">${P.sp('특기사항')}</td><td colspan="4" class="c">${P.sp('장비사용현황')}</td><td colspan="5" class="c">${P.sp('자재구매현황')}</td></tr>
          <tr class="rh"><td class="c">장 비 명</td><td class="c">규 격</td><td class="c">금일</td><td class="c">누계</td><td colspan="2" class="c">품 명</td><td class="c">규 격</td><td class="c">입 고</td><td class="c">누계</td></tr>
          ${low}
        </table>`;
      return [P.page(html, 'p-daily')];
    },
  };
})();
