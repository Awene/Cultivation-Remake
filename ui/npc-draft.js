// 酒馆和独立试阅共用。只改同一个人物、同一类操作的完整指令行，保留叙事和其他人物的草稿。
globalThis.RemakeNpcDraft = {
  revise(input, choices, command) {
    if (!input || input.disabled || input.readOnly) return
    const accepted=new Set(choices.map(a=>a.command))
    if (command && !accepted.has(command)) return
    const lines=input.value ? input.value.split(/\r?\n/) : []
    const index=lines.findIndex(line=>accepted.has(line.trim()))
    const next=lines.filter(line=>!accepted.has(line.trim()))
    if (command) next.splice(index<0 ? next.length : index,0,command)
    const value=next.join('\n')
    if (value===input.value) return
    input.value=value
    input.dispatchEvent(new Event('input',{bubbles:true}))
  }
}
