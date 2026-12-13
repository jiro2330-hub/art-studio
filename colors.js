/* 색 선택 시스템 — Procreate(디스크·클래식·하모니·값·팔레트·기록)와
   Clip Studio(색상환·슬라이더·중간색·색 세트) 방식을 참고해 iPad 터치에 맞게 구성
   - 주 색 / 보조 색, 최근 색 기록, 자연색 팔레트, 내 팔레트(기기 저장) */
'use strict';

/* ---------- 색 변환 ---------- */
function hexToRgbArr(hex) {
  let h = String(hex).replace('#', '').trim();
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16);
  return isNaN(n) ? [0, 0, 0] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6; else if (max === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  return { h, s: max ? d / max : 0, v: max };
}
function hsvToRgb(h, s, v) {
  h = ((h % 360) + 360) % 360;
  const c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c;
  let r, g, b;
  if (h < 60) [r, g, b] = [c, x, 0]; else if (h < 120) [r, g, b] = [x, c, 0]; else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c]; else if (h < 300) [r, g, b] = [x, 0, c]; else [r, g, b] = [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}
function hsvToHex(h, s, v) { return rgbToHex(hsvToRgb(h, s, v)); }

/* ---------- 넓은 색 영역 (Display P3) ----------
   P3 모드에서는 앱의 '작업 색' 숫자를 P3 좌표로 다룬다. 화면·붓에 칠할 때는 color(display-p3 …)로 넘김.
   sRGB로 정의된 색(자연색 팔레트·기본 견본·사진 색)은 고를 때 P3 좌표로 변환해 같은 색으로 보이게 함 */
const M_SRGB_TO_P3 = [[0.8224621, 0.1775380, 0.0000000], [0.0331941, 0.9668058, 0.0000000], [0.0170827, 0.0723974, 0.9105199]];
const M_P3_TO_SRGB = [[1.2249401, -0.2249404, 0.0000000], [-0.0420569, 1.0420571, 0.0000000], [-0.0196376, -0.0786361, 1.0982735]];
function convertHexSpace(hex, toP3) {
  const lin = hexToRgbArr(hex).map(srgbToLinear); // P3도 sRGB와 같은 감마 곡선을 씀
  const M = toP3 ? M_SRGB_TO_P3 : M_P3_TO_SRGB;
  return rgbToHex(M.map(row => linearToSrgb(row[0] * lin[0] + row[1] * lin[1] + row[2] * lin[2])));
}
function srgbToWork(hex) { return WIDE ? convertHexSpace(hex, true) : hex; }
function cssRGBA(r, g, b, a) {
  if (!WIDE) return `rgba(${r},${g},${b},${a})`;
  return `color(display-p3 ${(r / 255).toFixed(4)} ${(g / 255).toFixed(4)} ${(b / 255).toFixed(4)} / ${a})`;
}
// 작업 색(hex)을 화면·캔버스에 쓸 CSS 색으로
function cssColor(hex, a = 1) { const [r, g, b] = hexToRgbArr(hex); return cssRGBA(r, g, b, a); }

// OKLab: 사람 눈에 고르게 보이는 색 공간 — 중간색을 물감 섞듯 자연스럽게
function srgbToLinear(c) { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
function linearToSrgb(c) { const v = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055; return Math.round(Math.min(1, Math.max(0, v)) * 255); }
function rgbToOklab([r, g, b]) {
  r = srgbToLinear(r); g = srgbToLinear(g); b = srgbToLinear(b);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
}
function oklabToRgb([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  return [linearToSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), linearToSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), linearToSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s)];
}
function mixOklab(c1, c2, t) {
  const a = rgbToOklab(hexToRgbArr(c1)), b = rgbToOklab(hexToRgbArr(c2));
  return rgbToHex(oklabToRgb([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]));
}

