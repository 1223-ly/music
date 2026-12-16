# 歌单管理接口契约

> 对应前端模块 `src/views/playlist/`（页面路径 `/playlist`，菜单 id 380，一级菜单单页），API 定义 `src/api/playlist.ts`，前端类型契约 `src/views/playlist/types.ts`。
>
> 全局约定（Base URL、统一响应包 `{code,message,data}`、认证、错误提示）见 [README](../README.md)。

## 模块说明

歌单管理覆盖歌单全生命周期：多条件分页查询与平台歌单新增/删除、审核（单条 + 批量异步任务轮询）、下架与展示状态切换、精选设置与精选位排期管理（含时间冲突校验与排序）、质量检查（6 项检查，存在"错误"项时禁止审核通过与设置精选）、举报记录查看与处理（联动重新审核 / 联动下架 / 忽略）、运营统计与导出。

权限点（与 mock 实际校验一致）：`playlist:view` 查看、`playlist:operate` 审核/下架/删除/举报处理、`playlist:feature` 精选设置与排期管理、`playlist:export` 运营统计导出。

**分页注意**：本模块列表查询的分页参数为 `page` / `pageSize`（不是全局约定中的 `pageNum`），响应分页结构为 `{ list, total, page, pageSize }`（比全局 `PageResult` 多回传 `page`、`pageSize`）。

**审核状态机**（`src/views/playlist/constants.ts`，后端应按此校验）：

- `pending → approved`（审核通过：质量检查存在 `error` 时拒绝）
- `pending → rejected`（审核驳回：原因必填）
- `approved → offline`（下架：原因必填，下架后展示状态置为 `hidden`）
- `approved` 且未下架 ⇄ `visible` / `hidden`（展示/隐藏切换）
- `approved` 且质量检查无错误 → 可设置精选（排期冲突由服务端校验）
- 删除：任意状态可删

---

## 一、歌单列表与详情（查询）

### getPlaylistList — 分页查询歌单列表

- `GET playlist/playlists`（完整地址 `/api/playlist/playlists`）
- 使用页面：src/views/playlist/index.vue（PlaylistTable.vue 为其子组件，仅展示数据）
- 权限：`playlist:view`（mock 无权限文案：`没有查看歌单的权限`，403）
- 请求参数（query）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | page | number | 否 | 页码，从 1 开始，默认 1 |
  | pageSize | number | 否 | 每页条数，默认 10，服务端钳制在 1~100 |
  | sortField | string | 否 | 排序字段，默认 `updateTime` |
  | sortOrder | 'ASC' \| 'DESC' | 否 | 排序方向，默认 `DESC` |
  | name | string | 否 | 歌单名称模糊匹配（忽略大小写） |
  | creator | string | 否 | 创建者昵称模糊匹配（忽略大小写） |
  | playlistType | string | 否 | 歌单类型精确匹配（字典：流行/民谣/摇滚/电子/嘻哈/爵士/学习专注/运动健身/睡眠放松/影视原声） |
  | songCountMin | number | 否 | 歌曲数量下限（含） |
  | songCountMax | number | 否 | 歌曲数量上限（含） |
  | auditStatus | string | 否 | 审核状态：`pending` 待审核 / `approved` 审核通过 / `rejected` 审核驳回 / `offline` 已下架 |
  | displayStatus | string | 否 | 展示状态：`visible` 展示中 / `hidden` 已隐藏 |
  | featureStatus | string | 否 | 精选状态：`featured` 已精选 / `none` 未精选 |
  | reportMin | number | 否 | 最低未处理举报数（返回 ≥ 该值的歌单） |
  | createTimeStart | string | 否 | 创建时间起，`YYYY-MM-DD`（服务端按该日 00:00:00 起） |
  | createTimeEnd | string | 否 | 创建时间止，`YYYY-MM-DD`（服务端按该日 23:59:59 止） |

