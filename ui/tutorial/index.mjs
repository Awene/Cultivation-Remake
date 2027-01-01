import '../theme.js'
import { art, openingArt } from '../prose/media.mjs'
import './fundamentals.js'
import './cultivation.js'
import './combat.js'
import './crafting.js'
import './terms.js'
import './book.js'

// 使用现有正文 / 开局画稿路径，让可选美术包与内置占位图沿用同一解析器。
const scenes = new Set(['chapter-disc', 'ascent', 'sky', 'snow', 'inn', 'chapter-errand', 'vista'])
globalThis.RemakeTutorial.mount({
  sheet: new URL('./book.css', import.meta.url).href,
  picture: key => scenes.has(key) ? openingArt(key) : art(key)
})
