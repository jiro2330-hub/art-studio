# AI 아트 스튜디오 (iPadOS 오프라인 AI 화풍 변환 · 드로잉 앱)

외부 API 비용 없이 아이패드 기기 자체 성능(Apple Core ML)으로 사진을 세계 30종의 명화·시대별 화풍으로 변환하고, 애플 펜슬 드로잉 및 윤곽선 트레이싱 연습을 할 수 있는 SwiftUI 앱 소스 패키지입니다.

## 포함된 파일 구성
- `AIArtStudioApp.swift`: 앱 진입점
- `ContentView.swift`: 모든 기능이 통합된 메인 작업 화면
- `ArtStyle.swift` / `styles.json`: 세계 미술 사조·거장 화가·동양 전통·현대 일러스트 30종 프리셋
- `StyleTransferService.swift`: Apple `ml-stable-diffusion` Core ML Image-to-Image 엔진 (6GB RAM 최적화)
- `ZoomablePencilCanvasView.swift`: 최대 600% 확대·축소 동기화 애플 펜슬 캔버스
- `OutlineExtractor.swift`: 연필 밑그림 / 잉크 윤곽선 트레이싱 추출기 (Core Image)
- `BeforeAfterComparisonView.swift`: 원본 ↔ AI 명화 실시간 좌우 비교 슬라이더
- `ModelDownloadManager.swift` / `ModelSetupOverlayView.swift`: 앱 최초 실행 시 모델 ZIP 다운로드 및 압축 해제
- `ProjectStorageManager.swift` / `GallerySheetView.swift`: 작업 프로젝트 저장·불러오기·이어 그리기 갤러리
- `CameraPicker.swift`: 앱 내 카메라 촬영 래퍼

## Xcode 빌드 및 아이패드 설치 절차 (5단계)

1. **Xcode 새 프로젝트 생성**
   - Mac에서 Xcode 실행 → `File > New > Project...` → **iOS App** 선택
   - Interface: `SwiftUI`, Language: `Swift`, Minimum Deployments: **iPadOS 17.0**
2. **소스 파일 추가**
   - 기본 생성된 `ContentView.swift`를 삭제하고, 이 압축 파일의 `AIArtStudio/` 폴더 내 모든 `.swift` 파일과 `styles.json`을 Xcode 프로젝트로 드래그해 추가합니다 (`Copy items if needed` 및 Target Membership 체크).
3. **Swift Package 2개 추가 (`File > Add Package Dependencies...`)**
   - `https://github.com/apple/ml-stable-diffusion` → `StableDiffusion` 선택
   - `https://github.com/weichsel/ZIPFoundation` → `ZIPFoundation` 선택
4. **필수 권한 및 메모리 설정**
   - `Targets > Signing & Capabilities > + Capability`에서 **`Increased Memory Limit`** 추가 (6GB RAM 아이패드 프로 4세대 필수)
   - `Targets > Info`에 `Privacy - Camera Usage Description` 및 `Privacy - Photo Library Additions Usage Description` 추가 (`Info_Permissions_Reference.plist` 참고)
5. **모델 다운로드 URL 연결 및 실기기 빌드**
   - `ModelDownloadManager.swift` 상단의 `modelZipURL`에 Cloudflare R2 또는 Hugging Face에 올린 `dreamshaper8_coreml_6bit.zip` 직접 링크를 입력합니다.
   - 아이패드를 Mac에 케이블로 연결하고 빌드(⌘R)합니다. (모델을 아직 올리지 않았다면 앱 첫 화면에서 **'나중에 받기'**를 눌러 드로잉·윤곽선 연습·갤러리 기능부터 즉시 테스트할 수 있습니다.)
