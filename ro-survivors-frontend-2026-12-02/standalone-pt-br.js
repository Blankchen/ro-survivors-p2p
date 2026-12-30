// The native translator reads these labels from the built-in extension registry.
export const shellPtBR = {
  "南門組隊聊天": "Portão Sul",
  "快速組隊": "Grupo rápido",
  "PVP 配置": "Config. PvP",
  "公會": "Clã",
  "PVP 開場配置": "Config. inicial PvP",
  "今日更新": "Novidades de hoje",
  "今日更新內容": "Detalhes da atualização de hoje",
  "正在讀取更新…": "Carregando novidades…",
  "完整更新紀錄": "Histórico de atualizações",
  "原作者為R大": "Autor original: R大",
  "公會功能": "Opções do clã",
  "返回成員名單": "Voltar à lista de membros",
  "關閉": "Fechar",
  "關閉公會": "Fechar clã",
  "密語紀錄": "Histórico de mensagens privadas",
  "還沒有密語": "Nenhuma mensagem privada",
  "新訊息": "Novas mensagens",
  "輸入密語": "Escrever mensagem privada",
  "傳送": "Enviar",
  "重新整理": "Atualizar",
  "收到隊伍邀請。選好自己的角色，再按南門，即可確認加入隊伍。": "Você recebeu um convite. Escolha seu personagem e toque em “Portão Sul” para confirmar a entrada no grupo.",
  "Mummy": "Múmia", "Ancient Mummy": "Múmia Anciã", "Isis": "Ísis", "Mimic": "Mímico",
  "Orc Baby": "Orc Bebê", "Orc Archer": "Orc Arqueiro",
  "Stem Worm": "Verme Sábio", "Side Winder": "Cobra Negra", "Hunter Fly": "Mosca Caçadora",
  "Mantis": "Louva-a-Deus", "Killer Mantis": "Louva-a-Deus Assassino",
  "Mazmorra de Geffen 2F": "Masmorra de Geffen 2F", "Patio sureste": "Pátio Sudeste",
  "Dungeon Whisper": "Sussurro", "Dungeon Hunter Fly": "Mosca Caçadora", "Dungeon Ghoul": "Carniçal",
  "Marionette": "Marionete", "Nightmare": "Pesadelo", "Nightmare Lord": "Senhor dos Pesadelos",
  "Mighty Deviruchi": "Deviruchi Poderoso", "Paso de pesadilla": "Passo do Pesadelo",
  "Noche sin luna": "Noite sem Lua", "Tridente oscuro": "Tridente Sombrio",
  "Llamada infernal": "Chamado Infernal", "Tajo espectral": "Corte Espectral",
  "Paso espectral": "Passo Espectral", "Cruz espectral": "Cruz Espectral"
};

// The other interface strings ship with the Portuguese language file
// (build/lang/pt-BR.js, `ui`), so only players who read it download them.
// Only developer-authored UI strings belong there. Names, chat and other player
// content are passed separately, never looked up or interpreted as templates.
export function uiText(source, ...values) {
  const brazilian = globalThis.document?.documentElement?.lang === "pt-BR";
  const ui = brazilian ? globalThis.roLang?.["pt-BR"]?.ui ?? {} : {};
  const text = Object.hasOwn(ui, source) ? ui[source] : brazilian && Object.hasOwn(shellPtBR, source) ? shellPtBR[source] : source;
  return values.length ? text.replace(/\{(\d+)\}/g, (_, index) => String(values[index])) : text;
}
