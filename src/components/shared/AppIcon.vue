<template>
  <component
    :is="ICONS[name]"
    class="app-icon"
    :data-icon="name"
    :role="label ? 'img' : undefined"
    :aria-label="label"
    :aria-hidden="label ? undefined : 'true'"
  />
</template>

<script lang="ts">
import {
  ArrowUp,
  BookOpen,
  CalendarDays,
  ChartColumn,
  Check,
  ChevronDown,
  ChevronUp,
  Church,
  Circle,
  CircleCheck,
  CircleX,
  ClipboardList,
  Compass,
  Copy,
  DatabaseBackup,
  Eye,
  Flame,
  Globe,
  GraduationCap,
  Headphones,
  HeartHandshake,
  History,
  IdCard,
  KeyRound,
  Link,
  ListChecks,
  Lock,
  LogOut,
  Mail,
  MessageCircle,
  Mic,
  Pencil,
  Plus,
  Printer,
  Settings,
  ShieldCheck,
  Signature,
  Sparkles,
  Star,
  Ticket,
  Trash2,
  TriangleAlert,
  Trophy,
  User,
  UserMinus,
  UserPlus,
  Users,
  UsersRound,
  X
} from '@lucide/vue'

/** Every icon the site uses, by name: one place to see (and change) them all */
const ICONS = {
  'arrow-up': ArrowUp,
  attended: CircleCheck,
  absent: CircleX,
  invited: Mail,
  backup: DatabaseBackup,
  book: BookOpen,
  calendar: CalendarDays,
  chart: ChartColumn,
  check: Check,
  'chevron-down': ChevronDown,
  'chevron-up': ChevronUp,
  church: Church,
  copy: Copy,
  done: CircleCheck,
  'not-done': Circle,
  edit: Pencil,
  flame: Flame,
  globe: Globe,
  graduation: GraduationCap,
  headphones: Headphones,
  history: History,
  'id-card': IdCard,
  key: KeyRound,
  link: Link,
  list: ListChecks,
  lock: Lock,
  logout: LogOut,
  lost: Compass,
  mic: Mic,
  plus: Plus,
  print: Printer,
  records: ClipboardList,
  reply: MessageCircle,
  settings: Settings,
  signature: Signature,
  sparkles: Sparkles,
  star: Star,
  ticket: Ticket,
  trash: Trash2,
  trophy: Trophy,
  user: User,
  'user-add': UserPlus,
  'user-remove': UserMinus,
  users: Users,
  view: Eye,
  warning: TriangleAlert,
  close: X,
  // One icon per role, wherever a role is shown
  student: GraduationCap,
  teacher: HeartHandshake,
  pastor: Church,
  parent: UsersRound,
  admin: ShieldCheck
} as const

export type IconName = keyof typeof ICONS

/** The icon for a role (the badge on a picture); a plain person when the role is unknown */
export function roleIcon(role: string | undefined): IconName {
  return role === 'student' ||
    role === 'teacher' ||
    role === 'pastor' ||
    role === 'parent' ||
    role === 'admin'
    ? role
    : 'user'
}
</script>

<script setup lang="ts">
/**
 * 網站的圖示：同一套線條圖示（Lucide），顏色跟著文字、大小跟著字級。
 * 不用 emoji 當圖示：emoji 的顏色與畫風由裝置決定，和版面搭不起來，每支手機看到的也不同。
 */
defineProps<{
  name: IconName
  /** Says what the icon means, when no text beside it does (without one, screen readers skip it) */
  label?: string
}>()
</script>
