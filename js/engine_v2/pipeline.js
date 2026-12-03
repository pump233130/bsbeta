/**
 * Battle Spirits Engine v2 — Atomic Transaction Pipeline, Standby State,
 * Post-Effect SBA, Scoped TriggerFrames, Derived Barrier, and Priority Scheduler.
 *
 * Pure Headless JS: zero DOM, zero setTimeout, 100% JSON-serializable state.
 */

import {
  createActionOutcome,
  isNexusLikeType,
  normalizeLifetime
} from "./schema.js";
import {
  computeBoardState,
  lookupCatalogCard,
  checkActionPermission,
  canBraveAttachToHost
} from "./computed_state.js";
import { executeNode } from "./interpreter.js";
import { dispatchPhase2Command, resumeBattleContinuation } from "./mechanics.js";

function nextEventId(state) {
  return state.v2.nextEventId++;
}

function getCardCatalog(cardInst, catalog) {
  const num = cardInst.side === "B" && cardInst.bSideCatalogNumber
    ? cardInst.bSideCatalogNumber
    : cardInst.catalogNumber;
  return lookupCatalogCard(catalog, num) || lookupCatalogCard(catalog, cardInst.catalogNumber);
}

function makeCardSnapshot(computed, cardId) {
  const c = computed.cards[cardId];
  if (!c) return null;
  return {
    cardId: c.id,
    catalogNumber: c.catalogNumber,
    name: c.name,
    owner: c.owner,
    controller: c.controller,
    type: c.type,
    isGrandwalker: c.isGrandwalker,
    lv: c.effectiveLv,
    bp: c.effectiveBp,
    colors: c.colors.slice(),
    families: c.families.slice(),
    isBraved: c.isBraved,
    cores: c.cores,
    side: c.side,
    zone: c.zone
  };
}

// ===========================================================================
// Usage Limits (oncePerTurn: card/name/target/phase, oncePerGame, noStack)
// ===========================================================================
function getUsageKey(scope, cardInst, cat, ef, event) {
  const owner = cardInst.controller || cardInst.owner;
  const efId = ef.id || ef.header || "ef";
  if (scope === "card") return `${owner}::card::${cardInst.id}::${efId}`;
  if (scope === "name") return `${owner}::name::${cat?.name || cardInst.catalogNumber}::${efId}`;
  if (scope === "target") return `${owner}::target::${cardInst.id}::${event?.targetCardId || "none"}::${efId}`;
  if (scope === "phase") return `${owner}::phase::${cardInst.id}::${efId}`;
  if (scope === "game") return `${owner}::game::${cat?.name || cardInst.catalogNumber}::${efId}`;
  return `${owner}::card::${cardInst.id}::${efId}`;
}

function isUsageAvailable(state, cardInst, cat, ef, event) {
  const lim = ef.limit;
  if (!lim) return true;
  const max = Number(lim.max ?? 1);
  if (lim.scope === "game") {
    const k = getUsageKey("game", cardInst, cat, ef, event);
    return (state.v2.usage.game[k] || 0) < max;
  }
  if (lim.scope === "phase") {
    const k = getUsageKey("phase", cardInst, cat, ef, event);
    return (state.v2.usage.phase[k] || 0) < max;
  }
  if (lim.scope === "card" || lim.scope === "name" || lim.scope === "target") {
    const k = getUsageKey(lim.scope, cardInst, cat, ef, event);
    return (state.v2.usage.turn[k] || 0) < max;
  }
  return true;
}

function commitUsage(state, usageCommit) {
  if (!usageCommit) return;
  const { bucket, key } = usageCommit;
  if (!state.v2.usage[bucket]) state.v2.usage[bucket] = {};
  state.v2.usage[bucket][key] = (state.v2.usage[bucket][key] || 0) + 1;
}

// ===========================================================================
// Stage 2: BeforeReplace (Strictly max 1 replacement per eventId)
// ===========================================================================
function runBeforeReplace(state, catalog, replaceEvent, payload) {
  const eventId = payload.eventId;
  // Rule: Single eventId can NEVER be replaced more than once!
  if (state.v2.replacedEventIds.includes(eventId)) {
    return { replaced: false };
  }

  const computed = computeBoardState(state, catalog);
  const targetComp = payload.cardId ? computed.cards[payload.cardId] : null;
  // Rule: Cards already in standby.leaving are excluded from BeforeReplace
  if (targetComp && targetComp.isStandbyLeaving) {
    return { replaced: false };
  }
  // Check "cannot replace leave field" restriction
  if (replaceEvent === "BEFORE_CARD_LEAVE_FIELD") {
    if (targetComp?.restrictions?.noLeaveFieldReplace) return { replaced: false };
    if (computed.players[targetComp?.controller]?.restrictions?.noLeaveFieldReplace) {
      return { replaced: false };
    }
  }

  // Gather eligible REPLACEMENT effects
  const candidates = [];
  for (const [id, inst] of Object.entries(state.cards)) {
    const comp = computed.cards[id];
    if (!comp || comp.isStandbyLeaving || comp.faceDown) continue;
    if (comp.zone !== "field" && comp.zone !== "god") continue;
    const cat = getCardCatalog(inst, catalog);
    for (const ef of (cat?.effects || [])) {
      if (ef.kind !== "REPLACEMENT") continue;
      if (ef.replaceEvent !== replaceEvent) continue;
      if (comp.isSoulState && !ef.activation?.fromSoulState) continue;
      if (!isUsageAvailable(state, inst, cat, ef, payload)) continue;

      // Filter selfOnlyLeave
      if (ef.conditions?.selfOnlyLeave && id !== payload.cardId) continue;
      // Filter soulStateMode (Contract Spirit/Nexus staying on field as Soul State)
      if (ef.conditions?.soulStateMode) {
        if (id !== payload.cardId) continue;
        if (inst.isSoulState) continue; // already soul state
      }
      if (replaceEvent === "BEFORE_LIFE_REDUCE" && ef.conditions?.onlyIfOwnLifeReduced) {
        if (payload.player !== comp.controller) continue;
      }

      candidates.push({ cardId: id, inst, comp, cat, ef });
    }
  }

  if (candidates.length === 0) return { replaced: false };

  // Deterministic priority: affected card controller -> activePlayer -> non-activePlayer
  const affectedOwner = targetComp?.controller || payload.player || null;
  const active = state.activePlayer;
  candidates.sort((a, b) => {
    const score = item => {
      let s = 0;
      if (item.cardId === payload.cardId) s -= 4;
      if (affectedOwner && item.comp.controller === affectedOwner) s -= 2;
      if (item.comp.controller === active) s -= 1;
      return s;
    };
    return score(a) - score(b);
  });

  for (const chosen of candidates) {
    // Lock eventId BEFORE executing replacement body so nested effects cannot re-replace the same eventId
    state.v2.replacedEventIds.push(eventId);

    const ef = chosen.ef;
    if (ef.conditions?.soulStateMode) {
      // Contract card stays on field in Soul State; move cores off it to reserve
      const inst = state.cards[chosen.cardId];
      const owner = state.players[inst.owner];
      if (inst.cores > 0 && owner) {
        owner.reserve += inst.cores;
        inst.cores = 0;
      }
      if (inst.hasSoulCore && owner) {
        inst.hasSoulCore = false;
        owner.soulCoreZone = "reserve";
      }
      inst.isSoulState = true;
      inst.exhausted = false;
      return { replaced: true, byCardId: chosen.cardId, mode: "soul_state" };
    }

    if (ef.script) {
      const execCtx = {
        execId: `rep_${eventId}`,
        owner: chosen.comp.controller,
        sourceCardId: chosen.cardId,
        sourceType: chosen.comp.type,
        colors: chosen.comp.colors,
        cause: "replacement",
        event: payload,
        vars: {}
      };
      const out = executeNode(state, catalog, ef.script, execCtx, pipelineHelpers);
      if (out.status === "PENDING_PROMPT") {
        return { replaced: false, pendingPrompt: out };
      }
      if (out.status === "CANCELLED" || out.status === "NONE") {
        // Replacement failed/cancelled -> unmark and try next eligible candidate
        state.v2.replacedEventIds = state.v2.replacedEventIds.filter(eid => eid !== eventId);
        continue;
      }
    }

    // Record usage if limited
    if (ef.limit) {
      const scope = ef.limit.scope;
      const bucket = scope === "game" ? "game" : (scope === "phase" ? "phase" : "turn");
      commitUsage(state, { bucket, key: getUsageKey(scope, chosen.inst, chosen.cat, ef, payload) });
    }

    return { replaced: true, byCardId: chosen.cardId, mode: "effect" };
  }

  return { replaced: false };
}

