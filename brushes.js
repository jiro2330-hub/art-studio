/* 붓·미술 도구 엔진
   - 도구마다 질감을 따로 구현: 종이 결(연필·크레파스·파스텔·목탄), 펜촉 각도(만년필),
     필압·속도(붓펜), 물감 섞임(유화·나이프), 번지는 물감층(수채·마커·형광펜) 등
   - app.js의 state, drawCtx, drawCanvas, bgCanvas, pushUndoSnapshot 등을 사용합니다 */
'use strict';

const BRUSH_GROUPS = ['내 브러시', '연필·건식', '펜·잉크', '물감 붓', '특수', '지우기'];

/* 각 도구:
   size: 기본 굵기, alpha: 기본 진하기
   layer: 'direct' = 바로 그림 / 'glaze' = 한 획 안에서는 겹쳐도 진해지지 않는 물감층(마커·수채)
   tooth: 종이 결 패턴 이름 (건식 재료) */
const BRUSHES = [
  { id: 'pencil_hb', group: '연필·건식', name: 'HB 연필', icon: '✏️', size: 3, alpha: 0.75, tooth: 'fine', tilt: true },
  { id: 'pencil_4b', group: '연필·건식', name: '4B 연필', icon: '✏️', size: 6, alpha: 0.9, tooth: 'medium', tilt: true },
  { id: 'colored_pencil', group: '연필·건식', name: '색연필', icon: '🖍️', size: 5, alpha: 0.8, tooth: 'medium', tilt: true },
  { id: 'charcoal', group: '연필·건식', name: '목탄', icon: '⬛', size: 14, alpha: 0.75, tooth: 'coarse', tilt: true },
  { id: 'crayon', group: '연필·건식', name: '크레파스', icon: '🖍️', size: 12, alpha: 0.95, tooth: 'crayon' },
  { id: 'pastel', group: '연필·건식', name: '소프트 파스텔', icon: '🟫', size: 20, alpha: 0.55, tooth: 'pastel' },

  { id: 'fineliner', group: '펜·잉크', name: '피그먼트 라이너', icon: '🖊️', size: 2, alpha: 1 },
  { id: 'fountain', group: '펜·잉크', name: '만년필 (캘리)', icon: '🖋️', size: 10, alpha: 0.95 },
  { id: 'brushpen', group: '펜·잉크', name: '붓펜', icon: '🖌️', size: 9, alpha: 0.95 },
  { id: 'marker', group: '펜·잉크', name: '마커', icon: '🖍️', size: 14, alpha: 0.62, layer: 'glaze', blend: 'multiply' },
  { id: 'highlighter', group: '펜·잉크', name: '형광펜', icon: '🖍️', size: 18, alpha: 0.38, layer: 'glaze', blend: 'multiply' },

  { id: 'watercolor', group: '물감 붓', name: '수채 붓', icon: '💧', size: 26, alpha: 0.42, layer: 'glaze', blend: 'multiply' },
  { id: 'oil', group: '물감 붓', name: '유화 붓', icon: '🖌️', size: 18, alpha: 0.95 },
  { id: 'acrylic', group: '물감 붓', name: '아크릴·과슈', icon: '🎨', size: 16, alpha: 1 },
  { id: 'knife', group: '물감 붓', name: '페인팅 나이프', icon: '🔪', size: 16, alpha: 1 },
  { id: 'airbrush', group: '물감 붓', name: '에어브러시', icon: '💨', size: 40, alpha: 0.08 },
  { id: 'spray', group: '물감 붓', name: '스프레이', icon: '🌫️', size: 30, alpha: 1 },

  { id: 'smudge', group: '특수', name: '문지르기 (블렌더)', icon: '👆', size: 18, alpha: 0.6 },
  { id: 'fill', group: '특수', name: '채우기 (페인트통)', icon: '🪣', size: 0, alpha: 1, action: true },
  { id: 'eyedropper', group: '특수', name: '스포이트', icon: '💉', size: 0, alpha: 1, action: true },

  { id: 'eraser', group: '지우기', name: '지우개', icon: '🧽', size: 14, alpha: 1, erase: true },
  { id: 'soft_eraser', group: '지우기', name: '떡지우개 (연하게)', icon: '☁️', size: 26, alpha: 0.25, erase: true }
];
BRUSHES.forEach(b => { b.eng = b.id; });
const BRUSH_MAP = Object.fromEntries(BRUSHES.map(b => [b.id, b]));

