/* AI 아트 스튜디오 — 사진으로 초안(밑그림)을 만들거나 그림을 완성하는 웹앱
   - 완전 오프라인 동작 (서비스 워커 캐시)
   - 완성: 기기 안에서 도는 신경망 화풍 변환 (Magenta arbitrary style transfer, TensorFlow.js)
   - 초안: 형태 → 윤곽선 → 명암 → 색 영역 4단계 밑그림, 격자, 사진 색 팔레트 */
'use strict';

/* =========================================================================
   1. 화풍 프리셋
   ========================================================================= */
const CATEGORIES = ['전체', '★ 즐겨찾기', '최근 사용', '내 스타일', '시대별 사조', '거장 화가', '동양·전통', '현대·일러스트'];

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
  // 펜 설정 (기기에 저장)
  pen: { sensitivity: 50, stabilize: 15, minWidth: 8, resolution: 2400, tilt: true, taper: true, autoPencil: true, gestures: true, cursor: true },
  // 화풍 패널 (기기에 저장)
  styleOpt: { target: 'photo', toLayer: false, autoReapply: true, favs: [], recents: [], showPreview: true, detailsOpen: false },
  lastApply: null,           // 마지막 적용 (강도 바꾸면 다시 적용할 때 사용)
  styleHistory: [],          // 적용 기록 (최근 6개)
  // AI 화풍 옵션 (기기에 저장)
  ai: { colorKeep: false, detail: 35, brushScale: 1 },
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
  toolOpacity: {},           // 도구마다 따로 기억하는 투명도
  catLast: {},               // 종류별로 마지막에 쓴 도구
  openCat: 'pencil',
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

/* 넓은 색 영역(Display P3): 지원 기기 + 설정이 켜져 있을 때만. 앱 시작 시 한 번 정해짐 */
function p3Supported() {
  try {
    if (!window.matchMedia || !matchMedia('(color-gamut: p3)').matches) return false;
    const x = document.createElement('canvas').getContext('2d', { colorSpace: 'display-p3' });
    return !!x && (!x.getContextAttributes || x.getContextAttributes().colorSpace === 'display-p3');
  } catch (_) { return false; }
}
const WIDE = (() => {
  try { return !!JSON.parse(localStorage.getItem('aas-settings') || '{}').wideGamut && p3Supported(); } catch (_) { return false; }
})();
// 그림이 그려지는 캔버스는 이 함수로 만든다 (P3 모드면 넓은 색 영역)
function ctx2d(c, willRead) {
  const o = {};
  if (willRead) o.willReadFrequently = true;
  if (WIDE) o.colorSpace = 'display-p3';
  return c.getContext('2d', o);
}
const bgCanvas = $('bgCanvas');
const bgCtx = bgCanvas.getContext('2d');
// 활성 레이어 (레이어를 바꾸면 이 두 값이 바뀜 — layers.js)
let drawCanvas = null, drawCtx = null;
// 펜·손가락 입력을 받는 투명한 판 (레이어 위)
const inputSurface = $('inputSurface');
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

// 사진에서 대표 색 k개 뽑기 (k-means). 픽셀 배열만 쓰므로 백그라운드 작업자에서도 동작
function kmeansData(d, w, h, k) {
  const total = w * h;
  const step = Math.max(1, Math.floor(total / 6000));
  const pts = [];
  for (let i = 0; i < total; i += step) pts.push([d[i*4], d[i*4+1], d[i*4+2]]);
  const rand = seededRandom(pts.length * 31 + k);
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
function kmeansPalette(canvas, k) {
  return kmeansData(getCtx(canvas).getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, k);
}
function rgbToHex([r, g, b]) { return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join(''); }

/* =========================================================================
   6. 빠른 필터 엔진 (30종, 신경망 없이 즉시 동작)
   ========================================================================= */
function hashString(str) { let hh = 2166136261; for (let i = 0; i < str.length; i++) { hh ^= str.charCodeAt(i); hh = Math.imul(hh, 16777619); } return hh >>> 0; }

/* 쿠와하라 필터: 윤곽은 살리고 면은 붓으로 칠한 듯 평평하게 (유화 느낌의 기본)
   적분 영상(summed-area table)으로 반지름과 무관하게 빠르게 계산.
   큰 이미지는 1000px로 줄여 계산한 뒤 다시 키움 (iPad 메모리 보호) */
function kuwahara(srcCanvas, r) {
  r = Math.max(1, r | 0);
  const W0 = srcCanvas.width, H0 = srcCanvas.height;
  const ds = Math.min(1, 1000 / Math.max(W0, H0));
  let src = srcCanvas;
  if (ds < 1) {
    src = document.createElement('canvas'); src.width = Math.round(W0 * ds); src.height = Math.round(H0 * ds);
    src.getContext('2d').drawImage(srcCanvas, 0, 0, src.width, src.height);
    r = Math.max(1, Math.round(r * ds));
  }
  const w = src.width, h = src.height, W = w + 1;
  const d = getCtx(src).getImageData(0, 0, w, h).data;
  const SR = new Int32Array(W * (h + 1)), SG = new Int32Array(W * (h + 1)), SB = new Int32Array(W * (h + 1));
  const SL = new Int32Array(W * (h + 1)), SL2 = new Float64Array(W * (h + 1));
  for (let y = 0; y < h; y++) {
    let rr = 0, gg = 0, bb = 0, ll = 0, l2 = 0;
    for (let x = 0; x < w; x++) {
      const q = (y * w + x) * 4;
      const l = (d[q] * 77 + d[q + 1] * 150 + d[q + 2] * 29) >> 8;
      rr += d[q]; gg += d[q + 1]; bb += d[q + 2]; ll += l; l2 += l * l;
      const o = (y + 1) * W + x + 1, up = y * W + x + 1;
      SR[o] = SR[up] + rr; SG[o] = SG[up] + gg; SB[o] = SB[up] + bb; SL[o] = SL[up] + ll; SL2[o] = SL2[up] + l2;
    }
  }
  const out = document.createElement('canvas'); out.width = w; out.height = h;
  const octx = getCtx(out);
  const img = octx.createImageData(w, h); const od = img.data;
  const quads = [[-1, -1], [0, -1], [-1, 0], [0, 0]];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let best = Infinity, br = 0, bg = 0, bb = 0;
    for (const [qx, qy] of quads) {
      const x0 = Math.max(0, qx ? x - r : x), x1 = Math.min(w - 1, qx ? x : x + r);
      const y0 = Math.max(0, qy ? y - r : y), y1 = Math.min(h - 1, qy ? y : y + r);
      const A = y0 * W + x0, B = y0 * W + x1 + 1, C = (y1 + 1) * W + x0, D = (y1 + 1) * W + x1 + 1;
      const n = (x1 - x0 + 1) * (y1 - y0 + 1);
      const sl = SL[D] - SL[B] - SL[C] + SL[A];
      const mean = sl / n;
      const v = (SL2[D] - SL2[B] - SL2[C] + SL2[A]) / n - mean * mean;
      if (v < best) {
        best = v;
        br = (SR[D] - SR[B] - SR[C] + SR[A]) / n; bg = (SG[D] - SG[B] - SG[C] + SG[A]) / n; bb = (SB[D] - SB[B] - SB[C] + SB[A]) / n;
      }
    }
    const q = (y * w + x) * 4;
    od[q] = br; od[q + 1] = bg; od[q + 2] = bb; od[q + 3] = 255;
  }
  octx.putImageData(img, 0, 0);
  if (ds >= 1) return out;
  const big = document.createElement('canvas'); big.width = W0; big.height = H0;
  const bctx = getCtx(big); bctx.imageSmoothingQuality = 'high';
  bctx.drawImage(out, 0, 0, W0, H0);
  return big;
}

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
  // 붓 길이·굵기를 이미지 크기에 맞춤 (800px 기준)
  const lenScale = Math.max(0.45, Math.max(w, h) / 800);
  // 같은 사진·같은 화풍이면 항상 같은 결과 (미리보기와 실제 결과가 일치)
  const rnd = seededRandom(hashString(style.id) ^ (w * 73856093) ^ (h * 19349663));

  if (eng === 'toneVignette') {
    ctx.drawImage(kuwahara(srcCanvas, Math.round(3 * lenScale)), 0, 0);
    const img = ctx.getImageData(0, 0, w, h); const d = img.data;
    const cx = w / 2, cy = h / 2, maxD = Math.hypot(cx, cy);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const vig = 1 - Math.pow(Math.hypot(x - cx, y - cy) / maxD, 1.8) * (p.vignette || 0.5);
      const g = (rnd() - 0.5) * (p.grain || 10);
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
      const gr = p.grain ? (rnd() - 0.5) * p.grain : 0;
      d[i]     = clamp((avg + (d[i] - avg) * s) * 0.78 + tr * 0.22 + (p.lift || 20) + gr);
      d[i + 1] = clamp((avg + (d[i+1] - avg) * s) * 0.78 + tg * 0.22 + (p.lift || 20) + gr);
      d[i + 2] = clamp((avg + (d[i+2] - avg) * s) * 0.78 + tb * 0.22 + (p.lift || 20) + gr);
    }
    ctx.putImageData(img, 0, 0);
  } else if (eng === 'brushStrokes' || eng === 'vanGogh') {
    // 1) 쿠와하라 필터로 유화 밑칠 (검은 빈틈 없이)
    const under = kuwahara(srcCanvas, Math.round(4 * lenScale));
    ctx.drawImage(under, 0, 0);
    const ud = getCtx(under).getImageData(0, 0, w, h).data;
    // 2) 윤곽 방향장: 붓터치가 사물의 윤곽을 따라 흐르게
    const g = gaussLike(getGray(under), w, h, Math.max(2, Math.round(5 * lenScale)));
    const field = (x, y) => {
      const xi = Math.min(w - 2, Math.max(1, x | 0)), yi = Math.min(h - 2, Math.max(1, y | 0));
      const gx = g[yi * w + xi + 1] - g[yi * w + xi - 1];
      const gy = g[(yi + 1) * w + xi] - g[(yi - 1) * w + xi];
      return { a: Math.atan2(gy, gx) + Math.PI / 2, m: Math.hypot(gx, gy) };
    };
    const strokeAngle = (x, y) => {
      const f = field(x, y);
      if (eng === 'vanGogh') {
        // 윤곽이 약한 곳은 소용돌이, 강한 곳은 윤곽을 따라
        const swirl = Math.sin(x * 0.015 / lenScale) * 1.4 + Math.cos(y * 0.015 / lenScale) * 1.4;
        return f.m > 6 ? f.a : swirl;
      }
      if (p.angleMode === 'chaotic') return f.a + (rnd() - 0.5) * 1.3;
      if (p.angleMode === 'knife') return f.m > 4 ? f.a : ((x + y) % 2 === 0 ? 0.35 : -0.45);
      return f.m > 4 ? f.a + (rnd() - 0.5) * 0.3 : -0.6 + (rnd() - 0.5) * 0.5;
    };
    const paint = (x, y) => {
      const idx = ((y | 0) * w + (x | 0)) * 4;
      let r = ud[idx], gg = ud[idx + 1], b = ud[idx + 2];
      if (eng === 'vanGogh') {
        const lum = 0.299 * r + 0.587 * gg + 0.114 * b;
        if (lum > 140) { r = clamp(r * 1.18 + 20); gg = clamp(gg * 1.12 + 12); b = clamp(b * 0.72); }
        else { r = clamp(r * 0.72); gg = clamp(gg * 0.92); b = clamp(b * 1.32 + 25); }
      } else if (p.sat) {
        const avg = (r + gg + b) / 3;
        r = clamp(avg + (r - avg) * p.sat); gg = clamp(avg + (gg - avg) * p.sat); b = clamp(avg + (b - avg) * p.sat);
      }
      // 붓마다 물감 색이 조금씩 다르게
      const j = (rnd() - 0.5) * 18;
      return [clamp(r + j) | 0, clamp(gg + j) | 0, clamp(b + j) | 0];
    };
    ctx.lineCap = 'round';
    // 3) 굵은 붓 → 가는 붓 두 겹, 붓터치는 방향장을 따라 휘어짐
    const layers = [{ c: 0.35, l: 1.8, wd: 1.8 }, { c: 1, l: 1, wd: 1 }];
    for (const L of layers) {
      const count = Math.round((p.count || 4000) * Math.max(0.3, areaScale) * L.c);
      const len = (p.len || 16) * lenScale * L.l, bw = (p.width || 5) * lenScale * L.wd;
      for (let n = 0; n < count; n++) {
        let x = rnd() * w, y = rnd() * h;
        const [r, gg, b] = paint(x, y);
        ctx.strokeStyle = `rgb(${r},${gg},${b})`;
        ctx.lineWidth = bw * (0.7 + rnd() * 0.6);
        ctx.beginPath();
        let a0 = strokeAngle(x, y);
        // 시작점에서 뒤로 반, 앞으로 반: 세 마디로 나눠 방향장을 따라감
        let px = x - Math.cos(a0) * len * 0.5, py = y - Math.sin(a0) * len * 0.5;
        ctx.moveTo(px, py);
        for (let k = 0; k < 3; k++) {
          const a = strokeAngle(px, py);
          // 방향이 뒤집히지 않게 (방향장은 180° 모호함이 있음)
          const dirA = Math.cos(a - a0) < 0 ? a + Math.PI : a;
          px += Math.cos(dirA) * len / 3; py += Math.sin(dirA) * len / 3;
          ctx.lineTo(px, py);
          a0 = dirA;
        }
        ctx.stroke();
        if (p.angleMode === 'knife' || eng === 'vanGogh') {
          // 두꺼운 물감의 반사광
          ctx.strokeStyle = 'rgba(255,255,255,0.18)';
          ctx.lineWidth = Math.max(1, bw * 0.22);
          ctx.stroke();
        }
      }
    }
  } else if (eng === 'pointillism') {
    // 점묘: 연하게 깐 밑칠 위에 화면을 덮을 만큼 점을 찍는다 (점 크기에 맞춰 개수 자동)
    const under = kuwahara(srcCanvas, Math.round(3 * lenScale));
    const clean = getCtx(under).getImageData(0, 0, w, h).data;
    ctx.drawImage(under, 0, 0);
    ctx.fillStyle = 'rgba(248,250,252,0.55)'; ctx.fillRect(0, 0, w, h);
    const rad = (p.radius || 4.5) * lenScale;
    const count = Math.round((w * h) / (rad * rad) * 1.3);
    for (let n = 0; n < count; n++) {
      const x = Math.floor(rnd() * w), y = Math.floor(rnd() * h);
      const idx = (y * w + x) * 4;
      // 인상파처럼 색을 살짝 흔들어 옆 점과 섞여 보이게
      const j = (rnd() - 0.5) * 36;
      ctx.fillStyle = `rgba(${clamp(clean[idx] * 0.95 + 18 + j) | 0},${clamp(clean[idx + 1] * 0.95 + 16 + (rnd() - 0.5) * 30) | 0},${clamp(clean[idx + 2] * 0.97 + 22 - j * 0.5) | 0},0.85)`;
      ctx.beginPath(); ctx.arc(x, y, rad * (0.6 + rnd() * 0.7), 0, Math.PI * 2); ctx.fill();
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
      const cx = Math.floor(rnd() * w), cy = Math.floor(rnd() * h);
      const idx = (cy * w + cx) * 4;
      const size = 28 + rnd() * 58;
      ctx.fillStyle = `rgba(${clamp(sd[idx]*0.95+10)|0},${clamp(sd[idx+1]*0.9+5)|0},${clamp(sd[idx+2]*0.85)|0},0.92)`;
      ctx.strokeStyle = 'rgba(20,20,25,0.65)'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      const sides = 3 + Math.floor(rnd() * 2);
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * Math.PI * 2 + rnd() * 0.8;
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
    // 물감 번짐: 쿠와하라로 색 덩어리를 만들고, 가장자리에 물감이 모이며, 종이 입자가 보이게
    const k = kuwahara(srcCanvas, Math.round(5 * lenScale));
    const kd = getCtx(k).getImageData(0, 0, w, h).data;
    const lum = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) lum[i] = 0.299 * kd[i * 4] + 0.587 * kd[i * 4 + 1] + 0.114 * kd[i * 4 + 2];
    const bl = gaussLike(lum, w, h, Math.max(2, Math.round(2 * lenScale)));
    const big = gaussLike(lum, w, h, Math.max(6, Math.round(14 * lenScale)));
    const noise = typeof getPaperNoise === 'function' ? getPaperNoise() : null;
    const img = ctx.getImageData(0, 0, w, h); const d = img.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, q = i * 4;
      const xr = Math.min(w - 1, x + 1), yd = Math.min(h - 1, y + 1);
      const edge = Math.min(1, (Math.abs(bl[y * w + xr] - bl[i]) + Math.abs(bl[yd * w + x] - bl[i])) / 14);
      const gran = noise ? (noise[(y % TOOTH_SIZE) * TOOTH_SIZE + (x % TOOTH_SIZE)] - 0.5) * 22 : 0;
      // 큰 번짐 자국(bloom): 주변보다 밝은 곳은 더 밝게
      const bloom = Math.max(0, bl[i] - big[i]) * 0.25;
      for (let c = 0; c < 3; c++) {
        const v = kd[q + c];
        const avg = lum[i];
        const sat = avg + (v - avg) * 1.15;
        d[q + c] = clamp(sat * 0.82 + 44 + gran + bloom - edge * 46);
      }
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

// 붓터치 크기: 화풍 견본을 확대(=굵은 붓터치) 하거나 2×2로 반복(=잔 붓터치)해서 모델에 넣는다
function styleInputCanvas(img, scale) {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  const side = Math.min(img.width, img.height);
  if (scale < 1) {
    const sx = (img.width - side) / 2, sy = (img.height - side) / 2;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) ctx.drawImage(img, sx, sy, side, side, i * 128, j * 128, 128, 128);
  } else {
    const crop = side / scale;
    ctx.drawImage(img, (img.width - crop) / 2, (img.height - crop) / 2, crop, crop, 0, 0, 256, 256);
  }
  return c;
}

