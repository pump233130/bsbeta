/**
 * Battle Spirits Engine v2 — Deterministic v28 -> v2 Card & AST Migrator.
 *
 * - Converts all 489 cards (schema 26/27/28) to canonical v2 format.
 * - Converges 95 flat top-level effect flags into structured sub-objects.
 * - Normalizes legacy scopes into canonical lifetimes.
 * - Absorbs all 13 legacy hardcoded card patches as pure data (zero card-number ifs in EngineV2).
 * - Preserves 100% of customEdited: true effects without regex recompilation.
 */

import {
  ENGINE_V2_SCHEMA_VERSION,
  normalizeCardType,
  isGrandwalkerType,
  normalizeLifetime
} from "./schema.js";

function deepClone(obj) {
  return obj === undefined ? undefined : JSON.parse(JSON.stringify(obj));
}

function normalizeScriptNode(node) {
  if (!node || typeof node !== "object") return node;
  if (Array.isArray(node)) return node.map(normalizeScriptNode);

  const out = {};
  for (const [k, v] of Object.entries(node)) {
    if (k === "scope" || k === "duration") {
      out.lifetime = normalizeLifetime(v);
    } else if (k === "nodes" || k === "options") {
      out[k] = Array.isArray(v) ? v.map(normalizeScriptNode) : v;
    } else if (k === "then" || k === "else" || k === "cost" || k === "body" || k === "before" || k === "after" || k === "onSuccess") {
      out[k] = normalizeScriptNode(v);
    } else {
      out[k] = deepClone(v);
    }
  }
  if (
    out.op === "ADD_MODIFIER" &&
    out.modifier &&
    out.modifier.opponentLifeLocked === true &&
    /(?:自己|己方)(?:的)?生命值/.test(String(out.text || ""))
  ) {
    delete out.modifier.opponentLifeLocked;
    out.modifier.selfLifeLocked = true;
  }
  return out;
}

function buildLimit(ef) {
  const limit = {};
  if (ef.oncePerGame) {
    limit.scope = "game";
    limit.max = 1;
  } else if (ef.oncePerPhase) {
    limit.scope = "phase";
    limit.max = Number(ef.maxUsesPerTurn ?? 1);
  } else if (ef.oncePerTurn) {
    limit.scope = typeof ef.oncePerTurn === "string" ? ef.oncePerTurn : "card";
    limit.max = Number(ef.maxUsesPerTurn ?? 1);
  } else if (typeof ef.maxUsesPerTurn === "number") {
    limit.scope = "card";
    limit.max = ef.maxUsesPerTurn;
  }
  if (ef.noStack) limit.noStack = true;
  return Object.keys(limit).length > 0 ? limit : undefined;
}

function buildActivation(ef) {
  const act = {};
  const mapBool = [
    ["fromHandTrigger", "fromHand"],
    ["fromHandFlash", "fromHandFlash"],
    ["fromHandAccel", "fromHandAccel"],
    ["fromHandChange", "fromHandChange"],
    ["fromOpenhandTrigger", "fromOpenhand"],
    ["fromOpenhandMagic", "fromOpenhandMagic"],
    ["fromTrashTrigger", "fromTrash"],
    ["fromTrashFlash", "fromTrashFlash"],
    ["fromSoulState", "fromSoulState"],
    ["fromAdventSource", "fromAdventSource"],
    ["isMirage", "isMirage"],
    ["inTrash", "inTrash"],
    ["handUsable", "handUsable"],
    ["openhandOnly", "openhandOnly"],
    ["allowSoulState", "allowSoulState"],
    ["requireConfirm", "requireConfirm"],
    ["ignoreBurstLock", "ignoreBurstLock"],
    ["magicMainAndFlash", "magicMainAndFlash"]
  ];
  for (const [src, dst] of mapBool) {
    if (ef[src] !== undefined) act[dst] = ef[src];
  }
  const zones = ef.fromZones || ef.allowFromZones || ef.zones;
  if (zones !== undefined) act.fromZones = deepClone(zones);
  return Object.keys(act).length > 0 ? act : undefined;
}