/* 내 브러시: 기본 도구를 바탕으로 굵기·투명도·(선택) 색을 저장한 사용자 프리셋 */
let customBrushes = [];
function loadCustomBrushes() {
  try { customBrushes = JSON.parse(localStorage.getItem('aas-brushes') || '[]'); } catch (_) { customBrushes = []; }
  customBrushes.forEach(registerCustomBrush);
}
function registerCustomBrush(cb) {
  const base = BRUSH_MAP[cb.base];
  if (!base) return;
  BRUSH_MAP[cb.id] = Object.assign({}, base, { id: cb.id, name: cb.name, group: '내 브러시', icon: '⭐', size: cb.size, custom: cb });
  if (state.toolSizes[cb.id] === undefined) state.toolSizes[cb.id] = cb.size;
  if (state.toolOpacity[cb.id] === undefined) state.toolOpacity[cb.id] = cb.opacity;
}
function saveCustomBrushes() { try { localStorage.setItem('aas-brushes', JSON.stringify(customBrushes)); } catch (_) {} }
function createCustomBrush(name, keepColor) {
  const b = brushDef();
  if (b.action) { showToast('채우기·스포이트는 내 브러시로 저장할 수 없습니다.'); return; }
  const cb = { id: `u_${Date.now()}`, base: b.eng, name: name || `${b.name.replace(/ \(.+\)$/, '')} (내 설정)`, size: baseSize(), opacity: state.brushOpacity, color: keepColor ? state.color : null };
  customBrushes.push(cb); saveCustomBrushes(); registerCustomBrush(cb);
  selectBrushTool(cb.id);
  showToast(`'${cb.name}' 브러시를 만들었습니다.`);
}
function deleteCustomBrush(id) {
  customBrushes = customBrushes.filter(c => c.id !== id); saveCustomBrushes();
  delete BRUSH_MAP[id];
  state.recentTools = state.recentTools.filter(t => t !== id);
  if (state.tool === id) selectBrushTool('pencil_hb'); else { renderQuickTools(); renderToolbox(); }
}

/* =========================================================================
   종이 결 (건식 재료용) — 캔버스에 고정된 결이라 덧칠하면 실제 종이처럼 결이 메워짐
   ========================================================================= */
const TOOTH_SIZE = 128;
const TOOTH_SPEC = {
  fine:   { thr: 0.40, soft: 0.18 },
  medium: { thr: 0.46, soft: 0.14 },
  coarse: { thr: 0.52, soft: 0.10 },
  crayon: { thr: 0.50, soft: 0.06 },
  pastel: { thr: 0.44, soft: 0.22 }
};
let paperNoise = null;
function getPaperNoise() {
  if (paperNoise) return paperNoise;
  const n = TOOTH_SIZE, raw = new Float32Array(n * n);
  const rand = seededRandom(20261208);
  for (let i = 0; i < n * n; i++) raw[i] = rand();
  // 이웃과 섞어 알갱이 덩어리를 만들고, 가로로 살짝 늘려 종이 섬유 느낌
  const out = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let s = 0, c = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -2; dx <= 2; dx++) {
      s += raw[((y + dy + n) % n) * n + ((x + dx + n) % n)]; c++;
    }
    out[y * n + x] = s / c;
  }
  // 0~1로 정규화
  let mn = Infinity, mx = -Infinity;
  for (const v of out) { if (v < mn) mn = v; if (v > mx) mx = v; }
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - mn) / (mx - mn);
  paperNoise = out;
  return out;
}

const patternCache = new Map();
function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
function getToothPattern(ctx, color, kind) {
  const key = `${kind}|${color}`;
  if (patternCache.has(key)) return patternCache.get(key);
  if (patternCache.size > 60) patternCache.clear();
  const noise = getPaperNoise();
  const { thr, soft } = TOOTH_SPEC[kind];
  const c = document.createElement('canvas'); c.width = c.height = TOOTH_SIZE;
  const cx = c.getContext('2d');
  const img = cx.createImageData(TOOTH_SIZE, TOOTH_SIZE);
  const [r, g, b] = hexToRgb(color);
  for (let i = 0; i < noise.length; i++) {
    // 결의 튀어나온 부분(밝은 값)에만 재료가 묻는다
    const a = Math.min(1, Math.max(0, (noise[i] - thr) / soft + 0.5));
    img.data[i*4] = r; img.data[i*4+1] = g; img.data[i*4+2] = b; img.data[i*4+3] = Math.round(a * 255);
  }
  cx.putImageData(img, 0, 0);
  const pat = ctx.createPattern(c, 'repeat');
  patternCache.set(key, pat);
  return pat;
}

/* =========================================================================
   획 상태
   ========================================================================= */
const strokeCanvas = document.getElementById('strokeCanvas');
// 붓이 그리는 대상 (도구함 견본을 그릴 때는 임시 캔버스로 바꿔 끼운다)
const T = { draw: null, drawCanvas: null, glaze: null, glazeCanvas: null, w: 0, h: 0, preview: false };
function useRealTarget() {
  T.draw = drawCtx; T.drawCanvas = drawCanvas;
  T.glaze = strokeCanvas.getContext('2d'); T.glazeCanvas = strokeCanvas;
  T.w = state.canvasW; T.h = state.canvasH; T.preview = false;
}
const stroke = { active: false, brush: null, last: null, carry: 0, width: 0, load: 1, paint: null, angle: 0, t: 0 };