// ===========================================================================
// Stage 3: Enter Standby Leaving
// ===========================================================================
function requestCardLeaveField(state, catalog, req) {
  const inst = state.cards[req.cardId];
  if (!inst) return { replaced: false, enteredStandby: false };
  // Already in standby.leaving -> ignore duplicate leave
  if (state.v2.standby.leaving.some(e => e.cardId === req.cardId)) {
    return { replaced: false, enteredStandby: false };
  }

  const eventId = req.eventId ?? nextEventId(state);
  const computed = computeBoardState(state, catalog);
  const snapshot = makeCardSnapshot(computed, req.cardId);

  // Stage 2: BeforeReplace
  const rep = runBeforeReplace(state, catalog, "BEFORE_CARD_LEAVE_FIELD", {
    eventId,
    cardId: req.cardId,
    destZone: req.destZone,
    reason: req.reason,
    cause: req.cause || "effect",
    byOwner: req.byOwner,
    sourceCardId: req.sourceCardId || null
  });

  if (rep.replaced) {
    // Card stayed on field -> do NOT enter standby, do NOT emit destroy/leave trigger!
    return { replaced: true, enteredStandby: false, eventId };
  }

  // Stage 3: Enter standby.leaving (NOT physically moved yet!)
  state.v2.standby.leaving.push({
    cardId: req.cardId,
    fromZone: inst.zone,
    destZone: req.destZone || "trash",
    reason: req.reason || "destroy",
    cause: req.cause || "effect",
    sourceCardId: req.sourceCardId || null,
    byOwner: req.byOwner || inst.owner,
    eventId,
    snapshot
  });

  // Emit trigger event with pre-leave snapshot so "when destroyed / when leaving" sees pre-leave Lv/BP/colors/brave
  const evType = req.reason === "annihilate"
    ? "AFTER_CARD_ANNIHILATED"
    : (req.reason === "destroy" ? "AFTER_CARD_DESTROYED" : "AFTER_CARD_LEFT_FIELD");

  const byOwnEffect = req.byOwner === inst.controller;
  emitEvent(state, catalog, {
    eventId,
    type: evType,
    cardId: req.cardId,
    targetCardId: req.cardId,
    fromZone: inst.zone,
    destZone: req.destZone || "trash",
    reason: req.reason || "destroy",
    cause: req.cause || "effect",
    byOwner: req.byOwner || inst.owner,
    byOwnEffect,
    sourceCardId: req.sourceCardId || null,
    snapshot
  });

  if (!byOwnEffect) {
    emitEvent(state, catalog, {
      eventId,
      type: "AFTER_CARD_LEFT_FIELD_BY_OPP",
      cardId: req.cardId,
      targetCardId: req.cardId,
      fromZone: inst.zone,
      destZone: req.destZone || "trash",
      reason: req.reason || "destroy",
      cause: req.cause || "effect",
      byOwner: req.byOwner,
      byOwnEffect: false,
      sourceCardId: req.sourceCardId || null,
      snapshot
    });
  }

  return { replaced: false, enteredStandby: true, eventId };
}

// ===========================================================================
// Stage 4: Post-Effect SBA (Unified single pass after whole effect / before barrier)
// ===========================================================================
export function runPostEffectSBA(state, catalog) {
  let changed = true;
  let guard = 0;

  while (changed && guard < 10) {
    changed = false;
    guard++;
    const computed = computeBoardState(state, catalog);

    for (const comp of Object.values(computed.cards)) {
      if (comp.isStandbyLeaving || comp.isSoulState || comp.faceDown || comp.adventHostId) continue;
      if (comp.zone !== "field" && comp.zone !== "god") continue;

      // Nexus / Grandwalker / ContractNexus are STRICTLY EXEMPT from 0-core annihilation and 0-BP destruction!
      if (isNexusLikeType(comp.type)) continue;

      // 1. 0 Core / below minMaintainCore annihilation (Spirit Lv1 / Ultimate Lv3)
      // Attached Braves share cores with their host Spirit/Ultimate, so skip attached Braves here.
      const instRef = state.cards[comp.id];
      const isAttachedBrave = Boolean(instRef?.braveHostId || instRef?.leftHostId || instRef?.rightHostId);
      if (!isAttachedBrave && comp.minMaintainCore > 0 && comp.cores < comp.minMaintainCore) {
        const res = requestCardLeaveField(state, catalog, {
          cardId: comp.id,
          destZone: "trash",
          reason: "annihilate",
          cause: "sba_zero_core",
          byOwner: comp.controller
        });
        if (res.enteredStandby) changed = true;
        continue;
      }

      // 2. 0 BP destruction (covers both continuous aura -BP and temporary modifier -BP)
      if (comp.effectiveBp <= 0 && (comp.type === "Spirit" || comp.type === "ContractSpirit" || comp.type === "Ultimate")) {
        const res = requestCardLeaveField(state, catalog, {
          cardId: comp.id,
          destZone: "trash",
          reason: "destroy",
          cause: "sba_zero_bp",
          byOwner: comp.controller
        });
        if (res.enteredStandby) changed = true;
      }
    }

    // 3. Brave & Twin-Brave detachment check (host leaving/gone OR attachment became illegal after Advent/Tensei!)
    for (const [id, inst] of Object.entries(state.cards)) {
      if (inst.zone !== "field") continue;
      const comp = computed.cards[id];
      if (!comp || comp.isStandbyLeaving) continue;

      // Single brave
      if (inst.braveHostId) {
        const host = computed.cards[inst.braveHostId];
        const illegal = !host || host.isStandbyLeaving || (host.zone !== "field" && host.zone !== "god")
          || !canBraveAttachToHost(computed, id, inst.braveHostId).valid;
        if (illegal) {
          inst.braveHostId = null;
          changed = true;
        }
      }
      // Twin-Brave (異魔神): detach only the side whose host left or became illegal; keep the other side attached!
      if (inst.leftHostId) {
        const lHost = computed.cards[inst.leftHostId];
        const illegalL = !lHost || lHost.isStandbyLeaving || (lHost.zone !== "field" && lHost.zone !== "god")
          || !canBraveAttachToHost(computed, id, inst.leftHostId, "left").valid;
        if (illegalL) {
          inst.leftHostId = null;
          changed = true;
        }
      }
      if (inst.rightHostId) {
        const rHost = computed.cards[inst.rightHostId];
        const illegalR = !rHost || rHost.isStandbyLeaving || (rHost.zone !== "field" && rHost.zone !== "god")
          || !canBraveAttachToHost(computed, id, inst.rightHostId, "right").valid;
        if (illegalR) {
          inst.rightHostId = null;
          changed = true;
        }
      }
    }
  }
}

