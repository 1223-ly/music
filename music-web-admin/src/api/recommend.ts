/**
 * 推荐管理接口层（HyRequest.requestP 风格，与业务模块一致）
 *
 * 权限约定：
 * - recommend:view 查询类接口
 * - recommend:operate 策略/运营位/黑白名单/冷启动写操作
 * - recommend:publish 发布/灰度/回滚/实验操作（敏感，前端二次确认）
 * - recommend:export 推荐结果与评估报告导出
 *
 * 说明：requestP 默认 POST；GET/DELETE 的 data 自动转 query 参数。
 * 响应统一 { code, message, data }，拦截器已解包，函数直接返回 data。
 * 分页结构：{ list, total, page, pageSize }（本模块用 page/pageSize）。
 */
import { HyRequest } from '@/api/business/http'
import request from '@/api/request'
import type {
  ABExperiment,
  BlackWhiteItem,
  BWConflict,
  ColdStartConfig,
  EffectCompareRow,
  EffectOverview,
  EffectTrendPoint,
  GrayReleaseResult,
  OperationRecord,
  OperationSlot,
  RecommendPageResult,
  RecommendReason,
  RecommendResult,
  RollbackResult,
  Strategy,
  StrategyVersion,
  VersionDiff,
  WeightConfig,
} from '@/views/recommend/types'

// ---------- 1. 策略管理 ----------

