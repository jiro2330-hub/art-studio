/* 내보내기 — 그림 PNG / 내 그림만 투명 PNG / 레이어 정보 / 타임랩스 영상
   타임랩스: 획을 하나 그을 때마다 작은 장면을 기록해 두었다가 영상으로 만든다 */
'use strict';

/* ---------- 파일 저장 (iPad는 공유 시트 → 사진 앱·파일 앱 저장) ---------- */
async function deliverBlob(blob, name, title) {
  const file = new File([blob], name, { type: blob.type });
  const isTouch = navigator.maxTouchPoints > 1;
  if (isTouch && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title }); return true; }
    catch (err) { if (err && err.name === 'AbortError') return false; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.download = name; a.href = url; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 8000);
  return true;
}
function stampName(ext) { return `AIArtStudio_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.${ext}`; }

async function exportPNG(transparent) {
  let c;
  if (transparent) {
    c = document.createElement('canvas'); c.width = state.canvasW; c.height = state.canvasH;
    compositeLayers(ctx2d(c));
  } else c = createMergedCanvas(true);
  const blob = await new Promise(r => c.toBlob(r, 'image/png'));
  if (await deliverBlob(blob, stampName('png'), '내 그림')) showToast(transparent ? '배경 없이 내 그림만 투명 PNG로 저장했습니다.' : 'PNG 이미지로 저장했습니다.');
}

/* ---------- 타임랩스 기록 ---------- */
const TL = { frames: [], maxFrames: 1800, side: 720, pending: false, last: 0 };
function timelapseReset() { TL.frames = []; updateTimelapseLabel(); }
function timelapseCapture() {
  if (!state.layers || !state.layers.length) return;
  // 너무 자주 찍지 않도록 한 번에 하나씩, 최소 120ms 간격
  if (TL.pending) { TL.dirty = true; return; }
  TL.pending = true; TL.dirty = false;
  setTimeout(() => {
    const s = Math.min(1, TL.side / Math.max(state.canvasW, state.canvasH));
    const c = document.createElement('canvas');
    c.width = Math.round(state.canvasW * s / 2) * 2; c.height = Math.round(state.canvasH * s / 2) * 2;
    const ctx = c.getContext('2d');
    ctx.scale(c.width / state.canvasW, c.height / state.canvasH);
    paintBackground(ctx, false);
    compositeLayers(ctx);
    c.toBlob(b => {
      TL.pending = false;
      // 기록하는 동안 또 바뀌었으면 한 장 더
      if (TL.dirty) timelapseCapture();
      if (!b) return;
      TL.frames.push(b);
      // 너무 많아지면 하나 걸러 하나씩 버려 메모리를 지킴 (영상 길이는 유지)
      if (TL.frames.length > TL.maxFrames) TL.frames = TL.frames.filter((_, i) => i % 2 === 0 || i === TL.frames.length - 1);
      updateTimelapseLabel();
    }, 'image/jpeg', 0.72);
  }, 120);
}
function updateTimelapseLabel() {
  const el = document.getElementById('exportTimelapseInfo');
  if (el) el.textContent = TL.frames.length ? `${TL.frames.length}장면 기록됨` : '그리기 시작하면 자동 기록';
}

function pickVideoMime() {
  const types = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  if (typeof MediaRecorder === 'undefined') return null;
  return types.find(t => { try { return MediaRecorder.isTypeSupported(t); } catch (_) { return false; } }) || null;
}

