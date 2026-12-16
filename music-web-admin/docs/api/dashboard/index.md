# 工作台接口契约

> 对应前端模块 `src/views/dashboard/`，API 封装：`src/api/modules/dashboard.ts`

全局约定见 [README](../README.md)。

工作台（数据总览）页面展示：顶部时间范围筛选与导出入口（FilterBar）、异常提醒面板（AlertPanel）、6 个核心指标卡片（MetricCard，含环比 / sparkline / 更新频率标签）、用户与播放趋势折线图（TrendChart）、内容概况堆叠条形图（ContentOverview）、三栏热门排行（RankingList）。另有两个页面外接口：导航栏共享的全局统计、指标口径字典（卡片 tooltip 引用）。

除导出接口外，工作台接口在 mock 中仅校验登录态（`requireAuth`），未配置额外权限点；导出需 `dashboard:export` 权限。所有统计接口为 `silent` 静默请求（失败由各区块自行展示错误并可重试），响应包结构不变。

带时间范围的接口共用同一组查询参数（下文记为「时间范围参数」）：

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| range | string | 否 | `today` \| `last7d` \| `last30d` \| `custom`，缺省 `last7d` |
| startDate | string | range=custom 时必填 | 自定义区间起始，`yyyy-MM-dd` |
| endDate | string | range=custom 时必填 | 自定义区间结束，`yyyy-MM-dd` |

时间范围口径（mock `resolveRangeQuery`，后端需保持一致）：

- `today`：当日 0 点至今；`last7d` / `last30d`：含今天的近 N 个自然日；
- `custom`：跨度最大 90 天，超出时后端截断（保留起始日期的 90 天）；
- `custom` 缺少 / 非法日期时回退为近 7 天（`range` 仍返回 `custom`）；
- 粒度规则（mock `granularityOf`，与前端 `resolveGranularity` 一致）：今日→小时，跨度 ≤ 30 天→日，> 30 天→周。

---

## 一、全局统计

### globalStats — 全局统计（数据更新时间、待处理告警数）

- `GET /api/dashboard/global-stats`
- 使用页面：`src/views/dashboard/index.vue`（进入 / 手动刷新时经 `useAppStore().fetchGlobalStats()` 调用）；结果由导航栏 `src/layouts/components/Navbar.vue` 共享展示
- 权限：登录即可（无额外权限点）
- 请求参数（query）：无
- 响应 data：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| dataUpdateTime | string | 全局数据最近更新时间，mock 为当前时刻 ISO 串（如 `2026-12-02T10:00:00.000Z`）；导航栏与页面页脚展示 |
| alarmCount | number | 待处理告警数，mock 固定 `3`；应与 `GET /dashboard/alerts` 返回的告警条数联动（口径：当前未处理告警总数）(待确认：真实后端的统计口径) |

- 错误情况：无特殊业务错误（未登录返回 401）。

---

## 二、数据总览面板

### summary — 核心指标卡片

- `GET /api/dashboard/summary`
- 使用页面：`src/views/dashboard/index.vue`（MetricCard 区块，1 行 6 卡；时间范围变化时重新加载）
- 权限：登录即可；返回体含数据范围权限标识 `partialData`（用户任一角色 `dataScope !== 1` 即为 `true`，此时前端标注「部分数据视图」）
- 请求参数（query）：时间范围参数（见文首）
- 响应 data：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| partialData | boolean | `true` 表示受数据范围权限限制，仅统计该管理员可见范围 |
| updateTime | string | 整体统计时间，`yyyy-MM-dd HH:mm` |
| metrics | MetricCardData[] | 指标卡片数组，mock 固定 6 项，`key` 依次为 `user-total` / `new-users-today` / `active-users` / `song-total` / `play-total` / `play-today`（与指标字典 key 一一对应，前端按 key 下钻） |

