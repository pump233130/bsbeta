/**
 * Battle Spirits Engine v2 — 6-Layer Pure ComputedStateV2.
 *
 * Layer 0: Printed Base (colors, families, type, printedCost, levels, minMaintainCore, symbols)
 * Layer 1: Attachments (Brave & Twin-Brave left/right slots, advent sources)
 * Layer 2: Continuous & Modifiers (standby/soul exclusion, noStack dedup, ordered overrides)
 * Layer 3: Accumulation & Single Clamp 0 (BP, 3 separate Costs, symbols, minMaintainCore)
 * Layer 4: Immunity & Isolation Matrix (Armor / HeavyArmor / SuperHeavyArmor / Colorless / Grandwalker)
 * Layer 5: "Cannot / 不能" Precedence (directional player & card restrictions)
 */

import {
  COLORS,
  normalizeCardType,
  isGrandwalkerType,
  isNexusLikeType,
  isSpiritLikeType
} from "./schema.js";

const COLOR_SET = new Set(COLORS);

export function parseColors(attrStr) {
  if (!attrStr) return [];
  const s = String(attrStr);
  if (s.includes("全") || s.includes("6色")) return COLORS.slice();
  const out = [];
  for (const c of COLORS) {
    if (s.includes(c)) out.push(c);
  }
  return out;
}

export function parseFamilies(familyStr) {
  if (!familyStr) return [];
  return String(familyStr)
    .split(/[・、,\/\s]+/)
    .map(s => s.trim())
    .filter(Boolean);
}

/**
 * Parse BS symbol strings into discrete symbol tokens.
 * - "紅和白" / "紅/神" / "紅和神1" -> 1 token with multiple colors
 * - "紅/神 紅/神" -> 2 tokens
 * - "紅2" / "紅紅" -> 2 tokens
 * - "究" -> 1 Ultimate token
 * - "全" -> 1 all-6-color token
 */
export function parseSymbolTokens(symbolStr, fallbackAttr = "") {
  if (!symbolStr) return [];
  const raw = String(symbolStr).trim();
  if (!raw || raw === "-" || raw === "無" || raw === "0") return [];

  const tokens = [];
  const groups = raw.split(/\s+/).filter(Boolean);

  for (const group of groups) {
    // Pattern: dual/multi symbol joined by "/" or "和", optionally followed by a count digit
    // e.g. "紅/神", "紅和神1", "紅和白", "藍/神"
    if (group.includes("/") || group.includes("和")) {
      const m = group.match(/^(.+?)(\d+)?$/);
      const body = m ? m[1] : group;
      const repeat = m && m[2] ? parseInt(m[2], 10) : 1;
      const parts = body.split(/[\/和]/).filter(Boolean);
      const colors = [];
      let isGod = false;
      let isUltimate = false;
      let isAll = false;
      for (const p of parts) {
        if (COLOR_SET.has(p)) colors.push(p);
        else if (p === "神") isGod = true;
        else if (p === "究") isUltimate = true;
        else if (p === "全") {
          isAll = true;
          for (const c of COLORS) if (!colors.includes(c)) colors.push(c);
        }
      }
      for (let i = 0; i < repeat; i++) {
        tokens.push({ colors: colors.slice(), isGod, isUltimate, isAll });
      }
      continue;
    }

    // Pattern: single char + count digit, e.g. "紅2", "神1", "究2", "全1"
    const countMatch = group.match(/^([紅紫綠白黃藍神究全])(\d+)$/);
    if (countMatch) {
      const ch = countMatch[1];
      const n = parseInt(countMatch[2], 10);
      for (let i = 0; i < n; i++) {
        tokens.push(makeSingleSymbolToken(ch, fallbackAttr));
      }
      continue;
    }

    // Pattern: sequence of symbol characters, e.g. "紅紅", "紅神", "白綠", "究"
    for (const ch of group) {
      if (COLOR_SET.has(ch) || ch === "神" || ch === "究" || ch === "全") {
        tokens.push(makeSingleSymbolToken(ch, fallbackAttr));
      }
    }
  }
  return tokens;
}

function makeSingleSymbolToken(ch, fallbackAttr) {
  if (COLOR_SET.has(ch)) return { colors: [ch], isGod: false, isUltimate: false, isAll: false };
  if (ch === "神") return { colors: [], isGod: true, isUltimate: false, isAll: false };
  if (ch === "究") {
    const c = parseColors(fallbackAttr);
    return { colors: c, isGod: false, isUltimate: true, isAll: false };
  }
  if (ch === "全") return { colors: COLORS.slice(), isGod: false, isUltimate: false, isAll: true };
  return { colors: [], isGod: false, isUltimate: false, isAll: false };
}

function normalizeLevels(rawLevels) {
  if (!Array.isArray(rawLevels)) return [];
  return rawLevels
    .map(l => ({
      level: Number(l.level ?? l.lv ?? 1),
      core: Number(l.core ?? l.cores ?? 0),
      count: l.count != null ? Number(l.count) : null,
      bp: Number(l.bp ?? 0)
    }))
    .sort((a, b) => a.level - b.level);
}

function getBaseMinMaintainCore(type, levels, isTwinBrave = false) {
  if (isNexusLikeType(type) || type === "Magic") return 0;
  if (type === "Ultimate") {
    const lv3 = levels.find(l => l.level === 3) || levels[0];
    return lv3 ? Math.max(1, lv3.core) : 1;
  }
  if (type === "Brave") {
    const lv1 = levels.find(l => l.level === 1) || levels[0];
    if (isTwinBrave) return lv1 ? Math.max(0, lv1.core) : 0;
    return lv1 ? Math.max(1, lv1.core) : 1;
  }
  if (isSpiritLikeType(type)) {
    const lv1 = levels.find(l => l.level === 1) || levels[0];
    return lv1 ? Math.max(1, lv1.core) : 1;
  }
  return 0;
}

