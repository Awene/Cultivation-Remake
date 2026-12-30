// 凡界空间视野、节点检索、三灯世界书与寻路参考系统统一入口
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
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

export function loadPilotLoreTexts() {
  const dir = fileURLToPath(new URL('../../lore/fanjie', import.meta.url))
  if (fs.existsSync(dir)) {
    const files = fs.readdirSync(dir).filter(f => f.endsWith('.yaml')).sort()
    if (files.length) return files.map(f => fs.readFileSync(new URL(`../../lore/fanjie/${f}`, import.meta.url), 'utf8'))
  }
  const pilotPath = fileURLToPath(new URL('../../doc/世界书/样板_04_辰州.yaml', import.meta.url))
  return fs.existsSync(pilotPath) ? [fs.readFileSync(pilotPath, 'utf8')] : []
}

export function loadDefaultWorldSystem(customLore) {
  const graphPath = fileURLToPath(new URL('../../map/编图/凡界图谱.json', import.meta.url))
  const raw = JSON.parse(fs.readFileSync(graphPath, 'utf8'))
  const loreInput = customLore !== undefined ? customLore : loadPilotLoreTexts()
  return createWorldSystem(raw, loreInput)
}
