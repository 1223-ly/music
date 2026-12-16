# 歌手管理接口契约

> 对应前端模块 `src/views/artist/`（页面路径 `/artist`，菜单 id 360，权限 `artist:view` 查看 / `artist:operate` 资料与关联维护、审核、删除 / `artist:import` 批量导入与批量调整标签 / `artist:category` 分类维护——以 mock 实际校验为准）。
> 全局约定见 [README](../README.md)。

**模块说明**：歌手管理覆盖歌手全生命周期，包括歌手资料的分页查询与多条件筛选、新建 / 编辑 / 删除、资料审核流（草稿 → 待审核 → 通过 / 驳回）、展示状态控制、别名与检索词维护、歌曲 / 专辑关联关系、分类字典维护，以及批量调整标签与批量导入两类异步任务。前端 API 定义在 `src/api/artist.ts`，域类型契约在 `src/views/artist/types.ts`，状态机规则在 `src/views/artist/constants.ts`。

**本模块通用规则（后端必须实现）**：

- **状态机**：`draft / rejected → pending`（提交审核）→ `approved / rejected`（审核）；仅 `approved` 可设为"展示中"；`pending`（待审核）的歌手资料锁定，不可编辑、不可维护别名、不可删除；批量调整标签时 `pending` 的歌手跳过并计入失败。
- **别名联动**：`stage` 类型别名即歌手艺名（`stageName`），别名更新 / 资料编辑时双向同步。
- **主唱约束**：每首被关联的歌曲在全系统内必须至少有一个"主唱"（`lead`）关联，解除或降级最后一个主唱时后端拦截。
- **计数自洽**：歌手的 `songCount` / `albumCount`、分类的 `artistCount` 由后端根据关联明细 / 引用关系实时计算。
- **本模块分页结构**：列表接口响应 `data` 为 `{ list, total, page, pageSize }`（比全局 `PageResult` 多回传 `page` / `pageSize`，后端请按此实现）。
- **异步任务**：批量打标与批量导入为异步任务模式——提交接口返回 `taskId`，前端通过 `GET artist/tasks/{taskId}` 轮询，任务完成（`progress=100`）时落库并返回结果明细。

---

## 一、歌手列表页（index.vue）

列表页整体：筛选栏 `ArtistFilter.vue`、表格 `ArtistTable.vue`（数据由 `index.vue` 统一请求）。

### retrieve — 分页查询歌手列表
- `GET /api/artist/artists`
- 使用页面：src/views/artist/index.vue
- 权限：artist:view
- 请求参数（query）：
  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | page | number | 否 | 页码，默认 1，最小 1 |
  | pageSize | number | 否 | 每页条数，默认 10，最小 1、最大 100 |
  | sortField | string | 否 | 排序字段，默认 `updateTime`；按歌手对象字段排序 |
  | sortOrder | `'ASC' \| 'DESC'` | 否 | 排序方向，默认 `DESC` |
  | name | string | 否 | 姓名模糊搜索（忽略大小写） |
  | stageName | string | 否 | 艺名模糊搜索（忽略大小写） |
  | alias | string | 否 | 别名模糊搜索，匹配该歌手全部别名 / 检索词（含艺名、曾用名、英文名等） |
  | pinyin | string | 否 | 拼音 / 首字母模糊搜索，仅匹配 `type=pinyin` 或 `type=initial` 的检索词 |
  | region | string | 否 | 地区精确匹配（可选值：中国大陆 / 中国台湾 / 中国香港 / 日本 / 韩国 / 欧美 / 东南亚） |
  | category | number | 否 | 分类 ID，匹配 `categoryIds` 包含该 ID 的歌手 |
  | auditStatus | `'draft' \| 'pending' \| 'approved' \| 'rejected'` | 否 | 资料审核状态精确匹配 |
  | visibility | `'visible' \| 'hidden'` | 否 | 展示状态精确匹配 |
  | createTimeStart | string | 否 | 创建时间起始（`YYYY-MM-DD`，按 `>= 起始日 00:00:00` 过滤） |
  | createTimeEnd | string | 否 | 创建时间截止（`YYYY-MM-DD`，按 `<= 截止日 23:59:59` 过滤） |
