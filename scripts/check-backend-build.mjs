#!/usr/bin/env node
/* global process, console */
/**
 * 檢查接上後端的版本沒有帶入示範站的東西：示範帳號、它們的密碼、登入頁的「快速測試帳號」
 * （src/mocks/demoAccounts.ts、src/utils/backendMode.ts）。
 *
 *   node scripts/check-backend-build.mjs
 *
 * 以接上後端的設定建置一次，掃描產出的每個檔案；同時確認示範站的版本（dist/，CI 先前的
 * `npm run build`）裡確實有這些字，避免檢查的字串過時而永遠通過。dist/ 不存在時略過這一項。
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// What only the demo has: the demo password as a quoted value (a library's "…1234567890" is not it),
// and the quick-test texts in both languages
const MARKERS = [/[`'"]123456[`'"]/, /快速測試帳號/, /Quick test accounts/]

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? files(path) : [path]
  })
}

/** Which markers appear in which files of a build */
function found(dir) {
  const hits = []
  for (const file of files(dir)) {
    if (!/\.(js|mjs|html|css|json|webmanifest)$/.test(file)) continue
    const text = readFileSync(file, 'utf8')
    for (const marker of MARKERS) if (marker.test(text)) hits.push(`${marker.source} in ${file}`)
  }
  return hits
}

const out = mkdtempSync(join(tmpdir(), 'sslecture-backend-build-'))
let failed = false
try {
  execFileSync('npx', ['vite', 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn'], {
    stdio: 'inherit',
    env: {
      ...process.env,
      VITE_DEMO_MODE: 'false',
      VITE_API_BASE_URL: process.env.VITE_API_BASE_URL || 'https://api.example.org'
    }
  })
  const hits = found(out)
  if (hits.length > 0) {
    console.error('The backend build has demo-only content:\n  ' + hits.join('\n  '))
    failed = true
  } else {
    console.log('The backend build has no demo accounts or quick-test texts.')
  }
} finally {
  rmSync(out, { recursive: true, force: true })
}

if (existsSync('dist')) {
  const inDemo = new Set(found('dist').map((hit) => hit.split(' in ')[0]))
  const missing = MARKERS.map((marker) => marker.source).filter((source) => !inDemo.has(source))
  if (missing.length > 0) {
    console.error(`The demo build (dist/) lacks ${missing.join(', ')}: update MARKERS`)
    failed = true
  }
}
process.exit(failed ? 1 : 0)
