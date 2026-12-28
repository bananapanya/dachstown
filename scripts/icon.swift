// macOS 앱 아이콘(icon.icns)을 만든다. macOS 26부터는 둥근 사각형을 채우지 않은 아이콘을 회색 상자에 넣어
// 작게 보여 주므로, Windows와 함께 쓰는 닥스 그림(icon.png) 뒤에 하늘과 풀밭을 깔아 사각형을 채운다.
//   xcrun swift scripts/icon.swift
import AppKit

let icons = URL(fileURLWithPath:#filePath).deletingLastPathComponent().appendingPathComponent("../src-tauri/icons")
let dog = NSBitmapImageRep(data:try Data(contentsOf:icons.appendingPathComponent("icon.png")))!
/// 원본은 16x16 도트다. 아이콘의 1도트는 42픽셀이고, 가로 20도트가 사각형을 덮는다.
let dots = 16, dot = 42, across = 20, edge = 92

func color(_ hex: Int) -> NSColor {
    NSColor(srgbRed:CGFloat(hex >> 16) / 255,green:CGFloat(hex >> 8 & 255) / 255,blue:CGFloat(hex & 255) / 255,alpha:1)
}
/// 위에서 센 줄의 배경색.
func ground(_ row: Int) -> NSColor {
    switch row {
    case 0..<4: color(0x5FA8DC)
    case 4..<8: color(0x8CC6EA)
    case 8..<12: color(0xBFE1F4)
    case 12..<15: color(0xDCF0FA)
    case 15: color(0x8CBF5F)
    case 16..<18: color(0x74AB4E)
    default: color(0x5C9241)
    }
}
/// 구름과 풀. 열, 줄, 너비, 색.
let details = [(3,4,4,0xF4FBFF),(2,5,7,0xF4FBFF),(13,2,3,0xF4FBFF),(12,3,6,0xF4FBFF),
               (4,17,1,0x8CBF5F),(9,18,1,0x74AB4E),(14,17,1,0x8CBF5F),(16,18,1,0x74AB4E)]

func draw(_ size: Int) -> Data {
    let rep = NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:size,pixelsHigh:size,bitsPerSample:8,
                               samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.calibratedRGB,bytesPerRow:0,bitsPerPixel:0)!
        .retagging(with:.sRGB)!
    NSGraphicsContext.saveGraphicsState()
    let context = NSGraphicsContext(bitmapImageRep:rep)!
    NSGraphicsContext.current = context
    defer { NSGraphicsContext.restoreGraphicsState() }
    context.cgContext.scaleBy(x:CGFloat(size) / 1024,y:CGFloat(size) / 1024)
    // Apple의 틀: 1024 안에 824짜리 둥근 사각형.
    NSBezierPath(roundedRect:NSRect(x:100,y:100,width:824,height:824),xRadius:185,yRadius:185).addClip()
    func fill(_ x: Int, _ row: Int, _ width: Int, _ color: NSColor) {
        color.setFill()
        // 이웃한 도트 사이에 틈이 비치지 않게 한 픽셀 겹친다.
        NSRect(x:edge + x * dot,y:1024 - edge - (row + 1) * dot - 1,width:width * dot + 1,height:dot + 1).fill()
    }
    for row in 0..<across { fill(0,row,across,ground(row)) }
    for (x, row, width, hex) in details { fill(x,row,width,color(hex)) }
    // 닥스는 가운데에, 발은 풀밭에 둔다.
    for y in 0..<dots {
        for x in 0..<dots {
            let at = dog.pixelsWide / dots
            var rgba = [0,0,0,0]
            dog.getPixel(&rgba,atX:x * at + at / 2,y:y * at + at / 2)
            if rgba[3] > 127 { fill(x + 2,y + 2,1,color(rgba[0] << 16 | rgba[1] << 8 | rgba[2])) }
        }
    }
    return rep.representation(using:.png,properties:[:])!
}

let set = FileManager.default.temporaryDirectory.appendingPathComponent("DachsTown-\(getpid()).iconset")
try FileManager.default.createDirectory(at:set,withIntermediateDirectories:true)
defer { try? FileManager.default.removeItem(at:set) }
for side in [16,32,128,256,512] {
    try draw(side).write(to:set.appendingPathComponent("icon_\(side)x\(side).png"))
    try draw(side * 2).write(to:set.appendingPathComponent("icon_\(side)x\(side)@2x.png"))
}
let tool = try Process.run(URL(fileURLWithPath:"/usr/bin/iconutil"),arguments:["-c","icns","-o",icons.appendingPathComponent("icon.icns").path,set.path])
tool.waitUntilExit()
if tool.terminationStatus != 0 { exit(1) }
