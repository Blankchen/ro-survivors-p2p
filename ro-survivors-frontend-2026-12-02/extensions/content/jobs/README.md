# 三轉職業

三轉疊在原本的角色上：`character.job`、`advancedJob` 不變，另存 `character.thirdJob = { id, level, exp, talents }`。
每個職業只有一個檔案 `<job>.js`，**新增職業不必改任何共用檔**。名稱、分支、技能清單、圖示、93 個天賦節點都在 `../data/jobs.json`
（由 `HANS_DATA=<資料夾> node scripts/wiki/jobs.mjs` 產生，不要手改）。

| 檔案 | 內容 |
|---|---|
| `<job>.js` | 一個職業：技能行為、天賦中文名、配色。`export default {}` 代表尚未完成，遊戲會略過 |
| `state.js` | 資料定義、轉職條件、配點規則、經驗、外觀（純資料，可在 Node 測試） |
| `effects.js` | 天賦種類 → 實際作用與說明 |
| `skills.js` / `fx.js` | 技能元件與特效元件 |
| `forms.js` | 職業星盤的「換一種打法」終點：招式代號 → `{ a, b }` 兩種施放方式 |
| `panel.js` / `panel.css` | 天賦頁籤的三轉分頁 |
| `rules.js` | 改變打法的規則（追加施放、反擊、分身…），昇華、職業星盤與聖物搭配共用 |
| `ascend.js` | 昇華：每職業 4 個大點選 2 個，換回舊天賦時使用 |
| `balance.js` | 各職業輸出的校正倍率 |
| `index.js` | 主程式掛勾的唯一入口 |

## 新增一個職業

1. 在 `../data/jobs.json` 找到職業：`skills`（`tags`、`cooldown`、`damage` 會直接帶入，沒有的就要自己寫）與 `branches[].nodes`。
2. 改寫 `<job>.js`，範例見 `rune_knight.js`：

```js
export default {
  outfit: { hue: 208, saturation: 0.9, light: 1.02 }, // 沿用進階二轉圖集時衣服的色相；膚色與金屬色不動
  // requires: { stage: "geffen_dungeon", jobLevel: 50 }, // 選填，預設：原職業 Job 滿級＋進階二轉；../progress.js 可改成不看等級，或恢復要通過 stage
  // names: { m: { en: "Kagerou", zh: "影狼" }, f: { en: "Oboro", zh: "朧" } }, // 選填，男女名稱不同時才寫
  // requires 裡也可以寫 hp: 0.25，表示額外最大 HP 比例
  // 和 hp 同層的 passive: [0.4, 1, 0.5] 可調低各分支共用天賦（p0～p8）的輸出數值，生存類不受影響
  // grants: ["native_skill"],   // 選填，轉職就能用的現有技能
  // hooks: { hit(game, enemy, dealt, hit) {}, cast(game, weapon) {}, kill(game, enemy) {}, tick(game, dt) {} }, // 選填
  skills: {
    ignition_break: { /* 見下 */ },   // 鍵必須與 jobs.json 的 skills 完全相同，一個都不能少
  },
  talents: [ { p0: "符文解讀", s1a1: "雙重引爆" }, {}, {} ], // 每個分支的節點中文名（超級初心者只有一個分支）；learn 節點自動用技能名，不必寫
};
```

`hooks` 對所有職業的戰鬥都會觸發，開頭要先判斷 `game.stats.ext.thirdJob === "<job>"`。
說明文字用自己的話寫，不要複製 wiki。節點效果說明由數值自動產生。

### 技能欄位

| 欄位 | 說明 |
|---|---|
| `type` | `single`、`aoe`、`control`、`zone`、`buff` |
| `tags` | 必含 `physical`／`magic`／`hybrid`，物理再加 `melee` 或 `ranged`；一個屬性 `neutral fire water wind earth holy ghost poison shadow` |
| `range` | 自動施放需要多近才有敵人 |
| `self` / `ground` | 以自己為中心／落在敵人腳下。都不寫就是鎖定敵人 |
| `allowWithoutEnemy` | 配合 `self`，沒有敵人也施放 |
| `pick` | `nearest`（預設）、`strongest`、`cluster`、`random` |
| `damage`、`power` | 單次傷害＝`damage × 1.5 × power`，每級卡 +16%。平衡時只調 `power` |
| `cooldown`、`castTime`、`duration` | 秒 |
| `radius`、`width`、`length` | 有寫 `radius` 或 `width` 才吃範圍天賦與升級卡 |
| `count`、`countCards` | 攻擊次數；升級卡最多再加 `countCards`（預設 2） |
| `heals` | 治療技能：自己低於 80% HP 或隊友受傷才施放 |
| `needsShield`、`swing`、`noRepeat` | 要盾牌／用攻擊動作／不連續施放 |
| `color`、`sound`、`text: [英, 中]` | 特效顏色、現有音效名稱、技能說明 |
| `canCast(game, weapon)`、`onHurt({game, enemy, weapon})` | 選填 |
| `cast(ctx)` | 技能行為 |