export function lookupCatalogCard(catalog, catalogNumber) {
  if (!catalog || !catalogNumber) return null;
  if (catalog instanceof Map) return catalog.get(catalogNumber) || null;
  return catalog[catalogNumber] || null;
}

function getEffectiveCatalog(cardInst, catalog) {
  const num = cardInst.side === "B" && cardInst.bSideCatalogNumber
    ? cardInst.bSideCatalogNumber
    : cardInst.catalogNumber;
  return lookupCatalogCard(catalog, num) || lookupCatalogCard(catalog, cardInst.catalogNumber);
}

function matchesFilter(cardComp, filter, sourceOwner) {
  if (!filter || typeof filter !== "object") return true;
  if (filter.card === "$self") return false; // handled separately
  if (filter.owner === "self" && cardComp.controller !== sourceOwner) return false;
  if (filter.owner === "opponent" && cardComp.controller === sourceOwner) return false;
  if (filter.zones && !filter.zones.includes(cardComp.zone)) return false;
  if (filter.types && filter.types.length > 0) {
    const normTypes = filter.types.map(t => String(t).toLowerCase());
    const ct = cardComp.type.toLowerCase();
    const ok = normTypes.some(t =>
      t === ct ||
      (t === "spirit" && (ct === "spirit" || ct === "contractspirit")) ||
      (t === "nexus" && (ct === "nexus" || ct === "contractnexus" || ct === "grandwalker")) ||
      (t === "god" && cardComp.isGrandwalker)
    );
    if (!ok) return false;
  }
  if (filter.colors && filter.colors.length > 0) {
    if (!filter.colors.some(c => cardComp.colors.includes(c))) return false;
  }
  if (filter.families && filter.families.length > 0) {
    if (!filter.families.some(f => cardComp.families.includes(f))) return false;
  }
  if (filter.nameIncludes && filter.nameIncludes.length > 0) {
    const names = [cardComp.name, ...cardComp.aliasNames];
    if (!filter.nameIncludes.some(n => names.some(cn => cn.includes(n)))) return false;
  }
  const costToCompare = (filter.printedCostOnly || filter.baseCostOnly || filter.ignoreBraveCost)
    ? cardComp.printedCost
    : (cardComp.printedCost + (cardComp.attachedBraveCost || 0));
  if (typeof filter.minCost === "number" && costToCompare < filter.minCost) return false;
  if (typeof filter.maxCost === "number" && costToCompare > filter.maxCost) return false;
  return true;
}

function checkWhileAttackingCondition(waRaw, requireSelfAttacking, sourceInst, state, cards) {
  const atkId = state.v2?.activeBattle?.attackerId;
  if (!atkId) return false;
  const selfHostId = sourceInst.adventHostId || sourceInst.id;
  if (requireSelfAttacking && atkId !== sourceInst.id && atkId !== selfHostId) return false;
  if (!waRaw) return true;
  if (waRaw === true) return atkId === sourceInst.id || atkId === selfHostId;
  if (typeof waRaw !== "object") return true;

  const atkComp = cards?.[atkId];
  if (!atkComp) return false;
  if (waRaw.owner === "opponent") {
    if (atkComp.controller === sourceInst.controller) return false;
  } else if (waRaw.owner !== "any") {
    if (atkComp.controller !== sourceInst.controller) return false;
  }
  if (waRaw.selfOnly && atkId !== sourceInst.id && atkId !== selfHostId) return false;
  if (Array.isArray(waRaw.types) && waRaw.types.length > 0) {
    const okT = waRaw.types.some(t => {
      const tl = String(t).toLowerCase();
      return tl === atkComp.type.toLowerCase() || (tl === "spirit" && isSpiritLikeType(atkComp.type));
    });
    if (!okT) return false;
  }
  if (Array.isArray(waRaw.families) && waRaw.families.length > 0) {
    if (!waRaw.families.some(f => atkComp.families.includes(f))) return false;
  }
  if (Array.isArray(waRaw.nameIncludes) && waRaw.nameIncludes.length > 0) {
    const names = [atkComp.name, ...atkComp.aliasNames].map(s => String(s || "").normalize("NFKC").toLowerCase());
    if (!waRaw.nameIncludes.some(n => {
      const needle = String(n || "").normalize("NFKC").toLowerCase();
      return names.some(cn => cn.includes(needle));
    })) return false;
  }
  if (waRaw.pureColor && !(atkComp.colors.length === 1 && atkComp.colors[0] === waRaw.pureColor)) return false;
  if (Array.isArray(waRaw.colors) && waRaw.colors.length > 0) {
    if (!waRaw.colors.some(c => atkComp.colors.includes(c))) return false;
  }
  if (typeof waRaw.minCost === "number" && atkComp.printedCost < waRaw.minCost) return false;
  if (typeof waRaw.maxCost === "number" && atkComp.printedCost > waRaw.maxCost) return false;
  return true;
}

function checkContinuousConditions(ef, sourceInst, sourceBase, state, cards) {
  const cond = ef.conditions || {};
  const ownerState = state.players[sourceInst.controller];
  if (typeof cond.minCount === "number" && (ownerState?.count ?? 0) < cond.minCount) return false;
  if (cond.requireBrave && !sourceBase.isBraved) return false;
  if (cond.requireAdvent && (!sourceInst.underCardIds || sourceInst.underCardIds.length === 0)) return false;
  if (cond.requireSoulCore && !sourceInst.hasSoulCore) return false;
  if (cond.whileAttacking || cond.requireSelfAttacking) {
    if (!checkWhileAttackingCondition(cond.whileAttacking, cond.requireSelfAttacking, sourceInst, state, cards)) {
      return false;
    }
  }
  if (ef.phaseOwner === "self" && state.activePlayer !== sourceInst.controller) return false;
  if (ef.phaseOwner === "opponent" && state.activePlayer === sourceInst.controller) return false;
  if (ef.onlyPhase && String(state.phase || "").toLowerCase() !== String(ef.onlyPhase).toLowerCase()) return false;
  return true;
}

