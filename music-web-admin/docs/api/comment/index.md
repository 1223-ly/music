# 评论管理接口契约

> 对应前端模块 `src/views/comment/`（页面路径 `/comment`，菜单 id 390，权限 `comment:view` / `comment:operate` / `comment:punish` / `comment:word`——以 mock 实际校验为准）。
>
> 全局约定见 [README](../README.md)。

## 模块说明

评论管理是歌曲评论的治理全流程模块，覆盖：**审核队列**（待处理/已通过/已驳回/已处理四类队列，点击卡片切换视图）、**违规处置**（隐藏/删除/恢复，支持批量异步任务）、**举报管理**（举报明细 + 合并处理 + 联动处置评论）、**用户处罚**（警告/限制评论/提交封禁）、**申诉复核**（维持/恢复评论/撤销处罚，是误删评论的唯一救济通道）、**规则检测**（敏感词命中 + 广告/长度/重复度辅助规则）与**敏感词配置**（普通/正则/变体三类规则，保存后服务端自动重跑全量检测）。

核心状态机（前端 `src/views/comment/constants.ts`，mock 同口径校验）：

- 评论状态 `commentStatus`：`normal` → `hidden`（隐藏，可恢复）；`hidden` → `normal`（恢复）；`normal` / `hidden` / `pending`（待审核）→ `deleted`（删除，不可恢复）。
- 审核状态 `auditStatus`：`pending` → `approved` / `rejected`；违规处置后流转为 `handled`。
- 检测结果（敏感词命中）仅作辅助判断，不自动拦截任何操作。
- 删除不可恢复；申诉复核"恢复评论"是唯一例外。

时间字段格式统一为 `yyyy-MM-dd HH:mm:ss` 字符串。

---

## 一、评论列表 / 详情 / 队列统计

### getCommentList — 分页查询评论列表

- `GET comment/comments`
- 使用页面：src/views/comment/index.vue
- 权限：comment:view（无权限返回 403「没有查看评论的权限」）
- 请求参数（query）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | page | number | 否 | 页码，从 1 开始，默认 1（注意：本模块用 `page` 而非全局的 `pageNum`） |
  | pageSize | number | 否 | 每页条数，默认 10，范围 1~100（超出按边界截断） |
  | sortField | string | 否 | 排序字段，默认 `createTime` |
  | sortOrder | 'ASC' \| 'DESC' | 否 | 排序方向，默认 `DESC` |
  | keyword | string | 否 | 评论内容关键词，忽略大小写模糊匹配 |
  | user | string | 否 | 评论用户昵称，模糊匹配 |
  | song | string | 否 | 关联歌曲名，模糊匹配 |
  | commentStatus | 'normal' \| 'hidden' \| 'deleted' \| '' | 否 | 评论状态筛选，空表示全部 |
  | auditStatus | 'pending' \| 'approved' \| 'rejected' \| 'handled' \| '' | 否 | 审核状态筛选（队列视图通过此参数实现），空表示全部 |
  | reportStatus | 'reported' \| 'none' \| '' | 否 | 举报标记筛选：`reported` 仅返回未处理举报数 > 0 的评论，`none` 仅返回无未处理举报的评论 |
  | sensitiveHit | 'hit' \| 'none' \| '' | 否 | 敏感词命中筛选：`hit` 仅返回命中数 > 0，`none` 仅返回命中数为 0 |
  | createTimeStart | string | 否 | 创建时间起始日（`yyyy-MM-dd`，闭区间，按 `yyyy-MM-dd 00:00:00` 起） |
  | createTimeEnd | string | 否 | 创建时间结束日（按 `yyyy-MM-dd 23:59:59` 止） |
  | handleTimeStart | string | 否 | 处理时间起始日（无处理记录的评论在设置该条件后被过滤掉） |
  | handleTimeEnd | string | 否 | 处理时间结束日 |

