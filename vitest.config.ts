import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

// Dedicated Vitest configuration — separate from vite.config.ts to avoid
// type conflicts between vite and vitest's bundled vite copy during vue-tsc build.
export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  test: {
    environment: 'happy-dom',
    globals: true,
    // 測試檔與檔內的測試以隨機順序執行，讓依賴執行順序的測試盡早失敗（例如沒清掉前一個測試留下的資料）。
    // 失敗時以 `npx vitest run --sequence.seed=<輸出開頭的 seed>` 重現同一個順序
    sequence: { shuffle: { files: true, tests: true } },
    // After every test, undo what it stubbed (vi.stubGlobal) and spied on (vi.spyOn), even when
    // it failed before undoing them itself: in a shuffled order a leftover would break whichever
    // test happens to run next. (A spy on localStorage's own methods is the exception: once called,
    // happy-dom keeps it — replace the whole localStorage with vi.stubGlobal instead.)
    unstubGlobals: true,
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov'],
      include: ['src/**/*.ts', 'src/**/*.vue'],
      exclude: [
        'src/**/*.spec.ts',
        'src/**/*.d.ts',
        'src/main.ts' // 入口檔案，無法在單元測試中有效覆蓋
      ],
      // 最低覆蓋率：設在目前數值（2026-11 約 93.6 / 86.6 / 87.8 / 94.4）略低一點，
      // 新功能沒寫測試、讓覆蓋率下降時 CI 會失敗。覆蓋率上升後可以跟著調高，不要調低
      thresholds: {
        statements: 93,
        branches: 86,
        functions: 87,
        lines: 93.5
      }
    }
  }
})
