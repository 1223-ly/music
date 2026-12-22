import dayjs from 'dayjs'
// 本文件被 mock/handlers.ts 引入并纳入 tsconfig.node.json 工程（无 `@/*` 映射），
// 因此只能使用相对导入；类型来自 ../types（纯类型文件）而非 api 模块。
import type { FunnelUserGroup, UserNamedValue, UserRadarPoint, UserSegmentKey } from '../types'
import { USER_GROUP_LABELS, USER_PROFILE_DEFINITION, USER_RADAR_DIMS } from '../constants'

/**
 * 用户分析 Mock 数据生成：仅存内存、确定性输出（相同入参输出相同数据）
 *
 * 供 mock/handlers.ts 的 /analytics/user/* 路由调用；
 * 口径文案引用 ../constants 的 USER_PROFILE_DEFINITION，保证与页面展示同源。
 */

/** Mock 入参：handlers 解析查询参数后传入（画像接口） */
export interface UserProfileMockInput {
  /** 统计跨度（天） */
  spanDays: number
  /** 查询区间结束日期（yyyy-MM-dd）：决定 T+1 产出时间与 delayed 标识 */
  end: string
  /** 歌曲分类编码，'' = 全部：影响常听风格分布的占比 */
  category: string
  userGroup: FunnelUserGroup
  /** 数据范围权限生效（部分数据视图） */
  partialData: boolean
}

/** 分群对比 / 趋势接口入参 */
export interface SegmentMockInput {
  spanDays: number
  start: string
  end: string
  partialData: boolean
}

/** 平稳的伪随机波动：围绕 1 上下浮动，输入相同则输出相同（保证刷新后数据稳定） */
function wave(index: number, salt: number): number {
  return Math.sin(index * 7.3 + salt * 1.7) * 0.25 + 1
}

/** 各群体在活跃雷达六维度上的基准指数（0~100，全体用户均值 = 50） */
const GROUP_RADAR_BASE: Record<UserSegmentKey, number[]> = {
  new: [45, 35, 28, 18, 40, 30],
  active: [85, 82, 78, 70, 75, 80],
  silent: [22, 18, 12, 8, 25, 15],
}

/** 全体用户（含未分群细分）的基准雷达 */
const ALL_RADAR_BASE = [62, 58, 54, 48, 60, 57]

/** 常听风格基础占比（分类筛选时对应风格被放大） */
const STYLE_BASE: Array<{ name: string; ratio: number; code: string }> = [
  { name: '流行', ratio: 0.31, code: 'pop' },
  { name: '说唱', ratio: 0.18, code: 'rap' },
  { name: '摇滚', ratio: 0.14, code: 'rock' },
  { name: '电子', ratio: 0.12, code: 'electronic' },
  { name: '民谣', ratio: 0.10, code: 'folk' },
  { name: '古典', ratio: 0.08, code: 'classical' },
  { name: '爵士', ratio: 0.07, code: 'jazz' },
]

/** 兴趣标签 Top10（播放场景标签，数值按位次递减） */
const INTEREST_TAGS = [
  '华语流行',
  '抖音热歌',
  '学习专注',
  '运动健身',
  '通勤路上',
  '助眠放松',
  '怀旧金曲',
  '欧美热榜',
  '独立音乐',
  '小语种',
]

/** 雷达指数：基准值 + 波动，保底 5~95 */
function radarValues(base: number[], salt: number): UserRadarPoint[] {
  return USER_RADAR_DIMS.map((dim, index) => ({
    key: dim.key,
    label: dim.label,
    value: Math.round(
      Math.max(
        5,
        Math.min(
          95,
          (base[index] ?? 50) * wave(index, salt) + (wave(index, salt + 3) - 1) * 6,
        ),
      ),
    ),
  }))
}

