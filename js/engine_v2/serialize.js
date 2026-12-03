/**
 * Battle Spirits Engine v2 — Single Canonical Serialization Layer.
 * Guarantees 100% lossless JSON round-trip for Firebase sync & conflict-merge.
 */

import { ENGINE_V2_SCHEMA_VERSION, createEmptyGameState, validateGameState } from "./schema.js";

function deepCloneJson(value) {
  return JSON.parse(JSON.stringify(value));
}

export function serializeEngineState(state) {
  const check = validateGameState(state);
  if (!check.valid) {
    throw new Error(`Cannot serialize invalid v2 GameState: ${check.errors.join("; ")}`);
  }
  const cloned = deepCloneJson(state);
  cloned.v2.schemaVersion = ENGINE_V2_SCHEMA_VERSION;
  return cloned;
}

export function hydrateEngineState(raw) {
  const parsed = typeof raw === "string" ? JSON.parse(raw) : deepCloneJson(raw);
  if (!parsed || typeof parsed !== "object") {
    throw new Error("hydrateEngineState: input must be an object or JSON string");
  }
  const base = createEmptyGameState({
    turn: parsed.turn ?? 1,
    activePlayer: parsed.activePlayer || "p1",
    phase: parsed.phase || "main"
  });

  if (parsed.players?.p1) Object.assign(base.players.p1, parsed.players.p1);
  if (parsed.players?.p2) Object.assign(base.players.p2, parsed.players.p2);
  base.cards = parsed.cards && typeof parsed.cards === "object" ? parsed.cards : {};

  const v2In = parsed.v2 || {};
  base.v2 = {
    schemaVersion: ENGINE_V2_SCHEMA_VERSION,
    nextEventId: Number.isInteger(v2In.nextEventId) ? v2In.nextEventId : 1,
    nextModId: Number.isInteger(v2In.nextModId) ? v2In.nextModId : 1,
    nextPromptId: Number.isInteger(v2In.nextPromptId) ? v2In.nextPromptId : 1,
    standby: {
      leaving: Array.isArray(v2In.standby?.leaving) ? v2In.standby.leaving : []
    },
    triggerFrames: Array.isArray(v2In.triggerFrames) ? v2In.triggerFrames : [],
    pendingPrompt: v2In.pendingPrompt ?? null,
    modifiers: Array.isArray(v2In.modifiers) ? v2In.modifiers : [],
    replacedEventIds: Array.isArray(v2In.replacedEventIds) ? v2In.replacedEventIds : [],
    usage: {
      turn: v2In.usage?.turn && typeof v2In.usage.turn === "object" ? v2In.usage.turn : {},
      phase: v2In.usage?.phase && typeof v2In.usage.phase === "object" ? v2In.usage.phase : {},
      game: v2In.usage?.game && typeof v2In.usage.game === "object" ? v2In.usage.game : {}
    },
    tenseiUsedTurn: v2In.tenseiUsedTurn && typeof v2In.tenseiUsedTurn === "object" ? v2In.tenseiUsedTurn : {},
    activeBattle: v2In.activeBattle ?? null,
    eventLog: Array.isArray(v2In.eventLog) ? v2In.eventLog : []
  };

  return base;
}

/**
 * Produce a privacy-safe projection of GameState for a specific viewer ("p1" | "p2" | "spectator").
 * Masks opponent's (or both players' for spectator) hidden hand, face-down burst, deck cards,
 * and blind_shuffled / owner_only prompt internals.
 */
export function redactStateForPlayer(state, viewerPlayer) {
  const cloned = serializeEngineState(state);
  const isPlayerSeat = viewerPlayer === "p1" || viewerPlayer === "p2";
  const opp = viewerPlayer === "p1" ? "p2" : (viewerPlayer === "p2" ? "p1" : null);

  for (const [id, inst] of Object.entries(cloned.cards || {})) {
    const isHiddenHand = inst.zone === "hand" && (!isPlayerSeat || inst.owner === opp);
    const isFaceDownBurst = inst.zone === "burst" && inst.faceDown && (!isPlayerSeat || inst.owner === opp);
    const isHiddenDeck = inst.zone === "deck";
    if (isHiddenHand || isFaceDownBurst || isHiddenDeck) {
      cloned.cards[id] = {
        ...inst,
        catalogNumber: "__HIDDEN__",
        bSideCatalogNumber: null
      };
    }
  }

  if (cloned.v2?.pendingPrompt) {
    const p = cloned.v2.pendingPrompt;
    if (p.visibility === "blind_shuffled") {
      // Ensure candidates contain no cardId/name and strip continuation internals from viewer payload
      p.candidates = (p.candidates || []).map((c, idx) => ({
        slotIndex: c.slotIndex ?? idx,
        owner: c.owner,
        hidden: true
      }));
      delete p.continuation;
    } else if (p.visibility === "owner_only" && (!isPlayerSeat || p.player !== viewerPlayer)) {
      p.candidates = (p.candidates || []).map((c, idx) => ({
        slotIndex: idx,
        owner: p.player,
        hidden: true
      }));
      if (Array.isArray(p.cards)) {
        p.cards = p.cards.map((_, idx) => ({ slotIndex: idx, hidden: true }));
      }
      if (p.type === "DECLARE_BURST") {
        delete p.cardId;
        delete p.cardName;
        delete p.header;
      }
      delete p.continuation;
    }
  }

  return cloned;
}

export function toFirebaseStateJson(state) {
  return JSON.stringify(serializeEngineState(state));
}

export function fromFirebaseStateJson(stateJson) {
  return hydrateEngineState(stateJson);
}
