import CoreGraphics
import CoreImage
import CoreImage.CIFilterBuiltins
import Foundation
import ImageIO
import Metal
import UniformTypeIdentifiers
import Vision

private enum NativePhotoError: LocalizedError {
    case unreadable, oversized, output, feature(String)
    var errorDescription: String? {
        switch self {
        case .unreadable: "The original could not be decoded by the macOS photo engine."
        case .oversized: "The original exceeds the 100 megapixel canvas limit."
        case .output: "The macOS photo engine could not encode the output."
        case .feature(let message): message
        }
    }
}

struct PhotoNativeDevelopLight: Decodable, Sendable {
    var enabled: Bool? = nil
    var exposure: Double? = nil
    var contrast: Double? = nil
    var highlights: Double? = nil
    var shadows: Double? = nil
    var whites: Double? = nil
    var blacks: Double? = nil
    var brightness: Double? = nil
    var brilliance: Double? = nil
}

struct PhotoNativeDevelopColor: Decodable, Sendable {
    var enabled: Bool? = nil
    var temperature: Double? = nil
    var tint: Double? = nil
    var vibrance: Double? = nil
    var saturation: Double? = nil
}

struct PhotoNativeDevelopGeometry: Decodable, Sendable {
    var enabled: Bool? = nil
    var angle: Double? = nil
    var vertical: Double? = nil
    var horizontal: Double? = nil
    var crop: [Double]? = nil
}

struct PhotoNativeDevelopDetail: Decodable, Sendable {
    var enabled: Bool? = nil
    var sharpness: Double? = nil
    var texture: Double? = nil
    var clarity: Double? = nil
    var dehaze: Double? = nil
    var luminanceNoise: Double? = nil
    var colorNoise: Double? = nil
}

struct PhotoNativeLut: Decodable, Sendable {
    var dimensions: Int? = nil
    var size: Int? = nil
    var values: [Double]? = nil
    var min: [Double]? = nil
    var max: [Double]? = nil
}

struct PhotoNativeFilm: Decodable, Sendable {
    var vignette: Double? = nil
    var midpoint: Double? = nil
    var feather: Double? = nil
    var grain: Double? = nil
}

struct PhotoNativeDevelopGrade: Decodable, Sendable {
    var enabled: Bool? = nil
    var curves: [String: [[Double]]]? = nil
    var monochrome: Bool? = nil
    var monochromeAmount: Double? = nil
    var lut: PhotoNativeLut? = nil
    var lutAmount: Double? = nil
    var film: PhotoNativeFilm? = nil
}

struct PhotoNativeMask: Decodable, Sendable {
    var enabled: Bool? = nil
    var invert: Bool? = nil
    var cutout: Bool? = nil
    var opacity: Double? = nil
    var rasterBase64: String? = nil
    var light: PhotoNativeDevelopLight? = nil
    var color: PhotoNativeDevelopColor? = nil
}

struct PhotoNativeDevelop: Decodable, Sendable {
    var light: PhotoNativeDevelopLight? = nil
    var color: PhotoNativeDevelopColor? = nil
    var detail: PhotoNativeDevelopDetail? = nil
    var grade: PhotoNativeDevelopGrade? = nil
    var geometry: PhotoNativeDevelopGeometry? = nil
    var masks: [PhotoNativeMask]? = nil
}

struct PhotoNativeSettings: Decodable, Sendable {
    var exposure: Double? = nil
    var temperature: Double? = nil
    var tint: Double? = nil
    var luminanceNoise: Double? = nil
    var colorNoise: Double? = nil
    var highlightRecovery: Bool? = nil
    var lensCorrection: Bool? = nil
    var optics: Double? = nil
    var profile: String? = nil
    var format: String? = nil
    var stripMetadata: Bool? = nil
    var removeLocation: Bool? = nil
    var develop: PhotoNativeDevelop? = nil
}

struct PhotoNativeInspection: Codable, Sendable {
    let raw: Bool
    let lensCorrection: Bool
    let highlightRecovery: Bool
    let hdrAvailable: Bool
    let width: Int
    let height: Int
    let metadata: [String: String]
}

private struct PhotoNativeAsset {
    let data: Data
    let type: String?
    let properties: [String: Any]

    init(data: Data) throws {
        guard let source = CGImageSourceCreateWithData(data as CFData, nil),
              let properties = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [String: Any] else {
            throw NativePhotoError.unreadable
        }
        let width = (properties[kCGImagePropertyPixelWidth as String] as? NSNumber)?.intValue ?? 0
        let height = (properties[kCGImagePropertyPixelHeight as String] as? NSNumber)?.intValue ?? 0
        guard width > 0, height > 0, Double(width) * Double(height) <= 100_000_000 else {
            throw NativePhotoError.oversized
        }
        self.data = data
        self.properties = properties
        type = CGImageSourceGetType(source) as String?
    }

    var isRaw: Bool { type.flatMap(UTType.init)?.conforms(to: .rawImage) == true }
    func rawFilter() -> CIRAWFilter? {
        guard isRaw else { return nil }
        return CIRAWFilter(imageData: data, identifierHint: type)
    }

