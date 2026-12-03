/**
 * Battle Spirits Engine v2 — AST Interpreter.
 * Covers all 8 control nodes (SEQ, IF, PAY_THEN, CHOOSE, DERIVED_BARRIER, TRAILING_MOD, REPEAT, PARAM_OVERRIDE)
 * and all 14 atomic Ops with full formula evaluator, query filters, reveal_deck, reorder_cards,
 * strict Layer 4 immunity, Layer 5 "Cannot" precedence, and JSON-serializable pendingPrompt continuations.
 */

import { createActionOutcome, isSpiritLikeType, isNexusLikeType, normalizeLifetime } from "./schema.js";
import { computeBoardState, canEffectAffectTarget, checkActionPermission, lookupCatalogCard } from "./computed_state.js";

function otherPlayer(p) {
  return p === "p1" ? "p2" : "p1";
}

function getCardCatalog(inst, catalog) {
  if (!inst) return null;
  const num = inst.side === "B" && inst.bSideCatalogNumber ? inst.bSideCatalogNumber : inst.catalogNumber;
  return lookupCatalogCard(catalog, num) || lookupCatalogCard(catalog, inst.catalogNumber);
}

function normalizeZoneKey(z) {
  if (z === "exclude") return "removed";
  if (z === "deck_top" || z === "deck_bottom") return "deck";
  return z;
}

// ===========================================================================
// Safe Recursive Formula Evaluator (Zero eval / Function, 100% deterministic)
// ===========================================================================
function resolveCtxRef(refStr, execCtx) {
  const m = String(refStr || "").trim().match(/^\$ctx\.([A-Za-z0-9_]+)(?:\[(\d+)\])?$/);
  if (!m) return null;
  const val = execCtx?.vars?.[m[1]];
  if (m[2] !== undefined) {
    return Array.isArray(val) ? (val[Number(m[2])] ?? null) : null;
  }
  return val ?? null;
}

function getZoneCards(state, computed, ownerKey, zoneKey, filterObj, execCtx) {
  const selfOwner = execCtx.owner || "p1";
  const targetOwner = ownerKey === "opponent" ? otherPlayer(selfOwner) : (ownerKey === "any" ? "any" : selfOwner);
  const normZone = normalizeZoneKey(zoneKey);
  const q = {
    ...(filterObj && typeof filterObj === "object" ? filterObj : {}),
    owner: targetOwner === "any" ? "any" : (targetOwner === selfOwner ? "self" : "opponent"),
    zones: [normZone]
  };
  return queryCards(state, computed, q, execCtx);
}

function evalBuiltinFunc(name, args, state, computed, execCtx) {
  const owner = execCtx.owner || "p1";
  const opp = otherPlayer(owner);
  const srcComp = execCtx.sourceCardId ? computed?.cards?.[execCtx.sourceCardId] : null;

  switch (name) {
    case "ownCount": return state.players[owner]?.count ?? 0;
    case "oppCount": return state.players[opp]?.count ?? 0;
    case "ownLife": return state.players[owner]?.life ?? 0;
    case "oppLife": return state.players[opp]?.life ?? 0;
    case "ownHandCount":
      return Object.values(state.cards).filter(c => c.owner === owner && c.zone === "hand").length;
    case "enemyHandCount":
      return Object.values(state.cards).filter(c => c.owner === opp && c.zone === "hand").length;
    case "ownOpenhandCount":
      return Object.values(state.cards).filter(c => c.owner === owner && c.zone === "openhand").length;
    case "enemyOpenhandCount":
      return Object.values(state.cards).filter(c => c.owner === opp && c.zone === "openhand").length;
    case "enemyHandAndOpenhandCount":
      return Object.values(state.cards).filter(c => c.owner === opp && (c.zone === "hand" || c.zone === "openhand")).length;
    case "ownFieldCores":
      return Object.values(state.cards)
        .filter(c => c.controller === owner && (c.zone === "field" || c.zone === "god") && !c.adventHostId)
        .reduce((s, c) => s + Number(c.cores || 0), 0);
    case "ownSetCardCount":
      return Object.values(state.cards).filter(c => c.owner === owner && (c.zone === "burst" || c.zone === "mirage")).length;
    case "enemyGodCount":
      return Object.values(computed?.cards || {}).filter(c => c.controller === opp && c.isGrandwalker && c.zone === "god" && !c.isStandbyLeaving).length;
    case "enemyTrashSpiritUltCount":
      return Object.values(computed?.cards || {}).filter(c => c.owner === opp && c.zone === "trash" && (isSpiritLikeType(c.type) || c.type === "Ultimate")).length;
    case "selfLv": return srcComp?.effectiveLv ?? 0;
    case "selfCost": return srcComp?.combinedCost ?? 0;
    case "selfBraveCount": return srcComp?.attachedBraveIds?.length ?? 0;
    case "selfSymbols": return srcComp?.symbols ?? 0;
    case "blockerSymbols": {
      const bid = state.v2?.activeBattle?.blockerId || execCtx.event?.blockerId;
      return bid ? (computed?.cards?.[bid]?.symbols ?? 0) : 0;
    }
    case "selfNameIncludes": {
      const needle = String(args[0] ?? "");
      if (!srcComp || !needle) return 0;
      return [srcComp.name, ...(srcComp.aliasNames || [])].some(n => n.includes(needle)) ? 1 : 0;
    }
    case "returnedDeckCount":
      return execCtx.event?.returnedCount ?? execCtx.vars?.returnedCount ?? (Array.isArray(execCtx.vars?.ret) ? execCtx.vars.ret.length : 1);
    case "destroyedCount":
    case "totalDestroyedCount":
      return Array.isArray(execCtx.vars?.destroyed) ? execCtx.vars.destroyed.length : (execCtx.lastOutcome?.actualCount ?? 0);
    case "len": {
      const v = args[0];
      if (Array.isArray(v)) return v.length;
      if (typeof v === "string") return v.length;
      return Number(v ? 1 : 0);
    }
    case "cardCost": {
      const cid = Array.isArray(args[0]) ? args[0][0] : args[0];
      return cid && computed?.cards?.[cid] ? computed.cards[cid].combinedCost : 0;
    }
    case "sumCost": {
      const arr = Array.isArray(args[0]) ? args[0] : (args[0] ? [args[0]] : []);
      return arr.reduce((s, cid) => s + (computed?.cards?.[cid]?.combinedCost ?? 0), 0);
    }
    case "zoneCardCount": {
      const [owKey, zKey, filterObj] = args;
      return getZoneCards(state, computed, owKey, zKey, filterObj, execCtx).length;
    }
    case "floor": return Math.floor(Number(args[0] ?? 0));
    case "ceil": return Math.ceil(Number(args[0] ?? 0));
    case "min": return Math.min(...args.map(a => Number(a ?? 0)));
    case "max": return Math.max(...args.map(a => Number(a ?? 0)));
    case "abs": return Math.abs(Number(args[0] ?? 0));
    default: return 0;
  }
}

function tokenizeExpr(str) {
  const tokens = [];
  let i = 0;
  while (i < str.length) {
    const ch = str[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === "'" || ch === '"') {
      const q = ch;
      let val = "";
      i++;
      while (i < str.length && str[i] !== q) {
        if (str[i] === "\\" && i + 1 < str.length) { i++; val += str[i++]; }
        else val += str[i++];
      }
      if (str[i] === q) i++;
      tokens.push({ type: "str", value: val });
      continue;
    }
    const two = str.slice(i, i + 2);
    if (["==", "!=", ">=", "<=", "&&", "||"].includes(two)) {
      tokens.push({ type: "op", value: two });
      i += 2;
      continue;
    }
    if ("+-*/()?:,><{}[]".includes(ch)) {
      tokens.push({ type: "punc", value: ch });
      i++;
      continue;
    }
    if (/[0-9]/.test(ch)) {
      let num = "";
      while (i < str.length && /[0-9.]/.test(str[i])) num += str[i++];
      tokens.push({ type: "num", value: Number(num) });
      continue;
    }
    if (ch === "$" && str.slice(i, i + 5) === "$ctx.") {
      let ref = "";
      while (i < str.length && /[A-Za-z0-9_$.\[\]]/.test(str[i])) ref += str[i++];
      tokens.push({ type: "ctx", value: ref });
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let id = "";
      while (i < str.length && /[A-Za-z0-9_]/.test(str[i])) id += str[i++];
      tokens.push({ type: "id", value: id });
      continue;
    }
    i++;
  }
  return tokens;
}

export function evalExpr(expr, state, execCtx, computed = null) {
  if (typeof expr === "number") return Number.isFinite(expr) ? expr : 0;
  if (typeof expr === "boolean") return expr ? 1 : 0;
  const s = String(expr || "").trim();
  if (!s) return 0;
  const simpleNum = Number(s);
  if (Number.isFinite(simpleNum)) return simpleNum;

  const tokens = tokenizeExpr(s);
  let pos = 0;
  const peek = () => tokens[pos] || null;
  const next = () => tokens[pos++] || null;

  function parseTernary() {
    let cond = parseOr();
    if (peek()?.type === "punc" && peek().value === "?") {
      next();
      const tVal = parseTernary();
      if (peek()?.type === "punc" && peek().value === ":") next();
      const fVal = parseTernary();
      return cond ? tVal : fVal;
    }
    return cond;
  }
  function parseOr() {
    let left = parseAnd();
    while (peek()?.type === "op" && peek().value === "||") {
      next();
      const right = parseAnd();
      left = (left || right) ? 1 : 0;
    }
    return left;
  }
  function parseAnd() {
    let left = parseCmp();
    while (peek()?.type === "op" && peek().value === "&&") {
      next();
      const right = parseCmp();
      left = (left && right) ? 1 : 0;
    }
    return left;
  }
  function parseCmp() {
    let left = parseAdd();
    while (peek() && ((peek().type === "op" && ["==", "!=", ">=", "<="].includes(peek().value)) || (peek().type === "punc" && (peek().value === ">" || peek().value === "<")))) {
      const op = next().value;
      const right = parseAdd();
      if (op === "==") left = left == right ? 1 : 0;
      else if (op === "!=") left = left != right ? 1 : 0;
      else if (op === ">=") left = Number(left) >= Number(right) ? 1 : 0;
      else if (op === "<=") left = Number(left) <= Number(right) ? 1 : 0;
      else if (op === ">") left = Number(left) > Number(right) ? 1 : 0;
      else if (op === "<") left = Number(left) < Number(right) ? 1 : 0;
    }
    return left;
  }
  function parseAdd() {
    let left = parseMul();
    while (peek()?.type === "punc" && (peek().value === "+" || peek().value === "-")) {
      const op = next().value;
      const right = parseMul();
      left = op === "+" ? Number(left) + Number(right) : Number(left) - Number(right);
    }
    return left;
  }
  function parseMul() {
    let left = parseUnary();
    while (peek()?.type === "punc" && (peek().value === "*" || peek().value === "/")) {
      const op = next().value;
      const right = parseUnary();
      left = op === "*" ? Number(left) * Number(right) : (Number(right) === 0 ? 0 : Number(left) / Number(right));
    }
    return left;
  }
  function parseUnary() {
    if (peek()?.type === "punc" && peek().value === "-") {
      next();
      return -Number(parseUnary());
    }
    return parsePrimary();
  }
  function parseArray() {
    next(); // [
    const arr = [];
    while (peek() && !(peek().type === "punc" && peek().value === "]")) {
      arr.push(parseTernary());
      if (peek()?.type === "punc" && peek().value === ",") next();
    }
    if (peek()?.value === "]") next();
    return arr;
  }
  function parseObject() {
    next(); // {
    const obj = {};
    while (peek() && !(peek().type === "punc" && peek().value === "}")) {
      const keyTok = next();
      const key = keyTok?.value;
      if (peek()?.type === "punc" && peek().value === ":") next();
      const val = parseTernary();
      if (key !== undefined) obj[key] = val;
      if (peek()?.type === "punc" && peek().value === ",") next();
    }
    if (peek()?.value === "}") next();
    return obj;
  }
  function parsePrimary() {
    const t = peek();
    if (!t) return 0;
    if (t.type === "num") { next(); return t.value; }
    if (t.type === "str") { next(); return t.value; }
    if (t.type === "ctx") { next(); return resolveCtxRef(t.value, execCtx); }
    if (t.type === "punc" && t.value === "(") {
      next();
      const val = parseTernary();
      if (peek()?.value === ")") next();
      return val;
    }
    if (t.type === "punc" && t.value === "[") return parseArray();
    if (t.type === "punc" && t.value === "{") return parseObject();
    if (t.type === "id") {
      next();
      if (t.value === "true") return 1;
      if (t.value === "false") return 0;
      if (peek()?.type === "punc" && peek().value === "(") {
        next();
        const args = [];
        while (peek() && !(peek().type === "punc" && peek().value === ")")) {
          args.push(parseTernary());
          if (peek()?.type === "punc" && peek().value === ",") next();
        }
        if (peek()?.value === ")") next();
        return evalBuiltinFunc(t.value, args, state, computed, execCtx);
      }
      return execCtx?.vars?.[t.value] ?? 0;
    }
    next();
    return 0;
  }

  try {
    const res = parseTernary();
    if (typeof res === "number") return Number.isFinite(res) ? res : 0;
    if (typeof res === "boolean") return res ? 1 : 0;
    const n = Number(res);
    return Number.isFinite(n) ? n : 0;
  } catch (_e) {
    return 0;
  }
}

