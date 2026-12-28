// TT 2.5.1 垂直切片真实 5 模块后端引擎：
//   1. 世界引擎 (prototype/world)：凡界图谱 + 04_辰州.yaml
//   2. 人物预设 + 分层世界书 (data/presets/characters + lore/characters)：韩映雪 + 沈青舟/厉无常真实生成
//   3. 真实战斗引擎 (prototype/combat/session.mjs 连续战斗)
//   4. 3,000 楼记忆引擎 + plan_handoff 编译器 (prototype/memory)
//   5. 自修结算核验与原子落盘引擎 (prototype/settlement)

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { 创建样本 } from '../character/profile/model.mjs'
import { 个人战后收获 } from '../combat/experience.mjs'
import { 连续战斗 } from '../combat/session.mjs'
import { 读数 } from '../combat/rules.mjs'
import { 建立功法索引 } from '../combat/arts.mjs'
import { createWorldSystem, parseYaml } from '../world/index.mjs'
import { MemoryEngine } from '../memory/memory.mjs'
import { compileGeminiBrief } from '../memory/handoff.mjs'
import { parseInlineProfiles, validateAndStageSettlement, hashText } from '../settlement/mvu-commit.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REMAKE_ROOT = path.resolve(__dirname, '../..')

export const SLICE_SCENE = {
  floor: 2405,
  timeText: '7217年12月6日 申时末',
  characterName: '本格修仙 · 辰州切片',
  firstMes: '冬末的辰州剑麓外山雪谷寒风割面。你（沈青舟，元婴初期）随飞雪剑脉脉主韩映雪沿东线山道巡查，刚转过冰崖弯道，前方积雪石阶上便横出一名身穿绿绮鹿纹短衫的千形宗元婴执事厉无常，手中已掣出灵盾拦住去路。',
  playerInput: '见千形宗元婴执事厉无常亮出兵刃拦路，我催动灵力迎上去，朝身旁韩脉主低喝一句：“脉主替我压阵防他暗手，我先亲自和他硬碰三招试试深浅！”'
}

// TT 2.5.1 原生 Agent 工具注册 schema（避免 type union 数组，确保 TT Zod 校验 100% 兼容）
export const TT_PLANNER_TOOLS = [
  {
    name: 'search_nodes',
    description: '按地名关键词查询凡界合法正式节点 ID。',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: '地名关键词' },
        domain: { type: 'string', description: '可选大域过滤' }
      },
      required: ['query'],
      additionalProperties: false
    }
  },
  {
    name: 'search_memory',
    description: '按关键词检索当前存档分支的长期记忆事件。',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: '关键词' },
        status: { type: 'string', enum: ['all', 'active', 'fulfilled', 'expired'] }
      },
      required: ['query'],
      additionalProperties: false
    }
  },
  {
    name: 'advance_battle',
    description: '调用真实本地战斗引擎结算 1~3 轮交锋，返回逐轮完整战报、战后态势、面板编号以及各角色实际动用的装备/功法/灵兽傀儡归属表。所有硬数值变动仅暂存在内存 stagedSave，不直接写盘。',
    inputSchema: {
      type: 'object',
      properties: {
        rounds: { type: 'integer', minimum: 1, maximum: 5, description: '结算轮数（每轮 1 秒），本次试招请填 3' },
        battleType: { type: 'string', enum: ['死斗', '切磋'], description: '战斗类型' },
        allyJoin: { type: 'boolean', description: '友方韩映雪是否参战（仅压阵不参战填 false）' }
      },
      required: ['rounds', 'battleType', 'allyJoin'],
      additionalProperties: false
    }
  },
  {
    name: 'submit_plan_handoff',
    description: '规划与战斗计算完成后，提交本轮结构化交接单给扩展安检并编译为给正文模型的中文简报。所有叙述字段必须使用纯电影场记体，严禁替角色写完整对话引号台词或文学修辞。通过后请立即调用 workspace_finish 结束规划。',
    inputSchema: {
      type: 'object',
      properties: {
        scene: {
          type: 'object',
          properties: {
            nodeId: { type: 'string' },
            specificPlace: { type: 'string' },
            timeAnchor: { type: 'string' },
            timeAdvance: { type: 'string' },
            presentNpcIds: { type: 'array', items: { type: 'string' } }
          },
          required: ['nodeId', 'specificPlace', 'timeAnchor', 'timeAdvance', 'presentNpcIds'],
          additionalProperties: false
        },
        refs: {
          type: 'object',
          properties: {
            locations: { type: 'array', items: { type: 'string' } },
            characters: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  fields: { type: 'array', items: { type: 'string', enum: ['appearance', 'clothing', 'manner', 'deep', 'confession', 'companion'] } }
                },
                required: ['id', 'fields'],
                additionalProperties: false
              }
            },
            events: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  mode: { type: 'string', enum: ['summary', 'quote'] },
                  quote: { type: 'string' },
                  audience: { type: 'array', items: { type: 'string' } }
                },
                required: ['id', 'mode', 'audience'],
                additionalProperties: false
              }
            },
            mvu: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  owner: { type: 'string' },
                  key: { type: 'string' }
                },
                required: ['owner', 'key'],
                additionalProperties: false
              }
            }
          },
          required: ['locations', 'characters', 'events', 'mvu'],
          additionalProperties: false
        },
        beats: {
          type: 'array',
          minItems: 1,
          maxItems: 4,
          items: {
            type: 'object',
            properties: {
              order: { type: 'integer' },
              summary: { type: 'string' },
              panelId: { type: 'string', description: '挂战报面板填 "1"，无面板填 ""' },
              newFacts: { type: 'array', items: { type: 'string' } },
              observableBy: { type: 'array', items: { type: 'string' } }
            },
            required: ['order', 'summary', 'newFacts', 'observableBy'],
            additionalProperties: false
          }
        },
        factsLocked: { type: 'array', items: { type: 'string' } },
        visibilityGuards: { type: 'array', items: { type: 'string' } },
        writingFuel: {
          type: 'object',
          properties: {
            sensory: { type: 'array', items: { type: 'string' } },
            subtextCues: { type: 'array', items: { type: 'string' } },
            pacing: { type: 'string' },
            doNotInvent: { type: 'array', items: { type: 'string' } }
          },
          required: ['sensory', 'subtextCues', 'pacing', 'doNotInvent'],
          additionalProperties: false
        },
        profilesToGenerate: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              fields: { type: 'array', items: { type: 'string' } }
            },
            required: ['id', 'fields'],
            additionalProperties: false
          }
        },
        stopAt: { type: 'string' }
      },
      required: ['scene', 'refs', 'beats', 'factsLocked', 'visibilityGuards', 'writingFuel', 'profilesToGenerate', 'stopAt'],
      additionalProperties: false
    }
  }
]