/** 分页查询策略列表（recommend:view） */
export function getStrategies(dataArr?: any): Promise<RecommendPageResult<Strategy>> {
  return HyRequest.requestP({
    url: 'recommend/strategies',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

/** 查询策略详情（recommend:view） */
export function getStrategyDetail(dataArr?: any): Promise<Strategy> {
  return HyRequest.requestP({
    url: `recommend/strategies/${dataArr?.id}`,
    method: 'GET',
    silent: true,
  })
}

/** 新建策略（草稿态，recommend:operate）。返回新建后的完整策略 */
export function createStrategy(dataArr: any): Promise<Strategy> {
  return HyRequest.requestP({ url: 'recommend/strategies', data: dataArr })
}

/** 修改策略基础信息/参数（recommend:operate）。修改后需重新发布版本才生效 */
export function updateStrategy(dataArr: any): Promise<Strategy> {
  return HyRequest.requestP({
    url: `recommend/strategies/${dataArr.id}`,
    method: 'PUT',
    data: dataArr,
  })
}

/** 启用策略（recommend:publish）。启用前校验权重配置，异常返回 400 */
export function enableStrategy(dataArr: any): Promise<null> {
  return HyRequest.requestP({ url: `recommend/strategies/${dataArr.id}/enable` })
}

/** 停用策略（recommend:publish）。灰度中的策略需先终止灰度 */
export function disableStrategy(dataArr: any): Promise<null> {
  return HyRequest.requestP({ url: `recommend/strategies/${dataArr.id}/disable` })
}

/** 删除策略（recommend:operate）。灰度中/已启用的策略删除返回 400 */
export function removeStrategy(dataArr: any): Promise<null> {
  return HyRequest.requestP({ url: `recommend/strategies/${dataArr.id}`, method: 'DELETE' })
}

// ---------- 权重配置 ----------

/** 查询策略权重配置（recommend:view） */
export function getWeights(dataArr: any): Promise<WeightConfig> {
  return HyRequest.requestP({
    url: `recommend/strategies/${dataArr.id}/weights`,
    method: 'GET',
    silent: true,
  })
}

/** 保存权重配置（recommend:operate）。仅草稿/停用策略可保存；总和超限返回 400 */
export function saveWeights(dataArr: any): Promise<WeightConfig> {
  return HyRequest.requestP({
    url: `recommend/strategies/${dataArr.id}/weights`,
    method: 'PUT',
    data: dataArr,
  })
}

// ---------- 2. 运营位管理 ----------

/** 分页查询运营位列表（recommend:view） */
export function getOperationSlots(dataArr?: any): Promise<RecommendPageResult<OperationSlot>> {
  return HyRequest.requestP({ url: 'recommend/slots', method: 'GET', data: dataArr, silent: true })
}

/**
 * 保存运营位（新建/编辑二合一，recommend:operate）。
 * 同位置排期与已有启用中的运营位重叠时返回 409（排期冲突）。
 */
export function saveOperationSlot(dataArr: any): Promise<OperationSlot> {
  return dataArr.id
    ? HyRequest.requestP({ url: `recommend/slots/${dataArr.id}`, method: 'PUT', data: dataArr })
    : HyRequest.requestP({ url: 'recommend/slots', data: dataArr })
}

/** 删除运营位（recommend:operate） */
export function removeOperationSlot(dataArr: any): Promise<null> {
  return HyRequest.requestP({ url: `recommend/slots/${dataArr.id}`, method: 'DELETE' })
}

// ---------- 3. 推荐结果 ----------

/** 分页查询推荐结果（曝光流水，recommend:view） */
export function getRecommendResults(dataArr?: any): Promise<RecommendPageResult<RecommendResult>> {
  return HyRequest.requestP({
    url: 'recommend/results',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

/** 查询推荐原因追踪（recommend:view） */
export function getRecommendReason(dataArr: any): Promise<RecommendReason> {
  return HyRequest.requestP({
    url: `recommend/results/${dataArr.id}/reason`,
    method: 'GET',
    silent: true,
  })
}

/**
 * 导出推荐结果（recommend:export），返回 Blob 文件流。
 * 导出范围 = 当前筛选条件（不含分页）。
 */
export function exportRecommendResults(dataArr?: any): Promise<Blob> {
  return request.download('recommend/results/export', dataArr)
}

// ---------- 4. 版本与发布 ----------

/** 查询策略版本列表（recommend:view），按创建时间倒序 */
export function getVersions(dataArr: any): Promise<StrategyVersion[]> {
  return HyRequest.requestP({
    url: `recommend/strategies/${dataArr.strategyId}/versions`,
    method: 'GET',
    silent: true,
  })
}

/** 对比两个版本的参数差异（recommend:view）。fromId 为旧版本，toId 为新版本 */
export function compareVersions(dataArr: any): Promise<VersionDiff[]> {
  return HyRequest.requestP({
    url: 'recommend/versions/compare',
    method: 'GET',
    data: { fromId: dataArr.fromId, toId: dataArr.toId },
    silent: true,
  })
}

/**
 * 发布策略版本（recommend:publish）。
 * 将草稿版本发布生效：旧 current 归档，新版本变 current，策略恢复启用链路。
 * 权重异常（全 0/总和超限）返回 400，禁止发布。
 */
export function publishVersion(dataArr: any): Promise<StrategyVersion> {
  return HyRequest.requestP({ url: `recommend/versions/${dataArr.id}/publish` })
}

/** 复制历史版本为草稿（recommend:operate），返回新草稿版本 */
export function copyVersion(dataArr: any): Promise<StrategyVersion> {
  return HyRequest.requestP({ url: `recommend/versions/${dataArr.id}/copy` })
}

/** 回滚到历史版本（recommend:publish）。body 携带回滚原因（审计）；返回新版本号 */
export function rollbackVersion(dataArr: any): Promise<RollbackResult> {
  return HyRequest.requestP({
    url: `recommend/versions/${dataArr.id}/rollback`,
    data: { reason: dataArr.reason },
  })
}

/** 灰度发布（recommend:publish）。返回灰度用户数预估与灰度效果指标 */
export function grayRelease(dataArr: any): Promise<GrayReleaseResult> {
  return HyRequest.requestP({
    url: `recommend/strategies/${dataArr.strategyId}/gray-release`,
    data: dataArr,
  })
}

/** 灰度操作（recommend:publish）：扩大 / 暂停 / 终止 / 全量发布 */
export function grayAction(
  dataArr: any,
): Promise<{ grayStatus: string; ratio?: number; estimatedUsers?: number }> {
  return HyRequest.requestP({
    url: `recommend/strategies/${dataArr.strategyId}/gray-action`,
    data: dataArr,
  })
}

// ---------- 5. A/B 实验 ----------

/** 查询实验列表（recommend:view） */
export function getExperiments(dataArr?: any): Promise<ABExperiment[]> {
  return HyRequest.requestP({
    url: 'recommend/experiments',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

/** 新建实验（recommend:publish）。流量占比合计须为 100，否则返回 400 */
export function createExperiment(dataArr: any): Promise<ABExperiment> {
  return HyRequest.requestP({ url: 'recommend/experiments', data: dataArr })
}

/** 暂停实验（recommend:publish） */
export function pauseExperiment(dataArr: any): Promise<ABExperiment> {
  return HyRequest.requestP({ url: `recommend/experiments/${dataArr.id}/pause` })
}

/** 结束实验（recommend:publish）。结束后由后端计算各组结果与提升 */
export function finishExperiment(dataArr: any): Promise<ABExperiment> {
  return HyRequest.requestP({ url: `recommend/experiments/${dataArr.id}/finish` })
}

/** 采纳优胜（recommend:publish）。将优胜组配置写回策略并生成新版本 */
export function adoptExperiment(dataArr: any): Promise<StrategyVersion> {
  return HyRequest.requestP({ url: `recommend/experiments/${dataArr.id}/adopt` })
}

// ---------- 6. 效果评估 ----------

/** 查询效果评估总览（指标卡片，recommend:view） */
export function getEffectMetrics(dataArr?: any): Promise<EffectOverview> {
  return HyRequest.requestP({
    url: 'recommend/effect/metrics',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

/** 查询指标趋势（按天，recommend:view） */
export function getEffectTrend(dataArr?: any): Promise<EffectTrendPoint[]> {
  return HyRequest.requestP({
    url: 'recommend/effect/trend',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

/** 查询策略间效果对比（recommend:view） */
export function getEffectCompare(dataArr?: any): Promise<EffectCompareRow[]> {
  return HyRequest.requestP({
    url: 'recommend/effect/compare',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

/** 导出评估报告（recommend:export），返回 Blob 文件流 */
export function exportReport(dataArr?: any): Promise<Blob> {
  return request.download('recommend/effect/export', dataArr)
}

// ---------- 7. 黑白名单 ----------

/** 查询黑白名单列表（recommend:view） */
export function getBlackWhiteList(dataArr?: any): Promise<BlackWhiteItem[]> {
  return HyRequest.requestP({
    url: 'recommend/black-white',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

/**
 * 保存名单条目（新建/编辑二合一，recommend:operate）。
 * 同对象值同时存在于黑白名单时返回 409（冲突，需先移除另一侧）。
 */
export function saveBlackWhiteItem(dataArr: any): Promise<BlackWhiteItem> {
  return dataArr.id
    ? HyRequest.requestP({
        url: `recommend/black-white/${dataArr.id}`,
        method: 'PUT',
        data: dataArr,
      })
    : HyRequest.requestP({ url: 'recommend/black-white', data: dataArr })
}

/** 删除名单条目（recommend:operate） */
export function removeBlackWhiteItem(dataArr: any): Promise<null> {
  return HyRequest.requestP({ url: `recommend/black-white/${dataArr.id}`, method: 'DELETE' })
}

/** 名单冲突检测（recommend:view）：保存前预检对象值是否已在另一侧名单中 */
export function checkBlackWhiteConflict(dataArr: any): Promise<BWConflict> {
  return HyRequest.requestP({
    url: 'recommend/black-white/conflict',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

// ---------- 8. 冷启动配置 ----------

/** 查询冷启动配置（recommend:view） */
export function getColdStartConfig(): Promise<ColdStartConfig> {
  return HyRequest.requestP({ url: 'recommend/cold-start', method: 'GET', silent: true })
}

/**
 * 保存冷启动配置（recommend:operate）。
 * publish=true 时先校验（探索比例超限返回 400），通过后即时生效并记录审计。
 */
export function saveColdStartConfig(dataArr: any): Promise<ColdStartConfig> {
  return HyRequest.requestP({ url: 'recommend/cold-start/save', data: dataArr })
}

// ---------- 操作记录 ----------

/** 分页查询推荐模块操作记录（recommend:view） */
export function getOperationRecords(dataArr?: any): Promise<RecommendPageResult<OperationRecord>> {
  return HyRequest.requestP({
    url: 'recommend/operation-records',
    method: 'GET',
    data: dataArr,
    silent: true,
  })
}

// ---------- 类型再导出 ----------

export type {
  ABExperimentPayload,
  BlackWhitePayload,
  ColdStartPayload,
  EffectQuery,
  GrayReleasePayload,
  OperationSlotPayload,
  RecommendPageQuery,
  RecommendResultQuery,
  StrategyPayload,
  StrategyQuery,
} from '@/views/recommend/types'
