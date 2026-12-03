/**
 * Battle Spirits Engine v2 — Strict Attack Step State Machine & Core BS Mechanics.
 *
 * Pure Headless JS, zero DOM, zero setTimeout, ZERO hardcoded card-number checks.
 * Covers:
 * - Attack Step: ATTACK_DECLARE -> ATTACK_TRIGGERS -> FLASH_1 (defender first)
 *   -> BLOCK_DECLARE -> BLOCK_TRIGGERS -> FLASH_2 (defender first)
 *   -> BP_COMPARE / LIFE -> BATTLE_END
 * - Manifest (顯現): unified hand/openhand, Count + Soul Core + donorPlan + post-SBA
 * - Advent / Contract Advent (煌臨 / 契約煌臨): inheritance + forced Brave detachment
 * - Tensei (轉醒): state continuity, anti-double-trigger, simultaneous exclusion, anti-dup Count
 * - Twin-Brave (異魔神): independent left/right slots + single-side detachment
 * - Ultimate (究極體): summonCondition validation + type isolation
 * - Burst (爆裂) & Mirage (幻境) & Openhand (手元區): strict zone isolation & single-card replacement
 */

import {
  createActionOutcome,
  isSpiritLikeType,
  isNexusLikeType
} from "./schema.js";
import {
  computeBoardState,
  lookupCatalogCard,
  checkActionPermission,
  canBraveAttachToHost
} from "./computed_state.js";

function otherPlayer(p) {
  return p === "p1" ? "p2" : "p1";
}

function getCardCatalog(cardInst, catalog) {
  if (!cardInst) return null;
  const num = cardInst.side === "B" && cardInst.bSideCatalogNumber
    ? cardInst.bSideCatalogNumber
    : cardInst.catalogNumber;
  return lookupCatalogCard(catalog, num) || lookupCatalogCard(catalog, cardInst.catalogNumber);
}

function isCardActiveOnField(state, cardId) {
  const inst = state.cards[cardId];
  if (!inst || inst.zone !== "field" || inst.isSoulState || inst.faceDown || inst.adventHostId) {
    return false;
  }
  return !(state.v2.standby.leaving || []).some(e => e.cardId === cardId);
}

function isCombatCapableType(type, inst) {
  if (isSpiritLikeType(type) || type === "Ultimate") return true;
  // Unattached standalone Brave (with cores, not attached to any host) can attack/block in BS
  if (type === "Brave" && !inst.braveHostId && !inst.leftHostId && !inst.rightHostId) return true;
  return false;
}

function validateFlashPriorityIfInAttack(state, player) {
  const b = state.v2.activeBattle;
  if (!b) return { ok: true, inFlash: false };
  if (b.step !== "FLASH_1" && b.step !== "FLASH_2") {
    return { ok: false, inFlash: false, reason: `not_in_flash_step:${b.step}` };
  }
  if (b.flashPriority !== player) {
    return { ok: false, inFlash: true, reason: "not_flash_priority_player" };
  }
  return { ok: true, inFlash: true };
}

function advanceFlashAfterAction(state, actor) {
  const b = state.v2.activeBattle;
  if (!b || (b.step !== "FLASH_1" && b.step !== "FLASH_2")) return;
  b.consecutivePasses = 0;
  b.flashPriority = otherPlayer(actor);
}

function isAdventTimingValid(state, player, timing) {
  if (!timing) return true;
  if (timing === "own_turn") return state.activePlayer === player;
  if (timing === "both_attack") return state.phase === "attack";
  if (timing === "own_attack") return state.phase === "attack" && state.activePlayer === player;
  if (timing === "opp_attack") return state.phase === "attack" && state.activePlayer !== player;
  return true;
}

function scriptPaysSelfCoresToSpace(node) {
  if (!node || typeof node !== "object") return false;
  if (Array.isArray(node)) return node.some(scriptPaysSelfCoresToSpace);
  if (
    node.op === "MOVE_CORES" &&
    (node.from?.card === "$self" || node.from === "$self") &&
    node.to?.zone === "space"
  ) {
    return true;
  }
  if (node.cost && scriptPaysSelfCoresToSpace(node.cost)) return true;
  if (Array.isArray(node.nodes) && node.nodes.length > 0 && scriptPaysSelfCoresToSpace(node.nodes[0])) {
    return true;
  }
  return false;
}

function matchesTargetQueryBasic(comp, query, controller) {
  if (!query || typeof query !== "object") return true;
  if (query.owner === "self" && comp.controller !== controller) return false;
  if (query.owner === "opponent" && comp.controller === controller) return false;
  if (Array.isArray(query.types) && query.types.length > 0) {
    const ok = query.types.some(t => {
      const tl = String(t).toLowerCase();
      const cl = comp.type.toLowerCase();
      return (
        tl === cl ||
        (tl === "spirit" && isSpiritLikeType(comp.type)) ||
        (tl === "nexus" && isNexusLikeType(comp.type)) ||
        ((tl === "god" || tl === "grandwalker") && comp.isGrandwalker)
      );
    });
    if (!ok) return false;
  }
  if (Array.isArray(query.colors) && query.colors.length > 0) {
    if (!query.colors.some(c => comp.colors.includes(c))) return false;
  }
  if (Array.isArray(query.families) && query.families.length > 0) {
    if (!query.families.some(f => comp.families.includes(f))) return false;
  }
  if (Array.isArray(query.nameIncludes) && query.nameIncludes.length > 0) {
    const names = [comp.name, ...comp.aliasNames];
    if (!query.nameIncludes.some(n => names.some(cn => cn.includes(n)))) return false;
  }
  const costVal = query.ignoreBraveCost ? comp.effectiveCostNoBrave : comp.combinedCost;
  if (typeof query.minCost === "number" && costVal < query.minCost) return false;
  if (typeof query.maxCost === "number" && costVal > query.maxCost) return false;
  if (typeof query.minCores === "number" && comp.cores < query.minCores) return false;
  if (typeof query.maxCores === "number" && comp.cores > query.maxCores) return false;
  if (typeof query.minBP === "number" && comp.effectiveBp < query.minBP) return false;
  if (typeof query.maxBP === "number" && comp.effectiveBp > query.maxBP) return false;
  return true;
}

/**
 * Pay Soul Core from player's current soulCoreZone to dest ("trash" | "card:<id>" | "reserve").
 * Validates Soul Core is NOT already in trash or removed!
 */
function paySoulCore(state, player, destZone = "trash", destCardId = null) {
  const p = state.players[player];
  if (!p) return { ok: false, reason: "player_not_found" };
  const cur = p.soulCoreZone || "reserve";
  if (cur === "trash" || cur === "removed") {
    return { ok: false, reason: "soul_core_unavailable" };
  }

  if (cur === "reserve") {
    // Reserve holds Soul Core; ensure no negative reserve
    if (p.reserve > 0) p.reserve -= 1;
  } else if (cur.startsWith("card:")) {
    const srcId = cur.slice(5);
    const srcInst = state.cards[srcId];
    if (!srcInst || !srcInst.hasSoulCore) {
      return { ok: false, reason: "soul_core_card_mismatch" };
    }
    srcInst.hasSoulCore = false;
    if (srcInst.cores > 0) srcInst.cores -= 1;
  } else {
    return { ok: false, reason: "invalid_soul_core_zone" };
  }

  if (destZone === "card" && destCardId && state.cards[destCardId]) {
    state.cards[destCardId].hasSoulCore = true;
    state.cards[destCardId].cores += 1;
    p.soulCoreZone = `card:${destCardId}`;
  } else if (destZone === "trash") {
    p.soulCoreZone = "trash";
    p.trashCores += 1;
  } else {
    p.soulCoreZone = "reserve";
    p.reserve += 1;
  }
  return { ok: true };
}

/**
 * Validate & apply a donorPlan moving cores from reserve / field cards onto a target card.
 * Atomic: validates all entries BEFORE mutating anything.
 */
function applyCoreDonorPlan(state, computed, player, destCardId, donorPlan, minRequiredCores = 0) {
  const p = state.players[player];
  const dest = state.cards[destCardId];
  if (!p || !dest) return { ok: false, reason: "invalid_dest", moved: 0 };

  if (!Array.isArray(donorPlan) || donorPlan.length === 0) {
    if (minRequiredCores <= 0) return { ok: true, moved: 0 };
    if (p.reserve < minRequiredCores) return { ok: false, reason: "insufficient_reserve", moved: 0 };
    p.reserve -= minRequiredCores;
    dest.cores += minRequiredCores;
    return { ok: true, moved: minRequiredCores };
  }

  let reserveUsed = 0;
  const cardUsed = new Map();
  let total = 0;

  for (const item of donorPlan) {
    const amt = Number(item.amount ?? 0);
    if (amt <= 0) return { ok: false, reason: "invalid_donor_amount", moved: 0 };
    if (item.source === "reserve" || item.zone === "reserve") {
      reserveUsed += amt;
      if (reserveUsed > p.reserve) return { ok: false, reason: "insufficient_reserve", moved: 0 };
    } else if (item.cardId) {
      const src = state.cards[item.cardId];
      if (!src || src.controller !== player || (src.zone !== "field" && src.zone !== "god")) {
        return { ok: false, reason: "invalid_donor_card", moved: 0 };
      }
      const perm = checkActionPermission(state, computed, { type: "MOVE_CORES_FROM_CARD", cardId: src.id, player });
      if (!perm.allowed) return { ok: false, reason: "donor_cores_locked", moved: 0 };
      const prev = cardUsed.get(src.id) || 0;
      if (prev + amt > src.cores) return { ok: false, reason: "insufficient_card_cores", moved: 0 };
      cardUsed.set(src.id, prev + amt);
    } else {
      return { ok: false, reason: "unknown_donor_source", moved: 0 };
    }
    total += amt;
  }

  if (total < minRequiredCores) {
    return { ok: false, reason: "below_min_maintain_core", moved: 0 };
  }

  if (reserveUsed > 0) p.reserve -= reserveUsed;
  for (const [cid, amt] of cardUsed.entries()) {
    state.cards[cid].cores -= amt;
  }
  dest.cores += total;
  return { ok: true, moved: total };
}

// ===========================================================================
// 1. STRICT ATTACK STEP STATE MACHINE
// ===========================================================================

export function computeUnblockedBattleDamage(state, computed, b) {
  if (!b || !b.attackerId) return { damage: 0, blockedReason: "no_attacker" };
  const attackerInst = state.cards[b.attackerId];
  const attackerComp = computed.cards[b.attackerId];
  if (!attackerComp) return { damage: 0, blockedReason: "no_attacker" };

  const rawDamage = b.lifeDamageOverride != null ? Number(b.lifeDamageOverride) : attackerComp.symbols;
  const defR = computed.players[b.defenderPlayer]?.restrictions || {};

  if (defR.selfLifeLocked || defR.opponentLifeLocked) {
    return { damage: 0, blockedReason: "life_locked" };
  }
  if (defR.immuneLifeLossBelowCost > 0 && attackerComp.combinedCost < defR.immuneLifeLossBelowCost) {
    return { damage: 0, blockedReason: "immuneLifeLossBelowCost" };
  }
  if (defR.lifeGuardExceptCost3to6 && (attackerComp.combinedCost < 3 || attackerComp.combinedCost > 6)) {
    return { damage: 0, blockedReason: "lifeGuardExceptCost3to6" };
  }
  if (defR.lifeGuardLowCore > 0) {
    const hasMai = Object.values(computed.cards).some(x =>
      x.controller === b.defenderPlayer &&
      !x.isStandbyLeaving &&
      !x.faceDown &&
      (x.zone === "field" || x.zone === "god") &&
      x.name.includes("ヴィオレ魔")
    );
    if ((attackerInst?.cores ?? 0) <= defR.lifeGuardLowCore || (hasMai && attackerComp.isBraved)) {
      return { damage: 0, blockedReason: "lifeGuardLowCore" };
    }
  }
  if (Array.isArray(defR.lifeGuardAttackerQueries) && defR.lifeGuardAttackerQueries.length > 0) {
    if (defR.lifeGuardAttackerQueries.some(q => matchesTargetQueryBasic(attackerComp, q, b.defenderPlayer))) {
      return { damage: 0, blockedReason: "lifeGuardAttackerQuery" };
    }
  }

  const capped = typeof defR.maxLifeLossPerAttack === "number"
    ? Math.min(rawDamage, defR.maxLifeLossPerAttack)
    : rawDamage;
  return { damage: Math.max(0, capped), blockedReason: null };
}

function shouldSendBpClashCoresToTrash(computed, winnerComp, winnerPlayer) {
  const rules = computed.players[winnerPlayer]?.restrictions?.bpClashCoresToTrashRules || [];
  for (const rule of rules) {
    if (rule === true) return true;
    if (rule && typeof rule === "object") {
      if (rule.winnerMonoColor) {
        if (
          winnerComp.colors.length === 1 &&
          winnerComp.colors[0] === rule.winnerMonoColor &&
          isSpiritLikeType(winnerComp.type)
        ) {
          return true;
        }
      } else {
        return true;
      }
    }
  }
  return false;
}

function finishBattleEnd(state, catalog, helpers, opts = {}) {
  const b = state.v2.activeBattle;
  if (!b) return createActionOutcome({ status: "NONE" });

  b.step = "BATTLE_END";
  helpers.emitEvent(state, catalog, {
    type: "AFTER_BATTLE_END",
    battleId: b.battleId,
    attackerId: b.attackerId,
    blockerId: b.blockerId,
    wasBlocked: b.wasBlocked,
    attackerPlayer: b.attackerPlayer,
    defenderPlayer: b.defenderPlayer,
    battleDestroyedIds: b.battleDestroyedIds.slice(),
    lifeDamaged: b.lifeDamaged,
    byOwner: b.attackerPlayer
  });

  const drainOut = helpers.drainCurrentTriggerFrame(state, catalog, {
    ...opts,
    afterBattleCleanup: true
  });
  if (drainOut.status === "PENDING_PROMPT") {
    const p = state.v2.pendingPrompt;
    if (p) {
      p.continuation = p.continuation || {};
      p.continuation.finalizeBattleEnd = true;
    }
    return drainOut;
  }

  const endAttackAfter = (state.v2.modifiers || []).some(
    m => m.lifetime === "battle" && m.modifier?.endAttackStepAfterBattle
  );
  state.v2.activeBattle = null;
  helpers.expireModifiers(state, "battle_end", state.activePlayer);
  if (endAttackAfter && state.phase === "attack") {
    state.phase = "end";
  }
  return createActionOutcome({ status: "FULL", actualCount: 1 });
}

