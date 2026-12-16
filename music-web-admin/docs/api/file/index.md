# 文件上传接口契约（公共接口，多模块复用）

> 对应前端 API 文件 `src/api/modules/file.ts`（无独立页面模块）。全局约定见 [README](../README.md)（下文 URL 均为相对 Base URL 的路径，完整地址需加 `/api` 前缀）。

文件上传是公共基础接口，被音乐管理、歌手管理、专辑管理等多个模块复用，分两类：

1. **普通上传**（`upload`）：小文件（图片、封面、头像等）一次性 `multipart/form-data` 上传，支持进度回调与取消。
2. **分片上传**（`createChunkApi`）：大文件（音乐音频等）基于文件指纹（MD5）的「秒传检查 → 并发分片上传 → 合并」协议，支持暂停/继续、断点续传、失败重试。由前端 `src/utils/chunk-uploader.ts` 的 `ChunkUploader` 驱动，封装组件为 `src/components/ChunkUpload/index.vue`。

**使用页面**（实际调用方）：

| 接口 | 调用方 |
| --- | --- |
| upload | src/views/music/components/SongUploadDrawer.vue（歌曲音频/封面/歌词）、src/views/music/components/ReplaceResourceDialog.vue（替换音频）、src/views/album/components/AlbumFormDrawer.vue（专辑封面）、src/views/artist/components/ArtistFormDrawer.vue（歌手头像/封面）；另有通用组件 src/components/FileUpload/index.vue 内部封装 |
| check / uploadChunk / merge | src/views/example/upload/index.vue（通过 src/components/ChunkUpload/index.vue 组件；音乐表单等大文件场景亦可复用） |

**权限**：三个分片接口与普通上传均只需登录态（mock 仅 `requireAuth`，未校验具体权限点）；是否需要额外权限由后端确定（待确认）。

---

## 1. 普通上传

### upload — 单文件上传

- `POST /file/upload`
- 使用页面：见上方使用页面表
- 权限：登录态
- 请求参数：**`multipart/form-data`**（前端每次只传一个文件）

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | file | file | 是 | 文件二进制内容 |
  | fileName | string | 否 | 原始文件名（音乐表单上传时额外携带，供后端命名/落库；非必填） |

  前端约定：小文件不超过 5MB（FileUpload 组件默认 maxSizeMB=5，超限前端拦截不上传）；支持上传进度（0~100，取自 axios onUploadProgress）与 AbortSignal 取消。
- 响应 data：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | url | string | 文件访问地址。mock 返回 `/mock-files/{随机串}/{encodeURIComponent(文件名)}`；真实后端应返回对象存储/CDN 可访问 URL。前端将该 url 写回表单字段（如歌曲 files[].url）或直接展示 |

- 错误情况：无特殊业务错误（401 未登录按全局约定处理）

## 2. 分片上传协议

前端流程（`ChunkUploader`，默认分片 5MB，并发 3，单分片失败自动重试并指数退避）：

1. 计算文件指纹：spark-md5 增量计算整个文件的 MD5 作为 `hash`；
2. 调 `check` 查询已上传分片 → 若服务端已存在完整文件（`url` 有值）则**秒传**，直接结束；
3. 并发调 `uploadChunk` 上传缺失分片（断点续传：只传未上传的分片）；
4. 全部完成后调 `merge` 合并，返回最终 `url`。

### check — 查询分片上传状态（秒传检查）

- `GET /file/upload/chunk/status`
- 使用页面：src/views/example/upload/index.vue（ChunkUpload 组件）
- 权限：登录态
- 请求参数（query）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | hash | string | 是 | 文件 MD5 指纹 |
  | fileName | string | 是 | 文件名 |
  | total | number | 是 | 分片总数 |

- 响应 data：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | uploaded | number[] | 已上传的分片下标（0 起始，对应分片序号 index） |
  | url | string | 服务端已存在相同指纹的完整文件时返回其访问地址（前端据此秒传）；否则为 undefined/null |

- 错误情况：无特殊业务错误

### uploadChunk — 上传单个分片

- `POST /file/upload/chunk`
- 使用页面：src/views/example/upload/index.vue（ChunkUpload 组件）
- 权限：登录态
- 请求参数：**`multipart/form-data`**

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | file | file | 是 | 分片二进制内容（Blob，默认 5MB/片） |
  | hash | string | 是 | 文件 MD5 指纹；缺失时返回 400 |
  | index | number | 是 | 分片下标，从 0 开始（前端以 `String(index)` 附带） |
  | total | number | 是 | 分片总数 |
  | fileName | string | 是 | 文件名 |

  支持进度回调与 AbortSignal 取消（暂停/取消上传通过中断进行中的分片请求实现）。
- 响应 data：null（仅表示该分片接收成功；mock 记录分片序号到内存 Map 并模拟 40~120ms 写盘延迟）
- 错误情况：400「缺少文件指纹」（hash 为空）

### merge — 合并分片

- `POST /file/upload/merge`
- 使用页面：src/views/example/upload/index.vue（ChunkUpload 组件）
- 权限：登录态
- 请求参数（body，JSON）：

  | 字段 | 类型 | 必填 | 说明 |
  | --- | --- | --- | --- |
  | hash | string | 是 | 文件 MD5 指纹 |
  | fileName | string | 否 | 文件名；不传时服务端用分片上传时记录的文件名，最终兜底 `audio.mp3` |
  | total | number | 是 | 分片总数 |
  | size | number | 否 | 文件总字节数（前端 ChunkUploader 传入，mock 未使用） |

  **超时**：合并大文件耗时较长，前端对该请求单独放宽超时为 **120 秒**，后端应在 120 秒内返回。
- 响应 data：

  | 字段 | 类型 | 说明 |
  | --- | --- | --- |
  | url | string | 合并后完整文件的访问地址。mock 返回 `/mock-files/{hash}/{encodeURIComponent(fileName)}`；同一 hash 再次合并返回相同 url（幂等） |

- 错误情况：400「分片不完整（{已收}/{总数}），请续传」（服务端已收分片数 < total 时，前端提示用户续传）

---

## 接口清单汇总

| # | 函数 | 方法与路径 | Content-Type | 说明 |
| --- | --- | --- | --- | --- |
| 1 | upload | POST /file/upload | multipart/form-data | 普通单文件上传 |
| 2 | check | GET /file/upload/chunk/status | - | 分片状态查询 / 秒传检查 |
| 3 | uploadChunk | POST /file/upload/chunk | multipart/form-data | 上传单个分片 |
| 4 | merge | POST /file/upload/merge | application/json | 合并分片（120s 超时） |
