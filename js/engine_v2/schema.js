/**
 * Battle Spirits Engine v2 — Canonical Schema, Factories, and Validators.
 * Pure JS, zero DOM dependencies, strictly JSON-serializable.
 */

export const ENGINE_V2_SCHEMA_VERSION = 2;

export const COLORS = Object.freeze(["紅", "紫", "綠", "白", "黃", "藍"]);

export const CARD_TYPES = Object.freeze([
  "Spirit",
  "Ultimate",
  "Brave",
  "Nexus",
  "Grandwalker",
  "Magic",
  "ContractSpirit",
  "ContractNexus"
]);

export const ZONES = Object.freeze([
  "deck",
  "hand",
  "field",
  "god",
  "trash",
  "openhand",
  "burst",
  "mirage",
  "removed",
  "reveal"
]);

export const PHASES = Object.freeze([
  "start",
  "core",
  "draw",
  "refresh",
  "main",
  "attack",
  "end"
]);

export const EFFECT_KINDS = Object.freeze([
  "TRIGGERED",
  "CONTINUOUS",
  "REPLACEMENT",
  "INTERRUPT",
  "ADVENT_RULE",
  "MIRAGE_RULE"
]);

export const CONTROL_NODE_TYPES = Object.freeze([
  "SEQ",
  "IF",
  "PAY_THEN",
  "CHOOSE",
  "DERIVED_BARRIER",
  "TRAILING_MOD",
  "REPEAT",
  "PARAM_OVERRIDE"
]);

export const OP_TYPES = Object.freeze([
  "MOVE_CARDS",
  "MOVE_CORES",
  "SET_CARD_STATE",
  "ADD_MODIFIER",
  "MODIFY_COUNTER",
  "INVOKE_CARD_EFFECT",
  "MOVE_SOUL_CORE",
  "CONTROL_FLOW_PHASE",
  "GRAN_RELEASE",
  "ATTACH_CARD",
  "ACTIVATE_BURST",
  "BP_COMPARE",
  "CHANGE_SWAP",
  "REORDER_CARDS"
]);

export const LIFETIMES = Object.freeze([
  "event",
  "battle",
  "turn",
  "opp_turn_end",
  "opp_main_end",
  "own_next_start",
  "own_next_end",
  "permanent"
]);

export const LIFETIME_ALIASES = Object.freeze({
  event: "event",
  battle: "battle",
  turn: "turn",
  next_turn: "opp_turn_end",
  opp_turn_end: "opp_turn_end",
  until_opp_next_main_end: "opp_main_end",
  opp_main_end: "opp_main_end",
  until_next_own_start: "own_next_start",
  own_next_start: "own_next_start",
  until_next_own_end: "own_next_end",
  own_next_end: "own_next_end",
  permanent: "permanent"
});

export function normalizeLifetime(raw, fallback = "turn") {
  if (!raw) return fallback;
  return LIFETIME_ALIASES[raw] || fallback;
}

export const ATTACK_STEPS = Object.freeze([
  "ATTACK_DECLARE",
  "ATTACK_TRIGGERS",
  "FLASH_1",
  "BLOCK_DECLARE",
  "BLOCK_TRIGGERS",
  "FLASH_2",
  "BP_COMPARE",
  "BATTLE_END"
]);

export const ACTION_STATUSES = Object.freeze([
  "FULL",
  "PARTIAL",
  "NONE",
  "REPLACED",
  "CANCELLED",
  "PENDING_PROMPT"
]);

export const ALLOWED_EFFECT_KEYS = new Set([
  "id",
  "schemaVersion",
  "sourceSchema",
  "kind",
  "header",
  "text",
  "customEdited",
  "events",
  "replaceEvent",
  "minLv",
  "timing",
  "phaseOwner",
  "onlyPhase",
  "limit",
  "activation",
  "conditions",
  "targetQuery",
  "modifier",
  "adventSpec",
  "mirageSpec",
  "burstSpec",
  "accelSpec",
  "script"
]);