- 响应 data：`Paged<Comment>`

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | list | Comment[] | 当前页数据，字段见下表 |
  | total | number | 筛选后总条数 |
  | page | number | 当前页码 |
  | pageSize | number | 当前每页条数 |

  `Comment` 字段（`reportCount` / `sensitiveHitCount` 由服务端实时计算，保证与举报明细 / 检测结果自洽）：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | id | number | 评论 ID |
  | content | string | 评论内容全文（列表摘要由前端截断） |
  | userId | number | 评论用户 ID |
  | userNickname | string | 评论用户昵称（冗余字段，服务端维护） |
  | songId | number | 关联歌曲 ID |
  | songName | string | 关联歌曲名（冗余字段，服务端维护） |
  | parentId | number \| null | 父评论 ID，null = 顶层评论 |
  | floor | number | 所在楼层（同一歌曲内从 1 递增） |
  | likeCount | number | 点赞数 |
  | commentStatus | 'normal' \| 'hidden' \| 'deleted' | 评论状态：正常 / 已隐藏 / 已删除 |
  | auditStatus | 'pending' \| 'approved' \| 'rejected' \| 'handled' | 审核状态：待处理 / 已通过 / 已驳回 / 已处理 |
  | reportCount | number | 未处理举报数（= 举报明细中 pending 条数） |
  | sensitiveHitCount | number | 敏感词命中数（按当前敏感词表实时计算） |
  | handler | string \| null | 最近处理人，无处理记录为 null |
  | handleTime | string \| null | 最近处理时间，无处理记录为 null |
  | createTime | string | 创建时间 |
  | updateTime | string | 更新时间 |

- 错误情况：403 没有查看评论的权限。无其他特殊业务错误。

### getCommentDetail — 评论详情

- `GET comment/comments/{id}`
- 使用页面：src/views/comment/components/CommentDetailDrawer.vue
- 权限：comment:view（无权限返回 403「没有查看评论的权限」）
- 请求参数（path）：`id` — 评论 ID（number）
- 响应 data：`CommentDetail` = `Comment` 全部字段 + 以下扩展字段：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | context | CommentContext | 评论上下文 |
  | context.parent | { id, userNickname, content, createTime } \| null | 父评论摘要（parentId 为 null 时为 null） |
  | context.replies | Array<{ id, userNickname, content, createTime }> | 回复列表（排除已删除的回复） |
  | detection | RuleDetectionResult | 规则检测结果，结构同「getDetection」响应 |
  | auditRecords | AuditRecord[] | 审核记录：{ id, auditor, result: 'approved'\|'rejected'\|'submitted', reason, time } |
  | punishRecords | PunishRecord[] | 该用户全部处罚记录，结构同「getPunishRecords」响应条目 |
  | appealRecords | AppealRecord[] | 该评论的申诉记录，结构同「getAppealRecords」响应条目 |
  | userInfo | { id, nickname, registerTime, punishCount } \| null | 评论用户信息：注册时间 + 历史处罚次数；用户不存在为 null |

- 错误情况：
  - 403 没有查看评论的权限
  - 404 评论不存在

### getQueueStats — 审核队列数量统计

- `GET comment/queue-stats`
- 使用页面：src/views/comment/index.vue（队列概览卡片）
- 权限：comment:view（无权限返回 403「没有查看评论的权限」）
- 请求参数：无
- 响应 data：`QueueStats`（按审核状态实时统计的评论数）

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | pending | number | 待处理数量 |
  | approved | number | 已通过数量 |
  | rejected | number | 已驳回数量 |
  | handled | number | 已处理数量（经过违规处置流转的评论） |

- 错误情况：403 没有查看评论的权限。无其他特殊业务错误。

---

## 二、评论审核（单个 / 批量）

### approveComment — 审核通过

- `POST comment/comments/{id}/approve`
- 使用页面：src/views/comment/index.vue
- 权限：comment:operate（无权限返回 403「没有审核评论的权限」）
- 请求参数（body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | comment | string | 否 | 审核意见，默认传空字符串；服务端留痕为「人工审核通过」 |

- 响应 data：无（data 为 null）。副作用：`auditStatus` pending → approved，追加审核记录与操作记录。
- 错误情况：
  - 403 没有审核评论的权限
  - 404 评论不存在
  - 400 仅"待处理"状态的评论可以审核（auditStatus 非 pending）
  - 400 已删除的评论无法审核（commentStatus 为 deleted）

### batchApprove — 批量审核通过（异步任务）

- `POST comment/batch/approve`
- 使用页面：src/views/comment/index.vue
- 权限：comment:operate（无权限返回 403「没有批量审核的权限」）
- 请求参数（body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | ids | number[] | 是 | 待审核评论 ID 列表；为空返回 400「请选择要审核的评论」 |
  | comment | string | 否 | 统一审核意见，留痕为「批量审核通过」 |