- 响应 data：`Paged<Playlist>` = `{ list, total, page, pageSize }`，`list` 元素字段：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | id | number | 歌单 ID |
  | name | string | 歌单名称 |
  | cover | string | 封面地址（可能为空串，前端用首字占位封面） |
  | creator | string | 创建者：C 端用户昵称；平台官方歌单为"平台运营" |
  | playlistType | string | 歌单类型（同上字典） |
  | songCount | number | 歌曲数量（由关联明细实时计算） |
  | auditStatus | string | 审核状态（同上枚举） |
  | displayStatus | string | 展示状态（同上枚举） |
  | featureStatus | string | 精选状态：存在排期（无论启用与否）即 `featured` |
  | reportCount | number | 未处理举报数（= 该歌单 `pending` 状态举报条数，实时计算） |
  | qualityStatus | string | 最近质量检查结果：`pass` 通过 / `warning` 警告 / `error` 错误（前端据此行内禁用审核/精选按钮） |
  | description | string | 歌单简介 |
  | createTime | string | 创建时间 `YYYY-MM-DD HH:mm:ss` |
  | updateTime | string | 最近更新时间 |
  | operator | string | 最近操作人（用户名） |

- 错误情况：403 无权限；无其他特殊业务错误。

### getPlaylistDetail — 歌单详情

- `GET playlist/playlists/{id}`
- 使用页面：src/views/playlist/index.vue（详情抽屉 PlaylistDetailDrawer.vue 为子组件）、src/views/playlist/components/AuditDialog.vue（审核弹窗回显详情）
- 权限：`playlist:view`（403：`没有查看歌单的权限`）
- 请求参数：URL 路径 `id`（number，歌单 ID）
- 响应 data：`PlaylistDetail` = 列表全部字段（同上表）+：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | auditRecords | AuditRecord[] | 审核记录流水，按时间倒序（unshift 追加），元素：`{ id, auditor, result, reason, time }`；`result` 取值 `submitted` 提交 / `approved` 通过 / `rejected` 驳回 / `offline` 下架；`auditor` 为审核人用户名，`time` 为 `YYYY-MM-DD HH:mm:ss` |

  > 歌曲列表、举报记录、精选排期、统计走独立接口（见下文）。

- 错误情况：404 `歌单不存在`；403 无权限。

---

## 二、歌单新增与删除

### createPlaylist — 新增平台歌单

- `POST playlist/playlists`
- 使用页面：src/views/playlist/index.vue（"新增平台歌单"弹窗）
- 权限：`playlist:operate`（403：`没有新增平台歌单的权限`）
- 请求参数（body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | name | string | 是 | 歌单名称，服务端 trim 后判空 |
  | playlistType | string | 否 | 歌单类型，缺省为 `流行` |
  | description | string | 否 | 歌单简介 |

- 响应 data：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | id | number | 新建歌单 ID |

  后端行为：创建后初始状态为待审核（`pending`）、隐藏（`hidden`）、未精选，创建人记为"平台运营"，写入一条 `submitted` 审核记录与"创建"操作记录，并预置 5 首上架歌曲（真实后端可按业务决定是否预置）。
- 错误情况：400 `歌单名称为必填项`；409 `歌单「{name}」已存在`（名称全局唯一，精确匹配）；403 无权限。

### removePlaylist — 批量删除歌单

- `DELETE playlist/playlists?ids=1,2,3`（ids 逗号分隔，通过 query 传递）
- 使用页面：src/views/playlist/index.vue（表格多选删除）
- 权限：`playlist:operate`（403：`没有删除歌单的权限`）
- 请求参数（query）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | ids | string | 是 | 歌单 ID，逗号分隔（如 `1,2,3`） |

- 响应 data：`null`（成功即删除）
- 后端行为：删除歌单同时删除其歌曲关联明细与全部精选排期；举报记录保留为历史流水。任意状态可删（前端二次确认）。
- 错误情况：400 `请选择要删除的歌单`（ids 为空）；不存在的 ID 静默跳过；403 无权限。

---

## 三、审核管理（单条 + 批量异步任务）

### auditPlaylist — 审核通过

