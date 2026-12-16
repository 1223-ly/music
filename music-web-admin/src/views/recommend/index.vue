<template>
  <div class="app-container">
    <!-- 页头：标题 + 说明 + 全局操作 -->
    <el-card class="page-card page-header" shadow="never">
      <div class="header-inner">
        <div>
          <h2 class="page-title">推荐管理</h2>
          <p class="page-desc">
            推荐运营全流程：策略与权重、运营位、推荐结果追踪、版本灰度与回滚、A/B
            实验、效果评估、黑白名单与冷启动。
          </p>
        </div>
        <div class="header-actions">
          <el-button type="primary" @click="openCreateStrategy">新建策略</el-button>
          <el-button @click="reloadCurrent">刷新</el-button>
        </div>
      </div>
    </el-card>

    <!-- 子模块 Tab：lazy 挂载，切换到哪个 Tab 才加载哪个面板，避免一次性发 8 组请求 -->
    <el-card class="page-card" shadow="never">
      <el-tabs v-model="activeTab">
        <el-tab-pane label="策略管理" name="strategy" lazy>
          <StrategyPanel ref="strategyPanelRef" />
        </el-tab-pane>
        <el-tab-pane label="运营位管理" name="slot" lazy>
          <OperationSlotPanel ref="slotPanelRef" />
        </el-tab-pane>
        <el-tab-pane label="推荐结果" name="result" lazy>
          <RecommendResultPanel ref="resultPanelRef" />
        </el-tab-pane>
        <el-tab-pane label="版本与发布" name="version" lazy>
          <VersionPanel ref="versionPanelRef" />
        </el-tab-pane>
        <el-tab-pane label="A/B 实验" name="experiment" lazy>
          <ExperimentPanel ref="experimentPanelRef" />
        </el-tab-pane>
        <el-tab-pane label="效果评估" name="effect" lazy>
          <EffectPanel ref="effectPanelRef" />
        </el-tab-pane>
        <el-tab-pane label="黑白名单" name="blackwhite" lazy>
          <BlackWhitePanel ref="blackWhitePanelRef" />
        </el-tab-pane>
        <el-tab-pane label="冷启动配置" name="coldstart" lazy>
          <ColdStartPanel ref="coldStartPanelRef" />
        </el-tab-pane>
      </el-tabs>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { nextTick, ref } from 'vue'
import StrategyPanel from './components/StrategyPanel.vue'
import OperationSlotPanel from './components/OperationSlotPanel.vue'
import RecommendResultPanel from './components/RecommendResultPanel.vue'
import VersionPanel from './components/VersionPanel.vue'
import ExperimentPanel from './components/ExperimentPanel.vue'
import EffectPanel from './components/EffectPanel.vue'
import BlackWhitePanel from './components/BlackWhitePanel.vue'
import ColdStartPanel from './components/ColdStartPanel.vue'

defineOptions({ name: 'RecommendIndex' })

/** 当前激活 Tab；面板均为 lazy 挂载，未激活时 ref 为空 */
const activeTab = ref('strategy')

// 各面板实例：统一约定暴露 reload()，策略面板额外暴露 openCreate()
const strategyPanelRef = ref<InstanceType<typeof StrategyPanel> | null>(null)
const slotPanelRef = ref<InstanceType<typeof OperationSlotPanel> | null>(null)
const resultPanelRef = ref<InstanceType<typeof RecommendResultPanel> | null>(null)
const versionPanelRef = ref<InstanceType<typeof VersionPanel> | null>(null)
const experimentPanelRef = ref<InstanceType<typeof ExperimentPanel> | null>(null)
const effectPanelRef = ref<InstanceType<typeof EffectPanel> | null>(null)
const blackWhitePanelRef = ref<InstanceType<typeof BlackWhitePanel> | null>(null)
const coldStartPanelRef = ref<InstanceType<typeof ColdStartPanel> | null>(null)

/** 当前激活面板的 ref（刷新按钮按 Tab 分发） */
function currentPanelRef(): { reload: () => void } | null {
  switch (activeTab.value) {
    case 'strategy':
      return strategyPanelRef.value
    case 'slot':
      return slotPanelRef.value
    case 'result':
      return resultPanelRef.value
    case 'version':
      return versionPanelRef.value
    case 'experiment':
      return experimentPanelRef.value
    case 'effect':
      return effectPanelRef.value
    case 'blackwhite':
      return blackWhitePanelRef.value
    case 'coldstart':
      return coldStartPanelRef.value
    default:
      return null
  }
}

/** 刷新当前 Tab */
function reloadCurrent(): void {
  currentPanelRef()?.reload()
}

/** 新建策略：先切到策略 Tab（lazy 挂载需要等 nextTick），再打开抽屉 */
async function openCreateStrategy(): Promise<void> {
  activeTab.value = 'strategy'
  await nextTick()
  strategyPanelRef.value?.openCreate()
}
</script>

<style scoped lang="scss">
.page-header {
  margin-bottom: 12px;
}

.header-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.page-title {
  margin: 0 0 4px;
  font-size: 18px;
  font-weight: 600;
}

.page-desc {
  margin: 0;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}
</style>
