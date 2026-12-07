import SwiftUI
import PencilKit
import PhotosUI

struct ContentView: View {
    // 서비스 및 매니저
    @StateObject private var styleService = StyleTransferService()
    @StateObject private var modelManager = ModelDownloadManager()
    @StateObject private var projectManager = ProjectStorageManager()

    // 이미지 레이어 상태
    @State private var originalImage: UIImage? = nil
    @State private var backgroundImage: UIImage? = nil
    @State private var selectedPhotoItem: PhotosPickerItem? = nil

    // 30종 화풍 프리셋 상태
    @State private var allStyles: [ArtStyle] = StyleRepository.loadStyles()
    @State private var selectedCategory: String = "전체"
    @State private var selectedStyle: ArtStyle? = nil
    @State private var strength: Float = 0.58
    @State private var subjectHint: String = ""

    // 윤곽선 연습 모드 상태
    @State private var isOutlineMode = false
    @State private var outlineImage: UIImage? = nil
    @State private var outlineMode: OutlineMode = .pencil
    @State private var outlineIntensity: Double = 0.5
    @State private var outlineOpacity: Double = 0.35
    @State private var excludeOutlineOnSave: Bool = true

    // 비교 / 줌 / 펜슬 상태
    @State private var isComparing = false
    @State private var canvasView = PKCanvasView()
    @State private var isToolPickerVisible = true
    @State private var currentZoomScale: CGFloat = 1.0
    @State private var isPencilOnlyMode = false

    // UI 패널 / 시트 / 프로젝트 상태
    @State private var isSidebarVisible = true
    @State private var isShowingCamera = false
    @State private var isShowingGallery = false
    @State private var isModelOverlayDismissed = false
    @State private var currentProjectID: UUID? = nil
    @State private var currentProjectTitle: String = ""
    @State private var alertMessage: String? = nil

    private var filteredStyles: [ArtStyle] {
        if selectedCategory == "전체" {
            return allStyles
        }
        return allStyles.filter { $0.category == selectedCategory }
    }