/** 画像接口：当前筛选群体的风格分布 / 兴趣标签 / 活跃雷达 */
export function buildUserProfile(input: UserProfileMockInput): {
  style: UserNamedValue[]
  interestTags: UserNamedValue[]
  activityRadar: UserRadarPoint[]
  definition: string
  updateTime: string
  delayed: boolean
  partialData: boolean
} {
  const { spanDays, end, category, userGroup, partialData } = input
  const salt = spanDays + category.length * 5 + Object.keys(GROUP_RADAR_BASE).indexOf(userGroup === 'all' ? 'new' : userGroup)

  // 风格分布：所选分类的占比放大（用户画像与歌曲分类筛选联动）
  const styleRaw = STYLE_BASE.map((item, index) => {
    const boosted = category && item.code === category ? item.ratio * 2.2 : item.ratio
    return { name: item.name, value: Math.max(1, Math.round(1000 * boosted * wave(index, salt))) }
  })
  const styleSum = styleRaw.reduce((acc, item) => acc + item.value, 0)
  const style = styleRaw.map((item) => ({ ...item, ratio: item.value / styleSum }))

  // 兴趣标签：位次递减 + 波动
  const interestTags: UserNamedValue[] = INTEREST_TAGS.map((name, index) => {
    const value = Math.max(1, Math.round(820 * Math.exp(-index * 0.22) * wave(index, salt + 2)))
    return { name, value, ratio: 0 }
  })
  const tagSum = interestTags.reduce((acc, item) => acc + item.value, 0)
  interestTags.forEach((item) => {
    item.ratio = item.value / tagSum
  })

  // 活跃雷达：群体基准 + 波动
  const activityRadar =
    userGroup === 'all' || !Object.keys(GROUP_RADAR_BASE).includes(userGroup)
      ? radarValues(ALL_RADAR_BASE, salt)
      : radarValues(GROUP_RADAR_BASE[userGroup as UserSegmentKey], salt)

  return {
    style,
    interestTags,
    activityRadar,
    definition: USER_PROFILE_DEFINITION,
    updateTime: dayjs(end).add(1, 'day').format('YYYY-MM-DD') + ' 06:00',
    delayed: dayjs(end).isSame(dayjs(), 'day') || dayjs(end).isAfter(dayjs(), 'day'),
    partialData,
  }
}

/** 分群对比：三群体的规模与关键指标并列 */
export function buildSegmentCompare(input: SegmentMockInput): {
  groups: Array<{
    key: UserSegmentKey
    name: string
    size: number
    playPerUser: number
    avgDuration: number
    collectRate: number
    retentionD7: number
    radar: UserRadarPoint[]
  }>
  definition: string
  updateTime: string
  delayed: boolean
  partialData: boolean
} {
  const { spanDays, partialData } = input
  const scale = partialData ? 0.25 : 1
  const salt = spanDays

  /** 各群体规模 / 人均播放 / 人均时长 / 收藏率 / 7 日留存的基准值 */
  const SEGMENT_BASE: Record<UserSegmentKey, { size: number; playPerUser: number; avgDuration: number; collectRate: number; retentionD7: number }> = {
    new: { size: 15_230, playPerUser: 1.8, avgDuration: 3.2, collectRate: 0.08, retentionD7: 0.21 },
    active: { size: 46_200, playPerUser: 12.6, avgDuration: 24.5, collectRate: 0.32, retentionD7: 0.68 },
    silent: { size: 38_750, playPerUser: 0.7, avgDuration: 1.1, collectRate: 0.03, retentionD7: 0.09 },
  }

  const groups = (Object.keys(SEGMENT_BASE) as UserSegmentKey[]).map((key, index) => {
    const base = SEGMENT_BASE[key]
    return {
      key,
      name: USER_GROUP_LABELS[key],
      size: Math.round(base.size * scale * wave(index, salt)),
      playPerUser: base.playPerUser * wave(index + 4, salt),
      avgDuration: base.avgDuration * wave(index + 5, salt),
      collectRate: base.collectRate,
      retentionD7: base.retentionD7,
      radar: radarValues(GROUP_RADAR_BASE[key], salt + index),
    }
  })

  return {
    groups,
    definition: USER_PROFILE_DEFINITION,
    updateTime: dayjs(input.end).add(1, 'day').format('YYYY-MM-DD') + ' 06:00',
    delayed: dayjs(input.end).isSame(dayjs(), 'day') || dayjs(input.end).isAfter(dayjs(), 'day'),
    partialData,
  }
}

/** 分群规模趋势：各群体规模按日变化（新用户缓升、活跃平稳、沉默缓降） */
export function buildSegmentTrend(input: SegmentMockInput): {
  points: Array<{ date: string; perGroup: Record<UserSegmentKey, number> }>
  definition: string
  updateTime: string
  delayed: boolean
  partialData: boolean
} {
  const { spanDays, start, partialData } = input
  const scale = partialData ? 0.25 : 1
  const drift: Record<UserSegmentKey, number> = { new: 1.004, active: 1.0, silent: 0.997 }

  const points = Array.from({ length: spanDays }, (_, index) => {
    const perGroup = {} as Record<UserSegmentKey, number>
    ;(Object.keys(drift) as UserSegmentKey[]).forEach((key, groupIndex) => {
      perGroup[key] = Math.round(
        15_000 * scale * Math.pow(drift[key], index) * wave(index, spanDays + groupIndex),
      )
    })
    return { date: dayjs(start).add(index, 'day').format('YYYY-MM-DD'), perGroup }
  })

  return {
    points,
    definition: USER_PROFILE_DEFINITION,
    updateTime: dayjs(input.end).add(1, 'day').format('YYYY-MM-DD') + ' 06:00',
    delayed: dayjs(input.end).isSame(dayjs(), 'day') || dayjs(input.end).isAfter(dayjs(), 'day'),
    partialData,
  }
}