function getStyleBottleneck(style) {
  const scale = state.ai.brushScale || 1;
  const key = (style.id === 'custom' ? `custom_${state.customStyleStamp || 0}` : style.id) + `@${scale}`;
  if (AI.bottlenecks.has(key)) return AI.bottlenecks.get(key);
  const input = styleInputCanvas(getStyleImage(style), scale);
  const b = tf.tidy(() => AI.sp.predict(tf.browser.fromPixels(input).toFloat().div(255).expandDims(0)));
  AI.bottlenecks.set(key, b);
  return b;
}

function resetAICaches() {
  AI.bottlenecks.forEach(t => { try { t.dispose(); } catch (_) {} });
  AI.bottlenecks.clear();
}

// iPad GPU에서 가끔 정밀도 문제로 결과가 깨질 수 있어, 깨진 결과면 CPU로 다시 계산
function looksBroken(t) {
  return tf.tidy(() => {
    const { variance } = tf.moments(t);
    return tf.logicalOr(tf.any(tf.isNaN(t)), tf.less(variance, 1e-5));
  }).dataSync()[0] === 1;
}

async function aiStylize(srcCanvas, style, strengthRatio, maxSide, opts = {}) {
  const w = srcCanvas.width, h = srcCanvas.height;
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const cw = Math.max(64, Math.round(w * scale)), ch = Math.max(64, Math.round(h * scale));
  const small = document.createElement('canvas'); small.width = cw; small.height = ch;
  const sctx = small.getContext('2d');
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(srcCanvas, 0, 0, cw, ch);

  const run = () => {
    const styleB = getStyleBottleneck(style);
    return tf.tidy(() => {
      const content = tf.browser.fromPixels(small).toFloat().div(255).expandDims(0);
      // 화풍 강도: 사진 자신의 특징과 화풍 특징을 섞는다
      const contentB = AI.sp.predict(tf.image.resizeBilinear(content, [256, 256]));
      const mixed = styleB.mul(strengthRatio).add(contentB.mul(1 - strengthRatio));
      return AI.tr.predict([content, mixed]).squeeze().clipByValue(0, 1);
    });
  };
  let result = run();
  if (tf.getBackend() !== 'cpu' && looksBroken(result)) {
    result.dispose();
    console.warn('GPU 결과가 깨져 CPU로 다시 계산합니다');
    if (!opts.quiet) showToast('GPU 계산이 불안정해 CPU로 다시 계산합니다 (조금 느립니다)', 3500);
    resetAICaches();
    await tf.setBackend('cpu');
    result = run();
  }
  const outSmall = document.createElement('canvas'); outSmall.width = cw; outSmall.height = ch;
  await tf.browser.toPixels(result, outSmall);
  result.dispose();

  const out = document.createElement('canvas'); out.width = w; out.height = h;
  const octx = getCtx(out);
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(outSmall, 0, 0, w, h);
  return postProcessAI(out, srcCanvas, state.ai.colorKeep, (state.ai.detail || 0) / 100);
}

/* AI 결과 다듬기 (밝기·색을 YCbCr로 나눠 처리)
   - 원래 색 유지: 붓질·명암은 AI 결과, 색은 원본 사진
   - 디테일 살리기: AI가 저해상도로 그려 뭉개진 윤곽을 원본의 잔디테일로 보강 */
function postProcessAI(styled, original, colorKeep, detail) {
  if (!colorKeep && detail <= 0) return styled;
  const w = styled.width, h = styled.height;
  const sctx = getCtx(styled);
  const img = sctx.getImageData(0, 0, w, h); const d = img.data;
  const od = getCtx(original).getImageData(0, 0, w, h).data;
  let hf = null;
  if (detail > 0) {
    const oy = getGray(original);
    const blur = gaussLike(oy, w, h, Math.max(2, Math.round(Math.max(w, h) / 500)));
    hf = new Float32Array(w * h);
    for (let i = 0; i < hf.length; i++) hf[i] = oy[i] - blur[i];
  }
  for (let i = 0, p = 0; i < w * h; i++, p += 4) {
    const r = d[p], g = d[p + 1], b = d[p + 2];
    let Y = 0.299 * r + 0.587 * g + 0.114 * b;
    let cb, cr;
    if (colorKeep) {
      const R = od[p], G = od[p + 1], B = od[p + 2];
      cb = -0.168736 * R - 0.331264 * G + 0.5 * B;
      cr = 0.5 * R - 0.418688 * G - 0.081312 * B;
    } else {
      cb = -0.168736 * r - 0.331264 * g + 0.5 * b;
      cr = 0.5 * r - 0.418688 * g - 0.081312 * b;
    }
    if (hf) Y += hf[i] * detail * 1.6;
    d[p] = clamp(Y + 1.402 * cr);
    d[p + 1] = clamp(Y - 0.344136 * cb - 0.714136 * cr);
    d[p + 2] = clamp(Y + 1.772 * cb);
  }
  sctx.putImageData(img, 0, 0);
  return styled;
}

/* 내 사진으로 화풍 미리보기: 카드 썸네일을 지금 사진에 적용한 결과로 바꿔 보여 줌 */
const photoPreviews = new Map();   // `${engine}|${styleId}` → dataURL
let previewJob = 0;
function clearPhotoPreviews() { photoPreviews.clear(); previewJob++; updatePreviewButton(); }
function updatePreviewButton(text) {
  const btn = $('btnPreviewStyles');
  if (!btn) return;
  const needModel = state.engineMode === 'ai' && !(AI.sp && AI.tr);
  btn.textContent = text || (!state.styleOpt.showPreview ? '📷 카드에 내 그림 미리보기 켜기'
    : needModel ? '📷 AI로 미리보기 만들기 (모델 불러옴)' : '📷 미리보기 켜짐 · 끄기');
  btn.classList.toggle('bg-blue-50', !!state.styleOpt.showPreview);
  btn.classList.toggle('text-blue-700', !!state.styleOpt.showPreview);
}
async function buildPhotoPreviews(force) {
  const job = ++previewJob;
  const mode = state.engineMode;
  // AI 미리보기는 모델(12MB)을 받아야 하므로 사용자가 누를 때만 시작
  if (mode === 'ai' && !(AI.sp && AI.tr) && !force) { updatePreviewButton(); return; }
  const styles = visibleStyles().filter(s => s.id !== 'custom' || state.customStyleCanvas);
  // 미리보기용 작은 그림 (카드 비율 4:3로 가운데 자르기) — 변환 대상(사진/사진+내 그림/내 그림)과 같게
  const srcW = mode === 'ai' ? 320 : 480, srcH = Math.round(srcW * 3 / 4);
  const src = document.createElement('canvas'); src.width = srcW; src.height = srcH;
  const o = getStyleSource();
  const ratio = Math.max(srcW / o.width, srcH / o.height);
  const dw = o.width * ratio, dh = o.height * ratio;
  getCtx(src).drawImage(o, (srcW - dw) / 2, (srcH - dh) / 2, dw, dh);
  if (mode === 'ai') {
    try { await ensureAI(f => updatePreviewButton(`AI 모델 불러오는 중 ${Math.round(f * 100)}%`)); }
    catch (err) { updatePreviewButton(); showToast(`미리보기를 만들 수 없습니다: ${err.message}`, 4000); return; }
  }
  let done = 0;
  for (const s of styles) {
    if (job !== previewJob || !state.styleOpt.showPreview) return;
    const key = `${mode}|${s.id}`;
    if (!photoPreviews.has(key)) {
      updatePreviewButton(`미리보기 만드는 중 ${done}/${styles.length}`);
      await nextFrame();
      const out = mode === 'ai'
        ? await aiStylize(src, s, s.strength / 100, srcW, { quiet: true })
        : runStyleAlgorithm(src, s, s.strength / 100);
      const t = document.createElement('canvas'); t.width = 160; t.height = 120;
      const tctx = t.getContext('2d'); tctx.imageSmoothingQuality = 'high';
      tctx.drawImage(out, 0, 0, 160, 120);
      photoPreviews.set(key, t.toDataURL('image/jpeg', 0.82));
      const el = document.querySelector(`[data-thumb="${s.id}"]`);
      if (el) { el.src = photoPreviews.get(key); el.style.opacity = '1'; }
    }
    done++;
  }
  updatePreviewButton();
}

