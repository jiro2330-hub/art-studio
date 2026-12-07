# 🎨 AI 아트 스튜디오

사진을 찍어서 **초안(밑그림)** 을 만들어 따라 그리거나, 기기 안에서 도는 **AI가 그림으로 완성**해 주는 iPad용 그림 웹앱입니다.
서버나 유료 AI API 없이 브라우저 안에서 모두 동작하고, 한 번 설치하면 인터넷 없이도 쓸 수 있습니다.

## 주요 기능

**초안 모드** — 사진을 4단계 밑그림으로
1. 형태: 큰 덩어리만 남긴 단순화 실루엣
2. 윤곽선: 연필 스케치 / 잉크 윤곽선
3. 명암: 3~6단계 명도 지도
4. 색 영역: 사진에서 뽑은 4~12색 색칠 지도 (채우기 도구와 함께 컬러링북처럼)

격자(3×3~8×8), 참고 사진 미니뷰, 밑그림 투명도 조절 포함.

**완성 (AI 화풍)** — Magenta 임의 화풍 변환 신경망(TensorFlow.js)
- 30가지 화풍 프리셋 + **내 그림으로**(갖고 있는 그림 사진의 화풍으로 변환)
- 신경망 없이 즉시 바뀌는 빠른 필터 모드

**미술 도구 22종** — 🎨 도구함
- 연필·건식: HB·4B 연필, 색연필, 목탄, 크레파스, 소프트 파스텔 (종이 결, 펜슬 기울이면 음영)
- 펜·잉크: 피그먼트 라이너, 만년필(캘리), 붓펜, 마커, 형광펜
- 물감 붓: 수채, 유화(색 섞임), 아크릴·과슈, 페인팅 나이프, 에어브러시, 스프레이
- 특수: 문지르기, 채우기, 스포이트 / 지우개, 떡지우개

**기타**
- 배경 보기: 배경 보임 → 흐리게 → **내 그림만** (사진·화풍·밑그림을 숨기고 내 그림만 보기·저장)
- 애플 펜슬 필압·기울기, 펜슬 전용 모드, 두 손가락 확대/이동, 실행 취소 20단계
- 원본 비교 슬라이더, 내 갤러리(기기 저장), 사진 색 팔레트, iPad 공유 시트로 사진 앱 저장

## GitHub Pages로 배포하기

1. 이 폴더의 파일을 저장소 **맨 위(root)** 에 올립니다. (`index.html`이 저장소 첫 화면에 보여야 합니다)
2. 저장소 **Settings → Pages**
3. **Source: Deploy from a branch**, **Branch: `main` / `(root)`** → Save
4. 1~2분 뒤 `https://<아이디>.github.io/<저장소이름>/` 주소가 생깁니다.

## iPad에 설치하기

1. 위 주소를 iPad **Safari**로 엽니다.
2. 공유 버튼 → **홈 화면에 추가**
3. 처음 한 번 AI 화풍을 실행해 두면, 이후 인터넷 없이 동작합니다.

## PC에서 시험하기

`index.html`을 더블클릭하면 AI가 동작하지 않습니다(브라우저 보안 제한). Windows에서는 `로컬실행.bat`을 실행한 뒤 http://localhost:8765 를 여세요(Python 필요).

## 업데이트할 때

파일을 고친 뒤 **`sw.js` 맨 위의 `CACHE = 'ai-art-studio-v3'` 숫자를 올려야** 이미 설치된 iPad가 새 버전을 받습니다.

`index.html`이나 `*.js`에 새 Tailwind 클래스를 쓰면 `app.css`를 다시 만들어야 합니다:

```bash
npm i -D tailwindcss@3
npx tailwindcss -c tailwind.config.js -i tailwind.input.css -o app.css --minify
```

## 파일 구성

| 파일 | 내용 |
|---|---|
| `index.html` | 화면 |
| `app.js` | 사진·초안·AI 화풍·갤러리 등 전체 로직 |
| `brushes.js` | 붓·미술 도구 엔진 |
| `app.css` | 미리 빌드한 Tailwind 스타일 |
| `sw.js` | 오프라인 캐시 (서비스 워커) |
| `manifest.webmanifest`, `icons/` | 홈 화면 설치 정보 |
| `vendor/tf.min.js` | TensorFlow.js 4.22 |
| `models/` | 화풍 변환 모델 (약 12MB) |
| `ios/` | 같은 앱의 SwiftUI 버전 (iPad 네이티브, Mac+Xcode 필요, 웹 버전과는 별개 — `ios/README.md` 참고) |

## 라이선스

- 화풍 변환 모델: Google Magenta의 [arbitrary image stylization](https://github.com/magenta/magenta/tree/main/magenta/models/arbitrary_image_stylization)을 [reiinakano](https://github.com/reiinakano/arbitrary-image-stylization-tfjs)가 TensorFlow.js로 변환한 것 — Apache License 2.0 (`models/LICENSE-Apache-2.0.txt`)
- TensorFlow.js — Apache License 2.0

## 한계

- AI는 사진 구도를 유지한 채 붓질·색감을 바꿉니다. 사진에 없는 것을 새로 그려 넣지는 않습니다.
- 30가지 프리셋은 앱이 직접 만든 견본 기준이라 실제 명화와 똑같지는 않습니다. 비슷하게 하려면 **내 그림으로**를 쓰세요.
- 고화질(768px) 변환은 오래된 iPad에서 느릴 수 있습니다.
