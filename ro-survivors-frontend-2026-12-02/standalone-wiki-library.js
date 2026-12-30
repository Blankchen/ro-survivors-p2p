import { advancedSkillsFor } from "./standalone-advanced-skills.js";
import { extensions } from "./extensions/index.js";
import { ALICE_PET, KNIGHTS_ID, KNIGHTS_STAGE, PRISON_ID } from "./standalone-glast-heim.js";
import { ABYSS_ID } from "./standalone-abyss-lake.js";
import { glastAdvancement } from "./standalone-glast-heim-story.js";
import { AWAKENING, AWAKENING_JOBS } from "./standalone-awakening.js";
import { isRaidStage, PARTY_LIMIT, partyStageAllowed } from "./standalone-party-protocol.js";
import { TIME_STOP } from "./standalone-time-stop.js";
import { FURY_SECONDS, BOSS_FURY_MULTIPLIER } from "./standalone-boss-fury.js";
import { STANDALONE_TOWER_RESUME_WINDOW } from "./standalone-tower.js";
import { ADVANCED_DAMAGE_NEWS, EDITION_NEWS } from "./standalone-wiki-news.js";
import { OLDER_NEWS } from "./standalone-wiki-news-old.js";
import { progress, CHANGE_JOB_LEVEL } from "./extensions/content/progress.js";
import { CHAPTERS } from "./extensions/content/stages/chapters.js";
import { thirdDefs } from "./extensions/content/jobs/state.js";
import { TREES, BASE_POINTS, LEVELS_PER_POINT, SKILL_LIMIT } from "./extensions/content/tree/data.js";
import { bondOf } from "./extensions/content/tree/bonds.js";
import { CHART_PERKS } from "./extensions/content/run-skills.js";
import { EVERY, LEARN, MAX_RANK, PICKS } from "./extensions/content/run-cards.js";
import { EVENTS } from "./extensions/content/run-events.js";
import { KIT_SIZE } from "./extensions/content/tree/wheel.js";
import { CORES, CORE_LIMIT, TRAITS } from "./extensions/content/tree/cores.js";
import { AIDE, SWARM, STYLES, linesOf } from "./extensions/content/tree/styles.js";