/* =========================================================================
   8. 초안: 단계별 밑그림 생성
   ========================================================================= */
/* 초안 계산은 모두 픽셀 배열만 다루는 순수 함수 → 백그라운드 작업자(Web Worker)에서 돌려
   슬라이더를 움직여도 화면이 멈추지 않게 함. 작업자를 못 쓰는 환경에서는 그대로 직접 계산 */
function grayOf(d, n) { const g = new Float32Array(n); for (let i = 0; i < n; i++) g[i] = 0.299 * d[i*4] + 0.587 * d[i*4+1] + 0.114 * d[i*4+2]; return g; }
function rgbOf(d, n) {
  const r = new Float32Array(n), g = new Float32Array(n), b = new Float32Array(n);
  for (let i = 0; i < n; i++) { r[i] = d[i*4]; g[i] = d[i*4+1]; b[i] = d[i*4+2]; }
  return [r, g, b];
}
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
// 2단계 윤곽선 (연필 = 컬러 닷지 스케치 / 잉크 = Sobel 윤곽선)
function lineDraftData(src, w, h, type, intensityPercent) {
  const n = w * h, gray = grayOf(src, n), d = new Uint8ClampedArray(n * 4);
  const factor = intensityPercent / 100;
  if (type === 'ink') {
    const g = gaussLike(gray, w, h, 2);
    const threshold = 115 - factor * 75;
    for (let i = 0; i < n; i++) { d[i*4] = d[i*4+1] = d[i*4+2] = 255; d[i*4+3] = 255; }
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const gx = -g[(y-1)*w + x-1] + g[(y-1)*w + x+1] - 2*g[y*w + x-1] + 2*g[y*w + x+1] - g[(y+1)*w + x-1] + g[(y+1)*w + x+1];
      const gy = -g[(y-1)*w + x-1] - 2*g[(y-1)*w + x] - g[(y-1)*w + x+1] + g[(y+1)*w + x-1] + 2*g[(y+1)*w + x] + g[(y+1)*w + x+1];
      const mag = Math.sqrt(gx*gx + gy*gy);
      const val = mag > threshold ? clamp(255 - (mag - threshold) * 3.2) : 255;
      const idx = (y * w + x) * 4;
      d[idx] = val; d[idx+1] = val; d[idx+2] = val;
    }
  } else {
    const rad = Math.max(2, Math.round((2 + factor * 8) * Math.max(1, Math.max(w, h) / 1000)));
    const inv = new Float32Array(n);
    for (let i = 0; i < n; i++) inv[i] = 255 - gray[i];
    const blurInv = gaussLike(inv, w, h, rad);
    for (let i = 0; i < n; i++) {
      const bi = blurInv[i];
      const v = bi >= 254 ? 255 : clamp((gray[i] * 255) / (255 - bi));
      const dark = clamp(255 - (255 - v) * (0.8 + factor * 1.2));
      d[i*4] = d[i*4+1] = d[i*4+2] = dark; d[i*4+3] = 255;
    }
  }
  return d;
}
// 1단계 형태: 큰 덩어리만 남긴 단순화 실루엣
function shapeDraftData(src, w, h, detailPercent) {
  const n = w * h, scale = Math.max(1, Math.max(w, h) / 1000);
  const r = Math.round((4 + (1 - detailPercent / 100) * 16) * scale);
  const g = gaussLike(gaussLike(grayOf(src, n), w, h, r), w, h, r);
  const levels = 3, labels = new Uint8Array(n), fills = [175, 215, 248];
  const d = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) { labels[i] = Math.min(levels - 1, Math.floor(g[i] / 256 * levels)); const v = fills[labels[i]]; d[i*4] = d[i*4+1] = d[i*4+2] = v; d[i*4+3] = 255; }
  drawLabelBoundaries(d, labels, w, h, Math.max(2, Math.round(w / 400)), [60, 60, 66]);
  return d;
}
// 3단계 명암: 3~6단계 명도 지도
function valueDraftData(src, w, h, detailPercent) {
  const n = w * h, levels = Math.round(3 + (detailPercent - 20) / 80 * 3);
  const g = gaussLike(grayOf(src, n), w, h, Math.round(3 * Math.max(1, Math.max(w, h) / 1000)));
  const d = new Uint8ClampedArray(n * 4), labels = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const l = Math.min(levels - 1, Math.floor(g[i] / 256 * levels));
    labels[i] = l;
    const v = Math.round(60 + (l / (levels - 1)) * 192);
    d[i*4] = d[i*4+1] = d[i*4+2] = v; d[i*4+3] = 255;
  }
  drawLabelBoundaries(d, labels, w, h, 1, [40, 40, 44]);
  return d;
}
// 4단계 색 영역: 사진에서 뽑은 색으로 나눈 색칠 지도 (컬러링북 방식)
function colorDraftData(src, w, h, detailPercent) {
  const n = w * h, k = Math.round(4 + (detailPercent - 20) / 80 * 8);
  const [r, g, b] = rgbOf(src, n).map(ch => gaussLike(ch, w, h, Math.round(4 * Math.max(1, Math.max(w, h) / 1000))));
  const palette = kmeansData(src, w, h, k).map(p => p.rgb);
  const labels = new Uint8Array(n), d = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) {
    let bi = 0, bd = Infinity;
    for (let c = 0; c < palette.length; c++) {
      const dd = (r[i]-palette[c][0])**2 + (g[i]-palette[c][1])**2 + (b[i]-palette[c][2])**2;
      if (dd < bd) { bd = dd; bi = c; }
    }
    labels[i] = bi;
    d[i*4] = palette[bi][0]; d[i*4+1] = palette[bi][1]; d[i*4+2] = palette[bi][2]; d[i*4+3] = 255;
  }
  drawLabelBoundaries(d, labels, w, h, 1, [30, 30, 34]);
  return d;
}
function draftData(stage, src, w, h, type, intensity) {
  if (stage === 'shape') return shapeDraftData(src, w, h, intensity);
  if (stage === 'value') return valueDraftData(src, w, h, intensity);
  if (stage === 'color') return colorDraftData(src, w, h, intensity);
  return lineDraftData(src, w, h, type, intensity);
}
function dataToCanvas(d, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = getCtx(c); const img = ctx.createImageData(w, h); img.data.set(d); ctx.putImageData(img, 0, 0);
  return c;
}
function canvasData(c) { return getCtx(c).getImageData(0, 0, c.width, c.height).data; }
// 필터(연필 소묘·실레)에서 쓰는 동기 버전
function createLineDraft(srcCanvas, type, intensity) { return dataToCanvas(lineDraftData(canvasData(srcCanvas), srcCanvas.width, srcCanvas.height, type, intensity), srcCanvas.width, srcCanvas.height); }
function createDraft(srcCanvas) {
  const w = srcCanvas.width, h = srcCanvas.height;
  return dataToCanvas(draftData(state.draftStage, canvasData(srcCanvas), w, h, state.outlineType, state.outlineIntensity), w, h);
}

/* 백그라운드 작업자: 위 순수 함수들의 소스를 그대로 넘겨 만든다 (별도 파일 없이 오프라인에서도 동작) */
let draftWorker = null, draftJob = 0;
function getDraftWorker() {
  if (draftWorker !== null) return draftWorker;
  try {
    const fns = [clamp, boxBlur, gaussLike, seededRandom, kmeansData, grayOf, rgbOf, drawLabelBoundaries, lineDraftData, shapeDraftData, valueDraftData, colorDraftData, draftData];
    const src = fns.map(f => f.toString()).join('\n') + `
      self.onmessage = (e) => {
        const { job, stage, data, w, h, type, intensity } = e.data;
        const out = draftData(stage, data, w, h, type, intensity);
        self.postMessage({ job, out, w, h }, [out.buffer]);
      };`;
    draftWorker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
  } catch (err) {
    console.warn('작업자를 만들 수 없어 직접 계산합니다', err);
    draftWorker = false;
  }
  return draftWorker;
}
function createDraftAsync(srcCanvas) {
  const w = srcCanvas.width, h = srcCanvas.height;
  const worker = getDraftWorker();
  if (!worker) return Promise.resolve(createDraft(srcCanvas));
  const job = ++draftJob;
  const data = canvasData(srcCanvas);
  return new Promise((resolve) => {
    const onMsg = (e) => {
      if (e.data.job !== job) return;
      worker.removeEventListener('message', onMsg);
      resolve(dataToCanvas(e.data.out, e.data.w, e.data.h));
    };
    worker.addEventListener('message', onMsg);
    worker.onerror = () => { worker.removeEventListener('message', onMsg); draftWorker = false; resolve(createDraft(srcCanvas)); };
    worker.postMessage({ job, stage: state.draftStage, data, w, h, type: state.outlineType, intensity: state.outlineIntensity }, [data.buffer]);
  }).then(c => (job === draftJob ? c : null)); // 더 새로운 요청이 있으면 이 결과는 버림
}

/* =========================================================================
   9. 캔버스 렌더링, 리사이즈, 줌/팬, 격자, 참고 사진
   ========================================================================= */
function currentSource() { return state.hasTransformed ? state.transformedCanvas : state.originalCanvas; }

