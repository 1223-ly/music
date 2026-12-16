import { vi } from 'vitest'

// jsdom 未实现下面这些浏览器 API，而 Element Plus 的表格、选择器等组件依赖它们

if (!('ResizeObserver' in globalThis)) {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
}

if (!window.matchMedia) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn<(listener: () => void) => void>(),
      removeListener: vi.fn<(listener: () => void) => void>(),
      addEventListener: vi.fn<(type: string, listener: () => void) => void>(),
      removeEventListener: vi.fn<(type: string, listener: () => void) => void>(),
      dispatchEvent: vi.fn<(event: Event) => boolean>(),
    }),
  })
}

window.scrollTo = () => {}
