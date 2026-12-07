/**
 * @file backendMode.ts
 * @description 是否接上真正的後端（SSLecture_backend）。
 *
 * `VITE_DEMO_MODE=false` 且設定了 `VITE_API_BASE_URL` 時，登入、註冊、登出、修改密碼與個人資料改呼叫後端
 * （後端第一階段計畫的步驟 1，見 docs/backend_phase1_plan.md）；其他資料仍存在瀏覽器裡，依計畫逐步改接。
 * 其餘情況（GitHub Pages 的示範站、`npm run dev`）維持在瀏覽器裡模擬。
 */
/*
 * 只屬於示範站的程式（示範帳號、登入頁的快速測試帳號，src/mocks/demoAccounts.ts）要在接上後端的版本中
 * 整個不建置進去時，在使用處直接寫出同樣的條件
 *   import.meta.env.VITE_DEMO_MODE === 'false' && import.meta.env.VITE_API_BASE_URL
 * 而不是呼叫 usesBackend()：Vite 建置時把 import.meta.env.* 換成固定的值，這個條件因此變成常數，
 * 用不到的那一邊（連同它匯入的檔案）就不會被打包；呼叫函式則看不出來。
 */
export function usesBackend(): boolean {
  return import.meta.env.VITE_DEMO_MODE === 'false' && !!import.meta.env.VITE_API_BASE_URL
}