- 响应 data：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | taskId | string | 异步任务 ID，用于 getBatchTask 轮询 |

  业务说明：异步执行，失败不阻断提交；非"待处理"状态 / 已删除 / 不存在的评论计入任务失败明细（见 getBatchTask 响应的 `failures`），失败原因分别为「仅"待处理"状态的评论可以审核」「已删除的评论无法审核」「评论不存在」。
- 错误情况：
  - 403 没有批量审核的权限
  - 400 请选择要审核的评论（ids 为空）

---

## 三、评论处置（隐藏 / 删除 / 恢复，单个 / 批量）

处置状态机校验（`hide` / `delete` / `restore` 三种 action 共用，前端 constants.ts 与 mock 同口径）：

| action | 允许的前置状态 | 拒绝文案 |
| --- | --- | --- |
| hide | normal | 已是隐藏状态，无需重复操作（hidden）／已删除的评论不可操作（deleted） |
| delete | normal / hidden / pending（待审核） | 已删除的评论无需重复操作（deleted） |
| restore | hidden | 仅"已隐藏"的评论可恢复（normal）／已删除的评论不可直接恢复，请通过申诉复核处理（deleted） |

处置成功副作用：`commentStatus` 按流转更新、`auditStatus` 置为 `handled`、记录 handler / handleTime，并写入含处理前后状态的操作记录。

### hideComment — 隐藏评论

- `POST comment/comments/{id}/handle`
- 使用页面：src/views/comment/components/HandleDialog.vue
- 权限：comment:operate（无权限返回 403「没有处置评论的权限」）
- 请求参数（body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | action | 'hide' | 是 | 固定传 `hide`（与 deleteComment / restoreComment 共用同一接口） |
  | reason | string | 是 | 处理原因，必填，留痕到操作记录 |

- 响应 data：无（data 为 null）。normal → hidden，可恢复。
- 错误情况：
  - 403 没有处置评论的权限
  - 404 评论不存在
  - 400 请选择处理方式（action 非法）
  - 400 处理原因必填（reason 为空）
  - 400 状态机拒绝（见上表拒绝文案）

### deleteComment — 删除评论

- `POST comment/comments/{id}/handle`
- 使用页面：src/views/comment/components/HandleDialog.vue
- 权限：comment:operate（无权限返回 403「没有处置评论的权限」）
- 请求参数（body）：同 hideComment，`action` 固定传 `'delete'`，`reason` 必填。
- 响应 data：无（data 为 null）。不可恢复（前端有二次确认）。
- 错误情况：同 hideComment（状态机拒绝文案为「已删除的评论无需重复操作」）。

### restoreComment — 恢复评论

- `POST comment/comments/{id}/handle`
- 使用页面：src/views/comment/components/HandleDialog.vue
- 权限：comment:operate（无权限返回 403「没有处置评论的权限」）
- 请求参数（body）：同 hideComment，`action` 固定传 `'restore'`，`reason` 必填。
- 响应 data：无（data 为 null）。hidden → normal。
- 错误情况：同 hideComment（状态机拒绝文案为「仅"已隐藏"的评论可恢复」／「已删除的评论不可直接恢复，请通过申诉复核处理」）。

### batchHide — 批量隐藏（异步任务）

- `POST comment/batch/handle`
- 使用页面：src/views/comment/components/BatchHandleDialog.vue
- 权限：comment:operate（无权限返回 403「没有批量处理评论的权限」）
- 请求参数（body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | action | 'hide' | 是 | 固定传 `hide`（与 batchDelete 共用同一接口） |
  | items | Array<{ id: number; reason: string }> | 是 | 批量处理载荷；为空返回 400「请选择要处理的评论」。reason 为按条原因（统一原因时全体同值），留痕到操作记录 |

- 响应 data：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | taskId | string | 异步任务 ID，用于 getBatchTask 轮询 |

  业务说明：异步执行；不存在的评论（原因「评论不存在」）、缺原因（原因「处理原因必填」）、状态机不允许（原因见状态机拒绝文案）的条目计入任务失败明细，不阻断其他条目。
- 错误情况：
  - 403 没有批量处理评论的权限
  - 400 请选择要处理的评论（items 为空）

### batchDelete — 批量删除（异步任务）

