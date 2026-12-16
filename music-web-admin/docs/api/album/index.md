# 专辑管理接口契约

> 对应前端模块 `src/views/album/`（页面路径 `/album`，菜单 id 370，一级菜单单页）。全局约定见 [README](../README.md)。
>
> **权限点（以 mock 实际校验为准）**：`album:view`（查看：列表 / 详情 / 曲目 / 版本 / 校验结果 / 操作记录 / 歌曲下拉）、`album:operate`（资料与曲目维护、展示控制、版本管理、删除、批量操作）、`album:import`（批量导入）。前端路由 meta 注释中提到的 `album:copyright` 在 mock 中未做任何接口校验（待确认是否预留）。

**模块说明**：专辑管理覆盖专辑全生命周期——列表多条件筛选与排序、新建/编辑（含"提交展示"触发的完整性检查）、删除、单张与批量的展示/隐藏控制、曲目管理（关联、移除、排序）、版本组管理与主版本切换、完整性检查与关联校验、批量导入（异步任务 + 错误行重试）、操作记录查看。批量展示 / 批量隐藏 / 批量校验 / 批量导入均为**异步任务**：提交返回 `taskId` → 前端轮询任务状态 → 完成后展示结果与失败明细。

**业务规则摘要**（展示流转，mock `showBlockReason` 实现）：

- 专辑状态 `draft`（草稿）/ `published`（已提交）；展示状态 `hidden` / `visible`。
- 仅"已提交 + 完整性检查通过（completenessStatus=complete）"的专辑允许展示；否则返回拦截文案。
- 提交展示（`submitForShow=true`）时触发完整性检查，不通过则落库为草稿并返回 400 + 汇总文案。

**通用错误**（所有接口均可能返回，下文不再重复）：401 未登录（`requireAuth`）、403 无对应权限（文案见各接口"错误情况"）、404 资源不存在。

---

## 一、专辑列表页（src/views/album/index.vue）

列表查询、删除、单张展示/隐藏切换、批量展示/隐藏/校验（均为异步任务）。

### retrieve — 分页查询专辑列表
- `GET /api/album/albums`
- 使用页面：src/views/album/index.vue
- 权限：`album:view`（无权限：403「没有查看专辑的权限」）
- 请求参数（query）：
  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | page | number | 否 | 页码，从 1 开始，默认 1（注意：本模块用 `page` 而非全局的 `pageNum`） |
  | pageSize | number | 否 | 每页条数，默认 10，上限 100 |
  | sortField | string | 否 | 排序字段，默认 `updateTime` |
  | sortOrder | 'ASC' \| 'DESC' | 否 | 排序方向，默认 `DESC` |
  | name | string | 否 | 专辑名，模糊匹配（忽略大小写） |
  | artist | string | 否 | 所属歌手名，模糊匹配任一歌手名 |
  | releaseDateStart | string | 否 | 发行日期范围起（YYYY-MM-DD，含边界） |
  | releaseDateEnd | string | 否 | 发行日期范围止（YYYY-MM-DD，含边界） |
  | albumType | string | 否 | 专辑类型，精确匹配：录音室专辑 / EP / 单曲 / 精选辑 / Live 现场辑 |
  | versionType | string | 否 | 版本类型，精确匹配：标准版 / 豪华版 / 纪念版 / 黑胶版 / 数字版 |
  | status | 'draft' \| 'published' | 否 | 专辑状态：草稿 / 已提交 |
  | completeness | 'complete' \| 'missing' \| 'broken' | 否 | 完整性状态：完整 / 缺失必填项 / 关联异常 |
  | createTimeStart | string | 否 | 创建日期范围起（YYYY-MM-DD，按当日 00:00:00 起过滤） |
  | createTimeEnd | string | 否 | 创建日期范围止（YYYY-MM-DD，按当日 23:59:59 止过滤） |
