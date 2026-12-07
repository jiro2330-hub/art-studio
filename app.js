/* AI 아트 스튜디오 — 사진으로 초안(밑그림)을 만들거나 그림을 완성하는 웹앱
   - 완전 오프라인 동작 (서비스 워커 캐시)
   - 완성: 기기 안에서 도는 신경망 화풍 변환 (Magenta arbitrary style transfer, TensorFlow.js)
   - 초안: 형태 → 윤곽선 → 명암 → 색 영역 4단계 밑그림, 격자, 사진 색 팔레트 */
'use strict';

/* =========================================================================
   1. 화풍 프리셋
   ========================================================================= */
const CATEGORIES = ['전체', '내 스타일', '시대별 사조', '거장 화가', '동양·전통', '현대·일러스트'];

const STYLES = [
  { id: 'renaissance', category: '시대별 사조', name: '르네상스', subtitle: '고전 유화·키아로스쿠로', color: '#8B5A2B', strength: 62, engine: 'toneVignette', params: { r: 1.15, g: 1.02, b: 0.78, contrast: 1.25, vignette: 0.55, grain: 14 } },
  { id: 'baroque', category: '시대별 사조', name: '바로크', subtitle: '강렬한 명암·극적 조명', color: '#5C3A21', strength: 65, engine: 'toneVignette', params: { r: 1.18, g: 0.95, b: 0.65, contrast: 1.55, vignette: 0.78, grain: 10 } },
  { id: 'rococo', category: '시대별 사조', name: '로코코', subtitle: '화려한 파스텔·귀족풍', color: '#D4A5A5', strength: 60, engine: 'pastelSoft', params: { tint: [255, 224, 232], lift: 34, sat: 1.15 } },
  { id: 'impressionism', category: '시대별 사조', name: '인상주의', subtitle: '빛의 산란·짧은 붓터치', color: '#6B9AC4', strength: 65, engine: 'brushStrokes', params: { count: 4200, len: 14, width: 4.5, angleMode: 'diagonal', sat: 1.35 } },
  { id: 'expressionism', category: '시대별 사조', name: '표현주의', subtitle: '거친 필치·강렬한 감정', color: '#C84B31', strength: 68, engine: 'brushStrokes', params: { count: 3200, len: 22, width: 6.5, angleMode: 'chaotic', sat: 1.75, contrast: 1.3 } },
  { id: 'fauvism', category: '시대별 사조', name: '야수파', subtitle: '원색의 해방·과감한 채색', color: '#E05A47', strength: 70, engine: 'fauvism', params: { levels: 5, sat: 2.3 } },
  { id: 'art_nouveau', category: '시대별 사조', name: '아르누보', subtitle: '우아한 곡선·식물 장식', color: '#6D8B74', strength: 64, engine: 'inkPoster', params: { levels: 6, edgeThreshold: 42, palette: 'nouveau', border: true } },
  { id: 'surrealism', category: '시대별 사조', name: '초현실주의', subtitle: '몽환적·꿈의 풍경', color: '#4A4E69', strength: 66, engine: 'surrealWave', params: { amp: 8, freq: 0.035 } },

  { id: 'van_gogh', category: '거장 화가', name: '빈센트 반 고흐', subtitle: '소용돌이 임파스토 유화', color: '#1D4E89', strength: 72, engine: 'vanGogh', params: { count: 4800, len: 18, width: 4.8 } },
  { id: 'klimt', category: '거장 화가', name: '구스타프 클림트', subtitle: '화려한 금박 모자이크', color: '#C9A227', strength: 70, engine: 'klimtGold', params: { tile: 14 } },
  { id: 'monet', category: '거장 화가', name: '클로드 모네', subtitle: '수련의 빛·부드러운 색채', color: '#5B8E7D', strength: 64, engine: 'pointillism', params: { count: 6500, radius: 4.5, pastel: true } },
  { id: 'picasso', category: '거장 화가', name: '파블로 피카소', subtitle: '기하학 분할 입체파', color: '#3D5A80', strength: 75, engine: 'cubism', params: { shards: 240 } },
  { id: 'munch', category: '거장 화가', name: '에드바르 뭉크', subtitle: '물결치는 선·상징주의', color: '#9B2226', strength: 68, engine: 'munchWave', params: {} },
  { id: 'mucha', category: '거장 화가', name: '알폰스 무하', subtitle: '장식적 선화·포스터 아트', color: '#B08968', strength: 64, engine: 'inkPoster', params: { levels: 6, edgeThreshold: 38, palette: 'mucha', border: true } },
  { id: 'schiele', category: '거장 화가', name: '에곤 실레', subtitle: '날카로운 선·오스트리아 표현주의', color: '#7F5539', strength: 66, engine: 'schiele', params: {} },
  { id: 'frida', category: '거장 화가', name: '프리다 칼로', subtitle: '멕시코 민속·강렬한 자화상', color: '#2A9D8F', strength: 64, engine: 'fauvism', params: { levels: 7, sat: 1.85, warm: true } },
  { id: 'warhol', category: '거장 화가', name: '앤디 워홀', subtitle: '팝아트 4분할·하프톤', color: '#E63946', strength: 80, engine: 'warholPop', params: {} },
  { id: 'hopper', category: '거장 화가', name: '에드워드 호퍼', subtitle: '고독한 빛·미국 리얼리즘', color: '#264653', strength: 60, engine: 'toneVignette', params: { r: 0.92, g: 1.05, b: 1.15, contrast: 1.38, vignette: 0.45, grain: 6 } },

  { id: 'sumukhwa', category: '동양·전통', name: '한국 수묵담채화', subtitle: '먹의 번짐·여백의 미', color: '#343A40', strength: 72, engine: 'sumukhwa', params: {} },
  { id: 'minhwa', category: '동양·전통', name: '한국 전통 민화', subtitle: '오방색 채색·전통 도상', color: '#BC4749', strength: 66, engine: 'inkPoster', params: { levels: 5, edgeThreshold: 40, palette: 'minhwa', border: false } },
  { id: 'ukiyoe', category: '동양·전통', name: '우키요에 판화', subtitle: '굵은 먹선·에도 목판화', color: '#2B59C3', strength: 68, engine: 'inkPoster', params: { levels: 5, edgeThreshold: 35, palette: 'ukiyoe', border: false } },
  { id: 'gongbi', category: '동양·전통', name: '동양 공필화', subtitle: '비단 위 세밀한 필치', color: '#6C757D', strength: 60, engine: 'inkPoster', params: { levels: 8, edgeThreshold: 48, palette: 'silk', border: false } },
  { id: 'stained_glass', category: '동양·전통', name: '스테인드글라스', subtitle: '빛이 투과하는 색유리', color: '#5A189A', strength: 75, engine: 'stainedGlass', params: { cellSize: 22 } },

  { id: 'watercolor', category: '현대·일러스트', name: '투명 수채화', subtitle: '물감 번짐·수채화지 질감', color: '#4EA8DE', strength: 62, engine: 'watercolor', params: {} },
  { id: 'ghibli', category: '현대·일러스트', name: '셀 애니메이션', subtitle: '따뜻한 수작업 셀 애니', color: '#52B788', strength: 64, engine: 'inkPoster', params: { levels: 7, edgeThreshold: 46, palette: 'ghibli', border: false } },
  { id: 'cyberpunk', category: '현대·일러스트', name: '사이버펑크', subtitle: '네온 조명·미래 SF 아트', color: '#B5179E', strength: 70, engine: 'cyberpunk', params: {} },
  { id: 'pencil_sketch', category: '현대·일러스트', name: '연필 소묘', subtitle: '흑연 해칭·스케치북 질감', color: '#495057', strength: 78, engine: 'pencilSketch', params: {} },
  { id: 'impasto', category: '현대·일러스트', name: '나이프 유화', subtitle: '두꺼운 팔레트 나이프 질감', color: '#D97706', strength: 68, engine: 'brushStrokes', params: { count: 2800, len: 24, width: 9, angleMode: 'knife', sat: 1.3 } },
  { id: 'storybook', category: '현대·일러스트', name: '동화책 일러스트', subtitle: '포근한 색연필·과슈 화풍', color: '#F4A261', strength: 62, engine: 'pastelSoft', params: { tint: [255, 240, 210], lift: 22, sat: 1.35, grain: 16 } },
  { id: 'pixel_art', category: '현대·일러스트', name: '레트로 픽셀 아트', subtitle: '16비트 도트 그래픽', color: '#7209B7', strength: 82, engine: 'pixelArt', params: { size: 10, levels: 6 } }
];

// 사용자가 고른 그림으로 화풍을 지정하는 특수 프리셋 (AI 전용)
const CUSTOM_STYLE = { id: 'custom', category: '내 스타일', name: '내 그림으로', subtitle: '갖고 있는 그림 사진의 화풍', color: '#111827', strength: 75, engine: 'custom', params: {} };

const SWATCH_COLORS = ['#1c1c1e', '#ef4444', '#f97316', '#eab308', '#22c55e', '#007aff', '#8b5cf6', '#ffffff'];
const GRID_STEPS = [0, 3, 4, 6, 8];

/* =========================================================================
   2. 전역 상태
   ========================================================================= */
const state = {
  canvasW: 800,
  canvasH: 600,
  originalCanvas: document.createElement('canvas'),
  transformedCanvas: document.createElement('canvas'),
  outlineCanvas: document.createElement('canvas'),
  hasTransformed: false,

  engineMode: 'ai',          // 'ai' | 'filter'
  aiMaxSide: 512,
  customStyleCanvas: null,

  selectedCategory: '전체',
  selectedStyle: STYLES[8],
  strength: 72,

  isOutlineMode: false,
  draftStage: 'line',        // 'shape' | 'line' | 'value' | 'color'
  outlineType: 'pencil',     // 'pencil' | 'ink'
  outlineIntensity: 55,
  outlineOpacity: 35,
  excludeOutlineOnSave: true,
  showReference: false,
  bgModeIndex: 0,           // 0 보임 / 1 흐리게 / 2 내 그림만
  gridIndex: 0,

  isCompareMode: false,
  compareRatio: 0.5,

  isPencilOnly: false,
  tool: 'pencil_hb',
  toolSizes: {},             // 도구마다 따로 기억하는 굵기
  recentTools: ['pencil_hb', 'watercolor', 'marker', 'eraser'],
  lastDrawTool: 'pencil_hb',
  color: '#1c1c1e',
  brushOpacity: 1.0,

  zoom: 1.0,
  panX: 0,
  panY: 0,

  undoStack: [],
  redoStack: [],

  currentProjectId: null,
  currentProjectTitle: ''
};

const $ = (id) => document.getElementById(id);
const bgCanvas = $('bgCanvas');
const bgCtx = bgCanvas.getContext('2d');
const drawCanvas = $('drawCanvas');
const drawCtx = drawCanvas.getContext('2d', { willReadFrequently: true });
const gridCanvas = $('gridCanvas');
const gridCtx = gridCanvas.getContext('2d');
const compareBeforeCanvas = $('compareBeforeCanvas');
const compareBeforeCtx = compareBeforeCanvas.getContext('2d');
const canvasStage = $('canvasStage');
const canvasViewport = $('canvasViewport');

/* =========================================================================
   3. 토스트 / 확인 모달
   ========================================================================= */
let toastTimer = null;
function showToast(msg, ms = 2400) {
  const el = $('toast');
  el.textContent = msg;
  el.style.opacity = '1';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.style.opacity = '0'; }, ms);
}

