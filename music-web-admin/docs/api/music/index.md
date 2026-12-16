# 音乐管理接口契约

> 对应前端模块 `src/views/music/`（页面路由 `/music`，菜单 id 350），前端 API 文件 `src/api/music.ts`。全局约定见 [README](../README.md)（下文 URL 均为相对 Base URL 的路径，完整地址需加 `/api` 前缀）。

音乐管理模块负责歌曲的全生命周期：创建/编辑（含音频、封面、歌词资源与版权信息）、审核提交、上下架（单个 + 批量异步任务）、批量导入（异步任务，含错误行明细）、资源替换、审核/操作记录查询、版权维护。

**权限点**：`music:view`（查看）、`music:operate`（创建/编辑/删除/上下架/替换资源）、`music:import`（批量导入）、`music:copyright`（版权维护）。权限随登录接口返回，后端需对每个接口校验登录态 + 权限点。

**异步任务约定**：批量上架、批量下架、批量导入均为异步任务。提交接口只返回 `taskId`，前端通过「轮询任务状态」接口（`getTaskStatus`）按约 1s 间隔轮询，直到 `status` 变为 `success` / `failed`（mock 中约 3.5 秒完成）。批量上下架失败明细通过 `failures` 数组与 `failureFileUrl`（CSV 下载地址）返回；导入结果通过 `importResult` 返回。

**歌曲状态机**（前端 `src/views/music/constants.ts` 与后端校验需一致）：
`draft`（草稿）→ `pending`（待审核）→ `approved`（审核通过）/ `rejected`（审核驳回）→（approved）`online`（已上架）⇄ `offline`（已下架）；任何非 `deleted` 状态可删除（软删除）；`rejected` 可重新提交审核。

---

## 1. 歌曲列表与详情

### retrieve — 分页查询歌曲列表

- `GET /music/songs`
- 使用页面：src/views/music/index.vue（表格数据由 src/views/music/components/SongTable.vue 展示，筛选条件由 SongFilter.vue 收集）
- 权限：music:view
- 请求参数（query）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | page | number | 否 | 页码，从 1 开始，默认 1 |
  | pageSize | number | 否 | 每页条数，默认 10，服务端限制最大 100 |
  | name | string | 否 | 歌曲名称，模糊匹配（不区分大小写） |
  | artist | string | 否 | 歌手名，匹配歌曲任一歌手名的模糊查询 |
  | album | string | 否 | 专辑名，模糊匹配 |
  | category | string | 否 | 分类，精确匹配（如「流行」） |
  | status | string | 否 | 歌曲状态精确匹配，枚举见下方 Song.status；不传查全部 |
  | createTimeStart | string | 否 | 创建时间起始，格式 `YYYY-MM-DD`（含当天） |
  | createTimeEnd | string | 否 | 创建时间截止，格式 `YYYY-MM-DD`（含当天） |
  | updateTimeStart | string | 否 | 更新时间起始，格式 `YYYY-MM-DD`（含当天） |
  | updateTimeEnd | string | 否 | 更新时间截止，格式 `YYYY-MM-DD`（含当天） |
  | sortField | string | 否 | 排序字段，默认 `updateTime` |
  | sortOrder | string | 否 | `ASC` / `DESC`，默认 `DESC` |

- 响应 data：分页结构（本模块为 `{ list, total, page, pageSize }`）

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | list | Song[] | 当前页歌曲，字段见下表 |
  | total | number | 筛选后的总条数 |
  | page | number | 当前页码 |
  | pageSize | number | 每页条数 |

  Song 字段（不含 `auditRecords` / `operationRecords`，这两项走独立接口）：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | id | number | 歌曲 id |
  | name | string | 歌曲名 |
  | cover | string | 封面地址（mock 为空串占位） |
  | artistIds | number[] | 歌手 id 列表 |
  | artistNames | string[] | 歌手名列表（与 artistIds 一一对应） |
  | albumName | string | 专辑名 |
  | durationSec | number | 时长（秒） |
  | category | string | 分类 |
  | tags | string[] | 标签 |
  | language | string | 语种（如「国语」） |
  | releaseDate | string | 发行日期 |
  | description | string | 简介 |
  | status | string | 状态：draft / pending / approved / rejected / online / offline / deleted |
  | playCount | number | 播放量 |
  | createTime | string | 创建时间，格式 `YYYY-MM-DD HH:mm:ss` |
  | updateTime | string | 更新时间 |
  | operator | string | 最近操作人（用户名） |
  | lastAuditComment | string \| undefined | 最近一次审核意见（驳回原因等），仅审核相关状态有值 |
  | files | SongFile[] | 资源文件，见下 |
  | copyright | CopyrightInfo \| null | 版权信息，未维护时为 null |

  SongFile 字段：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | type | string | 资源类型：audio（音频）/ cover（封面）/ lyrics（歌词） |
  | name | string | 文件名 |
  | url | string | 文件访问地址 |
  | format | string | 格式：mp3 / flac / jpg / lrc 等 |
  | sizeBytes | number | 文件大小（字节） |
  | durationSec | number | 音频时长（秒），仅 audio 类型 |
  | checkStatus | string | 校验状态：pending / checking / passed / failed |
  | checkMessage | string | 校验结果说明（通过项摘要或失败原因） |