- `POST playlist/playlists/{id}/audit`
- 使用页面：src/views/playlist/components/AuditDialog.vue（审核弹窗"通过"按钮）
- 权限：`playlist:operate`（403：`没有审核歌单的权限`）
- 请求参数（body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | result | string | 是 | 固定传 `approved` |
  | comment | string | 否 | 审核意见；为空时后端写入默认文案 `内容与资源检查通过，予以通过` |

- 响应 data：`null`
- 错误情况：400 `仅"待审核"状态的歌单可以审核`（状态机校验）；400 `质量检查存在错误，禁止审核通过：{quality.summary}`（质量检查存在"错误"项时拒绝，summary 为质量检查汇总文案）；404 `歌单不存在`；403 无权限。

### rejectPlaylist — 审核驳回

- `POST playlist/playlists/{id}/audit`（与审核通过同一接口，由 `result` 区分）
- 使用页面：src/views/playlist/components/AuditDialog.vue（审核弹窗"驳回"按钮）
- 权限：`playlist:operate`（403：`没有审核歌单的权限`）
- 请求参数（body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | result | string | 是 | 固定传 `rejected` |
  | reason | string | 是 | 驳回原因（写入审核记录） |
  | comment | string | 否 | 补充意见，缺省传空串 |

- 响应 data：`null`
- 错误情况：400 `仅"待审核"状态的歌单可以驳回`；400 `驳回原因必填`；404 `歌单不存在`；403 无权限。

### batchAudit — 批量审核（异步任务）

- `POST playlist/batch/audit`
- 使用页面：src/views/playlist/components/BatchAuditDialog.vue（批量审核弹窗）
- 权限：`playlist:operate`（403：`没有批量审核的权限`）
- 请求参数（body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | result | string | 是 | `approved` 批量通过 / `rejected` 批量驳回 |
  | items | Array | 是 | 逐条载荷，元素 `{ id, name, reason }`：`id` 歌单 ID；`reason` 统一原因或按条原因（驳回时必填，通过时作为审核记录文案，可空） |

- 响应 data：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | taskId | string | 异步任务 ID，用于 `getBatchTask` 轮询（mock 形如 `pl-audit-xxxx-xxxx`） |

- 后端行为：任务提交即返回 taskId，异步执行；逐条独立处理，单条失败不影响其他条。失败场景计入失败明细：歌单不存在、通过时非待审核或质量检查有错误、驳回时非待审核或缺原因。有失败明细时生成失败清单文件地址。
- 错误情况：400 `请选择要审核的歌单`（items 为空）；403 无权限。

### batchOffline — 批量下架（异步任务）

- `POST playlist/batch/offline`
- 使用页面：src/views/playlist/index.vue（批量下架）
- 权限：`playlist:operate`（403：`没有批量下架的权限`）
- 请求参数（body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | ids | number[] | 是 | 歌单 ID 数组 |
  | reason | string | 是 | 统一下架原因 |

- 响应 data：`{ taskId: string }`（同批量审核）
- 后端行为：异步逐条下架；单条失败场景：歌单不存在、非"审核通过"状态（失败文案 `仅"审核通过"的歌单可下架`）。成功条目状态置为 `offline`、展示状态置为 `hidden`，写入 `offline` 审核记录与操作记录。
- 错误情况：400 `请选择要下架的歌单`（ids 为空）；400 `下架原因必填`；403 无权限。

### getBatchTask — 轮询歌单异步任务

- `GET playlist/tasks/{taskId}`
- 使用页面：src/views/playlist/composables/usePlaylistTaskPolling.ts（批量审核/批量下架共用轮询，由 index.vue 触发）
- 权限：仅需登录（mock 未校验具体权限点）
- 请求参数：URL 路径 `taskId`（string）
- 响应 data：`PlaylistTaskStatus`

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | taskId | string | 任务 ID |
  | status | string | `processing` 进行中 / `success` 已完成 / `failed` 失败（mock 完成后恒为 `success`，失败体现在逐条明细中；`failed` 为保留值，待确认真实后端是否存在整体失败场景） |
  | progress | number | 进度 0~100 |
  | successCount | number | 成功条数 |
  | failCount | number | 失败条数 |
  | failures | Array | 失败明细，元素 `{ id, name, reason }`（歌单 ID、名称、失败原因） |
  | failureFileUrl | string \| null | 失败明细下载地址，无失败时为 `null` |