- 响应 data：`Paged<Artist>`（`{ list, total, page, pageSize }`），`Artist` 字段：
  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | id | number | 歌手 ID |
  | name | string | 姓名（本名） |
  | stageName | string | 艺名（与 stage 类型别名联动） |
  | avatar | string | 头像地址（可为空串，前端显示首字头像） |
  | region | string | 地区 |
  | gender | `0 \| 1 \| 2` | 性别：1 男 / 2 女 / 0 组合或未说明 |
  | birthday | string | 出生日期 `YYYY-MM-DD`，可为空串 |
  | debutDate | string | 出道时间 `YYYY-MM-DD`，可为空串 |
  | company | string | 所属公司 / 厂牌 |
  | tags | string[] | 风格标签（多选，可自定义） |
  | description | string | 简介 |
  | categoryIds | number[] | 关联分类 ID 列表 |
  | categoryNames | string[] | 分类名冗余字段（后端维护，列表展示用） |
  | auditStatus | `'draft' \| 'pending' \| 'approved' \| 'rejected'` | 资料审核状态 |
  | visibility | `'visible' \| 'hidden'` | 展示状态 |
  | songCount | number | 关联歌曲数（后端按关联明细计算） |
  | albumCount | number | 关联专辑数（后端按关联明细计算） |
  | createTime | string | 创建时间（`YYYY-MM-DD HH:mm:ss`） |
  | updateTime | string | 最近更新时间 |
  | operator | string | 最近操作人（用户名） |
  | lastAuditComment | string（可选） | 最近一次审核意见（驳回原因等），仅审核相关状态有值 |
  > 列表不返回 `aliases` / `auditRecords` / `operationRecords`（详情与记录走独立接口）。
- 错误情况：403 `没有查看歌手的权限`。

### remove — 批量删除歌手
- `DELETE /api/artist/artists?ids=1,2,3`
- 使用页面：src/views/artist/index.vue
- 权限：artist:operate
- 请求参数（query）：
  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | ids | string | 是 | 歌手 ID 列表，逗号分隔（前端传 `ids.join(',')`） |
- 响应 data：`null`
- 错误情况：
  - 400 `请选择要删除的歌手`（ids 解析后为空）
  - 400 `以下歌手待审核中，不可删除：{歌手名1、歌手名2}`（"待审核"资料锁定，整体拦截，不部分删除）
  - 403 `没有删除歌手的权限`

### updateVisibility — 切换展示状态
- `PUT /api/artist/artists/{id}/visibility`
- 使用页面：src/views/artist/index.vue
- 权限：artist:operate
- 请求参数（body）：
  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | visible | boolean | 是 | true 展示中 / false 已隐藏 |
- 响应 data：`null`
- 错误情况：
  - 404 `歌手不存在`
  - 400 `仅"审核通过"的歌手可设为展示中`（visible=true 且当前 `auditStatus !== 'approved'`）
  - 403 `没有切换展示状态的权限`
- 副作用：更新 `updateTime`，写操作记录（动作"展示" / "隐藏"）。

---

## 二、歌手表单抽屉（ArtistFormDrawer.vue）

### save — 创建歌手
- `POST /api/artist/artists`
- 使用页面：src/views/artist/components/ArtistFormDrawer.vue
- 权限：artist:operate
- 请求参数（body，`ArtistFormPayload`）：
  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | name | string | 是 | 姓名（本名）；后端非空校验 |
  | stageName | string | 否 | 艺名；为空时后端取 `name` |
  | avatar | string | 否 | 头像地址，默认空串 |
  | description | string | 否 | 简介 |
  | region | string | 是 | 地区；后端非空校验 |
  | gender | `0 \| 1 \| 2` | 否 | 性别，默认 1 |
  | birthday | string | 否 | 出生日期 `YYYY-MM-DD` |
  | debutDate | string | 否 | 出道时间 `YYYY-MM-DD` |
  | company | string | 否 | 所属公司 / 厂牌 |
  | tags | string[] | 否 | 风格标签，默认 `[]` |
  | categoryIds | number[] | 否 | 关联分类 ID，默认 `[]` |
  | visibility | `'visible' \| 'hidden'` | 否 | 新建时后端强制置为 `hidden`（新建不可能审核通过） |
  | submitForReview | boolean | 是 | false 保存草稿（`auditStatus=draft`）；true 保存并提交审核（`auditStatus=pending`，并生成一条"已提交"审核记录） |