function brushDef() { return BRUSH_MAP[state.tool] || BRUSH_MAP.pencil_hb; }
function baseSize() { return state.toolSizes[state.tool] ?? brushDef().size; }
// 실제 그리는 굵기: 캔버스가 클수록 같은 비율로 커지게 (1000px 기준)
function brushSize() {
  const scale = T.preview ? 1 : Math.max(0.6, Math.max(T.w, T.h) / 1000);
  return baseSize() * scale;
}

function normPressure(info) {
  // 손가락·마우스는 필압이 없으므로 중간값
  if (!info || info.type !== 'pen' || !(info.pressure > 0)) return 0.5;
  return Math.min(1, Math.max(0.05, info.pressure));
}
// 애플 펜슬을 눕힐수록(고도각이 낮을수록) 0→1
function tiltAmount(info) {
  if (!info || info.type !== 'pen' || typeof info.altitude !== 'number') return 0;
  return Math.min(1, Math.max(0, 1 - info.altitude / (Math.PI / 2) * 1.25));
}

function targetCtx(b) { return b.layer === 'glaze' ? T.glaze : T.draw; }

function brushBeginStroke(pt, info) {
  const b = brushDef();
  stroke.active = true; stroke.brush = b; stroke.last = pt; stroke.carry = 0;
  stroke.load = 1; stroke.t = 0; stroke.angle = 0;
  stroke.width = brushSize() * (0.4 + normPressure(info));
  stroke.paint = hexToRgb(state.color);
  stroke.bristles = null; stroke.smudgeBuf = null; stroke.travel = 0;
  stroke.bbox = { x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y };
  if (b.layer === 'glaze') {
    T.glazeCanvas.width = T.w; T.glazeCanvas.height = T.h;
    if (!T.preview) {
      // 획을 긋는 동안 미리보기: 반투명 + 곱하기 혼합으로 실제 결과와 같게 보이게
      if (typeof activeLayer === 'function' && activeLayer()) activeLayer().canvas.after(strokeCanvas);
      strokeCanvas.style.opacity = String(b.alpha * state.brushOpacity * (activeLayer() ? activeLayer().opacity : 1));
      strokeCanvas.style.mixBlendMode = b.blend || 'normal';
      strokeCanvas.classList.remove('hidden');
    }
  }
  stampAlong(pt, pt, info, true);
}

function brushMove(pt, info) {
  if (!stroke.active) return;
  const bb = stroke.bbox;
  if (pt.x < bb.x0) bb.x0 = pt.x; if (pt.y < bb.y0) bb.y0 = pt.y;
  if (pt.x > bb.x1) bb.x1 = pt.x; if (pt.y > bb.y1) bb.y1 = pt.y;
  stampAlong(stroke.last, pt, info, false);
  stroke.last = pt;
}

function brushEndStroke() {
  if (!stroke.active) return;
  const b = stroke.brush;
  if (b.layer === 'glaze') {
    T.draw.save();
    T.draw.globalAlpha = b.alpha * state.brushOpacity;
    T.draw.globalCompositeOperation = b.blend === 'multiply' ? 'multiply' : 'source-over';
    T.draw.drawImage(T.glazeCanvas, 0, 0);
    T.draw.restore();
  }
  clearGlaze();
  stroke.active = false;
}

// 이번 획이 바꾼 영역 (실행 취소를 이 영역만 저장해 빠르고 가볍게)
function brushStrokeBounds() {
  const bb = stroke.bbox; if (!bb) return null;
  const m = brushSize() * 2.6 + 10;
  return { x: bb.x0 - m, y: bb.y0 - m, w: bb.x1 - bb.x0 + 2 * m, h: bb.y1 - bb.y0 + 2 * m };
}
function brushCancelStroke() { clearGlaze(); stroke.active = false; }
function clearGlaze() {
  T.glaze.clearRect(0, 0, T.glazeCanvas.width, T.glazeCanvas.height);
  if (!T.preview) strokeCanvas.classList.add('hidden');
}

