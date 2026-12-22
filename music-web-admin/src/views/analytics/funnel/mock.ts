import dayjs from 'dayjs'
// 本文件被 mock/handlers.ts 引入并纳入 tsconfig.node.json 工程（无 `@/*` 映射），
// 因此只能使用相对导入；类型来自 ../types（纯类型文件）而非 api 模块。
import type { FunnelSourcePage, FunnelStepKey, FunnelUserGroup } from '../types'
import { FUNNEL_DEFINITION, FUNNEL_STEPS } from '../constants'

/**
 * 转化漏斗 Mock 数据生成：仅存内存、确定性输出（相同入参输出相同数据）
 *
 * 供 mock/handlers.ts 的 /analytics/funnel/overview 路由调用；
 * 环节定义与口径文案引用 ../constants，保证与页面展示同源。
 */

/** Mock 入参：handlers 解析查询参数后传入 */
export interface FunnelMockInput {
  /** 统计跨度（天） */
  spanDays: number
  /** 查询区间的结束日期（yyyy-MM-dd）：决定 T+1 产出时间与 delayed 标识 */
  end: string
  /** 歌曲分类编码，'' = 全部 */
  category: string
  userGroup: FunnelUserGroup
  sourcePage: FunnelSourcePage
  /** 数据范围权限生效（部分数据视图） */
  partialData: boolean
}

/** 平稳的伪随机波动：围绕 1 上下浮动，输入相同则输出相同（保证刷新后数据稳定） */
function wave(index: number, salt: number): number {
  return Math.sin(index * 7.3 + salt * 1.7) * 0.25 + 1
}

/** 用户群体规模系数：新用户量大但转化深，沉默用户量小 */
const USER_GROUP_FACTOR: Record<FunnelUserGroup, number> = {
  all: 1,
  new: 0.18,
  active: 0.46,
  silent: 0.1,
}

/** 来源页面规模系数：推荐页是漏斗主场景，其他来源仅少量溢出 */
const SOURCE_PAGE_FACTOR: Record<FunnelSourcePage, number> = {
  all: 1,
  recommend: 0.82,
  search: 0.06,
  playlist: 0.08,
  ranking: 0.03,
  other: 0.01,
}

/** 分类规模系数：流行占比最高 */
const CATEGORY_FACTOR: Record<string, number> = {
  '': 1,
  pop: 0.34,
  rock: 0.14,
  rap: 0.16,
  electronic: 0.12,
  folk: 0.09,
  classical: 0.08,
  jazz: 0.07,
}

/** 各环节相对上一环节的基准转化率（环节间真实漏斗形态：逐级收窄） */
const BASE_STEP_RATIO: Record<FunnelStepKey, number> = {
  exposure: 1,
  click: 0.232,
  play_start: 0.618,
  play_complete: 0.714,
  collect: 0.183,
}

/** 各环节相对上一环节转化率的波动幅度（小数），模拟不同筛选切片下的差异 */
const STEP_RATIO_WAVE_AMPLITUDE: Record<FunnelStepKey, number> = {
  exposure: 0,
  click: 0.06,
  play_start: 0.08,
  play_complete: 0.1,
  collect: 0.12,
}

/** 转化率下限：防止波动后为 0 或负数 */
const MIN_STEP_RATIO = 0.05

export function buildFunnelOverview(input: FunnelMockInput): {
  steps: Array<{
    key: FunnelStepKey
    name: string
    users: number
    stepRatio: number
    overallRatio: number
    lostUsers: number | null
  }>
  definition: string
  updateTime: string
  delayed: boolean
  partialData: boolean
} {
  const { spanDays, end, category, userGroup, sourcePage, partialData } = input
  const salt =
    spanDays + category.length * 7 + Object.keys(USER_GROUP_FACTOR).indexOf(userGroup) + Object.keys(SOURCE_PAGE_FACTOR).indexOf(sourcePage)

  // 曝光基数：日曝光 26 万 * 跨度 * 各维度系数；部分数据视图按 1/4 缩放（与数据总览 5236/1180 的比例感一致）
  const baseExposure = 260_000 * spanDays * USER_GROUP_FACTOR[userGroup] * SOURCE_PAGE_FACTOR[sourcePage] * (CATEGORY_FACTOR[category] ?? 0.1)
  const exposure = Math.round(baseExposure * (partialData ? 0.25 : 1) * wave(0, salt))

  const steps = [] as ReturnType<typeof buildFunnelOverview>['steps']
  let prevUsers = exposure
  let overallRatio = 1
  FUNNEL_STEPS.forEach((meta, index) => {
    if (index === 0) {
      steps.push({ key: meta.key, name: meta.name, users: exposure, stepRatio: 1, overallRatio: 1, lostUsers: null })
      return
    }
    // 环节转化率：基准值上下波动（幅度按环节递增），并保底防止归零
    const waveRatio = BASE_STEP_RATIO[meta.key] * wave(index, salt) + (wave(index, salt + 3) - 1) * STEP_RATIO_WAVE_AMPLITUDE[meta.key]
    const stepRatio = Math.max(MIN_STEP_RATIO, Math.min(1, waveRatio))
    const users = Math.round(prevUsers * stepRatio)
    overallRatio *= stepRatio
    steps.push({
      key: meta.key,
      name: meta.name,
      users,
      stepRatio,
      overallRatio,
      lostUsers: prevUsers - users,
    })
    prevUsers = users
  })

  return {
    steps,
    definition: FUNNEL_DEFINITION,
    // 漏斗为 T+1 数据：产出时间为查询末日次日 06:00
    updateTime: dayjs(end).add(1, 'day').format('YYYY-MM-DD') + ' 06:00',
    // 查询范围包含今天时，T+1 数据尚未产出（今天的数据要到明天 06:00 才有）
    delayed: dayjs(end).isSame(dayjs(), 'day') || dayjs(end).isAfter(dayjs(), 'day'),
    partialData,
  }
}