- 响应 data：`Paged<Album>`（本模块分页结构为 `{ list, total, page, pageSize }`），Album 字段：
  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | id | number | 专辑 ID |
  | name | string | 专辑名（全局唯一，见创建接口 409） |
  | cover | string | 封面地址（可为空串，列表显示首字占位封面） |
  | artistIds | number[] | 所属歌手 ID 列表 |
  | artistNames | string[] | 所属歌手名（冗余字段，后端根据 artistIds 维护） |
  | releaseDate | string | 发行日期，YYYY-MM-DD |
  | albumType | string | 专辑类型 |
  | versionType | string | 版本类型 |
  | language | string | 语言：国语 / 粤语 / 英语 / 日语 / 韩语 |
  | company | string | 唱片公司 |
  | copyright | string | 版权信息 |
  | description | string | 专辑简介 |
  | status | 'draft' \| 'published' | 专辑状态 |
  | visibility | 'visible' \| 'hidden' | 展示状态：展示中 / 已隐藏 |
  | groupKey | string | 版本组标识（同组互为版本；独立专辑为自身名称） |
  | isMain | boolean | 是否本版本组主版本 |
  | trackCount | number | 曲目数（由关联明细实时计算） |
  | completenessStatus | 'complete' \| 'missing' \| 'broken' | 完整性状态（实时计算） |
  | createTime | string | 创建时间（YYYY-MM-DD HH:mm:ss） |
  | updateTime | string | 最近更新时间 |
  | operator | string | 最近操作人（用户名） |
- 错误情况：无特殊业务错误（仅通用 403）。

### remove — 删除专辑（支持批量）
- `DELETE /api/album/albums`
- 使用页面：src/views/album/index.vue
- 权限：`album:operate`（无权限：403「没有删除专辑的权限」）
- 请求参数（query）：
  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | ids | string | 是 | 专辑 ID，逗号分隔（如 `1,2,3`） |
- 响应 data：`null`（仅 code=200）
- 说明：删除时同步删除该专辑的曲目关联，并移除歌手模块中的反向"参与专辑"关系；不存在的 ID 静默跳过，不报错。
- 错误情况：
  - 400「请选择要删除的专辑」：ids 为空或全部非法。

### updateVisibility — 切换单个专辑展示状态
- `PUT /api/album/albums/{id}/visibility`
- 使用页面：src/views/album/index.vue
- 权限：`album:operate`（无权限：403「没有切换展示状态的权限」）
- 路径参数：id — 专辑 ID
- 请求参数（body，JSON）：
  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | visible | boolean | 是 | true 展示 / false 隐藏 |
- 响应 data：`null`
- 错误情况：
  - 404「专辑不存在」
  - 400（展示时业务拦截，文案原样返回给前端展示）：
    - 「草稿状态不可展示，请先在编辑中"提交展示"」（status=draft）
    - 「完整性检查不通过，禁止展示（关联异常）」或「完整性检查不通过，禁止展示（缺失：封面、简介、…）」（completenessStatus≠complete）
  - 隐藏无业务限制。

### batchShow — 批量展示（异步任务）
- `POST /api/album/albums/batch/show`
- 使用页面：src/views/album/index.vue
- 权限：`album:operate`（无权限：403「没有批量展示操作的权限」）
- 请求参数（body，JSON）：
  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | ids | number[] | 是 | 要展示的专辑 ID 列表 |
- 响应 data：
  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | taskId | string | 异步任务 ID，用于轮询 getTaskStatus |
- 说明：任务完成时逐张执行与 updateVisibility 相同的校验；草稿 / 完整性不通过 / 不存在的专辑被跳过并计入失败明细 `failures`（`{id, name, reason}`），reason 文案同上。
- 错误情况：
  - 400「请选择要操作的专辑」：ids 为空。

### batchHide — 批量隐藏（异步任务）
- `POST /api/album/albums/batch/hide`
- 使用页面：src/views/album/index.vue
- 权限：`album:operate`（无权限：403「没有批量展示操作的权限」，与批量展示共用）
- 请求参数（body，JSON）：同 batchShow（`ids: number[]`）。
- 响应 data：同 batchShow（`{ taskId }`）。
- 说明：已是隐藏状态的专辑计入失败，reason「已是隐藏状态，无需重复操作」。
- 错误情况：
  - 400「请选择要操作的专辑」：ids 为空。

### batchValidate — 批量校验（异步任务，只读）
- `POST /api/album/albums/batch/validate`
- 使用页面：src/views/album/index.vue
- 权限：`album:operate`（无权限：403「没有批量校验的权限」）
- 请求参数（body，JSON）：
  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | ids | number[] | 是 | 要校验的专辑 ID 列表 |
