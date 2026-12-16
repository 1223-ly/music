/**
 * 评论管理 Mock 数据：45 条评论，覆盖待处理/已通过/已驳回/已处理、正常/已隐藏/已删除、
 * 举报（待处理/已处理/已忽略）、敏感词命中（普通/正则/变体三类规则）、用户处罚与申诉。
 *
 * 数据自洽设计：
 * - 未处理举报数 reportCount 由举报明细（pending）实时计算；
 * - 敏感词命中数 sensitiveHitCount 由敏感词表 + 检测引擎实时计算，
 *   敏感词增删改后（handlers 调用 refreshDetection）自动重算；
 * - 队列数量由评论明细按审核状态实时计算；
 * - 处罚记录独立于评论存储，详情按 userId 聚合展示；
 * - 全部处置动作写入操作记录（含处理前后状态），供留痕与检索。
 *
 * 该文件仅被 mock 中间件（mock/handlers.ts）引用——评论是可变数据，
 * 浏览器侧一律通过接口访问，不直接 import 本文件（与歌单模块同理）。
 */
import type {
  AppealRecord,
  AuditRecord,
  AuditStatus,
  Comment,
  CommentStatus,
  OperationRecord,
  PunishRecord,
  ReportRecord,
  RuleDetectionResult,
  SensitiveHit,
  SensitiveWord,
} from './types'
import { musicSongs } from '../music/mock'

const pad = (value: number): string => String(value).padStart(2, '0')