// ===========================================================================
// Unified Card Query Engine (All 489-card filter attributes)
// ===========================================================================
function cardMatchesSingleQuery(state, computed, catalog, c, query, execCtx) {
  const owner = execCtx.owner || "p1";
  const inst = state.cards[c.id];
  const cat = catalog ? getCardCatalog(inst, catalog) : null;

  if (c.isStandbyLeaving) return false;

  // Handle special pseudo-zones: soul_state / advent_source / exclude
  const rawZones = Array.isArray(query.zones) ? query.zones : [];
  const wantsAdventSource = rawZones.includes("advent_source") || Boolean(query.includeUnderCards);
  const wantsSoulState = rawZones.includes("soul_state") || Boolean(query.includeSoulState);
  if (c.adventHostId && !wantsAdventSource) return false;
  if (c.isSoulState && !wantsSoulState && !query.allowSoulState) return false;

  if (query.owner === "self" && c.controller !== owner && c.owner !== owner) return false;
  if (query.owner === "self" && (c.zone === "field" || c.zone === "god") && c.controller !== owner) return false;
  if (query.owner === "self" && c.zone !== "field" && c.zone !== "god" && c.owner !== owner) return false;
  if (query.owner === "opponent") {
    const isOpp = (c.zone === "field" || c.zone === "god") ? c.controller !== owner : c.owner !== owner;
    if (!isOpp) return false;
  }
  if (query.excludeSelf && c.id === execCtx.sourceCardId) return false;

  if (rawZones.length > 0) {
    const zoneMatch = rawZones.some(z => {
      if (z === "soul_state") return Boolean(c.isSoulState);
      if (z === "advent_source") return Boolean(c.adventHostId);
      return normalizeZoneKey(z) === c.zone;
    });
    if (!zoneMatch) return false;
  }

  if (Array.isArray(query.types) && query.types.length > 0) {
    const ok = query.types.some(t => {
      const tl = String(t).toLowerCase();
      const cl = c.type.toLowerCase();
      return (
        tl === cl ||
        (tl === "spirit" && isSpiritLikeType(c.type)) ||
        (tl === "nexus" && isNexusLikeType(c.type)) ||
        ((tl === "god" || tl === "grandwalker") && c.isGrandwalker) ||
        (tl === "burst" && (c.zone === "burst" || Boolean(cat?.effects?.some(e => e.burstSpec || e.events?.includes("ON_BURST")))))
      );
    });
    if (!ok) return false;
  }

  if (Array.isArray(query.colors) && query.colors.length > 0) {
    if (!query.colors.some(col => c.colors.includes(col))) return false;
  }
  if (query.pureColor) {
    if (!(c.colors.length === 1 && c.colors[0] === query.pureColor)) return false;
  }
  if (Array.isArray(query.families) && query.families.length > 0) {
    if (!query.families.some(f => c.families.includes(f))) return false;
  }
  if (Array.isArray(query.familiesAll) && query.familiesAll.length > 0) {
    if (!query.familiesAll.every(f => c.families.includes(f))) return false;
  }
  if (Array.isArray(query.excludeFamilies) && query.excludeFamilies.length > 0) {
    if (query.excludeFamilies.some(f => c.families.includes(f))) return false;
  }
  if (query.sameFamilyAs) {
    const refId = query.sameFamilyAs === "$self" ? execCtx.sourceCardId : resolveCtxRef(query.sameFamilyAs, execCtx);
    const refCard = refId ? computed.cards[Array.isArray(refId) ? refId[0] : refId] : null;
    if (!refCard || !refCard.families.some(f => c.families.includes(f))) return false;
  }

  const allNames = [c.name, ...(c.aliasNames || [])];
  if (Array.isArray(query.nameIncludes) && query.nameIncludes.length > 0) {
    if (!query.nameIncludes.some(n => allNames.some(cn => cn.includes(n)))) return false;
  }
  if (query.excludeNameExact) {
    const ex = Array.isArray(query.excludeNameExact) ? query.excludeNameExact : [query.excludeNameExact];
    if (ex.some(n => allNames.includes(n))) return false;
  }
  if (query.excludeNameContains) {
    const ex = Array.isArray(query.excludeNameContains) ? query.excludeNameContains : [query.excludeNameContains];
    if (ex.some(n => allNames.some(cn => cn.includes(n)))) return false;
  }

  const costVal = query.printedCostOnly
    ? c.printedCost
    : ((query.ignoreBraveCost || query.baseCostOnly) ? c.effectiveCostNoBrave : c.combinedCost);
  if (typeof query.exactCost === "number" && costVal !== query.exactCost) return false;
  if (Array.isArray(query.exactCosts) && query.exactCosts.length > 0 && !query.exactCosts.includes(costVal)) return false;
  if (typeof query.minCost === "number" && costVal < query.minCost) return false;
  if (typeof query.maxCost === "number" && costVal > query.maxCost) return false;
  if (query.maxCostExpr) {
    const lim = evalExpr(query.maxCostExpr, state, execCtx, computed);
    if (costVal > lim) return false;
  }

  const maxBpVal = query.maxBp ?? query.maxBP;
  const minBpVal = query.minBp ?? query.minBP;
  if (typeof maxBpVal === "number" && c.effectiveBp > maxBpVal) return false;
  if (typeof minBpVal === "number" && c.effectiveBp < minBpVal) return false;
  if (query.maxBpExpr || query.maxBPExpr) {
    const lim = evalExpr(query.maxBpExpr || query.maxBPExpr, state, execCtx, computed);
    if (c.effectiveBp > lim) return false;
  }

  if (typeof query.exactLv === "number" && c.effectiveLv !== query.exactLv) return false;
  if (typeof query.minLv === "number" && c.effectiveLv < query.minLv) return false;
  if (typeof query.maxLv === "number" && c.effectiveLv > query.maxLv) return false;

  if (typeof query.exactCores === "number" && c.cores !== query.exactCores) return false;
  if (typeof query.minCores === "number" && c.cores < query.minCores) return false;
  if (typeof query.maxCores === "number" && c.cores > query.maxCores) return false;

  if (typeof query.exactSymbols === "number" && c.symbols !== query.exactSymbols) return false;
  if (typeof query.minSymbols === "number" && c.symbols < query.minSymbols) return false;
  if (typeof query.maxSymbols === "number" && c.symbols > query.maxSymbols) return false;
  if (query.maxSymbolsExpr) {
    const lim = evalExpr(query.maxSymbolsExpr, state, execCtx, computed);
    if (c.symbols > lim) return false;
  }

  if ((query.isBraved === true || query.requireBraved === true) && !c.isBraved) return false;
  if (query.isBraved === false && c.isBraved) return false;
  if ((query.exhausted === true || query.exhaustedOnly === true) && !c.exhausted) return false;
  if ((query.exhausted === false || query.refreshedOnly === true) && c.exhausted) return false;
  if (query.spiritStateOnly && !isSpiritLikeType(c.type)) return false;
  if (query.turnableOnly && !(inst?.side === "A" && inst?.bSideCatalogNumber)) return false;

  const ab = state.v2?.activeBattle;
  if (query.attackingOnly && ab?.attackerId !== c.id) return false;
  if (query.blockingOnly && ab?.blockerId !== c.id) return false;
  if (query.battleParticipant && ab?.attackerId !== c.id && ab?.blockerId !== c.id) return false;

  if (query.hasBurst) {
    const hasB = Boolean(cat?.effects?.some(e => e.burstSpec || e.events?.includes("ON_BURST")) || /【(?:S|Ｓ)?(?:爆裂|バースト)/.test(cat?.effect || ""));
    if (!hasB) return false;
  }
  if (query.hasSoulBurst) {
    const hasSB = Boolean(/【(?:S|Ｓ)(?:爆裂|バースト)/.test(cat?.effect || ""));
    if (!hasSB) return false;
  }
  if (query.hasKeyword) {
    const kw = String(query.hasKeyword);
    const txt = String(cat?.effect || "") + " " + (cat?.effects || []).map(e => e.header || "").join(" ");
    if (!txt.includes(kw)) return false;
  }

  return true;
}

export function queryCards(state, computed, query, execCtx, catalog = null) {
  if (!query || typeof query !== "object") return [];

  if (query.card === "$self" || query.selfOnly) {
    const c = execCtx.sourceCardId ? computed.cards[execCtx.sourceCardId] : null;
    return c && !c.isStandbyLeaving ? [c] : [];
  }
  if (query.card === "$eventTarget" || query.card === "$target") {
    const tid = execCtx.event?.targetCardId || execCtx.event?.cardId;
    const c = tid ? computed.cards[tid] : null;
    return c && !c.isStandbyLeaving ? [c] : [];
  }
  if (typeof query.card === "string" && query.card.startsWith("$ctx.")) {
    const ref = resolveCtxRef(query.card, execCtx);
    const ids = Array.isArray(ref) ? ref : (ref ? [ref] : []);
    return ids.map(id => computed.cards[id]).filter(c => c && !c.isStandbyLeaving);
  }
  if (typeof query.ref === "string" && query.ref.startsWith("$ctx.")) {
    const ref = resolveCtxRef(query.ref, execCtx);
    const ids = Array.isArray(ref) ? ref : (ref ? [ref] : []);
    return ids.map(id => computed.cards[id]).filter(c => c && !c.isStandbyLeaving);
  }
  if (Array.isArray(query.anyOf) && query.anyOf.length > 0) {
    const seen = new Set();
    const merged = [];
    for (const subQ of query.anyOf) {
      for (const c of queryCards(state, computed, subQ, execCtx, catalog)) {
        if (!seen.has(c.id)) {
          seen.add(c.id);
          merged.push(c);
        }
      }
    }
    return merged;
  }

  let out = [];
  for (const c of Object.values(computed.cards)) {
    if (cardMatchesSingleQuery(state, computed, catalog, c, query, execCtx)) {
      out.push(c);
    }
  }

  // Filter highestBP / lowestBP
  if (query.highestBP && out.length > 1) {
    const maxBp = Math.max(...out.map(c => c.effectiveBp));
    out = out.filter(c => c.effectiveBp === maxBp);
  } else if (query.lowestBP && out.length > 1) {
    const minBp = Math.min(...out.map(c => c.effectiveBp));
    out = out.filter(c => c.effectiveBp === minBp);
  }

  // Distinct name filter (preserve first instance per name when auto-selecting)
  if (query.distinctName && out.length > 1) {
    const seenNames = new Set();
    out = out.filter(c => {
      if (seenNames.has(c.name)) return false;
      seenNames.add(c.name);
      return true;
    });
  }

  return out;
}

function buildSourceCtx(state, computed, execCtx, node) {
  const src = execCtx.sourceCardId ? computed.cards[execCtx.sourceCardId] : null;
  const checkGodInQuery = q => Boolean(
    q?.types?.some(t => String(t).toLowerCase() === "god" || String(t).toLowerCase() === "grandwalker") ||
    q?.families?.includes("創界神") ||
    (Array.isArray(q?.zones) && q.zones.length === 1 && q.zones[0] === "god")
  );
  return {
    owner: execCtx.owner || src?.controller || "p1",
    sourceCardId: execCtx.sourceCardId || null,
    sourceType: execCtx.sourceType || src?.type || "Spirit",
    colors: execCtx.colors || src?.colors || [],
    colorless: Boolean(execCtx.colorless || src?.colorless || node?.colorless || node?.asColorless),
    unpreventable: Boolean(execCtx.unpreventable || src?.immunity?.unpreventable || node?.unpreventable || node?.cannotBePrevented),
    isBurst: Boolean(execCtx.isBurst),
    canAffectGrandwalker: Boolean(
      node?.canAffectGrandwalker ||
      node?.modifier?.canAffectGrandwalker ||
      node?.modifier?.zeroGodSymbols ||
      checkGodInQuery(node?.query) ||
      checkGodInQuery(node?.targetQuery) ||
      checkGodInQuery(node?.from?.query) ||
      checkGodInQuery(node?.to?.query)
    )
  };
}

function createPendingPrompt(state, spec) {
  const promptId = `prompt_${state.v2.nextPromptId++}`;
  const prompt = { promptId, ...spec };
  state.v2.pendingPrompt = prompt;
  return createActionOutcome({ status: "PENDING_PROMPT", prompt });
}