/* ---------- 자연색 팔레트 (실제 자연에서 볼 수 있는 색 위주로 구성) ---------- */
const NATURE_PALETTES = [
  { name: '하늘 · 새벽과 낮', colors: ['#0b1d3a', '#1e3a6e', '#3b6fb6', '#5b9bd5', '#87bfe8', '#b7dcf5', '#e3f1fb', '#f4f8fc', '#c9b8d9', '#f3c6b8'] },
  { name: '노을 · 밤하늘', colors: ['#2b1b3f', '#4b2a59', '#7a3b69', '#b8476a', '#e3635b', '#f28f55', '#f9b960', '#fde1a0', '#101425', '#fff4c2'] },
  { name: '바다 · 강 · 얼음', colors: ['#062c43', '#054569', '#0a6c8f', '#1496a6', '#3fbcc0', '#8ad9d2', '#cdeee9', '#2f5d50', '#a7c7d9', '#eef7fa'] },
  { name: '숲 · 풀 · 잎', colors: ['#14281d', '#1f3d2b', '#2e5e3a', '#3f7d3c', '#5f9e45', '#8bbf52', '#b9d77c', '#e0edb3', '#556b2f', '#8a9a5b'] },
  { name: '흙 · 바위 · 나무껍질', colors: ['#2b1d14', '#4a3222', '#6b4a32', '#8c6a4a', '#a98762', '#c8ac85', '#e3d3b6', '#6e6a63', '#9a958c', '#c9c4ba'] },
  { name: '꽃 · 열매', colors: ['#7a0f2e', '#b3123b', '#e23b5a', '#f37b9c', '#f9b8c9', '#6c2e8c', '#a565c8', '#f2c12e', '#f58a1f', '#ffe9a8'] },
  { name: '사람 피부 (밝음 → 어두움)', colors: ['#fbe3d3', '#f3cfb4', '#e8b896', '#d9a27c', '#c68a63', '#a96f4c', '#8c5639', '#6b3f29', '#4e2c1d', '#33190f'] },
  { name: '봄', colors: ['#f7d6e0', '#f2a7c3', '#fff3b0', '#c7e9b0', '#9ad1a4', '#7cc6de', '#e6d8f2', '#fbe7c6', '#b5e48c', '#ffffff'] },
  { name: '여름', colors: ['#0077b6', '#00b4d8', '#90e0ef', '#2d6a4f', '#40916c', '#ffd60a', '#ff8fab', '#f8f9fa', '#e9c46a', '#264653'] },
  { name: '가을', colors: ['#7f1d1d', '#b45309', '#d97706', '#f59e0b', '#a16207', '#713f12', '#9a3412', '#ca8a04', '#57534e', '#fde68a'] },
  { name: '겨울', colors: ['#f8fafc', '#e2e8f0', '#cbd5e1', '#94a3b8', '#475569', '#1e293b', '#b9d6f2', '#7aa6c2', '#2f4858', '#8d3b3b'] },
  { name: '한국 전통색 (오방색 · 오간색)', colors: ['#1d4e89', '#c8102e', '#f2c400', '#ffffff', '#111111', '#2e8b57', '#e76f51', '#4b0082', '#b5651d', '#7fb3d5'] },
  { name: '기본 무채색', colors: ['#000000', '#1c1c1e', '#3a3a3c', '#545456', '#6e6e70', '#8e8e93', '#aeaeb2', '#c7c7cc', '#e5e5ea', '#ffffff'] }
];

/* ---------- 상태 ---------- */
const colorState = {
  slot: 'main',               // 'main' | 'sub'
  sub: '#ffffff',
  history: [],                 // 최근에 실제로 칠한 색
  myPalette: [],               // 내 팔레트
  tab: 'disc',
  harmony: 'complementary',
  corners: ['#e23b5a', '#1e3a6e', '#f9b960', '#14281d'], // 중간색 4 모서리
  hsv: { h: 0, s: 0, v: 0.11 }, // 현재 색(HSV) — 회색에서도 색상값을 잃지 않도록 따로 보관
  editPalette: false
};

function loadColorState() {
  try {
    const s = JSON.parse(localStorage.getItem('aas-colors') || '{}');
    ['sub', 'history', 'myPalette', 'tab', 'harmony', 'corners'].forEach(k => { if (s[k] !== undefined) colorState[k] = s[k]; });
    if (s.main) state.color = s.main;
  } catch (_) {}
}
function saveColorState() {
  try {
    localStorage.setItem('aas-colors', JSON.stringify({ main: state.color, sub: colorState.sub, history: colorState.history, myPalette: colorState.myPalette, tab: colorState.tab, harmony: colorState.harmony, corners: colorState.corners }));
  } catch (_) {}
}

