<template>
  <el-popover
    v-model:visible="popoverVisible"
    trigger="click"
    :width="360"
    popper-class="icon-select-popover"
  >
    <template #reference>
      <el-input
        :model-value="modelValue"
        readonly
        placeholder="点击选择图标"
        class="icon-select__trigger"
      >
        <template #prefix>
          <el-icon><component :is="currentIcon" /></el-icon>
        </template>
        <template #suffix>
          <el-icon v-if="modelValue" class="icon-select__clear" @click.stop="clear">
            <CircleClose />
          </el-icon>
        </template>
      </el-input>
    </template>

    <el-scrollbar max-height="220px">
      <div class="icon-select__grid">
        <div
          v-for="name in iconNames"
          :key="name"
          class="icon-select__cell"
          :class="{ 'icon-select__cell--active': name === modelValue }"
          :title="name"
          @click="select(name)"
        >
          <el-icon><component :is="resolveIcon(name)" /></el-icon>
        </div>
      </div>
    </el-scrollbar>
  </el-popover>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue'
import { CircleClose } from '@element-plus/icons-vue'
import { resolveIcon, iconNames } from '@/config/icons'

/** IconSelect：菜单图标选择器（v-model 为图标名字符串，空表示未设置） */
const props = defineProps<{
  modelValue: string | undefined
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const popoverVisible = ref(false)

const currentIcon = computed(() => resolveIcon(props.modelValue))

function select(name: string) {
  emit('update:modelValue', name)
  popoverVisible.value = false
}

function clear() {
  emit('update:modelValue', '')
  popoverVisible.value = false
}
</script>
<style scoped lang="scss">
.icon-select {
  &__trigger {
    cursor: pointer;
  }

  &__clear {
    cursor: pointer;
  }

  &__grid {
    display: grid;
    grid-template-columns: repeat(8, 1fr);
    gap: 4px;
  }

  &__cell {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 36px;
    border-radius: 4px;
    cursor: pointer;
    color: var(--app-text-regular);
    transition: all 0.15s;

    &:hover {
      background: var(--app-bg-hover);
    }

    &--active {
      background: var(--el-color-primary-light-9);
      color: var(--app-primary-color);
    }
  }
}
</style>
<style lang="scss">
.icon-select-popover {
  .icon-select__grid {
    display: grid;
    grid-template-columns: repeat(8, 1fr);
    gap: 4px;
  }

  .icon-select__cell {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 36px;
    border-radius: 4px;
    cursor: pointer;
    color: var(--app-text-regular);

    &:hover {
      background: var(--el-fill-color-light);
    }

    &--active {
      background: var(--el-color-primary-light-9);
      color: var(--el-color-primary);
    }
  }
}
</style>