function askConfirm(title, body, yesLabel = '삭제') {
  return new Promise((resolve) => {
    $('confirmTitle').textContent = title;
    $('confirmBody').textContent = body;
    $('confirmYes').textContent = yesLabel;
    $('confirmModal').classList.remove('hidden');
    const done = (v) => {
      $('confirmModal').classList.add('hidden');
      $('confirmYes').onclick = null; $('confirmNo').onclick = null;
      resolve(v);
    };
    $('confirmYes').onclick = () => done(true);
    $('confirmNo').onclick = () => done(false);
  });
}

function getCtx(c) { return c.getContext('2d', { willReadFrequently: true }); }
function nextFrame() { return new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); }

/* =========================================================================
   4. 샘플 이미지 생성기
   ========================================================================= */
function generateSampleImage(type, w = 800, h = 600) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');

  if (type === 'landscape') {
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.58);
    sky.addColorStop(0, '#1e3a8a'); sky.addColorStop(0.55, '#60a5fa'); sky.addColorStop(0.85, '#fed7aa'); sky.addColorStop(1, '#fb923c');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h * 0.6);
    ctx.fillStyle = 'rgba(255, 247, 214, 0.92)';
    ctx.beginPath(); ctx.arc(w * 0.72, h * 0.28, 44, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    [[180,110,50],[220,100,60],[270,115,45],[460,85,40],[500,80,52]].forEach(([x,y,r]) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); });
    ctx.fillStyle = '#475569';
    ctx.beginPath(); ctx.moveTo(0, h*0.58); ctx.lineTo(w*0.2, h*0.28); ctx.lineTo(w*0.42, h*0.48); ctx.lineTo(w*0.64, h*0.24); ctx.lineTo(w*0.88, h*0.46); ctx.lineTo(w, h*0.36); ctx.lineTo(w, h*0.6); ctx.lineTo(0, h*0.6); ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath(); ctx.moveTo(0, h*0.6); ctx.lineTo(w*0.14, h*0.42); ctx.lineTo(w*0.34, h*0.56); ctx.lineTo(w*0.56, h*0.38); ctx.lineTo(w*0.8, h*0.56); ctx.lineTo(w, h*0.45); ctx.lineTo(w, h*0.62); ctx.lineTo(0, h*0.62); ctx.fill();
    const lake = ctx.createLinearGradient(0, h*0.58, 0, h);
    lake.addColorStop(0, '#ea580c'); lake.addColorStop(0.3, '#3b82f6'); lake.addColorStop(1, '#0f172a');
    ctx.fillStyle = lake; ctx.fillRect(0, h*0.58, w, h*0.42);
    ctx.fillStyle = 'rgba(254, 240, 138, 0.45)';
    for (let i = 0; i < 16; i++) ctx.fillRect(w*0.67 + Math.sin(i)*18, h*0.62 + i*14, 70 - i*3, 4);
    ctx.fillStyle = '#064e3b';
    for (let i = 0; i < 9; i++) {
      const tx = 40 + i * 32, th = 70 + (i % 3) * 28;
      ctx.beginPath(); ctx.moveTo(tx, h*0.62 - th); ctx.lineTo(tx - 22, h*0.65); ctx.lineTo(tx + 22, h*0.65); ctx.fill();
    }
  } else if (type === 'sunflower') {
    const bg = ctx.createRadialGradient(w*0.5, h*0.4, 40, w*0.5, h*0.5, w*0.7);
    bg.addColorStop(0, '#fef3c7'); bg.addColorStop(1, '#d97706');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#78350f'; ctx.fillRect(0, h*0.74, w, h*0.26);
    ctx.fillStyle = '#92400e'; ctx.fillRect(0, h*0.74, w, 12);
    ctx.strokeStyle = '#15803d'; ctx.lineWidth = 10; ctx.lineCap = 'round';
    [[400,220,400,400],[310,250,385,400],[490,260,415,400],[350,180,395,400],[455,190,405,400]].forEach(([x1,y1,x2,y2]) => {
      ctx.beginPath(); ctx.moveTo(x1,y1); ctx.quadraticCurveTo((x1+x2)/2, y2-40, x2, y2); ctx.stroke();
    });
    const vase = ctx.createLinearGradient(320, 380, 480, 520);
    vase.addColorStop(0, '#38bdf8'); vase.addColorStop(0.5, '#0284c7'); vase.addColorStop(1, '#0c4a6e');
    ctx.fillStyle = vase;
    ctx.beginPath(); ctx.moveTo(355, 365); ctx.lineTo(445, 365);
    ctx.bezierCurveTo(495, 430, 470, 525, 435, 535); ctx.lineTo(365, 535);
    ctx.bezierCurveTo(330, 525, 305, 430, 355, 365); ctx.fill();
    const drawSunflower = (cx, cy, r) => {
      for (let i = 0; i < 18; i++) {
        ctx.save(); ctx.translate(cx, cy); ctx.rotate((i / 18) * Math.PI * 2);
        ctx.fillStyle = i % 2 === 0 ? '#facc15' : '#eab308';
        ctx.beginPath(); ctx.ellipse(r * 0.85, 0, r * 0.55, r * 0.22, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#451a03'; ctx.beginPath(); ctx.arc(cx, cy, r * 0.48, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#78350f'; ctx.beginPath(); ctx.arc(cx - r*0.1, cy - r*0.1, r * 0.28, 0, Math.PI * 2); ctx.fill();
    };
    drawSunflower(310, 250, 52); drawSunflower(490, 260, 50); drawSunflower(355, 175, 46); drawSunflower(455, 185, 48); drawSunflower(400, 235, 62);
  } else {
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.72);
    sky.addColorStop(0, '#090d16'); sky.addColorStop(0.6, '#1e1b4b'); sky.addColorStop(1, '#701a75');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(w*0.8, h*0.18, 32, 0, Math.PI*2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 45; i++) ctx.fillRect((i*97)%w, (i*53)%(h*0.45), 2, 2);
    const buildings = [[20,260,90,340,'#0f172a'], [120,190,100,410,'#1e293b'], [230,290,85,310,'#0f172a'], [325,140,115,460,'#1e1b4b'], [450,220,95,380,'#0f172a'], [555,170,110,430,'#1e293b'], [675,250,105,350,'#0f172a']];
    buildings.forEach(([x,y,bw,bh,col]) => {
      ctx.fillStyle = col; ctx.fillRect(x, y, bw, bh);
      for (let wy = y + 16; wy < h * 0.72; wy += 24) {
        for (let wx = x + 12; wx < x + bw - 14; wx += 20) {
          if ((wx + wy) % 3 !== 0) {
            ctx.fillStyle = (wx * wy) % 5 === 0 ? '#38bdf8' : ((wx + wy) % 4 === 0 ? '#f472b6' : '#fde047');
            ctx.fillRect(wx, wy, 10, 12);
          }
        }
      }
    });
    ctx.fillStyle = '#020617'; ctx.fillRect(0, h*0.74, w, h*0.26);
    for (let i = 0; i < 65; i++) {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(56,189,248,0.4)' : (i % 3 === 1 ? 'rgba(244,114,182,0.4)' : 'rgba(253,224,71,0.4)');
      ctx.fillRect((i*41)%w, h*0.76 + (i*17)%(h*0.22), 28 + (i%25), 3);
    }
  }
  return c;
}

/* =========================================================================
   5. 이미지 처리 공통 도구 (빠른 블러, k-means 팔레트)
   ========================================================================= */
function clamp(v) { return v < 0 ? 0 : (v > 255 ? 255 : v); }

// 분리형 박스 블러 (O(n), 반지름과 무관하게 빠름). 2회 반복하면 가우시안에 가깝다.
function boxBlur(src, w, h, r) {
  if (r < 1) return Float32Array.from(src);
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  const div = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += src[row + Math.min(w - 1, Math.max(0, k))];
    for (let x = 0; x < w; x++) {
      tmp[row + x] = sum / div;
      sum += src[row + Math.min(w - 1, x + r + 1)] - src[row + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += tmp[Math.min(h - 1, Math.max(0, k)) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = sum / div;
      sum += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
    }
  }
  return out;
}
function gaussLike(src, w, h, r) { return boxBlur(boxBlur(src, w, h, Math.max(1, Math.round(r / 2))), w, h, Math.max(1, Math.round(r / 2))); }

function getGray(canvas) {
  const w = canvas.width, h = canvas.height;
  const sd = getCtx(canvas).getImageData(0, 0, w, h).data;
  const gray = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) gray[i] = 0.299 * sd[i*4] + 0.587 * sd[i*4+1] + 0.114 * sd[i*4+2];
  return gray;
}

function getRGBChannels(canvas) {
  const w = canvas.width, h = canvas.height;
  const sd = getCtx(canvas).getImageData(0, 0, w, h).data;
  const r = new Float32Array(w * h), g = new Float32Array(w * h), b = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) { r[i] = sd[i*4]; g[i] = sd[i*4+1]; b[i] = sd[i*4+2]; }
  return [r, g, b];
}

