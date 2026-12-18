/** 存档结构草案。按名称索引的集合以名称为键，条目内省略名称。 */
export interface 存档 {
  地点: 地点;
  时间: 时间;
  人物: 按名称<玩家 | NPC>; // 玩家与 NPC 共用人物表，以各自姓名索引
  功法库: Record<功法ID, 功法>;
  无主傀儡: 按名称<傀儡>;
  野生灵兽: 按名称<灵兽>;
}

type 按名称<T> = Record<string, T>;
type 百分比 = number; // 0～100
type 基础五行 = '金' | '木' | '水' | '火' | '土';
export type 五行 = 基础五行 | '混沌';
export type 品质 = '凡' | '黄' | '玄' | '地' | '天';
export type 大境界 = '凡人' | '炼气' | '筑基' | '金丹' | '元婴' | '化神' | '炼虚' | '合体' | '大乘';

export interface 地点 {
  世界: '凡界';
  地域: string;
  具体地点: string; // 生态-[宗门、秘境或城市]-具体位置，中段可省略
}

export interface 时间 {
  年: number; // 修仙历
  月: number;
  日: number;
  时辰: `${'子' | '丑' | '寅' | '卯' | '辰' | '巳' | '午' | '未' | '申' | '酉' | '戌' | '亥'}时`;
  秒: number; // 本时辰已过的整秒数，0～7199
}

// 人物

export type 玩家 = 人物基础 & { npc信息?: never };
export type NPC = 人物基础 & { npc信息: NPC信息 };

interface 人物基础 {
  称号?: string;
  寿元: { 年龄: number; 寿命: number; 外观年龄: number };
  种族: string; // 妖族写明物种
  身份: string[];
  灵根: 灵根;
  体质: 体质;
  属性: 属性;
  修炼进度: 修炼进度;
  技艺: 技艺;
  资源池: 资源池;
  运转功法: Record<'心法' | '身法' | '护体', 功法ID | null>;
  持有: 持有;
}

export interface NPC信息 {
  性格: string;
  外貌: string; // 实质变化时更新
  着装: string; // 更衣时更新
  道侣: boolean; // 是否为玩家的道侣
  好感度: number; // -100～100，初始 -30～30，单次增减 3～10
  关系: string; // 一句话描述与玩家的当前关系
}

export type 灵根 =
  | { 品阶: '未检测'; 五行: ['未知']; 变异名?: never }
  | { 品阶: '无灵根'; 五行: ['无']; 变异名?: never }
  | { 品阶: '单灵根'; 五行: [五行]; 变异名?: string }
  | { 品阶: '双灵根'; 五行: [五行, 五行]; 变异名?: never }
  | { 品阶: '三灵根'; 五行: [五行, 五行, 五行]; 变异名?: never }
  | { 品阶: '四灵根'; 五行: [五行, 五行, 五行, 五行]; 变异名?: never }
  | { 品阶: '五灵根'; 五行: [五行, 五行, 五行, 五行, 五行]; 变异名?: never };

export interface 体质 {
  名称: string;
  效果?: 效果表;
  元阴?: boolean | null; // 保有为 true，已失为 false，无对应性征为 null
  元阳?: boolean | null;
}

export type 属性 = Record<'悟性' | '根骨' | '气感' | '机敏' | '神魂', number>;

export type 境界 =
  | { 大境界: '凡人'; 小境界: '凡人' }
  | { 大境界: Exclude<大境界, '凡人'>; 小境界: '前期' | '中期' | '后期' };

export type 修炼进度 = 境界 & {
  修炼进度: 百分比; // 满 100 可突破
  天谴: 百分比;     // 满 100 触发后果
  丹毒: 百分比;     // 满 100 触发后果
};

export interface 技艺 {
  生产类: Record<'炼器' | '驯兽' | '培育' | '医术' | '炼丹' | '制符', number>;
  战斗类: Record<'御物' | '咒法' | '幻术' | '阵法' | '神识' | '炼体', number>;
}

// 资源与状态

/** 上限由规则计算，当前值 = 上限 - 损失。 */
export interface 资源池 {
  气血损失: number; // 超过气血上限时死亡
  灵气损失: number;
  战斗状态: 战斗状态[]; // 仅战斗中生效，战斗结束清空
  常规状态: 常规状态[]; // 战斗内外均生效，脱战保留
}

/** 同名状态可按来源分别记录。装备、体质、心法的常驻加成从各自的效果读取。 */
interface 状态基础 {
  名称: string;
  效果: 效果表;
  层数: number;
  来源: string;
}

export interface 战斗状态 extends 状态基础 {
  剩余轮数: number | null; // 每轮减 1，null 表示持续至战斗结束
}

export interface 常规状态 extends 状态基础 {
  剩余时间: number | null; // 游戏秒，1 战斗轮 = 1 秒，null 表示永久
}

// 持有物

export interface 持有 {
  灵石: number;
  功法: 功法ID[];
  物品: 按名称<物品>;
  装备: 按名称<装备>;
  傀儡: 按名称<傀儡>;
  灵兽: 按名称<灵兽>;
}

export type 效果表 = 按名称<string>; // 暂存效果描述，组件格式待定
export type 消耗 = `${'灵气' | '气血' | '寿命'}: ${number}`;
export type 五行精华 = Record<基础五行, number>;

interface 通用条目 {
  描述: string;
  品质: 品质;
  大境界: 大境界;
  消耗?: 消耗;
  效果?: 效果表;
  标签: string[];
}

// 全库按 ID 共享定义。施法消耗、状态和阵法剩余灵气归各人所有。
export type 功法ID = string;
export type 功法特效 =
  | { 触发: '运转时' | '出招时'; 修正: string; 数值: string }
  | { 触发: '命中后'; 施加状态: string }
  | { 触发: '偏转后'; 移除状态: string };

export type 功法 = {
  名称: string;
  描述: string;
  大境界: 大境界;
  品质: 品质;
  五行: 五行;
  消耗?: 消耗;
  特殊效果?: 功法特效[];
} & (
  | { 类型: '心法'; 基础数值: { 修炼速度: number } }
  | { 类型: '近身' | '御物' | '咒法'; 基础数值: { 伤害: number; 穿透: number; 灵穿: number } }
  | { 类型: '神识'; 基础数值: { 伤害: number; 灵穿: number } }
  | { 类型: '幻术'; 基础数值?: never }
  | { 类型: '身法'; 基础数值: { 遁速: number } }
  | { 类型: '护体'; 基础数值: { 减免: number; 灵防: number } }
  | { 类型: '阵法'; 基础数值: { 灵气容量: number; 坚韧度: number } }
);

export type 物品 = 通用条目 & {
  五行精华?: 五行精华;
  数量: number;
} & (
  | { 类型: '秘籍' | '配方' | '符箓' | '阵物' | '丹药' | '素材' | '工具' }
  | { 类型: '杂物'; 效果?: never }
);

export interface 装备 extends 通用条目 {
  类型: '手持' | '上装' | '下装' | '外套' | '内衣' | '头部' | '足部' | '饰品';
  五行精华: 五行精华;
}

// 仅预留归属和名称，内部结构待讨论。
export type 傀儡 = unknown;
export type 灵兽 = unknown;