- `POST comment/batch/handle`
- 使用页面：src/views/comment/components/BatchHandleDialog.vue
- 权限：comment:operate（无权限返回 403「没有批量处理评论的权限」）
- 请求参数（body）：同 batchHide，`action` 固定传 `'delete'`。删除不可恢复。
- 响应 data：同 batchHide（`taskId`）。
- 错误情况：同 batchHide。

### getBatchTask — 轮询评论异步任务

- `GET comment/tasks/{taskId}`
- 使用页面：src/views/comment/composables/useCommentTaskPolling.ts（批量审核 / 批量隐藏 / 批量删除共用）
- 权限：登录即可（mock 未额外校验业务权限点）
- 请求参数（path）：`taskId` — 批量接口返回的任务 ID（string）
- 响应 data：`CommentTaskStatus`

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | taskId | string | 任务 ID |
  | status | 'processing' \| 'success' \| 'failed' | 任务状态；mock 中约 3 秒完成，完成后为 success |
  | progress | number | 进度 0~100 |
  | successCount | number | 成功条数（processing 阶段为 0） |
  | failCount | number | 失败条数（processing 阶段为 0） |
  | failures | Array<{ id: number; name: string; reason: string }> | 失败明细；name 为歌曲名（不存在时为「评论 {id}」），reason 为具体失败原因 |
  | failureFileUrl | string \| null | 失败明细下载地址，无失败时为 null |

- 错误情况：
  - 404 任务不存在（taskId 非法或已过期）

---

## 四、举报管理

### getReportRecords — 举报记录列表

- `GET comment/reports`
- 使用页面：src/views/comment/index.vue（Tab 数据源）、src/views/comment/components/CommentDetailDrawer.vue（按评论查询）
- 权限：comment:view（无权限返回 403「没有查看举报记录的权限」）
- 请求参数（query）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | commentId | number | 否 | 按评论过滤；不传为全局列表 |
  | status | 'pending' \| 'handled' \| 'ignored' | 否 | 举报状态过滤：待处理 / 已处理 / 已忽略；不传为全部 |

- 响应 data：`ReportRecord[]`（按举报时间倒序）

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | id | number | 举报记录 ID |
  | commentId | number | 被举报评论 ID |
  | commentExcerpt | string | 评论内容摘要（冗余，列表展示用） |
  | reporter | string | 举报人 |
  | reasonCode | string | 举报原因编码，字典：spam 垃圾广告 / abuse 人身攻击 / porn 色情低俗 / infringement 侵权 / irrelevant 与歌曲无关 / other 其他 |
  | reasonText | string | 举报原因文案 |
  | reportTime | string | 举报时间 |
  | status | 'pending' \| 'handled' \| 'ignored' | 举报状态：待处理 / 已处理 / 已忽略 |
  | handleResult | 'hide' \| 'delete' \| 'restore' \| 'ignore' | 处理方式（已处理后返回）：联动隐藏 / 联动删除 / 联动恢复 / 忽略 |
  | handleComment | string | 处理意见（已处理后返回） |
  | handler | string | 处理人（已处理后返回） |
  | handleTime | string | 处理时间（已处理后返回） |

- 错误情况：403 没有查看举报记录的权限。无其他特殊业务错误。

### handleReport — 举报合并处理

- `POST comment/reports/handle`
- 使用页面：src/views/comment/components/ReportHandleDialog.vue
- 权限：comment:operate（无权限返回 403「没有处理举报的权限」）
- 请求参数（body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | ids | number[] | 是 | 要处理的举报记录 ID（同一评论的多条举报可一次性合并处理）；为空返回 400「请选择要处理的举报」 |
  | handleResult | 'hide' \| 'delete' \| 'restore' \| 'ignore' | 是 | 处理方式：联动隐藏 / 联动删除 / 联动恢复 / 忽略；非法值返回 400「请选择处理方式」 |
  | comment | string | 是 | 处理意见，必填；联动隐藏 / 删除 / 恢复时作为处置原因记录到操作留痕 |

- 响应 data：无（data 为 null）。
- 业务说明：仅处理状态为 pending 的举报（已处理的忽略）；`ignore` 只改举报状态为 ignored；其余三种会按评论聚合联动执行评论状态机（hide/delete/restore），任一评论校验失败则**整体失败**（举报状态不变），失败信息为多条「评论 #N：<拒绝文案>」以「；」拼接。
- 错误情况：
  - 403 没有处理举报的权限
  - 400 请选择要处理的举报（ids 为空）
  - 400 请选择处理方式（handleResult 非法）
  - 400 处理意见必填（comment 为空）
  - 400 所选举报均已处理（选中记录中无 pending 状态）
  - 400 评论 #N：<状态机拒绝文案>（联动处置被状态机拒绝，整体失败）

