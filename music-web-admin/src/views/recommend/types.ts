/**
 * 推荐管理模块类型定义
 *
 * 推荐运营全流程：策略管理、运营位、推荐结果、版本与灰度、A/B 实验、
 * 效果评估、黑白名单、冷启动配置。
 * 所有状态均为字符串字面量联合（非 enum）：与 mock/后端 JSON 直接对应，
 * 且可安全地在模板中做字符串比较。
 */

// ---------- 通用 ----------

/** 分页查询参数：本模块沿用业务模块惯例 page/pageSize（非全局 PageQuery 的 pageNum） */
export interface RecommendPageQuery {
  page: number
  pageSize: number
}

/** 分页响应结构 */
export interface RecommendPageResult<T> {
  list: T[]
  total: number
  page: number
  pageSize: number
}

// ---------- 1. 策略管理 ----------

/** 策略类型 */
export type StrategyType = 'rule' | 'collaborative' | 'content' | 'popular' | 'hybrid'

/** 策略状态：草稿不可投放，启用后才参与推荐排序 */
export type StrategyStatus = 'enabled' | 'disabled' | 'draft'

/**
 * 灰度状态：
 * - none 未在灰度（全量或从未发布）
 * - graying 灰度放量中（仅对部分用户生效）
 * - paused 灰度暂停（保留灰度分群，不再放量）
 * - full 已全量发布
 */
export type GrayStatus = 'none' | 'graying' | 'paused' | 'full'

/** 单项权重：key 为特征标识，weight 为 0~100 的数值 */
export interface WeightItem {
  key: string
  label: string
  weight: number
}

/** 权重配置：多路召回/排序的特征加权，全部为 0 或总和超限时禁止发布 */
export interface WeightConfig {
  items: WeightItem[]
}

/** 推荐策略 */
export interface Strategy {
  id: number
  name: string
  type: StrategyType
  /** 适用场景（首页信息流 / 播放页相关推荐 / 搜索页 / 歌单详情页） */
  scene: string
  /** 优先级：数值越大越优先参与召回；同场景下按优先级 + 混合比例竞争坑位 */
  priority: number
  /** 混合比例（0~100）：与其他策略在推荐流中所占坑位比例 */
  mixRatio: number
  /** 策略参数（如召回条数、相似度阈值、时间衰减系数等，键值对形式） */
  params: Record<string, string | number>
  weight: WeightConfig
  status: StrategyStatus
  /** 当前生效版本号，如 v3；草稿态为 null */
  currentVersion: string | null
  grayStatus: GrayStatus
  /** 最近生效时间（发布/全量成功的时间），草稿为 null */
  lastEffectiveTime: string | null
  modifier: string
  updateTime: string
}

/** 策略列表查询参数 */
export interface StrategyQuery extends RecommendPageQuery {
  name?: string
  type?: StrategyType | ''
  status?: StrategyStatus | ''
}

/** 策略保存载荷（新建不含 id，编辑含 id） */
export type StrategyPayload = Omit<
  Strategy,
  'id' | 'currentVersion' | 'grayStatus' | 'lastEffectiveTime' | 'modifier' | 'updateTime'
> & {
  id?: number
}

// ---------- 2. 运营位管理 ----------

/** 运营位内容类型 */
export type SlotContentType = 'song' | 'album' | 'playlist' | 'banner'

/** 运营位：人工配置的固定坑位内容，排期与推荐流叠加展示 */
export interface OperationSlot {
  id: number
  /** 位置标识（首页 banner / 首页弹窗 / 播放页底部 / 歌单页顶部） */
  position: string
  contentType: SlotContentType
  contentId: number
  /** 关联内容标题（后端按 contentId 冗余返回，避免前端二次查询） */
  contentTitle: string
  /** 排期起止（闭区间），同一位置重叠排期视为冲突 */
  startTime: string
  endTime: string
  /** 展示顺序，数值越小越靠前 */
  order: number
  enabled: boolean
  operator: string
  updateTime: string
}

/** 运营位保存载荷（新建不含 id） */
export type OperationSlotPayload = Omit<
  OperationSlot,
  'id' | 'contentTitle' | 'operator' | 'updateTime'
> & {
  id?: number
}

// ---------- 3. 推荐结果 ----------

/** 推荐来源 */
export type RecommendSource = 'strategy' | 'slot' | 'cold-start' | 'hot'

