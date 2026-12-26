import { describe, it, expect, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import StudentBookingList from '../StudentBookingList.vue'
import i18n from '@/i18n'

describe('StudentBookingList', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  it('names the two sections, and says so when they are empty', () => {
    const wrapper = mount(StudentBookingList, { global: { plugins: [i18n] } })
    expect(wrapper.findAll('.booking-section-title').map((h) => h.text())).toEqual([
      '即將到來的預約',
      '過去的預約'
    ])
    expect(wrapper.findAll('.empty-booking-hint').map((p) => p.text())).toEqual([
      '目前沒有即將到來的預約',
      '目前沒有過去的預約紀錄'
    ])
  })
})
