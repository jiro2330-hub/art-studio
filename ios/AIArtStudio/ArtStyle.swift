import SwiftUI

struct ArtStyle: Identifiable, Codable, Hashable {
    let id: String
    let category: String
    let name: String
    let subtitle: String
    let symbol: String
    let colorHex: String
    let prompt: String
    let negativePrompt: String
    let defaultStrength: Float

    var accentColor: Color {
        Color(hex: colorHex)
    }
}

enum StyleRepository {
    static let categories: [String] = [
        "전체",
        "시대별 사조",
        "거장 화가",
        "동양·전통",
        "현대·일러스트"
    ]

    static func loadStyles() -> [ArtStyle] {
        guard let url = Bundle.main.url(forResource: "styles", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let styles = try? JSONDecoder().decode([ArtStyle].self, from: data) else {
            assertionFailure("styles.json 파일을 찾을 수 없거나 파싱에 실패했습니다.")
            return []
        }
        return styles
    }
}

extension Color {
    init(hex: String) {
        let cleaned = hex.trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
        var int: UInt64 = 0
        Scanner(string: cleaned).scanHexInt64(&int)
        let r = Double((int >> 16) & 0xFF) / 255.0
        let g = Double((int >> 8) & 0xFF) / 255.0
        let b = Double(int & 0xFF) / 255.0
        self.init(red: r, green: g, blue: b)
    }
}