- 响应 data：`{ id: number }`（新歌手 ID）
- 错误情况：
  - 400 `歌手姓名与地区为必填项`
  - 409 `歌手「{name}」已存在，可检查别名是否重复`（同名歌手唯一性校验）
  - 403 `没有创建歌手的权限`

### update — 修改歌手资料
- `PUT /api/artist/artists/{id}`
- 使用页面：src/views/artist/components/ArtistFormDrawer.vue
- 权限：artist:operate
- 请求参数：路径 `id`（歌手 ID）；body 同 `ArtistFormPayload`（见 save）。补充说明：
  - `visibility` 由后端校验"仅审核通过的歌手可设为展示中"，否则一律置 `hidden`。
  - `submitForReview=true` 时仅 `draft / rejected` 状态可重新提交审核（进入 `pending`、清空 `lastAuditComment`、强制 `hidden`）；其余状态仅保存资料。
- 响应 data：`null`
- 错误情况：
  - 404 `歌手不存在`
  - 400 `"待审核"的歌手资料已锁定，请先完成审核再编辑`（`auditStatus === 'pending'` 时拒绝编辑）
  - 400 `仅"审核通过"的歌手可设为展示中`
  - 403 `没有编辑歌手的权限`
- 副作用：更新 `updateTime`；艺名改动会同步 `stage` 类型别名的名称；写操作记录（动作"编辑"或"提交审核"）。

---

## 三、歌手详情抽屉（ArtistDetailDrawer.vue）

详情抽屉含"基础信息 / 关联歌曲 / 关联专辑 / 审核记录 / 操作记录"多个页签；歌曲、专辑关联数据分别复用第四、五组的接口。

### detail — 歌手详情
- `GET /api/artist/artists/{id}`
- 使用页面：src/views/artist/components/ArtistDetailDrawer.vue、src/views/artist/components/ArtistAliasDialog.vue
- 权限：artist:view
- 请求参数：路径 `id`（歌手 ID）。
- 响应 data：`ArtistDetail` = `Artist`（字段见 retrieve）+ `aliases: ArtistAlias[]`：
  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | aliases[].id | number | 别名 ID |
  | aliases[].type | `'stage' \| 'alias' \| 'former' \| 'english' \| 'pinyin' \| 'initial'` | 类型：艺名 / 别名 / 曾用名 / 英文名 / 拼音 / 首字母 |
  | aliases[].name | string | 别名 / 检索词内容 |
  | aliases[].isPrimary | boolean | 主别名（检索首选展示名，同一歌手最多一个） |
- 错误情况：404 `歌手不存在`；403 `没有查看歌手的权限`。

### getAuditRecords — 审核记录
- `GET /api/artist/artists/{id}/audit-records`
- 使用页面：src/views/artist/components/ArtistDetailDrawer.vue
- 权限：artist:view
- 请求参数：路径 `id`（歌手 ID）。
- 响应 data：`AuditRecord[]`，按时间倒序（unshift）：
  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | id | number | 记录 ID |
  | status | `'submitted' \| 'approved' \| 'rejected'` | 提交审核 / 审核通过 / 驳回 |
  | auditor | string | 审核人（提交记录为"待分配"） |
  | comment | string | 审核意见（通过可为"资料完整，审核通过"，提交记录为"等待审核队列分配"） |
  | time | string | 时间（`YYYY-MM-DD HH:mm:ss`） |
- 错误情况：404 `歌手不存在`；403 `没有查看歌手的权限`。

### getOperationRecords — 操作记录
- `GET /api/artist/artists/{id}/operation-records`
- 使用页面：src/views/artist/components/ArtistDetailDrawer.vue
- 权限：artist:view
- 请求参数：路径 `id`（歌手 ID）。
- 响应 data：`OperationRecord[]`，按时间倒序：
  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | id | number | 记录 ID |
  | operator | string | 操作人（用户名） |
  | action | string | 动作名（创建 / 编辑 / 提交审核 / 审核通过 / 审核驳回 / 展示 / 隐藏 / 关联歌曲 / 调整关联 / 解除关联 / 关联专辑 / 调整关系 / 更新别名 / 批量标签 / 批量导入 等） |
  | detail | string | 操作详情（中文描述） |
  | time | string | 时间（`YYYY-MM-DD HH:mm:ss`） |
- 错误情况：404 `歌手不存在`；403 `没有查看歌手的权限`。

