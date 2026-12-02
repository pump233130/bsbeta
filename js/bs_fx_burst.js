
(function () {
const BS_EFFECT_KW_RE = /(?:Spirit|Ultimate|Nexus|Brave|Magic|Core|BP|Lv\d|Cost|Count|Flash|Burst|Mirage|OC|界放|手牌|手元|卡組|牌組|廢棄|除外|破壞|回復|疲勞|重疲勞|防禦|攻擊|召喚|煌臨|顕現|爆裂|幻境|転醒|合體|合体|生命|空間|預備|計數|標誌|減輕|系統|屬性|效果|回合|步驟|階段|創界神|契約|魂狀態|神託|抽\d|ドロー|放置|移至|公開|選擇|無視|無效|返回|不可使用|スピリット|アルティメット|ネクサス|ブレイヴ|マジック|コア|ボイド|リザーブ|トラッシュ|カウント|ライフ|デッキ|手札|破壊|疲労|アタック|ブロック|ターン)/i;

const COLOR_ATTR_MAP = {
"紅": { label: "紅色", re: /紅|赤|红|red/i },
"赤": { label: "紅色", re: /紅|赤|红|red/i },
"红": { label: "紅色", re: /紅|赤|红|red/i },
"紫": { label: "紫色", re: /紫|purple/i },
"綠": { label: "綠色", re: /綠|緑|绿|green/i },
"緑": { label: "綠色", re: /綠|緑|绿|green/i },
"绿": { label: "綠色", re: /綠|緑|绿|green/i },
"白": { label: "白色", re: /白|white/i },
"黃": { label: "黃色", re: /黃|黄|yellow/i },
"黄": { label: "黃色", re: /黃|黄|yellow/i },
"藍": { label: "藍色", re: /藍|青|蓝|blue/i },
"青": { label: "藍色", re: /藍|青|蓝|blue/i },
"蓝": { label: "藍色", re: /藍|青|蓝|blue/i }
};

function stripFlavorTextFromEffect(rawEffect) {
const lines = String(rawEffect || "").normalize("NFKC").split(/\r?\n/).map(s => s.trim()).filter(Boolean);
const out = [];
for (const ln of lines) {
if (/^[（(]?\s*翻譯由/.test(ln)) break;
const hasKw = BS_EFFECT_KW_RE.test(ln);
if (!hasKw && /^[「『“"（(]/.test(ln)) break;
if (!hasKw && /[。」』!?！？]\s*[）)]$/.test(ln)) break;
out.push(ln);
}
while (out.length > 0) {
const last = out[out.length - 1];
if (!BS_EFFECT_KW_RE.test(last) && !/^(?:Lv\s*\d+|【|《|『|〔)/i.test(last)) out.pop();
else break;
}
return out;
}

function getCardCurrentLvForAttack(card, data) {
if (!card || !data || !Array.isArray(data.levels) || !data.levels.length) return 1;
if (typeof window.getCardEffectiveLvAndBp === "function" && card.zone?.startsWith("field-") && !card.isFaceDown && !card.isSoulState) {
return window.getCardEffectiveLvAndBp(card).lv;
}
const cnt = gameState[card.owner + "_count"] || 0;
const cores = typeof getDisplayedCardCoreCount === "function" ? getDisplayedCardCoreCount(card) : (card.cores || 0);
const matched = data.levels.filter(l => l.count != null ? cnt >= l.count : cores >= l.core).sort((a, b) => b.level - a.level)[0];
return matched ? matched.level : 0;
}


function getActiveBattleLockedCostsInfo(player) {
const ab = gameState.activeBattle;
const r = (ab && Array.isArray(ab.restrictions))
  ? ab.restrictions.find(x => x && x.type === "lock_openhand_same_cost" && x.targetOwner === player)
  : null;
const hasModLock = Boolean((typeof window.BSComputedState?.getPlayerRestriction === "function" && window.BSComputedState.getPlayerRestriction(player, "lockEnemyOpenhandCosts")) || (Array.isArray(gameState.bs5Modifiers) && gameState.bs5Modifiers.some(m => m && m.owner === player && m.modifier?.lockEnemyOpenhandCosts)));
if (!r && !hasModLock) return null;
const modSrc = !r && Array.isArray(gameState.bs5Modifiers)
  ? (gameState.bs5Modifiers.find(m => m && m.owner === player && m.modifier?.lockEnemyOpenhandCosts)?.sourceName || "至高英雄獣トリスメギストス")
  : null;
const openCards = typeof getOpenHandCards === "function"
? getOpenHandCards(player)
: Object.values(gameState.cards).filter(c => c.owner === player && c.zone === `zone-openhand-${player}`);
const costs = new Set();
openCards.forEach(c => {
const d = lookupCatalog(c);
if (d && d.cost != null && d.cost !== "") {
const n = Number(d.cost);
if (!Number.isNaN(n)) costs.add(n);
}
});
return { costs, sourceName: r?.sourceName || modSrc || "對手效果" };
}

function isCardBlockedByBattleLock(card) {
if (!card) return null;
const info = getActiveBattleLockedCostsInfo(card.owner);
if (!info || info.costs.size === 0) return null;
const d = lookupCatalog(card);
if (!d || d.cost == null || d.cost === "") return null;
const cost = Number(d.cost);
if (Number.isNaN(cost) || !info.costs.has(cost)) return null;
return { cost, sourceName: info.sourceName };
}

function getActiveBattleRestrictionsForPlayer(player, type = null) {
const ab = gameState.activeBattle;
if (!ab || !Array.isArray(ab.restrictions)) return [];
return ab.restrictions.filter(r => r && r.targetOwner === player && (!type || r.type === type));
}
function addActiveBattleRestriction(entry) {
const ab = gameState.activeBattle;
if (!ab || !entry || !entry.type) return false;
ab.restrictions = Array.isArray(ab.restrictions) ? ab.restrictions : [];
const dup = ab.restrictions.some(r => r && r.type === entry.type && r.targetOwner === entry.targetOwner && r.sourceCardId === entry.sourceCardId);
if (dup) return false;
ab.restrictions.push(entry);
return true;
}
function inferBattleRestrictionFromText(txt, sourceCard, srcData, attackerCard, attackerData, fromAlly) {
const s = String(txt || "").normalize("NFKC");
if (!s) return null;
if (fromAlly) {
if (/持有系統[:：]「([^」]+)」/.test(s)) {
const famStr = (s.match(/持有系統[:：]「([^」]+)」(?:\/「([^」]+)」)*/) || [""])[0];
const fams = [...famStr.matchAll(/「([^」]+)」/g)].map(m => m[1]);
const atkFam = String(attackerData?.family || "");
if (fams.length && !fams.some(f => atkFam.includes(f))) return null;
}
const minCostM = s.match(/Cost\s*(\d+)\s*或以上/i);
if (minCostM) {
const cVal = Number(attackerData?.cost);
if (!Number.isFinite(cVal) || cVal < Number(minCostM[1])) return null;
}
}
const srcName = srcData?.name || sourceCard.catalogNumber || "卡牌";
if (/對手不破壞對手\s*1\s*張\s*Spirit\s*\/\s*Ultimate.*不可使用.*Magic/i.test(s)) {
return { type: "magic_tax_destroy_spirit", count: 1, sourceCardId: sourceCard.id, sourceName: srcName, label: `使用 Magic／【加速】前須先破壞自己 1 張 Spirit/Ultimate` };
}
if (/對手不可使用\s*Magic|對手不能使用\s*Magic/i.test(s) && !/不破壞|若不/.test(s)) {
return { type: "no_magic_accel", sourceCardId: sourceCard.id, sourceName: srcName, label: `不可使用 Magic 卡／【加速】` };
}
if (/對手.*不可(?:發揮|發動).*爆裂|對手不能發動.*爆裂/i.test(s)) {
return { type: "no_burst", sourceCardId: sourceCard.id, sourceName: srcName, label: `不可發揮爆裂效果` };
}
if (/對手不可以效果(?:完結|結束)攻擊階段|對手不能以效果結束攻擊階段/i.test(s)) {
return { type: "no_end_attack_step", sourceCardId: sourceCard.id, sourceName: srcName, label: `不可用效果結束攻擊階段` };
}
if (/這張Spirit(?:不會被防禦|不能受到防禦)/.test(s) && !fromAlly) {
return { type: "unblockable", sourceCardId: sourceCard.id, sourceName: srcName, label: `攻擊中的 Spirit 不可被防禦` };
}
if (/對手使用Magic卡.*預備區.*移至廢棄區則不能使用/i.test(s)) {
return { type: "magic_tax_reserve_to_trash", sourceCardId: sourceCard.id, sourceName: srcName, label: `使用 Magic／【加速】須先將預備區 Core 移至廢棄區` };
}
return null;
}
function applyAutoBattleRestrictionsForAttack(attackerId) {
const ab = gameState.activeBattle;
const attacker = gameState.cards[attackerId];
if (!ab || !attacker || attacker.isFaceDown || attacker.isSoulState) return;
const attackerSide = getCardFieldSideSafe(attacker);
const defenderOwner = ab.defenderOwner || (attackerSide === "p1" ? "p2" : "p1");
const attackerData = lookupCatalog(attacker);
const curCount = Number(gameState[`${attackerSide}_count`]) || 0;
const curAtkLv = getCardCurrentLvForAttack(attacker, attackerData);
const candidates = [{ card: attacker, data: attackerData, fromAlly: false, fromBrave: false }];
if (typeof braveChildren === "function") {
braveChildren(attacker).forEach(b => { if (!b.isFaceDown) candidates.push({ card: b, data: lookupCatalog(b), fromAlly: false, fromBrave: true }); });
}
for (const c of Object.values(gameState.cards)) {
if (c.id === attacker.id || c.isFaceDown || c.isSoulState || c.braveHostId || c.adventHostId) continue;
if (c.zone !== `field-${attackerSide}` && c.zone !== `zone-god-${attackerSide}`) continue;
candidates.push({ card: c, data: lookupCatalog(c), fromAlly: true, fromBrave: false });
}
let addedAny = false;
for (const src of candidates) {
const list = Array.isArray(src.data?.structuredEffects) ? src.data.structuredEffects : [];
const srcLv = src.fromAlly ? getCardCurrentLvForAttack(src.card, src.data) : curAtkLv;
for (const se of list) {
if (!se) continue;
const trig = String(se.trigger || "").toUpperCase();
const hdr = String(se.header || "");
if (src.fromAlly) {
if (trig !== "PASSIVE_BATTLE" && !(/ON_ATTACK/.test(trig) && /『(?:自己|互相)的攻擊階段』/.test(hdr))) continue;
} else {
if (trig !== "PASSIVE_BATTLE" && !/^(?:ON_ATTACK|ON_SUMMON_OR_ATTACK|ON_ADVENT_OR_ATTACK|ON_ATTACK_OR_BLOCK|ON_MANIFEST_OR_ATTACK)$/.test(trig)) continue;
if (/開始時|Flash|フラッシュ/i.test(hdr)) continue;
}
const minLv = Number(se.minLv || 0);
const requireOC = Boolean(se.requireOC);
const ocThreshold = requireOC ? Number(se.ocCount ?? src.data?.oc?.count ?? 0) : 0;
const unlocked = (!requireOC || curCount >= ocThreshold) && (src.fromBrave || minLv <= 0 || srcLv >= minLv);
if (!unlocked) continue;
if (se.allyFilterFamily && Array.isArray(se.allyFilterFamily) && se.allyFilterFamily.length) {
const atkFam = String(attackerData?.family || "");
if (!se.allyFilterFamily.some(f => atkFam.includes(f))) continue;
}
if (se.allyMinCost != null) {
const cVal = Number(attackerData?.cost);
if (!Number.isFinite(cVal) || cVal < Number(se.allyMinCost)) continue;
}
for (const st of (Array.isArray(se.steps) ? se.steps : [])) {
const op = String(st.op || "").toUpperCase();
if (op === "BATTLE_RESTRICTION" && st.restrictionType) {
if (st.condition?.minCount != null && curCount < Number(st.condition.minCount)) continue;
if (st.condition?.minAllyFamilyCount) {
const req = st.condition.minAllyFamilyCount;
const cnt = Object.values(gameState.cards).filter(fc => fc.zone === `field-${attackerSide}` && !fc.isFaceDown && !fc.isSoulState && String(lookupCatalog(fc)?.family || "").includes(req.family)).length;
if (cnt < Number(req.count || 1)) continue;
}
const entry = {
type: st.restrictionType,
count: Number(st.count || 1),
targetOwner: defenderOwner,
sourceCardId: src.card.id,
sourceName: src.data?.name || src.card.catalogNumber || "卡牌",
label: st.restrictionLabel || st.text || ""
};
if (addActiveBattleRestriction(entry)) addedAny = true;
} else if (op === "PASSIVE_INFO") {
const inf = inferBattleRestrictionFromText(st.text, src.card, src.data, attacker, attackerData, src.fromAlly);
if (inf) {
inf.targetOwner = defenderOwner;
if (addActiveBattleRestriction(inf)) addedAny = true;
}
}
}
}
}
if (addedAny) {
syncBattleLockUI();
updateRoomState();
broadcastEffectFx("lock", [attacker.id], { label: "🚫 戰鬥限制自動生效" });
}
}

function checkAndHandleMagicBattleTax(card, onAllowed) {
if (!card) return true;
if (window.__bsBypassBattleTax) return true;
const blk = isCardBlockedByBattleLock(card);
if (blk) {
showNotice(`🚫 受到「${blk.sourceName}」效果影響：這次戰鬥期間不可使用與手元區相同 Cost（Cost ${blk.cost}）的卡牌！`);
return false;
}
const noMag = getActiveBattleRestrictionsForPlayer(card.owner, "no_magic_accel");
if (noMag.length) {
showNotice(`🚫 受到「${noMag[0].sourceName}」效果影響：這次戰鬥期間不可使用 Magic 卡／【加速】！`);
return false;
}
const v5Tax = window.BSComputedState?.getPlayerRestriction?.(card.owner, "magicTaxDestroySpirit");
const magTax = getActiveBattleRestrictionsForPlayer(card.owner, "magic_tax_destroy_spirit");
if (magTax.length || v5Tax) {
const srcName = magTax[0]?.sourceName || "場上常時限制";
const ownTargets = Object.values(gameState.cards).filter(fc => fc.zone === `field-${card.owner}` && !fc.isFaceDown && !fc.isSoulState && !fc.braveHostId && !fc.adventHostId && /spirit|ultimate/i.test(lookupCatalog(fc)?.type || ""));
if (!ownTargets.length) {
showNotice(`🚫 受到「${srcName}」效果影響：你場上沒有可破壞的 Spirit/Ultimate，無法使用 Magic 卡！`);
return false;
}
if (typeof window.promptBs5CardPicker === "function") {
window.promptBs5CardPicker(ownTargets, {
title: `⚠️ 受到「${srcName}」限制：請先破壞自己 1 張 Spirit/Ultimate 才能使用此 Magic 卡`,
max: 1, optional: true
}).then(picked => {
if (!picked || !picked.length) return;
const ids = picked.map(c => c.id);
if (typeof window.playAttackDestroyAnimation === "function") window.playAttackDestroyAnimation(ids);
ids.forEach(cid => { if (gameState.cards[cid]) moveCardToZone(cid, `zone-trash-${gameState.cards[cid].owner}`); });
window.__bsBypassBattleTax = true;
try { onAllowed(); } finally { window.__bsBypassBattleTax = false; }
});
return false;
}
}
return true;
}

function syncBattleLockUI() {
const banner = document.getElementById("bs-battle-lock-banner");
document.querySelectorAll(".card.is-battle-cost-locked").forEach(el => {
el.classList.remove("is-battle-cost-locked");
el.querySelector(".card-battle-lock-tag")?.remove();
});
const ab = gameState.activeBattle;
const activeLocks = [];
const hasAnyModLock = Boolean(Array.isArray(gameState.bs5Modifiers) && gameState.bs5Modifiers.some(m => m && m.modifier?.lockEnemyOpenhandCosts));
if ((ab && Array.isArray(ab.restrictions)) || hasAnyModLock) {
["p1", "p2"].forEach(p => {
const info = getActiveBattleLockedCostsInfo(p);
if (info) {
const sorted = [...info.costs].sort((a, b) => a - b);
activeLocks.push(
sorted.length
? `🚫 本次戰鬥期間：${p.toUpperCase()} 不可使用手元區相同 Cost（Cost ${sorted.join("、")}）的卡牌`
: `🚫 本次戰鬥期間：${p.toUpperCase()} 不可使用與手元區相同 Cost 的卡牌（目前手元區無卡）`
);
Object.values(gameState.cards).forEach(c => {
if (c.owner !== p) return;
const z = c.zone || "";
if (!z.startsWith("hand-") && !z.startsWith("zone-openhand-") && !z.startsWith("zone-burst-")) return;
const blk = isCardBlockedByBattleLock(c);
if (!blk) return;
const el = document.getElementById(c.id);
if (!el || el.closest(".opponent-hand")) return;
el.classList.add("is-battle-cost-locked");
if (!el.querySelector(".card-battle-lock-tag")) {
const tag = document.createElement("span");
tag.className = "card-battle-lock-tag";
tag.textContent = `🚫 Cost ${blk.cost} 禁用`;
el.appendChild(tag);
}
});
}
const pRests = (ab && Array.isArray(ab.restrictions)) ? ab.restrictions.filter(r => r && r.targetOwner === p && r.type !== "lock_openhand_same_cost") : [];
pRests.forEach(r => {
activeLocks.push(`🚫 ${p.toUpperCase()} 受「${r.sourceName}」限制：${r.label}`);
});
const hasMagicTax = pRests.find(r => r.type === "magic_tax_destroy_spirit");
const hasNoMagic = pRests.find(r => r.type === "no_magic_accel");
if (hasMagicTax || hasNoMagic) {
const ownSpirits = Object.values(gameState.cards).filter(fc => fc.zone === `field-${p}` && !fc.isFaceDown && !fc.isSoulState && !fc.braveHostId && !fc.adventHostId && /spirit|ultimate/i.test(lookupCatalog(fc)?.type || ""));
Object.values(gameState.cards).forEach(c => {
if (c.owner !== p) return;
const z = c.zone || "";
if (!z.startsWith("hand-") && !z.startsWith("zone-openhand-")) return;
const isMag = /magic|マジック/i.test(lookupCatalog(c)?.type || "");
if (!isMag) return;
const el = document.getElementById(c.id);
if (!el || el.closest(".opponent-hand")) return;
el.classList.add("is-battle-cost-locked");
if (!el.querySelector(".card-battle-lock-tag")) {
const tag = document.createElement("span");
tag.className = "card-battle-lock-tag";
tag.textContent = hasNoMagic ? "🚫 戰鬥中禁用" : (ownSpirits.length ? "⚠️ 須先破壞1張" : "🚫 無怪可破壞");
el.appendChild(tag);
}
});
}
});
}
if (banner) {
if (activeLocks.length) {
banner.textContent = activeLocks.join(" ｜ ");
banner.classList.remove("hidden");
} else {
banner.textContent = "";
banner.classList.add("hidden");
}
}
if (typeof window.renderGlobalStatusStrip === "function") {
window.renderGlobalStatusStrip(activeLocks.length > 0);
}
}
window.renderGlobalStatusStrip = function (hasBattleLockBanner = false) {
const strip = document.getElementById("bs-global-status-strip");
if (!strip) return;
const pills = [];
const scopeTxt = (sc) => (sc === "until_next_own_end" || sc === "next_turn") ? "至下個己方結束階段" : (sc === "permanent" ? "常駐" : (sc === "battle" ? "本次戰鬥" : "本回合"));
const mods = Array.isArray(gameState?.bs5Modifiers) ? gameState.bs5Modifiers : [];
const seen = new Set();
for (const m of mods) {
  if (!m || !m.modifier || m.targetCardId) continue;
  const mod = m.modifier;
  const ownLbl = (m.owner || "p1").toUpperCase();
  const src = m.sourceName ? `${m.sourceName}` : "";
  const sc = scopeTxt(m.scope);
  const addPill = (key, cls, icon, text) => {
    if (seen.has(key)) return;
    seen.add(key);
    pills.push(`<span class="bs-status-pill ${cls}"><span>${icon} ${ownLbl} ${src ? src + "：" : ""}${text}</span><span class="bs-pill-scope">${sc}</span></span>`);
  };
  if (mod.maxLifeLossPerAttack != null) addPill(`mll_${ownLbl}_${mod.maxLifeLossPerAttack}`, "is-shield", "🛡️", `單次攻擊最多扣 ${mod.maxLifeLossPerAttack} 血`);
  if (mod.coreRemoveBonus) addPill(`crb_${ownLbl}`, "is-buff", "⚡", `移除對手 Core +${mod.coreRemoveBonus}`);
  if (mod.destroyBpBonus) addPill(`dbp_${ownLbl}`, "is-buff", "🔥", `BP 破壞上限 +${mod.destroyBpBonus}`);
  if (mod.enemyLvCostDelta) addPill(`elv_${ownLbl}`, "is-debuff", "🔺", `維持 Lv Cost +${mod.enemyLvCostDelta}`);
  if (mod.noBurst) addPill(`nb_${ownLbl}`, "is-debuff", "🚫", "不可發動爆裂");
  if (mod.noMagic) addPill(`nm_${ownLbl}`, "is-debuff", "🚫", "不可使用 Magic");
  if (mod.noHandUse) addPill(`nhu_${ownLbl}`, "is-debuff", "🚫", "不可使用手牌卡牌");
  if (mod.noDeckMill) addPill(`ndm_${ownLbl}`, "is-shield", "🛡️", "卡組不可破棄");
  if (mod.noEndAttackStep) addPill(`nea_${ownLbl}`, "is-debuff", "⚔️", "不可結束攻擊階段");
  if (mod.lifeCannotHitZeroByEffect) addPill(`l0_${ownLbl}`, "is-shield", "🛡️", "效果無法扣血至 0");
  if (mod.skipNextMainStep) addPill(`snm_${ownLbl}`, "is-debuff", "⏭️", "下回合跳過主要階段");
}
if (pills.length) {
  strip.innerHTML = pills.join("");
  strip.classList.toggle("has-battle-lock", Boolean(hasBattleLockBanner));
  strip.classList.remove("hidden");
} else {
  strip.innerHTML = "";
  strip.classList.add("hidden");
}
};
window.getActiveBattleLockedCostsInfo = getActiveBattleLockedCostsInfo;
window.syncBattleLockUI = syncBattleLockUI;

// =========================================================================
// Tier 1: Normalize Structured Effect JSON Step -> Internal Atomic Action
// =========================================================================

function getCardFieldSideSafe(card) {
if (card?.zone?.endsWith("p2")) return "p2";
if (card?.zone?.endsWith("p1")) return "p1";
return card?.owner || "p1";
}

function spawnEffectFloatingBadge(cx, cy, text, bg, border, color) {
if (!text) return;
const b = document.createElement("div");
b.textContent = text;
Object.assign(b.style, {
position: "fixed", left: `${Math.max(84, Math.min(window.innerWidth - 84, cx))}px`,
top: `${Math.max(36, Math.min(window.innerHeight - 36, cy))}px`,
padding: "3px 12px", borderRadius: "2px",
background: bg || "rgba(14,11,9,0.88)", border: `1px solid ${border || "#e0b25b"}`,
color: color || "#fef08a", fontSize: "12px", fontWeight: "900", letterSpacing: "0.08em",
whiteSpace: "nowrap", pointerEvents: "none", zIndex: "16920",
boxShadow: "0 6px 22px rgba(0,0,0,0.88)", transform: "translate(-50%,-50%)"
});
document.body.appendChild(b);
b.animate([
{ transform: "translate(-50%,-40%) scale(0.65)", opacity: 0 },
{ transform: "translate(-50%,-95%) scale(1.12)", opacity: 1, offset: 0.25 },
{ transform: "translate(-50%,-125%) scale(1.02)", opacity: 1, offset: 0.72 },
{ transform: "translate(-50%,-165%) scale(0.92)", opacity: 0 }
], { duration: 760, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" }).onfinish = () => b.remove();
}

function resolveEffectFxCenter(cid, fallbackId) {
const el = (cid && document.getElementById(cid)) || (fallbackId && document.getElementById(fallbackId));
if (!el) return null;
const r = el.getBoundingClientRect();
if (!r.width && !r.height) return null;
return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, el, rect: r };
}

window.playAttackDestroyAnimation = function (cardIds) {
if (!Array.isArray(cardIds)) return;
cardIds.forEach((cid, idx) => {
setTimeout(() => {
const pt = resolveEffectFxCenter(cid);
if (!pt) return;
const { cx, cy, el } = pt;
const curT = el.style.transform || "";
el.animate([
{ transform: `${curT} scale(1.06)`, filter: "brightness(2.2) saturate(1.8)" },
{ transform: `${curT} translate(-6px,3px) scale(0.96)`, filter: "brightness(1.6) hue-rotate(-15deg)", offset: 0.3 },
{ transform: `${curT} translate(5px,-4px) scale(0.86)`, filter: "brightness(2.4)", offset: 0.65 },
{ transform: `${curT} scale(0.72)`, filter: "brightness(0.5)" }
], { duration: 300, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });

// X Cross-Slash beams
[-42, 42].forEach((ang, sIdx) => {
const slash = document.createElement("div");
Object.assign(slash.style, {
position: "fixed", left: `${cx}px`, top: `${cy}px`,
width: "165px", height: "5px", borderRadius: "999px",
background: "linear-gradient(90deg, transparent 0%, #ef4444 26%, #ffffff 50%, #fde047 74%, transparent 100%)",
boxShadow: "0 0 20px 6px rgba(239,68,68,0.95)",
pointerEvents: "none", zIndex: "16898"
});
document.body.appendChild(slash);
slash.animate([
{ transform: `translate(-50%,-50%) rotate(${ang}deg) scaleX(0.1) scaleY(2.2)`, opacity: 0 },
{ transform: `translate(-50%,-50%) rotate(${ang}deg) scaleX(1.15) scaleY(1.1)`, opacity: 1, offset: 0.3 },
{ transform: `translate(-50%,-50%) rotate(${ang}deg) scaleX(1.45) scaleY(0.15)`, opacity: 0 }
], { duration: 360, delay: sIdx * 55, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "both" }).onfinish = () => slash.remove();
});

const ring = document.createElement("div");
Object.assign(ring.style, {
position: "fixed", left: `${cx}px`, top: `${cy}px`,
width: "48px", height: "48px", borderRadius: "50%",
border: "3.5px solid #f87171",
boxShadow: "0 0 36px 12px rgba(239,68,68,0.95), inset 0 0 18px rgba(254,240,138,0.7)",
pointerEvents: "none", zIndex: "16894"
});
document.body.appendChild(ring);
ring.animate([
{ transform: "translate(-50%,-50%) scale(0.35)", opacity: 1 },
{ transform: "translate(-50%,-50%) scale(3.4)", opacity: 0 }
], { duration: 460, easing: "cubic-bezier(0.16, 1, 0.3, 1)" }).onfinish = () => ring.remove();

const flash = document.createElement("div");
Object.assign(flash.style, {
position: "fixed", left: `${cx}px`, top: `${cy}px`,
width: "46px", height: "46px", borderRadius: "50%",
background: "radial-gradient(circle, #ffffff 0%, #fef08a 30%, #ef4444 65%, transparent 100%)",
boxShadow: "0 0 46px 18px rgba(239,68,68,0.95)",
pointerEvents: "none", zIndex: "16895"
});
document.body.appendChild(flash);
flash.animate([
{ transform: "translate(-50%, -50%) scale(0.3)", opacity: 1 },
{ transform: "translate(-50%, -50%) scale(3.8)", opacity: 0 }
], { duration: 460, easing: "cubic-bezier(0.16, 1, 0.3, 1)" }).onfinish = () => flash.remove();

for (let i = 0; i < 20; i++) {
const p = document.createElement("div");
const sz = 5 + Math.random() * 8;
const col = i % 4 === 0 ? "#ffffff" : (i % 3 === 0 ? "#fde047" : (i % 2 === 0 ? "#ef4444" : "#f97316"));
Object.assign(p.style, {
position: "fixed", left: `${cx}px`, top: `${cy}px`,
width: `${sz}px`, height: `${sz}px`, borderRadius: i % 3 === 0 ? "50%" : "2px",
background: col, boxShadow: `0 0 12px 3px ${col}`,
pointerEvents: "none", zIndex: "16896"
});
document.body.appendChild(p);
const ang = (Math.PI * 2 * i) / 20 + (Math.random() - 0.5) * 0.35;
const dist = 55 + Math.random() * 95;
p.animate([
{ transform: "translate(-50%, -50%) scale(1.1) rotate(0deg)", opacity: 1 },
{ transform: `translate(calc(-50% + ${Math.cos(ang) * dist}px), calc(-50% + ${Math.sin(ang) * dist + 14}px)) scale(0.08) rotate(260deg)`, opacity: 0 }
], { duration: 480 + Math.random() * 190, easing: "cubic-bezier(0.16, 1, 0.3, 1)" }).onfinish = () => p.remove();
}
spawnEffectFloatingBadge(cx, cy - 12, "💥 破壞!", "rgba(127,29,29,0.92)", "#f87171", "#fef08a");
}, idx * 70);
});
};

window.playCardEffectFeedbackFx = function (fxType, cardIds, extra = {}) {
const ids = Array.isArray(cardIds) ? cardIds : (cardIds ? [cardIds] : []);
const themes = {
activate: { main: "#fde047", sub: "#ffffff", bg: "rgba(66,32,6,0.9)", text: extra.label || "✨ 效果發動" },
discard: { main: "#ef4444", sub: "#fb923c", bg: "rgba(69,10,10,0.9)", text: extra.label || "🗑️ 捨棄" },
burst_set: { main: "#f87171", sub: "#fde047", bg: "rgba(127,29,29,0.92)", text: extra.label || "🃏 設置爆裂" },
burst_activate: { main: "#f97316", sub: "#fef08a", bg: "rgba(154,52,18,0.94)", text: extra.label || "💥 爆裂發動!" },
bounce: { main: "#38bdf8", sub: "#e0f2fe", bg: "rgba(12,74,110,0.9)", text: extra.label || "🌪️ 返回" },
exhaust: { main: "#60a5fa", sub: "#bae6fd", bg: "rgba(23,37,84,0.9)", text: extra.label || "🌀 疲勞" },
heavy_exhaust: { main: "#c084fc", sub: "#f87171", bg: "rgba(59,7,100,0.92)", text: extra.label || "🌀 重疲勞" },
refresh: { main: "#34d399", sub: "#fef08a", bg: "rgba(6,78,59,0.92)", text: extra.label || "🔄 回復" },
summon: { main: "#fde047", sub: "#38bdf8", bg: "rgba(30,27,75,0.9)", text: extra.label || "✨ 召喚 / 配置" },
exclude: { main: "#a855f7", sub: "#d1d5db", bg: "rgba(31,20,48,0.92)", text: extra.label || "🚫 除外" },
stat_up: { main: "#facc15", sub: "#ffffff", bg: "rgba(66,32,6,0.92)", text: extra.label || "⚡ 強化" },
stat_down: { main: "#f87171", sub: "#fca5a5", bg: "rgba(127,29,29,0.92)", text: extra.label || "📉 弱化" },
draw: { main: "#fde047", sub: "#38bdf8", bg: "rgba(12,74,110,0.9)", text: extra.label || "🃏 抽牌" },
lock: { main: "#ef4444", sub: "#fde047", bg: "rgba(127,29,29,0.92)", text: extra.label || "🚫 戰鬥限制生效" }
};
const th = themes[fxType] || themes.activate;

const targets = ids.length ? ids : [null];
targets.forEach((cid, idx) => {
setTimeout(() => {
const pt = resolveEffectFxCenter(cid, extra.fallbackElId);
if (!pt) return;
const { cx, cy, el } = pt;

if (fxType === "summon") {
const pillar = document.createElement("div");
Object.assign(pillar.style, {
position: "fixed", left: `${cx}px`, top: `${cy}px`,
width: "96px", height: "240px", borderRadius: "999px",
background: `linear-gradient(180deg, transparent 0%, ${th.main}cc 45%, #ffffff 55%, ${th.sub}bb 75%, transparent 100%)`,
boxShadow: `0 0 36px 12px ${th.main}`,
pointerEvents: "none", zIndex: "16885"
});
document.body.appendChild(pillar);
pillar.animate([
{ transform: "translate(-50%,-50%) scaleX(1.25) scaleY(0.2)", opacity: 0 },
{ transform: "translate(-50%,-50%) scaleX(0.95) scaleY(1.15)", opacity: 0.95, offset: 0.35 },
{ transform: "translate(-50%,-50%) scaleX(0.15) scaleY(1.4)", opacity: 0 }
], { duration: 520, easing: "cubic-bezier(0.16, 1, 0.3, 1)" }).onfinish = () => pillar.remove();
}

const ringCount = (fxType === "heavy_exhaust" || fxType === "burst_activate" || fxType === "refresh") ? 2 : 1;
for (let rIdx = 0; rIdx < ringCount; rIdx++) {
const ring = document.createElement("div");
const col = rIdx === 0 ? th.main : th.sub;
Object.assign(ring.style, {
position: "fixed", left: `${cx}px`, top: `${cy}px`,
width: "46px", height: "46px", borderRadius: "50%",
border: `${rIdx === 0 ? 3 : 2}px solid ${col}`,
boxShadow: `0 0 26px 8px ${col}`,
pointerEvents: "none", zIndex: String(16888 + rIdx)
});
document.body.appendChild(ring);
const startScale = fxType === "exclude" ? 2.6 : 0.35;
const endScale = fxType === "exclude" ? 0.15 : (2.9 + rIdx * 0.65);
ring.animate([
{ transform: `translate(-50%,-50%) scale(${startScale})`, opacity: 0.95 },
{ transform: `translate(-50%,-50%) scale(${endScale})`, opacity: 0 }
], { duration: 440 + rIdx * 90, delay: rIdx * 70, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "both" }).onfinish = () => ring.remove();
}

const pCount = fxType === "activate" ? 10 : (fxType === "burst_activate" ? 22 : 14);
for (let i = 0; i < pCount; i++) {
const sp = document.createElement("div");
const sz = 4 + Math.random() * 6;
const col = i % 3 === 0 ? "#ffffff" : (i % 2 === 0 ? th.main : th.sub);
Object.assign(sp.style, {
position: "fixed", left: `${cx}px`, top: `${cy}px`,
width: `${sz}px`, height: `${sz}px`,
borderRadius: i % 2 === 0 ? "50%" : "2px",
background: col, boxShadow: `0 0 10px 2px ${col}`,
pointerEvents: "none", zIndex: "16892"
});
document.body.appendChild(sp);
const ang = (Math.PI * 2 * i) / pCount + (Math.random() - 0.5) * 0.3;
const dist = 42 + Math.random() * 64;
const driftY = fxType === "refresh" || fxType === "bounce" ? -28 : (fxType === "discard" ? 18 : 0);
const fromX = fxType === "exclude" ? Math.cos(ang) * dist : 0;
const fromY = fxType === "exclude" ? Math.sin(ang) * dist : 0;
const toX = fxType === "exclude" ? 0 : Math.cos(ang) * dist;
const toY = fxType === "exclude" ? 0 : Math.sin(ang) * dist + driftY;
sp.animate([
{ transform: `translate(calc(-50% + ${fromX}px), calc(-50% + ${fromY}px)) scale(1.1)`, opacity: 1 },
{ transform: `translate(calc(-50% + ${toX}px), calc(-50% + ${toY}px)) scale(0.1)`, opacity: 0 }
], { duration: 420 + Math.random() * 180, easing: "cubic-bezier(0.16, 1, 0.3, 1)" }).onfinish = () => sp.remove();
}

if (el && el.classList.contains("card")) {
const curT = el.style.transform || "";
if (fxType === "discard" || fxType === "heavy_exhaust" || fxType === "stat_down") {
el.animate([
{ transform: `${curT} translate(-5px, 2px) scale(1.04)`, filter: "brightness(1.8)" },
{ transform: `${curT} translate(5px, -2px) scale(0.96)`, filter: "brightness(1.3)", offset: 0.45 },
{ transform: `${curT} scale(1)`, filter: "brightness(1)" }
], { duration: 280, easing: "ease-out" });
} else if (fxType === "activate" || fxType === "refresh" || fxType === "stat_up" || fxType === "summon") {
el.animate([
{ transform: `${curT} scale(1)`, filter: "brightness(1)" },
{ transform: `${curT} scale(1.1)`, filter: "brightness(1.95)", offset: 0.35 },
{ transform: `${curT} scale(1)`, filter: "brightness(1)" }
], { duration: 360, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
}
}
if (idx === 0) spawnEffectFloatingBadge(cx, cy - 16, th.text, th.bg, th.main, "#fff");
}, idx * 75);
});
};

function broadcastEffectFx(fxType, cardIds, extra = {}) {
const ids = Array.isArray(cardIds) ? cardIds : (cardIds ? [cardIds] : []);
window.playCardEffectFeedbackFx(fxType, ids, extra);
const ts = Math.max(Date.now(), (gameState.lastActionEffect?.timestamp || 0) + 1);
gameState.lastActionEffect = { type: "effectFx", fxType, cardIds: ids, extra, timestamp: ts };
lastSeenActionEffectTime = ts;
}

let activeBoardPick = null;
const oaEffectQueue = [];

window.cancelPendingHandPick = function () {
gameState.pendingHandPick = null;
document.getElementById("oa-opponent-hand-pick-modal")?.classList.add("hidden");
updateRoomState();
};

function renderPendingHandPickModal() {
const modal = document.getElementById("oa-opponent-hand-pick-modal");
const titleEl = document.getElementById("oa-hand-pick-title");
const desc = document.getElementById("oa-hand-pick-desc");
const grid = document.getElementById("oa-hand-pick-grid");
const actionsEl = document.getElementById("oa-hand-pick-actions");
const req = gameState.pendingHandPick;
if (!modal || !desc || !grid || !actionsEl) return;
if (!req) {
modal.classList.add("hidden");
return;
}
const myView = gameState.viewMode;
const isHandPickPrivate = req.mode !== "field_to_openhand";
const isTargetViewer = isHandPickPrivate
? ((myView === "P1" && req.targetOwner === "p1") || (myView === "P2" && req.targetOwner === "p2"))
: ((myView === "P1" && req.targetOwner === "p1")
|| (myView === "P2" && req.targetOwner === "p2")
|| (myView === "SPECTATOR")
|| (!window.currentRoomCode));
if (!isTargetViewer) {
modal.classList.add("hidden");
return;
}

grid.innerHTML = "";
actionsEl.innerHTML = "";

if (req.mode === "field_to_openhand") {
if (titleEl) titleEl.textContent = "✋ 效果處理：選擇場上卡牌放置至手元區";
const candidates = Object.values(gameState.cards).filter(fc => fc.owner === req.targetOwner && fc.zone === `field-${req.targetOwner}` && !fc.isFaceDown && !fc.isSoulState && !fc.braveHostId && !fc.adventHostId && /spirit|ultimate|brave/i.test(lookupCatalog(fc)?.type || ""));
if (!candidates.length) {
gameState.pendingHandPick = null;
modal.classList.add("hidden");
updateRoomState();
return;
}
const maxN = Math.min(req.maxTargets || 3, candidates.length);
desc.textContent = `${req.sourceOwner.toUpperCase()} 發動「${req.cardName}」效果：請 ${req.targetOwner.toUpperCase()} 自行選擇最多 ${maxN} 張 Spirit/Ultimate 放置到手元區（Core 將歸還預備區）。`;
const picked = new Set();
const confirmBtn = document.createElement("button");
confirmBtn.type = "button";
confirmBtn.className = "oa-btn-exhaust";
confirmBtn.disabled = true;
const syncBtn = () => {
confirmBtn.disabled = picked.size === 0;
confirmBtn.textContent = `✋ 確認放置到手元區 (${picked.size}/${maxN})`;
};
syncBtn();

candidates.forEach(fc => {
const fData = lookupCatalog(fc);
const fImg = fc.imgBase64 || cardImageCache[fc.id] || fData?.image || "";
const fBP = typeof window.getCardEffectiveLvAndBp === "function" ? (window.getCardEffectiveLvAndBp(fc)?.bp || 0) : 0;
const fLv = getCardCurrentLvForAttack(fc, fData);
const fCost = fData?.cost != null && fData?.cost !== "" ? `Cost ${fData.cost}` : "";
const tile = document.createElement("button");
tile.type = "button";
tile.className = "oa-target-card";
tile.style.position = "relative";
tile.innerHTML =
`<div class="oa-target-img" style="${fImg ? `background-image:url('${fImg}')` : ""}"></div>` +
`<div class="oa-target-bp">${fCost ? `${fCost} · ` : ""}Lv${fLv} / BP ${fBP}</div>` +
`<div class="text-[10px] text-[#dcd6cc] truncate w-full text-center">${escapeHtmlSimple(fData?.name || fc.catalogNumber || "")}</div>`;
if (typeof window.attachBsInspectButton === "function") window.attachBsInspectButton(tile, fc);
tile.onclick = () => {
if (picked.has(fc.id)) {
picked.delete(fc.id);
tile.classList.remove("selected-exhaust");
} else {
if (picked.size >= maxN) {
const first = picked.values().next().value;
picked.delete(first);
grid.querySelectorAll(".selected-exhaust")[0]?.classList.remove("selected-exhaust");
}
picked.add(fc.id);
tile.classList.add("selected-exhaust");
}
syncBtn();
};
grid.appendChild(tile);
});

confirmBtn.onclick = () => {
const ids = [...picked];
if (!ids.length) return;
gameState.pendingHandPick = null;
modal.classList.add("hidden");
ids.forEach(cid => {
if (gameState.cards[cid]) moveCardToZone(cid, `zone-openhand-${req.targetOwner}`);
});
updateAllUI();
updateRoomState();

};
actionsEl.appendChild(confirmBtn);
actionsEl.classList.remove("hidden");
modal.classList.remove("hidden");
return;
}

if (titleEl) titleEl.textContent = "✋ 效果處理：選擇手牌放置至手元區";
actionsEl.classList.add("hidden");
const handCards = Object.values(gameState.cards).filter(c => c.owner === req.targetOwner && c.zone === `hand-${req.targetOwner}`);
if (!handCards.length) {
gameState.pendingHandPick = null;
modal.classList.add("hidden");
updateRoomState();
return;
}
desc.textContent = `${req.sourceOwner.toUpperCase()} 發動「${req.cardName}」效果：請 ${req.targetOwner.toUpperCase()} 選擇 1 張手牌放置到手元區。`
+ (req.followUp ? `（若該張為 Cost ${req.followUp.maxCost} 或以下，${req.sourceOwner.toUpperCase()} 計數值將 +${req.followUp.countAdd}）` : "");
handCards.forEach(hc => {
const hData = lookupCatalog(hc);
const hImg = hc.imgBase64 || cardImageCache[hc.id] || hData?.image || "";
const hCost = hData?.cost != null && hData?.cost !== "" ? Number(hData.cost) : null;
const tile = document.createElement("button");
tile.type = "button";
tile.className = "oa-target-card";
tile.style.position = "relative";
tile.innerHTML =
`<div class="oa-target-img" style="${hImg ? `background-image:url('${hImg}')` : ""}"></div>` +
`<div class="oa-target-bp">${hCost != null ? `Cost ${hCost}` : "Cost —"}</div>` +
`<div class="text-[10px] text-[#dcd6cc] truncate w-full text-center">${escapeHtmlSimple(hData?.name || hc.catalogNumber || "")}</div>`;
if (typeof window.attachBsInspectButton === "function") window.attachBsInspectButton(tile, hc);
tile.onclick = () => {
const curReq = gameState.pendingHandPick;
gameState.pendingHandPick = null;
modal.classList.add("hidden");
moveCardToZone(hc.id, `zone-openhand-${req.targetOwner}`);
if (curReq?.followUp && hCost != null && hCost <= curReq.followUp.maxCost) {
updateCounter(`${curReq.sourceOwner}_count`, curReq.followUp.countAdd);
showNotice(`置於手元區的卡牌為 Cost ${hCost}（≤ ${curReq.followUp.maxCost}），${curReq.sourceOwner.toUpperCase()} 計數值 +${curReq.followUp.countAdd}！`);
} else if (curReq?.followUp) {
updateRoomState();
showNotice(`置於手元區的卡牌為 ${hCost != null ? `Cost ${hCost}` : "未知費用"}，未滿足 Cost ${curReq.followUp.maxCost} 或以下條件。`);
} else {
updateRoomState();
}

};
grid.appendChild(tile);
});
modal.classList.remove("hidden");
}


function downloadJsonFileSimple(filename, payload) {
const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
const url = URL.createObjectURL(blob);
const a = document.createElement("a");
a.href = url; a.download = filename;
document.body.appendChild(a); a.click(); document.body.removeChild(a);
setTimeout(() => URL.revokeObjectURL(url), 4000);
}

window.exportCatalogStructuredEffectsSnapshot = async function () {
await ensureCatalogData(false);
const list = (catalogEntries || []).filter(Boolean);
if (!list.length) return showNotice("卡池內目前沒有任何卡片資料。");
const payload = {
app: "BS_CLOUD_AST_SNAPSHOT",
version: 28,
engineVersion: window.BS_APP_VERSION || "7.4.3.6",
exportedAt: new Date().toISOString(),
count: list.length,
cards: list.map(c => ({
number: c.number, name: c.name, type: c.type || "", cost: c.cost,
attribute: c.attribute || "", family: c.family || "", effect: c.effect || "",
structuredEffects: Array.isArray(c.structuredEffects) ? c.structuredEffects : []
}))
};
const fname = `BS_雲端結構化效果快照_${new Date().toISOString().slice(0, 10)}.json`;
downloadJsonFileSimple(fname, payload);
showNotice(`📤 已匯出「${fname}」（共 ${list.length} 張卡的結構化效果 AST，純文字不含圖片）！`);
};

window.exportCatalogEffectsList = async function () {
await ensureCatalogData(false);
const withEff = catalogEntries.filter(c => c && c.effect && String(c.effect).trim());
const missing = withEff.filter(c => !Array.isArray(c.structuredEffects) || !c.structuredEffects.length);
const list = missing.length ? missing : withEff;
if (!list.length) return showNotice("卡池內目前沒有任何帶有效果文字的卡片。");
const payload = {
app: "BS_EFFECTS_EXPORT",
version: 1,
scope: "catalog",
exportedAt: new Date().toISOString(),
count: list.length,
cards: list.map(c => ({
number: c.number, name: c.name, type: c.type || "", attribute: c.attribute || "",
cost: c.cost, levels: c.levels || [], oc: c.oc || null, effect: c.effect
}))
};
const fname = `BS_卡池效果清單_${new Date().toISOString().slice(0, 10)}.json`;
downloadJsonFileSimple(fname, payload);
showNotice(`已匯出「${fname}」（共 ${list.length} 張卡，純文字不含圖片）。轉換成 structuredEffects JSON 後即可點「⚡ 導入結構化效果」批次寫入！`);
};

window.exportDeckEffectsList = async function (deckId) {
if (!deckId) return showNotice("找不到目前的卡組。");
await ensureCatalogData(false);
let deck = await getDeckFromVaultDB(deckId);
if (window.globalCloudDecksCache?.[deckId] && window.fetchGlobalDeckEntriesFromCloud) {
deck = (await window.fetchGlobalDeckEntriesFromCloud(deckId)) || deck;
}
if (!deck) return showNotice("找不到卡組資料。");
const entries = getDeckEntriesFromRecord(deck);
const seen = new Set();
const cards = [];
entries.forEach(en => {
const cat = lookupCatalog(en);
if (!cat || !cat.effect || seen.has(cat.number)) return;
seen.add(cat.number);
cards.push({
number: cat.number, name: cat.name, type: cat.type || "", attribute: cat.attribute || "",
cost: cat.cost, levels: cat.levels || [], oc: cat.oc || null, effect: cat.effect
});
});
if (!cards.length) return showNotice("此卡組內沒有已導入卡池且具效果文字的卡片。");
const safeName = String(deck.name || "deck").replace(/[\\/:*?"<>|]/g, "_").slice(0, 40);
const fname = `BS_卡組效果清單_${safeName}.json`;
downloadJsonFileSimple(fname, {
app: "BS_EFFECTS_EXPORT", version: 1, scope: "deck", deckName: deck.name,
exportedAt: new Date().toISOString(), count: cards.length, cards
});
showNotice(`已匯出「${fname}」（共 ${cards.length} 張卡，純文字不含圖片）。`);
};

window.isCardCustomEdited = function (cardData) {
return Boolean(Array.isArray(cardData?.structuredEffects) && cardData.structuredEffects.some(e => e && e.customEdited));
};

window.filterProtectedStructuredImport = function (items, existingByNum, opts = {}) {
const keepCustom = opts.keepCustom !== false;
const list = Array.isArray(items) ? items : [];
const map = existingByNum instanceof Map ? existingByNum : new Map();
const matched = list.filter(x => x && x.number && Array.isArray(x.structuredEffects) && map.has(String(x.number).trim().toUpperCase()));
const conflicts = matched.filter(x => window.isCardCustomEdited(map.get(String(x.number).trim().toUpperCase())));
if (!keepCustom || !conflicts.length) {
return { matched, toWrite: matched, conflicts, skippedCustom: [] };
}
const skipSet = new Set(conflicts.map(x => String(x.number).trim().toUpperCase()));
const toWrite = matched.filter(x => !skipSet.has(String(x.number).trim().toUpperCase()));
return { matched, toWrite, conflicts, skippedCustom: conflicts };
};

window.importStructuredEffectsFile = async function (event, source) {
const file = event.target.files && event.target.files[0];
event.target.value = "";
if (!file) return;
try {
const raw = JSON.parse(await file.text());
let items = [];
if (Array.isArray(raw)) {
items = raw;
} else if (Array.isArray(raw?.cards)) {
items = raw.cards;
} else if (raw && typeof raw === "object") {
items = Object.entries(raw).map(([number, structuredEffects]) => ({ number, structuredEffects }));
}
items = items.filter(x => x && x.number && Array.isArray(x.structuredEffects));
if (!items.length) throw new Error("檔案中找不到有效的 structuredEffects 資料。");
await ensureCatalogData(false);
const existingByNum = new Map(catalogEntries.map(c => [c.number, c]));
const previewSplit = window.filterProtectedStructuredImport(items, existingByNum, { keepCustom: true });
if (!previewSplit.matched.length) throw new Error("匯入的卡號皆不在目前卡池中，請先匯入卡片資料。");
let matched = previewSplit.matched;
let skippedCustomCount = 0;
if (previewSplit.conflicts.length > 0) {
const conflictNames = previewSplit.conflicts.slice(0, 6).map(x => String(x.number).trim().toUpperCase()).join("、") + (previewSplit.conflicts.length > 6 ? "…" : "");
const keepCustom = confirm(
`🛡️ 偵測到卡池中有 ${previewSplit.conflicts.length} 張你在「🛠️ 效果編輯器」手動修改過的卡片（${conflictNames}）。\n\n` +
`按「確定」：保留這 ${previewSplit.conflicts.length} 張手動修改卡，只導入其餘 ${previewSplit.toWrite.length} 張（建議）。\n` +
`按「取消」：全部覆寫為匯入檔案的內容。`
);
const applied = window.filterProtectedStructuredImport(items, existingByNum, { keepCustom });
matched = applied.toWrite;
skippedCustomCount = applied.skippedCustom.length;
if (!matched.length) {
showNotice(`🛡️ 已保留全部 ${skippedCustomCount} 張手動修改卡，本次無需覆寫任何卡片。`);
return;
}
}

if (window.BSRefinedTracker) {
  const deckTag = String(raw?.deck || (Number(raw?.version || 0) >= 28 ? "v28" : "已導入"));
  window.BSRefinedTracker.markMany(matched.map(x => x.number), deckTag);
  if (typeof deckVaultLocalMeta !== "undefined") deckVaultLocalMeta = null;
}
const cloud = await catalogCloud();
if (source === "catalog") catalogStatus(`正在批次寫入 ${matched.length} 張結構化效果${skippedCustomCount ? `（已保留 ${skippedCustomCount} 張手動編輯卡）` : ""}…`);
let importedVer = Number(raw?.version || 0) || null;
if (!importedVer && file?.name) {
const fm = file.name.match(/v(\d+)/i);
if (fm) importedVer = Number(fm[1]) || null;
}
const res = await cloud.batchPatchStructuredEffects(matched, (done, total) => {
if (source === "catalog") catalogStatus(`正在寫入結構化效果 (${done}/${total})…`);
}, importedVer ? { version: importedVer } : null);
if (res?.updatedMap) {
for (const c of catalogEntries) {
const p = res.updatedMap.get(c.number);
if (p) {
c.structuredEffects = p.structuredEffects;
c.revision = p.revision;
delete c.__bs5CompiledCache;
}
}
}
await indexCatalogImages();
if (typeof window.updateCatalogEffectsVersionUI === "function") window.updateCatalogEffectsVersionUI();
if (source === "catalog") {
renderCardDatabase();
catalogStatus(`共 ${catalogEntries.length} 張卡片（已批次更新 ${res.count} 張結構化效果${importedVer ? ` · v${importedVer}` : ""}）`);
}
showNotice(`導入成功！已批次寫入 ${res.count} 張卡片的結構化效果${importedVer ? `（效果庫版本 v${importedVer}）` : ""}並同步至雲端。`);
} catch (err) {
console.error("Import structuredEffects failed:", err);
showNotice("導入結構化效果失敗：" + (err.message || "請確認 JSON 格式正確。"));
}
};


const baseDeclareAttackForOnAttack = window.declareAttackBattle;
if (typeof baseDeclareAttackForOnAttack === "function") {
window.declareAttackBattle = function (attackerId) {
const res = baseDeclareAttackForOnAttack(attackerId);
if ((gameState.currentPhase || "") === "ATTACK" && !(window.isFullManualMode && window.isFullManualMode())) {
applyAutoBattleRestrictionsForAttack(attackerId);
setTimeout(() => window.triggerOnAttackEffects(attackerId), 120);
}
return res;
};
}
const baseSelectBlockerForEffect = window.selectBattleBlocker;
if (typeof baseSelectBlockerForEffect === "function") {
window.selectBattleBlocker = function (blockerId) {
if (!isSyncing && gameState.activeBattle && !(window.isFullManualMode && window.isFullManualMode())) {
const blocker = gameState.cards[blockerId];
const unblk = blocker ? getActiveBattleRestrictionsForPlayer(blocker.owner, "unblockable") : [];
if (unblk.length) {
showNotice(`🚫 受到「${unblk[0].sourceName}」效果影響：這次戰鬥期間無法進行防禦！`);
return;
}
}
const res = baseSelectBlockerForEffect(blockerId);
if (!isSyncing && (gameState.currentPhase || "") === "ATTACK" && !(window.isFullManualMode && window.isFullManualMode())) {
setTimeout(() => window.triggerCardEffects(blockerId, "ON_BLOCK"), 140);
}
return res;
};
}
const baseUseMagicForBattleTax = window.useMagicCard;
if (typeof baseUseMagicForBattleTax === "function") {
window.useMagicCard = function (cardId) {
const c = gameState.cards[cardId];
if (c && !isSyncing) {
const ok = checkAndHandleMagicBattleTax(c, () => baseUseMagicForBattleTax(cardId));
if (!ok) return;
}
return baseUseMagicForBattleTax(cardId);
};
}

const baseMoveForBattleLock = moveCardToZone;
moveCardToZone = function (id, zone, options = {}) {
const card = gameState.cards[id];
if (card && !isSyncing && !(window.isFullManualMode && window.isFullManualMode())) {
const fromUseZone = /^(hand-|zone-openhand-|zone-burst-)/.test(card.zone || "");
const zStr = String(zone || "");
const isMagic = /magic|マジック/i.test(lookupCatalog(card)?.type || "");
const isTryingToUse = zStr.startsWith("field-") || zStr.startsWith("zone-god-") || (isMagic && zStr.startsWith("zone-trash-"));
if (fromUseZone && isTryingToUse && !window.__bsBypassBattleTax) {
const fromBurst = String(card.zone || "").startsWith("zone-burst-");
if (fromBurst) {
const nb = getActiveBattleRestrictionsForPlayer(card.owner, "no_burst");
if (nb.length) {
showNotice(`🚫 受到「${nb[0].sourceName}」效果影響：這次戰鬥期間不可發揮爆裂效果！`);
return;
}
}
if (isMagic) {
const ok = checkAndHandleMagicBattleTax(card, () => moveCardToZone(id, zone, options));
if (!ok) return;
} else {
const blk = isCardBlockedByBattleLock(card);
if (blk) {
showNotice(`🚫 受到「${blk.sourceName}」效果影響：這次戰鬥期間不可使用與手元區相同 Cost（Cost ${blk.cost}）的卡牌！`);
return;
}
}
}
}
const prevZoneBeforeSummon = card ? String(card.zone || "") : "";
const fromZoneKey = prevZoneBeforeSummon.startsWith("zone-trash-") ? "trash"
: (prevZoneBeforeSummon.startsWith("zone-openhand-") ? "openhand"
: (prevZoneBeforeSummon.startsWith("hand-") ? "hand"
: (prevZoneBeforeSummon.startsWith("zone-burst-") ? "burst"
: (prevZoneBeforeSummon.startsWith("deck-") ? "deck" : ""))));
const preLeaveLv = (card && prevZoneBeforeSummon.startsWith("field-") && !card.isFaceDown && !card.isSoulState)
? getCardCurrentLvForAttack(card, lookupCatalog(card))
: 0;
const preLeaveBP = (card && prevZoneBeforeSummon.startsWith("field-") && !card.isFaceDown && !card.isSoulState && typeof window.getCardEffectiveLvAndBp === "function")
? (window.getCardEffectiveLvAndBp(card)?.bp || 0)
: 0;
const res = baseMoveForBattleLock(id, zone, options);
const actualZoneAfterMove = card ? String(card.zone || "") : "";
if (card && (prevZoneBeforeSummon.startsWith("field-") || prevZoneBeforeSummon.startsWith("zone-god-")) && !actualZoneAfterMove.startsWith("field-") && !actualZoneAfterMove.startsWith("zone-god-") && gameState.usedEffectsTurn) {
  const cardMarker = `|card|${card.id}|`;
  for (const k of Object.keys(gameState.usedEffectsTurn)) {
    if (k.includes(cardMarker)) delete gameState.usedEffectsTurn[k];
  }
}
if (card && !isSyncing && !window.__bsSandboxSilent && !(window.isFullManualMode && window.isFullManualMode()) && actualZoneAfterMove === String(zone || "") && !card.isFaceDown && !card.isSoulState) {
if (actualZoneAfterMove.startsWith("field-") && !prevZoneBeforeSummon.startsWith("field-")) {
const isNex = typeof window.isNexusCard === "function" && window.isNexusCard(card);
if (window.__bsManifestingCardId === id) {
setTimeout(() => {
const fireManifestNow = () => {
if (isNex && window.BSGameBus && typeof window.BSGameBus.emitBatch === "function") {
window.BSGameBus.emitBatch([
{ event: "AFTER_MANIFEST", payload: { cardId: id, owner: card.owner, fromZone: fromZoneKey } },
{ event: "AFTER_DEPLOY", payload: { cardId: id, owner: card.owner, fromZone: fromZoneKey } },
{ event: "AFTER_ALLY_DEPLOY", payload: { cardId: id, owner: card.owner } },
{ event: "AFTER_ALLY_PLAY_OR_TURN", payload: { cardId: id, owner: card.owner } }
]);
} else {
window.triggerCardEffects(id, "ON_MANIFEST", { fromZone: fromZoneKey });
}
};
if (!isNex && typeof window.promptSummonCorePlacement === "function") {
window.promptSummonCorePlacement(id, fireManifestNow, { isManifest: true });
} else {
fireManifestNow();
}
}, 580);
} else if (isNex) {
setTimeout(() => window.triggerCardEffects(id, "ON_DEPLOY", { fromZone: fromZoneKey }), 240);
} else {
setTimeout(() => {
const fireSummonNow = () => window.triggerCardEffects(id, "ON_SUMMON", { fromZone: fromZoneKey });
if (typeof window.promptSummonCorePlacement === "function") {
window.promptSummonCorePlacement(id, fireSummonNow, { isManifest: false });
} else {
fireSummonNow();
}
}, 240);
}
} else if (actualZoneAfterMove.startsWith("zone-god-") && !prevZoneBeforeSummon.startsWith("zone-god-")) {
setTimeout(() => window.triggerCardEffects(id, "ON_DEPLOY", { fromZone: fromZoneKey }), 240);
} else if (!options?.suppressDestroyEvent && prevZoneBeforeSummon.startsWith("field-") && actualZoneAfterMove.startsWith("zone-trash-")) {
const wasNex = typeof window.isNexusCard === "function" && window.isNexusCard(card);
const destroyedSide = prevZoneBeforeSummon.endsWith("p2") ? "p2" : "p1";
setTimeout(() => {
if (window.BSGameBus && typeof window.BSGameBus.emitBatch === "function") {
const evs = [
{ event: "AFTER_CARD_DESTROYED", payload: { cardId: id, owner: destroyedSide, overrideLv: Math.max(1, preLeaveLv), destroyedBP: preLeaveBP, destroyedType: wasNex ? "nexus" : "spirit" } }
];
if (wasNex) {
evs.push({ event: "AFTER_OWN_NEXUS_DESTROYED", payload: { cardId: id, owner: destroyedSide } });
} else {
evs.push({ event: "AFTER_ENEMY_DESTROYED", payload: { cardId: id, owner: destroyedSide, destroyedBP: preLeaveBP, destroyedCount: 1, destroyedType: "spirit" } });
}
window.BSGameBus.emitBatch(evs);
} else {
window.triggerCardEffects(id, "ON_DESTROY", { overrideLv: Math.max(1, preLeaveLv), destroyedBP: preLeaveBP });
}
}, 280);
}
}
return res;
};

if (typeof combineBrave === "function") {
const baseBraveForLock = combineBrave;
combineBrave = function (cardId, hostId) {
const card = gameState.cards[cardId];
if (card && !(window.isFullManualMode && window.isFullManualMode()) && /^(hand-|zone-openhand-)/.test(card.zone || "")) {
const blk = isCardBlockedByBattleLock(card);
if (blk) {
showNotice(`🚫 受到「${blk.sourceName}」效果影響：這次戰鬥期間不可使用與手元區相同 Cost（Cost ${blk.cost}）的卡牌！`);
return false;
}
}
return baseBraveForLock(cardId, hostId);
};
}

const baseFlipForNoBurst = flipCardFace;
if (typeof baseFlipForNoBurst === "function") {
flipCardFace = function (id, keepPreview) {
const c = gameState.cards[id];
if (c && !isSyncing && c.isFaceDown && String(c.zone || "").startsWith("zone-burst-")) {
const nb = getActiveBattleRestrictionsForPlayer(c.owner, "no_burst");
if (nb.length) {
showNotice(`🚫 受到「${nb[0].sourceName}」效果影響：這次戰鬥期間不可發動爆裂！`);
return;
}
}
return baseFlipForNoBurst(id, keepPreview);
};
}
// =========================================================================
// Catalog Effects Version Detector (v15+)
// =========================================================================
window.detectCatalogEffectsVersion = function () {
const entries = Array.isArray(catalogEntries) ? catalogEntries : [];
const structuredCards = entries.filter(c => Array.isArray(c?.structuredEffects) && c.structuredEffects.length > 0);
const metaVer = Number(window.catalogMetaInfo?.effectsVersion || 0) || null;
let inferredVer = null;
if (structuredCards.length > 0) {
let maxSchema = 0, hasV17 = false, hasV16 = false, hasV15 = false, hasV14 = false, hasV13 = false, hasV12 = false;
for (const c of structuredCards) {
for (const b of c.structuredEffects) {
const trig = String(b.trigger || "");
const scVer = Number(b.schema || 0); if (scVer > maxSchema) maxSchema = scVer; if (scVer >= 17 || b.kind) hasV17 = true;
if (b.repeatOnCount) hasV16 = true;
if (trig === "ON_BURST") hasV15 = true;
if (trig === "ON_ATTACK_STEP_START" || trig === "PASSIVE_BATTLE") hasV14 = true;
if (trig === "ON_OWN_NEXUS_DESTROY") hasV13 = true;
for (const s of (b.steps || [])) {
const op = String(s.op || "");
if (s.condition?.reqFamilyColors || s.reqFamilyColors) hasV16 = true;
if (s.pickSlots || op === "ADD_SYMBOL" || op === "SET_SYMBOL" || op === "DRAW_TO_HAND") hasV15 = true;
if (op === "BATTLE_RESTRICTION" || s.dependsOnPrev) hasV14 = true;
if (s.countUpgrade) hasV13 = true;
if (op === "REVEAL_DECK") hasV12 = true;
}
}
}
inferredVer = maxSchema >= 17 ? maxSchema : (hasV17 ? 17 : (hasV16 ? 16 : (hasV15 ? 15 : (hasV14 ? 14 : (hasV13 ? 13 : (hasV12 ? 12 : 10))))));
}
const version = Math.max(metaVer || 0, inferredVer || 0) || null;
return {
version,
source: metaVer ? (window.catalogMetaInfo?.source || "cloud") : (inferredVer ? "auto" : "none"),
structuredCount: structuredCards.length,
totalCount: entries.length,
updatedAt: Number(window.catalogMetaInfo?.effectsUpdatedAt || 0)
};
};

window.updateCatalogEffectsVersionUI = function () {
const info = window.detectCatalogEffectsVersion();
const topBadge = document.getElementById("top-catalog-eff-ver");
const dbBadge = document.getElementById("card-db-effects-ver-badge");
const verText = info.version ? `v${info.version}` : "未導入";
if (topBadge) {
if (info.version) {
topBadge.textContent = verText;
topBadge.classList.remove("hidden");
topBadge.title = `目前卡池結構化效果庫版本：${verText}（已結構化 ${info.structuredCount}/${info.totalCount} 張）`;
} else {
topBadge.classList.add("hidden");
}
}
if (dbBadge) {
const srcLabel = info.source === "cloud" ? "雲端同步" : (info.source === "cache" ? "本機快取" : (info.source === "auto" ? "自動偵測" : "尚未導入"));
dbBadge.textContent = info.version
? `⚡ 效果庫 ${verText}（${info.structuredCount}/${info.totalCount} 張 · ${srcLabel}）`
: `⚡ 效果庫：尚未導入結構化效果（0/${info.totalCount} 張）`;
if (info.updatedAt > 0) {
dbBadge.title = `最後更新：${new Date(info.updatedAt).toLocaleString("zh-HK", { hour12: false })}`;
}
}
};
setTimeout(() => window.updateCatalogEffectsVersionUI && window.updateCatalogEffectsVersionUI(), 600);

// =========================================================================
// BURST Auto-Detect System (Local-Player-Only Glow + Click-to-Activate)
// =========================================================================
const readyBurstCards = new Map();

function isBurstGlowVisibleToLocal(owner) {
const vm = gameState.viewMode || "SPECTATOR";
if (vm === "SPECTATOR") return true;
return (vm === "P1" && owner === "p1") || (vm === "P2" && owner === "p2");
}

function getCardBurstConditions(card, data) {
const conds = new Set();
if (!data) return conds;
if (Array.isArray(data.structuredEffects)) {
for (const b of data.structuredEffects) {
if (b && (String(b.trigger || "").toUpperCase() === "ON_BURST" || (Array.isArray(b.events) && b.events.includes("ON_BURST")))) {
if (b.burstCondition) conds.add(String(b.burstCondition).toUpperCase());
if (Array.isArray(b.burstConditions)) b.burstConditions.forEach(x => x && conds.add(String(x).toUpperCase()));
}
}
}
const eff = String(data.effect || "").normalize("NFKC");
const bm = eff.match(/【(?:爆裂|バースト)[：:]([^】]+)】/);
if (bm) {
const condTxt = bm[1];
if (/生命值(?:削減|減少)|ライフ減少/.test(condTxt)) conds.add("LIFE_REDUCED");
if (/對手[^】]*召喚[^】]*煌臨|對手[^】]*煌臨[^】]*召喚/.test(condTxt)) conds.add("OPP_SUMMON_OR_ADVENT_EFFECT");
else if (/對手[^】]*煌臨/.test(condTxt)) conds.add("OPP_ADVENT_EFFECT");
else if (/對手[^】]*召喚[^】]*配置|對手[^】]*配置[^】]*召喚/.test(condTxt)) conds.add("OPP_SUMMON_OR_DEPLOY_EFFECT");
else if (/對手[^】]*配置/.test(condTxt)) conds.add("OPP_DEPLOY_EFFECT");
else if (/對手[^】]*召喚/.test(condTxt)) conds.add("OPP_SUMMON_EFFECT");
if (/自己.*Spirit.*(?:消滅|破壞)|自己.*スピリット.*破壊/.test(condTxt)) conds.add("OWN_SPIRIT_DESTROYED");
if (/自己.*Spirit.*移離場上|フィールドを離れた/.test(condTxt)) conds.add("OWN_SPIRIT_LEFT_FIELD");
if (/對手.*攻擊後|アタック後/.test(condTxt)) conds.add("OPP_ATTACK");
if (/對手手牌.*增加|手札が増えた/.test(condTxt)) conds.add("OPP_HAND_INCREASED");
}
if (/自己的Spirit被阻擋時.*(?:設置中|立刻).*發動/.test(eff)) {
conds.add("OWN_SPIRIT_BLOCKED");
}
return conds;
}

window.burstConditionMatchesEvent = burstConditionMatchesEvent;
function burstConditionMatchesEvent(condSet, eventType) {
if (condSet.has("ANY")) return true;
if (eventType === "LIFE_REDUCED") return condSet.has("LIFE_REDUCED");
if (eventType === "OPP_SUMMON_EFFECT") return condSet.has("OPP_SUMMON_EFFECT") || condSet.has("OPP_SUMMON_OR_ADVENT_EFFECT") || condSet.has("OPP_SUMMON_OR_DEPLOY_EFFECT");
if (eventType === "OPP_ADVENT_EFFECT") return condSet.has("OPP_ADVENT_EFFECT") || condSet.has("OPP_SUMMON_OR_ADVENT_EFFECT");
if (eventType === "OPP_DEPLOY_EFFECT") return condSet.has("OPP_DEPLOY_EFFECT") || condSet.has("OPP_SUMMON_OR_DEPLOY_EFFECT");
if (eventType === "OWN_SPIRIT_DESTROYED") return condSet.has("OWN_SPIRIT_DESTROYED") || condSet.has("OWN_SPIRIT_LEFT_FIELD") || condSet.has("OWN_SPIRIT_DESTROYED_OR_BLOCKED");
if (eventType === "OWN_SPIRIT_LEFT_FIELD") return condSet.has("OWN_SPIRIT_LEFT_FIELD");
if (eventType === "OPP_ATTACK") return condSet.has("OPP_ATTACK");
if (eventType === "OWN_SPIRIT_BLOCKED") return condSet.has("OWN_SPIRIT_BLOCKED") || condSet.has("OWN_SPIRIT_DESTROYED_OR_BLOCKED");
if (eventType === "OPP_HAND_INCREASED") return condSet.has("OPP_HAND_INCREASED");
if (eventType === "OPP_TO_OPENHAND") return condSet.has("OPP_TO_OPENHAND");
return false;
}

const BURST_EVENT_LABELS = {
LIFE_REDUCED: "生命值削減後",
OPP_SUMMON_EFFECT: "對手召喚時效果後",
OPP_ADVENT_EFFECT: "對手煌臨時效果後",
OPP_DEPLOY_EFFECT: "對手配置時效果後",
OWN_SPIRIT_DESTROYED: "己方 Spirit 破壞/消滅後",
OWN_SPIRIT_LEFT_FIELD: "己方 Spirit 離場後",
OPP_ATTACK: "對手攻擊後",
OWN_SPIRIT_BLOCKED: "己方 Spirit 被阻擋時",
OPP_HAND_INCREASED: "對手手牌增加後",
OPP_TO_OPENHAND: "對手放手元區後"
};

window.notifyBurstEvent = function (eventType, actorOwner, extra = {}) {
const targetOwner = (eventType === "LIFE_REDUCED" || eventType === "OWN_SPIRIT_DESTROYED" || eventType === "OWN_SPIRIT_LEFT_FIELD" || eventType === "OWN_SPIRIT_BLOCKED")
? actorOwner
: (actorOwner === "p1" ? "p2" : "p1");
if (!targetOwner) return;
if (getActiveBattleRestrictionsForPlayer(targetOwner, "no_burst").length > 0 || window.BSComputedState?.getPlayerRestriction?.(targetOwner, "noBurst")) return;
if (window.isFullManualMode && window.isFullManualMode()) return;
const burstCards = Object.values(gameState.cards).filter(c => c.owner === targetOwner && c.zone === `zone-burst-${targetOwner}` && c.isFaceDown);
let anyTriggered = false;
for (const bc of burstCards) {
const data = lookupCatalog(bc);
const conds = getCardBurstConditions(bc, data);
if (!conds.size) continue;
if (burstConditionMatchesEvent(conds, eventType)) {
readyBurstCards.set(bc.id, { owner: targetOwner, eventType, reasonLabel: BURST_EVENT_LABELS[eventType] || "爆裂條件達成", ts: Date.now() });
anyTriggered = true;
}
}
if (anyTriggered) renderReadyBurstGlows();
};

window.dismissReadyBurst = function (cardId) {
readyBurstCards.delete(cardId);
renderReadyBurstGlows();
};
window.isBurstReadyForCard = function (cardId) {
return readyBurstCards.has(cardId);
};
window.clearAllReadyBursts = function () {
readyBurstCards.clear();
renderReadyBurstGlows();
};

window.activateReadyBurstCard = function (cardId, opts = {}) {
const bc = gameState.cards[cardId];
if (!bc || bc.zone !== `zone-burst-${bc.owner}`) {
readyBurstCards.delete(cardId);
renderReadyBurstGlows();
return;
}
const nb = getActiveBattleRestrictionsForPlayer(bc.owner, "no_burst");
if (nb.length || window.BSComputedState?.getPlayerRestriction?.(bc.owner, "noBurst")) {
showNotice(`🚫 受到「${nb[0]?.sourceName || "場上效果"}」影響：目前不可發動爆裂！`);
return;
}
if (window.BSComputedState?.getPlayerRestriction?.(bc.owner, "burstRequiresPayCost")) {
const bCost = Number(lookupCatalog(bc)?.cost || 0);
if (bCost > 0) showNotice(`⚠️ 場上效果限制：本次發動爆裂須支付原本 Cost（${bCost}）！`);
}
const readyBurstMeta = readyBurstCards.get(cardId) || null;
const triggeredBurstEventType = readyBurstMeta?.eventType || "";
readyBurstCards.delete(cardId);
renderReadyBurstGlows();
bc.isFaceDown = false;
const bEl = document.getElementById(bc.id);
playCardFlip3DAnimation(bc.id, () => { if (bEl) applyCardVisualState(bc, bEl); });
broadcastEffectFx("burst_activate", [bc.id], { label: "💥 爆裂發動!" });
updateAllUI();
updateRoomState();
const __fireBurstEventsNow = () => {
if (typeof window.triggerCardEffects === "function") {
window.triggerCardEffects(bc.id, "ON_BURST", { burstEventType: opts?.bypassCondition ? "" : triggeredBurstEventType });
}
if (!isSyncing && window.BSGameBus && typeof window.BSGameBus.emitAfter === "function") {
window.BSGameBus.emitAfter("AFTER_OWN_BURST_ACTIVATED", { owner: bc.owner, cardId: bc.id });
}
};
if (opts?.syncTrigger) {
__fireBurstEventsNow();
} else {
setTimeout(__fireBurstEventsNow, 320);
}
};

function renderReadyBurstGlows() {
document.querySelectorAll(".card.burst-ready-glow").forEach(el => {
el.classList.remove("burst-ready-glow");
el.querySelector(".burst-ready-cta")?.remove();
});
for (const [cid, info] of Array.from(readyBurstCards.entries())) {
const bc = gameState.cards[cid];
if (!bc || !bc.isFaceDown || bc.zone !== `zone-burst-${bc.owner}` || getActiveBattleRestrictionsForPlayer(bc.owner, "no_burst").length > 0 || window.BSComputedState?.getPlayerRestriction?.(bc.owner, "noBurst")) {
readyBurstCards.delete(cid);
continue;
}
if (!isBurstGlowVisibleToLocal(bc.owner)) continue;
const el = document.getElementById(cid);
if (!el) continue;
el.classList.add("burst-ready-glow");
const cta = document.createElement("div");
cta.className = "burst-ready-cta";
const fireBtn = document.createElement("button");
fireBtn.type = "button";
fireBtn.className = "burst-ready-fire-btn";
fireBtn.textContent = "💥 發動爆裂";
fireBtn.title = `${info.reasonLabel}：點擊翻開發動此爆裂效果`;
fireBtn.onclick = (e) => { e.preventDefault(); e.stopPropagation(); window.activateReadyBurstCard(cid); };
const skipBtn = document.createElement("button");
skipBtn.type = "button";
skipBtn.className = "burst-ready-skip-btn";
skipBtn.textContent = "✕ 略過";
skipBtn.onclick = (e) => { e.preventDefault(); e.stopPropagation(); window.dismissReadyBurst(cid); };
cta.append(fireBtn, skipBtn);
["pointerdown", "mousedown", "dblclick"].forEach(ev => cta.addEventListener(ev, e => e.stopPropagation()));
el.appendChild(cta);
}
}

const baseTakeLifeForBurst = window.takeLife;
if (typeof baseTakeLifeForBurst === "function") {
window.takeLife = function (player) {
const pre = parseInt(gameState[`${player}_life`], 10) || 0;
const res = baseTakeLifeForBurst(player);
const post = parseInt(gameState[`${player}_life`], 10) || 0;
if (post < pre) window.notifyBurstEvent("LIFE_REDUCED", player);
return res;
};
}
const baseUpdateCounterForBurst = window.updateCounter;
if (typeof baseUpdateCounterForBurst === "function") {
window.updateCounter = function (key, delta) {
const res = baseUpdateCounterForBurst(key, delta);
if ((key === "p1_life" || key === "p2_life") && delta < 0) {
window.notifyBurstEvent("LIFE_REDUCED", key.startsWith("p2") ? "p2" : "p1");
}
return res;
};
}
const baseResolveLifeHitForBurst = window.resolveBattleLifeHit;
if (typeof baseResolveLifeHitForBurst === "function") {
window.resolveBattleLifeHit = function (...args) {
const defOwner = gameState.activeBattle?.defenderOwner;
const pre = defOwner ? (parseInt(gameState[`${defOwner}_life`], 10) || 0) : 0;
const res = baseResolveLifeHitForBurst(...args);
if (defOwner) {
setTimeout(() => {
const post = parseInt(gameState[`${defOwner}_life`], 10) || 0;
if (post < pre) window.notifyBurstEvent("LIFE_REDUCED", defOwner);
}, 560);
}
return res;
};
}
const baseDeclareAtkForBurst = window.declareAttackBattle;
if (typeof baseDeclareAtkForBurst === "function") {
window.declareAttackBattle = function (attackerId) {
const res = baseDeclareAtkForBurst(attackerId);
const atk = gameState.cards[attackerId];
if (atk && (gameState.currentPhase || "") === "ATTACK") {
setTimeout(() => window.notifyBurstEvent("OPP_ATTACK", getCardFieldSideSafe(atk), { attackerId }), 180);
}
return res;
};
}
const baseSelectBlkForBurst = window.selectBattleBlocker;
if (typeof baseSelectBlkForBurst === "function") {
window.selectBattleBlocker = function (blockerId) {
const atkId = gameState.activeBattle?.attackerId;
const res = baseSelectBlkForBurst(blockerId);
const atk = atkId ? gameState.cards[atkId] : null;
if (atk && gameState.activeBattle?.blockerId === blockerId) {
setTimeout(() => window.notifyBurstEvent("OWN_SPIRIT_BLOCKED", getCardFieldSideSafe(atk), { attackerId: atkId, blockerId }), 180);
}
return res;
};
}
const baseMoveForBurst = moveCardToZone;
moveCardToZone = function (id, zone, options = {}) {
const card = gameState.cards[id];
const prevZ = card ? String(card.zone || "") : "";
const wasFaceUpSpirit = Boolean(card && prevZ.startsWith("field-") && !card.isFaceDown && !card.isSoulState && /spirit/i.test(lookupCatalog(card)?.type || ""));
const res = baseMoveForBurst(id, zone, options);
if (card && !isSyncing && !(window.isFullManualMode && window.isFullManualMode())) {
const curZ = String(card.zone || "");
const cOwner = card.owner;
if (wasFaceUpSpirit && !curZ.startsWith("field-")) {
if (curZ.startsWith("zone-trash-")) {
window.notifyBurstEvent("OWN_SPIRIT_DESTROYED", cOwner, { cardId: id });
} else {
window.notifyBurstEvent("OWN_SPIRIT_LEFT_FIELD", cOwner, { cardId: id });
}
}
if (curZ === `hand-${cOwner}` && prevZ !== curZ && (gameState.currentPhase || "") !== "DRAW") {
window.notifyBurstEvent("OPP_HAND_INCREASED", cOwner, { cardId: id });
if (window.BSGameBus?.emitAfter) setTimeout(() => window.BSGameBus.emitAfter("AFTER_ENEMY_HAND_INCREASED", { cardId: id, owner: cOwner }), 220);
}
}
return res;
};

BSHookRegistry.register("ui:afterUpdate", () => {
syncBattleLockUI();
renderReadyBurstGlows();
renderPendingHandPickModal();
}, { id: "burstLock:afterUpdate", priority: 85 });

const baseApplyStateForOnAttack = window.applyGameState;
window.applyGameState = function (state) {
const prevTs = gameState.lastActionEffect?.timestamp;
const prevLife = { p1: parseInt(gameState.p1_life, 10) || 0, p2: parseInt(gameState.p2_life, 10) || 0 };
const prevAtkId = gameState.activeBattle?.attackerId || null;
const prevBlkId = gameState.activeBattle?.blockerId || null;
const prevFieldSpirits = new Map();
for (const c of Object.values(gameState.cards)) {
if (c.zone?.startsWith("field-") && !c.isFaceDown && !c.isSoulState && /spirit/i.test(lookupCatalog(c)?.type || "")) {
prevFieldSpirits.set(c.id, c.owner);
}
}
const prevHandCounts = {
p1: Object.values(gameState.cards).filter(c => c.zone === "hand-p1").length,
p2: Object.values(gameState.cards).filter(c => c.zone === "hand-p2").length
};
baseApplyStateForOnAttack(state);
const eff = state?.lastActionEffect;
if (eff?.type === "attackDestroy" && Array.isArray(eff.cardIds) && eff.timestamp !== prevTs) {
window.playAttackDestroyAnimation(eff.cardIds);
} else if (eff?.type === "effectFx" && eff.fxType && eff.timestamp !== prevTs) {
window.playCardEffectFeedbackFx(eff.fxType, eff.cardIds || [], eff.extra || {});
}
["p1", "p2"].forEach(p => {
const nowLife = parseInt(gameState[`${p}_life`], 10) || 0;
if (nowLife < prevLife[p]) window.notifyBurstEvent("LIFE_REDUCED", p);
const nowHand = Object.values(gameState.cards).filter(c => c.zone === `hand-${p}`).length;
if (nowHand > prevHandCounts[p] && (gameState.currentPhase || "") !== "DRAW") window.notifyBurstEvent("OPP_HAND_INCREASED", p);
});
for (const [cid, ow] of prevFieldSpirits.entries()) {
const cur = gameState.cards[cid];
if (!cur || !cur.zone?.startsWith("field-")) {
window.notifyBurstEvent(cur?.zone?.startsWith("zone-trash-") ? "OWN_SPIRIT_DESTROYED" : "OWN_SPIRIT_LEFT_FIELD", ow, { cardId: cid });
}
}
const nowAtkId = gameState.activeBattle?.attackerId || null;
if (nowAtkId && nowAtkId !== prevAtkId && gameState.cards[nowAtkId]) {
window.notifyBurstEvent("OPP_ATTACK", getCardFieldSideSafe(gameState.cards[nowAtkId]), { attackerId: nowAtkId });
}
const nowBlkId = gameState.activeBattle?.blockerId || null;
if (nowBlkId && nowBlkId !== prevBlkId && nowAtkId && gameState.cards[nowAtkId]) {
window.notifyBurstEvent("OWN_SPIRIT_BLOCKED", getCardFieldSideSafe(gameState.cards[nowAtkId]), { attackerId: nowAtkId, blockerId: nowBlkId });
}
syncBattleLockUI();
renderReadyBurstGlows();
renderPendingHandPickModal();

};
})();
