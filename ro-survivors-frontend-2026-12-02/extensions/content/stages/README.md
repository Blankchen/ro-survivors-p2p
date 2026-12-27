# 新關卡與新怪物

資料驅動：數值、外觀、地圖都在 `extensions/content/data/`，章節檔只決定「開放哪些關卡」與「頭目用什麼招式」。
新增一章只改自己的 `<chapter>.js`，不必動共用檔。

## 檔案

| 檔案 | 內容 |
|---|---|
| `chapter1.js`～`chapter5.js`、`endless.js` | 新關卡的招式與設定。檔名是資料來源的分章，和遊戲裡的 7 章不同 |
| `chapters.js` | 遊戲裡的 7 章：關卡順序、解鎖、難度倍率與建議裝備分數 |
| `editions.js` | 併掉的重複關卡：魔物與頭目改在併入的關卡輪替出場 |
| `pace.js`、`packs.js` | 每場長度；單人關卡的怪物改少改強 |
| `index.js` | 安裝程式（把資料接到遊戲的資料表、分身、解鎖、客串頭目） |
| `kit.js` | 招式元件，與沒寫招式時的預設招式 |
| `moods.js` | 沿用既有地圖時的色調 |
| `drops.js` | 掉落呼叫點（給裝備、卡片區域用） |
| `../data/stages-maps.json` | 31 張新關卡（`stages`）與 15 張既有關卡的補充（`additions`） |
| `../data/stages-monsters.json` | 487 種怪物 |
| `../data/aliases-stages.json` | `monsters`：`{wikiId: 遊戲 ID}`；`stages`：`{wiki 關卡: 遊戲關卡}` |

三份資料由 `HANS_DATA=<資料夾> node scripts/wiki/stages.mjs` 產生（`--list` 印出每關強度），不要手改。
外觀對照在 `scripts/wiki/stages-art.txt`，換算公式寫在 `scripts/wiki/stages.mjs` 開頭。

## 章節檔格式

```js
export default {
  id: "chapter3",
  stages: ["c3_amatsu", "c3_gefenia"],      // stages-maps.json 的 id，依難度順序；寫進來就開放
  skills: k => ({                            // k 是 kit.js 的招式元件
    tengu: [                                 // 鍵一律用 wiki 怪物 ID
      // [中文招式名, 英文名, 冷卻秒數, 觸發距離, 元件]
      ["天狗風", "Tengu Gale", 7, 320, k.cone(310, .8, 1050, 1.9, "sound")],
      ["召喚傘妖", "Call Karakasa", 20, 700, k.summon("karakasa", 3)],
    ],
  }),
  tune: { c3_amatsu: { mood: "rose" } },     // 選填：覆蓋這一關 stages-maps.json 的欄位；script:{…} 直接併入關卡腳本
};
```

- 要列進主線，還要把關卡加進 `chapters.js` 的 `stages`（支線放 `side`）。
- 關卡必須和它的 `after`（前置關卡）一起開放，前置沒開放就永遠鎖住。
- 沒寫招式的頭目會依種族、屬性自動得到 3～4 招，所以可以先開放再慢慢寫。
- 同一隻怪物的分身（`c4f_`、`c5_`、`_b1` 等，資料裡有 `variantOf`）沒寫招式時沿用原怪物的招式。
- 招式名稱、怪物名稱、關卡名稱都是即時依語言切換，不必另外登記翻譯。

## 招式元件

`dmg` 是頭目攻擊力的倍數（一般 1.4～2.4），`ms` 是警示毫秒（900～1500），`gap` 是連續招式的間隔秒數。