function createEmptyPlayerRestrictions() {
  return {
    noHandUse: false,
    noBurst: false,
    noMagic: false,
    noEndAttackStep: false,
    noEndTurn: false,
    noEnemyAdvent: false,
    noDeckMill: false,
    noDraw: false,
    cantSummon: false,
    skipNextMainStep: false,
    skipNextTurn: false,
    suppressEnemyDrawNexus: false,
    noSummonEffect: false,
    noLeaveFieldReplace: false,
    opponentLifeLocked: false,
    selfLifeLocked: false,
    lifeCannotHitZeroByEffect: false,
    handImmuneToOppEffects: false,
    openhandProtected: false,
    godCoresProtected: false,
    maxLifeLossPerAttack: null,
    immuneLifeLossBelowCost: 0,
    lifeGuardExceptCost3to6: false,
    lifeGuardLowCore: 0,
    lifeGuardAttackerQueries: [],
    blockTaxReturnSpirit: 0,
    doubleBlockRequired: false,
    cost5AttackBurnOne: false,
    sagittNovaClashBurn: 0,
    bpClashCoresToTrashRules: []
  };
}

/**
 * Compute full 6-layer board state. Pure function, zero side effects.
 */
export function computeBoardState(state, catalog) {
  const standbyLeavingIds = new Set(
    (state.v2?.standby?.leaving || []).map(entry => entry.cardId)
  );

  const cards = {};
  const players = {
    p1: { restrictions: createEmptyPlayerRestrictions(), symbolColors: new Set() },
    p2: { restrictions: createEmptyPlayerRestrictions(), symbolColors: new Set() }
  };

  // =========================================================================
  // LAYER 0: Printed Base
  // =========================================================================
  for (const [id, inst] of Object.entries(state.cards || {})) {
    const cat = getEffectiveCatalog(inst, catalog) || {};
    const type = normalizeCardType(cat.type, cat.family, cat.name);
    const isGrandwalker = isGrandwalkerType(cat.type, cat.family, cat.name);
    const levels = normalizeLevels(cat.levels);
    const printedCost = Number(cat.cost ?? 0);
    const colors = parseColors(cat.attribute);
    const families = parseFamilies(cat.family);
    const isTwinBrave = type === "Brave" && (families.includes("異魔神") || Boolean(cat.isTwinBrave));
    const baseSymbols = parseSymbolTokens(cat.symbol, cat.attribute);
    const baseMinMaintainCore = getBaseMinMaintainCore(type, levels, isTwinBrave);

    cards[id] = {
      id,
      catalogNumber: inst.catalogNumber,
      name: cat.name || inst.catalogNumber,
      aliasNames: [],
      owner: inst.owner,
      controller: inst.controller || inst.owner,
      zone: inst.zone,
      type,
      isGrandwalker,
      isTwinBrave,
      braveCondition: cat.braveCondition || null,
      summonCondition: cat.summonCondition || null,
      isStandbyLeaving: standbyLeavingIds.has(id),
      isSoulState: Boolean(inst.isSoulState),
      faceDown: Boolean(inst.faceDown),
      exhausted: Boolean(inst.exhausted),
      cores: Number(inst.cores ?? 0),
      hasSoulCore: Boolean(inst.hasSoulCore),
      side: inst.side || "A",
      adventHostId: inst.adventHostId || null,

      colors: colors.slice(),
      printedColors: colors.slice(),
      colorless: false,
      families: families.slice(),
      levels,

      printedCost,
      setCostTo: null,
      effectiveCostNoBrave: printedCost,
      attachedBraveCost: 0,
      combinedCost: printedCost,

      baseMinMaintainCore,
      minMaintainCore: baseMinMaintainCore,
      lvCoreDelta: 0,
      treatAsMaxLv: false,
      effectiveLv: 0,

      baseBp: 0,
      braveBpBonus: 0,
      bpDelta: 0,
      effectiveBp: 0,

      baseSymbols,
      braveSymbols: [],
      symbolDelta: 0,
      zeroSymbols: false,
      fixedSymbolCount: null,
      symbols: baseSymbols.length,

      attachedBraveIds: [],
      isBraved: false,
      underCardIds: Array.isArray(inst.underCardIds) ? inst.underCardIds.slice() : [],

      // Layer 4: Immunity
      immunity: {
        armor: new Set(),
        heavyArmor: new Set(),
        superHeavyArmor: new Set(),
        superHeavyArmorFromOppSymbols: false,
        immuneToOpponentTypes: new Set(),
        immuneToOppEffects: false,
        immuneToOppDestroy: false,
        immuneToOppBounce: false,
        immuneToOppCoreMove: false,
        immuneToOppBurst: false,
        immuneBattleDestroy: false,
        unpreventable: false
      },

      // Layer 5: Card-level Cannot restrictions & combat abilities
      restrictions: {
        cantBlock: false,
        cantAttack: false,
        cantAttackOrBlock: false,
        unblockable: false,
        cannotMoveCores: false,
        cannotBeUsed: false,
        noLeaveFieldReplace: false,
        canBlockExhausted: false,
        doubleBlockRequired: false
      },

      // Accumulation scratch
      _costMod: 0
    };
  }

  // =========================================================================
  // LAYER 1: Attachments (Brave & Twin-Brave left/right slots)
  // =========================================================================
  for (const [id, inst] of Object.entries(state.cards || {})) {
    const braveComp = cards[id];
    if (!braveComp || braveComp.isStandbyLeaving) continue;
    if (braveComp.zone !== "field" && braveComp.zone !== "god") continue;

    const hostIds = [];
    if (inst.braveHostId) hostIds.push(inst.braveHostId);
    if (inst.leftHostId) hostIds.push(inst.leftHostId);
    if (inst.rightHostId) hostIds.push(inst.rightHostId);

    for (const hostId of hostIds) {
      const hostComp = cards[hostId];
      if (!hostComp || hostComp.isStandbyLeaving) continue;
      if (!hostComp.attachedBraveIds.includes(id)) {
        hostComp.attachedBraveIds.push(id);
        hostComp.isBraved = true;
        hostComp.attachedBraveCost += braveComp.printedCost;
        const cat = getEffectiveCatalog(inst, catalog) || {};
        const braveBp = Number(cat.braveBp ?? braveComp.levels[0]?.bp ?? 0);
        hostComp.braveBpBonus += braveBp;
        hostComp.braveSymbols.push(...braveComp.baseSymbols);
        for (const fam of braveComp.families) {
          if (!hostComp.families.includes(fam)) hostComp.families.push(fam);
        }
      }
    }
  }

  // Preliminary Lv calculation for checking continuous effect minLv
  for (const comp of Object.values(cards)) {
    const pCnt = state.players?.[comp.controller]?.count ?? 0;
    comp.effectiveLv = computeLvFromCores(comp, 0, false, pCnt);
  }

  // =========================================================================
  // LAYER 2: Continuous & Modifiers (with noStack dedup)
  // =========================================================================
  const activeEffectEntries = [];
  const noStackSeen = new Set();

  // 2a. Gather continuous effects from active cards
  for (const [id, inst] of Object.entries(state.cards || {})) {
    const comp = cards[id];
    if (!comp || comp.isStandbyLeaving || comp.faceDown) continue;
    const cat = getEffectiveCatalog(inst, catalog);
    const effects = cat?.effects || [];

    for (const ef of effects) {
      if (ef.kind !== "CONTINUOUS" || !ef.modifier) continue;
      const act = ef.activation || {};

      // Zone / state eligibility
      const inFieldOrGod = comp.zone === "field" || comp.zone === "god";
      const inOpenhand = comp.zone === "openhand";
      const inMirage = comp.zone === "mirage";

      if (comp.adventHostId && !act.fromAdventSource) continue;
      if (comp.isSoulState && !act.fromSoulState) continue;
      if (inOpenhand && !act.fromOpenhand) continue;
      if (inMirage && !act.isMirage) continue;
      if (!inFieldOrGod && !inOpenhand && !inMirage) continue;
      if (inFieldOrGod && act.isMirage && !act.fromField) continue;

      // Lv check (only for field/god non-soul, non-under-card with minLv > 0; under-cards inherit host Lv)
      const minLv = Number(ef.minLv ?? 0);
      const effLvForCheck = comp.adventHostId ? (cards[comp.adventHostId]?.effectiveLv ?? 0) : comp.effectiveLv;
      if (inFieldOrGod && !comp.isSoulState && minLv > 0 && effLvForCheck < minLv) continue;

      if (!checkContinuousConditions(ef, inst, comp, state, cards)) continue;

      // noStack deduplication (e.g. two BS45-X07 Hermes -> only apply once!)
      if (ef.limit?.noStack) {
        const dedupKey = `${comp.controller}::${comp.name}::${ef.header || ef.id || ""}`;
        if (noStackSeen.has(dedupKey)) continue;
        noStackSeen.add(dedupKey);
      }

      activeEffectEntries.push({
        sourceCardId: id,
        sourceOwner: comp.controller,
        targetQuery: ef.targetQuery || null,
        modifier: ef.modifier
      });
    }
  }

  // 2b. Gather active state.v2.modifiers
  for (const mod of (state.v2?.modifiers || [])) {
    if (mod.sourceCardId && standbyLeavingIds.has(mod.sourceCardId) && mod.tetheredToSource) {
      continue;
    }
    activeEffectEntries.push({
      sourceCardId: mod.sourceCardId || null,
      sourceOwner: mod.sourceOwner || "p1",
      targetCardId: mod.targetCardId || null,
      targetOwner: mod.targetOwner || null,
      targetQuery: mod.targetQuery || null,
      modifier: mod.modifier || mod
    });
  }

  // 2c. Apply each modifier entry in deterministic order
  for (const entry of activeEffectEntries) {
    const m = entry.modifier;
    if (!m || typeof m !== "object") continue;

    // Player-level restrictions (strictly directional!)
    applyPlayerLevelModifiers(m, entry, players);

    // Resolve target cards
    const targets = resolveModifierTargets(entry, cards);
    for (const target of targets) {
      // Grandwalker hard isolation: neither opponent NOR own generic effects affect Grandwalker
      // unless self-effect or explicitly targeting Grandwalker (god/grandwalker/創界神/canAffectGrandwalker/zeroGodSymbols).
      const explicitGodTarget = Boolean(
        entry.sourceCardId === target.id ||
        m.canAffectGrandwalker ||
        m.zeroGodSymbols ||
        entry.targetQuery?.types?.some(t => String(t).toLowerCase() === "god" || String(t).toLowerCase() === "grandwalker") ||
        entry.targetQuery?.families?.includes("創界神")
      );
      if (target.isGrandwalker && !explicitGodTarget) {
        continue;
      }

      // 1. Names / Families / Colors / Colorless
      if (Array.isArray(m.aliasNames)) {
        for (const n of m.aliasNames) {
          if (!target.aliasNames.includes(n)) target.aliasNames.push(n);
        }
      }
      if (Array.isArray(m.addColors)) {
        for (const c of m.addColors) {
          if (!target.colors.includes(c)) target.colors.push(c);
        }
      }
      if (m.colorless) {
        target.colorless = true;
      }

      // 2. setCostTo (base cost only, never wipes Brave cost)
      if (typeof m.setCostTo === "number") {
        target.setCostTo = m.setCostTo;
      }

      // 3. treatAsMaxLv & lvCoreDelta
      if (m.treatAsMaxLv) target.treatAsMaxLv = true;
      if (typeof m.lvCostDelta === "number") target.lvCoreDelta += m.lvCostDelta;
      if (typeof m.enemyLvCostDelta === "number" && target.controller !== entry.sourceOwner) {
        target.lvCoreDelta += m.enemyLvCostDelta;
      }

      // 4. Accumulate numeric deltas (no clamping here!)
      if (typeof m.bpDelta === "number") target.bpDelta += m.bpDelta;
      if (typeof m.costMod === "number") target._costMod += m.costMod;
      if (typeof m.symbolDelta === "number") target.symbolDelta += m.symbolDelta;
      if (m.zeroSymbols) target.zeroSymbols = true;
      if (m.zeroGodSymbols && target.isGrandwalker) target.zeroSymbols = true;
      if (typeof m.fixedSymbolCount === "number") target.fixedSymbolCount = m.fixedSymbolCount;

      // 5. Immunity
      if (Array.isArray(m.armorColors)) {
        for (const c of m.armorColors) target.immunity.armor.add(c);
      }
      if (Array.isArray(m.heavyArmor)) {
        for (const c of m.heavyArmor) target.immunity.heavyArmor.add(c);
      }
      if (Array.isArray(m.superHeavyArmor)) {
        for (const c of m.superHeavyArmor) target.immunity.superHeavyArmor.add(c);
      }
      if (m.armorFromOppSymbols || m.superHeavyArmorInfinity) {
        target.immunity.superHeavyArmorFromOppSymbols = true;
      }
      if (Array.isArray(m.immuneToOpponentTypes)) {
        for (const t of m.immuneToOpponentTypes) {
          target.immunity.immuneToOpponentTypes.add(String(t).toLowerCase());
        }
      }
      if (m.immuneToOppEffects) target.immunity.immuneToOppEffects = true;
      if (m.immuneToOppDestroy) target.immunity.immuneToOppDestroy = true;
      if (m.immuneToOppBounce) target.immunity.immuneToOppBounce = true;
      if (m.immuneToOppCoreMove) target.immunity.immuneToOppCoreMove = true;
      if (m.immuneToOppBurst) target.immunity.immuneToOppBurst = true;
      if (m.immuneToOppSpirit) target.immunity.immuneToOpponentTypes.add("spirit");
      if (m.immuneToOppNexus) target.immunity.immuneToOpponentTypes.add("nexus");
      if (m.immuneBattleDestroy) target.immunity.immuneBattleDestroy = true;
      if (m.unpreventable) target.immunity.unpreventable = true;

      // 6. Card-level "Cannot" restrictions
      if (m.cantBlock) target.restrictions.cantBlock = true;
      if (m.cantAttack) target.restrictions.cantAttack = true;
      if (m.cantAttackOrBlock) {
        target.restrictions.cantAttackOrBlock = true;
        target.restrictions.cantAttack = true;
        target.restrictions.cantBlock = true;
      }
      if (m.unblockable) target.restrictions.unblockable = true;
      if (m.cannotMoveCores) target.restrictions.cannotMoveCores = true;
      if (m.cannotBeUsed) target.restrictions.cannotBeUsed = true;
      if (m.noLeaveFieldReplace) target.restrictions.noLeaveFieldReplace = true;
      if (m.canBlockExhausted) target.restrictions.canBlockExhausted = true;
      if (m.doubleBlockRequired) target.restrictions.doubleBlockRequired = true;
    }
  }

  // =========================================================================
  // LAYER 3: Accumulation & Single Clamp 0
  // =========================================================================
  for (const comp of Object.values(cards)) {
    // 3a. Effective Lv & minMaintainCore
    comp.minMaintainCore = computeMinMaintainCore(comp);
    const pCnt = state.players?.[comp.controller]?.count ?? 0;
    comp.effectiveLv = computeLvFromCores(comp, comp.lvCoreDelta, comp.treatAsMaxLv, pCnt);

    // 3b. Effective BP (single clamp 0 at the end; lv changes never wipe bpDelta)
    const lvEntry = comp.levels.find(l => l.level === comp.effectiveLv);
    comp.baseBp = lvEntry ? lvEntry.bp : 0;
    comp.effectiveBp = Math.max(0, comp.baseBp + comp.braveBpBonus + comp.bpDelta);

    // 3c. Three strictly separated Cost fields (single clamp 0 on combinedCost too)
    const baseCost = comp.setCostTo !== null ? comp.setCostTo : comp.printedCost;
    comp.effectiveCostNoBrave = Math.max(0, baseCost + comp._costMod);
    comp.combinedCost = Math.max(0, baseCost + comp.attachedBraveCost + comp._costMod);

    // 3d. Symbols (lower bound 0, negative symbolDelta never swallowed)
    const rawSymbolCount = comp.baseSymbols.length + comp.braveSymbols.length;
    if (comp.zeroSymbols) {
      comp.symbols = 0;
    } else if (comp.fixedSymbolCount !== null) {
      comp.symbols = Math.max(0, comp.fixedSymbolCount);
    } else {
      comp.symbols = Math.max(0, rawSymbolCount + comp.symbolDelta);
    }

    // Collect player's on-field symbol colors for Super Heavy Armor: ∞
    if (!comp.isStandbyLeaving && !comp.faceDown && !comp.isSoulState && !comp.adventHostId && (comp.zone === "field" || comp.zone === "god") && comp.symbols > 0) {
      const pSet = players[comp.controller]?.symbolColors;
      if (pSet) {
        const allTokens = [...comp.baseSymbols, ...comp.braveSymbols];
        for (const tok of allTokens) {
          if (tok.isAll) {
            for (const c of COLORS) pSet.add(c);
          } else {
            for (const c of tok.colors) {
              if (COLOR_SET.has(c)) pSet.add(c);
            }
          }
        }
      }
    }

    delete comp._costMod;
  }

  // =========================================================================
  // LAYER 4: Resolve dynamic Super Heavy Armor: ∞ (expand opponent symbols)
  // =========================================================================
  for (const comp of Object.values(cards)) {
    if (comp.immunity.superHeavyArmorFromOppSymbols) {
      const opp = comp.controller === "p1" ? "p2" : "p1";
      for (const c of players[opp].symbolColors) {
        comp.immunity.superHeavyArmor.add(c);
      }
    }
  }

  return { cards, players };
}