/* 색 바꾸기 — 앱 전체에서 이 함수 하나로 */
function setColor(hex, opts = {}) {
  hex = rgbToHex(hexToRgbArr(hex));
  if (opts.srgb) hex = srgbToWork(hex);
  if (colorState.slot === 'sub' && !opts.forceMain) {
    colorState.sub = hex;
  } else {
    state.color = hex;
  }
  if (!opts.keepHsv) {
    const [r, g, b] = hexToRgbArr(hex);
    const hsv = rgbToHsv(r, g, b);
    // 무채색이면 색상(h)을 유지해 슬라이더가 튀지 않게
    if (hsv.s < 0.001) hsv.h = colorState.hsv.h;
    colorState.hsv = hsv;
  }
  if (typeof BRUSH_MAP !== 'undefined' && (BRUSH_MAP[state.tool].erase || BRUSH_MAP[state.tool].action) && !opts.keepTool) selectBrushTool(state.lastDrawTool);
  refreshSwatchSelection();
  updateActiveColorChips();
  if (!opts.noPanel) renderColorPanel(true);
  saveColorState();
  if (typeof renderToolbox === 'function') renderToolbox();
}
function activeHex() { return colorState.slot === 'sub' ? colorState.sub : state.color; }

function pushColorHistory(hex) {
  const h = String(hex).toLowerCase();
  colorState.history = [h, ...colorState.history.filter(x => x !== h)].slice(0, 20);
  saveColorState();
  renderHistory();
}

function swapColors() {
  const m = state.color;
  state.color = colorState.sub; colorState.sub = m;
  const [r, g, b] = hexToRgbArr(activeHex());
  colorState.hsv = rgbToHsv(r, g, b);
  refreshSwatchSelection(); updateActiveColorChips(); renderColorPanel(true); saveColorState();
}

function updateActiveColorChips() {
  const chip = $('activeColorBtn');
  if (chip) { chip.style.background = cssColor(state.color); chip.dataset.sub = colorState.sub; $('activeSubChip').style.background = cssColor(colorState.sub); }
  const m = $('cpMain'), s = $('cpSub');
  if (m) {
    m.style.background = cssColor(state.color); s.style.background = cssColor(colorState.sub);
    m.classList.toggle('ring-2', colorState.slot === 'main'); s.classList.toggle('ring-2', colorState.slot === 'sub');
    $('cpHex').value = activeHex().toUpperCase();
  }
}

