/* 레이어 — 밑그림·선화·채색을 층으로 나눠 그리기
   각 레이어는 화면에 겹쳐 놓인 캔버스 하나. 붓은 '활성 레이어'(drawCanvas/drawCtx)에 그린다. */
'use strict';

// 해상도가 높을수록 레이어 한 장이 차지하는 메모리가 커서 최대 장수를 줄임
function layerMax() { const r = state.pen.resolution || 2400; return r >= 3200 ? 4 : r >= 2400 ? 6 : 8; }
const BLEND_MODES = [
  ['normal', '보통'], ['multiply', '곱하기'], ['screen', '스크린'], ['overlay', '오버레이'], ['soft-light', '소프트 라이트'], ['color', '색상']
];
const layerStack = document.getElementById('layerStack');
let layerSeq = 1;

function makeLayer(name) {
  const c = document.createElement('canvas');
  c.width = state.canvasW; c.height = state.canvasH;
  c.className = 'absolute inset-0 w-full h-full block pointer-events-none';
  return { id: `L${layerSeq++}`, name: name || `레이어 ${layerSeq - 1}`, canvas: c, ctx: ctx2d(c, false) /* GPU 캔버스: 붓질이 빠름 */, visible: true, opacity: 1, blend: 'normal', alphaLock: false, smap: makeSmudgeMap() };
}
/* 번짐 지도: 그림의 각 자리가 손가락으로 얼마나 잘 번지는지(0~1)를 1/4 크기로 기억.
   연필·목탄 자리는 잘 번지고, 마른 잉크·마커 자리는 거의 안 번짐. 빈 자리는 0,
   불러온 그림·AI 화풍처럼 재료를 모르는 레이어는 중간(0.5) */
const SMAP_SCALE = 4;
function makeSmudgeMap(fill = 0) {
  const m = document.createElement('canvas');
  m.width = Math.max(1, Math.ceil(state.canvasW / SMAP_SCALE)); m.height = Math.max(1, Math.ceil(state.canvasH / SMAP_SCALE));
  if (fill > 0) { const x = m.getContext('2d'); x.fillStyle = `rgba(0,0,0,${fill})`; x.fillRect(0, 0, m.width, m.height); }
  return m;
}
function activeLayer() { return state.layers[state.activeLayer]; }
function applyLayerStyle(L) {
  L.canvas.style.opacity = String(L.opacity);
  L.canvas.style.mixBlendMode = L.blend;
  L.canvas.style.display = L.visible ? 'block' : 'none';
}
function rebuildLayerDom() {
  // strokeCanvas(물감층 미리보기)는 활성 레이어 바로 위에 끼워 넣으므로 따로 보관
  const sc = document.getElementById('strokeCanvas');
  layerStack.innerHTML = '';
  state.layers.forEach(L => { applyLayerStyle(L); layerStack.appendChild(L.canvas); });
  if (sc) activeLayer() ? activeLayer().canvas.after(sc) : layerStack.appendChild(sc);
}
function setActiveLayer(i) {
  state.activeLayer = Math.max(0, Math.min(state.layers.length - 1, i));
  const L = activeLayer();
  drawCanvas = L.canvas; drawCtx = L.ctx;
  const sc = document.getElementById('strokeCanvas');
  if (sc) L.canvas.after(sc);
  if (typeof useRealTarget === 'function') useRealTarget();
  renderLayerPanel();
}
function resetLayers() {
  layerSeq = 1;
  state.layers = [makeLayer('레이어 1')];
  rebuildLayerDom();
  setActiveLayer(0);
}

// 모든 보이는 레이어를 ctx 위에 합성 (보이는 화면과 같은 혼합 방식)
function compositeLayers(ctx) {
  for (const L of state.layers) {
    if (!L.visible || L.opacity <= 0) continue;
    ctx.save();
    ctx.globalAlpha = L.opacity;
    ctx.globalCompositeOperation = L.blend === 'normal' ? 'source-over' : L.blend;
    ctx.drawImage(L.canvas, 0, 0);
    ctx.restore();
  }
}