技能在遊戲裡的 ID 是 `third_<技能>`。

### `cast(ctx)` 的工具

資料：`game weapon skill id level mod enemy point origin radius scale count duration visualOnly random`。
`count`、`duration`、`radius` 已含天賦與升級卡，**請用它們而不是寫死**，否則對應的天賦沒有作用。

- 傷害：`hit(敵人, 倍率, 狀態)`、`area(位置, 倍率或 e=>倍率, 狀態, 半徑)`、`cone(目標點, 長度, 角度, 倍率, 狀態)`、
  `line(目標點, 長度, 寬度, 倍率, 狀態)`、`field(位置, 次數, 間隔, 倍率, 狀態)`、`targets(數量, pick, 範圍)`、`around(位置, 半徑)`
- 召喚物／砲台：`turret(位置, { every, range, shoot(敵人), pick, sprite, scale })`，持續 `duration` 秒
- 時間：`after(秒, fn)`、`repeat(次數, 間隔, fn(i), 延遲)`
- 輔助：`buff({ damage, speed, crit, reduction, haste, castHaste, regen, armor, flee, lifesteal, trueSight }, { seconds, party })`、
  `heal(最大 HP 比例)`、`status(敵人, 狀態)`。`party: true` 只會分享 `blessing castHaste haste regen`；`haste` 的單位是百分點（10 = 10%）
- 狀態：`knock, stun+stunChance, slow, blind, freeze, bleed, mark+markTime, weaken+weakenTime, critDmg, critBonus`
- 畫面：`ring decal str sheet sparks impact beam slash fan shake sound`。`str(名稱, 位置, 倍率)` 用現有 `str_*`，`sheet` 用 `fx_*`，`sparks` 用 `tex_*`；不要新增圖檔

`visualOnly` 是播放隊友的施放：上面所有工具都已處理，自己直接改 `game` 狀態前要先判斷它。

### 天賦種類

- 全身：`haste dmg crit critDmg hp area guard armor flee speed boss pierce double`
- 該技能：`skillHaste skillDmg skillArea skillCount skillTime`（沒有傷害的增益技能，`skillDmg` 改為提高增益效果）
- 命中附加：`mark critHit slow stun bleed weaken blind`；施放後增益：`buffDmg buffSpeed buffCrit`
- 終極：`heavy quick echo long more control field chain execute refresh leech empower auto`

技能缺少欄位會讓節點沒有作用（例如有 `skillTime` 節點卻沒寫 `duration`），`content-jobs.test.mjs` 會列出來。

## 職業星盤與流派

每個三轉職業與超級初心者都有一張星盤，一轉到三轉的招式都在同一張圖上，取代天賦、昇華、能力星盤與輔助寶石。
檔案在 `../tree/`：

| 檔案 | 內容 |
|---|---|
| `data.js` | 格式說明、點數、十字斬首者與咒術士的星盤 |
| `jobs/<job>.js` | 其他職業的星盤，一職業一檔 |
| `classics.js` | 每個職業一條「經典流派」（參考 iRO Wiki 的常見打法），併進 `TREES` 的推薦路線；沒有核心聖物 |
| `chart.js` | 圖與配點規則；存在 `thirdJob.tree = { v, on, nodes }`，讀取時重新檢查 |
| `effects.js` | 點亮的星星 → 實際作用與說明 |
| `power.js` | 每個終點的威力倍率，由量測產生，不要手改；好幾個職業共用的招式另存成 `職業:招式` |
| `cores.js` | 核心星（每個職業共用八顆，咒術士與元素使在天賦星盤另有「三導管」「三箭齊發」，最多點兩顆、不花點數）與職業專屬機制 `TRAITS`；數值、說明與效果都在這裡，用 `node tests/tree-balance.mjs <job> --cores` 量輸出 |
| `bonds.js` | 聖物搭配：每條推薦路線一件核心聖物，以及該找的詞條與卡片 |
| `panel.js` / `panel.css` | 星盤畫面與流派卡 |
| `wheel.js` | 天賦星盤（`WHEELS` 列出的職業才用）：六條風格分支、各流派推薦點法。存在 `thirdJob.tree.style = { nodes, path }`，舊的 `tree.nodes` 不動，`tree.classic` 為真時換回舊星盤 |
| `styles.js` | 九種風格的數值與機制 `FX`，星星、套卡、MVP 核心共用。附帶傷害都以「你每秒對一隻敵人的傷害」為準，單發大小不影響；用 `node tests/style-balance.mjs <job> [流派]` 量 |
| `wheel-jewels.js` | 星盤珠寶在天賦星盤的效果 `USES`、嵌的規則與自動嵌；存在 `tree.jewels = { 分支: 珠寶 }`。用 `tests/content-balance.mjs --jewels=all` 量 |
| `card-panel.js` | 卡片頁的流派套卡 |

