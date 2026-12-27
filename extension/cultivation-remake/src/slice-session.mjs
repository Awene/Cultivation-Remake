// 方案 D 纯浏览器 5 模块回合引擎 + 可持久化恢复草稿与限量诊断日志（零 node:* 依赖）
// 集成：
//   - prototype/world/browser.mjs（凡界图谱 + 地点世界书 + 视野与寻路）
//   - prototype/character/profile/model.mjs + 韩映雪预设与分层人设
//   - prototype/combat/session.mjs（连续战斗）
//   - prototype/memory/memory.mjs + handoff.mjs（记忆与防文风污染简报）
//   - prototype/settlement/mvu-commit.mjs（纯浏览器自修校验与非破坏性原子提交）

import { 资产工具集, 资产行动, 执行资产, 展示索引 } from '../lib/inventory/assets.mjs'
import { 背包工具集, 背包行动, 执行背包 } from '../lib/inventory/tools.mjs'
import { 估值工具, 查询价值 } from '../lib/economy/tools.mjs'
import { 生产工具集, 生产行动, 查询生产, 执行生产 } from '../lib/crafting/tools.mjs'
import { 创建样本 } from '../lib/character/profile/model.mjs'
import { 连续战斗 } from '../lib/combat/session.mjs'
import { 时间戳, 记时, 时刻文本, 时长文本, 推进时间 } from '../lib/growth/clock.mjs'
import { 转场工具, 打坐工具, 心法工具, 双修工具, 可用心法, 可用聚灵阵, 切换心法, 切换场景, 打坐结算, 时空面板 } from '../lib/growth/scene.mjs'
import { 双修结算 } from '../lib/growth/dual.mjs'
import { 转移工具集, 转移行动, 修为转移预览, 修为转移结算 } from '../lib/growth/transfer.mjs'
import { 重修工具集, 重修行动, 重修预览, 重修结算 } from '../lib/growth/retraining.mjs'
import { 服药工具, 服药结算, 修炼丹库存 } from '../lib/growth/medicine.mjs'
import { 是修炼丹药 } from '../lib/consumables/pills.mjs'
import { 检查突破工具, 突破工具, 突破结算, 突破预览, 境界名称, 对抗说明, 是轮间丹 } from '../lib/growth/breakthrough.mjs'
import { 分配工具, 分配结算 } from '../lib/growth/attributes.mjs'
import { 是突破丹药 } from '../lib/combat/consumables.mjs'
import { 考验记忆 } from '../lib/growth/trials.mjs'
import { 读数, 人物气血上限 } from '../lib/combat/rules.mjs'
import { 建立功法索引 } from '../lib/combat/arts.mjs'
import { createWorldSystem } from '../lib/world/browser.mjs'
import { MemoryEngine } from '../lib/memory/memory.mjs'
import { compileGeminiBrief } from '../lib/memory/handoff.mjs'
import { parseInlineProfiles, validateAndStageSettlement, hashText } from '../lib/settlement/mvu-commit.mjs'

export const RULES_VERSION = 'plan-d-v0.1.0'
export const END_MARKER = '<story_end/>'

export const DEFAULT_SLICE_SCENE = {
  floor: 2405,
  timeText: '7217年12月6日 申时末',
  characterName: '本格修仙 · 辰州切片',
  firstMes: '冬末的辰州剑麓外山雪谷寒风割面。你（沈青舟，元婴初期）随飞雪剑脉脉主韩映雪沿东线山道巡查，刚转过冰崖弯道，前方积雪石阶上便横出一名身穿绿绮鹿纹短衫的千形宗元婴执事厉无常，手中已掣出灵盾拦住去路。',
  defaultInput: '见千形宗元婴执事厉无常亮出兵刃拦路，我催动灵力迎上去，朝身旁韩脉主低喝一句：“脉主替我压阵防他暗手，我先亲自和他硬碰三招试试深浅！”'
}

// 方案 D 规划工具集（彻底移除 workspace_write_file / workspace_finish！）
function 可指定同行NPC(tool) {
  const copy=structuredClone(tool)
  copy.function.parameters.properties.npcName={type:'string',minLength:1,description:'仅在场 NPC 实际冲关时填其姓名；玩家省略。'}
  return copy
}

export const PLAN_D_PLANNER_TOOLS = [
  ...生产工具集, 估值工具, ...背包工具集, ...资产工具集,
  转场工具, 打坐工具, 心法工具, 服药工具, 双修工具, 可指定同行NPC(检查突破工具), 可指定同行NPC(突破工具), 分配工具,
  ...转移工具集, ...重修工具集,
  {
    type: 'function',
    function: {
      name: 'search_nodes',
      description: '按地名关键词查询凡界合法正式节点 ID。',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: '地名关键词' },
          domain: { type: 'string', description: '可选大域过滤' }
        },
        required: ['query'],
        additionalProperties: false
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'search_memory',
      description: '按关键词检索当前存档分支的长期记忆事件。',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: '关键词' },
          status: { type: 'string', enum: ['all', 'active', 'fulfilled', 'expired'] }
        },
        required: ['query'],
        additionalProperties: false
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'advance_battle',
      description: '调用本地战斗引擎结算 1~5 轮交锋，返回逐轮战报、战后态势、面板编号与实际动用的装备/功法/灵兽傀儡归属表。硬数值仅暂存内存副本，绝不直接写盘。禁止与 submit_plan_handoff 在同一批并行调用！',
      parameters: {
        type: 'object',
        properties: {
          rounds: { type: 'integer', minimum: 1, maximum: 5, description: '结算轮数（每轮 1 秒）' },
          battleType: { type: 'string', enum: ['死斗', '切磋'], description: '战斗类型' },
          allyJoin: { type: 'boolean', description: '友方韩映雪是否下场参战（仅压阵不参战填 false）' }
        },
        required: ['rounds', 'battleType', 'allyJoin'],
        additionalProperties: false
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'submit_plan_handoff',
      description: '本轮规划完成后，单独调用此终止工具提交结构化交接单。通过校验后本阶段立刻结束。所有叙述字段必须使用纯电影场记体，严禁替角色写引号台词或文学修辞。',
      parameters: {
        type: 'object',
        properties: {
          elapsedSeconds: { type: 'integer', minimum: 0, maximum: 7199, description: '仅普通剧情经过的整秒数。已调用计时行动工具必须填0。等待、跨场景用 advance_scene。' },
          scene: {
            type: 'object',
            properties: {
              nodeId: { type: 'string' },
              specificPlace: { type: 'string' },
              timeAnchor: { type: 'string' },
              timeAdvance: { type: 'string' },
              presentNpcIds: { type: 'array', items: { type: 'string' }, description: '本楼结束时仍在玩家身边的 NPC，独处填空数组。' }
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
            maxItems: 8,
            items: {
              type: 'object',
              properties: {
                order: { type: 'integer' },
                summary: { type: 'string' },
                panelId: { type: 'string', description: '含物品展示、资产变动、转场、打坐、突破或战斗的回执编号，各用一次，无面板填空字符串。' },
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
        required: ['elapsedSeconds', 'scene', 'refs', 'beats', 'factsLocked', 'visibilityGuards', 'writingFuel', 'profilesToGenerate', 'stopAt'],
        additionalProperties: false
      }
    }
  }
]

// 方案 D 结算工具集（彻底移除 workspace_write_file / workspace_finish！）
export const PLAN_D_SETTLEMENT_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'search_nodes',
      description: '仅当本轮发生跨地点移动时，按地名关键词查询凡界合法正式节点 ID。',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          domain: { type: 'string' }
        },
        required: ['query'],
        additionalProperties: false
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'search_memory',
      description: '按关键词检索当前分支记忆库中的精确 eventId（用于更新旧事件状态）。',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          status: { type: 'string', enum: ['all', 'active', 'fulfilled', 'expired'] }
        },
        required: ['query'],
        additionalProperties: false
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'submit_settlement',
      description: '提交本轮结算核验与 MVU 叙事更新提案（终止工具，禁止与查库工具混批）。若校验失败请仅修正报错项重提（总计最多 3 次）；通过后本阶段立刻结束。',
      parameters: {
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
  }
]

