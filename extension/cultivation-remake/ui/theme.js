// TT、开局 iframe 和 file: 试阅页共用。普通脚本和 ES 模块均可加载，不依赖酒馆或存档。
;(() => {
  const root=globalThis
  if(root.RemakeTheme)return
  const shared=root.window?.frameElement?.remakeOpening?.theme
  if(shared){
    root.RemakeTheme=shared
    return
  }

  const key='cultivation-remake.theme'
  const previous='remake-moon-opening-theme'
  const system=root.matchMedia?.('(prefers-color-scheme: dark)')
  const listeners=new Set()
  const read=key=>{
    try{return root.localStorage?.getItem(key)}catch{return null}
  }
  const valid=v=>v==='light'||v==='dark'
  const stored=read(key)
  let preference=valid(stored)?stored:read(previous)
  // 旧试阅链接只在没有个人选择时决定此页底色，不把链接中的模式写回其他页面。
  if(!valid(preference)&&root.document?.currentScript?.hasAttribute('data-remake-preview')){
    const query=new URLSearchParams(root.location.hash.slice(1))
    if(valid(query.get('theme')))preference=query.get('theme')
    else if(query.has('night'))preference=query.get('night')==='0'?'light':'dark'
  }
  const current=()=>valid(preference)?preference==='dark':!!system?.matches
  let dark=current()
  const apply=()=>{
    // 专用属性仅供本格修仙的样式使用。宿主自己的 data-theme、色彩方案保持原样。
    const el=root.document?.documentElement
    if(el)el.dataset.remakeTheme=dark?'dark':'light'
  }
  apply()
  function refresh(){
    if(dark===current())return
    dark=current()
    apply()
    for(const fn of listeners){
      try{fn(dark)}catch(e){console.error('[本格修仙] 更新日夜显示失败',e)}
    }
  }
  function set(value){
    if(!valid(value))return
    preference=value
    try{root.localStorage.setItem(key,value)}catch{/* 禁用存储时仍可在本次打开期间同步。 */}
    refresh()
  }
  function onChange(fn){
    listeners.add(fn)
    return ()=>listeners.delete(fn)
  }
  function toggle(){set(dark?'light':'dark')}
  root.RemakeTheme=Object.freeze({
    get dark(){return dark},
    get value(){return dark?'dark':'light'},
    set,toggle,onChange,
    subscribe(fn){fn(dark);return onChange(fn)}
  })
  system?.addEventListener?.('change',refresh)
  root.addEventListener?.('storage',event=>{
    if(event.key!==key && event.key!==null)return
    preference=read(key)
    refresh()
  })
})()