// ===========================================================================
// Stage 5: Commit Standby (Physical Move + Unified Leave-Field Cleanup)
// ===========================================================================
export function commitStandby(state) {
  const leaving = state.v2.standby.leaving.splice(0);
  for (const entry of leaving) {
    const inst = state.cards[entry.cardId];
    if (!inst) continue;

    // Move cores off leaving card to owner's reserve (or trash on annihilation)
    const owner = state.players[inst.owner];
    if (inst.cores > 0 && owner) {
      if (entry.reason === "annihilate") owner.trashCores += inst.cores;
      else owner.reserve += inst.cores;
      inst.cores = 0;
    }
    if (inst.hasSoulCore && owner) {
      inst.hasSoulCore = false;
      owner.soulCoreZone = entry.reason === "annihilate" ? "trash" : "reserve";
    }

    // Physical zone transition
    inst.zone = entry.destZone === "deck_bottom" ? "deck" : entry.destZone;

    // UNIFIED LEAVE-FIELD CLEANUP (ALL non-field zones, not just deck!)
    if (inst.zone !== "field" && inst.zone !== "god") {
      const cleanupCard = (cardObj, cid) => {
        cardObj.side = "A"; // Tensei B-side ALWAYS flips back to A-side!
        cardObj.exhausted = false;
        cardObj.isSoulState = false;
        cardObj.braveHostId = null;
        cardObj.leftHostId = null;
        cardObj.rightHostId = null;
        cardObj.adventHostId = null;

        // Clear all field modifiers bound to this cardId
        state.v2.modifiers = state.v2.modifiers.filter(
          m => m.targetCardId !== cid && !(m.sourceCardId === cid && m.tetheredToSource)
        );

        // Clear card / phase / target per-turn usage bound to this cardId (preserve oncePerGame!)
        for (const bucketName of ["turn", "phase"]) {
          const bucket = state.v2.usage[bucketName];
          if (!bucket) continue;
          for (const key of Object.keys(bucket)) {
            if (key.includes(`::${cid}::`)) {
              delete bucket[key];
            }
          }
        }
      };

      // Move Advent underCardIds (煌臨元) to the same destination zone and clean them up too!
      if (Array.isArray(inst.underCardIds) && inst.underCardIds.length > 0) {
        const underIds = inst.underCardIds.splice(0);
        for (const uid of underIds) {
          const uInst = state.cards[uid];
          if (!uInst) continue;
          uInst.zone = inst.zone;
          cleanupCard(uInst, uid);
        }
      }

      cleanupCard(inst, entry.cardId);

      // Keep Burst / Mirage slot pointers consistent
      if (owner) {
        if (owner.burstCardId === entry.cardId && inst.zone !== "burst") owner.burstCardId = null;
        if (owner.mirageCardId === entry.cardId && inst.zone !== "mirage") owner.mirageCardId = null;
      }
    }
  }
}

// ===========================================================================
// Stage 6: Scoped TriggerFrames & Priority Scheduler
// ===========================================================================
function pushChildTriggerFrame(state) {
  const frame = {
    id: `frame_${nextEventId(state)}`,
    tier1Burst: [],
    tier2Immediate: [],
    tier3Normal: []
  };
  state.v2.triggerFrames.push(frame);
  return frame;
}

function ensureTriggerFrame(state) {
  if (state.v2.triggerFrames.length === 0) {
    return pushChildTriggerFrame(state);
  }
  return state.v2.triggerFrames[state.v2.triggerFrames.length - 1];
}

function scriptHasDerivedBarrier(node) {
  if (!node || typeof node !== "object") return false;
  if (Array.isArray(node)) return node.some(scriptHasDerivedBarrier);
  if (node.type === "DERIVED_BARRIER") return true;
  return Object.values(node).some(scriptHasDerivedBarrier);
}

function burstSpecMatchesEvent(burstSpec, comp, event) {
  if (!burstSpec || !event) return false;
  const conds = [];
  if (burstSpec.condition) conds.push(burstSpec.condition);
  if (Array.isArray(burstSpec.conditions)) conds.push(...burstSpec.conditions);
  if (conds.length === 0) return false;

  const own = comp.controller;
  return conds.some(bc => {
    switch (bc) {
      case "LIFE_REDUCED":
        return event.type === "AFTER_LIFE_REDUCED" && event.player === own && !event.byOwnEffect;
      case "OWN_SPIRIT_DESTROYED":
        return (event.type === "AFTER_CARD_DESTROYED" || event.type === "AFTER_CARD_ANNIHILATED") && event.owner === own;
      case "OWN_SPIRIT_LEFT_FIELD":
        return event.type === "AFTER_CARD_LEFT_FIELD" && event.owner === own;
      case "OPP_ATTACK":
        return event.type === "AFTER_ATTACK_DECLARE" && event.owner !== own;
      case "OPP_SUMMON_EFFECT":
        return event.type === "AFTER_SUMMON" && event.owner !== own;
      case "OPP_ADVENT_EFFECT":
        return (event.type === "AFTER_ADVENT" || event.type === "AFTER_CONTRACT_ADVENT") && event.owner !== own;
      case "OPP_SUMMON_OR_ADVENT_EFFECT":
        return (event.type === "AFTER_SUMMON" || event.type === "AFTER_ADVENT" || event.type === "AFTER_CONTRACT_ADVENT") && event.owner !== own;
      case "OPP_SUMMON_OR_DEPLOY_EFFECT":
        return (event.type === "AFTER_SUMMON" || event.type === "AFTER_DEPLOY") && event.owner !== own;
      case "OPP_HAND_INCREASED":
        return event.type === "AFTER_ENEMY_HAND_INCREASED";
      case "OPP_TO_OPENHAND":
        return event.type === "AFTER_ENEMY_TO_OPENHAND";
      case "OWN_SPIRIT_BLOCKED":
        return event.type === "AFTER_SELF_BLOCKED" && event.owner === own;
      default:
        return false;
    }
  });
}

