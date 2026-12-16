/**
 * 推荐管理 mock 数据源
 *
 * 被 mock/handlers.ts 以相对路径 import（不能用 @ 别名）。
 * 内存数据：handlers 中的增删改直接修改这里的对象，刷新页面不重置（dev server 重启才重置）。
 * 数据结构与 types.ts 完全一致；时间基准取 2026-12-01 前后，覆盖各种状态。
 */

import type {
  ABExperiment,
  BlackWhiteItem,
  ColdStartConfig,
  OperationRecord,
  OperationSlot,
  RecommendResult,
  Strategy,
  StrategyVersion,
} from './types'

// ---------- 策略 ----------

export const strategies: Strategy[] = [
  {
    id: 1,
    name: '首页个性化召回',
    type: 'hybrid',
    scene: '首页信息流',
    priority: 90,
    mixRatio: 60,
    params: { recallSize: 200, threshold: 0.72, timeDecay: 0.85 },
    weight: {
      items: [
        { key: 'relevance', label: '内容相关性', weight: 40 },
        { key: 'preference', label: '用户偏好', weight: 30 },
        { key: 'freshness', label: '新鲜度', weight: 15 },
        { key: 'popularity', label: '热度', weight: 10 },
        { key: 'quality', label: '质量分', weight: 5 },
        { key: 'diversity', label: '多样性', weight: 0 },
      ],
    },
    status: 'enabled',
    currentVersion: 'v3',
    grayStatus: 'full',
    lastEffectiveTime: '2026-11-20 14:30:00',
    modifier: 'admin',
    updateTime: '2026-11-20 14:30:00',
  },
  {
    id: 2,
    name: '协同过滤-行为相似',
    type: 'collaborative',
    scene: '首页信息流',
    priority: 80,
    mixRatio: 20,
    params: { neighborCount: 50, minCoPlay: 3, topK: 100 },
    weight: {
      items: [
        { key: 'relevance', label: '内容相关性', weight: 25 },
        { key: 'preference', label: '用户偏好', weight: 45 },
        { key: 'freshness', label: '新鲜度', weight: 10 },
        { key: 'popularity', label: '热度', weight: 10 },
        { key: 'quality', label: '质量分', weight: 10 },
        { key: 'diversity', label: '多样性', weight: 0 },
      ],
    },
    status: 'enabled',
    currentVersion: 'v2',
    grayStatus: 'graying',
    lastEffectiveTime: '2026-11-28 10:00:00',
    modifier: 'admin',
    updateTime: '2026-11-28 10:00:00',
  },
  {
    id: 3,
    name: '内容标签推荐',
    type: 'content',
    scene: '播放页相关推荐',
    priority: 70,
    mixRatio: 40,
    params: { tagMatchMin: 2, categoryWeight: 1.5 },
    weight: {
      items: [
        { key: 'relevance', label: '内容相关性', weight: 50 },
        { key: 'preference', label: '用户偏好', weight: 20 },
        { key: 'freshness', label: '新鲜度', weight: 10 },
        { key: 'popularity', label: '热度', weight: 5 },
        { key: 'quality', label: '质量分', weight: 15 },
        { key: 'diversity', label: '多样性', weight: 0 },
      ],
    },
    status: 'enabled',
    currentVersion: 'v4',
    grayStatus: 'none',
    lastEffectiveTime: '2026-11-05 09:00:00',
    modifier: 'editor',
    updateTime: '2026-11-05 09:00:00',
  },
  {
    id: 4,
    name: '热门歌曲兜底',
    type: 'popular',
    scene: '首页信息流',
    priority: 30,
    mixRatio: 15,
    params: { windowDays: 7, topN: 50 },
    weight: {
      items: [
        { key: 'relevance', label: '内容相关性', weight: 5 },
        { key: 'preference', label: '用户偏好', weight: 5 },
        { key: 'freshness', label: '新鲜度', weight: 20 },
        { key: 'popularity', label: '热度', weight: 60 },
        { key: 'quality', label: '质量分', weight: 10 },
        { key: 'diversity', label: '多样性', weight: 0 },
      ],
    },
    status: 'enabled',
    currentVersion: 'v1',
    grayStatus: 'none',
    lastEffectiveTime: '2026-10-12 08:00:00',
    modifier: 'admin',
    updateTime: '2026-10-12 08:00:00',
  },
  {
    id: 5,
    name: '搜索页热词推荐',
    type: 'rule',
    scene: '搜索页推荐',
    priority: 60,
    mixRatio: 30,
    params: { hotKeywordCount: 10, refreshMinutes: 30 },
    weight: {
      items: [
        { key: 'relevance', label: '内容相关性', weight: 30 },
        { key: 'preference', label: '用户偏好', weight: 10 },
        { key: 'freshness', label: '新鲜度', weight: 20 },
        { key: 'popularity', label: '热度', weight: 40 },
        { key: 'quality', label: '质量分', weight: 0 },
        { key: 'diversity', label: '多样性', weight: 0 },
      ],
    },
    status: 'disabled',
    currentVersion: 'v2',
    grayStatus: 'none',
    lastEffectiveTime: '2026-09-18 16:00:00',
    modifier: 'editor',
    updateTime: '2026-09-18 16:00:00',
  },
  {
    id: 6,
    name: '歌单场景协同推荐',
    type: 'collaborative',
    scene: '歌单详情页推荐',
    priority: 65,
    mixRatio: 35,
    params: { neighborCount: 30, topK: 60 },
    weight: {
      items: [
        { key: 'relevance', label: '内容相关性', weight: 0 },
        { key: 'preference', label: '用户偏好', weight: 0 },
        { key: 'freshness', label: '新鲜度', weight: 0 },
        { key: 'popularity', label: '热度', weight: 0 },
        { key: 'quality', label: '质量分', weight: 0 },
        { key: 'diversity', label: '多样性', weight: 0 },
      ],
    },
    status: 'draft',
    currentVersion: null,
    grayStatus: 'none',
    lastEffectiveTime: null,
    modifier: 'admin',
    updateTime: '2026-11-30 11:20:00',
  },
  {
    id: 7,
    name: '新歌探索加权',
    type: 'content',
    scene: '首页信息流',
    priority: 50,
    mixRatio: 5,
    params: { publishDaysMax: 30, boostFactor: 1.8 },
    weight: {
      items: [
        { key: 'relevance', label: '内容相关性', weight: 20 },
        { key: 'preference', label: '用户偏好', weight: 15 },
        { key: 'freshness', label: '新鲜度', weight: 40 },
        { key: 'popularity', label: '热度', weight: 5 },
        { key: 'quality', label: '质量分', weight: 20 },
        { key: 'diversity', label: '多样性', weight: 0 },
      ],
    },
    status: 'enabled',
    currentVersion: 'v2',
    grayStatus: 'paused',
    lastEffectiveTime: '2026-11-25 15:00:00',
    modifier: 'admin',
    updateTime: '2026-11-26 09:40:00',
  },
  {
    id: 8,
    name: '搜索语义召回（实验）',
    type: 'hybrid',
    scene: '搜索页推荐',
    priority: 55,
    mixRatio: 10,
    params: { vectorDim: 128, topK: 80, semanticWeight: 0.6 },
    weight: {
      items: [
        { key: 'relevance', label: '内容相关性', weight: 35 },
        { key: 'preference', label: '用户偏好', weight: 25 },
        { key: 'freshness', label: '新鲜度', weight: 10 },
        { key: 'popularity', label: '热度', weight: 10 },
        { key: 'quality', label: '质量分', weight: 15 },
        { key: 'diversity', label: '多样性', weight: 5 },
      ],
    },
    status: 'draft',
    currentVersion: null,
    grayStatus: 'none',
    lastEffectiveTime: null,
    modifier: 'editor',
    updateTime: '2026-12-01 10:15:00',
  },
]