- 后端行为：mock 约需 3 秒完成，完成时首次轮询触发落库。前端轮询至 `status !== 'processing'` 即结束。
- 错误情况：404 `任务不存在`（taskId 无效或过期）。

---

## 四、下架与展示状态

### offlinePlaylist — 下架歌单

- `PUT playlist/playlists/{id}/offline`
- 使用页面：src/views/playlist/index.vue（行内下架）
- 权限：`playlist:operate`（403：`没有下架歌单的权限`）
- 请求参数（body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | reason | string | 是 | 下架原因（写入审核记录与操作记录） |

- 响应 data：`null`
- 后端行为：审核状态置 `offline`，展示状态置 `hidden`，写入 `offline` 审核记录。
- 错误情况：400 `仅"审核通过"的歌单可下架`；400 `下架原因必填`；404 `歌单不存在`；403 无权限。

### updateDisplay — 切换展示状态

- `PUT playlist/playlists/{id}/display`
- 使用页面：src/views/playlist/index.vue（行内展示/隐藏开关）
- 权限：`playlist:operate`（403：`没有切换展示状态的权限`）
- 请求参数（body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | visible | boolean | 是 | `true` 展示中 / `false` 已隐藏 |

- 响应 data：`null`
- 错误情况：400 `仅"审核通过"的歌单可设为展示中`（`visible = true` 时的状态机校验；置为 `hidden` 不校验）；404 `歌单不存在`；403 无权限。

---

## 五、精选与排期

### setFeature — 设置精选

- `POST playlist/playlists/{id}/feature`
- 使用页面：src/views/playlist/components/FeatureDialog.vue（精选设置弹窗）
- 权限：`playlist:feature`（403：`没有精选设置的权限`）
- 请求参数（body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | position | string | 是 | 推荐位（字典：首页 Banner/首页精选流/分类精选位/新歌推荐位/周末企划位） |
  | startTime | string | 是 | 排期开始时间 `YYYY-MM-DD HH:mm:ss` |
  | endTime | string | 是 | 排期结束时间 `YYYY-MM-DD HH:mm:ss` |
  | sortOrder | number | 否 | 同推荐位内展示顺序，数字越小越靠前，缺省 1（服务端钳制最小 1） |
  | enabled | boolean | 否 | 是否启用，缺省启用（仅 `false` 显式关闭） |

- 响应 data：`null`
- 后端行为：创建一条精选排期（同一推荐位同一时段仅允许一条启用中的排期），歌单 `featureStatus` 随之变为 `featured`，写入"精选设置"操作记录。
- 错误情况：400 `仅"审核通过"的歌单可设置精选`；400 `质量检查存在错误，禁止设置精选：{quality.summary}`；400 `推荐位与起止时间为必填项`；400 `结束时间必须晚于开始时间`（字符串比较，格式需为 `YYYY-MM-DD HH:mm:ss`）；409 `推荐位「{position}」在所选时间段已有排期：歌单「{name}」（{startTime} ~ {endTime}），请调整时间或推荐位`（与该推荐位下启用中的排期时间区间重叠，冲突判定：`existing.startTime <= new.endTime && existing.endTime >= new.startTime`）；404 `歌单不存在`；403 无权限。

### cancelFeature — 取消精选

- `DELETE playlist/playlists/{id}/feature`
- 使用页面：src/views/playlist/index.vue（行内取消精选）
- 权限：`playlist:feature`（403：`没有精选设置的权限`）
- 请求参数：URL 路径 `id`（number）
- 响应 data：`null`
- 后端行为：移除该歌单的全部精选排期（含历史排期），`featureStatus` 回到 `none`。
- 错误情况：400 `该歌单未设置精选`；404 `歌单不存在`；403 无权限。