function resolveBpCompareAndLife(state, catalog, helpers, opts = {}) {
  const b = state.v2.activeBattle;
  if (!b) return createActionOutcome({ status: "NONE" });

  b.step = "BP_COMPARE";
  b.pendingClashResolve = false;
  const computed = computeBoardState(state, catalog);
  const attackerActive = isCardActiveOnField(state, b.attackerId);

  if (!attackerActive) {
    return finishBattleEnd(state, catalog, helpers, opts);
  }

  const attackerComp = computed.cards[b.attackerId];

  if (b.wasBlocked) {
    // Classic BS rule: once a blocker was declared, even if the blocker left field during Flash 2,
    // the attack is STILL considered blocked -> NO life damage!
    const blockerActive = b.blockerId && isCardActiveOnField(state, b.blockerId);
    if (blockerActive) {
      if (b.noDestroyOverride || opts.noDestroyOverride) {
        b.lastClashOutcome = "NO_DESTROY";
        return finishBattleEnd(state, catalog, helpers, opts);
      }

      const blockerComp = computed.cards[b.blockerId];
      const atkBp = attackerComp.effectiveBp;
      const blkBp = blockerComp.effectiveBp;
      b.lastClashOutcome = atkBp > blkBp ? "ATTACKER_WIN" : (blkBp > atkBp ? "BLOCKER_WIN" : "TIE");

      const destroyBlocker = atkBp >= blkBp && !blockerComp.immunity.immuneBattleDestroy;
      const destroyAttacker = blkBp >= atkBp && !attackerComp.immunity.immuneBattleDestroy;

      const leaveReqs = [];
      if (destroyBlocker) {
        leaveReqs.push({
          cardId: b.blockerId,
          destZone: "trash",
          reason: "destroy",
          cause: "battle",
          byOwner: b.attackerPlayer,
          sourceCardId: b.attackerId,
          coresToTrash: shouldSendBpClashCoresToTrash(computed, attackerComp, b.attackerPlayer),
          interactiveConfirm: Boolean(opts.interactiveConfirm),
          interactivePrompts: Boolean(opts.interactivePrompts),
          interactiveOrder: Boolean(opts.interactiveOrder),
          interactiveBurst: Boolean(opts.interactiveBurst)
        });
      }
      if (destroyAttacker) {
        leaveReqs.push({
          cardId: b.attackerId,
          destZone: "trash",
          reason: "destroy",
          cause: "battle",
          byOwner: b.defenderPlayer,
          sourceCardId: b.blockerId,
          coresToTrash: shouldSendBpClashCoresToTrash(computed, blockerComp, b.defenderPlayer),
          interactiveConfirm: Boolean(opts.interactiveConfirm),
          interactivePrompts: Boolean(opts.interactivePrompts),
          interactiveOrder: Boolean(opts.interactiveOrder),
          interactiveBurst: Boolean(opts.interactiveBurst)
        });
      }

      for (let i = 0; i < leaveReqs.length; i++) {
        const res = helpers.requestCardLeaveField(state, catalog, leaveReqs[i]);
        if (res.pendingPrompt) {
          const p = state.v2.pendingPrompt;
          if (p) {
            p.continuation = p.continuation || {};
            if (i + 1 < leaveReqs.length) {
              p.continuation.pendingBattleTieDestroys = leaveReqs.slice(i + 1);
            }
            p.continuation.resumeBattleStep = "BATTLE_END";
          }
          return createActionOutcome({ status: "PENDING_PROMPT", prompt: state.v2.pendingPrompt });
        }
        if (res.enteredStandby) {
          b.battleDestroyedIds.push(leaveReqs[i].cardId);
          b.hasBoardMutation = true;
        }
      }

      const burnAmt = computed.players[b.attackerPlayer]?.restrictions?.sagittNovaClashBurn || 0;
      if (atkBp > blkBp && destroyBlocker && burnAmt > 0 && attackerComp.name.includes("超龍騎神グラン・サジット・ノヴァ")) {
        const burnRes = helpers.reduceLife(state, catalog, {
          player: b.defenderPlayer,
          amount: burnAmt,
          byOwner: b.attackerPlayer,
          sourceCardId: b.attackerId,
          cause: "effect",
          interactivePrompts: Boolean(opts.interactivePrompts),
          interactiveConfirm: Boolean(opts.interactiveConfirm),
          interactiveOrder: Boolean(opts.interactiveOrder),
          interactiveBurst: Boolean(opts.interactiveBurst)
        });
        if (burnRes.pendingPrompt) {
          const p = state.v2.pendingPrompt;
          if (p) {
            p.continuation = p.continuation || {};
            p.continuation.resumeBattleStep = "BATTLE_END";
          }
          return createActionOutcome({ status: "PENDING_PROMPT", prompt: state.v2.pendingPrompt });
        }
      }

      helpers.runPostEffectSBA(state, catalog);
      helpers.commitStandby(state);
      const drainOut = helpers.drainCurrentTriggerFrame(state, catalog, opts);
      if (drainOut.status === "PENDING_PROMPT") {
        const p = state.v2.pendingPrompt;
        if (p) {
          p.continuation = p.continuation || {};
          p.continuation.resumeBattleStep = "BATTLE_END";
        }
        return drainOut;
      }
    }
  } else {
    // Unblocked -> Life Reduction equal to attacker's symbols (respecting shields & maxLifeLossPerAttack!)
    const { damage: cappedDamage } = computeUnblockedBattleDamage(state, computed, b);
    const atkR = computed.players[b.attackerPlayer]?.restrictions || {};
    const extraBurnReq = (atkR.cost5AttackBurnOne && attackerComp.combinedCost >= 5)
      ? {
          player: b.defenderPlayer,
          amount: 1,
          byOwner: b.attackerPlayer,
          sourceCardId: b.attackerId,
          cause: "effect",
          interactivePrompts: Boolean(opts.interactivePrompts),
          interactiveConfirm: Boolean(opts.interactiveConfirm),
          interactiveOrder: Boolean(opts.interactiveOrder),
          interactiveBurst: Boolean(opts.interactiveBurst)
        }
      : null;

    if (cappedDamage > 0) {
      const lifeRes = helpers.reduceLife(state, catalog, {
        player: b.defenderPlayer,
        amount: cappedDamage,
        byOwner: b.attackerPlayer,
        sourceCardId: b.attackerId,
        cause: "battle",
        interactivePrompts: Boolean(opts.interactivePrompts),
        interactiveConfirm: Boolean(opts.interactiveConfirm),
        interactiveOrder: Boolean(opts.interactiveOrder),
        interactiveBurst: Boolean(opts.interactiveBurst)
      });
      if (lifeRes.pendingPrompt) {
        const p = state.v2.pendingPrompt;
        if (p) {
          p.continuation = p.continuation || {};
          if (extraBurnReq) p.continuation.onAfterLifeReducedBattleBurn = extraBurnReq;
          p.continuation.resumeBattleStep = "BATTLE_END";
        }
        return createActionOutcome({ status: "PENDING_PROMPT", prompt: state.v2.pendingPrompt });
      }
      if (lifeRes.actual > 0) {
        b.lifeDamaged = true;
        b.hasBoardMutation = true;
        if (extraBurnReq) {
          const burnRes = helpers.reduceLife(state, catalog, extraBurnReq);
          if (burnRes.pendingPrompt) {
            const p = state.v2.pendingPrompt;
            if (p) {
              p.continuation = p.continuation || {};
              p.continuation.resumeBattleStep = "BATTLE_END";
            }
            return createActionOutcome({ status: "PENDING_PROMPT", prompt: state.v2.pendingPrompt });
          }
        }
      }
      helpers.runPostEffectSBA(state, catalog);
      helpers.commitStandby(state);
      const drainOut = helpers.drainCurrentTriggerFrame(state, catalog, opts);
      if (drainOut.status === "PENDING_PROMPT") {
        const p = state.v2.pendingPrompt;
        if (p) {
          p.continuation = p.continuation || {};
          p.continuation.resumeBattleStep = "BATTLE_END";
        }
        return drainOut;
      }
    }
  }

  return finishBattleEnd(state, catalog, helpers, opts);
}

export function resumeBattleContinuation(state, catalog, helpers, cont, opts = {}) {
  if (!cont) return null;
  if (cont.finalizeBattleEnd) {
    state.v2.activeBattle = null;
    helpers.expireModifiers(state, "battle_end", state.activePlayer);
    return createActionOutcome({ status: "FULL" });
  }
  if (!state.v2.activeBattle) return null;
  const b = state.v2.activeBattle;

  if (cont.resumeBattleStep === "FLASH_1") {
    if (!isCardActiveOnField(state, b.attackerId)) {
      return finishBattleEnd(state, catalog, helpers, opts);
    }
    b.step = "FLASH_1";
    b.flashPriority = b.defenderPlayer;
    b.consecutivePasses = 0;
    return createActionOutcome({ status: "FULL" });
  }
  if (cont.resumeBattleStep === "FLASH_2") {
    b.step = "FLASH_2";
    b.flashPriority = b.defenderPlayer;
    b.consecutivePasses = 0;
    return createActionOutcome({ status: "FULL" });
  }
  if (cont.resumeBattleStep === "BATTLE_END") {
    return finishBattleEnd(state, catalog, helpers, opts);
  }
  return null;
}

// ===========================================================================
// 2. ULTIMATE SUMMON CONDITION VALIDATOR
// ===========================================================================

export function checkUltimateSummonCondition(state, computed, player, cond) {
  if (!cond || typeof cond !== "object") return { ok: true, reason: null };

  // Check own active Spirits / Ultimates / Nexus on field
  const ownField = Object.values(computed.cards).filter(c =>
    c.controller === player &&
    (c.zone === "field" || c.zone === "god") &&
    !c.isStandbyLeaving &&
    !c.isSoulState &&
    !c.faceDown &&
    !c.adventHostId
  );

  if (typeof cond.ownSpiritMin === "number") {
    const matchingSpirits = ownField.filter(c => {
      if (!isSpiritLikeType(c.type)) return false;
      if (Array.isArray(cond.colors) && cond.colors.length > 0 && !cond.colors.some(col => c.colors.includes(col))) return false;
      if (Array.isArray(cond.families) && cond.families.length > 0 && !cond.families.some(f => c.families.includes(f))) return false;
      if (typeof cond.minCost === "number" && c.combinedCost < cond.minCost) return false;
      return true;
    });
    if (matchingSpirits.length < cond.ownSpiritMin) {
      return { ok: false, reason: "summon_condition_own_spirit_unmet" };
    }
  }

  if (typeof cond.maxLife === "number" && (state.players[player]?.life ?? 5) > cond.maxLife) {
    return { ok: false, reason: "summon_condition_max_life_unmet" };
  }
  if (typeof cond.minLife === "number" && (state.players[player]?.life ?? 5) < cond.minLife) {
    return { ok: false, reason: "summon_condition_min_life_unmet" };
  }
  if (typeof cond.minCount === "number" && (state.players[player]?.count ?? 0) < cond.minCount) {
    return { ok: false, reason: "summon_condition_min_count_unmet" };
  }

  return { ok: true, reason: null };
}

// ===========================================================================
// 3. COMMAND DISPATCHER FOR PHASE 2 BATTLE & CORE MECHANICS
// ===========================================================================