/** 以"今天"为基准偏移 N 天的时间文本（举报 / 处罚 / 排期类数据贴近当前时间） */
function dayOffsetText(days: number, hour = 10, minute = 30): string {
  const d = new Date(Date.now() + days * 86400_000)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(hour)}:${pad(minute)}:00`
}

// ---------- 评论用户 ----------

/** 评论用户（C 端，与用户管理模块的昵称风格一致；registerTime 用于详情展示） */
const USER_NICKNAMES = [
  '晚风曾来', 'Momo酱', '不睡觉的猫', '深海电台', '一颗柠', '山与雾',
  'C酱不想上班', '白日梦蓝', '耳机不离身', '落日收藏家', '宇宙漫游者', '柠檬味的风',
  '夜航西飞', '云边有只猪', '半糖去冰', '小城夏天', '银河漫游队', '融化冰块',
  'CD机少女', '风起于青萍',
]

/** 用户 ID 从 2001 起；注册时间按序号偏移（详情页展示用） */
export const commentUsers: Array<{ id: number; nickname: string; registerTime: string }> =
  USER_NICKNAMES.map((nickname, index) => ({
    id: 2001 + index,
    nickname,
    registerTime: dayOffsetText(-(60 + index * 9), 9 + (index % 12), (index * 7) % 60),
  }))

function userOf(userId: number): { id: number; nickname: string; registerTime: string } {
  return commentUsers.find((item) => item.id === userId) ?? commentUsers[0]!
}

// ---------- 敏感词 ----------

/**
 * 敏感词表：覆盖普通匹配 / 正则 / 变体识别三类规则；
 * 「兼职」一条为停用状态（演示停用词不参与检测）。
 */
export const sensitiveWords: SensitiveWord[] = [
  { id: 9601, word: '加微信', ruleType: 'normal', enabled: true, hitCount: 0, remark: '站外导流高频词', createTime: dayOffsetText(-90) },
  { id: 9602, word: '加VX', ruleType: 'normal', enabled: true, hitCount: 0, remark: '微信变体写法', createTime: dayOffsetText(-90) },
  { id: 9603, word: '低价.*代充', ruleType: 'regex', enabled: true, hitCount: 0, remark: '会员代充广告', createTime: dayOffsetText(-80) },
  { id: 9604, word: '免费.*资源', ruleType: 'regex', enabled: true, hitCount: 0, remark: '盗版资源引流', createTime: dayOffsetText(-80) },
  { id: 9605, word: '刷单', ruleType: 'normal', enabled: true, hitCount: 0, remark: '灰产关键词', createTime: dayOffsetText(-70) },
  { id: 9606, word: '兼职', ruleType: 'normal', enabled: false, hitCount: 0, remark: '误伤率高，已停用', createTime: dayOffsetText(-70) },
  { id: 9607, word: '赌博', ruleType: 'normal', enabled: true, hitCount: 0, remark: '违规内容', createTime: dayOffsetText(-60) },
  { id: 9608, word: 'vx', ruleType: 'variant', enabled: true, hitCount: 0, remark: '忽略分隔符的变体识别（大小写不敏感）', createTime: dayOffsetText(-50) },
  { id: 9609, word: '代购', ruleType: 'normal', enabled: true, hitCount: 0, remark: '站外交易引流', createTime: dayOffsetText(-40) },
]

// ---------- 检测引擎（handlers 与详情接口共用） ----------

/** 变体识别：剥离空白与常见干扰符号后匹配（大小写不敏感） */
function variantIndexOf(content: string, word: string): number {
  const compact = content.toLowerCase().replace(/[\s\-·*_~☆★]/g, '')
  const index = compact.indexOf(word.toLowerCase())
  return index
}

/**
 * 敏感词检测：仅启用中的词参与；normal 取词面首个出现位置，
 * regex / variant 取实际匹配片段。
 */
export function detectSensitive(content: string, words: SensitiveWord[]): SensitiveHit[] {
  const hits: SensitiveHit[] = []
  words
    .filter((word) => word.enabled)
    .forEach((word) => {
      if (word.ruleType === 'regex') {
        const matched = new RegExp(word.word, 'i').exec(content)
        if (matched) {
          hits.push({
            word: word.word,
            ruleType: word.ruleType,
            position: matched.index,
            matched: matched[0] ?? word.word,
          })
        }
        return
      }
      if (word.ruleType === 'variant') {
        const index = variantIndexOf(content, word.word)
        if (index >= 0) {
          hits.push({
            word: word.word,
            ruleType: word.ruleType,
            position: index,
            matched: word.word,
          })
        }
        return
      }
      // normal：区分大小写的词面匹配（中文场景无大小写问题）
      const index = content.indexOf(word.word)
      if (index >= 0) {
        hits.push({
          word: word.word,
          ruleType: word.ruleType,
          position: index,
          matched: word.word,
        })
      }
    })
  // 按出现位置排序，便于阅读
  return hits.sort((a, b) => a.position - b.position)
}

/** 广告特征兜底规则：不受敏感词表控制，作为辅助判断项 */
const AD_PATTERN = /(私我|看全集|现货秒发|网盘|懂的都懂|上头|秒发)/

/**
 * 规则检测：敏感词命中（error）+ 广告特征 / 内容长度 / 重复内容（warning）。
 * 业务规则：检测结果仅作辅助判断，不自动处置内容（见 constants.ts 注释）。
 */
export function buildDetection(comment: Comment): RuleDetectionResult {
  const hits = detectSensitive(comment.content, sensitiveWords)
  const items: RuleDetectionResult['items'] = []

  // 1. 敏感词命中（error 级：命中即提示人工复核）
  items.push({
    key: 'sensitive',
    label: '敏感词命中',
    status: hits.length > 0 ? 'error' : 'pass',
    detail:
      hits.length > 0
        ? `命中 ${hits.length} 个敏感词：${hits.map((hit) => `「${hit.word}」（${hit.ruleType === 'regex' ? '正则' : hit.ruleType === 'variant' ? '变体' : '普通'}，位置 ${hit.position}）`).join('、')}`
        : '未命中任何启用中的敏感词',
  })

  // 2. 广告特征（warning 级兜底：敏感词停用或漏配时辅助识别）
  const adMatched = AD_PATTERN.test(comment.content)
  items.push({
    key: 'ad',
    label: '广告特征',
    status: adMatched ? 'warning' : 'pass',
    detail: adMatched ? '内容包含疑似导流 / 交易话术，建议人工复核' : '未检测到广告特征话术',
  })

  // 3. 内容长度（warning 级：过短内容多为灌水）
  items.push({
    key: 'length',
    label: '内容长度',
    status: comment.content.length < 4 ? 'warning' : 'pass',
    detail:
      comment.content.length < 4
        ? `仅 ${comment.content.length} 字，疑似无意义灌水内容`
        : `共 ${comment.content.length} 字`,
  })

  // 4. 重复内容（warning 级：同一内容跨评论重复出现，疑似营销号）
  const dupCount = comments.filter(
    (item) => item.id !== comment.id && item.content === comment.content,
  ).length
  items.push({
    key: 'duplicate',
    label: '重复内容',
    status: dupCount > 0 ? 'warning' : 'pass',
    detail: dupCount > 0 ? `与另外 ${dupCount} 条评论内容完全相同` : '无完全相同的重复内容',
  })

  const hasError = items.some((item) => item.status === 'error')
  const hasWarning = items.some((item) => item.status === 'warning')
  const status = hasError ? 'error' : hasWarning ? 'warning' : 'pass'
  const summary = hasError
    ? '存在敏感词命中，建议结合上下文人工复核；检测结果仅作辅助判断，不自动处置'
    : hasWarning
      ? '存在辅助规则警告项，检测结果仅作辅助判断'
      : '规则检测通过，未发现明显风险'
  return { status, summary, items, hits, checkedAt: dayOffsetText(0, new Date().getHours(), new Date().getMinutes()) }
}

// ---------- 评论内容种子 ----------

/** 评论内容池（前若干条故意包含敏感词，用于命中演示） */
const CONTENTS = [
  '这首歌的编曲太妙了，副歌的和声层次感拉满，单曲循环中。',
  '前奏一起就起鸡皮疙瘩，主唱的音色太适合这种氛围了。',
  '歌词写得真戳心，每一句都像在说自己。',
  '需要加微信看完整版资源的都别信，支持正版。',
  '副歌转调那里处理得好干净，制作人是懂流行的。',
  '循环第三天了，通勤路上必备。',
  '低价代充VIP看完整无损音质，需要的私我。',
  '鼓组和贝斯的配合太丝滑了，耳机党的福音。',
  '想要免费资源的评论区看一下，我已经整理好了网盘链接。',
  '间奏的萨克斯一出来，整个画面感就来了。',
  '无聊来刷单兼职的不要评论了，这里只聊音乐。',
  '和声进来的那一下太舒服了，编曲很克制。',
  '专辑版和单曲版的混音差别挺大，对比着听很有意思。',
  '加VX领取无损音质，每日更新。',
  '贝斯line才是这首歌的灵魂，低频控制得刚刚好。',
  '加V·X好友免费听无损，懂的都懂。',
  '和另一首同主题的歌比，这首的人声更贴耳。',
  '尾声渐弱的处理很高级，像电影散场的灯光。',
  '赌博网站广告滚出评论区。',
  '这一句的气声唱法绝了，情绪拿捏得死死的。',
  '建议出伴奏版，想自己翻唱。',
  '旋律太洗脑了，睡前都在哼。',
  '鼓点节奏适合跑步，已经加进运动歌单了。',
  '代购专辑周边的看过来，现货秒发。',
  '这首的歌词意象好美，雨夜和车站。',
  '编曲里的合成器音色好复古，City Pop 味十足。',
  '副歌重复了四次有点腻，但整体还是耐听的。',
  '钢琴前奏太温柔了，适合下雨天听。',
  'vocal 的转音处理相当成熟，live 应该更炸。',
  '第一次听觉得一般，第二遍开始上头。',
  '这首和专辑里另一首串起来听是个完整的故事。',
  '推荐给所有失眠的朋友，助眠效果一流。',
  'live 版的即兴段落比录音室版更自由。',
  '歌词押韵做得太工整了，中文说唱的教科书。',
  '这首的 MV 值得一看，视觉和音乐呼应得很好。',
  '循环了一周，越来越喜欢 bridge 那段。',
  '天气冷了，适合窝在被子里听这种慢歌。',
  '和声编排见功力，副歌部分层层递进。',
  '这首歌在现场听是什么体验？有去过的朋友说说吗。',
  '采样那段老歌一出来就泪目了，回忆杀。',
  '节奏卡点很适合剪辑视频，已经收藏。',
  '第一次听到这首歌是在出租车电台，找了好久终于找到了。',
  '低音炮开起来，这段 drop 太爽了。',
  '翻唱了这首，欢迎交流合唱技巧。',
  '歌词最后一句话点题，回味很久。',
]

/** 状态分布（覆盖全部状态组合；索引与评论序号一致） */
const PENDING_SET = new Set([9501, 9504, 9507, 9509, 9511, 9514, 9519, 9524, 9527, 9531])
const REJECTED_SET = new Set([9502, 9506, 9510, 9518, 9522])
const HANDLED_SET = new Set([9503, 9505, 9508, 9512, 9516, 9520, 9526, 9530, 9534, 9538])
const HIDDEN_SET = new Set([9503, 9508, 9512, 9520, 9534])
const DELETED_SET = new Set([9505, 9516, 9526, 9530, 9538])
/** 回复关系：这些评论回复同歌曲内的前一条评论 */
const REPLY_INDICES = new Set([3, 12, 22, 33, 41])

/** 各评论的处理人与处理原因（已处理 / 已驳回的存量记录） */
const HANDLE_META: Record<number, { handler: string; reason: string }> = {
  9503: { handler: 'admin', reason: '内容与歌曲无关，先隐藏观察' },
  9505: { handler: 'admin', reason: '涉及站外交易广告，删除处理' },
  9508: { handler: 'editor', reason: '疑似营销号引流，先隐藏核实' },
  9512: { handler: 'editor', reason: '与歌曲无关的水帖，隐藏处理' },
  9516: { handler: 'admin', reason: '变体规避敏感词检测的引流内容，删除处理' },
  9520: { handler: 'admin', reason: '人身攻击其他用户，隐藏处理' },
  9526: { handler: 'admin', reason: '重复刷屏内容，删除处理' },
  9530: { handler: 'editor', reason: '涉嫌盗版资源分享，删除处理' },
  9534: { handler: 'editor', reason: '与歌曲无关，隐藏处理' },
  9538: { handler: 'admin', reason: '举报核实属实，删除处理' },
}

const REJECT_REASONS: Record<number, string> = {
  9502: '内容含有人身攻击表述，不予通过',
  9506: '纯表情灌水内容，不予通过',
  9510: '与歌曲无关的广告讨论，不予通过',
  9518: '内容引战，不予通过',
  9522: '重复提交相同内容，不予通过',
}

/** 评论用户分布：前几个高频发评，其余分散（含专门的"营销号"用户 2013） */
function userIdOf(index: number): number {
  if ([6, 8, 13, 15, 18, 23].includes(index)) return 2013 // 营销号用户（C酱不想上班）
  return 2001 + ((index * 3) % USER_NICKNAMES.length)
}

// ---------- 评论数据集 ----------

export interface CommentRecord extends Comment {
  auditRecords: AuditRecord[]
}

export const comments: CommentRecord[] = CONTENTS.map((content, index) => {
  const id = 9501 + index
  const userId = userIdOf(index)
  const song = musicSongs[index % musicSongs.length]!
  const auditStatus: AuditStatus = PENDING_SET.has(id)
    ? 'pending'
    : REJECTED_SET.has(id)
      ? 'rejected'
      : HANDLED_SET.has(id)
        ? 'handled'
        : 'approved'
  const commentStatus: CommentStatus = DELETED_SET.has(id)
    ? 'deleted'
    : HIDDEN_SET.has(id)
      ? 'hidden'
      : 'normal'
  const handledMeta = HANDLED_SET.has(id) ? HANDLE_META[id] : undefined
  const createTime = dayOffsetText(-45 + index, 8 + (index % 14), (index * 13) % 60)
  // 注意：?? 与三元不能裸混用（优先级陷阱），处理人 / 处理时间先算成局部量
  const updateTime = handledMeta ? dayOffsetText(-40 + index, 15, 20) : createTime
  const handler = handledMeta?.handler ?? (auditStatus === 'rejected' ? 'editor' : null)
  const handleTime = handledMeta
    ? updateTime
    : auditStatus === 'rejected'
      ? dayOffsetText(-40 + index, 15, 20)
      : null
  return {
    id,
    content,
    userId,
    userNickname: userOf(userId).nickname,
    songId: song.id,
    songName: song.name,
    // 回复关系：指向同歌曲内前一条评论
    parentId: REPLY_INDICES.has(index) && index > 0 ? id - 1 : null,
    floor: index + 1,
    likeCount: (id * 7) % 320,
    commentStatus,
    auditStatus,
    reportCount: 0,
    sensitiveHitCount: 0,
    handler,
    handleTime,
    createTime,
    updateTime,
    auditRecords: [
      {
        id: id * 10 + 1,
        auditor: 'system',
        result: 'submitted',
        reason: '评论提交，进入审核队列（规则检测辅助）',
        time: createTime,
      },
      ...(auditStatus === 'approved'
        ? [{ id: id * 10 + 2, auditor: 'editor', result: 'approved' as const, reason: '人工审核通过', time: dayOffsetText(-42 + index, 10) }]
        : []),
      ...(auditStatus === 'rejected'
        ? [{ id: id * 10 + 2, auditor: 'editor', result: 'rejected' as const, reason: REJECT_REASONS[id] ?? '不符合社区规范', time: dayOffsetText(-42 + index, 10) }]
        : []),
    ],
  }
})

// 楼层修正：按歌曲分组重新编号（保证同一歌曲内楼层从 1 连续递增）
{
  const floorMap = new Map<number, number>()
  comments.forEach((comment) => {
    const next = (floorMap.get(comment.songId) ?? 0) + 1
    floorMap.set(comment.songId, next)
    comment.floor = next
  })
}

// ---------- 操作记录（全局留痕，含处理前后状态） ----------

let opSeq = 99000

/** 追加操作记录（handlers 各处置接口调用） */
export function addOperationLog(
  commentId: number,
  operator: string,
  action: string,
  detail: string,
  reason: string,
  beforeStatus: CommentStatus,
  afterStatus: CommentStatus,
): void {
  operationRecords.unshift({
    id: opSeq++,
    commentId,
    operator,
    action,
    detail,
    reason,
    beforeStatus,
    afterStatus,
    time: dayOffsetText(0, new Date().getHours(), new Date().getMinutes()),
  })
}

/** 存量操作记录：已处理 / 已驳回评论的处置留痕 */
export const operationRecords: OperationRecord[] = []

comments.forEach((comment) => {
  const handledMeta = HANDLE_META[comment.id]
  if (handledMeta && comment.commentStatus !== 'normal') {
    operationRecords.push({
      id: opSeq++,
      commentId: comment.id,
      operator: handledMeta.handler,
      action: comment.commentStatus === 'deleted' ? '删除' : '隐藏',
      detail: `评论 #${comment.id}（${comment.songName} ${comment.floor} 楼）${comment.commentStatus === 'deleted' ? '删除' : '隐藏'}`,
      reason: handledMeta.reason,
      beforeStatus: 'normal',
      afterStatus: comment.commentStatus,
      time: comment.updateTime,
    })
  }
  if (comment.auditStatus === 'rejected') {
    operationRecords.push({
      id: opSeq++,
      commentId: comment.id,
      operator: 'editor',
      action: '审核驳回',
      detail: `评论 #${comment.id} 审核驳回`,
      reason: REJECT_REASONS[comment.id] ?? '不符合社区规范',
      beforeStatus: 'normal',
      afterStatus: 'normal',
      time: comment.handleTime ?? comment.createTime,
    })
  }
})