// ===========================================================================
// Condition Evaluator (IF / whenCond / TRAILING_MOD / PARAM_OVERRIDE)
// ===========================================================================
export function evaluateCondition(cond, state, computed, execCtx, catalog = null) {
  if (!cond || typeof cond !== "object") return true;
  const owner = execCtx.owner || "p1";
  const opp = otherPlayer(owner);
  const last = execCtx.lastOutcome;
  const srcComp = execCtx.sourceCardId ? computed.cards[execCtx.sourceCardId] : null;

  if (Array.isArray(cond.allOf)) {
    if (!cond.allOf.every(sub => evaluateCondition(sub, state, computed, execCtx, catalog))) return false;
  }
  if (Array.isArray(cond.anyOf) && !cond.matchCard) {
    if (!cond.anyOf.some(sub => evaluateCondition(sub, state, computed, execCtx, catalog))) return false;
  }
  if (cond.not && typeof cond.not === "object") {
    if (evaluateCondition(cond.not, state, computed, execCtx, catalog)) return false;
  }
  if (cond.expr) {
    if (!evalExpr(cond.expr, state, execCtx, computed)) return false;
  }

  if (cond.prevSucceeded || cond.didAction) {
    if (!last) return false;
    const ok = cond.allowPartial
      ? (last.status === "FULL" || last.status === "PARTIAL")
      : last.status === "FULL";
    if (!ok) return false;
  }
  if (cond.prevStatus && last?.status !== cond.prevStatus) return false;
  if (typeof cond.prevMovedCoresMin === "number" && (last?.actualCount ?? 0) < cond.prevMovedCoresMin) return false;
  if (typeof cond.prevVanishedMin === "number" && (last?.actualCount ?? 0) < cond.prevVanishedMin) return false;
  if (typeof cond.prevVanishedCount === "number" && (last?.actualCount ?? 0) !== cond.prevVanishedCount) return false;
  if (cond.vanishedTarget && !(last && last.actualCount > 0)) return false;
  if (cond.prevZeroBpTriggered && !execCtx.vars?.zeroBpTriggered) return false;
  if (cond.prevSummonedAny && !(last?.affectedIds?.length > 0)) return false;
  if (typeof cond.prevPlayedMinCost === "number") {
    const playedIds = execCtx.vars?.played || last?.affectedIds || [];
    const ok = playedIds.some(cid => (computed.cards[cid]?.combinedCost ?? 0) >= cond.prevPlayedMinCost);
    if (!ok) return false;
  }

  const ownCount = state.players[owner]?.count ?? 0;
  const oppCount = state.players[opp]?.count ?? 0;
  const ownLife = state.players[owner]?.life ?? 5;
  const oppLife = state.players[opp]?.life ?? 5;
  if (typeof cond.minCount === "number" && ownCount < cond.minCount) return false;
  if (typeof cond.maxCount === "number" && ownCount > cond.maxCount) return false;
  if (typeof cond.maxOppCount === "number" && oppCount > cond.maxOppCount) return false;
  if (cond.ownCountLessThanOpp && !(ownCount < oppCount)) return false;
  if (typeof cond.minLife === "number" && ownLife < cond.minLife) return false;
  if (typeof cond.maxLife === "number" && ownLife > cond.maxLife) return false;
  if (typeof cond.maxOwnLife === "number" && ownLife > cond.maxOwnLife) return false;
  if (typeof cond.maxOppLife === "number" && oppLife > cond.maxOppLife) return false;

  if (cond.ownAttackStep && !(state.activePlayer === owner && state.phase === "attack")) return false;
  if (cond.oppAttackStep && !(state.activePlayer === opp && state.phase === "attack")) return false;
  if (cond.anyAttackStep && state.phase !== "attack") return false;
  if (cond.selfAttackingOnly && state.v2?.activeBattle?.attackerId !== execCtx.sourceCardId) return false;

  if (cond.soulCoreInTrash && state.players[owner]?.soulCoreZone !== "trash") return false;
  if (cond.soulCoreInCount && state.players[owner]?.soulCoreZone !== "count") return false;
  if (cond.selfInOpenhand && srcComp?.zone !== "openhand") return false;
  if (cond.fromTrashUsed && execCtx.event?.fromZone !== "trash") return false;
  if (cond.summonedByBurst && execCtx.event?.cause !== "burst") return false;
  if (cond.summonedFromZone && execCtx.event?.fromZone !== cond.summonedFromZone) return false;
  if (cond.onlyIfTargetNotSelf && execCtx.event?.cardId === execCtx.sourceCardId) return false;

  if (cond.selfNameIncludes) {
    const needles = Array.isArray(cond.selfNameIncludes) ? cond.selfNameIncludes : [cond.selfNameIncludes];
    const names = srcComp ? [srcComp.name, ...(srcComp.aliasNames || [])] : [];
    if (!needles.some(n => names.some(cn => cn.includes(n)))) return false;
  }

  const ownField = Object.values(computed.cards).filter(c => c.controller === owner && (c.zone === "field" || c.zone === "god") && !c.isStandbyLeaving && !c.adventHostId);
  if (cond.hasCardName) {
    const needles = Array.isArray(cond.hasCardName) ? cond.hasCardName : [cond.hasCardName];
    if (!ownField.some(c => needles.some(n => [c.name, ...c.aliasNames].some(cn => cn.includes(n))))) return false;
  }
  if (cond.hasFamily) {
    const fams = Array.isArray(cond.hasFamily) ? cond.hasFamily : [cond.hasFamily];
    if (!ownField.some(c => fams.some(f => c.families.includes(f)))) return false;
  }
  if (cond.hasGodFamily) {
    const fams = Array.isArray(cond.hasGodFamily) ? cond.hasGodFamily : [cond.hasGodFamily];
    if (!ownField.some(c => c.isGrandwalker && fams.some(f => c.families.includes(f)))) return false;
  }
  if (cond.onlyGodNexusName) {
    const gods = ownField.filter(c => c.isGrandwalker);
    if (gods.length === 0 || !gods.every(g => g.name.includes(cond.onlyGodNexusName))) return false;
  }
  if (cond.hasOwnMirage) {
    if (!state.players[owner]?.mirageCardId) return false;
  }
  if (cond.hasMirageColor) {
    const mid = state.players[owner]?.mirageCardId;
    const mComp = mid ? computed.cards[mid] : null;
    const reqCols = Array.isArray(cond.hasMirageColor) ? cond.hasMirageColor : [cond.hasMirageColor];
    if (!mComp || !reqCols.some(col => mComp.colors.includes(col))) return false;
  }
  if (cond.hasAdventSourceName || cond.hasAdventSourceColor) {
    const underIds = srcComp?.underCardIds || [];
    const unders = underIds.map(id => computed.cards[id]).filter(Boolean);
    if (cond.hasAdventSourceName) {
      const needles = Array.isArray(cond.hasAdventSourceName) ? cond.hasAdventSourceName : [cond.hasAdventSourceName];
      if (!unders.some(u => needles.some(n => u.name.includes(n)))) return false;
    }
    if (cond.hasAdventSourceColor) {
      const cols = Array.isArray(cond.hasAdventSourceColor) ? cond.hasAdventSourceColor : [cond.hasAdventSourceColor];
      if (!unders.some(u => cols.some(col => u.colors.includes(col)))) return false;
    }
  }
  if (typeof cond.minOpenhandCount === "number") {
    const cnt = Object.values(state.cards).filter(c => c.owner === owner && c.zone === "openhand").length;
    if (cnt < cond.minOpenhandCount) return false;
  }
  if (typeof cond.maxEnemyTrashCount === "number") {
    const cnt = Object.values(state.cards).filter(c => c.owner === opp && c.zone === "trash").length;
    if (cnt > cond.maxEnemyTrashCount) return false;
  }
  if (cond.enemyOpenhandHas) {
    const found = queryCards(state, computed, { ...cond.enemyOpenhandHas, owner: "opponent", zones: ["openhand"] }, execCtx, catalog);
    if (found.length === 0) return false;
  }
  if (cond.hasOwnCard) {
    const found = queryCards(state, computed, { ...cond.hasOwnCard, owner: "self" }, execCtx, catalog);
    if (found.length === 0) return false;
  }
  if (cond.hasTarget) {
    const found = queryCards(state, computed, cond.hasTarget, execCtx, catalog);
    if (found.length === 0) return false;
  }
  if (cond.milledAnyMatch || cond.trashedAnyMatch) {
    const q = cond.milledAnyMatch || cond.trashedAnyMatch;
    const ids = execCtx.vars?.milled || execCtx.vars?.trashed || last?.affectedIds || [];
    const ok = ids.some(cid => computed.cards[cid] && cardMatchesSingleQuery(state, computed, catalog, computed.cards[cid], q, execCtx));
    if (!ok) return false;
  }
  if (typeof cond.cardCostMin === "number" || typeof cond.cardCostMax === "number") {
    const cid = execCtx.event?.cardId || last?.affectedIds?.[0];
    const c = cid ? computed.cards[cid] : null;
    if (!c) return false;
    if (typeof cond.cardCostMin === "number" && c.combinedCost < cond.cardCostMin) return false;
    if (typeof cond.cardCostMax === "number" && c.combinedCost > cond.cardCostMax) return false;
  }
  return true;
}

// ===========================================================================
// Node-level Prompt Helper: Enforce confirmation even for sole target!
// ===========================================================================
function shouldPromptForCardSelection(node, query, candidates, choosingPlayer, execCtx) {
  if (query.all) return false;
  if (query.card === "$self" || query.selfOnly || query.card === "$eventTarget" || query.card === "$target") {
    return false;
  }
  const isBlindDeckDraw =
    Array.isArray(query.zones) &&
    query.zones.length === 1 &&
    normalizeZoneKey(query.zones[0]) === "deck" &&
    !node.mode &&
    !node.peekAndPick;
  if (isBlindDeckDraw) return false;

  const isOpponentPickingHiddenHand =
    Array.isArray(query.zones) &&
    query.zones.includes("hand") &&
    candidates.some(c => c.controller !== choosingPlayer);

  const mustPromptForOtherChooser = choosingPlayer !== execCtx.owner;

  if (isOpponentPickingHiddenHand || mustPromptForOtherChooser || node.requirePrompt) {
    return true;
  }
  // Requirement 1: Under interactivePrompts, ALWAYS prompt even for a sole target (candidates.length === 1)
  // AND even for mandatory effects (optional: false), so player confirms target before resolution!
  if (execCtx.interactivePrompts && candidates.length > 0) {
    return true;
  }
  return false;
}

function resolveRequestedCount(node, query, candidates, state, computed, execCtx) {
  if (query.all) return candidates.length;
  if (query.countExpr) {
    return Math.max(0, evalExpr(query.countExpr, state, execCtx, computed));
  }
  if (node.countExpr) {
    return Math.max(0, evalExpr(node.countExpr, state, execCtx, computed));
  }
  if (query.sumLimit) {
    return candidates.length;
  }
  return Math.max(1, Number(query.count ?? 1));
}

function filterBySumLimit(chosen, sumLimit, state, computed, execCtx) {
  if (!sumLimit || typeof sumLimit !== "object") return chosen;
  const maxVal = sumLimit.maxExpr
    ? evalExpr(sumLimit.maxExpr, state, execCtx, computed)
    : Number(sumLimit.max ?? Infinity);
  const field = sumLimit.field || "cost";
  const out = [];
  let sum = 0;
  for (const c of chosen) {
    const v = field === "bp"
      ? c.effectiveBp
      : (sumLimit.ignoreBraveCost ? c.effectiveCostNoBrave : c.combinedCost);
    if (sum + v <= maxVal) {
      out.push(c);
      sum += v;
    }
  }
  return out;
}

/**
 * Execute a v2 AST node (control node or atomic op).
 * Supports resuming from `execCtx.resumeAnswer` when returning from a `PENDING_PROMPT`.
 */