// 결정적 의사난수 (같은 사진이면 같은 팔레트)
function seededRandom(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function kmeansPalette(canvas, k) {
  const w = canvas.width, h = canvas.height;
  const d = getCtx(canvas).getImageData(0, 0, w, h).data;
  const total = w * h;
  const step = Math.max(1, Math.floor(total / 6000));
  const pts = [];
  for (let i = 0; i < total; i += step) pts.push([d[i*4], d[i*4+1], d[i*4+2]]);
  const rand = seededRandom(pts.length * 31 + k);
  // k-means++ 초기화
  const centers = [pts[Math.floor(rand() * pts.length)].slice()];
  const dist = new Float32Array(pts.length);
  while (centers.length < k) {
    let sum = 0;
    for (let i = 0; i < pts.length; i++) {
      let best = Infinity;
      for (const c of centers) { const dd = (pts[i][0]-c[0])**2 + (pts[i][1]-c[1])**2 + (pts[i][2]-c[2])**2; if (dd < best) best = dd; }
      dist[i] = best; sum += best;
    }
    if (sum === 0) break;
    let t = rand() * sum, idx = 0;
    while (t > dist[idx] && idx < pts.length - 1) { t -= dist[idx]; idx++; }
    centers.push(pts[idx].slice());
  }
  const counts = new Array(centers.length).fill(0);
  for (let iter = 0; iter < 12; iter++) {
    const acc = centers.map(() => [0, 0, 0]); counts.fill(0);
    for (const p of pts) {
      let bi = 0, bd = Infinity;
      for (let c = 0; c < centers.length; c++) { const dd = (p[0]-centers[c][0])**2 + (p[1]-centers[c][1])**2 + (p[2]-centers[c][2])**2; if (dd < bd) { bd = dd; bi = c; } }
      acc[bi][0] += p[0]; acc[bi][1] += p[1]; acc[bi][2] += p[2]; counts[bi]++;
    }
    for (let c = 0; c < centers.length; c++) if (counts[c]) centers[c] = [acc[c][0]/counts[c], acc[c][1]/counts[c], acc[c][2]/counts[c]];
  }
  return centers.map((c, i) => ({ rgb: c.map(Math.round), count: counts[i] })).filter(c => c.count > 0);
}
function rgbToHex([r, g, b]) { return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join(''); }

/* =========================================================================
   6. 빠른 필터 엔진 (30종, 신경망 없이 즉시 동작)
   ========================================================================= */
function runStyleAlgorithm(srcCanvas, style, strengthRatio) {
  const w = srcCanvas.width, h = srcCanvas.height;
  const out = document.createElement('canvas');
  out.width = w; out.height = h;
  const ctx = getCtx(out);
  ctx.drawImage(srcCanvas, 0, 0);

  const sd = getCtx(srcCanvas).getImageData(0, 0, w, h).data;
  const eng = style.engine;
  const p = style.params || {};
  // 붓터치 개수는 800×600 기준이므로 실제 크기에 맞게 보정
  const areaScale = (w * h) / (800 * 600);

  if (eng === 'toneVignette') {
    const img = ctx.getImageData(0, 0, w, h); const d = img.data;
    const cx = w / 2, cy = h / 2, maxD = Math.hypot(cx, cy);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const vig = 1 - Math.pow(Math.hypot(x - cx, y - cy) / maxD, 1.8) * (p.vignette || 0.5);
      const g = (Math.random() - 0.5) * (p.grain || 10);
      d[i]     = clamp(((d[i] - 128) * (p.contrast || 1.2) + 128) * (p.r || 1) * vig + g);
      d[i + 1] = clamp(((d[i + 1] - 128) * (p.contrast || 1.2) + 128) * (p.g || 1) * vig + g);
      d[i + 2] = clamp(((d[i + 2] - 128) * (p.contrast || 1.2) + 128) * (p.b || 1) * vig + g);
    }
    ctx.putImageData(img, 0, 0);
  } else if (eng === 'pastelSoft') {
    const img = ctx.getImageData(0, 0, w, h); const d = img.data;
    const [tr, tg, tb] = p.tint || [255, 235, 240];
    for (let i = 0; i < d.length; i += 4) {
      const avg = (d[i] + d[i+1] + d[i+2]) / 3;
      const s = p.sat || 1.2;
      const gr = p.grain ? (Math.random() - 0.5) * p.grain : 0;
      d[i]     = clamp((avg + (d[i] - avg) * s) * 0.78 + tr * 0.22 + (p.lift || 20) + gr);
      d[i + 1] = clamp((avg + (d[i+1] - avg) * s) * 0.78 + tg * 0.22 + (p.lift || 20) + gr);
      d[i + 2] = clamp((avg + (d[i+2] - avg) * s) * 0.78 + tb * 0.22 + (p.lift || 20) + gr);
    }
    ctx.putImageData(img, 0, 0);
  } else if (eng === 'brushStrokes' || eng === 'vanGogh') {
    ctx.fillStyle = '#1a1a1a'; ctx.fillRect(0, 0, w, h);
    const count = Math.round((p.count || 4000) * Math.max(0.3, areaScale));
    const len = p.len || 16, bw = p.width || 5;
    ctx.lineCap = 'round';
    for (let n = 0; n < count; n++) {
      const x = Math.floor(Math.random() * w), y = Math.floor(Math.random() * h);
      const idx = (y * w + x) * 4;
      let r = sd[idx], g = sd[idx+1], b = sd[idx+2];
      if (eng === 'vanGogh') {
        const lum = 0.299*r + 0.587*g + 0.114*b;
        if (lum > 140) { r = clamp(r*1.18 + 20); g = clamp(g*1.12 + 12); b = clamp(b*0.72); }
        else { r = clamp(r*0.72); g = clamp(g*0.92); b = clamp(b*1.32 + 25); }
      } else if (p.sat) {
        const avg = (r+g+b)/3;
        r = clamp(avg + (r-avg)*p.sat); g = clamp(avg + (g-avg)*p.sat); b = clamp(avg + (b-avg)*p.sat);
      }
      let angle = -0.6;
      if (eng === 'vanGogh') angle = Math.sin(x * 0.015) * 1.4 + Math.cos(y * 0.015) * 1.4;
      else if (p.angleMode === 'chaotic') angle = (Math.random() - 0.5) * Math.PI;
      else if (p.angleMode === 'knife') angle = ((x + y) % 2 === 0 ? 0.35 : -0.45);
      ctx.strokeStyle = `rgb(${r|0},${g|0},${b|0})`;
      ctx.lineWidth = bw * (0.7 + Math.random() * 0.6);
      ctx.beginPath();
      ctx.moveTo(x - Math.cos(angle)*len*0.5, y - Math.sin(angle)*len*0.5);
      ctx.lineTo(x + Math.cos(angle)*len*0.5, y + Math.sin(angle)*len*0.5);
      ctx.stroke();
    }
  } else if (eng === 'pointillism') {
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(0, 0, w, h);
    const count = Math.round((p.count || 6000) * Math.max(0.3, areaScale));
    const rad = p.radius || 4.5;
    for (let n = 0; n < count; n++) {
      const x = Math.floor(Math.random() * w), y = Math.floor(Math.random() * h);
      const idx = (y * w + x) * 4;
      ctx.fillStyle = `rgba(${clamp(sd[idx]*0.9+26)|0},${clamp(sd[idx+1]*0.92+24)|0},${clamp(sd[idx+2]*0.95+28)|0},0.82)`;
      ctx.beginPath(); ctx.arc(x, y, rad * (0.6 + Math.random()*0.8), 0, Math.PI*2); ctx.fill();
    }
  } else if (eng === 'klimtGold') {
    const tile = p.tile || 14;
    for (let y = 0; y < h; y += tile) for (let x = 0; x < w; x += tile) {
      const idx = (Math.min(y + (tile>>1), h-1) * w + Math.min(x + (tile>>1), w-1)) * 4;
      const r = sd[idx], g = sd[idx+1], b = sd[idx+2];
      const isGold = ((x + y) % 3 === 0) || (0.3*r + 0.59*g + 0.11*b) > 150;
      ctx.fillStyle = isGold ? `rgb(${clamp(r*0.55+130)|0},${clamp(g*0.5+100)|0},${clamp(b*0.25+18)|0})` : `rgb(${clamp(r*1.1)|0},${clamp(g*0.95)|0},${clamp(b*0.7)|0})`;
      ctx.fillRect(x, y, tile - 1, tile - 1);
      if ((x * y) % 5 === 0) {
        ctx.strokeStyle = 'rgba(255, 223, 100, 0.75)'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(x + tile/2, y + tile/2, tile*0.32, 0, Math.PI*2); ctx.stroke();
      }
    }
  } else if (eng === 'cubism') {
    ctx.fillStyle = '#2b2d42'; ctx.fillRect(0, 0, w, h);
    const shards = Math.round((p.shards || 240) * Math.max(0.5, areaScale));
    for (let i = 0; i < shards; i++) {
      const cx = Math.floor(Math.random() * w), cy = Math.floor(Math.random() * h);
      const idx = (cy * w + cx) * 4;
      const size = 28 + Math.random() * 58;
      ctx.fillStyle = `rgba(${clamp(sd[idx]*0.95+10)|0},${clamp(sd[idx+1]*0.9+5)|0},${clamp(sd[idx+2]*0.85)|0},0.92)`;
      ctx.strokeStyle = 'rgba(20,20,25,0.65)'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      const sides = 3 + Math.floor(Math.random() * 2);
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * Math.PI * 2 + Math.random() * 0.8;
        const px = cx + Math.cos(a) * size, py = cy + Math.sin(a) * size;
        s === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  } else if (eng === 'warholPop') {
    const hw = Math.floor(w / 2), hh = Math.floor(h / 2);
    const palettes = [
      [[25, 20, 60], [236, 72, 153], [250, 204, 21]],
      [[20, 40, 35], [56, 189, 248], [249, 115, 22]],
      [[45, 10, 45], [74, 222, 128], [244, 63, 94]],
      [[15, 23, 42], [250, 204, 21], [168, 85, 247]]
    ];
    palettes.forEach((pal, q) => {
      const ox = (q % 2) * hw, oy = Math.floor(q / 2) * hh;
      const sub = ctx.createImageData(hw, hh); const d = sub.data;
      for (let y = 0; y < hh; y++) for (let x = 0; x < hw; x++) {
        const si = (Math.min(y * 2, h - 1) * w + Math.min(x * 2, w - 1)) * 4;
        const di = (y * hw + x) * 4;
        const lum = 0.299*sd[si] + 0.587*sd[si+1] + 0.114*sd[si+2];
        const col = lum < 85 ? pal[0] : (lum < 170 ? pal[1] : pal[2]);
        d[di] = col[0]; d[di+1] = col[1]; d[di+2] = col[2]; d[di+3] = 255;
      }
      ctx.putImageData(sub, ox, oy);
    });
  } else if (eng === 'fauvism') {
    const img = ctx.getImageData(0, 0, w, h); const d = img.data;
    const step = 255 / ((p.levels || 5) - 1);
    for (let i = 0; i < d.length; i += 4) {
      const avg = (d[i] + d[i+1] + d[i+2]) / 3;
      let r = clamp(avg + (d[i] - avg) * (p.sat || 2.2));
      let g = clamp(avg + (d[i+1] - avg) * (p.sat || 2.2));
      let b = clamp(avg + (d[i+2] - avg) * (p.sat || 2.2));
      if (p.warm) { r = clamp(r*1.1); g = clamp(g*1.04); }
      d[i] = Math.round(r / step) * step; d[i + 1] = Math.round(g / step) * step; d[i + 2] = Math.round(b / step) * step;
    }
    ctx.putImageData(img, 0, 0);
  } else if (eng === 'inkPoster') {
    const img = ctx.getImageData(0, 0, w, h); const d = img.data;
    const step = 255 / ((p.levels || 6) - 1);
    const th = p.edgeThreshold || 40;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = (y * w + x) * 4, iR = (y * w + x + 1) * 4, iD = ((y + 1) * w + x) * 4;
      const lum = 0.3*sd[i] + 0.59*sd[i+1] + 0.11*sd[i+2];
      const edge = Math.abs(lum - (0.3*sd[iR] + 0.59*sd[iR+1] + 0.11*sd[iR+2])) + Math.abs(lum - (0.3*sd[iD] + 0.59*sd[iD+1] + 0.11*sd[iD+2]));
      if (edge > th) { d[i] = 28; d[i+1] = 24; d[i+2] = 22; }
      else {
        let r = Math.round(sd[i] / step) * step, g = Math.round(sd[i+1] / step) * step, b = Math.round(sd[i+2] / step) * step;
        if (p.palette === 'ukiyoe') { r = clamp(r*1.05 + 15); g = clamp(g*0.95 + 10); b = clamp(b*0.88 + 18); }
        else if (p.palette === 'mucha' || p.palette === 'nouveau') { r = clamp(r*0.85 + 38); g = clamp(g*0.85 + 34); b = clamp(b*0.75 + 26); }
        else if (p.palette === 'minhwa') { r = clamp(r*1.12 + 12); g = clamp(g*1.02 + 8); b = clamp(b*0.85); }
        else if (p.palette === 'ghibli') { r = clamp(r*1.06 + 8); g = clamp(g*1.1 + 10); b = clamp(b*1.04 + 6); }
        else if (p.palette === 'silk') { r = clamp(r*0.9 + 28); g = clamp(g*0.88 + 24); b = clamp(b*0.78 + 16); }
        d[i] = r; d[i+1] = g; d[i+2] = b;
      }
    }
    ctx.putImageData(img, 0, 0);
    if (p.border) {
      ctx.strokeStyle = 'rgba(176, 137, 104, 0.85)';
      ctx.lineWidth = 10; ctx.strokeRect(12, 12, w - 24, h - 24);
      ctx.lineWidth = 2; ctx.strokeRect(22, 22, w - 44, h - 44);
    }
  } else if (eng === 'stainedGlass') {
    const cell = p.cellSize || 22;
    for (let y = 0; y < h; y += cell) for (let x = 0; x < w; x += cell) {
      const idx = (Math.min(y + (cell>>1), h-1) * w + Math.min(x + (cell>>1), w-1)) * 4;
      const avg = (sd[idx] + sd[idx+1] + sd[idx+2]) / 3;
      ctx.fillStyle = `rgb(${clamp(avg + (sd[idx]-avg)*1.9)|0},${clamp(avg + (sd[idx+1]-avg)*1.9)|0},${clamp(avg + (sd[idx+2]-avg)*1.9)|0})`;
      ctx.strokeStyle = '#111111'; ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(x + cell, y + ((x % 2 === 0) ? 2 : -2)); ctx.lineTo(x + cell - 2, y + cell); ctx.lineTo(x + 2, y + cell);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  } else if (eng === 'sumukhwa') {
    const img = ctx.getImageData(0, 0, w, h); const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299*sd[i] + 0.587*sd[i+1] + 0.114*sd[i+2];
      const ink = lum > 175 ? 242 : clamp(lum * 0.85 + 22);
      d[i] = clamp(ink * 0.92 + sd[i] * 0.08 + 4); d[i + 1] = clamp(ink * 0.92 + sd[i+1] * 0.08 + 2); d[i + 2] = clamp(ink * 0.92 + sd[i+2] * 0.08 - 4);
    }
    ctx.putImageData(img, 0, 0);
  } else if (eng === 'watercolor') {
    // ctx.filter 대신 직접 블러 (구형 iPad Safari 호환)
    const [r, g, b] = getRGBChannels(srcCanvas).map(ch => gaussLike(ch, w, h, 3));
    const img = ctx.getImageData(0, 0, w, h); const d = img.data;
    for (let i = 0; i < w * h; i++) {
      const avg = (r[i] + g[i] + b[i]) / 3;
      const paper = (Math.random() - 0.5) * 16;
      d[i*4]   = clamp((avg + (r[i]-avg)*1.25) * 0.88 + 30 + paper);
      d[i*4+1] = clamp((avg + (g[i]-avg)*1.25) * 0.88 + 30 + paper);
      d[i*4+2] = clamp((avg + (b[i]-avg)*1.25) * 0.9 + 28 + paper);
    }
    ctx.putImageData(img, 0, 0);
  } else if (eng === 'cyberpunk') {
    const img = ctx.getImageData(0, 0, w, h); const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.3*sd[i] + 0.59*sd[i+1] + 0.11*sd[i+2];
      if (lum > 140) { d[i] = clamp(sd[i]*0.4 + 20); d[i+1] = clamp(sd[i+1]*1.2 + 55); d[i+2] = clamp(sd[i+2]*1.3 + 85); }
      else { d[i] = clamp(sd[i]*1.35 + 45); d[i+1] = clamp(sd[i+1]*0.35); d[i+2] = clamp(sd[i+2]*1.25 + 50); }
    }
    ctx.putImageData(img, 0, 0);
  } else if (eng === 'pencilSketch') {
    ctx.drawImage(createLineDraft(srcCanvas, 'pencil', 65), 0, 0);
  } else if (eng === 'schiele') {
    const sketch = createLineDraft(srcCanvas, 'ink', 65);
    ctx.drawImage(srcCanvas, 0, 0);
    ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(sketch, 0, 0); ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(185, 145, 95, 0.25)'; ctx.fillRect(0, 0, w, h);
  } else if (eng === 'surrealWave' || eng === 'munchWave') {
    const img = ctx.createImageData(w, h); const d = img.data;
    const amp = eng === 'munchWave' ? 11 : (p.amp || 8);
    const freq = eng === 'munchWave' ? 0.045 : (p.freq || 0.035);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const sx = Math.min(w - 1, Math.max(0, Math.round(x + Math.sin(y * freq) * amp)));
      const sy = Math.min(h - 1, Math.max(0, Math.round(y + Math.cos(x * freq) * (amp * 0.5))));
      const si = (sy * w + sx) * 4, di = (y * w + x) * 4;
      if (eng === 'munchWave') { d[di] = clamp(sd[si]*1.25 + 22); d[di+1] = clamp(sd[si+1]*0.82); d[di+2] = clamp(sd[si+2]*0.95 + 18); }
      else { d[di] = clamp(sd[si]*0.95 + 18); d[di+1] = clamp(sd[si+1]*0.92 + 12); d[di+2] = clamp(sd[si+2]*1.18 + 25); }
      d[di+3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  } else if (eng === 'pixelArt') {
    const sz = p.size || 10, step = 255 / ((p.levels || 6) - 1);
    for (let y = 0; y < h; y += sz) for (let x = 0; x < w; x += sz) {
      const idx = (Math.min(y + (sz>>1), h-1) * w + Math.min(x + (sz>>1), w-1)) * 4;
      ctx.fillStyle = `rgb(${Math.round(sd[idx] / step) * step},${Math.round(sd[idx+1] / step) * step},${Math.round(sd[idx+2] / step) * step})`;
      ctx.fillRect(x, y, sz, sz);
    }
  }

  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = w; finalCanvas.height = h;
  const fctx = getCtx(finalCanvas);
  fctx.drawImage(srcCanvas, 0, 0);
  fctx.globalAlpha = strengthRatio;
  fctx.drawImage(out, 0, 0);
  fctx.globalAlpha = 1.0;
  return finalCanvas;
}