`metrics[]`（MetricCardData）：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| key | string | 指标编码，对应 `GET /metrics/dict` 的 key |
| value | number | 当前值 |
| subValue | number \| null | 副值（如歌曲卡片的「已上架数」），无则 `null` |
| subLabel | string \| null | 副值标签，如 `"已上架"`；`subValue` 为 `null` 时不展示 |
| changeRatio | number \| null | 环比变化，`0.12` 表示 +12%，与上一等长周期比较；`null` 表示不适用（存量指标）；mock 中 `new-users-today` 为 `0.124`、`play-today` 为 `-0.35`（与告警「播放量下降超 30%」口径一致） |
| changeLabel | string \| null | 环比对照周期描述，如 `"较昨日"`；`null` 不展示 |
| spark | number[] | 迷你趋势线，固定近 7 天数据（7 个数值），**不随筛选范围变化** |
| freshness | string | 数据更新频率分级：`realtime`（实时）\| `hourly`（小时级）\| `t1`（T+1），卡片右上角标签 |
| updateTime | string | 该指标数据的产出时间，`yyyy-MM-dd HH:mm`；T+1 指标为昨日产出时间 |

数据口径（mock 实际计算方式，后端需对齐）：

| key | 口径 |
| --- | --- |
| user-total | 用户总数；mock 固定值（部分数据视图 3128，全量 128460）。字典口径：累计注册用户数，按账号去重，含已封禁 |
| new-users-today | 今日新增用户：**直接按用户表统计**「`createTime` 以当日 `yyyy-MM-dd` 开头」的记录数（时区 Asia/Shanghai，当日 0 点起），保证下钻用户列表条数与卡片数字一致 |
| active-users | 活跃用户；mock 按 `基数 × (0.8 + min(跨度天数, 30) × 0.02)` 估算（部分数据视图基数 1180，全量 5236）。字典口径：筛选周期内登录或播放去重用户数，T+1 |
| song-total | 歌曲总数 36520，副值 `subValue=31208`、`subLabel="已上架"`（status=approved 的数量） |
| play-total | 累计播放量 182456090；有效播放事件计数，过滤播放时长 < 3 秒及同用户 1 小时内重复播放 |
| play-today | 今日播放量 128430，环比 -35%；口径与告警规则 `PLAY_DROP_30PCT` 保持一致 |

- 错误情况：无特殊业务错误（未登录返回 401）。

### trend — 用户 / 播放趋势图

- `GET /api/dashboard/trend`
- 使用页面：`src/views/dashboard/index.vue`（TrendChart 折线图：播放量、新增用户、活跃用户三条线；时间范围变化时重新加载）
- 权限：登录即可
- 请求参数（query）：时间范围参数（见文首）
- 响应 data：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| granularity | string | 实际粒度：`hour` \| `day` \| `week`，后端按时间范围计算（规则见文首），前端据此展示图表标题 |
| points | TrendPoint[] | 数据点数组；小时粒度 24 个，日粒度为跨度天数个，周粒度为 `ceil(跨度/7)` 个 |
| scopeNote | string | 口径说明，展示在图表下方与 tooltip；mock 文案：播放事件去除播放时长 < 3 秒及同用户同一小时内重复播放的疑似刷量数据；用户数按设备+账号去重 |
| updateTime | string | 数据产出时间，`yyyy-MM-dd HH:mm` |
| delayed | boolean | T+1 数据未按时产出时为 `true`，前端展示「数据延迟」标签 |

`points[]`（TrendPoint）：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| label | string | X 轴标签：小时粒度 `"HH:00"`；日粒度 `"MM-DD"`；周粒度 `"MM-DD~MM-DD"` |
| newUsers | number | 该时段新增用户数 |
| activeUsers | number | 该时段活跃用户数 |
| playCount | number | 该时段播放量 |

- 错误情况：无特殊业务错误。

### contentOverview — 内容概况（歌曲 / 歌手 / 专辑 / 歌单状态分布）

- `GET /api/dashboard/content-overview`
- 使用页面：`src/views/dashboard/index.vue`（ContentOverview 区块：堆叠条形图 + 待审核积压提示；与时间范围无关，进入页面加载）
- 权限：登录即可
- 请求参数（query）：无
- 响应 data：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| categories | ContentCategoryOverview[] | 四类内容概况，mock 固定 `song` / `artist` / `album` / `playlist` 各一项 |
| delayed | boolean | T+1 数据延迟标记；mock 为「当前小时 ≥ 10 点即 true」，前端展示「数据延迟」标签 |