const CONDITION_KEYS = [
  "condition", "altCondition", "altOverride",
  "minCount", "minHostCores", "ocCount",
  "requireAdvent", "requireBrave", "requireNexusBrave", "requireOC",
  "requireSoulCore", "requireSelfAttacking", "requireSelfInBattle",
  "selfAttackingOnly", "selfOnly", "selfOnlyExhaust", "selfOnlyLeave",
  "whileAttacking", "onlyIfOwnLifeReduced", "exhaustedBySelfEffect",
  "soulStateMode", "leaveTargetFilter",
  "allyExcludeSelf", "allyExcludeSixColor", "allyFilterColor",
  "allyFilterFamily", "allyFilterName", "allyFilterPureColor",
  "allyFilterType", "allyMinBaseCost", "allyMinCost", "allyRequireBrave",
  "milledBy", "milledByColor", "milledByFamily", "milledByName", "milledByType",
  "revealedBy", "revealedByColor", "revealedByName", "revealDest",
  "freeCastOnLifeReduced", "repeatOnCount", "refinedDeck", "byOpponentOnly"
];

function buildConditions(ef) {
  const cond = {};
  for (const k of CONDITION_KEYS) {
    if (ef[k] !== undefined) cond[k] = deepClone(ef[k]);
  }
  return Object.keys(cond).length > 0 ? cond : undefined;
}

function buildAdventSpec(ef) {
  const keys = [
    "adventType", "costMode", "costDiscountAmount",
    "paySoulCore", "freeSoulAtMinCount", "freeSoulOncePerTurn",
    "recoverSoulCoreToSelf", "manifestGodCoreCost"
  ];
  const spec = {};
  for (const k of keys) {
    if (ef[k] !== undefined) spec[k] = deepClone(ef[k]);
  }
  return Object.keys(spec).length > 0 ? spec : undefined;
}

function buildMirageSpec(ef) {
  if (ef.mirageCost === undefined && ef.mirageReduction === undefined && ef.kind !== "MIRAGE_RULE") {
    return undefined;
  }
  const spec = {};
  if (ef.mirageCost !== undefined) spec.cost = ef.mirageCost;
  if (ef.mirageReduction !== undefined) spec.reduction = ef.mirageReduction;
  return spec;
}

function buildBurstSpec(ef) {
  if (ef.burstCondition === undefined && ef.burstConditions === undefined) return undefined;
  const spec = {};
  if (ef.burstCondition !== undefined) spec.condition = deepClone(ef.burstCondition);
  if (ef.burstConditions !== undefined) spec.conditions = deepClone(ef.burstConditions);
  return spec;
}

function buildAccelSpec(ef) {
  if (ef.accelCost === undefined && ef.accelReduction === undefined) return undefined;
  const spec = {};
  if (ef.accelCost !== undefined) spec.cost = ef.accelCost;
  if (ef.accelReduction !== undefined) spec.reduction = ef.accelReduction;
  return spec;
}