/* ---------- 패널 그리기 ---------- */
function renderColorPanel(onlyUpdate) {
  const panel = $('colorPanel');
  if (!panel || panel.classList.contains('hidden')) return;
  document.querySelectorAll('#cpTabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === colorState.tab));
  ['disc', 'sliders', 'harmony', 'mix', 'palettes'].forEach(t => $(`cpTab_${t}`).classList.toggle('hidden', t !== colorState.tab));
  updateActiveColorChips();
  if (colorState.tab === 'disc') drawDisc();
  else if (colorState.tab === 'sliders') syncSliders();
  else if (colorState.tab === 'harmony') drawHarmony();
  else if (colorState.tab === 'mix') drawMixGrid();
  else if (colorState.tab === 'palettes' && !onlyUpdate) renderPalettes();
  renderHistory();
}

/* 디스크: 바깥 색상 고리 + 안쪽 채도·명도 사각형 (터치하기 쉬운 크기) */
const DISC = { size: 280, ringOuter: 138, ringInner: 112, sq: 150 };
function drawDisc() {
  const c = $('cpDisc'), ctx = ctx2d(c);
  const S = DISC.size, cx = S / 2, cy = S / 2;
  const dpr = 2;
  if (c.width !== S * dpr) { c.width = c.height = S * dpr; }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, S, S);
  // 색상 고리
  for (let a = 0; a < 360; a += 1) {
    ctx.beginPath();
    ctx.strokeStyle = WIDE ? cssColor(hsvToHex(a, 1, 1)) : `hsl(${a},100%,50%)`;
    ctx.lineWidth = DISC.ringOuter - DISC.ringInner;
    const r = (DISC.ringOuter + DISC.ringInner) / 2;
    ctx.arc(cx, cy, r, (a - 90.6) * Math.PI / 180, (a - 89.2) * Math.PI / 180);
    ctx.stroke();
  }
  // 채도(가로)·명도(세로) 사각형
  const { h, s, v } = colorState.hsv;
  const x0 = cx - DISC.sq / 2, y0 = cy - DISC.sq / 2;
  ctx.fillStyle = cssColor(hsvToHex(h, 1, 1)); ctx.fillRect(x0, y0, DISC.sq, DISC.sq);
  let g = ctx.createLinearGradient(x0, 0, x0 + DISC.sq, 0); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(x0, y0, DISC.sq, DISC.sq);
  g = ctx.createLinearGradient(0, y0, 0, y0 + DISC.sq); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, '#000');
  ctx.fillStyle = g; ctx.fillRect(x0, y0, DISC.sq, DISC.sq);
  // 표시점
  const ra = (h - 90) * Math.PI / 180, rr = (DISC.ringOuter + DISC.ringInner) / 2;
  reticle(ctx, cx + Math.cos(ra) * rr, cy + Math.sin(ra) * rr, hsvToHex(h, 1, 1), 11);
  reticle(ctx, x0 + s * DISC.sq, y0 + (1 - v) * DISC.sq, hsvToHex(h, s, v), 10);
}
function reticle(ctx, x, y, fill, r) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = cssColor(fill); ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke();
  ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.arc(x, y, r + 1.5, 0, Math.PI * 2); ctx.stroke();
}
function bindDisc() {
  const c = $('cpDisc');
  let mode = null;
  const handle = (e, start) => {
    const r = c.getBoundingClientRect();
    const x = (e.clientX - r.left) * DISC.size / r.width, y = (e.clientY - r.top) * DISC.size / r.height;
    const cx = DISC.size / 2, dx = x - cx, dy = y - cx, d = Math.hypot(dx, dy);
    if (start) mode = d >= DISC.ringInner - 8 ? 'ring' : (Math.abs(dx) <= DISC.sq / 2 + 10 && Math.abs(dy) <= DISC.sq / 2 + 10 ? 'sq' : null);
    if (mode === 'ring') colorState.hsv.h = (Math.atan2(dy, dx) * 180 / Math.PI + 90 + 360) % 360;
    else if (mode === 'sq') {
      colorState.hsv.s = Math.min(1, Math.max(0, (dx + DISC.sq / 2) / DISC.sq));
      colorState.hsv.v = Math.min(1, Math.max(0, 1 - (dy + DISC.sq / 2) / DISC.sq));
    } else return;
    const { h, s, v } = colorState.hsv;
    setColor(hsvToHex(h, s, v), { keepHsv: true });
  };
  c.addEventListener('pointerdown', e => { handle(e, true); try { c.setPointerCapture(e.pointerId); } catch (_) {} });
  c.addEventListener('pointermove', e => { if (mode && e.buttons) handle(e, false); });
  c.addEventListener('pointerup', () => { mode = null; });
  // 두 번 탭: 가장 가까운 '깔끔한' 값(흰·검·회색, 채도 절반·최대)으로 맞추기 (Procreate의 스냅 기능)
  c.addEventListener('dblclick', () => {
    const snaps = [[0, 1], [0, 0], [0, 0.5], [0.5, 0.5], [0.5, 1], [1, 1], [1, 0.5]];
    const { s, v } = colorState.hsv;
    let best = snaps[0], bd = Infinity;
    for (const sn of snaps) { const d = (sn[0] - s) ** 2 + (sn[1] - v) ** 2; if (d < bd) { bd = d; best = sn; } }
    colorState.hsv.s = best[0]; colorState.hsv.v = best[1];
    setColor(hsvToHex(colorState.hsv.h, best[0], best[1]), { keepHsv: true });
  });
}

