
(function () {
const BS_PHASES = [
{ key: "START", label: "開始" },
{ key: "CORE", label: "Core" },
{ key: "DRAW", label: "抽牌" },
{ key: "REFRESH", label: "回復" },
{ key: "MAIN", label: "主要" },
{ key: "ATTACK", label: "攻擊" }
];
const DURATION_LABEL = {
BATTLE: "本場戰鬥",
TURN: "本回合",
NEXT_START: "下個開始階段"
};
function normText(s) {
return String(s || "")
.normalize("NFKC")
.replace(/獸/g, "獣")
.replace(/劍/g, "剣")
.replace(/龍/g, "竜")
.replace(/裝/g, "装")
.replace(/靈/g, "霊")
.replace(/屬/g, "属");
}
/* ---------- 0. 規則預解析快取（含第 2 類階段限定『...』解析） ---------- */
const parsedEffectCache = new Map();
function parsePhaseRequirement(line) {
const m = line.match(/『([^』]+)』/);
if (!m) return null;
const inner = m[1];
let phase = null;
if (/攻擊階段|アタックステップ/.test(inner)) phase = "ATTACK";
else if (/主要階段|メインステップ/.test(inner)) phase = "MAIN";
else if (/抽牌階段|ドローステップ/.test(inner)) phase = "DRAW";
else if (/開始階段|スタートステップ/.test(inner)) phase = "START";
else if (/核心階段|Core階段|コアステップ/i.test(inner)) phase = "CORE";
else if (/回復階段|リフレッシュステップ/.test(inner)) phase = "REFRESH";
else if (/結束階段|エンドステップ/.test(inner)) phase = "END";
if (!phase) return null;
let turnOwner = "BOTH";
if (/自己|我方|自分/.test(inner) && !/雙方|お互い/.test(inner)) turnOwner = "SELF";
else if (/對手|相手/.test(inner) && !/雙方|お互い/.test(inner)) turnOwner = "OPP";
return { phase, turnOwner };
}
function parseConditionFlags(line, inheritedPhaseReq, inheritedMinLv, inheritedNeedBrave) {
const lifeM = line.match(/(?:自己)?生命值\s*(\d+)\s*以下|ライフ\s*(\d+)\s*以下/);
const coreReqM = line.match(/(?:這張(?:Nexus|Spirit|戰魂)|この(?:ネクサス|スピリット))上有\s*(\d+)\s*個(?:Core|コア)?(?:或以上|以上)/i);
const minCountM = line.match(/(?:自己)?計數值(?:在|為)?\s*(\d+)\s*(?:點)?(?:或以上|以上)|カウント\s*(\d+)\s*以上|(?:^|[，,\s])C\s*(\d+)\s*(?:或以上|以上)/i);
const linePhaseReq = parsePhaseRequirement(line);
return {
needBrave: inheritedNeedBrave || /【(?:(?:Spirit|Nexus|Ultimate)?(?:合體中|合体中|合體時|合体時))】/i.test(line),
needAdvent: /【煌臨中】/.test(line),
needOc: /【OC中】/i.test(line),
needSealed: /【封印中】/.test(line),
needSoulState: /【魂狀態|魂状態】/.test(line),
needExhausted: /(?:此戰魂|這個Spirit|このスピリット)(?:處於)?疲勞狀態|疲労状態/.test(line),
needAttacking: !/(?:自己|我方)(?:全部|所有|全體)[^。\n]{0,16}?(?:攻擊中|アタック中)/.test(line) && /(?:(?:這張|此)(?:Spirit|戰魂|スピリット)?|自身)[^。\n]{0,8}?(?:攻擊中|攻擊時|アタック中|アタック時)|『[^』]*(?:這張|此)(?:Spirit|戰魂|スピリット)?(?:攻擊時|アタック時)[^』]*』/.test(line),
maxLife: lifeM ? parseInt(lifeM[1] || lifeM[2], 10) : null,
minCount: minCountM ? parseInt(minCountM[1] || minCountM[2] || minCountM[3], 10) : 0,
minHostCores: coreReqM ? parseInt(coreReqM[1], 10) : 0,
phaseReq: linePhaseReq || inheritedPhaseReq || null,
minLv: inheritedMinLv || 0
};
}
function extractTargetFilter(ln) {
const exclM = ln.match(/[「『]([^」』]+)[」』]\s*以外/);
const excludeName = exclM ? normText(exclM[1]) : null;
const fams = [];
const sysIdx = ln.indexOf("系統");
if (sysIdx !== -1) {
const famPart = ln.slice(sysIdx);
const famMatches = famPart.matchAll(/[「『]([^」』]+)[」』]/g);
for (const m of famMatches) {
const val = normText(m[1]);
if (val && val !== excludeName) fams.push(val);
}
}
let nameContains = null;
const nameM = ln.match(/卡名包含[「『]([^」』]+)[」』]|名称に[「『]([^」』]+)[」』]を含む/);
if (nameM) nameContains = normText(nameM[1] || nameM[2]);
let colorReq = null;
const colM = ln.match(/的(赤|紅|紫|綠|緑|白|黃|黄|藍|青)色(?:戰魂|Spirit|スピリット)/i);
if (colM) colorReq = normText(colM[1]).replace(/紅/g, "赤").replace(/緑/g, "綠").replace(/黄/g, "黃").replace(/青/g, "藍");
const costM = ln.match(/(?:原本是)?\s*(?:Cost|費用|コスト)\s*(\d+)\s*(?:或以上|以上)/i);
const minCost = costM ? parseInt(costM[1], 10) : 0;
const needAttacking = /攻擊中|アタック中/.test(ln);
const tag = fams.length ? fams.join("/") : (nameContains ? nameContains : (colorReq ? colorReq + "色" : "全體"));
return { fams, nameContains, excludeName, colorReq, minCost, needAttacking, tag };
}
function cardMatchesAuraFilter(parsed, cat, filter, card = null) {
if (!parsed || !parsed.isSpirit) return false;
if (filter.excludeName && normText(cat?.name || "").includes(filter.excludeName)) return false;
if (filter.minCost && Number(cat?.cost ?? -1) < filter.minCost) return false;
if (filter.needAttacking && (!card || card.battleState !== "attacking")) return false;
if (filter.fams && filter.fams.length) {
if (!filter.fams.some(f => parsed.familyNorm.includes(f))) return false;
}
if (filter.nameContains) {
const nm = normText(cat?.name || "");
if (!nm.includes(filter.nameContains)) return false;
}
if (filter.colorReq) {
const attr = normText(cat?.attribute || "").replace(/紅/g, "赤").replace(/緑/g, "綠").replace(/黄/g, "黃").replace(/青/g, "藍");
if (!attr.includes(filter.colorReq)) return false;
}
return true;
}
function getParsedRules(cat) {
if (!cat || !cat.effect) return null;
const key = (cat.number || "") + ":" + (cat.revision || cat.effect.length);
if (parsedEffectCache.has(key)) return parsedEffectCache.get(key);
const eff = normText(cat.effect);
const extraFams22 = typeof window.extractExtraFamiliesFromEffect === "function" ? window.extractExtraFamiliesFromEffect(cat.effect || "") : [];
const familyNorm = normText([cat.family || "", ...extraFams22].join("・"));
const isSpirit = /spirit|スピリット/i.test(cat.type || "");
const isContract = /契約/.test(cat.type || "");
const hasAdventText = /【煌臨中】/.test(eff);
const hasOcText = /【OC中】/i.test(eff);
const hasSealedText = /【封印中】/.test(eff);
const hasUndead = /【不死】/.test(eff);
const hasNoExclude = /廢棄區[^\n]{0,12}?不會被除外|トラッシュ[^\n]{0,12}?除外されない/.test(eff);
const hasAdventSourceRule = /煌臨元/.test(eff);
const handTags = [];
if (/【神速】/.test(eff)) handTags.push("⚡神速");
if (/(?:^|\n)\s*(?:[〈<\[【]?\s*(?:flash|フラッシュ|閃現)\s*[〉>\]】]?\s*[:：]?\s*)?[《【](?:契約煌臨|超煌臨|裏煌臨|煌臨)(?:\s*[：:][^》】\n]+)?[》】]/im.test(eff)) handTags.push("✨煌臨");
if (/顯現|顕現/.test(eff)) handTags.push("🌟顯現");
if (/減輕標誌也當作|軽減シンボルは/.test(eff)) handTags.push("🌈全色減輕");
const discM = eff.match(/(?:手牌中|手札にある)[^\n]{0,24}?(?:費用|Cost|コスト)\s*[-－]\s*(\d+)/i);
const handDiscount = discM ? (parseInt(discM[1], 10) || 0) : 0;
function parseLines(text) {
const auraBp = [];
const auraBadges = [];
const locks = [];
const selfBadges = [];
const selfBp = [];
const maxLvConds = [];
const lines = text.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
let activePhaseReq = null;
let activeMinLv = 0;
let activeNeedBrave = false;
let inTriggeredOrBurstBlock = false;
for (const ln of lines) {
const isBurstOrTriggerHdr = /【(?:S|Ｓ)?(?:爆裂|バースト)[：:]|【(?:契約技|神技|界放|陽界放|無限界放|黃泉界放|神產界放|加速|アクセル|轉神|転神|連刃)[：:]|『[^』]*(?:召喚|配置|煌臨|顯現|顕現|轉醒|転醒|攻擊|防禦|阻擋|破壞|離場|結束|完結|設置|發動)[^』]*時』|^[〈<\[【]?\s*(?:Flash|フラッシュ|主要|Main)\b/i.test(ln);
const isContinuousBlockReset = !isBurstOrTriggerHdr && /^(?:(?:【(?:(?:Spirit|Nexus|Ultimate)?(?:合體中|合体中|契約域|神域|設置中|常時|超裝甲|重裝甲|騎裝甲|裝甲))[^】]*】|\[?Lv\s*\d+))/i.test(ln);
if (isBurstOrTriggerHdr) {
inTriggeredOrBurstBlock = true;
} else if (isContinuousBlockReset) {
inTriggeredOrBurstBlock = false;
}
const lvHeaderM = ln.match(/^(?:(?:【[^】]*】|《[^》]*》)\s*)*(?:\[[^\]]*?)?Lv\s*(\d+)/i);
if (lvHeaderM) {
activeMinLv = parseInt(lvHeaderM[1], 10) || 0;
}
if (/【(?:(?:Spirit|Nexus|Ultimate)?(?:合體中|合体中|合體時|合体時))】/i.test(ln)) {
activeNeedBrave = true;
} else if (/^(?:Lv\d|《合[体體]條件|【(?:幻境|ミラージュ|S?爆裂))/.test(ln)) {
activeNeedBrave = false;
}
const ownPhase = parsePhaseRequirement(ln);
if (ownPhase) {
activePhaseReq = ownPhase;
} else if (/^(?:Lv\d|\[|【(?:幻境|ミラージュ|S?爆裂)|《合[体體]條件)/.test(ln)) {
activePhaseReq = null;
}
if (inTriggeredOrBurstBlock) continue;
const isOneShotTurnLine = /(?:這個回合中|這個回合期間|本回合中|本回合期間|這次戰鬥中|這次戰鬥期間|藉由|透過這個效果|之後[，,]?)/.test(ln);
if (isOneShotTurnLine) continue;
const cond = parseConditionFlags(ln, activePhaseReq, activeMinLv, activeNeedBrave);
if (/(?:自己|我方)(?:全部|所有|全體)/.test(ln) && /(?:不能|無法)被(?:對手|相手)(?:的)?效果(?:而)?變成/.test(ln)) {
const filter = extractTargetFilter(ln);
const coreM = ln.match(/(?:少於|未満|未滿)\s*(\d+)|(\d+)\s*個(?:Core|コア)?(?:或以下|以下)/i);
const desc = coreM ? (coreM[1] ? `防扣Core<${coreM[1]}` : `防扣Core≤${coreM[2]}`) : "防扣Core";
auraBadges.push({ filter, badge: { label: `🛡️${desc}`, cls: "is-armor" }, cond, auraLabel: `🛡️ ${filter.tag} ${desc}` });
}
if (/(?:自己|我方)(?:全部|所有|全體)/.test(ln) && /(?:不能|不)受(?:到)?(?:對手|相手)(?:的)?([^。，\n]{0,22}?)效果影響/.test(ln)) {
const filter = extractTargetFilter(ln);
const immM = ln.match(/(?:不能|不)受(?:到)?(?:對手|相手)(?:的)?([^。，\n]{0,22}?)效果影響/);
const rawImm = (immM?.[1] || "").replace(/[・･\s]+/g, "").replace(/色$/, "");
const shortImm = rawImm ? `抗${rawImm}` : "完全抗性";
auraBadges.push({ filter, badge: { label: `🛡️${shortImm}`, cls: "is-armor" }, cond, auraLabel: `🛡️ ${filter.tag} ${shortImm}` });
}
const auraBpM = ln.match(/(?:我方|自己)(?:所有|全體|全部)[^\n]{0,42}?(?:戰魂|Spirit|スピリット)(?:須|必須)?\s*(?:BP)?\s*\+\s*([\d,]+)/i);
if (auraBpM && !/(?:這張|此戰魂|這個Spirit|このスピリット)/.test(ln)) {
const amt = parseInt(auraBpM[1].replace(/,/g, ""), 10) || 0;
if (amt >= 1000) {
const filter = extractTargetFilter(ln);
auraBp.push({ filter, amt, cond, label: `✨ ${filter.tag} BP+${amt}` });
}
}
if (/(?:自己|我方)(?:全部|所有|全體)/.test(ln) && /(?:增加|追加)\s*(\d+)\s*個[^。，\n]{0,20}?標誌|シンボルを(\d+)つ追加/.test(ln)) {
const filter = extractTargetFilter(ln);
const symM = ln.match(/(?:增加|追加)\s*(\d+)\s*個([^。，\n]{0,22}?)標誌|シンボルを(\d+)つ追加/);
const cntNum = parseInt(symM?.[1] || symM?.[3] || "1", 10) || 1;
const rawCol = symM?.[2] || "";
const isWild = rawCol.includes("當作") || /全色/.test(rawCol);
const colTxt = isWild ? "全色" : rawCol.replace(/的/g, "").trim();
let symKey = "全";
if (!isWild) {
if (/赤|紅/.test(colTxt)) symKey = "紅";
else if (/紫/.test(colTxt)) symKey = "紫";
else if (/綠|緑/.test(colTxt)) symKey = "綠";
else if (/白/.test(colTxt)) symKey = "白";
else if (/黃|黄/.test(colTxt)) symKey = "黃";
else if (/藍|青/.test(colTxt)) symKey = "藍";
else if (/神/.test(colTxt)) symKey = "神";
else if (/究/.test(colTxt)) symKey = "究";
}
const shortSym = `+${cntNum}${colTxt}標誌`;
auraBadges.push({ filter, badge: { label: `💎${shortSym}`, cls: "is-cond" }, cond, auraLabel: `💎 ${filter.tag} ${shortSym}`, symKey, symCount: cntNum });
}
if (/(?:自己|我方)(?:全部|所有|全體)/.test(ln) && /(?:增加|追加)與(?:這張|此)(?:Spirit|戰魂|スピリット)[^。，\n]{0,12}?標誌相同的標誌|このスピリットのシンボルすべてと同じシンボルを追加/i.test(ln)) {
const filter = extractTargetFilter(ln);
auraBadges.push({ filter, badge: { label: "💎複製標誌", cls: "is-cond" }, cond, auraLabel: `💎 ${filter.tag} 複製標誌`, copySourceSymbols: true });
}
if (/(?:自己|我方)(?:全部|所有|全體)/.test(ln) && /(?:當作|視為)[^。，\n]{0,14}?最高\s*Lv|最高Lvとして扱う/i.test(ln)) {
const filter = extractTargetFilter(ln);
auraBadges.push({ filter, badge: { label: "⬆最高Lv", cls: "is-cond" }, cond, auraLabel: `⬆ ${filter.tag} 最高Lv`, isMaxLv: true });
}
if (/(?:我方|自己)(?:所有|全體|全部)?[^\n]{0,16}?(?:戰魂|Spirit|スピリット)[^\n]{0,10}?獲得【?(?:真・)?激突|【(?:真・)?激突】を与える/.test(ln)) {
locks.push({ text: "⚔️ 全體激突", cond, isBuff: true });
}
if (/(?:對手|相手|雙方|お互い)[^\n]{0,12}?(?:無法|不能)(?:因效果)?抽牌|ドローできない/.test(ln)) {
locks.push({ text: "🚫 無法抽牌", cond, isBuff: false });
}
if (/(?:對手|相手)[^\n]{0,12}?(?:無法|不能)使用魔法|マジック(?:カード)?を使用できない/.test(ln)) {
locks.push({ text: "🚫 封魔法", cond, isBuff: false });
}
if (/(?:對手|相手)[^\n]{0,12}?(?:無法|不能)發動【?(?:爆發|Burst|バースト)|バーストを発動できない/i.test(ln)) {
locks.push({ text: "🚫 封爆發", cond, isBuff: false });
}
if (/(?:對手|相手)[^\n]{0,12}?召喚時效果(?:無法|不能)發揮|召喚時効果は発揮されない/.test(ln)) {
locks.push({ text: "🚫 召喚時無效", cond, isBuff: false });
}
const armorM = ln.match(/【([^\s】]{0,4}(?:装甲|裝甲))(?:[：:]([^】]+))?】/i);
const isArmorBypassText = /(?:不可被|不能被|不被|無法被)[^。\n]{0,16}【[^\s】]{0,4}(?:装甲|裝甲)|【[^\s】]{0,4}(?:装甲|裝甲)(?:[：:][^】]+)?】[^。\n]{0,16}以外(?:的方式)?防止/.test(ln);
if (armorM && !isArmorBypassText) {
const colors = armorM[2] ? ":" + armorM[2].replace(/[・･/\s]+/g, "") : "";
selfBadges.push({ label: `🛡️${armorM[1].replace("装甲", "裝甲")}${colors}`, cls: "is-armor", cond });
}
if (/【(真・)?激突】/.test(ln)) {
selfBadges.push({ label: "⚔️激突", cls: "is-cond", cond });
}
if (/不受(?:對手|相手)的效果影響|相手の効果を受けない/.test(ln)) {
selfBadges.push({ label: "🛡️完全抗性", cls: "is-armor", cond });
}
if (/不會被(?:對手|相手)?阻擋|ブロックされない/.test(ln)) {
selfBadges.push({ label: "⚡不可阻擋", cls: "is-cond", cond });
}
if (/疲勞狀態(?:也)?可以阻擋|疲労状態でブロック/.test(ln)) {
selfBadges.push({ label: "🛡️疲勞阻擋", cls: "is-armor", cond });
}
if (/攻擊時不會疲勞|アタックしても疲労しない/.test(ln)) {
selfBadges.push({ label: "⚡不疲勞攻", cls: "is-cond", cond });
}
if (/Lv\s*視為最高|最高Lvとして扱う/i.test(ln)) {
maxLvConds.push(cond);
selfBadges.push({ label: "⬆最高Lv", cls: "is-cond", cond });
}
if (!/合[体體]|OC/i.test(ln)) {
const selfBpM = ln.match(/(?:這張|此戰魂|這個Spirit|このスピリット)[^\n]{0,14}?BP\s*\+\s*([\d,]+)/i);
if (selfBpM) {
const amt = parseInt(selfBpM[1].replace(/,/g, ""), 10) || 0;
if (amt > 0) selfBp.push({ amt, cond });
}
}
}
return { auraBp, auraBadges, locks, selfBadges, selfBp, maxLvConds };
}
const mirBlockRx = /【(?:幻境|ミラージュ)[^】]*】[\s\S]*?(?=(?:^|\n)\s*(?:\[?Lv\s*\d|《(?:合[体體]|真・?神託|神託|契約|顕現|煌臨)|【(?:爆裂|バースト|加速|アクセル|界放|転醒|轉醒))|$)/gi;
const setOnlyLineRx = /(?:^|\n)[^\n]*【(?:設置中|セット中)】[\s\S]*?(?=(?:^|\n)\s*(?:\[?Lv\s*\d|《|【(?!設置中|セット中))|$)/gi;
const mirChunks = [];
for (const mm of eff.matchAll(mirBlockRx)) {
mirChunks.push(mm[0].replace(/^【(?:幻境|ミラージュ)[^】]*】/, ""));
}
const mirageEffText = mirChunks.join("\n").trim();
const fieldEffText = eff.replace(mirBlockRx, "\n").replace(setOnlyLineRx, "\n").trim();
const fieldParsed = parseLines(fieldEffText);
const mirageParsed = mirageEffText ? parseLines(mirageEffText) : null;
const parsed = {
familyNorm, isSpirit, isContract,
hasAdventText, hasOcText, hasSealedText,
hasUndead, hasNoExclude, hasAdventSourceRule,
handTags, handDiscount,
fieldParsed, mirageParsed
};
parsedEffectCache.set(key, parsed);
return parsed;
}
/* ---------- 1. 中央階段列與「⚡ 狀態」入口 ---------- */
function ensurePhaseBarMounted() {
const hud = document.getElementById("center-divider-hud-box");
const turnBadge = document.getElementById("turn-counter-badge");
const endBtn = document.getElementById("btn-end-turn-phase");
if (!hud || !turnBadge) return;
let bar = document.getElementById("bs-phase-bar");
if (!bar) {
bar = document.createElement("div");
bar.id = "bs-phase-bar";
bar.className = "bs-phase-bar";
BS_PHASES.forEach(ph => {
const btn = document.createElement("button");
btn.type = "button";
btn.className = "bs-phase-btn";
btn.dataset.phaseKey = ph.key;
btn.textContent = ph.label;
btn.title = `切換至「${ph.label}階段」（雙方即時同步）`;
btn.onclick = e => {
e.stopPropagation();
window.setGamePhase(ph.key);
};
bar.appendChild(btn);
});
turnBadge.insertAdjacentElement("afterend", bar);
}
let buffBtn = document.getElementById("btn-open-temp-buffs");
if (!buffBtn && endBtn) {
buffBtn = document.createElement("button");
buffBtn.id = "btn-open-temp-buffs";
buffBtn.type = "button";
buffBtn.className = "bs-buff-open-btn";
buffBtn.title = "手動賦予單卡或全體期間限定狀態 / BP 增減（雙方即時同步）";
buffBtn.onclick = e => {
e.stopPropagation();
window.openTempBuffModal();
};
endBtn.insertAdjacentElement("beforebegin", buffBtn);
}
let autoBtn = document.getElementById("btn-toggle-autoturn");
if (!autoBtn && endBtn) {
autoBtn = document.createElement("button");
autoBtn.id = "btn-toggle-autoturn";
autoBtn.type = "button";
autoBtn.className = "bs-autoturn-btn";
autoBtn.title = "開啟後：結束回合會自動依序執行 開始 ➔ Core ➔ 抽牌 ➔ 回復 ➔ 主要階段，並於偵測到特別階段效果時詢問是否發動";
autoBtn.onclick = e => {
e.stopPropagation();
window.toggleAutoTurnEnabled();
};
endBtn.insertAdjacentElement("beforebegin", autoBtn);
}
if (autoBtn) {
autoBtn.textContent = autoTurnEnabled ? "🤖 自動回合: ON" : "🤖 自動回合: OFF";
autoBtn.classList.toggle("is-off", !autoTurnEnabled);
}
if (buffBtn) {
const cnt = Array.isArray(gameState.tempBuffs) ? gameState.tempBuffs.length : 0;
const txt = cnt > 0 ? `⚡ 狀態 (${cnt})` : "⚡ 狀態";
if (buffBtn.textContent !== txt) buffBtn.textContent = txt;
}
const cur = gameState.currentPhase || "START";
const isT1 = !!gameState.isFirstTurn && (parseInt(gameState.turnCount, 10) || 1) === 1;
const activePhases = isT1 ? BS_PHASES.filter(p => p.key !== "CORE" && p.key !== "ATTACK") : BS_PHASES;
if (endBtn) {
const idx = activePhases.findIndex(p => p.key === cur);
const nextPh = idx >= 0 && idx < activePhases.length - 1 ? activePhases[idx + 1] : null;
const nextLabel = nextPh ? `${nextPh.label}階段 ➔` : "結束回合";
if (endBtn.textContent !== nextLabel) endBtn.textContent = nextLabel;
endBtn.title = nextPh ? `進入「${nextPh.label}階段」` : "結束回合：回合數 +1 並開始對手回合";
if (!nextPh) {
endBtn.style.background = "rgba(153, 27, 27, 0.72)";
endBtn.style.borderColor = "rgba(248, 113, 113, 0.85)";
endBtn.style.color = "#fecaca";
} else {
endBtn.style.background = "";
endBtn.style.borderColor = "";
endBtn.style.color = "";
}
}
const sig = `${cur}|${isT1 ? 1 : 0}`;
if (bar.dataset.activePhase === sig) return;
bar.dataset.activePhase = sig;
bar.querySelectorAll(".bs-phase-btn").forEach(btn => {
const k = btn.dataset.phaseKey;
const isDisabled = isT1 && (k === "CORE" || k === "ATTACK");
btn.classList.toggle("is-active", k === cur);
btn.style.opacity = isDisabled ? "0.28" : "";
btn.style.textDecoration = isDisabled ? "line-through" : "";
btn.title = isDisabled ? `先攻第一回合沒有 ${k === "CORE" ? "Core" : "攻擊"}階段` : `切換至「${btn.textContent}階段」`;
});
}
window.advanceNextPhaseOrEndTurn = function () {
const cur = gameState.currentPhase || "START";
const isT1 = !!gameState.isFirstTurn && (parseInt(gameState.turnCount, 10) || 1) === 1;
const activePhases = isT1 ? BS_PHASES.filter(p => p.key !== "CORE" && p.key !== "ATTACK") : BS_PHASES;
const idx = activePhases.findIndex(p => p.key === cur);
if (idx >= 0 && idx < activePhases.length - 1) {
window.setGamePhase(activePhases[idx + 1].key);
} else if (typeof window.endTurnPhase === "function") {
window.endTurnPhase();
}
};
/* ---------- 2. 第 5 類：期間限定 Buff 自動過期與手動管理 ---------- */
function pruneExpiredTempBuffs(reason, prevPhase) {
if (!Array.isArray(gameState.tempBuffs) || !gameState.tempBuffs.length) return false;
const before = gameState.tempBuffs.length;
const curTurn = parseInt(gameState.turnCount, 10) || 1;
const activeTurn = gameState.activeTurnPlayer || (curTurn % 2 === 1 ? "p1" : "p2");
gameState.tempBuffs = gameState.tempBuffs.filter(b => {
if (!b) return false;
if (b.scope === "CARD") {
const c = gameState.cards[b.targetCardId];
if (!c || !c.zone?.startsWith("field-")) return false;
}
if (reason === "BATTLE" && (b.duration === "BATTLE" || b.until === "BATTLE")) {
return false;
}
if (reason === "PHASE" && prevPhase === "ATTACK" && gameState.currentPhase !== "ATTACK" && (b.duration === "BATTLE" || b.until === "BATTLE")) {
return false;
}
if (reason === "END_TURN") {
if (b.duration === "BATTLE" || b.duration === "TURN") return false;
if (b.duration === "NEXT_START" && activeTurn === b.createdByOwner && curTurn > (b.createdTurn || 0)) {
return false;
}
}
return true;
});
return gameState.tempBuffs.length !== before;
}
window.pruneExpiredTempBuffs = pruneExpiredTempBuffs;
const PHASE_BANNER_META = {
FIRST_OPEN: { en: "FIRST TURN",   zh: "先攻開場" },
START:      { en: "START STEP",   zh: "開始階段" },
CORE:       { en: "CORE STEP",    zh: "Core 階段" },
DRAW:       { en: "DRAW STEP",    zh: "抽牌階段" },
REFRESH:    { en: "REFRESH STEP", zh: "回復階段" },
MAIN:       { en: "MAIN STEP",    zh: "主要階段" },
ATTACK:     { en: "ATTACK STEP",  zh: "攻擊階段" },
TURN_END:   { en: "TURN END",     zh: "結束回合" }
};
let autoTurnEnabled = true;
try {
const savedAuto = localStorage.getItem("bs_autoturn_enabled");
if (savedAuto === "0") autoTurnEnabled = false;
} catch (e) {}
let autoTurnRunId = 0;
window.toggleAutoTurnEnabled = function () {
autoTurnEnabled = !autoTurnEnabled;
try { localStorage.setItem("bs_autoturn_enabled", autoTurnEnabled ? "1" : "0"); } catch (e) {}
ensurePhaseBarMounted();
};
let phaseBannerWrapEl = null;
let phaseBannerCloseTimer = null;
let phaseBannerAnims = [];
let phaseBannerClosing = false;
let activeBannerWaiters = new Set();
let pendingEndTurnAutoTimer = null;
let pendingEndTurnAutoFn = null;
window.__lastSeenPhaseBannerId = "";
window.playPhaseBannerCutIn = playPhaseBannerCutIn;

function bannerWait(ms) {
return new Promise(resolve => {
let done = false;
const finish = () => {
if (done) return;
done = true;
clearTimeout(tid);
activeBannerWaiters.delete(finish);
resolve();
};
const tid = setTimeout(finish, ms);
activeBannerWaiters.add(finish);
});
}

function flushBannerWaiters() {
const list = [...activeBannerWaiters];
activeBannerWaiters.clear();
list.forEach(fn => { try { fn(); } catch (e) {} });
if (pendingEndTurnAutoTimer) {
clearTimeout(pendingEndTurnAutoTimer);
pendingEndTurnAutoTimer = null;
const fn = pendingEndTurnAutoFn;
pendingEndTurnAutoFn = null;
if (typeof fn === "function") setTimeout(fn, 95);
}
}

function accelerateCurrentPhaseBanner() {
if (!phaseBannerWrapEl || !phaseBannerWrapEl.isConnected) {
if (activeBannerWaiters.size > 0 || pendingEndTurnAutoTimer) flushBannerWaiters();
return false;
}
phaseBannerAnims.forEach(a => {
try { a.playbackRate = 6; } catch (e) { try { a.finish(); } catch (_) {} }
});
if (phaseBannerCloseTimer) {
clearTimeout(phaseBannerCloseTimer);
phaseBannerCloseTimer = null;
}
if (!phaseBannerClosing) {
phaseBannerClosing = true;
const wrap = phaseBannerWrapEl;
const banner = wrap.querySelector(".bs-phase-cutin-banner");
if (banner) {
const fastClose = banner.animate([
{ transform: "scaleY(1)", opacity: 1 },
{ transform: "scaleY(0)", opacity: 0 }
], { duration: 85, easing: "cubic-bezier(0.55, 0, 0.85, 0.45)", fill: "forwards" });
fastClose.onfinish = () => {
if (wrap.isConnected) wrap.remove();
if (phaseBannerWrapEl === wrap) {
phaseBannerWrapEl = null;
phaseBannerClosing = false;
phaseBannerAnims = [];
}
};
} else {
wrap.remove();
phaseBannerWrapEl = null;
phaseBannerClosing = false;
phaseBannerAnims = [];
}
}
flushBannerWaiters();
return true;
}
window.accelerateCurrentPhaseBanner = accelerateCurrentPhaseBanner;

document.addEventListener("pointerdown", () => {
if ((phaseBannerWrapEl && phaseBannerWrapEl.isConnected) || activeBannerWaiters.size > 0 || pendingEndTurnAutoTimer) {
accelerateCurrentPhaseBanner();
}
}, true);

function playPhaseBannerCutIn(phaseKey, ownerLabel = "", broadcast = false) {
if (window.__bsSandboxSilent) return;
const meta = PHASE_BANNER_META[phaseKey];
if (!meta) return;
if (broadcast) {
const bid = "pb_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
gameState.lastPhaseBanner = { id: bid, phaseKey, ownerLabel, timestamp: Date.now() };
window.__lastSeenPhaseBannerId = bid;
}
if (phaseBannerCloseTimer) {
clearTimeout(phaseBannerCloseTimer);
phaseBannerCloseTimer = null;
}
phaseBannerClosing = false;
phaseBannerAnims = [];
document.querySelectorAll(".bs-phase-cutin-wrap").forEach(el => el.remove());
const wrap = document.createElement("div");
wrap.className = "bs-phase-cutin-wrap";
const banner = document.createElement("div");
banner.className = "bs-phase-cutin-banner"
+ (phaseKey === "ATTACK" ? " is-attack-banner" : "")
+ ((phaseKey === "TURN_END" || phaseKey === "END") ? " is-end-banner" : "");
const inner = document.createElement("div");
inner.className = "bs-phase-cutin-inner";
inner.innerHTML =
`<div class="bs-phase-cutin-en">${meta.en}</div>` +
`<div class="bs-phase-cutin-zh">${meta.zh}</div>` +
(ownerLabel ? `<div class="bs-phase-cutin-sub">${ownerLabel}</div>` : "");
const sheen = document.createElement("div");
sheen.className = "bs-phase-cutin-sheen";
banner.appendChild(inner);
banner.appendChild(sheen);
wrap.appendChild(banner);
document.body.appendChild(wrap);
phaseBannerWrapEl = wrap;
const a1 = banner.animate([
{ transform: "scaleY(0)", opacity: 0.2 },
{ transform: "scaleY(1.04)", opacity: 1, offset: 0.78 },
{ transform: "scaleY(1)", opacity: 1 }
], { duration: 190, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "forwards" });
const a2 = inner.animate([
{ transform: "scale(0.9)", opacity: 0 },
{ transform: "scale(1)", opacity: 1 }
], { duration: 200, delay: 25, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "both" });
const a3 = sheen.animate([
{ transform: "translateX(-145%) skewX(-22deg)", opacity: 0 },
{ transform: "translateX(-35%) skewX(-22deg)", opacity: 0.95, offset: 0.16 },
{ transform: "translateX(275%) skewX(-22deg)", opacity: 0.95, offset: 0.84 },
{ transform: "translateX(350%) skewX(-22deg)", opacity: 0 }
], { duration: 640, delay: 200, easing: "cubic-bezier(0.32, 0.08, 0.24, 1)", fill: "both" });
phaseBannerAnims = [a1, a2, a3];
phaseBannerCloseTimer = setTimeout(() => {
phaseBannerCloseTimer = null;
if (!wrap.isConnected || phaseBannerClosing) return;
phaseBannerClosing = true;
const closeAnim = banner.animate([
{ transform: "scaleY(1)", opacity: 1 },
{ transform: "scaleY(0)", opacity: 0 }
], { duration: 200, easing: "cubic-bezier(0.55, 0, 0.85, 0.45)", fill: "forwards" });
phaseBannerAnims.push(closeAnim);
closeAnim.onfinish = () => {
if (wrap.isConnected) wrap.remove();
if (phaseBannerWrapEl === wrap) {
phaseBannerWrapEl = null;
phaseBannerClosing = false;
phaseBannerAnims = [];
}
};
}, 900);
}
function detectPhaseSpecialActions(owner, phaseKey) {
const results = [];
const phaseRegexMap = {
START:   /『[^』]*(?:自己|我方)的?(?:開始|スタート)(?:階段|ステップ)』/,
CORE:    /『[^』]*(?:自己|我方)的?(?:Core|コア)(?:階段|ステップ)』/i,
DRAW:    /『[^』]*(?:自己|我方)的?(?:抽牌|ドロー)(?:階段|ステップ)』/,
REFRESH: /『[^』]*(?:自己|我方)的?(?:回復|リフレッシュ)(?:階段|ステップ)』/
};
const rx = phaseRegexMap[phaseKey];
if (!rx) return results;
for (const c of Object.values(gameState.cards)) {
if (c.owner !== owner || c.isFaceDown || c.adventHostId) continue;
const z = c.zone || "";
const isBurstMirage = z === `zone-burst-${owner}`;
if (!isBurstMirage && z !== `field-${owner}` && z !== `zone-god-${owner}`) continue;
const cat = lookupCatalog(c);
if (!cat?.effect) continue;
const rawEff = normText(cat.effect);
const mirBlkRx = /【(?:幻境|ミラージュ)[^】]*】[\s\S]*?(?=(?:^|\n)\s*(?:\[?Lv\s*\d|《(?:合[体體]|真・?神託|神託|契約|顕現|煌臨)|【(?:爆裂|バースト|加速|アクセル|界放|転醒|轉醒))|$)/gi;
const setBlkRx = /(?:^|\n)[^\n]*【(?:設置中|セット中)】[\s\S]*?(?=(?:^|\n)\s*(?:\[?Lv\s*\d|《|【(?!設置中|セット中))|$)/gi;
let eff = "";
if (isBurstMirage) {
const mParts = [];
for (const mm of rawEff.matchAll(mirBlkRx)) mParts.push(mm[0].replace(/^【(?:幻境|ミラージュ)[^】]*】/, ""));
eff = mParts.join("\n").trim();
if (!eff) continue;
} else {
eff = rawEff.replace(mirBlkRx, "\n").replace(setBlkRx, "\n").trim();
if (!eff) continue;
}
const lines = eff.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
const curLv = getCardCurrentLv(c, cat);
let activeMinLv = 0;
let matchingBlock = null;
for (let i = 0; i < lines.length; i++) {
const ln = lines[i];
const lvM = ln.match(/^(?:(?:【[^】]*】|《[^》]*》)\s*)*(?:\[[^\]]*?)?Lv\s*(\d+)/i);
if (lvM) activeMinLv = parseInt(lvM[1], 10) || 0;
if (rx.test(ln)) {
if (activeMinLv && curLv < activeMinLv) {
matchingBlock = null;
} else {
matchingBlock = [ln];
}
continue;
}
if (matchingBlock) {
if (/^(?:Lv\s*\d|\[(?:Lv\s*\d|魂狀態|契約煌臨元|煌臨元|主要|Flash)|《|【(?:幻境|ミラージュ|爆裂|加速|合體中|OC中|煌臨中))/i.test(ln)) {
break;
}
matchingBlock.push(ln);
if (matchingBlock.length >= 5) break;
}
}
const astDrawModEarly = (phaseKey === "DRAW" && window.BSRuleCompiler?.getEffectsForCard)
  ? window.BSRuleCompiler.getEffectsForCard(c).find(e => e.kind === "CONTINUOUS" && e.modifier?.extraDrawDiscardOne && (!e.minLv || curLv >= Number(e.minLv)))
  : null;
if (!matchingBlock && !astDrawModEarly) continue;
if (phaseKey === "DRAW" && z === `field-${owner}` && /nexus|ネクサス/i.test(cat.type || "") && window.BSComputedState?.getPlayerRestriction?.(owner, "suppressEnemyDrawNexus")) continue;
const snippet = matchingBlock ? matchingBlock.join("\n") : "";
const noStack = /不能重複|不可重複|重複不可/.test(snippet);
if (noStack && results.some(r => r.cardName === (cat.name || c.catalogNumber || c.id))) continue;
const drawReplaceM = snippet.match(/(?:變更為|改為|代わりに)[^。\n]{0,20}?抽\s*(\d+)\s*[張枚]/);
const extraDrawM = snippet.match(/(?:抽牌(?:的)?(?:數量|張數|枚數|數)|ドロー(?:枚数)?|抽牌)\s*(?:須|可以|會)?\s*\+\s*(\d+)\s*[張枚]?/)
  || snippet.match(/(?:多抽|額外抽|追加抽)\s*(\d+)\s*[張枚]/);
const discardAfterM = snippet.match(/抽牌後[^。\n]{0,28}?(?:捨棄|破棄)(?:自己(?:的)?)?\s*(\d+)\s*[張枚]手牌/)
  || snippet.match(/抽牌後[^。\n]{0,28}?將(?:自己(?:的)?)?\s*(\d+)\s*[張枚]手牌(?:捨棄|破棄|放置[到在]?廢棄區)/)
  || snippet.match(/(?:捨棄|破棄)(?:自己(?:的)?)?\s*(\d+)\s*[張枚]手牌/);
const reduceDiscM = snippet.match(/計數值在\s*(\d+)\s*點?(?:或以上|以上)時[^。\n]{0,30}?(?:捨棄|破棄)[^。\n]{0,16}?-\s*(\d+)\s*[張枚]/);
const ownCnt = Number(gameState[`${owner}_count`]) || 0;
let extraDraw = extraDrawM ? (parseInt(extraDrawM[1], 10) || 0) : 0;
let discardAfterDraw = discardAfterM ? (parseInt(discardAfterM[1], 10) || 0) : 0;
if (phaseKey === "DRAW" && extraDraw === 0 && window.BSRuleCompiler?.getEffectsForCard) {
const astDrawMod = window.BSRuleCompiler.getEffectsForCard(c).find(e => e.kind === "CONTINUOUS" && e.modifier?.extraDrawDiscardOne);
if (astDrawMod) {
extraDraw = 1;
discardAfterDraw = (astDrawMod.modifier.noDiscardAtCount != null && ownCnt >= Number(astDrawMod.modifier.noDiscardAtCount)) ? 0 : 1;
}
}
const discardReduced = Boolean(reduceDiscM && ownCnt >= (parseInt(reduceDiscM[1], 10) || 999));
if (discardReduced) {
discardAfterDraw = Math.max(0, discardAfterDraw - (parseInt(reduceDiscM[2], 10) || 0));
}
results.push({
cardId: c.id,
cardName: cat.name || c.catalogNumber || c.id,
snippet,
noStack,
replaceWithDraw: drawReplaceM ? (parseInt(drawReplaceM[1], 10) || 1) : 0,
extraDraw,
discardAfterDraw,
discardReduced
});
}
return results;
}
window.detectPhaseSpecialActions = detectPhaseSpecialActions;
function promptPhaseSpecialModal(phaseKey, owner, actions, defaultActionLabel, extraButtons = []) {
return new Promise(resolve => {
const modal = document.getElementById("bs-phase-action-modal");
const titleEl = document.getElementById("bs-phase-action-title");
const tagEl = document.getElementById("bs-phase-action-step-tag");
const descEl = document.getElementById("bs-phase-action-desc");
const btnsEl = document.getElementById("bs-phase-action-buttons");
if (!modal || !btnsEl || !descEl) return resolve({ type: "default" });
const meta = PHASE_BANNER_META[phaseKey] || { en: phaseKey, zh: phaseKey };
if (titleEl) titleEl.textContent = `⚡ ${owner.toUpperCase()} ${meta.zh}特別效果（點擊選項發動）`;
if (tagEl) tagEl.textContent = meta.en;

const finishModal = (res) => {
modal.classList.add("hidden");
descEl.innerHTML = "";
btnsEl.innerHTML = "";
resolve(res);
};

descEl.innerHTML = "";
const drawAdjustActs = actions.filter(a => a.extraDraw > 0);
if (phaseKey === "DRAW" && drawAdjustActs.length >= 2) {
const sumExtra = drawAdjustActs.reduce((acc, a) => acc + a.extraDraw, 0);
const sumDisc = drawAdjustActs.reduce((acc, a) => acc + a.discardAfterDraw, 0);
const allRow = document.createElement("div");
allRow.className = "bs-phase-glass-row";
allRow.innerHTML = `<div class="bs5-tag">🔥 同時發動全部 ${drawAdjustActs.length} 張抽牌加成（${drawAdjustActs.map(x => x.cardName).join(" ＋ ")}）</div>`
+ `<div class="bs5-desc">基本抽 1 張 ＋ 額外抽 ${sumExtra} 張 ＝ 共抽 ${1 + sumExtra} 張${sumDisc > 0 ? `，抽牌後選擇捨棄 ${sumDisc} 張手牌` : "（免捨棄手牌）"}</div>`
+ `<div class="bs-phase-glass-cta">🃏 點擊一次發動：抽 ${1 + sumExtra} 張${sumDisc > 0 ? ` ➔ 棄 ${sumDisc} 張` : ""}</div>`;
allRow.onclick = () => finishModal({
type: "drawAdjust",
extraDraw: sumExtra,
discardCount: sumDisc,
cardIds: drawAdjustActs.map(x => x.cardId),
cardName: drawAdjustActs.map(x => x.cardName).join(" / ")
});
descEl.appendChild(allRow);
}

actions.forEach(a => {
const row = document.createElement("div");
row.className = "bs-phase-glass-row";
const ctaText = a.replaceWithDraw
? `🃏 點擊發動：改為抽 ${a.replaceWithDraw} 張卡`
: a.extraDraw > 0
? `🃏 點擊發動：共抽 ${1 + a.extraDraw} 張牌${a.discardAfterDraw > 0 ? ` ➔ 捨棄 ${a.discardAfterDraw} 張手牌` : (a.discardReduced ? "（Count 5+ 免捨棄）" : "")}`
: `⚡ 點擊發動「${a.cardName}」效果並繼續`;
row.innerHTML = `<div class="bs5-tag">✨ ${a.cardName}</div>`
+ `<div class="bs5-desc">${a.snippet}</div>`
+ `<div class="bs-phase-glass-cta">${ctaText}</div>`;
row.onclick = () => {
if (a.replaceWithDraw) {
finishModal({ type: "replaceDraw", action: a });
} else if (a.extraDraw > 0) {
finishModal({
type: "drawAdjust",
action: a,
extraDraw: a.extraDraw,
discardCount: a.discardAfterDraw,
cardIds: [a.cardId],
cardName: a.cardName
});
} else {
finishModal({ type: "triggerOnly", action: a });
}
};
descEl.appendChild(row);
});

btnsEl.innerHTML = "";
const defBtn = document.createElement("button");
defBtn.type = "button";
defBtn.className = "bs-phase-glass-btn";
defBtn.textContent = defaultActionLabel || `▶ 略過並執行正常${meta.zh}`;
defBtn.onclick = () => finishModal({ type: "default" });
btnsEl.appendChild(defBtn);

(extraButtons || []).forEach(eb => {
const b = document.createElement("button");
b.type = "button";
b.className = "bs-phase-glass-btn" + (eb.gold ? " gold" : "");
b.textContent = eb.label;
b.onclick = () => finishModal({ type: eb.type || "cancel" });
btnsEl.appendChild(b);
});

modal.classList.remove("hidden");
});
}
function performRefreshStepOnly(owner) {
const trashCores = parseInt(gameState[`${owner}_trash_core`], 10) || 0;
const soulInTrash = gameState.soulCoreLocation?.[owner] === "trash";
if (trashCores > 0 || soulInTrash) {
gameState[`${owner}_trash_core`] = 0;
if (trashCores > 0) {
gameState[`${owner}_reserve`] = (parseInt(gameState[`${owner}_reserve`], 10) || 0) + trashCores;
triggerCounterKeyFlash(`${owner}_trash_core`, -trashCores);
triggerCounterKeyFlash(`${owner}_reserve`, trashCores);
}
if (soulInTrash) {
gameState.soulCoreLocation[owner] = "reserve";
if (trashCores === 0) {
triggerCounterKeyFlash(`${owner}_trash_core`, -1);
triggerCounterKeyFlash(`${owner}_reserve`, 1);
}
}
const totalRec = trashCores + (soulInTrash ? 1 : 0);
playCoreTransferAnimation(`trash-core-box-${owner}`, `reserve-box-${owner}`, `⟳ 回復階段 (+${totalRec} RESERVE)`, "refresh", totalRec);
}
const fz = `field-${owner}`, gz = `zone-god-${owner}`;
Object.values(gameState.cards).forEach(c => {
if (c.zone === fz || c.zone === gz) {
const deg = ((Number(c.rotation || 0) % 360) + 360) % 360;
if (deg !== 0 || c.battleState) {
c.battleState = "";
c.rotation = deg >= 180 ? 90 : 0;
const el = document.getElementById(c.id);
if (el) {
applyCardVisualState(c, el);
triggerElementColorFlash(el, "green");
}
}
}
});
updateAllUI();
updateRoomState();
}
async function runAutoTurnSequence(owner, skipCore = false) {
const myRun = ++autoTurnRunId;
const sleep = ms => bannerWait(ms);
const ownerTag = skipCore ? `${owner.toUpperCase()} 先攻第一回合（無 Core／攻擊階段）` : `${owner.toUpperCase()} 回合`;
const setStep = async (phaseKey, bannerKey = phaseKey) => {
if (myRun !== autoTurnRunId) return false;
gameState.currentPhase = phaseKey;
ensurePhaseBarMounted();
playPhaseBannerCutIn(bannerKey, ownerTag, true);
updateAllUI();
updateRoomState();
await sleep(980);
return myRun === autoTurnRunId;
};
if (skipCore) {
if (!await setStep("DRAW", "FIRST_OPEN")) return;
const startActs = detectPhaseSpecialActions(owner, "START");
if (startActs.length) {
const choice = await promptPhaseSpecialModal("START", owner, startActs, "▶ 進入抽牌階段");
if (myRun !== autoTurnRunId) return;
if (choice.type === "triggerOnly" && choice.action?.cardId && typeof announceCardFlash === "function") {
announceCardFlash(choice.action.cardId, ["#facc15"]);
}
}
} else {
if (!await setStep("START")) return;
const startActs = detectPhaseSpecialActions(owner, "START");
if (startActs.length) {
const choice = await promptPhaseSpecialModal("START", owner, startActs, "▶ 進入 Core 階段");
if (myRun !== autoTurnRunId) return;
if (choice.type === "triggerOnly" && choice.action?.cardId && typeof announceCardFlash === "function") {
announceCardFlash(choice.action.cardId, ["#facc15"]);
}
}
if (!await setStep("CORE")) return;
const coreActs = detectPhaseSpecialActions(owner, "CORE");
let coreReplaced = false;
if (coreActs.length) {
const choice = await promptPhaseSpecialModal("CORE", owner, coreActs, "💎 正常執行：預備區 Core +1");
if (myRun !== autoTurnRunId) return;
if (choice.type === "replaceDraw" && choice.action) {
coreReplaced = true;
if (typeof announceCardFlash === "function") announceCardFlash(choice.action.cardId, ["#38bdf8"]);
const nDraw = choice.action.replaceWithDraw || 1;
for (let i = 0; i < nDraw; i++) {
const dk = gameState[`${owner}Deck`];
if (dk && dk.length > 0) moveCardToZone(dk[0], `hand-${owner}`);
}
await sleep(260);
} else if (choice.type === "triggerOnly" && choice.action?.cardId && typeof announceCardFlash === "function") {
announceCardFlash(choice.action.cardId, ["#38bdf8"]);
}
}
if (!coreReplaced) {
updateCounter(`${owner}_reserve`, 1);
await sleep(240);
}
}
if (!await setStep("DRAW")) return;
const drawActs = detectPhaseSpecialActions(owner, "DRAW");
let totalDrawCount = 1;
let discardAfterDrawCount = 0;
let drawSourceLabel = "";
let drawSourceCardId = null;
if (drawActs.length) {
const choice = await promptPhaseSpecialModal("DRAW", owner, drawActs, "🃏 正常執行：抽 1 張牌");
if (myRun !== autoTurnRunId) return;
if (choice.type === "drawAdjust") {
totalDrawCount = 1 + (Number(choice.extraDraw) || 0);
discardAfterDrawCount = Number(choice.discardCount) || 0;
drawSourceLabel = choice.cardName || "抽牌階段效果";
drawSourceCardId = choice.cardIds?.[0] || choice.action?.cardId || null;
(choice.cardIds || []).forEach(cid => {
if (cid && typeof announceCardFlash === "function") announceCardFlash(cid, ["#ef4444", "#fde047"]);
});
} else if (choice.type === "triggerOnly" && choice.action?.cardId && typeof announceCardFlash === "function") {
announceCardFlash(choice.action.cardId, ["#34d399"]);
}
}
for (let di = 0; di < totalDrawCount; di++) {
const deckArr = gameState[`${owner}Deck`];
if (!deckArr || deckArr.length === 0) break;
moveCardToZone(deckArr[0], `hand-${owner}`);
await sleep(di < totalDrawCount - 1 ? 220 : 280);
if (myRun !== autoTurnRunId) return;
}
if (discardAfterDrawCount > 0 && typeof window.executeAstNode === "function") {
const handCards = Object.values(gameState.cards).filter(c => c.owner === owner && c.zone === `hand-${owner}`);
if (handCards.length > 0) {
const actualDisc = Math.min(discardAfterDrawCount, handCards.length);
await window.executeAstNode({
op: "MOVE_CARDS",
query: { owner: "self", zones: ["hand"], count: actualDisc, exactRequired: true },
to: { owner: "self", zone: "trash" },
optional: false,
text: `「${drawSourceLabel}」抽牌階段效果：請選擇 ${actualDisc} 張手牌捨棄至廢棄區`
}, { owner, sourceCard: drawSourceCardId ? gameState.cards[drawSourceCardId] : null, payload: {}, vars: {}, eventResult: {} });
if (myRun !== autoTurnRunId) return;
await sleep(220);
}
}
if (!await setStep("REFRESH")) return;
const refActs = detectPhaseSpecialActions(owner, "REFRESH");
if (refActs.length) {
const choice = await promptPhaseSpecialModal("REFRESH", owner, refActs, "⟳ 正常執行：回收 Core 並回復全部卡牌");
if (myRun !== autoTurnRunId) return;
if (choice.type === "triggerOnly" && choice.action?.cardId && typeof announceCardFlash === "function") {
announceCardFlash(choice.action.cardId, ["#34d399"]);
}
}
performRefreshStepOnly(owner);
await sleep(260);
await setStep("MAIN");
}
window.runAutoTurnSequence = runAutoTurnSequence;
window.triggerManualDrawPhaseSpecial = async function (owner) {
if (window.isFullManualMode && window.isFullManualMode()) return;
const drawActs = detectPhaseSpecialActions(owner, "DRAW");
if (!drawActs.length) return;
const choice = await promptPhaseSpecialModal("DRAW", owner, drawActs, "🃏 正常執行：抽 1 張牌", [{ label: "✕ 僅切換階段（略過）", type: "cancel" }]);
if (choice.type === "cancel") return;
let totalDraw = 1, discCount = 0, srcLabel = "", srcId = null;
if (choice.type === "drawAdjust") {
totalDraw = 1 + (Number(choice.extraDraw) || 0);
discCount = Number(choice.discardCount) || 0;
srcLabel = choice.cardName || "抽牌階段效果";
srcId = choice.cardIds?.[0] || choice.action?.cardId || null;
(choice.cardIds || []).forEach(cid => {
if (cid && typeof announceCardFlash === "function") announceCardFlash(cid, ["#ef4444", "#fde047"]);
});
} else if (choice.type === "triggerOnly" && choice.action?.cardId && typeof announceCardFlash === "function") {
announceCardFlash(choice.action.cardId, ["#34d399"]);
}
for (let i = 0; i < totalDraw; i++) {
const dk = gameState[`${owner}Deck`];
if (!dk || !dk.length) break;
moveCardToZone(dk[0], `hand-${owner}`);
await new Promise(r => setTimeout(r, 220));
}
if (discCount > 0 && typeof window.executeAstNode === "function") {
const handCards = Object.values(gameState.cards).filter(c => c.owner === owner && c.zone === `hand-${owner}`);
if (handCards.length > 0) {
const actualDisc = Math.min(discCount, handCards.length);
await window.executeAstNode({
op: "MOVE_CARDS",
query: { owner: "self", zones: ["hand"], count: actualDisc, exactRequired: true },
to: { owner: "self", zone: "trash" },
optional: false,
text: `「${srcLabel}」抽牌階段效果：請選擇 ${actualDisc} 張手牌捨棄至廢棄區`
}, { owner, sourceCard: srcId ? gameState.cards[srcId] : null, payload: {}, vars: {}, eventResult: {} });
}
}
};
window.startFirstTurnOpening = function (owner) {
gameState.activeTurnPlayer = owner || "p1";
gameState.turnCount = 1;
gameState.isFirstTurn = true;
if (autoTurnEnabled && !(window.isFullManualMode && window.isFullManualMode())) {
runAutoTurnSequence(gameState.activeTurnPlayer, true);
} else {
gameState.currentPhase = "DRAW";
ensurePhaseBarMounted();
playPhaseBannerCutIn("FIRST_OPEN", `${gameState.activeTurnPlayer.toUpperCase()} 先攻第一回合（無 Core／攻擊階段）`, true);
updateAllUI();
updateRoomState();
}
};
window.setGamePhase = function (phaseKey) {
if (!BS_PHASES.some(p => p.key === phaseKey)) return;
const isT1 = !(window.isFullManualMode && window.isFullManualMode()) && !!gameState.isFirstTurn && (parseInt(gameState.turnCount, 10) || 1) === 1;
if (isT1 && (phaseKey === "CORE" || phaseKey === "ATTACK")) {
if (typeof showNotice === "function") showNotice(`先攻第一回合沒有「${phaseKey === "CORE" ? "Core" : "攻擊"}階段」，請於主要階段後點擊「結束回合」。`);
return;
}
autoTurnRunId++;
const prev = gameState.currentPhase || "START";
gameState.currentPhase = phaseKey;
if (prev === "ATTACK" && phaseKey !== "ATTACK") {
gameState.activeBattle = null;
for (const c of Object.values(gameState.cards)) {
if (c.battleState) c.battleState = "";
}
}
pruneExpiredTempBuffs("PHASE", prev);
ensurePhaseBarMounted();
if (prev !== phaseKey) {
const activeOwner = (gameState.activeTurnPlayer || "p1").toUpperCase();
playPhaseBannerCutIn(phaseKey, `${activeOwner} 回合`, true);
}
if (typeof updateAllUI === "function") updateAllUI();
if (typeof updateRoomState === "function") updateRoomState();
};
if (typeof window.endTurnPhase === "function") {
const origEndTurn = window.endTurnPhase;
window.endTurnPhase = function (...args) {
autoTurnRunId++;
const prevPhase = gameState.currentPhase || "START";
const endingOwner = gameState.activeTurnPlayer || "p1";
const nextOwner = endingOwner === "p1" ? "p2" : "p1";
gameState.currentPhase = "START";
gameState.isFirstTurn = false;
gameState.activeTurnPlayer = nextOwner;
gameState.activeBattle = null;
for (const c of Object.values(gameState.cards)) {
if (c.battleState) c.battleState = "";
}
pruneExpiredTempBuffs("END_TURN", prevPhase);
playPhaseBannerCutIn("TURN_END", `${endingOwner.toUpperCase()} 回合結束`, true);
const res = origEndTurn.apply(this, args);
ensurePhaseBarMounted();
if (autoTurnEnabled && !window.__bsSandboxSilent && !(window.isFullManualMode && window.isFullManualMode())) {
if (pendingEndTurnAutoTimer) clearTimeout(pendingEndTurnAutoTimer);
pendingEndTurnAutoFn = () => runAutoTurnSequence(nextOwner);
pendingEndTurnAutoTimer = setTimeout(() => {
pendingEndTurnAutoTimer = null;
const fn = pendingEndTurnAutoFn;
pendingEndTurnAutoFn = null;
if (typeof fn === "function") fn();
}, 1050);
}
return res;
};
}
BSHookRegistry.register("reset:before", () => {
autoTurnRunId++;
if (pendingEndTurnAutoTimer) {
clearTimeout(pendingEndTurnAutoTimer);
pendingEndTurnAutoTimer = null;
}
pendingEndTurnAutoFn = null;
document.getElementById("bs-phase-action-modal")?.classList.add("hidden");
}, { id: "autoTurn:beforeReset", priority: 50 });
function populateTempBuffTargetSelect(preselectCardId) {
const sel = document.getElementById("bs-buff-target-select");
if (!sel) return;
sel.innerHTML = "";
const grpGlobal = document.createElement("optgroup");
grpGlobal.label = "全體戰魂（全局光環）";
[
{ val: "PLAYER_ALL:p1", label: "P1 我方全體戰魂" },
{ val: "PLAYER_ALL:p2", label: "P2 全體戰魂" }
].forEach(opt => {
const o = document.createElement("option");
o.value = opt.val;
o.textContent = opt.label;
grpGlobal.appendChild(o);
});
sel.appendChild(grpGlobal);
const fieldCards = Object.values(gameState.cards).filter(
c => c.zone?.startsWith("field-") && !c.braveHostId && !c.adventHostId && !c.isFaceDown
);
if (fieldCards.length) {
const grpCards = document.createElement("optgroup");
grpCards.label = "單張場上卡牌";
fieldCards.forEach(c => {
const cat = lookupCatalog(c);
const o = document.createElement("option");
o.value = "CARD:" + c.id;
o.textContent = `[${c.owner.toUpperCase()}] ${cat?.name || c.catalogNumber || c.id}`;
grpCards.appendChild(o);
});
sel.appendChild(grpCards);
}
if (preselectCardId && gameState.cards[preselectCardId]?.zone?.startsWith("field-")) {
sel.value = "CARD:" + preselectCardId;
} else if (gameState.viewMode === "P2") {
sel.value = "PLAYER_ALL:p2";
} else {
sel.value = "PLAYER_ALL:p1";
}
}
function renderActiveTempBuffsList() {
const list = document.getElementById("bs-buff-active-list");
if (!list) return;
const buffs = Array.isArray(gameState.tempBuffs) ? gameState.tempBuffs : [];
if (!buffs.length) {
list.innerHTML = '<div class="text-center text-stone-500 text-xs py-3">目前沒有期間限定狀態。</div>';
return;
}
list.innerHTML = "";
buffs.forEach(b => {
const row = document.createElement("div");
row.className = "bs-buff-active-item";
let targetTxt = b.scope === "PLAYER_ALL" ? `${b.targetPlayer.toUpperCase()} 全體` : b.targetCardId;
if (b.scope === "CARD") {
const c = gameState.cards[b.targetCardId];
targetTxt = c ? `[${c.owner.toUpperCase()}] ${lookupCatalog(c)?.name || c.catalogNumber || c.id}` : "(已離場)";
}
const left = document.createElement("div");
left.className = "min-w-0 flex-1";
left.innerHTML = `<div class="font-bold text-[#fef08a] truncate">${escapeHtmlSimple(b.label)} <span class="text-[10px] text-stone-400">(${DURATION_LABEL[b.duration] || b.duration})</span></div><div class="text-[10px] text-stone-400 truncate">目標：${escapeHtmlSimple(targetTxt)}</div>`;
const del = document.createElement("button");
del.type = "button";
del.className = "text-rose-300 hover:text-white border border-rose-500/50 px-2 py-0.5 rounded-sm text-xs font-bold cursor-pointer";
del.textContent = "✕";
del.onclick = () => window.removeTempBuff(b.id);
row.append(left, del);
list.appendChild(row);
});
}
window.openTempBuffModal = function (preselectCardId = null) {
hideCardPreview();
populateTempBuffTargetSelect(preselectCardId);
renderActiveTempBuffsList();
document.getElementById("bs-temp-buff-modal")?.classList.remove("hidden");
};
window.closeTempBuffModal = function () {
document.getElementById("bs-temp-buff-modal")?.classList.add("hidden");
};
function pushTempBuff(label, bpDelta, maxLv) {
const targetVal = document.getElementById("bs-buff-target-select")?.value || "PLAYER_ALL:p1";
const duration = document.getElementById("bs-buff-duration-select")?.value || "TURN";
const [scope, targetKey] = targetVal.split(":");
const targetPlayer = scope === "CARD" ? (gameState.cards[targetKey]?.owner || "p1") : targetKey;
const creator = gameState.viewMode === "P2" ? "p2" : "p1";
gameState.tempBuffs = Array.isArray(gameState.tempBuffs) ? gameState.tempBuffs : [];
gameState.tempBuffs.push({
id: "buff_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6),
scope: scope === "CARD" ? "CARD" : "PLAYER_ALL",
targetCardId: scope === "CARD" ? targetKey : null,
targetPlayer,
label: String(label || "").trim().slice(0, 24) || (bpDelta ? `BP${bpDelta > 0 ? "+" : ""}${bpDelta}` : "狀態"),
bpDelta: Number(bpDelta) || 0,
maxLv: !!maxLv,
duration,
createdTurn: parseInt(gameState.turnCount, 10) || 1,
createdByOwner: creator
});
renderActiveTempBuffsList();
if (typeof updateAllUI === "function") updateAllUI();
if (typeof updateRoomState === "function") updateRoomState();
}
window.applyQuickTempBuff = function (label, bpDelta, maxLv) {
pushTempBuff(label, bpDelta, maxLv);
};
window.applyCustomTempBuff = function () {
const bpEl = document.getElementById("bs-buff-custom-bp");
const lblEl = document.getElementById("bs-buff-custom-label");
const bp = parseInt(bpEl?.value || "0", 10) || 0;
const lbl = (lblEl?.value || "").trim();
if (!bp && !lbl) return;
const finalLabel = lbl || `BP${bp > 0 ? "+" : ""}${bp}`;
pushTempBuff(finalLabel, bp, false);
if (bpEl) bpEl.value = "";
if (lblEl) lblEl.value = "";
};
window.removeTempBuff = function (buffId) {
if (!Array.isArray(gameState.tempBuffs)) return;
gameState.tempBuffs = gameState.tempBuffs.filter(b => b.id !== buffId);
renderActiveTempBuffsList();
if (typeof updateAllUI === "function") updateAllUI();
if (typeof updateRoomState === "function") updateRoomState();
};
window.clearAllTempBuffs = function () {
gameState.tempBuffs = [];
renderActiveTempBuffsList();
if (typeof updateAllUI === "function") updateAllUI();
if (typeof updateRoomState === "function") updateRoomState();
};
const buffModalEl = document.getElementById("bs-temp-buff-modal");
if (buffModalEl) {
buffModalEl.addEventListener("pointerdown", e => {
if (e.target === buffModalEl) {
e.stopPropagation();
window.closeTempBuffModal();
}
});
}
const previewRow = document.getElementById("preview-action-row");
let previewBuffBtn = document.getElementById("preview-temp-buff-btn");
if (previewRow && !previewBuffBtn) {
previewBuffBtn = document.createElement("button");
previewBuffBtn.id = "preview-temp-buff-btn";
previewBuffBtn.type = "button";
previewBuffBtn.className = "hidden pointer-events-auto";
previewBuffBtn.style.cssText = "border:1px solid #c084fc;background:#1e1028ee;color:#f3e8ff;padding:7px 14px;margin-top:7px;border-radius:3px;cursor:pointer;font-weight:700;";
previewBuffBtn.textContent = "⚡ 狀態";
previewBuffBtn.onpointerdown = e => e.stopPropagation();
previewBuffBtn.onclick = e => {
e.preventDefault();
e.stopPropagation();
if (activePreviewCardId) window.openTempBuffModal(activePreviewCardId);
};
previewRow.appendChild(previewBuffBtn);
}
/* ---------- 3. O(N) 狀態快照與條件檢查 ---------- */
let adventHostSet = new Set();
let adventChildrenMap = new Map();
let braveHostSet = new Set();
function rebuildAttachmentSets() {
adventHostSet = new Set();
adventChildrenMap = new Map();
braveHostSet = new Set();
for (const c of Object.values(gameState.cards)) {
if (c.adventHostId) {
adventHostSet.add(c.adventHostId);
if (!adventChildrenMap.has(c.adventHostId)) adventChildrenMap.set(c.adventHostId, []);
adventChildrenMap.get(c.adventHostId).push(c);
}
if (c.braveHostId) braveHostSet.add(c.braveHostId);
}
}
function getCardCurrentLv(card, cat) {
if (!cat?.levels?.length) return 1;
const countVal = Number(gameState[`${card.owner}_count`] || 0);
const coreVal = getDisplayedCardCoreCount(card);
const lvObj = cat.levels
.filter(l => (l.count != null ? countVal >= l.count : coreVal >= l.core))
.sort((a, b) => b.level - a.level)[0];
return lvObj ? lvObj.level : 0;
}
function getCardDynamicFlags(card, cat, parsed) {
const owner = card.owner;
const countVal = Number(gameState[`${owner}_count`] || 0);
const lifeVal = Number(gameState[`${owner}_life`] || 0);
return {
owner,
countVal,
lifeVal,
currentLv: getCardCurrentLv(card, cat),
hasBrave: braveHostSet.has(card.id) || !!card.braveHostId,
hostCores: card.braveHostId && gameState.cards[card.braveHostId] ? getDisplayedCardCoreCount(gameState.cards[card.braveHostId]) : getDisplayedCardCoreCount(card),
hasAdvent: adventHostSet.has(card.id),
isOc: !!(cat?.oc && countVal >= Number(cat.oc.count || 0)),
isSealed: gameState.soulCoreLocation?.[owner] === "life",
isExhausted: ((Number(card.rotation || 0) % 360) + 360) % 360 !== 0,
isAttacking: card.battleState === "attacking" || !!(card.braveHostId && gameState.cards[card.braveHostId]?.battleState === "attacking"),
isSoulState: !!(parsed?.isContract && getDisplayedCardCoreCount(card) === 0)
};
}
function isCondMet(cond, flags) {
if (cond.needBrave && !flags.hasBrave) return false;
if (cond.needAdvent && !flags.hasAdvent) return false;
if (cond.needOc && !flags.isOc) return false;
if (cond.needSealed && !flags.isSealed) return false;
if (cond.needSoulState && !flags.isSoulState) return false;
if (cond.needExhausted && !flags.isExhausted) return false;
if (cond.needAttacking && !flags.isAttacking) return false;
if (cond.minLv && flags.currentLv < cond.minLv) return false;
if (cond.minCount && (flags.countVal || 0) < cond.minCount) return false;
if (cond.minHostCores && flags.hostCores < cond.minHostCores) return false;
if (cond.maxLife !== null && flags.lifeVal > cond.maxLife) return false;
if (cond.phaseReq) {
const curPhase = gameState.currentPhase || "START";
if (curPhase !== cond.phaseReq.phase) return false;
const activeTurn = gameState.activeTurnPlayer || "p1";
if (cond.phaseReq.turnOwner === "SELF" && activeTurn !== flags.owner) return false;
if (cond.phaseReq.turnOwner === "OPP" && activeTurn === flags.owner) return false;
}
return true;
}
/* ---------- 4. 光環收集（含階段限定 + 全體期間限定 Buff） ---------- */
const auraCache = { p1: null, p2: null };
function collectPlayerAuras(owner) {
const auras = { bpBonuses: [], auraBadges: [], locks: [], tempMaxLv: false };
const seenLock = new Set();
const addLock = (text, cls = "") => {
const k = cls + ":" + text;
if (!seenLock.has(k)) {
seenLock.add(k);
auras.locks.push({ text, cls });
}
};
const buffs = Array.isArray(gameState.tempBuffs) ? gameState.tempBuffs : [];
const tempMaxLvCardIds = new Set();
for (const b of buffs) {
if (b.scope === "PLAYER_ALL" && b.targetPlayer === owner) {
if (b.bpDelta) auras.bpBonuses.push({ family: null, amount: b.bpDelta });
if (b.maxLv) auras.tempMaxLv = true;
addLock(`⚡ ${b.label}`, "is-temp");
} else if (b.scope === "CARD" && b.maxLv && b.targetCardId) {
tempMaxLvCardIds.add(b.targetCardId);
}
}
const candidates = [];
for (const c of Object.values(gameState.cards)) {
if (c.owner !== owner || c.isFaceDown) continue;
const z = c.zone || "";
const isBurstMirage = z === `zone-burst-${owner}`;
if (!isBurstMirage && z !== `field-${owner}` && z !== `zone-god-${owner}`) continue;
const cat = lookupCatalog(c);
const parsed = getParsedRules(cat);
if (!parsed) continue;
const srcParsed = isBurstMirage ? parsed.mirageParsed : parsed.fieldParsed;
if (!srcParsed) continue;
candidates.push({ c, cat, parsed, srcParsed, isBurstMirage });
}
const activeMaxLvFilters = [];
for (const item of candidates) {
if (!item.srcParsed.auraBadges.some(ab => ab.isMaxLv)) continue;
const flags = getCardDynamicFlags(item.c, item.cat, item.parsed);
for (const ab of item.srcParsed.auraBadges) {
if (ab.isMaxLv && isCondMet(ab.cond, flags)) activeMaxLvFilters.push(ab.filter);
}
}
const maxLvCardIds = new Set(tempMaxLvCardIds);
for (const item of candidates) {
if (item.isBurstMirage || item.c.zone !== `field-${owner}`) continue;
if (auras.tempMaxLv || activeMaxLvFilters.some(f => cardMatchesAuraFilter(item.parsed, item.cat, f, item.c))) {
maxLvCardIds.add(item.c.id);
}
}
for (const { c, cat, parsed, srcParsed, isBurstMirage } of candidates) {
if (!srcParsed.auraBp.length && !srcParsed.auraBadges.length && !srcParsed.locks.length) continue;
const flags = getCardDynamicFlags(c, cat, parsed);
if (maxLvCardIds.has(c.id) && cat?.levels?.length) {
const topLv = Math.max(...cat.levels.map(l => l.level || 1));
if (topLv > flags.currentLv) flags.currentLv = topLv;
}
const pfx = isBurstMirage ? "幻境：" : "";
const hasStructuredAst = Array.isArray(cat?.structuredEffects) && cat.structuredEffects.length > 0;
const hasAstBpAura = hasStructuredAst && cat.structuredEffects.some(e => e && e.kind === "CONTINUOUS" && e.modifier && Number(e.modifier.bpDelta));
for (const b of srcParsed.auraBp) {
if (isCondMet(b.cond, flags)) {
if (!hasStructuredAst && !hasAstBpAura) auras.bpBonuses.push({ filter: b.filter, amount: b.amt });
if (!hasStructuredAst || hasAstBpAura) addLock(pfx + b.label, "is-buff");
}
}
for (const ab of srcParsed.auraBadges) {
if (isCondMet(ab.cond, flags)) {
auras.auraBadges.push({ filter: ab.filter, badge: ab.badge, isMaxLv: !!ab.isMaxLv, symKey: ab.symKey || "", symCount: ab.symCount || 0, copySourceSymbols: !!ab.copySourceSymbols, sourceCardId: c.id });
addLock(pfx + ab.auraLabel, "is-buff");
}
}
for (const lk of srcParsed.locks) {
if (isCondMet(lk.cond, flags)) addLock(pfx + lk.text, lk.isBuff ? "is-buff" : "");
}
}
return auras;
}
window.collectExtraFieldSymbols = function (owner) {
const extra = {};
const auras = auraCache[owner] || collectPlayerAuras(owner);
const fixedAuras = (auras.auraBadges || []).filter(ab => ab.symKey && ab.symCount > 0);
const copyAuras = (auras.auraBadges || []).filter(ab => ab.copySourceSymbols && ab.sourceCardId);
const hasTempSym = (Array.isArray(gameState.tempBuffs) ? gameState.tempBuffs : []).some(tb => tb && tb.symbolKey && tb.symbolDelta > 0);
if (!fixedAuras.length && !copyAuras.length && !hasTempSym) {
window.__perCardExtraSymbols = window.__perCardExtraSymbols || {};
window.__perCardExtraSymbols[owner] = {};
return extra;
}
const fieldCards = Object.values(gameState.cards).filter(
c => c.owner === owner && !c.isFaceDown && !c.adventHostId && !c.braveHostId && c.zone === `field-${owner}`
);
const perCardExtra = {};
for (const c of fieldCards) {
const cat = lookupCatalog(c);
const parsed = getParsedRules(cat);
if (!parsed) continue;
for (const ab of fixedAuras) {
if (cardMatchesAuraFilter(parsed, cat, ab.filter, c)) {
extra[ab.symKey] = (extra[ab.symKey] || 0) + ab.symCount;
perCardExtra[c.id] ||= {};
perCardExtra[c.id][ab.symKey] = (perCardExtra[c.id][ab.symKey] || 0) + ab.symCount;
}
}
}
for (const ab of copyAuras) {
const srcCard = gameState.cards[ab.sourceCardId];
if (!srcCard || srcCard.isFaceDown || srcCard.zone !== `field-${owner}`) continue;
const srcSyms = {};
const srcCat = lookupCatalog(srcCard);
if (srcCat?.symbol && typeof window.parseBsSymbolMap === "function") {
for (const [k, v] of Object.entries(window.parseBsSymbolMap(srcCat.symbol))) {
if (v > 0) srcSyms[k] = (srcSyms[k] || 0) + v;
}
}
if (typeof braveChildren === "function") {
for (const bc of braveChildren(srcCard)) {
const bCat = lookupCatalog(bc);
if (bCat?.symbol && typeof window.parseBsSymbolMap === "function") {
for (const [k, v] of Object.entries(window.parseBsSymbolMap(bCat.symbol))) {
if (v > 0) srcSyms[k] = (srcSyms[k] || 0) + v;
}
}
}
}
for (const [k, v] of Object.entries(perCardExtra[srcCard.id] || {})) {
if (v > 0) srcSyms[k] = (srcSyms[k] || 0) + v;
}
if (!Object.keys(srcSyms).length) continue;
for (const c of fieldCards) {
if (c.id === srcCard.id) continue;
const cat = lookupCatalog(c);
const parsed = getParsedRules(cat);
if (!parsed) continue;
if (cardMatchesAuraFilter(parsed, cat, ab.filter, c)) {
for (const [k, v] of Object.entries(srcSyms)) {
extra[k] = (extra[k] || 0) + v;
perCardExtra[c.id] ||= {};
perCardExtra[c.id][k] = (perCardExtra[c.id][k] || 0) + v;
}
}
}
}
const tempBuffs = Array.isArray(gameState.tempBuffs) ? gameState.tempBuffs : [];
for (const tb of tempBuffs) {
if (!tb) continue;
const tid = tb.targetCardId || tb.cardId;
if (!tid) continue;
const tc = gameState.cards[tid];
if (!tc || tc.owner !== owner || tc.isFaceDown || tc.isSoulState || tc.zone !== `field-${owner}`) continue;
if (tb.symbolKey && tb.symbolDelta > 0) {
extra[tb.symbolKey] = (extra[tb.symbolKey] || 0) + Number(tb.symbolDelta);
perCardExtra[tid] ||= {};
perCardExtra[tid][tb.symbolKey] = (perCardExtra[tid][tb.symbolKey] || 0) + Number(tb.symbolDelta);
}
}
window.__perCardExtraSymbols = window.__perCardExtraSymbols || {};
window.__perCardExtraSymbols[owner] = perCardExtra;
return extra;
};
window.getCardTotalSymbolCount = function (card) {
if (!card) return 1;
const owner = card.owner;
const tempBuffs = Array.isArray(gameState.tempBuffs) ? gameState.tempBuffs : [];
const setOverride = tempBuffs.find(tb => tb && (tb.targetCardId === card.id || tb.cardId === card.id) && tb.symbolSet != null);
if (setOverride) return Math.max(0, Number(setOverride.symbolSet));
if (typeof window.collectExtraFieldSymbols === "function") window.collectExtraFieldSymbols(owner);
let total = 0;
const cat = lookupCatalog(card);
if (cat?.symbol && typeof window.parseBsSymbolMap === "function") {
for (const v of Object.values(window.parseBsSymbolMap(cat.symbol))) total += (v || 0);
}
if (typeof braveChildren === "function") {
for (const bc of braveChildren(card)) {
const bCat = lookupCatalog(bc);
if (bCat?.symbol && typeof window.parseBsSymbolMap === "function") {
for (const v of Object.values(window.parseBsSymbolMap(bCat.symbol))) total += (v || 0);
}
}
}
const extraMap = window.__perCardExtraSymbols?.[owner]?.[card.id];
if (extraMap) {
for (const v of Object.values(extraMap)) total += (v || 0);
}
return total;
};
function renderFieldAuraBars() {
["p1", "p2"].forEach(owner => {
const auras = collectPlayerAuras(owner);
auraCache[owner] = auras;
const field = document.getElementById(`field-${owner}`);
if (!field) return;
const sig = auras.locks.map(x => x.cls + ":" + x.text).join("|");
let bar = document.getElementById(`field-aura-bar-${owner}`);
if (!sig) {
if (bar) bar.remove();
return;
}
if (bar && bar.dataset.auraSig === sig) return;
if (!bar) {
bar = document.createElement("div");
bar.id = `field-aura-bar-${owner}`;
bar.className = "field-aura-bar";
field.appendChild(bar);
}
bar.dataset.auraSig = sig;
bar.innerHTML = "";
auras.locks.forEach(item => {
const pill = document.createElement("span");
pill.className = "field-aura-pill" + (item.cls ? " " + item.cls : "");
pill.textContent = item.text;
bar.appendChild(pill);
});
});
}
function renderTrashUndeadBadges() {
["p1", "p2"].forEach(owner => {
const box = document.getElementById(`trash-card-box-${owner}`);
const title = box?.querySelector(".counter-title");
if (!title) return;
const trashCards = typeof getTrashCards === "function" ? getTrashCards(owner) : [];
let hasUndead = false;
let hasNoExclude = false;
for (const c of trashCards) {
const parsed = getParsedRules(lookupCatalog(c));
if (!parsed) continue;
if (parsed.hasUndead) hasUndead = true;
if (parsed.hasNoExclude) hasNoExclude = true;
}
const nextText = hasUndead ? "💀不死" : (hasNoExclude ? "🛡️免除外" : "");
if (title.dataset.undeadSig === nextText) return;
title.dataset.undeadSig = nextText;
title.querySelector(".trash-undead-badge")?.remove();
if (nextText) {
const b = document.createElement("span");
b.className = "trash-undead-badge";
b.textContent = nextText;
b.title = "廢棄區內存在常駐監聽效果的卡牌";
title.appendChild(b);
}
});
}
/* ---------- 5. 單卡常駐整合（含單體期間限定 Buff） ---------- */
const origRenderCardStats = window.renderCardStats;
window.renderCardStats = function (card, el) {
origRenderCardStats(card, el);
if (!card || !el) return;
const inActiveField = !card.braveHostId && !card.adventHostId && !card.isFaceDown && card.zone?.startsWith("field-");
if (!inActiveField) {
if (el.dataset.contSig) {
el.dataset.contSig = "";
el.querySelector(".card-cont-badges")?.remove();
}
return;
}
const cat = lookupCatalog(card);
const parsed = getParsedRules(cat);
const ownerAuras = auraCache[card.owner] || { bpBonuses: [], locks: [], tempMaxLv: false };
const cardTempBuffs = (Array.isArray(gameState.tempBuffs) ? gameState.tempBuffs : []).filter(
b => b && ((b.scope === "CARD" && b.targetCardId === card.id) || b.cardId === card.id)
);
if (!cat && !cardTempBuffs.length) {
if (el.dataset.contSig) {
el.dataset.contSig = "";
el.querySelector(".card-cont-badges")?.remove();
}
return;
}
const flags = getCardDynamicFlags(card, cat, parsed);
let extraBp = 0;
let maxLvOverride = !!ownerAuras.tempMaxLv;
if (parsed?.isSpirit && ownerAuras.bpBonuses.length) {
for (const b of ownerAuras.bpBonuses) {
if (!b.filter || cardMatchesAuraFilter(parsed, cat, b.filter, card)) extraBp += b.amount;
}
}
if (parsed) {
for (const sb of parsed.fieldParsed.selfBp) {
if (isCondMet(sb.cond, flags)) extraBp += sb.amt;
}
for (const mc of parsed.fieldParsed.maxLvConds) {
if (isCondMet(mc, flags)) { maxLvOverride = true; break; }
}
}
const badges = [];
const seen = new Set();
const pushBadge = (label, cls) => {
if (seen.has(label) || badges.length >= 4) return;
seen.add(label);
badges.push({ label, cls });
};
const rotDeg = ((Number(card.rotation || 0) % 360) + 360) % 360;
if (card.battleState === "attacking") pushBadge("⚔️攻擊中", "is-temp");
else if (card.battleState === "blocking") pushBadge("🛡️防禦中", "is-armor");
else if (rotDeg >= 180) pushBadge("💤重疲勞", "is-cond");
for (const tb of cardTempBuffs) {
if (tb.bpDelta) extraBp += tb.bpDelta;
if (tb.maxLv) maxLvOverride = true;
pushBadge(`⚡${tb.label}`, "is-temp");
}
if (parsed) {
for (const sb of parsed.fieldParsed.selfBadges) {
if (isCondMet(sb.cond, flags)) pushBadge(sb.label, sb.cls);
}
if (ownerAuras.auraBadges?.length) {
for (const ab of ownerAuras.auraBadges) {
if ((!ab.copySourceSymbols || ab.sourceCardId !== card.id) && cardMatchesAuraFilter(parsed, cat, ab.filter, card)) {
pushBadge(ab.badge.label, ab.badge.cls);
if (ab.isMaxLv) maxLvOverride = true;
}
}
}
}
const advChildren = adventChildrenMap.get(card.id);
if (advChildren && advChildren.length) {
for (const ch of advChildren) {
const chParsed = getParsedRules(lookupCatalog(ch));
if (!chParsed || !chParsed.hasAdventSourceRule) continue;
for (const sb of chParsed.fieldParsed.selfBadges) {
if (isCondMet(sb.cond, flags)) pushBadge(sb.label, sb.cls);
}
}
}
if (parsed) {
if (flags.hasAdvent && parsed.hasAdventText) pushBadge("✨煌臨中", "is-cond");
if (flags.isOc && parsed.hasOcText) pushBadge("🔥OC中", "is-cond");
if (flags.isSealed && parsed.hasSealedText) pushBadge("🔒封印中", "is-cond");
}
if (cat?.levels?.length && typeof window.getCardEffectiveLvAndBp === "function") {
const liveStat = window.getCardEffectiveLvAndBp(card);
const badge = el.querySelector(".card-level-badge");
if (badge && liveStat) {
const nextTxt = liveStat.lv ? `Lv${liveStat.lv}${liveStat.bp ? " / BP " + liveStat.bp : ""}` : "Lv —";
if (badge.textContent !== nextTxt) badge.textContent = nextTxt;
}
if (liveStat && typeof window.trackCardLvBpAnimation === "function") {
window.trackCardLvBpAnimation(card.id, el, liveStat.lv || 0, liveStat.bp || 0);
}
}
const sig = badges.map(b => b.label).join("|");
if (el.dataset.contSig === sig) return;
el.dataset.contSig = sig;
el.querySelector(".card-cont-badges")?.remove();
if (badges.length) {
const wrap = document.createElement("div");
wrap.className = "card-cont-badges";
badges.forEach(b => {
const pill = document.createElement("span");
pill.className = "card-cont-pill " + b.cls;
pill.textContent = b.label;
wrap.appendChild(pill);
});
el.appendChild(wrap);
}
};
window.getCardEffectiveLvAndBp = function (card) {
if (!card) return { lv: 0, bp: 0, maxLvOverride: false };
const cat = lookupCatalog(card);
if (!cat || !Array.isArray(cat.levels) || !cat.levels.length) return { lv: 1, bp: 0, maxLvOverride: false };
const countVal = gameState[card.owner + "_count"] || 0;
const coreVal = typeof getDisplayedCardCoreCount === "function" ? getDisplayedCardCoreCount(card) : (card.cores || 0);
const inActiveField = !card.braveHostId && !card.adventHostId && !card.isFaceDown && !card.isSoulState && card.zone?.startsWith("field-");
let extraBp = 0;
let maxLvOverride = false;
if (inActiveField) {
const ownerAuras = collectPlayerAuras(card.owner);
auraCache[card.owner] = ownerAuras;
const parsed = getParsedRules(cat);
const flags = getCardDynamicFlags(card, cat, parsed);
maxLvOverride = !!ownerAuras.tempMaxLv;
if (parsed?.isSpirit && ownerAuras.bpBonuses?.length) {
for (const b of ownerAuras.bpBonuses) {
if (!b.filter || cardMatchesAuraFilter(parsed, cat, b.filter, card)) extraBp += b.amount;
}
}
const selfHasAstBp = Array.isArray(cat?.structuredEffects) && cat.structuredEffects.length > 0;
if (parsed) {
if (!selfHasAstBp) {
for (const sb of parsed.fieldParsed.selfBp) {
if (isCondMet(sb.cond, flags)) extraBp += sb.amt;
}
}
for (const mc of parsed.fieldParsed.maxLvConds) {
if (isCondMet(mc, flags)) { maxLvOverride = true; break; }
}
if (ownerAuras.auraBadges?.length) {
for (const ab of ownerAuras.auraBadges) {
if ((!ab.copySourceSymbols || ab.sourceCardId !== card.id) && cardMatchesAuraFilter(parsed, cat, ab.filter, card) && ab.isMaxLv) {
maxLvOverride = true;
}
}
}
}
const cardTempBuffs = (Array.isArray(gameState.tempBuffs) ? gameState.tempBuffs : []).filter(
b => b && ((b.scope === "CARD" && b.targetCardId === card.id) || b.cardId === card.id)
);
for (const tb of cardTempBuffs) {
if (tb.bpDelta) extraBp += Number(tb.bpDelta || 0);
if (tb.maxLv) maxLvOverride = true;
}
}
const lvObj = maxLvOverride
? [...cat.levels].sort((a, b) => b.level - a.level)[0]
: cat.levels.filter(l => (l.count != null ? countVal >= l.count : coreVal >= l.core)).sort((a, b) => b.level - a.level)[0];
const effLv = lvObj ? lvObj.level : 0;
const effBp = lvObj ? Math.max(0, Number(lvObj.bp || 0) + (cat.oc && countVal >= cat.oc.count ? Number(cat.oc.bp || 0) : 0) + (typeof braveBonusFor === "function" ? braveBonusFor(card) : 0) + extraBp) : 0;
return { lv: effLv, bp: effBp, maxLvOverride };
};
const origShowPreview = window.showCardPreviewNextToElement;
if (typeof origShowPreview === "function") {
window.showCardPreviewNextToElement = function (el, imgUrl, cardId, interactive) {
origShowPreview.apply(this, arguments);
const card = cardId ? gameState.cards[cardId] : null;
if (previewBuffBtn) {
const showBtn = !!(interactive && card && card.zone?.startsWith("field-") && !card.isFaceDown && !card.braveHostId && !card.adventHostId);
previewBuffBtn.classList.toggle("hidden", !showBtn);
}
const calcEl = document.getElementById("preview-cost-calc");
if (!calcEl || !card || !card.zone?.startsWith("hand-")) return;
const parsed = getParsedRules(lookupCatalog(card));
if (!parsed || (!parsed.handTags.length && !parsed.handDiscount)) return;
let extraSpan = calcEl.querySelector(".hand-cont-note");
if (!extraSpan) {
extraSpan = document.createElement("span");
extraSpan.className = "hand-cont-note text-[10px] text-amber-300 font-black ml-1";
calcEl.appendChild(extraSpan);
}
const parts = [];
if (parsed.handDiscount > 0) parts.push(`手牌常駐 -${parsed.handDiscount}`);
if (parsed.handTags.length) parts.push(parsed.handTags.join(" "));
extraSpan.textContent = parts.join(" · ");
calcEl.classList.remove("hidden");
};
}
BSHookRegistry.register("preview:hide", () => {
if (previewBuffBtn) previewBuffBtn.classList.add("hidden");
}, { id: "phaseBuff:hidePreview", priority: 70 });
BSHookRegistry.register("ui:beforeUpdate", () => {
pruneExpiredTempBuffs("CHECK", gameState.currentPhase);
rebuildAttachmentSets();
ensurePhaseBarMounted();
renderFieldAuraBars();
renderTrashUndeadBadges();
}, { id: "phaseAura:beforeUpdate", priority: 70 });
rebuildAttachmentSets();
ensurePhaseBarMounted();
renderFieldAuraBars();
renderTrashUndeadBadges();
})();