function fitCanvasStage() {
  const vw = canvasViewport.clientWidth - 40;
  const vh = canvasViewport.clientHeight - 150; // 아래 두 줄 도구함 자리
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

/* 그림 판 해상도는 사진 크기와 상관없이 '펜 설정 > 캔버스 해상도'로 정함.
   (작은 사진이면 확대해서 깔고, 그 위에 그리는 선은 항상 이 해상도로 선명하게)
   iPad 화면은 실제 픽셀이 화면 크기의 2배라, 해상도가 낮으면 확대되어 선이 뭉개짐 */
function loadSourceCanvas(sourceCanvas, resetDrawing = true) {
  state.sourceImage = sourceCanvas; // 해상도를 바꿀 때 원본에서 다시 만들기 위해 보관
  const maxDim = state.pen.resolution || 2400;
  const ratio = maxDim / Math.max(sourceCanvas.width, sourceCanvas.height);
  state.canvasW = Math.round(sourceCanvas.width * ratio);
  state.canvasH = Math.round(sourceCanvas.height * ratio);

  [state.originalCanvas, state.transformedCanvas, state.outlineCanvas, bgCanvas].forEach(c => {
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
    resetLayers();
    resetUndo();
    timelapseReset();
  }

  state.zoom = 1.0; state.panX = 0; state.panY = 0;
  state.lastApply = null;
  if (typeof clearPhotoPreviews === 'function') {
    clearPhotoPreviews();
    if (state.styleOpt.showPreview) { renderStyleGrid(); setTimeout(buildPhotoPreviews, 300); }
  }
  fitCanvasStage();
  renderGrid();
  if (state.isOutlineMode) regenerateOutline(); else renderBackground();
}

async function regenerateOutline() {
  $('outlineBusy') && $('outlineBusy').classList.remove('hidden');
  const outlined = await createDraftAsync(currentSource());
  if (!outlined) return; // 더 최신 요청이 처리 중
  $('outlineBusy') && $('outlineBusy').classList.add('hidden');
  if (outlined.width !== state.canvasW || outlined.height !== state.canvasH) return;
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


/* =========================================================================
   10. 드로잉 (애플 펜슬 / 손가락) + Undo/Redo + 핀치 줌/팬
   ========================================================================= */
/* ---------- 실행 취소: 바뀐 영역만 저장 (50단계, 메모리·속도 절약) ---------- */
const UNDO_MAX = 50;
function cropImageData(full, x, y, w, h) {
  const out = new ImageData(w, h);
  const fw = full.width;
  for (let row = 0; row < h; row++) {
    const s0 = ((y + row) * fw + x) * 4;
    out.data.set(full.data.subarray(s0, s0 + w * 4), row * w * 4);
  }
  return out;
}
// 실행 취소 기록이 iPad 메모리를 과하게 쓰지 않도록 상한 (약 300MB)
const UNDO_BYTES_MAX = 300 * 1024 * 1024;
function undoBytes(it) { return it.struct ? ((it.belowBefore ? it.belowBefore.data.length * 2 : 0)) : (it.before.data.length * 2); }
function trimUndo() {
  let total = state.undoStack.reduce((a, it) => a + undoBytes(it), 0) + state.redoStack.reduce((a, it) => a + undoBytes(it), 0);
  while ((state.undoStack.length > UNDO_MAX || total > UNDO_BYTES_MAX) && state.undoStack.length > 1) total -= undoBytes(state.undoStack.shift());
}
// before: 획 시작 전 상태 (ImageData 전체 또는 캔버스 사본)
function regionOf(before, x, y, w, h) {
  if (before instanceof ImageData) return cropImageData(before, x, y, w, h);
  return before.getContext('2d').getImageData(x, y, w, h);
}
function clampRect(rect) {
  const W = state.canvasW, H = state.canvasH;
  const r = rect || { x: 0, y: 0, w: W, h: H };
  const x = Math.max(0, Math.floor(r.x)), y = Math.max(0, Math.floor(r.y));
  return { x, y, w: Math.min(W, Math.ceil(r.x + r.w)) - x, h: Math.min(H, Math.ceil(r.y + r.h)) - y };
}
function recordChange(before, rect) {
  const { x, y, w, h } = clampRect(rect);
  if (w <= 0 || h <= 0) return;
  state.undoStack.push({ layer: activeLayer(), x, y, before: regionOf(before, x, y, w, h), after: drawCtx.getImageData(x, y, w, h) });
  trimUndo();
  state.redoStack = [];
  updateUndoButtons();
  scheduleLayerThumbs();
  timelapseCapture();
}
function resetUndo() { state.undoStack = []; state.redoStack = []; updateUndoButtons(); }
function undo() {
  const it = state.undoStack.pop(); if (!it) return;
  if (it.struct) applyStruct(it, 'undo');
  else it.layer.ctx.putImageData(it.before, it.x, it.y);
  state.redoStack.push(it); updateUndoButtons(); scheduleLayerThumbs(); timelapseCapture();
}
function redo() {
  const it = state.redoStack.pop(); if (!it) return;
  if (it.struct) applyStruct(it, 'redo');
  else it.layer.ctx.putImageData(it.after, it.x, it.y);
  state.undoStack.push(it); updateUndoButtons(); scheduleLayerThumbs(); timelapseCapture();
}
function updateUndoButtons() {
  $('btnUndo').disabled = state.undoStack.length === 0;
  $('btnRedo').disabled = state.redoStack.length === 0;
}

const touches = new Map();     // 손가락만 (핀치/팬 판정용)
let strokePointerId = null;    // 지금 선을 긋고 있는 포인터
let strokeBackup = null;       // 획 시작 전 그림 (핀치로 바뀌면 되돌림, 실행 취소용) — 캔버스 사본
const backupCanvas = document.createElement('canvas');
function snapshotLayer() {
  if (backupCanvas.width !== state.canvasW || backupCanvas.height !== state.canvasH) { backupCanvas.width = state.canvasW; backupCanvas.height = state.canvasH; }
  const bctx = ctx2d(backupCanvas, true);
  bctx.clearRect(0, 0, state.canvasW, state.canvasH);
  bctx.drawImage(drawCanvas, 0, 0); // 픽셀을 CPU로 읽지 않고 그대로 복사 → 펜을 대는 순간 지연 없음
  return backupCanvas;
}
let lastPt = null;
let pinchStartDist = 0, pinchStartZoom = 1;
let panStartCenter = null, panStartOffset = { x: 0, y: 0 };

function getCanvasPoint(e) {
  const rect = inputSurface.getBoundingClientRect();
  return { x: (e.clientX - rect.left) * (state.canvasW / rect.width), y: (e.clientY - rect.top) * (state.canvasH / rect.height) };
}

/* ---------- 펜 입력 처리: 필압 곡선 · 필압 안정화 · 기울기 · 속도 ---------- */
function penAngles(ev) {
  let alt = ev.altitudeAngle, az = ev.azimuthAngle;
  const tx = ev.tiltX || 0, ty = ev.tiltY || 0;
  if (typeof alt !== 'number' || (alt >= Math.PI / 2 - 1e-3 && (tx || ty))) {
    // altitudeAngle이 없는 브라우저: tiltX/Y로 계산
    if (tx || ty) {
      const tanx = Math.tan(tx * Math.PI / 180), tany = Math.tan(ty * Math.PI / 180);
      alt = Math.atan(1 / Math.max(1e-6, Math.hypot(tanx, tany)));
      az = Math.atan2(tany, tanx);
    } else { alt = Math.PI / 2; az = 0; }
  }
  return { alt, az: typeof az === 'number' ? az : 0 };
}
// 감도 0~100 → 감마 2.0(세게 눌러야 진함) ~ 0.5(살짝만 눌러도 진함)
// 도구마다 알맞은 필압 반응: 연필·파스텔은 살짝만 눌러도 잘 묻고(부드럽게), 펜·먹은 확실히 눌러야 굵어짐(단단하게)
const CAT_PRESSURE = { pencil: 0.85, cpencil: 0.9, pastel: 0.8, pen: 1.25, marker: 1.1, water: 0.9, oil: 1, acrylic: 1, ink: 1.2, nature: 1, special: 1, erase: 1 };
function pressureCurve(p, catId) {
  let gamma = Math.pow(2, (50 - state.pen.sensitivity) / 50);
  if (state.pen.toolCurves !== false) gamma *= CAT_PRESSURE[catId || (typeof catOf === 'function' ? catOf(state.tool) : '')] || 1;
  return Math.pow(Math.min(1, Math.max(0, p)), gamma);
}

const ink = { sm: null, raw: null, ctrl: null, prevMid: null, ps: 0.5, info: null, lastT: 0, lastRaw: null, speed: 0, fx: null, fy: null, fp: null, q: [], started: true, hookLen: 6, emitted: [], path: [], isPen: false, snapped: null };

/* One Euro 필터 (Casiez 외, CHI 2012): 천천히 움직일 땐 손떨림을 강하게 걸러 세밀한 선을 깨끗하게,
   빠르게 움직일 땐 거의 거르지 않아 선이 펜을 늦게 따라오지 않음. 그림 앱·VR 입력에서 널리 쓰는 방식 */
class OneEuro {
  constructor(minCutoff, beta, dCutoff = 1) { this.minCutoff = minCutoff; this.beta = beta; this.dCutoff = dCutoff; this.x = null; this.dx = 0; this.t = null; }
  static alpha(cutoff, dt) { const tau = 1 / (2 * Math.PI * cutoff); return 1 / (1 + tau / dt); }
  filter(x, tMs) {
    if (this.x === null) { this.x = x; this.t = tMs; return x; }
    // 같은 시각으로 묶여 들어오는 이벤트도 있어, 펜슬 보고 주기(240Hz)보다 짧게는 보지 않음
    const dt = Math.max(1 / 240, (tMs - this.t) / 1000); this.t = tMs;
    const dx = (x - this.x) / dt;
    this.dx = this.dx + OneEuro.alpha(this.dCutoff, dt) * (dx - this.dx);
    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx);
    this.x = this.x + OneEuro.alpha(cutoff, dt) * (x - this.x);
    return this.x;
  }
}
// 손떨림 보정 0~100 → 필터 강도. 0이면 거르지 않음
function makeFilters() {
  const s = state.pen.stabilize;
  if (s <= 0) { ink.fx = ink.fy = null; }
  else {
    const minCutoff = 12 * Math.pow(0.04, s / 100); // 12Hz(약함) ~ 0.5Hz(강함)
    const beta = 0.02 * Math.pow(0.2, s / 100);      // 빠를수록 덜 거름
    ink.fx = new OneEuro(minCutoff, beta); ink.fy = new OneEuro(minCutoff, beta);
  }
  ink.fp = new OneEuro(8, 0.5); // 필압 떨림 (지연이 거의 없도록 약하게)
}
function screenToCanvas(cx, cy) {
  const rect = inputSurface.getBoundingClientRect();
  return { x: (cx - rect.left) * (state.canvasW / rect.width), y: (cy - rect.top) * (state.canvasH / rect.height) };
}

function makeInfo(ev, first) {
  const isPen = ev.pointerType === 'pen';
  let pr = 0.5;
  if (isPen && ev.pressure > 0) {
    const t0 = ev.timeStamp || performance.now();
    const target = pressureCurve(ev.pressure);
    ink.ps = ink.fp ? ink.fp.filter(target, t0) : target;
    // 최소 굵기: 아주 살짝 대도 이 비율 아래로는 가늘어지지 않음 (0이면 머리카락처럼 가는 선까지)
    const mn = (state.pen.minWidth ?? 8) / 100;
    pr = Math.max(0.01, mn + (1 - mn) * ink.ps);
  }
  const { alt, az } = state.pen.tilt ? penAngles(ev) : { alt: Math.PI / 2, az: 0 };
  const raw = getCanvasPoint(ev);
  const t = ev.timeStamp || performance.now();
  if (!first && ink.lastRaw) {
    const dt = Math.max(1, t - ink.lastT);
    const v = Math.hypot(raw.x - ink.lastRaw.x, raw.y - ink.lastRaw.y) / dt; // 캔버스 px / ms
    ink.speed = ink.speed + (v - ink.speed) * 0.3;
  } else ink.speed = 0;
  ink.lastRaw = raw; ink.lastT = t;
  return { type: isPen ? 'pen' : ev.pointerType, pressure: isPen ? pr : 0, altitude: alt, azimuth: az, speed: ink.speed, raw };
}

/* ---------- 손떨림 보정 + 곡선 보간 (점과 점 사이를 2차 곡선으로) ---------- */
function emitCurve(p, info) {
  if (!ink.ctrl) { ink.ctrl = p; return; }
  const a = ink.prevMid, c = ink.ctrl;
  const b = { x: (c.x + p.x) / 2, y: (c.y + p.y) / 2 };
  const len = Math.hypot(c.x - a.x, c.y - a.y) + Math.hypot(b.x - c.x, b.y - c.y);
  const steps = Math.min(160, Math.max(1, Math.ceil(len / 1.0)));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, u = 1 - t;
    brushMove({ x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y }, info);
  }
  ink.prevMid = b; ink.ctrl = p;
}
/* ---- 획 시작·끝 갈고리 정리 ----
   펜을 대는 순간·떼는 순간 손목이 살짝 튀어 생기는 작은 갈고리를 걸러 냄.
   점 2개(약 8ms)를 잠깐 들고 있다가 그리는데, 그 사이는 '예측 선'이 메워 주므로 늦어 보이지 않음 */
const HOLD_PTS = 3;
const HOOK_ANG = 45;
function hookTrimOn() { return ink.isPen && state.pen.hookTrim !== false && !brushOverride; }
function angBetween(ax, ay, bx, by) {
  const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
  if (la < 1e-6 || lb < 1e-6) return 0;
  return Math.acos(Math.max(-1, Math.min(1, (ax * bx + ay * by) / (la * lb)))) * 180 / Math.PI;
}
function emitTracked(p, info) {
  emitCurve(p, info);
  ink.emitted.push(p); if (ink.emitted.length > 8) ink.emitted.shift();
}
// 시작 갈고리 판단이 끝나면 그때 획을 시작 (펜이 처음 닿은 점이 갈고리면 그 점도 버림)
function startDeferred(cutIdx) {
  const first = cutIdx >= 0 ? ink.q[cutIdx] : { p: ink.startPt, info: ink.startInfo };
  if (cutIdx >= 0) ink.q.splice(0, cutIdx + 1);
  ink.started = true;
  ink.prevMid = first.p; ink.ctrl = null; ink.emitted = [first.p];
  brushBeginStroke(first.p, first.info);
}
function queuePoint(p, info) {
  if (!hookTrimOn()) { emitTracked(p, info); return; }
  ink.q.push({ p, info });
  if (!ink.started) {
    const o = ink.startPt, last = ink.q[ink.q.length - 1].p;
    if (Math.hypot(last.x - o.x, last.y - o.y) < ink.hookLen * 2.5 && ink.q.length < 12) return;
    // 처음 갈고리 길이 안의 점 가운데, 펜이 닿은 곳에서 그 점까지의 방향이 이후 진행 방향과 크게 다르면 거기까지 버림
    let cut = -1;
    for (let i = 0; i < ink.q.length - 1; i++) {
      const a = ink.q[i].p;
      if (Math.hypot(a.x - o.x, a.y - o.y) > ink.hookLen) break;
      if (angBetween(a.x - o.x, a.y - o.y, last.x - a.x, last.y - a.y) > HOOK_ANG) cut = i;
    }
    startDeferred(cut);
  }
  while (ink.q.length > HOLD_PTS) { const it = ink.q.shift(); emitTracked(it.p, it.info); }
}
function inputStart(ev) {
  makeFilters();
  const info = makeInfo(ev, true);
  const pt = info.raw;
  if (ink.fx) { const t = ev.timeStamp || performance.now(); ink.fx.filter(ev.clientX, t); ink.fy.filter(ev.clientY, t); }
  ink.sm = pt; ink.raw = pt; ink.ctrl = null; ink.prevMid = pt; ink.info = info;
  ink.isPen = ev.pointerType === 'pen'; ink.q = []; ink.emitted = [pt]; ink.startPt = pt; ink.started = !hookTrimOn();
  ink.snapped = null; ink.path = [{ x: pt.x, y: pt.y, p: info.pressure }]; ink.travel = 0;
  const rect = inputSurface.getBoundingClientRect();
  ink.cssToCanvas = state.canvasW / rect.width;
  ink.hookLen = 5 * ink.cssToCanvas;
  ink.startInfo = info;
  if (ink.started) brushBeginStroke(pt, info);
}
function inputMove(ev) {
  const info = makeInfo(ev, false);
  const raw = info.raw;
  // 손떨림 보정은 '화면 좌표'에서 함 → 확대해서 그리면 더 세밀하게 그려짐
  if (ink.fx) {
    const t = ev.timeStamp || performance.now();
    ink.sm = screenToCanvas(ink.fx.filter(ev.clientX, t), ink.fy.filter(ev.clientY, t));
  } else ink.sm = raw;
  if (ink.raw) ink.travel += Math.hypot(raw.x - ink.raw.x, raw.y - ink.raw.y);
  ink.raw = raw; ink.info = info;
  if (ink.path.length < 4000) ink.path.push({ x: raw.x, y: raw.y, p: info.pressure });
  if (ink.snapped) return; // 도형으로 바뀐 뒤에는 자유선을 그리지 않음
  queuePoint(ink.sm, info);
}
function inputEnd() {
  if (ink.snapped) return;
  if (hookTrimOn()) {
    if (!ink.started) {
      // 짧게 콕 찍은 점: 갈고리 판단 없이 그대로
      const q = ink.q.slice(); startDeferred(-1); q.forEach(it => emitTracked(it.p, it.info)); ink.q = [];
    } else {
      // 끝 갈고리: 남겨 둔 점들 가운데 앞의 진행 방향과 크게 꺾여 짧게 튄 꼬리를 버림
      const em = ink.emitted, n = em.length;
      const base = em[n - 1], prev = em[Math.max(0, n - 4)];
      const pts = ink.q.map(it => it.p).concat([ink.raw]);
      const end = ink.raw;
      let keep = pts.length;
      if (n >= 2) {
        const mdx = base.x - prev.x, mdy = base.y - prev.y;
        const cand = [base].concat(pts.slice(0, -1));
        for (let i = 0; i < cand.length; i++) {
          const c = cand[i];
          if (Math.hypot(end.x - c.x, end.y - c.y) > ink.hookLen) continue;
          if (angBetween(mdx, mdy, end.x - c.x, end.y - c.y) > HOOK_ANG) { keep = i; break; }
        }
      }
      if (keep < pts.length) {
        for (let i = 0; i < keep; i++) emitTracked(ink.q[i].p, ink.q[i].info);
        ink.q = [];
        if (ink.ctrl) brushMove(ink.ctrl, ink.info);
        return;
      }
      while (ink.q.length) { const it = ink.q.shift(); emitTracked(it.p, it.info); }
    }
  }
  // 보정 때문에 뒤처진 끝부분을 실제 펜 위치까지 이어 줌
  if (ink.raw && ink.info) {
    emitCurve(ink.raw, ink.info);
    if (ink.ctrl) brushMove(ink.ctrl, ink.info);
  }
}

// 그리는 동안 도구 막대를 흐리게 (펜을 떼고 잠시 뒤 다시 또렷하게)
let drawingFadeTimer = null;
function setDrawingUI(on) {
  clearTimeout(drawingFadeTimer);
  if (on) document.body.classList.add('is-drawing');
  else drawingFadeTimer = setTimeout(() => document.body.classList.remove('is-drawing'), 380);
}
function beginStroke(e) {
  useRealTarget();
  const pt = getCanvasPoint(e);
  const b = brushDef();
  if (b.action) {
    // 채우기·스포이트는 누르는 순간 한 번 실행
    if (b.id === 'eyedropper') eyedropAt(pt);
    else {
      const before = drawCtx.getImageData(0, 0, state.canvasW, state.canvasH);
      if (floodFillAt(pt)) { applyAlphaLock(activeLayer(), before, null); recordChange(before, null); }
    }
    return;
  }
  if (!b.erase && !['smudge', 'waterbrush', 'finger', 'blur', 'tint', 'salt'].includes(b.eng)) pushColorHistory(state.color);
  setDrawingUI(true);
  strokePointerId = e.pointerId;
  strokeBackup = snapshotLayer();
  try { inputSurface.setPointerCapture(e.pointerId); } catch (_) {}
  lastPt = pt;
  hideBrushCursor();
  inputStart(e);
  penHold.anchor = null; watchPenHold(e);
}

function cancelStroke() {
  if (strokePointerId === null) return;
  clearPrediction();
  brushCancelStroke();
  if (strokeBackup) {
    drawCtx.save(); drawCtx.globalCompositeOperation = 'copy';
    drawCtx.drawImage(strokeBackup, 0, 0); drawCtx.restore();
  }
  strokePointerId = null; strokeBackup = null; lastPt = null;
  brushOverride = null; clearPenHold();
  setDrawingUI(false);
}

function finishStroke() {
  if (strokePointerId === null) return;
  setDrawingUI(false);
  clearPrediction();
  inputEnd();
  const bounds = brushStrokeBounds();
  brushEndStroke();
  applyDensityCap(activeLayer(), strokeBackup, bounds);
  applyAlphaLock(activeLayer(), strokeBackup, bounds);
  updateSmudgeMap(activeLayer(), strokeBackup, bounds);
  if (strokeBackup) recordChange(strokeBackup, bounds);
  strokePointerId = null; strokeBackup = null; lastPt = null;
  brushOverride = null; clearPenHold();
}

/* ---- 손가락 = 문지르기 ---- */
let lastPenAt = 0;
function palmLike(e) {
  // 넓게 닿은 손바닥, 또는 펜슬을 방금까지 쓰던 중에 닿은 손은 무시
  return (e.width && e.width > 44) || performance.now() - lastPenAt < 350;
}
function beginFingerSmudge(e) {
  const rect = inputSurface.getBoundingClientRect();
  const w = e.width && e.width > 2 ? Math.min(60, e.width) : 22; // 손가락 닿은 폭(브라우저가 알려 줄 때)
  const px = w * (state.canvasW / rect.width);
  const scale = Math.max(0.6, Math.max(state.canvasW, state.canvasH) / 1000);
  FINGER_BRUSH.size = Math.max(4, px * 1.1) / scale;
  brushOverride = FINGER_BRUSH;
  beginStroke(e);
}

/* ---- 펜슬을 멈추고 있으면: 직선·원으로 맞춤 / 처음부터 가만히 누르면 스포이트 ---- */
const penHold = { timer: null, anchor: null, base: null };
function clearPenHold() { clearTimeout(penHold.timer); penHold.timer = null; penHold.anchor = null; }
function watchPenHold(e) {
  if (!ink.isPen || brushOverride || strokePointerId === null) return;
  const a = penHold.anchor;
  if (a && Math.hypot(e.clientX - a.x, e.clientY - a.y) < 3) return; // 아직 멈춰 있음
  penHold.anchor = { x: e.clientX, y: e.clientY };
  clearTimeout(penHold.timer);
  if (ink.snapped) return;
  const travelCss = ink.travel / ink.cssToCanvas;
  if (travelCss < 3 && state.pen.longPick !== false) penHold.timer = setTimeout(longPressPick, 550);
  else if (travelCss > 30 && state.pen.quickShape !== false) penHold.timer = setTimeout(trySnapShape, 600);
}
function longPressPick() {
  if (strokePointerId === null || ink.travel / ink.cssToCanvas >= 3) return;
  const pt = ink.raw;
  cancelStroke();
  const x = Math.round(pt.x), y = Math.round(pt.y);
  if (x < 0 || y < 0 || x >= state.canvasW || y >= state.canvasH) return;
  const d = ctx2d(visibleComposite(), true).getImageData(x, y, 1, 1).data;
  if (d[3] < 8) { showToast('여기에는 칠해진 색이 없습니다.'); return; }
  const hex = rgbToHex([d[0], d[1], d[2]]);
  colorState.slot = 'main';
  setColor(hex, { keepTool: true });
  showToast(`길게 눌러 색을 골랐습니다 ${hex}`, 1400);
}
// 그린 선이 직선·원·타원에 가까우면 반듯한 도형으로 다시 그림
function fitShape(path, end) {
  const pts = path.filter((_, i) => i % Math.max(1, Math.floor(path.length / 400)) === 0);
  if (pts.length < 6) return null;
  const s = pts[0];
  let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  const chord = Math.hypot(end.x - s.x, end.y - s.y);
  // 직선: 시작~끝 직선에서 가장 멀리 벗어난 거리가 작으면
  if (chord > 0) {
    let dmax = 0;
    for (const p of pts) dmax = Math.max(dmax, Math.abs((end.x - s.x) * (s.y - p.y) - (s.x - p.x) * (end.y - s.y)) / chord);
    if (dmax < Math.max(4 * ink.cssToCanvas, chord * 0.06) && chord > L * 0.85) return { type: 'line', a: { x: s.x, y: s.y }, b: { x: end.x, y: end.y } };
  }
  // 원·타원: 거의 닫혀 있고, 중심에서의 (정규화) 거리가 고르면
  if (chord < L * 0.22 && L > 60 * ink.cssToCanvas) {
    let mx = 0, my = 0; pts.forEach(p => { mx += p.x; my += p.y; }); mx /= pts.length; my /= pts.length;
    let sxx = 0, syy = 0, sxy = 0; pts.forEach(p => { const dx = p.x - mx, dy = p.y - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; });
    sxx /= pts.length; syy /= pts.length; sxy /= pts.length;
    const tr = sxx + syy, det = sxx * syy - sxy * sxy, disc = Math.sqrt(Math.max(0, tr * tr / 4 - det));
    const l1 = tr / 2 + disc, l2 = tr / 2 - disc;
    const rot = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    let ra = Math.sqrt(2 * l1), rb = Math.sqrt(2 * Math.max(1e-6, l2));
    const c = Math.cos(-rot), sn = Math.sin(-rot);
    let err = 0;
    pts.forEach(p => { const dx = p.x - mx, dy = p.y - my; const u = dx * c - dy * sn, v = dx * sn + dy * c; err += Math.abs(Math.hypot(u / ra, v / rb) - 1); });
    err /= pts.length;
    if (err < 0.13) {
      if (ra / rb < 1.12) { const r = (ra + rb) / 2; ra = rb = r; return { type: 'circle', cx: mx, cy: my, ra, rb, rot: 0, start: Math.atan2(s.y - my, s.x - mx) }; }
      return { type: 'ellipse', cx: mx, cy: my, ra, rb, rot, start: 0 };
    }
  }
  return null;
}
function shapePoints(sh, k) {
  const out = [];
  if (sh.type === 'line') {
    const b = { x: sh.a.x + (sh.b.x - sh.a.x) * k, y: sh.a.y + (sh.b.y - sh.a.y) * k };
    const n = Math.max(2, Math.ceil(Math.hypot(b.x - sh.a.x, b.y - sh.a.y)));
    for (let i = 0; i <= n; i++) out.push({ x: sh.a.x + (b.x - sh.a.x) * i / n, y: sh.a.y + (b.y - sh.a.y) * i / n });
  } else {
    const ra = sh.ra * k, rb = sh.rb * k, n = Math.max(24, Math.ceil(Math.PI * (ra + rb)));
    const c = Math.cos(sh.rot), s = Math.sin(sh.rot);
    for (let i = 0; i <= n; i++) {
      const t = sh.start + i / n * Math.PI * 2, u = ra * Math.cos(t), v = rb * Math.sin(t);
      out.push({ x: sh.cx + u * c - v * s, y: sh.cy + u * s + v * c });
    }
  }
  return out;
}
function drawSnapped(k) {
  const sh = ink.snapped; if (!sh) return;
  drawCtx.save(); drawCtx.globalCompositeOperation = 'copy'; drawCtx.drawImage(strokeBackup, 0, 0); drawCtx.restore();
  brushCancelStroke();
  const pts = shapePoints(sh.shape, k);
  const info = Object.assign({}, ink.info, { pressure: sh.pressure, speed: 0 });
  brushBeginStroke(pts[0], info);
  for (let i = 1; i < pts.length; i++) brushMove(pts[i], info);
}
function trySnapShape() {
  if (strokePointerId === null || ink.snapped || !ink.raw) return;
  const b = brushDef();
  if (b.action || ['finger', 'smudge', 'waterbrush', 'blur', 'tint', 'salt', 'scatter', 'spatter', 'glitter'].includes(b.eng)) return;
  const shape = fitShape(ink.path, ink.raw);
  if (!shape) return;
  const ps = ink.path.map(p => p.p || 0.5).filter(v => v > 0);
  const pressure = ps.length ? ps.reduce((a, c) => a + c, 0) / ps.length : 0.5;
  const anchor = shape.type === 'line' ? shape.a : { x: shape.cx, y: shape.cy };
  ink.snapped = { shape, pressure, anchor, d0: Math.max(1, Math.hypot(ink.raw.x - anchor.x, ink.raw.y - anchor.y)) };
  ink.q = [];
  clearPrediction();
  drawSnapped(1);
  showToast(shape.type === 'line' ? '직선으로 맞췄습니다 — 떼지 않고 움직이면 길이·방향 조절' : (shape.type === 'circle' ? '원으로 맞췄습니다 — 떼지 않고 움직이면 크기 조절' : '타원으로 맞췄습니다 — 떼지 않고 움직이면 크기 조절'), 1800);
}
// 도형으로 바뀐 뒤 펜을 움직이면: 직선은 끝점을 따라가고, 원은 크기가 바뀜
let snapRaf = 0;
function moveSnapped() {
  const sn = ink.snapped; if (!sn || snapRaf) return;
  snapRaf = requestAnimationFrame(() => {
    snapRaf = 0;
    if (!ink.snapped || strokePointerId === null) return;
    if (sn.shape.type === 'line') { sn.shape.b = { x: ink.raw.x, y: ink.raw.y }; drawSnapped(1); }
    else drawSnapped(Math.hypot(ink.raw.x - sn.anchor.x, ink.raw.y - sn.anchor.y) / sn.d0);
  });
}

function startPinch() {
  const pts = Array.from(touches.values());
  pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
  pinchStartZoom = state.zoom;
  panStartCenter = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
  panStartOffset = { x: state.panX, y: state.panY };
}

/* ---------- 손가락 제스처: 두 손가락 탭 = 실행 취소, 세 손가락 탭 = 다시 실행 ---------- */
const tapGesture = { start: 0, max: 0, moved: false, origin: new Map() };
function gestureDown(e) {
  if (touches.size === 1) { tapGesture.start = performance.now(); tapGesture.max = 1; tapGesture.moved = false; tapGesture.origin = new Map(); }
  tapGesture.max = Math.max(tapGesture.max, touches.size);
  tapGesture.origin.set(e.pointerId, { x: e.clientX, y: e.clientY });
}
function gestureMove(e) {
  const o = tapGesture.origin.get(e.pointerId);
  if (o && Math.hypot(e.clientX - o.x, e.clientY - o.y) > 12) tapGesture.moved = true;
}
function gestureUp() {
  if (touches.size !== 0 || !state.pen.gestures) return;
  const quick = performance.now() - tapGesture.start < 350;
  if (!quick || tapGesture.moved) return;
  if (tapGesture.max === 2) { undo(); showToast('실행 취소 (두 손가락 탭)', 1000); }
  else if (tapGesture.max === 3) { redo(); showToast('다시 실행 (세 손가락 탭)', 1000); }
}

/* ---------- 브러시 커서 (마우스 / 호버 지원 애플 펜슬) ---------- */
const brushCursor = $('brushCursor');
function showBrushCursor(e) {
  if (!state.pen.cursor || brushDef().action) { hideBrushCursor(); return; }
  const rect = inputSurface.getBoundingClientRect();
  if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) { hideBrushCursor(); return; }
  const vp = canvasViewport.getBoundingClientRect();
  const b = brushDef();
  const mul = b.erase ? 1.6 : (b.eng === 'airbrush' || b.eng === 'spray' ? 2 : 1);
  const d = Math.max(4, brushSize() * mul * (rect.width / state.canvasW));
  brushCursor.style.width = brushCursor.style.height = `${d}px`;
  brushCursor.style.transform = `translate(${e.clientX - vp.left - d / 2}px, ${e.clientY - vp.top - d / 2}px)`;
  // 펜슬을 화면 위에 띄우면(호버): 닿기 전에 굵기와 색을 미리 보여 줌
  const hover = e.pointerType === 'pen' && !b.erase;
  if (hover) {
    const [r, g, bl] = hexToRgb(typeof inkColor === 'function' ? inkColor(b) : state.color);
    brushCursor.style.background = `rgba(${r},${g},${bl},${Math.min(0.55, 0.25 + state.brushOpacity * 0.3)})`;
  } else brushCursor.style.background = 'transparent';
  brushCursor.classList.remove('hidden');
}
function hideBrushCursor() { brushCursor.classList.add('hidden'); }