export function normalizeCardType(rawType, family = "", name = "") {
  const t = String(rawType || "").trim();
  const fam = String(family || "");
  const nm = String(name || "");
  if (t === "ContractSpirit" || t === "契約Spirit") return "ContractSpirit";
  if (t === "ContractNexus" || t === "契約Nexus") return "ContractNexus";
  if (t === "Grandwalker" || t === "創界神Nexus") return "Grandwalker";
  if (t === "Nexus" && (fam.includes("創界神") || nm.includes("創界神"))) return "Grandwalker";
  if (t === "Ultimate" || t === "究極體") return "Ultimate";
  if (t === "Brave") return "Brave";
  if (t === "Magic") return "Magic";
  if (t === "Nexus") return "Nexus";
  return "Spirit";
}

export function isGrandwalkerType(type, family = "", name = "") {
  const norm = normalizeCardType(type, family, name);
  return norm === "Grandwalker" || (norm === "ContractNexus" && (String(family).includes("創界神") || String(name).includes("創界神")));
}

export function isNexusLikeType(type) {
  return type === "Nexus" || type === "Grandwalker" || type === "ContractNexus";
}

export function isSpiritLikeType(type) {
  return type === "Spirit" || type === "ContractSpirit";
}

export function createPlayerState(id) {
  return {
    id,
    life: 5,
    reserve: 3,
    trashCores: 0,
    count: 0,
    soulCoreZone: "reserve", // "reserve" | "trash" | "card:<cardId>" | "removed"
    burstCardId: null,
    mirageCardId: null
  };
}

export function createCardInstance({
  id,
  catalogNumber,
  owner = "p1",
  controller = null,
  zone = "field",
  cores = 0,
  hasSoulCore = false,
  exhausted = false,
  heavyExhausted = false,
  faceDown = false,
  side = "A",
  isSoulState = false,
  braveHostId = null,
  braveSlot = null,
  leftHostId = null,
  rightHostId = null,
  adventHostId = null,
  underCardIds = [],
  bSideCatalogNumber = null
}) {
  return {
    id,
    catalogNumber,
    bSideCatalogNumber,
    owner,
    controller: controller || owner,
    zone,
    cores,
    hasSoulCore: Boolean(hasSoulCore),
    exhausted: Boolean(exhausted),
    heavyExhausted: Boolean(heavyExhausted),
    faceDown: Boolean(faceDown),
    side: side === "B" ? "B" : "A",
    isSoulState: Boolean(isSoulState),
    braveHostId,
    braveSlot,
    leftHostId,
    rightHostId,
    adventHostId,
    underCardIds: Array.isArray(underCardIds) ? underCardIds.slice() : []
  };
}

export function createEmptyGameState(opts = {}) {
  const activePlayer = opts.activePlayer || "p1";
  return {
    turn: opts.turn ?? 1,
    activePlayer,
    phase: opts.phase || "main",
    players: {
      p1: createPlayerState("p1"),
      p2: createPlayerState("p2")
    },
    cards: {},
    v2: {
      schemaVersion: ENGINE_V2_SCHEMA_VERSION,
      nextEventId: 1,
      nextModId: 1,
      nextPromptId: 1,
      standby: {
        leaving: []
      },
      triggerFrames: [],
      pendingPrompt: null,
      modifiers: [],
      replacedEventIds: [],
      usage: {
        turn: {},
        phase: {},
        game: {}
      },
      tenseiUsedTurn: {},
      activeBattle: null,
      eventLog: []
    }
  };
}

export function createActionOutcome({
  status = "NONE",
  requestedCount = 0,
  actualCount = 0,
  affectedIds = [],
  replacedIds = [],
  prompt = null
} = {}) {
  return {
    status,
    requestedCount,
    actualCount,
    affectedIds: affectedIds.slice(),
    replacedIds: replacedIds.slice(),
    prompt
  };
}

