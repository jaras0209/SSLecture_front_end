/**
 * 一位學員的閃耀計畫：資料、該教會的專題講座主題、課程完成數與勾選項目。
 * 學員的閃耀計畫頁、教師的學員抽屜與兩者共用的列印版都用它。
 * 未指定學員時為目前登入的學員。
 */
import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'
import { useCoursesStore } from '@/stores/courses'
import type { ShiningCategory, ShiningItem } from '@/utils/shiningForm'
import { DEFAULT_CHURCH } from '@/types/auth'

export function useShiningProject(student?: MaybeRefOrGetter<string | undefined>) {
  const { t } = useI18n()
  const authStore = useAuthStore()
  const coursesStore = useCoursesStore()

  const username = computed(() => toValue(student) || authStore.currentUser?.username || '')
  // the themes of the student's own church
  const church = computed(
    () =>
      authStore.usersDb[username.value]?.church || authStore.currentUser?.church || DEFAULT_CHURCH
  )

  const shiningProject = computed(() => coursesStore.getShiningProject(username.value))

  const characterThemes = computed(() => coursesStore.getThemesByChurch('character', church.value))
  const comingOfAgeThemes = computed(() =>
    coursesStore.getThemesByChurch('comingOfAge', church.value)
  )

  /** Shown beside the "listened to all 30" item */
  const completedCount = computed(() => coursesStore.getCompletedCourseCount(username.value))

  /** Whether an item is ticked; courses30 ticks itself once all courses are done */
  function isChecked(category: ShiningCategory, item: ShiningItem): boolean {
    return coursesStore.isShiningChecked(username.value, category, item)
  }

  /** The item's text, as on the paper form */
  function itemLabel(category: ShiningCategory, item: ShiningItem): string {
    return t(`shiningForm.items.${category}.${item}`)
  }

  return {
    username,
    shiningProject,
    characterThemes,
    comingOfAgeThemes,
    completedCount,
    isChecked,
    itemLabel
  }
}
