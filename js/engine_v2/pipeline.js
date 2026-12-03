/**
 * Battle Spirits Engine v2 — Atomic Transaction Pipeline, Standby State,
 * Post-Effect SBA, Scoped TriggerFrames, Derived Barrier, and Priority Scheduler.
 *
 * Pure Headless JS: zero DOM, zero setTimeout, 100% JSON-serializable state.
 */

import {
  createActionOutcome,
  isSpiritLikeType,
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
function hasNamedCardOnBoard(computed, controller, nameNeedle) {
  if (!nameNeedle) return true;
  const needle = String(nameNeedle).normalize("NFKC").toLowerCase();
  for (const c of Object.values(computed.cards || {})) {
    if (c.controller !== controller || c.isStandbyLeaving || c.faceDown) continue;
    if (c.zone !== "field" && c.zone !== "god") continue;
    const names = [c.name, ...(c.aliasNames || [])].map(s => String(s || "").normalize("NFKC").toLowerCase());
    if (names.some(n => n.includes(needle))) return true;
  }
  return false;
}

function consumePreventLifeLossModifiers(state) {
  let preventAll = false;
  state.v2.modifiers = (state.v2.modifiers || []).filter(m => {
    if (m.lifetime === "event" && m.modifier?.preventLifeLoss) {
      preventAll = true;
      return false;
    }
    return true;
  });
  return preventAll;
}

function runBeforeReplace(state, catalog, replaceEvent, payload, opts = {}) {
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

  const declinedSet = new Set(opts.declinedCardIds || []);
  const confirmedSet = new Set(opts.confirmedCardIds || []);

  // Gather eligible REPLACEMENT effects
  const candidates = [];
  for (const [id, inst] of Object.entries(state.cards)) {
    if (declinedSet.has(id)) continue;
    const comp = computed.cards[id];
    if (!comp || comp.isStandbyLeaving || comp.faceDown) continue;

    const isFieldOrGod = comp.zone === "field" || comp.zone === "god";
    const cat = getCardCatalog(inst, catalog);
    for (const ef of (cat?.effects || [])) {
      if (ef.kind !== "REPLACEMENT") continue;
      if (ef.replaceEvent !== replaceEvent) continue;

      const act = ef.activation || {};
      const allowLifeZone = replaceEvent === "BEFORE_LIFE_REDUCE" && (
        (comp.zone === "hand" && (act.fromHand || act.handUsable || /手牌/.test(ef.header || ""))) ||
        (comp.zone === "mirage" && act.isMirage) ||
        (comp.zone === "trash" && (act.fromTrash || act.inTrash))
      );
      if (!isFieldOrGod && !allowLifeZone) continue;
      if (isFieldOrGod && comp.isSoulState && !act.fromSoulState) continue;

      const minLv = Number(ef.minLv ?? 0);
      if (isFieldOrGod && !comp.isSoulState && minLv > 0 && comp.effectiveLv < minLv) continue;
      if (ef.phaseOwner === "self" && state.activePlayer !== comp.controller) continue;
      if (ef.phaseOwner === "opponent" && state.activePlayer === comp.controller) continue;
      if (ef.conditions?.condition?.hasCardName && !hasNamedCardOnBoard(computed, comp.controller, ef.conditions.condition.hasCardName)) {
        continue;
      }

      if (!isUsageAvailable(state, inst, cat, ef, payload)) continue;

      // Filter selfOnlyLeave
      if (ef.conditions?.selfOnlyLeave && id !== payload.cardId) continue;
      // Filter soulStateMode (Contract Spirit/Nexus staying on field as Soul State)
      if (ef.conditions?.soulStateMode) {
        if (id !== payload.cardId) continue;
        if (inst.isSoulState) continue; // already soul state
        if (payload.cause === "cost" || payload.destZone === "removed") continue;
      }
      if (replaceEvent === "BEFORE_LIFE_REDUCE" && ef.conditions?.onlyIfOwnLifeReduced) {
        if (payload.player !== comp.controller) continue;
      }

      candidates.push({ cardId: id, inst, comp, cat, ef });
    }
  }

  // Built-in BS rule: ContractSpirit / ContractNexus leaving field/god can stay as Soul State
  if (
    replaceEvent === "BEFORE_CARD_LEAVE_FIELD" &&
    targetComp &&
    (targetComp.type === "ContractSpirit" || targetComp.type === "ContractNexus") &&
    !targetComp.isSoulState &&
    !targetComp.faceDown &&
    !declinedSet.has(payload.cardId) &&
    payload.cause !== "cost" &&
    payload.destZone !== "removed" &&
    !candidates.some(c => c.cardId === payload.cardId && c.ef?.conditions?.soulStateMode)
  ) {
    const tInst = state.cards[payload.cardId];
    if (tInst) {
      candidates.push({
        cardId: payload.cardId,
        inst: tInst,
        comp: targetComp,
        cat: getCardCatalog(tInst, catalog),
        ef: {
          id: "__builtin_contract_soul_state__",
          kind: "REPLACEMENT",
          replaceEvent: "BEFORE_CARD_LEAVE_FIELD",
          header: "👻 契約牌魂狀態置換",
          conditions: { soulStateMode: true }
        }
      });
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
    const ef = chosen.ef;
    if (ef.conditions?.soulStateMode) {
      if (opts.interactiveConfirm && !opts.confirmedSoulState) {
        state.v2.pendingPrompt = {
          promptId: `prompt_${state.v2.nextPromptId++}`,
          type: "CONFIRM_EFFECT",
          subType: "SOUL_STATE",
          player: chosen.comp.controller,
          visibility: "public",
          optional: true,
          mandatory: false,
          cardId: chosen.cardId,
          cardName: chosen.comp.name || chosen.inst.catalogNumber,
          header: ef.header || "👻 契約牌魂狀態置換",
          text: `「${chosen.comp.name || chosen.inst.catalogNumber}」即將離開場上，是否以「魂狀態」留在場上？`,
          continuation: {
            mode: "SOUL_STATE_CONFIRM",
            leaveReq: {
              ...payload,
              declinedCardIds: Array.from(declinedSet),
              interactiveConfirm: Boolean(opts.interactiveConfirm),
              interactivePrompts: Boolean(opts.interactivePrompts),
              interactiveOrder: Boolean(opts.interactiveOrder),
              interactiveBurst: Boolean(opts.interactiveBurst)
            },
            interactiveConfirm: Boolean(opts.interactiveConfirm),
            interactivePrompts: Boolean(opts.interactivePrompts),
            interactiveOrder: Boolean(opts.interactiveOrder),
            interactiveBurst: Boolean(opts.interactiveBurst)
          }
        };
        return { replaced: false, pendingPrompt: true };
      }

      // Lock eventId BEFORE applying soul state
      state.v2.replacedEventIds.push(eventId);
      const inst = state.cards[chosen.cardId];
      const owner = state.players[inst.owner];
      const wasGodZone = inst.zone === "god";
      if (inst.cores > 0) {
        if (!wasGodZone && owner) {
          if (payload.coresToTrash) owner.trashCores += inst.cores;
          else owner.reserve += inst.cores;
        }
        inst.cores = 0;
      }
      if (inst.hasSoulCore && owner) {
        inst.hasSoulCore = false;
        owner.soulCoreZone = payload.coresToTrash ? "trash" : "reserve";
      }
      if (wasGodZone) inst.zone = "field";
      inst.isSoulState = true;
      inst.exhausted = false;
      inst.heavyExhausted = false;
      return { replaced: true, byCardId: chosen.cardId, mode: "soul_state" };
    }

    if (
      replaceEvent === "BEFORE_LIFE_REDUCE" &&
      (opts.interactivePrompts || opts.interactiveConfirm) &&
      !confirmedSet.has(chosen.cardId) &&
      (ef.script?.optional || ef.activation?.requireConfirm || opts.interactiveConfirm)
    ) {
      const isHiddenHand = chosen.comp.zone === "hand";
      state.v2.pendingPrompt = {
        promptId: `prompt_${state.v2.nextPromptId++}`,
        type: "CONFIRM_EFFECT",
        subType: "BEFORE_LIFE_REDUCE",
        player: chosen.comp.controller,
        visibility: isHiddenHand ? "owner_only" : "public",
        optional: Boolean(ef.script?.optional ?? true),
        mandatory: false,
        cardId: chosen.cardId,
        cardName: chosen.comp.name || chosen.inst.catalogNumber,
        header: ef.header || "🛡️ 生命值減少前替換效果",
        text: ef.text || ef.script?.text || `是否發動「${chosen.comp.name || chosen.inst.catalogNumber}」替換生命值減少？`,
        continuation: {
          mode: "BEFORE_LIFE_REDUCE_CONFIRM",
          candidateCardId: chosen.cardId,
          lifeReq: opts.lifeReq || payload,
          declinedCardIds: Array.from(declinedSet),
          confirmedCardIds: Array.from(confirmedSet),
          interactivePrompts: Boolean(opts.interactivePrompts),
          interactiveConfirm: Boolean(opts.interactiveConfirm),
          interactiveOrder: Boolean(opts.interactiveOrder),
          interactiveBurst: Boolean(opts.interactiveBurst)
        }
      };
      return { replaced: false, pendingPrompt: true };
    }

    // Lock eventId BEFORE executing replacement body so nested effects cannot re-replace the same eventId
    state.v2.replacedEventIds.push(eventId);

    let delta = 0;
    let preventAll = false;
    if (ef.script) {
      const execCtx = {
        execId: `rep_${eventId}`,
        owner: chosen.comp.controller,
        sourceCardId: chosen.cardId,
        sourceType: chosen.comp.type,
        colors: chosen.comp.colors,
        cause: "replacement",
        event: payload,
        interactivePrompts: Boolean(opts.interactivePrompts),
        interactiveConfirm: Boolean(opts.interactiveConfirm),
        interactiveOrder: Boolean(opts.interactiveOrder),
        interactiveBurst: Boolean(opts.interactiveBurst),
        vars: {}
      };
      const out = executeNode(state, catalog, ef.script, execCtx, pipelineHelpers);
      if (out.status === "PENDING_PROMPT") {
        if (state.v2.pendingPrompt) {
          state.v2.pendingPrompt.continuation = state.v2.pendingPrompt.continuation || {};
          if (replaceEvent === "BEFORE_LIFE_REDUCE") {
            state.v2.pendingPrompt.continuation.finalizeLifeReplace = {
              eventId,
              chosenCardId: chosen.cardId,
              effectIndex: (chosen.cat?.effects || []).indexOf(ef),
              lifeReq: opts.lifeReq || payload,
              declinedCardIds: Array.from(declinedSet),
              confirmedCardIds: Array.from(confirmedSet)
            };
          } else {
            state.v2.pendingPrompt.continuation.finalizeLeaveReplace = {
              eventId,
              chosenCardId: chosen.cardId,
              effectIndex: (chosen.cat?.effects || []).indexOf(ef),
              leaveReq: payload,
              declinedCardIds: Array.from(declinedSet)
            };
          }
        }
        return { replaced: false, pendingPrompt: true };
      }
      if (out.status === "CANCELLED" || out.status === "NONE") {
        // Replacement failed/cancelled -> unmark and try next eligible candidate
        state.v2.replacedEventIds = state.v2.replacedEventIds.filter(eid => eid !== eventId);
        continue;
      }
      delta = Number(execCtx.lifeReduceDelta || 0);
      preventAll = consumePreventLifeLossModifiers(state);
    }

    // Record usage if limited
    if (ef.limit) {
      const scope = ef.limit.scope;
      const bucket = scope === "game" ? "game" : (scope === "phase" ? "phase" : "turn");
      commitUsage(state, { bucket, key: getUsageKey(scope, chosen.inst, chosen.cat, ef, payload) });
    }

    return { replaced: true, preventAll, delta, byCardId: chosen.cardId, mode: "effect" };
  }

  return { replaced: false };
}

// ===========================================================================
// Stage 2b: BeforeMagicInterrupt (INTERRUPT / BEFORE_MAGIC_RESOLVE)
// ===========================================================================
function runBeforeMagicInterrupt(state, catalog, payload) {
  const computed = computeBoardState(state, catalog);
  const candidates = [];
  for (const [id, inst] of Object.entries(state.cards)) {
    const comp = computed.cards[id];
    if (!comp || comp.isStandbyLeaving || comp.faceDown) continue;
    if (comp.controller === payload.player) continue; // opponent interrupts caster's Magic
    const inFieldOrGod = comp.zone === "field" || comp.zone === "god";
    const cat = getCardCatalog(inst, catalog);
    for (const ef of (cat?.effects || [])) {
      if (ef.kind !== "INTERRUPT") continue;
      if (ef.replaceEvent !== "BEFORE_MAGIC_RESOLVE" && !(ef.events || []).includes("BEFORE_MAGIC_RESOLVE")) continue;
      const act = ef.activation || {};
      if (act.fromHand && comp.zone !== "hand") continue;
      if (!act.fromHand && !inFieldOrGod) continue;
      if (comp.isSoulState && !act.fromSoulState) continue;
      const minLv = Number(ef.minLv ?? 0);
      if (inFieldOrGod && !comp.isSoulState && minLv > 0 && comp.effectiveLv < minLv) continue;
      if (!isUsageAvailable(state, inst, cat, ef, payload)) continue;
      candidates.push({ cardId: id, inst, comp, cat, ef });
    }
  }
  for (const chosen of candidates) {
    const ef = chosen.ef;
    let cancelled = Boolean(ef.modifier?.cancelMagic);
    if (ef.script) {
      const execCtx = {
        execId: `int_${nextEventId(state)}`,
        owner: chosen.comp.controller,
        sourceCardId: chosen.cardId,
        sourceType: chosen.comp.type,
        colors: chosen.comp.colors,
        cause: "interrupt",
        event: payload,
        vars: {}
      };
      const out = executeNode(state, catalog, ef.script, execCtx, pipelineHelpers);
      if (out.status === "FULL" || out.status === "PARTIAL") cancelled = true;
    }
    if (cancelled) {
      if (ef.limit) {
        const scope = ef.limit.scope;
        const bucket = scope === "game" ? "game" : (scope === "phase" ? "phase" : "turn");
        commitUsage(state, { bucket, key: getUsageKey(scope, chosen.inst, chosen.cat, ef, payload) });
      }
      return { cancelled: true, byCardId: chosen.cardId };
    }
  }
  return { cancelled: false };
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
    sourceCardId: req.sourceCardId || null,
    coresToTrash: Boolean(req.coresToTrash)
  }, {
    declinedCardIds: req.declinedCardIds || [],
    confirmedSoulState: Boolean(req.confirmedSoulState),
    interactiveConfirm: Boolean(req.interactiveConfirm),
    interactivePrompts: Boolean(req.interactivePrompts),
    interactiveOrder: Boolean(req.interactiveOrder),
    interactiveBurst: Boolean(req.interactiveBurst)
  });

  if (rep.pendingPrompt) {
    return { replaced: false, enteredStandby: false, pendingPrompt: true, eventId };
  }

  if (rep.replaced) {
    // Card stayed on field -> do NOT enter standby, do NOT emit destroy/leave trigger!
    return { replaced: true, enteredStandby: false, eventId };
  }

  // Check Contract underCardIds (煌臨元) for optional Soul State stay when host is leaving
  if (
    req.interactiveConfirm &&
    req.destZone !== "removed" &&
    Array.isArray(inst.underCardIds) &&
    inst.underCardIds.length > 0
  ) {
    const declinedSet = new Set(req.declinedCardIds || []);
    for (const uid of inst.underCardIds) {
      if (declinedSet.has(uid)) continue;
      const uInst = state.cards[uid];
      const uComp = computed.cards[uid];
      if (!uInst || !uComp || uInst.faceDown) continue;
      if (uComp.type !== "ContractSpirit" && uComp.type !== "ContractNexus") continue;
      state.v2.pendingPrompt = {
        promptId: `prompt_${state.v2.nextPromptId++}`,
        type: "CONFIRM_EFFECT",
        subType: "SOUL_STATE",
        player: uInst.owner || inst.controller,
        visibility: "public",
        optional: true,
        mandatory: false,
        cardId: uid,
        cardName: uComp.name || uInst.catalogNumber,
        header: "👻 契約牌魂狀態置換（煌臨元）",
        text: `【煌臨元】「${uComp.name || uInst.catalogNumber}」即將隨主體離開場上，是否以「魂狀態」留在場上？`,
        continuation: {
          mode: "SOUL_STATE_UNDER_CONFIRM",
          underCardId: uid,
          hostCardId: inst.id,
          leaveReq: {
            ...req,
            eventId,
            declinedCardIds: Array.from(declinedSet)
          },
          interactiveConfirm: Boolean(req.interactiveConfirm),
          interactivePrompts: Boolean(req.interactivePrompts),
          interactiveOrder: Boolean(req.interactiveOrder),
          interactiveBurst: Boolean(req.interactiveBurst)
        }
      };
      return { replaced: false, enteredStandby: false, pendingPrompt: true, eventId };
    }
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
    coresToTrash: Boolean(req.coresToTrash),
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
    owner: inst.controller,
    fromZone: inst.zone,
    destZone: req.destZone || "trash",
    reason: req.reason || "destroy",
    cause: req.cause || "effect",
    byOwner: req.byOwner || inst.owner,
    byOwnEffect,
    sourceCardId: req.sourceCardId || null,
    snapshot
  });

  if (req.destZone === "deck" || req.destZone === "deck_bottom") {
    emitEvent(state, catalog, {
      eventId,
      type: "AFTER_CARD_RETURNED_TO_DECK",
      cardId: req.cardId,
      targetCardId: req.cardId,
      owner: inst.controller,
      fromZone: inst.zone,
      destZone: req.destZone,
      byOwner: req.byOwner || inst.owner,
      byOwnEffect,
      sourceCardId: req.sourceCardId || null,
      returnedCount: 1,
      snapshot
    });
  }

  if (!byOwnEffect) {
    emitEvent(state, catalog, {
      eventId,
      type: "AFTER_CARD_LEFT_FIELD_BY_OPP",
      cardId: req.cardId,
      targetCardId: req.cardId,
      owner: inst.controller,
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

  if (req.reason === "destroy" || req.reason === "annihilate") {
    emitEvent(state, catalog, {
      eventId,
      type: "AFTER_ALLY_DESTROYED",
      cardId: req.cardId,
      targetCardId: req.cardId,
      owner: inst.controller,
      byOwner: req.byOwner || inst.owner,
      byOwnEffect,
      sourceCardId: req.sourceCardId || null,
      snapshot
    });
    emitEvent(state, catalog, {
      eventId,
      type: "AFTER_ENEMY_DESTROYED",
      cardId: req.cardId,
      targetCardId: req.cardId,
      owner: inst.controller,
      byOwner: req.byOwner || inst.owner,
      byOwnEffect,
      destroyedBP: snapshot?.bp || 0,
      sourceCardId: req.sourceCardId || null,
      snapshot
    });
    if (isNexusLikeType(snapshot?.type)) {
      emitEvent(state, catalog, {
        eventId,
        type: "AFTER_OWN_NEXUS_DESTROYED",
        cardId: req.cardId,
        targetCardId: req.cardId,
        owner: inst.controller,
        byOwner: req.byOwner || inst.owner,
        byOwnEffect,
        sourceCardId: req.sourceCardId || null,
        snapshot
      });
    }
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

      // 2. 0 BP destruction (covers both continuous aura -BP and temporary modifier -BP; skip uncataloged 0-BP cards)
      if ((comp.baseBp > 0 || comp.braveBpBonus > 0) && comp.effectiveBp <= 0 && (comp.type === "Spirit" || comp.type === "ContractSpirit" || comp.type === "Ultimate")) {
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

    // Move cores off leaving card to owner's reserve (or trash on annihilation / bpClashCoresToTrash)
    const owner = state.players[inst.owner];
    const sendToTrash = entry.reason === "annihilate" || Boolean(entry.coresToTrash);
    if (inst.cores > 0 && owner) {
      if (sendToTrash) owner.trashCores += inst.cores;
      else owner.reserve += inst.cores;
      inst.cores = 0;
    }
    if (inst.hasSoulCore && owner) {
      inst.hasSoulCore = false;
      owner.soulCoreZone = sendToTrash ? "trash" : "reserve";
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
  const evOwner = event.owner ?? event.snapshot?.controller ?? event.byOwner ?? null;
  const isOwnCard = evOwner === own;
  const isOppActor = event.byOwner ? event.byOwner !== own : (evOwner !== null && evOwner !== own);

  return conds.some(rawBc => {
    const bc = String(rawBc || "").toUpperCase();
    switch (bc) {
      case "ANY":
        return true;
      case "LIFE_REDUCED":
        return event.type === "AFTER_LIFE_REDUCED" && event.player === own && !event.byOwnEffect;
      case "OWN_SPIRIT_DESTROYED":
        return (event.type === "AFTER_CARD_DESTROYED" || event.type === "AFTER_CARD_ANNIHILATED") && isOwnCard;
      case "ALLY_DESTROYED_BY_OPP":
        return (event.type === "AFTER_CARD_DESTROYED" || event.type === "AFTER_CARD_ANNIHILATED") && isOwnCard && !event.byOwnEffect;
      case "OWN_SPIRIT_DESTROYED_OR_BLOCKED":
        return ((event.type === "AFTER_CARD_DESTROYED" || event.type === "AFTER_CARD_ANNIHILATED") && isOwnCard) ||
          (event.type === "AFTER_SELF_BLOCKED" && isOwnCard);
      case "OWN_SPIRIT_LEFT_FIELD":
        return (event.type === "AFTER_CARD_LEFT_FIELD" || event.type === "AFTER_CARD_LEFT_FIELD_BY_OPP" || event.type === "AFTER_CARD_DESTROYED" || event.type === "AFTER_CARD_ANNIHILATED") && isOwnCard;
      case "OPP_ATTACK":
      case "ENEMY_ATTACK":
        return event.type === "AFTER_ATTACK_DECLARE" && isOppActor;
      case "OPP_SUMMON_EFFECT":
        return event.type === "AFTER_SUMMON" && isOppActor;
      case "OPP_DEPLOY_EFFECT":
        return event.type === "AFTER_DEPLOY" && isOppActor;
      case "OPP_ADVENT_EFFECT":
        return (event.type === "AFTER_ADVENT" || event.type === "AFTER_CONTRACT_ADVENT") && isOppActor;
      case "OPP_SUMMON_OR_ADVENT_EFFECT":
      case "ENEMY_SUMMON_OR_ADVENT":
        return (event.type === "AFTER_SUMMON" || event.type === "AFTER_ADVENT" || event.type === "AFTER_CONTRACT_ADVENT") && isOppActor;
      case "OPP_SUMMON_OR_DEPLOY_EFFECT":
        return (event.type === "AFTER_SUMMON" || event.type === "AFTER_DEPLOY") && isOppActor;
      case "OPP_HAND_INCREASED":
        return event.type === "AFTER_ENEMY_HAND_INCREASED" && (evOwner === null || evOwner !== own);
      case "OPP_TO_OPENHAND":
        return (event.type === "AFTER_ENEMY_TO_OPENHAND" || event.type === "AFTER_ALLY_TO_OPENHAND") && isOppActor;
      case "OWN_SPIRIT_BLOCKED":
        return event.type === "AFTER_SELF_BLOCKED" && isOwnCard;
      case "OPP_MAGIC_USED":
        return event.type === "AFTER_MAGIC_USED" && isOppActor;
      default:
        return false;
    }
  });
}

const SELF_SCOPED_EVENTS = new Set([
  "AFTER_SUMMON",
  "AFTER_DEPLOY",
  "AFTER_ADVENT",
  "AFTER_CONTRACT_ADVENT",
  "AFTER_MANIFEST",
  "AFTER_ATTACK_DECLARE",
  "AFTER_BLOCK_DECLARE",
  "AFTER_SELF_BLOCKED",
  "AFTER_TURN_FLIP",
  "AFTER_TENSEI"
]);

const BATTLE_SHARED_BRAVE_EVENTS = new Set([
  "AFTER_ATTACK_DECLARE",
  "AFTER_BLOCK_DECLARE",
  "AFTER_SELF_BLOCKED"
]);

function matchesAllyQuery(evComp, cond) {
  if (!evComp) return false;
  if (Array.isArray(cond.allyFilterType) && cond.allyFilterType.length > 0) {
    const typeOk = cond.allyFilterType.some(t => {
      const tl = String(t).toLowerCase();
      const cl = String(evComp.type || "").toLowerCase();
      return (
        tl === cl ||
        (tl === "spirit" && isSpiritLikeType(evComp.type)) ||
        (tl === "nexus" && isNexusLikeType(evComp.type)) ||
        ((tl === "god" || tl === "grandwalker") && evComp.isGrandwalker)
      );
    });
    if (!typeOk) return false;
  }
  if (Array.isArray(cond.allyFilterFamily) && cond.allyFilterFamily.length > 0) {
    const fams = evComp.families || [];
    if (!cond.allyFilterFamily.some(f => fams.includes(f))) return false;
  }
  if (Array.isArray(cond.allyFilterName) && cond.allyFilterName.length > 0) {
    const names = [evComp.name, ...(evComp.aliasNames || [])].filter(Boolean);
    if (!cond.allyFilterName.some(n => names.some(cn => cn.includes(n)))) return false;
  }
  if (Array.isArray(cond.allyFilterColor) && cond.allyFilterColor.length > 0) {
    const cols = evComp.colors || [];
    if (!cond.allyFilterColor.some(c => cols.includes(c))) return false;
  }
  if (cond.allyFilterPureColor) {
    const cols = evComp.colors || [];
    if (cols.length !== 1 || cols[0] !== cond.allyFilterPureColor) return false;
  }
  if (cond.allyExcludeSixColor && (evComp.colors || []).length >= 6) return false;
  if (typeof cond.allyMinCost === "number" && (evComp.combinedCost ?? 0) < cond.allyMinCost) return false;
  if (typeof cond.allyMinBaseCost === "number" && (evComp.printedCost ?? 0) < cond.allyMinBaseCost) return false;
  if (cond.allyRequireBrave && !evComp.isBraved) return false;
  return true;
}

function matchesTriggerEffect(state, computed, cardInst, comp, cat, ef, event) {
  if (ef.kind !== "TRIGGERED") return false;
  const eventsList = Array.isArray(ef.events) ? ef.events : [];
  const directEventMatch = eventsList.includes(event.type);
  const burstConditionMatch = Boolean(ef.burstSpec && eventsList.includes("ON_BURST") && burstSpecMatchesEvent(ef.burstSpec, comp, event));
  if (!directEventMatch && !burstConditionMatch) return false;

  const act = ef.activation || {};
  const cond = ef.conditions || {};

  // Self-scoping for direct summon/deploy/attack/block/flip triggers when event carries a cardId
  if (directEventMatch && !burstConditionMatch && event.cardId) {
    if (SELF_SCOPED_EVENTS.has(event.type)) {
      const isSelf = cardInst.id === event.cardId;
      const isBattleBrave = BATTLE_SHARED_BRAVE_EVENTS.has(event.type) && (
        cardInst.braveHostId === event.cardId ||
        cardInst.leftHostId === event.cardId ||
        cardInst.rightHostId === event.cardId
      );
      const isAdventSource = Boolean(act.fromAdventSource && comp.adventHostId === event.cardId);
      if (!isSelf && !isBattleBrave && !isAdventSource) return false;
    } else if (event.type === "AFTER_CARD_DESTROYED" || event.type === "AFTER_CARD_ANNIHILATED") {
      const hdr = String(ef.header || "");
      if (/(?:這張|這個|此Spirit|此Nexus|自身)/.test(hdr) && !/(?:己方|我方|對手)/.test(hdr)) {
        if (cardInst.id !== event.cardId) return false;
      }
    }
  }

  // Phase event ownership & card phaseOwner / onlyPhase
  const phaseEvOwner = event.owner || state.activePlayer;
  if (event.type.startsWith("PHASE_OWN_") && comp.controller !== phaseEvOwner) return false;
  if (event.type.startsWith("PHASE_ENEMY_") && comp.controller === phaseEvOwner) return false;
  if (ef.phaseOwner === "self" && state.activePlayer !== comp.controller) return false;
  if (ef.phaseOwner === "opponent" && state.activePlayer === comp.controller) return false;
  if (ef.onlyPhase && String(state.phase || "").toLowerCase() !== String(ef.onlyPhase).toLowerCase()) return false;
  if (
    directEventMatch &&
    event.type === "PHASE_OWN_DRAW_START" &&
    isNexusLikeType(comp.type) &&
    computed.players[comp.controller]?.restrictions?.suppressEnemyDrawNexus
  ) {
    return false;
  }
  if (
    directEventMatch &&
    event.type === "AFTER_SUMMON" &&
    computed.players[comp.controller]?.restrictions?.noSummonEffect
  ) {
    return false;
  }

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
    // Layer 5 "Cannot" precedence: if player is under noBurst (and effect does not ignoreBurstLock), block Burst immediately!
    if (!act.ignoreBurstLock) {
      const bPerm = checkActionPermission(state, computed, { type: "ACTIVATE_BURST", player: comp.controller });
      if (!bPerm.allowed) return false;
    }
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

  // Ally / Enemy event scoping & ally filters
  const actorOwner = event.owner ?? event.snapshot?.controller ?? event.byOwner ?? null;
  if (/^AFTER_ALLY_|^AFTER_OWN_|^AFTER_TRASH_CORE_TO_SPIRIT$|^AFTER_CARD_RETURNED_TO_DECK$/.test(event.type)) {
    if (actorOwner && comp.controller !== actorOwner) return false;
  } else if (/^AFTER_ENEMY_/.test(event.type)) {
    if (actorOwner && comp.controller === actorOwner) return false;
  }
  if (cond.allyExcludeSelf && event.cardId && event.cardId === cardInst.id) return false;

  const hasAllyFilters = Boolean(
    cond.allyFilterType || cond.allyFilterFamily || cond.allyFilterName ||
    cond.allyFilterColor || cond.allyFilterPureColor || cond.allyExcludeSixColor ||
    typeof cond.allyMinCost === "number" || typeof cond.allyMinBaseCost === "number" ||
    cond.allyRequireBrave
  );
  if (hasAllyFilters) {
    const evComp = (event.cardId && computed.cards[event.cardId]) || event.snapshot || null;
    if (!matchesAllyQuery(evComp, cond)) return false;
  }

  // Card state conditions
  if (cond.requireBrave && !comp.isBraved) return false;
  if (cond.requireAdvent && (!comp.underCardIds || comp.underCardIds.length === 0)) return false;
  if (cond.requireSoulCore && !comp.hasSoulCore) return false;

  // Provenance & condition checks
  if (cond.selfOnly && event.cardId !== cardInst.id && event.targetCardId !== cardInst.id) return false;
  if (cond.selfOnlyLeave && event.cardId !== cardInst.id) return false;
  if (cond.onlyIfOwnLifeReduced) {
    if (event.player !== comp.controller) return false;
    if (cond.byOpponentOnly !== false && event.byOwnEffect) return false;
  } else if (cond.byOpponentOnly) {
    if (event.byOwnEffect || event.byOwner === comp.controller) return false;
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
        cardName: comp.name || inst.catalogNumber,
        owner: comp.controller,
        effectIndex: i,
        header: ef.header || ef.id || `effect_${i}`,
        text: ef.text || ef.script?.text || "",
        optional: Boolean(ef.script?.optional),
        requireConfirm: Boolean(ef.activation?.requireConfirm),
        ignoreBurstLock: Boolean(ef.activation?.ignoreBurstLock),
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

function carryContinuations(state, cont) {
  const p = state.v2.pendingPrompt;
  if (!p || !cont) return;
  p.continuation = p.continuation || {};
  if (Array.isArray(cont.afterSeq) && cont.afterSeq.length > 0) {
    p.continuation.afterSeq = [
      ...cont.afterSeq,
      ...(p.continuation.afterSeq || [])
    ];
  }
  const passKeys = [
    "resumeBattleStep",
    "finalizeBattleEnd",
    "finalizeMagic",
    "finalizeBurst",
    "finalizeFlash",
    "finalizeEndTurn",
    "pendingBattleTieDestroys",
    "onAfterLifeReducedBattleBurn"
  ];
  for (const k of passKeys) {
    if (cont[k] !== undefined && p.continuation[k] === undefined) {
      p.continuation[k] = cont[k];
    }
  }
}

function finalizeFlashIfNeeded(state, cont) {
  const ff = cont?.finalizeFlash;
  if (!ff) return null;
  const b = state.v2.activeBattle;
  if (b) {
    b.hasBoardMutation = true;
    if (b.step === "FLASH_1" || b.step === "FLASH_2") {
      b.consecutivePasses = 0;
      b.flashPriority = ff.player === "p1" ? "p2" : "p1";
    }
  }
  return null;
}

function runPostDrainContinuations(state, catalog, cont, drainOpts, defaultOutcome) {
  const fmOut = finalizeMagicIfNeeded(state, catalog, cont, drainOpts);
  if (fmOut && fmOut.status === "PENDING_PROMPT") {
    carryContinuations(state, { ...cont, finalizeMagic: undefined });
    return fmOut;
  }
  const fbOut = finalizeBurstIfNeeded(state, catalog, cont, drainOpts);
  if (fbOut && fbOut.status === "PENDING_PROMPT") {
    carryContinuations(state, { ...cont, finalizeMagic: undefined, finalizeBurst: undefined });
    return fbOut;
  }
  finalizeFlashIfNeeded(state, cont);
  const battleRes = resumeBattleContinuation(state, catalog, pipelineHelpers, cont, drainOpts);
  if (battleRes) return battleRes;
  if (cont?.finalizeEndTurn) {
    return completeEndTurnRollover(state, catalog, cont.finalizeEndTurn);
  }
  return defaultOutcome;
}

function finalizeMagicIfNeeded(state, catalog, cont, drainOpts = {}) {
  const fm = cont?.finalizeMagic;
  if (!fm) return null;
  if (state.v2.activeBattle) state.v2.activeBattle.hasBoardMutation = true;
  const inst = state.cards[fm.cardId];
  if (inst && (inst.zone === "reveal" || inst.zone === fm.fromZone)) {
    inst.zone = "trash";
    inst.faceDown = false;
  }
  emitEvent(state, catalog, {
    type: "AFTER_MAGIC_USED",
    cardId: fm.cardId,
    targetCardId: fm.cardId,
    owner: fm.player,
    fromZone: fm.fromZone,
    byOwner: fm.player,
    byOwnEffect: true,
    sourceCardId: fm.cardId
  });
  runPostEffectSBA(state, catalog);
  commitStandby(state);
  const drainOut = drainCurrentTriggerFrame(state, catalog, drainOpts);
  if (drainOut.status === "PENDING_PROMPT") return drainOut;
  return null;
}

function finalizeBurstIfNeeded(state, catalog, cont, drainOpts = {}) {
  const fb = cont?.finalizeBurst;
  if (!fb) return null;
  const inst = state.cards[fb.cardId];
  if (inst && inst.zone === "burst" && fb.trashIfStillInBurst) {
    inst.zone = "trash";
    inst.faceDown = false;
  }
  if (inst && inst.zone !== "burst") {
    const pOwner = state.players[inst.owner];
    if (pOwner && pOwner.burstCardId === inst.id) pOwner.burstCardId = null;
  }
  emitEvent(state, catalog, {
    type: "AFTER_OWN_BURST_ACTIVATED",
    cardId: fb.cardId,
    targetCardId: fb.cardId,
    owner: fb.player,
    byOwner: fb.player,
    byOwnEffect: true,
    sourceCardId: fb.cardId
  });
  runPostEffectSBA(state, catalog);
  commitStandby(state);
  const drainOut = drainCurrentTriggerFrame(state, catalog, drainOpts);
  if (drainOut.status === "PENDING_PROMPT") return drainOut;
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
    const baseCont = {
      mode: "DRAIN_TRIGGERS",
      stopAfterTopFrame: Boolean(opts.stopAfterTopFrame),
      interactiveOrder: Boolean(opts.interactiveOrder),
      interactivePrompts: Boolean(opts.interactivePrompts),
      interactiveBurst: Boolean(opts.interactiveBurst),
      interactiveConfirm: Boolean(opts.interactiveConfirm)
    };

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
        cardName: burstItem.cardName || burstItem.cardId,
        header: burstItem.header,
        text: burstItem.text || burstItem.header || "確認是否發動覆蓋中的爆裂（Burst）",
        continuation: baseCont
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
          cardName: it.cardName || it.cardId,
          header: it.header,
          optional: it.optional
        })),
        continuation: baseCont
      };
      return createActionOutcome({ status: "PENDING_PROMPT", prompt: state.v2.pendingPrompt });
    }

    const chosen = items[0];

    // Requirement 1: Mandatory AND optional trigger confirmation prompt before resolving!
    if (tierName !== "tier1Burst" && (opts.interactiveConfirm || chosen.requireConfirm)) {
      state.v2.pendingPrompt = {
        promptId: `prompt_${state.v2.nextPromptId++}`,
        type: "CONFIRM_EFFECT",
        subType: "TRIGGER",
        player,
        visibility: "public",
        optional: Boolean(chosen.optional),
        mandatory: !chosen.optional,
        tier: tierName,
        triggerId: chosen.triggerId,
        cardId: chosen.cardId,
        cardName: chosen.cardName || chosen.cardId,
        header: chosen.header,
        text: chosen.text || chosen.header || "確認結算此觸發效果",
        continuation: baseCont
      };
      return createActionOutcome({ status: "PENDING_PROMPT", prompt: state.v2.pendingPrompt });
    }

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

  // If Burst: check noBurst permission (unless ignoreBurstLock) and reveal face-up
  const computed = computeBoardState(state, catalog);
  if (item.isBurst) {
    if (!item.ignoreBurstLock && !ef.activation?.ignoreBurstLock) {
      const perm = checkActionPermission(state, computed, { type: "ACTIVATE_BURST", player: item.owner });
      if (!perm.allowed) return createActionOutcome({ status: "CANCELLED" });
    }
    inst.faceDown = false;
    emitEvent(state, catalog, {
      type: "AFTER_BURST_DECLARED",
      cardId: inst.id,
      targetCardId: inst.id,
      owner: item.owner,
      byOwner: item.owner,
      byOwnEffect: true,
      sourceCardId: inst.id
    });
  }

  let usageCommit = null;
  if (ef.limit) {
    const scope = ef.limit.scope;
    const bucket = scope === "game" ? "game" : (scope === "phase" ? "phase" : "turn");
    usageCommit = { bucket, key: getUsageKey(scope, inst, cat, ef, item.event) };
  }

  // Isolate inline DERIVED_BARRIER triggers inside a child TriggerFrame
  const hasInlineBarrier = scriptHasDerivedBarrier(ef.script) && ef.script?.type !== "DERIVED_BARRIER";
  if (hasInlineBarrier && state.v2.triggerFrames.length > 0) {
    pushChildTriggerFrame(state);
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
    interactiveOrder: Boolean(opts.interactiveOrder),
    interactivePrompts: Boolean(opts.interactivePrompts),
    interactiveBurst: Boolean(opts.interactiveBurst),
    interactiveConfirm: Boolean(opts.interactiveConfirm)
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
  if (out.status === "PENDING_PROMPT") {
    if (item.isBurst && state.v2.pendingPrompt) {
      state.v2.pendingPrompt.continuation = state.v2.pendingPrompt.continuation || {};
      state.v2.pendingPrompt.continuation.finalizeBurst = {
        cardId: inst.id,
        player: item.owner,
        trashIfStillInBurst: false
      };
    }
    return out;
  }

  // Commit usage ONLY if NOT cancelled!
  if (out.status !== "CANCELLED" && out.status !== "NONE") {
    commitUsage(state, usageCommit);
  }

  // Keep burstCardId synced if Burst card moved out of burst zone (e.g. summoned to field)
  if (item.isBurst) {
    if (inst.zone !== "burst") {
      const pOwner = state.players[inst.owner];
      if (pOwner && pOwner.burstCardId === inst.id) pOwner.burstCardId = null;
    }
    emitEvent(state, catalog, {
      type: "AFTER_OWN_BURST_ACTIVATED",
      cardId: inst.id,
      targetCardId: inst.id,
      owner: item.owner,
      byOwner: item.owner,
      byOwnEffect: true,
      sourceCardId: inst.id
    });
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
      interactiveBurst: Boolean(execCtx.interactiveBurst),
      interactiveConfirm: Boolean(execCtx.interactiveConfirm)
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
function completeReduceLifeAfterReplace(state, catalog, req, rep) {
  const player = req.player;
  const p = state.players[player];
  if (!p) return { replaced: Boolean(rep?.replaced), actual: 0 };

  const computed = computeBoardState(state, catalog);
  const pR = computed.players[player]?.restrictions;
  if (pR?.selfLifeLocked || (pR?.opponentLifeLocked && req.byOwner !== player)) {
    return { replaced: Boolean(rep?.replaced), actual: 0 };
  }
  if (rep?.preventAll) {
    return { replaced: true, actual: 0 };
  }

  let effectiveAmount = Math.max(0, Number(req.amount ?? 1) + Number(rep?.delta || 0));
  if (req.cause === "battle" && typeof pR?.maxLifeLossPerAttack === "number") {
    effectiveAmount = Math.min(effectiveAmount, pR.maxLifeLossPerAttack);
  }
  let actual = Math.min(p.life, effectiveAmount);
  if (pR?.lifeCannotHitZeroByEffect && req.cause === "effect" && p.life - actual <= 0) {
    actual = Math.max(0, p.life - 1);
  }
  if (actual > 0) {
    p.life -= actual;
    p.reserve += actual;
    emitEvent(state, catalog, {
      eventId: req.eventId,
      type: "AFTER_LIFE_REDUCED",
      player,
      amount: actual,
      byOwner: req.byOwner,
      byOwnEffect: req.byOwner === player,
      cause: req.cause || "effect",
      sourceCardId: req.sourceCardId || null
    });
  }
  return { replaced: Boolean(rep?.replaced), actual };
}

function reduceLife(state, catalog, req) {
  const player = req.player;
  const p = state.players[player];
  if (!p) return { replaced: false, actual: 0 };

  const computed = computeBoardState(state, catalog);
  const pR = computed.players[player]?.restrictions;
  if (pR?.selfLifeLocked || (pR?.opponentLifeLocked && req.byOwner !== player)) {
    return { replaced: false, actual: 0 };
  }

  const eventId = req.eventId ?? nextEventId(state);
  const reqWithId = { ...req, eventId };
  const rep = runBeforeReplace(state, catalog, "BEFORE_LIFE_REDUCE", {
    eventId,
    player,
    amount: req.amount,
    byOwner: req.byOwner,
    cause: req.cause || "effect",
    sourceCardId: req.sourceCardId || null
  }, {
    interactivePrompts: Boolean(req.interactivePrompts),
    interactiveConfirm: Boolean(req.interactiveConfirm),
    interactiveOrder: Boolean(req.interactiveOrder),
    interactiveBurst: Boolean(req.interactiveBurst),
    declinedCardIds: req.declinedCardIds || [],
    confirmedCardIds: req.confirmedCardIds || [],
    lifeReq: reqWithId
  });
  if (rep.pendingPrompt) {
    return { replaced: false, actual: 0, pendingPrompt: true };
  }

  return completeReduceLifeAfterReplace(state, catalog, reqWithId, rep);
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
    interactiveConfirm: Boolean(command.interactiveConfirm),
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
      interactiveBurst: Boolean(command.interactiveBurst),
      interactiveConfirm: Boolean(command.interactiveConfirm)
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
  runBeforeMagicInterrupt,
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

function finishSoulStateLeaveContinuation(state, catalog, cont, drainOpts, leaveOut, baseLeave) {
  if (leaveOut.pendingPrompt) {
    carryContinuations(state, cont);
    return createActionOutcome({ status: "PENDING_PROMPT", prompt: state.v2.pendingPrompt });
  }
  if (leaveOut.enteredStandby && state.v2.activeBattle && baseLeave.cause === "battle") {
    state.v2.activeBattle.battleDestroyedIds.push(baseLeave.cardId);
  }
  if (Array.isArray(cont.pendingBattleTieDestroys) && cont.pendingBattleTieDestroys.length > 0) {
    const nextTieReq = cont.pendingBattleTieDestroys[0];
    const remTie = cont.pendingBattleTieDestroys.slice(1);
    const tieRes = requestCardLeaveField(state, catalog, { ...nextTieReq, ...drainOpts });
    if (tieRes.pendingPrompt) {
      carryContinuations(state, { ...cont, pendingBattleTieDestroys: remTie });
      return createActionOutcome({ status: "PENDING_PROMPT", prompt: state.v2.pendingPrompt });
    }
    if (tieRes.enteredStandby && state.v2.activeBattle) {
      state.v2.activeBattle.battleDestroyedIds.push(nextTieReq.cardId);
    }
  }
  runPostEffectSBA(state, catalog);
  commitStandby(state);
  const postDrain = drainCurrentTriggerFrame(state, catalog, drainOpts);
  if (postDrain.status === "PENDING_PROMPT") {
    carryContinuations(state, { ...cont, pendingBattleTieDestroys: undefined });
    return postDrain;
  }
  return runPostDrainContinuations(state, catalog, { ...cont, pendingBattleTieDestroys: undefined }, drainOpts, createActionOutcome({
    status: leaveOut.replaced ? "REPLACED" : "FULL"
  }));
}

function emitPhaseStartEvents(state, catalog, phase, active) {
  const map = {
    start: ["PHASE_OWN_START"],
    core: ["PHASE_OWN_CORE_START"],
    draw: ["PHASE_OWN_DRAW_START"],
    refresh: ["PHASE_OWN_REFRESH_START"],
    main: ["PHASE_OWN_MAIN_START"],
    attack: ["PHASE_OWN_ATTACK_START", "PHASE_ENEMY_ATTACK_START", "PHASE_ANY_ATTACK_START"],
    end: ["PHASE_OWN_END_START", "PHASE_ANY_END_START"]
  };
  const evTypes = map[phase] || [];
  for (const type of evTypes) {
    emitEvent(state, catalog, {
      type,
      owner: active,
      byOwner: active,
      phase
    });
  }
}

function completeEndTurnRollover(state, catalog, opts = {}) {
  const applySingleRollover = () => {
    const endedPlayer = state.activePlayer;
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
  };

  applySingleRollover();

  let skippedTurnPlayer = null;
  if (!opts._skipDone) {
    const nextComp = computeBoardState(state, catalog);
    if (nextComp.players[state.activePlayer]?.restrictions?.skipNextTurn) {
      skippedTurnPlayer = state.activePlayer;
      applySingleRollover();
    }
  }

  if (opts.emitPhaseEvents) {
    emitPhaseStartEvents(state, catalog, state.phase, state.activePlayer);
    runPostEffectSBA(state, catalog);
    commitStandby(state);
    if (!opts.holdTriggers) {
      const drainOut = drainCurrentTriggerFrame(state, catalog, {
        interactiveOrder: Boolean(opts.interactiveOrder),
        interactivePrompts: Boolean(opts.interactivePrompts),
        interactiveBurst: Boolean(opts.interactiveBurst),
        interactiveConfirm: Boolean(opts.interactiveConfirm)
      });
      if (drainOut.status === "PENDING_PROMPT") return drainOut;
    }
  }

  const out = createActionOutcome({ status: "FULL" });
  if (skippedTurnPlayer) out.skippedTurnPlayer = skippedTurnPlayer;
  return out;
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
        const drainOpts = {
          stopAfterTopFrame: Boolean(cont.stopAfterTopFrame),
          interactiveOrder: Boolean(cont.interactiveOrder),
          interactivePrompts: Boolean(cont.interactivePrompts),
          interactiveBurst: Boolean(cont.interactiveBurst),
          interactiveConfirm: Boolean(cont.interactiveConfirm)
        };

        // Handle CONFIRM_EFFECT prompt (Magic / Burst / Flash / BeforeLifeReduce / SoulState / Trigger confirm)
        if (prompt.type === "CONFIRM_EFFECT") {
          const declined = command.confirm === false || Boolean(command.cancelled) || Boolean(command.skip);
          if (prompt.subType === "MAGIC") {
            if (declined) return createActionOutcome({ status: "CANCELLED" });
            const magicCmd = { ...(cont.magicCommand || {}), type: "USE_MAGIC", confirmed: true };
            if (command.windowType) magicCmd.windowType = command.windowType;
            if (command.effectIndex != null) magicCmd.effectIndex = command.effectIndex;
            return dispatchPhase2Command(state, magicCmd, catalog, pipelineHelpers);
          }
          if (prompt.subType === "FLASH") {
            if (declined) return createActionOutcome({ status: "CANCELLED" });
            const flashCmd = { ...(cont.flashCommand || {}), type: "USE_FLASH", confirmed: true };
            if (command.effectIndex != null) flashCmd.effectIndex = command.effectIndex;
            return dispatchPhase2Command(state, flashCmd, catalog, pipelineHelpers);
          }
          if (prompt.subType === "BURST_CARD") {
            if (declined) return createActionOutcome({ status: "CANCELLED" });
            const burstCmd = { ...(cont.burstCommand || {}), type: "ACTIVATE_BURST_CARD", confirmed: true };
            return dispatchPhase2Command(state, burstCmd, catalog, pipelineHelpers);
          }
          if (prompt.subType === "BEFORE_LIFE_REDUCE" && cont.mode === "BEFORE_LIFE_REDUCE_CONFIRM") {
            const baseReq = { ...(cont.lifeReq || {}) };
            const nextReq = declined
              ? {
                  ...baseReq,
                  declinedCardIds: [...(cont.declinedCardIds || []), cont.candidateCardId],
                  confirmedCardIds: cont.confirmedCardIds || []
                }
              : {
                  ...baseReq,
                  declinedCardIds: cont.declinedCardIds || [],
                  confirmedCardIds: [...(cont.confirmedCardIds || []), cont.candidateCardId]
                };
            const lifeRes = reduceLife(state, catalog, nextReq);
            if (lifeRes.pendingPrompt) {
              carryContinuations(state, cont);
              return createActionOutcome({ status: "PENDING_PROMPT", prompt: state.v2.pendingPrompt });
            }
            if (lifeRes.actual > 0 && state.v2.activeBattle) {
              state.v2.activeBattle.lifeDamaged = true;
              state.v2.activeBattle.hasBoardMutation = true;
              if (cont.onAfterLifeReducedBattleBurn) {
                const burnRes = reduceLife(state, catalog, cont.onAfterLifeReducedBattleBurn);
                if (burnRes.pendingPrompt) {
                  carryContinuations(state, { ...cont, onAfterLifeReducedBattleBurn: null });
                  return createActionOutcome({ status: "PENDING_PROMPT", prompt: state.v2.pendingPrompt });
                }
              }
            }
            runPostEffectSBA(state, catalog);
            commitStandby(state);
            const postDrain = drainCurrentTriggerFrame(state, catalog, drainOpts);
            if (postDrain.status === "PENDING_PROMPT") {
              carryContinuations(state, cont);
              return postDrain;
            }
            return runPostDrainContinuations(state, catalog, cont, drainOpts, createActionOutcome({
              status: lifeRes.replaced ? "REPLACED" : (lifeRes.actual > 0 ? "FULL" : "NONE"),
              actualCount: lifeRes.actual
            }));
          }
          if (prompt.subType === "SOUL_STATE" && cont.mode === "SOUL_STATE_CONFIRM") {
            const baseLeave = { ...(cont.leaveReq || {}) };
            const leaveOut = declined
              ? requestCardLeaveField(state, catalog, {
                  ...baseLeave,
                  declinedCardIds: [...(baseLeave.declinedCardIds || []), prompt.cardId]
                })
              : requestCardLeaveField(state, catalog, {
                  ...baseLeave,
                  confirmedSoulState: true
                });
            return finishSoulStateLeaveContinuation(state, catalog, cont, drainOpts, leaveOut, baseLeave);
          }
          if (prompt.subType === "SOUL_STATE" && cont.mode === "SOUL_STATE_UNDER_CONFIRM") {
            const baseLeave = { ...(cont.leaveReq || {}) };
            const uid = cont.underCardId;
            if (!declined && uid && state.cards[uid]) {
              const uInst = state.cards[uid];
              const hostInst = cont.hostCardId ? state.cards[cont.hostCardId] : null;
              if (hostInst && Array.isArray(hostInst.underCardIds)) {
                hostInst.underCardIds = hostInst.underCardIds.filter(x => x !== uid);
              }
              uInst.adventHostId = null;
              uInst.zone = "field";
              uInst.isSoulState = true;
              uInst.cores = 0;
              uInst.exhausted = false;
              uInst.heavyExhausted = false;
            }
            const nextLeave = declined
              ? { ...baseLeave, declinedCardIds: [...(baseLeave.declinedCardIds || []), uid] }
              : baseLeave;
            const leaveOut = requestCardLeaveField(state, catalog, nextLeave);
            return finishSoulStateLeaveContinuation(state, catalog, cont, drainOpts, leaveOut, baseLeave);
          }
          // Trigger confirmation (mandatory CANNOT be skipped!)
          if (declined && !prompt.optional) {
            state.v2.pendingPrompt = prompt;
            return createActionOutcome({ status: "PENDING_PROMPT", prompt });
          }
          const frame = state.v2.triggerFrames[state.v2.triggerFrames.length - 1];
          if (frame) {
            const list = frame[prompt.tier || "tier3Normal"];
            const idx = list.findIndex(x => x.triggerId === prompt.triggerId);
            if (idx >= 0) {
              const [chosen] = list.splice(idx, 1);
              if (!declined) {
                const res = resolveTriggerItem(state, catalog, chosen, drainOpts);
                if (res.status === "PENDING_PROMPT") {
                  carryContinuations(state, cont);
                  return res;
                }
              }
            }
          }
          const drainOut = drainCurrentTriggerFrame(state, catalog, drainOpts);
          if (drainOut.status === "PENDING_PROMPT") {
            carryContinuations(state, cont);
            return drainOut;
          }
          if (Array.isArray(cont.afterSeq) && cont.afterSeq.length > 0) {
            const afterOut = resumeAfterSeqChain(state, catalog, cont.afterSeq, null, drainOut);
            if (afterOut.status === "PENDING_PROMPT") {
              carryContinuations(state, { ...cont, afterSeq: null });
              return afterOut;
            }
            runPostEffectSBA(state, catalog);
            commitStandby(state);
            const postDrain = drainCurrentTriggerFrame(state, catalog, drainOpts);
            if (postDrain.status === "PENDING_PROMPT") {
              carryContinuations(state, { ...cont, afterSeq: null });
              return postDrain;
            }
          }
          return runPostDrainContinuations(state, catalog, cont, drainOpts, drainOut);
        }

        // Handle Magic Main vs Flash branch selection prompt
        if (prompt.type === "CHOOSE_OPTION" && cont.mode === "MAGIC_WINDOW_CHOICE") {
          if (command.cancelled) return createActionOutcome({ status: "CANCELLED" });
          const pickedOpt = prompt.options?.[command.optionIndex];
          if (!pickedOpt) return createActionOutcome({ status: "CANCELLED" });
          const magicCmd = {
            ...(cont.magicCommand || {}),
            type: "USE_MAGIC",
            effectIndex: pickedOpt.effectIndex,
            windowType: pickedOpt.windowType,
            confirmed: Boolean(cont.magicCommand?.confirmed)
          };
          return dispatchPhase2Command(state, magicCmd, catalog, pipelineHelpers);
        }

        // Handle multiple Flash effects on same card selection
        if (prompt.type === "CHOOSE_OPTION" && cont.mode === "FLASH_EFFECT_CHOICE") {
          if (command.cancelled) return createActionOutcome({ status: "CANCELLED" });
          const pickedOpt = prompt.options?.[command.optionIndex];
          if (!pickedOpt) return createActionOutcome({ status: "CANCELLED" });
          const flashCmd = {
            ...(cont.flashCommand || {}),
            type: "USE_FLASH",
            effectIndex: pickedOpt.effectIndex,
            confirmed: Boolean(cont.flashCommand?.confirmed)
          };
          return dispatchPhase2Command(state, flashCmd, catalog, pipelineHelpers);
        }

        // Handle Block Tax (return own Spirits to deck_bottom before blocking)
        if (prompt.type === "SELECT_CARDS" && cont.mode === "BLOCK_TAX") {
          const pickedIds = Array.isArray(command.cardIds) ? command.cardIds : [];
          if (command.cancelled || pickedIds.length < (prompt.minSelect ?? prompt.count ?? 1)) {
            return createActionOutcome({ status: "CANCELLED" });
          }
          const blockCmd = {
            ...(cont.blockCommand || {}),
            type: "DECLARE_BLOCK",
            blockTaxPaid: true,
            taxReturnCardIds: pickedIds
          };
          return dispatchPhase2Command(state, blockCmd, catalog, pipelineHelpers);
        }

        // Handle Double Block Required (select 2nd Spirit to exhaust alongside main blocker)
        if (prompt.type === "SELECT_CARDS" && cont.mode === "DOUBLE_BLOCK_SECOND") {
          const pickedIds = Array.isArray(command.cardIds) ? command.cardIds : [];
          if (command.cancelled || pickedIds.length === 0) {
            return createActionOutcome({ status: "CANCELLED" });
          }
          const blockCmd = {
            ...(cont.blockCommand || {}),
            type: "DECLARE_BLOCK",
            secondaryBlockerId: pickedIds[0]
          };
          return dispatchPhase2Command(state, blockCmd, catalog, pipelineHelpers);
        }

        // Handle Tier 1 Burst optional declaration prompt (DECLARE_BURST)
        if (prompt.type === "DECLARE_BURST") {
          const frame = state.v2.triggerFrames[state.v2.triggerFrames.length - 1];
          if (frame) {
            const list = frame[prompt.tier || "tier1Burst"];
            const idx = list.findIndex(x => x.triggerId === prompt.triggerId);
            if (idx >= 0) {
              const [chosen] = list.splice(idx, 1);
              if (command.activate || command.declare) {
                const res = resolveTriggerItem(state, catalog, chosen, drainOpts);
                if (res.status === "PENDING_PROMPT") {
                  carryContinuations(state, cont);
                  return res;
                }
              }
              // If activate is false: Burst remains face-down in burst zone!
            }
          }
          const drainOut = drainCurrentTriggerFrame(state, catalog, drainOpts);
          if (drainOut.status === "PENDING_PROMPT") {
            carryContinuations(state, cont);
            return drainOut;
          }
          if (Array.isArray(cont.afterSeq) && cont.afterSeq.length > 0) {
            const afterOut = resumeAfterSeqChain(state, catalog, cont.afterSeq, null, drainOut);
            if (afterOut.status === "PENDING_PROMPT") {
              carryContinuations(state, { ...cont, afterSeq: null });
              return afterOut;
            }
            runPostEffectSBA(state, catalog);
            commitStandby(state);
            const postDrain = drainCurrentTriggerFrame(state, catalog, drainOpts);
            if (postDrain.status === "PENDING_PROMPT") {
              carryContinuations(state, { ...cont, afterSeq: null });
              return postDrain;
            }
          }
          return runPostDrainContinuations(state, catalog, cont, drainOpts, drainOut);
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
                const res = resolveTriggerItem(state, catalog, chosen, drainOpts);
                if (res.status === "PENDING_PROMPT") {
                  carryContinuations(state, cont);
                  return res;
                }
              }
            }
          }
          const drainOut = drainCurrentTriggerFrame(state, catalog, drainOpts);
          if (drainOut.status === "PENDING_PROMPT") {
            carryContinuations(state, cont);
            return drainOut;
          }
          // Resume post-barrier afterSeq if this ORDER_TRIGGERS was inside a DERIVED_BARRIER!
          if (Array.isArray(cont.afterSeq) && cont.afterSeq.length > 0) {
            const afterOut = resumeAfterSeqChain(state, catalog, cont.afterSeq, null, drainOut);
            if (afterOut.status === "PENDING_PROMPT") {
              carryContinuations(state, { ...cont, afterSeq: null });
              return afterOut;
            }
            runPostEffectSBA(state, catalog);
            commitStandby(state);
            const postDrain = drainCurrentTriggerFrame(state, catalog, drainOpts);
            if (postDrain.status === "PENDING_PROMPT") {
              carryContinuations(state, { ...cont, afterSeq: null });
              return postDrain;
            }
          }
          return runPostDrainContinuations(state, catalog, cont, drainOpts, drainOut);
        }

        // Handle node-level prompt (SELECT_CARDS / CHOOSE_OPTION / REORDER_CARDS)
        const execCtx = cont.execCtx || { execId: `res_${nextEventId(state)}`, owner: prompt.player, vars: {} };
        const nodeDrainOpts = {
          interactiveOrder: Boolean(execCtx.interactiveOrder || cont.interactiveOrder),
          interactivePrompts: Boolean(execCtx.interactivePrompts || cont.interactivePrompts),
          interactiveBurst: Boolean(execCtx.interactiveBurst || cont.interactiveBurst),
          interactiveConfirm: Boolean(execCtx.interactiveConfirm || cont.interactiveConfirm)
        };
        execCtx.resumeAnswer = {
          type: prompt.type,
          cancelled: Boolean(command.cancelled),
          cardIds: command.cardIds || [],
          slotIndices: command.slotIndices || [],
          optionIndex: command.optionIndex,
          order: command.order || [],
          placeAtBottom: Boolean(command.placeAtBottom)
        };

        let out = executeNode(state, catalog, cont.resumeNode, execCtx, pipelineHelpers);
        if (out.status === "PENDING_PROMPT") {
          carryContinuations(state, {
            ...cont,
            resumeNode: null,
            execCtx: null,
            finalizeLifeReplace: cont.finalizeLifeReplace,
            finalizeLeaveReplace: cont.finalizeLeaveReplace
          });
          if (state.v2.pendingPrompt) {
            if (cont.finalizeLifeReplace && !state.v2.pendingPrompt.continuation?.finalizeLifeReplace) {
              state.v2.pendingPrompt.continuation.finalizeLifeReplace = cont.finalizeLifeReplace;
            }
            if (cont.finalizeLeaveReplace && !state.v2.pendingPrompt.continuation?.finalizeLeaveReplace) {
              state.v2.pendingPrompt.continuation.finalizeLeaveReplace = cont.finalizeLeaveReplace;
            }
          }
          return out;
        }

        // Resume PAY_THEN if waiting on cost
        if (cont.payThen) {
          const paid = cont.payThen.allowPartial
            ? (out.status === "FULL" || out.status === "PARTIAL")
            : out.status === "FULL";
          if (paid) {
            execCtx.lastOutcome = out;
            out = executeNode(state, catalog, cont.payThen.thenNode, execCtx, pipelineHelpers);
            if (out.status === "PENDING_PROMPT") {
              carryContinuations(state, { ...cont, payThen: null, resumeNode: null, execCtx: null });
              if (state.v2.pendingPrompt) {
                if (cont.finalizeLifeReplace) state.v2.pendingPrompt.continuation.finalizeLifeReplace = cont.finalizeLifeReplace;
                if (cont.finalizeLeaveReplace) state.v2.pendingPrompt.continuation.finalizeLeaveReplace = cont.finalizeLeaveReplace;
              }
              return out;
            }
          } else {
            out = createActionOutcome({ status: "CANCELLED" });
          }
        }

        // Resume remaining SEQ / DERIVED_BARRIER nodes
        out = resumeAfterSeqChain(state, catalog, cont.afterSeq, execCtx, out);
        if (out.status === "PENDING_PROMPT") {
          carryContinuations(state, { ...cont, afterSeq: null, payThen: null, resumeNode: null, execCtx: null });
          if (state.v2.pendingPrompt) {
            if (cont.finalizeLifeReplace) state.v2.pendingPrompt.continuation.finalizeLifeReplace = cont.finalizeLifeReplace;
            if (cont.finalizeLeaveReplace) state.v2.pendingPrompt.continuation.finalizeLeaveReplace = cont.finalizeLeaveReplace;
          }
          return out;
        }

        // Finalize BEFORE_LIFE_REDUCE replacement script if it had paused for CHOOSE/SELECT_CARDS
        if (cont.finalizeLifeReplace) {
          const flr = cont.finalizeLifeReplace;
          if (out.status === "CANCELLED" || out.status === "NONE") {
            state.v2.replacedEventIds = state.v2.replacedEventIds.filter(eid => eid !== flr.eventId);
            const fallbackRes = reduceLife(state, catalog, {
              ...flr.lifeReq,
              eventId: flr.eventId,
              declinedCardIds: [...(flr.declinedCardIds || []), flr.chosenCardId],
              confirmedCardIds: flr.confirmedCardIds || []
            });
            if (fallbackRes.pendingPrompt) {
              carryContinuations(state, cont);
              return createActionOutcome({ status: "PENDING_PROMPT", prompt: state.v2.pendingPrompt });
            }
            if (fallbackRes.actual > 0 && state.v2.activeBattle) {
              state.v2.activeBattle.lifeDamaged = true;
              state.v2.activeBattle.hasBoardMutation = true;
              if (cont.onAfterLifeReducedBattleBurn) {
                const burnRes = reduceLife(state, catalog, cont.onAfterLifeReducedBattleBurn);
                if (burnRes.pendingPrompt) {
                  carryContinuations(state, { ...cont, onAfterLifeReducedBattleBurn: null });
                  return createActionOutcome({ status: "PENDING_PROMPT", prompt: state.v2.pendingPrompt });
                }
              }
            }
          } else {
            const repInst = state.cards[flr.chosenCardId];
            const repCat = repInst ? getCardCatalog(repInst, catalog) : null;
            const repEf = repCat?.effects?.[flr.effectIndex];
            if (repEf?.limit) {
              const scope = repEf.limit.scope;
              const bucket = scope === "game" ? "game" : (scope === "phase" ? "phase" : "turn");
              commitUsage(state, { bucket, key: getUsageKey(scope, repInst, repCat, repEf, flr.lifeReq) });
            }
            const delta = Number(execCtx.lifeReduceDelta || 0);
            const preventAll = consumePreventLifeLossModifiers(state);
            const lifeRes = completeReduceLifeAfterReplace(state, catalog, { ...flr.lifeReq, eventId: flr.eventId }, {
              replaced: true,
              preventAll,
              delta
            });
            if (lifeRes.actual > 0 && state.v2.activeBattle) {
              state.v2.activeBattle.lifeDamaged = true;
              state.v2.activeBattle.hasBoardMutation = true;
              if (cont.onAfterLifeReducedBattleBurn) {
                const burnRes = reduceLife(state, catalog, cont.onAfterLifeReducedBattleBurn);
                if (burnRes.pendingPrompt) {
                  carryContinuations(state, { ...cont, onAfterLifeReducedBattleBurn: null });
                  return createActionOutcome({ status: "PENDING_PROMPT", prompt: state.v2.pendingPrompt });
                }
              }
            }
          }
        }

        // Finalize BEFORE_CARD_LEAVE_FIELD replacement script if it had paused
        if (cont.finalizeLeaveReplace) {
          const fvr = cont.finalizeLeaveReplace;
          if (out.status === "CANCELLED" || out.status === "NONE") {
            state.v2.replacedEventIds = state.v2.replacedEventIds.filter(eid => eid !== fvr.eventId);
            const leaveFallback = requestCardLeaveField(state, catalog, {
              ...fvr.leaveReq,
              eventId: fvr.eventId,
              declinedCardIds: [...(fvr.declinedCardIds || []), fvr.chosenCardId]
            });
            if (leaveFallback.pendingPrompt) {
              carryContinuations(state, cont);
              return createActionOutcome({ status: "PENDING_PROMPT", prompt: state.v2.pendingPrompt });
            }
          } else {
            const repInst = state.cards[fvr.chosenCardId];
            const repCat = repInst ? getCardCatalog(repInst, catalog) : null;
            const repEf = repCat?.effects?.[fvr.effectIndex];
            if (repEf?.limit) {
              const scope = repEf.limit.scope;
              const bucket = scope === "game" ? "game" : (scope === "phase" ? "phase" : "turn");
              commitUsage(state, { bucket, key: getUsageKey(scope, repInst, repCat, repEf, fvr.leaveReq) });
            }
          }
        }

        // Commit usage ONLY if NOT cancelled!
        if (out.status !== "CANCELLED" && out.status !== "NONE") {
          commitUsage(state, execCtx.usageCommit);
        }

        state.v2.modifiers = state.v2.modifiers.filter(m => m.trailingExecId !== execCtx.execId);
        expireModifiers(state, "event_end", state.activePlayer);

        runPostEffectSBA(state, catalog);
        commitStandby(state);
        const drainOut = drainCurrentTriggerFrame(state, catalog, nodeDrainOpts);
        if (drainOut.status === "PENDING_PROMPT") {
          carryContinuations(state, { ...cont, afterSeq: null, payThen: null, resumeNode: null, execCtx: null });
          return drainOut;
        }

        return runPostDrainContinuations(state, catalog, cont, nodeDrainOpts, out);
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
        if (res.pendingPrompt) {
          return createActionOutcome({ status: "PENDING_PROMPT", prompt: state.v2.pendingPrompt });
        }
        if (!command.holdStandby) {
          runPostEffectSBA(state, catalog);
          commitStandby(state);
        }
        if (!command.holdTriggers) {
          const drainOut = drainCurrentTriggerFrame(state, catalog, {
            interactiveOrder: Boolean(command.interactiveOrder),
            interactivePrompts: Boolean(command.interactivePrompts),
            interactiveBurst: Boolean(command.interactiveBurst),
            interactiveConfirm: Boolean(command.interactiveConfirm)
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
            interactivePrompts: Boolean(command.interactivePrompts),
            interactiveBurst: Boolean(command.interactiveBurst),
            interactiveConfirm: Boolean(command.interactiveConfirm)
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
            interactivePrompts: Boolean(command.interactivePrompts),
            interactiveBurst: Boolean(command.interactiveBurst),
            interactiveConfirm: Boolean(command.interactiveConfirm)
          });
          if (drainOut.status === "PENDING_PROMPT") return drainOut;
        }
        return createActionOutcome({ status: "FULL" });
      }

      case "EMIT_EVENT_BATCH": {
        const events = Array.isArray(command.events) ? command.events : [];
        for (const ev of events) {
          if (ev && typeof ev === "object") emitEvent(state, catalog, ev);
        }
        runPostEffectSBA(state, catalog);
        commitStandby(state);
        if (!command.holdTriggers) {
          const drainOut = drainCurrentTriggerFrame(state, catalog, {
            interactiveOrder: Boolean(command.interactiveOrder),
            interactivePrompts: Boolean(command.interactivePrompts),
            interactiveBurst: Boolean(command.interactiveBurst),
            interactiveConfirm: Boolean(command.interactiveConfirm)
          });
          if (drainOut.status === "PENDING_PROMPT") return drainOut;
        }
        return createActionOutcome({ status: "FULL" });
      }

      case "FLUSH_TRIGGERS": {
        return drainCurrentTriggerFrame(state, catalog, {
          interactiveOrder: Boolean(command.interactiveOrder),
          interactivePrompts: Boolean(command.interactivePrompts),
          interactiveBurst: Boolean(command.interactiveBurst),
          interactiveConfirm: Boolean(command.interactiveConfirm)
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
        const phaseSeq = command.isFirstTurn
          ? ["start", "draw", "refresh", "main", "end"]
          : ["start", "core", "draw", "refresh", "main", "attack", "end"];
        let nextPhase = command.nextPhase ? String(command.nextPhase).toLowerCase() : null;
        if (!nextPhase) {
          const curIdx = phaseSeq.indexOf(prevPhase);
          nextPhase = (curIdx >= 0 && curIdx < phaseSeq.length - 1) ? phaseSeq[curIdx + 1] : "end";
        }

        if (prevPhase === "attack" && nextPhase !== "attack") {
          const computed = computeBoardState(state, catalog);
          const perm = checkActionPermission(state, computed, { type: "END_ATTACK_STEP", player: active });
          if (!perm.allowed) return createActionOutcome({ status: "CANCELLED" });
          state.v2.activeBattle = null;
          expireModifiers(state, "battle_end", active);
        }

        state.v2.usage.phase = {};
        if (prevPhase === "main" && nextPhase !== "main") {
          expireModifiers(state, "main_end", active);
        }

        let skippedMainStep = false;
        if (nextPhase === "main") {
          const computed = computeBoardState(state, catalog);
          if (computed.players[active]?.restrictions?.skipNextMainStep) {
            nextPhase = command.isFirstTurn ? "end" : "attack";
            skippedMainStep = true;
          }
        }

        state.phase = nextPhase;

        let drawnCardId = null;
        let drawBlocked = false;
        if (command.applyPhaseStepActions) {
          if (nextPhase === "core" && !command.isFirstTurn) {
            state.players[active].reserve += 1;
          } else if (nextPhase === "draw") {
            const computed = computeBoardState(state, catalog);
            const drawPerm = checkActionPermission(state, computed, { type: "DRAW", player: active });
            if (!drawPerm.allowed) {
              drawBlocked = true;
            } else {
              let deckInst = command.drawCardId ? state.cards[command.drawCardId] : null;
              if (!deckInst || deckInst.owner !== active || deckInst.zone !== "deck") {
                deckInst = Object.values(state.cards).find(c => c && c.owner === active && c.zone === "deck") || null;
              }
              if (deckInst) {
                deckInst.zone = "hand";
                deckInst.faceDown = false;
                drawnCardId = deckInst.id;
              }
            }
          } else if (nextPhase === "refresh") {
            const pState = state.players[active];
            if (pState) {
              if (pState.trashCores > 0) {
                pState.reserve += pState.trashCores;
                pState.trashCores = 0;
              }
              if (pState.soulCoreZone === "trash") {
                pState.soulCoreZone = "reserve";
              }
            }
            for (const c of Object.values(state.cards)) {
              if (!c || c.controller !== active) continue;
              if (c.zone !== "field" && c.zone !== "god") continue;
              if (c.heavyExhausted) {
                c.heavyExhausted = false;
                c.exhausted = true;
              } else {
                c.exhausted = false;
              }
            }
          }
        }

        if (command.emitPhaseEvents) {
          emitPhaseStartEvents(state, catalog, nextPhase, active);
          runPostEffectSBA(state, catalog);
          commitStandby(state);
          if (!command.holdTriggers) {
            const drainOut = drainCurrentTriggerFrame(state, catalog, {
              interactiveOrder: Boolean(command.interactiveOrder),
              interactivePrompts: Boolean(command.interactivePrompts),
              interactiveBurst: Boolean(command.interactiveBurst),
              interactiveConfirm: Boolean(command.interactiveConfirm)
            });
            if (drainOut.status === "PENDING_PROMPT") return drainOut;
          }
        }

        const out = createActionOutcome({ status: "FULL" });
        out.phase = state.phase;
        if (skippedMainStep) out.skippedMainStep = true;
        if (drawnCardId) out.drawnCardId = drawnCardId;
        if (drawBlocked) out.drawBlocked = true;
        return out;
      }

      case "END_TURN": {
        const endedPlayer = state.activePlayer;
        if (!command.force) {
          const computed = computeBoardState(state, catalog);
          const perm = checkActionPermission(state, computed, { type: "END_TURN", player: endedPlayer });
          if (!perm.allowed) return createActionOutcome({ status: "CANCELLED" });
          if (state.phase === "attack") {
            const atkPerm = checkActionPermission(state, computed, { type: "END_ATTACK_STEP", player: endedPlayer });
            if (!atkPerm.allowed) return createActionOutcome({ status: "CANCELLED" });
          }
        }

        const rolloverOpts = {
          emitPhaseEvents: Boolean(command.emitPhaseEvents),
          holdTriggers: Boolean(command.holdTriggers),
          interactiveOrder: Boolean(command.interactiveOrder),
          interactivePrompts: Boolean(command.interactivePrompts),
          interactiveBurst: Boolean(command.interactiveBurst),
          interactiveConfirm: Boolean(command.interactiveConfirm)
        };

        if (command.emitEndPhaseEvents && state.phase !== "end") {
          if (state.phase === "attack") {
            state.v2.activeBattle = null;
            expireModifiers(state, "battle_end", endedPlayer);
          }
          if (state.phase === "main") {
            expireModifiers(state, "main_end", endedPlayer);
          }
          state.v2.usage.phase = {};
          state.phase = "end";
          emitPhaseStartEvents(state, catalog, "end", endedPlayer);
          runPostEffectSBA(state, catalog);
          commitStandby(state);
          if (!command.holdTriggers) {
            const drainOut = drainCurrentTriggerFrame(state, catalog, {
              interactiveOrder: Boolean(command.interactiveOrder),
              interactivePrompts: Boolean(command.interactivePrompts),
              interactiveBurst: Boolean(command.interactiveBurst),
              interactiveConfirm: Boolean(command.interactiveConfirm)
            });
            if (drainOut.status === "PENDING_PROMPT") {
              if (state.v2.pendingPrompt) {
                state.v2.pendingPrompt.continuation = state.v2.pendingPrompt.continuation || {};
                state.v2.pendingPrompt.continuation.finalizeEndTurn = rolloverOpts;
              }
              return drainOut;
            }
          }
        }

        return completeEndTurnRollover(state, catalog, rolloverOpts);
      }

      default: {
        const phase2Res = dispatchPhase2Command(state, command, catalog, pipelineHelpers);
        if (phase2Res !== null) return phase2Res;
        throw new Error(`EngineV2.dispatch: unknown command type "${command.type}"`);
      }
    }
  }
};
