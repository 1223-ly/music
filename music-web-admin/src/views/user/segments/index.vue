<template>
  <div class="app-container">
    <el-alert
      v-if="block.error.value"
      type="error"
      :title="`分群统计加载失败：${block.error.value}`"
      :closable="false"
      class="mb-12"
    >
      <el-button size="small" @click="block.load">重试</el-button>
    </el-alert>

    <div v-else v-loading="block.loading.value">
      <div class="segments__grid">
        <el-card
          v-for="segment in SEGMENTS"
          :key="segment.key"
          class="segments__card"
          shadow="hover"
        >
          <el-tooltip :content="segment.description" placement="top" effect="light">
            <div class="segments__label">
              {{ segment.label }}
              <el-icon class="segments__question"><QuestionFilled /></el-icon>
            </div>
          </el-tooltip>
          <div class="segments__count">{{ countMap.get(segment.key) ?? 0 }}</div>
          <div class="segments__desc">{{ segment.description }}</div>
          <el-button size="small" text type="primary" @click="viewUsers(segment.key)">
            查看用户
          </el-button>
        </el-card>
      </div>
    </div>
  </div>
</template>
<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { QuestionFilled } from '@element-plus/icons-vue'
import { segmentStats } from '@/api/modules/user'
import type { SegmentStat } from '@/types/user'
import { useBlock } from '@/composables/useBlock'
import { drillOrNotice } from '@/utils/navigation'
import { SEGMENTS } from '@/views/user/constants'

defineOptions({ name: 'UserSegments' })

/**
 * 用户分群：固定枚举分群卡片 + 数量统计（规则说明见 tooltip），
 * 点击"查看用户"下钻到用户列表并自动带分群筛选。
 * 分群规则可视化配置属后续迭代，不在本页实现。
 */
const router = useRouter()

const block = useBlock<SegmentStat[]>(() => segmentStats(), [])

onMounted(() => {
  void block.load()
})

const countMap = computed(() => {
  const map = new Map<string, number>()
  block.data.value.forEach((item) => map.set(item.key, item.count))
  return map
})

function viewUsers(segmentKey: string): void {
  drillOrNotice(router, {
    moduleName: '用户列表',
    path: '/user/list',
    query: { segment: segmentKey },
  })
}
</script>
<style scoped lang="scss">
.segments {
  &__grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
    gap: 12px;
  }

  &__card {
    cursor: default;

    :deep(.el-card__body) {
      padding: 16px;
    }
  }

  &__label {
    display: inline-flex;
    gap: 4px;
    align-items: center;
    font-size: 14px;
    font-weight: 600;
    color: var(--el-text-color-primary);
    cursor: help;
  }

  &__question {
    color: var(--el-text-color-placeholder);
  }

  &__count {
    margin: 8px 0 4px;
    font-size: 24px;
    font-weight: 700;
    color: var(--el-color-primary);
  }

  &__desc {
    margin-bottom: 10px;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }
}

.mb-12 {
  margin-bottom: 12px;
}
</style>