- 响应 data：`{ taskId }`（同 batchShow）。
- 说明：任务完成时对每张专辑汇总完整性缺失项 + 关联校验问题，写入任务状态的 `checkResults`（见 getTaskStatus）；不修改任何数据。
- 错误情况：
  - 400「请选择要校验的专辑」：ids 为空。

---

## 二、异步任务状态轮询（共用）

批量展示 / 批量隐藏 / 批量校验 / 批量导入四类任务的统一查询入口。前端通过 composable `src/views/album/composables/useAlbumTaskPolling.ts` 轮询，页面使用方：src/views/album/index.vue（批量操作）、src/views/album/components/BatchImportDialog.vue（导入）。

### getTaskStatus — 查询异步任务状态
- `GET /api/album/tasks/{taskId}`
- 使用页面：src/views/album/index.vue、src/views/album/components/BatchImportDialog.vue（经 useAlbumTaskPolling）
- 权限：仅需登录（mock 未做权限点校验）
- 路径参数：taskId — 任务提交时返回的任务 ID
- 请求参数：无
- 响应 data：`AlbumTaskStatus`
  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | taskId | string | 任务 ID |
  | status | 'processing' \| 'success' \| 'failed' | 任务状态 |
  | progress | number | 进度 0~100 |
  | successCount | number | 成功条数（processing 期间为 0） |
  | failCount | number | 失败条数 |
  | failures | Array<{ id, name, reason }> | 失败明细（批量展示/隐藏）：专辑 ID、专辑名、失败原因文案 |
  | importResult | ImportResult \| null | 导入结果（仅导入任务返回）：`{ total, successCount, failCount, errors: [{ row, name, message }] }`，row 为文件行号 |
  | checkResults | AlbumCheckResult[] \| null | 批量校验结果（仅校验任务返回）：每项 `{ albumId, albumName, completenessStatus, issues: string[] }`，issues 为"检查项：明细"文案数组 |
  | failureFileUrl | string \| null | 失败明细下载地址（无失败时为 null） |
- 错误情况：
  - 404「任务不存在」：taskId 非法或已过期。

---

## 三、专辑表单（新建 / 编辑抽屉 src/views/album/components/AlbumFormDrawer.vue）

### save — 创建专辑
- `POST /api/album/albums`
- 使用页面：src/views/album/components/AlbumFormDrawer.vue
- 权限：`album:operate`（无权限：403「没有创建专辑的权限」）
- 请求参数（body，JSON）— `AlbumFormPayload`：
  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | name | string | 是 | 专辑名（全局唯一） |
  | cover | string | 否 | 封面地址 |
  | releaseDate | string | 否 | 发行日期 YYYY-MM-DD |
  | description | string | 否 | 专辑简介（完整性检查要求 ≥10 字） |
  | artistIds | number[] | 否 | 所属歌手 ID 列表 |
  | albumType | string | 否 | 专辑类型，默认「录音室专辑」 |
  | versionType | string | 否 | 版本类型，默认「标准版」 |
  | language | string | 否 | 语言，默认「国语」 |
  | company | string | 否 | 唱片公司 |
  | copyright | string | 否 | 版权信息 |
  | visibility | 'visible' \| 'hidden' | 否 | 期望展示状态；新建时实际落库固定为 hidden，仅提交展示且完整性通过后才变为 visible |
  | submitForShow | boolean | 否 | false 保存草稿；true 保存并提交展示（触发完整性检查） |
- 响应 data：
  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | id | number | 新建专辑 ID |
- 说明：新建专辑初始为草稿、隐藏、独立版本组（groupKey=专辑名，isMain=true）。`submitForShow=true` 且完整性不通过时，**专辑仍会落库为草稿**（便于逐项修正），同时返回 400 与缺失项汇总文案。
- 错误情况：
  - 400「专辑名称为必填项」：name 为空
  - 409「专辑「{name}」已存在」：专辑名重复
  - 400（完整性检查拦截）：summary 文案，如「缺失必填项：封面、简介、唱片公司、版权信息、发行日期、曲目，修正后才能提交展示」；存在失效关联时为「关联异常：N 首曲目引用已删除或不存在的歌曲，请修正后重新检查」（新建场景一般不会出现关联异常）