| 元件 | 效果 |
|---|---|
| `charge(length, width, ms, dmg, fx, {streak, trailFire:{secs,mult}, darkTrail:{secs,mult}})` | 直線衝撞；fx `dust` `fire` `dark` `blaze` |
| `cone(reach, half, ms, dmg, fx)` | 扇形，half 為半角弧度；fx `slash` `gold` `blaze` `water` `sound` `dark` `venom` |
| `burst(radius, ms, dmg, fx)` | 以自己為中心的圓 |
| `leap(radius, ms, dmg, fx)` | 跳到目標位置砸下 |
| `barrage(count, radius, ms, gap, spread, dmg, fx)` | 連續落點；fx `fire` `holy` `dark` `dust` `water` `thunder` `slash` `gold` `jelly` |
| `blink(radius, ms, dmg, fx)` | 瞬移到目標身邊攻擊 |
| `rings([半徑…], gap, ms, dmg)` | 由內往外的環 |
| `spokes(arms, length, turns, ms, dmg)` | 放射狀扇形，左右交替 |
| `poison(count, radius, ms, gap, spread, dmg, secs, tick)` | 毒池，tick 為每 0.5 秒的倍數 |
| `fire(count, radius, ms, gap, spread, dmg, burn)` | 火池 |
| `spray(length, half, ms, dmg)` | 噴流 |
| `burrow(times, radius, ms, dmg)` | 鑽地後竄出 |
| `lanes(count, width, length, ms, share)`、`gap(reach, degrees, ms, share)`、`chain(count, step, radius, width, ms, share)`、`pillars(count, radius, ms, gap, spread, share)` | 固定比例傷害（最大生命的 share，建議 .2～.3）：柵欄、留缺口的大扇形、連鎖落雷、連續光柱 |
| `meteor()` | 黑暗隕石 |
| `repeat(times, gap, 元件)` | 重複；裡面不能放 `summon` |
| `summon(wikiId, count)` | 召喚小怪，自動換成該關強度並預先載入圖 |

## 資料欄位

怪物：`id name nameEn sprite tint scale level boss hp damage exp speed radius race element size undead ranged variantOf stages`；
`exists` 表示遊戲原本就有（值是遊戲 ID），這種只列基本欄位。

關卡：`id name nameEn chapter tier levels gsMin after side n map mood bgm banner start size mult hpMult mobExp monsters bosses:[{id,t,hp,damage}]`；
最後一隻頭目是 MVP，也是解鎖下一張的依據，全遊戲不可重複。`side` 是節慶支線，後面的關卡不以它為前置。

遊戲內 ID：新怪物直接用 wiki ID；遊戲原有的怪物（或同一隻放進別關）強度不合時，會另立分身 `<關卡>_<wikiId>`，圖、屬性、卡片沿用原怪物。

## 掉落

新怪物預設沿用同階既有裝備。其他區域用 `drops.js` 的 `onStageMonster(fn)` 登記，每隻新怪物都會呼叫一次，先後順序不拘。

## 測試

```
export PYTHON=python CHROME_PATH="C:/Program Files/Google/Chrome/Application/chrome.exe"
node tests/content-stages-browser.mjs c3_amatsu          # 已寫進章節檔的關卡
node tests/content-stages-browser.mjs --try c3_amatsu    # 還沒開放（或前一章還沒開放）也能跑，章節檔寫好的招式照樣使用
```

會真的進場，確認起點可走、每種怪物生成且不卡牆、每隻頭目準時出場、每一招都能放、能過關並解鎖下一張；
截圖在 `test-results/stage-<id>-{start,mobs,boss,mvp,win}.png`，請實際看過色調與大小。

其他測試：

```
node --test tests/content-stages.test.mjs                # 資料、難度曲線、每章都能組裝
node tests/content-stages-party-browser.mjs c2_glast     # 兩個瀏覽器用房號連線打同一張
node tests/content-stages-save-browser.mjs               # 舊存檔、進行中存檔、匯出匯入、選關介面（桌機、直向與橫向手機）
```

調整章節難度後，用滿級角色實測。`--built` 是同階裝備＋星盤都配好，不加就是沒配：

```
node tests/content-balance.mjs c5_rift --third=warlock --route=comet --built --short
```

自己寫測試時可直接用 `tests/helpers/stage-lab.mjs` 的 `openStageLab()` 與 `runStage(page, id)`。
