import {
  Activity,
  BookOpen,
  Cpu,
  Info,
  Keyboard,
  LayoutDashboard,
  Mic,
  Radio,
  SlidersHorizontal,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  group: 'keyboard' | 'tools' | 'help'
  path: string
  key: string // nav.<key>
  icon: LucideIcon
}

export const NAV: NavItem[] = [
  { path: '/', group: 'keyboard', key: 'overview', icon: LayoutDashboard },
  { path: '/keymap', group: 'keyboard', key: 'keymap', icon: Keyboard },
  { path: '/slots', group: 'keyboard', key: 'slots', icon: Radio },
  { path: '/settings', group: 'keyboard', key: 'settings', icon: SlidersHorizontal },
  { path: '/microphone', group: 'tools', key: 'microphone', icon: Mic },
  { path: '/diagnostics', group: 'tools', key: 'diagnostics', icon: Activity },
  { path: '/firmware', group: 'tools', key: 'firmware', icon: Cpu },
  { path: '/guide', group: 'help', key: 'guide', icon: BookOpen },
  { path: '/about', group: 'help', key: 'about', icon: Info },
]