// ---------- 策略版本 ----------

function snapshotOf(strategy: Strategy): StrategyVersion['snapshot'] {
  return {
    params: { ...strategy.params },
    weight: { items: strategy.weight.items.map((item) => ({ ...item })) },
    mixRatio: strategy.mixRatio,
    priority: strategy.priority,
  }
}

function summaryOf(snapshot: StrategyVersion['snapshot']): string {
  const params = Object.entries(snapshot.params)
    .map(([key, value]) => `${key}=${value}`)
    .join('; ')
  return `${params}; mixRatio=${snapshot.mixRatio}`
}

export function buildVersion(
  id: number,
  strategy: Strategy,
  versionNo: string,
  status: StrategyVersion['status'],
  createTime: string,
  effectiveTime: string | null,
  modifier: string,
  snapshot?: StrategyVersion['snapshot'],
): StrategyVersion {
  const snap = snapshot ?? snapshotOf(strategy)
  return {
    id,
    strategyId: strategy.id,
    strategyName: strategy.name,
    versionNo,
    paramSummary: summaryOf(snap),
    snapshot: snap,
    modifier,
    createTime,
    effectiveTime,
    status,
  }
}

export const strategyVersions: StrategyVersion[] = [
  buildVersion(
    101,
    strategies[0]!,
    'v1',
    'archived',
    '2026-09-01 10:00:00',
    '2026-09-01 10:05:00',
    'admin',
  ),
  buildVersion(
    102,
    strategies[0]!,
    'v2',
    'archived',
    '2026-10-15 09:30:00',
    '2026-10-15 09:35:00',
    'admin',
    {
      params: { recallSize: 150, threshold: 0.68, timeDecay: 0.9 },
      weight: { items: strategies[0]!.weight.items.map((item) => ({ ...item })) },
      mixRatio: 50,
      priority: 85,
    },
  ),
  buildVersion(
    103,
    strategies[0]!,
    'v3',
    'current',
    '2026-11-20 14:25:00',
    '2026-11-20 14:30:00',
    'admin',
  ),
  buildVersion(104, strategies[0]!, 'v4', 'draft', '2026-11-29 16:00:00', null, 'editor', {
    params: { recallSize: 250, threshold: 0.75, timeDecay: 0.8 },
    weight: { items: strategies[0]!.weight.items.map((item) => ({ ...item })) },
    mixRatio: 65,
    priority: 90,
  }),
  buildVersion(
    105,
    strategies[1]!,
    'v1',
    'archived',
    '2026-10-08 11:00:00',
    '2026-10-08 11:05:00',
    'admin',
  ),
  buildVersion(
    106,
    strategies[1]!,
    'v2',
    'current',
    '2026-11-28 09:50:00',
    '2026-11-28 10:00:00',
    'admin',
  ),
  buildVersion(
    107,
    strategies[2]!,
    'v3',
    'archived',
    '2026-10-20 15:00:00',
    '2026-10-20 15:10:00',
    'editor',
  ),
  buildVersion(
    108,
    strategies[2]!,
    'v4',
    'current',
    '2026-11-05 08:55:00',
    '2026-11-05 09:00:00',
    'editor',
  ),
  buildVersion(
    109,
    strategies[3]!,
    'v1',
    'current',
    '2026-10-12 07:50:00',
    '2026-10-12 08:00:00',
    'admin',
  ),
  buildVersion(
    110,
    strategies[4]!,
    'v1',
    'archived',
    '2026-08-02 09:00:00',
    '2026-08-02 09:10:00',
    'admin',
  ),
  buildVersion(
    111,
    strategies[4]!,
    'v2',
    'current',
    '2026-09-18 15:50:00',
    '2026-09-18 16:00:00',
    'editor',
  ),
  buildVersion(
    112,
    strategies[6]!,
    'v1',
    'archived',
    '2026-11-10 10:00:00',
    '2026-11-10 10:05:00',
    'admin',
    {
      params: { publishDaysMax: 14, boostFactor: 1.5 },
      weight: { items: strategies[6]!.weight.items.map((item) => ({ ...item })) },
      mixRatio: 5,
      priority: 50,
    },
  ),
  buildVersion(
    113,
    strategies[6]!,
    'v2',
    'current',
    '2026-11-25 14:50:00',
    '2026-11-25 15:00:00',
    'admin',
  ),
]