// ---------- 举报记录 ----------

const REPORT_SEEDS: Array<{
  commentId: number
  reporter: string
  reasonCode: string
  reasonText: string
  daysAgo: number
  status: ReportRecord['status']
  handleResult?: ReportRecord['handleResult']
  handleComment?: string
}> = [
  { commentId: 9504, reporter: '山与雾', reasonCode: 'spam', reasonText: '评论里夹带导流话术', daysAgo: 2, status: 'pending' },
  { commentId: 9507, reporter: '一颗柠', reasonCode: 'spam', reasonText: '低价代充广告', daysAgo: 3, status: 'pending' },
  { commentId: 9507, reporter: 'Momo酱', reasonCode: 'irrelevant', reasonText: '与歌曲完全无关', daysAgo: 2, status: 'pending' },
  { commentId: 9511, reporter: '深海电台', reasonCode: 'spam', reasonText: '刷单兼职广告', daysAgo: 1, status: 'pending' },
  { commentId: 9519, reporter: '白日梦蓝', reasonCode: 'other', reasonText: '评论提及赌博网站，内容不适', daysAgo: 2, status: 'pending' },
  { commentId: 9524, reporter: '耳机不离身', reasonCode: 'spam', reasonText: '代购广告', daysAgo: 3, status: 'pending' },
  { commentId: 9524, reporter: '落日收藏家', reasonCode: 'infringement', reasonText: '疑似卖盗版周边', daysAgo: 1, status: 'pending' },
  { commentId: 9502, reporter: '柠檬味的风', reasonCode: 'abuse', reasonText: '攻击其他评论用户', daysAgo: 2, status: 'pending' },
  { commentId: 9503, reporter: '夜航西飞', reasonCode: 'irrelevant', reasonText: '水帖', daysAgo: 8, status: 'handled', handleResult: 'hide', handleComment: '已隐藏，观察后续' },
  { commentId: 9516, reporter: '云边有只猪', reasonCode: 'spam', reasonText: '变体引流，规避审核', daysAgo: 6, status: 'handled', handleResult: 'delete', handleComment: '变体规避检测，删除并对用户处罚' },
  { commentId: 9501, reporter: '半糖去冰', reasonCode: 'other', reasonText: '不喜欢这首歌的风格', daysAgo: 10, status: 'ignored', handleComment: '主观喜好反馈，不构成违规' },
]