### getFeatureSchedules — 精选位排期列表

- `GET playlist/feature-schedules`
- 使用页面：src/views/playlist/components/ScheduleManageDialog.vue（排期管理弹窗，不传 playlistId 查全部）、src/views/playlist/components/FeatureDialog.vue（设置精选时参考已有排期）、src/views/playlist/components/PlaylistDetailDrawer.vue（详情"精选排期"Tab）
- 权限：`playlist:view`（403：`没有查看排期的权限`）
- 请求参数（query）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | playlistId | number | 否 | 按歌单过滤；不传返回全部排期 |

- 响应 data：`FeatureSchedule[]`（无分页，按推荐位名称升序 → `sortOrder` 升序 → id 升序排列）

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | id | number | 排期 ID |
  | playlistId | number | 歌单 ID |
  | playlistName | string | 歌单名称 |
  | position | string | 推荐位（同上字典） |
  | startTime | string | 排期开始 `YYYY-MM-DD HH:mm:ss` |
  | endTime | string | 排期结束 |
  | sortOrder | number | 同推荐位内展示顺序，数字越小越靠前（1..N） |
  | enabled | boolean | 是否启用 |
  | createTime | string | 创建时间 |

- 错误情况：403 无权限；无其他特殊业务错误。

### updateScheduleEnabled — 启用/停用排期

- `PUT playlist/feature-schedules/{id}/enabled`
- 使用页面：src/views/playlist/components/ScheduleManageDialog.vue
- 权限：`playlist:feature`（403：`没有排期管理的权限`）
- 请求参数（body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | enabled | boolean | 是 | `true` 启用 / `false` 停用 |

- 响应 data：`null`
- 后端行为：启用时做时间冲突校验（与新增排期同规则，排除自身）；同时更新关联歌单的操作记录与操作人。
- 错误情况：409 `推荐位「{position}」在该时间段与歌单「{name}」的排期冲突，启用失败`；404 `排期不存在`；403 无权限。

### updateScheduleOrder — 保存排期展示顺序

- `PUT playlist/feature-schedules/order`
- 使用页面：src/views/playlist/components/ScheduleManageDialog.vue（同推荐位内上移/下移后保存）
- 权限：`playlist:feature`（403：`没有排期管理的权限`）
- 请求参数（body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | scheduleIds | number[] | 是 | 排期 ID 数组，为目标顺序（数字越小越靠前），后端按 1..N 重排 `sortOrder` |

- 响应 data：`null`
- 错误情况：400 `排期集合发生变化，请刷新后重试`（scheduleIds 有重复，或与当前全部排期集合不一致，即必须是全量集合）；403 无权限。

---

## 六、质量检查与歌曲明细

### checkQuality — 质量检查结果

- `GET playlist/playlists/{id}/quality`
- 使用页面：src/views/playlist/components/AuditDialog.vue（审核前检查）、src/views/playlist/components/QualityCheckDialog.vue（质量检查弹窗）
- 权限：`playlist:view`（403：`没有查看歌单的权限`）
- 请求参数：URL 路径 `id`（number）
- 响应 data：`QualityCheckResult`（歌曲关联变更后实时计算）

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | status | string | 整体结果：`pass` 全部通过 / `warning` 存在警告 / `error` 存在错误（`error` 禁止审核通过与设置精选） |
  | items | QualityCheckItem[] | 检查项列表，见下 |
  | summary | string | 汇总文案（弹窗顶部提示，亦拼入审核/精选的失败 message） |
  | checkedAt | string | 检查时间 `YYYY-MM-DD HH:mm:ss` |

  检查项 `items` 元素 `{ key, label, status, detail }`，mock 固定 6 项（后端可扩展，`key` 为检查项标识）：

  | key | label | 状态规则 |
  | --- | --- | --- |
  | cover | 封面 | 缺失 → warning |
  | description | 简介 | 不足 10 字 → warning |
  | songCount | 歌曲数量 | 少于 5 首 → warning |
  | relation | 曲目引用 | 存在已删除/不存在的歌曲引用（`missing`）→ **error** |
  | playable | 可播比例 | 未上架歌曲占比 > 30% → warning |
  | duplicate | 重复歌曲 | 歌单内重复添加 → warning |

