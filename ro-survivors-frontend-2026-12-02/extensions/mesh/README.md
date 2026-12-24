# 房號連線（免固定主機）原型

輸入同一個房號的瀏覽器會兩兩直連，最多 8 人，每隊最多 3 人。任何時刻由其中一台擔任主機，離線時由識別碼排序最前的在線成員自動接手。

## 檔案

- `mesh.js`：推選主機、同步房間狀態、斷線接手、分裂後合併。不依賴瀏覽器或網路，可單獨測試。
- `network.js`：房號與配對，使用 [Trystero](https://github.com/dmotz/trystero) 0.27.0（MIT，已打包在 `vendor/`）。
- `problems.js`：判斷為什麼有人不在房間，產生面板上的提示。
- `version.js`：取得這個分頁正在執行的遊戲版本。
- `config.js`：`appId`、自訂中繼站、TURN。發布自己的站前請改掉 `appId`。
- `../p2p/room.js`、`../p2p/client.js`：沿用原本的私人廣場，增加狀態備份、還原與重試。

## 連不上時的提示

面板會分別說明四種原因，恢復後提示自動消失：

- 裝置沒有網路。
- 連不上配對伺服器超過 10 秒（一開始就全部失敗則立即顯示）。
- 找到對方，但雙方網路無法直連（約 23 秒後得知）。部分成員連得上時，會寫出連上與連不上的人數。
- 遊戲版本不同。

## 版本檢查

版本就是 `sw.js` 的快取名稱（`ro-shell-…`），由 `scripts/precache.py` 依所有程式、樣式與資料檔計算，部署後自動改變，不需手動更新。由 Service Worker 控制的分頁會詢問該 Worker，所以能分辨仍在執行快取舊版的分頁。

每次心跳都帶版本。版本一致之前只交換版本，不交換房間資料；不同版本各自成為一個房間，互不影響。沒有版本檢查的舊網頁視為不同版本。取不到版本（例如離線）時不阻擋。只要內容有任何改動就算不同版本，因此部署後所有人都要重新整理。

## 本機執行與測試

```
python serve_local.py --allow-relays
node --test tests/mesh.test.mjs
node tests/mesh-browser.mjs          # 主機正常關閉
node tests/mesh-browser.mjs crash    # 主機當掉
node tests/content-connect-browser.mjs  # 連線問題與版本不同的提示
node tests/mesh-relay-live.mjs       # 經公開中繼站配對
```

Windows 請先設定 `PYTHON=python`、`PYTHONUTF8=1`，並用 `CHROME_PATH` 指定 Chrome。

## 已知限制

- 主機當掉（不是正常關閉）約 6 秒後才會接手，這段期間的傷害與掉落可能遺失。
- 全部成員離線後房間就消失，角色存檔仍在各自的瀏覽器。
- 沒有設定 TURN 時，部分網路無法直連。
- 主機可以修改戰鬥結果，只適合互相信任的朋友。