// ---------- 运营位 ----------

export const operationSlots: OperationSlot[] = [
  {
    id: 201,
    position: '首页 Banner',
    contentType: 'banner',
    contentId: 37001,
    contentTitle: '《城市漫游指南》新专辑首发',
    startTime: '2026-11-28 00:00:00',
    endTime: '2026-12-15 23:59:59',
    order: 1,
    enabled: true,
    operator: 'editor',
    updateTime: '2026-11-27 14:00:00',
  },
  {
    id: 202,
    position: '首页 Banner',
    contentType: 'playlist',
    contentId: 5102,
    contentTitle: '冬日暖心歌单',
    startTime: '2026-12-01 00:00:00',
    endTime: '2026-12-10 23:59:59',
    order: 2,
    enabled: true,
    operator: 'editor',
    updateTime: '2026-11-30 09:30:00',
  },
  {
    id: 203,
    position: '首页弹窗',
    contentType: 'album',
    contentId: 5001,
    contentTitle: '城市漫游指南',
    startTime: '2026-12-05 00:00:00',
    endTime: '2026-12-12 23:59:59',
    order: 1,
    enabled: false,
    operator: 'admin',
    updateTime: '2026-11-28 10:00:00',
  },
  {
    id: 204,
    position: '播放页底部',
    contentType: 'song',
    contentId: 3001,
    contentTitle: '晚风信笺',
    startTime: '2026-11-15 00:00:00',
    endTime: '2026-11-30 23:59:59',
    order: 1,
    enabled: true,
    operator: 'editor',
    updateTime: '2026-11-14 16:20:00',
  },
  {
    id: 205,
    position: '播放页底部',
    contentType: 'song',
    contentId: 3042,
    contentTitle: '南方站台',
    startTime: '2026-12-01 00:00:00',
    endTime: '2026-12-20 23:59:59',
    order: 1,
    enabled: true,
    operator: 'editor',
    updateTime: '2026-11-30 18:00:00',
  },
  {
    id: 206,
    position: '歌单页顶部',
    contentType: 'playlist',
    contentId: 5108,
    contentTitle: '通勤提神必听',
    startTime: '2026-11-20 00:00:00',
    endTime: '2026-12-31 23:59:59',
    order: 1,
    enabled: true,
    operator: 'admin',
    updateTime: '2026-11-19 11:00:00',
  },
  {
    id: 207,
    position: '首页 Banner',
    contentType: 'banner',
    contentId: 37002,
    contentTitle: '年度听歌报告预告',
    startTime: '2026-12-10 00:00:00',
    endTime: '2026-12-18 23:59:59',
    order: 3,
    enabled: false,
    operator: 'editor',
    updateTime: '2026-11-25 15:30:00',
  },
  {
    id: 208,
    position: '歌单页顶部',
    contentType: 'album',
    contentId: 5008,
    contentTitle: '午夜电台',
    startTime: '2026-11-01 00:00:00',
    endTime: '2026-11-10 23:59:59',
    order: 2,
    enabled: false,
    operator: 'admin',
    updateTime: '2026-10-31 09:00:00',
  },
]

