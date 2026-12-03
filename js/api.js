// 데이터 저장/불러오기 담당 — 서버(Supabase) 또는 체험 모드(이 기기 저장)
(function () {
  const C = window.APP_CONFIG;
  const REMOTE = !!(C.SUPABASE_URL && C.SUPABASE_KEY);
  const BASE = (C.SUPABASE_URL || '').replace(/\/+$/, '');

  let code = null; // 현재 접속 코드

  // ---------------- 서버 모드 ----------------
  function headers(extra) {
    const h = Object.assign({ apikey: C.SUPABASE_KEY }, extra || {});
    if (C.SUPABASE_KEY.startsWith('eyJ')) h.Authorization = 'Bearer ' + C.SUPABASE_KEY;
    return h;
  }
  async function rpc(fn, args) {
    let r;
    try {
      r = await fetch(`${BASE}/rest/v1/rpc/${fn}`, {
        method: 'POST',
        headers: headers({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(args || {}),
      });
    } catch (e) {
      throw new Error('인터넷 연결을 확인해 주세요');
    }
    const txt = await r.text();
    if (!r.ok) {
      let m = '';
      try { m = JSON.parse(txt).message; } catch (e) {}
      throw new Error(m || '서버 오류 (' + r.status + ')');
    }
    return txt ? JSON.parse(txt) : null;
  }

  const Remote = {
    login: (c) => rpc('app_login', { p_code: c }),
    sites: () => rpc('app_sites', { p_code: code }),
    saveSite: (s) => rpc('app_site_save', { p_code: code, p_site: s }),
    setHqCode: (n) => rpc('app_hq_code', { p_code: code, p_new: n }),
    docs: (q) => rpc('app_docs', {
      p_code: code, p_site: q.site || null, p_type: q.type || null,
      p_from: q.from || null, p_to: q.to || null, p_full: !!q.full, p_limit: q.limit || 2000,
    }),
    doc: (id) => rpc('app_doc', { p_code: code, p_id: id }),
    saveDoc: (d) => rpc('app_doc_save', { p_code: code, p_doc: d }),
    deleteDoc: (id) => rpc('app_doc_delete', { p_code: code, p_id: id }),
    totals: (site, before) => rpc('app_totals', { p_code: code, p_site: site, p_before: before }),
    async uploadPhoto(blob, siteId) {
      const ext = blob.type === 'image/png' ? 'png' : 'jpg';
      const path = `${siteId || 'misc'}/${new Date().toISOString().slice(0, 7)}/${uuid()}.${ext}`;
      let r;
      try {
        r = await fetch(`${BASE}/storage/v1/object/photos/${path}`, {
          method: 'POST',
          headers: headers({ 'Content-Type': blob.type, 'x-upsert': 'false' }),
          body: blob,
        });
      } catch (e) {
        throw new Error('사진 올리기 실패 — 인터넷 연결을 확인해 주세요');
      }
      if (!r.ok) throw new Error('사진 올리기 실패 (' + r.status + ')');
      return `${BASE}/storage/v1/object/public/photos/${path}`;
    },
  };

  // ---------------- 체험 모드 (이 기기 localStorage) ----------------
  const KEY = 'seum_demo_v1';
  function load() {
    let db = null;
    try { db = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
    if (!db) {
      db = {
        hq_code: '0000',
        sites: [{
          id: uuid(), code: '1111', name: '예시현장 (체험용)', active: true, created_at: new Date().toISOString(),
          info: {
            project: '예시 근린생활시설 신축공사', agentName: '홍길동', safetyName: '홍길동', staffName: '',
            writer: '홍길동', start: today(), end: '', hoursPerDay: 8, safetyTarget: 10240,
            trades: ['현장관리자', '형틀목공', '철근공', '비계공', '장비'],
            equipList: ['카고크레인|5TON', '굴삭기|06W', '지게차|'],
          },
        }],
        docs: [],
      };
      save(db);
    }
    return db;
  }
  function save(db) {
    try { localStorage.setItem(KEY, JSON.stringify(db)); }
    catch (e) { throw new Error('체험 모드 저장 공간이 가득 찼습니다. 사진이 많으면 서버 연결 후 사용해 주세요.'); }
  }
  function auth() {
    const db = load();
    if (code && code === db.hq_code) return { role: 'hq', db };
    const s = db.sites.find((x) => x.code === code && x.active);
    if (s) return { role: 'site', sid: s.id, db };
    throw new Error('접속 코드가 올바르지 않습니다');
  }
  const wait = (v) => new Promise((res) => setTimeout(() => res(v), 60));
  const num = (v) => { const n = parseFloat(String(v == null ? '' : v).replace(/,/g, '').trim()); return isFinite(n) ? n : 0; };
  const strip = (d, full) => { const o = Object.assign({}, d); if (!full) o.data = null; return o; };

  const Local = {
    async login(c) {
      const db = load();
      if (c === db.hq_code) return wait({ role: 'hq' });
      const s = db.sites.find((x) => x.code === c && x.active);
      return wait(s ? { role: 'site', site: s } : null);
    },
    async sites() {
      const a = auth();
      return wait(a.role === 'hq' ? a.db.sites : a.db.sites.filter((s) => s.id === a.sid));
    },
    async saveSite(s) {
      const a = auth(); const db = a.db;
      if (a.role === 'site') {
        if (s.id !== a.sid) throw new Error('권한이 없습니다');
        const t = db.sites.find((x) => x.id === s.id); t.info = s.info || t.info; save(db); return wait(t);
      }
      let c = (s.code || '').trim();
      if (c) {
        if (!/^[0-9]{4,8}$/.test(c)) throw new Error('코드는 숫자 4~8자리로 정해 주세요');
        if (c === db.hq_code) throw new Error('본사 코드와 같은 코드는 쓸 수 없습니다');
        if (db.sites.some((x) => x.code === c && x.id !== s.id)) throw new Error('이미 다른 현장이 쓰는 코드입니다');
      }
      let t = s.id && db.sites.find((x) => x.id === s.id);
      if (!t) {
        while (!c || db.sites.some((x) => x.code === c) || c === db.hq_code) c = String(Math.floor(Math.random() * 1e6)).padStart(6, '0');
        t = { id: uuid(), code: c, name: s.name || '새 현장', info: s.info || {}, active: s.active !== false, created_at: new Date().toISOString() };
        db.sites.push(t);
      } else {
        if (c) t.code = c;
        if (s.name) t.name = s.name;
        if (s.info) t.info = s.info;
        if (typeof s.active === 'boolean') t.active = s.active;
      }
      save(db); return wait(t);
    },
    async setHqCode(n) {
      const a = auth(); if (a.role !== 'hq') throw new Error('권한이 없습니다');
      if (!/^[0-9]{4,8}$/.test(n)) throw new Error('코드는 숫자 4~8자리로 정해 주세요');
      if (a.db.sites.some((x) => x.code === n)) throw new Error('현장 코드와 겹칩니다');
      a.db.hq_code = n; save(a.db); return wait(true);
    },
    async docs(q) {
      const a = auth();
      const site = a.role === 'site' ? a.sid : q.site;
      const names = Object.fromEntries(a.db.sites.map((s) => [s.id, s.name]));
      let r = a.db.docs.filter((d) => (!site || d.site_id === site) && (!q.type || d.type === q.type) &&
        (!q.from || d.doc_date >= q.from) && (!q.to || d.doc_date <= q.to));
      r.sort((x, y) => (y.doc_date + y.created_at).localeCompare(x.doc_date + x.created_at));
      if (q.limit) r = r.slice(0, q.limit);
      return wait(r.map((d) => Object.assign(strip(d, q.full), { site_name: names[d.site_id] })));
    },
    async doc(id) {
      const a = auth();
      const d = a.db.docs.find((x) => x.id === id && (a.role === 'hq' || x.site_id === a.sid));
      if (!d) return wait(null);
      const s = a.db.sites.find((x) => x.id === d.site_id);
      return wait(Object.assign({}, d, { site_name: s && s.name }));
    },
    async saveDoc(d) {
      const a = auth(); const db = a.db;
      if (a.role === 'site' && d.site_id !== a.sid) throw new Error('권한이 없습니다');
      const now = new Date().toISOString();
      let t = d.id && db.docs.find((x) => x.id === d.id);
      if (t) {
        if (a.role === 'site' && t.site_id !== a.sid) throw new Error('권한이 없습니다');
        Object.assign(t, { doc_date: d.doc_date, title: d.title || '', data: d.data || {}, updated_at: now });
      } else {
        t = { id: d.id || uuid(), site_id: d.site_id, type: d.type, doc_date: d.doc_date, title: d.title || '', data: d.data || {}, created_at: now, updated_at: now };
        db.docs.push(t);
      }
      save(db); return wait(t);
    },
    async deleteDoc(id) {
      const a = auth(); const db = a.db;
      const i = db.docs.findIndex((x) => x.id === id && (a.role === 'hq' || x.site_id === a.sid));
      if (i >= 0) { db.docs.splice(i, 1); save(db); }
      return wait(i >= 0);
    },
    async totals(siteId, before) {
      const a = auth();
      const site = a.role === 'site' ? a.sid : siteId;
      const out = { workers: {}, equip: {}, mats: {}, safetyHours: 0, order: { workers: [], equip: [], mats: [] } };
      const add = (o, k, v) => { if (k) { if (!(k in o)) out.order[o === out.workers ? 'workers' : o === out.equip ? 'equip' : 'mats'].push(k); o[k] = (o[k] || 0) + num(v); } };
      a.db.docs.filter((d) => d.site_id === site && d.doc_date < before)
        .sort((x, y) => (x.doc_date + x.created_at).localeCompare(y.doc_date + y.created_at)).forEach((d) => {
        if (d.type === 'daily') {
          (d.data.workers || []).forEach((w) => add(out.workers, (w.trade || '').trim(), w.count));
          (d.data.equip || []).forEach((e) => (e.name || '').trim() && add(out.equip, e.name.trim() + '|' + (e.spec || '').trim(), e.today));
          (d.data.mats || []).forEach((m) => (m.name || '').trim() && add(out.mats, m.name.trim() + '|' + (m.spec || '').trim(), m.qty));
        } else if (d.type === 'safety') out.safetyHours += num(d.data.todayHours);
      });
      return wait(out);
    },
    async uploadPhoto(blob) {
      return new Promise((res, rej) => {
        const fr = new FileReader();
        fr.onload = () => res(fr.result);
        fr.onerror = () => rej(new Error('사진 읽기 실패'));
        fr.readAsDataURL(blob);
      });
    },
  };

  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });
  }
  function today() {
    const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 10);
  }

  const impl = REMOTE ? Remote : Local;
  window.API = Object.assign({}, impl, {
    REMOTE, uuid, today,
    setCode(c) { code = c; },
    getCode() { return code; },
  });
})();
