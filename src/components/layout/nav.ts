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
  path: string
  key: string // nav.<key>
  icon: LucideIcon
}

export const NAV: NavItem[] = [
  { path: '/', key: 'overview', icon: LayoutDashboard },
  { path: '/keymap', key: 'keymap', icon: Keyboard },
  { path: '/slots', key: 'slots', icon: Radio },
  { path: '/settings', key: 'settings', icon: SlidersHorizontal },
  { path: '/microphone', key: 'microphone', icon: Mic },
  { path: '/diagnostics', key: 'diagnostics', icon: Activity },
  { path: '/firmware', key: 'firmware', icon: Cpu },
  { path: '/guide', key: 'guide', icon: BookOpen },
  { path: '/about', key: 'about', icon: Info },
]