---

## 五、用户处罚

### punishUser — 处罚用户

- `POST comment/users/{userId}/punish`
- 使用页面：src/views/comment/components/PunishDialog.vue
- 权限：comment:punish（无权限返回 403「没有处罚用户的权限」）
- 请求参数（body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | type | 'warning' \| 'comment_ban' \| 'ban_submit' | 是 | 处罚方式：警告 / 限制评论（按天）/ 提交封禁（按天或永久）；非法值返回 400「请选择处罚方式」 |
  | reason | string | 是 | 处罚原因，必填 |
  | durationDays | number | type 非 warning 时必填 | 处罚期限（天）；warning 传 0；ban_submit 传 0 表示永久；负数 / 非数字返回 400「处罚期限不合法」 |
  | commentId | number | 否 | 触发处罚的评论上下文（可选，前端不传时默认 0，用于操作留痕关联） |

- 响应 data：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | id | number | 新建处罚记录 ID |

- 业务说明：warning 无期限（durationDays 落库为 null）；`durationDays = 0`（ban_submit）落库为 null 表示永久；endTime 按当前时间 + durationDays 计算；处罚记录初始状态 `active`。同时写入操作留痕。
- 错误情况：
  - 403 没有处罚用户的权限
  - 404 用户不存在
  - 400 请选择处罚方式（type 非法）
  - 400 处罚原因必填（reason 为空）
  - 400 处罚期限不合法（type 非 warning 且 durationDays 非法）

### getPunishRecords — 用户处罚记录列表

- `GET comment/punish-records`
- 使用页面：src/views/comment/components/PunishDialog.vue
- 权限：comment:view（无权限返回 403「没有查看处罚记录的权限」）
- 请求参数（query）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | userId | number | 否 | 按用户过滤；不传为全局列表 |

- 响应 data：`PunishRecord[]`（按处罚开始时间倒序）

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | id | number | 处罚记录 ID |
  | userId | number | 被处罚用户 ID |
  | userNickname | string | 被处罚用户昵称 |
  | type | 'warning' \| 'comment_ban' \| 'ban_submit' | 处罚方式：警告 / 限制评论 / 提交封禁 |
  | reason | string | 处罚原因 |
  | durationDays | number \| null | 处罚期限（天）；null = 永久（或 warning 无期限） |
  | startTime | string | 处罚开始时间 |
  | endTime | string \| null | 到期时间（warning / 永久为 null） |
  | operator | string | 操作人 |
  | status | 'active' \| 'expired' \| 'revoked' | 状态：生效中 / 已到期 / 已撤销（申诉复核联动撤销） |

- 错误情况：403 没有查看处罚记录的权限。无其他特殊业务错误。

---

## 六、申诉复核

### getAppealRecords — 申诉记录列表

- `GET comment/appeals`
- 使用页面：src/views/comment/components/CommentDetailDrawer.vue
- 权限：comment:view（无权限返回 403「没有查看申诉记录的权限」）
- 请求参数（query）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | commentId | number | 否 | 按评论过滤；不传为全局列表 |
  | status | 'pending' \| 'reviewed' | 否 | 申诉状态过滤：待复核 / 已复核；不传为全部 |

- 响应 data：`AppealRecord[]`（按申诉时间倒序）

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | id | number | 申诉记录 ID |
  | commentId | number | 关联评论 ID |
  | commentExcerpt | string | 评论内容摘要（冗余） |
  | userId | number | 申诉用户 ID |
  | userNickname | string | 申诉用户昵称 |
  | reason | string | 申诉原因 |
  | originalResult | string | 原处理结果摘要（创建申诉时的评论状态快照） |
  | appealTime | string | 申诉时间 |
  | status | 'pending' \| 'reviewed' | 申诉状态：待复核 / 已复核 |
  | reviewResult | 'maintain' \| 'restore' \| 'revoke' | 复核方式（已复核后返回）：维持 / 恢复评论 / 撤销处罚 |
  | reviewComment | string | 复核意见（已复核后返回） |
  | reviewer | string | 复核人（已复核后返回） |
  | reviewTime | string | 复核时间（已复核后返回） |

- 错误情况：403 没有查看申诉记录的权限。无其他特殊业务错误。