// ---------- 推荐结果 ----------

const CONTENT_POOL: Array<{
  contentId: number
  contentTitle: string
  contentType: OperationSlot['contentType']
}> = [
  { contentId: 3001, contentTitle: '晚风信笺', contentType: 'song' },
  { contentId: 3005, contentTitle: '北方，南方', contentType: 'song' },
  { contentId: 3042, contentTitle: '南方站台', contentType: 'song' },
  { contentId: 3077, contentTitle: '雨季不再来', contentType: 'song' },
  { contentId: 5001, contentTitle: '城市漫游指南', contentType: 'album' },
  { contentId: 5008, contentTitle: '午夜电台', contentType: 'album' },
  { contentId: 5102, contentTitle: '冬日暖心歌单', contentType: 'playlist' },
  { contentId: 5108, contentTitle: '通勤提神必听', contentType: 'playlist' },
]

export const recommendResults: RecommendResult[] = Array.from({ length: 60 }, (_, index) => {
  const content = CONTENT_POOL[index % CONTENT_POOL.length]!
  const sceneIndex = index % 4
  const sourceIndex = index % 10
  const source: RecommendResult['source'] =
    sourceIndex < 6
      ? 'strategy'
      : sourceIndex < 8
        ? 'slot'
        : sourceIndex === 8
          ? 'cold-start'
          : 'hot'
  return {
    id: 40001 + index,
    userId: 10001 + (index % 20) * 7,
    scene: ['首页信息流', '播放页相关推荐', '搜索页推荐', '歌单详情页推荐'][sceneIndex]!,
    ...content,
    position: (index % 10) + 1,
    source,
    score: Number((3.2 + ((index * 37) % 47) / 10).toFixed(2)),
    exposeTime: `2026-12-0${(index % 2) + 1} ${String(8 + (index % 14)).padStart(2, '0')}:${String(
      (index * 7) % 60,
    ).padStart(2, '0')}:00`,
    clicked: index % 3 !== 0,
  }
})

// ---------- A/B 实验 ----------