export const TT_SETTLEMENT_TOOLS = [
  {
    name: 'search_nodes',
    description: '按地名关键词查询凡界合法正式节点 ID（用于修正无效 location.nodeId）。',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        domain: { type: 'string' }
      },
      required: ['query'],
      additionalProperties: false
    }
  },
  {
    name: 'search_memory',
    description: '按关键词检索当前分支记忆库中的精确 eventId（用于更新旧事件状态）。',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        status: { type: 'string', enum: ['all', 'active', 'fulfilled', 'expired'] }
      },
      required: ['query'],
      additionalProperties: false
    }
  },
  {
    name: 'submit_settlement',
    description: '提交本轮结算核验与 MVU 叙事更新提案。程序会立即校验；若报错请仅修正报错项重提（最多 3 次）。返回 accepted:true 后请立即调用 workspace_finish 结束。',
    inputSchema: {
      type: 'object',
      properties: {
        verdict: { type: 'string', enum: ['OK', 'SOFT_DRIFT', 'HARD_CONFLICT'] },
        conflicts: { type: 'array', items: { type: 'string' } },
        softDriftNotes: { type: 'array', items: { type: 'string' } },
        location: {
          type: 'object',
          properties: {
            nodeId: { type: 'string' },
            domain: { type: 'string' },
            specificPlace: { type: 'string' }
          },
          additionalProperties: false
        },
        npcUpdates: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              affinityDelta: { type: 'integer' },
              fields: {
                type: 'object',
                properties: {
                  外貌: { type: 'string' },
                  着装: { type: 'string' },
                  性格: { type: 'string' },
                  关系: { type: 'string' },
                  道侣: { type: 'boolean' }
                },
                additionalProperties: false
              }
            },
            required: ['name'],
            additionalProperties: false
          }
        },
        memoryOps: {
          type: 'object',
          properties: {
            addEvents: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  type: { type: 'string', enum: ['约定', '借物', '恩情', '仇怨', '秘密', '身份揭示', '关系转折', '探索', '委托', '物品来历', '见闻', '重大战果'] },
                  importance: { type: 'string', enum: ['高', '中', '低'] },
                  status: { type: 'string', enum: ['active', 'fulfilled', 'expired'] },
                  participants: { type: 'array', items: { type: 'string' } },
                  knownBy: { type: 'array', items: { type: 'string' } },
                  dueTime: { type: 'string' },
                  summary: { type: 'string' },
                  keywords: { type: 'array', items: { type: 'string' } }
                },
                required: ['type', 'summary', 'participants', 'knownBy', 'keywords'],
                additionalProperties: false
              }
            },
            updateEvents: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  status: { type: 'string', enum: ['active', 'fulfilled', 'expired', 'corrected'] },
                  note: { type: 'string' }
                },
                required: ['id', 'status'],
                additionalProperties: false
              }
            }
          },
          additionalProperties: false
        }
      },
      required: ['verdict'],
      additionalProperties: false
    }
  }
]

export const PLANNER_SYSTEM_PROMPT = [
  '你是本格修仙双模型架构中的「第一步 · DeepSeek 规划 Agent」。',
  '本轮为真实战斗回合，请严格按顺序执行：',
  '1. 第一步：调用 `advance_battle`（rounds=3, battleType="死斗", allyJoin=false）获取本地战斗引擎的真实逐轮战报；',
  '2. 第二步：严禁虚构或篡改战报中的任何命中、闪避、伤害、放出灵兽/傀儡或停手/胜负结果，直接调用 `submit_plan_handoff` 提交结构化交接单：',
  '   - `scene`: nodeId="loc_fj_04_001", specificPlace="剑麓外山雪谷", timeAnchor="7217年12月6日 申时末", timeAdvance="约半盏茶（含交手数息）", presentNpcIds=["npc_fj_04_002","npc_enemy_li"]；',
  '   - `refs.locations`: ["loc_fj_04_001"]；',
  '   - `refs.characters`: 韩映雪(`npc_fj_04_002`, fields=["appearance","manner","deep"])，厉无常(`npc_enemy_li`, fields=["appearance","manner"])；',
  '   - `refs.mvu`: 逐条标明 `{ owner, key }`，对照 `advance_battle` 返回的 `autoTrackedGearAndArtsByOwner` 严格区分归属，绝不张冠李戴；',
  '   - `beats`: 2~3 拍清晰写明真实攻防因果（纯电影场记动词体，严禁替角色写引号台词或油腻修辞），在交锋核心拍填 `panelId: "1"`；',
  '   - `profilesToGenerate`: 为首次登场的敌修填 `[{ id: "npc_enemy_li", fields: ["appearance","clothing","personality","background"] }]`；',
  '   - `writingFuel`: 给足雪谷环境感官、招式与灵兽傀儡碰撞质感、韩映雪观战压阵微动作。',
  '3. 第三步：当 `submit_plan_handoff` 返回 `accepted: true` 后，无需调用 `workspace_write_file`，请立刻调用 `workspace_finish` 结束本轮后台任务！'
].join('\n')