/* p1 → p2 구간을 일정 간격의 도장(stamp)으로 채운다 */
function stampAlong(p1, p2, info, first) {
  const b = stroke.brush;
  const ctx = targetCtx(b);
  const pr = normPressure(info);
  const dx = p2.x - p1.x, dy = p2.y - p1.y;
  const dist = Math.hypot(dx, dy);
  if (dist > 0.01) stroke.angle = Math.atan2(dy, dx);
  stroke.travel += dist;
  // 획 시작을 가늘게 (실제 펜·붓이 종이에 닿는 순간처럼)
  const TAPER = { fineliner: 1, fountain: 1, brushpen: 1.6, pencil_hb: 0.6, pencil_4b: 0.6, colored_pencil: 0.6, oil: 0.8, acrylic: 0.8, watercolor: 0.6 };
  let size = brushSize();
  if (state.pen.taper && TAPER[b.eng]) size *= Math.min(1, 0.25 + stroke.travel / (size * 2.2 * TAPER[b.eng]));

  // 선형 도구(경로로 그리는 것)는 따로 처리
  if (b.eng === 'fineliner' || b.eng === 'brushpen') { drawLinear(ctx, b, p1, p2, pr, dist, size, first, info); return; }
  if (b.eng === 'fountain') { drawNib(ctx, p1, p2, pr, size); return; }

  const spacingMul = { airbrush: 0.12, spray: 0.35, watercolor: 0.12, oil: 0.18, acrylic: 0.2, knife: 0.15, smudge: 0.15, marker: 0.15, highlighter: 0.15, eraser: 0.2, soft_eraser: 0.15 }[b.eng] ?? 0.25;
  const spacing = Math.max(0.6, size * spacingMul);
  if (first) { stamp(ctx, b, p1, pr, info, size, p1); return; }
  let t = stroke.carry;
  while (t <= dist) {
    const k = dist ? t / dist : 0;
    const p = { x: p1.x + dx * k, y: p1.y + dy * k };
    stamp(ctx, b, p, pr, info, size, p1);
    t += spacing;
  }
  stroke.carry = t - dist;
}

