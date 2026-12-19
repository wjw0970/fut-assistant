// Offline macOS Vision transcription. Coordinates are normalized from top left.
import Foundation
import Vision

struct Observation: Encodable {
    let page: String
    let x, y, confidence: Double
    let text: String
}
let root = URL(fileURLWithPath: "data", isDirectory: true).resolvingSymlinksInPath()
let encoder = JSONEncoder()
func recognize(_ path: String) throws {
    try autoreleasepool {
        let url = URL(fileURLWithPath: path).resolvingSymlinksInPath()
        guard url.path.hasPrefix(root.path + "/"),
              ["png", "jpg", "jpeg"].contains(url.pathExtension.lowercased()) else {
            throw CocoaError(.fileReadNoPermission)
        }
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.usesLanguageCorrection = false
        request.usesCPUOnly = true
        try VNImageRequestHandler(url: url, options: [:]).perform([request])
        for box in request.results ?? [] {
            guard let best = box.topCandidates(1).first else { continue }
            let row = Observation(page: String(url.path.dropFirst(root.path.count+1)),
                         x: Double(box.boundingBox.midX), y: 1-Double(box.boundingBox.midY),
                         confidence: Double(best.confidence), text: best.string)
            print(String(decoding: try encoder.encode(row), as: UTF8.self))
        }
    }
}

let inputs = CommandLine.arguments.dropFirst()
guard !inputs.isEmpty else {
    FileHandle.standardError.write(Data("Supply cropped PNG or JPEG files under data/.\n".utf8))
    exit(1)
}
for (index, path) in inputs.enumerated() {
    do {
        try recognize(path)
    } catch {
        FileHandle.standardError.write(Data("OCR failed on input \(index+1). Discard partial output and check the image and local Vision access.\n".utf8))
        exit(1)
    }
}
