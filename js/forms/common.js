// 양식 공통 도우미 + 양식 등록부
(function () {
  const { esc, D } = UI;
  window.FORMS = {};
  window.FORM_ORDER = ['daily', 'safety', 'patrol', 'tbm', 'ppe', 'edu', 'meeting'];

  const P = {
    esc,
    // 빈칸이면 공백 유지
    t: (v) => (v == null || v === '' ? '' : esc(v)),
    n: (v) => { const x = P.num(v); return x ? String(Math.round(x * 100) / 100) : ''; },
    num: (v) => { const x = parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return isFinite(x) ? x : 0; },
    sig: (src, cls) => (src ? `<img class="sig ${cls || ''}" src="${esc(src)}" alt="">` : ''),
    photo: (src) => (src ? `<img class="ph-img" src="${esc(src)}" alt="">` : ''),
    // 선택된 항목에 동그라미
    circ: (label, on) => (on ? `<span class="circ">${esc(label)}</span>` : esc(label)),
    page: (inner, cls) => `<div class="page ${cls || ''}">${inner}</div>`,
    cols: (arr) => `<colgroup>${arr.map((w) => `<col style="width:${w}%">`).join('')}</colgroup>`,
    pct: (arr) => { const s = arr.reduce((a, b) => a + b, 0); return arr.map((w) => (w / s) * 100); },
    sp: (s) => esc(s).split('').join(' '), // 글자 사이 띄우기
    lines: (text) => esc(text || '').replace(/\n/g, '<br>'),
    date: D,
    siteProject: (site) => (site && site.info && site.info.project) || (site && site.name) || '',
  };
  window.P = P;

  // 같은 이름의 기본값 목록 (현장 설정 + 기본)
  window.DEFAULT_TRADES = ['현장관리자', '보통인부', '형틀목공', '철근공', '비계공', '조적공', '미장공', '방수공', '도장공', '전기', '설비', '용접공', '신호수', '장비'];
  window.WEATHER = ['맑음', '흐림', '구름많음', '비', '눈'];
})();
