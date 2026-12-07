import SwiftUI

struct GallerySheetView: View {
    @ObservedObject var manager: ProjectStorageManager
    let currentProjectID: UUID?
    let onSelectProject: (DrawingProject) -> Void
    let onStartNewProject: () -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var renamingProject: DrawingProject? = nil
    @State private var renameText: String = ""

    private let columns = [
        GridItem(.adaptive(minimum: 200, maximum: 240), spacing: 18)
    ]

    var body: some View {
        NavigationStack {
            Group {
                if manager.projects.isEmpty {
                    ContentUnavailableView(
                        "저장된 작품이 없습니다",
                        systemImage: "photo.stack",
                        description: Text("사진을 명화로 바꾸거나 펜슬로 그린 뒤 상단의 '임시 저장'을 눌러 보관해 보세요.")
                    )
                } else {
                    ScrollView {
                        LazyVGrid(columns: columns, spacing: 20) {
                            ForEach(manager.projects) { project in
                                ProjectGridCard(
                                    project: project,
                                    thumbnail: manager.loadThumbnail(for: project.id),
                                    isCurrent: project.id == currentProjectID
                                )
                                .onTapGesture {
                                    onSelectProject(project)
                                    dismiss()
                                }
                                .contextMenu {
                                    Button {
                                        renamingProject = project
                                        renameText = project.title
                                    } label: {
                                        Label("이름 변경", systemImage: "pencil")
                                    }

                                    Button(role: .destructive) {
                                        manager.deleteProject(project)
                                    } label: {
                                        Label("삭제", systemImage: "trash")
                                    }
                                }
                            }
                        }
                        .padding(24)
                    }
                }
            }
            .navigationTitle("내 갤러리 (\(manager.projects.count))")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button("닫기") { dismiss() }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        onStartNewProject()
                        dismiss()
                    } label: {
                        Label("새 작업", systemImage: "plus")
                            .fontWeight(.semibold)
                    }
                }
            }
            .alert("작품 이름 변경", isPresented: Binding(
                get: { renamingProject != nil },
                set: { if !$0 { renamingProject = nil } }
            )) {
                TextField("작품 이름", text: $renameText)
                Button("취소", role: .cancel) { renamingProject = nil }
                Button("저장") {
                    if let target = renamingProject {
                        manager.renameProject(target, newTitle: renameText)
                    }
                    renamingProject = nil
                }
            }
        }
    }
}

private struct ProjectGridCard: View {
    let project: DrawingProject
    let thumbnail: UIImage?
    let isCurrent: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            ZStack(alignment: .topTrailing) {
                RoundedRectangle(cornerRadius: 12)
                    .fill(Color(uiColor: .secondarySystemBackground))
                    .aspectRatio(4 / 3, contentMode: .fit)
                    .overlay {
                        if let image = thumbnail {
                            Image(uiImage: image)
                                .resizable()
                                .scaledToFill()
                        } else {
                            Image(systemName: "photo")
                                .font(.largeTitle)
                                .foregroundStyle(.secondary)
                        }
                    }
                    .clipShape(RoundedRectangle(cornerRadius: 12))

                if isCurrent {
                    Text("작업 중")
                        .font(.caption2.weight(.bold))
                        .foregroundStyle(.white)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 4)
                        .background(Color.accentColor, in: Capsule())
                        .padding(8)
                }
            }
            .overlay(
                RoundedRectangle(cornerRadius: 12)
                    .stroke(isCurrent ? Color.accentColor : Color.black.opacity(0.08), lineWidth: isCurrent ? 2.5 : 1)
            )

            VStack(alignment: .leading, spacing: 2) {
                Text(project.title)
                    .font(.subheadline.weight(.semibold))
                    .lineLimit(1)
                Text(project.formattedDate)
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
            .padding(.horizontal, 4)
        }
    }
}