- 错误情况：403「没有查看歌曲的权限」

### detail — 歌曲详情

- `GET /music/songs/{id}`
- 使用页面：src/views/music/components/SongDetailDrawer.vue（编辑回显见 SongUploadDrawer.vue，直接复用列表行数据）
- 权限：music:view
- 请求参数（path）：`id` — 歌曲 id
- 响应 data：Song 结构（同 retrieve 中 Song 字段表，含 `files` 与 `copyright`；不含审核/操作记录）
- 错误情况：404「歌曲不存在」

## 2. 歌曲创建 / 编辑 / 删除

### save — 创建歌曲

- `POST /music/songs`
- 使用页面：src/views/music/components/SongUploadDrawer.vue（新建）
- 权限：music:operate
- 请求参数（body，JSON，SongFormPayload）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | name | string | 是 | 歌曲名，后端 trim 后校验非空 |
  | artistIds | number[] | 是 | 歌手 id 数组，非空 |
  | albumName | string | 否 | 专辑名 |
  | durationSec | number | 否 | 时长（秒） |
  | category | string | 否 | 分类 |
  | tags | string[] | 否 | 标签 |
  | language | string | 否 | 语种，默认「国语」 |
  | releaseDate | string | 否 | 发行日期 |
  | description | string | 否 | 简介 |
  | copyright | CopyrightInfo | 否 | 版权信息（来源/授权方/授权范围/起止日期/是否到期下架/备注），随表单一并提交 |
  | files | SongFile[] | 是 | 资源文件；必须包含至少一个 `type: 'audio'` 的文件（先经文件上传接口取得 url） |
  | submitForReview | boolean | 否 | `false`（默认）保存为草稿 draft；`true` 保存并提交审核，状态置为 pending |

- 响应 data：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | id | number | 新建歌曲 id |

- 错误情况：
  - 400「歌曲名称与歌手为必填项」（name 为空或 artistIds 为空）
  - 400「请上传音频文件」（files 中无 type=audio 项）
  - 403「没有创建歌曲的权限」

### update — 修改歌曲

- `PUT /music/songs/{id}`
- 使用页面：src/views/music/components/SongUploadDrawer.vue（编辑）
- 权限：music:operate
- 请求参数（path + body）：path 为歌曲 `id`；body 同 save 的 SongFormPayload，所有字段均可省略（省略时保留原值）。敏感字段变更由前端二次确认，后端记录操作日志。`submitForReview: true` 且当前状态为 draft / rejected 时，状态流转为 pending 并追加「提交审核」审核/操作记录；否则记录「编辑」操作。
- 响应 data：null
- 错误情况：
  - 404「歌曲不存在」
  - 400「已删除的歌曲不可编辑」
  - 400「歌曲名称、歌手与音频文件为必填项」（name / artistIds / audio 文件任一缺失）
  - 403「没有编辑歌曲的权限」

### remove — 删除歌曲（批量）

- `DELETE /music/songs`
- 使用页面：src/views/music/index.vue（列表多选批量删除 + 行内删除，SongTable.vue 触发）
- 权限：music:operate
- 请求参数（query）：`ids` — 歌曲 id，多个以英文逗号拼接，如 `ids=12,13,14`
- 响应 data：null。软删除：状态置为 deleted（移入回收站），已删除或不存在的 id 静默跳过，不报错。
- 错误情况：403「没有删除歌曲的权限」

## 3. 上下架

### publish — 单个上架

- `POST /music/songs/{id}/publish`
- 使用页面：src/views/music/index.vue（行内操作）
- 权限：music:operate
- 请求参数（path）：`id` — 歌曲 id；无 body
- 响应 data：null。状态机校验：仅 `approved`（审核通过）或 `offline`（已下架）可上架，成功后置为 `online`，写操作记录。
- 错误情况：
  - 404「歌曲不存在」
  - 400「当前状态（{status}）不允许上架，需先通过审核」（状态机校验失败，message 中带当前状态值）
  - 403「没有上下架操作的权限」

