import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import {
  BACKUP_KEYS,
  BACKUP_VERSION,
  accountCount,
  backupOverdue,
  lastBackupAt,
  noteBackup,
  backupFileName,
  createBackup,
  parseBackup,
  restoreBackup,
  SERVER_KEYS,
  type Backup
} from '@/utils/backup'
import { persistToStorage } from '@/utils/persist'

const users = { student: { passwordHash: 'x', role: 'student' } }
const set = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value))
const get = (key: string) => JSON.parse(localStorage.getItem(key) ?? 'null')

describe('backup', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('holds the data, not this device’s sign-in, session or language', () => {
    set('superstart_users_db', users)
    set('superstart_progress_db', { student: {} })
    set('superstart_user', { username: 'admin' })
    set('superstart_session', { remember: true, lastActiveAt: 1 })
    localStorage.setItem('superstart_lang', 'en')
    const backup = createBackup(new Date('2026-11-10T01:30:00Z'))
    expect(backup).toMatchObject({
      app: 'sslecture',
      version: BACKUP_VERSION,
      exportedAt: '2026-11-10T01:30:00.000Z',
      data: { superstart_users_db: users, superstart_progress_db: { student: {} } }
    })
    // (a store another test registered may add its own data; this device's settings never)
    for (const key of ['superstart_user', 'superstart_session', 'superstart_lang']) {
      expect(backup.data, key).not.toHaveProperty(key)
    }
  })

  it('includes what the stores hold, even if never written or not yet written', async () => {
    // registered under a key the other tests here don't look at
    const data = ref({ student: ['/teacher'] })
    persistToStorage(data, 'superstart_restrictions_db')
    expect(localStorage.getItem('superstart_restrictions_db')).toBeNull() // never changed
    expect(createBackup().data.superstart_restrictions_db).toEqual({ student: ['/teacher'] })

    data.value.student.push('/admin')
    await nextTick() // the store has scheduled its write, a moment from now
    expect(createBackup().data.superstart_restrictions_db).toEqual({
      student: ['/teacher', '/admin']
    })
  })

  it('names the file by when it was made', () => {
    expect(backupFileName(new Date(2026, 10, 10, 9, 5))).toBe(
      'sslecture-backup-2026-11-10-0905.json'
    )
  })

  it('restores what it holds and clears what it does not', () => {
    set('superstart_users_db', users)
    set('superstart_feedback_db', { student: {} })
    const backup = createBackup()
    set('superstart_users_db', { other: {} })
    set('superstart_lecturers_db', [{ id: 'l9' }]) // added after the backup
    localStorage.removeItem('superstart_feedback_db')

    expect(restoreBackup(backup)).toBe(true)
    expect(get('superstart_users_db')).toEqual(users)
    expect(get('superstart_feedback_db')).toEqual({ student: {} })
    expect(localStorage.getItem('superstart_lecturers_db')).toBeNull()
  })

  it('changes nothing if the browser refuses part of it', () => {
    set('superstart_users_db', { current: {} })
    const backup: Backup = {
      app: 'sslecture',
      version: 1,
      exportedAt: '',
      data: Object.fromEntries(BACKUP_KEYS.map((k) => [k, { from: 'backup' }]))
    }
    // Storage fills up after a few writes
    const real = localStorage
    let writes = 0
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => real.getItem(k),
      removeItem: (k: string) => real.removeItem(k),
      setItem: (k: string, v: string) => {
        if (++writes === 4) throw new DOMException('full', 'QuotaExceededError')
        real.setItem(k, v)
      }
    })
    expect(restoreBackup(backup)).toBe(false)
    vi.unstubAllGlobals()
    expect(get('superstart_users_db')).toEqual({ current: {} })
    expect(localStorage.getItem('superstart_progress_db')).toBeNull()
  })

  describe('reminding to back up', () => {
    const DAY = 24 * 60 * 60 * 1000
    const now = Date.UTC(2026, 10, 10)

    it('reminds when there was never a backup, or it is over a week old', () => {
      expect(lastBackupAt()).toBeNull()
      expect(backupOverdue(now)).toBe(true)
      noteBackup(now - 6 * DAY)
      expect(backupOverdue(now)).toBe(false)
      noteBackup(now - 8 * DAY)
      expect(backupOverdue(now)).toBe(true)
    })

    it('is kept on this computer, not in the backup', () => {
      noteBackup(now)
      expect(Object.keys(createBackup().data)).not.toContain('superstart_last_backup_at')
    })

    it('counts a restore as a backup made when that backup was exported', () => {
      set('superstart_users_db', users)
      const backup = createBackup(new Date(now - 3 * DAY))
      expect(restoreBackup(backup)).toBe(true)
      expect(lastBackupAt()).toBe(now - 3 * DAY)
    })
  })

  describe('reading a file', () => {
    const valid = () => JSON.stringify(createBackup())
    beforeEach(() => set('superstart_users_db', users))

    it('accepts a backup exported here, and counts its accounts', () => {
      const parsed = parseBackup(valid())
      expect(parsed.ok).toBe(true)
      if (parsed.ok) expect(accountCount(parsed.backup)).toBe(1)
    })

    it.each([
      ['not JSON', 'hello', 'notJson'],
      ['someone else’s JSON', '{"name":"x"}', 'notBackup'],
      ['a list', '[1,2]', 'notBackup'],
      [
        'a newer version',
        JSON.stringify({ app: 'sslecture', version: 99, data: {} }),
        'newerVersion'
      ],
      ['no data', JSON.stringify({ app: 'sslecture', version: 1 }), 'badData'],
      [
        'a key we do not use',
        JSON.stringify({
          app: 'sslecture',
          version: 1,
          data: { superstart_users_db: {}, evil: {} }
        }),
        'badData'
      ],
      [
        'a value of the wrong kind',
        JSON.stringify({ app: 'sslecture', version: 1, data: { superstart_users_db: 'x' } }),
        'badData'
      ],
      [
        'no accounts',
        JSON.stringify({ app: 'sslecture', version: 1, data: { superstart_progress_db: {} } }),
        'badData'
      ]
    ])('refuses %s', (_name, text, problem) => {
      expect(parseBackup(text)).toEqual({ ok: false, problem })
    })
  })

  describe('with the backend', () => {
    beforeEach(() => {
      vi.stubEnv('VITE_DEMO_MODE', 'false')
      vi.stubEnv('VITE_API_BASE_URL', 'http://api.test')
    })
    afterEach(() => vi.unstubAllEnvs())

    it('leaves out what the server keeps, and says so', () => {
      // Left over from before; the server has the accounts now
      set('superstart_users_db', users)
      set('superstart_invite_codes', { X: {} })
      set('superstart_progress_db', { student: {} })
      set('superstart_restrictions_db', { student: ['/shining'] })
      const backup = createBackup(new Date('2026-11-10T01:30:00Z'))
      expect(backup.withoutServerData).toBe(true)
      // (an earlier test's store writes its own copy, so only check it is there)
      expect(backup.data).toHaveProperty('superstart_restrictions_db')
      for (const key of SERVER_KEYS) expect(backup.data, key).not.toHaveProperty(key)
      expect(parseBackup(JSON.stringify(backup))).toEqual({ ok: true, backup })
    })

    it("restores only what this browser keeps, and leaves the server's data out", () => {
      const backup: Backup = {
        app: 'sslecture',
        version: BACKUP_VERSION,
        exportedAt: '2026-11-10T01:30:00.000Z',
        data: {
          superstart_users_db: users,
          superstart_student_teacher_db: { student: { teacher: 't' } },
          superstart_progress_db: { student: { 'bible-01': {} } },
          superstart_restrictions_db: { student: ['/shining'] }
        }
      }
      expect(restoreBackup(backup)).toBe(true)
      expect(get('superstart_restrictions_db')).toEqual({ student: ['/shining'] })
      expect(localStorage.getItem('superstart_progress_db')).toBeNull()
      expect(localStorage.getItem('superstart_users_db')).toBeNull()
      expect(localStorage.getItem('superstart_student_teacher_db')).toBeNull()
    })
  })
})
