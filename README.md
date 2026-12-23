# 旅跡 · 360° 全景相簿

純靜態網站，直接使用 HTML、CSS、JavaScript 與 JSON。無須建置、帳號、伺服器程式或資料庫。

## 發布到 GitHub Pages

1. 解壓縮網站 ZIP。在 GitHub 建立儲存庫，將解壓後的內容放到 main 分支根目錄。確認 index.html 位於根目錄，保留所有資料夾、圖示及授權檔。
2. 開啟儲存庫 Settings → Pages，在 Build and deployment 選擇 Deploy from a branch，再選發布分支和 / (root)（本專案使用 gh-pages），按 Save。
3. 部署完成後，從 Pages 提供的 HTTPS 網址進入。在支援安裝的瀏覽器選擇「安裝應用程式」，iPhone 和 iPad 可用 Safari 的「分享」→「加入主畫面」。

本機可在專案目錄執行 `python3 -m http.server 8000 --bind 127.0.0.1`，再開啟 http://localhost:8000/ 。直接雙擊 HTML 可能因瀏覽器安全限制無法讀取 JSON 或註冊 Service Worker。

**公開前先檢查隱私。** 公開的 Pages 網站允許訪客下載照片、特寫及 JSON。原圖會完整保留 EXIF，可能含拍攝位置。管理操作只影響訪客自己的分頁，無法改動遠端儲存庫。從網站移除相片也不會刪除 Git 歷史。請勿上傳不希望公開的內容。

## 瀏覽與編輯

- 拖曳環顧，雙指或滾輪縮放。使用底部縮圖或「所有足跡」切換場景。按畫面上的相機即可看特寫。
- 點右上角鉛筆新增足跡，選擇 2:1 等距柱狀投影的完整全景 JPG、PNG 或 WebP。新增時只產生一張 400 × 200 預覽。原圖及特寫直接沿用輸入檔案的位元組。
- 將想要的構圖移到畫面中心，按鉛筆 → 編輯這一站。可設定開場視角或加入一張中心特寫。重複操作能加入多個特寫。更換主圖後，請檢查舊特寫的位置。
- 所有變更只暫存在分頁記憶體中。離開前按鉛筆 → 儲存到 Google 雲端硬碟或匯出完整網站 ZIP，確認下載成功。只有打算公開照片時才解壓並用新網站內容更新儲存庫，手動移除已不使用的舊照片。匯出需要讀取所有保留的照片，建議在連線良好、記憶體充足的電腦上操作。
- 也可直接修改 data/trips.json。最外層為非空陣列，依顯示順序排列。title、place、date（YYYY-MM-DD）、mood 為文字。photo 和 thumb 皆以 ./photos/ 開頭。yaw、pitch、hfov 為初始水平角、俯仰角、水平視野角，手機直向時會限制過廣的開場視野。hotspots 為陣列，每筆含 title、photo、yaw、pitch，無特寫請填 []。

## Google 雲端硬碟備份

按鉛筆 → 儲存到 Google 雲端硬碟。每次會將整份相簿打包成獨立的 ZIP，保留原圖。網站不會自動同步，儲存到 Drive 也不會修改公開網站。

- 手機支援分享 ZIP 時，點分享並在系統選單中選 Google Drive 及目的地。桌機可選 Drive 電腦版同步的資料夾。若沒有這些選項，請下載 ZIP 並在 Drive 中上傳。請確認雲端已出現檔案再離開。
- 直接上傳選項需要先在 [Google Cloud](https://console.cloud.google.com/) 啟用 Google Drive API、設定 Google Auth Platform 同意畫面（測試狀態請加入自己的帳號），建立網頁應用程式 OAuth 用戶端，將 https://gene12030920.github.io 設為已授權的 JavaScript 來源。只在相簿填入公開的用戶端 ID，請勿輸入密鑰。ID 記在本機瀏覽器，存取權杖只在本次上傳時使用。授權範圍為 drive.file，每次建立一個新檔於「我的雲端硬碟」根目錄。其他裝置可以使用相同用戶端 ID。
- 讀回時，點鉛筆 → 從備份開啟相簿，從裝置的 Drive 選擇器或下載位置選取完整 ZIP，無須解壓。請使用本站原樣匯出的 ZIP。讀回僅在本分頁有效，編輯後請再次備份。

## 載入與離線

相簿先顯示縮圖，只載入目前的全景原檔。支援 WebGL 的裝置以原始尺寸建立紋理，螢幕呈現的細節仍受縮放比例、GPU 紋理大小和記憶體限制。超出支援範圍時會嘗試顯示平面預覽。未對原檔重新編碼。原圖完成時間依網路及檔案大小而定。

首次連線請等待網站和照片載入。網站主檔、縮圖與看過的照片可在快取仍存在時離線使用。未看過的原圖與特寫可能需要網路。瀏覽器可回收快取。手動替換照片時請使用新檔名並更新 JSON，避免讀到舊快取。若要清除舊照片，可在瀏覽器清除該站資料。GitHub 一般 Git 單檔上限為 100 MiB，網頁上傳單檔上限為 25 MiB，Pages 網站上限為 1 GB。相簿不會為了符合平台限制自動壓縮照片。

## 示例與授權

示範標題、日期和心情是虛構旅遊日記。照片來自 [Poly Haven](https://polyhaven.com/license) 的 CC0 全景素材，保留下載的 8192 × 4096 Tonemapped JPG。威尼斯特寫為第一張的局部裁切。來源為 [Venice Sunrise](https://polyhaven.com/a/venice_sunrise)、[Kiara 8 Sunset](https://polyhaven.com/a/kiara_8_sunset)、[Secluded Beach](https://polyhaven.com/a/secluded_beach)、[Snowy Forest Path 01](https://polyhaven.com/a/snowy_forest_path_01)、[Lakes](https://polyhaven.com/a/lakes)、[Venice Sunset](https://polyhaven.com/a/venice_sunset)。

全景使用 Pannellum，ZIP 使用 fflate。程式庫和授權全文在 vendor/，無須外部 CDN。
