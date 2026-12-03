/**
 * Battle Spirits Engine v2 — AST Interpreter.
 * Covers all 7 control nodes and all 14 atomic Ops.
 * Pure synchronous execution with JSON-serializable pendingPrompt continuations.
 */

import { createActionOutcome, isSpiritLikeType, isNexusLikeType, normalizeLifetime } from "./schema.js";
import { computeBoardState, canEffectAffectTarget, checkActionPermission } from "./computed_state.js";

function evalExpr(expr, state, execCtx) {
  if (typeof expr === "number") return expr;
  const s = String(expr || "").trim();
  const owner = execCtx.owner || "p1";
  if (s === "ownCount()") return state.players[owner]?.count ?? 0;
  if (s === "oppCount()") return state.players[owner === "p1" ? "p2" : "p1"]?.count ?? 0;
  if (s === "returnedDeckCount()") return execCtx.event?.returnedCount ?? execCtx.vars?.returnedCount ?? 1;
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

export function queryCards(state, computed, query, execCtx) {
  if (!query || typeof query !== "object") return [];
  const owner = execCtx.owner || "p1";

  if (query.card === "$self") {
    const c = execCtx.sourceCardId ? computed.cards[execCtx.sourceCardId] : null;
    return c && !c.isStandbyLeaving ? [c] : [];
  }
  if (query.card === "$eventTarget" || query.card === "$target") {
    const tid = execCtx.event?.targetCardId || execCtx.event?.cardId;
    const c = tid ? computed.cards[tid] : null;
    return c && !c.isStandbyLeaving ? [c] : [];
  }

  const out = [];
  for (const c of Object.values(computed.cards)) {
    if (c.isStandbyLeaving) continue;
    if (c.adventHostId && !query.includeUnderCards) continue;
    if (query.owner === "self" && c.controller !== owner) continue;
    if (query.owner === "opponent" && c.controller === owner) continue;
    if (query.excludeSelf && c.id === execCtx.sourceCardId) continue;

    if (Array.isArray(query.zones) && query.zones.length > 0) {
      if (!query.zones.includes(c.zone)) continue;
    }
    if (Array.isArray(query.types) && query.types.length > 0) {
      const ok = query.types.some(t => {
        const tl = String(t).toLowerCase();
        const cl = c.type.toLowerCase();
        return (
          tl === cl ||
          (tl === "spirit" && isSpiritLikeType(c.type)) ||
          (tl === "nexus" && isNexusLikeType(c.type)) ||
          ((tl === "god" || tl === "grandwalker") && c.isGrandwalker)
        );
      });
      if (!ok) continue;
    }
    if (Array.isArray(query.colors) && query.colors.length > 0) {
      if (!query.colors.some(col => c.colors.includes(col))) continue;
    }
    if (query.pureColor) {
      if (!(c.colors.length === 1 && c.colors[0] === query.pureColor)) continue;
    }
    if (Array.isArray(query.families) && query.families.length > 0) {
      if (!query.families.some(f => c.families.includes(f))) continue;
    }
    if (Array.isArray(query.nameIncludes) && query.nameIncludes.length > 0) {
      const names = [c.name, ...c.aliasNames];
      if (!query.nameIncludes.some(n => names.some(cn => cn.includes(n)))) continue;
    }
    const costVal = query.printedCostOnly
      ? c.printedCost
      : ((query.ignoreBraveCost || query.baseCostOnly) ? c.effectiveCostNoBrave : c.combinedCost);
    if (typeof query.minCost === "number" && costVal < query.minCost) continue;
    if (typeof query.maxCost === "number" && costVal > query.maxCost) continue;
    if (query.maxCostExpr) {
      const lim = evalExpr(query.maxCostExpr, state, execCtx);
      if (costVal > lim) continue;
    }
    if (typeof query.maxBp === "number" && c.effectiveBp > query.maxBp) continue;
    if (typeof query.minBp === "number" && c.effectiveBp < query.minBp) continue;
    if (typeof query.minLv === "number" && c.effectiveLv < query.minLv) continue;
    if (typeof query.maxLv === "number" && c.effectiveLv > query.maxLv) continue;
    if (typeof query.minSymbols === "number" && c.symbols < query.minSymbols) continue;
    if (typeof query.maxSymbols === "number" && c.symbols > query.maxSymbols) continue;
    if (query.isBraved === true && !c.isBraved) continue;
    if (query.isBraved === false && c.isBraved) continue;
    if (query.exhausted === true && !c.exhausted) continue;
    if (query.exhausted === false && c.exhausted) continue;

    out.push(c);
  }
  return out;
}

function buildSourceCtx(state, computed, execCtx, node) {
  const src = execCtx.sourceCardId ? computed.cards[execCtx.sourceCardId] : null;
  const checkGodInQuery = q => Boolean(
    q?.types?.some(t => String(t).toLowerCase() === "god" || String(t).toLowerCase() === "grandwalker") ||
    q?.families?.includes("創界神")
  );
  return {
    owner: execCtx.owner || src?.controller || "p1",
    sourceCardId: execCtx.sourceCardId || null,
    sourceType: execCtx.sourceType || src?.type || "Spirit",
    colors: execCtx.colors || src?.colors || [],
    colorless: Boolean(execCtx.colorless || src?.colorless || node?.colorless),
    unpreventable: Boolean(execCtx.unpreventable || src?.immunity?.unpreventable || node?.unpreventable),
    isBurst: Boolean(execCtx.isBurst),
    canAffectGrandwalker: Boolean(
      node?.canAffectGrandwalker ||
      node?.modifier?.canAffectGrandwalker ||
      node?.modifier?.zeroGodSymbols ||
      checkGodInQuery(node?.query) ||
      checkGodInQuery(node?.targetQuery) ||
      checkGodInQuery(node?.from?.query)
    )
  };
}

function createPendingPrompt(state, spec) {
  const promptId = `prompt_${state.v2.nextPromptId++}`;
  const prompt = { promptId, ...spec };
  state.v2.pendingPrompt = prompt;
  return createActionOutcome({ status: "PENDING_PROMPT", prompt });
}

function evaluateCondition(cond, state, computed, execCtx) {
  if (!cond || typeof cond !== "object") return true;
  const last = execCtx.lastOutcome;
  if (cond.prevSucceeded) {
    if (!last) return false;
    const ok = cond.allowPartial
      ? (last.status === "FULL" || last.status === "PARTIAL")
      : last.status === "FULL";
    if (!ok) return false;
  }
  if (cond.prevStatus && last?.status !== cond.prevStatus) return false;
  if (typeof cond.prevMovedCoresMin === "number") {
    if ((last?.actualCount ?? 0) < cond.prevMovedCoresMin) return false;
  }
  if (typeof cond.minCount === "number") {
    if ((state.players[execCtx.owner]?.count ?? 0) < cond.minCount) return false;
  }
  if (typeof cond.maxCount === "number") {
    if ((state.players[execCtx.owner]?.count ?? 0) > cond.maxCount) return false;
  }
  if (cond.hasTarget) {
    const found = queryCards(state, computed, cond.hasTarget, execCtx);
    if (found.length === 0) return false;
  }
  return true;
}

/**
 * Execute a v2 AST node (control node or atomic op).
 * Supports resuming from `execCtx.resumeAnswer` when returning from a `PENDING_PROMPT`.
 */
export function executeNode(state, catalog, node, execCtx, helpers) {
  if (!node || typeof node !== "object") {
    return createActionOutcome({ status: "NONE" });
  }

  // =========================================================================
  // CONTROL NODES (7 types)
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
        // Attach remaining SEQ nodes onto the prompt's continuation stack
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
    const ok = evaluateCondition(node.cond, state, computed, execCtx);
    if (ok) return executeNode(state, catalog, node.then, execCtx, helpers);
    if (node.else) return executeNode(state, catalog, node.else, execCtx, helpers);
    return createActionOutcome({ status: "NONE" });
  }

  if (node.type === "CHOOSE") {
    const options = Array.isArray(node.options) ? node.options : [];
    if (options.length === 0) return createActionOutcome({ status: "NONE" });
    let chosenIdx = null;
    if (execCtx.resumeAnswer && execCtx.resumeAnswer.type === "CHOOSE_OPTION") {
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
    // 1. Run pre-barrier nodes inside an isolated child TriggerFrame so outer triggers are never prematurely drained
    if (node.before) {
      if (helpers.pushChildTriggerFrame) helpers.pushChildTriggerFrame(state);
      const preOut = executeNode(state, catalog, node.before, execCtx, helpers);
      if (preOut.status === "PENDING_PROMPT") {
        // Preserve barrier + after clause on the prompt's continuation stack!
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
    // 2. Execute barrier boundary: Post-Effect SBA + Commit Standby + strip TRAILING_MOD + drain child TriggerFrame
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
    // 3. Continue with post-barrier `after` node if present
    if (node.after) {
      return executeNode(state, catalog, node.after, execCtx, helpers);
    }
    return createActionOutcome({ status: "FULL" });
  }

  if (node.type === "TRAILING_MOD") {
    const modId = `mod_trail_${state.v2.nextModId++}`;
    state.v2.modifiers.push({
      id: modId,
      sourceCardId: execCtx.sourceCardId || null,
      sourceOwner: execCtx.owner || "p1",
      targetCardId: node.targetCardId || null,
      targetQuery: node.targetQuery || null,
      modifier: node.modifier || {},
      lifetime: "event",
      createdTurn: state.turn,
      createdBy: execCtx.owner || "p1",
      trailingExecId: execCtx.execId
    });
    const out = node.body
      ? executeNode(state, catalog, node.body, execCtx, helpers)
      : createActionOutcome({ status: "FULL" });
    if (out.status !== "PENDING_PROMPT" && node.body) {
      // Strip trailing modifier immediately when scoped body finishes
      state.v2.modifiers = state.v2.modifiers.filter(m => m.id !== modId);
    }
    return out;
  }

  if (node.type === "REPEAT") {
    const times = Math.min(20, Math.max(0, Number(node.times ?? evalExpr(node.timesExpr, state, execCtx) ?? 1)));
    let last = createActionOutcome({ status: "NONE" });
    for (let i = 0; i < times; i++) {
      last = executeNode(state, catalog, node.body, execCtx, helpers);
      if (last.status === "PENDING_PROMPT" || last.status === "CANCELLED") return last;
    }
    return last;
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
      return opAddModifier(state, catalog, node, execCtx, helpers);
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
      return opControlFlowPhase(state, catalog, node, execCtx, helpers);
    case "CHANGE_SWAP":
      return opChangeSwap(state, catalog, node, execCtx, helpers);
    case "REORDER_CARDS":
      return createActionOutcome({ status: "FULL" });
    default:
      return createActionOutcome({ status: "NONE" });
  }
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
    lastOutcome: execCtx.lastOutcome || null
  };
}

function opMoveCards(state, catalog, node, execCtx, helpers) {
  const computed = computeBoardState(state, catalog);
  const srcCtx = buildSourceCtx(state, computed, execCtx, node);
  const query = node.query || {};
  const to = node.to || {};
  const destZone = to.zone || "trash";
  const reason = to.reason || (destZone === "trash" ? "destroy" : (destZone === "hand" ? "bounce" : "move"));
  const category = reason === "destroy" ? "destroy" : (destZone === "hand" || destZone === "deck_bottom" || destZone === "deck" ? "bounce" : "general");

  const oppOwner = execCtx.owner === "p1" ? "p2" : "p1";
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
  if (destZone === "field" && reason === "summon") {
    const sumPerm = checkActionPermission(state, computed, { type: "SUMMON", player: destOwner });
    if (!sumPerm.allowed) return createActionOutcome({ status: "CANCELLED" });
    if (query.zones?.includes("hand") && query.owner !== "opponent") {
      const handPerm = checkActionPermission(state, computed, { type: "USE_FROM_HAND", player: destOwner });
      if (!handPerm.allowed) return createActionOutcome({ status: "CANCELLED" });
    }
  }

  let candidates = queryCards(state, computed, query, execCtx);
  // Filter through Layer 4 immunity
  candidates = candidates.filter(c => canEffectAffectTarget(computed, srcCtx, c.id, category).allowed);

  const requestedCount = query.all ? candidates.length : Math.max(1, Number(query.count ?? 1));
  if (candidates.length === 0) {
    return createActionOutcome({ status: "NONE", requestedCount, actualCount: 0 });
  }

  // Determine who is choosing: caster (default) or opponent (e.g. "對手選擇自己1張手牌破棄")
  const choosingPlayer = node.chooser === "opponent"
    ? (execCtx.owner === "p1" ? "p2" : "p1")
    : execCtx.owner;

  // Picking from a player's hidden hand who is NOT the choosingPlayer -> blind_shuffled pendingPrompt!
  const isOpponentPickingHiddenHand =
    query.zones?.includes("hand") &&
    candidates.some(c => c.controller !== choosingPlayer) &&
    !query.all;

  const mustPromptForOtherChooser = choosingPlayer !== execCtx.owner && !query.all;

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
      // Strictly require slotIndices for blind_shuffled privacy (never allow raw cardIds bypass!)
      chosen = selSlots.map(idx => candidates[idx]).filter(Boolean);
    } else {
      chosen = candidates.filter(c => selIds.includes(c.id));
    }
  } else if (Array.isArray(execCtx.selections) && execCtx.selections.length > 0 && typeof execCtx.selections[0] !== "number") {
    const sel = execCtx.selections.shift();
    const selIds = Array.isArray(sel) ? sel : [sel];
    chosen = candidates.filter(c => selIds.includes(c.id));
  } else if (isOpponentPickingHiddenHand || mustPromptForOtherChooser || node.requirePrompt || (node.optional && !query.all && candidates.length > 0 && execCtx.interactivePrompts)) {
    const visibility = isOpponentPickingHiddenHand
      ? "blind_shuffled"
      : (query.zones?.includes("hand") ? "owner_only" : "public");
    const maskedCandidates = visibility === "blind_shuffled"
      ? candidates.map((c, idx) => ({ slotIndex: idx, owner: c.controller, hidden: true }))
      : candidates.map(c => ({ cardId: c.id, name: c.name, zone: c.zone, owner: c.controller }));

    return createPendingPrompt(state, {
      type: "SELECT_CARDS",
      player: choosingPlayer,
      visibility,
      optional: Boolean(node.optional),
      minSelect: node.optional ? 0 : Math.min(requestedCount, candidates.length),
      maxSelect: Math.min(requestedCount, candidates.length),
      text: node.text || "選擇目標卡牌",
      candidates: maskedCandidates,
      continuation: {
        resumeNode: node,
        execCtx: serializeExecCtx(execCtx)
      }
    });
  } else {
    chosen = query.all ? candidates : candidates.slice(0, requestedCount);
  }

  if (!chosen || chosen.length === 0) {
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
        destZone,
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
      inst.zone = destZone === "deck_bottom" ? "deck" : destZone;
      if (inst.zone !== "field" && inst.zone !== "god") {
        inst.side = "A";
        inst.exhausted = false;
      }
      affectedIds.push(target.id);
      helpers.emitEvent(state, catalog, {
        type: inferMoveEventType(fromZone, inst.zone, reason),
        cardId: target.id,
        targetCardId: target.id,
        fromZone,
        destZone: inst.zone,
        reason,
        cause: node.cause || execCtx.cause || "effect",
        byOwner: execCtx.owner,
        byOwnEffect: execCtx.owner === inst.owner,
        sourceCardId: execCtx.sourceCardId
      });
    }
  }

  if (node.saveAs) {
    execCtx.vars[node.saveAs] = affectedIds.slice();
  }

  let status = "NONE";
  if (affectedIds.length >= requestedCount && replacedIds.length === 0) {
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
  return "AFTER_CARD_MOVED";
}

