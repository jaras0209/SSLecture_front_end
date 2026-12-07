/**
 * @file src/mocks/demoAccounts.ts
 * @description 示範模式的帳號（密碼皆為 123456）與登入頁的「快速測試帳號」文字。
 *
 * 只給示範站用：接上後端的版本（`VITE_DEMO_MODE=false` 且設定了 `VITE_API_BASE_URL`）在建置時
 * 就不會帶入這個檔案（auth store 與 LoginView 以建置時固定的條件判斷，見 `src/utils/backendMode.ts` 的說明），
 * 正式網站的程式碼裡不會出現示範帳號與它們的密碼（CI 以 `scripts/check-backend-build.mjs` 檢查）。
 */
import { DEFAULT_CHURCH, type Gender, type UserRole } from '@/types/auth'

/** The demo accounts' password */
export const DEMO_PASSWORD = '123456'

/** The demo accounts, as the auth store keeps accounts */
export function demoAccounts(): Record<
  string,
  {
    passwordHash: string
    role: UserRole
    church?: string
    childUsernames?: string[]
    gender?: Gender
  }
> {
  return {
    // Demo teacher and student share a gender so the teacher can see the student
    student: {
      passwordHash: DEMO_PASSWORD,
      role: 'student',
      church: DEFAULT_CHURCH,
      gender: 'male'
    },
    teacher: {
      passwordHash: DEMO_PASSWORD,
      role: 'teacher',
      church: DEFAULT_CHURCH,
      gender: 'male'
    },
    admin: { passwordHash: DEMO_PASSWORD, role: 'admin' },
    parent: {
      passwordHash: DEMO_PASSWORD,
      role: 'parent',
      church: DEFAULT_CHURCH,
      childUsernames: ['student']
    },
    pastor: { passwordHash: DEMO_PASSWORD, role: 'pastor', church: DEFAULT_CHURCH }
  }
}

/** The login page's quick-test texts (DemoAccounts.vue's own messages, not in the locale files) */
export const demoMessages = {
  'zh-TW': {
    title: '快速測試帳號 (密碼皆為 123456)',
    filled: '已自動帶入 {role} 測試資料',
    chips: {
      student: 'SS學員 (student)',
      teacher: '輔導教師 (teacher)',
      admin: 'SS中央 (admin)',
      parent: '家長 (parent)',
      pastor: '牧者 (pastor)'
    }
  },
  en: {
    title: 'Quick test accounts (password: 123456)',
    filled: 'Auto-filled {role} test account',
    chips: {
      student: 'SS Student (student)',
      teacher: 'Mentor Teacher (teacher)',
      admin: 'SS Central (admin)',
      parent: 'Parent (parent)',
      pastor: 'Pastor (pastor)'
    }
  }
}