### update — 修改专辑
- `PUT /api/album/albums/{id}`
- 使用页面：src/views/album/components/AlbumFormDrawer.vue
- 权限：`album:operate`（无权限：403「没有编辑专辑的权限」）
- 路径参数：id — 专辑 ID
- 请求参数（body，JSON）：同 save 的 `AlbumFormPayload`；所有字段均可选，缺省时保留原值。
- 响应 data：`null`
- 说明：独立专辑（groupKey=旧专辑名）改名时同步更新 groupKey。`submitForShow=true` 且当前为草稿时触发完整性检查：字段先落库，不通过则保持草稿并返回 400；通过则 status→published、visibility→visible。已提交专辑再次提交不做重复流转。
- 错误情况：
  - 404「专辑不存在」
  - 400（提交展示被完整性检查拦截）：summary 文案同 save。

---

## 四、专辑详情（详情抽屉 src/views/album/components/AlbumDetailDrawer.vue）

### detail — 专辑详情
- `GET /api/album/albums/{id}`
- 使用页面：src/views/album/components/AlbumDetailDrawer.vue
- 权限：`album:view`（无权限：403「没有查看专辑的权限」）
- 路径参数：id — 专辑 ID
- 请求参数：无
- 响应 data：`AlbumDetail` = Album 全部字段（见 retrieve）+：
  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | auditRecords | AuditRecord[] | 提交展示检查记录（新记录在前）：`{ id, status: 'submitted'\|'passed'\|'blocked', checker, comment, time }`；checker 为「完整性检查服务」，passed/blocked 的 comment 为检查汇总文案 |
- 错误情况：
  - 404「专辑不存在」

### getOperationRecords — 专辑操作记录
- `GET /api/album/albums/{id}/operation-records`
- 使用页面：src/views/album/components/AlbumDetailDrawer.vue
- 权限：`album:view`（无权限：403「没有查看专辑的权限」）
- 路径参数：id — 专辑 ID
- 请求参数：无
- 响应 data：`OperationRecord[]`（新记录在前）
  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | id | number | 记录 ID |
  | operator | string | 操作人（用户名） |
  | action | string | 操作类型：创建 / 编辑 / 提交展示 / 展示 / 隐藏 / 删除 / 关联曲目 / 移除曲目 / 保存排序 / 版本调整 / 批量导入 等 |
  | detail | string | 操作明细文案（如「创建专辑「xx」」「关联歌曲「yy」为第 3 轨」） |
  | time | string | 操作时间（YYYY-MM-DD HH:mm:ss） |
- 错误情况：
  - 404「专辑不存在」

---

## 五、专辑歌曲管理（曲目管理弹窗 src/views/album/components/AlbumSongDialog.vue）

### getSongs — 曲目列表
- `GET /api/album/albums/{id}/songs`
- 使用页面：src/views/album/components/AlbumSongDialog.vue、src/views/album/components/AlbumDetailDrawer.vue
- 权限：`album:view`（无权限：403「没有查看专辑的权限」）
- 路径参数：id — 专辑 ID
- 请求参数：无
- 响应 data：`AlbumSong[]`（按 orderNo 升序）
  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | songId | number | 歌曲 ID（歌曲管理域） |
  | songName | string | 歌曲名 |
  | artistNames | string[] | 演唱歌手名（来自歌曲库） |
  | durationSec | number | 时长（秒） |
  | status | string | 歌曲当前状态（来自歌曲管理域，如 online / approved 等） |
  | orderNo | number | 曲目序号，从 1 开始（移除曲目后可能断档） |
- 错误情况：
  - 404「专辑不存在」

### addSong — 新增关联曲目
- `POST /api/album/albums/{id}/songs`
- 使用页面：src/views/album/components/AlbumSongDialog.vue
- 权限：`album:operate`（无权限：403「没有维护曲目的权限」）
- 路径参数：id — 专辑 ID
- 请求参数（body，JSON）：
  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | songId | number | 是 | 要关联的歌曲 ID |