export const PLAN_D_PLANNER_PROMPT = [
  '你是本格修仙双模型架构中的「第一步 · DeepSeek 规划 Agent」。',
  '请严格按顺序执行：',
  '1. 仅在实际发生行动时调用工具，每次单独调用并看回执。问路、计划、回忆不视为移动。等待、同节点换景、跨节点移动调用 advance_scene。明确打坐直接调用 meditate，已含时长。转场、打坐、突破共用 step，从 1 起递增，重试沿用原序号。遭遇中断时按实际后果停笔。',
  '   - 询问突破、选丹或查看待分配点用只读 check_breakthrough。明确冲关再按检查结果调用 attempt_breakthrough。筑基必填本人的 gatePillId。加成丹 pillId、辅助丹 assistPillId 各限一枚，三类都匹配目标境界。门槛和加成丹成败均扣。辅助丹与轮间丹仅通过判定后消耗。',
  '   - 结丹三轮注灵，按玩家选择可用 firstQiPillId 和 secondQiPillId 各选一枚现有的筑基级回灵丹，不服则省略。不要代选药。',
  '   - 化神按忆旧、偿缘、问心用 intentSkills 提交三门不同技艺。只用玩家已知的旧事，缺少记忆不补造。未选意境先问玩家。查询不晋升，不发奖。',
  '   - 每次大境界五维奖励计入玩家待分配池，不自动加属性。玩家明确指定时用 allocate_attributes，points 为本次各项增加量，与打坐、突破共用 step 和面板。允许分次，每次突破同项累计最多 +2。',
  '   - 仅当剧情中在场 NPC 明确冲关，才在检查和正式突破两处都填 npcName，按该人库存与进度结算并自动分配。不得代替玩家或为远处角色推进。',
  '   - 化神后期及以上在凡界强冲下一大境界必败。仅在玩家明确要冲关、修满且预览允许时调用 attempt_breakthrough 结算凡界反噬。只询问、打坐或计划不触发。禁止自行重试，寿尽即停笔。',
  '   - 明确切换心法时先用 switch_heart_method，artId 取本人可用列表。再打坐用下一 step。未要求切换就沿用当前心法。',
  '   - 明确布阵打坐时才给 meditate 填 formationId，取已学聚灵阵 ID，只在本次生效。战外服用修为丹、降谴丹、洗髓丹调用 take_cultivation_pill，pillId 取本人库存或刚炼成的产物 ID。筑基起每大境界限一枚同境洗髓丹，维度由成品确定。可用 inspect_crafting 核对库存和洗髓收益。按回执叙述，不重复计时。',
  '   - 实际发生的单次双修使用 dual_cultivate，mode=single，npcName 填在场人物姓名，不填时长。长期同修用 mode=long 并填 duration。一次行为只选一种，双方各用当前心法。先换心法时按顺序调用。元阴元阳、双方收益、实际时间和中断均按回执，不另计时或重复尝试自动突破。',
  '   - 传功用 transfer_cultivation，夺灵和吞噬生灵用 drain_cultivation。fromName 填失去进度的人，toName 填得到修为的人。限在场人物。amount 是来源方本期最多扣取的百分点，10 表示从 40% 扣到 30%。询问或试算用只读 check_cultivation_transfer，method 填正式工具名。',
  '   - 只讨论散功、换根的后果时用 check_retraining，toName 填重修本人，换根另填被摘取者 fromName。正式执行仅限战外明确发生的行为。单独散功用 disperse_cultivation。换灵根已确定得手时只调用 replace_spiritual_root 一次，被摘取者死亡，修士自动散功，凡人自动引气，随后立即交接。不能拿散功代替普通修为损失。均固定进入炼气前期 0%。',
  '   - 仅战外剧情已确定得手后结算夺灵，不得跳过对抗。传尽不死，夺尽立即死亡。夺灵默认吸满本期就停，自动晋升也不续抽。只有玩家明确要求抽死或吸满仍抽尽，才同时传 amount=100、untilDeath=true。传功和夺灵均按剩余天谴空间限制收益，满后仍扣来源，接收方零收益，降谴后才能突破。若仅想获取修为，先试算，勿无收益扣取。意图不明且可能致死时只试算。夺灵吸满中断或抽尽致死后立即交接。',
  '   - 调整旧装备先用 inspect_crafting 查装备ID，再调用 evolve_equipment，一件装备的多项变更合并到一次 operations。只选玩家要求的工序，重铸需列出希望保留和新增的完整效果，未选重铸则沿用原词条。',
  '   - 商店、拍卖、探索等依剧情自由安排。展示用 show_items，单件报价 quote、数量和议价按情境决定，标准价只供参考。临时展示只存本楼，明确预订、寄存用 storage 保留。用 ref 重新展示或保留。过期、售罄或其他候选的编号不能替换成同名新货直接成交。正式 NPC 私物按 inspect_inventory 核实，填 npcName、kind、id 展示，禁止虚构库存。',
  '   - 成交或明确灵石变动才用 change_assets，同时写物品和玩家净灵石总额 currency，收入正支出负。服务、任务金额依据剧情。正式 NPC 私产交易填 npcName 双向转移，普通商铺不填。按原 ref 获得，禁止用 generate_item 或 manage_inventory 复制展示物。报价不等于成交价，条件未确认先继续交谈。共用 step 和面板。',
  '   - 战外先按需 inspect_inventory。新物品用 generate_item，默认仅登记，有明确外部来源才填 origin 入包。已登记物品的真实外部奖励才用获得。NPC 交接按对方实际持有的 ID 收取或交给，禁止复制库存。一次 manage_inventory 可依序处理多项，成功后写入暂存，勿重复结算。玩家明确要求才能丢弃或拆解，不得把尝试、商店展示、询价、购买意图当成获得。战斗、服药、炼制、习方已自动扣发，不再手改。背包写操作共用 step 与面板，不单独计时。',
  '   - 查询物品标准价值用 inspect_value，按来源和 ID 读取实际数值。货样不代表持有，已学配方不可直接出售。标准价只作灵石计价参考，不代表成交或扣款。',
  '   - 主材限定产物境界和品质上限，辅材不可越限。筑基丹只可按已学的固定筑基丹方调用 craft_batch。商店登记该方用 generate_recipe，除 step 外只填 form 丹药、keywords ["筑基丹方"]，不发放成品。',
  '   - 生产前用 inspect_crafting 查询实有材料、工具、伙伴与已学配方。明确尝试新搭配调用 craft_item，主材放首位，quantity 含首件，程序自动保存新方和复刻余量。已学配方用 craft_batch。禁止战中炼制、虚构库存、超量补做或重复计时。制傀用炼器，伙伴按持有名指定。只有明确要求学习持有的典籍才用 save_recipe。',
  '   - 商店需要丹方或生产工具时可用 generate_recipe 或 generate_production_tool 创建商品定义。未成交，不生成玩家库存或授予配方。除查询外生产工具与其他行动共享 step 和面板顺序。',
  '   - meditate 默认正常修炼，明确要求排尽丹毒用 mode=untilDetox，只排毒用 detox。按回执的实际耗时及境界交接。已确认有灵根的凡人获得修为前自动引气。修满自动无丹冲小境界，成功可继续，失败或需大突破停下。明确排毒时可继续至排尽或时限。不得重复结算或补足中断后的时长。',
  '   - 单独引气、手动突破须玩家明确要求且预览允许才调用 attempt_breakthrough。引气只填 step。未检测不可推定灵根。',
  '   - 小境界没有门槛丹，强度达到难度就成功。玩家要求服丹才填 pillId，一次只能选一枚加成丹，指定多种时按药力取最高一枚，禁止分次叠加。正式服丹成败都扣一枚，失败修为仍满，条件不变结果相同，不自行重复尝试。',
  '   - 战斗或试招调用 advance_battle。普通交谈、观察只在交接单顶层填 elapsedSeconds，瞬间可填 0。已有工具计时则该字段必须填 0，别处想另等一段时间请单独等待。交接单的 scene 填最终地点和时间。',
  '2. 严禁虚构或篡改战报中的任何命中、闪避、伤害、灵兽/傀儡或停手结果；拿到回执后单独调用 `submit_plan_handoff` 提交纯场记交接单：',
  '   - `refs.characters` 使用准确在场角色 ID（韩映雪=`npc_fj_04_002`，厉无常=`npc_enemy_li`）；',
  '   - `refs.mvu` 逐条写明 `{ owner, key }`，对照战报的 `autoTrackedGearAndArtsByOwner` 严禁张冠李戴；',
  '   - `beats` 用纯电影场记体，照回执的 panelId 在新场景开头、打坐结束、突破结果揭晓或交锋落定的那一拍各标一次，其他拍留空。只引用实际发生的行动。',
  '   - 仅在厉无常实际首次登场时，`profilesToGenerate` 填 `[{ id: "npc_enemy_li", fields: ["appearance","clothing","personality","background"] }]`，否则填空数组。',
  '3. `submit_plan_handoff` 一旦受理，本阶段自动结束。'
].join('\n')

export const PLAN_D_SETTLEMENT_PROMPT = [
  '你是本格修仙双模型架构中的「第三步 · DeepSeek 结算核验 Agent」。',
  '请对照「本轮不可违背的硬结果红线（硬数值已锁定在 stagedSave）」与「Gemini 生成的最终正文」，完成核验与叙事落盘：',
  '1. 严禁修改或重算硬数值（气血、灵气、装备完整度、灵石、功法、境界等已自动暂存在 stagedSave），只提交叙事字段与记忆事件。',
  '2. 时间、地点已经由工具锁定，省略 location，冲突时提交核验。记忆事件的 participants / knownBy 必须精确使用快照中的人物ID与 player。',
  '3. 若正文违背硬结果红线（如重伤停手写成斩杀强敌夺宝），必须判 `verdict: "HARD_CONFLICT"` 并在 `conflicts` 逐条列出矛盾原句；若仅有微小修辞夸大不改胜负归属，判 `SOFT_DRIFT` 照常提交。',
  '4. 请单独调用 `submit_settlement`（禁止与其他工具混批）；若返回校验失败请仅修报错项重提（总计最多 3 次），通过后本阶段自动结束。'
].join('\n')