/* 알파 잠금: 이미 칠해진 곳에만 색이 들어가게 (선 밖으로 안 나감) */
function applyAlphaLock(L, before, rect) {
  if (!L.alphaLock || !before) return;
  const { x, y, w, h } = clampRect(rect);
  if (w <= 0 || h <= 0) return;
  const img = L.ctx.getImageData(x, y, w, h), d = img.data, b = regionOf(before, x, y, w, h).data;
  for (let row = 0; row < h; row++) for (let col = 0; col < w; col++) {
    const q = (row * w + col) * 4, bq = q;
    const a = b[bq + 3];
    if (a === 0) { d[q] = d[q + 1] = d[q + 2] = d[q + 3] = 0; }
    else d[q + 3] = a;
  }
  L.ctx.putImageData(img, x, y);
}

/* ---------- 레이어 패널 ---------- */
let thumbTimer = null;
function scheduleLayerThumbs() { clearTimeout(thumbTimer); thumbTimer = setTimeout(renderLayerPanel, 250); }

function renderLayerPanel() {
  const panel = document.getElementById('layerPanel');
  const label = document.getElementById('layerBtnLabel');
  if (label && state.layers.length) label.textContent = `레이어 ${state.activeLayer + 1}/${state.layers.length}`;
  if (!panel || panel.classList.contains('hidden')) return;
  $('layerCount').textContent = `${state.layers.length}/${layerMax()}`;
  const list = $('layerList');
  list.innerHTML = '';
  for (let i = state.layers.length - 1; i >= 0; i--) {
    const L = state.layers[i];
    const on = i === state.activeLayer;
    const row = document.createElement('div');
    row.className = `flex items-center gap-2 p-1.5 rounded-xl cursor-pointer border-2 ${on ? 'border-blue-600 bg-blue-50' : 'border-transparent bg-white hover:bg-gray-50'}`;
    const th = document.createElement('canvas');
    th.width = 64; th.height = 48;
    th.className = 'rounded-md border border-black/10 shrink-0';
    th.style.width = '48px'; th.style.height = '36px';
    th.style.background = 'repeating-conic-gradient(#eee 0% 25%, #fff 0% 50%) 50% / 10px 10px';
    const tctx = th.getContext('2d');
    const s = Math.min(64 / state.canvasW, 48 / state.canvasH);
    const tw = state.canvasW * s, tHh = state.canvasH * s;
    tctx.drawImage(L.canvas, (64 - tw) / 2, (48 - tHh) / 2, tw, tHh);
    const name = document.createElement('div');
    name.className = 'flex-1 min-w-0';
    name.innerHTML = `<div class="text-xs font-semibold truncate">${escapeHtml(L.name)}</div><div class="text-[10px] text-gray-400">${BLEND_MODES.find(b => b[0] === L.blend)[1]} · ${Math.round(L.opacity * 100)}%${L.alphaLock ? ' · 알파 잠금' : ''}</div>`;
    const eye = document.createElement('button');
    eye.className = `w-7 h-7 rounded-lg text-sm ${L.visible ? '' : 'opacity-40'}`;
    eye.textContent = L.visible ? '👁' : '🚫'; eye.title = '보이기/숨기기';
    eye.onclick = (e) => { e.stopPropagation(); L.visible = !L.visible; applyLayerStyle(L); renderLayerPanel(); };
    const lock = document.createElement('button');
    lock.className = `w-7 h-7 rounded-lg text-sm ${L.alphaLock ? '' : 'opacity-30'}`;
    lock.textContent = '🔒'; lock.title = '알파 잠금: 칠해진 곳에만 칠하기';
    lock.onclick = (e) => { e.stopPropagation(); L.alphaLock = !L.alphaLock; renderLayerPanel(); showToast(L.alphaLock ? `'${L.name}' 알파 잠금: 이미 칠한 곳에만 칠해집니다` : '알파 잠금을 풀었습니다', 1800); };
    row.append(th, name, eye, lock);
    row.onclick = () => setActiveLayer(i);
    list.appendChild(row);
  }
  const L = activeLayer();
  $('layerOpacity').value = Math.round(L.opacity * 100);
  $('layerOpacityVal').textContent = `${Math.round(L.opacity * 100)}%`;
  $('layerBlend').value = L.blend;
  $('layerAdd').disabled = $('layerDup').disabled = state.layers.length >= layerMax();
  $('layerUp').disabled = state.activeLayer >= state.layers.length - 1;
  $('layerDown').disabled = $('layerMerge').disabled = state.activeLayer <= 0;
  $('layerDelete').disabled = state.layers.length <= 1;
}