- 响应 data：`null`
- 说明：追加到曲目列表末尾，序号 = 现有最大序号 + 1。
- 错误情况：
  - 404「专辑不存在」
  - 404「歌曲不存在或已删除」：songId 无效或歌曲已删除
  - 409「歌曲「{name}」已在曲目列表中」：重复关联同一歌曲

### removeSong — 移除关联曲目
- `DELETE /api/album/albums/{id}/songs/{songId}`
- 使用页面：src/views/album/components/AlbumSongDialog.vue
- 权限：`album:operate`（无权限：403「没有维护曲目的权限」）
- 路径参数：id — 专辑 ID；songId — 歌曲 ID
- 请求参数：无
- 响应 data：`null`
- 说明：剩余曲目序号保持不变（可能产生断档，由完整性检查"曲目序号"项提示）。
- 错误情况：
  - 404「专辑不存在」
  - 404「该专辑未关联此歌曲」

### updateSongOrder — 保存曲目排序
- `PUT /api/album/albums/{id}/songs/order`
- 使用页面：src/views/album/components/AlbumSongDialog.vue
- 权限：`album:operate`（无权限：403「没有维护曲目的权限」）
- 路径参数：id — 专辑 ID
- 请求参数（body，JSON）：
  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | songIds | number[] | 是 | 目标顺序的歌曲 ID 列表（全量） |
- 响应 data：`null`
- 说明：后端校验 songIds 与现有曲目集合一致且无重复后，按 1..N 重新连续编号。
- 错误情况：
  - 404「专辑不存在」
  - 400「曲目序号存在重复或与当前曲目不一致，请调整后重试」：songIds 有重复、数量不符或包含未关联的歌曲

---

## 六、版本管理（版本弹窗 src/views/album/components/VersionDialog.vue；详情抽屉亦调用 getVersions）

### getVersions — 版本组信息
- `GET /api/album/albums/{id}/versions`
- 使用页面：src/views/album/components/VersionDialog.vue、src/views/album/components/AlbumDetailDrawer.vue
- 权限：`album:view`（无权限：403「没有查看专辑的权限」）
- 路径参数：id — 专辑 ID
- 请求参数：无
- 响应 data：`VersionGroup`
  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | groupKey | string | 版本组标识 |
  | versions | AlbumVersionSummary[] | 同组全部版本；主版本在前，其余按 albumId 升序 |
  - AlbumVersionSummary：
    | 字段 | 类型 | 说明 |
    | --- | --- | --- |
    | albumId | number | 版本专辑 ID |
    | name | string | 专辑名 |
    | versionType | string | 版本类型 |
    | releaseDate | string | 发行日期 YYYY-MM-DD |
    | isMain | boolean | 是否主版本 |
    | trackCount | number | 曲目数 |
    | tracks | Array<{ orderNo, songName }> | 该版本曲目（orderNo 升序），用于版本间差异对比 |
- 错误情况：
  - 404「专辑不存在」

### setMainVersion — 设置为版本组主版本
- `PUT /api/album/albums/{id}/main-version`
- 使用页面：src/views/album/components/VersionDialog.vue
- 权限：`album:operate`（无权限：403「没有维护版本的权限」）
- 路径参数：id — 专辑 ID
- 请求参数：无
- 响应 data：`null`
- 说明：同组仅一个主版本——先清除组内其余 isMain，再设置当前专辑；组内每张专辑均写入"版本调整"操作记录。
- 错误情况：
  - 404「专辑不存在」
  - 400「该专辑已是本版本组的主版本」

---

## 七、完整性检查（弹窗 src/views/album/components/CompletenessDialog.vue；详情抽屉亦调用）

### checkCompleteness — 完整性检查结果
- `GET /api/album/albums/{id}/completeness`
- 使用页面：src/views/album/components/CompletenessDialog.vue、src/views/album/components/AlbumDetailDrawer.vue
- 权限：`album:view`（无权限：403「没有查看专辑的权限」）
- 路径参数：id — 专辑 ID
- 请求参数：无
- 响应 data：`CompletenessResult`
  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | status | 'complete' \| 'missing' \| 'broken' | 整体状态：关联异常 > 缺失必填项 > 完整 |
  | items | CompletenessItem[] | 检查项列表，`{ key, label, status: 'pass'\|'missing'\|'error', detail }` |
  | summary | string | 汇总文案（弹窗顶部提示，同时用于提交展示拦截的 400 message） |