function setPencilOnly(on, silent) {
  state.isPencilOnly = on;
  const smudge = state.pen.fingerRole !== 'pan';
  $('btnPencilOnly').classList.toggle('active-purple', on);
  $('pencilOnlyLabel').textContent = !on ? '손가락: 그리기' : (smudge ? '손가락: 문지르기' : '손가락: 이동');
  if (!silent) showToast(!on ? '손가락과 애플 펜슬 모두 그릴 수 있습니다' : (smudge ? '펜슬로 그리고, 한 손가락으로 문지르기 · 두 손가락으로 확대·이동' : '펜슬로만 그립니다 (한 손가락은 화면 이동)'));
}
// 손가락 버튼: 그리기 → 문지르기 → 이동 → 그리기 …
function cycleFingerMode() {
  if (!state.isPencilOnly) { state.pen.fingerRole = 'smudge'; setPencilOnly(true); }
  else if (state.pen.fingerRole !== 'pan') { state.pen.fingerRole = 'pan'; setPencilOnly(true); }
  else setPencilOnly(false);
  saveSettings(); if (typeof syncPenPanel === 'function') syncPenPanel();
}

canvasViewport.addEventListener('pointerdown', (e) => {
  if (state.isCompareMode) return;
  if (e.target.closest('#brushPalette, #toolboxPanel, #penPanel, #colorPanel, #layerPanel, #exportMenu, #btnZoomIn, #btnZoomOut, #btnZoomReset, #referencePip')) return;

  if (e.pointerType === 'touch') {
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    gestureDown(e);
    if (touches.size === 2) {
      // 두 번째 손가락이 닿으면: 첫 손가락으로 찍힌 획을 지우고 핀치로 전환
      const firstIsTouchStroke = strokePointerId !== null && touches.has(strokePointerId);
      if (firstIsTouchStroke) cancelStroke();
      if (strokePointerId === null) startPinch();
      return;
    }
    if (touches.size > 2) return;
    if (state.isPencilOnly || strokePointerId !== null) {
      // 펜슬로 그리는 중 닿은 손바닥은 무시.
      if (strokePointerId !== null) return;
      // 손가락 = 문지르기: 한 손가락으로 칠한 부분을 문지름 (두 번째 손가락이 닿으면 취소하고 확대·이동)
      if (state.pen.fingerRole !== 'pan' && e.target === inputSurface && !palmLike(e)) { beginFingerSmudge(e); return; }
      if (state.pen.fingerRole === 'pan') { panStartCenter = { x: e.clientX, y: e.clientY }; panStartOffset = { x: state.panX, y: state.panY }; }
      return;
    }
    if (e.target === inputSurface) beginStroke(e);
    return;
  }

  // 펜슬 / 마우스
  if (e.pointerType === 'pen') lastPenAt = performance.now();
  if (e.pointerType === 'pen' && state.pen.autoPencil && !state.isPencilOnly) {
    setPencilOnly(true, true);
    showToast(state.pen.fingerRole !== 'pan' ? '애플 펜슬을 감지했습니다. 이제 한 손가락은 문지르기, 두 손가락은 확대·이동입니다.' : '애플 펜슬을 감지했습니다. 이제 손가락은 화면 이동에 씁니다.', 3400);
  }
  if (e.target !== inputSurface) return;
  if (strokePointerId !== null && touches.has(strokePointerId)) cancelStroke(); // 손가락 획 대신 펜슬 우선
  if (strokePointerId === null) beginStroke(e);
});