/* 슬라이더: HSB + RGB + 16진수 (정확한 값 입력) */
const SLIDERS = [
  { id: 'H', max: 360, get: () => colorState.hsv.h, label: '색상' },
  { id: 'S', max: 100, get: () => colorState.hsv.s * 100, label: '채도' },
  { id: 'B', max: 100, get: () => colorState.hsv.v * 100, label: '명도' },
  { id: 'R', max: 255, get: () => hexToRgbArr(activeHex())[0], label: '빨강' },
  { id: 'G', max: 255, get: () => hexToRgbArr(activeHex())[1], label: '초록' },
  { id: 'Bl', max: 255, get: () => hexToRgbArr(activeHex())[2], label: '파랑' }
];
function buildSliders() {
  const wrap = $('cpTab_sliders');
  wrap.innerHTML = SLIDERS.map(s => `
    <div class="flex items-center gap-2">
      <span class="w-8 text-[11px] font-semibold text-gray-600">${s.label}</span>
      <input type="range" id="cps_${s.id}" min="0" max="${s.max}" step="1" class="flex-1 cp-slider" />
      <input type="number" id="cpn_${s.id}" min="0" max="${s.max}" class="w-14 px-1.5 py-1 rounded-md border border-gray-300 text-xs font-mono text-right" style="user-select:text;-webkit-user-select:text" />
    </div>`).join('');
  SLIDERS.forEach(s => {
    const apply = (val) => {
      val = Math.max(0, Math.min(s.max, Number(val) || 0));
      if (['H', 'S', 'B'].includes(s.id)) {
        if (s.id === 'H') colorState.hsv.h = val; else if (s.id === 'S') colorState.hsv.s = val / 100; else colorState.hsv.v = val / 100;
        setColor(hsvToHex(colorState.hsv.h, colorState.hsv.s, colorState.hsv.v), { keepHsv: true });
      } else {
        const rgb = hexToRgbArr(activeHex());
        rgb[{ R: 0, G: 1, Bl: 2 }[s.id]] = val;
        setColor(rgbToHex(rgb));
      }
    };
    $(`cps_${s.id}`).oninput = e => apply(e.target.value);
    $(`cpn_${s.id}`).onchange = e => apply(e.target.value);
  });
}
function syncSliders() {
  const { h, s, v } = colorState.hsv;
  const rgb = hexToRgbArr(activeHex());
  const bgs = {
    H: 'linear-gradient(to right,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)',
    S: `linear-gradient(to right,${cssColor(hsvToHex(h, 0, v))},${cssColor(hsvToHex(h, 1, v))})`,
    B: `linear-gradient(to right,#000,${cssColor(hsvToHex(h, s, 1))})`,
    R: `linear-gradient(to right,${cssRGBA(0, rgb[1], rgb[2], 1)},${cssRGBA(255, rgb[1], rgb[2], 1)})`,
    G: `linear-gradient(to right,${cssRGBA(rgb[0], 0, rgb[2], 1)},${cssRGBA(rgb[0], 255, rgb[2], 1)})`,
    Bl: `linear-gradient(to right,${cssRGBA(rgb[0], rgb[1], 0, 1)},${cssRGBA(rgb[0], rgb[1], 255, 1)})`
  };
  SLIDERS.forEach(sl => {
    const v0 = Math.round(sl.get());
    const r = $(`cps_${sl.id}`), n = $(`cpn_${sl.id}`);
    if (document.activeElement !== r) r.value = v0;
    if (document.activeElement !== n) n.value = v0;
    r.style.background = bgs[sl.id];
  });
}

