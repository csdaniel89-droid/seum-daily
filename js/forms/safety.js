// 2. 안전관리업무일지 (안전점검일지)
(function () {
  const { h, F, toast } = UI;
  const CHECKS = ['근로자 보호구착용 상태', '시설물 안전점검', '주변 정리정돈 상태', '장비 신호수배치'];

  function calc(d, info) {
    const total = (d.workers || []).reduce((a, w) => a + P.num(w.count), 0);
    const staffAuto = (d.workers || []).filter((w) => /관리|직원/.test(w.trade || '')).reduce((a, w) => a + P.num(w.count), 0);
    const c = d.counts || {};
    const staff = c.staff !== '' && c.staff != null ? P.num(c.staff) : staffAuto;
    const nw = P.num(c.new);
    const existing = c.existing !== '' && c.existing != null ? P.num(c.existing) : Math.max(0, total - staff - nw);
    const hpd = P.num(info.hoursPerDay) || 8;
    return { total, staff, nw, existing, bp: P.num(c.bp), etc: P.num(c.etc), todayHours: total * hpd };
  }

  FORMS.safety = {
    type: 'safety', name: '안전관리업무일지', short: '안전점검일지', icon: '🦺', freq: '매일', oncePerDay: true, needsTotals: true,
    desc: '사진 3장·주요작업·근로자수·무재해시간·결재',

    blank(ctx) {
      return {
        weather: '맑음', progress: '', photos: { prev: '', tbm: '', site: '' }, works: [], actions: ['안전보호구 착용'],
        workers: [], counts: { new: '', existing: '', bp: '', staff: '', etc: '' }, dis: {},
        checks: CHECKS.map((item) => ({ item, status: '이상없음', action: '', confirm: '' })),
        special: '', instruct: [], sign: { safety: '', agent: '' },
      };
    },
    fromPrev(p, ctx) {
      const d = this.blank(ctx);
      ['works', 'actions', 'instruct'].forEach((k) => (d[k] = (p[k] || []).slice()));
      d.progress = p.progress || '';
      d.workers = (p.workers || []).map((w) => ({ trade: w.trade, count: w.count }));
      d.checks = (p.checks || d.checks).map((c) => ({ item: c.item, status: c.status, action: c.action, confirm: c.confirm }));
      return d;
    },
    title(doc) {
      const d = doc.data || {};
      return `${(d.works || []).filter(Boolean)[0] || ''} · ${calc(d, {}).total}명`;
    },
    beforeSave(doc, ctx) { doc.data.todayHours = calc(doc.data, ctx.site.info || {}).todayHours; },

    editor(doc, ctx) {
      const d = doc.data; const info = ctx.site.info || {};
      if (!d.photos) d.photos = {}; if (!d.counts) d.counts = {}; if (!d.dis) d.dis = {}; if (!d.sign) d.sign = {};
      const trades = info.trades && info.trades.length ? info.trades : DEFAULT_TRADES;
      const auto = h('div', { class: 'hint' });
      const updAuto = () => { const c = calc(d, info); auto.textContent = `총 ${c.total}명 · 비워두면 자동: 직원 ${c.staff}명, 기존근로자 ${c.existing}명 · 금일 ${c.todayHours}시간`; };
      updAuto();
      const worksBox = h('div'); const workersBox = h('div');
      const drawWorks = () => { worksBox.innerHTML = ''; worksBox.append(F.lines(d, 'works', '금일 주요 작업', { max: 5, rows: 4 }), F.lines(d, 'actions', '점검 및 조치사항', { max: 5, rows: 3 })); };
      const drawWorkers = () => {
        workersBox.innerHTML = '';
        workersBox.append(F.table(d, 'workers', '', [{ key: 'trade', label: '직종', list: 'dl-trades' }, { key: 'count', label: '인원', type: 'step' }],
          { max: 8, addText: '직종 추가', quick: trades, onChange: updAuto }));
      };
      drawWorks(); drawWorkers();
      const fromDaily = async () => {
        const daily = await ctx.sameDay('daily');
        if (!daily) { toast('같은 날짜의 작업일보가 없습니다'); return; }
        const dd = daily.data || {};
        d.works = (dd.works || []).filter(Boolean).slice(0, 5);
        d.workers = (dd.workers || []).filter((w) => w.trade).map((w) => ({ trade: w.trade, count: w.count })).slice(0, 8);
        if (dd.weather) d.weather = dd.weather;
        drawWorks(); drawWorkers(); updAuto(); F.changed();
        toast('작업일보 내용을 가져왔습니다' + ((dd.workers || []).length > 8 ? ' (직종은 8칸까지만)' : ''));
      };
      const tbmPhoto = async () => {
        const list = await ctx.sameDayList('tbm');
        const src = list.map((t) => (t.data.photos || []).find(Boolean)).find(Boolean);
        if (!src) { toast('같은 날짜 TBM에 사진이 없습니다'); return; }
        d.photos.tbm = src; F.changed(); ctx.rerender();
      };
      return h('div', null,
        F.datalist('dl-trades', trades),
        h('div', { class: 'card-actions' }, h('button', { class: 'btn', onclick: fromDaily }, '⤵ 같은 날 작업일보에서 가져오기')),
        F.section('기본', [
          F.chips(d, 'weather', '날씨', WEATHER, { custom: true }),
          F.text(d, 'progress', '공정률 (%)', { inputmode: 'decimal', placeholder: '0' }),
        ]),
        F.section('사진 (3장)', [
          h('div', { class: 'photo-grid' },
            F.photo(d.photos, 'prev', '전일 안전 점검'),
            F.photo(d.photos, 'tbm', '금일 오전 TBM', { extra: h('button', { type: 'button', class: 'btn sm', onclick: tbmPhoto }, 'TBM 사진 쓰기') }),
            F.photo(d.photos, 'site', '현장 대표 전경')),
        ]),
        F.section('금일 주요 작업 / 점검 및 조치사항', [worksBox]),
        F.section('근로자 수 (공종별 인원)', [
          workersBox,
          h('div', { class: 'frow wrap' },
            F.text(d.counts, 'new', '신규자', { inputmode: 'numeric', onInput: updAuto }),
            F.text(d.counts, 'existing', '기존근로자', { inputmode: 'numeric', placeholder: '자동', onInput: updAuto }),
            F.text(d.counts, 'bp', '고혈압', { inputmode: 'numeric' }),
            F.text(d.counts, 'staff', '직원', { inputmode: 'numeric', placeholder: '자동', onInput: updAuto }),
            F.text(d.counts, 'etc', '기타', { inputmode: 'numeric' })),
          auto,
        ]),
        F.section('재해 현황 (발생 시에만)', [
          h('div', { class: 'frow wrap' },
            F.text(d.dis, 'name', '성명'), F.text(d.dis, 'sex', '성별'), F.text(d.dis, 'age', '연령'),
            F.text(d.dis, 'trade', '직종'), F.text(d.dis, 'etc', '기타'), F.text(d.dis, 'type', '재해형태')),
          F.area(d.dis, 'summary', '재해 발생 개요', { rows: 2 }),
          h('div', { class: 'frow wrap' },
            F.text(d.dis, 'part', '재해부위'), F.text(d.dis, 'hospital', '치료병원'),
            F.text(d.dis, 'today', '금일재해자수'), F.text(d.dis, 'month', '월 재해자수'), F.text(d.dis, 'total', '누계')),
        ], { open: !!(d.dis && d.dis.name) }),
        F.section('안전 점검', [
          F.table(d, 'checks', '', [
            { key: 'item', label: '점검내용' }, { key: 'status', label: '이상유무', flex: '0 0 90px' },
            { key: 'action', label: '이상에 대한 조치' }, { key: 'confirm', label: '확인', flex: '0 0 64px' },
          ], { max: 5, addText: '점검 추가', wrapFirst: true }),
        ]),
        F.section('특기사항 / 지시사항', [
          F.area(d, 'special', '특기사항', { rows: 3 }),
          F.lines(d, 'instruct', '지시사항', { max: 3, rows: 3 }),
        ], { open: !!(d.special || (d.instruct || []).length) }),
        F.section('결재 (서명)', [
          h('div', { class: 'sign-grid' },
            F.sign(d.sign, 'safety', '안전관리자', { savedKey: 'safety', name: info.safetyName }),
            F.sign(d.sign, 'agent', '현장대리인', { savedKey: 'agent', name: info.agentName })),
        ]),
      );
    },

    render(doc, ctx) {
      const d = doc.data || {}; const site = ctx.site || {}; const info = site.info || {};
      const T = ctx.totals || {}; const c = calc(d, info);
      const ph = d.photos || {}; const sg = d.sign || {}; const ds = d.dis || {};
      const target = P.num(info.safetyTarget);
      const prev = P.num((info.base || {}).safetyHours) + P.num(T.safetyHours);
      const today = c.todayHours; const sum = prev + today;
      const ratio = target ? ((sum / target) * 100).toFixed(2) + '%' : '';
      const W = (d.workers || []).filter((w) => w.trade || w.count);
      const wk = (i) => (W[i] ? [P.t(W[i].trade), P.n(W[i].count) ? P.n(W[i].count) + '명' : ''] : ['', '']);
      const works = d.works || [], acts = d.actions || [], checks = d.checks || [], ins = d.instruct || [];
      const cnt = (v) => `${v || 0}명`;
      const side = [['신규자', cnt(c.nw)], ['기존근로자', cnt(c.existing)], ['고혈압', cnt(c.bp)], ['직원', cnt(c.staff)]];
      const nameSig = (name, src) => `<div class="signcell"><span class="nm">${P.sp(name || '')}</span>${P.sig(src)}</div>`;
      const w = P.pct([8.4, 8.4, 6.1, 5.1, 6.5, 8.4, 8.0, 5.6, 6.6, 6.8, 8.4, 8.4, 6.0, 8.4, 8.8]);
      let r = '';
      // 1~3행 머리
      r += `<tr class="s1"><td colspan="8" class="title nob-b">안 전 관 리 업 무 일 지</td><td rowspan="3" class="c vert">결<br><br>재</td><td colspan="3" class="c b">안전관리자</td><td colspan="3" class="c b">현장대리인</td></tr>`;
      r += `<tr class="s2"><td colspan="8" class="l nob-tb">현장명 : ${P.t(P.siteProject(site))}</td><td colspan="3" rowspan="2" class="c">${nameSig(info.safetyName, sg.safety)}</td><td colspan="3" rowspan="2" class="c">${nameSig(info.agentName, sg.agent)}</td></tr>`;
      r += `<tr class="s3"><td colspan="2" class="c nob-t nob-r">${P.date.us(doc.doc_date)}</td><td class="c nob">${P.date.wd(doc.doc_date)}</td><td class="c nob">요일</td><td colspan="2" class="c nob">날씨: ${P.t(d.weather)}</td><td class="c nob">공정률:</td><td class="c nob-t nob-l">${P.n(d.progress) || 0}%</td></tr>`;
      r += `<tr class="rh"><td colspan="5" class="c">전일 안전 점검</td><td colspan="5" class="c">금일 오전 TBM</td><td colspan="5" class="c">현장 대표 전경</td></tr>`;
      r += `<tr class="sp"><td colspan="5" class="ph"><div class="phd">${P.photo(ph.prev)}</div></td><td colspan="5" class="ph"><div class="phd">${P.photo(ph.tbm)}</div></td><td colspan="5" class="ph"><div class="phd">${P.photo(ph.site)}</div></td></tr>`;
      r += `<tr class="rw"><td colspan="7" class="c">${P.sp('금일주요작업')}</td><td colspan="8" class="c">점검 및 조치사항</td></tr>`;
      for (let i = 0; i < 5; i++) r += `<tr class="rw"><td colspan="7" class="l">${P.t(works[i])}</td><td colspan="8" class="l">${P.t(acts[i])}</td></tr>`;
      r += `<tr class="rw"><td colspan="9" class="c">근 로 자 수 (공 종 별 인 원 현 황)</td><td colspan="6" class="c">무 재 해 시 간ㆍ일</td></tr>`;
      const right = [
        `<td colspan="3" class="c">무재해 목표시간</td><td colspan="3" class="c">${target ? target + '시간' : ''}</td>`,
        `<td colspan="3" class="c">무재해 목표배수</td><td colspan="3" class="c">${ratio}</td>`,
        `<td rowspan="3" class="c vert sm">무재해<br>달성<br>시간</td><td colspan="2" class="c">전일누계</td><td colspan="3" class="c">${P.n(prev) || 0}시간</td>`,
        `<td colspan="2" class="c">금일합계</td><td colspan="3" class="c">${P.n(today) || 0}시간</td>`,
        `<td colspan="2" class="c">총합계</td><td colspan="3" class="c">${P.n(sum) || 0}시간</td>`,
      ];
      for (let i = 0; i < 4; i++) {
        const a = wk(i), b = wk(i + 4);
        r += `<tr class="rw"><td colspan="2" class="c">${a[0]}</td><td class="c">${a[1]}</td><td colspan="2" class="c">${b[0]}</td><td class="c">${b[1]}</td><td colspan="2" class="c">${side[i][0]}</td><td class="c">${side[i][1]}</td>${right[i]}</tr>`;
      }
      r += `<tr class="rw"><td colspan="6" class="c">총 ${c.total} 명</td><td colspan="2" class="c">기타</td><td class="c">${cnt(c.etc)}</td>${right[4]}</tr>`;
      r += `<tr class="rw"><td rowspan="6" class="c vert">재<br>해<br>현<br>황</td><td class="c">성명</td><td class="c">성별</td><td class="c">연령</td><td class="c">직종</td><td class="c">기타</td><td colspan="2" class="c">재해형태</td><td colspan="4" class="c">재 해 발 생 개 요</td><td colspan="3"></td></tr>`;
      r += `<tr class="rw"><td class="c">${P.t(ds.name)}</td><td class="c">${P.t(ds.sex)}</td><td class="c">${P.t(ds.age)}</td><td class="c">${P.t(ds.trade)}</td><td class="c">${P.t(ds.etc)}</td><td colspan="2" class="c">${P.t(ds.type)}</td><td colspan="7" rowspan="2" class="l wrap">${P.lines(ds.summary)}</td></tr>`;
      r += `<tr class="rw"><td></td><td></td><td></td><td></td><td></td><td colspan="2"></td></tr>`;
      r += `<tr class="rw"><td colspan="3" class="c">재해부위</td><td colspan="2" class="c">치료병원</td><td colspan="2" class="c">금일재해자수</td><td colspan="4" class="c">월 재 해 자 수</td><td colspan="3" class="c">누&nbsp;&nbsp;&nbsp;&nbsp;계</td></tr>`;
      r += `<tr class="rw"><td colspan="3" rowspan="2" class="c">${P.t(ds.part)}</td><td colspan="2" rowspan="2" class="c">${P.t(ds.hospital)}</td><td colspan="2" rowspan="2" class="c">${P.t(ds.today)}</td><td colspan="4" rowspan="2" class="c">${P.t(ds.month)}</td><td colspan="3" rowspan="2" class="c">${P.t(ds.total)}</td></tr><tr class="rw"></tr>`;
      r += `<tr class="rw"><td colspan="15" class="c">안&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;전&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;점&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;검</td></tr>`;
      r += `<tr class="rw"><td colspan="2" class="c">점검내용</td><td></td><td colspan="3" class="c">이상 유무</td><td colspan="6" class="c">이상에 대한 조치</td><td colspan="3" class="c">확&nbsp;&nbsp;인</td></tr>`;
      for (let i = 0; i < 5; i++) {
        const k = checks[i] || {};
        r += `<tr class="rw"><td colspan="2" class="l ckit">${P.t(k.item)}</td><td></td><td colspan="3" class="c">${P.t(k.status)}</td><td colspan="6" class="l">${P.t(k.action)}</td><td colspan="3" class="c">${P.t(k.confirm)}</td></tr>`;
      }
      r += `<tr class="rw"><td colspan="6" class="c">특 기 사 항</td><td colspan="9" class="c">지&nbsp;&nbsp;&nbsp;시&nbsp;&nbsp;&nbsp;사&nbsp;&nbsp;&nbsp;항</td></tr>`;
      r += `<tr class="rw"><td colspan="6" rowspan="3" class="l wrap top">${P.lines(d.special)}</td><td colspan="9" class="l">${P.t(ins[0])}</td></tr>`;
      r += `<tr class="rw"><td colspan="9" class="l">${P.t(ins[1])}</td></tr><tr class="rw"><td colspan="9" class="l">${P.t(ins[2])}</td></tr>`;
      const html = `<table class="f safety">${P.cols(w)}${r}</table><div class="foot-co">${P.esc(APP_CONFIG.COMPANY_FULL)}</div>`;
      return [P.page(html, 'p-safety')];
    },
    calc,
  };
})();