/* =========================================================================
   7. 완성: 신경망 화풍 변환 (TensorFlow.js, 기기 안에서 실행)
   ========================================================================= */
const AI = { sp: null, tr: null, loading: null, bottlenecks: new Map(), styleImages: new Map() };

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src; s.onload = resolve; s.onerror = () => reject(new Error(`${src} 를 불러오지 못했습니다`));
    document.head.appendChild(s);
  });
}

async function ensureAI(onProgress) {
  if (AI.sp && AI.tr) return;
  if (!AI.loading) {
    AI.loading = (async () => {
      if (location.protocol === 'file:') throw new Error('파일을 직접 열면 AI 모델을 읽을 수 없습니다. README의 실행 방법대로 웹 주소로 열어 주세요.');
      if (!window.tf) await loadScript('vendor/tf.min.js');
      try { await tf.setBackend('webgl'); } catch (e) { /* 아래에서 cpu로 대체 */ }
      await tf.ready();
      if (tf.getBackend() !== 'webgl') { await tf.setBackend('cpu'); }
      let p1 = 0, p2 = 0;
      const upd = () => onProgress && onProgress(0.8 * p1 + 0.2 * p2);
      AI.sp = await tf.loadGraphModel('models/style/model.json', { onProgress: f => { p1 = f; upd(); } });
      AI.tr = await tf.loadGraphModel('models/transformer/model.json', { onProgress: f => { p2 = f; upd(); } });
    })();
  }
  try { await AI.loading; }
  catch (e) { AI.loading = null; AI.sp = null; AI.tr = null; throw e; }
}

// 화풍 견본 이미지: 프리셋 필터를 견본 그림에 적용해 만든 질감·색감 견본 (저작권 문제 없는 자체 생성)
let styleBaseCanvas = null;
function getStyleBase() {
  if (styleBaseCanvas) return styleBaseCanvas;
  const c = document.createElement('canvas'); c.width = 384; c.height = 384;
  const ctx = c.getContext('2d');
  const a = generateSampleImage('sunflower', 800, 600);
  const b = generateSampleImage('landscape', 800, 600);
  ctx.drawImage(a, 150, 100, 500, 500, 0, 0, 384, 384);
  ctx.globalAlpha = 0.35; ctx.drawImage(b, 0, 0, 800, 600, 0, 0, 384, 384); ctx.globalAlpha = 1;
  styleBaseCanvas = c;
  return c;
}

function getStyleImage(style) {
  if (style.id === 'custom') return state.customStyleCanvas;
  if (AI.styleImages.has(style.id)) return AI.styleImages.get(style.id);
  const img = runStyleAlgorithm(getStyleBase(), style, 1.0);
  AI.styleImages.set(style.id, img);
  return img;
}

function getStyleBottleneck(style) {
  const key = style.id === 'custom' ? `custom_${state.customStyleStamp || 0}` : style.id;
  if (AI.bottlenecks.has(key)) return AI.bottlenecks.get(key);
  const styleImg = getStyleImage(style);
  const b = tf.tidy(() => {
    const t = tf.browser.fromPixels(styleImg).toFloat().div(255);
    const resized = tf.image.resizeBilinear(t, [256, 256]).expandDims(0);
    return AI.sp.predict(resized);
  });
  AI.bottlenecks.set(key, b);
  return b;
}

async function aiStylize(srcCanvas, style, strengthRatio, maxSide) {
  const w = srcCanvas.width, h = srcCanvas.height;
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const cw = Math.max(64, Math.round(w * scale)), ch = Math.max(64, Math.round(h * scale));
  const small = document.createElement('canvas'); small.width = cw; small.height = ch;
  const sctx = small.getContext('2d');
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(srcCanvas, 0, 0, cw, ch);

  const styleB = getStyleBottleneck(style);
  const result = tf.tidy(() => {
    const content = tf.browser.fromPixels(small).toFloat().div(255).expandDims(0);
    // 화풍 강도: 사진 자신의 특징과 화풍 특징을 섞는다
    const contentB = AI.sp.predict(tf.image.resizeBilinear(content, [256, 256]));
    const mixed = styleB.mul(strengthRatio).add(contentB.mul(1 - strengthRatio));
    return AI.tr.predict([content, mixed]).squeeze().clipByValue(0, 1);
  });
  const outSmall = document.createElement('canvas'); outSmall.width = cw; outSmall.height = ch;
  await tf.browser.toPixels(result, outSmall);
  result.dispose();

  const out = document.createElement('canvas'); out.width = w; out.height = h;
  const octx = getCtx(out);
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(outSmall, 0, 0, w, h);
  return out;
}

/* =========================================================================
   8. 초안: 단계별 밑그림 생성
   ========================================================================= */
// 2단계 윤곽선 (연필 = 컬러 닷지 스케치 / 잉크 = Sobel 윤곽선)
function createLineDraft(srcCanvas, type, intensityPercent) {
  const w = srcCanvas.width, h = srcCanvas.height;
  const out = document.createElement('canvas'); out.width = w; out.height = h;
  const ctx = getCtx(out);
  const gray = getGray(srcCanvas);
  const res = ctx.createImageData(w, h); const d = res.data;
  const factor = intensityPercent / 100;

  if (type === 'ink') {
    const g = gaussLike(gray, w, h, 2);
    const threshold = 115 - factor * 75;
    for (let i = 0; i < w * h; i++) { d[i*4] = d[i*4+1] = d[i*4+2] = 255; d[i*4+3] = 255; }
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const gx = -g[(y-1)*w + x-1] + g[(y-1)*w + x+1] - 2*g[y*w + x-1] + 2*g[y*w + x+1] - g[(y+1)*w + x-1] + g[(y+1)*w + x+1];
      const gy = -g[(y-1)*w + x-1] - 2*g[(y-1)*w + x] - g[(y-1)*w + x+1] + g[(y+1)*w + x-1] + 2*g[(y+1)*w + x] + g[(y+1)*w + x+1];
      const mag = Math.sqrt(gx*gx + gy*gy);
      const val = mag > threshold ? clamp(255 - (mag - threshold) * 3.2) : 255;
      const idx = (y * w + x) * 4;
      d[idx] = val; d[idx+1] = val; d[idx+2] = val;
    }
  } else {
    const rad = Math.max(2, Math.round(2 + factor * 8));
    const inv = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) inv[i] = 255 - gray[i];
    const blurInv = gaussLike(inv, w, h, rad);
    for (let i = 0; i < w * h; i++) {
      const bi = blurInv[i];
      const v = bi >= 254 ? 255 : clamp((gray[i] * 255) / (255 - bi));
      // 강도가 높을수록 선을 진하게
      const dark = clamp(255 - (255 - v) * (0.8 + factor * 1.2));
      d[i*4] = d[i*4+1] = d[i*4+2] = dark; d[i*4+3] = 255;
    }
  }
  ctx.putImageData(res, 0, 0);
  return out;
}