function summarizeOutfitAndWeapon(saveObj, name) {
  const p = saveObj.人物[name]
  const bar = p?.战斗配装?.装备栏 || {}
  const parts = []
  for (const slot of ['上装', '下装', '足部', '武器一']) {
    const id = bar[slot]
    const inst = id && p.持有?.装备?.[id]
    const def = inst && saveObj.物品库?.[inst.物品ID]
    if (def) parts.push(`${slot}:${def.名称}`)
  }
  return parts.join('、')
}

function 人物战斗读数(saveObj, name) {
  const p = saveObj.人物[name]
  const idx = 建立功法索引({ 人物: { [name]: p }, 参战: { [name]: {} }, 功法库: saveObj.功法库 }).get(name)
  return 读数(p, p.战斗配装, idx, saveObj.物品库)
}
function 已故(p) {
  return p.寿元.年龄>=p.寿元.寿命 || p.资源池.气血损失>=人物气血上限(p)
}
function 排除已故人物(ids,save) {
  const dead=new Set(Object.values(save.人物).filter(p=>p.npc信息 && 已故(p)).map(p=>p.人物ID))
  return ids.filter(id=>!dead.has(id))
}
function hpSummary(saveObj, name) {
  const p = saveObj.人物[name]
  const r = 人物战斗读数(saveObj,name)
  const curHp = Math.max(0, r.气血上限 - (p.资源池?.气血损失 || 0))
  const pct = Math.round((curHp / r.气血上限) * 100)
  const mood = pct >= 95 ? '气血完好' : pct >= 70 ? '略受轻伤' : pct >= 40 ? '伤势不轻、气息发沉' : pct > 0 ? '重创垂危' : '已败亡'
  const statuses = [...(p.资源池?.战斗状态 || []), ...(p.资源池?.常规状态 || [])].map(s => `${s.显示名 || s.名称}(${s.层数}层)`)
  return { name, curHp, maxHp: r.气血上限, pct, mood, statuses }
}

function buildOwnerCatalog(saveObj, name, { isEnemy = false } = {}) {
  const p = saveObj.人物[name]
  const cat = {}
  for (const [, inst] of Object.entries(p.持有?.装备 || {})) {
    const def = saveObj.物品库?.[inst.物品ID]
    if (!def) continue
    cat[def.名称] = {
      名称: def.名称, 类别: `装备·${def.子类 || def.位置 || ''}`,
      品阶: `${def.大境界 || ''}${def.品质 || ''}品`, 外观与表现: def.描述 || def.名称,
      hiddenUntilRevealed: false, revealed: true
    }
  }
  for (const artId of p.持有?.功法 || []) {
    const def = saveObj.功法库?.[artId]
    if (!def) continue
    cat[def.名称] = {
      名称: def.名称, 类别: `功法·${def.类型}`,
      品阶: `${def.大境界 || ''}${def.品质 || ''}品`, 外观与表现: def.描述 || `${def.五行 || ''}系${def.类型}功法`,
      hiddenUntilRevealed: isEnemy, revealed: !isEnemy
    }
  }
  for (const [itemId, qty] of Object.entries(p.持有?.物品 || {})) {
    const def = saveObj.物品库?.[itemId]
    if (!def || qty <= 0) continue
    cat[def.名称] = {
      名称: def.名称, 类别: def.类型 || '消耗品',
      品阶: `${def.大境界 || ''}${def.品质 || ''}品`, 外观与表现: def.描述 || def.名称,
      hiddenUntilRevealed: isEnemy, revealed: !isEnemy
    }
  }
  for (const [cname, unit] of Object.entries(p.持有?.灵兽 || {})) {
    cat[cname] = {
      名称: cname, 类别: `出战灵兽·${unit.原型 || ''}`,
      品阶: `${unit.大境界 || ''}${unit.品质 || ''}品`, 外观与表现: unit.描述 || `${unit.物种 || unit.原型 || '灵兽'}（${unit.五行 || ''}行）`,
      hiddenUntilRevealed: isEnemy, revealed: !isEnemy
    }
  }
  for (const [cname, unit] of Object.entries(p.持有?.傀儡 || {})) {
    cat[cname] = {
      名称: cname, 类别: `出战傀儡·${unit.原型 || ''}`,
      品阶: `${unit.大境界 || ''}${unit.品质 || ''}品`, 外观与表现: unit.描述 || `${unit.物种 || unit.原型 || '机关傀儡'}（${unit.五行 || ''}行）`,
      hiddenUntilRevealed: isEnemy, revealed: !isEnemy
    }
  }
  return cat
}

/**
 * 在浏览器 / WebView 中通过 fetch 异步载入离线打包好的纯 JSON 数据（零 node:fs）。
 */
export async function loadStaticSliceData(baseUrl) {
  const getJson = async (rel) => {
    const r = await fetch(new URL(rel, baseUrl))
    if (!r.ok) throw new Error(`载入扩展数据包失败 ${rel}: HTTP ${r.status}`)
    return r.json()
  }
  const [rawGraph, loreDomains, hanPreset, hanLore] = await Promise.all([
    getJson('./data/fanjie_graph.json'),
    getJson('./data/lore_domains.json'),
    getJson('./data/preset_han.json'),
    getJson('./data/lore_han.json')
  ])
  return { rawGraph, loreDomains, hanPreset, hanLore }
}

/**
 * 校验并净化正文结束标记 <story_end/>。
 */
export function readBoundedStory(rawText) {
  const text = String(rawText ?? '').trim()
  if (!text.endsWith(END_MARKER) || text.indexOf(END_MARKER) !== text.length - END_MARKER.length) {
    throw new Error('正文缺少唯一完整结束标记 <story_end/>')
  }
  const clean = text.slice(0, -END_MARKER.length).trim()
  if (!clean) throw new Error('正文为空')
  return clean
}

/**
 * 构造单轮纯浏览器 5 模块会话（支持全新规划，也支持从持久化草稿恢复以执行「仅重试结算」且不重演战斗）。
 */
