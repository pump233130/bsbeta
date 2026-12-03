/**
 * Battle Spirits Engine v2 — Phase 3 UI Bridge, Single-Gate Manual Isolation,
 * Tabletop Primitives, Prompt Overlay HUD, and Privacy-Safe Firebase Sync.
 *
 * Strict Boundaries:
 * 1. Zero disruption to existing black-gold UI, Canvas FX, IndexedDB images, 3D flips, responsive layout.
 * 2. Single-Gate Manual Isolation: when `isFullManualMode()` is true, EngineV2 & Prompt interception
 *    are 100% bypassed; switching into manual mode purges transient v2 runtime state while preserving
 *    all board cards, positions, cores, rotations, faceDown, isSoulState, and Firebase sync.
 * 3. Privacy-Safe Firebase Sync: uses `serialize.js` (`serializeEngineState`, `hydrateEngineState`,
 *    `redactStateForPlayer`) so opponent hidden hands, face-down bursts, decks, and blind_shuffled
 *    prompt internals are NEVER leaked over the wire, while supporting seamless cross-client RESOLVE_PROMPT.
 */
(function (root) {
  "use strict";

  const ZONE_TO_V2 = Object.freeze({
    deck: "deck",
    hand: "hand",
    field: "field",
    god: "god",
    trash: "trash",
    openhand: "openhand",
    burst: "burst",
    mirage: "mirage",
    exclude: "removed",
    removed: "removed",
    reveal: "reveal"
  });

  function getEngine() {
    return root.BSEngineV2 || null;
  }

  function isManualGateActive() {
    return Boolean(typeof root.isFullManualMode === "function" && root.isFullManualMode());
  }

  function getShellState() {
    if (root.gameState) return root.gameState;
    try { if (typeof gameState !== "undefined" && gameState) return gameState; } catch (_e) {}
    return null;
  }

  function getLocalViewerRole(shellState) {
    const st = shellState || getShellState();
    const vm = String(st?.viewMode || "SPECTATOR").toUpperCase();
    if (vm === "P1") return "p1";
    if (vm === "P2") return "p2";
    return "spectator";
  }

  // =========================================================================
  // Zone & Card Number Helpers
  // =========================================================================
  function parseShellZone(zoneStr, cardObj, shellState) {
    const z = String(zoneStr || "");
    if (!z) return { zone: "field", zoneOwner: cardObj?.owner || "p1" };
    if (z.startsWith("deck-")) return { zone: "deck", zoneOwner: z.slice(5) };
    if (z.startsWith("hand-")) return { zone: "hand", zoneOwner: z.slice(5) };
    if (z.startsWith("field-")) return { zone: "field", zoneOwner: z.slice(6) };
    if (z.startsWith("zone-god-")) return { zone: "god", zoneOwner: z.slice(9) };
    if (z.startsWith("zone-trash-")) return { zone: "trash", zoneOwner: z.slice(11) };
    if (z.startsWith("zone-openhand-")) return { zone: "openhand", zoneOwner: z.slice(14) };
    if (z.startsWith("zone-exclude-")) return { zone: "removed", zoneOwner: z.slice(13) };
    if (z.startsWith("reveal-")) return { zone: "reveal", zoneOwner: z.slice(7) };
    if (z.startsWith("zone-burst-")) {
      const zOwner = z.slice(11);
      const isMirage = Boolean(
        cardObj?.v2IsMirage ||
        shellState?.v2Engine?.mirageCardIds?.[zOwner] === cardObj?.id ||
        (!cardObj?.isFaceDown && cardObj?.catalogNumber && isCardMirageCandidate(cardObj))
      );
      return { zone: isMirage ? "mirage" : "burst", zoneOwner: zOwner };
    }
    return { zone: ZONE_TO_V2[z] || "field", zoneOwner: cardObj?.owner || "p1" };
  }

  function v2ZoneToShellZone(v2Zone, owner) {
    const ow = owner === "p2" ? "p2" : "p1";
    switch (v2Zone) {
      case "deck": return `deck-${ow}`;
      case "hand": return `hand-${ow}`;
      case "field": return `field-${ow}`;
      case "god": return `zone-god-${ow}`;
      case "trash": return `zone-trash-${ow}`;
      case "openhand": return `zone-openhand-${ow}`;
      case "burst": return `zone-burst-${ow}`;
      case "mirage": return `zone-burst-${ow}`;
      case "removed": return `zone-exclude-${ow}`;
      case "reveal": return `reveal-${ow}`;
      default: return `field-${ow}`;
    }
  }

  function parseTurnFaceNumber(rawNum) {
    const s = String(rawNum || "").trim().toUpperCase();
    const m = s.match(/^([A-Z0-9_][A-Z0-9_-]*?)(?:\s*\(([AB])\)|_([AB]))$/);
    if (!m) return null;
    const base = m[1];
    const side = m[2] || m[3];
    return { base, side, aNum: `${base}(A)`, bNum: `${base}(B)` };
  }

  function isCardMirageCandidate(cardObj) {
    const num = String(cardObj?.catalogNumber || "").trim().toUpperCase();
    if (!num) return false;
    const cat = root.catalogByNumber?.get(num);
    if (!cat) return false;
    if (cat.mirageCost != null) return true;
    return Array.isArray(cat.structuredEffects) && cat.structuredEffects.some(e => e?.kind === "MIRAGE_RULE");
  }

  function normalizeShellPhaseToV2(phase) {
    const p = String(phase || "MAIN").toLowerCase();
    const valid = ["start", "core", "draw", "refresh", "main", "attack", "end"];
    return valid.includes(p) ? p : "main";
  }

  function v2PhaseToShellPhase(phase) {
    return String(phase || "main").toUpperCase();
  }

  // =========================================================================
  // Lazy Migrated V2 Catalog Cache
  // =========================================================================
  const _v2CatalogCache = new Map();

  function buildV2CatalogMap(sourceCatalog) {
    const eng = getEngine();
    if (!eng) return new Map();

    // If caller passed a custom Map or Object catalog (e.g. in tests), honor it directly
    if (sourceCatalog instanceof Map) return sourceCatalog;
    if (sourceCatalog && typeof sourceCatalog === "object" && !Array.isArray(sourceCatalog)) {
      const m = new Map();
      for (const [k, v] of Object.entries(sourceCatalog)) {
        const key = String(k).trim().toUpperCase();
        m.set(key, v?.schemaVersion === 2 ? v : eng.migrateCardV28ToV2(v));
      }
      return m;
    }

    // Build / refresh from browser global catalogByNumber or catalogEntries
    const globalMap = root.catalogByNumber instanceof Map ? root.catalogByNumber : null;
    if (globalMap) {
      for (const [rawKey, rawCard] of globalMap.entries()) {
        const key = String(rawKey || rawCard?.number || "").trim().toUpperCase();
        if (!key || !rawCard) continue;
        if (!_v2CatalogCache.has(key)) {
          try {
            _v2CatalogCache.set(key, rawCard.schemaVersion === 2 ? rawCard : eng.migrateCardV28ToV2(rawCard));
          } catch (_err) {
            // Skip malformed catalog entry without crashing UI
          }
        }
      }
    } else if (Array.isArray(root.catalogEntries)) {
      for (const rawCard of root.catalogEntries) {
        const key = String(rawCard?.number || "").trim().toUpperCase();
        if (!key) continue;
        if (!_v2CatalogCache.has(key)) {
          try {
            _v2CatalogCache.set(key, rawCard.schemaVersion === 2 ? rawCard : eng.migrateCardV28ToV2(rawCard));
          } catch (_err) {}
        }
      }
    }
    return _v2CatalogCache;
  }

  function invalidateCatalogCard(cardNumber) {
    if (!cardNumber) {
      _v2CatalogCache.clear();
      return;
    }
    const key = String(cardNumber).trim().toUpperCase();
    _v2CatalogCache.delete(key);
  }

  // =========================================================================
  // 5 Pure Tabletop Visual Primitives (Available in Full Manual Mode, 0 Rules)
  // =========================================================================
  const BSTabletopPrimitives = {
    attachBraveVisual(shellState, braveId, hostId, slot = "default") {
      const st = shellState || getShellState();
      if (!st?.cards) return false;
      const brave = st.cards[braveId];
      const host = st.cards[hostId];
      if (!brave || !host || braveId === hostId) return false;
      if (slot === "left") {
        brave.leftHostId = hostId;
        brave.braveHostId = hostId;
      } else if (slot === "right") {
        brave.rightHostId = hostId;
        if (!brave.braveHostId) brave.braveHostId = hostId;
      } else {
        brave.braveHostId = hostId;
      }
      brave.zone = host.zone;
      if (typeof root.updateAllUI === "function") root.updateAllUI();
      return true;
    },

    detachBraveVisual(shellState, braveId, slot = "all") {
      const st = shellState || getShellState();
      const brave = st?.cards?.[braveId];
      if (!brave) return false;
      if (slot === "left") {
        brave.leftHostId = null;
        if (brave.braveHostId && !brave.rightHostId) brave.braveHostId = null;
      } else if (slot === "right") {
        brave.rightHostId = null;
        if (brave.braveHostId && !brave.leftHostId) brave.braveHostId = null;
      } else {
        brave.braveHostId = null;
        brave.leftHostId = null;
        brave.rightHostId = null;
      }
      if (typeof root.updateAllUI === "function") root.updateAllUI();
      return true;
    },

    attachAdventVisual(shellState, topId, underId) {
      const st = shellState || getShellState();
      if (!st?.cards) return false;
      const top = st.cards[topId];
      const under = st.cards[underId];
      if (!top || !under || topId === underId) return false;
      under.adventHostId = topId;
      under.zone = top.zone;
      if (typeof root.layoutAdvents === "function") root.layoutAdvents();
      if (typeof root.updateAllUI === "function") root.updateAllUI();
      return true;
    },

    getAdventStackVisual(shellState, hostId) {
      const st = shellState || getShellState();
      if (!st?.cards || !hostId) return [];
      return Object.values(st.cards)
        .filter(c => c && c.adventHostId === hostId)
        .sort((a, b) => (a.adventOrder || 0) - (b.adventOrder || 0));
    },

    openStartingContractPicker(owner) {
      if (typeof root.renderContractCards === "function") {
        root.renderContractCards(owner);
        return true;
      }
      return false;
    },

    toggleRevealTrayVisual(owner, cardIds) {
      const st = shellStateOrDefault();
      if (!st) return false;
      const ow = owner === "p2" ? "p2" : "p1";
      st.revealWindows = st.revealWindows || { p1: null, p2: null };
      if (Array.isArray(cardIds) && cardIds.length > 0) {
        st.revealWindows[ow] = {
          owner: ow,
          cardIds: cardIds.slice(),
          updatedAt: Date.now()
        };
      } else {
        st.revealWindows[ow] = null;
      }
      if (typeof root.renderRevealWindow === "function") root.renderRevealWindow(ow);
      return true;
    },

    toggleSoulStateVisual(shellState, cardId, forceState = null) {
      const st = shellState || getShellState();
      const card = st?.cards?.[cardId];
      if (!card) return false;
      card.isSoulState = forceState === null ? !card.isSoulState : Boolean(forceState);
      if (typeof document !== "undefined" && typeof root.updateCardSoulStateVisual === "function") {
        const el = document.getElementById(cardId);
        if (el) root.updateCardSoulStateVisual(card, el);
      }
      return card.isSoulState;
    }
  };

  function shellStateOrDefault() {
    return getShellState();
  }

  // =========================================================================
  // Bidirectional State Projection: Shell gameState <-> Canonical v2 GameState
  // =========================================================================
  function shellToV2State(shellState, existingV2Runtime = null) {
    const eng = getEngine();
    if (!eng) throw new Error("BSEngineV2 bundle is not loaded");
    const st = shellState || getShellState();
    if (!st) return eng.createEmptyGameState();

    const v2State = eng.createEmptyGameState({
      turn: Number(st.turnCount ?? 1),
      activePlayer: st.activeTurnPlayer === "p2" ? "p2" : "p1",
      phase: normalizeShellPhaseToV2(st.currentPhase)
    });

    // Player counters & soul core
    for (const pid of ["p1", "p2"]) {
      const p = v2State.players[pid];
      p.life = Number(st[`${pid}_life`] ?? 5);
      p.reserve = Number(st[`${pid}_reserve`] ?? 3);
      p.count = Number(st[`${pid}_count`] ?? 0);
      p.trashCores = Number(st[`${pid}_trash_core`] ?? 0);
      const rawSoul = st.soulCoreLocation?.[pid] || "reserve";
      if (rawSoul === "reserve" || rawSoul === "trash" || rawSoul === "removed") {
        p.soulCoreZone = rawSoul;
      } else if (String(rawSoul).startsWith("card:")) {
        p.soulCoreZone = String(rawSoul);
      } else {
        p.soulCoreZone = `card:${rawSoul}`;
      }
    }

    // Build advent underCardIds lookup
    const underMap = new Map();
    for (const c of Object.values(st.cards || {})) {
      if (c && c.adventHostId) {
        if (!underMap.has(c.adventHostId)) underMap.set(c.adventHostId, []);
        underMap.get(c.adventHostId).push(c.id);
      }
    }

    // Cards — preserve p1Deck/p2Deck shuffled order before remaining cards
    const orderedIds = [];
    const seenIds = new Set();
    for (const dk of ["p1Deck", "p2Deck"]) {
      if (Array.isArray(st[dk])) {
        for (const did of st[dk]) {
          if (did && st.cards?.[did] && !seenIds.has(did)) {
            seenIds.add(did);
            orderedIds.push(did);
          }
        }
      }
    }
    for (const id of Object.keys(st.cards || {})) {
      if (!seenIds.has(id)) {
        seenIds.add(id);
        orderedIds.push(id);
      }
    }
    for (const id of orderedIds) {
      const c = st.cards?.[id];
      if (!c) continue;
      const owner = c.owner === "p2" ? "p2" : "p1";
      const { zone, zoneOwner } = parseShellZone(c.zone, c, st);
      const controller = zone === "field" || zone === "god" ? (zoneOwner === "p2" ? "p2" : "p1") : owner;
      const rawNum = String(c.catalogNumber || "").trim().toUpperCase();
      const tf = parseTurnFaceNumber(rawNum);
      const side = tf?.side === "B" ? "B" : "A";
      const catalogNumber = tf ? tf.aNum : (rawNum || "__UNKNOWN__");
      const bSideCatalogNumber = tf ? tf.bNum : null;
      const hasSoulCore =
        v2State.players[owner].soulCoreZone === `card:${id}` ||
        v2State.players[controller].soulCoreZone === `card:${id}`;

      const deg = ((Number(c.rotation || 0) % 360) + 360) % 360;
      const inst = eng.createCardInstance({
        id,
        catalogNumber,
        bSideCatalogNumber,
        owner,
        controller,
        zone,
        cores: Number(c.cores || 0),
        hasSoulCore,
        exhausted: deg !== 0,
        heavyExhausted: deg === 180,
        faceDown: Boolean(c.isFaceDown),
        side,
        isSoulState: Boolean(c.isSoulState),
        braveHostId: c.braveHostId || null,
        braveSlot: c.braveSlot || null,
        leftHostId: c.leftHostId || null,
        rightHostId: c.rightHostId || null,
        adventHostId: c.adventHostId || null,
        underCardIds: underMap.get(id) || []
      });

      v2State.cards[id] = inst;

      if (zone === "burst" && !v2State.players[owner].burstCardId) {
        v2State.players[owner].burstCardId = id;
      } else if (zone === "mirage" && !v2State.players[owner].mirageCardId) {
        v2State.players[owner].mirageCardId = id;
      }
    }

    // Preserve existing v2 runtime internals (standby, triggerFrames, pendingPrompt, modifiers, usage, activeBattle)
    const rt = existingV2Runtime || st.v2Engine || null;
    if (rt && typeof rt === "object") {
      const hydrated = eng.hydrateEngineState({
        ...v2State,
        v2: rt
      });
      v2State.v2 = hydrated.v2;
    }

    // Sync activeBattle from shell if v2 runtime doesn't already have one
    if (!v2State.v2.activeBattle && st.activeBattle && st.activeBattle.attackerId) {
      const ab = st.activeBattle;
      const atkP = ab.attackerOwner === "p2" ? "p2" : "p1";
      const defP = ab.defenderOwner === "p2" ? "p2" : (atkP === "p1" ? "p2" : "p1");
      v2State.v2.activeBattle = {
        battleId: ab.battleId || 1,
        attackerId: ab.attackerId,
        attackerPlayer: atkP,
        defenderPlayer: defP,
        blockerId: ab.blockerId || null,
        secondaryBlockerId: ab.secondaryBlockerId || null,
        wasBlocked: Boolean(ab.blockerId || ab.status === "BLOCKED"),
        step: ab.step || (ab.status === "BLOCKED" ? "FLASH_2" : "FLASH_1"),
        flashPriority: ab.flashTurn || defP,
        consecutivePasses: Number(ab.flashPassedCount || 0),
        battleDestroyedIds: [],
        lifeDamaged: Boolean(ab.lifeDamaged),
        hasBoardMutation: Boolean(ab.hasBoardMutation),
        hadBattleTriggers: Boolean(ab.hadBattleTriggers),
        lifeDamageOverride: ab.lifeDamageCustom ? Number(ab.lifeDamage || 0) : null,
        noDestroyOverride: Boolean(ab.noDestroyOverride),
        lastClashOutcome: ab.lastClashOutcome || null,
        pendingClashResolve: Boolean(ab.pendingClashResolve)
      };
    }

    return v2State;
  }

  function applyV2StateToShell(v2State, shellState, opts = {}) {
    const st = shellState || getShellState();
    if (!st || !v2State) return st;

    st.turnCount = Number(v2State.turn ?? st.turnCount ?? 1);
    st.activeTurnPlayer = v2State.activePlayer === "p2" ? "p2" : "p1";
    st.currentPhase = v2PhaseToShellPhase(v2State.phase);

    // Counters & soul core
    st.soulCoreLocation = st.soulCoreLocation || { p1: "reserve", p2: "reserve" };
    for (const pid of ["p1", "p2"]) {
      const p = v2State.players?.[pid];
      if (!p) continue;
      st[`${pid}_life`] = Number(p.life ?? 0);
      st[`${pid}_reserve`] = Number(p.reserve ?? 0);
      st[`${pid}_count`] = Number(p.count ?? 0);
      st[`${pid}_trash_core`] = Number(p.trashCores ?? 0);
      const sz = String(p.soulCoreZone || "reserve");
      st.soulCoreLocation[pid] = sz.startsWith("card:") ? sz.slice(5) : sz;
    }

    // Cards — preserve ALL visual-only shell metadata (x, y, rx, ry, zOrder, imgBase64, etc.)
    const v2Cards = v2State.cards || {};
    let maxZOrder = 0;
    for (const sc of Object.values(st.cards || {})) {
      if (sc && Number(sc.zOrder || 0) > maxZOrder) maxZOrder = Number(sc.zOrder || 0);
    }

    for (const [id, inst] of Object.entries(v2Cards)) {
      const existing = st.cards[id];
      const prevZone = existing?.zone || null;
      const owner = inst.owner === "p2" ? "p2" : "p1";
      const zoneOwner = inst.zone === "field" || inst.zone === "god"
        ? (inst.controller === "p2" ? "p2" : "p1")
        : owner;
      const targetShellZone = v2ZoneToShellZone(inst.zone, zoneOwner);
      const nextCatalogNum = inst.catalogNumber === "__HIDDEN__"
        ? (existing?.catalogNumber || "")
        : (inst.side === "B" && inst.bSideCatalogNumber ? inst.bSideCatalogNumber : inst.catalogNumber);

      if (existing) {
        const wasB = parseTurnFaceNumber(existing.catalogNumber)?.side === "B";
        existing.owner = owner;
        existing.zone = targetShellZone;
        existing.cores = Number(inst.cores || 0);
        existing.rotation = inst.heavyExhausted ? 180 : (inst.exhausted ? 90 : 0);
        existing.isFaceDown = Boolean(inst.faceDown);
        existing.isSoulState = Boolean(inst.isSoulState);
        existing.braveHostId = inst.braveHostId || null;
        existing.braveSlot = inst.braveSlot || null;
        existing.leftHostId = inst.leftHostId || null;
        existing.rightHostId = inst.rightHostId || null;
        existing.adventHostId = inst.adventHostId || null;
        existing.v2IsMirage = inst.zone === "mirage";
        if (nextCatalogNum && nextCatalogNum !== "__UNKNOWN__") {
          existing.catalogNumber = nextCatalogNum;
        }
        // If flipped B -> A (e.g. left field), restore front face image if helper exists
        if (wasB && inst.side === "A" && typeof root.restoreTurnFront === "function") {
          root.restoreTurnFront(existing);
        } else if (!wasB && inst.side === "B") {
          const catB = root.catalogByNumber?.get(nextCatalogNum);
          const bImg = (typeof root.resolveTurnImage === "function" && root.resolveTurnImage(existing)) ||
            catB?.image || catB?.imgBase64 || "";
          if (bImg) existing.imgBase64 = bImg;
        }
      } else {
        st.cards[id] = {
          id,
          owner,
          zone: targetShellZone,
          x: 0,
          y: 0,
          rotation: inst.heavyExhausted ? 180 : (inst.exhausted ? 90 : 0),
          isFaceDown: Boolean(inst.faceDown),
          isSoulState: Boolean(inst.isSoulState),
          cores: Number(inst.cores || 0),
          catalogNumber: nextCatalogNum === "__UNKNOWN__" ? "" : nextCatalogNum,
          braveHostId: inst.braveHostId || null,
          braveOrder: 0,
          braveSlot: inst.braveSlot || null,
          leftHostId: inst.leftHostId || null,
          rightHostId: inst.rightHostId || null,
          adventHostId: inst.adventHostId || null,
          adventOrder: 0,
          v2IsMirage: inst.zone === "mirage",
          battleState: "",
          zOrder: 1,
          imgBase64: (nextCatalogNum && (root.catalogByNumber?.get(nextCatalogNum)?.image || root.catalogByNumber?.get(nextCatalogNum)?.imgBase64)) || ""
        };
      }

      const cardObj = st.cards[id];
      if (prevZone !== targetShellZone) {
        cardObj.zOrder = ++maxZOrder;
        if (prevZone?.startsWith("deck-") || targetShellZone.startsWith("deck-")) {
          for (const dk of ["p1Deck", "p2Deck"]) {
            if (Array.isArray(st[dk])) {
              const idx = st[dk].indexOf(id);
              if (idx !== -1) st[dk].splice(idx, 1);
            }
          }
          if (targetShellZone === "deck-p1" || targetShellZone === "deck-p2") {
            const dk = targetShellZone === "deck-p2" ? "p2Deck" : "p1Deck";
            if (!Array.isArray(st[dk])) st[dk] = [];
            st[dk].push(id);
          }
        }
        if (!targetShellZone.startsWith("field-")) {
          cardObj.battleState = "";
        } else if (cardObj.rx == null || cardObj.ry == null) {
          const offset = (Object.values(st.cards).filter(o => o && o.zone === targetShellZone && o.id !== id).length % 5) * 0.035;
          cardObj.rx = Number(Math.max(0.1, Math.min(0.85, 0.44 + offset)).toFixed(4));
          cardObj.ry = Number(Math.max(0.1, Math.min(0.85, 0.36 + offset)).toFixed(4));
          if (typeof root.getFieldUsableBounds === "function") {
            const b = root.getFieldUsableBounds(targetShellZone);
            if (b) {
              cardObj.x = Math.round(b.minX + cardObj.rx * b.spanX);
              cardObj.y = Math.round(b.minY + cardObj.ry * b.spanY);
            }
          }
        }
        if (
          targetShellZone.startsWith("zone-trash-") ||
          targetShellZone.startsWith("zone-exclude-") ||
          targetShellZone.startsWith("zone-openhand-")
        ) {
          cardObj.isFaceDown = false;
          cardObj.rotation = 0;
        }
      }
    }

    // Sync activeBattle back to shell
    const vb = v2State.v2?.activeBattle || null;
    if (vb && vb.attackerId && st.cards[vb.attackerId]) {
      const atkP = vb.attackerPlayer || vb.attackerOwner || "p1";
      const defP = vb.defenderPlayer || vb.defenderOwner || (atkP === "p1" ? "p2" : "p1");
      let previewDmg = st.activeBattle?.lifeDamage ?? 1;
      try {
        const eng = getEngine();
        if (eng?.computeBoardState && eng?.computeUnblockedBattleDamage) {
          const board = eng.computeBoardState(v2State, buildV2CatalogMap());
          previewDmg = eng.computeUnblockedBattleDamage(v2State, board, vb).damage;
        }
      } catch (_e) {}
      st.activeBattle = {
        battleId: vb.battleId || 1,
        attackerId: vb.attackerId,
        attackerOwner: atkP,
        defenderOwner: defP,
        blockerId: vb.blockerId || null,
        secondaryBlockerId: vb.secondaryBlockerId || null,
        status: vb.blockerId ? "BLOCKED" : "DECLARE",
        step: vb.step,
        flashTurn: vb.flashPriority || null,
        flashPassedCount: Number(vb.consecutivePasses || 0),
        lifeDamage: vb.lifeDamageOverride != null ? vb.lifeDamageOverride : previewDmg,
        lifeDamageCustom: vb.lifeDamageOverride != null,
        hasBoardMutation: Boolean(vb.hasBoardMutation),
        hadBattleTriggers: Boolean(vb.hadBattleTriggers),
        noDestroyOverride: Boolean(vb.noDestroyOverride),
        lastClashOutcome: vb.lastClashOutcome || null,
        pendingClashResolve: Boolean(vb.pendingClashResolve)
      };
      for (const c of Object.values(st.cards)) {
        if (!c) continue;
        if (c.id === vb.attackerId) c.battleState = "attacking";
        else if ((vb.blockerId && c.id === vb.blockerId) || (vb.secondaryBlockerId && c.id === vb.secondaryBlockerId)) c.battleState = "blocking";
        else if (c.battleState) c.battleState = "";
      }
      if (vb.step !== "BLOCK_DECLARE" && typeof root.setIsPickingBlockerMode === "function") {
        root.setIsPickingBlockerMode(false);
      }
    } else if (!vb && st.activeBattle && !opts.preserveShellBattle) {
      for (const c of Object.values(st.cards)) {
        if (c && c.battleState) c.battleState = "";
      }
      st.activeBattle = null;
      if (typeof root.setIsPickingBlockerMode === "function") {
        root.setIsPickingBlockerMode(false);
      }
    }

    // Persist v2 runtime sub-object on shell state (for inspection & local continuity)
    st.v2Engine = JSON.parse(JSON.stringify(v2State.v2));
    st.v2Engine.mirageCardIds = {
      p1: v2State.players.p1.mirageCardId || null,
      p2: v2State.players.p2.mirageCardId || null
    };

    if (!opts.skipDOMRefresh) {
      if (typeof document !== "undefined") {
        const sortedCards = Object.values(st.cards || {}).sort((a, b) => (a?.zOrder || 0) - (b?.zOrder || 0));
        for (const c of sortedCards) {
          if (!c) continue;
          if (c.zone && c.zone.startsWith("deck-")) {
            document.getElementById(c.id)?.remove();
            continue;
          }
          let el = document.getElementById(c.id);
          if (!el && typeof root.createCardElement === "function") {
            el = root.createCardElement(c);
          }
          if (!el) continue;
          const zoneEl = c.zone ? document.getElementById(c.zone) : null;
          if (zoneEl && el.parentElement !== zoneEl) {
            zoneEl.appendChild(el);
          }
          if (c.zone && c.zone.startsWith("field-")) {
            el.style.position = "absolute";
            if (typeof root.getVisualFieldX === "function" && typeof root.getVisualFieldY === "function") {
              el.style.left = `${root.getVisualFieldX(c.zone, c.x || 0, c.rx)}px`;
              el.style.top = `${root.getVisualFieldY(c.zone, c.y || 0, c.ry)}px`;
            }
            el.style.zIndex = String(c.zOrder || 1);
          } else {
            el.style.position = "";
            el.style.left = "";
            el.style.top = "";
          }
          if (typeof root.applyCardVisualState === "function") {
            root.applyCardVisualState(c, el);
          }
          if (typeof root.updateCardSoulStateVisual === "function") {
            root.updateCardSoulStateVisual(c, el);
          }
        }
      }
      if (typeof root.updateAllUI === "function") {
        root.updateAllUI();
      }
      if (typeof document !== "undefined" && typeof root.syncBattleCardHighlights === "function") {
        root.syncBattleCardHighlights();
      }
    }
    return st;
  }

  // =========================================================================
  // Privacy-Safe Multiplayer Sync + Cross-Client RESOLVE_PROMPT & v2BattleCommand
  // =========================================================================
  let _authoritativeV2State = null; // Held ONLY in local memory (never emitted unredacted!)
  let _activeRemotePrompt = null;   // Redacted prompt received from remote peer
  let _lastHandledPromptResponseTs = 0;
  let _pendingOutboundPromptResponse = null;
  let _lastHandledBattleCommandTs = 0;
  let _pendingOutboundBattleCommand = null;
  let _ownsAuthoritativeBattle = false;
  let _battleAnimBusy = false;
  let _v2SyncRevision = 0;
  let _lastOutboundTs = 0;

  function nextOutboundTs() {
    _lastOutboundTs = Math.max(Date.now(), _lastOutboundTs + 1);
    return _lastOutboundTs;
  }

  /**
   * Build a viewer-safe redacted state using serialize.js `redactStateForPlayer`.
   * Guaranteed to mask hidden hands, face-down bursts, decks, and private prompt internals.
   */
  function getRedactedStateForViewer(v2State, viewerRole) {
    const eng = getEngine();
    if (!eng || !v2State) return null;
    return eng.redactStateForPlayer(v2State, viewerRole || "spectator");
  }

  /**
   * Build the privacy-safe wire payload to embed into Firebase room stateJson.
   *
   * SECURITY INVARIANT:
   * Because Firebase room stateJson is readable by all room participants, the wire payload
   * ALWAYS uses `redactStateForPlayer(v2State, "spectator")` so NEITHER player's hidden hand,
   * face-down burst, deck cards, nor `blind_shuffled`/`owner_only` continuation internals EVER
   * cross the wire in cleartext!
   *
   * Each client merges ONLY its own local private hand cards on hydrate to reconstruct its
   * exact `redactStateForPlayer(state, myRole)` view.
   */
  function buildOutboundSyncPatch(shellState, opts = {}) {
    const eng = getEngine();
    const st = shellState || getShellState();
    if (!eng || !st) return null;

    if (isManualGateActive() && !opts.force) {
      return {
        v2ManualBypass: true,
        v2SharedState: null,
        v2PromptHeader: null,
        v2PromptResponse: null,
        v2BattleCommand: null
      };
    }

    const sourceV2 = _authoritativeV2State || shellToV2State(st);
    // Apply canonical redactStateForPlayer for shared wire projection (hides ALL hidden hands/bursts/decks)
    const wireState = eng.redactStateForPlayer(sourceV2, "spectator");
    const rawPrompt = sourceV2.v2?.pendingPrompt || null;

    let promptHeader = null;
    if (rawPrompt) {
      promptHeader = {
        promptId: rawPrompt.promptId,
        type: rawPrompt.type,
        subType: rawPrompt.subType || null,
        player: rawPrompt.player,
        visibility: rawPrompt.visibility || "public",
        count: rawPrompt.count ?? rawPrompt.maxSelect ?? 1,
        minSelect: rawPrompt.minSelect ?? (rawPrompt.optional ? 0 : 1),
        maxSelect: rawPrompt.maxSelect ?? rawPrompt.count ?? 1,
        optional: Boolean(rawPrompt.optional),
        mandatory: Boolean(rawPrompt.mandatory),
        soleTarget: Boolean(rawPrompt.soleTarget),
        allowBottom: Boolean(rawPrompt.allowBottom),
        tier: rawPrompt.tier || null,
        header: rawPrompt.visibility === "owner_only" ? "" : (rawPrompt.header || ""),
        cardName: rawPrompt.visibility === "owner_only" ? "" : (rawPrompt.cardName || ""),
        text: rawPrompt.visibility === "owner_only" ? (rawPrompt.type === "DECLARE_BURST" ? "爆裂優先宣告視窗" : "玩家私密決策中") : (rawPrompt.text || ""),
        candidates: []
      };

      if (rawPrompt.visibility === "blind_shuffled") {
        // Strict privacy: ONLY blind slot indices, ZERO cardId / catalogNumber / name!
        promptHeader.candidates = (rawPrompt.candidates || []).map((c, idx) => ({
          slotIndex: c.slotIndex ?? idx,
          owner: c.owner,
          hidden: true
        }));
      } else if (rawPrompt.visibility === "owner_only") {
        // Opaque card instance IDs only (no catalogNumber/name in wire); ONLY the owner has
        // their own local card catalogNumber/image mapped to those IDs.
        promptHeader.candidates = (rawPrompt.candidates || []).map((c, idx) => ({
          cardId: c.cardId || null,
          slotIndex: c.slotIndex ?? idx,
          owner: c.owner || rawPrompt.player,
          hidden: true
        }));
        if (rawPrompt.type === "DECLARE_BURST" || rawPrompt.subType === "BURST_CARD") {
          promptHeader.cardId = rawPrompt.cardId || null;
        }
      } else {
        // Public prompt (CONFIRM_EFFECT / ORDER_TRIGGERS / CHOOSE_OPTION / field SELECT_CARDS)
        promptHeader.candidates = JSON.parse(JSON.stringify(rawPrompt.candidates || []));
        if (Array.isArray(rawPrompt.options)) {
          promptHeader.options = JSON.parse(JSON.stringify(rawPrompt.options));
        }
      }
    }

    _v2SyncRevision += 1;
    // Keep _pendingOutboundPromptResponse sticky across rapid debounced rebuilds;
    // receiver deduplicates via _lastHandledPromptResponseTs, and we clear it once
    // a new remote state resolves/replaces that promptId.
    const responseToSend = _pendingOutboundPromptResponse
      ? JSON.parse(JSON.stringify(_pendingOutboundPromptResponse))
      : null;
    const battleCmdToSend = _pendingOutboundBattleCommand
      ? JSON.parse(JSON.stringify(_pendingOutboundBattleCommand))
      : null;

    return {
      v2ManualBypass: false,
      v2Revision: _v2SyncRevision,
      v2SharedState: wireState,
      v2PromptHeader: promptHeader,
      v2PromptResponse: responseToSend,
      v2BattleCommand: battleCmdToSend,
      v2BattleCommandAckTs: _lastHandledBattleCommandTs
    };
  }

  /**
   * Reconstruct a viewer's local v2 state from a received wire `v2SharedState`,
   * preserving ONLY the local viewer's own private hand/burst/deck catalogNumbers
   * and enforcing `redactStateForPlayer(state, viewerRole)`.
   */
  function hydrateWireStateForViewer(wireSharedState, localShellState, viewerRole) {
    const eng = getEngine();
    if (!eng || !wireSharedState) return null;
    const hydrated = eng.hydrateEngineState(wireSharedState);
    const role = viewerRole || getLocalViewerRole(localShellState);
    const localCards = localShellState?.cards || {};

    // Restore ONLY the viewer's own locally-known hidden cards (never opponent's!)
    if (role === "p1" || role === "p2") {
      for (const [id, inst] of Object.entries(hydrated.cards || {})) {
        if (inst.owner === role && inst.catalogNumber === "__HIDDEN__") {
          const local = localCards[id];
          if (local?.catalogNumber) {
            const tf = parseTurnFaceNumber(local.catalogNumber);
            inst.catalogNumber = tf ? tf.aNum : String(local.catalogNumber).trim().toUpperCase();
            if (tf) inst.bSideCatalogNumber = tf.bNum;
          }
        }
      }
    }

    // Enforce redactStateForPlayer as final privacy barrier
    return eng.redactStateForPlayer(hydrated, role);
  }

  /**
   * Handle an incoming remote Firebase payload (`parsed` stateJson).
   * - If in Full Manual Mode: completely ignore v2 rule state & prompts!
   * - If incoming payload carries a `v2PromptResponse` for our authoritative `pendingPrompt`:
   *   automatically execute `RESOLVE_PROMPT` on `_authoritativeV2State`, update shell, and trigger resync!
   * - Otherwise hydrate wire state safely for local viewer and render prompt HUD if targeted at local player.
   */
  function handleRemotePayload(remotePayload, shellState, opts = {}) {
    const eng = getEngine();
    const st = shellState || getShellState();
    if (!eng || !st || !remotePayload) return { handled: false };

    if (isManualGateActive()) {
      hidePromptOverlay();
      return { handled: false, bypassed: true, mode: "FULL_MANUAL" };
    }

    const viewerRole = opts.viewerRole || getLocalViewerRole(st);
    const catalog = buildV2CatalogMap(opts.catalog);

    // Case 1: Remote peer answered our authoritative pendingPrompt via v2PromptResponse!
    const resp = remotePayload.v2PromptResponse;
    if (
      resp &&
      resp.ts &&
      resp.ts > _lastHandledPromptResponseTs &&
      _authoritativeV2State?.v2?.pendingPrompt &&
      resp.promptId === _authoritativeV2State.v2.pendingPrompt.promptId
    ) {
      const expectedPlayer = _authoritativeV2State.v2.pendingPrompt.player;
      if (!resp.responder || resp.responder === expectedPlayer) {
        _lastHandledPromptResponseTs = resp.ts;
        const resolveCmd = {
          ...(resp.command || {}),
          type: "RESOLVE_PROMPT",
          promptId: resp.promptId
        };
        const outcome = eng.EngineV2.dispatch(_authoritativeV2State, resolveCmd, catalog);
        applyV2StateToShell(_authoritativeV2State, st, { skipDOMRefresh: opts.skipDOMRefresh });
        if (!_authoritativeV2State.v2.pendingPrompt) {
          _activeRemotePrompt = null;
        }
        renderPromptOverlay(st, viewerRole);
        if (typeof renderBattleActionBarV2 === "function") renderBattleActionBarV2(st);
        if (!opts.skipBroadcast && typeof root.updateRoomState === "function") {
          root.updateRoomState();
        }
        return { handled: true, resolvedRemotePrompt: true, outcome, v2State: _authoritativeV2State };
      }
    }

    // Case 1b: Remote peer sent a Battle Command (PASS_FLASH / DECLARE_BLOCK / DECLINE_BLOCK / USE_FLASH / RESOLVE_BATTLE_CLASH / ADJUST_BATTLE_DAMAGE)
    const bCmd = remotePayload.v2BattleCommand;
    if (
      bCmd &&
      bCmd.ts &&
      bCmd.ts > _lastHandledBattleCommandTs &&
      _ownsAuthoritativeBattle &&
      _authoritativeV2State?.v2?.activeBattle
    ) {
      const b = _authoritativeV2State.v2.activeBattle;
      const cType = bCmd.command?.type;
      let seatOk = false;
      if (cType === "PASS_FLASH" || cType === "USE_FLASH") {
        seatOk = (b.step === "FLASH_1" || b.step === "FLASH_2") && b.flashPriority === bCmd.sender;
      } else if (cType === "DECLARE_BLOCK" || cType === "DECLINE_BLOCK") {
        seatOk = b.step === "BLOCK_DECLARE" && b.defenderPlayer === bCmd.sender;
      } else if (cType === "RESOLVE_BATTLE_CLASH" || cType === "ADJUST_BATTLE_DAMAGE") {
        seatOk = bCmd.sender === b.attackerPlayer || bCmd.sender === b.defenderPlayer;
      }
      if (seatOk) {
        _lastHandledBattleCommandTs = bCmd.ts;
        const outcome = runAuthoritativeBattleCommandWithAnim(bCmd.command, {
          ...opts,
          shellState: st,
          catalog,
          skipAnimation: Boolean(opts.skipAnimation)
        });
        return {
          handled: true,
          executedRemoteBattleCommand: true,
          outcome,
          v2State: _authoritativeV2State
        };
      }
    }

    // Case 2: Remote peer sent a redacted v2SharedState + optional v2PromptHeader
    if (remotePayload.v2SharedState) {
      const viewerState = hydrateWireStateForViewer(remotePayload.v2SharedState, st, viewerRole);
      if (viewerState) {
        // Attach viewer-safe prompt header if prompt is active
        if (remotePayload.v2PromptHeader) {
          const ph = remotePayload.v2PromptHeader;
          // Double-check privacy: never expose blind_shuffled or opponent owner_only internals
          if (ph.visibility === "blind_shuffled") {
            _activeRemotePrompt = {
              ...ph,
              candidates: (ph.candidates || []).map((c, idx) => ({
                slotIndex: c.slotIndex ?? idx,
                owner: c.owner,
                hidden: true
              }))
            };
          } else if (ph.visibility === "owner_only" && ph.player !== viewerRole) {
            _activeRemotePrompt = {
              ...ph,
              candidates: (ph.candidates || []).map((c, idx) => ({
                slotIndex: idx,
                owner: ph.player,
                hidden: true
              }))
            };
          } else {
            _activeRemotePrompt = JSON.parse(JSON.stringify(ph));
          }
          // Preserve continuation ONLY for public prompts where remote can resolve directly
          if (ph.visibility === "public" && viewerState.v2?.pendingPrompt?.continuation) {
            _activeRemotePrompt.continuation = viewerState.v2.pendingPrompt.continuation;
          }
        } else {
          _activeRemotePrompt = null;
        }

        // Clear sticky outbound prompt response once the peer confirms that promptId is no longer pending
        if (
          _pendingOutboundPromptResponse &&
          remotePayload.v2PromptHeader?.promptId !== _pendingOutboundPromptResponse.promptId
        ) {
          _pendingOutboundPromptResponse = null;
        }

        // Clear sticky outbound battle command once peer acknowledges or battle advances/ends
        if (_pendingOutboundBattleCommand) {
          const ackOk = Number(remotePayload.v2BattleCommandAckTs || 0) >= _pendingOutboundBattleCommand.ts;
          const nextStep = viewerState.v2?.activeBattle?.step || null;
          if (ackOk || !nextStep || nextStep !== _pendingOutboundBattleCommand.expectedStep) {
            _pendingOutboundBattleCommand = null;
          }
        }

        const remoteBattle = viewerState.v2?.activeBattle || null;
        if (!remoteBattle) {
          _ownsAuthoritativeBattle = false;
        } else if (viewerRole === "p1" || viewerRole === "p2") {
          _ownsAuthoritativeBattle = remoteBattle.attackerPlayer === viewerRole;
        }

        // If no local authoritative prompt is pending, keep v2Engine runtime synced
        if (!_authoritativeV2State?.v2?.pendingPrompt) {
          if (viewerState.v2?.pendingPrompt?.continuation || (_ownsAuthoritativeBattle && remoteBattle)) {
            _authoritativeV2State = viewerState;
          } else {
            _authoritativeV2State = null;
          }
          st.v2Engine = JSON.parse(JSON.stringify(viewerState.v2));
          if (viewerState.v2?.activeBattle || st.activeBattle) {
            applyV2StateToShell(viewerState, st, { skipDOMRefresh: opts.skipDOMRefresh });
          }
        }

        renderPromptOverlay(st, viewerRole);
        if (typeof renderBattleActionBarV2 === "function") renderBattleActionBarV2(st);
        return { handled: true, viewerState, activePrompt: _activeRemotePrompt };
      }
    }

    return { handled: false };
  }

  // =========================================================================
  // Single-Gate Dispatch Entry Point
  // =========================================================================
  function syncShellTurnRollover(st, endedOwner, prevPhaseShell, outcome, opts = {}) {
    if (!st) return;
    st.isFirstTurn = false;
    st.usedEffectsTurn = {};
    st.oppDeckMillCountTurn = { p1: 0, p2: 0 };
    st.activeBattle = null;
    if (typeof root.pruneExpiredTempBuffs === "function") {
      root.pruneExpiredTempBuffs("END_TURN", prevPhaseShell);
    }
    if (typeof root.ensurePhaseBarMounted === "function") {
      root.ensurePhaseBarMounted();
    }
    if (typeof root.updateTurnCounterUI === "function") {
      root.updateTurnCounterUI();
    }
    if (!opts.skipBanner && !root.__bsSandboxSilent) {
      if (typeof root.playPhaseBannerCutIn === "function") {
        root.playPhaseBannerCutIn("TURN_END", `${String(endedOwner || "p1").toUpperCase()} 回合結束`, true);
      }
      if (typeof root.playYourTurnHighlight === "function") {
        root.playYourTurnHighlight(st.activeTurnPlayer || "p1", st.turnCount);
      }
    }
    if (outcome?.skippedTurnPlayer && typeof root.showNotice === "function") {
      root.showNotice(`⏭️ 效果生效：已跳過 ${outcome.skippedTurnPlayer.toUpperCase()} 的回合！`);
    }
    if (!opts.skipAutoTurn && !opts.skipBanner && !root.__bsSandboxSilent && !isManualGateActive()) {
      const nextOwner = st.activeTurnPlayer === "p2" ? "p2" : "p1";
      const viewer = getLocalViewerRole(st);
      if ((viewer === "spectator" || viewer === nextOwner) && typeof root.scheduleAutoTurnAfterEndTurn === "function") {
        root.scheduleAutoTurnAfterEndTurn(nextOwner);
      }
    }
  }

  function dispatch(command, opts = {}) {
    const eng = getEngine();
    if (!eng) return { status: "NONE", error: "BSEngineV2 not loaded" };

    // SINGLE GATE: Full Manual Mode completely bypasses EngineV2!
    if (isManualGateActive()) {
      return { status: "BYPASSED", bypassed: true, mode: "FULL_MANUAL" };
    }

    const st = opts.shellState || getShellState();
    const catalog = buildV2CatalogMap(opts.catalog);
    const v2State = _authoritativeV2State && opts.reuseAuthoritative !== false
      ? _authoritativeV2State
      : shellToV2State(st);

    const prevTurn = Number(v2State.turn ?? st?.turnCount ?? 1);
    const prevPhaseShell = st?.currentPhase || v2PhaseToShellPhase(v2State.phase);
    const prevActivePlayer = v2State.activePlayer || st?.activeTurnPlayer || "p1";

    const outcome = eng.EngineV2.dispatch(v2State, command, catalog);

    // Keep authoritative v2State in local memory while a prompt is active (or after mutation)
    _authoritativeV2State = v2State;
    _activeRemotePrompt = v2State.v2.pendingPrompt ? null : null;

    applyV2StateToShell(v2State, st, { skipDOMRefresh: opts.skipDOMRefresh });
    if (Number(v2State.turn || 1) > prevTurn) {
      syncShellTurnRollover(st, prevActivePlayer, prevPhaseShell, outcome, opts);
    }
    if (!v2State.v2?.activeBattle) {
      _ownsAuthoritativeBattle = false;
    }
    renderPromptOverlay(st, opts.viewerRole || getLocalViewerRole(st));
    if (typeof renderBattleActionBarV2 === "function") renderBattleActionBarV2(st);

    if (!opts.skipBroadcast && typeof root.updateRoomState === "function") {
      root.updateRoomState();
    }

    return { ...outcome, v2State };
  }

  /**
   * Submit a RESOLVE_PROMPT answer from either the authoritative client OR a remote peer client.
   * - If this client holds the authoritative continuation (local or public prompt): resolves directly via EngineV2.
   * - If this client only holds a redacted remote prompt (blind_shuffled / owner_only initiated by peer):
   *   queues `v2PromptResponse` for immediate Firebase transmission so the authoritative holder resolves cleanly.
   */
  function submitPromptResolution(answer, opts = {}) {
    if (isManualGateActive()) {
      hidePromptOverlay();
      return { status: "BYPASSED", bypassed: true, mode: "FULL_MANUAL" };
    }

    const st = opts.shellState || getShellState();
    const viewerRole = opts.viewerRole || getLocalViewerRole(st);
    const localPrompt = _authoritativeV2State?.v2?.pendingPrompt || null;
    const prompt = localPrompt || _activeRemotePrompt;
    if (!prompt) return { status: "NONE", reason: "no_active_prompt" };

    const resolveCmd = {
      type: "RESOLVE_PROMPT",
      promptId: prompt.promptId,
      ...(answer || {})
    };

    // Case A: We hold the authoritative v2 state (with continuation) -> resolve immediately!
    if (localPrompt && (
      localPrompt.continuation ||
      localPrompt.type === "ORDER_TRIGGERS" ||
      localPrompt.type === "DECLARE_BURST" ||
      localPrompt.type === "CONFIRM_EFFECT" ||
      localPrompt.type === "REORDER_CARDS"
    )) {
      const res = dispatch(resolveCmd, { ...opts, reuseAuthoritative: true });
      return { ...res, mode: "local_authoritative" };
    }

    // Case B: Remote redacted prompt (no continuation on this client) -> transmit RESOLVE_PROMPT intent!
    _pendingOutboundPromptResponse = {
      promptId: prompt.promptId,
      responder: viewerRole === "p1" || viewerRole === "p2" ? viewerRole : prompt.player,
      command: resolveCmd,
      ts: nextOutboundTs()
    };
    _activeRemotePrompt = null;
    hidePromptOverlay();

    if (!opts.skipBroadcast && typeof root.updateRoomState === "function") {
      root.updateRoomState();
    }
    return {
      status: "SENT_TO_PEER",
      mode: "remote_intent",
      promptResponse: _pendingOutboundPromptResponse
    };
  }

  // =========================================================================
  // Mode Switch Protocol (Auto -> Full Manual Cleanup, 100% Board Preservation)
  // =========================================================================
  function onManualModeChanged(enabled) {
    const st = getShellState();
    if (enabled) {
      if (typeof root.cancelAutoTurnSequence === "function") {
        root.cancelAutoTurnSequence();
      }
      _authoritativeV2State = null;
      _activeRemotePrompt = null;
      _pendingOutboundPromptResponse = null;
      _pendingOutboundBattleCommand = null;
      _ownsAuthoritativeBattle = false;
      _battleAnimBusy = false;
      if (st?.v2Engine) {
        st.v2Engine.pendingPrompt = null;
        st.v2Engine.triggerFrames = [];
        st.v2Engine.standby = { leaving: [] };
        st.v2Engine.activeBattle = null;
        st.v2Engine.modifiers = [];
        st.v2Engine.replacedEventIds = [];
      }
      hidePromptOverlay();
      if (typeof root.renderBattleActionBar === "function") root.renderBattleActionBar();
    } else if (st) {
      renderPromptOverlay(st, getLocalViewerRole(st));
      if (typeof renderBattleActionBarV2 === "function") renderBattleActionBarV2(st);
    }
  }

  // =========================================================================
  // ComputedStateV2 Query Helper (6-Layer Single-Clamp-0 Stats & Immunity)
  // =========================================================================
  function getComputedBoard(shellState, customCatalog) {
    const eng = getEngine();
    if (!eng || isManualGateActive()) return null;
    const st = shellState || getShellState();
    if (!st) return null;
    const v2State = (_authoritativeV2State?.v2?.pendingPrompt || _authoritativeV2State?.v2?.activeBattle)
      ? _authoritativeV2State
      : shellToV2State(st);
    const catalog = buildV2CatalogMap(customCatalog);
    return eng.computeBoardState(v2State, catalog);
  }

  function getEffectiveCardStats(cardOrId, shellState, customCatalog) {
    const id = typeof cardOrId === "string" ? cardOrId : cardOrId?.id;
    if (!id) return null;
    const board = getComputedBoard(shellState, customCatalog);
    return board?.cards?.[id] || null;
  }

  // =========================================================================
  // Black-Gold Translucent Prompt Overlay HUD (PC / iPad / Mobile Responsive)
  // =========================================================================
  function ensurePromptOverlayEl() {
    if (typeof document === "undefined") return null;
    let el = document.getElementById("bsv2-prompt-overlay");
    if (el) return el;
    el = document.createElement("div");
    el.id = "bsv2-prompt-overlay";
    el.className = "hidden";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", "BS v2 規則決策提示");
    el.style.cssText = [
      "position:fixed",
      "left:50%",
      "top:clamp(54px, 8.5vh, 96px)",
      "transform:translateX(-50%)",
      "z-index:12650",
      "width:min(620px, 94vw)",
      "max-height:76dvh",
      "overflow-y:auto",
      "backdrop-filter:none",
      "-webkit-backdrop-filter:none",
      "isolation:isolate",
      "background:linear-gradient(180deg, rgba(18,14,11,0.96) 0%, rgba(10,9,8,0.98) 100%)",
      "border:1.5px solid rgba(224,178,91,0.82)",
      "border-radius:4px",
      "box-shadow:0 18px 50px rgba(0,0,0,0.85), inset 0 0 18px rgba(224,178,91,0.1)",
      "padding:12px 14px",
      "color:#f5efe6",
      "font-family:'Noto Sans TC', system-ui, sans-serif"
    ].join(";");
    document.body.appendChild(el);
    return el;
  }

  function hidePromptOverlay() {
    if (typeof document === "undefined") return;
    const el = document.getElementById("bsv2-prompt-overlay");
    if (el) {
      el.classList.add("hidden");
      el.innerHTML = "";
    }
  }

  function renderPromptOverlay(shellState, viewerRole) {
    if (typeof document === "undefined") return;
    if (isManualGateActive()) {
      hidePromptOverlay();
      return;
    }
    const prompt = _authoritativeV2State?.v2?.pendingPrompt || _activeRemotePrompt;
    if (!prompt) {
      hidePromptOverlay();
      return;
    }

    const host = ensurePromptOverlayEl();
    if (!host) return;

    const st = shellState || getShellState();
    const role = viewerRole || getLocalViewerRole(st);
    const isSpectatorSolo = role === "spectator" && !root.currentRoomCode;
    const canAct = isSpectatorSolo || role === prompt.player;

    host.innerHTML = "";

    const header = document.createElement("div");
    header.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;border-bottom:1px solid rgba(224,178,91,0.35);padding-bottom:6px;margin-bottom:8px";
    const title = document.createElement("div");
    title.style.cssText = "font-size:13px;font-weight:900;color:#fde68a;letter-spacing:0.04em";
    const typeLabels = {
      CONFIRM_EFFECT: prompt.subType === "MAGIC"
        ? "✨ 魔法發動確認"
        : (prompt.subType === "BURST_CARD"
          ? "💥 爆裂發動確認"
          : (prompt.subType === "SOUL_STATE"
            ? "👻 契約牌魂狀態置換"
            : (prompt.mandatory ? "⚡ 強制效果結算確認" : "⚡ 觸發效果確認"))),
      SELECT_CARDS: prompt.visibility === "blind_shuffled"
        ? "🃏 盲選對手手牌"
        : (prompt.soleTarget ? "🎯 唯一目標確認" : "🎯 選擇目標卡牌"),
      CHOOSE_OPTION: "🔀 選擇效果分支",
      ORDER_TRIGGERS: "⚡ 同時觸發排程（回合玩家優先）",
      DECLARE_BURST: "💥 爆裂（Burst）優先宣告視窗",
      REORDER_CARDS: "🔀 查看並重排卡組頂順序"
    };
    title.textContent = `${typeLabels[prompt.type] || "⚡ 規則決策"} · ${String(prompt.player || "").toUpperCase()}`;
    header.appendChild(title);
    if (prompt.type === "CONFIRM_EFFECT" || prompt.type === "SELECT_CARDS") {
      const badge = document.createElement("span");
      const isMand = Boolean(prompt.mandatory || !prompt.optional);
      badge.style.cssText = isMand
        ? "font-size:10.5px;font-weight:900;padding:2px 6px;border-radius:2px;background:rgba(245,158,11,0.22);border:1px solid rgba(251,191,36,0.7);color:#fde68a"
        : "font-size:10.5px;font-weight:900;padding:2px 6px;border-radius:2px;background:rgba(56,189,248,0.18);border:1px solid rgba(56,189,248,0.65);color:#bae6fd";
      badge.textContent = isMand ? "強制結算" : "可選發動";
      header.appendChild(badge);
    }
    host.appendChild(header);

    // Owner-only Burst card display: resolve card name ONLY locally for owner!
    let displayDesc = prompt.text || "";
    if (canAct && (prompt.type === "DECLARE_BURST" || prompt.subType === "BURST_CARD") && prompt.cardId) {
      const localCard = st?.cards?.[prompt.cardId];
      const cat = localCard?.catalogNumber ? root.catalogByNumber?.get(localCard.catalogNumber) : null;
      const nm = prompt.cardName || cat?.name || localCard?.catalogNumber || "";
      if (nm) displayDesc = `【${nm}】${prompt.header ? ` ${prompt.header}：` : " "}${displayDesc}`;
    } else if (prompt.type === "CONFIRM_EFFECT" && prompt.cardName) {
      displayDesc = `【${prompt.cardName}】${prompt.header ? ` ${prompt.header}：` : " "}${displayDesc}`;
    }

    if (displayDesc) {
      const desc = document.createElement("div");
      desc.style.cssText = "font-size:12px;color:#e7dfd3;margin-bottom:10px;line-height:1.45";
      desc.textContent = displayDesc;
      host.appendChild(desc);
    }

    if (!canAct) {
      const wait = document.createElement("div");
      wait.style.cssText = "font-size:12px;color:#fbbf24;font-weight:700;padding:8px 10px;background:rgba(120,53,15,0.28);border:1px solid rgba(251,191,36,0.45);border-radius:3px";
      wait.textContent = `⏳ 等待 ${String(prompt.player || "").toUpperCase()} 完成決策…`;
      host.appendChild(wait);
      host.classList.remove("hidden");
      return;
    }

    const body = document.createElement("div");
    body.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;align-items:center";

    const makeBtn = (label, onClick, variant = "gold") => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = label;
      const styles = {
        gold: "background:linear-gradient(135deg,#c8aa76,#a17d40);color:#090807;border:1px solid #fde68a",
        dark: "background:rgba(24,20,17,0.92);color:#f5efe6;border:1px solid rgba(224,178,91,0.6)",
        danger: "background:rgba(127,29,29,0.88);color:#fecaca;border:1px solid #f87171"
      };
      b.style.cssText = `${styles[variant] || styles.gold};padding:6px 12px;border-radius:3px;font-size:12px;font-weight:800;cursor:pointer`;
      b.onclick = onClick;
      return b;
    };

    if (prompt.type === "CONFIRM_EFFECT") {
      const okLabel = prompt.subType === "MAGIC"
        ? "✨ 確認發動魔法"
        : (prompt.subType === "BURST_CARD"
          ? "💥 確認發動爆裂"
          : (prompt.subType === "SOUL_STATE"
            ? "👻 以魂狀態留在場上"
            : (prompt.optional ? "✅ 確認發動效果" : "✅ 確認結算（強制）")));
      body.appendChild(makeBtn(okLabel, () => submitPromptResolution({ confirm: true }), "gold"));
      if (prompt.optional) {
        const noLabel = prompt.subType === "SOUL_STATE" ? "✕ 正常移離場上" : "✕ 不發動（跳過）";
        body.appendChild(makeBtn(noLabel, () => submitPromptResolution({ confirm: false, cancelled: true }), "dark"));
      }
    } else if (prompt.type === "DECLARE_BURST") {
      body.appendChild(makeBtn("💥 確認宣告發動爆裂", () => submitPromptResolution({ activate: true }), "gold"));
      body.appendChild(makeBtn("✕ 維持覆蓋（跳過）", () => submitPromptResolution({ activate: false }), "dark"));
    } else if (prompt.type === "CHOOSE_OPTION") {
      (prompt.options || []).forEach((opt, idx) => {
        body.appendChild(makeBtn(opt?.text || `選項 ${idx + 1}`, () => submitPromptResolution({ optionIndex: idx }), "gold"));
      });
      if (prompt.optional) {
        body.appendChild(makeBtn("取消", () => submitPromptResolution({ cancelled: true }), "danger"));
      }
    } else if (prompt.type === "ORDER_TRIGGERS") {
      (prompt.candidates || []).forEach((tr) => {
        const row = document.createElement("div");
        row.style.cssText = "display:flex;align-items:center;gap:6px;width:100%;justify-content:space-between;padding:6px 8px;background:rgba(255,255,255,0.04);border:1px solid rgba(224,178,91,0.3);border-radius:3px";
        const lbl = document.createElement("span");
        lbl.style.cssText = "font-size:12px;color:#f5efe6";
        lbl.textContent = `${tr.optional ? "[可選]" : "[強制]"} ${tr.cardName ? `【${tr.cardName}】` : ""}${tr.header || tr.triggerId}`;
        const btns = document.createElement("div");
        btns.style.cssText = "display:flex;gap:6px";
        btns.appendChild(makeBtn("優先結算", () => submitPromptResolution({ triggerId: tr.triggerId }), "gold"));
        if (tr.optional) {
          btns.appendChild(makeBtn("略過此條", () => submitPromptResolution({ triggerId: tr.triggerId, skip: true }), "dark"));
        }
        row.appendChild(lbl);
        row.appendChild(btns);
        body.appendChild(row);
      });
    } else if (prompt.type === "SELECT_CARDS") {
      const selectedSlots = new Set();
      const selectedIds = new Set();
      const maxCount = Math.max(1, Number(prompt.maxSelect || prompt.count || 1));
      const minCount = prompt.optional ? 0 : Math.max(1, Number(prompt.minSelect || 1));
      const isBlind = prompt.visibility === "blind_shuffled";

      const grid = document.createElement("div");
      grid.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;width:100%";
      (prompt.candidates || []).forEach((c, idx) => {
        const slotIdx = c.slotIndex ?? idx;
        const cid = isBlind ? null : c.cardId;
        const localCard = cid ? st?.cards?.[cid] : null;
        const cat = localCard?.catalogNumber ? root.catalogByNumber?.get(localCard.catalogNumber) : null;
        const lbl = isBlind
          ? `🎴 暗牌 #${slotIdx + 1}`
          : `${c.name || cat?.name || localCard?.catalogNumber || cid || `#${idx + 1}`}`;
        const btn = makeBtn(lbl, () => {
          if (isBlind) {
            if (selectedSlots.has(slotIdx)) selectedSlots.delete(slotIdx);
            else if (selectedSlots.size < maxCount) selectedSlots.add(slotIdx);
            btn.style.outline = selectedSlots.has(slotIdx) ? "2px solid #fde047" : "none";
          } else if (cid) {
            if (selectedIds.has(cid)) selectedIds.delete(cid);
            else if (selectedIds.size < maxCount) selectedIds.add(cid);
            btn.style.outline = selectedIds.has(cid) ? "2px solid #fde047" : "none";
          }
        }, "dark");
        // For sole target, highlight visually as ready to confirm (still requires explicit Confirm click!)
        if (prompt.soleTarget && (prompt.candidates || []).length === 1) {
          if (isBlind) selectedSlots.add(slotIdx);
          else if (cid) selectedIds.add(cid);
          btn.style.outline = "2px solid #fde047";
        }
        grid.appendChild(btn);
      });
      body.appendChild(grid);

      const foot = document.createElement("div");
      foot.style.cssText = "display:flex;gap:8px;width:100%;margin-top:6px;justify-content:flex-end";
      const confirmLbl = prompt.soleTarget ? "✅ 確認唯一目標" : `✅ 確認選擇 (最多 ${maxCount})`;
      foot.appendChild(makeBtn(confirmLbl, () => {
        if (isBlind) {
          if (selectedSlots.size < minCount) return;
          submitPromptResolution({ slotIndices: [...selectedSlots] });
        } else {
          if (selectedIds.size < minCount) return;
          submitPromptResolution({ cardIds: [...selectedIds] });
        }
      }, "gold"));
      if (prompt.optional) {
        foot.appendChild(makeBtn("取消", () => submitPromptResolution({ cancelled: true }), "danger"));
      }
      body.appendChild(foot);
    } else if (prompt.type === "REORDER_CARDS") {
      const order = (prompt.candidates || prompt.cards || []).map(c => ({ ...c }));
      const listWrap = document.createElement("div");
      listWrap.style.cssText = "display:flex;flex-direction:column;gap:6px;width:100%";
      const drawOrderRows = () => {
        listWrap.innerHTML = "";
        order.forEach((c, idx) => {
          const row = document.createElement("div");
          row.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;padding:5px 8px;background:rgba(255,255,255,0.04);border:1px solid rgba(224,178,91,0.35);border-radius:3px";
          const localCard = c.cardId ? st?.cards?.[c.cardId] : null;
          const cat = localCard?.catalogNumber ? root.catalogByNumber?.get(localCard.catalogNumber) : null;
          const lbl = document.createElement("span");
          lbl.style.cssText = "font-size:12px;color:#f5efe6";
          lbl.textContent = `#${idx + 1} ${c.name || cat?.name || localCard?.catalogNumber || c.cardId}`;
          const ctrl = document.createElement("div");
          ctrl.style.cssText = "display:flex;gap:4px";
          if (idx > 0) {
            ctrl.appendChild(makeBtn("▲", () => {
              [order[idx - 1], order[idx]] = [order[idx], order[idx - 1]];
              drawOrderRows();
            }, "dark"));
          }
          if (idx < order.length - 1) {
            ctrl.appendChild(makeBtn("▼", () => {
              [order[idx + 1], order[idx]] = [order[idx], order[idx + 1]];
              drawOrderRows();
            }, "dark"));
          }
          row.append(lbl, ctrl);
          listWrap.appendChild(row);
        });
      };
      drawOrderRows();
      body.appendChild(listWrap);

      const foot = document.createElement("div");
      foot.style.cssText = "display:flex;gap:8px;width:100%;margin-top:6px;justify-content:flex-end";
      foot.appendChild(makeBtn("✅ 放回牌組頂", () => submitPromptResolution({ order: order.map(c => c.cardId), placeAtBottom: false }), "gold"));
      if (prompt.allowBottom) {
        foot.appendChild(makeBtn("⬇ 放回牌組底", () => submitPromptResolution({ order: order.map(c => c.cardId), placeAtBottom: true }), "dark"));
      }
      body.appendChild(foot);
    }

    host.appendChild(body);
    host.classList.remove("hidden");
  }

  // =========================================================================
  // Step 2-3 Full Automatic Magic & Burst Prompt Takeover Controllers
  // =========================================================================
  function mapShellBurstEventToV2(eventType, actorOwner, extra = {}) {
    const opp = actorOwner === "p1" ? "p2" : "p1";
    switch (String(eventType || "").toUpperCase()) {
      case "LIFE_REDUCED":
        return {
          type: "AFTER_LIFE_REDUCED",
          player: actorOwner,
          owner: actorOwner,
          amount: Number(extra.amount ?? 1),
          byOwner: extra.byOwner || opp,
          byOwnEffect: extra.byOwner === actorOwner
        };
      case "OWN_SPIRIT_DESTROYED":
        return {
          type: "AFTER_CARD_DESTROYED",
          cardId: extra.cardId || null,
          targetCardId: extra.cardId || null,
          owner: actorOwner,
          byOwner: extra.byOwner || opp,
          byOwnEffect: extra.byOwner === actorOwner
        };
      case "OWN_SPIRIT_LEFT_FIELD":
        return {
          type: "AFTER_CARD_LEFT_FIELD",
          cardId: extra.cardId || null,
          targetCardId: extra.cardId || null,
          owner: actorOwner,
          byOwner: extra.byOwner || opp,
          byOwnEffect: extra.byOwner === actorOwner
        };
      case "OPP_ATTACK":
        return {
          type: "AFTER_ATTACK_DECLARE",
          cardId: extra.attackerId || extra.cardId || null,
          attackerId: extra.attackerId || extra.cardId || null,
          owner: actorOwner,
          byOwner: actorOwner
        };
      case "OWN_SPIRIT_BLOCKED":
        return {
          type: "AFTER_SELF_BLOCKED",
          cardId: extra.attackerId || extra.cardId || null,
          attackerId: extra.attackerId || null,
          blockerId: extra.blockerId || null,
          owner: actorOwner,
          byOwner: opp
        };
      case "OPP_HAND_INCREASED":
        return {
          type: "AFTER_ENEMY_HAND_INCREASED",
          cardId: extra.cardId || null,
          owner: actorOwner,
          byOwner: actorOwner
        };
      case "OPP_TO_OPENHAND":
        return {
          type: "AFTER_ENEMY_TO_OPENHAND",
          cardId: extra.cardId || null,
          owner: actorOwner,
          byOwner: actorOwner
        };
      case "OPP_SUMMON_EFFECT":
        return {
          type: "AFTER_SUMMON",
          cardId: extra.cardId || null,
          owner: actorOwner,
          byOwner: actorOwner
        };
      case "OPP_ADVENT_EFFECT":
        return {
          type: "AFTER_ADVENT",
          cardId: extra.cardId || null,
          owner: actorOwner,
          byOwner: actorOwner
        };
      case "OPP_DEPLOY_EFFECT":
        return {
          type: "AFTER_DEPLOY",
          cardId: extra.cardId || null,
          owner: actorOwner,
          byOwner: actorOwner
        };
      case "OPP_MAGIC_USED":
        return {
          type: "AFTER_MAGIC_USED",
          cardId: extra.cardId || null,
          owner: actorOwner,
          byOwner: actorOwner
        };
      default:
        return null;
    }
  }

  function getBattleActionBarV2State(st) {
    return _authoritativeV2State?.v2?.activeBattle
      ? _authoritativeV2State.v2.activeBattle
      : (st?.v2Engine?.activeBattle || null);
  }

  function canLocalSeatAct(requiredPlayer, shellState) {
    const st = shellState || getShellState();
    const role = getLocalViewerRole(st);
    if (role === "spectator") return true;
    if (!requiredPlayer || role === requiredPlayer) return true;
    if (typeof root.showNotice === "function") {
      root.showNotice(`⏳ 目前操作權限屬於 ${String(requiredPlayer).toUpperCase()}！`);
    }
    return false;
  }

  function makeStep24TriggerOpts(opts = {}) {
    return {
      interactiveConfirm: opts.interactiveConfirm !== false,
      interactivePrompts: opts.interactivePrompts !== false,
      interactiveOrder: opts.interactiveOrder !== false,
      interactiveBurst: opts.interactiveBurst !== false
    };
  }

  function queueRemoteBattleCommand(command, expectedStep, shellState, opts = {}) {
    const st = shellState || getShellState();
    const role = getLocalViewerRole(st);
    _pendingOutboundBattleCommand = {
      cmdId: `bcmd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      sender: role === "p1" || role === "p2" ? role : "p1",
      expectedStep: expectedStep || null,
      command,
      ts: nextOutboundTs()
    };
    if (!opts.skipBroadcast && typeof root.updateRoomState === "function") {
      root.updateRoomState();
    }
    return {
      status: "SENT_TO_PEER",
      mode: "remote_battle_command",
      battleCommand: _pendingOutboundBattleCommand
    };
  }

  function runAuthoritativeBattleCommandWithAnim(command, opts = {}) {
    const eng = getEngine();
    const st = opts.shellState || getShellState();
    if (!eng || !st) return { status: "NONE" };

    const v2State = _authoritativeV2State || shellToV2State(st);
    const b = v2State?.v2?.activeBattle || null;
    const tOpts = makeStep24TriggerOpts(opts);
    const fullCmd = { ...tOpts, ...command };
    const dispatchOpts = { ...opts, shellState: st, reuseAuthoritative: true };

    const hideBarNow = () => {
      const bar = typeof root.getBattleActionBar === "function"
        ? root.getBattleActionBar()
        : (typeof document !== "undefined" ? document.getElementById("bs-battle-action-bar") : null);
      if (bar) bar.classList.add("hidden");
    };

    const isFlash2Completing =
      b &&
      b.step === "FLASH_2" &&
      (fullCmd.type === "SKIP_FLASH" || (fullCmd.type === "PASS_FLASH" && b.consecutivePasses >= 1));

    if (
      isFlash2Completing &&
      !opts.skipAnimation &&
      typeof root.playBattleClashAnimation === "function"
    ) {
      const previewRes = dispatch({ ...fullCmd, deferResolve: true }, dispatchOpts);
      if (previewRes.pendingAnimation === "battleClash" && previewRes.attackerId && previewRes.blockerId) {
        _battleAnimBusy = true;
        hideBarNow();
        const ts = Math.max(Date.now(), (st.lastActionEffect?.timestamp || 0) + 1);
        st.lastActionEffect = {
          type: "battleClash",
          attackerId: previewRes.attackerId,
          blockerId: previewRes.blockerId,
          outcome: previewRes.outcome || "NO_DESTROY",
          timestamp: ts
        };
        if (!opts.skipBroadcast && typeof root.updateRoomState === "function") {
          root.updateRoomState();
        }
        root.playBattleClashAnimation(
          previewRes.attackerId,
          previewRes.blockerId,
          previewRes.outcome || "NO_DESTROY",
          () => {
            _battleAnimBusy = false;
            dispatch({ type: "RESOLVE_BATTLE_CLASH", ...tOpts, noDestroyOverride: Boolean(fullCmd.noDestroyOverride) }, {
              ...dispatchOpts,
              skipBroadcast: false
            });
          }
        );
        return { ...previewRes, animating: true };
      }
      return previewRes;
    }

    if (
      fullCmd.type === "RESOLVE_BATTLE_CLASH" &&
      b &&
      b.wasBlocked &&
      b.blockerId &&
      !opts.skipAnimation &&
      typeof root.playBattleClashAnimation === "function"
    ) {
      const board = eng.computeBoardState(v2State, buildV2CatalogMap(opts.catalog));
      const atkBp = board.cards[b.attackerId]?.effectiveBp ?? 0;
      const blkBp = board.cards[b.blockerId]?.effectiveBp ?? 0;
      const outcome = fullCmd.noDestroyOverride
        ? "NO_DESTROY"
        : (atkBp > blkBp ? "ATTACKER_WIN" : (blkBp > atkBp ? "BLOCKER_WIN" : "TIE"));
      _battleAnimBusy = true;
      hideBarNow();
      const ts = Math.max(Date.now(), (st.lastActionEffect?.timestamp || 0) + 1);
      st.lastActionEffect = {
        type: "battleClash",
        attackerId: b.attackerId,
        blockerId: b.blockerId,
        outcome,
        timestamp: ts
      };
      if (!opts.skipBroadcast && typeof root.updateRoomState === "function") {
        root.updateRoomState();
      }
      root.playBattleClashAnimation(b.attackerId, b.blockerId, outcome, () => {
        _battleAnimBusy = false;
        dispatch(fullCmd, { ...dispatchOpts, skipBroadcast: false });
      });
      return { status: "FULL", animating: true, outcome };
    }

    if (
      fullCmd.type === "DECLINE_BLOCK" &&
      b &&
      b.step === "BLOCK_DECLARE" &&
      !opts.skipAnimation &&
      typeof root.playBattleLifeHitAnimation === "function"
    ) {
      const board = eng.computeBoardState(v2State, buildV2CatalogMap(opts.catalog));
      const dmg = eng.computeUnblockedBattleDamage ? eng.computeUnblockedBattleDamage(v2State, board, b).damage : 1;
      const preLife = Number(v2State.players[b.defenderPlayer]?.life ?? 0);
      const isLethal = dmg > 0 && preLife > 0 && dmg >= preLife;
      _battleAnimBusy = true;
      hideBarNow();
      const ts = Math.max(Date.now(), (st.lastActionEffect?.timestamp || 0) + 1);
      st.lastActionEffect = {
        type: "battleLifeHit",
        attackerId: b.attackerId,
        defOwner: b.defenderPlayer,
        count: dmg,
        isLethal,
        timestamp: ts
      };
      if (!opts.skipBroadcast && typeof root.updateRoomState === "function") {
        root.updateRoomState();
      }
      const runHit = () => root.playBattleLifeHitAnimation(
        b.attackerId,
        b.defenderPlayer,
        null,
        () => {
          _battleAnimBusy = false;
          dispatch(fullCmd, { ...dispatchOpts, skipBroadcast: false });
        }
      );
      if (isLethal && typeof root.playLethalFinisherAnimation === "function") {
        root.playLethalFinisherAnimation(b.attackerId, runHit);
      } else {
        runHit();
      }
      return { status: "FULL", animating: true, damage: dmg, isLethal };
    }

    return dispatch(fullCmd, dispatchOpts);
  }

  function sendOrExecuteBattleCommand(command, requiredSeat, opts = {}) {
    if (isManualGateActive()) {
      return { status: "BYPASSED", bypassed: true, mode: "FULL_MANUAL" };
    }
    const st = opts.shellState || getShellState();
    if (!st) return { status: "NONE" };
    if (_authoritativeV2State?.v2?.pendingPrompt || _activeRemotePrompt) {
      if (typeof root.showNotice === "function") {
        root.showNotice("⚠️ 請先完成目前彈出的規則決策視窗！");
      }
      return { status: "CANCELLED", reason: "pending_prompt_active" };
    }
    if (!canLocalSeatAct(requiredSeat, st)) {
      return { status: "CANCELLED", reason: "seat_locked" };
    }

    const role = getLocalViewerRole(st);
    const ab = st.activeBattle || getBattleActionBarV2State(st);
    if ((role === "p1" || role === "p2") && !_ownsAuthoritativeBattle && ab) {
      return queueRemoteBattleCommand(
        { ...makeStep24TriggerOpts(opts), ...command },
        ab.step || null,
        st,
        opts
      );
    }
    return runAuthoritativeBattleCommandWithAnim(command, { ...opts, shellState: st });
  }

  function declareAttack(attackerId, opts = {}) {
    if (isManualGateActive()) {
      return { status: "BYPASSED", bypassed: true, mode: "FULL_MANUAL" };
    }
    const st = opts.shellState || getShellState();
    const card = st?.cards?.[attackerId];
    if (!card) return { status: "NONE", reason: "card_not_found" };
    if (st.activeBattle) {
      if (typeof root.pulseBattleHud === "function") root.pulseBattleHud();
      return { status: "CANCELLED", reason: "battle_already_active" };
    }
    const activePlayer = st.activeTurnPlayer === "p2" ? "p2" : "p1";
    const cardSide = parseShellZone(card.zone, card, st).zoneOwner || card.owner;
    if (!canLocalSeatAct(activePlayer, st)) {
      return { status: "CANCELLED", reason: "seat_locked" };
    }
    if (String(st.currentPhase || "").toUpperCase() !== "ATTACK" || cardSide !== activePlayer) {
      if (typeof root.showNotice === "function") {
        root.showNotice("⚠️ 只能在自己攻擊階段以自己場上卡片宣告攻擊！");
      }
      return { status: "CANCELLED", reason: "invalid_phase_or_owner" };
    }

    const board = getComputedBoard(st, opts.catalog);
    const comp = board?.cards?.[attackerId];
    if (comp?.restrictions?.cantAttack || comp?.restrictions?.cantAttackOrBlock) {
      if (typeof root.showNotice === "function") {
        root.showNotice("🚫 受到場上效果限制：此卡目前不可進行攻擊！");
      }
      return { status: "CANCELLED", reason: "cantAttack" };
    }

    _ownsAuthoritativeBattle = true;
    const res = dispatch({
      type: "DECLARE_ATTACK",
      player: activePlayer,
      attackerId,
      ...makeStep24TriggerOpts(opts)
    }, { ...opts, shellState: st, reuseAuthoritative: false });

    if (res.status === "CANCELLED" || res.status === "NONE") {
      if (!res.v2State?.v2?.activeBattle) _ownsAuthoritativeBattle = false;
    }
    return res;
  }

  function passFlash(opts = {}) {
    const st = opts.shellState || getShellState();
    const ab = st?.activeBattle || getBattleActionBarV2State(st);
    if (!ab) return { status: "NONE", reason: "no_active_battle" };
    const step = ab.step || "FLASH_1";
    if (step !== "FLASH_1" && step !== "FLASH_2") {
      if (typeof root.showNotice === "function") root.showNotice("⚠️ 目前不在 Flash 時機！");
      return { status: "CANCELLED", reason: "not_in_flash_step" };
    }
    const fp = ab.flashTurn || ab.flashPriority || ab.defenderOwner || "p2";
    return sendOrExecuteBattleCommand({ type: "PASS_FLASH", player: fp }, fp, opts);
  }

  function skipFlash(opts = {}) {
    const st = opts.shellState || getShellState();
    const role = getLocalViewerRole(st);
    if (role !== "spectator" && !opts.force) {
      if (typeof root.showNotice === "function") {
        root.showNotice("⚠️ 聯機對戰模式下不可單方面跳過雙方 Flash，請使用 Pass Flash！");
      }
      return { status: "CANCELLED", reason: "multiplayer_skip_forbidden" };
    }
    const ab = st?.activeBattle || getBattleActionBarV2State(st);
    if (!ab) return { status: "NONE", reason: "no_active_battle" };
    if (ab.step !== "FLASH_1" && ab.step !== "FLASH_2") {
      return { status: "CANCELLED", reason: "not_in_flash_step" };
    }
    return sendOrExecuteBattleCommand({ type: "SKIP_FLASH" }, null, opts);
  }

  function declareBlock(blockerId, opts = {}) {
    if (isManualGateActive()) {
      return { status: "BYPASSED", bypassed: true, mode: "FULL_MANUAL" };
    }
    const st = opts.shellState || getShellState();
    const ab = st?.activeBattle || getBattleActionBarV2State(st);
    if (!ab) return { status: "NONE", reason: "no_active_battle" };
    if (ab.step !== "BLOCK_DECLARE") {
      if (typeof root.showNotice === "function") {
        root.showNotice("⚠️ 請先完成 Flash 1（雙方 Pass），進入阻擋宣言步驟才可防禦！");
      }
      return { status: "CANCELLED", reason: "not_in_block_declare" };
    }
    const defPlayer = ab.defenderOwner || ab.defenderPlayer || "p2";
    const card = st?.cards?.[blockerId];
    const blkSide = card ? (parseShellZone(card.zone, card, st).zoneOwner || card.owner) : null;
    if (!card || blkSide !== defPlayer) {
      return { status: "CANCELLED", reason: "invalid_blocker" };
    }
    if (!canLocalSeatAct(defPlayer, st)) {
      return { status: "CANCELLED", reason: "seat_locked" };
    }
    const board = getComputedBoard(st, opts.catalog);
    const blkComp = board?.cards?.[blockerId];
    const atkComp = board?.cards?.[ab.attackerId];
    if (atkComp?.restrictions?.unblockable) {
      if (typeof root.showNotice === "function") {
        root.showNotice("🚫 攻擊中的 Spirit 受到效果影響：不可被防禦！");
      }
      return { status: "CANCELLED", reason: "unblockable" };
    }
    if (blkComp?.restrictions?.cantBlock || blkComp?.restrictions?.cantAttackOrBlock) {
      if (typeof root.showNotice === "function") {
        root.showNotice("🚫 受到場上效果限制：此卡目前不可進行防禦！");
      }
      return { status: "CANCELLED", reason: "cantBlock" };
    }
    if (typeof root.setIsPickingBlockerMode === "function") {
      root.setIsPickingBlockerMode(false);
    }
    return sendOrExecuteBattleCommand({
      type: "DECLARE_BLOCK",
      player: defPlayer,
      blockerId,
      secondaryBlockerId: opts.secondaryBlockerId || null,
      taxReturnCardIds: opts.taxReturnCardIds || null,
      blockTaxPaid: Boolean(opts.blockTaxPaid)
    }, defPlayer, opts);
  }

  function declineBlockTakeLife(opts = {}) {
    if (isManualGateActive()) {
      return { status: "BYPASSED", bypassed: true, mode: "FULL_MANUAL" };
    }
    const st = opts.shellState || getShellState();
    const ab = st?.activeBattle || getBattleActionBarV2State(st);
    if (!ab) return { status: "NONE", reason: "no_active_battle" };
    if (ab.step !== "BLOCK_DECLARE") {
      if (typeof root.showNotice === "function") {
        root.showNotice("⚠️ 請先完成 Flash 1（雙方 Pass），進入阻擋宣言步驟才可用生命值接下！");
      }
      return { status: "CANCELLED", reason: "not_in_block_declare" };
    }
    const defPlayer = ab.defenderOwner || ab.defenderPlayer || "p2";
    if (typeof root.setIsPickingBlockerMode === "function") {
      root.setIsPickingBlockerMode(false);
    }
    return sendOrExecuteBattleCommand({ type: "DECLINE_BLOCK", player: defPlayer }, defPlayer, opts);
  }

  function resolveBattleClash(noDestroyOverride = false, opts = {}) {
    if (isManualGateActive()) {
      return { status: "BYPASSED", bypassed: true, mode: "FULL_MANUAL" };
    }
    const st = opts.shellState || getShellState();
    const ab = st?.activeBattle || getBattleActionBarV2State(st);
    if (!ab || (!ab.blockerId && !ab.wasBlocked)) {
      return { status: "CANCELLED", reason: "no_blocker" };
    }
    return sendOrExecuteBattleCommand({
      type: "RESOLVE_BATTLE_CLASH",
      noDestroyOverride: Boolean(noDestroyOverride)
    }, null, opts);
  }

  function adjustBattleLifeDamage(delta, opts = {}) {
    if (isManualGateActive()) {
      return { status: "BYPASSED", bypassed: true, mode: "FULL_MANUAL" };
    }
    const st = opts.shellState || getShellState();
    const ab = st?.activeBattle || getBattleActionBarV2State(st);
    if (!ab) return { status: "NONE" };
    const nextDmg = Math.max(0, Math.min(20, (parseInt(ab.lifeDamage, 10) || 0) + Number(delta || 0)));
    return sendOrExecuteBattleCommand({ type: "ADJUST_BATTLE_DAMAGE", amount: nextDmg }, null, opts);
  }

  function cancelActiveBattle(opts = {}) {
    if (isManualGateActive()) {
      return { status: "BYPASSED", bypassed: true, mode: "FULL_MANUAL" };
    }
    const st = opts.shellState || getShellState();
    const ab = st?.activeBattle || getBattleActionBarV2State(st);
    if (!ab) return { status: "NONE" };
    const role = getLocalViewerRole(st);
    const atkOwner = ab.attackerOwner || ab.attackerPlayer || "p1";
    if (role !== "spectator" && role !== atkOwner) {
      if (typeof root.showNotice === "function") {
        root.showNotice("⏳ 只有攻擊玩家可取消本次攻擊狀態！");
      }
      return { status: "CANCELLED", reason: "seat_locked" };
    }
    if (typeof root.setIsPickingBlockerMode === "function") {
      root.setIsPickingBlockerMode(false);
    }
    if ((role === "p1" || role === "p2") && !_ownsAuthoritativeBattle) {
      return queueRemoteBattleCommand({ type: "CANCEL_BATTLE" }, ab.step || null, st, opts);
    }
    const res = dispatch({ type: "CANCEL_BATTLE", forceRevert: Boolean(opts.forceRevert) }, {
      ...opts,
      shellState: st,
      reuseAuthoritative: Boolean(_authoritativeV2State)
    });
    _ownsAuthoritativeBattle = false;
    return res;
  }

  function activateFlashEffect(cardId, sourceZone, opts = {}) {
    if (isManualGateActive()) {
      return { status: "BYPASSED", bypassed: true, mode: "FULL_MANUAL" };
    }
    const st = opts.shellState || getShellState();
    const card = st?.cards?.[cardId];
    if (!card) return { status: "NONE", reason: "card_not_found" };
    const eng = getEngine();
    if (!eng) return { status: "NONE", error: "BSEngineV2 not loaded" };

    const parsedZone = parseShellZone(card.zone, card, st);
    const zone = sourceZone || parsedZone.zone;
    const player = opts.player || (zone === "field" || zone === "god" ? parsedZone.zoneOwner : card.owner) || "p1";

    if (!canLocalSeatAct(player, st)) {
      return { status: "CANCELLED", reason: "seat_locked" };
    }

    const ab = st.activeBattle || getBattleActionBarV2State(st);
    if (ab) {
      const step = ab.step || "FLASH_1";
      if (step !== "FLASH_1" && step !== "FLASH_2") {
        if (typeof root.showNotice === "function") root.showNotice("⚠️ 目前不在 Flash 時機，無法發動 Flash 效果！");
        return { status: "CANCELLED", reason: "not_in_flash_step" };
      }
      const fp = ab.flashTurn || ab.flashPriority || ab.defenderOwner || "p2";
      if (fp !== player) {
        if (typeof root.showNotice === "function") root.showNotice(`⏳ 目前 Flash 優先權在 ${fp.toUpperCase()}！`);
        return { status: "CANCELLED", reason: "not_flash_priority_player" };
      }
    }

    // Remote peer public field/trash Flash during peer's battle -> route via v2BattleCommand;
    // Hidden hand Flash/Accel runs locally (peer holds own private hand) and syncs state back!
    const role = getLocalViewerRole(st);
    if (ab && (role === "p1" || role === "p2") && !_ownsAuthoritativeBattle && zone !== "hand") {
      return queueRemoteBattleCommand({
        type: "USE_FLASH",
        player,
        sourceCardId: cardId,
        sourceZone: zone,
        effectIndex: opts.effectIndex ?? null,
        confirmed: Boolean(opts.confirmed),
        ...makeStep24TriggerOpts(opts)
      }, ab.step || null, st, opts);
    }

    const res = dispatch({
      type: "USE_FLASH",
      player,
      sourceCardId: cardId,
      sourceZone: zone,
      effectIndex: opts.effectIndex ?? null,
      confirmed: Boolean(opts.confirmed),
      ...makeStep24TriggerOpts(opts)
    }, {
      ...opts,
      shellState: st,
      reuseAuthoritative: Boolean(_authoritativeV2State?.v2?.activeBattle && _ownsAuthoritativeBattle)
    });

    if (res.status === "CANCELLED" && typeof root.showNotice === "function") {
      root.showNotice("🚫 目前無法發動此 Flash 效果（可能受到限制、Lv 不足或非可發動時機）！");
    }
    return res;
  }

  function renderBattleActionBarV2(shellState) {
    if (typeof document === "undefined") return;
    if (isManualGateActive()) return;
    const bar = typeof root.getBattleActionBar === "function"
      ? root.getBattleActionBar()
      : document.getElementById("bs-battle-action-bar");
    if (!bar) return;

    const st = shellState || getShellState();
    if (!st || _battleAnimBusy || _authoritativeV2State?.v2?.pendingPrompt || _activeRemotePrompt) {
      bar.classList.add("hidden");
      return;
    }

    const ab = st.activeBattle;
    if (!ab || !ab.attackerId || !st.cards?.[ab.attackerId] || !String(st.cards[ab.attackerId].zone || "").startsWith("field-")) {
      bar.classList.add("hidden");
      if (typeof root.setIsPickingBlockerMode === "function") root.setIsPickingBlockerMode(false);
      if (typeof root.syncBattleCardHighlights === "function") root.syncBattleCardHighlights();
      return;
    }

    const step = ab.step || (ab.status === "BLOCKED" ? "FLASH_2" : "FLASH_1");
    const role = getLocalViewerRole(st);
    const isSolo = role === "spectator";
    const flashTurn = (ab.flashTurn || ab.defenderOwner || (ab.attackerOwner === "p1" ? "p2" : "p1")).toLowerCase();
    const canFlashPass = isSolo || role === flashTurn;
    const canDefend = isSolo || role === ab.defenderOwner;
    const canCancel = isSolo || role === ab.attackerOwner;
    const dmg = Math.max(0, parseInt(ab.lifeDamage, 10) || 0);
    const disStyle = (ok) => ok ? "" : ' style="opacity:0.42;pointer-events:none" aria-disabled="true"';

    const cancelHtml = `<span role="button" tabindex="0" class="bs-battle-item is-cancel"${disStyle(canCancel)} onclick="cancelActiveBattle()" title="取消本次攻擊（未觸發效果時恢復直立；已觸發效果則僅結束戰鬥狀態）">✕</span>`;

    if (step === "FLASH_1") {
      const skipHtml = isSolo
        ? `<span class="bs-battle-sep"></span><span role="button" tabindex="0" class="bs-battle-item is-sub" onclick="skipBattleFlashWindow()" title="單機快捷：跳過雙方 Flash 1 進入阻擋宣言">⏭ 跳過 Flash</span>`
        : "";
      bar.innerHTML = `<span role="button" tabindex="0" class="bs-battle-item is-sub"${disStyle(canFlashPass)} onclick="passBattleFlashPriority()" title="切換 Flash 1 優先權（防禦方先→攻擊方→進入阻擋宣言）">⚡F1:${flashTurn.toUpperCase()} ⏭</span>${skipHtml}<span class="bs-battle-sep"></span>${cancelHtml}`;
    } else if (step === "BLOCK_DECLARE") {
      const isPicking = Boolean(typeof root.getIsPickingBlockerMode === "function" && root.getIsPickingBlockerMode());
      const pickCls = isPicking ? " is-picking" : "";
      const defTxt = isPicking ? "🛡️ 請點選對手 Spirit…" : "🛡️ 防禦";
      const dmgHtml = `<div class="bs-battle-dmg-group">
<span class="bs-battle-dmg-label">扣血</span>
<span role="button" tabindex="0" class="bs-battle-step" onclick="adjustBattleLifeDamage(-1)" title="扣血 -1">−</span>
<span class="bs-battle-dmg-num">${dmg}</span>
<span role="button" tabindex="0" class="bs-battle-step" onclick="adjustBattleLifeDamage(1)" title="扣血 +1">+</span>
</div>`;
      bar.innerHTML = `${dmgHtml}<span class="bs-battle-sep"></span><span role="button" tabindex="0" class="bs-battle-item is-def${pickCls}"${disStyle(canDefend)} onclick="togglePickBlockerMode()" title="點此選擇防禦 Spirit，或向右橫置防禦">${defTxt}</span><span class="bs-battle-sep"></span><span role="button" tabindex="0" class="bs-battle-item is-life"${disStyle(canDefend)} onclick="resolveBattleTakeLife()">❤️ 用生命值接下 (-${dmg})</span><span class="bs-battle-sep"></span>${cancelHtml}`;
    } else if (step === "FLASH_2") {
      const aStats = getEffectiveCardStats(ab.attackerId, st);
      const bStats = ab.blockerId ? getEffectiveCardStats(ab.blockerId, st) : null;
      const aBpStr = (aStats?.effectiveBp ?? 0).toLocaleString();
      const bBpStr = (bStats?.effectiveBp ?? 0).toLocaleString();
      const skipHtml = isSolo
        ? `<span class="bs-battle-sep"></span><span role="button" tabindex="0" class="bs-battle-item is-sub" onclick="skipBattleFlashWindow()" title="單機快捷：跳過雙方 Flash 2 進入 BP 比拼">⏭ 跳過 Flash</span>`
        : "";
      bar.innerHTML = `<span role="button" tabindex="0" class="bs-battle-item is-sub"${disStyle(canFlashPass)} onclick="passBattleFlashPriority()" title="切換 Flash 2 優先權（防禦方先→攻擊方→自動進入 BP 比拼）">⚡F2:${flashTurn.toUpperCase()} ⏭</span>${skipHtml}<span class="bs-battle-sep"></span><span class="bs-battle-bp-vs">⚔️ ${aBpStr} vs 🛡️ ${bBpStr}</span><span class="bs-battle-sep"></span><span role="button" tabindex="0" class="bs-battle-item is-sub" onclick="resolveBattleBpComparison(true)" title="效果免破壞：雙方疲勞留場">免破壞</span><span class="bs-battle-sep"></span>${cancelHtml}`;
    } else {
      bar.innerHTML = `<span class="bs-battle-bp-vs">⚔️ 戰鬥結算中…</span>`;
    }

    bar.classList.remove("hidden");
    if (typeof root.syncBattleCardHighlights === "function") {
      root.syncBattleCardHighlights();
    }

    // Refine .blocker-selectable highlights using ComputedStateV2 (canBlockExhausted / cantBlock / unblockable)
    if (step === "BLOCK_DECLARE" && typeof root.getIsPickingBlockerMode === "function" && root.getIsPickingBlockerMode()) {
      const board = getComputedBoard(st);
      const atkComp = board?.cards?.[ab.attackerId];
      for (const c of Object.values(st.cards || {})) {
        const el = document.getElementById(c.id);
        if (!el) continue;
        if (atkComp?.restrictions?.unblockable) {
          el.classList.remove("blocker-selectable");
          continue;
        }
        const pz = parseShellZone(c.zone, c, st);
        if (pz.zone !== "field" || pz.zoneOwner !== ab.defenderOwner) continue;
        const canCombat = typeof root.isCombatEligibleCard === "function" ? root.isCombatEligibleCard(c) : true;
        const deg = ((Number(c.rotation || 0) % 360) + 360) % 360;
        const comp = board?.cards?.[c.id];
        const allowExh = Boolean(comp?.restrictions?.canBlockExhausted);
        const blockedByLock = Boolean(comp?.restrictions?.cantBlock || comp?.restrictions?.cantAttackOrBlock);
        const ok = canCombat && !blockedByLock && deg !== 180 && (deg === 0 || (deg === 90 && allowExh));
        if (ok) el.classList.add("blocker-selectable");
        else el.classList.remove("blocker-selectable");
      }
    }
  }

  /**
   * Full automatic Magic cast controller via EngineV2 (`USE_MAGIC`).
   * Enforces Layer 5 "Cannot" rules (`noMagic`, `noHandUse` hand-only, `cannotBeUsed`),
   * Flash priority in Attack Step, `BEFORE_MAGIC_RESOLVE` interrupts, Standby & DERIVED_BARRIER.
   */
  function castMagicCard(cardId, opts = {}) {
    if (isManualGateActive()) {
      return { status: "BYPASSED", bypassed: true, mode: "FULL_MANUAL" };
    }
    const st = opts.shellState || getShellState();
    const card = st?.cards?.[cardId];
    if (!card) return { status: "NONE", reason: "card_not_found" };

    const eng = getEngine();
    if (!eng) return { status: "NONE", error: "BSEngineV2 not loaded" };

    const parsedZone = parseShellZone(card.zone, card, st);
    const fromZone = opts.fromZone || parsedZone.zone;
    const player = opts.player || card.owner || "p1";

    if (!canLocalSeatAct(player, st)) {
      return { status: "CANCELLED", reason: "seat_locked" };
    }

    const ab = st.activeBattle || getBattleActionBarV2State(st);
    if (ab) {
      const bStep = ab.step || "FLASH_1";
      if (bStep !== "FLASH_1" && bStep !== "FLASH_2") {
        if (typeof root.showNotice === "function") {
          root.showNotice("⚠️ 目前不在 Flash 時機，無法發動魔法卡！");
        }
        return { status: "CANCELLED", reason: "not_in_flash_step" };
      }
      const fp = ab.flashTurn || ab.flashPriority || ab.defenderOwner || "p2";
      if (fp !== player) {
        if (typeof root.showNotice === "function") {
          root.showNotice(`⏳ 目前 Flash 優先權在 ${fp.toUpperCase()}！`);
        }
        return { status: "CANCELLED", reason: "not_flash_priority_player" };
      }
    }

    // Pre-check Layer 5 "Cannot" permission via ComputedStateV2 before dispatch
    const board = getComputedBoard(st, opts.catalog);
    if (board) {
      const perm = eng.checkActionPermission(shellToV2State(st), board, {
        type: "USE_MAGIC",
        player,
        cardId,
        fromZone
      });
      if (!perm.allowed) {
        if (typeof root.showNotice === "function") {
          const reasonMap = {
            noMagic: "🚫 受到「不能使用 Magic」限制，目前無法發動魔法卡！",
            noHandUse: "🚫 受到「不能使用手牌」限制，手牌中魔法卡目前無法使用！",
            cannotBeUsed: "🚫 此卡牌目前被效果鎖定不可使用！"
          };
          root.showNotice(reasonMap[perm.reason] || "🚫 受到場上「不能」效果限制，無法使用此魔法卡！");
        }
        return { status: "CANCELLED", reason: perm.reason };
      }
    }

    const res = dispatch({
      type: "USE_MAGIC",
      player,
      cardId,
      fromZone,
      paidCost: Number(opts.paidCost ?? 0),
      windowType: opts.windowType || null,
      effectIndex: opts.effectIndex ?? null,
      confirmed: Boolean(opts.confirmed),
      interactiveConfirm: opts.interactiveConfirm !== false,
      interactivePrompts: opts.interactivePrompts !== false,
      interactiveOrder: opts.interactiveOrder !== false,
      interactiveBurst: opts.interactiveBurst !== false
    }, {
      ...opts,
      shellState: st,
      reuseAuthoritative: Boolean(_authoritativeV2State?.v2?.activeBattle && _ownsAuthoritativeBattle)
    });

    return res;
  }

  /**
   * Full automatic Burst event detector & priority prompt controller via EngineV2.
   * Respects Layer 5 `noBurst`, Turn Player Priority, Standby State, and `owner_only` privacy.
   */
  function notifyBurstEvent(eventType, actorOwner, extra = {}, opts = {}) {
    if (isManualGateActive()) {
      return { status: "BYPASSED", bypassed: true, mode: "FULL_MANUAL" };
    }
    const st = opts.shellState || getShellState();
    if (!st) return { status: "NONE" };
    // Never clobber an active pendingPrompt
    if (_authoritativeV2State?.v2?.pendingPrompt) {
      return { status: "PENDING_PROMPT", prompt: _authoritativeV2State.v2.pendingPrompt, keptExisting: true };
    }

    // Quick guard: check if any face-down burst exists on board
    const hasFaceDownBurst = Object.values(st.cards || {}).some(c => {
      if (!c || !c.isFaceDown) return false;
      const pz = parseShellZone(c.zone, c, st);
      return pz.zone === "burst";
    });
    if (!hasFaceDownBurst) return { status: "NONE", reason: "no_burst_set" };

    const v2Event = mapShellBurstEventToV2(eventType, actorOwner, extra);
    if (!v2Event) return { status: "NONE", reason: "unmapped_event" };

    return dispatch({
      type: "EMIT_EVENT",
      event: v2Event,
      interactiveBurst: true,
      interactiveConfirm: opts.interactiveConfirm !== false,
      interactivePrompts: opts.interactivePrompts !== false,
      interactiveOrder: opts.interactiveOrder !== false
    }, { ...opts, shellState: st, reuseAuthoritative: false });
  }

  /**
   * Direct Burst card activation controller via EngineV2 (`ACTIVATE_BURST_CARD`).
   */
  function activateBurstCard(cardId, opts = {}) {
    if (isManualGateActive()) {
      return { status: "BYPASSED", bypassed: true, mode: "FULL_MANUAL" };
    }
    const st = opts.shellState || getShellState();
    const card = st?.cards?.[cardId];
    if (!card) return { status: "NONE", reason: "card_not_found" };

    const res = dispatch({
      type: "ACTIVATE_BURST_CARD",
      player: opts.player || card.owner || "p1",
      cardId,
      confirmed: Boolean(opts.confirmed),
      trashIfStillInBurst: Boolean(opts.trashIfStillInBurst),
      interactiveConfirm: opts.interactiveConfirm !== false,
      interactivePrompts: opts.interactivePrompts !== false,
      interactiveOrder: opts.interactiveOrder !== false,
      interactiveBurst: opts.interactiveBurst !== false
    }, { ...opts, shellState: st, reuseAuthoritative: false });

    if (res.status !== "CANCELLED" && res.status !== "NONE") {
      if (typeof root.broadcastEffectFx === "function" && res.status !== "PENDING_PROMPT") {
        root.broadcastEffectFx("burst_activate", [cardId], { label: "💥 爆裂發動!" });
      }
    }
    return res;
  }

  // =========================================================================
  // Step 2-5A Takeover: Phase Flow, Summon/Deploy, triggerCardEffects & Leave Field
  // =========================================================================
  const VALID_SHELL_PHASES = ["START", "CORE", "DRAW", "REFRESH", "MAIN", "ATTACK", "END"];

  function setGamePhaseV2(phaseKey, opts = {}) {
    if (isManualGateActive()) {
      return { status: "BYPASSED", bypassed: true, mode: "FULL_MANUAL" };
    }
    const st = opts.shellState || getShellState();
    if (!st) return { status: "NONE" };
    if (_authoritativeV2State?.v2?.pendingPrompt || _activeRemotePrompt) {
      if (typeof root.showNotice === "function") {
        root.showNotice("⚠️ 請先完成目前彈出的規則決策視窗！");
      }
      return { status: "CANCELLED", reason: "pending_prompt_active" };
    }

    const activePlayer = st.activeTurnPlayer === "p2" ? "p2" : "p1";
    if (!opts.force && !canLocalSeatAct(activePlayer, st)) {
      return { status: "CANCELLED", reason: "seat_locked" };
    }

    const up = String(phaseKey || "").toUpperCase();
    if (!VALID_SHELL_PHASES.includes(up)) {
      return { status: "CANCELLED", reason: "invalid_phase" };
    }

    const isT1 = Boolean(st.isFirstTurn && (parseInt(st.turnCount, 10) || 1) === 1);
    if (isT1 && (up === "CORE" || up === "ATTACK")) {
      if (typeof root.showNotice === "function") {
        root.showNotice(`先攻第一回合沒有「${up === "CORE" ? "Core" : "攻擊"}階段」，請於主要階段後點擊「結束回合」。`);
      }
      return { status: "CANCELLED", reason: "first_turn_restricted" };
    }

    const prevPhase = String(st.currentPhase || "START").toUpperCase();
    let drawCardId = opts.drawCardId || null;
    if (opts.applyPhaseStepActions && up === "DRAW" && !drawCardId) {
      const dk = st[`${activePlayer}Deck`];
      if (Array.isArray(dk) && dk.length > 0) drawCardId = dk[0];
    }

    const res = dispatch({
      type: "ADVANCE_PHASE",
      nextPhase: up.toLowerCase(),
      isFirstTurn: isT1,
      applyPhaseStepActions: Boolean(opts.applyPhaseStepActions),
      drawCardId,
      emitPhaseEvents: opts.emitPhaseEvents !== false,
      ...makeStep24TriggerOpts(opts)
    }, { ...opts, shellState: st, reuseAuthoritative: false });

    if (res.status === "CANCELLED") {
      if (prevPhase === "ATTACK" && typeof root.showNotice === "function") {
        root.showNotice("🚫 受到場上效果限制：目前無法結束攻擊階段！");
      }
      return res;
    }

    if (res.skippedMainStep && typeof root.showNotice === "function") {
      root.showNotice("⏭️ 受到對手效果影響：本回合跳過主要階段，直接進入攻擊階段！");
    }
    if (res.drawBlocked && typeof root.showNotice === "function") {
      root.showNotice("🚫 受到場上效果限制：本回合無法抽牌！");
    }

    if (typeof root.pruneExpiredTempBuffs === "function") {
      root.pruneExpiredTempBuffs("PHASE", prevPhase);
    }
    if (typeof root.ensurePhaseBarMounted === "function") {
      root.ensurePhaseBarMounted();
    }
    if (!opts.skipBanner && !root.__bsSandboxSilent && prevPhase !== st.currentPhase) {
      if (typeof root.playPhaseBannerCutIn === "function") {
        root.playPhaseBannerCutIn(st.currentPhase, `${activePlayer.toUpperCase()} 回合`, true);
      }
    }

    return res;
  }

  function endTurnV2(opts = {}) {
    if (isManualGateActive()) {
      return { status: "BYPASSED", bypassed: true, mode: "FULL_MANUAL" };
    }
    const st = opts.shellState || getShellState();
    if (!st) return { status: "NONE" };
    if (_authoritativeV2State?.v2?.pendingPrompt || _activeRemotePrompt) {
      if (typeof root.showNotice === "function") {
        root.showNotice("⚠️ 請先完成目前彈出的規則決策視窗！");
      }
      return { status: "CANCELLED", reason: "pending_prompt_active" };
    }

    const activePlayer = st.activeTurnPlayer === "p2" ? "p2" : "p1";
    if (!opts.force && !canLocalSeatAct(activePlayer, st)) {
      return { status: "CANCELLED", reason: "seat_locked" };
    }

    const res = dispatch({
      type: "END_TURN",
      force: Boolean(opts.force),
      emitEndPhaseEvents: opts.emitEndPhaseEvents !== false,
      emitPhaseEvents: opts.emitPhaseEvents !== false,
      ...makeStep24TriggerOpts(opts)
    }, { ...opts, shellState: st, reuseAuthoritative: false });

    if (res.status === "CANCELLED" && typeof root.showNotice === "function") {
      root.showNotice("🚫 受到場上效果限制：目前不可結束回合或離開攻擊階段！");
    }

    return res;
  }

  function advanceNextPhaseOrEndTurnV2(opts = {}) {
    if (isManualGateActive()) {
      return { status: "BYPASSED", bypassed: true, mode: "FULL_MANUAL" };
    }
    const st = opts.shellState || getShellState();
    if (!st) return { status: "NONE" };
    const cur = String(st.currentPhase || "START").toUpperCase();
    const isT1 = Boolean(st.isFirstTurn && (parseInt(st.turnCount, 10) || 1) === 1);
    const activePhases = isT1
      ? ["START", "DRAW", "REFRESH", "MAIN"]
      : ["START", "CORE", "DRAW", "REFRESH", "MAIN", "ATTACK"];
    const idx = activePhases.indexOf(cur);
    if (idx >= 0 && idx < activePhases.length - 1) {
      return setGamePhaseV2(activePhases[idx + 1], {
        ...opts,
        applyPhaseStepActions: opts.applyPhaseStepActions !== false
      });
    }
    return endTurnV2(opts);
  }

  function triggerCardEffectsV2(cardId, triggerType = "ON_ATTACK", opts = {}) {
    if (isManualGateActive()) {
      return { status: "BYPASSED", bypassed: true, mode: "FULL_MANUAL" };
    }
    if (root.__bs5SuppressOnSummon && triggerType === "ON_SUMMON") {
      return { status: "NONE", reason: "suppressed" };
    }
    const st = opts.shellState || getShellState();
    const card = st?.cards?.[cardId];
    if (!card || (card.isFaceDown && triggerType !== "ON_BURST") || card.isSoulState) {
      return { status: "NONE", reason: "ineligible_card" };
    }
    if (triggerType === "ON_BURST") {
      return activateBurstCard(cardId, opts);
    }

    const parsed = parseShellZone(card.zone, card, st);
    const owner = (parsed.zone === "field" || parsed.zone === "god") ? parsed.zoneOwner : (card.owner === "p2" ? "p2" : "p1");
    const cat = root.catalogByNumber?.get(String(card.catalogNumber || "").trim().toUpperCase()) || null;
    const basePayload = {
      cardId,
      targetCardId: cardId,
      owner,
      byOwner: owner,
      sourceCardId: cardId,
      fromZone: opts.fromZone || parsed.zone || "",
      byOwnEffect: Boolean(opts.byEffect || triggerType === "ON_MANIFEST"),
      destroyedBP: Number(opts.destroyedBP || 0)
    };

    const events = [];
    switch (triggerType) {
      case "ON_SUMMON":
        events.push({ type: "AFTER_SUMMON", ...basePayload });
        events.push({ type: "AFTER_ALLY_SUMMON", ...basePayload });
        events.push({ type: "AFTER_ENEMY_SUMMON", ...basePayload });
        events.push({ type: "AFTER_ALLY_PLAY_OR_TURN", ...basePayload });
        break;
      case "ON_DEPLOY":
        events.push({ type: "AFTER_DEPLOY", ...basePayload });
        events.push({ type: "AFTER_ALLY_DEPLOY", ...basePayload });
        events.push({ type: "AFTER_ALLY_PLAY_OR_TURN", ...basePayload });
        break;
      case "ON_MANIFEST":
        events.push({ type: "AFTER_MANIFEST", ...basePayload });
        events.push({ type: "AFTER_SUMMON", ...basePayload, cause: "manifest" });
        events.push({ type: "AFTER_ALLY_MANIFEST", ...basePayload });
        events.push({ type: "AFTER_ALLY_SUMMON", ...basePayload });
        events.push({ type: "AFTER_ENEMY_SUMMON", ...basePayload });
        events.push({ type: "AFTER_ALLY_PLAY_OR_TURN", ...basePayload });
        break;
      case "ON_ADVENT":
        events.push({ type: "AFTER_ADVENT", ...basePayload });
        if (opts.isContractAdvent) events.push({ type: "AFTER_CONTRACT_ADVENT", ...basePayload });
        events.push({ type: "AFTER_ALLY_ADVENT", ...basePayload });
        events.push({ type: "AFTER_ENEMY_ADVENT", ...basePayload });
        break;
      case "ON_DESTROY":
        events.push({ type: "AFTER_CARD_DESTROYED", ...basePayload });
        events.push({ type: "AFTER_ALLY_DESTROYED", ...basePayload });
        events.push({ type: "AFTER_ENEMY_DESTROYED", ...basePayload });
        if (/nexus|創界神/i.test(cat?.type || "") || parsed.zone === "god") {
          events.push({ type: "AFTER_OWN_NEXUS_DESTROYED", ...basePayload });
        }
        break;
      case "ON_ATTACK":
        events.push({ type: "AFTER_ATTACK_DECLARE", ...basePayload, attackerId: cardId });
        events.push({ type: "AFTER_ALLY_ATTACK", ...basePayload });
        events.push({ type: "AFTER_ENEMY_ATTACK_OR_BLOCK", ...basePayload });
        break;
      case "ON_BLOCK":
        events.push({ type: "AFTER_BLOCK_DECLARE", ...basePayload, blockerId: cardId, attackerId: st.activeBattle?.attackerId || null });
        events.push({ type: "AFTER_ALLY_BLOCK", ...basePayload });
        events.push({ type: "AFTER_ENEMY_ATTACK_OR_BLOCK", ...basePayload });
        if (st.activeBattle?.attackerId) {
          const atkCard = st.cards[st.activeBattle.attackerId];
          events.push({
            type: "AFTER_SELF_BLOCKED",
            cardId: st.activeBattle.attackerId,
            attackerId: st.activeBattle.attackerId,
            blockerId: cardId,
            owner: atkCard?.owner || (owner === "p1" ? "p2" : "p1"),
            byOwner: owner,
            sourceCardId: cardId
          });
        }
        break;
      case "ON_ATTACK_STEP_START":
        events.push({ type: "PHASE_OWN_ATTACK_START", owner, byOwner: owner });
        break;
      case "ON_ENEMY_ATTACK_STEP_START":
        events.push({ type: "PHASE_ENEMY_ATTACK_START", owner, byOwner: owner });
        break;
      case "ON_OWN_NEXUS_DESTROY":
        events.push({ type: "AFTER_OWN_NEXUS_DESTROYED", ...basePayload });
        break;
      default:
        events.push({ type: triggerType, ...basePayload });
        break;
    }

    const reuseAuth = Boolean(_authoritativeV2State?.v2?.activeBattle && _ownsAuthoritativeBattle);
    return dispatch({
      type: "EMIT_EVENT_BATCH",
      events,
      ...makeStep24TriggerOpts(opts)
    }, { ...opts, shellState: st, reuseAuthoritative: reuseAuth });
  }

  function validateBoardPlayEntry(cardId, shellState, opts = {}) {
    const eng = getEngine();
    const st = shellState || getShellState();
    const card = st?.cards?.[cardId];
    if (!eng || !card) return { allowed: true };
    const board = getComputedBoard(st, opts.catalog);
    if (!board) return { allowed: true };

    const v2State = (_authoritativeV2State?.v2?.pendingPrompt || _authoritativeV2State?.v2?.activeBattle)
      ? _authoritativeV2State
      : shellToV2State(st);
    const v2Cat = buildV2CatalogMap(opts.catalog);
    const player = opts.player || card.owner || "p1";
    const parsedFrom = parseShellZone(card.zone, card, st);
    const fromZone = opts.fromZone || parsedFrom.zone;

    if (fromZone === "hand") {
      const hPerm = eng.checkActionPermission(v2State, board, { type: "USE_FROM_HAND", player, cardId });
      if (!hPerm.allowed) return { allowed: false, reason: hPerm.reason };
    } else if (fromZone === "openhand") {
      const oPerm = eng.checkActionPermission(v2State, board, { type: "USE_FROM_OPENHAND", player, cardId });
      if (!oPerm.allowed) return { allowed: false, reason: oPerm.reason };
    }

    const rawNum = String(card.catalogNumber || "").trim().toUpperCase();
    const tf = parseTurnFaceNumber(rawNum);
    const catEntry = v2Cat.get(tf ? tf.aNum : rawNum);
    const cType = catEntry?.type || "Spirit";
    if (cType !== "Magic") {
      const sPerm = eng.checkActionPermission(v2State, board, { type: "SUMMON", player, cardId });
      if (!sPerm.allowed) return { allowed: false, reason: sPerm.reason };
      if (cType === "Ultimate" && catEntry?.summonCondition && typeof eng.checkUltimateSummonCondition === "function") {
        const uRes = eng.checkUltimateSummonCondition(v2State, board, player, catEntry.summonCondition);
        if (!uRes.ok) return { allowed: false, reason: uRes.reason || "ultimate_summon_condition_unmet" };
      }
    }

    return { allowed: true };
  }

  function showBoardPlayRejectionNotice(reason) {
    if (typeof root.showNotice !== "function") return;
    const msgMap = {
      noHandUse: "🚫 受到「不能使用手牌」限制，手牌中卡牌目前無法使用！",
      cannotBeUsed: "🚫 此卡牌目前被效果鎖定不可使用！",
      cantSummon: "🚫 受到「不能召喚」限制，目前無法召喚卡牌！",
      summon_condition_own_spirit_unmet: "🚫 究極體《召喚條件》未滿足：場上所需條件 Spirit 不足！",
      summon_condition_max_life_unmet: "🚫 究極體《召喚條件》未滿足：生命值過高！",
      summon_condition_min_life_unmet: "🚫 究極體《召喚條件》未滿足：生命值不足！",
      summon_condition_min_count_unmet: "🚫 究極體《召喚條件》未滿足：計數值不足！"
    };
    root.showNotice(msgMap[reason] || "🚫 目前無法召喚／配置此卡牌！");
  }

  function summonOrDeployCard(cardId, opts = {}) {
    if (isManualGateActive()) {
      return { status: "BYPASSED", bypassed: true, mode: "FULL_MANUAL" };
    }
    const st = opts.shellState || getShellState();
    const card = st?.cards?.[cardId];
    if (!card) return { status: "NONE", reason: "card_not_found" };

    const player = opts.player || card.owner || "p1";
    if (!opts.force && !canLocalSeatAct(player, st)) {
      return { status: "CANCELLED", reason: "seat_locked" };
    }

    if (!opts.alreadyOnBoard) {
      const perm = validateBoardPlayEntry(cardId, st, opts);
      if (!perm.allowed) {
        showBoardPlayRejectionNotice(perm.reason);
        return { status: "CANCELLED", reason: perm.reason };
      }
    }

    const reuseAuth = Boolean(_authoritativeV2State?.v2?.activeBattle && _ownsAuthoritativeBattle);
    return dispatch({
      type: "SUMMON_CARD",
      player,
      cardId,
      fromZone: opts.fromZone || null,
      paidCost: Number(opts.paidCost ?? 0),
      donorPlan: opts.donorPlan || null,
      alreadyOnBoard: Boolean(opts.alreadyOnBoard),
      byEffect: Boolean(opts.byEffect),
      ...makeStep24TriggerOpts(opts)
    }, { ...opts, shellState: st, reuseAuthoritative: reuseAuth });
  }

  function normalizeLeaveDestZone(destZone) {
    const z = String(destZone || "trash").toLowerCase();
    if (z === "trash" || z.startsWith("zone-trash-")) return "trash";
    if (z === "hand" || z.startsWith("hand-")) return "hand";
    if (z === "deck_bottom" || (z.startsWith("deck-") && z.endsWith("-bottom"))) return "deck_bottom";
    if (z === "deck" || z.startsWith("deck-")) return "deck";
    if (z === "removed" || z === "exclude" || z.startsWith("zone-exclude-")) return "removed";
    if (z === "openhand" || z.startsWith("zone-openhand-")) return "openhand";
    return "trash";
  }

  function leaveFieldCard(cardId, destZone = "trash", opts = {}) {
    if (isManualGateActive()) {
      return { status: "BYPASSED", bypassed: true, mode: "FULL_MANUAL" };
    }
    const st = opts.shellState || getShellState();
    const card = st?.cards?.[cardId];
    if (!card) return { status: "NONE", reason: "card_not_found" };

    const dest = normalizeLeaveDestZone(destZone);
    const reason = opts.reason || (dest === "trash" ? "destroy" : "bounce");
    const reuseAuth = Boolean(_authoritativeV2State?.v2?.activeBattle && _ownsAuthoritativeBattle);

    return dispatch({
      type: "MOVE_CARD_LEAVE",
      cardId,
      destZone: dest,
      reason,
      cause: opts.cause || "effect",
      byOwner: opts.byOwner || card.owner || "p1",
      sourceCardId: opts.sourceCardId || null,
      coresToTrash: Boolean(opts.coresToTrash),
      ...makeStep24TriggerOpts(opts)
    }, { ...opts, shellState: st, reuseAuthoritative: reuseAuth });
  }

  // =========================================================================
  // Step 2-5B Takeover: Advent, Manifest, Tensei, Oracle/GranRelease, Mirage, Brave
  // =========================================================================
  function performAdventV2(cardId, hostId, opts = {}) {
    if (isManualGateActive()) {
      return { status: "BYPASSED", bypassed: true, mode: "FULL_MANUAL" };
    }
    const st = opts.shellState || getShellState();
    const card = st?.cards?.[cardId];
    const host = st?.cards?.[hostId];
    if (!card || !host) return { status: "NONE", reason: "card_not_found" };

    const player = opts.player || card.owner || "p1";
    if (!opts.force && !canLocalSeatAct(player, st)) {
      return { status: "CANCELLED", reason: "seat_locked" };
    }

    // Preserve host coordinates for the incoming Advent stack
    if (host.x != null) card.x = host.x;
    if (host.y != null) card.y = host.y;
    if (host.rx != null) card.rx = host.rx;
    if (host.ry != null) card.ry = host.ry;

    const moveResCores = Math.max(0, Number(opts.moveReserveCores || 0));
    const donorPlan = Array.isArray(opts.donorPlan)
      ? opts.donorPlan
      : (moveResCores > 0 ? [{ source: "reserve", amount: moveResCores }] : null);

    const reuseAuth = Boolean(_authoritativeV2State?.v2?.activeBattle && _ownsAuthoritativeBattle);
    const res = dispatch({
      type: "ADVENT",
      player,
      cardId,
      hostId,
      donorPlan,
      useFreeSoul: Boolean(opts.useFreeSoul),
      ignoreTiming: Boolean(opts.ignoreTiming),
      ...makeStep24TriggerOpts(opts)
    }, { ...opts, shellState: st, reuseAuthoritative: reuseAuth });

    if (res.status === "CANCELLED") {
      if (typeof root.showNotice === "function") {
        root.showNotice("🚫 無法發動《煌臨／契約煌臨》：請確認時機、Count、魂Core、封鎖限制或對象條件！");
      }
      return res;
    }

    if (typeof root.layoutAdvents === "function") root.layoutAdvents();
    if (typeof root.hideCardPreview === "function") root.hideCardPreview();
    if (!root.__bsSandboxSilent && typeof root.announceAdventExplosion === "function") {
      const cat = root.catalogByNumber?.get(String(card.catalogNumber || "").trim().toUpperCase());
      const colors = typeof root.attributeFlashColors === "function" ? root.attributeFlashColors(cat?.attribute) : ["#ffffff"];
      root.announceAdventExplosion(cardId, colors);
    }
    return res;
  }

  function buildAutoManifestDonorPlan(st, player, cardId, needsSoulPay, paidCost, minMaintain, v2Catalog) {
    const resAvail = Math.max(0, Number(st[`${player}_reserve`] || 0) - paidCost - (needsSoulPay && st.soulCoreLocation?.[player] === "reserve" ? 1 : 0));
    if (resAvail >= minMaintain) return null; // EngineV2 pulls minMaintain from reserve cleanly

    const plan = [];
    let needed = minMaintain;
    if (resAvail > 0) {
      plan.push({ source: "reserve", amount: resAvail });
      needed -= resAvail;
    }

    const fieldDonors = Object.values(st.cards || {}).filter(fc =>
      fc && fc.id !== cardId && fc.owner === player &&
      String(fc.zone || "").startsWith("field-") &&
      !fc.isFaceDown && !fc.isSoulState && !fc.adventHostId &&
      Number(fc.cores || 0) > 0
    );

    const getMinLv1 = (fc) => {
      const rawNum = String(fc.catalogNumber || "").trim().toUpperCase();
      const cat = v2Catalog.get(rawNum) || root.catalogByNumber?.get(rawNum);
      if (!cat || /nexus|grandwalker|contractnexus/i.test(String(cat.type || ""))) return 0;
      const lv1 = Array.isArray(cat.levels) ? cat.levels.find(l => Number(l.level ?? l.lv ?? 1) === 1) || cat.levels[0] : null;
      return lv1 ? Math.max(1, Number(lv1.core ?? lv1.cores ?? 1)) : 1;
    };

    const soulCardId = st.soulCoreLocation?.[player] && !["reserve", "trash", "removed", "life", "count"].includes(st.soulCoreLocation[player])
      ? st.soulCoreLocation[player]
      : null;

    // Pass 1: surplus cores above Lv1
    const takenMap = new Map();
    for (const d of fieldDonors) {
      if (needed <= 0) break;
      const scReserve = (needsSoulPay && soulCardId === d.id) ? 1 : 0;
      const avail = Math.max(0, Number(d.cores || 0) - scReserve);
      const surplus = Math.max(0, avail - getMinLv1(d));
      const take = Math.min(needed, surplus);
      if (take > 0) {
        takenMap.set(d.id, take);
        needed -= take;
      }
    }
    // Pass 2: remaining cores (Post-Effect SBA handles 0-core donor annihilation)
    for (const d of fieldDonors) {
      if (needed <= 0) break;
      const scReserve = (needsSoulPay && soulCardId === d.id) ? 1 : 0;
      const prev = takenMap.get(d.id) || 0;
      const avail = Math.max(0, Number(d.cores || 0) - scReserve - prev);
      const take = Math.min(needed, avail);
      if (take > 0) {
        takenMap.set(d.id, prev + take);
        needed -= take;
      }
    }
    for (const [cid, amt] of takenMap.entries()) {
      plan.push({ cardId: cid, amount: amt });
    }
    return plan.length > 0 ? plan : null;
  }

  function executeManifestV2(cardId, godCardId = null, opts = {}) {
    if (isManualGateActive()) {
      return { status: "BYPASSED", bypassed: true, mode: "FULL_MANUAL" };
    }
    const st = opts.shellState || getShellState();
    const card = st?.cards?.[cardId];
    if (!card) return { status: "NONE", reason: "card_not_found" };

    const player = opts.player || card.owner || "p1";
    if (!opts.force && !canLocalSeatAct(player, st)) {
      return { status: "CANCELLED", reason: "seat_locked" };
    }

    const v2Cat = buildV2CatalogMap(opts.catalog);
    const rawNum = String(card.catalogNumber || "").trim().toUpperCase();
    const tf = parseTurnFaceNumber(rawNum);
    const cat = v2Cat.get(tf ? tf.aNum : rawNum);
    const advEf = (cat?.effects || []).find(e => e.kind === "ADVENT_RULE" && e.adventSpec?.adventType === "manifest");
    const spec = advEf?.adventSpec || {};
    const freeSoulMet = typeof spec.freeSoulAtMinCount === "number" && Number(st[`${player}_count`] || 0) >= spec.freeSoulAtMinCount;
    const needsSoulPay = spec.paySoulCore !== false && !(opts.useFreeSoul && freeSoulMet);
    const paidCost = Math.max(0, Number(opts.paidCost ?? 0));
    const lv1 = Array.isArray(cat?.levels) ? cat.levels.find(l => Number(l.level ?? l.lv ?? 1) === 1) || cat.levels[0] : null;
    const minMaintain = /nexus|grandwalker|contractnexus/i.test(String(cat?.type || "")) ? 0 : Math.max(1, Number(lv1?.core ?? lv1?.cores ?? 1));

    const donorPlan = Array.isArray(opts.donorPlan)
      ? opts.donorPlan
      : buildAutoManifestDonorPlan(st, player, cardId, needsSoulPay, paidCost, minMaintain, v2Cat);

    const reuseAuth = Boolean(_authoritativeV2State?.v2?.activeBattle && _ownsAuthoritativeBattle);
    const res = dispatch({
      type: "MANIFEST",
      player,
      cardId,
      godCardId: godCardId || null,
      paidCost,
      donorPlan,
      useFreeSoul: Boolean(opts.useFreeSoul),
      ignoreTiming: Boolean(opts.ignoreTiming),
      ...makeStep24TriggerOpts(opts)
    }, { ...opts, shellState: st, reuseAuthoritative: reuseAuth });

    if (res.status === "CANCELLED") {
      if (typeof root.showNotice === "function") {
        root.showNotice("🚫 無法發動《顯現》：請確認時機、Count、魂Core、創界神 Core 或封鎖限制！");
      }
      return res;
    }

    if (!root.__bsSandboxSilent && typeof root.announceManifestCrossStar === "function") {
      const catRaw = root.catalogByNumber?.get(rawNum);
      const colors = typeof root.attributeFlashColors === "function" ? root.attributeFlashColors(catRaw?.attribute) : ["#ffffff"];
      root.announceManifestCrossStar(cardId, colors, godCardId);
    }
    return res;
  }

  function turnCardV2(cardId, opts = {}) {
    if (isManualGateActive()) {
      return { status: "BYPASSED", bypassed: true, mode: "FULL_MANUAL" };
    }
    const st = opts.shellState || getShellState();
    const card = st?.cards?.[cardId];
    if (!card) return { status: "NONE", reason: "card_not_found" };

    const tf = parseTurnFaceNumber(card.catalogNumber);
    const parsed = parseShellZone(card.zone, card, st);
    const onBoard = parsed.zone === "field" || parsed.zone === "god";
    if (!tf || tf.side !== "A" || !onBoard || card.isFaceDown || card.isSoulState || card.adventHostId) {
      return { status: "FALLBACK_TO_SHELL" };
    }

    const player = opts.player || parsed.zoneOwner || card.owner || "p1";
    if (!opts.force && !canLocalSeatAct(player, st)) {
      return { status: "CANCELLED", reason: "seat_locked" };
    }

    const reuseAuth = Boolean(_authoritativeV2State?.v2?.activeBattle && _ownsAuthoritativeBattle);
    const res = dispatch({
      type: "TENSEI",
      player,
      cardId,
      addCoreFrom: opts.addCoreFrom || null,
      addCoreAmount: opts.addCoreAmount ?? 1,
      donorPlan: opts.donorPlan || null,
      countDelta: opts.countDelta ?? 1,
      batchKey: opts.batchKey || null,
      ...makeStep24TriggerOpts(opts)
    }, { ...opts, shellState: st, reuseAuthoritative: reuseAuth });

    if (res.status === "CANCELLED") {
      if (typeof root.showNotice === "function") {
        root.showNotice("🚫 無法《轉醒》：本回合已使用過同名／同時轉醒，或卡牌狀態不符合！");
      }
      return res;
    }

    if (!root.__bsSandboxSilent && typeof root.announceCardFlash === "function") {
      const cat = root.catalogByNumber?.get(String(card.catalogNumber || "").trim().toUpperCase());
      const colors = typeof root.attributeFlashColors === "function" ? root.attributeFlashColors(cat?.attribute) : ["#ffffff"];
      root.announceCardFlash(cardId, colors);
    }
    return res;
  }

  function useGrandwalkerSkillV2(cardId, cost, skillName = "技", opts = {}) {
    if (isManualGateActive()) {
      return { status: "BYPASSED", bypassed: true, mode: "FULL_MANUAL" };
    }
    const st = opts.shellState || getShellState();
    const card = st?.cards?.[cardId];
    if (!card) return { status: "NONE", reason: "card_not_found" };

    const parsed = parseShellZone(card.zone, card, st);
    const player = opts.player || parsed.zoneOwner || card.owner || "p1";
    if (!opts.force && !canLocalSeatAct(player, st)) {
      return { status: "CANCELLED", reason: "seat_locked" };
    }

    const reuseAuth = Boolean(_authoritativeV2State?.v2?.activeBattle && _ownsAuthoritativeBattle);
    const res = dispatch({
      type: "USE_GOD_SKILL",
      player,
      cardId,
      cost: Number(cost || 0),
      skillName: String(skillName || "技"),
      effectIndex: opts.effectIndex ?? null,
      ...makeStep24TriggerOpts(opts)
    }, { ...opts, shellState: st, reuseAuthoritative: reuseAuth });

    if (res.status === "CANCELLED") {
      if (typeof root.showNotice === "function") {
        root.showNotice("🚫 無法發動創界神技能（可能 Core 不足、Lv 不足、每回合次數已滿或非可發動時機）！");
      }
      return res;
    }

    if (!root.__bsSandboxSilent && typeof root.triggerCardCoreFlash === "function") {
      root.triggerCardCoreFlash(cardId, -Math.max(0, Number(cost || 0)));
    }
    return res;
  }

  function triggerGodOracleV2(owner, godCardId = null, opts = {}) {
    if (isManualGateActive()) {
      return { status: "BYPASSED", bypassed: true, mode: "FULL_MANUAL" };
    }
    const st = opts.shellState || getShellState();
    if (!st) return { status: "NONE" };
    const player = owner === "p2" ? "p2" : "p1";
    const deck = st[`${player}Deck`];
    const count = Math.max(1, Number(opts.count ?? 3));
    const cardIds = Array.isArray(opts.cardIds)
      ? opts.cardIds.slice()
      : (Array.isArray(deck) ? deck.slice(0, count) : []);

    const matchedCardIds = Array.isArray(opts.matchedCardIds) ? opts.matchedCardIds.slice() : [];
    const res = dispatch({
      type: "ORACLE_MILL",
      player,
      godCardId: godCardId || null,
      cardIds,
      matchedCardIds,
      grantCores: opts.grantCores ?? matchedCardIds.length,
      count,
      ...makeStep24TriggerOpts(opts)
    }, { ...opts, shellState: st, reuseAuthoritative: false });

    if (res.status === "CANCELLED" && typeof root.showNotice === "function") {
      root.showNotice("🚫 受到「不能破棄牌組」限制，無法執行《神託》！");
    }
    return res;
  }

  function resolveOracleMilledV2(movedCardsOrIds, owner, godCardId = null, opts = {}) {
    if (isManualGateActive()) {
      return { status: "BYPASSED", bypassed: true, mode: "FULL_MANUAL" };
    }
    const st = opts.shellState || getShellState();
    if (!st) return { status: "NONE" };
    const player = owner === "p2" ? "p2" : "p1";
    const list = Array.isArray(movedCardsOrIds) ? movedCardsOrIds : [];
    const cause = opts.isOracle ? "self_oracle" : (opts.cause || "effect");
    const srcId = typeof godCardId === "string" ? godCardId : (godCardId?.id || null);

    const events = [];
    for (const item of list) {
      const cid = typeof item === "string" ? item : item?.id;
      if (!cid) continue;
      events.push({
        type: "ON_MILLED_FROM_DECK",
        cardId: cid,
        targetCardId: cid,
        owner: player,
        cause,
        byOwner: player,
        byOwnEffect: true,
        sourceCardId: srcId
      });
      events.push({
        type: "AFTER_OWN_HAND_OR_DECK_TO_TRASH",
        cardId: cid,
        targetCardId: cid,
        owner: player,
        cause,
        byOwner: player,
        byOwnEffect: true,
        sourceCardId: srcId
      });
    }
    if (events.length === 0) return { status: "NONE" };

    return dispatch({
      type: "EMIT_EVENT_BATCH",
      events,
      ...makeStep24TriggerOpts(opts)
    }, { ...opts, shellState: st, reuseAuthoritative: false });
  }

  function executeGranReleaseV2(sourceCardId, opts = {}) {
    if (isManualGateActive()) {
      return { status: "BYPASSED", bypassed: true, mode: "FULL_MANUAL" };
    }
    const st = opts.shellState || getShellState();
    const card = sourceCardId ? st?.cards?.[sourceCardId] : null;
    const player = opts.player || card?.owner || st?.activeTurnPlayer || "p1";
    if (!opts.force && !canLocalSeatAct(player, st)) {
      return { status: "CANCELLED", reason: "seat_locked" };
    }
    const reuseAuth = Boolean(_authoritativeV2State?.v2?.activeBattle && _ownsAuthoritativeBattle);
    return dispatch({
      type: "GRAN_RELEASE",
      player,
      sourceCardId: sourceCardId || null,
      amount: Number(opts.amount ?? 1),
      colors: opts.colors || null,
      families: opts.families || null,
      nameIncludes: opts.nameIncludes || null,
      donorPlan: opts.donorPlan || null,
      ...makeStep24TriggerOpts(opts)
    }, { ...opts, shellState: st, reuseAuthoritative: reuseAuth });
  }

  function setMirageV2(cardId, opts = {}) {
    if (isManualGateActive()) {
      return { status: "BYPASSED", bypassed: true, mode: "FULL_MANUAL" };
    }
    const st = opts.shellState || getShellState();
    const card = st?.cards?.[cardId];
    if (!card) return { status: "NONE", reason: "card_not_found" };
    const player = opts.player || card.owner || "p1";
    if (!opts.force && !canLocalSeatAct(player, st)) {
      return { status: "CANCELLED", reason: "seat_locked" };
    }

    const res = dispatch({
      type: "SET_MIRAGE",
      player,
      cardId,
      paidCost: Number(opts.paidCost ?? 0),
      ...makeStep24TriggerOpts(opts)
    }, { ...opts, shellState: st, reuseAuthoritative: false });

    if (res.status === "CANCELLED") {
      if (typeof root.showNotice === "function") {
        root.showNotice("🚫 無法設置【幻境】：請確認幻境資格、可用 Core 或手牌封鎖限制！");
      }
      return res;
    }
    if (!root.__bsSandboxSilent && typeof root.playMirageOrbitEffect === "function") {
      root.playMirageOrbitEffect(cardId, "gold", 2);
    }
    return res;
  }

  function setBurstV2(cardId, opts = {}) {
    if (isManualGateActive()) {
      return { status: "BYPASSED", bypassed: true, mode: "FULL_MANUAL" };
    }
    const st = opts.shellState || getShellState();
    const card = st?.cards?.[cardId];
    if (!card) return { status: "NONE", reason: "card_not_found" };
    const player = opts.player || card.owner || "p1";
    if (!opts.force && !canLocalSeatAct(player, st)) {
      return { status: "CANCELLED", reason: "seat_locked" };
    }

    const res = dispatch({
      type: "SET_BURST",
      player,
      cardId,
      replaceExisting: opts.replaceExisting !== false,
      ...makeStep24TriggerOpts(opts)
    }, { ...opts, shellState: st, reuseAuthoritative: false });

    if (!root.__bsSandboxSilent && res.status === "FULL" && typeof root.playMirageOrbitEffect === "function") {
      root.playMirageOrbitEffect(cardId, "red", 2);
    }
    return res;
  }

  function attachBraveV2(braveId, hostId, opts = {}) {
    if (isManualGateActive()) {
      return { status: "BYPASSED", bypassed: true, mode: "FULL_MANUAL" };
    }
    const st = opts.shellState || getShellState();
    const brave = st?.cards?.[braveId];
    const host = st?.cards?.[hostId];
    if (!brave || !host) return { status: "NONE", reason: "card_not_found" };
    const player = opts.player || brave.owner || "p1";
    if (!opts.force && !canLocalSeatAct(player, st)) {
      return { status: "CANCELLED", reason: "seat_locked" };
    }

    const reuseAuth = Boolean(_authoritativeV2State?.v2?.activeBattle && _ownsAuthoritativeBattle);
    const res = dispatch({
      type: "ATTACH_BRAVE",
      player,
      braveId,
      hostId,
      slot: opts.slot || null,
      paidCost: Number(opts.paidCost ?? 0),
      allowMultiBrave: Boolean(opts.allowMultiBrave),
      ...makeStep24TriggerOpts(opts)
    }, { ...opts, shellState: st, reuseAuthoritative: reuseAuth });

    if (res.status === "CANCELLED") {
      if (typeof root.showNotice === "function") {
        root.showNotice("🚫 無法合體：未滿足合體條件、對象種類不符（如究極體隔離）或異魔神左右槽位衝突！");
      }
      return res;
    }

    if (typeof root.layoutBraves === "function") root.layoutBraves();
    if (typeof root.hideCardPreview === "function") root.hideCardPreview();
    return res;
  }

  function detachBraveV2(braveId, opts = {}) {
    if (isManualGateActive()) {
      return { status: "BYPASSED", bypassed: true, mode: "FULL_MANUAL" };
    }
    const st = opts.shellState || getShellState();
    const brave = st?.cards?.[braveId];
    if (!brave) return { status: "NONE", reason: "card_not_found" };
    const player = opts.player || brave.owner || "p1";
    if (!opts.force && !canLocalSeatAct(player, st)) {
      return { status: "CANCELLED", reason: "seat_locked" };
    }

    const reuseAuth = Boolean(_authoritativeV2State?.v2?.activeBattle && _ownsAuthoritativeBattle);
    const res = dispatch({
      type: "DETACH_BRAVE",
      player,
      braveId,
      slot: opts.slot || null,
      keepCoresFromHost: opts.keepCoresFromHost !== false
    }, { ...opts, shellState: st, reuseAuthoritative: reuseAuth });

    if (typeof root.layoutBraves === "function") root.layoutBraves();
    return res;
  }

  function activateMainStepEffect(cardId, opts = {}) {
    if (isManualGateActive()) {
      return { status: "BYPASSED", bypassed: true, mode: "FULL_MANUAL" };
    }
    const st = opts.shellState || getShellState();
    const card = st?.cards?.[cardId];
    if (!card || card.isFaceDown || card.isSoulState) return { status: "NONE", reason: "ineligible_card" };
    const parsed = parseShellZone(card.zone, card, st);
    const player = opts.player || parsed.zoneOwner || card.owner || "p1";
    if (!opts.force && !canLocalSeatAct(player, st)) {
      return { status: "CANCELLED", reason: "seat_locked" };
    }
    if ((st.currentPhase || "") !== "MAIN" || (st.activeTurnPlayer || "p1") !== player) {
      if (typeof root.showNotice === "function") root.showNotice("⏳ 此效果只能在自己的【主要階段】發動！");
      return { status: "CANCELLED", reason: "not_own_main" };
    }
    const res = dispatch({
      type: "EMIT_EVENT",
      event: {
        type: "MAIN_STEP_ACTIVATE",
        cardId,
        targetCardId: cardId,
        sourceCardId: cardId,
        owner: player,
        byOwner: player
      },
      ...makeStep24TriggerOpts(opts)
    }, { ...opts, shellState: st, reuseAuthoritative: false });
    if (res.status === "NONE" && typeof root.showNotice === "function") {
      root.showNotice("⏳ 目前尚未滿足此卡主要步驟效果的等級或條件！");
    }
    return res;
  }

  function activateGodActiveEffect(cardId, ef, opts = {}) {
    if (isManualGateActive()) {
      return { status: "BYPASSED", bypassed: true, mode: "FULL_MANUAL" };
    }
    const st = opts.shellState || getShellState();
    const card = st?.cards?.[cardId];
    if (!card || !ef) return { status: "NONE", reason: "invalid_args" };
    const parsed = parseShellZone(card.zone, card, st);
    const player = opts.player || parsed.zoneOwner || card.owner || "p1";
    if (!opts.force && !canLocalSeatAct(player, st)) {
      return { status: "CANCELLED", reason: "seat_locked" };
    }
    const comp = getEffectiveCardStats(card, st);
    const curLv = comp?.effectiveLv || 1;
    if (ef.minLv && curLv < Number(ef.minLv)) {
      if (typeof root.showNotice === "function") root.showNotice(`此效果需要 Lv${ef.minLv} 或以上（目前 Lv${curLv}）！`);
      return { status: "CANCELLED", reason: "min_lv_not_met" };
    }
    const v2Cat = buildV2CatalogMap(opts.catalog);
    const rawNum = String(card.catalogNumber || "").trim().toUpperCase();
    const catEntry = v2Cat.get(rawNum) || null;
    const efIndex = catEntry?.effects?.findIndex(x => x === ef || (x.header && x.header === ef.header)) ?? 0;
    const v2Ef = (efIndex >= 0 && catEntry?.effects?.[efIndex]) || ef;
    return dispatch({
      type: "EXECUTE_EFFECT",
      sourceCardId: cardId,
      effectIndex: efIndex >= 0 ? efIndex : 0,
      effect: v2Ef.script ? v2Ef : null,
      owner: player,
      cause: "god_active",
      ...makeStep24TriggerOpts(opts)
    }, { ...opts, shellState: st, reuseAuthoritative: Boolean(_authoritativeV2State?.v2?.activeBattle && _ownsAuthoritativeBattle) });
  }

  // =========================================================================
  // Non-Destructive Shell Hook Installation (Standalone EngineV2 + Manual Gate)
  // =========================================================================
  let _installed = false;

  function installShellHooks() {
    if (_installed) return;
    _installed = true;

    // 1. Hook buildStatePayload so outbound Firebase sync ALWAYS includes redacted v2SharedState + v2PromptResponse
    if (typeof root.buildStatePayload === "function") {
      const baseBuildPayload = root.buildStatePayload;
      const wrappedBuild = function () {
        const payload = baseBuildPayload.apply(this, arguments);
        if (payload && typeof payload === "object") {
          const stNow = getShellState();
          if (Array.isArray(payload.cards) && stNow?.cards) {
            payload.cards.forEach(c => {
              const local = stNow.cards[c.id];
              if (local) {
                if (local.leftHostId) c.leftHostId = local.leftHostId;
                if (local.rightHostId) c.rightHostId = local.rightHostId;
                if (local.v2IsMirage) c.v2IsMirage = true;
              }
            });
          }
          const patch = buildOutboundSyncPatch(stNow);
          if (patch) Object.assign(payload, patch);
        }
        return payload;
      };
      root.buildStatePayload = wrappedBuild;
      if (typeof buildStatePayload === "function") {
        try { buildStatePayload = wrappedBuild; } catch (_e) {}
      }
    }

    // 2. Hook window.applyGameState to unify remote FX replay, attachment metadata & v2 state sync
    const baseApply = typeof root.applyGameState === "function" ? root.applyGameState : null;
    root.applyGameState = function (state) {
      const stNow = getShellState();
      const prevTs = stNow?.lastActionEffect?.timestamp;
      if (typeof state?.turnCount === "number" && state.turnCount >= 1 && stNow) {
        stNow.turnCount = state.turnCount;
      }
      if (baseApply) baseApply.apply(this, arguments);
      if (Array.isArray(state?.cards) && stNow?.cards) {
        state.cards.forEach(c => {
          const local = stNow.cards[c.id];
          if (local) {
            local.leftHostId = c.leftHostId || null;
            local.rightHostId = c.rightHostId || null;
            local.adventHostId = c.adventHostId || null;
            local.adventOrder = c.adventOrder || 0;
            local.v2IsMirage = Boolean(c.v2IsMirage);
          }
        });
      }
      if (typeof root.layoutAdvents === "function") root.layoutAdvents();
      if (typeof root.updateTurnCounterUI === "function") root.updateTurnCounterUI();
      if (typeof root.refreshFieldStats === "function") root.refreshFieldStats();
      if (typeof root.replayRemoteActionEffects === "function") root.replayRemoteActionEffects(prevTs, state);
      handleRemotePayload(state, stNow);
    };

    // 3. Hook setFullManualMode to guarantee clean single-gate purge when entering manual mode
    if (typeof root.setFullManualMode === "function") {
      const baseSetManual = root.setFullManualMode;
      root.setFullManualMode = function () {
        const res = baseSetManual.apply(this, arguments);
        onManualModeChanged(Boolean(res));
        return res;
      };
    }

    // 4. Step 2-3 Takeover: Magic Cast & Priority Validation (unconditional install)
    const baseUseMagic = typeof root.useMagicCard === "function" ? root.useMagicCard : null;
    root.useMagicCard = function (cardId) {
      if (!isManualGateActive()) {
        const st = getShellState();
        const card = st?.cards?.[cardId];
        const eng = getEngine();
        if (card && eng) {
          if (!canLocalSeatAct(card.owner, st)) return;
          const ab = st.activeBattle || getBattleActionBarV2State(st);
          if (ab) {
            const bStep = ab.step || "FLASH_1";
            if (bStep !== "FLASH_1" && bStep !== "FLASH_2") {
              if (typeof root.showNotice === "function") root.showNotice("⚠️ 目前不在 Flash 時機，無法發動魔法卡！");
              return;
            }
            const fp = ab.flashTurn || ab.flashPriority || ab.defenderOwner || "p2";
            if (fp !== card.owner) {
              if (typeof root.showNotice === "function") root.showNotice(`⏳ 目前 Flash 優先權在 ${fp.toUpperCase()}！`);
              return;
            }
          }
          const fromZone = parseShellZone(card.zone, card, st).zone;
          const board = getComputedBoard(st);
          if (board) {
            const perm = eng.checkActionPermission(shellToV2State(st), board, {
              type: "USE_MAGIC",
              player: card.owner,
              cardId,
              fromZone
            });
            if (!perm.allowed) {
              if (typeof root.showNotice === "function") {
                const reasonMap = {
                  noMagic: "🚫 受到「不能使用 Magic」限制，目前無法發動魔法卡！",
                  noHandUse: "🚫 受到「不能使用手牌」限制，手牌中魔法卡目前無法使用！",
                  cannotBeUsed: "🚫 此魔法卡已被效果鎖定不可使用！"
                };
                root.showNotice(reasonMap[perm.reason] || "🚫 受到場上「不能」規則限制，無法使用此魔法卡！");
              }
              return;
            }
          }
        }
      }
      if (baseUseMagic) return baseUseMagic.apply(this, arguments);
      return isManualGateActive() ? { status: "BYPASSED", bypassed: true } : castMagicCard(cardId, { paidCost: 0, confirmed: false });
    };

    const baseOnMagic = typeof root.onBs6MagicCastResolved === "function" ? root.onBs6MagicCastResolved : null;
    root.onBs6MagicCastResolved = function (cardId) {
      if (isManualGateActive()) {
        return baseOnMagic ? baseOnMagic.apply(this, arguments) : { status: "BYPASSED", bypassed: true };
      }
      return castMagicCard(cardId, { paidCost: 0, confirmed: false });
    };

    // 6. Step 2-3 Takeover: Burst event notifications & activations (unconditional)
    const baseNotifyBurst = typeof root.notifyBurstEvent === "function" ? root.notifyBurstEvent : null;
    root.notifyBurstEvent = function (eventType, actorOwner, extra) {
      if (isManualGateActive()) {
        return baseNotifyBurst ? baseNotifyBurst.apply(this, arguments) : { status: "BYPASSED", bypassed: true };
      }
      return notifyBurstEvent(eventType, actorOwner, extra);
    };

    const baseActivateBurst = typeof root.activateReadyBurstCard === "function" ? root.activateReadyBurstCard : null;
    root.activateReadyBurstCard = function (cardId, opts) {
      if (isManualGateActive()) {
        return baseActivateBurst ? baseActivateBurst.apply(this, arguments) : { status: "BYPASSED", bypassed: true };
      }
      return activateBurstCard(cardId, opts || {});
    };

    // 7. Step 2-4 Takeover: Strict Attack Step & Unified Flash (unconditional)
    const baseDeclareAtk = typeof root.declareAttackBattle === "function" ? root.declareAttackBattle : null;
    root.declareAttackBattle = function (attackerId) {
      if (isManualGateActive()) return baseDeclareAtk ? baseDeclareAtk.apply(this, arguments) : { status: "BYPASSED", bypassed: true };
      return declareAttack(attackerId);
    };

    const basePassFlash = typeof root.passBattleFlashPriority === "function" ? root.passBattleFlashPriority : null;
    root.passBattleFlashPriority = function () {
      if (isManualGateActive()) return basePassFlash ? basePassFlash.apply(this, arguments) : { status: "BYPASSED", bypassed: true };
      return passFlash();
    };

    root.skipBattleFlashWindow = function () {
      if (isManualGateActive()) return { status: "BYPASSED", bypassed: true };
      return skipFlash();
    };

    const baseTogglePick = typeof root.togglePickBlockerMode === "function" ? root.togglePickBlockerMode : null;
    root.togglePickBlockerMode = function () {
      if (isManualGateActive()) return baseTogglePick ? baseTogglePick.apply(this, arguments) : { status: "BYPASSED", bypassed: true };
      const st = getShellState();
      const ab = st?.activeBattle || getBattleActionBarV2State(st);
      if (!ab || ab.step !== "BLOCK_DECLARE") {
        if (typeof root.showNotice === "function") {
          root.showNotice("⚠️ 請先完成 Flash 1（雙方 Pass），進入阻擋宣言步驟才可選擇防禦！");
        }
        return;
      }
      if (!canLocalSeatAct(ab.defenderOwner, st)) return;
      const cur = typeof root.getIsPickingBlockerMode === "function" ? root.getIsPickingBlockerMode() : false;
      if (typeof root.setIsPickingBlockerMode === "function") {
        root.setIsPickingBlockerMode(!cur);
      }
      renderBattleActionBarV2(st);
    };

    const baseSelectBlocker = typeof root.selectBattleBlocker === "function" ? root.selectBattleBlocker : null;
    root.selectBattleBlocker = function (blockerId) {
      if (isManualGateActive()) return baseSelectBlocker ? baseSelectBlocker.apply(this, arguments) : { status: "BYPASSED", bypassed: true };
      return declareBlock(blockerId);
    };

    const baseTakeLife = typeof root.resolveBattleTakeLife === "function" ? root.resolveBattleTakeLife : null;
    root.resolveBattleTakeLife = function () {
      if (isManualGateActive()) return baseTakeLife ? baseTakeLife.apply(this, arguments) : { status: "BYPASSED", bypassed: true };
      return declineBlockTakeLife();
    };

    const baseBpClash = typeof root.resolveBattleBpComparison === "function" ? root.resolveBattleBpComparison : null;
    root.resolveBattleBpComparison = function (noDestroyOverride = false) {
      if (isManualGateActive()) return baseBpClash ? baseBpClash.apply(this, arguments) : { status: "BYPASSED", bypassed: true };
      return resolveBattleClash(Boolean(noDestroyOverride));
    };

    const baseAdjustDmg = typeof root.adjustBattleLifeDamage === "function" ? root.adjustBattleLifeDamage : null;
    root.adjustBattleLifeDamage = function (delta) {
      if (isManualGateActive()) return baseAdjustDmg ? baseAdjustDmg.apply(this, arguments) : { status: "BYPASSED", bypassed: true };
      return adjustBattleLifeDamage(delta);
    };

    const baseCancelBattle = typeof root.cancelActiveBattle === "function" ? root.cancelActiveBattle : null;
    root.cancelActiveBattle = function () {
      if (isManualGateActive()) return baseCancelBattle ? baseCancelBattle.apply(this, arguments) : { status: "BYPASSED", bypassed: true };
      return cancelActiveBattle();
    };

    const baseReselect = typeof root.reselectBattleBlocker === "function" ? root.reselectBattleBlocker : null;
    root.reselectBattleBlocker = function () {
      if (isManualGateActive()) return baseReselect ? baseReselect.apply(this, arguments) : { status: "BYPASSED", bypassed: true };
      if (typeof root.showNotice === "function") {
        root.showNotice("⚠️ 自動規則模式下防禦已宣告，不可重選防禦者！");
      }
      return { status: "CANCELLED", reason: "reselect_disabled_in_auto" };
    };

    const baseRenderBar = typeof root.renderBattleActionBar === "function" ? root.renderBattleActionBar : null;
    root.renderBattleActionBar = function () {
      if (isManualGateActive()) return baseRenderBar ? baseRenderBar.apply(this, arguments) : undefined;
      return renderBattleActionBarV2(getShellState());
    };

    const baseFieldFlash = typeof root.activateCardFieldFlashEffect === "function" ? root.activateCardFieldFlashEffect : null;
    root.activateCardFieldFlashEffect = function (cardId) {
      if (isManualGateActive()) return baseFieldFlash ? baseFieldFlash.apply(this, arguments) : { status: "BYPASSED", bypassed: true };
      return activateFlashEffect(cardId);
    };

    const baseHandAccel = typeof root.activateCardHandAccel === "function" ? root.activateCardHandAccel : null;
    root.activateCardHandAccel = function (cardId) {
      if (isManualGateActive()) return baseHandAccel ? baseHandAccel.apply(this, arguments) : { status: "BYPASSED", bypassed: true };
      return activateFlashEffect(cardId, "hand");
    };

    const baseTrashFlash = typeof root.activateCardTrashFlash === "function" ? root.activateCardTrashFlash : null;
    root.activateCardTrashFlash = function (cardId) {
      if (isManualGateActive()) return baseTrashFlash ? baseTrashFlash.apply(this, arguments) : { status: "BYPASSED", bypassed: true };
      if (typeof root.closeZoneModal === "function") root.closeZoneModal();
      return activateFlashEffect(cardId, "trash");
    };

    const baseMainAct = typeof root.activateCardMainStepEffect === "function" ? root.activateCardMainStepEffect : null;
    root.activateCardMainStepEffect = function (cardId) {
      if (isManualGateActive()) return baseMainAct ? baseMainAct.apply(this, arguments) : { status: "BYPASSED", bypassed: true };
      return activateMainStepEffect(cardId);
    };

    const baseGodAct = typeof root.activateCardSpecificGodEffect === "function" ? root.activateCardSpecificGodEffect : null;
    root.activateCardSpecificGodEffect = function (cardId, ef) {
      if (isManualGateActive()) return baseGodAct ? baseGodAct.apply(this, arguments) : { status: "BYPASSED", bypassed: true };
      return activateGodActiveEffect(cardId, ef);
    };

    // 8. Step 2-5A Takeover: Phase Progression, End Turn, triggerCardEffects & Board Leave/Summon Gate
    const baseAdvance = typeof root.advanceNextPhaseOrEndTurn === "function" ? root.advanceNextPhaseOrEndTurn : null;
    root.advanceNextPhaseOrEndTurn = function () {
      if (isManualGateActive()) return baseAdvance ? baseAdvance.apply(this, arguments) : { status: "BYPASSED", bypassed: true };
      return advanceNextPhaseOrEndTurnV2();
    };

    const baseSetPhase = typeof root.setGamePhase === "function" ? root.setGamePhase : null;
    root.setGamePhase = function (phaseKey, opts) {
      if (typeof root.cancelAutoTurnSequence === "function") root.cancelAutoTurnSequence();
      if (isManualGateActive()) return baseSetPhase ? baseSetPhase.apply(this, arguments) : { status: "BYPASSED", bypassed: true };
      return setGamePhaseV2(phaseKey, opts || {});
    };

    const baseEndTurn = typeof root.endTurnPhase === "function" ? root.endTurnPhase : null;
    root.endTurnPhase = function () {
      if (isManualGateActive()) return baseEndTurn ? baseEndTurn.apply(this, arguments) : { status: "BYPASSED", bypassed: true };
      return endTurnV2();
    };

    const baseTrig = typeof root.triggerCardEffects === "function" ? root.triggerCardEffects : null;
    root.triggerCardEffects = function (cardId, triggerType = "ON_ATTACK", opts = {}) {
      if (isManualGateActive()) return baseTrig ? baseTrig.apply(this, arguments) : { status: "BYPASSED", bypassed: true };
      return triggerCardEffectsV2(cardId, triggerType, opts);
    };

    if (typeof root.moveCardToZone === "function") {
      const baseMoveCardToZone = root.moveCardToZone;
      const wrappedMoveCardToZone = function (id, zone, options = {}) {
        if (isManualGateActive() || root.isSyncing || options?.__v2Direct) {
          return baseMoveCardToZone.apply(this, arguments);
        }
        const st = getShellState();
        const card = st?.cards?.[id];
        if (!card) return baseMoveCardToZone.apply(this, arguments);

        const curZone = String(card.zone || "");
        const dstZone = String(zone || "");
        const fromBoard = curZone.startsWith("field-") || curZone.startsWith("zone-god-");
        const toBoard = dstZone.startsWith("field-") || dstZone.startsWith("zone-god-");
        const toLeaveZone = dstZone.startsWith("zone-trash-") || dstZone.startsWith("hand-") || dstZone.startsWith("deck-") || dstZone.startsWith("zone-exclude-");

        if (fromBoard && toLeaveZone && !options?.bypassV2Leave && !root.__bsBypassSoulStatePrompt) {
          return leaveFieldCard(id, dstZone, {
            reason: options?.reason,
            byOwner: options?.byOwner || card.owner,
            cause: options?.cause || "manual_board_leave",
            coresToTrash: Boolean(options?.coresToTrash),
            sourceCardId: options?.sourceCardId || null
          });
        }

        if (!fromBoard && toBoard && /^(hand-|zone-openhand-|zone-trash-|zone-burst-)/.test(curZone)) {
          const perm = validateBoardPlayEntry(id, st);
          if (!perm.allowed) {
            showBoardPlayRejectionNotice(perm.reason);
            return false;
          }
        }

        const dstParsed = parseShellZone(dstZone, card, st);
        if (
          !fromBoard &&
          /^(hand-|zone-openhand-)/.test(curZone) &&
          (dstParsed.zone === "mirage" || dstParsed.zone === "burst")
        ) {
          const playPayOn = typeof root.isPlayPaymentEnabled === "function" && root.isPlayPaymentEnabled();
          const isMirageCand = isCardMirageCandidate(card);
          const wantMirage = options?.asBurst
            ? false
            : Boolean(options?.asMirage || (!card.isFaceDown && isMirageCand));
          if (wantMirage && curZone.startsWith("hand-")) {
            const perm = validateBoardPlayEntry(id, st);
            if (!perm.allowed) {
              showBoardPlayRejectionNotice(perm.reason);
              return false;
            }
          }
          if (!wantMirage) {
            return setBurstV2(id);
          }
          if (options?.asMirage || root.__bsBypassPlayPayment || !playPayOn) {
            return setMirageV2(id, { paidCost: Number(options?.paidCost || 0) });
          }
        }

        return baseMoveCardToZone.apply(this, arguments);
      };
      root.moveCardToZone = wrappedMoveCardToZone;
      if (typeof moveCardToZone === "function") {
        try { moveCardToZone = wrappedMoveCardToZone; } catch (_e) {}
      }
    }

    // 9. Step 2-5B Takeover: Advent, Manifest, Tensei, God Skill, Oracle Recovery, Brave/Twin-Brave
    const basePerformAdvent = typeof root.performAdvent === "function" ? root.performAdvent : null;
    const wrappedAdvent = function (cardId, targetId, moveReserveCores = 0) {
      if (isManualGateActive()) return basePerformAdvent ? basePerformAdvent.apply(this, arguments) : { status: "BYPASSED", bypassed: true };
      return performAdventV2(cardId, targetId, { moveReserveCores });
    };
    root.performAdvent = wrappedAdvent;
    if (typeof performAdvent === "function") {
      try { performAdvent = wrappedAdvent; } catch (_e) {}
    }

    const baseExecManifest = typeof root.__bsExecuteManifest === "function" ? root.__bsExecuteManifest : null;
    root.__bsExecuteManifest = function (cardId, godCardId) {
      if (isManualGateActive()) return baseExecManifest ? baseExecManifest.apply(this, arguments) : { status: "BYPASSED", bypassed: true };
      return executeManifestV2(cardId, godCardId);
    };

    const baseTurnCard = typeof root.turnCard === "function" ? root.turnCard : null;
    const wrappedTurnCard = function (cardId) {
      if (isManualGateActive()) return baseTurnCard ? baseTurnCard.apply(this, arguments) : { status: "BYPASSED", bypassed: true };
      const res = turnCardV2(cardId);
      if (res?.status === "FALLBACK_TO_SHELL" && baseTurnCard) {
        return baseTurnCard.apply(this, arguments);
      }
      return res;
    };
    root.turnCard = wrappedTurnCard;
    if (typeof turnCard === "function") {
      try { turnCard = wrappedTurnCard; } catch (_e) {}
    }

    const baseUseGodSkill = typeof root.useGrandwalkerSkill === "function" ? root.useGrandwalkerSkill : null;
    root.useGrandwalkerSkill = function (cardId, cost, skillName = "技") {
      if (isManualGateActive()) return baseUseGodSkill ? baseUseGodSkill.apply(this, arguments) : { status: "BYPASSED", bypassed: true };
      return useGrandwalkerSkillV2(cardId, cost, skillName);
    };

    const baseMilledRec = typeof root.checkMilledSelfRecovery === "function" ? root.checkMilledSelfRecovery : null;
    root.checkMilledSelfRecovery = function (movedCards, owner, srcGod, opts = {}) {
      if (isManualGateActive()) return baseMilledRec ? baseMilledRec.apply(this, arguments) : { status: "BYPASSED", bypassed: true };
      return resolveOracleMilledV2(movedCards, owner, srcGod?.id || srcGod || null, opts || {});
    };

    const baseCombineBrave = typeof root.combineBrave === "function" ? root.combineBrave : null;
    const wrappedCombineBrave = function (cardId, hostId) {
      if (isManualGateActive()) return baseCombineBrave ? baseCombineBrave.apply(this, arguments) : { status: "BYPASSED", bypassed: true };
      const st = getShellState();
      const card = st?.cards?.[cardId];
      const fromHand = Boolean(card && /^(hand-|zone-openhand-)/.test(card.zone || ""));
      const playPayOn = typeof root.isPlayPaymentEnabled === "function" && root.isPlayPaymentEnabled();
      if (fromHand && playPayOn && !root.__bsBypassPlayPayment && typeof root.promptCustomPlayPayment === "function" && baseCombineBrave) {
        return baseCombineBrave.apply(this, arguments);
      }
      return attachBraveV2(cardId, hostId);
    };
    root.combineBrave = wrappedCombineBrave;
    if (typeof combineBrave === "function") {
      try { combineBrave = wrappedCombineBrave; } catch (_e) {}
    }

    const baseReleaseBraves = typeof root.releaseBraves === "function" ? root.releaseBraves : null;
    const wrappedReleaseBraves = function (host) {
      if (isManualGateActive()) return baseReleaseBraves ? baseReleaseBraves.apply(this, arguments) : [];
      const st = getShellState();
      const hostId = typeof host === "string" ? host : host?.id;
      if (!st?.cards || !hostId) return [];
      const results = [];
      for (const c of Object.values(st.cards)) {
        if (!c) continue;
        if (c.braveHostId === hostId) {
          results.push(detachBraveV2(c.id, { keepCoresFromHost: true }));
        } else {
          if (c.leftHostId === hostId) results.push(detachBraveV2(c.id, { slot: "left" }));
          if (c.rightHostId === hostId) results.push(detachBraveV2(c.id, { slot: "right" }));
        }
      }
      return results;
    };
    root.releaseBraves = wrappedReleaseBraves;
    if (typeof releaseBraves === "function") {
      try { releaseBraves = wrappedReleaseBraves; } catch (_e) {}
    }

    // 10. Wire card:afterMove summon/deploy triggers (+ core placement before SBA) & clean up on reset
    if (root.BSHookRegistry && typeof root.BSHookRegistry.register === "function") {
      root.BSHookRegistry.register("card:afterMove", ({ id, card, prevZone, targetZone, options }) => {
        if (
          isManualGateActive() ||
          root.isSyncing ||
          options?.__v2Direct ||
          options?.skipSummonTrigger ||
          options?.__braveCombineHostId ||
          options?.__reviveSoulState ||
          options?.fromAdvent ||
          options?.fromManifest
        ) {
          return;
        }
        if (!card || card.zone !== targetZone || card.isFaceDown || card.isSoulState || card.braveHostId || card.adventHostId) {
          return;
        }
        const prev = String(prevZone || "");
        const dst = String(targetZone || "");
        const fromBoard = prev.startsWith("field-") || prev.startsWith("zone-god-");
        const toBoard = dst.startsWith("field-") || dst.startsWith("zone-god-");
        if (fromBoard || !toBoard || !/^(hand-|zone-openhand-|zone-trash-|zone-burst-|reveal-|deck-)/.test(prev)) {
          return;
        }

        const cat = root.catalogByNumber?.get(String(card.catalogNumber || "").trim().toUpperCase())
          || (typeof root.lookupCatalog === "function" ? root.lookupCatalog(card) : null);
        const cType = String(cat?.type || "").trim();
        if (/^magic$/i.test(cType)) return;

        const isNexusLike = dst.startsWith("zone-god-")
          || /nexus|創界神|ネクサス/i.test(cType)
          || (typeof root.isNexusCard === "function" && root.isNexusCard(card));

        const fireSummon = () => {
          const curSt = getShellState();
          const curCard = curSt?.cards?.[id];
          if (!curCard || !(curCard.zone?.startsWith("field-") || curCard.zone?.startsWith("zone-god-"))) return;
          summonOrDeployCard(id, {
            alreadyOnBoard: true,
            fromZone: parseShellZone(prev, curCard, curSt).zone,
            byEffect: Boolean(options?.byEffect),
            force: true
          });
        };

        if (!isNexusLike && dst.startsWith("field-") && typeof root.promptSummonCorePlacement === "function" && !root.__bsSandboxSilent) {
          root.promptSummonCorePlacement(id, fireSummon);
        } else {
          fireSummon();
        }
      }, { id: "v2Bridge:afterMoveSummon", priority: 60 });

      root.BSHookRegistry.register("reset:before", () => {
        BSUIBridge.resetBridgeState();
      }, { id: "v2Bridge:beforeReset", priority: 20 });
    }
  }

  // =========================================================================
  // Public API
  // =========================================================================
  const BSUIBridge = {
    version: "4.0.0",
    isManualGateActive,
    getLocalViewerRole,
    canLocalSeatAct,
    getV2Catalog: buildV2CatalogMap,
    invalidateCatalogCard,
    shellToV2State,
    applyV2StateToShell,
    getRedactedStateForViewer,
    buildOutboundSyncPatch,
    hydrateWireStateForViewer,
    handleRemotePayload,
    dispatch,
    submitPromptResolution,
    castMagicCard,
    notifyBurstEvent,
    activateBurstCard,
    activateMainStepEffect,
    activateGodActiveEffect,
    declareAttack,
    passFlash,
    skipFlash,
    declareBlock,
    declineBlockTakeLife,
    resolveBattleClash,
    adjustBattleLifeDamage,
    cancelActiveBattle,
    activateFlashEffect,
    renderBattleActionBarV2,
    setGamePhaseV2,
    endTurnV2,
    advanceNextPhaseOrEndTurnV2,
    triggerCardEffectsV2,
    summonOrDeployCard,
    leaveFieldCard,
    performAdventV2,
    executeManifestV2,
    turnCardV2,
    useGrandwalkerSkillV2,
    triggerGodOracleV2,
    resolveOracleMilledV2,
    executeGranReleaseV2,
    setMirageV2,
    setBurstV2,
    attachBraveV2,
    detachBraveV2,
    onManualModeChanged,
    getComputedBoard,
    getEffectiveCardStats,
    renderPromptOverlay,
    hidePromptOverlay,
    installShellHooks,
    getAuthoritativeState: () => _authoritativeV2State,
    setAuthoritativeState: (st) => { _authoritativeV2State = st || null; },
    getActiveRemotePrompt: () => _activeRemotePrompt,
    hasPendingPrompt: () => Boolean(_authoritativeV2State?.v2?.pendingPrompt || _activeRemotePrompt),
    resetBridgeState: () => {
      _authoritativeV2State = null;
      _activeRemotePrompt = null;
      _pendingOutboundPromptResponse = null;
      _lastHandledPromptResponseTs = 0;
      _pendingOutboundBattleCommand = null;
      _lastHandledBattleCommandTs = 0;
      _ownsAuthoritativeBattle = false;
      _battleAnimBusy = false;
      _v2SyncRevision = 0;
      _lastOutboundTs = 0;
      _v2CatalogCache.clear();
      hidePromptOverlay();
    }
  };

  root.BSTabletopPrimitives = BSTabletopPrimitives;
  root.BSUIBridge = BSUIBridge;

  // Auto-install shell hooks when loaded inside the browser page
  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", installShellHooks);
    } else {
      installShellHooks();
    }
  }
})(typeof window !== "undefined" ? window : globalThis);