---

## 四、歌手歌曲管理（关联歌曲弹窗）

### getSongs — 关联歌曲列表
- `GET /api/artist/artists/{id}/songs`
- 使用页面：src/views/artist/components/ArtistSongDialog.vue、src/views/artist/components/ArtistDetailDrawer.vue
- 权限：artist:view
- 请求参数：路径 `id`（歌手 ID）。
- 响应 data：`ArtistSongRelation[]`：
  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | songId | number | 歌曲 ID（来自歌曲管理域） |
  | songName | string | 歌曲名（冗余） |
  | albumName | string | 所属专辑名（冗余） |
  | durationSec | number | 时长（秒） |
  | status | string | 歌曲当前状态（来自歌曲管理域，如 online / approved） |
  | relation | `'lead' \| 'collab' \| 'feat'` | 关联类型：主唱 / 合作 / feat. |
- 错误情况：404 `歌手不存在`；403 `没有查看歌手的权限`。

### addSongRelation — 新增关联歌曲
- `POST /api/artist/artists/{id}/songs`
- 使用页面：src/views/artist/components/ArtistSongDialog.vue
- 权限：artist:operate
- 请求参数（body）：
  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | songId | number | 是 | 歌曲 ID（候选见 getSongOptions） |
  | relation | `'lead' \| 'collab' \| 'feat'` | 否 | 关联类型，后端默认 `collab` |
- 响应 data：`null`
- 错误情况：
  - 400 `关联关系不合法`（relation 不在三个枚举内）
  - 404 `歌曲不存在` / 404 `歌手不存在`
  - 409 `歌曲「{歌名}」已关联该歌手`（重复关联）
  - 403 `没有维护关联歌曲的权限`
- 副作用：重算 `songCount`、更新 `updateTime`、写操作记录。

### updateSongRelation — 调整关联关系
- `PUT /api/artist/artists/{id}/songs/{songId}`
- 使用页面：src/views/artist/components/ArtistSongDialog.vue
- 权限：artist:operate
- 请求参数：路径 `id`（歌手 ID）、`songId`（歌曲 ID）；body：
  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | relation | `'lead' \| 'collab' \| 'feat'` | 是 | 新关联类型 |
- 响应 data：`null`
- 错误情况：
  - 404 `该歌手未关联此歌曲` / 404 `歌手不存在`
  - 400 `关联关系不合法`
  - 400 `歌曲「{歌名}」当前仅有此歌手作为主唱，请先为歌曲指定其他主唱`（把最后一个 lead 降级时拦截，主唱数跨全部歌手统计）
  - 403 `没有维护关联歌曲的权限`

### removeSongRelation — 解除歌曲关联
- `DELETE /api/artist/artists/{id}/songs/{songId}`
- 使用页面：src/views/artist/components/ArtistSongDialog.vue
- 权限：artist:operate
- 请求参数：路径 `id`（歌手 ID）、`songId`（歌曲 ID）。
- 响应 data：`null`
- 错误情况：
  - 404 `该歌手未关联此歌曲` / 404 `歌手不存在`
  - 400 `解除后歌曲「{歌名}」将没有主唱，请先为该歌曲指定其他主唱`（解除最后一个 lead 时拦截）
  - 403 `没有维护关联歌曲的权限`
- 副作用：重算 `songCount`、更新 `updateTime`、写操作记录。

### getSongOptions — 可关联歌曲候选
- `GET /api/artist/song-options`
- 使用页面：src/views/artist/components/ArtistSongDialog.vue
- 权限：artist:view
- 请求参数：无。
- 响应 data：`SongOption[]`（仅"审核通过 / 已上架"的歌曲，即 `status ∈ {online, approved}`）：
  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | id | number | 歌曲 ID |
  | name | string | 歌曲名 |
  | albumName | string | 所属专辑名 |
  | durationSec | number | 时长（秒） |
  | status | string | 歌曲状态 |
- 错误情况：403 `没有查看歌手的权限`。

---

## 五、歌手专辑关联（关联专辑弹窗）