export const SETTLEMENT_SYSTEM_PROMPT = [
  '你是本格修仙双模型架构中的「第三步 · DeepSeek 结算核验 Agent」。',
  '请对照「本轮不可违背的硬结果红线（硬数值已暂存在 stagedSave）」与「Gemini 生成的正文」，执行核验与叙事落盘：',
  '1. 严禁修改或重算气血、灵气、装备完整度、灵石、功法、境界等硬数值字段；你只更新叙事字段（外貌/着装/性格/关系/好感微调/具体地点）和长期记忆事件。',
  '2. 若本轮地点未更换大节点，无需调用 `search_nodes`，`location` 省略或仅填 `specificPlace`；填写 `memoryOps.addEvents` 的 `participants` / `knownBy` 时，必须精确使用快照中列出的 `[人物ID]` 与 `"player"`。',
  '3. 若正文违背硬结果红线（如引擎判重伤停手、厉无常存活，正文却写成斩杀厉无常夺宝），必须判 `verdict: "HARD_CONFLICT"` 并在 `conflicts` 逐条列出矛盾原句；若仅有微小措辞夸大不改实质胜负与归属，判 `SOFT_DRIFT` 照常提交。',
  '4. 若 `submit_settlement` 返回 `accepted: false`，请按错误路径修正（必要时先调 `search_nodes` 或 `search_memory`）后重新调用 `submit_settlement`（总计最多 3 次提交机会）。',
  '5. 当 `submit_settlement` 返回 `accepted: true` 后，无需调用 `workspace_write_file`，请立刻调用 `workspace_finish` 结束本轮后台任务！'
].join('\n')

function summarizeOutfitAndWeapon(saveObj, name) {
  const p = saveObj.人物[name]
  const bar = p.战斗配装?.装备栏 || {}
  const parts = []
  for (const slot of ['上装', '下装', '足部', '武器一']) {
    const id = bar[slot]
    const inst = id && p.持有.装备?.[id]
    const def = inst && saveObj.物品库[inst.物品ID]
    if (def) parts.push(`${slot}:${def.名称}`)
  }
  return parts.join('、')
}

function hpSummary(saveObj, name) {
  const p = saveObj.人物[name]
  const idx = 建立功法索引({ 人物: { [name]: p }, 参战: { [name]: {} }, 功法库: saveObj.功法库 }).get(name)
  const r = 读数(p, p.战斗配装, idx, saveObj.物品库)
  const curHp = Math.max(0, r.气血上限 - (p.资源池?.气血损失 || 0))
  const pct = Math.round((curHp / r.气血上限) * 100)
  const mood = pct >= 95 ? '气血完好' : pct >= 70 ? '略受轻伤' : pct >= 40 ? '伤势不轻、气息发沉' : pct > 0 ? '重创垂危' : '已败亡'
  const statuses = [...(p.资源池?.战斗状态 || []), ...(p.资源池?.常规状态 || [])].map(s => `${s.显示名 || s.名称}(${s.层数}层)`)
  return { name, curHp, maxHp: r.气血上限, pct, mood, statuses }
}

function buildOwnerCatalog(saveObj, name, { isEnemy = false } = {}) {
  const p = saveObj.人物[name]
  const cat = {}
  for (const [, inst] of Object.entries(p.持有.装备 || {})) {
    const def = saveObj.物品库[inst.物品ID]
    if (!def) continue
    cat[def.名称] = {
      名称: def.名称, 类别: `装备·${def.子类 || def.位置 || ''}`,
      品阶: `${def.大境界 || ''}${def.品质 || ''}品`, 外观与表现: def.描述 || def.名称,
      hiddenUntilRevealed: false, revealed: true
    }
  }
  for (const artId of p.持有.功法 || []) {
    const def = saveObj.功法库[artId]
    if (!def) continue
    cat[def.名称] = {
      名称: def.名称, 类别: `功法·${def.类型}`,
      品阶: `${def.大境界 || ''}${def.品质 || ''}品`, 外观与表现: def.描述 || `${def.五行 || ''}系${def.类型}功法`,
      hiddenUntilRevealed: isEnemy, revealed: !isEnemy
    }
  }
  for (const [itemId, qty] of Object.entries(p.持有.物品 || {})) {
    const def = saveObj.物品库[itemId]
    if (!def || qty <= 0) continue
    cat[def.名称] = {
      名称: def.名称, 类别: def.类型 || '消耗品',
      品阶: `${def.大境界 || ''}${def.品质 || ''}品`, 外观与表现: def.描述 || def.名称,
      hiddenUntilRevealed: isEnemy, revealed: !isEnemy
    }
  }
  for (const [cname, unit] of Object.entries(p.持有.灵兽 || {})) {
    cat[cname] = {
      名称: cname, 类别: `出战灵兽·${unit.原型 || ''}`,
      品阶: `${unit.大境界 || ''}${unit.品质 || ''}品`, 外观与表现: unit.描述 || `${unit.物种 || unit.原型 || '灵兽'}（${unit.五行 || ''}行）`,
      hiddenUntilRevealed: isEnemy, revealed: !isEnemy
    }
  }
  for (const [cname, unit] of Object.entries(p.持有.傀儡 || {})) {
    cat[cname] = {
      名称: cname, 类别: `出战傀儡·${unit.原型 || ''}`,
      品阶: `${unit.大境界 || ''}${unit.品质 || ''}品`, 外观与表现: unit.描述 || `${unit.物种 || unit.原型 || '机关傀儡'}（${unit.五行 || ''}行）`,
      hiddenUntilRevealed: isEnemy, revealed: !isEnemy
    }
  }
  return cat
}