function opMoveCores(state, catalog, node, execCtx, helpers) {
  const computed = computeBoardState(state, catalog);
  const srcCtx = buildSourceCtx(state, computed, execCtx, node);
  const amount = node.amountExpr
    ? evalExpr(node.amountExpr, state, execCtx)
    : Math.max(1, Number(node.amount ?? 1));

  let fromCards = [];
  if (node.from?.card === "$self" && execCtx.sourceCardId) {
    const c = computed.cards[execCtx.sourceCardId];
    if (c && !c.isStandbyLeaving) fromCards = [c];
  } else if (node.from?.query) {
    fromCards = queryCards(state, computed, node.from.query, execCtx)
      .filter(c => canEffectAffectTarget(computed, srcCtx, c.id, "core_move").allowed);
  }

  const toZone = node.to?.zone || "trash";
  const affectedIds = [];
  let movedTotal = 0;

  if (node.from?.zone === "space" || node.from?.zone === "reserve" || node.from?.zone === "trash") {
    // Source is a player pool
    const poolOwner = node.from.owner === "opponent"
      ? (execCtx.owner === "p1" ? "p2" : "p1")
      : execCtx.owner;
    const pState = state.players[poolOwner];
    let avail = node.from.zone === "space" ? amount : (node.from.zone === "reserve" ? pState.reserve : pState.trashCores);
    const take = Math.min(amount, avail);
    if (take > 0) {
      if (node.from.zone === "reserve") pState.reserve -= take;
      if (node.from.zone === "trash") pState.trashCores -= take;
      if (node.to?.card === "$self" && execCtx.sourceCardId && state.cards[execCtx.sourceCardId]) {
        state.cards[execCtx.sourceCardId].cores += take;
        affectedIds.push(execCtx.sourceCardId);
      } else if (toZone === "reserve") {
        pState.reserve += take;
      } else if (toZone === "trash") {
        pState.trashCores += take;
      }
      movedTotal = take;
    }
  } else {
    // Source is one or more cards
    const count = node.from?.query?.all ? fromCards.length : Math.max(1, Number(node.from?.query?.count ?? 1));
    const chosen = fromCards.slice(0, count);
    for (const c of chosen) {
      const perm = checkActionPermission(state, computed, { type: "MOVE_CORES_FROM_CARD", cardId: c.id, player: execCtx.owner });
      if (!perm.allowed) continue;
      const inst = state.cards[c.id];
      const take = node.all ? inst.cores : Math.min(amount, inst.cores);
      if (take <= 0) continue;
      inst.cores -= take;
      movedTotal += take;
      affectedIds.push(c.id);
      const destOwner = state.players[inst.owner];
      if (toZone === "reserve") destOwner.reserve += take;
      else if (toZone === "trash") destOwner.trashCores += take;
      // Note: Do NOT run 0-core annihilation here! Post-Effect SBA runs once after entire effect completes.
    }
  }

  const status = movedTotal >= amount ? "FULL" : (movedTotal > 0 ? "PARTIAL" : "NONE");
  return createActionOutcome({ status, requestedCount: amount, actualCount: movedTotal, affectedIds });
}