function computeMinMaintainCore(comp) {
  if (isNexusLikeType(comp.type) || comp.type === "Magic") return 0;
  if (comp.baseMinMaintainCore <= 0) return 0;
  return Math.max(1, comp.baseMinMaintainCore + comp.lvCoreDelta);
}

function computeLvFromCores(comp, lvCoreDelta, treatAsMaxLv, playerCount = 0) {
  if (!comp.levels || comp.levels.length === 0) return 0;
  if (treatAsMaxLv) return comp.levels[comp.levels.length - 1].level;
  let best = 0;
  for (const l of comp.levels) {
    if (l.count != null) {
      if (playerCount >= l.count) best = l.level;
    } else {
      const req = isNexusLikeType(comp.type) && l.level === 1 && l.core === 0
        ? Math.max(0, l.core + lvCoreDelta)
        : Math.max(1, l.core + lvCoreDelta);
      if (comp.cores >= req) best = l.level;
    }
  }
  return best;
}

function resolveModifierTargets(entry, cards) {
  if (entry.targetCardId) {
    const c = cards[entry.targetCardId];
    return c && !c.isStandbyLeaving ? [c] : [];
  }
  const q = entry.targetQuery;
  if (!q) {
    // Default continuous modifier without targetQuery targets source card itself
    if (entry.sourceCardId && cards[entry.sourceCardId] && !cards[entry.sourceCardId].isStandbyLeaving) {
      return [cards[entry.sourceCardId]];
    }
    return [];
  }
  if (q.card === "$self" || q.selfOnly) {
    const c = entry.sourceCardId ? cards[entry.sourceCardId] : null;
    return c && !c.isStandbyLeaving ? [c] : [];
  }
  const out = [];
  for (const c of Object.values(cards)) {
    if (c.isStandbyLeaving) continue;
    if (matchesFilter(c, q, entry.sourceOwner)) out.push(c);
  }
  return out;
}

