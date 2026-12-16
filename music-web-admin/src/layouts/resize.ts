import { MOBILE_WIDTH, useAppStore } from '@/stores/modules/app'

/** 根据窗口宽度同步设备类型（桌面 / 移动端） */
export function isMobileChanged(appStore: ReturnType<typeof useAppStore>): void {
  appStore.setDevice(document.body.clientWidth)
}

export { MOBILE_WIDTH }
