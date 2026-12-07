import Foundation
import UIKit
import PencilKit

struct DrawingProject: Identifiable, Codable, Hashable {
    let id: UUID
    var title: String
    let createdAt: Date
    var updatedAt: Date
    var selectedStyleId: String?
    var strength: Float
    var isOutlineMode: Bool
    var outlineOpacity: Double
    var savedCanvasWidth: CGFloat
    var savedCanvasHeight: CGFloat

    var formattedDate: String {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "ko_KR")
        formatter.dateFormat = "yyyy.MM.dd HH:mm"
        return formatter.string(from: updatedAt)
    }
}

struct LoadedProjectData {
    let project: DrawingProject
    let originalImage: UIImage?
    let transformedImage: UIImage?
    let drawing: PKDrawing
}

@MainActor
final class ProjectStorageManager: ObservableObject {
    @Published var projects: [DrawingProject] = []

    private let fm = FileManager.default
    private let rootURL: URL

    init() {
        let documents = fm.urls(for: .documentDirectory, in: .userDomainMask).first!
        self.rootURL = documents.appendingPathComponent("Projects", isDirectory: true)

        if !fm.fileExists(atPath: rootURL.path) {
            try? fm.createDirectory(at: rootURL, withIntermediateDirectories: true)
        }

        refreshProjects()
    }

    private func projectFolderURL(for id: UUID) -> URL {
        rootURL.appendingPathComponent(id.uuidString, isDirectory: true)
    }

    func refreshProjects() {
        guard let folderURLs = try? fm.contentsOfDirectory(
            at: rootURL,
            includingPropertiesForKeys: nil,
            options: .skipsHiddenFiles
        ) else {
            projects = []
            return
        }

        var loaded: [DrawingProject] = []
        let decoder = JSONDecoder()

        for folder in folderURLs {
            let metaURL = folder.appendingPathComponent("metadata.json")
            if let data = try? Data(contentsOf: metaURL),
               let project = try? decoder.decode(DrawingProject.self, from: data) {
                loaded.append(project)
            }
        }

        self.projects = loaded.sorted { $0.updatedAt > $1.updatedAt }
    }

    @discardableResult
    func saveProject(
        existingID: UUID?,
        title: String,
        originalImage: UIImage?,
        transformedImage: UIImage?,
        drawing: PKDrawing,
        canvasBoundsSize: CGSize,
        selectedStyleId: String?,
        strength: Float,
        isOutlineMode: Bool,
        outlineOpacity: Double
    ) throws -> DrawingProject {
        let id = existingID ?? UUID()
        let folder = projectFolderURL(for: id)

        if !fm.fileExists(atPath: folder.path) {
            try fm.createDirectory(at: folder, withIntermediateDirectories: true)
        }

        let now = Date()
        let existingCreatedAt = projects.first(where: { $0.id == id })?.createdAt ?? now

        let project = DrawingProject(
            id: id,
            title: title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? "무제 작품" : title,
            createdAt: existingCreatedAt,
            updatedAt: now,
            selectedStyleId: selectedStyleId,
            strength: strength,
            isOutlineMode: isOutlineMode,
            outlineOpacity: outlineOpacity,
            savedCanvasWidth: max(canvasBoundsSize.width, 1),
            savedCanvasHeight: max(canvasBoundsSize.height, 1)
        )

        let originalURL = folder.appendingPathComponent("original.jpg")
        if let orig = originalImage, let data = orig.jpegData(compressionQuality: 0.9) {
            try data.write(to: originalURL, options: .atomic)
        }

        let transformedURL = folder.appendingPathComponent("transformed.jpg")
        if let trans = transformedImage, trans !== originalImage,
           let data = trans.jpegData(compressionQuality: 0.9) {
            try data.write(to: transformedURL, options: .atomic)
        } else if fm.fileExists(atPath: transformedURL.path) {
            try? fm.removeItem(at: transformedURL)
        }

        let drawingURL = folder.appendingPathComponent("drawing.pkdrawing")
        try drawing.dataRepresentation().write(to: drawingURL, options: .atomic)

        if let thumb = makeThumbnail(
            background: transformedImage ?? originalImage,
            drawing: drawing,
            canvasSize: canvasBoundsSize
        ), let thumbData = thumb.jpegData(compressionQuality: 0.78) {
            let thumbURL = folder.appendingPathComponent("thumbnail.jpg")
            try thumbData.write(to: thumbURL, options: .atomic)
        }

        let metaURL = folder.appendingPathComponent("metadata.json")
        let encoded = try JSONEncoder().encode(project)
        try encoded.write(to: metaURL, options: .atomic)

        refreshProjects()
        return project
    }

    func loadProject(_ project: DrawingProject) -> LoadedProjectData {
        let folder = projectFolderURL(for: project.id)

        let origURL = folder.appendingPathComponent("original.jpg")
        let transURL = folder.appendingPathComponent("transformed.jpg")
        let drawingURL = folder.appendingPathComponent("drawing.pkdrawing")

        let origImage = (try? Data(contentsOf: origURL)).flatMap { UIImage(data: $0) }
        let transImage = (try? Data(contentsOf: transURL)).flatMap { UIImage(data: $0) }

        var loadedDrawing = PKDrawing()
        if let drawingData = try? Data(contentsOf: drawingURL),
           let parsed = try? PKDrawing(data: drawingData) {
            loadedDrawing = parsed
        }

        return LoadedProjectData(
            project: project,
            originalImage: origImage,
            transformedImage: transImage ?? origImage,
            drawing: loadedDrawing
        )
    }

    func loadThumbnail(for id: UUID) -> UIImage? {
        let thumbURL = projectFolderURL(for: id).appendingPathComponent("thumbnail.jpg")
        guard let data = try? Data(contentsOf: thumbURL) else { return nil }
        return UIImage(data: data)
    }

    func renameProject(_ project: DrawingProject, newTitle: String) {
        let trimmed = newTitle.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }

        var updated = project
        updated.title = trimmed
        updated.updatedAt = Date()

        let metaURL = projectFolderURL(for: project.id).appendingPathComponent("metadata.json")
        if let encoded = try? JSONEncoder().encode(updated) {
            try? encoded.write(to: metaURL, options: .atomic)
            refreshProjects()
        }
    }

    func deleteProject(_ project: DrawingProject) {
        try? fm.removeItem(at: projectFolderURL(for: project.id))
        refreshProjects()
    }

    private func makeThumbnail(background: UIImage?, drawing: PKDrawing, canvasSize: CGSize) -> UIImage? {
        let baseSize = background?.size ?? (canvasSize.width > 0 ? canvasSize : CGSize(width: 400, height: 300))
        let maxSide: CGFloat = 480
        let scale = min(maxSide / max(baseSize.width, 1), maxSide / max(baseSize.height, 1), 1.0)
        let targetSize = CGSize(width: round(baseSize.width * scale), height: round(baseSize.height * scale))

        let format = UIGraphicsImageRendererFormat()
        format.scale = 1.0
        let renderer = UIGraphicsImageRenderer(size: targetSize, format: format)

        return renderer.image { context in
            let rect = CGRect(origin: .zero, size: targetSize)
            UIColor.white.setFill()
            context.fill(rect)

            background?.draw(in: rect)

            if canvasSize.width > 0, canvasSize.height > 0 {
                let unzoomedRect = CGRect(origin: .zero, size: canvasSize)
                let drawingScale = targetSize.width / canvasSize.width
                let strokeImage = drawing.image(from: unzoomedRect, scale: drawingScale)
                strokeImage.draw(in: rect)
            }
        }
    }
}
