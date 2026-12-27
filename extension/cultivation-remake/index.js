// 本格修仙 · 重构引擎（方案 D · 纯浏览器零 Node TT 2.5.1 扩展入口）
import * as st from '/script.js'
import { loadStaticSliceData, createLocalRecoveryStore } from './src/slice-session.mjs'
import { createPlanDController, ensureExtensionSettings, getCharacterKey, isBoundSingleChat } from './src/host-tt.mjs'
import { mountPlanDUI } from './src/ui.mjs'

let cachedStaticData = null
async function getStaticData() {
  if (!cachedStaticData) {
    cachedStaticData = await loadStaticSliceData(import.meta.url)
  }
  return cachedStaticData
}

function boot() {
  const recoveryStore = createLocalRecoveryStore(window.localStorage)
  let ui = null
  const controller = createPlanDController({
    st,
    getStaticData,
    recoveryStore,
    onUiUpdate: (u) => ui?.refreshUI(u)
  })
  ui = mountPlanDUI({ st, controller })

  // 暴露只读/受控句柄供离线隔离验收脚本调用（绝不暴露密钥）
  window.__CULTIVATION_REMAKE_PLAN_D__ = {
    version: '0.1.0',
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
      return true
    },
    refreshUI: () => ui?.refreshUI()
  }
}

st.eventSource.once(st.event_types.APP_READY, () => {
  try {
    boot()
  } catch (err) {
    console.error('[Cultivation-Remake Plan D] 初始化失败:', err)
  }
})