function excerptOf(content: string): string {
  return content.length > 20 ? `${content.slice(0, 20)}…` : content
}

/** 按评论 ID 取内容摘要（找不到时兜底，避免非空断言） */
function excerptById(commentId: number): string {
  const comment = comments.find((item) => item.id === commentId)
  return comment ? excerptOf(comment.content) : ''
}

export const reports: ReportRecord[] = REPORT_SEEDS.map((seed, index) => {
  const comment = comments.find((item) => item.id === seed.commentId)
  const base: ReportRecord = {
    id: 9701 + index,
    commentId: seed.commentId,
    commentExcerpt: comment ? excerptOf(comment.content) : '',
    reporter: seed.reporter,
    reasonCode: seed.reasonCode,
    reasonText: seed.reasonText,
    reportTime: dayOffsetText(-seed.daysAgo, 9 + (index % 12), (index * 11) % 60),
    status: seed.status,
  }
  if (seed.status !== 'pending') {
    base.handleResult = seed.handleResult
    base.handleComment = seed.handleComment ?? ''
    base.handler = 'admin'
    base.handleTime = dayOffsetText(-seed.daysAgo + 1, 15, 20)
  }
  return base
})

// ---------- 用户处罚记录 ----------

export const punishRecords: PunishRecord[] = [
  { id: 9801, userId: 2013, userNickname: userOf(2013).nickname, type: 'warning', reason: '发布站外导流内容，首次警告', durationDays: null, startTime: dayOffsetText(-30), endTime: null, operator: 'admin', status: 'expired' },
  { id: 9802, userId: 2013, userNickname: userOf(2013).nickname, type: 'comment_ban', reason: '多次发布代充广告，限制评论 7 天', durationDays: 7, startTime: dayOffsetText(-2), endTime: dayOffsetText(5), operator: 'admin', status: 'active' },
  { id: 9803, userId: 2006, userNickname: userOf(2006).nickname, type: 'warning', reason: '评论人身攻击他人，警告处理', durationDays: null, startTime: dayOffsetText(-15), endTime: null, operator: 'editor', status: 'expired' },
  { id: 9804, userId: 2019, userNickname: userOf(2019).nickname, type: 'warning', reason: '重复刷屏，警告处理', durationDays: null, startTime: dayOffsetText(-9), endTime: null, operator: 'admin', status: 'active' },
]