export const experiments: ABExperiment[] = [
  {
    id: 301,
    name: '语义召回 vs 标签召回',
    strategyId: 8,
    strategyName: '搜索语义召回（实验）',
    status: 'running',
    groups: [
      { name: '实验组-语义召回', type: 'experiment', ratio: 50 },
      { name: '对照组-标签召回', type: 'control', ratio: 50 },
    ],
    startTime: '2026-11-25 00:00:00',
    endTime: '2026-12-15 23:59:59',
    coreMetric: 'ctr',
    results: null,
    pValue: null,
    modifier: 'admin',
  },
  {
    id: 302,
    name: '新歌探索比例 5% vs 10%',
    strategyId: 7,
    strategyName: '新歌探索加权',
    status: 'finished',
    groups: [
      { name: '实验组-10%探索', type: 'experiment', ratio: 50 },
      { name: '对照组-5%探索', type: 'control', ratio: 50 },
    ],
    startTime: '2026-11-05 00:00:00',
    endTime: '2026-11-22 23:59:59',
    coreMetric: 'favorite',
    results: [
      {
        groupName: '实验组-10%探索',
        groupType: 'experiment',
        exposure: 51200,
        ctr: 8.4,
        playCompleteRate: 62.1,
        favoriteRate: 4.6,
        uplift: 12.2,
      },
      {
        groupName: '对照组-5%探索',
        groupType: 'control',
        exposure: 50800,
        ctr: 7.9,
        playCompleteRate: 61.5,
        favoriteRate: 4.1,
        uplift: null,
      },
    ],
    pValue: 0.032,
    modifier: 'admin',
  },
  {
    id: 303,
    name: '播放页推荐多样性实验',
    strategyId: 3,
    strategyName: '内容标签推荐',
    status: 'paused',
    groups: [
      { name: '实验组-多样性加权', type: 'experiment', ratio: 30 },
      { name: '对照组-原始排序', type: 'control', ratio: 70 },
    ],
    startTime: '2026-11-18 00:00:00',
    endTime: '2026-12-10 23:59:59',
    coreMetric: 'playComplete',
    results: null,
    pValue: null,
    modifier: 'editor',
  },
  {
    id: 304,
    name: '歌单页协同召回阈值实验',
    strategyId: 6,
    strategyName: '歌单场景协同推荐',
    status: 'draft',
    groups: [
      { name: '实验组-阈值0.6', type: 'experiment', ratio: 50 },
      { name: '对照组-阈值0.7', type: 'control', ratio: 50 },
    ],
    startTime: '2026-12-10 00:00:00',
    endTime: '2026-12-24 23:59:59',
    coreMetric: 'retention',
    results: null,
    pValue: null,
    modifier: 'admin',
  },
  {
    id: 305,
    name: '热门兜底窗口期实验',
    strategyId: 4,
    strategyName: '热门歌曲兜底',
    status: 'finished',
    groups: [
      { name: '实验组-3天窗口', type: 'experiment', ratio: 50 },
      { name: '对照组-7天窗口', type: 'control', ratio: 50 },
    ],
    startTime: '2026-10-20 00:00:00',
    endTime: '2026-11-03 23:59:59',
    coreMetric: 'ctr',
    results: [
      {
        groupName: '实验组-3天窗口',
        groupType: 'experiment',
        exposure: 88400,
        ctr: 9.1,
        playCompleteRate: 58.3,
        favoriteRate: 3.8,
        uplift: -2.1,
      },
      {
        groupName: '对照组-7天窗口',
        groupType: 'control',
        exposure: 88100,
        ctr: 9.3,
        playCompleteRate: 59.0,
        favoriteRate: 4.0,
        uplift: null,
      },
    ],
    pValue: 0.41,
    modifier: 'admin',
  },
]

// ---------- 黑白名单 ----------

