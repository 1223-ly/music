import { ref } from 'vue'
import { getCategories } from '@/api/artist'
import type { ArtistCategory } from '@/views/artist/types'

/**
 * 歌手分类字典（模块级缓存）：筛选区、表单抽屉、分类管理弹窗共用同一份。
 *
 * 分类是可变数据（分类管理弹窗会增删改），必须通过接口获取——
 * Mock 中间件运行在 dev server 进程，浏览器直接 import mock 文件拿到的是另一份实例，
 * 静态引入会看不到服务端的变更。
 */
const categories = ref<ArtistCategory[]>([])
const loaded = ref(false)
let pending: Promise<void> | null = null

async function fetchAll(): Promise<void> {
  const list = (await getCategories()) as ArtistCategory[]
  categories.value = [...list].sort((a, b) => a.sort - b.sort)
  loaded.value = true
}

/** 确保已加载（并发调用复用同一个请求）；失败时向外抛出，由调用方决定提示方式 */
function ensureCategories(): Promise<void> {
  if (loaded.value) return Promise.resolve()
  if (!pending) {
    pending = fetchAll().finally(() => {
      pending = null
    })
  }
  return pending
}

/** 强制重新拉取（分类管理弹窗变更后调用） */
function reloadCategories(): Promise<void> {
  loaded.value = false
  return ensureCategories()
}

export function useArtistCategories() {
  return { categories, ensureCategories, reloadCategories }
}