    func originalColorSpace() -> CGColorSpace? {
        if let space = CIImage(data: data)?.colorSpace, space.model == .rgb { return space }
        guard let source = CGImageSourceCreateWithData(data as CFData, nil),
              let image = CGImageSourceCreateImageAtIndex(source, 0, [kCGImageSourceShouldCache: false] as CFDictionary),
              let space = image.colorSpace, space.model == .rgb else { return nil }
        return space
    }

    var inspection: PhotoNativeInspection {
        let exif = properties[kCGImagePropertyExifDictionary as String] as? [String: Any] ?? [:]
        let tiff = properties[kCGImagePropertyTIFFDictionary as String] as? [String: Any] ?? [:]
        let gps = properties[kCGImagePropertyGPSDictionary as String] as? [String: Any] ?? [:]
        let rawFilter = rawFilter()
        var fields: [String: String] = [:]
        func add(_ name: String, _ value: Any?, suffix: String = "") {
            switch value {
            case let value as String where !value.isEmpty: fields[name] = value + suffix
            case let value as NSNumber: fields[name] = value.stringValue + suffix
            case let values as [NSNumber] where !values.isEmpty:
                fields[name] = values.map(\.stringValue).joined(separator: ", ") + suffix
            default: break
            }
        }
        add("Camera", tiff[kCGImagePropertyTIFFModel as String])
        add("Lens", exif[kCGImagePropertyExifLensModel as String])
        add("Focal length", exif[kCGImagePropertyExifFocalLength as String], suffix: " mm")
        add("Aperture", exif[kCGImagePropertyExifFNumber as String])
        if let exposure = (exif[kCGImagePropertyExifExposureTime as String] as? NSNumber)?.doubleValue, exposure > 0 {
            fields["Shutter"] = exposure < 1 ? "1/\(Int((1 / exposure).rounded())) s" : "\(exposure) s"
        }
        add("ISO", exif[kCGImagePropertyExifISOSpeedRatings as String])
        add("Exposure compensation", exif[kCGImagePropertyExifExposureBiasValue as String], suffix: " EV")
        add("Captured", exif[kCGImagePropertyExifDateTimeOriginal as String] ?? tiff[kCGImagePropertyTIFFDateTime as String])
        add("Color profile", properties[kCGImagePropertyProfileName as String])
        add("Component depth", properties[kCGImagePropertyDepth as String], suffix: " bit")
        if let latitude = (gps[kCGImagePropertyGPSLatitude as String] as? NSNumber)?.doubleValue,
           let longitude = (gps[kCGImagePropertyGPSLongitude as String] as? NSNumber)?.doubleValue {
            let north = gps[kCGImagePropertyGPSLatitudeRef as String] as? String == "S" ? -latitude : latitude
            let east = gps[kCGImagePropertyGPSLongitudeRef as String] as? String == "W" ? -longitude : longitude
            fields["Location"] = String(format: "%.5f, %.5f", north, east)
        }
        let width = (properties[kCGImagePropertyPixelWidth as String] as? NSNumber)?.intValue ?? 0
        let height = (properties[kCGImagePropertyPixelHeight as String] as? NSNumber)?.intValue ?? 0
        fields["Resolution"] = "\(width) × \(height)"
        let supportsRecovery: Bool
        if #available(macOS 26, *) { supportsRecovery = rawFilter?.isHighlightRecoverySupported == true }
        else { supportsRecovery = false }
        let supportsHDR: Bool
        if #available(macOS 14, *) { supportsHDR = true } else { supportsHDR = false }
        return PhotoNativeInspection(raw: isRaw, lensCorrection: rawFilter?.isLensCorrectionSupported == true,
                                     highlightRecovery: supportsRecovery, hdrAvailable: supportsHDR,
                                     width: width, height: height, metadata: fields)
    }

    private func clampAmount(_ value: Double?, range: ClosedRange<Double>) -> Float {
        guard let value, value.isFinite else { return 0 }
        return Float(min(range.upperBound, max(range.lowerBound, value)))
    }