/** 未到期且未撤销的限制评论 / 封禁视为生效中 */
export function activePunishCount(userId: number): number {
  return punishRecords.filter(
    (item) =>
      item.userId === userId &&
      item.status === 'active' &&
      item.type !== 'warning' &&
      (!item.endTime || item.endTime > dayOffsetText(0)),
  ).length
}

// ---------- 申诉记录 ----------

export const appeals: AppealRecord[] = [
  { id: 9751, commentId: 9505, commentExcerpt: excerptById(9505), userId: userOf(userIdOf(4)).id, userNickname: userOf(userIdOf(4)).nickname, reason: '评论是提醒大家不要上当的反向提示，不是广告，请求恢复', originalResult: '删除（站外交易广告）', appealTime: dayOffsetText(-2, 14), status: 'pending' },
  { id: 9752, commentId: 9508, commentExcerpt: excerptById(9508), userId: userOf(userIdOf(7)).id, userNickname: userOf(userIdOf(7)).nickname, reason: '纯音乐讨论被误判为营销号，请求恢复展示', originalResult: '隐藏（疑似营销号引流）', appealTime: dayOffsetText(-1, 20), status: 'pending' },
  { id: 9753, commentId: 9503, commentExcerpt: excerptById(9503), userId: userOf(userIdOf(2)).id, userNickname: userOf(userIdOf(2)).nickname, reason: '只是提了一下别的地方有类似歌单，不是广告', originalResult: '隐藏（与歌曲无关）', appealTime: dayOffsetText(-5, 11), status: 'reviewed', reviewResult: 'maintain', reviewComment: '导流意图明显，维持隐藏', reviewer: 'admin', reviewTime: dayOffsetText(-4, 15) },
  { id: 9754, commentId: 9526, commentExcerpt: excerptById(9526), userId: userOf(userIdOf(25)).id, userNickname: userOf(userIdOf(25)).nickname, reason: '不是故意刷屏，网络卡顿重复提交了', originalResult: '删除（重复刷屏）', appealTime: dayOffsetText(-6, 9), status: 'reviewed', reviewResult: 'maintain', reviewComment: '同内容连发 4 条，维持删除', reviewer: 'admin', reviewTime: dayOffsetText(-5, 16) },
  { id: 9755, commentId: 9512, commentExcerpt: excerptById(9512), userId: userOf(2013).id, userNickname: userOf(2013).nickname, reason: '限制评论处罚过重，请求撤销处罚', originalResult: '隐藏 + 用户限制评论 7 天', appealTime: dayOffsetText(-3, 13), status: 'reviewed', reviewResult: 'revoke', reviewComment: '本次内容未直接违规，撤销限制评论处罚（隐藏维持）', reviewer: 'admin', reviewTime: dayOffsetText(-2, 17) },
]