export function executeNode(state, catalog, node, execCtx, helpers) {
  if (!node || typeof node !== "object") {
    return createActionOutcome({ status: "NONE" });
  }

  // Node-level `whenCond` guard
  if (node.whenCond && !execCtx.resumeAnswer) {
    const computed = computeBoardState(state, catalog);
    if (!evaluateCondition(node.whenCond, state, computed, execCtx, catalog)) {
      return createActionOutcome({ status: "NONE" });
    }
  }

  // =========================================================================
  // CONTROL NODES (8 types)
  // =========================================================================
  if (node.type === "SEQ") {
    const nodes = Array.isArray(node.nodes) ? node.nodes : [];
    const startIdx = execCtx._seqResumeIndex ?? 0;
    execCtx._seqResumeIndex = undefined;
    let lastOutcome = createActionOutcome({ status: "NONE" });

    for (let i = startIdx; i < nodes.length; i++) {
      const sub = nodes[i];
      const out = executeNode(state, catalog, sub, execCtx, helpers);
      if (out.status === "PENDING_PROMPT") {
        const p = state.v2.pendingPrompt;
        if (p) {
          p.continuation = p.continuation || {};
          p.continuation.afterSeq = p.continuation.afterSeq || [];
          p.continuation.afterSeq.push({
            remainingNodes: nodes.slice(i + 1),
            execCtx: serializeExecCtx(execCtx)
          });
        }
        return out;
      }
      lastOutcome = out;
      execCtx.lastOutcome = out;
    }
    return lastOutcome;
  }

  if (node.type === "PAY_THEN") {
    const costOut = executeNode(state, catalog, node.cost, execCtx, helpers);
    if (costOut.status === "PENDING_PROMPT") {
      const p = state.v2.pendingPrompt;
      if (p) {
        p.continuation = p.continuation || {};
        p.continuation.payThen = {
          thenNode: node.then,
          allowPartial: Boolean(node.allowPartial),
          execCtx: serializeExecCtx(execCtx)
        };
      }
      return costOut;
    }
    execCtx.lastOutcome = costOut;
    const paid = node.allowPartial
      ? (costOut.status === "FULL" || costOut.status === "PARTIAL")
      : costOut.status === "FULL";
    if (!paid) {
      return costOut;
    }
    return executeNode(state, catalog, node.then, execCtx, helpers);
  }

  if (node.type === "IF") {
    const computed = computeBoardState(state, catalog);
    const ok = evaluateCondition(node.cond || node.condition, state, computed, execCtx, catalog);
    if (ok) return executeNode(state, catalog, node.then, execCtx, helpers);
    if (node.else) return executeNode(state, catalog, node.else, execCtx, helpers);
    return createActionOutcome({ status: "NONE" });
  }

  if (node.type === "CHOOSE") {
    const options = Array.isArray(node.options) ? node.options : [];
    if (options.length === 0) return createActionOutcome({ status: "NONE" });
    let chosenIdx = null;
    if (execCtx.resumeAnswer && execCtx.resumeAnswer.type === "CHOOSE_OPTION") {
      if (execCtx.resumeAnswer.cancelled) {
        execCtx.resumeAnswer = null;
        return createActionOutcome({ status: "CANCELLED" });
      }
      chosenIdx = execCtx.resumeAnswer.optionIndex;
      execCtx.resumeAnswer = null;
    } else if (Array.isArray(execCtx.selections) && execCtx.selections.length > 0) {
      const nextSel = execCtx.selections.shift();
      if (typeof nextSel === "number") chosenIdx = nextSel;
    }
    if (chosenIdx === null || chosenIdx === undefined) {
      return createPendingPrompt(state, {
        type: "CHOOSE_OPTION",
        player: execCtx.owner,
        visibility: "public",
        optional: Boolean(node.optional),
        text: node.text || "選擇一個選項",
        options: options.map((o, idx) => ({ index: idx, text: o.text || `選項 ${idx + 1}` })),
        continuation: {
          resumeNode: node,
          execCtx: serializeExecCtx(execCtx)
        }
      });
    }
    if (chosenIdx < 0 || chosenIdx >= options.length) {
      return createActionOutcome({ status: "CANCELLED" });
    }
    return executeNode(state, catalog, options[chosenIdx], execCtx, helpers);
  }

  if (node.type === "DERIVED_BARRIER") {
    if (node.before) {
      if (helpers.pushChildTriggerFrame) helpers.pushChildTriggerFrame(state);
      const preOut = executeNode(state, catalog, node.before, execCtx, helpers);
      if (preOut.status === "PENDING_PROMPT") {
        const p = state.v2.pendingPrompt;
        if (p) {
          p.continuation = p.continuation || {};
          p.continuation.afterSeq = p.continuation.afterSeq || [];
          p.continuation.afterSeq.push({
            remainingNodes: [{ type: "DERIVED_BARRIER", after: node.after }],
            execCtx: serializeExecCtx(execCtx)
          });
        }
        return preOut;
      }
      execCtx.lastOutcome = preOut;
    }
    const barrierOut = helpers.runDerivedBarrier(state, catalog, execCtx, node);
    if (barrierOut && barrierOut.status === "PENDING_PROMPT") {
      const p = state.v2.pendingPrompt;
      if (p && node.after) {
        p.continuation = p.continuation || {};
        p.continuation.afterSeq = p.continuation.afterSeq || [];
        p.continuation.afterSeq.push({
          remainingNodes: [node.after],
          execCtx: serializeExecCtx(execCtx)
        });
      }
      return barrierOut;
    }
    if (node.after) {
      return executeNode(state, catalog, node.after, execCtx, helpers);
    }
    return createActionOutcome({ status: "FULL" });
  }

  if (node.type === "TRAILING_MOD") {
    const computed = computeBoardState(state, catalog);
    if (node.cond && !evaluateCondition(node.cond, state, computed, execCtx, catalog)) {
      return node.body ? executeNode(state, catalog, node.body, execCtx, helpers) : createActionOutcome({ status: "NONE" });
    }
    const modPayload = node.modifier ? { ...node.modifier } : {};
    if (node.modKind === "unpreventable" || node.modKind === "cannotBePrevented") {
      modPayload.unpreventable = true;
      execCtx.unpreventable = true;
    }
    if (node.modKind === "colorless") {
      modPayload.colorless = true;
      execCtx.colorless = true;
    }
    const modId = `mod_trail_${state.v2.nextModId++}`;
    state.v2.modifiers.push({
      id: modId,
      sourceCardId: execCtx.sourceCardId || null,
      sourceOwner: execCtx.owner || "p1",
      targetCardId: node.targetCardId || null,
      targetQuery: node.targetQuery || null,
      modifier: modPayload,
      lifetime: "event",
      createdTurn: state.turn,
      createdBy: execCtx.owner || "p1",
      trailingExecId: execCtx.execId
    });
    const out = node.body
      ? executeNode(state, catalog, node.body, execCtx, helpers)
      : createActionOutcome({ status: "FULL" });
    if (out.status !== "PENDING_PROMPT" && node.body) {
      state.v2.modifiers = state.v2.modifiers.filter(m => m.id !== modId);
    }
    return out;
  }

  if (node.type === "REPEAT") {
    const computed = computeBoardState(state, catalog);
    const totalTimes = Math.min(
      20,
      Math.max(0, Number(node.timesExpr ? evalExpr(node.timesExpr, state, execCtx, computed) : (node.times ?? 1)))
    );
    let last = createActionOutcome({ status: "NONE" });
    for (let i = 0; i < totalTimes; i++) {
      last = executeNode(state, catalog, node.body, execCtx, helpers);
      if (last.status === "PENDING_PROMPT") {
        const remaining = totalTimes - i - 1;
        if (remaining > 0 && state.v2.pendingPrompt) {
          const p = state.v2.pendingPrompt;
          p.continuation = p.continuation || {};
          p.continuation.afterSeq = p.continuation.afterSeq || [];
          p.continuation.afterSeq.push({
            remainingNodes: [{ type: "REPEAT", times: remaining, body: node.body }],
            execCtx: serializeExecCtx(execCtx)
          });
        }
        return last;
      }
      if (last.status === "CANCELLED") return last;
    }
    return last;
  }

  if (node.type === "PARAM_OVERRIDE") {
    const computed = computeBoardState(state, catalog);
    let shouldOverride = true;
    if (node.cond) {
      shouldOverride = evaluateCondition(node.cond, state, computed, execCtx, catalog);
    }
    if (shouldOverride && node.cost) {
      const costOut = executeNode(state, catalog, node.cost, execCtx, helpers);
      if (costOut.status === "PENDING_PROMPT") {
        const p = state.v2.pendingPrompt;
        if (p) {
          p.continuation = p.continuation || {};
          p.continuation.payThen = {
            thenNode: applyParamOverrides(node.body, node.overrides || node.overrideParams),
            allowPartial: false,
            execCtx: serializeExecCtx(execCtx)
          };
        }
        return costOut;
      }
      shouldOverride = costOut.status === "FULL";
    }
    const targetBody = shouldOverride
      ? applyParamOverrides(node.body, node.overrides || node.overrideParams)
      : node.body;
    return executeNode(state, catalog, targetBody, execCtx, helpers);
  }

  // =========================================================================
  // ATOMIC OPS (14 ops)
  // =========================================================================
  switch (node.op) {
    case "MOVE_CARDS":
      return opMoveCards(state, catalog, node, execCtx, helpers);
    case "MOVE_CORES":
      return opMoveCores(state, catalog, node, execCtx, helpers);
    case "SET_CARD_STATE":
      return opSetCardState(state, catalog, node, execCtx, helpers);
    case "ADD_MODIFIER":
      return opAddModifier(state, catalog, node, execCtx);
    case "MODIFY_COUNTER":
      return opModifyCounter(state, catalog, node, execCtx, helpers);
    case "MOVE_SOUL_CORE":
      return opMoveSoulCore(state, catalog, node, execCtx, helpers);
    case "ATTACH_CARD":
      return opAttachCard(state, catalog, node, execCtx, helpers);
    case "GRAN_RELEASE":
      return opGranRelease(state, catalog, node, execCtx, helpers);
    case "ACTIVATE_BURST":
      return opActivateBurst(state, catalog, node, execCtx, helpers);
    case "BP_COMPARE":
      return opBpCompare(state, catalog, node, execCtx, helpers);
    case "INVOKE_CARD_EFFECT":
      return opInvokeCardEffect(state, catalog, node, execCtx, helpers);
    case "CONTROL_FLOW_PHASE":
      return opControlFlowPhase(state, catalog, node, execCtx);
    case "CHANGE_SWAP":
      return opChangeSwap(state, catalog, node, execCtx, helpers);
    case "REORDER_CARDS":
      return opReorderCards(state, catalog, node, execCtx);
    default:
      return createActionOutcome({ status: "NONE" });
  }
}

function applyParamOverrides(body, overrides) {
  if (!body || !overrides || typeof overrides !== "object") return body;
  const cloned = JSON.parse(JSON.stringify(body));
  for (const [k, v] of Object.entries(overrides)) {
    if (k.includes(".")) {
      const parts = k.split(".");
      let cur = cloned;
      for (let i = 0; i < parts.length - 1; i++) {
        if (!cur[parts[i]] || typeof cur[parts[i]] !== "object") cur[parts[i]] = {};
        cur = cur[parts[i]];
      }
      cur[parts[parts.length - 1]] = v;
    } else if (cloned.query && k in cloned.query) {
      cloned.query[k] = v;
    } else {
      cloned[k] = v;
    }
  }
  return cloned;
}

function serializeExecCtx(execCtx) {
  return {
    execId: execCtx.execId,
    owner: execCtx.owner,
    sourceCardId: execCtx.sourceCardId,
    sourceType: execCtx.sourceType,
    colors: execCtx.colors,
    colorless: execCtx.colorless,
    unpreventable: execCtx.unpreventable,
    isBurst: execCtx.isBurst,
    cause: execCtx.cause,
    usageCommit: execCtx.usageCommit || null,
    event: execCtx.event || null,
    vars: execCtx.vars || {},
    lifeReduceDelta: Number(execCtx.lifeReduceDelta || 0),
    lastOutcome: execCtx.lastOutcome || null,
    interactiveOrder: Boolean(execCtx.interactiveOrder),
    interactivePrompts: Boolean(execCtx.interactivePrompts),
    interactiveBurst: Boolean(execCtx.interactiveBurst),
    interactiveConfirm: Boolean(execCtx.interactiveConfirm)
  };
}

// ===========================================================================
// OP 1: MOVE_CARDS (including reveal_deck, sumLimit, card_owner, single-target confirm)
// ===========================================================================
function opMoveCardsRevealDeck(state, catalog, node, execCtx, helpers) {
  const owner = execCtx.owner || "p1";
  const computed = computeBoardState(state, catalog);
  const revealCount = Math.max(1, Number(node.revealCount ?? 3));

  let revealedIds = execCtx.vars?._revealedIds || null;
  if (!revealedIds) {
    const deckCards = Object.values(computed.cards).filter(c => c.owner === owner && c.zone === "deck" && !c.isStandbyLeaving);
    revealedIds = deckCards.slice(0, revealCount).map(c => c.id);
    if (revealedIds.length === 0) {
      return createActionOutcome({ status: "NONE", requestedCount: revealCount, actualCount: 0 });
    }
    execCtx.vars._revealedIds = revealedIds.slice();
    // Emit ON_REVEALED_FROM_DECK for each revealed card
    for (const rid of revealedIds) {
      helpers.emitEvent(state, catalog, {
        type: "ON_REVEALED_FROM_DECK",
        cardId: rid,
        targetCardId: rid,
        owner,
        byOwner: owner,
        byOwnEffect: true,
        sourceCardId: execCtx.sourceCardId
      });
    }
  }

  const pickQuery = { ...(node.pickQuery || {}), owner: node.pickQuery?.owner || "self", zones: ["deck"] };
  const pickCandidates = revealedIds
    .map(id => computed.cards[id])
    .filter(c => c && cardMatchesSingleQuery(state, computed, catalog, c, pickQuery, execCtx));

  const maxPick = Math.max(1, Number(pickQuery.count ?? 1));
  let picked = [];

  if (execCtx.resumeAnswer && execCtx.resumeAnswer.type === "SELECT_CARDS") {
    const selIds = execCtx.resumeAnswer.cancelled ? [] : (execCtx.resumeAnswer.cardIds || []);
    execCtx.resumeAnswer = null;
    picked = pickCandidates.filter(c => selIds.includes(c.id)).slice(0, maxPick);
  } else if (pickCandidates.length > 0 && execCtx.interactivePrompts) {
    return createPendingPrompt(state, {
      type: "SELECT_CARDS",
      player: owner,
      visibility: "public",
      optional: Boolean(node.optional || pickQuery.upTo),
      minSelect: (node.optional || pickQuery.upTo) ? 0 : Math.min(maxPick, pickCandidates.length),
      maxSelect: Math.min(maxPick, pickCandidates.length),
      count: Math.min(maxPick, pickCandidates.length),
      text: node.text || `公開卡組頂 ${revealedIds.length} 張：請選擇要加入的對象`,
      candidates: pickCandidates.map(c => ({ cardId: c.id, name: c.name, zone: "reveal", owner: c.owner })),
      continuation: {
        resumeNode: node,
        execCtx: serializeExecCtx(execCtx)
      }
    });
  } else {
    picked = pickCandidates.slice(0, maxPick);
  }

  const pickedIdSet = new Set(picked.map(c => c.id));
  const pickToZone = normalizeZoneKey(node.pickTo?.zone || "hand");
  const restToRaw = typeof node.restTo === "string" ? node.restTo : (node.restTo?.zone || "bottom");
  const restZone = restToRaw === "trash" ? "trash" : (restToRaw === "hand" ? "hand" : "deck");

  for (const c of picked) {
    const inst = state.cards[c.id];
    if (!inst) continue;
    inst.zone = pickToZone;
    if (pickToZone === "field") {
      inst.faceDown = false;
      inst.exhausted = false;
      if (inst.cores === 0 && state.players[owner].reserve > 0) {
        state.players[owner].reserve -= 1;
        inst.cores = 1;
      }
    }
    helpers.emitEvent(state, catalog, {
      type: inferMoveEventType("deck", pickToZone, pickToZone === "field" ? "summon" : "move"),
      cardId: c.id,
      targetCardId: c.id,
      fromZone: "deck",
      destZone: pickToZone,
      byOwner: owner,
      byOwnEffect: true,
      sourceCardId: execCtx.sourceCardId
    });
  }

  const restIds = revealedIds.filter(id => !pickedIdSet.has(id));
  for (const rid of restIds) {
    const inst = state.cards[rid];
    if (!inst) continue;
    inst.zone = restZone;
    if (restZone === "trash") {
      helpers.emitEvent(state, catalog, {
        type: "ON_MILLED_FROM_DECK",
        cardId: rid,
        targetCardId: rid,
        fromZone: "deck",
        destZone: "trash",
        byOwner: owner,
        byOwnEffect: true,
        sourceCardId: execCtx.sourceCardId
      });
    }
  }

  delete execCtx.vars._revealedIds;
  if (node.saveAs) execCtx.vars[node.saveAs] = [...pickedIdSet];
  return createActionOutcome({
    status: pickedIdSet.size > 0 ? "FULL" : "NONE",
    requestedCount: Math.min(maxPick, pickCandidates.length || maxPick),
    actualCount: pickedIdSet.size,
    affectedIds: [...pickedIdSet]
  });
}

