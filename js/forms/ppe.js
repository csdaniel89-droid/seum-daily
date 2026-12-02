// 5. 신규자 보호구지급대장 & 안전수칙 서약서
(function () {
  const { h, F } = UI;
  const HARM = ['분진', '진동', '소음', '유기용제', '유해방사선', '없음', '기타'];
  const NUMS = ['①', '②', '③', '④', '⑤', '⑥', '⑦'];
  const GEAR = ['안전모', '안전화', '안전벨트', '보안경', '방지마스크', '귀마개'];
  const DIS = ['고혈압', '심장', '당뇨', '디스크', '기타'];
  const RULES = [
    '작업장 내에서는 안전모, 안전화, 안전벨트등 작업에 필요한 보호구를 반드시 착용하겠습니다.',
    '모든 장비나 작업기구는 점검후 사용하겠습니다.',
    '작업장소 및 통로에 공구, 자재등을 방치하지 않고 항상 정리정돈을 철저히 하겠습니다.',
    '고압선 가까이 접근하지 말고, 젖은 손으로 전기를 만지지 않겠습니다.',
    '고소작업 및 추락의 위험이 있는 곳에서 항상 안전벨트를 착용하고 안전고리를 체결하겠습니다.',
    '흡연은 정해진 장소에서만 실히하고, 작업 장내에서는 음주행위를 일체 하지 않겠습니다.',
    '위험요인 발견 및 사고 발생시는 즉시 관계자에게 보고하고 필요한 조치를 하겠습니다.',
    '안전수칙과 안전표시의 내용을 철저히 준수하겠습니다.',
    '무리한 작업은 선임자에게 보고하고 모험적인 행동은 일체 하지 않겠습니다.',
    '모든 작업은 책임자의 지시를 따르고 지시 없는 개인 행동은 삼가겠습니다.',
    '지정된 통로를 이용하고 위험통제구역은 허가 없이 출입하지 않겠습니다.',
    '작업장 주위 환경을 항시 정리하여 쾌적한 현장을 유지하겠습니다.',
    '안전관계자의 지적사항은 즉시 순응하고 시정하겠습니다.',
    '안전조회 및 행사, 안전교육은 필히 참석하겠습니다.',
  ];

  // 주민번호는 생년월일 6자리 + 성별 1자리까지만 받아서 뒤는 *로 표시
  const rrn = (v) => { const s = String(v || '').replace(/[^0-9]/g, '').slice(0, 7); return s.length > 6 ? `${s.slice(0, 6)}-${s[6]}******` : s; };

  FORMS.ppe = {
    type: 'ppe', name: '보호구지급대장·안전수칙 서약서', short: '신규자 보호구지급', icon: '⛑️', freq: '신규자 올 때', oncePerDay: false, monthly: true,
    desc: '신규자 1명당 1장 · 월별 일괄 보고',

    blank() {
      return {
        name: '', rrn: '', company: '', trade: '', address: '', phone: '',
        ckY: '', ckM: '', ckSite: '', health: '양호', healthNote: '', blood: '', bloodEtc: '',
        harm: [], harmEtc: '', bp: '', q1y: '', q1m: '', q2: '없다', q3: '없다', q3t: '', q4: '없다', q4l: [], q4etc: '', q5: '없다', q5drug: '',
        note: '', ruleEtc: '', gear: { '안전모': true, '안전화': true }, shoe: '', gearX: ['', ''], sign: '', appr: {},
      };
    },
    title(doc) { const d = doc.data || {}; return `${d.name || '(이름 없음)'} · ${d.company || ''} ${d.trade ? '(' + d.trade + ')' : ''}`; },

    editor(doc, ctx) {
      const d = doc.data; const info = ctx.site.info || {};
      if (!d.gear) d.gear = {}; if (!d.appr) d.appr = {}; if (!d.gearX) d.gearX = ['', ''];
      const yn = (k, label, extra) => h('div', { class: 'qrow' }, h('span', { class: 'q' }, label), F.chips(d, k, '', ['있다', '없다']), extra || null);
      const gearBox = h('div', { class: 'chips' }, GEAR.map((g) => {
        const b = h('button', { type: 'button', class: 'chip' + (d.gear[g] ? ' on' : ''), onclick: () => { d.gear[g] = !d.gear[g]; b.classList.toggle('on', d.gear[g]); F.changed(); } }, g);
        return b;
      }));
      return h('div', null,
        F.section('인적 사항', [
          h('div', { class: 'frow wrap' },
            F.text(d, 'name', '성명'),
            F.text(d, 'rrn', '주민등록번호 (앞 6자리 + 뒤 1자리)', { inputmode: 'numeric', placeholder: '8901011', hint: '출력 시 890101-1****** 형태로 가려집니다' })),
          h('div', { class: 'frow wrap' }, F.text(d, 'company', '소속회사', { list: 'dl-co' }), F.text(d, 'trade', '직종', { list: 'dl-trades' })),
          F.datalist('dl-co', ctx.history.co), F.datalist('dl-trades', (info.trades || DEFAULT_TRADES)),
          F.text(d, 'address', '현주소'),
          F.text(d, 'phone', '연락처', { inputmode: 'tel', placeholder: '010-0000-0000' }),
        ]),
        F.section('건강 상태', [
          h('div', { class: 'frow wrap' }, F.text(d, 'ckY', '과거건강진단 (년)', { inputmode: 'numeric' }), F.text(d, 'ckM', '월', { inputmode: 'numeric' }), F.text(d, 'ckSite', '현장')),
          F.chips(d, 'health', '현재 건강상태', ['양호', '이상']),
          F.text(d, 'healthNote', '이상일 때 내용 (골절등, 지병, 혈압, 기타)'),
          F.chips(d, 'blood', '혈액형', ['A', 'B', 'AB', 'O', '기타'], { toggle: true }),
          F.text(d, 'bp', '혈압', { placeholder: '120/80' }),
          F.chips(d, 'harm', '유해업무 경력', HARM, { multi: true }),
          F.text(d, 'harmEtc', '유해업무 기타 내용'),
        ]),
        F.section('문진', [
          h('div', { class: 'qrow' }, h('span', { class: 'q' }, '1. 이 일(작업)을 시작한지'), F.row(F.text(d, 'q1y', '년', { inputmode: 'numeric' }), F.text(d, 'q1m', '개월', { inputmode: 'numeric' }))),
          yn('q2', '2. 과거 작업 중 재해를 입은 적이 있습니까?'),
          yn('q3', '3. 과거 산재보상을 받으신 적이 있습니까?', F.chips(d, 'q3t', '', ['재해', '부상'], { toggle: true })),
          yn('q4', '4. 의사에게 주의를 받은 병이 있습니까?', F.chips(d, 'q4l', '', DIS, { multi: true })),
          yn('q5', '5. 현재 복용 중인 약이 있습니까?', F.text(d, 'q5drug', '약명')),
          F.text(d, 'note', '기타사항'),
        ], { open: false }),
        F.section('안전장구 수령', [
          gearBox,
          F.row(F.text(d, 'shoe', '안전화 치수 (mm)', { inputmode: 'numeric', placeholder: '270' }), F.text(d.gearX, 0, '기타 보호구 1'), F.text(d.gearX, 1, '기타 보호구 2')),
          h('div', { class: 'hint' }, '받은 장구를 누르세요. 출력 시 해당 칸에 본인 서명이 들어갑니다.'),
        ]),
        F.section('안전수칙 준수 서약', [
          h('ol', { class: 'rules' }, RULES.map((r) => h('li', null, r))),
          F.text(d, 'ruleEtc', '기타'),
          h('p', { class: 'pledge' }, '현장내 안전수칙 준수와 안전보호구를 받았음을 확인하며, 보호구 착용 및 안전수칙을 지킬 것을 서약합니다.'),
          F.sign(d, 'sign', '서약자 서명', { name: () => d.name }),
        ]),
        F.section('결재', [h('div', { class: 'sign-grid' },
          F.sign(d.appr, 'staff', '담당', { savedKey: 'staff', name: info.staffName }),
          F.sign(d.appr, 'chief', '소장', { savedKey: 'agent', name: info.agentName }))]),
      );
    },
    history(docs) { return { co: docs.map((x) => (x.data || {}).company).filter(Boolean) }; },

    render(doc, ctx) {
      const d = doc.data || {}; const site = ctx.site || {}; const ap = d.appr || {}; const g = d.gear || {};
      const dt = P.date.parse(doc.doc_date);
      const C = P.circ;
      const harm = HARM.map((x, i) => `${NUMS[i]}${C(x, (d.harm || []).includes(x))}${x === '기타' ? ` ( ${P.t(d.harmEtc)} )` : ''}`).join(' ');
      const blood = ['A', 'B', 'AB', 'O'].map((b) => C(b, d.blood === b)).join(', ') + `<br>${C('기타', d.blood === '기타')} ( ${P.t(d.bloodEtc)} )`;
      const [bp1, bp2] = String(d.bp || '').split('/');
      const q = (n, text, ans) => `<div class="pq"><span>${n}. ${text}</span><span class="pa">${ans}</span></div>`;
      const yn = (v, yesInner) => `${C(yesInner ? `있다(${yesInner})` : '있다', v === '있다')},&nbsp;&nbsp; ${C('없다', v === '없다')}`;
      const q3 = `${C('있다', d.q3 === '있다')}( ${C('재해', d.q3t === '재해')} / ${C('부상', d.q3t === '부상')} ),&nbsp;&nbsp; ${C('없다', d.q3 === '없다')}`;
      const q4 = `${C('있다', d.q4 === '있다')}( ${DIS.map((x) => C(x, (d.q4l || []).includes(x))).join(', ')} ),&nbsp;&nbsp; ${C('없다', d.q4 === '없다')}`;
      const q5 = `${C('있다', d.q5 === '있다')}(약명 : <span class="uw">${P.t(d.q5drug)}</span>),&nbsp;&nbsp; ${C('없다', d.q5 === '없다')}`;
      const gearCols = GEAR.map((x) => (x === '안전화' ? `안전화(${P.t(d.shoe) || '&nbsp;&nbsp;&nbsp;'}mm)` : x)).concat((d.gearX || ['', '']).map((x) => P.t(x)));
      const gearOn = GEAR.map((x) => !!g[x]).concat((d.gearX || ['', '']).map((x) => !!(x && x.trim())));
      const html = `
        <div class="ppe-top">
          <div class="ppe-tl"><div class="ppe-title">보호구지급대장/안전수칙 서약서</div>
            <div class="ppe-site">현 장 명 : ${P.t(P.siteProject(site))}</div></div>
          <table class="t ppe-appr"><tr><td rowspan="2" class="c v">결<br><br>재</td><td class="c">담&nbsp;&nbsp;당</td><td class="c">소&nbsp;&nbsp;장</td></tr>
            <tr class="sg"><td class="c">${P.sig(ap.staff)}</td><td class="c">${P.sig(ap.chief)}</td></tr></table>
        </div>
        <table class="t ppe">${P.cols([14, 22, 15, 21, 13, 15])}
          <tr class="pr"><th>성&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;명</th><td class="c">${P.t(d.name)}</td><th>주민등록번호</th><td class="c">${P.t(rrn(d.rrn))}</td><th>소속회사<br>(직&nbsp;&nbsp;종)</th><td class="c sm">${P.t(d.company)}<br>(&nbsp;${P.t(d.trade)}&nbsp;)</td></tr>
          <tr class="pr"><th>현&nbsp;&nbsp;주&nbsp;&nbsp;소</th><td colspan="3" class="l">${P.t(d.address)}</td><th>연 락 처</th><td class="c sm">${P.t(d.phone)}</td></tr>
          <tr class="pr"><th>건 강 상 태</th><td colspan="3" class="l sm">과거건강진단 : <span class="uw">${P.t(d.ckY)}</span>년 <span class="uw s">${P.t(d.ckM)}</span>월 <span class="uw">${P.t(d.ckSite)}</span>현장<br>현재건강상태 : ${C('양호', d.health === '양호')} / ${C('이상', d.health === '이상')}(골절등,지병,혈압,기타)${d.healthNote ? ' : ' + P.t(d.healthNote) : ''}</td><th>혈 액 형</th><td class="c sm">${blood}</td></tr>
          <tr class="pr"><th>유 해 업 무<br>경&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;력</th><td colspan="3" class="l sm">${harm}</td><th>혈&nbsp;&nbsp;&nbsp;&nbsp;압</th><td class="c">${P.t(bp1)} / ${P.t(bp2)}</td></tr>
          <tr><td colspan="6" class="l qs">
            ${q(1, '이 일(작업)을 시작한지 얼마나 되었습니까?', `<span class="uw s">${P.t(d.q1y)}</span>년 <span class="uw s">${P.t(d.q1m)}</span>개월`)}
            ${q(2, '과거 작업 중 재해를 입은 적이 있습니까?', yn(d.q2))}
            ${q(3, '과거 산재보상을 받으신 적이 있습니까?', q3)}
            ${q(4, '의사에게 주의를 받은 병이 있습니까?', q4)}
            ${q(5, '현재 복용 중인 약이 있습니까?', q5)}
            <div class="pq">기타사항 : ${P.t(d.note)}</div></td></tr>
          <tr><td colspan="6" class="c band">안전수칙 준수 서약서</td></tr>
          <tr><td colspan="6" class="l rulez">${RULES.map((r, i) => `<div>${i + 1}. ${P.esc(r)}</div>`).join('')}<div>기타: ${P.t(d.ruleEtc)}</div></td></tr>
          <tr><td colspan="6" class="c band">안전장구 수령 (해당란에 서명)</td></tr>
          <tr><td colspan="6" class="nopad"><table class="t gear">${P.cols(Array(8).fill(12.5))}
            <tr>${gearCols.map((x) => `<td class="c sm">${x}</td>`).join('')}</tr>
            <tr class="gs">${gearOn.map((on) => `<td class="c">${on ? P.sig(d.sign, 'mini') : ''}</td>`).join('')}</tr></table></td></tr>
        </table>
        <div class="ppe-date">${dt.getFullYear()}&nbsp;&nbsp;년&nbsp;&nbsp;&nbsp;${dt.getMonth() + 1}&nbsp;&nbsp;월&nbsp;&nbsp;&nbsp;${dt.getDate()}&nbsp;&nbsp;일</div>
        <div class="ppe-pledge">현장내 안전수칙 준수와 안전보호구를 받았음을 확인하며, 보호구 착용 및 안전수칙을 지킬 것을 서약합니다.</div>
        <div class="ppe-signer">서약자&nbsp;&nbsp;&nbsp;성명 : <span class="nm">${P.t(d.name)}</span><span class="sg">(서명)${P.sig(d.sign, 'lead')}</span></div>`;
      return [P.page(html, 'p-ppe')];
    },
  };
})();
