# 房號連線（免固定主機）原型

輸入同一個房號的瀏覽器會兩兩直連，最多 8 人，每隊最多 3 人。任何時刻由其中一台擔任主機，離線時由識別碼排序最前的在線成員自動接手。

## 檔案

- `mesh.js`：推選主機、同步房間狀態、斷線接手、分裂後合併。不依賴瀏覽器或網路，可單獨測試。
- `network.js`：房號與配對，使用 [Trystero](https://github.com/dmotz/trystero) 0.27.0（MIT，已打包在 `vendor/`）。
- `config.js`：`appId`、自訂中繼站、TURN。發布自己的站前請改掉 `appId`。
- `../p2p/room.js`、`../p2p/client.js`：沿用原本的私人廣場，增加狀態備份、還原與重試。

## 本機執行與測試

```
python serve_local.py --allow-relays
node --test tests/mesh.test.mjs
node tests/mesh-browser.mjs          # 主機正常關閉
node tests/mesh-browser.mjs crash    # 主機當掉
node tests/mesh-relay-live.mjs       # 經公開中繼站配對
```

Windows 請先設定 `PYTHON=python`、`PYTHONUTF8=1`，並用 `CHROME_PATH` 指定 Chrome。

## 已知限制

- 主機當掉（不是正常關閉）約 6 秒後才會接手，這段期間的傷害與掉落可能遺失。
- 全部成員離線後房間就消失，角色存檔仍在各自的瀏覽器。
- 沒有設定 TURN 時，部分網路無法直連。
- 主機可以修改戰鬥結果，只適合互相信任的朋友。