    func developedImage(_ settings: PhotoNativeSettings, hdr: Bool, draft: Bool = false, applyDevelop: Bool = false) throws -> CIImage {
        let amount = clampAmount
        var result: CIImage
        if let raw = rawFilter() {
            raw.exposure += amount(settings.exposure, -5...5)
            raw.neutralTemperature = min(50_000, max(2000, raw.neutralTemperature + amount(settings.temperature, -3000...3000)))
            raw.neutralTint = min(150, max(-150, raw.neutralTint + amount(settings.tint, -100...100)))
            if let value = settings.luminanceNoise, raw.isLuminanceNoiseReductionSupported {
                raw.luminanceNoiseReductionAmount = amount(value, 0...1)
            }
            if let value = settings.colorNoise, raw.isColorNoiseReductionSupported {
                raw.colorNoiseReductionAmount = amount(value, 0...1)
            }
            if let enabled = settings.lensCorrection, raw.isLensCorrectionSupported { raw.isLensCorrectionEnabled = enabled }
            if #available(macOS 26, *), let enabled = settings.highlightRecovery, raw.isHighlightRecoverySupported {
                raw.isHighlightRecoveryEnabled = enabled
            }
            if hdr { raw.extendedDynamicRangeAmount = 1 }
            if draft {
                raw.isDraftModeEnabled = true
                raw.scaleFactor = min(1, Float(1500 / max(raw.nativeSize.width, raw.nativeSize.height)))
            }
            guard let image = raw.outputImage else { throw NativePhotoError.unreadable }
            result = opticalCorrection(image, amount(settings.optics, -1...1))
        } else {
            var options: [CIImageOption: Any] = [.applyOrientationProperty: true]
            if #available(macOS 14, *), hdr { options[.expandToHDR] = true }
            guard var image = CIImage(data: data, options: options) else { throw NativePhotoError.unreadable }
            if let value = settings.exposure, value != 0 {
                let filter = CIFilter.exposureAdjust()
                filter.inputImage = image
                filter.ev = amount(value, -5...5)
                image = filter.outputImage ?? image
            }
            let temperature = amount(settings.temperature, -3000...3000)
            let tint = amount(settings.tint, -100...100)
            if temperature != 0 || tint != 0 {
                let filter = CIFilter.temperatureAndTint()
                filter.inputImage = image
                filter.neutral = CIVector(x: 6500, y: 0)
                filter.targetNeutral = CIVector(x: 6500 + CGFloat(temperature), y: CGFloat(tint))
                image = filter.outputImage ?? image
            }
            result = opticalCorrection(image, amount(settings.optics, -1...1))
        }
        if applyDevelop, let develop = settings.develop {
            result = applyDevelopAdjustments(result, develop: develop)
        }
        return result
    }

    private func applyLightAndColor(_ input: CIImage, light: PhotoNativeDevelopLight?, color: PhotoNativeDevelopColor?) -> CIImage {
        var image = input
        if let light, light.enabled != false {
            let ev = clampAmount(light.exposure, range: -5...5)
            if ev != 0 {
                let filter = CIFilter.exposureAdjust()
                filter.inputImage = image
                filter.ev = ev
                image = filter.outputImage ?? image
            }
            let highlights = clampAmount(light.highlights, range: -100...100)
            let shadows = clampAmount(light.shadows, range: -100...100)
            let brilliance = clampAmount(light.brilliance, range: -100...100)
            if highlights != 0 || shadows != 0 || brilliance != 0 {
                let filter = CIFilter.highlightShadowAdjust()
                filter.inputImage = image
                filter.highlightAmount = max(0, min(1.5, 1.0 - (highlights + brilliance * 0.2) * 0.005))
                filter.shadowAmount = max(-1, min(1, (shadows + brilliance * 0.5) * 0.006))
                image = filter.outputImage ?? image
            }
            let contrast = clampAmount(light.contrast, range: -100...100)
            let brightness = clampAmount(light.brightness, range: -100...100)
            let whites = clampAmount(light.whites, range: -100...100)
            let blacks = clampAmount(light.blacks, range: -100...100)
            if contrast != 0 || brightness != 0 || whites != 0 || blacks != 0 {
                let filter = CIFilter.colorControls()
                filter.inputImage = image
                filter.contrast = max(0.25, 1.0 + contrast / 150.0)
                filter.brightness = brightness * 0.002 + (whites + blacks) * 0.001
                image = filter.outputImage ?? image
            }
        }
        if let color, color.enabled != false {
            let temperature = clampAmount(color.temperature, range: -100...100)
            let tint = clampAmount(color.tint, range: -100...100)
            if temperature != 0 || tint != 0 {
                let filter = CIFilter.temperatureAndTint()
                filter.inputImage = image
                filter.neutral = CIVector(x: 6500, y: 0)
                filter.targetNeutral = CIVector(x: 6500 + CGFloat(temperature) * 20, y: CGFloat(tint) * 0.8)
                image = filter.outputImage ?? image
            }
            let saturation = clampAmount(color.saturation, range: -100...100)
            if saturation != 0 {
                let filter = CIFilter.colorControls()
                filter.inputImage = image
                filter.saturation = max(0, 1.0 + saturation / 100.0)
                image = filter.outputImage ?? image
            }
            let vibrance = clampAmount(color.vibrance, range: -100...100)
            if vibrance != 0 {
                let filter = CIFilter.vibrance()
                filter.inputImage = image
                filter.amount = vibrance / 100.0
                image = filter.outputImage ?? image
            }
        }
        return image
    }

    private func evaluateCurve(_ points: [[Double]]?, at x: Double) -> Double {
        guard let raw = points, raw.count >= 2 else { return x }
        let sorted = raw.compactMap { pair -> (Double, Double)? in
            guard pair.count >= 2, pair[0].isFinite, pair[1].isFinite else { return nil }
            return (min(1, max(0, pair[0])), min(1, max(0, pair[1])))
        }.sorted { $0.0 < $1.0 }
        guard sorted.count >= 2 else { return x }
        let xc = min(1, max(0, x))
        if xc <= sorted[0].0 { return sorted[0].1 }
        if xc >= sorted[sorted.count - 1].0 { return sorted[sorted.count - 1].1 }
        for i in 0..<(sorted.count - 1) {
            let (x0, y0) = sorted[i], (x1, y1) = sorted[i + 1]
            if xc >= x0 && xc <= x1 {
                let span = max(1e-6, x1 - x0)
                let t = (xc - x0) / span
                let smooth = t * t * (3.0 - 2.0 * t)
                return y0 + (y1 - y0) * (0.65 * t + 0.35 * smooth)
            }
        }
        return xc
    }

    private func curveIsNonLinear(_ points: [[Double]]?) -> Bool {
        guard let points else { return false }
        return points.contains { $0.count >= 2 && abs($0[0] - $0[1]) > 0.002 }
    }

    private func blendImages(_ top: CIImage, over base: CIImage, amount: Float) -> CIImage {
        let clamped = min(1, max(0, amount))
        if clamped <= 0 { return base }
        if clamped >= 1 { return top }
        let dissolve = CIFilter.dissolveTransition()
        dissolve.inputImage = base
        dissolve.targetImage = top
        dissolve.time = clamped
        return dissolve.outputImage?.cropped(to: base.extent) ?? top
    }

    private func applyGrade(_ input: CIImage, grade: PhotoNativeDevelopGrade) -> CIImage {
        guard grade.enabled != false else { return input }
        var image = input
        let extent = input.extent
        let p3Space = CGColorSpace(name: CGColorSpace.displayP3) ?? CGColorSpaceCreateDeviceRGB()

        if let curves = grade.curves {
            let hasMaster = curveIsNonLinear(curves["master"])
            let hasRGB = curveIsNonLinear(curves["red"]) || curveIsNonLinear(curves["green"]) || curveIsNonLinear(curves["blue"])
            if hasMaster && !hasRGB {
                let tone = CIFilter.toneCurve()
                tone.inputImage = image
                tone.point0 = CGPoint(x: 0, y: evaluateCurve(curves["master"], at: 0))
                tone.point1 = CGPoint(x: 0.25, y: evaluateCurve(curves["master"], at: 0.25))
                tone.point2 = CGPoint(x: 0.5, y: evaluateCurve(curves["master"], at: 0.5))
                tone.point3 = CGPoint(x: 0.75, y: evaluateCurve(curves["master"], at: 0.75))
                tone.point4 = CGPoint(x: 1, y: evaluateCurve(curves["master"], at: 1))
                image = tone.outputImage ?? image
            } else if hasMaster || hasRGB {
                let dim = 32
                var cube = [Float](repeating: 0, count: dim * dim * dim * 4)
                let lut1D = { (channel: String) -> [Double] in
                    (0..<dim).map { idx in
                        let v = Double(idx) / Double(dim - 1)
                        let cVal = hasRGB ? self.evaluateCurve(curves[channel], at: v) : v
                        return hasMaster ? self.evaluateCurve(curves["master"], at: cVal) : cVal
                    }
                }
                let rMap = lut1D("red"), gMap = lut1D("green"), bMap = lut1D("blue")
                for b in 0..<dim {
                    for g in 0..<dim {
                        for r in 0..<dim {
                            let idx = ((b * dim + g) * dim + r) * 4
                            cube[idx] = Float(rMap[r])
                            cube[idx + 1] = Float(gMap[g])
                            cube[idx + 2] = Float(bMap[b])
                            cube[idx + 3] = 1.0
                        }
                    }
                }
                let filter = CIFilter.colorCubeWithColorSpace()
                filter.inputImage = image
                filter.cubeDimension = Float(dim)
                filter.cubeData = cube.withUnsafeBytes { Data($0) }
                filter.colorSpace = p3Space
                image = filter.outputImage ?? image
            }
        }

        if grade.monochrome == true {
            let amount = clampAmount(grade.monochromeAmount ?? 1, range: 0...1)
            if amount > 0 {
                let mono = CIFilter.colorControls()
                mono.inputImage = image
                mono.saturation = 0
                if let monoOut = mono.outputImage {
                    image = blendImages(monoOut, over: image, amount: amount)
                }
            }
        }

        if let lut = grade.lut, let values = lut.values,
           let size = lut.size, let dims = lut.dimensions,
           (dims == 3 && (2...65).contains(size) && values.count == size * size * size * 3) ||
           (dims == 1 && (2...4096).contains(size) && values.count == size * 3) {
            let amount = clampAmount(grade.lutAmount ?? 100, range: 0...100) / 100.0
            if amount > 0 {
                let cubeDim = dims == 3 ? size : 32
                var cube = [Float](repeating: 0, count: cubeDim * cubeDim * cubeDim * 4)
                if dims == 3 {
                    for idx in 0..<(size * size * size) {
                        cube[idx * 4] = Float(min(1, max(0, values[idx * 3])))
                        cube[idx * 4 + 1] = Float(min(1, max(0, values[idx * 3 + 1])))
                        cube[idx * 4 + 2] = Float(min(1, max(0, values[idx * 3 + 2])))
                        cube[idx * 4 + 3] = 1.0
                    }
                } else {
                    let sample1D = { (t: Double, channel: Int) -> Float in
                        let pos = min(Double(size - 1), max(0, t * Double(size - 1)))
                        let lo = Int(floor(pos)), hi = min(size - 1, lo + 1)
                        let frac = pos - Double(lo)
                        let v0 = values[lo * 3 + channel], v1 = values[hi * 3 + channel]
                        return Float(min(1, max(0, v0 + (v1 - v0) * frac)))
                    }
                    for b in 0..<cubeDim {
                        for g in 0..<cubeDim {
                            for r in 0..<cubeDim {
                                let idx = ((b * cubeDim + g) * cubeDim + r) * 4
                                cube[idx] = sample1D(Double(r) / Double(cubeDim - 1), 0)
                                cube[idx + 1] = sample1D(Double(g) / Double(cubeDim - 1), 1)
                                cube[idx + 2] = sample1D(Double(b) / Double(cubeDim - 1), 2)
                                cube[idx + 3] = 1.0
                            }
                        }
                    }
                }
                let filter = CIFilter.colorCubeWithColorSpace()
                filter.inputImage = image
                filter.cubeDimension = Float(cubeDim)
                filter.cubeData = cube.withUnsafeBytes { Data($0) }
                filter.colorSpace = p3Space
                if let graded = filter.outputImage {
                    image = blendImages(graded, over: image, amount: amount)
                }
            }
        }

        if let film = grade.film {
            let vignette = clampAmount(film.vignette, range: -100...100)
            if vignette != 0 {
                let filter = CIFilter.vignetteEffect()
                filter.inputImage = image
                filter.center = CGPoint(x: extent.midX, y: extent.midY)
                let mid = clampAmount(film.midpoint ?? 50, range: 10...90) / 100.0
                let feather = clampAmount(film.feather ?? 65, range: 5...100) / 100.0
                filter.radius = Float(hypot(extent.width, extent.height) * 0.45) * mid
                filter.intensity = -vignette / 100.0
                filter.falloff = max(0.05, feather)
                image = filter.outputImage?.cropped(to: extent) ?? image
            }
        }
        return image
    }

    private func applyDetail(_ input: CIImage, detail: PhotoNativeDevelopDetail) -> CIImage {
        guard detail.enabled != false else { return input }
        var image = input
        let extent = input.extent
        let lumaNR = clampAmount(detail.luminanceNoise, range: 0...100)
        let colorNR = clampAmount(detail.colorNoise, range: 0...100)
        if lumaNR > 0 || colorNR > 0 {
            let nr = CIFilter.noiseReduction()
            nr.inputImage = image
            nr.noiseLevel = max(lumaNR, colorNR) * 0.0005
            nr.sharpness = max(0.1, 0.6 - lumaNR * 0.003)
            image = nr.outputImage?.cropped(to: extent) ?? image
        }
        let sharp = clampAmount(detail.sharpness, range: 0...100)
        if sharp > 0 {
            let filter = CIFilter.sharpenLuminance()
            filter.inputImage = image
            filter.sharpness = sharp * 0.012
            filter.radius = 1.4
            image = filter.outputImage?.cropped(to: extent) ?? image
        }
        let texture = clampAmount(detail.texture, range: -100...100)
        if texture > 0 {
            let usm = CIFilter.unsharpMask()
            usm.inputImage = image
            usm.radius = 2.8
            usm.intensity = texture * 0.008
            image = usm.outputImage?.cropped(to: extent) ?? image
        }
        let clarity = clampAmount(detail.clarity, range: -100...100)
        if clarity > 0 {
            let usm = CIFilter.unsharpMask()
            usm.inputImage = image
            usm.radius = 12.0
            usm.intensity = clarity * 0.007
            image = usm.outputImage?.cropped(to: extent) ?? image
        }
        let dehaze = clampAmount(detail.dehaze, range: -100...100)
        if dehaze != 0 {
            let controls = CIFilter.colorControls()
            controls.inputImage = image
            controls.contrast = max(0.5, 1.0 + dehaze * 0.0025)
            controls.saturation = max(0.5, 1.0 + dehaze * 0.0018)
            image = controls.outputImage ?? image
        }
        return image
    }

    private func applySelectiveMasks(_ input: CIImage, masks: [PhotoNativeMask]) -> CIImage {
        var image = input
        for mask in masks where mask.enabled != false {
            let opacity = clampAmount(mask.opacity ?? 1, range: 0...1)
            guard opacity > 0,
                  let encoded = mask.rasterBase64,
                  let maskData = Data(base64Encoded: encoded),
                  var maskCI = CIImage(data: maskData, options: [.colorSpace: NSNull()]) else { continue }
            let extent = image.extent
            let mExt = maskCI.extent
            guard mExt.width > 0, mExt.height > 0 else { continue }
            maskCI = maskCI
                .transformed(by: CGAffineTransform(translationX: -mExt.minX, y: -mExt.minY))
                .transformed(by: CGAffineTransform(scaleX: extent.width / mExt.width, y: extent.height / mExt.height))
                .transformed(by: CGAffineTransform(translationX: extent.minX, y: extent.minY))
                .cropped(to: extent)
            if mask.invert == true, let inv = CIFilter(name: "CIColorInvert") {
                inv.setValue(maskCI, forKey: kCIInputImageKey)
                maskCI = inv.outputImage?.cropped(to: extent) ?? maskCI
            }
            if opacity < 1 {
                let scale = CIFilter.colorMatrix()
                scale.inputImage = maskCI
                let o = CGFloat(opacity)
                scale.rVector = CIVector(x: o, y: 0, z: 0, w: 0)
                scale.gVector = CIVector(x: 0, y: o, z: 0, w: 0)
                scale.bVector = CIVector(x: 0, y: 0, z: o, w: 0)
                scale.aVector = CIVector(x: 0, y: 0, z: 0, w: 1)
                maskCI = scale.outputImage?.cropped(to: extent) ?? maskCI
            }
            let blend = CIFilter.blendWithMask()
            blend.maskImage = maskCI
            if mask.cutout == true {
                blend.inputImage = CIImage(color: .clear).cropped(to: extent)
                blend.backgroundImage = image
                image = blend.outputImage?.cropped(to: extent) ?? image
            } else {
                let adjusted = applyLightAndColor(image, light: mask.light, color: mask.color)
                blend.inputImage = adjusted
                blend.backgroundImage = image
                image = blend.outputImage?.cropped(to: extent) ?? image
            }
        }
        return image
    }

    private func applyDevelopAdjustments(_ input: CIImage, develop: PhotoNativeDevelop) -> CIImage {
        var image = input
        if let detail = develop.detail {
            image = applyDetail(image, detail: detail)
        }
        image = applyLightAndColor(image, light: develop.light, color: develop.color)
        if let grade = develop.grade {
            image = applyGrade(image, grade: grade)
        }
        if let masks = develop.masks, !masks.isEmpty {
            image = applySelectiveMasks(image, masks: masks)
        }
        if let geometry = develop.geometry, geometry.enabled != false {
            let angle = Double(clampAmount(geometry.angle, range: -45...45))
            if angle != 0 {
                let extent = image.extent
                let centerX = extent.midX, centerY = extent.midY
                let radians = CGFloat(-angle * .pi / 180.0)
                let transform = CGAffineTransform(translationX: centerX, y: centerY)
                    .rotated(by: radians)
                    .translatedBy(x: -centerX, y: -centerY)
                let cosA = abs(cos(radians)), sinA = abs(sin(radians))
                let fillScale = max(
                    (extent.width * cosA + extent.height * sinA) / max(1, extent.width),
                    (extent.width * sinA + extent.height * cosA) / max(1, extent.height)
                )
                let scaled = CGAffineTransform(translationX: centerX, y: centerY)
                    .scaledBy(x: fillScale, y: fillScale)
                    .translatedBy(x: -centerX, y: -centerY)
                image = image.transformed(by: transform).transformed(by: scaled).cropped(to: extent)
            }
            if let crop = geometry.crop, crop.count == 4 {
                let left = min(0.98, max(0, crop[0].isFinite ? crop[0] : 0))
                let top = min(0.98, max(0, crop[1].isFinite ? crop[1] : 0))
                let right = min(1, max(left + 0.02, crop[2].isFinite ? crop[2] : 1))
                let bottom = min(1, max(top + 0.02, crop[3].isFinite ? crop[3] : 1))
                if left > 0 || top > 0 || right < 1 || bottom < 1 {
                    let extent = image.extent
                    let x = min(extent.width - 1, (CGFloat(left) * extent.width).rounded())
                    let yTop = min(extent.height - 1, (CGFloat(top) * extent.height).rounded())
                    let w = max(1, (CGFloat(right) * extent.width).rounded() - x)
                    let h = max(1, (CGFloat(bottom) * extent.height).rounded() - yTop)
                    let rect = CGRect(
                        x: extent.minX + x,
                        y: extent.minY + (extent.height - yTop - h),
                        width: w,
                        height: h
                    )
                    image = image.cropped(to: rect)
                    image = image.transformed(by: CGAffineTransform(translationX: -image.extent.minX, y: -image.extent.minY))
                }
            }
        }
        return image
    }

    private func opticalCorrection(_ image: CIImage, _ correction: Float) -> CIImage {
        guard correction != 0 else { return image }
        let extent = image.extent
        guard extent.width > 1, extent.height > 1,
              let filter = CIFilter(name: "CIDisplacementDistortion") else { return image }
        // Brown-Conrady radial lens distortion model: r' = r * (1 + k1*r^2 + k2*r^4)
        // with auto-zoom when expanding radially so barrel correction never leaves empty corners.
        let gridSize = 128
        let k1 = Double(correction) * 0.22
        let k2 = Double(correction) * 0.06
        let maxDim = Double(max(extent.width, extent.height))
        let aspectX = Double(extent.width) / maxDim
        let aspectY = Double(extent.height) / maxDim
        let cornerR2 = aspectX * aspectX + aspectY * aspectY
        let maxFactor = max(1.0, 1.0 + k1 * cornerR2 + k2 * cornerR2 * cornerR2)
        let dispScale = Double(max(extent.width, extent.height)) * 0.5
        var pixels = [Float](repeating: 0, count: gridSize * gridSize * 4)
        for row in 0..<gridSize {
            let v = (Double(row) + 0.5) / Double(gridSize)
            let dy = (v - 0.5) * 2.0 * aspectY
            for col in 0..<gridSize {
                let u = (Double(col) + 0.5) / Double(gridSize)
                let dx = (u - 0.5) * 2.0 * aspectX
                let r2 = dx * dx + dy * dy
                let radial = (1.0 + k1 * r2 + k2 * r2 * r2) / maxFactor
                let srcU = min(1.0, max(0.0, 0.5 + (u - 0.5) * radial))
                let srcV = min(1.0, max(0.0, 0.5 + (v - 0.5) * radial))
                let offsetX = (srcU - u) * Double(extent.width)
                let offsetY = (srcV - v) * Double(extent.height)
                let base = (row * gridSize + col) * 4
                pixels[base] = Float(0.5 + offsetX / dispScale)
                pixels[base + 1] = Float(0.5 + offsetY / dispScale)
                pixels[base + 2] = 0.5
                pixels[base + 3] = 1.0
            }
        }
        let bitmap = pixels.withUnsafeBytes { Data($0) }
        let displacement = CIImage(
            bitmapData: bitmap,
            bytesPerRow: gridSize * 16,
            size: CGSize(width: gridSize, height: gridSize),
            format: .RGBAf,
            colorSpace: nil
        )
        let scaledMap = displacement.transformed(by: CGAffineTransform(translationX: extent.minX, y: extent.minY)
            .scaledBy(x: extent.width / CGFloat(gridSize), y: extent.height / CGFloat(gridSize)))
        filter.setValue(image.clampedToExtent(), forKey: kCIInputImageKey)
        filter.setValue(scaledMap, forKey: "inputDisplacementImage")
        filter.setValue(dispScale, forKey: kCIInputScaleKey)
        return filter.outputImage?.cropped(to: extent) ?? image
    }

    func exportMetadata(_ settings: PhotoNativeSettings, width: Int = 0, height: Int = 0) -> [String: Any] {
        guard settings.stripMetadata != true else { return [:] }
        var retained: [String: Any] = [:]
        let keys = [kCGImagePropertyExifDictionary, kCGImagePropertyTIFFDictionary, kCGImagePropertyIPTCDictionary]
        for key in keys where properties[key as String] != nil { retained[key as String] = properties[key as String] }
        if var exif = retained[kCGImagePropertyExifDictionary as String] as? [String: Any] {
            // A regenerated file has new dimensions, orientation and color space.
            exif.removeValue(forKey: kCGImagePropertyExifColorSpace as String)
            exif.removeValue(forKey: kCGImagePropertyExifMakerNote as String)
            if width > 0, height > 0 {
                exif[kCGImagePropertyExifPixelXDimension as String] = width
                exif[kCGImagePropertyExifPixelYDimension as String] = height
            }
            retained[kCGImagePropertyExifDictionary as String] = exif
        }
        if var tiff = retained[kCGImagePropertyTIFFDictionary as String] as? [String: Any] {
            tiff[kCGImagePropertyTIFFOrientation as String] = 1
            tiff.removeValue(forKey: kCGImagePropertyTIFFCompression as String)
            retained[kCGImagePropertyTIFFDictionary as String] = tiff
        }
        if settings.removeLocation == false {
            retained[kCGImagePropertyGPSDictionary as String] = properties[kCGImagePropertyGPSDictionary as String]
        } else {
            // IPTC extension fields can contain location and personal identifiers.
            retained.removeValue(forKey: kCGImagePropertyIPTCDictionary as String)
        }
        return retained
    }
}