function opMoveCards(state, catalog, node, execCtx, helpers) {
  if (node.mode === "reveal_deck") {
    return opMoveCardsRevealDeck(state, catalog, node, execCtx, helpers);
  }

  const computed = computeBoardState(state, catalog);
  const srcCtx = buildSourceCtx(state, computed, execCtx, node);
  const query = node.query || {};
  const to = node.to || {};
  const rawDestZone = to.zone || "trash";
  const destZone = normalizeZoneKey(rawDestZone);
  const reason = to.reason || (destZone === "trash" ? "destroy" : (destZone === "hand" ? "bounce" : (destZone === "field" ? "summon" : "move")));
  const category = reason === "destroy" ? "destroy" : (destZone === "hand" || rawDestZone === "deck_bottom" || destZone === "deck" ? "bounce" : "general");

  const oppOwner = otherPlayer(execCtx.owner);
  const destOwner = to.owner === "opponent" ? oppOwner : execCtx.owner;

  // Layer 5 "Cannot" checks: DRAW / MILL_DECK / SUMMON / USE_FROM_HAND
  if (query.zones?.includes("deck") && destZone === "hand") {
    const drawPerm = checkActionPermission(state, computed, { type: "DRAW", player: destOwner });
    if (!drawPerm.allowed) return createActionOutcome({ status: "CANCELLED" });
  }
  if (query.zones?.includes("deck") && destZone === "trash") {
    const millTargetPlayer = query.owner === "opponent" ? oppOwner : execCtx.owner;
    const millPerm = checkActionPermission(state, computed, { type: "MILL_DECK", player: millTargetPlayer });
    if (!millPerm.allowed) return createActionOutcome({ status: "CANCELLED" });
  }
  if (destZone === "field" && (reason === "summon" || to.freePlay || to.payCost)) {
    const sumPerm = checkActionPermission(state, computed, { type: "SUMMON", player: destOwner });
    if (!sumPerm.allowed) return createActionOutcome({ status: "CANCELLED" });
    if (query.zones?.includes("hand") && query.owner !== "opponent") {
      const handPerm = checkActionPermission(state, computed, { type: "USE_FROM_HAND", player: destOwner });
      if (!handPerm.allowed) return createActionOutcome({ status: "CANCELLED" });
    }
  }

  let candidates = queryCards(state, computed, query, execCtx, catalog);
  candidates = candidates.filter(c => canEffectAffectTarget(computed, srcCtx, c.id, category).allowed);

  const requestedCount = resolveRequestedCount(node, query, candidates, state, computed, execCtx);
  if (candidates.length === 0 || requestedCount === 0) {
    return createActionOutcome({ status: "NONE", requestedCount, actualCount: 0 });
  }
  if (query.exactRequired && candidates.length < requestedCount) {
    return createActionOutcome({ status: "NONE", requestedCount, actualCount: 0 });
  }

  const choosingPlayer = node.chooser === "opponent" ? oppOwner : execCtx.owner;
  const isOpponentPickingHiddenHand =
    query.zones?.includes("hand") &&
    candidates.some(c => c.controller !== choosingPlayer) &&
    !query.all;

  let chosen = null;
  if (execCtx.resumeAnswer && execCtx.resumeAnswer.type === "SELECT_CARDS") {
    if (execCtx.resumeAnswer.cancelled) {
      execCtx.resumeAnswer = null;
      return createActionOutcome({ status: "CANCELLED", requestedCount });
    }
    const selIds = execCtx.resumeAnswer.cardIds || [];
    const selSlots = execCtx.resumeAnswer.slotIndices || [];
    execCtx.resumeAnswer = null;
    if (isOpponentPickingHiddenHand) {
      chosen = selSlots.map(idx => candidates[idx]).filter(Boolean);
    } else {
      chosen = candidates.filter(c => selIds.includes(c.id));
    }
    if (query.sumLimit) {
      chosen = filterBySumLimit(chosen, query.sumLimit, state, computed, execCtx);
    }
  } else if (Array.isArray(execCtx.selections) && execCtx.selections.length > 0 && typeof execCtx.selections[0] !== "number") {
    const sel = execCtx.selections.shift();
    const selIds = Array.isArray(sel) ? sel : [sel];
    chosen = candidates.filter(c => selIds.includes(c.id));
  } else if (shouldPromptForCardSelection(node, query, candidates, choosingPlayer, execCtx)) {
    const visibility = isOpponentPickingHiddenHand
      ? "blind_shuffled"
      : (query.zones?.includes("hand") ? "owner_only" : "public");
    const maskedCandidates = visibility === "blind_shuffled"
      ? candidates.map((c, idx) => ({ slotIndex: idx, owner: c.controller, hidden: true }))
      : candidates.map(c => ({ cardId: c.id, name: c.name, zone: c.zone, owner: c.controller, cost: c.combinedCost, bp: c.effectiveBp }));
    const maxSel = Math.min(requestedCount, candidates.length);
    const isUpToOrOpt = Boolean(node.optional || query.upTo);

    return createPendingPrompt(state, {
      type: "SELECT_CARDS",
      player: choosingPlayer,
      visibility,
      optional: isUpToOrOpt,
      minSelect: isUpToOrOpt ? 0 : (query.exactRequired ? requestedCount : Math.min(maxSel, 1)),
      maxSelect: maxSel,
      count: maxSel,
      soleTarget: candidates.length === 1,
      mandatory: !isUpToOrOpt,
      text: node.text || (candidates.length === 1 ? "確認目標卡牌" : "選擇目標卡牌"),
      candidates: maskedCandidates,
      continuation: {
        resumeNode: node,
        execCtx: serializeExecCtx(execCtx)
      }
    });
  } else {
    chosen = query.all ? candidates : candidates.slice(0, requestedCount);
    if (query.sumLimit) {
      chosen = filterBySumLimit(chosen, query.sumLimit, state, computed, execCtx);
    }
  }

  if (!chosen || chosen.length === 0) {
    return createActionOutcome({ status: "CANCELLED", requestedCount });
  }
  if (query.exactRequired && chosen.length < requestedCount) {
    return createActionOutcome({ status: "CANCELLED", requestedCount });
  }

  const affectedIds = [];
  const replacedIds = [];

  for (const target of chosen) {
    const inst = state.cards[target.id];
    if (!inst) continue;
    const leavingField = inst.zone === "field" || inst.zone === "god";
    if (leavingField && destZone !== "field" && destZone !== "god") {
      const res = helpers.requestCardLeaveField(state, catalog, {
        cardId: target.id,
        destZone: rawDestZone,
        reason,
        cause: node.cause || execCtx.cause || "effect",
        byOwner: execCtx.owner,
        sourceCardId: execCtx.sourceCardId
      });
      if (res.replaced) {
        replacedIds.push(target.id);
      } else if (res.enteredStandby) {
        affectedIds.push(target.id);
      }
    } else {
      const fromZone = inst.zone;
      inst.zone = destZone;
      if (fromZone === "mirage" && destZone !== "mirage") {
        const pO = state.players[inst.owner];
        if (pO && pO.mirageCardId === inst.id) pO.mirageCardId = null;
      }
      if (fromZone === "burst" && destZone !== "burst") {
        const pO = state.players[inst.owner];
        if (pO && pO.burstCardId === inst.id) pO.burstCardId = null;
      }
      if (destZone === "burst") {
        inst.faceDown = to.faceDown !== false;
        const pO = state.players[inst.owner];
        if (pO) pO.burstCardId = inst.id;
      } else if (destZone === "mirage" || to.asMirage) {
        inst.zone = "mirage";
        inst.faceDown = false;
        const pO = state.players[inst.owner];
        if (pO) pO.mirageCardId = inst.id;
      } else if (inst.zone !== "field" && inst.zone !== "god") {
        inst.side = "A";
        inst.exhausted = false;
        inst.heavyExhausted = false;
        inst.faceDown = Boolean(to.faceDown);
      } else {
        inst.faceDown = false;
        inst.exhausted = false;
        inst.isSoulState = false;
      }
      affectedIds.push(target.id);

      const evType = (destZone === "field" && to.suppressOnSummon)
        ? "AFTER_CARD_MOVED"
        : inferMoveEventType(fromZone, inst.zone, reason);
      helpers.emitEvent(state, catalog, {
        type: evType,
        cardId: target.id,
        targetCardId: target.id,
        owner: inst.owner,
        fromZone,
        destZone: inst.zone,
        reason,
        cause: node.cause || execCtx.cause || "effect",
        byOwner: execCtx.owner,
        byOwnEffect: execCtx.owner === inst.owner,
        sourceCardId: execCtx.sourceCardId,
        returnedCount: inst.zone === "deck" ? affectedIds.length : undefined
      });

      const companionPayload = {
        cardId: target.id,
        targetCardId: target.id,
        owner: inst.owner,
        fromZone,
        destZone: inst.zone,
        byOwner: execCtx.owner,
        byOwnEffect: execCtx.owner === inst.owner,
        sourceCardId: execCtx.sourceCardId
      };
      if (evType === "AFTER_SUMMON") {
        helpers.emitEvent(state, catalog, { type: "AFTER_ALLY_SUMMON", ...companionPayload });
        helpers.emitEvent(state, catalog, { type: "AFTER_ENEMY_SUMMON", ...companionPayload });
        helpers.emitEvent(state, catalog, { type: "AFTER_ALLY_PLAY_OR_TURN", ...companionPayload });
      } else if (evType === "AFTER_DEPLOY") {
        helpers.emitEvent(state, catalog, { type: "AFTER_ALLY_DEPLOY", ...companionPayload });
        helpers.emitEvent(state, catalog, { type: "AFTER_ALLY_PLAY_OR_TURN", ...companionPayload });
      } else if (evType === "AFTER_BURST_SET") {
        helpers.emitEvent(state, catalog, { type: "AFTER_OWN_BURST_SET", ...companionPayload });
      }

      // Emit hand-increase event outside draw phase for opponent Burst / Triggers!
      if (inst.zone === "hand" && fromZone !== "hand" && state.phase !== "draw") {
        helpers.emitEvent(state, catalog, {
          type: "AFTER_ENEMY_HAND_INCREASED",
          cardId: target.id,
          owner: inst.owner,
          byOwner: execCtx.owner,
          byOwnEffect: execCtx.owner === inst.owner,
          sourceCardId: execCtx.sourceCardId
        });
      }
    }
  }

  if (destZone === "deck") {
    execCtx.vars.returnedCount = affectedIds.length;
  }
  if (node.saveAs) {
    execCtx.vars[node.saveAs] = affectedIds.slice();
  }
  if (reason === "destroy" && affectedIds.length > 0) {
    execCtx.vars.destroyed = [...(execCtx.vars.destroyed || []), ...affectedIds];
  }
  if (destZone === "trash" && query.zones?.includes("deck") && affectedIds.length > 0) {
    execCtx.vars.milled = [...(execCtx.vars.milled || []), ...affectedIds];
  }

  let status = "NONE";
  if ((affectedIds.length >= requestedCount || query.upTo) && affectedIds.length > 0 && replacedIds.length === 0) {
    status = "FULL";
  } else if (affectedIds.length > 0) {
    status = "PARTIAL";
  } else if (replacedIds.length > 0) {
    status = "REPLACED";
  }

  return createActionOutcome({ status, requestedCount, actualCount: affectedIds.length, affectedIds, replacedIds });
}

function inferMoveEventType(fromZone, toZone, reason) {
  if (toZone === "deck") return "AFTER_CARD_RETURNED_TO_DECK";
  if (toZone === "openhand") return "AFTER_ALLY_TO_OPENHAND";
  if (fromZone === "deck" && toZone === "trash") return "ON_MILLED_FROM_DECK";
  if (fromZone === "hand" && toZone === "trash") return "ON_DISCARDED_FROM_HAND";
  if (toZone === "field" && reason === "summon") return "AFTER_SUMMON";
  if (toZone === "field" && reason === "deploy") return "AFTER_DEPLOY";
  if (toZone === "burst") return "AFTER_BURST_SET";
  if (toZone === "mirage") return "AFTER_MIRAGE_SET";
  return "AFTER_CARD_MOVED";
}