export function dispatchPhase2Command(state, command, catalog, helpers) {
  const triggerOpts = {
    interactiveOrder: Boolean(command.interactiveOrder),
    interactivePrompts: Boolean(command.interactivePrompts),
    interactiveBurst: Boolean(command.interactiveBurst),
    interactiveConfirm: Boolean(command.interactiveConfirm)
  };

  switch (command.type) {
    // -----------------------------------------------------------------------
    // Attack Step State Machine
    // -----------------------------------------------------------------------
    case "DECLARE_ATTACK": {
      const player = command.player || state.activePlayer;
      if (state.phase !== "attack") return createActionOutcome({ status: "CANCELLED" });
      if (player !== state.activePlayer) return createActionOutcome({ status: "CANCELLED" });
      if (state.v2.activeBattle) return createActionOutcome({ status: "CANCELLED" });

      const inst = state.cards[command.attackerId];
      if (!inst || !isCardActiveOnField(state, command.attackerId)) {
        return createActionOutcome({ status: "CANCELLED" });
      }
      if (inst.controller !== player || inst.exhausted) {
        return createActionOutcome({ status: "CANCELLED" });
      }

      const computed = computeBoardState(state, catalog);
      const comp = computed.cards[command.attackerId];
      if (!comp || !isCombatCapableType(comp.type, inst)) {
        return createActionOutcome({ status: "CANCELLED" });
      }

      const perm = checkActionPermission(state, computed, { type: "ATTACK", player, cardId: command.attackerId });
      if (!perm.allowed) return createActionOutcome({ status: "CANCELLED" });

      const defender = otherPlayer(player);
      const battleId = helpers.nextEventId(state);

      inst.exhausted = true;
      state.v2.activeBattle = {
        battleId,
        step: "ATTACK_DECLARE",
        attackerPlayer: player,
        defenderPlayer: defender,
        attackerId: command.attackerId,
        blockerId: null,
        secondaryBlockerId: null,
        wasBlocked: false,
        flashPriority: null,
        consecutivePasses: 0,
        battleDestroyedIds: [],
        lifeDamaged: false,
        hasBoardMutation: false,
        hadBattleTriggers: false,
        lifeDamageOverride: null,
        noDestroyOverride: false,
        lastClashOutcome: null,
        pendingClashResolve: false
      };

      helpers.emitEvent(state, catalog, {
        type: "AFTER_ATTACK_DECLARE",
        battleId,
        cardId: command.attackerId,
        attackerId: command.attackerId,
        byOwner: player,
        byOwnEffect: false,
        cause: "attack",
        sourceCardId: command.attackerId
      });

      const topFrame = state.v2.triggerFrames?.[state.v2.triggerFrames.length - 1];
      if (topFrame && (topFrame.tier1Burst.length || topFrame.tier2Immediate.length || topFrame.tier3Normal.length)) {
        state.v2.activeBattle.hadBattleTriggers = true;
        state.v2.activeBattle.hasBoardMutation = true;
      }

      state.v2.activeBattle.step = "ATTACK_TRIGGERS";
      helpers.runPostEffectSBA(state, catalog);
      helpers.commitStandby(state);

      if (!command.holdTriggers) {
        const drainOut = helpers.drainCurrentTriggerFrame(state, catalog, triggerOpts);
        if (drainOut.status === "PENDING_PROMPT") {
          const p = state.v2.pendingPrompt;
          if (p) {
            p.continuation = p.continuation || {};
            p.continuation.resumeBattleStep = "FLASH_1";
          }
          return drainOut;
        }
      }

      if (!isCardActiveOnField(state, state.v2.activeBattle.attackerId)) {
        return finishBattleEnd(state, catalog, helpers, triggerOpts);
      }

      // Enter FLASH_1 — strictly DEFENDER priority first!
      state.v2.activeBattle.step = "FLASH_1";
      state.v2.activeBattle.flashPriority = defender;
      state.v2.activeBattle.consecutivePasses = 0;

      return createActionOutcome({ status: "FULL", requestedCount: 1, actualCount: 1, affectedIds: [command.attackerId] });
    }

    case "PASS_FLASH": {
      const b = state.v2.activeBattle;
      const player = command.player;
      if (!b || (b.step !== "FLASH_1" && b.step !== "FLASH_2")) {
        return createActionOutcome({ status: "CANCELLED" });
      }
      if (player !== b.flashPriority) {
        return createActionOutcome({ status: "CANCELLED" });
      }

      b.consecutivePasses += 1;
      if (b.consecutivePasses < 2) {
        b.flashPriority = otherPlayer(player);
        return createActionOutcome({ status: "FULL", actualCount: 1 });
      }

      // Both players passed consecutively!
      b.flashPriority = null;
      b.consecutivePasses = 0;

      if (b.step === "FLASH_1") {
        if (!isCardActiveOnField(state, b.attackerId)) {
          return finishBattleEnd(state, catalog, helpers, triggerOpts);
        }
        b.step = "BLOCK_DECLARE";
        return createActionOutcome({ status: "FULL", actualCount: 1 });
      }

      // FLASH_2 complete -> BP Compare & Battle End (or deferred animation preview)
      if (command.deferResolve && b.wasBlocked && b.blockerId && isCardActiveOnField(state, b.blockerId)) {
        const computed = computeBoardState(state, catalog);
        const atkBp = computed.cards[b.attackerId]?.effectiveBp ?? 0;
        const blkBp = computed.cards[b.blockerId]?.effectiveBp ?? 0;
        const outcome = command.noDestroyOverride
          ? "NO_DESTROY"
          : (atkBp > blkBp ? "ATTACKER_WIN" : (blkBp > atkBp ? "BLOCKER_WIN" : "TIE"));
        b.step = "BP_COMPARE";
        b.lastClashOutcome = outcome;
        b.pendingClashResolve = true;
        return {
          ...createActionOutcome({ status: "FULL", actualCount: 1 }),
          pendingAnimation: "battleClash",
          outcome,
          attackerId: b.attackerId,
          blockerId: b.blockerId
        };
      }
      return resolveBpCompareAndLife(state, catalog, helpers, triggerOpts);
    }

    case "SKIP_FLASH": {
      const b = state.v2.activeBattle;
      if (!b || (b.step !== "FLASH_1" && b.step !== "FLASH_2")) {
        return createActionOutcome({ status: "CANCELLED" });
      }
      b.flashPriority = null;
      b.consecutivePasses = 0;
      if (b.step === "FLASH_1") {
        if (!isCardActiveOnField(state, b.attackerId)) {
          return finishBattleEnd(state, catalog, helpers, triggerOpts);
        }
        b.step = "BLOCK_DECLARE";
        return createActionOutcome({ status: "FULL", actualCount: 1 });
      }
      if (command.deferResolve && b.wasBlocked && b.blockerId && isCardActiveOnField(state, b.blockerId)) {
        const computed = computeBoardState(state, catalog);
        const atkBp = computed.cards[b.attackerId]?.effectiveBp ?? 0;
        const blkBp = computed.cards[b.blockerId]?.effectiveBp ?? 0;
        const outcome = command.noDestroyOverride
          ? "NO_DESTROY"
          : (atkBp > blkBp ? "ATTACKER_WIN" : (blkBp > atkBp ? "BLOCKER_WIN" : "TIE"));
        b.step = "BP_COMPARE";
        b.lastClashOutcome = outcome;
        b.pendingClashResolve = true;
        return {
          ...createActionOutcome({ status: "FULL", actualCount: 1 }),
          pendingAnimation: "battleClash",
          outcome,
          attackerId: b.attackerId,
          blockerId: b.blockerId
        };
      }
      return resolveBpCompareAndLife(state, catalog, helpers, triggerOpts);
    }

    case "RESOLVE_BATTLE_CLASH": {
      const b = state.v2.activeBattle;
      if (!b || !b.wasBlocked) {
        return createActionOutcome({ status: "CANCELLED" });
      }
      if (command.noDestroyOverride) b.noDestroyOverride = true;
      return resolveBpCompareAndLife(state, catalog, helpers, {
        ...triggerOpts,
        noDestroyOverride: Boolean(command.noDestroyOverride || b.noDestroyOverride)
      });
    }

    case "ADJUST_BATTLE_DAMAGE": {
      const b = state.v2.activeBattle;
      if (!b) return createActionOutcome({ status: "CANCELLED" });
      b.lifeDamageOverride = Math.max(0, Math.min(20, Number(command.amount ?? 0)));
      return createActionOutcome({ status: "FULL", actualCount: 1 });
    }

    case "CANCEL_BATTLE": {
      const b = state.v2.activeBattle;
      if (!b) return createActionOutcome({ status: "NONE" });
      const atkInst = state.cards[b.attackerId];
      const canRevertUpright = !b.hasBoardMutation && !b.wasBlocked && !b.hadBattleTriggers;
      if (atkInst && (canRevertUpright || command.forceRevert)) {
        atkInst.exhausted = false;
      }
      state.v2.activeBattle = null;
      helpers.expireModifiers(state, "battle_end", state.activePlayer);
      return createActionOutcome({ status: "FULL", actualCount: 1 });
    }

    case "USE_FLASH": {
      const player = command.player || state.activePlayer;
      const flashCheck = validateFlashPriorityIfInAttack(state, player);
      if (!flashCheck.ok) {
        return createActionOutcome({ status: "CANCELLED" });
      }
      if (!flashCheck.inFlash && !(state.phase === "main" && state.activePlayer === player)) {
        return createActionOutcome({ status: "CANCELLED" });
      }

      // Direct inline effect (used in unit tests)
      if (command.effect) {
        const out = helpers.executeEffectCommand(state, {
          ...command,
          type: "EXECUTE_EFFECT",
          owner: player,
          cause: "flash"
        }, catalog);
        if (out.status === "CANCELLED" || out.status === "NONE") return out;
        if (out.status === "PENDING_PROMPT") {
          if (state.v2.pendingPrompt) {
            state.v2.pendingPrompt.continuation = state.v2.pendingPrompt.continuation || {};
            state.v2.pendingPrompt.continuation.finalizeFlash = { player };
          }
          return out;
        }
        if (state.v2.activeBattle) state.v2.activeBattle.hasBoardMutation = true;
        advanceFlashAfterAction(state, player);
        return out;
      }

      const cardId = command.sourceCardId || command.cardId;
      const inst = cardId ? state.cards[cardId] : null;
      if (!inst || (inst.controller !== player && inst.owner !== player)) {
        return createActionOutcome({ status: "CANCELLED" });
      }

      const computed = computeBoardState(state, catalog);
      const comp = computed.cards[cardId];
      const sourceZone = command.sourceZone || inst.zone;

      if (sourceZone === "hand") {
        const handPerm = checkActionPermission(state, computed, { type: "USE_FROM_HAND", player });
        if (!handPerm.allowed) return createActionOutcome({ status: "CANCELLED" });
      }
      if (comp?.restrictions?.cannotBeUsed) {
        return createActionOutcome({ status: "CANCELLED" });
      }

      const cat = getCardCatalog(inst, catalog);
      const cardEffects = Array.isArray(cat?.effects) ? cat.effects : [];
      const inFieldOrGod = sourceZone === "field" || sourceZone === "god";
      const effLvForCheck = inst.adventHostId ? (computed.cards[inst.adventHostId]?.effectiveLv ?? 0) : (comp?.effectiveLv ?? 0);

      let chosenEffect = null;
      let chosenEffectIndex = command.effectIndex ?? null;

      if (chosenEffectIndex == null) {
        const eligible = [];
        cardEffects.forEach((ef, idx) => {
          if (ef.kind !== "TRIGGERED" || !ef.script) return;
          if (!Array.isArray(ef.events) || !ef.events.includes("FLASH_WINDOW")) return;
          const act = ef.activation || {};
          if (sourceZone === "hand") {
            if (!act.fromHandAccel && !act.fromHandChange && !act.fromHandFlash) return;
            if (act.fromHandAccel) {
              const mPerm = checkActionPermission(state, computed, { type: "USE_MAGIC", player, cardId, fromZone: "hand" });
              if (!mPerm.allowed) return;
            }
          } else if (sourceZone === "openhand") {
            if (!act.fromOpenhand && !act.fromOpenhandMagic) return;
          } else if (sourceZone === "trash") {
            if (!act.fromTrashFlash && !act.fromTrash) return;
          } else if (inFieldOrGod) {
            if (act.fromHandAccel || act.fromHandChange || act.fromHandFlash || act.fromTrashFlash) return;
            if (inst.faceDown) return;
            if (inst.isSoulState && !act.fromSoulState) return;
            if (inst.adventHostId && !act.fromAdventSource) return;
            if (!inst.isSoulState && Number(ef.minLv ?? 0) > 0 && effLvForCheck < Number(ef.minLv)) return;
            if (ef.conditions?.requireBrave && !comp?.isBraved) return;
          } else {
            return;
          }
          if (ef.phaseOwner === "self" && state.activePlayer !== player) return;
          if (ef.phaseOwner === "opponent" && state.activePlayer === player) return;
          eligible.push({ ef, idx });
        });

        if (eligible.length === 0) return createActionOutcome({ status: "CANCELLED" });

        if (eligible.length > 1 && (command.interactivePrompts || command.interactiveConfirm)) {
          state.v2.pendingPrompt = {
            promptId: `prompt_${state.v2.nextPromptId++}`,
            type: "CHOOSE_OPTION",
            player,
            visibility: sourceZone === "hand" ? "owner_only" : "public",
            optional: true,
            text: `「${cat?.name || inst.catalogNumber}」選擇發動 Flash 效果`,
            options: eligible.map((item, i) => ({
              index: i,
              effectIndex: item.idx,
              text: `${item.ef.header || "Flash"}：${item.ef.text || ""}`
            })),
            continuation: {
              mode: "FLASH_EFFECT_CHOICE",
              flashCommand: { ...command, sourceCardId: cardId, sourceZone }
            }
          };
          return createActionOutcome({ status: "PENDING_PROMPT", prompt: state.v2.pendingPrompt });
        }

        chosenEffect = eligible[0].ef;
        chosenEffectIndex = eligible[0].idx;
      } else {
        chosenEffect = cardEffects[chosenEffectIndex] || null;
      }

      if (!chosenEffect || !chosenEffect.script) return createActionOutcome({ status: "NONE" });

      if (Boolean(command.interactiveConfirm || chosenEffect.activation?.requireConfirm) && !command.confirmed) {
        state.v2.pendingPrompt = {
          promptId: `prompt_${state.v2.nextPromptId++}`,
          type: "CONFIRM_EFFECT",
          subType: "FLASH",
          player,
          visibility: sourceZone === "hand" ? "owner_only" : "public",
          optional: true,
          mandatory: false,
          cardId: inst.id,
          cardName: cat?.name || inst.catalogNumber,
          header: chosenEffect.header || "⚡ Flash 效果",
          text: chosenEffect.text || chosenEffect.script?.text || `確認發動「${cat?.name || inst.catalogNumber}」的 Flash 效果？`,
          continuation: {
            flashCommand: { ...command, sourceCardId: cardId, sourceZone, effectIndex: chosenEffectIndex }
          }
        };
        return createActionOutcome({ status: "PENDING_PROMPT", prompt: state.v2.pendingPrompt });
      }

      const out = helpers.executeEffectCommand(state, {
        ...command,
        type: "EXECUTE_EFFECT",
        sourceCardId: cardId,
        effectIndex: chosenEffectIndex,
        effect: chosenEffect,
        owner: player,
        sourceType: comp?.type || cat?.type || "Spirit",
        cause: "flash"
      }, catalog);
      if (out.status === "CANCELLED" || out.status === "NONE") return out;
      if (out.status === "PENDING_PROMPT") {
        if (state.v2.pendingPrompt) {
          state.v2.pendingPrompt.continuation = state.v2.pendingPrompt.continuation || {};
          state.v2.pendingPrompt.continuation.finalizeFlash = { player };
        }
        return out;
      }
      if (state.v2.activeBattle) state.v2.activeBattle.hasBoardMutation = true;
      advanceFlashAfterAction(state, player);
      return out;
    }

    case "DECLARE_BLOCK": {
      const b = state.v2.activeBattle;
      const player = command.player || b?.defenderPlayer;
      if (!b || b.step !== "BLOCK_DECLARE" || player !== b.defenderPlayer) {
        return createActionOutcome({ status: "CANCELLED" });
      }

      const inst = state.cards[command.blockerId];
      if (!inst || !isCardActiveOnField(state, command.blockerId)) {
        return createActionOutcome({ status: "CANCELLED" });
      }
      if (inst.controller !== player || inst.heavyExhausted) {
        return createActionOutcome({ status: "CANCELLED" });
      }

      let computed = computeBoardState(state, catalog);
      let comp = computed.cards[command.blockerId];
      if (!comp || !isCombatCapableType(comp.type, inst)) {
        return createActionOutcome({ status: "CANCELLED" });
      }
      if (inst.exhausted && !comp.restrictions?.canBlockExhausted) {
        return createActionOutcome({ status: "CANCELLED" });
      }

      const perm = checkActionPermission(state, computed, {
        type: "BLOCK",
        player,
        cardId: command.blockerId,
        attackerId: b.attackerId
      });
      if (!perm.allowed) return createActionOutcome({ status: "CANCELLED" });

      // Block Tax: e.g. 天魔王ゴッド・ゼクス (return N own Spirits to deck_bottom before blocking)
      const taxN = computed.players[player]?.restrictions?.blockTaxReturnSpirit || 0;
      if (taxN > 0 && !command.blockTaxPaid) {
        const ownSpirits = Object.values(computed.cards).filter(c =>
          c.controller === player &&
          c.zone === "field" &&
          !c.isStandbyLeaving &&
          !c.faceDown &&
          !c.isSoulState &&
          !c.adventHostId &&
          isSpiritLikeType(c.type)
        );
        if (ownSpirits.length < taxN) {
          return createActionOutcome({ status: "CANCELLED" });
        }
        if (Array.isArray(command.taxReturnCardIds) && command.taxReturnCardIds.length >= taxN) {
          // Paid via explicit command payload
        } else if (command.interactivePrompts) {
          state.v2.pendingPrompt = {
            promptId: `prompt_${state.v2.nextPromptId++}`,
            type: "SELECT_CARDS",
            player,
            visibility: "public",
            optional: true,
            minSelect: taxN,
            maxSelect: taxN,
            count: taxN,
            text: `防禦條件：須將自己 ${taxN} 張 Spirit 返回卡組底才可進行防禦`,
            candidates: ownSpirits.map(c => ({ cardId: c.id, name: c.name, zone: c.zone, owner: c.controller })),
            continuation: {
              mode: "BLOCK_TAX",
              blockCommand: { ...command }
            }
          };
          return createActionOutcome({ status: "PENDING_PROMPT", prompt: state.v2.pendingPrompt });
        } else {
          return createActionOutcome({ status: "CANCELLED" });
        }
      }

      if (taxN > 0 && Array.isArray(command.taxReturnCardIds) && command.taxReturnCardIds.length > 0) {
        for (const tid of command.taxReturnCardIds.slice(0, taxN)) {
          helpers.requestCardLeaveField(state, catalog, {
            cardId: tid,
            destZone: "deck_bottom",
            reason: "bounce",
            cause: "cost",
            byOwner: player,
            sourceCardId: b.attackerId
          });
        }
        helpers.runPostEffectSBA(state, catalog);
        helpers.commitStandby(state);
        b.hasBoardMutation = true;
        if (!isCardActiveOnField(state, command.blockerId)) {
          return createActionOutcome({ status: "CANCELLED" });
        }
        computed = computeBoardState(state, catalog);
        comp = computed.cards[command.blockerId];
      }

      // Double Block Required (e.g. 【激暴風:2】)
      const attackerComp = computed.cards[b.attackerId];
      const needDoubleBlock = Boolean(
        attackerComp?.restrictions?.doubleBlockRequired ||
        computed.players[player]?.restrictions?.doubleBlockRequired
      );
      if (needDoubleBlock) {
        if (!command.secondaryBlockerId) {
          const otherEligible = Object.values(computed.cards).filter(c => {
            if (c.id === command.blockerId || c.controller !== player) return false;
            const cInst = state.cards[c.id];
            if (!cInst || !isCardActiveOnField(state, c.id) || cInst.heavyExhausted) return false;
            if (!isCombatCapableType(c.type, cInst)) return false;
            if (cInst.exhausted && !c.restrictions?.canBlockExhausted) return false;
            return checkActionPermission(state, computed, {
              type: "BLOCK",
              player,
              cardId: c.id,
              attackerId: b.attackerId
            }).allowed;
          });
          if (otherEligible.length === 0) {
            return createActionOutcome({ status: "CANCELLED" });
          }
          if (command.interactivePrompts) {
            state.v2.pendingPrompt = {
              promptId: `prompt_${state.v2.nextPromptId++}`,
              type: "SELECT_CARDS",
              player,
              visibility: "public",
              optional: true,
              minSelect: 1,
              maxSelect: 1,
              count: 1,
              text: "雙體防禦效果：請選擇第 2 張一併疲勞進行阻擋的 Spirit（僅與主防禦者進行 BP 戰鬥）",
              candidates: otherEligible.map(c => ({ cardId: c.id, name: c.name, zone: c.zone, owner: c.controller })),
              continuation: {
                mode: "DOUBLE_BLOCK_SECOND",
                blockCommand: { ...command, blockTaxPaid: true }
              }
            };
            return createActionOutcome({ status: "PENDING_PROMPT", prompt: state.v2.pendingPrompt });
          }
          return createActionOutcome({ status: "CANCELLED" });
        }
        const secInst = state.cards[command.secondaryBlockerId];
        if (!secInst || secInst.id === command.blockerId || !isCardActiveOnField(state, secInst.id) || secInst.controller !== player || secInst.heavyExhausted) {
          return createActionOutcome({ status: "CANCELLED" });
        }
        secInst.exhausted = true;
        b.secondaryBlockerId = secInst.id;
      }

      inst.exhausted = true;
      b.blockerId = command.blockerId;
      b.wasBlocked = true;
      b.hasBoardMutation = true;

      helpers.emitEvent(state, catalog, {
        type: "AFTER_BLOCK_DECLARE",
        battleId: b.battleId,
        cardId: command.blockerId,
        blockerId: command.blockerId,
        attackerId: b.attackerId,
        byOwner: player,
        byOwnEffect: false,
        cause: "block",
        sourceCardId: command.blockerId
      });
      helpers.emitEvent(state, catalog, {
        type: "AFTER_SELF_BLOCKED",
        battleId: b.battleId,
        cardId: b.attackerId,
        attackerId: b.attackerId,
        blockerId: command.blockerId,
        owner: b.attackerPlayer,
        byOwner: player,
        byOwnEffect: false,
        cause: "block",
        sourceCardId: command.blockerId
      });
      helpers.emitEvent(state, catalog, {
        type: "AFTER_ALLY_BLOCKED",
        battleId: b.battleId,
        cardId: b.attackerId,
        attackerId: b.attackerId,
        blockerId: command.blockerId,
        owner: b.attackerPlayer,
        byOwner: player,
        byOwnEffect: false,
        cause: "block",
        sourceCardId: command.blockerId
      });

      b.step = "BLOCK_TRIGGERS";
      helpers.runPostEffectSBA(state, catalog);
      helpers.commitStandby(state);

      if (!command.holdTriggers) {
        const drainOut = helpers.drainCurrentTriggerFrame(state, catalog, triggerOpts);
        if (drainOut.status === "PENDING_PROMPT") {
          const p = state.v2.pendingPrompt;
          if (p) {
            p.continuation = p.continuation || {};
            p.continuation.resumeBattleStep = "FLASH_2";
          }
          return drainOut;
        }
      }

      // Enter FLASH_2 — strictly DEFENDER priority first!
      b.step = "FLASH_2";
      b.flashPriority = b.defenderPlayer;
      b.consecutivePasses = 0;

      return createActionOutcome({ status: "FULL", requestedCount: 1, actualCount: 1, affectedIds: [command.blockerId] });
    }

    case "DECLINE_BLOCK": {
      const b = state.v2.activeBattle;
      const player = command.player || b?.defenderPlayer;
      if (!b || b.step !== "BLOCK_DECLARE" || player !== b.defenderPlayer) {
        return createActionOutcome({ status: "CANCELLED" });
      }
      b.blockerId = null;
      b.wasBlocked = false;
      // Unblocked skips FLASH_2 and goes straight to BP_COMPARE / Life Reduction -> BATTLE_END!
      return resolveBpCompareAndLife(state, catalog, helpers, triggerOpts);
    }

    case "END_ATTACK_STEP": {
      const player = command.player || state.activePlayer;
      const computed = computeBoardState(state, catalog);
      const perm = checkActionPermission(state, computed, { type: "END_ATTACK_STEP", player });
      if (!perm.allowed) return createActionOutcome({ status: "CANCELLED" });
      state.v2.activeBattle = null;
      helpers.expireModifiers(state, "battle_end", state.activePlayer);
      state.phase = "end";
      return createActionOutcome({ status: "FULL", actualCount: 1 });
    }

    // -----------------------------------------------------------------------
    // Core BS Mechanic: 【顯現】(MANIFEST)
    // -----------------------------------------------------------------------
    case "MANIFEST": {
      const player = command.player || state.activePlayer;
      const inst = state.cards[command.cardId];
      if (!inst || inst.owner !== player) return createActionOutcome({ status: "CANCELLED" });
      if (inst.zone !== "hand" && inst.zone !== "openhand") return createActionOutcome({ status: "CANCELLED" });

      // Flash priority check if inside activeBattle
      const flashCheck = validateFlashPriorityIfInAttack(state, player);
      if (!flashCheck.ok) return createActionOutcome({ status: "CANCELLED" });

      const computed = computeBoardState(state, catalog);
      const comp = computed.cards[command.cardId];
      const cat = getCardCatalog(inst, catalog);

      // Layer 5 checks
      const sumPerm = checkActionPermission(state, computed, { type: "SUMMON", player, cardId: command.cardId });
      if (!sumPerm.allowed) return createActionOutcome({ status: "CANCELLED" });
      if (inst.zone === "hand") {
        const handPerm = checkActionPermission(state, computed, { type: "USE_FROM_HAND", player, cardId: command.cardId });
        if (!handPerm.allowed) return createActionOutcome({ status: "CANCELLED" });
      } else {
        const ohPerm = checkActionPermission(state, computed, { type: "USE_FROM_OPENHAND", player, cardId: command.cardId });
        if (!ohPerm.allowed) return createActionOutcome({ status: "CANCELLED" });
      }

      // Find Manifest ADVENT_RULE effect
      const advEf = (cat?.effects || []).find(
        e => e.kind === "ADVENT_RULE" && e.adventSpec?.adventType === "manifest"
      );
      if (!advEf) return createActionOutcome({ status: "CANCELLED" });

      // Check Count threshold (fixes legacy AST path skipping Count check!)
      const minCount = Number(advEf.conditions?.minCount ?? 0);
      if ((state.players[player]?.count ?? 0) < minCount) {
        return createActionOutcome({ status: "CANCELLED" });
      }

      // Check timing (own_turn / both_attack / own_attack / opp_attack)
      if (!command.ignoreTiming && !isAdventTimingValid(state, player, advEf.timing)) {
        return createActionOutcome({ status: "CANCELLED" });
      }

      // Check Soul Core payment (fixes legacy AST path skipping Soul Core check!)
      const spec = advEf.adventSpec || {};
      const freeSoulMet = typeof spec.freeSoulAtMinCount === "number" && (state.players[player]?.count ?? 0) >= spec.freeSoulAtMinCount;
      const needsSoulPay = spec.paySoulCore !== false && !(command.useFreeSoul && freeSoulMet);

      // Check god core cost if manifestGodCoreCost specified
      const godCost = Number(spec.manifestGodCoreCost ?? 0);
      const selectedGodId = command.godCardId || null;
      if (godCost > 0) {
        if (selectedGodId) {
          const gComp = computed.cards[selectedGodId];
          if (
            !gComp || gComp.controller !== player || gComp.zone !== "god" ||
            gComp.isStandbyLeaving || gComp.cores < godCost ||
            (advEf.targetQuery && !matchesTargetQueryBasic(gComp, advEf.targetQuery, player))
          ) {
            return createActionOutcome({ status: "CANCELLED" });
          }
        } else {
          const gods = Object.values(computed.cards).filter(
            c => c.controller === player && c.isGrandwalker && c.zone === "god" && !c.isStandbyLeaving && c.cores > 0 &&
              (!advEf.targetQuery || matchesTargetQueryBasic(c, advEf.targetQuery, player))
          );
          const totalGodCores = gods.reduce((s, g) => s + g.cores, 0);
          if (totalGodCores < godCost) return createActionOutcome({ status: "CANCELLED" });
        }
      }

      // Pre-validate Soul Core availability BEFORE mutating anything
      if (needsSoulPay) {
        const scZone = state.players[player]?.soulCoreZone || "reserve";
        if (scZone === "trash" || scZone === "removed") {
          return createActionOutcome({ status: "CANCELLED" });
        }
      }

      // Pre-validate donorPlan BEFORE mutating anything
      const minMaintain = comp?.baseMinMaintainCore ?? 1;
      const paidCost = Math.max(0, Number(command.paidCost ?? 0));
      const pState = state.players[player];
      if (paidCost > pState.reserve) {
        return createActionOutcome({ status: "CANCELLED" });
      }

      // Validate donorPlan dry-run if provided (without mutating yet)
      if (Array.isArray(command.donorPlan) && command.donorPlan.length > 0) {
        let testReserve = pState.reserve - paidCost - (needsSoulPay && pState.soulCoreZone === "reserve" ? 1 : 0);
        const testCardMap = new Map();
        let testTotal = 0;
        for (const item of command.donorPlan) {
          const amt = Number(item.amount ?? 0);
          if (amt <= 0) return createActionOutcome({ status: "CANCELLED" });
          if (item.source === "reserve" || item.zone === "reserve") {
            testReserve -= amt;
            if (testReserve < 0) return createActionOutcome({ status: "CANCELLED" });
          } else if (item.cardId) {
            const src = state.cards[item.cardId];
            if (!src || src.controller !== player || (src.zone !== "field" && src.zone !== "god")) {
              return createActionOutcome({ status: "CANCELLED" });
            }
            const scDeduction = (needsSoulPay && pState.soulCoreZone === `card:${src.id}`) ? 1 : 0;
            const avail = src.cores - scDeduction;
            const used = (testCardMap.get(src.id) || 0) + amt;
            if (used > avail) return createActionOutcome({ status: "CANCELLED" });
            testCardMap.set(src.id, used);
          } else {
            return createActionOutcome({ status: "CANCELLED" });
          }
          testTotal += amt;
        }
        if (testTotal < minMaintain) return createActionOutcome({ status: "CANCELLED" });
      } else {
        const remainRes = pState.reserve - paidCost - (needsSoulPay && pState.soulCoreZone === "reserve" ? 1 : 0);
        if (remainRes < minMaintain) return createActionOutcome({ status: "CANCELLED" });
      }

      // --- All validations passed! Apply atomically ---
      if (paidCost > 0) {
        pState.reserve -= paidCost;
        pState.trashCores += paidCost;
      }
      if (needsSoulPay) {
        const payRes = paySoulCore(state, player, "trash");
        if (!payRes.ok) return createActionOutcome({ status: "CANCELLED" });
      }
      if (godCost > 0) {
        if (selectedGodId && state.cards[selectedGodId]) {
          state.cards[selectedGodId].cores -= godCost;
          pState.trashCores += godCost;
        } else {
          let rem = godCost;
          for (const c of Object.values(computed.cards)) {
            if (rem <= 0) break;
            if (
              c.controller === player && c.isGrandwalker && c.zone === "god" && state.cards[c.id].cores > 0 &&
              (!advEf.targetQuery || matchesTargetQueryBasic(c, advEf.targetQuery, player))
            ) {
              const take = Math.min(rem, state.cards[c.id].cores);
              state.cards[c.id].cores -= take;
              pState.trashCores += take;
              rem -= take;
            }
          }
        }
      }

      const fromZone = inst.zone;
      inst.zone = "field";
      inst.exhausted = false;
      inst.faceDown = false;
      inst.isSoulState = false;

      const donorRes = applyCoreDonorPlan(state, computed, player, command.cardId, command.donorPlan, minMaintain);
      if (!donorRes.ok) return createActionOutcome({ status: "CANCELLED" });

      helpers.emitEvent(state, catalog, {
        type: "AFTER_MANIFEST",
        cardId: command.cardId,
        targetCardId: command.cardId,
        owner: player,
        fromZone,
        destZone: "field",
        byOwner: player,
        byOwnEffect: true,
        sourceCardId: command.cardId
      });
      helpers.emitEvent(state, catalog, {
        type: "AFTER_SUMMON",
        cardId: command.cardId,
        targetCardId: command.cardId,
        owner: player,
        fromZone,
        destZone: "field",
        cause: "manifest",
        byOwner: player,
        byOwnEffect: true,
        sourceCardId: command.cardId
      });
      helpers.emitEvent(state, catalog, {
        type: "AFTER_ALLY_MANIFEST",
        cardId: command.cardId,
        targetCardId: command.cardId,
        owner: player,
        byOwner: player,
        sourceCardId: command.cardId
      });
      helpers.emitEvent(state, catalog, {
        type: "AFTER_ALLY_SUMMON",
        cardId: command.cardId,
        targetCardId: command.cardId,
        owner: player,
        byOwner: player,
        sourceCardId: command.cardId
      });
      helpers.emitEvent(state, catalog, {
        type: "AFTER_ENEMY_SUMMON",
        cardId: command.cardId,
        targetCardId: command.cardId,
        owner: player,
        byOwner: player,
        sourceCardId: command.cardId
      });
      helpers.emitEvent(state, catalog, {
        type: "AFTER_ALLY_PLAY_OR_TURN",
        cardId: command.cardId,
        targetCardId: command.cardId,
        owner: player,
        byOwner: player,
        sourceCardId: command.cardId
      });

      if (flashCheck.inFlash) advanceFlashAfterAction(state, player);
      if (state.v2.activeBattle) {
        state.v2.activeBattle.hasBoardMutation = true;
      }

      // Post-Effect SBA runs AFTER donor cores moved (so 0-core donor Spirits annihilate cleanly!)
      helpers.runPostEffectSBA(state, catalog);
      helpers.commitStandby(state);

      if (!command.holdTriggers) {
        const drainOut = helpers.drainCurrentTriggerFrame(state, catalog, triggerOpts);
        if (drainOut.status === "PENDING_PROMPT") return drainOut;
      }

      return createActionOutcome({ status: "FULL", requestedCount: 1, actualCount: 1, affectedIds: [command.cardId] });
    }

    // -----------------------------------------------------------------------
    // Core BS Mechanic: 【煌臨／契約煌臨】(ADVENT)
    // -----------------------------------------------------------------------
    case "ADVENT": {
      const player = command.player || state.activePlayer;
      const inst = state.cards[command.cardId];
      const host = state.cards[command.hostId];
      if (!inst || !host) return createActionOutcome({ status: "CANCELLED" });
      if (inst.owner !== player || host.controller !== player) return createActionOutcome({ status: "CANCELLED" });
      if (host.zone !== "field" || host.adventHostId) return createActionOutcome({ status: "CANCELLED" });

      const flashCheck = validateFlashPriorityIfInAttack(state, player);
      if (!flashCheck.ok) return createActionOutcome({ status: "CANCELLED" });

      const computed = computeBoardState(state, catalog);
      const hostComp = computed.cards[command.hostId];
      if (!hostComp || hostComp.isStandbyLeaving) return createActionOutcome({ status: "CANCELLED" });

      // Layer 5 checks
      const advPerm = checkActionPermission(state, computed, { type: "ADVENT", player, cardId: command.cardId });
      if (!advPerm.allowed) return createActionOutcome({ status: "CANCELLED" });
      if (inst.zone === "hand") {
        const handPerm = checkActionPermission(state, computed, { type: "USE_FROM_HAND", player, cardId: command.cardId });
        if (!handPerm.allowed) return createActionOutcome({ status: "CANCELLED" });
      }

      const cat = getCardCatalog(inst, catalog);
      const advEf = (cat?.effects || []).find(
        e => e.kind === "ADVENT_RULE" && e.adventSpec?.adventType !== "manifest"
      );
      if (!advEf) return createActionOutcome({ status: "CANCELLED" });

      const spec = advEf.adventSpec || {};
      const isContractAdvent =
        spec.adventType === "contract_advent" ||
        spec.adventType === "super_contract_advent" ||
        Boolean(advEf.activation?.allowSoulState);

      // Source zone validation
      const allowedFrom = advEf.activation?.fromZones || ["hand"];
      if (!allowedFrom.includes(inst.zone)) return createActionOutcome({ status: "CANCELLED" });

      // Soul State host rule: ONLY Contract Advent can advent onto a Soul State card!
      if (host.isSoulState && !isContractAdvent) {
        return createActionOutcome({ status: "CANCELLED" });
      }

      // Count check
      const minCount = Number(advEf.conditions?.minCount ?? 0);
      if ((state.players[player]?.count ?? 0) < minCount) {
        return createActionOutcome({ status: "CANCELLED" });
      }

      // Timing check
      if (!command.ignoreTiming && !isAdventTimingValid(state, player, advEf.timing)) {
        return createActionOutcome({ status: "CANCELLED" });
      }

      // Host targetQuery validation
      if (advEf.targetQuery && !matchesTargetQueryBasic(hostComp, advEf.targetQuery, player)) {
        return createActionOutcome({ status: "CANCELLED" });
      }

      // Soul Core payment validation
      const freeSoulMet = typeof spec.freeSoulAtMinCount === "number" && (state.players[player]?.count ?? 0) >= spec.freeSoulAtMinCount;
      const needsSoulPay = spec.paySoulCore !== false && !(command.useFreeSoul && freeSoulMet);
      if (needsSoulPay) {
        const scZone = state.players[player]?.soulCoreZone || "reserve";
        if (scZone === "trash" || scZone === "removed") {
          return createActionOutcome({ status: "CANCELLED" });
        }
      }

      // --- Apply Advent atomically ---
      if (needsSoulPay) {
        const destMode = spec.recoverSoulCoreToSelf ? "card" : "trash";
        const payRes = paySoulCore(state, player, destMode, destMode === "card" ? command.cardId : null);
        if (!payRes.ok) return createActionOutcome({ status: "CANCELLED" });
      }

      const fromZone = inst.zone;
      const wasSoulState = host.isSoulState;

      // 1. Move Advent card onto field & inherit cores, soulCore, exhausted (battleState)
      inst.zone = "field";
      inst.faceDown = false;
      inst.isSoulState = false;
      inst.cores += host.cores;
      if (host.hasSoulCore) {
        inst.hasSoulCore = true;
        state.players[player].soulCoreZone = `card:${inst.id}`;
      }
      inst.exhausted = wasSoulState ? false : host.exhausted;

      // 2. If host was Soul State (0 cores) or caller supplied extra donorPlan, move cores onto Advent card
      if (wasSoulState && (command.donorPlan || inst.cores === 0)) {
        const minMaintain = computed.cards[command.cardId]?.baseMinMaintainCore ?? 1;
        const needed = Math.max(0, minMaintain - inst.cores);
        if (needed > 0 || (Array.isArray(command.donorPlan) && command.donorPlan.length > 0)) {
          const donorRes = applyCoreDonorPlan(state, computed, player, inst.id, command.donorPlan, needed);
          if (!donorRes.ok) return createActionOutcome({ status: "CANCELLED" });
        }
      } else if (Array.isArray(command.donorPlan) && command.donorPlan.length > 0) {
        applyCoreDonorPlan(state, computed, player, inst.id, command.donorPlan, 0);
      }

      // 3. Stack host & host's previous underCardIds underneath Advent card
      const prevUnder = Array.isArray(host.underCardIds) ? host.underCardIds.slice() : [];
      inst.underCardIds = [host.id, ...prevUnder];
      host.cores = 0;
      host.hasSoulCore = false;
      host.isSoulState = false;
      host.exhausted = false;
      host.adventHostId = inst.id;
      host.underCardIds = [];
      for (const uid of prevUnder) {
        if (state.cards[uid]) state.cards[uid].adventHostId = inst.id;
      }

      // 4. Inherit activeBattle (attackerId / blockerId)!
      if (state.v2.activeBattle) {
        if (state.v2.activeBattle.attackerId === host.id) state.v2.activeBattle.attackerId = inst.id;
        if (state.v2.activeBattle.blockerId === host.id) state.v2.activeBattle.blockerId = inst.id;
      }

      // 5. Inherit field modifiers bound to hostId!
      for (const mod of state.v2.modifiers) {
        if (mod.targetCardId === host.id) {
          mod.targetCardId = inst.id;
        }
      }

      // 6. Inherit Brave attachments (Post-Effect SBA will force-detach any illegal Braves!)
      for (const c of Object.values(state.cards)) {
        if (c.braveHostId === host.id) c.braveHostId = inst.id;
        if (c.leftHostId === host.id) c.leftHostId = inst.id;
        if (c.rightHostId === host.id) c.rightHostId = inst.id;
      }

      helpers.emitEvent(state, catalog, {
        type: "AFTER_ADVENT",
        cardId: inst.id,
        targetCardId: inst.id,
        hostCardId: host.id,
        owner: player,
        fromZone,
        destZone: "field",
        isContractAdvent,
        byOwner: player,
        byOwnEffect: true,
        sourceCardId: inst.id
      });
      if (isContractAdvent) {
        helpers.emitEvent(state, catalog, {
          type: "AFTER_CONTRACT_ADVENT",
          cardId: inst.id,
          targetCardId: inst.id,
          hostCardId: host.id,
          owner: player,
          byOwner: player,
          byOwnEffect: true,
          sourceCardId: inst.id
        });
      }
      helpers.emitEvent(state, catalog, {
        type: "AFTER_ALLY_ADVENT",
        cardId: inst.id,
        targetCardId: inst.id,
        hostCardId: host.id,
        owner: player,
        byOwner: player,
        sourceCardId: inst.id
      });
      helpers.emitEvent(state, catalog, {
        type: "AFTER_ENEMY_ADVENT",
        cardId: inst.id,
        targetCardId: inst.id,
        hostCardId: host.id,
        owner: player,
        byOwner: player,
        sourceCardId: inst.id
      });

      if (flashCheck.inFlash) advanceFlashAfterAction(state, player);
      if (state.v2.activeBattle) {
        state.v2.activeBattle.hasBoardMutation = true;
      }

      // Post-Effect SBA: automatically force-detaches any inherited Brave that is illegal for the new Advent card!
      helpers.runPostEffectSBA(state, catalog);
      helpers.commitStandby(state);

      if (!command.holdTriggers) {
        const drainOut = helpers.drainCurrentTriggerFrame(state, catalog, triggerOpts);
        if (drainOut.status === "PENDING_PROMPT") return drainOut;
      }

      return createActionOutcome({ status: "FULL", requestedCount: 1, actualCount: 1, affectedIds: [inst.id] });
    }

    // -----------------------------------------------------------------------
    // Core BS Mechanic: 【轉醒】(TENSEI)
    // -----------------------------------------------------------------------
    case "TENSEI": {
      const player = command.player || state.activePlayer;
      const inst = state.cards[command.cardId];
      if (!inst || inst.controller !== player) return createActionOutcome({ status: "CANCELLED" });
      if (inst.zone !== "field" && inst.zone !== "god") return createActionOutcome({ status: "CANCELLED" });
      if (inst.side !== "A" || !inst.bSideCatalogNumber) return createActionOutcome({ status: "CANCELLED" });
      if (inst.isSoulState || inst.faceDown || inst.adventHostId) return createActionOutcome({ status: "CANCELLED" });
      if ((state.v2.standby.leaving || []).some(e => e.cardId === inst.id)) {
        return createActionOutcome({ status: "CANCELLED" });
      }

      const catA = getCardCatalog(inst, catalog);
      const cardNameKey = `${player}::name::${catA?.name || inst.catalogNumber}`;
      const cardIdKey = `${player}::id::${inst.id}`;
      state.v2.tenseiUsedTurn = state.v2.tenseiUsedTurn || {};

      // Anti-double-trigger in same turn (same card or same card name if oncePerTurn name)
      if (state.v2.tenseiUsedTurn[cardIdKey] || state.v2.tenseiUsedTurn[cardNameKey]) {
        return createActionOutcome({ status: "CANCELLED" });
      }

      // Simultaneous Tensei mutual exclusion within the same timing batch / trigger frame!
      const batchKey = command.batchKey
        ? `batch::${command.batchKey}`
        : (state.v2.triggerFrames.length > 0 ? `frame::${state.v2.triggerFrames[state.v2.triggerFrames.length - 1].id}` : null);
      if (batchKey && state.v2.tenseiUsedTurn[batchKey]) {
        return createActionOutcome({ status: "CANCELLED" });
      }

      // Mark Tensei used BEFORE emitting events (prevents re-entrant double Count!)
      state.v2.tenseiUsedTurn[cardIdKey] = true;
      state.v2.tenseiUsedTurn[cardNameKey] = true;
      if (batchKey) state.v2.tenseiUsedTurn[batchKey] = true;

      // Flip A -> B preserving cardId, cores, hasSoulCore, exhausted, activeBattle, modifiers, underCardIds, legal Braves!
      inst.side = "B";
      // If flipped card becomes a Spirit/Ultimate/Brave from god zone, keep field zone
      if (inst.zone === "god") inst.zone = "field";

      // Optional core placement on Tensei (e.g. Nexus at 0 cores flipping into Spirit) BEFORE Post-Effect SBA!
      if (command.addCoreFrom === "space") {
        inst.cores += Number(command.addCoreAmount ?? 1);
      } else if (command.addCoreFrom === "reserve") {
        const amt = Math.min(state.players[player].reserve, Number(command.addCoreAmount ?? 1));
        state.players[player].reserve -= amt;
        inst.cores += amt;
      } else if (Array.isArray(command.donorPlan) && command.donorPlan.length > 0) {
        const computed = computeBoardState(state, catalog);
        applyCoreDonorPlan(state, computed, player, inst.id, command.donorPlan, 0);
      }

      // Count +1 (strictly once, anti-duplicate!)
      const countDelta = Number(command.countDelta ?? 1);
      if (countDelta > 0) {
        state.players[player].count += countDelta;
        helpers.emitEvent(state, catalog, {
          type: "AFTER_OWN_COUNT_INCREASED",
          owner: player,
          delta: countDelta,
          byOwner: player,
          byOwnEffect: true,
          cause: "tensei",
          sourceCardId: inst.id
        });
      }

      helpers.emitEvent(state, catalog, {
        type: "AFTER_TENSEI",
        cardId: inst.id,
        targetCardId: inst.id,
        owner: player,
        byOwner: player,
        byOwnEffect: true,
        sourceCardId: inst.id
      });
      helpers.emitEvent(state, catalog, {
        type: "AFTER_TURN_FLIP",
        cardId: inst.id,
        targetCardId: inst.id,
        owner: player,
        byOwner: player,
        byOwnEffect: true,
        sourceCardId: inst.id
      });
      helpers.emitEvent(state, catalog, {
        type: "AFTER_ALLY_PLAY_OR_TURN",
        cardId: inst.id,
        targetCardId: inst.id,
        owner: player,
        byOwner: player,
        byOwnEffect: true,
        sourceCardId: inst.id
      });

      // Post-Effect SBA checks 0-core maintenance AND force-detaches any Brave no longer legal on B-side!
      helpers.runPostEffectSBA(state, catalog);
      helpers.commitStandby(state);

      if (!command.holdTriggers) {
        const drainOut = helpers.drainCurrentTriggerFrame(state, catalog, triggerOpts);
        if (drainOut.status === "PENDING_PROMPT") return drainOut;
      }

      return createActionOutcome({ status: "FULL", requestedCount: 1, actualCount: 1, affectedIds: [inst.id] });
    }

    // -----------------------------------------------------------------------
    // Core BS Mechanic: Brave & Twin-Brave (異魔神) Attach / Single-Side Detach
    // -----------------------------------------------------------------------
    case "ATTACH_BRAVE": {
      const player = command.player || state.activePlayer;
      const braveInst = state.cards[command.braveId];
      const hostInst = state.cards[command.hostId];
      if (!braveInst || !hostInst) return createActionOutcome({ status: "CANCELLED" });
      if (braveInst.controller !== player || hostInst.controller !== player) {
        return createActionOutcome({ status: "CANCELLED" });
      }

      const computed = computeBoardState(state, catalog);
      const braveComp = computed.cards[command.braveId];
      const slot = command.slot || null;
      const fromZone = braveInst.zone;

      if (fromZone !== "field") {
        const sumPerm = checkActionPermission(state, computed, { type: "SUMMON", player, cardId: command.braveId });
        if (!sumPerm.allowed) return createActionOutcome({ status: "CANCELLED" });
        if (fromZone === "hand") {
          const hPerm = checkActionPermission(state, computed, { type: "USE_FROM_HAND", player, cardId: command.braveId });
          if (!hPerm.allowed) return createActionOutcome({ status: "CANCELLED" });
        } else if (fromZone === "openhand") {
          const oPerm = checkActionPermission(state, computed, { type: "USE_FROM_OPENHAND", player, cardId: command.braveId });
          if (!oPerm.allowed) return createActionOutcome({ status: "CANCELLED" });
        }
      }

      const paidCost = Math.max(0, Number(command.paidCost ?? 0));
      const pState = state.players[player];
      if (paidCost > 0 && (!pState || pState.reserve < paidCost)) {
        return createActionOutcome({ status: "CANCELLED" });
      }

      const legality = canBraveAttachToHost(computed, command.braveId, command.hostId, slot);
      if (!legality.valid) return createActionOutcome({ status: "CANCELLED" });

      if (braveComp.isTwinBrave || slot === "left" || slot === "right") {
        const chosenSlot = slot || (!braveInst.leftHostId ? "left" : (!braveInst.rightHostId ? "right" : null));
        if (!chosenSlot) return createActionOutcome({ status: "CANCELLED" });
        // Twin-Brave cannot attach the exact same host to both left and right slots!
        if (chosenSlot === "left" && braveInst.rightHostId === hostInst.id) {
          return createActionOutcome({ status: "CANCELLED" });
        }
        if (chosenSlot === "right" && braveInst.leftHostId === hostInst.id) {
          return createActionOutcome({ status: "CANCELLED" });
        }
        if (chosenSlot === "left") braveInst.leftHostId = hostInst.id;
        else braveInst.rightHostId = hostInst.id;
      } else {
        // Normal Brave: host cannot already have another normal Brave (unless command.allowMultiBrave)
        const alreadyHasNormalBrave = Object.values(state.cards).some(
          c => c.id !== braveInst.id && c.braveHostId === hostInst.id
        );
        if (alreadyHasNormalBrave && !command.allowMultiBrave) {
          return createActionOutcome({ status: "CANCELLED" });
        }
        braveInst.braveHostId = hostInst.id;
      }

      if (paidCost > 0 && pState) {
        pState.reserve -= paidCost;
        pState.trashCores += paidCost;
      }

      braveInst.zone = "field";
      braveInst.exhausted = false;
      braveInst.faceDown = false;
      braveInst.isSoulState = false;
      if (braveInst.cores > 0) {
        hostInst.cores += braveInst.cores;
        braveInst.cores = 0;
      }
      if (braveInst.hasSoulCore) {
        braveInst.hasSoulCore = false;
        hostInst.hasSoulCore = true;
        if (state.players[braveInst.owner]?.soulCoreZone === `card:${braveInst.id}`) {
          state.players[braveInst.owner].soulCoreZone = `card:${hostInst.id}`;
        }
      }

      helpers.emitEvent(state, catalog, {
        type: "AFTER_BRAVE_ATTACHED",
        cardId: braveInst.id,
        hostCardId: hostInst.id,
        owner: player,
        slot: slot || "single",
        byOwner: player,
        byOwnEffect: true,
        sourceCardId: braveInst.id
      });

      if (fromZone !== "field") {
        helpers.emitEvent(state, catalog, {
          type: "AFTER_SUMMON",
          cardId: braveInst.id,
          targetCardId: braveInst.id,
          owner: player,
          fromZone,
          destZone: "field",
          cardType: "Brave",
          byOwner: player,
          byOwnEffect: false,
          sourceCardId: braveInst.id
        });
        helpers.emitEvent(state, catalog, {
          type: "AFTER_ALLY_SUMMON",
          cardId: braveInst.id,
          targetCardId: braveInst.id,
          owner: player,
          byOwner: player,
          sourceCardId: braveInst.id
        });
        helpers.emitEvent(state, catalog, {
          type: "AFTER_ENEMY_SUMMON",
          cardId: braveInst.id,
          targetCardId: braveInst.id,
          owner: player,
          byOwner: player,
          sourceCardId: braveInst.id
        });
        helpers.emitEvent(state, catalog, {
          type: "AFTER_ALLY_PLAY_OR_TURN",
          cardId: braveInst.id,
          targetCardId: braveInst.id,
          owner: player,
          byOwner: player,
          sourceCardId: braveInst.id
        });
        helpers.runPostEffectSBA(state, catalog);
        helpers.commitStandby(state);
        if (!command.holdTriggers) {
          const drainOut = helpers.drainCurrentTriggerFrame(state, catalog, triggerOpts);
          if (drainOut.status === "PENDING_PROMPT") return drainOut;
        }
      }

      return createActionOutcome({ status: "FULL", requestedCount: 1, actualCount: 1, affectedIds: [braveInst.id] });
    }

    case "DETACH_BRAVE": {
      const player = command.player || state.activePlayer;
      const braveInst = state.cards[command.braveId];
      if (!braveInst || braveInst.controller !== player) return createActionOutcome({ status: "CANCELLED" });

      const prevHosts = [braveInst.braveHostId, braveInst.leftHostId, braveInst.rightHostId].filter(Boolean);
      const computed = computeBoardState(state, catalog);
      const braveComp = computed.cards[command.braveId];

      const slot = command.slot || null;
      if (slot === "left") {
        if (!braveInst.leftHostId) return createActionOutcome({ status: "NONE" });
        braveInst.leftHostId = null;
      } else if (slot === "right") {
        if (!braveInst.rightHostId) return createActionOutcome({ status: "NONE" });
        braveInst.rightHostId = null;
      } else {
        if (!braveInst.braveHostId && !braveInst.leftHostId && !braveInst.rightHostId) {
          return createActionOutcome({ status: "NONE" });
        }
        braveInst.braveHostId = null;
        braveInst.leftHostId = null;
        braveInst.rightHostId = null;
      }

      const stillAttached = Boolean(braveInst.braveHostId || braveInst.leftHostId || braveInst.rightHostId);
      if (!stillAttached && command.keepCoresFromHost && !braveComp?.isTwinBrave && braveInst.cores === 0) {
        const prevHost = prevHosts[0] ? state.cards[prevHosts[0]] : null;
        if (prevHost && prevHost.cores > 0) {
          prevHost.cores -= 1;
          braveInst.cores += 1;
        } else if (state.players[player] && state.players[player].reserve > 0) {
          state.players[player].reserve -= 1;
          braveInst.cores += 1;
        }
      }

      helpers.runPostEffectSBA(state, catalog);
      helpers.commitStandby(state);
      return createActionOutcome({ status: "FULL", requestedCount: 1, actualCount: 1, affectedIds: [braveInst.id] });
    }

    // -----------------------------------------------------------------------
    // Core BS Mechanic: SUMMON_CARD (with Ultimate 《召喚條件》 validation!)
    // -----------------------------------------------------------------------
    case "SUMMON_CARD": {
      const player = command.player || state.activePlayer;
      const inst = state.cards[command.cardId];
      if (!inst || inst.owner !== player) return createActionOutcome({ status: "CANCELLED" });

      const computed = computeBoardState(state, catalog);
      const comp = computed.cards[command.cardId];
      if (!comp) return createActionOutcome({ status: "CANCELLED" });

      if (!command.skipPermissionCheck) {
        const sumPerm = checkActionPermission(state, computed, { type: "SUMMON", player, cardId: command.cardId });
        if (!sumPerm.allowed) return createActionOutcome({ status: "CANCELLED" });

        if (!command.alreadyOnBoard) {
          if (inst.zone === "hand") {
            const handPerm = checkActionPermission(state, computed, { type: "USE_FROM_HAND", player, cardId: command.cardId });
            if (!handPerm.allowed) return createActionOutcome({ status: "CANCELLED" });
          } else if (inst.zone === "openhand") {
            const ohPerm = checkActionPermission(state, computed, { type: "USE_FROM_OPENHAND", player, cardId: command.cardId });
            if (!ohPerm.allowed) return createActionOutcome({ status: "CANCELLED" });
          }
        }

        // Ultimate 《召喚條件》 validation!
        if (comp.type === "Ultimate" && comp.summonCondition) {
          const condRes = checkUltimateSummonCondition(state, computed, player, comp.summonCondition);
          if (!condRes.ok) {
            return createActionOutcome({ status: "CANCELLED" });
          }
        }
      }

      const fromZone = command.fromZone || inst.zone;
      if (!command.alreadyOnBoard) {
        const paidCost = Math.max(0, Number(command.paidCost ?? 0));
        const pState = state.players[player];
        if (paidCost > pState.reserve) return createActionOutcome({ status: "CANCELLED" });

        const minMaintain = comp.baseMinMaintainCore;
        if (!Array.isArray(command.donorPlan) || command.donorPlan.length === 0) {
          if (pState.reserve - paidCost < minMaintain) {
            return createActionOutcome({ status: "CANCELLED" });
          }
        }

        if (paidCost > 0) {
          pState.reserve -= paidCost;
          pState.trashCores += paidCost;
        }

        inst.zone = comp.isGrandwalker ? "god" : "field";
        inst.exhausted = false;
        inst.faceDown = false;
        inst.isSoulState = false;

        if (minMaintain > 0 || (Array.isArray(command.donorPlan) && command.donorPlan.length > 0)) {
          const donorRes = applyCoreDonorPlan(state, computed, player, inst.id, command.donorPlan, minMaintain);
          if (!donorRes.ok) {
            // Rollback zone & paidCost on invalid donorPlan
            inst.zone = fromZone;
            pState.reserve += paidCost;
            pState.trashCores -= paidCost;
            return createActionOutcome({ status: "CANCELLED" });
          }
        }
      }

      const isDeployType = isNexusLikeType(comp.type);
      if (isDeployType) {
        helpers.emitEvent(state, catalog, {
          type: "AFTER_DEPLOY",
          cardId: inst.id,
          targetCardId: inst.id,
          owner: player,
          fromZone,
          destZone: inst.zone,
          cardType: comp.type,
          byOwner: player,
          byOwnEffect: Boolean(command.byEffect),
          sourceCardId: inst.id
        });
        helpers.emitEvent(state, catalog, {
          type: "AFTER_ALLY_DEPLOY",
          cardId: inst.id,
          targetCardId: inst.id,
          owner: player,
          byOwner: player,
          sourceCardId: inst.id
        });
      } else {
        helpers.emitEvent(state, catalog, {
          type: "AFTER_SUMMON",
          cardId: inst.id,
          targetCardId: inst.id,
          owner: player,
          fromZone,
          destZone: inst.zone,
          cardType: comp.type,
          byOwner: player,
          byOwnEffect: Boolean(command.byEffect),
          sourceCardId: inst.id
        });
        helpers.emitEvent(state, catalog, {
          type: "AFTER_ALLY_SUMMON",
          cardId: inst.id,
          targetCardId: inst.id,
          owner: player,
          byOwner: player,
          sourceCardId: inst.id
        });
        helpers.emitEvent(state, catalog, {
          type: "AFTER_ENEMY_SUMMON",
          cardId: inst.id,
          targetCardId: inst.id,
          owner: player,
          byOwner: player,
          sourceCardId: inst.id
        });
      }
      helpers.emitEvent(state, catalog, {
        type: "AFTER_ALLY_PLAY_OR_TURN",
        cardId: inst.id,
        targetCardId: inst.id,
        owner: player,
        byOwner: player,
        sourceCardId: inst.id
      });

      helpers.runPostEffectSBA(state, catalog);
      helpers.commitStandby(state);

      if (!command.holdTriggers) {
        const drainOut = helpers.drainCurrentTriggerFrame(state, catalog, triggerOpts);
        if (drainOut.status === "PENDING_PROMPT") return drainOut;
      }

      return createActionOutcome({ status: "FULL", requestedCount: 1, actualCount: 1, affectedIds: [inst.id] });
    }

    // -----------------------------------------------------------------------
    // Core BS Mechanic: SET_BURST (isolated from Mirage!)
    // -----------------------------------------------------------------------
    case "SET_BURST": {
      const player = command.player || state.activePlayer;
      const inst = state.cards[command.cardId];
      if (!inst || inst.owner !== player) return createActionOutcome({ status: "CANCELLED" });
      if (inst.zone !== "hand" && inst.zone !== "openhand") return createActionOutcome({ status: "CANCELLED" });

      const pState = state.players[player];
      // If a Burst is already set, replace -> old Burst goes to trash (NEVER touches mirageCardId!)
      if (pState.burstCardId && state.cards[pState.burstCardId]) {
        if (command.replaceExisting === false) return createActionOutcome({ status: "CANCELLED" });
        const oldBurst = state.cards[pState.burstCardId];
        oldBurst.zone = "trash";
        oldBurst.faceDown = false;
      }

      inst.zone = "burst";
      inst.faceDown = true;
      pState.burstCardId = inst.id;

      helpers.emitEvent(state, catalog, {
        type: "AFTER_BURST_SET",
        cardId: inst.id,
        owner: player,
        byOwner: player,
        byOwnEffect: false,
        sourceCardId: inst.id
      });
      helpers.emitEvent(state, catalog, {
        type: "AFTER_OWN_BURST_SET",
        cardId: inst.id,
        owner: player,
        byOwner: player,
        byOwnEffect: false,
        sourceCardId: inst.id
      });

      helpers.runPostEffectSBA(state, catalog);
      helpers.commitStandby(state);

      if (!command.holdTriggers) {
        const drainOut = helpers.drainCurrentTriggerFrame(state, catalog, triggerOpts);
        if (drainOut.status === "PENDING_PROMPT") return drainOut;
      }

      return createActionOutcome({ status: "FULL", requestedCount: 1, actualCount: 1, affectedIds: [inst.id] });
    }

    // -----------------------------------------------------------------------
    // Core BS Mechanic: SET_MIRAGE (isolated from Burst + single-card swap!)
    // -----------------------------------------------------------------------
    case "SET_MIRAGE": {
      const player = command.player || state.activePlayer;
      const inst = state.cards[command.cardId];
      if (!inst || inst.owner !== player) return createActionOutcome({ status: "CANCELLED" });
      if (inst.zone !== "hand" && inst.zone !== "openhand") return createActionOutcome({ status: "CANCELLED" });

      const computed = computeBoardState(state, catalog);
      if (inst.zone === "hand") {
        const handPerm = checkActionPermission(state, computed, { type: "USE_FROM_HAND", player, cardId: command.cardId });
        if (!handPerm.allowed) return createActionOutcome({ status: "CANCELLED" });
      }

      const cat = getCardCatalog(inst, catalog);
      const hasMirage = cat?.mirageCost !== undefined || (cat?.effects || []).some(e => e.kind === "MIRAGE_RULE" || e.mirageSpec);
      if (!hasMirage) return createActionOutcome({ status: "CANCELLED" });

      const paidCost = Math.max(0, Number(command.paidCost ?? 0));
      const pState = state.players[player];
      if (paidCost > pState.reserve) return createActionOutcome({ status: "CANCELLED" });
      if (paidCost > 0) {
        pState.reserve -= paidCost;
        pState.trashCores += paidCost;
      }

      // Single-card replacement: existing Mirage returns to HAND (NEVER touches burstCardId!)
      let replacedMirageId = null;
      if (pState.mirageCardId && state.cards[pState.mirageCardId]) {
        const oldMirage = state.cards[pState.mirageCardId];
        oldMirage.zone = "hand";
        oldMirage.faceDown = false;
        replacedMirageId = oldMirage.id;
      }

      inst.zone = "mirage";
      inst.faceDown = false;
      pState.mirageCardId = inst.id;

      helpers.emitEvent(state, catalog, {
        type: "AFTER_MIRAGE_SET",
        cardId: inst.id,
        replacedMirageId,
        byOwner: player,
        byOwnEffect: false,
        sourceCardId: inst.id
      });

      helpers.runPostEffectSBA(state, catalog);
      helpers.commitStandby(state);

      if (!command.holdTriggers) {
        const drainOut = helpers.drainCurrentTriggerFrame(state, catalog, triggerOpts);
        if (drainOut.status === "PENDING_PROMPT") return drainOut;
      }

      return createActionOutcome({ status: "FULL", requestedCount: 1, actualCount: 1, affectedIds: [inst.id] });
    }

    // -----------------------------------------------------------------------
    // Core BS Mechanic: USE_MAGIC (Main/Flash timing, Openhand isolation,
    // BEFORE_MAGIC_RESOLVE Interrupt, Confirmation Prompt, Standby & Barrier!)
    // -----------------------------------------------------------------------
    case "USE_MAGIC": {
      const player = command.player || state.activePlayer;
      const inst = state.cards[command.cardId];
      if (!inst || inst.owner !== player) return createActionOutcome({ status: "CANCELLED" });
      if (inst.zone !== "hand" && inst.zone !== "openhand" && inst.zone !== "trash" && inst.zone !== "field") {
        return createActionOutcome({ status: "CANCELLED" });
      }

      const flashCheck = validateFlashPriorityIfInAttack(state, player);
      if (!flashCheck.ok) return createActionOutcome({ status: "CANCELLED" });

      const computed = computeBoardState(state, catalog);
      const fromZone = command.fromZone || inst.zone;
      const perm = checkActionPermission(state, computed, {
        type: "USE_MAGIC",
        player,
        cardId: command.cardId,
        fromZone
      });
      if (!perm.allowed) return createActionOutcome({ status: "CANCELLED" });

      const cat = getCardCatalog(inst, catalog);
      const cardEffects = Array.isArray(cat?.effects) ? cat.effects : [];
      const isOwnMainNoBattle = state.phase === "main" && state.activePlayer === player && !state.v2.activeBattle;

      // Resolve which Magic effect to execute (Main vs Flash timing validation!)
      let chosenEffect = command.effect || null;
      let chosenEffectIndex = command.effectIndex ?? null;
      let resolvedWindowType = command.windowType || null;

      if (!chosenEffect && chosenEffectIndex == null) {
        const eligible = [];
        cardEffects.forEach((ef, idx) => {
          if (ef.kind !== "TRIGGERED" || !ef.script) return;
          const evs = Array.isArray(ef.events) ? ef.events : [];
          if (evs.includes("ON_BURST") && !evs.includes("MAIN_WINDOW") && !evs.includes("FLASH_WINDOW")) return;
          if (fromZone === "trash" && !ef.activation?.fromTrashFlash && !ef.activation?.fromTrash) return;
          const isMainEf = evs.includes("MAIN_WINDOW");
          const isFlashEf = evs.includes("FLASH_WINDOW") || evs.length === 0;
          if (resolvedWindowType === "MAIN_WINDOW" && !isMainEf) return;
          if (resolvedWindowType === "FLASH_WINDOW" && !isFlashEf) return;
          if (isOwnMainNoBattle) {
            if (isMainEf || isFlashEf) {
              eligible.push({ ef, idx, windowType: isMainEf && !isFlashEf ? "MAIN_WINDOW" : (isMainEf ? "MAIN_WINDOW" : "FLASH_WINDOW") });
            }
          } else {
            // Attack step / Opponent turn -> STRICTLY FLASH_WINDOW only!
            if (isFlashEf) {
              eligible.push({ ef, idx, windowType: "FLASH_WINDOW" });
            }
          }
        });

        if (eligible.length === 0) {
          return createActionOutcome({ status: "CANCELLED" });
        }

        // If own Main Step and card has BOTH Main and Flash effects, prompt player to choose!
        if (eligible.length > 1 && (command.interactiveConfirm || command.interactivePrompts) && !resolvedWindowType) {
          state.v2.pendingPrompt = {
            promptId: `prompt_${state.v2.nextPromptId++}`,
            type: "CHOOSE_OPTION",
            player,
            visibility: "public",
            optional: true,
            text: `魔法「${cat?.name || inst.catalogNumber}」選擇發動時機（主要 / 閃光）`,
            options: eligible.map((item, i) => ({
              index: i,
              effectIndex: item.idx,
              windowType: item.windowType,
              text: `${item.windowType === "MAIN_WINDOW" ? "📜 主要 (Main)" : "⚡ 閃光 (Flash)"}：${item.ef.header || item.ef.text || ""}`
            })),
            continuation: {
              mode: "MAGIC_WINDOW_CHOICE",
              magicCommand: { ...command }
            }
          };
          return createActionOutcome({ status: "PENDING_PROMPT", prompt: state.v2.pendingPrompt });
        }

        chosenEffect = eligible[0].ef;
        chosenEffectIndex = eligible[0].idx;
        resolvedWindowType = eligible[0].windowType;
      } else if (!chosenEffect && chosenEffectIndex != null) {
        chosenEffect = cardEffects[chosenEffectIndex] || null;
      }

      if (!chosenEffect || !chosenEffect.script) {
        return createActionOutcome({ status: "NONE" });
      }

      // Check Magic confirmation prompt BEFORE paying cores / mutating board!
      const needsConfirm = Boolean(command.interactiveConfirm || chosenEffect.activation?.requireConfirm) && !command.confirmed;
      if (needsConfirm) {
        state.v2.pendingPrompt = {
          promptId: `prompt_${state.v2.nextPromptId++}`,
          type: "CONFIRM_EFFECT",
          subType: "MAGIC",
          player,
          visibility: "public",
          optional: true,
          mandatory: false,
          cardId: inst.id,
          cardName: cat?.name || inst.catalogNumber,
          header: chosenEffect.header || (resolvedWindowType === "MAIN_WINDOW" ? "魔法〈Main〉" : "魔法〈Flash〉"),
          text: chosenEffect.text || chosenEffect.script?.text || `確認發動魔法「${cat?.name || inst.catalogNumber}」？`,
          windowType: resolvedWindowType || "FLASH_WINDOW",
          paidCost: Math.max(0, Number(command.paidCost ?? 0)),
          continuation: {
            magicCommand: {
              ...command,
              effectIndex: chosenEffectIndex,
              windowType: resolvedWindowType
            }
          }
        };
        return createActionOutcome({ status: "PENDING_PROMPT", prompt: state.v2.pendingPrompt });
      }

      const paidCost = Math.max(0, Number(command.paidCost ?? 0));
      const pState = state.players[player];
      if (paidCost > pState.reserve) return createActionOutcome({ status: "CANCELLED" });
      if (paidCost > 0) {
        pState.reserve -= paidCost;
        pState.trashCores += paidCost;
      }

      // Check INTERRUPT: BEFORE_MAGIC_RESOLVE (opponent cancels Magic!)
      if (helpers.runBeforeMagicInterrupt) {
        const intRes = helpers.runBeforeMagicInterrupt(state, catalog, {
          cardId: inst.id,
          player,
          fromZone,
          windowType: resolvedWindowType || "FLASH_WINDOW"
        });
        if (intRes.cancelled) {
          inst.zone = "trash";
          inst.faceDown = false;
          helpers.emitEvent(state, catalog, {
            type: "AFTER_MAGIC_USED",
            cardId: inst.id,
            targetCardId: inst.id,
            owner: player,
            fromZone,
            cancelled: true,
            cancelledByCardId: intRes.byCardId || null,
            byOwner: player,
            byOwnEffect: true,
            sourceCardId: inst.id
          });
          if (flashCheck.inFlash) advanceFlashAfterAction(state, player);
          if (state.v2.activeBattle) {
            state.v2.activeBattle.hasBoardMutation = true;
          }
          return createActionOutcome({ status: "CANCELLED", requestedCount: 1, actualCount: 0, affectedIds: [inst.id] });
        }
      }

      // Keep Magic in cast reveal state while resolving prompts / DERIVED_BARRIER
      inst.zone = "reveal";
      inst.faceDown = false;

      const out = helpers.executeEffectCommand(state, {
        type: "EXECUTE_EFFECT",
        sourceCardId: command.cardId,
        effectIndex: chosenEffectIndex ?? 0,
        effect: chosenEffect,
        owner: player,
        sourceType: "Magic",
        cause: "magic",
        selections: command.selections,
        interactiveOrder: command.interactiveOrder,
        interactivePrompts: command.interactivePrompts,
        interactiveBurst: command.interactiveBurst,
        interactiveConfirm: command.interactiveConfirm,
        holdTriggers: command.holdTriggers
      }, catalog);

      if (flashCheck.inFlash) advanceFlashAfterAction(state, player);
      if (state.v2.activeBattle && out.status !== "CANCELLED" && out.status !== "NONE") {
        state.v2.activeBattle.hasBoardMutation = true;
      }

      if (out.status === "PENDING_PROMPT") {
        // Defer moving Magic to trash & emitting AFTER_MAGIC_USED until ALL prompts/barriers finish!
        if (state.v2.pendingPrompt) {
          state.v2.pendingPrompt.continuation = state.v2.pendingPrompt.continuation || {};
          state.v2.pendingPrompt.continuation.finalizeMagic = {
            cardId: inst.id,
            fromZone,
            player,
            inFlash: flashCheck.inFlash
          };
        }
        return out;
      }

      if (inst.zone === "reveal" || inst.zone === fromZone) {
        inst.zone = "trash";
        inst.faceDown = false;
      }

      helpers.emitEvent(state, catalog, {
        type: "AFTER_MAGIC_USED",
        cardId: inst.id,
        targetCardId: inst.id,
        owner: player,
        fromZone,
        byOwner: player,
        byOwnEffect: true,
        sourceCardId: inst.id
      });
      helpers.runPostEffectSBA(state, catalog);
      helpers.commitStandby(state);

      if (!command.holdTriggers) {
        const postDrain = helpers.drainCurrentTriggerFrame(state, catalog, triggerOpts);
        if (postDrain.status === "PENDING_PROMPT") return postDrain;
      }

      return out;
    }

    // -----------------------------------------------------------------------
    // Core BS Mechanic: ACTIVATE_BURST_CARD (Direct Burst activation with
    // Layer 5 noBurst check, Confirmation Prompt, Standby & DERIVED_BARRIER!)
    // -----------------------------------------------------------------------
    case "ACTIVATE_BURST_CARD": {
      const player = command.player || state.activePlayer;
      const inst = state.cards[command.cardId];
      if (!inst || inst.owner !== player || inst.zone !== "burst") {
        return createActionOutcome({ status: "CANCELLED" });
      }
      const cat = getCardCatalog(inst, catalog);
      const burstEf = command.effect || (cat?.effects || []).find(e => e.kind === "TRIGGERED" && (e.burstSpec || e.events?.includes("ON_BURST")));
      if (!burstEf || !burstEf.script) return createActionOutcome({ status: "NONE" });

      const computed = computeBoardState(state, catalog);
      if (!burstEf.activation?.ignoreBurstLock) {
        const perm = checkActionPermission(state, computed, { type: "ACTIVATE_BURST", player });
        if (!perm.allowed) return createActionOutcome({ status: "CANCELLED" });
      }

      const needsConfirm = Boolean(command.interactiveConfirm || burstEf.activation?.requireConfirm) && !command.confirmed;
      if (needsConfirm) {
        state.v2.pendingPrompt = {
          promptId: `prompt_${state.v2.nextPromptId++}`,
          type: "CONFIRM_EFFECT",
          subType: "BURST_CARD",
          player,
          visibility: "owner_only",
          optional: true,
          mandatory: false,
          cardId: inst.id,
          cardName: cat?.name || inst.catalogNumber,
          header: burstEf.header || "【爆裂發動】",
          text: burstEf.text || burstEf.script?.text || `確認翻開發動爆裂「${cat?.name || inst.catalogNumber}」？`,
          continuation: {
            burstCommand: { ...command }
          }
        };
        return createActionOutcome({ status: "PENDING_PROMPT", prompt: state.v2.pendingPrompt });
      }

      inst.faceDown = false;
      helpers.emitEvent(state, catalog, {
        type: "AFTER_BURST_DECLARED",
        cardId: inst.id,
        targetCardId: inst.id,
        owner: player,
        byOwner: player,
        byOwnEffect: true,
        sourceCardId: inst.id
      });

      const out = helpers.executeEffectCommand(state, {
        type: "EXECUTE_EFFECT",
        sourceCardId: inst.id,
        effect: burstEf,
        owner: player,
        sourceType: cat?.type || "Spirit",
        cause: "burst",
        selections: command.selections,
        interactiveOrder: command.interactiveOrder,
        interactivePrompts: command.interactivePrompts,
        interactiveBurst: command.interactiveBurst,
        interactiveConfirm: command.interactiveConfirm,
        holdTriggers: command.holdTriggers
      }, catalog);

      if (out.status === "PENDING_PROMPT") {
        if (state.v2.pendingPrompt) {
          state.v2.pendingPrompt.continuation = state.v2.pendingPrompt.continuation || {};
          state.v2.pendingPrompt.continuation.finalizeBurst = {
            cardId: inst.id,
            player,
            trashIfStillInBurst: Boolean(command.trashIfStillInBurst)
          };
        }
        return out;
      }

      if (inst.zone === "burst" && command.trashIfStillInBurst) {
        inst.zone = "trash";
        inst.faceDown = false;
      }
      if (inst.zone !== "burst" && state.players[player]?.burstCardId === inst.id) {
        state.players[player].burstCardId = null;
      }

      helpers.emitEvent(state, catalog, {
        type: "AFTER_OWN_BURST_ACTIVATED",
        cardId: inst.id,
        targetCardId: inst.id,
        owner: player,
        byOwner: player,
        byOwnEffect: true,
        sourceCardId: inst.id
      });
      helpers.runPostEffectSBA(state, catalog);
      helpers.commitStandby(state);

      if (!command.holdTriggers) {
        const postDrain = helpers.drainCurrentTriggerFrame(state, catalog, triggerOpts);
        if (postDrain.status === "PENDING_PROMPT") return postDrain;
      }

      return out;
    }

    // -----------------------------------------------------------------------
    // Core BS Mechanic: USE_GOD_SKILL (創界神【神技／契約技】)
    // -----------------------------------------------------------------------
    case "USE_GOD_SKILL": {
      const player = command.player || state.activePlayer;
      const inst = state.cards[command.cardId];
      if (!inst || inst.controller !== player || inst.zone !== "god" || inst.faceDown || inst.isSoulState) {
        return createActionOutcome({ status: "CANCELLED" });
      }

      const flashCheck = validateFlashPriorityIfInAttack(state, player);
      if (!flashCheck.ok) return createActionOutcome({ status: "CANCELLED" });

      const computed = computeBoardState(state, catalog);
      const comp = computed.cards[command.cardId];
      if (!comp || comp.isStandbyLeaving) return createActionOutcome({ status: "CANCELLED" });

      const movePerm = checkActionPermission(state, computed, { type: "MOVE_CORES_FROM_CARD", cardId: inst.id, player });
      if (!movePerm.allowed) return createActionOutcome({ status: "CANCELLED" });

      const cost = Math.max(0, Number(command.cost ?? 0));
      if (inst.cores < cost) return createActionOutcome({ status: "CANCELLED" });

      const cat = getCardCatalog(inst, catalog);
      const cardEffects = Array.isArray(cat?.effects) ? cat.effects : [];
      const skillName = String(command.skillName || "");

      let chosenEf = null;
      let chosenIdx = command.effectIndex ?? null;
      if (chosenIdx != null) {
        chosenEf = cardEffects[chosenIdx] || null;
      } else {
        const skillCandidates = cardEffects
          .map((ef, idx) => ({ ef, idx }))
          .filter(({ ef }) =>
            ef.kind === "TRIGGERED" &&
            Array.isArray(ef.events) &&
            (ef.events.includes("FLASH_WINDOW") || ef.events.includes("MAIN_STEP_ACTIVATE")) &&
            /技/.test(ef.header || "")
          );
        const exact = skillCandidates.find(({ ef }) => {
          const h = String(ef.header || "");
          if (skillName && h.includes(skillName)) return true;
          const mCost = h.match(/[：:]\s*(\d+)/);
          return mCost && Number(mCost[1]) === cost;
        });
        const picked = exact || skillCandidates[0] || null;
        if (picked) {
          chosenEf = picked.ef;
          chosenIdx = picked.idx;
        }
      }

      if (chosenEf) {
        const minLv = Number(chosenEf.minLv ?? 0);
        if (minLv > 0 && comp.effectiveLv < minLv) {
          return createActionOutcome({ status: "CANCELLED" });
        }
      }

      const scriptHandlesCores = Boolean(chosenEf?.script && scriptPaysSelfCoresToSpace(chosenEf.script));
      if (!scriptHandlesCores && cost > 0) {
        inst.cores -= cost;
      }

      if (chosenEf?.script) {
        const out = helpers.executeEffectCommand(state, {
          ...command,
          type: "EXECUTE_EFFECT",
          sourceCardId: inst.id,
          effectIndex: chosenIdx,
          effect: chosenEf,
          owner: player,
          sourceType: comp.type,
          cause: "god_skill"
        }, catalog);
        if (out.status === "CANCELLED" || out.status === "NONE") {
          if (!scriptHandlesCores && cost > 0) inst.cores += cost;
          return out;
        }
        if (out.status === "PENDING_PROMPT") {
          if (flashCheck.inFlash && state.v2.pendingPrompt) {
            state.v2.pendingPrompt.continuation = state.v2.pendingPrompt.continuation || {};
            state.v2.pendingPrompt.continuation.finalizeFlash = { player };
          }
          return out;
        }
        if (flashCheck.inFlash) advanceFlashAfterAction(state, player);
        if (state.v2.activeBattle) state.v2.activeBattle.hasBoardMutation = true;
        return out;
      }

      helpers.emitEvent(state, catalog, {
        type: "AFTER_GOD_SKILL_USED",
        cardId: inst.id,
        targetCardId: inst.id,
        owner: player,
        skillName,
        cost,
        byOwner: player,
        byOwnEffect: true,
        sourceCardId: inst.id
      });
      if (flashCheck.inFlash) advanceFlashAfterAction(state, player);
      if (state.v2.activeBattle) state.v2.activeBattle.hasBoardMutation = true;
      helpers.runPostEffectSBA(state, catalog);
      helpers.commitStandby(state);

      if (!command.holdTriggers) {
        const postDrain = helpers.drainCurrentTriggerFrame(state, catalog, triggerOpts);
        if (postDrain.status === "PENDING_PROMPT") return postDrain;
      }

      return createActionOutcome({ status: "FULL", requestedCount: 1, actualCount: 1, affectedIds: [inst.id] });
    }

    // -----------------------------------------------------------------------
    // Core BS Mechanic: ORACLE_MILL (創界神《神託》破棄 + 加 Core + 自回觸發)
    // -----------------------------------------------------------------------
    case "ORACLE_MILL": {
      const player = command.player || state.activePlayer;
      const computed = computeBoardState(state, catalog);
      const millPerm = checkActionPermission(state, computed, { type: "MILL_DECK", player });
      if (!millPerm.allowed) return createActionOutcome({ status: "CANCELLED" });

      const count = Math.max(1, Number(command.count ?? 3));
      const candidateIds = Array.isArray(command.cardIds) && command.cardIds.length > 0
        ? command.cardIds.filter(cid => state.cards[cid] && state.cards[cid].owner === player && state.cards[cid].zone === "deck")
        : Object.values(state.cards)
            .filter(c => c && c.owner === player && c.zone === "deck")
            .slice(0, count)
            .map(c => c.id);

      const godInst = command.godCardId ? state.cards[command.godCardId] : null;
      const matchedSet = new Set(Array.isArray(command.matchedCardIds) ? command.matchedCardIds : []);
      const grantCores = command.grantCores != null ? Math.max(0, Number(command.grantCores)) : matchedSet.size;
      if (godInst && godInst.zone === "god" && grantCores > 0) {
        godInst.cores += grantCores;
      }

      const milledIds = [];
      for (const cid of candidateIds) {
        const c = state.cards[cid];
        if (!c) continue;
        c.zone = "trash";
        c.faceDown = false;
        milledIds.push(cid);
        helpers.emitEvent(state, catalog, {
          type: "ON_MILLED_FROM_DECK",
          cardId: cid,
          targetCardId: cid,
          owner: player,
          cause: "self_oracle",
          byOwner: player,
          byOwnEffect: true,
          sourceCardId: command.godCardId || null
        });
        helpers.emitEvent(state, catalog, {
          type: "AFTER_OWN_HAND_OR_DECK_TO_TRASH",
          cardId: cid,
          targetCardId: cid,
          owner: player,
          cause: "self_oracle",
          byOwner: player,
          byOwnEffect: true,
          sourceCardId: command.godCardId || null
        });
      }

      helpers.runPostEffectSBA(state, catalog);
      helpers.commitStandby(state);

      if (!command.holdTriggers) {
        const postDrain = helpers.drainCurrentTriggerFrame(state, catalog, triggerOpts);
        if (postDrain.status === "PENDING_PROMPT") return postDrain;
      }

      return createActionOutcome({
        status: milledIds.length > 0 ? "FULL" : "NONE",
        requestedCount: count,
        actualCount: milledIds.length,
        affectedIds: milledIds
      });
    }

    // -----------------------------------------------------------------------
    // Core BS Mechanic: GRAN_RELEASE (跨多張創界神【界放】)
    // -----------------------------------------------------------------------
    case "GRAN_RELEASE": {
      const player = command.player || state.activePlayer;
      return helpers.executeEffectCommand(state, {
        ...command,
        type: "EXECUTE_EFFECT",
        owner: player,
        cause: "gran_release",
        effect: {
          script: {
            op: "GRAN_RELEASE",
            amount: Number(command.amount ?? 1),
            colors: command.colors || undefined,
            families: command.families || undefined,
            nameIncludes: command.nameIncludes || undefined,
            donorPlan: command.donorPlan || undefined
          }
        }
      }, catalog);
    }

    default:
      return null;
  }
}