function opSetCardState(state, catalog, node, execCtx, helpers) {
  const computed = computeBoardState(state, catalog);
  const srcCtx = buildSourceCtx(state, computed, execCtx, node);
  const targets = queryCards(state, computed, node.query || { card: "$self" }, execCtx)
    .filter(c => canEffectAffectTarget(computed, srcCtx, c.id, "state_change").allowed);

  const requestedCount = node.query?.all ? targets.length : Math.max(1, Number(node.query?.count ?? 1));
  const chosen = node.query?.all ? targets : targets.slice(0, requestedCount);
  const affectedIds = [];

  for (const c of chosen) {
    const inst = state.cards[c.id];
    if (!inst) continue;
    if (node.state === "exhaust") {
      inst.exhausted = true;
      affectedIds.push(c.id);
      helpers.emitEvent(state, catalog, {
        type: "AFTER_CARD_EXHAUSTED",
        cardId: c.id,
        targetCardId: c.id,
        byOwner: execCtx.owner,
        byOwnEffect: execCtx.owner === inst.controller,
        cause: execCtx.cause || "effect",
        sourceCardId: execCtx.sourceCardId
      });
    } else if (node.state === "refresh") {
      inst.exhausted = false;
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
    }
  }

  const status = affectedIds.length >= requestedCount && requestedCount > 0 ? "FULL" : (affectedIds.length > 0 ? "PARTIAL" : "NONE");
  return createActionOutcome({ status, requestedCount, actualCount: affectedIds.length, affectedIds });
}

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
    : queryCards(state, computed, query, execCtx);

  // CRITICAL: ADD_MODIFIER enforces Layer 4 immunity check!
  const eligible = rawTargets.filter(c => canEffectAffectTarget(computed, srcCtx, c.id, "modifier").allowed);
  const requestedCount = query?.all ? eligible.length : Math.max(1, Number(query?.count ?? 1));
  const chosen = query?.all ? eligible : eligible.slice(0, requestedCount);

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

  const status = affectedIds.length >= requestedCount ? "FULL" : "PARTIAL";
  return createActionOutcome({ status, requestedCount, actualCount: affectedIds.length, affectedIds });
}

