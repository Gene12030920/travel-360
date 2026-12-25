# 在 Cloudflare 發布旅跡

公開首頁供訪客免登入瀏覽。管理頁位於同一網站的 `/admin`，只有通過 Cloudflare Access 且信箱符合設定的人可以讀寫發布清單。Google Drive 另外授權，僅供管理者儲存與讀取私人相簿。

## 第一次設定

1. Cloudflare Pages 連接這個 GitHub 儲存庫，正式分支選 main，從根目錄執行 `npm run build`，輸出目錄填 `dist`。使用 Node 22 或更新版本。Pages 會讀取根目錄的 functions。不要將整個儲存庫直接拖入 Pages。首次發布之前會顯示示範旅程。
2. 建立專用 Workers KV namespace，於 Pages 正式環境加上名為 `ALBUM` 的 KV 綁定。測試環境請使用獨立空間，避免影響正式相簿。
3. 在 Zero Trust 啟用 One-time PIN。建立 Self-hosted Access 應用，保護正式主機的 `/admin` 和 `/admin/*`。Allow 政策只列管理者的完整信箱。首頁及 `/gallery/*` 保持公開。若無法選用 pages.dev 正式主機，請使用已納入 Cloudflare 的自訂網域。只保護預覽部署無法保護正式環境。
4. 在 Pages 正式環境設定 `ACCESS_TEAM` 為團隊子網域名稱（不含 .cloudflareaccess.com），`ACCESS_AUD` 為該應用程式的 Audience Tag。以 Secret 設定 `ADMIN_EMAIL`，值為同一個完整信箱。請勿把實際信箱或憑證提交至 GitHub。未設定或未通過 JWT 驗證時，管理端拒絕請求。
5. 在 Google Cloud 啟用 Drive API，設定同意畫面和 drive.file 權限。測試模式需加入自己的 Google 帳號。建立網頁應用程式 OAuth 用戶端，授權 JavaScript 來源填正式網站的 https 網域，不含 /admin。將用戶端 ID 填入 Pages 的 `GOOGLE_CLIENT_ID`。不需要上傳 Google 用戶端密鑰。若已有舊相簿，沿用原 Google Cloud 專案及用戶端並加上新來源。
6. 重新部署。用無痕視窗驗證首頁可直接開啟，管理頁必須登入，其他帳號無法變更內容。

## 儲存與分享

- 舊版照片請在當初使用的裝置與瀏覽器開啟 [GitHub 本機工作區](https://gene12030920.github.io/travel-360/#local)，選「管理相簿」→「匯出完整網站 ZIP」。ZIP 包含原檔，請勿上傳公開儲存庫。不同網域無法自動搬移瀏覽器內的照片。
- 登入管理頁後連線 Google Drive。若需要移轉，從備份開啟相簿並同步。還原會取代目前清單，請先備份現有內容。確認重開後能讀回相簿再清除舊資料。
- 「發布到首頁」只開放已完成同步的相簿。勾選要公開的場景，確認數量後更新。公開的是整份選取清單，未勾選的舊場景會撤下。後續私人編輯仍需重新發布。分享正式首頁網址即可。
- 公開內容含名稱、地點、日期、心情、視角、特寫與預覽。全景預覽最寬 2048px，縮圖最寬 400px，特寫最寬 1280px。原檔不經重新編碼存入私人 Drive。公開照片可被下載，撤下無法收回他人已儲存的副本，快取和地區間同步也可能延遲數分鐘。
- 讀取公開清單與管理驗證需要網路。請避免在多台裝置同時發布。若預覽尚未同步，稍後重新核對再試。大量照片請分批新增，每次保留之前要公開的勾選項目。上傳中斷時可能留下未列入清單的預覽，這些檔案仍占用 KV 空間。
- Pages 靜態檔案、Functions 請求、KV 儲存與讀寫、Google Drive 容量各有額度。請查看 [KV 限制](https://developers.cloudflare.com/kv/platform/limits/) 與 [Pages Functions 計費](https://developers.cloudflare.com/pages/functions/pricing/)。免費方案達上限可能導致載入或發布失敗。此程式不會自動升級方案。

## 本機驗證

執行 `npm ci`、`npm test` 和 `npm run build`。可使用 `npx wrangler pages dev dist --kv ALBUM` 檢查公開站與未驗證時的拒絕行為。不要把私密檔案放入 dist 或版本控制。
