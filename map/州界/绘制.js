// 仅正式合卷加载。题名、沿界晕染和界线与地图共用世界坐标，不占用命中层。
window.createZhouLayer = function (data, button, redraw, warn) {
  const { l, t, w, h, cellW, cellH, zScale, places } = data
  const paths = data.lines.map(d => new Path2D(d))
  function load(file) {
    const im = new Image()
    im.onload = redraw
    im.onerror = warn
    im.src = '州界/' + file + '.webp'
    return im
  }
  const titles = load('舒体')
  let wash, enabled = false
  button.onclick = () => {
    enabled = !enabled
    button.setAttribute('aria-pressed', String(enabled))
    if (enabled && !wash) wash = load('晕染')
    redraw()
  }

  function borders(ctx, s) {
    if (!enabled) return
    ctx.save()
    ctx.translate(l, t)
    // 近看保留精绘卷的墨线。晕染和线宽按屏幕尺寸减弱，不把全图样张放大。
    const opacity = Math.max(.32, Math.min(1, 2.4 / s))
    if (wash?.naturalWidth) {
      ctx.globalAlpha = .74 * opacity
      ctx.drawImage(wash, 0, 0, w, h)
      ctx.globalCompositeOperation = 'color'
      ctx.globalAlpha = .64 * opacity
      ctx.drawImage(wash, 0, 0, w, h)
      ctx.globalCompositeOperation = 'source-over'
    }
    ctx.globalAlpha = .6 + .4 * opacity
    ctx.lineCap = ctx.lineJoin = 'round'
    const unit = Math.max(.62, Math.min(1.35, s)) / s
    function stroke(path, width, color) {
      ctx.lineWidth = width * unit
      ctx.strokeStyle = color
      ctx.stroke(path)
    }
    stroke(paths[0], 3.1, '#52402588')
    stroke(paths[0], 1.68, '#fff1cc')
    ctx.setLineDash([4 * unit, 4 * unit])
    stroke(paths[1], 2.9, '#27414089')
    stroke(paths[1], 1.45, '#fff4d9f0')
    ctx.restore()
  }

  function names(ctx, s) {
    ctx.save()
    const factor = Math.min(1.55, Math.max(1, .35 / s))
    const dw = cellW * factor, dh = cellH * factor
    const sw = cellW * zScale, sh = cellH * zScale
    ctx.imageSmoothingQuality = 'high'
    for (const [i, [name, x, y]] of places.entries()) {
      if (titles.naturalWidth) {
        ctx.drawImage(titles, i % 4 * sw, Math.floor(i / 4) * sh, sw, sh, x - dw / 2, y - dh / 2, dw, dh)
      } else {
        ctx.font = 33 * factor + 'px STXingkai,KaiTi,serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = '#312520'
        ctx.fillText(name, x, y)
      }
    }
    ctx.restore()
  }
  return { borders, names }
}