function validateScriptNode(node, path, errors) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    node.forEach((item, i) => validateScriptNode(item, `${path}[${i}]`, errors));
    return;
  }
  if (node.type) {
    if (!CONTROL_NODE_TYPES.includes(node.type)) {
      errors.push(`${path}: unknown control node type "${node.type}"`);
    }
    if (node.nodes) validateScriptNode(node.nodes, `${path}.nodes`, errors);
    if (node.then) validateScriptNode(node.then, `${path}.then`, errors);
    if (node.else) validateScriptNode(node.else, `${path}.else`, errors);
    if (node.cost) validateScriptNode(node.cost, `${path}.cost`, errors);
    if (node.options) validateScriptNode(node.options, `${path}.options`, errors);
    if (node.body) validateScriptNode(node.body, `${path}.body`, errors);
    if (node.before) validateScriptNode(node.before, `${path}.before`, errors);
    if (node.after) validateScriptNode(node.after, `${path}.after`, errors);
    return;
  }
  if (node.op) {
    if (!OP_TYPES.includes(node.op)) {
      errors.push(`${path}: unknown op "${node.op}"`);
    }
    if (node.lifetime && !LIFETIMES.includes(node.lifetime)) {
      errors.push(`${path}: unknown lifetime "${node.lifetime}"`);
    }
    if (node.then) validateScriptNode(node.then, `${path}.then`, errors);
    if (node.onSuccess) validateScriptNode(node.onSuccess, `${path}.onSuccess`, errors);
  }
}

export function validateV2Effect(effect, index = 0) {
  const errors = [];
  const prefix = `effects[${index}]`;
  if (!effect || typeof effect !== "object") {
    return { valid: false, errors: [`${prefix}: must be an object`] };
  }
  for (const key of Object.keys(effect)) {
    if (!ALLOWED_EFFECT_KEYS.has(key)) {
      errors.push(`${prefix}: unknown key "${key}"`);
    }
  }
  if (effect.schemaVersion !== ENGINE_V2_SCHEMA_VERSION) {
    errors.push(`${prefix}: schemaVersion must be ${ENGINE_V2_SCHEMA_VERSION}`);
  }
  if (!EFFECT_KINDS.includes(effect.kind)) {
    errors.push(`${prefix}: invalid kind "${effect.kind}"`);
  }
  if (effect.limit && typeof effect.limit !== "object") {
    errors.push(`${prefix}: limit must be an object`);
  }
  if (effect.script) {
    validateScriptNode(effect.script, `${prefix}.script`, errors);
  }
  return { valid: errors.length === 0, errors };
}

export function validateV2Card(card) {
  const errors = [];
  if (!card || typeof card !== "object") {
    return { valid: false, errors: ["card must be an object"] };
  }
  if (!card.number) errors.push("card.number is required");
  if (!card.name) errors.push("card.name is required");
  if (!CARD_TYPES.includes(card.type)) {
    errors.push(`card.type invalid: "${card.type}"`);
  }
  if (card.schemaVersion !== ENGINE_V2_SCHEMA_VERSION) {
    errors.push(`card.schemaVersion must be ${ENGINE_V2_SCHEMA_VERSION}`);
  }
  if (!Array.isArray(card.effects) || card.effects.length === 0) {
    errors.push("card.effects must be a non-empty array");
  } else {
    card.effects.forEach((ef, i) => {
      const res = validateV2Effect(ef, i);
      if (!res.valid) errors.push(...res.errors);
    });
  }
  return { valid: errors.length === 0, errors };
}

export function validateGameState(state) {
  const errors = [];
  if (!state || typeof state !== "object") return { valid: false, errors: ["state must be an object"] };
  if (!state.players?.p1 || !state.players?.p2) errors.push("state.players.p1 and p2 are required");
  if (!state.v2 || state.v2.schemaVersion !== ENGINE_V2_SCHEMA_VERSION) {
    errors.push(`state.v2.schemaVersion must be ${ENGINE_V2_SCHEMA_VERSION}`);
  }
  if (!Array.isArray(state.v2?.standby?.leaving)) errors.push("state.v2.standby.leaving must be an array");
  if (!Array.isArray(state.v2?.triggerFrames)) errors.push("state.v2.triggerFrames must be an array");
  if (!Array.isArray(state.v2?.modifiers)) errors.push("state.v2.modifiers must be an array");
  return { valid: errors.length === 0, errors };
}