`categories[]`（ContentCategoryOverview）：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| type | string | 内容类型：`song` \| `artist` \| `album` \| `playlist` |
| total | number | 该类内容总量，**口径 = 各状态计数求和**（mock：`statuses.reduce((sum, item) => sum + item.count, 0)`） |
| statuses | ContentStatusCount[] | 状态分布数组，固定含 5 种状态 |
| oldestPendingHours | number \| null | 最久待审核停留时长（小时）；无待审核时 `null`。前端超过 24h（`PENDING_STALE_HOURS`）标红展示 |
| updateTime | string | 统计产出时间，mock 为昨日时间（`yyyy-MM-dd HH 06:00` 形态），T+1 数据 |

`statuses[]`（ContentStatusCount）：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| status | string | 内容状态，与音乐管理状态映射一致：`draft`（草稿）\| `pending`（待审核）\| `approved`（已上架）\| `rejected`（已驳回）\| `offline`（已下架） |
| count | number | 该状态数量；`pending` 超过 50（前端阈值 `PENDING_BACKLOG_THRESHOLD`）或最久停留超 24h 时该类标红 |

- 错误情况：无特殊业务错误。

### ranking — 热门排行（歌曲 / 歌手 / 歌单 Top 10）

- `GET /api/dashboard/ranking`
- 使用页面：`src/views/dashboard/index.vue`（RankingList 三栏并排；时间范围、排序指标（播放量/收藏量）变化时重新加载；点击条目按 `type + id` 下钻详情）
- 权限：登录即可
- 请求参数（query）：时间范围参数 + 排序指标：

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| metric | string | 否 | 排序指标：`play`（播放量，默认）\| `collect`（收藏量）；其余为非法值时回退 `play` |

- 响应 data：`RankingGroup[]` 数组，固定三组：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| type | string | `song` \| `artist` \| `playlist` |
| items | RankingItem[] | Top 10 条目，**按 value 降序排列**（排名与数值一致） |

`items[]`（RankingItem）：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| id | number | mock 中为**排名序号**（1~10），前端下钻时以 `?id=` 拼接；真实后端应为对应歌曲/歌手/歌单的业务 ID (待确认) |
| name | string | 名称（歌曲名 / 歌手名 / 歌单名） |
| value | number | 指标值（播放量或收藏量，与 query `metric` 对应） |
| changeRatio | number | 环比，`0.12` 表示 +12%；前端按涨跌标色（涨红 / 跌绿） |

- 错误情况：无特殊业务错误。

### alerts — 异常指标提醒

- `GET /api/dashboard/alerts`
- 使用页面：`src/views/dashboard/index.vue`（AlertPanel 告警面板，`el-alert` 列表；点击「去处理」跳转 `target` 路由；与时间范围无关）
- 权限：登录即可
- 请求参数（query）：无
- 响应 data：`DashboardAlert[]` 数组。为**规则检测**结果（非算法），mock 固定 3 条，规则编码与指标卡片口径联动；前端按 `critical > warning > notice` 权重、再按 `triggerTime` 倒序展示。

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| id | number | 告警 ID |
| level | string | 级别：`critical`（严重，红色）\| `warning`（警告，橙色）\| `notice`（提示，灰色） |
| title | string | 告警文案，可直接展示，如「今日播放量 128,430，较近 7 日均值（19.6 万）下降 35%，超过 30% 阈值」 |
| triggerTime | string | 触发时间，ISO 串 |
| rule | string | 触发的规则编码，与「任务与告警」模块的告警历史联动；mock 现有：`PLAY_DROP_30PCT`（播放量较均值降超 30%）、`CONTENT_PENDING_BACKLOG`（待审核积压超阈值）、`SONG_SPIKE_10X`（新增歌曲突增 10 倍） |
| target | string | 处理入口的路由路径（如 `/analytics/play`、`/music/song`） |
| targetName | string | `target` 对应的模块名（如「数据分析-播放分析」），用于跳转提示 |

