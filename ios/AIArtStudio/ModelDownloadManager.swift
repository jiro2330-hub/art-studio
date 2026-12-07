import Foundation
import ZIPFoundation

enum ModelDownloadState: Equatable {
    case notDownloaded
    case downloading(progress: Double, downloadedMB: Double, totalMB: Double)
    case extracting(progress: Double)
    case ready
    case failed(String)
}

@MainActor
final class ModelDownloadManager: NSObject, ObservableObject {
    @Published var state: ModelDownloadState = .notDownloaded

    // TODO: 실제 업로드한 Cloudflare R2 또는 Hugging Face 직접 다운로드 URL로 교체하세요
    private let modelZipURL = URL(string: "https://your-r2-domain.com/dreamshaper8_coreml_6bit.zip")!

    let modelDirectoryURL: URL
    private let tempZipURL: URL

    private var downloadTask: URLSessionDownloadTask?
    private var urlSession: URLSession!
    private var extractionObserver: NSKeyValueObservation?

    private let requiredFiles = [
        "Unet.mlmodelc",
        "TextEncoder.mlmodelc",
        "VAEDecoder.mlmodelc",
        "VAEEncoder.mlmodelc",
        "vocab.json",
        "merges.txt"
    ]

    override init() {
        let documents = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first!
        self.modelDirectoryURL = documents.appendingPathComponent("AIModels/dreamshaper8_coreml_6bit", isDirectory: true)
        self.tempZipURL = documents.appendingPathComponent("dreamshaper8_temp.zip")

        super.init()

        let config = URLSessionConfiguration.default
        config.waitsForConnectivity = true
        config.timeoutIntervalForResource = 60 * 30
        self.urlSession = URLSession(configuration: config, delegate: self, delegateQueue: nil)

        checkExistingModel()
    }

    var isModelReady: Bool {
        state == .ready
    }

    func checkExistingModel() {
        let fm = FileManager.default
        let allExist = requiredFiles.allSatisfy { fileName in
            fm.fileExists(atPath: modelDirectoryURL.appendingPathComponent(fileName).path)
        }
        state = allExist ? .ready : .notDownloaded
    }

    func startDownload() {
        guard case .downloading = state else {
            try? FileManager.default.removeItem(at: tempZipURL)
            state = .downloading(progress: 0, downloadedMB: 0, totalMB: 0)

            let task = urlSession.downloadTask(with: modelZipURL)
            self.downloadTask = task
            task.resume()
            return
        }
    }

    func cancelDownload() {
        downloadTask?.cancel()
        downloadTask = nil
        try? FileManager.default.removeItem(at: tempZipURL)
        state = .notDownloaded
    }

    func deleteModel() {
        try? FileManager.default.removeItem(at: modelDirectoryURL)
        state = .notDownloaded
    }

    private func extractDownloadedZip(at sourceZipURL: URL) {
        state = .extracting(progress: 0.0)
        let targetDir = self.modelDirectoryURL
        let fm = FileManager.default

        let progress = Progress()
        self.extractionObserver = progress.observe(\.fractionCompleted, options: [.new]) { [weak self] prog, _ in
            Task { @MainActor in
                self?.state = .extracting(progress: prog.fractionCompleted)
            }
        }

        Task.detached(priority: .userInitiated) { [weak self] in
            do {
                if fm.fileExists(atPath: targetDir.path) {
                    try fm.removeItem(at: targetDir)
                }
                try fm.createDirectory(at: targetDir, withIntermediateDirectories: true)

                try fm.unzipItem(at: sourceZipURL, to: targetDir, progress: progress)

                var mutableURL = targetDir
                var resourceValues = URLResourceValues()
                resourceValues.isExcludedFromBackup = true
                try mutableURL.setResourceValues(resourceValues)

                try? fm.removeItem(at: sourceZipURL)

                await MainActor.run {
                    self?.extractionObserver = nil
                    self?.checkExistingModel()
                    if self?.isModelReady == false {
                        self?.state = .failed("압축 해제 후 필수 모델 파일(.mlmodelc)을 찾을 수 없습니다. ZIP 내부 폴더 구조를 확인하세요.")
                    }
                }
            } catch {
                try? fm.removeItem(at: sourceZipURL)
                await MainActor.run {
                    self?.extractionObserver = nil
                    self?.state = .failed("압축 해제 실패: \(error.localizedDescription)")
                }
            }
        }
    }
}

extension ModelDownloadManager: URLSessionDownloadDelegate {
    nonisolated func urlSession(
        _ session: URLSession,
        downloadTask: URLSessionDownloadTask,
        didWriteData bytesWritten: Int64,
        totalBytesWritten: Int64,
        totalBytesExpectedToWrite: Int64
    ) {
        let downloadedMB = Double(totalBytesWritten) / 1_048_576.0
        let totalMB = totalBytesExpectedToWrite > 0 ? Double(totalBytesExpectedToWrite) / 1_048_576.0 : 0
        let ratio = totalBytesExpectedToWrite > 0 ? Double(totalBytesWritten) / Double(totalBytesExpectedToWrite) : 0

        Task { @MainActor in
            self.state = .downloading(progress: ratio, downloadedMB: downloadedMB, totalMB: totalMB)
        }
    }

    nonisolated func urlSession(
        _ session: URLSession,
        downloadTask: URLSessionDownloadTask,
        didFinishDownloadingTo location: URL
    ) {
        let fm = FileManager.default
        let destination = self.tempZipURL

        do {
            if fm.fileExists(atPath: destination.path) {
                try fm.removeItem(at: destination)
            }
            try fm.moveItem(at: location, to: destination)

            Task { @MainActor in
                self.extractDownloadedZip(at: destination)
            }
        } catch {
            Task { @MainActor in
                self.state = .failed("다운로드 파일 저장 실패: \(error.localizedDescription)")
            }
        }
    }

    nonisolated func urlSession(
        _ session: URLSession,
        task: URLSessionTask,
        didCompleteWithError error: Error?
    ) {
        guard let error = error else { return }
        let nsError = error as NSError
        if nsError.code == NSURLErrorCancelled { return }

        Task { @MainActor in
            self.state = .failed("다운로드 오류: \(error.localizedDescription)")
        }
    }
}
