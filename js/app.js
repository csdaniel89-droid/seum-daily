// 앱 화면 흐름: 코드 접속 → 본사 화면 / 현장 화면 → 작성 · 목록 · 출력 · 설정
(function () {
  const { h, toast, modal, confirmBox, alertBox, promptBox, busy, loading, D, F } = UI;
  const root = document.getElementById('app');
  const S = { role: null, site: null, sites: [] };
  const SESSION = 'seum_session';

  // ---------------- 공통 ----------------
  const go = (hash) => { if (location.hash === hash) route(); else location.hash = hash; };
  const isHQ = () => S.role === 'hq';
  const homeHash = () => (isHQ() ? '#/hq' : '#/site/' + S.site.id);
  const setScreen = (...kids) => { root.innerHTML = ''; kids.forEach((k) => k && root.appendChild(k)); window.scrollTo(0, 0); };

  function bar(title, opt) {
    opt = opt || {};
    return h('header', { class: 'topbar' },
      opt.back ? h('button', { class: 'iconbtn', onclick: () => go(opt.back), title: '뒤로' }, '‹') : h('img', { class: 'tlogo', src: 'img/icon-192.png', alt: '' }),
      h('div', { class: 'ttl' }, h('div', { class: 't1' }, title), opt.sub ? h('div', { class: 't2' }, opt.sub) : null),
      opt.right || h('button', { class: 'iconbtn sm', onclick: logout, title: '나가기' }, '나가기'));
  }
  async function logout() {
    if (!(await confirmBox('접속을 종료할까요?\n다음에 다시 코드를 입력해야 합니다.'))) return;
    localStorage.removeItem(SESSION); API.setCode(null); S.role = null; S.site = null; go('#/login');
  }
  async function getSite(id) {
    if (!isHQ()) { if (S.site && S.site.id === id) return S.site; throw new Error('권한이 없습니다'); }
    let s = S.sites.find((x) => x.id === id);
    if (!s) { S.sites = await API.sites(); s = S.sites.find((x) => x.id === id); }
    if (!s) throw new Error('현장을 찾을 수 없습니다');
    return s;
  }
  function dateBar(date, onChange) {
    const inp = h('input', { type: 'date', class: 'inp date', value: date, onchange: (e) => e.target.value && onChange(e.target.value) });
    return h('div', { class: 'datebar' },
      h('button', { class: 'btn icon', onclick: () => onChange(D.add(date, -1)) }, '◀'),
      h('div', { class: 'dwrap' }, inp, h('span', { class: 'dwd' }, D.wd(date) + '요일')),
      h('button', { class: 'btn icon', onclick: () => onChange(D.add(date, 1)) }, '▶'),
      date !== D.today() ? h('button', { class: 'btn sm', onclick: () => onChange(D.today()) }, '오늘') : null);
  }
  function monthBar(month, onChange) {
    return h('div', { class: 'datebar' },
      h('button', { class: 'btn icon', onclick: () => onChange(D.monthAdd(month, -1)) }, '◀'),
      h('div', { class: 'dwrap mtxt' }, D.monthKo(month)),
      h('button', { class: 'btn icon', onclick: () => onChange(D.monthAdd(month, 1)) }, '▶'));
  }
  const errBox = (e) => h('div', { class: 'empty err' }, '⚠ ', e.message || String(e), h('div', null, h('button', { class: 'btn sm', onclick: () => route() }, '다시 시도')));

  // ---------------- 접속 ----------------
  function screenLogin() {
    const inp = h('input', { class: 'inp code', type: 'password', inputmode: 'numeric', autocomplete: 'off', placeholder: '접속 코드', maxlength: 8 });
    const submit = async () => {
      const c = inp.value.trim();
      if (!c) { toast('코드를 입력하세요'); return; }
      try {
        const r = await busy('확인 중…', () => API.login(c));
        if (!r) { toast('코드가 올바르지 않습니다', 'err'); inp.select(); return; }
        localStorage.setItem(SESSION, JSON.stringify({ code: c }));
        API.setCode(c); S.role = r.role; S.site = r.site || null;
        if (S.role === 'hq') S.sites = await API.sites();
        go(homeHash());
      } catch (e) {}
    };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    setScreen(h('div', { class: 'login' },
      h('img', { class: 'login-logo', src: 'img/logo.png', alt: APP_CONFIG.COMPANY }),
      h('h1', null, '현장 일보 관리'),
      h('p', { class: 'muted' }, '본사 또는 현장 코드를 입력하세요'),
      inp,
      h('button', { class: 'btn primary big', onclick: submit }, '접속'),
      API.REMOTE ? null : h('div', { class: 'demo' }, h('b', null, '체험 모드'), ' — 서버 연결 전이라 이 기기에만 저장됩니다.', h('br'), '본사 코드 ', h('code', null, '0000'), ' / 예시현장 코드 ', h('code', null, '1111'))));
    setTimeout(() => inp.focus(), 100);
  }

  // ---------------- 본사 ----------------
  async function screenHQ(q) {
    const tab = q.get('tab') || 'day';
    const date = q.get('date') || D.today();
    const tabs = h('div', { class: 'tabs' }, [['day', '일자별 현황'], ['sites', '현장별 조회'], ['manage', '현장 관리']].map(([k, t]) =>
      h('button', { class: 'tab' + (tab === k ? ' on' : ''), onclick: () => go(`#/hq?tab=${k}&date=${date}`) }, t)));
    const body = h('div', { class: 'content' }, h('div', { class: 'empty' }, '불러오는 중…'));
    setScreen(bar(APP_CONFIG.COMPANY + ' 본사', { sub: API.REMOTE ? '' : '체험 모드' }), tabs, body);
    try {
      S.sites = await API.sites();
      body.innerHTML = '';
      if (tab === 'day') await hqDay(body, date);
      else if (tab === 'sites') hqSites(body, date);
      else hqManage(body);
    } catch (e) { body.innerHTML = ''; body.appendChild(errBox(e)); }
  }

  async function hqDay(body, date) {
    body.appendChild(dateBar(date, (d) => go(`#/hq?tab=day&date=${d}`)));
    const docs = await API.docs({ from: date, to: date });
    const active = S.sites.filter((s) => s.active);
    if (!active.length) { body.appendChild(h('div', { class: 'empty' }, '등록된 현장이 없습니다. [현장 관리]에서 현장을 추가하세요.')); return; }
    const all = h('div', { class: 'card' }, h('div', { class: 'card-h' }, '이 날짜 양식별 전체 출력 (모든 현장)'),
      h('div', { class: 'chips' }, FORM_ORDER.map((t) => {
        const n = docs.filter((d) => d.type === t).length;
        return h('button', { class: 'chip' + (n ? '' : ' dis'), disabled: !n, onclick: () => go(`#/print?type=${t}&from=${date}&to=${date}&back=${encodeURIComponent(location.hash)}`) }, `${FORMS[t].short || FORMS[t].name} ${n}`);
      })));
    body.appendChild(all);
    active.forEach((s) => {
      const mine = docs.filter((d) => d.site_id === s.id);
      const done = ['daily', 'safety', 'patrol'].filter((t) => mine.some((d) => d.type === t)).length;
      body.appendChild(h('div', { class: 'card site-card' },
        h('div', { class: 'card-h', onclick: () => go(`#/site/${s.id}?date=${date}`) },
          h('span', null, s.name), h('span', { class: 'pill ' + (done === 3 ? 'ok' : done ? 'mid' : 'no') }, `매일서류 ${done}/3`)),
        h('div', { class: 'stat-chips' }, FORM_ORDER.map((t) => {
          const list = mine.filter((d) => d.type === t);
          const f = FORMS[t];
          return h('button', {
            class: 'schip ' + (list.length ? 'ok' : f.oncePerDay ? 'no' : 'none'),
            onclick: () => (list.length ? go(`#/print?ids=${list.map((x) => x.id).join(',')}&back=${encodeURIComponent(location.hash)}`) : go(`#/site/${s.id}?date=${date}`)),
          }, h('span', { class: 'ic' }, f.icon), h('span', null, f.short || f.name), h('b', null, list.length ? (f.oncePerDay ? '✓' : list.length) : f.oncePerDay ? '✗' : '-'));
        }))));
    });
  }

  function hqSites(body, date) {
    const list = S.sites.slice().sort((a, b) => (b.active - a.active));
    if (!list.length) { body.appendChild(h('div', { class: 'empty' }, '등록된 현장이 없습니다')); return; }
    body.appendChild(h('div', { class: 'hint pad' }, '현장을 누르면 그 현장의 날짜별 서류, 양식별 목록, 월별 일괄출력을 볼 수 있습니다.'));
    list.forEach((s) => body.appendChild(h('div', { class: 'card site-row', onclick: () => go(`#/site/${s.id}?date=${date}`) },
      h('div', null, h('b', null, s.name), s.active ? null : h('span', { class: 'pill no' }, '종료'), h('div', { class: 'muted sm' }, (s.info && s.info.project) || '')),
      h('span', { class: 'arrow' }, '›'))));
  }

  function hqManage(body) {
    body.appendChild(h('div', { class: 'card-actions' },
      h('button', { class: 'btn primary', onclick: newSite }, '+ 새 현장 등록'),
      h('button', { class: 'btn', onclick: changeHq }, '본사 코드 변경')));
    S.sites.forEach((s) => body.appendChild(h('div', { class: 'card site-row' },
      h('div', null, h('b', null, s.name), ' ', s.active ? h('span', { class: 'pill ok' }, '사용중') : h('span', { class: 'pill no' }, '종료'),
        h('div', { class: 'muted sm' }, '현장 코드 ', h('code', { class: 'bigcode' }, s.code))),
      h('button', { class: 'btn sm', onclick: () => go('#/settings/' + s.id) }, '설정'))));
  }
  async function newSite() {
    const o = { name: '', project: '', agentName: '', safetyName: '', code: '' };
    const body = h('div', null,
      F.text(o, 'name', '현장명 (짧게)', { placeholder: '예: 맥도날드 별내' }),
      F.text(o, 'project', '계약공사명 (출력용 정식 명칭)', { placeholder: '예: 맥도날드 남양주별내DT점 신축공사' }),
      F.row(F.text(o, 'agentName', '현장대리인'), F.text(o, 'safetyName', '안전관리자')),
      F.text(o, 'code', '현장 코드 (비우면 6자리 자동 생성)', { inputmode: 'numeric', placeholder: '자동' }));
    const ok = await modal({ title: '새 현장 등록', body, buttons: [{ text: '취소', value: false }, { text: '등록', value: true, primary: true }] });
    if (!ok) return;
    if (!o.name.trim()) { toast('현장명을 입력하세요'); return; }
    try {
      const s = await busy('등록 중…', () => API.saveSite({
        name: o.name.trim(), code: o.code.trim(),
        info: { project: o.project.trim() || o.name.trim(), agentName: o.agentName, safetyName: o.safetyName, writer: o.agentName, start: D.today(), hoursPerDay: 8, trades: DEFAULT_TRADES.slice(0, 6) },
      }));
      await modal({ title: '현장이 등록되었습니다', body: h('div', { class: 'center' }, h('div', null, s.name), h('div', { class: 'huge' }, s.code), h('div', { class: 'muted' }, '현장 담당자에게 이 코드를 알려 주세요.')) });
      route();
    } catch (e) {}
  }
  async function changeHq() {
    const v = await promptBox('새 본사 코드', '', { inputmode: 'numeric', hint: '숫자 4~8자리. 바꾸면 지금 쓰는 기기도 새 코드로 다시 접속됩니다.' });
    if (!v) return;
    try {
      await busy('변경 중…', () => API.setHqCode(v.trim()));
      API.setCode(v.trim()); localStorage.setItem(SESSION, JSON.stringify({ code: v.trim() }));
      toast('본사 코드를 변경했습니다');
    } catch (e) {}
  }

  // ---------------- 현장 홈 ----------------
  async function screenSite(id, q) {
    const date = q.get('date') || D.today();
    const body = h('div', { class: 'content' }, h('div', { class: 'empty' }, '불러오는 중…'));
    let site;
    try { site = await getSite(id); } catch (e) { setScreen(bar('오류', { back: homeHash() }), errBox(e)); return; }
    setScreen(bar(site.name, { back: isHQ() ? `#/hq?tab=day&date=${date}` : null, sub: (site.info && site.info.project) || '' }), body);
    try {
      const month = D.month(date);
      const docs = await API.docs({ site: id, from: D.monthFirst(month), to: D.monthLast(month) });
      body.innerHTML = '';
      body.appendChild(dateBar(date, (d) => go(`#/site/${id}?date=${d}`)));
      FORM_ORDER.forEach((t) => {
        const f = FORMS[t];
        const day = docs.filter((d) => d.type === t && d.doc_date === date);
        const mon = docs.filter((d) => d.type === t);
        let status, acts;
        if (f.oncePerDay) {
          status = day.length ? h('span', { class: 'pill ok' }, '✓ 작성됨') : h('span', { class: 'pill no' }, '미작성');
          acts = [
            h('button', { class: 'btn ' + (day.length ? '' : 'primary'), onclick: () => go(day.length ? `#/edit/${id}/${t}/${day[0].id}` : `#/edit/${id}/${t}/new?date=${date}`) }, day.length ? '수정' : '작성'),
            day.length ? h('button', { class: 'btn', onclick: () => go(`#/print?ids=${day[0].id}`) }, '출력') : null,
          ];
        } else {
          status = h('span', { class: 'pill ' + (day.length ? 'ok' : 'none') }, `이날 ${day.length}건 · 이달 ${mon.length}건`);
          acts = [
            h('button', { class: 'btn primary', onclick: () => go(`#/edit/${id}/${t}/new?date=${date}`) }, '+ 새로'),
            day.length ? h('button', { class: 'btn', onclick: () => go(`#/print?ids=${day.map((x) => x.id).join(',')}`) }, '이날 출력') : null,
          ];
        }
        acts.push(h('button', { class: 'btn', onclick: () => go(`#/list/${id}/${t}?month=${month}`) }, f.monthly ? '월별' : '목록'));
        body.appendChild(h('div', { class: 'card form-card' },
          h('div', { class: 'fc-top' }, h('span', { class: 'fic' }, f.icon),
            h('div', { class: 'fc-name' }, h('b', null, f.name), h('div', { class: 'muted sm' }, f.freq + ' · ' + f.desc)), status),
          h('div', { class: 'fc-acts' }, acts)));
      });
      body.appendChild(h('div', { class: 'card-actions center' },
        h('button', { class: 'btn', onclick: () => batchPrint(site, date) }, '🖨 기간 모아서 출력'),
        h('button', { class: 'btn', onclick: () => go('#/settings/' + id) }, '⚙ 현장 설정')));
      if (!isHQ()) body.appendChild(h('div', { class: 'muted sm center pad' }, `현장 코드 ${site.code}`));
    } catch (e) { body.innerHTML = ''; body.appendChild(errBox(e)); }
  }
  async function batchPrint(site, date) {
    const o = { type: FORMS.daily.name, from: D.monthFirst(D.month(date)), to: date };
    const body = h('div', null,
      F.chips(o, 'type', '양식', FORM_ORDER.map((t) => FORMS[t].short || FORMS[t].name)),
      F.row(F.text(o, 'from', '시작일', { type: 'date' }), F.text(o, 'to', '종료일', { type: 'date' })));
    const ok = await modal({ title: '기간 모아서 출력', body, buttons: [{ text: '취소', value: false }, { text: '출력 화면', value: true, primary: true }] });
    if (!ok) return;
    const t = FORM_ORDER.find((k) => (FORMS[k].short || FORMS[k].name) === o.type) || o.type;
    go(`#/print?site=${site.id}&type=${t}&from=${o.from}&to=${o.to}`);
  }

  // ---------------- 목록 ----------------
  async function screenList(id, type, q) {
    const f = FORMS[type]; const month = q.get('month') || D.month();
    const site = await getSite(id).catch(() => null);
    const body = h('div', { class: 'content' }, h('div', { class: 'empty' }, '불러오는 중…'));
    setScreen(bar(f.name, { back: `#/site/${id}`, sub: site && site.name }), body);
    try {
      const docs = await API.docs({ site: id, type, from: D.monthFirst(month), to: D.monthLast(month) });
      body.innerHTML = '';
      body.appendChild(monthBar(month, (m) => go(`#/list/${id}/${type}?month=${m}`)));
      body.appendChild(h('div', { class: 'card-actions' },
        h('button', { class: 'btn primary', onclick: () => go(`#/edit/${id}/${type}/new?date=${month === D.month() ? D.today() : D.monthFirst(month)}`) }, '+ 새로 작성'),
        docs.length ? h('button', { class: 'btn', onclick: () => go(`#/print?site=${id}&type=${type}&from=${D.monthFirst(month)}&to=${D.monthLast(month)}`) }, `🖨 ${D.monthKo(month)} 전체 출력 (${docs.length}건)`) : null));
      if (f.monthly) body.appendChild(h('div', { class: 'hint pad' }, '월말에 [전체 출력] → PDF로 저장해서 본사에 보고하세요. 본사에서도 같은 화면으로 바로 볼 수 있습니다.'));
      if (!docs.length) body.appendChild(h('div', { class: 'empty' }, '이 달에 작성한 서류가 없습니다'));
      docs.slice().reverse().forEach((d) => body.appendChild(h('div', { class: 'card doc-row' },
        h('div', { class: 'dr-main', onclick: () => go(`#/print?ids=${d.id}`) }, h('b', null, D.short(d.doc_date)), h('span', { class: 'muted' }, d.title || '')),
        h('button', { class: 'btn sm', onclick: () => go(`#/edit/${id}/${type}/${d.id}`) }, '수정'))));
    } catch (e) { body.innerHTML = ''; body.appendChild(errBox(e)); }
  }

  // ---------------- 작성 / 수정 ----------------
  async function screenEdit(siteId, type, docId, q) {
    const f = FORMS[type];
    if (!f) { go(homeHash()); return; }
    let site, doc;
    try {
      site = await getSite(siteId);
      if (docId === 'new') {
        doc = { id: null, site_id: siteId, type, doc_date: q.get('date') || D.today(), title: '', data: null };
        if (f.oncePerDay) {
          const ex = await API.docs({ site: siteId, type, from: doc.doc_date, to: doc.doc_date });
          if (ex.length) { location.replace(`#/edit/${siteId}/${type}/${ex[0].id}`); return; }
        }
      } else {
        doc = await busy('불러오는 중…', () => API.doc(docId));
        if (!doc) throw new Error('서류를 찾을 수 없습니다');
      }
    } catch (e) { setScreen(bar(f.name, { back: `#/site/${siteId}` }), errBox(e)); return; }

    F.site = site;
    const isNew = !doc.id;
    const ctx = {
      site, history: {},
      get date() { return doc.doc_date; },
      sameDayList: async (t) => API.docs({ site: siteId, type: t, from: doc.doc_date, to: doc.doc_date, full: true }),
      sameDay: async (t) => (await ctx.sameDayList(t))[0] || null,
      lastOf: async (t) => (await API.docs({ site: siteId, type: t, to: doc.doc_date, full: true, limit: 2 })).find((x) => x.id !== doc.id) || null,
      rerender: () => drawBody(),
    };
    if (!doc.data) {
      doc.data = f.blank(Object.assign({}, ctx, { date: doc.doc_date }));
      if (f.onNew) await f.onNew(doc, ctx).catch(() => {});
    }
    if (f.history) {
      try { ctx.history = f.history(await API.docs({ site: siteId, type, full: true, limit: 10 })); } catch (e) {}
    }

    // 임시저장 (휴대폰 전화·화면 꺼짐 대비)
    const keyOf = () => `draft:${siteId}:${type}:${doc.id || 'new:' + doc.doc_date}`;
    let dkey = keyOf();
    let dirty = false, tmr = null;
    const saved = h('span', { class: 'saved-ind' }, isNew ? '새 서류' : '저장됨');
    F.onChange = () => {
      dirty = true; saved.textContent = '저장 안 됨'; saved.className = 'saved-ind warn';
      clearTimeout(tmr);
      tmr = setTimeout(() => { try { localStorage.setItem(dkey, JSON.stringify({ t: Date.now(), doc_date: doc.doc_date, data: doc.data })); } catch (e) {} }, 500);
    };
    try {
      const dr = JSON.parse(localStorage.getItem(dkey) || 'null');
      if (dr && (!doc.updated_at || dr.t > Date.parse(doc.updated_at))) {
        if (await confirmBox('저장하지 않고 닫았던 작성 내용이 있습니다.\n이어서 작성할까요?', '이어서 작성')) { doc.data = dr.data; doc.doc_date = dr.doc_date || doc.doc_date; dirty = true; }
        else localStorage.removeItem(dkey);
      }
    } catch (e) {}

    // 날짜 바꾸기: 저장한 서류는 그대로 두고 그 날짜 서류를 열거나 새로 작성 (덮어쓰기 방지)
    const setDate = (v) => {
      if (!doc.id) { try { localStorage.removeItem(dkey); } catch (e) {} }
      doc.doc_date = v; dateInp.value = v; wd.textContent = D.wd(v) + '요일';
      if (!doc.id) dkey = keyOf();
      F.changed();
    };
    const sameDateDoc = async (v) => (f.oncePerDay ? (await API.docs({ site: siteId, type, from: v, to: v })).find((x) => x.id !== doc.id) : null);
    // 저장 안 한 내용이 있을 때 묻기: 저장 후 ○○ / 저장하지 않고 ○○ / 취소
    const askUnsaved = (title, label, extra) => modal({
      title, stack: true,
      body: h('div', { class: 'warn-box' }, '⚠ 저장하지 않은 내용이 있습니다.\n저장하지 않고 이동하면 지금 입력한 내용은 지워집니다.'),
      buttons: [
        { text: `저장 후 ${label}`, value: 'save', primary: true },
        { text: `저장하지 않고 ${label}`, value: 'discard', cls: 'danger-o' },
        { text: '취소', value: null },
        extra || null,
      ].filter(Boolean),
    });
    const discard = () => { clearTimeout(tmr); try { localStorage.removeItem(dkey); } catch (e) {} dirty = false; };
    // 날짜 바꾸기: 지금 서류는 그대로 두고 그 날짜 서류를 열거나 새로 작성 (덮어쓰기 방지)
    const dateInp = h('input', {
      type: 'date', class: 'inp date', value: doc.doc_date,
      onchange: async (e) => {
        const v = e.target.value; const cur = doc.doc_date;
        e.target.value = cur; // 결정할 때까지 원래 날짜로 둠
        if (!v || v === cur) return;
        try {
          const ex = await sameDateDoc(v);
          const target = ex ? `#/edit/${siteId}/${type}/${ex.id}` : `#/edit/${siteId}/${type}/new?date=${v}`;
          const label = `${D.short(v)} ${ex ? '서류 열기' : '새로 작성'}`;
          const moveBtn = ex ? null : { text: `날짜를 잘못 넣었나요? 이 서류의 날짜를 ${D.short(v)}로 바꾸기`, value: 'move', link: true };
          let c;
          if (dirty) c = await askUnsaved(`${D.short(v)}로 날짜 변경`, label, moveBtn);
          else if (!doc.id) c = 'go'; // 아무것도 안 적은 새 서류 → 바로 이동
          else c = await modal({
            title: `${D.short(v)}로 날짜 변경`, stack: true,
            body: h('div', { class: 'info-box' }, `지금 서류(${D.short(cur)})는 저장되어 있습니다.\n${D.short(v)} ${f.name}를 ${ex ? '엽니다' : '새로 작성합니다'}.`),
            buttons: [{ text: label, value: 'go', primary: true }, { text: '취소', value: null }, moveBtn].filter(Boolean),
          });
          if (c === 'save') { if (!(await save(false))) return; go(target); }
          else if (c === 'discard') { discard(); go(target); }
          else if (c === 'go') { dirty = false; go(target); }
          else if (c === 'move') { setDate(v); toast(`날짜를 ${D.short(v)}로 바꿨습니다. [저장]을 눌러야 반영됩니다`); }
        } catch (err) { toast(err.message || String(err), 'err'); }
      },
    });
    const wd = h('span', { class: 'dwd' }, D.wd(doc.doc_date) + '요일');
    const loadPrev = async () => {
      try {
        const prev = await busy('찾는 중…', async () => (await API.docs({ site: siteId, type, to: D.add(doc.doc_date, f.oncePerDay ? -1 : 0), full: true, limit: 3 })).find((x) => x.id !== doc.id));
        if (!prev) { toast('이전에 작성한 서류가 없습니다'); return; }
        if (!(await confirmBox(`${D.short(prev.doc_date)} 내용을 불러옵니다.\n지금 입력한 내용은 바뀝니다. (사진·서명은 새로 넣어야 합니다)`, '불러오기'))) return;
        doc.data = f.fromPrev(prev.data || {}, ctx);
        F.changed(); drawBody(); toast('불러왔습니다. 오늘 바뀐 부분만 고치세요.');
      } catch (e) {}
    };
    const body = h('div', { class: 'editor' });
    function drawBody() { body.innerHTML = ''; body.appendChild(f.editor(doc, ctx)); }
    drawBody();

    async function save(thenPrint) {
      try {
        if (f.beforeSave) f.beforeSave(doc, ctx);
        doc.title = f.title(doc).slice(0, 200);
        if (f.oncePerDay) {
          const ex = await sameDateDoc(doc.doc_date);
          if (ex) { toast(`${D.short(doc.doc_date)} ${f.name}가 이미 있어 저장하지 않았습니다. 날짜를 확인해 주세요`, 'err'); return false; }
        }
        const r = await busy('저장 중…', () => API.saveDoc({ id: doc.id, site_id: siteId, type, doc_date: doc.doc_date, title: doc.title, data: doc.data }));
        clearTimeout(tmr); localStorage.removeItem(dkey);
        dirty = false; doc.id = r.id; doc.updated_at = r.updated_at; dkey = keyOf();
        saved.textContent = '저장됨'; saved.className = 'saved-ind';
        toast(`${D.short(doc.doc_date)} 저장했습니다`, 'ok');
        if (thenPrint) go(`#/print?ids=${r.id}`);
        else history.replaceState(null, '', `#/edit/${siteId}/${type}/${r.id}`);
        return true;
      } catch (e) { return false; }
    }
    async function del() {
      if (!(await confirmBox(`이 ${f.name}를 삭제할까요?\n삭제하면 되돌릴 수 없습니다.`, '삭제', true))) return;
      try { await busy('삭제 중…', () => API.deleteDoc(doc.id)); clearTimeout(tmr); localStorage.removeItem(dkey); toast('삭제했습니다'); dirty = false; go(`#/site/${siteId}?date=${doc.doc_date}`); } catch (e) {}
    }
    const back = async () => {
      if (dirty) {
        const c = await askUnsaved('나가기', '나가기');
        if (c === 'save') { if (!(await save(false))) return; }
        else if (c === 'discard') discard();
        else return;
      }
      dirty = false; go(`#/site/${siteId}?date=${doc.doc_date}`);
    };
    window.onbeforeunload = () => (dirty ? '저장하지 않은 내용이 있습니다' : undefined);

    setScreen(
      h('header', { class: 'topbar' }, h('button', { class: 'iconbtn', onclick: back }, '‹'),
        h('div', { class: 'ttl' }, h('div', { class: 't1' }, f.name), h('div', { class: 't2' }, site.name)), saved),
      h('div', { class: 'content' },
        h('div', { class: 'edit-head' },
          h('div', { class: 'dwrap' }, dateInp, wd),
          f.fromPrev ? h('button', { class: 'btn', onclick: loadPrev }, '↺ 이전 내용 불러오기') : null),
        body,
        h('div', { class: 'spacer' })),
      h('div', { class: 'bottombar' },
        doc.id ? h('button', { class: 'btn danger-o', onclick: del }, '삭제') : null,
        h('button', { class: 'btn', onclick: () => save(true) }, '저장·출력'),
        h('button', { class: 'btn primary', onclick: () => save(false) }, '저장')));
  }

  // ---------------- 출력 ----------------
  async function screenPrint(q) {
    const back = q.get('back') ? decodeURIComponent(q.get('back')) : null;
    const pagesEl = h('div', { class: 'pages' });
    const opts = {};
    const tb = h('div', { class: 'print-bar no-print' });
    setScreen(tb, h('div', { class: 'pages-wrap' }, pagesEl));
    let docs = [];
    try {
      await busy('출력 화면 만드는 중…', async () => {
        if (q.get('ids')) {
          docs = (await Promise.all(q.get('ids').split(',').filter(Boolean).map((id) => API.doc(id)))).filter(Boolean);
        } else {
          docs = await API.docs({ site: q.get('site') || null, type: q.get('type') || null, from: q.get('from'), to: q.get('to'), full: true });
        }
        docs.sort((a, b) => a.doc_date.localeCompare(b.doc_date) || String(a.created_at).localeCompare(String(b.created_at)));
        if (isHQ()) S.sites = await API.sites();
      });
    } catch (e) { pagesEl.appendChild(errBox(e)); }
    const siteOf = (d) => (isHQ() ? S.sites.find((s) => s.id === d.site_id) : S.site) || { name: d.site_name, info: {} };
    const types = [...new Set(docs.map((d) => d.type))];
    const firstSite = docs[0] ? siteOf(docs[0]) : null;
    const backHash = back || (docs.length === 1 ? `#/site/${docs[0].site_id}?date=${docs[0].doc_date}` : firstSite ? `#/site/${firstSite.id}` : homeHash());
    types.forEach((t) => (FORMS[t].printOpts || []).forEach((o) => (opts[o.key] = o.def)));

    async function draw() {
      pagesEl.innerHTML = '';
      if (!docs.length) { pagesEl.appendChild(h('div', { class: 'empty' }, '출력할 서류가 없습니다')); return; }
      const totalsCache = {};
      const html = [];
      for (const t of FORM_ORDER) {
        const f = FORMS[t]; const list = docs.filter((d) => d.type === t); if (!list.length) continue;
        if (f.renderMany) {
          const bySite = {};
          list.forEach((d) => (bySite[d.site_id] = bySite[d.site_id] || []).push(d));
          Object.values(bySite).forEach((l) => html.push(...f.renderMany(l, { siteOf, opts })));
          continue;
        }
        for (const d of list) {
          let totals = null;
          if (f.needsTotals) {
            const key = d.site_id + d.doc_date;
            totals = totalsCache[key] || (totalsCache[key] = await API.totals(d.site_id, d.doc_date).catch(() => null));
          }
          html.push(...f.render(d, { site: siteOf(d), totals, opts, siteOf }));
        }
      }
      pagesEl.innerHTML = html.join('');
      fit();
    }
    function fit() {
      const w = Math.min(window.innerWidth, document.documentElement.clientWidth) - 16;
      const pw = 794; // A4 폭(px)
      pagesEl.style.zoom = w < pw ? (w / pw).toFixed(3) : '';
    }
    window.onresize = fit;

    const label = types.length === 1 ? FORMS[types[0]].name : '서류';
    const doPrint = async () => {
      await busy('사진 준비 중…', () => Promise.all([...pagesEl.querySelectorAll('img')].map((im) => (im.complete ? 0 : new Promise((r) => { im.onload = im.onerror = r; })))));
      const old = document.title;
      document.title = `${firstSite ? firstSite.name + '_' : ''}${label}_${docs[0] ? docs[0].doc_date : ''}${docs.length > 1 ? '~' + docs[docs.length - 1].doc_date : ''}`;
      window.print();
      setTimeout(() => (document.title = old), 1000);
    };
    const optEls = [];
    types.forEach((t) => (FORMS[t].printOpts || []).forEach((o) => optEls.push(h('label', { class: 'chk' },
      h('input', { type: 'checkbox', checked: opts[o.key], onchange: (e) => { opts[o.key] = e.target.checked; draw(); } }), o.label))));
    [
      h('button', { class: 'iconbtn', onclick: () => go(backHash) }, '‹'),
      h('div', { class: 'ttl' }, h('div', { class: 't1' }, `${label} 출력`), h('div', { class: 't2' }, docs.length ? `${docs.length}건 · ${firstSite ? firstSite.name : ''}` : '')),
      docs.length === 1 ? h('button', { class: 'btn sm', onclick: () => go(`#/edit/${docs[0].site_id}/${docs[0].type}/${docs[0].id}`) }, '수정') : null,
      h('button', { class: 'btn primary', onclick: doPrint }, '🖨 인쇄 / PDF'),
      optEls.length ? h('div', { class: 'print-opts' }, optEls) : null,
      h('div', { class: 'print-tip' }, 'PDF로 저장: 인쇄 화면에서 프린터를 "PDF로 저장"으로 고르세요. 용지 A4, 여백 "없음", 배율 100%.'),
    ].forEach((x) => x && tb.appendChild(x));
    await draw();
  }

  // ---------------- 현장 설정 ----------------
  async function screenSettings(id) {
    let site;
    try { site = await getSite(id); } catch (e) { setScreen(bar('설정', { back: homeHash() }), errBox(e)); return; }
    const s = JSON.parse(JSON.stringify(site));
    const info = s.info = s.info || {};
    info.signs = info.signs || {}; info.base = info.base || {};
    const toLines = (m) => Object.entries(m || {}).map(([k, v]) => `${k}=${v}`).join('\n');
    const fromLines = (t) => { const o = {}; String(t || '').split('\n').forEach((l) => { const i = l.lastIndexOf('='); if (i > 0) { const k = l.slice(0, i).trim(); const v = parseFloat(l.slice(i + 1)); if (k && isFinite(v)) o[k] = v; } }); return o; };
    const baseTxt = { workers: toLines(info.base.workers), equip: toLines(info.base.equip), mats: toLines(info.base.mats) };
    let dirty = false; F.onChange = () => (dirty = true); F.site = s;
    const tgt = {};
    const calcTarget = () => {
      const days = info.start && info.end ? D.days(info.start, info.end) : 0;
      const avg = parseFloat(tgt.avg) || 0; const hpd = parseFloat(info.hoursPerDay) || 8;
      if (!days || !avg) { toast('공사기간(시작·종료)과 평균 인원을 넣어 주세요'); return; }
      info.safetyTarget = String(days * avg * hpd); tInp.querySelector('input').value = info.safetyTarget; F.changed();
      toast(`${days}일 × ${avg}명 × ${hpd}시간 = ${info.safetyTarget}시간`);
    };
    const tInp = F.text(info, 'safetyTarget', '무재해 목표시간 (시간)', { inputmode: 'numeric' });
    s.activeTxt = s.active ? '사용중' : '종료';
    const content = h('div', { class: 'content editor' },
      isHQ() ? F.section('현장 (본사만 수정)', [
        F.text(s, 'name', '현장명 (짧게)'),
        F.text(s, 'code', '현장 코드 (숫자 4~8자리)', { inputmode: 'numeric' }),
        F.chips(s, 'activeTxt', '상태', ['사용중', '종료'], { onPick: (v) => (s.active = v === '사용중') }),
      ]) : null,
      F.section('출력에 들어가는 정보', [
        F.text(info, 'project', '계약공사명 (양식 상단에 출력)'),
        F.row(F.text(info, 'agentName', '현장대리인(소장)'), F.text(info, 'safetyName', '안전관리자')),
        F.row(F.text(info, 'staffName', '담당'), F.text(info, 'writer', '작업일보 작성자 기본값')),
      ]),
      F.section('저장된 서명 (매일 서류에 한 번에 넣기)', [
        h('div', { class: 'hint' }, '여기에 서명을 저장해 두면 각 서류의 결재칸에서 "저장된 서명 넣기"로 바로 넣을 수 있습니다.'),
        h('div', { class: 'sign-grid three' },
          F.sign(info.signs, 'agent', '현장대리인(소장)', { name: () => info.agentName }),
          F.sign(info.signs, 'safety', '안전관리자', { name: () => info.safetyName }),
          F.sign(info.signs, 'staff', '담당', { name: () => info.staffName })),
      ]),
      F.section('자주 쓰는 목록', [
        F.lines(info, 'trades', '직종 목록 (작업일보·안전일지 빠른추가)', { rows: 5 }),
        F.lines(info, 'equipList', '장비 목록 — "장비명|규격" 형식', { rows: 4, hint: '예) 카고크레인|5TON' }),
      ]),
      F.section('무재해 시간', [
        F.row(F.text(info, 'start', '공사 시작일', { type: 'date' }), F.text(info, 'end', '공사 종료일', { type: 'date' })),
        F.row(F.text(info, 'hoursPerDay', '1인 하루 근무시간', { inputmode: 'numeric', placeholder: '8' }), F.text(tgt, 'avg', '평균 인원 (계산용)', { inputmode: 'numeric' })),
        h('button', { type: 'button', class: 'btn sm', onclick: calcTarget }, '목표시간 계산 (공사일수 × 평균인원 × 시간)'),
        tInp,
        F.text(info.base, 'safetyHours', '앱 사용 전까지 쌓인 무재해 누계 (시간)', { inputmode: 'numeric', hint: '앱을 공사 도중부터 쓰는 경우에만 넣으세요' }),
      ]),
      F.section('작업일보 누계 시작값 (공사 도중부터 쓸 때)', [
        h('div', { class: 'hint' }, '앱 사용 전까지의 누계를 "이름=숫자" 로 한 줄씩 적으세요. 장비·자재는 "이름|규격=숫자".'),
        F.area(baseTxt, 'workers', '직종별 인원 누계', { rows: 3, placeholder: '형틀목공=35\n비계공=12' }),
        F.area(baseTxt, 'equip', '장비 누계', { rows: 2, placeholder: '카고크레인|5TON=4' }),
        F.area(baseTxt, 'mats', '자재 누계', { rows: 2 }),
      ], { open: false }));
    const save = async () => {
      info.base.workers = fromLines(baseTxt.workers); info.base.equip = fromLines(baseTxt.equip); info.base.mats = fromLines(baseTxt.mats);
      info.trades = (info.trades || []).filter(Boolean); info.equipList = (info.equipList || []).filter(Boolean);
      try {
        const payload = isHQ() ? { id: s.id, name: s.name, code: s.code, active: s.active, info } : { id: s.id, info };
        const r = await busy('저장 중…', () => API.saveSite(payload));
        if (isHQ()) { const i = S.sites.findIndex((x) => x.id === r.id); if (i >= 0) S.sites[i] = r; } else S.site = r;
        dirty = false; toast('저장했습니다', 'ok'); go(isHQ() ? '#/hq?tab=manage' : `#/site/${id}`);
      } catch (e) {}
    };
    const back = async () => { if (dirty && !(await confirmBox('저장하지 않고 나갈까요?', '나가기'))) return; go(isHQ() ? '#/hq?tab=manage' : `#/site/${id}`); };
    setScreen(
      h('header', { class: 'topbar' }, h('button', { class: 'iconbtn', onclick: back }, '‹'), h('div', { class: 'ttl' }, h('div', { class: 't1' }, '현장 설정'), h('div', { class: 't2' }, site.name)), h('span')),
      content, h('div', { class: 'spacer' }),
      h('div', { class: 'bottombar' }, h('button', { class: 'btn primary', onclick: save }, '설정 저장')));
  }

  // ---------------- 길 안내 (라우터) ----------------
  async function route() {
    window.onbeforeunload = null; window.onresize = null; F.onChange = () => {};
    loading(false);
    document.querySelectorAll('.overlay,.sign-overlay').forEach((x) => x.remove());
    const [path, qs] = location.hash.replace(/^#/, '').split('?');
    const p = path.split('/').filter(Boolean); const q = new URLSearchParams(qs || '');
    if (!S.role) {
      const sess = JSON.parse(localStorage.getItem(SESSION) || 'null');
      if (sess && sess.code) {
        try {
          const r = await busy('접속 중…', () => API.login(sess.code));
          if (r) { API.setCode(sess.code); S.role = r.role; S.site = r.site || null; if (r.role === 'hq') S.sites = await API.sites(); }
          else localStorage.removeItem(SESSION);
        } catch (e) {}
      }
      if (!S.role) { if (p[0] !== 'login') history.replaceState(null, '', '#/login'); return screenLogin(); }
    }
    document.body.classList.toggle('printing', p[0] === 'print');
    switch (p[0]) {
      case 'hq': return isHQ() ? screenHQ(q) : go(homeHash());
      case 'site': return screenSite(p[1], q);
      case 'list': return screenList(p[1], p[2], q);
      case 'edit': return screenEdit(p[1], p[2], p[3], q);
      case 'print': return screenPrint(q);
      case 'settings': return screenSettings(p[1]);
      default: return go(homeHash());
    }
  }
  window.addEventListener('hashchange', route);
  route();

  // 새 버전 확인: 인터넷 주소의 화면 파일이 바뀌었으면 한 번 새로고침 (휴대폰에 예전 화면이 남는 것 방지)
  (function checkUpdate() {
    const me = document.querySelector('script[src*="js/app.js"]');
    const cur = me && (me.getAttribute('src').match(/v=(\d+)/) || [])[1];
    if (!cur || location.protocol === 'file:') return;
    fetch(location.pathname, { cache: 'reload' }).then((r) => r.text()).then((t) => {
      const m = t.match(/js\/app\.js\?v=(\d+)/);
      if (m && m[1] !== cur && sessionStorage.getItem('seum_reloaded') !== m[1]) {
        sessionStorage.setItem('seum_reloaded', m[1]);
        location.reload();
      }
    }).catch(() => {});
  })();
})();
