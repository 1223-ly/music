/**
 * 数据分析模块的纯类型定义：无任何外部依赖
 *
 * 单独拆出的原因：视图 mock（src/views/analytics/funnel/mock.ts）会被
 * mock/handlers.ts 引入并纳入 tsconfig.node.json 工程，该工程没有 `@/*`
 * 路径映射，因此 mock 链路上的文件必须使用相对导入、且不能依赖 api 模块。
 * api/modules/analytics/funnel.ts 从这里引入并 re-export，保证两侧同源。
 */

/** 用户群体维度：全部 / 新用户 / 活跃用户 / 沉默用户 */
export type FunnelUserGroup = 'all' | 'new' | 'active' | 'silent'

/** 来源页面维度：全部 / 推荐 / 搜索 / 歌单 / 排行榜 / 其他 */
export type FunnelSourcePage = 'all' | 'recommend' | 'search' | 'playlist' | 'ranking' | 'other'

/** 漏斗环节编码：固定顺序 曝光 → 点击 → 开始播放 → 完整播放 → 收藏 */
export type FunnelStepKey = 'exposure' | 'click' | 'play_start' | 'play_complete' | 'collect'

/** 播放趋势时间粒度：日 / 周 / 月（用户手动切换，不做自动推导） */
export type PlayGranularity = 'day' | 'week' | 'month'

/** 播放分布维度：平台 / 来源页面 / 歌曲分类 */
export type PlayDistributionDimension = 'platform' | 'sourcePage' | 'category'

/** 用户分群编码：新用户 / 活跃用户 / 沉默用户（FunnelUserGroup 的对比子集） */
export type UserSegmentKey = 'new' | 'active' | 'silent'

/** 留存周期编码：次日 / 7 日 / 30 日（矩阵列、曲线系列、指标卡共用） */
export type RetentionPeriodKey = 'd1' | 'd7' | 'd30'

/** 数据质量问题类型：缺失 / 重复 / 异常播放 / 延迟 */
export type QualityIssueType = 'missing' | 'duplicate' | 'abnormal' | 'delayed'

/** 数据质量问题级别：严重（高亮）/ 警告 */
export type QualityIssueLevel = 'danger' | 'warning'

/** 命名数值项：画像分布类数据（名称 + 绝对值 + 占比） */
export interface UserNamedValue {
  name: string
  value: number
  /** 占比 0~1 */
  ratio: number
}

/** 雷达图数据点：维度 + 指数值（画像活跃度与分群对比共用，指数 0~100，全体用户均值 = 50） */
export interface UserRadarPoint {
  key: string
  label: string
  value: number
}