canvasViewport.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'pen') lastPenAt = performance.now();
  if (e.pointerId === strokePointerId && lastPt) {
    const events = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of (events.length ? events : [e])) inputMove(ev);
    lastPt = ink.raw;
    if (ink.snapped) moveSnapped(); else drawPrediction(e);
    watchPenHold(e);
    return;
  }
  if (e.pointerType !== 'touch') { if (strokePointerId === null) showBrushCursor(e); return; }
  if (!touches.has(e.pointerId) || strokePointerId !== null) return;
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  gestureMove(e);

  if (touches.size === 2 && pinchStartDist > 0) {
    const pts = Array.from(touches.values());
    const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    const center = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
    if (!tapGesture.moved) return; // 탭인지 확인될 때까지 화면을 흔들지 않음
    state.zoom = Math.min(8.0, Math.max(0.5, pinchStartZoom * (dist / pinchStartDist)));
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
canvasViewport.addEventListener('pointerleave', hideBrushCursor);

function endPointer(e) {
  if (e.pointerType === 'pen') lastPenAt = performance.now();
  if (e.pointerId === strokePointerId) finishStroke();
  if (touches.delete(e.pointerId)) {
    if (touches.size < 2) pinchStartDist = 0;
    if (touches.size === 1 && state.isPencilOnly) {
      const [pt] = touches.values();
      panStartCenter = { x: pt.x, y: pt.y }; panStartOffset = { x: state.panX, y: state.panY };
    } else {
      panStartCenter = null; // 핀치 후 남은 한 손가락은 아무것도 하지 않음
    }
    gestureUp();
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
  const mctx = ctx2d(m);
  paintBackground(mctx, forExport);
  compositeLayers(mctx);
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
      drawingData: (() => { const c = document.createElement('canvas'); c.width = state.canvasW; c.height = state.canvasH; compositeLayers(ctx2d(c)); return c.toDataURL('image/png'); })(),
      layers: serializeLayers(),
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
        }
    if (p.layers && p.layers.length) {
      await restoreLayers(p.layers);
      resetUndo();
    } else if (p.drawingData) {
      // 레이어 기능 이전에 저장한 작품: 한 장짜리 레이어로
      await restoreLayers([{ name: '레이어 1', data: p.drawingData }]);
      resetUndo();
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
  if (state.styleOpt.showPreview) {
    const pv = photoPreviews.get(`${state.engineMode}|${style.id}`);
    if (pv) return pv;
  }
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
    if (el && !(state.styleOpt.showPreview && photoPreviews.has(`${state.engineMode}|${s.id}`))) { el.src = thumbCache.get(s.id); el.style.opacity = '1'; }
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
    btn.onclick = () => { state.selectedCategory = cat; renderCategories(); renderStyleGrid(); if (state.styleOpt.showPreview) buildPhotoPreviews(); };
    wrap.appendChild(btn);
  });
}

function visibleStyles() {
  const all = [CUSTOM_STYLE, ...STYLES];
  if (state.selectedCategory === '전체') return all;
  if (state.selectedCategory === '★ 즐겨찾기') return state.styleOpt.favs.map(id => all.find(x => x.id === id)).filter(Boolean);
  if (state.selectedCategory === '최근 사용') return state.styleOpt.recents.map(id => all.find(x => x.id === id)).filter(Boolean);
  return all.filter(s => s.category === state.selectedCategory);
}