function stamp(ctx, b, p, pr, info, size, prev) {
  const op = state.brushOpacity;
  const color = state.color;
  stroke.t++;
  switch (b.eng) {
    case 'pencil_hb': case 'pencil_4b': case 'colored_pencil': case 'charcoal': {
      const tilt = b.tilt && state.pen.tilt ? tiltAmount(info) : 0;
      // 빠르게 그으면 흑연이 덜 묻어 연해짐
      const speedFade = 1 - Math.min(0.35, (info && info.speed || 0) / 8);
      // 눕히면 넓고 연하게 (연필 옆면 음영)
      const r = Math.max(0.6, size * (0.35 + pr * 0.65) * (1 + tilt * 3) / 2);
      ctx.save();
      ctx.globalAlpha = Math.min(1, b.alpha * op * (0.35 + pr * 0.8) * (1 - tilt * 0.45) * speedFade);
      ctx.fillStyle = getToothPattern(ctx, color, b.tooth);
      ctx.beginPath();
      // 펜슬이 기운 방향(방위각)으로 납작한 타원 — 실제 연필 옆면이 닿는 모양
      const az = info && typeof info.azimuth === 'number' ? info.azimuth : stroke.angle + Math.PI / 2;
      if (tilt > 0.15) ctx.ellipse(p.x, p.y, r, r * (1 - tilt * 0.6), az, 0, Math.PI * 2);
      else ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      if (b.eng === 'charcoal' && Math.random() < 0.35) { // 목탄 가루
        ctx.globalAlpha = 0.5 * op; ctx.fillStyle = color;
        for (let i = 0; i < 3; i++) ctx.fillRect(p.x + (Math.random() - 0.5) * r * 3, p.y + (Math.random() - 0.5) * r * 3, 1.2, 1.2);
      }
      ctx.restore();
      break;
    }
    case 'crayon': case 'pastel': {
      const r = size * (0.45 + pr * 0.4) / 2;
      ctx.save();
      ctx.globalAlpha = Math.min(1, b.alpha * op * (0.5 + pr * 0.6));
      ctx.fillStyle = getToothPattern(ctx, color, b.tooth);
      ctx.beginPath();
      // 울퉁불퉁한 가장자리
      const n = 9;
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        const rr = r * (0.75 + Math.random() * 0.35);
        const x = p.x + Math.cos(a) * rr, y = p.y + Math.sin(a) * rr * (b.eng === 'pastel' ? 0.7 : 0.85);
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.fill();
      ctx.restore();
      break;
    }
    case 'marker': case 'highlighter': {
      // 끌(사각) 펜촉: 한 획 안에서는 겹쳐도 진해지지 않음(glaze 층)
      const w = size * (b.eng === 'highlighter' ? 1 : 0.9), h = size * (b.eng === 'highlighter' ? 0.35 : 0.55);
      ctx.save();
      ctx.translate(p.x, p.y); ctx.rotate(-Math.PI / 5);
      ctx.fillStyle = color;
      ctx.fillRect(-h / 2, -w / 2, h, w);
      ctx.restore();
      break;
    }
    case 'watercolor': {
      // 부드러운 물감 웅덩이 + 획이 길어지면 물감이 옅어짐
      stroke.load = Math.max(0.35, stroke.load - 0.0025);
      const r = size * (0.35 + pr * 0.5) * (0.9 + Math.random() * 0.2) / 2 * 1.4;
      const [cr, cg, cb] = stroke.paint;
      const g = ctx.createRadialGradient(p.x, p.y, r * 0.2, p.x, p.y, r);
      g.addColorStop(0, `rgba(${cr},${cg},${cb},${0.55 * stroke.load})`);
      g.addColorStop(0.75, `rgba(${cr},${cg},${cb},${0.45 * stroke.load})`);
      g.addColorStop(0.95, `rgba(${cr},${cg},${cb},${0.6 * stroke.load})`); // 가장자리에 물감이 모이는 효과
      g.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'oil': case 'acrylic': case 'knife': {
      // 캔버스의 기존 색을 붓에 묻혀 섞는다 (유화가 가장 많이 섞임)
      const mixRate = b.eng === 'oil' ? 0.12 : (b.eng === 'knife' ? 0.08 : 0.03);
      const under = sampleDrawn(p.x, p.y);
      const target = hexToRgb(color);
      if (under) stroke.paint = stroke.paint.map((v, i) => v + (under[i] - v) * mixRate);
      // 물감이 섞인 뒤에도 원래 색으로 조금씩 되돌아오게 (붓에 남은 물감)
      stroke.paint = stroke.paint.map((v, i) => v + (target[i] - v) * 0.04);
      stroke.load = Math.max(b.eng === 'acrylic' ? 0.6 : 0.3, stroke.load - (b.eng === 'oil' ? 0.004 : 0.002));
      const [pr0, pg0, pb0] = stroke.paint.map(v => Math.round(v));
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(stroke.angle);
      if (b.eng === 'knife') {
        // 나이프: 진행 방향에 수직인 넓고 납작한 면 + 가장자리 줄무늬
        const w = size * (0.6 + pr * 0.8), th = Math.max(2, size * 0.18);
        ctx.globalAlpha = b.alpha * op;
        ctx.fillStyle = `rgb(${pr0},${pg0},${pb0})`;
        ctx.fillRect(-th / 2, -w, th, w * 2);
        ctx.globalAlpha = 0.25 * op;
        ctx.fillStyle = 'rgba(255,255,255,1)'; ctx.fillRect(-th / 2, -w, th * 0.3, w * 2);
        ctx.fillStyle = 'rgba(0,0,0,1)'; ctx.fillRect(th * 0.2, -w, th * 0.3, w * 2);
      } else {
        // 붓털 여러 가닥이 각자 색과 굵기가 조금씩 다르게
        const half = size * (0.35 + pr * 0.45);
        const bristles = Math.max(5, Math.round(size / 1.6));
        if (!stroke.bristles || stroke.bristles.length !== bristles) {
          // 붓털을 고르게 배치하되 조금씩 흔들리게
          stroke.bristles = Array.from({ length: bristles }, (_, i) => ({ off: -1 + 2 * (i + 0.5) / bristles + (Math.random() - 0.5) * 0.12, shade: (Math.random() - 0.5) * 34, w: 0.8 + Math.random() * 0.7, dry: Math.random() }));
        }
        // 붓 몸통: 물감이 고르게 깔리는 바탕
        ctx.globalAlpha = b.alpha * op * (b.eng === 'acrylic' ? 0.55 : 0.35) * stroke.load;
        ctx.fillStyle = `rgb(${pr0},${pg0},${pb0})`;
        ctx.fillRect(-1.5, -half * 0.92, 3, half * 1.84);
        for (const br of stroke.bristles) {
          if (br.dry > stroke.load + 0.25) continue; // 물감이 떨어지면 가닥이 갈라짐
          const s = br.shade * (b.eng === 'acrylic' ? 0.4 : 1);
          ctx.globalAlpha = b.alpha * op * (b.eng === 'acrylic' ? 0.9 : 0.75);
          ctx.fillStyle = `rgb(${clamp(pr0 + s) | 0},${clamp(pg0 + s) | 0},${clamp(pb0 + s) | 0})`;
          const bw = Math.max(1, (half * 2 / bristles) * 1.1 * br.w);
          ctx.fillRect(-1.5, br.off * half - bw / 2, 3, bw);
        }
      }
      ctx.restore();
      break;
    }
    case 'airbrush': {
      const r = size * (0.5 + pr * 0.5);
      const [cr, cg, cb] = hexToRgb(color);
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      g.addColorStop(0, `rgba(${cr},${cg},${cb},${b.alpha * op * (0.5 + pr)})`);
      g.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'spray': {
      const r = size * (0.5 + pr * 0.6);
      ctx.save();
      ctx.fillStyle = color;
      const dots = Math.round(6 + pr * 14);
      for (let i = 0; i < dots; i++) {
        // 가운데가 더 촘촘하게
        const a = Math.random() * Math.PI * 2, rr = r * Math.pow(Math.random(), 0.8);
        ctx.globalAlpha = op * (0.5 + Math.random() * 0.5);
        const d = 0.6 + Math.random() * 1.4;
        ctx.fillRect(p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr, d, d);
      }
      ctx.restore();
      break;
    }
    case 'smudge': {
      // 이전 위치의 그림을 끌어와 현재 위치에 옅게 얹는다
      const r = Math.max(2, size * (0.4 + pr * 0.5));
      ctx.save();
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.clip();
      ctx.globalAlpha = b.alpha * (0.5 + pr * 0.5);
      if (stroke.smudgeBuf) ctx.drawImage(stroke.smudgeBuf, p.x - r, p.y - r);
      // 다음 도장을 위해 현재 위치 그림을 집어 든다
      const buf = stroke.smudgeBuf && stroke.smudgeBuf.width === Math.ceil(r * 2) ? stroke.smudgeBuf : document.createElement('canvas');
      buf.width = buf.height = Math.ceil(r * 2);
      buf.getContext('2d').drawImage(T.drawCanvas, p.x - r, p.y - r, r * 2, r * 2, 0, 0, r * 2, r * 2);
      stroke.smudgeBuf = buf;
      ctx.restore();
      break;
    }
    case 'eraser': case 'soft_eraser': {
      const r = size * (b.eng === 'eraser' ? 1 : (0.5 + pr * 0.5)) / 2 * 1.6;
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      if (b.eng === 'eraser') {
        ctx.fillStyle = 'rgba(0,0,0,1)';
      } else {
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
        g.addColorStop(0, `rgba(0,0,0,${b.alpha * (0.5 + pr)})`); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
      }
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      break;
    }
  }
}

function sampleDrawn(x, y) {
  const xi = Math.round(x), yi = Math.round(y);
  if (xi < 0 || yi < 0 || xi >= T.w || yi >= T.h) return null;
  const d = T.draw.getImageData(xi, yi, 1, 1).data;
  if (d[3] < 40) return null; // 빈 곳은 섞지 않음
  return [d[0], d[1], d[2]];
}

// 피그먼트 라이너(일정 굵기) / 붓펜(필압·속도에 따라 굵기가 변함)
function drawLinear(ctx, b, p1, p2, pr, dist, size, first, pr0info) {
  let w;
  if (b.eng === 'brushpen') {
    const speedThin = Math.min(0.6, ((pr0info && pr0info.speed) || 0) / 4); // 빠르게 그으면 가늘어짐
    const targetW = size * (0.15 + pr * 1.1) * (1 - speedThin);
    stroke.width = first ? targetW * 0.6 : stroke.width + (targetW - stroke.width) * 0.35;
    w = Math.max(0.8, stroke.width);
  } else {
    w = Math.max(1, size);
  }
  ctx.save();
  ctx.globalAlpha = b.alpha * state.brushOpacity;
  ctx.strokeStyle = state.color;
  ctx.fillStyle = state.color;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.lineWidth = w;
  ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x + (first ? 0.01 : 0), p2.y); ctx.stroke();
  ctx.restore();
}

// 만년필 캘리그래피: 45° 납작한 펜촉이 지나간 면적을 채움 → 방향에 따라 굵기가 자연스럽게 변함
function drawNib(ctx, p1, p2, pr, size) {
  const half = size * (0.3 + pr * 0.7) / 2;
  const a = -Math.PI / 4;
  const nx = Math.cos(a) * half, ny = Math.sin(a) * half;
  ctx.save();
  ctx.globalAlpha = BRUSH_MAP.fountain.alpha * state.brushOpacity;
  ctx.fillStyle = state.color;
  ctx.strokeStyle = state.color;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(p1.x - nx, p1.y - ny); ctx.lineTo(p1.x + nx, p1.y + ny);
  ctx.lineTo(p2.x + nx, p2.y + ny); ctx.lineTo(p2.x - nx, p2.y - ny);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

/* =========================================================================
   채우기(페인트통) · 스포이트 — 화면에 보이는 그대로(밑그림+내 그림)를 기준으로 동작
   ========================================================================= */
function visibleComposite() {
  const c = document.createElement('canvas'); c.width = state.canvasW; c.height = state.canvasH;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bgCanvas, 0, 0);
  compositeLayers(ctx);
  return c;
}

function eyedropAt(pt) {
  const x = Math.round(pt.x), y = Math.round(pt.y);
  if (x < 0 || y < 0 || x >= state.canvasW || y >= state.canvasH) return;
  const d = visibleComposite().getContext('2d').getImageData(x, y, 1, 1).data;
  const hex = rgbToHex([d[0], d[1], d[2]]);
  colorState.slot = 'main';
  setColor(hex, { keepTool: true });
  showToast(`색을 골랐습니다 ${hex}`);
  selectBrushTool(state.lastDrawTool || 'pencil_hb');
}

function floodFillAt(pt) {
  const w = state.canvasW, h = state.canvasH;
  const sx = Math.round(pt.x), sy = Math.round(pt.y);
  if (sx < 0 || sy < 0 || sx >= w || sy >= h) return false;
  const ref = visibleComposite().getContext('2d').getImageData(0, 0, w, h).data;
  const si = (sy * w + sx) * 4;
  const r0 = ref[si], g0 = ref[si + 1], b0 = ref[si + 2];
  const tol = 48;
  const same = (i) => Math.abs(ref[i] - r0) + Math.abs(ref[i + 1] - g0) + Math.abs(ref[i + 2] - b0) <= tol;
  const mask = new Uint8Array(w * h);
  const stack = [sx, sy];
  let count = 0;
  while (stack.length) {
    const y = stack.pop(), x0 = stack.pop();
    let x = x0;
    while (x >= 0 && !mask[y * w + x] && same((y * w + x) * 4)) x--;
    x++;
    let up = false, down = false;
    while (x < w && !mask[y * w + x] && same((y * w + x) * 4)) {
      mask[y * w + x] = 1; count++;
      if (y > 0) { const m = !mask[(y - 1) * w + x] && same(((y - 1) * w + x) * 4); if (m && !up) { stack.push(x, y - 1); up = true; } else if (!m) up = false; }
      if (y < h - 1) { const m = !mask[(y + 1) * w + x] && same(((y + 1) * w + x) * 4); if (m && !down) { stack.push(x, y + 1); down = true; } else if (!m) down = false; }
      x++;
    }
  }
  if (!count) return false;
  // 경계의 부드러운 선 아래까지 1px 넓혀 빈틈 없애기
  const grown = new Uint8Array(mask);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    if (!mask[i] && (mask[i - 1] || mask[i + 1] || mask[i - w] || mask[i + w])) grown[i] = 1;
  }
  const img = drawCtx.getImageData(0, 0, w, h);
  const d = img.data;
  const [cr, cg, cb] = hexToRgb(state.color);
  const a = state.brushOpacity;
  for (let i = 0; i < w * h; i++) {
    if (!grown[i]) continue;
    const j = i * 4;
    const da = d[j + 3] / 255;
    const outA = a + da * (1 - a);
    d[j]     = Math.round((cr * a + d[j] * da * (1 - a)) / outA);
    d[j + 1] = Math.round((cg * a + d[j + 1] * da * (1 - a)) / outA);
    d[j + 2] = Math.round((cb * a + d[j + 2] * da * (1 - a)) / outA);
    d[j + 3] = Math.round(outA * 255);
  }
  drawCtx.putImageData(img, 0, 0);
  return true;
}

