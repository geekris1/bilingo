// 生成 public/icons 下的扩展图标，图形与 src/shared/Logo.tsx 保持一致。
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'

const outDir = resolve(dirname(fileURLToPath(import.meta.url)), '../public/icons')
const SIZES = [16, 32, 48, 128]

const ACCENT = [0x4f, 0x46, 0xe5]
const RADIUS = 6.5
const STROKE = 1.05
const LINES = [
  { x1: 6.5, x2: 17.5, y: 7.2, opacity: 1 },
  { x1: 6.5, x2: 13.5, y: 10.6, opacity: 0.5 },
  { x1: 6.5, x2: 16, y: 14, opacity: 1 },
  { x1: 6.5, x2: 12, y: 17.4, opacity: 0.5 },
]

function roundedRectDistance(x, y) {
  const qx = Math.abs(x - 12) - (12 - RADIUS)
  const qy = Math.abs(y - 12) - (12 - RADIUS)
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - RADIUS
}

function segmentDistance(x, y, { x1, x2, y: ly }) {
  const cx = Math.min(Math.max(x, x1), x2)
  return Math.hypot(x - cx, y - ly) - STROKE
}

const coverage = (d, unitsPerPx) => Math.min(1, Math.max(0, 0.5 - d / unitsPerPx))

function render(size) {
  const unitsPerPx = 24 / size
  const pixels = Buffer.alloc(size * size * 4)
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = (px + 0.5) * unitsPerPx
      const y = (py + 0.5) * unitsPerPx
      const a = coverage(roundedRectDistance(x, y), unitsPerPx)
      let [r, g, b] = ACCENT
      for (const line of LINES) {
        const w = coverage(segmentDistance(x, y, line), unitsPerPx) * line.opacity
        r += (255 - r) * w
        g += (255 - g) * w
        b += (255 - b) * w
      }
      const i = (py * size + px) * 4
      pixels[i] = Math.round(r)
      pixels[i + 1] = Math.round(g)
      pixels[i + 2] = Math.round(b)
      pixels[i + 3] = Math.round(a * 255)
    }
  }
  return pixels
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

function crc32(buf) {
  let c = 0xffffffff
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

function encodePng(size, rgba) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header[8] = 8
  header[9] = 6
  const raw = Buffer.alloc((size * 4 + 1) * size)
  for (let y = 0; y < size; y++) {
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

mkdirSync(outDir, { recursive: true })
for (const size of SIZES) {
  writeFileSync(resolve(outDir, `icon-${size}.png`), encodePng(size, render(size)))
}
console.log(`icons written to ${outDir}`)
