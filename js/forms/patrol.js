// 3. 작업장순회점검일지
(function () {
  const { h, F, toast } = UI;
  const CATS = [
    { name: '개인 보호구', items: [['p1', '개인보호구 착용 여부', '(안전모,안전화,안전대 등)']] },
    { name: '감전 재해 예방', items: [
      ['e1', '분전반 관리상태', '(우수침투방지,누전차단기작동,시건장치,접지 등)'],
      ['e2', '가반식 접지 기계,기구 관리상태', '(투광등,양수기,바이브레터,그라인더,절단기 등)'],
      ['e3', '교류아크용접기 관리상태', '(외함접지,충전부절연,보호구착용 등)'],
      ['e4', '이동전선의 피복손상 및 유지 관리상태', '']] },
    { name: '추락 재해 예방', items: [
      ['f1', '추락방지 시설 설치 및 관리상태', '(안전난간,개구부덮개,추락방지망 등)'],
      ['f2', '작업발판 설치 및 관리상태', '(안전난간,고정,발판폭,발판재료 등)']] },
    { name: '비계류', items: [
      ['s1', '외부비계 설치 및 관리상태', '(밑받침목,밑둥잡이,벽이음간격,최상부흔들림 등)'],
      ['s2', '이동식비계 설치 및 관리상태', '(안전난간,승강설비,전도방지,유동방지 등)']] },
    { name: '건설 기계', items: [
      ['m1', '양중장비(이동식 크레인, 승강기 등)', '(안전장치,와이어로프,전담신호수,매달기적정 등)'],
      ['m2', '굴삭기', '(접근금지,전담신호수,주용도외사용금지 등)']] },
    { name: '토공사', items: [
      ['t1', '굴착구배 준수 여부', '(습지1:1~1.5,건지1:0.5~1:1,풍화암1:0.8 등)'],
      ['t2', 'Sliding, 낙석에 대한 안전성 여부', ''],
      ['t3', '굴착사면 붕괴 예방', '(법면보양,선단부하중증가억제,선단부가배수로 등)']] },
    { name: '콘크리트 공사', items: [
      ['c1', '거푸집지보공 조립간격 준수 여부', ''],
      ['c2', '지보공 조립, 해체시 추락, 낙하방지 조치 여부', ''],
      ['c3', '콘크리트타설시 단부추락, 낙하방지 조치 여부', '']] },
    { name: '기 타', items: [
      ['x1', '위험물(인화성 물질등)관리 상태', ''],
      ['x2', '위험, 주의, 경고등 표지판 설치 상태', ''],
      ['x3', '자재의 정리정돈 및 안전통로 확보 상태', '']] },
  ];
  const ALL = CATS.flatMap((c) => c.items.map((i) => i[0]));
  const RES = ['양호', '보통', '불량'];

  FORMS.patrol = {
    type: 'patrol', name: '작업장순회점검일지', short: '작업장순회일지', icon: '🚶', freq: '매일', oncePerDay: true,
    desc: '17개 항목 양호·보통·불량 체크',
    CATS,

    blank() { return { weather: '맑음', progress: '', res: {}, improve: {}, remark: {}, special: [], sign: {} }; },
    fromPrev(p) {
      return { weather: '맑음', progress: p.progress || '', res: Object.assign({}, p.res), improve: Object.assign({}, p.improve), remark: Object.assign({}, p.remark), special: (p.special || []).slice(), sign: {} };
    },
    async onNew(doc, ctx) {
      const s = await ctx.sameDay('safety');
      if (s && s.data) { doc.data.weather = s.data.weather || doc.data.weather; doc.data.progress = s.data.progress || doc.data.progress; }
    },
    title(doc) {
      const r = (doc.data || {}).res || {};
      const n = (v) => ALL.filter((k) => r[k] === v).length;
      return `양호 ${n('양호')} · 보통 ${n('보통')} · 불량 ${n('불량')}`;
    },

    editor(doc, ctx) {
      const d = doc.data; const info = ctx.site.info || {};
      ['res', 'improve', 'remark', 'sign'].forEach((k) => { if (!d[k]) d[k] = {}; });
      const list = h('div', { class: 'checklist' });
      const draw = () => {
        list.innerHTML = '';
        CATS.forEach((cat) => {
          list.appendChild(h('div', { class: 'cat' }, cat.name));
          cat.items.forEach(([k, main, sub]) => {
            const seg = h('div', { class: 'seg' }, RES.map((v) => h('button', {
              type: 'button', class: 'segb ' + (d.res[k] === v ? 'on v' + RES.indexOf(v) : ''),
              onclick: () => { d.res[k] = d.res[k] === v ? '' : v; F.changed(); draw(); },
            }, v)));
            const more = (d.improve[k] || d.remark[k] || d.res[k] === '불량');
            list.appendChild(h('div', { class: 'ck' },
              h('div', { class: 'ck-t' }, h('b', null, main), sub ? h('small', null, sub) : null),
              seg,
              more ? h('div', { class: 'frow' }, F.text(d.improve, k, '개선요망사항'), F.text(d.remark, k, '비고')) :
                h('button', { type: 'button', class: 'linkbtn', onclick: () => { d.improve[k] = d.improve[k] || ' '; draw(); } }, '+ 개선요망/비고 적기')));
          });
        });
      };
      draw();
      const setAll = (v) => { ALL.forEach((k) => { if (!d.res[k] || v === '') d.res[k] = v; }); F.changed(); draw(); };
      return h('div', null,
        F.section('기본', [
          F.chips(d, 'weather', '날씨', WEATHER, { custom: true }),
          F.text(d, 'progress', '공정률 (%)', { inputmode: 'decimal', placeholder: '0' }),
          h('div', { class: 'hint' }, '새로 만들 때 같은 날 안전관리업무일지의 날씨·공정률을 자동으로 가져옵니다'),
        ]),
        F.section('점검 항목', [
          h('div', { class: 'card-actions' },
            h('button', { type: 'button', class: 'btn sm', onclick: () => setAll('양호') }, '빈 칸 모두 양호'),
            h('button', { type: 'button', class: 'btn sm', onclick: () => setAll('') }, '모두 비우기')),
          h('div', { class: 'hint' }, '해당 없는 항목은 비워 두세요. 같은 버튼을 다시 누르면 취소됩니다.'),
          list,
        ]),
        F.section('특기사항 (행사, 교육, 외부 점검 등)', [F.lines(d, 'special', '', { max: 3, rows: 3 })]),
        F.section('결재 (서명)', [
          h('div', { class: 'sign-grid four' },
            F.sign(d.sign, 'staff', '담당', { compact: true, savedKey: 'staff', name: info.staffName }),
            F.sign(d.sign, 'chief', '소장', { compact: true, savedKey: 'agent', name: info.agentName }),
            F.sign(d.sign, 'director', '이사', { compact: true }),
            F.sign(d.sign, 'ceo', '대표', { compact: true })),
          h('div', { class: 'sign-grid' },
            F.sign(d.sign, 'safety', '안전관리자', { savedKey: 'safety', name: info.safetyName }),
            F.sign(d.sign, 'agent', '현장대리인', { savedKey: 'agent', name: info.agentName })),
          h('div', { class: 'hint' }, '이사·대표 칸은 본사에서 열어 서명할 수 있습니다'),
        ]),
      );
    },

    render(doc, ctx) {
      const d = doc.data || {}; const site = ctx.site || {}; const info = site.info || {};
      const res = d.res || {}, imp = d.improve || {}, rem = d.remark || {}, sg = d.sign || {};
      const w = P.pct([7.2, 11.3, 6.8, 4.6, 7.1, 5.5, 5.2, 7.5, 7.3, 6.8, 4.6, 5.8, 7.3, 5.0, 5.1]);
      const mk = (k, v) => (res[k] === v ? '√' : '');
      const nameSig = (name, src) => `<div class="signcell"><span class="nm">${P.sp(name || '')}</span>${P.sig(src)}</div>`;
      let r = '';
      r += `<tr class="p1"><td colspan="15" class="c title2">작 업 장 순 회 점 검 일 지</td></tr>`;
      r += `<tr class="p1"><td colspan="15" class="c title3">현장명 : ${P.t(P.siteProject(site))}</td></tr>`;
      r += `<tr class="p3"><td rowspan="3" class="c b">결 재</td><td class="c b">담당</td><td colspan="2" class="c b">소장</td><td colspan="2" class="c b">이사</td><td colspan="2" class="c b">대표</td><td rowspan="3" class="c b">결&nbsp;&nbsp;&nbsp;재</td><td colspan="3" class="c b">안전관리자</td><td colspan="3" class="c b">현장대리인</td></tr>`;
      r += `<tr class="p3"><td rowspan="2" class="c">${P.sig(sg.staff)}</td><td colspan="2" rowspan="2" class="c">${P.sig(sg.chief)}</td><td colspan="2" rowspan="2" class="c">${P.sig(sg.director)}</td><td colspan="2" rowspan="2" class="c">${P.sig(sg.ceo)}</td><td colspan="3" rowspan="2" class="c">${nameSig(info.safetyName, sg.safety)}</td><td colspan="3" rowspan="2" class="c">${nameSig(info.agentName, sg.agent)}</td></tr><tr class="p3"></tr>`;
      r += `<tr class="p6"><td colspan="4" class="c">${P.date.us(doc.doc_date)}</td><td class="c">${P.date.wd(doc.doc_date)}</td><td class="c">요일</td><td colspan="2" class="c">날씨: ${P.t(d.weather)}</td><td class="c">공정률:</td><td class="c">${P.n(d.progress) || 0}%</td><td colspan="5" class="nob-r"></td></tr>`;
      r += `<tr class="p7"><td rowspan="2" class="c b">구 분</td><td colspan="6" rowspan="2" class="c b">점 검 항 목</td><td colspan="3" class="c b">점 검 결 과</td><td colspan="3" rowspan="2" class="c b">개선요망 사항</td><td colspan="2" rowspan="2" class="c b">비 고</td></tr>`;
      r += `<tr class="p7"><td class="c xs">양호</td><td class="c xs">보통</td><td class="c xs">불량</td></tr>`;
      CATS.forEach((cat) => {
        const span = cat.items.reduce((a, it) => a + (it[2] ? 2 : 1), 0);
        cat.items.forEach((it, idx) => {
          const [k, main, sub] = it;
          const catCell = idx === 0 ? `<td rowspan="${span}" class="c b catc">${P.t(cat.name)}</td>` : '';
          const rs = sub ? ' rowspan="2"' : '';
          const resCells = `<td${rs} class="c pk">${mk(k, '양호')}</td><td${rs} class="c pk">${mk(k, '보통')}</td><td${rs} class="c pk">${mk(k, '불량')}</td><td colspan="3"${rs} class="l sm wrap">${P.t((imp[k] || '').trim())}</td><td colspan="2"${rs} class="l sm wrap">${P.t((rem[k] || '').trim())}</td>`;
          if (sub) {
            r += `<tr class="pi">${catCell}<td colspan="6" class="l b nob-b">○ ${P.t(main)}</td>${resCells}</tr>`;
            r += `<tr class="pi"><td colspan="6" class="l sub nob-t">${P.t(sub)}</td></tr>`;
          } else {
            r += `<tr class="pi2">${catCell}<td colspan="6" class="l b">○ ${P.t(main)}</td>${resCells}</tr>`;
          }
        });
      });
      const sp = d.special || [];
      r += `<tr class="p7"><td colspan="15" class="l b nob-b">■ 특기사항 (행사, 교육, 외부 점검 등)</td></tr>`;
      for (let i = 0; i < 3; i++) r += `<tr class="p7"><td colspan="15" class="l nob-tb${i === 2 ? ' last' : ''}">${P.t(sp[i])}</td></tr>`;
      const html = `<table class="f patrol">${P.cols(w)}${r}</table><div class="foot-co">${P.esc(APP_CONFIG.COMPANY)} 주식회사</div>`;
      return [P.page(html, 'p-patrol')];
    },
  };
})();