### getAlbums — 关联专辑列表
- `GET /api/artist/artists/{id}/albums`
- 使用页面：src/views/artist/components/ArtistAlbumDialog.vue、src/views/artist/components/ArtistDetailDrawer.vue
- 权限：artist:view
- 请求参数：路径 `id`（歌手 ID）。
- 响应 data：`ArtistAlbumRelation[]`：
  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | albumId | number | 专辑 ID |
  | albumName | string | 专辑名（冗余） |
  | releaseDate | string | 发行日期 |
  | albumType | string | 专辑类型（录音室专辑 / EP / 单曲 / 精选辑 / Live 现场辑） |
  | relation | `'main' \| 'guest' \| 'compilation'` | 参与关系：主艺人 / 参与艺人 / 合辑收录 |
- 错误情况：404 `歌手不存在`；403 `没有查看歌手的权限`。

### addAlbumRelation — 新增专辑参与关系
- `POST /api/artist/artists/{id}/albums`
- 使用页面：src/views/artist/components/ArtistAlbumDialog.vue
- 权限：artist:operate
- 请求参数（body）：
  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | albumId | number | 是 | 专辑 ID（候选见 getAlbumOptions） |
  | relation | `'main' \| 'guest' \| 'compilation'` | 否 | 参与关系，后端默认 `guest` |
- 响应 data：`null`
- 错误情况：
  - 400 `参与关系不合法`
  - 404 `专辑不存在` / 404 `歌手不存在`
  - 409 `专辑「{专辑名}」已关联该歌手`（重复关联）
  - 403 `没有维护关联专辑的权限`
- 副作用：重算 `albumCount`、更新 `updateTime`、写操作记录。

### updateAlbumRelation — 调整专辑参与关系
- `PUT /api/artist/artists/{id}/albums/{albumId}`
- 使用页面：src/views/artist/components/ArtistAlbumDialog.vue
- 权限：artist:operate
- 请求参数：路径 `id`（歌手 ID）、`albumId`（专辑 ID）；body：
  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | relation | `'main' \| 'guest' \| 'compilation'` | 是 | 新参与关系 |
- 响应 data：`null`
- 错误情况：
  - 404 `该歌手未参与此专辑` / 404 `歌手不存在`
  - 400 `参与关系不合法`
  - 403 `没有维护关联专辑的权限`

### removeAlbumRelation — 解除专辑参与关系
- `DELETE /api/artist/artists/{id}/albums/{albumId}`
- 使用页面：src/views/artist/components/ArtistAlbumDialog.vue
- 权限：artist:operate
- 请求参数：路径 `id`（歌手 ID）、`albumId`（专辑 ID）。
- 响应 data：`null`
- 错误情况：
  - 404 `该歌手未参与此专辑` / 404 `歌手不存在`
  - 403 `没有维护关联专辑的权限`
- 副作用：重算 `albumCount`、更新 `updateTime`、写操作记录。

### getAlbumOptions — 可关联专辑候选
- `GET /api/artist/album-options`
- 使用页面：src/views/artist/components/ArtistAlbumDialog.vue
- 权限：artist:view
- 请求参数：无。
- 响应 data：`AlbumOption[]`（专辑候选全集）：
  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | id | number | 专辑 ID |
  | name | string | 专辑名 |
  | releaseDate | string | 发行日期 |
  | albumType | string | 专辑类型 |
- 错误情况：403 `没有查看歌手的权限`。

---

## 六、别名管理（别名 / 检索词弹窗）

### updateAlias — 更新别名与检索词（全量替换）
- `PUT /api/artist/artists/{id}/aliases`
- 使用页面：src/views/artist/components/ArtistAliasDialog.vue（打开时先调 `detail` 回显，再整体提交）
- 权限：artist:operate
- 请求参数：路径 `id`（歌手 ID）；body：
  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | aliases | ArtistAlias[] | 是 | 全量别名列表，替换歌手现有全部别名。每行：`{ id?, type, name, isPrimary? }`；`id` 可缺省或为 0（新行由服务端分配 ID） |
- 响应 data：`ArtistAlias[]`（服务端落库后的完整别名列表：ID 已分配、`isPrimary` 已归一）。
- 服务端规则：
  - `isPrimary` 为 true 的多行时，保序取第一个；全部未设置主别名时取第一行兜底。
  - `stage` 类型别名更新后同步歌手 `stageName`。
- 错误情况：
  - 404 `歌手不存在`
  - 400 `"待审核"的歌手资料已锁定，请先完成审核再维护别名`（`pending` 状态拦截）
  - 400 `别名类型与名称为必填项`（type 不在 6 个枚举内或 name 为空）
  - 409 `别名「{name}」重复`（同类型同名重复）
  - 403 `没有维护别名的权限`
