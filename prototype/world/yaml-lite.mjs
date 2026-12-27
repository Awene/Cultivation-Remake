// 轻量零依赖 YAML 子集解析器（纯 ESM，Node 与浏览器通用）。
// 完整支持本工程世界书 YAML 写法：
// - 缩进映射与嵌套列表（含 `- key: val` 紧凑对象列表）
// - 行内流式集合 `[a, b, 1]` 与 `{ k: v, a: [1, 2] }`
// - 折叠/保留多行文本 `>-` / `>` / `|-` / `|`
// - 引号字符串、数字、布尔、null 与 `#` 注释

function stripInlineComment(str) {
  let inSingle = false, inDouble = false
  for (let i = 0; i < str.length; i++) {
    const ch = str[i]
    if (ch === "'" && !inDouble) inSingle = !inSingle
    else if (ch === '"' && !inSingle && str[i - 1] !== '\\') inDouble = !inDouble
    else if (ch === '#' && !inSingle && !inDouble && (i === 0 || /\s/.test(str[i - 1]))) {
      return str.slice(0, i).trimEnd()
    }
  }
  return str.trimEnd()
}

function splitTopLevel(str, sep = ',') {
  const parts = []
  let cur = '', depth = 0, inSingle = false, inDouble = false
  for (let i = 0; i < str.length; i++) {
    const ch = str[i]
    if (ch === "'" && !inDouble) inSingle = !inSingle
    else if (ch === '"' && !inSingle && str[i - 1] !== '\\') inDouble = !inDouble
    else if (!inSingle && !inDouble) {
      if (ch === '[' || ch === '{') depth++
      else if (ch === ']' || ch === '}') depth--
      else if (ch === sep && depth === 0) {
        parts.push(cur.trim())
        cur = ''
        continue
      }
    }
    cur += ch
  }
  if (cur.trim() !== '') parts.push(cur.trim())
  return parts
}

function findKeyColon(str) {
  let inSingle = false, inDouble = false, depth = 0
  for (let i = 0; i < str.length; i++) {
    const ch = str[i]
    if (ch === "'" && !inDouble) inSingle = !inSingle
    else if (ch === '"' && !inSingle && str[i - 1] !== '\\') inDouble = !inDouble
    else if (!inSingle && !inDouble) {
      if (ch === '[' || ch === '{') depth++
      else if (ch === ']' || ch === '}') depth--
      else if (ch === ':' && depth === 0 && (i + 1 === str.length || /\s/.test(str[i + 1]))) {
        return i
      }
    }
  }
  return -1
}

function parseScalar(raw) {
  const s = raw.trim()
  if (s === '' || s === 'null' || s === '~') return null
  if (s === 'true') return true
  if (s === 'false') return false
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    if (s.startsWith('"')) {
      try { return JSON.parse(s) } catch { return s.slice(1, -1) }
    }
    return s.slice(1, -1).replace(/''/g, "'")
  }
  if (s.startsWith('[') && s.endsWith(']')) {
    const inner = s.slice(1, -1).trim()
    if (!inner) return []
    return splitTopLevel(inner, ',').map(parseScalar)
  }
  if (s.startsWith('{') && s.endsWith('}')) {
    const inner = s.slice(1, -1).trim()
    const obj = {}
    if (!inner) return obj
    for (const pair of splitTopLevel(inner, ',')) {
      const ci = findKeyColon(pair)
      if (ci === -1) continue
      const k = parseKey(pair.slice(0, ci))
      const v = parseScalar(pair.slice(ci + 1))
      obj[k] = v
    }
    return obj
  }
  if (/^[+-]?\d+(\.\d+)?$/.test(s)) return Number(s)
  return s
}

function parseKey(raw) {
  const s = raw.trim()
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return s.slice(1, -1)
  }
  return s
}