/* 레이어 구조 변경도 실행 취소 가능 (추가·복제·삭제·순서·합치기) */
function pushStructUndo(entry) {
  entry.struct = true;
  state.undoStack.push(entry);
  if (state.undoStack.length > UNDO_MAX) state.undoStack.shift();
  state.redoStack = [];
  updateUndoButtons();
  timelapseCapture();
}
function insertLayerAt(L, idx) { state.layers.splice(idx, 0, L); rebuildLayerDom(); setActiveLayer(idx); }
function removeLayerAt(idx) { state.layers.splice(idx, 1); rebuildLayerDom(); setActiveLayer(Math.min(idx, state.layers.length - 1)); }
// dir: 'undo' | 'redo'
function applyStruct(it, dir) {
  const back = dir === 'undo';
  if (it.kind === 'add') { back ? removeLayerAt(it.index) : insertLayerAt(it.layer, it.index); }
  else if (it.kind === 'delete') { back ? insertLayerAt(it.layer, it.index) : removeLayerAt(it.index); }
  else if (it.kind === 'move') {
    const [a, b] = back ? [it.to, it.from] : [it.from, it.to];
    [state.layers[a], state.layers[b]] = [state.layers[b], state.layers[a]];
    rebuildLayerDom(); setActiveLayer(b);
  } else if (it.kind === 'merge') {
    if (back) {
      it.below.ctx.putImageData(it.belowBefore, 0, 0);
      insertLayerAt(it.top, it.index);
    } else {
      it.below.ctx.putImageData(it.belowAfter, 0, 0);
      removeLayerAt(it.index);
      setActiveLayer(it.index - 1);
    }
  }
  renderLayerPanel();
}

function addLayer(dupFrom) {
  if (state.layers.length >= layerMax()) { showToast(`레이어는 ${layerMax()}개까지 만들 수 있습니다 (iPad 메모리 보호)`); return; }
  const L = makeLayer(dupFrom ? `${dupFrom.name} 복사` : null);
  if (dupFrom) { L.ctx.drawImage(dupFrom.canvas, 0, 0); L.opacity = dupFrom.opacity; L.blend = dupFrom.blend; if (dupFrom.smap) { const x = L.smap.getContext('2d'); x.globalCompositeOperation = 'copy'; x.drawImage(dupFrom.smap, 0, 0); } }
  const idx = state.activeLayer + 1;
  insertLayerAt(L, idx);
  pushStructUndo({ kind: 'add', layer: L, index: idx });
}
function moveLayer(dir) {
  const i = state.activeLayer, j = i + dir;
  if (j < 0 || j >= state.layers.length) return;
  [state.layers[i], state.layers[j]] = [state.layers[j], state.layers[i]];
  rebuildLayerDom(); setActiveLayer(j);
  pushStructUndo({ kind: 'move', from: i, to: j });
}
function deleteLayer() {
  if (state.layers.length <= 1) return;
  const idx = state.activeLayer, L = activeLayer();
  removeLayerAt(idx);
  pushStructUndo({ kind: 'delete', layer: L, index: idx });
  showToast(`'${L.name}'을(를) 지웠습니다. 실행 취소(두 손가락 탭)로 되돌릴 수 있습니다.`, 2600);
}
function mergeDown() {
  const i = state.activeLayer; if (i <= 0) return;
  const top = state.layers[i], below = state.layers[i - 1];
  const belowBefore = below.ctx.getImageData(0, 0, state.canvasW, state.canvasH);
  below.ctx.save();
  below.ctx.globalAlpha = top.visible ? top.opacity : 0;
  below.ctx.globalCompositeOperation = top.blend === 'normal' ? 'source-over' : top.blend;
  below.ctx.drawImage(top.canvas, 0, 0);
  below.ctx.restore();
  // 번짐 지도도 위 레이어 그림이 있는 자리는 위 레이어 값으로
  if (top.smap && below.smap && top.visible) {
    const W = top.smap.width, H = top.smap.height;
    const m = document.createElement('canvas'); m.width = W; m.height = H;
    const mx = m.getContext('2d'); mx.drawImage(top.canvas, 0, 0, W, H); // 위 그림의 모양(알파)
    const bx = below.smap.getContext('2d');
    bx.save(); bx.globalCompositeOperation = 'destination-out'; bx.drawImage(m, 0, 0); bx.restore();
    const t = document.createElement('canvas'); t.width = W; t.height = H;
    const tx = t.getContext('2d'); tx.drawImage(top.smap, 0, 0); tx.globalCompositeOperation = 'destination-in'; tx.drawImage(m, 0, 0);
    bx.drawImage(t, 0, 0);
  }
  const belowAfter = below.ctx.getImageData(0, 0, state.canvasW, state.canvasH);
  removeLayerAt(i); setActiveLayer(i - 1);
  pushStructUndo({ kind: 'merge', top, below, index: i, belowBefore, belowAfter });
  showToast(`'${top.name}'을(를) '${below.name}'에 합쳤습니다. 실행 취소로 되돌릴 수 있습니다.`, 2600);
}
function renameLayer() {
  const L = activeLayer();
  renamingProjectId = null;
  renamingLayer = L;
  $('renameModal').querySelector('h3').textContent = '레이어 이름 변경';
  $('renameInput').value = L.name;
  $('renameModal').classList.remove('hidden');
}
let renamingLayer = null;

