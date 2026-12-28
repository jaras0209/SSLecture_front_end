/**
 * @file socialLogin.ts
 * @description 是否開放 Google／LINE 登入。
 *
 * 後端還沒有社群登入（docs/oauth2_social_login_spec.md），所以預設關閉：登入頁不顯示按鈕，
 * `/login/callback` 只會回到登入頁。後端完成並換掉 `exchangeOAuthCode`、`completeProfile` 的模擬後，
 * 設定 `VITE_SOCIAL_LOGIN=true` 重新建置即可開放。
 */
export function socialLoginEnabled(): boolean {
  return import.meta.env.VITE_SOCIAL_LOGIN === 'true'
}