    private var canCompare: Bool {
        guard let orig = originalImage, let bg = backgroundImage else { return false }
        return orig !== bg
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                topToolbar
                    .padding(.horizontal, 12)
                    .padding(.vertical, 10)
                    .background(Color(uiColor: .secondarySystemBackground))

                Divider()

                if isOutlineMode {
                    outlineControlBar
                    Divider()
                }

                HStack(spacing: 0) {
                    canvasWorkspace

                    if isSidebarVisible {
                        Divider()
                        styleSidebar
                            .frame(width: 340)
                            .background(Color(uiColor: .secondarySystemBackground))
                            .transition(.move(edge: .trailing))
                    }
                }
            }
            .navigationTitle(currentProjectTitle.isEmpty ? "AI 아트 스튜디오" : currentProjectTitle)
            .navigationBarTitleDisplayMode(.inline)
            .onAppear {
                if selectedStyle == nil, let first = allStyles.first {
                    selectedStyle = first
                    strength = first.defaultStrength
                }
            }
            .task {
                if modelManager.isModelReady {
                    await styleService.loadModel(from: modelManager.modelDirectoryURL)
                }
            }
            .onChange(of: modelManager.state) { _, newState in
                if newState == .ready {
                    isModelOverlayDismissed = false
                    Task {
                        await styleService.loadModel(from: modelManager.modelDirectoryURL)
                    }
                }
            }
            .onChange(of: selectedPhotoItem) { _, newItem in
                Task {
                    if let data = try? await newItem?.loadTransferable(type: Data.self),
                       let uiImage = UIImage(data: data) {
                        await MainActor.run {
                            loadNewSourceImage(uiImage)
                        }
                    }
                }
            }
            .onChange(of: styleService.errorMessage) { _, newError in
                if let error = newError {
                    alertMessage = error
                }
            }
            .fullScreenCover(isPresented: $isShowingCamera) {
                CameraPicker { capturedImage in
                    loadNewSourceImage(capturedImage)
                }
                .ignoresSafeArea()
            }
            .sheet(isPresented: $isShowingGallery) {
                GallerySheetView(
                    manager: projectManager,
                    currentProjectID: currentProjectID,
                    onSelectProject: { project in
                        openSavedProject(project)
                    },
                    onStartNewProject: {
                        resetToNewWorkspace()
                    }
                )
            }
            .overlay {
                if !modelManager.isModelReady && !isModelOverlayDismissed {
                    ModelSetupOverlayView(
                        manager: modelManager,
                        onSkipForDrawingOnly: {
                            isModelOverlayDismissed = true
                        }
                    )
                }
            }
            .alert("알림", isPresented: Binding(
                get: { alertMessage != nil },
                set: { if !$0 { alertMessage = nil } }
            )) {
                Button("확인", role: .cancel) { }
            } message: {
                Text(alertMessage ?? "")
            }
        }
    }

    // MARK: - 상단 메인 툴바
    private var topToolbar: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 10) {
                Button {
                    projectManager.refreshProjects()
                    isShowingGallery = true
                } label: {
                    Label("갤러리", systemImage: "square.grid.2x2")
                }
                .buttonStyle(.bordered)

                Button {
                    if UIImagePickerController.isSourceTypeAvailable(.camera) {
                        isShowingCamera = true
                    } else {
                        alertMessage = "이 기기에서는 카메라를 사용할 수 없습니다."
                    }
                } label: {
                    Label("촬영", systemImage: "camera")
                }
                .buttonStyle(.bordered)

                PhotosPicker(selection: $selectedPhotoItem, matching: .images) {
                    Label("사진", systemImage: "photo")
                }
                .buttonStyle(.bordered)

                Divider().frame(height: 22)

                Button { canvasView.undoManager?.undo() } label: {
                    Image(systemName: "arrow.uturn.backward")
                }
                .buttonStyle(.bordered)

                Button { canvasView.undoManager?.redo() } label: {
                    Image(systemName: "arrow.uturn.forward")
                }
                .buttonStyle(.bordered)

                Button { isToolPickerVisible.toggle() } label: {
                    Label(isToolPickerVisible ? "팔레트 숨김" : "팔레트", systemImage: "pencil.tip.crop.circle")
                }
                .buttonStyle(.bordered)

                Button {
                    isPencilOnlyMode.toggle()
                } label: {
                    Label(isPencilOnlyMode ? "펜슬 전용" : "손가락 허용", systemImage: isPencilOnlyMode ? "applepencil.tip" : "hand.draw")
                }
                .buttonStyle(.bordered)
                .tint(isPencilOnlyMode ? .purple : .accentColor)

                Button(role: .destructive) {
                    canvasView.drawing = PKDrawing()
                } label: {
                    Image(systemName: "trash")
                }
                .buttonStyle(.bordered)

                Divider().frame(height: 22)

                Button {
                    isOutlineMode.toggle()
                    if isOutlineMode {
                        isComparing = false
                        regenerateOutline()
                    }
                } label: {
                    Label(isOutlineMode ? "연습 종료" : "윤곽선 연습", systemImage: "scribble")
                }
                .buttonStyle(.bordered)
                .tint(isOutlineMode ? .green : .accentColor)
                .disabled(backgroundImage == nil || styleService.isGenerating)

                Button {
                    withAnimation(.easeInOut(duration: 0.15)) {
                        isComparing.toggle()
                        if isComparing { isOutlineMode = false }
                    }
                } label: {
                    Label(isComparing ? "비교 종료" : "원본 비교", systemImage: "rectangle.split.2x1")
                }
                .buttonStyle(.bordered)
                .tint(isComparing ? .orange : .accentColor)
                .disabled(!canCompare || styleService.isGenerating)

                Button {
                    withAnimation(.easeInOut(duration: 0.2)) {
                        isSidebarVisible.toggle()
                    }
                } label: {
                    Label(isSidebarVisible ? "화풍 숨김" : "화풍 패널", systemImage: "sidebar.right")
                }
                .buttonStyle(.bordered)

                Button {
                    saveCurrentProject()
                } label: {
                    Label("임시 저장", systemImage: "folder.badge.plus")
                }
                .buttonStyle(.bordered)
                .disabled(originalImage == nil && canvasView.drawing.bounds.isEmpty)

                Button {
                    mergeLayersAndSave()
                } label: {
                    Label("사진 저장", systemImage: "square.and.arrow.down")
                        .fontWeight(.semibold)
                }
                .buttonStyle(.borderedProminent)
                .disabled(backgroundImage == nil && canvasView.drawing.bounds.isEmpty)
            }
        }
    }

    // MARK: - 윤곽선 연습 컨트롤 바
    private var outlineControlBar: some View {
        HStack(spacing: 16) {
            Picker("윤곽선 종류", selection: $outlineMode) {
                ForEach(OutlineMode.allCases) { mode in
                    Text(mode.rawValue).tag(mode)
                }
            }
            .pickerStyle(.segmented)
            .frame(width: 200)
            .onChange(of: outlineMode) { _, _ in regenerateOutline() }

            HStack(spacing: 6) {
                Text("선 굵기")
                    .font(.caption)
                Slider(value: $outlineIntensity, in: 0.2...1.0)
                    .frame(width: 110)
                    .onChange(of: outlineIntensity) { _, _ in regenerateOutline() }
            }

            HStack(spacing: 6) {
                Text("투명도 \(Int(outlineOpacity * 100))%")
                    .font(.caption.monospacedDigit())
                    .frame(width: 72, alignment: .leading)
                Slider(value: $outlineOpacity, in: 0.1...1.0)
                    .frame(width: 110)
            }

            Spacer()

            Toggle("내 그림만 저장", isOn: $excludeOutlineOnSave)
                .toggleStyle(.switch)
                .font(.caption)
                .fixedSize()
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 8)
        .background(Color(uiColor: .tertiarySystemBackground))
    }

    // MARK: - 중앙 캔버스 작업 영역
    private var canvasWorkspace: some View {
        GeometryReader { geo in
            ZStack {
                Color(uiColor: .systemGroupedBackground)
                    .ignoresSafeArea()

                let canvasSize = calculateFitSize(
                    imageSize: backgroundImage?.size ?? CGSize(width: 4, height: 3),
                    containerSize: CGSize(width: geo.size.width - 40, height: geo.size.height - 40)
                )

                ZStack {
                    Color.white

                    if isComparing, let orig = originalImage, let transformed = backgroundImage {
                        BeforeAfterComparisonView(beforeImage: orig, afterImage: transformed)
                    } else if backgroundImage != nil {
                        ZoomablePencilCanvasView(
                            canvasView: $canvasView,
                            backgroundImage: isOutlineMode ? (outlineImage ?? backgroundImage) : backgroundImage,
                            imageOpacity: isOutlineMode ? outlineOpacity : 1.0,
                            isToolPickerVisible: $isToolPickerVisible,
                            currentZoomScale: $currentZoomScale,
                            isPencilOnly: isPencilOnlyMode
                        )
                    } else {
                        VStack(spacing: 12) {
                            Image(systemName: "photo.on.rectangle.angled")
                                .font(.system(size: 48))
                                .foregroundStyle(.secondary)
                            Text("상단에서 사진을 찍거나 불러온 뒤 우측에서 화풍을 선택하세요")
                                .font(.headline)
                                .foregroundStyle(.secondary)
                        }
                    }
                }
                .frame(width: canvasSize.width, height: canvasSize.height)
                .clipShape(RoundedRectangle(cornerRadius: 8))
                .shadow(color: .black.opacity(0.15), radius: 8, x: 0, y: 4)

                // 확대 배율 표시 및 100% 복귀 버튼
                if currentZoomScale > 1.02 && !isComparing {
                    VStack {
                        Spacer()
                        HStack {
                            Spacer()
                            Button {
                                canvasView.setZoomScale(1.0, animated: true)
                                canvasView.setContentOffset(.zero, animated: true)
                            } label: {
                                Label("\(Int(currentZoomScale * 100))% · 원래 크기로", systemImage: "arrow.down.right.and.arrow.up.left")
                                    .font(.caption.monospacedDigit().weight(.semibold))
                            }
                            .buttonStyle(.borderedProminent)
                            .tint(.black.opacity(0.75))
                            .padding(16)
                        }
                    }
                }

                // AI 변환 진행률 오버레이
                if styleService.isGenerating {
                    Color.black.opacity(0.35)
                        .ignoresSafeArea()

                    VStack(spacing: 14) {
                        ProgressView(value: styleService.progress)
                            .tint(.white)
                            .frame(width: 240)

                        Text(styleService.statusMessage)
                            .font(.subheadline.weight(.medium))
                            .foregroundStyle(.white)

                        Button("변환 취소", role: .destructive) {
                            styleService.cancelGeneration()
                        }
                        .buttonStyle(.borderedProminent)
                        .controlSize(.small)
                    }
                    .padding(24)
                    .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 16))
                }
            }
        }
    }

    // MARK: - 우측 화풍 선택 사이드바
    private var styleSidebar: some View {
        VStack(spacing: 0) {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(StyleRepository.categories, id: \.self) { category in
                        Button {
                            selectedCategory = category
                        } label: {
                            Text(category)
                                .font(.subheadline.weight(selectedCategory == category ? .semibold : .regular))
                                .padding(.horizontal, 12)
                                .padding(.vertical, 6)
                                .background(
                                    selectedCategory == category
                                        ? Color.accentColor
                                        : Color(uiColor: .tertiarySystemFill),
                                    in: Capsule()
                                )
                                .foregroundStyle(selectedCategory == category ? .white : .primary)
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 12)
            }

            Divider()

            ScrollView {
                LazyVGrid(columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)], spacing: 10) {
                    ForEach(filteredStyles) { style in
                        StyleCardView(
                            style: style,
                            isSelected: selectedStyle?.id == style.id
                        )
                        .onTapGesture {
                            selectedStyle = style
                            strength = style.defaultStrength
                        }
                    }
                }
                .padding(14)
            }

            Divider()

            VStack(alignment: .leading, spacing: 12) {
                VStack(alignment: .leading, spacing: 4) {
                    Text("피사체 힌트 (선택, 영어)")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                    TextField("예: a woman, a cat, mountain landscape", text: $subjectHint)
                        .textFieldStyle(.roundedBorder)
                        .font(.caption)
                        .autocorrectionDisabled()
                        .textInputAutocapitalization(.never)
                }

                VStack(alignment: .leading, spacing: 4) {
                    HStack {
                        Text("화풍 변환 강도 (Strength)")
                            .font(.caption.weight(.medium))
                        Spacer()
                        Text("\(Int(strength * 100))%")
                            .font(.caption.monospacedDigit().weight(.bold))
                            .foregroundStyle(Color.accentColor)
                    }

                    Slider(value: $strength, in: 0.30...0.85, step: 0.01)

                    HStack {
                        Text("원본 유지")
                        Spacer()
                        Text("화풍 극대화")
                    }
                    .font(.caption2)
                    .foregroundStyle(.secondary)
                }

                HStack(spacing: 10) {
                    Button {
                        if let orig = originalImage {
                            backgroundImage = orig
                            isComparing = false
                            if isOutlineMode { regenerateOutline() }
                        }
                    } label: {
                        Text("원본")
                            .frame(maxWidth: 64)
                    }
                    .buttonStyle(.bordered)
                    .disabled(originalImage == nil || styleService.isGenerating)

                    Button {
                        if !modelManager.isModelReady {
                            isModelOverlayDismissed = false
                            return
                        }
                        applySelectedStyle()
                    } label: {
                        HStack {
                            Image(systemName: "wand.and.stars")
                            Text(selectedStyle.map { "\($0.name) 입히기" } ?? "화풍 입히기")
                                .fontWeight(.semibold)
                                .lineLimit(1)
                        }
                        .frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.borderedProminent)
                    .disabled(originalImage == nil || selectedStyle == nil || styleService.isGenerating)
                }
            }
            .padding(14)
            .background(Color(uiColor: .systemBackground))
        }
    }

    // MARK: - 액션 및 헬퍼 함수
    private func loadNewSourceImage(_ image: UIImage) {
        let fixed = fixImageOrientation(image)
        self.currentProjectID = nil
        self.currentProjectTitle = ""
        self.originalImage = fixed
        self.backgroundImage = fixed
        self.isComparing = false
        self.canvasView.drawing = PKDrawing()
        self.canvasView.setZoomScale(1.0, animated: false)
        self.canvasView.setContentOffset(.zero, animated: false)
        if self.isOutlineMode {
            self.regenerateOutline()
        }
    }

    private func applySelectedStyle() {
        guard let source = originalImage, let style = selectedStyle else { return }
        isComparing = false

        let trimmedHint = subjectHint.trimmingCharacters(in: .whitespacesAndNewlines)
        let finalPrompt = trimmedHint.isEmpty ? style.prompt : "\(trimmedHint), \(style.prompt)"

        Task {
            if let transformed = await styleService.transformImage(
                sourceImage: source,
                prompt: finalPrompt,
                negativePrompt: style.negativePrompt,
                strength: strength,
                modelURL: modelManager.modelDirectoryURL
            ) {
                self.backgroundImage = transformed
                if self.isOutlineMode {
                    self.regenerateOutline()
                }
            }
        }
    }

    private func regenerateOutline() {
        guard let source = backgroundImage else { return }
        let currentMode = outlineMode
        let currentIntensity = outlineIntensity

        Task.detached(priority: .userInitiated) {
            let extracted = OutlineExtractor.shared.extractOutline(
                from: source,
                mode: currentMode,
                intensity: currentIntensity
            )
            await MainActor.run {
                self.outlineImage = extracted
            }
        }
    }

    private func saveCurrentProject() {
        let defaultTitle = currentProjectTitle.isEmpty
            ? (selectedStyle.map { "\($0.name) 작품" } ?? "새 드로잉")
            : currentProjectTitle

        do {
            let saved = try projectManager.saveProject(
                existingID: currentProjectID,
                title: defaultTitle,
                originalImage: originalImage,
                transformedImage: backgroundImage,
                drawing: canvasView.drawing,
                canvasBoundsSize: canvasView.bounds.size,
                selectedStyleId: selectedStyle?.id,
                strength: strength,
                isOutlineMode: isOutlineMode,
                outlineOpacity: outlineOpacity
            )
            self.currentProjectID = saved.id
            self.currentProjectTitle = saved.title
            self.alertMessage = "'\(saved.title)' 프로젝트가 내 갤러리에 저장되었습니다."
        } catch {
            self.alertMessage = "프로젝트 저장 실패: \(error.localizedDescription)"
        }
    }

    private func openSavedProject(_ project: DrawingProject) {
        let loaded = projectManager.loadProject(project)

        self.currentProjectID = project.id
        self.currentProjectTitle = project.title
        self.originalImage = loaded.originalImage
        self.backgroundImage = loaded.transformedImage
        self.strength = project.strength
        self.isOutlineMode = project.isOutlineMode
        self.outlineOpacity = project.outlineOpacity
        self.isComparing = false

        if let styleId = project.selectedStyleId,
           let matchedStyle = allStyles.first(where: { $0.id == styleId }) {
            self.selectedStyle = matchedStyle
        }

        DispatchQueue.main.async {
            self.canvasView.setZoomScale(1.0, animated: false)
            self.canvasView.setContentOffset(.zero, animated: false)

            let currentSize = canvasView.bounds.size
            if currentSize.width > 0, project.savedCanvasWidth > 0,
               abs(currentSize.width - project.savedCanvasWidth) > 1.0 {
                let scaleX = currentSize.width / project.savedCanvasWidth
                let scaleY = currentSize.height / project.savedCanvasHeight
                self.canvasView.drawing = loaded.drawing.transformed(
                    using: CGAffineTransform(scaleX: scaleX, y: scaleY)
                )
            } else {
                self.canvasView.drawing = loaded.drawing
            }

            if self.isOutlineMode {
                self.regenerateOutline()
            }
        }
    }

    private func resetToNewWorkspace() {
        self.currentProjectID = nil
        self.currentProjectTitle = ""
        self.originalImage = nil
        self.backgroundImage = nil
        self.outlineImage = nil
        self.isOutlineMode = false
        self.isComparing = false
        self.canvasView.drawing = PKDrawing()
        self.canvasView.setZoomScale(1.0, animated: false)
        self.canvasView.setContentOffset(.zero, animated: false)
    }

    private func calculateFitSize(imageSize: CGSize, containerSize: CGSize) -> CGSize {
        guard imageSize.width > 0, imageSize.height > 0,
              containerSize.width > 0, containerSize.height > 0 else {
            return CGSize(width: 600, height: 450)
        }
        let scale = min(containerSize.width / imageSize.width, containerSize.height / imageSize.height)
        return CGSize(width: imageSize.width * scale, height: imageSize.height * scale)
    }

    private func mergeLayersAndSave() {
        let targetSize = backgroundImage?.size ?? canvasView.bounds.size
        guard targetSize.width > 0, targetSize.height > 0 else { return }

        let renderer = UIGraphicsImageRenderer(size: targetSize)
        let mergedImage = renderer.image { context in
            let fullRect = CGRect(origin: .zero, size: targetSize)
            UIColor.white.setFill()
            context.fill(fullRect)

            if isOutlineMode {
                if !excludeOutlineOnSave, let traceImage = outlineImage {
                    traceImage.draw(in: fullRect, blendMode: .normal, alpha: outlineOpacity)
                }
            } else if let bgImage = backgroundImage {
                bgImage.draw(in: fullRect)
            }

            let scaleFactor = targetSize.width / max(canvasView.bounds.width, 1)
            let unzoomedRect = CGRect(origin: .zero, size: canvasView.bounds.size)
            let drawingImage = canvasView.drawing.image(from: unzoomedRect, scale: scaleFactor)
            drawingImage.draw(in: fullRect)
        }

        UIImageWriteToSavedPhotosAlbum(mergedImage, nil, nil, nil)
        alertMessage = "완성된 그림이 사진 보관함에 저장되었습니다."
    }

    private func fixImageOrientation(_ image: UIImage) -> UIImage {
        if image.imageOrientation == .up { return image }
        UIGraphicsBeginImageContextWithOptions(image.size, false, image.scale)
        image.draw(in: CGRect(origin: .zero, size: image.size))
        let normalized = UIGraphicsGetImageFromCurrentImageContext()
        UIGraphicsEndImageContext()
        return normalized ?? image
    }
}

struct StyleCardView: View {
    let style: ArtStyle
    let isSelected: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Image(systemName: style.symbol)
                    .font(.system(size: 18, weight: .semibold))
                    .foregroundStyle(.white)
                    .frame(width: 34, height: 34)
                    .background(style.accentColor.gradient, in: RoundedRectangle(cornerRadius: 8))

                Spacer()

                if isSelected {
                    Image(systemName: "checkmark.circle.fill")
                        .foregroundStyle(Color.accentColor)
                }
            }

            Text(style.name)
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(.primary)
                .lineLimit(1)

            Text(style.subtitle)
                .font(.caption2)
                .foregroundStyle(.secondary)
                .lineLimit(1)
        }
        .padding(10)
        .background(
            RoundedRectangle(cornerRadius: 12)
                .fill(Color(uiColor: .systemBackground))
        )
        .overlay(
            RoundedRectangle(cornerRadius: 12)
                .stroke(isSelected ? Color.accentColor : Color.clear, lineWidth: 2)
        )
        .shadow(color: .black.opacity(0.05), radius: 3, x: 0, y: 1)
    }
}
