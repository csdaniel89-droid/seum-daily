// 7. 회의록
(function () {
  const { h, F } = UI;

  // 회의내용 한 줄 해석: "1) 제목" → 굵게, "!내용" → 노란 강조, "내용 // 비고" → 비고 칸
  function parse(text) {
    return String(text || '').split('\n').map((raw) => {
      let s = raw.replace(/\s+$/, ''); let note = ''; let hl = false; let bold = false;
      const k = s.indexOf('//'); if (k >= 0) { note = s.slice(k + 2).trim(); s = s.slice(0, k).replace(/\s+$/, ''); }
      if (/^\s*[!！]/.test(s)) { hl = true; s = s.replace(/^\s*[!！]\s*/, ''); }
      if (/^\s*(\d+[).]|[가-하][).]|#)/.test(s)) { bold = true; s = s.replace(/^\s*#\s*/, ''); }
      return { s, note, hl, bold };
    });
  }

  FORMS.meeting = {
    type: 'meeting', name: '회의록', icon: '📝', freq: '회의 때', oncePerDay: false,
    desc: '참석자·회의명·회의내용',

    blank(ctx) {
      const info = ctx.site.info || {};
      return { writer: info.writer || info.agentName || '', from: '10:00', to: '11:00', place: '현장사무소', people: [{ org: APP_CONFIG.COMPANY, pos: '소장', name: info.agentName || '' }], subject: '', samples: '', body: '' };
    },
    title(doc) { return (doc.data || {}).subject || '(제목 없음)'; },

    editor(doc, ctx) {
      const d = doc.data;
      return h('div', null,
        F.datalist('dl-org2', [APP_CONFIG.COMPANY, '건축주', '설계사무소', '감리단'].concat(ctx.history.org || [])),
        F.section('회의 개요', [
          F.text(d, 'writer', '작성자'),
          F.row(F.text(d, 'from', '시작', { type: 'time' }), F.text(d, 'to', '종료', { type: 'time' })),
          F.text(d, 'place', '회의장소'),
        ]),
        F.section('회의 참석자 (최대 10명)', [
          F.table(d, 'people', '', [
            { key: 'org', label: '소속', list: 'dl-org2' }, { key: 'pos', label: '직위', flex: '0 0 64px' },
            { key: 'name', label: '성명', flex: '0 0 76px' }, { key: 'note', label: '비고', flex: '0 0 56px' },
          ], { max: 10, addText: '참석자 추가' }),
        ]),
        F.section('회의명 / 샘플', [F.text(d, 'subject', '회의명/제목'), F.text(d, 'samples', '샘플 목록')]),
        F.section('회의 내용', [
          F.area(d, 'body', '', { rows: 12, placeholder: '1) 옹벽\n옹벽 높이 레벨 확인 및 담장 마감 협의\n협의된 내용은 도면 작성후 최종 협의 // 비고\n!금일 회의 내용은 도면으로 작성 후 건축주 제출' }),
          h('div', { class: 'hint' }, '• "1)" "2)" 로 시작하는 줄은 굵게  • 맨 앞에 ! 를 붙이면 노란색 강조  • 줄 끝에 "// 내용" 을 쓰면 비고 칸에 들어갑니다'),
        ]),
      );
    },
    history(docs) { return { org: docs.flatMap((x) => ((x.data || {}).people || []).map((p) => p.org)).filter(Boolean) }; },

    render(doc, ctx) {
      const d = doc.data || {}; const site = ctx.site || {};
      const dt = P.date.parse(doc.doc_date);
      const two = (v) => String(v).padStart(2, '0');
      const tm = (s) => { const [a, b] = String(s || '').split(':'); return a ? `${two(a)}시${two(b || 0)}분` : ''; };
      const when = `${dt.getFullYear()}년${two(dt.getMonth() + 1)}월${two(dt.getDate())}일 ${tm(d.from)}${d.to ? '~' + tm(d.to) : ''}`;
      const ppl = (d.people || []).filter((p) => p.org || p.name);
      const lines = parse(d.body);
      while (lines.length && !lines[lines.length - 1].s && !lines[lines.length - 1].note) lines.pop();
      const FIRST = 19, NEXT = 34;
      const row = (l) => `<tr class="mr${l && l.hl ? ' hl' : ''}"><td colspan="7" class="l${l && l.bold ? ' b' : ''}">${l ? P.t(l.s) : ''}</td><td class="c sm">${l ? P.t(l.note) : ''}</td></tr>`;
      const cols = P.cols(P.pct([12.8, 7.8, 10.8, 8.4, 8.6, 7.8, 10.8, 8.4]));
      let pr = '';
      for (let i = 0; i < 5; i++) {
        const a = ppl[i] || {}, b = ppl[i + 5] || {};
        pr += `<tr class="mp"><td class="c">${P.t(a.org)}</td><td class="c">${P.t(a.pos)}</td><td class="c">${P.t(a.name)}</td><td class="c sm">${P.t(a.note)}</td><td class="c">${P.t(b.org)}</td><td class="c">${P.t(b.pos)}</td><td class="c">${P.t(b.name)}</td><td class="c sm">${P.t(b.note)}</td></tr>`;
      }
      let body = '';
      for (let i = 0; i < FIRST; i++) body += row(lines[i]);
      const pages = [];
      pages.push(P.page(`<table class="t mt">${cols}
        <tr class="m1"><td colspan="8" class="c mtitle">회&nbsp;&nbsp;&nbsp;&nbsp;의&nbsp;&nbsp;&nbsp;&nbsp;록<img class="mlogo" src="img/logo.png" alt=""></td></tr>
        <tr class="m2"><td class="c">계약공사명</td><td colspan="3" class="c sm">${P.t(P.siteProject(site))}</td><td class="c">작 성 자</td><td colspan="3" class="c">${P.t(d.writer)}</td></tr>
        <tr class="m2"><td class="c">회의일시</td><td colspan="3" class="c sm">${when}</td><td class="c">회의장소</td><td colspan="3" class="c">${P.t(d.place)}</td></tr>
        <tr class="m2"><td colspan="8" class="c">회의참석자</td></tr>
        <tr class="m2"><td class="c">소&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;속</td><td class="c">직&nbsp;&nbsp;위</td><td class="c">성&nbsp;&nbsp;명</td><td class="c">비고</td><td class="c">소 속</td><td class="c">직 위</td><td class="c">성 명</td><td class="c">비고</td></tr>
        ${pr}
        <tr class="m3"><td class="c">회의명/제목</td><td colspan="7" class="c b">${P.t(d.subject)}</td></tr>
        <tr class="m3"><td class="c">샘플 목록</td><td colspan="7" class="c">${P.t(d.samples)}</td></tr>
        <tr class="mr"><td colspan="7" class="c">회&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;의&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;내&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;용</td><td class="c">비고</td></tr>
        ${body}</table><div class="foot-mid">세 움 종 합 건 설 (주)</div>`, 'p-meeting'));
      for (let s = FIRST; s < lines.length; s += NEXT) {
        let b = '';
        for (let i = 0; i < NEXT; i++) b += row(lines[s + i]);
        pages.push(P.page(`<table class="t mt">${cols}
          <tr class="m2"><td colspan="8" class="c">회의 내용 (계속) — ${P.t(d.subject)}</td></tr>
          <tr class="mr"><td colspan="7" class="c">회&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;의&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;내&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;용</td><td class="c">비고</td></tr>${b}</table>
          <div class="foot-mid">세 움 종 합 건 설 (주)</div>`, 'p-meeting'));
      }
      return pages;
    },
  };
})();
