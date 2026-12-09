// 화면 도우미 모음: 요소 만들기, 알림, 창, 날짜, 사진 줄이기, 터치 서명, 입력칸
(function () {
  // ---------- 요소 만들기 ----------
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const k in attrs) {
        const v = attrs[k];
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
        else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else if (k === 'html') el.innerHTML = v;
        else if (k in el && k !== 'list' && typeof v !== 'string') el[k] = v;
        else if (k === 'value') el.value = v;
        else el.setAttribute(k, v === true ? '' : v);
      }
    }
    add(el, kids);
    return el;
  }
  function add(el, kids) {
    for (const c of kids) {
      if (c == null || c === false) continue;
      if (Array.isArray(c)) add(el, c);
      else el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
    }
  }
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- 알림 / 창 ----------
  function toast(msg, type) {
    let box = document.getElementById('toasts');
    if (!box) { box = h('div', { id: 'toasts' }); document.body.appendChild(box); }
    const t = h('div', { class: 'toast ' + (type || '') }, msg);
    box.appendChild(t);
    setTimeout(() => t.classList.add('out'), 2600);
    setTimeout(() => t.remove(), 3000);
  }
  function modal({ title, body, buttons, wide, stack }) {
    return new Promise((resolve) => {
      const close = (v) => { ov.remove(); resolve(v); };
      const ov = h('div', { class: 'overlay', onclick: (e) => { if (e.target === ov) close(null); } },
        h('div', { class: 'modal' + (wide ? ' wide' : '') },
          title ? h('div', { class: 'modal-title' }, title) : null,
          h('div', { class: 'modal-body' }, body),
          h('div', { class: 'modal-btns' + (stack ? ' stack' : '') }, (buttons || [{ text: '확인', value: true, primary: true }]).map((b) =>
            h('button', { class: b.link ? 'linkbtn modal-link' : 'btn ' + (b.primary ? 'primary' : b.danger ? 'danger' : '') + (b.cls ? ' ' + b.cls : ''), onclick: () => close(typeof b.value === 'function' ? b.value() : b.value) }, b.text)))));
      document.body.appendChild(ov);
      const f = ov.querySelector('input,textarea'); if (f) setTimeout(() => f.focus(), 50);
    });
  }
  const confirmBox = (msg, okText, danger) => modal({ body: h('div', { class: 'pre' }, msg), buttons: [{ text: '취소', value: false }, { text: okText || '확인', value: true, primary: !danger, danger }] });
  const alertBox = (msg) => modal({ body: h('div', { class: 'pre' }, msg) });
  function promptBox(title, value, opts) {
    opts = opts || {};
    const inp = h('input', { class: 'inp', value: value || '', placeholder: opts.placeholder || '', inputmode: opts.inputmode || null });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok.click(); });
    const p = modal({ title, body: h('div', null, opts.hint ? h('div', { class: 'hint' }, opts.hint) : null, inp), buttons: [{ text: '취소', value: null }, { text: '확인', value: () => inp.value, primary: true }] });
    const ok = document.querySelector('.overlay:last-child .btn.primary');
    return p;
  }
  let loadingEl = null;
  function loading(on, text) {
    if (on) {
      if (!loadingEl) { loadingEl = h('div', { class: 'loading' }, h('div', { class: 'spinner' }), h('div', { class: 'loading-text' })); document.body.appendChild(loadingEl); }
      loadingEl.querySelector('.loading-text').textContent = text || '';
    } else if (loadingEl) { loadingEl.remove(); loadingEl = null; }
  }
  async function busy(text, fn) {
    loading(true, text);
    try { return await fn(); }
    catch (e) { console.error(e); toast(e.message || String(e), 'err'); throw e; }
    finally { loading(false); }
  }

  // ---------- 날짜 ----------
  const WD = ['일', '월', '화', '수', '목', '금', '토'];
  const D = {
    today: () => API.today(),
    parse: (s) => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); },
    iso: (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`,
    add: (s, n) => { const d = D.parse(s); d.setDate(d.getDate() + n); return D.iso(d); },
    wd: (s) => (s ? WD[D.parse(s).getDay()] : ''),
    ko: (s) => { if (!s) return ''; const d = D.parse(s); return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`; },
    short: (s) => { if (!s) return ''; const d = D.parse(s); return `${d.getMonth() + 1}/${d.getDate()}(${WD[d.getDay()]})`; },
    us: (s) => { if (!s) return ''; const d = D.parse(s); return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}/${d.getFullYear()}`; },
    month: (s) => String(s || D.today()).slice(0, 7),
    monthFirst: (m) => m + '-01',
    monthLast: (m) => { const [y, mm] = m.split('-').map(Number); return D.iso(new Date(y, mm, 0)); },
    monthAdd: (m, n) => { const [y, mm] = m.split('-').map(Number); const d = new Date(y, mm - 1 + n, 1); return D.iso(d).slice(0, 7); },
    monthKo: (m) => { const [y, mm] = m.split('-').map(Number); return `${y}년 ${mm}월`; },
    days: (a, b) => Math.round((D.parse(b) - D.parse(a)) / 86400000) + 1,
  };

  // ---------- 사진 줄이기 ----------
  async function compressImage(file) {
    const C = window.APP_CONFIG;
    const maxSide = C.PHOTO_MAX_SIDE || 1280, target = (C.PHOTO_TARGET_KB || 220) * 1024;
    let src;
    try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch (e) {
      src = await new Promise((res, rej) => {
        const img = new Image(); const url = URL.createObjectURL(file);
        img.onload = () => { URL.revokeObjectURL(url); res(img); };
        img.onerror = () => rej(new Error('이 사진 형식은 열 수 없습니다'));
        img.src = url;
      });
    }
    const w0 = src.width, h0 = src.height;
    let side = maxSide, blob = null;
    for (let round = 0; round < 3; round++) {
      const sc = Math.min(1, side / Math.max(w0, h0));
      const cv = document.createElement('canvas');
      cv.width = Math.round(w0 * sc); cv.height = Math.round(h0 * sc);
      const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height);
      cx.drawImage(src, 0, 0, cv.width, cv.height);
      for (let q = 0.72; q >= 0.45; q -= 0.09) {
        blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', q));
        if (blob.size <= target) return { blob, before: file.size, after: blob.size };
      }
      side = Math.round(side * 0.8);
    }
    return { blob, before: file.size, after: blob.size };
  }
  const kb = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + 'MB' : Math.round(n / 1024) + 'KB');

  // ---------- 터치 서명 ----------
  function signPad(opts) {
    opts = opts || {};
    return new Promise((resolve) => {
      let drawn = false, pts = [];
      const cv = h('canvas', { class: 'sign-canvas' });
      const close = (v) => { ov.remove(); document.body.classList.remove('noscroll'); resolve(v); };
      const ov = h('div', { class: 'sign-overlay' },
        h('div', { class: 'sign-head' },
          h('div', { class: 'sign-title' }, opts.title || '서명'),
          opts.name ? h('div', { class: 'sign-name' }, opts.name) : null),
        h('div', { class: 'sign-area' }, cv, h('div', { class: 'sign-guide' }, '이 칸 안에 손가락으로 서명하세요')),
        h('div', { class: 'sign-btns' },
          h('button', { class: 'btn', onclick: () => close(undefined) }, '취소'),
          h('button', { class: 'btn', onclick: clear }, '지우기'),
          opts.saved ? h('button', { class: 'btn', onclick: () => close(opts.saved) }, '저장된 서명') : null,
          opts.allowDelete ? h('button', { class: 'btn danger', onclick: () => close(null) }, '서명 삭제') : null,
          h('button', { class: 'btn primary', onclick: done }, '완료')));
      document.body.appendChild(ov); document.body.classList.add('noscroll');
      const ctx = cv.getContext('2d');
      const dpr = Math.max(1, window.devicePixelRatio || 1);
      function size() {
        const r = cv.getBoundingClientRect();
        cv.width = r.width * dpr; cv.height = r.height * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#111'; ctx.lineWidth = 3.2;
      }
      setTimeout(size, 30);
      function clear() { ctx.clearRect(0, 0, cv.width, cv.height); drawn = false; ov.querySelector('.sign-guide').style.display = ''; }
      const pos = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
      cv.addEventListener('pointerdown', (e) => {
        e.preventDefault(); cv.setPointerCapture(e.pointerId); pts = [pos(e)];
        ctx.beginPath(); ctx.arc(pts[0][0], pts[0][1], 1.4, 0, Math.PI * 2); ctx.fillStyle = '#111'; ctx.fill();
        drawn = true; ov.querySelector('.sign-guide').style.display = 'none';
      });
      cv.addEventListener('pointermove', (e) => {
        if (!pts.length) return; e.preventDefault();
        const p = pos(e); pts.push(p);
        if (pts.length >= 3) {
          const [a, b, c] = pts.slice(-3);
          ctx.beginPath();
          ctx.moveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
          ctx.quadraticCurveTo(b[0], b[1], (b[0] + c[0]) / 2, (b[1] + c[1]) / 2);
          ctx.stroke();
        }
      });
      const up = () => { pts = []; };
      cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
      function done() {
        if (!drawn) { toast('서명을 해 주세요'); return; }
        close(trimCanvas(cv));
      }
    });
  }
  function trimCanvas(cv) {
    const ctx = cv.getContext('2d');
    const { width: w, height: hh } = cv; const data = ctx.getImageData(0, 0, w, hh).data;
    let x0 = w, y0 = hh, x1 = 0, y1 = 0;
    for (let y = 0; y < hh; y += 2) for (let x = 0; x < w; x += 2) {
      if (data[(y * w + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 <= x0 || y1 <= y0) return null;
    const pad = 8; x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w, x1 + pad); y1 = Math.min(hh, y1 + pad);
    const sw = x1 - x0, sh = y1 - y0, sc = Math.min(1, 360 / sw, 160 / sh);
    const out = document.createElement('canvas'); out.width = Math.max(1, Math.round(sw * sc)); out.height = Math.max(1, Math.round(sh * sc));
    out.getContext('2d').drawImage(cv, x0, y0, sw, sh, 0, 0, out.width, out.height);
    return out.toDataURL('image/png');
  }

  // ---------- 입력칸 만들기 (data 객체와 바로 연결) ----------
  const F = {
    onChange: () => {},
    site: null, // 현재 현장 (저장된 서명, 사진 폴더용)
    changed() { F.onChange(); },
    field(label, input, hint) {
      return h('label', { class: 'field' }, label ? h('span', { class: 'lbl' }, label) : null, input, hint ? h('span', { class: 'hint' }, hint) : null);
    },
    text(o, k, label, opt) {
      opt = opt || {};
      const inp = h('input', {
        class: 'inp', type: opt.type || 'text', value: o[k] == null ? '' : o[k], placeholder: opt.placeholder || '',
        inputmode: opt.inputmode || null, list: opt.list || null,
        oninput: (e) => { o[k] = e.target.value; F.changed(); if (opt.onInput) opt.onInput(e.target.value); },
      });
      return F.field(label, inp, opt.hint);
    },
    area(o, k, label, opt) {
      opt = opt || {};
      const ta = h('textarea', {
        class: 'inp', rows: opt.rows || 3, placeholder: opt.placeholder || '',
        oninput: (e) => { o[k] = e.target.value; F.changed(); },
      });
      ta.value = o[k] || '';
      return F.field(label, ta, opt.hint);
    },
    lines(o, k, label, opt) {
      opt = opt || {};
      const ta = h('textarea', { class: 'inp', rows: opt.rows || 4, placeholder: opt.placeholder || '' });
      ta.value = (o[k] || []).join('\n');
      const cnt = h('span', { class: 'cnt' });
      const upd = () => {
        const arr = ta.value.split('\n').map((s) => s.replace(/\s+$/, ''));
        while (arr.length && !arr[arr.length - 1]) arr.pop();
        o[k] = arr; cnt.textContent = opt.max ? `${arr.length} / ${opt.max}줄` : `${arr.length}줄`;
        cnt.classList.toggle('over', !!opt.max && arr.length > opt.max);
      };
      ta.addEventListener('input', () => { upd(); F.changed(); });
      upd();
      return h('label', { class: 'field' }, h('span', { class: 'lbl' }, label, ' ', cnt), ta,
        h('span', { class: 'hint' }, opt.hint || '한 줄에 하나씩 적으세요'));
    },
    chips(o, k, label, options, opt) {
      opt = opt || {};
      const wrap = h('div', { class: 'chips' });
      const isOn = (v) => (opt.multi ? (o[k] || []).includes(v) : o[k] === v);
      const render = () => {
        wrap.innerHTML = '';
        options.forEach((v) => wrap.appendChild(h('button', {
          type: 'button', class: 'chip' + (isOn(v) ? ' on' : ''),
          onclick: () => {
            if (opt.multi) { const a = o[k] || []; o[k] = a.includes(v) ? a.filter((x) => x !== v) : a.concat(v); }
            else o[k] = isOn(v) && opt.toggle ? '' : v;
            render(); F.changed(); if (opt.onPick) opt.onPick(o[k]);
          },
        }, v)));
        if (opt.custom) {
          const custom = !opt.multi && o[k] && !options.includes(o[k]);
          wrap.appendChild(h('input', {
            class: 'inp chip-inp' + (custom ? ' on' : ''), placeholder: '직접입력', value: custom ? o[k] : '',
            oninput: (e) => { o[k] = e.target.value; wrap.querySelectorAll('.chip').forEach((c) => c.classList.remove('on')); F.changed(); },
          }));
        }
      };
      render();
      return F.field(label, wrap, opt.hint);
    },
    // 행 목록 (예: 직종/인원) cols: [{key,label,type:'text'|'num'|'step',flex,list,placeholder}]
    table(o, k, label, cols, opt) {
      opt = opt || {};
      if (!Array.isArray(o[k])) o[k] = [];
      const box = h('div', { class: 'rows' });
      const cnt = h('span', { class: 'cnt' });
      const render = () => {
        box.innerHTML = '';
        o[k].forEach((row, i) => {
          const r = h('div', { class: 'row-item' + (opt.wrapFirst ? ' wrapfirst' : '') + (cols.some((c) => c.full) ? ' haswide' : '') });
          cols.forEach((c) => {
            if (c.type === 'step') {
              const inp = h('input', { class: 'inp num', inputmode: 'decimal', value: row[c.key] == null ? '' : row[c.key], placeholder: c.placeholder || '0', oninput: (e) => { row[c.key] = e.target.value; F.changed(); opt.onChange && opt.onChange(); } });
              const step = (d) => { const n = (parseFloat(row[c.key]) || 0) + d; row[c.key] = String(Math.max(0, n)); inp.value = row[c.key]; F.changed(); opt.onChange && opt.onChange(); };
              r.appendChild(h('div', { class: 'stepper', style: { flex: c.flex || '0 0 auto' } },
                h('button', { type: 'button', class: 'sbtn', onclick: () => step(-1) }, '−'), inp,
                h('button', { type: 'button', class: 'sbtn', onclick: () => step(1) }, '+')));
            } else {
              r.appendChild(h('input', {
                class: 'inp' + (c.type === 'num' ? ' num' : '') + (c.full ? ' full' : ''), style: c.full ? null : { flex: c.flex || '1 1 0' }, value: row[c.key] == null ? '' : row[c.key],
                placeholder: c.placeholder || c.label, list: c.list || null, inputmode: c.type === 'num' ? 'decimal' : null,
                oninput: (e) => { row[c.key] = e.target.value; F.changed(); opt.onChange && opt.onChange(); },
              }));
            }
          });
          r.appendChild(h('button', { type: 'button', class: 'xbtn', title: '삭제', onclick: () => { o[k].splice(i, 1); render(); F.changed(); opt.onChange && opt.onChange(); } }, '×'));
          box.appendChild(r);
        });
        cnt.textContent = opt.max ? `${o[k].length} / ${opt.max}` : '';
        cnt.classList.toggle('over', !!opt.max && o[k].length > opt.max);
      };
      render();
      const addRow = (vals) => { o[k].push(Object.assign({}, vals || {})); render(); F.changed(); opt.onChange && opt.onChange(); const ins = box.querySelectorAll('.row-item:last-child input'); if (ins[0] && !vals) ins[0].focus(); };
      const quick = opt.quick && opt.quick.length ? h('div', { class: 'chips quick' }, h('span', { class: 'qlbl' }, '빠른추가'), opt.quick.map((q) => h('button', {
        type: 'button', class: 'chip sm', onclick: () => addRow(typeof q === 'object' ? q.vals : { [cols[0].key]: q }),
      }, typeof q === 'object' ? q.label : q))) : null;
      const el = h('div', { class: 'field' },
        h('span', { class: 'lbl' }, label, ' ', cnt),
        cols.length > 1 && !opt.wrapFirst ? h('div', { class: 'row-head' + (cols.some((c) => c.full) ? ' haswide' : '') }, cols.map((c) => h('span', { class: c.full ? 'full' : null, style: c.full ? null : { flex: c.type === 'step' ? '0 0 128px' : c.flex || '1 1 0' } }, c.label)), h('span', { style: { width: '34px' } })) : null,
        box, quick,
        h('button', { type: 'button', class: 'btn sm addbtn', onclick: () => addRow() }, '+ ' + (opt.addText || '줄 추가')),
        opt.hint ? h('span', { class: 'hint' }, opt.hint) : null);
      el.rerender = render;
      return el;
    },
    sign(o, k, label, opt) {
      opt = opt || {};
      const box = h('div', { class: 'sign-box' });
      const saved = () => (opt.savedKey && F.site && F.site.info && F.site.info.signs ? F.site.info.signs[opt.savedKey] : null);
      const render = () => {
        box.innerHTML = '';
        if (o[k]) box.appendChild(h('img', { src: o[k], alt: '서명' }));
        else box.appendChild(h('span', { class: 'ph' }, '터치하여 서명'));
      };
      box.addEventListener('click', async () => {
        const name = typeof opt.name === 'function' ? opt.name() : opt.name;
        const v = await signPad({ title: label, name, saved: saved(), allowDelete: !!o[k] });
        if (v === undefined) return;
        o[k] = v; render(); F.changed();
      });
      render();
      const quick = saved() ? h('button', { type: 'button', class: 'btn sm', onclick: () => { o[k] = saved(); render(); F.changed(); } }, '저장된 서명 넣기') : null;
      return h('div', { class: 'field sign-field' + (opt.compact ? ' compact' : '') }, h('span', { class: 'lbl' }, label), box, quick);
    },
    photo(o, k, label, opt) {
      opt = opt || {};
      const box = h('div', { class: 'photo-box' });
      const info = h('span', { class: 'hint' });
      const file = h('input', { type: 'file', accept: 'image/*', style: { display: 'none' } });
      const rm = h('button', { type: 'button', class: 'btn sm', onclick: () => { o[k] = ''; info.textContent = ''; render(); F.changed(); } }, '사진 빼기');
      const render = () => {
        box.innerHTML = '';
        if (o[k]) box.appendChild(h('img', { src: o[k], alt: label }));
        else box.appendChild(h('span', { class: 'ph' }, '📷 사진 선택 / 촬영'));
        rm.style.display = o[k] ? '' : 'none';
      };
      box.addEventListener('click', () => file.click());
      file.addEventListener('change', async () => {
        const f = file.files && file.files[0]; if (!f) return;
        try {
          await busy('사진 줄이는 중…', async () => {
            const r = await compressImage(f);
            loading(true, `올리는 중… (${kb(r.before)} → ${kb(r.after)})`);
            o[k] = await API.uploadPhoto(r.blob, F.site && F.site.id);
            info.textContent = `원본 ${kb(r.before)} → ${kb(r.after)}로 줄여 저장`;
          });
          render(); F.changed();
        } catch (e) {}
        file.value = '';
      });
      render();
      return h('div', { class: 'field' }, h('span', { class: 'lbl' }, label), box, file,
        h('div', { class: 'photo-acts' },
          rm, opt.extra || null),
        info);
    },
    section(title, kids, opt) {
      opt = opt || {};
      const d = h('details', { class: 'sec', open: opt.open !== false },
        h('summary', null, title, opt.badge ? h('span', { class: 'badge' }, opt.badge) : null),
        h('div', { class: 'sec-body' }, kids));
      return d;
    },
    row(...kids) { return h('div', { class: 'frow' }, kids); },
    datalist(id, items) {
      return h('datalist', { id }, [...new Set((items || []).filter(Boolean))].map((v) => h('option', { value: v })));
    },
  };

  window.UI = { h, esc, toast, modal, confirmBox, alertBox, promptBox, loading, busy, D, compressImage, signPad, F, kb };
})();