/* =========================================================================
   도구 선택 UI: 빠른 도구 4칸 + 도구함
   ========================================================================= */
function selectBrushTool(id) {
  if (!BRUSH_MAP[id]) id = 'pencil_hb';
  const b = BRUSH_MAP[id];
  state.tool = id;
  if (!b.action && !b.erase) state.lastDrawTool = id;
  if (!b.action) {
    state.recentTools = [id, ...state.recentTools.filter(t => t !== id)].slice(0, 4);
  }
  // 도구마다 투명도 기억
  state.brushOpacity = state.toolOpacity[id] ?? 1;
  $('brushOpacity').value = Math.round(state.brushOpacity * 100);
  if (b.custom && b.custom.color) { colorState.slot = 'main'; setColor(b.custom.color, { keepTool: true }); }
  if (typeof saveSettings === 'function') saveSettings();
  const size = baseSize();
  const slider = $('brushSize');
  slider.disabled = !!b.action;
  slider.value = size || 1;
  $('brushSizeVal').textContent = b.action ? '-' : size;
  renderQuickTools();
  renderToolbox();
  if (id === 'fill') showToast('색칠할 곳을 누르세요. 밑그림의 선을 경계로 채웁니다.');
  if (id === 'eyedropper') showToast('색을 가져올 곳을 누르세요.');
}

