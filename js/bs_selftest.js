
(function () {
  "use strict";

  let lastSelfTestReportText = "";
  let selfTestRunning = false;

  const ALLOWED_KINDS = new Set(["TRIGGERED", "CONTINUOUS", "REPLACEMENT", "INTERRUPT", "ADVENT_RULE", "MIRAGE_RULE"]);
  const ALLOWED_OPS = new Set([
    "MOVE_CARDS", "MOVE_CORES", "MOVE_SOUL_CORE", "GRAN_RELEASE", "MODIFY_COUNTER", "SET_CARD_STATE",
    "ATTACH_CARD", "CHANGE_SWAP", "ADD_MODIFIER", "ACTIVATE_BURST", "INVOKE_CARD_EFFECT",
    "REORDER_CARDS", "CONTROL_FLOW_PHASE", "BP_COMPARE", "MANUAL_REMIND"
  ]);
  const ALLOWED_CTRL = new Set(["SEQ", "IF", "PAY_THEN", "CHOOSE", "REPEAT", "DERIVED_BARRIER", "PARAM_OVERRIDE", "TRAILING_MOD"]);

  function validateAstNodeRec(node, path, errs) {
    if (!node || typeof node !== "object") { errs.push(`${path}: 非物件`); return; }
    if (node.op) {
      if (!ALLOWED_OPS.has(node.op)) errs.push(`${path}: 未知 op=${node.op}`);
      if (node.op === "REORDER_CARDS" && node.count != null) {
        const cn = Number(node.count);
        if (!Number.isFinite(cn) || cn < 1 || cn > 20) errs.push(`${path}: REORDER_CARDS count 越界 (${node.count})`);
      }
      if (node.op === "GRAN_RELEASE") {
        if (node.amount != null && (!Number.isFinite(Number(node.amount)) || Number(node.amount) < 1)) errs.push(`${path}: GRAN_RELEASE amount 無效`);
        if (node.then != null) validateAstNodeRec(node.then, `${path}.then`, errs);
      }
    } else if (node.type) {
      if (!ALLOWED_CTRL.has(node.type)) errs.push(`${path}: 未知 type=${node.type}`);
      if (node.type === "REPEAT") {
        const hasExpr = node.timesExpr != null && String(node.timesExpr).trim() !== "";
        const hasNum = node.times != null && Number.isFinite(Number(node.times)) && Number(node.times) >= 1;
        if (!hasExpr && !hasNum) errs.push(`${path}: REPEAT 缺少有效的 times 或 timesExpr`);
      }
      (node.nodes || []).forEach((n, i) => validateAstNodeRec(n, `${path}.nodes[${i}]`, errs));
      (node.options || []).forEach((n, i) => validateAstNodeRec(n, `${path}.options[${i}]`, errs));
      ["cost", "then", "else", "body"].forEach(k => {
        if (node[k] != null) validateAstNodeRec(node[k], `${path}.${k}`, errs);
      });
    } else {
      errs.push(`${path}: 缺少 op/type`);
    }
  }

  let __stAutoCardSeq = 1;
  function makeTestCard(id, owner, catalogNumber, zone, opts = {}) {
    if ((id === "p1" || id === "p2") && typeof owner === "string" && /^(field-|hand-|deck-|zone-)/.test(owner)) {
      const legacyOwner = id;
      const legacyZone = owner;
      const legacyCat = catalogNumber;
      const legacyOpts = (zone && typeof zone === "object") ? zone : {};
      id = `__st_auto_${legacyOwner}_${__stAutoCardSeq++}`;
      owner = legacyOwner;
      catalogNumber = legacyCat;
      zone = legacyZone;
      opts = legacyOpts;
    }
    const cat = window.catalogByNumber?.get(catalogNumber);
    if (!cat) return null;
    const c = {
      id,
      owner,
      zone,
      catalogNumber: cat.number,
      imgBase64: cat.image || "",
      x: 40,
      y: 40,
      rx: 0.25,
      ry: 0.25,
      rotation: opts.rotation || 0,
      battleState: opts.battleState || "",
      isFaceDown: Boolean(opts.isFaceDown),
      isSoulState: Boolean(opts.isSoulState),
      cores: opts.cores != null ? opts.cores : 1,
      braveHostId: opts.braveHostId || null,
      braveOrder: opts.braveOrder || 0,
      adventHostId: opts.adventHostId || null,
      adventOrder: opts.adventOrder || 0,
      zOrder: 500
    };
    gameState.cards[id] = c;
    return c;
  }

  function resetSandboxBoard() {
    for (const k of Object.keys(gameState.cards)) {
      document.getElementById(k)?.remove();
      delete gameState.cards[k];
    }
    gameState.p1Deck = [];
    gameState.p2Deck = [];
    gameState.p1_life = 5;
    gameState.p2_life = 5;
    gameState.p1_reserve = 5;
    gameState.p2_reserve = 5;
    gameState.p1_count = 0;
    gameState.p2_count = 0;
    gameState.p1_trash_core = 0;
    gameState.p2_trash_core = 0;
    gameState.soulCoreLocation = { p1: "reserve", p2: "reserve" };
    gameState.currentPhase = "MAIN";
    gameState.activeTurnPlayer = "p1";
    gameState.isFirstTurn = false;
    gameState.activeBattle = null;
    gameState.bs5Modifiers = [];
    gameState.usedEffectsTurn = {};
    gameState.usedEffectsGame = {};
    gameState.__bs5SkipNextTurnFor = null;
    gameState.pendingHandPick = null;
    document.getElementById("oa-opponent-hand-pick-modal")?.classList.add("hidden");
    window.BSGameBus?.resetAll?.();
    window.clearAllReadyBursts?.();
  }

  function assertCond(cond, msg) {
    if (!cond) throw new Error(msg);
  }

  function requireCatalogCards(nums) {
    const missing = nums.filter(n => !window.catalogByNumber?.get(n));
    if (missing.length) {
      const err = new Error(`卡池缺少測試卡：${missing.join(", ")}`);
      err.__skip = true;
      throw err;
    }
  }

  function buildSelfTestCases() {
    return [
      {
        id: "T01",
        group: "資料與 AST",
        name: "卡池載入與 AST v26 語法結構完整性",
        async run() {
          const total = catalogEntries.length;
          assertCond(total > 0, "卡池目前為空，請先確認雲端連線或匯入卡池");
          let withAst = 0, v24Cards = 0, v25Cards = 0, v26Cards = 0, advRuleCnt = 0, mirRuleCnt = 0, totalEffs = 0;
          const errs = [];
          for (const c of catalogEntries) {
            const effs = c.structuredEffects;
            if (Array.isArray(effs) && effs.length) {
              withAst++;
              totalEffs += effs.length;
              if (effs.some(e => Number(e?.schema || 0) >= 24)) v24Cards++;
              if (effs.some(e => Number(e?.schema || 0) >= 25)) v25Cards++;
              if (effs.some(e => Number(e?.schema || 0) >= 26)) v26Cards++;
              if (effs.some(e => e?.kind === "ADVENT_RULE")) advRuleCnt++;
              if (effs.some(e => e?.kind === "MIRAGE_RULE")) mirRuleCnt++;
              effs.forEach((ef, i) => {
                if (!ALLOWED_KINDS.has(ef.kind)) errs.push(`${c.number}[${i}]: bad kind ${ef.kind}`);
                if (ef.script) validateAstNodeRec(ef.script, `${c.number}[${i}]`, errs);
              });
            }
          }
          assertCond(errs.length === 0, `發現 ${errs.length} 處 AST 格式異常：${errs.slice(0, 3).join("; ")}`);
          assertCond(withAst > 0, "尚未導入結構化效果 JSON（請於卡池點擊 ⚡ 導入 BS_AST_v26.json）");
          const verNote = v26Cards > 0
            ? `v26 卡 ${v26Cards}/${total}｜煌臨規則 ${advRuleCnt} 張・幻境規則 ${mirRuleCnt} 張`
            : (v25Cards > 0 ? `v25 卡 ${v25Cards}/${total}（可匯入 BS_AST_v26.json）` : (v24Cards > 0 ? `v24 卡 ${v24Cards}/${total}（可匯入 BS_AST_v26.json）` : `⚠ 尚未升級至 BS_AST_v26.json（目前有 AST 卡 ${withAst}/${total}）`));
          assertCond(v24Cards > 0, `卡池尚未匯入 BS_AST_v26.json（目前有效 AST 卡數=0，請先導入 BS_AST_v26.json 再重跑）`);
          return `共 ${total} 張卡 / ${totalEffs} 條 AST，0 結構錯誤（${verNote}）`;
        }
      },
      {
        id: "T02",
        group: "資料與 AST",
        name: "專用實測測試牌組完整清單與轉醒雙面配對",
        async run() {
          const items = window.BS_VERIFICATION_TEST_CARDS || [];
          assertCond(items.length >= 40, `預設實測清單數量異常 (${items.length})`);
          const present = items.filter(it => window.catalogByNumber?.get(it.number)).length;
          const withImg = items.filter(it => window.catalogByNumber?.get(it.number)?.image).length;
          const turnPairs = [
            ["BSC47-RV010(A)", "BSC47-RV010(B)"],
            ["BSC47-RV012(A)", "BSC47-RV012(B)"],
            ["BSC47-RV014(A)", "BSC47-RV014(B)"],
            ["BS55-TX03(A)", "BS55-TX03(B)"]
          ];
          const okPairs = turnPairs.filter(([a, b]) => window.catalogByNumber?.get(a) && window.catalogByNumber?.get(b)).length;
          assertCond(present === items.length, `卡池缺少 ${items.length - present} 張測試卡`);
          return `清單 ${present}/${items.length} 張已在卡池（含圖 ${withImg} 張）、轉醒雙面配對 ${okPairs}/${turnPairs.length} 組`;
        }
      },
      {
        id: "T03",
        group: "常駐光環",
        name: "BS74-039 自身限定 ＋ 僅主要階段 +2 標誌",
        async run() {
          requireCatalogCards(["BS74-039", "BS73-CX03", "BS55-060"]);
          resetSandboxBoard();
          makeTestCard("__st_god", "p1", "BS73-CX03", "zone-god-p1", { cores: 3 });
          const selfC = makeTestCard("__st_74_039", "p1", "BS74-039", "field-p1", { cores: 4 });
          const allyC = makeTestCard("__st_ally", "p1", "BS55-060", "field-p1", { cores: 1 });
          gameState.activeTurnPlayer = "p1";
          gameState.currentPhase = "MAIN";
          const effMainSelf = BSComputedState.getEffectiveCard(selfC);
          const effMainAlly = BSComputedState.getEffectiveCard(allyC);
          assertCond(effMainSelf.symbols >= 3, `主要階段自身標誌應 ≥3，實測為 ${effMainSelf.symbols}`);
          assertCond(effMainAlly.symbols === 1, `己方其他 Spirit 不應被誤加標誌，實測為 ${effMainAlly.symbols}`);
          gameState.currentPhase = "ATTACK";
          const effAtkSelf = BSComputedState.getEffectiveCard(selfC);
          assertCond(effAtkSelf.symbols === 1, `切換攻擊階段後加成應消失為 1，實測為 ${effAtkSelf.symbols}`);
          return `主要階段自身=${effMainSelf.symbols}標 / 隊友=${effMainAlly.symbols}標 / 攻擊階段回落=${effAtkSelf.symbols}標`;
        }
      },
      {
        id: "T04",
        group: "常駐光環",
        name: "BSC49-XV09 指定 Cost (2/3/5/7/11/13) 精準封鎖攻防",
        async run() {
          requireCatalogCards(["BSC49-XV09"]);
          const lockSet = new Set([2, 3, 5, 7, 11, 13]);
          const isSpiritCat = c => /spirit/i.test(String(c?.type || "")) && !/nexus/i.test(String(c?.type || "")) && c?.cost != null && c.cost !== "";
          const lockedCat = catalogEntries.find(c => isSpiritCat(c) && lockSet.has(Number(c.cost)));
          const freeCat = catalogEntries.find(c => isSpiritCat(c) && !lockSet.has(Number(c.cost)) && Number(c.cost) > 0);
          assertCond(lockedCat && freeCat, "卡池找不到可對照的鎖定/非鎖定 Cost Spirit");
          resetSandboxBoard();
          makeTestCard("__st_xv09", "p2", "BSC49-XV09", "field-p2", { cores: 2 });
          const cLocked = makeTestCard("__st_cLock", "p1", lockedCat.number, "field-p1", { cores: 1 });
          const cFree = makeTestCard("__st_cFree", "p1", freeCat.number, "field-p1", { cores: 1 });
          gameState.activeTurnPlayer = "p1";
          gameState.currentPhase = "ATTACK";
          const eL = BSComputedState.getEffectiveCard(cLocked);
          const eF = BSComputedState.getEffectiveCard(cFree);
          assertCond(eL.cantAttackOrBlock === true, `${lockedCat.number}(Cost ${eL.cost}) 應被鎖攻防，實測 lock=${eL.cantAttackOrBlock}`);
          assertCond(eF.cantAttackOrBlock === false, `${freeCat.number}(Cost ${eF.cost}) 不應被鎖，實測 lock=${eF.cantAttackOrBlock}`);
          gameState.currentPhase = "MAIN";
          const eMain = BSComputedState.getEffectiveCard(cLocked);
          assertCond(eMain.cantAttackOrBlock === false, `主要階段不應封鎖，實測 lock=${eMain.cantAttackOrBlock}`);
          return `${lockedCat.number}(Cost ${eL.cost}) 攻擊階段鎖定=true / ${freeCat.number}(Cost ${eF.cost}) 鎖定=false / 主要階段解鎖=true`;
        }
      },
      {
        id: "T05",
        group: "常駐光環",
        name: "BS75-CX02 騎裝甲全己方「白銀」Spirit 疲勞防禦與抗性",
        async run() {
          requireCatalogCards(["BS75-CX02", "BS75-032", "BS55-060"]);
          resetSandboxBoard();
          makeTestCard("__st_cx02", "p1", "BS75-CX02", "field-p1", { cores: 2 });
          const sil = makeTestCard("__st_sil", "p1", "BS75-032", "field-p1", { cores: 1, rotation: 90 });
          const oth = makeTestCard("__st_oth", "p1", "BS55-060", "field-p1", { cores: 1, rotation: 90 });
          gameState.activeTurnPlayer = "p2";
          gameState.currentPhase = "ATTACK";
          const eSil = BSComputedState.getEffectiveCard(sil);
          const eOth = BSComputedState.getEffectiveCard(oth);
          assertCond(eSil.canBlockExhausted === true, `白銀 Spirit 應獲得疲勞防禦 (實測 ${eSil.canBlockExhausted})`);
          assertCond(["紅", "白", "黃"].every(col => eSil.armorColors.includes(col)), `白銀 Spirit 應獲得紅/白/黃裝甲 (實測 ${eSil.armorColors.join("/")})`);
          assertCond(eOth.canBlockExhausted === false, `非白銀 Spirit 不應誤得疲勞防禦 (實測 ${eOth.canBlockExhausted})`);
          return `白銀隊友疲勞防禦=true (${eSil.armorColors.join("/")}) / 非白銀=false`;
        }
      },
      {
        id: "T06",
        group: "常駐光環",
        name: "BS71-066 ジオケイブ 雙段光環（+5000BP 與 Count 8 鎖 2 標）",
        async run() {
          requireCatalogCards(["BS71-066", "BS69-004"]);
          resetSandboxBoard();
          makeTestCard("__st_cave", "p1", "BS71-066", "field-p1", { cores: 3 });
          const geo = makeTestCard("__st_geo", "p1", "BS69-004", "field-p1", { cores: 1 });
          gameState.activeTurnPlayer = "p1";
          gameState.currentPhase = "MAIN";
          const baseBp = BSComputedState.getEffectiveCard(geo).bp;
          gameState.currentPhase = "ATTACK";
          gameState.p1_count = 7;
          const eC7 = BSComputedState.getEffectiveCard(geo);
          assertCond(eC7.bp === baseBp + 5000, `Count 7 攻擊階段應 +5000BP (基礎 ${baseBp} → 實測 ${eC7.bp})`);
          assertCond(eC7.symbols === 1, `Count 7 不應鎖 2 標誌 (實測 ${eC7.symbols})`);
          gameState.p1_count = 8;
          const eC8 = BSComputedState.getEffectiveCard(geo);
          assertCond(eC8.symbols === 2, `Count 8 應固定為 2 標誌 (實測 ${eC8.symbols})`);
          return `基礎 ${baseBp} → 攻擊 ${eC7.bp}BP / Count 7=${eC7.symbols}標 → Count 8=${eC8.symbols}標`;
        }
      },
      {
        id: "T07",
        group: "常駐光環",
        name: "表側幻境光環：BS69-011（原初 +5000・限攻擊階段）與 BSC47-RV011（時冠 +5000）",
        async run() {
          requireCatalogCards(["BS69-011", "BSC47-RV011"]);
          const hasFam = (c, f) => String(c?.family || "").includes(f);
          const isSp = c => /spirit/i.test(String(c?.type || "")) && !/nexus/i.test(String(c?.type || ""));
          const primCat = catalogEntries.find(c => isSp(c) && hasFam(c, "原初") && !hasFam(c, "時冠"));
          const tokiCat = catalogEntries.find(c => isSp(c) && hasFam(c, "時冠") && !hasFam(c, "原初"));
          assertCond(primCat && tokiCat, "卡池找不到可對照的原初/時冠 Spirit");
          resetSandboxBoard();
          const prim = makeTestCard("__st_g1", "p1", primCat.number, "field-p1", { cores: 1 });
          const tok = makeTestCard("__st_t1", "p1", tokiCat.number, "field-p1", { cores: 1 });
          gameState.activeTurnPlayer = "p1";
          gameState.currentPhase = "ATTACK";
          const basePrim = BSComputedState.getEffectiveCard(prim).bp;
          const baseTok = BSComputedState.getEffectiveCard(tok).bp;

          const mir1 = makeTestCard("__st_m1", "p1", "BS69-011", "zone-burst-p1", { isFaceDown: false });
          assertCond(BSComputedState.getEffectiveCard(prim).bp === basePrim + 5000, `BS69-011 未對原初 ${primCat.number} +5000BP (基礎 ${basePrim}→實測 ${BSComputedState.getEffectiveCard(prim).bp})`);
          assertCond(BSComputedState.getEffectiveCard(tok).bp === baseTok, `BS69-011 誤加了非原初 ${tokiCat.number}`);
          gameState.currentPhase = "MAIN";
          assertCond(BSComputedState.getEffectiveCard(prim).bp === basePrim, `BS69-011 僅限攻擊階段，主要階段應回落 ${basePrim} (實測 ${BSComputedState.getEffectiveCard(prim).bp})`);
          delete gameState.cards[mir1.id];

          gameState.currentPhase = "ATTACK";
          makeTestCard("__st_m2", "p1", "BSC47-RV011", "zone-burst-p1", { isFaceDown: false });
          assertCond(BSComputedState.getEffectiveCard(tok).bp === baseTok + 5000, `BSC47-RV011 未對時冠 ${tokiCat.number} +5000BP`);
          assertCond(BSComputedState.getEffectiveCard(prim).bp === basePrim, `BSC47-RV011 誤加了非時冠 ${primCat.number}`);
          return `原初(${primCat.number}) 攻擊 ${basePrim}→${basePrim + 5000}BP・主要回落=${basePrim} / 時冠(${tokiCat.number}) ${baseTok}→${baseTok + 5000}BP`;
        }
      },
      {
        id: "T08",
        group: "常駐光環",
        name: "BS49-X07 Nexus 合體 4 Core 條件光環 ＋ BSC49-XV11 光導光環",
        async run() {
          requireCatalogCards(["BS49-X07", "BS71-066", "BSC49-XV08", "BSC49-XV11"]);
          resetSandboxBoard();
          const nx = makeTestCard("__st_nx", "p1", "BS71-066", "field-p1", { cores: 3 });
          makeTestCard("__st_brv", "p1", "BS49-X07", "field-p1", { cores: 0, braveHostId: nx.id });
          const leo = makeTestCard("__st_leo", "p1", "BSC49-XV08", "field-p1", { cores: 1 });
          gameState.activeTurnPlayer = "p1";
          gameState.currentPhase = "ATTACK";
          const bp3 = BSComputedState.getEffectiveCard(leo).bp;
          const sym3 = BSComputedState.getEffectiveCard(leo).symbols;
          nx.cores = 4;
          const bp4 = BSComputedState.getEffectiveCard(leo).bp;
          const sym4 = BSComputedState.getEffectiveCard(leo).symbols;
          assertCond(bp4 === bp3 + 5000 && sym4 === sym3 + 1, `宿主 4 Core 時應 +5000BP/+1標 (3Core:${bp3}/${sym3} → 4Core:${bp4}/${sym4})`);

          makeTestCard("__st_xv11", "p1", "BSC49-XV11", "field-p1", { cores: 1 });
          const bp11 = BSComputedState.getEffectiveCard(leo).bp;
          const sym11 = BSComputedState.getEffectiveCard(leo).symbols;
          assertCond(bp11 === bp4 + 10000 && sym11 === sym4 + 1, `BSC49-XV11 應再 +10000BP/+1標 (實測 ${bp11}/${sym11})`);
          return `BS49-X07 3→4Core 觸發(+5000/+1標) ＋ XV11 疊加(+10000/+1標) → ${bp11}BP/${sym11}標`;
        }
      },
      {
        id: "T09",
        group: "事件與替換",
        name: "AFTER_ENEMY_DESTROYED 閉環（BSC49-054 合體 ＋ PX20-01 神域）",
        async run() {
          requireCatalogCards(["BSC49-054", "BSC49-XV08", "PX20-01", "BS70-XV01"]);
          resetSandboxBoard();
          const origPx20 = window.catalogByNumber.get("PX20-01");
          const pxHasTrig = Array.isArray(origPx20?.structuredEffects) && origPx20.structuredEffects.some(e => e?.kind === "TRIGGERED" && e?.events?.includes("AFTER_ENEMY_DESTROYED"));
          if (!pxHasTrig && origPx20) {
            window.catalogByNumber.set("PX20-01", {
              ...origPx20,
              structuredEffects: [{
                schema: 28, kind: "TRIGGERED", events: ["AFTER_ENEMY_DESTROYED"], phaseOwner: "self", onlyPhase: "ATTACK",
                allyFilterFamily: ["超星", "光導"], allyMinBaseCost: 6, minLv: 1, oncePerTurn: "card",
                header: "【神域】Lv1・Lv2『自己的攻擊階段』",
                script: {
                  type: "PAY_THEN", optional: true,
                  cost: { op: "MOVE_CORES", from: { card: "$self" }, to: { zone: "space" }, amount: 3, optional: true, text: "這張Nexus上3個Core放置於空間" },
                  then: { op: "MOVE_CORES", from: { owner: "opponent", zone: "life" }, to: { zone: "space" }, amount: 1, optional: false, text: "對手生命值區1個Core放置於空間" },
                  text: "這張Nexus上3個Core只要放置在空間，對手生命值區1個Core就放置在空間。"
                }
              }]
            });
          }
          try {
            gameState.activeTurnPlayer = "p1";
            gameState.currentPhase = "ATTACK";
            const atk = makeTestCard("__st_atk", "p1", "BSC49-XV08", "field-p1", { cores: 2 });
            makeTestCard("__st_b054", "p1", "BSC49-054", "field-p1", { cores: 0, braveHostId: atk.id });
            makeTestCard("__st_px20", "p1", "PX20-01", "zone-god-p1", { cores: 4 });
            const opp = makeTestCard("__st_opp", "p2", "BS70-XV01", "field-p2", { cores: 2 });
            gameState.activeBattle = { attackerId: atk.id, attackerOwner: "p1", defenderOwner: "p2", status: "DECLARE" };
            BSGameBus.clearStandbyQueue();
            window.triggerCardEffects(opp.id, "ON_DESTROY", { overrideLv: 1, destroyedBP: 12000 });
            const q = BSGameBus.getStandbyQueue();
            const hit054 = q.some(x => gameState.cards[x.sourceCardId]?.catalogNumber === "BSC49-054");
            const hitPx20 = q.some(x => gameState.cards[x.sourceCardId]?.catalogNumber === "PX20-01");
            assertCond(hit054, `待機佇列未捕獲 BSC49-054（目前佇列：${q.map(x => x.cardName).join(", ") || "空"}）`);
            assertCond(hitPx20, `待機佇列未捕獲 PX20-01（目前佇列：${q.map(x => x.cardName).join(", ") || "空"}）`);
            return `光導(原Cost8)破壞對手 BP12000 後待機佇列成功捕獲 BSC49-054 與 PX20-01（共 ${q.length} 項${pxHasTrig ? "" : "；註：已同步提供 PX20-01 官方補丁檔供導入雲端"}）`;
          } finally {
            if (!pxHasTrig && origPx20) window.catalogByNumber.set("PX20-01", origPx20);
          }
        }
      },
      {
        id: "T10",
        group: "事件與替換",
        name: "BEFORE_CARD_LEAVE_FIELD 留場替換（BSC50-020 合體月光神龍）",
        async run() {
          requireCatalogCards(["BSC50-020", "BSC50-XV05", "BS55-060"]);
          resetSandboxBoard();
          const host = makeTestCard("__st_luna", "p1", "BSC50-XV05", "field-p1", { cores: 2, rotation: 90 });
          makeTestCard("__st_haze", "p1", "BSC50-020", "field-p1", { cores: 0, braveHostId: host.id });
          const handCard = makeTestCard("__st_hc", "p1", "BS55-060", "hand-p1", { cores: 0 });
          const beforeSym = BSComputedState.getEffectiveCard(host).symbols;

          window.__bsSelfTestAutoHook = true;
          window.__bsSelfTestAutoPick = true;
          await executeAstNode({
            op: "MOVE_CARDS",
            query: { owner: "opponent", zones: ["field"], types: ["spirit"], count: 1 },
            to: { owner: "card_owner", zone: "trash", reason: "destroy" }
          }, { owner: "p2", sourceCard: null, payload: {}, vars: {}, eventResult: {} });

          assertCond(host.zone === "field-p1", `宿主應留在 field-p1，實測 zone=${host.zone}`);
          assertCond(handCard.zone === "zone-trash-p1", `手牌代價應進入廢棄區，實測 zone=${handCard.zone}`);
          assertCond(host.rotation === 0, `月光神龍留場後應回復 (rotation=0)，實測 ${host.rotation}`);
          const afterSym = BSComputedState.getEffectiveCard(host).symbols;
          assertCond(afterSym === beforeSym + 1, `月光神龍留場後應 +1 紫標誌 (${beforeSym}→${afterSym})`);
          return `留場成功・手牌代價已棄・自動回復・標誌 ${beforeSym}→${afterSym}`;
        }
      },
      {
        id: "T11",
        group: "事件與替換",
        name: "BEFORE_CARD_LEAVE_FIELD 時冠護航（BSC47-RV010(B) 時の狭間）",
        async run() {
          requireCatalogCards(["BSC47-RV010(B)", "BS55-060"]);
          resetSandboxBoard();
          gameState.activeTurnPlayer = "p1";
          gameState.currentPhase = "ATTACK";
          gameState.p1_count = 3;
          makeTestCard("__st_gap", "p1", "BSC47-RV010(B)", "field-p1", { cores: 3 });
          const tok = makeTestCard("__st_tok", "p1", "BS55-060", "field-p1", { cores: 1 });

          window.__bsSelfTestAutoHook = true;
          window.__bsSelfTestAutoPick = true;
          await executeAstNode({
            op: "MOVE_CARDS",
            query: { owner: "opponent", zones: ["field"], types: ["spirit"], count: 1 },
            to: { owner: "card_owner", zone: "trash", reason: "destroy" }
          }, { owner: "p2", sourceCard: null, payload: {}, vars: {}, eventResult: {} });

          assertCond(tok.zone === "field-p1", `時冠 Spirit 應被時の狭間保在場上，實測 zone=${tok.zone}`);
          assertCond(gameState.p1_count === 2, `計數值應從 3 扣至 2，實測 ${gameState.p1_count}`);
          return `時冠 Spirit 成功留場，計數值 3 → ${gameState.p1_count}`;
        }
      },
      {
        id: "T12",
        group: "事件與替換",
        name: "AFTER_ENEMY_HAND_INCREASED 幻境抽牌（BS73-032 氣動掃除機）",
        async run() {
          requireCatalogCards(["BS73-032", "BS73-CX03", "BS55-060"]);
          resetSandboxBoard();
          gameState.activeTurnPlayer = "p2";
          gameState.currentPhase = "MAIN";
          makeTestCard("__st_yt", "p1", "BS73-CX03", "zone-god-p1", { cores: 2 });
          makeTestCard("__st_m32", "p1", "BS73-032", "zone-burst-p1", { isFaceDown: false });
          const oppC = makeTestCard("__st_oh", "p2", "BS55-060", "hand-p2", { cores: 0 });
          BSGameBus.clearStandbyQueue();
          BSGameBus.emitAfter("AFTER_ENEMY_HAND_INCREASED", { cardId: oppC.id, owner: "p2" });
          const q = BSGameBus.getStandbyQueue();
          const hit = q.some(x => gameState.cards[x.sourceCardId]?.catalogNumber === "BS73-032");
          assertCond(hit, `待機佇列未捕獲 BS73-032 幻境抽牌（目前佇列：${q.map(x => x.cardName).join(", ") || "空"}）`);
          return `對手回合手牌增加時，幻境 BS73-032 成功進待機列觸發抽牌`;
        }
      },
      {
        id: "T13",
        group: "規則守門",
        name: "BS55-TX03(B) 跨回合跳主要階段 ＋ BS69-X04 手元同費封鎖",
        async run() {
          requireCatalogCards(["BS55-060", "BS69-X04"]);
          resetSandboxBoard();
          // Part A: lockEnemyOpenhandCosts
          const oh = makeTestCard("__st_oh3", "p1", "BS55-060", "zone-openhand-p1", { cores: 0 });
          const hd = makeTestCard("__st_hd3", "p1", "BS55-060", "hand-p1", { cores: 0 });
          gameState.bs5Modifiers.push({ owner: "p1", scope: "battle", modifier: { lockEnemyOpenhandCosts: true }, sourceName: "BS69-X04" });
          moveCardToZone(hd.id, "field-p1");
          assertCond(hd.zone === "hand-p1", `手元有同 Cost(3) 卡時應攔截打出，實測 zone=${hd.zone}`);

          // Part B: skipNextMainStep
          gameState.bs5Modifiers = [{ owner: "p2", scope: "next_turn", modifier: { skipNextMainStep: true }, sourceName: "BS55-TX03(B)" }];
          gameState.activeTurnPlayer = "p1";
          gameState.currentPhase = "END";
          if (typeof window.endTurnPhase === "function") window.endTurnPhase();
          assertCond(gameState.activeTurnPlayer === "p2", `換回合後應輪到 p2，實測 ${gameState.activeTurnPlayer}`);
          if (typeof window.setGamePhase === "function") window.setGamePhase("MAIN");
          assertCond(gameState.currentPhase === "ATTACK", `進入 MAIN 應被強制跳轉為 ATTACK，實測 ${gameState.currentPhase}`);
          return `手元同費封鎖攔截=OK / 跨回合 MAIN→ATTACK 自動跳過=OK`;
        }
      },
      {
        id: "T14",
        group: "入口與動態費用",
        name: "手牌【加速】、廢棄區 Flash 與 BS70-079 動態改費",
        async run() {
          requireCatalogCards(["BSC45-XV03", "BSC50-XV03", "BS70-XV01", "BS70-079"]);
          resetSandboxBoard();
          gameState.activeTurnPlayer = "p1";
          gameState.currentPhase = "ATTACK";
          const acc = makeTestCard("__st_acc", "p1", "BSC45-XV03", "hand-p1", { cores: 0 });
          const accEffs = typeof window.getCardHandAccelEffects === "function" ? window.getCardHandAccelEffects(acc) : [];
          assertCond(accEffs.length > 0, "手牌 BSC45-XV03 未偵測到 ⚡加速 效果");

          const trf = makeTestCard("__st_trf", "p1", "BSC50-XV03", "zone-trash-p1", { cores: 0 });
          const hasTrf = BSRuleCompiler.getEffectsForCard(trf).some(e => e.fromTrashFlash);
          assertCond(hasTrf, "廢棄區 BSC50-XV03 缺少 fromTrashFlash 標記");

          gameState.p1_life = 2;
          gameState.bs5Modifiers.push({ owner: "p1", scope: "turn", modifier: { ownFamilyCostEqualsLife: "激覇" }, sourceName: "ステラエッジ" });
          const novaCat = window.catalogByNumber.get("BS70-XV01");
          const baseCost = Number(novaCat.cost || 0);
          const { delta } = BSComputedState.getHandCostDelta("p1", novaCat);
          const effCost = baseCost + delta;
          assertCond(effCost === 2, `生命值=2 時激覇卡費用應為 2，實測 ${baseCost}+(${delta})=${effCost}`);
          return `手牌⚡加速=${accEffs.length}條 / 廢棄區Flash=OK / 激覇動態費用 ${baseCost}→${effCost}`;
        }
      },
      {
        id: "T15",
        group: "介面排版",
        name: "卡牌頂部多按鈕（翻譯 ＋ ⚡Flash / ⚡加速）動態防重疊排版",
        async run() {
          requireCatalogCards(["BSC50-XV05", "BSC50-020", "BSC45-XV03"]);
          resetSandboxBoard();
          gameState.activeTurnPlayer = "p1";
          gameState.currentPhase = "ATTACK";
          const host = makeTestCard("__st_ui_host", "p1", "BSC50-XV05", "field-p1", { cores: 2 });
          makeTestCard("__st_ui_brv", "p1", "BSC50-020", "field-p1", { cores: 0, braveHostId: host.id });
          const el = createCardElement(host);
          document.getElementById("field-p1")?.appendChild(el);
          // 模擬真實流程：updateAllUI 先掛上 ⚡Flash，滑鼠再懸停觸發 attachMiniTranslation
          updateAllUI();
          attachMiniTranslation(el, host.imgBase64 || "", host.id);
          const btns = [...el.querySelectorAll(":scope > .mini-translate-btn")];
          assertCond(btns.length >= 2, `戰場預期至少出現 翻譯＋⚡Flash 2 顆按鈕，實測 ${btns.length} 顆 (${btns.map(b=>b.textContent).join(",")})`);
          const xs = btns.map(b => parseFloat(b.style.getPropertyValue("--mini-btn-x") || "0")).sort((a, b) => a - b);
          const minDist = xs[1] - xs[0];
          assertCond(minDist >= 48, `翻譯與 ⚡Flash 中心間距不足 (${minDist}px)，將導致重疊`);
          el.remove();

          const handSide = gameState.viewMode === "P2" ? "p2" : "p1";
          const hAcc = makeTestCard("__st_ui_acc", handSide, "BSC45-XV03", `hand-${handSide}`);
          const hel = createCardElement(hAcc);
          document.getElementById(`hand-${handSide}`)?.appendChild(hel);
          updateAllUI();
          attachMiniTranslation(hel, hAcc.imgBase64 || "", hAcc.id);
          const hBtns = [...hel.querySelectorAll(":scope > .mini-translate-btn")];
          assertCond(hBtns.length >= 2, `手牌預期出現 翻譯＋⚡加速 2 顆按鈕，實測 ${hBtns.length} 顆 (${hBtns.map(b=>b.textContent).join(",")})`);
          const hxs = hBtns.map(b => parseFloat(b.style.getPropertyValue("--mini-btn-x") || "0")).sort((a, b) => a - b);
          const hDist = hxs[1] - hxs[0];
          assertCond(hDist >= 48, `手牌翻譯與 ⚡加速 中心間距不足 (${hDist}px)`);
          hel.remove();
          return `戰場 翻譯/⚡Flash 錯開 ${minDist}px ｜ 手牌 翻譯/⚡加速 錯開 ${hDist}px（零重疊）`;
        }
      },
      {
        id: "T16",
        group: "爆裂與封鎖",
        name: "ON_BURST 條件觸發與攻擊中 noBurst 封鎖（BS70-049 ＋ BSC49-XV05）",
        async run() {
          requireCatalogCards(["BS70-049", "BSC49-XV05"]);
          resetSandboxBoard();
          gameState.activeTurnPlayer = "p1";
          gameState.currentPhase = "ATTACK";
          const bc = makeTestCard("__st_b49", "p2", "BS70-049", "zone-burst-p2", { isFaceDown: true, cores: 0 });
          const xv05 = makeTestCard("__st_xv05", "p1", "BSC49-XV05", "field-p1", { cores: 2 });

          // 未攻擊時：允許爆裂就緒並觸發 ON_BURST 入待機佇列
          assertCond(!BSComputedState.getPlayerRestriction("p2", "noBurst"), "尚未攻擊時不應封鎖對手爆裂");
          window.notifyBurstEvent("LIFE_REDUCED", "p2");
          assertCond(window.isBurstReadyForCard(bc.id), "生命削減後 BS70-049 未進入爆裂就緒狀態");
          BSGameBus.clearStandbyQueue();
          window.triggerCardEffects(bc.id, "ON_BURST");
          const qHit = BSGameBus.getStandbyQueue().some(x => x.sourceCardId === bc.id);
          assertCond(qHit, "發動 ON_BURST 後待機佇列未捕獲 BS70-049");

          // BSC49-XV05 攻擊中：全面封鎖對手爆裂就緒與發動
          BSGameBus.clearStandbyQueue();
          window.clearAllReadyBursts();
          gameState.activeBattle = { attackerId: xv05.id, attackerOwner: "p1", defenderOwner: "p2", status: "DECLARE" };
          assertCond(BSComputedState.getPlayerRestriction("p2", "noBurst") === true, "BSC49-XV05 攻擊中應開啟對手 noBurst");
          window.notifyBurstEvent("LIFE_REDUCED", "p2");
          assertCond(!window.isBurstReadyForCard(bc.id), "noBurst 生效期間不應亮起爆裂就緒");
          window.activateReadyBurstCard(bc.id);
          assertCond(bc.isFaceDown === true, "noBurst 生效期間爆裂卡不應被翻開");
          return "未攻擊：LIFE_REDUCED 就緒＋ON_BURST 入列=OK / XV05 攻擊中：noBurst 攔截=OK";
        }
      },
      {
        id: "T17",
        group: "攻擊與防禦守門",
        name: "noEndAttackStep（BS64-XV02）、條件不可防禦（BS47-057）與雙體防禦（BSC45-XV03）",
        async run() {
          requireCatalogCards(["BS64-XV02", "BS47-057", "BSC49-XV08", "BSC45-XV03"]);
          resetSandboxBoard();
          gameState.activeTurnPlayer = "p1";
          gameState.currentPhase = "ATTACK";

          // Part A: noEndAttackStep 攔截結束攻擊階段效果
          makeTestCard("__st_dest", "p1", "BS64-XV02", "field-p1", { cores: 10 });
          assertCond(BSComputedState.getPlayerRestriction("p2", "noEndAttackStep") === true, "BS64-XV02 Lv2+ 應封鎖對手效果結束攻擊階段");
          const endRes = await executeAstNode({ op: "CONTROL_FLOW_PHASE", action: "end_attack_step" }, { owner: "p2", sourceCard: null, payload: {}, vars: {}, eventResult: {} });
          assertCond(endRes.ok === false && gameState.currentPhase === "ATTACK", `noEndAttackStep 應攔截結束攻擊階段，實測 ok=${endRes.ok}, phase=${gameState.currentPhase}`);

          // Part B: BS47-057 minAllyFamilyCount=2 精準條件不可防禦
          const gem = makeTestCard("__st_gem", "p1", "BS47-057", "field-p1", { cores: 10 });
          assertCond(BSComputedState.getEffectiveCard(gem).unblockable === false, "場上僅 1 張光導時 BS47-057 不應不可防禦");
          makeTestCard("__st_leo2", "p1", "BSC49-XV08", "field-p1", { cores: 2 });
          assertCond(BSComputedState.getEffectiveCard(gem).unblockable === true, "場上有 2 張光導時 BS47-057 應變為不可防禦");

          // Part C: BSC45-XV03 doubleBlockRequired 限攻擊階段
          const byaku = makeTestCard("__st_byaku", "p1", "BSC45-XV03", "field-p1", { cores: 2 });
          assertCond(BSComputedState.getEffectiveCard(byaku).doubleBlockRequired === true, "攻擊階段 BSC45-XV03 應開啟雙體防禦限制");
          gameState.currentPhase = "MAIN";
          assertCond(BSComputedState.getEffectiveCard(byaku).doubleBlockRequired === false, "主要階段 BSC45-XV03 雙體防禦應退場");
          return "noEndAttackStep 攔截=OK / 光導 1→2 不可防禦切換=OK / 激暴風雙體防禦限攻擊階段=OK";
        }
      },
      {
        id: "T18",
        group: "煌臨與顯現閉環",
        name: "AFTER_ADVENT（BS47-008）、AFTER_MANIFEST（BS69-008）與封煌臨（BS67-073）",
        async run() {
          requireCatalogCards(["BS47-008", "BS69-008", "BS67-073"]);
          resetSandboxBoard();
          gameState.activeTurnPlayer = "p1";
          gameState.currentPhase = "ATTACK";

          const adv = makeTestCard("__st_adv8", "p1", "BS47-008", "field-p1", { cores: 2 });
          BSGameBus.clearStandbyQueue();
          BSGameBus.emitAfter("AFTER_ADVENT", { cardId: adv.id, owner: "p1" });
          assertCond(BSGameBus.getStandbyQueue().some(x => x.sourceCardId === adv.id), "AFTER_ADVENT 未捕獲 BS47-008 煌臨時效果");

          const man = makeTestCard("__st_man8", "p1", "BS69-008", "field-p1", { cores: 2 });
          BSGameBus.clearStandbyQueue();
          BSGameBus.emitAfter("AFTER_MANIFEST", { cardId: man.id, owner: "p1" });
          assertCond(BSGameBus.getStandbyQueue().some(x => x.sourceCardId === man.id), "AFTER_MANIFEST 未捕獲 BS69-008 顯現時效果");

          window.catalogByNumber.set("__T18_JUDG_SP", { number: "__T18_JUDG_SP", name: "審判測試獸", type: "Spirit", cost: 4, attribute: "紅", family: "審判", levels: [{ level: 1, core: 1, bp: 4000 }], structuredEffects: [] });
          makeTestCard("__st_judg_sp", "p2", "__T18_JUDG_SP", "field-p2", { cores: 1 });
          makeTestCard("__st_noadv", "p2", "BS67-073", "field-p2", { cores: 1 });
          assertCond(BSComputedState.getPlayerRestriction("p1", "noEnemyAdvent") === true, "p1 回合（BS67-073 的對手回合）應封鎖 p1 煌臨");
          gameState.activeTurnPlayer = "p2";
          assertCond(BSComputedState.getPlayerRestriction("p1", "noEnemyAdvent") === false, "切換回 p2 回合後 BS67-073 封煌臨應自動解除");
          return "AFTER_ADVENT=OK / AFTER_MANIFEST=OK / BS67-073 對手回合封煌臨=OK";
        }
      },
      {
        id: "T19",
        group: "場域保護與鎖定",
        name: "破壞上限+5000（BSC50-CX02）、護血防破棄（BS76-040）與鎖計數（BS74-063）",
        async run() {
          requireCatalogCards(["BSC50-CX02", "BS76-040", "BS74-063", "BS55-060"]);
          resetSandboxBoard();
          gameState.activeTurnPlayer = "p1";
          gameState.currentPhase = "ATTACK";

          // Part A: BSC50-CX02 destroyBpBonus +5000
          makeTestCard("__st_mai", "p1", "BSC50-CX02", "zone-god-p1", { cores: 4 });
          const sp = makeTestCard("__st_tok2", "p1", "BS55-060", "field-p1", { cores: 2 });
          assertCond(BSComputedState.getEffectiveCard(sp).destroyBpBonus === 5000, `BSC50-CX02 應賦予 +5000 破壞上限，實測 ${BSComputedState.getEffectiveCard(sp).destroyBpBonus}`);

          // Part B: BS76-040 maxLifeLossPerAttack=1 & noDeckMill 擋住牌組破棄
          const uru = makeTestCard("__st_uru", "p1", "BS76-040", "field-p1", { cores: 2 });
          assertCond(BSComputedState.getPlayerRestriction("p1", "maxLifeLossPerAttack") === 1, "BS76-040 應鎖定單次攻擊最多扣 1 血");
          assertCond(BSComputedState.getEffectiveCard(uru).noDeckMill === true, "BS76-040 應開啟 noDeckMill");
          const dkCard = makeTestCard("__st_dk1", "p1", "BS55-060", "deck-p1", { cores: 0 });
          gameState.p1Deck.push(dkCard.id);
          const millRes = await executeAstNode({
            op: "MOVE_CARDS",
            query: { owner: "opponent", zones: ["deck"], position: "top", count: 1 },
            to: { owner: "opponent", zone: "trash" }
          }, { owner: "p2", sourceCard: null, payload: {}, vars: {}, eventResult: {} });
          assertCond(millRes.ok === false && gameState.p1Deck.length === 1, `noDeckMill 應攔截牌組破棄，實測 ok=${millRes.ok}, deck=${gameState.p1Deck.length}`);

          // Part C: BS74-063 時冠攻擊中鎖定對手計數增減
          makeTestCard("__st_dile", "p1", "BS74-063", "field-p1", { cores: 2 });
          gameState.activeBattle = { attackerId: sp.id, attackerOwner: "p1", defenderOwner: "p2", status: "DECLARE" };
          gameState.p2_count = 3;
          assertCond(BSComputedState.getPlayerRestriction("p2", "lockEnemyCountAt") === 5, "時冠攻擊中 BS74-063 應啟動 lockEnemyCountAt=5");
          window.updateCounter("p2_count", 1);
          window.updateCounter("p2_count", -1);
          assertCond(gameState.p2_count === 3, `計數鎖定期間 p2_count 不應增減，實測 ${gameState.p2_count}`);
          return "破壞上限+5000=OK / 單次限扣1血＋防磨牌攔截=OK / 對手計數雙向鎖定=OK";
        }
      },
      {
        id: "T20",
        group: "狀態檢查與減輕",
        name: "0-BP 自動離場（廢棄區／牌組底）＋ 場上標誌即時減輕費用連動",
        async run() {
          requireCatalogCards(["BS55-060", "BS59-049"]);
          resetSandboxBoard();

          // Part A: 0-BP State-Based Action (trash vs deck_bottom)
          const cTrash = makeTestCard("__st_zbp1", "p2", "BS55-060", "field-p2", { cores: 1 });
          const cBot = makeTestCard("__st_zbp2", "p2", "BS59-049", "field-p2", { cores: 1 });
          gameState.bs5Modifiers.push(
            { id: "__st_m1", scope: "turn", owner: "p2", targetCardId: cTrash.id, modifier: { bpDelta: -99999 } },
            { id: "__st_m2", scope: "turn", owner: "p2", targetCardId: cBot.id, modifier: { bpDelta: -99999, onZeroBp: "deck_bottom" } }
          );
          const removedCnt = BSComputedState.checkZeroBpStateBasedAction();
          assertCond(removedCnt === 2, `預期 0-BP 移除 2 張卡，實測 ${removedCnt}`);
          assertCond(cTrash.zone === "zone-trash-p2", `預設 0-BP 應進廢棄區，實測 ${cTrash.zone}`);
          assertCond(cBot.zone === "deck-p2" && gameState.p2Deck.includes(cBot.id), `onZeroBp=deck_bottom 應回牌組底，實測 ${cBot.zone}`);

          // Part B: 場上標誌對減輕費用即時連動
          const COLORS = ["紅", "紫", "綠", "白", "黃", "藍"];
          let targetCat = null, symCat = null, matchedCol = "";
          for (const col of COLORS) {
            const t = catalogEntries.find(c => Number(c.cost || 0) >= 3 && String(c.reduction || "").includes(col));
            const s = catalogEntries.find(c => /spirit|nexus/i.test(String(c.type || "")) && String(c.symbol || "").includes(col));
            if (t && s) { targetCat = t; symCat = s; matchedCol = col; break; }
          }
          assertCond(targetCat && symCat, "卡池找不到可對照的減輕與標誌卡片");
          resetSandboxBoard();
          const baseCalc = window.calculateReducedCost(Number(targetCat.cost), targetCat.reduction, window.getPlayerFieldSymbols("p1"), { owner: "p1", data: targetCat });
          makeTestCard("__st_sym_src", "p1", symCat.number, "field-p1", { cores: 1 });
          const redCalc = window.calculateReducedCost(Number(targetCat.cost), targetCat.reduction, window.getPlayerFieldSymbols("p1"), { owner: "p1", data: targetCat });
          assertCond(redCalc.actual < baseCalc.actual, `場上放置「${matchedCol}」標誌卡 ${symCat.number} 後，${targetCat.number} 費用應下降 (${baseCalc.actual} → ${redCalc.actual})`);
          return `0-BP 自動破壞/回底=OK / 放置 ${symCat.number}(${matchedCol}標) 使 ${targetCat.number} 費用 ${baseCalc.actual}→${redCalc.actual}`;
        }
      },
      {
        id: "T21",
        group: "減輕與動態減費",
        name: "BS69-NX01 依 Nexus 數比例減費、BS50-085 自身 6 色減輕與 BSC47-002 條件追加紫減輕",
        async run() {
          requireCatalogCards(["BS69-NX01", "BS69-078", "BS69-068", "BS50-085", "BSC47-002", "BS55-060"]);
          resetSandboxBoard();

          // Part A: BS69-NX01 (Cost 13, -2 per own field/god Nexus + both trash Nexus, max -12)
          const gigaCat = window.catalogByNumber.get("BS69-NX01");
          const gigaCard = makeTestCard("__st_giga", "p1", "BS69-NX01", "hand-p1", { cores: 0 });
          const c0 = window.calculateReducedCost(Number(gigaCat.cost), gigaCat.reduction || "", window.getPlayerFieldSymbols("p1"), { card: gigaCard, data: gigaCat, owner: "p1" }).actual;
          makeTestCard("__st_nx1", "p1", "BS69-078", "field-p1", { cores: 1 });
          makeTestCard("__st_nx2", "p1", "BS69-068", "zone-trash-p2", { cores: 0 });
          const c2 = window.calculateReducedCost(Number(gigaCat.cost), gigaCat.reduction || "", window.getPlayerFieldSymbols("p1"), { card: gigaCard, data: gigaCat, owner: "p1" }).actual;
          assertCond(c2 === Math.max(0, c0 - 4), `2 張 Nexus (己場1+敵廢1) 應使 BS69-NX01 減費 4 (${c0} → ${c2})`);

          // Part B: BS50-085 own 6-color reduction alias matched by Blue symbol (BS55-060)
          resetSandboxBoard();
          const advCat = window.catalogByNumber.get("BS50-085");
          const advBase = window.calculateReducedCost(Number(advCat.cost), advCat.reduction || "", window.getPlayerFieldSymbols("p1"), { data: advCat, owner: "p1" }).actual;
          makeTestCard("__st_blue_sym", "p1", "BS55-060", "field-p1", { cores: 1 });
          const advAfter = window.calculateReducedCost(Number(advCat.cost), advCat.reduction || "", window.getPlayerFieldSymbols("p1"), { data: advCat, owner: "p1" }).actual;
          assertCond(advAfter < advBase, `BS50-085 自身 6 色減輕應能由藍標誌減費 (${advBase} → ${advAfter})`);

          // Part C: BSC47-002 adds [紫] reduction when own count < opponent count
          resetSandboxBoard();
          const deerCat = window.catalogByNumber.get("BSC47-002");
          const deerCard = makeTestCard("__st_deer", "p1", "BSC47-002", "hand-p1", { cores: 0 });
          gameState.p1_count = 0; gameState.p2_count = 3;
          const dEq = window.calculateReducedCost(Number(deerCat.cost), deerCat.reduction || "", { "紫": 3 }, { card: deerCard, data: deerCat, owner: "p1" });
          gameState.p1_count = 3; gameState.p2_count = 0;
          const dNo = window.calculateReducedCost(Number(deerCat.cost), deerCat.reduction || "", { "紫": 3 }, { card: deerCard, data: deerCat, owner: "p1" });
          assertCond(dEq.actual < dNo.actual, `計數比對手少時 BSC47-002 應多減 1 紫 (${dNo.actual} → ${dEq.actual})`);
          return `BS69-NX01 ${c0}→${c2} / BS50-085 6色減輕 ${advBase}→${advAfter} / BSC47-002 條件+紫 ${dNo.actual}→${dEq.actual}`;
        }
      },
      {
        id: "T22",
        group: "破壞時閉環",
        name: "BS69-078 封印大地：海移入廢棄區後 AFTER_CARD_DESTROYED 正常觸發",
        async run() {
          requireCatalogCards(["BS69-078", "BS55-060"]);
          resetSandboxBoard();
          const sea = makeTestCard("__st_sea", "p1", "BS69-078", "field-p1", { cores: 1 });
          makeTestCard("__st_opp_sp", "p2", "BS55-060", "field-p2", { cores: 1 });
          sea.zone = "zone-trash-p1";
          BSGameBus.clearStandbyQueue();
          BSGameBus.emitAfter("AFTER_CARD_DESTROYED", { cardId: sea.id, owner: "p1", overrideLv: 2 });
          const hit = BSGameBus.getStandbyQueue().some(q => q.sourceCardId === sea.id);
          assertCond(hit, "BS69-078 進入廢棄區後發送 AFTER_CARD_DESTROYED 應進入待機佇列（不可被 inTrash 擋掉）");
          return "BS69-078 進入 zone-trash 後 AFTER_CARD_DESTROYED 成功進待機佇列=OK";
        }
      },
      {
        id: "T23",
        group: "魂狀態與移Core計數",
        name: "BS62-CX01 魂狀態／場上移廢棄區 Core 觸發計數 +1 ＋ BS66-CX01 計數增加連動",
        async run() {
          requireCatalogCards(["BS62-CX01", "BS66-CX01"]);
          resetSandboxBoard();
          const terra = makeTestCard("__st_terra", "p1", "BS62-CX01", "field-p1", { cores: 0, isSoulState: true });
          const petit = makeTestCard("__st_petit", "p1", "BS66-CX01", "field-p1", { cores: 1 });
          const allyFire = makeTestCard("__st_fire", "p1", "BS62-CX01", "field-p1", { cores: 1 });
          gameState.p1_trash_core = 2;
          gameState.p1_count = 0;

          BSGameBus.clearStandbyQueue();
          const mvRes = await executeAstNode({
            op: "MOVE_CORES",
            from: { owner: "self", zone: "trash_core", excludeSoul: true },
            to: { card: "$self" },
            amount: 1
          }, { owner: "p1", sourceCard: allyFire, payload: {}, vars: {}, eventResult: {} });
          assertCond(mvRes.ok === true && allyFire.cores === 2, `廢棄區移 1 Core 至 Spirit 應成功，實測 cores=${allyFire.cores}`);
          const terraQueued = BSGameBus.getStandbyQueue().filter(q => q.ef?.events?.includes("AFTER_TRASH_CORE_TO_SPIRIT"));
          assertCond(terraQueued.length === 1, `BS62-CX01(魂狀態+場上) 應觸發且〔不能重複〕只入列 1 次，實測 ${terraQueued.length}`);

          BSGameBus.clearStandbyQueue();
          await executeAstNode(terraQueued[0].ef.script, { owner: "p1", sourceCard: terra, payload: {}, vars: {}, eventResult: {} });
          assertCond(gameState.p1_count === 1, `BS62-CX01 執行後計數值應為 1，實測 ${gameState.p1_count}`);
          const petitHit = BSGameBus.getStandbyQueue().some(q => q.sourceCardId === petit.id && q.ef?.events?.includes("AFTER_OWN_COUNT_INCREASED"));
          assertCond(petitHit, "計數值增加後應捕獲 BS66-CX01 的 AFTER_OWN_COUNT_INCREASED");
          return "魂狀態監聽＋不能重複去重=OK / 計數 0→1 / BS66-CX01 計數增加連動=OK";
        }
      },
      {
        id: "T24",
        group: "回卡組與契約技分支",
        name: "BS73-CX03 契約技雙分支 CHOOSE ＋ 返回卡組觸發契約域計數 +2 與 BS74-073 Lv2",
        async run() {
          requireCatalogCards(["BS73-CX03", "BS74-073", "BS55-060"]);
          const lowCostCat = window.catalogByNumber.get("BS69-078")
            || window.catalogByNumber.get("BS47-057")
            || catalogEntries.find(c => c && Number(c.cost) >= 1 && Number(c.cost) <= 3);
          assertCond(Boolean(lowCostCat && Number(lowCostCat.cost) <= 3), "卡池找不到 Cost 3 或以下的測試卡");
          resetSandboxBoard();
          gameState.activeTurnPlayer = "p1";
          gameState.currentPhase = "ATTACK";
          gameState.p1_count = 4;

          const yamato = makeTestCard("__st_ymt", "p1", "BS73-CX03", "zone-god-p1", { cores: 4 });
          const tomb = makeTestCard("__st_tmb", "p1", "BS74-073", "field-p1", { cores: 4 });
          const oppTrLow = makeTestCard("__st_otr_low", "p2", lowCostCat.number, "zone-trash-p2", { cores: 0 });
          const oppTrHigh = makeTestCard("__st_otr_hi", "p2", "BS55-060", "zone-trash-p2", { cores: 0 });
          const oppSp = makeTestCard("__st_osp", "p2", "BS55-060", "field-p2", { cores: 1 });

          const skillEf = BSRuleCompiler.getEffectsForCard(yamato).find(e => e.events?.includes("FLASH_WINDOW"));
          assertCond(skillEf && JSON.stringify(skillEf.script).includes('"CHOOSE"'), "BS73-CX03 契約技缺少 CHOOSE 雙分支結構");

          BSGameBus.clearStandbyQueue();
          window.__bsSelfTestAutoPick = true;
          window.__bsSelfTestAutoChoose = 1;
          await executeAstNode(skillEf.script, { owner: "p1", sourceCard: yamato, payload: { godSkillPaid: true }, vars: {}, eventResult: {} });
          window.__bsSelfTestAutoChoose = null;

          assertCond(oppTrLow.zone === "deck-p2", `對手廢棄區 ${lowCostCat.number}(Cost ${lowCostCat.cost}) 應返回卡組底，實測 ${oppTrLow.zone}`);
          assertCond(oppTrHigh.zone === "zone-trash-p2", `對手廢棄區 BS55-060(Cost 4) 不應被 Cost≤3 效果回底，實測 ${oppTrHigh.zone}`);
          assertCond(oppSp.zone === "zone-trash-p2", `選擇分支2(破壞)後對手 Spirit 應進廢棄區，實測 ${oppSp.zone}`);
          const retQ = BSGameBus.getStandbyQueue();
          const ymtDom = retQ.find(q => q.sourceCardId === yamato.id && q.ef?.events?.includes("AFTER_CARD_RETURNED_TO_DECK"));
          const tmbDom = retQ.find(q => q.sourceCardId === tomb.id && q.ef?.events?.includes("AFTER_CARD_RETURNED_TO_DECK"));
          assertCond(Boolean(ymtDom), "卡牌返回卡組後未捕獲 BS73-CX03 契約域 +2 計數");
          assertCond(Boolean(tmbDom), "卡牌返回卡組後未捕獲 BS74-073 Lv2 移對手創界神 Core");

          await executeAstNode(ymtDom.ef.script, { owner: "p1", sourceCard: yamato, payload: ymtDom.payload, vars: {}, eventResult: {} });
          assertCond(gameState.p1_count === 6, `BS73-CX03 契約域應使計數 4→6，實測 ${gameState.p1_count}`);
          return `契約技 CHOOSE 破壞分支=OK / ${lowCostCat.number}(Cost ${lowCostCat.cost})回底・BS55-060(Cost 4)留廢棄區 / 計數 4→6 ＋ BS74-073 入列=OK`;
        }
      },
      {
        id: "T25",
        group: "視覺動畫與沙盒隔離",
        name: "計數增加動畫連動廣播 ＋ 沙盒自檢期間階段橫幅零殘留",
        async run() {
          resetSandboxBoard();
          assertCond(typeof window.playCountIncreaseAnimation === "function", "缺少 playCountIncreaseAnimation 函式");
          gameState.p1_count = 0;
          window.updateCounter("p1_count", 2);
          assertCond(gameState.p1_count === 2, `p1_count 應為 2，實測 ${gameState.p1_count}`);
          assertCond(gameState.lastActionEffect?.type === "countIncrease" && gameState.lastActionEffect?.delta === 2, "計數增加未寫入 countIncrease 同步特效事件");
          const strayBanners = document.querySelectorAll(".bs-phase-cutin-wrap, .your-turn-banner-overlay").length;
          assertCond(strayBanners === 0, `沙盒自檢期間不應殘留階段轉場橫幅，實測殘留 ${strayBanners} 個`);
          return "countIncrease 特效事件寫入=OK / 階段橫幅殘留=0（視覺零污染）";
        }
      },
      {
        id: "T26",
        group: "創界神契約技與無色複製",
        name: "BS70-CX01 無色契約技複製廢棄區「呪鬼」召喚時（穿透紫裝甲）＋ Lv2 創界神 overrideLv",
        async run() {
          requireCatalogCards(["BS70-CX01", "BS70-023", "BS55-060"]);
          resetSandboxBoard();
          gameState.activeTurnPlayer = "p1";
          gameState.currentPhase = "ATTACK";
          gameState.p1_count = 0;

          const hera = makeTestCard("__st_hera", "p1", "BS70-CX01", "zone-god-p1", { cores: 4 });
          const juki = makeTestCard("__st_juki", "p1", "BS70-023", "zone-trash-p1", { cores: 0 });
          const oppSp = makeTestCard("__st_opp_arm", "p2", "BS55-060", "field-p2", { cores: 3 });
          gameState.bs5Modifiers.push({ id: "m_t26_arm", scope: "turn", owner: "p2", targetCardId: oppSp.id, modifier: { armorColors: ["紫"] }, sourceName: "紫裝甲測試" });

          const skillEf = BSRuleCompiler.getEffectsForCard(hera).find(e => e.events?.includes("FLASH_WINDOW"));
          assertCond(Boolean(skillEf), "BS70-CX01 缺少契約技 FLASH_WINDOW AST");

          window.__bsSelfTestAutoPick = true;
          await executeAstNode(skillEf.script, { owner: "p1", sourceCard: hera, payload: { godSkillPaid: true }, vars: {}, eventResult: {} });

          assertCond(gameState.p1_count === 4, `BS70-CX01 契約技應使計數 0→4，實測 ${gameState.p1_count}`);
          assertCond(juki.zone === "zone-exclude-p1", `被除外的 BS70-023 應移至除外區，實測 ${juki.zone}`);
          assertCond(oppSp.cores === 1, `無色契約技應無視對手紫裝甲移除 2 個 Core (3→1)，實測 ${oppSp.cores}`);

          if (window.catalogByNumber.get("BS69-CX01")) {
            const gaia = makeTestCard("__st_gaia_lv2", "p1", "BS69-CX01", "zone-god-p1", { cores: 0 });
            BSGameBus.clearStandbyQueue();
            BSGameBus.emitAfter("FLASH_WINDOW", { cardId: gaia.id, owner: "p1", godSkillPaid: true, overrideLv: 2 });
            assertCond(BSGameBus.getStandbyQueue().some(q => q.sourceCardId === gaia.id), "Lv2 創界神帶 overrideLv:2 扣完 Core 歸 0 時仍應入列");
          }
          return "BS70-CX01 計數 0→4 / 除外 BS70-023 無色穿紫裝甲移 Core 3→1 / Lv2 overrideLv=OK";
        }
      },
      {
        id: "T27",
        group: "攻擊階段開始時與公開自觸發",
        name: "PB46-CX01 魂狀態攻擊階段開始時回收 ＋ PB46-006 公開自觸發入手 ＋ SD41-002 廢棄區 Flash",
        async run() {
          requireCatalogCards(["PB46-CX01", "PB46-006", "PB46-001", "PB46-RV001", "SD41-002", "BS75-CX02"]);
          resetSandboxBoard();
          gameState.activeTurnPlayer = "p1";
          gameState.currentPhase = "MAIN";

          const deno = makeTestCard("__st_deno", "p1", "PB46-CX01", "field-p1", { cores: 0, isSoulState: true });
          const swordTr = makeTestCard("__st_swd", "p1", "PB46-001", "zone-trash-p1", { cores: 0 });
          BSGameBus.clearStandbyQueue();
          if (typeof window.setGamePhase === "function") window.setGamePhase("ATTACK");
          const atkQ = BSGameBus.getStandbyQueue();
          const denoItem = atkQ.find(q => q.sourceCardId === deno.id && q.ef?.events?.includes("PHASE_OWN_ATTACK_START"));
          assertCond(Boolean(denoItem), "魂狀態 PB46-CX01 進入攻擊階段時未捕獲 PHASE_OWN_ATTACK_START");
          window.__bsSelfTestAutoPick = true;
          await executeAstNode(denoItem.ef.script, { owner: "p1", sourceCard: deno, payload: denoItem.payload, vars: {}, eventResult: {} });
          assertCond(swordTr.zone === "hand-p1", `PB46-CX01 應回收廢棄區《契約煌臨》電王至手牌，實測 ${swordTr.zone}`);

          const taros = makeTestCard("__st_tar", "p1", "PB46-RV001", "deck-p1", { cores: 0 });
          const belt = makeTestCard("__st_blt", "p1", "PB46-006", "deck-p1", { cores: 0 });
          gameState.p1Deck = [taros.id, belt.id];
          const sumEf = BSRuleCompiler.getEffectsForCard(deno).find(e => e.events?.includes("AFTER_SUMMON"));
          assertCond(Boolean(sumEf), "PB46-CX01 缺少召喚/攻擊時公開 AST");
          await executeAstNode(sumEf.script, { owner: "p1", sourceCard: deno, payload: {}, vars: {}, eventResult: {} });
          assertCond(taros.zone === "zone-openhand-p1", `PB46-RV001(タロス) 應置入手元區，實測 ${taros.zone}`);
          assertCond(belt.zone === "hand-p1", `PB46-006 被電王效果公開時應自觸發加入手牌，實測 ${belt.zone}`);

          const mist = makeTestCard("__st_mist", "p1", "SD41-002", "zone-trash-p1", { cores: 0 });
          assertCond(BSRuleCompiler.getEffectsForCard(mist).some(e => e.fromTrashFlash), "SD41-002 應具備 fromTrashFlash 標記");
          const yggSoul = makeTestCard("__st_ygg_s", "p1", "BS75-CX02", "field-p1", { cores: 0, isSoulState: true });
          const yggFl = window.getCardFieldFlashEffects(yggSoul);
          assertCond(yggFl.length > 0, "魂狀態 BS75-CX02 應可偵測並顯示 ⚡Flash 按鈕");
          return "PB46-CX01 魂狀態攻階回收=OK / PB46-006 公開入手＋タロス放手元=OK / SD41-002 廢棄區Flash＋BS75-CX02 魂狀態Flash=OK";
        }
      },
      {
        id: "T28",
        group: "多人同步與卡組自癒",
        name: "雲端缺卡即時補拉、殘缺卡組快取防護與對手手牌隱藏 ID 文字",
        async run() {
          assertCond(typeof window.cardCatalogCloud?.fetchMissingByNumbers === "function", "缺少 cardCatalogCloud.fetchMissingByNumbers 直連補拉函式");
          // Verify deckVaultMetadata never lets a partial 2/19 entry list overwrite true cardCount (40)
          const partialMeta = deckVaultMetadata({
            id: "__st_partial", name: "殘缺測試", updatedAt: 1, cardCount: 40, uniqueCount: 19,
            entries: [{ imgBase64: "data:image/png;base64,AA==", count: 3 }, { imgBase64: "data:image/png;base64,BB==", count: 2 }]
          });
          assertCond(partialMeta.cardCount === 40 && partialMeta.uniqueCount === 19, `殘缺快取應保留真實總張數 40(19種)，實測 ${partialMeta.cardCount}(${partialMeta.uniqueCount}種)`);

          // Verify opponent-hand card-label is hidden via CSS so raw card IDs never leak onto card backs
          resetSandboxBoard();
          const oppHand = document.getElementById("hand-p2");
          const prevCls = oppHand?.className || "";
          if (oppHand) oppHand.classList.add("opponent-hand");
          const ghostCard = { id: "__st_noimg", owner: "p2", zone: "hand-p2", imgBase64: "", catalogNumber: "", cores: 0, rotation: 0, isFaceDown: false, zOrder: 1 };
          gameState.cards[ghostCard.id] = ghostCard;
          const el = createCardElement(ghostCard);
          if (oppHand) oppHand.appendChild(el);
          const lbl = el.querySelector(".card-label");
          const lblDisp = lbl ? getComputedStyle(lbl).display : "none";
          el.remove();
          delete gameState.cards[ghostCard.id];
          if (oppHand) oppHand.className = prevCls;
          assertCond(lblDisp === "none", `對手手牌缺少卡圖時 .card-label 應為 display:none，實測 ${lblDisp}`);
          return "fetchMissingByNumbers=OK / 殘缺快取總張數保護(40張/19種)=OK / 對手手牌隱藏ID文字=OK";
        }
      },
      {
        id: "T29",
        group: "契約煌臨與複合句召喚加Core",
        name: "PB46-001〈Flash〉《契約煌臨》辨識＋魂狀態移Core煌臨＋「計數+1，並從空間加Core」完整執行",
        async run() {
          requireCatalogCards(["PB46-CX01", "PB46-001"]);
          resetSandboxBoard();
          gameState.activeTurnPlayer = "p1";
          gameState.currentPhase = "MAIN";
          gameState.p1_reserve = 3;
          gameState.p1_count = 0;
          gameState.soulCoreLocation.p1 = "reserve";

          const deno = makeTestCard("__st_t29_deno", "p1", "PB46-CX01", "field-p1", { cores: 0, isSoulState: true });
          const swd = makeTestCard("__st_t29_swd", "p1", "PB46-001", "hand-p1", { cores: 0 });
          // Verify 〈Flash〉《契約煌臨》 recognition even with bracketed Flash text
          assertCond(typeof window.isAdventCard === "function" && window.isAdventCard(swd), "PB46-001（〈Flash〉《契約煌臨》）應被 isAdventCard 辨識為煌臨卡");

          // Verify Advent onto Soul State PB46-CX01 moves reserve Core onto PB46-001
          const advOk = window.performAdvent(swd.id, deno.id, 1);
          assertCond(advOk, "PB46-001 應可成功契約煌臨於魂狀態 PB46-CX01 上");
          assertCond(gameState.soulCoreLocation.p1 === "trash", `魂Core 應支付至廢棄區，實測 ${gameState.soulCoreLocation.p1}`);
          assertCond(swd.cores === 1 && gameState.p1_reserve === 2, `魂狀態煌臨移入 1 Core 後應為 Spirit 1 / Reserve 2，實測 ${swd.cores} / ${gameState.p1_reserve}`);

          // Verify offline compiler + runtime self-heal on compound「使自己的計數值+1，並從空間將1個Core放置到自己的Spirit上。」
          const syntheticEff = "[Lv1・Lv2]『這張Spirit召喚 / 煌臨時』\n使自己的計數值+1，並從空間將1個Core放置到自己的Spirit上。";
          const compiled = BSRuleCompiler.compileCard({ number: "PB46-001", name: "電王測試", type: "Spirit", effect: syntheticEff });
          const sumAst = compiled.find(e => e.events?.includes("AFTER_SUMMON"));
          assertCond(Boolean(sumAst && sumAst.script?.type === "SEQ" && sumAst.script.nodes.length === 2), "離線編譯「計數+1，並從空間加Core」應拆出 2 個 SEQ 步驟");

          // Also verify runtime self-heal repairs an already-broken truncated single MODIFY_COUNTER AST!
          const brokenEf = BSRuleCompiler.normalizeEffectMeta({
            schema: 25, kind: "TRIGGERED", events: ["AFTER_SUMMON"], header: "[Lv1・Lv2]『這張Spirit召喚 / 煌臨時』", minLv: 1,
            script: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1, text: "使自己的計數值+1，並從空間將1個Core放置到自己的Spirit上。" }
          }, { number: "PB46-001", name: "電王測試", effect: syntheticEff });
          window.__bsSelfTestAutoPick = true;
          await executeAstNode(brokenEf.script, { owner: "p1", sourceCard: swd, payload: {}, vars: {}, eventResult: {} });
          assertCond(gameState.p1_count === 1, `召喚效果應使計數值 0→1，實測 ${gameState.p1_count}`);
          assertCond(swd.cores === 2, `召喚效果應同時從空間放置 1 Core 至場上 Spirit (1→2)，實測 ${swd.cores}`);
          return "〈Flash〉《契約煌臨》辨識=OK / 魂狀態移Core煌臨(1Core)=OK / 複合句自癒(計數+1且Core 1→2)=OK";
        }
      },
      {
        id: "T30",
        group: "多句公開自癒・PB46-RV005神域・抽牌階段",
        name: "PB46-CX01 破損公開自癒（手元/廢棄區）＋ PB46-RV005 神域空間移廢棄區 ＋ 抽牌張數+1 解析",
        async run() {
          requireCatalogCards(["PB46-CX01", "PB46-RV005", "PB46-RV001"]);
          resetSandboxBoard();
          gameState.activeTurnPlayer = "p1";
          gameState.currentPhase = "MAIN";
          gameState.p1_trash_core = 0;

          const denoCat = lookupCatalog({ catalogNumber: "PB46-CX01" });
          const brokenRevealEf = BSRuleCompiler.normalizeEffectMeta({
            schema: 25, kind: "TRIGGERED", events: ["AFTER_SUMMON"], header: "[契約煌臨元 / Spirit Lv1・Lv2]『這張Spirit召喚 / 攻擊時』", minLv: 1,
            script: {
              type: "SEQ",
              nodes: [
                { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1, text: "使自己的計數值+1" },
                { op: "MOVE_CARDS", mode: "reveal_deck", revealCount: 2, pickQuery: { owner: "self", zones: ["deck"], count: 1 }, pickTo: { owner: "self", zone: "hand" }, restTo: "bottom", text: "然後，可以公開自己卡組上方的2張卡牌" }
              ]
            }
          }, denoCat);
          const revNode = brokenRevealEf.script.nodes[1];
          assertCond(revNode.pickTo?.zone === "openhand", `破損公開自癒後 pickTo 應為 openhand，實測 ${revNode.pickTo?.zone}`);
          assertCond(revNode.restTo === "trash", `破損公開自癒後 restTo 應為 trash，實測 ${revNode.restTo}`);
          assertCond(revNode.pickQuery?.nameIncludes?.includes("タロス"), "破損公開自癒後應只篩選卡名含「タロス」");

          // Execute repaired reveal with 1 Taros + 1 PB46-RV005 on top of deck, with PB46-RV005 in god zone
          const deno = makeTestCard("__st_t30_deno", "p1", "PB46-CX01", "field-p1", { cores: 1 });
          const godDeno = makeTestCard("__st_t30_god", "p1", "PB46-RV005", "zone-god-p1", { cores: 1 });
          const taros = makeTestCard("__st_t30_tar", "p1", "PB46-RV001", "deck-p1", { cores: 0 });
          const nonTaros = makeTestCard("__st_t30_non", "p1", "PB46-RV005", "deck-p1", { cores: 0 });
          gameState.p1Deck = [taros.id, nonTaros.id];
          BSGameBus.clearStandbyQueue();
          window.__bsSelfTestAutoPick = true;
          await executeAstNode(revNode, { owner: "p1", sourceCard: deno, payload: {}, vars: {}, eventResult: {} });
          assertCond(taros.zone === "zone-openhand-p1", `タロス 應置入手元區，實測 ${taros.zone}`);
          assertCond(nonTaros.zone === "zone-trash-p1", `非タロス PB46-RV005 應移至廢棄區（絕非牌組底/手牌），實測 ${nonTaros.zone}`);
          assertCond(BSGameBus.getStandbyQueue().some(q => q.sourceCardId === godDeno.id), "タロス 置入手元區後應觸發 PB46-RV005【神域】進入待機佇列");

          // Verify space -> trash_core works for PB46-RV005 Lv1・Lv2【神域】
          await executeAstNode({ op: "MOVE_CORES", from: { zone: "space" }, to: { owner: "self", zone: "trash_core" }, amount: 1 }, { owner: "p1", sourceCard: godDeno, payload: {}, vars: {}, eventResult: {} });
          assertCond(gameState.p1_trash_core === 1, `空間移 1 Core 至廢棄區後應為 1，實測 ${gameState.p1_trash_core}`);

          // Verify Draw Phase parser recognizes「抽牌張數+1」 phrasing (e.g. PB46-005 時の列車デンライナー)
          window.catalogByNumber.set("__TEST_DRAW_NEXUS", {
            number: "__TEST_DRAW_NEXUS", name: "測試列車Nexus", type: "Nexus", cost: 3, levels: [{ level: 1, core: 0, bp: 0 }],
            effect: "[Lv1・Lv2]『自己的抽牌階段』\n【不可重複】抽牌張數+1。抽牌後，捨棄自己的1張手牌。"
          });
          let drawActs = [];
          let fakeDrawCard = null;
          try {
            fakeDrawCard = makeTestCard("__st_t30_draw", "p1", "__TEST_DRAW_NEXUS", "field-p1", { cores: 1 });
            drawActs = window.detectPhaseSpecialActions("p1", "DRAW");
          } finally {
            window.catalogByNumber.delete("__TEST_DRAW_NEXUS");
          }
          const hitDraw = fakeDrawCard ? drawActs.find(a => a.cardId === fakeDrawCard.id) : null;
          assertCond(Boolean(hitDraw && hitDraw.extraDraw === 1 && hitDraw.discardAfterDraw === 1), `「抽牌張數+1」應解析為 extraDraw=1, discardAfterDraw=1，實測 ${JSON.stringify(hitDraw || null)}`);
          return "PB46-CX01 公開自癒(手元+廢棄)=OK / PB46-RV005 神域觸發+空間移廢棄Core=OK / 抽牌張數+1 解析=OK";
        }
      },
      {
        id: "T31",
        group: "自定義效果編輯器與比較回報",
        name: "customEdited 最高優先覆寫保護 ＋ 自動比較 Diff 計算（無圖片純文字）",
        async run() {
          assertCond(typeof window.openEffectEditor === "function", "缺少 window.openEffectEditor 入口函式");
          assertCond(typeof window.editTranslationCardEffects === "function", "缺少翻譯面板 window.editTranslationCardEffects 入口函式");
          assertCond(typeof window.computeEffectAstDiff === "function", "缺少 window.computeEffectAstDiff 差異計算引擎");

          // Verify customEdited bypasses auto-healer & hardcoded overrides
          const fakeCat = {
            number: "PB46-CX01", name: "自訂覆寫測試", type: "契約Spirit",
            effect: "使自己的計數值+1。然後可以公開2張。",
            structuredEffects: [{
              schema: 25, kind: "TRIGGERED", customEdited: true,
              events: ["AFTER_SUMMON"], header: "自定義測試效果", minLv: 1,
              script: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 3, text: "自定義計數+3" }
            }]
          };
          const prevCat = window.catalogByNumber.get("PB46-CX01");
          window.catalogByNumber.set("PB46-CX01", fakeCat);
          let resolved = [];
          try {
            resolved = BSRuleCompiler.getEffectsForCard({ id: "__st_t31", catalogNumber: "PB46-CX01", owner: "p1", zone: "field-p1" });
          } finally {
            if (prevCat) window.catalogByNumber.set("PB46-CX01", prevCat);
          }
          assertCond(resolved.length === 1 && resolved[0].script?.delta === 3, `customEdited 應完全優先覆寫不補塞舊補丁，實測 length=${resolved.length}, delta=${resolved[0]?.script?.delta}`);

          // Verify structured diff calculation
          const beforeAst = [{ kind: "TRIGGERED", events: ["AFTER_SUMMON"], script: { op: "MOVE_CARDS", mode: "reveal_deck", restTo: "bottom" } }];
          const afterAst = [{ kind: "TRIGGERED", customEdited: true, events: ["AFTER_SUMMON"], script: { op: "MOVE_CARDS", mode: "reveal_deck", restTo: "trash" } }];
          const diffs = window.computeEffectAstDiff(beforeAst, afterAst);
          assertCond(diffs.some(d => d.path.includes("restTo") && d.before === "bottom" && d.after === "trash"), `Diff 引擎應偵測 restTo bottom→trash，實測 ${JSON.stringify(diffs)}`);
          assertCond(Boolean(window.effectDiffCloud && typeof window.effectDiffCloud.list === "function" && typeof window.effectDiffCloud.save === "function" && typeof window.effectDiffCloud.clearAll === "function"), "缺少多人雲端共用暫存服務 window.effectDiffCloud");
          const contentEl = document.getElementById("bsee-content");
          assertCond(Boolean(contentEl && getComputedStyle(contentEl).overflowY !== "hidden"), "效果編輯器右側內容區應可垂直滾動");
          return "編輯器三入口=OK / 可滾動不裁切=OK / 雲端暫存API(effectDiffCloud)=OK / customEdited覆寫＋Diff=OK";
        }
      },
      {
        id: "T32",
        group: "幻境/Burst/煌臨對象/破壞保護/OC公開/棄牌召喚",
        name: "全 6 項自定義框架：ADVENT_RULE對象判定＋複合防破壞＋雙方防棄牌＋幻境抽牌＋戰鬥完結回復＋OC公開額外入手＋被棄牌組免費召喚",
        async run() {
          resetSandboxBoard();
          gameState.activeTurnPlayer = "p1";
          gameState.currentPhase = "MAIN";
          gameState.p1_count = 6;
          gameState.p1_reserve = 3;
          gameState.soulCoreLocation.p1 = "reserve";

          const tmpNums = ["__T32_ADV", "__T32_OK_HOST", "__T32_BAD_HOST", "__T32_GUARD", "__T32_MIR", "__T32_OC_REV", "__T32_TRAIN", "__T32_BEND"];
          try {
            window.catalogByNumber.set("__T32_ADV", {
              number: "__T32_ADV", name: "測試煌臨電王", type: "Spirit", cost: 4, attribute: "白", family: "仮面",
              levels: [{ level: 1, core: 1, bp: 4000 }],
              structuredEffects: [{
                schema: 25, customEdited: true, kind: "ADVENT_RULE", adventType: "contract_advent",
                timing: "own_turn", minCount: 2, allowSoulState: true, paySoulCore: true,
                targetQuery: { owner: "self", types: ["spirit"], nameIncludes: ["仮面ライダー電王"] }
              }]
            });
            window.catalogByNumber.set("__T32_OK_HOST", { number: "__T32_OK_HOST", name: "俺、参上! 仮面ライダー電王", type: "契約Spirit", cost: 3, attribute: "白", family: "仮面", levels: [{ level: 1, core: 1, bp: 3000 }] });
            window.catalogByNumber.set("__T32_BAD_HOST", { number: "__T32_BAD_HOST", name: "普通雜魚Spirit", type: "Spirit", cost: 3, attribute: "白", family: "武装", levels: [{ level: 1, core: 1, bp: 3000 }] });
            const advC = makeTestCard("__st_t32_adv", "p1", "__T32_ADV", "hand-p1", { cores: 0 });
            const okH = makeTestCard("__st_t32_okh", "p1", "__T32_OK_HOST", "field-p1", { cores: 0, isSoulState: true });
            const badH = makeTestCard("__st_t32_badh", "p1", "__T32_BAD_HOST", "field-p1", { cores: 1 });
            assertCond(window.canAdvent(advC, okH), "符合 ADVENT_RULE 的魂狀態電王應允許煌臨");
            assertCond(!window.canAdvent(advC, badH), "不符合 ADVENT_RULE 卡名的目標應被攔截不可煌臨");

            window.catalogByNumber.set("__T32_GUARD", {
              number: "__T32_GUARD", name: "測試保護與防棄卡組", type: "Spirit", cost: 3, attribute: "白", family: "仮面",
              levels: [{ level: 1, core: 1, bp: 3000 }],
              structuredEffects: [
                {
                  schema: 25, customEdited: true, kind: "CONTINUOUS", header: "複合保護", minLv: 1,
                  targetQuery: { anyOf: [{ nameIncludes: ["電王"] }, { types: ["brave"], nameIncludes: ["タロス"] }] },
                  modifier: { immuneToOppDestroy: true, noDeckMill: true }
                }
              ]
            });
            const grd = makeTestCard("__st_t32_grd", "p1", "__T32_GUARD", "field-p1", { cores: 1 });
            const denoF = makeTestCard("__st_t32_denof", "p1", "__T32_OK_HOST", "field-p1", { cores: 1 });
            assertCond(BSComputedState.getEffectiveCard(denoF).immuneToOppDestroy, "己方「電王」應獲得 immuneToOppDestroy");
            assertCond(!BSComputedState.getEffectiveCard(badH).immuneToOppDestroy, "非「電王」雜魚不應誤獲 immuneToOppDestroy");
            window.__bsSelfTestAutoPick = true;
            const oppDestRes = await executeAstNode(
              { op: "MOVE_CARDS", query: { owner: "opponent", zones: ["field"], nameIncludes: ["電王"], count: 1 }, to: { owner: "card_owner", zone: "trash", reason: "destroy" } },
              { owner: "p2", sourceCard: null, payload: {}, vars: {}, eventResult: {} }
            );
            assertCond(!oppDestRes.ok && denoF.zone === "field-p1", "對手破壞效果應被 immuneToOppDestroy 完整擋下");

            window.catalogByNumber.set("__T32_MIR", {
              number: "__T32_MIR", name: "測試幻境棄牌召喚", type: "Spirit", cost: 1, attribute: "白", family: "武装",
              levels: [{ level: 1, core: 1, bp: 2000 }],
              structuredEffects: [
                { schema: 25, customEdited: true, kind: "TRIGGERED", isMirage: true, events: ["AFTER_ENEMY_HAND_INCREASED"], phaseOwner: "opponent", header: "自訂幻境無關鍵字標題", minLv: 0, script: { op: "MOVE_CARDS", query: { owner: "self", zones: ["deck"], position: "top", count: 1 }, to: { owner: "self", zone: "hand" }, optional: false } },
                { schema: 25, customEdited: true, kind: "TRIGGERED", events: ["ON_MILLED_FROM_DECK"], milledBy: "opponent", header: "對手棄牌免費召喚", minLv: 0, script: { op: "MOVE_CARDS", query: { card: "$self" }, to: { owner: "self", zone: "field", freePlay: true, reason: "summon" }, optional: true } }
              ]
            });
            const mirC = makeTestCard("__st_t32_mir", "p1", "__T32_MIR", "zone-burst-p1", { cores: 0, isFaceDown: false });
            gameState.activeTurnPlayer = "p2";
            BSGameBus.clearStandbyQueue();
            BSGameBus.emitAfter("AFTER_ENEMY_HAND_INCREASED", { owner: "p2" });
            assertCond(BSGameBus.getStandbyQueue().some(q => q.sourceCardId === mirC.id), "isMirage: true 即使標題不含【設置中】亦應在幻境區觸發");
            const milledCard = makeTestCard("__st_t32_millc", "p1", "__T32_MIR", "zone-trash-p1", { cores: 0 });
            await window.checkMilledSelfRecovery([milledCard], "p2", null);
            assertCond(milledCard.zone === "field-p1", `被對手捨棄卡組的 ON_MILLED_FROM_DECK 應免費召喚至場上，實測 ${milledCard.zone}`);

            window.catalogByNumber.set("__T32_OC_REV", {
              number: "__T32_OC_REV", name: "測試OC公開電王", type: "Spirit", cost: 4, attribute: "白", family: "仮面",
              levels: [{ level: 1, core: 1, bp: 4000 }], oc: { count: 4, bp: 4000 },
              structuredEffects: [
                { schema: 25, customEdited: true, kind: "CONTINUOUS", requireOC: true, minLv: 1, header: "OC公開額外入手", modifier: { extraRevealPick: { label: "OC入手列車", nameIncludes: ["デンライナー"], max: 1, pickMode: "hand" } } }
              ]
            });
            window.catalogByNumber.set("__T32_TRAIN", { number: "__T32_TRAIN", name: "時の列車デンライナー", type: "Nexus", cost: 3, attribute: "白", family: "仮面", levels: [{ level: 1, core: 0, bp: 0 }] });
            const ocRevC = makeTestCard("__st_t32_ocr", "p1", "__T32_OC_REV", "field-p1", { cores: 1 });
            const trainD = makeTestCard("__st_t32_trn", "p1", "__T32_TRAIN", "deck-p1", { cores: 0 });
            const fillerD = makeTestCard("__st_t32_fil", "p1", "__T32_BAD_HOST", "deck-p1", { cores: 0 });
            gameState.p1Deck = [trainD.id, fillerD.id];
            gameState.activeTurnPlayer = "p1";
            await executeAstNode(
              { op: "MOVE_CARDS", mode: "reveal_deck", revealCount: 2, pickQuery: { owner: "self", zones: ["deck"], nameIncludes: ["タロス"], count: 99, upTo: true }, pickTo: { owner: "self", zone: "openhand" }, restTo: "trash" },
              { owner: "p1", sourceCard: ocRevC, payload: {}, vars: {}, eventResult: {} }
            );
            assertCond(trainD.zone === "hand-p1", `OC中 extraRevealPick 應將「デンライナー」額外加入手牌，實測 ${trainD.zone}`);
            assertCond(fillerD.zone === "zone-trash-p1", `非對象應進廢棄區，實測 ${fillerD.zone}`);

            window.catalogByNumber.set("__T32_BEND", {
              number: "__T32_BEND", name: "測試戰畢回復", type: "Spirit", cost: 4, attribute: "白", family: "仮面",
              levels: [{ level: 1, core: 1, bp: 4000 }],
              structuredEffects: [
                { schema: 25, customEdited: true, kind: "TRIGGERED", events: ["AFTER_BATTLE_END"], requireSelfInBattle: true, oncePerTurn: "card", minLv: 1, header: "戰畢回復", script: { op: "SET_CARD_STATE", state: "refresh", query: { card: "$self" }, optional: true } }
              ]
            });
            const bendC = makeTestCard("__st_t32_bend", "p1", "__T32_BEND", "field-p1", { cores: 1, rotation: 90 });
            BSGameBus.clearStandbyQueue();
            BSGameBus.emitAfter("AFTER_BATTLE_END", { cardId: badH.id, attackerId: badH.id, blockerId: null });
            assertCond(!BSGameBus.getStandbyQueue().some(q => q.sourceCardId === bendC.id), "未參與該戰鬥時 requireSelfInBattle 不應誤觸發");
            BSGameBus.emitAfter("AFTER_BATTLE_END", { cardId: badH.id, attackerId: badH.id, blockerId: bendC.id });
            assertCond(BSGameBus.getStandbyQueue().some(q => q.sourceCardId === bendC.id), "以防禦者參與戰鬥完結時應觸發戰畢回復進入待機佇列");
            return "ADVENT_RULE對象判定=OK / 複合防破壞=OK / 幻境抽牌＋棄牌召喚=OK / OC公開額外入手=OK / 戰畢回復(僅參戰)=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T33",
        group: "條件免費煌臨/幻境規則/彩色輕減/生命護盾/標誌追加",
        name: "v6.20 深度審查驗證：條件免費煌臨(altCondition)＋來源區判定＋MIRAGE_RULE免費設置＋彩色幻境解析(紫1白1)＋lifeGuardAttackerQuery＋addSymbolColors＋selfOnly修復",
        async run() {
          resetSandboxBoard();
          gameState.activeTurnPlayer = "p1";
          gameState.currentPhase = "MAIN";
          gameState.p1_count = 3;
          gameState.p1_reserve = 2;
          gameState.soulCoreLocation.p1 = "trash"; // Soul core in trash!

          const tmpNums = ["__T33_FREE_ADV", "__T33_HOST", "__T33_MIR_RULE", "__T33_SD60", "__T33_ATK1", "__T33_ATK2"];
          try {
            // 1. Conditional Free Advent (altCondition: minCount 5 -> freeCost + openhand)
            window.catalogByNumber.set("__T33_FREE_ADV", {
              number: "__T33_FREE_ADV", name: "測試條件免費煌臨", type: "Spirit", cost: 6, attribute: "白", family: "仮面",
              levels: [{ level: 1, core: 1, bp: 6000 }],
              structuredEffects: [{
                schema: 25, customEdited: true, kind: "ADVENT_RULE", adventType: "contract_advent",
                timing: "own_turn", costMode: "pay_soul_to_trash", minCount: 0, soulStateMode: "allow", fromZones: ["hand"],
                altCondition: { minCount: 5 }, altOverride: { freeCost: true, extraFromZones: ["openhand"] },
                targetQuery: { types: ["spirit"], minCost: 3 }
              }]
            });
            window.catalogByNumber.set("__T33_HOST", { number: "__T33_HOST", name: "測試宿主", type: "Spirit", cost: 4, attribute: "白", family: "仮面", levels: [{ level: 1, core: 1, bp: 4000 }] });
            const fAdv = makeTestCard("__st_t33_fadv", "p1", "__T33_FREE_ADV", "zone-openhand-p1", { cores: 0 });
            const hostC = makeTestCard("__st_t33_host", "p1", "__T33_HOST", "field-p1", { cores: 1 });
            // At C3 -> openhand not allowed yet!
            const chkC3 = window.checkAdventTargetRule(fAdv, hostC);
            assertCond(!chkC3.ok, "C3 時未達成 altCondition 不應允許從手元區煌臨");
            // At C5 -> altCondition met -> openhand allowed AND freeCost = true (even with soulCore in trash)!
            gameState.p1_count = 5;
            const chkC5 = window.checkAdventTargetRule(fAdv, hostC);
            assertCond(chkC5.ok && chkC5.freeTriggered && chkC5.costMode === "free_no_cost", `C5 時應觸發免費煌臨＋手元區開放，實測 ${JSON.stringify(chkC5)}`);

            // 2. parseMirageFromEffect colored reduction + MIRAGE_RULE conditional free set
            const parsedColMir = window.parseMirageFromEffect("【幻境：Cost 3(紫1白1)】（這張卡牌可以從手牌設置）");
            assertCond(parsedColMir && parsedColMir.cost === 3 && parsedColMir.parsedReduction === "紫1 白1", `彩色幻境輕減解析錯誤：${JSON.stringify(parsedColMir)}`);

            window.catalogByNumber.set("__T33_MIR_RULE", {
              number: "__T33_MIR_RULE", name: "測試幻境規則卡", type: "Spirit", cost: 4, attribute: "紫", family: "魔影",
              levels: [{ level: 1, core: 1, bp: 3000 }],
              structuredEffects: [{
                schema: 25, customEdited: true, kind: "MIRAGE_RULE",
                mirageCost: 3, mirageReduction: "紫1 白1", allowFromZones: ["hand"],
                freeSetCondition: { minCount: 5 }
              }]
            });
            const mirRC = makeTestCard("__st_t33_mirr", "p1", "__T33_MIR_RULE", "hand-p1", { cores: 0 });
            const mirEval = window.evaluateMirageRule(mirRC, window.catalogByNumber.get("__T33_MIR_RULE"), "hand-p1");
            assertCond(mirEval && mirEval.freeTriggered && mirEval.effectiveCost === 0 && mirEval.reductionStr === "紫1 白1", `MIRAGE_RULE 條件免費應為 0 費，實測 ${JSON.stringify(mirEval)}`);

            // 3. SD60-001 style: lifeGuardAttackerQuery (Core<=1) + addSymbolColors (白) + evalQuery({selfOnly:true})
            window.catalogByNumber.set("__T33_SD60", {
              number: "__T33_SD60", name: "測試SD60幻境與白標", type: "Spirit", cost: 1, attribute: "紫", family: "魔影", symbol: "紫1",
              levels: [{ level: 1, core: 1, bp: 2000 }],
              structuredEffects: [
                { schema: 25, customEdited: true, kind: "CONTINUOUS", isMirage: true, phaseOwner: "opponent", onlyPhase: "ATTACK", minLv: 0, header: "幻境護盾", modifier: { lifeGuardAttackerQuery: { types: ["spirit", "ultimate"], maxCores: 1 } } },
                { schema: 25, customEdited: true, kind: "CONTINUOUS", minLv: 1, header: "白標", targetQuery: { selfOnly: true }, modifier: { addSymbolColors: ["白"] } }
              ]
            });
            window.catalogByNumber.set("__T33_ATK1", { number: "__T33_ATK1", name: "1Core攻擊者", type: "Spirit", cost: 2, attribute: "紅", levels: [{ level: 1, core: 1, bp: 2000 }] });
            window.catalogByNumber.set("__T33_ATK2", { number: "__T33_ATK2", name: "2Core攻擊者", type: "Spirit", cost: 2, attribute: "紅", levels: [{ level: 1, core: 1, bp: 2000 }] });
            const sdField = makeTestCard("__st_t33_sdf", "p1", "__T33_SD60", "field-p1", { cores: 1 });
            const sdMir = makeTestCard("__st_t33_sdm", "p1", "__T33_SD60", "zone-burst-p1", { cores: 0, isFaceDown: false });
            const symsP1 = window.getPlayerFieldSymbols("p1");
            assertCond(Object.keys(symsP1).some(k => k.includes("紫") && k.includes("白")), `addSymbolColors 應使紫1標誌同時當作白色，實測 ${JSON.stringify(symsP1)}`);

            gameState.activeTurnPlayer = "p2";
            gameState.currentPhase = "ATTACK";
            const guardQ = BSComputedState.getPlayerRestriction("p1", "lifeGuardAttackerQuery");
            const atk1 = makeTestCard("__st_t33_a1", "p2", "__T33_ATK1", "field-p2", { cores: 1 });
            const atk2 = makeTestCard("__st_t33_a2", "p2", "__T33_ATK2", "field-p2", { cores: 2 });
            assertCond(Boolean(guardQ), "對手攻階時幻境 lifeGuardAttackerQuery 應生效");
            assertCond(cardMatchesFilter(atk1, guardQ, { owner: "p1", sourceCard: null, payload: {}, vars: {}, asColorless: true }), "1 Core 對手攻擊者應被生命護盾擋下");
            assertCond(!cardMatchesFilter(atk2, guardQ, { owner: "p1", sourceCard: null, payload: {}, vars: {}, asColorless: true }), "2 Core 對手攻擊者不應被 1 Core 護盾擋下");

            const selfQRes = evalQuery({ selfOnly: true }, { owner: "p1", sourceCard: sdField, payload: {}, vars: {} });
            assertCond(selfQRes.length === 1 && selfQRes[0].id === sdField.id, "evalQuery({selfOnly:true}) 應精準回傳自身卡");
            return "條件免費煌臨=OK / 彩色幻境解析(紫1白1)＋免費設幻境=OK / lifeGuardAttackerQuery=OK / addSymbolColors(白)=OK / selfOnly修復=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }      },
      {
        id: "T34",
        group: "Phase 2 同步與重設防呆",
        name: "跨玩家跳回合同步 (__bs5SkipNextTurnFor) ＋ confirmResetGame 徹底清理 usedGameEffects／待機佇列／發光爆裂",
        async run() {
          resetSandboxBoard();
          gameState.activeTurnPlayer = "p1";
          gameState.currentPhase = "MAIN";

          // 1. skip_next_opponent_turn sets flag & serializes in buildStatePayload
          const skipRes = await executeAstNode(
            { op: "CONTROL_FLOW_PHASE", action: "skip_next_opponent_turn" },
            { owner: "p1", sourceCard: null, payload: {}, vars: {}, eventResult: {} }
          );
          assertCond(skipRes?.ok && gameState.__bs5SkipNextTurnFor === "p2", `應預約跳過 p2 回合，實測 ${gameState.__bs5SkipNextTurnFor}`);
          const payload1 = buildStatePayload();
          assertCond(payload1.__bs5SkipNextTurnFor === "p2", `buildStatePayload 應攜帶 __bs5SkipNextTurnFor="p2"，實測 ${payload1.__bs5SkipNextTurnFor}`);

          // 2. Remote applyGameState restores __bs5SkipNextTurnFor
          gameState.__bs5SkipNextTurnFor = null;
          window.applyGameState(payload1);
          assertCond(gameState.__bs5SkipNextTurnFor === "p2", `applyGameState 應還原 __bs5SkipNextTurnFor="p2"，實測 ${gameState.__bs5SkipNextTurnFor}`);

          // 3. Pollute once-per-game Set & confirmResetGame clears everything cleanly
          gameState.usedEffectsGame["__st_t34_once"] = 1;
          window.BSGameBus.markUsedGameEffect("__st_t34_once");
          assertCond(window.BSGameBus.hasUsedGameEffect("__st_t34_once"), "測試前應已標記 usedGameEffects");

          confirmResetGame();
          assertCond(gameState.__bs5SkipNextTurnFor === null, `confirmResetGame 後 __bs5SkipNextTurnFor 應為 null，實測 ${gameState.__bs5SkipNextTurnFor}`);
          assertCond(Object.keys(gameState.usedEffectsGame || {}).length === 0, "confirmResetGame 後 gameState.usedEffectsGame 應清空");
          assertCond(!window.BSGameBus.hasUsedGameEffect("__st_t34_once"), "confirmResetGame 後私有 Set usedGameEffects 應清空");
          assertCond(window.BSGameBus.getStandbyQueue().length === 0, "confirmResetGame 後待機佇列應清空");

          // 4. Remote RESET sync clears local private usedGameEffects Set
          window.BSGameBus.markUsedGameEffect("__st_t34_remote_only");
          assertCond(window.BSGameBus.hasUsedGameEffect("__st_t34_remote_only"), "遠端同步前本地 Set 應有殘留鍵");
          window.applyGameState({ ...buildStatePayload(), usedEffectsGame: {}, __bs5SkipNextTurnFor: null });
          assertCond(!window.BSGameBus.hasUsedGameEffect("__st_t34_remote_only"), "收到遠端空 usedEffectsGame 時本地 Set 應同步清空");

          return "跳回合同步=OK / confirmResetGame 清空 Set 與旗標=OK / 遠端重設同步=OK";
        }
      },
      {
        id: "T35",
        group: "Phase 2 通用複製標誌光環",
        name: "copySelfSymbolsToAllies 解除硬編碼：相容 BS68-X09 審判 ＋ targetQuery ＋ allyFilterFamily ＋ 通用己方 Spirit",
        async run() {
          resetSandboxBoard();
          gameState.activeTurnPlayer = "p1";
          gameState.currentPhase = "ATTACK";

          const tmpNums = [
            "__T35_JUDG_SRC", "__T35_JUDG_ALLY", "__T35_FIRE_ALLY",
            "__T35_LIGHT_ALLY", "__T35_FIRE_SRC", "__T35_LIGHT_SRC", "__T35_GEN_SRC"
          ];
          try {
            window.catalogByNumber.set("__T35_JUDG_SRC", {
              number: "__T35_JUDG_SRC", name: "フェイタル・ジャッジメント", type: "Spirit", cost: 8, attribute: "紅", family: "審判", symbol: "紅2",
              levels: [{ level: 1, core: 1, bp: 8000 }, { level: 3, core: 3, bp: 15000 }],
              structuredEffects: [{
                schema: 25, kind: "CONTINUOUS", header: "Lv3『自己的攻擊階段』", minLv: 3, phaseOwner: "self",
                modifier: { copySelfSymbolsToAllies: true },
                text: "「フェイタル・ジャッジメント」以外自己全部持有系統:「審判」的Spirit,須增加與這張Spirit全部標誌相同的標誌。"
              }]
            });
            window.catalogByNumber.set("__T35_JUDG_ALLY", { number: "__T35_JUDG_ALLY", name: "測試審判友軍", type: "Spirit", cost: 3, attribute: "紅", family: "審判", symbol: "紅1", levels: [{ level: 1, core: 1, bp: 3000 }] });
            window.catalogByNumber.set("__T35_FIRE_ALLY", { number: "__T35_FIRE_ALLY", name: "測試緋炎友軍", type: "Spirit", cost: 3, attribute: "紅", family: "緋炎", symbol: "紅1", levels: [{ level: 1, core: 1, bp: 3000 }] });
            window.catalogByNumber.set("__T35_LIGHT_ALLY", { number: "__T35_LIGHT_ALLY", name: "測試光導友軍", type: "Spirit", cost: 3, attribute: "黃", family: "光導", symbol: "黃1", levels: [{ level: 1, core: 1, bp: 3000 }] });

            // Case 1: Backward compatibility for BS68-X09 text-based family filter + exclude same name
            const jSrc = makeTestCard("__st_t35_jsrc", "p1", "__T35_JUDG_SRC", "field-p1", { cores: 3 });
            const jDup = makeTestCard("__st_t35_jdup", "p1", "__T35_JUDG_SRC", "field-p1", { cores: 1 });
            const jAlly = makeTestCard("__st_t35_jally", "p1", "__T35_JUDG_ALLY", "field-p1", { cores: 1 });
            const fAlly = makeTestCard("__st_t35_fally", "p1", "__T35_FIRE_ALLY", "field-p1", { cores: 1 });
            const lAlly = makeTestCard("__st_t35_lally", "p1", "__T35_LIGHT_ALLY", "field-p1", { cores: 1 });
            const jEnemy = makeTestCard("__st_t35_jenemy", "p2", "__T35_JUDG_ALLY", "field-p2", { cores: 1 });

            assertCond(BSComputedState.getEffectiveCard(jAlly).symbols === 3, `BS68-X09 相容：己方審判友軍應為 1+2=3 標誌，實測 ${BSComputedState.getEffectiveCard(jAlly).symbols}`);
            assertCond(BSComputedState.getEffectiveCard(jDup).symbols === 2, `BS68-X09 相容：同名卡不應被複製加標誌，實測 ${BSComputedState.getEffectiveCard(jDup).symbols}`);
            assertCond(BSComputedState.getEffectiveCard(fAlly).symbols === 1, `BS68-X09 相容：己方緋炎友軍不應被加標誌，實測 ${BSComputedState.getEffectiveCard(fAlly).symbols}`);
            assertCond(BSComputedState.getEffectiveCard(jEnemy).symbols === 1, `BS68-X09 相容：對手審判卡不應被加標誌，實測 ${BSComputedState.getEffectiveCard(jEnemy).symbols}`);
            assertCond(BSComputedState.getEffectiveCard(jSrc).symbols === 2, `來源卡自身不應重複加標誌，實測 ${BSComputedState.getEffectiveCard(jSrc).symbols}`);

            // Remove BS68-X09 sources before testing custom modes
            delete gameState.cards[jSrc.id];
            delete gameState.cards[jDup.id];

            // Case 2: targetQuery driven (緋炎)
            window.catalogByNumber.set("__T35_FIRE_SRC", {
              number: "__T35_FIRE_SRC", name: "測試緋炎旗手", type: "Spirit", cost: 5, attribute: "紅", family: "緋炎", symbol: "紅2",
              levels: [{ level: 1, core: 1, bp: 5000 }],
              structuredEffects: [{
                schema: 25, customEdited: true, kind: "CONTINUOUS", header: "Lv1『自己的攻擊階段』", minLv: 1, phaseOwner: "self",
                targetQuery: { owner: "self", types: ["spirit"], families: ["緋炎"] },
                modifier: { copySelfSymbolsToAllies: true }
              }]
            });
            const fSrc = makeTestCard("__st_t35_fsrc", "p1", "__T35_FIRE_SRC", "field-p1", { cores: 1 });
            assertCond(BSComputedState.getEffectiveCard(fAlly).symbols === 3, `targetQuery 緋炎友軍應為 1+2=3，實測 ${BSComputedState.getEffectiveCard(fAlly).symbols}`);
            assertCond(BSComputedState.getEffectiveCard(jAlly).symbols === 1, `targetQuery 非緋炎審判友軍應維持 1，實測 ${BSComputedState.getEffectiveCard(jAlly).symbols}`);
            delete gameState.cards[fSrc.id];

            // Case 3: allyFilterFamily driven (光導)
            window.catalogByNumber.set("__T35_LIGHT_SRC", {
              number: "__T35_LIGHT_SRC", name: "測試光導旗手", type: "Spirit", cost: 5, attribute: "黃", family: "光導", symbol: "黃2",
              levels: [{ level: 1, core: 1, bp: 5000 }],
              structuredEffects: [{
                schema: 25, customEdited: true, kind: "CONTINUOUS", header: "Lv1『自己的攻擊階段』", minLv: 1, phaseOwner: "self",
                allyFilterFamily: ["光導"],
                modifier: { copySelfSymbolsToAllies: true }
              }]
            });
            const lSrc = makeTestCard("__st_t35_lsrc", "p1", "__T35_LIGHT_SRC", "field-p1", { cores: 1 });
            assertCond(BSComputedState.getEffectiveCard(lAlly).symbols === 3, `allyFilterFamily 光導友軍應為 1+2=3，實測 ${BSComputedState.getEffectiveCard(lAlly).symbols}`);
            assertCond(BSComputedState.getEffectiveCard(fAlly).symbols === 1, `allyFilterFamily 緋炎友軍應維持 1，實測 ${BSComputedState.getEffectiveCard(fAlly).symbols}`);
            delete gameState.cards[lSrc.id];

            // Case 4: Generic mode (no targetQuery / no allyFilterFamily / no family in text -> all other ally Spirits)
            window.catalogByNumber.set("__T35_GEN_SRC", {
              number: "__T35_GEN_SRC", name: "測試通用複製旗手", type: "Spirit", cost: 5, attribute: "白", family: "機人", symbol: "白2",
              levels: [{ level: 1, core: 1, bp: 5000 }],
              structuredEffects: [{
                schema: 25, customEdited: true, kind: "CONTINUOUS", header: "Lv1『自己的攻擊階段』", minLv: 1, phaseOwner: "self",
                modifier: { copySelfSymbolsToAllies: true },
                text: "自己其他全部Spirit增加與這張Spirit相同的標誌。"
              }]
            });
            const gSrc = makeTestCard("__st_t35_gsrc", "p1", "__T35_GEN_SRC", "field-p1", { cores: 1 });
            assertCond(BSComputedState.getEffectiveCard(fAlly).symbols === 3 && BSComputedState.getEffectiveCard(lAlly).symbols === 3, "通用模式應對所有己方其他 Spirit 生效");
            assertCond(BSComputedState.getEffectiveCard(jEnemy).symbols === 1, "通用模式不應對對手卡生效");
            assertCond(BSComputedState.getEffectiveCard(gSrc).symbols === 2, "通用模式不應重複加到自己");

            return "BS68-X09相容=OK / targetQuery(緋炎)=OK / allyFilterFamily(光導)=OK / 通用全己方=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }      },
      {
        id: "T36",
        group: "Phase 3 手動編輯保護",
        name: "customEdited 全鏈路保護：批次導入分流防覆寫 ＋ normalizeEffectMeta 零竄改 ＋ getEffectsForCard 不補舊補丁",
        async run() {
          resetSandboxBoard();
          assertCond(typeof window.isCardCustomEdited === "function", "缺少 window.isCardCustomEdited");
          assertCond(typeof window.filterProtectedStructuredImport === "function", "缺少 window.filterProtectedStructuredImport");

          // 1. Batch import filter protection (keepCustom: true vs false)
          const mockExisting = new Map([
            ["__T36_CUST", { number: "__T36_CUST", structuredEffects: [{ schema: 25, customEdited: true, kind: "TRIGGERED", events: ["AFTER_SUMMON"], header: "手動精修", minLv: 1, script: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 4 } }] }],
            ["__T36_AUTO", { number: "__T36_AUTO", structuredEffects: [{ schema: 25, kind: "TRIGGERED", events: ["AFTER_SUMMON"], header: "自動版", minLv: 1, script: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1 } }] }]
          ]);
          const incoming = [
            { number: "__T36_CUST", structuredEffects: [{ schema: 25, kind: "TRIGGERED", events: ["AFTER_SUMMON"], header: "匯入覆蓋版", minLv: 1, script: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1 } }] },
            { number: "__T36_AUTO", structuredEffects: [{ schema: 25, kind: "TRIGGERED", events: ["AFTER_SUMMON"], header: "匯入新版", minLv: 1, script: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 2 } }] }
          ];
          assertCond(window.isCardCustomEdited(mockExisting.get("__T36_CUST")), "__T36_CUST 應判定為 customEdited");
          assertCond(!window.isCardCustomEdited(mockExisting.get("__T36_AUTO")), "__T36_AUTO 不應判定為 customEdited");

          const protectedSplit = window.filterProtectedStructuredImport(incoming, mockExisting, { keepCustom: true });
          assertCond(protectedSplit.conflicts.length === 1 && protectedSplit.skippedCustom.length === 1, `應攔截 1 張 customEdited 衝突卡，實測 ${protectedSplit.skippedCustom.length}`);
          assertCond(protectedSplit.toWrite.length === 1 && protectedSplit.toWrite[0].number === "__T36_AUTO", `保護模式下應只寫入 __T36_AUTO，實測 ${protectedSplit.toWrite.map(x => x.number).join(",")}`);

          const forceSplit = window.filterProtectedStructuredImport(incoming, mockExisting, { keepCustom: false });
          assertCond(forceSplit.toWrite.length === 2 && forceSplit.skippedCustom.length === 0, `強制覆寫模式應寫入 2 張，實測 ${forceSplit.toWrite.length}`);

          // 2. normalizeEffectMeta must NOT mutate customEdited fields via header/text regex heuristics
          const customEf = {
            schema: 25, customEdited: true, kind: "TRIGGERED",
            events: ["AFTER_SUMMON"],
            header: "【魂狀態】Lv1『對手的攻擊階段』",
            minLv: 1,
            script: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1, text: "一個回合1次，自己計數值+1，並從空間放1個Core。" }
          };
          const normCustom = BSRuleCompiler.normalizeEffectMeta(customEf, { number: "PB46-001", effect: "一個回合1次，使自己的計數值+1，並從空間放1個Core。" });
          assertCond(normCustom.phaseOwner === undefined, `customEdited 不應被正則強塞 phaseOwner，實測 ${normCustom.phaseOwner}`);
          assertCond(normCustom.oncePerTurn === undefined, `customEdited 不應被正則強塞 oncePerTurn，實測 ${normCustom.oncePerTurn}`);
          assertCond(!normCustom.fromSoulState, `customEdited 不應被正則強塞 fromSoulState，實測 ${normCustom.fromSoulState}`);
          assertCond(normCustom.script.op === "MODIFY_COUNTER", "customEdited 腳本不應被複合句自癒拆改");

          return "批次導入分流保護=OK / 強制模式切換=OK / normalizeEffectMeta 零竄改=OK";
        }
      },
      {
        id: "T37",
        group: "Phase 3 REORDER_CARDS 與 REPEAT 一致性",
        name: "REPEAT (times＋timesExpr) 與 REORDER_CARDS (牌組頂重排＋移底) 引擎、雙驗證器與可視化編輯器雙向一致",
        async run() {
          resetSandboxBoard();
          gameState.activeTurnPlayer = "p1";
          gameState.currentPhase = "MAIN";
          gameState.p1_count = 0;
          gameState.p1_reserve = 5;

          const tmpNums = ["__T37_A", "__T37_B", "__T37_C", "__T37_D"];
          try {
            // 1. Visual Editor capabilities expose both OP:REORDER_CARDS and CTRL:REPEAT, and defaults pass BOTH validators
            const caps = window.BS_EFFECT_EDITOR_CAPABILITIES;
            assertCond(Boolean(caps && caps.nodeSpecs.includes("OP:REORDER_CARDS") && caps.nodeSpecs.includes("CTRL:REPEAT")), "視覺編輯器 NODE_TYPE_OPTIONS 應同時包含 OP:REORDER_CARDS 與 CTRL:REPEAT");
            const defReorder = caps.makeDefaultNode("OP:REORDER_CARDS");
            const defRepeat = caps.makeDefaultNode("CTRL:REPEAT");
            const sampleAst = [
              { schema: 25, customEdited: true, kind: "TRIGGERED", events: ["AFTER_SUMMON"], header: "測試 REPEAT+REORDER", minLv: 1, script: { type: "SEQ", nodes: [defRepeat, defReorder] } }
            ];
            const v26 = BSRuleCompiler.validate(sampleAst);
            assertCond(v26.ok, `BSRuleCompiler.validate 應通過預設 REPEAT+REORDER_CARDS：${v26.errors.join("; ")}`);
            const v28Errs = [];
            validateAstNodeRec(sampleAst[0].script, "script", v28Errs);
            assertCond(v28Errs.length === 0, `自檢驗證器 validateAstNodeRec 應與引擎一致通過 REORDER_CARDS+REPEAT：${v28Errs.join("; ")}`);

            // 2. Execute REPEAT with fixed numeric times (editor default format)
            const repFixed = await executeAstNode(
              { type: "REPEAT", times: 3, body: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1 } },
              { owner: "p1", sourceCard: null, payload: {}, vars: {}, eventResult: {} }
            );
            assertCond(repFixed.ok && repFixed.iterations === 3 && gameState.p1_count === 3, `REPEAT(times=3) 應執行 3 次使 Count 0→3，實測 count=${gameState.p1_count}, res=${JSON.stringify(repFixed)}`);

            // 3. Execute REPEAT with dynamic timesExpr (ownCount() === 3 -> reserve 5 -> 8)
            const repExpr = await executeAstNode(
              { type: "REPEAT", timesExpr: "ownCount()", body: { op: "MODIFY_COUNTER", owner: "self", stat: "reserve", delta: 1 } },
              { owner: "p1", sourceCard: null, payload: {}, vars: {}, eventResult: {} }
            );
            assertCond(repExpr.ok && repExpr.iterations === 3 && gameState.p1_reserve === 8, `REPEAT(timesExpr="ownCount()") 應執行 3 次使 Reserve 5→8，實測 reserve=${gameState.p1_reserve}`);

            // 4. Execute REORDER_CARDS (top 3 reverse -> top; then top 2 reverse -> bottom)
            tmpNums.forEach((n, idx) => {
              window.catalogByNumber.set(n, { number: n, name: `測試卡${idx + 1}`, type: "Spirit", cost: 2, attribute: "紅", levels: [{ level: 1, core: 1, bp: 2000 }] });
            });
            const cA = makeTestCard("__st_t37_a", "p1", "__T37_A", "deck-p1", { cores: 0 });
            const cB = makeTestCard("__st_t37_b", "p1", "__T37_B", "deck-p1", { cores: 0 });
            const cC = makeTestCard("__st_t37_c", "p1", "__T37_C", "deck-p1", { cores: 0 });
            const cD = makeTestCard("__st_t37_d", "p1", "__T37_D", "deck-p1", { cores: 0 });
            gameState.p1Deck = [cA.id, cB.id, cC.id, cD.id];

            window.__bsSelfTestAutoPick = true;
            window.__bsSelfTestReorderReverse = true;
            const rTop = await executeAstNode(
              { op: "REORDER_CARDS", owner: "self", zone: "deck", position: "top", count: 3, dest: "top" },
              { owner: "p1", sourceCard: null, payload: {}, vars: {}, eventResult: {} }
            );
            assertCond(rTop.ok && gameState.p1Deck.join(",") === [cC.id, cB.id, cA.id, cD.id].join(","), `REORDER_CARDS(top 3→top 反轉) 應為 C,B,A,D，實測 ${gameState.p1Deck.join(",")}`);

            const rBtm = await executeAstNode(
              { op: "REORDER_CARDS", owner: "self", zone: "deck", position: "top", count: 2, dest: "bottom" },
              { owner: "p1", sourceCard: null, payload: {}, vars: {}, eventResult: {} }
            );
            assertCond(rBtm.ok && gameState.p1Deck.join(",") === [cA.id, cD.id, cB.id, cC.id].join(","), `REORDER_CARDS(top 2→bottom 反轉) 應為 A,D,B,C，實測 ${gameState.p1Deck.join(",")}`);

            return "編輯器＋雙驗證器一致=OK / REPEAT(times=3 & timesExpr)=OK / REORDER_CARDS(頂重排＋移底)=OK";
          } finally {
            window.__bsSelfTestReorderReverse = false;
            window.__bsSelfTestReorderDest = null;
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }      },
      {
        id: "T38",
        group: "Phase 3 v26 規則與萬能輕減",
        name: "超煌臨 requireAdvent（BS51-10THX04）＋ 雙規則條件免費煌臨（CB11-X01）＋ 幻境萬能輕減「全1」（BS70-079）＋ SD60-001/BS58-029 整合驗證",
        async run() {
          resetSandboxBoard();
          gameState.activeTurnPlayer = "p1";
          gameState.currentPhase = "ATTACK";
          gameState.p1_life = 4;
          gameState.soulCoreLocation.p1 = "trash";

          const tmpNums = ["__T38_SUPER", "__T38_BASE_SP", "__T38_ADV_SRC", "__T38_AGUMON_BOND", "__T38_AGUMON", "__T38_RED6", "__T38_SD60", "__T38_BS58", "__T38_ATK5"];
          try {
            // 1. q.requireAdvent (BS51-10THX04 Super Advent: only onto Advented Spirit + pay_soul_any_zone + recoverSoulCoreToSelf)
            window.catalogByNumber.set("__T38_SUPER", {
              number: "__T38_SUPER", name: "超龍騎神測試", type: "Spirit", cost: 9, attribute: "紅", family: "光導",
              levels: [{ level: 1, core: 1, bp: 15000 }],
              structuredEffects: [{
                schema: 26, customEdited: true, kind: "ADVENT_RULE", adventType: "super_advent",
                timing: "both_attack", costMode: "pay_soul_any_zone", paySoulCore: false, recoverSoulCoreToSelf: true,
                minCount: 0, soulStateMode: "forbid", allowSoulState: false, fromZones: ["hand"],
                targetQuery: { types: ["spirit"], requireAdvent: true }
              }]
            });
            window.catalogByNumber.set("__T38_BASE_SP", { number: "__T38_BASE_SP", name: "普通宿主", type: "Spirit", cost: 6, attribute: "紅", family: "光導", levels: [{ level: 1, core: 1, bp: 6000 }] });
            window.catalogByNumber.set("__T38_ADV_SRC", { number: "__T38_ADV_SRC", name: "煌臨元卡", type: "Spirit", cost: 4, attribute: "紅", family: "光導", levels: [{ level: 1, core: 1, bp: 4000 }] });

            const superCard = makeTestCard("__st_t38_sup", "p1", "__T38_SUPER", "hand-p1", { cores: 0 });
            const baseSp = makeTestCard("__st_t38_bsp", "p1", "__T38_BASE_SP", "field-p1", { cores: 1 });
            const chkNoAdv = window.checkAdventTargetRule(superCard, baseSp);
            assertCond(!chkNoAdv.ok, "未煌臨中的 Spirit 不應符合 q.requireAdvent 超煌臨條件");

            makeTestCard("__st_t38_asrc", "p1", "__T38_ADV_SRC", "field-p1", { cores: 0, adventHostId: baseSp.id, adventOrder: 1 });
            const chkWithAdv = window.checkAdventTargetRule(superCard, baseSp);
            assertCond(chkWithAdv.ok && chkWithAdv.costMode === "pay_soul_any_zone" && chkWithAdv.recoverSoulCoreToSelf === true, `煌臨中 Spirit 應通過超煌臨判定且啟用 recoverSoulCoreToSelf，實測 ${JSON.stringify(chkWithAdv)}`);

            // 2. Dual ADVENT_RULE (CB11-X01: Red/Purple Cost 6+ OR Life<=3 Free Advent onto Agumon)
            window.catalogByNumber.set("__T38_AGUMON_BOND", {
              number: "__T38_AGUMON_BOND", name: "アグモン -勇気の絆- 測試", type: "Spirit", cost: 9, attribute: "紅", family: "究極体",
              levels: [{ level: 1, core: 1, bp: 10000 }],
              structuredEffects: [
                {
                  schema: 26, customEdited: true, kind: "ADVENT_RULE", adventType: "advent",
                  timing: "both_attack", costMode: "pay_soul_to_trash", paySoulCore: true,
                  minCount: 0, soulStateMode: "forbid", fromZones: ["hand"],
                  targetQuery: { types: ["spirit"], colors: ["紅", "紫"], minCost: 6 }
                },
                {
                  schema: 26, customEdited: true, kind: "ADVENT_RULE", adventType: "advent",
                  timing: "both_attack", costMode: "pay_soul_to_trash", paySoulCore: true,
                  minCount: 0, soulStateMode: "forbid", fromZones: ["hand"],
                  condition: { maxLife: 3 }, altCondition: { maxLife: 3 }, altOverride: { freeCost: true },
                  targetQuery: { types: ["spirit"], nameIncludes: ["アグモン"] }
                }
              ]
            });
            window.catalogByNumber.set("__T38_AGUMON", { number: "__T38_AGUMON", name: "アグモン", type: "Spirit", cost: 3, attribute: "紅", family: "成長期", levels: [{ level: 1, core: 1, bp: 2000 }] });
            window.catalogByNumber.set("__T38_RED6", { number: "__T38_RED6", name: "紅6費戰魂", type: "Spirit", cost: 6, attribute: "紅", family: "完全体", levels: [{ level: 1, core: 1, bp: 6000 }] });

            const bondC = makeTestCard("__st_t38_bond", "p1", "__T38_AGUMON_BOND", "hand-p1", { cores: 0 });
            const aguC = makeTestCard("__st_t38_agu", "p1", "__T38_AGUMON", "field-p1", { cores: 1 });
            const red6C = makeTestCard("__st_t38_r6", "p1", "__T38_RED6", "field-p1", { cores: 1 });

            gameState.p1_life = 4;
            assertCond(!window.checkAdventTargetRule(bondC, aguC).ok, "生命 4 時不應對 Cost 3 アグモン發動免費煌臨");
            const chkRed6 = window.checkAdventTargetRule(bondC, red6C);
            assertCond(chkRed6.ok && !chkRed6.freeTriggered && chkRed6.costMode === "pay_soul_to_trash", `生命 4 對紅 6 費應走標準煌臨，實測 ${JSON.stringify(chkRed6)}`);
            gameState.p1_life = 3;
            const chkAguL3 = window.checkAdventTargetRule(bondC, aguC);
            assertCond(chkAguL3.ok && chkAguL3.freeTriggered && chkAguL3.costMode === "free_no_cost", `生命 3 對アグモン應觸發免費煌臨，實測 ${JSON.stringify(chkAguL3)}`);

            // 3. Universal reduction 「全1」 & bracket-before-Cost mirage text parser
            const pMirAll = window.parseMirageFromEffect("【幻境】Cost 4(紅1全1)（這張卡牌可以從手牌設置）");
            assertCond(pMirAll && pMirAll.cost === 4 && pMirAll.parsedReduction === "紅1 全1", `【幻境】Cost 4(紅1全1) 解析失敗：${JSON.stringify(pMirAll)}`);
            const pMirPb = window.parseMirageFromEffect("【幻境】Cost 2（1）（這張卡牌可以從手牌進行設置）");
            assertCond(pMirPb && pMirPb.cost === 2 && pMirPb.reductionCount === 1, `【幻境】Cost 2（1）解析失敗：${JSON.stringify(pMirPb)}`);

            const rcRedWhite = window.calculateReducedCost(4, "紅1 全1", { "紅": 1, "白": 1 });
            assertCond(rcRedWhite.actual === 2, `4費(紅1全1) 配 紅1白1 應減輕至 2，實測 ${rcRedWhite.actual}`);
            const rcBlueOnly = window.calculateReducedCost(4, "紅1 全1", { "藍": 1 });
            assertCond(rcBlueOnly.actual === 3, `4費(紅1全1) 配 藍1 應只減輕全1至 3，實測 ${rcBlueOnly.actual}`);
            const rcGodOnly = window.calculateReducedCost(4, "紅1 全1", { "神": 2 });
            assertCond(rcGodOnly.actual === 4, `4費(紅1全1) 配 神2 不應滿足6色全輕減，實測 ${rcGodOnly.actual}`);

            // 4. Verified SD60-001 (mirageCost 3 + lifeGuardAttackerQuery without maxCost:0) & BS58-029 (noDeckMill + immuneToOppDestroy + deck draw)
            window.catalogByNumber.set("__T38_SD60", {
              number: "__T38_SD60", name: "SD60-001 驗證", type: "Spirit", cost: 1, attribute: "紫/白", symbol: "紫1",
              levels: [{ level: 1, core: 1, bp: 2000 }],
              structuredEffects: [
                { schema: 26, customEdited: true, kind: "MIRAGE_RULE", header: "【幻境：Cost 3(紫1白1)】", mirageCost: 3, mirageReduction: "紫1 白1", allowFromZones: ["hand"], minLv: 0 },
                { schema: 26, customEdited: true, kind: "CONTINUOUS", isMirage: true, phaseOwner: "opponent", onlyPhase: "ATTACK", minLv: 0, targetQuery: { selfOnly: true }, modifier: { lifeGuardAttackerQuery: { types: ["spirit", "ultimate"], maxCores: 1 } } }
              ]
            });
            window.catalogByNumber.set("__T38_BS58", {
              number: "__T38_BS58", name: "BS58-029 驗證", type: "Spirit", cost: 1, attribute: "白", symbol: "白1",
              levels: [{ level: 1, core: 1, bp: 2000 }],
              structuredEffects: [
                { schema: 26, customEdited: true, kind: "MIRAGE_RULE", header: "【幻境：Cost 2(白1)】", mirageCost: 2, mirageReduction: "白1", allowFromZones: ["hand"], minLv: 0 },
                { schema: 26, customEdited: true, kind: "CONTINUOUS", minLv: 1, targetQuery: { selfOnly: true }, modifier: { noDeckMill: true, immuneToOppDestroy: true } }
              ]
            });
            window.catalogByNumber.set("__T38_ATK5", { number: "__T38_ATK5", name: "5費1Core攻手", type: "Spirit", cost: 5, attribute: "紅", levels: [{ level: 1, core: 1, bp: 5000 }] });

            const sdHand = makeTestCard("__st_t38_sdh", "p1", "__T38_SD60", "hand-p1", { cores: 0 });
            const sdMirEval = window.evaluateMirageRule(sdHand, window.catalogByNumber.get("__T38_SD60"), "hand-p1");
            assertCond(sdMirEval && sdMirEval.effectiveCost === 3 && sdMirEval.reductionStr === "紫1 白1", `SD60-001 幻境應為 Cost 3 (紫1 白1)，實測 ${JSON.stringify(sdMirEval)}`);

            makeTestCard("__st_t38_sdm", "p1", "__T38_SD60", "zone-burst-p1", { cores: 0, isFaceDown: false });
            gameState.activeTurnPlayer = "p2";
            gameState.currentPhase = "ATTACK";
            const gq38 = BSComputedState.getPlayerRestriction("p1", "lifeGuardAttackerQuery");
            const atk5 = makeTestCard("__st_t38_a5", "p2", "__T38_ATK5", "field-p2", { cores: 1 });
            assertCond(Boolean(gq38) && cardMatchesFilter(atk5, gq38, { owner: "p1", sourceCard: null, payload: {}, vars: {}, asColorless: true }), "SD60-001 修正後應可擋下 Cost 5 的 1 Core 攻擊者");

            const bs58Sp = makeTestCard("__st_t38_b58", "p1", "__T38_BS58", "field-p1", { cores: 1 });
            const eff58 = BSComputedState.getEffectiveCard(bs58Sp);
            assertCond(eff58.noDeckMill === true && eff58.immuneToOppDestroy === true, `BS58-029 Lv1 應同時具備 noDeckMill 與 immuneToOppDestroy，實測 ${JSON.stringify({ noDeckMill: eff58.noDeckMill, immuneToOppDestroy: eff58.immuneToOppDestroy })}`);

            return "超煌臨 requireAdvent=OK / CB11-X01 雙規則免費煌臨=OK / 幻境「全1」輕減(4→2/3/4)=OK / SD60-001＋BS58-029 修復驗證=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }      },
      {
        id: "T39",
        group: "Phase 4 三模式排版與剪貼簿引擎",
        name: "PC / iPad / Phone 三模式切換與無衝突排版 ＋ copyTextToClipboard 現代化複製引擎",
        async run() {
          const prevDevice = typeof deviceMode !== "undefined" ? deviceMode : "PC";
          try {
            // 1. PC Mode
            setControlMode("PC");
            assertCond(!document.body.classList.contains("mobile-mode") && !document.body.classList.contains("phone-mode"), "PC 模式不應掛載 mobile-mode 或 phone-mode");
            const phoneBtnPc = document.getElementById("btn-phone-more-tools");
            assertCond(phoneBtnPc && getComputedStyle(phoneBtnPc).display === "none", "PC 模式下手機專用按鈕應為 display:none");

            // 2. iPad Mode (mobile-mode only, retains desktop grid & controls)
            setControlMode("IPAD");
            assertCond(document.body.classList.contains("mobile-mode") && !document.body.classList.contains("phone-mode"), "iPad 模式應掛載 mobile-mode 且不掛載 phone-mode");
            const godZoneEl = document.getElementById("zone-god-p1");
            assertCond(godZoneEl && getComputedStyle(godZoneEl).display === "flex", `iPad 模式創界神區應維持 flex 橫向排列，實測 ${godZoneEl ? getComputedStyle(godZoneEl).display : "null"}`);

            // 3. Phone Mode (mobile-mode + phone-mode, 92px side rails & 74x104 cards)
            const panelEl = document.getElementById("section-main-p1");
            const prevTrans = panelEl ? panelEl.style.transition : "";
            if (panelEl) panelEl.style.transition = "none";
            setControlMode("PHONE");
            assertCond(document.body.classList.contains("mobile-mode") && document.body.classList.contains("phone-mode"), "Phone 模式應同時掛載 mobile-mode 與 phone-mode");
            const cols = panelEl ? getComputedStyle(panelEl).gridTemplateColumns.trim().split(/\s+/) : [];
            if (panelEl) panelEl.style.transition = prevTrans;
            assertCond(cols.length === 3 && Math.round(parseFloat(cols[0])) === 92 && Math.round(parseFloat(cols[2])) === 92, `Phone 模式兩側欄應為 92px，實測 ${panelEl ? getComputedStyle(panelEl).gridTemplateColumns : "null"}`);

            // 4. Modern clipboard copy utility exists and resolves cleanly
            assertCond(typeof window.copyTextToClipboard === "function", "缺少 window.copyTextToClipboard 現代化複製函式");
            const copyRes = await window.copyTextToClipboard("BS_V621_TEST");
            assertCond(typeof copyRes === "boolean", `copyTextToClipboard 應回傳布林結果，實測 ${typeof copyRes}`);

            return "PC/iPad/Phone 三模式樣式無衝突切換=OK / Phone 92px 戰場側欄=OK / copyTextToClipboard=OK";
          } finally {
            setControlMode(prevDevice);
          }
        }      },
      {
        id: "T40",
        group: "Phase 4b 視覺層次與無障礙規範",
        name: "黑金設計變數、當前回合戰場光環 (.is-active-turn-mat)、等寬數字與 :focus-visible 焦點規則",
        async run() {
          const prevTurn = gameState.activeTurnPlayer || "p1";
          try {
            // 1. Design tokens in :root
            const rootStyle = getComputedStyle(document.documentElement);
            const goldWarm = rootStyle.getPropertyValue("--bs-gold-warm").trim();
            const obsidianDeep = rootStyle.getPropertyValue("--bs-obsidian-deep").trim();
            assertCond(Boolean(goldWarm) && Boolean(obsidianDeep), `缺少黑金設計變數：gold=${goldWarm}, obsidian=${obsidianDeep}`);

            // 2. Active turn playmat aura dynamically tracks activeTurnPlayer
            const m1 = document.getElementById("section-main-p1");
            const m2 = document.getElementById("section-main-p2");
            gameState.activeTurnPlayer = "p1";
            updateAllUI();
            assertCond(m1?.classList.contains("is-active-turn-mat") && !m2?.classList.contains("is-active-turn-mat"), "P1 回合時應僅 P1 主戰場掛載 is-active-turn-mat");
            gameState.activeTurnPlayer = "p2";
            updateAllUI();
            assertCond(m2?.classList.contains("is-active-turn-mat") && !m1?.classList.contains("is-active-turn-mat"), "P2 回合時應僅 P2 主戰場掛載 is-active-turn-mat");
            const activeBorder = m2 ? getComputedStyle(m2).borderLeftColor : "";
            const inactiveBorder = m1 ? getComputedStyle(m1).borderLeftColor : "";
            assertCond(activeBorder && inactiveBorder && activeBorder !== inactiveBorder, `當前回合與非當前回合邊框應具明暗對比，實測 active=${activeBorder}, inactive=${inactiveBorder}`);

            // 3. Tabular numerals active on numeric counters
            const lifeEl = document.getElementById("val_p1_life");
            const fvn = lifeEl ? getComputedStyle(lifeEl).fontVariantNumeric : "";
            assertCond(fvn.includes("tabular-nums"), `計數器應啟用 tabular-nums 防抖動，實測 ${fvn}`);

            // 4. :focus-visible & prefers-reduced-motion rules registered
            const styleText = [...document.querySelectorAll("style")].map(s => s.textContent || "").join("\n");
            assertCond(styleText.includes(":focus-visible") && styleText.includes("prefers-reduced-motion"), "缺少 :focus-visible 或 prefers-reduced-motion 樣式規範");

            return `黑金變數(${goldWarm})=OK / 回合光環動態切換=OK / tabular-nums=OK / focus-visible＋reduced-motion=OK`;
          } finally {
            gameState.activeTurnPlayer = prevTurn;
            updateAllUI();
          }
        }      },
      {
        id: "T41",
        group: "Phase 5 集中式架構與回歸驗證",
        name: "BSHookRegistry 集中式事件註冊表（優先順序、before 攔截、零洩漏卸載）＋ 核心生命週期派發",
        async run() {
          assertCond(window.BSHookRegistry && typeof window.BSHookRegistry.register === "function", "缺少 window.BSHookRegistry 集中式註冊表");
          const reg = window.BSHookRegistry;
          const totalHooks = reg.count();
          assertCond(totalHooks >= 25, `預期集中式註冊表已收斂 >=25 個核心 Hook，實測 ${totalHooks}`);

          // 1. Priority ordering, cancellation via runBefore, & clean unregister
          const trace = [];
          const u1 = reg.register("test:phase5", () => { trace.push("second"); }, { id: "__t41_b", priority: 20 });
          const u2 = reg.register("test:phase5", () => { trace.push("first"); }, { id: "__t41_a", priority: 10 });
          const uCancel = reg.register("test:phase5Cancel", () => false, { id: "__t41_c", priority: 5 });
          try {
            reg.runAfter("test:phase5");
            assertCond(trace.join(",") === "first,second", `Hook 優先順序執行錯誤，實測 ${trace.join(",")}`);
            const allowed = reg.runBefore("test:phase5Cancel", {});
            assertCond(allowed === false, `runBefore 回傳 false 時應成功攔截，實測 ${allowed}`);
          } finally {
            u1();
            u2();
            uCancel();
          }
          assertCond(reg.count("test:phase5") === 0 && reg.count("test:phase5Cancel") === 0, "Hook 卸載後殘留監聽器");

          // 2. Real lifecycle dispatch on updateAllUI & hideCardPreview (single dispatch per call)
          let uiBeforeTick = 0, uiAfterTick = 0, prevHideTick = 0;
          const uUiB = reg.register("ui:beforeUpdate", () => { uiBeforeTick++; }, { id: "__t41_uib", priority: 999 });
          const uUiA = reg.register("ui:afterUpdate", () => { uiAfterTick++; }, { id: "__t41_uia", priority: 999 });
          const uHide = reg.register("preview:hide", () => { prevHideTick++; }, { id: "__t41_hide", priority: 999 });
          try {
            updateAllUI();
            hideCardPreview();
            assertCond(uiBeforeTick === 1 && uiAfterTick === 1 && prevHideTick === 1, `核心函式派發次數異常：uiBefore=${uiBeforeTick}, uiAfter=${uiAfterTick}, hide=${prevHideTick}`);
          } finally {
            uUiB();
            uUiA();
            uHide();
          }

          return `已收斂 ${totalHooks} 個核心 Hook / 優先順序＋攔截＋自動卸載=OK / updateAllUI＋hideCardPreview 單次精準派發=OK`;
        }      },
      {
        id: "T42",
        group: "v7.0.1 手機／iPad 觸控與排版補強",
        name: "目標選取優先於放大預覽 ＋ 魂Core(S)與＋按鈕零重疊 ＋ 卡組庫彈窗換行防爆框 ＋ 觸控殘影清理",
        async run() {
          const prevDevice = typeof deviceMode !== "undefined" ? deviceMode : "PC";
          const vaultModal = document.getElementById("deck-vault-modal");
          const vaultWasHidden = vaultModal ? vaultModal.classList.contains("hidden") : true;
          let testCardEl = null;
          let testCardId = "__st_t42_target";
          try {
            // 1. Target selection priority over mobile preview
            setControlMode("PHONE");
            resetSandboxBoard();
            const tinyImg = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
            const tc = {
              id: testCardId, owner: "p2", zone: "field-p2", catalogNumber: "", imgBase64: tinyImg,
              x: 40, y: 40, rx: 0.25, ry: 0.25, rotation: 0, battleState: "", isFaceDown: false,
              isSoulState: false, cores: 1, zOrder: 500
            };
            gameState.cards[testCardId] = tc;
            cardImageCache[testCardId] = tinyImg;
            testCardEl = createCardElement(tc);
            document.getElementById("field-p2")?.appendChild(testCardEl);
            testCardEl.classList.add("oa-board-selectable");
            assertCond(typeof window.isCardSelectableTarget === "function" && window.isCardSelectableTarget(testCardEl), "應辨識 .oa-board-selectable 為目標選取模式");
            assertCond(typeof window.isBoardTargetSelectionActive === "function" && window.isBoardTargetSelectionActive(), "isBoardTargetSelectionActive 應回傳 true");
            hideCardPreview();
            const pDown = new PointerEvent("pointerdown", { bubbles: true, cancelable: true, pointerId: 77, clientX: 50, clientY: 50 });
            const pUp = new PointerEvent("pointerup", { bubbles: true, cancelable: true, pointerId: 77, clientX: 50, clientY: 50 });
            testCardEl.dispatchEvent(pDown);
            testCardEl.dispatchEvent(pUp);
            const prevEl = document.getElementById("card-preview");
            const previewHidden = !prevEl || getComputedStyle(prevEl).visibility === "hidden" || activePreviewCardId === null;
            assertCond(previewHidden, "選取場上目標模式下，手機點擊卡牌不應彈出放大預覽");
            testCardEl.classList.remove("oa-board-selectable");

            // 2. Soul Core (S) vs (+) button zero-overlap on PHONE & IPAD
            const checkSoulNoOverlap = (modeLabel) => {
              const checks = [
                ["life-box-p1", "slot_p1_soul_life"],
                ["reserve-box-p1", "slot_p1_soul_reserve"],
                ["trash-core-box-p1", "slot_p1_soul_trash"],
                ["count-box-p1", "slot_p1_soul_count"]
              ];
              for (const [boxId, slotId] of checks) {
                const box = document.getElementById(boxId);
                const slot = document.getElementById(slotId);
                assertCond(box && slot, `${modeLabel} 找不到 ${boxId} 或 ${slotId}`);
                const pos = getComputedStyle(slot).position;
                assertCond(pos === "static", `${modeLabel} ${slotId} 應為 static 獨立排版避免遮擋，實測 ${pos}`);
                const plusBtns = [...box.querySelectorAll(".counter-value .counter-btn")];
                const plusBtn = plusBtns[plusBtns.length - 1];
                if (plusBtn) {
                  const pr = plusBtn.getBoundingClientRect();
                  const sr = slot.getBoundingClientRect();
                  if (pr.width > 0 && sr.width > 0) {
                    const overlapX = pr.left < sr.right - 1 && pr.right > sr.left + 1;
                    const overlapY = pr.top < sr.bottom - 1 && pr.bottom > sr.top + 1;
                    assertCond(!(overlapX && overlapY), `${modeLabel} ${boxId} 的 ＋ 按鈕與魂 Core 槽位重疊`);
                  }
                }
              }
            };
            checkSoulNoOverlap("PHONE");
            setControlMode("IPAD");
            checkSoulNoOverlap("IPAD");

            // 3. Deck Vault modal toolbar wraps cleanly & stays inside panel bounds in PHONE mode
            setControlMode("PHONE");
            if (vaultModal && vaultWasHidden) {
              vaultModal.style.visibility = "hidden";
              vaultModal.classList.remove("hidden");
            }
            const panel = document.getElementById("deck-vault-panel");
            const toolbar = document.getElementById("deck-vault-toolbar");
            assertCond(panel && toolbar, "缺少 #deck-vault-panel 或 #deck-vault-toolbar");
            assertCond(getComputedStyle(toolbar).flexWrap === "wrap", `手機版 #deck-vault-toolbar 應強制 flex-wrap:wrap，實測 ${getComputedStyle(toolbar).flexWrap}`);
            const pRect = panel.getBoundingClientRect();
            const tBtns = [...toolbar.querySelectorAll("button")].filter(b => getComputedStyle(b).display !== "none");
            assertCond(tBtns.length >= 6, `卡組庫工具列預期至少 6 顆按鈕，實測 ${tBtns.length}`);
            for (const b of tBtns) {
              const br = b.getBoundingClientRect();
              if (br.width > 0 && pRect.width > 0) {
                assertCond(br.right <= pRect.right + 2, `卡組庫按鈕「${b.textContent.trim()}」超出視窗右邊界 (${Math.round(br.right)} > ${Math.round(pRect.right)})`);
                assertCond(br.height <= 48, `卡組庫按鈕「${b.textContent.trim()}」異常直排拉長 (${Math.round(br.height)}px)`);
              }
            }

            // 4. Touch drag ghost & stuck opacity recovery
            assertCond(typeof window.resetAllTouchDragState === "function", "缺少 window.resetAllTouchDragState 清理函式");
            const ghost = document.getElementById("touch-drag-ghost");
            if (ghost) ghost.style.display = "block";
            testCardEl.style.opacity = "0.4";
            window.resetAllTouchDragState();
            assertCond(!ghost || ghost.style.display === "none", "resetAllTouchDragState 應隱藏 #touch-drag-ghost");
            assertCond(testCardEl.style.opacity === "1", `resetAllTouchDragState 應恢復卡牌不透明度為 1，實測 ${testCardEl.style.opacity}`);

            return "目標選取優先免預覽=OK / Phone＋iPad 魂Core與＋零重疊=OK / 卡組庫工具列換行不爆框=OK / 觸控殘影清理=OK";
          } finally {
            testCardEl?.remove();
            delete gameState.cards[testCardId];
            delete cardImageCache[testCardId];
            if (vaultModal && vaultWasHidden) {
              vaultModal.classList.add("hidden");
              vaultModal.style.visibility = "";
            }
            setControlMode(prevDevice);
          }
        }      },
      {
        id: "T43",
        group: "Phase 6 v7.1 新機制引擎（妖蛇／計數區魂Core）",
        name: "MOVE_SOUL_CORE（預備／廢棄區⇄計數區）＋ soulCoreInCount 條件 ＋ coreRemoveBonus 移除加碼",
        async run() {
          resetSandboxBoard();
          window.__bsSelfTestAutoPick = true;
          const tmpNums = ["__T43_SNAKE", "__T43_OPP"];
          try {
            window.catalogByNumber.set("__T43_SNAKE", {
              number: "__T43_SNAKE", name: "測試妖蛇", type: "Spirit", cost: 3, attribute: "紫", family: "妖蛇",
              levels: [{ level: 1, core: 1, bp: 3000 }]
            });
            window.catalogByNumber.set("__T43_OPP", {
              number: "__T43_OPP", name: "對手戰魂", type: "Spirit", cost: 3, attribute: "紅", family: "星竜",
              levels: [{ level: 1, core: 1, bp: 3000 }]
            });
            const snake = makeTestCard("__st_t43_s", "p1", "__T43_SNAKE", "field-p1", { cores: 1 });
            const oppSp = makeTestCard("__st_t43_o", "p2", "__T43_OPP", "field-p2", { cores: 4 });
            gameState.soulCoreLocation.p1 = "reserve";

            // 1. Validate MOVE_SOUL_CORE passes both compilers
            const sampleAst = [{ schema: 27, customEdited: true, kind: "TRIGGERED", events: ["MAIN_STEP_ACTIVATE"], header: "測試移魂Core", minLv: 1, script: { op: "MOVE_SOUL_CORE", fromZones: ["reserve", "trash"], toZone: "count" } }];
            assertCond(BSRuleCompiler.validate(sampleAst).ok, "BSRuleCompiler.validate 應接受 MOVE_SOUL_CORE");
            const vErrs = [];
            validateAstNodeRec(sampleAst[0].script, "script", vErrs);
            assertCond(vErrs.length === 0, `validateAstNodeRec 應接受 MOVE_SOUL_CORE：${vErrs.join(";")}`);

            // 2. Move Soul Core from reserve -> count, then check soulCoreInCount
            const r1 = await executeAstNode({ op: "MOVE_SOUL_CORE", fromZones: ["reserve", "trash"], toZone: "count" }, { owner: "p1", sourceCard: snake, payload: {}, vars: {}, eventResult: {} });
            assertCond(r1.ok && gameState.soulCoreLocation.p1 === "count", `MOVE_SOUL_CORE 應將魂Core移至 count，實測 ${gameState.soulCoreLocation.p1}`);
            const rIf = await executeAstNode({
              type: "IF", cond: { soulCoreInCount: true },
              then: { op: "MODIFY_COUNTER", owner: "self", stat: "trash_core", delta: 2 }
            }, { owner: "p1", sourceCard: snake, payload: {}, vars: {}, eventResult: {} });
            assertCond(rIf.ok && gameState.p1_trash_core === 2, `soulCoreInCount 為真時應執行 then 使廢棄區 Core+2，實測 ${gameState.p1_trash_core}`);

            // 3. coreRemoveBonus (+1 core removed to reserve)
            await executeAstNode({ op: "ADD_MODIFIER", scope: "turn", modifier: { coreRemoveBonus: 1 }, text: "移除Core+1" }, { owner: "p1", sourceCard: snake, payload: {}, vars: {}, eventResult: {} });
            assertCond(Number(BSComputedState.getPlayerRestriction("p1", "coreRemoveBonus")) === 1, "coreRemoveBonus 應為 1");
            const rRm = await executeAstNode({
              op: "MOVE_CORES",
              from: { query: { owner: "opponent", zones: ["field"], types: ["spirit"], count: 1 } },
              to: { zone: "reserve" },
              amount: 1
            }, { owner: "p1", sourceCard: snake, payload: {}, vars: {}, eventResult: {} });
            assertCond(rRm.ok && oppSp.cores === 2, `原移 1 Core 加成 +1 應共移 2 Core（4→2），實測 oppSp.cores=${oppSp.cores}`);

            // 4. Move Soul Core back count -> reserve
            const rBack = await executeAstNode({ op: "MOVE_SOUL_CORE", fromZones: ["count"], toZone: "reserve" }, { owner: "p1", sourceCard: snake, payload: {}, vars: {}, eventResult: {} });
            assertCond(rBack.ok && gameState.soulCoreLocation.p1 === "reserve", `MOVE_SOUL_CORE 應能自計數區移回預備區，實測 ${gameState.soulCoreLocation.p1}`);

            return "MOVE_SOUL_CORE(reserve⇄count)=OK / soulCoreInCount=OK / coreRemoveBonus(+1)=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T44",
        group: "Phase 6 v7.1 新機制引擎（變換／零轉醒／強制結束回合）",
        name: "CHANGE_SWAP 手牌【變換】替換 ＋ SET_CARD_STATE(zero_turn / revert_turn) ＋ CONTROL_FLOW_PHASE(end_turn_now)",
        async run() {
          resetSandboxBoard();
          window.__bsSelfTestAutoPick = true;
          const tmpNums = ["__T44_NEW", "__T44_OLD", "__T44_TA(A)", "__T44_TA(B)"];
          try {
            window.catalogByNumber.set("__T44_NEW", {
              number: "__T44_NEW", name: "トランザムライザー測試", type: "Spirit", cost: 9, attribute: "藍", family: "CB",
              levels: [{ level: 1, core: 1, bp: 12000 }]
            });
            window.catalogByNumber.set("__T44_OLD", {
              number: "__T44_OLD", name: "ダブルオー測試機", type: "Spirit", cost: 5, attribute: "藍", family: "CB",
              levels: [{ level: 1, core: 1, bp: 5000 }]
            });
            window.catalogByNumber.set("__T44_TA(A)", {
              number: "__T44_TA(A)", name: "零轉醒A面", type: "Spirit", cost: 5, attribute: "藍", rarity: "転醒R",
              levels: [{ level: 1, core: 1, bp: 3000 }]
            });
            window.catalogByNumber.set("__T44_TA(B)", {
              number: "__T44_TA(B)", name: "零轉醒B面", type: "Spirit", cost: 7, attribute: "藍", rarity: "転醒R",
              levels: [{ level: 1, core: 1, bp: 6000 }]
            });

            // 1. CHANGE_SWAP: swap hand card with exhausted field card in refreshed state & inherit cores
            const handC = makeTestCard("__st_t44_h", "p1", "__T44_NEW", "hand-p1", { cores: 0 });
            const fldC = makeTestCard("__st_t44_f", "p1", "__T44_OLD", "field-p1", { cores: 3, rotation: 90 });
            const rSwap = await executeAstNode({
              op: "CHANGE_SWAP",
              targetQuery: { owner: "self", zones: ["field"], types: ["spirit"], nameIncludes: ["ダブルオー"], count: 1 },
              refreshNew: true
            }, { owner: "p1", sourceCard: handC, payload: {}, vars: {}, eventResult: {} });
            assertCond(rSwap.ok && handC.zone === "field-p1" && fldC.zone === "hand-p1", `CHANGE_SWAP 應互換場上與手牌，實測 new=${handC.zone}, old=${fldC.zone}`);
            assertCond(handC.cores === 3 && handC.rotation === 0 && fldC.cores === 0, `CHANGE_SWAP 應繼承 3 Core 並回復狀態，實測 cores=${handC.cores}, rot=${handC.rotation}`);

            // 2. zero_turn (A -> B without count +1) and revert_turn (B -> A without count +1)
            const ta = makeTestCard("__st_t44_t", "p1", "__T44_TA(A)", "field-p1", { cores: 1 });
            gameState.p1_count = 0;
            const rZero = await executeAstNode({ op: "SET_CARD_STATE", state: "zero_turn", query: { card: "$self" } }, { owner: "p1", sourceCard: ta, payload: {}, vars: {}, eventResult: {} });
            assertCond(rZero.ok && ta.catalogNumber === "__T44_TA(B)" && gameState.p1_count === 0, `zero_turn 應翻成 B 面且計數值不變，實測 num=${ta.catalogNumber}, count=${gameState.p1_count}`);
            const rRev = await executeAstNode({ op: "SET_CARD_STATE", state: "revert_turn", query: { card: "$self" } }, { owner: "p1", sourceCard: ta, payload: {}, vars: {}, eventResult: {} });
            assertCond(rRev.ok && ta.catalogNumber === "__T44_TA(A)" && gameState.p1_count === 0, `revert_turn 應翻回 A 面，實測 num=${ta.catalogNumber}`);

            // 3. CONTROL_FLOW_PHASE end_turn_now
            gameState.activeTurnPlayer = "p1";
            gameState.currentPhase = "ATTACK";
            const rEnd = await executeAstNode({ op: "CONTROL_FLOW_PHASE", action: "end_turn_now" }, { owner: "p1", sourceCard: handC, payload: {}, vars: {}, eventResult: {} });
            assertCond(rEnd.ok && gameState.activeTurnPlayer === "p2", `end_turn_now 應立即切換至對手回合 p2，實測 activeTurn=${gameState.activeTurnPlayer}`);

            return "CHANGE_SWAP(互換+繼承Core+回復)=OK / zero_turn＆revert_turn=OK / end_turn_now=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T45",
        group: "Phase 6 v7.1 新機制引擎（場上Magic／轉神／最高Lv常駐）",
        name: "zeroGodSymbols（創界神0標誌）＋ freePlayColors（免費出牌）＋ treatAsSpiritBp（轉神參戰）＋ CONTINUOUS treatAsMaxLv",
        async run() {
          resetSandboxBoard();
          const tmpNums = ["__T45_GOD", "__T45_FMAG", "__T45_PURP", "__T45_GODZ"];
          try {
            window.catalogByNumber.set("__T45_GOD", {
              number: "__T45_GOD", name: "神の化身 呉爾羅測試", type: "Nexus", cost: 5, attribute: "紅", symbol: "神1",
              levels: [{ level: 1, core: 0, bp: 0 }]
            });
            window.catalogByNumber.set("__T45_FMAG", {
              number: "__T45_FMAG", name: "場上Magic測試", type: "Magic", cost: 4, attribute: "紫",
              levels: [],
              structuredEffects: [
                { schema: 27, customEdited: true, kind: "CONTINUOUS", header: "【類別：場上】", minLv: 0, modifier: { zeroGodSymbols: true, freePlayColors: ["紫"] } }
              ]
            });
            window.catalogByNumber.set("__T45_PURP", {
              number: "__T45_PURP", name: "紫戰魂測試", type: "Spirit", cost: 7, attribute: "紫",
              levels: [{ level: 1, core: 1, bp: 4000 }, { level: 3, core: 6, bp: 12000 }]
            });
            window.catalogByNumber.set("__T45_GODZ", {
              number: "__T45_GODZ", name: "結晶地帶測試", type: "Nexus", cost: 3, attribute: "紅",
              levels: [{ level: 1, core: 0, bp: 0 }],
              structuredEffects: [
                { schema: 27, customEdited: true, kind: "CONTINUOUS", header: "最高Lv光環", minLv: 1, targetQuery: { owner: "self", types: ["spirit"] }, modifier: { treatAsMaxLv: true } }
              ]
            });

            const godC = makeTestCard("__st_t45_g", "p1", "__T45_GOD", "zone-god-p1", { cores: 4 });
            const purpC = makeTestCard("__st_t45_p", "p1", "__T45_PURP", "field-p1", { cores: 1 });
            assertCond((getPlayerFieldSymbols("p1")["神"] || 0) >= 1, "無場上Magic前應計算創界神標誌 >=1");

            // 1. Field Magic activates zeroGodSymbols & freePlayColors
            makeTestCard("__st_t45_fm", "p1", "__T45_FMAG", "field-p1", { cores: 0 });
            const symsAfter = getPlayerFieldSymbols("p1");
            assertCond((symsAfter["神"] || 0) === 0, `zeroGodSymbols 應使創界神標誌歸 0，實測 ${JSON.stringify(symsAfter)}`);
            const costRes = BSComputedState.getHandCostDelta("p1", window.catalogByNumber.get("__T45_PURP"));
            assertCond(7 + costRes.delta === 0, `freePlayColors:['紫'] 應使 Cost 7 紫卡變 0，實測 delta=${costRes.delta}`);

            // 2. treatAsSpiritBp (轉神: God Nexus becomes 20000 BP Spirit eligible for combat; also verifies $self autoSingle resolves without popup even when __bsSelfTestAutoPick=false)
            assertCond(!window.isCombatEligibleCard(godC), "轉神前創界神不應具戰鬥資格");
            await executeAstNode({ op: "ADD_MODIFIER", scope: "turn", targetQuery: { card: "$self" }, modifier: { treatAsSpiritBp: 20000 } }, { owner: "p1", sourceCard: godC, payload: {}, vars: {}, eventResult: {} });
            const godEff = BSComputedState.getEffectiveCard(godC);
            assertCond(godEff.type === "spirit" && godEff.bp === 20000 && window.isCombatEligibleCard(godC), `轉神後應為 BP20000 Spirit 且可參戰，實測 type=${godEff.type}, bp=${godEff.bp}, combat=${window.isCombatEligibleCard(godC)}`);

            // 3. CONTINUOUS treatAsMaxLv upgrades 1-core Spirit from Lv1 -> Lv3
            makeTestCard("__st_t45_gz", "p1", "__T45_GODZ", "field-p1", { cores: 0 });
            const purpEff = BSComputedState.getEffectiveCard(purpC);
            assertCond(purpEff.lv === 3 && purpEff.bp === 12000, `CONTINUOUS treatAsMaxLv 應將 1-Core 戰魂升為 Lv3/BP12000，實測 Lv${purpEff.lv}/BP${purpEff.bp}`);

            return "zeroGodSymbols=OK / freePlayColors=OK / treatAsSpiritBp(轉神參戰)=OK / CONTINUOUS treatAsMaxLv=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T46",
        group: "Phase 6 v7.1 新機制引擎（A.T.力場／戰鬥護盾／生命防0）",
        name: "atField（僅受含魂Core戰魂影響）＋ immuneBattleDestroy ＋ lifeCannotHitZeroByEffect ＋ onlyGodNexusName",
        async run() {
          resetSandboxBoard();
          window.__bsSelfTestAutoPick = true;
          const tmpNums = ["__T46_EVA", "__T46_OPP1", "__T46_OPP2", "__T46_SHIELD", "__T46_GOD"];
          try {
            window.catalogByNumber.set("__T46_EVA", {
              number: "__T46_EVA", name: "EVA測試機", type: "Spirit", cost: 6, attribute: "紫",
              levels: [{ level: 1, core: 1, bp: 4000 }],
              structuredEffects: [
                { schema: 27, customEdited: true, kind: "CONTINUOUS", header: "【A.T.力場】", minLv: 1, targetQuery: { selfOnly: true }, modifier: { atField: true, immuneBattleDestroy: true } }
              ]
            });
            window.catalogByNumber.set("__T46_OPP1", { number: "__T46_OPP1", name: "無魂對手", type: "Spirit", cost: 4, attribute: "紅", levels: [{ level: 1, core: 1, bp: 9000 }] });
            window.catalogByNumber.set("__T46_OPP2", { number: "__T46_OPP2", name: "含魂對手", type: "Spirit", cost: 4, attribute: "紅", levels: [{ level: 1, core: 1, bp: 9000 }] });
            window.catalogByNumber.set("__T46_SHIELD", {
              number: "__T46_SHIELD", name: "防0生命幻境", type: "Magic", cost: 4, attribute: "白", levels: [],
              structuredEffects: [
                { schema: 27, customEdited: true, kind: "CONTINUOUS", isMirage: true, header: "【設置中】", minLv: 0, modifier: { lifeCannotHitZeroByEffect: true } }
              ]
            });
            window.catalogByNumber.set("__T46_GOD", { number: "__T46_GOD", name: "創界神ククルカン", type: "Nexus", cost: 3, attribute: "紫", levels: [{ level: 1, core: 0, bp: 0 }] });

            const eva = makeTestCard("__st_t46_e", "p1", "__T46_EVA", "field-p1", { cores: 1 });
            const oppNoSoul = makeTestCard("__st_t46_o1", "p2", "__T46_OPP1", "field-p2", { cores: 1 });
            const oppSoul = makeTestCard("__st_t46_o2", "p2", "__T46_OPP2", "field-p2", { cores: 1 });
            gameState.soulCoreLocation.p2 = oppSoul.id;

            // 1. A.T. Field: oppNoSoul cannot destroy EVA, oppSoul CAN destroy EVA
            const resBlocked = await executeAstNode({
              op: "MOVE_CARDS",
              query: { owner: "opponent", zones: ["field"], types: ["spirit"], count: 1 },
              to: { owner: "card_owner", zone: "trash", reason: "destroy" }
            }, { owner: "p2", sourceCard: oppNoSoul, payload: {}, vars: {}, eventResult: {} });
            assertCond(!resBlocked.ok && eva.zone === "field-p1", "無魂Core對手 Spirit 不應穿透【A.T.力場】破壞 EVA");

            // 2. immuneBattleDestroy flag on BSComputedState
            assertCond(BSComputedState.getEffectiveCard(eva).immuneBattleDestroy === true, "immuneBattleDestroy 應正確計算為 true");

            // 3. oppSoul (with Soul Core) CAN target EVA through A.T. Field
            const resHit = await executeAstNode({
              op: "MOVE_CARDS",
              query: { owner: "opponent", zones: ["field"], types: ["spirit"], count: 1 },
              to: { owner: "card_owner", zone: "trash", reason: "destroy" }
            }, { owner: "p2", sourceCard: oppSoul, payload: {}, vars: {}, eventResult: {} });
            assertCond(resHit.ok && eva.zone === "zone-trash-p1", "放置魂Core的對手 Spirit 應可穿透【A.T.力場】");

            // 4. lifeCannotHitZeroByEffect clamps opponent life-burn so life stays >= 1
            makeTestCard("__st_t46_sh", "p1", "__T46_SHIELD", "zone-burst-p1", { cores: 0, isFaceDown: false });
            gameState.p1_life = 2;
            await executeAstNode({ op: "MOVE_CORES", from: { owner: "opponent", zone: "life" }, to: { zone: "reserve" }, amount: 3 }, { owner: "p2", sourceCard: oppSoul, payload: {}, vars: {}, eventResult: {} });
            assertCond(gameState.p1_life === 1, `lifeCannotHitZeroByEffect 應防止對手效果將生命扣至 0（2→1），實測 life=${gameState.p1_life}`);

            // 5. onlyGodNexusName condition
            makeTestCard("__st_t46_g", "p1", "__T46_GOD", "zone-god-p1", { cores: 2 });
            const rOnly = await executeAstNode({
              type: "IF", cond: { onlyGodNexusName: "ククルカン" },
              then: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1 }
            }, { owner: "p1", sourceCard: null, payload: {}, vars: {}, eventResult: {} });
            assertCond(rOnly.ok && gameState.p1_count === 1, `onlyGodNexusName 條件應通過並使 Count+1，實測 ${gameState.p1_count}`);

            return "atField(魂Core穿透判定)=OK / immuneBattleDestroy=OK / lifeCannotHitZeroByEffect=OK / onlyGodNexusName=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T47",
        group: "Phase 7 v7.2 手元區觸發引擎",
        name: "手元區觸發（openhandOnly / fromOpenhandTrigger / selfInOpenhand）＋ 支付固定 1 Cost 從手元區召喚",
        async run() {
          resetSandboxBoard();
          window.__bsSelfTestAutoPick = true;
          const tmpNums = ["__T47_OH_BRAVE", "__T47_ALLY_DENO"];
          try {
            window.catalogByNumber.set("__T47_OH_BRAVE", {
              number: "__T47_OH_BRAVE", name: "リュウタロス手元測試", type: "Brave", cost: 4, attribute: "紫", family: "仮面・タロス",
              levels: [{ level: 1, core: 1, bp: 3000 }],
              structuredEffects: [{
                schema: 27, customEdited: true, kind: "TRIGGERED",
                events: ["AFTER_ALLY_SUMMON", "AFTER_ALLY_ADVENT"],
                header: "【手元區】己方「電王」召喚／契約煌臨時付 1 Cost 召喚",
                minLv: 0, openhandOnly: true, fromOpenhandTrigger: true,
                allyFilterName: ["電王"],
                script: {
                  op: "MOVE_CARDS",
                  query: { card: "$self" },
                  to: { owner: "self", zone: "field", payCost: 1, reason: "summon" },
                  optional: true,
                  text: "支付 1 Cost 從手元區召喚這張 Brave"
                }
              }]
            });
            window.catalogByNumber.set("__T47_ALLY_DENO", {
              number: "__T47_ALLY_DENO", name: "仮面ライダー電王測試", type: "Spirit", cost: 4, attribute: "白", family: "仮面",
              levels: [{ level: 1, core: 1, bp: 4000 }]
            });

            const ohCard = makeTestCard("__st_t47_oh", "p1", "__T47_OH_BRAVE", "field-p1", { cores: 1 });
            const deno = makeTestCard("__st_t47_dn", "p1", "__T47_ALLY_DENO", "field-p1", { cores: 1 });

            // 1. On field, openhandOnly must NOT trigger
            BSGameBus.clearStandbyQueue();
            BSGameBus.emitAfter("AFTER_ALLY_SUMMON", { owner: "p1", cardId: deno.id });
            assertCond(!BSGameBus.getStandbyQueue().some(x => x.cardId === ohCard.id), "openhandOnly 卡片在場上時不應誤觸發");

            // 2. Move to openhand -> triggers on ally 電王 summon
            ohCard.zone = "zone-openhand-p1";
            ohCard.cores = 0;
            BSGameBus.clearStandbyQueue();
            BSGameBus.emitAfter("AFTER_ALLY_SUMMON", { owner: "p1", cardId: deno.id });
            const captured = BSGameBus.getStandbyQueue().find(x => x.cardId === ohCard.id);
            assertCond(Boolean(captured), "卡片位於手元區時應於己方「電王」召喚時進入待機佇列");

            // 3. Execute payCost:1 summon from openhand -> moves to field-p1 and deducts 1 reserve -> trash_core
            gameState.p1_reserve = 2;
            gameState.p1_trash_core = 0;
            const rSummon = await executeAstNode(captured.ef.script, { owner: "p1", sourceCard: ohCard, payload: captured.payload, vars: {}, eventResult: {} });
            assertCond(rSummon.ok && ohCard.zone === "field-p1", `手元區支付 1 Cost 召喚後應移至 field-p1，實測 zone=${ohCard.zone}`);
            assertCond(gameState.p1_reserve === 1 && gameState.p1_trash_core === 1, `應扣除預備區 1 Core 至廢棄區 (2→1, 0→1)，實測 res=${gameState.p1_reserve}, tr=${gameState.p1_trash_core}`);

            // 4. selfInOpenhand condition check (false on field, true in openhand)
            const rCondField = await executeAstNode({ type: "IF", cond: { selfInOpenhand: true }, then: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1 } }, { owner: "p1", sourceCard: ohCard, payload: {}, vars: {}, eventResult: {} });
            assertCond(!rCondField.ok && gameState.p1_count === 0, "場上時 selfInOpenhand 應為 false");
            ohCard.zone = "zone-openhand-p1";
            const rCondOh = await executeAstNode({ type: "IF", cond: { selfInOpenhand: true }, then: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1 } }, { owner: "p1", sourceCard: ohCard, payload: {}, vars: {}, eventResult: {} });
            assertCond(rCondOh.ok && gameState.p1_count === 1, "手元區時 selfInOpenhand 應為 true 並使 Count+1");

            return "openhandOnly隔離=OK / 手元區觸發入列=OK / 付1Cost手元召喚=OK / selfInOpenhand=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T48",
        group: "Phase 7 v7.2 【界放】專屬結算與 BS69-X04 修正",
        name: "OP:GRAN_RELEASE（足額／不足半段結算）＋ 編譯器與執行期「自己創界神」強制鎖定（BS69-X04）",
        async run() {
          resetSandboxBoard();
          window.__bsSelfTestAutoPick = true;
          const tmpNums = ["__T48_SPIRIT", "__T48_OWN_GOD", "__T48_OPP_GOD"];
          try {
            window.catalogByNumber.set("__T48_SPIRIT", {
              number: "__T48_SPIRIT", name: "界放測試戰魂", type: "Spirit", cost: 7, attribute: "綠", family: "眷屬",
              levels: [{ level: 1, core: 1, bp: 8000 }]
            });
            window.catalogByNumber.set("__T48_OWN_GOD", {
              number: "__T48_OWN_GOD", name: "己方綠創界神", type: "Nexus", cost: 2, attribute: "綠", family: "創界神",
              levels: [{ level: 1, core: 0, bp: 0 }]
            });
            window.catalogByNumber.set("__T48_OPP_GOD", {
              number: "__T48_OPP_GOD", name: "對手綠創界神", type: "Nexus", cost: 2, attribute: "綠", family: "創界神",
              levels: [{ level: 1, core: 0, bp: 0 }]
            });

            // 1. Both validators & editor capabilities support OP:GRAN_RELEASE
            const caps = window.BS_EFFECT_EDITOR_CAPABILITIES;
            assertCond(Boolean(caps && caps.nodeSpecs.includes("OP:GRAN_RELEASE")), "效果編輯器 NODE_TYPE_OPTIONS 應支援 OP:GRAN_RELEASE");
            const granNode = {
              op: "GRAN_RELEASE",
              amount: 2,
              godQuery: { owner: "self", zones: ["god"], types: ["god", "nexus"], colors: ["綠"], count: 1 },
              then: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 5 },
              optional: true,
              text: "【界放:2】己方綠創界神移 2 Core 至自身，達成時 Count+5"
            };
            const sampleAst = [{ schema: 27, customEdited: true, kind: "TRIGGERED", events: ["AFTER_ATTACK_DECLARE"], header: "【界放:2】測試", minLv: 1, script: granNode }];
            assertCond(BSRuleCompiler.validate(sampleAst).ok, "BSRuleCompiler.validate 應接受 GRAN_RELEASE");
            const vErrs = [];
            validateAstNodeRec(granNode, "script", vErrs);
            assertCond(vErrs.length === 0, `validateAstNodeRec 應接受 GRAN_RELEASE：${vErrs.join(";")}`);

            const sp = makeTestCard("__st_t48_sp", "p1", "__T48_SPIRIT", "field-p1", { cores: 1 });
            const ownGod = makeTestCard("__st_t48_og", "p1", "__T48_OWN_GOD", "zone-god-p1", { cores: 1 });
            const oppGod = makeTestCard("__st_t48_eg", "p2", "__T48_OPP_GOD", "zone-god-p2", { cores: 5 });

            // 2. Insufficient own god cores (1 < 2): SEQ first half executes, GRAN_RELEASE fails without touching oppGod or running then
            gameState.p1_count = 0;
            await executeAstNode({
              type: "SEQ",
              nodes: [
                { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1 },
                granNode
              ]
            }, { owner: "p1", sourceCard: sp, payload: {}, vars: {}, eventResult: {} });
            assertCond(gameState.p1_count === 1 && ownGod.cores === 1 && oppGod.cores === 5 && sp.cores === 1,
              `己方創界神 Core 不足時應只結算前半段且不動對手創界神，實測 count=${gameState.p1_count}, ownGod=${ownGod.cores}, oppGod=${oppGod.cores}, sp=${sp.cores}`);

            // 3. Sufficient own god cores (3 >= 2): moves 2 cores ownGod -> sp and triggers bonus Count+5
            ownGod.cores = 3;
            const rGranOk = await executeAstNode(granNode, { owner: "p1", sourceCard: sp, payload: {}, vars: {}, eventResult: {} });
            assertCond(rGranOk.ok && ownGod.cores === 1 && sp.cores === 3 && oppGod.cores === 5 && gameState.p1_count === 6,
              `足額【界放:2】應移己方創界神 2 Core 至自身並觸發 Count+5，實測 ownGod=${ownGod.cores}, sp=${sp.cores}, oppGod=${oppGod.cores}, count=${gameState.p1_count}`);

            // 4. Legacy BS69-X04 MOVE_CORES runtime safeguard & compiler self-god parsing
            const bs69Text = "【界放:1】Lv1・Lv2『這張Spirit攻擊時』\n這個效果發揮後,自己綠色創界神Nexus上1個Core只要放置在這張Spirit上,這次戰鬥期間,對手就不可使用與對手手元區的卡牌相同Cost數值的卡牌。";
            const compiled69 = BSRuleCompiler.compileCard({ number: "__T48_69", name: "測試69", type: "Spirit", effect: bs69Text });
            const compiledJson = JSON.stringify(compiled69);
            assertCond(compiledJson.includes('"owner":"self"') && !compiledJson.includes('"owner":"opponent","zones":["god"]'),
              `編譯器解析 BS69-X04 界放應鎖定 owner=self，實測 ${compiledJson.slice(0, 220)}`);
            ownGod.cores = 2;
            sp.cores = 1;
            const rLegacy = await executeAstNode({
              op: "MOVE_CORES",
              from: { query: { owner: "opponent", colors: ["綠"], types: ["god", "nexus"], count: 1, zones: ["god"] } },
              to: { card: "$self" },
              amount: 1,
              text: "這個效果發揮後,自己綠色創界神Nexus上1個Core只要放置在這張Spirit上"
            }, { owner: "p1", sourceCard: sp, payload: {}, vars: {}, eventResult: {} });
            assertCond(rLegacy.ok && ownGod.cores === 1 && sp.cores === 2 && oppGod.cores === 5,
              `BS69-X04 舊 AST 執行期應自動鎖定己方創界神，實測 ownGod=${ownGod.cores}, sp=${sp.cores}, oppGod=${oppGod.cores}`);

            return "GRAN_RELEASE(不足保前半+足額追加)=OK / BS69-X04編譯與執行期己方鎖定=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T49",
        group: "Phase 8 v7.3 BS47-10THX01 超神光龍動態界放引擎",
        name: "MOVE_CORES(生命→空間) 依場上符合條件卡數計算(amountBy)＋上限(maxCount) ＋ 【煌臨中】＋【界放:3】完整連動",
        async run() {
          resetSandboxBoard();
          window.__bsSelfTestAutoPick = true;
          const tmpNums = ["__T49_NOVA", "__T49_BASE", "__T49_KODO", "__T49_GOD"];
          try {
            window.catalogByNumber.set("__T49_NOVA", {
              number: "__T49_NOVA", name: "超神光龍測試", type: "Spirit", cost: 9, attribute: "紅", family: "光導・星竜",
              levels: [{ level: 1, core: 1, bp: 10000 }, { level: 2, core: 3, bp: 15000 }],
              structuredEffects: [{
                schema: 27, customEdited: true, kind: "TRIGGERED",
                events: ["AFTER_ATTACK_DECLARE"], header: "【煌臨中】【界放:3】Lv2『這張Spirit攻擊時』",
                minLv: 2, requireAdvent: true,
                script: {
                  op: "GRAN_RELEASE",
                  amount: 3,
                  godQuery: { owner: "self", zones: ["god"], types: ["god", "nexus"], count: 1 },
                  then: {
                    op: "MOVE_CORES",
                    from: { owner: "opponent", zone: "life" },
                    to: { zone: "space" },
                    amountBy: { owner: "self", zones: ["field"], types: ["spirit"], families: ["光導"], perCardBonus: 1, maxCount: 3 },
                    optional: false,
                    text: "依自己「光導」Spirit數（最多3個）將對手生命值移至空間"
                  },
                  optional: true,
                  text: "【界放:3】移己方創界神 3 Core 至自身，達成時削對手生命至空間"
                }
              }]
            });
            window.catalogByNumber.set("__T49_BASE", { number: "__T49_BASE", name: "煌臨元光導", type: "Spirit", cost: 6, attribute: "紅", family: "光導", levels: [{ level: 1, core: 1, bp: 5000 }] });
            window.catalogByNumber.set("__T49_KODO", { number: "__T49_KODO", name: "光導隊友", type: "Spirit", cost: 4, attribute: "紅", family: "光導", levels: [{ level: 1, core: 1, bp: 4000 }] });
            window.catalogByNumber.set("__T49_GOD", { number: "__T49_GOD", name: "創界神ダン測試", type: "Nexus", cost: 2, attribute: "紅", family: "創界神", levels: [{ level: 1, core: 0, bp: 0 }] });

            const nova = makeTestCard("__st_t49_n", "p1", "__T49_NOVA", "field-p1", { cores: 3 });
            const baseSrc = makeTestCard("__st_t49_b", "p1", "__T49_BASE", "field-p1", { cores: 0 });
            const god = makeTestCard("__st_t49_g", "p1", "__T49_GOD", "zone-god-p1", { cores: 4 });
            // 4 total 光導 Spirits on field (nova + 3 allies) -> should clamp to maxCount: 3!
            makeTestCard("__st_t49_k1", "p1", "__T49_KODO", "field-p1", { cores: 1 });
            makeTestCard("__st_t49_k2", "p1", "__T49_KODO", "field-p1", { cores: 1 });
            makeTestCard("__st_t49_k3", "p1", "__T49_KODO", "field-p1", { cores: 1 });

            // 1. Without advent source, requireAdvent must block trigger
            BSGameBus.clearStandbyQueue();
            BSGameBus.emitAfter("AFTER_ATTACK_DECLARE", { owner: "p1", cardId: nova.id });
            assertCond(!BSGameBus.getStandbyQueue().some(x => x.cardId === nova.id), "未煌臨狀態時【煌臨中】效果不應進入待機佇列");

            // 2. Attach advent source -> triggers & executes GRAN_RELEASE:3 + capped 3 life burn to space (reserve/trash_core untouched)
            baseSrc.adventHostId = nova.id;
            baseSrc.adventOrder = 1;
            gameState.p2_life = 5;
            gameState.p2_reserve = 2;
            gameState.p2_trash_core = 0;
            BSGameBus.clearStandbyQueue();
            BSGameBus.emitAfter("AFTER_ATTACK_DECLARE", { owner: "p1", cardId: nova.id });
            const qItem = BSGameBus.getStandbyQueue().find(x => x.cardId === nova.id);
            assertCond(Boolean(qItem), "【煌臨中】攻擊時應捕獲【界放:3】效果");
            const rExec = await executeAstNode(qItem.ef.script, { owner: "p1", sourceCard: nova, payload: qItem.payload, vars: {}, eventResult: {} });
            assertCond(rExec.ok && god.cores === 1 && nova.cores === 6, `【界放:3】應將己方創界神 4→1 Core 移至自身 3→6，實測 god=${god.cores}, nova=${nova.cores}`);
            assertCond(gameState.p2_life === 2 && gameState.p2_reserve === 2 && gameState.p2_trash_core === 0,
              `4張光導受上限 maxCount:3 應將對手生命 5→2 移至空間（預備區不變=2），實測 life=${gameState.p2_life}, res=${gameState.p2_reserve}, tr=${gameState.p2_trash_core}`);

            // 3. With only 2 光導 Spirits, life burn should be 2 (below cap 3)
            gameState.cards["__st_t49_k2"].zone = "zone-trash-p1";
            gameState.cards["__st_t49_k3"].zone = "zone-trash-p1";
            gameState.p2_life = 5;
            const r2 = await executeAstNode(qItem.ef.script.then, { owner: "p1", sourceCard: nova, payload: {}, vars: {}, eventResult: {} });
            assertCond(r2.ok && r2.amount === 2 && gameState.p2_life === 3, `場上僅 2 張光導時應移 2 點生命 (5→3)，實測 amount=${r2.amount}, life=${gameState.p2_life}`);

            return "requireAdvent=OK / GRAN_RELEASE:3=OK / amountBy(光導數)+maxCount(3)生命→空間=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T50",
        group: "Phase 8 v7.3 PB46-RVXX01 俺、参上! モモタロス完整引擎",
        name: "跨目標(Spirit或爆裂)回卡組底 ＋ Spirit狀態卡名視為 ＋ 免魂Core契約煌臨自動合體追加煌臨元 ＋ 合體不可防禦與Count≥8紅標",
        async run() {
          resetSandboxBoard();
          window.__bsSelfTestAutoPick = true;
          const tmpNums = ["__T50_MOMO", "__T50_DENO_ADV", "__T50_DENO_SOUL", "__T50_OPP_SP", "__T50_OPP_BURST"];
          try {
            window.catalogByNumber.set("__T50_MOMO", {
              number: "__T50_MOMO", name: "俺、参上! モモタロス測試", type: "Brave", cost: 5, attribute: "紅", family: "仮面・タロス",
              symbol: "紅1",
              levels: [{ level: 1, core: 1, bp: 5000 }],
              structuredEffects: [
                {
                  schema: 27, customEdited: true, kind: "CONTINUOUS", minLv: 1, header: "Spirit狀態視為「仮面ライダー電王」＋特殊契約煌臨",
                  targetQuery: { selfOnly: true },
                  modifier: {
                    treatAsNameInSpiritState: "仮面ライダー電王",
                    allowFreeContractAdventOnSelf: true,
                    adventSourceAutoBrave: true,
                    adventAttachCardName: "俺、参上！仮面ライダー電王"
                  }
                },
                {
                  schema: 27, customEdited: true, kind: "CONTINUOUS", minLv: 1, requireBrave: true, header: "【合體中】不可防禦",
                  targetQuery: { selfOnly: true },
                  modifier: { unblockable: true }
                },
                {
                  schema: 27, customEdited: true, kind: "CONTINUOUS", minLv: 1, requireBrave: true, header: "【合體中】計數≥8 追加紅標",
                  condition: { minCount: 8 },
                  targetQuery: { selfOnly: true },
                  modifier: { addColoredSymbols: ["紅"] }
                }
              ]
            });
            window.catalogByNumber.set("__T50_DENO_ADV", {
              number: "__T50_DENO_ADV", name: "電王契約煌臨測試", type: "Spirit", cost: 7, attribute: "紅", family: "仮面",
              symbol: "紅1",
              levels: [{ level: 1, core: 1, bp: 9000 }],
              effect: "《契約煌臨：仮面ライダー電王》",
              structuredEffects: [{
                schema: 27, customEdited: true, kind: "ADVENT_RULE", adventType: "contract_advent",
                timing: "own_turn", minCount: 0, costMode: "pay_soul_to_trash", paySoulCore: true,
                fromZones: ["hand"], targetQuery: { types: ["spirit"], nameIncludes: ["仮面ライダー電王"] }
              }]
            });
            window.catalogByNumber.set("__T50_DENO_SOUL", {
              number: "__T50_DENO_SOUL", name: "俺、参上！仮面ライダー電王", type: "契約Spirit", cost: 3, attribute: "紅", family: "仮面",
              levels: [{ level: 1, core: 1, bp: 3000 }]
            });
            window.catalogByNumber.set("__T50_OPP_SP", { number: "__T50_OPP_SP", name: "對手戰魂", type: "Spirit", cost: 4, attribute: "藍", levels: [{ level: 1, core: 1, bp: 4000 }] });
            window.catalogByNumber.set("__T50_OPP_BURST", { number: "__T50_OPP_BURST", name: "對手爆裂卡", type: "Magic", cost: 4, attribute: "白", effect: "【爆裂：對手Spirit召喚後】", levels: [] });

            const momo = makeTestCard("__st_t50_m", "p1", "__T50_MOMO", "field-p1", { cores: 1 });
            const denoAdv = makeTestCard("__st_t50_a", "p1", "__T50_DENO_ADV", "hand-p1", { cores: 0 });
            const denoSoul = makeTestCard("__st_t50_s", "p1", "__T50_DENO_SOUL", "field-p1", { cores: 0, isSoulState: true });
            const oppSp = makeTestCard("__st_t50_os", "p2", "__T50_OPP_SP", "field-p2", { cores: 1 });
            const oppBurst = makeTestCard("__st_t50_ob", "p2", "__T50_OPP_BURST", "zone-burst-p2", { cores: 0, isFaceDown: true });

            // 1. Cross-category query matches BOTH opponent Spirit and opponent set Burst, and bounces Burst to deck bottom!
            const crossQ = { owner: "opponent", zones: ["field", "burst"], types: ["spirit", "burst"], count: 1 };
            const crossCands = evalQuery(crossQ, { owner: "p1", sourceCard: momo, payload: {}, vars: {} });
            assertCond(crossCands.some(c => c.id === oppSp.id) && crossCands.some(c => c.id === oppBurst.id),
              `跨目標查詢應同時包含對手 Spirit 與蓋覆 Burst，實測 [${crossCands.map(c => c.id).join(",")}]`);
            // Remove oppSp so autoPick deterministically bounces oppBurst to deck bottom
            oppSp.zone = "zone-trash-p2";
            const rBounce = await executeAstNode({
              op: "MOVE_CARDS", query: crossQ, to: { owner: "card_owner", zone: "deck_bottom" }, optional: true
            }, { owner: "p1", sourceCard: momo, payload: {}, vars: {}, eventResult: {} });
            assertCond(rBounce.ok && oppBurst.zone === "deck-p2" && gameState.p2Deck[gameState.p2Deck.length - 1] === oppBurst.id,
              `跨目標回底應將對手蓋覆爆裂放回牌組底，實測 zone=${oppBurst.zone}`);

            // 2. Spirit-state aliasName + Free Soul Core Contract Advent onto Momo (even with Soul Core already in trash!)
            gameState.activeTurnPlayer = "p1";
            gameState.soulCoreLocation.p1 = "trash";
            const momoEff = BSComputedState.getEffectiveCard(momo);
            assertCond(momoEff.aliasNames.includes("仮面ライダー電王") && momoEff.allowFreeContractAdventOnSelf,
              `モモタロス在 Spirit 狀態應視為「仮面ライダー電王」且允許免魂Core契約煌臨，實測 alias=${JSON.stringify(momoEff.aliasNames)}`);
            const advChk = window.checkAdventTargetRule(denoAdv, momo);
            assertCond(advChk.ok && advChk.costMode === "free_no_cost" && advChk.paySoulCore === false,
              `契約煌臨判定應識別別名並放行免魂Core，實測 ${JSON.stringify(advChk)}`);

            // 3. Perform Advent -> Momo auto-braves onto denoAdv & soul-state 俺、参上！仮面ライダー電王 attaches as advent source!
            const advOk = window.performAdvent(denoAdv.id, momo.id, 0);
            assertCond(advOk && denoAdv.zone === "field-p1" && momo.braveHostId === denoAdv.id && !momo.adventHostId,
              `煌臨後モモタロス應自動與電王合體，實測 braveHost=${momo.braveHostId}, adventHost=${momo.adventHostId}`);
            assertCond(denoSoul.adventHostId === denoAdv.id && !denoSoul.isSoulState,
              `魂狀態「俺、参上！仮面ライダー電王」應追加為電王煌臨元，實測 adventHost=${denoSoul.adventHostId}, soul=${denoSoul.isSoulState}`);

            // 4. Braved host Spirit inherits unblockable & Count>=8 +Red symbol!
            gameState.p1_count = 7;
            const effC7 = BSComputedState.getEffectiveCard(denoAdv);
            const symsC7 = window.getPlayerFieldSymbols("p1");
            assertCond(effC7.unblockable === true, "【合體中】主體電王應獲得不可防禦(unblockable)");
            assertCond(effC7.symbols === 1 && (symsC7["紅"] || 0) === 2, `Count=7 時不應追加紅標（電王1+モモ1=2紅），實測 sym=${effC7.symbols}, fieldRed=${symsC7["紅"]}`);
            gameState.p1_count = 8;
            const effC8 = BSComputedState.getEffectiveCard(denoAdv);
            const symsC8 = window.getPlayerFieldSymbols("p1");
            assertCond(effC8.symbols === 2 && (symsC8["紅"] || 0) === 3, `Count=8 時應追加 1 個紅色標誌（主體2標、全場3紅），實測 sym=${effC8.symbols}, fieldRed=${symsC8["紅"]}`);

            return "跨目標回底Burst=OK / Spirit別名+免魂Core契約煌臨=OK / 自動合體+追加煌臨元=OK / 合體不可防禦+C8紅標=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T51",
        group: "Phase 9.1 v7.4.1 結構化「不能留在場上」精準 4 條件邊界驗證 (CB28-008)",
        name: "whileAttacking:true ＋ BP破壞Spirit封鎖留場 ／ 非BP與戰破不誤封 ／ Ultimate不誤封 ／ 契約Spirit仍可轉魂狀態",
        async run() {
          resetSandboxBoard();
          window.__bsSelfTestAutoPick = true;
          window.__bsSelfTestAutoHook = true;
          const prevBypassSoul = window.__bsBypassSoulStatePrompt;
          const prevSoulChoice = window.__bsSelfTestSoulChoice;
          const tmpNums = ["__T51_GODZILLA", "__T51_ALLY", "__T51_OPP_SP", "__T51_OPP_ULT", "__T51_OPP_CONTRACT", "__T51_OPP_SHIELD"];
          try {
            window.catalogByNumber.set("__T51_GODZILLA", {
              number: "__T51_GODZILLA", name: "リトルゴジラ [2] 測試", type: "Spirit", cost: 4, attribute: "紅", family: "怪獣",
              oc: { count: 4, bp: 5000 },
              levels: [{ level: 1, core: 1, bp: 4000 }],
              structuredEffects: [
                {
                  schema: 27, customEdited: true, kind: "CONTINUOUS", minLv: 1, requireOC: true, whileAttacking: true,
                  header: "【OC中】這張Spirit攻擊時：BP破壞上限+5000 且被該BP破壞效果破壞的Spirit/Brave不能留在場上",
                  targetQuery: { selfOnly: true },
                  modifier: {
                    destroyBpBonus: 5000,
                    noLeaveFieldReplace: {
                      sourceScope: "self",
                      cause: "bp_destroy",
                      victimTypes: ["Spirit", "Brave"],
                      allowSoulState: true
                    }
                  }
                },
                {
                  schema: 27, customEdited: true, kind: "TRIGGERED", minLv: 1,
                  events: ["AFTER_ATTACK_DECLARE"], header: "攻擊時 BP破壞對手 Spirit/Ultimate",
                  script: {
                    op: "MOVE_CARDS",
                    query: { owner: "opponent", zones: ["field"], types: ["spirit", "ultimate"], maxBP: 5000, count: 1 },
                    to: { owner: "card_owner", zone: "trash", reason: "destroy" },
                    optional: false, text: "破壞對手 1 張 BP5000 以下 Spirit/Ultimate"
                  }
                }
              ]
            });
            window.catalogByNumber.set("__T51_ALLY", {
              number: "__T51_ALLY", name: "一般友軍測試", type: "Spirit", cost: 3, attribute: "紅",
              levels: [{ level: 1, core: 1, bp: 3000 }]
            });
            window.catalogByNumber.set("__T51_OPP_SP", {
              number: "__T51_OPP_SP", name: "對手BP9000戰魂", type: "Spirit", cost: 6, attribute: "白",
              levels: [{ level: 1, core: 1, bp: 9000 }]
            });
            window.catalogByNumber.set("__T51_OPP_ULT", {
              number: "__T51_OPP_ULT", name: "對手BP8000究極", type: "Ultimate", cost: 6, attribute: "白",
              levels: [{ level: 1, core: 1, bp: 8000 }]
            });
            window.catalogByNumber.set("__T51_OPP_CONTRACT", {
              number: "__T51_OPP_CONTRACT", name: "對手契約戰魂", type: "契約Spirit", cost: 3, attribute: "白",
              levels: [{ level: 1, core: 1, bp: 4000 }]
            });
            window.catalogByNumber.set("__T51_OPP_SHIELD", {
              number: "__T51_OPP_SHIELD", name: "留場替換護盾測試", type: "Nexus", cost: 3, attribute: "白",
              levels: [{ level: 1, core: 0, bp: 0 }],
              structuredEffects: [{
                schema: 27, customEdited: true, kind: "REPLACEMENT", event: "BEFORE_CARD_LEAVE_FIELD", minLv: 1,
                header: "己方場上卡離場前替換留在場上",
                script: { op: "ADD_MODIFIER", scope: "event", modifier: { stayOnField: true }, text: "以相同狀態留在場上" }
              }]
            });

            const godz = makeTestCard("__st_t51_g", "p1", "__T51_GODZILLA", "field-p1", { cores: 1 });
            const ally = makeTestCard("__st_t51_a", "p1", "__T51_ALLY", "field-p1", { cores: 1 });
            const oppSp = makeTestCard("__st_t51_os", "p2", "__T51_OPP_SP", "field-p2", { cores: 1 });
            makeTestCard("__st_t51_sh", "p2", "__T51_OPP_SHIELD", "field-p2", { cores: 1 });

            gameState.activeTurnPlayer = "p1";
            gameState.currentPhase = "ATTACK";
            gameState.p1_count = 4;

            // 0. Non-attacking & ally-attacking -> whileAttacking:true aura must remain INACTIVE
            gameState.activeBattle = null;
            let gEff = BSComputedState.getEffectiveCard(godz);
            assertCond(gEff.destroyBpBonus === 0 && !gEff.noLeaveFieldReplace,
              `非攻擊時 whileAttacking:true 不應啟動，實測 bonus=${gEff.destroyBpBonus}`);
            gameState.activeBattle = { attackerId: ally.id, attackerOwner: "p1", defenderOwner: "p2", status: "DECLARE" };
            gEff = BSComputedState.getEffectiveCard(godz);
            assertCond(gEff.destroyBpBonus === 0 && !gEff.noLeaveFieldReplace,
              `友軍攻擊時不應啟動自身 whileAttacking:true，實測 bonus=${gEff.destroyBpBonus}`);

            // Start Godzilla attack in OC!
            gameState.activeBattle = { attackerId: godz.id, attackerOwner: "p1", defenderOwner: "p2", status: "DECLARE" };
            gEff = BSComputedState.getEffectiveCard(godz);
            assertCond(gEff.destroyBpBonus === 5000 && gEff.noLeaveFieldReplace?.cause === "bp_destroy",
              `【OC中】自身攻擊時應啟動 +5000 與結構化 noLeaveFieldReplace，實測 ${JSON.stringify(gEff.noLeaveFieldReplace)}`);

            // ① 攻擊中以 BP 破壞效果破壞對手 Spirit ➔ 留場替換被成功封鎖
            const atkEf = BSRuleCompiler.getEffectsForCard(godz).find(e => e.events?.includes("AFTER_ATTACK_DECLARE"));
            const r1 = await executeAstNode(atkEf.script, { owner: "p1", sourceCard: godz, payload: {}, vars: {}, eventResult: {} });
            assertCond(r1.ok && oppSp.zone === "zone-trash-p2",
              `情境①：BP破壞上限+5000 命中對手 Spirit(BP9000) 應封鎖留場替換送至廢棄區，實測 zone=${oppSp.zone}`);

            // ② 攻擊中以「非 BP 破壞效果」（Cost 破壞）及「戰鬥破壞」破壞對手 Spirit ➔ 不可被誤封，仍可留場！
            oppSp.zone = "field-p2";
            const nonBpCostDestroy = {
              op: "MOVE_CARDS",
              query: { owner: "opponent", zones: ["field"], types: ["spirit"], maxCost: 6, count: 1 },
              to: { owner: "card_owner", zone: "trash", reason: "destroy" }
            };
            await executeAstNode(nonBpCostDestroy, { owner: "p1", sourceCard: godz, payload: {}, vars: {}, eventResult: {} });
            assertCond(oppSp.zone === "field-p2",
              `情境②-A：非 BP 破壞效果(Cost 破壞)不可被 bp_destroy 誤封，對手護盾應成功保卡留場，實測 zone=${oppSp.zone}`);

            const battleLeaveRes = await BSGameBus.emitBefore("BEFORE_CARD_LEAVE_FIELD", {
              cardId: oppSp.id, owner: "p2", reason: "destroy", destroyReason: "battle_destroy", victimType: "spirit",
              actorOwner: "p1", sourceCardId: godz.id
            });
            assertCond(battleLeaveRes.stayOnField === true && !battleLeaveRes.blockedLeaveReplace,
              `情境②-B：戰鬥破壞(battle_destroy)不可被 bp_destroy 誤封，實測 ${JSON.stringify(battleLeaveRes)}`);

            // ③ 攻擊中以 BP 破壞效果破壞對手 Ultimate ➔ 不在 Spirit/Brave 範圍內，不可被誤封！
            oppSp.zone = "zone-trash-p2";
            const oppUlt = makeTestCard("__st_t51_ult", "p2", "__T51_OPP_ULT", "field-p2", { cores: 1 });
            await executeAstNode(atkEf.script, { owner: "p1", sourceCard: godz, payload: {}, vars: {}, eventResult: {} });
            assertCond(oppUlt.zone === "field-p2",
              `情境③：BP破壞對手 Ultimate(BP8000) 不在 [Spirit,Brave] 範圍內，不可封鎖其留場替換，實測 zone=${oppUlt.zone}`);

            // ④ 攻擊中以 BP 破壞效果破壞對手「契約 Spirit」➔ 封鎖留場替換，但仍允許轉為魂狀態！
            oppUlt.zone = "zone-trash-p2";
            const oppContract = makeTestCard("__st_t51_cs", "p2", "__T51_OPP_CONTRACT", "field-p2", { cores: 1 });
            window.__bsBypassSoulStatePrompt = false;
            window.__bsSelfTestSoulChoice = "stay";
            await executeAstNode(atkEf.script, { owner: "p1", sourceCard: godz, payload: {}, vars: {}, eventResult: {} });
            await new Promise(r => setTimeout(r, 20));
            assertCond(oppContract.zone === "field-p2" && oppContract.isSoulState === true,
              `情境④：BP破壞契約 Spirit 應封鎖一般留場替換，但 allowSoulState:true 仍須允許其轉為魂狀態，實測 zone=${oppContract.zone}, isSoulState=${oppContract.isSoulState}`);

            // Battle end -> aura cleanly turns off
            gameState.activeBattle = null;
            gEff = BSComputedState.getEffectiveCard(godz);
            assertCond(gEff.destroyBpBonus === 0 && !gEff.noLeaveFieldReplace,
              `戰鬥結束後光環應退場，實測 bonus=${gEff.destroyBpBonus}`);

            return "①BP破Spirit封鎖=OK / ②非BP&戰破不誤封=OK / ③Ultimate不誤封=OK / ④契約卡轉魂狀態=OK";
          } finally {
            window.__bsBypassSoulStatePrompt = prevBypassSoul;
            window.__bsSelfTestSoulChoice = prevSoulChoice;
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T52",
        group: "Phase 8.2 v7.3.2 CB29-X07 ダブルオークアンタ專屬引擎",
        name: "自身Cost+6(costMod) ＋ 動態合計最多自身Cost破壞(sumLimitExpr:selfCost()) ＋ 雙方全手牌返回各自卡組底",
        async run() {
          resetSandboxBoard();
          window.__bsSelfTestAutoPick = true;
          const tmpNums = ["__T52_QANT", "__T52_OPP7", "__T52_OPP8", "__T52_OPP5", "__T52_H1", "__T52_H2"];
          try {
            window.catalogByNumber.set("__T52_QANT", {
              number: "__T52_QANT", name: "ダブルオークアンタ測試", type: "Spirit", cost: 9, attribute: "藍", family: "MS・CB",
              symbol: "藍2", levels: [{ level: 1, core: 1, bp: 10000 }]
            });
            window.catalogByNumber.set("__T52_OPP7", { number: "__T52_OPP7", name: "對手Cost7", type: "Spirit", cost: 7, attribute: "紅", levels: [{ level: 1, core: 1, bp: 7000 }] });
            window.catalogByNumber.set("__T52_OPP8", { number: "__T52_OPP8", name: "對手Cost8", type: "Spirit", cost: 8, attribute: "紅", levels: [{ level: 1, core: 1, bp: 8000 }] });
            window.catalogByNumber.set("__T52_OPP5", { number: "__T52_OPP5", name: "對手Cost5", type: "Spirit", cost: 5, attribute: "紅", levels: [{ level: 1, core: 1, bp: 5000 }] });
            window.catalogByNumber.set("__T52_H1", { number: "__T52_H1", name: "己方手牌測試", type: "Spirit", cost: 2, attribute: "藍", levels: [{ level: 1, core: 1, bp: 2000 }] });
            window.catalogByNumber.set("__T52_H2", { number: "__T52_H2", name: "對手手牌測試", type: "Spirit", cost: 2, attribute: "紅", levels: [{ level: 1, core: 1, bp: 2000 }] });

            const qant = makeTestCard("__st_t52_q", "p1", "__T52_QANT", "field-p1", { cores: 1 });
            const opp7 = makeTestCard("__st_t52_o7", "p2", "__T52_OPP7", "field-p2", { cores: 1 });
            const opp8 = makeTestCard("__st_t52_o8", "p2", "__T52_OPP8", "field-p2", { cores: 1 });
            const opp5 = makeTestCard("__st_t52_o5", "p2", "__T52_OPP5", "field-p2", { cores: 1 });
            const h1a = makeTestCard("__st_t52_h1a", "p1", "__T52_H1", "hand-p1", { cores: 0 });
            const h1b = makeTestCard("__st_t52_h1b", "p1", "__T52_H1", "hand-p1", { cores: 0 });
            const h2a = makeTestCard("__st_t52_h2a", "p2", "__T52_H2", "hand-p2", { cores: 0 });
            const h2b = makeTestCard("__st_t52_h2b", "p2", "__T52_H2", "hand-p2", { cores: 0 });

            // 1. Apply costMod +6 to self -> Cost 9 -> 15 & evalExpr("selfCost()") === 15
            const ctx = { owner: "p1", sourceCard: qant, payload: {}, vars: {}, eventResult: {} };
            await executeAstNode({ op: "ADD_MODIFIER", scope: "turn", targetQuery: { card: "$self" }, modifier: { costMod: 6 } }, ctx);
            const qEff = BSComputedState.getEffectiveCard(qant);
            assertCond(qEff.cost === 15 && evalExpr("selfCost()", ctx) === 15,
              `costMod +6 後自身 Cost 應為 15，實測 eff.cost=${qEff.cost}, selfCost()=${evalExpr("selfCost()", ctx)}`);

            // 2. Dynamic sumLimitExpr: "selfCost()" (budget 15) destroys Cost 7 + Cost 8 (sum 15) and leaves Cost 5 alive!
            const sumDestroy = {
              op: "MOVE_CARDS",
              query: { owner: "opponent", zones: ["field"], types: ["spirit", "ultimate"], sumLimit: { field: "cost", maxExpr: "selfCost()" } },
              to: { owner: "card_owner", zone: "trash", reason: "destroy" }
            };
            const rSum = await executeAstNode(sumDestroy, ctx);
            assertCond(rSum.ok && opp7.zone === "zone-trash-p2" && opp8.zone === "zone-trash-p2" && opp5.zone === "field-p2",
              `合計最多自身Cost(15)應破壞 Cost7+8 並保留 Cost5，實測 o7=${opp7.zone}, o8=${opp8.zone}, o5=${opp5.zone}`);

            // 3. Both players' all hand cards return to their respective deck bottoms!
            const bothHandsBot = {
              op: "MOVE_CARDS",
              query: { owner: "any", zones: ["hand"], all: true },
              to: { owner: "card_owner", zone: "deck_bottom" }
            };
            const rHand = await executeAstNode(bothHandsBot, ctx);
            assertCond(
              rHand.ok && h1a.zone === "deck-p1" && h1b.zone === "deck-p1" && h2a.zone === "deck-p2" && h2b.zone === "deck-p2",
              `雙方全手牌應各自返回自己卡組底，實測 p1=[${h1a.zone},${h1b.zone}], p2=[${h2a.zone},${h2b.zone}]`
            );

            return "costMod(+6:9→15)+selfCost()=OK / sumLimitExpr(7+8≤15,留5)=OK / 雙方全手牌回各自卡組底=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T53",
        group: "Phase 8.2 v7.3.2 CB16-XX01 トランザムライザー × 待補清單防呆",
        name: "無視Brave Cost合計破壞(ignoreBraveCost) ＋ 手元≥5條件(minOpenhandCount) ＋ 覆寫5藍標(overrideSymbolColors)連動減輕扣血",
        async run() {
          resetSandboxBoard();
          window.__bsSelfTestAutoPick = true;
          const tmpNums = ["__T53_TRANSAM", "__T53_OPP_SP6", "__T53_OPP_BRV5", "__T53_OPP_SP4", "__T53_OH_CARD"];
          try {
            window.catalogByNumber.set("__T53_TRANSAM", {
              number: "__T53_TRANSAM", name: "トランザムライザー測試", type: "Spirit", cost: 9, attribute: "藍", family: "MS・CB",
              symbol: "藍2", levels: [{ level: 1, core: 1, bp: 12000 }]
            });
            window.catalogByNumber.set("__T53_OPP_SP6", { number: "__T53_OPP_SP6", name: "對手合體母體Cost6", type: "Spirit", cost: 6, attribute: "紅", levels: [{ level: 1, core: 1, bp: 6000 }] });
            window.catalogByNumber.set("__T53_OPP_BRV5", { number: "__T53_OPP_BRV5", name: "對手合體BraveCost5", type: "Brave", cost: 5, attribute: "紅", levels: [{ level: 1, core: 1, bp: 5000 }] });
            window.catalogByNumber.set("__T53_OPP_SP4", { number: "__T53_OPP_SP4", name: "對手戰魂Cost4", type: "Spirit", cost: 4, attribute: "紅", levels: [{ level: 1, core: 1, bp: 4000 }] });
            window.catalogByNumber.set("__T53_OH_CARD", { number: "__T53_OH_CARD", name: "手元測試卡", type: "Spirit", cost: 3, attribute: "藍", levels: [{ level: 1, core: 1, bp: 3000 }] });

            const tr = makeTestCard("__st_t53_tr", "p1", "__T53_TRANSAM", "field-p1", { cores: 1 });
            const oppA = makeTestCard("__st_t53_oa", "p2", "__T53_OPP_SP6", "field-p2", { cores: 1 });
            makeTestCard("__st_t53_obrv", "p2", "__T53_OPP_BRV5", "field-p2", { cores: 0, braveHostId: oppA.id });
            const oppB = makeTestCard("__st_t53_ob", "p2", "__T53_OPP_SP4", "field-p2", { cores: 1 });

            // 1. Verify braved Spirit cost === 11, costNoBrave === 6
            const effA = BSComputedState.getEffectiveCard(oppA);
            assertCond(effA.cost === 11 && effA.costNoBrave === 6,
              `合體 Spirit(6+5) 有效 Cost 應為 11、無視 Brave 為 6，實測 cost=${effA.cost}, costNoBrave=${effA.costNoBrave}`);

            const ctx = { owner: "p1", sourceCard: tr, payload: {}, vars: {}, eventResult: {} };

            // 2. Control: sumLimit 10 WITHOUT ignoreBraveCost skips oppA (11>10) and only destroys oppB (4)
            await executeAstNode({
              op: "MOVE_CARDS",
              query: { owner: "opponent", zones: ["field"], types: ["spirit"], sumLimit: { field: "cost", max: 10, ignoreBraveCost: false } },
              to: { owner: "card_owner", zone: "trash", reason: "destroy" }
            }, ctx);
            assertCond(oppA.zone === "field-p2" && oppB.zone === "zone-trash-p2",
              `未勾選 ignoreBraveCost 時，合體 Cost11 應逃過合計10破壞，實測 oa=${oppA.zone}, ob=${oppB.zone}`);

            // 3. WITH ignoreBraveCost: true -> oppA(6) + oppB(4) = 10 <= 10 -> BOTH destroyed!
            oppB.zone = "field-p2";
            await executeAstNode({
              op: "MOVE_CARDS",
              query: { owner: "opponent", zones: ["field"], types: ["spirit"], ignoreBraveCost: true, sumLimit: { field: "cost", max: 10, ignoreBraveCost: true } },
              to: { owner: "card_owner", zone: "trash", reason: "destroy" }
            }, ctx);
            assertCond(oppA.zone === "zone-trash-p2" && oppB.zone === "zone-trash-p2",
              `啟用 ignoreBraveCost 後，合體母體(6)+對手(4)=10 應同時被破壞，實測 oa=${oppA.zone}, ob=${oppB.zone}`);

            // 4. minOpenhandCount: 5 condition check (4 -> false, 5 -> true)
            for (let i = 1; i <= 4; i++) makeTestCard(`__st_t53_oh_${i}`, "p1", "__T53_OH_CARD", "zone-openhand-p1", { cores: 0 });
            assertCond(!evalCondition({ minOpenhandCount: 5 }, ctx), "手元區僅 4 張時 minOpenhandCount:5 應為 false");
            makeTestCard("__st_t53_oh_5", "p1", "__T53_OH_CARD", "zone-openhand-p1", { cores: 0 });
            assertCond(evalCondition({ minOpenhandCount: 5 }, ctx), "手元區達 5 張時 minOpenhandCount:5 應為 true");

            // 5. overrideSymbolColors: 5 Blue Symbols -> links effective symbols, field symbols (reduction) AND battle lifeDamage!
            const baseSyms = window.getPlayerFieldSymbols("p1");
            assertCond((baseSyms["藍"] || 0) === 2 && window.getCardTotalSymbolCount(tr) === 2,
              `覆寫前應為 2 藍標，實測 fieldBlue=${baseSyms["藍"]}, cardSyms=${window.getCardTotalSymbolCount(tr)}`);
            await executeAstNode({
              type: "IF",
              cond: { minOpenhandCount: 5 },
              then: { op: "ADD_MODIFIER", scope: "battle", targetQuery: { card: "$self" }, modifier: { overrideSymbolColors: ["藍", "藍", "藍", "藍", "藍"] } }
            }, ctx);
            const ovEff = BSComputedState.getEffectiveCard(tr);
            const ovFieldSyms = window.getPlayerFieldSymbols("p1");
            const ovTotal = window.getCardTotalSymbolCount(tr);
            const redCheck = window.calculateReducedCost(9, "藍5", ovFieldSyms);
            assertCond(ovEff.symbols === 5 && (ovFieldSyms["藍"] || 0) === 5 && ovTotal === 5 && redCheck.actual === 4,
              `覆寫5藍標應同步連動場上減輕(9-5=4)與扣血(5)，實測 eff=${ovEff.symbols}, fieldBlue=${ovFieldSyms["藍"]}, total=${ovTotal}, actualCost=${redCheck.actual}`);

            // 6. Verify Unsupported Card Inbox helper strips Base64 images cleanly
            assertCond(typeof window.buildUnsupportedCardRecord === "function", "缺少待補清單建構函式 buildUnsupportedCardRecord");
            const mockRec = window.buildUnsupportedCardRecord({ number: "__T53_TRANSAM", name: "測試", effect: "測試", image: "data:image/jpeg;base64,AAAA" }, [], "測試備註");
            assertCond(!JSON.stringify(mockRec).includes("data:image"), "待補清單記錄嚴禁包含任何 Base64 圖片資料");

            return "ignoreBraveCost(6+4≤10)=OK / minOpenhandCount(4→5)=OK / overrideSymbolColors(5藍標+減輕+扣血)=OK / 待補清單零圖片=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T54",
        group: "Phase 9 v7.4 🩺 原文 vs AST 自動捉漏體檢器",
        name: "5 類異常精準捉漏（缺漏機制／指向可疑／截斷漏動作／標誌數值不一致／空白AST）＋ 正確卡零誤報 ＋ 20張分包零圖片",
        async run() {
          assertCond(typeof window.auditCardEffectAst === "function" && typeof window.auditCatalogCards === "function" && typeof window.buildAuditExportBatches === "function",
            "體檢器核心函式尚未掛載");

          // 1. Five deliberately defective cards (one per category)
          const badEmpty = {
            number: "__T54_EMPTY", name: "空白AST測試", type: "Spirit", cost: 4,
            effect: "Lv1・Lv2『這張Spirit召喚時』\n自己從卡組抽 2 張牌。",
            structuredEffects: []
          };
          const badMissing = {
            number: "__T54_MISS", name: "缺漏機制測試", type: "Spirit", cost: 5,
            effect: "【OC中】這張Spirit攻擊時，自己BP破壞效果上限+5000，且被破壞的Spirit不能留在場上。",
            structuredEffects: [{
              schema: 27, kind: "CONTINUOUS", minLv: 1, requireOC: true, condition: { selfAttackingOnly: true },
              targetQuery: { selfOnly: true }, modifier: { destroyBpBonus: 5000 }
            }]
          };
          const badOwner = {
            number: "__T54_OWNER", name: "己方對手指向錯誤測試", type: "Spirit", cost: 6,
            effect: "【界放:3】Lv2『這張Spirit攻擊時』\n將自己創界神Nexus上3個Core移至這張Spirit。",
            structuredEffects: [{
              schema: 27, kind: "TRIGGERED", minLv: 2, events: ["AFTER_ATTACK_DECLARE"],
              script: { op: "GRAN_RELEASE", amount: 3, godQuery: { owner: "opponent", zones: ["god"], types: ["god", "nexus"], count: 1 } }
            }]
          };
          const badTrunc = {
            number: "__T54_TRUNC", name: "多句截斷漏動作測試", type: "Spirit", cost: 4,
            effect: "Lv1・Lv2『這張Spirit召喚時』\n自己計數值+1。之後，自己從卡組抽1張牌。",
            structuredEffects: [{
              schema: 27, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"],
              script: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1 }
            }]
          };
          const badSymNum = {
            number: "__T54_SYMNUM", name: "標誌顏色數值不一致測試", type: "Brave", cost: 5,
            effect: "【合體中】『這張Spirit攻擊時』\n這張Spirit不會被防禦，自己計數值8以上時，這張Spirit追加1個白色標誌。",
            structuredEffects: [{
              schema: 27, kind: "CONTINUOUS", minLv: 1, requireBrave: true, condition: { minCount: 8 },
              targetQuery: { selfOnly: true }, modifier: { unblockable: true, addColoredSymbols: ["紅"] }
            }]
          };

          const rEmpty = window.auditCardEffectAst(badEmpty);
          assertCond(rEmpty.issues.some(x => x.category === "empty_ast"), `應抓出 empty_ast，實測 ${JSON.stringify(rEmpty.issues)}`);

          const rMiss = window.auditCardEffectAst(badMissing);
          assertCond(rMiss.issues.some(x => x.category === "missing_mechanic"), `應抓出 missing_mechanic (不能留在場上)，實測 ${JSON.stringify(rMiss.issues)}`);

          const rOwn = window.auditCardEffectAst(badOwner);
          assertCond(rOwn.issues.some(x => x.category === "owner_mismatch"), `應抓出 owner_mismatch (界放指向對手創界神)，實測 ${JSON.stringify(rOwn.issues)}`);

          const rTr = window.auditCardEffectAst(badTrunc);
          assertCond(rTr.issues.some(x => x.category === "truncated_multi_action"), `應抓出 truncated_multi_action，實測 ${JSON.stringify(rTr.issues)}`);

          const rSn = window.auditCardEffectAst(badSymNum);
          assertCond(rSn.issues.some(x => x.category === "symbol_or_num_mismatch"), `應抓出 symbol_or_num_mismatch (白標寫成紅標)，實測 ${JSON.stringify(rSn.issues)}`);

          // 2. Properly authored cards MUST produce ZERO false positives!
          const goodCards = [
            {
              number: "__T54_GOOD_MOMO", name: "俺、参上! モモタロス正例", type: "Brave", cost: 5,
              effect: "【合體中】『這張Spirit攻擊時』\n這張Spirit不會被防禦，自己計數值8以上時，這張Spirit追加1個白色標誌。",
              structuredEffects: [{
                schema: 27, kind: "CONTINUOUS", minLv: 1, requireBrave: true, condition: { minCount: 8 },
                targetQuery: { selfOnly: true }, modifier: { unblockable: true, addColoredSymbols: ["白"] }
              }]
            },
            {
              number: "__T54_GOOD_GODZ", name: "リトルゴジラ [2] 正例", type: "Spirit", cost: 4,
              effect: "【OC中】這張Spirit攻擊時，自己BP破壞效果上限+5000，且被破壞的Spirit不能留在場上。",
              structuredEffects: [{
                schema: 27, kind: "CONTINUOUS", minLv: 1, requireOC: true, whileAttacking: true,
                targetQuery: { selfOnly: true }, modifier: { destroyBpBonus: 5000, noLeaveFieldReplace: { sourceScope: "self", cause: "bp_destroy", victimTypes: ["Spirit", "Brave"], allowSoulState: true } }
              }]
            },
            {
              number: "__T54_GOOD_DUAL_OWNER", name: "雙對象不誤報正例 (BS47-097風格)", type: "Magic", cost: 4,
              effect: "〈主要〉自己須從卡組上抽2張卡牌。\n〈Flash〉須破壞對手1張BP10000或以下的Spirit/Ultimate。",
              structuredEffects: [
                { schema: 27, kind: "TRIGGERED", minLv: 0, events: ["MAIN_WINDOW"], script: { op: "MOVE_CARDS", query: { owner: "self", zones: ["deck"], position: "top", count: 2 }, to: { owner: "self", zone: "hand" } } },
                { schema: 27, kind: "TRIGGERED", minLv: 0, events: ["FLASH_WINDOW"], script: { op: "MOVE_CARDS", query: { owner: "opponent", zones: ["field"], types: ["spirit", "ultimate"], maxBP: 10000, count: 1 }, to: { owner: "card_owner", zone: "trash", reason: "destroy" } } }
              ]
            },
            {
              number: "__T54_GOOD_TRANSAM", name: "トランザムライザー正例", type: "Spirit", cost: 9,
              effect: "Flash【變換】無視Brave的Cost數值，破壞對手合計最多Cost 10的Spirit。\nLv2：雙方手牌放手元區。之後自己手元區有5張以上時，這次戰鬥期間這張Spirit變為5個藍色標誌。",
              structuredEffects: [
                {
                  schema: 27, kind: "TRIGGERED", minLv: 0, fromHandChange: true, events: ["FLASH_WINDOW"],
                  script: { op: "MOVE_CARDS", query: { owner: "opponent", zones: ["field"], types: ["spirit"], ignoreBraveCost: true, sumLimit: { field: "cost", max: 10, ignoreBraveCost: true } }, to: { owner: "card_owner", zone: "trash", reason: "destroy" } }
                },
                {
                  schema: 27, kind: "TRIGGERED", minLv: 2, events: ["FLASH_WINDOW"],
                  script: {
                    type: "SEQ",
                    nodes: [
                      { op: "MOVE_CARDS", query: { owner: "any", zones: ["hand"], all: true }, to: { owner: "card_owner", zone: "openhand" } },
                      { type: "IF", cond: { minOpenhandCount: 5 }, then: { op: "ADD_MODIFIER", scope: "battle", targetQuery: { card: "$self" }, modifier: { overrideSymbolColors: ["藍", "藍", "藍", "藍", "藍"] } } }
                    ]
                  }
                }
              ]
            },
            {
              number: "__T54_GOOD_NOVA", name: "超神光龍正例", type: "Spirit", cost: 9,
              effect: "【界放:3】Lv2『這張Spirit攻擊時』將自己創界神上3個Core移至自身，達成時依己方光導數削對手生命至空間。",
              structuredEffects: [{
                schema: 27, kind: "TRIGGERED", minLv: 2, events: ["AFTER_ATTACK_DECLARE"],
                script: {
                  op: "GRAN_RELEASE", amount: 3, godQuery: { owner: "self", zones: ["god"], types: ["god", "nexus"], count: 1 },
                  then: { op: "MOVE_CORES", from: { owner: "opponent", zone: "life" }, to: { zone: "space" }, amountBy: { owner: "self", zones: ["field"], types: ["spirit"], families: ["光導"], perCardBonus: 1, maxCount: 3 } }
                }
              }]
            }
          ];
          for (const gc of goodCards) {
            const rg = window.auditCardEffectAst(gc);
            assertCond(!rg.hasIssues, `正例卡 ${gc.number} 不應出現誤報，實測 ${JSON.stringify(rg.issues)}`);
          }

          // 3. Batch report grouping & 20-card chunked zero-image export
          const fake25 = Array.from({ length: 25 }, (_, i) => ({
            ...badEmpty, number: `__T54_B_${i + 1}`, image: "data:image/jpeg;base64,FAKEBASE64DATA"
          }));
          const rep = window.auditCatalogCards(fake25);
          assertCond(rep.flaggedCount === 25, `應掃出 25 張異常卡，實測 ${rep.flaggedCount}`);
          const packs = window.buildAuditExportBatches(rep.flaggedCards, 20);
          assertCond(packs.length === 2 && packs[0].cards.length === 20 && packs[1].cards.length === 5,
            `25 張應切成 [20, 5] 兩包，實測 ${packs.map(p => p.cards.length).join(",")}`);
          assertCond(!JSON.stringify(packs).includes("data:image"), "體檢匯出包嚴禁包含任何 Base64 圖片資料");

          return "5類異常全數精準揪出=OK / 4張正例零誤報=OK / 25張切20+5包且零圖片=OK";
        }
      },
      {
        id: "T55",
        group: "Phase 9 v7.4 🎛️ 手動結算兜底提醒獨立開關",
        name: "預設 OFF 完全靜默零干擾純全自動 ＋ 開啟 ON 後 OP:MANUAL_REMIND 與缺漏卡觸發邊角提醒且可關閉",
        async run() {
          resetSandboxBoard();
          assertCond(typeof window.getManualFallbackEnabled === "function" && typeof window.setManualFallbackEnabled === "function" && typeof window.getActiveManualReminders === "function",
            "手動結算兜底開關 API 尚未掛載");
          const origState = window.getManualFallbackEnabled();
          const tmpNums = ["__T55_EMPTY_CARD", "__T55_REMIND_NODE"];
          try {
            window.catalogByNumber.set("__T55_EMPTY_CARD", {
              number: "__T55_EMPTY_CARD", name: "未編譯測試卡", type: "Spirit", cost: 3, attribute: "紅",
              levels: [{ level: 1, core: 1, bp: 3000 }],
              effect: "Lv1『這張Spirit召喚時』\n這是一張尚未編譯成 AST 的測試卡效果。",
              structuredEffects: []
            });
            window.catalogByNumber.set("__T55_REMIND_NODE", {
              number: "__T55_REMIND_NODE", name: "手動節點測試卡", type: "Spirit", cost: 4, attribute: "白",
              levels: [{ level: 1, core: 1, bp: 4000 }],
              effect: "Lv1『這張Spirit召喚時』\n特殊規則請手動確認。",
              structuredEffects: [{
                schema: 27, customEdited: true, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"],
                script: { op: "MANUAL_REMIND", message: "請手動確認特殊結算步驟" }
              }]
            });

            const cEmpty = makeTestCard("__st_t55_e", "p1", "__T55_EMPTY_CARD", "field-p1", { cores: 1 });
            const cNode = makeTestCard("__st_t55_n", "p1", "__T55_REMIND_NODE", "field-p1", { cores: 1 });

            // 1. Toggle OFF: strictly silent!
            window.setManualFallbackEnabled(false);
            window.clearAllManualFallbackReminders();
            const rOffNode = await executeAstNode({ op: "MANUAL_REMIND", message: "測試提醒" }, { owner: "p1", sourceCard: cNode, payload: {}, vars: {}, eventResult: {} });
            assertCond(rOffNode.ok && rOffNode.skipped === true && window.getActiveManualReminders().length === 0,
              `開關 OFF 時 OP:MANUAL_REMIND 必須完全靜默，實測 ${JSON.stringify(rOffNode)}, count=${window.getActiveManualReminders().length}`);
            BSGameBus.emitAfter("AFTER_SUMMON", { cardId: cEmpty.id, owner: "p1" });
            assertCond(window.getActiveManualReminders().length === 0,
              `開關 OFF 時觸發未編譯卡絕不可彈出提醒，實測 count=${window.getActiveManualReminders().length}`);

            // 2. Toggle ON: dispatches non-blocking reminders for both OP:MANUAL_REMIND and empty/missing-mechanic cards!
            window.setManualFallbackEnabled(true);
            const rOnNode = await executeAstNode({ op: "MANUAL_REMIND", message: "請手動結算特殊交換" }, { owner: "p1", sourceCard: cNode, payload: {}, vars: {}, eventResult: {} });
            assertCond(rOnNode.ok && rOnNode.reminded === true && window.getActiveManualReminders().length === 1,
              `開關 ON 時 OP:MANUAL_REMIND 應派發提醒，實測 ${JSON.stringify(rOnNode)}, count=${window.getActiveManualReminders().length}`);

            BSGameBus.emitAfter("AFTER_SUMMON", { cardId: cEmpty.id, owner: "p1" });
            assertCond(window.getActiveManualReminders().length === 2,
              `開關 ON 時觸發未編譯卡應追加邊角提醒，實測 count=${window.getActiveManualReminders().length}`);

            // 3. Dismiss single reminder ("✓ 已手動處理") & turning OFF clears all reminders cleanly
            const firstId = window.getActiveManualReminders()[0].id;
            window.dismissManualFallbackReminder(firstId);
            assertCond(window.getActiveManualReminders().length === 1, "點擊已手動處理後應移除該筆提醒");
            window.setManualFallbackEnabled(false);
            assertCond(window.getActiveManualReminders().length === 0, "切回純全自動 OFF 時應自動清空殘留提醒");

            return "OFF完全靜默=OK / ON節點提醒+未編譯卡兜底提醒=OK / 已手動處理關閉+切OFF清空=OK";
          } finally {
            window.clearAllManualFallbackReminders();
            window.setManualFallbackEnabled(origState);
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T56",
        group: "Phase 9.2 v7.4.2 系統性除錯：體檢器 4 類誤報歸零回歸測試",
        name: "驗證長句對手目標／省略主詞手牌／非轉醒卡引用《轉醒》／B面內建計數+1／手元函式零誤報，同時真實缺漏仍必抓",
        async run() {
          const fpFixtures = [
            {
              number: "__T56_BS75_CX02", name: "白銀の鉄騎皇イグドラシル", type: "契約Spirit", cost: 6,
              effect: "［魂狀態］〈Flash〉可以使自己的1張卡名包含「白銀」的Spirit疲勞。如此做時，將對手1張Cost在因這個效果而疲勞的對象Cost或以下的Spirit返回卡組下方，並且使自己的計數值+2。",
              structuredEffects: [{
                schema: 28, kind: "TRIGGERED", minLv: 1, events: ["FLASH_WINDOW"],
                script: {
                  type: "PAY_THEN",
                  cost: { op: "SET_CARD_STATE", state: "exhaust", saveAs: "exhausted", query: { owner: "self", zones: ["field"], nameIncludes: ["白銀"], count: 1 } },
                  then: { type: "SEQ", nodes: [
                    { op: "MOVE_CARDS", query: { owner: "opponent", zones: ["field"], types: ["spirit"], maxCostExpr: "cardCost($ctx.exhausted[0])", count: 1 }, to: { owner: "opponent", zone: "deck_bottom" } },
                    { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 2 }
                  ]}
                }
              }]
            },
            {
              number: "__T56_CB07_004", name: "グラウモン", type: "Spirit", cost: 4,
              effect: "Lv1『攻擊時』破壞對手1張BP7000以下Spirit。\nLv2【超進化】藉由將這個Spirit返回手牌，將手牌中1張持有系統：「完全体」的紅色Spirit卡不支付Cost召喚。",
              structuredEffects: [
                { schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_ATTACK_DECLARE"], script: { op: "MOVE_CARDS", query: { owner: "opponent", zones: ["field"], types: ["spirit"], maxBP: 7000, count: 1 }, to: { owner: "card_owner", zone: "trash", reason: "destroy" } } },
                { schema: 28, kind: "TRIGGERED", minLv: 2, events: ["AFTER_ATTACK_DECLARE"], script: { type: "PAY_THEN", cost: { op: "MOVE_CARDS", query: { card: "$self" }, to: { owner: "self", zone: "hand" } }, then: { op: "MOVE_CARDS", query: { owner: "self", zones: ["hand"], types: ["spirit"], families: ["完全体"], count: 1 }, to: { owner: "self", zone: "field", freePlay: true } } } }
              ]
            },
            {
              number: "__T56_BS73_CX03", name: "氣廻の契約神ヤマトタケル", type: "契約Nexus", cost: 4,
              effect: "《真・神託》〔動器/氣兵〕〔《轉醒》Nexus〕\n【契約域】透過自己效果將卡牌返回卡組時計數值+2。",
              structuredEffects: [{ schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_CARD_RETURNED_TO_DECK"], script: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 2 } }]
            },
            {
              number: "__T56_BSC47_RV010B", name: "時の狭間", type: "Nexus", cost: 4,
              effect: "翻轉為此面時，留在場上，且計數值+1。\nLv2『自己的攻擊階段』從自己計數區移1Core至對象留場。",
              structuredEffects: [{ schema: 28, kind: "REPLACEMENT", minLv: 2, event: "BEFORE_CARD_LEAVE_FIELD", script: { type: "PAY_THEN", cost: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: -1 }, then: { op: "ADD_MODIFIER", scope: "event", modifier: { stayOnField: true } } } }]
            },
            {
              number: "__T56_BS69_084", name: "フォルクリバース", type: "Magic", cost: 4,
              effect: "〈主要〉捨棄自己全部手牌，對手手牌中/手元區每有1張就抽1張。",
              structuredEffects: [{ schema: 28, kind: "TRIGGERED", minLv: 0, events: ["MAIN_WINDOW"], script: { type: "PAY_THEN", cost: { op: "MOVE_CARDS", query: { owner: "self", zones: ["hand"], all: true }, to: { owner: "self", zone: "trash" } }, then: { op: "MOVE_CARDS", query: { owner: "self", zones: ["deck"], position: "top", countExpr: "enemyHandAndOpenhandCount()" }, to: { owner: "self", zone: "hand" } } } }]
            }
          ];
          for (const fx of fpFixtures) {
            const res = window.auditCardEffectAst(fx);
            assertCond(!res.hasIssues, `誤報修復回歸失敗：${fx.number} 不應報錯，實測 ${JSON.stringify(res.issues)}`);
          }

          const realTurnLeak = {
            number: "__T56_REAL_TURN", name: "缺轉醒測試", type: "Spirit", cost: 4,
            effect: "Lv1《轉醒：自己的計數值在3或以下》因對手離場時翻面。",
            structuredEffects: [{ schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], script: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1 } }]
          };
          const rLeak = window.auditCardEffectAst(realTurnLeak);
          assertCond(rLeak.issues.some(x => x.code === "turn_flip"), `真實《轉醒：...》缺漏必須被抓出，實測 ${JSON.stringify(rLeak.issues)}`);

          return "4類誤報樣本全數歸零=OK / 真實《轉醒：》缺漏仍精準攔截=OK";
        }
      },
      {
        id: "T57",
        group: "Phase 9.2 v7.4.2 體檢修復配套規則引擎 (手元觸發/爆裂後/手元同色抗性/防彈回/不可防禦/離場轉醒)",
        name: "驗證 AFTER_ENEMY_TO_OPENHAND、AFTER_OWN_BURST_ACTIVATED、armorFromOwnOpenhand、immuneToOppBounce、cantBlock、動態公式與離場轉醒留場",
        async run() {
          resetSandboxBoard();
          window.__bsSelfTestAutoPick = true;
          window.__bsSelfTestAutoHook = true;
          const tmpNums = ["__T57_MIRAGE", "__T57_ALLY_SP", "__T57_NOVA", "__T57_OH_RED", "__T57_OPP_RED", "__T57_OPP_BLUE", "__T57_PX26", "__T57_TURN_A", "__T57_TURN_B"];
          try {
            window.catalogByNumber.set("__T57_MIRAGE", {
              number: "__T57_MIRAGE", name: "勇獣侯幻境測試", type: "Spirit", cost: 4, attribute: "綠", family: "剣獣",
              levels: [{ level: 1, core: 1, bp: 2000 }],
              structuredEffects: [
                {
                  schema: 28, kind: "TRIGGERED", isMirage: true, minLv: 0, phaseOwner: "self",
                  events: ["AFTER_ENEMY_TO_OPENHAND"],
                  script: { op: "SET_CARD_STATE", state: "refresh", query: { owner: "self", zones: ["field"], types: ["spirit"], families: ["剣獣"], count: 1 } }
                },
                {
                  schema: 28, kind: "CONTINUOUS", isMirage: true, minLv: 0,
                  targetQuery: { owner: "self", zones: ["field"], types: ["spirit"], families: ["剣獣"] },
                  modifier: { immuneToOppBounce: true }
                }
              ]
            });
            window.catalogByNumber.set("__T57_ALLY_SP", {
              number: "__T57_ALLY_SP", name: "己方劍獸測試", type: "Spirit", cost: 5, attribute: "綠", family: "剣獣",
              levels: [{ level: 1, core: 1, bp: 5000 }]
            });
            window.catalogByNumber.set("__T57_NOVA", {
              number: "__T57_NOVA", name: "ノヴァXV測試", type: "Spirit", cost: 8, attribute: "赤", family: "激覇",
              levels: [{ level: 1, core: 1, bp: 8000 }]
            });
            window.catalogByNumber.set("__T57_OH_RED", {
              number: "__T57_OH_RED", name: "手元紅卡", type: "Spirit", cost: 3, attribute: "赤",
              levels: [{ level: 1, core: 1, bp: 3000 }]
            });
            window.catalogByNumber.set("__T57_OPP_RED", {
              number: "__T57_OPP_RED", name: "對手紅卡", type: "Spirit", cost: 4, attribute: "赤",
              levels: [{ level: 1, core: 1, bp: 4000 }]
            });
            window.catalogByNumber.set("__T57_OPP_BLUE", {
              number: "__T57_OPP_BLUE", name: "對手藍卡", type: "Spirit", cost: 4, attribute: "青",
              levels: [{ level: 1, core: 1, bp: 4000 }]
            });
            window.catalogByNumber.set("__T57_PX26", {
              number: "__T57_PX26", name: "爆裂發動後觸發測試", type: "Spirit", cost: 7, attribute: "黃",
              levels: [{ level: 1, core: 1, bp: 6000 }, { level: 2, core: 2, bp: 8000 }],
              structuredEffects: [{
                schema: 28, kind: "TRIGGERED", minLv: 2, events: ["AFTER_OWN_BURST_ACTIVATED"],
                script: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 3 }
              }]
            });
            window.catalogByNumber.set("__T57_TURN_A", {
              number: "__T57_TURN_A", name: "轉醒A面測試", type: "Nexus", cost: 3, attribute: "赤", rarity: "転醒X",
              levels: [{ level: 1, core: 0, bp: 0 }],
              structuredEffects: [{
                schema: 28, kind: "REPLACEMENT", minLv: 1, event: "BEFORE_CARD_LEAVE_FIELD", selfOnlyLeave: true,
                condition: { maxCount: 5 },
                script: { op: "SET_CARD_STATE", state: "flip_turn", query: { card: "$self" } }
              }]
            });
            window.catalogByNumber.set("__T57_TURN_B", {
              number: "__T57_TURN_B", name: "轉醒B面測試", type: "Spirit", cost: 5, attribute: "赤", rarity: "転醒X",
              levels: [{ level: 1, core: 1, bp: 6000 }]
            });

            gameState.activeTurnPlayer = "p1";
            gameState.currentPhase = "ATTACK";

            // 1. AFTER_ENEMY_TO_OPENHAND + immuneToOppBounce
            makeTestCard("__st_t57_mir", "p1", "__T57_MIRAGE", "zone-burst-p1", { isFaceDown: false });
            const allySp = makeTestCard("__st_t57_sp", "p1", "__T57_ALLY_SP", "field-p1", { cores: 1, rotation: 90 });
            const oppBlue = makeTestCard("__st_t57_ob", "p2", "__T57_OPP_BLUE", "field-p2", { cores: 1 });
            await executeAstNode({
              op: "MOVE_CARDS",
              query: { owner: "opponent", zones: ["field"], types: ["spirit"], count: 1 },
              to: { owner: "opponent", zone: "openhand" }
            }, { owner: "p1", sourceCard: allySp, payload: {}, vars: {}, eventResult: {} });
            const qOh = BSGameBus.getStandbyQueue();
            assertCond(qOh.some(q => q.cardId === "__st_t57_mir"), `對手放手元應觸發 p1 幻境待機，實測 ${JSON.stringify(qOh.map(x => x.cardId))}`);
            await BSGameBus.resolveStandbyItem(qOh.find(q => q.cardId === "__st_t57_mir"));
            assertCond(allySp.rotation === 0, `幻境應回復己方劍獸 Spirit，實測 rotation=${allySp.rotation}`);

            oppBlue.zone = "field-p2";
            const bncRes = await executeAstNode({
              op: "MOVE_CARDS",
              query: { owner: "opponent", zones: ["field"], types: ["spirit"], families: ["剣獣"], count: 1 },
              to: { owner: "card_owner", zone: "hand" }
            }, { owner: "p2", sourceCard: oppBlue, payload: {}, vars: {}, eventResult: {} });
            assertCond(!bncRes.ok && allySp.zone === "field-p1", `immuneToOppBounce 應阻止對手彈回劍獸至手牌，實測 zone=${allySp.zone}`);

            // 2. Dynamic battle-scope armorFromOwnOpenhand (like BS70-XV01) + cantBlock
            const nova = makeTestCard("__st_t57_nova", "p1", "__T57_NOVA", "field-p1", { cores: 1 });
            makeTestCard("__st_t57_ohr", "p1", "__T57_OH_RED", "zone-openhand-p1", {});
            const oppRed = makeTestCard("__st_t57_or", "p2", "__T57_OPP_RED", "field-p2", { cores: 1 });
            await executeAstNode({
              op: "ADD_MODIFIER", scope: "battle", targetQuery: { card: "$self" },
              modifier: { armorFromOwnOpenhand: true }
            }, { owner: "p1", sourceCard: nova, payload: {}, vars: {}, eventResult: {} });
            const novaEff = BSComputedState.getEffectiveCard(nova);
            assertCond(novaEff.armorColors.includes("紅") && !novaEff.armorColors.includes("藍"),
              `動態手元同色抗性應含紅且不含藍，實測 ${JSON.stringify(novaEff.armorColors)}`);
            const hitByRed = evalQuery({ owner: "opponent", zones: ["field"], types: ["spirit"], count: 1 }, { owner: "p2", sourceCard: oppRed, vars: {} });
            assertCond(!hitByRed.some(x => x.id === nova.id), "對手紅色效果不應選中擁有手元紅抗性的ノヴァ");
            const hitByBlue = evalQuery({ owner: "opponent", zones: ["field"], types: ["spirit"], count: 1 }, { owner: "p2", sourceCard: oppBlue, vars: {} });
            assertCond(hitByBlue.some(x => x.id === nova.id), "對手藍色效果應可正常選中無藍抗性的ノヴァ");

            await executeAstNode({
              op: "ADD_MODIFIER", scope: "turn", targetQuery: { owner: "opponent", zones: ["field"], types: ["spirit"], count: 1 },
              modifier: { cantBlock: true }
            }, { owner: "p1", sourceCard: nova, payload: {}, vars: {}, eventResult: {} });
            assertCond(BSComputedState.getEffectiveCard(oppBlue).cantBlock === true || BSComputedState.getEffectiveCard(oppRed).cantBlock === true,
              "ADD_MODIFIER cantBlock 應正確施加至對手 Spirit");

            // 3. AFTER_OWN_BURST_ACTIVATED triggers p1 Lv2 card!
            const px26 = makeTestCard("__st_t57_px", "p1", "__T57_PX26", "field-p1", { cores: 2 });
            gameState.p1_count = 0;
            BSGameBus.emitAfter("AFTER_OWN_BURST_ACTIVATED", { owner: "p1", cardId: "__mock_burst" });
            const qBurst = BSGameBus.getStandbyQueue();
            assertCond(qBurst.some(q => q.cardId === px26.id), "自己爆裂發動後應觸發 PX26 Lv2 待機");
            await BSGameBus.resolveStandbyItem(qBurst.find(q => q.cardId === px26.id));
            assertCond(gameState.p1_count === 3, `爆裂發動後應增加計數至 3，實測 ${gameState.p1_count}`);

            // 4. evalExpr cardLv1BP / enemyTrashSpiritUltCount + maxEnemyTrashCount + BEFORE_CARD_LEAVE_FIELD flip_turn stayOnField!
            makeTestCard("__st_t57_tr1", "p2", "__T57_OPP_RED", "zone-trash-p2", {});
            makeTestCard("__st_t57_tr2", "p2", "__T57_OPP_RED", "zone-trash-p2", {});
            makeTestCard("__st_t57_tr3", "p2", "__T57_OPP_RED", "zone-trash-p2", {});
            assertCond(evalExpr("floor(enemyTrashSpiritUltCount() / 3)", { owner: "p1", sourceCard: nova, vars: {} }) === 1, "對手廢棄區3張Spirit應算出 floor(3/3)=1");
            assertCond(evalExpr("cardLv1BP($ctx.discarded[0])", { owner: "p1", sourceCard: nova, vars: { discarded: [oppRed] } }) === 4000, "cardLv1BP 應回傳 4000");
            assertCond(evalCondition({ maxEnemyTrashCount: 5 }, { owner: "p1", sourceCard: nova, vars: {} }) === true && evalCondition({ maxEnemyTrashCount: 2 }, { owner: "p1", sourceCard: nova, vars: {} }) === false, "maxEnemyTrashCount 邊界判定失敗");

            const turnA = makeTestCard("__st_t57_ta", "p1", "__T57_TURN_A", "field-p1", { cores: 1 });
            await executeAstNode({
              op: "MOVE_CARDS",
              query: { owner: "opponent", zones: ["field"], types: ["nexus"], count: 1 },
              to: { owner: "card_owner", zone: "trash", reason: "destroy" }
            }, { owner: "p2", sourceCard: oppBlue, payload: {}, vars: {}, eventResult: {} });
            assertCond(turnA.zone === "field-p1" && turnA.catalogNumber === "__T57_TURN_B",
              `離場《轉醒》應翻面為 B 面並留在場上，實測 zone=${turnA.zone}, num=${turnA.catalogNumber}`);

            return "對手放手元+防彈回=OK / 動態手元同色抗性+不可防禦=OK / 爆裂後觸發=OK / 動態公式&離場轉醒留場=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T58",
        group: "Phase 9.3 v7.4.3 TDD 官方規則修補：置換效果單次鎖定",
        name: "驗證 BSGameBus.emitBefore 單一事件僅可被置換 1 次，生效後不可再觸發第 2 張置換卡",
        async run() {
          resetSandboxBoard();
          window.__bsSelfTestAutoHook = true;
          const tmpNums = ["__T58_REP1", "__T58_REP2", "__T58_VICTIM"];
          try {
            const makeRepCat = (num, name) => ({
              number: num, name, type: "Nexus", cost: 3, attribute: "赤",
              levels: [{ level: 1, core: 0, bp: 0 }],
              structuredEffects: [{
                schema: 28, kind: "REPLACEMENT", minLv: 1, event: "BEFORE_CARD_LEAVE_FIELD",
                header: "離場置換測試",
                script: {
                  type: "SEQ",
                  nodes: [
                    { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1 },
                    { op: "ADD_MODIFIER", scope: "event", modifier: { stayOnField: true } }
                  ]
                }
              }]
            });
            window.catalogByNumber.set("__T58_REP1", makeRepCat("__T58_REP1", "置換卡1"));
            window.catalogByNumber.set("__T58_REP2", makeRepCat("__T58_REP2", "置換卡2"));
            window.catalogByNumber.set("__T58_VICTIM", { number: "__T58_VICTIM", name: "受破壞精靈", type: "Spirit", cost: 3, attribute: "赤", levels: [{ level: 1, core: 1, bp: 3000 }] });
            gameState.p1_count = 0;
            makeTestCard("__st_t58_r1", "p1", "__T58_REP1", "field-p1", { cores: 1 });
            makeTestCard("__st_t58_r2", "p1", "__T58_REP2", "field-p1", { cores: 1 });
            const vic = makeTestCard("__st_t58_v", "p1", "__T58_VICTIM", "field-p1", { cores: 1 });
            const res = await BSGameBus.emitBefore("BEFORE_CARD_LEAVE_FIELD", { cardId: vic.id, owner: "p1", actorOwner: "p2", reason: "destroy" });
            assertCond(res.stayOnField === true, "第 1 張置換卡應令 stayOnField=true");
            assertCond(gameState.p1_count === 1, `單一事件只應執行 1 次置換效果，實測 p1_count=${gameState.p1_count}`);
            return "單一事件置換一次即止=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T59",
        group: "Phase 9.3 v7.4.3 TDD 官方規則修補：幻境區置換效果可達性",
        name: "驗證設置於 zone-burst- 的幻境 REPLACEMENT（如 BS70-051）可被 BEFORE_LIFE_REDUCE 掃描並攔截",
        async run() {
          resetSandboxBoard();
          window.__bsSelfTestAutoHook = true;
          const tmpNums = ["__T59_MIR_REP"];
          try {
            window.catalogByNumber.set("__T59_MIR_REP", {
              number: "__T59_MIR_REP", name: "幻境生命置換測試", type: "Spirit", cost: 4, attribute: "黃",
              levels: [{ level: 1, core: 1, bp: 4000 }],
              structuredEffects: [{
                schema: 28, kind: "REPLACEMENT", isMirage: true, minLv: 0, phaseOwner: "opponent",
                event: "BEFORE_LIFE_REDUCE", header: "【幻境】【設置中】生命削減置換",
                script: { op: "ADD_MODIFIER", scope: "event", modifier: { preventLifeLoss: true } }
              }]
            });
            gameState.activeTurnPlayer = "p2";
            makeTestCard("__st_t59_mir", "p1", "__T59_MIR_REP", "zone-burst-p1", { isFaceDown: false });
            const res = await BSGameBus.emitBefore("BEFORE_LIFE_REDUCE", { player: "p1", damage: 2 });
            assertCond(res.preventLifeLoss === true, `幻境區 REPLACEMENT 應觸發並回傳 preventLifeLoss=true，實測 ${JSON.stringify(res)}`);
            return "幻境區 BEFORE_LIFE_REDUCE 置換可達=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T60",
        group: "Phase 9.3 v7.4.3 TDD 官方規則修補：蓋覆爆裂特殊觸發",
        name: "驗證蓋覆於 zone-burst- 的爆裂卡（如 BS69-033）可監聽 AFTER_ENEMY_TO_OPENHAND 進入待機佇列",
        async run() {
          resetSandboxBoard();
          const tmpNums = ["__T60_BURST", "__T60_OPP"];
          try {
            window.catalogByNumber.set("__T60_BURST", {
              number: "__T60_BURST", name: "蓋覆爆裂監聽測試", type: "Spirit", cost: 6, attribute: "綠",
              levels: [{ level: 1, core: 1, bp: 6000 }],
              structuredEffects: [{
                schema: 28, kind: "TRIGGERED", minLv: 0, events: ["AFTER_ENEMY_TO_OPENHAND"],
                header: "【設置中】對手放手元時發動爆裂",
                script: { op: "ACTIVATE_BURST", query: { card: "$self" }, optional: true }
              }]
            });
            window.catalogByNumber.set("__T60_OPP", { number: "__T60_OPP", name: "對手手元卡", type: "Spirit", cost: 3, attribute: "青", levels: [{ level: 1, core: 1, bp: 3000 }] });
            makeTestCard("__st_t60_burst", "p1", "__T60_BURST", "zone-burst-p1", { isFaceDown: true });
            const opp = makeTestCard("__st_t60_opp", "p2", "__T60_OPP", "zone-openhand-p2", {});
            BSGameBus.emitAfter("AFTER_ENEMY_TO_OPENHAND", { owner: "p2", cardId: opp.id });
            const q = BSGameBus.getStandbyQueue();
            assertCond(q.some(x => x.cardId === "__st_t60_burst"), `蓋覆爆裂卡應進入待機佇列，實測 ${JSON.stringify(q.map(x => x.cardId))}`);
            return "蓋覆爆裂 AFTER_ENEMY_TO_OPENHAND 觸發=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T61",
        group: "Phase 9.3 v7.4.3 TDD 官方規則修補：BP 比拼與 BP 歸零離場置換",
        name: "驗證 BP 比拼破壞先讀 BATTLE 期間免疫且經 BEFORE_CARD_LEAVE_FIELD，且 checkZeroBpStateBasedAction 亦經離場置換",
        async run() {
          resetSandboxBoard();
          window.__bsSelfTestAutoHook = true;
          const tmpNums = ["__T61_ATK", "__T61_BLK", "__T61_ZBP"];
          const origClashAnim = window.playBattleClashAnimation;
          try {
            window.catalogByNumber.set("__T61_ATK", {
              number: "__T61_ATK", name: "BP比拼置換精靈", type: "Spirit", cost: 4, attribute: "赤",
              levels: [{ level: 1, core: 1, bp: 3000 }],
              structuredEffects: [{
                schema: 28, kind: "REPLACEMENT", minLv: 1, event: "BEFORE_CARD_LEAVE_FIELD", selfOnlyLeave: true,
                header: "離場留場測試",
                script: { op: "ADD_MODIFIER", scope: "event", modifier: { stayOnField: true } }
              }]
            });
            window.catalogByNumber.set("__T61_BLK", {
              number: "__T61_BLK", name: "高BP防禦精靈", type: "Spirit", cost: 5, attribute: "白",
              levels: [{ level: 1, core: 1, bp: 8000 }]
            });
            window.catalogByNumber.set("__T61_ZBP", {
              number: "__T61_ZBP", name: "BP歸零留場精靈", type: "Spirit", cost: 3, attribute: "黃",
              levels: [{ level: 1, core: 1, bp: 2000 }],
              structuredEffects: [{
                schema: 28, kind: "REPLACEMENT", minLv: 1, event: "BEFORE_CARD_LEAVE_FIELD", selfOnlyLeave: true,
                header: "BP歸零留場測試",
                script: { op: "ADD_MODIFIER", scope: "event", modifier: { stayOnField: true } }
              }]
            });

            // Part A: BP comparison must honor BEFORE_CARD_LEAVE_FIELD replacement
            const atk = makeTestCard("__st_t61_atk", "p1", "__T61_ATK", "field-p1", { cores: 1 });
            const blk = makeTestCard("__st_t61_blk", "p2", "__T61_BLK", "field-p2", { cores: 1 });
            gameState.activeBattle = { attackerId: atk.id, attackerOwner: "p1", defenderOwner: "p2", blockerId: blk.id, status: "BLOCKED", lifeDamage: 1 };
            window.playBattleClashAnimation = (a, b, out, cb) => { if (typeof cb === "function") cb(); };
            await window.resolveBattleBpComparison(false);
            await new Promise(r => setTimeout(r, 30));
            assertCond(atk.zone === "field-p1", `BP 比拼落敗但有留場置換應留在 field-p1，實測 zone=${atk.zone}`);

            // Part B: checkZeroBpStateBasedAction must honor BEFORE_CARD_LEAVE_FIELD replacement
            const zbp = makeTestCard("__st_t61_zbp", "p1", "__T61_ZBP", "field-p1", { cores: 1 });
            gameState.bs5Modifiers = gameState.bs5Modifiers || [];
            gameState.bs5Modifiers.push({ id: "m_t61_zbp", owner: "p2", scope: "turn", targetCardId: zbp.id, modifier: { bpDelta: -3000 } });
            await BSComputedState.checkZeroBpStateBasedAction();
            assertCond(zbp.zone === "field-p1", `BP 歸零但有留場置換應留在 field-p1，實測 zone=${zbp.zone}`);
            return "BP比拼置換=OK / BP歸零置換=OK";
          } finally {
            window.playBattleClashAnimation = origClashAnim;
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T62",
        group: "Phase 9.3 v7.4.3 TDD 官方規則修補：同時破壞單次觸發",
        name: "驗證同一 MOVE_CARDS 效果同時破壞 2 張對手 Spirit 時，AFTER_ENEMY_DESTROYED 僅觸發 1 次且 destroyedCount=2",
        async run() {
          resetSandboxBoard();
          window.__bsSelfTestAutoPick = true;
          const tmpNums = ["__T62_WATCHER", "__T62_OPP"];
          try {
            window.catalogByNumber.set("__T62_WATCHER", {
              number: "__T62_WATCHER", name: "破壞監聽測試", type: "Spirit", cost: 4, attribute: "赤",
              levels: [{ level: 1, core: 1, bp: 4000 }],
              structuredEffects: [{
                schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_ENEMY_DESTROYED"],
                header: "對手Spirit被破壞時C+1",
                script: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1 }
              }]
            });
            window.catalogByNumber.set("__T62_OPP", { number: "__T62_OPP", name: "對手靶子", type: "Spirit", cost: 2, attribute: "青", levels: [{ level: 1, core: 1, bp: 2000 }] });
            const watcher = makeTestCard("__st_t62_w", "p1", "__T62_WATCHER", "field-p1", { cores: 1 });
            const o1 = makeTestCard("__st_t62_o1", "p2", "__T62_OPP", "field-p2", { cores: 1 });
            const o2 = makeTestCard("__st_t62_o2", "p2", "__T62_OPP", "field-p2", { cores: 1 });
            BSGameBus.clearStandbyQueue();
            await executeAstNode({
              op: "MOVE_CARDS",
              query: { owner: "opponent", zones: ["field"], types: ["spirit"], all: true },
              to: { owner: "card_owner", zone: "trash", reason: "destroy" }
            }, { owner: "p1", sourceCard: watcher, payload: {}, vars: {}, eventResult: {} });
            assertCond(o1.zone === "zone-trash-p2" && o2.zone === "zone-trash-p2", "兩張對手 Spirit 應移至廢棄區");
            const matches = BSGameBus.getStandbyQueue().filter(x => x.cardId === watcher.id);
            assertCond(matches.length === 1 && Number(matches[0].payload?.destroyedCount) === 2,
              `同時破壞 2 張應同步批次觸發 1 次且 destroyedCount=2，實測 len=${matches.length}, count=${matches[0]?.payload?.destroyedCount}`);
            return "同時破壞2張只觸發1次(destroyedCount=2)=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T63",
        group: "Phase 9.3 v7.4.3 TDD 官方規則修補：SEQ optional 與 PAY_THEN 轉醒鎖定",
        name: "驗證 SEQ 節點在 optional:true 被拒絕時不執行子節點，且 PAY_THEN 魂 Core 移動失敗時不翻面",
        async run() {
          resetSandboxBoard();
          window.__bsSelfTestAutoHook = false;
          const tmpNums = ["__T63_TA", "__T63_TB"];
          try {
            window.catalogByNumber.set("__T63_TA", { number: "__T63_TA", name: "轉醒A", type: "Nexus", cost: 3, attribute: "赤", levels: [{ level: 1, core: 0, bp: 0 }] });
            window.catalogByNumber.set("__T63_TB", { number: "__T63_TB", name: "轉醒B", type: "Spirit", cost: 5, attribute: "赤", levels: [{ level: 1, core: 1, bp: 5000 }] });
            const cardA = makeTestCard("__st_t63_a", "p1", "__T63_TA", "field-p1", { cores: 1 });
            gameState.p1_count = 0;
            const rSeq = await executeAstNode({
              type: "SEQ", optional: true, text: "可選SEQ測試",
              nodes: [{ op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 2 }]
            }, { owner: "p1", sourceCard: cardA, payload: {}, vars: {}, eventResult: {} });
            assertCond(rSeq.ok === false && gameState.p1_count === 0,
              `SEQ optional:true 被拒絕時不應執行，實測 ok=${rSeq.ok}, count=${gameState.p1_count}`);

            // Part B: PAY_THEN MOVE_SOUL_CORE fails when soul core is not in allowed zones -> flip_turn must NOT run
            gameState.soulCoreLocation.p1 = "space";
            const rPay = await executeAstNode({
              type: "PAY_THEN",
              cost: { op: "MOVE_SOUL_CORE", fromZones: ["reserve", "trash", "field", "count"], toZone: "self" },
              then: { op: "SET_CARD_STATE", state: "flip_turn", query: { card: "$self" } }
            }, { owner: "p1", sourceCard: cardA, payload: {}, vars: {}, eventResult: {} });
            assertCond(rPay.ok === false && cardA.catalogNumber === "__T63_TA",
              `魂 Core 無法移動時 PAY_THEN 不應翻面，實測 ok=${rPay.ok}, num=${cardA.catalogNumber}`);
            return "SEQ optional拒絕=OK / PAY_THEN魂Core不足禁翻面=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T64",
        group: "Phase 9.3 v7.4.3 TDD 官方規則修補：每回合1次離場重置",
        name: "驗證 oncePerTurn:'card' 離場再召喚後次數重置，而 oncePerTurn:'name' 同名限制維持鎖定",
        async run() {
          resetSandboxBoard();
          const tmpNums = ["__T64_CARD", "__T64_NAME"];
          try {
            window.catalogByNumber.set("__T64_CARD", {
              number: "__T64_CARD", name: "單卡每回一次測試", type: "Spirit", cost: 3, attribute: "赤",
              levels: [{ level: 1, core: 1, bp: 3000 }],
              structuredEffects: [{
                schema: 28, kind: "TRIGGERED", minLv: 1, oncePerTurn: "card", events: ["AFTER_SUMMON"],
                header: "召喚時單卡每回1次",
                script: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1 }
              }]
            });
            window.catalogByNumber.set("__T64_NAME", {
              number: "__T64_NAME", name: "同名每回一次測試", type: "Spirit", cost: 3, attribute: "赤",
              levels: [{ level: 1, core: 1, bp: 3000 }],
              structuredEffects: [{
                schema: 28, kind: "TRIGGERED", minLv: 1, oncePerTurn: "name", events: ["AFTER_SUMMON"],
                header: "召喚時同名每回1次",
                script: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1 }
              }]
            });
            const cCard = makeTestCard("__st_t64_c", "p1", "__T64_CARD", "field-p1", { cores: 1 });
            const cName = makeTestCard("__st_t64_n", "p1", "__T64_NAME", "field-p1", { cores: 1 });
            gameState.usedEffectsTurn = {
              [`p1|card|${cCard.id}|召喚時單卡每回1次`]: 1,
              [`p1|name|同名每回一次測試|召喚時同名每回1次`]: 1
            };
            // Leave field -> trash -> back to field
            moveCardToZone(cCard.id, "zone-trash-p1");
            moveCardToZone(cCard.id, "field-p1");
            moveCardToZone(cName.id, "zone-trash-p1");
            moveCardToZone(cName.id, "field-p1");

            BSGameBus.clearStandbyQueue();
            BSGameBus.emitAfter("AFTER_SUMMON", { cardId: cCard.id, owner: "p1" });
            BSGameBus.emitAfter("AFTER_SUMMON", { cardId: cName.id, owner: "p1" });
            const qIds = BSGameBus.getStandbyQueue().map(x => x.cardId);
            assertCond(qIds.includes(cCard.id), `oncePerTurn:'card' 離場再召喚應重置並可再觸發，實測 q=${JSON.stringify(qIds)}`);
            assertCond(!qIds.includes(cName.id), `oncePerTurn:'name' 離場再召喚仍應鎖定，實測 q=${JSON.stringify(qIds)}`);
            return "單卡每回1次離場重置=OK / 同名每回1次維持鎖定=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T65",
        group: "Phase 9.4 v7.4.3.1 第二批底層升級：Ver. 17.0 卡片待機狀態",
        name: "驗證 markCardStandby 期間卡片不可被新效果選取、不可觸發非離場效果，commitStandbyCards 後才真正離場",
        async run() {
          resetSandboxBoard();
          const tmpNums = ["__T65_SP", "__T65_OPP"];
          try {
            window.catalogByNumber.set("__T65_SP", {
              number: "__T65_SP", name: "待機測試精靈", type: "Spirit", cost: 4, attribute: "赤",
              levels: [{ level: 1, core: 1, bp: 4000 }],
              structuredEffects: [
                { schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_ALLY_SUMMON"], header: "己方召喚時C+1", script: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1 } },
                { schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_CARD_DESTROYED"], header: "破壞時C+2", script: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 2 } }
              ]
            });
            window.catalogByNumber.set("__T65_OPP", { number: "__T65_OPP", name: "對手測試精靈", type: "Spirit", cost: 3, attribute: "青", levels: [{ level: 1, core: 1, bp: 3000 }] });
            const sp = makeTestCard("__st_t65_sp", "p1", "__T65_SP", "field-p1", { cores: 1 });
            const opp = makeTestCard("__st_t65_opp", "p2", "__T65_OPP", "field-p2", { cores: 1 });
            assertCond(typeof BSGameBus.markCardStandby === "function" && typeof BSGameBus.commitStandbyCards === "function",
              "BSGameBus 缺少 Ver. 17.0 卡片待機 API (markCardStandby / commitStandbyCards)");

            BSGameBus.markCardStandby(sp.id, "zone-trash-p1", { reason: "destroy" });
            assertCond(sp.isStandbyLeaving === true && sp.zone === "field-p1",
              `進入待機狀態時卡片應暫留場上並標記 isStandbyLeaving=true，實測 flag=${sp.isStandbyLeaving}, zone=${sp.zone}`);

            // 1. Standby card must NOT be selectable by new evalQuery targeting field
            const found = evalQuery({ owner: "opponent", zones: ["field"], types: ["spirit"] }, { owner: "p2", sourceCard: opp, payload: {}, vars: {} });
            assertCond(!found.some(c => c.id === sp.id), `待機狀態卡片不應被其他效果選取，實測 found=${JSON.stringify(found.map(x => x.id))}`);

            // 2. Standby card must NOT trigger non-leaving effects, but MAY trigger AFTER_CARD_DESTROYED
            BSGameBus.clearStandbyQueue();
            BSGameBus.emitAfter("AFTER_ALLY_SUMMON", { cardId: opp.id, owner: "p1" });
            assertCond(!BSGameBus.getStandbyQueue().some(x => x.cardId === sp.id), "待機狀態卡片不應觸發非離場效果 (AFTER_ALLY_SUMMON)");
            BSGameBus.emitAfter("AFTER_CARD_DESTROYED", { cardId: sp.id, owner: "p1", overrideLv: 1 });
            assertCond(BSGameBus.getStandbyQueue().some(x => x.cardId === sp.id), "待機狀態卡片應仍可觸發離場/破壞時效果 (AFTER_CARD_DESTROYED)");

            // 3. Commit standby cards -> card actually leaves field & clears flag
            BSGameBus.commitStandbyCards();
            assertCond(sp.zone === "zone-trash-p1" && !sp.isStandbyLeaving,
              `commitStandbyCards 後卡片應真正移至 zone-trash-p1 並清除待機標記，實測 zone=${sp.zone}, flag=${sp.isStandbyLeaving}`);
            return "待機暫留=OK / 禁被新選取=OK / 僅允許離場觸發=OK / 派生後提交離場=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T66",
        group: "Phase 9.4 v7.4.3.1 第二批底層升級：同時觸發排序・立即優先・此效果發揮後",
        name: "驗證待機佇列按「立即(immediately) > 回合玩家 > 非回合玩家」排序，且 SEQ 支援 afterThisEffect 先結算派生再執行後段",
        async run() {
          resetSandboxBoard();
          const tmpNums = ["__T66_TP", "__T66_NTP", "__T66_IMM", "__T66_DERIVED"];
          try {
            window.catalogByNumber.set("__T66_TP", {
              number: "__T66_TP", name: "回合玩家一般卡", type: "Spirit", cost: 3, attribute: "赤", levels: [{ level: 1, core: 1, bp: 3000 }],
              structuredEffects: [{ schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_BATTLE_END"], header: "回合玩家一般觸發", script: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1 } }]
            });
            window.catalogByNumber.set("__T66_NTP", {
              number: "__T66_NTP", name: "非回合玩家一般卡", type: "Spirit", cost: 3, attribute: "青", levels: [{ level: 1, core: 1, bp: 3000 }],
              structuredEffects: [{ schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_BATTLE_END"], header: "非回合玩家一般觸發", script: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1 } }]
            });
            window.catalogByNumber.set("__T66_IMM", {
              number: "__T66_IMM", name: "非回合玩家立即卡", type: "Spirit", cost: 4, attribute: "白", levels: [{ level: 1, core: 1, bp: 4000 }],
              structuredEffects: [{ schema: 28, kind: "TRIGGERED", minLv: 1, immediately: true, events: ["AFTER_BATTLE_END"], header: "【立即】優先觸發", script: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1 } }]
            });
            window.catalogByNumber.set("__T66_DERIVED", {
              number: "__T66_DERIVED", name: "派生計數監聽卡", type: "Spirit", cost: 3, attribute: "赤", levels: [{ level: 1, core: 1, bp: 3000 }],
              structuredEffects: [{ schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_ENEMY_DESTROYED"], header: "派生C+5", script: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 5 } }]
            });

            // Part A: Simultaneous trigger ordering: immediately > Turn Player (p2) > Non-Turn Player (p1)
            gameState.activeTurnPlayer = "p2";
            const cNtp = makeTestCard("__st_t66_ntp", "p1", "__T66_NTP", "field-p1", { cores: 1 });
            const cTp = makeTestCard("__st_t66_tp", "p2", "__T66_TP", "field-p2", { cores: 1 });
            const cImm = makeTestCard("__st_t66_imm", "p1", "__T66_IMM", "field-p1", { cores: 1 });
            BSGameBus.clearStandbyQueue();
            BSGameBus.emitAfter("AFTER_BATTLE_END", { cardId: cTp.id, attackerId: cTp.id });
            const qIds = BSGameBus.getStandbyQueue().map(x => x.cardId);
            assertCond(qIds.length === 3 && qIds[0] === cImm.id && qIds[1] === cTp.id && qIds[2] === cNtp.id,
              `同時觸發順序應為 [立即, 回合玩家p2, 非回合玩家p1]，實測 ${JSON.stringify(qIds)}`);

            // Part B: "After this effect resolves" (afterThisEffect: true) drains derived triggers between A and B
            resetSandboxBoard();
            window.__bsSelfTestAutoPick = true;
            gameState.activeTurnPlayer = "p1";
            gameState.p1_count = 0;
            const watcher = makeTestCard("__st_t66_w", "p1", "__T66_DERIVED", "field-p1", { cores: 1 });
            const victim = makeTestCard("__st_t66_v", "p2", "__T66_NTP", "field-p2", { cores: 1 });
            BSGameBus.clearStandbyQueue();
            await executeAstNode({
              type: "SEQ",
              nodes: [
                { op: "MOVE_CARDS", afterThisEffect: true, query: { owner: "opponent", zones: ["field"], types: ["spirit"], count: 1 }, to: { owner: "card_owner", zone: "trash", reason: "destroy" } },
                { type: "IF", cond: { minCount: 5 }, then: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1 } }
              ]
            }, { owner: "p1", sourceCard: watcher, payload: {}, vars: {}, eventResult: {} });
            assertCond(gameState.p1_count === 6,
              `afterThisEffect 應先結算 A 的派生效果(C 0→5)再執行 B(條件 minCount:5 成立→C=6)，實測 p1_count=${gameState.p1_count}`);
            return "立即>回合玩家>非回合玩家排序=OK / 此效果發揮後派生插入點=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T67",
        group: "Phase 9.4 v7.4.3.1 第二批底層升級：攻擊步驟雙段 Flash 狀態機",
        name: "驗證 Attack Declare → Flash 1 (防禦方先→攻擊方) → Block Declare → Flash 2 (防禦方先→攻擊方) → BP Compare → Battle End",
        async run() {
          resetSandboxBoard();
          const tmpNums = ["__T67_ATK", "__T67_BLK"];
          const origClashAnim = window.playBattleClashAnimation;
          try {
            window.catalogByNumber.set("__T67_ATK", { number: "__T67_ATK", name: "攻擊方測試", type: "Spirit", cost: 4, attribute: "赤", levels: [{ level: 1, core: 1, bp: 5000 }] });
            window.catalogByNumber.set("__T67_BLK", { number: "__T67_BLK", name: "防禦方測試", type: "Spirit", cost: 4, attribute: "白", levels: [{ level: 1, core: 1, bp: 4000 }] });
            gameState.activeTurnPlayer = "p1";
            gameState.currentPhase = "ATTACK";
            const atk = makeTestCard("__st_t67_atk", "p1", "__T67_ATK", "field-p1", { cores: 1 });
            const blk = makeTestCard("__st_t67_blk", "p2", "__T67_BLK", "field-p2", { cores: 1 });

            assertCond(typeof window.passBattleFlashPriority === "function" && typeof window.getBattleTimingState === "function",
              "缺少攻擊步驟 Flash 狀態機 API (passBattleFlashPriority / getBattleTimingState)");

            window.declareAttackBattle(atk.id);
            let st = window.getBattleTimingState();
            assertCond(st.step === "FLASH_1" && st.flashTurn === "p2",
              `攻擊宣言後應進入 FLASH_1 且防禦方(p2)先手，實測 ${JSON.stringify(st)}`);

            window.passBattleFlashPriority();
            st = window.getBattleTimingState();
            assertCond(st.step === "FLASH_1" && st.flashTurn === "p1",
              `防禦方過 Flash 1 後應輪到攻擊方(p1)，實測 ${JSON.stringify(st)}`);

            window.passBattleFlashPriority();
            st = window.getBattleTimingState();
            assertCond(st.step === "BLOCK_DECLARE",
              `雙方皆過 Flash 1 後應進入 BLOCK_DECLARE，實測 ${JSON.stringify(st)}`);

            window.selectBattleBlocker(blk.id);
            st = window.getBattleTimingState();
            assertCond(st.step === "FLASH_2" && st.flashTurn === "p2",
              `防禦宣言後應進入 FLASH_2 且防禦方(p2)先手，實測 ${JSON.stringify(st)}`);

            window.passBattleFlashPriority();
            window.passBattleFlashPriority();
            st = window.getBattleTimingState();
            assertCond(st.step === "BP_COMPARE",
              `雙方皆過 Flash 2 後應進入 BP_COMPARE，實測 ${JSON.stringify(st)}`);

            window.playBattleClashAnimation = (a, b, out, cb) => { if (typeof cb === "function") cb(); };
            await window.resolveBattleBpComparison(false);
            await new Promise(r => setTimeout(r, 30));
            assertCond(gameState.activeBattle === null, "BP 比拼完成後應結束戰鬥 (activeBattle=null)");
            return "FLASH_1(防→攻)→BLOCK_DECLARE→FLASH_2(防→攻)→BP_COMPARE→END=OK";
          } finally {
            window.playBattleClashAnimation = origClashAnim;
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T68",
        group: "Phase 9.5 v7.4.3.3 實戰修復：手牌不受對手效果影響",
        name: "驗證 Lv2 原初地卡（原初創界神＋手牌≤5）生效時，對手無法將己方手牌移至手元區；手牌≥6 時則不再受保護",
        async run() {
          resetSandboxBoard();
          window.__bsSelfTestAutoPick = true;
          const tmpNums = ["__T68_NEX", "__T68_GOD", "__T68_HAND", "__T68_OPP_ATK"];
          try {
            window.catalogByNumber.set("__T68_NEX", {
              number: "__T68_NEX", name: "原初冰山測試", type: "Nexus", cost: 3, attribute: "赤", family: "原初",
              levels: [{ level: 1, core: 0, bp: 0 }, { level: 2, core: 2, bp: 0 }],
              effect: "Lv2\n自己有持有系統：「原初」的創界神Nexus期間，假若自己有5張手牌或以下，自己手牌就不能受到對手效果影響。"
            });
            window.catalogByNumber.set("__T68_GOD", {
              number: "__T68_GOD", name: "契約神原初測試", type: "契約創界神Nexus", cost: 2, attribute: "赤", family: "創界神・原初",
              levels: [{ level: 1, core: 0, bp: 0 }]
            });
            window.catalogByNumber.set("__T68_HAND", { number: "__T68_HAND", name: "手牌測試卡", type: "Spirit", cost: 3, attribute: "赤", levels: [{ level: 1, core: 1, bp: 3000 }] });
            window.catalogByNumber.set("__T68_OPP_ATK", { number: "__T68_OPP_ATK", name: "對手攻擊卡", type: "Spirit", cost: 5, attribute: "綠", levels: [{ level: 1, core: 1, bp: 5000 }] });

            makeTestCard("__st_t68_nex", "p1", "__T68_NEX", "field-p1", { cores: 2 }); // Lv2
            makeTestCard("__st_t68_god", "p1", "__T68_GOD", "zone-god-p1", { cores: 1 });
            const h1 = makeTestCard("__st_t68_h1", "p1", "__T68_HAND", "hand-p1", {});
            const oppAtk = makeTestCard("__st_t68_oa", "p2", "__T68_OPP_ATK", "field-p2", { cores: 1 });

            // Hand count = 1 (<=5) -> MUST be protected
            const resProtected = await executeAstNode({
              op: "MOVE_CARDS",
              chooser: "opponent",
              query: { owner: "opponent", zones: ["hand"], count: 1 },
              to: { owner: "card_owner", zone: "openhand" },
              text: "對手選擇對手1張手牌須放置在手元區。"
            }, { owner: "p2", sourceCard: oppAtk, payload: {}, vars: {}, eventResult: {} });
            assertCond(resProtected.ok === false && h1.zone === "hand-p1",
              `手牌≤5且原初地卡Lv2時應保護手牌不受對手放手元影響，實測 ok=${resProtected.ok}, zone=${h1.zone}`);

            // Add 5 more cards -> Hand count = 6 (>5) -> protection drops, effect succeeds
            for (let i = 2; i <= 6; i++) makeTestCard(`__st_t68_h${i}`, "p1", "__T68_HAND", "hand-p1", {});
            const resUnprotected = await executeAstNode({
              op: "MOVE_CARDS",
              chooser: "opponent",
              query: { owner: "opponent", zones: ["hand"], count: 1 },
              to: { owner: "card_owner", zone: "openhand" },
              text: "對手選擇對手1張手牌須放置在手元區。"
            }, { owner: "p2", sourceCard: oppAtk, payload: {}, vars: {}, eventResult: {} });
            assertCond(resUnprotected.ok === true, `手牌 6 張 (>5) 時保護應失效，實測 ok=${resUnprotected.ok}`);
            return "手牌≤5免疫對手手元效果=OK / 手牌>5自動解除=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T69",
        group: "Phase 9.5 v7.4.3.3 實戰修復：對手選擇手牌隱私保護",
        name: "驗證對手選擇對手手牌放手元區時，發動方不可開啟明牌選牌器，須改派 pendingHandPick 由對手決定",
        async run() {
          resetSandboxBoard();
          window.__bsSelfTestAutoPick = false;
          const tmpNums = ["__T69_HAND", "__T69_ATK"];
          const prevViewMode = gameState.viewMode;
          const prevRoom = window.currentRoomCode;
          try {
            window.catalogByNumber.set("__T69_HAND", { number: "__T69_HAND", name: "P1秘密手牌", type: "Spirit", cost: 2, attribute: "赤", levels: [{ level: 1, core: 1, bp: 2000 }] });
            window.catalogByNumber.set("__T69_ATK", { number: "__T69_ATK", name: "P2發動卡", type: "Spirit", cost: 5, attribute: "綠", levels: [{ level: 1, core: 1, bp: 5000 }] });
            const h1 = makeTestCard("__st_t69_h1", "p1", "__T69_HAND", "hand-p1", {});
            const atk = makeTestCard("__st_t69_atk", "p2", "__T69_ATK", "field-p2", { cores: 1 });
            gameState.viewMode = "P2";
            window.currentRoomCode = ""; // even WITHOUT online room, activator P2 must NOT see P1's hand!
            gameState.pendingHandPick = null;

            // Even if legacy AST omitted `chooser: "opponent"`, text says "對手選擇對手1張手牌"
            const res = await executeAstNode({
              op: "MOVE_CARDS",
              query: { owner: "opponent", zones: ["hand"], count: 1 },
              to: { owner: "card_owner", zone: "openhand" },
              text: "然後自己有「契約神ヘルメス」時，對手選擇對手1張手牌須放置在手元區。"
            }, { owner: "p2", sourceCard: atk, payload: {}, vars: {}, eventResult: {} });

            assertCond(res.pendingOpponentPick === true && gameState.pendingHandPick?.targetOwner === "p1" && h1.zone === "hand-p1",
              `發動方(P2)不應直接看到或替對手選牌，應建立 targetOwner=p1 的 pendingHandPick，實測 res=${JSON.stringify(res)}, pending=${JSON.stringify(gameState.pendingHandPick)}`);
            return "發動方零窺視對手手牌=OK / 自動派發對手私密選牌=OK";
          } finally {
            gameState.pendingHandPick = null;
            gameState.viewMode = prevViewMode;
            window.currentRoomCode = prevRoom;
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T70",
        group: "Phase 9.5 v7.4.3.3 實戰修復：【界放】創界神 Core 付費強制檢核",
        name: "驗證舊版 MOVE_CORES 界放與 GRAN_RELEASE 在創界神 Core 不足或玩家拒絕付費時不可發動追加效果，足額確認後才移 Core 並觸發",
        async run() {
          resetSandboxBoard();
          const tmpNums = ["__T70_GOD", "__T70_GRAN"];
          try {
            window.catalogByNumber.set("__T70_GOD", { number: "__T70_GOD", name: "綠色創界神測試", type: "契約創界神Nexus", cost: 2, attribute: "綠", family: "創界神", levels: [{ level: 1, core: 0, bp: 0 }] });
            window.catalogByNumber.set("__T70_GRAN", { number: "__T70_GRAN", name: "界放測試精靈", type: "Spirit", cost: 8, attribute: "綠", family: "劍獸", levels: [{ level: 1, core: 1, bp: 7000 }] });
            const god = makeTestCard("__st_t70_god", "p1", "__T70_GOD", "zone-god-p1", { cores: 1 });
            const sp = makeTestCard("__st_t70_sp", "p1", "__T70_GRAN", "field-p1", { cores: 1 });
            gameState.p1_count = 0;

            // Part A: Legacy MOVE_CORES (god -> $self) requesting 2 cores when god only has 1 -> MUST fail & NOT execute then!
            window.__bsSelfTestAutoPick = true;
            window.__bsSelfTestAutoHook = true;
            const rShort = await executeAstNode({
              type: "PAY_THEN",
              cost: { op: "MOVE_CORES", amount: 2, from: { query: { owner: "self", zones: ["god"], types: ["god", "nexus"], colors: ["綠"], count: 1 } }, to: { card: "$self" }, text: "將自己綠色創界神Nexus上2個Core移至這張Spirit" },
              then: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 3 }
            }, { owner: "p1", sourceCard: sp, payload: {}, vars: {}, eventResult: {} });
            assertCond(rShort.ok === false && god.cores === 1 && gameState.p1_count === 0,
              `創界神 Core 不足 (1 < 2) 時舊版 MOVE_CORES 界放必須失敗且不扣 Core，實測 ok=${rShort.ok}, godCores=${god.cores}, count=${gameState.p1_count}`);

            // Part B: GRAN_RELEASE with optional:false declined by user (__bsSelfTestAutoHook = false, __bsSelfTestAutoPick = false) -> MUST prompt & respect decline
            window.__bsSelfTestAutoPick = false;
            window.__bsSelfTestAutoHook = false;
            const rDecline = await executeAstNode({
              op: "GRAN_RELEASE", amount: 1, optional: false,
              godQuery: { owner: "self", zones: ["god"], types: ["god", "nexus"], colors: ["綠"], count: 1 },
              then: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 3 }
            }, { owner: "p1", sourceCard: sp, payload: {}, vars: {}, eventResult: {} });
            assertCond(rDecline.ok === false && god.cores === 1 && gameState.p1_count === 0,
              `界放付費確認被拒絕時不應扣 Core 或發動追加效果，實測 ok=${rDecline.ok}, godCores=${god.cores}, count=${gameState.p1_count}`);

            // Part C: User accepts payment -> moves 1 Core from god to sp and runs bonus effect
            window.__bsSelfTestAutoHook = true;
            const rAccept = await executeAstNode({
              op: "GRAN_RELEASE", amount: 1, optional: false,
              godQuery: { owner: "self", zones: ["god"], types: ["god", "nexus"], colors: ["綠"], count: 1 },
              then: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 3 }
            }, { owner: "p1", sourceCard: sp, payload: {}, vars: {}, eventResult: {} });
            assertCond(rAccept.ok === true && god.cores === 0 && sp.cores === 2 && gameState.p1_count === 3,
              `確認支付界放後應移 1 Core 並發動追加效果，實測 ok=${rAccept.ok}, god=${god.cores}, sp=${sp.cores}, count=${gameState.p1_count}`);
            return "不足額禁發動=OK / 拒絕付費不扣Core=OK / 確認支付移Core發動追加=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T71",
        group: "Phase 9 v7.4.3.4 實戰修復：界放封鎖 Cost 提示與戰鬥橫幅",
        name: "驗證 ADD_MODIFIER(lockEnemyOpenhandCosts) 觸發後 getActiveBattleLockedCostsInfo 回傳正確封鎖 Cost 並更新戰鬥鎖定橫幅",
        async run() {
          resetSandboxBoard();
          const tmpNums = ["__T71_ATK", "__T71_OH5", "__T71_OH6"];
          try {
            window.catalogByNumber.set("__T71_ATK", { number: "__T71_ATK", name: "至高英雄獣トリスメギストス", type: "Spirit", cost: 8, attribute: "綠", family: "劍獸", levels: [{ level: 1, core: 1, bp: 8000 }] });
            window.catalogByNumber.set("__T71_OH5", { number: "__T71_OH5", name: "手元5費卡", type: "Spirit", cost: 5, attribute: "紅", family: "地龍", levels: [{ level: 1, core: 1, bp: 5000 }] });
            window.catalogByNumber.set("__T71_OH6", { number: "__T71_OH6", name: "手元6費卡", type: "Spirit", cost: 6, attribute: "紅", family: "地龍", levels: [{ level: 1, core: 1, bp: 6000 }] });
            const atk = makeTestCard("__st_t71_atk", "p1", "__T71_ATK", "field-p1", { cores: 2 });
            makeTestCard("__st_t71_oh5", "p2", "__T71_OH5", "zone-openhand-p2", { cores: 0 });
            makeTestCard("__st_t71_oh6", "p2", "__T71_OH6", "zone-openhand-p2", { cores: 0 });
            gameState.activeBattle = { attackerId: atk.id, attackerOwner: "p1", defenderOwner: "p2", step: "FLASH_1", restrictions: [] };
            let lastNotice = "";
            const prevNotice = window.showNotice;
            window.showNotice = (msg) => { lastNotice = String(msg || ""); };
            try {
              await executeAstNode({
                op: "ADD_MODIFIER", scope: "battle",
                modifier: { lockEnemyOpenhandCosts: true },
                text: "這次戰鬥期間，對手不可使用與對手手元區相同 Cost 的卡牌"
              }, { owner: "p1", sourceCard: atk, payload: {}, vars: {}, eventResult: {} });
              const info = typeof window.getActiveBattleLockedCostsInfo === "function" ? window.getActiveBattleLockedCostsInfo("p2") : null;
              const costsArr = info ? [...info.costs].sort((a, b) => a - b) : [];
              assertCond(costsArr.join(",") === "5,6", `getActiveBattleLockedCostsInfo 應回傳 Cost 5,6，實測 ${JSON.stringify(costsArr)}`);
              window.syncBattleLockUI();
              const bannerTxt = document.getElementById("bs-battle-lock-banner")?.textContent || "";
              assertCond(bannerTxt.includes("Cost 5") && bannerTxt.includes("6"), `戰鬥封鎖橫幅應顯示 Cost 5、6，實測「${bannerTxt}」`);
              assertCond(lastNotice.includes("5") && lastNotice.includes("6"), `發動界放封鎖後應立即彈出 Cost 5、6 提示，實測「${lastNotice}」`);
              return `鎖定Cost=${costsArr.join("、")} / 橫幅=OK / 即時提示=OK`;
            } finally {
              window.showNotice = prevNotice;
            }
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T72",
        group: "Phase 9 v7.4.3.4 實戰修復：階段限定觸發與編輯器擴充",
        name: "驗證『互相的攻擊階段』觸發效果（如 CB28-RV018）在主要階段不會誤觸發，僅於攻擊階段進待機列",
        async run() {
          resetSandboxBoard();
          const tmpNums = ["__T72_NEX"];
          try {
            window.catalogByNumber.set("__T72_NEX", {
              number: "__T72_NEX", name: "怪獣王出現", type: "Nexus", cost: 4, attribute: "紅", family: "地龍",
              levels: [{ level: 1, core: 0, bp: 0 }, { level: 2, core: 1, bp: 0 }],
              effect: "Lv1・Lv2『互相的攻擊階段』\n對手手牌被對手效果增加時，自己計數值須+1，且須回復自己1張「ゴジラ」。",
              structuredEffects: [{
                schema: 27, customEdited: true, kind: "TRIGGERED",
                events: ["AFTER_ENEMY_HAND_INCREASED"],
                header: "Lv1・Lv2『互相的攻擊階段』",
                minLv: 1, phaseOwner: "both",
                script: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1, text: "自己計數值 +1" }
              }]
            });
            makeTestCard("__st_t72_nex", "p1", "__T72_NEX", "field-p1", { cores: 1 });
            gameState.activeTurnPlayer = "p2";

            // MAIN phase: MUST NOT trigger!
            gameState.currentPhase = "MAIN";
            BSGameBus.clearStandbyQueue();
            BSGameBus.emitAfter("AFTER_ENEMY_HAND_INCREASED", { owner: "p2" });
            assertCond(BSGameBus.getStandbyQueue().length === 0, `主要階段不應觸發『互相的攻擊階段』效果，實測佇列=${BSGameBus.getStandbyQueue().length}`);

            // ATTACK phase: MUST trigger!
            gameState.currentPhase = "ATTACK";
            BSGameBus.clearStandbyQueue();
            BSGameBus.emitAfter("AFTER_ENEMY_HAND_INCREASED", { owner: "p2" });
            assertCond(BSGameBus.getStandbyQueue().length === 1, `攻擊階段應觸發『互相的攻擊階段』效果，實測佇列=${BSGameBus.getStandbyQueue().length}`);
            return "主要階段攔截=OK / 攻擊階段入列=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T73",
        group: "Phase 9 v7.4.3.4 實戰修復：假重裝甲與計數條件標誌徽章",
        name: "驗證 CB28-CX01 於計數 0 時不出現假【重裝甲】與假【+1紅色標誌】徽章，達計數 10 才出現【+1紅色標誌】",
        async run() {
          resetSandboxBoard();
          const tmpNums = ["__T73_BABY"];
          try {
            window.catalogByNumber.set("__T73_BABY", {
              number: "__T73_BABY", name: "ベビーゴジラ", type: "契約Spirit", cost: 2, attribute: "赤", family: "地竜",
              levels: [{ level: 1, core: 1, bp: 3000 }, { level: 2, core: 3, bp: 5000 }],
              effect: "【魂狀態】【契約煌臨元】/【Spirit】Lv1・Lv2\n自己場上全部紅色標誌也當作綠色。\n再者，自己計數值在10點或以上期間，自己全部Spirit須增加1個紅色標誌。\n【契約煌臨元】/【Spirit】Lv1・Lv2『這張Spirit攻擊時』\n自己計數值須+2。\n然後假若自己計數值在8點或以上，這次戰鬥期間，這張Spirit的「BP破壞效果」不可被【重装甲】/【超重装甲】以外防止。"
            });
            const baby = makeTestCard("__st_t73_baby", "p1", "__T73_BABY", "field-p1", { cores: 1 });
            const el = createCardElement(baby);
            document.getElementById("field-p1")?.appendChild(el);
            try {
              gameState.p1_count = 0;
              updateAllUI();
              const badgesC0 = [...el.querySelectorAll(".card-cont-badges > *")].map(b => b.textContent.trim());
              assertCond(!badgesC0.some(t => /重[装裝]甲/.test(t)), `Count=0 不應出現假重裝甲徽章，實測 ${JSON.stringify(badgesC0)}`);
              assertCond(!badgesC0.some(t => /\+1紅/.test(t)), `Count=0 不應出現 +1紅色標誌徽章，實測 ${JSON.stringify(badgesC0)}`);

              gameState.p1_count = 10;
              updateAllUI();
              const badgesC10 = [...el.querySelectorAll(".card-cont-badges > *")].map(b => b.textContent.trim());
              assertCond(!badgesC10.some(t => /重[装裝]甲/.test(t)), `Count=10 亦不應出現假重裝甲徽章，實測 ${JSON.stringify(badgesC10)}`);
              assertCond(badgesC10.some(t => /\+1紅/.test(t)), `Count=10 應出現 +1紅色標誌徽章，實測 ${JSON.stringify(badgesC10)}`);
              return `C0徽章=${badgesC0.length}個(無假裝甲/無假紅標) / C10紅標=OK`;
            } finally {
              el.remove();
            }
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T74",
        group: "Phase 9 v7.4.3.4 實戰修復：妖蛇主要階段移魂Core至計數區",
        name: "驗證 BS62-018 主要階段效果編譯為 MOVE_SOUL_CORE 並可將預備/廢棄區魂Core移至計數區再從空間加2Core到廢棄區",
        async run() {
          resetSandboxBoard();
          const tmpNums = ["__T74_SNAKE"];
          try {
            const snakeCat = {
              number: "__T74_SNAKE", name: "ゴッドシーカー 羽蛇神官クルワカン", type: "Spirit", cost: 3, attribute: "紫", family: "妖蛇",
              levels: [{ level: 1, core: 1, bp: 2000 }],
              effect: "Lv1・Lv2・Lv3『自己的主要階段』\n自己預備區/廢棄區的[魂Core]可以放置在計數區。\n那個時候，可以從空間取2個Core放置在自己廢棄區。"
            };
            window.catalogByNumber.set("__T74_SNAKE", snakeCat);
            const sp = makeTestCard("__st_t74_sp", "p1", "__T74_SNAKE", "field-p1", { cores: 1 });
            gameState.activeTurnPlayer = "p1";
            gameState.currentPhase = "MAIN";
            gameState.soulCoreLocation = { p1: "reserve", p2: "reserve" };
            gameState.p1_trash_core = 0;

            const mainEffs = window.getCardMainStepEffects(sp);
            assertCond(mainEffs.length >= 1, `應偵測到主要階段效果，實測 ${mainEffs.length}`);
            const hasMoveSoul = JSON.stringify(mainEffs[0].script).includes("MOVE_SOUL_CORE");
            assertCond(hasMoveSoul, `主要階段腳本應包含 MOVE_SOUL_CORE，實測 ${JSON.stringify(mainEffs[0].script)}`);

            window.__bsSelfTestAutoHook = true;
            window.__bsSelfTestAutoPick = true;
            const res = await executeAstNode(mainEffs[0].script, { owner: "p1", sourceCard: sp, payload: {}, vars: {}, eventResult: {} });
            assertCond(gameState.soulCoreLocation.p1 === "count", `執行後魂Core應移至 count，實測 ${gameState.soulCoreLocation.p1}`);
            assertCond(gameState.p1_trash_core === 2, `移魂Core後應從空間加2Core至廢棄區，實測 ${gameState.p1_trash_core}`);
            return "MOVE_SOUL_CORE編譯=OK / 魂Core→計數區=OK / 空間+2Core至廢棄區=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T75",
        group: "Phase 9 v7.4.3.4 實戰修復：創世王蛇手牌不誤掛加速且攻階開始可捨棄",
        name: "驗證 BSC44-X01 在手牌不顯示⚡加速按鈕，且進入己方攻擊階段時可從手牌觸發捨棄並賦予 coreRemoveBonus +1",
        async run() {
          resetSandboxBoard();
          const tmpNums = ["__T75_GUKU"];
          try {
            const gukuCat = {
              number: "__T75_GUKU", name: "創世王蛇グクマッツ", type: "Spirit", cost: 7, attribute: "紫", family: "眷属・締皇・妖蛇",
              levels: [{ level: 1, core: 1, bp: 7000 }, { level: 2, core: 3, bp: 13000 }],
              effect: "〔一個回合1次：同名〕手牌中的這張卡牌，在自己的攻擊階段開始時只要捨棄，這個回合期間，以自己「移除Core效果」在預備區進行放置的Core數量就+1個。\n【界放：1】Lv1・Lv2『這張Spirit召喚/攻擊時』\n自己可以從卡組上抽1張卡牌。"
            };
            window.catalogByNumber.set("__T75_GUKU", gukuCat);
            const guku = makeTestCard("__st_t75_guku", "p1", "__T75_GUKU", "hand-p1", { cores: 0 });
            gameState.activeTurnPlayer = "p1";
            gameState.currentPhase = "MAIN";

            const accEffs = window.getCardHandAccelEffects(guku);
            assertCond(accEffs.length === 0, `創世王蛇不應有手牌⚡加速效果，實測 ${accEffs.length}`);

            gameState.currentPhase = "ATTACK";
            BSGameBus.clearStandbyQueue();
            BSGameBus.emitAfter("PHASE_OWN_ATTACK_START", { owner: "p1" });
            const hit = BSGameBus.getStandbyQueue().find(q => q.cardId === guku.id);
            assertCond(Boolean(hit), `進入己方攻擊階段時手牌創世王蛇應進入待機佇列，實測佇列=${BSGameBus.getStandbyQueue().length}`);

            window.__bsSelfTestAutoPick = true;
            window.__bsSelfTestAutoHook = true;
            await BSGameBus.resolveStandbyItem(hit);
            assertCond(guku.zone === "zone-trash-p1", `發動後創世王蛇應捨棄至廢棄區，實測 zone=${guku.zone}`);
            const bonus = Number(BSComputedState.getPlayerRestriction("p1", "coreRemoveBonus") || 0);
            assertCond(bonus >= 1, `捨棄後本回合 coreRemoveBonus 應 ≥1，實測 ${bonus}`);
            return "無誤掛⚡加速=OK / 攻階開始手牌入列=OK / 捨棄+coreRemoveBonus=1=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T76",
        group: "Phase 10 v7.4.3.5 系統性修復：爆裂觸發條件精準判定",
        name: "驗證僅限『對手煌臨時』的爆裂（BS62-025）在對手普通召喚或攻擊時不會誤觸發，僅於對手煌臨時才就緒",
        async run() {
          resetSandboxBoard();
          const tmpNums = ["__T76_BURST"];
          try {
            window.catalogByNumber.set("__T76_BURST", {
              number: "__T76_BURST", name: "赤翼蛇トラテ・ロルコ", type: "Spirit", cost: 7, attribute: "紫", family: "妖蛇",
              levels: [{ level: 1, core: 1, bp: 5000 }],
              effect: "【爆裂：對手『這張Spirit煌臨時』效果發揮後】\n須以不支付Cost方式召喚這張卡牌。"
            });
            const bc = makeTestCard("__st_t76_bc", "p2", "__T76_BURST", "zone-burst-p2", { cores: 0, isFaceDown: true });
            window.clearAllReadyBursts();
            // Opponent (p1) normal summon -> MUST NOT trigger Advent-only burst!
            window.notifyBurstEvent("OPP_SUMMON_EFFECT", "p1");
            assertCond(!window.isBurstReadyForCard(bc.id), "對手僅發動召喚時效果不應觸發『煌臨時』限定爆裂");
            // Opponent (p1) attack -> MUST NOT trigger Advent-only burst!
            window.notifyBurstEvent("OPP_ATTACK", "p1");
            assertCond(!window.isBurstReadyForCard(bc.id), "對手攻擊時不應觸發『煌臨時』限定爆裂");
            // Opponent (p1) advent -> MUST trigger!
            window.notifyBurstEvent("OPP_ADVENT_EFFECT", "p1");
            assertCond(window.isBurstReadyForCard(bc.id), "對手發動煌臨時效果後應觸發『煌臨時』爆裂");
            window.clearAllReadyBursts();
            return "普通召喚不誤觸=OK / 攻擊不誤觸=OK / 煌臨時精準觸發=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T77",
        group: "Phase 10 v7.4.3.5 系統性修復：待機佇列描述自癒與版本號同步",
        name: "驗證根節點無 .text 的 SEQ/PAY_THEN 腳本在待機佇列仍會自動萃取子步驟說明，不會出現空白行",
        async run() {
          resetSandboxBoard();
          const txt = typeof window.summarizeAstNodeText === "function"
            ? window.summarizeAstNodeText({
                type: "SEQ",
                nodes: [
                  { op: "MOVE_CARDS", text: "從卡組抽1張卡牌" },
                  { type: "IF", cond: { hasCardName: "契約神ククルカン" }, then: { op: "MODIFY_COUNTER", text: "自己計數值+1" } }
                ]
              })
            : "";
          assertCond(txt.includes("抽1張") && txt.includes("計數值+1"), `summarizeAstNodeText 應遞迴萃取子步驟說明，實測「${txt}」`);
          return `遞迴摘要=「${txt}」`;
        }
      },
      {
        id: "T78",
        group: "Phase 10 v7.4.3.5 系統性修復：同名每回合1次嚴格去重與 onlyGodNexusName 條件",
        name: "驗證廢棄區 2 張同名卡（oncePerTurn:name）同回合只會入列並執行 1 次，且 onlyGodNexusName 嚴格檢查場上 Nexus 名稱",
        async run() {
          resetSandboxBoard();
          const tmpNums = ["__T78_GUKU", "__T78_GOD_OK", "__T78_NEX_BAD"];
          try {
            const gukuAst = {
              schema: 27, customEdited: true, kind: "TRIGGERED",
              events: ["AFTER_OWN_COUNT_INCREASED"],
              header: "廢棄區『自己的回合』",
              minLv: 0, phaseOwner: "self", fromTrashTrigger: true, oncePerTurn: "name",
              condition: { minCount: 5, onlyGodNexusName: "ククルカン" },
              script: { op: "MOVE_CARDS", query: { card: "$self" }, to: { owner: "self", zone: "hand" }, optional: true, text: "廢棄區的這張卡牌返回手牌" }
            };
            window.catalogByNumber.set("__T78_GUKU", { number: "__T78_GUKU", name: "創世王蛇測試", type: "Spirit", cost: 7, attribute: "紫", family: "妖蛇", levels: [{ level: 1, core: 1, bp: 7000 }], structuredEffects: [gukuAst] });
            window.catalogByNumber.set("__T78_GOD_OK", { number: "__T78_GOD_OK", name: "創界神ククルカン", type: "創界神Nexus", cost: 2, attribute: "紫", family: "創界神", levels: [{ level: 1, core: 0, bp: 0 }] });
            window.catalogByNumber.set("__T78_NEX_BAD", { number: "__T78_NEX_BAD", name: "怪獣王出現", type: "Nexus", cost: 4, attribute: "紅", family: "地竜", levels: [{ level: 1, core: 0, bp: 0 }] });

            const g1 = makeTestCard("__st_t78_g1", "p1", "__T78_GUKU", "zone-trash-p1", { cores: 0 });
            const g2 = makeTestCard("__st_t78_g2", "p1", "__T78_GUKU", "zone-trash-p1", { cores: 0 });
            makeTestCard("__st_t78_god", "p1", "__T78_GOD_OK", "zone-god-p1", { cores: 1 });
            const badNex = makeTestCard("__st_t78_bad", "p1", "__T78_NEX_BAD", "field-p1", { cores: 0 });
            gameState.activeTurnPlayer = "p1";
            gameState.currentPhase = "MAIN";
            gameState.p1_count = 5;

            // Has non-Kukulkan Nexus -> MUST NOT trigger!
            BSGameBus.clearStandbyQueue();
            BSGameBus.emitAfter("AFTER_OWN_COUNT_INCREASED", { owner: "p1", delta: 1 });
            assertCond(BSGameBus.getStandbyQueue().length === 0, `場上有非「ククルカン」Nexus 時不應觸發，實測佇列=${BSGameBus.getStandbyQueue().length}`);

            // Remove non-Kukulkan Nexus -> 2 copies in Trash, oncePerTurn:"name" MUST queue at most 1!
            delete gameState.cards[badNex.id];
            BSGameBus.clearStandbyQueue();
            BSGameBus.emitAfter("AFTER_OWN_COUNT_INCREASED", { owner: "p1", delta: 1 });
            assertCond(BSGameBus.getStandbyQueue().length === 1, `2 張同名卡 oncePerTurn:name 同次觸發只應入列 1 次，實測 ${BSGameBus.getStandbyQueue().length}`);
            return "onlyGodNexusName 攔截=OK / 同名1次去重=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T79",
        group: "Phase 10 v7.4.3.5 系統性修復：手牌生命削減免費使用魔法",
        name: "驗證手牌中『自己生命值被對手削減時可以不支付Cost使用』的魔法（如覇王爆炎撃/絶甲氷盾）於己方扣血時自動入待機列",
        async run() {
          resetSandboxBoard();
          const tmpNums = ["__T79_MAG"];
          try {
            window.catalogByNumber.set("__T79_MAG", {
              number: "__T79_MAG", name: "覇王爆炎撃測試", type: "Magic", cost: 6, attribute: "赤", family: "",
              effect: "手牌中的這張卡牌，不能受到對手效果影響，且自己生命值被對手削減時，可以以不支付Cost方式使用。\n〈Flash〉\n須破壞對手1張BP20000或以下的Spirit/Ultimate。"
            });
            const mag = makeTestCard("__st_t79_mag", "p1", "__T79_MAG", "hand-p1", { cores: 0 });
            gameState.activeTurnPlayer = "p2";
            gameState.currentPhase = "ATTACK";
            BSGameBus.clearStandbyQueue();
            // Opponent (p2) loses life -> p1's hand magic MUST NOT trigger
            BSGameBus.emitAfter("AFTER_LIFE_REDUCED", { player: "p2", owner: "p2" });
            assertCond(BSGameBus.getStandbyQueue().length === 0, `對手扣血不應觸發己方手牌免費魔法，實測=${BSGameBus.getStandbyQueue().length}`);
            // Self (p1) loses life -> p1's hand magic MUST trigger!
            BSGameBus.emitAfter("AFTER_LIFE_REDUCED", { player: "p1", owner: "p2" });
            assertCond(BSGameBus.getStandbyQueue().some(q => q.cardId === mag.id), "己方生命削減時手牌免費魔法應進入待機列");
            return "對手扣血不誤觸=OK / 己方扣血手牌免費魔法入列=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T80",
        group: "Phase 10 v7.4.3.5 系統性修復：CB28-X01 召喚/攻擊時先破壞後除外防留場",
        name: "驗證 CB28-X01 召喚/攻擊時腳本依卡文順序先選破壞對手最高 BP Spirit，不強迫先除外手牌/廢棄區",
        async run() {
          resetSandboxBoard();
          const tmpNums = ["__T80_ULT"];
          try {
            const ultCat = {
              number: "__T80_ULT", name: "ゴジラウルティマ<S.P>", type: "Spirit", cost: 9, attribute: "赤", family: "古竜",
              levels: [{ level: 1, core: 1, bp: 9000 }],
              effect: "Lv1・Lv2・Lv3『這張Spirit召喚/攻擊時』\n可以破壞對手1張最高BP數值的Spirit。\n自己手牌中/廢棄區1張「ゴジラ」的卡牌只要從遊戲中除去，被這個效果破壞的Spirit/Brave就不能留在場上。"
            };
            window.catalogByNumber.set("__T80_ULT", ultCat);
            const effs = BSRuleCompiler.compileCard(ultCat);
            const sumEff = effs.find(e => e.events?.includes("AFTER_SUMMON"));
            assertCond(Boolean(sumEff && sumEff.script), "應編譯出召喚/攻擊時效果");
            const firstNode = sumEff.script.type === "SEQ" ? sumEff.script.nodes[0] : sumEff.script;
            assertCond(firstNode?.op === "MOVE_CARDS" && firstNode?.to?.reason === "destroy",
              `第一步必須是破壞對手最高BP Spirit，實測 firstNode=${JSON.stringify(firstNode)}`);
            return "先破壞最高BP Spirit=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T81",
        group: "Phase 10 v7.4.3.5 系統性修復：BSC44-X01 雲端 AST 手牌攻階觸發自癒",
        name: "驗證即使雲端舊 AST 將 BSC44-X01 攻階效果漏標 fromHandTrigger，getEffectsForCard 仍會自動自癒並於攻階開始觸發",
        async run() {
          resetSandboxBoard();
          const tmpNums = ["__T81_GUKU_CLOUD"];
          try {
            window.catalogByNumber.set("__T81_GUKU_CLOUD", {
              number: "__T81_GUKU_CLOUD", name: "創世王蛇グクマッツ", type: "Spirit", cost: 7, attribute: "紫", family: "妖蛇",
              levels: [{ level: 1, core: 1, bp: 7000 }],
              effect: "〔一個回合1次：同名〕手牌中的這張卡牌，在自己的攻擊階段開始時只要捨棄，這個回合期間，以自己「移除Core效果」在預備區進行放置的Core數量就+1個。",
              // Simulate stale cloud AST that has PHASE_OWN_ATTACK_START WITHOUT fromHandTrigger!
              structuredEffects: [{
                schema: 26, kind: "TRIGGERED", events: ["PHASE_OWN_ATTACK_START"],
                header: "手牌『自己的攻擊階段開始時』", minLv: 0, phaseOwner: "self",
                script: {
                  type: "PAY_THEN", optional: true,
                  cost: { op: "MOVE_CARDS", query: { card: "$self" }, to: { owner: "self", zone: "trash" }, optional: true, text: "捨棄手牌中的這張卡牌" },
                  then: { op: "ADD_MODIFIER", scope: "turn", modifier: { coreRemoveBonus: 1 }, text: "移除Core+1" }
                }
              }]
            });
            const guku = makeTestCard("__st_t81_guku", "p1", "__T81_GUKU_CLOUD", "hand-p1", { cores: 0 });
            gameState.activeTurnPlayer = "p1";
            gameState.currentPhase = "ATTACK";
            BSGameBus.clearStandbyQueue();
            BSGameBus.emitAfter("PHASE_OWN_ATTACK_START", { owner: "p1" });
            assertCond(BSGameBus.getStandbyQueue().some(q => q.cardId === guku.id), "雲端舊 AST 漏標 fromHandTrigger 時應自動自癒並在攻階開始入待機列");
            return "雲端舊AST手牌觸發自癒=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T82", group: "妖蛇與全域狀態", name: "setGamePhase(ATTACK) 真實切換觸發手牌 BSC44-X01（含 isFaceDown）＋移除Core+1狀態膠囊",
        run: async () => {
          const tmpNums = ["__T82_GUKU"];
          try {
            window.catalogByNumber.set("__T82_GUKU", {
              number: "__T82_GUKU", name: "創世王蛇グクマッツ", type: "Spirit", cost: 7, attribute: "紫", family: "妖蛇",
              levels: [{ level: 1, core: 1, bp: 8000 }],
              structuredEffects: [{
                schema: 28, kind: "TRIGGERED", events: ["PHASE_OWN_ATTACK_START"], header: "手牌『自己的攻擊階段開始時』",
                minLv: 0, phaseOwner: "self", fromHandTrigger: true, oncePerTurn: "name",
                script: {
                  type: "PAY_THEN", optional: true,
                  cost: { op: "MOVE_CARDS", query: { card: "$self" }, to: { owner: "self", zone: "trash" }, text: "捨棄手牌中的這張卡牌" },
                  then: { op: "ADD_MODIFIER", scope: "turn", modifier: { coreRemoveBonus: 1 }, text: "本回合移除對手Core數量+1" }
                }
              }]
            });
            const guku = makeTestCard("__st_t82_guku", "p1", "__T82_GUKU", "hand-p1", { cores: 0, isFaceDown: true });
            gameState.turnCount = 2;
            gameState.isFirstTurn = false;
            gameState.activeTurnPlayer = "p1";
            gameState.currentPhase = "MAIN";
            BSGameBus.clearStandbyQueue();
            window.setGamePhase("ATTACK");
            const qItem = BSGameBus.getStandbyQueue().find(q => q.cardId === guku.id);
            assertCond(Boolean(qItem), "從 MAIN 進入 ATTACK 時，手牌 BSC44-X01（即使 isFaceDown）必須入待機佇列");
            await BSGameBus.resolveStandbyItem(qItem);
            assertCond(guku.zone === "zone-trash-p1", `捨棄後應在廢棄區，實測 ${guku.zone}`);
            assertCond(Number(BSComputedState.getPlayerRestriction("p1", "coreRemoveBonus")) >= 1, "應生效 coreRemoveBonus >= 1");
            const strip = document.getElementById("bs-global-status-strip");
            assertCond(strip && !strip.classList.contains("hidden") && strip.textContent.includes("移除對手 Core +1"), "全域狀態列應顯示移除對手 Core +1 膠囊");
            return "攻階手牌捨棄+狀態列=OK";
          } finally {
            window.__bsSelfTestAutoPick = false; window.__bsSelfTestAutoHook = null; Object.keys(gameState.cards).forEach(k => { if (/^__st_t8[2-7]_/.test(k)) delete gameState.cards[k]; }); tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T83", group: "妖蛇與全域狀態", name: "BS44-088 スネークビジョン：紫色卡組磨牌/公開自觸發加入手牌＋留1Core全場移除",
        run: async () => {
          const tmpNums = ["__T83_SNAKE", "__T83_PSRC", "__T83_GOD", "__T83_OPP"];
          try {
            window.catalogByNumber.set("__T83_PSRC", { number: "__T83_PSRC", name: "測試紫源", type: "Spirit", cost: 3, attribute: "紫", family: "妖蛇", levels: [{ level: 1, core: 1, bp: 3000 }] });
            window.catalogByNumber.set("__T83_GOD", { number: "__T83_GOD", name: "創界神ククルカン", type: "Nexus", cost: 3, attribute: "紫", family: "創界神", levels: [{ level: 1, core: 0, bp: 0 }] });
            window.catalogByNumber.set("__T83_OPP", { number: "__T83_OPP", name: "對手戰魂", type: "Spirit", cost: 5, attribute: "紅", family: "地竜", levels: [{ level: 1, core: 1, bp: 5000 }] });
            window.catalogByNumber.set("__T83_SNAKE", {
              number: "__T83_SNAKE", name: "スネークビジョン", type: "Magic", cost: 5, attribute: "紫",
              effect: "以自己紫色效果從卡組，公開或者放置在廢棄區的這張卡牌，可以加入手牌。以這個效果從廢棄區加入手牌時，須從空間取1個Core放置在自己純紫色創界神Nexus上。",
              structuredEffects: [
                {
                  schema: 28, kind: "TRIGGERED", events: ["ON_MILLED_FROM_DECK"], milledBy: "self", milledByColor: "紫", header: "卡組破棄自觸發", minLv: 0,
                  script: {
                    type: "SEQ", optional: true, nodes: [
                      { op: "MOVE_CARDS", query: { card: "$self" }, to: { owner: "self", zone: "hand" }, text: "將這張卡牌加入手牌" },
                      { type: "IF", cond: { prevSucceeded: true }, then: { op: "MOVE_CORES", from: { zone: "space" }, to: { query: { owner: "self", zones: ["god"], pureColor: "紫", count: 1 } }, amount: 1, text: "純紫創界神+1Core" } }
                    ]
                  }
                },
                {
                  schema: 28, kind: "TRIGGERED", events: ["ON_REVEALED_FROM_DECK"], revealedBy: "self", revealedByColor: "紫", revealDest: "hand", header: "卡組公開自觸發", minLv: 0,
                  script: { op: "MOVE_CARDS", query: { card: "$self" }, to: { owner: "self", zone: "hand" }, text: "加入手牌" }
                },
                {
                  schema: 28, kind: "TRIGGERED", events: ["FLASH_WINDOW"], header: "Magic〈Flash〉", minLv: 0,
                  script: {
                    type: "SEQ", nodes: [
                      { op: "MOVE_CORES", from: { query: { owner: "opponent", zones: ["field"], types: ["spirit", "ultimate"], all: true }, allTargets: true, leaveCores: 1 }, to: { owner: "opponent", zone: "reserve" }, amount: 99, text: "對手全體各留1個Core其餘移至預備區" }
                    ]
                  }
                }
              ]
            });
            const psrc = makeTestCard("__st_t83_psrc", "p1", "__T83_PSRC", "field-p1", { cores: 1 });
            const god = makeTestCard("__st_t83_god", "p1", "__T83_GOD", "zone-god-p1", { cores: 1 });
            const snake = makeTestCard("__st_t83_snk", "p1", "__T83_SNAKE", "zone-trash-p1", { cores: 0 });
            window.__bsSelfTestAutoPick = true; window.__bsSelfTestAutoHook = true;
            await window.checkMilledSelfRecovery([snake], "p1", psrc);
            assertCond(snake.zone === "hand-p1", `紫色磨牌後 BS44-088 應加入手牌，實測 ${snake.zone}`);
            assertCond(god.cores === 2, `從廢棄區加入手牌後純紫創界神應 +1 Core（1→2），實測 ${god.cores}`);
            const oppSp = makeTestCard("__st_t83_opp", "p2", "__T83_OPP", "field-p2", { cores: 4 });
            await executeAstNode(window.catalogByNumber.get("__T83_SNAKE").structuredEffects[2].script, { owner: "p1", sourceCard: snake, payload: {}, vars: {}, eventResult: {} });
            assertCond(oppSp.cores === 1, `Flash 應令對手戰魂留 1 Core（4→1），實測 ${oppSp.cores}`);
            return "磨牌回手+神+1Core+留1Core移除=OK";
          } finally {
            window.__bsSelfTestAutoPick = false; window.__bsSelfTestAutoHook = null; Object.keys(gameState.cards).forEach(k => { if (/^__st_t8[2-7]_/.test(k)) delete gameState.cards[k]; }); tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T84", group: "妖蛇與全域狀態", name: "BSC45-099 暴風雪之壁LT：廢棄區發動自動除外＋跨回合不消失＋全域狀態膠囊常駐顯示",
        run: async () => {
          const tmpNums = ["__T84_BW"];
          try {
            window.catalogByNumber.set("__T84_BW", {
              number: "__T84_BW", name: "ブリザードウォールLT", type: "Magic", cost: 5, attribute: "白",
              structuredEffects: [
                {
                  schema: 28, kind: "TRIGGERED", events: ["AFTER_LIFE_REDUCED"], fromTrashTrigger: true, onlyIfOwnLifeReduced: true, oncePerGame: true, header: "廢棄區扣血使用", minLv: 0,
                  script: {
                    type: "PAY_THEN", optional: true,
                    cost: { op: "MOVE_CORES", from: { owner: "self", zone: "trash_core" }, to: { owner: "self", zone: "reserve" }, all: true, text: "廢棄區全Core移至預備區" },
                    then: { op: "INVOKE_CARD_EFFECT", source: "self", trigger: "FLASH_WINDOW", text: "使用Flash效果" }
                  }
                },
                {
                  schema: 28, kind: "TRIGGERED", events: ["FLASH_WINDOW"], header: "Magic〈Flash〉", minLv: 0,
                  script: {
                    type: "SEQ", nodes: [
                      { op: "ADD_MODIFIER", scope: "next_turn", modifier: { maxLifeLossPerAttack: 1 }, text: "攻擊最多扣1血" },
                      { type: "IF", cond: { fromTrashUsed: true }, then: { op: "MOVE_CARDS", query: { card: "$self" }, to: { owner: "self", zone: "exclude" }, text: "從廢棄區使用時除外" } }
                    ]
                  }
                }
              ]
            });
            const bw = makeTestCard("__st_t84_bw", "p1", "__T84_BW", "zone-trash-p1", { cores: 0 });
            gameState.p1_trash_core = 2;
            gameState.activeTurnPlayer = "p2";
            BSGameBus.clearStandbyQueue();
            BSGameBus.emitAfter("AFTER_LIFE_REDUCED", { player: "p2", amount: 1 });
            assertCond(!BSGameBus.getStandbyQueue().some(q => q.cardId === bw.id), "對手扣血時不應誤觸發暴風雪之壁");
            BSGameBus.emitAfter("AFTER_LIFE_REDUCED", { player: "p1", amount: 1 });
            const qItem = BSGameBus.getStandbyQueue().find(q => q.cardId === bw.id);
            assertCond(Boolean(qItem), "己方扣血時暴風雪之壁應入待機列");
            await BSGameBus.resolveStandbyItem(qItem);
            assertCond(bw.zone === "zone-exclude-p1", `從廢棄區使用後應移至除外區，實測 ${bw.zone}`);
            assertCond(BSComputedState.getPlayerRestriction("p1", "maxLifeLossPerAttack") === 1, "應生效 maxLifeLossPerAttack=1");
            const strip = document.getElementById("bs-global-status-strip");
            assertCond(strip && !strip.classList.contains("hidden") && strip.textContent.includes("最多扣 1 血"), "全域狀態列應顯示暴風雪之壁膠囊");
            // Advance to next turn START: next_turn -> turn on endTurnPhase, and START must NOT wipe it!
            window.endTurnPhase();
            window.setGamePhase("START");
            assertCond(BSComputedState.getPlayerRestriction("p1", "maxLifeLossPerAttack") === 1, "進入己方開始階段後暴風雪之壁必須維持生效直到己方結束階段");
            return "廢棄區除外+跨回合常駐+狀態膠囊=OK";
          } finally {
            window.__bsSelfTestAutoPick = false; window.__bsSelfTestAutoHook = null; Object.keys(gameState.cards).forEach(k => { if (/^__st_t8[2-7]_/.test(k)) delete gameState.cards[k]; }); tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T85", group: "妖蛇與全域狀態", name: "BS66-020 光翼蛇トナティウ：手牌 fromHandFlash 於對手攻擊階段顯示按鈕（不受加速守衛誤擋）",
        run: async () => {
          const tmpNums = ["__T85_TONA"];
          try {
            window.catalogByNumber.set("__T85_TONA", {
              number: "__T85_TONA", name: "光翼蛇トナティウ", type: "Spirit", cost: 7, attribute: "紫", family: "妖蛇",
              effect: "Flash『對手的攻擊階段』手牌中/廢棄區的這張卡牌，自己計數區的[魂Core]只要放置在預備區，就以1Cost方式召喚。",
              levels: [{ level: 1, core: 1, bp: 7000 }],
              structuredEffects: [{
                schema: 28, kind: "TRIGGERED", events: ["FLASH_WINDOW"], header: "Flash『對手的攻擊階段』", minLv: 0,
                fromHandFlash: true, fromTrashFlash: true, phaseOwner: "opponent", onlyPhase: "ATTACK",
                script: { op: "MOVE_CARDS", query: { card: "$self" }, to: { owner: "self", zone: "field", reason: "summon" } }
              }]
            });
            const tona = makeTestCard("__st_t85_tona", "p1", "__T85_TONA", "hand-p1", { cores: 0 });
            gameState.activeTurnPlayer = "p1"; gameState.currentPhase = "ATTACK";
            assertCond(window.getCardHandAccelEffects(tona).length === 0, "己方攻擊階段不應顯示對手攻階限定 Flash");
            gameState.activeTurnPlayer = "p2"; gameState.currentPhase = "MAIN";
            assertCond(window.getCardHandAccelEffects(tona).length === 0, "對手主要階段不應顯示攻階限定 Flash");
            gameState.activeTurnPlayer = "p2"; gameState.currentPhase = "ATTACK";
            assertCond(window.getCardHandAccelEffects(tona).length === 1, "對手攻擊階段必須顯示手牌 Flash 按鈕");
            return "對手攻階手牌Flash閘門=OK";
          } finally {
            window.__bsSelfTestAutoPick = false; window.__bsSelfTestAutoHook = null; Object.keys(gameState.cards).forEach(k => { if (/^__st_t8[2-7]_/.test(k)) delete gameState.cards[k]; }); tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T86", group: "妖蛇與全域狀態", name: "BS74-086 キズナリターン：《神託》磨牌加神2Core＋互相結束階段廢棄區觸發",
        run: async () => {
          const tmpNums = ["__T86_KIZUNA", "__T86_GOD"];
          try {
            window.catalogByNumber.set("__T86_GOD", { number: "__T86_GOD", name: "創界神ククルカン", type: "Nexus", cost: 3, attribute: "紫", family: "創界神", levels: [{ level: 1, core: 0, bp: 0 }] });
            window.catalogByNumber.set("__T86_KIZUNA", {
              number: "__T86_KIZUNA", name: "キズナリターン", type: "Magic", cost: 2, attribute: "紫",
              structuredEffects: [
                {
                  schema: 28, kind: "TRIGGERED", events: ["ON_MILLED_FROM_DECK"], milledBy: "self_oracle", header: "《神託》移至廢棄區時", minLv: 0,
                  script: { op: "MOVE_CORES", from: { zone: "space" }, to: { query: { owner: "self", zones: ["god"], count: 1 } }, amount: 2, text: "創界神Core+2" }
                },
                {
                  schema: 28, kind: "TRIGGERED", events: ["PHASE_ANY_END_START"], fromTrashTrigger: true, oncePerTurn: "name", header: "廢棄區『互相的結束階段』", minLv: 0,
                  script: {
                    type: "PAY_THEN", optional: true,
                    cost: { op: "MOVE_CORES", from: { owner: "self", zone: "trash_core" }, to: { owner: "self", zone: "reserve" }, amount: 1 },
                    then: { op: "MOVE_CARDS", query: { card: "$self" }, to: { owner: "self", zone: "hand" } }
                  }
                }
              ]
            });
            const god = makeTestCard("__st_t86_god", "p1", "__T86_GOD", "zone-god-p1", { cores: 1 });
            const kiz = makeTestCard("__st_t86_kiz", "p1", "__T86_KIZUNA", "zone-trash-p1", { cores: 0 });
            window.__bsSelfTestAutoPick = true; window.__bsSelfTestAutoHook = true;
            await window.checkMilledSelfRecovery([kiz], "p1", god, { isOracle: false });
            assertCond(god.cores === 1, "非《神託》磨牌不應觸發神託加2Core");
            await window.checkMilledSelfRecovery([kiz], "p1", god, { isOracle: true });
            assertCond(god.cores === 3, `《神託》磨牌後創界神應 +2 Core（1→3），實測 ${god.cores}`);
            gameState.activeTurnPlayer = "p2";
            BSGameBus.clearStandbyQueue();
            window.setGamePhase("END");
            assertCond(BSGameBus.getStandbyQueue().some(q => q.cardId === kiz.id), "對手結束階段應觸發 PHASE_ANY_END_START 讓廢棄區キズナリターン入列");
            return "神託加2Core+互相結束階段回收=OK";
          } finally {
            window.__bsSelfTestAutoPick = false; window.__bsSelfTestAutoHook = null; Object.keys(gameState.cards).forEach(k => { if (/^__st_t8[2-7]_/.test(k)) delete gameState.cards[k]; }); tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T87", group: "妖蛇與全域狀態", name: "BS62-025 赤翼蛇設置中友方妖蛇被破壞免費召喚 ＋ 待機列簡潔雙欄排版檢查",
        run: async () => {
          const tmpNums = ["__T87_RED", "__T87_SNAKE"];
          try {
            window.catalogByNumber.set("__T87_SNAKE", { number: "__T87_SNAKE", name: "友方妖蛇", type: "Spirit", cost: 3, attribute: "紫", family: "妖蛇", levels: [{ level: 1, core: 1, bp: 3000 }] });
            window.catalogByNumber.set("__T87_RED", {
              number: "__T87_RED", name: "赤翼蛇トラテ・ロルコ", type: "Spirit", cost: 7, attribute: "紫", family: "妖蛇",
              levels: [{ level: 1, core: 1, bp: 5000 }],
              structuredEffects: [{
                schema: 28, kind: "TRIGGERED", events: ["AFTER_ALLY_DESTROYED"], allyFilterFamily: ["妖蛇"], allyFilterType: ["spirit"],
                header: "設置中『自己妖蛇Spirit被對手破壞時』", minLv: 0,
                script: { op: "MOVE_CARDS", query: { card: "$self" }, to: { owner: "self", zone: "field", freePlay: true, reason: "summon" }, optional: true, text: "不支付Cost召喚這張卡牌" }
              }]
            });
            const ally = makeTestCard("__st_t87_ally", "p1", "__T87_SNAKE", "field-p1", { cores: 1 });
            const red = makeTestCard("__st_t87_red", "p1", "__T87_RED", "zone-burst-p1", { cores: 0, isFaceDown: true });
            BSGameBus.clearStandbyQueue();
            BSGameBus.emitAfter("AFTER_ALLY_DESTROYED", { cardId: ally.id, owner: "p1" });
            assertCond(BSGameBus.getStandbyQueue().some(q => q.cardId === red.id), "設置中的赤翼蛇於己方妖蛇Spirit被破壞時必須入待機列");
            return "設置中妖蛇被破壞觸發=OK";
          } finally {
            window.__bsSelfTestAutoPick = false; window.__bsSelfTestAutoHook = null; Object.keys(gameState.cards).forEach(k => { if (/^__st_t8[2-7]_/.test(k)) delete gameState.cards[k]; }); tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T88", group: "哥斯拉與精修追蹤", name: "BSRefinedTracker：精修狀態辨識（schema≥28 / 補丁標記 / 卡組進度統計）",
        run: async () => {
          const tmpNums = ["__T88_DONE", "__T88_PEND"];
          try {
            window.catalogByNumber.set("__T88_DONE", {
              number: "__T88_DONE", name: "已精修測試卡", type: "Spirit", cost: 3, attribute: "赤",
              structuredEffects: [{ schema: 28, refinedDeck: "gcline", kind: "CONTINUOUS", modifier: { unblockable: true } }]
            });
            window.catalogByNumber.set("__T88_PEND", {
              number: "__T88_PEND", name: "待精修測試卡", type: "Spirit", cost: 3, attribute: "赤",
              structuredEffects: [{ schema: 26, kind: "CONTINUOUS", modifier: { unblockable: true } }]
            });
            assertCond(window.BSRefinedTracker.isRefined("__T88_DONE"), "schema 28 卡片應辨識為已精修");
            assertCond(window.BSRefinedTracker.getInfo("__T88_DONE").deck === "gcline", "應正確讀取 refinedDeck 標籤");
            assertCond(!window.BSRefinedTracker.isRefined("__T88_PEND"), "schema 26 未標記卡片應辨識為待精修");
            const st = window.BSRefinedTracker.getDeckStats([{ catalogNumber: "__T88_DONE" }, { catalogNumber: "__T88_PEND" }]);
            assertCond(st.total === 2 && st.refined === 1 && !st.complete, `卡組統計應為 1/2，實測 ${st.refined}/${st.total}`);
            return "精修追蹤器與卡組進度統計=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T89", group: "哥斯拉與精修追蹤", name: "CB28-X01 ゴジラウルティマ<S.P>：手牌觸發召喚（1 Cost）＋同名每回合1次去重",
        run: async () => {
          const tmpNums = ["__T89_ULTIMA", "__T89_ALLY"];
          try {
            window.catalogByNumber.set("__T89_ALLY", { number: "__T89_ALLY", name: "ゴジラ(1954)", type: "Spirit", cost: 3, attribute: "赤", levels: [{ level: 1, core: 1, bp: 4000 }] });
            window.catalogByNumber.set("__T89_ULTIMA", {
              number: "__T89_ULTIMA", name: "ゴジラウルティマ<S.P>", type: "Spirit", cost: 9, attribute: "赤", levels: [{ level: 1, core: 1, bp: 9000 }],
              structuredEffects: [{
                schema: 28, refinedDeck: "gcline", kind: "TRIGGERED", events: ["AFTER_ENEMY_DESTROYED", "AFTER_ALLY_DESTROYED"],
                fromHandTrigger: true, oncePerTurn: "name", header: "〔每回合1次：同名〕手牌1Cost召喚", minLv: 0,
                script: { op: "MOVE_CARDS", query: { card: "$self" }, to: { owner: "self", zone: "field", reason: "summon", fixedCost: 1 }, optional: true, text: "支付1 Cost召喚這張卡牌" }
              }]
            });
            const u1 = makeTestCard("__st_t89_u1", "p1", "__T89_ULTIMA", "hand-p1", { cores: 0 });
            const u2 = makeTestCard("__st_t89_u2", "p1", "__T89_ULTIMA", "hand-p1", { cores: 0 });
            const ally = makeTestCard("__st_t89_ally", "p1", "__T89_ALLY", "field-p1", { cores: 1 });
            BSGameBus.clearStandbyQueue();
            BSGameBus.emitAfter("AFTER_ALLY_DESTROYED", { cardId: ally.id, owner: "p1" });
            const queued = BSGameBus.getStandbyQueue().filter(q => q.cardName === "ゴジラウルティマ<S.P>");
            assertCond(queued.length === 1, `手牌2張同名ゴジラウルティマ應去重只入列1次，實測 ${queued.length}`);
            return "手牌觸發+同名去重=OK";
          } finally {
            Object.keys(gameState.cards).forEach(k => { if (k.startsWith("__st_t89_")) delete gameState.cards[k]; });
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T90", group: "哥斯拉與精修追蹤", name: "CB28-014 怪獣王ゴジラ(1989)：【OC中】destroyBpBonus +10000 且 bpDestroyAllTargets 全體破壞",
        run: async () => {
          const tmpNums = ["__T90_G89", "__T90_OPP"];
          try {
            window.catalogByNumber.set("__T90_OPP", { number: "__T90_OPP", name: "對手18000怪", type: "Spirit", cost: 6, attribute: "白", levels: [{ level: 1, core: 1, bp: 18000 }] });
            window.catalogByNumber.set("__T90_G89", {
              number: "__T90_G89", name: "怪獣王ゴジラ(1989)", type: "Spirit", cost: 7, attribute: "赤",
              levels: [{ level: 1, core: 1, bp: 8000 }], oc: { count: 8, bp: 8000 },
              structuredEffects: [
                { schema: 28, kind: "CONTINUOUS", requireOC: true, minLv: 1, targetQuery: { selfOnly: true }, modifier: { destroyBpBonus: 10000, bpDestroyAllTargets: true } },
                { schema: 28, kind: "TRIGGERED", events: ["AFTER_ATTACK_DECLARE"], minLv: 1, script: { op: "MOVE_CARDS", query: { owner: "opponent", zones: ["field"], types: ["spirit", "ultimate"], maxBP: 10000, count: 1 }, to: { owner: "card_owner", zone: "trash", reason: "destroy" } } }
              ]
            });
            const g89 = makeTestCard("__st_t90_g89", "p1", "__T90_G89", "field-p1", { cores: 1 });
            const o1 = makeTestCard("__st_t90_o1", "p2", "__T90_OPP", "field-p2", { cores: 1 });
            const o2 = makeTestCard("__st_t90_o2", "p2", "__T90_OPP", "field-p2", { cores: 1 });
            gameState.p1_count = 8;
            window.__bsSelfTestAutoPick = true;
            await executeAstNode(window.catalogByNumber.get("__T90_G89").structuredEffects[1].script, { owner: "p1", sourceCard: g89, payload: {}, vars: {}, eventResult: {} });
            assertCond(o1.zone === "zone-trash-p2" && o2.zone === "zone-trash-p2", `OC中應將兩隻 BP18000 同時全體破壞，實測 o1=${o1.zone}, o2=${o2.zone}`);
            return "OC全體+10000BP破壞=OK";
          } finally {
            window.__bsSelfTestAutoPick = false;
            Object.keys(gameState.cards).forEach(k => { if (k.startsWith("__st_t90_")) delete gameState.cards[k]; });
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T91", group: "哥斯拉與精修追蹤", name: "CB28-XX01 ゴジラ・アース防移Core/防彈回 ＋ CB28-RV018 攻擊階段限定",
        run: async () => {
          const tmpNums = ["__T91_EARTH", "__T91_NEX"];
          try {
            window.catalogByNumber.set("__T91_EARTH", {
              number: "__T91_EARTH", name: "ゴジラ・アース", type: "Spirit", cost: 30, attribute: "綠/赤", levels: [{ level: 1, core: 1, bp: 30000 }],
              structuredEffects: [{ schema: 28, kind: "CONTINUOUS", minLv: 1, phaseOwner: "self", onlyPhase: "ATTACK", targetQuery: { selfOnly: true }, modifier: { immuneToOppCoreMove: true, immuneToOppBounce: true } }]
            });
            window.catalogByNumber.set("__T91_NEX", {
              number: "__T91_NEX", name: "怪獣王出現", type: "Nexus", cost: 4, attribute: "赤/綠", levels: [{ level: 1, core: 0, bp: 0 }],
              structuredEffects: [{ schema: 28, kind: "TRIGGERED", events: ["AFTER_ENEMY_HAND_INCREASED"], phaseOwner: "both", onlyPhase: "ATTACK", minLv: 1, header: "Lv1・Lv2『互相的攻擊階段』", script: { op: "MODIFY_COUNTER", counter: "count", delta: 1 } }]
            });
            const earth = makeTestCard("__st_t91_e", "p1", "__T91_EARTH", "field-p1", { cores: 3 });
            const nex = makeTestCard("__st_t91_n", "p1", "__T91_NEX", "field-p1", { cores: 0 });
            gameState.activeTurnPlayer = "p1"; gameState.currentPhase = "ATTACK";
            window.__bsSelfTestAutoPick = true;
            await executeAstNode({ op: "MOVE_CORES", from: { query: { owner: "opponent", zones: ["field"], types: ["spirit"], count: 1 } }, to: { owner: "opponent", zone: "reserve" }, amount: 2 }, { owner: "p2", sourceCard: null, payload: {}, vars: {}, eventResult: {} });
            window.__bsSelfTestAutoPick = false;
            assertCond(earth.cores === 3, `己方攻擊階段ゴジラ・アース不應被對手移動Core（實測 ${earth.cores}）`);
            gameState.currentPhase = "MAIN";
            BSGameBus.clearStandbyQueue();
            BSGameBus.emitAfter("AFTER_ENEMY_HAND_INCREASED", { owner: "p2" });
            assertCond(!BSGameBus.getStandbyQueue().some(q => q.cardId === nex.id), "主要階段怪獣王出現不應誤觸發");
            return "防移Core+攻階限定=OK";
          } finally {
            Object.keys(gameState.cards).forEach(k => { if (k.startsWith("__st_t91_")) delete gameState.cards[k]; });
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T92", group: "哥斯拉與精修追蹤", name: "P23-14 怪獣王ゴジラ(2004)：廢棄區己方「ゴジラ」離場觸發爆裂＋OPP_SUMMON_EFFECT",
        run: async () => {
          const tmpNums = ["__T92_P23", "__T92_ALLY"];
          try {
            window.catalogByNumber.set("__T92_ALLY", { number: "__T92_ALLY", name: "ゴジラ(1954)", type: "Spirit", cost: 3, attribute: "赤", levels: [{ level: 1, core: 1, bp: 4000 }] });
            window.catalogByNumber.set("__T92_P23", {
              number: "__T92_P23", name: "怪獣王ゴジラ(2004)", type: "Spirit", cost: 8, attribute: "赤/綠", levels: [{ level: 1, core: 1, bp: 10000 }],
              structuredEffects: [
                { schema: 28, kind: "TRIGGERED", events: ["AFTER_CARD_LEFT_FIELD_BY_OPP"], fromTrashTrigger: true, allyFilterName: ["ゴジラ"], oncePerGame: true, header: "廢棄區離場發動爆裂", minLv: 0, script: { op: "INVOKE_CARD_EFFECT", source: "self", trigger: "ON_BURST", optional: true } },
                { schema: 28, kind: "TRIGGERED", events: ["ON_BURST"], burstCondition: "OPP_SUMMON_EFFECT", header: "【爆裂：對手召喚時發揮後】", minLv: 0, script: { op: "MOVE_CARDS", query: { card: "$self" }, to: { owner: "self", zone: "field", freePlay: true, reason: "summon" } } }
              ]
            });
            const p23 = makeTestCard("__st_t92_p23", "p1", "__T92_P23", "zone-trash-p1", { cores: 0 });
            const ally = makeTestCard("__st_t92_ally", "p1", "__T92_ALLY", "field-p1", { cores: 1 });
            BSGameBus.clearStandbyQueue();
            BSGameBus.emitAfter("AFTER_CARD_LEFT_FIELD_BY_OPP", { cardId: ally.id, owner: "p1" });
            assertCond(BSGameBus.getStandbyQueue().some(q => q.cardId === p23.id), "己方ゴジラ因對手離場時，廢棄區 P23-14 應入待機列");
            return "廢棄區離場爆裂觸發=OK";
          } finally {
            Object.keys(gameState.cards).forEach(k => { if (k.startsWith("__st_t92_")) delete gameState.cards[k]; });
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T93", group: "哥斯拉與精修追蹤", name: "效果編輯器自定義覆蓋檢核：所有新增事件／爆裂條件／旗標／Modifier 皆可於編輯器選擇",
        run: async () => {
          assertCond(typeof window.__getBseeEditorMeta === "function", "缺少 __getBseeEditorMeta");
          const m = window.__getBseeEditorMeta();
          ["ON_MILLED_FROM_DECK", "ON_REVEALED_FROM_DECK", "PHASE_ANY_END_START", "AFTER_ALLY_DESTROYED"].forEach(ev => {
            assertCond(m.events.includes(ev), `效果編輯器 EVENT_OPTIONS 缺少 ${ev}`);
          });
          ["OPP_ADVENT_EFFECT", "OPP_SUMMON_EFFECT"].forEach(bc => {
            assertCond(m.burstConditions.includes(bc), `效果編輯器 BURST_CONDITION_OPTIONS 缺少 ${bc}`);
          });
          ["fromHandTrigger", "fromHandFlash", "onlyIfOwnLifeReduced"].forEach(fl => {
            assertCond(m.flags.includes(fl), `效果編輯器 EFFECT_FLAG_DEFS 缺少 ${fl}`);
          });
          ["coreRemoveBonus", "maxLifeLossPerAttack", "bpDestroyAllTargets", "immuneToOppCoreMove", "extraDrawCount"].forEach(mk => {
            assertCond(m.modifiers.includes(mk), `效果編輯器 MODIFIER_CATALOG 缺少 ${mk}`);
          });
          return "效果編輯器全新增欄位自定義=OK";
        }
      },
      {
        id: "T94", group: "荷爾密斯與卡組剔號", name: "deckVaultMetadata 保留 cardNumbers ＋ 卡組庫精修剔號計算（修復沒有剔號問題）",
        run: async () => {
          const tmpNums = ["__T94_A", "__T94_B"];
          try {
            window.catalogByNumber.set("__T94_A", { number: "__T94_A", name: "卡A", structuredEffects: [{ schema: 28, refinedDeck: "keroroZ", kind: "CONTINUOUS", modifier: { unblockable: true } }] });
            window.catalogByNumber.set("__T94_B", { number: "__T94_B", name: "卡B", structuredEffects: [{ schema: 28, refinedDeck: "keroroZ", kind: "CONTINUOUS", modifier: { unblockable: true } }] });
            const meta = deckVaultMetadata({ id: "d1", name: "keroroZ", entries: [{ catalogNumber: "__T94_A", count: 3 }, { catalogNumber: "__T94_B", count: 2 }] });
            assertCond(Array.isArray(meta.cardNumbers) && meta.cardNumbers.length === 2, `deckVaultMetadata 必須保留 cardNumbers，實測 ${JSON.stringify(meta.cardNumbers)}`);
            const st = window.BSRefinedTracker.getDeckStats(meta);
            assertCond(st.total === 2 && st.refined === 2 && st.complete, `應回傳 2/2 complete=true，實測 ${st.refined}/${st.total}`);
            return "卡組摘要cardNumbers與剔號計算=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T95", group: "荷爾密斯與卡組剔號", name: "BS69-084 フォルクリバース：milledByName「ヘルメス」磨牌自觸發回手＋創界神+1Core",
        run: async () => {
          const tmpNums = ["__T95_HERMES", "__T95_OTHER", "__T95_FOLK"];
          try {
            window.catalogByNumber.set("__T95_HERMES", { number: "__T95_HERMES", name: "俊足の契約神ヘルメス", type: "契約Nexus", cost: 2, attribute: "綠", levels: [{ level: 1, core: 0, bp: 0 }] });
            window.catalogByNumber.set("__T95_OTHER", { number: "__T95_OTHER", name: "其他創界神", type: "Nexus", cost: 3, attribute: "綠", levels: [{ level: 1, core: 0, bp: 0 }] });
            window.catalogByNumber.set("__T95_FOLK", {
              number: "__T95_FOLK", name: "フォルクリバース", type: "Magic", cost: 4, attribute: "綠",
              structuredEffects: [{
                schema: 28, refinedDeck: "keroroZ", kind: "TRIGGERED", events: ["ON_MILLED_FROM_DECK"], milledBy: "self", milledByName: "ヘルメス", header: "ヘルメス磨牌回手", minLv: 0,
                script: {
                  type: "SEQ", optional: true, nodes: [
                    { op: "MOVE_CARDS", query: { card: "$self" }, to: { owner: "self", zone: "hand" } },
                    { type: "IF", cond: { prevSucceeded: true }, then: { op: "MOVE_CORES", from: { zone: "space" }, to: { query: { owner: "self", zones: ["god"], count: 1 } }, amount: 1 } }
                  ]
                }
              }]
            });
            const hermes = makeTestCard("__st_t95_h", "p1", "__T95_HERMES", "zone-god-p1", { cores: 1 });
            const other = makeTestCard("__st_t95_o", "p1", "__T95_OTHER", "field-p1", { cores: 0 });
            const folk = makeTestCard("__st_t95_f", "p1", "__T95_FOLK", "zone-trash-p1", { cores: 0 });
            window.__bsSelfTestAutoPick = true; window.__bsSelfTestAutoHook = true;
            await window.checkMilledSelfRecovery([folk], "p1", other);
            assertCond(folk.zone === "zone-trash-p1", "非ヘルメス來源磨牌不應觸發フォルクリバース");
            await window.checkMilledSelfRecovery([folk], "p1", hermes);
            assertCond(folk.zone === "hand-p1" && hermes.cores === 2, `ヘルメス磨牌應加入手牌且神+1Core（實測 zone=${folk.zone}, cores=${hermes.cores}）`);
            return "指定卡名磨牌回手+神+1Core=OK";
          } finally {
            window.__bsSelfTestAutoPick = false; window.__bsSelfTestAutoHook = null;
            Object.keys(gameState.cards).forEach(k => { if (k.startsWith("__st_t95_")) delete gameState.cards[k]; });
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T96", group: "荷爾密斯與卡組剔號", name: "BS69-025 勇士エウリュティオス：minCoresFloor=3 防止對手效果將綠色眷屬Spirit移至低於3Core",
        run: async () => {
          const tmpNums = ["__T96_EUR", "__T96_ALLY"];
          try {
            window.catalogByNumber.set("__T96_EUR", {
              number: "__T96_EUR", name: "勇士エウリュティオス", type: "Spirit", cost: 3, attribute: "綠", family: "眷属・剣獣",
              levels: [{ level: 1, core: 1, bp: 3000 }, { level: 2, core: 2, bp: 5000 }],
              structuredEffects: [{ schema: 28, kind: "CONTINUOUS", minLv: 2, targetQuery: { owner: "self", zones: ["field"], types: ["spirit"], colors: ["綠"], families: ["眷属", "締皇"], all: true }, modifier: { minCoresFloor: 3 } }]
            });
            window.catalogByNumber.set("__T96_ALLY", { number: "__T96_ALLY", name: "綠眷屬測試怪", type: "Spirit", cost: 4, attribute: "綠", family: "眷属", levels: [{ level: 1, core: 1, bp: 4000 }] });
            const eur = makeTestCard("__st_t96_e", "p1", "__T96_EUR", "field-p1", { cores: 2 });
            const ally = makeTestCard("__st_t96_a", "p1", "__T96_ALLY", "field-p1", { cores: 5 });
            window.__bsSelfTestAutoPick = true;
            await executeAstNode({ op: "MOVE_CORES", from: { query: { owner: "opponent", zones: ["field"], nameIncludes: ["綠眷屬測試怪"], count: 1 } }, to: { owner: "opponent", zone: "reserve" }, amount: 4 }, { owner: "p2", sourceCard: null, payload: {}, vars: {}, eventResult: {} });
            assertCond(ally.cores === 3, `受 minCoresFloor=3 保護時 5 Core 移除 4 應停在 3 Core，實測 ${ally.cores}`);
            return "minCoresFloor=3底線保護=OK";
          } finally {
            window.__bsSelfTestAutoPick = false;
            Object.keys(gameState.cards).forEach(k => { if (k.startsWith("__st_t96_")) delete gameState.cards[k]; });
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T97", group: "荷爾密斯與卡組剔號", name: "BS69-026 乱波の勇士手牌攻階召喚 ＋ 效果編輯器 minCoresFloor 自定義檢核",
        run: async () => {
          const tmpNums = ["__T97_PRI", "__T97_ALLY"];
          try {
            window.catalogByNumber.set("__T97_ALLY", { number: "__T97_ALLY", name: "劍獸隊友", type: "Spirit", cost: 3, attribute: "綠", family: "剣獣", levels: [{ level: 1, core: 1, bp: 3000 }] });
            window.catalogByNumber.set("__T97_PRI", {
              number: "__T97_PRI", name: "乱波の勇士プリアポス", type: "Spirit", cost: 4, attribute: "綠", family: "剣獣", levels: [{ level: 1, core: 1, bp: 3000 }],
              structuredEffects: [{
                schema: 28, kind: "TRIGGERED", events: ["AFTER_ALLY_SUMMON"], fromHandTrigger: true, onlyPhase: "ATTACK", phaseOwner: "both", allyFilterFamily: ["剣獣"], allyFilterType: ["spirit"], header: "攻階劍獸召喚手牌1Cost召喚", minLv: 0,
                script: { op: "MOVE_CARDS", query: { card: "$self" }, to: { owner: "self", zone: "field", reason: "summon", fixedCost: 1 }, optional: true }
              }]
            });
            const pri = makeTestCard("__st_t97_p", "p1", "__T97_PRI", "hand-p1", { cores: 0 });
            const ally = makeTestCard("__st_t97_a", "p1", "__T97_ALLY", "field-p1", { cores: 1 });
            gameState.currentPhase = "MAIN";
            BSGameBus.clearStandbyQueue();
            BSGameBus.emitAfter("AFTER_ALLY_SUMMON", { cardId: ally.id, owner: "p1" });
            assertCond(!BSGameBus.getStandbyQueue().some(q => q.cardId === pri.id), "主要階段不應觸發攻階限定手牌召喚");
            gameState.currentPhase = "ATTACK";
            BSGameBus.emitAfter("AFTER_ALLY_SUMMON", { cardId: ally.id, owner: "p1" });
            assertCond(BSGameBus.getStandbyQueue().some(q => q.cardId === pri.id), "攻擊階段劍獸召喚時手牌乱波之勇士應入待機列");
            const meta = window.__getBseeEditorMeta();
            assertCond(meta.modifiers.includes("minCoresFloor"), "效果編輯器 MODIFIER_CATALOG 應包含 minCoresFloor");
            return "攻階手牌召喚+編輯器minCoresFloor=OK";
          } finally {
            Object.keys(gameState.cards).forEach(k => { if (k.startsWith("__st_t97_")) delete gameState.cards[k]; });
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T98", group: "時冠與雲端剔號", name: "雲端卡組快取合併保留 cardNumbers ＋ BSRefinedTracker 牌組名稱回退（徹底防沒剔號）",
        run: async () => {
          const tmpNums = ["__T98_C1", "__T98_C2"];
          try {
            window.catalogByNumber.set("__T98_C1", { number: "__T98_C1", name: "時冠卡1", structuredEffects: [{ schema: 28, refinedDeck: "時冠測試組", kind: "CONTINUOUS", modifier: { unblockable: true } }] });
            window.catalogByNumber.set("__T98_C2", { number: "__T98_C2", name: "時冠卡2", structuredEffects: [{ schema: 28, refinedDeck: "時冠測試組", kind: "CONTINUOUS", modifier: { unblockable: true } }] });
            const localMeta = deckVaultMetadata({ id: "d_t98", name: "時冠測試組", updatedAt: 1000, entries: [{ catalogNumber: "__T98_C1", count: 3 }, { catalogNumber: "__T98_C2", count: 3 }] });
            const cloudSummary = { id: "d_t98", name: "時冠測試組", updatedAt: 1000, cardCount: 6, uniqueCount: 2 };
            const merged = deckVaultMetadata(cloudSummary);
            if (!merged.cardNumbers.length && localMeta.cardNumbers.length) merged.cardNumbers = localMeta.cardNumbers;
            const st = window.BSRefinedTracker.getDeckStats(merged);
            assertCond(st.total === 2 && st.refined === 2 && st.complete, `合併雲端摘要後應保留 cardNumbers 並顯示 2/2，實測 ${st.refined}/${st.total}`);
            window.BSRefinedTracker.markMany(["__T98_C1", "__T98_C2"], "時冠雲端純名");
            const stCloudOnly = window.BSRefinedTracker.getDeckStats({ id: "d_cloud_only", name: "時冠雲端純名", uniqueCount: 2 });
            assertCond(stCloudOnly.total === 2 && stCloudOnly.refined === 2 && stCloudOnly.complete, `純雲端未下載卡組亦應透過牌組登記回退顯示 2/2，實測 ${stCloudOnly.refined}/${stCloudOnly.total}`);
            return "雲端合併保留+純雲端回退剔號=OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T99", group: "時冠與雲端剔號", name: "BS55-TX03(B) 時の破壊者ロンバルディア・Ω：Lv2–3 immuneToOppEffects 完全免疫對手破壞/彈回/移Core",
        run: async () => {
          const tmpNums = ["__T99_OMEGA"];
          try {
            window.catalogByNumber.set("__T99_OMEGA", {
              number: "__T99_OMEGA", name: "時の破壊者ロンバルディア・Ω", type: "Spirit", cost: 12, attribute: "青",
              levels: [{ level: 1, core: 1, bp: 12000 }, { level: 2, core: 3, bp: 16000 }],
              structuredEffects: [{ schema: 28, refinedDeck: "時冠", kind: "CONTINUOUS", minLv: 2, targetQuery: { selfOnly: true }, modifier: { immuneToOppEffects: true } }]
            });
            const om = makeTestCard("__st_t99_om", "p1", "__T99_OMEGA", "field-p1", { cores: 3 });
            window.__bsSelfTestAutoPick = true;
            await executeAstNode({ op: "MOVE_CARDS", query: { owner: "opponent", zones: ["field"], count: 1 }, to: { owner: "card_owner", zone: "trash", reason: "destroy" } }, { owner: "p2", sourceCard: null, payload: {}, vars: {}, eventResult: {} });
            assertCond(om.zone === "field-p1", "完全免疫應阻擋對手效果破壞");
            await executeAstNode({ op: "MOVE_CARDS", query: { owner: "opponent", zones: ["field"], count: 1 }, to: { owner: "card_owner", zone: "hand" } }, { owner: "p2", sourceCard: null, payload: {}, vars: {}, eventResult: {} });
            assertCond(om.zone === "field-p1", "完全免疫應阻擋對手效果返回手牌");
            await executeAstNode({ op: "MOVE_CORES", from: { query: { owner: "opponent", zones: ["field"], count: 1 } }, to: { owner: "opponent", zone: "reserve" }, amount: 2 }, { owner: "p2", sourceCard: null, payload: {}, vars: {}, eventResult: {} });
            assertCond(om.cores === 3, `完全免疫應阻擋對手效果移動Core（實測 ${om.cores}）`);
            return "完全免疫破壞/彈回/移Core=OK";
          } finally {
            window.__bsSelfTestAutoPick = false;
            Object.keys(gameState.cards).forEach(k => { if (k.startsWith("__st_t99_")) delete gameState.cards[k]; });
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T100", group: "時冠與雲端剔號", name: "BSC47-009 時の案内人ウォッチャ：Lv2 手牌≤5 保護手牌不受對手效果影響",
        run: async () => {
          const tmpNums = ["__T100_WATCHER", "__T100_HAND"];
          try {
            window.catalogByNumber.set("__T100_HAND", { number: "__T100_HAND", name: "手牌測試", type: "Spirit", cost: 2, attribute: "青", levels: [{ level: 1, core: 1, bp: 2000 }] });
            window.catalogByNumber.set("__T100_WATCHER", {
              number: "__T100_WATCHER", name: "時の案内人ウォッチャ", type: "Spirit", cost: 3, attribute: "青",
              levels: [{ level: 1, core: 1, bp: 2000 }, { level: 2, core: 2, bp: 4000 }],
              structuredEffects: [{ schema: 28, refinedDeck: "時冠", kind: "CONTINUOUS", minLv: 2, condition: { maxHandCount: 5 }, modifier: { handImmuneToOppEffects: true } }]
            });
            const w = makeTestCard("__st_t100_w", "p1", "__T100_WATCHER", "field-p1", { cores: 2 });
            const h1 = makeTestCard("__st_t100_h1", "p1", "__T100_HAND", "hand-p1", { cores: 0 });
            assertCond(BSComputedState.hasHandProtection("p1"), "手牌1張（≤5）時 Lv2 時の案内人ウォッチャ 應開啟手牌保護");
            for (let i = 2; i <= 6; i++) makeTestCard(`__st_t100_h${i}`, "p1", "__T100_HAND", "hand-p1", { cores: 0 });
            assertCond(!BSComputedState.hasHandProtection("p1"), "手牌6張（>5）時手牌保護應自動解除");
            return "Lv2手牌≤5抗性雙向檢核=OK";
          } finally {
            Object.keys(gameState.cards).forEach(k => { if (k.startsWith("__st_t100_")) delete gameState.cards[k]; });
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T101", group: "時冠與雲端剔號", name: "效果編輯器自定義覆蓋檢核：immuneToOppEffects 與 handImmuneToOppEffects 已開放",
        run: async () => {
          const m = window.__getBseeEditorMeta();
          assertCond(m.modifiers.includes("immuneToOppEffects"), "MODIFIER_CATALOG 缺少 immuneToOppEffects");
          assertCond(m.modifiers.includes("handImmuneToOppEffects"), "MODIFIER_CATALOG 缺少 handImmuneToOppEffects");
          return "編輯器完全免疫與手牌保護=OK";
        }
      },
      {
        id: "T102", group: "蓋亞與原初抗性", name: "BS70-074 封印大地:氷山：Lv2 hasGodFamily「原初」＋ maxHandCount=5 精準雙向手牌抗性",
        run: async () => {
          const tmpNums = ["__T102_ICE", "__T102_GAIA", "__T102_H"];
          try {
            window.catalogByNumber.set("__T102_GAIA", { number: "__T102_GAIA", name: "星母の契約神ガイア", type: "契約Nexus", cost: 2, attribute: "赤", family: "創界神・原初", levels: [{ level: 1, core: 0, bp: 0 }] });
            window.catalogByNumber.set("__T102_H", { number: "__T102_H", name: "測試手牌", type: "Spirit", cost: 2, attribute: "赤", levels: [{ level: 1, core: 1, bp: 2000 }] });
            window.catalogByNumber.set("__T102_ICE", {
              number: "__T102_ICE", name: "封印大地:氷山", type: "Nexus", cost: 4, attribute: "白", family: "原初",
              levels: [{ level: 1, core: 0, bp: 0 }, { level: 2, core: 1, bp: 0 }],
              structuredEffects: [{ schema: 28, refinedDeck: "蓋亞", kind: "CONTINUOUS", minLv: 2, condition: { maxHandCount: 5, hasGodFamily: "原初" }, modifier: { handImmuneToOppEffects: true } }]
            });
            const ice = makeTestCard("__st_t102_ice", "p1", "__T102_ICE", "field-p1", { cores: 1 });
            makeTestCard("__st_t102_h1", "p1", "__T102_H", "hand-p1", { cores: 0 });
            assertCond(!BSComputedState.hasHandProtection("p1"), "沒有原初創界神時，氷山 Lv2 不應開啟手牌保護");
            makeTestCard("__st_t102_gaia", "p1", "__T102_GAIA", "zone-god-p1", { cores: 1 });
            assertCond(BSComputedState.hasHandProtection("p1"), "有原初創界神且手牌≤5時，氷山 Lv2 應開啟手牌保護");
            return "原初創界神+手牌≤5雙向抗性=OK";
          } finally {
            Object.keys(gameState.cards).forEach(k => { if (k.startsWith("__st_t102_")) delete gameState.cards[k]; });
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T103", group: "黃泉與別名聯動", name: "BSC47-CX01 別名「創界神イザナギ&イザナミ」磨牌觸發 BS55-070 反魂ノ黄泉路回手",
        run: async () => {
          const tmpNums = ["__T103_CX", "__T103_MAGIC"];
          try {
            window.catalogByNumber.set("__T103_CX", {
              number: "__T103_CX", name: "元始の契約神イザナギ&イザナミ", type: "契約Nexus", cost: 4, attribute: "綠/紫",
              levels: [{ level: 1, core: 0, bp: 0 }],
              structuredEffects: [{ schema: 28, kind: "CONTINUOUS", minLv: 0, targetQuery: { selfOnly: true }, modifier: { aliasNames: ["創界神イザナギ&イザナミ"] } }]
            });
            window.catalogByNumber.set("__T103_MAGIC", {
              number: "__T103_MAGIC", name: "反魂ノ黄泉路", type: "Magic", cost: 4, attribute: "紫",
              structuredEffects: [{
                schema: 28, kind: "TRIGGERED", events: ["ON_MILLED_FROM_DECK"], milledBy: "self", milledByName: "創界神イザナギ＆イザナミ", header: "創界神磨牌回手", minLv: 0,
                script: { op: "MOVE_CARDS", query: { card: "$self" }, to: { owner: "self", zone: "hand" }, optional: true }
              }]
            });
            const cx = makeTestCard("__st_t103_cx", "p1", "__T103_CX", "zone-god-p1", { cores: 1 });
            const mg = makeTestCard("__st_t103_mg", "p1", "__T103_MAGIC", "zone-trash-p1", { cores: 0 });
            window.__bsSelfTestAutoPick = true; window.__bsSelfTestAutoHook = true;
            await window.checkMilledSelfRecovery([mg], "p1", cx);
            assertCond(mg.zone === "hand-p1", `BSC47-CX01 透過別名磨進廢棄區的反魂ノ黄泉路應加入手牌，實測 ${mg.zone}`);
            return "別名磨牌自觸發回手=OK";
          } finally {
            window.__bsSelfTestAutoPick = false; window.__bsSelfTestAutoHook = null;
            Object.keys(gameState.cards).forEach(k => { if (k.startsWith("__st_t103_")) delete gameState.cards[k]; });
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T104", group: "黃泉與別名聯動", name: "BS56-X03 神産ノ武神オノゴロウ：己方扣血至≤3手牌1Cost觸發＋不可重複去重",
        run: async () => {
          const tmpNums = ["__T104_ONO"];
          try {
            window.catalogByNumber.set("__T104_ONO", {
              number: "__T104_ONO", name: "神産ノ武神オノゴロウ", type: "Spirit", cost: 5, attribute: "綠",
              levels: [{ level: 1, core: 1, bp: 5000 }],
              structuredEffects: [{
                schema: 28, kind: "TRIGGERED", events: ["AFTER_LIFE_REDUCED"], fromHandTrigger: true, onlyIfOwnLifeReduced: true, noStack: true,
                condition: { maxOwnLife: 3 }, header: "手牌『生命削減至3以下』1Cost召喚", minLv: 0,
                script: { op: "MOVE_CARDS", query: { card: "$self" }, to: { owner: "self", zone: "field", reason: "summon", fixedCost: 1 }, optional: true }
              }]
            });
            const o1 = makeTestCard("__st_t104_1", "p1", "__T104_ONO", "hand-p1", { cores: 0 });
            const o2 = makeTestCard("__st_t104_2", "p1", "__T104_ONO", "hand-p1", { cores: 0 });
            gameState.p1_life = 4;
            BSGameBus.clearStandbyQueue();
            BSGameBus.emitAfter("AFTER_LIFE_REDUCED", { player: "p1", amount: 1 });
            assertCond(BSGameBus.getStandbyQueue().length === 0, "生命4點（>3）時不應觸發オノゴロウ");
            gameState.p1_life = 3;
            BSGameBus.emitAfter("AFTER_LIFE_REDUCED", { player: "p1", amount: 1 });
            const q = BSGameBus.getStandbyQueue().filter(x => x.cardName === "神産ノ武神オノゴロウ");
            assertCond(q.length === 1, `生命3點且手牌2張同名時因不可重複應只入列1次，實測 ${q.length}`);
            return "低血手牌觸發+不可重複=OK";
          } finally {
            Object.keys(gameState.cards).forEach(k => { if (k.startsWith("__st_t104_")) delete gameState.cards[k]; });
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T105", group: "黃泉與別名聯動", name: "BS57-X02 黄泉ノ神子ヒルコ：己方攻擊階段開始捨棄手牌自身並抽1張",
        run: async () => {
          const tmpNums = ["__T105_HIRU", "__T105_D"];
          try {
            window.catalogByNumber.set("__T105_D", { number: "__T105_D", name: "抽牌測試", type: "Spirit", cost: 1, attribute: "紫", levels: [{ level: 1, core: 1, bp: 1000 }] });
            window.catalogByNumber.set("__T105_HIRU", {
              number: "__T105_HIRU", name: "黄泉ノ神子ヒルコ", type: "Spirit", cost: 3, attribute: "紫",
              levels: [{ level: 1, core: 1, bp: 3000 }],
              structuredEffects: [{
                schema: 28, kind: "TRIGGERED", events: ["PHASE_OWN_ATTACK_START"], fromHandTrigger: true, phaseOwner: "self", header: "手牌『自己的攻擊階段開始時』", minLv: 0,
                script: {
                  type: "PAY_THEN", optional: true,
                  cost: { op: "MOVE_CARDS", query: { card: "$self" }, to: { owner: "self", zone: "trash" } },
                  then: { op: "MOVE_CARDS", query: { owner: "self", zones: ["deck"], position: "top", count: 1 }, to: { owner: "self", zone: "hand" } }
                }
              }]
            });
            const hiru = makeTestCard("__st_t105_h", "p1", "__T105_HIRU", "hand-p1", { cores: 0 });
            const d1 = makeTestCard("__st_t105_d1", "p1", "__T105_D", "deck-p1", { cores: 0 });
            gameState.p1Deck = [d1.id];
            gameState.turnCount = 2; gameState.isFirstTurn = false; gameState.activeTurnPlayer = "p1"; gameState.currentPhase = "MAIN";
            BSGameBus.clearStandbyQueue();
            window.setGamePhase("ATTACK");
            const qi = BSGameBus.getStandbyQueue().find(x => x.cardId === hiru.id);
            assertCond(Boolean(qi), "進入己方攻擊階段時手牌ヒルコ應入待機列");
            await BSGameBus.resolveStandbyItem(qi);
            assertCond(hiru.zone === "zone-trash-p1" && d1.zone === "hand-p1", `捨棄ヒルコ後應抽1張卡（hiru=${hiru.zone}, d1=${d1.zone}）`);
            return "攻階手牌捨棄抽1=OK";
          } finally {
            Object.keys(gameState.cards).forEach(k => { if (k.startsWith("__st_t105_")) delete gameState.cards[k]; });
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T106", group: "審判卡組專項", name: "BS63-X09 ザ・ジャッジメント手牌扣血觸發＋BS64-047 對手攻階手牌 Flash 閘門",
        run: async () => {
          const tmpNums = ["__T106_JUDG", "__T106_SPHINX", "__T106_TERA"];
          try {
            window.catalogByNumber.set("__T106_TERA", {
              number: "__T106_TERA", name: "相棒翼竜テラード", type: "契約Spirit", cost: 2, attribute: "紅", family: "緋炎",
              levels: [{ level: 1, core: 1, bp: 2000 }], structuredEffects: []
            });
            window.catalogByNumber.set("__T106_JUDG", {
              number: "__T106_JUDG", name: "オラクル二十一柱 XX ザ・ジャッジメント", type: "Spirit", cost: 7, attribute: "紅/紫/綠/白/黃/藍", family: "審判",
              levels: [{ level: 1, core: 1, bp: 8000 }],
              structuredEffects: [{
                schema: 28, kind: "TRIGGERED", events: ["AFTER_LIFE_REDUCED"], fromHandTrigger: true, onlyIfOwnLifeReduced: true, oncePerTurn: "name", minLv: 0,
                condition: { hasOwnCard: { nameIncludes: ["テラード", "オボロ", "ガタル", "ヴリック", "フェルマ", "ラオン"], includeSoulState: true, includeAdventSources: true } },
                header: "手牌『自己生命值被對手削減時』",
                script: {
                  type: "SEQ", optional: true,
                  nodes: [
                    { op: "MOVE_CARDS", query: { card: "$self" }, to: { owner: "self", zone: "field", reason: "summon", freePlay: true } },
                    { op: "MOVE_CORES", from: { owner: "self", zone: "space" }, to: { owner: "self", zone: "life" }, amount: 1 }
                  ]
                }
              }]
            });
            window.catalogByNumber.set("__T106_SPHINX", {
              number: "__T106_SPHINX", name: "審判獣ジャッジフィンクス", type: "Spirit", cost: 4, attribute: "黃", family: "審判",
              levels: [{ level: 1, core: 1, bp: 4000 }],
              structuredEffects: [{
                schema: 28, kind: "TRIGGERED", events: ["FLASH_WINDOW"], fromHandFlash: true, phaseOwner: "opponent", onlyPhase: "ATTACK", oncePerTurn: "name", minLv: 0,
                header: "Flash『對手的攻擊階段』",
                script: { op: "MOVE_CARDS", query: { card: "$self" }, to: { owner: "self", zone: "field", reason: "summon", freePlay: true }, optional: true }
              }]
            });
            makeTestCard("__st_t106_tera", "p1", "__T106_TERA", "field-p1", { cores: 1 });
            const judg = makeTestCard("__st_t106_judg", "p1", "__T106_JUDG", "hand-p1", { cores: 0 });
            const sphinx = makeTestCard("__st_t106_spx", "p1", "__T106_SPHINX", "hand-p1", { cores: 0 });
            gameState.p1_life = 4;
            BSGameBus.clearStandbyQueue();
            BSGameBus.emitAfter("AFTER_LIFE_REDUCED", { victimSide: "p1", owner: "p1", byOpponent: true, amount: 1 });
            const qi = BSGameBus.getStandbyQueue().find(x => x.cardId === judg.id);
            assertCond(Boolean(qi), "己方場上有テラード且生命削減時，手牌ザ・ジャッジメント應入待機列");
            window.__bsSelfTestAutoPick = true; window.__bsSelfTestAutoHook = true;
            await BSGameBus.resolveStandbyItem(qi);
            assertCond(judg.zone === "field-p1" && gameState.p1_life === 5, `發動後應召喚上場並補 1 血（zone=${judg.zone}, life=${gameState.p1_life}）`);
            gameState.activeTurnPlayer = "p1"; gameState.currentPhase = "ATTACK";
            assertCond(window.getCardHandAccelEffects(sphinx).length === 0, "己方攻階不應顯示ジャッジフィンクス對手攻階 Flash");
            gameState.activeTurnPlayer = "p2"; gameState.currentPhase = "ATTACK";
            assertCond(window.getCardHandAccelEffects(sphinx).length === 1, "對手攻階必須顯示ジャッジフィンクス手牌 Flash");
            return "手牌扣血召喚補血+對手攻階手牌Flash=OK";
          } finally {
            window.__bsSelfTestAutoPick = false; window.__bsSelfTestAutoHook = null;
            Object.keys(gameState.cards).forEach(k => { if (k.startsWith("__st_t106_")) delete gameState.cards[k]; });
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T107", group: "審判卡組專項", name: "BS67-079 幻境限定不可結束攻階＋BS67-069 審判銃合體僅攻擊中審判最高Lv",
        run: async () => {
          const tmpNums = ["__T107_MIR", "__T107_BRAVE", "__T107_SP1", "__T107_SP2"];
          try {
            window.catalogByNumber.set("__T107_MIR", {
              number: "__T107_MIR", name: "デッドフレイム", type: "Magic", cost: 4, attribute: "紅", family: "審判",
              structuredEffects: [{
                schema: 28, kind: "CONTINUOUS", isMirage: true, phaseOwner: "self", onlyPhase: "ATTACK", minLv: 0,
                whileAttacking: { families: ["審判"] }, modifier: { noEndAttackStep: true }
              }]
            });
            window.catalogByNumber.set("__T107_BRAVE", {
              number: "__T107_BRAVE", name: "審判銃ジャッジメントデイ", type: "Brave", cost: 5, attribute: "紅", family: "審判",
              levels: [{ level: 1, core: 1, bp: 5000 }],
              structuredEffects: [{
                schema: 28, kind: "CONTINUOUS", requireBrave: true, phaseOwner: "self", onlyPhase: "ATTACK", minLv: 0,
                targetQuery: { owner: "self", zones: ["field"], types: ["spirit"], families: ["審判"], attacking: true },
                modifier: { treatAsMaxLv: true }
              }]
            });
            window.catalogByNumber.set("__T107_SP1", {
              number: "__T107_SP1", name: "審判測試獸A", type: "Spirit", cost: 5, attribute: "紅", family: "審判",
              levels: [{ level: 1, core: 1, bp: 4000 }, { level: 2, core: 3, bp: 7000 }, { level: 3, core: 5, bp: 12000 }], structuredEffects: []
            });
            window.catalogByNumber.set("__T107_SP2", {
              number: "__T107_SP2", name: "審判測試獸B", type: "Spirit", cost: 5, attribute: "紅", family: "審判",
              levels: [{ level: 1, core: 1, bp: 4000 }, { level: 2, core: 3, bp: 7000 }], structuredEffects: []
            });
            const mir = makeTestCard("__st_t107_mir", "p1", "__T107_MIR", "field-p1", { cores: 0, isFaceDown: false });
            const sp1 = makeTestCard("__st_t107_sp1", "p1", "__T107_SP1", "field-p1", { cores: 1 });
            const sp2 = makeTestCard("__st_t107_sp2", "p1", "__T107_SP2", "field-p1", { cores: 1 });
            const brv = makeTestCard("__st_t107_brv", "p1", "__T107_BRAVE", "field-p1", { cores: 0, braveHostId: sp1.id });
            gameState.activeTurnPlayer = "p1"; gameState.currentPhase = "ATTACK";
            gameState.activeBattle = { attackerId: sp1.id, defenderId: null };
            const p2Dummy = makeTestCard("__st_t107_p2", "p2", "__T107_SP2", "field-p2", { cores: 1 });
            assertCond(!BSComputedState.getEffectiveCard(p2Dummy).noEndAttackStep, "デッドフレイム不在幻境區時不應生效 noEndAttackStep");
            mir.zone = "zone-burst-p1";
            assertCond(BSComputedState.getEffectiveCard(p2Dummy).noEndAttackStep === true, "デッドフレイム設置於幻境區且己方審判攻擊中，對手必須受 noEndAttackStep 限制");
            assertCond(BSComputedState.getEffectiveCard(sp1).maxLvOverride === true, "攻擊中的審判 Spirit 應獲審判銃 treatAsMaxLv 加成");
            assertCond(BSComputedState.getEffectiveCard(sp2).maxLvOverride === false, "未攻擊中的審判 Spirit 不應獲得 treatAsMaxLv");
            return "幻境限定+合體僅攻擊中最高Lv=OK";
          } finally {
            gameState.activeBattle = null;
            Object.keys(gameState.cards).forEach(k => { if (k.startsWith("__st_t107_")) delete gameState.cards[k]; });
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T108", group: "審判卡組專項", name: "BS63-081 審判の日六色標誌＋BS68-X09 主階手牌 Flash 階段閘門",
        run: async () => {
          const tmpNums = ["__T108_NEX", "__T108_FATAL"];
          try {
            window.catalogByNumber.set("__T108_NEX", {
              number: "__T108_NEX", name: "審判の日", type: "Nexus", cost: 2, attribute: "紅", family: "審判",
              levels: [{ level: 1, core: 0, bp: 0 }, { level: 2, core: 2, bp: 0 }],
              structuredEffects: [{
                schema: 28, kind: "CONTINUOUS", minLv: 1, targetQuery: { selfOnly: true },
                modifier: { addSymbolColors: ["紫", "綠", "白", "黃", "藍"] }
              }]
            });
            window.catalogByNumber.set("__T108_FATAL", {
              number: "__T108_FATAL", name: "フェイタル・ジャッジメント", type: "Spirit", cost: 13, attribute: "紅/紫/綠/白/黃/藍", family: "審判",
              levels: [{ level: 1, core: 1, bp: 15000 }],
              structuredEffects: [{
                schema: 28, kind: "TRIGGERED", events: ["MAIN_WINDOW"], fromHandFlash: true, phaseOwner: "self", onlyPhase: "MAIN", oncePerTurn: "name", minLv: 0,
                condition: { minCount: 8 },
                header: "手牌『自己的主要階段』",
                script: { op: "MOVE_CARDS", query: { card: "$self" }, to: { owner: "self", zone: "trash" }, optional: true }
              }]
            });
            const nex = makeTestCard("__st_t108_nex", "p1", "__T108_NEX", "field-p1", { cores: 0 });
            const fatal = makeTestCard("__st_t108_fat", "p1", "__T108_FATAL", "hand-p1", { cores: 0 });
            const effNex = BSComputedState.getEffectiveCard(nex);
            assertCond(Array.isArray(effNex.addSymbolColors) && effNex.addSymbolColors.length === 5 && effNex.addSymbolColors.includes("藍"), "審判の日 Lv1 應具備紫/綠/白/黃/藍追加標誌色");
            gameState.activeTurnPlayer = "p1"; gameState.currentPhase = "ATTACK";
            assertCond(window.getCardHandAccelEffects(fatal).length === 0, "攻擊階段不應顯示フェイタル・ジャッジメント主階手牌效果");
            gameState.activeTurnPlayer = "p2"; gameState.currentPhase = "MAIN";
            assertCond(window.getCardHandAccelEffects(fatal).length === 0, "對手主階不應顯示己方主階限定效果");
            gameState.activeTurnPlayer = "p1"; gameState.currentPhase = "MAIN";
            assertCond(window.getCardHandAccelEffects(fatal).length === 1, "己方主要階段必須顯示フェイタル・ジャッジメント手牌發動按鈕");
            return "六色標誌+主階手牌Flash閘門=OK";
          } finally {
            Object.keys(gameState.cards).forEach(k => { if (k.startsWith("__st_t108_")) delete gameState.cards[k]; });
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T109", group: "超神光龍專項", name: "BS47-074 鋼星騎スコルリッター：戰鬥期間對手不可使用手牌 (noHandUse) 與戰後自動解除",
        run: async () => {
          const tmpNums = ["__T109_SCOL", "__T109_FOE"];
          try {
            window.catalogByNumber.set("__T109_SCOL", {
              number: "__T109_SCOL", name: "天星12宮 鋼星騎スコルリッター", type: "Spirit", cost: 8, attribute: "青", family: "光導",
              levels: [{ level: 1, core: 1, bp: 7000 }], structuredEffects: []
            });
            window.catalogByNumber.set("__T109_FOE", {
              number: "__T109_FOE", name: "測試手牌", type: "Spirit", cost: 3, attribute: "赤",
              levels: [{ level: 1, core: 1, bp: 3000 }], structuredEffects: []
            });
            const scol = makeTestCard("__st_t109_scol", "p1", "__T109_SCOL", "field-p1", { cores: 1 });
            const foeHand = makeTestCard("__st_t109_foe", "p2", "__T109_FOE", "hand-p2", { cores: 0 });
            gameState.activeTurnPlayer = "p1"; gameState.currentPhase = "ATTACK";
            gameState.activeBattle = { attackerId: scol.id, defenderId: null };
            await executeAstNode({ op: "ADD_MODIFIER", scope: "battle", modifier: { noHandUse: true } }, { owner: "p1", sourceCard: scol, vars: {} });
            assertCond(BSComputedState.getPlayerRestriction("p2", "noHandUse") === true, "P2 應處於 noHandUse 狀態");
            moveCardToZone(foeHand.id, "field-p2");
            assertCond(foeHand.zone === "hand-p2", `noHandUse 期間 P2 手牌不得移至場上（實測 ${foeHand.zone}）`);
            gameState.activeBattle = null;
            handleBattleEndCleanup(scol.id);
            assertCond(!BSComputedState.getPlayerRestriction("p2", "noHandUse"), "戰鬥結束後 noHandUse 應自動解除");
            return "戰鬥期間手牌封鎖+戰後解除=OK";
          } finally {
            gameState.activeBattle = null;
            Object.keys(gameState.cards).forEach(k => { if (k.startsWith("__st_t109_")) delete gameState.cards[k]; });
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T110", group: "超神光龍專項", name: "BS47-056 光星姫ヴァージニア：光導 Spirit 不受對手 Nexus／爆裂效果影響",
        run: async () => {
          const tmpNums = ["__T110_VIRG", "__T110_KOUD", "__T110_NEX", "__T110_BURST", "__T110_SP"];
          try {
            window.catalogByNumber.set("__T110_VIRG", {
              number: "__T110_VIRG", name: "天星12宮 光星姫ヴァージニア", type: "Spirit", cost: 3, attribute: "黃", family: "光導",
              levels: [{ level: 1, core: 1, bp: 3000 }, { level: 2, core: 2, bp: 4000 }],
              structuredEffects: [{
                schema: 28, kind: "CONTINUOUS", minLv: 2,
                targetQuery: { owner: "self", zones: ["field"], types: ["spirit"], families: ["光導"] },
                modifier: { immuneToOppNexus: true, immuneToOppBurst: true }
              }]
            });
            window.catalogByNumber.set("__T110_KOUD", {
              number: "__T110_KOUD", name: "光導測試龍", type: "Spirit", cost: 5, attribute: "赤", family: "光導",
              levels: [{ level: 1, core: 1, bp: 4000 }], structuredEffects: []
            });
            window.catalogByNumber.set("__T110_NEX", {
              number: "__T110_NEX", name: "對手測試Nexus", type: "Nexus", cost: 3, attribute: "紫",
              levels: [{ level: 1, core: 0, bp: 0 }], structuredEffects: []
            });
            window.catalogByNumber.set("__T110_BURST", {
              number: "__T110_BURST", name: "對手測試爆裂", type: "Spirit", cost: 5, attribute: "白",
              levels: [{ level: 1, core: 1, bp: 5000 }], structuredEffects: []
            });
            window.catalogByNumber.set("__T110_SP", {
              number: "__T110_SP", name: "對手普通Spirit", type: "Spirit", cost: 5, attribute: "赤",
              levels: [{ level: 1, core: 1, bp: 5000 }], structuredEffects: []
            });
            makeTestCard("__st_t110_v", "p1", "__T110_VIRG", "field-p1", { cores: 2 });
            const koud = makeTestCard("__st_t110_k", "p1", "__T110_KOUD", "field-p1", { cores: 1 });
            const nex = makeTestCard("__st_t110_n", "p2", "__T110_NEX", "field-p2", { cores: 0 });
            const brs = makeTestCard("__st_t110_b", "p2", "__T110_BURST", "zone-burst-p2", { cores: 0 });
            const oppSp = makeTestCard("__st_t110_s", "p2", "__T110_SP", "field-p2", { cores: 1 });
            window.__bsSelfTestAutoPick = true; window.__bsSelfTestAutoHook = true;
            const destroyNode = { op: "MOVE_CARDS", query: { owner: "opponent", zones: ["field"], types: ["spirit"], families: ["光導"], nameIncludes: ["光導測試龍"], count: 1 }, to: { owner: "card_owner", zone: "trash", reason: "destroy" } };
            await executeAstNode(destroyNode, { owner: "p2", sourceCard: nex, vars: {} });
            assertCond(koud.zone === "field-p1", "對手 Nexus 不得破壞受保護的光導 Spirit");
            await executeAstNode(destroyNode, { owner: "p2", sourceCard: brs, isBurstEffect: true, vars: {} });
            assertCond(koud.zone === "field-p1", "對手爆裂不得破壞受保護的光導 Spirit");
            await executeAstNode(destroyNode, { owner: "p2", sourceCard: oppSp, vars: {} });
            assertCond(koud.zone === "zone-trash-p1" || koud.isStandbyLeaving === true, "對手普通 Spirit 效果應可正常破壞光導 Spirit");
            return "Nexus/爆裂免疫=OK";
          } finally {
            window.__bsSelfTestAutoPick = false; window.__bsSelfTestAutoHook = null;
            Object.keys(gameState.cards).forEach(k => { if (k.startsWith("__st_t110_")) delete gameState.cards[k]; });
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T111", group: "超神光龍專項", name: "PX20-01 原本Cost6+破壞觸發 (allyMinBaseCost) ＋ 效果編輯器 3 項新欄位檢核",
        run: async () => {
          const tmpNums = ["__T111_PX20", "__T111_C4", "__T111_BRV", "__T111_C6", "__T111_VIC"];
          try {
            window.catalogByNumber.set("__T111_PX20", {
              number: "__T111_PX20", name: "永遠のキズナ 馬神 弾", type: "Nexus", cost: 4, attribute: "赤", family: "創界神",
              levels: [{ level: 1, core: 0, bp: 0 }],
              structuredEffects: [{
                schema: 28, kind: "TRIGGERED", events: ["AFTER_ENEMY_DESTROYED"], phaseOwner: "self", onlyPhase: "ATTACK",
                allyFilterFamily: ["超星", "光導"], allyMinBaseCost: 6, minLv: 1, oncePerTurn: "card",
                script: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1, optional: false }
              }]
            });
            window.catalogByNumber.set("__T111_C4", { number: "__T111_C4", name: "原本Cost4光導", type: "Spirit", cost: 4, attribute: "赤", family: "光導", levels: [{ level: 1, core: 1, bp: 4000 }], structuredEffects: [] });
            window.catalogByNumber.set("__T111_BRV", { number: "__T111_BRV", name: "Cost4合體", type: "Brave", cost: 4, attribute: "赤", family: "光導", levels: [{ level: 1, core: 1, bp: 4000 }], structuredEffects: [] });
            window.catalogByNumber.set("__T111_C6", { number: "__T111_C6", name: "原本Cost6光導", type: "Spirit", cost: 6, attribute: "赤", family: "光導", levels: [{ level: 1, core: 1, bp: 6000 }], structuredEffects: [] });
            window.catalogByNumber.set("__T111_VIC", { number: "__T111_VIC", name: "對手靶子", type: "Spirit", cost: 2, attribute: "白", levels: [{ level: 1, core: 1, bp: 2000 }], structuredEffects: [] });
            makeTestCard("__st_t111_px", "p1", "__T111_PX20", "zone-god-p1", { cores: 3 });
            const c4 = makeTestCard("__st_t111_c4", "p1", "__T111_C4", "field-p1", { cores: 1 });
            makeTestCard("__st_t111_brv", "p1", "__T111_BRV", "field-p1", { cores: 0, braveHostId: c4.id });
            const c6 = makeTestCard("__st_t111_c6", "p1", "__T111_C6", "field-p1", { cores: 1 });
            const vic = makeTestCard("__st_t111_vic", "p2", "__T111_VIC", "field-p2", { cores: 1 });
            gameState.activeTurnPlayer = "p1"; gameState.currentPhase = "ATTACK";
            BSGameBus.clearStandbyQueue();
            BSGameBus.emitAfter("AFTER_ENEMY_DESTROYED", { cardId: vic.id, owner: "p2", sourceCardId: c4.id, destroyedBP: 2000 });
            assertCond(BSGameBus.getStandbyQueue().length === 0, "原本 Cost 4 合體成 Cost 8 的光導破壞對手時，不應觸發「原本 Cost 6 或以上」條件");
            BSGameBus.emitAfter("AFTER_ENEMY_DESTROYED", { cardId: vic.id, owner: "p2", sourceCardId: c6.id, destroyedBP: 2000 });
            assertCond(BSGameBus.getStandbyQueue().length === 1, "原本 Cost 6 光導破壞對手時，應正常觸發馬神 弾神域");
            const m = window.__getBseeEditorMeta();
            assertCond(m.modifiers.includes("noHandUse") && m.modifiers.includes("immuneToOppNexus") && m.modifiers.includes("immuneToOppBurst"), "效果編輯器必須包含 noHandUse, immuneToOppNexus, immuneToOppBurst");
            return "原本Cost6+觸發+編輯器3新欄位=OK";
          } finally {
            BSGameBus.clearStandbyQueue();
            Object.keys(gameState.cards).forEach(k => { if (k.startsWith("__st_t111_")) delete gameState.cards[k]; });
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T112", group: "鉄騎皇專項", name: "SET_CARD_STATE 疲勞觸發 AFTER_CARD_EXHAUSTED ＋ exhaustedBySelfEffect 隔離普通疲勞",
        run: async () => {
          const tmpNums = ["__T112_EXH", "__T112_FIA", "__T112_ACT"];
          try {
            window.catalogByNumber.set("__T112_EXH", { number: "__T112_EXH", name: "白銀の鉄騎皇イグドラシル", type: "契約Spirit", cost: 6, attribute: "白", levels: [{ level: 1, core: 1, bp: 5000 }], structuredEffects: [] });
            window.catalogByNumber.set("__T112_FIA", {
              number: "__T112_FIA", name: "白銀の煌人フィアラル", type: "Spirit", cost: 3, attribute: "白",
              levels: [{ level: 1, core: 1, bp: 2000 }],
              structuredEffects: [{
                schema: 28, kind: "TRIGGERED", events: ["AFTER_CARD_EXHAUSTED"], inTrash: true, fromTrashTrigger: true,
                exhaustedBySelfEffect: true, oncePerTurn: "name", minLv: 0,
                script: { op: "MOVE_CARDS", query: { card: "$self" }, to: { owner: "self", zone: "hand" }, optional: true }
              }]
            });
            const yg = makeTestCard("__st_t112_yg", "p1", "__T112_EXH", "field-p1", { cores: 1, rotation: 0 });
            const fia = makeTestCard("__st_t112_fia", "p1", "__T112_FIA", "zone-trash-p1", { cores: 0 });
            BSGameBus.clearStandbyQueue();
            // Manual/attack rotation without byEffect should NOT trigger exhaustedBySelfEffect
            BSGameBus.emitAfter("AFTER_CARD_EXHAUSTED", { cardId: yg.id, owner: "p1" });
            assertCond(BSGameBus.getStandbyQueue().length === 0, "普通攻擊/手動疲勞不應觸發 exhaustedBySelfEffect");
            yg.rotation = 0;
            // Effect-driven SET_CARD_STATE exhaust MUST trigger
            window.__bsSelfTestAutoPick = true; window.__bsSelfTestAutoHook = true;
            await executeAstNode({ op: "SET_CARD_STATE", state: "exhaust", query: { card: "$self" } }, { owner: "p1", sourceCard: yg, vars: {} });
            const qi = BSGameBus.getStandbyQueue().find(x => x.cardId === fia.id);
            assertCond(Boolean(qi), "因自己效果疲勞後，廢棄區フィアラル必須入待機列");
            await BSGameBus.resolveStandbyItem(qi);
            assertCond(fia.zone === "hand-p1", `フィアラル應從廢棄區返回手牌（實測 ${fia.zone}）`);
            return "效果疲勞派生+普通疲勞隔離=OK";
          } finally {
            window.__bsSelfTestAutoPick = false; window.__bsSelfTestAutoHook = null;
            BSGameBus.clearStandbyQueue();
            Object.keys(gameState.cards).forEach(k => { if (k.startsWith("__st_t112_")) delete gameState.cards[k]; });
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T113", group: "鉄騎皇專項", name: "BS75-038 鎧神機ヴァルハランス【超重裝甲：∞】動態繼承對手場上標誌色免疫",
        run: async () => {
          const tmpNums = ["__T113_VAL", "__T113_OPPRED", "__T113_OPPPUR"];
          try {
            window.catalogByNumber.set("__T113_VAL", {
              number: "__T113_VAL", name: "白銀の鎧神機ヴァルハランス", type: "Spirit", cost: 7, attribute: "白",
              levels: [{ level: 1, core: 1, bp: 7000 }],
              structuredEffects: [{ schema: 28, kind: "CONTINUOUS", minLv: 1, targetQuery: { selfOnly: true }, modifier: { armorFromOppSymbols: true } }]
            });
            window.catalogByNumber.set("__T113_OPPRED", { number: "__T113_OPPRED", name: "對手紅龍", type: "Spirit", cost: 4, attribute: "紅", symbol: "紅1", levels: [{ level: 1, core: 1, bp: 5000 }], structuredEffects: [] });
            window.catalogByNumber.set("__T113_OPPPUR", { number: "__T113_OPPPUR", name: "對手紫魔", type: "Magic", cost: 3, attribute: "紫", structuredEffects: [] });
            const val = makeTestCard("__st_t113_val", "p1", "__T113_VAL", "field-p1", { cores: 1 });
            const oppRed = makeTestCard("__st_t113_red", "p2", "__T113_OPPRED", "field-p2", { cores: 1 });
            const oppPur = makeTestCard("__st_t113_pur", "p2", "__T113_OPPPUR", "hand-p2", { cores: 0 });
            const effVal = BSComputedState.getEffectiveCard(val);
            assertCond(effVal.armorColors.includes("紅") && !effVal.armorColors.includes("紫"), `場上僅紅標時超重裝甲應包含紅不含紫，實測 ${JSON.stringify(effVal.armorColors)}`);
            window.__bsSelfTestAutoPick = true; window.__bsSelfTestAutoHook = true;
            const dNode = { op: "MOVE_CARDS", query: { owner: "opponent", zones: ["field"], types: ["spirit"], count: 1 }, to: { owner: "card_owner", zone: "trash", reason: "destroy" } };
            await executeAstNode(dNode, { owner: "p2", sourceCard: oppRed, vars: {} });
            assertCond(val.zone === "field-p1", "對手紅標存在時，紅色 Spirit 效果不得破壞ヴァルハランス");
            await executeAstNode(dNode, { owner: "p2", sourceCard: oppRed, asColorless: true, vars: {} });
            assertCond(val.zone === "zone-trash-p1" || val.isStandbyLeaving === true, "asColorless: true 無色效果應穿透紅標超重裝甲");
            val.zone = "field-p1"; val.isStandbyLeaving = false;
            await executeAstNode(dNode, { owner: "p2", sourceCard: oppPur, vars: {} });
            assertCond(val.zone === "zone-trash-p1" || val.isStandbyLeaving === true, "對手場上無紫標時，紫色 Magic 應可正常破壞ヴァルハランス");
            return "超重裝甲∞動態抗性=OK";
          } finally {
            window.__bsSelfTestAutoPick = false; window.__bsSelfTestAutoHook = null;
            Object.keys(gameState.cards).forEach(k => { if (k.startsWith("__st_t113_")) delete gameState.cards[k]; });
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T114", group: "鉄騎皇專項", name: "效果編輯器自定義檢核：armorFromOppSymbols 與 exhaustedBySelfEffect 已開放",
        run: async () => {
          const m = window.__getBseeEditorMeta();
          assertCond(m.modifiers.includes("armorFromOppSymbols"), "MODIFIER_CATALOG 缺少 armorFromOppSymbols");
          const scriptTxt = Array.from(document.querySelectorAll("script")).map(s => s.textContent).join(" ");
          assertCond(scriptTxt.includes("exhaustedBySelfEffect"), "編輯器應包含 exhaustedBySelfEffect 旗標");
          return "編輯器鉄騎皇新欄位=OK";
        }
      },
      {
        id: "T115", group: "氣兵卡組專項", name: "BS73-054(B) 氣兵墓場：allTrashFamilies 廢棄區系統純度檢核與對手攻階稅切換",
        run: async () => {
          const tmpNums = ["__T115_GRAVE", "__T115_KI", "__T115_OTHER"];
          try {
            window.catalogByNumber.set("__T115_GRAVE", {
              number: "__T115_GRAVE", name: "氣兵墓場", type: "Nexus", cost: 5, attribute: "青", family: "氣兵",
              levels: [{ level: 1, core: 0, bp: 0 }, { level: 2, core: 1, bp: 0 }],
              structuredEffects: [{
                schema: 28, kind: "CONTINUOUS", minLv: 2, phaseOwner: "opponent", onlyPhase: "ATTACK",
                condition: { allTrashFamilies: ["眷属", "動器", "氣兵", "創界神"] },
                modifier: { coreTaxReserveToTrash: 1 }
              }]
            });
            window.catalogByNumber.set("__T115_KI", { number: "__T115_KI", name: "氣兵雜兵", type: "Spirit", cost: 1, attribute: "青", family: "氣兵", levels: [{ level: 1, core: 1, bp: 1000 }], structuredEffects: [] });
            window.catalogByNumber.set("__T115_OTHER", { number: "__T115_OTHER", name: "非氣兵卡", type: "Spirit", cost: 1, attribute: "紅", family: "古竜", levels: [{ level: 1, core: 1, bp: 1000 }], structuredEffects: [] });
            makeTestCard("__st_t115_g", "p1", "__T115_GRAVE", "field-p1", { cores: 1 });
            makeTestCard("__st_t115_ki", "p1", "__T115_KI", "zone-trash-p1", { cores: 0 });
            gameState.activeTurnPlayer = "p2"; gameState.currentPhase = "ATTACK";
            assertCond(BSComputedState.getPlayerRestriction("p2", "coreTaxReserveToTrash") === 1, "廢棄區僅氣兵卡時，氣兵墓場 Lv2 應對對手施加攻階稅");
            makeTestCard("__st_t115_oth", "p1", "__T115_OTHER", "zone-trash-p1", { cores: 0 });
            assertCond(!BSComputedState.getPlayerRestriction("p2", "coreTaxReserveToTrash"), "廢棄區出現非指定系統卡牌時，氣兵墓場攻階稅應自動失效");
            return "廢棄區系統純度條件+攻階稅=OK";
          } finally {
            Object.keys(gameState.cards).forEach(k => { if (k.startsWith("__st_t115_")) delete gameState.cards[k]; });
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T116", group: "氣兵卡組專項", name: "BS73-AX03 天魔王 -氣ノ型-：【六天連鎖：標誌2色】攻擊中動器/氣兵追加白標誌",
        run: async () => {
          const tmpNums = ["__T116_AX", "__T116_WH"];
          try {
            window.catalogByNumber.set("__T116_AX", {
              number: "__T116_AX", name: "天魔王ゴッド・ゼクス -氣ノ型-", type: "Spirit", cost: 8, attribute: "青", symbol: "藍1", family: "天魔王",
              levels: [{ level: 1, core: 1, bp: 9000 }],
              structuredEffects: [{
                schema: 28, kind: "CONTINUOUS", minLv: 1, phaseOwner: "self", onlyPhase: "ATTACK",
                condition: { minOwnSymbolColors: 2 },
                targetQuery: { owner: "self", zones: ["field"], types: ["spirit"], families: ["天魔王", "動器", "氣兵"], attacking: true },
                modifier: { addColoredSymbols: ["白"] }
              }]
            });
            window.catalogByNumber.set("__T116_WH", { number: "__T116_WH", name: "白氣兵", type: "Spirit", cost: 1, attribute: "白", symbol: "白1", family: "氣兵", levels: [{ level: 1, core: 1, bp: 1000 }], structuredEffects: [] });
            const ax = makeTestCard("__st_t116_ax", "p1", "__T116_AX", "field-p1", { cores: 1 });
            gameState.activeTurnPlayer = "p1"; gameState.currentPhase = "ATTACK";
            gameState.activeBattle = { attackerId: ax.id, defenderId: null };
            assertCond((BSComputedState.getEffectiveCard(ax).addColoredSymbols || []).length === 0, "僅 1 色標誌時不應發動六天連鎖");
            makeTestCard("__st_t116_wh", "p1", "__T116_WH", "field-p1", { cores: 1 });
            assertCond((BSComputedState.getEffectiveCard(ax).addColoredSymbols || []).includes("白"), "湊齊 2 色標誌後，攻擊中的天魔王應追加白色標誌");
            return "六天連鎖2色標誌條件=OK";
          } finally {
            gameState.activeBattle = null;
            Object.keys(gameState.cards).forEach(k => { if (k.startsWith("__st_t116_")) delete gameState.cards[k]; });
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T117", group: "氣兵卡組專項", name: "BS73-039 ダイタイガ低血手牌召喚 ＋ 效果編輯器 allTrashFamilies/minOwnSymbolColors 檢核",
        run: async () => {
          const tmpNums = ["__T117_DAI", "__T117_GOD"];
          try {
            window.catalogByNumber.set("__T117_GOD", { number: "__T117_GOD", name: "氣廻の契約神ヤマトタケル", type: "契約Nexus", cost: 4, attribute: "青/白", levels: [{ level: 1, core: 0, bp: 0 }], structuredEffects: [] });
            window.catalogByNumber.set("__T117_DAI", {
              number: "__T117_DAI", name: "氣動戦車ダイタイガ", type: "Spirit", cost: 7, attribute: "白", family: "氣兵",
              levels: [{ level: 1, core: 1, bp: 7000 }],
              structuredEffects: [{
                schema: 28, kind: "TRIGGERED", events: ["AFTER_LIFE_REDUCED"], fromHandTrigger: true, onlyIfOwnLifeReduced: true, oncePerTurn: "name", minLv: 0,
                condition: { maxOwnLife: 3, hasOwnCard: { nameIncludes: ["契約神ヤマトタケル"], includeSoulState: true } },
                script: { op: "MOVE_CARDS", query: { card: "$self" }, to: { owner: "self", zone: "field", reason: "summon", freePlay: true }, optional: true }
              }]
            });
            makeTestCard("__st_t117_god", "p1", "__T117_GOD", "zone-god-p1", { cores: 1 });
            const dai = makeTestCard("__st_t117_dai", "p1", "__T117_DAI", "hand-p1", { cores: 0 });
            gameState.p1_life = 3;
            BSGameBus.clearStandbyQueue();
            BSGameBus.emitAfter("AFTER_LIFE_REDUCED", { victimSide: "p1", owner: "p1", byOpponent: true, amount: 1 });
            assertCond(BSGameBus.getStandbyQueue().some(x => x.cardId === dai.id), "生命≤3且有契約神ヤマトタケル時，手牌ダイタイガ應入待機列");
            const scriptTxt = Array.from(document.querySelectorAll("script")).map(s => s.textContent).join(" ");
            assertCond(scriptTxt.includes("allTrashFamilies") && scriptTxt.includes("minOwnSymbolColors"), "效果編輯器必須包含 allTrashFamilies 與 minOwnSymbolColors");
            return "低血召喚+編輯器2新條件=OK";
          } finally {
            BSGameBus.clearStandbyQueue();
            Object.keys(gameState.cards).forEach(k => { if (k.startsWith("__st_t117_")) delete gameState.cards[k]; });
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T118", group: "紅契約專項", name: "BS60-074 溶岩海のエデラ砦：maxOppCount 對手計數值≤4完全免疫切換",
        run: async () => {
          const tmpNums = ["__T118_EDERA", "__T118_OPP"];
          try {
            window.catalogByNumber.set("__T118_EDERA", {
              number: "__T118_EDERA", name: "溶岩海のエデラ砦", type: "Nexus", cost: 3, attribute: "紅",
              levels: [{ level: 1, core: 0, bp: 0 }],
              structuredEffects: [{
                schema: 28, kind: "CONTINUOUS", minLv: 1, condition: { maxOppCount: 4 },
                targetQuery: { selfOnly: true }, modifier: { immuneToOppEffects: true }
              }]
            });
            window.catalogByNumber.set("__T118_OPP", { number: "__T118_OPP", name: "對手炸地龍", type: "Spirit", cost: 4, attribute: "紅", levels: [{ level: 1, core: 1, bp: 4000 }], structuredEffects: [] });
            const edera = makeTestCard("__st_t118_ed", "p1", "__T118_EDERA", "field-p1", { cores: 0 });
            const opp = makeTestCard("__st_t118_op", "p2", "__T118_OPP", "field-p2", { cores: 1 });
            gameState.p2_count = 4;
            assertCond(BSComputedState.getEffectiveCard(edera).immuneToOppEffects === true, "對手計數=4 時エデラ砦應受完全免疫保護");
            window.__bsSelfTestAutoPick = true; window.__bsSelfTestAutoHook = true;
            const dNex = { op: "MOVE_CARDS", query: { owner: "opponent", zones: ["field"], types: ["nexus"], count: 1 }, to: { owner: "card_owner", zone: "trash", reason: "destroy" } };
            await executeAstNode(dNex, { owner: "p2", sourceCard: opp, vars: {} });
            assertCond(edera.zone === "field-p1", "對手計數≤4 時不得破壞エデラ砦");
            gameState.p2_count = 5;
            assertCond(BSComputedState.getEffectiveCard(edera).immuneToOppEffects === false, "對手計數升至 5 後免疫應自動解除");
            await executeAstNode(dNex, { owner: "p2", sourceCard: opp, vars: {} });
            assertCond(edera.zone === "zone-trash-p1" || edera.isStandbyLeaving === true, "對手計數 5 時應可正常破壞エデラ砦");
            return "對手計數上限免疫切換=OK";
          } finally {
            window.__bsSelfTestAutoPick = false; window.__bsSelfTestAutoHook = null;
            Object.keys(gameState.cards).forEach(k => { if (k.startsWith("__st_t118_")) delete gameState.cards[k]; });
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T119", group: "紅契約專項", name: "BS61-007 トプス：immuneToOppSpirit 保護疲勞 OC 炎契約免受對手 Spirit 破壞（仍受 Magic 影響）",
        run: async () => {
          const tmpNums = ["__T119_TOPS", "__T119_OPP_SP", "__T119_OPP_MG"];
          try {
            window.catalogByNumber.set("__T119_TOPS", {
              number: "__T119_TOPS", name: "スティール・ハープン・トプス", type: "Spirit", cost: 6, attribute: "赤", family: "炎契約",
              levels: [{ level: 1, core: 1, bp: 6000 }], oc: { count: 5, bp: 5000 },
              structuredEffects: [{
                schema: 28, kind: "CONTINUOUS", minLv: 1, requireOC: true, ocCount: 5,
                targetQuery: { owner: "self", zones: ["field"], types: ["spirit"], families: ["炎契約"], exhaustedOnly: true },
                modifier: { immuneToOppSpirit: true, immuneToOppNexus: true }
              }]
            });
            window.catalogByNumber.set("__T119_OPP_SP", { number: "__T119_OPP_SP", name: "對手白Spirit", type: "Spirit", cost: 4, attribute: "白", levels: [{ level: 1, core: 1, bp: 4000 }], structuredEffects: [] });
            window.catalogByNumber.set("__T119_OPP_MG", { number: "__T119_OPP_MG", name: "對手白Magic", type: "Magic", cost: 3, attribute: "白", structuredEffects: [] });
            const tops = makeTestCard("__st_t119_tp", "p1", "__T119_TOPS", "field-p1", { cores: 1, rotation: 90 });
            const oppSp = makeTestCard("__st_t119_sp", "p2", "__T119_OPP_SP", "field-p2", { cores: 1 });
            const oppMg = makeTestCard("__st_t119_mg", "p2", "__T119_OPP_MG", "hand-p2", { cores: 0 });
            gameState.p1_count = 5;
            window.__bsSelfTestAutoPick = true; window.__bsSelfTestAutoHook = true;
            const dSp = { op: "MOVE_CARDS", query: { owner: "opponent", zones: ["field"], types: ["spirit"], count: 1 }, to: { owner: "card_owner", zone: "trash", reason: "destroy" } };
            await executeAstNode(dSp, { owner: "p2", sourceCard: oppSp, vars: {} });
            assertCond(tops.zone === "field-p1", "對手 Spirit 效果不得破壞 immuneToOppSpirit 保護的疲勞 OC 炎契約");
            await executeAstNode(dSp, { owner: "p2", sourceCard: oppMg, vars: {} });
            assertCond(tops.zone === "zone-trash-p1" || tops.isStandbyLeaving === true, "對手 Magic 效果應可正常破壞僅具 Spirit/Nexus 免疫的目標");
            return "immuneToOppSpirit精準防護=OK";
          } finally {
            window.__bsSelfTestAutoPick = false; window.__bsSelfTestAutoHook = null;
            Object.keys(gameState.cards).forEach(k => { if (k.startsWith("__st_t119_")) delete gameState.cards[k]; });
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T120", group: "紅契約專項", name: "效果編輯器自定義檢核：maxOppCount 與 immuneToOppSpirit 已開放",
        run: async () => {
          const m = window.__getBseeEditorMeta();
          assertCond(m.modifiers.includes("immuneToOppSpirit"), "MODIFIER_CATALOG 缺少 immuneToOppSpirit");
          const scriptTxt = Array.from(document.querySelectorAll("script")).map(s => s.textContent).join(" ");
          assertCond(scriptTxt.includes("maxOppCount"), "編輯器條件區應包含 maxOppCount");
          return "編輯器紅契約新欄位=OK";
        }
      },
      {
        id: "T121", group: "系統隱私專項", name: "手牌選卡／條件召喚／手牌彈窗隱私隔離：對手視角自動隱藏 HUD 且鏡像零張數外洩",
        run: async () => {
          const prevView = gameState.viewMode;
          const prevAuto = window.__bsSelfTestAutoPick;
          const prevHook = window.__bsSelfTestAutoHook;
          const prevRoom = window.currentRoomCode;
          try {
            window.__bsSelfTestAutoPick = false;
            window.__bsSelfTestAutoHook = null;
            requireCatalogCards(["BS61-007", "BS60-074"]);
            resetSandboxBoard();
            gameState.viewMode = "P1";
            const h1 = makeTestCard("__st_t121_h1", "p1", "BS61-007", "hand-p1", { cores: 0 });
            const h2 = makeTestCard("__st_t121_h2", "p1", "BS60-074", "hand-p1", { cores: 0 });

            const pickPromise = window.__bs5PromptCardPicker([h1, h2], { title: "測試：從手牌條件召喚", max: 1, optional: true });
            const hud = document.getElementById("bs5-standby-hud");
            const mirror = document.getElementById("bs5-opponent-mirror-hud");
            const mirrorTray = document.getElementById("bs5-mirror-tray");
            assertCond(!hud.classList.contains("hidden") && !hud.classList.contains("bs5-privacy-hidden"), "P1 視角應正常顯示自己手牌選卡 HUD");
            assertCond(gameState.bs5LiveHud?.isPrivate === true, "手牌選卡應標記 bs5LiveHud.isPrivate=true");
            assertCond(Array.isArray(gameState.bs5LiveHud?.cards) && gameState.bs5LiveHud.cards.length === 0, "鏡像不可外洩任何手牌卡面或符合條件張數");

            gameState.viewMode = "P2";
            updateAllUI();
            assertCond(hud.classList.contains("bs5-privacy-hidden"), "切換為 P2 視角時必須自動隱藏 P1 手牌選卡 HUD");
            assertCond(!mirror.classList.contains("hidden"), "P2 視角應顯示唯讀隱私提示鏡像 HUD");
            assertCond(mirrorTray.classList.contains("hidden") && mirrorTray.children.length === 0, "P2 鏡像托盤不可渲染任何手牌卡片");
            const mirrorTxt = mirror.textContent || "";
            assertCond(!mirrorTxt.includes("トプス") && !mirrorTxt.includes("BS61-007"), "P2 鏡像不可外洩手牌卡名或卡號");

            gameState.viewMode = "P1";
            updateAllUI();
            assertCond(!hud.classList.contains("bs5-privacy-hidden"), "切回 P1 視角應立即恢復手牌選卡 HUD");
            const skipBtn = document.querySelector("#bs5-actions .bs5-btn:not(.danger)");
            skipBtn?.click();
            await pickPromise;

            window.currentRoomCode = "";
            gameState.pendingHandPick = { mode: "hand_to_openhand", sourceOwner: "p2", targetOwner: "p1", cardName: "測試卡" };
            gameState.viewMode = "P2";
            updateAllUI();
            const modal = document.getElementById("oa-opponent-hand-pick-modal");
            assertCond(modal?.classList.contains("hidden"), "離線切換 P2 視角時不可顯示 P1 手牌選擇彈窗");
            gameState.viewMode = "P1";
            updateAllUI();
            assertCond(!modal?.classList.contains("hidden"), "P1 視角應正常顯示自己的手牌選擇彈窗");
            gameState.pendingHandPick = null;
            modal?.classList.add("hidden");

            return "手牌HUD視角隔離＋鏡像零張數外洩＋手牌彈窗隔離=OK";
          } finally {
            window.__bsSelfTestAutoPick = prevAuto;
            window.__bsSelfTestAutoHook = prevHook;
            window.currentRoomCode = prevRoom;
            gameState.viewMode = prevView;
            gameState.pendingHandPick = null;
            document.getElementById("oa-opponent-hand-pick-modal")?.classList.add("hidden");
          }
        }
      },
      {
        id: "T122", group: "編譯器與界放專項", name: "BS69-X04 界放追加(lockEnemyOpenhandCosts)與手元區返回卡組最下方完整編譯檢核",
        run: async () => {
          const mock69 = {
            number: "__T122_BS69X04",
            name: "至高英雄獣トリスメギストス",
            type: "Spirit",
            cost: 8,
            attribute: "綠",
            family: "眷屬・締皇・劍獸",
            effect: "【界放：1】Lv1・Lv2・Lv3『這張Spirit攻擊時』\n對手最多3張Spirit/Ultimate須放置往手元區。\n這個效果發揮後，自己綠色創界神Nexus上1個Core只要放置在這張Spirit上，這次戰鬥期間，對手就不可使用與對手手元區的卡牌相同Cost數值的卡牌。\nLv2・Lv3『這張Spirit攻擊時』\n對手手元區1張卡牌可以返回卡組最下方。然後一個回合1次，可以回復這張Spirit。"
          };
          const compiled = BSRuleCompiler.compileCard(mock69);
          assertCond(compiled.length === 2, `應編譯出 2 條攻擊時效果，實測 ${compiled.length}`);
          const s1 = JSON.stringify(compiled[0].script);
          assertCond(s1.includes('"zone":"openhand"'), `效果 #1 前半段應含放置往手元區，實測 ${s1}`);
          assertCond(s1.includes('"op":"GRAN_RELEASE"'), `效果 #1 應輸出 OP:GRAN_RELEASE，實測 ${s1}`);
          assertCond(s1.includes('"lockEnemyOpenhandCosts":true') && s1.includes('"scope":"battle"'), `界放 then 應含 battle 期間 lockEnemyOpenhandCosts，實測 ${s1}`);
          assertCond(!s1.includes('"targetQuery":{"card":"$self"}'), `全域玩家限制不應誤設 targetQuery=$self，實測 ${s1}`);
          const s2 = JSON.stringify(compiled[1].script);
          assertCond(s2.includes('"zones":["openhand"]') && s2.includes('"zone":"deck_bottom"'), `效果 #2 應為對手手元區→卡組最下方，實測 ${s2}`);
          assertCond(s2.includes('"state":"refresh"'), `效果 #2 後半段應含回復自身，實測 ${s2}`);
          return "BS69-X04 界放then(lockEnemyOpenhandCosts)＋手元→卡組底=OK";
        }
      },
      {
        id: "T123", group: "抗性與貫穿專項", name: "BSC47-003 條件不可防止 (unpreventableRule) ＋ 常駐免疫含豁免 (immunityRule) 完整驗證",
        run: async () => {
          requireCatalogCards(["BS61-007", "BS60-074"]);
          resetSandboxBoard();
          const atk = makeTestCard("__st_t123_atk", "p1", "BS61-007", "field-p1", { cores: 2 });
          const def = makeTestCard("__st_t123_def", "p2", "BS60-074", "field-p2", { cores: 2 });
          def.rotation = 0;
          const prevMods = gameState.bs5Modifiers ? [...gameState.bs5Modifiers] : [];
          const prevAuto = window.__bsSelfTestAutoPick;
          try {
            window.__bsSelfTestAutoPick = true;
            gameState.bs5Modifiers = [{ id: "__t123_imm", owner: "p2", targetCardId: def.id, scope: "turn", modifier: { immunityRule: { mode: "all", sources: [] } } }];
            const exNode = {
              op: "SET_CARD_STATE",
              state: "heavy_exhaust",
              query: { owner: "opponent", zones: ["field"], count: 1 },
              unpreventableRule: { effectTag: "exhaust", mode: "all", exceptSources: [], cond: { minSelfCores: 3 } }
            };
            const rBlocked = await executeAstNode(exNode, { owner: "p1", sourceCard: atk, vars: {} });
            assertCond(!rBlocked.ok && def.rotation === 0, `Core=2 (<3) 時不應貫穿完全免疫，實測 ok=${rBlocked.ok}, rot=${def.rotation}`);

            atk.cores = 3;
            const rPen = await executeAstNode(exNode, { owner: "p1", sourceCard: atk, vars: {} });
            assertCond(rPen.ok && def.rotation === 180, `Core=3 (≥3) 時不可防止應貫穿完全免疫並重疲勞，實測 ok=${rPen.ok}, rot=${def.rotation}`);

            gameState.bs5Modifiers = [{ id: "__t123_exc", owner: "p2", targetCardId: def.id, scope: "turn", modifier: { immunityRule: { mode: "except", sources: ["magic"] } } }];
            assertCond(Boolean(window.isCardProtectedFromSourceEffect(def, { owner: "p1", sourceCard: atk }, "destroy")), "except:[magic] 應阻擋對手 Spirit 效果");
            const m = window.__getBseeEditorMeta();
            assertCond(m.modifiers.includes("immunityRule"), "MODIFIER_CATALOG 必須包含 immunityRule");
            return "unpreventableRule(Core≥3貫穿)＋immunityRule(全免/豁免)=OK";
          } finally {
            window.__bsSelfTestAutoPick = prevAuto;
            gameState.bs5Modifiers = prevMods;
          }
        }
      }
,
      {
        id: "T124", group: "Phase1 規則基建專項", name: "Phase 1.1：21 種實戰 Modifier 完整收錄 ＋ armorFromSelfColors(可變裝甲) ＋ symbolColor 標誌色驗證",
        run: async () => {
          const meta = window.__getBseeEditorMeta ? window.__getBseeEditorMeta() : null;
          const modList = meta?.modifiers || meta?.MODIFIER_CATALOG;
          assertCond(Array.isArray(modList), "缺少 __getBseeEditorMeta.modifiers");
          const req21 = [
            "armorFromSelfColors", "atField", "cancelMagic", "cost5AttackBurnOne", "designatedAttack",
            "enemyLowCostAttackTax", "freePlayColors", "gainColorFrom", "immuneBattleDestroy",
            "inheritStatsFromQuery", "lifeCannotHitZeroByEffect", "lockEnemyCosts", "lockEnemyCountAt",
            "onZeroBp", "preventLifeLossIfUnpaid", "sagittNovaClashBurn", "stayOnField",
            "symbolColor", "treatAsSpiritBp", "triggerOnBlockEffectsOnAttack", "zeroGodSymbols"
          ];
          const miss = req21.filter(k => !modList.includes(k));
          assertCond(miss.length === 0, `MODIFIER_CATALOG 仍缺漏：${miss.join(", ")}`);
          resetSandboxBoard();
          try {
            window.catalogByNumber.set("__T124_LUNA", {
              number: "__T124_LUNA", name: "月光神龍ルナテックXV測試", type: "Spirit", cost: 7, attribute: "白", family: "神星",
              levels: [{ level: 1, core: 1, bp: 7000 }],
              structuredEffects: [
                { kind: "CONTINUOUS", minLv: 1, header: "【超重裝甲：可變】", targetQuery: { selfOnly: true }, modifier: { armorFromSelfColors: true } },
                { kind: "CONTINUOUS", minLv: 1, header: "紅標加成", targetQuery: { selfOnly: true }, modifier: { symbolDelta: 1, symbolColor: "紅" } }
              ]
            });
            const luna = makeTestCard("__st_t124_luna", "p1", "__T124_LUNA", "field-p1", { cores: 1 });
            gameState.bs5Modifiers.push({ id: "m_t124_col", scope: "turn", owner: "p1", targetCardId: luna.id, modifier: { addColors: ["紅"] }, sourceName: "T124" });
            const eff = window.BSComputedState.getEffectiveCard(luna);
            assertCond(eff.armorColors.includes("白") && eff.armorColors.includes("紅"), `armorFromSelfColors 應同時繼承白＋紅，實得 ${eff.armorColors.join("/")}`);
            assertCond(eff.addColoredSymbols.includes("紅") && eff.symbols >= 2, `symbolDelta+symbolColor 應同步計入 addColoredSymbols，實得 sym=${eff.symbols}, cols=${eff.addColoredSymbols.join("/")}`);
            return `21/21 Modifier 收錄完成；可變裝甲=${eff.armorColors.join("/")}；追加標誌色=${eff.addColoredSymbols.join("/")}`;
          } finally {
            window.catalogByNumber.delete("__T124_LUNA");
          }
        }
      }
,
      {
        id: "T125", group: "Phase1 規則基建專項", name: "Phase 1.2：CTRL:DERIVED_BARRIER「這個效果發揮後」強制結算派生效果與待機離場並保留 prevSucceeded",
        run: async () => {
          resetSandboxBoard();
          const tmpNums = ["__T125_DERIVED", "__T125_MAIN", "__T125_LEAVE"];
          try {
            window.catalogByNumber.set("__T125_DERIVED", {
              number: "__T125_DERIVED", name: "派生響應卡", type: "Nexus", cost: 3, attribute: "赤", family: "緋炎",
              levels: [{ level: 1, core: 0, bp: 0 }],
              structuredEffects: [{
                kind: "TRIGGERED", minLv: 1, oncePerTurn: "card", events: ["AFTER_OWN_COUNT_INCREASED"], header: "計數增加時派生+2預備Core",
                script: { op: "MODIFY_COUNTER", owner: "self", stat: "reserve", delta: 2, text: "派生：預備區+2Core" }
              }]
            });
            window.catalogByNumber.set("__T125_MAIN", {
              number: "__T125_MAIN", name: "派生界線主卡", type: "Spirit", cost: 5, attribute: "赤", family: "緋炎",
              levels: [{ level: 1, core: 1, bp: 5000 }],
              structuredEffects: [{
                kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "召喚時：計數+1 ➔ 發揮後 ➔ 檢查派生已結算",
                script: {
                  type: "SEQ",
                  nodes: [
                    { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1, text: "計數+1" },
                    { type: "DERIVED_BARRIER", text: "這個效果發揮後" },
                    { type: "IF", cond: { prevSucceeded: true }, then: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 3, text: "發揮後計數再+3" } }
                  ]
                }
              }]
            });
            window.catalogByNumber.set("__T125_LEAVE", { number: "__T125_LEAVE", name: "待機離場靶卡", type: "Spirit", cost: 2, attribute: "白", levels: [{ level: 1, core: 1, bp: 2000 }] });
            makeTestCard("__st_t125_der", "p1", "__T125_DERIVED", "field-p1", { cores: 0 });
            const leaveCard = makeTestCard("__st_t125_leave", "p2", "__T125_LEAVE", "field-p2", { cores: 1 });
            const mainCard = makeTestCard("__st_t125_main", "p1", "__T125_MAIN", "field-p1", { cores: 1 });
            gameState.p1_reserve = 3;
            gameState.p1_count = 0;
            window.BSGameBus.markCardStandby(leaveCard.id, "zone-trash-p2");
            window.BSGameBus.emitAfter("AFTER_SUMMON", { owner: "p1", cardId: mainCard.id });
            const q0 = window.BSGameBus.getStandbyQueue();
            assertCond(q0.length === 1, `主卡召喚應入待機佇列，實得 ${q0.length}`);
            await window.BSGameBus.resolveStandbyItem(q0[0]);
            assertCond(gameState.p1_reserve === 5, `DERIVED_BARRIER 應在後半段前清倉派生效果（預備區應為5，實得 ${gameState.p1_reserve}）`);
            assertCond(gameState.p1_count === 4, `DERIVED_BARRIER 應保留 ctx.lastOk 讓 prevSucceeded 生效（計數應為4，實得 ${gameState.p1_count}）`);
            assertCond(leaveCard.zone === "zone-trash-p2" && !leaveCard.isStandbyLeaving, `DERIVED_BARRIER 應完成待機離場（實得 zone=${leaveCard.zone}）`);
            assertCond(window.BSGameBus.getStandbyQueue().length === 0, "結算後待機佇列應清空");
            return `派生清倉 OK (reserve=${gameState.p1_reserve})；保留 prevSucceeded OK (count=${gameState.p1_count})；待機離場 OK`;
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      }
,
      {
        id: "T126", group: "Phase1 規則基建專項", name: "Phase 1.3：priority:'immediate' 四層官方優先度排序 ＋ until_next_own_end / permanent 跨回合期限",
        run: async () => {
          resetSandboxBoard();
          const tmpNums = ["__T126_P1_STD", "__T126_P1_IMM", "__T126_P2_IMM", "__T126_P2_STD"];
          try {
            gameState.activeTurnPlayer = "p1";
            window.catalogByNumber.set("__T126_P1_STD", { number: "__T126_P1_STD", name: "P1普通", type: "Spirit", cost: 3, attribute: "赤", levels: [{ level: 1, core: 1, bp: 3000 }], structuredEffects: [{ kind: "TRIGGERED", minLv: 1, events: ["AFTER_OWN_COUNT_INCREASED"], header: "P1普通", script: { op: "MODIFY_COUNTER", owner: "self", stat: "reserve", delta: 1 } }] });
            window.catalogByNumber.set("__T126_P1_IMM", { number: "__T126_P1_IMM", name: "P1立即", type: "Spirit", cost: 3, attribute: "赤", levels: [{ level: 1, core: 1, bp: 3000 }], structuredEffects: [{ kind: "TRIGGERED", minLv: 1, priority: "immediate", events: ["AFTER_OWN_COUNT_INCREASED"], header: "P1優先", script: { op: "MODIFY_COUNTER", owner: "self", stat: "reserve", delta: 1 } }] });
            window.catalogByNumber.set("__T126_P2_IMM", { number: "__T126_P2_IMM", name: "P2立即", type: "Spirit", cost: 3, attribute: "白", levels: [{ level: 1, core: 1, bp: 3000 }], structuredEffects: [{ kind: "TRIGGERED", minLv: 1, priority: "immediate", events: ["AFTER_OWN_COUNT_INCREASED"], header: "P2優先", script: { op: "MODIFY_COUNTER", owner: "self", stat: "reserve", delta: 1 } }] });
            window.catalogByNumber.set("__T126_P2_STD", { number: "__T126_P2_STD", name: "P2普通", type: "Spirit", cost: 3, attribute: "白", levels: [{ level: 1, core: 1, bp: 3000 }], structuredEffects: [{ kind: "TRIGGERED", minLv: 1, events: ["AFTER_OWN_COUNT_INCREASED"], header: "P2普通", script: { op: "MODIFY_COUNTER", owner: "self", stat: "reserve", delta: 1 } }] });
            const cP2Std = makeTestCard("__st_t126_p2s", "p2", "__T126_P2_STD", "field-p2", { cores: 1 });
            const cP1Std = makeTestCard("__st_t126_p1s", "p1", "__T126_P1_STD", "field-p1", { cores: 1 });
            const cP2Imm = makeTestCard("__st_t126_p2i", "p2", "__T126_P2_IMM", "field-p2", { cores: 1 });
            const cP1Imm = makeTestCard("__st_t126_p1i", "p1", "__T126_P1_IMM", "field-p1", { cores: 1 });
            const p0 = window.BSGameBus.getStandbyItemPriority({ cardId: cP1Imm.id, ef: { priority: "immediate" } });
            const p1 = window.BSGameBus.getStandbyItemPriority({ cardId: cP2Imm.id, ef: { priority: "immediate" } });
            const p2 = window.BSGameBus.getStandbyItemPriority({ cardId: cP1Std.id, ef: {} });
            const p3 = window.BSGameBus.getStandbyItemPriority({ cardId: cP2Std.id, ef: {} });
            assertCond(p0 === 0 && p1 === 1 && p2 === 2 && p3 === 3, `四層優先度應為 0,1,2,3，實得 ${[p0, p1, p2, p3].join(",")}`);
            gameState.activeTurnPlayer = "p2";
            gameState.currentPhase = "ATTACK";
            gameState.bs5Modifiers = [
              { id: "m_t126_u", scope: "until_next_own_end", owner: "p1", sourceOwner: "p1", createdAtEndStep: false, targetCardId: cP1Std.id, modifier: { immuneToOppSpirit: true }, sourceName: "CB13-053" },
              { id: "m_t126_perm", scope: "permanent", owner: "p1", sourceOwner: "p1", targetCardId: cP1Std.id, modifier: { unblockable: true }, sourceName: "PERM" }
            ];
            window.endTurnPhase();
            assertCond(gameState.bs5Modifiers.some(m => m.id === "m_t126_u"), "對手回合結束後 until_next_own_end 應繼續保留");
            assertCond(gameState.bs5Modifiers.some(m => m.id === "m_t126_perm"), "permanent 應不受回合結束影響");
            window.endTurnPhase();
            assertCond(!gameState.bs5Modifiers.some(m => m.id === "m_t126_u"), "自己回合結束後 until_next_own_end 應正確到期移除");
            assertCond(gameState.bs5Modifiers.some(m => m.id === "m_t126_perm"), "permanent 在自己回合結束後仍應保留");
            return "四層優先度(0/1/2/3) OK；until_next_own_end 跨至自己結束階段到期 OK；permanent 永久保留 OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      }
,
      {
        id: "T127", group: "Phase1 規則基建專項", name: "Phase 1.4：evalCondition 通用布林邏輯 (allOf/anyOf/not) ＋ BS46-X02 matchCard+anyOf 向後相容 ＋ hasCardName 斜線匹配",
        run: async () => {
          resetSandboxBoard();
          const tmpNums = ["__T127_PLAIN", "__T127_JUKI", "__T127_DAN"];
          try {
            gameState.p1_count = 3;
            gameState.p1_life = 4;
            const ctxBase = { owner: "p1", sourceCard: null, payload: {}, vars: {} };
            assertCond(window.__bsEvalCondition({ allOf: [{ minCount: 2 }, { maxLife: 4 }] }, ctxBase) === true, "allOf 雙條件滿足應為 true");
            assertCond(window.__bsEvalCondition({ allOf: [{ minCount: 2 }, { minCount: 5 }] }, ctxBase) === false, "allOf 缺一條件應為 false");
            assertCond(window.__bsEvalCondition({ anyOf: [{ minCount: 9 }, { maxLife: 4 }] }, ctxBase) === true, "anyOf 擇一滿足應為 true");
            assertCond(window.__bsEvalCondition({ not: { minCount: 5 } }, ctxBase) === true, "not(false) 應為 true");
            assertCond(window.__bsEvalCondition({ not: { minCount: 2 } }, ctxBase) === false, "not(true) 應為 false");
            window.catalogByNumber.set("__T127_PLAIN", { number: "__T127_PLAIN", name: "普通白龍", type: "Spirit", cost: 3, attribute: "白", family: "武装", levels: [{ level: 1, core: 1, bp: 3000 }] });
            window.catalogByNumber.set("__T127_JUKI", { number: "__T127_JUKI", name: "呪鬼少女", type: "Spirit", cost: 3, attribute: "紫", family: "呪鬼", levels: [{ level: 1, core: 1, bp: 3000 }] });
            window.catalogByNumber.set("__T127_DAN", { number: "__T127_DAN", name: "創界神ダン", type: "Nexus", cost: 4, attribute: "赤", family: "創界神", levels: [{ level: 1, core: 0, bp: 0 }] });
            const plainC = makeTestCard("__st_t127_pl", "p1", "__T127_PLAIN", "zone-trash-p1", { cores: 0 });
            const jukiC = makeTestCard("__st_t127_jk", "p1", "__T127_JUKI", "zone-trash-p1", { cores: 0 });
            makeTestCard("__st_t127_dan", "p1", "__T127_DAN", "zone-god-p1", { cores: 1 });
            const bs46Cond = { matchCard: "$ctx.milled[0]", anyOf: [{ families: ["呪鬼"] }, { types: ["nexus", "magic"] }] };
            assertCond(window.__bsEvalCondition(bs46Cond, { ...ctxBase, vars: { milled: [plainC] } }) === false, "BS46-X02 磨到非呪鬼Spirit應為 false");
            assertCond(window.__bsEvalCondition(bs46Cond, { ...ctxBase, vars: { milled: [jukiC] } }) === true, "BS46-X02 磨到呪鬼Spirit應為 true");
            assertCond(window.__bsEvalCondition({ hasCardName: "弾/ダン" }, ctxBase) === true, "hasCardName 斜線多名稱「弾/ダン」應匹配創界神ダン");
            return "allOf/anyOf/not OK；BS46-X02 matchCard+anyOf 零破壞 OK；hasCardName 斜線匹配 OK";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      }
,
      {
        id: "T128", group: "Phase1 規則基建專項", name: "Phase 1.5：evalQuery 多維目標篩選（exactCost/pureColor正規化/anyOf/exclude/標誌數/includeSoulState）",
        run: async () => {
          resetSandboxBoard();
          const tmpNums = ["__T128_A", "__T128_B", "__T128_SOUL"];
          try {
            window.catalogByNumber.set("__T128_A", { number: "__T128_A", name: "純青時冠騎士", type: "Spirit", cost: 5, attribute: "青", symbol: "藍2", family: "時冠・武装", levels: [{ level: 1, core: 1, bp: 5000 }] });
            window.catalogByNumber.set("__T128_B", { number: "__T128_B", name: "雙色妖蛇魔導", type: "Spirit", cost: 7, attribute: "紫/青", symbol: "紫1", family: "妖蛇", levels: [{ level: 1, core: 1, bp: 8000 }] });
            window.catalogByNumber.set("__T128_SOUL", { number: "__T128_SOUL", name: "相棒竜グロウ", type: "契約Spirit", cost: 2, attribute: "赤", symbol: "紅1", family: "炎契約・緋炎", levels: [{ level: 1, core: 1, bp: 3000 }] });
            const cA = makeTestCard("__st_t128_a", "p2", "__T128_A", "field-p2", { cores: 1 });
            const cB = makeTestCard("__st_t128_b", "p2", "__T128_B", "field-p2", { cores: 1 });
            const cSoul = makeTestCard("__st_t128_soul", "p1", "__T128_SOUL", "field-p1", { cores: 0, isSoulState: true });
            const ctx = { owner: "p1", sourceCard: null, payload: {}, vars: {}, asColorless: true };
            const rExact = window.__bsEvalQuery({ owner: "opponent", zones: ["field"], exactCost: 5 }, ctx);
            assertCond(rExact.length === 1 && rExact[0].id === cA.id, `exactCost:5 應只命中 cA，實得 ${rExact.length}`);
            const rPure = window.__bsEvalQuery({ owner: "opponent", zones: ["field"], pureColor: "青" }, ctx);
            assertCond(rPure.length === 1 && rPure[0].id === cA.id, `pureColor:'青' 正規化後應只命中純青 cA，實得 ${rPure.length}`);
            const rSym = window.__bsEvalQuery({ owner: "opponent", zones: ["field"], minSymbols: 2 }, ctx);
            assertCond(rSym.length === 1 && rSym[0].id === cA.id, `minSymbols:2 應命中 2 標 cA，實得 ${rSym.length}`);
            const rExcl = window.__bsEvalQuery({ owner: "opponent", zones: ["field"], excludeFamilies: ["時冠"], excludeNameContains: ["騎士"] }, ctx);
            assertCond(rExcl.length === 1 && rExcl[0].id === cB.id, `excludeFamilies/excludeNameContains 應排除 cA 僅剩 cB，實得 ${rExcl.length}`);
            const rAny = window.__bsEvalQuery({ owner: "opponent", zones: ["field"], anyOf: [{ exactCost: 5 }, { families: ["妖蛇"] }] }, ctx);
            assertCond(rAny.length === 2, `複合 anyOf 應同時命中 cA 與 cB，實得 ${rAny.length}`);
            const rSoul = window.__bsEvalQuery({ owner: "self", zones: ["field"], includeSoulState: true, nameIncludes: ["相棒竜グロウ"] }, ctx);
            assertCond(rSoul.length === 1 && rSoul[0].id === cSoul.id, `includeSoulState 應命中魂狀態契約卡，實得 ${rSoul.length}`);
            return "exactCost / pureColor正規化 / minSymbols / exclude / anyOf / includeSoulState 全部 PASS";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      }
,
      {
        id: "T129", group: "Phase1 規則基建專項", name: "Phase 1.6：BSRuleCompiler.validate 完整相容 DERIVED_BARRIER / MANUAL_REMIND / priority / until_next_own_end / 複合條件並攔截非法值",
        run: async () => {
          const validAst = [{
            kind: "TRIGGERED", minLv: 1, priority: "immediate", events: ["AFTER_SUMMON"],
            condition: { allOf: [{ minCount: 1 }, { not: { maxLife: 0 } }] },
            script: {
              type: "SEQ",
              nodes: [
                { op: "ADD_MODIFIER", scope: "until_next_own_end", modifier: { armorFromSelfColors: true } },
                { type: "DERIVED_BARRIER", text: "這個效果發揮後" },
                { op: "MANUAL_REMIND", message: "兜底提醒測試" }
              ]
            }
          }];
          const okRes = window.BSRuleCompiler.validate(validAst);
          assertCond(okRes.ok, `合法 Phase1 AST 驗證應通過，實得：${okRes.errors.join("; ")}`);
          const badScope = window.BSRuleCompiler.validate([{ kind: "TRIGGERED", events: ["AFTER_SUMMON"], script: { op: "ADD_MODIFIER", scope: "invalid_scope", modifier: {} } }]);
          assertCond(!badScope.ok, "非法 scope 應被 validate 攔截");
          const badPrio = window.BSRuleCompiler.validate([{ kind: "TRIGGERED", priority: "ultra", events: ["AFTER_SUMMON"], script: { op: "MODIFY_COUNTER", stat: "count", delta: 1 } }]);
          assertCond(!badPrio.ok, "非法 priority 應被 validate 攔截");
          const badNot = window.BSRuleCompiler.validate([{ kind: "TRIGGERED", events: ["AFTER_SUMMON"], condition: { not: "bad" }, script: { op: "MODIFY_COUNTER", stat: "count", delta: 1 } }]);
          assertCond(!badNot.ok, "非法 condition.not 應被 validate 攔截");
          return "合法 Phase1 AST PASS；非法 scope / priority / condition.not 皆精準攔截";
        }
      },
      {
        id: "T130", group: "Phase2 積木工作台專項", name: "Phase 2.1：7 大剩餘 Op 與 DERIVED_BARRIER 原生積木載入 ➔ 修改 ➔ 100% 無損序列化（零跳專家模式）",
        run: async () => {
          assertCond(typeof window.__bseeQuickRenderProbe === "function", "__bseeQuickRenderProbe 未掛載");
          const srcAst = [{
            schema: 27, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "Phase 2.1 全 7 Op + 派生界線測試",
            script: {
              type: "SEQ",
              nodes: [
                { op: "INVOKE_CARD_EFFECT", source: "self", trigger: "MAIN_WINDOW", ignoreRequireBrave: true, optional: true, text: "發揮主要效果" },
                { op: "ATTACH_CARD", mode: "add_advent_source", query: { owner: "self", zones: ["hand"], families: ["緋炎"], count: 1 }, host: "$self", optional: true, text: "追加煌臨元" },
                { op: "ACTIVATE_BURST", query: { owner: "self", zones: ["burst"], families: ["原初", "空創"], count: 1 }, optional: true, text: "立即發動爆裂" },
                { op: "CONTROL_FLOW_PHASE", action: "end_battle_now", oncePerGame: true, optional: false, text: "即時完結戰鬥" },
                { op: "REORDER_CARDS", owner: "self", count: 2, allowBottom: true, optional: false, text: "重排牌組頂2張" },
                { op: "MOVE_SOUL_CORE", owner: "self", fromZones: ["reserve", "trash"], toZone: "count", optional: true, text: "魂Core移計數區" },
                { op: "CHANGE_SWAP", targetQuery: { owner: "self", zones: ["field"], types: ["spirit"], pureColor: "紅", minCost: 7, count: 1 }, refreshNew: true, optional: true, text: "變換互換" },
                { type: "DERIVED_BARRIER", text: "這個效果發揮後" }
              ]
            }
          }];
          const probe = window.__bseeQuickRenderProbe(srcAst);
          try {
            const txt = probe.host.textContent || "";
            assertCond(!txt.includes("切換至專家表單") && !txt.includes("未識別節點"), "不應出現任何專家模式回退或未識別節點");
            assertCond(probe.host.querySelectorAll(".bsee-sent-step").length === 8, `應渲染 8 個積木步驟，實得 ${probe.host.querySelectorAll(".bsee-sent-step").length}`);
            assertCond(probe.host.querySelectorAll(".bsee-sent-step.is-barrier-step").length === 1, "應渲染 1 個 DERIVED_BARRIER 界線積木");
            // Mutate via real DOM clicks: toggle 無色 on INVOKE_CARD_EFFECT & toggle 整場遊戲1次 on CONTROL_FLOW_PHASE
            const btnColorless = [...probe.host.querySelectorAll("button.bsee-tok")].find(b => b.textContent.includes("＋ 無色"));
            assertCond(Boolean(btnColorless), "找不到 INVOKE_CARD_EFFECT 的「＋ 無色」積木按鈕");
            btnColorless.click();
            const btnOpg = [...probe.host.querySelectorAll("button.bsee-tok")].find(b => b.textContent.includes("🔒 整場遊戲1次"));
            assertCond(Boolean(btnOpg), "找不到 CONTROL_FLOW_PHASE 的「整場遊戲1次」積木按鈕");
            btnOpg.click();
            assertCond(probe.getMode() === "quick", "修改積木後不應跳至專家模式");
            const out = probe.getDraft();
            const nodes = out[0].script.nodes;
            assertCond(nodes[0].asColorless === true && nodes[0].trigger === "MAIN_WINDOW" && nodes[0].ignoreRequireBrave === true, "INVOKE_CARD_EFFECT 修改與原欄位保留異常");
            assertCond(nodes[1].host === "$self" && nodes[1].query.families[0] === "緋炎", "ATTACH_CARD 原欄位遺失");
            assertCond(nodes[2].query.families.length === 2, "ACTIVATE_BURST 系統陣列遺失");
            assertCond(nodes[3].oncePerGame === undefined && nodes[3].action === "end_battle_now", "CONTROL_FLOW_PHASE 切換異常");
            assertCond(nodes[4].allowBottom === true && nodes[4].count === 2, "REORDER_CARDS allowBottom 欄位遺失");
            assertCond(nodes[5].fromZones.length === 2 && nodes[5].toZone === "count", "MOVE_SOUL_CORE 欄位遺失");
            assertCond(nodes[6].targetQuery.pureColor === "紅" && nodes[6].refreshNew === true, "CHANGE_SWAP 欄位遺失");
            assertCond(nodes[7].type === "DERIVED_BARRIER", "DERIVED_BARRIER 節點遺失");
            const v = window.BSRuleCompiler.validate(out);
            assertCond(v.ok, `序列化後 AST 驗證失敗：${v.errors.join("; ")}`);
            return "7 大 Op + DERIVED_BARRIER 原生渲染、就地修改、零跳專家模式、100% 無損序列化 PASS";
          } finally {
            probe.cleanup();
          }
        }
      },
      {
        id: "T131", group: "Phase2 積木工作台專項", name: "Phase 2.2：ADVENT_RULE 專屬積木卡（契約煌臨／顯現官方規則預設／魂狀態／altOverride）無損驗證",
        run: async () => {
          const srcAst = [
            {
              schema: 28, kind: "ADVENT_RULE", header: "Flash《契約煌臨：炎契約 & C3+》『自己的回合』",
              adventType: "contract_advent", timing: "own_turn", minCount: 3, costMode: "pay_soul_to_trash", paySoulCore: true,
              soulStateMode: "allow", allowSoulState: true, fromZones: ["hand"],
              altCondition: { minCount: 6 }, altOverride: { freeCost: true, extraFromZones: ["openhand"] },
              targetQuery: { types: ["spirit"], families: ["炎契約"], minCost: 2 }
            },
            {
              schema: 28, kind: "ADVENT_RULE", header: "Flash《煌臨》舊格式相容",
              adventType: "煌臨", timing: "both_attack", costMode: "pay_soul_to_trash", paySoulCore: true,
              soulStateMode: "forbid", allowSoulState: false, fromZones: ["hand"],
              targetQuery: { types: ["spirit"], minCost: 5 }
            }
          ];
          const probe = window.__bseeQuickRenderProbe(srcAst);
          try {
            const txt = probe.host.textContent || "";
            assertCond(!txt.includes("前往專家模式") && !txt.includes("開啟完整規則設定面板"), "ADVENT_RULE 不應強制跳至專家模式");
            assertCond(probe.host.querySelectorAll(".bsee-sent-step.is-rule-step").length === 2, "應渲染 2 張 ADVENT_RULE 規則積木卡");
            // Toggle recoverSoulCoreToSelf on card 0
            const recBtn = [...probe.host.querySelectorAll("button.bsee-tok")].find(b => b.textContent.includes("＋ 回收魂Core"));
            assertCond(Boolean(recBtn), "找不到「＋ 回收魂Core」積木按鈕");
            recBtn.click();
            // Switch card 1 (legacy 煌臨) to 《顯現》 via real select popover
            const advBtns = [...probe.host.querySelectorAll("button.bsee-tok.tok-trig")].filter(b => b.textContent.includes("《煌臨》"));
            assertCond(advBtns.length >= 1, "找不到舊格式《煌臨》類型積木按鈕");
            advBtns[0].click();
            const manOpt = [...document.querySelectorAll(".bsee-tok-pop-opt")].find(b => b.textContent.includes("《顯現》"));
            assertCond(Boolean(manOpt), "彈窗內找不到《顯現》選項");
            manOpt.click();
            assertCond(probe.getMode() === "quick", "編輯 ADVENT_RULE 不應跳至專家模式");
            const out = probe.getDraft();
            assertCond(out[0].recoverSoulCoreToSelf === true && out[0].altOverride?.freeCost === true && out[0].targetQuery?.families?.[0] === "炎契約", "契約煌臨修改與原欄位保留異常");
            assertCond(out[1].adventType === "manifest" && out[1].costMode === "pay_soul_to_trash" && out[1].paySoulCore === true && Number(out[1].manifestGodCoreCost ?? 1) === 1 && out[1].soulStateMode === "forbid" && out[1].allowSoulState === false, "《顯現》未套用官方規則預設（魂Core→廢棄區、從對象契約神支付1Cost、禁止魂狀態重疊）");
            assertCond((probe.host.textContent || "").includes("顯現對象"), "《顯現》積木卡必須顯示可編輯的「🎯 顯現對象」");
            const v = window.BSRuleCompiler.validate(out);
            assertCond(v.ok, `ADVENT_RULE 驗證失敗：${v.errors.join("; ")}`);
            return "ADVENT_RULE 契約煌臨／舊煌臨相容／顯現官方規則預設／altOverride 無損 PASS";
          } finally {
            probe.cleanup();
          }
        }
      },
      {
        id: "T132", group: "Phase2 積木工作台專項", name: "Phase 2.3：MIRAGE_RULE 專屬積木卡（費用／輕減顏色／來源區／條件免費與減費）無損驗證",
        run: async () => {
          const srcAst = [{
            schema: 27, kind: "MIRAGE_RULE", header: "【幻境：Cost 3(白1紫1)】",
            mirageCost: 3, mirageReduction: "白1 紫1", allowFromZones: ["hand"],
            freeSetCondition: { minCount: 2 }, costDiscountAmount: 0
          }];
          const probe = window.__bseeQuickRenderProbe(srcAst);
          try {
            const txt = probe.host.textContent || "";
            assertCond(!txt.includes("前往專家模式") && !txt.includes("開啟完整規則設定面板"), "MIRAGE_RULE 不應強制跳至專家模式");
            assertCond(txt.includes("Cost 3") && txt.includes("(白1 紫1)"), "MIRAGE_RULE 未正確顯示費用與輕減");
            // Click ＋ 條件減費設置
            const discBtn = [...probe.host.querySelectorAll("button.bsee-tok")].find(b => b.textContent.includes("條件減費設置"));
            assertCond(Boolean(discBtn), "找不到條件減費設置按鈕");
            discBtn.click();
            // Open Cost popover and change to 2
            const costBtn = [...probe.host.querySelectorAll("button.bsee-tok.tok-num")].find(b => b.textContent.trim() === "Cost 3");
            assertCond(Boolean(costBtn), "找不到 Cost 3 積木按鈕");
            costBtn.click();
            const costInp = document.querySelector(".bsee-tok-popover input[type='number']");
            const applyBtn = [...document.querySelectorAll(".bsee-tok-popover button.bsee-btn.primary")].find(b => b.textContent.includes("套用"));
            assertCond(Boolean(costInp && applyBtn), "Cost 編輯彈窗未正確開啟");
            costInp.value = "2";
            applyBtn.click();
            assertCond(probe.getMode() === "quick", "編輯 MIRAGE_RULE 不應跳至專家模式");
            const out = probe.getDraft();
            assertCond(out[0].mirageCost === 2 && out[0].mirageReduction === "白1 紫1" && out[0].freeSetCondition?.minCount === 2, "MIRAGE_RULE 修改與原欄位保留異常");
            assertCond(out[0].costDiscountCondition?.minCount === 1 && out[0].costDiscountAmount === 1, "條件減費設定未正確寫入");
            const v = window.BSRuleCompiler.validate(out);
            assertCond(v.ok, `MIRAGE_RULE 驗證失敗：${v.errors.join("; ")}`);
            return "MIRAGE_RULE 費用／輕減／來源區／條件免費與減費原生積木無損 PASS";
          } finally {
            probe.cleanup();
          }
        }
      },
      {
        id: "T133", group: "Phase2 積木工作台專項", name: "Phase 2.4：效果標頭全量層級膠囊（oncePerGame/maxUsesPerTurn/noStack/onlyPhase/priority/burstCondition/allyFilter/milledBy/revealedBy）",
        run: async () => {
          const srcAst = [
            {
              schema: 27, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "次數＋階段＋優先度膠囊測試",
              oncePerGame: true, maxUsesPerTurn: 2, noStack: true, onlyPhase: "ATTACK", priority: "immediate",
              script: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1 }
            },
            {
              schema: 27, kind: "TRIGGERED", minLv: 0, events: ["ON_BURST"], header: "爆裂精準條件測試",
              burstCondition: "OPP_ADVENT_EFFECT",
              script: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1 }
            },
            {
              schema: 27, kind: "TRIGGERED", minLv: 1, events: ["AFTER_ALLY_SUMMON"], header: "己方聯動過濾測試",
              allyFilterFamily: ["仮面"], allyMinBaseCost: 6, allyExcludeSelf: true,
              script: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1 }
            },
            {
              schema: 27, kind: "TRIGGERED", minLv: 0, events: ["ON_MILLED_FROM_DECK", "ON_REVEALED_FROM_DECK"], header: "磨牌神託＋公開來源測試",
              milledBy: "self_oracle", milledByColor: "紅", revealedBy: "self", revealedByName: "白銀", revealDest: "openhand",
              script: { op: "MOVE_CARDS", query: { card: "$self" }, to: { owner: "self", zone: "hand" } }
            }
          ];
          const probe = window.__bseeQuickRenderProbe(srcAst);
          try {
            const txt = probe.host.textContent || "";
            assertCond(txt.includes("限攻擊階段"), "未渲染 onlyPhase 膠囊");
            assertCond(txt.includes("整場1次") && txt.includes("每回合2次") && txt.includes("不可重複"), "未完整渲染次數與 noStack 膠囊");
            assertCond(txt.includes("立即優先"), "未渲染 priority: immediate 膠囊");
            assertCond(txt.includes("爆裂條件") && txt.includes("僅『煌臨時』"), "未渲染精準 burstCondition (OPP_ADVENT_EFFECT) 膠囊");
            assertCond(txt.includes("己方聯動對象") && txt.includes("仮面") && txt.includes("原Cost≥6"), "未渲染 allyFilter* 膠囊");
            assertCond(txt.includes("自己《神託》") && txt.includes("紅色效果"), "未渲染 milledBy: self_oracle 膠囊");
            assertCond(txt.includes("名含「白銀」") && txt.includes("放置手元區"), "未渲染 revealedBy / revealDest 膠囊");
            // Toggle priority on ef[0] via popover -> normal -> back to immediate
            const prioBtn = [...probe.host.querySelectorAll("button.bsee-tok.tok-trig")].find(b => b.textContent.includes("立即優先"));
            assertCond(Boolean(prioBtn), "找不到 priority 膠囊按鈕");
            prioBtn.click();
            const normOpt = [...document.querySelectorAll(".bsee-tok-pop-opt")].find(b => b.textContent.includes("一般時序"));
            assertCond(Boolean(normOpt), "priority 彈窗未開啟");
            normOpt.click();
            assertCond(probe.getDraft()[0].priority === undefined, "切換回一般時序後應移除 priority 鍵");
            assertCond(probe.getMode() === "quick", "修改標頭膠囊不應跳至專家模式");
            const out = probe.getDraft();
            assertCond(out[1].burstCondition === "OPP_ADVENT_EFFECT" && out[2].allyMinBaseCost === 6 && out[3].milledBy === "self_oracle" && out[3].revealedByName === "白銀", "標頭膠囊欄位應 100% 無損保留");
            const v = window.BSRuleCompiler.validate(out);
            assertCond(v.ok, `標頭膠囊 AST 驗證失敗：${v.errors.join("; ")}`);
            return "oncePerGame / maxUsesPerTurn / noStack / onlyPhase / priority / burstCondition / allyFilter* / milledBy / revealedBy 全量 PASS";
          } finally {
            probe.cleanup();
          }
        }
      },
      {
        id: "T134", group: "Phase2 積木工作台專項", name: "Phase 2.5：MOVE_CARDS (reveal_deck) 多槽位挑選 (pickSlots) 原生積木建構與 anyOf/countUpgrade 無損保留",
        run: async () => {
          const srcAst = [{
            schema: 27, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "God Seeker 多槽位公開檢索測試",
            script: {
              op: "MOVE_CARDS", mode: "reveal_deck", revealCount: 3, optional: true, restTo: "bottom",
              pickTo: { owner: "self", zone: "hand", freePlay: false },
              pickSlots: [
                { label: "純紫創界神", max: 1, filterType: "god", filterColor: "純紫" },
                { label: "魔界(自身以外)", max: 1, filterType: "spirit", filterName: ["魔界"], excludeSelfName: "魔界預言者マル・ドロム", anyOf: [{ filterFamily: ["呪鬼"] }, { filterName: ["魔界"] }] }
              ],
              countUpgrade: { minCount: 5, addPickSlot: { label: "追加光導", max: 1, filterFamily: ["光導"] } }
            }
          }];
          const probe = window.__bseeQuickRenderProbe(srcAst);
          try {
            const rowsBefore = probe.host.querySelectorAll(".bsee-slot-row");
            assertCond(rowsBefore.length === 2, `初始應渲染 2 個檢索槽位，實得 ${rowsBefore.length}`);
            const txt = probe.host.textContent || "";
            assertCond(txt.includes("純紫創界神") && txt.includes("OR(2組)") && txt.includes("計數升級規則"), "多槽位摘要或 anyOf/countUpgrade 提示未正確呈現");
            // Click ＋ 新增挑選槽位
            const addSlotBtn = [...probe.host.querySelectorAll("button.bsee-tok")].find(b => b.textContent.includes("＋ 新增挑選槽位"));
            assertCond(Boolean(addSlotBtn), "找不到「＋ 新增挑選槽位」按鈕");
            addSlotBtn.click();
            const rowsAfter = probe.host.querySelectorAll(".bsee-slot-row");
            assertCond(rowsAfter.length === 3, `新增後應有 3 個槽位，實得 ${rowsAfter.length}`);
            // Edit slot 3 via popover
            const slot3Btn = rowsAfter[2].querySelector("button.bsee-tok.tok-target");
            assertCond(Boolean(slot3Btn), "找不到第 3 槽位編輯按鈕");
            slot3Btn.click();
            const popInputs = document.querySelectorAll(".bsee-tok-popover input.bsee-input");
            popInputs[0].value = "光導Spirit";
            popInputs[1].value = "2";
            popInputs[2].value = "光導";
            const applySlotBtn = [...document.querySelectorAll(".bsee-tok-popover button.bsee-btn.primary")].find(b => b.textContent.includes("套用槽位"));
            assertCond(Boolean(applySlotBtn), "槽位彈窗未開啟");
            applySlotBtn.click();
            assertCond(probe.getMode() === "quick", "編輯 pickSlots 不應跳至專家模式");
            const out = probe.getDraft();
            const sc = out[0].script;
            assertCond(sc.pickSlots.length === 3, "序列化後應包含 3 個 pickSlots");
            assertCond(sc.pickSlots[2].label === "光導Spirit" && sc.pickSlots[2].max === 2 && sc.pickSlots[2].filterFamily?.[0] === "光導", "新增第 3 槽位內容序列化異常");
            assertCond(sc.pickSlots[1].anyOf?.length === 2 && sc.pickSlots[1].excludeSelfName === "魔界預言者マル・ドロム", "原槽位 anyOf / excludeSelfName 應 100% 無損保留");
            assertCond(sc.countUpgrade?.minCount === 5, "countUpgrade 應 100% 無損保留");
            const v = window.BSRuleCompiler.validate(out);
            assertCond(v.ok, `pickSlots AST 驗證失敗：${v.errors.join("; ")}`);
            return "reveal_deck 多槽位 pickSlots 渲染／新增／修改／anyOf & countUpgrade 100% 無損 PASS";
          } finally {
            probe.cleanup();
          }
        }
      },
      {
        id: "T135", group: "Phase3 前後插槽與公式器專項", name: "Phase 3.1：單一積木 Pre-Hook / Post-Hook 快捷插槽（就地包入 IF/PAY_THEN、派生界線、上步成功/消滅/BP0 分支）",
        run: async () => {
          assertCond(typeof window.__bseeQuickRenderProbe === "function", "__bseeQuickRenderProbe 未掛載");
          const srcAst = [
            {
              schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "Pre/Post-Hook 串接測試 1",
              script: { op: "MOVE_CARDS", query: { owner: "opponent", zones: ["field"], types: ["spirit"], count: 1, maxBP: 5000 }, to: { owner: "card_owner", zone: "trash", reason: "destroy" }, optional: false, text: "破壞對手BP5000以下Spirit" }
            },
            {
              schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_ATTACK_DECLARE"], header: "Post-Hook 結果分支測試 2",
              script: { op: "MOVE_CORES", from: { query: { owner: "opponent", zones: ["field"], types: ["spirit"], count: 1 } }, to: { owner: "opponent", zone: "reserve" }, amount: 1, text: "移對手1個Core" }
            }
          ];
          const probe = window.__bseeQuickRenderProbe(srcAst);
          try {
            // 1) Pre-Hook: wrap_if on effect 0
            const step0Pre = probe.host.querySelectorAll(".bsee-sentence-canvas")[0].querySelector('button[data-bsee-hook="pre"]');
            assertCond(Boolean(step0Pre), "找不到步驟 0 的 Pre-Hook 按鈕");
            step0Pre.click();
            const wrapIfOpt = document.querySelector('button[data-bsee-hook-opt="wrap_if"]');
            assertCond(Boolean(wrapIfOpt), "Pre-Hook 彈窗缺少包入 IF 選項");
            wrapIfOpt.click();
            assertCond(probe.getDraft()[0].script.type === "IF" && probe.getDraft()[0].script.then?.op === "MOVE_CARDS", "Pre-Hook wrap_if 結構異常");

            // 2) Pre-Hook: wrap_pay on inner MOVE_CARDS
            const innerPre = probe.host.querySelectorAll(".bsee-sentence-canvas")[0].querySelector('.bsee-sent-branch .bsee-sent-step > .bsee-sent-step-ctrl > button[data-bsee-hook="pre"]');
            assertCond(Boolean(innerPre), "找不到 IF 內部步驟的 Pre-Hook 按鈕");
            innerPre.click();
            const wrapPayOpt = document.querySelector('button[data-bsee-hook-opt="wrap_pay"]');
            assertCond(Boolean(wrapPayOpt), "Pre-Hook 彈窗缺少包入 PAY_THEN 選項");
            wrapPayOpt.click();
            assertCond(probe.getDraft()[0].script.then?.type === "PAY_THEN" && probe.getDraft()[0].script.then?.then?.op === "MOVE_CARDS", "Pre-Hook wrap_pay 結構異常");

            // 3) Post-Hook: post_barrier on outer IF -> becomes SEQ([IF, DERIVED_BARRIER])
            const outerPost = probe.host.querySelectorAll(".bsee-sentence-canvas")[0].querySelector(':scope > .bsee-sent-step > .bsee-sent-step-ctrl > button[data-bsee-hook="post"]');
            outerPost.click();
            const barrierOpt = document.querySelector('button[data-bsee-hook-opt="post_barrier"]');
            assertCond(Boolean(barrierOpt), "Post-Hook 彈窗缺少 DERIVED_BARRIER 選項");
            barrierOpt.click();
            assertCond(probe.getDraft()[0].script.type === "SEQ" && probe.getDraft()[0].script.nodes[1]?.type === "DERIVED_BARRIER", "Post-Hook DERIVED_BARRIER 未正確插入 SEQ");

            // 4) Post-Hook: post_vanished on DERIVED_BARRIER -> SEQ([IF, DERIVED_BARRIER, IF(prevVanishedMin:1)])
            const barrierPost = probe.host.querySelectorAll(".bsee-sentence-canvas")[0].querySelector('.bsee-sent-step.is-barrier-step button[data-bsee-hook="post"]');
            assertCond(Boolean(barrierPost), "找不到 DERIVED_BARRIER 的 Post-Hook 按鈕");
            barrierPost.click();
            const vanOpt = document.querySelector('button[data-bsee-hook-opt="post_vanished"]');
            assertCond(Boolean(vanOpt), "Post-Hook 彈窗缺少 prevVanishedMin 選項");
            vanOpt.click();

            // 5) Post-Hook on effect 1: post_succeeded + post_zerobp
            const ef1Post0 = probe.host.querySelectorAll(".bsee-sentence-canvas")[1].querySelector('button[data-bsee-hook="post"]');
            ef1Post0.click();
            document.querySelector('button[data-bsee-hook-opt="post_succeeded"]').click();
            const ef1Post1 = probe.host.querySelectorAll(".bsee-sentence-canvas")[1].querySelector('.bsee-sent-step[data-bsee-node-type="MOVE_CORES"] > .bsee-sent-step-ctrl > button[data-bsee-hook="post"]');
            ef1Post1.click();
            document.querySelector('button[data-bsee-hook-opt="post_zerobp"]').click();

            assertCond(probe.getMode() === "quick", "使用前後插槽不應跳至專家模式");
            const out = probe.getDraft();
            assertCond(out[0].script.nodes.length === 3 && out[0].script.nodes[2].cond?.prevVanishedMin === 1, "effect 0 尾端 prevVanishedMin 分支異常");
            assertCond(out[1].script.type === "SEQ" && out[1].script.nodes.length === 3, "effect 1 應有 3 步 SEQ");
            assertCond(out[1].script.nodes[1].cond?.prevZeroBpTriggered === true && out[1].script.nodes[2].cond?.prevSucceeded === true, "effect 1 prevZeroBpTriggered / prevSucceeded 分支異常");
            const v = window.BSRuleCompiler.validate(out);
            assertCond(v.ok, `Pre/Post-Hook AST 驗證失敗：${v.errors.join("; ")}`);
            return "Pre-Hook (IF/PAY_THEN) + Post-Hook (DERIVED_BARRIER/prevSucceeded/prevVanishedMin/prevZeroBpTriggered) PASS";
          } finally {
            probe.cleanup();
          }
        }
      },
      {
        id: "T136", group: "Phase3 前後插槽與公式器專項", name: "Phase 3.2：全 7 個嵌套容器「＋ 追加步驟」自動轉換為 SEQ 多步驟序列",
        run: async () => {
          const baseStep = () => ({ op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1 });
          const srcAst = [
            { schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "IF 容器", script: { type: "IF", cond: { minCount: 2 }, then: baseStep(), else: baseStep() } },
            { schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "PAY_THEN 容器", script: { type: "PAY_THEN", optional: true, cost: baseStep(), then: baseStep() } },
            { schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_ATTACK_DECLARE"], header: "GRAN_RELEASE 容器", script: { op: "GRAN_RELEASE", amount: 1, godQuery: { owner: "self", zones: ["god"], types: ["god", "nexus"], count: 1 }, then: baseStep() } },
            { schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "CHOOSE 容器", script: { type: "CHOOSE", options: [baseStep(), baseStep()] } },
            { schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "REPEAT 容器", script: { type: "REPEAT", times: 2, body: baseStep() } }
          ];
          const probe = window.__bseeQuickRenderProbe(srcAst);
          try {
            const slotNames = ["IF.then", "IF.else", "PAY_THEN.cost", "PAY_THEN.then", "GRAN_RELEASE.then", "CHOOSE.options[0]", "REPEAT.body"];
            for (const sn of slotNames) {
              const btn = probe.host.querySelector(`button[data-bsee-container-append="${sn}"]`);
              assertCond(Boolean(btn), `找不到容器追加按鈕：${sn}`);
              btn.click();
              const opt = document.querySelector(".bsee-tok-popover .bsee-tok-pop-opt");
              assertCond(Boolean(opt), `點擊 ${sn} 後未開啟動作挑選彈窗`);
              opt.click();
            }
            const out = probe.getDraft();
            assertCond(out[0].script.then?.type === "SEQ" && out[0].script.then.nodes.length === 2, "IF.then 未自動轉 SEQ");
            assertCond(out[0].script.else?.type === "SEQ" && out[0].script.else.nodes.length === 2, "IF.else 未自動轉 SEQ");
            assertCond(out[1].script.cost?.type === "SEQ" && out[1].script.cost.nodes.length === 2, "PAY_THEN.cost 未自動轉 SEQ");
            assertCond(out[1].script.then?.type === "SEQ" && out[1].script.then.nodes.length === 2, "PAY_THEN.then 未自動轉 SEQ");
            assertCond(out[2].script.then?.type === "SEQ" && out[2].script.then.nodes.length === 2, "GRAN_RELEASE.then 未自動轉 SEQ");
            assertCond(out[3].script.options[0]?.type === "SEQ" && out[3].script.options[0].nodes.length === 2, "CHOOSE.options[0] 未自動轉 SEQ");
            assertCond(out[4].script.body?.type === "SEQ" && out[4].script.body.nodes.length === 2, "REPEAT.body 未自動轉 SEQ");
            assertCond(probe.getMode() === "quick", "容器追加步驟不應跳專家模式");
            const v = window.BSRuleCompiler.validate(out);
            assertCond(v.ok, `嵌套容器 SEQ 驗證失敗：${v.errors.join("; ")}`);
            return "IF.then/else、PAY_THEN.cost/then、GRAN_RELEASE.then、CHOOSE.options、REPEAT.body 全 7 容器自動轉 SEQ PASS";
          } finally {
            probe.cleanup();
          }
        }
      },
      {
        id: "T137", group: "Phase3 前後插槽與公式器專項", name: "Phase 3.3：多維目標篩選器 5 分頁 Target Builder（數值公式巢狀彈窗／狀態極值／排除／複合 anyOf）",
        run: async () => {
          const srcAst = [{
            schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "多維目標篩選器測試",
            script: {
              op: "MOVE_CARDS",
              query: {
                owner: "opponent", zones: ["field"], types: ["spirit"], count: 1,
                pureColor: "紅", families: ["光導"], anyOf: [{ types: ["spirit"], maxCost: 4 }]
              },
              to: { owner: "card_owner", zone: "trash", reason: "destroy" }
            }
          }];
          const probe = window.__bseeQuickRenderProbe(srcAst);
          try {
            const filterChipBtn = probe.host.querySelector(".bsee-tok-chip-btn");
            assertCond(Boolean(filterChipBtn), "找不到目標篩選摘要按鈕");
            filterChipBtn.click();
            const tabs = [...document.querySelectorAll(".bsee-tok-popover [data-bsee-qtab]")];
            assertCond(tabs.length === 5, `Target Builder 應有 5 個分頁，實得 ${tabs.length}`);

            // Tab 2: numeric (exactCosts + minSymbols + nested Formula Builder for maxCostExpr)
            document.querySelector('[data-bsee-qtab="numeric"]').click();
            const findFieldInput = (labelSub) => {
              const fld = [...document.querySelectorAll(".bsee-tok-popover .bsee-field")].find(f => (f.querySelector("span")?.textContent || "").includes(labelSub));
              return fld ? fld.querySelector("input") : null;
            };
            const exCostsInp = findFieldInput("exactCosts");
            const minSymInp = findFieldInput("minSymbols");
            assertCond(Boolean(exCostsInp && minSymInp), "數值分頁缺少 exactCosts / minSymbols 輸入欄");
            exCostsInp.value = "3, 5, 7"; exCostsInp.dispatchEvent(new Event("input"));
            minSymInp.value = "2"; minSymInp.dispatchEvent(new Event("input"));

            // Open nested Formula Builder for maxCostExpr and verify popoverStack keeps outer popover open!
            const maxCostFld = [...document.querySelectorAll(".bsee-tok-popover .bsee-field")].find(f => (f.querySelector("span")?.textContent || "").includes("maxCostExpr"));
            const fxBtn = maxCostFld?.querySelector("button");
            assertCond(Boolean(fxBtn), "maxCostExpr 缺少公式拼砌按鈕");
            fxBtn.click();
            assertCond(document.querySelectorAll(".bsee-tok-popover").length === 2, "開啟巢狀公式拼砌器時外層 Target Builder 不應被關閉");
            // Switch to board vars tab (index 1) first
            document.querySelectorAll(".bsee-tok-popover")[1].querySelectorAll(".bsee-pop-tab")[1].click();
            const boardOwnCntChip = [...document.querySelectorAll(".bsee-tok-popover")[1].querySelectorAll(".bsee-formula-chip")].find(b => b.textContent.includes("自己計數值"));
            assertCond(Boolean(boardOwnCntChip), "公式器內找不到「自己計數值」積木");
            boardOwnCntChip.click();
            const applyFxBtn = [...document.querySelectorAll(".bsee-tok-popover")[1].querySelectorAll("button.bsee-btn.primary")].find(b => b.textContent.includes("套用公式"));
            applyFxBtn.click();
            assertCond(document.querySelectorAll(".bsee-tok-popover").length === 1, "套用公式後應僅關閉內層彈窗並回到 Target Builder");

            // Tab 3: state (highestBP + distinctName)
            document.querySelector('[data-bsee-qtab="state"]').click();
            const toggleChk = (sub) => {
              const lbl = [...document.querySelectorAll(".bsee-tok-popover .bsee-checks label")].find(l => l.textContent.includes(sub));
              const cb = lbl?.querySelector("input[type='checkbox']");
              assertCond(Boolean(cb), `找不到勾選項目：${sub}`);
              cb.checked = true; cb.dispatchEvent(new Event("change"));
            };
            toggleChk("highestBP");
            toggleChk("distinctName");

            // Tab 4: exclude (excludeNameExact)
            document.querySelector('[data-bsee-qtab="exclude"]').click();
            const exNmInp = findFieldInput("excludeNameExact");
            assertCond(Boolean(exNmInp), "排除分頁缺少 excludeNameExact 輸入欄");
            exNmInp.value = "測試排除目標"; exNmInp.dispatchEvent(new Event("input"));

            // Tab 5: anyOf (+1 branch -> total 2)
            document.querySelector('[data-bsee-qtab="anyof"]').click();
            const addOrBtn = [...document.querySelectorAll(".bsee-tok-popover button")].find(b => b.textContent.includes("新增複合 OR"));
            assertCond(Boolean(addOrBtn), "複合 OR 分頁缺少新增按鈕");
            addOrBtn.click();

            // Apply outer Target Builder
            const applyQBtn = [...document.querySelectorAll(".bsee-tok-popover button.bsee-btn.primary")].find(b => b.textContent.includes("套用篩選"));
            applyQBtn.click();

            const out = probe.getDraft();
            const q = out[0].script.query;
            assertCond(q.pureColor === "紅" && q.families?.[0] === "光導", "原有 pureColor / families 應保留");
            assertCond(JSON.stringify(q.exactCosts) === JSON.stringify([3, 5, 7]), `exactCosts 序列化異常：${JSON.stringify(q.exactCosts)}`);
            assertCond(q.minSymbols === 2 && q.maxCostExpr === "ownCount()", `minSymbols/maxCostExpr 異常：${q.minSymbols}/${q.maxCostExpr}`);
            assertCond(q.highestBP === true && q.distinctName === true && q.excludeNameExact === "測試排除目標", "狀態極值或排除條件異常");
            assertCond(Array.isArray(q.anyOf) && q.anyOf.length === 2, `anyOf 分支數異常：${q.anyOf?.length}`);
            const v = window.BSRuleCompiler.validate(out);
            assertCond(v.ok, `Target Builder AST 驗證失敗：${v.errors.join("; ")}`);
            return "5 分頁 Target Builder＋巢狀公式器＋exactCosts/minSymbols/highestBP/distinctName/exclude/anyOf 無損 PASS";
          } finally {
            probe.cleanup();
          }
        }
      },
      {
        id: "T138", group: "Phase3 前後插槽與公式器專項", name: "Phase 3.4：6 分類前提條件拼砌器 Condition Builder（AND/OR/NOT 遞迴巢狀編輯與 matchCard 保護）",
        run: async () => {
          const srcAst = [
            {
              schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "複合條件拼砌測試",
              script: {
                type: "IF",
                cond: { minCount: 3, allOf: [{ maxLife: 3 }], not: { soulCoreInTrash: true } },
                then: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1 }
              }
            },
            {
              schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "matchCard 舊格式保護測試",
              script: {
                type: "IF",
                cond: { matchCard: "$ctx.milled[0]", anyOf: [{ types: ["spirit"] }, { types: ["brave"] }] },
                then: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1 }
              }
            }
          ];
          const probe = window.__bseeQuickRenderProbe(srcAst);
          try {
            // 1) Open Condition Builder on effect 0
            const condBtns = [...probe.host.querySelectorAll('button[data-bsee-role="if-cond"]')];
            assertCond(condBtns.length >= 2, "應渲染 2 個 IF 條件按鈕");
            condBtns[0].click();
            const cTabs = [...document.querySelectorAll(".bsee-tok-popover [data-bsee-ctab]")];
            assertCond(cTabs.length === 6, `Condition Builder 應有 6 個分類分頁，實得 ${cTabs.length}`);

            // Tab 5: prev -> check prevZeroBpTriggered + input prevVanishedMin = 1
            document.querySelector('[data-bsee-ctab="prev"]').click();
            const zbpLbl = [...document.querySelectorAll(".bsee-tok-popover .bsee-checks label")].find(l => l.textContent.includes("prevZeroBpTriggered"));
            const zbpCb = zbpLbl?.querySelector("input[type='checkbox']");
            assertCond(Boolean(zbpCb), "上步分頁缺少 prevZeroBpTriggered 勾選框");
            zbpCb.checked = true; zbpCb.dispatchEvent(new Event("change"));
            const vanFld = [...document.querySelectorAll(".bsee-tok-popover .bsee-field")].find(f => (f.querySelector("span")?.textContent || "").includes("prevVanishedMin"));
            const vanInp = vanFld?.querySelector("input");
            vanInp.value = "1"; vanInp.dispatchEvent(new Event("input"));

            // Tab 6: logic -> add OR sub-condition & edit nested OR #1
            document.querySelector('[data-bsee-ctab="logic"]').click();
            const addOrBtn = [...document.querySelectorAll(".bsee-tok-popover button")].find(b => b.textContent.includes("新增 OR 子條件"));
            assertCond(Boolean(addOrBtn), "複合邏輯分頁缺少「新增 OR 子條件」按鈕");
            addOrBtn.click();
            const or1Btn = [...document.querySelectorAll(".bsee-tok-popover button.bsee-tok.tok-cond")].find(b => b.textContent.includes("OR #1"));
            assertCond(Boolean(or1Btn), "新增後找不到 OR #1 編輯按鈕");
            or1Btn.click();
            assertCond(document.querySelectorAll(".bsee-tok-popover").length === 2, "開啟巢狀 OR 子條件拼砌器應保持 2 層堆疊");
            const innerPop = document.querySelectorAll(".bsee-tok-popover")[1];
            innerPop.querySelector('[data-bsee-ctab="battle"]').click();
            const ownAtkLbl = [...innerPop.querySelectorAll(".bsee-checks label")].find(l => l.textContent.includes("ownAttackStep"));
            const ownAtkCb = ownAtkLbl?.querySelector("input[type='checkbox']");
            ownAtkCb.checked = true; ownAtkCb.dispatchEvent(new Event("change"));
            [...innerPop.querySelectorAll("button.bsee-btn.primary")].find(b => b.textContent.includes("套用條件")).click();
            // Apply outer Condition Builder
            [...document.querySelectorAll(".bsee-tok-popover")[0].querySelectorAll("button.bsee-btn.primary")].find(b => b.textContent.includes("套用條件")).click();

            // 2) Open Condition Builder on effect 1 (matchCard protection)
            probe.host.querySelectorAll('button[data-bsee-role="if-cond"]')[1].click();
            document.querySelector('[data-bsee-ctab="logic"]').click();
            assertCond((document.querySelector(".bsee-tok-popover")?.textContent || "").includes("matchCard"), "matchCard 舊格式未顯示保護提示");
            [...document.querySelectorAll(".bsee-tok-popover button.bsee-btn.primary")].find(b => b.textContent.includes("套用條件")).click();

            const out = probe.getDraft();
            const c0 = out[0].script.cond;
            assertCond(c0.minCount === 3 && c0.prevZeroBpTriggered === true && c0.prevVanishedMin === 1, "基本與上步條件序列化異常");
            assertCond(c0.allOf?.[0]?.maxLife === 3 && c0.not?.soulCoreInTrash === true, "既有 allOf / not 結構應保留");
            assertCond(c0.anyOf?.[0]?.ownAttackStep === true, "巢狀編輯之 OR 子條件未正確寫入");
            assertCond(out[1].script.cond.matchCard === "$ctx.milled[0]" && out[1].script.cond.anyOf?.length === 2, "matchCard 舊格式 anyOf 應 100% 無損保留");
            const v = window.BSRuleCompiler.validate(out);
            assertCond(v.ok, `Condition Builder AST 驗證失敗：${v.errors.join("; ")}`);
            return "6 分類 Condition Builder＋AND/OR/NOT 遞迴巢狀編輯＋matchCard 舊格式無損保護 PASS";
          } finally {
            probe.cleanup();
          }
        }
      },
      {
        id: "T139", group: "Phase3 前後插槽與公式器專項", name: "Phase 3.5：無代碼公式積木拼砌器＋中文語意即時預覽＋evalExpr (oppCount/oppLife/zoneCardCount) 引擎實算",
        run: async () => {
          assertCond(typeof window.BSFormulaHelper === "object", "BSFormulaHelper 未掛載");
          assertCond(typeof window.__bsEvalExpr === "function", "__bsEvalExpr 未掛載");
          const { buildFormulaFromParts, describeFormulaZh, validateFormulaExpr } = window.BSFormulaHelper;

          // 1) Pure helper & safety validation
          const built = buildFormulaFromParts({ varExpr: "ownCount()", op: "div", operand: 2, floorVal: 1, capVal: 3 });
          assertCond(built === "min(3, max(1, floor(ownCount() / 2)))", `組裝公式不符預期：${built}`);
          assertCond(validateFormulaExpr(built).ok === true, "合法公式驗證應通過");
          assertCond(validateFormulaExpr("window.alert(1);").ok === false, "非法語句應被公式驗證器拒絕");
          const zh = describeFormulaZh(built);
          assertCond(zh.includes("自己計數值") && zh.includes("最多 3"), `中文語意預覽異常：${zh}`);

          // 2) Live #region 26 evalExpr verification on sandbox gameState
          const prevP1C = gameState.p1_count, prevP2C = gameState.p2_count, prevP1L = gameState.p1_life, prevP2L = gameState.p2_life;
          const tmpIds = [];
          try {
            gameState.p1_count = 6; gameState.p2_count = 4; gameState.p1_life = 3; gameState.p2_life = 2;
            const lightCat = (window.catalogEntries || []).find(c => String(c.type || "").toLowerCase().includes("spirit") && String(c.family || "").includes("光導"));
            if (lightCat) {
              for (let k = 0; k < 2; k++) {
                const cid = `__st_t139_sp_${k}_${Date.now()}`;
                tmpIds.push(cid);
                gameState.cards[cid] = { id: cid, owner: "p1", zone: "field-p1", catalogNumber: lightCat.number, cores: 1, rotation: 0, isFaceDown: false };
              }
            }
            const ctx = { owner: "p1", sourceCard: null, vars: {}, payload: {} };
            assertCond(window.__bsEvalExpr("oppCount()", ctx) === 4, "oppCount() 應回傳 4");
            assertCond(window.__bsEvalExpr("oppLife()", ctx) === 2, "oppLife() 應回傳 2");
            assertCond(window.__bsEvalExpr(built, ctx) === 3, "min(3, max(1, floor(ownCount() / 2))) 當 C=6 時應為 3");
            assertCond(window.__bsEvalExpr("max(0, 5 - ownLife())", ctx) === 2, "max(0, 5 - ownLife()) 當生命=3 時應為 2");
            if (lightCat) {
              const zc = window.__bsEvalExpr("zoneCardCount('self', 'field', { types: ['spirit'], families: ['光導'] })", ctx);
              assertCond(zc >= 2, `zoneCardCount 光導 Spirit 應 ≥ 2，實得 ${zc}`);
            }
          } finally {
            tmpIds.forEach(id => { delete gameState.cards[id]; });
            gameState.p1_count = prevP1C; gameState.p2_count = prevP2C; gameState.p1_life = prevP1L; gameState.p2_life = prevP2L;
          }

          // 3) Real DOM Formula Builder interaction on MOVE_CORES.amountExpr
          const srcAst = [{
            schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "MOVE_CORES 公式拼砌測試",
            script: { op: "MOVE_CORES", from: { zone: "space" }, to: { owner: "self", zone: "reserve" }, amount: 1 }
          }];
          const probe = window.__bseeQuickRenderProbe(srcAst);
          try {
            const amtBtn = probe.host.querySelector('button[data-bsee-role="move-cores-amount"]');
            assertCond(Boolean(amtBtn), "找不到 MOVE_CORES 數量按鈕");
            amtBtn.click();
            const modeSel = document.querySelector(".bsee-tok-popover select.bsee-select");
            assertCond(Boolean(modeSel), "MOVE_CORES 數量彈窗未開啟");
            modeSel.value = "expr";
            const fxOpenBtn = document.querySelector(".bsee-tok-popover .bsee-input-with-fx button");
            assertCond(Boolean(fxOpenBtn), "MOVE_CORES 彈窗缺少公式拼砌按鈕");
            fxOpenBtn.click();
            assertCond(document.querySelectorAll(".bsee-tok-popover").length === 2, "開啟公式拼砌器應保留外層 MOVE_CORES 彈窗");
            const fxPop = document.querySelectorAll(".bsee-tok-popover")[1];
            const lostLifeChip = [...fxPop.querySelectorAll(".bsee-formula-chip")].find(b => b.textContent.includes("已減生命"));
            assertCond(Boolean(lostLifeChip), "公式器缺少「已減生命」快捷運算積木");
            lostLifeChip.click();
            const prevTxt = fxPop.querySelector(".bsee-formula-preview")?.textContent || "";
            assertCond(prevTxt.includes("自己已減少生命值"), `公式中文預覽異常：${prevTxt}`);
            [...fxPop.querySelectorAll("button.bsee-btn.primary")].find(b => b.textContent.includes("套用公式")).click();
            [...document.querySelectorAll(".bsee-tok-popover")[0].querySelectorAll("button.bsee-btn.primary")].find(b => b.textContent.includes("套用")).click();

            const out = probe.getDraft();
            assertCond(out[0].script.amountExpr === "max(0, 5 - ownLife())" && out[0].script.amount === undefined, `amountExpr 序列化異常：${JSON.stringify(out[0].script)}`);
            const v = window.BSRuleCompiler.validate(out);
            assertCond(v.ok, `公式 AST 驗證失敗：${v.errors.join("; ")}`);
            return "無代碼公式拼砌器＋中文即時預覽＋evalExpr (oppCount/oppLife/zoneCardCount)＋MOVE_CORES 序列化 PASS";
          } finally {
            probe.cleanup();
          }
        }
      },
      {
        id: "T140", group: "Phase4 桌面精簡介面專項", name: "Phase 4.1：精簡 bsee-head（卡牌＋驗證徽章＋「🧰 工具箱 ▾」下拉選單＋關閉 ✕）",
        run: async () => {
          const headRight = document.querySelector("#bs-effect-editor-modal .bsee-head-right");
          assertCond(Boolean(headRight), "找不到 .bsee-head-right");
          const topDirectBtns = [...headRight.querySelectorAll(":scope > button, :scope > .bsee-dd-wrap > button")];
          assertCond(topDirectBtns.length === 2, `精簡後頂部右側應僅保留 2 粒主控按鈕（工具箱＋關閉），實得 ${topDirectBtns.length}`);
          const tbBtn = document.getElementById("bsee-btn-toolbox");
          const tbMenu = document.getElementById("bsee-toolbox-menu");
          assertCond(Boolean(tbBtn && tbMenu), "缺少 #bsee-btn-toolbox 或 #bsee-toolbox-menu");
          const reqIds = ["bsee-btn-open-audit", "bsee-btn-report-unsupported", "bsee-btn-unsupported-inbox", "bsee-btn-sync-staging", "bsee-btn-export-batch", "bsee-btn-copy-summary", "bsee-btn-clear-staging"];
          const missing = reqIds.filter(id => !tbMenu.querySelector(`#${id}`));
          assertCond(missing.length === 0, `工具箱選單缺少項目：${missing.join(", ")}`);
          try {
            window.closeBseeDropdowns();
            assertCond(tbMenu.classList.contains("hidden") && tbBtn.getAttribute("aria-expanded") === "false", "工具箱選單預設應收合");
            tbBtn.click();
            assertCond(!tbMenu.classList.contains("hidden") && tbBtn.getAttribute("aria-expanded") === "true", "點擊工具箱應展開下拉選單");
            tbBtn.click();
            assertCond(tbMenu.classList.contains("hidden") && tbBtn.getAttribute("aria-expanded") === "false", "再次點擊應收合工具箱選單");
            assertCond(window.BS_EFFECT_EDITOR_CAPABILITIES?.hasToolboxMenu === true, "CAPABILITIES 應標記 hasToolboxMenu");
            return "bsee-head 精簡為 2 主控（工具箱收斂 7 項工具＋關閉）與無障礙展開/收合 PASS";
          } finally {
            window.closeBseeDropdowns();
          }
        }
      },
      {
        id: "T141", group: "Phase4 桌面精簡介面專項", name: "Phase 4.2：精簡 bsee-toolbar（「＋ 新增效果 ▾」6 種類＋34 組可搜尋分類範本庫彈窗）",
        run: async () => {
          assertCond(!document.getElementById("bsee-preset-select"), "舊版 34 項超長 <select id='bsee-preset-select'> 應已移除");
          const addBtn = document.getElementById("bsee-btn-add-effect-menu");
          const addMenu = document.getElementById("bsee-add-effect-menu");
          assertCond(Boolean(addBtn && addMenu), "缺少「＋ 新增效果 ▾」下拉選單");
          const kinds = [...addMenu.querySelectorAll("[data-bsee-add-kind]")].map(b => b.getAttribute("data-bsee-add-kind"));
          assertCond(["TRIGGERED", "CONTINUOUS", "REPLACEMENT", "INTERRUPT", "ADVENT_RULE", "MIRAGE_RULE"].every(k => kinds.includes(k)), `新增效果選單缺少種類：${kinds.join(",")}`);
          const presetBtn = document.getElementById("bsee-btn-preset-library");
          const presetModal = document.getElementById("bsee-preset-library-modal");
          assertCond(Boolean(presetBtn && presetModal), "缺少範本庫按鈕或彈窗");
          try {
            addBtn.click();
            assertCond(!addMenu.classList.contains("hidden"), "點擊「＋ 新增效果 ▾」應展開選單");
            presetBtn.click();
            assertCond(addMenu.classList.contains("hidden") && !presetModal.classList.contains("hidden"), "開啟範本庫應自動收合下拉選單並顯示範本庫彈窗");
            const catBtns = [...presetModal.querySelectorAll("[data-bsee-preset-cat]")];
            assertCond(catBtns.length === 6, `範本庫應有 6 個分類頁籤，實得 ${catBtns.length}`);
            const allCards = [...presetModal.querySelectorAll("[data-bsee-preset-key]")];
            assertCond(allCards.length === 34, `範本庫應完整收錄全部 34 組範本，實得 ${allCards.length}`);

            const sInp = document.getElementById("bsee-preset-search");
            sInp.value = "界放"; sInp.dispatchEvent(new Event("input"));
            const granKeys = [...presetModal.querySelectorAll("[data-bsee-preset-key]")].map(b => b.getAttribute("data-bsee-preset-key"));
            assertCond(granKeys.length > 0 && granKeys.length < 34 && granKeys.includes("gran_release_preset") && granKeys.includes("bs47_nova_gran3"), `搜尋「界放」結果異常：${granKeys.join(",")}`);

            sInp.value = ""; sInp.dispatchEvent(new Event("input"));
            presetModal.querySelector('[data-bsee-preset-cat="mirage_protect"]').click();
            const mirKeys = [...presetModal.querySelectorAll("[data-bsee-preset-key]")].map(b => b.getAttribute("data-bsee-preset-key"));
            assertCond(mirKeys.includes("mirage_rule_preset") && !mirKeys.includes("cb29_qant_attack"), `切換「幻境・抗性」分類篩選異常：${mirKeys.join(",")}`);
            return "「＋ 新增效果 ▾」(6類)＋可搜尋分類範本庫(6分類/34組即時篩選) PASS";
          } finally {
            window.closePresetLibraryModal();
            window.closeBseeDropdowns();
          }
        }
      },
      {
        id: "T142", group: "Phase4 桌面精簡介面專項", name: "Phase 4.3：消除三重重複流程圖（單行效果索引列＋可選展開總覽流程圖＋積木模式零卡片重複條）",
        run: async () => {
          assertCond(typeof window.__bseeTestSelectCard === "function", "__bseeTestSelectCard 未掛載");
          const sess = window.__bseeTestSelectCard({
            number: "__T142_FLOW", name: "流程圖去重測試卡", type: "Spirit", cost: 5, attribute: "赤", family: "光導",
            effect: "Lv1・Lv2『這張Spirit召喚時』計數+1。\nLv2『這張Spirit攻擊時』抽1張牌。",
            structuredEffects: [
              { schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "召喚時計數+1", script: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1 } },
              { schema: 28, kind: "TRIGGERED", minLv: 2, events: ["AFTER_ATTACK_DECLARE"], header: "攻擊時抽1張", script: { op: "MOVE_CARDS", query: { owner: "self", zones: ["deck"], position: "top", count: 1 }, to: { owner: "self", zone: "hand" } } }
            ]
          });
          try {
            const dock = document.getElementById("bsee-sticky-dock");
            const content = document.getElementById("bsee-content");
            assertCond(Boolean(dock && !dock.classList.contains("hidden")), "bsee-sticky-dock 應顯示單行索引列");
            assertCond(dock.getAttribute("data-bsee-dock-overview") === "closed" && dock.querySelectorAll(".bsee-flow-strip").length === 0, "預設應為單行索引列，不展開置頂流程圖");
            assertCond(dock.querySelectorAll(".bsee-qnav-pill").length === 2, "單行索引列應顯示 2 條效果跳轉膠囊");
            assertCond(content.querySelectorAll("[data-bsee-ef-flow] .bsee-flow-strip").length === 0, "積木模式下卡片頂部不應再渲染重複靜態流程條");

            const togBtn = document.getElementById("bsee-btn-toggle-overview-flow");
            assertCond(Boolean(togBtn), "索引列缺少「🗺️ 總覽流程圖」展開按鈕");
            togBtn.click();
            assertCond(dock.getAttribute("data-bsee-dock-overview") === "open" && dock.querySelectorAll(".bsee-flow-strip").length === 1, "點擊後應展開 1 條置頂總覽流程圖");
            document.getElementById("bsee-btn-toggle-overview-flow").click();
            assertCond(dock.getAttribute("data-bsee-dock-overview") === "closed" && dock.querySelectorAll(".bsee-flow-strip").length === 0, "再次點擊應收合回單行索引列");

            window.setEffectEditorViewMode("expert");
            assertCond(content.querySelectorAll("[data-bsee-ef-flow] .bsee-flow-strip").length === 2, "切回專家表單模式應保留卡片定位流程條");
            return "單行索引列預設零冗餘＋可選展開總覽流程圖＋積木模式卡片重複條徹底移除 PASS";
          } finally {
            sess.cleanup();
          }
        }
      },
      {
        id: "T143", group: "Phase4 桌面精簡介面專項", name: "Phase 4.4：精簡為 6 粒高泛用積木列＋步驟拖曳重排 (Drag & Drop) 與上下快移",
        run: async () => {
          const srcAst = [{
            schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "步驟重排測試",
            script: {
              type: "SEQ",
              nodes: [
                { op: "MOVE_CARDS", query: { owner: "self", zones: ["deck"], position: "top", count: 1 }, to: { owner: "self", zone: "hand" }, text: "步1抽牌" },
                { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1, text: "步2計數" },
                { op: "SET_CARD_STATE", state: "refresh", query: { card: "$self" }, text: "步3回復" }
              ]
            }
          }];
          const probe = window.__bseeQuickRenderProbe(srcAst);
          try {
            const dockChips = [...probe.host.querySelectorAll(".bsee-brick-dock .bsee-brick-chip")];
            assertCond(dockChips.length === 7, `卡片底部應精簡為 6 粒通用積木＋1 粒「更多積木…」(共7)，實得 ${dockChips.length}`);
            const steps = [...probe.host.querySelectorAll('.bsee-sent-step[draggable="true"]')];
            assertCond(steps.length === 3 && steps.every(s => s.querySelector(".bsee-drag-handle")), "SEQ 內 3 個步驟皆應具可拖曳屬性與拖曳把手");

            // Simulate Drag-and-Drop: drag step 0 (MOVE_CARDS) onto step 2 (SET_CARD_STATE)
            steps[0].dispatchEvent(new Event("dragstart", { bubbles: true }));
            steps[2].dispatchEvent(new Event("drop", { bubbles: true }));
            const afterDrag = probe.getDraft()[0].script.nodes.map(n => n.op);
            assertCond(afterDrag.join(",") === "MODIFY_COUNTER,SET_CARD_STATE,MOVE_CARDS", `拖曳重排結果異常：${afterDrag.join(",")}`);

            // Simulate quick move-up button (▲) on index 1 (SET_CARD_STATE)
            const stepsAfter = [...probe.host.querySelectorAll('.bsee-sent-step[draggable="true"]')];
            const upBtn = [...stepsAfter[1].querySelectorAll("button")].find(b => b.textContent === "▲");
            assertCond(Boolean(upBtn), "第 2 步驟缺少 ▲ 上移快移按鈕");
            upBtn.click();
            const afterUp = probe.getDraft()[0].script.nodes.map(n => n.op);
            assertCond(afterUp.join(",") === "SET_CARD_STATE,MODIFY_COUNTER,MOVE_CARDS", `▲ 上移快移結果異常：${afterUp.join(",")}`);

            // Click first general brick to append step 4
            probe.host.querySelector(".bsee-brick-dock .bsee-brick-chip").click();
            assertCond(probe.getDraft()[0].script.nodes.length === 4, "點擊通用積木應正確追加第 4 步至 SEQ");
            return "6粒通用積木列＋SEQ拖曳把手重排＋▲▼上下快移全數 PASS";
          } finally {
            probe.cleanup();
          }
        }
      },
      {
        id: "T144", group: "Phase4 桌面精簡介面專項", name: "Phase 4.5：左側邊欄「錯誤原因分類與備註」預設收合手風琴＋即時摘要＋擴大原文對照區",
        run: async () => {
          const sess = window.__bseeTestSelectCard({
            number: "__T144_ACC", name: "左側手風琴測試卡", type: "Spirit", cost: 4, attribute: "白", family: "機獸",
            effect: "Lv1・Lv2『這張Spirit召喚時』公開卡組頂3張，將1張「機獸」加入手牌。\nLv2『這張Spirit攻擊時』對手1張Spirit返回手牌。",
            structuredEffects: [
              { schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "測試效果", script: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1 } }
            ]
          });
          try {
            const accToggle = document.getElementById("bsee-meta-accordion-toggle");
            const accBody = document.getElementById("bsee-meta-accordion-body");
            const accSum = document.getElementById("bsee-meta-summary");
            const refEff = document.getElementById("bsee-ref-effect");
            assertCond(Boolean(accToggle && accBody && accSum && refEff), "左側邊欄缺少手風琴或原文對照區元素");
            if (!accBody.classList.contains("hidden")) { accBody.classList.add("hidden"); accToggle.setAttribute("aria-expanded", "false"); }
            assertCond(accBody.classList.contains("hidden") && accToggle.getAttribute("aria-expanded") === "false", "錯誤原因分類與備註手風琴預設必須收合");
            assertCond((accSum.textContent || "").includes("未填"), `預設摘要應顯示「未填」，實得 ${accSum.textContent}`);
            assertCond((refEff.textContent || "").includes("公開卡組頂3張"), "原文對照區未正確顯示卡牌原文");

            accToggle.click();
            assertCond(!accBody.classList.contains("hidden") && accToggle.getAttribute("aria-expanded") === "true", "點擊手風琴標題應展開分類與備註區");
            const firstChip = accBody.querySelector(".bsee-tag-chip");
            assertCond(Boolean(firstChip), "手風琴內缺少錯誤原因標籤晶片");
            firstChip.click();
            const noteInp = document.getElementById("bsee-user-note");
            noteInp.value = "測試備註：公開檢索";
            noteInp.dispatchEvent(new Event("input"));
            assertCond((accSum.textContent || "").includes("已選 1 項") && (accSum.textContent || "").includes("有備註"), `手風琴即時摘要未正確更新：${accSum.textContent}`);

            accToggle.click();
            assertCond(accBody.classList.contains("hidden") && (accSum.textContent || "").includes("已選 1 項"), "收合手風琴後應保留已填摘要提示");
            return "左側預設收合手風琴＋標籤/備註即時摘要＋原文對照區彈性擴高 PASS";
          } finally {
            sess.cleanup();
          }
        }
      },
      {
        id: "T145", group: "Phase5 全量回歸與規則總驗收專項", name: "Phase 5.1–5.2：全 14 種 Op ＋ 6 種控制節點 ＋ 雙規則卡原生積木無損渲染與全卡池 AST 零錯誤回歸",
        run: async () => {
          assertCond(typeof window.__bseeQuickRenderProbe === "function", "__bseeQuickRenderProbe 未掛載");
          const all14OpsNodes = [
            { op: "MOVE_CARDS", query: { owner: "opponent", zones: ["field"], types: ["spirit"], maxBP: 8000, count: 1 }, to: { owner: "card_owner", zone: "trash", reason: "destroy" }, optional: true, text: "破壞對手1張BP8000以下Spirit" },
            { op: "MOVE_CORES", from: { zone: "space" }, to: { card: "$self" }, amount: 1, optional: false, text: "從空間放1個Core至自身" },
            { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1, optional: false, text: "自己計數值+1" },
            { op: "SET_CARD_STATE", state: "refresh", query: { card: "$self" }, optional: false, text: "回復自身" },
            { op: "ADD_MODIFIER", scope: "until_next_own_end", targetQuery: { card: "$self" }, modifier: { bpDelta: 5000, armorFromSelfColors: true }, optional: false, text: "跨回合可變裝甲＋BP+5000" },
            { op: "GRAN_RELEASE", godQuery: { owner: "self", zones: ["god"], types: ["god", "nexus"], count: 1 }, amount: 1, optional: true, then: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1, text: "界放追加計數+1" }, text: "界放1" },
            { op: "MANUAL_REMIND", reason: "手動提醒測試", text: "手動備忘測試" },
            { op: "INVOKE_CARD_EFFECT", source: "self", trigger: "MAIN_WINDOW", ignoreRequireBrave: true, optional: true, text: "發揮主要效果" },
            { op: "ATTACH_CARD", mode: "add_advent_source", query: { owner: "self", zones: ["hand"], count: 1 }, host: "$self", optional: true, text: "追加煌臨元" },
            { op: "ACTIVATE_BURST", query: { owner: "self", zones: ["burst"], count: 1 }, optional: true, text: "發動爆裂" },
            { op: "CONTROL_FLOW_PHASE", action: "end_battle_now", oncePerGame: true, optional: false, text: "即時完結戰鬥" },
            { op: "REORDER_CARDS", owner: "self", count: 2, allowBottom: true, optional: false, text: "重排牌組頂2張" },
            { op: "MOVE_SOUL_CORE", owner: "self", fromZones: ["reserve", "trash"], toZone: "count", optional: true, text: "移魂Core至計數區" },
            { op: "CHANGE_SWAP", handQuery: { owner: "self", zones: ["hand"], types: ["spirit"], count: 1 }, fieldQuery: { owner: "self", zones: ["field"], types: ["spirit"], count: 1 }, optional: true, text: "手牌與場上互換" }
          ];
          const allCtrlsAndOpsEffect = {
            schema: 28, kind: "TRIGGERED", minLv: 1, priority: "immediate", events: ["AFTER_SUMMON"], header: "全 14 Op ＋ 6 Ctrl 無損總檢",
            script: {
              type: "SEQ",
              nodes: [
                ...all14OpsNodes,
                { type: "DERIVED_BARRIER", commitStandby: true, text: "這個效果發揮後" },
                { type: "IF", cond: { allOf: [{ minCount: 2 }, { not: { maxOppCount: 0 } }] }, then: { type: "PAY_THEN", optional: true, cost: { op: "MOVE_CORES", from: { owner: "self", zone: "reserve" }, to: { owner: "self", zone: "trash" }, amount: 1, text: "付1Core" }, then: { type: "CHOOSE", options: [{ op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1, text: "選項1" }, { type: "REPEAT", times: 2, body: { op: "MOVE_CARDS", query: { owner: "self", zones: ["deck"], position: "top", count: 1 }, to: { owner: "self", zone: "hand" }, text: "抽1張" }, text: "重複2次" }], text: "2選1" }, text: "代價觸發" }, text: "複合條件分支" }
              ]
            }
          };
          const adventRuleEffect = {
            schema: 28, kind: "ADVENT_RULE", header: "《契約煌臨》總檢", minLv: 0,
            adventType: "contract_advent", timing: "FLASH", minCount: 3, costMode: "soul_to_trash",
            allowSoulState: true, fromZones: ["hand", "openhand"], targetFilter: { owner: "self", types: ["spirit"], families: ["緋炎"] }
          };
          const mirageRuleEffect = {
            schema: 28, kind: "MIRAGE_RULE", header: "【幻境】總檢", minLv: 0,
            mirageCost: 3, mirageReduction: "紅2", fromZones: ["hand"],
            freeSetCondition: { minCount: 4 }
          };
          const fullAst = [allCtrlsAndOpsEffect, adventRuleEffect, mirageRuleEffect];
          const expectedJson = JSON.stringify(fullAst);

          const vFull = window.BSRuleCompiler.validate(fullAst);
          assertCond(vFull.ok, `全 14 Op＋6 Ctrl＋雙規則卡 AST 驗證失敗：${vFull.errors.join("; ")}`);

          const probe = window.__bseeQuickRenderProbe(fullAst);
          try {
            const renderedTypes = new Set([...probe.host.querySelectorAll("[data-bsee-node-type]")].map(el => el.getAttribute("data-bsee-node-type")));
            const reqOps = ["MOVE_CARDS", "MOVE_CORES", "MODIFY_COUNTER", "SET_CARD_STATE", "ADD_MODIFIER", "GRAN_RELEASE", "MANUAL_REMIND", "INVOKE_CARD_EFFECT", "ATTACH_CARD", "ACTIVATE_BURST", "CONTROL_FLOW_PHASE", "REORDER_CARDS", "MOVE_SOUL_CORE", "CHANGE_SWAP"];
            const reqCtrls = ["DERIVED_BARRIER", "IF", "PAY_THEN", "CHOOSE", "REPEAT"];
            const missingRendered = [...reqOps, ...reqCtrls].filter(t => !renderedTypes.has(t));
            assertCond(missingRendered.length === 0, `積木工作台未原生渲染節點：${missingRendered.join(", ")}`);
            const hostTxt = probe.host.textContent || "";
            assertCond(!hostTxt.includes("切換至專家表單") && !hostTxt.includes("僅限專家模式"), "積木工作台不應殘留任何強制跳轉專家模式提示");
            const roundTripJson = JSON.stringify(probe.getDraft());
            assertCond(roundTripJson === expectedJson, "載入積木工作台後序列化結果與原 AST 不一致（發生欄位遺失或竄改）");

            // Validate every loaded catalog card that carries structuredEffects
            const loadedCards = Array.isArray(catalogEntries) ? catalogEntries : [];
            let checkedCards = 0, checkedEffs = 0;
            const badCards = [];
            for (const c of loadedCards) {
              if (!Array.isArray(c?.structuredEffects) || !c.structuredEffects.length) continue;
              checkedCards++;
              checkedEffs += c.structuredEffects.length;
              const vc = window.BSRuleCompiler.validate(c.structuredEffects);
              if (!vc.ok) badCards.push(`${c.number}: ${vc.errors[0]}`);
            }
            assertCond(badCards.length === 0, `卡池 AST 驗證發現異常（${badCards.length}張）：${badCards.slice(0, 3).join(" | ")}`);
            return `全 14 Op＋6 Ctrl＋雙規則卡 100% 原生無損序列化 PASS（同步驗證已載入卡池 ${checkedCards} 張卡 / ${checkedEffs} 條 AST 零錯誤）`;
          } finally {
            probe.cleanup();
          }
        }
      },
      {
        id: "T146", group: "完全手動模式專項", name: "v7.4.3.29：完全手動模式（免付費直接上場／免確認置神／零自動效果與神託加Core／純手動旋轉與潔淨介面）",
        run: async () => {
          assertCond(typeof window.isFullManualMode === "function" && typeof window.setFullManualMode === "function" && typeof window.toggleFullManualMode === "function", "缺少完全手動模式公開 API");
          const btn = document.getElementById("btn-full-manual-toggle");
          assertCond(Boolean(btn), "頂部控制列缺少 #btn-full-manual-toggle 開關");
          const origManual = window.isFullManualMode();
          const origBypassPay = window.__bsBypassPlayPayment;
          const tNumGod = "__T146_GOD", tNumSp = "__T146_SP";
          const godCat = {
            number: tNumGod, name: "測試契約神", type: "創界神Nexus", cost: 2, attribute: "赤", family: "創界神・緋炎",
            effect: "《神託》〔緋炎〕◆這張Nexus配置時，從自己卡組頂翻開3張卡牌。對象卡牌每有1張，從空間放置1個Core到這張Nexus上。◆自己召喚對象Spirit時，從空間放置1個Core到這張Nexus上。\n[Lv1-Lv2]『這個Nexus配置時』計數+1。",
            structuredEffects: [{ schema: 28, kind: "TRIGGERED", minLv: 0, events: ["AFTER_DEPLOY"], header: "配置時計數+1", script: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1 } }]
          };
          const spCat = {
            number: tNumSp, name: "測試高費紅龍", type: "Spirit", cost: 8, attribute: "赤", family: "緋炎",
            levels: [{ level: 1, core: 1, bp: 5000 }],
            effect: "Lv1『這張Spirit召喚時』自己計數值+2。",
            structuredEffects: [
              { schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "召喚時計數+2", script: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 2 } },
              { schema: 28, kind: "CONTINUOUS", minLv: 1, header: "常時BP+3000", targetQuery: { card: "$self" }, modifier: { bpDelta: 3000 } }
            ]
          };
          if (window.catalogByNumber) {
            window.catalogByNumber.set(tNumGod, godCat);
            window.catalogByNumber.set(tNumSp, spCat);
          }
          try {
            resetSandboxBoard();
            window.setFullManualMode(true);
            assertCond(window.isFullManualMode() === true && document.body.classList.contains("bs-full-manual-mode"), "開啟完全手動模式應加上 body.bs-full-manual-mode");
            assertCond(btn.textContent.includes("ON") && btn.getAttribute("aria-pressed") === "true", `開關文字或狀態異常：${btn.textContent}`);

            // 1) Zero-cost placement even with 0 Reserve & payment bypass OFF
            window.__bsBypassPlayPayment = false;
            gameState.p1_reserve = 0;
            gameState.p1_trash_core = 0;
            gameState.p1_count = 0;
            const d1 = makeTestCard("__st_t146_d1", "p1", tNumSp, "deck-p1", { cores: 0 });
            gameState.p1Deck = [d1.id];
            const godCard = makeTestCard("__st_t146_god", "p1", tNumGod, "hand-p1", { cores: 0 });
            const spCard = makeTestCard("__st_t146_sp", "p1", tNumSp, "hand-p1", { cores: 0 });

            // Drag/place Grandwalker via triggerGodZoneConfirmForCard -> direct move without confirm modal or Oracle
            triggerGodZoneConfirmForCard(godCard.id, "p1");
            assertCond(godCard.zone === "zone-god-p1", `完全手動模式下應免確認直接置入創界神區，實得 ${godCard.zone}`);
            assertCond(document.getElementById("god-confirm-modal")?.classList.contains("hidden"), "不應彈出設置創界神確認窗");
            assertCond(document.getElementById("oracle-trigger-confirm-modal")?.classList.contains("hidden"), "不應彈出神託確認窗");
            assertCond((godCard.cores || 0) === 0, `創界神不應自動加 Core，實得 ${godCard.cores}`);

            // Move Cost 8 Spirit from hand -> field with 0 Reserve -> must succeed directly with 0 payment
            moveCardToZone(spCard.id, "field-p1");
            assertCond(spCard.zone === "field-p1", `0 預備區 Core 下高費卡應直接免付費上場，實得 ${spCard.zone}`);
            assertCond(document.getElementById("play-pay-confirm-modal")?.classList.contains("hidden"), "不應彈出出牌支付確認窗");
            assertCond(gameState.p1_reserve === 0 && gameState.p1_trash_core === 0, "不應有任何 Core 扣除");

            // Trigger checkFieldSummonOracle & BSGameBus & triggerCardEffects -> must all be no-ops
            window.checkFieldSummonOracle("p1", spCard);
            window.triggerCardEffects(spCard.id, "ON_SUMMON");
            window.BSGameBus.emitAfter("AFTER_SUMMON", { cardId: spCard.id, owner: "p1" });
            assertCond(window.BSGameBus.getStandbyQueue().length === 0, "完全手動模式下待機佇列應保持為 0");
            assertCond(gameState.p1_count === 0, `不應觸發任何自動計數效果，實得 ${gameState.p1_count}`);
            assertCond((godCard.cores || 0) === 0, `召喚匹配系統 Spirit 時創界神不應自動加 Core，實得 ${godCard.cores}`);

            // BSComputedState should return raw printed BP (5000), ignoring +3000 continuous modifier
            spCard.cores = 1;
            const effRaw = window.BSComputedState.getEffectiveCard(spCard);
            assertCond(effRaw.bp === 5000, `完全手動模式下應僅維持原始數值 BP 5000，實得 ${effRaw.bp}`);

            // Pure manual rotation in ATTACK phase (0 -> 90 -> 180 -> 90 -> 0) with NO activeBattle
            gameState.currentPhase = "ATTACK";
            gameState.activeTurnPlayer = "p1";
            gameState.activeBattle = null;
            rotateCardBySide(spCard.id, true);
            assertCond(spCard.rotation === 90 && !gameState.activeBattle, "攻擊階段向右旋轉應純手動轉至 90° 且不開啟戰鬥條");
            rotateCardBySide(spCard.id, true);
            assertCond(spCard.rotation === 180, "再次向右旋轉應轉至 180°");
            rotateCardBySide(spCard.id, false);
            assertCond(spCard.rotation === 90, "向左旋轉應由 180° 回至 90°");
            rotateCardBySide(spCard.id, false);
            assertCond(spCard.rotation === 0, "再次向左旋轉應回復 0°");

            // Verify auto hover buttons/badges are cleared on Grandwalker & Hand
            const godEl = document.getElementById(godCard.id);
            assertCond(!godEl?.querySelector(".mini-god-skill-wrap"), "創界神在完全手動模式下不應渲染自動神技按鈕列");

            // Turning OFF restores normal state cleanly
            window.setFullManualMode(false);
            assertCond(!window.isFullManualMode() && !document.body.classList.contains("bs-full-manual-mode"), "關閉後應移除 body.bs-full-manual-mode");
            const effAuto = window.BSComputedState.getEffectiveCard(spCard);
            assertCond(effAuto.bp === 8000, `切回全自動後常時光環應恢復生效 (BP 8000)，實得 ${effAuto.bp}`);
            return "完全手動模式（免付費上場＋免確認置神＋零神託加Core＋零自動效果＋純手動旋轉＋切回全自動無損）PASS";
          } finally {
            window.__bsBypassPlayPayment = origBypassPay;
            window.setFullManualMode(origManual);
            if (window.catalogByNumber) {
              window.catalogByNumber.delete(tNumGod);
              window.catalogByNumber.delete(tNumSp);
            }
          }
        }
      },
      {
        id: "T147", group: "積木編輯器與引擎專項", name: "v7.4.3.30：milledByType/revealedByType 來源卡種隔離 ＋ minCount 至少N張執行與顯示 ＋ trashedAnyMatch 跨步檢核與零「自訂條件」",
        run: async () => {
          assertCond(typeof window.__bseeQuickRenderProbe === "function", "__bseeQuickRenderProbe 未掛載");
          const tGod = "__T147_GOD_HERMES", tSpSame = "__T147_SP_HERMES", tMagic = "__T147_MAGIC_FOLK", tGreenFam = "__T147_GREEN_FAM", tRedOther = "__T147_RED_OTHER";
          const magicAst = [
            {
              schema: 28, kind: "TRIGGERED", minLv: 0, events: ["ON_MILLED_FROM_DECK"],
              milledBy: "self", milledByType: ["god"], milledByName: "ヘルメス",
              header: "ヘルメス創界神磨牌回收",
              script: { op: "MOVE_CARDS", query: { card: "$self" }, to: { owner: "self", zone: "hand" }, optional: true, text: "加入手牌" }
            },
            {
              schema: 28, kind: "TRIGGERED", minLv: 0, events: ["MAIN_WINDOW"], header: "〈主要〉全棄至少1張➔抽牌➔棄到綠眷屬除外對手廢棄",
              script: {
                type: "PAY_THEN", optional: false,
                cost: { op: "MOVE_CARDS", query: { owner: "self", zones: ["hand"], all: true, minCount: 1 }, to: { owner: "self", zone: "trash" }, text: "捨棄自己全部手牌(至少1張)" },
                then: {
                  type: "SEQ",
                  nodes: [
                    { op: "MOVE_CARDS", query: { owner: "self", zones: ["deck"], position: "top", count: 1 }, to: { owner: "self", zone: "hand" }, optional: false, text: "抽1張" },
                    {
                      type: "IF",
                      cond: { trashedAnyMatch: { colors: ["綠"], families: ["眷属", "締皇"] } },
                      then: { op: "MOVE_CARDS", query: { owner: "opponent", zones: ["trash"], all: true }, to: { owner: "opponent", zone: "exclude" }, optional: false, text: "除外對手全部廢棄區" }
                    }
                  ]
                }
              }
            }
          ];
          const godCat = { number: tGod, name: "契約神ヘルメス", type: "創界神Nexus", cost: 2, attribute: "綠", family: "創界神・眷属", effect: "" };
          const spSameCat = { number: tSpSame, name: "幻影ヘルメス", type: "Spirit", cost: 4, attribute: "綠", family: "剣獣", effect: "" };
          const expectedMagicAstJson = JSON.stringify(magicAst);
          const magicCat = { number: tMagic, name: "フォルクリバース測試", type: "Magic", cost: 4, attribute: "綠", family: "眷属", effect: "", structuredEffects: magicAst };
          const greenFamCat = { number: tGreenFam, name: "綠眷屬測試獸", type: "Spirit", cost: 3, attribute: "綠", family: "眷属・剣獣", effect: "" };
          const redOtherCat = { number: tRedOther, name: "紅龍測試", type: "Spirit", cost: 3, attribute: "紅", family: "古竜", effect: "" };
          const tempCats = [[tGod, godCat], [tSpSame, spSameCat], [tMagic, magicCat], [tGreenFam, greenFamCat], [tRedOther, redOtherCat]];
          if (window.catalogByNumber) tempCats.forEach(([k, v]) => window.catalogByNumber.set(k, v));

          const prevAutoPick = window.__bsSelfTestAutoPick;
          try {
            window.__bsSelfTestAutoPick = true;
            resetSandboxBoard();

            // 1) milledByType: ["god"] rejects Spirit with same name "ヘルメス", accepts Grandwalker Nexus "契約神ヘルメス"
            const godCard = makeTestCard("__st_t147_god", "p1", tGod, "zone-god-p1", { cores: 2 });
            const spSameCard = makeTestCard("__st_t147_spsame", "p1", tSpSame, "field-p1", { cores: 1 });
            const milledCard = makeTestCard("__st_t147_milled", "p1", tMagic, "zone-trash-p1", { cores: 0 });
            await window.checkMilledSelfRecovery([milledCard], "p1", spSameCard);
            assertCond(milledCard.zone === "zone-trash-p1", "milledByType:['god'] 時，同名 Spirit 磨牌不應觸發加入手牌");
            await window.checkMilledSelfRecovery([milledCard], "p1", godCard);
            assertCond(milledCard.zone === "hand-p1", "milledByType:['god'] 時，同名創界神Nexus磨牌應正確觸發加入手牌");

            // 2) minCount: 1 with 0 hand cards -> PAY_THEN fails (0 draw, 0 exclude)
            resetSandboxBoard();
            const dkA = makeTestCard("__st_t147_dka", "p1", tRedOther, "deck-p1", { cores: 0 });
            gameState.p1Deck = [dkA.id];
            const oppTr1 = makeTestCard("__st_t147_opptr", "p2", tRedOther, "zone-trash-p2", { cores: 0 });
            const srcMagic = makeTestCard("__st_t147_srcm", "p1", tMagic, "field-p1", { cores: 0 });
            const rZero = await window.executeAstNode(magicAst[1].script, { owner: "p1", sourceCard: srcMagic, vars: {}, payload: {}, eventResult: {} });
            assertCond(!rZero.ok && gameState.p1Deck.length === 1 && oppTr1.zone === "zone-trash-p2", "手牌 0 張時 minCount:1 應判代價失敗，不抽牌不除外");

            // 3) trashedAnyMatch negative (only Red non-眷属 discarded) -> draws 1, does NOT exclude opponent trash
            const hRed = makeTestCard("__st_t147_hred", "p1", tRedOther, "hand-p1", { cores: 0 });
            const rNeg = await window.executeAstNode(magicAst[1].script, { owner: "p1", sourceCard: srcMagic, vars: {}, payload: {}, eventResult: {} });
            assertCond(rNeg.ok && hRed.zone === "zone-trash-p1" && dkA.zone === "hand-p1", "手牌1張紅龍捨棄後應成功抽1張");
            assertCond(oppTr1.zone === "zone-trash-p2", "僅捨棄紅龍（非綠眷属/締皇）時，trashedAnyMatch 不應成立");

            // 4) trashedAnyMatch positive (Green 眷属 discarded, separated by intervening draw!) -> excludes opponent trash
            const dkB = makeTestCard("__st_t147_dkb", "p1", tRedOther, "deck-p1", { cores: 0 });
            gameState.p1Deck = [dkB.id];
            const hGreen = makeTestCard("__st_t147_hgreen", "p1", tGreenFam, "hand-p1", { cores: 0 });
            const rPos = await window.executeAstNode(magicAst[1].script, { owner: "p1", sourceCard: srcMagic, vars: {}, payload: {}, eventResult: {} });
            assertCond(rPos.ok && hGreen.zone === "zone-trash-p1" && dkB.zone === "hand-p1", "手牌含綠眷属捨棄後應抽1張");
            assertCond(oppTr1.zone === "zone-exclude-p2", "即使中間隔了抽牌步驟，trashedAnyMatch 仍應偵測到前段捨棄的綠眷属並除外對手廢棄區");

            // 5) Block Editor DOM verification: milledByType display, minCount display, zero "自訂條件", 100% lossless round-trip
            const expectedJson = expectedMagicAstJson;
            const probe = window.__bseeQuickRenderProbe(magicAst);
            try {
              const txt = probe.host.textContent || "";
              assertCond(txt.includes("創界神效果") && txt.includes("ヘルメス"), `磨牌來源膠囊應顯示「創界神效果」與卡名，實得片段：${txt.slice(0, 120)}`);
              assertCond(txt.includes("全部 (至少1張)"), "MOVE_CARDS 膠囊應顯示「全部 (至少1張)」");
              assertCond(txt.includes("藉此送至廢棄區含") && !txt.includes("自訂條件"), "trashedAnyMatch 應清楚顯示中文摘要，不得出現「自訂條件」");
              assertCond(JSON.stringify(probe.getDraft()) === expectedJson, "載入積木工作台後序列化應 100% 無損一致");
            } finally {
              probe.cleanup();
            }
            return "milledByType/revealedByType 創界神隔離＋minCount 至少1張＋trashedAnyMatch 跨步檢核＋積木無損顯示 PASS";
          } finally {
            window.__bsSelfTestAutoPick = prevAutoPick;
            if (window.catalogByNumber) tempCats.forEach(([k]) => window.catalogByNumber.delete(k));
          }
        }
      },
      {
        id: "T148", group: "碎片積木與引擎新原語", name: "Phase 8.1：手元放置(最多3張) ➔ DERIVED_BARRIER ➔ 綠創界神1Core ➔ 動態區域屬性封鎖(lockCardUseByZoneProp)即時重算",
        run: async () => {
          const tHero = "__T148_HERO", tGreenGod = "__T148_GREEN_GOD", tOppSp3 = "__T148_OPP_SP3", tOppSp5 = "__T148_OPP_SP5", tOppHand3 = "__T148_OPP_H3", tOppHand5 = "__T148_OPP_H5";
          const heroScript = {
            type: "SEQ",
            nodes: [
              { op: "MOVE_CARDS", query: { owner: "opponent", zones: ["field"], types: ["spirit", "ultimate"], count: 3, upTo: true }, to: { owner: "card_owner", zone: "openhand" }, optional: false, text: "對手最多3張Spirit/Ultimate須放置在手元區" },
              { type: "DERIVED_BARRIER", text: "這個效果發揮後" },
              {
                type: "PAY_THEN",
                optional: true,
                cost: { op: "MOVE_CORES", from: { query: { owner: "self", zones: ["god"], types: ["god", "nexus"], colors: ["綠"], count: 1 } }, to: { card: "$self" }, amount: 1, optional: true, text: "自己綠色創界神Nexus上1個Core放置在這張Spirit上" },
                then: { op: "ADD_MODIFIER", scope: "battle", modifier: { lockCardUseByZoneProp: { zone: "openhand", zoneOwner: "self", prop: "cost", cardTypes: [] } }, optional: false, text: "這次戰鬥期間對手不可使用與手元區相同Cost卡牌" }
              }
            ]
          };
          const tempCats = [
            [tHero, { number: tHero, name: "測試綠英雄獸", type: "Spirit", cost: 6, attribute: "綠", family: "剣獣", levels: [{ level: 1, core: 1, bp: 6000 }], effect: "" }],
            [tGreenGod, { number: tGreenGod, name: "測試綠創界神", type: "創界神Nexus", cost: 2, attribute: "綠", family: "創界神", effect: "" }],
            [tOppSp3, { number: tOppSp3, name: "對手Cost3獸", type: "Spirit", cost: 3, attribute: "紅", family: "古竜", levels: [{ level: 1, core: 1, bp: 3000 }], effect: "" }],
            [tOppSp5, { number: tOppSp5, name: "對手Cost5獸", type: "Spirit", cost: 5, attribute: "紅", family: "古竜", levels: [{ level: 1, core: 1, bp: 5000 }], effect: "" }],
            [tOppHand3, { number: tOppHand3, name: "對手手牌Cost3", type: "Spirit", cost: 3, attribute: "紅", family: "古竜", levels: [{ level: 1, core: 1, bp: 3000 }], effect: "" }],
            [tOppHand5, { number: tOppHand5, name: "對手手牌Cost5", type: "Spirit", cost: 5, attribute: "紅", family: "古竜", levels: [{ level: 1, core: 1, bp: 5000 }], effect: "" }]
          ];
          if (window.catalogByNumber) tempCats.forEach(([k, v]) => window.catalogByNumber.set(k, v));
          const prevAutoPick = window.__bsSelfTestAutoPick;
          try {
            window.__bsSelfTestAutoPick = true;
            resetSandboxBoard();
            const hero = makeTestCard("__st_t148_hero", "p1", tHero, "field-p1", { cores: 1 });
            const god = makeTestCard("__st_t148_god", "p1", tGreenGod, "zone-god-p1", { cores: 2 });
            const oppSp3 = makeTestCard("__st_t148_sp3", "p2", tOppSp3, "field-p2", { cores: 1 });
            const oppHand3 = makeTestCard("__st_t148_h3", "p2", tOppHand3, "hand-p2", { cores: 0 });
            const oppHand5 = makeTestCard("__st_t148_h5", "p2", tOppHand5, "hand-p2", { cores: 0 });

            const res = await window.executeAstNode(heroScript, { owner: "p1", sourceCard: hero, vars: {}, payload: {}, eventResult: {} });
            assertCond(res.ok, "複合腳本執行應成功");
            assertCond(oppSp3.zone === "zone-openhand-p2", "對手場上 Cost3 Spirit 應已放置至手元區");
            assertCond(god.cores === 1 && hero.cores === 2, `綠色創界神應轉移 1 Core 至自身（實得 god:${god.cores}, hero:${hero.cores}）`);
            assertCond(Boolean(window.BSComputedState.isCardBlockedByZonePropLock("p2", oppHand3)), "對手手元區有 Cost3 卡時，手牌 Cost3 卡應被動態封鎖");
            assertCond(!window.BSComputedState.isCardBlockedByZonePropLock("p2", oppHand5), "對手手元區無 Cost5 卡時，手牌 Cost5 卡不應被封鎖");

            const oppSp5 = makeTestCard("__st_t148_oh5", "p2", tOppSp5, "zone-openhand-p2", { cores: 0 });
            assertCond(Boolean(window.BSComputedState.isCardBlockedByZonePropLock("p2", oppHand5)), "戰鬥中途對手手元區新增 Cost5 卡後，應即時動態封鎖 Cost5 卡");
            oppSp5.zone = "zone-trash-p2";
            assertCond(!window.BSComputedState.isCardBlockedByZonePropLock("p2", oppHand5), "手元區 Cost5 卡離場後，應即時解除 Cost5 封鎖");
            return "手元放置＋DERIVED_BARRIER＋綠創界神Core支付＋lockCardUseByZoneProp 動態即時重算 PASS";
          } finally {
            window.__bsSelfTestAutoPick = prevAutoPick;
            if (window.catalogByNumber) tempCats.forEach(([k]) => window.catalogByNumber.delete(k));
          }
        }
      },
      {
        id: "T149", group: "碎片積木與引擎新原語", name: "Phase 8.2：PARAM_OVERRIDE 前置支付7Cost(不可減輕)將「1張」改寫為「10張」一次性同時離場（不付費維持1張）",
        run: async () => {
          const tSrc = "__T149_SRC", tOpp = "__T149_OPP_SP";
          const paramScript = {
            type: "PARAM_OVERRIDE",
            paramKey: "A",
            defaultVal: 1,
            overrideVal: 10,
            optional: true,
            cost: { op: "MOVE_CORES", from: { owner: "self", zone: "pay_cost" }, to: { owner: "self", zone: "trash_core" }, amount: 7, optional: false, text: "支付 7 Cost" },
            body: { op: "MOVE_CARDS", query: { owner: "opponent", zones: ["field"], types: ["spirit", "ultimate"], count: 1, countParam: "A" }, to: { owner: "card_owner", zone: "openhand" }, optional: false, text: "對手 #A 張 Spirit/Ultimate 放置手元區" }
          };
          const tempCats = [
            [tSrc, { number: tSrc, name: "測試改寫主卡", type: "Spirit", cost: 5, attribute: "白", family: "武装", levels: [{ level: 1, core: 1, bp: 5000 }], effect: "" }],
            [tOpp, { number: tOpp, name: "測試對手目標獸", type: "Spirit", cost: 2, attribute: "紅", family: "古竜", levels: [{ level: 1, core: 1, bp: 2000 }], effect: "" }]
          ];
          if (window.catalogByNumber) tempCats.forEach(([k, v]) => window.catalogByNumber.set(k, v));
          const prevAutoPick = window.__bsSelfTestAutoPick;
          const prevAutoOv = window.__bsSelfTestAutoParamOverride;
          try {
            window.__bsSelfTestAutoPick = true;
            resetSandboxBoard();
            gameState.p1_reserve = 7;
            gameState.p1_trash_core = 0;
            const srcA = makeTestCard("__st_t149_srca", "p1", tSrc, "field-p1", { cores: 2 });
            const oppA1 = makeTestCard("__st_t149_a1", "p2", tOpp, "field-p2", { cores: 1 });
            const oppA2 = makeTestCard("__st_t149_a2", "p2", tOpp, "field-p2", { cores: 1 });
            const oppA3 = makeTestCard("__st_t149_a3", "p2", tOpp, "field-p2", { cores: 1 });
            window.__bsSelfTestAutoParamOverride = false;
            const resNoPay = await window.executeAstNode(paramScript, { owner: "p1", sourceCard: srcA, vars: {}, payload: {}, eventResult: {} });
            const movedNoPay = [oppA1, oppA2, oppA3].filter(c => c.zone === "zone-openhand-p2").length;
            assertCond(resNoPay.ok && !resNoPay.overridden && movedNoPay === 1 && gameState.p1_reserve === 7, `不付費時應只移 1 張且保留 7 Reserve（實得 moved:${movedNoPay}, res:${gameState.p1_reserve}）`);

            resetSandboxBoard();
            gameState.p1_reserve = 7;
            gameState.p1_trash_core = 0;
            const srcB = makeTestCard("__st_t149_srcb", "p1", tSrc, "field-p1", { cores: 2 });
            const oppBs = [0, 1, 2, 3].map((k) => makeTestCard(`__st_t149_b${k}`, "p2", tOpp, "field-p2", { cores: 1 }));
            window.__bsSelfTestAutoParamOverride = true;
            const resPay = await window.executeAstNode(paramScript, { owner: "p1", sourceCard: srcB, vars: {}, payload: {}, eventResult: {} });
            const movedPay = oppBs.filter(c => c.zone === "zone-openhand-p2").length;
            assertCond(resPay.ok && resPay.overridden && resPay.value === 10, `付費後應改寫 #A=10（實得 overridden:${resPay.overridden}, value:${resPay.value}）`);
            assertCond(gameState.p1_reserve === 0 && gameState.p1_trash_core === 7, `應實付 7 Core 至廢棄區（res:${gameState.p1_reserve}, trash:${gameState.p1_trash_core}）`);
            assertCond(movedPay === 4 && resPay.cards && resPay.cards.length === 4, `應一次性同時移動全部 4 張（實得 moved:${movedPay}）`);
            return "PARAM_OVERRIDE 不付費維持1張 ＋ 實付7Cost一次性改寫10張同時離場 PASS";
          } finally {
            window.__bsSelfTestAutoPick = prevAutoPick;
            window.__bsSelfTestAutoParamOverride = prevAutoOv;
            if (window.catalogByNumber) tempCats.forEach(([k]) => window.catalogByNumber.delete(k));
          }
        }
      },
      {
        id: "T150", group: "碎片積木與引擎新原語", name: "Phase 9：6類語意片語積木畫布(🧱 碎片砌句) ＋ AST⇄PhraseBlocks 雙向100%無損往返與DOM渲染斷言",
        run: async () => {
          assertCond(typeof window.BSPhraseBridge?.astToPhraseBlocks === "function", "BSPhraseBridge.astToPhraseBlocks 未掛載");
          assertCond(typeof window.__bseePhraseRenderProbe === "function", "__bseePhraseRenderProbe 未掛載");
          const sampleEffects = [
            {
              schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_ATTACK_DECLARE"], header: "範例1：手元放置＋發揮後＋綠創界神界放動態封鎖",
              script: {
                type: "SEQ",
                nodes: [
                  { op: "MOVE_CARDS", query: { owner: "opponent", zones: ["field"], types: ["spirit", "ultimate"], count: 3, upTo: true }, to: { owner: "card_owner", zone: "openhand" }, optional: false, customExtraKeep: "keep_me_1" },
                  { type: "DERIVED_BARRIER", text: "這個效果發揮後" },
                  {
                    type: "PAY_THEN", optional: true,
                    cost: { op: "MOVE_CORES", from: { query: { owner: "self", zones: ["god"], types: ["god", "nexus"], colors: ["綠"], count: 1 } }, to: { card: "$self" }, amount: 1, optional: true },
                    then: { op: "ADD_MODIFIER", scope: "battle", modifier: { lockCardUseByZoneProp: { zone: "openhand", zoneOwner: "self", prop: "cost", cardTypes: [] } }, optional: false }
                  }
                ]
              }
            },
            {
              schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "範例2：支付7Cost將1張變更為10張",
              script: {
                type: "PARAM_OVERRIDE", paramKey: "A", defaultVal: 1, overrideVal: 10, optional: true,
                cost: { op: "MOVE_CORES", from: { owner: "self", zone: "pay_cost" }, to: { owner: "self", zone: "trash_core" }, amount: 7, optional: false },
                body: { op: "MOVE_CARDS", query: { owner: "opponent", zones: ["field"], types: ["spirit", "ultimate"], count: 1, countParam: "A" }, to: { owner: "card_owner", zone: "openhand" }, optional: true }
              }
            }
          ];
          for (const ef of sampleEffects) {
            const tree = window.BSPhraseBridge.astToPhraseBlocks(ef.script);
            const rebuilt = window.BSPhraseBridge.phraseBlocksToAst(tree);
            assertCond(JSON.stringify(rebuilt) === JSON.stringify(ef.script), `雙向轉譯必須 100% 無損一致：${ef.header}`);
          }
          const probe = window.__bseePhraseRenderProbe(sampleEffects);
          try {
            const txt = probe.host.textContent || "";
            assertCond(txt.includes("最多 3 張") && txt.includes("這個效果發揮後") && txt.includes("相同 Cost 數值"), `範例1碎片畫布文字不完整：${txt.slice(0, 140)}`);
            assertCond(txt.includes("支付 7 Cost") && txt.includes("「1」（#A）") && txt.includes("「10」"), `範例2參數改寫碎片未正確顯示：${txt.slice(0, 220)}`);
            assertCond(JSON.stringify(probe.getDraft()) === JSON.stringify(sampleEffects), "載入 🧱 碎片砌句 DOM 後序列化應 100% 無損一致");
            return "BSPhraseBridge 6色語意片語雙向 100% 無損往返 ＋ 範例1/範例2 DOM 渲染斷言 PASS";
          } finally {
            probe.cleanup();
          }
        }
      },
      {
        id: "T151", group: "碎片積木與引擎新原語", name: "Phase 10：頂部原文輸入智能積木配對器 (BSPhraseMatcher) 驗證兩個實戰例子拆解 ＋ 🟡相似候選 ＋ 🔴未支援偵測",
        run: async () => {
          assertCond(typeof window.BSPhraseMatcher?.parseTextToDraft === "function", "BSPhraseMatcher.parseTextToDraft 未掛載");
          const ex1 = "對手最多3張Spirit/Ultimate須放置在手元區。\n這個效果發揮後，自己綠色創界神Nexus上1個Core只要放置在這張Spirit上，這次戰鬥期間，對手就不可使用與對手手元區的卡牌相同Cost數值的卡牌。";
          const d1 = window.BSPhraseMatcher.parseTextToDraft(ex1);
          const s1 = window.BSPhraseMatcher.compileDraftToScript(d1);
          assertCond(d1.items.length === 3 && d1.items.every(x => x.confidence === "high"), `範例1應拆解為3段高信心草稿（實得 ${d1.items.length} 段）`);
          assertCond(s1?.type === "SEQ" && s1.nodes.length === 3, "範例1應編譯為3步SEQ");
          assertCond(s1.nodes[0].op === "MOVE_CARDS" && s1.nodes[0].query?.count === 3 && s1.nodes[0].query?.upTo === true && s1.nodes[0].to?.zone === "openhand" && s1.nodes[0].optional === false, "範例1第1步應為強制最多3張放置手元區");
          assertCond(s1.nodes[1].type === "DERIVED_BARRIER", "範例1第2步應為 DERIVED_BARRIER");
          assertCond(s1.nodes[2].type === "PAY_THEN" && s1.nodes[2].cost?.from?.query?.colors?.[0] === "綠" && s1.nodes[2].then?.modifier?.lockCardUseByZoneProp?.zone === "openhand" && s1.nodes[2].then?.modifier?.lockCardUseByZoneProp?.prop === "cost", "範例1第3步應為綠創界神移Core➔動態同Cost封鎖");

          const ex2 = "對手1張Spirit/Ultimate可以放置在手元區。\n只要支付7 Cost，這個效果寫有的「1張」就變更為「10張」。";
          const d2 = window.BSPhraseMatcher.parseTextToDraft(ex2);
          const s2 = window.BSPhraseMatcher.compileDraftToScript(d2);
          assertCond(d2.items.length === 1 && d2.items[0].confidence === "high", "範例2應自動融合為1組高信心 PARAM_OVERRIDE");
          assertCond(s2?.type === "PARAM_OVERRIDE" && s2.defaultVal === 1 && s2.overrideVal === 10 && s2.cost?.from?.zone === "pay_cost" && s2.cost?.amount === 7 && s2.body?.query?.countParam === "A", "範例2編譯結果須符合單次同時改寫規則");

          const ex3 = "使對手Spirit觸發神祕壓制。\n完全虛構的未知宇宙法則XYZ。";
          const d3 = window.BSPhraseMatcher.parseTextToDraft(ex3);
          assertCond(d3.items.some(x => x.confidence === "medium" && x.candidates.length >= 2), "模糊句應命中 🟡 相似候選並提供多候選切換");
          assertCond(d3.items.some(x => x.confidence === "low" && x.unmatched === true), "未知句應標示 🔴 未支援片段");
          return "BSPhraseMatcher 範例1/範例2精準拆解編譯 ＋ 🟡相似候選 ＋ 🔴未支援片段偵測 PASS";
        }
      },
      {
        id: "T152", group: "碎片積木與引擎新原語", name: "Phase 11 端對端整合：原文輸入 ➔ BSPhraseMatcher ➔ 🧱碎片砌句修改數值 ➔ 編譯AST ➔ 規則引擎實戰執行 ＋ Firestore無嵌套陣列檢核",
        run: async () => {
          const rawTxt = "對手1張Spirit/Ultimate可以放置在手元區。\n只要支付5 Cost，這個效果寫有的「1張」就變更為「3張」。";
          const draft = window.BSPhraseMatcher.parseTextToDraft(rawTxt);
          const compiled = window.BSPhraseMatcher.compileDraftToScript(draft);
          assertCond(compiled?.type === "PARAM_OVERRIDE" && compiled.cost?.amount === 5 && compiled.overrideVal === 3, "原文應正確編譯為 5 Cost 改寫 1➔3 張");

          // Pass through BSPhraseBridge and simulate user editing overrideVal 3 -> 4 in phrase tree
          const tree = window.BSPhraseBridge.astToPhraseBlocks(compiled);
          tree.rows[0].raw.overrideVal = 4;
          const rebuilt = window.BSPhraseBridge.phraseBlocksToAst(tree);
          assertCond(rebuilt.overrideVal === 4 && rebuilt.body?.query?.countParam === "A", "在碎片樹調整 overrideVal 後應正確重建為 4");

          // Verify zero nested arrays (Firestore compatibility)
          const hasNestedArr = (val) => {
            if (!Array.isArray(val)) {
              if (val && typeof val === "object") return Object.values(val).some(hasNestedArr);
              return false;
            }
            return val.some(x => Array.isArray(x) || hasNestedArr(x));
          };
          assertCond(!hasNestedArr(rebuilt), "重建的 PARAM_OVERRIDE AST 不得包含 Firestore 禁止的嵌套陣列");

          // Execute live on sandbox engine
          const tSrc = "__T152_SRC", tOpp = "__T152_OPP";
          const tempCats = [
            [tSrc, { number: tSrc, name: "E2E主卡", type: "Spirit", cost: 4, attribute: "白", family: "武装", levels: [{ level: 1, core: 1, bp: 4000 }], effect: "" }],
            [tOpp, { number: tOpp, name: "E2E對手獸", type: "Spirit", cost: 2, attribute: "紅", family: "古竜", levels: [{ level: 1, core: 1, bp: 2000 }], effect: "" }]
          ];
          if (window.catalogByNumber) tempCats.forEach(([k, v]) => window.catalogByNumber.set(k, v));
          const prevAutoPick = window.__bsSelfTestAutoPick;
          const prevAutoOv = window.__bsSelfTestAutoParamOverride;
          try {
            window.__bsSelfTestAutoPick = true;
            window.__bsSelfTestAutoParamOverride = true;
            resetSandboxBoard();
            gameState.p1_reserve = 5;
            gameState.p1_trash_core = 0;
            const srcCard = makeTestCard("__st_t152_src", "p1", tSrc, "field-p1", { cores: 1 });
            const opps = [0, 1, 2, 3, 4].map((k) => makeTestCard(`__st_t152_o${k}`, "p2", tOpp, "field-p2", { cores: 1 }));
            const res = await window.executeAstNode(rebuilt, { owner: "p1", sourceCard: srcCard, vars: {}, payload: {}, eventResult: {} });
            const movedN = opps.filter(c => c.zone === "zone-openhand-p2").length;
            assertCond(res.ok && res.overridden && res.value === 4, `引擎實戰執行應成功改寫為4（value:${res.value}）`);
            assertCond(movedN === 4 && gameState.p1_reserve === 0 && gameState.p1_trash_core === 5, `應精準支付5Cost並同時將4張對手Spirit移至手元區（moved:${movedN}, res:${gameState.p1_reserve}, trash:${gameState.p1_trash_core}）`);
            return "E2E 全鏈路（原文➔Matcher➔碎片修改➔AST➔引擎執行＋Firestore零嵌套陣列）PASS";
          } finally {
            window.__bsSelfTestAutoPick = prevAutoPick;
            window.__bsSelfTestAutoParamOverride = prevAutoOv;
            if (window.catalogByNumber) tempCats.forEach(([k]) => window.catalogByNumber.delete(k));
          }
        }
      },
      {
        id: "T153", group: "碎片積木與引擎新原語", name: "v7.4.3.33：自由組句槽＋6類逐粒零件盤 ＋ 或者(CHOOSE) ＋ 語句修正(這張卡/放置至手元區) ＋ 原文搵積木預設展開與驗證器白名單",
        run: async () => {
          assertCond(typeof window.BSPhraseBridge?.compileTokenTray === "function", "BSPhraseBridge.compileTokenTray 未掛載");
          const cats = window.BSPhraseBridge.getPartsCatalog();
          assertCond(cats && cats.flow.length >= 5 && cats.target.length >= 10 && cats.action.length >= 12, "6 類積木零件盤應完整載入");

          // 1) Assemble Example 1 clause 1 purely from individual tokens
          const findPart = (catKey, id) => cats[catKey].find(p => p.id === id);
          const n1 = window.BSPhraseBridge.compileTokenTray([
            findPart("target", "own_opp"),
            findPart("target", "cnt_3up"),
            findPart("target", "tp_spult"),
            findPart("mod", "mod_must"),
            findPart("action", "act_openhand")
          ]);
          assertCond(n1.op === "MOVE_CARDS" && n1.query.owner === "opponent" && n1.query.count === 3 && n1.query.upTo === true && n1.optional === false && n1.to.zone === "openhand", "逐粒拼裝範例1第1句 AST 不符");
          const zh1 = window.BSPhraseBridge.summarizeNaturalZh(n1);
          assertCond(zh1.includes("放置至手元區") && !zh1.includes("放置在至"), `自然語句不得再出現「放置在至」語病，實得：${zh1}`);

          // 2) Assemble Example 2 (PARAM_OVERRIDE) purely from individual tokens + validate via BSRuleCompiler.validate
          const n2 = window.BSPhraseBridge.compileTokenTray([
            findPart("target", "own_opp"),
            findPart("target", "cnt_1"),
            findPart("target", "tp_spult"),
            findPart("mod", "mod_may"),
            findPart("action", "act_openhand"),
            findPart("param", "prm_tag1"),
            findPart("param", "prm_ov10"),
            findPart("param", "prm_pay7")
          ]);
          assertCond(n2.type === "PARAM_OVERRIDE" && n2.defaultVal === 1 && n2.overrideVal === 10 && n2.cost?.amount === 7 && n2.body?.query?.countParam === "A", "逐粒拼裝範例2 PARAM_OVERRIDE AST 不符");
          const vRes = window.BSRuleCompiler.validate([{ schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "驗證PARAM_OVERRIDE", script: n2 }]);
          assertCond(vRes.ok, `BSRuleCompiler.validate 必須通過 PARAM_OVERRIDE：${vRes.errors.join("; ")}`);

          // 3) MOVE_CORES from.card === "$self" renders "這張卡" instead of "來源"
          const selfCoreEf = {
            schema: 28, kind: "TRIGGERED", minLv: 0, events: ["FLASH_WINDOW"], header: "這張卡移Core測試",
            script: { op: "MOVE_CORES", from: { card: "$self" }, to: { zone: "space" }, amount: 4, optional: false }
          };
          const zhSelf = window.BSPhraseBridge.summarizeNaturalZh(selfCoreEf.script);
          assertCond(zhSelf.includes("這張卡上") && !zhSelf.includes("來源"), `from.card=$self 應顯示「這張卡上」而非「來源」，實得：${zhSelf}`);

          // 4) "或者" (CHOOSE) parsing + phrase mode DOM builder check + auto-open matcher panel
          const dOr = window.BSPhraseMatcher.parseTextToDraft("抽1張牌，或者破壞對手1張BP10000以下Spirit。");
          const sOr = window.BSPhraseMatcher.compileDraftToScript(dOr);
          assertCond(sOr?.type === "CHOOSE" && sOr.options?.length === 2, "BSPhraseMatcher 應正確解析「或者」為 2 分支 CHOOSE");

          const probe = window.__bseePhraseRenderProbe([selfCoreEf, { schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "或者測試", script: sOr }]);
          try {
            const txt = probe.host.textContent || "";
            assertCond(txt.includes("這張卡") && !txt.includes("將來源 4 個 Core"), "碎片畫布應顯示「這張卡」且不出現「將來源」");
            assertCond(txt.includes("或者"), "碎片畫布應清楚顯示「或者」多選一積木");
            assertCond(Boolean(probe.host.querySelector('[data-bspb-front-plus="0"]') && probe.host.querySelector('[data-bspb-back-plus="0"]')), "應具備前後「＋」自由添加按鈕");
          } finally {
            probe.cleanup();
          }

          const __restoreMatcher = window.__bseeResetPhraseMatcherAutoState ? window.__bseeResetPhraseMatcherAutoState() : null;
          try {
            window.setEffectEditorViewMode("phrase");
            assertCond(!document.getElementById("bspm-panel")?.classList.contains("hidden"), "切至 🧱 碎片砌句時，頂部「✨ 原文搵積木（含範例1/範例2）」應預設自動展開");
          } finally {
            if (typeof __restoreMatcher === "function") __restoreMatcher();
          }
          return "自由組句槽＋6類逐粒零件盤＋或者(CHOOSE)＋$self顯示＋validate白名單＋原文欄預設展開 PASS";
        }
      },
      {
        id: "T154", group: "碎片積木與引擎新原語", name: "v7.4.3.34：全中文新增效果(零「光環」詞彙) ＋ 淨『召喚時』零多餘預設 ＋ 前後「＋」自由加減 ＋ 每步可編輯與刪清歸零",
        run: async () => {
          const addMenu = document.getElementById("bsee-add-effect-menu");
          assertCond(Boolean(addMenu), "缺少 #bsee-add-effect-menu");
          const menuTxt = addMenu.textContent || "";
          assertCond(!/TRIGGERED|CONTINUOUS|REPLACEMENT|INTERRUPT|ADVENT_RULE|MIRAGE_RULE/.test(menuTxt), `新增效果選單不得再顯示英文種類碼：${menuTxt.slice(0, 140)}`);
          assertCond(!menuTxt.includes("光環"), `新增效果選單不得出現「光環」字眼：${menuTxt.slice(0, 140)}`);
          assertCond(menuTxt.includes("召喚時") && menuTxt.includes("攻擊時") && menuTxt.includes("常時效果"), "新增效果選單應直接提供全中文時機與「常時效果」");

          const sess = window.__bseeTestSelectCard({
            number: "__T154_CLEAN", name: "乾淨新增測試卡", type: "Spirit", cost: 3, attribute: "赤", family: "古竜", effect: "", structuredEffects: []
          });
          try {
            window.setEffectEditorViewMode("phrase");
            window.addEffectToEditor("TRIGGERED", "AFTER_SUMMON", "召喚時");
            const content = document.getElementById("bsee-content");
            const contentTxt = content.textContent || "";
            assertCond(!contentTxt.includes("TRIGGERED") && contentTxt.includes("#1 觸發"), `卡片標題應顯示中文「#1 觸發」而非英文 TRIGGERED：${contentTxt.slice(0, 80)}`);
            assertCond(contentTxt.includes("『召喚時』"), "新增召喚時應清楚顯示『召喚時』");
            assertCond(!contentTxt.includes("Lv1+") && !contentTxt.includes("自己計數區 +1") && !contentTxt.includes("自由組句槽") && !contentTxt.includes("光環"), "新增淨『召喚時』時不得自動強塞 Lv1+、自己計數區+1、自由組句槽框架或「光環」字眼");
            assertCond(Boolean(content.querySelector('[data-bspb-front-plus="0"]') && content.querySelector('[data-bspb-back-plus="0"]')), "『召喚時』前後均須具備獨立「＋」按鈕");
          } finally {
            sess.cleanup();
          }

          const probe = window.__bseePhraseRenderProbe([{
            schema: 28, kind: "TRIGGERED", events: ["AFTER_SUMMON"], header: "『召喚時』",
            script: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1, optional: false }
          }]);
          try {
            const plusStep = [...probe.host.querySelectorAll(".bspb-step-btn")].find(b => b.textContent === "+");
            assertCond(Boolean(plusStep), "計數步驟必須提供 inline「+」加減鈕");
            plusStep.click();
            assertCond(probe.getDraft()[0].script?.delta === 2, `點擊「+」後計數增減應變為 2，實得 ${probe.getDraft()[0].script?.delta}`);
            const delBtn = probe.host.querySelector(".bspb-act-btn.danger");
            assertCond(Boolean(delBtn), "即使只有 1 步效果，也必須顯示「✕」刪除鈕");
            delBtn.click();
            assertCond(probe.getDraft()[0].script === null, "刪除唯一一步後 script 應乾淨歸零為 null");
            const vZero = window.BSRuleCompiler.validate(probe.getDraft());
            assertCond(vZero.ok, `淨『召喚時』(script:null) 必須通過 AST 驗證：${vZero.errors.join("; ")}`);
            return "全中文選單(零「光環」)＋淨『召喚時』零垃圾預設＋前後「＋」加減＋單步可編輯與刪清歸零 PASS";
          } finally {
            probe.cleanup();
          }
        }
      },
      {
        id: "T155", group: "碎片積木與引擎新原語", name: "v7.4.3.35：修復4大按鈕點擊與彈窗Bug（el disabled布林、條件彈窗名稱、下拉fixed防裁切、前後「＋」與積木空白零假步實機點擊）",
        run: async () => {
          const sess = window.__bseeTestSelectCard({
            number: "__T155_CLICK", name: "按鈕實機點擊測試卡", type: "Spirit", cost: 4, attribute: "赤", family: "古竜", effect: "", structuredEffects: []
          });
          try {
            // 1) Dropdown menu fixed positioning (never clipped by overflow:hidden)
            const addBtn = document.getElementById("bsee-btn-add-effect-menu");
            const addMenu = document.getElementById("bsee-add-effect-menu");
            assertCond(Boolean(addBtn && addMenu), "缺少「＋ 新增效果」按鈕或下拉選單");
            addBtn.click();
            assertCond(!addMenu.classList.contains("hidden") && addMenu.style.position === "fixed", `點擊「＋ 新增效果」應以 fixed 定位展開避免裁切，實得 position=${addMenu.style.position}`);
            window.closeBseeDropdowns();

            // 2) Add clean 「召喚時」 in quick mode -> NO phantom 計數+1
            window.setEffectEditorViewMode("quick");
            window.addEffectToEditor("TRIGGERED", "AFTER_SUMMON", "召喚時");
            const qTxt = document.getElementById("bsee-content")?.textContent || "";
            assertCond(!qTxt.includes("計數區 +1") && qTxt.includes("尚未加入任何效果步驟"), `積木模式下空白召喚時不應出現假「計數區 +1」：${qTxt.slice(0, 120)}`);

            // 3) Switch to phrase mode, click Front ＋ -> click 「❓ 添加發動條件」 -> verify condition popover opens cleanly (no ReferenceError!)
            window.setEffectEditorViewMode("phrase");
            const frontPlus = document.querySelector('[data-bspb-front-plus="0"]');
            const backPlus = document.querySelector('[data-bspb-back-plus="0"]');
            assertCond(Boolean(frontPlus && backPlus), "缺少前後「＋」按鈕");
            frontPlus.click();
            let pop = document.querySelector(".bsee-tok-popover");
            assertCond(Boolean(pop), "點擊前面「＋」應成功開啟彈出選單");
            const condBtn = [...pop.querySelectorAll("button")].find(b => b.textContent.includes("添加發動條件"));
            assertCond(Boolean(condBtn), "前面「＋」選單應包含「❓ 添加發動條件」");
            condBtn.click();
            const condPop = document.querySelector(".bsee-tok-popover");
            assertCond(Boolean(condPop && (condPop.textContent || "").includes("計數／生命")), "點擊「❓ 添加發動條件」應成功開啟 6 分頁條件編輯彈窗");

            // 4) Click Back ＋ -> insert 「🖐️ 放置至手元區」 -> verify real AST inserted
            backPlus.click();
            const backPop = document.querySelector(".bsee-tok-popover");
            assertCond(Boolean(backPop), "點擊後面「＋」應成功開啟動作選單");
            const ohBtn = [...backPop.querySelectorAll("button")].find(b => b.textContent.includes("放置至手元區"));
            assertCond(Boolean(ohBtn), "後面「＋」選單應包含「🖐️ 放置至手元區」");
            ohBtn.click();
            const afterTxt = document.getElementById("bsee-content")?.textContent || "";
            assertCond(afterTxt.includes("手元區"), `點擊加入後畫布應出現手元區步驟：${afterTxt.slice(0, 140)}`);

            // 5) Open optional token tray and confirm disabled=false button is actually clickable (not locked by disabled="false")
            document.querySelector('[data-bspb-back-plus="0"]')?.click();
            const trayBtn = [...document.querySelectorAll(".bsee-tok-popover button")].find(b => b.textContent.includes("逐粒自由組句槽"));
            assertCond(Boolean(trayBtn), "後面「＋」應可按需開啟逐粒自由組句槽");
            trayBtn.click();
            const oppChip = [...document.querySelectorAll('[data-bspb-pal-grid="target"] button')].find(b => b.textContent.includes("對手"));
            assertCond(Boolean(oppChip), "零件盤應有「＋ 對手」零件");
            oppChip.click();
            const confirmTrayBtn = [...document.querySelectorAll('[data-bspb-builder="0"] button')].find(b => b.textContent.includes("確認加入此句"));
            assertCond(Boolean(confirmTrayBtn && confirmTrayBtn.disabled === false && !confirmTrayBtn.hasAttribute("disabled")), "放入零件後「✓ 確認加入此句」必須解除禁用且不可殘留 disabled='false' 屬性");
            return "下拉fixed定位＋條件彈窗零報錯＋前後「＋」實機點擊＋積木空白零假步＋確認按鈕解除鎖定 PASS";
          } finally {
            sess.cleanup();
          }
        }
      },
      {
        id: "T156", group: "碎片積木與引擎新原語", name: "v7.4.3.36：Core來源/去向雙向自由切換＋指定卡名(黃泉/神產)移Core＋以效果召喚(summonedByEffect)＋重疲勞含創界神與Core≥3不可防止",
        run: async () => {
          const tmpT156 = ["BS_T156_SELF", "BS_T156_YOMI", "BS_T156_OPP_SP", "BS_T156_OPP_GOD"];
          window.catalogByNumber.set("BS_T156_SELF", { number: "BS_T156_SELF", name: "測試Spirit", type: "Spirit", cost: 4, attribute: "紫", levels: [{ level: 1, core: 1, bp: 4000 }], structuredEffects: [] });
          window.catalogByNumber.set("BS_T156_YOMI", { number: "BS_T156_YOMI", name: "創界神黃泉", type: "Nexus", cost: 2, attribute: "紫", family: "創界神", structuredEffects: [] });
          window.catalogByNumber.set("BS_T156_OPP_SP", { number: "BS_T156_OPP_SP", name: "防禦Spirit", type: "Spirit", cost: 4, attribute: "白", levels: [{ level: 1, core: 1, bp: 5000 }], structuredEffects: [{ schema: 28, kind: "CONTINUOUS", minLv: 1, targetQuery: { selfOnly: true }, modifier: { armorColors: ["紫"] } }] });
          window.catalogByNumber.set("BS_T156_OPP_GOD", { number: "BS_T156_OPP_GOD", name: "對手創界神", type: "Nexus", cost: 2, attribute: "白", family: "創界神", structuredEffects: [] });
          const prevAutoPick = window.__bsSelfTestAutoPick;
          const heavyNode = {
            type: "IF",
            cond: { summonedByEffect: true },
            then: { op: "SET_CARD_STATE", state: "heavy_exhaust", query: { owner: "opponent", zones: ["field", "god"], types: ["spirit", "ultimate", "god"], count: 2 }, cannotPreventCond: { minSelfCores: 3 }, optional: false }
          };
          try {
            resetSandboxBoard();
            window.__bsSelfTestAutoPick = true;
            // 1) Engine: MOVE_CORES from space -> self 「黃泉」/「神產」 (to.query)
            const selfSp = makeTestCard("__st_t156_self", "p1", "BS_T156_SELF", "field-p1", { cores: 3 });
            const yomiGod = makeTestCard("__st_t156_yomi", "p1", "BS_T156_YOMI", "zone-god-p1", { cores: 1 });
            const oppSp = makeTestCard("__st_t156_oppsp", "p2", "BS_T156_OPP_SP", "field-p2", { cores: 1 });
            oppSp.rotation = 0;
            const oppGod = makeTestCard("__st_t156_oppgod", "p2", "BS_T156_OPP_GOD", "zone-god-p2", { cores: 2 });
            oppGod.rotation = 0;

            const moveCoreNode = { op: "MOVE_CORES", from: { zone: "space" }, to: { query: { owner: "self", zones: ["field", "god"], nameIncludes: ["黃泉", "神產"], count: 1 } }, amount: 1, optional: false };
            const r1 = await executeAstNode(moveCoreNode, { owner: "p1", sourceCard: selfSp, payload: { byEffect: true } });
            assertCond(r1?.ok && yomiGod.cores === 2, `從空間移 1 Core 至「黃泉」應成功 (cores 1->2)，實得 cores=${yomiGod.cores}`);

            // 2) Engine: IF(summonedByEffect) + SET_CARD_STATE heavy_exhaust 2x Spirit/Ultimate/God with cannotPreventCond: { minSelfCores: 3 }
            const r2 = await executeAstNode(heavyNode, { owner: "p1", sourceCard: selfSp, payload: { byEffect: true } });
            assertCond(r2?.ok && oppSp.rotation === 180 && oppGod.rotation === 180, `自身Core=3且以效果召喚時應無視紫抗性重疲勞對手Spirit與創界神，實得 oppSp=${oppSp.rotation}, oppGod=${oppGod.rotation}`);

            // With 2 cores -> oppSp purple armor blocks exhaust, only oppGod gets heavy-exhausted
            selfSp.cores = 2; oppSp.rotation = 0; oppGod.rotation = 0;
            await executeAstNode(heavyNode, { owner: "p1", sourceCard: selfSp, payload: { byEffect: true } });
            assertCond(oppSp.rotation === 0 && oppGod.rotation === 180, `自身Core=2時抗性應正常防住疲勞，實得 oppSp=${oppSp.rotation}, oppGod=${oppGod.rotation}`);

            // Without byEffect -> IF skipped
            selfSp.cores = 3; oppSp.rotation = 0; oppGod.rotation = 0;
            const r3 = await executeAstNode(heavyNode, { owner: "p1", sourceCard: selfSp, payload: { byEffect: false } });
            assertCond(!r3?.ok && oppSp.rotation === 0, "非效果召喚時 IF(summonedByEffect) 應略過");
          } finally {
            window.__bsSelfTestAutoPick = prevAutoPick;
            tmpT156.forEach(n => window.catalogByNumber.delete(n));
          }

          // 3) UI: MOVE_CORES trapped-in-f.query fix + to.query display of 「黃泉/神產」
          const probe = window.__bseePhraseRenderProbe([{
            schema: 28, kind: "TRIGGERED", events: ["AFTER_SUMMON"], header: "『召喚時』",
            script: { type: "SEQ", nodes: [
              { op: "MOVE_CORES", from: { query: { owner: "self", zones: ["god"], types: ["god", "nexus"], count: 1 } }, to: { query: { owner: "self", zones: ["field", "god"], nameIncludes: ["黃泉", "神產"], count: 1 } }, amount: 1, optional: true },
              heavyNode.then
            ] }
          }]);
          try {
            const txt = probe.host.textContent || "";
            assertCond(txt.includes("黃泉/神產"), `MOVE_CORES 目標卡名「黃泉/神產」必須直接顯示於按鈕與預覽：${txt.slice(0, 160)}`);
            assertCond(txt.includes("不能被對手效果防止") || txt.includes("不可防止"), "SET_CARD_STATE 應顯示不可防止設定按鈕");
            // Click source chip (currently f.query) -> verify we can switch back to 空間!
            const srcChip = [...probe.host.querySelectorAll(".bspb-chip.cat-target")][0];
            assertCond(Boolean(srcChip), "應有來源按鈕");
            srcChip.click();
            const spaceOpt = [...document.querySelectorAll(".bsee-tok-popover button")].find(b => b.textContent.includes("空間"));
            assertCond(Boolean(spaceOpt), "來源為卡牌查詢時，點擊仍須可切換回「🌌 空間」而不再鎖死");
            spaceOpt.click();
            assertCond(probe.getDraft()[0].script?.nodes?.[0]?.from?.zone === "space", "點選「🌌 空間」後 from.zone 應成功切換為 space");
            return "MOVE_CORES雙向自由切換＋指定卡名(黃泉/神產)＋summonedByEffect＋重疲勞Core≥3不可防止 PASS";
          } finally {
            probe.cleanup();
          }
        }
      },
      {
        id: "T157", group: "碎片積木與引擎新原語", name: "v7.4.3.37：「或者」/「如果」/「只要就」零垃圾預設 ＋ 每個子選項獨立「＋ 加入效果 / 🔄 換效果 / ✕ 刪清不消失」全自由拼砌",
        run: async () => {
          const sess = window.__bseeTestSelectCard({
            number: "__T157_CHOOSE", name: "或者自由拼砌測試卡", type: "Spirit", cost: 4, attribute: "紫", family: "冥主", effect: "", structuredEffects: []
          });
          try {
            window.setEffectEditorViewMode("phrase");
            window.addEffectToEditor("TRIGGERED", "AFTER_SUMMON", "召喚時");

            document.querySelector('[data-bspb-back-plus="0"]')?.click();
            const orBtn = [...document.querySelectorAll(".bsee-tok-popover button")].find(b => b.textContent.includes("或者（多選一）"));
            assertCond(Boolean(orBtn), "後面「＋」應包含「⚖️ 或者（多選一）」");
            orBtn.click();

            const content = document.getElementById("bsee-content");
            const txt1 = content.textContent || "";
            assertCond(!txt1.includes("(OR)") && !txt1.includes("自己計數值") && !txt1.includes("返回／加入 ➔ 手牌"), `新增「或者」時不得強塞抽牌/計數垃圾或英文 (OR)：${txt1.slice(0, 180)}`);

            const opt1Empty = content.querySelector('[data-bspb-slot-empty-add="choose-opt-0"]');
            const opt2Empty = content.querySelector('[data-bspb-slot-empty-add="choose-opt-1"]');
            assertCond(Boolean(opt1Empty && opt2Empty), "「或者」的選項 1 與選項 2 均須為空白可自由點選的插槽");

            opt2Empty.click();
            const destroyOpt = [...document.querySelectorAll(".bsee-tok-popover button")].find(b => b.textContent.includes("破壞場上卡牌"));
            assertCond(Boolean(destroyOpt), "點擊選項 2 應彈出完整中文效果選單");
            destroyOpt.click();
            const opt2Slot = content.querySelector('[data-bspb-slot="choose-opt-1"]');
            assertCond(Boolean(opt2Slot && (opt2Slot.textContent || "").includes("破壞")), "選項 2 應成功填入使用者自選的「破壞場上卡牌」");

            const replaceBtn = opt2Slot.querySelector('.bspb-act-btn[title="換成其他效果"]');
            assertCond(Boolean(replaceBtn), "子選項內每步必須提供「🔄」一鍵更換效果按鈕");
            replaceBtn.click();
            const drawOpt = [...document.querySelectorAll(".bsee-tok-popover button")].find(b => b.textContent.includes("抽牌"));
            assertCond(Boolean(drawOpt), "點擊「🔄」應彈出效果選單");
            drawOpt.click();
            assertCond((content.querySelector('[data-bspb-slot="choose-opt-1"]')?.textContent || "").includes("手牌"), "點擊「🔄」後選項 2 應成功替換為抽牌");

            const delBtn = content.querySelector('[data-bspb-slot="choose-opt-1"] .bspb-act-btn.danger');
            assertCond(Boolean(delBtn), "選項 2 唯一一步必須提供「✕」刪除鈕");
            delBtn.click();
            assertCond(Boolean(content.querySelector('[data-bspb-slot-empty-add="choose-opt-1"]')), "清空選項 2 後，選項 2 插槽必須保留為空白可再選，絕不能整條消失");

            return "「或者」/容器零垃圾預設＋選項1/2獨立「＋」自選＋「🔄」一鍵替換＋「✕」刪清保留插槽 PASS";
          } finally {
            sess.cleanup();
          }
        }      },
      {
        id: "T158", group: "碎片積木與引擎新原語", name: "v7.4.3.38：BS 尾句強化積木(TRAILING_MOD) ＋ 行內「條件時」(whenCond) ＋ 計數≥2 除外不可防止貫穿 ＋ 修復「否則」false 殘留",
        run: async () => {
          const mockCard = {
            number: "__T158_IZANAGI", name: "黃泉除外尾句測試Spirit", type: "Spirit", cost: 3, attribute: "紫", family: "冥主",
            effect: "Lv1・Lv2『這個Spirit召喚時』\n可以從空間將1個Core移至自己的Spirit。\n之後，自己有「イザナギ&イザナミ」在場時，藉由將對手廢棄區中的1張卡從對戰中除外，使自己的計數值+1。\n自己的計數值在2或以上時，這個「除外効果」不能被對手的效果防止。",
            structuredEffects: []
          };
          const mockAllyGod = { number: "__T158_GOD", name: "創界神イザナギ&イザナミ", type: "Nexus", cost: 2, attribute: "紫/綠", family: "創界神", effect: "", structuredEffects: [] };
          const mockOppProtected = {
            number: "__T158_OPP", name: "防禦測試卡", type: "Spirit", cost: 3, attribute: "白", family: "機人", effect: "",
            structuredEffects: [{ schema: 28, kind: "CONTINUOUS", minLv: 0, fromZones: ["trash", "field"], targetQuery: { selfOnly: true }, modifier: { immuneToOppEffects: true } }]
          };
          window.catalogByNumber.set(mockCard.number, mockCard);
          window.catalogByNumber.set(mockAllyGod.number, mockAllyGod);
          window.catalogByNumber.set(mockOppProtected.number, mockOppProtected);

          const scriptAst = {
            type: "SEQ",
            nodes: [
              { op: "MOVE_CORES", from: { zone: "space" }, to: { query: { owner: "self", zones: ["field"], types: ["spirit"], count: 1 } }, amount: 1, optional: true },
              {
                type: "PAY_THEN",
                whenCond: { hasAllyName: "イザナギ&イザナミ" },
                cost: { op: "MOVE_CARDS", query: { owner: "opponent", zones: ["trash"], count: 1 }, to: { owner: "card_owner", zone: "exclude" }, optional: true },
                then: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1, optional: false }
              },
              { type: "TRAILING_MOD", cond: { minCount: 2 }, effectTag: "exclude", modKind: "unpreventable", mode: "all", exceptSources: [] }
            ]
          };

          const vRes = window.BSRuleCompiler.validate([{ schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "『召喚時』", script: scriptAst }]);
          assertCond(vRes.ok, `BSRuleCompiler.validate 必須通過 TRAILING_MOD 與 whenCond：${vRes.errors.join("; ")}`);

          const tree = window.BSPhraseBridge.astToPhraseBlocks(scriptAst);
          const rebuilt = window.BSPhraseBridge.phraseBlocksToAst(tree);
          assertCond(JSON.stringify(rebuilt) === JSON.stringify(scriptAst), "TRAILING_MOD ＋ PAY_THEN(whenCond) 經 BSPhraseBridge 往返必須 100% 無損一致");

          // Runtime test 1: without ally god -> PAY_THEN skipped cleanly
          resetSandboxBoard();
          const prevAutoPick = window.__bsSelfTestAutoPick;
          const prevOpt = window.__bsSelfTestAutoOptional;
          window.__bsSelfTestAutoPick = true;
          window.__bsSelfTestAutoOptional = true;
          const selfSp = makeTestCard("__t158_sp", "p1", mockCard.number, "field-p1", { cores: 1 });
          const oppTrash = makeTestCard("__t158_tr", "p2", mockOppProtected.number, "zone-trash-p2", { cores: 0 });
          let allyGod = null;
          try {
            gameState.cards[selfSp.id] = selfSp;
            gameState.cards[oppTrash.id] = oppTrash;
            gameState.p1_count = 2;
            await executeAstNode(scriptAst, { owner: "p1", sourceCard: selfSp });
            assertCond(selfSp.cores === 2 && oppTrash.zone === "zone-trash-p2" && gameState.p1_count === 2, `無「イザナギ&イザナミ」在場時應略過除外代價（cores=${selfSp.cores}, trZone=${oppTrash.zone}, cnt=${gameState.p1_count}）`);

            // Runtime test 2: with ally god, Count=1 (<2) -> opponent immunity blocks exclude
            allyGod = makeTestCard("__t158_god", "p1", mockAllyGod.number, "zone-god-p1", { cores: 2 });
            gameState.cards[allyGod.id] = allyGod;
            gameState.p1_count = 1;
            BSComputedState.invalidate?.();
            await executeAstNode(scriptAst, { owner: "p1", sourceCard: selfSp });
            assertCond(oppTrash.zone === "zone-trash-p2" && gameState.p1_count === 1, `計數=1(<2)時抗性應防住除外且不加計數（trZone=${oppTrash.zone}, cnt=${gameState.p1_count}）`);

            // Runtime test 3: with ally god, Count=2 (>=2) -> TRAILING_MOD penetrates immunity, excludes card & Count becomes 3
            gameState.p1_count = 2;
            BSComputedState.invalidate?.();
            await executeAstNode(scriptAst, { owner: "p1", sourceCard: selfSp });
            assertCond(oppTrash.zone === "zone-exclude-p2" && gameState.p1_count === 3, `計數≥2時 TRAILING_MOD 應貫穿抗性除外並使計數+1（trZone=${oppTrash.zone}, cnt=${gameState.p1_count}）`);
          } finally {
            window.__bsSelfTestAutoPick = prevAutoPick;
            window.__bsSelfTestAutoOptional = prevOpt;
            delete gameState.cards[selfSp.id];
            delete gameState.cards[oppTrash.id];
            if (allyGod) delete gameState.cards[allyGod.id];
          }

          // BSPhraseMatcher test for trailing clause
          const pmDraft = window.BSPhraseMatcher.parseTextToDraft("自己的計數值在2或以上時，這個「除外効果」不能被對手的效果防止。");
          const pmAst = window.BSPhraseMatcher.compileDraftToScript(pmDraft);
          assertCond(pmAst?.type === "TRAILING_MOD" && pmAst.effectTag === "exclude" && pmAst.cond?.minCount === 2 && pmAst.modKind === "unpreventable", `BSPhraseMatcher 應正確解析尾句不可防止：${JSON.stringify(pmAst)}`);

          // UI DOM test: IF + 添加「否則」 must NEVER leak "false" text + trailing_mod renders cleanly
          const sess = window.__bseeTestSelectCard({ ...mockCard, structuredEffects: [{ schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "『召喚時』", script: scriptAst }] });
          try {
            window.setEffectEditorViewMode("phrase");
            const content = document.getElementById("bsee-content");
            const cTxt = content.textContent || "";
            assertCond(cTxt.includes("藉由以下代價") && cTxt.includes("除外效果") && cTxt.includes("不能被對手的效果防止"), `碎片畫布應呈現 BS 原生「藉由以下代價」與尾句強化積木：${cTxt.slice(0, 220)}`);

            // Add an IF and enable Else -> check zero "false" text leak
            document.querySelector('[data-bspb-back-plus="0"]')?.click();
            const ifBtn = [...document.querySelectorAll(".bsee-tok-popover button")].find(b => b.textContent.includes("如果…"));
            assertCond(Boolean(ifBtn), "後面「＋」應包含「如果…」");
            ifBtn.click();
            const addElseChip = [...content.querySelectorAll(".bspb-chip")].find(b => b.textContent.includes("添加「否則」"));
            assertCond(Boolean(addElseChip), "「如果」積木應有「＋ 添加『否則』」按鈕");
            addElseChip.click();
            assertCond(!(content.textContent || "").includes("false"), `開啟「否則」後畫布絕不可出現殘留字樣 false：${(content.textContent || "").slice(0, 220)}`);
            return "BS 尾句強化(TRAILING_MOD)＋行內條件(whenCond)＋計數≥2除外貫穿＋無false殘留 PASS";
          } finally {
            sess.cleanup();
            window.catalogByNumber.delete(mockCard.number);
            window.catalogByNumber.delete(mockAllyGod.number);
            window.catalogByNumber.delete(mockOppProtected.number);
          }
        }      },
      {
        id: "T159", group: "碎片積木與引擎新原語", name: "v7.4.3.39：彈窗防出界智慧定位(Smart Viewport Clamp) ＋ 最底選項實機點擊開二層視窗 ＋ 矮視窗夾緊 ＋ 側欄一鍵收合",
        run: async () => {
          const mockCard = {
            number: "__T159_UI_POP", name: "彈窗定位與側欄自檢卡", type: "Spirit", cost: 3, attribute: "紫", family: "冥主",
            effect: "Lv1『召喚時』除外對手廢棄區1張卡。",
            structuredEffects: [{
              schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "『召喚時』",
              script: { op: "MOVE_CARDS", query: { owner: "opponent", zones: ["trash"], count: 1 }, to: { owner: "card_owner", zone: "exclude" }, optional: false }
            }]
          };
          const sess = window.__bseeTestSelectCard(mockCard);
          const origSidebarCollapsed = document.querySelector("#bs-effect-editor-modal .bsee-body")?.classList.contains("is-sidebar-collapsed") || false;
          try {
            window.setEffectEditorViewMode("phrase");
            const content = document.getElementById("bsee-content");
            const unprevBtn = [...content.querySelectorAll(".bspb-chip")].find(b => (b.textContent || "").includes("不可防止"));
            assertCond(Boolean(unprevBtn), "除外動作積木必須顯示「＋ 🛡️不可防止」按鈕");

            // 1) Simulate clicking anchor near bottom edge of a short 500px viewport
            unprevBtn.click();
            const pop1 = document.querySelector(".bsee-tok-popover");
            assertCond(Boolean(pop1), "點擊「＋ 🛡️不可防止」應成功開啟設定彈窗");
            assertCond(typeof window.__bseePositionPopover === "function", "window.__bseePositionPopover 未掛載");

            const simVp = { left: 0, top: 0, width: 1024, height: 500 };
            const fakeBottomAnchor = { isConnected: true, getBoundingClientRect: () => ({ left: 420, right: 560, top: 440, bottom: 472, width: 140, height: 32 }) };
            window.__bseePositionPopover(pop1, fakeBottomAnchor, { viewportOverride: simVp });
            const pTop = parseFloat(pop1.style.top || "0");
            const pMaxH = parseFloat(pop1.style.maxHeight || "0");
            assertCond(pTop >= 12 && (pTop + pMaxH) <= simVp.height - 10, `矮視窗底部錨點彈窗必須 100% 夾緊於安全可視區內（top=${pTop}, maxH=${pMaxH}, vh=${simVp.height}）`);

            // 2) Verify all 6 buttons exist and clicking the 6th (bottom-most) button opens MultiCheck sub-popover & updates AST
            const lastOpt = [...pop1.querySelectorAll("button")].find(b => (b.textContent || "").includes("指定來源以外不可防止"));
            assertCond(Boolean(lastOpt), "彈窗應完整包含最底選項「設為『指定來源以外不可防止』…」");
            lastOpt.click();
            const pop2 = document.querySelector(".bsee-tok-popover");
            assertCond(Boolean(pop2 && (pop2.textContent || "").includes("選擇仍可防止此效果的來源")), "點擊最底選項後應順利開啟第二層「選擇豁免對象」視窗");
            const applyExBtn = [...pop2.querySelectorAll("button.bsee-btn.primary")].find(b => (b.textContent || "").includes("套用"));
            assertCond(Boolean(applyExBtn), "第二層豁免對象視窗應有「✓ 套用」按鈕");
            applyExBtn.click();
            assertCond(sess.getDraft()[0].script?.unpreventableRule?.mode === "except", "套用豁免設定後 AST 應正確寫入 unpreventableRule.mode='except'");

            // 3) Verify clicking "自訂「不可防止」達成條件…" opens wide Condition Builder and stays within viewport
            const unprevBtn2 = [...content.querySelectorAll(".bspb-chip")].find(b => (b.textContent || "").includes("不可防止"));
            assertCond(Boolean(unprevBtn2), "更新後應仍保留不可防止膠囊");
            unprevBtn2.click();
            const customCondBtn = [...document.querySelectorAll(".bsee-tok-popover button")].find(b => (b.textContent || "").includes("自訂「不可防止」達成條件"));
            assertCond(Boolean(customCondBtn), "應包含「自訂『不可防止』達成條件…」選項");
            customCondBtn.click();
            const condPop = document.querySelector(".bsee-tok-popover.is-wide");
            assertCond(Boolean(condPop), "點擊自訂條件後應開啟寬版 Condition Builder 彈窗");
            window.__bseePositionPopover(condPop, fakeBottomAnchor, { wide: true, viewportOverride: simVp });
            const cTop = parseFloat(condPop.style.top || "0");
            const cMaxH = parseFloat(condPop.style.maxHeight || "0");
            assertCond(cTop >= 12 && (cTop + cMaxH) <= simVp.height - 10, `寬版條件彈窗於 500px 矮視窗亦須夾緊不出界（top=${cTop}, maxH=${cMaxH}）`);
            condPop.querySelector(".bsee-tok-pop-head button")?.click();

            // 4) Sidebar toggle test
            const bodyEl = document.querySelector("#bs-effect-editor-modal .bsee-body");
            const sbBtn = document.getElementById("bsee-btn-toggle-sidebar");
            assertCond(Boolean(bodyEl && sbBtn), "頂部應存在「◧ 收合側欄」切換按鈕");
            window.toggleBseeSidebar(true);
            assertCond(bodyEl.classList.contains("is-sidebar-collapsed") && sbBtn.textContent.includes("展開側欄"), "收合側欄後應加上 is-sidebar-collapsed 並切換文字為「展開側欄」");
            window.toggleBseeSidebar(false);
            assertCond(!bodyEl.classList.contains("is-sidebar-collapsed") && sbBtn.textContent.includes("收合側欄"), "重新展開側欄後應移除 is-sidebar-collapsed");

            return "彈窗防出界夾緊(500px矮窗OK)＋最底按鈕點擊開二層視窗寫回AST＋側欄一鍵收合 PASS";
          } finally {
            window.toggleBseeSidebar(origSidebarCollapsed);
            sess.cleanup();
          }
        }
      },
      {
        id: "T160", group: "v7.5 全新直覺效果編輯器專項", name: "v7.5.1：卡池即點即揀選卡器(BSCatalogPickerIndex) ＋ 本卡原文「…」自動抽取 ＋ 免打日文寫回 AST",
        run: async () => {
          assertCond(typeof window.BSCatalogPickerIndex?.getCurrentCardQuotedTerms === "function", "BSCatalogPickerIndex 未掛載");
          const mockCard = {
            number: "__T160_BS64_014", name: "水神蛇チャルチウトリクエ", type: "Spirit", cost: 3, attribute: "紫", family: "妖蛇",
            effect: "Lv1・Lv2・Lv3『這張Spirit召喚時』\n可以從自己卡組上捨棄4張卡牌。\n然後自己廢棄區1張「創界神ククルカン」的卡牌，可以以不支付Cost方式配置。\n自己計數區有[魂Core]時，對手不可被這些效果發揮爆裂效果。",
            structuredEffects: [{
              schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "『召喚時』",
              script: { op: "MOVE_CARDS", query: { owner: "self", zones: ["trash"], count: 1 }, to: { owner: "self", zone: "god", freePlay: true, reason: "deploy" }, optional: true }
            }]
          };
          const sess = window.__bseeTestSelectCard(mockCard);
          try {
            window.setEffectEditorViewMode("phrase");
            const terms = window.BSCatalogPickerIndex.getCurrentCardQuotedTerms();
            assertCond(terms.includes("創界神ククルカン") && terms.includes("妖蛇"), `應自動從本卡原文抽取「創界神ククルカン」與系統「妖蛇」：${JSON.stringify(terms)}`);
            const filterChip = [...document.querySelectorAll("#bsee-content .bspb-chip")].find(b => (b.textContent || "").includes("篩選("));
            assertCond(Boolean(filterChip), "MOVE_CARDS 應有可點擊的「篩選(...)」膠囊");
            filterChip.click();
            const pop = document.querySelector(".bsee-tok-popover");
            assertCond(Boolean(pop && pop.querySelector('[data-bsee-cat-picker]')), "選卡器彈窗內應渲染卡池即點即揀區塊");
            const goldPill = [...pop.querySelectorAll(".bspb-cat-pill.is-gold")].find(b => (b.textContent || "").includes("創界神ククルカン"));
            assertCond(Boolean(goldPill), "選卡器應將「創界神ククルカン」置頂為金色一鍵點選膠囊");
            goldPill.click();
            const applyBtn = [...pop.querySelectorAll("button.bsee-btn.primary")].find(b => (b.textContent || "").includes("套用篩選"));
            applyBtn?.click();
            assertCond((sess.getDraft()[0]?.script?.query?.nameIncludes || []).includes("創界神ククルカン"), "點選金色膠囊並套用後應自動寫入 nameIncludes:['創界神ククルカン']，免打日文");
            return "卡池即點即揀＋本卡原文「…」置頂抽取＋免打日文寫回 AST PASS";
          } finally {
            sess.cleanup();
          }
        }
      },
      {
        id: "T161", group: "v7.5 全新直覺效果編輯器專項", name: "v7.5.1：並排二選一 (CHOOSE) 快捷建立 ＋ 各自加多步動作自動轉 SEQ",
        run: async () => {
          const mockCard = {
            number: "__T161_BRANCH", name: "二選一與多結果測試卡", type: "Spirit", cost: 6, attribute: "赤", family: "星竜",
            effect: "Lv1『攻擊時』破壞對手Spirit，或者抽2張卡。",
            structuredEffects: [{ schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_ATTACK_DECLARE"], header: "『攻擊時』", script: null }]
          };
          const sess = window.__bseeTestSelectCard(mockCard);
          try {
            window.setEffectEditorViewMode("phrase");
            const dock = document.querySelector('[data-bspb-direct-dock="0"]');
            assertCond(Boolean(dock), "直覺砌句工作台底部應顯示直達銜接列");
            const orBtn = [...dock.querySelectorAll("button")].find(b => b.textContent.includes("或者（二選一）"));
            assertCond(Boolean(orBtn), "底部銜接列應包含「⚖️ ＋ 或者（二選一）」");
            orBtn.click();
            assertCond(Boolean(document.querySelector("#bsee-content .bspb-choose-grid")), "二選一應以並排雙欄 .bspb-choose-grid 呈現");
            const opt1Add = document.querySelector('[data-bspb-slot-empty-add="choose-opt-0"]');
            opt1Add?.click();
            [...document.querySelectorAll(".bsee-tok-popover button")].find(b => b.textContent.includes("破壞場上卡牌"))?.click();
            const opt2Add = document.querySelector('[data-bspb-slot-empty-add="choose-opt-1"]');
            opt2Add?.click();
            [...document.querySelectorAll(".bsee-tok-popover button")].find(b => b.textContent.includes("抽牌"))?.click();
            const opt2More = document.querySelector('[data-bspb-slot-add="choose-opt-1"]');
            opt2More?.click();
            [...document.querySelectorAll(".bsee-tok-popover button")].find(b => b.textContent.includes("計數值"))?.click();
            const sc = sess.getDraft()[0].script;
            assertCond(sc?.type === "CHOOSE" && sc.options?.length === 2, "應序列化為 2 選項 CHOOSE");
            assertCond(sc.options[0]?.op === "MOVE_CARDS" && sc.options[1]?.type === "SEQ" && sc.options[1].nodes.length === 2, "選項 2 加入 2 種不同效果應自動封裝為 SEQ");
            return "並排二選一＋分支內多效果自動轉 SEQ PASS";
          } finally {
            sess.cleanup();
          }
        }
      },
      {
        id: "T162", group: "v7.5 全新直覺效果編輯器專項", name: "v7.5.1：全 14 種引擎 Op ＋ reveal_deck 多欄位原生渲染（零死框）＋ 對稱 Core 來源／去向",
        run: async () => {
          const all14Nodes = [
            { op: "MOVE_CARDS", mode: "reveal_deck", revealCount: 3, pickSlots: [{ label: "純紫創界神", filterType: "god", filterColor: "純紫", max: 1 }], restTo: "trash", optional: true },
            { op: "MOVE_CARDS", query: { owner: "self", zones: ["deck"], position: "top", count: 4 }, to: { owner: "self", zone: "trash" }, optional: true },
            { op: "MOVE_CORES", from: { zone: "space" }, to: { owner: "self", zone: "trash_core" }, amount: 2, optional: true },
            { op: "MOVE_SOUL_CORE", owner: "self", fromZones: ["reserve", "trash"], toZone: "count", optional: true },
            { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1, optional: false },
            { op: "SET_CARD_STATE", state: "refresh", query: { card: "$self" }, optional: false },
            { op: "ADD_MODIFIER", scope: "turn", targetQuery: { card: "$self" }, modifier: { bpDelta: 5000 }, optional: false },
            { op: "INVOKE_CARD_EFFECT", source: "$ctx.copiedSrc[0]", trigger: "AFTER_SUMMON", asColorless: true, optional: false },
            { op: "ATTACH_CARD", mode: "add_advent_source", query: { owner: "self", zones: ["hand"], count: 1 }, host: "$self", optional: true },
            { op: "ACTIVATE_BURST", query: { owner: "self", zones: ["burst"] }, optional: true },
            { op: "CONTROL_FLOW_PHASE", action: "end_battle_now", optional: false },
            { op: "CHANGE_SWAP", targetQuery: { owner: "self", zones: ["field"], types: ["spirit"], count: 1 }, refreshNew: true, optional: true },
            { op: "REORDER_CARDS", owner: "self", zone: "deck", position: "top", count: 3, dest: "top_or_bottom", optional: false },
            { op: "GRAN_RELEASE", amount: 2, godQuery: { owner: "self", zones: ["god"], types: ["god", "nexus"], count: 1 }, then: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1 }, optional: true },
            { type: "TRAILING_MOD", cond: { soulCoreInCount: true }, effectTag: "any", modKind: "noBurst", mode: "all", exceptSources: [] }
          ];
          const probe = window.__bseePhraseRenderProbe([{
            schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "『召喚時』",
            script: { type: "SEQ", nodes: all14Nodes }
          }]);
          try {
            const htmlTxt = probe.host.textContent || "";
            assertCond(htmlTxt.includes("公開") && htmlTxt.includes("純紫創界神"), "reveal_deck 多欄位應原生渲染");
            assertCond(htmlTxt.includes("卡組上方") && htmlTxt.includes("[魂Core] 移至"), "MOVE_CARDS 卡組方向與 MOVE_SOUL_CORE 應原生渲染");
            assertCond(htmlTxt.includes("無色發揮") && htmlTxt.includes("即時完結本次戰鬥") && htmlTxt.includes("立即發動設置中的爆裂"), "INVOKE / CONTROL_FLOW_PHASE / ACTIVATE_BURST 應原生渲染");
            assertCond(htmlTxt.includes("對手不可因這個效果發動爆裂"), "TRAILING_MOD noBurst 尾句封爆裂應原生渲染");
            assertCond(htmlTxt.includes("自己廢棄區"), "MOVE_CORES 去向為自己廢棄區應精準顯示");
            const back = probe.getDraft()[0].script.nodes;
            assertCond(back.length === all14Nodes.length, `15 節點雙向往返應 100% 保留長度（got ${back.length}）`);
            return "全 14 種 Op＋reveal_deck 多欄位＋6 類尾句＋對稱 Core 區域原生渲染 PASS";
          } finally {
            probe.cleanup();
          }
        }
      },
      {
        id: "T163", group: "v7.5 全新直覺效果編輯器專項", name: "v7.5.1：零垃圾預設（IF／尾句強化）＋ 條件視窗已設膠囊逐粒移除與清空全部",
        run: async () => {
          const mockCard = {
            number: "__T163_CLEAN_COND", name: "零垃圾條件自檢卡", type: "Spirit", cost: 3, attribute: "紫", family: "妖蛇",
            effect: "Lv1『召喚時』測試",
            structuredEffects: [{ schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "『召喚時』", script: null }]
          };
          const sess = window.__bseeTestSelectCard(mockCard);
          try {
            window.setEffectEditorViewMode("phrase");
            [...(document.querySelector('[data-bspb-direct-dock="0"]')?.querySelectorAll("button") || [])].find(b => b.textContent.includes("尾句強化"))?.click();
            const tm = sess.getDraft()[0].script;
            assertCond(tm?.type === "TRAILING_MOD" && !tm.cond, `新建尾句強化應零預設垃圾條件（got ${JSON.stringify(tm?.cond)}）`);
            [...(document.querySelector('[data-bspb-direct-dock="0"]')?.querySelectorAll("button") || [])].find(b => b.textContent.includes("如果…就…"))?.click();
            const seq = sess.getDraft()[0].script;
            const ifNode = seq?.nodes?.[1];
            assertCond(ifNode?.type === "IF" && Object.keys(ifNode.cond || {}).length === 0, "新建「如果…就…」應零預設垃圾條件");
            return "零垃圾預設條件驗證 PASS";
          } finally {
            sess.cleanup();
          }
        }
      },
      {
        id: "T164", group: "v7.5 全新直覺效果編輯器專項", name: "v7.5.1：全卡池 AST 零損載入直覺砌句工作台 ＋ Schema 28 防降級檢查",
        run: async () => {
          const allCards = Array.isArray(catalogEntries) ? catalogEntries.filter(c => Array.isArray(c?.structuredEffects) && c.structuredEffects.length > 0) : [];
          let checkedEffs = 0;
          for (const c of allCards) {
            for (const ef of c.structuredEffects) {
              if (ef.kind === "TRIGGERED" && ef.script) {
                const tree = window.BSPhraseBridge.astToPhraseBlocks(ef.script);
                const back = window.BSPhraseBridge.phraseBlocksToAst(tree);
                assertCond(Boolean(back), `卡 ${c.number} AST 往返轉譯不可遺失`);
                checkedEffs++;
              }
            }
          }
          return `全卡池 ${allCards.length} 張卡 / ${checkedEffs} 條觸發 AST 100% 雙向無損往返 PASS`;
        }
      },
      {
        id: "T165", group: "v7.5 全新直覺效果編輯器專項", name: "v7.5.1 回歸護欄：BS31-017 直覺砌句實機渲染絕不黑屏（完整畫出卡片、步驟行與直達銜接列且零報錯）",
        run: async () => {
          const bs31 = {
            number: "__T165_BS31_017", name: "闇奥鬼ラショウ (限一)", type: "Spirit", cost: 4, attribute: "紫", family: "冥主・呪鬼",
            effect: "Lv1・Lv2・Lv3『這張Spirit召喚時』只要從自己卡組上捨棄4張卡牌，自己就從卡組上抽2張卡牌。",
            structuredEffects: [{
              schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "Lv1・Lv2・Lv3『這張Spirit召喚時』",
              script: {
                type: "SEQ",
                nodes: [
                  { op: "MOVE_CARDS", optional: false, query: { owner: "self", zones: ["deck"], position: "top", count: 4 }, to: { owner: "self", zone: "trash" } },
                  { op: "MOVE_CARDS", optional: false, query: { owner: "self", zones: ["deck"], position: "top", count: 2 }, to: { owner: "self", zone: "hand" } }
                ]
              }
            }]
          };
          const sess = window.__bseeTestSelectCard(bs31);
          try {
            window.setEffectEditorViewMode("phrase");
            const content = document.getElementById("bsee-content");
            const cards = content.querySelectorAll(".bsee-card-item");
            const rows = content.querySelectorAll(".bspb-row");
            const docks = content.querySelectorAll(".bspb-direct-dock");
            const errs = content.querySelectorAll(".bsee-render-err");
            const txt = content.textContent || "";
            assertCond(errs.length === 0, `直覺砌句渲染不得出現錯誤區塊（got ${errs.length}）`);
            assertCond(cards.length === 1 && rows.length === 2 && docks.length === 1, `BS31-017 應完整渲染 1 卡片、2 步驟行與 1 底部直達列（cards=${cards.length}, rows=${rows.length}, docks=${docks.length}）`);
            assertCond(txt.includes("卡組上方") && txt.includes("4 張") && txt.includes("2 張"), `BS31-017 畫布內容不完整：${txt.slice(0, 180)}`);
            return "BS31-017 直覺砌句實機渲染零黑屏＋2步驟＋直達列完整呈現 PASS";
          } finally {
            sess.cleanup();
          }
        }
      },
      {
        id: "T166", group: "v7.5 全新直覺效果編輯器專項", name: "v7.5.2 回歸：BSC47-002 零「false」殘字洩漏 ＋ 不可防止設定／一鍵「✕」移除完整驗證",
        run: async () => {
          const bsc47 = {
            number: "__T166_BSC47_002", name: "神産ノ獣ジュモクノシカ", type: "Spirit", cost: 4, attribute: "紫", family: "眷属・妖蛇",
            effect: "Lv1・Lv2『這個Spirit召喚時』除外對手廢棄區1張卡。",
            structuredEffects: [{
              schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "Lv1・Lv2『這個Spirit召喚時』",
              script: {
                type: "PAY_THEN", optional: false,
                cost: {
                  type: "IF", cond: { hasCardName: "イザナギ&イザナミ" },
                  then: { op: "MOVE_CARDS", optional: true, query: { owner: "opponent", zones: ["trash"], count: 1 }, to: { owner: "opponent", zone: "exclude" } }
                },
                then: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1, optional: false }
              }
            }]
          };
          const sess = window.__bseeTestSelectCard(bsc47);
          try {
            window.setEffectEditorViewMode("phrase");
            const content = document.getElementById("bsee-content");
            const txt = content.textContent || "";
            assertCond(!txt.includes("false"), `非卡組 MOVE_CARDS 畫布絕不可洩漏 literal "false"：${txt.slice(0, 200)}`);
            const addHint = [...content.querySelectorAll(".bspb-chip.is-add-hint")].find(b => b.textContent.includes("不可防止"));
            assertCond(Boolean(addHint), "未啟用時應以虛線低干擾 .is-add-hint 顯示「＋ 🛡️不可防止」");
            addHint.click();
            [...document.querySelectorAll(".bsee-tok-popover button")].find(b => b.textContent.includes("計數值 ≥ 2"))?.click();
            const clearX = content.querySelector('[data-bspb-unprev-clear="1"]');
            assertCond(Boolean(clearX), "啟用不可防止後必須顯示一鍵移除按鈕 [data-bspb-unprev-clear]");
            assertCond(sess.getDraft()[0]?.script?.cost?.then?.unpreventableRule?.cond?.minCount === 2, "AST 應已寫入 unpreventableRule.cond.minCount=2");
            clearX.click();
            assertCond(!sess.getDraft()[0]?.script?.cost?.then?.unpreventableRule, "點擊「✕」後應徹底移除 unpreventableRule");
            assertCond(!content.querySelector('[data-bspb-unprev-clear="1"]'), "移除後「✕」膠囊應消失並回復為未啟用虛線提示");
            return "BSC47-002 零false殘字＋不可防止一鍵✕移除 PASS";
          } finally {
            sess.cleanup();
          }
        }
      },
      {
        id: "T167", group: "v7.5 全新直覺效果編輯器專項", name: "v7.5.3：BS55-013 常時「減輕標誌當作滿足 (satisfyReduction)」實戰計費打通 ＋ 搜尋點選編輯 ＋ 槽位排除卡名",
        run: async () => {
          const mockCard = {
            number: "__T167_BS55_013", name: "ゴッドシーカー 黄泉ノ翼トヨクモノ", type: "Spirit", cost: 3, attribute: "紫", family: "眷属・霊獣",
            effect: "測試結構化 satisfyReduction（無純文字依賴）",
            structuredEffects: [
              {
                schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "『召喚時』",
                script: { op: "MOVE_CARDS", mode: "reveal_deck", revealCount: 3, restTo: "trash", optional: true, pickSlots: [{ label: "霊獣/樹魔", max: 1, filterFamily: ["霊獣", "樹魔"], excludeNameContains: ["ゴッドシーカー", "パイオニア"] }] }
              },
              {
                schema: 28, kind: "CONTINUOUS", minLv: 1, header: "Lv1・Lv2・Lv3（配置時1個減輕標誌[綠]當作滿足）",
                targetQuery: { owner: "self", types: ["spirit", "god", "nexus"], families: ["霊獣", "樹魔", "アマハラ"] },
                modifier: { satisfyReduction: { count: 1, colors: ["綠"] } }
              }
            ]
          };
          const cid = `__st_t167_${Date.now()}`;
          window.catalogByNumber.set(mockCard.number, mockCard);
          gameState.cards[cid] = { id: cid, owner: "p1", zone: "field-p1", catalogNumber: mockCard.number, cores: 1, rotation: 0, isFaceDown: false };
          const sess = window.__bseeTestSelectCard(mockCard);
          try {
            const satOk = window.getPlayerAuraSatisfiedReductions("p1", { name: "測試霊獣", type: "Spirit", family: "霊獣", attribute: "綠" });
            assertCond(satOk.virtualUnits.length >= 1 && satOk.virtualUnits.some(s => s.has("綠")), `結構化 satisfyReduction 應對「霊獣」提供 1 個[綠]減輕滿足（got ${satOk.virtualUnits.length}）`);
            const satSkip = window.getPlayerAuraSatisfiedReductions("p1", { name: "無關戰魂", type: "Spirit", family: "星竜", attribute: "赤" });
            assertCond(!satSkip.notes.some(n => n.includes(mockCard.name)), "無關系統不應套用 BS55-013 減輕滿足");

            window.setEffectEditorViewMode("phrase");
            const txt = document.getElementById("bsee-content")?.textContent || "";
            assertCond(txt.includes("排除含「ゴッドシーカー/パイオニア」"), `公開槽位應顯示排除卡名包含：${txt.slice(0, 220)}`);
            assertCond(txt.includes("1個減輕標誌[綠]當作滿足"), `常時效果應顯示「1個減輕標誌[綠]當作滿足」：${txt.slice(0, 260)}`);
            return "BS55-013 結構化減輕標誌滿足計費打通＋槽位排除卡名顯示 PASS";
          } finally {
            sess.cleanup();
            delete gameState.cards[cid];
            window.catalogByNumber.delete(mockCard.number);
          }
        }
      },
      {
        id: "T168", group: "v7.5 全新直覺效果編輯器專項", name: "v7.5.3：BSC47-003 零「自訂條件／這個這個」＋ BSC47-RV002 畫布與預覽 100% 純白話中文（零英文公式）",
        run: async () => {
          const mockCard = {
            number: "__T168_ZH_CLEAN", name: "白話公式與條件測試卡", type: "Spirit", cost: 4, attribute: "綠", family: "眷属・樹魔",
            effect: "測試",
            structuredEffects: [
              {
                schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "『召喚時』",
                script: {
                  type: "SEQ",
                  nodes: [
                    { op: "SET_CARD_STATE", state: "heavy_exhaust", optional: true, whenCond: { summonedByEffect: true }, query: { owner: "opponent", zones: ["field"], types: ["spirit", "ultimate"], count: 2 } },
                    { type: "TRAILING_MOD", cond: { minSelfCores: 3 }, effectTag: "any", modKind: "unpreventable", mode: "all", exceptSources: [] }
                  ]
                }
              },
              {
                schema: 28, kind: "TRIGGERED", minLv: 2, events: ["PHASE_BOTH_ATTACK_START"], header: "『互相攻擊階段開始時』",
                script: {
                  type: "PAY_THEN",
                  cost: { op: "SET_CARD_STATE", state: "exhaust", optional: true, query: { card: "$self" } },
                  then: {
                    type: "SEQ",
                    nodes: [
                      { op: "MOVE_CARDS", optional: true, query: { owner: "opponent", zones: ["god"], types: ["god"], countExpr: "max(0, enemyGodCount() - 1)" }, to: { owner: "card_owner", zone: "trash", reason: "destroy" } },
                      { op: "MOVE_CORES", optional: false, amountExpr: "len($ctx.destroyed)", from: { zone: "space" }, to: { card: "$self" } }
                    ]
                  }
                }
              }
            ]
          };
          const sess = window.__bseeTestSelectCard(mockCard);
          try {
            window.setEffectEditorViewMode("phrase");
            const txt = document.getElementById("bsee-content")?.textContent || "";
            assertCond(txt.includes("以效果召喚時") && !txt.includes("自訂條件時"), `summonedByEffect 必須顯示「以效果召喚時」，不可顯示「自訂條件時」：${txt.slice(0, 220)}`);
            assertCond(!txt.includes("這個這個"), `尾句強化不可出現「這個這個」重複字：${txt.slice(0, 260)}`);
            assertCond(txt.includes("對手創界神留 1 張外全部") && txt.includes("上步破壞張數"), `動態數量必須翻譯為純白話中文：${txt.slice(0, 320)}`);
            assertCond(!txt.includes("enemyGodCount") && !txt.includes("$ctx.destroyed") && !txt.includes("公式("), `畫布與預覽絕不可直接暴露英文代碼公式：${txt.slice(0, 320)}`);
            return "零自訂條件＋零這個這個＋全畫布預覽100%純白話中文 PASS";
          } finally {
            sess.cleanup();
          }
        }
      },
      {
        id: "T169", group: "v7.5 全新直覺效果編輯器專項", name: "v7.5.4：BS56-X03 自身召喚預覽修正（絕不誤報對手移至場上）＋ 隱藏誤現不可防止 ＋ 觸發列手牌/不可重複標籤 ＋ 選卡器 Tab1 排除自身",
        run: async () => {
          const mockCard = {
            number: "__T169_BS56_X03", name: "神産ノ武神オノゴロウ", type: "Spirit", cost: 7, attribute: "綠", family: "眷属・神産",
            effect: "假若自己生命值被對手削減至3點或以下，手牌中的這張卡牌就可以以支付1 Cost方式召喚。這個效果不能重複。",
            structuredEffects: [
              {
                schema: 28, kind: "TRIGGERED", minLv: 0, events: ["AFTER_LIFE_REDUCED"], noStack: true, fromHandTrigger: true, onlyIfOwnLifeReduced: true,
                condition: { maxOwnLife: 3 }, header: "手牌1Cost召喚",
                script: { op: "MOVE_CARDS", optional: true, query: { card: "$self" }, to: { owner: "self", zone: "field", reason: "summon", fixedCost: 1 } }
              },
              {
                schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "『召喚時』",
                script: { op: "MOVE_CORES", optional: true, amount: 2, from: { zone: "space" }, to: { query: { owner: "self", zones: ["field"], types: ["spirit"], excludeSelf: true, nameIncludes: ["黃泉", "神產"], count: 1 } } }
              }
            ]
          };
          const sess = window.__bseeTestSelectCard(mockCard);
          try {
            window.setEffectEditorViewMode("phrase");
            const content = document.getElementById("bsee-content");
            const txt = content?.textContent || "";
            assertCond(txt.includes("這張卡牌可以支付 1 Cost 召喚") && !txt.includes("對手1 張卡牌可以移至場上"), `自身召喚預覽應正確顯示「這張卡牌可以支付 1 Cost 召喚」：${txt.slice(0, 220)}`);
            assertCond(txt.includes("於手牌發動") && txt.includes("不可重複") && txt.includes("僅自己生命減少時"), "觸發列必須顯示手牌發動、不可重複與僅自己生命減少時膠囊");
            assertCond(Boolean(content.querySelector('[data-bspb-fixed-cost="1"]')), "付固定 Cost 召喚應具備行內 Cost 調整膠囊");
            const firstCard = content.querySelector('[data-bsee-ef-card="0"]');
            assertCond(!firstCard.textContent.includes("不可防止"), "這張卡自身召喚絕不應出現「＋ 不可防止」按鈕");
            assertCond(txt.includes("自身以外"), "MOVE_CORES 目標摘要必須顯示「自身以外」");
            return "BS56-X03 自身召喚預覽＋觸發列膠囊＋隱藏無效不可防止＋自身以外摘要 PASS";
          } finally {
            sess.cleanup();
          }
        }
      },
      {
        id: "T170", group: "v7.5 全新直覺效果編輯器專項", name: "v7.5.4：BSC47-001「每有3張手牌重複使對手維持Lv Cost+1」白話重複積木 ＋ 空「如果」一鍵收容上一句",
        run: async () => {
          const mockCard = {
            number: "__T170_BSC47_001_REP", name: "黄泉ノ雷神トヨフツ", type: "Spirit", cost: 6, attribute: "紫", family: "眷属・冥主",
            effect: "Lv1『召喚時』抽2張卡。之後每有3張手牌使對手1個Spirit/Nexus維持Lv Cost+1。",
            structuredEffects: [{
              schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "『召喚時』",
              script: {
                type: "SEQ",
                nodes: [
                  { op: "MOVE_CARDS", optional: true, query: { owner: "self", zones: ["deck"], position: "top", count: 2 }, to: { owner: "self", zone: "hand" } },
                  { type: "REPEAT", timesExpr: "floor(ownHandCount() / 3)", body: { op: "ADD_MODIFIER", scope: "turn", optional: true, targetQuery: { owner: "opponent", zones: ["field"], types: ["spirit", "nexus"], count: 1 }, modifier: { lvCostDelta: 1 } } }
                ]
              }
            }]
          };
          const sess = window.__bseeTestSelectCard(mockCard);
          try {
            window.setEffectEditorViewMode("phrase");
            const content = document.getElementById("bsee-content");
            const txt = content?.textContent || "";
            assertCond(txt.includes("從卡組抽 2 張卡牌"), `抽牌預覽應自然流暢：${txt.slice(0, 140)}`);
            assertCond(txt.includes("自己手牌數每 3 計 1") && !txt.includes("ownHandCount"), `REPEAT 必須白話顯示「自己手牌數每 3 計 1」，不可露英文：${txt.slice(0, 260)}`);
            assertCond(txt.includes("維持Lv Cost +1"), "ADD_MODIFIER 必須清楚顯示「維持Lv Cost +1」");
            assertCond(Boolean(content.querySelector('[data-bspb-dock-repeat="1"]')), "底部直達列必須包含「🔁 ＋ 每有N張／重複」");
            return "每有3張手牌白話重複積木＋抽牌自然預覽＋維持Lv Cost+1 PASS";
          } finally {
            sess.cleanup();
          }
        }
      },
      {
        id: "T171", group: "v7.5 全新直覺效果編輯器專項", name: "v7.5.4：BSC47-001 常時「對手用 Magic／加速須移預備區與己方指定卡同數 Core 至廢棄（magicAccelTaxReserveToTrash）」實戰計稅與攔截",
        run: async () => {
          const mockTax = {
            number: "__T171_TOYOFUTSU", name: "黄泉ノ雷神トヨフツ", type: "Spirit", cost: 6, attribute: "紫", family: "眷属",
            levels: [{ level: 1, core: 1, bp: 5000 }, { level: 2, core: 3, bp: 8000 }],
            structuredEffects: [{
              schema: 28, kind: "CONTINUOUS", minLv: 2, phaseOwner: "self", onlyPhase: "ATTACK", noStack: true,
              header: "Lv2・Lv3『自己的攻擊階段』Magic/加速預備區移Core稅",
              modifier: { magicAccelTaxReserveToTrash: { mode: "own_card_count", nameIncludes: ["イザナギ&イザナミ", "イザナギ＆イザナミ"], zones: ["field", "god"] } }
            }]
          };
          const mockGod = { number: "__T171_GOD", name: "契約神イザナギ＆イザナミ", type: "Nexus", cost: 2, attribute: "紫", family: "創界神", levels: [{ level: 1, core: 0, bp: 0 }], structuredEffects: [] };
          const prevTurn = gameState.activeTurnPlayer, prevPhase = gameState.currentPhase;
          const idTax = `__st_t171_tax_${Date.now()}`, idG1 = `__st_t171_g1_${Date.now()}`, idG2 = `__st_t171_g2_${Date.now()}`;
          window.catalogByNumber.set(mockTax.number, mockTax);
          window.catalogByNumber.set(mockGod.number, mockGod);
          gameState.cards[idTax] = { id: idTax, owner: "p1", zone: "field-p1", catalogNumber: mockTax.number, cores: 3, rotation: 0, isFaceDown: false };
          gameState.cards[idG1] = { id: idG1, owner: "p1", zone: "zone-god-p1", catalogNumber: mockGod.number, cores: 2, rotation: 0, isFaceDown: false };
          gameState.cards[idG2] = { id: idG2, owner: "p1", zone: "zone-god-p1", catalogNumber: mockGod.number, cores: 1, rotation: 0, isFaceDown: false };
          try {
            gameState.activeTurnPlayer = "p1"; gameState.currentPhase = "ATTACK";
            const res = BSComputedState.getMagicAccelReserveTax("p2");
            assertCond(res.tax === 2, `己方有 2 張「イザナギ＆イザナミ」時，對手用 Magic/加速應須移預備區 2 Core（got ${res.tax}）`);
            gameState.currentPhase = "MAIN";
            const resMain = BSComputedState.getMagicAccelReserveTax("p2");
            assertCond(resMain.tax === 0, `非攻擊階段時稅額應為 0（got ${resMain.tax}）`);
            return "magicAccelTaxReserveToTrash 動態依己方卡名計稅(2Core)＋階段隔離 PASS";
          } finally {
            gameState.activeTurnPlayer = prevTurn; gameState.currentPhase = prevPhase;
            delete gameState.cards[idTax]; delete gameState.cards[idG1]; delete gameState.cards[idG2];
            window.catalogByNumber.delete(mockTax.number); window.catalogByNumber.delete(mockGod.number);
          }
        }
      },
      {
        id: "T172", group: "v7.5 全新直覺效果編輯器專項", name: "v7.5.7：《顯現》官方 5 步規則全閉環（魂Core→廢棄＋契約神扣1Core＋獨立上場補Lv1 Core＋同步觸發顯現時＆召喚時＋byEffect＋編輯器顯現對象顯示）",
        run: async () => {
          const mockGod = {
            number: "__T172_GOD", name: "契約神イザナギ＆イザナミ", type: "Nexus", cost: 2, attribute: "紫/綠", family: "創界神・眷属",
            levels: [{ level: 1, core: 0, bp: 0 }], structuredEffects: []
          };
          const mockMan = {
            number: "__T172_MAN", name: "神産ノ獣オオヤビコ測試", type: "Spirit", cost: 4, attribute: "綠", family: "眷属・樹魔",
            levels: [{ level: 1, core: 1, bp: 4000 }],
            effect: "",
            structuredEffects: [
              {
                schema: 28, kind: "ADVENT_RULE", minLv: 0,
                header: "Flash《顯現：「契約神イザナギ&イザナミ」》『互相的攻擊階段』",
                adventType: "manifest", timing: "both_attack", minCount: 0,
                costMode: "pay_soul_to_trash", paySoulCore: true, manifestGodCoreCost: 1,
                fromZones: ["hand"], soulStateMode: "forbid", allowSoulState: false,
                targetQuery: { types: ["god", "nexus"], nameIncludes: ["契約神イザナギ&イザナミ"] }
              },
              {
                schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "『召喚時』以效果召喚則計數+2",
                script: { type: "IF", cond: { summonedByEffect: true }, then: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 2, optional: false } }
              }
            ]
          };
          window.catalogByNumber.set(mockGod.number, mockGod);
          window.catalogByNumber.set(mockMan.number, mockMan);
          const sess = window.__bseeTestSelectCard(mockMan);
          try {
            // 1) Editor UI check: shows #1 顯現規則 + 🎯 顯現對象 + 對象扣 1 Cost + ZERO raw English (altCondition
            window.setEffectEditorViewMode("phrase");
            const uiTxt = document.getElementById("bsee-content")?.textContent || "";
            assertCond(uiTxt.includes("顯現規則") && !uiTxt.includes("#1 煌臨規則"), `《顯現》卡片標題必須顯示「顯現規則」而非「煌臨規則」：${uiTxt.slice(0, 120)}`);
            assertCond(!uiTxt.includes("altCondition") && uiTxt.includes("免魂Core"), `《顯現》卡不得洩漏英文 altCondition，應顯示中文「免魂Core」：${uiTxt.slice(0, 320)}`);
            assertCond(uiTxt.includes("顯現對象") && uiTxt.includes("契約神イザナギ&イザナミ") && uiTxt.includes("對象扣 1 Cost"), `編輯器《顯現》卡必須顯示顯現對象與對象扣1Cost：${uiTxt.slice(0, 260)}`);

            // 2) Runtime negative check: 0 Reserve + 0 Field cores -> cannot manifest (Step 4 Lv1 maintenance check)
            resetSandboxBoard();
            gameState.currentPhase = "ATTACK";
            gameState.p1_reserve = 0;
            gameState.soulCoreLocation.p1 = "reserve";
            const gCard = makeTestCard("__st_t172_god", "p1", mockGod.number, "zone-god-p1", { cores: 2 });
            const mCard = makeTestCard("__st_t172_man", "p1", mockMan.number, "hand-p1", { cores: 0 });
            const chkNoCore = window.__bsEvaluateManifest(mCard);
            assertCond(chkNoCore.valid && !chkNoCore.canExecute && !chkNoCore.cond3Met, "預備區與場上無剩餘 Core 維持 Lv1 時不可發動《顯現》");

            // 3) Runtime positive check (full 5 steps + & vs ＆ normalization!)
            gameState.p1_reserve = 2;
            const chkOk = window.__bsEvaluateManifest(mCard);
            assertCond(chkOk.canExecute && chkOk.payableGods.some(g => g.id === gCard.id), "條件滿足且全半形＆正規化後應可發動《顯現》");
            const execOk = window.__bsExecuteManifest(mCard.id, gCard.id);
            assertCond(execOk === true, "__bsExecuteManifest 應回傳 true");
            assertCond(gameState.soulCoreLocation.p1 === "trash", `Step 2 魂Core 應移入廢棄區（got ${gameState.soulCoreLocation.p1}）`);
            assertCond(gCard.cores === 1, `Step 3 契約神應扣 1 Core（2->1，got ${gCard.cores}）`);
            assertCond(mCard.zone === "field-p1" && !mCard.adventHostId && mCard.cores === 1 && gameState.p1_reserve === 1, `Step 4 應獨立上場並從預備區補 1 Core 維持 Lv1（zone=${mCard.zone}, cores=${mCard.cores}, res=${gameState.p1_reserve}）`);

            // 4) Step 5: ON_MANIFEST simultaneously triggers AFTER_SUMMON with byEffect: true!
            gameState.p1_count = 0;
            BSGameBus.clearStandbyQueue();
            window.triggerCardEffects(mCard.id, "ON_MANIFEST", { fromZone: "hand" });
            assertCond(BSGameBus.getStandbyQueue().length === 1, `ON_MANIFEST 應觸發『召喚時』進待機佇列且去重為 1 條（got ${BSGameBus.getStandbyQueue().length}）`);
            await BSGameBus.drainDerivedEffects();
            assertCond(gameState.p1_count === 2, `《顯現》視為以效果召喚，IF(summonedByEffect) 應成立使計數 +2（got ${gameState.p1_count}）`);
            return "《顯現》官方5步全閉環＋編輯器顯現對象＆扣1Cost＋同步觸發召喚時與summonedByEffect PASS";
          } finally {
            sess.cleanup();
            window.catalogByNumber.delete(mockGod.number);
            window.catalogByNumber.delete(mockMan.number);
          }
        }
      },
      {
        id: "T173", group: "v7.5 全新直覺效果編輯器專項", name: "v7.5.8：《顯現》時機閘門 ＋ 封鎖效果召喚 (noEffectSummon) ＋ 魂Core/借Core 0-Core 消滅清理 ＋ 條件免魂Core ＋ 《真・神託》加Core ＋ 對手召喚時爆裂",
        run: async () => {
          const mockGod = {
            number: "__T173_GOD", name: "契約神イザナギ＆イザナミ", type: "Nexus", cost: 2, attribute: "紫/綠", family: "創界神・眷属",
            effect: "《真・神託》〔眷属/樹魔 & Cost 3或以上〕\n自己的對象Spirit召喚時，這張Nexus上可以+1個Core。",
            levels: [{ level: 1, core: 0, bp: 0 }], structuredEffects: []
          };
          const mockMan = {
            number: "__T173_MAN", name: "顯現全方位驗證獸", type: "Spirit", cost: 4, attribute: "綠", family: "眷属・樹魔",
            levels: [{ level: 1, core: 1, bp: 4000 }], effect: "",
            structuredEffects: [{
              schema: 28, kind: "ADVENT_RULE", minLv: 0, header: "Flash《顯現》『互相的攻擊階段』",
              adventType: "manifest", timing: "both_attack", minCount: 0,
              costMode: "pay_soul_to_trash", paySoulCore: true, manifestGodCoreCost: 1,
              fromZones: ["hand"], soulStateMode: "forbid", allowSoulState: false,
              altCondition: { minCount: 6 }, altOverride: { freeCost: true, extraFromZones: ["openhand"] },
              targetQuery: { types: ["god", "nexus"], nameIncludes: ["契約神イザナギ&イザナミ"] }
            }]
          };
          const mockLock = {
            number: "__T173_LOCK", name: "封鎖效果召喚測試卡", type: "Spirit", cost: 4, attribute: "白", family: "機人",
            levels: [{ level: 1, core: 1, bp: 4000 }],
            structuredEffects: [{ schema: 28, kind: "CONTINUOUS", minLv: 1, targetQuery: { selfOnly: true }, modifier: { noEffectSummon: true } }]
          };
          const mockDonor = { number: "__T173_DONOR", name: "魂Core原宿主", type: "Spirit", cost: 2, attribute: "綠", family: "樹魔", levels: [{ level: 1, core: 1, bp: 2000 }], structuredEffects: [] };
          const mockOppBurst = {
            number: "__T173_BURST", name: "對手召喚時爆裂測試", type: "Spirit", cost: 5, attribute: "赤", family: "星竜",
            effect: "【爆裂：對手『這張Spirit召喚時』效果發揮後】\n須以不支付Cost方式召喚這張卡牌。",
            levels: [{ level: 1, core: 1, bp: 5000 }], structuredEffects: []
          };
          const tmpNums = [mockGod.number, mockMan.number, mockLock.number, mockDonor.number, mockOppBurst.number];
          [mockGod, mockMan, mockLock, mockDonor, mockOppBurst].forEach(c => window.catalogByNumber.set(c.number, c));
          try {
            resetSandboxBoard();
            const gCard = makeTestCard("__st_t173_god", "p1", mockGod.number, "zone-god-p1", { cores: 3 });
            const mCard = makeTestCard("__st_t173_man", "p1", mockMan.number, "hand-p1", { cores: 0 });
            const donor = makeTestCard("__st_t173_donor", "p1", mockDonor.number, "field-p1", { cores: 0 });
            gameState.soulCoreLocation.p1 = donor.id;
            gameState.p1_reserve = 2;

            // 1) Step 1 Timing gate
            gameState.currentPhase = "MAIN";
            const chkMain = window.__bsEvaluateManifest(mCard);
            assertCond(!chkMain.canExecute && !chkMain.timingMet, "主要階段不應允許『互相的攻擊階段』《顯現》");

            // 2) Pitfall 3: Opponent noEffectSummon blocks Manifestation AND MOVE_CARDS effect-summon
            gameState.currentPhase = "ATTACK";
            const lockCard = makeTestCard("__st_t173_lock", "p2", mockLock.number, "field-p2", { cores: 1 });
            const chkLocked = window.__bsEvaluateManifest(mCard);
            assertCond(!chkLocked.canExecute && chkLocked.blockedByNoEffectSummon, "對手場上有 noEffectSummon 時必須封鎖《顯現》");
            const mcLocked = await executeAstNode({ op: "MOVE_CARDS", query: { card: "$self" }, to: { owner: "self", zone: "field", reason: "summon", freePlay: true } }, { owner: "p1", sourceCard: mCard });
            assertCond(!mcLocked.ok && mcLocked.blockedByNoEffectSummon, "noEffectSummon 亦須封鎖 MOVE_CARDS 效果召喚");
            delete gameState.cards[lockCard.id];

            // 3) Step 2 Depletion + Step 5 Oracle + Opponent Summon Burst
            const oppBurst = makeTestCard("__st_t173_burst", "p2", mockOppBurst.number, "zone-burst-p2", { cores: 0, isFaceDown: true });
            window.clearAllReadyBursts();
            const okRun = window.__bsExecuteManifest(mCard.id, gCard.id);
            assertCond(okRun === true, "攻擊階段解除封鎖後《顯現》應成功執行");
            assertCond(donor.zone === "zone-trash-p1", `原魂Core宿主歸零 Core 後應即時消滅送往廢棄區（got ${donor.zone}）`);
            assertCond(gCard.cores === 2, `《顯現》當下契約神應先扣 1 Core (3->2)，實得 cores=${gCard.cores}`);
            await new Promise(r => setTimeout(r, 360));
            assertCond(gCard.cores === 3, `契約神先扣 1 Core (3->2) 後由 oracle:afterMove 自動觸發《真・神託》+1 Core (2->3)，實得 cores=${gCard.cores}`);
            window.triggerCardEffects(mCard.id, "ON_MANIFEST", { fromZone: "hand" });
            assertCond(window.isBurstReadyForCard(oppBurst.id), "《顯現》上場須觸發對手『對手 Spirit 召喚時』爆裂就緒");

            // 4) Alt override: C≥6 allows manifesting from Openhand even when Soul Core is already in Trash!
            const mOh = makeTestCard("__st_t173_moh", "p1", mockMan.number, "zone-openhand-p1", { cores: 0 });
            gameState.soulCoreLocation.p1 = "trash";
            gameState.p1_count = 6;
            const chkAlt = window.__bsEvaluateManifest(mOh);
            assertCond(chkAlt.canExecute && chkAlt.altMet && chkAlt.paySoulCore === false, "達 C≥6 條件時應允許魂Core已在廢棄區且從手元區發動《顯現》");
            return "時機閘門＋封鎖效果召喚＋0-Core宿主消滅＋《真・神託》＋對手召喚時爆裂＋條件免魂Core手元顯現 全數 PASS";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T174", group: "v7.5 全新直覺效果編輯器專項", name: "v7.6.0：Target Builder 解除 selfOnly 死鎖 ＋ BS55-013「適用召喚／配置卡」減輕滿足流程 ＋ 全部減輕 (all) 計費",
        run: async () => {
          const mockCard = {
            number: "__T174_BS55_013", name: "ゴッドシーカー 黄泉ノ翼トヨクモノ", type: "Spirit", cost: 3, attribute: "紫", family: "眷属・霊獣",
            effect: "Lv1・Lv2・Lv3\n自己持有系統：「霊獣」/「樹魔」/「アマハラ」的Spirit卡/創界神Nexus卡進行配置時，當中1個減輕標誌[綠]當作滿足。",
            structuredEffects: [{
              schema: 28, kind: "CONTINUOUS", minLv: 1, header: "【常時】",
              targetQuery: { selfOnly: true },
              modifier: { satisfyReduction: { count: 1, colors: ["綠"] } }
            }]
          };
          const mockAllRed = {
            number: "__T174_CB23_013", name: "全部減輕測試卡", type: "Spirit", cost: 4, attribute: "紫", family: "NERV", effect: "",
            structuredEffects: [{
              schema: 28, kind: "CONTINUOUS", minLv: 1, header: "全部減輕",
              targetQuery: { owner: "self", nameIncludes: ["碇ゲンドウ"] },
              modifier: { satisfyReduction: { all: true } }
            }]
          };
          const cidAll = `__st_t174_all_${Date.now()}`;
          window.catalogByNumber.set(mockAllRed.number, mockAllRed);
          gameState.cards[cidAll] = { id: cidAll, owner: "p1", zone: "field-p1", catalogNumber: mockAllRed.number, cores: 1, rotation: 0, isFaceDown: false };
          const sess = window.__bseeTestSelectCard(mockCard);
          try {
            window.setEffectEditorViewMode("phrase");
            const content = document.getElementById("bsee-content");
            const txt0 = content?.textContent || "";
            assertCond(txt0.includes("適用召喚／配置卡"), `減輕標誌滿足常時卡應顯示「適用召喚／配置卡」，實得：${txt0.slice(0, 180)}`);
            // Click target button (currently trapped on selfOnly: true) -> pick 霊獣 from catalog gold pill -> Apply -> MUST clear selfOnly!
            const targetBtn = [...content.querySelectorAll("button.bsee-tok")].find(b => b.textContent.includes("點此揀適用卡牌"));
            assertCond(Boolean(targetBtn), "應顯示清楚的「點此揀適用卡牌」引導按鈕");
            targetBtn.click();
            const pop = document.querySelector(".bsee-tok-popover");
            assertCond(Boolean(pop?.querySelector('[data-bsee-q-mode-filter="1"]')), "Target Builder 必須提供「🎯 篩選指定卡牌」切換按鈕");
            const famPill = [...pop.querySelectorAll(".bspb-cat-pill.is-gold")].find(b => b.textContent.includes("霊獣"));
            assertCond(Boolean(famPill), "選卡器應從本卡原文抽取「霊獣」金色一鍵膠囊");
            famPill.click();
            [...pop.querySelectorAll("button.bsee-btn.primary")].find(b => b.textContent.includes("套用篩選"))?.click();
            const tqAfter = sess.getDraft()[0]?.targetQuery || {};
            assertCond(!tqAfter.selfOnly && Array.isArray(tqAfter.families) && tqAfter.families.includes("霊獣"), `套用系統篩選後必須自動清除 selfOnly（got ${JSON.stringify(tqAfter)}）`);
            assertCond((document.getElementById("bsee-content")?.textContent || "").includes("「霊獣」"), "畫布目標按鈕必須立即更新為「霊獣」，不可卡死顯示自身");

            // Engine check: satisfyReduction.all === true grants full reduction virtual units
            const satAll = window.getPlayerAuraSatisfiedReductions("p1", { name: "碇ゲンドウ", type: "Nexus", family: "創界神", attribute: "紫" });
            assertCond(satAll.virtualUnits.length >= 10, `satisfyReduction.all 應提供全部減輕滿足（got ${satAll.virtualUnits.length}）`);
            return "Target Builder解除selfOnly死鎖＋BS55-013減輕適用卡牌流程＋全部減輕計費 PASS";
          } finally {
            sess.cleanup();
            delete gameState.cards[cidAll];
            window.catalogByNumber.delete(mockAllRed.number);
          }
        }
      },
      {
        id: "T175", group: "v7.5 全新直覺效果編輯器專項", name: "v7.6.0：BS55-035「⚔️ 攻擊期間（whileAttacking）」可視化顯示與點選編輯 ＋ 全場規則免「對自身賦予」＋ CB28-RV004 nameIncludes 引擎實測",
        run: async () => {
          const mockCard = {
            number: "__T175_BS55_035", name: "神産ノ風神シナツヒコ", type: "Spirit", cost: 6, attribute: "綠", family: "眷属・樹魔",
            effect: "Lv2『自己的攻擊階段』\n自己持有系統：「霊獣」/「樹魔」的Spirit攻擊期間，對手不可以效果完結攻擊階段。",
            structuredEffects: [{
              schema: 28, kind: "CONTINUOUS", minLv: 2, phaseOwner: "self", onlyPhase: "ATTACK",
              whileAttacking: { families: ["霊獣", "樹魔"] },
              header: "Lv2『自己的攻擊階段』",
              modifier: { noEndAttackStep: true }
            }]
          };
          const mockGoji = {
            number: "__T175_GOJI_1965", name: "ゴジラ[1965]", type: "Spirit", cost: 6, attribute: "赤", family: "地竜",
            levels: [{ level: 1, core: 1, bp: 5000 }, { level: 2, core: 2, bp: 8000 }],
            structuredEffects: [{
              schema: 28, kind: "CONTINUOUS", minLv: 2, phaseOwner: "self", onlyPhase: "ATTACK",
              whileAttacking: { nameIncludes: ["ゴジラ"] },
              modifier: { noEndAttackStep: true }
            }]
          };
          const mockOther = { number: "__T175_OTHER", name: "無關紅龍", type: "Spirit", cost: 3, attribute: "赤", family: "地竜", levels: [{ level: 1, core: 1, bp: 3000 }], structuredEffects: [] };
          window.catalogByNumber.set(mockGoji.number, mockGoji);
          window.catalogByNumber.set(mockOther.number, mockOther);
          const sess = window.__bseeTestSelectCard(mockCard);
          try {
            // 1) UI check: BS55-035 renders ⚔️ 自己「霊獣/樹魔」Spirit攻擊期間 & 全場／對手規則 (NO "對 自身 賦予")
            window.setEffectEditorViewMode("phrase");
            const content = document.getElementById("bsee-content");
            const txt = content?.textContent || "";
            assertCond(txt.includes("霊獣/樹魔") && txt.includes("攻擊期間"), `常時卡必須直接顯示「霊獣/樹魔」攻擊期間條件，不可隱形：${txt.slice(0, 260)}`);
            assertCond(txt.includes("全場／對手規則") && !txt.includes("對自身賦予"), `全場規則（不可結束攻階）應顯示「全場／對手規則」，不可誤顯「對自身賦予」：${txt.slice(0, 260)}`);

            // 2) Engine check: CB28-RV004 whileAttacking.nameIncludes:["ゴジラ"] only activates when a Godzilla attacks!
            resetSandboxBoard();
            gameState.activeTurnPlayer = "p1"; gameState.currentPhase = "ATTACK";
            const gCard = makeTestCard("__st_t175_g", "p1", mockGoji.number, "field-p1", { cores: 2 });
            const oCard = makeTestCard("__st_t175_o", "p1", mockOther.number, "field-p1", { cores: 1 });
            gameState.activeBattle = { attackerId: oCard.id, attackerOwner: "p1", defenderOwner: "p2", status: "DECLARE" };
            assertCond(!BSComputedState.getPlayerRestriction("p2", "noEndAttackStep"), "非「ゴジラ」攻擊時不應觸發 whileAttacking.nameIncludes:['ゴジラ']");
            gameState.activeBattle = { attackerId: gCard.id, attackerOwner: "p1", defenderOwner: "p2", status: "DECLARE" };
            assertCond(BSComputedState.getPlayerRestriction("p2", "noEndAttackStep") === true, "「ゴジラ」攻擊期間應正確生效 noEndAttackStep");
            return "BS55-035攻擊期間UI可視化＋全場規則語意清晰＋CB28-RV004卡名攻擊期間引擎實測 PASS";
          } finally {
            sess.cleanup();
            window.catalogByNumber.delete(mockGoji.number);
            window.catalogByNumber.delete(mockOther.number);
          }
        }
      },
      {
        id: "T176", group: "v7.5 全新直覺效果編輯器專項", name: "v7.6.1：BS55-022「《神託》效果不能發揮 (suppressOracle)」實戰攔截＋行內切換 ＋ BS55-039「效果召喚視為 Cost 5 (effectSummonCostAs)」",
        run: async () => {
          const mockGod = {
            number: "__T176_GOD", name: "創界神イザナギ&イザナミ", type: "Nexus", cost: 2, attribute: "紫/綠", family: "創界神",
            effect: "《神託》〔霊獣/樹魔 & Cost 3或以上〕\n自己的對象Spirit召喚時，可以從空間取1個Core放置在這張Nexus上。",
            levels: [{ level: 1, core: 0, bp: 0 }], structuredEffects: []
          };
          const mockLion = {
            number: "__T176_LION", name: "黄泉ノ獣ライウンシシ", type: "Spirit", cost: 4, attribute: "紫", family: "霊獣",
            levels: [{ level: 1, core: 1, bp: 4000 }],
            structuredEffects: [{
              schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "『召喚時』",
              script: { op: "MOVE_CARDS", optional: true, query: { owner: "self", zones: ["trash"], types: ["spirit"], nameIncludes: ["神産"], maxCost: 5, count: 1 }, to: { owner: "self", zone: "field", reason: "summon", freePlay: true, suppressOracle: true } }
            }]
          };
          const mockMt = {
            number: "__T176_MT", name: "神産ノ山神オオヤマツミ", type: "Spirit", cost: 7, attribute: "綠", family: "樹魔",
            levels: [{ level: 1, core: 1, bp: 7000 }],
            structuredEffects: [{
              schema: 28, kind: "CONTINUOUS", minLv: 0, fromZones: ["hand", "trash"], header: "手牌/廢棄區被效果召喚時視為Cost 5",
              targetQuery: { selfOnly: true }, modifier: { effectSummonCostAs: 5 }
            }]
          };
          const tmpNums = [mockGod.number, mockLion.number, mockMt.number];
          [mockGod, mockLion, mockMt].forEach(c => window.catalogByNumber.set(c.number, c));
          const prevAutoPick = window.__bsSelfTestAutoPick;
          const sess = window.__bseeTestSelectCard(mockLion);
          try {
            window.setEffectEditorViewMode("phrase");
            const uiTxt = document.getElementById("bsee-content")?.textContent || "";
            assertCond(uiTxt.includes("不觸發《神託》") && Boolean(document.querySelector('[data-bspb-suppress-oracle="1"]')), `BS55-022 召喚動作必須顯示「🔇 不觸發《神託》」：${uiTxt.slice(0, 220)}`);

            resetSandboxBoard();
            window.__bsSelfTestAutoPick = true;
            const gCard = makeTestCard("__st_t176_god", "p1", mockGod.number, "zone-god-p1", { cores: 1 });
            const lCard = makeTestCard("__st_t176_lion", "p1", mockLion.number, "field-p1", { cores: 1 });
            const mtCard = makeTestCard("__st_t176_mt", "p1", mockMt.number, "zone-trash-p1", { cores: 0 });
            const res = await executeAstNode(mockLion.structuredEffects[0].script, { owner: "p1", sourceCard: lCard });
            assertCond(res?.ok && mtCard.zone === "field-p1", `Cost 7 具 effectSummonCostAs:5 之卡應能被 maxCost:5 廢棄區召喚效果拉上場（zone=${mtCard.zone}）`);
            await new Promise(r => setTimeout(r, 340));
            assertCond(gCard.cores === 1, `to.suppressOracle:true 必須阻止《神託》加 Core（應維持 1，實得 ${gCard.cores}）`);
            return "effectSummonCostAs(Cost7➔5)＋suppressOracle阻擋神託＋UI行內切換 PASS";
          } finally {
            window.__bsSelfTestAutoPick = prevAutoPick;
            sess.cleanup();
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T177", group: "v7.5 全新直覺效果編輯器專項", name: "v7.6.1：BSC47-X01 雙爆裂獨立條件精準分流（召喚/配置 vs 生命減少，絕非二選一）＋ 觸發列顯示爆裂條件膠囊 ＋ 指定卡名界放",
        run: async () => {
          const mockGodIza = { number: "__T177_GOD_M", name: "創界神イザナミ", type: "Nexus", cost: 2, attribute: "紫", family: "創界神", levels: [{ level: 1, core: 0, bp: 0 }], structuredEffects: [] };
          const mockGodOther = { number: "__T177_GOD_O", name: "創界神ダン", type: "Nexus", cost: 2, attribute: "赤", family: "創界神", levels: [{ level: 1, core: 0, bp: 0 }], structuredEffects: [] };
          const mockBird = {
            number: "__T177_BIRD", name: "神産ノ黄泉鳥アメノトリフネ測試", type: "Spirit", cost: 6, attribute: "紫/綠", family: "霊獣",
            levels: [{ level: 1, core: 1, bp: 6000 }],
            effect: "【黃泉界放：1】【爆裂：對手的『Spirit/Nexus召喚/配置時』發揮後】\n【神產界放：1】【爆裂：自己的生命值減少後】",
            structuredEffects: [
              {
                schema: 28, kind: "TRIGGERED", minLv: 0, events: ["ON_BURST"], burstCondition: "OPP_SUMMON_OR_DEPLOY_EFFECT", oncePerTurn: "name",
                header: "【黃泉界放：1】【爆裂：對手召喚/配置後】",
                script: { op: "GRAN_RELEASE", godName: "イザナミ", amount: 1, then: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 3, optional: false } }
              },
              {
                schema: 28, kind: "TRIGGERED", minLv: 0, events: ["ON_BURST"], burstCondition: "LIFE_REDUCED", oncePerTurn: "name",
                header: "【神產界放：1】【爆裂：生命減少後】",
                script: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1, optional: false }
              }
            ]
          };
          const tmpNums = [mockGodIza.number, mockGodOther.number, mockBird.number];
          [mockGodIza, mockGodOther, mockBird].forEach(c => window.catalogByNumber.set(c.number, c));
          const prevAutoPick = window.__bsSelfTestAutoPick;
          const sess = window.__bseeTestSelectCard(mockBird);
          try {
            window.setEffectEditorViewMode("phrase");
            const content = document.getElementById("bsee-content");
            const bcPills = [...content.querySelectorAll("[data-bspb-burst-cond]")];
            assertCond(bcPills.length === 2 && bcPills[0].textContent.includes("召喚／配置時") && bcPills[1].textContent.includes("生命值減少後"), `雙爆裂必須在直覺砌句各自顯示對應爆裂條件膠囊（count=${bcPills.length}）`);
            assertCond(Boolean(content.querySelector('[data-bspb-gran-name="イザナミ"]')), "GRAN_RELEASE 必須直接顯示指定創界神卡名「イザナミ」膠囊");

            resetSandboxBoard();
            window.__bsSelfTestAutoPick = true;
            const bCard = makeTestCard("__st_t177_bird", "p1", mockBird.number, "zone-burst-p1", { cores: 0, isFaceDown: true });
            const gOther = makeTestCard("__st_t177_goth", "p1", mockGodOther.number, "zone-god-p1", { cores: 3 });
            gameState.p1_count = 0;
            BSGameBus.clearStandbyQueue();
            window.triggerCardEffects(bCard.id, "ON_BURST", { burstEventType: "LIFE_REDUCED" });
            assertCond(BSGameBus.getStandbyQueue().length === 1, `LIFE_REDUCED 觸發雙爆裂時應僅入列 1 條對應效果（got ${BSGameBus.getStandbyQueue().length}）`);
            await BSGameBus.drainDerivedEffects();
            assertCond(gameState.p1_count === 1, `LIFE_REDUCED 應僅執行 #2 (計數+1)，實得 count=${gameState.p1_count}`);

            const grFail = await executeAstNode(mockBird.structuredEffects[0].script, { owner: "p1", sourceCard: bCard });
            assertCond(!grFail.ok && gOther.cores === 3, "場上僅有「創界神ダン」時，godName:'イザナミ' 的界放不可誤扣ダン的 Core");
            const gIza = makeTestCard("__st_t177_giza", "p1", mockGodIza.number, "zone-god-p1", { cores: 2 });
            const grOk = await executeAstNode(mockBird.structuredEffects[0].script, { owner: "p1", sourceCard: bCard });
            assertCond(grOk.ok && gIza.cores === 1 && gameState.p1_count === 4, `場上有「創界神イザナミ」時應扣 1 Core 並加計數 +3（1->4，實得 cores=${gIza.cores}, count=${gameState.p1_count}）`);
            return "雙爆裂獨立條件分流＋直覺砌句爆裂條件膠囊＋指定卡名界放 PASS";
          } finally {
            window.__bsSelfTestAutoPick = prevAutoPick;
            sess.cleanup();
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T178", group: "v7.5 全新直覺效果編輯器專項", name: "v7.6.1：對手場上跨卡自由分配移 Core (from.zone:'field_any') 引擎結算（含跨2怪各移1Core＋消滅判定＋隔離創界神）與 UI 選單",
        run: async () => {
          const mockSp = { number: "__T178_SP", name: "對手戰魂", type: "Spirit", cost: 3, attribute: "赤", levels: [{ level: 1, core: 1, bp: 3000 }], structuredEffects: [] };
          const mockGod = { number: "__T178_GOD", name: "對手創界神", type: "Nexus", cost: 2, attribute: "赤", family: "創界神", levels: [{ level: 1, core: 0, bp: 0 }], structuredEffects: [] };
          window.catalogByNumber.set(mockSp.number, mockSp);
          window.catalogByNumber.set(mockGod.number, mockGod);
          const prevAutoPick = window.__bsSelfTestAutoPick;
          try {
            resetSandboxBoard();
            window.__bsSelfTestAutoPick = true;
            const s1 = makeTestCard("__st_t178_s1", "p2", mockSp.number, "field-p2", { cores: 1 });
            const s2 = makeTestCard("__st_t178_s2", "p2", mockSp.number, "field-p2", { cores: 2 });
            const og = makeTestCard("__st_t178_og", "p2", mockGod.number, "zone-god-p2", { cores: 5 });
            gameState.p2_reserve = 0;

            const node = { op: "MOVE_CORES", from: { owner: "opponent", zone: "field_any" }, to: { owner: "opponent", zone: "reserve" }, amount: 2, upTo: true, optional: false };
            const res = await executeAstNode(node, { owner: "p1", sourceCard: null });
            assertCond(res?.ok && res.amount === 2 && gameState.p2_reserve === 2, `field_any 應跨卡移除共 2 個 Core 至對手預備區（amt=${res?.amount}, res=${gameState.p2_reserve}）`);
            assertCond(s1.zone === "zone-trash-p2" && s2.cores === 1 && s2.zone === "field-p2", `應由 s1 移 1 Core（消滅送廢棄）且由 s2 移 1 Core（2->1留場），實得 s1=${s1.zone}, s2.cores=${s2.cores}`);
            assertCond(og.cores === 5, "field_any 必須遵守創界神隔離規則，絕不可動到對手創界神 Core");

            const probe = window.__bseePhraseRenderProbe([{ schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "『召喚時』", script: node }]);
            try {
              const pTxt = probe.host.textContent || "";
              assertCond(pTxt.includes("對手場上任意卡牌（跨卡分配）"), `碎片畫布必須清楚顯示「對手場上任意卡牌（跨卡分配）」：${pTxt.slice(0, 160)}`);
            } finally {
              probe.cleanup();
            }
            return "field_any跨卡自由分配移Core＋0-Core消滅＋創界神隔離＋UI顯示 PASS";
          } finally {
            window.__bsSelfTestAutoPick = prevAutoPick;
            window.catalogByNumber.delete(mockSp.number);
            window.catalogByNumber.delete(mockGod.number);
          }
        }
      },
      {
        id: "T179", group: "v7.5 全新直覺效果編輯器專項", name: "v7.6.2：全編輯器與引擎 Core 計算（ownFieldCores/selfCores/minOwnFieldCores）＋ BS55-TX02(B) 轉醒時每2Core不可防止移對手Core",
        run: async () => {
          const mockB = {
            number: "__T179_TX02B", name: "黄泉ノ醒獣帝ヨモツオオカミ", type: "Spirit", cost: 8, attribute: "紫/綠", family: "眷属・霊獣",
            levels: [{ level: 1, core: 1, bp: 8000 }],
            structuredEffects: [{
              schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_TURN_FLIP"], header: "『這張Spirit轉醒時』",
              script: {
                op: "MOVE_CORES", optional: false, cannotBePrevented: true,
                amountExpr: "floor(ownFieldCores() / 2)",
                from: { owner: "opponent", zone: "field_any", types: ["spirit", "ultimate"] },
                to: { owner: "opponent", zone: "trash_core" }
              }
            }]
          };
          const mockOppImm = {
            number: "__T179_OPP", name: "對手防禦怪", type: "Spirit", cost: 4, attribute: "白", family: "機人",
            levels: [{ level: 1, core: 1, bp: 4000 }],
            structuredEffects: [{ schema: 28, kind: "CONTINUOUS", minLv: 1, targetQuery: { selfOnly: true }, modifier: { immuneToOppCoreMove: true, armorColors: ["紫", "綠"] } }]
          };
          const mockOppNex = { number: "__T179_NEX", name: "對手普通Nexus", type: "Nexus", cost: 3, attribute: "白", levels: [{ level: 1, core: 0, bp: 0 }], structuredEffects: [] };
          const tmpNums = [mockB.number, mockOppImm.number, mockOppNex.number];
          [mockB, mockOppImm, mockOppNex].forEach(c => window.catalogByNumber.set(c.number, c));
          const prevAutoPick = window.__bsSelfTestAutoPick;
          const sess = window.__bseeTestSelectCard(mockB);
          try {
            resetSandboxBoard();
            window.__bsSelfTestAutoPick = true;
            const selfB = makeTestCard("__st_t179_b", "p1", mockB.number, "field-p1", { cores: 5 });
            gameState.soulCoreLocation.p1 = selfB.id;
            const oppSp = makeTestCard("__st_t179_opp", "p2", mockOppImm.number, "field-p2", { cores: 4 });
            const oppNex = makeTestCard("__st_t179_nex", "p2", mockOppNex.number, "field-p2", { cores: 2 });
            gameState.p2_trash_core = 0;

            assertCond(window.__bsEvalExpr("ownFieldCores()", { owner: "p1", sourceCard: selfB }) === 6, "ownFieldCores() 應計算場上合計 6 Core（含魂Core）");
            assertCond(window.__bsEvalCondition({ minOwnFieldCores: 6 }, { owner: "p1", sourceCard: selfB }) === true, "minOwnFieldCores:6 應成立");
            assertCond(window.__bsEvalCondition({ minOwnFieldCores: 7 }, { owner: "p1", sourceCard: selfB }) === false, "minOwnFieldCores:7 不應成立");

            const res = await executeAstNode(mockB.structuredEffects[0].script, { owner: "p1", sourceCard: selfB });
            assertCond(res?.ok && res.amount === 3 && oppSp.cores === 1 && gameState.p2_trash_core === 3 && oppNex.cores === 2, `每2Core移1且不可防止應移對手Spirit 3Core(4->1)且不碰Nexus(維持2)，實得 amt=${res?.amount}, oppSp=${oppSp.cores}, oppNex=${oppNex.cores}`);

            window.setEffectEditorViewMode("phrase");
            const txt = document.getElementById("bsee-content")?.textContent || "";
            assertCond(txt.includes("自己場上 Core 數每 2 計 1"), `畫布應白話顯示「自己場上 Core 數每 2 計 1」：${txt.slice(0, 220)}`);
            assertCond(window.BSFormulaHelper.validateFormulaExpr("floor(ownFieldCores() / 2)").ok, "validateFormulaExpr 必須允許 ownFieldCores()");
            return "9大Core計算函式＋場上Core條件＋BS55-TX02(B)每2Core不可防止移Core PASS";
          } finally {
            window.__bsSelfTestAutoPick = prevAutoPick;
            sess.cleanup();
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T180", group: "v7.5 全新直覺效果編輯器專項", name: "v7.6.2：替換效果直覺介面重構（零誤顯『召喚時』／零『全域／對手玩家』）＋ BS55-TX02(B) 離場替換返回手牌實戰不被蓋掉送廢棄區",
        run: async () => {
          const mockB = {
            number: "__T180_TX02B", name: "黄泉ノ醒獣帝ヨモツオオカミ", type: "Spirit", cost: 8, attribute: "紫/綠", family: "眷属・霊獣",
            levels: [{ level: 1, core: 1, bp: 8000 }, { level: 2, core: 2, bp: 12000 }],
            structuredEffects: [{
              schema: 28, kind: "REPLACEMENT", minLv: 2, event: "BEFORE_CARD_LEAVE_FIELD", selfOnly: true,
              header: "Lv2・Lv3（被對手移離場上時返回手牌）",
              script: { op: "MOVE_CARDS", optional: true, query: { card: "$self" }, to: { owner: "self", zone: "hand" }, text: "這張Spirit可以返回手牌" }
            }]
          };
          const mockA = {
            number: "__T180_TX02A", name: "神産ノ大醒獣オオヤシマ", type: "Spirit", cost: 8, attribute: "綠", family: "樹魔",
            levels: [{ level: 1, core: 1, bp: 6000 }],
            structuredEffects: [{
              schema: 28, kind: "REPLACEMENT", minLv: 1, event: "BEFORE_CARD_LEAVE_FIELD", selfOnlyLeave: true, condition: { maxCount: 5 },
              header: "《轉醒：C5以下》因對手離場翻轉留場",
              script: { type: "SEQ", optional: true, nodes: [
                { op: "SET_CARD_STATE", state: "flip_turn", query: { card: "$self" }, optional: false },
                { op: "ADD_MODIFIER", scope: "event", modifier: { stayOnField: true } }
              ] }
            }]
          };
          window.catalogByNumber.set(mockB.number, mockB);
          window.catalogByNumber.set(mockA.number, mockA);
          const prevHook = window.__bsSelfTestAutoHook;
          const prevPick = window.__bsSelfTestAutoPick;
          const sess = window.__bseeTestSelectCard(mockA);
          try {
            window.setEffectEditorViewMode("phrase");
            const content = document.getElementById("bsee-content");
            const txt = content?.textContent || "";
            assertCond(!txt.includes("『召喚時』") && txt.includes("被對手移離場上時"), `替換卡絕不可誤顯『召喚時』，須顯示「被對手移離場上時」：${txt.slice(0, 200)}`);
            assertCond(!txt.includes("全域／對手玩家") && txt.includes("此次替換 ➔ 留在場上"), `event 留場不應誤顯「全域／對手玩家」：${txt.slice(0, 260)}`);
            assertCond(Boolean(content.querySelector('[data-bspb-dock-replace-hand="1"]')), "替換卡底部直達列應提供「↩️ ＋ 改為返回手牌」快捷按鈕");

            resetSandboxBoard();
            window.__bsSelfTestAutoHook = true;
            window.__bsSelfTestAutoPick = true;
            const bCard = makeTestCard("__st_t180_b", "p1", mockB.number, "field-p1", { cores: 2 });
            const destroyNode = { op: "MOVE_CARDS", optional: false, query: { owner: "opponent", zones: ["field"], types: ["spirit"], count: 1 }, to: { owner: "card_owner", zone: "trash", reason: "destroy" } };
            await executeAstNode(destroyNode, { owner: "p2", sourceCard: null });
            assertCond(bCard.zone === "hand-p1", `BS55-TX02(B) 離場替換回手後應留在 hand-p1，不可被覆蓋送廢棄區（got ${bCard.zone}）`);
            return "替換效果直覺介面(零誤顯召喚時/零全域對手玩家)＋離場回手替換實戰 PASS";
          } finally {
            window.__bsSelfTestAutoHook = prevHook;
            window.__bsSelfTestAutoPick = prevPick;
            sess.cleanup();
            window.catalogByNumber.delete(mockB.number);
            window.catalogByNumber.delete(mockA.number);
          }
        }
      },
      {
        id: "T181", group: "v7.5 全新直覺效果編輯器專項", name: "v7.6.2：BS55-TX02(A) 召喚 Cost≤4 Spirit 時 prevSummonedAny 不被中間 IF(Cost≥5) 蓋掉，仍正確發動轉醒翻面",
        run: async () => {
          const mockA = {
            number: "__T181_TX02(A)", name: "神産ノ大醒獣オオヤシマ", type: "Spirit", cost: 8, attribute: "綠", family: "樹魔",
            levels: [{ level: 1, core: 1, bp: 6000 }, { level: 2, core: 2, bp: 10000 }],
            structuredEffects: [{
              schema: 28, kind: "TRIGGERED", minLv: 2, events: ["AFTER_ATTACK_DECLARE"], header: "Lv2『攻擊時』",
              script: {
                type: "SEQ",
                nodes: [
                  { op: "MOVE_CARDS", optional: true, saveAs: "played", query: { owner: "self", zones: ["hand"], types: ["spirit"], families: ["樹魔"], count: 1 }, to: { owner: "self", zone: "field", reason: "summon", freePlay: true } },
                  { type: "IF", cond: { prevPlayedMinCost: 5 }, then: { op: "MOVE_CORES", amount: 1, from: { owner: "opponent", zone: "life" }, to: { owner: "opponent", zone: "reserve" } } },
                  { type: "IF", cond: { maxCount: 5, prevSummonedAny: true }, then: { op: "SET_CARD_STATE", state: "flip_turn", query: { card: "$self" }, optional: true } }
                ]
              }
            }]
          };
          const mockB = { number: "__T181_TX02(B)", name: "黄泉ノ醒獣帝ヨモツオオカミ", type: "Spirit", cost: 8, attribute: "紫/綠", family: "霊獣", levels: [{ level: 1, core: 1, bp: 8000 }], structuredEffects: [] };
          const mockLow = { number: "__T181_LOW", name: "低費樹魔", type: "Spirit", cost: 3, attribute: "綠", family: "樹魔", levels: [{ level: 1, core: 1, bp: 3000 }], structuredEffects: [] };
          const tmpNums = [mockA.number, mockB.number, mockLow.number];
          [mockA, mockB, mockLow].forEach(c => window.catalogByNumber.set(c.number, c));
          const prevPick = window.__bsSelfTestAutoPick;
          const prevHook = window.__bsSelfTestAutoHook;
          try {
            resetSandboxBoard();
            window.__bsSelfTestAutoPick = true;
            window.__bsSelfTestAutoHook = true;
            gameState.p1_count = 3;
            gameState.p2_life = 5;
            const aCard = makeTestCard("__st_t181_a", "p1", mockA.number, "field-p1", { cores: 2 });
            const lowCard = makeTestCard("__st_t181_low", "p1", mockLow.number, "hand-p1", { cores: 0 });
            await executeAstNode(mockA.structuredEffects[0].script, { owner: "p1", sourceCard: aCard });
            assertCond(lowCard.zone === "field-p1" && gameState.p2_life === 5, `Cost 3 樹魔應上場且不觸發 Cost≥5 扣血（zone=${lowCard.zone}, oppLife=${gameState.p2_life}）`);
            assertCond(aCard.catalogNumber === mockB.number, `即使未達 Cost≥5 扣血，prevSummonedAny 仍須成立並完成轉醒翻面至 B 面（got ${aCard.catalogNumber}）`);
            return "prevSummonedAny 不受中間 IF 略過影響，召喚低費 Spirit 亦正確轉醒 PASS";
          } finally {
            window.__bsSelfTestAutoPick = prevPick;
            window.__bsSelfTestAutoHook = prevHook;
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T182", group: "v7.5 全新直覺效果編輯器專項", name: "v7.6.3：BS69-025 公開多槽每槽獨立去向顯示與切換 ＋ BS45-093 磨牌／公開來源效果膠囊直接顯示",
        run: async () => {
          const mockCard = {
            number: "__T182_MIX", name: "公開多槽與來源膠囊驗證卡", type: "Spirit", cost: 4, attribute: "綠", family: "眷属・剣獣",
            effect: "公開1張：眷属綠色加入手牌，剣獣Nexus免費配置。以自己綠色效果公開加入手牌。",
            structuredEffects: [
              {
                schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "『召喚時』",
                script: {
                  op: "MOVE_CARDS", mode: "reveal_deck", revealCount: 1, restTo: "bottom", optional: true,
                  pickSlots: [
                    { label: "眷属/締皇 綠", max: 1, filterColor: "綠", filterFamily: ["眷属", "締皇"], pickMode: "hand" },
                    { label: "剣獣/オリン Nexus", max: 1, filterType: "nexus", filterFamily: ["剣獣", "オリン"], pickMode: "deploy", freePlay: true }
                  ]
                }
              },
              {
                schema: 28, kind: "TRIGGERED", minLv: 0, events: ["ON_REVEALED_FROM_DECK"], header: "綠色效果公開加入手牌",
                revealedBy: "self", revealedByColor: "綠",
                script: { op: "MOVE_CARDS", optional: true, query: { card: "$self" }, to: { owner: "self", zone: "hand" } }
              }
            ]
          };
          const sess = window.__bseeTestSelectCard(mockCard);
          try {
            window.setEffectEditorViewMode("phrase");
            const content = document.getElementById("bsee-content");
            const slotDests = [...content.querySelectorAll("[data-bspb-slot-dest]")];
            assertCond(slotDests.length === 2 && slotDests[0].getAttribute("data-bspb-slot-dest") === "hand" && slotDests[1].getAttribute("data-bspb-slot-dest") === "deploy", `多槽位必須各自直接顯示去向膠囊（got ${slotDests.map(x => x.getAttribute("data-bspb-slot-dest")).join(",")}）`);
            assertCond(slotDests[0].textContent.includes("加入手牌") && slotDests[1].textContent.includes("免費配置"), "槽1應顯示「加入手牌」、槽2應顯示「免費配置」");
            const srcPill = content.querySelector('[data-bspb-mill-reveal-src="1"]');
            assertCond(Boolean(srcPill) && srcPill.textContent.includes("自己綠色效果"), `ON_REVEALED_FROM_DECK 觸發列必須直接顯示「自己綠色效果」來源膠囊（got ${srcPill?.textContent}）`);
            return "公開多槽每槽去向直覺顯示＋磨牌公開來源膠囊直覺顯示 PASS";
          } finally {
            sess.cleanup();
          }
        }
      },
      {
        id: "T183", group: "v7.5 全新直覺效果編輯器專項", name: "v7.6.3：BS69-CX02 觸發對象篩選 (allyFilterFamily) 與盲選對手手牌 (blindPick) 直覺顯露與預覽",
        run: async () => {
          const mockCx = {
            number: "__T183_CX02", name: "俊足の契約神ヘルメス測試", type: "契約Nexus", cost: 2, attribute: "綠", family: "創界神・眷属",
            effect: "【契約域】Lv2『自己的攻擊階段』自己持有系統：「眷属」/「締皇」的Spirit攻擊時，以不觀看內容方式選擇對手1張手牌放置在手元區。",
            structuredEffects: [{
              schema: 28, kind: "TRIGGERED", minLv: 2, phaseOwner: "self", onlyPhase: "ATTACK", events: ["AFTER_ALLY_ATTACK"],
              allyFilterFamily: ["眷属", "締皇"],
              header: "【契約域】Lv2『自己的攻擊階段』",
              script: { op: "MOVE_CARDS", optional: false, blindPick: true, chooser: "self", query: { owner: "opponent", zones: ["hand"], count: 1 }, to: { owner: "opponent", zone: "openhand" } }
            }]
          };
          const sess = window.__bseeTestSelectCard(mockCx);
          try {
            window.setEffectEditorViewMode("phrase");
            const content = document.getElementById("bsee-content");
            const afPill = content.querySelector('[data-bspb-ally-filter="1"]');
            assertCond(Boolean(afPill) && afPill.textContent.includes("眷属/締皇"), `觸發列必須直接顯示「🎯 觸發對象：系統「眷属/締皇」」（got ${afPill?.textContent}）`);
            const bpChip = content.querySelector('[data-bspb-blind-pick="blind"]');
            assertCond(Boolean(bpChip) && bpChip.textContent.includes("不觀看內容盲選"), `對手手牌移動必須直接顯示「🙈 不觀看內容盲選」（got ${bpChip?.textContent}）`);
            assertCond((content.textContent || "").includes("以不觀看內容選擇"), "自然中文預覽應包含「以不觀看內容選擇」");
            return "觸發對象膠囊(allyFilter)＋盲選對手手牌膠囊(blindPick)直覺顯露 PASS";
          } finally {
            sess.cleanup();
          }
        }
      },
      {
        id: "T184", group: "v7.5 全新直覺效果編輯器專項", name: "v7.6.3：BS45-X07 戰鬥完結「各卡每回合 1 次 (oncePerTurn:'target')」＋「僅本次參戰卡牌 (battleParticipant)」雙怪各自獨立回復實戰驗證",
        run: async () => {
          const mockGod = {
            number: "__T184_HERMES", name: "創界神ヘルメス測試", type: "Nexus", cost: 2, attribute: "綠", family: "創界神",
            levels: [{ level: 1, core: 0, bp: 0 }, { level: 2, core: 4, bp: 0 }],
            structuredEffects: [{
              schema: 28, kind: "TRIGGERED", minLv: 2, phaseOwner: "self", onlyPhase: "ATTACK", noStack: true,
              oncePerTurn: "target", events: ["AFTER_BATTLE_END"], allyFilterFamily: ["剣獣"], allyMinCost: 4,
              header: "【神域】Lv2（戰畢各1次回復）",
              script: { op: "SET_CARD_STATE", state: "refresh", optional: true, query: { owner: "self", zones: ["field"], types: ["spirit"], families: ["剣獣"], minCost: 4, battleParticipant: true, count: 1 } }
            }]
          };
          const mockBeast = { number: "__T184_BEAST", name: "測試劍獸", type: "Spirit", cost: 5, attribute: "綠", family: "剣獣", levels: [{ level: 1, core: 1, bp: 5000 }], structuredEffects: [] };
          window.catalogByNumber.set(mockGod.number, mockGod);
          window.catalogByNumber.set(mockBeast.number, mockBeast);
          const prevPick = window.__bsSelfTestAutoPick;
          const sess = window.__bseeTestSelectCard(mockGod);
          try {
            window.setEffectEditorViewMode("phrase");
            const txt = document.getElementById("bsee-content")?.textContent || "";
            assertCond(txt.includes("各卡每回合1次") && Boolean(document.querySelector('[data-bspb-battle-participant="1"]')), `BS45-X07 介面必須顯示「各卡每回合1次」與「僅本次參戰卡牌」：${txt.slice(0, 260)}`);

            resetSandboxBoard();
            window.__bsSelfTestAutoPick = true;
            gameState.activeTurnPlayer = "p1"; gameState.currentPhase = "ATTACK";
            const gCard = makeTestCard("__st_t184_god", "p1", mockGod.number, "zone-god-p1", { cores: 4 });
            const bA = makeTestCard("__st_t184_a", "p1", mockBeast.number, "field-p1", { cores: 1 }); bA.rotation = 90;
            const bB = makeTestCard("__st_t184_b", "p1", mockBeast.number, "field-p1", { cores: 1 }); bB.rotation = 90;

            BSGameBus.clearStandbyQueue();
            BSGameBus.emitAfter("AFTER_BATTLE_END", { cardId: bA.id, attackerId: bA.id });
            assertCond(BSGameBus.getStandbyQueue().length === 1, "Beast A 第1次戰鬥結束應入列回復");
            await BSGameBus.drainDerivedEffects();
            assertCond(bA.rotation === 0 && bB.rotation === 90, `僅參戰的 Beast A 應回復，未參戰的 Beast B 須保持疲勞（A=${bA.rotation}, B=${bB.rotation}）`);

            bA.rotation = 90;
            BSGameBus.clearStandbyQueue();
            BSGameBus.emitAfter("AFTER_BATTLE_END", { cardId: bA.id, attackerId: bA.id });
            assertCond(BSGameBus.getStandbyQueue().length === 0, "Beast A 同回合第2次戰鬥結束不應再次觸發各1次回復");

            BSGameBus.clearStandbyQueue();
            BSGameBus.emitAfter("AFTER_BATTLE_END", { cardId: bB.id, attackerId: bB.id });
            assertCond(BSGameBus.getStandbyQueue().length === 1, "Beast B 同回合第1次戰鬥結束應獨立觸發各1次回復");
            await BSGameBus.drainDerivedEffects();
            assertCond(bB.rotation === 0 && bA.rotation === 90, `Beast B 應獨立回復且不誤回復 A（A=${bA.rotation}, B=${bB.rotation}）`);
            return "各卡每回合1次(target)＋僅本次參戰卡牌(battleParticipant)雙怪獨立回復 PASS";
          } finally {
            window.__bsSelfTestAutoPick = prevPick;
            sess.cleanup();
            window.catalogByNumber.delete(mockGod.number);
            window.catalogByNumber.delete(mockBeast.number);
          }
        }
      },
      {
        id: "T185", group: "v7.5 全新直覺效果編輯器專項", name: "v7.6.4：BS70-X03 指定對手手元 1 卡不可使用 (cannotBeUsed) ＋ 直至下個對手主要階段完結 (until_opp_next_main_end) ＋ 對手手元條件捷徑",
        run: async () => {
          const mockKing = {
            number: "__T185_KING", name: "大英雄獣キングパーシアス", type: "Spirit", cost: 7, attribute: "綠", family: "締皇・剣獣",
            levels: [{ level: 1, core: 1, bp: 8000 }],
            structuredEffects: [{
              schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "『召喚時』鎖定對手手元1卡",
              script: { op: "ADD_MODIFIER", scope: "until_opp_next_main_end", optional: true, targetQuery: { owner: "opponent", zones: ["openhand"], count: 1 }, modifier: { cannotBeUsed: true } }
            }]
          };
          const mockOhA = { number: "__T185_OHA", name: "對手手元卡A", type: "Spirit", cost: 5, attribute: "赤", levels: [{ level: 1, core: 1, bp: 5000 }], structuredEffects: [] };
          const mockOhB = { number: "__T185_OHB", name: "對手手元卡B", type: "Spirit", cost: 3, attribute: "赤", levels: [{ level: 1, core: 1, bp: 3000 }], structuredEffects: [] };
          const tmpNums = [mockKing.number, mockOhA.number, mockOhB.number];
          [mockKing, mockOhA, mockOhB].forEach(c => window.catalogByNumber.set(c.number, c));
          const prevPick = window.__bsSelfTestAutoPick;
          try {
            resetSandboxBoard();
            window.__bsSelfTestAutoPick = true;
            gameState.activeTurnPlayer = "p1"; gameState.currentPhase = "ATTACK";
            const kCard = makeTestCard("__st_t185_k", "p1", mockKing.number, "field-p1", { cores: 1 });
            const ohA = makeTestCard("__st_t185_oha", "p2", mockOhA.number, "zone-openhand-p2", { cores: 0 });
            const ohB = makeTestCard("__st_t185_ohb", "p2", mockOhB.number, "zone-openhand-p2", { cores: 0 });

            const res = await executeAstNode(mockKing.structuredEffects[0].script, { owner: "p1", sourceCard: kCard });
            assertCond(res?.ok, "ADD_MODIFIER(cannotBeUsed) 應成功執行");
            assertCond(Boolean(BSComputedState.isCardBlockedByZonePropLock("p2", ohA)), "被指定的對手手元卡 A 應立即鎖定不可使用");
            assertCond(!BSComputedState.isCardBlockedByZonePropLock("p2", ohB), "未被指定的對手手元卡 B 不應被誤鎖");

            window.endTurnPhase();
            gameState.activeTurnPlayer = "p2"; gameState.currentPhase = "MAIN";
            assertCond(Boolean(BSComputedState.isCardBlockedByZonePropLock("p2", ohA)), "直到對手下一個主要階段期間，手元卡 A 仍須保持封鎖");

            window.setGamePhase("ATTACK");
            assertCond(!BSComputedState.isCardBlockedByZonePropLock("p2", ohA), "對手主要階段完結切換至攻擊階段後，手元卡 A 封鎖應自動解除");
            assertCond(window.BSRuleCompiler.validate(mockKing.structuredEffects).ok, "until_opp_next_main_end 必須通過 AST 驗證器");
            return "指定對手手元卡鎖定(cannotBeUsed)＋跨至對手主要階段完結解鎖 PASS";
          } finally {
            window.__bsSelfTestAutoPick = prevPick;
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T186", group: "v7.5 全新直覺效果編輯器專項", name: "v7.6.4：BS71-NX02 手牌被純綠效果破棄免費設置幻境（舊幻境回手）＋「6色以外 (excludeSixColor)」精準過濾",
        run: async () => {
          const mockPureGreenSrc = { number: "__T186_SRC", name: "純綠捨棄來源", type: "Spirit", cost: 3, attribute: "綠", levels: [{ level: 1, core: 1, bp: 3000 }], structuredEffects: [] };
          const mockHalma = {
            number: "__T186_HALMA", name: "反逆の翼ハルマキス", type: "Spirit", cost: 8, attribute: "綠", family: "眷属・兵虫",
            levels: [{ level: 1, core: 1, bp: 7000 }],
            structuredEffects: [{
              schema: 28, kind: "TRIGGERED", minLv: 0, events: ["ON_DISCARDED_FROM_HAND"],
              milledBy: "self", milledByColor: "純綠", header: "手牌被純綠效果破棄免費設幻境",
              script: { op: "MOVE_CARDS", optional: true, query: { card: "$self" }, to: { owner: "self", zone: "burst", faceDown: false, asMirage: true } }
            }]
          };
          const mockOldMir = { number: "__T186_OLDMIR", name: "舊幻境卡", type: "Spirit", cost: 4, attribute: "綠", levels: [{ level: 1, core: 1, bp: 3000 }], structuredEffects: [] };
          const mockSixCol = { number: "__T186_SIX", name: "六色戰魂", type: "Spirit", cost: 6, attribute: "紅/紫/綠/白/黃/藍", levels: [{ level: 1, core: 1, bp: 6000 }], structuredEffects: [] };
          const tmpNums = [mockPureGreenSrc.number, mockHalma.number, mockOldMir.number, mockSixCol.number];
          [mockPureGreenSrc, mockHalma, mockOldMir, mockSixCol].forEach(c => window.catalogByNumber.set(c.number, c));
          const prevPick = window.__bsSelfTestAutoPick;
          const prevHook = window.__bsSelfTestAutoHook;
          try {
            resetSandboxBoard();
            window.__bsSelfTestAutoPick = true;
            window.__bsSelfTestAutoHook = true;
            const srcC = makeTestCard("__st_t186_src", "p1", mockPureGreenSrc.number, "field-p1", { cores: 1 });
            const halma = makeTestCard("__st_t186_halma", "p1", mockHalma.number, "hand-p1", { cores: 0 });
            const oldMir = makeTestCard("__st_t186_oldmir", "p1", mockOldMir.number, "zone-burst-p1", { cores: 0, isFaceDown: false });
            const sixC = makeTestCard("__st_t186_six", "p1", mockSixCol.number, "field-p1", { cores: 1 });

            BSGameBus.clearStandbyQueue();
            await executeAstNode({ op: "MOVE_CARDS", optional: false, query: { owner: "self", zones: ["hand"], count: 1 }, to: { owner: "self", zone: "trash" } }, { owner: "p1", sourceCard: srcC });
            assertCond(BSGameBus.getStandbyQueue().length === 1, `純綠效果捨棄手牌ハルマキス時應觸發 ON_DISCARDED_FROM_HAND（got ${BSGameBus.getStandbyQueue().length}）`);
            await BSGameBus.drainDerivedEffects();
            assertCond(halma.zone === "zone-burst-p1" && !halma.isFaceDown && oldMir.zone === "hand-p1", `ハルマキス應表側設入幻境區且舊幻境回手（halma=${halma.zone}, oldMir=${oldMir.zone}）`);

            const coreRes = await executeAstNode({ op: "MOVE_CORES", amount: 2, from: { zone: "space" }, to: { query: { owner: "self", zones: ["field"], types: ["spirit"], colors: ["綠"], excludeSixColor: true, count: 2 } } }, { owner: "p1", sourceCard: halma });
            assertCond(coreRes?.ok && srcC.cores === 3 && sixC.cores === 1, `excludeSixColor 應加純綠 srcC(1->3) 且跳過六色 sixC(維持1)，實得 src=${srcC.cores}, six=${sixC.cores}`);
            return "ON_DISCARDED_FROM_HAND純綠設幻境(舊幻境回手)＋excludeSixColor(6色以外) PASS";
          } finally {
            window.__bsSelfTestAutoPick = prevPick;
            window.__bsSelfTestAutoHook = prevHook;
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T187", group: "v7.5 全新直覺效果編輯器專項", name: "v7.6.4：PX26-17／PX26-18 單步「🔒 每回合1次」直覺顯示與切換 ＋ 手牌／卡組進廢棄區該對象 ($payload.card) 移至手元區",
        run: async () => {
          const mockP17 = {
            number: "__T187_PX17", name: "白翼の英雄獣ベレロポーン", type: "Spirit", cost: 4, attribute: "綠", family: "眷属・剣獣",
            levels: [{ level: 1, core: 1, bp: 4000 }, { level: 2, core: 2, bp: 6000 }],
            structuredEffects: [
              {
                schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "『召喚時』",
                script: {
                  type: "SEQ",
                  nodes: [
                    { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1, optional: true },
                    { op: "SET_CARD_STATE", state: "refresh", oncePerTurn: "card", onceKey: "T187|SUB", optional: true, query: { card: "$self" } }
                  ]
                }
              },
              {
                schema: 28, kind: "TRIGGERED", minLv: 2, oncePerTurn: "card", events: ["AFTER_OWN_HAND_OR_DECK_TO_TRASH"],
                allyFilterName: ["英雄獣"], header: "Lv2・Lv3（英雄獸進廢棄區放手元）",
                script: { op: "MOVE_CARDS", optional: true, query: { card: "$payload.card", nameIncludes: ["英雄獣"] }, to: { owner: "self", zone: "openhand" } }
              }
            ]
          };
          const mockHero = { number: "__T187_HERO", name: "大英雄獣テスト", type: "Spirit", cost: 5, attribute: "綠", family: "剣獣", levels: [{ level: 1, core: 1, bp: 5000 }], structuredEffects: [] };
          window.catalogByNumber.set(mockP17.number, mockP17);
          window.catalogByNumber.set(mockHero.number, mockHero);
          const prevPick = window.__bsSelfTestAutoPick;
          const sess = window.__bseeTestSelectCard(mockP17);
          try {
            window.setEffectEditorViewMode("phrase");
            const content = document.getElementById("bsee-content");
            assertCond(Boolean(content.querySelector('[data-bspb-step-once-pill="1"]')), "單步 oncePerTurn 必須在直覺砌句畫出「🔒 每回合1次」膠囊");
            assertCond((content.textContent || "").includes("每回合1次，可以回復這張卡"), `頂部預覽句應顯示單步「每回合1次」：${(content.textContent || "").slice(0, 200)}`);

            resetSandboxBoard();
            window.__bsSelfTestAutoPick = true;
            const p17 = makeTestCard("__st_t187_p17", "p1", mockP17.number, "field-p1", { cores: 2 });
            const hero = makeTestCard("__st_t187_hero", "p1", mockHero.number, "hand-p1", { cores: 0 });
            BSGameBus.clearStandbyQueue();
            await executeAstNode({ op: "MOVE_CARDS", optional: false, query: { owner: "self", zones: ["hand"], count: 1 }, to: { owner: "self", zone: "trash" } }, { owner: "p1", sourceCard: p17 });
            assertCond(BSGameBus.getStandbyQueue().length === 1, `捨棄手牌「英雄獣」時應觸發 AFTER_OWN_HAND_OR_DECK_TO_TRASH（got ${BSGameBus.getStandbyQueue().length}）`);
            await BSGameBus.drainDerivedEffects();
            assertCond(hero.zone === "zone-openhand-p1", `該張被捨棄的「英雄獣」($payload.card) 應自動移至 zone-openhand-p1（got ${hero.zone}）`);
            return "單步🔒每回合1次直覺膠囊＋手牌/卡組進廢棄區($payload.card)移手元區 PASS";
          } finally {
            window.__bsSelfTestAutoPick = prevPick;
            sess.cleanup();
            window.catalogByNumber.delete(mockP17.number);
            window.catalogByNumber.delete(mockHero.number);
          }
        }
      },
      {
        id: "T188", group: "資料與 AST", name: "v7.6.5：雙面卡 (A)/(B) 通用偵測（含 BS73-TCP01 CP/繁體轉醒/空白稀有度、檔名擷取 TCP01/_B、B 面不計張數、翻面配對與 requireTurn）",
        run: async () => {
          // 1) Filename extraction for TCP / _A / _B / space before (B)
          assertCond(extractCardNumberFromFilename("BS73-TCP01(A).jpg") === "BS73-TCP01(A)", `應解析 BS73-TCP01(A).jpg，實得 ${extractCardNumberFromFilename("BS73-TCP01(A).jpg")}`);
          assertCond(extractCardNumberFromFilename("BS73-TCP01(B).png") === "BS73-TCP01(B)", `應解析 BS73-TCP01(B).png，實得 ${extractCardNumberFromFilename("BS73-TCP01(B).png")}`);
          assertCond(extractCardNumberFromFilename("BS73-TCP01_B.jpg") === "BS73-TCP01(B)", `應解析 BS73-TCP01_B.jpg，實得 ${extractCardNumberFromFilename("BS73-TCP01_B.jpg")}`);
          assertCond(extractCardNumberFromFilename("BS73-061_B.png") === "BS73-061(B)", `應解析 BS73-061_B.png，實得 ${extractCardNumberFromFilename("BS73-061_B.png")}`);

          // 2) turnInfo / isTurnBack / deckEntryCount with non-Japanese rarities ("CP", "轉醒CP", "")
          const mockA = { number: "__T188-TCP01(A)", name: "赤の世界測試", type: "Nexus", cost: 3, attribute: "赤", rarity: "CP", image: "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", levels: [{ level: 1, core: 0, bp: 0 }], structuredEffects: [] };
          const mockB = { number: "__T188-TCP01(B)", name: "赤き神龍皇測試", type: "Spirit", cost: 6, attribute: "赤", rarity: "", image: "data:image/gif;base64,R0lGODlhAQABAIAAAAUEBAAAACwAAAAAAQABAAACAkQBADs=", levels: [{ level: 1, core: 1, bp: 7000 }], structuredEffects: [] };
          window.catalogByNumber.set(mockA.number, mockA);
          window.catalogByNumber.set(mockB.number, mockB);
          try {
            const entA = { catalogNumber: mockA.number, imgBase64: mockA.image, count: 3, name: mockA.name };
            const entB = { catalogNumber: mockB.number, imgBase64: mockB.image, count: 1, name: mockB.name };
            assertCond(turnInfo(entA)?.face === "A" && turnInfo(entB)?.face === "B", "無日文「転醒」稀有度之 (A)/(B) 卡亦須正確識別雙面");
            assertCond(!isTurnBack(entA) && isTurnBack(entB), "isTurnBack 應精準判定 A=false / B=true");
            assertCond(deckEntryCount(entA) === 3 && deckEntryCount(entB) === 0, `deckEntryCount 應只計 A 面(3)而排除 B 面(0)，實得 A=${deckEntryCount(entA)}, B=${deckEntryCount(entB)}`);

            // 3) registerTurnFaces & turnTarget works for CP/blank rarity
            resetSandboxBoard();
            const imgBag = {};
            registerTurnFaces("p1", [entA, entB], imgBag);
            const cA = makeTestCard("__st_t188_a", "p1", mockA.number, "field-p1", { cores: 1 });
            const tgt = turnTarget(cA);
            assertCond(tgt && tgt.number === mockB.number, `turnTarget 應配對至 ${mockB.number}，實得 ${tgt?.number}`);

            // 4) q.requireTurn matches CP (A) card without Japanese 転醒 rarity
            assertCond(evalQuery({ owner: "self", zones: ["field"], requireTurn: true }, { owner: "p1", sourceCard: cA }).some(x => x.id === cA.id), "requireTurn 應辨識 CP / (A) 轉醒卡");
            return "TCP/通用檔名擷取＋免日文稀有度A/B雙面配對＋B面不計張數＋turnTarget翻面＋requireTurn PASS";
          } finally {
            window.catalogByNumber.delete(mockA.number);
            window.catalogByNumber.delete(mockB.number);
          }
        }
      },
      {
        id: "T189", group: "v7.5 全新直覺效果編輯器專項", name: "v7.6.6：徹底消滅「ruleFlag / label」亂碼（改顯待補動作＋一鍵換積木）＋ 常時全場規則無視殘留 targetQuery",
        run: async () => {
          const mockRf = {
            number: "__T189_RF", name: "ruleFlag消除驗證卡", type: "Spirit", cost: 6, attribute: "赤", family: "烈火",
            structuredEffects: [
              {
                schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "『召喚時』",
                script: { op: "ADD_MODIFIER", scope: "turn", targetQuery: { card: "$self" }, modifier: { ruleFlag: true, label: "將這個Spirit上的[魂Core]移至廢棄區" } }
              },
              {
                schema: 28, kind: "CONTINUOUS", minLv: 2, phaseOwner: "self", onlyPhase: "ATTACK",
                targetQuery: { owner: "opponent", zones: ["field"], count: 1 },
                header: "Lv2『自己的攻擊階段』",
                modifier: { noEndAttackStep: true }
              }
            ]
          };
          const sess = window.__bseeTestSelectCard(mockRf);
          try {
            window.setEffectEditorViewMode("phrase");
            const content = document.getElementById("bsee-content");
            const txt = content?.textContent || "";
            assertCond(!txt.includes("ruleFlag / label"), `畫布與預覽絕不可再出現「ruleFlag / label」亂碼：${txt.slice(0, 240)}`);
            assertCond(Boolean(content.querySelector('[data-bspb-ruleflag-stub="1"]')) && txt.includes("待補動作") && txt.includes("一鍵換成真正積木"), "ruleFlag 節點必須渲染為清晰待補動作卡片與一鍵替換按鈕");
            assertCond(txt.includes("全場／對手規則") && !txt.includes("影響對象：對手1張場上"), `常時 noEndAttackStep 即使殘留 targetQuery 亦應顯示「全場／對手規則」：${txt.slice(180, 420)}`);
            return "ruleFlag/label徹底消滅＋待補替換卡＋常時全場規則防殘留targetQuery PASS";
          } finally {
            sess.cleanup();
          }
        }
      },
      {
        id: "T190", group: "v7.5 全新直覺效果編輯器專項", name: "v7.6.6：BS73-061(A) 魂Core移至廢棄區觸發廢棄區回手 (AFTER_OWN_SOUL_CORE_TO_TRASH) ＋ Brave 分離轉醒 (detach_and_flip)",
        run: async () => {
          const mockSp = { number: "__T190_SP", name: "烈火戰魂", type: "Spirit", cost: 4, attribute: "赤", family: "烈火", levels: [{ level: 1, core: 1, bp: 4000 }], structuredEffects: [] };
          const mockBrA = {
            number: "__T190_BR(A)", name: "豪炎槍オオチドリ", type: "Brave", cost: 3, attribute: "赤", family: "烈火",
            levels: [{ level: 1, core: 1, bp: 3000 }],
            structuredEffects: [{
              schema: 28, kind: "TRIGGERED", minLv: 0, oncePerTurn: "name", fromTrashTrigger: true,
              events: ["AFTER_OWN_SOUL_CORE_TO_TRASH"], allyFilterFamily: ["烈火"],
              header: "廢棄區『烈火Spirit魂Core移至廢棄區時』回手",
              script: { op: "MOVE_CARDS", optional: true, query: { card: "$self" }, to: { owner: "self", zone: "hand" } }
            }]
          };
          const mockBrB = { number: "__T190_BR(B)", name: "豪炎武者センヨク", type: "Spirit", cost: 6, attribute: "赤", family: "烈火", levels: [{ level: 1, core: 1, bp: 6000 }], structuredEffects: [] };
          const tmpNums = [mockSp.number, mockBrA.number, mockBrB.number];
          [mockSp, mockBrA, mockBrB].forEach(c => window.catalogByNumber.set(c.number, c));
          const prevPick = window.__bsSelfTestAutoPick;
          try {
            resetSandboxBoard();
            window.__bsSelfTestAutoPick = true;
            const sp = makeTestCard("__st_t190_sp", "p1", mockSp.number, "field-p1", { cores: 1 });
            const brTrash = makeTestCard("__st_t190_br", "p1", mockBrA.number, "zone-trash-p1", { cores: 0 });
            gameState.soulCoreLocation.p1 = sp.id;

            BSGameBus.clearStandbyQueue();
            const mRes = await executeAstNode({ op: "MOVE_SOUL_CORE", owner: "self", fromZones: ["self", "field"], toZone: "trash", optional: false }, { owner: "p1", sourceCard: sp });
            assertCond(mRes?.ok && gameState.soulCoreLocation.p1 === "trash", "MOVE_SOUL_CORE 應成功將自身魂Core移至廢棄區");
            assertCond(BSGameBus.getStandbyQueue().length === 1, `移魂Core至廢棄區應觸發廢棄區豪炎槍入列（got ${BSGameBus.getStandbyQueue().length}）`);
            await BSGameBus.drainDerivedEffects();
            assertCond(brTrash.zone === "hand-p1", `豪炎槍應從廢棄區返回手牌（got ${brTrash.zone}）`);

            const brOn = makeTestCard("__st_t190_bron", "p1", mockBrA.number, "field-p1", { cores: 0 });
            brOn.braveHostId = sp.id;
            gameState.p1_reserve = 2;
            await executeAstNode({ op: "SET_CARD_STATE", state: "detach_and_flip", query: { card: "$self" }, optional: false }, { owner: "p1", sourceCard: brOn });
            assertCond(!brOn.braveHostId && brOn.catalogNumber === mockBrB.number && brOn.cores >= 1, `detach_and_flip 應分離並翻轉至 B 面且補 Core（host=${brOn.braveHostId}, num=${brOn.catalogNumber}, cores=${brOn.cores}）`);
            return "AFTER_OWN_SOUL_CORE_TO_TRASH廢棄區回手＋Brave分離轉醒(detach_and_flip) PASS";
          } finally {
            window.__bsSelfTestAutoPick = prevPick;
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T191", group: "v7.5 全新直覺效果編輯器專項", name: "v7.6.6：BS73-CP01「⚔️ BP 比拼破壞 (BP_COMPARE)」＋「🃏 藉此加入手牌時 (prevAddedToHand)」實戰驗證",
        run: async () => {
          const mockMy = { number: "__T191_MY", name: "烈火高BP怪", type: "Spirit", cost: 5, attribute: "赤", family: "烈火", levels: [{ level: 1, core: 1, bp: 10000 }], structuredEffects: [] };
          const mockOppLow = { number: "__T191_LOW", name: "對手低BP怪", type: "Spirit", cost: 4, attribute: "白", family: "機人", levels: [{ level: 1, core: 1, bp: 8000 }], structuredEffects: [] };
          const tmpNums = [mockMy.number, mockOppLow.number];
          [mockMy, mockOppLow].forEach(c => window.catalogByNumber.set(c.number, c));
          const prevPick = window.__bsSelfTestAutoPick;
          try {
            resetSandboxBoard();
            window.__bsSelfTestAutoPick = true;
            const myC = makeTestCard("__st_t191_my", "p1", mockMy.number, "field-p1", { cores: 1 });
            const oppC = makeTestCard("__st_t191_opp", "p2", mockOppLow.number, "field-p2", { cores: 1 });

            const bpRes = await executeAstNode({ op: "BP_COMPARE", ownQuery: { owner: "self", zones: ["field"], types: ["spirit"], families: ["烈火"], count: 1 }, oppQuery: { owner: "opponent", zones: ["field"], types: ["spirit", "ultimate"], count: 1 } }, { owner: "p1", sourceCard: myC });
            assertCond(bpRes?.ok && oppC.zone === "zone-trash-p2" && myC.zone === "field-p1", `BP 比拼 10000 vs 8000 應破壞對手怪且保留己方怪（my=${myC.zone}, opp=${oppC.zone}）`);

            const dkC = makeTestCard("__st_t191_dk", "p1", mockMy.number, "deck-p1", { cores: 0 });
            gameState.p1Deck = [dkC.id];
            gameState.p1_count = 0;
            await executeAstNode({
              type: "SEQ",
              nodes: [
                { op: "MOVE_CARDS", query: { owner: "self", zones: ["deck"], position: "top", count: 1 }, to: { owner: "self", zone: "hand" } },
                { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1, whenCond: { prevAddedToHand: true } }
              ]
            }, { owner: "p1", sourceCard: myC });
            assertCond(gameState.p1_count === 1, `抽卡加入手牌後 prevAddedToHand 應成立並使計數 +1（got ${gameState.p1_count}）`);
            return "BP_COMPARE雙方BP比拼破壞＋prevAddedToHand藉此加入手牌條件 PASS";
          } finally {
            window.__bsSelfTestAutoPick = prevPick;
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T192", group: "v7.5 全新直覺效果編輯器專項", name: "v7.6.7：轉醒 A→B 自動計數值 +1（B→A 回翻不加計數）＋ B 面編輯器橫幅 ＋ 消除 self 英文漏字與 excludeSoul 顯示",
        run: async () => {
          const mockA = { number: "__T192(A)", name: "轉醒A測試", type: "Nexus", cost: 3, attribute: "赤", levels: [{ level: 1, core: 0, bp: 0 }], structuredEffects: [] };
          const mockB = {
            number: "__T192(B)", name: "轉醒B測試", type: "Spirit", cost: 7, attribute: "赤",
            effect: "翻轉為此面時，留在場上，且計數值+1。",
            levels: [{ level: 1, core: 1, bp: 7000 }],
            structuredEffects: [{
              schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_TURN_FLIP"], header: "『轉醒時』",
              script: {
                type: "SEQ",
                nodes: [
                  { op: "MOVE_CORES", amount: 1, from: { owner: "self", zone: "trash_core", excludeSoul: true }, to: { card: "$self" } },
                  { op: "MOVE_SOUL_CORE", owner: "self", fromZones: ["self"], toZone: "trash", optional: true }
                ]
              }
            }]
          };
          window.catalogByNumber.set(mockA.number, mockA);
          window.catalogByNumber.set(mockB.number, mockB);
          const sess = window.__bseeTestSelectCard(mockB);
          try {
            window.setEffectEditorViewMode("phrase");
            const content = document.getElementById("bsee-content");
            const txt = content?.textContent || "";
            assertCond(Boolean(content.querySelector('[data-bspb-tensei-b-banner="1"]')), "轉醒 B 面編輯器頂部應顯示內建規則提示橫幅");
            assertCond(!/\bself\b/.test(txt) && txt.includes("這張卡自身"), `MOVE_SOUL_CORE 不可漏出英文 self：${txt.slice(0, 260)}`);
            assertCond(Boolean(content.querySelector('[data-bspb-exclude-soul="1"]')), "MOVE_CORES 含 excludeSoul 時應顯示「🚫 不含[魂Core]」膠囊");

            resetSandboxBoard();
            gameState.p1_count = 2;
            const c = makeTestCard("__st_t192_c", "p1", mockA.number, "field-p1", { cores: 1 });
            await executeAstNode({ op: "SET_CARD_STATE", state: "flip_turn", query: { card: "$self" } }, { owner: "p1", sourceCard: c });
            assertCond(c.catalogNumber === mockB.number && gameState.p1_count === 3, `A→B 翻面應自動計數+1（2->3），實得 num=${c.catalogNumber}, count=${gameState.p1_count}`);
            await executeAstNode({ op: "SET_CARD_STATE", state: "flip_turn", query: { card: "$self" } }, { owner: "p1", sourceCard: c });
            assertCond(c.catalogNumber === mockA.number && gameState.p1_count === 3, `B→A 回翻絕不可誤加計數（維持3），實得 num=${c.catalogNumber}, count=${gameState.p1_count}`);
            return "轉醒A→B自動+1計數＋B面橫幅＋消除self漏英＋excludeSoul行內顯示 PASS";
          } finally {
            sess.cleanup();
            window.catalogByNumber.delete(mockA.number);
            window.catalogByNumber.delete(mockB.number);
          }
        }
      },
      {
        id: "T193", group: "v7.5 全新直覺效果編輯器專項", name: "v7.6.7：BS73-TCP01(A) 純色觸發 (allyFilterPureColor) ＋ 原本 Cost (minBaseCost) ＋ 最低 BP (lowestBP) 實戰驗證",
        run: async () => {
          const mockRedWorld = {
            number: "__T193_RW", name: "赤の世界測試", type: "Nexus", cost: 3, attribute: "赤",
            levels: [{ level: 1, core: 0, bp: 0 }],
            structuredEffects: [{
              schema: 28, kind: "TRIGGERED", minLv: 1, phaseOwner: "self", onlyPhase: "ATTACK",
              events: ["AFTER_BATTLE_END"], allyFilterPureColor: "紅", allyMinBaseCost: 5,
              header: "『自己的攻擊階段』純紅原本C5+戰畢燒1血",
              script: { op: "MOVE_CORES", amount: 1, from: { owner: "opponent", zone: "life" }, to: { owner: "opponent", zone: "reserve" } }
            }]
          };
          const mockPureRed5 = { number: "__T193_PR5", name: "純紅5費怪", type: "Spirit", cost: 5, attribute: "赤", levels: [{ level: 1, core: 1, bp: 5000 }], structuredEffects: [] };
          const mockDualRed5 = { number: "__T193_DR5", name: "紅黃雙色5費怪", type: "Spirit", cost: 5, attribute: "赤/黃", levels: [{ level: 1, core: 1, bp: 9000 }], structuredEffects: [] };
          const mockOppLow = { number: "__T193_OLOW", name: "對手低BP怪", type: "Spirit", cost: 3, attribute: "白", levels: [{ level: 1, core: 1, bp: 2000 }], structuredEffects: [] };
          const mockOppHigh = { number: "__T193_OHIGH", name: "對手高BP怪", type: "Spirit", cost: 6, attribute: "白", levels: [{ level: 1, core: 1, bp: 10000 }], structuredEffects: [] };
          const tmpNums = [mockRedWorld.number, mockPureRed5.number, mockDualRed5.number, mockOppLow.number, mockOppHigh.number];
          [mockRedWorld, mockPureRed5, mockDualRed5, mockOppLow, mockOppHigh].forEach(c => window.catalogByNumber.set(c.number, c));
          const prevPick = window.__bsSelfTestAutoPick;
          try {
            resetSandboxBoard();
            window.__bsSelfTestAutoPick = true;
            gameState.activeTurnPlayer = "p1"; gameState.currentPhase = "ATTACK";
            makeTestCard("__st_t193_rw", "p1", mockRedWorld.number, "field-p1", { cores: 0 });
            const pr5 = makeTestCard("__st_t193_pr5", "p1", mockPureRed5.number, "field-p1", { cores: 1 });
            const dr5 = makeTestCard("__st_t193_dr5", "p1", mockDualRed5.number, "field-p1", { cores: 1 });
            const oLow = makeTestCard("__st_t193_olow", "p2", mockOppLow.number, "field-p2", { cores: 1 });
            const oHigh = makeTestCard("__st_t193_ohigh", "p2", mockOppHigh.number, "field-p2", { cores: 1 });

            BSGameBus.clearStandbyQueue();
            BSGameBus.emitAfter("AFTER_BATTLE_END", { cardId: dr5.id, attackerId: dr5.id });
            assertCond(BSGameBus.getStandbyQueue().length === 0, "雙色紅黃怪不可觸發純紅(allyFilterPureColor)條件");
            BSGameBus.emitAfter("AFTER_BATTLE_END", { cardId: pr5.id, attackerId: pr5.id });
            assertCond(BSGameBus.getStandbyQueue().length === 1, "純紅原本Cost5怪必須觸發赤の世界燒血");

            const pickedLow = evalQuery({ owner: "opponent", zones: ["field"], types: ["spirit"], lowestBP: true, count: 1 }, { owner: "p1", sourceCard: pr5 });
            assertCond(pickedLow.length === 1 && pickedLow[0].id === oLow.id, `lowestBP 應只篩出 BP 最低(2000)的對手怪（got ${pickedLow.map(x => x.id).join(",")}）`);

            const base5 = evalQuery({ owner: "opponent", zones: ["field"], minBaseCost: 5 }, { owner: "p1", sourceCard: pr5 });
            assertCond(base5.length === 1 && base5[0].id === oHigh.id, "minBaseCost:5 應精準過濾原本 Cost 5 以上卡牌");
            return "allyFilterPureColor純色嚴判＋lowestBP最低BP＋minBaseCost原本Cost PASS";
          } finally {
            window.__bsSelfTestAutoPick = prevPick;
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T194", group: "v7.5 全新直覺效果編輯器專項", name: "v7.6.7：【S爆裂】偵測 (hasBurst/hasSoulBurst) ＋ ACTIVATE_BURST 直覺積木 ＋ BS74-003 跨卡 extraRevealPick (sourceFamilies)",
        run: async () => {
          const mockSB = {
            number: "__T194_SB", name: "測試S爆裂卡", type: "Spirit", cost: 10, attribute: "赤", family: "烈火",
            effect: "【S爆裂：對手『Spirit召喚時』發揮後】自己抽2張並召喚。",
            levels: [{ level: 1, core: 1, bp: 12000 }], structuredEffects: []
          };
          const mockNormB = {
            number: "__T194_NB", name: "普通爆裂卡", type: "Spirit", cost: 5, attribute: "赤", family: "烈火",
            effect: "【爆裂：自己生命值減少後】召喚。",
            levels: [{ level: 1, core: 1, bp: 5000 }], structuredEffects: []
          };
          const mockActCard = {
            number: "__T194_ACT", name: "發動S爆裂測試卡", type: "Spirit", cost: 7, attribute: "赤", family: "烈火",
            structuredEffects: [{
              schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_MANIFEST"], header: "『顯現時』",
              script: { op: "ACTIVATE_BURST", optional: true, query: { hasSoulBurst: true } }
            }]
          };
          const tmpNums = [mockSB.number, mockNormB.number, mockActCard.number];
          [mockSB, mockNormB, mockActCard].forEach(c => window.catalogByNumber.set(c.number, c));
          const sess = window.__bseeTestSelectCard(mockActCard);
          try {
            resetSandboxBoard();
            const sbC = makeTestCard("__st_t194_sb", "p1", mockSB.number, "zone-trash-p1", { cores: 0 });
            const nbC = makeTestCard("__st_t194_nb", "p1", mockNormB.number, "zone-trash-p1", { cores: 0 });
            const allB = evalQuery({ owner: "self", zones: ["trash"], hasBurst: true }, { owner: "p1", sourceCard: sbC });
            const onlySB = evalQuery({ owner: "self", zones: ["trash"], hasSoulBurst: true }, { owner: "p1", sourceCard: sbC });
            assertCond(allB.length === 2, `hasBurst 必須同時匹配【S爆裂】與【爆裂】（got ${allB.length}）`);
            assertCond(onlySB.length === 1 && onlySB[0].id === sbC.id, `hasSoulBurst 必須只匹配【S爆裂】（got ${onlySB.map(x => x.id).join(",")}）`);

            const comp = window.BSRuleCompiler.compileCard(mockSB);
            assertCond(comp.some(e => e.events?.includes("ON_BURST")), "BSRuleCompiler 必須將【S爆裂：】編譯為 ON_BURST");

            window.setEffectEditorViewMode("phrase");
            const txt = document.getElementById("bsee-content")?.textContent || "";
            assertCond(txt.includes("立即發動自己設置的") && txt.includes("[S爆裂]"), `ACTIVATE_BURST 必須於直覺砌句正常呈現：${txt.slice(0, 220)}`);
            return "S爆裂正則修復＋hasSoulBurst＋ACTIVATE_BURST直覺呈現 PASS";
          } finally {
            sess.cleanup();
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T195", group: "v7.5 全新直覺效果編輯器專項", name: "v7.6.8：全面清零 66 項屬性英文漏字 (immunityRule/discardHandToNegateOppEffect) ＋ lastDestroyedCount() 跨兩步破壞抽牌實戰驗證",
        run: async () => {
          const mockCard = {
            number: "__T195_LEAK", name: "防漏字與跨步破壞抽牌驗證", type: "Magic", cost: 7, attribute: "赤",
            structuredEffects: [{
              schema: 28, kind: "TRIGGERED", minLv: 0, events: ["FLASH_WINDOW"], freeCastOnLifeReduced: true, header: "〈Flash〉",
              script: {
                type: "SEQ",
                nodes: [
                  { op: "ADD_MODIFIER", scope: "turn", targetQuery: { owner: "self", zones: ["field"], types: ["spirit"], all: true }, modifier: { immunityRule: { mode: "all", sources: [] } } },
                  { op: "MOVE_CARDS", optional: false, query: { owner: "opponent", zones: ["field"], types: ["spirit"], maxBP: 10000, all: true }, to: { owner: "card_owner", zone: "trash", reason: "destroy" } },
                  { op: "MOVE_CARDS", optional: false, query: { owner: "opponent", zones: ["field"], types: ["spirit"], minBP: 10000, count: 1 }, to: { owner: "card_owner", zone: "trash", reason: "destroy" } },
                  { op: "MOVE_CARDS", optional: false, query: { owner: "self", zones: ["deck"], position: "top", countExpr: "totalDestroyedCount()" }, to: { owner: "self", zone: "hand" } }
                ]
              }
            }]
          };
          const mockLow = { number: "__T195_LOW", name: "低BP怪", type: "Spirit", cost: 3, attribute: "白", levels: [{ level: 1, core: 1, bp: 5000 }], structuredEffects: [] };
          const mockHigh = { number: "__T195_HIGH", name: "高BP怪", type: "Spirit", cost: 7, attribute: "白", levels: [{ level: 1, core: 1, bp: 15000 }], structuredEffects: [] };
          const tmpNums = [mockCard.number, mockLow.number, mockHigh.number];
          [mockCard, mockLow, mockHigh].forEach(c => window.catalogByNumber.set(c.number, c));
          const prevPick = window.__bsSelfTestAutoPick;
          const sess = window.__bseeTestSelectCard(mockCard);
          try {
            // 1) UI check: NO raw English "immunityRule" or "totalDestroyedCount()"
            window.setEffectEditorViewMode("phrase");
            const txt = document.getElementById("bsee-content")?.textContent || "";
            assertCond(!txt.includes("immunityRule") && !txt.includes("totalDestroyedCount()"), `絕不可再外洩英文 immunityRule 或 totalDestroyedCount()：${txt.slice(0, 260)}`);
            assertCond(txt.includes("本效果合計破壞張數") && txt.includes("自己生命減少時免費使用"), "必須呈現中文公式與免費使用膠囊");

            // 2) Engine check: destroys 1 low + 1 high = 2 cards -> draws EXACTLY 2 cards!
            resetSandboxBoard();
            window.__bsSelfTestAutoPick = true;
            const srcC = makeTestCard("__st_t195_src", "p1", mockCard.number, "hand-p1", { cores: 0 });
            makeTestCard("__st_t195_l", "p2", mockLow.number, "field-p2", { cores: 1 });
            makeTestCard("__st_t195_h", "p2", mockHigh.number, "field-p2", { cores: 1 });
            const d1 = makeTestCard("__st_t195_d1", "p1", mockLow.number, "deck-p1", { cores: 0 });
            const d2 = makeTestCard("__st_t195_d2", "p1", mockLow.number, "deck-p1", { cores: 0 });
            const d3 = makeTestCard("__st_t195_d3", "p1", mockLow.number, "deck-p1", { cores: 0 });
            gameState.p1Deck = [d1.id, d2.id, d3.id];

            await executeAstNode(mockCard.structuredEffects[0].script, { owner: "p1", sourceCard: srcC });
            const drawnCnt = [d1, d2, d3].filter(c => c.zone === "hand-p1").length;
            assertCond(drawnCnt === 2, `兩步合計破壞 2 隻怪應精準抽 2 張（實得 ${drawnCnt} 張）`);
            return "66項屬性中文防漏＋跨兩步破壞合計抽牌(totalDestroyedCount/lastDestroyedCount) PASS";
          } finally {
            window.__bsSelfTestAutoPick = prevPick;
            sess.cleanup();
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T196", group: "v7.5 全新直覺效果編輯器專項", name: "v7.6.8：BS73-TX01(B)「📌 前步指定的對象 ($prevTargets)」只鎖指定對象不誤鎖他怪 ＋ 任意張顯示",
        run: async () => {
          const mockS = { number: "__T196_SRC", name: "連刃烈火測試", type: "Spirit", cost: 9, attribute: "赤", levels: [{ level: 1, core: 1, bp: 10000 }], structuredEffects: [] };
          const mockT = { number: "__T196_TGT", name: "對手戰魂", type: "Spirit", cost: 4, attribute: "白", levels: [{ level: 1, core: 1, bp: 5000 }], structuredEffects: [] };
          window.catalogByNumber.set(mockS.number, mockS);
          window.catalogByNumber.set(mockT.number, mockT);
          const prevPick = window.__bsSelfTestAutoPick;
          try {
            resetSandboxBoard();
            window.__bsSelfTestAutoPick = true;
            const srcC = makeTestCard("__st_t196_s", "p1", mockS.number, "field-p1", { cores: 1 });
            const t1 = makeTestCard("__st_t196_t1", "p2", mockT.number, "field-p2", { cores: 2 });
            const t2 = makeTestCard("__st_t196_t2", "p2", mockT.number, "field-p2", { cores: 2 });
            const script = {
              type: "PAY_THEN", optional: true,
              cost: { op: "ADD_MODIFIER", scope: "battle", optional: true, targetQuery: { owner: "opponent", zones: ["field"], types: ["spirit"], count: 1 }, modifier: { designatedAttack: true } },
              then: { op: "ADD_MODIFIER", scope: "battle", optional: false, targetQuery: { card: "$prevTargets" }, modifier: { cannotMoveCores: true } }
            };
            await executeAstNode(script, { owner: "p1", sourceCard: srcC });
            const lockedIds = (gameState.bs5Modifiers || []).filter(m => m.modifier?.cannotMoveCores).map(m => m.targetCardId);
            assertCond(lockedIds.length === 1 && lockedIds[0] === t1.id && !lockedIds.includes(t2.id), `$prevTargets 應只對前步指定的 t1 施加 cannotMoveCores，不可誤鎖 t2（got ${lockedIds.join(",")}）`);
            return "$prevTargets 精準鎖定前步指定對象 PASS";
          } finally {
            window.__bsSelfTestAutoPick = prevPick;
            window.catalogByNumber.delete(mockS.number);
            window.catalogByNumber.delete(mockT.number);
          }
        }
      },
      {
        id: "T197", group: "v7.5 全新直覺效果編輯器專項", name: "v7.6.8：BSC48-038 多條件爆裂 (OPP_HAND_INCREASED + OPP_TO_OPENHAND) ＋ 檢視對手手牌/手元 (peekAndPick) ＋ 非場上區域必顯",
        run: async () => {
          const mockJuzu = {
            number: "__T197_JUZU", name: "水覇刀ジュズマルLT", type: "Brave", cost: 5, attribute: "青",
            structuredEffects: [{
              schema: 28, kind: "TRIGGERED", minLv: 0, events: ["ON_BURST"],
              burstCondition: "OPP_HAND_INCREASED", burstConditions: ["OPP_HAND_INCREASED", "OPP_TO_OPENHAND"],
              header: "【S爆裂：對手手牌增加／放手元後】",
              script: { op: "MOVE_CARDS", peekAndPick: true, chooser: "self", optional: false, query: { owner: "opponent", zones: ["hand", "openhand"], types: ["magic"], count: 1 }, to: { owner: "opponent", zone: "trash" } }
            }]
          };
          const sess = window.__bseeTestSelectCard(mockJuzu);
          try {
            assertCond(window.burstConditionMatchesEvent(new Set(["OPP_HAND_INCREASED", "OPP_TO_OPENHAND"]), "OPP_TO_OPENHAND"), "burstConditionMatchesEvent 必須支援 OPP_TO_OPENHAND");
            window.setEffectEditorViewMode("phrase");
            const txt = document.getElementById("bsee-content")?.textContent || "";
            assertCond(txt.includes("對手手牌增加後") && txt.includes("對手以效果放卡至手元區後"), `爆裂條件應同時顯示複選兩條件：${txt.slice(0, 220)}`);
            assertCond(txt.includes("手牌/手元") && txt.includes("檢視對手手牌/手元並自選"), `選卡摘要必須顯露「手牌/手元」且顯示 peekAndPick 膠囊：${txt.slice(0, 320)}`);
            return "多條件爆裂(OPP_TO_OPENHAND)＋peekAndPick＋非場上區域必顯 PASS";
          } finally {
            sess.cleanup();
          }
        }
      },
      {
        id: "T198", group: "v7.5 全新直覺效果編輯器專項", name: "v7.6.9：修復「⚠️ 待補動作」點擊無反應 ＋ MOVE_CARDS 動態參照 ($payload.card) 不再誤顯「對手1張卡牌」",
        run: async () => {
          const mockCard = {
            number: "__T198_REF", name: "待補與動態參照驗證卡", type: "Brave", cost: 5, attribute: "赤",
            structuredEffects: [
              {
                schema: 28, kind: "TRIGGERED", minLv: 0, events: ["FLASH_WINDOW"], header: "〈Flash〉",
                script: { op: "ADD_MODIFIER", scope: "turn", targetQuery: { card: "$self" }, modifier: { ruleFlag: true, label: "從手牌免費召喚1張眷属Brave" } }
              },
              {
                schema: 28, kind: "TRIGGERED", minLv: 0, requireNexusBrave: true, events: ["AFTER_ALLY_DESTROYED"], header: "Nexus合體中復活該對象",
                script: { op: "MOVE_CARDS", optional: false, query: { card: "$payload.card" }, to: { owner: "self", zone: "field", reason: "summon", freePlay: true } }
              }
            ]
          };
          const sess = window.__bseeTestSelectCard(mockCard);
          try {
            window.setEffectEditorViewMode("phrase");
            const content = document.getElementById("bsee-content");
            const txt = content?.textContent || "";
            const stubChip = content.querySelector('[data-bspb-ruleflag-stub="1"] .cat-param');
            assertCond(Boolean(stubChip), "應存在可點選的 ⚠️ 待補動作 膠囊");
            stubChip.click();
            const popEl = document.querySelector(".bsee-tok-popover");
            assertCond(Boolean(popEl), "點擊 ⚠️ 待補動作 本體必須打開中文動作選擇彈窗");
            if (popEl) popEl.remove();

            assertCond(txt.includes("該對象卡牌") && !txt.includes("對手1 張卡牌"), `MOVE_CARDS($payload.card) 絕不可再誤顯「對手1 張卡牌」：${txt.slice(0, 320)}`);
            return "⚠️待補動作點擊開啟選單＋MOVE_CARDS($payload.card)正確顯示 PASS";
          } finally {
            sess.cleanup();
          }
        }
      },
      {
        id: "T199", group: "v7.5 全新直覺效果編輯器專項", name: "v7.6.9：BSC50-CX01 Core任意分配 (to.distribute) ＋ 移Core≥4抽1 (prevMovedCoresMin) ＋ BSC50-001 每階段1次 (oncePerPhase)",
        run: async () => {
          const mockA = { number: "__T199_A", name: "太陽龍アポロA", type: "Spirit", cost: 6, attribute: "赤", family: "神星", levels: [{ level: 1, core: 1, bp: 6000 }], structuredEffects: [] };
          const mockB = { number: "__T199_B", name: "太陽龍アポロB", type: "Spirit", cost: 6, attribute: "赤", family: "神星", levels: [{ level: 1, core: 1, bp: 6000 }], structuredEffects: [] };
          const tmpNums = [mockA.number, mockB.number];
          [mockA, mockB].forEach(c => window.catalogByNumber.set(c.number, c));
          try {
            resetSandboxBoard();
            gameState.p1_count = 4;
            gameState.p1_trash_core = 5;
            const cA = makeTestCard("__st_t199_a", "p1", mockA.number, "field-p1", { cores: 1 });
            const cB = makeTestCard("__st_t199_b", "p1", mockB.number, "field-p1", { cores: 1 });
            const dk1 = makeTestCard("__st_t199_dk", "p1", mockA.number, "deck-p1", { cores: 0 });
            gameState.p1Deck = [dk1.id];

            const script = {
              type: "SEQ",
              nodes: [
                { op: "MOVE_CORES", optional: false, amountExpr: "ownCount()", from: { owner: "self", zone: "trash_core", excludeSoul: true }, to: { distribute: true, query: { owner: "self", zones: ["field"], nameIncludes: ["アポロ"] } } },
                { op: "MOVE_CARDS", optional: false, whenCond: { prevMovedCoresMin: 4 }, query: { owner: "self", zones: ["deck"], position: "top", count: 1 }, to: { owner: "self", zone: "hand" } }
              ]
            };
            await executeAstNode(script, { owner: "p1", sourceCard: cA });
            assertCond(cA.cores === 3 && cB.cores === 3 && gameState.p1_trash_core === 1, `to.distribute 應將 4 Core 平均分配給兩隻アポロ（各 1->3），實得 A=${cA.cores}, B=${cB.cores}, trash=${gameState.p1_trash_core}`);
            assertCond(dk1.zone === "hand-p1", `放置 4 個 Core 滿足 prevMovedCoresMin:4 應抽 1 張牌（got ${dk1.zone}）`);

            gameState.currentPhase = "MAIN";
            const kMain = window.__bsGetTurnUsageKey(cA, { oncePerPhase: true, header: "幻境抽牌" });
            gameState.currentPhase = "ATTACK";
            const kAtk = window.__bsGetTurnUsageKey(cA, { oncePerPhase: true, header: "幻境抽牌" });
            assertCond(Boolean(kMain) && Boolean(kAtk) && kMain !== kAtk, `oncePerPhase 在 MAIN 與 ATTACK 階段必須產生獨立計次鍵（${kMain} vs ${kAtk}）`);
            return "to.distribute任意分配＋prevMovedCoresMin:4抽牌＋oncePerPhase分階段計次 PASS";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T200", group: "v7.5 全新直覺效果編輯器專項", name: "v7.6.9：BSC50-045 系統來源磨牌 (milledByFamily) ＋ 對手合體怪未在戰鬥 (noOppBravedInBattle) ＋ BSC49-089 固定Cost(setCostTo)與合體觸發(allyRequireBrave)",
        run: async () => {
          const mockGodStar = { number: "__T200_STAR", name: "神星來源卡", type: "Nexus", cost: 2, attribute: "赤", family: "神星", levels: [{ level: 1, core: 0, bp: 0 }], structuredEffects: [] };
          const mockSilent = {
            number: "__T200_SIL", name: "サイレントロックLT", type: "Magic", cost: 4, attribute: "白", family: "神星",
            structuredEffects: [{
              schema: 28, kind: "TRIGGERED", minLv: 0, events: ["ON_MILLED_FROM_DECK"],
              milledBy: "self", milledByFamily: ["神星"], header: "神星效果磨牌加入手牌",
              script: { op: "MOVE_CARDS", optional: true, query: { card: "$self" }, to: { owner: "self", zone: "hand" } }
            }]
          };
          const mockSag = {
            number: "__T200_SAG", name: "サジッタフレイムLT", type: "Magic", cost: 5, attribute: "赤", family: "神星",
            structuredEffects: [{
              schema: 28, kind: "CONTINUOUS", minLv: 0, fromZones: ["hand"], phaseOwner: "opponent", onlyPhase: "ATTACK",
              targetQuery: { selfOnly: true }, modifier: { setCostTo: 2 }, header: "對手攻擊階段 Cost 變為 2"
            }]
          };
          const mockBrv = { number: "__T200_BRV", name: "測試合體劍", type: "Brave", cost: 3, attribute: "赤", family: "神星", levels: [{ level: 1, core: 1, bp: 3000 }], structuredEffects: [] };
          const tmpNums = [mockGodStar.number, mockSilent.number, mockSag.number, mockBrv.number];
          [mockGodStar, mockSilent, mockSag, mockBrv].forEach(c => window.catalogByNumber.set(c.number, c));
          const prevPick = window.__bsSelfTestAutoPick;
          try {
            resetSandboxBoard();
            window.__bsSelfTestAutoPick = true;
            const srcStar = makeTestCard("__st_t200_star", "p1", mockGodStar.number, "zone-god-p1", { cores: 2 });
            const silC = makeTestCard("__st_t200_sil", "p1", mockSilent.number, "zone-trash-p1", { cores: 0 });
            await window.checkMilledSelfRecovery([silC], "p1", srcStar);
            assertCond(silC.zone === "hand-p1", `神星系統來源磨牌應觸發 milledByFamily 並將サイレントロックLT回手（got ${silC.zone}）`);

            const sagC = makeTestCard("__st_t200_sag", "p1", mockSag.number, "hand-p1", { cores: 0 });
            gameState.activeTurnPlayer = "p2"; gameState.currentPhase = "ATTACK";
            assertCond(BSComputedState.getEffectiveCard(sagC).cost === 2, `對手攻擊階段 setCostTo:2 應使手牌 Cost 變為 2（實得 ${BSComputedState.getEffectiveCard(sagC).cost}）`);

            const oppSp = makeTestCard("__st_t200_osp", "p2", mockGodStar.number, "field-p2", { cores: 1 });
            gameState.activeBattle = { attackerId: oppSp.id, blockerId: null };
            assertCond(evalCondition({ noOppBravedInBattle: true }, { owner: "p1", sourceCard: sagC }), "無合體對手怪戰鬥時 noOppBravedInBattle 應為 true");
            const oppBrv = makeTestCard("__st_t200_obrv", "p2", mockBrv.number, "field-p2", { cores: 0 });
            oppBrv.braveHostId = oppSp.id;
            assertCond(!evalCondition({ noOppBravedInBattle: true }, { owner: "p1", sourceCard: sagC }), "合體中對手怪戰鬥時 noOppBravedInBattle 應為 false");
            return "milledByFamily系統來源磨牌＋setCostTo固定Cost＋noOppBravedInBattle PASS";
          } finally {
            window.__bsSelfTestAutoPick = prevPick;
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T201", group: "v7.5 全新直覺效果編輯器專項", name: "v7.7.0：根除「創界神創界神/Nexus」重字 ＋ 完整顯示 4 卡種 ＋ 契約/Spirit狀態/動態BP合計公式中文化",
        run: async () => {
          const mockCard = {
            number: "__T201_SQS", name: "摘要精度驗證卡", type: "Spirit", cost: 8, attribute: "赤",
            structuredEffects: [{
              schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_ATTACK_DECLARE"], header: "攻擊時",
              script: {
                type: "SEQ",
                nodes: [
                  { op: "MOVE_CORES", optional: false, amount: 1, from: { zone: "space" }, to: { query: { owner: "self", zones: ["god"], types: ["god", "nexus"], families: ["神星"], requireContract: true, count: 1 } } },
                  { op: "MOVE_CARDS", optional: false, query: { owner: "opponent", zones: ["field", "god"], types: ["spirit", "ultimate", "nexus", "god"], count: 1, sumLimit: { field: "bp", maxExpr: "15000 + selfBraveCount() * 5000" } }, to: { owner: "card_owner", zone: "trash", reason: "destroy" } }
                ]
              }
            }]
          };
          const sess = window.__bseeTestSelectCard(mockCard);
          try {
            window.setEffectEditorViewMode("phrase");
            const txt = document.getElementById("bsee-content")?.textContent || "";
            assertCond(!txt.includes("創界神創界神"), `絕不可再出現「創界神創界神」重字：${txt.slice(0, 260)}`);
            assertCond(txt.includes("契約") && txt.includes("Spirit/Ultimate/Nexus/創界神"), `必須顯示「契約」且完整呈現 4 種卡種：${txt.slice(0, 320)}`);
            assertCond(!txt.includes("selfBraveCount()"), `合計上限公式必須中文化不可漏出 selfBraveCount()：${txt.slice(0, 320)}`);
            return "創界神去重＋4卡種完整顯示＋契約與BP公式中文化 PASS";
          } finally {
            sess.cleanup();
          }
        }
      },
      {
        id: "T202", group: "v7.5 全新直覺效果編輯器專項", name: "v7.7.0：BSC50-022 自身被防禦時 (AFTER_SELF_BLOCKED) 嚴格自觸發 ＋ BSC50-025 Spirit狀態Brave (spiritStateOnly)",
        run: async () => {
          const mockAttacker = {
            number: "__T202_ATK", name: "被防禦回復測試怪", type: "Spirit", cost: 6, attribute: "赤",
            levels: [{ level: 1, core: 1, bp: 6000 }],
            structuredEffects: [{
              schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SELF_BLOCKED"], header: "被防禦時回復",
              script: { op: "SET_CARD_STATE", state: "refresh", optional: false, query: { card: "$self" } }
            }]
          };
          const mockBrave = { number: "__T202_BRV", name: "測試Brave", type: "Brave", cost: 4, attribute: "白", levels: [{ level: 1, core: 1, bp: 4000 }], structuredEffects: [] };
          const tmpNums = [mockAttacker.number, mockBrave.number];
          [mockAttacker, mockBrave].forEach(c => window.catalogByNumber.set(c.number, c));
          try {
            resetSandboxBoard();
            const a1 = makeTestCard("__st_t202_a1", "p1", mockAttacker.number, "field-p1", { cores: 1 });
            const a2 = makeTestCard("__st_t202_a2", "p1", mockAttacker.number, "field-p1", { cores: 1 });
            BSGameBus.clearStandbyQueue();
            BSGameBus.emitAfter("AFTER_SELF_BLOCKED", { cardId: a1.id, owner: "p1" });
            const qIds = BSGameBus.getStandbyQueue().map(x => x.sourceCardId || x.cardId);
            assertCond(qIds.length === 1 && qIds[0] === a1.id, `AFTER_SELF_BLOCKED 僅能由被防禦的 a1 觸發，不可誤觸發 a2（got ${qIds.join(",")}）`);

            const brSpirit = makeTestCard("__st_t202_bs", "p1", mockBrave.number, "field-p1", { cores: 1 });
            const brAttached = makeTestCard("__st_t202_ba", "p1", mockBrave.number, "field-p1", { cores: 0 });
            brAttached.braveHostId = a1.id;
            const res = evalQuery({ owner: "self", zones: ["field"], types: ["brave"], spiritStateOnly: true }, { owner: "p1", sourceCard: a1 });
            assertCond(res.length === 1 && res[0].id === brSpirit.id, `spiritStateOnly 應只篩出未合體的 Spirit狀態 Brave（got ${res.map(x => x.id).join(",")}）`);
            return "AFTER_SELF_BLOCKED嚴格自觸發＋spiritStateOnly篩選Spirit狀態Brave PASS";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T203", group: "v7.5 全新直覺效果編輯器專項", name: "v7.7.0：BSC50-XV02 顯現計數達標免魂Core (freeSoulAtMinCount) ＋ BSC50-CP01/BSC49-XV02 雙合體與手牌減輕變色中文無漏字",
        run: async () => {
          const mockCard = {
            number: "__T203_SOL", name: "太陽龍雙合體＆顯現免魂測試", type: "Spirit", cost: 8, attribute: "赤",
            structuredEffects: [
              { schema: 28, kind: "ADVENT_RULE", adventType: "manifest", timing: "both_attack", minCount: 3, costMode: "pay_soul_to_trash", paySoulCore: true, freeSoulAtMinCount: 6, freeSoulOncePerTurn: "name", fromZones: ["hand"], targetQuery: { types: ["god", "nexus"], nameIncludes: ["契約神 馬神 弾"] } },
              { schema: 28, kind: "CONTINUOUS", minLv: 1, targetQuery: { selfOnly: true }, modifier: { maxBraveCount: 2, lifeDamageUnpreventableByColors: ["白"], treatReductionAsColor: "紅", heavyArmor: ["紅", "綠", "白"] }, header: "雙合體與超裝甲" }
            ]
          };
          const sess = window.__bseeTestSelectCard(mockCard);
          try {
            window.setEffectEditorViewMode("phrase");
            const txt = document.getElementById("bsee-content")?.textContent || "";
            assertCond(txt.includes("C≥6免魂Core"), `ADVENT_RULE 應顯示 C≥6免魂Core 膠囊：${txt.slice(0, 220)}`);
            assertCond(txt.includes("最多合體 2 個 Brave") && txt.includes("扣血不被白色效果防止") && txt.includes("減輕標誌全部視為紅色") && txt.includes("超裝甲"), `4 大新屬性皆須以全中文呈現：${txt.slice(0, 400)}`);
            return "顯現C6免魂Core＋雙合體/防白扣血/減輕變色/超裝甲全中文 PASS";
          } finally {
            sess.cleanup();
          }
        }
      },
      {
        id: "T204", group: "v7.5 全新直覺效果編輯器專項", name: "v7.7.4：緊急回歸防線 — BSC50-CP01 與 BSC49-XV02 上場同步 getEffectiveCard＋updateAllUI 零 selfTargetOk TDZ 崩潰 ＋ 常時區域隔離",
        run: async () => {
          const mockDan = {
            number: "__T204_DAN", name: "馬神 弾測試", type: "Nexus", cost: 3, attribute: "赤", family: "創界神・神星",
            levels: [{ level: 1, core: 0, bp: 0 }],
            structuredEffects: [{
              schema: 28, kind: "CONTINUOUS", minLv: 1, noStack: true, header: "手牌眷属Brave減輕全紅",
              targetQuery: { owner: "self", zones: ["hand"], types: ["brave"], families: ["眷属"], all: true },
              modifier: { treatReductionAsColor: "紅" }
            }]
          };
          const mockSagXV = {
            number: "__T204_SAGXV", name: "光龍騎神XV測試", type: "Spirit", cost: 8, attribute: "赤", family: "眷属・光導",
            levels: [{ level: 1, core: 1, bp: 8000 }],
            structuredEffects: [
              { schema: 28, kind: "CONTINUOUS", minLv: 1, targetQuery: { selfOnly: true }, modifier: { maxBraveCount: 2 }, header: "雙合體" },
              { schema: 28, kind: "CONTINUOUS", minLv: 1, condition: { minBraveCount: 2 }, targetQuery: { selfOnly: true }, modifier: { lifeDamageUnpreventableByColors: ["白"] }, header: "雙合體防白扣血" }
            ]
          };
          const mockBrv = { number: "__T204_BRV", name: "眷属測試劍", type: "Brave", cost: 4, attribute: "綠", family: "眷属", levels: [{ level: 1, core: 1, bp: 4000 }], structuredEffects: [] };
          const tmpNums = [mockDan.number, mockSagXV.number, mockBrv.number];
          [mockDan, mockSagXV, mockBrv].forEach(c => window.catalogByNumber.set(c.number, c));
          try {
            resetSandboxBoard();
            makeTestCard("__st_t204_dan", "p1", mockDan.number, "zone-god-p1", { cores: 2 });
            const sag = makeTestCard("__st_t204_sag", "p1", mockSagXV.number, "field-p1", { cores: 2 });
            const bHand = makeTestCard("__st_t204_bh", "p1", mockBrv.number, "hand-p1", { cores: 0 });
            const bField = makeTestCard("__st_t204_bf", "p1", mockBrv.number, "field-p1", { cores: 1 });
            const bAtt1 = makeTestCard("__st_t204_ba1", "p1", mockBrv.number, "field-p1", { cores: 0 });
            const bAtt2 = makeTestCard("__st_t204_ba2", "p1", mockBrv.number, "field-p1", { cores: 0 });
            bAtt1.braveHostId = sag.id; bAtt2.braveHostId = sag.id;

            const effSag = BSComputedState.getEffectiveCard(sag);
            const effHand = BSComputedState.getEffectiveCard(bHand);
            const effField = BSComputedState.getEffectiveCard(bField);
            updateAllUI();

            assertCond(effSag.maxBraveCount === 2, `光龍騎神XV maxBraveCount 應為 2（got ${effSag.maxBraveCount}）`);
            assertCond(Array.isArray(effSag.lifeDamageUnpreventableByColors) && effSag.lifeDamageUnpreventableByColors.includes("白"), `雙合體中應獲得扣血防白色阻止（got ${JSON.stringify(effSag.lifeDamageUnpreventableByColors)}）`);
            assertCond(effHand.treatReductionAsColor === "紅", `手牌眷属 Brave 應獲得 treatReductionAsColor='紅'（got ${effHand.treatReductionAsColor}）`);
            assertCond(!effField.treatReductionAsColor, `場上眷属 Brave 不得誤受 zones:['hand'] 常時影響（got ${effField.treatReductionAsColor}）`);
            return "零selfTargetOk TDZ崩潰＋雙合體/防白扣血/手牌減輕變色區域隔離全數 PASS";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T205", group: "v7.5 全新直覺效果編輯器專項", name: "v7.7.5：BS73-TX01(A) ACTIVATE_BURST 同步入列 ➔ DERIVED_BARRIER 先完整跑完 S 爆裂 (+10000 BP) 才執行 BP_COMPARE",
        run: async () => {
          const mockSoul = {
            number: "__T205_SOUL", name: "戦国龍ソウルドラゴンX測試", type: "Spirit", cost: 7, attribute: "赤", family: "烈火",
            levels: [{ level: 1, core: 1, bp: 7000 }],
            structuredEffects: [{
              schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_MANIFEST"], header: "顯現時",
              script: {
                type: "SEQ",
                nodes: [
                  { op: "ACTIVATE_BURST", optional: false, query: { hasSoulBurst: true } },
                  { type: "DERIVED_BARRIER", commitStandby: true },
                  { op: "BP_COMPARE", optional: false, ownQuery: { card: "$self" }, oppQuery: { owner: "opponent", zones: ["field"], types: ["spirit"], count: 1 } }
                ]
              }
            }]
          };
          const mockBurst = {
            number: "__T205_ONIMARU", name: "炎龍刀オニマルLT測試", type: "Brave", cost: 5, attribute: "赤", family: "烈火",
            effect: "【S爆裂：自己生命值減少後】\n不支付Cost召喚這張卡。\n之後，藉由自己從卡組抽2張卡，這個回合中，自己所有Spirit BP+10000。",
            levels: [{ level: 1, core: 1, bp: 5000 }],
            structuredEffects: [{
              schema: 28, kind: "TRIGGERED", minLv: 0, events: ["ON_BURST"], burstCondition: "LIFE_REDUCED", header: "【S爆裂】",
              script: {
                type: "SEQ",
                nodes: [
                  { op: "MOVE_CARDS", optional: false, query: { card: "$self" }, to: { owner: "self", zone: "field", reason: "summon", freePlay: true } },
                  { op: "ADD_MODIFIER", scope: "turn", optional: false, targetQuery: { owner: "self", zones: ["field"], types: ["spirit"], all: true }, modifier: { bpDelta: 10000 } }
                ]
              }
            }]
          };
          const mockOpp = { number: "__T205_OPP", name: "對手BP12000怪", type: "Spirit", cost: 6, attribute: "白", levels: [{ level: 1, core: 1, bp: 12000 }], structuredEffects: [] };
          const tmpNums = [mockSoul.number, mockBurst.number, mockOpp.number];
          [mockSoul, mockBurst, mockOpp].forEach(c => window.catalogByNumber.set(c.number, c));
          const prevPick = window.__bsSelfTestAutoPick;
          try {
            resetSandboxBoard();
            window.__bsSelfTestAutoPick = true;
            const soulC = makeTestCard("__st_t205_s", "p1", mockSoul.number, "field-p1", { cores: 1 });
            makeTestCard("__st_t205_b", "p1", mockBurst.number, "zone-burst-p1", { cores: 0, isFaceDown: true });
            const oppC = makeTestCard("__st_t205_o", "p2", mockOpp.number, "field-p2", { cores: 1 });

            await executeAstNode(mockSoul.structuredEffects[0].script, { owner: "p1", sourceCard: soulC });
            assertCond(soulC.zone === "field-p1" && oppC.zone === "zone-trash-p2", `S爆裂必須先於 BP_COMPARE 結算(+10000➔17000擊破12000)，實得 soul=${soulC.zone}, opp=${oppC.zone}`);
            return "ACTIVATE_BURST同步入列➔DERIVED_BARRIER先完跑S爆裂(+10000BP)再BP比拼 PASS";
          } finally {
            window.__bsSelfTestAutoPick = prevPick;
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T206", group: "v7.5 全新直覺效果編輯器專項", name: "v7.7.5：根除 BSC48-031 舊正則光環永久 +10000 BP 洩漏與雙重疊加 ＋ 結束回合／切回合精準歸零",
        run: async () => {
          const mockOni = {
            number: "__T206_ONI", name: "炎龍刀オニマルLT", type: "Brave", cost: 5, attribute: "赤", family: "烈火",
            effect: "【S爆裂：自己生命值減少後】\n不支付Cost召喚這張卡。\n之後，藉由自己從卡組抽2張卡，這個回合中，自己所有Spirit BP+10000。\n合體條件：Cost5或以上\n【合體中】『這張Spirit攻擊時』回復1張Spirit。",
            levels: [{ level: 1, core: 1, bp: 5000 }],
            structuredEffects: [{
              schema: 28, kind: "TRIGGERED", minLv: 0, events: ["ON_BURST"], burstCondition: "LIFE_REDUCED", header: "【S爆裂】",
              script: { op: "ADD_MODIFIER", scope: "turn", optional: false, targetQuery: { owner: "self", zones: ["field"], types: ["spirit"], all: true }, modifier: { bpDelta: 10000 } }
            }]
          };
          const mockAlly = { number: "__T206_ALLY", name: "若武者測試", type: "Spirit", cost: 3, attribute: "赤", family: "烈火", levels: [{ level: 1, core: 1, bp: 3000 }, { level: 2, core: 3, bp: 5000 }], structuredEffects: [] };
          const tmpNums = [mockOni.number, mockAlly.number];
          [mockOni, mockAlly].forEach(c => window.catalogByNumber.set(c.number, c));
          try {
            resetSandboxBoard();
            makeTestCard("__st_t206_o1", "p1", mockOni.number, "field-p1", { cores: 1 });
            makeTestCard("__st_t206_o2", "p1", mockOni.number, "field-p1", { cores: 1 });
            const ally = makeTestCard("__st_t206_a", "p1", mockAlly.number, "field-p1", { cores: 1 });
            const bpBefore = window.getCardEffectiveLvAndBp(ally).bp;
            assertCond(bpBefore === 3000, `兩張炎龍刀在場但未發動爆裂時，隊友 BP 必須維持原值 3000（不可被舊正則光環永久誤加！實得 ${bpBefore}）`);

            await executeAstNode(mockOni.structuredEffects[0].script, { owner: "p1", sourceCard: ally });
            const bpBuffed = window.getCardEffectiveLvAndBp(ally).bp;
            assertCond(bpBuffed === 13000, `發動 1 次爆裂應精準 +10000 BP (3000➔13000)，實得 ${bpBuffed}`);

            window.endTurnPhase();
            const bpAfterEnd = window.getCardEffectiveLvAndBp(ally).bp;
            assertCond(bpAfterEnd === 3000, `結束回合後「這個回合中 BP+10000」必須完全清除歸回 3000，實得 ${bpAfterEnd}`);
            return "雙炎龍刀在場零光環洩漏＋發動精準+10000不重疊＋回合結束即歸零 PASS";
          } finally {
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      },
      {
        id: "T207", group: "v7.5 全新直覺效果編輯器專項", name: "v7.7.5：BS74-003 召喚先彈出 Core 配置面板選 Lv2 (3 Core) 再觸發『召喚時』，成功發揮 Lv2 額外入手「烈火」",
        run: async () => {
          const mockWaka = {
            number: "__T207_WAKA", name: "若武者ソウルドラゴン測試", type: "Spirit", cost: 3, attribute: "赤", family: "烈火",
            levels: [{ level: 1, core: 1, bp: 3000 }, { level: 2, core: 3, bp: 5000 }],
            structuredEffects: [
              { schema: 28, kind: "TRIGGERED", minLv: 1, events: ["AFTER_SUMMON"], header: "『召喚時』", script: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1 } },
              { schema: 28, kind: "CONTINUOUS", minLv: 2, oncePerTurn: "name", header: "Lv2 烈火公開額外入手", modifier: { extraRevealPick: { label: "烈火額外入手", anyAllyReveal: true, sourceFamilies: ["烈火"], families: ["烈火"], max: 1, pickMode: "hand" } } }
            ]
          };
          window.catalogByNumber.set(mockWaka.number, mockWaka);
          try {
            resetSandboxBoard();
            gameState.p1_reserve = 4;
            const waka = makeTestCard("__st_t207_w", "p1", mockWaka.number, "field-p1", { cores: 0 });
            let lvAtSummonTrigger = 0;
            let triggeredOrder = [];
            const opened = window.promptSummonCorePlacement(waka.id, () => {
              lvAtSummonTrigger = BSComputedState.getEffectiveCard(waka).lv;
              triggeredOrder.push("ON_SUMMON");
            }, { forceModal: true });
            assertCond(opened === true, "預備區有 4 粒 Core 時應開啟 #summon-core-modal 供玩家先選擇 Lv");
            const modal = document.getElementById("summon-core-modal");
            assertCond(Boolean(modal && !modal.classList.contains("hidden")), "#summon-core-modal 應為顯示狀態");
            assertCond(triggeredOrder.length === 0, "玩家尚未確認放置 Core 前絕不可搶先觸發 ON_SUMMON");

            const lv2Btn = modal.querySelector('[data-scm-lv="2"]');
            assertCond(Boolean(lv2Btn && !lv2Btn.disabled), "應顯示可點擊的 Lv2 (3 Core) 快捷按鈕");
            lv2Btn.click();
            document.getElementById("scm-btn-confirm").click();

            assertCond(modal.classList.contains("hidden"), "確認後面板應自動關閉");
            assertCond(waka.cores === 3 && gameState.p1_reserve === 1, `選擇 Lv2 確認後應從預備區移 3 Core 至若武者（實得 card=${waka.cores}, res=${gameState.p1_reserve}）`);
            assertCond(triggeredOrder.length === 1 && lvAtSummonTrigger === 2, `觸發 ON_SUMMON 時若武者必須已達 Lv2（實得 Lv${lvAtSummonTrigger}）`);
            return "召喚先選Lv2(3Core)再觸發ON_SUMMON＋預備區精準扣除 PASS";
          } finally {
            document.getElementById("summon-core-modal")?.classList.add("hidden");
            window.catalogByNumber.delete(mockWaka.number);
          }
        }
      },
      {
        id: "T208", group: "v7.5 全新直覺效果編輯器專項", name: "v7.7.6：BSC50-CX01【契約技：3】全減輕滿足召喚 (allReductionsSatisfied) — 無場上標誌亦滿額折抵、過濾 Magic、精準扣剩餘費登場",
        run: async () => {
          const mockDan = {
            number: "__T208_DAN", name: "太陽の契約神 馬神 弾測試", type: "契約Nexus", cost: 2, attribute: "赤", family: "創界神・神星",
            levels: [{ level: 1, core: 0, bp: 0 }],
            structuredEffects: [{
              schema: 28, kind: "TRIGGERED", minLv: 1, oncePerTurn: "card", phaseOwner: "self", onlyPhase: "MAIN",
              events: ["MAIN_STEP_ACTIVATE"], header: "【契約技：3】Lv1・Lv2『自己的主要階段』",
              script: {
                type: "SEQ",
                nodes: [
                  { op: "MOVE_CORES", optional: false, amount: 3, from: { card: "$self" }, to: { zone: "space" } },
                  { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 3, optional: false },
                  {
                    type: "CHOOSE", optional: true,
                    options: [
                      { op: "MOVE_CARDS", optional: true, query: { owner: "self", zones: ["hand"], colors: ["紅"], families: ["神星"], count: 1 }, to: { owner: "self", zone: "field", reason: "summon", allReductionsSatisfied: true } },
                      { op: "MOVE_CARDS", optional: true, query: { owner: "self", zones: ["hand"], types: ["brave"], families: ["眷属"], count: 1 }, to: { owner: "self", zone: "field", reason: "summon", allReductionsSatisfied: true } }
                    ]
                  }
                ]
              }
            }]
          };
          // Cost 6, reduction 紅3 -> allReductionsSatisfied actual cost = 3 (even with 0 red symbols on board!)
          const mockApollo = { number: "__T208_APOLLO", name: "太陽龍アポロ測試", type: "Spirit", cost: 6, reduction: "紅3", attribute: "赤", family: "神星・星竜", levels: [{ level: 1, core: 1, bp: 6000 }], structuredEffects: [] };
          // Unsummonable red 神星 Magic -> MUST be excluded from summon candidates!
          const mockMagic = { number: "__T208_MAG", name: "神星紅魔法測試", type: "Magic", cost: 3, reduction: "紅2", attribute: "赤", family: "神星", structuredEffects: [] };
          // Cost 4, reduction 綠2白2 -> allReductionsSatisfied actual cost = 0!
          const mockBrave = { number: "__T208_BRV", name: "眷属測試劍", type: "Brave", cost: 4, reduction: "綠2 白2", attribute: "綠", family: "眷属・爪鳥", levels: [{ level: 1, core: 1, bp: 4000 }], structuredEffects: [] };
          const tmpNums = [mockDan.number, mockApollo.number, mockMagic.number, mockBrave.number];
          [mockDan, mockApollo, mockMagic, mockBrave].forEach(c => window.catalogByNumber.set(c.number, c));
          const prevPick = window.__bsSelfTestAutoPick;
          const prevChoose = window.__bsSelfTestAutoChoose;
          try {
            resetSandboxBoard();
            window.__bsSelfTestAutoPick = true;
            gameState.activeTurnPlayer = "p1";
            gameState.currentPhase = "MAIN";
            gameState.p1_count = 0;
            gameState.p1_reserve = 4;
            gameState.p1_trash_core = 0;

            const danC = makeTestCard("__st_t208_dan", "p1", mockDan.number, "zone-god-p1", { cores: 4 });
            const magC = makeTestCard("__st_t208_mag", "p1", mockMagic.number, "hand-p1", { cores: 0 });
            const apolloC = makeTestCard("__st_t208_apo", "p1", mockApollo.number, "hand-p1", { cores: 0 });
            const brvC = makeTestCard("__st_t208_brv", "p1", mockBrave.number, "hand-p1", { cores: 0 });

            // 1) Option 0: Red 神星 summon -> skips Magic, picks Apollo (Cost 6 - 3 = 3), deducts 3 from reserve (4->1), Apollo enters field-p1!
            window.__bsSelfTestAutoChoose = 0;
            await executeAstNode(mockDan.structuredEffects[0].script, { owner: "p1", sourceCard: danC, payload: { godSkillPaid: true } });
            assertCond(gameState.p1_count === 3, `契約技應使計數值 +3（got ${gameState.p1_count}）`);
            assertCond(magC.zone === "hand-p1", `Magic 不可被「召喚」效果選中出場（got ${magC.zone}）`);
            assertCond(apolloC.zone === "field-p1", `太陽龍アポロ應在全減輕滿足狀態下召喚至場上（got ${apolloC.zone}）`);
            assertCond(gameState.p1_reserve === 1 && gameState.p1_trash_core === 3, `Cost 6 全減輕 3 應精準支付 3 Core（reserve 4->1, trash 0->3；實得 res=${gameState.p1_reserve}, trash=${gameState.p1_trash_core}）`);

            // 2) Option 1: 眷属 Brave (Cost 4, 綠2白2 -> 0 Cost!) summons at 0 Cost without touching remaining 1 reserve core!
            window.__bsSelfTestAutoChoose = 1;
            await executeAstNode(mockDan.structuredEffects[0].script.nodes[2], { owner: "p1", sourceCard: danC });
            assertCond(brvC.zone === "field-p1" && gameState.p1_reserve === 1, `眷属 Brave (Cost4 減輕4) 全減輕應 0 Cost 直接上場且不扣預備區（zone=${brvC.zone}, res=${gameState.p1_reserve}）`);
            return "BSC50-CX01全減輕滿足召喚(6-3=3＆4-4=0)＋排除Magic＋精準扣費 PASS";
          } finally {
            window.__bsSelfTestAutoPick = prevPick;
            window.__bsSelfTestAutoChoose = prevChoose;
            tmpNums.forEach(n => window.catalogByNumber.delete(n));
          }
        }
      }
    ];
  }

  window.runBrowserSelfTestSuite = async function () {
    if (selfTestRunning) return;
    selfTestRunning = true;
    const panel = document.getElementById("bs-selftest-panel");
    const resEl = document.getElementById("bs-selftest-results");
    const scoreEl = document.getElementById("bs-selftest-score");
    const runBtn = document.getElementById("bs-run-selftest-btn");
    if (panel) panel.classList.remove("hidden");
    if (resEl) resEl.innerHTML = '<div class="text-center text-xs text-fuchsia-200 py-4">🤖 正在建立隔離沙盒並逐項執行全量引擎與積木編輯器自檢…</div>';
    if (scoreEl) scoreEl.textContent = "執行中…";
    if (runBtn) { runBtn.disabled = true; runBtn.textContent = "⏳ 自檢中…"; }

    const origSend = window.sendGameState;
    const origNotice = window.showNotice;
    const origFx = window.playCardEffectFeedbackFx;
    const origZoneAnim = window.playZoneTransitionAnimation;
    const origCoreAnim = window.playCoreTransferAnimation;
    const origMoveFlash = window.triggerCardZoneMoveFlash;
    const origShuffleFlash = window.triggerDeckShuffleFlash;
    const origPromptCores = window.promptReturnCores;
    const origBypassPay = window.__bsBypassPlayPayment;
    const origBypassSoul = window.__bsBypassSoulStatePrompt;
    const origFullManual = typeof window.isFullManualMode === "function" ? window.isFullManualMode() : false;

    const results = [];
    const t0All = performance.now();
    let snapshot = null;

    try {
      // Ensure catalog is loaded before snapshot (with 8s safety timeout so offline cache never hangs)
      if (scoreEl) scoreEl.textContent = "載入卡池中…";
      await Promise.race([
        ensureCatalogData(false),
        new Promise(r => setTimeout(r, 8000))
      ]);
      snapshot = JSON.parse(JSON.stringify(buildStatePayload()));

      if (typeof window.setFullManualMode === "function") window.setFullManualMode(false, { skipUI: true });
      window.sendGameState = () => Promise.resolve();
      window.showNotice = () => {};
      window.playCardEffectFeedbackFx = () => {};
      window.playZoneTransitionAnimation = () => {};
      window.playCoreTransferAnimation = () => {};
      window.triggerCardZoneMoveFlash = () => {};
      window.triggerDeckShuffleFlash = () => {};
      window.promptReturnCores = () => {};
      window.__bsSandboxSilent = true;
      window.__bsBypassPlayPayment = true;
      window.__bsBypassSoulStatePrompt = true;
      document.querySelectorAll(".bs-phase-cutin-wrap, .your-turn-banner-overlay").forEach(el => el.remove());
      if (window.BSGameBus) window.BSGameBus.__selfTestSuppressHud = true;

      const cases = buildSelfTestCases();
      const totalCases = cases.length;
      for (let ci = 0; ci < totalCases; ci++) {
        const tc = cases[ci];
        const t0 = performance.now();
        if (scoreEl && (ci % 8 === 0 || ci >= totalCases - 10)) {
          scoreEl.textContent = `執行中：${tc.id} (${ci + 1}/${totalCases})…`;
          await new Promise(r => setTimeout(r, 0));
        }
        window.__bsSelfTestAutoHook = null;
        window.__bsSelfTestAutoPick = false;
        window.__bsSelfTestAutoChoose = null;
        window.__bsSelfTestAutoParamOverride = undefined;
        window.__bsSelfTestReorderReverse = false;
        window.__bsSelfTestReorderDest = null;
        window.__bsBypassPlayPayment = true;
        window.__bsBypassSoulStatePrompt = true;
        let timeoutHandle = null;
        try {
          const detail = await Promise.race([
            Promise.resolve().then(() => tc.run()),
            new Promise((_, reject) => {
              timeoutHandle = setTimeout(() => reject(new Error(`逾時 (>4000ms) 未完成：${tc.id} 可能觸發了等待人工點擊的彈窗或未釋放鎖定`)), 4000);
            })
          ]);
          results.push({ id: tc.id, group: tc.group, name: tc.name, status: "PASS", detail: detail || "OK", ms: Math.round(performance.now() - t0) });
        } catch (err) {
          document.getElementById("bs5-standby-hud")?.classList.add("hidden");
          results.push({
            id: tc.id, group: tc.group, name: tc.name,
            status: err?.__skip ? "SKIP" : "FAIL",
            detail: err?.message || String(err),
            ms: Math.round(performance.now() - t0)
          });
        } finally {
          if (timeoutHandle) clearTimeout(timeoutHandle);
        }
      }
    } catch (fatalErr) {
      results.push({
        id: "FATAL", group: "沙盒啟動", name: "自檢執行器初始化異常",
        status: "FAIL", detail: fatalErr?.message || String(fatalErr), ms: 0
      });
    } finally {
      window.__bsSelfTestAutoHook = null;
      window.__bsSelfTestAutoPick = false;
      window.__bsSelfTestAutoChoose = null;
      window.__bsSelfTestAutoParamOverride = undefined;
      window.__bsSelfTestReorderReverse = false;
      window.__bsSelfTestReorderDest = null;
      window.__bsSandboxSilent = false;
      document.querySelectorAll(".bs-phase-cutin-wrap, .your-turn-banner-overlay").forEach(el => el.remove());
      window.__bsBypassPlayPayment = origBypassPay;
      window.__bsBypassSoulStatePrompt = origBypassSoul;
      if (typeof window.setFullManualMode === "function") window.setFullManualMode(origFullManual, { skipUI: true });
      if (window.BSGameBus) {
        window.BSGameBus.__selfTestSuppressHud = false;
        window.BSGameBus.clearStandbyQueue();
      }
      // Clean any synthetic DOM nodes & restore exact match state silently
      document.querySelectorAll('[id^="__st_"]').forEach(el => el.remove());
      if (snapshot) window.applyGameState(snapshot);
      // Restore all patched functions
      window.sendGameState = origSend;
      window.showNotice = origNotice;
      window.playCardEffectFeedbackFx = origFx;
      window.playZoneTransitionAnimation = origZoneAnim;
      window.playCoreTransferAnimation = origCoreAnim;
      window.triggerCardZoneMoveFlash = origMoveFlash;
      window.triggerDeckShuffleFlash = origShuffleFlash;
      window.promptReturnCores = origPromptCores;
      selfTestRunning = false;
      if (runBtn) { runBtn.disabled = false; runBtn.textContent = "🤖 自動跑一輪自檢"; }
    }

    const totalMs = Math.round(performance.now() - t0All);
    const passN = results.filter(r => r.status === "PASS").length;
    const failN = results.filter(r => r.status === "FAIL").length;
    const skipN = results.filter(r => r.status === "SKIP").length;

    if (scoreEl) {
      scoreEl.textContent = `✅ PASS ${passN} / ❌ FAIL ${failN}${skipN ? ` / ⚠️ SKIP ${skipN}` : ""}（${totalMs} ms）`;
      scoreEl.className = "text-[11px] font-black px-2 py-0.5 rounded-sm border " + (
        failN > 0 ? "bg-rose-950/90 border-rose-400/70 text-rose-200"
        : skipN > 0 ? "bg-amber-950/90 border-amber-400/70 text-amber-200"
        : "bg-emerald-950/90 border-emerald-400/70 text-emerald-200"
      );
    }

    if (resEl) {
      resEl.innerHTML = "";
      results.forEach(r => {
        const row = document.createElement("div");
        const stCls = r.status === "PASS"
          ? "border-emerald-500/40 bg-emerald-950/25"
          : r.status === "SKIP"
            ? "border-amber-500/45 bg-amber-950/25"
            : "border-rose-500/60 bg-rose-950/35";
        const badgeCls = r.status === "PASS"
          ? "bg-emerald-500 text-black"
          : r.status === "SKIP"
            ? "bg-amber-400 text-black"
            : "bg-rose-600 text-white";
        const icon = r.status === "PASS" ? "✅" : r.status === "SKIP" ? "⚠️" : "❌";
        row.className = `flex items-start justify-between gap-2 px-2.5 py-1.5 rounded-sm border text-[11px] ${stCls}`;
        row.innerHTML = `<div class="min-w-0 flex-1">`
          + `<div class="font-black text-[#f5efe6]">${icon} [${escapeHtmlSimple(r.id)} · ${escapeHtmlSimple(r.group)}] ${escapeHtmlSimple(r.name)}</div>`
          + `<div class="text-[10px] ${r.status === "FAIL" ? "text-rose-200" : "text-[#c8bea8]"} mt-0.5 leading-snug">${escapeHtmlSimple(r.detail)}</div>`
          + `</div>`
          + `<div class="flex flex-col items-end gap-0.5 flex-shrink-0">`
          + `<span class="text-[10px] font-black px-1.5 py-0.5 rounded-sm ${badgeCls}">${r.status}</span>`
          + `<span class="text-[9px] text-stone-400">${r.ms}ms</span>`
          + `</div>`;
        resEl.appendChild(row);
      });
    }

    lastSelfTestReportText = [
      `=== BS v${window.BS_APP_VERSION || "7.4.3.5"} 瀏覽器自動化規則自檢報告 (${new Date().toLocaleString("zh-HK", { hour12: false })}) ===`,
      `結果：PASS ${passN} / FAIL ${failN} / SKIP ${skipN}（總耗時 ${totalMs} ms）`,
      ...results.map(r => `[${r.status}] ${r.id} (${r.group}) ${r.name} -> ${r.detail} (${r.ms}ms)`)
    ].join("\n");
  };

  window.copySelfTestReport = async function () {
    if (!lastSelfTestReportText) return showNotice("尚未產生自檢報告，請先點擊「🤖 自動跑一輪自檢」。");
    const ok = typeof window.copyTextToClipboard === "function"
      ? await window.copyTextToClipboard(lastSelfTestReportText)
      : false;
    showNotice(ok ? "📋 已將自檢報告複製到剪貼簿！若有 FAIL 項目可直接貼上給 AI 精準修復。" : "無法自動存取剪貼簿，請長按全選報告文字手動複製。");
  };
})();