function applyPlayerLevelModifiers(m, entry, players) {
  const selfId = entry.sourceOwner || "p1";
  const oppId = selfId === "p1" ? "p2" : "p1";
  const targetIds = entry.targetOwner === "both"
    ? [selfId, oppId]
    : [
        entry.targetOwner
          ? (entry.targetOwner === "self" ? selfId : entry.targetOwner === "opponent" ? oppId : entry.targetOwner)
          : oppId
      ];

  for (const tid of targetIds) {
    const oppR = players[tid]?.restrictions;
    if (!oppR) continue;
    if (m.noHandUse) oppR.noHandUse = true;
    if (m.noBurst) oppR.noBurst = true;
    if (m.noMagic) oppR.noMagic = true;
    if (m.noEnemyAdvent) oppR.noEnemyAdvent = true;
    if (m.noDeckMill) oppR.noDeckMill = true;
    if (m.noDraw) oppR.noDraw = true;
    if (m.cantSummon) oppR.cantSummon = true;
    if (m.skipNextMainStep) oppR.skipNextMainStep = true;
    if (m.skipNextTurn) oppR.skipNextTurn = true;
    if (m.suppressEnemyDrawNexus) oppR.suppressEnemyDrawNexus = true;
    if (m.noSummonEffect) oppR.noSummonEffect = true;
    if (m.noEndAttackStep) oppR.noEndAttackStep = true;
    if (m.noEndTurn) oppR.noEndTurn = true;
    if (m.noLeaveFieldReplace) oppR.noLeaveFieldReplace = true;
    if (m.opponentLifeLocked) oppR.opponentLifeLocked = true;
    if (m.blockTaxReturnSpirit) {
      oppR.blockTaxReturnSpirit = Math.max(oppR.blockTaxReturnSpirit || 0, Number(m.blockTaxReturnSpirit));
    }
  }

  const selfR = players[selfId]?.restrictions;
  if (selfR) {
    if (m.handImmuneToOppEffects) selfR.handImmuneToOppEffects = true;
    if (m.openhandProtected) selfR.openhandProtected = true;
    if (m.godCoresProtected) selfR.godCoresProtected = true;
    if (m.lifeCannotHitZeroByEffect) selfR.lifeCannotHitZeroByEffect = true;
    if (m.selfLifeLocked) selfR.selfLifeLocked = true;
    if (m.immuneLifeLossBelowCost) {
      selfR.immuneLifeLossBelowCost = Math.max(selfR.immuneLifeLossBelowCost || 0, Number(m.immuneLifeLossBelowCost));
    }
    if (m.lifeGuardExceptCost3to6) selfR.lifeGuardExceptCost3to6 = true;
    if (m.lifeGuardLowCore) {
      selfR.lifeGuardLowCore = Math.max(selfR.lifeGuardLowCore || 0, Number(m.lifeGuardLowCore));
    }
    if (m.lifeGuardAttackerQuery) selfR.lifeGuardAttackerQueries.push(m.lifeGuardAttackerQuery);
    if (m.cost5AttackBurnOne) selfR.cost5AttackBurnOne = true;
    if (m.sagittNovaClashBurn) {
      selfR.sagittNovaClashBurn = Math.max(selfR.sagittNovaClashBurn || 0, Number(m.sagittNovaClashBurn));
    }
    if (m.bpClashCoresToTrash) selfR.bpClashCoresToTrashRules.push(m.bpClashCoresToTrash);
    if (typeof m.maxLifeLossPerAttack === "number") {
      selfR.maxLifeLossPerAttack = selfR.maxLifeLossPerAttack === null
        ? m.maxLifeLossPerAttack
        : Math.min(selfR.maxLifeLossPerAttack, m.maxLifeLossPerAttack);
    }
  }
}

