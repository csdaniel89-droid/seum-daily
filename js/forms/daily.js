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
      const upd = () => { sum.textContent = (d.workers || []).reduce((a, w) => a + P.num(w.count), 0) + '명'; };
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
          F.table(d, 'workers', '', [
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

    render(doc, ctx) {
      const d = doc.data || {}; const site = ctx.site || {}; const info = site.info || {};
      const T = ctx.totals || { workers: {}, equip: {}, mats: {} };
      const base = info.base || {};
      const cum = (map, bmap, key, today) => P.num((bmap || {})[key]) + P.num((map || {})[key]) + P.num(today);
      const workers = (d.workers || []).filter((w) => w.trade || w.count || w.work);
      const works = slots(d).rows;
      const equip = (d.equip || []).filter((e) => e.name);
      const mats = (d.mats || []).filter((m) => m.name);
      let sumToday = 0, sumCum = 0;
      const wRow = (i) => {
        const w = workers[i];
        if (!w) return '<td></td><td></td><td></td>';
        const c = cum(T.workers, base.workers, (w.trade || '').trim(), w.count);
        sumToday += P.num(w.count); sumCum += c;
        return `<td class="c">${P.t(w.trade)}</td><td class="r">${P.n(w.count)}</td><td class="r">${w.trade ? P.n(c) : ''}</td>`;
      };
      let rows = '';
      for (let i = 0; i < 26; i++) rows += `<tr class="rw">${wRow(i)}<td colspan="9" class="c">${P.t(works[i])}</td></tr>`;
      const totRow = `<tr class="rh"><td class="c b">계</td><td class="r b">${P.n(sumToday)}</td><td class="r b">${P.n(sumCum)}</td><td colspan="9" class="c">${P.t(works[26])}</td></tr>`;
      let low = '';
      for (let i = 0; i < 14; i++) {
        const e = equip[i], m = mats[i];
        const ek = e ? e.name.trim() + '|' + (e.spec || '').trim() : '';
        const mk = m ? m.name.trim() + '|' + (m.spec || '').trim() : '';
        low += `<tr class="rw">${i === 0 ? `<td colspan="3" rowspan="14" class="note">${P.lines(d.note)}</td>` : ''}
          <td class="c">${e ? P.t(e.name) : ''}</td><td class="c">${e ? P.t(e.spec) : ''}</td><td class="r">${e ? P.n(e.today) : ''}</td><td class="r">${e ? P.n(cum(T.equip, base.equip, ek, e.today)) : ''}</td>
          <td colspan="2" class="c">${m ? P.t(m.name) : ''}</td><td class="c">${m ? P.t(m.spec) : ''}</td><td class="r">${m ? P.n(m.qty) : ''}</td><td class="r">${m ? P.n(cum(T.mats, base.mats, mk, m.qty)) : ''}</td></tr>`;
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