// ===========================================================================
// OP 2: MOVE_CORES (space/reserve/trash/life/field -> card/reserve/trash/space/life)
// ===========================================================================
function opMoveCores(state, catalog, node, execCtx, helpers) {
  const computed = computeBoardState(state, catalog);
  const srcCtx = buildSourceCtx(state, computed, execCtx, node);

  let amount = 1;
  if (node.amountBy && typeof node.amountBy === "object") {
    const matched = queryCards(state, computed, node.amountBy, execCtx, catalog);
    const per = Number(node.amountBy.perCardBonus ?? 1);
    const cap = typeof node.amountBy.maxCount === "number" ? node.amountBy.maxCount : Infinity;
    amount = Math.min(cap, matched.length * per);
  } else if (node.amountExpr) {
    amount = Math.max(0, evalExpr(node.amountExpr, state, execCtx, computed));
  } else {
    amount = Math.max(1, Number(node.amount ?? 1));
  }

  if (amount <= 0 && !node.all) {
    return createActionOutcome({ status: "NONE", requestedCount: 0, actualCount: 0 });
  }

  const fromZone = node.from?.zone || null;
  const toZone = node.to?.zone || "trash";
  const oppOwner = otherPlayer(execCtx.owner);

  // Case A: Source is player LIFE (e.g. opponent life -> space/reserve/trash)
  if (fromZone === "life") {
    const lifeOwner = node.from.owner === "opponent" ? oppOwner : execCtx.owner;
    const res = helpers.reduceLife(state, catalog, {
      player: lifeOwner,
      amount,
      byOwner: execCtx.owner,
      sourceCardId: execCtx.sourceCardId,
      cause: execCtx.cause || "effect",
      destZone: toZone
    });
    // Adjust if reduceLife moved to reserve but toZone was space or trash
    if (res.actual > 0 && toZone === "space") {
      state.players[lifeOwner].reserve = Math.max(0, state.players[lifeOwner].reserve - res.actual);
    } else if (res.actual > 0 && toZone === "trash") {
      state.players[lifeOwner].reserve = Math.max(0, state.players[lifeOwner].reserve - res.actual);
      state.players[lifeOwner].trashCores += res.actual;
    }
    return createActionOutcome({
      status: res.replaced ? "REPLACED" : (res.actual > 0 ? "FULL" : "NONE"),
      requestedCount: amount,
      actualCount: res.actual
    });
  }

  // Case B: Source is a player core pool (space / reserve / trash)
  if (fromZone === "space" || fromZone === "reserve" || fromZone === "trash") {
    const poolOwner = node.from.owner === "opponent" ? oppOwner : execCtx.owner;
    const pState = state.players[poolOwner];
    const avail = fromZone === "space" ? amount : (fromZone === "reserve" ? pState.reserve : pState.trashCores);
    const take = Math.min(amount, avail);

    // Resolve destination card if `to.query` or `to.card === "$self"`
    let destCards = [];
    if (node.to?.card === "$self" && execCtx.sourceCardId && state.cards[execCtx.sourceCardId]) {
      destCards = [computed.cards[execCtx.sourceCardId]].filter(Boolean);
    } else if (node.to?.query) {
      const cands = queryCards(state, computed, node.to.query, execCtx, catalog)
        .filter(c => canEffectAffectTarget(computed, srcCtx, c.id, "core_move").allowed);
      if (execCtx.resumeAnswer && execCtx.resumeAnswer.type === "SELECT_CARDS") {
        if (execCtx.resumeAnswer.cancelled) {
          execCtx.resumeAnswer = null;
          return createActionOutcome({ status: "CANCELLED", requestedCount: amount });
        }
        const ids = execCtx.resumeAnswer.cardIds || [];
        execCtx.resumeAnswer = null;
        destCards = cands.filter(c => ids.includes(c.id));
      } else if (shouldPromptForCardSelection(node, node.to.query, cands, execCtx.owner, execCtx)) {
        const maxSel = node.to.query.all ? cands.length : Math.min(Number(node.to.query.count ?? 1), cands.length);
        return createPendingPrompt(state, {
          type: "SELECT_CARDS",
          player: execCtx.owner,
          visibility: "public",
          optional: Boolean(node.optional),
          minSelect: node.optional ? 0 : Math.min(maxSel, 1),
          maxSelect: maxSel,
          count: maxSel,
          soleTarget: cands.length === 1,
          mandatory: !node.optional,
          text: node.text || "選擇放置 Core 的對象",
          candidates: cands.map(c => ({ cardId: c.id, name: c.name, zone: c.zone, owner: c.controller, cores: c.cores })),
          continuation: { resumeNode: node, execCtx: serializeExecCtx(execCtx) }
        });
      } else {
        const cnt = node.to.query.all ? cands.length : Math.max(1, Number(node.to.query.count ?? 1));
        destCards = cands.slice(0, cnt);
      }
    }

    const affectedIds = [];
    let movedTotal = 0;
    if (take > 0) {
      if (fromZone === "reserve") pState.reserve -= take;
      if (fromZone === "trash") pState.trashCores -= take;

      if (destCards.length > 0) {
        const target = state.cards[destCards[0].id];
        if (target) {
          target.cores += take;
          affectedIds.push(target.id);
          if (fromZone === "trash" && isSpiritLikeType(destCards[0].type)) {
            helpers.emitEvent(state, catalog, {
              type: "AFTER_TRASH_CORE_TO_SPIRIT",
              cardId: target.id,
              targetCardId: target.id,
              amount: take,
              owner: target.controller,
              byOwner: execCtx.owner,
              byOwnEffect: true,
              sourceCardId: execCtx.sourceCardId
            });
          }
        }
      } else if (toZone === "life") {
        const lifeTarget = node.to?.owner === "opponent" ? oppOwner : poolOwner;
        state.players[lifeTarget].life += take;
      } else if (toZone === "reserve") {
        const resTarget = node.to?.owner === "opponent" ? oppOwner : poolOwner;
        state.players[resTarget].reserve += take;
      } else if (toZone === "trash") {
        const trTarget = node.to?.owner === "opponent" ? oppOwner : poolOwner;
        state.players[trTarget].trashCores += take;
      }
      movedTotal = take;

      if (fromZone === "space") {
        helpers.emitEvent(state, catalog, {
          type: "AFTER_ENEMY_GAIN_CORE_FROM_SPACE",
          owner: poolOwner,
          amount: take,
          byOwner: execCtx.owner,
          byOwnEffect: true,
          sourceCardId: execCtx.sourceCardId
        });
      }
    }

    const status = movedTotal >= amount ? "FULL" : (movedTotal > 0 ? "PARTIAL" : "NONE");
    return createActionOutcome({ status, requestedCount: amount, actualCount: movedTotal, affectedIds });
  }

  // Case C: Source is one or more cards
  let fromCards = [];
  const fromQuery = node.from?.query || (node.from?.card === "$self" ? { card: "$self" } : null);
  if (node.from?.card === "$self" && execCtx.sourceCardId) {
    const c = computed.cards[execCtx.sourceCardId];
    if (c && !c.isStandbyLeaving) fromCards = [c];
  } else if (node.from?.query) {
    fromCards = queryCards(state, computed, node.from.query, execCtx, catalog)
      .filter(c => canEffectAffectTarget(computed, srcCtx, c.id, "core_move").allowed);
  }

  let chosen = [];
  if (execCtx.resumeAnswer && execCtx.resumeAnswer.type === "SELECT_CARDS") {
    if (execCtx.resumeAnswer.cancelled) {
      execCtx.resumeAnswer = null;
      return createActionOutcome({ status: "CANCELLED", requestedCount: amount });
    }
    const ids = execCtx.resumeAnswer.cardIds || [];
    execCtx.resumeAnswer = null;
    chosen = fromCards.filter(c => ids.includes(c.id));
  } else if (fromQuery && shouldPromptForCardSelection(node, fromQuery, fromCards, execCtx.owner, execCtx)) {
    const maxSel = fromQuery.all ? fromCards.length : Math.min(Number(fromQuery.count ?? 1), fromCards.length);
    return createPendingPrompt(state, {
      type: "SELECT_CARDS",
      player: execCtx.owner,
      visibility: "public",
      optional: Boolean(node.optional || node.upTo),
      minSelect: (node.optional || node.upTo) ? 0 : Math.min(maxSel, 1),
      maxSelect: maxSel,
      count: maxSel,
      soleTarget: fromCards.length === 1,
      mandatory: !(node.optional || node.upTo),
      text: node.text || (fromCards.length === 1 ? "確認移走 Core 的目標" : "選擇要移走 Core 的對象"),
      candidates: fromCards.map(c => ({ cardId: c.id, name: c.name, zone: c.zone, owner: c.controller, cores: c.cores })),
      continuation: { resumeNode: node, execCtx: serializeExecCtx(execCtx) }
    });
  } else {
    const count = fromQuery?.all ? fromCards.length : Math.max(1, Number(fromQuery?.count ?? 1));
    chosen = fromCards.slice(0, count);
  }

  const leaveCores = Math.max(0, Number(node.from?.leaveCores ?? 0));
  const affectedIds = [];
  let movedTotal = 0;

  for (const c of chosen) {
    const perm = checkActionPermission(state, computed, { type: "MOVE_CORES_FROM_CARD", cardId: c.id, player: execCtx.owner });
    if (!perm.allowed) continue;
    const inst = state.cards[c.id];
    const removable = Math.max(0, inst.cores - leaveCores);
    const take = node.all ? removable : Math.min(amount, removable);
    if (take <= 0) continue;
    inst.cores -= take;
    movedTotal += take;
    affectedIds.push(c.id);
    const destOwner = state.players[inst.owner];
    if (node.to?.card === "$self" && execCtx.sourceCardId && state.cards[execCtx.sourceCardId]) {
      state.cards[execCtx.sourceCardId].cores += take;
    } else if (toZone === "reserve") {
      destOwner.reserve += take;
    } else if (toZone === "trash") {
      destOwner.trashCores += take;
    } else if (toZone === "life") {
      destOwner.life += take;
    }
    // Note: Do NOT run 0-core annihilation here! Post-Effect SBA runs once after entire effect completes.
  }

  if (node.saveAs) execCtx.vars[node.saveAs] = affectedIds.slice();
  const status = movedTotal >= amount ? "FULL" : (movedTotal > 0 ? "PARTIAL" : "NONE");
  return createActionOutcome({ status, requestedCount: amount, actualCount: movedTotal, affectedIds });
}

// ===========================================================================
// OP 3: SET_CARD_STATE (refresh / exhaust / heavy_exhaust / flip_turn / zero_turn / revert_turn / detach_and_flip)
// ===========================================================================
function opSetCardState(state, catalog, node, execCtx, helpers) {
  const computed = computeBoardState(state, catalog);
  const srcCtx = buildSourceCtx(state, computed, execCtx, node);
  const query = node.query || { card: "$self" };
  const targets = queryCards(state, computed, query, execCtx, catalog)
    .filter(c => canEffectAffectTarget(computed, srcCtx, c.id, "state_change").allowed);

  const requestedCount = resolveRequestedCount(node, query, targets, state, computed, execCtx);
  if (targets.length === 0) {
    return createActionOutcome({ status: "NONE", requestedCount, actualCount: 0 });
  }

  let chosen = [];
  if (execCtx.resumeAnswer && execCtx.resumeAnswer.type === "SELECT_CARDS") {
    if (execCtx.resumeAnswer.cancelled) {
      execCtx.resumeAnswer = null;
      return createActionOutcome({ status: "CANCELLED", requestedCount });
    }
    const ids = execCtx.resumeAnswer.cardIds || [];
    execCtx.resumeAnswer = null;
    chosen = targets.filter(c => ids.includes(c.id));
  } else if (shouldPromptForCardSelection(node, query, targets, execCtx.owner, execCtx)) {
    const maxSel = Math.min(requestedCount, targets.length);
    return createPendingPrompt(state, {
      type: "SELECT_CARDS",
      player: execCtx.owner,
      visibility: "public",
      optional: Boolean(node.optional || query.upTo),
      minSelect: (node.optional || query.upTo) ? 0 : Math.min(maxSel, 1),
      maxSelect: maxSel,
      count: maxSel,
      soleTarget: targets.length === 1,
      mandatory: !(node.optional || query.upTo),
      text: node.text || (targets.length === 1 ? "確認目標狀態變更" : "選擇狀態變更目標"),
      candidates: targets.map(c => ({ cardId: c.id, name: c.name, zone: c.zone, owner: c.controller, exhausted: c.exhausted })),
      continuation: { resumeNode: node, execCtx: serializeExecCtx(execCtx) }
    });
  } else {
    chosen = query.all ? targets : targets.slice(0, requestedCount);
  }

  const targetState = node.state || node.action || "refresh";
  const affectedIds = [];

  for (const c of chosen) {
    const inst = state.cards[c.id];
    if (!inst) continue;
    if (targetState === "exhaust" || targetState === "heavy_exhaust") {
      inst.exhausted = true;
      if (targetState === "heavy_exhaust") inst.heavyExhausted = true;
      affectedIds.push(c.id);
      helpers.emitEvent(state, catalog, {
        type: "AFTER_CARD_EXHAUSTED",
        cardId: c.id,
        targetCardId: c.id,
        heavy: targetState === "heavy_exhaust",
        byOwner: execCtx.owner,
        byOwnEffect: execCtx.owner === inst.controller,
        cause: execCtx.cause || "effect",
        sourceCardId: execCtx.sourceCardId
      });
    } else if (targetState === "refresh") {
      if (inst.heavyExhausted) {
        inst.heavyExhausted = false;
      } else {
        inst.exhausted = false;
      }
      affectedIds.push(c.id);
      helpers.emitEvent(state, catalog, {
        type: "AFTER_CARD_REFRESHED",
        cardId: c.id,
        targetCardId: c.id,
        byOwner: execCtx.owner,
        byOwnEffect: execCtx.owner === inst.controller,
        cause: execCtx.cause || "effect",
        sourceCardId: execCtx.sourceCardId
      });
    } else if (targetState === "flip_turn" || targetState === "zero_turn" || targetState === "detach_and_flip") {
      if (targetState === "detach_and_flip") {
        for (const br of Object.values(state.cards)) {
          if (br.braveHostId === inst.id) br.braveHostId = null;
          if (br.leftHostId === inst.id) br.leftHostId = null;
          if (br.rightHostId === inst.id) br.rightHostId = null;
        }
      }
      if (inst.side === "A" && inst.bSideCatalogNumber) {
        inst.side = "B";
        if (inst.zone === "god") inst.zone = "field";
        affectedIds.push(c.id);
        helpers.emitEvent(state, catalog, {
          type: "AFTER_TENSEI",
          cardId: c.id,
          targetCardId: c.id,
          byOwner: execCtx.owner,
          byOwnEffect: true,
          sourceCardId: execCtx.sourceCardId
        });
      }
    } else if (targetState === "revert_turn") {
      if (inst.side === "B") {
        inst.side = "A";
        affectedIds.push(c.id);
      }
    }
  }

  if (node.saveAs) execCtx.vars[node.saveAs] = affectedIds.slice();
  const status = affectedIds.length >= requestedCount && requestedCount > 0 ? "FULL" : (affectedIds.length > 0 ? "PARTIAL" : "NONE");
  return createActionOutcome({ status, requestedCount, actualCount: affectedIds.length, affectedIds });
}