export const blackWhiteItems: BlackWhiteItem[] = [
  {
    id: 601,
    type: 'black',
    objectType: 'content',
    objectValue: '3077',
    scope: '*',
    expireTime: '2026-12-31 23:59:59',
    operator: 'admin',
    createTime: '2026-11-10 09:00:00',
  },
  {
    id: 602,
    type: 'black',
    objectType: 'user',
    objectValue: '10142',
    scope: '*',
    expireTime: null,
    operator: 'admin',
    createTime: '2026-10-05 14:00:00',
  },
  {
    id: 603,
    type: 'black',
    objectType: 'tag',
    objectValue: '电音',
    scope: '首页信息流',
    expireTime: '2026-12-15 23:59:59',
    operator: 'editor',
    createTime: '2026-11-20 10:30:00',
  },
  {
    id: 604,
    type: 'white',
    objectType: 'content',
    objectValue: '5001',
    scope: '首页信息流',
    expireTime: '2026-12-15 23:59:59',
    operator: 'editor',
    createTime: '2026-11-27 16:00:00',
  },
  {
    id: 605,
    type: 'white',
    objectType: 'category',
    objectValue: '流行',
    scope: '歌单详情页推荐',
    expireTime: null,
    operator: 'admin',
    createTime: '2026-09-12 11:00:00',
  },
  {
    id: 606,
    type: 'white',
    objectType: 'user',
    objectValue: '10001',
    scope: '首页信息流',
    expireTime: '2026-12-08 23:59:59',
    operator: 'editor',
    createTime: '2026-11-30 09:00:00',
  },
  {
    id: 607,
    type: 'black',
    objectType: 'category',
    objectValue: '摇篮曲',
    scope: '播放页相关推荐',
    expireTime: null,
    operator: 'admin',
    createTime: '2026-08-22 15:00:00',
  },
]

// ---------- 冷启动配置 ----------

export const coldStartConfig: ColdStartConfig = {
  newUser: {
    defaultStrategyId: 4,
    exploreRatio: 20,
    interestGuide: '首次启动引导用户选择 3 个偏好分类，未完成引导的用户走默认策略',
  },
  newSong: {
    initialExposure: '首发池保底 500 次曝光，按质量分加权分配',
    exploreRatio: 10,
    cycleDays: 14,
  },
  sceneConfigs: [
    { scene: '首页信息流', strategyId: 7, priority: 90 },
    { scene: '播放页相关推荐', strategyId: 3, priority: 60 },
    { scene: '搜索页推荐', strategyId: 4, priority: 50 },
  ],
}

// ---------- 操作记录 ----------

export const operationRecords: OperationRecord[] = [
  {
    id: 701,
    module: '推荐管理',
    target: '首页个性化召回 v3',
    action: '发布版本',
    operator: 'admin',
    time: '2026-11-20 14:30:00',
    detail: '版本 v3 发布生效：recallSize 150→200，threshold 0.68→0.72',
  },
  {
    id: 702,
    module: '推荐管理',
    target: '协同过滤-行为相似 v2',
    action: '灰度发布',
    operator: 'admin',
    time: '2026-11-28 10:00:00',
    detail: '按比例 30% 灰度，预估覆盖用户 4,200',
  },
  {
    id: 703,
    module: '推荐管理',
    target: '新歌探索加权 v2',
    action: '灰度暂停',
    operator: 'admin',
    time: '2026-11-26 09:40:00',
    detail: '灰度期负反馈率上升 0.8pt，暂停放量',
  },
  {
    id: 704,
    module: '推荐管理',
    target: '《城市漫游指南》加入白名单',
    action: '名单变更',
    operator: 'editor',
    time: '2026-11-27 16:00:00',
    detail: '白名单新增内容 5001，生效范围：首页信息流',
  },
  {
    id: 705,
    module: '推荐管理',
    target: '新歌探索比例 5% vs 10%',
    action: '实验结束',
    operator: 'admin',
    time: '2026-11-22 23:59:00',
    detail: '实验结束，实验组收藏率 +12.2%，p=0.032 显著',
  },
  {
    id: 706,
    module: '推荐管理',
    target: '热门歌曲兜底 v1',
    action: '回滚',
    operator: 'admin',
    time: '2026-10-12 08:05:00',
    detail: '从 v2 回滚到 v1，原因：窗口期参数配置错误',
  },
]

/** 追加操作记录（handlers 中敏感操作统一调用） */
export function addRecommendOperationLog(
  target: string,
  action: string,
  detail: string,
  operator: string,
): void {
  const now = new Date()
  const pad = (n: number): string => String(n).padStart(2, '0')
  operationRecords.unshift({
    id: nextOpLogId(),
    module: '推荐管理',
    target,
    action,
    operator,
    time: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(
      now.getMinutes(),
    )}:${pad(now.getSeconds())}`,
    detail,
  })
}

function nextOpLogId(): number {
  return Math.max(0, ...operationRecords.map((item) => item.id)) + 1
}

/** 通用自增 id 工具 */
export function nextIdOf(list: Array<{ id: number }>): number {
  return Math.max(0, ...list.map((item) => item.id)) + 1
}