- 说明：共 8 个检查项（key / label）：封面 cover（未上传→missing）、简介 description（不足 10 字→missing）、唱片公司 company（缺失→missing）、版权信息 copyright（缺失→missing）、发行日期 releaseDate（未填→missing）、曲目 songs（未关联→missing）、曲目序号 order（非 1..N 连续→missing）、关联歌曲 relation（引用歌曲已删除/不存在→error）。detail 为对应明细文案（如「缺失：请上传专辑封面」「序号存在重复或断档，请在曲目管理中调整后保存排序」）。资料或曲目变更后实时计算。
- 错误情况：
  - 404「专辑不存在」

---

## 八、关联校验（弹窗 src/views/album/components/RelationValidateDialog.vue；详情抽屉亦调用）

### validateRelations — 关联校验结果
- `GET /api/album/albums/{id}/validation`
- 使用页面：src/views/album/components/RelationValidateDialog.vue、src/views/album/components/AlbumDetailDrawer.vue
- 权限：`album:view`（无权限：403「没有查看专辑的权限」）
- 路径参数：id — 专辑 ID
- 请求参数：无
- 响应 data：`ValidationResult`
  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | status | 'pass' \| 'warning' \| 'error' | 整体状态：存在 error→error；否则存在 warning→warning；否则 pass |
  | items | ValidationItem[] | 校验项列表，`{ key, label, status: 'pass'\|'warning'\|'error', message, suggestion }` |
  | checkedAt | string | 校验时间（YYYY-MM-DD） |
- 说明：共 5 个校验项（key / label）：所属歌手 artist（歌手不存在→error；资料未审核通过→warning）、曲目引用 song（已删除/不存在→error；未上架→warning）、歌手反向关联 reverse（歌手未建立"参与专辑"关系→warning）、封面 cover（未上传→warning）、发行日期 releaseDate（未填→warning；晚于今天→warning 预售提示）。每项携带 message（问题描述）与 suggestion（处理建议）。
- 错误情况：
  - 404「专辑不存在」

---

## 九、歌曲下拉选项（曲目管理弹窗复用）

### getSongOptions — 可关联歌曲候选
- `GET /api/album/song-options`
- 使用页面：src/views/album/components/AlbumSongDialog.vue
- 权限：`album:view`（无权限：403「没有查看专辑的权限」）
- 请求参数：无
- 响应 data：`SongOption[]`（来自歌曲管理域，仅"审核通过 / 已上架"状态的歌曲）
  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | id | number | 歌曲 ID（关联时作为 addSong 的 songId） |
  | name | string | 歌曲名 |
  | artistNames | string[] | 演唱歌手名 |
  | albumName | string | 歌曲所属专辑名（歌曲库冗余字段） |
  | durationSec | number | 时长（秒） |
  | status | string | 歌曲状态（online / approved） |
- 错误情况：无特殊业务错误（仅通用 403）。

---

## 十、批量导入（导入弹窗 src/views/album/components/BatchImportDialog.vue）

### importAlbums — 批量导入专辑（异步任务）
- `POST /api/album/albums/import`
- 使用页面：src/views/album/components/BatchImportDialog.vue
- 权限：`album:import`（无权限：403「没有批量导入的权限」）
- 请求参数（body，JSON）：
  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | fileName | string | 否 | 导入文件名（前端仅传文件名，文件解析由后端完成），默认 `albums.xlsx` |
  | retryRows | number[] | 否 | 失败重试模式：仅重新导入上次失败的文件行号，不重复导入已成功行 |
- 响应 data：`{ taskId }`（轮询见 getTaskStatus；完成后 `importResult` 携带明细）
- 说明：成功行生成**草稿专辑**（无曲目 → completenessStatus=missing，visibility=hidden，groupKey=专辑名），默认语言「国语」、类型「录音室专辑」、版本「标准版」，并写入「批量导入」操作记录；错误行明细 `{ row, name, message }`（row 为文件行号）。
- 错误情况：
  - 仅通用 403；行级错误不使接口失败，而是体现在 importResult.errors 中。mock 示例文案：「发行日期格式错误，应为 YYYY-MM-DD」「专辑名称为空」（实际后端按解析结果返回）。