// 라벨 맵에서 경계선을 그린다 (두께 px)
function drawLabelBoundaries(d, labels, w, h, thick, color) {
  const [lr, lg, lb] = color;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, l = labels[i];
    let edge = false;
    for (let k = 1; k <= thick && !edge; k++) {
      if (x + k < w && labels[i + k] !== l) edge = true;
      else if (y + k < h && labels[i + k * w] !== l) edge = true;
    }
    if (edge) { d[i*4] = lr; d[i*4+1] = lg; d[i*4+2] = lb; }
  }
}

// 1단계 형태: 큰 덩어리만 남긴 단순화 실루엣
function createShapeDraft(srcCanvas, detailPercent) {
  const w = srcCanvas.width, h = srcCanvas.height;
  const r = Math.round(4 + (1 - detailPercent / 100) * 16);
  const g = gaussLike(gaussLike(getGray(srcCanvas), w, h, r), w, h, r);
  const levels = 3;
  const labels = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) labels[i] = Math.min(levels - 1, Math.floor(g[i] / 256 * levels));
  const fills = [175, 215, 248];
  const out = document.createElement('canvas'); out.width = w; out.height = h;
  const ctx = getCtx(out);
  const img = ctx.createImageData(w, h); const d = img.data;
  for (let i = 0; i < w * h; i++) { const v = fills[labels[i]]; d[i*4] = v; d[i*4+1] = v; d[i*4+2] = v; d[i*4+3] = 255; }
  drawLabelBoundaries(d, labels, w, h, Math.max(2, Math.round(w / 400)), [60, 60, 66]);
  ctx.putImageData(img, 0, 0);
  return out;
}

// 3단계 명암: 3~6단계 명도 지도
function createValueDraft(srcCanvas, detailPercent) {
  const w = srcCanvas.width, h = srcCanvas.height;
  const levels = Math.round(3 + (detailPercent - 20) / 80 * 3); // 3~6
  const g = gaussLike(getGray(srcCanvas), w, h, 3);
  const out = document.createElement('canvas'); out.width = w; out.height = h;
  const ctx = getCtx(out);
  const img = ctx.createImageData(w, h); const d = img.data;
  const labels = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const l = Math.min(levels - 1, Math.floor(g[i] / 256 * levels));
    labels[i] = l;
    const v = Math.round(60 + (l / (levels - 1)) * 192);
    d[i*4] = v; d[i*4+1] = v; d[i*4+2] = v; d[i*4+3] = 255;
  }
  drawLabelBoundaries(d, labels, w, h, 1, [40, 40, 44]);
  ctx.putImageData(img, 0, 0);
  return out;
}

// 4단계 색 영역: 사진에서 뽑은 색으로 나눈 색칠 지도 (컬러링북 방식)
function createColorDraft(srcCanvas, detailPercent) {
  const w = srcCanvas.width, h = srcCanvas.height;
  const k = Math.round(4 + (detailPercent - 20) / 80 * 8); // 4~12색
  const [r, g, b] = getRGBChannels(srcCanvas).map(ch => gaussLike(ch, w, h, 4));
  const palette = kmeansPalette(srcCanvas, k).map(p => p.rgb);
  const labels = new Uint8Array(w * h);
  const out = document.createElement('canvas'); out.width = w; out.height = h;
  const ctx = getCtx(out);
  const img = ctx.createImageData(w, h); const d = img.data;
  for (let i = 0; i < w * h; i++) {
    let bi = 0, bd = Infinity;
    for (let c = 0; c < palette.length; c++) {
      const dd = (r[i]-palette[c][0])**2 + (g[i]-palette[c][1])**2 + (b[i]-palette[c][2])**2;
      if (dd < bd) { bd = dd; bi = c; }
    }
    labels[i] = bi;
    d[i*4] = palette[bi][0]; d[i*4+1] = palette[bi][1]; d[i*4+2] = palette[bi][2]; d[i*4+3] = 255;
  }
  drawLabelBoundaries(d, labels, w, h, 1, [30, 30, 34]);
  ctx.putImageData(img, 0, 0);
  return out;
}

function createDraft(srcCanvas) {
  switch (state.draftStage) {
    case 'shape': return createShapeDraft(srcCanvas, state.outlineIntensity);
    case 'value': return createValueDraft(srcCanvas, state.outlineIntensity);
    case 'color': return createColorDraft(srcCanvas, state.outlineIntensity);
    default: return createLineDraft(srcCanvas, state.outlineType, state.outlineIntensity);
  }
}

/* =========================================================================
   9. 캔버스 렌더링, 리사이즈, 줌/팬, 격자, 참고 사진
   ========================================================================= */
function currentSource() { return state.hasTransformed ? state.transformedCanvas : state.originalCanvas; }

function fitCanvasStage() {
  const vw = canvasViewport.clientWidth - 40;
  const vh = canvasViewport.clientHeight - 108;
  if (vw <= 0 || vh <= 0) return;
  const scale = Math.min(vw / state.canvasW, vh / state.canvasH);
  canvasStage.style.width = `${Math.round(state.canvasW * scale)}px`;
  canvasStage.style.height = `${Math.round(state.canvasH * scale)}px`;
  compareBeforeCanvas.style.width = canvasStage.style.width;
  compareBeforeCanvas.style.height = canvasStage.style.height;
  updateStageTransform();
}

function updateStageTransform() {
  canvasStage.style.transform = `translate(${state.panX}px, ${state.panY}px) scale(${state.zoom})`;
  $('btnZoomReset').textContent = `${Math.round(state.zoom * 100)}%`;
}

// 배경(사진·AI 결과·밑그림)을 흰 종이 위에 그린다. 배경 보기 설정에 따라 흐리게 하거나 숨김.
const BG_MODES = [
  { id: 'show', label: '배경 보임', alpha: 1 },
  { id: 'dim', label: '배경 흐리게', alpha: 0.25 },
  { id: 'hide', label: '내 그림만', alpha: 0 }
];
function bgAlpha() { return BG_MODES[state.bgModeIndex].alpha; }

function paintBackground(ctx, forExport) {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, state.canvasW, state.canvasH);
  const a = bgAlpha();
  if (a <= 0) return;
  ctx.save();
  if (state.isOutlineMode) {
    if (forExport && state.excludeOutlineOnSave) { ctx.restore(); return; }
    ctx.globalAlpha = (state.outlineOpacity / 100) * a;
    ctx.drawImage(state.outlineCanvas, 0, 0);
  } else {
    ctx.globalAlpha = a;
    ctx.drawImage(currentSource(), 0, 0);
  }
  ctx.restore();
}

function setBgMode(index) {
  state.bgModeIndex = index;
  const m = BG_MODES[index];
  $('bgModeLabel').textContent = m.label;
  $('btnBgMode').classList.toggle('active-purple', m.id === 'hide');
  $('btnBgMode').classList.toggle('active', m.id === 'dim');
  $('iconEyeOpen').classList.toggle('hidden', m.id === 'hide');
  $('iconEyeClosed').classList.toggle('hidden', m.id !== 'hide');
  renderBackground();
}

function renderBackground() {
  paintBackground(bgCtx, false);
  compareBeforeCanvas.width = state.canvasW;
  compareBeforeCanvas.height = state.canvasH;
  compareBeforeCtx.drawImage(state.originalCanvas, 0, 0);
  compareBeforeCanvas.style.width = canvasStage.style.width;
  compareBeforeCanvas.style.height = canvasStage.style.height;
  renderReference();
}

function renderGrid() {
  gridCanvas.width = state.canvasW; gridCanvas.height = state.canvasH;
  const n = GRID_STEPS[state.gridIndex];
  $('gridLabel').textContent = n ? `격자 ${n}×${n}` : '격자 끔';
  $('btnGrid').classList.toggle('active', n > 0);
  if (!n) return;
  const lw = Math.max(1, state.canvasW / 600);
  gridCtx.lineWidth = lw;
  for (let i = 1; i < n; i++) {
    const x = Math.round(state.canvasW * i / n) + 0.5, y = Math.round(state.canvasH * i / n) + 0.5;
    for (const [col, off] of [['rgba(255,255,255,0.7)', lw], ['rgba(0,122,255,0.75)', 0]]) {
      gridCtx.strokeStyle = col;
      gridCtx.beginPath();
      gridCtx.moveTo(x + off, 0); gridCtx.lineTo(x + off, state.canvasH);
      gridCtx.moveTo(0, y + off); gridCtx.lineTo(state.canvasW, y + off);
      gridCtx.stroke();
    }
  }
}

let referenceLarge = false;
function renderReference() {
  const pip = $('referencePip');
  const show = state.isOutlineMode && state.showReference;
  pip.classList.toggle('hidden', !show);
  if (!show) return;
  const rc = $('referenceCanvas');
  const cssW = referenceLarge ? 420 : 220;
  rc.width = state.canvasW; rc.height = state.canvasH;
  const rctx = rc.getContext('2d');
  rctx.drawImage(currentSource(), 0, 0);
  // 같은 격자를 참고 사진에도 표시해 위치를 맞추기 쉽게
  const n = GRID_STEPS[state.gridIndex];
  if (n) {
    rctx.strokeStyle = 'rgba(0,122,255,0.9)';
    rctx.lineWidth = Math.max(1, state.canvasW / cssW);
    rctx.beginPath();
    for (let i = 1; i < n; i++) {
      const x = state.canvasW * i / n, y = state.canvasH * i / n;
      rctx.moveTo(x, 0); rctx.lineTo(x, state.canvasH); rctx.moveTo(0, y); rctx.lineTo(state.canvasW, y);
    }
    rctx.stroke();
  }
  rc.style.width = `${cssW}px`;
}

function loadSourceCanvas(sourceCanvas, resetDrawing = true) {
  const maxDim = 1000;
  const ratio = Math.min(maxDim / sourceCanvas.width, maxDim / sourceCanvas.height, 1);
  state.canvasW = Math.round(sourceCanvas.width * ratio);
  state.canvasH = Math.round(sourceCanvas.height * ratio);

  [state.originalCanvas, state.transformedCanvas, state.outlineCanvas, bgCanvas, drawCanvas].forEach(c => {
    c.width = state.canvasW; c.height = state.canvasH;
  });

  const octx = getCtx(state.originalCanvas);
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(sourceCanvas, 0, 0, state.canvasW, state.canvasH);
  getCtx(state.transformedCanvas).drawImage(state.originalCanvas, 0, 0);
  state.hasTransformed = false;
  state.isCompareMode = false;
  updateCompareUI();

  if (resetDrawing) {
    drawCtx.clearRect(0, 0, state.canvasW, state.canvasH);
    state.undoStack = [];
    state.redoStack = [];
    pushUndoSnapshot();
  }

  state.zoom = 1.0; state.panX = 0; state.panY = 0;
  fitCanvasStage();
  renderGrid();
  if (state.isOutlineMode) regenerateOutline(); else renderBackground();
  updatePhotoPalette();
}

function regenerateOutline() {
  const outlined = createDraft(currentSource());
  const octx = getCtx(state.outlineCanvas);
  octx.clearRect(0, 0, state.canvasW, state.canvasH);
  octx.drawImage(outlined, 0, 0);
  renderBackground();
}

let outlineTimer = null;
function scheduleOutline() {
  clearTimeout(outlineTimer);
  outlineTimer = setTimeout(regenerateOutline, 90);
}

function updatePhotoPalette() {
  const wrap = $('photoSwatches');
  wrap.innerHTML = '';
  const small = document.createElement('canvas');
  const s = Math.min(1, 200 / Math.max(state.canvasW, state.canvasH));
  small.width = Math.max(1, Math.round(state.canvasW * s)); small.height = Math.max(1, Math.round(state.canvasH * s));
  small.getContext('2d').drawImage(currentSource(), 0, 0, small.width, small.height);
  const pal = kmeansPalette(small, 8)
    .sort((a, b) => (0.299*a.rgb[0] + 0.587*a.rgb[1] + 0.114*a.rgb[2]) - (0.299*b.rgb[0] + 0.587*b.rgb[1] + 0.114*b.rgb[2]));
  pal.forEach(p => wrap.appendChild(makeSwatch(rgbToHex(p.rgb))));
  refreshSwatchSelection();
}