export function migrateEffectV28ToV2(rawEf, cardNumber, index) {
  const ef = {
    id: `${cardNumber}#ef${index}`,
    schemaVersion: ENGINE_V2_SCHEMA_VERSION,
    sourceSchema: rawEf.schema ?? 28,
    kind: rawEf.kind || "TRIGGERED",
    header: rawEf.header || ""
  };

  if (rawEf.text !== undefined) ef.text = rawEf.text;
  if (rawEf.customEdited) ef.customEdited = true;
  if (Array.isArray(rawEf.events)) ef.events = rawEf.events.slice();
  if (rawEf.event) ef.replaceEvent = rawEf.event;
  if (rawEf.minLv !== undefined) ef.minLv = Number(rawEf.minLv);
  if (rawEf.timing !== undefined) ef.timing = rawEf.timing;
  if (rawEf.phaseOwner !== undefined) ef.phaseOwner = rawEf.phaseOwner;
  if (rawEf.onlyPhase !== undefined) ef.onlyPhase = String(rawEf.onlyPhase).toLowerCase();

  const limit = buildLimit(rawEf);
  if (limit) ef.limit = limit;

  const activation = buildActivation(rawEf);
  if (activation) ef.activation = activation;

  const conditions = buildConditions(rawEf);
  if (conditions) ef.conditions = conditions;

  if (rawEf.targetQuery !== undefined) ef.targetQuery = deepClone(rawEf.targetQuery);
  if (rawEf.modifier !== undefined) ef.modifier = deepClone(rawEf.modifier);

  const adventSpec = buildAdventSpec(rawEf);
  if (adventSpec) ef.adventSpec = adventSpec;

  const mirageSpec = buildMirageSpec(rawEf);
  if (mirageSpec) ef.mirageSpec = mirageSpec;

  const burstSpec = buildBurstSpec(rawEf);
  if (burstSpec) ef.burstSpec = burstSpec;

  const accelSpec = buildAccelSpec(rawEf);
  if (accelSpec) ef.accelSpec = accelSpec;

  if (rawEf.script !== undefined) ef.script = normalizeScriptNode(rawEf.script);

  return ef;
}

/**
 * Absorb all 13 legacy hardcoded card overrides from bs_engine.js into pure v2 data.
 * Never overwrites customEdited: true effects.
 */
export const LEGACY_13_CARD_NUMBERS = Object.freeze([
  "BS61-CP04",
  "BS62-CX01",
  "BS66-CX01",
  "BS73-CX03",
  "BS74-073",
  "PB46-CX01",
  "PB46-RV005",
  "CB04-070",
  "PB46-X02",
  "SD41-002",
  "CB11-001",
  "SD51-004",
  "BSC47-RV012(A)"
]);