### unpublish — 单个下架

- `POST /music/songs/{id}/unpublish`
- 使用页面：src/views/music/index.vue（行内操作）
- 权限：music:operate
- 请求参数（path）：`id` — 歌曲 id；无 body
- 响应 data：null。仅 `online` 状态可下架，成功后置为 `offline`。
- 错误情况：
  - 404「歌曲不存在」
  - 400「仅"已上架"的歌曲可下架」
  - 403「没有上下架操作的权限」

### batchPublish / batchUnpublish — 批量上架 / 批量下架（异步）

- `POST /music/songs/batch/publish` 与 `POST /music/songs/batch/unpublish`
- 使用页面：src/views/music/index.vue（工具栏批量上架/下架按钮）
- 权限：music:operate
- 请求参数（body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | ids | number[] | 是 | 歌曲 id 数组，非空；前端已过滤掉状态不允许流转的项 |

- 响应 data：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | taskId | string | 异步任务 id，用 `GET /music/tasks/{taskId}` 轮询 |

  后端逐条校验状态：上架仅 `approved`/`offline`；下架仅 `online`；不允许流转的项计入 `failures` 并跳过。存在失败项时任务携带失败明细 CSV 下载地址。
- 错误情况：
  - 400「请选择要操作的歌曲」（ids 为空）
  - 403「没有上下架操作的权限」
  - 单项失败不整体报错，体现在任务状态的 `failures` 中（reason：「歌曲不存在」/「状态不允许上架（需审核通过或已下架）」/「仅"已上架"的歌曲可下架」）

### getTaskStatus — 轮询异步任务状态

- `GET /music/tasks/{taskId}`
- 使用页面：src/views/music/index.vue（批量上下架轮询）、src/views/music/components/BatchImportDialog.vue（导入进度轮询）
- 权限：仅需登录态（mock 未校验额外权限点）
- 请求参数（path）：`taskId` — 任务 id（由批量上下架/导入接口返回）
- 响应 data（MusicTaskStatus）：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | taskId | string | 任务 id |
  | status | string | processing（处理中）/ success（成功）/ failed（失败） |
  | progress | number | 进度 0 ~ 100 |
  | successCount | number | 成功条数（处理中时为 0） |
  | failCount | number | 失败条数（处理中时为 0） |
  | failures | Array<{ id: number; name: string; reason: string }> | 批量上下架失败明细；导入任务为空数组 |
  | importResult | ImportResult \| null | 导入结果（仅导入任务返回，见下）；其他任务为 null |
  | failureFileUrl | string \| null | 失败明细 CSV 下载地址；无失败时为 null |

  ImportResult 结构（仅导入任务有值）：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | total | number | 导入总行数 |
  | successCount | number | 成功行数 |
  | failCount | number | 失败行数 |
  | errors | Array<{ row: number; name: string; message: string }> | 错误行明细：行号、歌曲名、失败原因 |

- 错误情况：404「任务不存在」

## 4. 批量导入

### importSongs — 批量导入（异步）

- `POST /music/songs/import`
- 使用页面：src/views/music/components/BatchImportDialog.vue
- 权限：music:import
- 请求参数（body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | fileName | string | 否 | 导入文件名（如 `songs.xlsx`）。mock 仅按文件名模拟解析；真实后端应为文件上传后的地址或直接接收文件流（待确认） |

- 响应 data：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | taskId | string | 导入任务 id，用 `GET /music/tasks/{taskId}` 轮询；任务完成后 `importResult` 含错误行明细，`failureFileUrl` 为错误行 CSV 下载地址 |

  导入成功的行生成 `draft` 状态歌曲（专辑名「批量导入」，音频资源 checkStatus=pending），可在列表按「草稿」筛选查看。
- 错误情况：403「没有批量导入的权限」

## 5. 资源替换

### replaceResource — 替换音频资源

- `POST /music/songs/{id}/replace-resource`
- 使用页面：src/views/music/components/ReplaceResourceDialog.vue（新文件先经文件上传接口取得 url，见 [文件上传](../file/index.md)）
- 权限：music:operate（前端仅允许 `online` / `offline` 状态发起）
- 请求参数（body）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | newFile | SongFile | 是 | 新音频文件对象：`{ name, url, format, sizeBytes, durationSec? }`（url 来自文件上传接口） |
  | reason | string | 是 | 替换原因，必填，写入操作记录 |

- 响应 data：null。替换后新文件 `checkStatus` 置为 `checking`（后端异步校验格式/比特率/响度，mock 3 秒后自动置为 `passed`），旧音频文件被移除。
- 错误情况：
  - 404「歌曲不存在」
  - 400「替换原因必填」
  - 400「请上传新的音频文件」
  - 403「没有替换资源的权限」

