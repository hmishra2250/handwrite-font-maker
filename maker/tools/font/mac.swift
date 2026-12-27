// Draws text through CoreText, as Mac programs do: swift mac.swift <picture.png> <font files>. Run by check.ts.
// The fonts are registered for this process alone, so nothing is installed.
import AppKit
import CoreText

let arguments = CommandLine.arguments, files = arguments.dropFirst(2), size: CGFloat = 44, row = 78
let text = "Hello, little letters: see the ee, ll and that fi. To Va"
let context = CGContext(data: nil, width: 1500, height: files.count * row, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
context.setFillColor(CGColor(gray: 1, alpha: 1))
context.fill(CGRect(x: 0, y: 0, width: context.width, height: context.height))
var good = 0, bad = 0

func glyphs(_ text: String, _ font: CTFont) -> [CGGlyph] {
  let line = CTLineCreateWithAttributedString(NSAttributedString(string: text, attributes: [.font: font]))
  return (CTLineGetGlyphRuns(line) as! [CTRun]).flatMap { run -> [CGGlyph] in
    var out = [CGGlyph](repeating: 0, count: CTRunGetGlyphCount(run))
    CTRunGetGlyphs(run, CFRange(), &out)
    return out
  }
}

for (index, file) in files.enumerated() {
  let url = URL(fileURLWithPath: file) as CFURL, name = (file as NSString).lastPathComponent
  var problem: Unmanaged<CFError>?
  guard CTFontManagerRegisterFontsForURL(url, .process, &problem), let found = CTFontManagerCreateFontDescriptorsFromURL(url) as? [CTFontDescriptor], let first = found.first else {
    print("BAD ", name, "- CoreText refuses it:", problem?.takeRetainedValue().localizedDescription ?? "unknown")
    bad += 1
    continue
  }
  let font = CTFontCreateWithFontDescriptor(first, size, nil), traits = CTFontGetSymbolicTraits(font)
  let turns = glyphs("eee e", font), turning = turns.count == 5 && turns[0] != turns[1] && turns[1] != turns[2] && turns[2] != turns[4]
  let byName = CTFontCopyPostScriptName(CTFontCreateWithName(CTFontCopyPostScriptName(font), size, nil)) == CTFontCopyPostScriptName(font)
  good += byName ? 1 : 0
  bad += byName ? 0 : 1
  print(byName ? "    " : "BAD ", name, "-", CTFontCopyFamilyName(font), "|", CTFontCopyFullName(font), traits.contains(.traitBold) ? "| bold" : "", turning ? "| e takes turns" : "", "| line height", String(format: "%.2f", (CTFontGetAscent(font) + CTFontGetDescent(font) + CTFontGetLeading(font)) / size))
  let line = CTLineCreateWithAttributedString(NSAttributedString(string: text, attributes: [.font: font, .foregroundColor: NSColor.black]))
  context.textPosition = CGPoint(x: 14, y: CGFloat((files.count - 1 - index) * row) + 26)
  CTLineDraw(line, context)
}
let picture = CGImageDestinationCreateWithURL(URL(fileURLWithPath: arguments[1]) as CFURL, "public.png" as CFString, 1, nil)!
CGImageDestinationAddImage(picture, context.makeImage()!, nil)
CGImageDestinationFinalize(picture)
print("CoreText takes and finds \(good) fonts, and refuses \(bad)")
exit(bad > 0 ? 1 : 0)