- 副作用：更新 `updateTime`、写操作记录。

---

## 七、分类管理（分类弹窗 + 分类字典）

`getCategories` 同时被筛选栏（`ArtistFilter.vue`）、表单抽屉（`ArtistFormDrawer.vue`，经 `useArtistCategories.ts`）复用。

### getCategories — 分类列表
- `GET /api/artist/categories`
- 使用页面：src/views/artist/components/CategoryDialog.vue、src/views/artist/composables/useArtistCategories.ts（被 index.vue / ArtistFilter.vue / ArtistFormDrawer.vue 使用）
- 权限：artist:view
- 请求参数：无。
- 响应 data：`ArtistCategory[]`：
  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | id | number | 分类 ID |
  | name | string | 分类名 |
  | sort | number | 排序号 |
  | status | `'enabled' \| 'disabled'` | 启用 / 禁用 |
  | artistCount | number | 引用该分类的歌手数（后端实时计算，用于删除 / 禁用时的"影响范围"提示） |
  | remark | string | 备注 |
- 错误情况：403 `没有查看歌手的权限`。

### saveCategory — 新增分类
- `POST /api/artist/categories`
- 使用页面：src/views/artist/components/CategoryDialog.vue
- 权限：artist:category
- 请求参数（body）：
  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | name | string | 是 | 分类名 |
  | sort | number | 否 | 排序号，缺省 / 非正数时取现有最大 sort + 1 |
  | remark | string | 否 | 备注，默认空串 |
- 响应 data：`null`（新建分类状态固定 `enabled`）
- 错误情况：
  - 400 `分类名称为必填项`
  - 409 `分类「{name}」已存在`
  - 403 `没有维护分类的权限`

### updateCategory — 修改分类
- `PUT /api/artist/categories/{id}`
- 使用页面：src/views/artist/components/CategoryDialog.vue
- 权限：artist:category
- 请求参数：路径 `id`（分类 ID）；body（均可选，仅更新传入字段）：
  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | name | string | 否 | 新分类名；改名后后端同步所有歌手的 `categoryNames` 冗余字段 |
  | sort | number | 否 | 排序号（须 > 0 才生效） |
  | status | `'enabled' \| 'disabled'` | 否 | 启用 / 禁用同样走此接口 |
  | remark | string | 否 | 备注 |
- 响应 data：`null`
- 错误情况：
  - 404 `分类不存在`
  - 409 `分类「{name}」已存在`（与其他分类重名）
  - 403 `没有维护分类的权限`

### removeCategory — 删除分类
- `DELETE /api/artist/categories/{id}`
- 使用页面：src/views/artist/components/CategoryDialog.vue
- 权限：artist:category
- 请求参数：路径 `id`（分类 ID）。
- 响应 data：`null`
- 错误情况：
  - 404 `分类不存在`
  - 400 `分类「{name}」被 {N} 位歌手引用，无法删除，请先解除引用`（被引用时拦截并返回引用数）
  - 403 `没有维护分类的权限`

---

## 八、资料审核（审核弹窗）

### audit — 资料审核（通过 / 驳回）
- `POST /api/artist/artists/{id}/audit`
- 使用页面：src/views/artist/components/ArtistAuditDialog.vue
- 权限：artist:operate
- 请求参数：路径 `id`（歌手 ID）；body（`AuditArtistPayload`）：
  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | action | `'approve' \| 'reject'` | 是 | approve 通过 / reject 驳回（其他值后端按 reject 处理） |
  | reason | string | 条件必填 | 驳回原因；action=reject 时必填；approve 时可空（落审核意见"资料完整，审核通过"） |
- 响应 data：`null`
- 错误情况：
  - 404 `歌手不存在`
  - 400 `仅"待审核"的歌手可执行资料审核`（`auditStatus !== 'pending'`）
  - 400 `驳回时必须填写驳回原因`
  - 403 `没有资料审核的权限`
- 副作用：
  - approve：`auditStatus → approved`、`visibility → visible`（审核通过自动展示）、清空 `lastAuditComment`。
  - reject：`auditStatus → rejected`、`visibility → hidden`、`lastAuditComment = reason`。
  - 两种均追加一条 `AuditRecord`（auditor 为当前用户名）、更新 `updateTime`、写操作记录。