// ===========================================================================
// OP 4: ADD_MODIFIER (with Layer 4 immunity & single-target confirmation)
// ===========================================================================
function opAddModifier(state, catalog, node, execCtx) {
  const computed = computeBoardState(state, catalog);
  const srcCtx = buildSourceCtx(state, computed, execCtx, node);
  const lifetime = normalizeLifetime(node.lifetime || node.scope || "turn");
  const modPayload = node.modifier || {};

  // Player-level modifier (no card query)
  if (!node.query && !node.targetCardId && !node.targetQuery) {
    const modId = `mod_${state.v2.nextModId++}`;
    state.v2.modifiers.push({
      id: modId,
      sourceCardId: execCtx.sourceCardId || null,
      sourceOwner: execCtx.owner || "p1",
      targetOwner: node.targetOwner || "opponent",
      modifier: modPayload,
      lifetime,
      createdTurn: state.turn,
      createdBy: execCtx.owner || "p1"
    });
    return createActionOutcome({ status: "FULL", requestedCount: 1, actualCount: 1 });
  }

  const query = node.query || node.targetQuery || (node.targetCardId ? null : { card: "$self" });
  const rawTargets = node.targetCardId
    ? [computed.cards[node.targetCardId]].filter(Boolean)
    : queryCards(state, computed, query, execCtx, catalog);

  // CRITICAL: ADD_MODIFIER enforces Layer 4 immunity check!
  const eligible = rawTargets.filter(c => canEffectAffectTarget(computed, srcCtx, c.id, "modifier").allowed);
  const requestedCount = query ? resolveRequestedCount(node, query, eligible, state, computed, execCtx) : 1;
  if (eligible.length === 0) {
    return createActionOutcome({ status: "NONE", requestedCount, actualCount: 0 });
  }

  let chosen = [];
  if (execCtx.resumeAnswer && execCtx.resumeAnswer.type === "SELECT_CARDS") {
    if (execCtx.resumeAnswer.cancelled) {
      execCtx.resumeAnswer = null;
      return createActionOutcome({ status: "CANCELLED", requestedCount });
    }
    const ids = execCtx.resumeAnswer.cardIds || [];
    execCtx.resumeAnswer = null;
    chosen = eligible.filter(c => ids.includes(c.id));
  } else if (query && !node.targetCardId && shouldPromptForCardSelection(node, query, eligible, execCtx.owner, execCtx)) {
    const maxSel = Math.min(requestedCount, eligible.length);
    return createPendingPrompt(state, {
      type: "SELECT_CARDS",
      player: execCtx.owner,
      visibility: "public",
      optional: Boolean(node.optional || query.upTo),
      minSelect: (node.optional || query.upTo) ? 0 : Math.min(maxSel, 1),
      maxSelect: maxSel,
      count: maxSel,
      soleTarget: eligible.length === 1,
      mandatory: !(node.optional || query.upTo),
      text: node.text || (eligible.length === 1 ? "確認施加效果的目標" : "選擇施加效果的目標"),
      candidates: eligible.map(c => ({ cardId: c.id, name: c.name, zone: c.zone, owner: c.controller, bp: c.effectiveBp })),
      continuation: { resumeNode: node, execCtx: serializeExecCtx(execCtx) }
    });
  } else {
    chosen = query?.all ? eligible : eligible.slice(0, requestedCount);
  }

  if (chosen.length === 0) {
    return createActionOutcome({ status: "NONE", requestedCount, actualCount: 0 });
  }

  const affectedIds = [];
  for (const c of chosen) {
    const modId = `mod_${state.v2.nextModId++}`;
    state.v2.modifiers.push({
      id: modId,
      sourceCardId: execCtx.sourceCardId || null,
      sourceOwner: execCtx.owner || "p1",
      targetCardId: c.id,
      modifier: modPayload,
      lifetime,
      createdTurn: state.turn,
      createdBy: execCtx.owner || "p1"
    });
    affectedIds.push(c.id);
  }

  if (node.saveAs) execCtx.vars[node.saveAs] = affectedIds.slice();
  const status = affectedIds.length >= requestedCount ? "FULL" : "PARTIAL";
  return createActionOutcome({ status, requestedCount, actualCount: affectedIds.length, affectedIds });
}

// ===========================================================================
// OP 5: MODIFY_COUNTER (supports both `stat` & `counter`, `deltaExpr`, `maxCap`)
// ===========================================================================
function opModifyCounter(state, catalog, node, execCtx, helpers) {
  const targetOwner = node.owner === "opponent" ? otherPlayer(execCtx.owner) : execCtx.owner;
  const p = state.players[targetOwner];
  if (!p) return createActionOutcome({ status: "NONE" });

  const stat = node.stat || node.counter || "count";
  const computed = node.deltaExpr ? computeBoardState(state, catalog) : null;
  let delta = node.deltaExpr ? evalExpr(node.deltaExpr, state, execCtx, computed) : Number(node.delta ?? 0);

  if (stat === "count") {
    const prev = p.count;
    let next = Math.max(0, prev + delta);
    if (typeof node.maxCap === "number") next = Math.min(node.maxCap, next);
    const actualDelta = next - prev;
    p.count = next;
    if (actualDelta > 0) {
      helpers.emitEvent(state, catalog, {
        type: "AFTER_OWN_COUNT_INCREASED",
        owner: targetOwner,
        delta: actualDelta,
        byOwner: execCtx.owner,
        byOwnEffect: execCtx.owner === targetOwner,
        sourceCardId: execCtx.sourceCardId
      });
    }
    return createActionOutcome({ status: "FULL", requestedCount: Math.abs(delta), actualCount: Math.abs(actualDelta) });
  }

  if (stat === "lifeReduceDelta") {
    const reduction = delta < 0 ? delta : -Math.abs(delta);
    execCtx.lifeReduceDelta = (execCtx.lifeReduceDelta || 0) + reduction;
    return createActionOutcome({
      status: "FULL",
      requestedCount: Math.abs(delta),
      actualCount: Math.abs(delta)
    });
  }

  if (stat === "life") {
    const effectiveDelta = delta;
    if (effectiveDelta < 0) {
      const res = helpers.reduceLife(state, catalog, {
        player: targetOwner,
        amount: Math.abs(effectiveDelta),
        byOwner: execCtx.owner,
        sourceCardId: execCtx.sourceCardId,
        cause: execCtx.cause || "effect"
      });
      return createActionOutcome({
        status: res.replaced ? "REPLACED" : (res.actual > 0 ? "FULL" : "NONE"),
        requestedCount: Math.abs(effectiveDelta),
        actualCount: res.actual
      });
    }
    p.life += effectiveDelta;
    return createActionOutcome({ status: "FULL", requestedCount: effectiveDelta, actualCount: effectiveDelta });
  }

  if (stat === "reserve") {
    p.reserve = Math.max(0, p.reserve + delta);
    return createActionOutcome({ status: "FULL", requestedCount: Math.abs(delta), actualCount: Math.abs(delta) });
  }

  return createActionOutcome({ status: "NONE" });
}

// ===========================================================================
// OP 6: MOVE_SOUL_CORE (supports toZone, fromZones, count zone, events)
// ===========================================================================
function opMoveSoulCore(state, catalog, node, execCtx, helpers) {
  const targetOwner = node.owner === "opponent" ? otherPlayer(execCtx.owner) : execCtx.owner;
  const p = state.players[targetOwner];
  if (!p) return createActionOutcome({ status: "NONE" });

  const prevZone = p.soulCoreZone || "reserve";
  if (Array.isArray(node.fromZones) && node.fromZones.length > 0) {
    const normPrev = prevZone.startsWith("card:") ? "field" : prevZone;
    if (!node.fromZones.includes(normPrev) && !node.fromZones.includes(prevZone)) {
      return createActionOutcome({ status: "NONE" });
    }
  }

  const rawTo = node.toZone || node.to?.zone || "trash";
  const wasOnCardId = prevZone.startsWith("card:") ? prevZone.slice(5) : null;
  if (wasOnCardId && state.cards[wasOnCardId]) {
    state.cards[wasOnCardId].hasSoulCore = false;
    if (state.cards[wasOnCardId].cores > 0) state.cards[wasOnCardId].cores -= 1;
  } else if (prevZone === "reserve" && p.reserve > 0) {
    p.reserve -= 1;
  } else if (prevZone === "trash" && p.trashCores > 0) {
    p.trashCores -= 1;
  }

  if (rawTo === "self" || rawTo === "$self") {
    if (execCtx.sourceCardId && state.cards[execCtx.sourceCardId]) {
      state.cards[execCtx.sourceCardId].hasSoulCore = true;
      state.cards[execCtx.sourceCardId].cores += 1;
      p.soulCoreZone = `card:${execCtx.sourceCardId}`;
    }
  } else {
    p.soulCoreZone = rawTo;
    if (rawTo === "reserve") p.reserve += 1;
    else if (rawTo === "trash") p.trashCores += 1;
  }

  if (wasOnCardId && rawTo === "trash") {
    helpers.emitEvent(state, catalog, {
      type: "AFTER_OWN_SOUL_CORE_TO_TRASH",
      cardId: wasOnCardId,
      owner: targetOwner,
      byOwner: execCtx.owner,
      byOwnEffect: true,
      sourceCardId: execCtx.sourceCardId
    });
  }

  return createActionOutcome({ status: "FULL", requestedCount: 1, actualCount: 1 });
}

// ===========================================================================
// OP 7: ATTACH_CARD (add_advent_source / free_advent_onto_self / contract_advent / brave)
// ===========================================================================
function opAttachCard(state, catalog, node, execCtx, helpers) {
  const computed = computeBoardState(state, catalog);
  const hostQuery = node.host === "$self" ? { card: "$self" } : (node.hostQuery || { card: "$self" });
  const hosts = queryCards(state, computed, hostQuery, execCtx, catalog);
  const sources = queryCards(state, computed, node.query || { card: "$self" }, execCtx, catalog);
  if (hosts.length === 0 || sources.length === 0) return createActionOutcome({ status: "NONE" });

  const hostInst = state.cards[hosts[0].id];
  const srcInst = state.cards[sources[0].id];
  if (!hostInst || !srcInst || hostInst.id === srcInst.id) return createActionOutcome({ status: "NONE" });

  if (node.mode === "add_advent_source") {
    srcInst.zone = hostInst.zone;
    srcInst.adventHostId = hostInst.id;
    srcInst.isSoulState = false;
    hostInst.underCardIds = hostInst.underCardIds || [];
    if (!hostInst.underCardIds.includes(srcInst.id)) {
      hostInst.underCardIds.push(srcInst.id);
    }
    return createActionOutcome({ status: "FULL", requestedCount: 1, actualCount: 1, affectedIds: [srcInst.id] });
  }

  if (node.mode === "free_advent_onto_self" || node.mode === "contract_advent") {
    const prevUnder = Array.isArray(hostInst.underCardIds) ? hostInst.underCardIds.slice() : [];
    srcInst.zone = "field";
    srcInst.faceDown = false;
    srcInst.isSoulState = false;
    srcInst.cores += hostInst.cores;
    srcInst.exhausted = hostInst.isSoulState ? false : hostInst.exhausted;
    srcInst.underCardIds = [hostInst.id, ...prevUnder];
    hostInst.cores = 0;
    hostInst.isSoulState = false;
    hostInst.adventHostId = srcInst.id;
    hostInst.underCardIds = [];
    for (const uid of prevUnder) {
      if (state.cards[uid]) state.cards[uid].adventHostId = srcInst.id;
    }
    helpers.emitEvent(state, catalog, {
      type: node.mode === "contract_advent" ? "AFTER_CONTRACT_ADVENT" : "AFTER_ADVENT",
      cardId: srcInst.id,
      targetCardId: srcInst.id,
      hostCardId: hostInst.id,
      byOwner: execCtx.owner,
      byOwnEffect: true,
      sourceCardId: srcInst.id
    });
    return createActionOutcome({ status: "FULL", requestedCount: 1, actualCount: 1, affectedIds: [srcInst.id] });
  }

  // Default: Brave attachment
  if (node.slot === "left") srcInst.leftHostId = hostInst.id;
  else if (node.slot === "right") srcInst.rightHostId = hostInst.id;
  else srcInst.braveHostId = hostInst.id;
  return createActionOutcome({ status: "FULL", requestedCount: 1, actualCount: 1, affectedIds: [srcInst.id] });
}

// ===========================================================================
// OP 8: GRAN_RELEASE
// ===========================================================================
function opGranRelease(state, catalog, node, execCtx, helpers) {
  const computed = computeBoardState(state, catalog);
  const amount = Math.max(1, Number(node.amount ?? 1));
  const godQuery = node.godQuery || {};
  const reqColors = godQuery.colors || node.colors || (node.color ? [node.color] : null);
  const reqFamilies = godQuery.families || node.families || null;
  const reqNames = godQuery.nameIncludes || node.nameIncludes || null;

  const gods = Object.values(computed.cards).filter(c => {
    if (c.controller !== execCtx.owner) return false;
    if (!c.isGrandwalker || c.zone !== "god" || c.isStandbyLeaving || c.cores <= 0) return false;
    const perm = checkActionPermission(state, computed, { type: "MOVE_CORES_FROM_CARD", cardId: c.id, player: execCtx.owner });
    if (!perm.allowed) return false;
    if (Array.isArray(reqColors) && reqColors.length > 0 && !reqColors.some(col => c.colors.includes(col))) return false;
    if (Array.isArray(reqFamilies) && reqFamilies.length > 0 && !reqFamilies.some(f => c.families.includes(f))) return false;
    if (Array.isArray(reqNames) && reqNames.length > 0) {
      const names = [c.name, ...c.aliasNames];
      if (!reqNames.some(n => names.some(gn => gn.includes(n)))) return false;
    }
    return true;
  });

  const eligibleMap = new Map(gods.map(g => [g.id, g]));
  const totalAvail = gods.reduce((s, g) => s + g.cores, 0);
  if (totalAvail < amount) {
    return createActionOutcome({ status: "NONE", requestedCount: amount, actualCount: 0 });
  }

  const donorPlan = execCtx.donorPlan || node.donorPlan || null;
  const pulls = [];
  if (Array.isArray(donorPlan) && donorPlan.length > 0) {
    let planTotal = 0;
    const usedPerGod = new Map();
    for (const item of donorPlan) {
      const g = eligibleMap.get(item.cardId);
      const take = Number(item.amount ?? 0);
      if (!g || take <= 0) return createActionOutcome({ status: "CANCELLED", requestedCount: amount });
      const prev = usedPerGod.get(g.id) || 0;
      if (prev + take > state.cards[g.id].cores) {
        return createActionOutcome({ status: "CANCELLED", requestedCount: amount });
      }
      usedPerGod.set(g.id, prev + take);
      planTotal += take;
      pulls.push({ cardId: g.id, take });
    }
    if (planTotal !== amount) {
      return createActionOutcome({ status: "CANCELLED", requestedCount: amount });
    }
  } else {
    let remain = amount;
    for (const g of gods) {
      if (remain <= 0) break;
      const take = Math.min(remain, state.cards[g.id].cores);
      if (take > 0) {
        pulls.push({ cardId: g.id, take });
        remain -= take;
      }
    }
  }

  const affectedIds = [];
  for (const { cardId, take } of pulls) {
    state.cards[cardId].cores -= take;
    affectedIds.push(cardId);
  }
  const destCard = execCtx.sourceCardId ? state.cards[execCtx.sourceCardId] : null;
  if (destCard) destCard.cores += amount;

  helpers.emitEvent(state, catalog, {
    type: "AFTER_GRAN_RELEASE",
    cardId: execCtx.sourceCardId,
    donorCardIds: affectedIds.slice(),
    amount,
    byOwner: execCtx.owner,
    byOwnEffect: true,
    sourceCardId: execCtx.sourceCardId
  });

  if (node.then) {
    execCtx.lastOutcome = createActionOutcome({ status: "FULL", requestedCount: amount, actualCount: amount, affectedIds });
    return executeNode(state, catalog, node.then, execCtx, helpers);
  }

  return createActionOutcome({ status: "FULL", requestedCount: amount, actualCount: amount, affectedIds });
}