function matchesTriggerEffect(state, computed, cardInst, comp, cat, ef, event) {
  if (ef.kind !== "TRIGGERED") return false;
  const eventsList = Array.isArray(ef.events) ? ef.events : [];
  const directEventMatch = eventsList.includes(event.type);
  const burstConditionMatch = Boolean(ef.burstSpec && eventsList.includes("ON_BURST") && burstSpecMatchesEvent(ef.burstSpec, comp, event));
  if (!directEventMatch && !burstConditionMatch) return false;

  const act = ef.activation || {};
  const cond = ef.conditions || {};

  // Zone / state eligibility
  const isLeavingSelf = comp.isStandbyLeaving && cardInst.id === event.cardId;
  const inFieldOrGod = comp.zone === "field" || comp.zone === "god";
  const isBurstZone = comp.zone === "burst" && comp.faceDown;
  const isHandZone = comp.zone === "hand";
  const isTrashZone = comp.zone === "trash";
  const isOpenhandZone = comp.zone === "openhand";
  const isMirageZone = comp.zone === "mirage";

  if (ef.burstSpec || ef.events.includes("ON_BURST")) {
    if (!isBurstZone) return false;
  } else if (act.fromHand) {
    if (!isHandZone) return false;
  } else if (act.fromTrash) {
    if (!isTrashZone) return false;
  } else if (act.fromOpenhand) {
    if (!isOpenhandZone) return false;
  } else if (act.isMirage) {
    if (!isMirageZone) return false;
  } else {
    if (!inFieldOrGod && !isLeavingSelf) return false;
    if (comp.faceDown) return false;
    if (comp.adventHostId && !act.fromAdventSource) return false;
    if (comp.isSoulState && !act.fromSoulState) return false;
    // Lv check: use pre-leave snapshot Lv if card is in standby.leaving; under-cards inherit host Lv!
    const effLv = isLeavingSelf
      ? (event.snapshot?.lv ?? 0)
      : (comp.adventHostId ? (computed.cards[comp.adventHostId]?.effectiveLv ?? 0) : comp.effectiveLv);
    const minLv = Number(ef.minLv ?? 0);
    if (!comp.isSoulState && minLv > 0 && effLv < minLv) return false;
  }

  // Provenance & condition checks
  if (cond.selfOnly && event.cardId !== cardInst.id && event.targetCardId !== cardInst.id) return false;
  if (cond.selfOnlyLeave && event.cardId !== cardInst.id) return false;
  if (cond.onlyIfOwnLifeReduced) {
    if (event.player !== comp.controller) return false;
    if (cond.byOpponentOnly !== false && event.byOwnEffect) return false;
  }
  if (cond.exhaustedBySelfEffect && !event.byOwnEffect) return false;
  if (cond.milledBy === "self_oracle" && event.cause !== "self_oracle") return false;
  if (cond.minCount && (state.players[comp.controller]?.count ?? 0) < cond.minCount) return false;

  if (!isUsageAvailable(state, cardInst, cat, ef, event)) return false;
  return true;
}

function emitEvent(state, catalog, event) {
  const ev = {
    eventId: event.eventId ?? nextEventId(state),
    ...event
  };
  state.v2.eventLog.push(ev);

  const computed = computeBoardState(state, catalog);
  const frame = ensureTriggerFrame(state);

  const noStackSeenInBatch = new Set();

  for (const [id, inst] of Object.entries(state.cards)) {
    const comp = computed.cards[id];
    if (!comp) continue;
    const cat = getCardCatalog(inst, catalog);
    const effects = cat?.effects || [];

    for (let i = 0; i < effects.length; i++) {
      const ef = effects[i];
      if (!matchesTriggerEffect(state, computed, inst, comp, cat, ef, ev)) continue;

      // Batch-level noStack dedup (e.g. two BSC50-001 on self_oracle mill -> only 1 triggers!)
      if (ef.limit?.noStack) {
        const key = `${comp.controller}::${cat?.name || inst.catalogNumber}::${ef.header || ef.id || i}`;
        if (noStackSeenInBatch.has(key)) continue;
        noStackSeenInBatch.add(key);
      }

      const item = {
        triggerId: `trig_${nextEventId(state)}`,
        cardId: id,
        owner: comp.controller,
        effectIndex: i,
        header: ef.header || ef.id || `effect_${i}`,
        optional: Boolean(ef.script?.optional),
        isBurst: Boolean(ef.burstSpec || (inst.zone === "burst" && inst.faceDown)),
        immediate: ef.timing === "immediate",
        event: ev
      };

      if (item.isBurst) frame.tier1Burst.push(item);
      else if (item.immediate) frame.tier2Immediate.push(item);
      else frame.tier3Normal.push(item);
    }
  }
}

function pickNextTriggerFromFrame(state, frame) {
  const active = state.activePlayer;
  const nonActive = active === "p1" ? "p2" : "p1";

  // Strict Priority Tiers: Tier 1 Burst -> Tier 2 Immediate -> Tier 3 Normal
  // Within each tier: Turn player first, then non-turn player.
  for (const tierName of ["tier1Burst", "tier2Immediate", "tier3Normal"]) {
    const list = frame[tierName];
    if (!list || list.length === 0) continue;

    for (const player of [active, nonActive]) {
      const playerItems = list.filter(item => item.owner === player);
      if (playerItems.length === 0) continue;
      return { tierName, player, items: playerItems };
    }
  }
  return null;
}