actor PhotoNativeStore {
    private var assets: [String: PhotoNativeAsset] = [:]
    private let context: CIContext = {
        let options: [CIContextOption: Any] = [
            .workingColorSpace: CGColorSpace(name: CGColorSpace.extendedLinearDisplayP3)!,
            .workingFormat: CIFormat.RGBAh,
            .cacheIntermediates: false,
        ]
        return MTLCreateSystemDefaultDevice().map { CIContext(mtlDevice: $0, options: options) } ?? CIContext(options: options)
    }()

    func register(_ data: Data, id: String) throws -> String {
        let asset = try PhotoNativeAsset(data: data)
        let json = try JSONEncoder().encode(asset.inspection)
        assets[id] = asset
        return String(decoding: json, as: UTF8.self)
    }

    func register(encoded: String, id: String) throws -> String {
        guard UUID(uuidString: id) != nil else { throw NativePhotoError.unreadable }
        return try register(decodeOriginal(encoded), id: id)
    }

    func unregister(id: String) {
        assets.removeValue(forKey: id)
    }

    func clear() {
        assets.removeAll()
    }

    private func decodeOriginal(_ encoded: String) throws -> Data {
        guard encoded.utf8.count <= 220_000_000, let data = Data(base64Encoded: encoded)
        else { throw NativePhotoError.unreadable }
        return data
    }

    func mask(encoded: String, kind: String) throws -> Data {
        guard encoded.utf8.count <= 13_000_000, let data = Data(base64Encoded: encoded)
        else { throw NativePhotoError.unreadable }
        return try mask(data, kind: kind)
    }

    func render(id: String, settings: PhotoNativeSettings, purpose: String) throws -> Data {
        guard let asset = assets[id] else { throw NativePhotoError.unreadable }
        return try render(asset, settings: settings, purpose: purpose)
    }

    func render(encoded: String, settings: PhotoNativeSettings, purpose: String) throws -> Data {
        let asset = try PhotoNativeAsset(data: decodeOriginal(encoded))
        return try render(asset, settings: settings, purpose: purpose)
    }

    private func render(_ asset: PhotoNativeAsset, settings: PhotoNativeSettings, purpose: String) throws -> Data {
        let preview = purpose == "preview"
        let compose = purpose == "compose"
        let hdr = !compose && settings.format == "hdr"
        var image = try asset.developedImage(settings, hdr: hdr, draft: preview, applyDevelop: !compose)
        if preview {
            let scale = min(1, 1450 / max(image.extent.width, image.extent.height))
            image = image.transformed(by: CGAffineTransform(scaleX: scale, y: scale))
        }
        let bounds = image.extent.integral
        if hdr {
            guard #available(macOS 14, *) else { throw NativePhotoError.feature("HDR rendering requires macOS 14 or newer.") }
            let hlg = CGColorSpace(name: CGColorSpace.itur_2100_HLG)!
            let metadata = preview ? [:] : asset.exportMetadata(settings, width: Int(bounds.width), height: Int(bounds.height))
            let output = image.settingProperties(metadata)
            return try context.heif10Representation(of: output, colorSpace: hlg, options: [
                CIImageRepresentationOption(rawValue: kCGImageDestinationLossyCompressionQuality as String): 0.95,
            ])
        }
        let colorSpace = compose ? CGColorSpace(name: CGColorSpace.sRGB)! : destinationProfile(settings.profile, asset: asset)
        let format: CIFormat = preview || compose || settings.format == "jpeg" ? .RGBA8 : .RGBA16
        guard let pixelImage = context.createCGImage(image, from: bounds, format: format, colorSpace: colorSpace, deferred: false)
        else { throw NativePhotoError.output }
        let type: UTType = preview || compose ? .png : settings.format == "jpeg" ? .jpeg : settings.format == "png16" ? .png : .tiff
        var metadata = preview || compose ? [:] : asset.exportMetadata(settings, width: pixelImage.width, height: pixelImage.height)
        if type == .jpeg { metadata[kCGImageDestinationLossyCompressionQuality as String] = 0.95 }
        return try encode(pixelImage, type: type, metadata: metadata)
    }

    private func destinationProfile(_ profile: String?, asset: PhotoNativeAsset) -> CGColorSpace {
        if profile == "source", let space = asset.originalColorSpace() { return space }
        return CGColorSpace(name: profile == "p3" ? CGColorSpace.displayP3 : CGColorSpace.sRGB)!
    }

    func mask(_ data: Data, kind: String) throws -> Data {
        guard let source = CGImageSourceCreateWithData(data as CFData, nil),
              let properties = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [String: Any],
              let width = (properties[kCGImagePropertyPixelWidth as String] as? NSNumber)?.intValue,
              let height = (properties[kCGImagePropertyPixelHeight as String] as? NSNumber)?.intValue,
              width > 0, height > 0, Double(width) * Double(height) <= 2_000_000,
              let pixels = CGImageSourceCreateImageAtIndex(source, 0, nil)
        else { throw NativePhotoError.unreadable }
        let vision = VNImageRequestHandler(cgImage: pixels)
        let maskImage: CGImage
        switch kind {
        case "subject":
            guard #available(macOS 14, *) else { throw NativePhotoError.feature("Foreground selection requires macOS 14 or newer.") }
            let request = VNGenerateForegroundInstanceMaskRequest()
            try vision.perform([request])
            guard let mask = request.results?.first, !mask.allInstances.isEmpty else {
                throw NativePhotoError.feature("No foreground subject was detected.")
            }
            let buffer = try mask.generateScaledMaskForImage(forInstances: mask.allInstances, from: vision)
            maskImage = try renderMask(buffer, width: width, height: height)
        case "person":
            let request = VNGeneratePersonSegmentationRequest()
            request.qualityLevel = .accurate
            request.outputPixelFormat = kCVPixelFormatType_OneComponent8
            try vision.perform([request])
            guard let buffer = request.results?.first?.pixelBuffer else {
                throw NativePhotoError.feature("No person mask was produced.")
            }
            maskImage = try renderMask(buffer, width: width, height: height)
        case "faces":
            let request = VNDetectFaceRectanglesRequest()
            try vision.perform([request])
            guard let faces = request.results, !faces.isEmpty,
                  let canvas = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
                                         space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue)
            else { throw NativePhotoError.feature("No faces were detected.") }
            canvas.setFillColor(gray: 0, alpha: 1)
            canvas.fill(CGRect(x: 0, y: 0, width: width, height: height))
            canvas.setFillColor(gray: 1, alpha: 1)
            for face in faces {
                let bounds = VNImageRectForNormalizedRect(face.boundingBox, width, height)
                canvas.fillEllipse(in: bounds.insetBy(dx: -bounds.width * 0.05, dy: -bounds.height * 0.05))
            }
            guard let output = canvas.makeImage() else { throw NativePhotoError.output }
            maskImage = output
        default: throw NativePhotoError.feature("Unknown subject selection.")
        }
        return try encode(maskImage, type: .png, metadata: [:])
    }

    private func renderMask(_ buffer: CVPixelBuffer, width: Int, height: Int) throws -> CGImage {
        let source = CIImage(cvPixelBuffer: buffer, options: [.colorSpace: NSNull()])
        let image = source.transformed(by: CGAffineTransform(scaleX: CGFloat(width) / source.extent.width,
                                                             y: CGFloat(height) / source.extent.height))
        guard let output = context.createCGImage(image, from: CGRect(x: 0, y: 0, width: width, height: height),
                                                 format: .RGBA8, colorSpace: nil, deferred: false)
        else { throw NativePhotoError.output }
        return output
    }

    private func encode(_ image: CGImage, type: UTType, metadata: [String: Any]) throws -> Data {
        let data = NSMutableData()
        guard let output = CGImageDestinationCreateWithData(data, type.identifier as CFString, 1, nil)
        else { throw NativePhotoError.output }
        CGImageDestinationAddImage(output, image, metadata as CFDictionary)
        guard CGImageDestinationFinalize(output) else { throw NativePhotoError.output }
        return data as Data
    }
}
