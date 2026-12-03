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
    return root.gameState || null;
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

    // Cards
    for (const [id, c] of Object.entries(st.cards || {})) {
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

      const inst = eng.createCardInstance({
        id,
        catalogNumber,
        bSideCatalogNumber,
        owner,
        controller,
        zone,
        cores: Number(c.cores || 0),
        hasSoulCore,
        exhausted: ((Number(c.rotation || 0) % 360) + 360) % 360 !== 0,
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
      v2State.v2.activeBattle = {
        attackerId: ab.attackerId,
        attackerOwner: ab.attackerOwner === "p2" ? "p2" : "p1",
        defenderOwner: ab.defenderOwner === "p2" ? "p2" : "p1",
        blockerId: ab.blockerId || null,
        wasBlocked: Boolean(ab.blockerId || ab.status === "BLOCKED"),
        step: ab.step || (ab.status === "BLOCKED" ? "FLASH_2" : "FLASH_1"),
        flashPriority: ab.flashTurn || ab.defenderOwner || (ab.attackerOwner === "p1" ? "p2" : "p1"),
        consecutivePasses: Number(ab.flashPassedCount || 0),
        lifeDamageOverride: ab.lifeDamageCustom ? Number(ab.lifeDamage || 0) : null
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
    for (const [id, inst] of Object.entries(v2Cards)) {
      const existing = st.cards[id];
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
        existing.rotation = inst.exhausted ? 90 : 0;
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
        }
      } else {
        st.cards[id] = {
          id,
          owner,
          zone: targetShellZone,
          x: 0,
          y: 0,
          rotation: inst.exhausted ? 90 : 0,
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
          imgBase64: (nextCatalogNum && root.catalogByNumber?.get(nextCatalogNum)?.image) || ""
        };
      }
    }

    // Sync activeBattle back to shell
    const vb = v2State.v2?.activeBattle || null;
    if (vb && vb.attackerId && st.cards[vb.attackerId]) {
      st.activeBattle = {
        attackerId: vb.attackerId,
        attackerOwner: vb.attackerOwner,
        defenderOwner: vb.defenderOwner,
        blockerId: vb.blockerId || null,
        status: vb.blockerId ? "BLOCKED" : "DECLARE",
        step: vb.step,
        flashTurn: vb.flashPriority || null,
        flashPassedCount: Number(vb.consecutivePasses || 0),
        lifeDamage: vb.lifeDamageOverride != null ? vb.lifeDamageOverride : (st.activeBattle?.lifeDamage ?? 1),
        lifeDamageCustom: vb.lifeDamageOverride != null
      };
      for (const c of Object.values(st.cards)) {
        if (!c) continue;
        if (c.id === vb.attackerId) c.battleState = "attacking";
        else if (vb.blockerId && c.id === vb.blockerId) c.battleState = "blocking";
        else if (c.battleState) c.battleState = "";
      }
    } else if (!vb && st.activeBattle && !opts.preserveShellBattle) {
      for (const c of Object.values(st.cards)) {
        if (c && c.battleState) c.battleState = "";
      }
      st.activeBattle = null;
    }

    // Persist v2 runtime sub-object on shell state (for inspection & local continuity)
    st.v2Engine = JSON.parse(JSON.stringify(v2State.v2));
    st.v2Engine.mirageCardIds = {
      p1: v2State.players.p1.mirageCardId || null,
      p2: v2State.players.p2.mirageCardId || null
    };

    if (!opts.skipDOMRefresh && typeof root.updateAllUI === "function") {
      root.updateAllUI();
    }
    return st;
  }

  // =========================================================================
  // Privacy-Safe Multiplayer Sync + Cross-Client RESOLVE_PROMPT
  // =========================================================================
  let _authoritativeV2State = null; // Held ONLY in local memory (never emitted unredacted!)
  let _activeRemotePrompt = null;   // Redacted prompt received from remote peer
  let _lastHandledPromptResponseTs = 0;
  let _pendingOutboundPromptResponse = null;
  let _v2SyncRevision = 0;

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
        v2PromptResponse: null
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
        player: rawPrompt.player,
        visibility: rawPrompt.visibility || "public",
        count: rawPrompt.count ?? 1,
        optional: Boolean(rawPrompt.optional),
        tier: rawPrompt.tier || null,
        text: rawPrompt.text || "",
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
      } else {
        // Public prompt (ORDER_TRIGGERS / DECLARE_BURST / CHOOSE_OPTION / field SELECT_CARDS)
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

    return {
      v2ManualBypass: false,
      v2Revision: _v2SyncRevision,
      v2SharedState: wireState,
      v2PromptHeader: promptHeader,
      v2PromptResponse: responseToSend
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
        if (!opts.skipBroadcast && typeof root.updateRoomState === "function") {
          root.updateRoomState();
        }
        return { handled: true, resolvedRemotePrompt: true, outcome, v2State: _authoritativeV2State };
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

        // If no local authoritative prompt is pending, keep v2Engine runtime synced
        if (!_authoritativeV2State?.v2?.pendingPrompt) {
          _authoritativeV2State = viewerState.v2?.pendingPrompt?.continuation ? viewerState : null;
          st.v2Engine = JSON.parse(JSON.stringify(viewerState.v2));
        }

        renderPromptOverlay(st, viewerRole);
        return { handled: true, viewerState, activePrompt: _activeRemotePrompt };
      }
    }

    return { handled: false };
  }

  // =========================================================================
  // Single-Gate Dispatch Entry Point
  // =========================================================================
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

    const outcome = eng.EngineV2.dispatch(v2State, command, catalog);

    // Keep authoritative v2State in local memory while a prompt is active (or after mutation)
    _authoritativeV2State = v2State;
    _activeRemotePrompt = v2State.v2.pendingPrompt ? null : null;

    applyV2StateToShell(v2State, st, { skipDOMRefresh: opts.skipDOMRefresh });
    renderPromptOverlay(st, opts.viewerRole || getLocalViewerRole(st));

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
    if (localPrompt && (localPrompt.continuation || localPrompt.type === "ORDER_TRIGGERS" || localPrompt.type === "DECLARE_BURST")) {
      const res = dispatch(resolveCmd, { ...opts, reuseAuthoritative: true });
      return { ...res, mode: "local_authoritative" };
    }

    // Case B: Remote redacted prompt (no continuation on this client) -> transmit RESOLVE_PROMPT intent!
    _pendingOutboundPromptResponse = {
      promptId: prompt.promptId,
      responder: viewerRole === "p1" || viewerRole === "p2" ? viewerRole : prompt.player,
      command: resolveCmd,
      ts: Date.now()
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
      _authoritativeV2State = null;
      _activeRemotePrompt = null;
      _pendingOutboundPromptResponse = null;
      if (st?.v2Engine) {
        st.v2Engine.pendingPrompt = null;
        st.v2Engine.triggerFrames = [];
        st.v2Engine.standby = { leaving: [] };
        st.v2Engine.activeBattle = null;
        st.v2Engine.modifiers = [];
        st.v2Engine.replacedEventIds = [];
      }
      hidePromptOverlay();
    } else if (st) {
      renderPromptOverlay(st, getLocalViewerRole(st));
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
    const v2State = _authoritativeV2State || shellToV2State(st);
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
      "bottom:clamp(14px, 4vh, 34px)",
      "transform:translateX(-50%)",
      "z-index:12550",
      "width:min(620px, 94vw)",
      "max-height:76dvh",
      "overflow-y:auto",
      "background:linear-gradient(180deg, rgba(18,14,11,0.92) 0%, rgba(10,9,8,0.96) 100%)",
      "backdrop-filter:blur(10px)",
      "-webkit-backdrop-filter:blur(10px)",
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
      SELECT_CARDS: prompt.visibility === "blind_shuffled" ? "🃏 盲選對手手牌" : "🎯 選擇目標卡牌",
      CHOOSE_OPTION: "🔀 選擇效果分支",
      ORDER_TRIGGERS: "⚡ 同時觸發排程（回合玩家優先）",
      DECLARE_BURST: "💥 爆裂（Burst）優先宣告視窗"
    };
    title.textContent = `${typeLabels[prompt.type] || "⚡ 規則決策"} · ${String(prompt.player || "").toUpperCase()}`;
    header.appendChild(title);
    host.appendChild(header);

    if (prompt.text) {
      const desc = document.createElement("div");
      desc.style.cssText = "font-size:12px;color:#e7dfd3;margin-bottom:10px;line-height:1.45";
      desc.textContent = prompt.text;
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

    if (prompt.type === "DECLARE_BURST") {
      body.appendChild(makeBtn("💥 宣告發動爆裂", () => submitPromptResolution({ activate: true }), "gold"));
      body.appendChild(makeBtn("跳過（維持覆蓋）", () => submitPromptResolution({ activate: false }), "dark"));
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
        lbl.textContent = `${tr.optional ? "[可選]" : "[強制]"} ${tr.header || tr.triggerId}`;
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
      const maxCount = Math.max(1, Number(prompt.count || 1));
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
          : `${cat?.name || localCard?.catalogNumber || cid || `#${idx + 1}`}`;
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
        grid.appendChild(btn);
      });
      body.appendChild(grid);

      const foot = document.createElement("div");
      foot.style.cssText = "display:flex;gap:8px;width:100%;margin-top:6px;justify-content:flex-end";
      foot.appendChild(makeBtn(`確認選擇 (${maxCount})`, () => {
        if (isBlind) {
          if (selectedSlots.size === 0 && !prompt.optional) return;
          submitPromptResolution({ slotIndices: [...selectedSlots] });
        } else {
          if (selectedIds.size === 0 && !prompt.optional) return;
          submitPromptResolution({ cardIds: [...selectedIds] });
        }
      }, "gold"));
      if (prompt.optional) {
        foot.appendChild(makeBtn("取消", () => submitPromptResolution({ cancelled: true }), "danger"));
      }
      body.appendChild(foot);
    }

    host.appendChild(body);
    host.classList.remove("hidden");
  }

  // =========================================================================
  // Non-Destructive Shell Hook Installation (Firebase Sync + Manual Gate + Battle)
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
          // Ensure Twin-Brave leftHostId/rightHostId are preserved on shell cards too
          if (Array.isArray(payload.cards) && root.gameState?.cards) {
            payload.cards.forEach(c => {
              const local = root.gameState.cards[c.id];
              if (local) {
                if (local.leftHostId) c.leftHostId = local.leftHostId;
                if (local.rightHostId) c.rightHostId = local.rightHostId;
                if (local.v2IsMirage) c.v2IsMirage = true;
              }
            });
          }
          const patch = buildOutboundSyncPatch(root.gameState);
          if (patch) Object.assign(payload, patch);
        }
        return payload;
      };
      root.buildStatePayload = wrappedBuild;
      if (typeof buildStatePayload === "function") {
        try { buildStatePayload = wrappedBuild; } catch (_e) {}
      }
    }

    // 2. Hook window.applyGameState to apply incoming redacted v2 state & cross-client RESOLVE_PROMPT
    if (typeof root.applyGameState === "function") {
      const baseApply = root.applyGameState;
      root.applyGameState = function (state) {
        baseApply.apply(this, arguments);
        if (Array.isArray(state?.cards) && root.gameState?.cards) {
          state.cards.forEach(c => {
            const local = root.gameState.cards[c.id];
            if (local) {
              local.leftHostId = c.leftHostId || null;
              local.rightHostId = c.rightHostId || null;
              local.v2IsMirage = Boolean(c.v2IsMirage);
            }
          });
        }
        handleRemotePayload(state, root.gameState);
      };
    }

    // 3. Hook setFullManualMode to guarantee clean single-gate purge when entering manual mode
    if (typeof root.setFullManualMode === "function") {
      const baseSetManual = root.setFullManualMode;
      root.setFullManualMode = function (enabled, opts) {
        const res = baseSetManual.apply(this, arguments);
        onManualModeChanged(Boolean(res));
        return res;
      };
    }
  }

  // =========================================================================
  // Public API
  // =========================================================================
  const BSUIBridge = {
    version: "3.0.0",
    isManualGateActive,
    getLocalViewerRole,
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
    onManualModeChanged,
    getComputedBoard,
    getEffectiveCardStats,
    renderPromptOverlay,
    hidePromptOverlay,
    installShellHooks,
    getAuthoritativeState: () => _authoritativeV2State,
    setAuthoritativeState: (st) => { _authoritativeV2State = st || null; },
    getActiveRemotePrompt: () => _activeRemotePrompt,
    resetBridgeState: () => {
      _authoritativeV2State = null;
      _activeRemotePrompt = null;
      _pendingOutboundPromptResponse = null;
      _lastHandledPromptResponseTs = 0;
      _v2SyncRevision = 0;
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