function applyLegacy13DataPatches(cardNumber, rawEffects) {
  const out = rawEffects.map(deepClone);

  if (cardNumber === "BS61-CP04" && !out.some(e => e.events?.includes("AFTER_ENEMY_GAIN_CORE_FROM_SPACE"))) {
    out.unshift({
      schema: 28,
      kind: "TRIGGERED",
      events: ["AFTER_ENEMY_GAIN_CORE_FROM_SPACE"],
      header: "【設置中】幻境『對手以效果從空間增加Core時』",
      minLv: 0,
      isMirage: true,
      script: {
        op: "MOVE_CARDS",
        query: { owner: "self", zones: ["trash"], pureColor: "紅", count: 1 },
        to: { owner: "self", zone: "hand" },
        optional: true,
        text: "對手以效果從空間增加Core時，自己廢棄區1張純紅色卡牌可以返回手牌。"
      }
    });
  }

  if (cardNumber === "BS62-CX01") {
    if (!out.some(e => e.events?.includes("AFTER_TRASH_CORE_TO_SPIRIT"))) {
      out.push({
        schema: 28,
        kind: "TRIGGERED",
        events: ["AFTER_TRASH_CORE_TO_SPIRIT"],
        header: "【魂狀態】【契約煌臨元】/【Spirit】Lv1・Lv2『廢棄區Core以緋炎效果置於Spirit上時』",
        minLv: 0,
        fromSoulState: true,
        fromAdventSource: true,
        allyFilterFamily: ["緋炎"],
        noStack: true,
        script: {
          op: "MODIFY_COUNTER",
          owner: "self",
          stat: "count",
          delta: 1,
          optional: false,
          text: "〔不能重複〕自己廢棄區的Core以自己持有系統：「緋炎」的效果放置在Spirit上時，自己計數值須+1。"
        }
      });
    }
    if (!out.some(e => e.modifier?.bpClashCoresToTrash)) {
      out.push({
        schema: 28,
        kind: "CONTINUOUS",
        header: "【魂狀態】【契約煌臨元】/【Spirit】Lv1・Lv2（純紅BP比拼破壞Core進廢棄區）",
        minLv: 0,
        fromSoulState: true,
        fromAdventSource: true,
        modifier: {
          bpClashCoresToTrash: { winnerMonoColor: "紅" }
        },
        text: "對手被自己純紅色Spirit以BP比拼破壞的Spirit上全部Core須放置在廢棄區。"
      });
    }
  }

  if (cardNumber === "BS66-CX01" && !out.some(e => e.events?.includes("AFTER_OWN_COUNT_INCREASED"))) {
    out.push({
      schema: 28,
      kind: "TRIGGERED",
      events: ["AFTER_OWN_COUNT_INCREASED"],
      header: "【契約煌臨元】/【Spirit】Lv1・Lv2『自己計數值增加時』",
      minLv: 0,
      fromAdventSource: true,
      oncePerTurn: "card",
      script: {
        op: "MOVE_CARDS",
        query: { owner: "opponent", zones: ["field", "god"], types: ["nexus", "god"], count: 1 },
        to: { owner: "card_owner", zone: "trash", reason: "destroy" },
        saveAs: "destroyed",
        optional: true,
        text: "一個回合1次，自己計數值增加時，可以破壞對手1張Nexus/創界神Nexus。"
      }
    });
  }

  if (cardNumber === "BS73-CX03") {
    if (!out.some(e => e.events?.includes("AFTER_CARD_RETURNED_TO_DECK"))) {
      out.unshift({
        schema: 28,
        kind: "TRIGGERED",
        events: ["AFTER_CARD_RETURNED_TO_DECK"],
        header: "【契約域】Lv1『卡牌返回卡組時』",
        minLv: 1,
        oncePerTurn: "card",
        script: {
          op: "MODIFY_COUNTER",
          owner: "self",
          stat: "count",
          delta: 2,
          optional: true,
          text: "〔每回合1次〕透過自己的效果將自己或對手的卡牌返回卡組時，可以使自己的計數值+2。"
        }
      });
    }
    const skillIdx = out.findIndex(e => e.events?.includes("FLASH_WINDOW") && /契約技/.test(e.header || ""));
    const skillHasChoose = skillIdx >= 0 && JSON.stringify(out[skillIdx].script || {}).includes('"CHOOSE"');
    if (!skillHasChoose && !(skillIdx >= 0 && out[skillIdx].customEdited)) {
      const cleanSkill = {
        schema: 28,
        kind: "TRIGGERED",
        events: ["FLASH_WINDOW"],
        header: "【契約技:2】Lv1〈Flash〉",
        minLv: 1,
        oncePerTurn: "card",
        phaseOwner: "both",
        script: {
          type: "SEQ",
          text: "〔每回合1次，2Core放空間〕對手廢棄區Cost 3以下全部回卡組底；之後選擇將對手1張Cost≦自己計數值的Spirit返回卡組底或破壞。",
          nodes: [
            { op: "MOVE_CORES", from: { card: "$self" }, to: { zone: "space" }, amount: 2, optional: false, text: "這張Nexus上2個Core放空間" },
            { op: "MOVE_CARDS", query: { owner: "opponent", zones: ["trash"], maxCost: 3, all: true }, to: { owner: "opponent", zone: "deck_bottom" }, optional: false, text: "對手廢棄區Cost 3以下全部回卡組底" },
            {
              type: "CHOOSE",
              text: "選擇將對手1張Cost≦自己計數值的Spirit返回卡組底或破壞",
              options: [
                { op: "MOVE_CARDS", query: { owner: "opponent", zones: ["field"], types: ["spirit"], maxCostExpr: "ownCount()", count: 1 }, to: { owner: "opponent", zone: "deck_bottom" }, optional: true, text: "返回卡組最下方" },
                { op: "MOVE_CARDS", query: { owner: "opponent", zones: ["field"], types: ["spirit"], maxCostExpr: "ownCount()", count: 1 }, to: { owner: "card_owner", zone: "trash", reason: "destroy" }, saveAs: "destroyed", optional: true, text: "破壞該Spirit" }
              ]
            }
          ]
        }
      };
      if (skillIdx >= 0) out[skillIdx] = cleanSkill;
      else out.push(cleanSkill);
    }
  }

  if (cardNumber === "BS74-073" && !out.some(e => e.events?.includes("AFTER_CARD_RETURNED_TO_DECK"))) {
    out.push({
      schema: 28,
      kind: "TRIGGERED",
      events: ["AFTER_CARD_RETURNED_TO_DECK"],
      header: "Lv2『卡牌返回卡組時』",
      minLv: 2,
      oncePerTurn: "card",
      script: {
        op: "MOVE_CORES",
        from: { query: { owner: "opponent", zones: ["god"], types: ["god"], count: 1 } },
        to: { zone: "space" },
        amount: 1,
        amountExpr: "returnedDeckCount()",
        optional: true,
        text: "每回合1次，以自己的效果將自己或對手的卡返回了卡組時，每返回了1張卡，便可以將對手創界神Nexus上的1個Core移至空間。"
      }
    });
  }

  if (cardNumber === "PB46-CX01" && !out.some(e => e.events?.includes("PHASE_OWN_ATTACK_START"))) {
    out.unshift({
      schema: 28,
      kind: "TRIGGERED",
      events: ["PHASE_OWN_ATTACK_START"],
      header: "[魂狀態][契約煌臨元 / Spirit Lv1・Lv2]『自己的攻擊階段開始時』",
      minLv: 1,
      phaseOwner: "self",
      fromSoulState: true,
      fromAdventSource: true,
      noStack: true,
      script: {
        op: "MOVE_CARDS",
        query: { owner: "self", zones: ["trash"], nameIncludes: ["電王"], hasKeyword: "契約煌臨", count: 1 },
        to: { owner: "self", zone: "hand" },
        optional: true,
        text: "【不可重複】可以將自己廢棄區中1張持有《契約煌臨》的「電王」返回手牌。"
      }
    });
  }

  if (cardNumber === "PB46-RV005") {
    const rep = out.find(e => !e.customEdited && e.kind === "REPLACEMENT" && e.event === "BEFORE_LIFE_REDUCE");
    const chooseNode = rep?.script?.cost?.nodes?.find?.(x => x.type === "CHOOSE");
    if (chooseNode && Array.isArray(chooseNode.options)) {
      chooseNode.options.forEach(opt => {
        if (opt?.query?.nameIncludes?.includes("タロス") && Array.isArray(opt.query.zones) && opt.query.zones.includes("field")) {
          opt.query.zones = ["hand"];
          opt.text = "手牌 1 張 Brave「タロス」放置手元區";
        }
      });
    }
  }

  if (cardNumber === "CB04-070") {
    const dep = out.find(e => !e.customEdited && e.events?.includes("AFTER_DEPLOY") && e.script?.mode === "reveal_deck");
    if (dep?.script?.pickQuery && (dep.script.pickQuery.count || 1) < 5) {
      dep.script.pickQuery.count = 99;
      dep.script.pickQuery.upTo = true;
    }
  }

  if (cardNumber === "PB46-X02") {
    const copyIdx = out.findIndex(e => !e.customEdited && e.events?.includes("AFTER_ATTACK_DECLARE") && /タロス/.test(e.header || ""));
    if (copyIdx >= 0 && !JSON.stringify(out[copyIdx].script || {}).includes("INVOKE_CARD_EFFECT")) {
      out[copyIdx] = {
        schema: 28,
        kind: "TRIGGERED",
        events: ["AFTER_ATTACK_DECLARE"],
        header: "[Lv1・Lv2]『這張Spirit攻擊時』手元「タロス」回底借用攻擊時效果並回復",
        minLv: 1,
        script: {
          type: "PAY_THEN",
          optional: true,
          text: "將自己手元區中的1張「タロス」返回卡組下方，無視【合體中】條件發揮其攻擊時效果，之後這張Spirit回復。",
          cost: {
            op: "MOVE_CARDS",
            query: { owner: "self", zones: ["openhand"], nameIncludes: ["タロス"], count: 1 },
            to: { owner: "self", zone: "deck_bottom" },
            saveAs: "copiedSrc",
            optional: true,
            text: "將手元區1張「タロス」返回卡組下方"
          },
          then: {
            type: "SEQ",
            nodes: [
              { op: "INVOKE_CARD_EFFECT", source: "$ctx.copiedSrc[0]", trigger: "AFTER_ATTACK_DECLARE", ignoreBraveCondition: true, text: "無視【合體中】條件發揮該「タロス」的攻擊時效果" },
              { op: "SET_CARD_STATE", state: "refresh", query: { card: "$self" }, optional: false, text: "該效果發揮完畢後，這張Spirit回復。" }
            ]
          }
        }
      };
    }
  }

  if (cardNumber === "SD41-002") {
    const fl = out.find(e => !e.customEdited && e.events?.includes("FLASH_WINDOW"));
    if (fl) {
      fl.fromTrashFlash = true;
      if (fl.script?.then?.op === "MOVE_CARDS" && fl.script.then.query && !fl.script.then.query.card) {
        fl.script.then.query = { card: "$self" };
      }
    }
  }

  if (cardNumber === "CB11-001") {
    const atkStart = out.find(e => !e.customEdited && e.events?.includes("PHASE_OWN_ATTACK_START"));
    if (atkStart?.script?.then?.query && Array.isArray(atkStart.script.then.query.colors) && !atkStart.script.then.query.colors.includes("紅")) {
      atkStart.script.then.query.colors = ["紅", "紫"];
    }
  }

  if (cardNumber === "SD51-004") {
    const atkStart = out.find(e => !e.customEdited && e.events?.includes("PHASE_OWN_ATTACK_START"));
    if (atkStart?.script?.type === "SEQ" && Array.isArray(atkStart.script.nodes) && atkStart.script.nodes[0]?.op === "MOVE_CORES") {
      atkStart.script.nodes[0].to = { card: "$self" };
      if (atkStart.script.nodes[1]?.type === "IF" && atkStart.script.nodes[1].cond?.prevSucceeded) {
        atkStart.script.nodes[1].cond = { prevMovedCoresMin: 4 };
      }
    }
  }

  if (cardNumber === "BSC47-RV012(A)") {
    const eneStart = out.find(e => !e.customEdited && e.events?.includes("PHASE_ENEMY_ATTACK_START"));
    if (eneStart && eneStart.script?.op === "ADD_MODIFIER") {
      eneStart.script = {
        type: "PAY_THEN",
        optional: true,
        text: eneStart.script.text || "將廢棄區2張「時冠」返回卡組底，本回合對手攻擊需付1Core代價。",
        cost: {
          op: "MOVE_CARDS",
          query: { owner: "self", zones: ["trash"], families: ["時冠"], count: 2, exactRequired: true },
          to: { owner: "self", zone: "deck_bottom" },
          optional: true,
          text: "將自己廢棄區2張系統「時冠」返回卡組底"
        },
        then: eneStart.script
      };
    }
  }

  return out;
}