/* =========================================================================
   10. 드로잉 (애플 펜슬 / 손가락) + Undo/Redo + 핀치 줌/팬
   ========================================================================= */
function pushUndoSnapshot() {
  if (state.undoStack.length >= 20) state.undoStack.shift();
  state.undoStack.push(drawCanvas.toDataURL('image/png'));
  state.redoStack = [];
  updateUndoButtons();
}

function updateUndoButtons() {
  $('btnUndo').disabled = state.undoStack.length <= 1;
  $('btnRedo').disabled = state.redoStack.length === 0;
}

function restoreDrawSnapshot(dataUrl) {
  const img = new Image();
  img.onload = () => {
    drawCtx.clearRect(0, 0, state.canvasW, state.canvasH);
    drawCtx.drawImage(img, 0, 0);
  };
  img.src = dataUrl;
}

const touches = new Map();     // 손가락만 (핀치/팬 판정용)
let strokePointerId = null;    // 지금 선을 긋고 있는 포인터
let strokeBackup = null;       // 획 시작 전 그림 (핀치로 바뀌면 되돌림)
let lastPt = null;
let pinchStartDist = 0, pinchStartZoom = 1;
let panStartCenter = null, panStartOffset = { x: 0, y: 0 };

function getCanvasPoint(e) {
  const rect = drawCanvas.getBoundingClientRect();
  return { x: (e.clientX - rect.left) * (state.canvasW / rect.width), y: (e.clientY - rect.top) * (state.canvasH / rect.height) };
}

function pointerInfo(ev) {
  return { type: ev.pointerType, pressure: ev.pressure, altitude: ev.altitudeAngle };
}

function beginStroke(e) {
  useRealTarget();
  const pt = getCanvasPoint(e);
  const b = brushDef();
  if (b.action) {
    // 채우기·스포이트는 누르는 순간 한 번 실행
    if (b.id === 'eyedropper') eyedropAt(pt);
    else if (floodFillAt(pt)) pushUndoSnapshot();
    return;
  }
  strokePointerId = e.pointerId;
  strokeBackup = drawCtx.getImageData(0, 0, state.canvasW, state.canvasH);
  try { drawCanvas.setPointerCapture(e.pointerId); } catch (_) {}
  lastPt = pt;
  brushBeginStroke(pt, pointerInfo(e));
}

function cancelStroke() {
  if (strokePointerId === null) return;
  brushCancelStroke();
  if (strokeBackup) drawCtx.putImageData(strokeBackup, 0, 0);
  strokePointerId = null; strokeBackup = null; lastPt = null;
}

function finishStroke() {
  if (strokePointerId === null) return;
  brushEndStroke();
  strokePointerId = null; strokeBackup = null; lastPt = null;
  pushUndoSnapshot();
}

function startPinch() {
  const pts = Array.from(touches.values());
  pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
  pinchStartZoom = state.zoom;
  panStartCenter = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
  panStartOffset = { x: state.panX, y: state.panY };
}

canvasViewport.addEventListener('pointerdown', (e) => {
  if (state.isCompareMode) return;
  if (e.target.closest('#brushPalette, #toolboxPanel, #btnZoomIn, #btnZoomOut, #btnZoomReset, #referencePip')) return;

  if (e.pointerType === 'touch') {
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) {
      // 두 번째 손가락이 닿으면: 첫 손가락으로 찍힌 획을 지우고 핀치로 전환
      const firstIsTouchStroke = strokePointerId !== null && touches.has(strokePointerId);
      if (firstIsTouchStroke) cancelStroke();
      if (strokePointerId === null) startPinch();
      return;
    }
    if (touches.size > 2) return;
    if (state.isPencilOnly || strokePointerId !== null) {
      // 펜슬 전용 모드: 한 손가락은 화면 이동. 펜슬로 그리는 중 닿은 손바닥은 무시.
      if (strokePointerId === null) { panStartCenter = { x: e.clientX, y: e.clientY }; panStartOffset = { x: state.panX, y: state.panY }; }
      return;
    }
    if (e.target === drawCanvas) beginStroke(e);
    return;
  }

  // 펜슬 / 마우스
  if (e.target !== drawCanvas) return;
  if (strokePointerId !== null && touches.has(strokePointerId)) cancelStroke(); // 손가락 획 대신 펜슬 우선
  if (strokePointerId === null) beginStroke(e);
});

canvasViewport.addEventListener('pointermove', (e) => {
  if (e.pointerId === strokePointerId && lastPt) {
    const events = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of (events.length ? events : [e])) {
      const pt = getCanvasPoint(ev);
      brushMove(pt, pointerInfo(ev));
      lastPt = pt;
    }
    return;
  }
  if (!touches.has(e.pointerId) || strokePointerId !== null) return;
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (touches.size === 2 && pinchStartDist > 0) {
    const pts = Array.from(touches.values());
    const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    state.zoom = Math.min(6.0, Math.max(0.5, pinchStartZoom * (dist / pinchStartDist)));
    const center = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
    state.panX = panStartOffset.x + (center.x - panStartCenter.x);
    state.panY = panStartOffset.y + (center.y - panStartCenter.y);
    updateStageTransform();
    return;
  }
  if (touches.size === 1 && panStartCenter) {
    state.panX = panStartOffset.x + (e.clientX - panStartCenter.x);
    state.panY = panStartOffset.y + (e.clientY - panStartCenter.y);
    updateStageTransform();
  }
});

function endPointer(e) {
  if (e.pointerId === strokePointerId) finishStroke();
  if (touches.delete(e.pointerId)) {
    if (touches.size < 2) pinchStartDist = 0;
    if (touches.size === 1 && state.isPencilOnly) {
      const [pt] = touches.values();
      panStartCenter = { x: pt.x, y: pt.y }; panStartOffset = { x: state.panX, y: state.panY };
    } else if (touches.size !== 1) {
      panStartCenter = null;
    } else {
      panStartCenter = null; // 핀치 후 남은 한 손가락은 아무것도 하지 않음
    }
  }
}
canvasViewport.addEventListener('pointerup', endPointer);
canvasViewport.addEventListener('pointercancel', endPointer);

/* =========================================================================
   11. 원본 비교 슬라이더
   ========================================================================= */
const compareOverlay = $('compareOverlay');
const compareBeforeClip = $('compareBeforeClip');
const compareDivider = $('compareDivider');
let isDraggingCompare = false;
let lastCompareTap = 0;

function updateCompareUI() {
  const btn = $('btnCompare');
  btn.disabled = !state.hasTransformed;
  btn.classList.toggle('active-orange', state.isCompareMode);
  compareOverlay.classList.toggle('hidden', !state.isCompareMode);
  if (state.isCompareMode) setCompareRatio(state.compareRatio);
}

function setCompareRatio(ratio) {
  state.compareRatio = Math.min(1, Math.max(0, ratio));
  const pct = `${state.compareRatio * 100}%`;
  compareBeforeClip.style.width = pct;
  compareDivider.style.left = pct;
  $('badgeOriginal').style.opacity = state.compareRatio > 0.14 ? '1' : '0';
  $('badgeTransformed').style.opacity = state.compareRatio < 0.86 ? '1' : '0';
}

compareOverlay.addEventListener('pointerdown', (e) => {
  const now = Date.now();
  if (now - lastCompareTap < 300) {
    setCompareRatio(0.5);
    showToast('비교 슬라이더를 가운데로 되돌렸습니다.');
    lastCompareTap = 0;
    return;
  }
  lastCompareTap = now;
  isDraggingCompare = true;
  compareOverlay.setPointerCapture(e.pointerId);
  const rect = compareOverlay.getBoundingClientRect();
  setCompareRatio((e.clientX - rect.left) / rect.width);
});
compareOverlay.addEventListener('pointermove', (e) => {
  if (!isDraggingCompare) return;
  const rect = compareOverlay.getBoundingClientRect();
  setCompareRatio((e.clientX - rect.left) / rect.width);
});
compareOverlay.addEventListener('pointerup', () => { isDraggingCompare = false; });
compareOverlay.addEventListener('pointercancel', () => { isDraggingCompare = false; });

/* =========================================================================
   12. 내 갤러리 (IndexedDB)
   ========================================================================= */
const GalleryDB = {
  dbName: 'AIArtStudioDB',
  storeName: 'projects',
  _db: null,
  open() {
    if (this._db) return Promise.resolve(this._db);
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(this.dbName, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(this.storeName)) db.createObjectStore(this.storeName, { keyPath: 'id' });
      };
      req.onsuccess = () => { this._db = req.result; resolve(req.result); };
      req.onerror = () => reject(req.error);
    });
  },
  async getAll() {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const req = db.transaction(this.storeName, 'readonly').objectStore(this.storeName).getAll();
      req.onsuccess = () => resolve(req.result.sort((a, b) => b.updatedAt - a.updatedAt));
      req.onerror = () => reject(req.error);
    });
  },
  async save(project) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(this.storeName, 'readwrite');
      tx.objectStore(this.storeName).put(project);
      tx.oncomplete = () => resolve(project);
      tx.onerror = () => reject(tx.error);
    });
  },
  async delete(id) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(this.storeName, 'readwrite');
      tx.objectStore(this.storeName).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
};

function createMergedCanvas(forExport = true) {
  const m = document.createElement('canvas');
  m.width = state.canvasW; m.height = state.canvasH;
  const mctx = m.getContext('2d');
  paintBackground(mctx, forExport);
  mctx.drawImage(drawCanvas, 0, 0);
  return m;
}

async function saveCurrentProject() {
  try {
    const id = state.currentProjectId || `proj_${Date.now()}`;
    const title = state.currentProjectTitle || `${state.selectedStyle.name} 작품`;
    const merged = createMergedCanvas(false);
    const thumb = document.createElement('canvas');
    const tScale = Math.min(360 / merged.width, 360 / merged.height, 1);
    thumb.width = Math.round(merged.width * tScale);
    thumb.height = Math.round(merged.height * tScale);
    thumb.getContext('2d').drawImage(merged, 0, 0, thumb.width, thumb.height);

    await GalleryDB.save({
      id, title,
      updatedAt: Date.now(),
      styleId: state.selectedStyle.id,
      strength: state.strength,
      hasTransformed: state.hasTransformed,
      originalData: state.originalCanvas.toDataURL('image/jpeg', 0.9),
      transformedData: state.hasTransformed ? state.transformedCanvas.toDataURL('image/jpeg', 0.9) : null,
      drawingData: drawCanvas.toDataURL('image/png'),
      thumbnail: thumb.toDataURL('image/jpeg', 0.78)
    });
    state.currentProjectId = id;
    state.currentProjectTitle = title;
    showToast(`'${title}'을(를) 내 갤러리에 저장했습니다.`);
  } catch (err) {
    console.error(err);
    showToast('저장하지 못했습니다. 기기 저장 공간을 확인해 주세요.');
  }
}

let renamingProjectId = null;
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

