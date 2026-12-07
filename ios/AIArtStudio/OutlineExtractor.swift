import UIKit
import CoreImage

enum OutlineMode: String, CaseIterable, Identifiable {
    case pencil = "연필 밑그림"
    case ink = "잉크 윤곽선"

    var id: String { rawValue }
}

final class OutlineExtractor {
    static let shared = OutlineExtractor()
    private let context = CIContext(options: [.useSoftwareRenderer: false])

    private init() {}

    func extractOutline(from image: UIImage, mode: OutlineMode, intensity: Double = 0.5) -> UIImage? {
        guard let ciImage = CIImage(image: image) else { return nil }
        let extent = ciImage.extent
        let outputCIImage: CIImage

        switch mode {
        case .pencil:
            let gray = ciImage.applyingFilter("CIPhotoEffectMono")
            let inverted = gray.applyingFilter("CIColorInvert")
            let blurRadius = 2.0 + (intensity * 12.0)
            let blurred = inverted
                .clampedToExtent()
                .applyingFilter("CIGaussianBlur", parameters: [kCIInputRadiusKey: blurRadius])
                .cropped(to: extent)

            let dodged = blurred.applyingFilter(
                "CIColorDodgeBlendMode",
                parameters: [kCIInputBackgroundImageKey: gray]
            )

            outputCIImage = dodged.applyingFilter("CIColorControls", parameters: [
                kCIInputContrastKey: 1.15,
                kCIInputBrightnessKey: 0.0
            ])

        case .ink:
            let edgeStrength = 0.5 + (intensity * 2.5)
            let lineOverlay = ciImage.applyingFilter("CILineOverlay", parameters: [
                "inputNRNoiseLevel": 0.07,
                "inputNRSharpness": 0.71,
                "inputEdgeIntensity": edgeStrength,
                "inputThreshold": 0.12,
                "inputContrast": 50.0
            ])

            let whiteBackground = CIImage(color: .white).cropped(to: extent)
            outputCIImage = lineOverlay.composited(over: whiteBackground)
        }

        guard let cgImage = context.createCGImage(outputCIImage, from: extent) else { return nil }
        return UIImage(cgImage: cgImage, scale: image.scale, orientation: image.imageOrientation)
    }
}