- 错误情况：404 `歌单不存在`；403 无权限。

### getSongs — 歌单内歌曲列表

- `GET playlist/playlists/{id}/songs`
- 使用页面：src/views/playlist/components/PlaylistDetailDrawer.vue（详情"歌曲列表"Tab）
- 权限：`playlist:view`（403：`没有查看歌单的权限`）
- 请求参数：URL 路径 `id`（number）
- 响应 data：`PlaylistSong[]`（无分页，按 `orderNo` 升序）

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | orderNo | number | 曲目序号，从 1 连续编号 |
  | songId | number | 歌曲 ID（歌曲管理域） |
  | songName | string | 歌曲名 |
  | artistNames | string[] | 演唱歌手名列表 |
  | durationSec | number | 时长（秒） |
  | status | string | 歌曲当前状态（来自歌曲管理域，如上架/下架，(待确认)：枚举值以音乐管理文档为准） |
  | resourceStatus | string | 资源有效性：`valid` 有效 / `invalid` 资源失效（歌曲已下架或被驳回）/ `missing` 已删除或不存在（质量检查记"错误"） |
  | invalidReason | string? | 不可播放原因，`resourceStatus` 非 `valid` 时有值，否则缺省 |

- 错误情况：404 `歌单不存在`；403 无权限。

---

## 七、操作与举报记录

### getOperationRecords — 操作记录

- `GET playlist/playlists/{id}/operation-records`
- 使用页面：src/views/playlist/components/PlaylistDetailDrawer.vue（详情"操作记录"Tab）
- 权限：`playlist:view`（403：`没有查看歌单的权限`）
- 请求参数：URL 路径 `id`（number）
- 响应 data：`OperationRecord[]`（无分页，按时间倒序）

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | id | number | 记录 ID |
  | operator | string | 操作人用户名 |
  | action | string | 操作类型短文案（如 创建/审核通过/审核驳回/下架/展示/隐藏/批量审核通过/精选设置/取消精选/启用排期/停用排期/举报联动） |
  | detail | string | 操作详情文案 |
  | time | string | 操作时间 `YYYY-MM-DD HH:mm:ss` |

- 错误情况：404 `歌单不存在`；403 无权限。

### getReportRecords — 举报记录列表

- `GET playlist/reports`
- 使用页面：src/views/playlist/components/PlaylistDetailDrawer.vue（详情"举报记录"Tab，按歌单过滤）
- 权限：`playlist:view`（403：`没有查看举报记录的权限`）
- 请求参数（query）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | playlistId | number | 否 | 按歌单过滤；不传为全局举报列表 |
  | status | string | 否 | 举报状态：`pending` 待处理 / `handled` 已处理 / `ignored` 已忽略 |

- 响应 data：`ReportRecord[]`（无分页，按举报时间倒序）

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | id | number | 举报 ID |
  | playlistId | number | 被举报歌单 ID |
  | playlistName | string | 被举报歌单名称 |
  | reporter | string | 举报人 |
  | reasonCode | string | 举报原因编码：`illegal_content` 内容违规 / `copyright` 侵权盗版 / `spam` 垃圾广告 / `duplicate` 内容重复 / `bad_cover` 封面不当 / `other` 其他 |
  | reasonText | string | 举报补充说明 |
  | reportTime | string | 举报时间 `YYYY-MM-DD HH:mm:ss` |
  | status | string | `pending` 待处理 / `handled` 已处理 / `ignored` 已忽略 |
  | handleResult | string? | 处理方式：`linkage_audit` 联动重新审核 / `offline` 联动下架 / `ignore` 忽略（未处理时缺省） |
  | handleComment | string? | 处理意见（未处理时缺省） |
  | handler | string? | 处理人（未处理时缺省） |
  | handleTime | string? | 处理时间（未处理时缺省） |