function drainCurrentTriggerFrame(state, catalog, opts = {}) {
  while (state.v2.triggerFrames.length > 0) {
    const frame = state.v2.triggerFrames[state.v2.triggerFrames.length - 1];
    const nextGroup = pickNextTriggerFromFrame(state, frame);
    if (!nextGroup) {
      state.v2.triggerFrames.pop();
      if (opts.stopAfterTopFrame) break;
      continue;
    }

    const { tierName, player, items } = nextGroup;

    // Tier 1 Burst optional declaration prompt (turn player first, then non-turn player)
    if (tierName === "tier1Burst" && opts.interactiveBurst) {
      const burstItem = items[0];
      state.v2.pendingPrompt = {
        promptId: `prompt_${state.v2.nextPromptId++}`,
        type: "DECLARE_BURST",
        player,
        visibility: "owner_only",
        optional: true,
        tier: tierName,
        triggerId: burstItem.triggerId,
        cardId: burstItem.cardId,
        header: burstItem.header,
        continuation: {
          mode: "DRAIN_TRIGGERS",
          stopAfterTopFrame: Boolean(opts.stopAfterTopFrame),
          interactiveOrder: Boolean(opts.interactiveOrder),
          interactivePrompts: Boolean(opts.interactivePrompts),
          interactiveBurst: Boolean(opts.interactiveBurst)
        }
      };
      return createActionOutcome({ status: "PENDING_PROMPT", prompt: state.v2.pendingPrompt });
    }

    // If interactive ordering is enabled and player has > 1 simultaneous triggers, ask via pendingPrompt
    if (opts.interactiveOrder && items.length > 1) {
      state.v2.pendingPrompt = {
        promptId: `prompt_${state.v2.nextPromptId++}`,
        type: "ORDER_TRIGGERS",
        player,
        visibility: "public",
        tier: tierName,
        candidates: items.map(it => ({
          triggerId: it.triggerId,
          cardId: it.cardId,
          header: it.header,
          optional: it.optional
        })),
        continuation: {
          mode: "DRAIN_TRIGGERS",
          stopAfterTopFrame: Boolean(opts.stopAfterTopFrame),
          interactiveOrder: Boolean(opts.interactiveOrder),
          interactivePrompts: Boolean(opts.interactivePrompts),
          interactiveBurst: Boolean(opts.interactiveBurst)
        }
      };
      return createActionOutcome({ status: "PENDING_PROMPT", prompt: state.v2.pendingPrompt });
    }

    const chosen = items[0];
    // Remove chosen item from its tier
    const idx = frame[tierName].findIndex(x => x.triggerId === chosen.triggerId);
    if (idx >= 0) frame[tierName].splice(idx, 1);

    const out = resolveTriggerItem(state, catalog, chosen, opts);
    if (out.status === "PENDING_PROMPT") return out;
  }
  return createActionOutcome({ status: "FULL" });
}

function resolveTriggerItem(state, catalog, item, opts = {}) {
  const inst = state.cards[item.cardId];
  if (!inst) return createActionOutcome({ status: "NONE" });
  const cat = getCardCatalog(inst, catalog);
  const ef = cat?.effects?.[item.effectIndex];
  if (!ef) return createActionOutcome({ status: "NONE" });

  // Re-check usage limit before firing
  if (!isUsageAvailable(state, inst, cat, ef, item.event)) {
    return createActionOutcome({ status: "NONE" });
  }

  // If Burst: check noBurst permission and reveal face-up
  const computed = computeBoardState(state, catalog);
  if (item.isBurst) {
    const perm = checkActionPermission(state, computed, { type: "ACTIVATE_BURST", player: item.owner });
    if (!perm.allowed) return createActionOutcome({ status: "CANCELLED" });
    inst.faceDown = false;
  }

  let usageCommit = null;
  if (ef.limit) {
    const scope = ef.limit.scope;
    const bucket = scope === "game" ? "game" : (scope === "phase" ? "phase" : "turn");
    usageCommit = { bucket, key: getUsageKey(scope, inst, cat, ef, item.event) };
  }

  const execCtx = {
    execId: `exec_${nextEventId(state)}`,
    owner: item.owner,
    sourceCardId: item.cardId,
    sourceType: computed.cards[item.cardId]?.type || "Spirit",
    colors: computed.cards[item.cardId]?.colors || [],
    isBurst: item.isBurst,
    cause: item.isBurst ? "burst" : "effect",
    usageCommit,
    event: item.event,
    vars: {},
    interactivePrompts: Boolean(opts.interactivePrompts)
  };

  state.v2.eventLog.push({
    eventId: nextEventId(state),
    type: "TRIGGER_RESOLVED",
    triggerId: item.triggerId,
    cardId: item.cardId,
    owner: item.owner,
    header: item.header,
    tier: item.isBurst ? "tier1Burst" : (item.immediate ? "tier2Immediate" : "tier3Normal")
  });

  const out = executeNode(state, catalog, ef.script, execCtx, pipelineHelpers);
  if (out.status === "PENDING_PROMPT") return out;

  // Commit usage ONLY if NOT cancelled!
  if (out.status !== "CANCELLED" && out.status !== "NONE") {
    commitUsage(state, usageCommit);
  }

  // Keep burstCardId synced if Burst card moved out of burst zone (e.g. summoned to field)
  if (item.isBurst && inst.zone !== "burst") {
    const pOwner = state.players[inst.owner];
    if (pOwner && pOwner.burstCardId === inst.id) pOwner.burstCardId = null;
  }

  // Expire event-scoped modifiers after trigger resolves
  state.v2.modifiers = state.v2.modifiers.filter(m => m.trailingExecId !== execCtx.execId);
  expireModifiers(state, "event_end", state.activePlayer);

  // Post-Effect SBA + Commit Standby after each resolved trigger
  runPostEffectSBA(state, catalog);
  commitStandby(state);

  return out;
}

// ===========================================================================
// Derived Barrier Helper
// ===========================================================================
function runDerivedBarrier(state, catalog, execCtx) {
  // 1. Run Post-Effect SBA & Commit Standby for pre-barrier segment
  runPostEffectSBA(state, catalog);
  commitStandby(state);

  // 2. Strip any TRAILING_MOD belonging to this execId so it NEVER leaks across the barrier!
  state.v2.modifiers = state.v2.modifiers.filter(m => m.trailingExecId !== execCtx.execId);

  // 3. Drain ONLY the top child TriggerFrame completely before proceeding!
  if (state.v2.triggerFrames.length > 0) {
    const out = drainCurrentTriggerFrame(state, catalog, {
      stopAfterTopFrame: true,
      interactiveOrder: Boolean(execCtx.interactiveOrder),
      interactivePrompts: Boolean(execCtx.interactivePrompts),
      interactiveBurst: Boolean(execCtx.interactiveBurst)
    });
    if (out.status === "PENDING_PROMPT") return out;
  }

  // 4. Push a fresh frame for post-barrier triggers
  pushChildTriggerFrame(state);

  return createActionOutcome({ status: "FULL" });
}

// ===========================================================================
// Life Reduction Helper (Stage 2 BeforeReplace + Provenance)
// ===========================================================================
function reduceLife(state, catalog, req) {
  const player = req.player;
  const p = state.players[player];
  if (!p) return { replaced: false, actual: 0 };

  const computed = computeBoardState(state, catalog);
  const pR = computed.players[player]?.restrictions;
  if (pR?.opponentLifeLocked && req.byOwner !== player) {
    return { replaced: false, actual: 0 };
  }

  const eventId = nextEventId(state);
  const rep = runBeforeReplace(state, catalog, "BEFORE_LIFE_REDUCE", {
    eventId,
    player,
    amount: req.amount,
    byOwner: req.byOwner,
    sourceCardId: req.sourceCardId || null
  });
  if (rep.replaced) {
    return { replaced: true, actual: 0 };
  }

  let actual = Math.min(p.life, Math.max(0, Number(req.amount ?? 1)));
  if (pR?.lifeCannotHitZeroByEffect && req.cause === "effect" && p.life - actual <= 0) {
    actual = Math.max(0, p.life - 1);
  }
  if (actual > 0) {
    p.life -= actual;
    p.reserve += actual;
    emitEvent(state, catalog, {
      eventId,
      type: "AFTER_LIFE_REDUCED",
      player,
      amount: actual,
      byOwner: req.byOwner,
      byOwnEffect: req.byOwner === player,
      cause: req.cause || "effect",
      sourceCardId: req.sourceCardId || null
    });
  }
  return { replaced: false, actual };
}