卡片標籤在 `../data/card-tags.js`（每張最多兩個，另列 MVP 卡與小王卡，其餘是小怪卡）。副官 `AIDE` 與群聚 `SWARM` 的數值在 `styles.js`；新增卡片時小王卡要加進 `MINI`。全由 MVP 卡組成的套裝在 `../sets/resolve.js` 改看卡冊。

`WHEELS` 的職業帶 `KIT_SIZE` 招進場，存在 `style.kit`，沒選過就用流派的招；要讓其他職業也用，在 `WHEELS` 加一筆再量平衡。

場內的技能格、重抽與放逐依星盤調整，寫在 `../run-skills.js`。

場內升級是「戰場卡」，寫在 `../run-cards.js`：一般等級自動強化招式，到 `PICKS` 的等級停下來挑一張只在這一場有效的效果。開場只有一招，其餘由 `run-jobs.js` 的 `lockSkills` 鎖著，`LEARN` 的等級才給新招。卡片不綁招式：風格卡直接用 `tree/styles.js` 的分支，條件卡與保命卡加在 `CARDS`（圖示、名稱、三階數值、說明，`tags` 與 `stat` 決定和哪種配裝搭配），效果寫在同一檔最下面的掛鉤；`PACTS` 是場內事件的祭壇才拿得到的契約。隨機事件、異象與魔氣在 `../run-events.js`。對戰、公會戰、世界王與無盡不使用。

新增一張星盤：

1. 照 `data.js` 開頭的格式寫 `tree/jobs/<job>.js`，在 `data.js` 匯入並加進 `TREES`。用到 `["form", …]` 的招式在 `forms.js` 寫兩種施放方式。
2. 在 `index.html` 依字母順序補上 `modulepreload`。
3. 跑 `node tests/tree-balance.mjs <job> --ends --write`，量出每個終點的威力。
4. 在 `bonds.js` 為每條路線選一件核心聖物，用 `node tests/tree-balance.mjs <job> --relic` 確認沒有過強。
5. 跑下面的星盤測試，並親眼看過手機截圖。

## 測試

```sh
export PYTHON=python PYTHONUTF8=1 CHROME_PATH="C:/Program Files/Google/Chrome/Application/chrome.exe"
node tests/jobs-lab.mjs <job>            # 真瀏覽器建立滿級角色，施放每招並列出命中、傷害、增益、狀態
node tests/jobs-lab.mjs <job> --shots    # 另存每招畫面 test-results/jobs-<job>-<技能>.png，務必親眼看過
node tests/jobs-lab.mjs <job> --damage   # 與停在進階二轉的同角色比較整體傷害
node --test tests/content-jobs.test.mjs  # 資料、天賦有無作用
node --test tests/tree.test.mjs          # 星盤資料、配點、聖物搭配
node tests/tree-browser.mjs              # 星盤與流派卡（手機；加 desktop 是桌機）
```

`--damage` 分別用 1 隻與 12 隻木樁跑 60 秒，為兩個角色各挑最強的一組技能。目標是每個分支的平均倍率落在 1.3～1.6；
亂數固定，同一份程式每次結果相同。超出範圍就調整 `power`，不要改共用公式。範圍技通常要壓到 0.2～0.4。

完整流程（介面轉職、配點、匯出匯入、組隊）的範例在 `tests/content-jobs-browser.mjs`；只跑組隊加參數 `party`。