function renderQuickTools() {
  const wrap = $('quickTools');
  wrap.innerHTML = '';
  const ids = state.recentTools.filter(id => BRUSH_MAP[id] && !BRUSH_MAP[id].action);
  if (!ids.includes(state.tool)) ids.unshift(state.tool);
  ids.slice(0, 5).forEach(id => {
    const b = BRUSH_MAP[id];
    const on = id === state.tool;
    const btn = document.createElement('button');
    btn.className = `px-2 py-1.5 rounded-lg text-xs whitespace-nowrap transition ${on ? 'font-semibold bg-white shadow-sm text-blue-600' : 'font-medium text-gray-700'}`;
    btn.innerHTML = `<span class="mr-0.5">${b.icon}</span>${b.name.replace(/ \(.+\)$/, '')}`;
    btn.onclick = () => selectBrushTool(id);
    wrap.appendChild(btn);
  });
}

function renderToolbox() {
  const panel = $('toolboxPanel');
  if (panel.classList.contains('hidden')) return;
  const body = $('toolboxBody');
  body.innerHTML = '';
  const all = Object.values(BRUSH_MAP);
  BRUSH_GROUPS.forEach(g => {
    const items = all.filter(x => x.group === g);
    if (g === '내 브러시') {
      const bar = document.createElement('div');
      bar.className = 'flex items-center gap-2 p-2 rounded-xl bg-blue-50';
      bar.innerHTML = `<div class="flex-1 text-[11px] text-blue-900"><b>지금 도구 설정을 내 브러시로 저장</b><br/>굵기·투명도(선택하면 색도)를 기억합니다</div>
        <label class="text-[11px] flex items-center gap-1"><input type="checkbox" id="cbKeepColor" class="w-3.5 h-3.5" />색 포함</label>
        <button id="cbSave" class="px-2.5 py-1.5 rounded-lg bg-blue-600 text-white text-[11px] font-semibold">⭐ 저장</button>`;
      body.appendChild(bar);
      bar.querySelector('#cbSave').onclick = () => {
        renamingLayer = null; renamingProjectId = null;
        pendingBrushKeepColor = bar.querySelector('#cbKeepColor').checked;
        $('renameModal').querySelector('h3').textContent = '내 브러시 이름';
        $('renameInput').value = `${brushDef().name.replace(/ \(.+\)$/, '')} ${Math.round(baseSize())}`;
        namingBrush = true;
        $('renameModal').classList.remove('hidden');
      };
      if (!items.length) return;
    }
    const sec = document.createElement('div');
    sec.innerHTML = `<div class="text-[11px] font-semibold text-gray-500 mb-1.5">${g}</div>`;
    const grid = document.createElement('div');
    grid.className = 'grid grid-cols-3 gap-1.5';
    items.forEach(b => {
      const on = b.id === state.tool;
      const btn = document.createElement('button');
      btn.className = `rounded-xl p-1.5 text-left border-2 transition bg-white ${on ? 'border-blue-600' : 'border-transparent hover:border-gray-200'}`;
      const prev = document.createElement('canvas');
      prev.width = 220; prev.height = 64;
      prev.className = 'w-full rounded-md bg-[#fbfaf7] block';
      prev.style.aspectRatio = '220 / 64';
      btn.appendChild(prev);
      const label = document.createElement('div');
      label.className = 'text-[11px] font-semibold text-gray-800 mt-1 truncate';
      label.textContent = `${b.icon} ${b.name}`;
      btn.appendChild(label);
      btn.onclick = () => { selectBrushTool(b.id); $('toolboxPanel').classList.add('hidden'); syncToolboxButton(); };
      if (b.custom) {
        btn.classList.add('relative');
        const del = document.createElement('span');
        del.className = 'absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/50 text-white text-[10px] flex items-center justify-center';
        del.textContent = '✕';
        del.onclick = async (e) => { e.stopPropagation(); if (await askConfirm('내 브러시 삭제', `'${b.name}'을(를) 지울까요?`)) deleteCustomBrush(b.id); };
        btn.appendChild(del);
      }
      grid.appendChild(btn);
      drawBrushPreview(prev, b);
    });
    sec.appendChild(grid);
    body.appendChild(sec);
  });
}

