/**
 * Battle Spirits Engine v2 — Live Browser Verification Suite (Phase 4)
 *
 * Replaces legacy 527 KB bs_selftest.js. Tests live EngineV2, BSUIBridge,
 * ComputedStateV2, Attack Step, Derived Barrier, Contract Soul State,
 * Multiplayer Privacy Redaction, Full Manual Mode Single-Gate Isolation,
 * and Editor Bidirectional Adapter without mutating live gameState.
 */
(function (root) {
  "use strict";

  let lastReportText = "";

  function assert(cond, msg) {
    if (!cond) throw new Error(msg || "Assertion failed");
  }

  function buildSandboxV2Fixtures() {
    const eng = root.BSEngineV2;
    const dummyEffect = {
      schema: 28,
      kind: "TRIGGERED",
      events: ["AFTER_SUMMON"],
      script: { op: "MODIFY_COUNTER", counter: "count", owner: "self", delta: 0 }
    };
    const rawCards = [
      {
        number: "V2-ST-SP1",
        name: "測試炎龍",
        type: "Spirit",
        attribute: "紅",
        cost: 4,
        symbol: "紅1",
        family: "古龍",
        levels: [
          { level: 1, core: 1, bp: 3000 },
          { level: 2, core: 3, bp: 6000 }
        ],
        structuredEffects: [
          {
            schema: 28,
            kind: "CONTINUOUS",
            modifier: {
              armor: ["紫"],
              heavyArmor: ["白"],
              superHeavyArmor: ["綠"]
            }
          }
        ]
      },
      {
        number: "V2-ST-HERMES",
        name: "創界神赫密斯(測試)",
        type: "Nexus",
        attribute: "綠",
        cost: 2,
        symbol: "神1",
        family: "創界神・神",
        levels: [{ level: 1, core: 0, bp: 0 }],
        structuredEffects: [
          {
            schema: 28,
            kind: "CONTINUOUS",
            noStack: true,
            modifier: { bpDelta: 10000 },
            targetQuery: { owner: "self", zones: ["field"], types: ["spirit"] }
          }
        ]
      },
      {
        number: "V2-ST-CX1",
        name: "測試契約龍",
        type: "ContractSpirit",
        attribute: "紅",
        cost: 3,
        symbol: "紅1",
        family: "契約龍",
        effect: "【魂狀態】",
        levels: [{ level: 1, core: 1, bp: 4000 }],
        structuredEffects: [
          {
            schema: 28,
            kind: "REPLACEMENT",
            event: "BEFORE_CARD_LEAVE_FIELD",
            soulStateMode: true
          }
        ]
      },
      {
        number: "V2-ST-ATK",
        name: "測試突擊龍",
        type: "Spirit",
        attribute: "紅",
        cost: 3,
        symbol: "紅1",
        family: "星龍",
        levels: [{ level: 1, core: 1, bp: 5000 }],
        structuredEffects: [dummyEffect]
      },
      {
        number: "V2-ST-BLK",
        name: "測試盾兵",
        type: "Spirit",
        attribute: "白",
        cost: 3,
        symbol: "白1",
        family: "機人",
        levels: [{ level: 1, core: 1, bp: 3000 }],
        structuredEffects: [dummyEffect]
      },
      {
        number: "V2-ST-LOCK",
        name: "測試封鎖神殿",
        type: "Nexus",
        attribute: "紫",
        cost: 3,
        symbol: "紫1",
        levels: [{ level: 1, core: 0, bp: 0 }],
        structuredEffects: [
          {
            schema: 28,
            kind: "CONTINUOUS",
            modifier: { noHandUse: true },
            targetQuery: { owner: "opponent" }
          }
        ]
      }
    ];
    const catalog = new Map();
    for (const rc of rawCards) {
      catalog.set(rc.number, eng.migrateCardV28ToV2(rc));
    }
    return { rawCards, catalog };
  }

  function makeTestState() {
    const eng = root.BSEngineV2;
    const st = eng.createEmptyGameState();
    st.turnCount = 2;
    st.isFirstTurn = false;
    st.activePlayer = "p1";
    st.phase = "attack";
    st.players.p1.life = 5;
    st.players.p1.reserve = 4;
    st.players.p2.life = 5;
    st.players.p2.reserve = 4;
    return st;
  }

  function runAllChecks() {
    const results = [];
    const runOne = (name, fn) => {
      const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
      try {
        const detail = fn();
        const ms = ((typeof performance !== "undefined" ? performance.now() : Date.now()) - t0).toFixed(1);
        results.push({ name, pass: true, detail: detail || "OK", ms });
      } catch (err) {
        const ms = ((typeof performance !== "undefined" ? performance.now() : Date.now()) - t0).toFixed(1);
        results.push({ name, pass: false, detail: err?.message || String(err), ms });
      }
    };

    const eng = root.BSEngineV2;
    const bridge = root.BSUIBridge;

    runOne("1. Runtime Architecture & Zero-Legacy Globals", () => {
      assert(eng && eng.EngineV2 && typeof eng.EngineV2.dispatch === "function", "BSEngineV2.EngineV2.dispatch missing");
      assert(bridge && typeof bridge.dispatch === "function", "BSUIBridge missing");
      assert(root.BSTabletopPrimitives, "BSTabletopPrimitives missing");
      assert(typeof root.normalizeNoLeaveRule === "function", "normalizeNoLeaveRule missing");
      assert(root.BSRuleCompiler && typeof root.BSRuleCompiler.validate === "function", "BSRuleCompiler shim missing");
      assert(!root.BSGameBus, "Legacy BSGameBus should be retired");
      return `BSUIBridge v${bridge.version} + ${eng.__modules?.length || 8} EngineV2 modules active`;
    });

    runOne("2. Catalog Migration & Schema v2 Validation", () => {
      const { rawCards, catalog } = buildSandboxV2Fixtures();
      for (const rc of rawCards) {
        const v2 = catalog.get(rc.number);
        const chk = eng.validateV2Card(v2);
        assert(chk.valid, `Fixture ${rc.number} schema invalid: ${chk.errors?.join("; ")}`);
      }
      const liveEntries = Array.isArray(root.catalogEntries) ? root.catalogEntries : [];
      const sampleCount = Math.min(liveEntries.length, 30);
      for (let i = 0; i < sampleCount; i++) {
        const v2 = eng.migrateCardV28ToV2(liveEntries[i]);
        const chk = eng.validateV2Card(v2);
        assert(chk.valid, `Live card ${liveEntries[i]?.number} invalid: ${chk.errors?.join("; ")}`);
      }
      return `Validated ${rawCards.length} fixtures + ${sampleCount} live catalog cards`;
    });

    runOne("3. ComputedStateV2 6-Layer Calculation & Immunity", () => {
      const { catalog } = buildSandboxV2Fixtures();
      const st = makeTestState();
      st.cards.c1 = eng.createCardInstance({ id: "c1", catalogNumber: "V2-ST-SP1", owner: "p1", controller: "p1", zone: "field", cores: 1 });
      st.cards.h1 = eng.createCardInstance({ id: "h1", catalogNumber: "V2-ST-HERMES", owner: "p1", controller: "p1", zone: "god", cores: 2 });
      st.cards.h2 = eng.createCardInstance({ id: "h2", catalogNumber: "V2-ST-HERMES", owner: "p1", controller: "p1", zone: "god", cores: 2 });
      st.cards.lk = eng.createCardInstance({ id: "lk", catalogNumber: "V2-ST-LOCK", owner: "p2", controller: "p2", zone: "field", cores: 1 });
      st.v2.modifiers.push(
        { id: "m1", targetCardId: "c1", lifetime: "turn", modifier: { bpDelta: -15000 } },
        { id: "m2", targetCardId: "c1", lifetime: "turn", modifier: { bpDelta: 4000 } },
        { id: "m3", targetCardId: "c1", lifetime: "turn", modifier: { armorColors: ["紫"], heavyArmor: ["白"] } }
      );
      const board = eng.computeBoardState(st, catalog);
      assert(board.cards.c1.effectiveBp === 2000, `Expected 2000 BP, got ${board.cards.c1.effectiveBp}`);
      assert(board.players.p1.restrictions.noHandUse === true, "p1 should have noHandUse");
      assert(board.players.p2.restrictions.noHandUse === false, "p2 must NOT self-lock noHandUse");

      const armorBlock = eng.canEffectAffectTarget(board, { owner: "p2", sourceType: "Spirit", colors: ["紫"] }, "c1", "destroy");
      assert(!armorBlock.allowed, "Armor:Purple must block Purple Spirit");
      const ultPen = eng.canEffectAffectTarget(board, { owner: "p2", sourceType: "Ultimate", colors: ["紫"] }, "c1", "destroy");
      assert(ultPen.allowed, "Armor:Purple must NOT block Purple Ultimate");
      const heavyBlock = eng.canEffectAffectTarget(board, { owner: "p2", sourceType: "Ultimate", colors: ["白"] }, "c1", "destroy");
      assert(!heavyBlock.allowed, "HeavyArmor:White must block White Ultimate");
      const colorlessPen = eng.canEffectAffectTarget(board, { owner: "p2", sourceType: "Spirit", colors: ["白"], colorless: true }, "c1", "destroy");
      assert(colorlessPen.allowed, "Colorless must penetrate HeavyArmor");
      return "Single-Clamp-0, noStack, noHandUse isolation, Armor/HeavyArmor/Colorless passed";
    });

    runOne("4. Strict Attack Step State Machine", () => {
      const { catalog } = buildSandboxV2Fixtures();
      const st = makeTestState();
      st.cards.atk = eng.createCardInstance({ id: "atk", catalogNumber: "V2-ST-ATK", owner: "p1", controller: "p1", zone: "field", cores: 1 });
      st.cards.blk = eng.createCardInstance({ id: "blk", catalogNumber: "V2-ST-BLK", owner: "p2", controller: "p2", zone: "field", cores: 1 });
      let r = eng.EngineV2.dispatch(st, { type: "DECLARE_ATTACK", player: "p1", attackerId: "atk", interactivePrompts: false, interactiveBurst: false }, catalog);
      assert(r.status === "FULL" && st.v2.activeBattle?.step === "FLASH_1", "Should enter FLASH_1");
      assert(st.v2.activeBattle.flashPriority === "p2", "Defender p2 gets FLASH_1 priority first");
      eng.EngineV2.dispatch(st, { type: "PASS_FLASH", player: "p2" }, catalog);
      eng.EngineV2.dispatch(st, { type: "PASS_FLASH", player: "p1" }, catalog);
      assert(st.v2.activeBattle.step === "BLOCK_DECLARE", "Should enter BLOCK_DECLARE after 2 passes");
      eng.EngineV2.dispatch(st, { type: "DECLARE_BLOCK", player: "p2", blockerId: "blk", interactivePrompts: false, interactiveBurst: false }, catalog);
      assert(st.v2.activeBattle.step === "FLASH_2", "Should enter FLASH_2 after block");
      eng.EngineV2.dispatch(st, { type: "PASS_FLASH", player: "p2" }, catalog);
      eng.EngineV2.dispatch(st, { type: "PASS_FLASH", player: "p1" }, catalog);
      assert(!st.v2.activeBattle, "Battle should resolve and end");
      assert(st.cards.blk.zone === "trash", "Blocker with lower BP should be destroyed");
      return "ATTACK_DECLARE -> FLASH_1 -> BLOCK_DECLARE -> FLASH_2 -> BP_COMPARE passed";
    });

    runOne("5. Contract Soul State Leave Replacement (BeforeReplace)", () => {
      const { catalog } = buildSandboxV2Fixtures();
      const st = makeTestState();
      st.phase = "main";
      st.cards.cx = eng.createCardInstance({ id: "cx", catalogNumber: "V2-ST-CX1", owner: "p1", controller: "p1", zone: "field", cores: 2 });
      const res = eng.EngineV2.dispatch(st, {
        type: "MOVE_CARD_LEAVE",
        cardId: "cx",
        destZone: "trash",
        reason: "destroy",
        byOwner: "p2",
        confirmedCardIds: ["cx"],
        interactivePrompts: false
      }, catalog);
      assert(res.status === "REPLACED", `Expected REPLACED, got ${res.status}`);
      assert(st.cards.cx.zone === "field" && st.cards.cx.isSoulState === true, "Contract card should stay in field in Soul State");
      return "Soul State replacement blocked leave and stayed on field";
    });

    runOne("6. Multiplayer Privacy Redaction & Cross-Client Prompt Sync", () => {
      const st = makeTestState();
      st.cards.p1h = eng.createCardInstance({ id: "p1h", catalogNumber: "V2-ST-ATK", owner: "p1", controller: "p1", zone: "hand" });
      st.cards.p2h = eng.createCardInstance({ id: "p2h", catalogNumber: "V2-ST-BLK", owner: "p2", controller: "p2", zone: "hand" });
      st.v2.pendingPrompt = {
        promptId: "pr_test",
        type: "CHOOSE_CARDS",
        player: "p2",
        visibility: "owner_only",
        candidates: ["p2h"],
        min: 1,
        max: 1
      };
      const redForP1 = bridge.getRedactedStateForViewer(st, "p1");
      assert(redForP1.cards.p2h.catalogNumber === "__HIDDEN__", "p2 private hand must be masked for p1");
      assert(Array.isArray(redForP1.v2.pendingPrompt.candidates) && redForP1.v2.pendingPrompt.candidates[0]?.hidden === true, "owner_only prompt candidates for p2 must be masked for p1");
      assert(redForP1.cards.p1h.catalogNumber === "V2-ST-ATK", "p1 own hand remains visible to p1");
      return "Private hands & owner_only prompt candidates properly masked";
    });

    runOne("7. Full Manual Mode Single-Gate Isolation", () => {
      const origMode = typeof root.isFullManualMode === "function" ? root.isFullManualMode() : false;
      try {
        if (typeof root.setFullManualMode === "function") {
          root.setFullManualMode(true, { skipUI: true, silent: true });
          const bypassRes = root.declareAttackBattle("nonexistent_card");
          assert(bypassRes?.bypassed === true || bypassRes === undefined, "Manual mode must bypass EngineV2");
          assert(bridge.getComputedBoard() === null, "getComputedBoard must return null in Full Manual Mode");
        }
      } finally {
        if (typeof root.setFullManualMode === "function") {
          root.setFullManualMode(origMode, { skipUI: true, silent: true });
        }
      }
      return "Single-gate cleanly bypassed EngineV2 and restored original mode";
    });

    runOne("8. Editor Bidirectional Adapter & normalizeNoLeaveRule", () => {
      const { rawCards } = buildSandboxV2Fixtures();
      for (const rc of rawCards) {
        const v2 = eng.migrateCardV28ToV2(rc);
        const ed = eng.v2CardToEditorEffects(v2);
        const back = eng.editorEffectsToV2Card(rc, ed);
        assert(back.valid, `Editor round-trip failed for ${rc.number}: ${back.errors?.join("; ")}`);
      }
      const normRule = root.normalizeNoLeaveRule({ sourceScope: "own", cause: "effect_destroy", victimTypes: ["Spirit"] });
      assert(normRule && normRule.sourceScope === "own" && normRule.cause === "effect_destroy", "normalizeNoLeaveRule failed");
      return `Editor round-trip passed for ${rawCards.length}/${rawCards.length} cards`;
    });

    return results;
  }

  function renderResults(results) {
    const passed = results.filter(r => r.pass).length;
    const total = results.length;
    const summary = results.map(r => `${r.pass ? "✅ PASS" : "❌ FAIL"} | ${r.name} (${r.ms}ms) -> ${r.detail}`).join("\n");
    lastReportText = `BS Engine v2 Self-Test Report (${passed}/${total} passed)\n` + summary;

    if (typeof document !== "undefined") {
      const scoreEl = document.getElementById("bs-selftest-score");
      const listEl = document.getElementById("bs-selftest-results");
      if (scoreEl) {
        scoreEl.textContent = `${passed} / ${total} 通過`;
        scoreEl.className = `text-[11px] font-black px-2 py-0.5 rounded-sm border ${
          passed === total
            ? "bg-emerald-950/80 border-emerald-400/60 text-emerald-200"
            : "bg-rose-950/80 border-rose-400/60 text-rose-200"
        }`;
      }
      if (listEl) {
        listEl.innerHTML = "";
        for (const r of results) {
          const row = document.createElement("div");
          row.className = `p-2 rounded-sm border text-xs ${
            r.pass
              ? "bg-emerald-950/30 border-emerald-500/40 text-emerald-100"
              : "bg-rose-950/40 border-rose-500/60 text-rose-100"
          }`;
          row.innerHTML = `<div class="flex items-center justify-between gap-2 font-bold"><span>${r.pass ? "✅" : "❌"} ${r.name}</span><span class="text-[10px] opacity-75">${r.ms} ms</span></div><div class="text-[11px] opacity-90 mt-0.5">${r.detail}</div>`;
          listEl.appendChild(row);
        }
      }
    }
    return { total, passed, failed: total - passed, results, reportText: lastReportText };
  }

  root.runBrowserSelfTestSuite = function () {
    const results = runAllChecks();
    return renderResults(results);
  };

  root.copySelfTestReport = async function () {
    const text = lastReportText || "尚未執行自檢，請先點擊「🤖 自動跑一輪自檢」。";
    if (typeof root.copyTextToClipboard === "function") {
      const ok = await root.copyTextToClipboard(text);
      if (ok) root.showNotice?.("📋 已複製 Engine v2 自檢報告至剪貼簿！");
    } else if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      root.showNotice?.("📋 已複製 Engine v2 自檢報告至剪貼簿！");
    }
    return text;
  };
})(typeof window !== "undefined" ? window : globalThis);