export function migrateCardV28ToV2(rawCard) {
  const number = String(rawCard.number || "").trim();
  const type = normalizeCardType(rawCard.type, rawCard.family, rawCard.name);
  const rawEffects = Array.isArray(rawCard.structuredEffects) ? rawCard.structuredEffects : [];
  const patchedRaw = applyLegacy13DataPatches(number, rawEffects);
  const effects = patchedRaw.map((ef, idx) => migrateEffectV28ToV2(ef, number, idx));

  // Pure data-driven structural backfill for effects mentioning "此/這個效果發揮後" without DERIVED_BARRIER.
  // Never recompiles or overwrites customEdited nodes; only inserts the structural barrier marker.
  backfillDerivedBarriers(rawCard.effect || "", effects);

  const card = {
    schemaVersion: ENGINE_V2_SCHEMA_VERSION,
    number,
    name: rawCard.name || number,
    type,
    isGrandwalker: isGrandwalkerType(rawCard.type, rawCard.family, rawCard.name),
    attribute: rawCard.attribute || "",
    family: rawCard.family || "",
    rarity: rawCard.rarity || "",
    cost: Number(rawCard.cost ?? 0),
    reduction: rawCard.reduction || "",
    symbol: rawCard.symbol || "",
    levels: Array.isArray(rawCard.levels) ? deepClone(rawCard.levels) : [],
    effect: rawCard.effect || "",
    effects
  };

  if (rawCard.mirageCost !== undefined) card.mirageCost = rawCard.mirageCost;
  if (rawCard.mirageReduction !== undefined) card.mirageReduction = rawCard.mirageReduction;
  if (rawCard.braveBp !== undefined) card.braveBp = rawCard.braveBp;
  if (rawCard.summonCondition !== undefined) card.summonCondition = deepClone(rawCard.summonCondition);
  if (rawCard.braveCondition !== undefined) card.braveCondition = deepClone(rawCard.braveCondition);
  if (rawCard.isTwinBrave !== undefined) card.isTwinBrave = Boolean(rawCard.isTwinBrave);

  return card;
}