// 도구함의 각 칸에 실제 붓으로 그은 견본을 그린다
const previewGlaze = document.createElement('canvas');
function drawBrushPreview(canvas, b) {
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fbfaf7'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (b.action) {
    ctx.font = '28px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(b.icon, canvas.width / 2, canvas.height / 2 + 2);
    return;
  }
  const tmp = document.createElement('canvas'); tmp.width = canvas.width; tmp.height = canvas.height;
  const tctx = tmp.getContext('2d', { willReadFrequently: true });
  if (b.erase || b.id === 'smudge') {
    // 지우개·문지르기는 먼저 칠해 둔 위에서 시연
    tctx.fillStyle = state.color.toLowerCase() === '#ffffff' ? '#1c1c1e' : state.color;
    tctx.globalAlpha = 0.85; tctx.fillRect(10, 12, canvas.width - 20, canvas.height - 24); tctx.globalAlpha = 1;
    if (b.id === 'smudge') { tctx.fillStyle = '#f59e0b'; tctx.fillRect(canvas.width / 2, 12, canvas.width / 2 - 10, canvas.height - 24); }
  }
  const savedTool = state.tool, savedSize = state.toolSizes[b.id];
  T.draw = tctx; T.drawCanvas = tmp; T.glazeCanvas = previewGlaze; T.glaze = previewGlaze.getContext('2d');
  T.w = tmp.width; T.h = tmp.height; T.preview = true;
  try {
    state.tool = b.id;
    state.toolSizes[b.id] = Math.min(b.custom ? b.custom.size : b.size, 22);
    const n = 48, pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      pts.push({ x: 18 + t * (canvas.width - 36), y: canvas.height / 2 + Math.sin(t * Math.PI * 2) * (canvas.height * 0.2) });
    }
    brushBeginStroke(pts[0], { type: 'pen', pressure: 0.3 });
    pts.slice(1).forEach((p, i) => brushMove(p, { type: 'pen', pressure: 0.25 + 0.65 * Math.sin((i / n) * Math.PI) }));
    brushEndStroke();
  } finally {
    state.tool = savedTool;
    if (savedSize === undefined) delete state.toolSizes[b.id]; else state.toolSizes[b.id] = savedSize;
    useRealTarget();
  }
  ctx.drawImage(tmp, 0, 0);
}

let pendingBrushKeepColor = false, namingBrush = false;