const percent = value => Math.round(value * 100) + "%";
const clock = seconds => Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
// Keep the original slot, stat and combat references alongside the standalone
// guides. All names, portraits and tables are resolved in the current language.
export function createWikiLibrary(data) {
  const { tr, wikiLink, box, banner, paragraph: p, image, sprite, art, icon, item, card, mob, jobs } = data;
  // 這一版不用打劇情，只有劇情的關卡不會出現在選關畫面。
  const stages = data.stages.filter(stage => !stage.storyOnly);
  const t = (zh, en, pt = en) => tr(en, en, zh, pt, en);
  const pages = new Map(data.native.map(page => [page.id,{...page}]));
  const stage = id => stages.find(s => s.id === id);
  const face = id => image(sprite(id,1));
  const group = {
    basics: tr("Primeros pasos","Getting started","冒險入門","Primeiros passos","はじめに"),
    world: tr("Mundo","World","遠征與活動","Mundo","遠征とイベント"),
    character: tr("Personaje","Character","角色養成","Personagem","キャラクター"),
    loot: tr("Botín","Loot","裝備與收藏","Saque","装備と収集"),
    combat: tr("Combate","Combat","戰鬥機制","Combate","戦闘"),
    online: tr("En línea","Online","連線與交易","Online","オンライン"),
  };
  const groups = [
    ["",["home"]],
    [group.basics,["news","start","plaza","saves","more"]],
    [group.world,["stages","monsters","festival","special","tower"]],
    [group.character,["jobs","skills","talents","progress","stats","deity","pets"]],
    [group.loot,["equip","cards","moregear","gear","jewels","collection","quality"]],
    [group.combat,["run","damage","survival","curves"]],
    [group.online,["online"]],
  ];
  function add(id, name, sub, portrait, background, body) {
    const category = groups.find(([,ids]) => ids.includes(id))[0];
    pages.set(id, { id, name:()=>name, sub:()=>sub, face:()=>face(portrait),
      render: indexing => banner(name,sub,category,{art:art(background),face:indexing ? "" : image(sprite(portrait,1.8))}) + body(indexing) });
  }
  const links = (...ids) => `<div class="wk-links" data-wk-skip>${ids.map(id=>wikiLink(id,pages.get(id).name())).join("")}</div>`;
  const article = (title,...lines) => box(title, lines.map(p).join(""));
  function appendGuide(id, renderGuide) {
    const page = pages.get(id), render = page.render;
    page.render = indexing => render(indexing) + renderGuide();
  }
  const npc = (id,title,body,to) => `<div class="wk-npc"><span class="wk-npc-face">${face(id)}</span><div>
    <b>${title}</b><small>${body}</small>${to ? links(to) : ""}</div></div>`;
  const advancedNews = {...ADVANCED_DAMAGE_NEWS, title:t("進階二轉技能傷害提高","Advanced skills hit harder","Habilidades avançadas mais fortes")};
  const home = t("冒險百科","Adventurer’s guide", "Guia do aventureiro");
  pages.set("home", {id:"home",name:()=>home,sub:()=>t("圖書館總覽","Library index", "Índice da biblioteca"),face:()=>face("npc_librarian"),
    render() {
      const featured = [
        ["stages","payon","mastering",stages.length,t("張地圖","maps", "mapas")],
        ["skills","glast_heim","npc_knight",jobs.length,t("種職業","jobs", "classes")],
        ["cards","xmas","marin",data.cardCount(),t("張卡片","cards", "cartas")],
      ];
      return banner(home, t("從第一場遠征到配出自己的流派","From your first expedition to a build of your own", "Da primeira expedição à sua própria build"),
        "RO Survivors", {art:art("prontera"), face:image(sprite("npc_librarian",2))}) +
        `<div class="wk-featured">${featured.map(([id,map,portrait,count,unit])=>`
          <button type="button" data-wk-go="${id}" style="--art:url('${art(map)}')">${image(sprite(portrait,1.5))}
          <span><b>${pages.get(id).name()}</b><small>${count} ${unit} ›</small></span></button>`).join("")}</div>
        ${box(t("最新調整","Latest changes","Ajustes recentes"),p(`${EDITION_NEWS[0].date}｜${t(...EDITION_NEWS[0].title)}`) + links("news"))}
        <div class="wk-directory">${groups.slice(1).map(([title,ids])=>`<section><h3>${title}</h3>
        ${ids.map(id=>`<button type="button" data-wk-go="${id}"><span>${pages.get(id).face()}</span>${pages.get(id).name()}<i>›</i></button>`).join("")}</section>`).join("")}</div>`;
    }});

  add("plaza",t("噴泉廣場","Fountain plaza", "Praça da Fonte"),t("NPC 位置與服務","NPCs and services", "NPCs e serviços"),"npc_knight","prontera",()=>
    p(t("出發前在這裡整備。靠近 NPC 後按交談鍵，或直接點選。用房號連線時，同房的朋友也會出現在這裡。",
      "Prepare here before you leave. Walk up to an NPC and press talk, or tap them. Friends in your room appear here too.",
        "Prepare-se aqui antes de partir. Aproxime-se de um NPC e fale, ou toque nele. Amigos da sua sala também aparecem.")) +
    box(t("遠征與裝備","Expeditions & gear", "Expedições e equipamentos"),`<div class="wk-npcs">` +
      npc("npc_knight",t("遠征隊長","Expedition Captain", "Capitão da Expedição"),t("選關、續玩、每週挑戰與深淵。","Expeditions, resume, weekly challenge and the Abyss.", "Expedições, continuar, desafio semanal e o Abismo."),"stages") +
      npc("npc_vendor",t("裝備商人","Gear Merchant", "Mercador de Equipamentos"),t("賣裝備與卡片換卡普拉點數，可以買初始武器與收藏商店的裝備，也能用 3 張重複的卡換 1 張指定的卡、用同一關的卡召喚那一關的王，或 10 張卡轉蛋換 1 張。遠征勳章和通貨石不賣，只能打關卡拿。選角畫面也能賣裝。","Sell gear and cards for Kafra Points. Get starter weapons and Collection gear. Spare cards can be exchanged, used to summon a boss, or put into a card draw. Medals and orbs are never sold; they only come from runs. Also available at character selection.",
        "Venda equipamentos e cartas por pontos Kafra. Leve armas iniciais e itens da Coleção. Medalhas e orbes não são vendidos. Também disponível na seleção de personagens."),"gear") +
      npc("npc_smith",t("鐵匠忽克連","Hollgrehenn", "Hollgrehenn"),t("強化到 +8 必定成功，之後越高越難。裝備不會壞，+10 以後失敗會掉 1 級。","Upgrading can’t fail up to +8. After that it gets harder. Gear never breaks, but past +10 a failure costs one level.", "Até +8 a melhoria não falha. Depois fica mais difícil: o equipamento nunca quebra, mas após +10 uma falha custa um nível."),"gear") +
      npc("npc_jeweler",t("珠寶商","Jeweler", "Joalheiro"),t("粉碎、製作與鑲嵌 T3 以上裝備的寶石。","Break, craft and socket jewels for T3+ gear.", "Triture, crie e encaixe gemas em equipamentos T3 ou superiores."),"jewels") +
      npc(data.santa,t("聖誕老人","Santa Claus", "Papai Noel"),t("開禮物、製作許願襪或前往薑餅城。","Open gifts, craft stockings or visit Lutie.", "Abra presentes, crie meias ou visite Lutie."),"festival") + "</div>") +
    box(t("角色服務","Character services", "Serviços para personagens"),'<div class="wk-npcs">' +
      npc("npc_minister",t("事蹟記錄者","Chronicler", "Cronista de Feitos"),t("查成就，花事蹟點數解鎖重抽、不再出現、更常出現與復活。","View achievements and spend points on rerolls, banish, focus and revival.", "Veja as conquistas e use os pontos para sortear de novo, banir, focar ou reviver."),"more") +
      npc("npc_petkeeper",t("寵物管理員","Pet Keeper", "Cuidadora de Mascotes"),t("購買寵物配件、進化忠誠的寵物。","Buy accessories or evolve loyal pets.", "Compre acessórios ou evolua mascotes leais."),"pets") +
      npc("npc_stylist",t("造型師","Stylist", "Estilista"),t("免費更換髮型、髮色與服裝染色。","Change hairstyle, hair color and dye for free.", "Mude o penteado, a cor do cabelo e a tintura de graça.")) +
      npc("npc_kafra",t("預設組合卡普拉","Preset Kafra", "Kafra de Presets"),data.presetHelp()) +
      npc("npc_librarian",t("圖書館員","Librarian", "Bibliotecário"),t("首頁的 Wiki 按鈕也能開啟這本百科。","You can also open this guide from the title screen.", "Este guia também fica disponível na tela inicial."),"home") + "</div>") +
    article(t("技能測試場","Skill testing ground", "Teste de habilidades"),
      t("在噴泉廣場找遠征隊長右側的圖書館員。選一招技能、單隻或一群波利及寶箱道具，再選 15 張普通升級卡。測試沿用角色的裝備和天賦。",
        "Visit the librarian to the right of the Expedition Captain in the fountain plaza. Choose one skill, a single Poring or a group, chest items and 15 common upgrades. Your gear and talents carry over.",
          "Procure o bibliotecário à direita do Capitão da Expedição na Praça da Fonte. Escolha uma habilidade, um Poring ou um grupo, itens de baú e 15 melhorias comuns. Seus equipamentos e talentos continuam valendo."),
      t("視窗最上面的「自由練習」可以用自己的配招，也可以選一條流派，招式一次帶齊；沒有星盤的角色自己挑招式。目標打不死、不限時間，隨時看每秒傷害與各技能占比，戰鬥中也能換流派、目標數量與升級卡張數。也能拿掉卡片、裝備詞條或星盤，看傷害差多少。",
        "Free practice, at the top of the window, brings every skill of the build you pick; characters without a chart choose their own. Targets never die and there is no time limit. Watch damage per second and each skill's share, and change the build, targets or upgrade cards at any time. Take off your cards, gear affixes or star chart to see how much damage each adds.",
          "O treino livre, no topo da janela, leva todas as habilidades da build escolhida; personagens sem mapa escolhem as suas. Os alvos não morrem e não há limite de tempo. Veja o DPS e a participação de cada habilidade e troque a build, os alvos ou as cartas quando quiser. Remova cartas, afixos ou o mapa estelar para ver quanto dano cada um traz."),
      t("測試持續 5 分鐘。可複製總傷害、每秒傷害與每 30 秒的統計。測試沒有經驗或掉寶，也不會覆蓋未完成的遠征。",
        "After five minutes, copy your total damage, DPS and 30-second breakdown. Practice gives no EXP or loot and keeps your saved expedition intact.",
          "Após 5 minutos, copie o dano total, o DPS e o dano a cada 30 segundos. O teste não dá EXP nem saque e preserva a expedição salva.")) +
    article(t("塔之守護者與傭兵團長","Tower Keeper and Mercenary Captain", "Guardião da Torre e Capitão Mercenário"),
      t("塔之守護者帶你挑戰無盡之塔。","The Tower Keeper opens the Endless Tower.", "O guardião abre a Torre sem Fim."),
      t("傭兵團長可以雇一位傭兵：戰士、法師、弓箭手、盜賊或牧師。傭兵跟著你進關卡打怪或補血，怪物不會打他；可以借裝備給他穿，裝備強弱會影響他的輸出。",
        "Hire one mercenary from the Mercenary Captain: warrior, mage, archer, thief or priest. They fight or heal beside you, monsters ignore them, and the gear you lend them affects their damage.",
          "Contrate um mercenário: guerreiro, mago, arqueiro, gatuno ou sacerdote. Ele luta ou cura ao seu lado, os monstros o ignoram e o equipamento emprestado afeta o dano.")) + links("skills","tower","online"));

  add("saves",t("存檔","Saves", "Progresso"),t("本機、Google 雲端、備份與匯入","Local, Google Drive, backup and import", "Local, Google Drive, cópia e importação"),"npc_kafra","byalan",()=>
    article(t("進度存在哪裡","Where progress is kept", "Onde fica o progresso"),
      t("進度存在這台裝置的瀏覽器，不用註冊。清除網站資料就會消失，換裝置也不會自動跟著走，所以請用下面任一種方式備份。",
        "Progress stays in this browser, with no sign-up. Clearing site data deletes it and it does not follow you to another device, so back it up in one of the ways below.",
          "O progresso fica neste navegador, sem cadastro. Limpar os dados do site apaga tudo e ele não acompanha outro dispositivo; faça uma cópia por um dos meios abaixo.")) +
    article(t("Google 雲端存檔","Google Drive saves", "Salvar no Google Drive"),
      t("在首頁連上 Google 帳號後，存檔會放進你自己的 Google 雲端硬碟，手機和電腦登入同一個帳號就能接著玩。打開遊戲時自動載入較新的那一份。兩邊都有新進度時，用最後玩的那一份，沒用到的版本仍會保留。",
        "Connect a Google account on the title screen to keep your save in your own Google Drive and continue on another device. The newer save loads when the game opens. If both devices have new progress, the last one played is used and the other version is kept.",
          "Conecte uma conta Google na tela inicial para guardar o progresso no seu Google Drive e continuar em outro dispositivo. O mais recente é carregado ao abrir o jogo. Se os dois tiverem progresso novo, vale o último jogado e a outra versão é mantida."),
      t("在面板的「找回較早的存檔」可以載回之前的版本。LINE、Facebook 等 App 內建的瀏覽器不能登入 Google，請改用 Safari 或 Chrome。",
        "Earlier versions can be restored from the same panel. Browsers inside apps such as LINE or Facebook cannot sign in to Google; use Safari or Chrome.",
          "Versões anteriores podem ser restauradas no mesmo painel. Navegadores dentro de apps como LINE ou Facebook não entram no Google; use Safari ou Chrome.")) +
    article(t("匯入其他版本","Import from other editions", "Importar de outras edições"),
      t("「匯入其他版本」可以把漢斯版或其他分站的角色、裝備、卡片和寵物加進來，現有角色會保留。",
        "Import from other editions adds characters, gear, cards and pets from another site. Your current characters stay.",
          "Importar de outras edições adiciona personagens, equipamentos, cartas e mascotes de outro site. Os personagens atuais permanecem.")) +
    article(t("本機存檔自動搬移","Local save migration", "Migração do progresso local"),
      t("用原裝置、瀏覽器和網址開啟遊戲，舊進度會自動移到瀏覽器的本機資料庫，無須匯入。若搬移失敗，先檢查網站儲存權限和剩餘空間，再按「重試」。請勿清除網站資料。",
        "Open the same game URL in the same browser on your original device. Existing saves move to IndexedDB automatically. If migration fails, check site storage permissions and free space, then retry without clearing site data.",
          "Abra o mesmo endereço no navegador e dispositivo originais. Os dados passam automaticamente para o IndexedDB. Se falhar, confira as permissões de armazenamento e o espaço livre. Tente de novo sem limpar os dados do site.")) +
    article(t("手動備份與還原","Back up and restore", "Cópia e restauração"),
      t("選角畫面可匯出 JSON 或複製存檔碼。到另一個瀏覽器匯入檔案或貼上存檔碼，預覽角色與裝備後再取代。存檔碼含完整進度，請勿貼在公開聊天。",
        "Export JSON or copy a save code at character selection. Import the file or paste the code in the other browser and preview the save before replacing it. Keep codes private.",
          "Na seleção de personagens, exporte o JSON ou copie um código. No outro navegador, importe o arquivo ou cole o código e confira a prévia antes de substituir o progresso. Guarde os códigos em segredo."),
      t("「存檔紀錄」保留最近三份不同的本機備份。還原前先把現況匯出留底。",
        "Save History retains the last three distinct local backups. Export a copy before restoring.",
          "O histórico guarda as 3 últimas cópias locais distintas. Exporte uma cópia antes de restaurar.")) + links("online"));

  add("more",t("成就","Achievements", "Conquistas"),t("事蹟點數與獎勵","Deeds and rewards", "Feitos e recompensas"),"npc_minister","sunken",()=>
    article(t("不用打劇情","No story chapters", "Sem capítulos de história"),
      t("這一版的關卡直接進遠征，轉職在角色的「天賦」頁就能完成。","Every stage goes straight to the expedition. Change jobs on the Talents page.",
        "Todas as fases vão direto para a expedição. Mude de classe na página de Talentos.")) + links("stages","jobs") +
    article(t("事蹟記錄者","Chronicler", "Cronista de Feitos"),
      t("同一存檔的角色共用成就。首次達成取得事蹟點數，用來強化抽卡特權。點開分類可查每項條件與點數。",
        "Achievements are shared across characters in the same save. Spend the points from each first completion on run perks. Expand a category for its objectives.",
          "Os personagens do mesmo arquivo compartilham conquistas. Use os pontos da primeira conclusão em melhorias para as partidas. Abra uma categoria para ver os objetivos.")) +
    data.achievements.map(({name,entries})=>`<details class="wk-fold"><summary>${name} · ${entries.length} <span>+${entries.reduce((n,a)=>n+a.points,0)}</span></summary>
      ${entries.map(entry=>`<div class="wk-ach" data-wk-entry><b>${entry.name}</b><small>${entry.desc}</small><strong>+${entry.points}</strong></div>`).join("")}</details>`).join("") + links("run"));

  const single = t("單人","Solo", "Solo"), party = t("組隊","Party", "Grupo");
  const rare = t("稀有","Rare", "Raro");
  const rotating = s => (s.rotation ?? []).flatMap(r => [...r.minis,r.mvp].map(b => ({id:b.id,rotates:true})));
  const bossList = s => [...s.minis,s.mvp,...(s.rare ? [{id:s.rare.id}] : []),...rotating(s)];
  const locations = new Map();
  for (const s of stages) for (const id of new Set([...s.monsters, ...(s.rotation ?? []).flatMap(r => r.monsters), ...bossList(s).map(b => b.id)])) {
    if (!locations.has(id)) locations.set(id,[]);
    locations.get(id).push(s);
  }
  const alice = KNIGHTS_STAGE.rareMob;
  const aliceNote = t(`${clock(alice.t)} 有 ${percent(alice.chance)} 機率出現一隻${mob(alice.id).name}。尚未擁有她時，各難度掉蛋機率皆為 ${percent(ALICE_PET.fixedEggChance)}。`,
    `At ${clock(alice.t)}, one ${mob(alice.id).name} has a ${percent(alice.chance)} chance to appear. If you don’t own her yet, the egg chance is ${percent(ALICE_PET.fixedEggChance)} on any difficulty.`,
      `Aos ${clock(alice.t)}, há ${percent(alice.chance)} de chance de aparecer ${mob(alice.id).name}. Se ainda não tiver a mascote, a chance de obter o ovo é de ${percent(ALICE_PET.fixedEggChance)} em qualquer dificuldade.`);
  const notes = {
    geffen_dungeon:t("死靈開啟狂暴後攻擊更快。避開扇形攻擊，保留撤退路線。","Doppelganger attacks faster during Frenzy. Leave room to retreat from frontal attacks.",
      "Doppelganger ataca mais rápido em Frenesi. Deixe espaço para recuar dos ataques frontais."),
    clock_tower:t(`時間支配者的時鐘蓄力 ${TIME_STOP.warning} 秒，爆氣後更快。走出錶盤可避免被定住 ${TIME_STOP.duration} 秒。`,`Leave Timeholder’s dial before the ${TIME_STOP.warning}s warning ends or be stopped for ${TIME_STOP.duration}s. Fury shortens the warning.`,
      `Saia do mostrador do Guardião do Tempo antes do fim do aviso de ${TIME_STOP.warning} s ou ficará paralisado por ${TIME_STOP.duration} s. A fúria encurta o aviso.`),
    biolab_b1:t("每次同時出兩位 MVP。闇●祭司會治療自己與闇●騎士，優先處理。","MVPs come in pairs. Focus the Dark Priest, who heals herself and the Knight.",
      "Os MVPs vêm em dupla. Priorize o Sacerdote Sombrio, que cura a si mesmo e ao Cavaleiro."),
    [KNIGHTS_ID]:t("須先擊敗研究所的闇●獵人。","Defeat the Dark Hunter in the Biolab first. ", "Derrote Dark Hunter no laboratório antes. ") +
      aliceNote + " " + wikiLink("pets",t("愛麗絲進化","Evolving Alice", "Evolução de Alice"),"alice-guide"),
    [PRISON_ID]:t("須在古城騎士團 1 樓擊敗迷幻之王。艾斯恩魔女揮鞭前先離開扇形警示區；施放鎖鏈之舞時，站到鎖鏈之間的空隙。","Defeat Dark Illusion in Glast Heim Chivalry 1F. Leave the wedge before Zealotus's whip crosses it, and stand between the chains of the Chain Dance.",
      "Derrote a Ilusão das Trevas na Cavalaria de Glast Heim 1F. Saia do cone antes da chicotada de Zealotus e fique entre as correntes da Dança das Correntes."),
    [ABYSS_ID]:t("從特殊副本出發，沒有入場門檻。每層先清 3 分鐘小怪再打頭目，10 秒內擊破護盾可讓牠暈眩。會掉寶，陣亡也能保留。龍蛋約 8 秒後孵化成諾博斯，先打破。迪塔勒泰晤勒斯噴火時離開扇形，暗黑吐息時往側邊走，龍之恐懼會把靠近的人震退。","Depart from the Special Dungeon. There is no entry requirement. Each floor is 3 minutes of monsters, then a boss. Break its shield within 10 seconds to stun it. Loot is kept even after a defeat. Dragon Eggs hatch into Novus after about 8 seconds, so break them first. Leave the fire wedge, sidestep the dark lane, and keep away from Dragon Fear, which throws you back.",
      "Parta da Masmorra Especial. Não há requisito de entrada. Cada andar tem 3 minutos de monstros e depois um chefe. Quebre o escudo em até 10 segundos para atordoá-lo. O saque é mantido mesmo após uma derrota. Ovos de Dragão viram Novus após cerca de 8 segundos, então quebre-os primeiro. Saia do cone de fogo, desvie de lado do sopro sombrio e afaste-se do Medo do Dragão, que empurra você para trás."),
    louyang:t("活動已結束，不能再進場。","This festival is over and can no longer be entered.", "Este festival acabou e não pode mais ser jogado."),
    xmas:t("向聖誕老人出發。冰面會滑行，雪盲時靠近亮著的聖誕樹或花圈。","Depart with Santa. Watch for slippery ice. Approach lit trees or wreaths to clear snow blindness.",
      "Parta com o Papai Noel. Cuidado com o gelo escorregadio. Aproxime-se das árvores ou guirlandas iluminadas para recuperar a visão."),
  };
  function mapCard(s,indexing) {
    const raid = isRaidStage(s.id), supportsParty = raid || partyStageAllowed(s.id);
    const modes = raid ? [t("大型遠征 1～5 人","Large expedition, 1–5 players")] : [single, supportsParty && party].filter(Boolean);
    const requirements = [s.previous && mob(s.previous.mvp.id).name,s.gsMin && t("建議 GS ","Suggested GS ","GS sugerido ")+s.gsMin].filter(Boolean);
    const label = raid ? t("簡單／標準／困難 · 1／3 倍速","Easy, Standard or Hard · ×1 or ×3 speed","Fácil, Padrão ou Difícil · velocidade ×1 ou ×3") : t("一般","Normal", "Normal");
    return `<article class="wk-map" data-wk-key="${s.id}" data-wk-entry="${s.name}" data-tier="${s.tier}" data-party="${supportsParty}" data-season="${!!s.season}">
      <div class="wk-map-cover" style="--art:url('${art(s.id)}')">
      ${indexing?"":image(sprite(s.mvp.id,1.25))}<span>T${s.tier} · ${s.levelsLabel}${!raid ? " · "+clock(s.duration) : ""}</span><b>${s.name}</b><small>${modes.join(" · ")}</small></div>
      <div class="wk-map-body">
      <strong>${label} · ${requirements.join(" + ") || t("無門檻","Open", "Aberto")}</strong>
      ${s.challengeGS.length ? p(wikiLink("run", t("第 1／2／3 波","Waves 1 / 2 / 3", "Ondas 1 / 2 / 3"),"difficulty") + " · GS " + s.challengeGS.join(" / ")) : ""}
      ${notes[s.id]?p(notes[s.id]):""}
      ${bossList(s).map((b,i)=>`<div class="wk-spawn"><time>${raid ? t(`${i+1} 樓`,`${i+1}F`) : b.rotates ? t("輪替","Rotation","Rodízio") : b.t == null ? rare : clock(b.t)}</time>${wikiLink("monsters",mob(b.id).name,b.id)}<small>${mob(b.id).boss === "mvp" ? "MVP" : t("小頭目","Mini", "Mini")}</small></div>`).join("")}
      <div class="wk-links">${[...new Set([...s.monsters,...(s.rotation ?? []).flatMap(r=>r.monsters)])].map(id=>wikiLink("monsters",mob(id).name,id)).join("")}</div>
      </div></article>`;
  }
  function filterable(id, choices) {
    const page = pages.get(id), render = page.render;
    page.render = indexing => `<div class="wk-filters">${choices.map(([label],i)=>`<button type="button" aria-pressed="${i===0}" data-filter="${i}">${label}</button>`).join("")}</div>` + render(indexing);
    page.bind = el => {
      const filters = [...el.querySelectorAll("[data-filter]")];
      filters.forEach((button,i)=>button.onclick=()=>{
        filters.forEach(other=>other.setAttribute("aria-pressed",String(other===button)));
        for (const row of el.querySelectorAll("[data-wk-entry]")) row.hidden = i>0 && !choices[i][1](row.dataset);
      });
    };
  }
  const all = t("全部","All", "Todos");
  add("stages",t("關卡圖鑑","Stage atlas", "Atlas de fases"),t("解鎖條件、隊伍模式與頭目時間","Requirements, modes and boss times", "Requisitos, modos e horários dos chefes"),"mastering","payon_cave",indexing=>
    p(t(`關卡分成 ${CHAPTERS.length} 章，打贏一關開下一關，打完一章開下一章，全部角色共用進度；組隊時只要隊長打得到就能一起去。第 3 章起敵人一關比一關強，普通照主線打到的裝備就過得去，困難以上要把裝備、聖物、卡片與星盤配起來。建議裝備分數只是提醒，不夠也能進。時間以局內時鐘為準。點選魔物可查弱點與掉落物。T4 一般關卡的頭目在半血時會爆氣，攻擊節奏加快。`,
      `Stages form ${CHAPTERS.length} chapters: each win opens the next stage, and each finished chapter opens the next one. All characters share progress, and in a party only the leader needs the stage open. From chapter 3 on enemies grow stage by stage: gear from the main path is enough for Normal, while Hard and above need gear, relics, cards and a star chart that fit together. The suggested gear score is only advice. Times use the in-game clock. Select a monster for weaknesses and drops. T4 bosses enter Fury at half HP.`,
        `As fases formam ${CHAPTERS.length} capítulos: cada vitória abre a próxima fase, e cada capítulo concluído abre o seguinte. Todos os personagens dividem o progresso, e em grupo só o líder precisa ter a fase aberta. A partir do capítulo 3 os inimigos ficam mais fortes a cada fase: o equipamento do caminho principal basta no Normal, mas do Difícil em diante equipamento, relíquias, cartas e mapa estelar precisam combinar. A pontuação sugerida é só um conselho. Os horários seguem o relógio do jogo. Selecione um monstro para ver suas fraquezas e saques. Chefes T4 entram em fúria com metade do HP.`)) +
    article(t("首領韌性與升級速度","Boss toughness and levelling", "Resistência dos chefes e níveis"),
      t("遠征的首領掉血太快時會開始減傷，打得越猛減得越多，所以強的配裝還是比較快，但不會幾秒就結束。第 3 章起難度越高減得越少，配裝的差距越明顯。輸出跟不上的角色不受影響。升級前期快、後期慢：主線打完大約 Lv 9X，Lv 90 與 95 以後各再慢一段。同一場 Base 升滿 6 級（50 級以前 10 級）、Job 升滿 10 級、三轉升滿 6 級後，每多一級拿到的經驗再打六折。只要有一隻角色到三轉，其他角色三轉前的基本與職業經驗都是 2.5 倍，這些級數也放寬到 2.5 倍。",
        "Expedition bosses shrug off damage while losing HP too quickly, more so the harder you hit: strong builds still win sooner, but not within seconds, and weaker ones are not slowed. Levels come fast early and slow late, with further steps at Lv 90 and 95. After 6 Base levels in one run (10 below level 50), 10 Job levels or 6 third job levels, each further level cuts that EXP by 40%. Once one hero has a third job, the others earn 2.5 times the Base and Job EXP until their own third job, and those level limits are 2.5 times higher too.",
          "Chefes de expedição ignoram parte do dano quando perdem HP rápido demais. Os níveis ficam mais lentos nos Nv 90 e 95. Após 6 níveis de Base (10 antes do nível 50), 10 de Classe ou 6 da terceira classe na mesma partida, cada nível extra reduz essa EXP em 40%. Com um herói na terceira classe, os outros ganham 2,5 vezes a EXP até chegarem lá.")) +
    article(t("每週挑戰","Weekly challenge", "Desafio semanal"),
      t("選關視窗下方可以進入。每週一 00:00（台灣時間）換一張圖和 2～3 個條件，所有人題目相同。只限單人、標準難度，掉寶照常。通關會記下個人最佳時間，保留最近 12 週。中途離開後續玩仍算同一場挑戰，也記在開始的那一週。",
        "Open it from the bottom of the expedition window. Every Monday at 00:00 (UTC+8) it brings one map with two or three conditions, the same for everyone. Solo only, at standard difficulty, with normal drops. Your best clear time is kept for the last 12 weeks. A resumed run still counts, for the week it began.",
          "Abra na parte de baixo da janela de expedições. Toda segunda às 00:00 (UTC+8) há um mapa com duas ou três condições, iguais para todos. Apenas solo, na dificuldade padrão, com saques normais. Seu melhor tempo é guardado pelas últimas 12 semanas. Uma partida retomada continua valendo para a semana em que começou.")) +
    article(t("深淵","The Abyss","O Abismo"),
      t("打完最後一章後開放，從選關視窗進入。用現有關卡一層一層往上打，每層地圖與條件固定，一場約五分鐘，打主王有時限。剩的時間越多，一次跳越多層，最多 3 層。每突破一個 5 的倍數，送一件還沒收集到的聖物；越高層通貨石越多。只限單人。",
        "Opens after the last chapter, from the expedition window. Climb floor by floor; every floor has a fixed map and rules, takes about five minutes and has a boss timer. The more time you have left, the more floors you skip, up to 3. Every fifth new floor gives a relic you do not own, and higher floors drop more orbs. Solo only.",
          "Abre após o último capítulo, na janela de expedições. Suba andar por andar; cada um tem mapa e regras fixos, dura cerca de cinco minutos e tem limite de tempo no chefe. Quanto mais tempo sobrar, mais andares você pula, até 3. A cada 5 andares novos você ganha uma relíquia que não tem, e andares altos dão mais orbes. Apenas solo.")) + 
    `<div class="wk-atlas">${stages.map(s=>mapCard(s,indexing)).join("")}</div>` + links("special","festival","online"));
  filterable("stages",[[all],...[...new Set(stages.map(s=>s.tier))].map(n=>["T"+n,row=>Number(row.tier)===n]),
    [party,row=>row.party==="true"],
    [t("節慶","Festivals", "Festivais"),row=>row.season==="true"]]);

  appendGuide("start",()=>article(t("這一版的玩法重點","What this edition is about","O foco desta edição"),
    t("選一個職業，配一套流派，再換下一套重玩。三轉後自己挑帶進場的技能，用星盤決定怎麼打，用聖物和卡片讓主招變強，再去打更難的章節與深淵。",
      "Pick a job, put together a build, then try another. After your third job the star chart decides which skills you bring and how they play; relics and cards strengthen the main one for harder chapters and the Abyss.",
        "Escolha uma classe, monte uma build e depois experimente outra. Após a terceira classe, o mapa estelar define as habilidades e o estilo; relíquias e cartas fortalecem a principal para capítulos difíceis e o Abismo."),
    t("要帶進場的技能在出發前配好，開場先用一招，其他在場內升級時一招一招學會。在天賦頁最上面或出發畫面的「開場」可以改技能與順序；另外還會挑「戰場卡」：什麼情況下變強，和星盤、卡片、素質、屬性搭配得上就升得更快。","You choose your skills before you leave. A run starts with one of them and you learn the rest as you level; change the skills and their order at the top of the Talents tab or on the departure screen. You also pick battle cards, which grow faster when they match your chart, cards, stats and element.",
      "As habilidades são definidas antes de partir. A partida começa com uma e você aprende as outras ao subir de nível; mude a inicial e a ordem na aba da classe ou na tela de partida. Você também escolhe cartas de batalha, que crescem mais rápido quando combinam com seu conjunto.")) + links("gear","jobs","stages"));
  appendGuide("run",()=>
    `<div data-wk-key="difficulty">` +
    article(t("越打越難，過關後可以留下","Harder by the minute, stay for more", "Cada vez mais difícil, fique para mais"),
      t(`一般遠征可選 ${data.speeds.join("／")} 倍速。小怪與稀有怪基礎掉卡率為 0.1%，小頭目為 1%。MVP 從第 1 階關卡的 5% 起，每高一階多 1%，再乘上打到第幾波的戰利品倍率，最高 25%。每隻頭目至少掉 1 件裝備；同一組的頭目算一隻，最後倒下時才掉。`,
        `Normal expeditions offer ${data.speeds.join("/")}× speed. Base card rates are 0.1% for regular and rare monsters and 1% for mini-bosses. MVPs start at 5% in tier 1 plus 1% per tier, multiplied by the loot bonus of the wave you are on, up to 25%. Every boss leaves at least one piece of gear; bosses that fight as a group count as one and drop when the last one falls.`,
          `Nas expedições normais, escolha ${data.speeds.join("/")}×. As chances básicas de carta são de 0,1% para monstros comuns e raros e de 1% para minichefes. MVPs começam em 5% no tier 1, mais 1% por tier, multiplicados pelo bônus da onda atual, até 25%. Todo chefe deixa ao menos um equipamento; chefes em grupo contam como um só e soltam quando o último cai.`),
      t(`一般遠征不用選難度，每一關都一樣開始，打得越久越難。第 3 章起，第 3 分鐘開始菁英變多、不同的怪混著來，第 6 分鐘起的小頭目多一招；第 4 章起，主王半血後換一套打法。第 3 章起單人遠征的敵人再依關卡加強，組隊、每週挑戰與深淵不受影響。打倒主王就過關，收完東西可以離開，也可以留下來：大約每兩分鐘來一波頭目，每打完一波都能走。在某一波倒下或中途離開，只會失去那一波撿到的東西，過關獎勵和之前的都還在。組隊由隊長決定。關卡圖鑑依序列出第 1、2、3 波的建議 GS。T${data.challengeTier} 起一般怪物掉的裝備，傳說以上的機率也會跟著提高。`,
        `Normal expeditions have no difficulty to pick: every stage starts the same and gets harder as you fight. From chapter 3, elites come more often and monsters mix from minute 3, and mini-bosses from minute 6 gain an attack; from chapter 4, the stage boss changes its attacks at half HP. From chapter 3, enemies in solo expeditions also grow with the stage; parties, the weekly challenge and the Abyss are not affected. Beat the stage boss to clear the stage, collect your loot, then leave or stay: a boss wave comes about every two minutes, and you can leave after each one. If you fall or quit during a wave you lose only what you picked up in it; the clear and everything before it stay yours. In a party the leader decides. The atlas shows the suggested GS for waves 1, 2 and 3. From T${data.challengeTier}, regular monsters also drop Legendary or better gear more often.`,
        `As expedições normais não têm dificuldade para escolher: toda fase começa igual e fica mais difícil com o tempo. A partir do capítulo 3, há mais elites e monstros misturados desde o minuto 3, e minichefes desde o minuto 6 ganham um ataque; a partir do capítulo 4, o chefe muda os ataques com metade do HP. A partir do capítulo 3, os inimigos das expedições solo também crescem com a fase; grupos, desafio semanal e Abismo não mudam. Vença o chefe para concluir, recolha o saque e saia ou fique: uma onda de chefe vem a cada dois minutos, e dá para sair depois de cada uma. Se cair ou sair durante uma onda, perde só o que pegou nela; o resto continua seu. Em grupo, o líder decide. O atlas mostra o GS sugerido para as ondas 1, 2 e 3. A partir do T${data.challengeTier}, monstros comuns também soltam mais equipamento Lendário ou melhor.`),
      t("打贏過的關卡，第 3 分鐘起、場內升到 Lv 30 而且場上沒有頭目時，可以提早叫主王。主王的經驗與掉落照叫的時間打折，例如 4 分半叫就是一半；過關後的每一波照給。第 3 章起，星盤的星會在場內依點選順序一顆一顆亮起來，Lv 50 全亮；星點得少，場內升級加的傷害與最大 HP 也少。", "On a stage you have cleared, you can call the stage boss early from minute 3, once you reach Lv 30 in the run and no boss is around. Its EXP and drops are cut to match: called at 4:30, you get half. Later waves pay in full. From chapter 3, star chart stars light up during the run in the order you picked them, all by Lv 50; with few stars set, level-ups also add less damage and max HP.", "Numa fase já concluída, dá para chamar o chefe mais cedo a partir do minuto 3, no Nv 30 da partida e sem chefes por perto. EXP e saque dele são proporcionais: às 4:30, metade. As ondas seguintes pagam tudo. A partir do capítulo 3, as estrelas do mapa acendem durante a partida na ordem escolhida, todas até o Nv 50; com poucas estrelas, subir de nível também dá menos dano e HP máximo."),
      ...data.levels.map(row=>`<b>${row.name}</b> · ${t(`怪物傷害 ×${row.foe.damage}、血量 ×${row.foe.hp}，戰利品 ×${row.loot}，傳說以上 ${percent(row.top)}`,`monster damage ×${row.foe.damage}, HP ×${row.foe.hp}, loot ×${row.loot}, Legendary or better ${percent(row.top)}`,`dano ×${row.foe.damage}, HP ×${row.foe.hp}, saque ×${row.loot}, Lendário ou melhor ${percent(row.top)}`)}${[...row.rules, ...row.drops].map(line => `<br>${line}`).join("")}`),
      t("第 2 波起，頭目血量過半後只用新的那一套招式。第 3 波的第二隻頭目會掉裝備，但不掉 MVP 卡片，兩隻都倒下才算打完。第 4 波起敵人每波再強 50%，掉落和第 3 波一樣。以前打贏困難、惡夢、地獄的紀錄，就是最好撐過第 1、2、3 波。", "From wave 2 on, bosses below half HP only use their new set of attacks. The second boss in wave 3 drops gear but no MVP card, and both must fall. From wave 4 on, enemies grow 50% stronger each wave while drops stay as in wave 3. Earlier wins on Hard, Nightmare and Hell now count as waves 1, 2 and 3.", "A partir da onda 2, chefes abaixo de metade do HP só usam os novos ataques. O segundo chefe da onda 3 solta equipamento, mas não carta de MVP, e os dois precisam cair. A partir da onda 4, os inimigos ficam 50% mais fortes por onda e o saque é igual ao da onda 3. Vitórias antigas no Difícil, Pesadelo e Inferno contam como ondas 1, 2 e 3."),
    ) +
    article(t("T4 頭目爆氣","T4 boss Fury", "Fúria dos chefes T4"),
      t(`一般遠征的小頭目與 MVP 降到半血時會中斷攻擊，接下來 ${FURY_SECONDS} 秒不會受傷。之後傷害、移動速度和出招頻率都變為 ${BOSS_FURY_MULTIPLIER} 倍，但警示時間不變。趁爆氣動畫拉開距離。`,
        `At half HP, minis and MVPs interrupt attacks and ignore damage for ${FURY_SECONDS}s. Damage, movement and attack frequency become ${BOSS_FURY_MULTIPLIER}×; warnings last as long as before. Move away during the burst.`,
          `Ao chegar à metade do HP, minichefes e MVPs interrompem os ataques e ficam imunes por ${FURY_SECONDS} s. Dano, movimento e frequência de ataque sobem para ${BOSS_FURY_MULTIPLIER}×; os avisos duram o mesmo. Afaste-se durante a explosão.`)) +
    "</div>" +
    article(t("招式在出發前配好","Set your skills before you leave","Escolha as habilidades antes de partir"),
      t(`天賦頁最上面是「帶進場的技能」，三個階段都在同一個位置。三轉帶 ${KIT_SIZE} 招：按「更換技能」從這個職業一轉到三轉的全部技能裡挑，每招選一種打法。沒動過就用流派推薦的。開場先用第一招，其他在場內升級時學會。三轉招式底子最強，二轉次之，一轉最低；同一轉的招式，各職業強度接近。`,
        `The top of the third-job style chart shows the ${KIT_SIZE} skills you bring: choose from every skill of your job and pick how each one plays. Untouched, it uses your build's suggestion. A run starts with one of them and you learn the rest as you level. Third-class skills have the strongest base, then second-class, then first-class; skills of the same tier are close across jobs.`,
          `No topo do mapa de estilo ficam as ${KIT_SIZE} habilidades que você leva: escolha entre todas as da classe e o modo de cada uma. A partida começa com uma e você aprende as outras ao subir de nível.`),
      t("進階二轉也按「更換技能」挑；沒選滿的格子由系統推薦補上，畫面會標「系統推薦」或「你選的」。一轉、二轉會用的技能直接帶滿。切回舊版星盤的，點亮哪些就帶哪些。",
        "Second jobs light the skills they want in the skill chart, and empty slots are filled for you when a run starts. First jobs simply bring what they know. On the old star chart you bring whatever is lit.",
          "A segunda classe acende as habilidades no mapa de habilidades; espaços vazios são preenchidos ao começar. A primeira classe leva tudo o que sabe.")) +
    article(t("場內升級：戰場卡","Level-ups: battle cards","Melhorias: cartas de batalha"),
      t(`升級時招式自動強化，到第 ${PICKS.join("、")} 級會停下來讓你選，之後每 ${EVERY} 級一次。其中第 ${LEARN.join("、")} 級可以學一招你帶進場的招式，晚學的招會直接跟上其他招的強化；其他是「戰場卡」。先拿戰場卡也行，沒學的招之後還會再給。戰場卡不綁招式，看的是你怎麼打：站定、移動、貼身、拉開距離、滿血、殘血、剛受傷、打怕你屬性的敵人……條件成立就變強。每次三張各是一種方向：風格、條件、保命。同一張最多 ${MAX_RANK} 階，打完就消失。`,
        `Skills grow on their own as you level. You pick at levels ${PICKS.join(", ")}, then every ${EVERY} levels. Levels ${LEARN.join(", ")} offer a skill you brought, which catches up with your other skills; the others offer battle cards. A skill you pass on is offered again later. Cards are not tied to skills but to how you fight: standing still, moving, up close, far away, at full health, badly hurt, or striking a weak element. Each hand offers a style, a condition and a guard card. Cards have up to ${MAX_RANK} ranks and are gone when the run ends.`,
          `As habilidades melhoram sozinhas. Você escolhe nos níveis ${PICKS.join(", ")} e depois a cada ${EVERY}. Os níveis ${LEARN.join(", ")} oferecem uma habilidade que você levou; os outros, uma carta de batalha, ligada ao seu jeito de lutar e não a uma habilidade: parado, em movimento, perto, longe, com HP cheio ou baixo. Até ${MAX_RANK} graus, só nesta partida.`),
      t("卡片會看你的配裝：星盤點最多的兩種風格、湊到的套卡、MVP 卡、最高的素質、招式的屬性。對得上的卡標著「搭配」，比較常出現，而且一次升 2 階。風格卡給的就是那條星盤分支的效果，已經點了也會再疊上去。",
        "Cards read your setup: your two main styles from the star chart, card sets and MVP card, your highest stat and the element of your skills. Matching cards are marked, show up more often and gain two ranks at once. Style cards grant the effects of that chart branch and stack with yours.",
          "As cartas consideram seu conjunto: os dois estilos principais, o atributo mais alto e o elemento das habilidades. As que combinam aparecem mais e sobem dois graus de uma vez."),
      t(`沒買事蹟也有基本次數：重抽全部 ${CHART_PERKS.reroll} 次、重抽單張 ${CHART_PERKS.reroll_card} 次、不再出現 ${CHART_PERKS.banish} 次、更常出現 ${CHART_PERKS.focus} 次，買了更高的以事蹟為準。「不再出現」是這一場不會再抽到那張，「排除這種強化」只排除那一種加成，「更常出現」是這一場更容易抽到。決鬥維持原本的升級卡。`,
        `Without any deeds you still get ${CHART_PERKS.reroll} rerolls, ${CHART_PERKS.reroll_card} card rerolls, ${CHART_PERKS.banish} banish and ${CHART_PERKS.focus} focus; higher deed levels replace these. Duels keep the regular cards.`,
          `Mesmo sem feitos há ${CHART_PERKS.reroll} sorteios, ${CHART_PERKS.reroll_card} de carta, ${CHART_PERKS.banish} banimento e ${CHART_PERKS.focus} foco. Duelos mantêm as cartas normais.`)) +
    article(t("場內事件與異象","Events and omens","Eventos e presságios"),
      t("單人遠征開場約一分鐘後，附近會隨機冒出事件，畫面上方有箭頭、小地圖有紫點。每一場還會隨機一個異象，有好有壞，例如血月讓你和怪物的傷害都 +20%。",
        "About a minute into a solo expedition, random events start to appear nearby, with an arrow at the top and a purple dot on the minimap. Each run also has a random omen with an upside and a price.",
          "Cerca de um minuto após o início, eventos aleatórios surgem por perto, com uma seta no topo e um ponto roxo no minimapa. Cada partida também tem um presságio."),
      ...Object.values(EVENTS).map(e => t(`${e.zh}：${e.hint[0]}。`,`${e.en}: ${e.hint[1]}.`,`${e.en}: ${e.hint[1]}.`)),
      t("祭壇給的「契約」都有代價，也可以選擇離開並回復 HP。事件會出現在你走的方向附近；不想去就放著，時間到自己消失，沒有懲罰。",
        "Altar pacts always cost something, and you may walk away and heal instead. Events appear near where you are heading. Skip any you like: they fade away with no penalty.",
          "Os pactos do altar têm um preço. Os eventos surgem perto de onde você está indo e, se ignorados, somem sem punição."),
      t("組隊、對戰與無盡沒有這些。","Parties, duels and endless runs have none of this.","Grupos, duelos e o modo infinito não têm isso.")) +
    article(t("戰鬥工具列","Battle toolbar", "Barra de batalha"),
      t("單人遠征可隨時切換速度。組隊的速度由隊長決定。開啟「略過掉落展示」會以短提示取代掉落展示，獎勵照常入袋。",
        "Change speed during solo expeditions. In a party the leader sets the speed. Skip drop display replaces the presentation with a short notice and keeps your rewards.",
          "Mude a velocidade nas expedições solo. Em grupo, o líder define a velocidade. Ocultar o saque troca a animação por um aviso breve e mantém as recompensas."),
      t("升級卡片、寶箱和神祇可以分別開自動。自動選技能會先選「更常出現」的，再選你流派的招式、新技能與高階的卡。使用自動賣出前，先選好要賣的最高品質。想保留低階裝備時，再按一次關閉。",
        "Level cards, chests and deity can each be automatic. Auto skills picks focused cards first, then your build, new skills and higher grades. Set the highest quality to sell automatically. Tap again to keep low-quality equipment.",
          "Cartas de nível, baús e divindades podem ser automáticos. Escolha a qualidade máxima para a venda automática. Toque de novo para manter os equipamentos inferiores.")) +
    p(t("手機上可以從底部道具欄、技能欄或按鈕開始拖曳來移動角色。","On mobile, start dragging on the bottom item bar, skill bar or buttons to move.",
      "No celular, arraste a partir da barra inferior de itens, habilidades ou botões para se mover.")) +
    links("stages","quality","gear"));

  appendGuide("gear",()=>
    article(t("強化","Upgrades","Melhorias"),
      t("以前的衝裝與升星合成一個「強化」，舊裝備的等級直接相加，能力不變。一般裝備最高 +20；飾品、頭飾中段與下段最高 +10。用「遠征勳章」：每場遠征結算都會拿到，關卡越後面、難度越高越多，打滿 10 分鐘拿全額，失敗拿一半；無限塔每過一層 3 枚。+8 以內必成（飾品與頭飾中下段是 +4），之後成功率逐級下降，+20 是 20%，失敗不會累積加成。裝備、卡片與寶石都不會損壞；+10 以後（飾品與頭飾中下段是 +5）失敗會掉 1 級，到過 +10、+15、+18（小件是 +5、+8、+9）就不會再掉到它們以下。鐵匠可以選目標等級連續強化。強化成功的裝備會自動保護，不會被賣掉。",
        "Refining and stars are now one Upgrade level. Old gear simply adds the two together and keeps its power. Most gear goes up to +20; accessories and middle or lower headgear up to +10. Upgrades cost Expedition Medals: every run earns some, more on later stages and higher difficulty, in full after 10 minutes and half on a defeat; the Endless Tower gives 3 per floor. Up to +8 never fails (+4 for accessories and middle or lower headgear). After that the chance falls step by step to 20% at +20, and failures do not add up. Gear, cards and jewels stay intact, but past +10 (+5 for those smaller pieces) a failure costs one level, never below +10, +15 or +18 (+5, +8 or +9) once reached. The smith can keep upgrading to a target. Upgraded gear is protected from being sold.",
          "Refino e estrelas agora são um único nível de Melhoria. O equipamento antigo soma os dois e mantém o poder. A maioria vai até +20; acessórios e chapéus do meio ou de baixo até +10. Custa Medalhas de Expedição: cada partida rende algumas, mais em fases avançadas e dificuldade maior, o total após 10 minutos e metade na derrota; a Torre Sem Fim dá 3 por andar. Até +8 nunca falha (+4 em acessórios e chapéus do meio ou de baixo). Depois a chance cai até 20% em +20, sem acúmulo por falhas. Equipamento, cartas e gemas ficam intactos, mas após +10 (+5 nessas peças menores) uma falha custa um nível, nunca abaixo de +10, +15 ou +18 (+5, +8 ou +9) já alcançados. O ferreiro pode continuar até um alvo. Itens melhorados ficam protegidos contra venda.")) +
    article(t("改詞條","Changing bonuses","Mudar bônus"),
      t("在裝備的「強化」視窗切到「詞條」。混沌石會重抽詞條，想留的先鎖住，只會重抽其他條；不鎖用 1 顆，每多鎖一條多用 1 顆，至少要留一條重抽。只想換一條時，把其他條都鎖住就好。礦石與洗鍊已經取消，手上的礦石會照購買價換成卡普拉點數。其他通貨石各有用途，還沒拿到的收在最下面。卡片孔的數量由裝備品質決定。",
        "Open Upgrade on a piece and pick the Bonuses tab. The Chaos Orb rerolls bonuses; lock the ones you want and only the others change. It costs 1 orb plus 1 per lock, and at least one line must stay unlocked. To change a single line, lock all the others. Ores and reforging are gone, and any ore you had is refunded in Kafra Points at the shop price. Orbs you don’t have yet are folded at the bottom. Card sockets depend on the gear quality.",
          "Abra Melhorar em um item e escolha a aba Bônus. O Orbe do Caos sorteia os bônus; trave os que quer manter e só os outros mudam. Custa 1 orbe mais 1 por trava, e ao menos uma linha deve ficar livre. Para trocar só uma linha, trave todas as outras. Minérios e reforja foram removidos, e os minérios que você tinha viram Pontos Kafra pelo preço da loja. Os orbes que você não tem ficam recolhidos no fim. Os espaços de cartas dependem da qualidade do item.")) +
    article(t("極品詞條 ✦","Prime bonuses ✦","Bônus supremos ✦"),
      t("史詩以上的裝備掉落時，有 5% 機率其中一條詞條是標準值的 1.5 倍，名稱後面會有 ✦；惡夢與地獄是 15%。地獄還會掉雙極品 ✦✦，兩條都是 1.5 倍。只有掉落才有，通貨石做不出來。混沌石、神聖石、精髓石與剝離石都不會動到它，可以放心洗其他詞條。掉落時一定完整展示、自動保護，也不會被自動賣掉。",
        "Epic or better gear has a 5% chance to drop with one bonus at 1.5 times its normal value, marked ✦ after the name; on Nightmare and Hell it is 15%. Hell can also drop double primes ✦✦ with two such bonuses. Only drops have it; orbs can’t make one. Chaos, Divine, Essence and Annulment Orbs leave it alone, so you can reroll the rest. These drops are always shown in full, protected, and never auto-sold.",
          "Equipamentos épicos ou melhores têm 5% de chance de cair com um bônus de 1,5 vez o valor normal, marcado com ✦ após o nome; no Pesadelo e no Inferno são 15%. O Inferno também solta supremos duplos ✦✦, com dois desses bônus. Só vem de drops; os orbes não criam um. Orbes do Caos, Divino, da Essência e da Anulação não o alteram, então você pode sortear o resto. Esses drops são sempre mostrados, protegidos e nunca vendidos automaticamente.")) +
    article(t("舊版星盤與推薦流派","Old job star charts and builds","Mapas antigos de classe e builds"),
      t(`三轉預設用下一段的星盤。想用以前那張，到天賦頁的「進階設定」按「切回舊版星盤」。舊版星盤把一轉到三轉的所有招式放在同一張圖上，從起點往喜歡的方向點。點亮的招式就是進場帶的招式，最多 ${SKILL_LIMIT} 招；每招走到底有兩個終點，選一個決定打法。起始 ${BASE_POINTS} 點，三轉每升 ${LEVELS_PER_POINT} 級多 1 點，隨時免費重點。`,
        `Third jobs use the style chart described next. To choose your skills in advance, switch to the old chart under Advanced settings on the Talents tab: it holds every skill from first to third job, one chart per job. Light a path from the start in the direction you like. Lit skills are the ones you bring, up to ${SKILL_LIMIT}, and each ends in one of two play styles. You start with ${BASE_POINTS} points and gain 1 every ${LEVELS_PER_POINT} third job levels. Changing is always free.`,
          `A terceira classe usa o mapa de estilo descrito a seguir. No fim da página de Talentos dá para voltar ao mapa antigo, com todas as habilidades da classe. Acenda um caminho a partir do início. As habilidades acesas são as que você leva, até ${SKILL_LIMIT}, e cada uma termina em um de dois estilos. São ${BASE_POINTS} pontos iniciais e mais 1 a cada ${LEVELS_PER_POINT} níveis da terceira classe. Mudar é sempre grátis.`),
      t("「推薦流派」可以一鍵點好，每個職業四條，其中三條有核心聖物。流派卡會寫核心聖物有沒有、去哪一關打、詞條和卡片找什麼；最下面可以存下或切換整套流派。想用回以前的天賦，到「進階設定」按「切回舊版天賦」就好，兩邊的配點都會留著。",
        "Suggested routes set the chart in one tap. Each build card shows its core relic, where to get it and which bonuses and cards to look for; save or switch whole builds at the bottom. You can go back to the old talents at any time and both setups are kept.",
          "As rotas sugeridas montam o mapa com um toque. Cada build mostra a relíquia principal, onde consegui-la e quais bônus e cartas procurar; no fim dá para salvar ou trocar builds inteiras. Você pode voltar aos talentos antigos quando quiser."),
      ...thirds.filter(def=>TREES[def.id]).map(def=>`<b>${t(def.zh,def.en)}</b> · ${TREES[def.id].routes.map(route=>{ const bond = bondOf(def.id,route.key); return t(route.zh,route.en) + (bond ? `（${t(bond.zh,bond.en)}：${item(bond.item)}）` : ""); }).join(t("、",", "))}`),
      t("括號裡是核心聖物：點亮那一招又穿上聖物時，那一招會多一個搭配效果，聖物原本的特效照樣有。",
        "Core relics are in brackets: wear one with its skill lit and that skill gains an extra effect on top of the relic’s own power.",
          "As relíquias principais estão entre parênteses: com a habilidade acesa e a relíquia equipada, a habilidade ganha um efeito extra além do poder da relíquia.")) +
    article(t("星盤（全部三轉職業）","Star chart (all third jobs)","Mapa de estilo (todas as terceiras classes)"),
      t("選好帶進場的 6 招後，「進階設定」裡的「這組技能該配」會列出適合的套卡、聖物和裝備詞條，也會寫去哪一關打。廣場上方的「下一個目標」一次只寫一件該做的事，點了就帶你過去。",
        "Once you pick your six skills, Fits these skills under Advanced settings lists matching card sets, relics and gear bonuses and where to get them. The plaza shows one next goal at a time; tap it to go there.",
          "Depois de escolher as seis habilidades, a linha de sugestões lista cartas, relíquias e bônus que combinam e onde consegui-los. A praça mostra um próximo objetivo por vez; toque para ir."),
      t(`三轉的星盤不綁技能，六條分支各是一種施法風格，愈往外愈強，頂點多半有代價。一轉三轉就會照流派點好 ${BASE_POINTS} 點，之後每升 ${LEVELS_PER_POINT} 級多 1 點，隨時免費重點。舊版星盤有留著，在「進階設定」切換。`,
        `This chart is not tied to skills. It starts filled in for your build with ${BASE_POINTS} points and gains 1 every ${LEVELS_PER_POINT} third job levels. Its six branches are casting styles that grow stronger outwards, and most end stars have a price. A build fills it in one tap. The old chart is kept and can be switched at the bottom of the Talents page.`,
          `Este mapa não depende de habilidades: seis ramos de estilo, mais fortes nas pontas. Começa com ${BASE_POINTS} pontos já distribuídos e ganha 1 a cada ${LEVELS_PER_POINT} níveis. O mapa antigo continua guardado.`)) +
    article(t("素質門檻","Stat thresholds","Marcos de atributos"),
      t("自己點的 AGI、VIT、DEX、LUK 到 30、60、90 各開一個效果，素質頁每一項底下看得到內容，拿到的會亮起來。裝備與卡片加的不算，決鬥也不生效。STR 與 INT 負責傷害，沒有門檻。",
        "AGI, VIT, DEX and LUK each open an effect at 30, 60 and 90 points you spend; the Status page lists them and lights up the ones you have. Stats from gear and cards do not count, and none of it applies in duels. STR and INT are about damage and have none.",
          "AGI, VIT, DEX e LUK abrem um efeito com 30, 60 e 90 pontos distribuídos por você; a página de status mostra todos. Equipamentos e cartas não contam, e nada disso vale em duelos.")) +
    article(t("自動配點","Automatic points","Pontos automáticos"),
      t("新角色升級或轉職拿到的素質、天賦與星盤點數會照推薦自動點好，二轉的專精也會先選一個。素質、天賦、星盤各有「自動配點」開關：自己改了哪一部分，那一部分就關掉，之後不會被蓋掉；想再交給系統，按一下就打開。改走另一套推薦流派不算手動。以前建立的角色預設是關的。",
        "New heroes have stat, talent and star points spent for them as they level or change jobs, including a second job specialty. Each part has its own Auto points switch. Change a part yourself and its switch turns off, so nothing you set is overwritten; press it to turn it back on. Picking another suggested route keeps it on. Heroes made earlier start with it off.",
          "Novos heróis têm os pontos de atributo, talento e estrela distribuídos sozinhos ao subir de nível ou mudar de classe. Cada parte tem seu botão: ao mudar algo à mão, ela desliga e nada é sobrescrito. Heróis antigos começam com isso desligado.")) +
    article(t("卡片標籤與流派套卡","Card tags and style sets","Etiquetas de cartas e conjuntos de estilo"),
      t("全部職業都能用。身上湊到 2、4、6 張同標籤的卡就有效果，同一種卡只算一張；主流派最多算 6 張，副流派最多算 4 張。主流派可以在卡片頁指定，沒指定就是張數最多的。",
        "For every job. Wearing 2, 4 or 6 cards with the same tag gives its effects; copies count once. The main style counts up to 6 cards and the second up to 4. Choose the main style on the card page, or the one with most cards is used.",
          "Para todas as classes. Usar 2, 4 ou 6 cartas com a mesma etiqueta ativa os efeitos; cópias contam uma vez."),
      ...Object.values(STYLES).map(style => { const say = (en, zh) => t(zh, en); return `<b>${t(style.zh,style.en)}</b> · ${[2,4,6].map(n => t(`${n} 張：`,`${n}: `) + linesOf(style.set[n], say).join(" ")).join(" ")}`; }),
      t(`小王卡是「副官」：身上有某種風格的 MVP 卡時，每張同風格的小王卡讓那個核心 +${AIDE.each * 100}%，最多算 ${AIDE.max} 張不同的，所以 MVP 卡配幾張小王卡，通常比全部塞 MVP 卡更好。小怪卡會「群聚」：身上每多一種小怪卡，所有小怪卡的數值 +${SWARM.each * 100}%，最多 +${Math.round(SWARM.each * SWARM.max * 100)}%，好湊又耐打。卡片頁按「一鍵群聚」就會排好；按標籤的「一鍵裝上」會先放 MVP 核心和副官。`,
        `Mini-boss cards are aides: while you wear an MVP card of a style, each mini-boss card of that style makes the core ${AIDE.each * 100}% stronger, up to ${AIDE.max} different ones, so MVP cards with a few mini-boss cards usually beat MVP cards alone. Regular monster cards swarm: each other kind you wear makes all of them ${SWARM.each * 100}% stronger, up to ${Math.round(SWARM.each * SWARM.max * 100)}%. The card page can socket either for you.`,
          `Cartas de minichefe são ajudantes: cada uma do mesmo estilo fortalece o núcleo de MVP em ${AIDE.each * 100}%, até ${AIDE.max}. Cartas de monstros comuns formam enxame: cada tipo a mais fortalece todas em ${SWARM.each * 100}%, até ${Math.round(SWARM.each * SWARM.max * 100)}%.`),
      t("MVP 卡不限張數，全身都裝也可以，也照樣算進風格套卡。每種風格的核心效果各算一次；同風格 2 張起「共鳴」；任意 3、6、9 張不同的 MVP 卡起「王者套卡」。全由 MVP 卡組成的怪物套卡，裝一張、其餘放在卡冊就算湊到。這些效果在決鬥時不生效。",
        "There is no limit on MVP cards, and they count toward style sets too. Each style core works once, two cards of one style resonate, and any 3, 6 or 9 different MVP cards add the King set. For monster sets made only of MVP cards, wear one and keep the rest in the album. None of this applies in duels.",
          "Não há limite de cartas de MVP: cada estilo tem um núcleo, duas do mesmo estilo ressoam e 3, 6 ou 9 diferentes ativam o conjunto Rei. Nada disso vale em duelos.")) +
    article(t("核心星與職業專屬機制","Core stars and job traits","Estrelas centrais e traços de classe"),
      t(`星盤起點兩旁有 ${Object.values(CORES).filter(c => !c.jobs).length} 顆核心星，不花點數，最多點 ${CORE_LIMIT} 顆，每一顆都有大好處和大代價：`,`Around the start of the chart are ${Object.values(CORES).filter(c => !c.jobs).length} core stars. They are free, you may light ${CORE_LIMIT}, and each has a big gain and a big price:`,`Em volta do início há ${Object.values(CORES).filter(c => !c.jobs).length} estrelas centrais gratuitas; acenda até ${CORE_LIMIT}. Cada uma tem um grande ganho e um grande custo:`),
      ...Object.values(CORES).map(c => t(`${c.jobs ? "（咒術士、元素使專屬）" : ""}${c.zh}：${c.gain[0]}代價：${c.loss[0]}`,`${c.jobs ? "(Warlock and Sorcerer only) " : ""}${c.en}: ${c.gain[1]} Price: ${c.loss[1]}`,`${c.jobs ? "(Warlock, Sorcerer) " : ""}${c.en}: ${c.gain[1]} ${c.loss[1]}`)),
      ...Object.entries(TRAITS).map(([id, r]) => t(`${{ guillotine_cross: "十字斬首者", warlock: "咒術士" }[id]}專屬「${r.zh}」：${r.line[0]}`,`${{ guillotine_cross: "Guillotine Cross", warlock: "Warlock" }[id]} trait, ${r.en}: ${r.line[1]}`,`${{ guillotine_cross: "Guillotine Cross", warlock: "Warlock" }[id]}, ${r.en}: ${r.line[1]}`)),
      t("換推薦流派時核心星會留著；決鬥時不生效。","Core stars stay when you switch routes. They do nothing in duels.","As estrelas centrais ficam ao trocar de rota e não valem em duelos.")) +
    p(t("以下的更換技能、二轉星盤、輔助寶石與昇華，只給二轉，或三轉選了「切回舊版天賦」的人；三轉星盤已經包含這些功能，所以用三轉星盤時不生效，也不會被刪掉。珠寶兩邊都能嵌。新角色二轉先開放星盤，進階二轉再開放更換技能、輔助寶石與推薦流派。",
      "Star jewels work on both charts. The Skill sky, Powers chart, support gems and ascendancy below are only for second jobs and for third jobs that switch back to the old talents. New heroes get the Powers chart at the second job and the rest at the advanced second job. The job star chart already covers what they do, so they are switched off, not deleted, while it is in use.",
        "As joias funcionam nos dois mapas. O Céu de habilidades, o mapa de poderes, as gemas de suporte e a ascensão abaixo servem às segundas classes e aos talentos antigos. Novos heróis abrem o mapa de poderes na segunda classe e o resto na avançada. Ficam desligados, sem serem apagados, enquanto um mapa de classe está em uso.")) +
    article(t("更換技能（進階二轉）","Changing skills (advanced second job)","Trocar habilidades (segunda classe avançada)"),
      t("天賦頁最上面按「更換技能」：全部職業的主動技能都能選，選了就會帶進場，不限自己的職業。外職技能不需要對應的武器或盾牌，傷害用你最高的一種攻擊力計算。能帶幾招就是場內的技能格數。帶進場的任何一招都能設為主修技能，再用星盤加強。",
        "Press Change skills at the top of the Talents tab: every active skill of every class is there. Pick one to bring it into a run, whatever your class. Skills of other classes need no matching weapon or shield and use your highest attack. You can carry as many as your skill slots. Any carried skill can be your main skill and be improved by the star chart.",
          "A aba Mapa estelar inclui o Céu de habilidades: todas as habilidades ativas de todas as classes. Acenda uma para levá-la à partida, seja qual for sua classe. Habilidades de outras classes não exigem arma nem escudo e usam seu maior ataque. O limite é o número de espaços de habilidade. Qualquer uma pode ser a principal e ser melhorada no mapa de poderes.")) +
    article(t("星盤與主修技能","Star chart and main skill","Mapa estelar e habilidade principal"),
      t("角色的「天賦」頁有「星盤」分頁：120 顆星分成劍士、服事、法師、盜賊、弓箭手、商人六區，每個角色最多 30 點，從自己職業的起點連出去，也可以走到隔壁區。職業等級最多給 22 點，打倒不同的關卡頭目最多給 8 點。小點會跟著你的裝備、卡片、帶進場的技能或等級變強；大點多半加強你選的主修技能；基石威力最大但有代價，最多同時點 2 個。星位可以放一張卡冊裡的卡片，效果直接生效、卡片不會消耗，最多 2 個，和裝備上同名的卡不重複計算。點錯可以單獨退掉或按「復原」，重置星盤也免費，下一場開始生效。",
        "The Talents page has a Star chart tab: 120 stars in six class regions. Each character has up to 30 points, starts from their own class and can walk into the neighbouring regions. Job levels give up to 22 points and defeating different stage bosses up to 8. Minor stars grow with your gear, cards, carried skills or level; major stars mostly improve your chosen main skill; keystones are the strongest but have a cost, 2 at most. A card star holds one card from your album without using it up, 2 at most, and a card already in your gear does not count twice. Refunding one star or resetting everything is free and applies from the next run.",
          "A página de Talentos tem a aba Mapa estelar: 120 estrelas em seis regiões de classe. Cada personagem tem até 30 pontos, começa na própria classe e pode entrar nas regiões vizinhas. Níveis de job dão até 22 pontos e derrotar chefes diferentes até 8. Estrelas menores crescem com equipamento, cartas, habilidades levadas ou nível; as maiores melhoram a habilidade principal escolhida; as fundamentais são as mais fortes, mas têm um custo, no máximo 2. Uma estrela de carta usa uma carta do álbum sem consumi-la, no máximo 2, e uma carta já no equipamento não conta de novo. Devolver uma estrela ou reiniciar tudo é grátis e vale a partir da próxima partida.")) +
    article(t("珠寶","Star jewels","Joias estelares"),
      t("打贏關卡頭目有機會掉珠寶，第一次打贏一定掉一顆；第 1 章約 20%，越後面的章節、撐過越多波機率越高，最多 80%。三轉用星盤時，在天賦頁「進階設定」的「嵌珠寶」把珠寶放到風格分支上：一條分支一顆、最多 3 顆，分支點到第一顆大星就能嵌，只影響那條分支，例如小星效果加倍、小星全部改成技能傷害、沒點亮的星也給傷害；按「自動嵌好」會幫你挑。二轉或舊版天賦則嵌在星盤點亮的星位上，改變同一區附近 12 顆星，例如讓小點加倍、全部改成主修傷害、沒點亮的星也給傷害，或不用連線就能點亮。同一種只能嵌一個，累積 3 顆升 2 階、6 顆升 3 階。珠寶全部角色共用，嵌著不會消耗，隨時免費更換，和星位的卡片可以同時放。",
        "Beating a stage boss can drop a star jewel; your first win always drops one. The chance is about 20% in chapter 1 and rises with later chapters and more waves, up to 80%. On the third job star chart, choose Set jewels on the Talents page: one per style branch, 3 at most, and a branch opens at its first major star. A jewel only changes its own branch, such as doubling minor stars, turning them into damage, or gaining damage from unlit stars. Best fit picks for you. At the second job or with the old talents, set them in lit star sockets of the Powers chart to change the 12 stars around them: stronger minor stars, all of them turned into main skill damage, damage from unlit stars, or lighting stars without a path. One of each kind can be set; 3 copies reach rank 2 and 6 reach rank 3. All your characters share them, they are never used up, swapping is free, and a socket can hold a jewel and a card together.",
          "Vencer o chefe de uma fase pode dar uma joia estelar; a primeira vitória sempre dá uma. A chance é de cerca de 20% no capítulo 1 e aumenta nos capítulos seguintes e com mais ondas, até 80%. No mapa da terceira classe, coloque uma joia por ramo de estilo, no máximo 3; o ramo abre na primeira estrela maior e a joia só muda esse ramo. Na segunda classe ou com os talentos antigos, encaixe joias nos soquetes acesos do mapa de poderes para mudar as 12 estrelas ao redor: estrelas menores mais fortes, todas viram dano da habilidade principal, dano por estrelas apagadas ou acender estrelas sem caminho. Só uma de cada tipo; 3 cópias dão nível 2 e 6 dão nível 3. Todos os personagens compartilham as joias, elas não são consumidas, trocar é grátis e um soquete aceita joia e carta juntas.")) +
    article(t("輔助寶石","Support gems","Gemas de suporte"),
      t("「星盤」頁的「輔助寶石」可以替主修技能嵌上輔助，改變那一招的打法，例如多重施放、連鎖、擴大範圍、蓄力重擊、擊殺爆炸。每顆幾乎都有代價。二轉以前 2 格，三轉後 3 格，隨時免費更換，下一場生效。對這招沒作用的會排在最後；換主修時不合用的會暫時停用，換回來就恢復。",
        "Under Star chart, Support gems change how your main skill plays: more hits, chaining, wider area, heavy blows, exploding kills and more. Nearly all have a cost. You have 2 slots, or 3 after your third job. Swap them free at any time; changes apply from the next run. Supports that do nothing for a skill are listed last and switch off until you return to a skill they fit.",
          "Em Mapa estelar, as Gemas de suporte mudam como sua habilidade principal funciona: mais golpes, corrente, área maior, golpes pesados, mortes explosivas e mais. Quase todas têm um custo. São 2 espaços, ou 3 após a terceira classe. Troque de graça quando quiser; vale a partir da próxima partida. Suportes sem efeito numa habilidade ficam no fim da lista e desligados até você voltar a uma compatível.")) +
    article(t("三轉昇華","Ascendancy","Ascensão"),
      t("三轉天賦頁最上面有「昇華」：每個三轉職業 4 個，最多選 2 個，三轉 Lv 20 與 Lv 50 各開一格。昇華把自己職業的招式串起來，例如施放一招後免費追加另一招、受傷時反擊、命中後彈向其他敵人。追加的招式不用帶著也會放。隨時免費更換，",
        "Ascendancy sits at the top of your third job's talents: 4 choices per class, 2 at most, with slots opening at third job Lv 20 and Lv 50. They link your class's skills, such as casting one skill to trigger another free, striking back when hit, or bouncing hits to other enemies. Triggered skills work even if you do not carry them. Swap them free at any time.",
          "A Ascensão fica no topo dos talentos da terceira classe: 4 opções por classe, no máximo 2, com espaços nos níveis 20 e 50 da terceira classe. Elas ligam as habilidades da classe, como lançar uma e ativar outra de graça, revidar ao ser atingido ou ricochetear golpes. As habilidades ativadas funcionam mesmo sem levá-las. Troque de graça quando quiser.")) +
    article(t("聖物特效","Relic powers","Poderes de relíquia"),
      t("聖物只能靠打王、深淵與每週挑戰取得，通貨石做不出來；命運石可以把手上的聖物提升一階，最高到你打過的階級。詞條固定、不能洗，名稱與外框是青綠色；紅色的「神話」是隨機詞條，可以洗。每件聖物都有一個改變打法的特效，並附帶代價，例如施放技能時多召來一顆隕星、閃避後必定暴擊、每擊倒 20 名敵人降下金雨。裝備說明會寫出效果與代價，「裝備強化」的「詞條」頁可以看你能穿的全部聖物。不同的聖物可以同時生效，傷害加成彼此相加；同一件穿兩個只算一次。以前拿到的聖物也直接有特效。戰鬥中不能換裝。",
        "Relics only come from bosses, the Abyss and the weekly challenge; orbs cannot make one. A Fate Orb raises a relic you own by one tier, up to the best tier you have cleared. Relics have fixed bonuses that cannot be rerolled and are shown in teal; red Mythic gear has random bonuses you can reroll. Every relic has a power that changes how you play, with a cost: calling a falling star when you cast, critting after a dodge, raining gold every 20 kills and more. The item details show both, and the Bonuses tab of the upgrade window lists every relic you can wear. Different relics work together and their damage bonuses add up; two copies count once. Relics you already own have their power too.",
          "Relíquias só vêm de chefes, do Abismo e do desafio semanal; orbes não criam uma. Um Orbe do Destino sobe um tier de uma relíquia sua, até o maior tier que você venceu. Relíquias têm bônus fixos e aparecem em verde-azulado; itens míticos, em vermelho, têm bônus aleatórios. Cada relíquia tem um poder que muda seu jeito de jogar, com um custo. Os detalhes do item mostram os dois. Relíquias diferentes funcionam juntas e seus bônus de dano se somam; duas cópias contam uma vez.")) +
    article(t("流派存檔與代碼","Build presets and codes","Presets e códigos de build"),
      t("預設組合可以存 5 套流派，一鍵換回素質、天賦、星盤、輔助寶石、昇華、帶進場的技能、裝備與卡片。找預設組合卡普拉，或在單人遠征視窗按「配裝」都能換；標著「有改過，還沒存」時記得再按一次儲存。按「分享」會產生一串流派代碼，同職業的朋友在空格按「貼上代碼」就能照著配；代碼只附裝備清單，不會送出裝備，也不會動到對方身上的裝備。等級或點數不夠的部分會略過並告訴你。",
        "Presets hold 5 complete builds: stats, talents, star chart, support gems, ascendancy, carried skills, gear and cards. Open them at the preset Kafra or with the Build button in the solo expedition window; save again when one says it has changes. Share makes a build code that a friend with the same job can paste into an empty slot. Codes only list the gear; they never send items or change what your friend wears. Parts that need more levels or points are skipped and listed.",
          "Os presets guardam 5 builds completas; abra-os na Kafra de presets ou no botão Build da expedição solo. Compartilhar cria um código que um amigo da mesma classe cola num espaço vazio. O código só lista o equipamento; nada é enviado nem trocado.")) +
    article(t("背包與外觀","Inventory and appearance", "Mochila e aparência"),
      t("使用「僅限新物品」時，選取裝備後仍能直接穿戴。舞孃可裝備鞭子並解鎖外觀。若想隱藏盾牌，在「外觀」選擇盾牌，再點預覽右上角的眼睛。",
        "With New items only enabled, you can still equip the selected item after inspecting it. Dancers can equip whips and unlock their looks. To hide a shield, select it in Appearance and tap the eye at the top right of the preview.",
          "Com “Apenas itens novos” ativo, você ainda pode equipar o item após inspecioná-lo. Odaliscas podem usar chicotes e desbloquear seus visuais. Para ocultar um escudo, selecione-o em Aparência e toque no olho no canto superior direito da prévia.")));

  const combatTips = {
    whisper_boss:t("離開頭目身邊的警示圈。鬼火接連落下時，持續往空地移動。","Leave the circle around the boss. Keep moving into open space as the wisps land.",
      "Saia do círculo ao redor do chefe. Continue andando para uma área livre quando os fogos-fátuos caírem."),
    mighty_raydric:t("看到衝鋒路線就往側邊走，等扇形斬擊結束再靠近。","Step out of the charge lane and wait for the sweeping slash to end before closing in.", "Saia da trajetória da investida. Espere o corte terminar antes de se aproximar."),
    dark_illusion:t("幻影槍陣出現時，橫移到兩條警示線之間。開啟頭目強化後，遇到十字槍陣就斜走到空格。隕石術會連落 7 顆隕石，注意腳下，走出警示圈。",
      "Sidestep between the lance lines. With stronger bosses enabled, move diagonally into a gap when the lines cross. Watch your feet and leave the circles as seven meteors fall.",
        "Desvie entre as lanças. Com chefes fortalecidos, mova-se na diagonal quando as linhas se cruzarem. Fique de olho no chão e saia dos círculos durante a queda dos 7 meteoros."),
  };
  add("monsters",t("魔物圖鑑","Bestiary", "Bestiário"),t("屬性、弱點與出沒地點","Elements, weaknesses and locations", "Elementos, fraquezas e locais"),"poring","labyrinth",indexing=>
    p(t("點擊地圖看進場條件，點擊掉落物看裝備屬性或卡片效果。節慶頭目的卡片從對應扭蛋或禮物取得。同一種怪打越多越容易掉卡：一般魔物累積 2,000 隻、頭目 10 隻必掉，拿到後重新累積。難度越高累積越快，組隊時各算各的，離開或失敗也會保留。","Select a map for its requirements or an item for its bonuses. Festival boss cards come from capsules or gifts. The more you defeat one kind of monster, the likelier its card: guaranteed at 2,000 regular monsters or 10 bosses, then the count restarts. Higher difficulty counts faster. Each party member has their own count, and it is kept after a loss or retreat.",
      "Selecione um mapa para ver os requisitos ou um item para ver os bônus. Cartas dos chefes de festival vêm de cápsulas ou presentes.")) +
    `<div class="wk-monsters">${[...locations].map(([id,maps])=>{
      const m = mob(id);
      const sources = maps.map(s=>{
        const {level,hp} = data.encounter(s,id);
        return `<div class="wk-location">${wikiLink("stages",s.name,s.id)}
          ${level ? `<small>Lv ${level}</small>` : ""}${hp}</div>`;
      });
      const gear = m.gear;
      const drops = gear.map(g=>wikiLink("equip",item(g)+m.rate("gear",g),String(g)));
      const cardId = m.card;
      if (cardId) drops.push(wikiLink("cards",card(cardId)+m.rate("cards",cardId),String(cardId)));
      if (m.ball != null) drops.push(wikiLink("festival",data.ball(m.ball).name));
      if (m.pet) drops.push(m.petKey ? wikiLink("pets",m.pet,m.petKey) : `<span>${m.pet}</span>`);
      return `<div class="wk-creature" data-kind="${m.boss || "normal"}" data-wk-entry="${m.name}" data-wk-key="${id}">
        <div class="wk-creature-head"><span>${indexing ? "" : face(id)}</span><div><b>${m.name}</b>
        <small>${[m.boss==="mvp"?"MVP":m.boss?t("小頭目","Mini", "Mini"):null,...m.traits].filter(Boolean).join(" · ")}</small>
        ${m.weak ? `<small>${t("弱點","Weak to", "Fraqueza")} · ${m.weak}</small>` : ""}</div></div>
        ${combatTips[id] ? p(combatTips[id]) : ""}
        <div class="wk-links">${sources.join("")}</div>${drops.length?`<div class="wk-links wk-drops">${drops.join("")}</div>`:""}${m.cardPity??""}</div>`;
    }).join("")}</div>` + links("special","cards","equip"));
  filterable("monsters",[[all],[t("一般魔物","Regular", "Comum"),row=>row.kind==="normal"],[t("小頭目","Mini", "Mini"),row=>row.kind==="mini"],["MVP",row=>row.kind==="mvp"]]);

  appendGuide("pets",()=>`<div data-wk-key="alice-guide">` + box(t("愛麗絲女僕與愛麗莎","Alice and Aliza", "Alice e Aliza"),
    p(wikiLink("stages",stage(KNIGHTS_ID).name,KNIGHTS_ID) + " · " + aliceNote) +
    p(t("只要有人還沒有愛麗絲，擊敗她時全隊就有一次掉蛋機會。卡片另外判定。撿起蛋後，所有尚未擁有她的隊員都會在結算時孵化。",
      "If anyone still needs Alice, the party gets one egg roll on defeat, separate from the card roll. Pick up the egg and everyone missing Alice hatches her at the results screen.",
        "Se alguém ainda não tiver Alice, o grupo terá uma chance de obter o ovo ao derrotá-la, independente da carta. Recolha o ovo e todos que ainda não tiverem Alice receberão a mascote no fim da partida.")) +
    p(t("親密度達 910（忠誠）後，到噴泉廣場找寵物管理員進化。愛麗絲和她的親密度都會保留，愛麗莎的初始親密度為 250。",
      "At 910 intimacy (Loyal), visit the Pet Keeper in the plaza. You keep Alice and her intimacy. Aliza starts at 250.",
        "Com 910 de intimidade (Leal), procure a Cuidadora de Mascotes na praça. Você mantém Alice com a mesma intimidade. Aliza começa com 250.")) +
    p(t("愛麗莎忠誠時，護甲 +2、受到傷害 −2%、技能與肉類治療量 +6%。組隊治療看施法者的加成，自己與隊友都受益。自然回血與吸血不受影響。",
      "Loyal Aliza grants +2 armor, −2% damage taken and +6% healing from skills and meat. The caster’s bonus applies to self and allies. Regeneration and life steal are unchanged.",
        "Quando leal, Aliza dá +2 de armadura, −2% de dano recebido e +6% de cura por habilidades e carne. O bônus de quem lança a cura vale para si e para os aliados. Regeneração e roubo de vida não mudam.")) +
    `<div class="wk-links">${wikiLink("pets",mob(alice.id).name,alice.id)}${wikiLink("pets",t("愛麗莎","Aliza", "Aliza"),"aliza")}</div>`) + "</div>");

  add("festival",t("季節活動","Festivals", "Festivais"),t("薑餅城雪夜祭","Snow Festival", "Festival da Neve"),data.santa,"xmas",()=>
    p(t("聖誕老人在噴泉廣場。組隊從隊伍選關出發，必定出現稀有頭目，不耗許願襪。單人可用同一種碎片製作保證出現的道具，出發前記得啟用。",
      "Santa is in the fountain plaza. Choose the map in a party to guarantee the rare boss without spending stockings. Solo players can craft and activate one using one type of fragment.",
        "O Papai Noel fica na praça. Selecione o mapa em grupo para garantir o chefe raro sem gastar meias. A sós, crie e ative uma usando um tipo de fragmento.")) +
    stages.filter(s=>s.season).map(s=>{
      const snow = s.id==="xmas";
      const balls = s.balls.map(data.ball);
      const rareBoss = mob(s.rare.id).name;
      if (!snow) return box(s.name, p(t("燈籠節已結束，不能再進場。原本的限定品都改到平常就能拿到的地方：裝備、卡片與寵物蛋由柏伊亞嵐島、斐揚森林、斐揚洞穴的魔物掉落（生存斗篷在迷宮森林的雪熊），造型是擊殺小王 200 次或主王 30 次的成就獎勵，Shadow 染色通過高塔 40 層取得。還有扭蛋、香或湊得滿一顆的碎片時，節慶主持人會留在廣場，可以打開扭蛋，也能把碎片（節慶 20、白素貞 10、蛇王 5）或 1 支香做回扭蛋；用完就不再出現。",
        "The Lantern Festival is over and can no longer be entered. Its rewards moved elsewhere: gear, cards and pet eggs drop from monsters on Byalan Island, in Payon Forest and in Payon Cave (Manteau of Survival: Sasquatch, Labyrinth Forest); cosmetics are rewards for defeating a miniboss 200 times or an MVP 30 times; the Shadow dye comes from clearing Endless Tower floor 40. While you have capsules, incense or enough fragments for a capsule, the Festival Host stays in the plaza to open them and to turn fragments (20 Festival, 10 White Lady, 5 Evil Snake Lord) or 1 incense back into capsules. Then she leaves.",
          "O Festival das Lanternas acabou e não pode mais ser jogado. As recompensas mudaram de lugar: equipamentos, cartas e ovos caem na Ilha de Byalan, na Floresta de Payon e na Caverna de Payon (Capa do Sobrevivente: Sasquatch, Floresta Labirinto); os visuais são prêmios por derrotar um minichefe 200 vezes ou um MVP 30 vezes; a tintura Shadow vem ao concluir o andar 40 da torre. Enquanto houver cápsulas, incenso ou fragmentos suficientes para uma cápsula, a Anfitriã fica na praça para abri-las e transformar fragmentos (20, 10 ou 5) ou 1 incenso em cápsulas. Depois ela vai embora.")));
      return box(s.name, p(snow ?
        t("找聖誕老人開禮物或掛上許願襪。遇到卡崙先處理會自爆的幼犬。冰面會延長滑行距離，提早轉向。","Open gifts and hang a wish stocking with Santa. Kill Garm’s exploding pups first. Turn early on ice.",
          "Abra presentes e pendure uma meia dos desejos com o Papai Noel. Derrote primeiro os filhotes explosivos de Garm. Antecipe as curvas no gelo.") :
        t("找節慶主持人開扭蛋或點香。擊敗蛇王還能解鎖 Shadow 染色。","Open capsules or light incense with the Festival Host. Defeat Evil Snake Lord for the Shadow dye.",
          "Abra cápsulas ou acenda incenso com a Anfitriã do Festival. Derrote o Rei Serpente para obter a tintura das sombras.")) +
        p(t(`單人擊敗${mob(s.mvp.id).name}後，${rareBoss}的基礎出現率為 ${percent(s.rare.chance)}。共有 ${balls.reduce((n,b)=>n+b.looks,0)} 件收藏造型。重複造型換成對應碎片。`,
          `After defeating ${mob(s.mvp.id).name} solo, the base chance to face ${rareBoss} is ${percent(s.rare.chance)}. Collect ${balls.reduce((n,b)=>n+b.looks,0)} cosmetics. Duplicates become fragments.`,
            `Após derrotar ${mob(s.mvp.id).name} a sós, a chance básica de enfrentar ${rareBoss} é de ${percent(s.rare.chance)}. Colecione ${balls.reduce((n,b)=>n+b.looks,0)} visuais. Os repetidos viram fragmentos.`)) +
        balls.map(b=>`<div class="wk-reward" data-wk-entry><b>${image(b.icon)}${b.name}</b>
          <small>${t("開出卡片","Card chance", "Chance de carta")} ${percent(b.rate)} · ${b.cost} ${t("碎片可製作 1 個","fragments per craft", "fragmentos por criação")}</small>
          <div class="wk-links">${b.cards.map(id=>wikiLink("cards",card(id),String(id))).join("")}</div></div>`).join("") +
        wikiLink("stages",s.name,s.id));
    }).join(""));

  add("special",t("特殊副本","Special dungeons", "Masmorras especiais"),t("Ms008 頭目挑戰","The Ms008 boss challenge", "O desafio de chefes Ms008"),"baphomet","ant_hell",()=>
    article(data.arena.name,t(`到「特殊副本」選 Ms008。前 45 秒先打波利，菁英寶箱只要 ${data.arena.cost} Zeny。第 1 分鐘同時出現 ${data.arena.count} 位頭目。沒有時間限制、一般掉落或角色經驗。全部擊敗可領巴風特卡片［獎品］，每份存檔限一次。`,
      `Choose Ms008 at Special Dungeons. Fight Porings for 45 seconds and open elite chests for ${data.arena.cost} Zeny. All ${data.arena.count} bosses arrive at 1:00. No timer, regular loot or character EXP. Win a Baphomet Card [Prize] once per save.`,
        `Escolha Ms008 em Masmorra especial. Enfrente Porings por 45 segundos e abra baús de elite por ${data.arena.cost} Zeny. Os ${data.arena.count} chefes chegam juntos em 1:00. Sem limite de tempo, saque normal ou EXP de personagem. Ganhe uma Carta Bafomé [Prêmio] por arquivo de progresso.`)) +
    wikiLink("cards",card(data.arena.prize),String(data.arena.prize)));

  add("tower",t("無盡之塔","Endless Tower", "Torre sem Fim"),t("解鎖樓層、計分與逐層模式","Floors, score and progress", "Andares, pontuação e progresso"),"npc_tower","geffen",()=>
    box(t("進場與解鎖","Entry and unlocks", "Entrada e desbloqueios"),p(t("二轉後找噴泉廣場的塔之守護者。跆拳可轉為拳聖或悟靈士，忍者與神槍手則在覺醒後進塔。依序擊敗下列遠征 MVP 即可開放對應樓層。進度與最佳成績隨角色儲存，訪客也能挑戰。",
      "Visit the Tower Keeper in the fountain plaza after your second job. Taekwons can become Star Gladiators or Soul Linkers. Ninjas and Gunslingers enter after awakening. Beat these expedition MVPs in order to unlock floors. Progress and personal best are saved per character, including guests.",
        "Fale com o guardião da torre na Praça da Fonte após a segunda classe. Taekwons podem se tornar Mestres Taekwon ou Espiritualistas. Ninjas e Justiceiros entram após o despertar. Derrote os MVPs das expedições na ordem indicada para liberar andares. Progresso e recorde ficam salvos por personagem, inclusive para visitantes.")) +
      data.tower.map(({id,first,last,points})=>`<div class="wk-spawn"><b>${first}–${last}F</b>${wikiLink("stages",mob(stage(id).mvp.id).name,id)}<small>${points} pt</small></div>`).join("")) +
    article(t("通關條件與塔點數","Clears and tower points", "Vitórias e pontos da torre"),
      t("一般層限時一分鐘，達到最低分數並清掉頭目才能上樓。每十層限時兩分鐘，MVP 會召喚援軍。上表列出整段全通的塔點數，可向守護者購買技能與強化。過層時，這一層每隻頭目各給 1 件裝備，直接放進背包；每 25 層裝備高一階，樓層越高越容易出好品質。",
        "Reach the required score and kill all bosses in one minute. Every tenth floor gives two minutes to defeat an MVP with reinforcements. The table totals points per block. Spend them on skills and upgrades. Clearing a floor puts one piece of gear per boss straight into your bag. Gear goes up a tier every 25 floors, and higher floors roll better quality.",
          "Alcance a pontuação exigida e derrote todos os chefes em 1 minuto. A cada 10 andares, você tem 2 minutos para derrotar um MVP com reforços. A tabela soma os pontos de cada bloco. Use-os em habilidades e melhorias. Ao concluir um andar, cada chefe dá um equipamento direto na bolsa. O equipamento sobe um tier a cada 25 andares, e andares mais altos dão melhor qualidade."),
      t("入場選神祇，每十層升一級。每層選一張強化卡，第五層與第十層過後可選史詩卡。已通過的樓層可按 V 切換 3×。",
        "Pick a deity on entry. It ranks up every ten floors. Choose a card each floor, with epics after floors five and ten of a block. Press V for 3× on cleared floors.",
          "Escolha uma divindade na entrada. Ela sobe de nível a cada 10 andares. Escolha uma carta por andar, com épicas após o 5º e o 10º de cada bloco. Aperte V para jogar em 3× nos andares concluídos.")) +
    article(t("計分與逐層","Score and floor modes", "Modos de pontuação e andar"),
      t(`計分模式從一樓開始，存下進度後 ${STANDALONE_TOWER_RESUME_WINDOW/86400000} 天內可續玩一次。逐層模式會記住下一層與已選卡片，入場前可重選。從頭開始不會清除最佳樓層與塔點數。`,
        `Score mode starts on floor one. Resume once within ${STANDALONE_TOWER_RESUME_WINDOW/86400000} days of saving. Floor mode remembers your next floor and cards and allows reselecting them. Restarting preserves best floor and points.`,
          `O modo de pontuação começa no 1º andar. Continue uma vez em até ${STANDALONE_TOWER_RESUME_WINDOW/86400000} dias após salvar. O modo de andar lembra o próximo andar e as cartas e permite trocá-las. Reiniciar preserva o recorde e os pontos.`),
      t("通過 40 層解鎖 Shadow 染色，50 層解鎖 Blood Savage 染色，55、60 層分別解鎖頭盔與眼罩。","Clear floor 40 for the Shadow dye, and floors 50, 55 and 60 for the Blood Savage dye, helm and eyepatch.",
        "Conclua o andar 40 para obter a tintura Shadow e os andares 50, 55 e 60 para obter a tintura, o elmo e o tapa-olho do Selvagem Sangrento.")) + links("deity","stages"));

  const thirds = [...thirdDefs.values()].filter(def=>def.ready);
  const routes = jobs.map(job=>{
    const character = {job:job.id,look:{gender:job.key==="dancer"?"f":"m"}};
    const next = glastAdvancement(character);
    const advanced = next ? advancedSkillsFor({...character,advancedJob:next.id}) : [];
    return {...job,next:next && t(next.zh,next.en,next.pt),advanced};
  });
  function jobPanes(pageId, body, lazy=false) {
    const page = pages.get(pageId), render = page.render;
    let active = jobs[0].key;
    if (lazy) page.prepare = key=>{
      const selected = key?.split(":")[0];
      if (routes.some(route=>route.key===selected)) active = selected;
    };
    page.render = indexing => render(indexing) +
      `<div class="wk-picker">${routes.map(job=>`<button class="wk-jobbtn${job.key===active?" sel":""}" type="button" aria-pressed="${job.key===active}" data-pane-tab="${job.key}" data-${pageId==="jobs"?"job":"sjob"}="${job.key}">${image(job.icon)}<small>${job.name}</small></button>`).join("")}</div>` +
      routes.map(job=>`<div class="wk-pane${job.key===active?" on":""}" data-pane="${job.key}">${lazy && (indexing || job.key!==active) ? "" : body(job)}</div>`).join("");
    page.bind = root=>{
      for (const button of root.querySelectorAll("[data-pane-tab]")) button.onclick=()=>{
        active = button.dataset.paneTab;
        root.querySelectorAll("[data-pane-tab]").forEach(b=>{
          b.classList.toggle("sel",b===button);
          b.setAttribute("aria-pressed",String(b===button));
        });
        root.querySelectorAll("[data-pane]").forEach(pane=>{
          pane.classList.toggle("on",pane.dataset.pane===active);
          if (lazy && pane.dataset.pane===active && !pane.hasChildNodes()) {
            pane.innerHTML = body(routes.find(job=>job.key===active));
          }
        });
      };
    };
  }
  const routeName = job => [job.base,job.name,job.next].filter(Boolean).join(" → ");
  add("jobs",t("職業與轉職","Jobs & promotion", "Classes e evolução"),t("二轉、進階二轉與三轉","Second, advanced and third jobs", "Segunda, avançada e terceira classe"),"npc_knight","prt_castle",()=>
    article(t("怎麼轉職","How to change jobs", "Como mudar de classe"),
      t(`在角色的「天賦」頁直接轉職，不用打劇情。${progress.openAll ? "測試期間不看等級。" : `二轉與進階二轉需要 Job Lv ${CHANGE_JOB_LEVEL}，三轉要把職業等級練滿。`}創角可直接選跆拳少年、忍者或神槍手。二轉保留一轉技能與天賦，新增職業技能與一格技能欄。弓箭手轉職時，男性為吟遊詩人，女性為舞孃。`,
        `Change jobs directly on the Talents page, with no story to clear.${progress.openAll ? " There is no level requirement while testing." : ` Second and advanced second jobs need Job Lv ${CHANGE_JOB_LEVEL}; the third job needs the maximum Job Lv.`} Taekwon, Ninja and Gunslinger are available at creation. Second jobs keep first-job skills and talents and gain an extra slot. Male performers become Bards and female performers become Dancers.`,
          `Mude de classe na página de Talentos, sem história.${progress.openAll ? " Não há nível mínimo durante os testes." : ` A segunda classe e a avançada pedem Job Lv ${CHANGE_JOB_LEVEL}; a terceira pede o nível de classe máximo.`} Taekwon, Ninja e Justiceiro estão disponíveis na criação. A segunda classe mantém habilidades e talentos da primeira e ganha um espaço extra. Artistas homens tornam-se Bardos e mulheres, Odaliscas.`),
      t(`忍者與神槍手改為覺醒：基礎 HP ×${AWAKENING.hpMult}，套用二轉威力成長，多一格技能欄，Job Lv 上限 ${AWAKENING.jobCap}。`,
        `Ninja and Gunslinger awaken instead, gaining ×${AWAKENING.hpMult} base HP, second-job power scaling, one skill slot and a Job Lv cap of ${AWAKENING.jobCap}.`,
          `Ninjas e Justiceiros despertam. Ganham HP base ×${AWAKENING.hpMult}, crescimento de poder da segunda classe, um espaço de habilidade e nível de classe máximo de ${AWAKENING.jobCap}.`),
      t(`進階二轉能選兩條專精，Job Lv 上限 ${data.jobCap}。計入 VIT 後基礎 HP +25%，素質換算的 ATK、MATK +15%。`,
        `Advanced jobs can choose two specializations and reach Job Lv ${data.jobCap}. Gain 25% base HP after VIT and 15% more attribute-derived ATK and MATK.`,
          `Classes avançadas podem escolher duas especializações e chegar ao nível de classe ${data.jobCap}. Ganhe 25% de HP base após a VIT e 15% a mais de ATQ e ATQM dos atributos.`)) +
    article(t("三轉職業","Third jobs", "Terceiras classes"),
      t("進階二轉後可以三轉，三轉有自己的等級（最高 70）、技能與星盤。",
        "After the advanced job you can take a third job, with its own levels (up to 70), skills and star chart.",
          "Após a classe avançada vem a terceira, com níveis próprios (até 70), habilidades e mapa estelar."),
      thirds.map(def=>t(def.zh,def.en)).join(t("、",", "))) + links("gear","progress"));
  jobPanes("jobs",job=>{
    const next = routes.filter(r=>r.baseId===job.id).map(r=>r.name);
    const name = routeName(job);
    const skills = [...job.inherited,...job.skills,...job.advanced.map(skill=>skill.id)];
    return `<div data-wk-entry="${name}" data-wk-key="${job.key}" id="wk-job-${job.key}">` + box(name,
      p(job.desc) + data.chips([[t("成長","Scaling", "Crescimento"),job.scaling],["HP",job.hp],[t("速度","Speed", "Velocidade"),job.speed],[t("護甲","Armor", "Armadura"),job.armor],[t("起始技能","Starting skill", "Habilidade inicial"),data.skill(job.start)?.name ?? "—"]]) +
      (next.length ? p(t("可轉職為","Promotion", "Mudança de classe") + " · " + next.join(" / ")) : "") +
      (AWAKENING_JOBS.includes(job.id)?p(t("在天賦頁覺醒。","Awakens on the Talents page.", "Desperta na página de Talentos.")):"") +
      `<div class="wk-links">${skills.map(id=>wikiLink("skills",data.skill(id).name,(job.inherited.includes(id)?job.baseId:job.key)+"-"+id)).join("")}</div>`, "wk-job-box") + "</div>";
  });
  // Shared performer skills belong to both routes, but link to the first one.
  function advancedSkillLink(id) {
    const owners = routes.filter(route=>route.advanced.some(skill=>skill.id===id));
    return {job:owners.map(route=>route.next).join("／"),
      link:wikiLink("skills",data.skill(id,owners[0].id).name,owners[0].key+"-"+id)};
  }
  const newsTable = (heads,rows) => `<div class="wk-table-wrap"><table class="wk-table"><thead><tr>${heads.map(head=>`<th>${head}</th>`).join("")}</tr></thead>
    <tbody>${rows.map(cells=>`<tr>${cells.map(cell=>`<td>${cell}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  const figure = value => `<span class="wk-figure">${String(value).replace(".",t(".",".",","))}</span>`;
  const change = (before,after) => before == null ? "—" : before === after ? figure(before.toFixed(1)) : `${figure(before.toFixed(1))} → <b>${figure(after.toFixed(1))}</b>`;
  add("news",t("平衡調整","Balance changes","Ajustes de equilíbrio"),t("最新改動與詳細數據","Latest changes in detail","Mudanças recentes em detalhes"),"npc_postman","glast_heim",()=>{
    const {date,title,raised,unchanged,strength} = advancedNews;
    return [...EDITION_NEWS, ...OLDER_NEWS].map(entry=>article(`${entry.date}｜${t(...entry.title)}`,...entry.lines.map(line=>t(...line)))).join("") + `<div data-wk-key="advanced-damage">` + box(`${date}｜${title}`,
      p(t(`${raised.length} 招進階二轉攻擊技能的基礎傷害提高為原本的 1.5 倍以上，偏弱的技能提高更多，最高 3 倍。適用於單人與組隊遠征。`,
        `${raised.length} advanced attack skills now have at least 1.5 times their base damage. Weaker skills gained more, up to 3 times. This applies to solo and party expeditions.`,
          `${raised.length} habilidades de ataque avançadas agora têm pelo menos 1,5 vez o dano base. As mais fracas ganharam mais, até 3 vezes. Vale para expedições solo e em grupo.`)) +
      p(t("一轉與二轉技能的傷害都沒有調整。升級卡的張數加成維持不變，二轉最高 +25%，進階最高 +50%。進階天賦也不變。",
        "First- and second-job skills keep their damage. Bonuses from upgrade cards are unchanged, up to +25% for second-job skills and +50% for advanced skills. Advanced talents are also unchanged.",
          "O dano das habilidades da primeira e da segunda classe não mudou. Os bônus das cartas de melhoria também não: até +25% para a segunda classe e +50% para habilidades avançadas. Os talentos avançados continuam iguais.")) +
      `<div class="wk-links">${wikiLink("damage",upgradeTitle,"skill-upgrades")}${wikiLink("skills",pages.get("skills").name())}</div>`) + "</div>" +
      box(t("提高傷害的技能","Raised skills","Habilidades fortalecidas"),
        p(t("數字是每一擊的基礎傷害，還沒計入技能等級、角色攻擊力與各種加成。",
          "Figures are base damage per hit, before skill level, attack power and other bonuses.",
            "Os valores são o dano base por golpe, antes do nível da habilidade, do poder de ataque e de outros bônus.")) +
        newsTable([t("職業","Job","Classe"),t("技能","Skill","Habilidade"),t("調整前","Before","Antes"),t("調整後","After","Depois"),t("倍率","Change","Aumento")],
          raised.map(([id,before,after])=>{
            const {job,link} = advancedSkillLink(id);
            return [job,link,figure(before),`<b>${figure(after)}</b>`,figure("×"+(after/before).toFixed(2))];
          }))) +
      box(t("維持不變的技能","Unchanged skills","Habilidades sem alteração"),
        p(t("超魔導師的群體傷害原本就很高。其他幾招會隨混合攻擊力、最大 HP 或被複製的技能變強，因此這次不調整。",
          "High Wizards already deal high area damage. The others grow with hybrid attack power, max HP or the skill they copy, so they stay the same.",
            "Os Arquimagos já causam muito dano em área. As demais crescem com o poder de ataque híbrido, o HP máximo ou a habilidade copiada, por isso continuam iguais.")) +
        `<div class="wk-links">${unchanged.map(id=>advancedSkillLink(id).link).join("")}</div>`) +
      box(t("進階與二轉的強度比較","Advanced vs. second-job strength","Comparação entre avançadas e segunda classe"),
        p(t("同職業「最強的進階技能 ÷ 最強的二轉技能」，大於 1 表示進階較強。測試條件為技能滿級、各選 10 張升級卡，不計裝備、天賦與其他升級效果。",
          "Each job’s best advanced skill divided by its best second-job skill. Above 1 means the advanced skill is stronger. Tested at max level with 10 upgrades each, without gear, talents or other upgrade effects.",
            "A melhor habilidade avançada de cada classe dividida pela melhor da segunda classe. Acima de 1, a avançada é mais forte. Teste no nível máximo com 10 melhorias cada, sem equipamentos, talentos ou outros efeitos.")) +
        newsTable([t("職業","Job","Classe"),t("單體","Single target","Alvo único"),t("群體（40 隻）","Area (40 targets)","Área (40 alvos)")],
          strength.map(([job,...n])=>[jobs.find(row=>row.id===job).name,change(n[0],n[1]),change(n[2],n[3])])) +
        p(t("群體數值會因站位有一到兩成誤差。流氓的單體數值是「自由保護」複製施毒的結果。",
          "Area results vary by 10–20% with positioning. The Rogue single-target result has Preserve copying Envenom.",
            "Os resultados em área variam de 10% a 20% conforme a posição. No Arruaceiro, o resultado de alvo único usa Preservar copiando Envenenar.")));
  });
  const upgradeTitle = t("升級卡與技能傷害","Skill upgrades and damage", "Melhorias de habilidades e dano");
  appendGuide("damage",()=>`<div data-wk-key="skill-upgrades">` + box(upgradeTitle,
    p(t("每招分開計算，只算取得技能後為該招選的升級卡，最多計入 10 張。二轉技能每張增加 2 個百分點，進階技能每張增加 4 個百分點。一轉技能與治療量不受影響。",
      "Count only upgrades picked for that skill after learning it, up to 10. Each adds 2 percentage points for second-job skills or 4 for advanced skills. First-job skills and healing are unaffected.",
        "Conte só as melhorias escolhidas após aprender a habilidade, até 10. Cada uma soma 2 pontos percentuais para a segunda classe ou 4 para habilidades avançadas. Habilidades da primeira classe e curas não mudam.")) +
    `<div class="wk-table-wrap"><table class="wk-table"><thead><tr><th>${t("升級卡","Cards", "Cartas")}</th><th>${t("二轉技能","Second job", "Segunda classe")}</th><th>${t("進階技能","Advanced", "Avançada")}</th></tr></thead>
    <tbody><tr><td>0</td><td>+5%</td><td>+10%</td></tr><tr><td>5</td><td>+15%</td><td>+30%</td></tr><tr><td>10</td><td>+25%</td><td>+50%</td></tr></tbody></table></div>` +
    p(t(`例如選了 5 張${wikiLink("skills","暴風雪","wizard-storm_gust")}升級卡，暴風雪的額外傷害由 +5% 變成 +15%，其他技能不變。`,
      `For example, five ${wikiLink("skills","Storm Gust","wizard-storm_gust")} upgrades raise its bonus from +5% to +15%. Your other skills keep their own bonuses.`,
        `Por exemplo, com 5 melhorias de ${wikiLink("skills","Nevasca","wizard-storm_gust")}, o bônus passa de +5% para +15%. As outras habilidades mantêm seus próprios bônus.`))) + "</div>");

  function skillCard(id,job,mastery) {
    const skill = data.skill(id,job.id);
    let description = skill.desc;
    if (extensions.groundHitRadius(id,1,0) === 1) {
      if (id === "meteor_storm") description = t("召喚隕石連續轟擊，有機會使敵人暈眩。","Call down repeated meteor strikes that may stun enemies.", "Invoca meteoros em sequência que podem atordoar os inimigos.");
      description += " " + t("遠征中每一擊都會命中當下在施放範圍內的所有敵人。","In expeditions, each hit strikes all enemies currently inside the cast area.",
        "Nas expedições, cada golpe acerta todos os inimigos que estiverem na área naquele momento.");
    }
    const talent = mastery ?? skill.talent;
    const source = mastery ? job.next : job.name;
    const info = [source,skill.type,skill.scaling].filter(Boolean);
    const recipe = skill.recipe;
    const gems = recipe ? [recipe.dmg && t("紅寶石","Ruby", "Rubi"),...recipe.utils.map(data.utility)].filter(Boolean) : [];
    return `<div class="wk-skill${mastery?" wk-advanced":""}" data-sk="${id}" data-wk-key="${job.key}-${id}" data-wk-entry="${skill.name}">
      <div class="wk-skill-head">${image(icon(skill.icon))}<div><b>${skill.name}</b><small>${info.join(" · ")}</small></div></div>
      <div class="wk-tags">${skill.tags.map(tag=>`<span class="wk-tag">${tag}</span>`).join("")}</div>
      <div class="wk-skill-desc">${description}</div>${skill.targets}
      ${talent ? `<div class="wk-skill-tgt">${wikiLink("talents",data.branch(job.id,talent.branch) + " · " +
        t(`第 ${talent.row+1} 層天賦`,`Talent row ${talent.row+1}`, `Linha de talento ${talent.row+1}`),job.key+":"+(mastery?id+".mastery":talent.id))}${mastery ? " · "+data.mastery(id) : ""}</div>` : ""}
      ${gems.length ? `<small>${t("技能寶石","Jewels", "Gemas")} · ${gems.join(" / ")}</small>`:""}</div>`;
  }
  add("skills",t("技能圖鑑","Skill library", "Guia de habilidades"),t("技能效果、天賦與寶石配方","Effects, talents and jewel recipes", "Efeitos, talentos e receitas de gemas"),"npc_jeweler","geffen_dungeon",()=>
    p(t("點選職業查看技能。二轉後仍能使用一轉技能。進階技能需先選專精，在紫色節點投入至少 1 點才會進入遠征升級卡池。退回最後 1 點後，新遠征不再抽到該招，續玩仍保留當局已取得的技能與強化。",
      "Select a job to browse its skills. Second jobs keep first-job skills. Invest at least one point in a purple specialization node to add its advanced skill to the expedition pool. Refunding the last point removes it from new runs. Resuming preserves acquired skills and upgrades.",
        "Selecione uma classe para ver as habilidades. A segunda classe mantém as da primeira. Invista pelo menos 1 ponto em um talento roxo de especialização para liberar a habilidade avançada nas expedições. Retirar o último ponto remove a habilidade das novas partidas. Ao continuar uma partida, você mantém as habilidades e melhorias já obtidas.")) +
    `<div class="wk-links">${wikiLink("damage",upgradeTitle,"skill-upgrades")}${links("jobs","talents","jewels","deity")}</div>`);
  jobPanes("skills",job=>{
    const list = cards=>`<div class="wk-skill-list">${cards.join("")}</div>`;
    const advanced = job.advanced.length ? box(job.next,list(job.advanced.map(s=>skillCard(s.id,job,s)))) : "";
    const inherited = job.baseId ? wikiLink("skills",job.base,job.baseId+"-"+job.inherited[0]) : "";
    return advanced + box(job.name,list(job.skills.map(id=>skillCard(id,job))) + inherited);
  });
  const renderSkills = pages.get("skills").render;
  pages.get("skills").render = indexing=>renderSkills(indexing) + data.skillRules();

  // Keep plain text in the index. Only build a tree's icons and rows when
  // its tab opens. The two performer routes share a job ID, but not every node.
  const talentRows = job => job.nodes ??= data.talents(job.id,job.advanced).map(node=>{
    const label = [node.advanced ? job.next : job.name, node.tree,
      t(`第 ${node.row} 層`,`Row ${node.row}`, `Linha ${node.row}`),node.path].filter(Boolean).join(" · ");
    const conditions = [
      node.advanced && t("進階二轉","Advanced job", "Classe avançada"),
      node.required && t(`前幾層累計 ${node.required} 點`,`${node.required} points in earlier rows`, `${node.required} pontos nas linhas anteriores`),
      node.parents.length && t("先點滿 ","Max first ", "Eleve ao máximo primeiro: ") + node.parents.join(" / "),
      node.weapons?.join(" / "),node.shield && t("需盾牌","Requires shield", "Exige escudo"),
    ].filter(Boolean).join(" · ");
    const first = "Lv 1 · "+node.first;
    const last = node.last && `Lv ${node.rank} · ${node.last}`;
    return {...node,key:job.key+":"+node.id,label,conditions,first,last};
  });
  add("talents",t("天賦圖鑑","Talent library", "Guia de talentos"),t("分支、前置與滿級效果","Paths, requirements and max ranks", "Caminhos, requisitos e níveis máximos"),"npc_minister","payon",()=>
    p(t("選擇職業查看各分支。先點滿列出的前置天賦，同分支較早層的點數達標後即可向下學習。同一技能的分歧路線只能擇一。武器或盾牌限定的效果，需裝備對應部位才會生效。",
      "Choose a job to see each branch. Max the prerequisites and invest enough points in earlier rows. Paths for the same skill are mutually exclusive. Weapon and shield effects require the matching equipment.",
        "Escolha uma classe para ver as ramificações. Maximize os pré-requisitos e invista os pontos necessários nas linhas anteriores. Caminhos da mesma habilidade são mutuamente exclusivos. Efeitos de arma e escudo exigem o equipamento correspondente.")) +
    links("progress","skills","jobs"));
  jobPanes("talents",job=>{
    const nodes = talentRows(job);
    return [...new Set(nodes.map(node=>node.branch))].map(branch=>{
      const rows = nodes.filter(node=>node.branch===branch);
      return box(rows[0].tree, rows.map(node=>
        `<div class="wk-talent${node.advanced ? " wk-advanced" : ""}" data-wk-key="${node.key}" data-wk-entry>
          <span>${image(icon(node.icon))}</span><div><b>${node.name}</b><small>${node.label}</small>
          ${node.conditions ? `<small class="wk-requires">${node.conditions}</small>` : ""}
          <div>${node.first}</div>${node.last ? `<div>${node.last}</div>` : ""}</div></div>`).join(""));
    }).join("");
  },true);
  pages.get("talents").searchEntries = ()=>routes.flatMap(job=>talentRows(job).map(node=>({
    title:node.name, body:[node.label,node.conditions,node.first,node.last].filter(Boolean).join(" "), target:node.key,
  })));

  add("online",t("和別人一起玩","Playing together", "Jogar em grupo"),t("房號連線、世界頻道與交易","Rooms, world channel and trading", "Salas, canal mundial e trocas"),"npc_knight","byalan",()=>
    article(t("房號連線","Rooms", "Salas"),
      t(`在首頁按「房號連線」建立房間，把房號傳給朋友。一間最多 8 人，每隊最多 ${PARTY_LIMIT} 人。房內任何一台都能當主機，主機離開時會自動換人接手。大家的遊戲版本要相同，連不上時先重新整理。`,
        `Create a room from the title screen and share its code. A room holds 8 players and a party ${PARTY_LIMIT}. Any device can host, and another takes over if the host leaves. Everyone needs the same game version, so refresh first if you cannot connect.`,
          `Crie uma sala na tela inicial e compartilhe o código. Cabem 8 jogadores por sala e ${PARTY_LIMIT} por grupo. Qualquer aparelho pode ser o anfitrião e outro assume se ele sair. Todos precisam da mesma versão do jogo; se não conectar, recarregue a página.`),
      t("連線是玩家之間直接互傳，同房的人可能看得到你的 IP。部分網路無法直連，可以換網路或改用手機熱點。",
        "Players connect directly, so people in your room may see your IP address. Some networks block this; try another network or a phone hotspot.",
          "Os jogadores se conectam diretamente, então quem está na sala pode ver seu IP. Algumas redes bloqueiam isso; tente outra rede ou o celular.")) +
    article(t("世界頻道","World channel", "Canal mundial"),
      t("打開遊戲就能和所有在線的玩家聊天，也看得到公開房間，可以直接加入。名字後面的 # 四碼用來分辨同名的人。不想看可以在面板關閉。",
        "Chat with everyone online as soon as the game opens, and join public rooms from the list. The # code after a name tells players with the same name apart. You can turn the channel off in its panel.",
          "Converse com todos que estão online e entre em salas públicas pela lista. O código # depois do nome diferencia jogadores com o mesmo nome. O canal pode ser desligado no painel.")) +
    article(t("開地圖邀人","Open maps", "Mapas abertos"),
      t(`廣場左上的「開地圖邀人」會開一張地圖，自己先打，別人隨時可以走進來，最多 ${PARTY_LIMIT} 人。可以公開在世界頻道，或只給知道房號的朋友。`,
        `“Open a map” at the top left of the plaza starts a map others can walk into at any time, up to ${PARTY_LIMIT} players. List it in the world channel or keep it for friends with the room code.`,
          `“Abrir mapa”, no canto superior esquerdo da praça, inicia um mapa em que outros podem entrar a qualquer momento, até ${PARTY_LIMIT} jogadores.`)) +
    article(t("交易","Trading", "Trocas"),
      t("雙方都在線才能交易。在世界頻道的「交易」分頁上架最多 4 樣，或點聊天裡的名字直接邀請。可以交易裝備、卡片、通貨石與卡普拉點數；初始裝備、穿在身上的、鑲著寶石的不行，勳章也不行。",
        "Both players must be online. List up to 4 items in the Trade tab of the world channel or invite someone from the chat. Gear, cards, orbs and Kafra Points can be traded; starter gear, worn gear, gear with jewels and medals cannot.",
          "Os dois jogadores precisam estar online. Anuncie até 4 itens na aba de trocas do canal mundial ou convide alguém pelo chat. Dá para trocar equipamentos, cartas, orbes e pontos Kafra; não valem itens iniciais, equipados, com gemas ou medalhas.")) +
    article(t("掉落與選卡","Loot and choices", "Saque e escolhas"),
      t("裝備、卡片與 T3 以上頭目掉落的寶石每人各得一份。只要有人還沒有對應寵物，全隊就有一次掉蛋判定。撿起蛋後，尚未擁有的隊員都能在結算時孵化。",
        "Each member gets a copy of all gear and cards, plus any jewels dropped by T3+ bosses. If anyone needs the pet, the party rolls once for its egg. Pick it up and everyone missing that pet hatches it at the end.",
          "Cada integrante recebe todos os equipamentos e cartas, além das gemas dos chefes T3 ou superiores. Se alguém precisar da mascote, o grupo tem uma chance de obter o ovo. Recolha-o para que todos que ainda não a tenham recebam a mascote no fim da partida."),
      t("肉類回復全隊共享。每人選自己的升級卡與寶箱。開啟累積升級時，由隊長按「升級」一起選，先處理寶箱。",
        "Meat heals the party. Choose your own upgrades and chests. With banked upgrades, the leader opens the choices for everyone, chests first.",
          "A carne cura o grupo. Escolha suas melhorias e baús. Com melhorias acumuladas, o líder abre as escolhas para todos, começando pelos baús."),
      t("治癒術本體共享，光耀之堂要站在範圍內。藥水投擲會找附近生命比例最低且不超過 80% 的存活角色，包含施放者。","Heal is shared. Stand in Sanctuary to recover. Potion Pitcher targets the lowest nearby living ally at or below 80% HP, including the caster.",
        "A Cura é compartilhada. Fique no Santuário para recuperar HP. Arremessar Poção prioriza o aliado vivo próximo com menos HP, até 80% do total, incluindo quem lançou a habilidade.")) +
    links("stages","run","saves"));

  return {sections:[...pages.values()],groups,translate:tr};
}
