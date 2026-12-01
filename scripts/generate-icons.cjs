// Draws the Transcriptor logo (13 sound bars) as SVG and renders the PNG icons with Electron.
// Run with: npm run icons
const { app, BrowserWindow } = require('electron')
const { mkdirSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')

const SPAN = 155
const HALF = [
  { x: 0, w: 4, h: 14 },
  { x: 8, w: 6, h: 23 },
  { x: 18, w: 7, h: 32 },
  { x: 30, w: 7, h: 66 },
  { x: 42, w: 9, h: 46 },
  { x: 56, w: 9, h: 70 }
]
const CENTER = { x: 71.5, w: 12, h: 93 }
const BARS = [...HALF, CENTER, ...HALF.map((bar) => ({ ...bar, x: SPAN - bar.x - bar.w })).reverse()]
const TALLEST = CENTER.h

function barsSvg(size, width, color) {
  const scale = width / SPAN
  const left = (size - width) / 2
  const middle = size / 2
  return BARS.map((bar) => {
    const w = bar.w * scale
    const h = bar.h * scale
    return `<rect x="${(left + bar.x * scale).toFixed(2)}" y="${(middle - h / 2).toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" rx="${(w / 2).toFixed(2)}" fill="${color}"/>`
  }).join('')
}

function appIconSvg(size) {
  const radius = size * 0.22
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" rx="${radius}" fill="#000"/>${barsSvg(size, size * 0.7, '#fff')}</svg>`
}

function trayIconSvg(size, color) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${barsSvg(size, size, color)}</svg>`
}

// Renders all three icons once at 512 px on one transparent page, then crops and scales each one.
async function renderAll() {
  const size = 512
  const svgs = [appIconSvg(size), trayIconSvg(size, '#fff'), trayIconSvg(size, '#000')]
  const window = new BrowserWindow({ width: size * svgs.length, height: size, show: false, frame: false, transparent: true, backgroundColor: '#00000000', webPreferences: { offscreen: true } })
  const page = join(app.getPath('temp'), `transcriptor-icons-${Date.now()}.html`)
  writeFileSync(page, `<html><body style="margin:0;background:transparent;display:flex">${svgs.join('')}</body></html>`)
  await window.loadFile(page)
  await new Promise((resolve) => setTimeout(resolve, 300))
  const shots = []
  for (let index = 0; index < svgs.length; index++) shots.push(await window.webContents.capturePage({ x: index * size, y: 0, width: size, height: size }))
  window.destroy()
  return shots
}

function scaled(image, size) {
  return image.resize({ width: size, height: size, quality: 'best' }).toPNG()
}

app.whenReady().then(async () => {
  const root = join(__dirname, '..')
  mkdirSync(join(root, 'build'), { recursive: true })
  mkdirSync(join(root, 'resources'), { recursive: true })
  const [appIcon, white, black] = await renderAll()
  writeFileSync(join(root, 'build', 'icon.svg'), appIconSvg(512))
  writeFileSync(join(root, 'build', 'icon.png'), scaled(appIcon, 512))
  writeFileSync(join(root, 'resources', 'icon.png'), scaled(appIcon, 256))
  writeFileSync(join(root, 'resources', 'tray-white.png'), scaled(white, 32))
  writeFileSync(join(root, 'resources', 'tray-black.png'), scaled(black, 32))
  console.log(`Icons written (${BARS.length} bars, tallest ${TALLEST}).`)
  app.exit(0)
}).catch((error) => {
  console.error(error)
  app.exit(1)
})