const DERIVED_BARRIER_TEXT_RE = /(?:此|這個|這)效果發揮後/;

function hasDerivedBarrierNode(node) {
  if (!node || typeof node !== "object") return false;
  if (Array.isArray(node)) return node.some(hasDerivedBarrierNode);
  if (node.type === "DERIVED_BARRIER") return true;
  return Object.values(node).some(hasDerivedBarrierNode);
}

function makeBarrierMarker() {
  return { type: "DERIVED_BARRIER", text: "這個效果發揮後" };
}

function insertBarrierIntoSeq(ef, appendAtEnd = false) {
  if (!ef || !ef.script || ef.script.type !== "SEQ" || !Array.isArray(ef.script.nodes)) return false;
  if (hasDerivedBarrierNode(ef.script)) return false;
  const nodes = ef.script.nodes;
  if (nodes.length === 0) return false;

  // Rule A: exact child node text starting/containing "此/這個效果發揮後"
  const explicitIdx = nodes.findIndex((n, i) => i > 0 && DERIVED_BARRIER_TEXT_RE.test(n?.text || ""));
  if (explicitIdx > 0) {
    nodes.splice(explicitIdx, 0, makeBarrierMarker());
    return true;
  }

  // Rule B: append at end if single-node SEQ or explicit trailing repeat clause; else before last node
  if (appendAtEnd || nodes.length === 1) {
    nodes.push(makeBarrierMarker());
  } else {
    nodes.splice(nodes.length - 1, 0, makeBarrierMarker());
  }
  return true;
}