/**
 * Layer 4 Unified Immunity Query.
 * Called by ALL Ops (MOVE_CARDS, MOVE_CORES, SET_CARD_STATE, ADD_MODIFIER, BP_COMPARE).
 */
export function canEffectAffectTarget(computed, sourceCtx, targetCardId, effectCategory = "general") {
  const target = computed.cards[targetCardId];
  if (!target) return { allowed: false, reason: "target_not_found" };
  if (target.isStandbyLeaving) return { allowed: false, reason: "target_standby_leaving" };

  const sourceOwner = sourceCtx.owner || "p1";
  const isOpponentEffect = sourceOwner !== target.controller;
  const isSelfSource = Boolean(sourceCtx.sourceCardId && sourceCtx.sourceCardId === targetCardId);

  // 1. Grandwalker built-in hard isolation (blocks BOTH opponent and own generic effects unless explicit)
  if (target.isGrandwalker && !isSelfSource && !sourceCtx.canAffectGrandwalker) {
    return { allowed: false, reason: "grandwalker_isolation" };
  }

  // Own effects are not blocked by opponent-only immunities
  if (!isOpponentEffect) return { allowed: true, reason: null };

  const targetPlayerR = computed.players[target.controller]?.restrictions;
  const sourceComp = sourceCtx.sourceCardId ? computed.cards[sourceCtx.sourceCardId] : null;
  const unpreventable = Boolean(sourceCtx.unpreventable || sourceComp?.immunity?.unpreventable);

  // Grandwalker Core Protection (blocks opponent core removal even when canAffectGrandwalker is true)
  if (target.isGrandwalker && effectCategory === "core_move" && targetPlayerR?.godCoresProtected && !unpreventable) {
    return { allowed: false, reason: "god_cores_protected" };
  }

  // Hand / Openhand zone protections
  if (target.zone === "hand" && targetPlayerR?.handImmuneToOppEffects && !unpreventable) {
    return { allowed: false, reason: "hand_protected" };
  }
  if (target.zone === "openhand" && targetPlayerR?.openhandProtected && !unpreventable) {
    return { allowed: false, reason: "openhand_protected" };
  }

  // Unpreventable bypasses armor & type immunities (but not Grandwalker hard isolation above)
  if (unpreventable) return { allowed: true, reason: null };

  const imm = target.immunity;

  // Global opponent-effect immunity
  if (imm.immuneToOppEffects) return { allowed: false, reason: "immune_to_opp_effects" };

  // Category-specific immunities
  if (effectCategory === "destroy" && imm.immuneToOppDestroy) {
    return { allowed: false, reason: "immune_to_opp_destroy" };
  }
  if (effectCategory === "bounce" && imm.immuneToOppBounce) {
    return { allowed: false, reason: "immune_to_opp_bounce" };
  }
  if (effectCategory === "core_move" && imm.immuneToOppCoreMove) {
    return { allowed: false, reason: "immune_to_opp_core_move" };
  }
  if (sourceCtx.isBurst && imm.immuneToOppBurst) {
    return { allowed: false, reason: "immune_to_opp_burst" };
  }

  // Source type immunity
  const rawSrcType = sourceCtx.sourceType || sourceComp?.type || "Spirit";
  const normSrcType = normalizeCardType(rawSrcType);
  const srcTypeKey = normSrcType === "ContractSpirit" ? "spirit"
    : normSrcType === "ContractNexus" ? "nexus"
    : normSrcType.toLowerCase();

  if (imm.immuneToOpponentTypes.has(srcTypeKey)) {
    return { allowed: false, reason: `immune_to_type_${srcTypeKey}` };
  }

  // Colorless penetration: source has NO colors -> bypasses Armor / HeavyArmor / SuperHeavyArmor
  const isColorless = Boolean(sourceCtx.colorless || sourceComp?.colorless);
  const srcColors = isColorless
    ? []
    : (Array.isArray(sourceCtx.colors) ? sourceCtx.colors : (sourceComp?.colors || []));

  if (srcColors.length > 0) {
    // Super Heavy Armor (blocks all types including Ultimate)
    for (const c of srcColors) {
      if (imm.superHeavyArmor.has(c)) {
        return { allowed: false, reason: `super_heavy_armor_${c}` };
      }
    }
    // Heavy Armor (blocks all types including Ultimate)
    for (const c of srcColors) {
      if (imm.heavyArmor.has(c)) {
        return { allowed: false, reason: `heavy_armor_${c}` };
      }
    }
    // Regular Armor (does NOT block Ultimate!)
    if (normSrcType !== "Ultimate") {
      for (const c of srcColors) {
        if (imm.armor.has(c)) {
          return { allowed: false, reason: `armor_${c}` };
        }
      }
    }
  }

  return { allowed: true, reason: null };
}

