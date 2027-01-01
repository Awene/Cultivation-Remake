// 本格修仙 · 重构引擎（纯浏览器零 Node TT 2.5.1 扩展入口）
import * as st from '/script.js'
import { loadStaticSliceData, createLocalRecoveryStore } from './src/slice-session.mjs'
import { createPlanDController, ensureExtensionSettings, getCharacterKey, isBoundSingleChat, recoveryIdentity } from './src/host-tt.mjs'
import { mountPlanDUI, checkConnections } from './src/ui.mjs'

import { createReleaseShelf } from './src/release-shelf.mjs'
import { bundled } from './src/bundled.mjs'
import { createReleases,planD,readBundle,shellVersion } from './src/release-context.mjs'
import { createArtManager } from './src/art-packs.mjs'
import { setProseArt } from './ui/prose/media.mjs'
import './ui/tutorial/index.mjs'

function boot() {
  let storage
  try { storage=window.localStorage } catch { /* 浏览器可能在访问属性时拒绝存储。 */ }
  const recoveryStore = createLocalRecoveryStore(storage)
  const ctx=SillyTavern.getContext()
  const manifest=bundled?.manifest
  const baseUrl=new URL('./',import.meta.url)
  let shelf
  try { if(manifest && globalThis.indexedDB)shelf=createReleaseShelf() } catch {}
  const releases=manifest?createReleases({
    shelf,currentGeneration:manifest.generation,initial:manifest.releaseId,
    entries:[{manifest,engine:planD,load:()=>readBundle(baseUrl)}],
    settings:ensureExtensionSettings(ctx),save:()=>ctx.saveSettingsDebounced?.()
  }):undefined
  const getStaticData=releases?.load??(()=>loadStaticSliceData(import.meta.url))
  const art=bundled?createArtManager({baseUrl,manifestHash:bundled.artHash}):undefined
  if (art) {
    setProseArt(art)
    art.prepare().catch(()=>{}) // 缺图时继续用随附占位。
  }
  let ui = null
  let refreshStatus
  const controller = createPlanDController({
    st,
    getStaticData,releases,art,checkConnections,
    recoveryStore,
    onUiUpdate: (u) => {
      ui?.refreshUI(u)
      // 工具循环的进度只更新行动栏，状态栏随提交、聊天事件和节点变化刷新。
      if(!u?.running)refreshStatus?.()
    }
  })
  window.cultivationRemakeBeforeGeneration = controller.interceptGeneration
  ui = mountPlanDUI({ st, controller })
  releases?.ready.then(()=>ui.refreshUI())
  // 独立加载，状态栏资源缺失时不影响已有开局和结算。
  import('./ui/status/index.mjs').then(({mountStatus})=>{
    refreshStatus=mountStatus({st,art,controller,loadStatic:getStaticData,
      scope:()=>recoveryIdentity(SillyTavern.getContext()),
      bound:()=>isBoundSingleChat(SillyTavern.getContext())})
  }).catch(err=>console.warn('[Cultivation-Remake] 楼层状态栏未加载',err))

  // 暴露只读/受控句柄供离线隔离验收脚本调用（绝不暴露密钥）
  window.__CULTIVATION_REMAKE_PLAN_D__ = {
    version: shellVersion,
    controller,
    recoveryStore,
    ensureSettings: () => ensureExtensionSettings(SillyTavern.getContext()),
    isBoundSingleChat: () => isBoundSingleChat(SillyTavern.getContext()),
    bindCurrentCharacter: (flag = true) => {
      const ctx = SillyTavern.getContext()
      const key = getCharacterKey(ctx)
      if (!key) return false
      const cfg = ensureExtensionSettings(ctx)
      cfg.boundCharacters ??= {}
      cfg.boundCharacters[key] = Boolean(flag)
      ui?.refreshUI()
      refreshStatus?.()
      return true
    },
    refreshUI: () => { ui?.refreshUI(); refreshStatus?.() }
  }
}

st.eventSource.once(st.event_types.APP_READY, () => {
  try {
    boot()
  } catch (err) {
    console.error('[Cultivation-Remake] 初始化失败:', err)
  }
})