function invokeCardTrigger(state, catalog, cardId, triggerEvent, parentCtx) {
  const inst = state.cards[cardId];
  if (!inst) return createActionOutcome({ status: "NONE" });
  const cat = getCardCatalog(inst, catalog);
  const ef = (cat?.effects || []).find(e => e.kind === "TRIGGERED" && e.events?.includes(triggerEvent));
  if (!ef || !ef.script) return createActionOutcome({ status: "NONE" });
  return executeNode(state, catalog, ef.script, {
    ...parentCtx,
    execId: `inv_${nextEventId(state)}`
  }, pipelineHelpers);
}

function executeEffectCommand(state, command, catalog) {
  const inst = command.sourceCardId ? state.cards[command.sourceCardId] : null;
  const cat = inst ? getCardCatalog(inst, catalog) : null;
  const ef = command.effect || cat?.effects?.[command.effectIndex ?? 0];
  if (!ef || !ef.script) return createActionOutcome({ status: "NONE" });

  if (inst && !isUsageAvailable(state, inst, cat, ef, null)) {
    return createActionOutcome({ status: "CANCELLED" });
  }

  let usageCommit = null;
  if (inst && ef.limit) {
    const scope = ef.limit.scope;
    const bucket = scope === "game" ? "game" : (scope === "phase" ? "phase" : "turn");
    usageCommit = { bucket, key: getUsageKey(scope, inst, cat, ef, null) };
  }

  // Isolate triggers of an effect containing an inline DERIVED_BARRIER into a child TriggerFrame
  // so outer queued triggers are never prematurely drained by the inner barrier.
  const hasInlineBarrier = scriptHasDerivedBarrier(ef.script) && ef.script.type !== "DERIVED_BARRIER";
  if (hasInlineBarrier && state.v2.triggerFrames.length > 0) {
    pushChildTriggerFrame(state);
  }

  const computed = computeBoardState(state, catalog);
  const execCtx = {
    execId: `exec_${nextEventId(state)}`,
    owner: command.owner || inst?.controller || state.activePlayer,
    sourceCardId: command.sourceCardId || null,
    sourceType: command.sourceType || computed.cards[command.sourceCardId]?.type || "Spirit",
    colors: command.colors || computed.cards[command.sourceCardId]?.colors || [],
    colorless: Boolean(command.colorless),
    unpreventable: Boolean(command.unpreventable),
    cause: command.cause || "effect",
    usageCommit,
    donorPlan: command.donorPlan || null,
    selections: Array.isArray(command.selections) ? command.selections.slice() : [],
    interactiveOrder: Boolean(command.interactiveOrder),
    interactivePrompts: Boolean(command.interactivePrompts),
    interactiveBurst: Boolean(command.interactiveBurst),
    vars: {}
  };

  const out = executeNode(state, catalog, ef.script, execCtx, pipelineHelpers);
  if (out.status === "PENDING_PROMPT") return out;

  if (out.status !== "CANCELLED" && out.status !== "NONE") {
    commitUsage(state, usageCommit);
  }

  // Clean up any lingering event-scoped / trailing modifiers
  state.v2.modifiers = state.v2.modifiers.filter(m => m.trailingExecId !== execCtx.execId);
  expireModifiers(state, "event_end", state.activePlayer);

  // Stage 4: Post-Effect SBA (single pass after whole effect!)
  runPostEffectSBA(state, catalog);
  // Stage 5: Commit Standby
  if (!command.holdStandby) {
    commitStandby(state);
  }
  // Stage 6: Drain triggers unless caller wants to inspect queue
  if (!command.holdTriggers) {
    const drainOut = drainCurrentTriggerFrame(state, catalog, {
      interactiveOrder: Boolean(command.interactiveOrder),
      interactivePrompts: Boolean(command.interactivePrompts),
      interactiveBurst: Boolean(command.interactiveBurst)
    });
    if (drainOut.status === "PENDING_PROMPT") return drainOut;
  }
  return out;
}

function resumeAfterSeqChain(state, catalog, afterSeq, execCtx, initialOut) {
  let out = initialOut;
  if (!Array.isArray(afterSeq)) return out;

  for (let i = afterSeq.length - 1; i >= 0; i--) {
    const seqFrame = afterSeq[i];
    const remList = seqFrame.remainingNodes || [];
    const ctxToUse = execCtx || seqFrame.execCtx || { execId: `res_${nextEventId(state)}`, owner: state.activePlayer, vars: {} };
    for (let j = 0; j < remList.length; j++) {
      ctxToUse.lastOutcome = out;
      out = executeNode(state, catalog, remList[j], ctxToUse, pipelineHelpers);
      if (out.status === "PENDING_PROMPT") {
        // Carry over remaining nodes from this frame + outer frames onto the new prompt
        const p = state.v2.pendingPrompt;
        if (p) {
          p.continuation = p.continuation || {};
          const existing = Array.isArray(p.continuation.afterSeq) ? p.continuation.afterSeq : [];
          const outerCarry = afterSeq.slice(0, i);
          const curRest = remList.slice(j + 1);
          const rebuilt = [...outerCarry];
          if (curRest.length > 0) rebuilt.push({ remainingNodes: curRest, execCtx: ctxToUse });
          p.continuation.afterSeq = [...rebuilt, ...existing];
        }
        return out;
      }
    }
  }
  return out;
}

const pipelineHelpers = {
  nextEventId,
  requestCardLeaveField,
  emitEvent,
  pushChildTriggerFrame,
  runDerivedBarrier,
  reduceLife,
  invokeCardTrigger,
  runPostEffectSBA,
  commitStandby,
  drainCurrentTriggerFrame,
  expireModifiers,
  executeEffectCommand
};

// ===========================================================================
// Cross-Turn / Phase Modifier Expiration
// ===========================================================================
function expireModifiers(state, transition, endedPlayer) {
  state.v2.modifiers = state.v2.modifiers.filter(mod => {
    const lt = normalizeLifetime(mod.lifetime || "turn");
    if (lt === "permanent") return true;
    if (lt === "event") return transition !== "event_end" && transition !== "turn_end";
    if (lt === "battle") return transition !== "battle_end" && transition !== "turn_end";
    if (lt === "turn") return transition !== "turn_end";
    if (lt === "opp_turn_end") {
      // Expires at the end of the opponent's turn (i.e. endedPlayer !== mod.createdBy)
      return !(transition === "turn_end" && endedPlayer !== mod.createdBy);
    }
    if (lt === "opp_main_end") {
      return !(transition === "main_end" && endedPlayer !== mod.createdBy);
    }
    if (lt === "own_next_start") {
      return !(transition === "turn_start" && state.activePlayer === mod.createdBy && state.turn > mod.createdTurn);
    }
    if (lt === "own_next_end") {
      return !(transition === "turn_end" && endedPlayer === mod.createdBy && state.turn > mod.createdTurn);
    }
    return true;
  });
}