function opModifyCounter(state, catalog, node, execCtx, helpers) {
  const targetOwner = node.owner === "opponent"
    ? (execCtx.owner === "p1" ? "p2" : "p1")
    : execCtx.owner;
  const p = state.players[targetOwner];
  if (!p) return createActionOutcome({ status: "NONE" });
  const delta = Number(node.delta ?? 0);

  if (node.stat === "count") {
    p.count = Math.max(0, p.count + delta);
    if (delta > 0) {
      helpers.emitEvent(state, catalog, {
        type: "AFTER_OWN_COUNT_INCREASED",
        owner: targetOwner,
        delta,
        byOwner: execCtx.owner,
        byOwnEffect: execCtx.owner === targetOwner,
        sourceCardId: execCtx.sourceCardId
      });
    }
    return createActionOutcome({ status: "FULL", requestedCount: Math.abs(delta), actualCount: Math.abs(delta) });
  }

  if (node.stat === "life") {
    if (delta < 0) {
      const res = helpers.reduceLife(state, catalog, {
        player: targetOwner,
        amount: Math.abs(delta),
        byOwner: execCtx.owner,
        sourceCardId: execCtx.sourceCardId,
        cause: execCtx.cause || "effect"
      });
      return createActionOutcome({
        status: res.replaced ? "REPLACED" : (res.actual > 0 ? "FULL" : "NONE"),
        requestedCount: Math.abs(delta),
        actualCount: res.actual
      });
    }
    p.life += delta;
    return createActionOutcome({ status: "FULL", requestedCount: delta, actualCount: delta });
  }

  if (node.stat === "reserve") {
    p.reserve = Math.max(0, p.reserve + delta);
    return createActionOutcome({ status: "FULL", requestedCount: Math.abs(delta), actualCount: Math.abs(delta) });
  }

  return createActionOutcome({ status: "NONE" });
}

