# 旅跡 · 360° 全景相簿

GitHub Pages 版為靜態網站，首頁只顯示公開內容。先前存入瀏覽器的相簿可從 [本機工作區](./#local) 開啟，當中的操作只影響自己的裝置或已授權的 Drive。下方編輯與備份操作請從工作區進入。

要讓訪客免登入觀看同一個網址、限定管理者更新首頁並將原圖保存在私人 Drive，請參考 [Cloudflare 部署與移轉](./CLOUDFLARE.md)。此版本另使用 Pages Functions、Access 和 KV。

## 發布到 GitHub Pages

1. 解壓縮網站 ZIP。在 GitHub 建立儲存庫，將解壓後的內容放到 main 分支根目錄。確認 index.html 位於根目錄，保留所有資料夾、圖示及授權檔。
2. 開啟儲存庫 Settings → Pages，在 Build and deployment 選擇 Deploy from a branch，再選發布分支和 / (root)（本專案使用 gh-pages），按 Save。
3. 部署完成後，從 Pages 提供的 HTTPS 網址進入。在支援安裝的瀏覽器選擇「安裝應用程式」，iPhone 和 iPad 可用 Safari 的「分享」→「加入主畫面」。

本機可在專案目錄執行 `python3 -m http.server 8000 --bind 127.0.0.1`，再開啟 http://localhost:8000/ 。直接雙擊 HTML 可能因瀏覽器安全限制無法讀取 JSON 或註冊 Service Worker。

**公開前先檢查隱私。** 公開的 Pages 網站允許訪客下載照片、特寫及 JSON。原圖會完整保留 EXIF，可能含拍攝位置。管理操作只影響訪客使用的本機瀏覽器和已連線的 Drive 相簿，無法改動遠端儲存庫。從網站移除相片也不會刪除 Git 歷史。請勿上傳不希望公開的內容。

## 瀏覽與編輯

- 拖曳環顧，雙指或滾輪縮放。使用底部縮圖或「所有足跡」切換場景。按畫面上的相機即可看特寫。
- 點右上角鉛筆新增足跡，選擇 2:1 等距柱狀投影的完整全景 JPG、PNG 或 WebP。新增時另產生 400 × 200 縮圖和 2048 × 1024 全景預覽。原圖及特寫直接沿用輸入檔案的位元組。
- 將想要的構圖移到畫面中心，按鉛筆 → 編輯這一站。可設定開場視角或加入一張中心特寫。重複操作能加入多個特寫。更換主圖後，請檢查舊特寫的位置。
- 未連線時，按「儲存變更」會把新增照片、縮圖、預覽、特寫和旅程資料一起存進瀏覽器的 IndexedDB。看到「已存到此裝置」後，可用同一裝置、相同瀏覽器與相同設定檔從原網址重新開啟。無痕視窗、另一個瀏覽器、獨立安裝的 PWA 或其他裝置可能使用不同的儲存空間。清除網站資料或裝置儲存空間不足可能使本機資料消失。請定期按鉛筆 → 備份 ZIP 到 Google 雲端硬碟或匯出完整網站 ZIP，確認下載成功。只有打算公開照片時才解壓並用新網站內容更新儲存庫，手動移除已不使用的舊照片。匯出需要讀取所有保留的照片，建議在連線良好、記憶體充足的電腦上操作。
- 也可直接修改 data/trips.json。最外層為非空陣列，依顯示順序排列。title、place、date（YYYY-MM-DD）、mood 為文字。photo、preview 和 thumb 皆以 ./photos/ 開頭。yaw、pitch、hfov 為初始水平角、俯仰角、水平視野角，手機直向時會限制過廣的開場視野。hotspots 為陣列，每筆含 title、photo、yaw、pitch，無特寫請填 []。

## Google Drive

網站不使用 Cloudflare。公開版保留六張 CC0 示例，登入後的私人照片不會寫進 GitHub。Google Drive 中既有的 ZIP 仍是獨立備份，不會自動解壓或刪除。

### 登入與分享

網站管理者設定完成後，開啟[旅跡 Google 登入](https://gene12030920.github.io/travel-360/#google)，按「登入 Google」並選擇帳號。相簿只要求 drive.file 權限。登入不會自動公開相片。

- 選擇「開啟私人雲端相簿」即可連線私人相簿，不需要瀏覽器 API 金鑰。亦可從鉛筆選單連線。
- 如已啟用免登入觀看，登入後可直接勾選場景，按「發布至 Google Drive 並取得連結」。未啟用時，管理者可在「設定長期分享」中完成這項設定。訪客可直接開啟收到的觀看連結。
- 分享登入權杖僅在分頁記憶體中使用。若也連線了私人相簿，請從鉛筆選單「登出並清除此裝置的私人快取」一併結束連線。
- 管理者可將公開網頁用戶端 ID 填入 index.html 的 travel-google-client meta 欄位，一次部署即可讓不同裝置使用。另可在 travel-drive-browser 提供已限制網站及 Drive API 的瀏覽器金鑰。網站原始碼公開，切勿填入秘密或未限制的憑證。若只在[管理者設定](https://gene12030920.github.io/travel-360/#google-setup)輸入，設定只會留在該瀏覽器。

### 首次設定

1. 在 [Google Cloud](https://console.cloud.google.com/) 建立或選取專案，啟用 [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com)。
2. 在 [Google Auth Platform](https://console.cloud.google.com/auth/overview) 設定品牌名稱、支援信箱與聯絡信箱。個人帳號選 External，測試模式下在 Audience 的 Test users 加入自己的 Google 帳號。Data Access 加入 https://www.googleapis.com/auth/drive.file 權限。
3. 在 [Clients](https://console.cloud.google.com/auth/clients) 建立「網頁應用程式」OAuth 用戶端。已授權的 JavaScript 來源填入 `https://gene12030920.github.io`，不含 /travel-360/。若自行部署，改為自己網站的來源。
4. 在管理者設定輸入以 .apps.googleusercontent.com 結尾的公開用戶端 ID，儲存並登入。不要輸入密鑰、密碼或權杖。ID 只需在每台裝置的瀏覽器填一次，授權權杖只在本次分頁記憶體裡使用。
5. 選擇「從第一張私人照片開始」，或明確選擇同步目前所有足跡。若已有舊版 ZIP，可選擇從 ZIP 還原，再按鉛筆 → 立即同步。第一次同步將建立「旅跡 360° 私人相簿」資料夾，內含原圖、縮圖、預覽、特寫和 trips.json。請保留此資料夾的私人權限。

### 同步和離線

- 已連線的私人相簿會在儲存編輯時上傳新檔，最後更新旅程清單。看到同步成功後再關閉分頁。移除場景只更新清單，舊照片仍在雲端，會佔用 Drive 容量。
- 在其他裝置使用同一 Google Cloud 專案的用戶端 ID 和同一 Google 帳號登入，即可載入最新的雲端相簿。開著的裝置可按「重新連線並讀取雲端相簿」。避免多台裝置同時編輯。版本衝突或同步失敗時，先匯出 ZIP 保存變更。
- 本機快取存有私人清單和看過的照片，可在同一瀏覽器中免登入開啟。僅在可信任的私人裝置使用。若要清除，請在管理相簿選「登出並清除此裝置的私人快取」。快取模式下不會自動上傳，編輯後會先保存在裝置上。下次開啟會優先顯示尚未同步的變更，請重新連線同步或匯出 ZIP。登出清除私人快取時，不會清除另外儲存的本機相簿。
- 「備份 ZIP 到 Google 雲端硬碟」仍支援系統分享、同步資料夾和 Google 授權上傳。ZIP 是整本相簿的副本。一般瀏覽與同步無需下載整份 ZIP。

## 載入與離線

相簿先顯示縮圖，再載入目前場景可拖曳的 2048px 預覽，最後在相同視角顯示原始解析度的全景。舊版 ZIP 如果沒有預覽，首次同步到私人相簿時會補建。支援 WebGL 的裝置以原始尺寸建立紋理，螢幕呈現的細節仍受縮放比例、GPU 紋理大小和記憶體限制。超出支援範圍時會嘗試顯示平面預覽。未對原檔重新編碼。原圖完成時間依網路及檔案大小而定。

首次連線請等待網站和照片載入。網站主檔、縮圖與看過的照片可在快取仍存在時離線使用。未看過的原圖與特寫可能需要網路。瀏覽器可回收快取。手動替換照片時請使用新檔名並更新 JSON，避免讀到舊快取。若要清除舊照片，可在瀏覽器清除該站資料。GitHub 一般 Git 單檔上限為 100 MiB，網頁上傳單檔上限為 25 MiB，Pages 網站上限為 1 GB。相簿不會為了符合平台限制自動壓縮照片。

## 示例與授權

示範標題、日期和心情是虛構旅遊日記。照片來自 [Poly Haven](https://polyhaven.com/license) 的 CC0 全景素材，保留下載的 8192 × 4096 Tonemapped JPG。威尼斯特寫為第一張的局部裁切。來源為 [Venice Sunrise](https://polyhaven.com/a/venice_sunrise)、[Kiara 8 Sunset](https://polyhaven.com/a/kiara_8_sunset)、[Secluded Beach](https://polyhaven.com/a/secluded_beach)、[Snowy Forest Path 01](https://polyhaven.com/a/snowy_forest_path_01)、[Lakes](https://polyhaven.com/a/lakes)、[Venice Sunset](https://polyhaven.com/a/venice_sunset)。

全景使用 Pannellum，ZIP 使用 fflate。程式庫和授權全文在 vendor/，無須外部 CDN。

## 即時分享

1. 在存有照片的裝置開啟旅跡，按右上角三點相連的分享按鈕。
2. 勾選要分享的場景。預設只送出縮圖、全景預覽、名稱、日期、地點、心情與開場視角。原圖和特寫需另行勾選，原始檔案可能包含定位資料。
3. 按「建立即時連結」，複製或傳送給朋友。訪客不需登入，開啟連結即可獨立環顧。任何取得連結的人都可轉傳連結、保存收到的內容。
4. 分享時保持網頁在前景、螢幕亮著，最多同時 5 位訪客。再次按分享按鈕即可查看人數或停止。停止後無法再連線，已收到的內容無法收回。

原網站網址不會自動公開私人相片。每次開始分享都會建立新連結。相片由分享者的裝置以 WebRTC 傳送，使用 PeerJS 的公開訊號服務及其預設 STUN / TURN 設定，部分連線會經過中繼。雙方可能看見彼此的網路位址。速度取決於分享者的上傳頻寬和觀看人數。若防火牆或行動網路限制連線，可改用另一個網路。這項功能不需要 Google 登入，亦不會更改 Drive 權限。PeerJS 授權見 vendor/peerjs.LICENSE。

<a id="cloud-share"></a>
## 長期雲端分享

在存有相片的裝置按「分享全景」→「長期雲端分享」，勾選場景。預設包含 400px 縮圖、2048px 全景預覽、名稱、地點、日期、心情與初始視角。如要開放下載原始畫質和特寫，另行勾選。這也會保留原始檔內的 EXIF 和定位資訊。

每次發布產生一份獨立副本。用戶端以 Web Crypto AES-GCM 加密清單和相片，再產生 .bin 檔。完整連結的 # 後面帶有金鑰，請只傳給信任的人。訪客不用登入即可查看、下載和轉傳。連結本身不設期限，仍需網站與雲端檔案持續可用。後續編輯不會改變舊副本，需要重新發布才會產生新連結。

### GitHub Pages

1. 按「使用 GitHub Pages」，下載加密檔，保留 album- 開頭的完整檔名。每份限 25 MiB，過大可分批發布。
2. 按「上傳至 travel-360 的 gh-pages 分支」，以儲存庫擁有者身分把 .bin 檔案加入該分支根目錄，按 Commit changes。勿上傳原圖或網站 ZIP。加密檔會保留在公開 Git 歷史中，並占用 Pages 容量。
3. 等待網站部署後回到相簿，按「驗證並取得觀看連結」。停止分享時從發布分支移除該檔案，等網站更新。Git 歷史及已下載的副本仍可能存在。

### Google Drive

1. 在 [Google Cloud](https://console.cloud.google.com/apis/library/drive.googleapis.com) 啟用 Google Drive API，再到[憑證](https://console.cloud.google.com/apis/credentials)建立專用的瀏覽器 API 金鑰。應用程式限制設為「網站」，允許 `https://gene12030920.github.io/*`，API 限制只允許 Google Drive API。這把金鑰會提供給訪客瀏覽器，並使用你的 API 配額。切勿輸入未限制的金鑰、登入權杖或用戶端密鑰。
2. 按「使用 Google Drive」並輸入受限制的瀏覽器金鑰。若已設定上方的 Google OAuth 用戶端，可按「登入 Google 並發布加密檔」。網站只會將這個新檔設為知道連結的任何人可讀。
3. 沒有 OAuth 時，可按「手動下載加密檔」，將該 .bin 檔上傳到 Drive，僅將這個檔案的一般存取權設為「知道連結的任何人」和「檢視者」，允許下載。貼上此檔的 Drive 共用連結，按驗證按鈕。不要分享原始相簿資料夾。
4. 傳給朋友的是驗證完成後的旅跡觀看連結。若要停止新訪客讀取，請將這個 .bin 的一般存取權改回「受限制」，或刪除它。已下載的副本無法收回。

「分享全景」→「雲端連結與待發布紀錄」會保留這個瀏覽器最近 30 筆分享。其他人若能使用同一瀏覽器也可讀取紀錄，請在私人裝置上使用並另存完整連結。手機切換應用程式後若頁面重載，可從待驗證紀錄繼續。
