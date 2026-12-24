/**
 * @file src/mocks/courses.ts
 * @description The course catalog the demo uses, and the card looks the server's courses fall
 * back to.
 *
 * With the backend the catalog comes from GET /courses (coursesStore.loadCourses()): this list has
 * the same courses as the database's seed (docs/database_schema.md 7.1) and is shown until the
 * server's list arrives, or when it can't be loaded. The 15 lecture courses are lecture-16 to
 * lecture-30 in the demo and lecture-01 to lecture-15 in the database: with the backend, build the
 * list with the database's ids, as the student's records and the lecturers use those
 * (scripts/backup-to-sql.py converts the demo's). The server keeps no cover colour or description
 * for the seeded courses, so the cards keep these (coverColorAt(), defaultDescription()).
 */
import type { Course } from '@/types/courses'

/** Cover gradients, assigned cyclically by course index. */
const COVER_COLORS = [
  // Dark enough for the white text on top to meet WCAG AA at both ends of each gradient
  'linear-gradient(135deg, #1D4ED8 0%, #2563EB 100%)', // Blue
  'linear-gradient(135deg, #065F46 0%, #047857 100%)', // Green
  'linear-gradient(135deg, #92400E 0%, #B45309 100%)', // Amber
  'linear-gradient(135deg, #6D28D9 0%, #7C3AED 100%)', // Purple
  'linear-gradient(135deg, #9D174D 0%, #BE185D 100%)', // Pink
  'linear-gradient(135deg, #155E75 0%, #0E7490 100%)' // Cyan
]

const MOCK_SPEAKERS = ['張牧師', '陳傳道', '李長老', '林輔導', '王老師']
const MOCK_DURATIONS = [180, 240, 200, 300, 220] // 3 to 5 minutes list

const RAW_COURSES = [
  { title: '聖經時觀', category: 'bible' },
  { title: '日月停止', category: 'bible' },
  { title: '彼得與釣魚', category: 'bible' },
  { title: '以利亞與烏鴉飯', category: 'bible' },
  { title: '三分說', category: 'bible' },
  { title: '七階段法則', category: 'bible' },
  { title: '火之概念', category: 'bible' },
  { title: '末世論', category: 'bible' },
  { title: '比喻論', category: 'bible' },
  { title: '洪水審判', category: 'bible' },
  { title: '無知中的相剋世界', category: 'bible' },
  { title: '預定論', category: 'bible' },
  { title: '異端的概念', category: 'bible' },
  { title: '中心人物論', category: 'bible' },
  { title: '復活論', category: 'bible' },
  { title: '三位一體', category: 'lecture' },
  { title: '聖子論', category: 'lecture' },
  { title: '再臨論', category: 'lecture' },
  { title: '空提論', category: 'lecture' },
  { title: '啟示論', category: 'lecture' },
  { title: '靈界論', category: 'lecture' },
  { title: '撒旦論', category: 'lecture' },
  { title: '該隱的個性', category: 'lecture' },
  { title: '罪與悔改', category: 'lecture' },
  { title: '創造目的', category: 'lecture' },
  { title: '墮落論', category: 'lecture' },
  { title: '施洗約翰與耶穌的關係使命', category: 'lecture' },
  { title: '兩棵橄欖樹與兩個見證人', category: 'lecture' },
  { title: '歷史論', category: 'lecture' },
  { title: '一載二載半載', category: 'lecture' }
] as const

/** The card colour of the course at `index` in the catalog */
export function coverColorAt(index: number): string {
  return COVER_COLORS[index % COVER_COLORS.length]
}

/** The text a course card shows when the course has no description of its own */
export function defaultDescription(title: string): string {
  return `精選聖經專題，帶您深入探討「${title}」的屬靈含義、歷史背景與信仰實踐。`
}

/**
 * The demo's id for a course id saved with a lecturer. The default lecturers used to be saved with
 * the database's ids for the lecture courses (lecture-01 to lecture-15), which no course here has.
 * Every other id, the demo's own lecture-16 to lecture-30 included, stays as it is, so this can
 * run on every load.
 */
export function demoCourseId(id: string): string {
  const match = /^lecture-(\d{2})$/.exec(id)
  const position = match ? Number(match[1]) : 0
  return position >= 1 && position <= 15 ? `lecture-${position + 15}` : id
}

/**
 * Build the seeded course list. The demo's IDs are `${category}-${NN}` using the 1-based position
 * in RAW_COURSES; the database's ('database') count from 1 in each category. Keep the order
 * stable, because saved progress in localStorage is keyed by the demo's IDs.
 */
export function buildMockCourses(ids: 'demo' | 'database' = 'demo'): Course[] {
  return RAW_COURSES.map((item, index) => {
    const first =
      ids === 'database' ? RAW_COURSES.findIndex((c) => c.category === item.category) : 0
    const id = `${item.category}-${(index - first + 1).toString().padStart(2, '0')}`
    return {
      id,
      title: item.title,
      category: item.category,
      speaker: MOCK_SPEAKERS[index % MOCK_SPEAKERS.length],
      duration: MOCK_DURATIONS[index % MOCK_DURATIONS.length],
      description: defaultDescription(item.title),
      coverColor: coverColorAt(index)
    }
  })
}