/** 单条推荐结果（曝光流水粒度） */
export interface RecommendResult {
  id: number
  userId: number
  scene: string
  contentId: number
  contentTitle: string
  contentType: SlotContentType
  /** 在本次推荐列表中的排序位置，从 1 开始 */
  position: number
  source: RecommendSource
  /** 排序得分：策略打分/运营位权重/冷启动探索分 */
  score: number
  /** 曝光时间 */
  exposeTime: string
  /** 是否点击（曝光后点击） */
  clicked: boolean
}

/** 推荐结果查询参数 */
export interface RecommendResultQuery extends RecommendPageQuery {
  userId?: string
  startTime?: string
  endTime?: string
  scene?: string
  source?: RecommendSource | ''
}

/** 特征贡献明细 */
export interface FeatureContribution {
  key: string
  label: string
  /** 该特征对最终得分的贡献值（含正负），Σ contributions ≈ finalScore */
  value: number
}

/** 推荐原因追踪：解释"为什么把这条内容推荐给这个用户" */
export interface RecommendReason {
  resultId: number
  source: RecommendSource
  /** 主要特征摘要（如"听过《晚风信笺》3 次"、"关注歌手 陈叙白"） */
  mainFeatures: string[]
  contributions: FeatureContribution[]
  finalScore: number
}

// ---------- 4. 版本与发布 ----------

/**
 * 版本状态：
 * - current 当前生效版本（每策略至多一个）
 * - published 历史已生效（可回滚目标）
 * - draft 草稿（未发布，仅可继续编辑/发布）
 * - archived 已归档（被更新的发布取代，只读）
 */
export type VersionStatus = 'current' | 'published' | 'draft' | 'archived'

/** 策略版本：参数快照，支持对比/回滚/复制 */
export interface StrategyVersion {
  id: number
  strategyId: number
  strategyName: string
  versionNo: string
  /** 参数摘要（JSON 键值串，如 "recallSize=50; threshold=0.72"） */
  paramSummary: string
  /** 版本对应的完整参数快照（对比/回滚时使用） */
  snapshot: {
    params: Record<string, string | number>
    weight: WeightConfig
    mixRatio: number
    priority: number
  }
  modifier: string
  createTime: string
  /** 发布生效时间，草稿为 null */
  effectiveTime: string | null
  status: VersionStatus
}

/** 版本对比结果：逐字段差异 */
export interface VersionDiff {
  field: string
  label: string
  fromValue: string
  toValue: string
  /** 是否存在差异（表格高亮用） */
  changed: boolean
}

/** 回滚结果 */
export interface RollbackResult {
  /** 回滚后重新生成的当前版本号 */
  newVersionNo: string
  rollbackTime: string
}

// ---------- 5. 灰度发布 ----------

/** 灰度维度 */
export type GrayDimension = 'ratio' | 'segment' | 'user' | 'region'

/** 灰度配置载荷 */
export interface GrayReleasePayload {
  strategyId: number
  dimension: GrayDimension
  /** 灰度比例（0~100），dimension=ratio 时必填 */
  ratio?: number
  /** 灰度分群/用户 ID/地区清单，dimension 为对应值时必填 */
  targets?: string[]
}

/** 灰度发布结果：含用户数预估与灰度期效果指标 */
export interface GrayReleaseResult {
  grayId: number
  strategyId: number
  dimension: GrayDimension
  ratio: number
  /** 灰度用户数预估（按维度即时计算） */
  estimatedUsers: number
  /** 灰度效果指标（灰度分群相对全量的实时表现） */
  metrics: {
    exposure: number
    ctr: number
    favoriteRate: number
  }
  status: 'graying' | 'paused' | 'full' | 'terminated'
}

// ---------- 6. A/B 实验 ----------

export type ExperimentStatus = 'draft' | 'running' | 'paused' | 'finished'

export type CoreMetricKey = 'ctr' | 'playComplete' | 'favorite' | 'retention'

/** 实验分组 */
export interface ABExperimentGroup {
  name: string
  type: 'experiment' | 'control'
  /** 流量占比（0~100），实验组 + 对照组应等于 100 */
  ratio: number
}

/** 实验结果：各组核心指标与相对提升 */
export interface ABExperimentGroupResult {
  groupName: string
  groupType: 'experiment' | 'control'
  exposure: number
  ctr: number
  playCompleteRate: number
  favoriteRate: number
  /** 相对对照组的核心指标提升百分比，对照组为 null */
  uplift: number | null
}

