# Google 雲端存檔

玩家用 Google 登入後，存檔會放進他自己的 Google 雲端硬碟（遊戲專用的隱藏資料夾），手機和電腦登入同一個帳號就能接著玩。不需要伺服器，不登入也能照常遊玩。

`google-drive-config.json` 的 `clientId` 留空時，入口不會出現，也不會連線到 Google。

## 啟用步驟（網站維護者做一次）

1. 到 [Google Cloud Console](https://console.cloud.google.com/) 建立專案，並啟用 **Google Drive API**。
2. 在 **Google Auth Platform** 填 **Branding**：App 名稱、支援信箱、開發者聯絡信箱。首頁填遊戲網址，隱私權政策填 `<遊戲網址>google-drive-privacy.html`。
3. **Audience** 選 **External**。
4. **Data Access** 加入 `https://www.googleapis.com/auth/drive.appdata`，不要加其他權限。
5. **Clients** 建立 **Web application**。**Authorized JavaScript origins** 只填網域，例如 `https://<帳號>.github.io`，不含後面的路徑。**Authorized redirect URIs** 填完整的遊戲網址，例如 `https://<帳號>.github.io/<repo>/`，結尾的斜線不能少；加到主畫面的版本靠它跳回遊戲。
6. 把用戶端 ID 填進 `google-drive-config.json` 的 `clientId`。它是公開資訊；**client secret 不要放進來**，用不到。
7. 自己測試時，在 Audience 把帳號加入 **Test users**。測試模式最多 100 人、授權 7 天到期；要給更多人用，按 **Publish app**。

沒有通過品牌驗證時，Google 的同意畫面只顯示網域，不顯示 App 名稱。

## 同步規則

- 本機存檔仍是遊戲使用的那一份。連上後每分鐘檢查一次，有新進度才上傳；切到背景時也會上傳。
- 每次上傳都是新檔案，並記下它接續哪一個版本，所以兩台裝置同時上傳也不會互相蓋掉。
- 本機沒有新進度、雲端較新：在首頁或選角畫面自動載入。遊戲進行中不會更換存檔。
- 兩邊都有新進度：自動用最後玩的那一份，不詢問。沒用到的雲端版本會保留在雲端；沒用到的本機版本會存進「存檔紀錄」。
  - 這台裝置從沒同步過（例如登入前先建了新角色）時，改用累計擊倒較多的那份。
  - 這台只是打開看看、沒有戰鬥，而另一台有新的戰鬥紀錄時，用另一台的。
- 按「開始遊戲」時若還在確認雲端，會先等最新的存檔載入（最多 12 秒）。
- 雲端保留最近 4 份、之前 6 天每天 1 份，以及最近 3 份沒被選用的版本，可以在面板的「找回較早的存檔」載入。
- 授權約 1 小時到期，只放在記憶體。連過一次後，打開網頁時會先跳到 Google 再立刻跳回來（`prompt=none`，沒有視窗），自動取得新授權並載入較新的存檔；到期後回到首頁或選角畫面時也會這樣續接。遊戲進行中、在房間裡或開著視窗時不會跳轉。
- Google 要求重新登入或選帳號時不會自動處理，首頁按鈕會提示再按一次。連續 2 次沒有結果就停止自動嘗試，手動連上後恢復；按「中斷連線」也會停止。
- 信箱記在這台裝置（`login_hint`），避免同時登入多個 Google 帳號時每次都要選。

## 限制

- 加到手機主畫面的版本會整頁跳到 Google，登入後跳回遊戲，不另開視窗。它和 Safari 的登入狀態分開，第一次要輸入帳號。LINE、Facebook 等 App 的內建瀏覽器不能登入 Google，請改用 Safari 或 Chrome。
- 同一網域下的其他網頁讀得到這個遊戲的本機存檔（瀏覽器的規則），但讀不到只在記憶體裡的 Google 授權。

## 測試

```
node --test tests/drive-sync.test.mjs
node tests/drive-browser.mjs
```

瀏覽器測試使用模擬的 Google，不會連到真正的帳號。