export function createVerticalSliceEngine() {
  const rawGraph = JSON.parse(fs.readFileSync(path.join(REMAKE_ROOT, 'map/编图/凡界图谱.json'), 'utf8'))
  const chenzhouLore = parseYaml(fs.readFileSync(path.join(REMAKE_ROOT, 'lore/fanjie/04_辰州.yaml'), 'utf8'))
  const world = createWorldSystem(rawGraph, [chenzhouLore])

  const hanLore = parseYaml(fs.readFileSync(path.join(REMAKE_ROOT, 'lore/characters/npc_fj_04_002_韩映雪.yaml'), 'utf8'))
  const hanPreset = JSON.parse(fs.readFileSync(path.join(REMAKE_ROOT, 'data/presets/characters/npc_fj_04_002_韩映雪.json'), 'utf8'))
  const enemyLoreMinimal = {
    name: '厉无常',
    layers: {
      public: {
        identity: '千形宗元婴中期伏击执事（机关师）',
        appearance: '面容阴鸷、身经百战的中年男修，眼神凶狠。',
        manner: '出手狠辣不留余地，擅驱傀儡夹击。'
      }
    }
  }

  const shenSample = 创建样本({
    姓名: '沈青舟', L: 4.0, 天资: '天骄', 同阶实力: '强大', 五行倾向: '水', 元阳: true,
    战斗倾向: ['御物', '咒法'], 生平: ['名门弟子'], 关键词: ['寒霜', '穿透']
  }, 409)
  const enemySample = 创建样本({
    姓名: '厉无常', L: 4.2, 天资: '精英', 同阶实力: '强大', 五行倾向: '火', 元阳: true,
    战斗倾向: ['御物', '咒法'], 生平: ['身经百战', '机关师'], 关键词: ['灼烧']
  }, 217)

  const initialSave = {
    地点: { 世界: '凡界', 地域: '04 · 辰州', 节点: 'loc_fj_04_001', 节点名: '天玄剑宗', 具体地点: '剑麓外山雪谷' },
    人物: {
      沈青舟: structuredClone(shenSample.p),
      韩映雪: {
        ...structuredClone(hanPreset.人物),
        人物ID: 'npc_fj_04_002',
        npc信息: {
          性格: '短促直白、护短不纵容',
          外貌: hanLore.layers.public.appearance,
          着装: '',
          道侣: false,
          好感度: 52,
          关系: '飞雪剑脉脉主（压阵观战）'
        }
      },
      厉无常: {
        ...structuredClone(enemySample.p),
        人物ID: 'npc_enemy_li',
        npc信息: {
          性格: '',
          外貌: '',
          着装: '',
          道侣: false,
          好感度: -80,
          关系: '千形宗伏击执事'
        }
      }
    },
    功法库: {
      ...structuredClone(shenSample.数据.功法库),
      ...structuredClone(hanPreset.功法库),
      ...structuredClone(enemySample.数据.功法库)
    },
    物品库: {
      ...structuredClone(shenSample.数据.物品库),
      ...structuredClone(hanPreset.物品库),
      ...structuredClone(enemySample.数据.物品库)
    }
  }
  for (const [id, ov] of Object.entries(hanPreset.签名覆写.物品)) Object.assign(initialSave.物品库[id], ov)
  for (const [id, ov] of Object.entries(hanPreset.签名覆写.功法)) Object.assign(initialSave.功法库[id], ov)
  initialSave.人物.韩映雪.npc信息.着装 = summarizeOutfitAndWeapon(initialSave, '韩映雪')
  initialSave.人物.厉无常.npc信息.着装 = summarizeOutfitAndWeapon(initialSave, '厉无常')

  const mem = new MemoryEngine({
    currentFloor: SLICE_SCENE.floor,
    activeVolumeId: 'vol_12',
    volumes: [{ id: 'vol_12', index: 12, title: '双百载归雪', floorRange: [2281, 2405], era: '元婴', timeSpan: '7213~7217年', summary: '沈青舟元婴归山后随韩映雪下峰巡查，在剑麓雪谷遭遇千形宗元婴执事厉无常伏击。' }],
    chapters: [{ id: 'ch_157', volumeId: 'vol_12', floorRange: [2401, 2405], title: '雪谷遇伏', summary: '两人巡视东线山道，在冰崖转角撞破千形宗元婴执事厉无常伏兵。' }],
    events: [
      { id: 'evt_needle_1780', floor: 1780, status: 'active', nodeName: '合浦城', type: '借物', importance: '高', summary: '向合浦城古榆水寨老船工哑叔借走青铜分水符，承诺重返合浦城时奉还并赠延寿固元丹。', participants: ['player', 'npc_old_boatman'], knownBy: ['player', 'npc_old_boatman'], keywords: ['合浦城', '哑叔', '青铜分水符'] },
      { id: 'evt_needle_2396', floor: 2396, status: 'active', nodeName: '天玄剑宗', type: '见闻', importance: '高', summary: '白秋禾提醒韩映雪近来因东线灵石矿抽调新弟子一事心绪偏冷。', participants: ['player', 'npc_fj_04_004'], knownBy: ['player', 'npc_fj_04_004'], keywords: ['白秋禾', '韩映雪', '东线', '千形宗'] }
    ],
    floors: {}
  })

  const catalogByOwner = {
    沈青舟: buildOwnerCatalog(initialSave, '沈青舟', { isEnemy: false }),
    韩映雪: buildOwnerCatalog(initialSave, '韩映雪', { isEnemy: false }),
    厉无常: buildOwnerCatalog(initialSave, '厉无常', { isEnemy: true })
  }

  // 单轮暂存状态（绝不直接写盘，直到 Stage 4 原子提交）
  const preBattleSave = structuredClone(initialSave)
  const preBattleCatalog = structuredClone(catalogByOwner)
  let stagedSave = structuredClone(initialSave)
  let battleActionSig = null
  let battleReceipt = null
  let autoCombatMvuRefs = []
  let panelsById = {}
  let handoffObj = null
  let compiledBrief = null
  const MAX_SETTLEMENT_ATTEMPTS = 3
  let settlementAttempts = 0
  let settlementLocked = false
  let settlementCandidate = null
  let lastExtractedProfiles = []
  let lastCleanProse = ''
  const toolLog = []

  function getPlanningUserMessage() {
    const locCtx = world.vision.assembleContext({
      currentNodeId: 'loc_fj_04_001',
      specificPlace: '剑麓外山雪谷',
      realm: '元婴',
      isInside: false,
      recentChatText: '千形宗 厉无常 韩映雪'
    })
    const partySummary = [
      `【我方·沈青舟（玩家 · 元婴初期）】装备：${summarizeOutfitAndWeapon(initialSave, '沈青舟')}`,
      `【友方·韩映雪（ID: npc_fj_04_002 · 元婴中期 · 压阵观战）】装备：${summarizeOutfitAndWeapon(initialSave, '韩映雪')}｜做派：${hanLore.layers.public.manner}`,
      `【敌方·厉无常（ID: npc_enemy_li · 千形宗元婴中期机关师）】肉眼可见装备：${summarizeOutfitAndWeapon(initialSave, '厉无常')}（其余功法/傀儡未出手前未知）`
    ].join('\n')
    const recalled = mem.preRecallEvents({
      currentNodeId: 'loc_fj_04_001',
      currentDomainId: 'dom_fj_04',
      presentNpcIds: ['npc_fj_04_002', 'npc_enemy_li'],
      playerInput: SLICE_SCENE.playerInput + ' 东线 千形宗 韩映雪',
      limit: 4
    })
    const memLines = recalled.map(({ ev }) => mem.formatEventLine(ev, { npc_fj_04_002: '韩映雪', npc_enemy_li: '厉无常' })).join('\n')
    return [
      `=== 地点背景 ===\n${locCtx.planner.text.slice(0, 1200)}`,
      `=== 参战各方初始档案 ===\n${partySummary}`,
      ...(memLines ? [`=== JS 自动预捞的潜在相关旧事 ===\n${memLines}`] : []),
      `=== 第 ${SLICE_SCENE.floor} 楼 · 玩家最新输入 ===\n${SLICE_SCENE.playerInput}`
    ].join('\n\n')
  }

  function execPlannerTool(name, args = {}) {
    if (name === 'search_nodes') {
      const r = world.tools.searchNodes({ query: args.query, domain: args.domain, limit: 6 })
      toolLog.push({ stage: 'plan', tool: name, args, hits: r.items.length })
      return r
    }
    if (name === 'search_memory') {
      const r = mem.searchMemory({ query: args.query, status: args.status || 'all', limit: 6 })
      toolLog.push({ stage: 'plan', tool: name, args, hits: r.items.length })
      return r
    }
    if (name === 'advance_battle') {
      const rounds = Math.max(1, Math.min(5, Number(args.rounds) || 3))
      const battleType = args.battleType || '死斗'
      const allyJoin = Boolean(args.allyJoin)
      const sig = JSON.stringify({ rounds, battleType, allyJoin })
      if (battleReceipt && battleActionSig === sig) {
        // 同一行动签名幂等重放（不重复扣血）
        return battleReceipt
      }
      // 变更行动参数时先回滚到战前基线快照与敌方显露状态，再干净重算
      stagedSave = structuredClone(preBattleSave)
      for (const k of Object.keys(catalogByOwner)) {
        catalogByOwner[k] = structuredClone(preBattleCatalog[k])
      }
      battleActionSig = sig
      const 参战 = {
        沈青舟: { 阵营: '队伍1' },
        ...(allyJoin ? { 韩映雪: { 阵营: '队伍1' } } : {}),
        厉无常: { 阵营: '队伍2', 战斗意愿: '死战' }
      }
      const res = 连续战斗(stagedSave, {}, {
        轮数: rounds,
        开战: { 类型: battleType, 参战 },
        玩家名: '沈青舟',
        自动战斗: true,
        自动用物: '仅NPC',
        种子: 2026
      })
      // 保留地点与 npc信息等外围字段，只更新战斗引擎产出的存档状态
      stagedSave = {
        ...stagedSave,
        ...res.存档,
        地点: stagedSave.地点
      }
      // 确保人物ID和npc信息没丢失
      for (const charName of ['韩映雪', '厉无常']) {
        stagedSave.人物[charName].人物ID = initialSave.人物[charName].人物ID
        stagedSave.人物[charName].npc信息 = structuredClone(initialSave.人物[charName].npc信息)
      }

      const roundTexts = []
      const usedByOwner = new Map()
      const recordUsed = (owner, key) => {
        if (!catalogByOwner[owner]?.[key]) return
        catalogByOwner[owner][key].revealed = true
        if (!usedByOwner.has(owner)) usedByOwner.set(owner, new Set())
        usedByOwner.get(owner).add(key)
      }

      for (let idx = 0; idx < (res.逐轮 || []).length; idx++) {
        const step = res.逐轮[idx]
        const lines = []
        for (const e of step.战报 || []) {
          const actor = e.行动者 || ''
          const txt = e.文本 || ''
          lines.push(`[${e.阶段}] ${actor}：${txt}`)
          if (Object.hasOwn(catalogByOwner, actor)) {
            for (const itemName of Object.keys(catalogByOwner[actor])) {
              if (txt.includes(itemName) || e.放出 === itemName) recordUsed(actor, itemName)
            }
          }
        }
        const endSummary = Object.entries(step.轮后 || {}).map(([n, v]) => {
          if (v.结构 !== undefined) return `${n}(结构${v.结构}/${v.结构上限}${v.离场 ? '·' + v.离场 : ''})`
          return `${n}(气血${v.气血}/${v.气血上限}${v.离场 ? '·' + v.离场 : ''}${v.状态?.length ? '·' + v.状态.join('/') : ''})`
        }).join('｜')
        roundTexts.push(`--- 第 ${idx + 1} 秒 ---\n${lines.join('\n')}\n轮末：${endSummary}`)
      }

      const {所得:实践所得,文本:战后明细}=个人战后收获(res,'沈青舟')
      if (战后明细) roundTexts[roundTexts.length-1] += '\n'+战后明细
      autoCombatMvuRefs = []
      for (const [owner, set] of usedByOwner.entries()) {
        for (const key of set) autoCombatMvuRefs.push({ owner, key })
      }

      const shenPost = hpSummary(stagedSave, '沈青舟')
      const enemyPost = hpSummary(stagedSave, '厉无常')
      panelsById['1'] = {
        id: '1',
        title: `剑麓雪谷交锋 · ${res.耗时秒}秒（${res.停止原因}）`,
        summary: `沈青舟 ${shenPost.curHp}/${shenPost.maxHp}（${shenPost.pct}%·${shenPost.mood}）｜厉无常 ${enemyPost.curHp}/${enemyPost.maxHp}（${enemyPost.pct}%·${enemyPost.mood}）`,
        rounds: roundTexts,
        rawText: `【真实战斗结算 · 共 ${res.耗时秒} 秒（停止原因：${res.停止原因}）】\n` + roundTexts.join('\n')
      }

      battleReceipt = {
        panelId: '1',
        roundsSettled: res.逐轮?.length || 0,
        elapsedSeconds: res.耗时秒,
        stopReason: res.停止原因,
        ended: Boolean(res.结局),
        ending: res.结局 || null,
        ...(实践所得.length && {技艺成长:实践所得}),
        postStatus: { 沈青舟: shenPost, 厉无常: enemyPost },
        roundReports: roundTexts,
        autoTrackedGearAndArtsByOwner: Object.fromEntries([...usedByOwner.entries()].map(([k, v]) => [k, [...v]])),
        hiddenEnemyTrumpCardsCount: Object.values(catalogByOwner['厉无常']).filter(x => !x.revealed).length
      }
      toolLog.push({ stage: 'plan', tool: name, args, stopReason: res.停止原因, shenHpLoss: stagedSave.人物.沈青舟.资源池?.气血损失 })
      return battleReceipt
    }
    if (name === 'submit_plan_handoff') {
      if (!battleReceipt) {
        return { accepted: false, error: '尚未调用 advance_battle，请先调用 advance_battle 获取真实战斗结果再提交交接单。' }
      }
      const normalized = structuredClone(args)
      normalized.beats = (normalized.beats || []).map(b => ({ ...b, panelId: b.panelId || null }))
      normalized.refs ??= { locations: [], characters: [], events: [], mvu: [] }
      normalized.refs.mvu ??= []
      // 自动补齐真实战斗中动用的归属装备/功法/灵兽傀儡（防漏填且绝不泄露敌方未显露底牌）
      const seenMvu = new Set(normalized.refs.mvu.map(x => `${x.owner}::${x.key}`))
      for (const item of autoCombatMvuRefs) {
        const sig = `${item.owner}::${item.key}`
        if (!seenMvu.has(sig)) {
          normalized.refs.mvu.push(item)
          seenMvu.add(sig)
        }
      }

      const shenPost = hpSummary(stagedSave, '沈青舟')
      const enemyPost = hpSummary(stagedSave, '厉无常')
      const hanPost = hpSummary(stagedSave, '韩映雪')
      const mvuState = {
        player: {
          姓名: '沈青舟', 境界: '元婴初期',
          着装: summarizeOutfitAndWeapon(stagedSave, '沈青舟'),
          武器外观: summarizeOutfitAndWeapon(stagedSave, '沈青舟').split('、').find(x => x.startsWith('武器一:')) || '佩器',
          气色: `${shenPost.mood}（${shenPost.pct}% 气血${shenPost.statuses.length ? '，状态：' + shenPost.statuses.join('、') : ''}）`,
          灵石量级: '囊中宽裕'
        },
        npcs: {
          npc_fj_04_002: {
            可见境界: '元婴中期',
            着装: summarizeOutfitAndWeapon(stagedSave, '韩映雪'),
            气色: `${hanPost.mood}（在旁压阵观战未下场）`,
            好感度: stagedSave.人物.韩映雪.npc信息.好感度,
            道侣: false,
            关系: stagedSave.人物.韩映雪.npc信息.关系
          },
          npc_enemy_li: {
            可见境界: '元婴中期',
            着装: summarizeOutfitAndWeapon(stagedSave, '厉无常'),
            气色: `${enemyPost.mood}（${enemyPost.pct}% 气血${enemyPost.statuses.length ? '，肉眼可见异象：' + enemyPost.statuses.join('、') : ''}）`,
            好感度: -80,
            道侣: false,
            关系: '千形宗伏击执事（生死大敌）'
          }
        },
        catalogByOwner
      }

      handoffObj = normalized
      compiledBrief = compileGeminiBrief(handoffObj, {
        world,
        mem,
        mvuState,
        characterLoresById: { npc_fj_04_002: hanLore, npc_enemy_li: enemyLoreMinimal },
        panelsById: { '1': panelsById['1'].rawText }
      })
      toolLog.push({ stage: 'plan', tool: name, briefTokens: compiledBrief.briefTokens, styleWarnings: compiledBrief.styleWarnings, securityLog: compiledBrief.securityLog })
      return {
        accepted: true,
        briefTokens: compiledBrief.briefTokens,
        styleWarnings: compiledBrief.styleWarnings,
        nextStep: '交接单已通过安检并编译完成，请立刻调用 workspace_finish 结束规划任务。'
      }
    }
    throw new Error('未知规划工具：' + name)
  }

  function getCompiledBriefForGemini() {
    if (!compiledBrief) throw new Error('尚未编译本轮创作简报')
    return [
      compiledBrief.briefText,
      '',
      '## 格式与收尾协议（程序解析用，务必严格遵守）',
      '1. 在厉无常首次出场段后，顺带输出一次紧凑档案标签（正文读者不可见，由程序自动吸收）：<character_profile id="npc_enemy_li"><appearance>简短外貌</appearance><clothing>简短着装</clothing><personality>简短性情</personality><background>简短来历</background></character_profile>',
      '2. 在核心交锋结果落定处单独一行放 `<panel id="1"/>`，正文中只用文学笔法写破损、流血与吃力，勿照抄数值表。',
      '3. 写到停笔处自然收束，在整篇回复最末尾独立一行输出 `<story_end/>`，之后不要再加任何文字。'
    ].join('\n')
  }

  function getSettlementUserMessage(rawProse) {
    const { cleanProse, profiles } = parseInlineProfiles(rawProse)
    lastCleanProse = cleanProse
    lastExtractedProfiles = profiles
    const shenPost = hpSummary(stagedSave, '沈青舟')
    const enemyPost = hpSummary(stagedSave, '厉无常')
    const validNames = Object.keys(stagedSave.人物)
    const npcSnapshot = validNames.map(n => {
      const charObj = stagedSave.人物[n]
      const info = charObj?.npc信息
      const cid = charObj?.人物ID ? ` [人物ID: ${charObj.人物ID}]` : ''
      return info
        ? `- ${n}${cid}（关系:${info.关系 || '无'}｜好感:${info.好感度 ?? 0}｜道侣:${Boolean(info.道侣)}｜着装:${info.着装 || '未录'}）`
        : `- ${n} [人物ID: player]（玩家主角）`
    }).join('\n')
    const activeMemHints = (mem.archive.events || [])
      .filter(e => e.status === 'active')
      .slice(-8)
      .map(e => `- [${e.id}｜${e.floor}楼] ${e.summary}`)
      .join('\n')

    const factsLocked = [
      ...(handoffObj?.factsLocked || []),
      `沈青舟战后气血 ${shenPost.curHp}/${shenPost.maxHp}（气血损失 ${stagedSave.人物.沈青舟.资源池?.气血损失 || 0}，${shenPost.mood}），战斗因「${battleReceipt?.stopReason || '暂停'}」停手`,
      `厉无常战后气血 ${enemyPost.curHp}/${enemyPost.maxHp}（${enemyPost.mood}），存活仍在雪谷对峙，无战利品掉落`,
      '韩映雪本轮未出手参战，仅在旁压阵'
    ]

    return [
      `## 本轮暂存状态快照（硬数值已锁定，严禁重算）`,
      `- 当前地点：${stagedSave.地点.地域} / ${stagedSave.地点.节点}（${stagedSave.地点.节点名} · ${stagedSave.地点.具体地点}）`,
      `- 战斗暂存摘要：${panelsById['1']?.summary || '无'}`,
      `- 存档内合法人物名（npcUpdates.name 必须精确选自此表）：\n${npcSnapshot}`,
      ...(activeMemHints ? [`- 当前分支活跃事件参考：\n${activeMemHints}`] : []),
      '',
      `## 本轮不可违背的硬结果红线（核验基准）`,
      ...factsLocked.map(f => `- ${f}`),
      '',
      ...(profiles.length ? [`## 正文中已解析出的 <character_profile> 标签\n${JSON.stringify(profiles, null, 2)}`, ''] : []),
      `## Gemini 生成的本轮完整正文`,
      cleanProse
    ].join('\n')
  }

  function execSettlementTool(name, args = {}) {
    if (name === 'search_nodes') {
      const r = world.tools.searchNodes({ query: args.query, domain: args.domain, limit: 6 })
      toolLog.push({ stage: 'settle', tool: name, args, hits: r.items.length })
      return r
    }
    if (name === 'search_memory') {
      const r = mem.searchMemory({ query: args.query, status: args.status || 'all', limit: 6 })
      toolLog.push({ stage: 'settle', tool: name, args, hits: r.items.length })
      return r
    }
    if (name === 'submit_settlement') {
      if (settlementLocked) {
        return {
          accepted: false,
          exhausted: true,
          remainingAttempts: 0,
          error: `已达到最大结算提交上限（${MAX_SETTLEMENT_ATTEMPTS} 次），程序已硬停并保留草稿，禁止继续提交。`
        }
      }
      settlementAttempts++
      const check = validateAndStageSettlement(args, {
        stagedSave,
        worldTools: world.tools,
        memEngine: mem,
        floor: SLICE_SCENE.floor,
        swipe: 0,
        timeText: SLICE_SCENE.timeText,
        extractedProfiles: lastExtractedProfiles
      })
      if (!check.ok) {
        const remaining = Math.max(0, MAX_SETTLEMENT_ATTEMPTS - settlementAttempts)
        if (settlementAttempts >= MAX_SETTLEMENT_ATTEMPTS) settlementLocked = true
        toolLog.push({ stage: 'settle', tool: name, attempt: settlementAttempts, accepted: false, exhausted: settlementLocked, errors: check.errors })
        return {
          accepted: false,
          exhausted: settlementLocked,
          remainingAttempts: remaining,
          instruction: settlementLocked
            ? '已达最大结算提交上限，程序已硬停并保留草稿，请勿再重提。'
            : '校验未通过，未写入存档。请仅修正以下报错项（必要时先调 search_nodes/search_memory）后重新调用 submit_settlement。',
          errors: check.errors
        }
      }
      settlementCandidate = check
      settlementLocked = true
      toolLog.push({ stage: 'settle', tool: name, attempt: settlementAttempts, accepted: true, action: check.action, verdict: check.verdict, autoRepairs: check.autoRepairs })
      return {
        accepted: true,
        action: check.action,
        verdict: check.verdict,
        autoRepairs: check.autoRepairs,
        nextStep: '结算核验已定案，请立刻调用 workspace_finish 结束本轮后台任务。'
      }
    }
    throw new Error('未知结算工具：' + name)
  }

  function getCommitPackage() {
    if (!settlementCandidate) throw new Error('尚未完成结算核验提交')
    if (settlementCandidate.action === 'PAUSE_HARD_CONFLICT') {
      return {
        action: 'PAUSE_HARD_CONFLICT',
        verdict: 'HARD_CONFLICT',
        conflicts: settlementCandidate.conflicts
      }
    }
    const finalSave = settlementCandidate.finalSave
    // 构造精简且完整的 stat_data 写盘切片（含真实地点、三人完整修炼/资源池/npc信息与关键装备），确保 TT JSONL 轻量可读且 100% 真数值
    const statData = {
      地点: finalSave.地点,
      人物: {
        沈青舟: {
          修炼进度: finalSave.人物.沈青舟.修炼进度,
          资源池: finalSave.人物.沈青舟.资源池,
          持有: { 灵石: finalSave.人物.沈青舟.持有?.灵石 ?? 0, 装备数: Object.keys(finalSave.人物.沈青舟.持有?.装备 || {}).length }
        },
        韩映雪: {
          人物ID: finalSave.人物.韩映雪.人物ID,
          修炼进度: finalSave.人物.韩映雪.修炼进度,
          资源池: finalSave.人物.韩映雪.资源池,
          npc信息: finalSave.人物.韩映雪.npc信息
        },
        厉无常: {
          人物ID: finalSave.人物.厉无常.人物ID,
          修炼进度: finalSave.人物.厉无常.修炼进度,
          资源池: finalSave.人物.厉无常.资源池,
          npc信息: finalSave.人物.厉无常.npc信息,
          生平: finalSave.人物.厉无常.生平 || []
        }
      }
    }
    const commitVersion = hashText(JSON.stringify(statData))
    return {
      action: 'COMMIT',
      verdict: settlementCandidate.verdict,
      commitVersion,
      cleanProse: lastCleanProse,
      textHash: hashText(lastCleanProse),
      statData,
      memoryDelta: settlementCandidate.memoryDelta,
      panels: panelsById,
      autoRepairs: settlementCandidate.autoRepairs,
      softDriftNotes: settlementCandidate.softDriftNotes,
      extractedProfiles: lastExtractedProfiles
    }
  }

  function getSnapshotSummary() {
    return {
      battleReceipt,
      briefTokens: compiledBrief?.briefTokens ?? 0,
      styleWarnings: compiledBrief?.styleWarnings ?? [],
      securityLog: compiledBrief?.securityLog ?? [],
      compiledBriefText: compiledBrief?.briefText ?? '',
      settlementAttempts,
      settlementAction: settlementCandidate?.action ?? null,
      settlementVerdict: settlementCandidate?.verdict ?? null,
      shenHpLossExpected: stagedSave.人物.沈青舟.资源池?.气血损失 ?? 0,
      toolLog
    }
  }

  return {
    getPlanningUserMessage,
    execPlannerTool,
    getCompiledBriefForGemini,
    getSettlementUserMessage,
    execSettlementTool,
    getCommitPackage,
    getSnapshotSummary
  }
}