export function parseYaml(text) {
  const rawLines = String(text || '').replace(/\r\n?/g, '\n').split('\n')
  const lines = []
  for (let i = 0; i < rawLines.length; i++) {
    const raw = rawLines[i]
    const trimmed = raw.trim()
    if (!trimmed || trimmed.startsWith('#')) {
      lines.push({ indent: -1, text: '', blank: true, raw })
      continue
    }
    const indent = raw.match(/^ */)[0].length
    lines.push({ indent, text: stripInlineComment(raw.slice(indent)), blank: false, raw })
  }

  let idx = 0
  function skipBlanks() {
    while (idx < lines.length && lines[idx].blank) idx++
  }

  function parseBlockScalar(parentIndent, style) {
    const fold = style.startsWith('>')
    const chompStrip = style.endsWith('-')
    const chunks = []
    let baseIndent = -1
    while (idx < lines.length) {
      const ln = lines[idx]
      if (ln.blank) {
        chunks.push('')
        idx++
        continue
      }
      if (ln.indent <= parentIndent) break
      if (baseIndent === -1) baseIndent = ln.indent
      chunks.push(ln.raw.slice(Math.min(baseIndent, ln.indent)))
      idx++
    }
    while (chunks.length && chunks[chunks.length - 1] === '') chunks.pop()
    if (!fold) {
      return chunks.join('\n') + (chompStrip ? '' : '\n')
    }
    let out = ''
    for (let i = 0; i < chunks.length; i++) {
      const cur = chunks[i].trim()
      if (cur === '') {
        out += '\n'
      } else {
        if (out && !out.endsWith('\n')) out += ''
        out += cur
      }
    }
    return chompStrip ? out.trim() : out.trim() + '\n'
  }

  function parseNode(expectedIndent) {
    skipBlanks()
    if (idx >= lines.length || lines[idx].indent < expectedIndent) return null
    const baseIndent = lines[idx].indent
    if (lines[idx].text === '-' || lines[idx].text.startsWith('- ')) {
      return parseSeq(baseIndent)
    }
    return parseMap(baseIndent)
  }

  function parseSeq(seqIndent) {
    const arr = []
    while (true) {
      skipBlanks()
      if (idx >= lines.length) break
      const ln = lines[idx]
      if (ln.indent < seqIndent) break
      if (ln.indent > seqIndent || !(ln.text === '-' || ln.text.startsWith('- '))) break
      const afterDash = ln.text.length > 1 ? ln.text.slice(2).trim() : ''
      idx++
      if (!afterDash) {
        arr.push(parseNode(seqIndent + 1))
        continue
      }
      if (afterDash === '>' || afterDash === '>-' || afterDash === '|' || afterDash === '|-') {
        arr.push(parseBlockScalar(seqIndent, afterDash))
        continue
      }
      const ci = findKeyColon(afterDash)
      if (ci !== -1 && !afterDash.startsWith('{') && !afterDash.startsWith('[')) {
        const obj = {}
        const k = parseKey(afterDash.slice(0, ci))
        const rest = afterDash.slice(ci + 1).trim()
        const itemIndent = seqIndent + 2
        if (rest === '>' || rest === '>-' || rest === '|' || rest === '|-') {
          obj[k] = parseBlockScalar(itemIndent, rest)
        } else if (rest === '') {
          obj[k] = parseNode(itemIndent + 1)
        } else {
          obj[k] = parseScalar(rest)
        }
        // 读取同级剩余键值
        skipBlanks()
        if (idx < lines.length && lines[idx].indent >= itemIndent && !(lines[idx].text === '-' || lines[idx].text.startsWith('- '))) {
          Object.assign(obj, parseMap(lines[idx].indent))
        }
        arr.push(obj)
      } else {
        arr.push(parseScalar(afterDash))
      }
    }
    return arr
  }

  function parseMap(mapIndent) {
    const obj = {}
    while (true) {
      skipBlanks()
      if (idx >= lines.length) break
      const ln = lines[idx]
      if (ln.indent < mapIndent) break
      if (ln.indent > mapIndent) break
      if (ln.text === '-' || ln.text.startsWith('- ')) break
      const ci = findKeyColon(ln.text)
      if (ci === -1) { idx++; continue }
      const k = parseKey(ln.text.slice(0, ci))
      const rest = ln.text.slice(ci + 1).trim()
      idx++
      if (rest === '>' || rest === '>-' || rest === '|' || rest === '|-') {
        obj[k] = parseBlockScalar(mapIndent, rest)
      } else if (rest === '') {
        skipBlanks()
        if (idx < lines.length && lines[idx].indent > mapIndent) {
          obj[k] = parseNode(lines[idx].indent)
        } else {
          obj[k] = null
        }
      } else {
        obj[k] = parseScalar(rest)
      }
    }
    return obj
  }

  return parseNode(0) || {}
}