/** A/B 实验（结果在实验结束后由后端计算填充） */
export interface ABExperiment {
  id: number
  name: string
  strategyId: number
  strategyName: string
  status: ExperimentStatus
  groups: ABExperimentGroup[]
  startTime: string
  endTime: string
  coreMetric: CoreMetricKey
  /** 实验结束后的结果数据，未结束时为 null */
  results: ABExperimentGroupResult[] | null
  /** 显著性判断（p 值），预留字段：mock 固定 null，后端实现后填充 */
  pValue: number | null
  modifier: string
}

/** 实验保存载荷 */
export type ABExperimentPayload = Pick<
  ABExperiment,
  'name' | 'strategyId' | 'groups' | 'startTime' | 'endTime' | 'coreMetric'
>

// ---------- 7. 效果评估 ----------

/** 效果指标键 */
export type EffectMetricKey = 'exposure' | 'click' | 'playComplete' | 'favorite' | 'negative'

/** 指标卡片数据：值 + 环比 */
export interface EffectMetricItem {
  key: EffectMetricKey
  label: string
  /** 指标值（exposure/click 为次数，其余为百分比数值 0~100） */
  value: number
  unit: '次' | '%'
  /** 环比变化率（相对上一周期，正为上升） */
  changeRatio: number
  /** 指标口径说明 */
  caliber: string
}

/** 效果评估总览 */
export interface EffectOverview {
  /** 数据更新时间 */
  updateTime: string
  items: EffectMetricItem[]
}

/** 趋势数据点 */
export interface EffectTrendPoint {
  date: string
  values: Record<EffectMetricKey, number>
}

/** 策略对比行 */
export interface EffectCompareRow {
  strategyId: number
  strategyName: string
  values: Record<EffectMetricKey, number>
}

/** 效果评估查询条件 */
export interface EffectQuery {
  strategyId?: number | ''
  versionNo?: string
  scene?: string
  startTime?: string
  endTime?: string
  segment?: string
}

// ---------- 8. 黑白名单 ----------

export type BWType = 'black' | 'white'

/** 名单对象类型：内容 / 用户 / 标签 / 分类 */
export type BWObjectType = 'content' | 'user' | 'tag' | 'category'

/** 黑白名单条目：黑名单内容强制不推荐，白名单保底曝光 */
export interface BlackWhiteItem {
  id: number
  type: BWType
  objectType: BWObjectType
  /** 对象值：内容 ID / 用户 ID / 标签名 / 分类名 */
  objectValue: string
  /** 生效范围（场景，"*" 表示全部场景） */
  scope: string
  /** 有效期截止，null 为长期有效 */
  expireTime: string | null
  operator: string
  createTime: string
}

/** 名单保存载荷（新建不含 id） */
export type BlackWhitePayload = Omit<BlackWhiteItem, 'id' | 'operator' | 'createTime'> & {
  id?: number
}

/** 名单冲突检测结果：同对象同时存在于黑白名单时必须先解决 */
export interface BWConflict {
  conflict: boolean
  message: string
}

// ---------- 9. 冷启动配置 ----------

/** 新用户冷启动配置 */
export interface ColdStartNewUser {
  /** 默认策略（未采集到兴趣时使用） */
  defaultStrategyId: number | null
  /** 探索比例（0~100）：随机探索流量占比 */
  exploreRatio: number
  /** 兴趣引导说明（引导文案/引导页配置描述） */
  interestGuide: string
}

/** 新歌曲冷启动配置 */
export interface ColdStartNewSong {
  /** 初始曝光策略说明（如"首发池保底 500 次曝光"） */
  initialExposure: string
  /** 探索流量比例（0~100） */
  exploreRatio: number
  /** 冷启动周期（天） */
  cycleDays: number
}

/** 按场景的冷启动配置 */
export interface ColdStartSceneConfig {
  scene: string
  strategyId: number | null
  /** 场景优先级：数值越大，冷启动坑位分配越优先 */
  priority: number
}

export interface ColdStartConfig {
  newUser: ColdStartNewUser
  newSong: ColdStartNewSong
  sceneConfigs: ColdStartSceneConfig[]
}

/** 冷启动保存模式：草稿仅保存不生效，发布前先走校验 */
export interface ColdStartPayload {
  config: ColdStartConfig
  publish: boolean
}

// ---------- 10. 操作记录 ----------

/** 操作记录：敏感操作（发布/灰度/回滚/名单变更/实验操作）审计 */
export interface OperationRecord {
  id: number
  module: string
  /** 操作对象（策略名/版本号/名单条目等） */
  target: string
  action: string
  operator: string
  time: string
  detail: string
}