function renderStyleGrid() {
  const grid = $('styleGrid');
  grid.innerHTML = '';
  const list = visibleStyles();
  if (!list.length) {
    grid.innerHTML = `<div class="col-span-2 py-10 text-center text-xs text-gray-400">${state.selectedCategory === '★ 즐겨찾기' ? '카드 오른쪽 위의 ☆를 누르면 여기에 모입니다.' : '화풍을 입히면 여기에 쌓입니다.'}</div>`;
    return;
  }
  list.forEach(s => {
    const isSel = state.selectedStyle.id === s.id;
    const isCustom = s.id === 'custom';
    const disabled = isCustom && state.engineMode === 'filter';
    const thumb = getStyleThumb(s);
    const card = document.createElement('button');
    card.className = `relative text-left p-2 rounded-xl bg-white border-2 transition shadow-sm active:scale-[0.97] ${isSel ? 'border-blue-600 ring-2 ring-blue-100' : 'border-transparent hover:border-gray-200'} ${disabled ? 'opacity-40' : ''}`;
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
    // 즐겨찾기 별
    const fav = state.styleOpt.favs.includes(s.id);
    const star = document.createElement('span');
    star.className = `absolute top-3 right-3 w-6 h-6 rounded-full flex items-center justify-center text-sm ${fav ? 'bg-yellow-400 text-white' : 'bg-black/35 text-white'}`;
    star.textContent = fav ? '★' : '☆';
    star.title = fav ? '즐겨찾기 빼기' : '즐겨찾기';
    star.onclick = (e) => {
      e.stopPropagation();
      const f = state.styleOpt.favs;
      state.styleOpt.favs = f.includes(s.id) ? f.filter(x => x !== s.id) : [...f, s.id];
      saveSettings(); renderStyleGrid();
    };
    card.appendChild(star);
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
  $('aiOptions').classList.toggle('hidden', mode !== 'ai');
  $('engineHint').textContent = mode === 'ai'
    ? '기기 안에서 AI가 사진을 다시 그립니다. 처음 한 번 모델(약 12MB)을 불러옵니다.'
    : '필터로 즉시 바꿉니다. 빠르지만 그림을 새로 그리지는 않습니다.';
  if (mode === 'filter' && state.selectedStyle.id === 'custom') selectStyle(STYLES[8]);
  else renderStyleGrid();
  if (state.styleOpt.showPreview) buildPhotoPreviews();
}

function syncAIOptions() {
  document.querySelectorAll('#qualitySeg button').forEach(x => x.classList.toggle('on', Number(x.dataset.q) === state.aiMaxSide));
  document.querySelectorAll('#brushScaleSeg button').forEach(x => x.classList.toggle('on', Number(x.dataset.s) === state.ai.brushScale));
  $('aiDetail').value = state.ai.detail; $('aiDetailVal').textContent = `${state.ai.detail}%`;
  $('aiColorKeep').checked = state.ai.colorKeep;
}
// AI 옵션이 바뀌면 미리보기는 다시 만들어야 함
function aiOptionChanged() {
  saveSettings();
  for (const k of [...photoPreviews.keys()]) if (k.startsWith('ai|')) photoPreviews.delete(k);
  if (state.styleOpt.showPreview && state.engineMode === 'ai') { renderStyleGrid(); buildPhotoPreviews(); }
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
    colorState.slot = 'main';
    setColor(hex, { srgb: true });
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

/* 화풍을 입힐 대상: 사진 / 사진+내 그림 / 내 그림만 (그린 것까지 화풍으로 '완성') */
function getStyleSource() {
  const t = state.styleOpt.target;
  if (t === 'photo' || !state.layers || !state.layers.length) return state.originalCanvas;
  const c = document.createElement('canvas'); c.width = state.canvasW; c.height = state.canvasH;
  const ctx = getCtx(c);
  if (t === 'photo+draw') ctx.drawImage(state.originalCanvas, 0, 0);
  else { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height); }
  // 이전 화풍 결과 레이어는 빼고 (화풍 위에 화풍이 겹치지 않게)
  for (const L of state.layers) {
    if (!L.visible || L.opacity <= 0 || L.isStyle) continue;
    ctx.save(); ctx.globalAlpha = L.opacity; ctx.globalCompositeOperation = L.blend === 'normal' ? 'source-over' : L.blend;
    ctx.drawImage(L.canvas, 0, 0); ctx.restore();
  }
  return c;
}

// 결과를 배경(사진 자리)에 넣거나, 새 레이어로 넣음
function commitStyleResult(result, style, reapply) {
  const toLayer = state.styleOpt.toLayer || state.styleOpt.target !== 'photo';
  if (!toLayer) {
    const tctx = getCtx(state.transformedCanvas);
    tctx.clearRect(0, 0, state.canvasW, state.canvasH);
    tctx.drawImage(result, 0, 0);
    state.hasTransformed = true;
    state.lastApply = { styleId: style.id, kind: 'bg' };
    if (state.isOutlineMode) regenerateOutline(); else renderBackground();
    updateCompareUI();
    return;
  }
  const prevActive = activeLayer();
  let L = reapply && state.lastApply && state.lastApply.layer && state.layers.includes(state.lastApply.layer) ? state.lastApply.layer : null;
  if (L) {
    // 같은 결과 레이어를 새 강도로 덮어쓰기 (실행 취소 가능)
    setActiveLayer(state.layers.indexOf(L));
    const before = L.ctx.getImageData(0, 0, state.canvasW, state.canvasH);
    L.ctx.clearRect(0, 0, state.canvasW, state.canvasH);
    L.ctx.drawImage(result, 0, 0);
    recordChange(before, null);
  } else {
    if (state.layers.length >= layerMax()) { showToast(`레이어가 가득 찼습니다(${layerMax()}장). 레이어를 하나 지운 뒤 다시 시도하세요.`, 3500); return; }
    L = makeLayer(`🎨 ${style.name}`);
    L.isStyle = true;
    L.ctx.drawImage(result, 0, 0);
    L.smap = makeSmudgeMap(0.6); // AI 화풍 결과는 물감처럼 적당히 번지게
    // 사진만 바꾼 결과는 맨 아래(내 그림 밑), 그림까지 바꾼 결과는 맨 위
    const idx = state.styleOpt.target === 'photo' ? 0 : state.layers.length;
    insertLayerAt(L, idx);
    pushStructUndo({ kind: 'add', layer: L, index: idx });
  }
  // 그리던 레이어로 다시 돌아감
  if (prevActive && state.layers.includes(prevActive)) setActiveLayer(state.layers.indexOf(prevActive));
  state.lastApply = { styleId: style.id, kind: 'layer', layer: L };
  scheduleLayerThumbs();
}

/* 적용 기록: 최근 6개 결과를 다시 불러올 수 있음 */
function pushStyleHistory(result, style) {
  const t = document.createElement('canvas'); t.width = 96; t.height = 72;
  const tctx = t.getContext('2d'); tctx.imageSmoothingQuality = 'high';
  const r = Math.max(96 / result.width, 72 / result.height);
  tctx.drawImage(result, (96 - result.width * r) / 2, (72 - result.height * r) / 2, result.width * r, result.height * r);
  const entry = { thumb: t.toDataURL('image/jpeg', 0.8), styleId: style.id, name: style.name, target: state.styleOpt.target, w: result.width, h: result.height, blob: null };
  result.toBlob(bl => { entry.blob = bl; }, 'image/jpeg', 0.92);
  state.styleHistory = [entry, ...state.styleHistory].slice(0, 6);
  renderStyleHistory();
}
function renderStyleHistory() {
  const wrap = $('styleHistory');
  if (!wrap) return;
  wrap.parentElement.classList.toggle('hidden', !state.styleHistory.length);
  wrap.innerHTML = '';
  state.styleHistory.forEach(h => {
    const b = document.createElement('button');
    b.className = 'shrink-0 rounded-lg overflow-hidden border border-black/10 relative';
    b.title = `${h.name} 다시 넣기`;
    b.innerHTML = `<img src="${h.thumb}" style="width:56px;height:42px;object-fit:cover;display:block" /><span class="absolute bottom-0 inset-x-0 bg-black/55 text-white text-[9px] truncate px-0.5">${escapeHtml(h.name)}</span>`;
    b.onclick = async () => {
      if (!h.blob || h.w !== state.canvasW || h.h !== state.canvasH) { showToast('이 기록은 지금 사진과 크기가 달라 불러올 수 없습니다.'); return; }
      const bmp = await createImageBitmap(h.blob);
      const c = document.createElement('canvas'); c.width = h.w; c.height = h.h;
      c.getContext('2d').drawImage(bmp, 0, 0);
      const style = [CUSTOM_STYLE, ...STYLES].find(x => x.id === h.styleId) || state.selectedStyle;
      commitStyleResult(c, style, false);
      showToast(`'${h.name}' 결과를 다시 넣었습니다.`);
    };
    wrap.appendChild(b);
  });
}

async function applySelectedStyle(opts = {}) {
  if (isApplying) return;
  const style = state.selectedStyle;
  if (style.id === 'custom' && !state.customStyleCanvas) { $('styleInput').click(); return; }
  isApplying = true;
  const overlay = $('processingOverlay');
  overlay.classList.remove('hidden');
  try {
    let result;
    const src = getStyleSource();
    if (state.engineMode === 'ai') {
      if (!(AI.sp && AI.tr)) {
        setProgress('AI 모델 불러오는 중...', 0.02);
        await ensureAI(f => setProgress('AI 모델 불러오는 중...', 0.02 + f * 0.6));
      }
      setProgress(`'${style.name}' 화풍으로 그리는 중...`, 0.7);
      await nextFrame();
      const t0 = performance.now();
      result = await aiStylize(src, style, state.strength / 100, state.aiMaxSide);
      console.log(`AI 변환 ${Math.round(performance.now() - t0)}ms (${tf.getBackend()})`);
    } else {
      setProgress(`'${style.name}' 필터 적용 중...`, 0.5);
      await nextFrame();
      result = runStyleAlgorithm(src, style, state.strength / 100);
    }
    setProgress('완료', 1);
    commitStyleResult(result, style, !!opts.reapply);
    if (!opts.reapply) pushStyleHistory(result, style);
    state.styleOpt.recents = [style.id, ...state.styleOpt.recents.filter(x => x !== style.id)].slice(0, 10);
    saveSettings();
    if (state.selectedCategory === '최근 사용') renderStyleGrid();
    const where = state.lastApply && state.lastApply.kind === 'layer' ? ' (새 레이어)' : '';
    showToast(opts.reapply ? `강도 ${state.strength}%로 다시 입혔습니다.` : `'${style.name}' 화풍을 입혔습니다${where}.`);
  } catch (err) {
    console.error(err);
    showToast(`변환하지 못했습니다: ${err.message || err}`, 5000);
  } finally {
    setTimeout(() => overlay.classList.add('hidden'), 160);
    isApplying = false;
  }
}

/* 화풍 패널 세부 설정 */
function syncStyleOptions() {
  const o = state.styleOpt;
  document.querySelectorAll('#styleTargetSeg button').forEach(b => b.classList.toggle('on', b.dataset.t === o.target));
  const forced = o.target !== 'photo';
  $('styleToLayer').checked = forced || o.toLayer;
  $('styleToLayer').disabled = forced;
  $('styleToLayerHint').textContent = forced ? '그린 것까지 바꾸면 항상 새 레이어로 들어갑니다' : '원본 배경은 그대로 두고 지우개로 일부만 지울 수 있음';
  $('styleAutoReapply').checked = o.autoReapply;
  $('styleDetails').classList.toggle('hidden', !o.detailsOpen);
  $('btnStyleDetails').textContent = o.detailsOpen ? '세부 설정 ▴' : '세부 설정 ▾';
}
function initStyleOptions() {
  document.querySelectorAll('#styleTargetSeg button').forEach(b => {
    b.onclick = () => {
      state.styleOpt.target = b.dataset.t; state.lastApply = null;
      saveSettings(); syncStyleOptions();
      clearPhotoPreviews();
      if (state.styleOpt.showPreview) { renderStyleGrid(); buildPhotoPreviews(); }
      const msg = { photo: '사진에만 화풍을 입힙니다.', 'photo+draw': '사진과 내가 그린 것을 합쳐서 화풍을 입힙니다.', draw: '흰 종이 위 내 그림에만 화풍을 입힙니다.' };
      showToast(msg[b.dataset.t]);
    };
  });
  $('styleToLayer').onchange = (e) => { state.styleOpt.toLayer = e.target.checked; state.lastApply = null; saveSettings(); };
  $('styleAutoReapply').onchange = (e) => { state.styleOpt.autoReapply = e.target.checked; saveSettings(); };
  $('btnStyleDetails').onclick = () => { state.styleOpt.detailsOpen = !state.styleOpt.detailsOpen; saveSettings(); syncStyleOptions(); };
  syncStyleOptions();
  renderStyleHistory();
}

/* =========================================================================
   14-1. 설정 저장 · 펜 설정 패널
   ========================================================================= */
const PEN_DEFAULTS = { sensitivity: 50, stabilize: 15, minWidth: 8, resolution: 2400, tilt: true, taper: true, autoPencil: true, gestures: true, cursor: true, graphite: true, leadWear: true, layerMix: true, fingerRole: 'smudge', smudgeStrength: 60, toolCurves: true, quickShape: true, hookTrim: true, longPick: true };
function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem('aas-settings') || '{}');
    if (saved.pen) Object.assign(state.pen, saved.pen);
    if (saved.ai) Object.assign(state.ai, saved.ai);
    if (saved.aiMaxSide) state.aiMaxSide = saved.aiMaxSide;
    if (saved.toolSizes) state.toolSizes = saved.toolSizes;
    if (saved.toolOpacity) state.toolOpacity = saved.toolOpacity;
    if (saved.catLast) state.catLast = saved.catLast;
    if (saved.styleOpt) Object.assign(state.styleOpt, saved.styleOpt);
    state.wideGamut = !!saved.wideGamut;
  } catch (_) { /* 저장소를 못 쓰는 환경이면 기본값 */ }
}
function saveSettings() {
  try { localStorage.setItem('aas-settings', JSON.stringify({ pen: state.pen, ai: state.ai, aiMaxSide: state.aiMaxSide, toolSizes: state.toolSizes, toolOpacity: state.toolOpacity, catLast: state.catLast, styleOpt: state.styleOpt, wideGamut: !!state.wideGamut })); } catch (_) {}
}

function drawPenCurve(markIn) {
  const c = $('penCurve'), ctx = c.getContext('2d');
  const W = c.width, H = c.height, pad = 10;
  ctx.clearRect(0, 0, W, H);
  ctx.strokeStyle = '#e5e5ea'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(pad, H - pad); ctx.lineTo(W - pad, pad); ctx.stroke();
  ctx.strokeStyle = '#007aff'; ctx.lineWidth = 4;
  ctx.beginPath();
  for (let i = 0; i <= 40; i++) {
    const x = i / 40, y = pressureCurve(x);
    const px = pad + x * (W - 2 * pad), py = H - pad - y * (H - 2 * pad);
    i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  }
  ctx.stroke();
  if (typeof markIn === 'number') {
    const y = pressureCurve(markIn);
    ctx.fillStyle = '#ff3b30';
    ctx.beginPath(); ctx.arc(pad + markIn * (W - 2 * pad), H - pad - y * (H - 2 * pad), 7, 0, Math.PI * 2); ctx.fill();
  }
}

function syncPenPanel() {
  const p = state.pen;
  $('penSens').value = p.sensitivity; $('penSensVal').textContent = p.sensitivity;
  $('penStab').value = p.stabilize; $('penStabVal').textContent = p.stabilize;
  $('penMin').value = p.minWidth ?? 8; $('penMinVal').textContent = `${p.minWidth ?? 8}%`;
  document.querySelectorAll('#penResSeg button').forEach(b => b.classList.toggle('on', Number(b.dataset.r) === p.resolution));
  $('penResInfo').textContent = `지금 ${state.canvasW}×${state.canvasH} · 레이어 최대 ${layerMax()}장`;
  $('penTilt').checked = p.tilt; $('penTaper').checked = p.taper; $('penAuto').checked = p.autoPencil;
  $('penGestures').checked = p.gestures; $('penCursor').checked = p.cursor;
  $('penSmudge').value = p.smudgeStrength ?? 60; $('penSmudgeVal').textContent = p.smudgeStrength ?? 60;
  document.querySelectorAll('#fingerRoleSeg button').forEach(b => b.classList.toggle('on', b.dataset.role === (p.fingerRole || 'smudge')));
  $('penQuick').checked = p.quickShape !== false; $('penLongPick').checked = p.longPick !== false; $('penHook').checked = p.hookTrim !== false; $('penToolCurve').checked = p.toolCurves !== false;
  $('penGraphite').checked = p.graphite !== false; $('penWear').checked = p.leadWear !== false; $('penLayerMix').checked = p.layerMix !== false;
  drawPenCurve();
}

