import SwiftUI
import PencilKit

final class ZoomableCanvasContainerView: UIView {
    let imageView = UIImageView()
    let canvasView: PKCanvasView
    private var lastBoundsSize: CGSize = .zero

    init(canvasView: PKCanvasView) {
        self.canvasView = canvasView
        super.init(frame: .zero)

        clipsToBounds = true
        backgroundColor = .white

        imageView.contentMode = .scaleToFill
        imageView.clipsToBounds = true
        addSubview(imageView)

        canvasView.backgroundColor = .clear
        canvasView.isOpaque = false
        canvasView.minimumZoomScale = 1.0
        canvasView.maximumZoomScale = 6.0
        canvasView.bouncesZoom = true
        canvasView.showsHorizontalScrollIndicator = false
        canvasView.showsVerticalScrollIndicator = false
        addSubview(canvasView)
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) has not been implemented")
    }

    override func layoutSubviews() {
        super.layoutSubviews()

        if bounds.size != lastBoundsSize && bounds.size.width > 0 && bounds.size.height > 0 {
            lastBoundsSize = bounds.size
            canvasView.frame = bounds
            canvasView.zoomScale = 1.0
            canvasView.contentOffset = .zero
            canvasView.contentSize = bounds.size
        }

        syncBackgroundImageFrame()
    }

    func syncBackgroundImageFrame() {
        let scale = canvasView.zoomScale
        let offset = canvasView.contentOffset
        let baseSize = bounds.size

        imageView.frame = CGRect(
            x: -offset.x,
            y: -offset.y,
            width: baseSize.width * scale,
            height: baseSize.height * scale
        )
    }
}

struct ZoomablePencilCanvasView: UIViewRepresentable {
    @Binding var canvasView: PKCanvasView
    var backgroundImage: UIImage?
    var imageOpacity: Double = 1.0
    @Binding var isToolPickerVisible: Bool
    @Binding var currentZoomScale: CGFloat
    var isPencilOnly: Bool = false

    func makeCoordinator() -> Coordinator {
        Coordinator(self)
    }

    func makeUIView(context: Context) -> ZoomableCanvasContainerView {
        let container = ZoomableCanvasContainerView(canvasView: canvasView)
        context.coordinator.container = container

        canvasView.delegate = context.coordinator
        canvasView.drawingPolicy = isPencilOnly ? .pencilOnly : .anyInput

        let toolPicker = context.coordinator.toolPicker
        toolPicker.setVisible(isToolPickerVisible, forFirstResponder: canvasView)
        toolPicker.addObserver(canvasView)
        canvasView.becomeFirstResponder()

        return container
    }

    func updateUIView(_ uiView: ZoomableCanvasContainerView, context: Context) {
        context.coordinator.parent = self

        if uiView.imageView.image !== backgroundImage {
            uiView.imageView.image = backgroundImage
        }
        uiView.imageView.alpha = imageOpacity

        let targetPolicy: PKCanvasViewDrawingPolicy = isPencilOnly ? .pencilOnly : .anyInput
        if canvasView.drawingPolicy != targetPolicy {
            canvasView.drawingPolicy = targetPolicy
        }

        let toolPicker = context.coordinator.toolPicker
        toolPicker.setVisible(isToolPickerVisible, forFirstResponder: canvasView)
        if isToolPickerVisible && !canvasView.isFirstResponder {
            canvasView.becomeFirstResponder()
        }

        uiView.syncBackgroundImageFrame()
    }

    class Coordinator: NSObject, PKCanvasViewDelegate {
        var parent: ZoomablePencilCanvasView
        weak var container: ZoomableCanvasContainerView?
        let toolPicker = PKToolPicker()

        init(_ parent: ZoomablePencilCanvasView) {
            self.parent = parent
        }

        func scrollViewDidZoom(_ scrollView: UIScrollView) {
            container?.syncBackgroundImageFrame()
            let scale = scrollView.zoomScale
            DispatchQueue.main.async {
                self.parent.currentZoomScale = scale
            }
        }

        func scrollViewDidScroll(_ scrollView: UIScrollView) {
            container?.syncBackgroundImageFrame()
        }
    }
}