## 6. 审核记录 / 操作记录

### auditRecords — 审核记录

- `GET /music/songs/{id}/audit-records`
- 使用页面：src/views/music/components/SongDetailDrawer.vue
- 权限：music:view
- 请求参数（path）：`id` — 歌曲 id
- 响应 data：AuditRecord[]，按时间倒序

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | id | number | 记录 id |
  | status | string | submitted（提交审核）/ approved（通过）/ rejected（驳回） |
  | auditor | string | 审核人（待分配时为「待分配」） |
  | comment | string | 审核意见 |
  | time | string | 时间，格式 `YYYY-MM-DD HH:mm:ss` |

- 错误情况：403「没有查看歌曲的权限」；歌曲 id 不存在时返回空数组（mock 行为，真实后端建议 404，待确认）

### operationRecords — 操作记录

- `GET /music/songs/{id}/operation-records`
- 使用页面：src/views/music/components/SongDetailDrawer.vue
- 权限：music:view
- 请求参数（path）：`id` — 歌曲 id
- 响应 data：OperationRecord[]，按时间倒序

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | id | number | 记录 id |
  | operator | string | 操作人 |
  | action | string | 操作类型：创建 / 编辑 / 删除 / 上架 / 下架 / 提交审核 / 替换资源 / 版权变更 / 批量导入 等 |
  | detail | string | 操作详情描述 |
  | time | string | 时间 |

- 错误情况：403「没有查看歌曲的权限」；歌曲 id 不存在时返回空数组（mock 行为，真实后端建议 404，待确认）

## 7. 版权信息

### copyrightInfo — 查询版权信息

- `GET /music/songs/{id}/copyright`
- 使用页面：src/views/music/components/SongDetailDrawer.vue、src/views/music/components/CopyrightDialog.vue
- 权限：music:view
- 请求参数（path）：`id` — 歌曲 id
- 响应 data：CopyrightInfo | null（未维护时为 null）

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | source | string | 版权来源：原创 / 授权引进 / 代理发行 |
  | licensor | string | 授权方 |
  | scope | string | 授权范围，如「中国大陆信息网络传播权」 |
  | startDate | string | 授权开始日期 |
  | endDate | string \| null | 授权截止日期，null 表示长期 |
  | takedownRequired | boolean | 授权到期是否有下架要求 |
  | remark | string | 备注 |

- 错误情况：403「没有查看歌曲的权限」；歌曲 id 不存在时返回 null（mock 行为，真实后端建议 404，待确认）

### updateCopyright — 更新版权信息

- `PUT /music/songs/{id}/copyright`
- 使用页面：src/views/music/components/CopyrightDialog.vue
- 权限：music:copyright（敏感操作，后端需记录审计日志；mock 中写入歌曲操作记录「版权变更」）
- 请求参数（body）：CopyrightInfo 结构（同上表 7 个字段）
- 响应 data：null。更新后歌曲 `updateTime` / `operator` 同步刷新。
- 错误情况：
  - 404「歌曲不存在」
  - 400「来源、授权方、授权范围为必填项」
  - 403「没有维护版权信息的权限」

---

## 接口清单汇总

| # | 函数 | 方法与路径 | 权限 |
| --- | --- | --- | --- |
| 1 | retrieve | GET /music/songs | music:view |
| 2 | detail | GET /music/songs/{id} | music:view |
| 3 | save | POST /music/songs | music:operate |
| 4 | update | PUT /music/songs/{id} | music:operate |
| 5 | remove | DELETE /music/songs?ids= | music:operate |
| 6 | publish | POST /music/songs/{id}/publish | music:operate |
| 7 | unpublish | POST /music/songs/{id}/unpublish | music:operate |
| 8 | batchPublish | POST /music/songs/batch/publish | music:operate |
| 9 | batchUnpublish | POST /music/songs/batch/unpublish | music:operate |
| 10 | getTaskStatus | GET /music/tasks/{taskId} | 登录即可 |
| 11 | importSongs | POST /music/songs/import | music:import |
| 12 | replaceResource | POST /music/songs/{id}/replace-resource | music:operate |
| 13 | auditRecords | GET /music/songs/{id}/audit-records | music:view |
| 14 | operationRecords | GET /music/songs/{id}/operation-records | music:view |
| 15 | copyrightInfo | GET /music/songs/{id}/copyright | music:view |
| 16 | updateCopyright | PUT /music/songs/{id}/copyright | music:copyright |