- 错误情况：无特殊业务错误。

---

## 三、报表导出（异步任务）

### exportReport — 提交报表导出任务

- `POST /api/dashboard/export`（前端未显式指定 method，走 requestP 默认 POST，JSON 请求体）
- 使用页面：`src/views/dashboard/index.vue`（FilterBar 导出按钮：CSV / Excel；提交成功后轮询 `exportTaskDetail`，完成弹出通知并打开 `fileUrl` 下载）
- 权限：**`dashboard:export`**（登录 + 权限点双重校验；后端需记录审计日志：操作人、时间、筛选条件与数据范围——前端隐藏按钮不等于权限安全）
- 请求参数（query）：无；JSON 请求体：

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| range | string | 是 | `today` \| `last7d` \| `last30d` \| `custom` |
| startDate | string | range=custom 时必填 | `yyyy-MM-dd` |
| endDate | string | range=custom 时必填 | `yyyy-MM-dd` |
| format | string | 是 | 导出格式：`csv` \| `excel` |

- 响应 data：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| taskId | string | 导出任务 ID，mock 形如 `exp-<时间戳36进制>-<随机串>`，用于后续轮询 |

- 错误情况：
  - `403`「没有导出报表的权限」：无 `dashboard:export` 权限点。

### exportTaskDetail — 查询导出任务状态

- `GET /api/dashboard/export/{taskId}`
- 使用页面：`src/views/dashboard/index.vue`（提交后每 1.5 秒轮询一次（`EXPORT_POLL_INTERVAL`），超过 60 秒停止轮询并提示到任务中心查看）
- 权限：登录即可
- 请求参数（query）：无；路径参数：

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| taskId | string | 是 | 提交导出时返回的任务 ID |

- 响应 data（ExportTask，与「任务中心」展示同一结构）：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| taskId | string | 任务 ID，回显请求的 taskId |
| status | string | `pending` \| `processing` \| `success` \| `failed` |
| progress | number | 进度 0 ~ 100 |
| fileUrl | string \| null | 完成后的下载地址（mock 为占位文件 `/mock-files/dashboard-report-<taskId>.csv`；真实环境应为对象存储签名 URL），未完成时 `null` |
| failureReason | string \| null | 失败原因，仅 `status=failed` 时返回，前端弹窗展示 |

- 错误情况：
  - `404`「导出任务不存在」：taskId 无效或已过期。

---

## 四、指标口径字典

### metricsDict — 指标口径字典

- `GET /api/metrics/dict`
- 使用页面：`src/views/dashboard/index.vue`（MetricCard 的口径 tooltip：指标名 + 统计定义；与筛选无关，进入页面加载一次，失败可重试。由系统管理维护，各统计页面统一引用）
- 权限：登录即可
- 请求参数（query）：无
- 响应 data：`MetricDictItem[]` 数组，mock 固定 6 项，`key` 与 summary 指标卡片一一对应：`user-total`、`new-users-today`、`active-users`、`song-total`、`play-total`、`play-today`。

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| key | string | 指标编码，对应 `summary.metrics[].key` |
| name | string | 指标名，如「用户总数」「今日播放量」 |
| definition | string | 统计定义，如「当日 0 点（Asia/Shanghai）起注册的用户数」 |
| formula | string | 计算公式，如 `COUNT(DISTINCT user_id) WHERE register_time >= 当日 00:00` |
| source | string | 数据来源，如「用户表（注册事件）」「播放事件表（实时流）」 |
| updateFrequency | string | 更新频率，如「小时级」「实时（分钟级刷新）」「T+1」 |
| dedup | string | 是否去重及方式，如「按用户账号去重」「不去重（按事件计数）」 |
| anomalyFilter | string | 异常数据过滤规则，如「过滤播放时长 < 3 秒及同用户 1 小时内重复播放」「不过滤（封禁用户计入，口径包含历史全量）」 |

- 错误情况：无特殊业务错误。