// ===========================================================================
// OP 9: ACTIVATE_BURST (respects noBurst "Cannot" rule, reveals & executes Burst!)
// ===========================================================================
function opActivateBurst(state, catalog, node, execCtx, helpers) {
  const owner = execCtx.owner || "p1";
  const computed = computeBoardState(state, catalog);
  if (!node.ignoreBurstLock) {
    const perm = checkActionPermission(state, computed, { type: "ACTIVATE_BURST", player: owner });
    if (!perm.allowed) return createActionOutcome({ status: "CANCELLED" });
  }

  const burstId = state.players[owner]?.burstCardId;
  const burstInst = burstId ? state.cards[burstId] : null;
  if (!burstInst || burstInst.zone !== "burst") return createActionOutcome({ status: "NONE" });

  burstInst.faceDown = false;
  helpers.emitEvent(state, catalog, {
    type: "AFTER_BURST_DECLARED",
    cardId: burstId,
    owner,
    byOwner: owner,
    byOwnEffect: true,
    sourceCardId: burstId
  });

  const cat = getCardCatalog(burstInst, catalog);
  const burstEf = (cat?.effects || []).find(e => e.kind === "TRIGGERED" && (e.burstSpec || e.events?.includes("ON_BURST")));
  if (burstEf?.script) {
    const res = executeNode(state, catalog, burstEf.script, {
      ...execCtx,
      execId: `burst_op_${helpers.nextEventId(state)}`,
      sourceCardId: burstId,
      isBurst: true,
      cause: "burst"
    }, helpers);
    if (res.status === "PENDING_PROMPT") return res;
  }

  helpers.emitEvent(state, catalog, {
    type: "AFTER_OWN_BURST_ACTIVATED",
    cardId: burstId,
    owner,
    byOwner: owner,
    byOwnEffect: true,
    sourceCardId: burstId
  });

  return createActionOutcome({ status: "FULL", requestedCount: 1, actualCount: 1, affectedIds: [burstId] });
}

// ===========================================================================
// OP 10: BP_COMPARE (supports ownQuery + oppQuery, Layer 4 immunity, tie destroys both)
// ===========================================================================
function opBpCompare(state, catalog, node, execCtx, helpers) {
  const computed = computeBoardState(state, catalog);
  const srcCtx = buildSourceCtx(state, computed, execCtx, node);
  const ownList = node.ownQuery
    ? queryCards(state, computed, node.ownQuery, execCtx, catalog)
    : (execCtx.sourceCardId ? [computed.cards[execCtx.sourceCardId]].filter(Boolean) : []);
  const oppList = queryCards(state, computed, node.oppQuery || node.query || {}, execCtx, catalog)
    .filter(c => canEffectAffectTarget(computed, srcCtx, c.id, "destroy").allowed);
  if (ownList.length === 0 || oppList.length === 0) return createActionOutcome({ status: "NONE" });

  const ownCard = ownList[0];
  const oppCard = oppList[0];
  const affectedIds = [];

  if (ownCard.effectiveBp >= oppCard.effectiveBp && !oppCard.immunity?.immuneBattleDestroy) {
    const r = helpers.requestCardLeaveField(state, catalog, {
      cardId: oppCard.id, destZone: "trash", reason: "destroy", cause: "battle", byOwner: execCtx.owner, sourceCardId: ownCard.id
    });
    if (r.enteredStandby) affectedIds.push(oppCard.id);
  }
  if (oppCard.effectiveBp >= ownCard.effectiveBp && !ownCard.immunity?.immuneBattleDestroy) {
    const r = helpers.requestCardLeaveField(state, catalog, {
      cardId: ownCard.id, destZone: "trash", reason: "destroy", cause: "battle", byOwner: otherPlayer(execCtx.owner), sourceCardId: oppCard.id
    });
    if (r.enteredStandby) affectedIds.push(ownCard.id);
  }
  return createActionOutcome({ status: affectedIds.length > 0 ? "FULL" : "NONE", requestedCount: 1, actualCount: affectedIds.length, affectedIds });
}

// ===========================================================================
// OP 11: INVOKE_CARD_EFFECT
// ===========================================================================
function opInvokeCardEffect(state, catalog, node, execCtx, helpers) {
  let targetId = null;
  if (typeof node.source === "string" && node.source.startsWith("$ctx.")) {
    const resolved = resolveCtxRef(node.source, execCtx);
    targetId = Array.isArray(resolved) ? resolved[0] : resolved;
  } else if (node.sourceQuery) {
    const computed = computeBoardState(state, catalog);
    const found = queryCards(state, computed, node.sourceQuery, execCtx, catalog);
    targetId = found[0]?.id || null;
  } else {
    const list = execCtx.vars?.copiedSrc || [];
    targetId = Array.isArray(list) ? list[0] : null;
  }
  if (!targetId) return createActionOutcome({ status: "NONE" });
  const subCtx = {
    ...execCtx,
    colorless: Boolean(execCtx.colorless || node.asColorless),
    ignoreRequireBrave: Boolean(node.ignoreRequireBrave || node.ignoreBraveCondition)
  };
  return helpers.invokeCardTrigger(state, catalog, targetId, node.trigger || "AFTER_ATTACK_DECLARE", subCtx);
}

// ===========================================================================
// OP 12: CONTROL_FLOW_PHASE (all 6 phase/battle actions + Layer 5 "Cannot")
// ===========================================================================
function opControlFlowPhase(state, catalog, node, execCtx) {
  const computed = computeBoardState(state, catalog);
  const actor = execCtx?.owner || state.activePlayer;

  switch (node.action) {
    case "end_attack_step": {
      const perm = checkActionPermission(state, computed, { type: "END_ATTACK_STEP", player: actor });
      if (!perm.allowed) return createActionOutcome({ status: "CANCELLED", requestedCount: 1, actualCount: 0 });
      state.v2.activeBattle = null;
      state.phase = "end";
      return createActionOutcome({ status: "FULL", requestedCount: 1, actualCount: 1 });
    }
    case "end_attack_step_after_battle": {
      const perm = checkActionPermission(state, computed, { type: "END_ATTACK_STEP", player: actor });
      if (!perm.allowed) return createActionOutcome({ status: "CANCELLED", requestedCount: 1, actualCount: 0 });
      state.v2.modifiers.push({
        id: `mod_${state.v2.nextModId++}`,
        sourceCardId: execCtx.sourceCardId || null,
        sourceOwner: actor,
        targetOwner: "both",
        modifier: { endAttackStepAfterBattle: true },
        lifetime: "battle",
        createdTurn: state.turn,
        createdBy: actor
      });
      return createActionOutcome({ status: "FULL", requestedCount: 1, actualCount: 1 });
    }
    case "end_battle_now": {
      state.v2.activeBattle = null;
      return createActionOutcome({ status: "FULL", requestedCount: 1, actualCount: 1 });
    }
    case "end_current_step": {
      const order = ["start", "core", "draw", "refresh", "main", "attack", "end"];
      const idx = order.indexOf(state.phase);
      if (state.phase === "attack") {
        const perm = checkActionPermission(state, computed, { type: "END_ATTACK_STEP", player: actor });
        if (!perm.allowed) return createActionOutcome({ status: "CANCELLED", requestedCount: 1, actualCount: 0 });
        state.v2.activeBattle = null;
      }
      if (idx >= 0 && idx < order.length - 1) state.phase = order[idx + 1];
      return createActionOutcome({ status: "FULL", requestedCount: 1, actualCount: 1 });
    }
    case "end_turn_now": {
      const perm = checkActionPermission(state, computed, { type: "END_TURN", player: actor });
      if (!perm.allowed) return createActionOutcome({ status: "CANCELLED", requestedCount: 1, actualCount: 0 });
      state.v2.activeBattle = null;
      state.phase = "end";
      return createActionOutcome({ status: "FULL", requestedCount: 1, actualCount: 1 });
    }
    case "skip_next_opponent_turn": {
      state.v2.modifiers.push({
        id: `mod_${state.v2.nextModId++}`,
        sourceCardId: execCtx.sourceCardId || null,
        sourceOwner: actor,
        targetOwner: "opponent",
        modifier: { skipNextTurn: true },
        lifetime: "opp_turn_end",
        createdTurn: state.turn,
        createdBy: actor
      });
      return createActionOutcome({ status: "FULL", requestedCount: 1, actualCount: 1 });
    }
    default:
      return createActionOutcome({ status: "FULL" });
  }
}

// ===========================================================================
// OP 13: CHANGE_SWAP (full BS 【變換】: swap zone, cores, battle, brave, refreshNew)
// ===========================================================================
function opChangeSwap(state, catalog, node, execCtx) {
  const computed = computeBoardState(state, catalog);
  const query = node.targetQuery || node.query || {};
  const targets = queryCards(state, computed, query, execCtx, catalog);
  if (targets.length === 0 || !execCtx.sourceCardId || !state.cards[execCtx.sourceCardId]) {
    return createActionOutcome({ status: "NONE" });
  }

  let chosen = targets[0];
  if (execCtx.resumeAnswer && execCtx.resumeAnswer.type === "SELECT_CARDS") {
    if (execCtx.resumeAnswer.cancelled) {
      execCtx.resumeAnswer = null;
      return createActionOutcome({ status: "CANCELLED", requestedCount: 1 });
    }
    const id = execCtx.resumeAnswer.cardIds?.[0];
    execCtx.resumeAnswer = null;
    chosen = targets.find(c => c.id === id) || null;
    if (!chosen) return createActionOutcome({ status: "CANCELLED", requestedCount: 1 });
  } else if (shouldPromptForCardSelection(node, query, targets, execCtx.owner, execCtx)) {
    return createPendingPrompt(state, {
      type: "SELECT_CARDS",
      player: execCtx.owner,
      visibility: "public",
      optional: Boolean(node.optional),
      minSelect: node.optional ? 0 : 1,
      maxSelect: 1,
      count: 1,
      soleTarget: targets.length === 1,
      mandatory: !node.optional,
      text: node.text || "選擇要【變換】互換的場上對象",
      candidates: targets.map(c => ({ cardId: c.id, name: c.name, zone: c.zone, owner: c.controller, cores: c.cores })),
      continuation: { resumeNode: node, execCtx: serializeExecCtx(execCtx) }
    });
  }

  const src = state.cards[execCtx.sourceCardId];
  const tgt = state.cards[chosen.id];
  const tmpZone = src.zone;
  src.zone = tgt.zone;
  tgt.zone = tmpZone;

  // Transfer cores, soulCore, exhausted/refreshNew, activeBattle, and Brave attachments!
  src.cores = tgt.cores;
  tgt.cores = 0;
  if (tgt.hasSoulCore) {
    src.hasSoulCore = true;
    tgt.hasSoulCore = false;
    state.players[src.owner].soulCoreZone = `card:${src.id}`;
  }
  src.exhausted = node.refreshNew ? false : tgt.exhausted;
  tgt.exhausted = false;
  src.faceDown = false;
  tgt.side = "A";

  if (state.v2.activeBattle) {
    if (state.v2.activeBattle.attackerId === tgt.id) state.v2.activeBattle.attackerId = src.id;
    if (state.v2.activeBattle.blockerId === tgt.id) state.v2.activeBattle.blockerId = src.id;
  }
  for (const c of Object.values(state.cards)) {
    if (c.braveHostId === tgt.id) c.braveHostId = src.id;
    if (c.leftHostId === tgt.id) c.leftHostId = src.id;
    if (c.rightHostId === tgt.id) c.rightHostId = src.id;
  }

  return createActionOutcome({ status: "FULL", requestedCount: 1, actualCount: 1, affectedIds: [src.id, tgt.id] });
}

// ===========================================================================
// OP 14: REORDER_CARDS (inspect top N deck cards, owner_only prompt, reorder top/bottom)
// ===========================================================================
function opReorderCards(state, catalog, node, execCtx) {
  const targetOwner = node.owner === "opponent" ? otherPlayer(execCtx.owner) : execCtx.owner;
  const computed = computeBoardState(state, catalog);
  const count = Math.max(1, Math.min(20, Number(node.count ?? 3)));
  const deckCards = Object.values(computed.cards).filter(c => c.owner === targetOwner && c.zone === "deck" && !c.isStandbyLeaving);
  const topCards = deckCards.slice(0, count);
  if (topCards.length === 0) return createActionOutcome({ status: "NONE" });

  if (execCtx.resumeAnswer && execCtx.resumeAnswer.type === "REORDER_CARDS") {
    const order = Array.isArray(execCtx.resumeAnswer.order) ? execCtx.resumeAnswer.order : topCards.map(c => c.id);
    const placeAtBottom = Boolean(execCtx.resumeAnswer.placeAtBottom && node.allowBottom);
    execCtx.resumeAnswer = null;
    state.v2.deckTopOrder = state.v2.deckTopOrder || {};
    state.v2.deckTopOrder[targetOwner] = { order, placeAtBottom };
    return createActionOutcome({ status: "FULL", requestedCount: topCards.length, actualCount: order.length, affectedIds: order });
  }

  if (execCtx.interactivePrompts) {
    return createPendingPrompt(state, {
      type: "REORDER_CARDS",
      player: execCtx.owner,
      visibility: "owner_only",
      optional: false,
      allowBottom: Boolean(node.allowBottom),
      text: node.text || `查看牌組頂 ${topCards.length} 張並排序放回`,
      cards: topCards.map(c => ({ cardId: c.id, name: c.name, owner: c.owner })),
      candidates: topCards.map(c => ({ cardId: c.id, name: c.name, owner: c.owner })),
      continuation: { resumeNode: node, execCtx: serializeExecCtx(execCtx) }
    });
  }

  return createActionOutcome({ status: "FULL", requestedCount: topCards.length, actualCount: topCards.length, affectedIds: topCards.map(c => c.id) });
}