- 错误情况：403 无权限；无其他特殊业务错误。

### handleReport — 处理举报

- `POST playlist/reports/{id}/handle`
- 使用页面：src/views/playlist/components/ReportHandleDialog.vue（举报处理弹窗）
- 权限：`playlist:operate`（403：`没有处理举报的权限`）
- 请求参数（body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | handleResult | string | 是 | `linkage_audit` 联动重新审核 / `offline` 联动下架 / `ignore` 忽略 |
  | comment | string | 是 | 处理意见；联动下架时即为下架原因，写入审核记录 |

- 响应 data：`null`
- 后端行为：
  - `linkage_audit`：歌单审核状态重置为 `pending`、展示状态置 `hidden`（回审核队列等待重新确认），写入 `submitted` 审核记录；
  - `offline`：歌单强制下架（任意审核状态可下架，举报属实场景），状态置 `offline`、展示置 `hidden`，写入 `offline` 审核记录；
  - `ignore`：仅更新举报状态，不动歌单；
  - 举报状态随之置为 `handled`（联动）/ `ignored`（忽略），回写 `handleComment` / `handler` / `handleTime`，并刷新歌单列表的未处理举报数。
- 错误情况：400 `该举报已处理`（非 `pending` 状态重复处理）；400 `请选择处理方式`；400 `处理意见必填`；404 `举报记录不存在`；403 无权限。

---

## 八、运营统计

### getPlaylistStats — 歌单运营统计数据

- `GET playlist/playlists/{id}/stats`
- 使用页面：src/views/playlist/components/StatsPanel.vue（运营统计面板）
- 权限：`playlist:view`（403：`没有查看歌单的权限`）
- 请求参数（query）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | days | number | 是 | 统计天数，支持 7 / 30 / 90（服务端钳制在 7~90，缺省 7） |
  | position | string | 否 | 推荐位过滤，空串 = 全部位置（字典同 FEATURE_POSITIONS） |

- 响应 data：`PlaylistStats`

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | exposeCount | number | 曝光总数 |
  | clickCount | number | 点击总数 |
  | playCount | number | 播放总数 |
  | collectCount | number | 收藏总数 |
  | ctr | number | 点击率 = click / expose（小数） |
  | playRate | number | 播放转化 = play / click（小数） |
  | days | number | 统计天数（回传实际值） |
  | position | string | 筛选的推荐位，空串 = 全部位置 |
  | trend | StatsPoint[] | 按天的趋势序列，元素 `{ date, expose, click, play, collect }`（`date` 为 `YYYY-MM-DD`，共 `days` 个点，按时间升序） |
  | positionBreakdown | PositionStat[] | 推荐位对比；按推荐位过滤时为空数组，否则返回各位置 `{ position, expose, click, play }` |
  | updateTime | string | 统计更新时间 |
  | scopeNote | string | 统计口径说明文案（前端展示用） |

- 错误情况：404 `歌单不存在`；403 无权限。

### exportStats — 导出运营统计

- `POST playlist/stats/export`
- 使用页面：src/views/playlist/components/StatsPanel.vue（统计面板"导出"按钮）
- 权限：`playlist:export`（403：`没有导出运营统计的权限`）
- 请求参数（body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | id | number | 是 | 歌单 ID |
  | days | number | 是 | 统计天数（7/30/90） |
  | position | string | 否 | 推荐位过滤，缺省空串 = 全部位置 |

- 响应 data：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | fileUrl | string | 导出文件下载地址（mock 为占位地址，真实环境应为对象存储签名 URL） |

- 错误情况：403 无权限；无其他特殊业务错误。

---

## 附：通用错误

所有接口在未登录 / Token 失效时返回 401（前端跳登录页）；403 的 `message` 为 mock 中标注的无权限文案，后端实现应保持语义一致。