/* 하모니: 색상·채도 원판 + 5가지 배색 규칙 */
const HARMONIES = {
  complementary: { name: '보색', offs: [180] },
  split: { name: '분할 보색', offs: [150, 210] },
  analogous: { name: '유사색', offs: [-30, 30] },
  triadic: { name: '삼각', offs: [120, 240] },
  tetradic: { name: '사각', offs: [90, 180, 270] }
};
let harmonyImg = { v: -1, data: null };
function drawHarmony() {
  const c = $('cpHarmony'), ctx = ctx2d(c);
  const S = c.width, R = S / 2 - 6, cx = S / 2;
  const { h, s, v } = colorState.hsv;
  if (harmonyImg.v !== v) {
    const img = ctx.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = x - cx, dy = y - cx, d = Math.hypot(dx, dy), q = (y * S + x) * 4;
      if (d > R) continue;
      const hh = (Math.atan2(dy, dx) * 180 / Math.PI + 90 + 360) % 360;
      const [r, g, b] = hsvToRgb(hh, d / R, v);
      img.data[q] = r; img.data[q + 1] = g; img.data[q + 2] = b; img.data[q + 3] = 255;
    }
    harmonyImg = { v, data: img };
  }
  ctx.putImageData(harmonyImg.data, 0, 0);
  const pos = (hh, ss) => { const a = (hh - 90) * Math.PI / 180; return [cx + Math.cos(a) * ss * R, cx + Math.sin(a) * ss * R]; };
  const offs = HARMONIES[colorState.harmony].offs;
  const list = [hsvToHex(h, s, v), ...offs.map(o => hsvToHex(h + o, s, v))];
  offs.forEach(o => { const [x, y] = pos(h + o, s); reticle(ctx, x, y, hsvToHex(h + o, s, v), 9); });
  const [x, y] = pos(h, s); reticle(ctx, x, y, list[0], 13);
  document.querySelectorAll('#cpHarmonyTypes button').forEach(b => b.classList.toggle('on', b.dataset.h === colorState.harmony));
  const sw = $('cpHarmonySwatches');
  sw.innerHTML = '';
  list.forEach((hex, i) => {
    const b = document.createElement('button');
    b.className = 'flex-1 h-10 rounded-lg border border-black/10';
    b.style.background = cssColor(hex); b.title = hex;
    b.onclick = () => setColor(hex);
    if (i === 0) b.style.boxShadow = '0 0 0 2px #fff, 0 0 0 4px #007aff';
    sw.appendChild(b);
  });
  $('cpHarmonyV').value = Math.round(v * 100);
}
function bindHarmony() {
  const c = $('cpHarmony');
  let drag = false;
  const handle = (e) => {
    const r = c.getBoundingClientRect(), S = c.width;
    const x = (e.clientX - r.left) * S / r.width, y = (e.clientY - r.top) * S / r.height;
    const cx = S / 2, R = S / 2 - 6, dx = x - cx, dy = y - cx;
    colorState.hsv.h = (Math.atan2(dy, dx) * 180 / Math.PI + 90 + 360) % 360;
    colorState.hsv.s = Math.min(1, Math.hypot(dx, dy) / R);
    setColor(hsvToHex(colorState.hsv.h, colorState.hsv.s, colorState.hsv.v), { keepHsv: true });
  };
  c.addEventListener('pointerdown', e => { drag = true; handle(e); try { c.setPointerCapture(e.pointerId); } catch (_) {} });
  c.addEventListener('pointermove', e => { if (drag) handle(e); });
  c.addEventListener('pointerup', () => { drag = false; });
  document.querySelectorAll('#cpHarmonyTypes button').forEach(b => {
    b.onclick = () => { colorState.harmony = b.dataset.h; saveColorState(); drawHarmony(); };
  });
  $('cpHarmonyV').oninput = (e) => {
    colorState.hsv.v = Number(e.target.value) / 100;
    setColor(hsvToHex(colorState.hsv.h, colorState.hsv.s, colorState.hsv.v), { keepHsv: true });
  };
}

/* 중간색: 네 모서리 색 사이를 물감 섞듯(OKLab) 나눠 보여 줌 (Clip Studio의 중간색 팔레트 방식) */
const MIX_N = 7;
function drawMixGrid() {
  const grid = $('cpMixGrid');
  grid.innerHTML = '';
  grid.style.gridTemplateColumns = `repeat(${MIX_N}, 1fr)`;
  const [tl, tr, bl, br] = colorState.corners;
  for (let y = 0; y < MIX_N; y++) for (let x = 0; x < MIX_N; x++) {
    const u = x / (MIX_N - 1), v = y / (MIX_N - 1);
    const top = mixOklab(tl, tr, u), bottom = mixOklab(bl, br, u);
    const hex = mixOklab(top, bottom, v);
    const b = document.createElement('button');
    const corner = (x === 0 || x === MIX_N - 1) && (y === 0 || y === MIX_N - 1);
    b.className = 'aspect-square rounded-md border border-black/10' + (corner ? ' ring-2 ring-offset-1 ring-gray-400' : '');
    b.style.background = cssColor(hex); b.title = corner ? '모서리 색: 길게 누르거나 아래 버튼으로 바꾸기' : hex;
    b.onclick = () => setColor(hex);
    grid.appendChild(b);
  }
}
function bindMix() {
  document.querySelectorAll('#cpMixCorners button').forEach(b => {
    b.onclick = () => {
      colorState.corners[Number(b.dataset.c)] = activeHex();
      saveColorState(); drawMixGrid(); syncMixCornerButtons();
    };
  });
}
function syncMixCornerButtons() {
  document.querySelectorAll('#cpMixCorners button span').forEach(s => { s.style.background = cssColor(colorState.corners[Number(s.parentElement.dataset.c)]); });
}

