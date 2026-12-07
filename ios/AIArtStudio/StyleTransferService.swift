import Foundation
import CoreML
import UIKit
import StableDiffusion

@MainActor
final class StyleTransferService: ObservableObject {
    @Published var isModelLoaded = false
    @Published var isGenerating = false
    @Published var progress: Double = 0.0
    @Published var statusMessage: String = "AI 모델 준비 대기 중"
    @Published var errorMessage: String? = nil

    private var pipeline: StableDiffusionPipeline?
    private var shouldCancel = false

    func loadModel(from customURL: URL? = nil) async {
        guard !isModelLoaded else { return }

        guard let resourceURL = customURL ?? Bundle.main.url(forResource: "Resources", withExtension: nil) else {
            errorMessage = "모델 폴더를 찾을 수 없습니다. 모델 다운로드가 완료되었는지 확인하세요."
            return
        }

        statusMessage = "AI 모델을 뉴럴 엔진에 불러오는 중..."
        errorMessage = nil

        do {
            let loadedPipeline = try await Task.detached(priority: .userInitiated) { () -> StableDiffusionPipeline in
                let config = MLModelConfiguration()
                config.computeUnits = .cpuAndNeuralEngine

                let pipeline = try StableDiffusionPipeline(
                    resourcesAt: resourceURL,
                    controlNet: [],
                    configuration: config,
                    disableSafety: true,
                    reduceMemory: true
                )
                try pipeline.loadResources()
                return pipeline
            }.value

            self.pipeline = loadedPipeline
            self.isModelLoaded = true
            self.statusMessage = "모델 준비 완료"
        } catch {
            self.errorMessage = "모델 로드 실패: \(error.localizedDescription)"
            self.statusMessage = "로드 오류"
        }
    }

    func transformImage(
        sourceImage: UIImage,
        prompt: String,
        negativePrompt: String = "photograph, photorealistic, 3d render, blurry, deformed face, watermark, text, low quality",
        strength: Float = 0.58,
        stepCount: Int = 20,
        guidanceScale: Float = 7.5,
        modelURL: URL? = nil
    ) async -> UIImage? {
        if !isModelLoaded {
            await loadModel(from: modelURL)
        }
        guard let activePipeline = pipeline else { return nil }

        guard let resizedCGImage = resizeToExactPixels(image: sourceImage, targetSize: CGSize(width: 512, height: 512)) else {
            errorMessage = "입력 이미지 변환에 실패했습니다."
            return nil
        }

        isGenerating = true
        shouldCancel = false
        progress = 0.0
        statusMessage = "화풍 변환 시작..."
        errorMessage = nil

        defer {
            isGenerating = false
        }

        do {
            var config = StableDiffusionPipeline.Configuration(prompt: prompt)
            config.negativePrompt = negativePrompt
            config.startingImage = resizedCGImage
            config.strength = min(max(strength, 0.1), 0.95)
            config.stepCount = stepCount
            config.guidanceScale = guidanceScale
            config.schedulerType = .dpmSolverMultistepScheduler
            config.seed = UInt32.random(in: 0...UInt32.max)
            config.imageCount = 1

            let generatedCGImage: CGImage? = try await Task.detached(priority: .userInitiated) { [weak self] in
                let images = try activePipeline.generateImages(configuration: config) { stepProgress in
                    let current = stepProgress.step + 1
                    let total = stepProgress.stepCount
                    let ratio = Double(current) / Double(max(total, 1))

                    Task { @MainActor in
                        self?.progress = ratio
                        self?.statusMessage = "화풍 그리는 중... (\(current)/\(total))"
                    }

                    let isCancelled = DispatchQueue.main.sync { self?.shouldCancel ?? false }
                    return !isCancelled
                }
                return images.first ?? nil
            }.value

            if shouldCancel {
                statusMessage = "변환이 취소되었습니다."
                return nil
            }

            guard let cgImage = generatedCGImage else {
                errorMessage = "이미지를 생성하지 못했습니다."
                return nil
            }

            statusMessage = "변환 완료"
            return restoreAspectRatio(generated: UIImage(cgImage: cgImage), originalSize: sourceImage.size)
        } catch {
            errorMessage = "변환 오류: \(error.localizedDescription)"
            statusMessage = "변환 실패"
            return nil
        }
    }

    func cancelGeneration() {
        shouldCancel = true
        statusMessage = "취소 중..."
    }

    func unloadModel() {
        pipeline?.unloadResources()
        pipeline = nil
        isModelLoaded = false
        statusMessage = "메모리 해제됨"
    }

    private func resizeToExactPixels(image: UIImage, targetSize: CGSize) -> CGImage? {
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1.0
        format.opaque = true

        let renderer = UIGraphicsImageRenderer(size: targetSize, format: format)
        let resized = renderer.image { _ in
            image.draw(in: CGRect(origin: .zero, size: targetSize))
        }
        return resized.cgImage
    }

    private func restoreAspectRatio(generated: UIImage, originalSize: CGSize) -> UIImage {
        let maxSide: CGFloat = 1024
        let ratio = min(maxSide / max(originalSize.width, 1), maxSide / max(originalSize.height, 1))
        let restoredSize = CGSize(
            width: round(originalSize.width * ratio),
            height: round(originalSize.height * ratio)
        )

        let format = UIGraphicsImageRendererFormat()
        format.scale = 1.0
        let renderer = UIGraphicsImageRenderer(size: restoredSize, format: format)
        return renderer.image { _ in
            generated.draw(in: CGRect(origin: .zero, size: restoredSize))
        }
    }
}