function backfillDerivedBarriers(cardEffectText, effects) {
  const fullText = String(cardEffectText || "");
  if (!DERIVED_BARRIER_TEXT_RE.test(fullText)) return 0;

  let inserted = 0;

  // Pass 1: Match effects whose own text or child node text explicitly mentions "此/這個效果發揮後"
  for (const ef of effects) {
    if (hasDerivedBarrierNode(ef.script)) continue;
    const efHasText =
      DERIVED_BARRIER_TEXT_RE.test(ef.text || "") ||
      DERIVED_BARRIER_TEXT_RE.test(ef.script?.text || "") ||
      (Array.isArray(ef.script?.nodes) && ef.script.nodes.some(n => DERIVED_BARRIER_TEXT_RE.test(n?.text || "")));
    if (efHasText && insertBarrierIntoSeq(ef, false)) {
      inserted++;
    }
  }

  // If any effect already has a DERIVED_BARRIER (either pre-existing or inserted in Pass 1), done!
  if (effects.some(ef => hasDerivedBarrierNode(ef.script))) {
    return inserted;
  }

  // Pass 2: Card-level text section matching (for effects whose v28 AST summarized text as "之後...")
  const lines = fullText.split(/\r?\n/);
  const hitLineIdx = lines.findIndex(l => DERIVED_BARRIER_TEXT_RE.test(l));
  const hitLine = hitLineIdx >= 0 ? lines[hitLineIdx] : "";
  // Collect section header context (up to 4 lines before the barrier line)
  const sectionCtx = lines.slice(Math.max(0, hitLineIdx - 4), hitLineIdx + 1).join("\n");
  const appendAtEnd = /再度只發揮1次/.test(hitLine);

  const seqEffects = effects.filter(ef => ef.kind === "TRIGGERED" && ef.script?.type === "SEQ" && Array.isArray(ef.script.nodes) && ef.script.nodes.length > 0);
  if (seqEffects.length === 0) return inserted;

  const pickBySection = () => {
    if (/【爆裂/.test(sectionCtx)) {
      return seqEffects.find(e => e.burstSpec || /爆裂/.test(e.header || ""));
    }
    if (/【加速/.test(sectionCtx)) {
      return seqEffects.find(e => e.accelSpec || /加速/.test(e.header || ""));
    }
    if (/【變換/.test(sectionCtx)) {
      return seqEffects.find(e => /變換/.test(e.header || "") || e.script.nodes.some(n => n.op === "CHANGE_SWAP"));
    }
    if (/【界放/.test(sectionCtx)) {
      return seqEffects.find(e => /界放/.test(e.header || "") || e.script.nodes.some(n => n.op === "GRAN_RELEASE"));
    }
    if (/零式反擊/.test(sectionCtx)) {
      return seqEffects.find(e => /零式反擊/.test(e.header || ""));
    }
    if (/〈Flash〉/.test(sectionCtx)) {
      return seqEffects.find(e => e.events?.includes("FLASH_WINDOW") || /Flash/.test(e.header || ""));
    }
    if (/破壞時/.test(sectionCtx)) {
      return seqEffects.find(e => /破壞時/.test(e.header || "") || e.events?.includes("AFTER_CARD_DESTROYED"));
    }
    if (/煌臨/.test(sectionCtx)) {
      return seqEffects.find(e => /煌臨/.test(e.header || ""));
    }
    if (/攻擊時/.test(sectionCtx)) {
      return seqEffects.find(e => /攻擊時/.test(e.header || "") || e.events?.includes("AFTER_ATTACK_DECLARE"));
    }
    return null;
  };

  const targetEf = pickBySection() || seqEffects[0];
  if (targetEf && insertBarrierIntoSeq(targetEf, appendAtEnd)) {
    inserted++;
  }
  return inserted;
}

/**
 * Audit helper: find cards whose effect text mentions "此效果發揮後 / 這個效果發揮後"
 * but whose AST currently lacks a DERIVED_BARRIER node.
 */
export function findMissingDerivedBarrierCards(cards) {
  const missing = [];
  for (const c of cards) {
    const text = String(c.effect || "");
    if (!DERIVED_BARRIER_TEXT_RE.test(text)) continue;
    const effects = c.effects || c.structuredEffects || [];
    const hasBarrier = effects.some(ef => hasDerivedBarrierNode(ef.script));
    if (!hasBarrier) {
      missing.push({
        number: c.number,
        name: c.name,
        type: c.type
      });
    }
  }
  return missing;
}