/* 팔레트 */
function renderPalettes() {
  const wrap = $('cpTab_palettes');
  wrap.innerHTML = '';
  const mk = (name, colors, editable, isSrgb) => {
    const sec = document.createElement('div');
    sec.className = 'space-y-1.5';
    const head = document.createElement('div');
    head.className = 'flex items-center justify-between';
    head.innerHTML = `<span class="text-[11px] font-semibold text-gray-600">${name}</span>`;
    if (editable) {
      const tools = document.createElement('div');
      tools.className = 'flex gap-1';
      const add = document.createElement('button');
      add.className = 'px-2 py-0.5 rounded-md bg-blue-600 text-white text-[11px] font-semibold';
      add.textContent = '＋ 현재 색 추가';
      add.onclick = () => {
        const h = activeHex().toLowerCase();
        if (!colorState.myPalette.includes(h)) colorState.myPalette.push(h);
        saveColorState(); renderPalettes();
      };
      const edit = document.createElement('button');
      edit.className = 'px-2 py-0.5 rounded-md bg-gray-100 text-gray-700 text-[11px] font-semibold';
      edit.textContent = colorState.editPalette ? '완료' : '빼기';
      edit.onclick = () => { colorState.editPalette = !colorState.editPalette; renderPalettes(); };
      tools.append(add, edit); head.appendChild(tools);
    }
    sec.appendChild(head);
    const row = document.createElement('div');
    row.className = 'grid gap-1.5';
    row.style.gridTemplateColumns = 'repeat(10, 1fr)';
    if (!colors.length) row.innerHTML = '<div class="col-span-full text-[11px] text-gray-400 py-1">아직 없습니다. 색을 고른 뒤 "＋ 현재 색 추가"를 누르세요.</div>';
    colors.forEach(hex => {
      const b = document.createElement('button');
      b.className = 'aspect-square rounded-md border border-black/15 relative';
      b.style.background = isSrgb ? hex : cssColor(hex); b.title = hex;
      if (editable && colorState.editPalette) {
        b.innerHTML = '<span class="absolute inset-0 flex items-center justify-center text-white text-xs font-bold" style="text-shadow:0 0 3px #000">✕</span>';
        b.onclick = () => { colorState.myPalette = colorState.myPalette.filter(x => x !== hex); saveColorState(); renderPalettes(); };
      } else b.onclick = () => setColor(hex, { srgb: !!isSrgb });
      row.appendChild(b);
    });
    sec.appendChild(row);
    wrap.appendChild(sec);
  };
  mk('내 팔레트', colorState.myPalette, true);
  NATURE_PALETTES.forEach(p => mk(p.name, p.colors, false, true));
}

// 도구함 아랫줄의 '최근 색' 8칸
function renderRecentSwatches() {
  const wrap = $('recentSwatches');
  if (!wrap) return;
  wrap.innerHTML = '';
  const list = colorState.history.slice(0, 8);
  if (!list.length) { wrap.innerHTML = '<span id="recentHint" class="text-[10px] text-gray-400 whitespace-nowrap">칠하면 여기에 쌓여요</span>'; return; }
  list.forEach(hex => {
    const b = document.createElement('button');
    b.className = 'swatch hover:scale-110';
    b.style.background = cssColor(hex);
    b.dataset.color = hex; b.title = hex;
    b.onclick = () => { colorState.slot = 'main'; setColor(hex); };
    wrap.appendChild(b);
  });
  if (typeof refreshSwatchSelection === 'function') refreshSwatchSelection();
}

function renderHistory() {
  renderRecentSwatches();
  const wrap = $('cpHistory');
  if (!wrap) return;
  wrap.innerHTML = '';
  if (!colorState.history.length) { wrap.innerHTML = '<span class="text-[11px] text-gray-400">그림을 그리면 쓴 색이 여기에 쌓입니다.</span>'; return; }
  colorState.history.forEach(hex => {
    const b = document.createElement('button');
    b.className = 'w-6 h-6 rounded-md border border-black/15 shrink-0';
    b.style.background = cssColor(hex); b.title = hex;
    b.onclick = () => setColor(hex);
    wrap.appendChild(b);
  });
}

function openColorPanel(toggle = true) {
  const p = $('colorPanel');
  if (toggle) p.classList.toggle('hidden'); else p.classList.remove('hidden');
  if (!p.classList.contains('hidden')) {
    ['toolboxPanel', 'layerPanel', 'penPanel'].forEach(id => $(id).classList.add('hidden'));
    if (typeof renderCategoryBar === 'function') renderCategoryBar();
    const [r, g, b] = hexToRgbArr(activeHex());
    const hsv = rgbToHsv(r, g, b); if (hsv.s < 0.001) hsv.h = colorState.hsv.h;
    colorState.hsv = hsv;
    syncMixCornerButtons();
    renderColorPanel();
  }
}