async function changeResolution(res) {
  if (res === state.pen.resolution) return;
  // 그린 것이 있는지: 레이어를 작게 줄여 그려 보고 칠해진 픽셀이 있는지 확인
  const probe = document.createElement('canvas'); probe.width = 96; probe.height = 72;
  const pctx = probe.getContext('2d', { willReadFrequently: true });
  state.layers.forEach(L => pctx.drawImage(L.canvas, 0, 0, 96, 72));
  const pd = pctx.getImageData(0, 0, 96, 72).data;
  let hasDrawing = false;
  for (let i = 3; i < pd.length; i += 4) if (pd[i] > 0) { hasDrawing = true; break; }
  if (res > state.pen.resolution && state.layers.length > (res >= 3200 ? 4 : res >= 2400 ? 6 : 8)) {
    showToast(`최고 해상도에서는 레이어를 ${res >= 3200 ? 4 : 6}장까지 쓸 수 있습니다. 레이어를 줄인 뒤 바꿔 주세요.`, 3500); return;
  }
  if (hasDrawing && !(await askConfirm('캔버스 해상도 바꾸기', `${res}px로 다시 엽니다. 지금 그린 선은 새 해상도로 옮겨지며(늘리면 살짝 부드러워짐), 실행 취소 기록과 화풍 결과는 초기화됩니다.`, '바꾸기'))) { syncPenPanel(); return; }
  const saved = serializeLayers();
  state.pen.resolution = res; saveSettings();
  if (state.sourceImage) loadSourceCanvas(state.sourceImage, true);
  await restoreLayers(saved);
  resetUndo();
  syncPenPanel();
  showToast(`캔버스 해상도를 ${state.canvasW}×${state.canvasH}로 바꿨습니다.`);
}

/* ---- 화면 테마: 자동(기기 설정) / 밝게 / 어둡게 ---- */
const THEME_ICONS = {
  auto: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>',
  light: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  dark: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'
};
const THEME_NAMES = { auto: '자동 (기기 설정 따라감)', light: '밝게', dark: '어둡게' };
function getTheme() { try { return localStorage.getItem('aas-theme') || 'auto'; } catch (_) { return 'auto'; } }
function applyTheme() {
  const t = getTheme();
  const dark = t === 'dark' || (t === 'auto' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#121317' : '#eef0f5');
  const ic = $('themeIcon'); if (ic) ic.innerHTML = THEME_ICONS[t];
  const btn = $('btnTheme'); if (btn) btn.title = `화면 테마: ${THEME_NAMES[t]} — 누를 때마다 바뀜`;
}
function initTheme() {
  applyTheme();
  if (window.matchMedia) { const mq = matchMedia('(prefers-color-scheme: dark)'); (mq.addEventListener ? mq.addEventListener('change', applyTheme) : mq.addListener(applyTheme)); }
  const btn = $('btnTheme');
  if (btn) btn.onclick = () => {
    const order = ['auto', 'light', 'dark'];
    const next = order[(order.indexOf(getTheme()) + 1) % 3];
    try { localStorage.setItem('aas-theme', next); } catch (_) {}
    applyTheme();
    showToast(`화면 테마: ${THEME_NAMES[next]}`);
  };
}
initTheme();

function initPenPanel() {
  $('btnPenSettings').onclick = () => {
    $('penPanel').classList.toggle('hidden');
    if (!$('penPanel').classList.contains('hidden')) { ['toolboxPanel', 'colorPanel', 'layerPanel'].forEach(id => $(id).classList.add('hidden')); renderCategoryBar(); }
    syncPenPanel();
  };
  $('closePenPanel').onclick = () => $('penPanel').classList.add('hidden');
  $('penSens').oninput = (e) => { state.pen.sensitivity = Number(e.target.value); $('penSensVal').textContent = e.target.value; drawPenCurve(); saveSettings(); renderToolbox(); };
  $('penStab').oninput = (e) => { state.pen.stabilize = Number(e.target.value); $('penStabVal').textContent = e.target.value; saveSettings(); };
  $('penMin').oninput = (e) => { state.pen.minWidth = Number(e.target.value); $('penMinVal').textContent = `${e.target.value}%`; saveSettings(); };
  document.querySelectorAll('#penResSeg button').forEach(b => { b.onclick = () => changeResolution(Number(b.dataset.r)); });
  [['penTilt', 'tilt'], ['penTaper', 'taper'], ['penAuto', 'autoPencil'], ['penGestures', 'gestures'], ['penCursor', 'cursor'], ['penGraphite', 'graphite'], ['penWear', 'leadWear'], ['penLayerMix', 'layerMix'], ['penQuick', 'quickShape'], ['penLongPick', 'longPick'], ['penHook', 'hookTrim'], ['penToolCurve', 'toolCurves']].forEach(([id, key]) => {
    $(id).onchange = (e) => { state.pen[key] = e.target.checked; saveSettings(); if (key === 'graphite' || key === 'leadWear') renderToolbox(); if (key === 'cursor' && !e.target.checked) hideBrushCursor(); };
  });
  $('penSmudge').oninput = (e) => { state.pen.smudgeStrength = +e.target.value; $('penSmudgeVal').textContent = e.target.value; saveSettings(); };
  document.querySelectorAll('#fingerRoleSeg button').forEach(b => b.onclick = () => {
    state.pen.fingerRole = b.dataset.role; saveSettings(); syncPenPanel();
    if (state.isPencilOnly) setPencilOnly(true, true);
  });
  $('penReset').onclick = () => { Object.assign(state.pen, PEN_DEFAULTS); saveSettings(); syncPenPanel(); showToast('펜 설정을 기본값으로 되돌렸습니다.'); };

  // 필압 테스트 칸: 실제 펜슬 값과 감도 적용 후 값을 보여 줌
  const pad = $('penTestPad'), pctx = pad.getContext('2d');
  let testing = false, last = null;
  const pos = (e) => { const r = pad.getBoundingClientRect(); return { x: (e.clientX - r.left) * pad.width / r.width, y: (e.clientY - r.top) * pad.height / r.height }; };
  pad.addEventListener('pointerdown', (e) => { testing = true; last = pos(e); pctx.clearRect(0, 0, pad.width, pad.height); try { pad.setPointerCapture(e.pointerId); } catch (_) {} e.stopPropagation(); });
  pad.addEventListener('pointermove', (e) => {
    if (!testing) return;
    const p = pos(e);
    const raw = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5;
    const out = e.pointerType === 'pen' ? pressureCurve(raw) : 0.5;
    const { alt } = penAngles(e);
    pctx.strokeStyle = '#1c1c1e'; pctx.lineCap = 'round'; pctx.lineWidth = 1 + out * 16;
    pctx.beginPath(); pctx.moveTo(last.x, last.y); pctx.lineTo(p.x, p.y); pctx.stroke();
    last = p;
    drawPenCurve(raw);
    $('penTestInfo').textContent = e.pointerType === 'pen'
      ? `펜슬 필압 ${raw.toFixed(2)} → 적용 ${out.toFixed(2)} · 기울기 ${Math.round(90 - alt * 180 / Math.PI)}°`
      : '손가락·마우스는 필압이 없어 중간값(0.5)으로 그립니다.';
  });
  const stop = () => { testing = false; };
  pad.addEventListener('pointerup', stop); pad.addEventListener('pointercancel', stop);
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
    for (const k of [...photoPreviews.keys()]) if (k.endsWith('|custom')) photoPreviews.delete(k);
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

$('btnUndo').onclick = undo;
$('btnRedo').onclick = redo;
$('btnClearDraw').onclick = () => {
  const before = drawCtx.getImageData(0, 0, state.canvasW, state.canvasH);
  drawCtx.clearRect(0, 0, state.canvasW, state.canvasH);
  recordChange(before, null);
  showToast(`'${activeLayer().name}'에 그린 것을 지웠습니다. 실행 취소로 되돌릴 수 있습니다.`);
  return;
  showToast('그린 선을 모두 지웠습니다. 실행 취소로 되돌릴 수 있습니다.');
};

$('btnPencilOnly').onclick = cycleFingerMode;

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
    syncAIOptions(); saveSettings();
    if (state.aiMaxSide >= 1024) showToast('최고 해상도는 최신 iPad에서 권장합니다. 오래된 기기에서는 느리거나 실패할 수 있습니다.', 3500);
  };
});
document.querySelectorAll('#brushScaleSeg button').forEach(b => {
  b.onclick = () => { state.ai.brushScale = Number(b.dataset.s); syncAIOptions(); aiOptionChanged(); };
});
$('aiDetail').oninput = (e) => { state.ai.detail = Number(e.target.value); $('aiDetailVal').textContent = `${e.target.value}%`; };
$('aiDetail').onchange = aiOptionChanged;
$('aiColorKeep').onchange = (e) => { state.ai.colorKeep = e.target.checked; aiOptionChanged(); };
$('btnPreviewStyles').onclick = () => {
  const needModel = state.engineMode === 'ai' && !(AI.sp && AI.tr);
  if (state.styleOpt.showPreview && !needModel) {
    state.styleOpt.showPreview = false; previewJob++;
    saveSettings(); renderStyleGrid(); updatePreviewButton();
    return;
  }
  state.styleOpt.showPreview = true; saveSettings();
  renderStyleGrid(); buildPhotoPreviews(true);
};
$('strengthSlider').onchange = () => {
  const la = state.lastApply;
  if (state.styleOpt.autoReapply && la && la.styleId === state.selectedStyle.id) applySelectedStyle({ reapply: true });
};
$('strengthSlider').oninput = (e) => {
  state.strength = Number(e.target.value);
  $('strengthVal').textContent = `${state.strength}%`;
};
$('btnApplyStyle').onclick = applySelectedStyle;
$('btnRestoreOriginal').onclick = () => {
  state.hasTransformed = false;
  if (state.lastApply && state.lastApply.kind === 'bg') state.lastApply = null;
  state.isCompareMode = false;
  updateCompareUI();
  if (state.isOutlineMode) regenerateOutline(); else renderBackground();
  showToast('원본 사진으로 되돌렸습니다.');
};

$('closeToolbox').onclick = closeToolbox;

// 굵기 슬라이더는 0~1000 → 0.3~100 지수 눈금: 가는 쪽을 넓게 써서 0.3·0.5·1px도 고르기 쉽게
const SIZE_MIN = 0.3, SIZE_MAX = 100;
function sliderToSize(v) { return Math.round(SIZE_MIN * Math.pow(SIZE_MAX / SIZE_MIN, v / 1000) * 10) / 10; }
function sizeToSlider(s) { return Math.round(1000 * Math.log(Math.max(SIZE_MIN, s) / SIZE_MIN) / Math.log(SIZE_MAX / SIZE_MIN)); }
function fmtSize(s) { return s < 10 ? s.toFixed(1) : String(Math.round(s)); }
$('brushSize').oninput = (e) => { const sz = sliderToSize(Number(e.target.value)); state.toolSizes[state.tool] = sz; $('brushSizeVal').textContent = fmtSize(sz); };
$('brushSize').onchange = () => saveSettings();
$('brushOpacity').oninput = (e) => { state.brushOpacity = Number(e.target.value) / 100; state.toolOpacity[state.tool] = state.brushOpacity; };
$('brushOpacity').onchange = () => saveSettings();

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
$('cancelRename').onclick = () => { renamingLayer = null; namingBrush = false; $('renameModal').querySelector('h3').textContent = '작품 이름 변경'; $('renameModal').classList.add('hidden'); };
$('confirmRename').onclick = async () => {
  const newName = $('renameInput').value.trim();
  if (namingBrush) {
    namingBrush = false;
    $('renameModal').classList.add('hidden');
    $('renameModal').querySelector('h3').textContent = '작품 이름 변경';
    createCustomBrush(newName, pendingBrushKeepColor);
    return;
  }
  if (renamingLayer) {
    if (newName) renamingLayer.name = newName;
    renamingLayer = null;
    $('renameModal').classList.add('hidden');
    $('renameModal').querySelector('h3').textContent = '작품 이름 변경';
    renderLayerPanel();
    return;
  }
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

window.addEventListener('resize', fitCanvasStage);

// 오프라인 캐시 (https 또는 localhost에서만 동작)
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(err => console.warn('서비스 워커 등록 실패', err)));
}

window.addEventListener('load', () => {
  loadSettings();
  loadCustomBrushes();
  initPenPanel();
  syncAIOptions();
  initStyleOptions();
  initSwatches();
  initColorSystem();
  initLayerPanel();
  initExport();
  selectBrushTool('pencil_hb');
  renderCategories();
  selectStyle(STYLES[8]);
  setEngineMode('ai');
  loadSourceCanvas(generateSampleImage('landscape', 800, 600), true);
  buildThumbsLazily();
  reopenAfterGamutSwitch();
});