// ===========================================================================
// Public EngineV2 Facade
// ===========================================================================
export const EngineV2 = {
  computeBoardState,
  runPostEffectSBA,
  commitStandby,

  dispatch(state, command, catalog) {
    if (!command || typeof command !== "object") {
      throw new Error("EngineV2.dispatch: command object required");
    }

    switch (command.type) {
      case "EXECUTE_EFFECT":
        return executeEffectCommand(state, command, catalog);

      case "RESOLVE_PROMPT": {
        const prompt = state.v2.pendingPrompt;
        if (!prompt) return createActionOutcome({ status: "NONE" });
        if (command.promptId && command.promptId !== prompt.promptId) {
          throw new Error(`Prompt mismatch: expected ${prompt.promptId}, got ${command.promptId}`);
        }
        state.v2.pendingPrompt = null;
        const cont = prompt.continuation || {};

        // Handle Tier 1 Burst optional declaration prompt (DECLARE_BURST)
        if (prompt.type === "DECLARE_BURST") {
          const frame = state.v2.triggerFrames[state.v2.triggerFrames.length - 1];
          if (frame) {
            const list = frame[prompt.tier || "tier1Burst"];
            const idx = list.findIndex(x => x.triggerId === prompt.triggerId);
            if (idx >= 0) {
              const [chosen] = list.splice(idx, 1);
              if (command.activate || command.declare) {
                const res = resolveTriggerItem(state, catalog, chosen, {
                  interactivePrompts: Boolean(cont.interactivePrompts)
                });
                if (res.status === "PENDING_PROMPT") {
                  if (state.v2.pendingPrompt && cont.afterSeq) {
                    state.v2.pendingPrompt.continuation = state.v2.pendingPrompt.continuation || {};
                    state.v2.pendingPrompt.continuation.afterSeq = [
                      ...(cont.afterSeq || []),
                      ...(state.v2.pendingPrompt.continuation.afterSeq || [])
                    ];
                  }
                  return res;
                }
              }
              // If activate is false: Burst remains face-down in burst zone!
            }
          }
          const drainOut = drainCurrentTriggerFrame(state, catalog, {
            stopAfterTopFrame: Boolean(cont.stopAfterTopFrame),
            interactiveOrder: Boolean(cont.interactiveOrder),
            interactivePrompts: Boolean(cont.interactivePrompts),
            interactiveBurst: Boolean(cont.interactiveBurst)
          });
          if (drainOut.status === "PENDING_PROMPT") {
            if (state.v2.pendingPrompt && cont.afterSeq) {
              state.v2.pendingPrompt.continuation = state.v2.pendingPrompt.continuation || {};
              state.v2.pendingPrompt.continuation.afterSeq = [
                ...(cont.afterSeq || []),
                ...(state.v2.pendingPrompt.continuation.afterSeq || [])
              ];
            }
            if (state.v2.pendingPrompt && cont.resumeBattleStep) {
              state.v2.pendingPrompt.continuation = state.v2.pendingPrompt.continuation || {};
              state.v2.pendingPrompt.continuation.resumeBattleStep = cont.resumeBattleStep;
            }
            return drainOut;
          }
          if (Array.isArray(cont.afterSeq) && cont.afterSeq.length > 0) {
            const afterOut = resumeAfterSeqChain(state, catalog, cont.afterSeq, null, drainOut);
            if (afterOut.status === "PENDING_PROMPT") return afterOut;
            runPostEffectSBA(state, catalog);
            commitStandby(state);
            const postDrain = drainCurrentTriggerFrame(state, catalog);
            if (postDrain.status === "PENDING_PROMPT") return postDrain;
          }
          const battleRes = resumeBattleContinuation(state, catalog, pipelineHelpers, cont);
          if (battleRes) return battleRes;
          return drainOut;
        }

        // Handle trigger-order prompt
        if (prompt.type === "ORDER_TRIGGERS") {
          const frame = state.v2.triggerFrames[state.v2.triggerFrames.length - 1];
          if (frame && command.triggerId) {
            const list = frame[prompt.tier];
            const idx = list.findIndex(x => x.triggerId === command.triggerId);
            if (idx >= 0) {
              const [chosen] = list.splice(idx, 1);
              if (command.skip && chosen.optional) {
                // Skip ONLY this single optional item; NEVER clear mandatory/opponent/outer frames!
              } else {
                const res = resolveTriggerItem(state, catalog, chosen, {
                  interactivePrompts: Boolean(cont.interactivePrompts)
                });
                if (res.status === "PENDING_PROMPT") {
                  if (state.v2.pendingPrompt && cont.afterSeq) {
                    state.v2.pendingPrompt.continuation = state.v2.pendingPrompt.continuation || {};
                    state.v2.pendingPrompt.continuation.afterSeq = [
                      ...(cont.afterSeq || []),
                      ...(state.v2.pendingPrompt.continuation.afterSeq || [])
                    ];
                  }
                  return res;
                }
              }
            }
          }
          const drainOut = drainCurrentTriggerFrame(state, catalog, {
            stopAfterTopFrame: Boolean(cont.stopAfterTopFrame),
            interactiveOrder: Boolean(cont.interactiveOrder),
            interactivePrompts: Boolean(cont.interactivePrompts),
            interactiveBurst: Boolean(cont.interactiveBurst)
          });
          if (drainOut.status === "PENDING_PROMPT") {
            if (state.v2.pendingPrompt && cont.afterSeq) {
              state.v2.pendingPrompt.continuation = state.v2.pendingPrompt.continuation || {};
              state.v2.pendingPrompt.continuation.afterSeq = [
                ...(cont.afterSeq || []),
                ...(state.v2.pendingPrompt.continuation.afterSeq || [])
              ];
            }
            if (state.v2.pendingPrompt && cont.resumeBattleStep) {
              state.v2.pendingPrompt.continuation = state.v2.pendingPrompt.continuation || {};
              state.v2.pendingPrompt.continuation.resumeBattleStep = cont.resumeBattleStep;
            }
            return drainOut;
          }
          // Resume post-barrier afterSeq if this ORDER_TRIGGERS was inside a DERIVED_BARRIER!
          if (Array.isArray(cont.afterSeq) && cont.afterSeq.length > 0) {
            const afterOut = resumeAfterSeqChain(state, catalog, cont.afterSeq, null, drainOut);
            if (afterOut.status === "PENDING_PROMPT") return afterOut;
            runPostEffectSBA(state, catalog);
            commitStandby(state);
            const postDrain = drainCurrentTriggerFrame(state, catalog);
            if (postDrain.status === "PENDING_PROMPT") return postDrain;
          }
          const battleRes = resumeBattleContinuation(state, catalog, pipelineHelpers, cont);
          if (battleRes) return battleRes;
          return drainOut;
        }

        // Handle node-level prompt (SELECT_CARDS / CHOOSE_OPTION)
        const execCtx = cont.execCtx || { execId: `res_${nextEventId(state)}`, owner: prompt.player, vars: {} };
        execCtx.resumeAnswer = {
          type: prompt.type,
          cancelled: Boolean(command.cancelled),
          cardIds: command.cardIds || [],
          slotIndices: command.slotIndices || [],
          optionIndex: command.optionIndex
        };

        let out = executeNode(state, catalog, cont.resumeNode, execCtx, pipelineHelpers);
        if (out.status === "PENDING_PROMPT") return out;

        // Resume PAY_THEN if waiting on cost
        if (cont.payThen) {
          const paid = cont.payThen.allowPartial
            ? (out.status === "FULL" || out.status === "PARTIAL")
            : out.status === "FULL";
          if (paid) {
            execCtx.lastOutcome = out;
            out = executeNode(state, catalog, cont.payThen.thenNode, execCtx, pipelineHelpers);
            if (out.status === "PENDING_PROMPT") return out;
          }
        }

        // Resume remaining SEQ / DERIVED_BARRIER nodes
        out = resumeAfterSeqChain(state, catalog, cont.afterSeq, execCtx, out);
        if (out.status === "PENDING_PROMPT") return out;

        // Commit usage ONLY if NOT cancelled!
        if (out.status !== "CANCELLED" && out.status !== "NONE") {
          commitUsage(state, execCtx.usageCommit);
        }

        state.v2.modifiers = state.v2.modifiers.filter(m => m.trailingExecId !== execCtx.execId);
        expireModifiers(state, "event_end", state.activePlayer);

        runPostEffectSBA(state, catalog);
        commitStandby(state);
        const drainOut = drainCurrentTriggerFrame(state, catalog);
        if (drainOut.status === "PENDING_PROMPT") return drainOut;

        const battleRes = resumeBattleContinuation(state, catalog, pipelineHelpers, cont);
        if (battleRes && battleRes.status === "PENDING_PROMPT") return battleRes;

        return out;
      }

      case "SKIP_OPTIONAL_TRIGGER": {
        const frame = state.v2.triggerFrames[state.v2.triggerFrames.length - 1];
        if (!frame) return createActionOutcome({ status: "NONE" });
        for (const tierName of ["tier1Burst", "tier2Immediate", "tier3Normal"]) {
          const idx = frame[tierName].findIndex(x => x.triggerId === command.triggerId);
          if (idx >= 0) {
            const item = frame[tierName][idx];
            if (!item.optional && tierName !== "tier1Burst") {
              // Strictly forbid skipping mandatory triggers (Burst declaration is always optional in BS)!
              return createActionOutcome({ status: "CANCELLED" });
            }
            frame[tierName].splice(idx, 1);
            return createActionOutcome({ status: "FULL", actualCount: 1 });
          }
        }
        return createActionOutcome({ status: "NONE" });
      }

      case "MOVE_CARD_LEAVE": {
        const res = requestCardLeaveField(state, catalog, command);
        if (!command.holdStandby) {
          runPostEffectSBA(state, catalog);
          commitStandby(state);
        }
        if (!command.holdTriggers) {
          const drainOut = drainCurrentTriggerFrame(state, catalog, {
            interactiveOrder: Boolean(command.interactiveOrder),
            interactiveBurst: Boolean(command.interactiveBurst)
          });
          if (drainOut.status === "PENDING_PROMPT") return drainOut;
        }
        return createActionOutcome({
          status: res.replaced ? "REPLACED" : (res.enteredStandby ? "FULL" : "NONE"),
          requestedCount: 1,
          actualCount: res.enteredStandby ? 1 : 0,
          affectedIds: res.enteredStandby ? [command.cardId] : [],
          replacedIds: res.replaced ? [command.cardId] : []
        });
      }

      case "REDUCE_LIFE": {
        const res = reduceLife(state, catalog, command);
        if (!command.holdTriggers) {
          const drainOut = drainCurrentTriggerFrame(state, catalog, {
            interactiveOrder: Boolean(command.interactiveOrder),
            interactiveBurst: Boolean(command.interactiveBurst)
          });
          if (drainOut.status === "PENDING_PROMPT") return drainOut;
        }
        return createActionOutcome({
          status: res.replaced ? "REPLACED" : (res.actual > 0 ? "FULL" : "NONE"),
          requestedCount: command.amount ?? 1,
          actualCount: res.actual
        });
      }

      case "EMIT_EVENT": {
        emitEvent(state, catalog, command.event);
        if (!command.holdTriggers) {
          const drainOut = drainCurrentTriggerFrame(state, catalog, {
            interactiveOrder: Boolean(command.interactiveOrder),
            interactiveBurst: Boolean(command.interactiveBurst)
          });
          if (drainOut.status === "PENDING_PROMPT") return drainOut;
        }
        return createActionOutcome({ status: "FULL" });
      }

      case "FLUSH_TRIGGERS": {
        return drainCurrentTriggerFrame(state, catalog, {
          interactiveOrder: Boolean(command.interactiveOrder),
          interactiveBurst: Boolean(command.interactiveBurst)
        });
      }

      case "END_BATTLE": {
        state.v2.activeBattle = null;
        expireModifiers(state, "battle_end", state.activePlayer);
        return createActionOutcome({ status: "FULL" });
      }

      case "ADVANCE_PHASE": {
        const prevPhase = state.phase;
        const active = state.activePlayer;
        if (prevPhase === "attack" && command.nextPhase === "end") {
          const computed = computeBoardState(state, catalog);
          const perm = checkActionPermission(state, computed, { type: "END_ATTACK_STEP", player: active });
          if (!perm.allowed) return createActionOutcome({ status: "CANCELLED" });
        }
        state.v2.usage.phase = {};
        if (prevPhase === "main") {
          expireModifiers(state, "main_end", active);
        }
        state.phase = command.nextPhase || "end";
        return createActionOutcome({ status: "FULL" });
      }

      case "END_TURN": {
        const endedPlayer = state.activePlayer;
        if (!command.force) {
          const computed = computeBoardState(state, catalog);
          const perm = checkActionPermission(state, computed, { type: "END_TURN", player: endedPlayer });
          if (!perm.allowed) return createActionOutcome({ status: "CANCELLED" });
        }
        state.v2.activeBattle = null;
        expireModifiers(state, "turn_end", endedPlayer);
        state.v2.usage.turn = {};
        state.v2.usage.phase = {};
        state.v2.tenseiUsedTurn = {};
        state.v2.replacedEventIds = [];
        state.turn += 1;
        state.activePlayer = endedPlayer === "p1" ? "p2" : "p1";
        state.phase = "start";
        expireModifiers(state, "turn_start", endedPlayer);
        return createActionOutcome({ status: "FULL" });
      }

      default: {
        const phase2Res = dispatchPhase2Command(state, command, catalog, pipelineHelpers);
        if (phase2Res !== null) return phase2Res;
        throw new Error(`EngineV2.dispatch: unknown command type "${command.type}"`);
      }
    }
  }
};
