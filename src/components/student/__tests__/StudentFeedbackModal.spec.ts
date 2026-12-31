import { describe, it, expect, afterEach } from 'vitest'
import { DOMWrapper } from '@vue/test-utils'
import StudentFeedbackModal from '@/components/student/StudentFeedbackModal.vue'
import type { BookingSession } from '@/stores/bookings'
import { mountWith } from '@/__tests__/helpers'

const session = (id: string) =>
  ({ id, courseTitle: id, lecturerName: '王', proposedAt: '2026-01-01T10:00' }) as BookingSession
const box = () =>
  new DOMWrapper(document.body).find<HTMLTextAreaElement>('#student-feedback-textarea')

describe('StudentFeedbackModal', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it("keeps what was typed for that lecture, and doesn't show it under another", async () => {
    const { wrapper } = mountWith(StudentFeedbackModal, {
      props: { modelValue: true, session: session('a'), initialFeedback: '' },
      attachTo: document.body
    })
    await box().setValue('還沒存的心得')
    await wrapper.setProps({ modelValue: false })
    await wrapper.setProps({ modelValue: true })
    expect(box().element.value).toBe('還沒存的心得')
    await wrapper.setProps({ modelValue: false })
    await wrapper.setProps({ modelValue: true, session: session('b') })
    expect(box().element.value).toBe('')
  })
})