async function openGalleryModal() {
  const projects = await GalleryDB.getAll();
  $('galleryTitle').textContent = `내 갤러리 (${projects.length})`;
  const grid = $('galleryGrid');
  grid.innerHTML = '';
  if (projects.length === 0) {
    grid.innerHTML = `<div class="col-span-full py-16 text-center text-gray-400 text-sm">저장된 작품이 없습니다.<br/>상단의 '임시 저장' 버튼으로 작업을 보관해 보세요.</div>`;
  } else {
    projects.forEach(p => {
      const card = document.createElement('div');
      card.className = 'bg-white rounded-xl overflow-hidden border border-black/10 shadow-sm flex flex-col';
      const dateStr = new Date(p.updatedAt).toLocaleString('ko-KR', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
      card.innerHTML = `
        <div class="relative aspect-[4/3] bg-gray-100 cursor-pointer overflow-hidden">
          <img src="${p.thumbnail}" class="w-full h-full object-cover" />
          ${p.id === state.currentProjectId ? '<span class="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-bold">작업 중</span>' : ''}
        </div>
        <div class="p-2.5 flex items-center justify-between gap-1">
          <div class="min-w-0">
            <div class="text-xs font-semibold truncate">${escapeHtml(p.title)}</div>
            <div class="text-[10px] text-gray-400">${dateStr}</div>
          </div>
          <div class="flex gap-1 shrink-0">
            <button class="btn-rename p-1.5 rounded-lg hover:bg-gray-100 text-gray-500 text-xs" title="이름 변경">✎</button>
            <button class="btn-delete p-1.5 rounded-lg hover:bg-red-50 text-red-500 text-xs" title="삭제">✕</button>
          </div>
        </div>`;
      card.querySelector('img').addEventListener('click', () => loadProjectFromGallery(p));
      card.querySelector('.btn-rename').addEventListener('click', () => {
        renamingProjectId = p.id;
        $('renameInput').value = p.title;
        $('renameModal').classList.remove('hidden');
      });
      card.querySelector('.btn-delete').addEventListener('click', async () => {
        const ok = await askConfirm('작품 삭제', `'${p.title}'을(를) 삭제할까요? 삭제하면 되돌릴 수 없습니다.`);
        if (!ok) return;
        await GalleryDB.delete(p.id);
        if (state.currentProjectId === p.id) { state.currentProjectId = null; state.currentProjectTitle = ''; }
        openGalleryModal();
        showToast('작품을 삭제했습니다.');
      });
      grid.appendChild(card);
    });
  }
  $('galleryModal').classList.remove('hidden');
}

function loadImage(src) {
  return new Promise((resolve, reject) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = reject; img.src = src; });
}

async function loadProjectFromGallery(p) {
  try {
    const origImg = await loadImage(p.originalData);
    const tmp = document.createElement('canvas');
    tmp.width = origImg.width; tmp.height = origImg.height;
    tmp.getContext('2d').drawImage(origImg, 0, 0);
    loadSourceCanvas(tmp, true);

    state.currentProjectId = p.id;
    state.currentProjectTitle = p.title;
    const foundStyle = STYLES.find(s => s.id === p.styleId);
    if (foundStyle) selectStyle(foundStyle, p.strength);

    if (p.hasTransformed && p.transformedData) {
      const tImg = await loadImage(p.transformedData);
      getCtx(state.transformedCanvas).drawImage(tImg, 0, 0, state.canvasW, state.canvasH);
      state.hasTransformed = true;
      updateCompareUI();
      if (state.isOutlineMode) regenerateOutline(); else renderBackground();
      updatePhotoPalette();
    }
    if (p.drawingData) {
      const dImg = await loadImage(p.drawingData);
      drawCtx.clearRect(0, 0, state.canvasW, state.canvasH);
      drawCtx.drawImage(dImg, 0, 0, state.canvasW, state.canvasH);
      state.undoStack = [];
      pushUndoSnapshot();
    }
    $('galleryModal').classList.add('hidden');
    showToast(`'${p.title}'을(를) 불러왔습니다.`);
  } catch (err) {
    console.error(err);
    showToast('작품을 불러오지 못했습니다.');
  }
}

/* =========================================================================
   13. 화풍 패널 UI
   ========================================================================= */
const thumbCache = new Map();
function getStyleThumb(style) {
  if (style.id === 'custom') return state.customStyleCanvas ? state.customStyleCanvas.toDataURL('image/jpeg', 0.8) : null;
  return thumbCache.get(style.id) || null;
}

// 화풍 견본 썸네일을 한가할 때 하나씩 만든다 (첫 화면 지연 방지)
function buildThumbsLazily() {
  const queue = STYLES.filter(s => !thumbCache.has(s.id));
  const step = () => {
    const s = queue.shift();
    if (!s) return;
    const img = getStyleImage(s);
    const t = document.createElement('canvas'); t.width = 160; t.height = 120;
    t.getContext('2d').drawImage(img, 0, 48, 384, 288, 0, 0, 160, 120);
    thumbCache.set(s.id, t.toDataURL('image/jpeg', 0.8));
    const el = document.querySelector(`[data-thumb="${s.id}"]`);
    if (el) { el.src = thumbCache.get(s.id); el.style.opacity = '1'; }
    (window.requestIdleCallback || ((f) => setTimeout(f, 30)))(step);
  };
  setTimeout(step, 400);
}

function renderCategories() {
  const wrap = $('categoryTabs');
  wrap.innerHTML = '';
  CATEGORIES.forEach(cat => {
    const btn = document.createElement('button');
    btn.textContent = cat;
    btn.className = `px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition ${state.selectedCategory === cat ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`;
    btn.onclick = () => { state.selectedCategory = cat; renderCategories(); renderStyleGrid(); };
    wrap.appendChild(btn);
  });
}

function visibleStyles() {
  const all = [CUSTOM_STYLE, ...STYLES];
  if (state.selectedCategory === '전체') return all;
  return all.filter(s => s.category === state.selectedCategory);
}

function renderStyleGrid() {
  const grid = $('styleGrid');
  grid.innerHTML = '';
  visibleStyles().forEach(s => {
    const isSel = state.selectedStyle.id === s.id;
    const isCustom = s.id === 'custom';
    const disabled = isCustom && state.engineMode === 'filter';
    const thumb = getStyleThumb(s);
    const card = document.createElement('button');
    card.className = `text-left p-2 rounded-xl bg-white border-2 transition shadow-sm active:scale-[0.97] ${isSel ? 'border-blue-600 ring-2 ring-blue-100' : 'border-transparent hover:border-gray-200'} ${disabled ? 'opacity-40' : ''}`;
    let visual;
    if (isCustom && !thumb) {
      visual = `<div class="style-thumb flex flex-col items-center justify-center text-gray-500 border border-dashed border-gray-300 bg-gray-50"><span class="text-xl leading-none">＋</span><span class="text-[10px] mt-1">그림 사진 고르기</span></div>`;
    } else {
      visual = `<img data-thumb="${s.id}" class="style-thumb" style="background:${s.color};${thumb ? '' : 'opacity:0.85'}" ${thumb ? `src="${thumb}"` : ''} alt="" />`;
    }
    card.innerHTML = `
      ${visual}
      <div class="flex items-center justify-between mt-1.5">
        <div class="text-xs font-bold text-gray-900 truncate">${s.name}</div>
        ${isSel ? '<span class="text-blue-600 text-xs font-bold">✓</span>' : ''}
      </div>
      <div class="text-[10px] text-gray-400 truncate mt-0.5">${s.subtitle}</div>`;
    card.onclick = () => {
      if (disabled) { showToast("'내 그림으로'는 AI 화풍에서만 쓸 수 있습니다."); return; }
      if (isCustom && (!state.customStyleCanvas || isSel)) { $('styleInput').click(); return; }
      selectStyle(s);
    };
    grid.appendChild(card);
  });
}

function selectStyle(style, customStrength = null) {
  state.selectedStyle = style;
  state.strength = customStrength ?? style.strength;
  $('strengthSlider').value = state.strength;
  $('strengthVal').textContent = `${state.strength}%`;
  $('applyBtnText').textContent = `${style.name} 입히기`;
  renderStyleGrid();
}

function setEngineMode(mode) {
  state.engineMode = mode;
  document.querySelectorAll('#engineSeg button').forEach(b => b.classList.toggle('on', b.dataset.engine === mode));
  $('qualityRow').classList.toggle('hidden', mode !== 'ai');
  $('engineHint').textContent = mode === 'ai'
    ? '기기 안에서 AI가 사진을 다시 그립니다. 처음 한 번 모델(약 12MB)을 불러옵니다.'
    : '필터로 즉시 바꿉니다. 빠르지만 그림을 새로 그리지는 않습니다.';
  if (mode === 'filter' && state.selectedStyle.id === 'custom') selectStyle(STYLES[8]);
  else renderStyleGrid();
}

function initSwatches() {
  const wrap = $('colorSwatches');
  SWATCH_COLORS.forEach(hex => wrap.appendChild(makeSwatch(hex)));
  refreshSwatchSelection();
}
function makeSwatch(hex) {
  const b = document.createElement('button');
  b.className = 'swatch hover:scale-110';
  b.style.background = hex;
  b.dataset.color = hex;
  b.title = hex;
  b.onclick = () => {
    state.color = hex;
    $('customColorPicker').value = hex;
    if (BRUSH_MAP[state.tool].erase || BRUSH_MAP[state.tool].action) selectBrushTool(state.lastDrawTool);
    if (!$('toolboxPanel').classList.contains('hidden')) renderToolbox();
    refreshSwatchSelection();
  };
  return b;
}
function refreshSwatchSelection() {
  document.querySelectorAll('.swatch').forEach(s => s.classList.toggle('on', s.dataset.color.toLowerCase() === state.color.toLowerCase()));
}

/* =========================================================================
   14. 화풍 적용 실행
   ========================================================================= */
let isApplying = false;
function setProgress(title, ratio) {
  $('processingTitle').textContent = title;
  const pct = `${Math.round(ratio * 100)}%`;
  $('processingBar').style.width = pct;
  $('processingPercent').textContent = pct;
}

async function applySelectedStyle() {
  if (isApplying) return;
  const style = state.selectedStyle;
  if (style.id === 'custom' && !state.customStyleCanvas) { $('styleInput').click(); return; }
  isApplying = true;
  const overlay = $('processingOverlay');
  overlay.classList.remove('hidden');
  try {
    let result;
    if (state.engineMode === 'ai') {
      if (!(AI.sp && AI.tr)) {
        setProgress('AI 모델 불러오는 중...', 0.02);
        await ensureAI(f => setProgress('AI 모델 불러오는 중...', 0.02 + f * 0.6));
      }
      setProgress(`'${style.name}' 화풍으로 그리는 중...`, 0.7);
      await nextFrame();
      const t0 = performance.now();
      result = await aiStylize(state.originalCanvas, style, state.strength / 100, state.aiMaxSide);
      console.log(`AI 변환 ${Math.round(performance.now() - t0)}ms (${tf.getBackend()})`);
    } else {
      setProgress(`'${style.name}' 필터 적용 중...`, 0.5);
      await nextFrame();
      result = runStyleAlgorithm(state.originalCanvas, style, state.strength / 100);
    }
    const tctx = getCtx(state.transformedCanvas);
    tctx.clearRect(0, 0, state.canvasW, state.canvasH);
    tctx.drawImage(result, 0, 0);
    state.hasTransformed = true;
    setProgress('완료', 1);
    if (state.isOutlineMode) regenerateOutline(); else renderBackground();
    updateCompareUI();
    updatePhotoPalette();
    showToast(`'${style.name}' 화풍을 입혔습니다.`);
  } catch (err) {
    console.error(err);
    showToast(`변환하지 못했습니다: ${err.message || err}`, 5000);
  } finally {
    setTimeout(() => overlay.classList.add('hidden'), 160);
    isApplying = false;
  }
}

/* =========================================================================
   15. 이벤트 연결
   ========================================================================= */
function readImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const img = await loadImage(ev.target.result);
        const tmp = document.createElement('canvas');
        tmp.width = img.naturalWidth || img.width; tmp.height = img.naturalHeight || img.height;
        tmp.getContext('2d').drawImage(img, 0, 0);
        resolve(tmp);
      } catch (e) { reject(e); }
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

$('btnUpload').onclick = () => $('photoInput').click();
$('photoInput').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const c = await readImageFile(file);
    state.currentProjectId = null; state.currentProjectTitle = '';
    loadSourceCanvas(c, true);
    showToast('사진을 불러왔습니다.');
  } catch (_) { showToast('사진을 열 수 없습니다. 다른 사진으로 시도해 주세요.'); }
};

$('styleInput').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const src = await readImageFile(file);
    const s = Math.min(1, 512 / Math.max(src.width, src.height));
    const c = document.createElement('canvas');
    c.width = Math.round(src.width * s); c.height = Math.round(src.height * s);
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    state.customStyleCanvas = c;
    state.customStyleStamp = Date.now();
    if (state.engineMode !== 'ai') setEngineMode('ai');
    selectStyle(CUSTOM_STYLE);
    showToast('이 그림의 화풍으로 바꿀 준비가 됐습니다. "입히기"를 누르세요.');
  } catch (_) { showToast('그림 사진을 열 수 없습니다.'); }
};

const SAMPLES = [
  { id: 'landscape', label: '산과 호수 풍경' },
  { id: 'sunflower', label: '해바라기 화병' },
  { id: 'city', label: '도시의 야경' }
];
$('btnSamples').onclick = () => {
  const list = $('sampleList');
  list.innerHTML = '';
  SAMPLES.forEach(s => {
    const c = generateSampleImage(s.id, 800, 600);
    const btn = document.createElement('button');
    btn.className = 'rounded-xl overflow-hidden border border-black/10 hover:ring-2 hover:ring-blue-500 transition text-left bg-gray-50';
    btn.innerHTML = `<img src="${c.toDataURL('image/jpeg', 0.7)}" class="w-full aspect-[4/3] object-cover"/><div class="p-2 text-xs font-semibold text-center">${s.label}</div>`;
    btn.onclick = () => {
      state.currentProjectId = null; state.currentProjectTitle = '';
      loadSourceCanvas(c, true);
      $('sampleModal').classList.add('hidden');
      showToast(`'${s.label}' 샘플을 불러왔습니다.`);
    };
    list.appendChild(btn);
  });
  $('sampleModal').classList.remove('hidden');
};
$('closeSampleModal').onclick = () => $('sampleModal').classList.add('hidden');

$('btnUndo').onclick = () => {
  if (state.undoStack.length <= 1) return;
  state.redoStack.push(state.undoStack.pop());
  restoreDrawSnapshot(state.undoStack[state.undoStack.length - 1]);
  updateUndoButtons();
};
$('btnRedo').onclick = () => {
  if (state.redoStack.length === 0) return;
  const snap = state.redoStack.pop();
  state.undoStack.push(snap);
  restoreDrawSnapshot(snap);
  updateUndoButtons();
};
$('btnClearDraw').onclick = () => {
  drawCtx.clearRect(0, 0, state.canvasW, state.canvasH);
  pushUndoSnapshot();
  showToast('그린 선을 모두 지웠습니다. 실행 취소로 되돌릴 수 있습니다.');
};

$('btnPencilOnly').onclick = (e) => {
  state.isPencilOnly = !state.isPencilOnly;
  e.currentTarget.classList.toggle('active-purple', state.isPencilOnly);
  $('pencilOnlyLabel').textContent = state.isPencilOnly ? '펜슬 전용' : '손가락 허용';
  showToast(state.isPencilOnly ? '애플 펜슬로만 그립니다 (손가락은 화면 이동)' : '손가락과 애플 펜슬 모두 그릴 수 있습니다');
};

// 초안 모드
function setOutlineMode(on) {
  state.isOutlineMode = on;
  if (on) { state.isCompareMode = false; updateCompareUI(); regenerateOutline(); }
  $('btnOutline').classList.toggle('active-green', on);
  $('outlineBar').classList.toggle('hidden', !on);
  renderBackground();
  setTimeout(fitCanvasStage, 30);
}
$('btnOutline').onclick = () => setOutlineMode(!state.isOutlineMode);

const DRAFT_LABELS = { shape: '단순화', line: '선 강도', value: '명암 단계', color: '색 개수' };
function setDraftStage(stage) {
  state.draftStage = stage;
  document.querySelectorAll('#draftStageSeg button').forEach(b => b.classList.toggle('on', b.dataset.stage === stage));
  $('lineTypeSeg').classList.toggle('hidden', stage !== 'line');
  $('outlineIntensityLabel').textContent = DRAFT_LABELS[stage];
  updateIntensityLabel();
  regenerateOutline();
}
function updateIntensityLabel() {
  const v = state.outlineIntensity;
  let txt = `${v}%`;
  if (state.draftStage === 'value') txt = `${Math.round(3 + (v - 20) / 80 * 3)}단계`;
  else if (state.draftStage === 'color') txt = `${Math.round(4 + (v - 20) / 80 * 8)}색`;
  $('outlineIntensityVal').textContent = txt;
}
document.querySelectorAll('#draftStageSeg button').forEach(b => { b.onclick = () => setDraftStage(b.dataset.stage); });
document.querySelectorAll('#lineTypeSeg button').forEach(b => {
  b.onclick = () => {
    state.outlineType = b.dataset.type;
    document.querySelectorAll('#lineTypeSeg button').forEach(x => x.classList.toggle('on', x === b));
    regenerateOutline();
  };
});
$('outlineIntensity').oninput = (e) => { state.outlineIntensity = Number(e.target.value); updateIntensityLabel(); scheduleOutline(); };
$('outlineOpacity').oninput = (e) => {
  state.outlineOpacity = Number(e.target.value);
  $('outlineOpacityVal').textContent = `${state.outlineOpacity}%`;
  renderBackground();
};
$('chkExcludeOutline').onchange = (e) => { state.excludeOutlineOnSave = e.target.checked; };
$('chkReference').onchange = (e) => { state.showReference = e.target.checked; renderReference(); };
$('referencePip').onclick = () => { referenceLarge = !referenceLarge; renderReference(); };

$('btnBgMode').onclick = () => {
  const next = (state.bgModeIndex + 1) % BG_MODES.length;
  setBgMode(next);
  const msg = { show: '사진·화풍 배경을 다시 보여줍니다.', dim: '배경을 흐리게 깔았습니다.', hide: '내가 그린 그림만 보입니다. 저장해도 그림만 저장됩니다.' };
  showToast(msg[BG_MODES[next].id]);
};

$('btnGrid').onclick = () => {
  state.gridIndex = (state.gridIndex + 1) % GRID_STEPS.length;
  renderGrid();
  renderReference();
};

$('btnCompare').onclick = () => {
  if (!state.hasTransformed) return;
  state.isCompareMode = !state.isCompareMode;
  if (state.isCompareMode && state.isOutlineMode) setOutlineMode(false);
  updateCompareUI();
};

$('btnSidebar').onclick = (e) => {
  const hidden = $('styleSidebar').classList.toggle('hidden');
  e.currentTarget.classList.toggle('active', !hidden);
  setTimeout(fitCanvasStage, 50);
};

document.querySelectorAll('#engineSeg button').forEach(b => { b.onclick = () => setEngineMode(b.dataset.engine); });
document.querySelectorAll('#qualitySeg button').forEach(b => {
  b.onclick = () => {
    state.aiMaxSide = Number(b.dataset.q);
    document.querySelectorAll('#qualitySeg button').forEach(x => x.classList.toggle('on', x === b));
  };
});
$('strengthSlider').oninput = (e) => {
  state.strength = Number(e.target.value);
  $('strengthVal').textContent = `${state.strength}%`;
};
$('btnApplyStyle').onclick = applySelectedStyle;
$('btnRestoreOriginal').onclick = () => {
  state.hasTransformed = false;
  state.isCompareMode = false;
  updateCompareUI();
  if (state.isOutlineMode) regenerateOutline(); else renderBackground();
  updatePhotoPalette();
  showToast('원본 사진으로 되돌렸습니다.');
};

$('btnToolbox').onclick = () => {
  const p = $('toolboxPanel');
  p.classList.toggle('hidden');
  syncToolboxButton();
  renderToolbox();
};
function syncToolboxButton() {
  const open = !$('toolboxPanel').classList.contains('hidden');
  $('btnToolbox').style.background = open ? '#007aff' : '';
  $('btnToolbox').style.color = open ? '#fff' : '';
}
$('closeToolbox').onclick = () => { $('toolboxPanel').classList.add('hidden'); syncToolboxButton(); };
$('customColorPicker').oninput = (e) => { state.color = e.target.value; refreshSwatchSelection(); };
$('customColorPicker').onchange = () => { if (!$('toolboxPanel').classList.contains('hidden')) renderToolbox(); };
$('brushSize').oninput = (e) => { state.toolSizes[state.tool] = Number(e.target.value); $('brushSizeVal').textContent = e.target.value; };
$('brushOpacity').oninput = (e) => { state.brushOpacity = Number(e.target.value) / 100; };

$('btnZoomIn').onclick = () => { state.zoom = Math.min(6.0, state.zoom + 0.25); updateStageTransform(); };
$('btnZoomOut').onclick = () => { state.zoom = Math.max(0.5, state.zoom - 0.25); updateStageTransform(); };
$('btnZoomReset').onclick = () => { state.zoom = 1.0; state.panX = 0; state.panY = 0; updateStageTransform(); };

$('btnSaveProject').onclick = saveCurrentProject;
$('btnGallery').onclick = openGalleryModal;
$('closeGalleryModal').onclick = () => $('galleryModal').classList.add('hidden');
$('btnNewWork').onclick = () => {
  state.currentProjectId = null; state.currentProjectTitle = '';
  loadSourceCanvas(generateSampleImage('landscape', 800, 600), true);
  $('galleryModal').classList.add('hidden');
  showToast('새 작업 캔버스를 열었습니다.');
};
$('cancelRename').onclick = () => $('renameModal').classList.add('hidden');
$('confirmRename').onclick = async () => {
  const newName = $('renameInput').value.trim();
  if (newName && renamingProjectId) {
    const all = await GalleryDB.getAll();
    const target = all.find(x => x.id === renamingProjectId);
    if (target) {
      target.title = newName;
      target.updatedAt = Date.now();
      await GalleryDB.save(target);
      if (state.currentProjectId === target.id) state.currentProjectTitle = newName;
    }
  }
  $('renameModal').classList.add('hidden');
  openGalleryModal();
};

// 그림 저장: iPad에서는 공유 시트(사진 앱에 저장 가능), 그 외에는 PNG 다운로드
$('btnExportPNG').onclick = async () => {
  const merged = createMergedCanvas(true);
  const name = `AIArtStudio_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`;
  const blob = await new Promise(r => merged.toBlob(r, 'image/png'));
  const file = new File([blob], name, { type: 'image/png' });
  const isTouch = navigator.maxTouchPoints > 1;
  if (isTouch && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: '내 그림' }); return; }
    catch (err) { if (err && err.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.download = name; link.href = url; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  showToast('PNG 이미지로 저장했습니다.');
};

window.addEventListener('resize', fitCanvasStage);

// 오프라인 캐시 (https 또는 localhost에서만 동작)
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(err => console.warn('서비스 워커 등록 실패', err)));
}

window.addEventListener('load', () => {
  initSwatches();
  useRealTarget();
  selectBrushTool('pencil_hb');
  renderCategories();
  selectStyle(STYLES[8]);
  setEngineMode('ai');
  loadSourceCanvas(generateSampleImage('landscape', 800, 600), true);
  buildThumbsLazily();
});