async function exportTimelapse() {
  if (TL.frames.length < 2) { showToast('타임랩스로 만들 장면이 아직 없습니다. 그림을 몇 번 그은 뒤 다시 시도하세요.', 3000); return; }
  const mime = pickVideoMime();
  if (!mime || !HTMLCanvasElement.prototype.captureStream) { showToast('이 브라우저는 영상 만들기를 지원하지 않습니다. (iPadOS 14.5 이상 Safari 필요)', 4000); return; }
  const overlay = $('processingOverlay');
  overlay.classList.remove('hidden');
  setProgress('타임랩스 영상 만드는 중...', 0);
  try {
    const first = await createImageBitmap(TL.frames[0]);
    const c = document.createElement('canvas'); c.width = first.width; c.height = first.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(first, 0, 0);
    // 최대 20초 영상: 장면이 많으면 건너뛰며 재생
    const fps = 30;
    const maxFrames = fps * 20;
    const step = Math.max(1, TL.frames.length / maxFrames);
    const picks = [];
    for (let f = 0; f < TL.frames.length; f += step) picks.push(TL.frames[Math.floor(f)]);
    // 마지막 완성 그림은 1.5초 동안 보여 줌
    const finalHold = Math.round(fps * 1.5);
    const stream = c.captureStream(fps);
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_000_000 });
    const chunks = [];
    rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    const done = new Promise(r => { rec.onstop = r; });
    rec.start();
    const frameMs = 1000 / fps;
    const total = picks.length + finalHold;
    for (let i = 0; i < total; i++) {
      const t0 = performance.now();
      const blob = picks[Math.min(i, picks.length - 1)];
      if (i < picks.length || i === picks.length) {
        const bmp = await createImageBitmap(blob);
        ctx.drawImage(bmp, 0, 0, c.width, c.height);
        bmp.close && bmp.close();
      }
      if (i % 10 === 0) setProgress('타임랩스 영상 만드는 중...', i / total);
      const wait = frameMs - (performance.now() - t0);
      await new Promise(r => setTimeout(r, Math.max(0, wait)));
    }
    rec.stop();
    await done;
    const type = mime.split(';')[0];
    const blob = new Blob(chunks, { type });
    setProgress('완료', 1);
    if (await deliverBlob(blob, stampName(type === 'video/mp4' ? 'mp4' : 'webm'), '그림 타임랩스')) showToast(`타임랩스 영상을 저장했습니다 (${Math.round(total / fps)}초).`, 3000);
  } catch (err) {
    console.error(err);
    showToast(`영상을 만들지 못했습니다: ${err.message || err}`, 4000);
  } finally {
    overlay.classList.add('hidden');
  }
}

function initExport() {
  const menu = $('exportMenu');
  $('btnExportPNG').onclick = (e) => {
    e.stopPropagation();
    menu.classList.toggle('hidden');
    updateTimelapseLabel();
  };
  document.addEventListener('pointerdown', (e) => { if (!menu.classList.contains('hidden') && !e.target.closest('#exportMenu, #btnExportPNG')) menu.classList.add('hidden'); });
  $('exportFull').onclick = () => { menu.classList.add('hidden'); exportPNG(false); };
  $('exportTransparent').onclick = () => { menu.classList.add('hidden'); exportPNG(true); };
  $('exportTimelapse').onclick = () => { menu.classList.add('hidden'); exportTimelapse(); };
  updateTimelapseLabel();
}

/* ---------- 예측 입력: 펜이 곧 갈 곳을 미리 옅게 그려 지연감을 줄임 ---------- */
const predictCanvas = document.getElementById('predictCanvas');
const predictCtx = ctx2d(predictCanvas);
function drawPrediction(e) {
  if (!e.getPredictedEvents) return;
  const pred = e.getPredictedEvents();
  if (predictCanvas.width !== state.canvasW) { predictCanvas.width = state.canvasW; predictCanvas.height = state.canvasH; }
  predictCtx.clearRect(0, 0, predictCanvas.width, predictCanvas.height);
  const b = brushDef();
  // 손떨림 보정이 강하면 예측이 오히려 어색하므로 끔. 지우개·특수 도구도 제외
  if (!pred.length || state.pen.stabilize > 35 || b.erase || b.action || ['finger', 'smudge', 'waterbrush', 'scatter', 'spatter', 'salt', 'glitter', 'glow', 'blur', 'tint', 'tone', 'roller', 'spray', 'sponge'].includes(b.eng)) return;
  const from = ink.ctrl || ink.raw;
  if (!from) return;
  predictCtx.save();
  predictCtx.globalAlpha = 0.45;
  predictCtx.strokeStyle = cssColor(typeof inkColor === 'function' ? inkColor(b) : state.color);
  predictCtx.lineCap = 'round'; predictCtx.lineJoin = 'round';
  predictCtx.lineWidth = Math.max(1, brushSize() * (0.4 + normPressure(ink.info)) * 0.8);
  predictCtx.beginPath();
  predictCtx.moveTo(from.x, from.y);
  if (ink.raw) predictCtx.lineTo(ink.raw.x, ink.raw.y);
  for (const p of pred) { const q = getCanvasPoint(p); predictCtx.lineTo(q.x, q.y); }
  predictCtx.stroke();
  predictCtx.restore();
}
function clearPrediction() { predictCtx.clearRect(0, 0, predictCanvas.width, predictCanvas.height); }
