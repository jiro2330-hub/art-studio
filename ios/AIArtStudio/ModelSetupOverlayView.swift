import SwiftUI

struct ModelSetupOverlayView: View {
    @ObservedObject var manager: ModelDownloadManager
    var onSkipForDrawingOnly: (() -> Void)? = nil

    var body: some View {
        ZStack {
            Color.black.opacity(0.45)
                .ignoresSafeArea()

            VStack(spacing: 20) {
                Image(systemName: "arrow.down.circle.dotted")
                    .font(.system(size: 52))
                    .foregroundStyle(Color.accentColor)

                Text("오프라인 AI 화풍 엔진 다운로드")
                    .font(.title2.bold())

                switch manager.state {
                case .notDownloaded:
                    Text("외부 API 없이 아이패드에서 무제한으로 명화를 그리기 위해 최초 1회 AI 모델(약 1.5GB)을 내려받습니다.\nWi-Fi 환경에서 진행하는 것을 권장합니다.")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)

                    Button {
                        manager.startDownload()
                    } label: {
                        Text("모델 다운로드 시작")
                            .fontWeight(.semibold)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 6)
                    }
                    .buttonStyle(.borderedProminent)

                    if let onSkip = onSkipForDrawingOnly {
                        Button("나중에 받기 (드로잉·윤곽선 연습만 먼저 사용)") {
                            onSkip()
                        }
                        .font(.caption)
                        .foregroundStyle(.secondary)
                    }

                case .downloading(let progress, let downloadedMB, let totalMB):
                    VStack(spacing: 8) {
                        ProgressView(value: progress)
                            .progressViewStyle(.linear)

                        HStack {
                            Text("모델 파일 다운로드 중...")
                            Spacer()
                            if totalMB > 0 {
                                Text(String(format: "%.0f MB / %.0f MB (%.0f%%)", downloadedMB, totalMB, progress * 100))
                                    .monospacedDigit()
                            } else {
                                Text(String(format: "%.0f MB", downloadedMB))
                                    .monospacedDigit()
                            }
                        }
                        .font(.caption)
                        .foregroundStyle(.secondary)
                    }

                    Button("취소", role: .destructive) {
                        manager.cancelDownload()
                    }
                    .buttonStyle(.bordered)

                case .extracting(let progress):
                    VStack(spacing: 8) {
                        ProgressView(value: progress)
                            .progressViewStyle(.linear)

                        HStack {
                            Text("아이패드에 모델 압축 해제 중...")
                            Spacer()
                            Text("\(Int(progress * 100))%")
                                .monospacedDigit()
                        }
                        .font(.caption)
                        .foregroundStyle(.secondary)
                    }

                    Text("앱을 종료하지 말고 잠시만 기다려 주세요.")
                        .font(.caption2)
                        .foregroundStyle(.secondary)

                case .failed(let message):
                    Text(message)
                        .font(.subheadline)
                        .foregroundStyle(.red)
                        .multilineTextAlignment(.center)

                    HStack(spacing: 12) {
                        if let onSkip = onSkipForDrawingOnly {
                            Button("닫기") { onSkip() }
                                .buttonStyle(.bordered)
                        }
                        Button("다시 시도") {
                            manager.startDownload()
                        }
                        .buttonStyle(.borderedProminent)
                    }

                case .ready:
                    EmptyView()
                }
            }
            .padding(28)
            .frame(maxWidth: 440)
            .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 20))
            .shadow(color: .black.opacity(0.2), radius: 16, x: 0, y: 8)
            .padding()
        }
    }
}