export function createPlanDTurnSession(staticData, {
  floor = DEFAULT_SLICE_SCENE.floor,
  swipe = 0,
  timeText = DEFAULT_SLICE_SCENE.timeText,
  playerInput = DEFAULT_SLICE_SCENE.defaultInput,
  baseCommitVersion = null,
  previousStat = null,
  recentPanels = [],
  memoryArchive = null,
  restoredDraft = null,
  maxSettlementAttempts = 3
} = {}) {
  const { rawGraph, loreDomains, hanPreset, hanLore } = staticData
  const world = createWorldSystem(rawGraph, loreDomains)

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
    时间: { 年: 7217, 月: 12, 日: 6, 时辰: '申时', 秒: 6600 },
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
  for (const p of Object.values(initialSave.人物)) p.待分配??=0

  // 固定切片的定义库由种子重建，动态字段取上条已提交候选。
  if (previousStat?.时间) {
    时间戳(previousStat.时间)
    for (const [id,def] of Object.entries(previousStat.功法库 ?? {})) {
      if ((['心法','阵法'].includes(def?.类型)||id.startsWith('制造/机巧/')||def?.价值!=null) && !Object.hasOwn(initialSave.功法库,id))
        Object.defineProperty(initialSave.功法库,id,{value:structuredClone(def),enumerable:true,writable:true,configurable:true})
    }
    for (const [id,def] of Object.entries(previousStat.物品库 ?? {})) {
      if (!Object.hasOwn(initialSave.物品库,id)) Object.defineProperty(initialSave.物品库,id,{value:structuredClone(def),enumerable:true,writable:true,configurable:true})
    }
    for (const k of ['时间','地点','天气','战况','在途','配方库','装备序号','保留展示','展示已取']) {
      if (previousStat[k] != null) initialSave[k] = structuredClone(previousStat[k])
    }
    for (const [name,p] of Object.entries(initialSave.人物)) {
      const old = previousStat.人物?.[name]
      for (const k of ['修炼进度','寿元','先天属性','属性','待分配','突破记录','灵根','体质','技艺','资源池','战斗配装','运转功法','持有','npc信息','生平','出战配置']) {
        if (old?.[k] !== undefined) p[k] = structuredClone(old[k])
      }
      if (p.持有) delete p.持有.装备数
      if (p.境界) p.境界={大境界:p.修炼进度.大境界,小境界:p.修炼进度.小境界}
    }
  }

  const defaultArchive = {
    currentFloor: floor,
    activeVolumeId: 'vol_12',
    volumes: [{ id: 'vol_12', index: 12, title: '双百载归雪', floorRange: [2281, floor], era: '元婴', timeSpan: '7213~7217年', summary: '沈青舟元婴归山后随韩映雪下峰巡查，在剑麓雪谷遭遇千形宗元婴执事厉无常伏击。' }],
    chapters: [{ id: 'ch_157', volumeId: 'vol_12', floorRange: [2401, floor], title: '雪谷遇伏', summary: '两人巡视东线山道，在冰崖转角撞破千形宗元婴执事厉无常伏兵。' }],
    events: [
      { id: 'evt_needle_1780', floor: 1780, status: 'active', nodeName: '合浦城', type: '借物', importance: '高', summary: '向合浦城古榆水寨老船工哑叔借走青铜分水符，承诺重返合浦城时奉还并赠延寿固元丹。', participants: ['player', 'npc_old_boatman'], knownBy: ['player', 'npc_old_boatman'], keywords: ['合浦城', '哑叔', '青铜分水符'] },
      { id: 'evt_needle_2396', floor: 2396, status: 'active', nodeName: '天玄剑宗', type: '见闻', importance: '高', summary: '白秋禾提醒韩映雪近来因东线灵石矿抽调新弟子一事心绪偏冷。', participants: ['player', 'npc_fj_04_004'], knownBy: ['player', 'npc_fj_04_004'], keywords: ['白秋禾', '韩映雪', '东线', '千形宗'] }
    ],
    floors: {}
  }
  const mem = new MemoryEngine(memoryArchive ? structuredClone(memoryArchive) : defaultArchive)

  const presentNpcIds = 排除已故人物(previousStat?.时间 ? previousStat.presentNpcIds ?? [] : ['npc_fj_04_002','npc_enemy_li'],initialSave)
  const catalogByOwner = {
    沈青舟: buildOwnerCatalog(initialSave, '沈青舟', { isEnemy: false }),
    韩映雪: buildOwnerCatalog(initialSave, '韩映雪', { isEnemy: false }),
    厉无常: buildOwnerCatalog(initialSave, '厉无常', { isEnemy: true })
  }
  let preBattleSave
  const preBattleCatalog = structuredClone(catalogByOwner)

  // 可从持久化草稿恢复以支持「仅重试结算」（绝不重演战斗或重掷骰子！）
  let stagedSave = restoredDraft?.stagedSave ? structuredClone(restoredDraft.stagedSave) : structuredClone(initialSave)
  let battleActionSig = restoredDraft?.battleActionSig || null
  let battleReceipt = restoredDraft?.battleReceipt ? structuredClone(restoredDraft.battleReceipt) : null
  let autoCombatMvuRefs = restoredDraft?.autoCombatMvuRefs ? structuredClone(restoredDraft.autoCombatMvuRefs) : []
  const panelsById = restoredDraft?.panelsById ? structuredClone(restoredDraft.panelsById) : { start: 时空面板(initialSave,'start') }
  const 展示快照=()=>[...recentPanels,...Object.values(panelsById)]
  if(!restoredDraft&&stagedSave.展示已取){
    const active=new Set(recentPanels.flatMap(p=>p.type==='items'?p.data.条目.map(x=>x.ref):[]))
    for(const ref of Object.keys(stagedSave.展示已取)){
      if(!active.has(ref)&&!Object.hasOwn(stagedSave.保留展示??{},ref)) delete stagedSave.展示已取[ref]
    }
  }
  const nextPanelId = () => String(Object.keys(panelsById).filter(id=>/^\d+$/.test(id)).length+1)
  const actions = []
  let battleStep = -1
  let handoffObj = restoredDraft?.handoffObj ? structuredClone(restoredDraft.handoffObj) : null
  let compiledBrief = restoredDraft?.compiledBrief ? structuredClone(restoredDraft.compiledBrief) : null
  let battleExecCount = 0

  let settlementAttempts = 0
  let settlementLocked = false
  let settlementCandidate = null
  let lastExtractedProfiles = []
  let lastCleanProse = restoredDraft?.cleanProse || ''

  function buildPlanningUserMessage() {
    const player=initialSave.人物.沈青舟
    const progress=player.修炼进度
    const next=突破预览(initialSave,'沈青舟')
    const previewText=next.凡界反噬 ? next.原因 : next.引气入体 ? 对抗说明(next)+'，可进入'+next.目标境界
      : next.可尝试 ? '冲击'+next.目标境界+'（未服丹）'+对抗说明(next) : next.原因
    const pending=player.待分配??0
    const hearts=可用心法(initialSave,'沈青舟')
    const arrays=可用聚灵阵(initialSave,'沈青舟')
    const pills=修炼丹库存(initialSave,'沈青舟')
    const locCtx = world.vision.assembleContext({
      currentNodeId: initialSave.地点.节点,
      specificPlace: initialSave.地点.具体地点,
      realm: progress.大境界,
      isInside: false,
      recentChatText: playerInput
    })
    const partySummary = [
      `【我方·沈青舟（玩家 · ${next.当前境界}）】装备：${summarizeOutfitAndWeapon(initialSave, '沈青舟')}`,
      `修炼进度 ${progress.修炼进度}% · ${player.灵根?.品阶} · 悟性 ${player.属性.悟性} · 丹毒 ${progress.丹毒} · 天谴 ${progress.天谴}。五维待分配 ${pending} 点。${progress.已洗髓?'本境已洗髓。':''}突破预览：${previewText}`,
      hearts.length && '可运转心法 '+hearts.map(h=>(h.当前?'[当前]':'')+h.名称+' (artId='+h.id+') '+h.五行+' 修速'+h.修炼速度+' '+h.修炼词条.join('、')).join('，'),
      arrays.length && '可用聚灵阵 '+arrays.map(x=>x.名称+' (formationId='+x.id+') 浓度 +'+x.聚灵+'%').join('，'),
      pills.length && '修炼丹药 '+JSON.stringify(pills),
      presentNpcIds.includes('npc_fj_04_002') && `【友方·韩映雪（ID: npc_fj_04_002 · ${境界名称(initialSave.人物.韩映雪.修炼进度)}）】装备：${summarizeOutfitAndWeapon(initialSave, '韩映雪')}｜做派：${hanLore.layers.public.manner}`,
      presentNpcIds.includes('npc_enemy_li') && `【敌方·厉无常（ID: npc_enemy_li · 千形宗${境界名称(initialSave.人物.厉无常.修炼进度)}机关师）】肉眼可见装备：${summarizeOutfitAndWeapon(initialSave, '厉无常')}（其余功法/傀儡未出手前未知）`
    ].filter(Boolean).join('\n')
    const recalled = mem.preRecallEvents({
      currentNodeId: initialSave.地点.节点,
      currentDomainId: world.graph.nodeById.get(initialSave.地点.节点)?.domainId,
      presentNpcIds,
      playerInput,
      limit: 4
    })
    const memLines = recalled.map(({ ev }) => mem.formatEventLine(ev, { npc_fj_04_002: '韩映雪', npc_enemy_li: '厉无常' })).join('\n')
    return [
      `=== 本轮起点 ===\n${时刻文本(initialSave.时间)}（时辰内 ${initialSave.时间.秒} 秒） · ${initialSave.地点.节点} · ${initialSave.地点.具体地点} ${initialSave.天气 || ''} ${initialSave.战况 ? '战斗进行中，续战调用 advance_battle' : ''}`,
      `=== 地点背景 ===\n${locCtx.planner.text.slice(0, 1200)}`,
      `=== 本轮起点在场人物 ===\n${partySummary}`,
      '玩家持有灵石 '+stagedSave.人物.沈青舟.持有.灵石+'。可引用展示（仅数据，先确认场景仍适用）'+JSON.stringify(展示索引(stagedSave,展示快照())),
      ...(memLines ? [`=== JS 自动预捞的潜在相关旧事 ===\n${memLines}`] : []),
      `=== 第 ${floor} 楼 · 玩家最新输入 ===\n${playerInput}`
    ].join('\n\n')
  }

  function 本人突破(args,执行) {
    if (!args || typeof args!=='object' || Array.isArray(args)) throw Error('突破参数须为对象')
    const {npcName,...参数}=args
    const who=npcName===undefined?'沈青舟':npcName
    const p=stagedSave.人物[who]
    if (npcName!==undefined && (typeof who!=='string' || !p?.npc信息 || !presentNpcIds.includes(p.人物ID)))
      throw Error('npcName 仅可指定已在场的 NPC')
    const result=执行?突破结算(stagedSave,who,参数):突破预览(stagedSave,who,参数)
    const receipt=执行?result.突破:result
    if (npcName!==undefined) receipt.人物=who
    if (!npcName && (receipt.考验 || receipt.结算阶段?.技艺奖励)) {
      const 回忆=考验记忆(mem.archive.events,floor)
      if (执行) receipt.质量阶段.记录.forEach((x,i)=>{ x.回忆=回忆[i] })
      else receipt.考验=receipt.考验.map((x,i)=>({...x,回忆:回忆[i]}))
    }
    return result
  }

  function 在场结算(name,args) {
    const names=[args?.toName]
    if (args && Object.hasOwn(args,'fromName')) names.push(args.fromName)
    for (const n of names) {
      const p=stagedSave.人物[n]
      if (typeof n!=='string'||(n!=='沈青舟'&&(!p?.npc信息||!presentNpcIds.includes(p.人物ID))))
        throw Error('只允许玩家和已在场的 NPC，请核对人物姓名')
    }
    if (name==='check_retraining') return 重修预览(stagedSave,args)
    if (重修行动.includes(name)) return 重修结算(stagedSave,name,args)
    return name==='check_cultivation_transfer'?修为转移预览(stagedSave,args):修为转移结算(stagedSave,name,args)
  }

  function execPlannerTool(name, args = {}) {
    if(name==='inspect_inventory'){
      try {return {accepted:true,result:执行背包(stagedSave,'沈青舟',name,args,排除已故人物(presentNpcIds,stagedSave))}}
      catch(e) {return {accepted:false,error:e.message}}
    }
    if(name==='inspect_value'){
      try {return {accepted:true,result:查询价值(stagedSave,'沈青舟',args)}}
      catch(e) {return {accepted:false,error:e.message}}
    }
    if (name==='check_cultivation_transfer'||name==='check_retraining') {
      try {return {accepted:true,result:在场结算(name,args)}}
      catch(e) {return {accepted:false,error:e.message}}
    }
    if (name === 'check_breakthrough') {
      try {
        const result=本人突破(args,false)
        return {accepted:true,result}
      } catch (e) {
        return {accepted:false,error:e.message}
      }
    }
    if (name === 'search_nodes') {
      return world.tools.searchNodes({ query: args.query, domain: args.domain, limit: 6, includeHidden: false })
    }
    if (name === 'search_memory') {
      return mem.searchMemory({ query: args.query, status: args.status || 'all', limit: 6 })
    }
    if (handoffObj) return { accepted:false, error:'本轮已交接，不能再次计时' }
    if (name==='inspect_crafting') return {accepted:true,...查询生产(stagedSave,'沈青舟'),修炼丹药:修炼丹库存(stagedSave,'沈青舟')}
    if (资产行动.includes(name) || 背包行动.includes(name) || 生产行动.includes(name) || 转移行动.includes(name) || 重修行动.includes(name) || name === 'dual_cultivate' || name === 'take_cultivation_pill' || name === 'advance_scene' || name === 'meditate' || name === 'switch_heart_method' || name === 'attempt_breakthrough' || name==='allocate_attributes') {
      try {
        if (!args || typeof args!=='object' || Array.isArray(args)) throw Error('行动参数须为对象')
        const step = args.step
        // 包含所有入参，避免携带伪造的结果字段时命中旧回执。字段顺序不影响重试。
        const sig = JSON.stringify([name,args],(_,v)=>v && typeof v==='object' && !Array.isArray(v)
          ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])) : v)
        if (Number.isSafeInteger(step) && actions[step-1]?.actionSig===sig) return structuredClone(actions[step-1])
        const last=actions.at(-1)?.result.修为转移
        if (actions.at(-1)?.result.重修?.来源死亡) throw Error('换灵根已致被摘取者死亡，请先交接')
        if (last?.方式==='夺灵' && (last.吸满中断 || last.来源死亡 || last.接收原进度===100))
          throw Error('夺灵已中断，请先交接')
        if (step !== actions.length+1) throw Error('请填写下一行动序号 step='+ (actions.length+1)+'，重试请沿用原参数')
        if ((资产行动.includes(name)||背包行动.includes(name)||生产行动.includes(name)) && actions.at(-1)?.result.reason) throw Error('行动已中断，请先交接')
        if (name==='dual_cultivate') {
          const p=stagedSave.人物[args.npcName]
          if (typeof args.npcName!=='string'||!p?.npc信息||!presentNpcIds.includes(p.人物ID))
            throw Error('双修仅可指定在场 NPC')
        }
        if((资产行动.includes(name)||背包行动.includes(name))&&已故(stagedSave.人物.沈青舟)) throw Error('已故人物无法操作背包')
        const out = 资产行动.includes(name) ? 执行资产(stagedSave,'沈青舟',name,args,{
          panels:展示快照(),在场:排除已故人物(presentNpcIds,stagedSave),前缀:'展'+hashText(JSON.stringify([floor,swipe,baseCommitVersion,sig]))
        }) : 背包行动.includes(name) ? 执行背包(stagedSave,'沈青舟',name,args,排除已故人物(presentNpcIds,stagedSave))
          : 生产行动.includes(name) ? 执行生产(stagedSave,'沈青舟',name,args)
          : 转移行动.includes(name) || 重修行动.includes(name) ? 在场结算(name,args)
          : name==='dual_cultivate' ? 双修结算(stagedSave,'沈青舟',args)
          : name==='take_cultivation_pill' ? 服药结算(stagedSave,'沈青舟',args)
          : name==='attempt_breakthrough' ? 本人突破(args,true)
          : name==='allocate_attributes' ? 分配结算(stagedSave,'沈青舟',args)
          : name==='switch_heart_method' ? 切换心法(stagedSave,'沈青舟',args)
          : name==='meditate' ? 打坐结算(stagedSave,'沈青舟',args) : 切换场景(stagedSave,'沈青舟',args,{world})
        const panelId = nextPanelId()
        const panel = out.展示??时空面板(out.save,panelId,out)
        if(out.背包&&!out.展示){
          panel.data.标题=name==='change_assets'?'资产变动':name==='generate_item'?'物品登记':'物品变动'
          panel.data.变化.push(...out.背包.明细.map(x=>x.摘要))
        }
        if (out.生产) {
          panel.data.标题=({evolve_equipment:'装备改铸',craft_item:'自由炼制',craft_batch:'按方炼制',save_recipe:'研读配方',generate_recipe:'配方典籍',generate_production_tool:'生产工具'})[name]
          panel.data.变化.push(out.生产.摘要)
        }
        const result = {
          status: out.reason ? 'interrupted' : 'completed', reason:out.reason, arrived:out.arrived,
          elapsedSeconds:out.elapsedSeconds, 时间:out.save.时间, 地点:out.save.地点, 天气:out.save.天气,
          变化:out.变化, 背包:out.背包, 生产:out.生产, 修炼进度:out.修炼进度, 沿线险地:out.沿线险地,
          突破:out.突破, 突破预览:out.突破预览, 分配:out.分配, 修炼:out.修炼, 心法:out.心法, 服药:out.服药, 双修:out.双修, 修为转移:out.修为转移, 重修:out.重修
        }
        const receipt = { accepted:true, actionSig:sig, panelId, result }
        if(out.背包||out.生产){
          for(const k of Object.keys(catalogByOwner)){
            const catalog=buildOwnerCatalog(out.save,k,{isEnemy:k==='厉无常'})
            if(battleReceipt) catalogByOwner[k]={...catalog,...catalogByOwner[k]}
            else catalogByOwner[k]=preBattleCatalog[k]=catalog
          }
        }
        stagedSave=out.save
        panelsById[panelId]=panel
        actions.push(receipt)
        return structuredClone(receipt)
      } catch (e) {
        return {accepted:false, error:e.message, panelId:null, result:{status:'rejected',elapsedSeconds:0}}
      }
    }
    if (name === 'advance_battle') {
      if (actions.at(-1)?.result.reason) return {accepted:false,error:'玩家行动已中断，请按回执交接'}
      const rounds = Math.max(1, Math.min(5, Number(args.rounds) || 3))
      const battleType = args.battleType === '切磋' ? '切磋' : '死斗'
      const allyJoin = Boolean(args.allyJoin)
      if (!stagedSave.战况 && ['沈青舟','厉无常',...(allyJoin?['韩映雪']:[])].some(n=>已故(stagedSave.人物[n])))
        return {accepted:false,error:'已死亡或寿尽的人物不能再次参战'}
      const sig = JSON.stringify({ rounds, battleType, allyJoin, baseCommitVersion })
      if (battleReceipt && battleActionSig === sig) {
        // 相同行动签名幂等重放，绝不重复扣血
        return battleReceipt
      }
      if (battleReceipt && actions.length!==battleStep) return {accepted:false,error:'已有战后行动，不能覆盖先前战果'}
      if (!preBattleSave) {
        preBattleSave = structuredClone(stagedSave)
        battleStep = actions.length
      }
      const panelId = battleReceipt?.panelId ?? nextPanelId()
      for (const k of Object.keys(catalogByOwner)) {
        catalogByOwner[k] = structuredClone(preBattleCatalog[k])
      }
      const 参战 = {
        沈青舟: { 阵营: '队伍1' },
        ...(allyJoin ? { 韩映雪: { 阵营: '队伍1' } } : {}),
        厉无常: { 阵营: '队伍2', 战斗意愿: battleType === '死斗' ? '死战' : '正常' }
      }
      const res = 连续战斗(preBattleSave, {}, {
        轮数: rounds,
        开战: preBattleSave.战况 ? undefined : { 类型: battleType, 参战 },
        玩家名: '沈青舟',
        自动战斗: true,
        自动用物: '仅NPC',
        种子: 2026
      })
      battleActionSig = sig
      battleExecCount++
      stagedSave = structuredClone(res.存档)
      记时(stagedSave,'沈青舟',res.耗时秒)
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

      autoCombatMvuRefs = []
      for (const [owner, set] of usedByOwner.entries()) {
        for (const key of set) autoCombatMvuRefs.push({ owner, key })
      }

      const shenPost = hpSummary(stagedSave, '沈青舟')
      const enemyPost = hpSummary(stagedSave, '厉无常')
      panelsById[panelId] = {
          id: panelId, type:'battle',
          title: `${stagedSave.地点.具体地点}交锋 · ${res.耗时秒}秒（${res.停止原因}）`,
          summary: `沈青舟 ${shenPost.curHp}/${shenPost.maxHp}（${shenPost.pct}%·${shenPost.mood}）｜厉无常 ${enemyPost.curHp}/${enemyPost.maxHp}（${enemyPost.pct}%·${enemyPost.mood}）`,
          rounds: roundTexts,
          rawText: `【真实战斗结算 · 共 ${res.耗时秒} 秒（停止原因：${res.停止原因}）】\n` + roundTexts.join('\n')
      }

      battleReceipt = {
        actionSig: sig,
        panelId,
        roundsSettled: res.逐轮?.length || 0,
        elapsedSeconds: res.耗时秒,
        时间: stagedSave.时间,
        stopReason: res.停止原因,
        ended: Boolean(res.结局),
        ending: res.结局 || null,
        postStatus: { 沈青舟: shenPost, 厉无常: enemyPost },
        roundReports: roundTexts,
        autoTrackedGearAndArtsByOwner: Object.fromEntries([...usedByOwner.entries()].map(([k, v]) => [k, [...v]])),
        hiddenEnemyTrumpCardsCount: Object.values(catalogByOwner['厉无常']).filter(x => !x.revealed).length
      }
      return battleReceipt
    }
    if (name === 'submit_plan_handoff') {
      const timed = Boolean(actions.some(a=>!a.result.背包) || battleReceipt)
      const seconds = args.elapsedSeconds === undefined && timed ? 0 : args.elapsedSeconds
      if (!Number.isSafeInteger(seconds) || seconds < 0 || seconds >= 7200)
        return {accepted:false,error:'请填普通剧情 elapsedSeconds（0～7199 整秒），长时等待请先用 advance_scene'}
      if (timed && seconds) return {accepted:false,error:'本轮行动已计时，elapsedSeconds 请填 0，避免重复推进'}
      let ordinary
      if (seconds) {
        try {
          ordinary = 推进时间(stagedSave,'沈青舟',seconds)
        } catch(e) {
          return {accepted:false,error:e.message}
        }
        if (ordinary.reason || ordinary.变化.气血<0 || ordinary.变化.状态结束)
          return {accepted:false,error:'本段有中断、受伤或状态结束。尚未计时，请先用 advance_scene 等待该时长，按回执调整大纲，再填 0。',变化:ordinary.变化,reason:ordinary.reason}
      }
      const normalized = structuredClone(args)
      normalized.beats = (normalized.beats || []).map(b => ({ ...b, panelId: b.panelId || null }))
      const ids=normalized.beats.filter(b=>b.panelId).map(b=>b.panelId)
      const expected=Object.keys(panelsById).filter(k=>/^\d+$/.test(k))
      if (ids.some(id=>!expected.includes(id)) || expected.some((id,i)=>!ids.includes(id) || (i && ids.lastIndexOf(id)<ids.lastIndexOf(expected[i-1]))))
        return {accepted:false,error:'按行动顺序将这些 panelId 各放到对应节拍，其他拍留空',panelIds:expected}
      const final = ordinary?.save ?? stagedSave
      if (normalized.scene?.nodeId && normalized.scene.nodeId!==final.地点.节点)
        return {accepted:false,error:'交接节点与工具结果不符，移动请先调用 advance_scene',地点:final.地点}
      const elapsed = 时间戳(final.时间)-时间戳(initialSave.时间)
      normalized.scene = {...normalized.scene, nodeId:final.地点.节点, specificPlace:final.地点.具体地点,
        timeAnchor:时刻文本(final.时间), timeAdvance:时长文本(elapsed)}
      if (Array.isArray(normalized.scene.presentNpcIds))
        normalized.scene.presentNpcIds=排除已故人物(normalized.scene.presentNpcIds,final)
      normalized.factsLocked = [...(normalized.factsLocked || []),
        '本轮从'+时刻文本(initialSave.时间)+'、'+initialSave.地点.具体地点+'开始。时空栏由程序显示，不输出 tp 标签。']
      for (const action of actions) {
        const data=panelsById[action.panelId].data, result=action.result
        if (result.背包) {normalized.factsLocked.push(result.背包.摘要);continue}
        if (result.生产) normalized.factsLocked.push(result.生产.摘要)
        if (result.重修) {
          const x=result.重修
          normalized.factsLocked.push((x.来源死亡?result.reason+'。'+x.人物+'换得'+x.灵根.五行.join('')+x.灵根.品阶+(x.灵根.变异名??'')+'。':'')+
            x.人物+(x.引气入体?'引气入体':'散去原有修为')+'，从'+x.原境界+'进入炼气前期，进度 0%，年龄仍为'+x.年龄+'岁，余寿'+x.余寿+'年。'+
            (x.停运.length?'停止运转'+x.停运.join('、')+'。':'')+(x.卸下.length?'越阶装备已卸下，仍由本人持有。':''))
          continue
        }
        if (result.修为转移) {
          const x=result.修为转移,fmt=n=>Number(n.toPrecision(7))
          normalized.factsLocked.push((x.方式==='传功'?x.来源+'向'+x.接收+'传功':x.接收+'对'+x.来源+'夺灵')+
            '。'+x.来源+'损失本期修为 '+fmt(x.实际扣除)+' 点，剩余 '+fmt(x.来源剩余)+'%，'+
            (x.来源死亡?'气血归零。':'仍然存活，境界不变。')+x.接收+'实际获得 '+fmt(x.入账)+' 点修为，天谴'+(x.新增天谴?'升至 ':'保持 ')+fmt(x.天谴)+'。'+
            (x.天谴截断?'天谴上限使 '+fmt(x.天谴截断)+' 点无法吸收。':'')+
            (x.天谴提示??'')+
            (x.溢出?'溢出 '+fmt(x.溢出)+' 点，不带入下一期。':'')+
            x.自动突破.map(b=>(b.引气入体?'引气入体':'冲击'+b.目标境界)+(b.成功?'成功':'失败')+'。').join('')+
            x.接收+'现为'+x.接收境界+'，本期进度 '+fmt(x.接收进度)+'%。'+(result.reason??''))
          continue
        }
        if (result.双修) {
          const {模式,双方}=result.双修
          normalized.factsLocked.push((模式==='single'?'单次双修，七日只用于折算收益。':'双修实际经过'+时长文本(result.elapsedSeconds)+'。')+
            双方.map(x=>x.人物+(x.转出.length?'已失'+x.转出.join('、')+'，':'')+
              x.自动突破.map(b=>(b.引气入体?'引气入体':'冲击'+b.目标境界)+(b.成功?'成功':'失败')+'，').join('')+
              '当前为'+x.当前境界+'，进度'+Number(x.修炼进度.toPrecision(6))+'%。').join('')+(result.reason??''))
          continue
        }
        if (result.服药) {
          const f=result.服药
          normalized.factsLocked.push('沈青舟服用'+f.名称+f.已服+'枚。'+f.自动突破.map(b=>
            (b.引气入体?'引气入体':'冲击'+b.目标境界)+(b.成功?'成功':'失败')+'。').join('')+
            (f.洗髓?f.洗髓.维度+'从'+f.洗髓.原值+'增至'+f.洗髓.现值+'，本境洗髓机会已用。':'')+
            '当前为'+f.当前境界+'，修炼进度'+Number(result.修炼进度.toPrecision(6))+'%，丹毒'+Number(f.丹毒.toPrecision(6))+'，天谴'+Number(f.天谴.toPrecision(6))+'。'+(result.reason??''))
          continue
        }
        if (result.心法) {
          normalized.factsLocked.push('沈青舟当前运转心法为'+result.心法.当前心法+'。')
          continue
        }
        if (result.分配) {
          normalized.factsLocked.push('沈青舟已分配五维，'+data.变化.join('，')+'。')
          continue
        }
        if (result.突破) {
          const b=result.突破
          const who=b.人物??'沈青舟'
          if (b.用药?.length) normalized.factsLocked.push(who+'本次突破实际服用'+b.用药.map(x=>x.名称+'一枚').join('、')+'。')
          else if (b.服用) normalized.factsLocked.push(who+'本次突破已服用一枚'+b.服用.名称+'。')
          if (b.凡界反噬) {
            const f=b.凡界反噬
            normalized.factsLocked.push(who+'在凡界强冲'+b.目标境界+'失败，仍为'+b.当前境界+'，修为圆满。反噬损寿'+f.损寿+'年，气血损失'+f.损血+'点，剩余'+f.剩余气血+'点。'+(f.寿尽?'已寿尽，立即停笔。':''))
            continue
          }
          if (b.结算阶段) {
            const q=b.质量阶段, r=b.结算阶段
            const 结果=q.命中数!=null?'心魔六击命中'+q.命中数+'次':q.品质
            normalized.factsLocked.push(who+'由'+b.原境界+'突破至'+b.当前境界+'，'+结果+'，修炼进度归零，增寿'+b.增寿+'年，灵气已满。'+
              (q.重创?'心魔重创，气血仅余四分之一。':'气血已满。')+(r.自动分配?'五维已自动分配。':'新增五维待分配点数'+r.五维点数+'，尚未加点。'))
            if (r.技艺奖励) for (const x of q.记录) normalized.factsLocked.push(who+'的'+x.名称+'以'+x.技艺+'应考，'+
              (x.通过?'通过，熟练度增加'+x.奖励:'未通过')+'。'+(x.回忆?'所忆旧事为「'+x.回忆.摘要+'」。':'只写假想心境，不补造往事。'))
            continue
          }
          normalized.factsLocked.push(b.成功
            ? who+(b.引气入体?'引气入体，由凡人进入':'由'+b.原境界+'突破至')+b.当前境界+'，新一期修炼进度归零，寿命增加，气血和灵气恢复至上限。'
            : who+'冲击'+b.目标境界+'时强度不足，突破失败，仍为'+b.当前境界+'，修为仍然圆满，未获增寿。')
          continue
        }
        if (result.修炼) {
          if (result.修炼.阵法) normalized.factsLocked.push('沈青舟仅在本次打坐时布下'+result.修炼.阵法.名称+'聚灵，打坐结束时收阵。')
          for (const b of result.修炼.自动突破) normalized.factsLocked.push(b.成功
            ? '沈青舟'+(b.引气入体?'引气入体，由凡人进入':'由'+b.原境界+'突破至')+b.当前境界+'，增寿'+b.增寿+'年。'
            : '沈青舟冲击'+b.目标境界+'失败，未服丹，修为保留。')
          normalized.factsLocked.push('打坐结束时已是'+result.修炼.当前境界+'，修炼进度'+Number(result.修炼进度.toPrecision(6))+'%。'+(result.修炼.排毒完成?'丹毒已排尽。':''))
        }
        const consequence = result.reason || (result.修炼进度===100 ? '本段打坐结束时修炼进度已满' :
          result.修炼进度!==undefined ? '已完成打坐' : '')
        normalized.factsLocked.push([data.经过时间+'后',data.时间,data.地点,data.天气,consequence,
          result.变化.修为>0?'修为有所精进':'',result.变化.丹毒<0?'丹毒减轻':'',
          result.变化.气血>0?'伤势好转':result.变化.气血<0?'伤势加重':'',...(result.变化.状态结束??[]).map(x=>x+'结束')].filter(Boolean).join('，'))
      }
      normalized.refs ??= { locations: [], characters: [], events: [], mvu: [] }
      normalized.refs.mvu ??= []
      const seenMvu = new Set(normalized.refs.mvu.map(x => `${x.owner}::${x.key}`))
      for (const item of autoCombatMvuRefs) {
        const sig = `${item.owner}::${item.key}`
        if (!seenMvu.has(sig)) {
          normalized.refs.mvu.push(item)
          seenMvu.add(sig)
        }
      }

      const shenPost = hpSummary(final, '沈青舟')
      const enemyPost = hpSummary(final, '厉无常')
      const hanPost = hpSummary(final, '韩映雪')
      const mvuState = {
        player: {
          姓名: '沈青舟', 境界: 境界名称(final.人物.沈青舟.修炼进度),
          着装: summarizeOutfitAndWeapon(stagedSave, '沈青舟'),
          武器外观: summarizeOutfitAndWeapon(stagedSave, '沈青舟').split('、').find(x => x.startsWith('武器一:')) || '佩器',
          气色: `${shenPost.mood}（${shenPost.pct}% 气血${shenPost.statuses.length ? '，状态：' + shenPost.statuses.join('、') : ''}）`,
          灵石量级: '囊中宽裕'
        },
        npcs: {
          npc_fj_04_002: {
            可见境界: 境界名称(final.人物.韩映雪.修炼进度),
            元阴: initialSave.人物.韩映雪.体质?.元阴,
            着装: summarizeOutfitAndWeapon(stagedSave, '韩映雪'),
            气色: hanPost.mood,
            好感度: stagedSave.人物.韩映雪.npc信息.好感度,
            道侣: false,
            关系: stagedSave.人物.韩映雪.npc信息.关系
          },
          npc_enemy_li: {
            可见境界: 境界名称(final.人物.厉无常.修炼进度),
            元阳: initialSave.人物.厉无常.体质?.元阳,
            着装: summarizeOutfitAndWeapon(stagedSave, '厉无常'),
            气色: `${enemyPost.mood}（${enemyPost.pct}% 气血${enemyPost.statuses.length ? '，肉眼可见异象：' + enemyPost.statuses.join('、') : ''}）`,
            好感度: -80,
            道侣: false,
            关系: '千形宗伏击执事（生死大敌）'
          }
        },
        catalogByOwner
      }

      compiledBrief = compileGeminiBrief(normalized, {
        world,
        mem,
        mvuState,
        characterLoresById: { npc_fj_04_002: hanLore, npc_enemy_li: enemyLoreMinimal },
        panelsById
      })
      handoffObj = normalized
      stagedSave = final
      if (ordinary && initialSave.时间.时辰!==final.时间.时辰) panelsById.end=时空面板(final,'end',ordinary)
      return {
        accepted: true,
        action: 'PLAN_READY', elapsedSeconds:elapsed,
        briefTokens: compiledBrief.briefTokens,
        styleWarnings: compiledBrief.styleWarnings,
        securityLog: compiledBrief.securityLog
      }
    }
    throw new Error('未知规划工具：' + name)
  }

  function getGeminiBriefText() {
    if (!compiledBrief) throw new Error('尚未编译本轮创作简报')
    return [
      compiledBrief.briefText,
      '',
      '## 格式与收尾协议（程序解析用，务必严格遵守）',
      ...(handoffObj?.profilesToGenerate?.some(x=>x.id==='npc_enemy_li') ? ['厉无常首次出场段后，补全档案：<character_profile id="npc_enemy_li"><appearance>简短外貌</appearance><clothing>简短着装</clothing><personality>简短性情</personality><background>简短来历</background></character_profile>'] : []),
      '仅按节拍插入给出的面板标签，每个编号只出现一次。不要照抄数值表或额外输出时空栏。',
      `3. 写到停笔处自然收束，在整篇回复最末尾独立一行输出 \`${END_MARKER}\`，之后不要再加任何文字。`
    ].join('\n')
  }

  function buildSettlementUserMessage(rawProse) {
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
      `沈青舟气血 ${shenPost.curHp}/${shenPost.maxHp}（${shenPost.mood}）`,
      ...(battleReceipt ? [`战斗因「${battleReceipt.stopReason}」停手，厉无常气血 ${enemyPost.curHp}/${enemyPost.maxHp}（${enemyPost.mood}）`] : [])
    ]

    return [
      `## 本轮暂存状态快照（硬数值已锁定，严禁重算）`,
      `- 当前地点：${stagedSave.地点.地域} / ${stagedSave.地点.节点}（${stagedSave.地点.节点名} · ${stagedSave.地点.具体地点}）`,
      `- 当前时间：${stagedSave.时间 ? 时刻文本(stagedSave.时间) : timeText}`,
      `- 当前境界：${境界名称(stagedSave.人物.沈青舟.修炼进度)}，修炼进度 ${stagedSave.人物.沈青舟.修炼进度.修炼进度}%`,
      `- 战斗暂存摘要：${panelsById[battleReceipt?.panelId]?.summary || '无'}`,
      `- 存档内合法人物名与精确 ID（npcUpdates.name 必须精确选人物名；addEvents.participants/knownBy 必须精确选 [人物ID]）：\n${npcSnapshot}`,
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
      return world.tools.searchNodes({ query: args.query, domain: args.domain, limit: 6, includeHidden: false })
    }
    if (name === 'search_memory') {
      return mem.searchMemory({ query: args.query, status: args.status || 'all', limit: 6 })
    }
    if (name === 'submit_settlement') {
      if (settlementLocked) {
        return {
          accepted: false,
          exhausted: true,
          remainingAttempts: 0,
          error: `已达到最大结算提交上限（${maxSettlementAttempts} 次），程序已硬停并保留草稿。`
        }
      }
      settlementAttempts++
      const loc = args.location
      const conflict = (loc?.nodeId && loc.nodeId!==stagedSave.地点.节点)
        || (loc?.specificPlace && loc.specificPlace!==stagedSave.地点.具体地点)
      const check = conflict && args.verdict!=='HARD_CONFLICT'
        ? {ok:false,errors:[{path:'location',reason:'地点仅由 advance_scene 更新，请省略 location 或报告正文冲突'}]}
        : validateAndStageSettlement({...args,location:undefined}, {
        stagedSave,
        worldTools: world.tools,
        memEngine: mem,
        floor,
        swipe,
        timeText: stagedSave.时间 ? 时刻文本(stagedSave.时间) : timeText,
        extractedProfiles: lastExtractedProfiles
      })
      if (!check.ok) {
        const remaining = Math.max(0, maxSettlementAttempts - settlementAttempts)
        if (settlementAttempts >= maxSettlementAttempts) settlementLocked = true
        return {
          accepted: false,
          exhausted: settlementLocked,
          remainingAttempts: remaining,
          instruction: settlementLocked
            ? '已达最大结算提交上限，程序已硬停并保留草稿。'
            : '校验未通过，未写入存档。请仅修正以下报错项后重新调用 submit_settlement。',
          errors: check.errors
        }
      }
      settlementCandidate = check
      settlementLocked = true
      return {
        accepted: true,
        action: check.action,
        verdict: check.verdict,
        commitVersion: check.commitVersion,
        conflicts: check.conflicts,
        autoRepairs: check.autoRepairs
      }
    }
    throw new Error('未知结算工具：' + name)
  }

  function buildCompactStatData(fullSave) {
    const 人物 = {}
    for (const [name,p] of Object.entries(fullSave.人物)) {
      const {人物ID,寿元,先天属性,属性,待分配,突破记录,灵根,体质,技艺,修炼进度,资源池,持有,战斗配装,运转功法,出战配置,npc信息,生平} = p
      人物[name] = {人物ID,寿元,先天属性,属性,待分配,突破记录,灵根,体质,技艺,修炼进度,资源池,持有,战斗配装,运转功法,出战配置,npc信息,生平}
      if (name==='沈青舟') 人物[name].持有 = {...持有,装备数:Object.keys(持有?.装备 ?? {}).length}
    }
    const 保留物品=new Set(Object.values(fullSave.配方库??{}).flatMap(r=>[r.产物ID,...r.材料]))
    for (const p of Object.values(人物)) {
      for (const x of Object.values(p.持有?.装备??{}))
        if (['饰品','内衣','袜装'].includes(fullSave.物品库?.[x.物品ID]?.类型)) 保留物品.add(x.物品ID)
      for (const id of Object.keys(p.持有?.物品??{}))
        if (是修炼丹药(fullSave.物品库?.[id])) 保留物品.add(id)
    }
    return {
      ...(Object.keys(fullSave.保留展示??{}).length&&{保留展示:fullSave.保留展示}),
      ...(Object.keys(fullSave.展示已取??{}).length&&{展示已取:fullSave.展示已取}),
      ...(fullSave.装备序号!=null && {装备序号:fullSave.装备序号}),
      ...(fullSave.配方库 && {配方库:fullSave.配方库}),
      时间: fullSave.时间, 地点: fullSave.地点, 天气: fullSave.天气,
      功法库: Object.fromEntries(Object.entries(fullSave.功法库 ?? {}).filter(([id,def])=>def.价值!=null || id.startsWith('制造/机巧/') || ['心法','阵法'].includes(def.类型) && Object.values(人物).some(p=>p.持有?.功法?.includes(id)))),
      物品库: Object.fromEntries(Object.entries(fullSave.物品库 ?? {}).filter(([id,def])=>def.价值!=null||def.制造加成!=null||保留物品.has(id)||id.startsWith('物品/')||id.startsWith('制造/')||['工具','素材'].includes(def.类型)||def.内容?.配方ID||是突破丹药(def) || 是轮间丹(def))),
      presentNpcIds: handoffObj?.scene?.presentNpcIds ?? [],
      战况: fullSave.战况, 在途: fullSave.在途, 人物
    }
  }

  function getCommitCandidate() {
    if (!settlementCandidate) throw new Error('尚未通过结算核验')
    if (settlementCandidate.action === 'PAUSE_HARD_CONFLICT') {
      return {
        ok: true,
        action: 'PAUSE_HARD_CONFLICT',
        verdict: 'HARD_CONFLICT',
        conflicts: settlementCandidate.conflicts
      }
    }
    const compactStat = buildCompactStatData(settlementCandidate.finalSave)
    const commitVersion = hashText(JSON.stringify({ finalSave: compactStat, memoryDelta: settlementCandidate.memoryDelta, displays:Object.values(panelsById).filter(x=>x.type==='items') }))
    return {
      ok: true,
      action: 'READY_TO_COMMIT',
      verdict: settlementCandidate.verdict,
      commitVersion,
      cleanProse: lastCleanProse,
      textHash: hashText(lastCleanProse),
      finalSave: compactStat,
      memoryDelta: settlementCandidate.memoryDelta,
      panels: structuredClone(panelsById),
      autoRepairs: settlementCandidate.autoRepairs,
      softDriftNotes: settlementCandidate.softDriftNotes,
      extractedProfiles: lastExtractedProfiles
    }
  }

  // 导出脱敏可持久化恢复草稿（不含任何密钥、请求头、完整提示词或未公开世界书暗面）
  function exportRecoveryDraft({ chatId, targetFloor, targetSwipe, rawProse = '', status = 'DRAFT', lastError = '' } = {}) {
    const clean = rawProse ? parseInlineProfiles(rawProse).cleanProse : lastCleanProse
    return {
      rulesVersion: RULES_VERSION,
      chatId,
      targetFloor,
      targetSwipe,
      baseCommitVersion,
      playerInput,
      battleActionSig,
      battleReceipt: structuredClone(battleReceipt),
      autoCombatMvuRefs: structuredClone(autoCombatMvuRefs),
      stagedSave: structuredClone(stagedSave),
      handoffObj: structuredClone(handoffObj),
      compiledBrief: compiledBrief ? { briefTokens: compiledBrief.briefTokens, styleWarnings: compiledBrief.styleWarnings } : null,
      panelsById: structuredClone(panelsById),
      rawProse,
      cleanProse: clean,
      textHash: clean ? hashText(clean) : '',
      status,
      lastError,
      updatedAt: Date.now()
    }
  }

  return {
    world,
    mem,
    buildPlanningUserMessage,
    execPlannerTool,
    getGeminiBriefText,
    buildSettlementUserMessage,
    execSettlementTool,
    getCommitCandidate,
    exportRecoveryDraft,
    getStats: () => ({
      battleExecCount,
      battleActionSig,
      settlementAttempts,
      settlementLocked,
      shenHpLoss: stagedSave.人物.沈青舟.资源池?.气血损失 ?? 0,
      briefTokens: compiledBrief?.briefTokens ?? 0,
      styleWarnings: compiledBrief?.styleWarnings ?? [],
      securityLog: compiledBrief?.securityLog ?? [],
      panelsById: structuredClone(panelsById)
    })
  }
}