/* 저장·불러오기용 */
function serializeLayers() {
  return state.layers.map(L => ({ name: L.name, visible: L.visible, opacity: L.opacity, blend: L.blend, alphaLock: L.alphaLock, isStyle: !!L.isStyle, data: L.canvas.toDataURL('image/png'), smap: L.smap ? L.smap.toDataURL('image/png') : null }));
}
async function restoreLayers(list) {
  layerSeq = 1;
  state.layers = [];
  for (const it of list) {
    const L = makeLayer(it.name);
    Object.assign(L, { visible: it.visible !== false, opacity: it.opacity ?? 1, blend: it.blend || 'normal', alphaLock: !!it.alphaLock, isStyle: !!it.isStyle });
    if (it.data) { const img = await loadImage(it.data); L.ctx.drawImage(img, 0, 0, state.canvasW, state.canvasH); }
    // 번짐 지도: 저장돼 있으면 그대로, 옛 작품이면 '중간'으로
    if (it.smap) { const m = await loadImage(it.smap); L.smap.getContext('2d').drawImage(m, 0, 0, L.smap.width, L.smap.height); }
    else if (it.data) L.smap = makeSmudgeMap(0.5);
    state.layers.push(L);
  }
  if (!state.layers.length) state.layers.push(makeLayer('레이어 1'));
  rebuildLayerDom(); setActiveLayer(state.layers.length - 1);
}

function initLayerPanel() {
  $('btnLayers').onclick = () => {
    $('layerPanel').classList.toggle('hidden');
    if (!$('layerPanel').classList.contains('hidden')) { ['toolboxPanel', 'colorPanel', 'penPanel'].forEach(id => $(id).classList.add('hidden')); renderCategoryBar(); }
    renderLayerPanel();
  };
  $('closeLayerPanel').onclick = () => $('layerPanel').classList.add('hidden');
  $('layerAdd').onclick = () => addLayer();
  $('layerDup').onclick = () => addLayer(activeLayer());
  $('layerUp').onclick = () => moveLayer(1);
  $('layerDown').onclick = () => moveLayer(-1);
  $('layerMerge').onclick = mergeDown;
  $('layerDelete').onclick = deleteLayer;
  $('layerRename').onclick = renameLayer;
  $('layerClear').onclick = () => $('btnClearDraw').click();
  $('layerOpacity').oninput = (e) => { const L = activeLayer(); L.opacity = Number(e.target.value) / 100; applyLayerStyle(L); $('layerOpacityVal').textContent = `${e.target.value}%`; };
  $('layerOpacity').onchange = () => renderLayerPanel();
  const sel = $('layerBlend');
  sel.innerHTML = BLEND_MODES.map(([v, n]) => `<option value="${v}">${n}</option>`).join('');
  sel.onchange = (e) => { const L = activeLayer(); L.blend = e.target.value; applyLayerStyle(L); renderLayerPanel(); };
}