function opMoveSoulCore(state, catalog, node, execCtx) {
  const p = state.players[execCtx.owner];
  if (!p) return createActionOutcome({ status: "NONE" });
  const toZone = node.to?.zone || "trash";
  if (p.soulCoreZone.startsWith("card:")) {
    const cid = p.soulCoreZone.slice(5);
    if (state.cards[cid]) state.cards[cid].hasSoulCore = false;
  }
  p.soulCoreZone = toZone;
  return createActionOutcome({ status: "FULL", requestedCount: 1, actualCount: 1 });
}

function opAttachCard(state, catalog, node, execCtx) {
  const computed = computeBoardState(state, catalog);
  const hosts = queryCards(state, computed, node.hostQuery || {}, execCtx);
  const braves = queryCards(state, computed, node.query || { card: "$self" }, execCtx);
  if (hosts.length === 0 || braves.length === 0) return createActionOutcome({ status: "NONE" });
  const braveInst = state.cards[braves[0].id];
  const hostInst = state.cards[hosts[0].id];
  if (node.slot === "left") braveInst.leftHostId = hostInst.id;
  else if (node.slot === "right") braveInst.rightHostId = hostInst.id;
  else braveInst.braveHostId = hostInst.id;
  return createActionOutcome({ status: "FULL", requestedCount: 1, actualCount: 1, affectedIds: [braveInst.id] });
}