/* P3 모드 켜기/끄기: 캔버스 색 공간은 만들 때 정해지므로, 작업을 임시 저장하고 앱을 다시 연다 */
async function toggleWideGamut(on) {
  if (on && !p3Supported()) { showToast('이 기기·브라우저는 넓은 색 영역(P3)을 지원하지 않습니다.', 3000); $('cpWide').checked = false; return; }
  const ok = await askConfirm('넓은 색 영역 (Display P3)', on
    ? 'P3를 켜면 iPad 화면이 낼 수 있는 더 선명한 색(진한 초록·청록·빨강 등)을 쓸 수 있습니다. 적용하려면 지금 작업을 내 갤러리에 임시 저장한 뒤 앱을 다시 엽니다. (실행 취소 기록은 초기화됩니다)'
    : 'P3를 끄면 일반 색 영역(sRGB)으로 돌아갑니다. P3에만 있는 아주 선명한 색은 가장 가까운 색으로 바뀝니다. 지금 작업을 임시 저장한 뒤 앱을 다시 엽니다.', on ? '켜고 다시 열기' : '끄고 다시 열기');
  if (!ok) { $('cpWide').checked = WIDE; return; }
  // 색 기록·내 팔레트를 새 색 공간 좌표로 바꿔 같은 색이 유지되게
  const conv = (h) => convertHexSpace(h, on);
  state.color = conv(state.color); colorState.sub = conv(colorState.sub);
  colorState.history = colorState.history.map(conv); colorState.myPalette = colorState.myPalette.map(conv);
  colorState.corners = colorState.corners.map(conv);
  saveColorState();
  state.wideGamut = on; saveSettings();
  await saveCurrentProject();
  try { localStorage.setItem('aas-reopen', state.currentProjectId || ''); } catch (_) {}
  location.reload();
}
async function reopenAfterGamutSwitch() {
  let id = null;
  try { id = localStorage.getItem('aas-reopen'); localStorage.removeItem('aas-reopen'); } catch (_) {}
  if (!id) return;
  const p = (await GalleryDB.getAll()).find(x => x.id === id);
  if (p) { await loadProjectFromGallery(p); showToast(WIDE ? '넓은 색 영역(P3)으로 다시 열었습니다.' : '일반 색 영역(sRGB)으로 다시 열었습니다.', 2600); }
}

function initColorSystem() {
  const wide = $('cpWide');
  if (wide) {
    wide.checked = WIDE;
    const supported = p3Supported();
    $('cpWideInfo').textContent = supported ? (WIDE ? '켜짐 — 16진수 값은 P3 좌표입니다' : '이 기기는 지원합니다') : '이 기기·브라우저는 지원하지 않음';
    if (!supported) wide.disabled = true;
    wide.onchange = () => toggleWideGamut(wide.checked);
  }
  loadColorState();
  const [r, g, b] = hexToRgbArr(state.color);
  colorState.hsv = rgbToHsv(r, g, b);
  buildSliders(); bindDisc(); bindHarmony(); bindMix();
  $('activeColorBtn').onclick = () => openColorPanel(true);
  $('closeColorPanel').onclick = () => $('colorPanel').classList.add('hidden');
  $('cpMain').onclick = () => { colorState.slot = 'main'; openColorPanel(false); };
  $('cpSub').onclick = () => { colorState.slot = 'sub'; openColorPanel(false); };
  $('cpSwap').onclick = swapColors;
  $('activeSubChip').onclick = (e) => { e.stopPropagation(); swapColors(); showToast('주 색과 보조 색을 바꿨습니다.', 1200); };
  $('cpHex').onchange = (e) => { const v = e.target.value.trim(); if (/^#?[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v)) setColor(v.startsWith('#') ? v : '#' + v); else { showToast('#RRGGBB 형식으로 입력하세요'); updateActiveColorChips(); } };
  $('cpEyedrop').onclick = () => { $('colorPanel').classList.add('hidden'); selectBrushTool('eyedropper'); };
  document.querySelectorAll('#cpTabs button').forEach(b => { b.onclick = () => { colorState.tab = b.dataset.tab; saveColorState(); renderColorPanel(); }; });
  updateActiveColorChips();
  renderRecentSwatches();
}