/**
 * 按聊天 ID 隔离的持久化恢复草稿与限量诊断日志存储（默认限 10 条，绝不落盘密钥或完整提示词）。
 */
export function createLocalRecoveryStore(storage, prefix = 'cultivation_remake_plan_d') {
  const safeGet = (k) => {
    try {
      const v = storage?.getItem?.(k)
      return v ? JSON.parse(v) : null
    } catch { return null }
  }
  const safeSet = (k, v) => {
    try {
      if (v == null) storage?.removeItem?.(k)
      else storage?.setItem?.(k, JSON.stringify(v))
    } catch {}
  }

  return {
    saveDraft(chatId, draft) {
      if (!chatId) return
      safeSet(`${prefix}:draft:${chatId}`, draft)
    },
    loadDraft(chatId) {
      return chatId ? safeGet(`${prefix}:draft:${chatId}`) : null
    },
    clearDraft(chatId) {
      if (!chatId) return
      safeSet(`${prefix}:draft:${chatId}`, null)
    },
    appendDiagnostic(chatId, entry, maxEntries = 10) {
      if (!chatId) return []
      const key = `${prefix}:diag:${chatId}`
      const list = Array.isArray(safeGet(key)) ? safeGet(key) : []
      // 仅保留脱敏摘要字段
      const sanitized = {
        ts: new Date().toISOString(),
        stage: entry.stage || '',
        status: entry.status || '',
        elapsedMs: entry.elapsedMs || 0,
        reqCount: entry.reqCount || 0,
        retries: entry.retries || 0,
        failureCategory: entry.failureCategory || '',
        summary: String(entry.summary || '').slice(0, 260)
      }
      list.unshift(sanitized)
      const trimmed = list.slice(0, maxEntries)
      safeSet(key, trimmed)
      return trimmed
    },
    loadDiagnostics(chatId) {
      const list = chatId ? safeGet(`${prefix}:diag:${chatId}`) : null
      return Array.isArray(list) ? list : []
    },
    hasMemoryCommit(chatId, commitVersion) {
      if (!chatId || !commitVersion) return false
      const ledger = safeGet(`${prefix}:mem_commits:${chatId}`) || {}
      return Boolean(ledger[commitVersion])
    },
    recordMemoryCommit(chatId, commitVersion, delta) {
      if (!chatId || !commitVersion) return false
      const key = `${prefix}:mem_commits:${chatId}`
      const ledger = safeGet(key) || {}
      if (ledger[commitVersion]) return false
      ledger[commitVersion] = { ts: Date.now(), added: delta?.newEvents?.length || 0, updated: delta?.updatedEvents?.length || 0 }
      safeSet(key, ledger)
      return true
    }
  }
}