### reviewAppeal — 申诉复核

- `POST comment/appeals/{id}/review`
- 使用页面：src/views/comment/components/AppealReviewDialog.vue
- 权限：comment:punish（无权限返回 403「没有复核申诉的权限」）
- 请求参数（body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | result | 'maintain' \| 'restore' \| 'revoke' | 是 | 复核方式：维持 / 恢复评论（误删 / 误隐藏的唯一救济通道）/ 撤销处罚；非法值返回 400「请选择复核方式」 |
  | comment | string | 是 | 复核意见，必填 |

- 响应 data：无（data 为 null）。
- 业务说明（副作用）：
  - `restore`：关联评论恢复为 normal（auditStatus 置 handled），写入「申诉复核-恢复」操作留痕；
  - `revoke`：该用户所有生效中（active）的处罚记录置为 revoked，写入「申诉复核-撤销处罚」操作留痕；
  - `maintain`：仅写「申诉复核-维持」操作留痕；
  - 无论何种结果，申诉记录更新为 reviewed，落 reviewResult / reviewComment / reviewer / reviewTime。
- 错误情况：
  - 403 没有复核申诉的权限
  - 404 申诉记录不存在
  - 400 该申诉已复核（status 非 pending）
  - 400 请选择复核方式（result 非法）
  - 400 复核意见必填（comment 为空）

---

## 七、操作记录与规则检测

### getOperationRecords — 操作记录列表

- `GET comment/operation-records`
- 使用页面：src/views/comment/components/OperationLogDialog.vue、src/views/comment/components/CommentDetailDrawer.vue
- 权限：comment:view（无权限返回 403「没有查看操作记录的权限」）
- 请求参数（query）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | commentId | number | 否 | 按评论过滤 |
  | operator | string | 否 | 操作人昵称模糊匹配（忽略大小写） |
  | action | string | 否 | 操作类型精确匹配（审核通过 / 隐藏 / 删除 / 恢复 / 批量审核通过 / 批量隐藏 / 批量删除 / 举报联动隐藏 等） |
  | timeStart | string | 否 | 时间范围起始日（`yyyy-MM-dd`，闭区间） |
  | timeEnd | string | 否 | 时间范围结束日 |

- 响应 data：`OperationRecord[]`（按操作时间倒序）

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | id | number | 操作记录 ID |
  | commentId | number | 关联评论 ID（用户处罚类操作为触发处罚的评论 ID，可能为 0） |
  | operator | string | 操作人 |
  | action | string | 操作类型（审核 / 隐藏 / 删除 / 恢复 / 举报处理 / 用户处罚 / 申诉复核 等） |
  | detail | string | 操作摘要（含评论 ID、歌曲楼层、状态流转说明） |
  | reason | string | 操作原因（必填类操作记录） |
  | beforeStatus | 'normal' \| 'hidden' \| 'deleted' | 处理前评论状态（审核类操作为原状态） |
  | afterStatus | 'normal' \| 'hidden' \| 'deleted' | 处理后评论状态 |
  | time | string | 操作时间 |

- 错误情况：403 没有查看操作记录的权限。无其他特殊业务错误。

### getDetection — 规则检测结果（重新检测）

- `POST comment/comments/{id}/detection`
- 使用页面：src/views/comment/components/CommentDetailDrawer.vue
- 权限：comment:view（无权限返回 403「没有查看评论的权限」）
- 请求参数（path）：`id` — 评论 ID（number）；body 无内容。
- 响应 data：`RuleDetectionResult`（以当前敏感词表实时计算，敏感词配置变更后可随时重跑）

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | status | 'pass' \| 'warning' \| 'error' | 总体结论：pass 无命中 / warning 有辅助规则警告 / error 存在敏感词命中 |
  | summary | string | 结论文案（如「存在敏感词命中，建议结合上下文人工复核；检测结果仅作辅助判断，不自动处置」） |
  | items | DetectionItem[] | 检测项明细 |
  | items[].key | string | 检测项 key：sensitive 敏感词命中（error 级）/ ad 广告特征（warning）/ length 内容长度（warning，< 4 字）/ duplicate 重复内容（warning，与其他评论完全相同） |
  | items[].label | string | 检测项名称 |
  | items[].status | 'pass' \| 'warning' \| 'error' | 单项结论 |
  | items[].detail | string | 单项说明（如命中词列表、字数、重复条数） |
  | hits | SensitiveHit[] | 敏感词命中明细 |
  | hits[].word | string | 命中的敏感词 |
  | hits[].ruleType | 'normal' \| 'regex' \| 'variant' | 规则类型：普通匹配 / 正则 / 变体识别 |
  | hits[].position | number | 命中位置（内容中的字符偏移，正则 / 变体按实际匹配起点计） |
  | hits[].matched | string | 命中片段（正则 / 变体可能与词面不同） |
  | checkedAt | string | 检测时间 |

