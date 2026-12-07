import SwiftUI

struct BeforeAfterComparisonView: View {
    let beforeImage: UIImage
    let afterImage: UIImage

    @State private var sliderPosition: CGFloat = 0.5
    @State private var isDragging: Bool = false

    var body: some View {
        GeometryReader { geo in
            let width = max(geo.size.width, 1)
            let height = max(geo.size.height, 1)
            let splitX = width * sliderPosition

            ZStack {
                Image(uiImage: afterImage)
                    .resizable()
                    .scaledToFit()
                    .frame(width: width, height: height)

                Image(uiImage: beforeImage)
                    .resizable()
                    .scaledToFit()
                    .frame(width: width, height: height)
                    .mask(
                        HStack(spacing: 0) {
                            Rectangle()
                                .frame(width: splitX)
                            Spacer(minLength: 0)
                        }
                    )

                VStack {
                    HStack {
                        if sliderPosition > 0.15 {
                            labelBadge("원본")
                        }
                        Spacer()
                        if sliderPosition < 0.85 {
                            labelBadge("AI 명화")
                        }
                    }
                    .padding(12)
                    Spacer()
                }
                .allowsHitTesting(false)

                ZStack {
                    Rectangle()
                        .fill(Color.white)
                        .frame(width: 2.5)
                        .shadow(color: .black.opacity(0.45), radius: 3, x: 0, y: 0)

                    Circle()
                        .fill(Color.white)
                        .frame(width: isDragging ? 46 : 40, height: isDragging ? 46 : 40)
                        .shadow(color: .black.opacity(0.35), radius: 5, x: 0, y: 2)
                        .overlay(
                            Image(systemName: "chevron.left.chevron.right")
                                .font(.system(size: 14, weight: .bold))
                                .foregroundStyle(.black.opacity(0.8))
                        )
                        .animation(.spring(response: 0.2, dampingFraction: 0.7), value: isDragging)
                }
                .position(x: splitX, y: height / 2)
                .allowsHitTesting(false)
            }
            .contentShape(Rectangle())
            .gesture(
                DragGesture(minimumDistance: 0)
                    .onChanged { value in
                        isDragging = true
                        let ratio = value.location.x / width
                        sliderPosition = min(max(ratio, 0.0), 1.0)
                    }
                    .onEnded { _ in
                        isDragging = false
                    }
            )
            .onTapGesture(count: 2) {
                withAnimation(.spring(response: 0.3, dampingFraction: 0.8)) {
                    sliderPosition = 0.5
                }
            }
        }
    }

    private func labelBadge(_ title: String) -> some View {
        Text(title)
            .font(.caption.weight(.semibold))
            .foregroundStyle(.white)
            .padding(.horizontal, 10)
            .padding(.vertical, 5)
            .background(.black.opacity(0.55), in: Capsule())
    }
}
