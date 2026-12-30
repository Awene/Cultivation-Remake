// 纯浏览器 / WebView 兼容入口（零 node:* 依赖）
import { createWorldGraph } from './graph.mjs'
import { createLoreProvider } from './lore.mjs'
import { createWorldTools } from './tools.mjs'
import { createVisionEngine } from './vision.mjs'

export * from './yaml-lite.mjs'
export * from './graph.mjs'
export * from './lore.mjs'
export * from './tools.mjs'
export * from './vision.mjs'

export function createWorldSystem(rawGraph, customLore = {}, npcCatalog) {
  const graph = createWorldGraph(rawGraph)
  const lore = createLoreProvider(graph, customLore, npcCatalog)
  const tools = createWorldTools(graph, lore)
  const vision = createVisionEngine(graph, lore, tools)
  return { graph, lore, tools, vision }
}
