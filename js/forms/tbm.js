// 4. TBM (Tool Box Meeting 회의록)
(function () {
  const { h, F, toast, signPad } = UI;
  const CIR = ['①', '②', '③'];

  FORMS.tbm = {
    type: 'tbm', name: 'TBM 회의록', short: 'TBM', icon: '🗣️', freq: '작업 전', oncePerDay: false,
    desc: '위험성평가·조치·참석자 서명·사진대지',

    blank(ctx) {
      const info = ctx.site.info || {};
      return {
        from: '07:30', to: '07:50', work: '', content: '', place: '현장 내',
        risks: [{}, {}, {}], focus: { pick: '', measure: '' }, acts: [{}, {}, {}],
        leader: { org: APP_CONFIG.COMPANY, pos: '현장대리인', name: info.agentName || '', sign: '' },
        people: [], photos: ['', ''],
      };
    },
    fromPrev(p, ctx) {
      const d = this.blank(ctx);
      ['from', 'to', 'work', 'content', 'place'].forEach((k) => (d[k] = p[k] || d[k]));
      d.risks = (p.risks || d.risks).map((x) => ({ hazard: x.hazard, measure: x.measure }));
      d.focus = Object.assign({}, p.focus);
      d.acts = (p.acts || d.acts).map((x) => ({ item: x.item, done: x.done, fix: x.fix }));
      d.leader = Object.assign({}, p.leader, { sign: '' });
      d.people = (p.people || []).map((x) => ({ org: x.org, name: x.name, sign: '' }));
      return d;
    },
    title(doc) {
      const d = doc.data || {};
      return `${d.work || '작업명 없음'} · 참석 ${(d.people || []).filter((p) => p.name).length}명`;
    },

    editor(doc, ctx) {
      const d = doc.data;
      if (!d.focus) d.focus = {}; if (!d.leader) d.leader = {}; if (!d.photos) d.photos = ['', ''];
      while ((d.risks || (d.risks = [])).length < 3) d.risks.push({});
      while ((d.acts || (d.acts = [])).length < 3) d.acts.push({});
      if (!d.people) d.people = [];
      const peopleBox = h('div');
      const drawPeople = () => {
        peopleBox.innerHTML = '';
        d.people.forEach((p, i) => {
          const sb = h('div', { class: 'sign-mini' }, p.sign ? h('img', { src: p.sign }) : h('span', { class: 'ph' }, '서명'));
          sb.addEventListener('click', async () => {
            const v = await signPad({ title: 'TBM 참석자 서명', name: `${p.org || ''} ${p.name || ''}`, allowDelete: !!p.sign });
            if (v === undefined) return; p.sign = v; F.changed(); drawPeople();
          });
          peopleBox.appendChild(h('div', { class: 'row-item' },
            h('input', { class: 'inp', style: { flex: '1 1 0' }, placeholder: '소속', value: p.org || '', list: 'dl-org', oninput: (e) => { p.org = e.target.value; F.changed(); } }),
            h('input', { class: 'inp', style: { flex: '1 1 0' }, placeholder: '성명', value: p.name || '', oninput: (e) => { p.name = e.target.value; F.changed(); } }),
            sb,
            h('button', { type: 'button', class: 'xbtn', onclick: () => { d.people.splice(i, 1); F.changed(); drawPeople(); } }, '×')));
        });
        cnt.textContent = `${d.people.length}명` + (d.people.length > 16 ? ' (16명 넘으면 다음 장에 이어서 출력)' : '');
      };
      const cnt = h('span', { class: 'cnt' });
      drawPeople();
      const signAll = async () => {
        for (const p of d.people) {
          if (p.sign || !p.name) continue;
          const v = await signPad({ title: 'TBM 참석자 서명 (차례대로)', name: `${p.org || ''} ${p.name}` });
          if (v === undefined) break; p.sign = v; F.changed(); drawPeople();
        }
      };
      const riskRows = d.risks.map((r, i) => h('div', { class: 'risk' }, h('b', null, CIR[i]),
        h('div', { class: 'risk-in' }, F.text(r, 'hazard', '잠재위험요인', { list: 'dl-haz' }), F.text(r, 'measure', '대책 (제거→대체→통제→보호구)', { list: 'dl-mea' }))));
      const actRows = d.acts.map((a, i) => h('div', { class: 'risk' }, h('b', null, CIR[i]),
        h('div', { class: 'risk-in' }, F.text(a, 'item', '잠재위험요소', { list: 'dl-haz' }),
          F.chips(a, 'done', '조치 여부', ['예', '아니오'], { toggle: true }), F.text(a, 'fix', '미조치시 개선 사항'))));
      const copyRisk = () => { d.acts.forEach((a, i) => { if (!a.item) a.item = d.risks[i].hazard || ''; if (!a.done && a.item) a.done = '예'; }); F.changed(); ctx.rerender(); };
      return h('div', null,
        F.datalist('dl-haz', ctx.history.haz), F.datalist('dl-mea', ctx.history.mea), F.datalist('dl-org', ctx.history.org),
        F.section('TBM 개요', [
          F.row(F.text(d, 'from', '시작', { type: 'time' }), F.text(d, 'to', '종료', { type: 'time' })),
          F.text(d, 'work', '작업명', { list: 'dl-work' }), F.datalist('dl-work', ctx.history.work),
          F.area(d, 'content', '작업내용', { rows: 2 }),
          F.text(d, 'place', 'TBM 장소'),
        ]),
        F.section('위험성평가 실시사항', [riskRows,
          h('div', { class: 'frow' }, F.text(d.focus, 'pick', '중점위험요인 선정'), F.text(d.focus, 'measure', '중점위험요인 대책'))]),
        F.section('잠재위험요인에 대한 조치 사항', [
          h('button', { type: 'button', class: 'btn sm', onclick: copyRisk }, '위 위험요인 그대로 옮기기'), actRows]),
        F.section('TBM 리더 확인', [
          h('div', { class: 'frow wrap' }, F.text(d.leader, 'org', '소속'), F.text(d.leader, 'pos', '직책'), F.text(d.leader, 'name', '성명')),
          F.sign(d.leader, 'sign', 'TBM 리더 서명', { savedKey: 'agent', name: () => d.leader.name }),
        ]),
        F.section(h('span', null, 'TBM 참석자 명단 ', cnt), [
          peopleBox,
          h('div', { class: 'card-actions' },
            h('button', { type: 'button', class: 'btn sm', onclick: () => { d.people.push({}); F.changed(); drawPeople(); const ins = peopleBox.querySelectorAll('.row-item:last-child input'); ins[0] && ins[0].focus(); } }, '+ 참석자 추가'),
            h('button', { type: 'button', class: 'btn sm', onclick: () => { d.people.forEach((p) => (p.sign = '')); F.changed(); drawPeople(); } }, '서명만 모두 지우기'),
            h('button', { type: 'button', class: 'btn sm primary', onclick: signAll }, '✍ 서명 안 한 사람 차례로 받기')),
          h('div', { class: 'hint' }, '"이전 내용 불러오기"를 하면 어제 참석자 명단이 서명 없이 들어옵니다. 휴대폰을 돌려가며 서명 받으세요.'),
        ]),
        F.section('사진대지 (2장)', [h('div', { class: 'photo-grid two' }, F.photo(d.photos, 0, '사진 1'), F.photo(d.photos, 1, '사진 2'))]),
      );
    },
    history(docs) {
      const H = { haz: [], mea: [], org: [], work: [] };
      docs.forEach((x) => {
        const d = x.data || {};
        (d.risks || []).forEach((r) => { r.hazard && H.haz.push(r.hazard); r.measure && H.mea.push(r.measure); });
        (d.people || []).forEach((p) => p.org && H.org.push(p.org));
        d.work && H.work.push(d.work);
      });
      return H;
    },

    render(doc, ctx) {
      const d = doc.data || {}; const L = d.leader || {}; const f = d.focus || {};
      const dt = P.date.parse(doc.doc_date);
      const [fh, fm] = (d.from || ':').split(':'); const [th, tm] = (d.to || ':').split(':');
      const risks = d.risks || [], acts = d.acts || [];
      const ppl = d.people || [];
      const head = `<div class="tbm-title"><b>Tool Box Meeting</b> 회의록</div>`;
      let t1 = `<table class="t tbm1">${P.cols([18, 82])}
        <tr><th>TBM일시</th><td class="l it">${dt.getFullYear()}년&nbsp;&nbsp;&nbsp;${dt.getMonth() + 1}월&nbsp;&nbsp;&nbsp;${dt.getDate()}일&nbsp;&nbsp;(&nbsp;&nbsp;${P.t(fh)} : ${P.t(fm)}&nbsp;&nbsp;~&nbsp;&nbsp;${P.t(th)} : ${P.t(tm)}&nbsp;&nbsp;)</td></tr>
        <tr><th>작 업 명</th><td class="l">${P.t(d.work)}</td></tr>
        <tr><th>작업내용</th><td class="l">${P.t(d.content)}</td></tr>
        <tr><th>TBM장소</th><td class="l">${P.t(d.place)}</td></tr></table>`;
      let t2 = `<div class="tbm-h">□ 위험성평가 실시사항</div><table class="t tbm2">${P.cols([15, 13, 22, 50])}
        <tr><th colspan="3">잠재위험요인</th><th>대책( 제거 → 대체 → 통제 → 보호구)</th></tr>
        ${[0, 1, 2].map((i) => `<tr class="tr3"><td colspan="3" class="l">${CIR[i]} ${P.t((risks[i] || {}).hazard)}</td><td class="l">${CIR[i]} ${P.t((risks[i] || {}).measure)}</td></tr>`).join('')}
        <tr><td rowspan="2" class="c tlbl">중점위험<br>요인</td><th class="sm">선정</th><td colspan="2" class="l">${P.t(f.pick)}</td></tr>
        <tr><th class="sm">대책</th><td colspan="2" class="l">${P.t(f.measure)}</td></tr></table>`;
      const yn = (v) => `<span class="${v === '예' ? 'mk' : ''}">예 ${v === '예' ? '■' : '□'}</span>, <span>아니오 ${v === '아니오' ? '■' : '□'}</span>`;
      let t3 = `<div class="tbm-h">□ 잠재위험요인에 대한 조치 사항</div><table class="t tbm3">${P.cols([52, 19, 29])}
        <tr><th>잠재위험요소</th><th>조치 여부</th><th>미조치시 개선 사항</th></tr>
        ${[0, 1, 2].map((i) => `<tr class="tr3"><td class="l">${CIR[i]} ${P.t((acts[i] || {}).item)}</td><td class="c">${yn((acts[i] || {}).done)}</td><td class="l">${P.t((acts[i] || {}).fix)}</td></tr>`).join('')}
        </table>`;
      const leader = `<div class="tbm-leader"><u>TBM리더 확인</u>&nbsp;&nbsp;소속: <span class="w">${P.t(L.org)}</span> 직책: <span class="w">${P.t(L.pos)}</span> 성명: <span class="w">${P.t(L.name)}</span><span class="sg">(서명)${P.sig(L.sign, 'lead')}</span></div>`;
      const pRows = (list, n) => {
        let s = '';
        for (let i = 0; i < n; i++) {
          const a = list[i * 2] || {}, b = list[i * 2 + 1] || {};
          s += `<tr class="tr4"><td class="c">${P.t(a.org)}</td><td class="c">${P.t(a.name)}</td><td class="c">${P.sig(a.sign, 'mini')}</td><td class="c">${P.t(b.org)}</td><td class="c">${P.t(b.name)}</td><td class="c">${P.sig(b.sign, 'mini')}</td></tr>`;
        }
        return s;
      };
      const pHead = `<tr><th>소&nbsp;&nbsp;&nbsp;속</th><th>성&nbsp;&nbsp;&nbsp;명</th><th>서&nbsp;&nbsp;&nbsp;명</th><th>소&nbsp;&nbsp;&nbsp;속</th><th>성&nbsp;&nbsp;&nbsp;명</th><th>서&nbsp;&nbsp;&nbsp;명</th></tr>`;
      const t4 = `<div class="tbm-h">□ TBM 참석자 명단</div><table class="t tbm4 grid">${pHead}${pRows(ppl.slice(0, 16), 8)}</table>`;
      const pages = [P.page(head + t1 + t2 + t3 + leader + t4, 'p-tbm')];
      // 16명 넘으면 이어지는 명단
      for (let s = 16; s < ppl.length; s += 40) {
        pages.push(P.page(`<div class="tbm-title"><b>TBM</b> 참석자 명단 (계속)</div><div class="tbm-h">${P.date.ko(doc.doc_date)} · ${P.t(d.work)}</div>
          <table class="t tbm4 grid">${pHead}${pRows(ppl.slice(s, s + 40), 20)}</table>`, 'p-tbm'));
      }
      const ph = d.photos || [];
      pages.push(P.page(`<div class="tbm-photo-title">사&nbsp;&nbsp;&nbsp;진&nbsp;&nbsp;&nbsp;대&nbsp;&nbsp;&nbsp;지</div>
        <div class="tbm-ph">${P.photo(ph[0])}</div><div class="tbm-ph">${P.photo(ph[1])}</div>`, 'p-tbm'));
      return pages;
    },
  };
})();
