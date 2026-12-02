// 6. 안전교육 사진대지
(function () {
  const { h, F, toast } = UI;

  FORMS.edu = {
    type: 'edu', name: '안전교육 사진대지', short: '안전교육 사진', icon: '📸', freq: '교육 때마다', oncePerDay: false, monthly: true,
    desc: '교육 1건당 사진 1장 · 월별 일괄 보고 (한 장에 2건)',
    printOpts: [{ key: 'savedSign', label: '결재란에 저장된 서명 넣기', def: true }],

    blank(ctx) {
      const m = Number(String(ctx.date || '').slice(5, 7)) || '';
      return { photo: '', content: m ? `${m}월 ` : '', people: [] };
    },
    title(doc) { const d = doc.data || {}; return `${d.content || '(내용 없음)'} · ${(d.people || []).filter((p) => p.name).length}명`; },

    editor(doc, ctx) {
      const d = doc.data; const info = ctx.site.info || {};
      const m = Number(String(doc.doc_date).slice(5, 7));
      const tbl = F.table(d, 'people', '', [{ key: 'role', label: '참석자(직책·공종)', list: 'dl-role' }, { key: 'name', label: '명단(성명)' }], { addText: '참석자 추가' });
      const fromTbm = async () => {
        const list = await ctx.sameDayList('tbm');
        const ppl = list.flatMap((t) => t.data.people || []).filter((p) => p.name);
        if (!ppl.length) { toast('같은 날짜 TBM 참석자가 없습니다'); return; }
        d.people = ppl.map((p) => ({ role: p.org || '', name: p.name })); tbl.rerender(); F.changed();
      };
      const fromLast = async () => {
        const last = await ctx.lastOf('edu');
        if (!last) { toast('이전 사진대지가 없습니다'); return; }
        d.people = (last.data.people || []).map((p) => ({ role: p.role, name: p.name })); tbl.rerender(); F.changed();
      };
      return h('div', null,
        F.datalist('dl-role', ['현장소장', '안전관리자', '기술지도'].concat(info.trades || DEFAULT_TRADES)),
        F.datalist('dl-edu', [`${m}월 신규채용자`, `${m}월 안전보건교육`, `${m}월 정기안전교육`, `${m}월 제일건설 안전기술 현장 기술지도`, `${m}월 특별안전교육`].concat(ctx.history.content || [])),
        F.section('교육 사진', [F.photo(d, 'photo', '사진')]),
        F.section('내용', [F.text(d, 'content', '교육 내용 (제목)', { list: 'dl-edu', placeholder: `${m}월 신규채용자` })]),
        F.section('참석자 명단', [
          h('div', { class: 'card-actions' },
            h('button', { type: 'button', class: 'btn sm', onclick: fromTbm }, '같은 날 TBM 참석자 가져오기'),
            h('button', { type: 'button', class: 'btn sm', onclick: fromLast }, '지난 교육 참석자 불러오기')),
          tbl,
          h('div', { class: 'hint' }, '한 줄에 5명씩 출력됩니다. 5명이 넘으면 줄이 늘어납니다.'),
        ]),
      );
    },
    history(docs) { return { content: docs.map((x) => (x.data || {}).content).filter(Boolean) }; },

    head(site, ctx) {
      const info = site.info || {}; const sv = ctx.opts && ctx.opts.savedSign !== false ? info.signs || {} : {};
      return `<div class="edu-top"><div class="edu-title">안 전 교 육 사 진</div>
        <table class="t edu-appr"><tr><td rowspan="2" class="c v">결<br><br>재</td><td class="c">담당</td><td class="c">현장소장</td></tr>
        <tr class="sg"><td class="c">${P.sig(sv.staff)}</td><td class="c">${P.sig(sv.agent)}</td></tr></table></div>
        <div class="edu-site">현장명 : ${P.t(P.siteProject(site))}</div>`;
    },
    entry(doc, small) {
      const d = doc.data || {};
      const ppl = (d.people || []).filter((p) => p.role || p.name);
      const rows = Math.max(1, Math.ceil(ppl.length / 5));
      let pr = '';
      for (let r = 0; r < rows; r++) {
        const part = ppl.slice(r * 5, r * 5 + 5);
        while (part.length < 5) part.push({});
        pr += `<tr class="er"><td class="c b">참석자</td>${part.map((p) => `<td class="c b">${P.t(p.role)}</td>`).join('')}</tr>`;
        pr += `<tr class="er"><td class="c b">명단</td>${part.map((p) => `<td class="c b">${P.t(p.name)}</td>`).join('')}</tr>`;
      }
      const phH = 86 - (rows - 1) * 14;
      return `<table class="t edu">${P.cols([16.8, 16.6, 16.6, 16.6, 16.7, 16.7])}
        <tr><td colspan="6" class="edu-ph"><div class="eph" style="height:${phH}mm">${P.photo(d.photo)}</div></td></tr>
        <tr class="ec"><td class="c big">내 용</td><td colspan="5" class="c bigb">${P.t(d.content)}</td></tr>${pr}</table>`;
    },
    render(doc, ctx) { return this.renderMany([doc], ctx); },
    renderMany(docs, ctx) {
      const pages = [];
      const sorted = docs.slice().sort((a, b) => a.doc_date.localeCompare(b.doc_date) || String(a.created_at).localeCompare(String(b.created_at)));
      for (let i = 0; i < sorted.length; i += 2) {
        const site = ctx.siteOf(sorted[i]);
        pages.push(P.page(this.head(site, ctx) + this.entry(sorted[i], true) + (sorted[i + 1] ? '<div class="edu-gap"></div>' + this.entry(sorted[i + 1], true) : ''), 'p-edu'));
      }
      return pages;
    },
  };
})();