function opGranRelease(state, catalog, node, execCtx, helpers) {
  const computed = computeBoardState(state, catalog);
  const amount = Math.max(1, Number(node.amount ?? 1));
  const godQuery = node.godQuery || {};
  const reqColors = godQuery.colors || node.colors || null;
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

  // Validate explicit donorPlan atomically before any mutation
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

  // Atomic apply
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

function opActivateBurst(state, catalog, node, execCtx, helpers) {
  const owner = execCtx.owner || "p1";
  const burstId = state.players[owner]?.burstCardId;
  if (!burstId || !state.cards[burstId]) return createActionOutcome({ status: "NONE" });
  helpers.emitEvent(state, catalog, {
    type: "AFTER_OWN_BURST_ACTIVATED",
    cardId: burstId,
    byOwner: owner,
    byOwnEffect: true,
    sourceCardId: burstId
  });
  return createActionOutcome({ status: "FULL", requestedCount: 1, actualCount: 1, affectedIds: [burstId] });
}

function opBpCompare(state, catalog, node, execCtx, helpers) {
  const computed = computeBoardState(state, catalog);
  const src = execCtx.sourceCardId ? computed.cards[execCtx.sourceCardId] : null;
  const targets = queryCards(state, computed, node.query || {}, execCtx);
  if (!src || targets.length === 0) return createActionOutcome({ status: "NONE" });
  const tgt = targets[0];
  const loserId = src.effectiveBp >= tgt.effectiveBp ? tgt.id : src.id;
  helpers.requestCardLeaveField(state, catalog, {
    cardId: loserId,
    destZone: "trash",
    reason: "destroy",
    cause: "battle",
    byOwner: execCtx.owner,
    sourceCardId: execCtx.sourceCardId
  });
  return createActionOutcome({ status: "FULL", requestedCount: 1, actualCount: 1, affectedIds: [loserId] });
}

function opInvokeCardEffect(state, catalog, node, execCtx, helpers) {
  const vars = execCtx.vars || {};
  const list = vars.copiedSrc || [];
  const targetId = Array.isArray(list) ? list[0] : null;
  if (!targetId) return createActionOutcome({ status: "NONE" });
  return helpers.invokeCardTrigger(state, catalog, targetId, node.trigger || "AFTER_ATTACK_DECLARE", execCtx);
}

function opControlFlowPhase(state, catalog, node, execCtx) {
  if (node.action === "end_attack_step") {
    const computed = computeBoardState(state, catalog);
    const perm = checkActionPermission(state, computed, {
      type: "END_ATTACK_STEP",
      player: execCtx?.owner || state.activePlayer
    });
    if (!perm.allowed) {
      return createActionOutcome({ status: "CANCELLED", requestedCount: 1, actualCount: 0 });
    }
    state.v2.activeBattle = null;
    state.phase = "end";
    return createActionOutcome({ status: "FULL", requestedCount: 1, actualCount: 1 });
  }
  return createActionOutcome({ status: "FULL" });
}

function opChangeSwap(state, catalog, node, execCtx) {
  const computed = computeBoardState(state, catalog);
  const targets = queryCards(state, computed, node.query || {}, execCtx);
  if (targets.length === 0 || !execCtx.sourceCardId || !state.cards[execCtx.sourceCardId]) {
    return createActionOutcome({ status: "NONE" });
  }
  const src = state.cards[execCtx.sourceCardId];
  const tgt = state.cards[targets[0].id];
  const tmpZone = src.zone;
  src.zone = tgt.zone;
  tgt.zone = tmpZone;
  return createActionOutcome({ status: "FULL", requestedCount: 1, actualCount: 1, affectedIds: [src.id, tgt.id] });
}
