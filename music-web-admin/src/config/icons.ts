/**
 * 菜单图标映射
 *
 * 后端菜单中的 icon 字段是字符串（如 "Setting"），需要在这里登记对应的图标组件。
 * 新增菜单图标时，从 @element-plus/icons-vue 引入后加入 iconComponents 即可。
 */
import {
  Avatar,
  Bell,
  DataAnalysis,
  DataBoard,
  DataLine,
  Document,
  Files,
  Film,
  Filter,
  Folder,
  Headset,
  Histogram,
  Key,
  Link,
  List,
  Menu,
  Mic,
  Monitor,
  Odometer,
  Operation,
  PieChart,
  Promotion,
  Setting,
  Share,
  Star,
  Tickets,
  Tools,
  TrendCharts,
  Upload,
  User,
  UserFilled,
  VideoPlay,
  Warning,
} from '@element-plus/icons-vue'
import type { Component } from 'vue'

export const iconComponents = {
  Avatar,
  Bell,
  DataAnalysis,
  DataBoard,
  DataLine,
  Document,
  Files,
  Film,
  Filter,
  Folder,
  Headset,
  Histogram,
  Key,
  Link,
  List,
  Menu,
  Mic,
  Monitor,
  Odometer,
  Operation,
  PieChart,
  Promotion,
  Setting,
  Share,
  Star,
  Tickets,
  Tools,
  TrendCharts,
  Upload,
  User,
  UserFilled,
  VideoPlay,
  Warning,
} satisfies Record<string, Component>

export type IconName = keyof typeof iconComponents

/** 图标名称列表，供 IconSelect 使用 */
export const iconNames = Object.keys(iconComponents) as IconName[]

/** 根据图标名获取组件，未登记时回退到通用菜单图标 */
export function resolveIcon(name?: string): Component {
  return (name && iconComponents[name as IconName]) || Menu
}