// ---------- 冗余字段刷新（handlers 各变更接口后调用） ----------

/** 未处理举报数回写 */
export function refreshReportCount(): void {
  comments.forEach((comment) => {
    comment.reportCount = reports.filter(
      (item) => item.commentId === comment.id && item.status === 'pending',
    ).length
  })
}

/** 敏感词命中数回写（评论侧 + 词表侧双向计数） */
export function refreshDetection(): void {
  comments.forEach((comment) => {
    comment.sensitiveHitCount = detectSensitive(comment.content, sensitiveWords).length
  })
  sensitiveWords.forEach((word) => {
    word.hitCount = comments.filter((comment) =>
      detectSensitive(comment.content, [word]).length > 0,
    ).length
  })
}

// 初始化：种子举报 / 词表写入后同步冗余字段（保证列表首屏自洽）
refreshReportCount()
refreshDetection()

// ---------- 队列统计（handlers 提供给队列概览卡片） ----------

export function buildQueueStats(): Record<AuditStatus, number> {
  return {
    pending: comments.filter((item) => item.auditStatus === 'pending').length,
    approved: comments.filter((item) => item.auditStatus === 'approved').length,
    rejected: comments.filter((item) => item.auditStatus === 'rejected').length,
    handled: comments.filter((item) => item.auditStatus === 'handled').length,
  }
}