- 业务规则：检测结果仅作辅助判断，不自动拦截或处置任何内容。
- 错误情况：
  - 403 没有查看评论的权限
  - 404 评论不存在

---

## 八、敏感词配置

### getSensitiveWords — 敏感词列表

- `GET comment/sensitive-words`
- 使用页面：src/views/comment/components/SensitiveWordDialog.vue
- 权限：comment:view（无权限返回 403「没有查看敏感词的权限」）
- 请求参数：无
- 响应 data：`SensitiveWord[]`（启用中的词排前，其余按 id 升序；返回前服务端自动刷新各词命中数）

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | id | number | 敏感词 ID |
  | word | string | 敏感词内容（regex 类型为正则表达式） |
  | ruleType | 'normal' \| 'regex' \| 'variant' | 规则类型：普通匹配 / 正则 / 变体识别（忽略分隔符与特殊符号） |
  | enabled | boolean | 启用状态；停用的词不参与检测 |
  | hitCount | number | 命中评论数（服务端实时计算） |
  | remark | string | 备注 |
  | createTime | string | 创建时间 |

- 错误情况：403 没有查看敏感词的权限。无其他特殊业务错误。

### saveSensitiveWord — 新增 / 编辑敏感词

- `POST comment/sensitive-words`
- 使用页面：src/views/comment/components/SensitiveWordDialog.vue
- 权限：comment:word（无权限返回 403「没有配置敏感词的权限」）
- 请求参数（body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | id | number | 编辑时必传 | 带 id 为编辑，不带为新增 |
  | word | string | 是 | 敏感词内容，必填（空白返回 400「敏感词内容必填」）；regex 类型会做正则合法性预校验 |
  | ruleType | 'normal' \| 'regex' \| 'variant' | 否 | 规则类型，默认 `normal`；非法值返回 400「规则类型不合法」 |
  | enabled | boolean | 否 | 启用状态，默认 true（编辑时仅显式传 false 才停用） |
  | remark | string | 否 | 备注（编辑不传时保留原值） |

- 响应 data：无（data 为 null）。
- 业务说明：保存成功后服务端**自动重跑全量检测**，评论的 `sensitiveHitCount` 与敏感词 `hitCount` 随之刷新。词内容全库唯一（新增 / 编辑均校验，重复返回 409）。
- 错误情况：
  - 403 没有配置敏感词的权限
  - 400 敏感词内容必填
  - 400 规则类型不合法
  - 400 正则表达式不合法，请检查语法（ruleType 为 regex 且语法错误）
  - 404 敏感词不存在（编辑时 id 无效）
  - 409 敏感词「{word}」已存在（与其他词重复）

### removeSensitiveWord — 删除敏感词

- `DELETE comment/sensitive-words/{id}`
- 使用页面：src/views/comment/components/SensitiveWordDialog.vue
- 权限：comment:word（无权限返回 403「没有配置敏感词的权限」）
- 请求参数（path）：`id` — 敏感词 ID（number）
- 响应 data：无（data 为 null）。删除后服务端自动重跑全量检测。
- 错误情况：
  - 403 没有配置敏感词的权限
  - 404 敏感词不存在

---

## 附：权限点汇总

| 权限点 | 覆盖接口 |
| --- | --- |
| comment:view | 评论列表 / 详情 / 队列统计 / 举报记录 / 处罚记录 / 申诉记录 / 操作记录 / 规则检测 / 敏感词列表 |
| comment:operate | 单个审核 / 批量审核 / 隐藏 / 删除 / 恢复 / 批量隐藏 / 批量删除 / 举报处理 |
| comment:punish | 用户处罚 / 申诉复核 |
| comment:word | 敏感词新增 / 编辑 / 删除 |

所有接口均需登录（Token 失效返回 401，见全局约定）。批量任务轮询 `GET comment/tasks/{taskId}` 仅要求登录态。