/**
 * Layer 5 Unified "Cannot / 不能" Adjudicator.
 * Rule: "Cannot" ALWAYS takes precedence over "Can" or "Must".
 */
export function checkActionPermission(state, computed, action) {
  const player = action.player || state.activePlayer;
  const pR = computed.players[player]?.restrictions;
  const card = action.cardId ? computed.cards[action.cardId] : null;
  const cR = card?.restrictions;

  switch (action.type) {
    case "USE_FROM_HAND":
      if (pR?.noHandUse) return { allowed: false, reason: "noHandUse" };
      if (cR?.cannotBeUsed) return { allowed: false, reason: "cannotBeUsed" };
      return { allowed: true, reason: null };

    case "USE_FROM_OPENHAND":
      if (cR?.cannotBeUsed) return { allowed: false, reason: "cannotBeUsed" };
      return { allowed: true, reason: null };

    case "MILL_DECK":
      if (pR?.noDeckMill) return { allowed: false, reason: "noDeckMill" };
      return { allowed: true, reason: null };

    case "USE_MAGIC":
      if (pR?.noMagic) return { allowed: false, reason: "noMagic" };
      if (action.fromZone === "hand" && pR?.noHandUse) return { allowed: false, reason: "noHandUse" };
      if (cR?.cannotBeUsed) return { allowed: false, reason: "cannotBeUsed" };
      return { allowed: true, reason: null };

    case "ACTIVATE_BURST":
      if (pR?.noBurst) return { allowed: false, reason: "noBurst" };
      return { allowed: true, reason: null };

    case "ADVENT":
      if (pR?.noEnemyAdvent) return { allowed: false, reason: "noEnemyAdvent" };
      return { allowed: true, reason: null };

    case "DRAW":
      if (pR?.noDraw) return { allowed: false, reason: "noDraw" };
      return { allowed: true, reason: null };

    case "SUMMON":
      if (pR?.cantSummon) return { allowed: false, reason: "cantSummon" };
      return { allowed: true, reason: null };

    case "ATTACK":
      if (cR?.cantAttack || cR?.cantAttackOrBlock) return { allowed: false, reason: "cantAttack" };
      return { allowed: true, reason: null };

    case "BLOCK": {
      if (cR?.cantBlock || cR?.cantAttackOrBlock) return { allowed: false, reason: "cantBlock" };
      const attacker = action.attackerId ? computed.cards[action.attackerId] : null;
      if (attacker?.restrictions?.unblockable) return { allowed: false, reason: "unblockable" };
      return { allowed: true, reason: null };
    }

    case "END_ATTACK_STEP":
      if (pR?.noEndAttackStep) return { allowed: false, reason: "noEndAttackStep" };
      return { allowed: true, reason: null };

    case "END_TURN":
      if (pR?.noEndTurn) return { allowed: false, reason: "noEndTurn" };
      return { allowed: true, reason: null };

    case "MOVE_CORES_FROM_CARD":
      if (cR?.cannotMoveCores) return { allowed: false, reason: "cannotMoveCores" };
      return { allowed: true, reason: null };

    default:
      return { allowed: true, reason: null };
  }
}

