/**
 * Battle Spirits Shell UI, Pure FX, Catalog IO & EngineV2 Display Adapter (Phase 4)
 *
 * Replaces all pure-UI/FX/Catalog-IO/Phase-Bar/Temp-Buff slices previously mixed
 * into the retired legacy UI/rule scripts.
 * Contains ZERO legacy regex aura parsers and ZERO legacy AST execution.
 *
 * Load order: AFTER bs_core.js and index.html inline tabletop primitives,
 * BEFORE bs_engine_v2_bundle.js, bs_editor.js, and bs_ui_bridge.js.
 */
(function (root) {
  "use strict";

  const BS_PHASES = [
    { key: "START", label: "開始" },
    { key: "CORE", label: "Core" },
    { key: "DRAW", label: "抽牌" },
    { key: "REFRESH", label: "回復" },
    { key: "MAIN", label: "主要" },
    { key: "ATTACK", label: "攻擊" }
  ];

  const DURATION_LABEL = {
    BATTLE: "本場戰鬥",
    TURN: "本回合",
    NEXT_START: "下個開始階段"
  };

  const PHASE_BANNER_META = {
    FIRST_OPEN: { en: "FIRST TURN", zh: "先攻開場" },
    START: { en: "START STEP", zh: "開始階段" },
    CORE: { en: "CORE STEP", zh: "Core 階段" },
    DRAW: { en: "DRAW STEP", zh: "抽牌階段" },
    REFRESH: { en: "REFRESH STEP", zh: "回復階段" },
    MAIN: { en: "MAIN STEP", zh: "主要階段" },
    ATTACK: { en: "ATTACK STEP", zh: "攻擊階段" },
    TURN_END: { en: "TURN END", zh: "結束回合" }
  };

  function safeState() {
    return root.gameState || (typeof gameState !== "undefined" ? gameState : null);
  }

  function safeLookupCatalog(card) {
    if (!card) return null;
    if (typeof root.lookupCatalog === "function") return root.lookupCatalog(card);
    if (typeof lookupCatalog === "function") return lookupCatalog(card);
    const num = String(card.catalogNumber || "").trim().toUpperCase();
    return root.catalogByNumber?.get?.(num) || null;
  }

  function normTextSimple(s) {
    return String(s || "")
      .normalize("NFKC")
      .replace(/獸/g, "獣")
      .replace(/劍/g, "剣")
      .replace(/龍/g, "竜")
      .replace(/裝/g, "装")
      .replace(/靈/g, "霊")
      .replace(/屬/g, "属")
      .toLowerCase();
  }

  function isManualMode() {
    if (root.BSUIBridge && typeof root.BSUIBridge.isManualGateActive === "function") {
      return root.BSUIBridge.isManualGateActive();
    }
    return Boolean(typeof root.isFullManualMode === "function" && root.isFullManualMode());
  }

  function getV2CardEntry(card) {
    if (!card) return null;
    const rawNum = String(card.catalogNumber || "").trim().toUpperCase();
    if (!rawNum) return null;
    if (root.BSUIBridge && typeof root.BSUIBridge.getV2Catalog === "function") {
      const map = root.BSUIBridge.getV2Catalog();
      if (map instanceof Map) {
        const direct = map.get(rawNum);
        if (direct) return direct;
        const base = rawNum.replace(/\(([AB])\)$/i, "(A)");
        if (base !== rawNum && map.get(base)) return map.get(base);
      }
    }
    const cat = safeLookupCatalog(card);
    if (cat && root.BSEngineV2 && typeof root.BSEngineV2.migrateCardV28ToV2 === "function") {
      try {
        return root.BSEngineV2.migrateCardV28ToV2(cat);
      } catch (_e) {}
    }
    return null;
  }

  // =========================================================================
  // 1. Editor & Catalog Structured-Effects IO + No-Leave Normalization
  // =========================================================================
  function normalizeNoLeaveRule(raw) {
    if (!raw) return null;
    if (raw === true) {
      return {
        sourceScope: "own",
        cause: "any_leave",
        victimTypes: ["Spirit", "Brave", "Ultimate", "Nexus"],
        allowSoulState: true
      };
    }
    if (typeof raw !== "object") return null;
    const validCauses = ["bp_destroy", "effect_destroy", "battle_destroy", "any_leave"];
    const vTypes = Array.isArray(raw.victimTypes) && raw.victimTypes.length
      ? raw.victimTypes.map(v => String(v || "").trim()).filter(Boolean)
      : ["Spirit", "Brave"];
    return {
      sourceScope: raw.sourceScope === "own" ? "own" : "self",
      cause: validCauses.includes(raw.cause) ? raw.cause : "bp_destroy",
      victimTypes: vTypes,
      allowSoulState: raw.allowSoulState !== false
    };
  }
  root.normalizeNoLeaveRule = normalizeNoLeaveRule;

  function downloadJsonFileSimple(filename, payload) {
    if (typeof document === "undefined") return;
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  root.exportCatalogStructuredEffectsSnapshot = async function () {
    if (typeof root.ensureCatalogData === "function") await root.ensureCatalogData(false);
    const entries = root.catalogEntries || (typeof catalogEntries !== "undefined" ? catalogEntries : []);
    const list = (entries || []).filter(Boolean);
    if (!list.length) return root.showNotice?.("卡池內目前沒有任何卡片資料。");
    const payload = {
      app: "BS_CLOUD_AST_SNAPSHOT",
      version: 28,
      engineVersion: root.BS_APP_VERSION || "8.0.0",
      exportedAt: new Date().toISOString(),
      count: list.length,
      cards: list.map(c => ({
        number: c.number,
        name: c.name,
        type: c.type || "",
        cost: c.cost,
        attribute: c.attribute || "",
        family: c.family || "",
        effect: c.effect || "",
        structuredEffects: Array.isArray(c.structuredEffects) ? c.structuredEffects : []
      }))
    };
    const fname = `BS_雲端結構化效果快照_${new Date().toISOString().slice(0, 10)}.json`;
    downloadJsonFileSimple(fname, payload);
    root.showNotice?.(`📤 已匯出「${fname}」（共 ${list.length} 張卡的結構化效果 AST，純文字不含圖片）！`);
  };

  root.exportCatalogEffectsList = async function () {
    if (typeof root.ensureCatalogData === "function") await root.ensureCatalogData(false);
    const entries = root.catalogEntries || (typeof catalogEntries !== "undefined" ? catalogEntries : []);
    const withEff = (entries || []).filter(c => c && c.effect && String(c.effect).trim());
    const missing = withEff.filter(c => !Array.isArray(c.structuredEffects) || !c.structuredEffects.length);
    const list = missing.length ? missing : withEff;
    if (!list.length) return root.showNotice?.("卡池內目前沒有任何帶有效果文字的卡片。");
    const payload = {
      app: "BS_EFFECTS_EXPORT",
      version: 1,
      scope: "catalog",
      exportedAt: new Date().toISOString(),
      count: list.length,
      cards: list.map(c => ({
        number: c.number,
        name: c.name,
        type: c.type || "",
        attribute: c.attribute || "",
        cost: c.cost,
        levels: c.levels || [],
        oc: c.oc || null,
        effect: c.effect
      }))
    };
    const fname = `BS_卡池效果清單_${new Date().toISOString().slice(0, 10)}.json`;
    downloadJsonFileSimple(fname, payload);
    root.showNotice?.(`已匯出「${fname}」（共 ${list.length} 張卡，純文字不含圖片）。轉換成 structuredEffects JSON 後即可點「⚡ 導入結構化效果」批次寫入！`);
  };

  root.exportDeckEffectsList = async function (deckId) {
    if (!deckId) return root.showNotice?.("找不到目前的卡組。");
    if (typeof root.ensureCatalogData === "function") await root.ensureCatalogData(false);
    let deck = typeof root.getDeckFromVaultDB === "function" ? await root.getDeckFromVaultDB(deckId) : null;
    if (root.globalCloudDecksCache?.[deckId] && root.fetchGlobalDeckEntriesFromCloud) {
      deck = (await root.fetchGlobalDeckEntriesFromCloud(deckId)) || deck;
    }
    if (!deck) return root.showNotice?.("找不到卡組資料。");
    const entries = typeof root.getDeckEntriesFromRecord === "function" ? root.getDeckEntriesFromRecord(deck) : [];
    const seen = new Set();
    const cards = [];
    entries.forEach(en => {
      const cat = safeLookupCatalog(en);
      if (!cat || !cat.effect || seen.has(cat.number)) return;
      seen.add(cat.number);
      cards.push({
        number: cat.number,
        name: cat.name,
        type: cat.type || "",
        attribute: cat.attribute || "",
        cost: cat.cost,
        levels: cat.levels || [],
        oc: cat.oc || null,
        effect: cat.effect
      });
    });
    if (!cards.length) return root.showNotice?.("此卡組內沒有已導入卡池且具效果文字的卡片。");
    const safeName = String(deck.name || "deck").replace(/[\\/:*?"<>|]/g, "_").slice(0, 40);
    const fname = `BS_卡組效果清單_${safeName}.json`;
    downloadJsonFileSimple(fname, {
      app: "BS_EFFECTS_EXPORT",
      version: 1,
      scope: "deck",
      deckName: deck.name,
      exportedAt: new Date().toISOString(),
      count: cards.length,
      cards
    });
    root.showNotice?.(`已匯出「${fname}」（共 ${cards.length} 張卡，純文字不含圖片）。`);
  };

  root.isCardCustomEdited = function (cardData) {
    return Boolean(Array.isArray(cardData?.structuredEffects) && cardData.structuredEffects.some(e => e && e.customEdited));
  };

  root.filterProtectedStructuredImport = function (items, existingByNum, opts = {}) {
    const keepCustom = opts.keepCustom !== false;
    const list = Array.isArray(items) ? items : [];
    const map = existingByNum instanceof Map ? existingByNum : new Map();
    const matched = list.filter(x => x && x.number && Array.isArray(x.structuredEffects) && map.has(String(x.number).trim().toUpperCase()));
    const conflicts = matched.filter(x => root.isCardCustomEdited(map.get(String(x.number).trim().toUpperCase())));
    if (!keepCustom || !conflicts.length) {
      return { matched, toWrite: matched, conflicts, skippedCustom: [] };
    }
    const skipSet = new Set(conflicts.map(x => String(x.number).trim().toUpperCase()));
    const toWrite = matched.filter(x => !skipSet.has(String(x.number).trim().toUpperCase()));
    return { matched, toWrite, conflicts, skippedCustom: conflicts };
  };

  root.importStructuredEffectsFile = async function (event, source) {
    const file = event?.target?.files?.[0];
    if (event?.target) event.target.value = "";
    if (!file) return;
    try {
      const raw = JSON.parse(await file.text());
      let items = [];
      if (Array.isArray(raw)) {
        items = raw;
      } else if (Array.isArray(raw?.cards)) {
        items = raw.cards;
      } else if (raw && typeof raw === "object") {
        items = Object.entries(raw).map(([number, structuredEffects]) => ({ number, structuredEffects }));
      }
      items = items.filter(x => x && x.number && Array.isArray(x.structuredEffects));
      if (!items.length) throw new Error("檔案中找不到有效的 structuredEffects 資料。");
      if (typeof root.ensureCatalogData === "function") await root.ensureCatalogData(false);
      const entries = root.catalogEntries || (typeof catalogEntries !== "undefined" ? catalogEntries : []);
      const existingByNum = new Map((entries || []).map(c => [String(c.number || "").trim().toUpperCase(), c]));
      const previewSplit = root.filterProtectedStructuredImport(items, existingByNum, { keepCustom: true });
      if (!previewSplit.matched.length) throw new Error("匯入的卡號皆不在目前卡池中，請先匯入卡片資料。");
      let matched = previewSplit.matched;
      let skippedCustomCount = 0;
      if (previewSplit.conflicts.length > 0 && typeof root.confirm === "function") {
        const conflictNames = previewSplit.conflicts.slice(0, 6).map(x => String(x.number).trim().toUpperCase()).join("、") + (previewSplit.conflicts.length > 6 ? "…" : "");
        const keepCustom = root.confirm(
          `🛡️ 偵測到卡池中有 ${previewSplit.conflicts.length} 張你在「🛠️ 效果編輯器」手動修改過的卡片（${conflictNames}）。\n\n` +
          `按「確定」：保留這 ${previewSplit.conflicts.length} 張手動修改卡，只導入其餘 ${previewSplit.toWrite.length} 張（建議）。\n` +
          `按「取消」：全部覆寫為匯入檔案的內容。`
        );
        const applied = root.filterProtectedStructuredImport(items, existingByNum, { keepCustom });
        matched = applied.toWrite;
        skippedCustomCount = applied.skippedCustom.length;
        if (!matched.length) {
          root.showNotice?.(`🛡️ 已保留全部 ${skippedCustomCount} 張手動修改卡，本次無需覆寫任何卡片。`);
          return;
        }
      }
      if (root.BSRefinedTracker) {
        const deckTag = String(raw?.deck || (Number(raw?.version || 0) >= 28 ? "v28" : "已導入"));
        root.BSRefinedTracker.markMany(matched.map(x => x.number), deckTag);
        if (typeof deckVaultLocalMeta !== "undefined") deckVaultLocalMeta = null;
      }
      const cloud = typeof root.catalogCloud === "function" ? await root.catalogCloud() : null;
      if (source === "catalog" && typeof root.catalogStatus === "function") {
        root.catalogStatus(`正在批次寫入 ${matched.length} 張結構化效果${skippedCustomCount ? `（已保留 ${skippedCustomCount} 張手動編輯卡）` : ""}…`);
      }
      let importedVer = Number(raw?.version || 0) || null;
      if (!importedVer && file?.name) {
        const fm = file.name.match(/v(\d+)/i);
        if (fm) importedVer = Number(fm[1]) || null;
      }
      const res = cloud ? await cloud.batchPatchStructuredEffects(matched, (done, total) => {
        if (source === "catalog" && typeof root.catalogStatus === "function") {
          root.catalogStatus(`正在寫入結構化效果 (${done}/${total})…`);
        }
      }, importedVer ? { version: importedVer } : null) : { count: matched.length };
      if (res?.updatedMap) {
        for (const c of entries) {
          const p = res.updatedMap.get(c.number);
          if (p) {
            c.structuredEffects = p.structuredEffects;
            c.revision = p.revision;
            delete c.__bs5CompiledCache;
          }
        }
      }
      matched.forEach(m => root.BSUIBridge?.invalidateCatalogCard?.(m.number));
      if (typeof root.indexCatalogImages === "function") await root.indexCatalogImages();
      if (typeof root.updateCatalogEffectsVersionUI === "function") root.updateCatalogEffectsVersionUI();
      if (source === "catalog") {
        root.renderCardDatabase?.();
        root.catalogStatus?.(`共 ${entries.length} 張卡片（已批次更新 ${res.count} 張結構化效果${importedVer ? ` · v${importedVer}` : ""}）`);
      }
      root.showNotice?.(`導入成功！已批次寫入 ${res.count} 張卡片的結構化效果${importedVer ? `（效果庫版本 v${importedVer}）` : ""}並同步至雲端。`);
    } catch (err) {
      console.error("Import structuredEffects failed:", err);
      root.showNotice?.("導入結構化效果失敗：" + (err.message || "請確認 JSON 格式正確。"));
    }
  };

  root.detectCatalogEffectsVersion = function () {
    const entries = Array.isArray(root.catalogEntries)
      ? root.catalogEntries
      : (typeof catalogEntries !== "undefined" && Array.isArray(catalogEntries) ? catalogEntries : []);
    const structuredCards = entries.filter(c => Array.isArray(c?.structuredEffects) && c.structuredEffects.length > 0);
    const metaVer = Number(root.catalogMetaInfo?.effectsVersion || 0) || null;
    let maxSchema = 0;
    for (const c of structuredCards) {
      for (const b of c.structuredEffects) {
        const scVer = Number(b?.schema || 0);
        if (scVer > maxSchema) maxSchema = scVer;
      }
    }
    const inferredVer = structuredCards.length > 0 ? (maxSchema || 28) : null;
    const version = Math.max(metaVer || 0, inferredVer || 0) || null;
    return {
      version,
      source: metaVer ? (root.catalogMetaInfo?.source || "cloud") : (inferredVer ? "auto" : "none"),
      structuredCount: structuredCards.length,
      totalCount: entries.length,
      updatedAt: Number(root.catalogMetaInfo?.effectsUpdatedAt || 0)
    };
  };

  root.updateCatalogEffectsVersionUI = function () {
    if (typeof document === "undefined") return;
    const info = root.detectCatalogEffectsVersion();
    const topBadge = document.getElementById("top-catalog-eff-ver");
    const dbBadge = document.getElementById("card-db-effects-ver-badge");
    const verText = info.version ? `v${info.version}` : "未導入";
    if (topBadge) {
      if (info.version) {
        topBadge.textContent = verText;
        topBadge.classList.remove("hidden");
        topBadge.title = `目前卡池結構化效果庫版本：${verText}（已結構化 ${info.structuredCount}/${info.totalCount} 張）`;
      } else {
        topBadge.classList.add("hidden");
      }
    }
    if (dbBadge) {
      const srcLabel = info.source === "cloud" ? "雲端同步" : (info.source === "cache" ? "本機快取" : (info.source === "auto" ? "自動偵測" : "尚未導入"));
      dbBadge.textContent = info.version
        ? `⚡ 效果庫 ${verText}（${info.structuredCount}/${info.totalCount} 張 · ${srcLabel}）`
        : `⚡ 效果庫：尚未導入結構化效果（0/${info.totalCount} 張）`;
      if (info.updatedAt > 0) {
        dbBadge.title = `最後更新：${new Date(info.updatedAt).toLocaleString("zh-HK", { hour12: false })}`;
      }
    }
  };

  if (typeof setTimeout === "function" && typeof document !== "undefined") {
    setTimeout(() => root.updateCatalogEffectsVersionUI && root.updateCatalogEffectsVersionUI(), 600);
  }

  // =========================================================================
  // 2. Thin EngineV2 Compatibility Shims (for bs_editor.js & index.html UI)
  // =========================================================================
  const BSRuleCompiler = {
    SCHEMA_VERSION: 28,
    validate(effects) {
      const list = Array.isArray(effects) ? effects : [];
      if (root.BSEngineV2 && typeof root.BSEngineV2.editorEffectsToV2Card === "function") {
        const res = root.BSEngineV2.editorEffectsToV2Card(
          { number: "TEMP-VALIDATE", name: "TEMP", type: "Spirit" },
          list
        );
        return { ok: Boolean(res?.valid), errors: Array.isArray(res?.errors) ? res.errors : [] };
      }
      return { ok: true, errors: [] };
    },
    compileCard(cat) {
      if (!cat) return [];
      if (root.BSEngineV2 && typeof root.BSEngineV2.migrateCardV28ToV2 === "function" && typeof root.BSEngineV2.v2CardToEditorEffects === "function") {
        try {
          const v2 = root.BSEngineV2.migrateCardV28ToV2(cat);
          return root.BSEngineV2.v2CardToEditorEffects(v2) || [];
        } catch (_e) {
          return [];
        }
      }
      return Array.isArray(cat.structuredEffects) ? JSON.parse(JSON.stringify(cat.structuredEffects)) : [];
    },
    getEffectsForCard(card) {
      if (!card) return [];
      const cat = safeLookupCatalog(card);
      if (Array.isArray(cat?.structuredEffects) && cat.structuredEffects.length) {
        return cat.structuredEffects;
      }
      const v2 = getV2CardEntry(card);
      return Array.isArray(v2?.effects) ? v2.effects : [];
    }
  };
  root.BSRuleCompiler = BSRuleCompiler;

  const BSComputedState = {
    getEffectiveCard(card) {
      if (!card) return null;
      const cat = safeLookupCatalog(card) || {};
      const stats = root.getCardEffectiveLvAndBp ? root.getCardEffectiveLvAndBp(card) : { lv: 1, bp: 0, maxLvOverride: false };
      const symCount = root.getCardTotalSymbolCount ? root.getCardTotalSymbolCount(card) : 1;
      const baseCost = Math.max(0, parseInt(cat.cost, 10) || 0);
      const fallback = {
        card,
        cat,
        type: String(cat.type || "Spirit").toLowerCase(),
        cost: baseCost,
        costNoBrave: baseCost,
        lv: stats.lv || 1,
        bp: stats.bp || 0,
        maxLvOverride: Boolean(stats.maxLvOverride),
        symbols: symCount,
        colors: [],
        addSymbolColors: [],
        addColoredSymbols: [],
        overrideSymbolColors: null,
        aliasNames: [],
        families: String(cat.family || "").split(/[・･\/／、,\s]+/).filter(Boolean),
        immuneBattleDestroy: false,
        cantAttackOrBlock: false,
        cantBlock: false,
        unblockable: false,
        doubleBlockRequired: false,
        canBlockExhausted: false,
        treatAsSpiritBp: 0
      };
      if (isManualMode() || !root.BSUIBridge || typeof root.BSUIBridge.getEffectiveCardStats !== "function") {
        return fallback;
      }
      const comp = root.BSUIBridge.getEffectiveCardStats(card);
      if (!comp) return fallback;
      return {
        ...fallback,
        type: String(comp.type || fallback.type).toLowerCase(),
        cost: Number(comp.combinedCost ?? baseCost),
        costNoBrave: Number(comp.effectiveCostNoBrave ?? baseCost),
        lv: Number(comp.effectiveLv ?? stats.lv ?? 1),
        bp: Number(comp.effectiveBp ?? stats.bp ?? 0),
        maxLvOverride: Boolean(comp.treatAsMaxLv || stats.maxLvOverride),
        symbols: Number(comp.symbols ?? symCount),
        colors: Array.isArray(comp.colors) ? comp.colors.slice() : [],
        aliasNames: Array.isArray(comp.aliasNames) ? comp.aliasNames.slice() : [],
        families: Array.isArray(comp.families) ? comp.families.slice() : fallback.families,
        immuneBattleDestroy: Boolean(comp.immunity?.immuneBattleDestroy),
        cantAttackOrBlock: Boolean(comp.restrictions?.cantAttackOrBlock),
        cantBlock: Boolean(comp.restrictions?.cantBlock),
        unblockable: Boolean(comp.restrictions?.unblockable),
        doubleBlockRequired: Boolean(comp.restrictions?.doubleBlockRequired),
        canBlockExhausted: Boolean(comp.restrictions?.canBlockExhausted),
        allowFreeContractAdventOnSelf: Boolean(comp.allowFreeContractAdventOnSelf),
        treatAsSpiritBp: Number(comp.treatAsSpiritBp || 0)
      };
    },
    getPlayerRestriction(player, prop) {
      if (isManualMode() || !root.BSUIBridge || typeof root.BSUIBridge.getComputedBoard !== "function") {
        return false;
      }
      const board = root.BSUIBridge.getComputedBoard();
      return board?.players?.[player]?.restrictions?.[prop] ?? false;
    },
    getHandCostDelta() {
      return { delta: 0, notes: [] };
    },
    isCardBlockedByZonePropLock() {
      return null;
    }
  };
  root.BSComputedState = BSComputedState;

  root.__bsEvalCondition = function (cond, ctx = {}) {
    if (!cond || typeof cond !== "object") return true;
    const st = safeState();
    if (!st) return true;
    if (Array.isArray(cond.allOf) && cond.allOf.length) {
      if (!cond.allOf.every(sub => root.__bsEvalCondition(sub, ctx))) return false;
    }
    if (!cond.matchCard && Array.isArray(cond.anyOf) && cond.anyOf.length) {
      if (!cond.anyOf.some(sub => root.__bsEvalCondition(sub, ctx))) return false;
    }
    if (cond.not && typeof cond.not === "object") {
      if (root.__bsEvalCondition(cond.not, ctx)) return false;
    }
    const own = ctx.owner || st.activeTurnPlayer || "p1";
    const opp = own === "p1" ? "p2" : "p1";
    const cnt = Number(st[`${own}_count`]) || 0;
    const life = Number(st[`${own}_life`]) || 0;
    const oppLife = Number(st[`${opp}_life`]) || 0;
    const turnCnt = Number(st.turnCount || 1);
    if (cond.minCount != null && cnt < Number(cond.minCount)) return false;
    if (cond.maxCount != null && cnt > Number(cond.maxCount)) return false;
    if (cond.maxLife != null && life > Number(cond.maxLife)) return false;
    if (cond.maxOppLife != null && oppLife > Number(cond.maxOppLife)) return false;
    if (cond.minTurnCount != null && turnCnt < Number(cond.minTurnCount)) return false;
    if (cond.soulCoreInTrash && st.soulCoreLocation?.[own] !== "trash") return false;
    if (cond.oppAttackStep && !((st.currentPhase || "") === "ATTACK" && (st.activeTurnPlayer || "p1") !== own)) return false;
    const reqName = cond.hasCardName || cond.hasAllyName;
    if (reqName) {
      const targets = (Array.isArray(reqName) ? reqName : String(reqName).split(/[\/／|]/)).map(normTextSimple).filter(Boolean);
      const ok = Object.values(st.cards || {}).some(c => {
        if (c.owner !== own || !(c.zone?.startsWith("field-") || c.zone?.startsWith("zone-god-") || c.isSoulState)) return false;
        const nm = normTextSimple(safeLookupCatalog(c)?.name || c.catalogNumber || "");
        return targets.some(t => nm.includes(t));
      });
      if (!ok) return false;
    }
    return true;
  };

  root.checkAdventTargetRule = function (card, target) {
    if (!card || !target) return { ok: false, reason: "缺少煌臨卡或目標卡" };
    if (BSComputedState.getPlayerRestriction(card.owner, "noEnemyAdvent")) {
      return { ok: false, hasRule: true, reason: "受到對手場上效果限制：本回合不可進行煌臨！" };
    }
    const v2 = getV2CardEntry(card);
    const rules = (v2?.effects || []).filter(e => e && e.kind === "ADVENT_RULE");
    const cat = safeLookupCatalog(card);
    const isContractAdv = /契約煌臨/.test(String(cat?.effect || ""));
    const targetEff = BSComputedState.getEffectiveCard(target);
    const freeByTarget = Boolean(targetEff?.allowFreeContractAdventOnSelf && isContractAdv);
    if (!rules.length) {
      return {
        ok: true,
        hasRule: false,
        costMode: freeByTarget ? "free_no_cost" : "pay_soul_to_trash",
        paySoulCore: !freeByTarget,
        normalCoreCost: 0,
        freeTriggered: freeByTarget
      };
    }
    const r = rules[0];
    const st = safeState() || {};
    const own = card.owner || "p1";
    const ownCnt = Number(st[`${own}_count`]) || 0;
    if (r.minCount != null && ownCnt < Number(r.minCount)) {
      return { ok: false, hasRule: true, reason: `需要計數值 ${r.minCount} 以上（目前 ${ownCnt}）` };
    }
    const paySoul = !freeByTarget && r.paySoulCore !== false;
    return {
      ok: true,
      hasRule: true,
      costMode: paySoul ? "pay_soul_to_trash" : "free_no_cost",
      paySoulCore: paySoul,
      normalCoreCost: Number(r.normalCoreCost || 0),
      freeTriggered: freeByTarget
    };
  };

  root.evaluateMirageRule = function (card, data, prevZone = "") {
    if (!card || !data) return null;
    const v2 = getV2CardEntry(card);
    const rules = (v2?.effects || []).filter(e => e && e.kind === "MIRAGE_RULE");
    if (!rules.length) return null;
    const r = rules[0];
    const srcKey = prevZone.startsWith("hand-") ? "hand" : (prevZone.startsWith("zone-openhand-") ? "openhand" : (prevZone.startsWith("zone-trash-") ? "trash" : ""));
    const allowZones = Array.isArray(r.allowFromZones) && r.allowFromZones.length ? r.allowFromZones : ["hand"];
    if (srcKey && !allowZones.includes(srcKey)) {
      const zLbl = { hand: "手牌", openhand: "手元區", trash: "廢棄區" };
      return {
        hasRule: true,
        baseCost: Number(r.mirageCost || 0),
        effectiveCost: Number(r.mirageCost || 0),
        zoneBlockedReason: `此幻境僅可從「${allowZones.map(z => zLbl[z] || z).join("／")}」設置`
      };
    }
    const baseCost = Math.max(0, Number(r.mirageCost ?? 0));
    return {
      hasRule: true,
      baseCost,
      effectiveCost: baseCost,
      reduction: r.reduction || data.reduction || ""
    };
  };

  // =========================================================================
  // 3. Effect Feedback FX & Global Status Strip
  // =========================================================================
  function spawnEffectFloatingBadge(cx, cy, text, bg, border, color) {
    if (!text || typeof document === "undefined") return;
    const b = document.createElement("div");
    b.textContent = text;
    Object.assign(b.style, {
      position: "fixed",
      left: `${Math.max(84, Math.min(root.innerWidth - 84, cx))}px`,
      top: `${Math.max(36, Math.min(root.innerHeight - 36, cy))}px`,
      padding: "3px 12px",
      borderRadius: "2px",
      background: bg || "rgba(14,11,9,0.88)",
      border: `1px solid ${border || "#e0b25b"}`,
      color: color || "#fef08a",
      fontSize: "12px",
      fontWeight: "900",
      letterSpacing: "0.08em",
      whiteSpace: "nowrap",
      pointerEvents: "none",
      zIndex: "16920",
      boxShadow: "0 6px 22px rgba(0,0,0,0.88)",
      transform: "translate(-50%,-50%)"
    });
    document.body.appendChild(b);
    if (typeof b.animate === "function") {
      b.animate([
        { transform: "translate(-50%,-40%) scale(0.65)", opacity: 0 },
        { transform: "translate(-50%,-95%) scale(1.12)", opacity: 1, offset: 0.25 },
        { transform: "translate(-50%,-125%) scale(1.02)", opacity: 1, offset: 0.72 },
        { transform: "translate(-50%,-165%) scale(0.92)", opacity: 0 }
      ], { duration: 760, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" }).onfinish = () => b.remove();
    } else {
      b.remove();
    }
  }

  function resolveEffectFxCenter(cid, fallbackId) {
    if (typeof document === "undefined") return null;
    const el = (cid && document.getElementById(cid)) || (fallbackId && document.getElementById(fallbackId));
    if (!el || typeof el.getBoundingClientRect !== "function") return null;
    const r = el.getBoundingClientRect();
    if (!r.width && !r.height) return null;
    return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, el, rect: r };
  }

  root.playAttackDestroyAnimation = function (cardIds) {
    if (!Array.isArray(cardIds) || typeof document === "undefined") return;
    cardIds.forEach((cid, idx) => {
      setTimeout(() => {
        const pt = resolveEffectFxCenter(cid);
        if (!pt) return;
        const { cx, cy, el } = pt;
        const curT = el.style.transform || "";
        el.animate?.([
          { transform: `${curT} scale(1.06)`, filter: "brightness(2.2) saturate(1.8)" },
          { transform: `${curT} translate(-6px,3px) scale(0.96)`, filter: "brightness(1.6) hue-rotate(-15deg)", offset: 0.3 },
          { transform: `${curT} translate(5px,-4px) scale(0.86)`, filter: "brightness(2.4)", offset: 0.65 },
          { transform: `${curT} scale(0.72)`, filter: "brightness(0.5)" }
        ], { duration: 300, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
        [-42, 42].forEach((ang, sIdx) => {
          const slash = document.createElement("div");
          Object.assign(slash.style, {
            position: "fixed", left: `${cx}px`, top: `${cy}px`,
            width: "165px", height: "5px", borderRadius: "999px",
            background: "linear-gradient(90deg, transparent 0%, #ef4444 26%, #ffffff 50%, #fde047 74%, transparent 100%)",
            boxShadow: "0 0 20px 6px rgba(239,68,68,0.95)",
            pointerEvents: "none", zIndex: "16898"
          });
          document.body.appendChild(slash);
          if (slash.animate) {
            slash.animate([
              { transform: `translate(-50%,-50%) rotate(${ang}deg) scaleX(0.1) scaleY(2.2)`, opacity: 0 },
              { transform: `translate(-50%,-50%) rotate(${ang}deg) scaleX(1.15) scaleY(1.1)`, opacity: 1, offset: 0.3 },
              { transform: `translate(-50%,-50%) rotate(${ang}deg) scaleX(1.45) scaleY(0.15)`, opacity: 0 }
            ], { duration: 360, delay: sIdx * 55, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "both" }).onfinish = () => slash.remove();
          } else slash.remove();
        });
        spawnEffectFloatingBadge(cx, cy - 12, "💥 破壞!", "rgba(127,29,29,0.92)", "#f87171", "#fef08a");
      }, idx * 70);
    });
  };

  root.playCardEffectFeedbackFx = function (fxType, cardIds, extra = {}) {
    if (typeof document === "undefined" || root.__bsSandboxSilent) return;
    const ids = Array.isArray(cardIds) ? cardIds : (cardIds ? [cardIds] : []);
    const themes = {
      activate: { main: "#fde047", sub: "#ffffff", bg: "rgba(66,32,6,0.9)", text: extra.label || "✨ 效果發動" },
      discard: { main: "#ef4444", sub: "#fb923c", bg: "rgba(69,10,10,0.9)", text: extra.label || "🗑️ 捨棄" },
      burst_set: { main: "#f87171", sub: "#fde047", bg: "rgba(127,29,29,0.92)", text: extra.label || "🃏 設置爆裂" },
      burst_activate: { main: "#f97316", sub: "#fef08a", bg: "rgba(154,52,18,0.94)", text: extra.label || "💥 爆裂發動!" },
      bounce: { main: "#38bdf8", sub: "#e0f2fe", bg: "rgba(12,74,110,0.9)", text: extra.label || "🌪️ 返回" },
      exhaust: { main: "#60a5fa", sub: "#bae6fd", bg: "rgba(23,37,84,0.9)", text: extra.label || "🌀 疲勞" },
      heavy_exhaust: { main: "#c084fc", sub: "#f87171", bg: "rgba(59,7,100,0.92)", text: extra.label || "🌀 重疲勞" },
      refresh: { main: "#34d399", sub: "#fef08a", bg: "rgba(6,78,59,0.92)", text: extra.label || "🔄 回復" },
      summon: { main: "#fde047", sub: "#38bdf8", bg: "rgba(30,27,75,0.9)", text: extra.label || "✨ 召喚 / 配置" },
      exclude: { main: "#a855f7", sub: "#d1d5db", bg: "rgba(31,20,48,0.92)", text: extra.label || "🚫 除外" },
      stat_up: { main: "#facc15", sub: "#ffffff", bg: "rgba(66,32,6,0.92)", text: extra.label || "⚡ 強化" },
      stat_down: { main: "#f87171", sub: "#fca5a5", bg: "rgba(127,29,29,0.92)", text: extra.label || "📉 弱化" },
      draw: { main: "#fde047", sub: "#38bdf8", bg: "rgba(12,74,110,0.9)", text: extra.label || "🃏 抽牌" },
      lock: { main: "#ef4444", sub: "#fde047", bg: "rgba(127,29,29,0.92)", text: extra.label || "🚫 戰鬥限制生效" }
    };
    const th = themes[fxType] || themes.activate;
    const targets = ids.length ? ids : [null];
    targets.forEach((cid, idx) => {
      setTimeout(() => {
        const pt = resolveEffectFxCenter(cid, extra.fallbackElId);
        if (!pt) return;
        const { cx, cy, el } = pt;
        const ring = document.createElement("div");
        Object.assign(ring.style, {
          position: "fixed", left: `${cx}px`, top: `${cy}px`,
          width: "46px", height: "46px", borderRadius: "50%",
          border: `3px solid ${th.main}`,
          boxShadow: `0 0 26px 8px ${th.main}`,
          pointerEvents: "none", zIndex: "16888"
        });
        document.body.appendChild(ring);
        if (ring.animate) {
          ring.animate([
            { transform: "translate(-50%,-50%) scale(0.35)", opacity: 0.95 },
            { transform: "translate(-50%,-50%) scale(2.9)", opacity: 0 }
          ], { duration: 440, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "both" }).onfinish = () => ring.remove();
        } else ring.remove();
        if (el && el.classList?.contains("card") && el.animate) {
          const curT = el.style.transform || "";
          el.animate([
            { transform: `${curT} scale(1)`, filter: "brightness(1)" },
            { transform: `${curT} scale(1.08)`, filter: "brightness(1.75)", offset: 0.35 },
            { transform: `${curT} scale(1)`, filter: "brightness(1)" }
          ], { duration: 340, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
        }
        if (idx === 0) spawnEffectFloatingBadge(cx, cy - 16, th.text, th.bg, th.main, "#fff");
      }, idx * 75);
    });
  };

  root.broadcastEffectFx = function (fxType, cardIds, extra = {}) {
    const ids = Array.isArray(cardIds) ? cardIds : (cardIds ? [cardIds] : []);
    root.playCardEffectFeedbackFx(fxType, ids, extra);
    const st = safeState();
    if (!st) return;
    const ts = Math.max(Date.now(), (st.lastActionEffect?.timestamp || 0) + 1);
    st.lastActionEffect = { type: "effectFx", fxType, cardIds: ids, extra, timestamp: ts };
    if (typeof lastSeenActionEffectTime !== "undefined") {
      try { lastSeenActionEffectTime = ts; } catch (_e) {}
    }
  };

  root.renderGlobalStatusStrip = function (hasBattleLockBanner = false) {
    if (typeof document === "undefined") return;
    const strip = document.getElementById("bs-global-status-strip");
    if (!strip) return;
    if (isManualMode()) {
      strip.innerHTML = "";
      strip.classList.add("hidden");
      return;
    }
    const board = root.BSUIBridge?.getComputedBoard?.();
    const pills = [];
    const seen = new Set();
    const addPill = (key, cls, icon, text) => {
      if (seen.has(key)) return;
      seen.add(key);
      pills.push(`<span class="bs-status-pill ${cls}"><span>${icon} ${text}</span></span>`);
    };
    if (board?.players) {
      for (const side of ["p1", "p2"]) {
        const r = board.players[side]?.restrictions;
        if (!r) continue;
        const lbl = side.toUpperCase();
        if (r.maxLifeLossPerAttack != null) addPill(`mll_${lbl}_${r.maxLifeLossPerAttack}`, "is-shield", "🛡️", `${lbl} 單次攻擊最多扣 ${r.maxLifeLossPerAttack} 血`);
        if (r.noBurst) addPill(`nb_${lbl}`, "is-debuff", "🚫", `${lbl} 不可發動爆裂`);
        if (r.noMagic) addPill(`nm_${lbl}`, "is-debuff", "🚫", `${lbl} 不可使用 Magic`);
        if (r.noHandUse) addPill(`nhu_${lbl}`, "is-debuff", "🚫", `${lbl} 不可使用手牌卡牌`);
        if (r.noDeckMill) addPill(`ndm_${lbl}`, "is-shield", "🛡️", `${lbl} 卡組不可破棄`);
        if (r.noEndAttackStep) addPill(`nea_${lbl}`, "is-debuff", "⚔️", `${lbl} 不可結束攻擊階段`);
        if (r.lifeCannotHitZeroByEffect) addPill(`l0_${lbl}`, "is-shield", "🛡️", `${lbl} 效果無法扣血至 0`);
        if (r.skipNextMainStep) addPill(`snm_${lbl}`, "is-debuff", "⏭️", `${lbl} 下回合跳過主要階段`);
      }
    }
    if (pills.length) {
      strip.innerHTML = pills.join("");
      strip.classList.toggle("has-battle-lock", Boolean(hasBattleLockBanner));
      strip.classList.remove("hidden");
    } else {
      strip.innerHTML = "";
      strip.classList.add("hidden");
    }
  };

  root.cancelPendingHandPick = function () {
    const st = safeState();
    if (st) st.pendingHandPick = null;
    if (typeof document !== "undefined") {
      document.getElementById("oa-opponent-hand-pick-modal")?.classList.add("hidden");
    }
    root.updateRoomState?.();
  };

  root.clearAllReadyBursts = function () {
    if (typeof document === "undefined") return;
    document.querySelectorAll(".card.burst-ready-glow").forEach(el => el.classList.remove("burst-ready-glow"));
  };

  // =========================================================================
  // 4. Phase Bar, Cut-In Banner, First Turn Opening & Manual Temp Buff Modal
  // =========================================================================
  let phaseBannerWrapEl = null;
  let phaseBannerCloseTimer = null;
  let phaseBannerAnims = [];
  let phaseBannerClosing = false;
  root.__lastSeenPhaseBannerId = root.__lastSeenPhaseBannerId || "";

  let autoTurnEnabled = true;
  try {
    if (typeof localStorage !== "undefined" && localStorage.getItem("bs_autoturn_enabled") === "0") {
      autoTurnEnabled = false;
    }
  } catch (_e) {}
  let autoTurnRunId = 0;
  const activeBannerWaiters = new Set();
  let pendingEndTurnAutoTimer = null;
  let pendingEndTurnAutoFn = null;

  root.isAutoTurnEnabled = function () {
    return Boolean(autoTurnEnabled);
  };

  root.toggleAutoTurnEnabled = function () {
    autoTurnEnabled = !autoTurnEnabled;
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem("bs_autoturn_enabled", autoTurnEnabled ? "1" : "0");
      }
    } catch (_e) {}
    ensurePhaseBarMounted();
    return autoTurnEnabled;
  };

  function flushBannerWaiters() {
    if (pendingEndTurnAutoTimer) {
      clearTimeout(pendingEndTurnAutoTimer);
      pendingEndTurnAutoTimer = null;
      const fn = pendingEndTurnAutoFn;
      pendingEndTurnAutoFn = null;
      if (typeof fn === "function") fn();
    }
    const list = [...activeBannerWaiters];
    activeBannerWaiters.clear();
    list.forEach(done => { try { done(); } catch (_e) {} });
  }

  function bannerWait(ms) {
    if (root.__bsSandboxSilent || ms <= 0) return Promise.resolve();
    return new Promise(resolve => {
      let settled = false;
      let timer = null;
      const done = () => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        activeBannerWaiters.delete(done);
        resolve();
      };
      activeBannerWaiters.add(done);
      timer = setTimeout(done, ms);
    });
  }

  root.cancelAutoTurnSequence = function () {
    autoTurnRunId++;
    if (pendingEndTurnAutoTimer) {
      clearTimeout(pendingEndTurnAutoTimer);
      pendingEndTurnAutoTimer = null;
    }
    pendingEndTurnAutoFn = null;
    const list = [...activeBannerWaiters];
    activeBannerWaiters.clear();
    list.forEach(done => { try { done(); } catch (_e) {} });
  };

  function ensurePhaseBarMounted() {
    if (typeof document === "undefined") return;
    const st = safeState();
    if (!st) return;
    const hud = document.getElementById("center-divider-hud-box");
    const turnBadge = document.getElementById("turn-counter-badge");
    const endBtn = document.getElementById("btn-end-turn-phase");
    if (!hud || !turnBadge) return;
    let bar = document.getElementById("bs-phase-bar");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "bs-phase-bar";
      bar.className = "bs-phase-bar";
      BS_PHASES.forEach(ph => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "bs-phase-btn";
        btn.dataset.phaseKey = ph.key;
        btn.textContent = ph.label;
        btn.title = `切換至「${ph.label}階段」（雙方即時同步）`;
        btn.onclick = e => {
          e.stopPropagation();
          const stNow = safeState();
          const prevPh = String(stNow?.currentPhase || "START").toUpperCase();
          root.setGamePhase?.(ph.key, { applyPhaseStepActions: prevPh !== ph.key });
        };
        bar.appendChild(btn);
      });
      turnBadge.insertAdjacentElement("afterend", bar);
    }
    let buffBtn = document.getElementById("btn-open-temp-buffs");
    if (!buffBtn && endBtn) {
      buffBtn = document.createElement("button");
      buffBtn.id = "btn-open-temp-buffs";
      buffBtn.type = "button";
      buffBtn.className = "bs-buff-open-btn";
      buffBtn.title = "手動賦予單卡或全體期間限定狀態 / BP 增減（雙方即時同步）";
      buffBtn.onclick = e => {
        e.stopPropagation();
        root.openTempBuffModal?.();
      };
      endBtn.insertAdjacentElement("beforebegin", buffBtn);
    }
    let autoBtn = document.getElementById("btn-toggle-autoturn");
    if (!autoBtn && endBtn) {
      autoBtn = document.createElement("button");
      autoBtn.id = "btn-toggle-autoturn";
      autoBtn.type = "button";
      autoBtn.className = "bs-autoturn-btn";
      autoBtn.title = "開啟後：結束回合會自動依序執行 開始 ➔ Core ➔ 抽牌 ➔ 回復 ➔ 主要階段，並於偵測到特別階段效果時詢問是否發動";
      autoBtn.onclick = e => {
        e.stopPropagation();
        root.toggleAutoTurnEnabled();
      };
      endBtn.insertAdjacentElement("beforebegin", autoBtn);
    }
    if (autoBtn) {
      autoBtn.textContent = autoTurnEnabled ? "🤖 自動回合: ON" : "🤖 自動回合: OFF";
      autoBtn.classList.toggle("is-off", !autoTurnEnabled);
    }
    if (buffBtn) {
      const cnt = Array.isArray(st.tempBuffs) ? st.tempBuffs.length : 0;
      const txt = cnt > 0 ? `⚡ 狀態 (${cnt})` : "⚡ 狀態";
      if (buffBtn.textContent !== txt) buffBtn.textContent = txt;
    }
    const cur = st.currentPhase || "START";
    const isT1 = !isManualMode() && !!st.isFirstTurn && (parseInt(st.turnCount, 10) || 1) === 1;
    const activePhases = isT1 ? BS_PHASES.filter(p => p.key !== "CORE" && p.key !== "ATTACK") : BS_PHASES;
    if (endBtn) {
      const idx = activePhases.findIndex(p => p.key === cur);
      const nextPh = idx >= 0 && idx < activePhases.length - 1 ? activePhases[idx + 1] : null;
      const nextLabel = nextPh ? `${nextPh.label}階段 ➔` : "結束回合";
      if (endBtn.textContent !== nextLabel) endBtn.textContent = nextLabel;
      endBtn.title = nextPh ? `進入「${nextPh.label}階段」` : "結束回合：回合數 +1 並開始對手回合";
      if (!nextPh) {
        endBtn.style.background = "rgba(153, 27, 27, 0.72)";
        endBtn.style.borderColor = "rgba(248, 113, 113, 0.85)";
        endBtn.style.color = "#fecaca";
      } else {
        endBtn.style.background = "";
        endBtn.style.borderColor = "";
        endBtn.style.color = "";
      }
    }
    const sig = `${cur}|${isT1 ? 1 : 0}`;
    if (bar.dataset.activePhase === sig) return;
    bar.dataset.activePhase = sig;
    bar.querySelectorAll(".bs-phase-btn").forEach(btn => {
      const k = btn.dataset.phaseKey;
      const isDisabled = isT1 && (k === "CORE" || k === "ATTACK");
      btn.classList.toggle("is-active", k === cur);
      btn.style.opacity = isDisabled ? "0.28" : "";
      btn.style.textDecoration = isDisabled ? "line-through" : "";
      btn.title = isDisabled ? `先攻第一回合沒有 ${k === "CORE" ? "Core" : "攻擊"}階段` : `切換至「${btn.textContent}階段」`;
    });
  }
  root.ensurePhaseBarMounted = ensurePhaseBarMounted;

  function accelerateCurrentPhaseBanner() {
    if (!phaseBannerWrapEl || !phaseBannerWrapEl.isConnected) {
      if (activeBannerWaiters.size > 0 || pendingEndTurnAutoTimer) flushBannerWaiters();
      return false;
    }
    phaseBannerAnims.forEach(a => {
      try { a.playbackRate = 6; } catch (_e) { try { a.finish(); } catch (_) {} }
    });
    if (phaseBannerCloseTimer) {
      clearTimeout(phaseBannerCloseTimer);
      phaseBannerCloseTimer = null;
    }
    if (!phaseBannerClosing) {
      phaseBannerClosing = true;
      const wrap = phaseBannerWrapEl;
      const banner = wrap.querySelector(".bs-phase-cutin-banner");
      if (banner && typeof banner.animate === "function") {
        const fastClose = banner.animate([
          { transform: "scaleY(1)", opacity: 1 },
          { transform: "scaleY(0)", opacity: 0 }
        ], { duration: 85, easing: "cubic-bezier(0.55, 0, 0.85, 0.45)", fill: "forwards" });
        fastClose.onfinish = () => {
          if (wrap.isConnected) wrap.remove();
          if (phaseBannerWrapEl === wrap) {
            phaseBannerWrapEl = null;
            phaseBannerClosing = false;
            phaseBannerAnims = [];
          }
        };
      } else {
        wrap.remove();
        phaseBannerWrapEl = null;
        phaseBannerClosing = false;
        phaseBannerAnims = [];
      }
    }
    flushBannerWaiters();
    return true;
  }
  root.accelerateCurrentPhaseBanner = accelerateCurrentPhaseBanner;

  if (typeof document !== "undefined") {
    document.addEventListener("pointerdown", () => {
      if ((phaseBannerWrapEl && phaseBannerWrapEl.isConnected) || activeBannerWaiters.size > 0 || pendingEndTurnAutoTimer) {
        accelerateCurrentPhaseBanner();
      }
    }, true);
  }

  function playPhaseBannerCutIn(phaseKey, ownerLabel = "", broadcast = false) {
    if (root.__bsSandboxSilent || typeof document === "undefined") return;
    const meta = PHASE_BANNER_META[phaseKey];
    if (!meta) return;
    const st = safeState();
    if (broadcast && st) {
      const bid = "pb_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
      st.lastPhaseBanner = { id: bid, phaseKey, ownerLabel, timestamp: Date.now() };
      root.__lastSeenPhaseBannerId = bid;
    }
    if (phaseBannerCloseTimer) {
      clearTimeout(phaseBannerCloseTimer);
      phaseBannerCloseTimer = null;
    }
    phaseBannerClosing = false;
    phaseBannerAnims = [];
    document.querySelectorAll(".bs-phase-cutin-wrap").forEach(el => el.remove());
    const wrap = document.createElement("div");
    wrap.className = "bs-phase-cutin-wrap";
    const banner = document.createElement("div");
    banner.className = "bs-phase-cutin-banner"
      + (phaseKey === "ATTACK" ? " is-attack-banner" : "")
      + ((phaseKey === "TURN_END" || phaseKey === "END") ? " is-end-banner" : "");
    const inner = document.createElement("div");
    inner.className = "bs-phase-cutin-inner";
    inner.innerHTML =
      `<div class="bs-phase-cutin-en">${meta.en}</div>` +
      `<div class="bs-phase-cutin-zh">${meta.zh}</div>` +
      (ownerLabel ? `<div class="bs-phase-cutin-sub">${ownerLabel}</div>` : "");
    const sheen = document.createElement("div");
    sheen.className = "bs-phase-cutin-sheen";
    banner.appendChild(inner);
    banner.appendChild(sheen);
    wrap.appendChild(banner);
    document.body.appendChild(wrap);
    phaseBannerWrapEl = wrap;
    if (typeof banner.animate === "function") {
      const a1 = banner.animate([
        { transform: "scaleY(0)", opacity: 0.2 },
        { transform: "scaleY(1.04)", opacity: 1, offset: 0.78 },
        { transform: "scaleY(1)", opacity: 1 }
      ], { duration: 190, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "forwards" });
      const a2 = inner.animate([
        { transform: "scale(0.9)", opacity: 0 },
        { transform: "scale(1)", opacity: 1 }
      ], { duration: 200, delay: 25, easing: "cubic-bezier(0.16, 1, 0.3, 1)", fill: "both" });
      const a3 = sheen.animate([
        { transform: "translateX(-145%) skewX(-22deg)", opacity: 0 },
        { transform: "translateX(-35%) skewX(-22deg)", opacity: 0.95, offset: 0.16 },
        { transform: "translateX(275%) skewX(-22deg)", opacity: 0.95, offset: 0.84 },
        { transform: "translateX(350%) skewX(-22deg)", opacity: 0 }
      ], { duration: 640, delay: 200, easing: "cubic-bezier(0.32, 0.08, 0.24, 1)", fill: "both" });
      phaseBannerAnims = [a1, a2, a3];
    }
    phaseBannerCloseTimer = setTimeout(() => {
      phaseBannerCloseTimer = null;
      if (!wrap.isConnected || phaseBannerClosing) return;
      phaseBannerClosing = true;
      if (typeof banner.animate === "function") {
        const closeAnim = banner.animate([
          { transform: "scaleY(1)", opacity: 1 },
          { transform: "scaleY(0)", opacity: 0 }
        ], { duration: 200, easing: "cubic-bezier(0.55, 0, 0.85, 0.45)", fill: "forwards" });
        phaseBannerAnims.push(closeAnim);
        closeAnim.onfinish = () => {
          if (wrap.isConnected) wrap.remove();
          if (phaseBannerWrapEl === wrap) {
            phaseBannerWrapEl = null;
            phaseBannerClosing = false;
            phaseBannerAnims = [];
          }
        };
      } else {
        wrap.remove();
        phaseBannerWrapEl = null;
        phaseBannerClosing = false;
        phaseBannerAnims = [];
      }
    }, 900);
  }
  root.playPhaseBannerCutIn = playPhaseBannerCutIn;

  function pruneExpiredTempBuffs(reason, prevPhase) {
    const st = safeState();
    if (!st || !Array.isArray(st.tempBuffs) || !st.tempBuffs.length) return false;
    const before = st.tempBuffs.length;
    const curTurn = parseInt(st.turnCount, 10) || 1;
    const activeTurn = st.activeTurnPlayer || (curTurn % 2 === 1 ? "p1" : "p2");
    st.tempBuffs = st.tempBuffs.filter(b => {
      if (!b) return false;
      if (b.scope === "CARD") {
        const c = st.cards?.[b.targetCardId];
        if (!c || !c.zone?.startsWith("field-")) return false;
      }
      if (reason === "BATTLE" && (b.duration === "BATTLE" || b.until === "BATTLE")) return false;
      if (reason === "PHASE" && prevPhase === "ATTACK" && st.currentPhase !== "ATTACK" && (b.duration === "BATTLE" || b.until === "BATTLE")) {
        return false;
      }
      if (reason === "END_TURN") {
        if (b.duration === "BATTLE" || b.duration === "TURN") return false;
        if (b.duration === "NEXT_START" && activeTurn === b.createdByOwner && curTurn > (b.createdTurn || 0)) {
          return false;
        }
      }
      return true;
    });
    return st.tempBuffs.length !== before;
  }
  root.pruneExpiredTempBuffs = pruneExpiredTempBuffs;

  // Clean manual-mode tabletop fallbacks (BSUIBridge overrides these in Auto mode)
  root.setGamePhase = function (phaseKey) {
    const st = safeState();
    if (!st || !BS_PHASES.some(p => p.key === phaseKey)) return;
    const prev = st.currentPhase || "START";
    st.currentPhase = phaseKey;
    if (prev === "ATTACK" && phaseKey !== "ATTACK") {
      st.activeBattle = null;
      for (const c of Object.values(st.cards || {})) {
        if (c.battleState) c.battleState = "";
      }
    }
    pruneExpiredTempBuffs("PHASE", prev);
    ensurePhaseBarMounted();
    if (prev !== phaseKey) {
      const activeOwner = (st.activeTurnPlayer || "p1").toUpperCase();
      playPhaseBannerCutIn(phaseKey, `${activeOwner} 回合`, true);
    }
    root.updateAllUI?.();
    root.updateRoomState?.();
  };

  root.endTurnPhase = function () {
    const st = safeState();
    if (!st) return;
    const prevPhase = st.currentPhase || "START";
    const endingOwner = st.activeTurnPlayer || "p1";
    const nextOwner = endingOwner === "p1" ? "p2" : "p1";
    st.turnCount = (parseInt(st.turnCount, 10) || 1) + 1;
    st.currentPhase = "START";
    st.isFirstTurn = false;
    st.activeTurnPlayer = nextOwner;
    st.activeBattle = null;
    for (const c of Object.values(st.cards || {})) {
      if (c.battleState) c.battleState = "";
    }
    pruneExpiredTempBuffs("END_TURN", prevPhase);
    playPhaseBannerCutIn("TURN_END", `${endingOwner.toUpperCase()} 回合結束`, true);
    root.updateTurnCounterUI?.();
    ensurePhaseBarMounted();
    root.updateAllUI?.();
    root.updateRoomState?.();
  };

  root.advanceNextPhaseOrEndTurn = function () {
    const st = safeState();
    if (!st) return;
    const cur = st.currentPhase || "START";
    const isT1 = !isManualMode() && !!st.isFirstTurn && (parseInt(st.turnCount, 10) || 1) === 1;
    const activePhases = isT1 ? BS_PHASES.filter(p => p.key !== "CORE" && p.key !== "ATTACK") : BS_PHASES;
    const idx = activePhases.findIndex(p => p.key === cur);
    if (idx >= 0 && idx < activePhases.length - 1) {
      root.setGamePhase(activePhases[idx + 1].key);
    } else {
      root.endTurnPhase();
    }
  };

  async function waitForNoPendingPrompt(myRun) {
    while (myRun === autoTurnRunId && !isManualMode() && root.BSUIBridge?.hasPendingPrompt?.()) {
      await new Promise(r => setTimeout(r, 80));
    }
    return myRun === autoTurnRunId && !isManualMode();
  }

  async function runAutoTurnSequence(owner, skipCore = false) {
    const myRun = ++autoTurnRunId;
    const ow = owner === "p2" ? "p2" : "p1";
    const ownerTag = skipCore
      ? `${ow.toUpperCase()} 先攻第一回合（無 Core／攻擊階段）`
      : `${ow.toUpperCase()} 回合`;

    const stepPhase = async (phaseKey, bannerKey, applyActions, skipDispatch = false) => {
      if (myRun !== autoTurnRunId || isManualMode()) return null;
      const stNow = safeState();
      const preTrash = Number(stNow?.[`${ow}_trash_core`] || 0);
      const preSoulInTrash = stNow?.soulCoreLocation?.[ow] === "trash";
      let res = null;
      let actualBannerKey = bannerKey || phaseKey;

      if (!skipDispatch && root.BSUIBridge && typeof root.BSUIBridge.setGamePhaseV2 === "function") {
        res = root.BSUIBridge.setGamePhaseV2(phaseKey, {
          force: true,
          applyPhaseStepActions: Boolean(applyActions),
          skipBanner: true
        });
        if (res?.status === "CANCELLED") return null;
        if (res?.skippedMainStep) actualBannerKey = "ATTACK";
      } else if (!skipDispatch && stNow) {
        stNow.currentPhase = phaseKey;
        ensurePhaseBarMounted();
        root.updateAllUI?.();
        root.updateRoomState?.();
      }

      if (phaseKey === "REFRESH" && (preTrash > 0 || preSoulInTrash) && !root.__bsSandboxSilent) {
        const totalRec = preTrash + (preSoulInTrash ? 1 : 0);
        if (typeof root.triggerCounterKeyFlash === "function") {
          root.triggerCounterKeyFlash(`${ow}_trash_core`, -totalRec);
          root.triggerCounterKeyFlash(`${ow}_reserve`, totalRec);
        }
        if (typeof root.playCoreTransferAnimation === "function") {
          root.playCoreTransferAnimation(`trash-core-box-${ow}`, `reserve-box-${ow}`, `⟳ 回復階段 (+${totalRec} RESERVE)`, "refresh", totalRec);
        }
      }

      ensurePhaseBarMounted();
      playPhaseBannerCutIn(actualBannerKey, ownerTag, true);
      if (res?.status === "PENDING_PROMPT" || root.BSUIBridge?.hasPendingPrompt?.()) {
        if (!await waitForNoPendingPrompt(myRun)) return null;
      }
      await bannerWait(980);
      if (myRun !== autoTurnRunId || isManualMode()) return null;
      return res || { status: "FULL", phase: String(safeState()?.currentPhase || phaseKey).toLowerCase() };
    };

    if (skipCore) {
      if (!await stepPhase("START", "FIRST_OPEN", false, false)) return false;
      if (!await stepPhase("DRAW", "DRAW", true, false)) return false;
      if (!await stepPhase("REFRESH", "REFRESH", true, false)) return false;
      await stepPhase("MAIN", "MAIN", false, false);
      return true;
    }

    if (!await stepPhase("START", "START", false, true)) return false;
    if (!await stepPhase("CORE", "CORE", true, false)) return false;
    if (!await stepPhase("DRAW", "DRAW", true, false)) return false;
    if (!await stepPhase("REFRESH", "REFRESH", true, false)) return false;
    await stepPhase("MAIN", "MAIN", false, false);
    return true;
  }
  root.runAutoTurnSequence = runAutoTurnSequence;

  root.scheduleAutoTurnAfterEndTurn = function (nextOwner) {
    if (!autoTurnEnabled || isManualMode() || root.__bsSandboxSilent) return false;
    if (pendingEndTurnAutoTimer) clearTimeout(pendingEndTurnAutoTimer);
    pendingEndTurnAutoFn = () => {
      runAutoTurnSequence(nextOwner, false);
    };
    pendingEndTurnAutoTimer = setTimeout(() => {
      pendingEndTurnAutoTimer = null;
      const fn = pendingEndTurnAutoFn;
      pendingEndTurnAutoFn = null;
      if (typeof fn === "function") fn();
    }, 1050);
    return true;
  };

  root.startFirstTurnOpening = function (owner) {
    const st = safeState();
    if (!st) return;
    const firstOwner = owner === "p2" ? "p2" : "p1";
    st.activeTurnPlayer = firstOwner;
    st.turnCount = 1;
    st.isFirstTurn = true;
    st.currentPhase = "START";
    if (!isManualMode() && autoTurnEnabled && !root.__bsSandboxSilent && root.BSUIBridge && typeof root.BSUIBridge.setGamePhaseV2 === "function") {
      runAutoTurnSequence(firstOwner, true);
      return;
    }
    if (!isManualMode() && root.BSUIBridge && typeof root.BSUIBridge.setGamePhaseV2 === "function") {
      root.BSUIBridge.setGamePhaseV2("START", { force: true, interactivePrompts: false });
      playPhaseBannerCutIn("FIRST_OPEN", `${firstOwner.toUpperCase()} 先攻第一回合（無 Core／攻擊階段）`, true);
      ensurePhaseBarMounted();
      return;
    }
    st.currentPhase = "DRAW";
    ensurePhaseBarMounted();
    playPhaseBannerCutIn("FIRST_OPEN", `${firstOwner.toUpperCase()} 先攻第一回合（無 Core／攻擊階段）`, true);
    root.updateAllUI?.();
    root.updateRoomState?.();
  };

  // Temp Buff Modal (manual tabletop support)
  function escapeHtmlSimple(str) {
    if (typeof root.escapeHtml === "function") return root.escapeHtml(str);
    return String(str || "").replace(/[&<>"']/g, ch => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"
    }[ch]));
  }

  function populateTempBuffTargetSelect(preselectCardId) {
    if (typeof document === "undefined") return;
    const st = safeState();
    const sel = document.getElementById("bs-buff-target-select");
    if (!sel || !st) return;
    sel.innerHTML = "";
    const grpGlobal = document.createElement("optgroup");
    grpGlobal.label = "全體戰魂（全局光環）";
    [
      { val: "PLAYER_ALL:p1", label: "P1 我方全體戰魂" },
      { val: "PLAYER_ALL:p2", label: "P2 全體戰魂" }
    ].forEach(opt => {
      const o = document.createElement("option");
      o.value = opt.val;
      o.textContent = opt.label;
      grpGlobal.appendChild(o);
    });
    sel.appendChild(grpGlobal);
    const fieldCards = Object.values(st.cards || {}).filter(
      c => c.zone?.startsWith("field-") && !c.braveHostId && !c.adventHostId && !c.isFaceDown
    );
    if (fieldCards.length) {
      const grpCards = document.createElement("optgroup");
      grpCards.label = "單張場上卡牌";
      fieldCards.forEach(c => {
        const cat = safeLookupCatalog(c);
        const o = document.createElement("option");
        o.value = "CARD:" + c.id;
        o.textContent = `[${(c.owner || "p1").toUpperCase()}] ${cat?.name || c.catalogNumber || c.id}`;
        grpCards.appendChild(o);
      });
      sel.appendChild(grpCards);
    }
    if (preselectCardId && st.cards?.[preselectCardId]?.zone?.startsWith("field-")) {
      sel.value = "CARD:" + preselectCardId;
    } else if (st.viewMode === "P2") {
      sel.value = "PLAYER_ALL:p2";
    } else {
      sel.value = "PLAYER_ALL:p1";
    }
  }

  function renderActiveTempBuffsList() {
    if (typeof document === "undefined") return;
    const st = safeState();
    const list = document.getElementById("bs-buff-active-list");
    if (!list || !st) return;
    const buffs = Array.isArray(st.tempBuffs) ? st.tempBuffs : [];
    if (!buffs.length) {
      list.innerHTML = '<div class="text-center text-stone-500 text-xs py-3">目前沒有期間限定狀態。</div>';
      return;
    }
    list.innerHTML = "";
    buffs.forEach(b => {
      const row = document.createElement("div");
      row.className = "bs-buff-active-item";
      let targetTxt = b.scope === "PLAYER_ALL" ? `${(b.targetPlayer || "p1").toUpperCase()} 全體` : b.targetCardId;
      if (b.scope === "CARD") {
        const c = st.cards?.[b.targetCardId];
        targetTxt = c ? `[${(c.owner || "p1").toUpperCase()}] ${safeLookupCatalog(c)?.name || c.catalogNumber || c.id}` : "(已離場)";
      }
      const left = document.createElement("div");
      left.className = "min-w-0 flex-1";
      left.innerHTML = `<div class="font-bold text-[#fef08a] truncate">${escapeHtmlSimple(b.label)} <span class="text-[10px] text-stone-400">(${DURATION_LABEL[b.duration] || b.duration})</span></div><div class="text-[10px] text-stone-400 truncate">目標：${escapeHtmlSimple(targetTxt)}</div>`;
      const del = document.createElement("button");
      del.type = "button";
      del.className = "text-rose-300 hover:text-white border border-rose-500/50 px-2 py-0.5 rounded-sm text-xs font-bold cursor-pointer";
      del.textContent = "✕";
      del.onclick = () => root.removeTempBuff(b.id);
      row.append(left, del);
      list.appendChild(row);
    });
  }

  root.openTempBuffModal = function (preselectCardId = null) {
    root.hideCardPreview?.();
    populateTempBuffTargetSelect(preselectCardId);
    renderActiveTempBuffsList();
    if (typeof document !== "undefined") {
      document.getElementById("bs-temp-buff-modal")?.classList.remove("hidden");
    }
  };

  root.closeTempBuffModal = function () {
    if (typeof document !== "undefined") {
      document.getElementById("bs-temp-buff-modal")?.classList.add("hidden");
    }
  };

  function pushTempBuff(label, bpDelta, maxLv) {
    const st = safeState();
    if (!st || typeof document === "undefined") return;
    const targetVal = document.getElementById("bs-buff-target-select")?.value || "PLAYER_ALL:p1";
    const duration = document.getElementById("bs-buff-duration-select")?.value || "TURN";
    const [scope, targetKey] = targetVal.split(":");
    const targetPlayer = scope === "CARD" ? (st.cards?.[targetKey]?.owner || "p1") : targetKey;
    const creator = st.viewMode === "P2" ? "p2" : "p1";
    st.tempBuffs = Array.isArray(st.tempBuffs) ? st.tempBuffs : [];
    st.tempBuffs.push({
      id: "buff_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6),
      scope: scope === "CARD" ? "CARD" : "PLAYER_ALL",
      targetCardId: scope === "CARD" ? targetKey : null,
      targetPlayer,
      label: String(label || "").trim().slice(0, 24) || (bpDelta ? `BP${bpDelta > 0 ? "+" : ""}${bpDelta}` : "狀態"),
      bpDelta: Number(bpDelta) || 0,
      maxLv: !!maxLv,
      duration,
      createdTurn: parseInt(st.turnCount, 10) || 1,
      createdByOwner: creator
    });
    renderActiveTempBuffsList();
    root.updateAllUI?.();
    root.updateRoomState?.();
  }

  root.applyQuickTempBuff = function (label, bpDelta, maxLv) {
    pushTempBuff(label, bpDelta, maxLv);
  };

  root.applyCustomTempBuff = function () {
    if (typeof document === "undefined") return;
    const bpEl = document.getElementById("bs-buff-custom-bp");
    const lblEl = document.getElementById("bs-buff-custom-label");
    const bp = parseInt(bpEl?.value || "0", 10) || 0;
    const lbl = (lblEl?.value || "").trim();
    if (!bp && !lbl) return;
    pushTempBuff(lbl || `BP${bp > 0 ? "+" : ""}${bp}`, bp, false);
    if (bpEl) bpEl.value = "";
    if (lblEl) lblEl.value = "";
  };

  root.removeTempBuff = function (buffId) {
    const st = safeState();
    if (!st || !Array.isArray(st.tempBuffs)) return;
    st.tempBuffs = st.tempBuffs.filter(b => b.id !== buffId);
    renderActiveTempBuffsList();
    root.updateAllUI?.();
    root.updateRoomState?.();
  };

  root.clearAllTempBuffs = function () {
    const st = safeState();
    if (!st) return;
    st.tempBuffs = [];
    renderActiveTempBuffsList();
    root.updateAllUI?.();
    root.updateRoomState?.();
  };

  let previewBuffBtn = null;
  if (typeof document !== "undefined") {
    const buffModalEl = document.getElementById("bs-temp-buff-modal");
    if (buffModalEl) {
      buffModalEl.addEventListener("pointerdown", e => {
        if (e.target === buffModalEl) {
          e.stopPropagation();
          root.closeTempBuffModal();
        }
      });
    }
    const previewRow = document.getElementById("preview-action-row");
    previewBuffBtn = document.getElementById("preview-temp-buff-btn");
    if (previewRow && !previewBuffBtn) {
      previewBuffBtn = document.createElement("button");
      previewBuffBtn.id = "preview-temp-buff-btn";
      previewBuffBtn.type = "button";
      previewBuffBtn.className = "hidden pointer-events-auto";
      previewBuffBtn.style.cssText = "border:1px solid #c084fc;background:#1e1028ee;color:#f3e8ff;padding:7px 14px;margin-top:7px;border-radius:3px;cursor:pointer;font-weight:700;";
      previewBuffBtn.textContent = "⚡ 狀態";
      previewBuffBtn.onpointerdown = e => e.stopPropagation();
      previewBuffBtn.onclick = e => {
        e.preventDefault();
        e.stopPropagation();
        const cid = typeof activePreviewCardId !== "undefined" ? activePreviewCardId : root.activePreviewCardId;
        if (cid) root.openTempBuffModal(cid);
      };
      previewRow.appendChild(previewBuffBtn);
    }
  }

  // =========================================================================
  // 5. ComputedStateV2-Powered Card Stats, Symbols & Preview
  // =========================================================================
  function collectManualTempBuffDelta(card) {
    const st = safeState();
    const buffs = Array.isArray(st?.tempBuffs) ? st.tempBuffs : [];
    let bpDelta = 0;
    let maxLvOverride = false;
    const pills = [];
    for (const tb of buffs) {
      if (!tb) continue;
      const applies = (tb.scope === "CARD" && (tb.targetCardId === card.id || tb.cardId === card.id))
        || (tb.scope === "PLAYER_ALL" && tb.targetPlayer === card.owner);
      if (!applies) continue;
      if (tb.bpDelta) bpDelta += Number(tb.bpDelta || 0);
      if (tb.maxLv) maxLvOverride = true;
      pills.push({ label: `⚡${tb.label}`, cls: "is-temp" });
    }
    return { bpDelta, maxLvOverride, pills };
  }

  root.getCardEffectiveLvAndBp = function (card) {
    if (!card) return { lv: 0, bp: 0, maxLvOverride: false };
    const st = safeState() || {};
    const cat = safeLookupCatalog(card);
    const tb = collectManualTempBuffDelta(card);
    if (!isManualMode() && root.BSUIBridge && typeof root.BSUIBridge.getEffectiveCardStats === "function") {
      const comp = root.BSUIBridge.getEffectiveCardStats(card, st);
      if (comp) {
        let lv = Number(comp.effectiveLv || 0);
        let bp = Number(comp.effectiveBp || 0);
        const maxLv = Boolean(comp.treatAsMaxLv || tb.maxLvOverride);
        if (tb.maxLvOverride && Array.isArray(cat?.levels) && cat.levels.length) {
          const top = [...cat.levels].sort((a, b) => Number(b.level) - Number(a.level))[0];
          if (top && top.level > lv) {
            bp = Math.max(0, bp - (comp.baseBp || 0) + Number(top.bp || 0));
            lv = top.level;
          }
        }
        bp = Math.max(0, bp + tb.bpDelta);
        return { lv, bp, maxLvOverride: maxLv };
      }
    }
    if (!cat || !Array.isArray(cat.levels) || !cat.levels.length) {
      return { lv: 1, bp: Math.max(0, tb.bpDelta), maxLvOverride: tb.maxLvOverride };
    }
    const countVal = Number(st[card.owner + "_count"] || 0);
    const coreVal = typeof root.getDisplayedCardCoreCount === "function" ? root.getDisplayedCardCoreCount(card) : (card.cores || 0);
    const sorted = [...cat.levels].sort((a, b) => Number(b.level) - Number(a.level));
    const lvObj = tb.maxLvOverride
      ? sorted[0]
      : sorted.find(l => (l.count != null ? countVal >= l.count : coreVal >= l.core));
    const effLv = lvObj ? Number(lvObj.level || 0) : 0;
    const braveAdd = typeof root.braveBonusFor === "function" ? root.braveBonusFor(card) : 0;
    const ocAdd = (cat.oc && countVal >= cat.oc.count) ? Number(cat.oc.bp || 0) : 0;
    const effBp = lvObj ? Math.max(0, Number(lvObj.bp || 0) + ocAdd + braveAdd + tb.bpDelta) : 0;
    return { lv: effLv, bp: effBp, maxLvOverride: tb.maxLvOverride };
  };

  root.collectExtraFieldSymbols = function (owner) {
    const extra = {};
    const perCard = {};
    const st = safeState();
    if (!st) return extra;
    if (!isManualMode() && root.BSUIBridge && typeof root.BSUIBridge.getComputedBoard === "function") {
      const board = root.BSUIBridge.getComputedBoard(st);
      if (board?.cards) {
        for (const comp of Object.values(board.cards)) {
          if (!comp || comp.controller !== owner || comp.zone !== "field" || comp.faceDown || comp.isStandbyLeaving) continue;
          const baseCount = Array.isArray(comp.baseSymbols) ? comp.baseSymbols.length : 0;
          const braveCount = Array.isArray(comp.braveSymbols) ? comp.braveSymbols.length : 0;
          const delta = Math.max(0, Number(comp.symbols || 0) - baseCount - braveCount);
          if (delta > 0) {
            const col = comp.colors?.[0] || "紅";
            extra[col] = (extra[col] || 0) + delta;
            perCard[comp.id] ||= {};
            perCard[comp.id][col] = (perCard[comp.id][col] || 0) + delta;
          }
        }
      }
    }
    root.__perCardExtraSymbols = root.__perCardExtraSymbols || {};
    root.__perCardExtraSymbols[owner] = perCard;
    return extra;
  };

  root.getCardTotalSymbolCount = function (card) {
    if (!card) return 1;
    const st = safeState() || {};
    if (!isManualMode() && root.BSUIBridge && typeof root.BSUIBridge.getEffectiveCardStats === "function") {
      const comp = root.BSUIBridge.getEffectiveCardStats(card, st);
      if (comp && comp.symbols != null) return Math.max(0, Number(comp.symbols));
    }
    let total = 0;
    const cat = safeLookupCatalog(card);
    if (cat?.symbol && typeof root.parseBsSymbolMap === "function") {
      for (const v of Object.values(root.parseBsSymbolMap(cat.symbol))) total += (v || 0);
    }
    if (typeof root.braveChildren === "function") {
      for (const bc of root.braveChildren(card)) {
        const bCat = safeLookupCatalog(bc);
        if (bCat?.symbol && typeof root.parseBsSymbolMap === "function") {
          for (const v of Object.values(root.parseBsSymbolMap(bCat.symbol))) total += (v || 0);
        }
      }
    }
    return total;
  };

  const baseRenderCardStats = typeof root.renderCardStats === "function" ? root.renderCardStats : null;
  root.renderCardStats = function (card, el) {
    if (baseRenderCardStats) baseRenderCardStats.apply(this, arguments);
    if (!card || !el) return;
    const inActiveField = !card.braveHostId && !card.adventHostId && !card.isFaceDown && card.zone?.startsWith("field-");
    if (!inActiveField) {
      if (el.dataset.contSig) {
        el.dataset.contSig = "";
        el.querySelector(".card-cont-badges")?.remove();
      }
      return;
    }
    const cat = safeLookupCatalog(card);
    const liveStat = root.getCardEffectiveLvAndBp(card);
    if (cat?.levels?.length && liveStat) {
      const badge = el.querySelector(".card-level-badge");
      if (badge) {
        const nextTxt = liveStat.lv ? `Lv${liveStat.lv}${liveStat.bp ? " / BP " + liveStat.bp : ""}` : "Lv —";
        if (badge.textContent !== nextTxt) badge.textContent = nextTxt;
      }
      if (typeof root.trackCardLvBpAnimation === "function") {
        root.trackCardLvBpAnimation(card.id, el, liveStat.lv || 0, liveStat.bp || 0);
      }
    }
    const badges = [];
    const seen = new Set();
    const pushBadge = (label, cls) => {
      if (seen.has(label) || badges.length >= 4) return;
      seen.add(label);
      badges.push({ label, cls });
    };
    const rotDeg = ((Number(card.rotation || 0) % 360) + 360) % 360;
    if (card.battleState === "attacking") pushBadge("⚔️攻擊中", "is-temp");
    else if (card.battleState === "blocking") pushBadge("🛡️防禦中", "is-armor");
    else if (rotDeg >= 180) pushBadge("💤重疲勞", "is-cond");
    collectManualTempBuffDelta(card).pills.forEach(p => pushBadge(p.label, p.cls));

    if (!isManualMode() && root.BSUIBridge?.getEffectiveCardStats) {
      const comp = root.BSUIBridge.getEffectiveCardStats(card);
      if (comp) {
        if (comp.immunity?.superHeavyArmor?.size) pushBadge(`🛡️超重裝甲:${[...comp.immunity.superHeavyArmor].join("")}`, "is-armor");
        else if (comp.immunity?.heavyArmor?.size) pushBadge(`🛡️重裝甲:${[...comp.immunity.heavyArmor].join("")}`, "is-armor");
        else if (comp.immunity?.armor?.size) pushBadge(`🛡️裝甲:${[...comp.immunity.armor].join("")}`, "is-armor");
        if (comp.restrictions?.unblockable) pushBadge("⚡不可阻擋", "is-cond");
        if (comp.treatAsMaxLv) pushBadge("🔥最高Lv", "is-cond");
      }
    }
    const sig = badges.map(b => b.label).join("|");
    if (el.dataset.contSig === sig) return;
    el.dataset.contSig = sig;
    el.querySelector(".card-cont-badges")?.remove();
    if (badges.length) {
      const wrap = document.createElement("div");
      wrap.className = "card-cont-badges";
      badges.forEach(b => {
        const pill = document.createElement("span");
        pill.className = "card-cont-pill " + b.cls;
        pill.textContent = b.label;
        wrap.appendChild(pill);
      });
      el.appendChild(wrap);
    }
  };

  const baseShowPreview = typeof root.showCardPreviewNextToElement === "function" ? root.showCardPreviewNextToElement : null;
  if (baseShowPreview) {
    root.showCardPreviewNextToElement = function (el, imgUrl, cardId, interactive) {
      baseShowPreview.apply(this, arguments);
      const st = safeState();
      const card = cardId ? st?.cards?.[cardId] : null;
      if (previewBuffBtn) {
        const showBtn = !!(interactive && card && card.zone?.startsWith("field-") && !card.isFaceDown && !card.braveHostId && !card.adventHostId);
        previewBuffBtn.classList.toggle("hidden", !showBtn);
      }
    };
  }

  // =========================================================================
  // 6. v2-Powered Card Action Buttons & Mini-Button Layout
  // =========================================================================
  function miniBtnOrder(btn) {
    const cl = btn.classList;
    if (cl.contains("mini-turn-btn")) return 1;
    if (cl.contains("mini-advent-release-btn")) return 2;
    if (cl.contains("mini-revive-btn")) return 3;
    if (cl.contains("mini-main-act-btn")) return 4;
    if (cl.contains("mini-flash-act-btn")) return 5;
    if (cl.contains("mini-accel-btn")) return 6;
    if (cl.contains("mini-manifest-btn")) return 7;
    if (cl.contains("mini-magic-use-btn")) return 8;
    return 0;
  }

  function estimateMiniBtnWidth(btn) {
    if (btn.offsetWidth > 0) return btn.offsetWidth;
    const txt = String(btn.textContent || "").trim();
    let w = 22;
    for (const ch of txt) {
      w += /[　-鿿＀-￯]/.test(ch) ? 11.5 : 8;
    }
    return Math.max(42, Math.ceil(w));
  }

  function layoutCardMiniButtons(el) {
    if (!el || !el.classList || el.classList.contains("advent-source") || el.classList.contains("brave-god-attached") || el.classList.contains("has-god-skills")) return;
    const btns = [...el.querySelectorAll(":scope > .mini-translate-btn")];
    if (!btns.length) return;
    btns.sort((a, b) => miniBtnOrder(a) - miniBtnOrder(b));
    if (btns.length === 1) {
      btns[0].style.setProperty("--mini-btn-x", "0px");
      btns[0].dataset.miniX = "1";
      return;
    }
    const gap = 6;
    const widths = btns.map(estimateMiniBtnWidth);
    const totalW = widths.reduce((s, w) => s + w, 0) + gap * (btns.length - 1);
    let cursor = -totalW / 2;
    btns.forEach((btn, i) => {
      const cx = Math.round(cursor + widths[i] / 2);
      btn.style.setProperty("--mini-btn-x", `${cx}px`);
      btn.dataset.miniX = "1";
      cursor += widths[i] + gap;
    });
  }
  root.layoutCardMiniButtons = layoutCardMiniButtons;

  root.getCardGodActiveFlashEffects = function (card) {
    if (!card || card.isFaceDown || card.isSoulState || !card.zone?.startsWith("zone-god-")) return [];
    const v2 = getV2CardEntry(card);
    return (v2?.effects || []).filter(e => {
      if (e.kind !== "TRIGGERED" || !Array.isArray(e.events) || !e.events.includes("FLASH_WINDOW")) return false;
      const act = e.activation || {};
      if (act.fromSoulState || act.fromHandFlash || act.fromHandAccel || act.fromTrashFlash) return false;
      const hdr = String(e.header || "");
      if (/【?(?:神技|契約技)\s*[:：]\s*\d+/.test(hdr)) return false;
      return true;
    });
  };

  root.getCardMainStepEffects = function (card) {
    if (!card || card.isFaceDown || card.isSoulState) return [];
    const v2 = getV2CardEntry(card);
    return (v2?.effects || []).filter(e =>
      e.kind === "TRIGGERED" && Array.isArray(e.events) && e.events.includes("MAIN_STEP_ACTIVATE")
    );
  };

  root.getCardFieldFlashEffects = function (card) {
    if (!card || card.isFaceDown) return [];
    const st = safeState() || {};
    if ((st.currentPhase || "") !== "ATTACK") return [];
    const inSoul = Boolean(card.isSoulState);
    const inMir = Boolean(!inSoul && card.zone?.startsWith("zone-burst-") && card.v2IsMirage);
    const inFld = Boolean(card.zone?.startsWith("field-"));
    if (!inFld && !inMir && !inSoul) return [];
    const activeSide = st.activeTurnPlayer || "p1";
    const v2 = getV2CardEntry(card);
    return (v2?.effects || []).filter(e => {
      if (e.kind !== "TRIGGERED" || !Array.isArray(e.events) || !e.events.includes("FLASH_WINDOW")) return false;
      const act = e.activation || {};
      if (act.fromHandAccel || act.fromHandChange || act.fromTrashFlash) return false;
      if (inSoul && !act.fromSoulState) return false;
      if (inMir ? !act.isMirage : act.isMirage) return false;
      if (act.phaseOwner === "self" && card.owner !== activeSide) return false;
      if (act.phaseOwner === "opponent" && card.owner === activeSide) return false;
      return true;
    });
  };

  root.getCardHandAccelEffects = function (card) {
    if (!card || !(card.zone?.startsWith("hand-") || card.zone?.startsWith("zone-openhand-"))) return [];
    const st = safeState() || {};
    const ph = st.currentPhase || "";
    if (ph !== "ATTACK" && ph !== "MAIN") return [];
    const activeTurnSide = st.activeTurnPlayer || "p1";
    const v2 = getV2CardEntry(card);
    return (v2?.effects || []).filter(e => {
      if (e.kind !== "TRIGGERED") return false;
      const act = e.activation || {};
      if (!(act.fromHandAccel || act.fromHandChange || act.fromHandFlash)) return false;
      if (act.fromHandFlash) {
        if (act.onlyPhase && ph !== act.onlyPhase) return false;
        if (act.phaseOwner === "self" && card.owner !== activeTurnSide) return false;
        if (act.phaseOwner === "opponent" && card.owner === activeTurnSide) return false;
      }
      if (Array.isArray(e.events) && e.events.length && !e.events.includes("FLASH_WINDOW") && !e.events.includes("MAIN_WINDOW")) {
        return false;
      }
      return true;
    });
  };

  function updateFieldMainActButton(el, card) {
    if (!el || !card) return;
    const st = safeState() || {};
    const isFieldCard = !isManualMode() && Boolean(card.zone?.startsWith("field-") && !card.isFaceDown && !card.isSoulState && !card.braveHostId && !card.adventHostId);
    const inOwnMain = (st.currentPhase || "") === "MAIN" && (st.activeTurnPlayer || "p1") === card.owner;
    const mainEffs = isFieldCard ? root.getCardMainStepEffects(card) : [];
    const show = Boolean(isFieldCard && inOwnMain && mainEffs.length > 0);
    el.classList.toggle("has-main-act", show);
    let btn = el.querySelector(":scope > .mini-main-act-btn");
    if (show) {
      if (!btn) {
        btn = document.createElement("button");
        btn.type = "button";
        btn.className = "mini-translate-btn mini-main-act-btn";
        btn.textContent = "⚡發動";
        btn.draggable = false;
        ["pointerdown", "mousedown", "dblclick", "dragstart"].forEach(ev => btn.addEventListener(ev, e => e.stopPropagation()));
        btn.onclick = e => {
          e.preventDefault();
          e.stopPropagation();
          root.activateCardMainStepEffect?.(card.id);
        };
        el.append(btn);
      }
      const curLv = root.getCardEffectiveLvAndBp(card).lv || 1;
      const lvOk = mainEffs.some(ef => !(ef.minLv > 0 && curLv < ef.minLv));
      btn.style.opacity = lvOk ? "1" : "0.5";
      btn.title = lvOk ? "點擊發動此卡的【主要步驟】效果" : "等級不足，無法發動主要步驟效果";
    } else {
      btn?.remove();
    }
  }

  function updateFieldFlashButton(el, card) {
    if (!el || !card) return;
    const show = !isManualMode() && Boolean((card.zone?.startsWith("field-") || card.zone?.startsWith("zone-burst-")) && !card.isFaceDown && !card.braveHostId && !card.adventHostId && root.getCardFieldFlashEffects(card).length > 0);
    el.classList.toggle("has-flash-act", show);
    let btn = el.querySelector(":scope > .mini-flash-act-btn");
    let changed = false;
    if (show) {
      if (!btn) {
        btn = document.createElement("button");
        btn.type = "button";
        btn.className = "mini-translate-btn mini-flash-act-btn";
        btn.textContent = "⚡Flash";
        btn.draggable = false;
        ["pointerdown", "mousedown", "dblclick", "dragstart"].forEach(ev => btn.addEventListener(ev, e => e.stopPropagation()));
        btn.onclick = e => {
          e.preventDefault();
          e.stopPropagation();
          root.activateCardFieldFlashEffect?.(card.id);
        };
        el.append(btn);
        changed = true;
      }
    } else if (btn) {
      btn.remove();
      changed = true;
    }
    if (changed) layoutCardMiniButtons(el);
  }

  function updateHandAccelButton(el, card) {
    if (!el || !card) return;
    const isOppHand = el.closest?.(".opponent-hand");
    const accelEffs = !isManualMode() && !isOppHand && card.zone?.startsWith("hand-") ? root.getCardHandAccelEffects(card) : [];
    const show = accelEffs.length > 0;
    el.classList.toggle("has-accel-act", show);
    let btn = el.querySelector(":scope > .mini-accel-btn");
    let changed = false;
    if (show) {
      if (!btn) {
        btn = document.createElement("button");
        btn.type = "button";
        btn.className = "mini-translate-btn mini-accel-btn";
        const isChg = accelEffs.some(e => e.activation?.fromHandChange);
        btn.textContent = isChg ? "⚡變換" : "⚡加速";
        btn.draggable = false;
        ["pointerdown", "mousedown", "dblclick", "dragstart"].forEach(ev => btn.addEventListener(ev, e => e.stopPropagation()));
        btn.onclick = e => {
          e.preventDefault();
          e.stopPropagation();
          root.activateCardHandAccel?.(card.id);
        };
        el.append(btn);
        changed = true;
      }
    } else if (btn) {
      btn.remove();
      changed = true;
    }
    if (changed) layoutCardMiniButtons(el);
  }

  // Register UI hooks for mini-buttons, preview buttons, and phase bar
  if (root.BSHookRegistry && typeof root.BSHookRegistry.register === "function") {
    root.BSHookRegistry.register("preview:hide", () => {
      if (previewBuffBtn) previewBuffBtn.classList.add("hidden");
    }, { id: "shellUi:hidePreview", priority: 70 });

    root.BSHookRegistry.register("ui:beforeUpdate", () => {
      const st = safeState();
      if (st) pruneExpiredTempBuffs("CHECK", st.currentPhase);
      ensurePhaseBarMounted();
    }, { id: "shellUi:beforeUpdate", priority: 70 });

    root.BSHookRegistry.register("ui:afterUpdate", () => {
      if (typeof document === "undefined") return;
      const st = safeState();
      if (!st) return;
      for (const c of Object.values(st.cards || {})) {
        const el = document.getElementById(c.id);
        if (!el) continue;
        if (c.zone?.startsWith("field-")) {
          if (el.classList.contains("mini-translation-source")) updateFieldMainActButton(el, c);
          updateFieldFlashButton(el, c);
          el.querySelector(":scope > .mini-accel-btn")?.remove();
          el.classList.remove("has-accel-act");
        } else if (c.zone?.startsWith("hand-")) {
          el.querySelector(":scope > .mini-main-act-btn")?.remove();
          el.querySelector(":scope > .mini-flash-act-btn")?.remove();
          el.classList.remove("has-main-act", "has-flash-act");
          updateHandAccelButton(el, c);
        } else if (c.zone?.startsWith("zone-burst-") && !c.isFaceDown) {
          updateFieldFlashButton(el, c);
        } else {
          el.querySelector(":scope > .mini-main-act-btn")?.remove();
          el.querySelector(":scope > .mini-flash-act-btn")?.remove();
          el.querySelector(":scope > .mini-accel-btn")?.remove();
          el.classList.remove("has-main-act", "has-flash-act", "has-accel-act");
        }
        if (el.classList.contains("mini-translation-source")) layoutCardMiniButtons(el);
      }
      root.renderGlobalStatusStrip(Boolean(document.getElementById("bs-battle-lock-banner") && !document.getElementById("bs-battle-lock-banner").classList.contains("hidden")));
    }, { id: "shellUi:afterUpdate", priority: 90 });
  }

  if (typeof root.renderZoneModalContent === "function") {
    const baseRenderZoneModal = root.renderZoneModalContent;
    root.renderZoneModalContent = function () {
      baseRenderZoneModal.apply(this, arguments);
      if (isManualMode() || typeof document === "undefined") return;
      const info = typeof currentModalInfo !== "undefined" ? currentModalInfo : root.currentModalInfo;
      if (!info || info.type !== "trash") return;
      const listEl = document.getElementById("zone-view-list");
      const getTrash = typeof root.getTrashCards === "function" ? root.getTrashCards : (typeof getTrashCards === "function" ? getTrashCards : null);
      if (!listEl || !getTrash) return;
      const st = safeState();
      const trashIds = getTrash(info.player).slice().reverse().map(c => c.id);
      [...listEl.children].forEach((tile, idx) => {
        const cid = trashIds[idx];
        const card = cid ? st?.cards?.[cid] : null;
        if (!card) return;
        const v2 = getV2CardEntry(card);
        const hasTrashFlash = (v2?.effects || []).some(e => e.kind === "TRIGGERED" && e.activation?.fromTrashFlash);
        if (!hasTrashFlash) return;
        const fBtn = document.createElement("button");
        fBtn.type = "button";
        fBtn.className = "w-full mt-1 py-1 px-2 text-[10px] font-black rounded-sm bg-purple-900/90 hover:bg-purple-500 text-purple-100 hover:text-black border border-purple-400/75 cursor-pointer transition-colors";
        fBtn.textContent = "⚡ 發動廢棄區 Flash";
        fBtn.onclick = e => {
          e.stopPropagation();
          root.activateCardTrashFlash?.(cid);
        };
        tile.appendChild(fBtn);
      });
    };
  }

  // =========================================================================
  // 7. Unified Remote FX Replay (replaces 7 stacked applyGameState wrappers)
  // =========================================================================
  root.replayRemoteActionEffects = function (prevTs, state) {
    if (!state || typeof document === "undefined") return;
    const pb = state.lastPhaseBanner;
    if (pb && pb.id && pb.id !== root.__lastSeenPhaseBannerId) {
      root.__lastSeenPhaseBannerId = pb.id;
      if (typeof root.playPhaseBannerCutIn === "function") {
        root.playPhaseBannerCutIn(pb.phaseKey, pb.ownerLabel || "", false);
      }
    }
    const eff = state.lastActionEffect;
    if (!eff || !eff.timestamp || eff.timestamp === prevTs) return;
    const safeColors = Array.isArray(eff.colors)
      ? eff.colors.filter(c => /^#[a-f0-9]{6}$/i.test(c)).slice(0, 6)
      : null;

    switch (eff.type) {
      case "cardFlash":
        if (safeColors && typeof root.playCardAttributeFlash === "function") {
          root.playCardAttributeFlash(eff.cardId, safeColors);
        }
        break;
      case "adventExplosion":
        if (safeColors && typeof root.playAdventExplosionEffect === "function") {
          root.playAdventExplosionEffect(eff.cardId, safeColors);
        }
        break;
      case "godSacredDeploy":
        if (safeColors && typeof root.playGrandwalkerSacredEffect === "function") {
          root.playGrandwalkerSacredEffect(eff.cardId, safeColors);
        }
        break;
      case "godSkillSpend":
        if (eff.cardId && typeof root.playCoreTransferAnimation === "function") {
          const el = document.getElementById(eff.cardId);
          const spawner = document.getElementById("center-core-spawner");
          if (el && spawner) {
            root.playCoreTransferAnimation(el, spawner, `✨ ${eff.skillName || "技"} (-${eff.cost} CORE ➔ 空間)`, "cost", eff.cost || 1);
          }
        }
        break;
      case "endTurnBanner":
        if (eff.targetPlayer && typeof root.playYourTurnHighlight === "function") {
          root.playYourTurnHighlight(eff.targetPlayer, eff.turnCount || safeState()?.turnCount);
        }
        break;
      case "manifestCrossStar":
        if (safeColors && typeof root.playManifestCrossStarEffect === "function") {
          root.playManifestCrossStarEffect(eff.cardId, safeColors, eff.godCardId || null);
        }
        break;
      case "magicCast":
        if (eff.cardId && typeof root.playMagicCastEffect === "function") {
          root.playMagicCastEffect(eff.cardId, safeColors || ["#38bdf8"]);
        }
        break;
      case "battleClash":
        if (eff.attackerId && eff.blockerId && typeof root.playBattleClashAnimation === "function") {
          root.playBattleClashAnimation(eff.attackerId, eff.blockerId, eff.outcome || "NO_DESTROY");
        }
        break;
      case "mirageSet":
        if (eff.cardId) {
          setTimeout(() => root.playMirageOrbitEffect?.(eff.cardId, eff.theme || "gold", eff.loops || 2), 290);
        }
        break;
      case "battleLifeHit":
        if (eff.attackerId && eff.defOwner && typeof root.playBattleLifeHitAnimation === "function") {
          if (eff.isLethal && typeof root.playLethalFinisherAnimation === "function") {
            root.playLethalFinisherAnimation(eff.attackerId, () => root.playBattleLifeHitAnimation(eff.attackerId, eff.defOwner));
          } else {
            root.playBattleLifeHitAnimation(eff.attackerId, eff.defOwner);
          }
        }
        break;
      case "soulStateEnter":
        if (eff.cardId) {
          setTimeout(() => root.playSoulStateEnterAnimation?.(eff.cardId), 60);
        }
        break;
      case "effectFx":
        if (eff.fxType && typeof root.playCardEffectFeedbackFx === "function") {
          root.playCardEffectFeedbackFx(eff.fxType, eff.cardIds || [], eff.extra || {});
        }
        break;
    }
  };

  if (root.BSHookRegistry && typeof root.BSHookRegistry.register === "function") {
    root.BSHookRegistry.register("reset:before", () => {
      root.cancelAutoTurnSequence?.();
    }, { id: "autoTurn:beforeReset", priority: 50 });
  }

  if (typeof document !== "undefined") {
    ensurePhaseBarMounted();
  }
})(typeof window !== "undefined" ? window : globalThis);
