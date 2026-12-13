/* 붓·미술 도구 엔진
   - 도구마다 질감을 따로 구현: 종이 결(연필·크레파스·파스텔·목탄), 펜촉 각도(만년필),
     필압·속도(붓펜), 물감 섞임(유화·나이프), 번지는 물감층(수채·마커·형광펜) 등
   - app.js의 state, drawCtx, drawCanvas, bgCanvas, pushUndoSnapshot 등을 사용합니다 */
'use strict';

/* 도구 종류 (도구함 윗줄 버튼) */
// 도구 종류 선 아이콘 (이모지 대신 — 기기마다 모양이 달라지지 않게)
const CAT_ICONS = {
  pencil: '<path d="M4 20l1.2-4.6L15.8 4.8a2.2 2.2 0 0 1 3.1 3.1L8.3 18.5 4 20z"/><path d="M14 6.6l3.1 3.1"/><path d="M5.2 15.4l3.1 3.1"/>',
  cpencil: '<path d="M4 20l1.2-4.6L15.8 4.8a2.2 2.2 0 0 1 3.1 3.1L8.3 18.5 4 20z"/><path d="M4 20l1.2-4.6 3.1 3.1z" fill="currentColor"/><path d="M14 6.6l3.1 3.1"/>',
  pastel: '<rect x="8.5" y="2.5" width="7" height="14" rx="2" transform="rotate(30 12 9.5)"/><path d="M4 20.5c3-1 6-1 9 0s5 1 7 0"/>',
  pen: '<path d="M12 2.5l5.5 8.5L12 21.5 6.5 11 12 2.5z"/><path d="M12 11v4.5"/><circle cx="12" cy="10" r="1.2" fill="currentColor"/>',
  marker: '<path d="M14.5 3.5l6 6-9 9-4.5 1.5-3-3 1.5-4.5 9-9z"/><path d="M5 16.5l2.5 2.5"/><path d="M12 6l6 6"/>',
  water: '<path d="M12 3c3.2 4.2 6 7.2 6 11a6 6 0 0 1-12 0c0-3.8 2.8-6.8 6-11z"/><path d="M9 14.5a3 3 0 0 0 3 3"/>',
  oil: '<path d="M19.5 3.5l-7 8"/><path d="M12.5 11.5l1.5 1.5-3 3-1.5-1.5z"/><path d="M9.5 14.5c-2 0-4.5 1.5-5 5.5 4-.5 5.5-3 5.5-5"/>',
  acrylic: '<path d="M12 3a9 9 0 1 0 0 18c1.4 0 1.9-.9 1.9-1.8 0-1-.9-1.4-.9-2.4 0-.9.8-1.5 1.8-1.5h2a4.2 4.2 0 0 0 4.2-4.2C21 6.7 17 3 12 3z"/><circle cx="7.5" cy="11" r="1.2" fill="currentColor"/><circle cx="10" cy="7" r="1.2" fill="currentColor"/><circle cx="14.5" cy="7" r="1.2" fill="currentColor"/>',
  ink: '<path d="M12 2.5v8"/><path d="M9.3 10.5h5.4l-.6 4.5-2.1 6.5-2.1-6.5z"/><path d="M5 21.5h3"/>',
  nature: '<path d="M5 19.5C5 10.5 10.5 4.5 20 4.5c0 9.5-6 15-15 15z"/><path d="M5 19.5l9-9"/>',
  special: '<path d="M11 3l1.9 5.1L18 10l-5.1 1.9L11 17l-1.9-5.1L4 10l5.1-1.9z"/><path d="M18.5 14.5v5M16 17h5"/>',
  erase: '<path d="M8.5 20.5L3.5 15.5a1.5 1.5 0 0 1 0-2.1l9.9-9.9a1.5 1.5 0 0 1 2.1 0l5 5a1.5 1.5 0 0 1 0 2.1L11 20.5z"/><path d="M9 9.9l5.1 5.1"/><path d="M11 20.5h9.5"/>'
};
function catIcon(id, cls = '') { return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${CAT_ICONS[id] || ''}</svg>`; }
const TOOL_CATS = [
  { id: 'pencil', name: '연필', icon: '✏️' },
  { id: 'cpencil', name: '색연필', icon: '🖍️' },
  { id: 'pastel', name: '파스텔·목탄', icon: '🟫' },
  { id: 'pen', name: '펜·잉크', icon: '🖋️' },
  { id: 'marker', name: '마커', icon: '🖊️' },
  { id: 'water', name: '수채', icon: '💧' },
  { id: 'oil', name: '유화', icon: '🖌️' },
  { id: 'acrylic', name: '아크릴·과슈', icon: '🎨' },
  { id: 'ink', name: '동양화', icon: '🎋' },
  { id: 'nature', name: '자연 무늬', icon: '🌿' },
  { id: 'special', name: '특수', icon: '✨' },
  { id: 'erase', name: '지우개', icon: '🧽' }
];

/* 각 도구:
   eng: 그리는 방식(엔진) / o: 엔진 세부값 — 같은 엔진이라도 값만 바꿔 다른 재료처럼
   size: 기본 굵기, alpha: 기본 진하기, tooth: 종이 결(건식 재료)
   layer: 'glaze' = 한 획 안에서는 겹쳐도 진해지지 않는 물감층(마커·수채) */
const BRUSHES = [
  // 연필: 단단할수록(H) 연하고 고운 결, 무를수록(B) 진하고 거친 결
  // max: 아무리 덧칠해도 넘지 못하는 진하기(흑연이 종이 결을 다 메우면 반질반질해져 더 안 묻음)
  // wear: 심이 닳는 빠르기(무를수록 빨리 닳음) / graphite: 흑연 고유의 색(단단할수록 은회색)
  { id: 'pencil_2h', cat: 'pencil', eng: 'pencil', name: '2H 연필', icon: '✏️', size: 2, alpha: 0.42, tooth: 'fine', tilt: true, o: { max: 0.5, wear: 0.3, graphite: '#4a4a52' } },
  { id: 'pencil_hb', cat: 'pencil', eng: 'pencil', name: 'HB 연필', icon: '✏️', size: 3, alpha: 0.75, tooth: 'fine', tilt: true, o: { max: 0.7, wear: 0.5, graphite: '#3a3a40' } },
  { id: 'pencil_2b', cat: 'pencil', eng: 'pencil', name: '2B 연필', icon: '✏️', size: 4, alpha: 0.85, tooth: 'medium', tilt: true, o: { max: 0.8, wear: 0.7, graphite: '#2e2e33' } },
  { id: 'pencil_4b', cat: 'pencil', eng: 'pencil', name: '4B 연필', icon: '✏️', size: 6, alpha: 0.92, tooth: 'medium', tilt: true, o: { max: 0.88, wear: 0.9, graphite: '#262629' } },
  { id: 'pencil_6b', cat: 'pencil', eng: 'pencil', name: '6B 연필', icon: '✏️', size: 7, alpha: 0.97, tooth: 'coarse', tilt: true, o: { max: 0.94, wear: 1.1, graphite: '#1f1f22' } },
  { id: 'pencil_8b', cat: 'pencil', eng: 'pencil', name: '8B 연필', icon: '✏️', size: 9, alpha: 1, tooth: 'coarse', tilt: true, o: { max: 0.98, wear: 1.3, graphite: '#18181a' } },
  { id: 'blue_pencil', cat: 'pencil', eng: 'pencil', name: '파란 밑그림 연필', icon: '✏️', size: 3, alpha: 0.75, tooth: 'fine', tilt: true, hint: '밑그림용 — 위에 진하게 덧그리기 좋음', o: { max: 0.5, wear: 0.4, graphite: '#6fa8dc' } },
  { id: 'mech_pencil', cat: 'pencil', eng: 'pencil', name: '샤프', icon: '✏️', size: 1.5, alpha: 0.7, tooth: 'fine', o: { fixed: true, max: 0.72, graphite: '#3a3a40' } },

  // 색연필
  { id: 'colored_pencil', cat: 'cpencil', eng: 'pencil', name: '유성 색연필', icon: '🖍️', size: 5, alpha: 0.8, tooth: 'medium', tilt: true, o: { max: 0.9, wmin: 0.6, layerMix: true } },
  { id: 'wc_pencil', cat: 'cpencil', eng: 'pencil', name: '수채 색연필', icon: '🖍️', size: 5, alpha: 0.7, tooth: 'medium', tilt: true, hint: '물붓으로 문지르면 물감처럼 풀림', o: { max: 0.82, wmin: 0.6, layerMix: true } },

  { id: 'pastel_pencil', cat: 'cpencil', eng: 'pencil', name: '파스텔 연필', icon: '🖍️', size: 6, alpha: 0.7, tooth: 'pastel', tilt: true, hint: '부드럽고 가루가 살짝 날림', o: { max: 0.9, wmin: 0.55, layerMix: true, dust: 0.08 } },
  { id: 'cp_blender', cat: 'cpencil', eng: 'smudge', name: '색연필 블렌더 (무색)', icon: '🤍', size: 7, alpha: 0.35, hint: '색연필 결을 문질러 매끈하게' },

  // 파스텔·목탄
  { id: 'charcoal', cat: 'pastel', eng: 'pencil', name: '목탄', icon: '⬛', size: 14, alpha: 0.75, tooth: 'coarse', tilt: true, o: { dust: 0.35, wmin: 0.45 } },
  { id: 'conte', cat: 'pastel', eng: 'pencil', name: '콩테', icon: '🟫', size: 10, alpha: 0.9, tooth: 'medium', tilt: true, o: { dust: 0.15, max: 0.95, wmin: 0.5 } },
  { id: 'pastel', cat: 'pastel', eng: 'crayon', name: '소프트 파스텔', icon: '🟫', size: 20, alpha: 0.55, tooth: 'pastel', o: { squash: 0.7 } },
  { id: 'oil_pastel', cat: 'pastel', eng: 'crayon', name: '오일 파스텔', icon: '🖍️', size: 16, alpha: 1, tooth: 'oil', o: { squash: 0.85, mix: 0.08 } },
  { id: 'crayon', cat: 'pastel', eng: 'crayon', name: '크레파스', icon: '🖍️', size: 12, alpha: 0.95, tooth: 'crayon', o: { squash: 0.85 } },
  { id: 'wax_crayon', cat: 'pastel', eng: 'crayon', name: '크레용', icon: '🖍️', size: 9, alpha: 0.8, tooth: 'wax', o: { squash: 0.9, max: 0.85 } },
  { id: 'chalk', cat: 'pastel', eng: 'crayon', name: '분필', icon: '🤍', size: 14, alpha: 0.8, tooth: 'chalk', o: { squash: 0.75, max: 0.9 } },

  // 펜·잉크: minW(가장 가는 비율)·pGain(필압 영향)·speedK(빠르면 가늘어짐)
  { id: 'fineliner', cat: 'pen', eng: 'line', name: '피그먼트 라이너', icon: '🖊️', size: 2, alpha: 1, o: { minW: 1, pGain: 0 } },
  { id: 'ballpoint', cat: 'pen', eng: 'line', name: '볼펜', icon: '🖊️', size: 1.6, alpha: 0.82, o: { minW: 0.6, pGain: 0.4 } },
  { id: 'fountain', cat: 'pen', eng: 'nib', name: '만년필 (캘리)', icon: '🖋️', size: 10, alpha: 0.95 },
  { id: 'gpen', cat: 'pen', eng: 'line', name: 'G펜 (만화)', icon: '✒️', size: 6, alpha: 1, o: { minW: 0.06, pGain: 1.5, speedK: 0.8 } },
  { id: 'spoonpen', cat: 'pen', eng: 'line', name: '스푼펜', icon: '✒️', size: 7, alpha: 1, o: { minW: 0.2, pGain: 1.1, speedK: 0.5 } },
  { id: 'brushpen', cat: 'pen', eng: 'line', name: '붓펜', icon: '🖌️', size: 9, alpha: 0.95, o: { minW: 0.15, pGain: 1.1, speedK: 1 } },
  { id: 'signpen', cat: 'pen', eng: 'line', name: '사인펜', icon: '🖊️', size: 4, alpha: 0.9, o: { minW: 0.85, pGain: 0.25 } },

  // 마커
  { id: 'marker', cat: 'marker', eng: 'marker', name: '알코올 마커', icon: '🖊️', size: 14, alpha: 0.62, layer: 'glaze', blend: 'multiply', o: { w: 0.9, h: 0.55 } },
  { id: 'water_marker', cat: 'marker', eng: 'marker', name: '수성 마커', icon: '🖊️', size: 9, alpha: 0.55, layer: 'glaze', blend: 'multiply', o: { round: true } },
  { id: 'highlighter', cat: 'marker', eng: 'marker', name: '형광펜', icon: '🖍️', size: 18, alpha: 0.38, layer: 'glaze', blend: 'multiply', o: { w: 1, h: 0.35 } },

  // 수채: shape(둥근/평), edge(가장자리 물감 고임), bleed(번짐), drop(물감 닳는 속도)
  { id: 'watercolor', cat: 'water', eng: 'watercolor', name: '둥근 붓', icon: '💧', size: 26, alpha: 0.42, layer: 'glaze', blend: 'multiply' },
  { id: 'wc_flat', cat: 'water', eng: 'watercolor', name: '평붓', icon: '💧', size: 28, alpha: 0.42, layer: 'glaze', blend: 'multiply', o: { flat: true } },
  { id: 'wc_detail', cat: 'water', eng: 'watercolor', name: '세필', icon: '💧', size: 6, alpha: 0.6, layer: 'glaze', blend: 'multiply', o: { edge: 0.3, drop: 0.001 } },
  { id: 'wc_wash', cat: 'water', eng: 'watercolor', name: '넓은 붓 (워시)', icon: '🌊', size: 70, alpha: 0.28, layer: 'glaze', blend: 'multiply', o: { edge: 0.2, drop: 0.0008 } },
  { id: 'wc_dry', cat: 'water', eng: 'drybrush', name: '마른 붓', icon: '🌾', size: 20, alpha: 0.55, o: { skip: 0.45, tooth: 'coarse' } },
  { id: 'wc_wet', cat: 'water', eng: 'watercolor', name: '번지기 (젖은 종이)', icon: '💦', size: 40, alpha: 0.3, layer: 'glaze', blend: 'multiply', o: { bleed: 0.6, edge: 0.15 } },
  { id: 'waterbrush', cat: 'water', eng: 'waterbrush', name: '물붓 (풀기)', icon: '🫧', size: 22, alpha: 0.45, hint: '칠한 색을 물로 풀어 번지게' },
  { id: 'wc_spatter', cat: 'water', eng: 'spatter', name: '물감 뿌리기', icon: '💦', size: 24, alpha: 0.7, hint: '붓을 튕겨 물방울을 흩뿌림' },
  { id: 'wc_salt', cat: 'water', eng: 'salt', name: '소금 효과', icon: '🧂', size: 30, alpha: 0.5, hint: '칠한 물감 위에 — 결정 모양으로 밝아짐' },
  { id: 'sponge', cat: 'water', eng: 'sponge', name: '스펀지', icon: '🧽', size: 34, alpha: 0.6 },

  // 유화: spread(붓 폭), sparse(붓털 빈틈), mix(밑색 섞임), impasto(두꺼운 물감 반사광)
  { id: 'oil', cat: 'oil', eng: 'bristle', name: '둥근 강모붓', icon: '🖌️', size: 18, alpha: 0.95, o: { mix: 0.12, body: 0.35, drop: 0.004, minLoad: 0.3 } },
  { id: 'oil_flat', cat: 'oil', eng: 'bristle', name: '평붓', icon: '🖌️', size: 20, alpha: 0.95, o: { mix: 0.12, body: 0.4, spread: 1.35, drop: 0.004, minLoad: 0.3 } },
  { id: 'oil_filbert', cat: 'oil', eng: 'bristle', name: '필버트', icon: '🖌️', size: 18, alpha: 0.95, o: { mix: 0.1, body: 0.4, spread: 1.15, round: true, drop: 0.003, minLoad: 0.35 } },
  { id: 'oil_fan', cat: 'oil', eng: 'bristle', name: '부채붓', icon: '🪭', size: 26, alpha: 0.6, o: { mix: 0.18, body: 0.05, spread: 1.9, sparse: 0.55, drop: 0.002, minLoad: 0.4 } },
  { id: 'knife', cat: 'oil', eng: 'knife', name: '페인팅 나이프', icon: '🔪', size: 16, alpha: 1 },
  { id: 'paint_tube', cat: 'oil', eng: 'tube', name: '물감 튜브 (짜기)', icon: '🧴', size: 10, alpha: 1, hint: '튜브에서 짠 두꺼운 물감 줄 — 나이프로 펴기', o: { mix: 0.1 } },
  { id: 'roller', cat: 'oil', eng: 'roller', name: '페인트 롤러', icon: '🧻', size: 40, alpha: 0.95, hint: '넓고 평평하게, 물감이 떨어질수록 거칠게' },
  { id: 'impasto', cat: 'oil', eng: 'bristle', name: '임파스토 (두껍게)', icon: '🖌️', size: 18, alpha: 1, o: { mix: 0.08, body: 0.6, impasto: true, drop: 0.002, minLoad: 0.5 } },

  // 아크릴·과슈
  { id: 'acrylic', cat: 'acrylic', eng: 'bristle', name: '둥근 붓', icon: '🎨', size: 16, alpha: 1, o: { mix: 0.03, body: 0.55, shade: 0.4, drop: 0.002, minLoad: 0.6 } },
  { id: 'acrylic_flat', cat: 'acrylic', eng: 'bristle', name: '평붓', icon: '🎨', size: 20, alpha: 1, o: { mix: 0.03, body: 0.6, shade: 0.4, spread: 1.35, drop: 0.002, minLoad: 0.6 } },
  { id: 'gouache', cat: 'acrylic', eng: 'bristle', name: '과슈 (불투명 수채)', icon: '🎨', size: 18, alpha: 1, o: { mix: 0.05, body: 0.95, shade: 0.12, drop: 0.001, minLoad: 0.7 } },

  // 동양화 (먹·붓)
  { id: 'ink_fine', cat: 'ink', eng: 'line', name: '세필', icon: '🖌️', size: 5, alpha: 0.95, o: { minW: 0.1, pGain: 1.25, speedK: 1 } },
  { id: 'ink_bleed', cat: 'ink', eng: 'watercolor', name: '먹붓 (번짐)', icon: '🖌️', size: 24, alpha: 0.55, layer: 'glaze', blend: 'multiply', o: { bleed: 0.45, edge: 0.25 } },
  { id: 'ink_dry', cat: 'ink', eng: 'drybrush', name: '갈필 (마른 먹)', icon: '🌾', size: 18, alpha: 0.9, o: { skip: 0.6, tooth: 'coarse' } },
  { id: 'ink_wash', cat: 'ink', eng: 'watercolor', name: '발묵 (먹 퍼짐)', icon: '🌫️', size: 80, alpha: 0.22, layer: 'glaze', blend: 'multiply', o: { bleed: 0.7, edge: 0.1, drop: 0.0006 } },

  // 자연 무늬 (모양 도장): 색은 고른 색 주변에서 조금씩 달라짐
  { id: 'n_grass', cat: 'nature', eng: 'scatter', name: '풀', icon: '🌱', size: 22, alpha: 0.95, o: { shape: 'grass', gap: 0.35 } },
  { id: 'n_leaf', cat: 'nature', eng: 'scatter', name: '나뭇잎', icon: '🍃', size: 18, alpha: 0.95, o: { shape: 'leaf', gap: 0.55 } },
  { id: 'n_foliage', cat: 'nature', eng: 'scatter', name: '수풀 (나무 덩어리)', icon: '🌳', size: 36, alpha: 0.85, o: { shape: 'foliage', gap: 0.3 } },
  { id: 'n_flower', cat: 'nature', eng: 'scatter', name: '작은 꽃', icon: '🌼', size: 14, alpha: 1, o: { shape: 'flower', gap: 0.9 } },
  { id: 'n_cloud', cat: 'nature', eng: 'scatter', name: '구름', icon: '☁️', size: 50, alpha: 0.35, o: { shape: 'cloud', gap: 0.3 } },
  { id: 'n_star', cat: 'nature', eng: 'scatter', name: '별·반짝임', icon: '✨', size: 14, alpha: 1, o: { shape: 'star', gap: 1.4 } },
  { id: 'n_snow', cat: 'nature', eng: 'scatter', name: '눈송이·빗방울', icon: '❄️', size: 30, alpha: 0.9, o: { shape: 'snow', gap: 0.8 } },

  // 특수
  { id: 'airbrush', cat: 'special', eng: 'airbrush', name: '에어브러시', icon: '💨', size: 40, alpha: 0.08 },
  { id: 'spray', cat: 'special', eng: 'spray', name: '스프레이', icon: '🌫️', size: 30, alpha: 1 },
  { id: 'smudge', cat: 'special', eng: 'smudge', name: '찰필 (문지르기)', icon: '👆', size: 18, alpha: 0.6 },
  { id: 'finger', cat: 'special', eng: 'smudge', name: '손가락', icon: '☝️', size: 30, alpha: 0.85 },
  { id: 'glitter', cat: 'special', eng: 'glitter', name: '반짝이 (글리터)', icon: '💎', size: 20, alpha: 1 },
  { id: 'glow', cat: 'special', eng: 'glow', name: '빛 (발광)', icon: '💡', size: 30, alpha: 0.5, hint: '어두운 그림 위에서 빛나는 효과' },
  { id: 'blur_brush', cat: 'special', eng: 'blur', name: '흐림 붓', icon: '🌁', size: 24, alpha: 0.7, hint: '칠한 부분을 부드럽게 흐림' },
  { id: 'dodge', cat: 'special', eng: 'tint', name: '밝게 (닷지)', icon: '🔆', size: 30, alpha: 0.08, hint: '칠한 부분만 밝게', o: { tint: '#fff8e8' } },
  { id: 'burn', cat: 'special', eng: 'tint', name: '어둡게 (번)', icon: '🌑', size: 30, alpha: 0.08, hint: '칠한 부분만 어둡게', o: { tint: '#2a1a12' } },
  { id: 'screentone', cat: 'special', eng: 'tone', name: '스크린톤 (망점)', icon: '🔳', size: 40, alpha: 1, hint: '만화 망점 — 누르는 힘으로 점 크기' },
  { id: 'fill', cat: 'special', eng: 'fill', name: '채우기 (페인트통)', icon: '🪣', size: 0, alpha: 1, action: true },
  { id: 'eyedropper', cat: 'special', eng: 'eyedropper', name: '스포이트', icon: '💉', size: 0, alpha: 1, action: true },

  // 지우개
  { id: 'eraser', cat: 'erase', eng: 'eraser', name: '지우개', icon: '🧽', size: 14, alpha: 1, erase: true },
  { id: 'soft_eraser', cat: 'erase', eng: 'eraser', name: '떡지우개 (연하게)', icon: '☁️', size: 26, alpha: 0.25, erase: true, o: { soft: true } },
  { id: 'electric_eraser', cat: 'erase', eng: 'eraser', name: '전기지우개 (정밀)', icon: '🔘', size: 5, alpha: 1, erase: true, o: { fixed: true } }
];
BRUSHES.forEach(b => { b.o = b.o || {}; b.group = TOOL_CATS.find(c => c.id === b.cat).name; });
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
  BRUSH_MAP[cb.id] = Object.assign({}, base, { id: cb.id, name: cb.name, icon: '⭐', size: cb.size, custom: cb });
  if (state.toolSizes[cb.id] === undefined) state.toolSizes[cb.id] = cb.size;
  if (state.toolOpacity[cb.id] === undefined) state.toolOpacity[cb.id] = cb.opacity;
}
function saveCustomBrushes() { try { localStorage.setItem('aas-brushes', JSON.stringify(customBrushes)); } catch (_) {} }
function createCustomBrush(name, keepColor) {
  const b = brushDef();
  if (b.action) { showToast('채우기·스포이트는 내 브러시로 저장할 수 없습니다.'); return; }
  const cb = { id: `u_${Date.now()}`, base: b.custom ? b.custom.base : b.id, name: name || `${b.name.replace(/ \(.+\)$/, '')} (내 설정)`, size: baseSize(), opacity: state.brushOpacity, color: keepColor ? state.color : null };
  customBrushes.push(cb); saveCustomBrushes(); registerCustomBrush(cb);
  selectBrushTool(cb.id);
  showToast(`'${cb.name}' 브러시를 만들었습니다.`);
}
function deleteCustomBrush(id) {
  customBrushes = customBrushes.filter(c => c.id !== id); saveCustomBrushes();
  delete BRUSH_MAP[id];
  if (state.tool === id) selectBrushTool('pencil_hb'); else { renderCategoryBar(); renderToolbox(); }
}

/* =========================================================================
   종이 결 (건식 재료용) — 캔버스에 고정된 결이라 덧칠하면 실제 종이처럼 결이 메워짐
   ========================================================================= */
const TOOTH_SIZE = 512;
const TOOTH_SPEC = {
  fine:   { thr: 0.40, soft: 0.18 },
  medium: { thr: 0.46, soft: 0.14 },
  coarse: { thr: 0.52, soft: 0.10 },
  crayon: { thr: 0.50, soft: 0.06 },
  pastel: { thr: 0.44, soft: 0.22 },
  oil:    { thr: 0.34, soft: 0.08 },  // 오일 파스텔: 결을 거의 덮음
  wax:    { thr: 0.56, soft: 0.05 },  // 크레용: 미끄러져 결이 많이 남음
  chalk:  { thr: 0.58, soft: 0.12 }   // 분필: 거칠고 듬성듬성
};
let paperNoise = null;
// 실제 도화지 결: 고운 알갱이 + 조금 큰 요철 덩어리 + 가로로 누운 섬유 결을 겹침 (512px 반복이라 무늬 반복이 눈에 덜 띔)
function getPaperNoise() {
  if (paperNoise) return paperNoise;
  const n = TOOTH_SIZE, rand = seededRandom(20261208);
  const at = (arr, x, y) => arr[((y % n + n) % n) * n + ((x % n + n) % n)];
  const blur = (src, rx, ry) => {
    const out = new Float32Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let s = 0, c = 0;
      for (let dy = -ry; dy <= ry; dy++) for (let dx = -rx; dx <= rx; dx++) { s += at(src, x + dx, y + dy); c++; }
      out[y * n + x] = s / c;
    }
    return out;
  };
  const white = () => { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = rand(); return a; };
  const grain = blur(white(), 2, 1);           // 고운 알갱이
  // 큰 요철: 1/8 해상도 무작위 값을 부드럽게 늘림(반복 경계 이어짐)
  const m = n / 8, coarseLo = new Float32Array(m * m);
  for (let i = 0; i < coarseLo.length; i++) coarseLo[i] = rand();
  const lump = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const fx = x / 8, fy = y / 8, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    const g = (i, j) => coarseLo[((j % m) + m) % m * m + ((i % m) + m) % m];
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    lump[y * n + x] = (g(x0, y0) * (1 - sx) + g(x0 + 1, y0) * sx) * (1 - sy) + (g(x0, y0 + 1) * (1 - sx) + g(x0 + 1, y0 + 1) * sx) * sy;
  }
  const fiber = blur(white(), 6, 0);           // 가로 섬유
  const raw = new Float32Array(n * n);
  for (let i = 0; i < raw.length; i++) raw[i] = grain[i] * 0.72 + lump[i] * 0.14 + fiber[i] * 0.14;
  // 다른 건식 재료의 문턱값이 그대로 맞도록 이전 결(평균 0.5 근처, 같은 퍼짐)과 분포를 맞춘다
  let mean = 0; for (const v of raw) mean += v; mean /= raw.length;
  let vr = 0; for (const v of raw) vr += (v - mean) ** 2; const sd = Math.sqrt(vr / raw.length) || 1;
  const out = new Float32Array(n * n);
  for (let i = 0; i < raw.length; i++) out[i] = Math.min(1, Math.max(0, 0.5 + (raw[i] - mean) / sd * 0.17));
  paperNoise = out;
  return out;
}

const patternCache = new Map();
function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
// shift: 문턱을 올리면(+) 결의 꼭대기에만 묻고(살살 그을 때), 내리면(−) 골까지 메워짐(꾹 누를 때)
function getToothPattern(ctx, color, kind, shift = 0) {
  shift = Math.round(shift / 0.035) * 0.035;
  const key = `${kind}|${color}|${shift.toFixed(3)}`;
  if (patternCache.has(key)) return patternCache.get(key);
  if (patternCache.size > 40) patternCache.clear();
  const noise = getPaperNoise();
  const thr = TOOTH_SPEC[kind].thr + shift, soft = TOOTH_SPEC[kind].soft;
  const c = document.createElement('canvas'); c.width = c.height = TOOTH_SIZE;
  const cx = ctx2d(c);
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
const T = { draw: null, drawCanvas: null, glaze: null, glazeCanvas: null, w: 0, h: 0, preview: false, smap: null };
function useRealTarget() {
  T.draw = drawCtx; T.drawCanvas = drawCanvas;
  T.smap = typeof activeLayer === 'function' && activeLayer() ? activeLayer().smap : null;
  T.glaze = ctx2d(strokeCanvas); T.glazeCanvas = strokeCanvas;
  T.w = state.canvasW; T.h = state.canvasH; T.preview = false;
}
const stroke = { active: false, brush: null, last: null, carry: 0, width: 0, load: 1, paint: null, angle: 0, t: 0 };

// 손가락 문지르기처럼 지금 고른 도구와 상관없이 잠깐 쓰는 도구
let brushOverride = null;
const FINGER_BRUSH = { id: '__finger', cat: 'special', eng: 'finger', name: '손가락 문지르기', icon: '', size: 20, alpha: 1, o: {} };
function brushDef() { return brushOverride || BRUSH_MAP[state.tool] || BRUSH_MAP.pencil_hb; }
function baseSize() { return brushOverride ? brushOverride.size : (state.toolSizes[state.tool] ?? brushDef().size); }
// 실제 그리는 굵기: 캔버스가 클수록 같은 비율로 커지게 (1000px 기준)
function brushSize() {
  const scale = T.preview ? 1 : Math.max(0.6, Math.max(T.w, T.h) / 1000);
  return baseSize() * scale;
}

function normPressure(info) {
  // 손가락·마우스는 필압이 없으므로 중간값
  if (!info || info.type !== 'pen' || !(info.pressure > 0)) return 0.5;
  return Math.min(1, Math.max(0.01, info.pressure));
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
  stroke.paint = hexToRgb(inkColor(b));
  stroke.bristles = null; stroke.smudgeBuf = null; stroke.fbuf = null; stroke.travel = 0; stroke.tiles = null; stroke.wearAdd = 0;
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
  if (!T.preview) updatePencilWear(b);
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
const TAPER = { line: 1.2, nib: 1, pencil: 0.6, bristle: 0.8, watercolor: 0.6 };
const SPACING = { finger: 0.12, spatter: 0.9, salt: 0.45, tube: 0.08, roller: 0.06, glitter: 0.5, glow: 0.15, blur: 0.25, tint: 0.2, tone: 0.25, airbrush: 0.12, spray: 0.35, watercolor: 0.12, bristle: 0.18, knife: 0.15, smudge: 0.15, waterbrush: 0.12, marker: 0.15, eraser: 0.2, drybrush: 0.14, sponge: 0.55, crayon: 0.22, pencil: 0.25 };
function stampAlong(p1, p2, info, first) {
  const b = stroke.brush;
  const ctx = targetCtx(b);
  const pr = b.o.fixed ? 0.5 : normPressure(info);
  const dx = p2.x - p1.x, dy = p2.y - p1.y;
  const dist = Math.hypot(dx, dy);
  if (dist > 0.01) stroke.angle = Math.atan2(dy, dx);
  stroke.travel += dist;
  if (b.eng === 'pencil' && !T.preview) stroke.wearAdd += dist * (0.5 + pr);
  // 획 시작을 가늘게 (실제 펜·붓이 종이에 닿는 순간처럼)
  let size = brushSize();
  if (state.pen.taper && TAPER[b.eng] && !b.o.fixed) size *= Math.min(1, 0.25 + stroke.travel / (size * 2.2 * TAPER[b.eng]));

  // 선형 도구(경로로 그리는 것)는 따로 처리
  if (b.eng === 'line') { drawLinear(ctx, b, p1, p2, pr, dist, size, first, info); return; }
  if (b.eng === 'pencil' && !(b.tilt && state.pen.tilt && tiltAmount(info) > 0.15)) { drawPencilLine(ctx, b, p1, p2, pr, info, size, first); return; }
  if (b.eng === 'nib') { drawNib(ctx, b, p1, p2, pr, size); return; }

  const spacing = Math.max(0.6, size * (b.o.gap ?? SPACING[b.eng] ?? 0.25));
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
  const o = b.o;
  stroke.t++;
  switch (b.eng) {
    case 'pencil': {
      const tilt = b.tilt && state.pen.tilt ? tiltAmount(info) : 0;
      const ink = inkColor(b);
      // 빠르게 그으면 흑연이 덜 묻어 연해짐
      const speedFade = 1 - Math.min(0.35, (info && info.speed || 0) / 8);
      const wear = pencilWear(b);
      // 눕히면 넓고 연하게 (연필 옆면 음영) — 옆면은 종이 결의 꼭대기만 스침
      const r = o.fixed ? Math.max(0.6, size / 2) : Math.max(0.6, size * (0.35 + pr * 0.65) * (1 + tilt * 3) * (1 + wear * 0.6) / 2);
      ctx.save();
      ctx.globalAlpha = Math.min(1, b.alpha * op * (o.fixed ? 1 : (0.35 + pr * 0.8)) * (1 - tilt * 0.45) * speedFade);
      ctx.fillStyle = getToothPattern(ctx, ink, b.tooth, 0.06 + tilt * 0.06 + (0.5 - pr) * 0.2);
      ctx.beginPath();
      // 펜슬이 기운 방향(방위각)으로 납작한 타원 — 실제 연필 옆면이 닿는 모양
      const az = info && typeof info.azimuth === 'number' ? info.azimuth : stroke.angle + Math.PI / 2;
      if (tilt > 0.15) ctx.ellipse(p.x, p.y, r, r * (1 - tilt * 0.6), az, 0, Math.PI * 2);
      else ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      if (layerMixOn(b)) mixPass(ctx, () => ctx.fill()); else ctx.fill();
      if (o.dust && Math.random() < o.dust) { // 목탄·콩테 가루
        ctx.globalAlpha = 0.5 * op; ctx.fillStyle = cssColor(ink);
        for (let i = 0; i < 3; i++) ctx.fillRect(p.x + (Math.random() - 0.5) * r * 3, p.y + (Math.random() - 0.5) * r * 3, 1.2, 1.2);
      }
      ctx.restore();
      break;
    }
    case 'crayon': {
      const r = size * (0.45 + pr * 0.4) / 2;
      let fill = color;
      if (o.mix) {
        // 오일 파스텔: 밑색과 살짝 섞여 문질러짐
        const under = sampleDrawn(p.x, p.y);
        if (under) { const t = hexToRgb(color); fill = rgbToHex(t.map((v, k) => Math.round(v + (under[k] - v) * o.mix))); }
      }
      ctx.save();
      ctx.globalAlpha = Math.min(1, b.alpha * op * (0.5 + pr * 0.6));
      // 살살 = 결 꼭대기만, 꾹 = 골까지 메움 (연필과 같은 원리)
      ctx.fillStyle = getToothPattern(ctx, fill, b.tooth, (0.5 - pr) * 0.3);
      ctx.beginPath();
      // 울퉁불퉁한 가장자리
      const n = 9, sq = o.squash || 0.85;
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        const rr = r * (0.75 + Math.random() * 0.35);
        const x = p.x + Math.cos(a) * rr, y = p.y + Math.sin(a) * rr * sq;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.fill();
      ctx.restore();
      break;
    }
    case 'marker': {
      // 끌(사각) 펜촉 또는 둥근 펜촉: 한 획 안에서는 겹쳐도 진해지지 않음(glaze 층)
      ctx.save();
      ctx.fillStyle = cssColor(color);
      if (o.round) {
        ctx.beginPath(); ctx.arc(p.x, p.y, size * 0.5, 0, Math.PI * 2); ctx.fill();
      } else {
        const w = size * (o.w || 0.9), h = size * (o.h || 0.55);
        ctx.translate(p.x, p.y); ctx.rotate(-Math.PI / 5);
        ctx.fillRect(-h / 2, -w / 2, h, w);
      }
      ctx.restore();
      break;
    }
    case 'watercolor': {
      // 부드러운 물감 웅덩이 + 획이 길어지면 물감이 옅어짐
      stroke.load = Math.max(0.35, stroke.load - (o.drop ?? 0.0025));
      const bleed = o.bleed || 0;
      // 번지기: 젖은 종이처럼 크기가 들쭉날쭉하고 가장자리가 흐림
      const jitter = 1 + (Math.random() - 0.5) * (0.2 + bleed * 0.9);
      const r = size * (0.35 + pr * 0.5) * jitter / 2 * 1.4;
      const [cr, cg, cb] = stroke.paint;
      const edge = o.edge ?? 0.6;
      const L = stroke.load;
      const fillGrad = (cx, cy, rad) => {
        const g = ctx.createRadialGradient(cx, cy, rad * (0.2 - bleed * 0.2), cx, cy, rad);
        g.addColorStop(0, cssRGBA(cr, cg, cb, 0.55 * L));
        g.addColorStop(0.75, cssRGBA(cr, cg, cb, (0.45 - bleed * 0.2) * L));
        g.addColorStop(0.95, cssRGBA(cr, cg, cb, (0.45 + edge * 0.25 - bleed * 0.3) * L)); // 가장자리에 물감이 모이는 효과
        g.addColorStop(1, cssRGBA(cr, cg, cb, 0));
        return g;
      };
      if (o.flat) {
        // 평붓: 진행 방향에 수직으로 납작한 붓 자국
        ctx.save();
        ctx.translate(p.x, p.y); ctx.rotate(stroke.angle + Math.PI / 2);
        ctx.scale(1, 0.38);
        ctx.fillStyle = fillGrad(0, 0, r * 1.15);
        ctx.beginPath(); ctx.arc(0, 0, r * 1.15, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else {
        ctx.fillStyle = fillGrad(p.x, p.y, r);
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
        if (bleed && Math.random() < bleed * 0.5) {
          // 물에 퍼져 나가는 작은 번짐
          const a = Math.random() * Math.PI * 2, d = r * (0.6 + Math.random() * 0.6);
          ctx.fillStyle = fillGrad(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, r * 0.55);
          ctx.beginPath(); ctx.arc(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, r * 0.55, 0, Math.PI * 2); ctx.fill();
        }
      }
      break;
    }
    case 'drybrush': {
      // 마른 붓·갈필: 물감이 적어 붓털 자국이 갈라지고 종이 결 사이가 비어 보임
      stroke.load = Math.max(0.15, stroke.load - 0.006);
      const half = size * (0.35 + pr * 0.4);
      const n = Math.max(5, Math.round(size / 1.4));
      if (!stroke.bristles || stroke.bristles.length !== n) stroke.bristles = Array.from({ length: n }, (_, k) => ({ off: -1 + 2 * (k + 0.5) / n, dry: Math.random() }));
      const nx = Math.cos(stroke.angle + Math.PI / 2), ny = Math.sin(stroke.angle + Math.PI / 2);
      const dx = Math.cos(stroke.angle), dy = Math.sin(stroke.angle);
      const len = Math.max(2, size * SPACING.drybrush * 1.3) / 2;
      ctx.save();
      ctx.globalAlpha = Math.min(1, b.alpha * op * (0.5 + pr * 0.6));
      ctx.strokeStyle = getToothPattern(ctx, color, o.tooth || 'coarse');
      ctx.lineWidth = Math.max(0.8, half / n * 2.2);
      ctx.lineCap = 'butt';
      ctx.beginPath();
      for (const br of stroke.bristles) {
        if (br.dry < (o.skip || 0.45) * (1.3 - stroke.load) || Math.random() < 0.25) continue;
        const x = p.x + nx * br.off * half, y = p.y + ny * br.off * half;
        ctx.moveTo(x - dx * len, y - dy * len); ctx.lineTo(x + dx * len, y + dy * len);
      }
      ctx.stroke();
      ctx.restore();
      break;
    }
    case 'bristle': case 'knife': {
      // 캔버스의 기존 색을 붓에 묻혀 섞는다
      const mixRate = b.eng === 'knife' ? 0.08 : (o.mix ?? 0.1);
      const under = sampleDrawn(p.x, p.y);
      const target = hexToRgb(color);
      if (under) stroke.paint = stroke.paint.map((v, i) => v + (under[i] - v) * mixRate);
      // 물감이 섞인 뒤에도 원래 색으로 조금씩 되돌아오게 (붓에 남은 물감)
      stroke.paint = stroke.paint.map((v, i) => v + (target[i] - v) * 0.04);
      stroke.load = Math.max(o.minLoad ?? 0.3, stroke.load - (o.drop ?? 0.003));
      const [pr0, pg0, pb0] = stroke.paint.map(v => Math.round(v));
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(stroke.angle);
      if (b.eng === 'knife') {
        // 나이프: 진행 방향에 수직인 넓고 납작한 면 + 가장자리 줄무늬
        const w = size * (0.6 + pr * 0.8), th = Math.max(2, size * 0.18);
        ctx.globalAlpha = b.alpha * op;
        ctx.fillStyle = cssRGBA(pr0, pg0, pb0, 1);
        ctx.fillRect(-th / 2, -w, th, w * 2);
        ctx.globalAlpha = 0.25 * op;
        ctx.fillStyle = 'rgba(255,255,255,1)'; ctx.fillRect(-th / 2, -w, th * 0.3, w * 2);
        ctx.fillStyle = 'rgba(0,0,0,1)'; ctx.fillRect(th * 0.2, -w, th * 0.3, w * 2);
      } else {
        ctx.restore(); ctx.save();
        /* 붓털 하나하나가 '이어진 자국'을 남김 (실제 붓처럼): 도장을 찍지 않으므로 곡선에서 계단 무늬가 없고
           해상도가 높아도 빈틈이 없음. 물감이 떨어진 털은 자국이 끊겼다가 다시 이어짐 */
        const half = size * (0.35 + pr * 0.45) * (o.spread || 1);
        // 털 개수는 획 시작의 가늘어짐과 상관없이 고정 (중간에 바뀌면 자국이 끊김)
        const bristles = Math.max(6, Math.round(brushSize() * (o.spread || 1) / 1.4));
        if (!stroke.bristles || stroke.bristles.length !== bristles) {
          stroke.bristles = Array.from({ length: bristles }, (_, i) => ({ off: -1 + 2 * (i + 0.5) / bristles + (Math.random() - 0.5) * 0.1, shade: (Math.random() - 0.5) * 34, w: 0.85 + Math.random() * 0.5, dry: Math.random(), gap: Math.random(), last: null }));
          stroke.bodyLast = null;
        }
        const nx = Math.cos(stroke.angle + Math.PI / 2), ny = Math.sin(stroke.angle + Math.PI / 2);
        // 필버트: 끝이 둥근 붓 → 가장자리 털이 짧음
        const reach = (off) => o.round ? Math.sqrt(Math.max(0, 1 - off * off)) : 1;
        ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
        // 붓 몸통: 물감이 고르게 깔리는 바탕
        if (stroke.bodyLast) {
          ctx.globalAlpha = b.alpha * op * (o.body ?? 0.35) * stroke.load;
          ctx.strokeStyle = cssRGBA(pr0, pg0, pb0, 1);
          ctx.lineWidth = half * 1.84;
          ctx.beginPath(); ctx.moveTo(stroke.bodyLast.x, stroke.bodyLast.y); ctx.lineTo(p.x, p.y); ctx.stroke();
        }
        stroke.bodyLast = { x: p.x, y: p.y };
        const bw0 = (half * 2 / bristles) * 1.15;
        for (const br of stroke.bristles) {
          const pos = { x: p.x + nx * br.off * half, y: p.y + ny * br.off * half };
          const dry = br.dry > stroke.load + 0.25 || (o.sparse && br.gap < o.sparse);
          if (dry) { br.last = null; continue; } // 물감이 떨어지면 자국이 끊김
          if (br.last) {
            const s = br.shade * (o.shade ?? 1);
            ctx.globalAlpha = b.alpha * op * 0.8 * reach(br.off);
            ctx.strokeStyle = cssRGBA(clamp(pr0 + s) | 0, clamp(pg0 + s) | 0, clamp(pb0 + s) | 0, 1);
            ctx.lineWidth = Math.max(0.8, bw0 * br.w);
            ctx.beginPath(); ctx.moveTo(br.last.x, br.last.y); ctx.lineTo(pos.x, pos.y); ctx.stroke();
            if (o.impasto && (br === stroke.bristles[1] || br === stroke.bristles[bristles - 2])) {
              // 두꺼운 물감 위 반사광(위)과 그림자(아래)
              ctx.globalAlpha = 0.28 * op;
              ctx.strokeStyle = br === stroke.bristles[1] ? 'rgba(255,255,255,1)' : 'rgba(0,0,0,1)';
              ctx.lineWidth = Math.max(0.8, bw0 * 0.5);
              ctx.stroke();
            }
          }
          br.last = pos;
        }
      }
      ctx.restore();
      break;
    }
    case 'airbrush': {
      const r = size * (0.5 + pr * 0.5);
      const [cr, cg, cb] = hexToRgb(color);
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      g.addColorStop(0, cssRGBA(cr, cg, cb, b.alpha * op * (0.5 + pr)));
      g.addColorStop(1, cssRGBA(cr, cg, cb, 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'spray': {
      const r = size * (0.5 + pr * 0.6);
      ctx.save();
      ctx.fillStyle = cssColor(color);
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
    case 'sponge': {
      // 스펀지: 구멍 난 덩어리 자국이 무작위로 찍힘
      const r = size * (0.45 + pr * 0.35);
      ctx.save();
      ctx.fillStyle = cssColor(color);
      for (let i = 0; i < 14; i++) {
        const a = Math.random() * Math.PI * 2, d = r * Math.sqrt(Math.random());
        ctx.globalAlpha = b.alpha * op * (0.3 + Math.random() * 0.5);
        ctx.beginPath(); ctx.arc(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, r * (0.05 + Math.random() * 0.12), 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
      break;
    }
    case 'smudge': case 'waterbrush': {
      // 이전 위치의 그림을 끌어와 현재 위치에 옅게 얹는다
      const r = Math.max(2, size * (0.4 + pr * 0.5));
      ctx.save();
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.clip();
      ctx.globalAlpha = b.alpha * (0.5 + pr * 0.5);
      if (stroke.smudgeBuf) {
        if (b.eng === 'waterbrush') {
          // 물붓: 끌어온 물감을 살짝 넓게 퍼뜨려(번짐) 얹음
          const s = 1.12;
          ctx.drawImage(stroke.smudgeBuf, p.x - r * s, p.y - r * s, r * 2 * s, r * 2 * s);
        } else ctx.drawImage(stroke.smudgeBuf, p.x - r, p.y - r);
      }
      // 다음 도장을 위해 현재 위치 그림을 집어 든다
      const buf = stroke.smudgeBuf && stroke.smudgeBuf.width === Math.ceil(r * 2) ? stroke.smudgeBuf : document.createElement('canvas');
      buf.width = buf.height = Math.ceil(r * 2);
      buf.getContext('2d').drawImage(T.drawCanvas, p.x - r, p.y - r, r * 2, r * 2, 0, 0, r * 2, r * 2);
      stroke.smudgeBuf = buf;
      ctx.restore();
      if (b.eng === 'waterbrush') {
        // 물에 풀려 색이 옅어짐
        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
        g.addColorStop(0, 'rgba(0,0,0,0.035)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      break;
    }
    case 'spatter': {
      // 붓을 튕긴 물방울: 큰 방울 몇 개 + 작은 튄 방울, 방울 가장자리에 물감이 고여 살짝 진함
      const R = size * (0.8 + pr * 1.4);
      const n = 1 + Math.round(pr * 3 + Math.random() * 2);
      const [cr, cg, cb] = hexToRgb(color);
      ctx.save();
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, d = R * Math.sqrt(Math.random());
        const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
        const rr = Math.max(0.6, size * 0.05 * Math.pow(Math.random(), 2.2) * (2 + pr * 4));
        const g = ctx.createRadialGradient(x, y, 0, x, y, rr);
        const al = b.alpha * op * (0.6 + Math.random() * 0.4);
        g.addColorStop(0, cssRGBA(cr, cg, cb, al * 0.75)); g.addColorStop(0.8, cssRGBA(cr, cg, cb, al)); g.addColorStop(1, cssRGBA(cr, cg, cb, al * 0.3));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.fill();
        if (rr > 2 && Math.random() < 0.5) { // 꼬리처럼 따라 튄 잔방울
          ctx.globalAlpha = 1; ctx.fillStyle = cssRGBA(cr, cg, cb, al);
          const tx = x + Math.cos(a) * rr * 2.2, ty = y + Math.sin(a) * rr * 2.2;
          ctx.beginPath(); ctx.arc(tx, ty, rr * 0.3, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();
      break;
    }
    case 'salt': {
      // 젖은 물감에 뿌린 소금: 소금 알갱이가 물감을 빨아들여 별꽃 모양으로 밝아짐 (칠한 곳에만)
      const R = size * (0.6 + pr * 0.6);
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      const n = 2 + Math.round(Math.random() * 3);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, d = R * Math.sqrt(Math.random());
        const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
        const rr = size * (0.06 + Math.random() * 0.16);
        const g = ctx.createRadialGradient(x, y, 0, x, y, rr);
        const al = b.alpha * op * (0.5 + Math.random() * 0.5);
        g.addColorStop(0, `rgba(0,0,0,${al})`); g.addColorStop(0.55, `rgba(0,0,0,${al * 0.55})`); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.beginPath();
        // 가장자리가 들쭉날쭉한 결정 모양
        const k = 9;
        for (let j = 0; j <= k; j++) { const t = j / k * Math.PI * 2, q = rr * (0.6 + Math.random() * 0.5); j ? ctx.lineTo(x + Math.cos(t) * q, y + Math.sin(t) * q) : ctx.moveTo(x + Math.cos(t) * q, y + Math.sin(t) * q); }
        ctx.fill();
      }
      ctx.restore();
      break;
    }
    case 'tube': {
      // 튜브에서 짠 물감 줄: 밑색과 조금 섞이고, 위쪽에 반사광·아래쪽에 그림자가 생겨 도톰해 보임
      const r = Math.max(1, size * (0.55 + pr * 0.6) / 2);
      let fill = hexToRgb(color);
      const under = o.mix ? sampleDrawn(p.x, p.y) : null;
      if (under) fill = fill.map((v, k) => Math.round(v + (under[k] - v) * o.mix));
      ctx.save();
      ctx.globalAlpha = op;
      ctx.fillStyle = cssRGBA(...fill.map(v => Math.round(v * 0.62)), 0.9); // 그림자
      ctx.beginPath(); ctx.arc(p.x + r * 0.18, p.y + r * 0.22, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = cssRGBA(...fill, 1);
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = cssRGBA(...fill.map(v => Math.round(v + (255 - v) * 0.55)), 0.55); // 반사광
      ctx.beginPath(); ctx.ellipse(p.x - r * 0.3, p.y - r * 0.38, r * 0.32, r * 0.18, -0.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      break;
    }
    case 'roller': {
      // 롤러: 진행 방향에 수직인 넓은 띠. 물감이 줄수록 종이 결이 드러나 거칠어짐
      stroke.load = Math.max(0.15, stroke.load - 0.0035);
      const half = size * (0.85 + pr * 0.15);
      const ang = stroke.angle + Math.PI / 2;
      const ux = Math.cos(ang) * half, uy = Math.sin(ang) * half;
      const vx = Math.cos(stroke.angle) * Math.max(1, size * 0.08), vy = Math.sin(stroke.angle) * Math.max(1, size * 0.08);
      ctx.save();
      ctx.globalAlpha = Math.min(1, b.alpha * op * (0.45 + stroke.load * 0.55));
      ctx.fillStyle = getToothPattern(ctx, color, 'oil', (1 - stroke.load) * 0.36 - 0.14);
      ctx.beginPath();
      ctx.moveTo(p.x - ux - vx, p.y - uy - vy); ctx.lineTo(p.x + ux - vx, p.y + uy - vy);
      ctx.lineTo(p.x + ux + vx, p.y + uy + vy); ctx.lineTo(p.x - ux + vx, p.y - uy + vy);
      ctx.fill();
      ctx.restore();
      break;
    }
    case 'glitter': {
      // 반짝이: 고른 색 주변의 여러 빛깔 알갱이 + 일부에 하얀 반짝임
      const R = size * (0.4 + pr * 0.5);
      const scale = Math.max(0.6, Math.max(T.w, T.h) / 1000);
      ctx.save();
      const n = 4 + Math.round(pr * 8);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, d = R * Math.sqrt(Math.random());
        const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
        const sz = (0.8 + Math.random() * 1.6) * scale;
        ctx.globalAlpha = op;
        ctx.fillStyle = jitterColor(color, 25, 0.22);
        ctx.save(); ctx.translate(x, y); ctx.rotate(Math.random() * Math.PI);
        ctx.fillRect(-sz / 2, -sz / 2, sz, sz); ctx.restore();
        if (Math.random() < 0.12) {
          ctx.fillStyle = 'rgba(255,255,255,0.95)';
          ctx.fillRect(x - sz * 0.15, y - sz * 1.4, sz * 0.3, sz * 2.8);
          ctx.fillRect(x - sz * 1.4, y - sz * 0.15, sz * 2.8, sz * 0.3);
        }
      }
      ctx.restore();
      break;
    }
    case 'glow': {
      // 빛: 가운데는 거의 흰빛, 바깥은 고른 색으로 번지며 겹칠수록 밝아짐(더하기 혼합)
      const r = size * (0.5 + pr * 0.6);
      const [cr, cg, cb] = hexToRgb(color);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const a = b.alpha * op * (0.25 + pr * 0.5) * 0.35;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      g.addColorStop(0, cssRGBA(Math.min(255, cr + 150), Math.min(255, cg + 150), Math.min(255, cb + 150), a));
      g.addColorStop(0.25, cssRGBA(cr, cg, cb, a * 0.8));
      g.addColorStop(1, cssRGBA(cr, cg, cb, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      break;
    }
    case 'blur': {
      // 흐림: 둘레를 작게 줄였다 다시 키워 그리면 부드럽게 흐려짐 (모든 iPad에서 동작하는 방식)
      const r = Math.max(3, size * (0.4 + pr * 0.5));
      const S = Math.ceil(r * 2), small = Math.max(2, Math.round(S / (3 + pr * 3)));
      if (!stroke.blurBuf) { stroke.blurBuf = document.createElement('canvas'); stroke.blurSmall = document.createElement('canvas'); }
      const big = stroke.blurBuf, sm = stroke.blurSmall;
      big.width = big.height = S; sm.width = sm.height = small;
      const bctx = big.getContext('2d'), sctx = sm.getContext('2d');
      bctx.drawImage(T.drawCanvas, p.x - r, p.y - r, S, S, 0, 0, S, S);
      sctx.imageSmoothingQuality = 'high'; sctx.drawImage(big, 0, 0, small, small);
      ctx.save();
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.clip();
      ctx.globalAlpha = b.alpha * (0.4 + pr * 0.5);
      // 흐려진 그림으로 원래 자리를 바꿈(투명한 곳도 흐려 가장자리가 부드럽게)
      ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = '#000'; ctx.fill();
      ctx.globalCompositeOperation = 'lighter'; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(sm, 0, 0, small, small, p.x - r, p.y - r, S, S);
      ctx.restore();
      break;
    }
    case 'tint': {
      // 밝게·어둡게: 이미 칠한 곳에만(빈 곳은 그대로) 빛·그늘을 얹음
      const r = size * (0.5 + pr * 0.5);
      const [cr, cg, cb] = hexToRgb(o.tint);
      ctx.save();
      ctx.globalCompositeOperation = 'source-atop';
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      g.addColorStop(0, cssRGBA(cr, cg, cb, b.alpha * op * (0.4 + pr))); g.addColorStop(1, cssRGBA(cr, cg, cb, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      break;
    }
    case 'tone': {
      // 스크린톤: 캔버스에 고정된 격자 점 (겹쳐도 줄이 어긋나지 않음). 필압 = 점 크기(명암 단계)
      const r = size * 0.5;
      const scale = Math.max(0.6, Math.max(T.w, T.h) / 1000);
      ctx.save();
      ctx.globalAlpha = op;
      ctx.fillStyle = getTonePattern(ctx, color, Math.max(3, Math.round(3.5 * scale)), Math.round(1 + pr * 5));
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      break;
    }
    case 'scatter': {
      drawNatureShape(ctx, b, p, pr, size, color, op);
      break;
    }
    case 'finger': {
      fingerStamp(ctx, p, size, pr);
      break;
    }
    case 'eraser': {
      const r = size * (o.soft ? (0.5 + pr * 0.5) : 1) / 2 * 1.6;
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      if (!o.soft) {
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

// 밑색 섞기(유화·나이프·오일 파스텔)용: 점마다 GPU에서 픽셀을 읽으면 펜이 버벅이므로
// 128px 타일 단위로 한 번만 읽어 이번 획 동안 재사용
const TILE = 128;
function sampleDrawn(x, y) {
  const xi = Math.round(x), yi = Math.round(y);
  if (xi < 0 || yi < 0 || xi >= T.w || yi >= T.h) return null;
  if (!stroke.tiles) stroke.tiles = new Map();
  const tx = Math.floor(xi / TILE), ty = Math.floor(yi / TILE), key = tx * 100000 + ty;
  let tile = stroke.tiles.get(key);
  if (!tile) {
    const w = Math.min(TILE, T.w - tx * TILE), h = Math.min(TILE, T.h - ty * TILE);
    tile = { w, data: T.draw.getImageData(tx * TILE, ty * TILE, w, h).data };
    stroke.tiles.set(key, tile);
  }
  const q = ((yi - ty * TILE) * tile.w + (xi - tx * TILE)) * 4;
  if (tile.data[q + 3] < 40) return null; // 빈 곳은 섞지 않음
  return [tile.data[q], tile.data[q + 1], tile.data[q + 2]];
}

/* 연필(세워서 그릴 때): 점을 찍어 잇는 대신 '이어진 선'으로 그려 가는 선이 끊기지 않게.
   실제 연필처럼 — 굵기는 심 끝 크기라 필압으로 크게 변하지 않고, 필압은 '진하기'와 '종이 결을 얼마나 메우나'를 바꿈.
   살살 그으면 결의 꼭대기에만 흑연이 묻어 성기고, 꾹 누르면 골까지 메워져 매끈하게 진해짐 */
function drawPencilLine(ctx, b, p1, p2, pr, info, size, first) {
  const o = b.o;
  const ink = inkColor(b);
  const speedFade = 1 - Math.min(0.35, ((info && info.speed) || 0) / 8);
  const wear = pencilWear(b);
  const press = o.fixed ? 0.6 : pr;
  const wmin = o.wmin ?? 0.78;
  // 닳은 심: 더 굵고, 같은 힘이 넓게 퍼져 조금 연함
  const w = o.fixed ? Math.max(0.3, size) : Math.max(0.3, size * (wmin + (1 - wmin) * pr) * (1 + wear));
  const a = Math.min(1, b.alpha * state.brushOpacity * (0.25 + press * 0.95) * speedFade * (1 - wear * 0.2));
  const grain = Math.min(1, Math.max(0, (w - 1.2) / 3));
  ctx.save();
  // 이어지는 마디가 겹쳐 진해지지 않도록 끝은 평평하게(시작점만 둥글게)
  ctx.lineCap = first ? 'round' : 'butt'; ctx.lineJoin = 'round'; ctx.lineWidth = w;
  const line = () => { ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x + (first ? 0.01 : 0), p2.y); ctx.stroke(); };
  const seg = layerMixOn(b) ? () => mixPass(ctx, line) : line;
  // 가는 선이 너무 흐려지지 않도록 굵기가 1px 아래면 진하기를 조금 보정
  const thin = w < 1 ? Math.min(1, 0.6 + w * 0.4) : 1;
  if (grain < 1) { ctx.globalAlpha = a * (1 - grain) * 0.9 * thin * (0.55 + press * 0.45); ctx.strokeStyle = cssColor(ink); seg(); }
  if (grain > 0) { ctx.globalAlpha = a * grain; ctx.strokeStyle = getToothPattern(ctx, ink, b.tooth, (0.5 - press) * 0.4); seg(); }
  // 닳은 심의 가장자리: 결 꼭대기만 스치는 연한 테두리
  if (wear > 0.15 && grain > 0) { ctx.globalAlpha = a * wear * 0.35; ctx.lineWidth = w * (1 + wear * 0.6); ctx.strokeStyle = getToothPattern(ctx, ink, b.tooth, 0.14); seg(); }
  if (o.dust && Math.random() < o.dust) { // 목탄·콩테 가루
    ctx.globalAlpha = 0.5 * state.brushOpacity; ctx.fillStyle = cssColor(ink);
    for (let i = 0; i < 2; i++) ctx.fillRect(p2.x + (Math.random() - 0.5) * w * 3, p2.y + (Math.random() - 0.5) * w * 3, 1.2, 1.2);
  }
  ctx.restore();
}



/* ---- 손가락 문지르기 ----
   실제 손가락처럼: ① 닿은 자리의 '번지는' 재료(연필·목탄·파스텔·젖은 유화)를 묻혀
   ② 끌고 가며 조금씩 내려놓고 ③ 묻은 색은 멀어질수록 줄어듦. 마른 잉크·마커는 거의 묻어나지 않음.
   모두 GPU 캔버스 합성으로만 처리해 iPad에서도 가볍게 */
const fingerTmp = { cur: null, mk: null, tmp: null };
function fcv(name, S) {
  let c = fingerTmp[name];
  if (!c) c = fingerTmp[name] = document.createElement('canvas');
  if (c.width !== S || c.height !== S) { c.width = S; c.height = S; }
  return c;
}
function fingerStamp(ctx, p, size, pr) {
  const r = Math.max(3, size / 2), S = Math.max(4, Math.ceil(r * 2));
  const x0 = p.x - r, y0 = p.y - r;
  const strength = (state.pen.smudgeStrength ?? 60) / 100;
  // 1) 지금 자리의 그림과 번짐 정도
  const cur = fcv('cur', S), cx = cur.getContext('2d');
  cx.globalCompositeOperation = 'copy'; cx.drawImage(T.drawCanvas, x0, y0, S, S, 0, 0, S, S);
  const mk = fcv('mk', S), mx = mk.getContext('2d');
  mx.globalCompositeOperation = 'copy';
  if (T.smap && !T.preview) mx.drawImage(T.smap, x0 / SMAP_SCALE, y0 / SMAP_SCALE, S / SMAP_SCALE, S / SMAP_SCALE, 0, 0, S, S);
  else { mx.fillStyle = '#000'; mx.fillRect(0, 0, S, S); }
  // 손가락 끝 모양: 가운데가 진하고 가장자리가 부드러움, 움직이는 방향으로 약간 길쭉
  mx.globalCompositeOperation = 'destination-in';
  mx.save(); mx.translate(S / 2, S / 2); mx.rotate(stroke.angle); mx.scale(1, 0.82);
  const g = mx.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.55, 'rgba(0,0,0,0.75)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  mx.fillStyle = g; mx.beginPath(); mx.arc(0, 0, r, 0, Math.PI * 2); mx.fill(); mx.restore();
  // pick = 번지는 재료만 골라 낸 지금 자리 그림
  cx.globalCompositeOperation = 'destination-in'; cx.drawImage(mk, 0, 0);
  if (!stroke.fbuf) {
    const b = document.createElement('canvas'); b.width = b.height = S;
    b.getContext('2d').drawImage(cur, 0, 0);
    stroke.fbuf = b; stroke.fload = 1;
    return;
  }
  const buf = stroke.fbuf;
  if (buf.width !== S) { const nb = document.createElement('canvas'); nb.width = nb.height = S; nb.getContext('2d').drawImage(buf, 0, 0, S, S); stroke.fbuf = nb; }
  const B = stroke.fbuf, bx = B.getContext('2d');
  const a = Math.min(0.9, strength * (0.55 + 0.45 * stroke.fload));
  // 2) 손가락이 지나간 자리에서 번지는 재료를 조금 떼어 내고(손가락에 묻음)
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out'; ctx.globalAlpha = a * 0.45;
  ctx.drawImage(mk, x0, y0);
  // 3) 손가락에 묻어 있던 색을 내려놓음
  const tmp = fcv('tmp', S), tx = tmp.getContext('2d');
  tx.globalCompositeOperation = 'copy'; tx.drawImage(B, 0, 0);
  tx.globalCompositeOperation = 'destination-in';
  tx.save(); tx.translate(S / 2, S / 2); tx.rotate(stroke.angle); tx.scale(1, 0.82);
  const g2 = tx.createRadialGradient(0, 0, 0, 0, 0, r);
  g2.addColorStop(0, 'rgba(0,0,0,1)'); g2.addColorStop(0.6, 'rgba(0,0,0,0.7)'); g2.addColorStop(1, 'rgba(0,0,0,0)');
  tx.fillStyle = g2; tx.beginPath(); tx.arc(0, 0, r, 0, Math.PI * 2); tx.fill(); tx.restore();
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = a;
  ctx.drawImage(tmp, x0, y0);
  ctx.restore();
  // 4) 손가락에 묻은 색 갱신: 지금 자리 색을 조금 더 묻히고, 전체는 조금씩 줄어듦(물감이 닳음)
  bx.save();
  // 세게 문지를수록 묻은 색을 오래 들고 가서 길게 끌림
  const k = 0.35 - strength * 0.25;
  bx.globalCompositeOperation = 'destination-out'; bx.globalAlpha = k; bx.fillRect(0, 0, S, S);
  bx.globalCompositeOperation = 'lighter'; bx.globalAlpha = k; bx.drawImage(cur, 0, 0);
  bx.globalCompositeOperation = 'destination-out'; bx.globalAlpha = 0.012; bx.fillRect(0, 0, S, S);
  bx.restore();
  stroke.fload = Math.max(0.2, stroke.fload * 0.994);
}

/* 재료별 번짐 정도 (0 = 안 번짐, 1 = 아주 잘 번짐) */
const SMEAR_BY_ID = {
  charcoal: 1, conte: 0.95, pastel: 1, oil_pastel: 0.7, crayon: 0.55, wax_crayon: 0.35, chalk: 0.95,
  colored_pencil: 0.3, wc_pencil: 0.5, pastel_pencil: 0.8, mech_pencil: 0.7,
  acrylic: 0.25, acrylic_flat: 0.25, gouache: 0.45, knife: 0.85, impasto: 0.8, paint_tube: 0.9, roller: 0.75
};
const SMEAR_BY_ENG = { pencil: 0.85, crayon: 0.5, line: 0.04, nib: 0.04, marker: 0.08, watercolor: 0.18, drybrush: 0.3, bristle: 0.85, airbrush: 0.5, spray: 0.3, sponge: 0.3, scatter: 0.15, glitter: 0.05, glow: 0.4, tone: 0, spatter: 0.15, fill: 0.3, tube: 0.9, roller: 0.75 };
function smearFactor(b) {
  if (b.o && typeof b.o.smear === 'number') return b.o.smear;
  if (b.id in SMEAR_BY_ID) return SMEAR_BY_ID[b.id];
  return SMEAR_BY_ENG[b.eng] ?? 0.5;
}
// 획이 끝나면 이번 획이 바꾼 자리의 번짐 정도를 그 재료 값으로 기록
const NO_SMEAR_UPDATE = new Set(['smudge', 'waterbrush', 'blur', 'tint', 'salt', 'eraser']);
function updateSmudgeMap(L, before, bounds) {
  const b = stroke.brush;
  if (!L || !L.smap || !before || !b || b.erase || NO_SMEAR_UPDATE.has(b.eng)) return;
  const W = state.canvasW, H = state.canvasH, k = SMAP_SCALE;
  const r = bounds || { x: 0, y: 0, w: W, h: H };
  const x = Math.max(0, Math.floor(r.x / k)), y = Math.max(0, Math.floor(r.y / k));
  const w = Math.min(L.smap.width, Math.ceil((r.x + r.w) / k)) - x, h = Math.min(L.smap.height, Math.ceil((r.y + r.h) / k)) - y;
  if (w <= 0 || h <= 0) return;
  const A = document.createElement('canvas'); A.width = w; A.height = h;
  const Bc = document.createElement('canvas'); Bc.width = w; Bc.height = h;
  const ax = A.getContext('2d', { willReadFrequently: true }), bx = Bc.getContext('2d', { willReadFrequently: true });
  ax.drawImage(L.canvas, x * k, y * k, w * k, h * k, 0, 0, w, h);
  bx.drawImage(before, x * k, y * k, w * k, h * k, 0, 0, w, h);
  const da = ax.getImageData(0, 0, w, h).data, db = bx.getImageData(0, 0, w, h).data;
  // 손가락으로 끌어다 놓은 가루는 빈 종이 위에서도 계속 번지게(전에 비어 있던 자리만)
  const finger = b.eng === 'finger';
  const f = Math.round((finger ? 0.85 : smearFactor(b)) * 255);
  const sx = L.smap.getContext('2d', { willReadFrequently: true });
  const cur = sx.getImageData(x, y, w, h), dc = cur.data;
  let changed = false;
  for (let i = 0; i < da.length; i += 4) {
    const d = Math.abs(da[i + 3] - db[i + 3]) + (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2])) * da[i + 3] / 765;
    if (finger) {
      if (da[i + 3] > db[i + 3] + 6 && db[i + 3] < 40 && dc[i + 3] < f) { dc[i + 3] = f; changed = true; }
      continue;
    }
    if (d > 10) {
      // 덮은 정도만큼 새 재료 값으로 (살짝 덮으면 아래 재료 성질이 남음)
      const t = Math.min(1, d / 120);
      dc[i + 3] = Math.round(dc[i + 3] + (f - dc[i + 3]) * t); changed = true;
    }
  }
  if (changed) sx.putImageData(cur, x, y);
}

/* ---- 새 도구 도우미 ---- */
// 고른 색 주변으로 색상(°)·밝기를 조금 흔든 색 (풀·잎·반짝이가 한 색으로 뭉개지지 않게)
function jitterColor(hex, dh, dl) {
  let [r, g, b] = hexToRgb(hex).map(v => v / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0, sat = 0; const l = (mx + mn) / 2;
  if (mx !== mn) { const d = mx - mn; sat = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
  h = (h + (Math.random() * 2 - 1) * dh + 360) % 360;
  const L = Math.min(0.95, Math.max(0.05, l + (Math.random() * 2 - 1) * dl));
  return `hsl(${h.toFixed(0)}, ${(sat * 100).toFixed(0)}%, ${(L * 100).toFixed(0)}%)`;
}
const toneCache = new Map();
function getTonePattern(ctx, color, cell, level) {
  const key = `${color}|${cell}|${level}`;
  if (toneCache.has(key)) return toneCache.get(key);
  if (toneCache.size > 30) toneCache.clear();
  const c = document.createElement('canvas'); c.width = c.height = cell * 2;
  const cx = c.getContext('2d'); cx.fillStyle = cssColor(color);
  const rad = cell * 0.5 * Math.sqrt(level / 6) * 1.05;
  // 45° 엇갈린 격자(만화 망점)
  [[0, 0], [cell, cell], [cell * 2, 0], [0, cell * 2], [cell * 2, cell * 2]].forEach(([x, y]) => { cx.beginPath(); cx.arc(x, y, rad, 0, Math.PI * 2); cx.fill(); });
  const pat = ctx.createPattern(c, 'repeat');
  toneCache.set(key, pat);
  return pat;
}
// 자연 무늬 도장
function drawNatureShape(ctx, b, p, pr, size, color, op) {
  const sh = b.o.shape;
  const R = size * (0.6 + pr * 0.5);
  const rnd = (a, z) => a + Math.random() * (z - a);
  ctx.save();
  ctx.globalAlpha = Math.min(1, b.alpha * op);
  if (sh === 'grass') {
    // 풀잎: 아래 뿌리에서 위로 휘어 오르는 가는 잎 여러 장
    const n = 3 + Math.round(pr * 4);
    for (let i = 0; i < n; i++) {
      const x0 = p.x + rnd(-R * 0.5, R * 0.5), y0 = p.y + rnd(-R * 0.1, R * 0.15);
      const hgt = R * rnd(0.9, 1.9), lean = rnd(-0.6, 0.6) * hgt, w = Math.max(0.8, size * rnd(0.05, 0.1));
      ctx.fillStyle = jitterColor(color, 14, 0.12);
      ctx.beginPath(); ctx.moveTo(x0 - w, y0);
      ctx.quadraticCurveTo(x0 - w * 0.5 + lean * 0.3, y0 - hgt * 0.6, x0 + lean, y0 - hgt);
      ctx.quadraticCurveTo(x0 + w * 0.5 + lean * 0.3, y0 - hgt * 0.6, x0 + w, y0);
      ctx.fill();
    }
  } else if (sh === 'leaf' || sh === 'foliage') {
    const n = sh === 'leaf' ? 1 : 5 + Math.round(pr * 6);
    for (let i = 0; i < n; i++) {
      const spread = sh === 'leaf' ? 0 : R * 0.8;
      const a0 = Math.random() * Math.PI * 2, d0 = spread * Math.sqrt(Math.random());
      const x = p.x + Math.cos(a0) * d0, y = p.y + Math.sin(a0) * d0;
      const L = (sh === 'leaf' ? R * 0.9 : size * rnd(0.12, 0.22)), W = L * rnd(0.35, 0.5);
      const rot = sh === 'leaf' ? stroke.angle + rnd(-1.2, 1.2) + (stroke.t % 2 ? 0.9 : -0.9) : Math.random() * Math.PI * 2;
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
      // 아래쪽(그늘)일수록 어둡게
      const c = sh === 'foliage' ? jitterColor(color, 12, 0.08 + (Math.sin(a0) > 0 ? 0.06 : 0)) : jitterColor(color, 12, 0.1);
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(L * 0.45, -W, L, 0); ctx.quadraticCurveTo(L * 0.45, W, 0, 0); ctx.fill();
      if (sh === 'leaf' && L > 6) { // 잎맥
        ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = Math.max(0.6, L * 0.035);
        ctx.beginPath(); ctx.moveTo(L * 0.05, 0); ctx.lineTo(L * 0.85, 0); ctx.stroke();
      }
      ctx.restore();
    }
  } else if (sh === 'flower') {
    const r = R * rnd(0.35, 0.55), rot = Math.random() * Math.PI;
    ctx.translate(p.x + rnd(-R, R) * 0.6, p.y + rnd(-R, R) * 0.6); ctx.rotate(rot);
    ctx.fillStyle = jitterColor(color, 10, 0.1);
    for (let i = 0; i < 5; i++) {
      ctx.rotate(Math.PI * 2 / 5);
      ctx.beginPath(); ctx.ellipse(r * 0.55, 0, r * 0.5, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#f4c430'; ctx.beginPath(); ctx.arc(0, 0, r * 0.25, 0, Math.PI * 2); ctx.fill();
  } else if (sh === 'cloud') {
    // 구름: 부드러운 덩어리 몇 개. 위는 밝게(고른 색), 아래는 살짝 그늘
    const [cr, cg, cb] = hexToRgb(color);
    for (let i = 0; i < 4; i++) {
      const x = p.x + rnd(-R, R) * 0.7, y = p.y + rnd(-R, R) * 0.35, r = R * rnd(0.4, 0.75);
      const g = ctx.createRadialGradient(x, y - r * 0.3, 0, x, y, r);
      g.addColorStop(0, cssRGBA(cr, cg, cb, 0.9)); g.addColorStop(0.65, cssRGBA(Math.round(cr * 0.9), Math.round(cg * 0.9), Math.round(cb * 0.93), 0.55)); g.addColorStop(1, cssRGBA(cr, cg, cb, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
  } else if (sh === 'star') {
    const x = p.x + rnd(-R, R), y = p.y + rnd(-R, R), r = R * rnd(0.25, 0.8);
    const [cr, cg, cb] = hexToRgb(color);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.3, cssRGBA(cr, cg, cb, 0.35)); g.addColorStop(1, cssRGBA(cr, cg, cb, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath(); // 4갈래 빛
    for (let i = 0; i < 8; i++) { const t = i * Math.PI / 4, q = i % 2 ? r * 0.12 : r; i ? ctx.lineTo(x + Math.cos(t) * q, y + Math.sin(t) * q) : ctx.moveTo(x + q, y); }
    ctx.closePath(); ctx.fill();
  } else if (sh === 'snow') {
    const n = 2 + Math.round(pr * 3);
    ctx.fillStyle = cssColor(color);
    for (let i = 0; i < n; i++) {
      const x = p.x + rnd(-R, R), y = p.y + rnd(-R, R), r = Math.max(0.8, size * rnd(0.02, 0.07));
      ctx.globalAlpha = b.alpha * op * rnd(0.5, 1);
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

/* ---- 실제 연필다움: 흑연색 · 심 닳기 · 최대 진하기 ---- */
// 연필(흑연)은 고른 색이 아니라 등급마다 정해진 은회색. 색연필·목탄 등은 고른 색 그대로
// 색연필은 반투명한 왁스라 겹쳐 칠하면 아래 색과 섞임(노랑 위 파랑 = 초록). 아주 밝은 색(흰색 등)은 덮어 칠함
function layerMixOn(b) {
  if (!b.o.layerMix || state.pen.layerMix === false) return false;
  const [r, g, bl] = hexToRgb(state.color);
  return (r * 0.299 + g * 0.587 + bl * 0.114) < 225;
}
// 섞임 칠: 일부는 곱하기(아래 색과 섞임), 일부는 그냥 덮기 — 같은 색을 여러 번 칠해도 새까매지지 않고 짙은 그 색에 머묾
const MIX_K = 0.6;
function mixPass(ctx, draw) {
  const a = ctx.globalAlpha, op = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = a * MIX_K; draw();
  ctx.globalCompositeOperation = op; ctx.globalAlpha = a * (1 - MIX_K); draw();
  ctx.globalAlpha = a;
}
function inkColor(b) {
  b = b || brushDef();
  return b.o.graphite && state.pen.graphite !== false ? b.o.graphite : state.color;
}
const pencilWearMap = (() => { try { return JSON.parse(localStorage.getItem('aas-wear') || '{}') || {}; } catch (_) { return {}; } })();
function saveWear() { try { localStorage.setItem('aas-wear', JSON.stringify(pencilWearMap)); } catch (_) {} }
function pencilWear(b) {
  if (!b.o.wear || state.pen.leadWear === false || T.preview) return 0;
  return pencilWearMap[b.id] || 0;
}
// 획이 끝나면 그은 거리·필압만큼 심이 닳음 (무른 연필일수록 빨리)
function updatePencilWear(b) {
  if (!b || !b.o.wear || state.pen.leadWear === false || !stroke.wearAdd) return;
  const scale = Math.max(0.6, Math.max(T.w, T.h) / 1000);
  const before = pencilWearMap[b.id] || 0;
  const after = Math.min(1, before + stroke.wearAdd / scale * b.o.wear / 40000);
  pencilWearMap[b.id] = after; saveWear();
  if (before < 0.6 && after >= 0.6 && typeof showToast === 'function') showToast(`${b.name} 심이 뭉툭해졌어요 — 도구함 ✏️ 연필 창에서 '연필 깎기'`, 3200);
}
function sharpenPencil(id) {
  if (id) pencilWearMap[id] = 0; else Object.keys(pencilWearMap).forEach(k => pencilWearMap[k] = 0);
  saveWear();
}
// 같은 연필로 아무리 덧칠해도 등급별 최대 진하기를 넘지 않게 (2H로는 8B만큼 진해지지 않음).
// 이번 획이 진하게 만든 픽셀만 손대고, 원래 더 진했던 픽셀(잉크 등)은 그대로 둔다
function applyDensityCap(layer, before, bounds) {
  const b = stroke.brush;
  if (!b || !b.o.max || b.o.max >= 1 || !before || !layer) return;
  const W = layer.canvas.width, H = layer.canvas.height;
  const r = bounds || { x: 0, y: 0, w: W, h: H };
  const x = Math.max(0, Math.floor(r.x)), y = Math.max(0, Math.floor(r.y));
  const w = Math.min(W, Math.ceil(r.x + r.w)) - x, h = Math.min(H, Math.ceil(r.y + r.h)) - y;
  if (w <= 0 || h <= 0) return;
  const cap = Math.round(b.o.max * 255);
  const img = layer.ctx.getImageData(x, y, w, h), d = img.data;
  const bd = regionOf(before, x, y, w, h).data;
  let changed = false;
  for (let i = 3; i < d.length; i += 4) {
    if (d[i] > cap && d[i] > bd[i]) { d[i] = Math.max(bd[i], cap); changed = true; }
  }
  if (changed) layer.ctx.putImageData(img, x, y);
}

// 펜류: minW(가장 가는 비율) + 필압 영향(pGain) + 속도에 따라 가늘어짐(speedK)
function drawLinear(ctx, b, p1, p2, pr, dist, size, first, info) {
  const o = b.o;
  const speedThin = Math.min(0.6, (((info && info.speed) || 0) / 4) * (o.speedK || 0));
  const targetW = size * ((o.minW ?? 1) + pr * (o.pGain || 0)) * (1 - speedThin);
  stroke.width = first ? targetW * (o.pGain ? 0.6 : 1) : stroke.width + (targetW - stroke.width) * 0.35;
  const w = Math.max(0.3, stroke.width);
  ctx.save();
  ctx.globalAlpha = b.alpha * state.brushOpacity * (w < 1 ? 0.6 + w * 0.4 : 1);
  ctx.strokeStyle = cssColor(state.color);
  // 반투명 펜(볼펜 등)이 마디마다 겹쳐 구슬처럼 진해지지 않도록 시작점만 둥글게
  ctx.lineCap = first || b.alpha >= 1 ? 'round' : 'butt'; ctx.lineJoin = 'round';
  ctx.lineWidth = w;
  ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x + (first ? 0.01 : 0), p2.y); ctx.stroke();
  ctx.restore();
}

// 만년필 캘리그래피: 45° 납작한 펜촉이 지나간 면적을 채움 → 방향에 따라 굵기가 자연스럽게 변함
function drawNib(ctx, b, p1, p2, pr, size) {
  const half = size * (0.3 + pr * 0.7) / 2;
  const a = -Math.PI / 4;
  const nx = Math.cos(a) * half, ny = Math.sin(a) * half;
  ctx.save();
  ctx.globalAlpha = b.alpha * state.brushOpacity;
  ctx.fillStyle = cssColor(state.color);
  ctx.strokeStyle = cssColor(state.color);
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
  const ctx = ctx2d(c, true);
  ctx.drawImage(bgCanvas, 0, 0);
  compositeLayers(ctx);
  return c;
}

function eyedropAt(pt) {
  const x = Math.round(pt.x), y = Math.round(pt.y);
  if (x < 0 || y < 0 || x >= state.canvasW || y >= state.canvasH) return;
  const d = ctx2d(visibleComposite(), true).getImageData(x, y, 1, 1).data;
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
  const ref = ctx2d(visibleComposite(), true).getImageData(0, 0, w, h).data;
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
   도구 선택 UI: 도구함 윗줄 종류 버튼 + 종류별 도구 창
   ========================================================================= */
function catOf(id) { const b = BRUSH_MAP[id]; return b ? b.cat : 'pencil'; }

function selectBrushTool(id) {
  if (!BRUSH_MAP[id]) id = 'pencil_hb';
  const b = BRUSH_MAP[id];
  state.tool = id;
  if (!b.action && !b.erase) state.lastDrawTool = id;
  state.catLast[b.cat] = id;   // 종류 버튼에 '마지막으로 쓴 도구'로 표시
  // 도구마다 투명도 기억
  state.brushOpacity = state.toolOpacity[id] ?? 1;
  $('brushOpacity').value = Math.round(state.brushOpacity * 100);
  if (b.custom && b.custom.color) { colorState.slot = 'main'; setColor(b.custom.color, { keepTool: true }); }
  if (typeof saveSettings === 'function') saveSettings();
  const size = baseSize();
  const slider = $('brushSize');
  slider.disabled = !!b.action;
  slider.value = sizeToSlider(size || 1);
  $('brushSizeVal').textContent = b.action ? '-' : fmtSize(size);
  renderCategoryBar();
  renderToolbox();
  if (id === 'fill') showToast('색칠할 곳을 누르세요. 밑그림의 선을 경계로 채웁니다.');
  if (id === 'eyedropper') showToast('색을 가져올 곳을 누르세요.');
}

/* 도구함 윗줄: 도구 종류 버튼 (항상 같은 자리) */
function renderCategoryBar() {
  const wrap = $('catBar');
  if (!wrap) return;
  wrap.innerHTML = '';
  const curCat = catOf(state.tool);
  const openCat = $('toolboxPanel').classList.contains('hidden') ? null : state.openCat;
  TOOL_CATS.forEach(c => {
    const last = BRUSH_MAP[state.catLast[c.id]] || BRUSHES.find(x => x.cat === c.id);
    const on = c.id === curCat;
    const btn = document.createElement('button');
    btn.className = `cat-btn ${on ? 'on' : ''} ${openCat === c.id ? 'open' : ''}`;
    btn.innerHTML = `${catIcon(c.id)}<span class="cat-name">${c.name}</span><span class="cat-last">${escapeHtml(last.name.replace(/ \(.+\)$/, ''))}</span>`;
    btn.title = `${c.name} — 누르면 종류별 도구 창`;
    btn.onclick = () => openCategory(c.id);
    wrap.appendChild(btn);
  });
}

// 종류 버튼을 누르면: 그 종류의 마지막 도구를 바로 쥐고, 고르는 창을 띄움 (같은 버튼 다시 누르면 닫힘)
function openCategory(catId) {
  const panel = $('toolboxPanel');
  const isOpen = !panel.classList.contains('hidden') && state.openCat === catId;
  const last = state.catLast[catId] && BRUSH_MAP[state.catLast[catId]] ? state.catLast[catId] : BRUSHES.find(x => x.cat === catId).id;
  if (catOf(state.tool) !== catId) selectBrushTool(last);
  if (isOpen) { panel.classList.add('hidden'); renderCategoryBar(); return; }
  state.openCat = catId;
  // 다른 떠 있는 창은 닫기
  ['colorPanel', 'layerPanel', 'penPanel'].forEach(id => $(id).classList.add('hidden'));
  panel.classList.remove('hidden');
  renderToolbox();
  renderCategoryBar();
}
function closeToolbox() { $('toolboxPanel').classList.add('hidden'); renderCategoryBar(); }

/* 종류별 도구 창 */
function renderToolbox() {
  const panel = $('toolboxPanel');
  if (panel.classList.contains('hidden')) return;
  const cat = TOOL_CATS.find(c => c.id === state.openCat) || TOOL_CATS[0];
  $('toolboxTitle').innerHTML = `<span class="inline-flex items-center gap-1.5">${catIcon(cat.id, 'w-5 h-5')}${cat.name}</span>`;
  if ($('toolboxSub')) $('toolboxSub').textContent = cat.id === 'pencil' && state.pen.graphite !== false ? '견본은 연필 등급별 흑연색으로 그려집니다' : '견본은 지금 고른 색으로 그려집니다';
  const body = $('toolboxBody');
  body.innerHTML = '';
  const all = Object.values(BRUSH_MAP).filter(x => x.cat === cat.id);
  const mine = all.filter(x => x.custom), base = all.filter(x => !x.custom);
  const grid = document.createElement('div');
  grid.className = 'grid grid-cols-3 gap-1.5';
  [...mine, ...base].forEach(b => {
    const on = b.id === state.tool;
    const btn = document.createElement('button');
    btn.className = `tool-card relative p-1.5 text-left border-2 ${on ? 'on' : 'border-transparent'}`;
    const prev = document.createElement('canvas');
    prev.width = 220; prev.height = 64;
    prev.className = 'w-full rounded-md bg-[#fbfaf7] block';
    prev.style.aspectRatio = '220 / 64';
    btn.appendChild(prev);
    const label = document.createElement('div');
    label.className = 'text-[11px] font-semibold text-gray-800 mt-1 truncate';
    label.textContent = b.name;
    btn.appendChild(label);
    if (b.hint) {
      const hint = document.createElement('div');
      hint.className = 'text-[10px] text-gray-400 truncate';
      hint.textContent = b.hint;
      btn.appendChild(hint);
    }
    btn.onclick = () => { selectBrushTool(b.id); closeToolbox(); };
    if (b.custom) {
      const del = document.createElement('span');
      del.className = 'absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/50 text-white text-[10px] flex items-center justify-center';
      del.textContent = '✕';
      del.onclick = async (e) => { e.stopPropagation(); if (await askConfirm('내 브러시 삭제', `'${b.name}'을(를) 지울까요?`)) deleteCustomBrush(b.id); };
      btn.appendChild(del);
    }
    grid.appendChild(btn);
    drawBrushPreview(prev, b);
  });
  body.appendChild(grid);
  if (cat.id === 'pencil') {
    // 연필 창: 심 상태(닳음)와 깎기, 흑연색 안내
    const worn = BRUSHES.filter(x => x.cat === 'pencil' && x.o.wear).map(x => ({ b: x, w: pencilWearMap[x.id] || 0 }));
    const cur = worn.find(x => x.b.id === state.tool);
    const pbar = document.createElement('div');
    pbar.className = 'flex items-center gap-2 p-2 rounded-xl bg-gray-50 mt-1.5';
    const wearOn = state.pen.leadWear !== false;
    pbar.innerHTML = `<div class="flex-1 text-[11px] text-gray-700 leading-snug">
        ${wearOn ? (cur ? `<b>${escapeHtml(cur.b.name)} 심</b> ${cur.w < 0.05 ? '뾰족함' : `닳음 ${Math.round(cur.w * 100)}%`}
          <span class="inline-block align-middle w-16 h-1.5 rounded bg-gray-200 ml-1 overflow-hidden"><span class="block h-full bg-gray-600" style="width:${Math.round((cur ? cur.w : 0) * 100)}%"></span></span>` : '샤프는 심이 닳지 않음') : '연필심 닳기 꺼짐'}
        <br/><span class="text-gray-500">${state.pen.graphite !== false ? '연필은 등급별 흑연색으로 그려짐 (색은 색연필에서)' : '연필도 고른 색으로 그림'} · 펜 설정에서 변경</span></div>
      ${wearOn ? '<button id="btnSharpen" class="px-2.5 py-1.5 rounded-lg bg-blue-600 text-white text-[11px] font-semibold shrink-0">✏️ 연필 깎기</button>' : ''}`;
    body.appendChild(pbar);
    const bs = pbar.querySelector('#btnSharpen');
    if (bs) bs.onclick = () => { sharpenPencil(); showToast('연필을 모두 뾰족하게 깎았습니다.'); renderToolbox(); };
  }
  const cur = brushDef();
  if (!cur.action && cur.cat === cat.id) {
    const bar = document.createElement('div');
    bar.className = 'flex items-center gap-2 p-2 rounded-xl bg-blue-50 mt-1';
    bar.innerHTML = `<div class="flex-1 text-[11px] text-blue-900"><b>⭐ 지금 설정을 내 브러시로 저장</b><br/>'${escapeHtml(cur.name)}'의 굵기·투명도(선택하면 색도)를 기억합니다</div>
      <label class="text-[11px] flex items-center gap-1"><input type="checkbox" id="cbKeepColor" class="w-3.5 h-3.5" />색 포함</label>
      <button id="cbSave" class="px-2.5 py-1.5 rounded-lg bg-blue-600 text-white text-[11px] font-semibold">저장</button>`;
    body.appendChild(bar);
    bar.querySelector('#cbSave').onclick = () => {
      renamingLayer = null; renamingProjectId = null;
      pendingBrushKeepColor = bar.querySelector('#cbKeepColor').checked;
      $('renameModal').querySelector('h3').textContent = '내 브러시 이름';
      $('renameInput').value = `${cur.name.replace(/ \(.+\)$/, '')} ${Math.round(baseSize())}`;
      namingBrush = true;
      $('renameModal').classList.remove('hidden');
    };
  }
}

// 도구함의 각 칸에 실제 붓으로 그은 견본을 그린다
const previewGlaze = document.createElement('canvas');
function drawBrushPreview(canvas, b) {
  const ctx = ctx2d(canvas);
  ctx.fillStyle = '#fbfaf7'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (b.action) {
    ctx.font = '28px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(b.icon, canvas.width / 2, canvas.height / 2 + 2);
    return;
  }
  const tmp = document.createElement('canvas'); tmp.width = canvas.width; tmp.height = canvas.height;
  const tctx = ctx2d(tmp, true);
  if (b.erase || ['smudge', 'waterbrush', 'blur', 'tint', 'salt'].includes(b.eng)) {
    // 지우개·문지르기·흐림·밝게/어둡게·소금은 먼저 칠해 둔 위에서 시연
    tctx.fillStyle = state.color.toLowerCase() === '#ffffff' ? '#1c1c1e' : cssColor(state.color);
    tctx.globalAlpha = 0.85; tctx.fillRect(10, 12, canvas.width - 20, canvas.height - 24); tctx.globalAlpha = 1;
    if (['smudge', 'waterbrush', 'blur', 'tint'].includes(b.eng)) { tctx.fillStyle = '#f59e0b'; tctx.fillRect(canvas.width / 2, 12, canvas.width / 2 - 10, canvas.height - 24); }
  }
  const savedTool = state.tool, savedSize = state.toolSizes[b.id];
  T.draw = tctx; T.drawCanvas = tmp; T.glazeCanvas = previewGlaze; T.glaze = ctx2d(previewGlaze);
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