---

## 九、批量打标（批量调整标签弹窗）

### batchUpdateTags — 批量调整标签（异步任务）
- `POST /api/artist/artists/batch/tags`
- 使用页面：src/views/artist/components/BatchTagDialog.vue（提交后经 `useArtistTaskPolling.ts` 轮询，见第十一组）
- 权限：artist:import
- 请求参数（body，`BatchTagPayload`）：
  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | ids | number[] | 是 | 目标歌手 ID 列表 |
  | tags | string[] | 是 | 要调整的标签（去空白、去空串后校验非空） |
  | mode | `'append' \| 'remove' \| 'replace'` | 否 | 追加 / 移除 / 覆盖；缺省或非法值按 `append` |
- 响应 data：`{ taskId: string }`（前端凭 taskId 轮询任务状态）
- 错误情况：
  - 400 `请选择要调整的歌手`（ids 为空）
  - 400 `请选择要调整的标签`（tags 为空）
  - 403 `没有批量调整标签的权限`
- 任务执行规则（完成时落库）：歌手不存在 → 计入失败（reason `歌手不存在`）；`pending` 状态 → 跳过并计入失败（reason `待审核资料锁定，已跳过`）；成功者按 mode 追加（去重）/ 移除 / 覆盖标签，更新 `updateTime`、写操作记录（动作"批量标签"）。失败明细含 `failureFileUrl` 下载地址。

---

## 十、批量导入（批量导入弹窗）

### importArtists — 批量导入歌手（异步任务）
- `POST /api/artist/artists/import`
- 使用页面：src/views/artist/components/BatchImportDialog.vue（提交后经 `useArtistTaskPolling.ts` 轮询，见第十一组）
- 权限：artist:import
- 请求参数（body）：
  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | fileName | string | 否 | 导入文件名，默认 `artists.xlsx`（mock 中文件本身已在上传域处理，此处仅传名） |
  | retryRows | number[] | 否 | 失败重试：仅重新导入指定行号（视为用户已修正错误行），不重复导入已成功行；缺省为全量导入 |
- 响应 data：`{ taskId: string }`
- 错误情况：403 `没有批量导入的权限`。无特殊业务错误。
- 任务结果（通过轮询接口的 `importResult` 返回，`ImportResult`）：
  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | total | number | 总行数 |
  | successCount | number | 成功行数 |
  | failCount | number | 失败行数 |
  | errors[].row | number | 错误行号 |
  | errors[].name | string | 该行歌手名 |
  | errors[].message | string | 错误原因（如"歌手姓名为空"、"地区不在支持范围内（中国大陆 / … / 东南亚）"） |
- 任务执行规则：成功行生成**草稿**歌手（`auditStatus=draft`、`visibility=hidden`、默认地区"中国大陆"、性别男、简介"由批量导入创建，请补全资料后提交审核。"），写操作记录（动作"批量导入"）；有失败行时返回 `failureFileUrl` 错误明细下载地址。

---

## 十一、异步任务状态轮询（批量打标 / 批量导入共用）

### getTaskStatus — 查询异步任务状态
- `GET /api/artist/tasks/{taskId}`
- 使用页面：src/views/artist/composables/useArtistTaskPolling.ts（被 BatchTagDialog.vue 与 BatchImportDialog.vue 使用）
- 权限：登录即可（mock 仅校验登录态，未做权限点校验）
- 请求参数：路径 `taskId`（提交接口返回的任务 ID）。
- 响应 data：`ArtistTaskStatus`：
  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | taskId | string | 任务 ID（原样回传） |
  | status | `'processing' \| 'success' \| 'failed'` | 任务状态；mock 实际只返回 `processing / success`（`failed` 为类型预留，待确认后端是否使用） |
  | progress | number | 进度 0 ~ 100 |
  | successCount | number | 成功数（完成前为 0） |
  | failCount | number | 失败数（完成前为 0） |
  | failures | Array<{ id: number; name: string; reason: string }> | 批量标签的失败明细（完成前为空数组） |
  | importResult | `ImportResult \| null` | 导入结果（仅导入任务完成时返回，见第十组） |
  | failureFileUrl | string \| null | 失败明细下载地址（无失败时为 null） |
- 错误情况：404 `任务不存在`。