/**
 * Shared Brave legality validator used by BOTH ATTACH_BRAVE and Post-Effect SBA forced detachment.
 */
export function canBraveAttachToHost(computed, braveId, hostId, slot = null) {
  const brave = computed.cards[braveId];
  const host = computed.cards[hostId];
  if (!brave || !host) return { valid: false, reason: "card_not_found" };
  if (brave.isStandbyLeaving || host.isStandbyLeaving) return { valid: false, reason: "standby_leaving" };
  if (host.isSoulState) return { valid: false, reason: "host_soul_state" };
  if (host.adventHostId) return { valid: false, reason: "host_is_under_card" };
  if (brave.controller !== host.controller) return { valid: false, reason: "different_controller" };
  if (host.zone !== "field" && host.zone !== "god") return { valid: false, reason: "host_not_on_field" };

  const cond = brave.braveCondition || {};
  // Type check (defaults to Spirit/ContractSpirit unless braveCondition.types specifies Ultimate/Nexus/Grandwalker)
  const allowedTypes = Array.isArray(cond.types) && cond.types.length > 0
    ? cond.types.map(t => String(t).toLowerCase())
    : ["spirit"];

  const ht = host.type.toLowerCase();
  const typeMatch = allowedTypes.some(t =>
    t === ht ||
    (t === "spirit" && isSpiritLikeType(host.type)) ||
    (t === "nexus" && (ht === "nexus" || ht === "contractnexus")) ||
    ((t === "god" || t === "grandwalker") && host.isGrandwalker)
  );
  if (!typeMatch) return { valid: false, reason: "host_type_mismatch" };

  // Cost check (compare host's non-brave effective cost so attaching doesn't self-validate)
  if (typeof cond.minCost === "number" && host.effectiveCostNoBrave < cond.minCost) {
    return { valid: false, reason: "host_cost_too_low" };
  }
  if (typeof cond.maxCost === "number" && host.effectiveCostNoBrave > cond.maxCost) {
    return { valid: false, reason: "host_cost_too_high" };
  }
  if (Array.isArray(cond.colors) && cond.colors.length > 0) {
    if (!cond.colors.some(c => host.colors.includes(c))) {
      return { valid: false, reason: "host_color_mismatch" };
    }
  }
  if (Array.isArray(cond.families) && cond.families.length > 0) {
    if (!cond.families.some(f => host.families.includes(f))) {
      return { valid: false, reason: "host_family_mismatch" };
    }
  }
  if (Array.isArray(cond.nameIncludes) && cond.nameIncludes.length > 0) {
    const names = [host.name, ...host.aliasNames];
    if (!cond.nameIncludes.some(n => names.some(hn => hn.includes(n)))) {
      return { valid: false, reason: "host_name_mismatch" };
    }
  }
  if (slot && slot !== "left" && slot !== "right") {
    return { valid: false, reason: "invalid_slot" };
  }
  return { valid: true, reason: null };
}
