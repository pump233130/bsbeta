
(function () {
  "use strict";

  const AST_SCHEMA_VERSION = 28;
  const ALLOWED_OPS = new Set([
    "MOVE_CARDS", "MOVE_CORES", "MOVE_SOUL_CORE", "GRAN_RELEASE", "SET_CARD_STATE", "MODIFY_COUNTER",
    "ATTACH_CARD", "CHANGE_SWAP", "ADD_MODIFIER", "ACTIVATE_BURST", "INVOKE_CARD_EFFECT",
    "CONTROL_FLOW_PHASE", "REORDER_CARDS", "BP_COMPARE", "MANUAL_REMIND"
  ]);
  const ALLOWED_CTRL = new Set(["SEQ", "PAY_THEN", "IF", "CHOOSE", "REPEAT", "DERIVED_BARRIER", "PARAM_OVERRIDE", "TRAILING_MOD"]);
  const ALLOWED_KINDS = new Set(["TRIGGERED", "CONTINUOUS", "REPLACEMENT", "INTERRUPT", "ADVENT_RULE", "MIRAGE_RULE"]);
  const ALLOWED_SCOPES = new Set(["turn", "battle", "next_turn", "until_next_own_end", "until_opp_next_main_end", "event", "permanent"]);
  const ALLOWED_PRIORITIES = new Set(["normal", "immediate"]);

  const COLOR_MAP = {
    "紅": "紅", "赤": "紅", "红": "紅", "red": "紅",
    "紫": "紫", "purple": "紫",
    "綠": "綠", "緑": "綠", "绿": "綠", "green": "綠",
    "白": "白", "white": "白",
    "黃": "黃", "黄": "黃", "yellow": "黃",
    "藍": "藍", "青": "藍", "蓝": "藍", "blue": "藍"
  };

  function norm(s) {
    return String(s || "").normalize("NFKC").replace(/\r\n/g, "\n").trim();
  }
  function oppOf(side) { return side === "p1" ? "p2" : "p1"; }
  function sideOfCard(card) {
    if (!card) return "p1";
    const z = String(card.zone || "");
    if (z.endsWith("p2")) return "p2";
    if (z.endsWith("p1")) return "p1";
    return card.owner || "p1";
  }
  function parseColorsFromText(str) {
    const s = norm(str).replace(/黄泉|黃泉|青蛙|赤刃|白銀/g, "");
    const out = new Set();
    if (/6色|六色|全色/.test(s)) return ["紅", "紫", "綠", "白", "黃", "藍"];
    for (const [k, v] of Object.entries(COLOR_MAP)) {
      if (k.length === 1 && s.includes(k)) out.add(v);
      else if (k.length > 1 && new RegExp("\\b" + k + "\\b", "i").test(s)) out.add(v);
    }
    return [...out];
  }
  function getCardTypeKey(card, cat) {
    const t = norm(cat?.type || "").toLowerCase();
    if (/創界神|grandwalker/.test(t) || /創界神/.test(norm(cat?.family || "")) || card?.zone?.startsWith("zone-god-")) return "god";
    if (/ultimate|アルティメット/.test(t)) return "ultimate";
    if (/nexus|ネクサス/.test(t)) return "nexus";
    if (/brave|ブレイヴ/.test(t)) return "brave";
    if (/magic|マジック/.test(t)) return "magic";
    return "spirit";
  }
  function getCardFamilies(cat) {
    const base = norm(cat?.family || "").split(/[・･·‧•/／、,，\s「」『』]+/).filter(Boolean);
    const extra = typeof window.extractExtraFamiliesFromEffect === "function"
      ? window.extractExtraFamiliesFromEffect(cat?.effect || "") : [];
    return [...new Set([...base, ...extra])];
  }
  function getCardBaseCost(cat) {
    const n = Number(cat?.cost);
    return Number.isFinite(n) ? n : 0;
  }
  function getCardBaseSymbols(cat) {
    const raw = norm(cat?.symbol || "");
    if (!raw) return 1;
    let total = 0;
    const matches = [...raw.matchAll(/([紅赤紫綠緑白黃黄藍青神全])\s*[×xX*]?\s*(\d*)/g)];
    if (!matches.length) return 1;
    for (const m of matches) total += m[2] ? Math.max(1, Number(m[2])) : 1;
    return total || 1;
  }

  // =========================================================================
  // LAYER 4: 零手動 BS 語意編譯器 (BSRuleCompiler) ＋ 嚴格 Schema 驗證器
  // =========================================================================
  function maskQuotedSegments(text) {
    const slots = [];
    const masked = text.replace(/“[^”]*”|"[^"]*"/g, m => {
      const idx = slots.push(m) - 1;
      return `__Q${idx}__`;
    });
    return { masked, restore: s => s.replace(/__Q(\d+)__/g, (_, i) => slots[Number(i)] || "") };
  }

  function extractConditionObj(text) {
    const cond = {};
    const cMin = text.match(/(?:自己)?(?:計數值|カウント)(?:在)?\s*(\d+)\s*(?:點)?或以上|C(\d+)\+/i);
    if (cMin) cond.minCount = Number(cMin[1] || cMin[2]);
    const cMax = text.match(/(?:自己)?(?:計數值|カウント)(?:在)?\s*(\d+)\s*(?:點)?或以下/);
    if (cMax) cond.maxCount = Number(cMax[1]);
    const lifeMax = text.match(/(?:自己)?生命值(?:在)?\s*(\d+)\s*(?:點)?或以下/);
    if (lifeMax) cond.maxLife = Number(lifeMax[1]);
    const hasName = text.match(/自己有(?:卡名[:：])?「([^」]+)」(?:在場)?時|場上有自己的「([^」]+)」時/);
    if (hasName) cond.hasCardName = hasName[1] || hasName[2];
    const hasFamNex = text.match(/自己有持有系統[:：]「([^」]+)」的Nexus時/);
    if (hasFamNex) cond.hasOwnCard = { types: ["nexus", "god"], families: [hasFamNex[1]] };
    if (/對手手元區有Spirit卡\/Ultimate卡/.test(text)) cond.enemyOpenhandHas = { types: ["spirit", "ultimate"] };
    if (/6色標誌/.test(text)) {
      const f = text.match(/持有系統[:：]「([^」]+)」/);
      cond.minFamilyColors = { family: f ? f[1] : "", count: 6, types: ["spirit", "nexus"] };
    }
    const allyFamCntM = text.match(/自己有\s*(\d+)\s*張(?:以上)?持有系統[:：]「([^」]+)」的\s*Spirit/);
    if (allyFamCntM) {
      cond.minAllyFamilyCount = { family: allyFamCntM[2], count: Number(allyFamCntM[1]) };
    }
    return Object.keys(cond).length ? cond : null;
  }

  function isolateActionClause(sent) {
    const s = norm(sent);
    const parts = s.split(/[,，]/);
    if (parts.length <= 1) return s;
    const kept = [];
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i].trim();
      const isPrefixCond = i < parts.length - 1 && /(?:存在時|在場時|每有|計數值[^，,]*?時|期間|召喚時|配置時|破壞時|攻擊時|防禦時|回合1回|一個回合1次|每回合1次|然後|之後|如此做時|若如此做|那個時候)$/.test(p);
      if (isPrefixCond) continue;
      kept.push(p);
    }
    return kept.length ? kept.join("，") : s;
  }

  function parseTargetQueryFromClause(clause, defaultOwner = "opponent") {
    const targetTxt = isolateActionClause(clause);
    const q = { owner: defaultOwner, zones: ["field"] };
    if (/自己或(?:者)?對手/.test(targetTxt)) q.owner = "any";
    else if (/對手/.test(targetTxt)) q.owner = "opponent";
    else if (/自己/.test(targetTxt)) q.owner = "self";
    clause = targetTxt;

    const srcZoneClause = clause.replace(/(?:可以|須)?(?:返回|加入|放置(?:在|到|往)?|移至|移到|置於)(?:自己|對手)?(?:的)?(?:卡組(?:最)?[上下]方|卡組底|卡組頂|手牌|手元區?|廢棄區|除外區|爆裂區).*$/, "");
    const zones = [];
    if (/廢棄區/.test(srcZoneClause)) zones.push("trash");
    if (/手牌/.test(srcZoneClause)) zones.push("hand");
    if (/手元區?/.test(srcZoneClause)) zones.push("openhand");
    if (/爆裂/.test(srcZoneClause) && /設置中|捨棄對手|返回卡組|破壞/.test(clause)) zones.push("burst");
    if (/魂狀態/.test(srcZoneClause)) zones.push("soul_state");
    if (/創界神/.test(srcZoneClause)) zones.push("god");
    if (/卡組/.test(srcZoneClause) && /公開|捨棄|破棄/.test(clause)) zones.push("deck");
    if (zones.length) q.zones = [...new Set(zones)];

    const types = [];
    if (/Spirit|スピリット|戰魂/i.test(clause)) types.push("spirit");
    if (/Ultimate|アルティメット/i.test(clause)) types.push("ultimate");
    if (/創界神/.test(clause)) types.push("god");
    if (/Nexus|ネクサス/i.test(clause)) types.push("nexus");
    if (/Brave|ブレイヴ|合體/i.test(clause)) types.push("brave");
    if (/Magic|マジック/i.test(clause)) types.push("magic");
    if (types.length) q.types = [...new Set(types)];

    const famBlock = clause.match(/持有系統[:：](「[^」]+」(?:\/「[^」]+」)*)/);
    if (famBlock) q.families = [...famBlock[1].matchAll(/「([^」]+)」/g)].map(m => m[1]);
    const nameBlock = clause.match(/(?:卡名(?:包含|[:：])?|含有)(「[^」]+」(?:\/「[^」]+」)*)/);
    if (nameBlock) q.nameIncludes = [...nameBlock[1].matchAll(/「([^」]+)」/g)].map(m => m[1]);
    if (/純([紅赤紫綠緑白黃黄藍青])/.test(clause)) {
      const m = clause.match(/純([紅赤紫綠緑白黃黄藍青])/);
      q.pureColor = COLOR_MAP[m[1]] || m[1];
    } else {
      const cols = parseColorsFromText(clause.replace(/標誌/g, ""));
      if (cols.length && cols.length < 6) q.colors = cols;
    }

    const maxBp = clause.match(/BP\s*([\d,]+)\s*或以下/i);
    if (maxBp) q.maxBP = Number(maxBp[1].replace(/,/g, ""));
    const sumBp = clause.match(/(?:BP合計|合計最多BP|合計BP)\s*(?:至)?\s*([\d,]+)/i);
    if (sumBp) q.sumLimit = { field: "bp", max: Number(sumBp[1].replace(/,/g, "")) };
    const sumCost = clause.match(/合計(?:最多)?(?:Cost)?\s*(\d+)\s*(?:Cost)?/i);
    if (sumCost && /合計/.test(clause) && /Cost/i.test(clause)) q.sumLimit = { field: "cost", max: Number(sumCost[1]) };
    const sumLv = clause.match(/合計(?:最多)?Lv\s*(\d+)/i);
    if (sumLv) q.sumLimit = { field: "lv", max: Number(sumLv[1]) };
    const maxCost = clause.match(/Cost\s*(\d+)\s*或以下/i);
    if (maxCost) q.maxCost = Number(maxCost[1]);
    const minCost = clause.match(/Cost\s*(\d+)\s*或以上/i);
    if (minCost) q.minCost = Number(minCost[1]);
    const exactCosts = clause.match(/Cost\s*(\d+(?:\/\d+)+)/i);
    if (exactCosts) q.exactCosts = exactCosts[1].split("/").map(Number);
    const maxSym = clause.match(/(?:標誌\s*(\d+)\s*個或以下|(\d+)\s*個標誌或以下)/);
    if (maxSym) q.maxSymbols = Number(maxSym[1] || maxSym[2]);
    const minSym = clause.match(/(?:標誌\s*(\d+)\s*個或以上|(\d+)\s*個標誌或以上)/);
    if (minSym) q.minSymbols = Number(minSym[1] || minSym[2]);
    const maxCore = clause.match(/(?:放置|Core)\s*(\d+)\s*個?(?:Core)?或以下/);
    if (maxCore) q.maxCores = Number(maxCore[1]);
    const minCore = clause.match(/(?:放置|Core)\s*(\d+)\s*個?(?:Core)?或以上/);
    if (minCore) q.minCores = Number(minCore[1]);
    const exactCore = clause.match(/放置\s*(\d+)\s*個Core的/);
    if (exactCore && !minCore && !maxCore) q.exactCores = Number(exactCore[1]);

    if (/最高BP|BP最高/.test(clause)) q.mode = "highest_bp";
    else if (/最低BP|BP最低/.test(clause)) q.mode = "lowest_bp";
    else if (/最高Cost|Cost最高/.test(clause)) q.mode = "highest_cost";
    else if (/最低Cost|Cost最低/.test(clause)) q.mode = "lowest_cost";
    if (/疲勞狀態/.test(clause)) q.exhaustedOnly = true;
    if (/不同卡名|卡名不同/.test(clause)) q.distinctName = true;
    if (/以外/.test(clause)) q.excludeSelf = true;
    if (/防禦中的/.test(clause)) q.blockingOnly = true;

    if (/全部|所有/.test(clause) && !/全部手牌/.test(clause)) {
      q.all = true;
    } else {
      const cnt = clause.match(/(?:最多)?(\d+)\s*[張個]/);
      q.count = cnt ? Number(cnt[1]) : 1;
      if (/最多|隨意數量|任意數量/.test(clause)) q.upTo = true;
      if (/隨意數量|任意數量/.test(clause) && !cnt) q.count = 99;
    }
    return q;
  }

  function compileSingleSentenceToAst(sentence, cardData) {
    const s = norm(sentence);
    if (!s) return null;
    const optional = /可以|可(?:將|以|使|回復|破壞|疲勞|公開|捨棄|召喚|配置|放置|發動)/.test(s) && !/須|必須/.test(s.slice(0, 12));

    if (/當作這張.*效果發揮|將記載於該卡牌上.*當作這張Spirit的效果發揮|發動這張Spirit的『這張Spirit召喚時』效果/.test(s)) {
      const targetTrigger = /攻擊時/.test(s) ? "AFTER_ATTACK_DECLARE" : (/召喚時/.test(s) ? "AFTER_SUMMON" : "FLASH_WINDOW");
      if (/這張Spirit的『這張Spirit召喚時』/.test(s)) {
        return { op: "INVOKE_CARD_EFFECT", source: "self", trigger: "AFTER_SUMMON", optional, text: s };
      }
      const fromZone = /手牌/.test(s) ? "hand" : (/手元/.test(s) ? "openhand" : "trash");
      const costTo = /除去|除外/.test(s) ? "exclude" : (/卡組下方|卡組底/.test(s) ? "deck_bottom" : "trash");
      const q = parseTargetQueryFromClause(s, "self");
      q.zones = [fromZone]; q.count = 1;
      return {
        type: "PAY_THEN", optional, text: s,
        cost: { op: "MOVE_CARDS", query: q, to: { owner: "self", zone: costTo }, saveAs: "copiedSrc", text: `支付對象移至 ${costTo}` },
        then: { op: "INVOKE_CARD_EFFECT", source: "$ctx.copiedSrc[0]", trigger: targetTrigger, asColorless: /無色|沒有顏色/.test(s), text: s }
      };
    }

    if (/Magic卡的\s*1\s*個Flash效果.*不支付Cost/.test(s)) {
      return {
        op: "INVOKE_CARD_EFFECT",
        sourceQuery: { owner: "self", zones: ["hand", "openhand"], types: ["magic"], count: 1 },
        trigger: "FLASH_WINDOW", freePlay: true, optional, text: s
      };
    }

    const revM = s.match(/(?:從自己卡組上(?:方)?公開|公開自己卡組上(?:方)?的?)\s*(\d+)\s*張/);
    if (revM) {
      const revParts = s.split(/[。\n]+/).map(x => x.trim()).filter(Boolean);
      const restPart = revParts.slice(1).reverse().find(p => /剩餘|其餘|須捨棄剩餘|捨棄剩餘/.test(p)) || revParts[revParts.length - 1] || "";
      const pickParts = revParts.slice(1).filter(p => p !== restPart);
      const pickClause = pickParts.join("。") || s;
      const restTo = /最上方或者最下方|上方或下方|卡組頂或卡組底/.test(restPart) ? "top_or_bottom"
        : (/捨棄剩餘|破棄|廢棄|捨棄/.test(restPart) ? "trash"
          : (/加入手牌|返回手牌/.test(restPart) && /剩餘|其餘/.test(restPart) ? "hand"
            : (/卡組(?:最)?上方|卡組頂/.test(restPart) ? "top" : "bottom")));
      const pickDest = /不支付Cost.*配置/.test(pickClause) ? "field"
        : (/不支付Cost.*召喚/.test(pickClause) ? "field"
          : (/放置[到在]手元/.test(pickClause) ? "openhand"
            : (/立刻.*發動/.test(pickClause) ? "activate_burst"
              : (/放置[到在]廢棄區|破棄/.test(pickClause) && !/加入手牌/.test(pickClause) ? "trash" : "hand"))));
      const q = parseTargetQueryFromClause(pickClause, "self");
      q.zones = ["deck"];
      if (/全部|隨意|任意數量/.test(pickClause)) { q.count = 99; q.upTo = true; delete q.all; }
      else { q.upTo = true; }
      const exclSelfM = pickClause.match(/「([^」]+)」以外/);
      if (exclSelfM) q.excludeNameExact = exclSelfM[1];
      if (/爆裂/.test(pickClause)) q.hasBurst = true;
      return {
        op: "MOVE_CARDS", mode: "reveal_deck", revealCount: Number(revM[1]),
        pickQuery: q, pickTo: { owner: "self", zone: pickDest, freePlay: /不支付Cost|免費/.test(pickClause), ...(pickDest === "openhand" ? { reason: "openhand" } : {}) },
        restTo, saveAs: "revealedPicked", optional, text: s
      };
    }

    const godSkillCost = s.match(/〔(?:[^〕]*?)這張Nexus(?:上|將)\s*(\d+)\s*個Core(?:須)?放置(?:在|到)空間[^〕]*〕\s*(.+)/);
    if (godSkillCost) {
      const rest = compileSingleSentenceToAst(godSkillCost[2], cardData) || { op: "ADD_MODIFIER", scope: "turn", modifier: { label: godSkillCost[2] }, text: godSkillCost[2] };
      return {
        type: "PAY_THEN", optional: false, text: s,
        cost: { op: "MOVE_CORES", from: { card: "$self" }, to: { zone: "space" }, amount: Number(godSkillCost[1]), text: `支付創界神 ${godSkillCost[1]} Core` },
        then: rest
      };
    }

    if (/破棄自己所有手牌|捨棄互相各自全部手牌/.test(s)) {
      const both = /互相/.test(s);
      return {
        op: "MOVE_CARDS",
        query: { owner: both ? "any" : "self", zones: both ? ["hand", "openhand"] : ["hand"], all: true },
        to: { owner: "card_owner", zone: "trash" }, saveAs: "discarded", optional, text: s
      };
    }
    const discM = s.match(/(?:捨棄|破棄)(?:自己(?:手牌中)?|自己的)?\s*(\d+)\s*張(?:.*?)手牌/);
    if (discM && !/卡組/.test(s)) {
      const q = parseTargetQueryFromClause(s, "self");
      q.zones = ["hand"]; q.count = Number(discM[1]); q.all = false;
      return { op: "MOVE_CARDS", query: q, to: { owner: "self", zone: "trash" }, saveAs: "discarded", optional, text: s };
    }

    const millM = s.match(/(?:從(自己|對手)卡組上(?:方)?(?:捨棄|破棄)|(?:捨棄|破棄)(自己|對手)卡組上(?:方)?(?:的)?)\s*(\d+)\s*張/);
    if (millM) {
      const who = (millM[1] || millM[2]) === "對手" ? "opponent" : "self";
      return {
        op: "MOVE_CARDS",
        query: { owner: who, zones: ["deck"], position: "top", count: Number(millM[3]), upTo: /最多/.test(s) },
        to: { owner: who, zone: "trash" }, saveAs: "milled", optional, text: s
      };
    }
    if (/【粉碎】|破棄對手卡組上與這個Spirit的Lv相同數量/.test(s)) {
      return {
        op: "MOVE_CARDS",
        query: { owner: "opponent", zones: ["deck"], position: "top", countExpr: "selfLv()" },
        to: { owner: "opponent", zone: "trash" }, saveAs: "milled", optional: false, text: s
      };
    }

    const cntM = s.match(/(?:自己)?(?:計數值|カウント)(?:須)?\s*([+-])\s*(\d+)/);
    if (cntM) {
      const capM = s.match(/(?:計數值)?最多為\s*(\d+)\s*點?/);
      return {
        op: "MODIFY_COUNTER", owner: "self", stat: "count",
        delta: (cntM[1] === "-" ? -1 : 1) * Number(cntM[2]),
        ...(capM ? { maxCap: Number(capM[1]) } : {}),
        optional, text: s
      };
    }

    const drawUntil = s.match(/抽牌.*?直至有\s*(\d+)\s*張手牌/);
    if (drawUntil) {
      return {
        op: "MOVE_CARDS",
        query: { owner: "self", zones: ["deck"], position: "top", countExpr: `max(0, ${Number(drawUntil[1])} - ownHandCount())` },
        to: { owner: "self", zone: "hand" }, optional, text: s
      };
    }
    const drawM = s.match(/(?:從(?:自己)?(?:卡組|牌組)(上|下|最下方)?|自己)抽(?:最多)?\s*(\d+)\s*張/);
    if (drawM) {
      return {
        op: "MOVE_CARDS",
        query: { owner: "self", zones: ["deck"], position: /下/.test(drawM[1] || "") ? "bottom" : "top", count: Number(drawM[2]) },
        to: { owner: "self", zone: "hand" }, optional, text: s
      };
    }

    const lifeSetM = s.match(/生命值區.*?直至變成\s*(\d+)\s*點/);
    if (lifeSetM) {
      return { op: "MOVE_CORES", from: { zone: "space" }, to: { owner: "self", zone: "life" }, amountExpr: `max(0, ${Number(lifeSetM[1])} - ownLife())`, optional, text: s };
    }
    const lifeDmgM = s.match(/對手生命值區(?:的)?(?:最多)?\s*(\d+)\s*個Core(?:.*?)(空間|廢棄區|預備區)/);
    if (lifeDmgM) {
      const dest = lifeDmgM[2] === "空間" ? "space" : (lifeDmgM[2] === "廢棄區" ? "trash_core" : "reserve");
      return { op: "MOVE_CORES", from: { owner: "opponent", zone: "life" }, to: { owner: "opponent", zone: dest }, amount: Number(lifeDmgM[1]), optional, text: s };
    }
    const lifeAddM = s.match(/從空間(?:將|取)\s*(\d+)\s*個Core放置(?:在|到|移至)自己(?:的)?生命值區/);
    if (lifeAddM) {
      return { op: "MOVE_CORES", from: { zone: "space" }, to: { owner: "self", zone: "life" }, amount: Number(lifeAddM[1]), optional, text: s };
    }

    const godDrain = s.match(/對手創界神Nexus上(?:的)?\s*(\d+)\s*個Core(?:.*?)(?:空間|廢棄區)/);
    if (godDrain) {
      return { op: "MOVE_CORES", from: { query: { owner: "opponent", zones: ["god"], count: 1 } }, to: { zone: "space" }, amount: Number(godDrain[1]), optional, text: s };
    }
    const godAdd = s.match(/創界神Nexus.*?Core\s*\+\s*(\d+)|\+\s*(\d+)\s*個Core/);
    if (godAdd && /創界神/.test(s)) {
      const q = parseTargetQueryFromClause(s, "self"); q.zones = ["god"]; q.count = 1;
      return { op: "MOVE_CORES", from: { zone: "space" }, to: { query: q }, amount: Number(godAdd[1] || godAdd[2]), optional, text: s };
    }
    const granM = s.match(/自己([^。\n]*?)創界神Nexus上(?:的)?\s*(\d+)\s*個Core(?:[^。\n]*?)放置(?:在|到|移至)(?:這張|這個)?(?:Spirit|Ultimate)上(?:[,，]\s*(?:就|便)?(.+))?/);
    if (granM) {
      const granHead = `自己${granM[1] || ""}創界神Nexus`;
      const q = parseTargetQueryFromClause(granHead, "self");
      q.owner = "self"; q.zones = ["god"]; q.types = ["god", "nexus"]; q.count = 1;
      const afterGranTxt = (granM[3] || "").trim();
      const thenNode = afterGranTxt ? compileSingleSentenceToAst(afterGranTxt, cardData) : null;
      return {
        op: "GRAN_RELEASE",
        godQuery: q,
        amount: Number(granM[2]),
        optional: true,
        ...(thenNode ? { then: thenNode } : {}),
        text: s
      };
    }
    const enemyCoreM = s.match(/對手(?:.*?)上(?:各)?(?:最多)?\s*(\d+)\s*個Core(?:.*?)(預備區|廢棄區|空間)/);
    if (enemyCoreM) {
      const dest = enemyCoreM[2] === "廢棄區" ? "trash_core" : (enemyCoreM[2] === "空間" ? "space" : "reserve");
      const q = parseTargetQueryFromClause(s, "opponent");
      q.zones = ["field"];
      return { op: "MOVE_CORES", from: { query: q, allTargets: /全部|所有/.test(s) }, to: { owner: "opponent", zone: dest }, amount: Number(enemyCoreM[1]), saveAs: "removedCores", optional, text: s };
    }
    const coreGainM = s.match(/從空間(?:各)?(?:將|取)\s*(\d+)\s*個Core(?:.*?)放置(?:在|到|移至)(.+)/);
    if (coreGainM) {
      const toSelf = /這張(?:Spirit|Nexus|Brave|卡牌)|這個(?:Spirit|Nexus|Brave)/.test(coreGainM[2]) && !/以外/.test(coreGainM[2]);
      const toReserve = /預備區/.test(coreGainM[2]);
      const toTrash = /廢棄區/.test(coreGainM[2]);
      const dest = toSelf ? { card: "$self" } : (toReserve ? { owner: "self", zone: "reserve" } : (toTrash ? { owner: "self", zone: "trash_core" } : { query: parseTargetQueryFromClause(coreGainM[2], "self") }));
      return { op: "MOVE_CORES", from: { zone: "space" }, to: dest, amount: Number(coreGainM[1]), optional, text: s };
    }
    const trashCoreM = s.match(/自己廢棄區(?:\[魂Core\]以外)?(?:全部|最多\s*(\d+)\s*個|(\d+)\s*個)Core(?:.*?)放置(?:在|到)(.+)/);
    if (trashCoreM) {
      const all = /全部/.test(s);
      const amt = all ? 99 : Number(trashCoreM[1] || trashCoreM[2] || 1);
      const dest = /這張Spirit/.test(trashCoreM[3]) ? { card: "$self" } : { query: parseTargetQueryFromClause(trashCoreM[3], "self") };
      return { op: "MOVE_CORES", from: { owner: "self", zone: "trash_core", excludeSoul: /\[魂Core\]以外/.test(s) }, to: dest, amount: amt, all, optional, text: s };
    }

    if (/作為煌臨元卡並增加在這張Spirit背面/.test(s)) {
      const q = parseTargetQueryFromClause(s, "self"); q.zones = ["hand"]; q.count = 1;
      return { op: "ATTACH_CARD", mode: "add_advent_source", query: q, host: "$self", optional, text: s };
    }

    if (/(?:以不支付Cost方式|不支付Cost(?:進行)?|支付\s*\d+\s*(?:點)?Cost(?:進行)?)\s*(?:召喚|配置)/.test(s)) {
      const isSelf = /這張(?:Spirit|卡牌|卡)/.test(s) && !/手牌中1張|廢棄區1張/.test(s);
      const isDeploy = /配置/.test(s);
      const payM = s.match(/支付\s*(\d+)\s*(?:點)?Cost/i);
      const payCost = /不支付Cost/.test(s) ? 0 : (payM ? Number(payM[1]) : 0);
      if (isSelf) {
        return { op: "MOVE_CARDS", query: { card: "$self" }, to: { owner: "self", zone: "field", freePlay: payCost === 0, payCost, reason: isDeploy ? "deploy" : "summon" }, optional, text: s };
      }
      const q = parseTargetQueryFromClause(s, "self");
      return { op: "MOVE_CARDS", query: q, to: { owner: "self", zone: "field", freePlay: payCost === 0, payCost, reason: isDeploy ? "deploy" : "summon" }, saveAs: "played", optional, text: s };
    }

    if (/破壞/.test(s) && !/被對手破壞|破壞時|被破壞時|以這個效果每破壞/.test(s.slice(0, 14))) {
      const actS = isolateActionClause(s);
      const defOwn = /自己或(?:者)?對手/.test(actS) ? "any" : (/對手/.test(actS) ? "opponent" : (/自己/.test(actS) ? "self" : "opponent"));
      const q = parseTargetQueryFromClause(actS, defOwn);
      if (/與這張Spirit相同BP|BP在這個Spirit或以下/.test(s)) q.maxBPExpr = "selfBP()";
      if (/與被破棄了的卡持有相同系統/.test(s)) q.sameFamilyAs = "$ctx.milled[0]";
      return { op: "MOVE_CARDS", query: q, to: { owner: "card_owner", zone: "trash", reason: "destroy" }, saveAs: "destroyed", optional, text: s };
    }

    if (/設置中.*爆裂.*發動|立刻進行發動/.test(s)) {
      return { op: "ACTIVATE_BURST", query: parseTargetQueryFromClause(s, "self"), optional, text: s };
    }
    if (/爆裂(?:卡牌|進行設置|設置)/.test(s) && /設置/.test(s)) {
      const q = /這個Spirit當作爆裂/.test(s) ? { card: "$self" } : { owner: "self", zones: ["hand"], hasBurst: true, count: 1 };
      return { op: "MOVE_CARDS", query: q, to: { owner: "self", zone: "burst", faceDown: true }, optional, text: s };
    }
    if (/從遊戲中除去|從對戰中除外/.test(s)) {
      const q = parseTargetQueryFromClause(s, /自己/.test(s) ? "self" : "opponent");
      return { op: "MOVE_CARDS", query: q, to: { owner: "card_owner", zone: "exclude" }, saveAs: "excluded", optional, text: s };
    }
    if (/^(?:剩餘|其餘|剩下)(?:的)?卡牌?(?:須|全部)?(?:以隨意順序)?(?:返回|移至|放置|捨棄|破棄)/.test(s)) return null;
    if (/返回手牌|返回卡組(?:最)?[上下]方|返回卡組[底頂]|(?:放置(?:在|到|往)|移至|移到|返回)手元區?/.test(s)) {
      const isToOpenhand = /(?:放置(?:在|到|往)|移至|移到|返回)手元區?/.test(s);
      const isToDeckTop = /返回卡組(?:最)?上方|返回卡組頂/.test(s);
      const isToDeckBottom = /返回卡組(?:最)?下方|返回卡組底/.test(s);
      const destZone = isToOpenhand ? "openhand" : (isToDeckBottom ? "deck_bottom" : (isToDeckTop ? "deck_top" : "hand"));
      const q = parseTargetQueryFromClause(s, /自己(?:廢棄區|手牌|手元)/.test(s) ? "self" : "opponent");
      const chooser = (/對手選擇對手/.test(s) || (destZone === "openhand" && q.owner === "opponent" && !/不觀看內容/.test(s))) ? "opponent" : "self";
      return { op: "MOVE_CARDS", query: q, to: { owner: "card_owner", zone: destZone }, chooser, blindPick: /不觀看內容/.test(s), saveAs: "moved", optional, text: s };
    }

    if (/翻轉|翻面/.test(s)) {
      const q = parseTargetQueryFromClause(s, "self"); q.turnableOnly = true;
      return { op: "SET_CARD_STATE", state: "flip_turn", query: q, optional, text: s };
    }
    if (/重疲勞/.test(s)) {
      return { op: "SET_CARD_STATE", state: "heavy_exhaust", query: parseTargetQueryFromClause(s, "opponent"), optional, text: s };
    }
    if (/疲勞/.test(s) && !/疲勞狀態/.test(s)) {
      const q = /這張(?:Spirit|Nexus)|這個Spirit/.test(s) ? { card: "$self" } : parseTargetQueryFromClause(s, /對手/.test(s) ? "opponent" : "self");
      return { op: "SET_CARD_STATE", state: "exhaust", query: q, optional, text: s };
    }
    if (/回復/.test(s)) {
      const isSelf = /回復這張Spirit|回復這個Spirit|這張Spirit(?:可以)?回復/.test(s);
      const q = isSelf ? { card: "$self" } : parseTargetQueryFromClause(s, "self");
      return { op: "SET_CARD_STATE", state: "refresh", query: q, optional, text: s };
    }

    const bpM = s.match(/(?:BP\s*([+-])\s*([\d,]+)|([+-])\s*([\d,]+)\s*BP)/i);
    if (bpM) {
      const sign = (bpM[1] || bpM[3]) === "-" ? -1 : 1;
      const val = Number((bpM[2] || bpM[4]).replace(/,/g, "")) * sign;
      const isEnemy = sign < 0 || /對手/.test(s);
      return {
        op: "ADD_MODIFIER",
        targetQuery: isEnemy ? parseTargetQueryFromClause(s, "opponent") : (/全部|所有/.test(s) ? parseTargetQueryFromClause(s, "self") : { card: "$self" }),
        scope: /這次戰鬥/.test(s) ? "battle" : "turn",
        modifier: { bpDelta: val, onZeroBp: /返回卡組(?:最)?下方|返回卡組底/.test(s) ? "deck_bottom" : "destroy" },
        optional, text: s
      };
    }
    const symM = s.match(/(?:增加|追加)\s*(\d+)\s*個([紅赤紫綠緑白黃黄藍青全]?)色?標誌|標誌(?:須)?固定為\s*(\d+)\s*個([紅赤紫綠緑白黃黄藍青])色?標誌/);
    if (symM) {
      const fixed = Boolean(symM[3]);
      return {
        op: "ADD_MODIFIER",
        targetQuery: /這張Spirit|這個Spirit/.test(s) ? { card: "$self" } : parseTargetQueryFromClause(s, "self"),
        scope: /這次戰鬥/.test(s) ? "battle" : "turn",
        modifier: fixed
          ? { fixedSymbolCount: Number(symM[3]), symbolColor: COLOR_MAP[symM[4]] || "紅" }
          : { symbolDelta: Number(symM[1]), symbolColor: COLOR_MAP[symM[2]] || "全" },
        optional, text: s
      };
    }
    if (/結束攻擊階段|完結攻擊階段/.test(s) && !/不可|不能/.test(s)) {
      return { op: "CONTROL_FLOW_PHASE", action: "end_attack_step", optional, text: s };
    }
    if (/跳過對手的下一個回合/.test(s)) {
      return { op: "CONTROL_FLOW_PHASE", action: "skip_next_opponent_turn", optional, text: s };
    }

    const restriction = {};
    if (/不可(?:發揮|發動).*爆裂|不能發動.*爆裂/.test(s)) restriction.noBurst = true;
    if (/不可(?:以|用)效果(?:完結|結束)攻擊階段|不能以效果結束攻擊階段/.test(s)) restriction.noEndAttackStep = true;
    if (/不能受到防禦|不會被防禦/.test(s)) restriction.unblockable = true;
    if (/不可作出攻擊\/防禦|不能進行攻擊\/阻擋/.test(s)) restriction.cantAttackOrBlock = true;
    if (/效果不能發揮/.test(s)) restriction.negateEffects = true;
    if (/不可使用與對手手元區(?:的)?卡牌?相同Cost|不能使用與對手手元區(?:的)?卡牌?相同Cost/i.test(s)) restriction.lockEnemyOpenhandCosts = true;
    if (/不可使用手牌(?:中)?的卡牌|不能使用手牌(?:中)?的卡牌/.test(s)) restriction.noHandUse = true;
    if (/不可使用.*Magic|不能使用.*Magic/.test(s)) restriction.noMagic = true;
    if (/指定.*進行攻擊|指定並攻擊/.test(s)) restriction.designatedAttack = true;
    if (/(?:預備區|廢棄區|計數區)[^。\n]{0,16}?\[?魂Core\]?[^。\n]{0,12}?(?:放置|移至|移到)[^。\n]{0,10}?(?:計數區|預備區|廢棄區)/.test(s)) {
      const fromZones = [];
      if (/預備區[^。\n]{0,10}?\[?魂Core\]?/.test(s) || /預備區\s*\/\s*廢棄區/.test(s)) fromZones.push("reserve");
      if (/廢棄區[^。\n]{0,10}?\[?魂Core\]?/.test(s) || /預備區\s*\/\s*廢棄區/.test(s)) fromZones.push("trash");
      if (/計數區[^。\n]{0,10}?\[?魂Core\]?/.test(s)) fromZones.push("count");
      const toZone = /(?:放置|移至|移到)[^。\n]{0,8}?計數區/.test(s) ? "count"
        : (/(?:放置|移至|移到)[^。\n]{0,8}?廢棄區/.test(s) ? "trash" : "reserve");
      return {
        op: "MOVE_SOUL_CORE",
        owner: "self",
        fromZones: fromZones.length ? [...new Set(fromZones)] : ["reserve", "trash"],
        toZone,
        optional,
        text: s
      };
    }
    if (/移除Core效果[^。\n]{0,18}?預備區[^。\n]{0,16}?Core數量[^。\n]{0,6}?\+?(\d+)/i.test(s)) {
      const rmM = s.match(/\+?(\d+)/);
      return {
        op: "ADD_MODIFIER",
        scope: /這次戰鬥/.test(s) ? "battle" : "turn",
        modifier: { coreRemoveBonus: Number(rmM?.[1] || 1) },
        optional,
        text: s
      };
    }
    if (/無色|沒有顏色/.test(s)) restriction.colorless = true;
    const isGlobalPlayerRestriction = Boolean(
      restriction.lockEnemyOpenhandCosts || restriction.noHandUse || restriction.noBurst || restriction.noMagic || restriction.noEndAttackStep
    );
    return {
      op: "ADD_MODIFIER",
      ...(isGlobalPlayerRestriction ? {} : { targetQuery: /對手/.test(s) && !/對手不可|對手不能/.test(s) ? parseTargetQueryFromClause(s, "opponent") : { card: "$self" } }),
      scope: /這次戰鬥/.test(s) ? "battle" : "turn",
      modifier: Object.keys(restriction).length ? restriction : { ruleFlag: true, label: s },
      optional, text: s
    };
  }

  function compileBlockBodyToAst(bodyText, cardData) {
    const clean = norm(bodyText);
    const rawSentences = clean.split(
      /[。\n]+|[,，]\s*(?:並且|並|且|同時|然後|接著|再者)(?=自己|須|從|將|使|把|以|破壞|回復|疲勞|重疲勞|對手|抽|公開|捨棄|破棄|配置|召喚|放置|返回|計數)|[,，](?=自己(?:的)?計數值\s*[+-]|從空間(?:將|取))/
    ).map(x => x.trim()).filter(Boolean);
    // Merge multi-sentence reveal_deck blocks: [公開...張] + [當中/將其中/該張/那是...] + [剩餘/其餘...]
    const sentences = [];
    for (let si = 0; si < rawSentences.length; si++) {
      let cur = rawSentences[si];
      if (/(?:從自己卡組上(?:方)?公開|公開自己卡組上(?:方)?的?)\s*\d+\s*張/.test(cur)) {
        while (si + 1 < rawSentences.length) {
          const nxt = rawSentences[si + 1];
          if (/^(?:當中|將其中|其中|該張|那是|剩餘|其餘|須捨棄剩餘|捨棄剩餘)/.test(nxt)) {
            cur += "。" + nxt;
            si++;
            if (/^(?:剩餘|其餘|須捨棄剩餘|捨棄剩餘)/.test(nxt)) break;
          } else {
            break;
          }
        }
      }
      sentences.push(cur);
    }
    const nodes = [];
    for (const sent of sentences) {
      if (/[,，、]?或者(?!.*Nexus卡或者Magic卡)/.test(sent) && !/最上方或者最下方|自己或者對手/.test(sent)) {
        const parts = sent.split(/[,，、]?或者/);
        if (parts.length === 2 && parts[0].length > 4 && parts[1].trim().length >= 2) {
          const a = compileSingleSentenceToAst(parts[0], cardData);
          let b = parts[1].trim().length > 4 ? compileSingleSentenceToAst(parts[1], cardData) : null;
          if (a && !b && /^破壞/.test(parts[1].trim()) && a.op === "MOVE_CARDS" && a.query) {
            b = { op: "MOVE_CARDS", query: JSON.parse(JSON.stringify(a.query)), to: { owner: "card_owner", zone: "trash", reason: "destroy" }, saveAs: "destroyed", optional: Boolean(a.optional), text: "破壞對象" };
          }
          if (a && b) { nodes.push({ type: "CHOOSE", options: [a, b], text: sent }); continue; }
        }
      }
      const payThenM = sent.match(/^(?:只要|藉由)(.+?)[,，](?:就|便)?(.+)$/);
      if (payThenM) {
        const costNode = compileSingleSentenceToAst(payThenM[1], cardData);
        const thenNode = compileSingleSentenceToAst(payThenM[2], cardData);
        if (costNode && thenNode) {
          nodes.push({ type: "PAY_THEN", optional: true, cost: costNode, then: thenNode, text: sent });
          continue;
        }
      }
      // Attach trailing countUpgrade modifier sentence directly onto previous AST node!
      const cuCntM = sent.match(/(?:計數值|Count|カウント)(?:在)?\s*(\d+)\s*點?(?:或以上|以上)/i);
      if (cuCntM && nodes.length > 0 && /進行公開的張數|變更為|返回卡組最下方|數量(?:須)?\+/.test(sent)) {
        const minC = Number(cuCntM[1]);
        const prevNode = nodes[nodes.length - 1];
        const targetNode = prevNode?.then || prevNode;
        if (targetNode && typeof targetNode === "object") {
          const revAddM = sent.match(/進行公開的張數(?:可以|須)?\s*\+\s*(\d+)/);
          const pickChgM = sent.match(/變更為「?(?:最多)?\s*(\d+)\s*張」?/);
          const tgtAddM = sent.match(/數量(?:須|可以)?\s*\+\s*(\d+)/);
          if (revAddM) {
            targetNode.countUpgrade = { ...(targetNode.countUpgrade || {}), minCount: minC, revealAdd: Number(revAddM[1]), label: `Count ${minC}+ 生效：公開張數 +${revAddM[1]} 張` };
            continue;
          }
          if (pickChgM) {
            targetNode.countUpgrade = { ...(targetNode.countUpgrade || {}), minCount: minC, maxPick: Number(pickChgM[1]), label: `Count ${minC}+ 生效：選取上限變更為 ${pickChgM[1]} 張` };
            continue;
          }
          if (/不是返回手牌.*返回卡組最下方/.test(sent)) {
            targetNode.countUpgrade = { ...(targetNode.countUpgrade || {}), minCount: minC, toZone: "enemy_deck_bottom", label: `Count ${minC}+ 生效：改為返回卡組最下方` };
            continue;
          }
          if (tgtAddM && targetNode.query) {
            targetNode.query.countUpgrade = { ...(targetNode.query.countUpgrade || {}), minCount: minC, targetAdd: Number(tgtAddM[1]), label: `Count ${minC}+ 生效：目標數 +${tgtAddM[1]}` };
            continue;
          }
        }
      }
      const n = compileSingleSentenceToAst(sent, cardData);
      if (!n) continue;
      if (n.op === "ADD_MODIFIER" && n.modifier?.ruleFlag && nodes.length > 0) continue;
      const cond = extractConditionObj(sent);
      const prevNode = nodes[nodes.length - 1];
      if (!cond && /^(?:那個時候|那時|如此做時|這時)/.test(sent) && prevNode?.op === "MOVE_SOUL_CORE") {
        nodes.push({ type: "IF", cond: { prevSucceeded: true }, then: n, text: sent });
      } else if (cond) nodes.push({ type: "IF", cond, then: n, text: sent });
      else nodes.push(n);
    }
    if (!nodes.length) return { type: "SEQ", nodes: [] };
    return nodes.length === 1 ? nodes[0] : { type: "SEQ", nodes, text: clean };
  }

  const BSRuleCompiler = {
    compileCard(cardData) {
      if (!cardData) return [];
      const raw0 = norm(cardData.effect || "");
      if (!raw0) return [];
      // Strip flavor text lines before compiling
      const kwRe = /(?:Spirit|Ultimate|Nexus|Brave|Magic|Core|BP|Lv\d|Cost|Count|Flash|Burst|Mirage|OC|界放|手牌|手元|卡組|牌組|廢棄|除外|破壞|回復|疲勞|重疲勞|防禦|攻擊|召喚|煌臨|顕現|顯現|爆裂|幻境|転醒|轉醒|合體|合体|生命|空間|預備|計數|標誌|減輕|系統|屬性|效果|回合|步驟|階段|創界神|契約|魂狀態|神託|抽\d|放置|移至|公開|選擇|無視|無效|返回|不可使用)/i;
      const cleanLines = [];
      for (const ln of raw0.split("\n").map(l => l.trim()).filter(Boolean)) {
        if (/^[（(]?\s*翻譯由/.test(ln)) break;
        if (/^[-－—]\s*[《「『]/.test(ln) && !kwRe.test(ln)) break;
        if (!kwRe.test(ln) && /[。」』!?！？]\s*[）)]?$/.test(ln) && !/^(?:Lv\s*\d+|【|《|『|〔)/i.test(ln)) continue;
        cleanLines.push(ln);
      }
      const raw = cleanLines.join("\n");
      if (!raw) return [];
      const { masked, restore } = maskQuotedSegments(raw);
      const lines = masked.split("\n").map(l => l.trim()).filter(Boolean);

      const blocks = [];
      let cur = null;
      const HEADER_RE = /^(?:【[^】]+】|《[^》]+》|\[\s*(?:魂狀態|契約煌臨元|煌臨元|Lv\s*\d+|主要|Flash|フラッシュ)[^\]]*\]|Lv\s*\d+[^\s]*|契約域\s*Lv\s*\d+|神域\s*Lv\s*\d+|契約技\s*[：:]|神技\s*[：:]|[〈<]?Flash[〉>]?|フラッシュ|Main|メイン)/i;
      for (const ln of lines) {
        if (/^[（(]?翻譯由/.test(ln)) break;
        if (HEADER_RE.test(ln) && !/^〔/.test(ln)) {
          if (cur) blocks.push(cur);
          cur = { header: restore(ln), lines: [restore(ln)] };
        } else {
          if (!cur) cur = { header: restore(ln), lines: [restore(ln)] };
          else cur.lines.push(restore(ln));
        }
      }
      if (cur) blocks.push(cur);

      const compiled = [];
      for (const blk of blocks) {
        const full = blk.lines.join("\n");
        const hdr = blk.header;
        const lvM = hdr.match(/Lv\s*(\d+)/i);
        const minLv = lvM ? Number(lvM[1]) : 0;
        const requireOC = /【OC中】/.test(hdr);
        const requireAdvent = /【煌臨中】/.test(hdr);
        const requireBrave = /【(?:Spirit)?合[体體]中|左合體中|右合體中/.test(hdr);
        const fromAdventSource = /煌臨元/.test(hdr);
        const fromSoulState = /魂狀態/.test(hdr);
        const noStack = /不能重複|不可重複/.test(full);
        const oncePerTurn = /一個回合1次[:：]同名|每回合1次[:：]同名/.test(full) ? "name"
          : (/一個回合1次|每回合1次|回合1回/.test(full) ? "card" : null);
        const body = blk.lines.slice(1).join("\n") || full.replace(/^(?:【[^】]+】|《[^》]+》|[^』】》]+(?:』|】|》))\s*/, "");

        // Skip blocks already handled by dedicated engines (Oracle, Revive, Manifest/Advent/Mirage keyword defs, reduction satisfaction, symbol aliases, hand cost overrides)
        if (/《(?:真・)?神託》|召喚\/配置對象的自己Spirit\/Nexus時|自己的對象Spirit\/Nexus召喚\/配置時/.test(full)) continue;
        if (/^(?:【?復活】?|復活主要)/.test(hdr) || /魂狀態的這張卡牌.*可以配置/.test(full)) continue;
        if (/^(?:[〈<]?Flash[〉>]?\s*)?(?:《)?(?:大地)?[顕顯]現[：:]|^《(?:契約|超|裏)?煌臨|^【幻境[：:]/.test(hdr)) continue;
        if (/(?:減輕標誌|軽減シンボル)[^\n]{0,45}?(?:當作滿足|満たされた|視為(?:已)?滿足)/.test(full)) continue;
        if (/這張(?:Nexus|Spirit)的標誌也當作/.test(full)) continue;
        if (/手牌中的這張卡牌[^\n。]*?(?:變成|變為|改為)\s*Cost/.test(full)) continue;

        if (/對手(?:使用|使用了)Magic卡.*效果發揮前/.test(full)) {
          compiled.push({
            schema: AST_SCHEMA_VERSION, kind: "INTERRUPT", event: "BEFORE_MAGIC_RESOLVE",
            header: hdr, minLv, oncePerTurn,
            script: {
              type: "PAY_THEN", optional: true, text: full,
              cost: /顯現|顕現/.test(full)
                ? { op: "MOVE_CARDS", query: { card: "$self" }, to: { owner: "self", zone: "field", reason: "manifest" }, text: "從手元區《顯現》" }
                : { op: "ATTACH_CARD", mode: "contract_advent", query: { card: "$self" }, text: "從手牌《契約煌臨》" },
              then: { op: "ADD_MODIFIER", scope: "event", modifier: { cancelMagic: true }, text: "立即無效化該 Magic 效果" }
            }
          });
          continue;
        }

        if (/以相同狀態留在場上|生命值不會減少/.test(full)) {
          const isLife = /生命值不會減少/.test(full);
          compiled.push({
            schema: AST_SCHEMA_VERSION, kind: "REPLACEMENT",
            event: isLife ? "BEFORE_LIFE_REDUCE" : "BEFORE_CARD_LEAVE_FIELD",
            header: hdr, minLv, oncePerTurn,
            script: {
              type: "PAY_THEN", optional: true, text: full,
              cost: compileSingleSentenceToAst(full.split(/便使|以相同狀態/)[0], cardData) || { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 0, text: "確認替換代價" },
              then: { op: "ADD_MODIFIER", scope: "event", modifier: isLife ? { preventLifeLoss: true } : { stayOnField: true }, text: isLife ? "替換：生命值不減少" : "替換：以相同狀態留在場上" }
            }
          });
          continue;
        }

        const isPureContinuous = /【(?:超|重|騎)?裝甲/.test(full)
          || (/『(?:自己|對手|互相)的攻擊階段』/.test(hdr) && !/Flash|フラッシュ|攻擊時|防禦時|阻擋時|開始時|召喚時|破壞時|疲勞時|削減時|回復時|完結時/.test(full))
          || /牌組(?:不可|不會)被破棄|生命值.*最多.*1|疲勞狀態作出防禦|BP破壞效果.*上限/.test(full);

        if (isPureContinuous) {
          const mod = {};
          const armM = full.match(/【(?:超|重|騎)?裝甲[:：]([^】]+)】/);
          if (armM) mod.armorColors = parseColorsFromText(armM[1]);
          const bpCapM = full.match(/BP破壞效果.*?上限(?:須)?\+\s*([\d,]+)/);
          if (bpCapM) mod.destroyBpBonus = Number(bpCapM[1].replace(/,/g, ""));
          const auraBpM = full.match(/(?:BP\+|須\+)([\d,]+)/);
          if (auraBpM && !bpCapM) mod.bpDelta = Number(auraBpM[1].replace(/,/g, ""));
          if (/疲勞狀態作出防禦/.test(full)) mod.canBlockExhausted = true;
          if (/デッキは破棄されず|牌組.*不可.*破棄/.test(full)) mod.noDeckMill = true;
          if (/アタックごとに1しか減らない|每次攻擊.*只減\s*1/.test(full)) mod.maxLifeLossPerAttack = 1;
          if (/爆裂(?:不能|不可)(?:發動|發揮)/.test(full)) mod.noBurst = true;
          if (/不可以效果(?:完結|結束)攻擊階段|不能以效果結束攻擊階段/.test(full)) mod.noEndAttackStep = true;
          if (/不可使用.*Magic|不能使用.*Magic/.test(full)) mod.noMagic = true;
          if (/不能受到防禦|不會被防禦/.test(full)) mod.unblockable = true;
          if (/不能進行攻擊\/阻擋|不可作出攻擊\/防禦/.test(full)) mod.lockEnemyCosts = (full.match(/Cost\s*([\d/]+)/i)?.[1] || "").split("/").map(Number).filter(Boolean);
          const sm = full.match(/(?:增加|追加)\s*(\d+)\s*個([紅赤紫綠緑白黃黄藍青])色?標誌/);
          if (sm) { mod.symbolDelta = Number(sm[1]); mod.symbolColor = COLOR_MAP[sm[2]] || "全"; }
          const fm = full.match(/標誌固定為\s*(\d+)\s*個([紅赤紫綠緑白黃黄藍青])色?標誌/);
          if (fm) { mod.fixedSymbolCount = Number(fm[1]); mod.symbolColor = COLOR_MAP[fm[2]] || "紅"; }
          const contPhaseOwner = /『[^』]*自己的[^』]*階段[^』]*』/.test(hdr) ? "self"
            : (/『[^』]*對手的[^』]*階段[^』]*』/.test(hdr) ? "opponent"
            : (/『[^』]*互相的[^』]*階段[^』]*』/.test(hdr) ? "both" : null));
          const contSelfUnblock = Boolean(mod.unblockable && /這張\s*Spirit\s*(?:不能受到防禦|不會被防禦)/.test(full));
          compiled.push({
            schema: AST_SCHEMA_VERSION, kind: "CONTINUOUS",
            header: hdr, minLv, requireOC, requireAdvent, requireBrave, fromAdventSource,
            ...(contPhaseOwner ? { phaseOwner: contPhaseOwner } : {}),
            condition: extractConditionObj(full),
            targetQuery: contSelfUnblock ? { selfOnly: true } : parseTargetQueryFromClause(full, /對手/.test(full) ? "opponent" : "self"),
            modifier: mod, text: full
          });
          continue;
        }

        const phaseOwner = /『[^』]*自己的[^』]*階段[^』]*』/.test(hdr) ? "self"
          : (/『[^』]*對手的[^』]*階段[^』]*』/.test(hdr) ? "opponent"
          : (/『[^』]*互相的[^』]*階段[^』]*』/.test(hdr) ? "both" : null));
        const onlyPhase = /『[^』]*攻擊階段』/.test(hdr) ? "ATTACK"
          : (/『[^』]*主要(?:階段|步驟)』/.test(hdr) ? "MAIN"
          : (/『[^』]*抽牌階段』/.test(hdr) ? "DRAW"
          : (/『[^』]*回復階段』/.test(hdr) ? "REFRESH"
          : (/『[^』]*Core階段』/i.test(hdr) ? "CORE"
          : (/『[^』]*開始階段』/.test(hdr) ? "START"
          : (/『[^』]*結束階段』/.test(hdr) ? "END" : null))))));

        const events = [];
        if (/【(?:S|Ｓ)?(?:爆裂|バースト)[：:]/i.test(hdr)) events.push("ON_BURST");
        if (/『[^』]*(?:召喚)[^』]*時』/.test(hdr)) events.push("AFTER_SUMMON");
        if (/『[^』]*(?:配置)[^』]*時』/.test(hdr)) events.push("AFTER_DEPLOY");
        if (/『[^』]*(?:煌臨)[^』]*時』/.test(hdr)) events.push("AFTER_ADVENT");
        if (/『[^』]*(?:顯現|顕現)[^』]*時』/.test(hdr)) events.push("AFTER_MANIFEST");
        if (/『[^』]*(?:轉醒|転醒)[^』]*時』/.test(hdr)) events.push("AFTER_TURN_FLIP");
        if (/『[^』]*(?:攻擊階段開始)[^』]*時』/.test(hdr)) events.push(/對手/.test(hdr) ? "PHASE_ENEMY_ATTACK_START" : (/互相/.test(hdr) ? "PHASE_ANY_ATTACK_START" : "PHASE_OWN_ATTACK_START"));
        if (/『[^』]*(?:攻擊)[^』]*時』/.test(hdr) && !/階段開始/.test(hdr)) events.push("AFTER_ATTACK_DECLARE");
        if (/『[^』]*(?:防禦|阻擋)[^』]*時』/.test(hdr)) events.push("AFTER_BLOCK_DECLARE");
        if (/『[^』]*(?:破壞)[^』]*時』/.test(hdr)) events.push("AFTER_CARD_DESTROYED");
        if (/『[^』]*主要(?:步驟|階段)[^』]*』/.test(hdr)) events.push("MAIN_STEP_ACTIVATE");
        if (/Flash|フラッシュ|(?:【|^)(?:神技|契約技)/i.test(hdr)) events.push("FLASH_WINDOW");
        if (!events.length && /自己[^。\n]*?(?:Spirit|Ultimate|Brave)[^。\n]*?(?:召喚|煌臨)[^。\n]*?時/.test(full)) {
          if (/召喚/.test(full)) events.push("AFTER_ALLY_SUMMON");
          if (/煌臨/.test(full)) events.push("AFTER_ALLY_ADVENT");
        }
        if (!events.length && /(?:這張Nexus以外.*Nexus.*配置時|自己.*Nexus.*配置時)/.test(full)) events.push("AFTER_ALLY_DEPLOY");
        if (!events.length && /疲勞時/.test(full)) events.push("AFTER_CARD_EXHAUSTED");
        if (!events.length && /回復時/.test(full)) events.push("AFTER_CARD_REFRESHED");
        if (!events.length && /生命值削減時|減少了對手的生命值/.test(full)) events.push("AFTER_LIFE_REDUCED");
        if (!events.length && /自己Nexus破壞時/.test(full)) events.push("AFTER_OWN_NEXUS_DESTROYED");
        if (!events.length && /對手.*Spirit.*(?:破壞|消滅)時/.test(full)) events.push("AFTER_ENEMY_DESTROYED");
        if (!events.length && /戰鬥完結時/.test(full)) events.push("AFTER_BATTLE_END");
        if (!events.length && /攻擊時/.test(full)) events.push("AFTER_ALLY_ATTACK");
        if (!events.length) continue;

        const scriptAst = compileBlockBodyToAst(body, cardData);
        let effOnce = oncePerTurn;
        if (scriptAst?.type === "SEQ" && Array.isArray(scriptAst.nodes) && scriptAst.nodes.length >= 2) {
          const firstHasOnce = /一個回合1次|每回合1次|回合1回/.test(scriptAst.nodes[0]?.text || "");
          if (!firstHasOnce) {
            let movedToChild = false;
            scriptAst.nodes.forEach((sn, si) => {
              const st = sn?.text || "";
              if (/一個回合1次[:：]同名|每回合1次[:：]同名/.test(st)) {
                sn.oncePerTurn = "name";
                sn.onceKey = `${cardData.number || cardData.name || "card"}|SUB_${si}`;
                movedToChild = true;
              } else if (/一個回合1次|每回合1次|回合1回/.test(st)) {
                sn.oncePerTurn = "card";
                sn.onceKey = `${cardData.number || cardData.name || "card"}|SUB_${si}`;
                movedToChild = true;
              }
            });
            if (movedToChild) effOnce = null;
          }
        }
        const allyFamsM = body.match(/持有系統[:：](「[^」]+」(?:\/「[^」]+」)*)/);
        const isAllyTrig = events.some(e => /^AFTER_ALLY_/.test(e));
        const allyFilterFamily = isAllyTrig && allyFamsM
          ? [...allyFamsM[1].matchAll(/「([^」]+)」/g)].map(m => m[1]) : undefined;
        const allyExcludeSelf = /這張Nexus以外|這張Spirit以外/.test(body) ? true : undefined;
        const allyFilterType = events.includes("AFTER_ALLY_DEPLOY") && /Nexus/.test(body)
          ? ["nexus", "god"]
          : ((events.includes("AFTER_ALLY_SUMMON") || events.includes("AFTER_ALLY_ADVENT")) && /Spirit/.test(body) ? ["spirit"] : undefined);

        // Skip non-actionable pure ruleFlag stubs
        const hasRealAction = (n) => {
          if (!n || typeof n !== "object") return false;
          if (n.op) return !(n.op === "ADD_MODIFIER" && n.modifier?.ruleFlag);
          if (n.type === "SEQ") return (n.nodes || []).some(hasRealAction);
          if (n.type === "IF") return hasRealAction(n.then) || hasRealAction(n.else);
          if (n.type === "PAY_THEN") return hasRealAction(n.cost) || hasRealAction(n.then);
          if (n.type === "CHOOSE") return (n.options || []).some(hasRealAction);
          if (n.type === "REPEAT") return hasRealAction(n.body);
          return false;
        };
        if (!hasRealAction(scriptAst)) continue;

        const isTrashSelf = /(?:手牌中\s*\/\s*)?(?:在)?廢棄區(?:中)?的這張(?:卡牌|卡|Spirit|Nexus|Magic|Brave)/.test(full);
        const fromTrashFlash = Boolean(events.includes("FLASH_WINDOW") && isTrashSelf);
        const fromTrashTrigger = Boolean(!fromTrashFlash && isTrashSelf && /(?:返回手牌|加入手牌|召喚|配置)/.test(full));
        compiled.push({
          schema: AST_SCHEMA_VERSION, kind: "TRIGGERED",
          events: [...new Set(events)],
          header: hdr, minLv, requireOC, requireAdvent, requireBrave, fromAdventSource,
          ...(fromSoulState ? { fromSoulState: true } : {}),
          ...(noStack ? { noStack: true } : {}),
          ...(fromTrashFlash ? { fromTrashFlash: true } : {}),
          ...(fromTrashTrigger ? { fromTrashTrigger: true } : {}),
          oncePerTurn: effOnce,
          ...(phaseOwner ? { phaseOwner } : {}),
          ...(onlyPhase ? { onlyPhase } : {}),
          ...(allyFilterFamily ? { allyFilterFamily } : {}),
          ...(allyFilterType ? { allyFilterType } : {}),
          ...(allyExcludeSelf ? { allyExcludeSelf } : {}),
          condition: extractConditionObj(hdr),
          script: scriptAst
        });
      }
      return compiled;
    },

    validate(effects) {
      const errors = [];
      if (!Array.isArray(effects)) return { ok: false, errors: ["Root must be array"] };
      function walkCond(c, path) {
        if (c == null) return;
        if (typeof c !== "object" || Array.isArray(c)) { errors.push(`${path}: condition 必須是物件`); return; }
        if (c.allOf != null) {
          if (!Array.isArray(c.allOf)) errors.push(`${path}.allOf: 必須是條件陣列`);
          else c.allOf.forEach((sub, i) => walkCond(sub, `${path}.allOf[${i}]`));
        }
        if (c.anyOf != null) {
          if (!Array.isArray(c.anyOf)) errors.push(`${path}.anyOf: 必須是條件陣列`);
          else if (!c.matchCard) c.anyOf.forEach((sub, i) => walkCond(sub, `${path}.anyOf[${i}]`));
        }
        if (c.not != null) {
          if (typeof c.not !== "object" || Array.isArray(c.not)) errors.push(`${path}.not: 必須是條件物件`);
          else walkCond(c.not, `${path}.not`);
        }
      }
      function walkNode(n, path) {
        if (!n || typeof n !== "object") { errors.push(`${path}: invalid node`); return; }
        if (n.whenCond != null) walkCond(n.whenCond, `${path}.whenCond`);
        if (n.op) {
          if (!ALLOWED_OPS.has(n.op)) errors.push(`${path}: forbidden op "${n.op}"`);
          if (n.op === "ADD_MODIFIER" && n.scope != null && !ALLOWED_SCOPES.has(n.scope)) {
            errors.push(`${path}: invalid scope "${n.scope}"`);
          }
          if (n.op === "REORDER_CARDS") {
            const cntNum = n.count != null ? Number(n.count) : null;
            if (cntNum != null && (!Number.isFinite(cntNum) || cntNum < 1 || cntNum > 20)) {
              errors.push(`${path}: REORDER_CARDS count 必須介於 1~20`);
            }
          }
          if (n.op === "GRAN_RELEASE") {
            const amtNum = n.amount != null ? Number(n.amount) : 1;
            if (!Number.isFinite(amtNum) || amtNum < 1 || amtNum > 30) {
              errors.push(`${path}: GRAN_RELEASE amount 必須介於 1~30`);
            }
            if (n.then) walkNode(n.then, `${path}.then`);
          }
        } else if (n.type) {
          if (!ALLOWED_CTRL.has(n.type)) errors.push(`${path}: invalid ctrl "${n.type}"`);
          if (n.type === "SEQ") (n.nodes || []).forEach((c, i) => walkNode(c, `${path}.nodes[${i}]`));
          if (n.type === "PAY_THEN") { walkNode(n.cost, `${path}.cost`); walkNode(n.then, `${path}.then`); }
          if (n.type === "IF") {
            walkCond(n.cond || n.condition, `${path}.cond`);
            walkNode(n.then, `${path}.then`);
            if (n.else) walkNode(n.else, `${path}.else`);
          }
          if (n.type === "CHOOSE") (n.options || []).forEach((c, i) => walkNode(c, `${path}.options[${i}]`));
          if (n.type === "REPEAT") {
            const hasExpr = n.timesExpr != null && String(n.timesExpr).trim() !== "";
            const hasNum = n.times != null && Number.isFinite(Number(n.times)) && Number(n.times) >= 1;
            if (!hasExpr && !hasNum) errors.push(`${path}: REPEAT 必須設定有效的 times (>=1) 或 timesExpr`);
            walkNode(n.body, `${path}.body`);
          }
          if (n.type === "DERIVED_BARRIER") {
            if (n.before) walkNode(n.before, `${path}.before`);
            if (n.after) walkNode(n.after, `${path}.after`);
          }
          if (n.type === "PARAM_OVERRIDE") {
            if (n.cost) walkNode(n.cost, `${path}.cost`);
            if (n.cond) walkCond(n.cond, `${path}.cond`);
            if (n.body) walkNode(n.body, `${path}.body`);
          }
          if (n.type === "TRAILING_MOD") {
            if (n.cond != null) walkCond(n.cond, `${path}.cond`);
          }
        } else {
          errors.push(`${path}: node missing op/type`);
        }
      }
      effects.forEach((ef, i) => {
        if (!ALLOWED_KINDS.has(ef?.kind)) errors.push(`[${i}]: invalid kind "${ef?.kind}"`);
        if (ef?.priority != null && !ALLOWED_PRIORITIES.has(ef.priority)) {
          errors.push(`[${i}]: invalid priority "${ef.priority}"`);
        }
        if (ef?.condition != null) walkCond(ef.condition, `[${i}].condition`);
        if (ef?.kind === "TRIGGERED" && (!Array.isArray(ef.events) || !ef.events.length)) {
          errors.push(`[${i}]: 觸發效果 (TRIGGERED) 必須至少選擇 1 個觸發時機 (events)`);
        }
        if (ef?.kind === "MIRAGE_RULE" && (ef.mirageCost == null || Number(ef.mirageCost) < 0)) {
          errors.push(`[${i}]: 幻境規則 (MIRAGE_RULE) 必須設定有效的幻境 Cost (>=0)`);
        }
        if (ef?.script) walkNode(ef.script, `[${i}].script`);
      });
      return { ok: errors.length === 0, errors };
    },

    normalizeEffectMeta(ef, cat) {
      if (!ef || typeof ef !== "object") return ef;
      if (ef.__v51Normalized) return ef;
      if (ef.customEdited) { ef.__v51Normalized = true; return ef; }
      const hdr = norm(ef.header || "");
      const bodyTxt = norm(ef.script?.text || ef.text || "");
      const fullTxt = hdr + "\n" + bodyTxt;
      if (!ef.phaseOwner) {
        if (/『[^』]*自己的[^』]*階段[^』]*』/.test(hdr)) ef.phaseOwner = "self";
        else if (/『[^』]*對手的[^』]*階段[^』]*』/.test(hdr)) ef.phaseOwner = "opponent";
        else if (/『[^』]*互相的[^』]*階段[^』]*』/.test(hdr)) ef.phaseOwner = "both";
      }
      if (!ef.onlyPhase) {
        if (/『[^』]*攻擊階段』/.test(hdr)) ef.onlyPhase = "ATTACK";
        else if (/『[^』]*主要(?:階段|步驟)』/.test(hdr)) ef.onlyPhase = "MAIN";
        else if (/『[^』]*抽牌階段』/.test(hdr)) ef.onlyPhase = "DRAW";
        else if (/『[^』]*回復階段』/.test(hdr)) ef.onlyPhase = "REFRESH";
        else if (/『[^』]*Core階段』/i.test(hdr)) ef.onlyPhase = "CORE";
        else if (/『[^』]*開始階段』/.test(hdr)) ef.onlyPhase = "START";
        else if (/『[^』]*結束階段』/.test(hdr)) ef.onlyPhase = "END";
      }
      if (ef.kind === "TRIGGERED" && ef.events?.includes("MAIN_STEP_ACTIVATE") && ef.script?.type === "SEQ" && Array.isArray(ef.script.nodes)) {
        const n0 = ef.script.nodes[0];
        if (n0?.op === "ADD_MODIFIER" && n0.modifier?.ruleFlag && /\[?魂Core\]?[^。\n]{0,12}?(?:放置|移至)[^。\n]{0,10}?計數區/.test(String(n0.text || ""))) {
          ef.script.nodes[0] = { op: "MOVE_SOUL_CORE", owner: "self", fromZones: ["reserve", "trash"], toZone: "count", optional: true, text: n0.text };
          if (ef.script.nodes[1] && ef.script.nodes[1].type !== "IF") {
            ef.script.nodes[1] = { type: "IF", cond: { prevSucceeded: true }, then: ef.script.nodes[1], text: ef.script.nodes[1].text };
          }
        }
      }
      if (!ef.fromSoulState && /魂狀態/.test(hdr)) ef.fromSoulState = true;
      if (!ef.fromAdventSource && /煌臨元/.test(hdr)) ef.fromAdventSource = true;
      if (!ef.requireOC && /【OC中/.test(hdr)) ef.requireOC = true;
      if (!ef.requireAdvent && /煌臨中/.test(hdr)) ef.requireAdvent = true;
      if (!ef.requireBrave && /【合體中/.test(hdr)) ef.requireBrave = true;
      if (!ef.noStack && /不能重複|不可重複/.test(fullTxt)) ef.noStack = true;
      if (ef.kind === "TRIGGERED" && Array.isArray(ef.events) && ef.events.includes("PHASE_OWN_ATTACK_START") && (/手牌/.test(hdr) || /手牌中的這張卡牌[^。\n]*攻擊階段開始時[^。\n]*捨棄/.test(norm(cat?.effect || "")))) {
        ef.fromHandTrigger = true;
      }
      if (ef.kind === "TRIGGERED" && /(?:手牌中\s*\/\s*)?(?:在)?廢棄區(?:中)?的這張(?:卡牌|卡|Spirit|Nexus|Magic|Brave)/.test(fullTxt)) {
        if (Array.isArray(ef.events) && ef.events.includes("FLASH_WINDOW")) ef.fromTrashFlash = true;
        else if (/(?:返回手牌|加入手牌|召喚|配置)/.test(fullTxt)) ef.fromTrashTrigger = true;
      }
      const hasSubOnce = ef.script?.type === "SEQ" && Array.isArray(ef.script.nodes) && ef.script.nodes.some(n => n && (n.oncePerTurn || n.onceKey));
      if (!ef.oncePerTurn && !hasSubOnce) {
        const firstLine = (ef.script?.type === "SEQ" && ef.script.nodes?.[0]?.text) ? norm(ef.script.nodes[0].text) : fullTxt;
        if (/一個回合1次[:：]同名|每回合1次[:：]同名/.test(firstLine)) ef.oncePerTurn = "name";
        else if (/一個回合1次|每回合1次|回合1回/.test(firstLine)) ef.oncePerTurn = "card";
      }
      const catEffNorm = norm(cat?.effect || "");
      const extractFullRevealBlock = (revCount) => {
        if (!catEffNorm) return "";
        const m = catEffNorm.match(new RegExp(`(?:從自己卡組上(?:方)?公開|公開自己卡組上(?:方)?的?)\\s*${revCount}\\s*張[^。\\n]*(?:[。\\n]+(?:當中|將其中|其中|該張|那是|剩餘|其餘|須捨棄剩餘|捨棄剩餘)[^。\\n]*){1,3}`));
        return m ? m[0] : "";
      };
      const healNode = (n) => {
        if (!n || typeof n !== "object") return n;
        const nt = norm(n.text || "");
        // Self-heal Gran Release MOVE_CORES whose from.query.owner was wrongly compiled as "opponent"
        if (n.op === "MOVE_CORES" && n.to?.card === "$self" && n.from?.query?.owner === "opponent"
            && ((n.from.query.zones || []).includes("god") || (n.from.query.types || []).includes("god"))
            && !/對手[^。\n]*創界神[^。\n]*放置(?:在|到|移至)這張/.test(nt)) {
          n.from = { ...n.from, query: { ...n.from.query, owner: "self" } };
        }
        // Self-heal truncated compound MODIFY_COUNTER (e.g. PB46-001「使自己的計數值+1，並從空間將1個Core放置到自己的Spirit上。」)
        if (n.op === "MODIFY_COUNTER") {
          const srcCompound = nt || bodyTxt;
          if (/[,，]\s*(?:並且|並|且|同時|然後)(?:從空間|將對手|從(?:自己)?卡組|破壞|回復)|創界神Nexus[^。\n]*Core\s*\+\s*\d+/.test(srcCompound)) {
            const recompiled = compileBlockBodyToAst(srcCompound, cat);
            if (recompiled && recompiled.type === "SEQ" && Array.isArray(recompiled.nodes) && recompiled.nodes.length >= 2) {
              return healNode(recompiled);
            }
          }
          const cm = (nt || bodyTxt || catEffNorm).match(/(?:計數值)?最多為\s*(\d+)\s*點?/);
          if (n.maxCap == null && cm) n.maxCap = Number(cm[1]);
          return n;
        }
        // Self-heal broken single-sentence reveal_deck (e.g. PB46-CX01 offline-compiled into hand + deck_bottom)
        if (n.op === "MOVE_CARDS" && n.mode === "reveal_deck") {
          const pq = n.pickQuery || {};
          const hasFilter = Boolean((Array.isArray(n.pickSlots) && n.pickSlots.length) || pq.nameIncludes?.length || pq.families?.length || pq.familiesAll?.length || pq.types?.length || pq.colors?.length || pq.pureColor || pq.hasBurst);
          const missingRestText = !/剩餘|其餘|須捨棄剩餘|捨棄剩餘/.test(nt);
          if ((!hasFilter || missingRestText) && n.revealCount && catEffNorm) {
            const fullRevTxt = extractFullRevealBlock(n.revealCount);
            if (fullRevTxt && fullRevTxt.length > nt.length + 4) {
              const fixedRev = compileSingleSentenceToAst(fullRevTxt, cat);
              if (fixedRev && fixedRev.mode === "reveal_deck") {
                Object.assign(n, fixedRev);
                n.__healedRevealBlock = fullRevTxt;
              }
            }
          }
          const checkTxt = norm(n.text || bodyTxt || catEffNorm);
          if (/最上方或者最下方|上方或下方|卡組頂或卡組底/.test(checkTxt)) {
            n.restTo = "top_or_bottom";
          }
          if (!n.countUpgrade) {
            const mRev = checkTxt.match(/計數值在\s*(\d+)\s*點或以上時[^。\n]*公開[^。\n]*?\+\s*(\d+)\s*張/);
            const mMax = checkTxt.match(/計數值在\s*(\d+)\s*點或以上時[^。\n]*「1張」[^。\n]*「最多(\d+)張」/);
            if (mRev) n.countUpgrade = { minCount: Number(mRev[1]), revealAdd: Number(mRev[2]) };
            else if (mMax) n.countUpgrade = { minCount: Number(mMax[1]), maxPick: Number(mMax[2]) };
          }
          return n;
        }
        if (Array.isArray(n.nodes)) {
          const nextNodes = [];
          let healedBlock = "";
          for (const ch of n.nodes) {
            const fixed = healNode(ch);
            if (healedBlock && fixed && fixed.mode !== "reveal_deck") {
              const ft = norm(fixed.text || "");
              if (ft && healedBlock.includes(ft) && /^(?:當中|將其中|其中|該張|那是|剩餘|其餘|須捨棄剩餘|捨棄剩餘)/.test(ft)) {
                continue;
              }
            }
            if (fixed?.__healedRevealBlock) healedBlock = fixed.__healedRevealBlock;
            nextNodes.push(fixed);
          }
          n.nodes = nextNodes;
        }
        if (n.cost) n.cost = healNode(n.cost);
        if (n.then) n.then = healNode(n.then);
        if (n.else) n.else = healNode(n.else);
        if (n.body) n.body = healNode(n.body);
        if (Array.isArray(n.options)) n.options = n.options.map(healNode);
        return n;
      };
      if (ef.script && !ef.customEdited) ef.script = healNode(ef.script);
      if (ef.kind === "CONTINUOUS" && ef.modifier?.unblockable) {
        const srcTxt = bodyTxt || norm(cat?.effect || "");
        if (!ef.condition?.minAllyFamilyCount) {
          const mAlly = srcTxt.match(/自己有\s*(\d+)\s*張(?:以上)?持有系統[:：]「([^」]+)」的\s*Spirit/);
          if (mAlly) {
            ef.condition = { ...(ef.condition || {}), minAllyFamilyCount: { family: mAlly[2], count: Number(mAlly[1]) } };
          }
        }
        if (/這張\s*Spirit\s*(?:不能受到防禦|不會被防禦)/.test(srcTxt) && (!ef.targetQuery || !ef.targetQuery.selfOnly)) {
          ef.targetQuery = { selfOnly: true };
        }
      }
      ef.__v51Normalized = true;
      return ef;
    },

    getEffectsForCard(card) {
      const cat = lookupCatalog(card);
      if (!cat) return [];
      let list;
      if (Array.isArray(cat.structuredEffects) && cat.structuredEffects.some(e => e && (Number(e.schema || 0) >= 17 || ALLOWED_KINDS.has(e.kind)))) {
        list = cat.structuredEffects;
      } else {
        if (!cat.__bs5CompiledCache) {
          cat.__bs5CompiledCache = this.compileCard(cat);
        }
        list = cat.__bs5CompiledCache;
      }
      let out = list.map(e => this.normalizeEffectMeta(e, cat));
      if (out.some(e => e && e.customEdited)) return out;
      // Self-heal stale batch-compiled cloud ASTs that dropped post-Gran-Release `then` or mis-parsed openhand->deck_bottom
      const rawEffTxt = norm(cat.effect || "");
      if (rawEffTxt && Array.isArray(cat.structuredEffects) && cat.structuredEffects.length) {
        const outStr = JSON.stringify(out);
        const hasValidGranPay = outStr.includes('"GRAN_RELEASE"') || outStr.includes('"PAY_THEN"');
        const needsGranHeal = /【界放[：:]\s*\d+】/.test(rawEffTxt)
          && /創界神Nexus上(?:的)?\s*\d+\s*個Core[^。\n]*?放置(?:在|到|移至)(?:這張|這個)?(?:Spirit|Ultimate)上[,，]/.test(rawEffTxt)
          && (!hasValidGranPay || (/與對手手元區(?:的)?卡牌?相同Cost/i.test(rawEffTxt) && !outStr.includes('"lockEnemyOpenhandCosts"') && !outStr.includes('"lockCardUseByZoneProp"')));
        const needsOpenhandDeckHeal = /手元區(?:中|的)?\s*\d*\s*張?[^。\n]{0,12}?返回卡組(?:最)?[上下]方/.test(rawEffTxt)
          && !outStr.includes('"deck_bottom"') && !outStr.includes('"deck_top"');
        if (needsGranHeal || needsOpenhandDeckHeal) {
          if (!cat.__bs5SelfHealedCache) {
            cat.__bs5SelfHealedCache = this.compileCard(cat).map(e => this.normalizeEffectMeta(e, cat));
          }
          out = cat.__bs5SelfHealedCache.slice();
        }
      }
      if (cat.number === "BS61-CP04" && !out.some(e => e.events?.includes("AFTER_ENEMY_GAIN_CORE_FROM_SPACE"))) {
        out.unshift(this.normalizeEffectMeta({
          schema: 25,
          kind: "TRIGGERED",
          events: ["AFTER_ENEMY_GAIN_CORE_FROM_SPACE"],
          header: "【設置中】幻境『對手以效果從空間增加Core時』",
          minLv: 0,
          script: {
            op: "MOVE_CARDS",
            query: { owner: "self", zones: ["trash"], pureColor: "紅", count: 1 },
            to: { owner: "self", zone: "hand" },
            optional: true,
            text: "對手以效果從空間增加Core時，自己廢棄區1張純紅色卡牌可以返回手牌。"
          }
        }, cat));
      }
      if (cat.number === "BS62-CX01" && !out.some(e => e.events?.includes("AFTER_TRASH_CORE_TO_SPIRIT"))) {
        out.push(this.normalizeEffectMeta({
          schema: 25,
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
        }, cat));
      }
      if (cat.number === "BS66-CX01" && !out.some(e => e.events?.includes("AFTER_OWN_COUNT_INCREASED"))) {
        out.push(this.normalizeEffectMeta({
          schema: 25,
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
        }, cat));
      }
      if (cat.number === "BS73-CX03") {
        if (!out.some(e => e.events?.includes("AFTER_CARD_RETURNED_TO_DECK"))) {
          out.unshift(this.normalizeEffectMeta({
            schema: 25,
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
          }, cat));
        }
        const skillIdx = out.findIndex(e => e.events?.includes("FLASH_WINDOW") && /契約技/.test(e.header || ""));
        const skillHasChoose = skillIdx >= 0 && JSON.stringify(out[skillIdx].script || {}).includes('"CHOOSE"');
        if (!skillHasChoose) {
          const cleanSkill = this.normalizeEffectMeta({
            schema: 25,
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
          }, cat);
          if (skillIdx >= 0) out[skillIdx] = cleanSkill;
          else out.push(cleanSkill);
        }
      }
      if (cat.number === "BS74-073" && !out.some(e => e.events?.includes("AFTER_CARD_RETURNED_TO_DECK"))) {
        out.push(this.normalizeEffectMeta({
          schema: 25,
          kind: "TRIGGERED",
          events: ["AFTER_CARD_RETURNED_TO_DECK"],
          header: "Lv2『卡牌返回卡組時』",
          minLv: 2,
          oncePerTurn: "card",
          script: {
            op: "MOVE_CORES",
            from: { query: { owner: "opponent", zones: ["god"], count: 1 } },
            to: { zone: "space" },
            amount: 1,
            amountExpr: "returnedDeckCount()",
            optional: true,
            text: "每回合1次，以自己的效果將自己或對手的卡返回了卡組時，每返回了1張卡，便可以將對手創界神Nexus上的1個Core移至空間。"
          }
        }, cat));
      }
      if (cat.number === "PB46-CX01" && !out.some(e => e.events?.includes("PHASE_OWN_ATTACK_START"))) {
        out.unshift(this.normalizeEffectMeta({
          schema: 25,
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
        }, cat));
      }
      if (cat.number === "PB46-RV005") {
        const rep = out.find(e => e.kind === "REPLACEMENT" && e.event === "BEFORE_LIFE_REDUCE");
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
      if (cat.number === "CB04-070") {
        const dep = out.find(e => e.events?.includes("AFTER_DEPLOY") && e.script?.mode === "reveal_deck");
        if (dep?.script?.pickQuery && (dep.script.pickQuery.count || 1) < 5) {
          dep.script.pickQuery.count = 99;
          dep.script.pickQuery.upTo = true;
        }
      }
      if (cat.number === "PB46-X02") {
        const copyIdx = out.findIndex(e => e.events?.includes("AFTER_ATTACK_DECLARE") && /タロス/.test(e.header || ""));
        if (copyIdx >= 0 && !JSON.stringify(out[copyIdx].script || {}).includes("INVOKE_CARD_EFFECT")) {
          out[copyIdx] = this.normalizeEffectMeta({
            schema: 25,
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
          }, cat);
        }
      }
      if (cat.number === "SD41-002") {
        const fl = out.find(e => e.events?.includes("FLASH_WINDOW"));
        if (fl) {
          fl.fromTrashFlash = true;
          if (fl.script?.then?.op === "MOVE_CARDS" && fl.script.then.query && !fl.script.then.query.card) {
            fl.script.then.query = { card: "$self" };
          }
        }
      }
      if (cat.number === "CB11-001") {
        const atkStart = out.find(e => e.events?.includes("PHASE_OWN_ATTACK_START"));
        if (atkStart?.script?.then?.query && Array.isArray(atkStart.script.then.query.colors) && !atkStart.script.then.query.colors.includes("紅")) {
          atkStart.script.then.query.colors = ["紅", "紫"];
        }
      }
      if (cat.number === "SD51-004") {
        const atkStart = out.find(e => e.events?.includes("PHASE_OWN_ATTACK_START"));
        if (atkStart?.script?.type === "SEQ" && Array.isArray(atkStart.script.nodes) && atkStart.script.nodes[0]?.op === "MOVE_CORES") {
          atkStart.script.nodes[0].to = { card: "$self" };
          if (atkStart.script.nodes[1]?.type === "IF" && atkStart.script.nodes[1].cond?.prevSucceeded) {
            atkStart.script.nodes[1].cond = { prevMovedCoresMin: 4 };
          }
        }
      }
      if (cat.number === "BSC47-RV012(A)") {
        const eneStart = out.find(e => e.events?.includes("PHASE_ENEMY_ATTACK_START"));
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
      if (cat.effect && /手牌中的這張卡牌[^。\n]*自己生命值(?:被對手)?削減時[^。\n]*不支付Cost方式使用/.test(norm(cat.effect))) {
        const hasLifeFree = out.some(e => e.fromHandTrigger && Array.isArray(e.events) && e.events.includes("AFTER_LIFE_REDUCED"));
        if (!hasLifeFree) {
          const flashEf = out.find(e => e.kind === "TRIGGERED" && Array.isArray(e.events) && e.events.includes("FLASH_WINDOW"));
          out.push(this.normalizeEffectMeta({
            schema: AST_SCHEMA_VERSION,
            kind: "TRIGGERED",
            events: ["AFTER_LIFE_REDUCED"],
            header: "手牌『自己生命值被對手削減時』不支付Cost使用",
            minLv: 0,
            fromHandTrigger: true,
            onlyIfOwnLifeReduced: true,
            script: {
              type: "SEQ",
              optional: true,
              text: "自己生命值被對手削減時，可以不支付Cost從手牌使用此魔法。",
              nodes: [
                { op: "MOVE_CARDS", query: { card: "$self" }, to: { owner: "self", zone: "trash" }, optional: true, text: "從手牌免費使用並移至廢棄區" },
                ...(flashEf?.script ? [{ type: "IF", cond: { prevSucceeded: true }, then: flashEf.script, text: "發揮此魔法的 Flash 效果" }] : [])
              ]
            }
          }, cat));
        }
      }
      if (cat.effect && /攻擊階段開始時/.test(norm(cat.effect))) {
        const hasAtkStart = out.some(e => Array.isArray(e.events) && e.events.some(ev => ev === "PHASE_OWN_ATTACK_START" || ev === "PHASE_ENEMY_ATTACK_START" || ev === "PHASE_ANY_ATTACK_START"));
        if (!hasAtkStart) {
          if (!cat.__bs5SuppAtkStart) {
            const rawEff = norm(cat.effect || "");
            const handDiscM = rawEff.match(/(?:〔一個回合1次[：:]同名〕\s*)?手牌中的這張卡牌[，,]?(?:可以)?(?:在)?自己的攻擊階段開始時(?:只要)?捨棄([^\n]*(?:\n那個時候[^\n]*)?)/);
            if (handDiscM) {
              const followTxt = handDiscM[1] || "";
              const thenNode = compileBlockBodyToAst(followTxt, cat);
              cat.__bs5SuppAtkStart = [{
                schema: AST_SCHEMA_VERSION,
                kind: "TRIGGERED",
                events: ["PHASE_OWN_ATTACK_START"],
                header: "手牌『自己的攻擊階段開始時』",
                minLv: 0,
                phaseOwner: "self",
                onlyPhase: "ATTACK",
                fromHandTrigger: true,
                oncePerTurn: /同名/.test(handDiscM[0]) ? "name" : null,
                script: {
                  type: "PAY_THEN",
                  optional: true,
                  text: handDiscM[0].trim(),
                  cost: { op: "MOVE_CARDS", query: { card: "$self" }, to: { owner: "self", zone: "trash" }, optional: true, text: "捨棄手牌中的這張卡牌" },
                  then: thenNode
                }
              }];
            } else {
              cat.__bs5SuppAtkStart = this.compileCard(cat).filter(e => Array.isArray(e.events) && e.events.some(ev => ev === "PHASE_OWN_ATTACK_START" || ev === "PHASE_ENEMY_ATTACK_START" || ev === "PHASE_ANY_ATTACK_START"));
            }
          }
          cat.__bs5SuppAtkStart.forEach(se => out.push(this.normalizeEffectMeta(se, cat)));
        }
      }
      return out;
    }
  };

  // =========================================================================
  // LAYER 3: 常時計算層 (BSComputedState) ＋ 權限守衛 ＋ 0-BP 狀態檢查
  // =========================================================================
  function getBs5Modifiers() {
    if (!Array.isArray(gameState.bs5Modifiers)) gameState.bs5Modifiers = [];
    return gameState.bs5Modifiers;
  }
  const origGetCardLvBp = window.getCardEffectiveLvAndBp;
  const origGetTotalSymbols = window.getCardTotalSymbolCount;
  let inComputedRecursion = false;
  let continuousEvalDepth = 0;

  function getBaseLvBpRaw(card) {
    if (typeof origGetCardLvBp === "function") return origGetCardLvBp(card);
    return { lv: 1, bp: 0, maxLvOverride: false };
  }

  function isMirageEffectMeta(ef) {
    return Boolean(ef?.isMirage) || /【設置中】|幻境/.test(String(ef?.header || ""));
  }

  function getActiveContinuousEffects() {
    if (continuousEvalDepth > 0) return [];
    continuousEvalDepth++;
    const out = [];
    try {
    const curPhaseNow = gameState.currentPhase || "START";
    for (const c of Object.values(gameState.cards)) {
      if (c.isFaceDown || c.isSoulState) continue;
      const inMirage = Boolean(c.zone?.startsWith("zone-burst-"));
      const inFieldOrGod = Boolean(c.zone?.startsWith("field-") || c.zone?.startsWith("zone-god-"));
      const extraZoneKey = c.zone?.startsWith("zone-trash-") ? "trash"
        : (c.zone?.startsWith("zone-openhand-") ? "openhand"
        : (c.zone?.startsWith("hand-") ? "hand" : ""));
      if (!inFieldOrGod && !inMirage && !extraZoneKey) continue;
      const cat = lookupCatalog(c);
      if (!cat) continue;
      const effs = BSRuleCompiler.getEffectsForCard(c).filter(e => {
        if (e.kind !== "CONTINUOUS") return false;
        if (c.adventHostId && !e.fromAdventSource) return false;
        if (extraZoneKey) {
          return Array.isArray(e.fromZones) && e.fromZones.includes(extraZoneKey);
        }
        const isMir = isMirageEffectMeta(e);
        return inMirage ? isMir : !isMir;
      });
      if (!effs.length) continue;
      const hostCard = c.braveHostId ? gameState.cards[c.braveHostId] : (c.adventHostId ? gameState.cards[c.adventHostId] : c);
      const base = getBaseLvBpRaw(hostCard || c);
      const cnt = Number(gameState[`${c.owner}_count`]) || 0;
      const activeTurnSide = gameState.activeTurnPlayer || "p1";
      for (const ef of effs) {
        if (ef.phaseOwner === "self" && c.owner !== activeTurnSide) continue;
        if (ef.phaseOwner === "opponent" && c.owner === activeTurnSide) continue;
        const hdrStr = String(ef.header || "");
        const inferredPhase = ef.onlyPhase || (
          /攻擊階段|攻撃ステップ/.test(hdrStr) && !/主要階段|メインステップ/.test(hdrStr) ? "ATTACK" :
          (/主要階段|メインステップ/.test(hdrStr) && !/攻擊階段|攻撃ステップ/.test(hdrStr) ? "MAIN" : null)
        );
        if (inferredPhase && curPhaseNow !== inferredPhase) continue;
        if (!inMirage && !extraZoneKey && !c.braveHostId && !c.adventHostId && (ef.minLv || 0) > 0 && base.lv < ef.minLv) continue;
        if (ef.requireOC && cnt < Number(ef.ocCount ?? cat.oc?.count ?? 0)) continue;
        if (ef.requireAdvent && !(typeof adventChildren === "function" && adventChildren(c).length > 0)) continue;
        if (ef.requireBrave && !(c.braveHostId || (typeof braveChildren === "function" && braveChildren(c).length > 0))) continue;
        if (ef.minHostCores != null) {
          const hc = hostCard || c;
          const hCores = typeof getDisplayedCardCoreCount === "function" ? getDisplayedCardCoreCount(hc) : (hc.cores || 0);
          if (hCores < Number(ef.minHostCores)) continue;
        }
        if (ef.condition && !evalCondition(ef.condition, { owner: c.owner, sourceCard: c, payload: {}, vars: {} })) continue;
        if (ef.selfAttackingOnly) {
          const ab = gameState.activeBattle;
          const atk = ab?.attackerId ? gameState.cards[ab.attackerId] : null;
          const selfHostId = hostCard?.id || c.id;
          if (!atk || (atk.id !== c.id && atk.id !== selfHostId)) continue;
        }
        if (ef.whileAttacking) {
          const ab = gameState.activeBattle;
          const atk = ab?.attackerId ? gameState.cards[ab.attackerId] : null;
          if (!atk) continue;
          const wa = ef.whileAttacking === true ? { selfOnly: true } : ef.whileAttacking;
          if (wa.owner === "opponent") { if (atk.owner === c.owner) continue; }
          else if (wa.owner !== "any") { if (atk.owner !== c.owner) continue; }
          const selfHostId = hostCard?.id || c.id;
          if (wa.selfOnly && atk.id !== c.id && atk.id !== selfHostId) continue;
          const atkCat = lookupCatalog(atk) || {};
          const atkFams = getCardFamilies(atkCat);
          const atkCost = getCardBaseCost(atkCat);
          const atkType = getCardTypeKey(atk, atkCat);
          const atkCols = parseColorsFromText(atkCat.attribute || "");
          if (wa.types?.length && !wa.types.includes(atkType)) continue;
          if (wa.families?.length && !wa.families.some(f => atkFams.includes(f))) continue;
          if (wa.nameIncludes?.length) {
            const normWa = (s) => String(s || "").normalize("NFKC").replace(/＆/g, "&").toLowerCase();
            const atkNm = normWa(atkCat.name || "");
            if (!wa.nameIncludes.some(kw => atkNm.includes(normWa(kw)))) continue;
          }
          if (wa.pureColor && !(atkCols.length === 1 && atkCols[0] === (COLOR_MAP[wa.pureColor] || wa.pureColor))) continue;
          if (wa.colors?.length && !wa.colors.some(col => atkCols.includes(COLOR_MAP[col] || col))) continue;
          if (wa.minCost != null && atkCost < Number(wa.minCost)) continue;
          if (wa.maxCost != null && atkCost > Number(wa.maxCost)) continue;
        }
        out.push({ card: c, cat, ef });
      }
    }
    return out;
    } finally {
      continuousEvalDepth = Math.max(0, continuousEvalDepth - 1);
    }
  }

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

  function noLeaveCauseMatches(ruleCause, actualReason) {
    const r = String(actualReason || "leave").toLowerCase();
    if (ruleCause === "any_leave") return true;
    if (ruleCause === "bp_destroy") return r === "bp_destroy";
    if (ruleCause === "effect_destroy") return r === "bp_destroy" || r === "effect_destroy" || r === "destroy";
    if (ruleCause === "battle_destroy") return r === "battle_destroy";
    return false;
  }

  function noLeaveVictimMatches(ruleVictimTypes, leavingCard, explicitType) {
    if (!Array.isArray(ruleVictimTypes) || !ruleVictimTypes.length) return true;
    const allowed = new Set(ruleVictimTypes.map(t => String(t || "").trim().toLowerCase()));
    const vt = String(explicitType || (leavingCard ? getCardTypeKey(leavingCard, lookupCatalog(leavingCard)) : "") || "").toLowerCase();
    if (allowed.has(vt)) return true;
    if (vt === "brave" && leavingCard?.zone?.startsWith("field-") && !leavingCard.braveHostId && allowed.has("spirit")) return true;
    return false;
  }

  function noLeaveSourceMatches(ruleScope, ruleSrcCardId, actorOwner, sourceCardId) {
    if (ruleScope === "own") return true;
    if (!ruleSrcCardId || !sourceCardId) return false;
    if (ruleSrcCardId === sourceCardId) return true;
    const ruleSrc = gameState.cards[ruleSrcCardId];
    const effSrc = gameState.cards[sourceCardId];
    if (ruleSrc && ruleSrc.braveHostId && ruleSrc.braveHostId === sourceCardId) return true;
    if (effSrc && effSrc.braveHostId && effSrc.braveHostId === ruleSrcCardId) return true;
    return false;
  }

  function evaluateNoLeaveFieldReplace(leaveCtx = {}) {
    const { leavingCard, actorOwner, sourceCardId, destroyReason, victimType, node } = leaveCtx;
    const candidates = [];
    const nodeRaw = node?.noLeaveFieldReplace || node?.to?.noLeaveFieldReplace || leaveCtx.noLeaveFieldReplace;
    if (nodeRaw) {
      const r = normalizeNoLeaveRule(nodeRaw);
      if (r) candidates.push({ rule: r, srcCardId: sourceCardId || null });
    }
    for (const { card: src, ef } of getActiveContinuousEffects()) {
      const raw = ef.modifier?.noLeaveFieldReplace;
      if (!raw) continue;
      if (actorOwner && sideOfCard(src) !== actorOwner) continue;
      const r = normalizeNoLeaveRule(raw);
      if (r) candidates.push({ rule: r, srcCardId: src.id });
    }
    for (const m of getBs5Modifiers()) {
      const raw = m.modifier?.noLeaveFieldReplace;
      if (!raw) continue;
      if (actorOwner && m.owner && m.owner !== actorOwner) continue;
      const r = normalizeNoLeaveRule(raw);
      if (r) candidates.push({ rule: r, srcCardId: m.targetCardId || sourceCardId || null });
    }
    let matchedRule = null;
    let allowSoul = true;
    for (const { rule, srcCardId } of candidates) {
      if (!noLeaveSourceMatches(rule.sourceScope, srcCardId, actorOwner, sourceCardId)) continue;
      if (!noLeaveCauseMatches(rule.cause, destroyReason)) continue;
      if (!noLeaveVictimMatches(rule.victimTypes, leavingCard, victimType)) continue;
      matchedRule = rule;
      if (rule.allowSoulState === false) allowSoul = false;
    }
    return { blocked: Boolean(matchedRule), allowSoulState: allowSoul, rule: matchedRule };
  }
  window.normalizeNoLeaveRule = normalizeNoLeaveRule;
  window.evaluateNoLeaveFieldReplace = evaluateNoLeaveFieldReplace;

  function expandSymbolColorsSpec(spec) {
    const tokens = Array.isArray(spec)
      ? spec.flatMap(x => String(x || "").split(/[,，、|\/\s]+/))
      : String(spec || "").split(/[,，、|\/\s]+/);
    const out = [];
    for (const raw of tokens) {
      const t = raw.trim();
      if (!t) continue;
      const m = t.match(/^([紅紫綠白黃藍赤緑青神究全])(\d+)$/);
      if (m) {
        const col = COLOR_MAP[m[1]] || m[1];
        const n = Math.min(20, Math.max(0, Number(m[2]) || 0));
        for (let i = 0; i < n; i++) out.push(col);
      } else {
        const col = COLOR_MAP[t] || t;
        if (col) out.push(col);
      }
    }
    return out;
  }

  const BSComputedState = {
    getEffectiveCard(card) {
      const cat = lookupCatalog(card) || {};
      const baseType = getCardTypeKey(card, cat);
      const baseColors = parseColorsFromText(cat.attribute || "");
      const baseFams = getCardFamilies(cat);
      const baseCost = getCardBaseCost(cat);
      const braveCostAdd = (card?.zone?.startsWith("field-") && !card.braveHostId && typeof braveChildren === "function")
        ? braveChildren(card).reduce((sum, bc) => sum + getCardBaseCost(lookupCatalog(bc)), 0)
        : 0;
      const baseStats = getBaseLvBpRaw(card);

      const state = {
        card, cat,
        type: baseType,
        cost: baseCost + braveCostAdd,
        costNoBrave: baseCost,
        lv: baseStats.lv || 1,
        bp: baseStats.bp || 0,
        maxLvOverride: Boolean(baseStats.maxLvOverride),
        symbols: getCardBaseSymbols(cat),
        colors: [...baseColors],
        addSymbolColors: [],
        addColoredSymbols: [],
        overrideSymbolColors: null,
        aliasNames: [],
        allowFreeContractAdventOnSelf: false,
        adventSourceAutoBrave: false,
        adventAttachCardName: "",
        families: baseFams,
        armorColors: [],
        canBlockExhausted: false,
        doubleBlockRequired: false,
        unblockable: false,
        cantAttackOrBlock: false,
        cantBlock: false,
        negateEffects: false,
        destroyBpBonus: 0,
        noLeaveFieldReplace: false,
        maxLifeLossPerAttack: null,
        noDeckMill: false,
        immuneToOppDestroy: false,
        immuneToOppBounce: false,
        immuneToOppCoreMove: false,
        immuneToOppEffects: false,
        immunityRules: [],
        immuneToOppNexus: false,
        immuneToOppSpirit: false,
        immuneToOppBurst: false,
        minCoresFloor: 0,
        bpDestroyAllTargets: false,
        noBurst: false,
        noMagic: false,
        noHandUse: false,
        noEffectSummon: false,
        unpreventableBattleEffects: false,
        noFlashOnBlock: false,
        maxBraveCount: 1,
        lifeDamageUnpreventableByColors: [],
        treatReductionAsColor: null,
        noEndAttackStep: false,
        lockEnemyOpenhandCosts: false,
        magicTaxDestroySpirit: 0,
        destroyAtBattleEnd: false,
        atField: false,
        immuneBattleDestroy: false,
        lifeCannotHitZeroByEffect: false,
        zeroGodSymbols: false,
        freePlayColors: [],
        treatAsSpiritBp: 0,
        coreRemoveBonus: 0,
        armorFromSelfColors: false
      };

      if (window.isFullManualMode && window.isFullManualMode()) return state;
      const ownerSide = sideOfCard(card);
      for (const { card: src, ef } of getActiveContinuousEffects()) {
        const mod = ef.modifier || {};
        const sameSide = sideOfCard(src) === ownerSide;
        if (mod.destroyBpBonus && sameSide) state.destroyBpBonus += Number(mod.destroyBpBonus);
        if (mod.noDeckMill) state.noDeckMill = true;
        if (mod.maxLifeLossPerAttack && sameSide) state.maxLifeLossPerAttack = Math.min(state.maxLifeLossPerAttack ?? 99, Number(mod.maxLifeLossPerAttack));
        if (mod.noBurst && !sameSide) state.noBurst = true;
        if (mod.noMagic && !sameSide) state.noMagic = true;
        if (mod.noHandUse && !sameSide) state.noHandUse = true;
        if (mod.noEffectSummon && !sameSide) state.noEffectSummon = true;
        if (mod.unpreventableBattleEffects && sameSide) state.unpreventableBattleEffects = true;
        if (mod.noFlashOnBlock) state.noFlashOnBlock = true;
        if (mod.noEndAttackStep && !sameSide) state.noEndAttackStep = true;
        if (mod.noEndTurn && !sameSide) state.noEndTurn = true;
        if (mod.doubleBlockRequired && sameSide) state.doubleBlockRequired = true;
        if (mod.burstRequiresPayCost && !sameSide) state.burstRequiresPayCost = true;
        if (mod.ignoreWhiteProtection && sameSide) state.ignoreWhiteProtection = true;
        if (mod.opponentLifeLocked && !sameSide) state.opponentLifeLocked = true;
        if (mod.lockEnemyCountAt != null && !sameSide) state.lockEnemyCountAt = Number(mod.lockEnemyCountAt);
        if (mod.enemyLowCostAttackTax && !sameSide) state.enemyLowCostAttackTax = mod.enemyLowCostAttackTax;
        if (mod.coreTaxReserveToTrash && !sameSide) state.coreTaxReserveToTrash = Math.max(state.coreTaxReserveToTrash || 0, Number(mod.coreTaxReserveToTrash) || 1);
        if (mod.cardUseTaxLifeToSpace && !sameSide) state.cardUseTaxLifeToSpace = Math.max(state.cardUseTaxLifeToSpace || 0, Number(mod.cardUseTaxLifeToSpace) || 1);
        if (mod.enemyLvCostDelta && !sameSide) state.enemyLvCostDelta = (state.enemyLvCostDelta || 0) + Number(mod.enemyLvCostDelta);
        if (mod.magicTaxDestroySpirit && !sameSide) state.magicTaxDestroySpirit = Math.max(state.magicTaxDestroySpirit, Number(mod.magicTaxDestroySpirit));
        const baseCoresCount = typeof getDisplayedCardCoreCount === "function" ? getDisplayedCardCoreCount(card) : (card.cores || 0);
        const isSelfOrBraveHost = (src.id === card.id) || (src.braveHostId === card.id);
        const cardInSpiritState = Boolean(card.zone?.startsWith("field-") && !card.isFaceDown && !card.braveHostId && !card.adventHostId && (baseType === "spirit" || baseType === "brave" || state.type === "spirit"));
        const matchContTq = (tq) => {
          if (!tq) return true;
          if (tq.selfOnly || tq.card === "$self") return isSelfOrBraveHost;
          if (tq.excludeSelf && isSelfOrBraveHost) return false;
          if (Array.isArray(tq.anyOf) && tq.anyOf.length) return tq.anyOf.some(sub => matchContTq(sub));
          if (Array.isArray(tq.zones) && tq.zones.length && typeof cardMatchesZoneKey === "function") {
            if (!tq.zones.some(zk => cardMatchesZoneKey(card, zk))) return false;
          }
          if (tq.types?.length) {
            const isSpBr = baseType === "brave" && card.zone?.startsWith("field-") && !card.braveHostId;
            if (!tq.types.includes(baseType) && !(isSpBr && tq.types.includes("spirit"))) return false;
          }
          if (tq.families?.length && !tq.families.some(f => baseFams.includes(f))) return false;
          if (tq.excludeFamilies?.length && tq.excludeFamilies.some(f => baseFams.includes(f))) return false;
          if (tq.pureColor && !(baseColors.length === 1 && baseColors[0] === (COLOR_MAP[tq.pureColor] || tq.pureColor))) return false;
          if (tq.colors?.length && !tq.colors.some(col => baseColors.includes(COLOR_MAP[col] || col))) return false;
          const allNamesNow = [norm(cat.name), ...state.aliasNames.map(norm)].filter(Boolean);
          if (tq.nameIncludes?.length && !tq.nameIncludes.some(nm => allNamesNow.some(cn => cn.includes(nm)))) return false;
          if (tq.excludeNameExact && allNamesNow.some(cn => cn === norm(tq.excludeNameExact))) return false;
          if (tq.excludeNameContains?.length && tq.excludeNameContains.some(nm => allNamesNow.some(cn => cn.includes(nm)))) return false;
          if (tq.hasKeyword && !norm(cat.effect).includes(tq.hasKeyword) && !norm(cat.type).includes(tq.hasKeyword)) return false;
          const tqCostVal = tq.ignoreBraveCost ? baseCost : (baseCost + (typeof braveChildren === "function" ? braveChildren(card).reduce((s, b) => s + getCardBaseCost(lookupCatalog(b)), 0) : 0));
          if (tq.minBaseCost != null && baseCost < Number(tq.minBaseCost)) return false;
          if (tq.maxBaseCost != null && baseCost > Number(tq.maxBaseCost)) return false;
          if (tq.minCost != null && tqCostVal < Number(tq.minCost)) return false;
          if (tq.maxCost != null && tqCostVal > Number(tq.maxCost)) return false;
          if (tq.exactCost != null && tqCostVal !== Number(tq.exactCost)) return false;
          if (tq.exactCosts?.length && !tq.exactCosts.map(Number).includes(tqCostVal)) return false;
          if (tq.minBP != null && (baseStats.bp || 0) < Number(tq.minBP)) return false;
          if (tq.maxBP != null && (baseStats.bp || 0) > Number(tq.maxBP)) return false;
          if (tq.minCores != null && baseCoresCount < Number(tq.minCores)) return false;
          if (tq.maxCores != null && baseCoresCount > Number(tq.maxCores)) return false;
          if (tq.exactCores != null && baseCoresCount !== Number(tq.exactCores)) return false;
          if (tq.minLv != null && (baseStats.lv || 1) < Number(tq.minLv)) return false;
          if (tq.maxLv != null && (baseStats.lv || 1) > Number(tq.maxLv)) return false;
          if (tq.exactLv != null && (baseStats.lv || 1) !== Number(tq.exactLv)) return false;
          if (tq.minSymbols != null && state.symbols < Number(tq.minSymbols)) return false;
          if (tq.maxSymbols != null && state.symbols > Number(tq.maxSymbols)) return false;
          if (tq.exactSymbols != null && state.symbols !== Number(tq.exactSymbols)) return false;
          if (tq.exhaustedOnly && ((Number(card.rotation) || 0) % 360) === 0) return false;
          if (tq.refreshedOnly && ((Number(card.rotation) || 0) % 360) !== 0) return false;
          if (tq.requireBraved && !(card.braveHostId || (typeof braveChildren === "function" && braveChildren(card).length > 0))) return false;
          if (tq.spiritStateOnly && card.braveHostId) return false;
          if (tq.requireAdvent && !(typeof adventChildren === "function" && adventChildren(card).length > 0)) return false;
          if (tq.attacking || tq.attackingOnly) { const ab = gameState.activeBattle; if (!ab || ab.attackerId !== card.id) return false; }
          if (tq.blockingOnly) { const ab = gameState.activeBattle; if (!ab || ab.blockerId !== card.id) return false; }
          if (tq.requireContract && !/契約/.test(norm(cat.type))) return false;
          return true;
        };
        const tqOk = matchContTq(ef.targetQuery);
        const ownerOk = ef.targetQuery?.owner === "opponent" ? !sameSide : (ef.targetQuery?.owner === "any" ? true : sameSide);
        const selfTargetOk = ef.targetQuery ? (ownerOk && tqOk) : isSelfOrBraveHost;
        if (mod.maxBraveCount && selfTargetOk) state.maxBraveCount = Math.max(state.maxBraveCount || 1, Number(mod.maxBraveCount) || 1);
        if (Array.isArray(mod.lifeDamageUnpreventableByColors) && mod.lifeDamageUnpreventableByColors.length && selfTargetOk) state.lifeDamageUnpreventableByColors = [...new Set([...state.lifeDamageUnpreventableByColors, ...mod.lifeDamageUnpreventableByColors])];
        if (mod.treatReductionAsColor && selfTargetOk) state.treatReductionAsColor = mod.treatReductionAsColor;
        if (mod.noLeaveFieldReplace && sameSide && selfTargetOk) state.noLeaveFieldReplace = normalizeNoLeaveRule(mod.noLeaveFieldReplace);
        if (mod.unblockable && selfTargetOk) state.unblockable = true;
        if (mod.canBlockExhausted && selfTargetOk) state.canBlockExhausted = true;
        if (mod.immuneToOppDestroy && selfTargetOk) state.immuneToOppDestroy = true;
        if (mod.immuneToOppBounce && selfTargetOk) state.immuneToOppBounce = true;
        if (mod.immuneToOppCoreMove && selfTargetOk) state.immuneToOppCoreMove = true;
        if (mod.immuneToOppNexus && selfTargetOk) state.immuneToOppNexus = true;
        if (mod.immuneToOppSpirit && selfTargetOk) state.immuneToOppSpirit = true;
        if (mod.immuneToOppBurst && selfTargetOk) state.immuneToOppBurst = true;
        if (Array.isArray(mod.immuneToOpponentTypes) && selfTargetOk) {
          mod.immuneToOpponentTypes.forEach(tp => {
            const k = String(tp || "").toLowerCase();
            if (k === "spirit") state.immuneToOppSpirit = true;
            else if (k === "nexus") state.immuneToOppNexus = true;
            else if (k === "magic") state.immuneToOppMagic = true;
            else if (k === "brave") state.immuneToOppBrave = true;
            else if (k === "ultimate") state.immuneToOppUltimate = true;
            else if (k === "burst") state.immuneToOppBurst = true;
          });
        }
        if (mod.immuneToOppEffects && selfTargetOk) { state.immuneToOppEffects = true; state.immuneToOppDestroy = true; state.immuneToOppBounce = true; state.immuneToOppCoreMove = true; state.immuneToOppNexus = true; state.immuneToOppSpirit = true; state.immuneToOppMagic = true; state.immuneToOppBrave = true; state.immuneToOppUltimate = true; state.immuneToOppBurst = true; }
        if (mod.immunityRule && selfTargetOk && typeof mod.immunityRule === "object") state.immunityRules.push(mod.immunityRule);
        if (mod.openhandProtected && selfTargetOk) state.openhandProtected = true;
        if (mod.cannotSwapByOwnEffect && selfTargetOk) state.cannotSwapByOwnEffect = true;
        if (mod.lvCostDelta && selfTargetOk) state.enemyLvCostDelta = (state.enemyLvCostDelta || 0) + Number(mod.lvCostDelta);
        if (mod.minCoresFloor && selfTargetOk) state.minCoresFloor = Math.max(state.minCoresFloor || 0, Number(mod.minCoresFloor) || 0);
        if (mod.bpDestroyAllTargets && selfTargetOk) state.bpDestroyAllTargets = true;
        if (mod.cantBlock && selfTargetOk) state.cantBlock = true;
        if (mod.atField && selfTargetOk) state.atField = true;
        if (mod.immuneBattleDestroy && selfTargetOk) state.immuneBattleDestroy = true;
        if (mod.treatAsMaxLv && selfTargetOk) state.maxLvOverride = true;
        if (mod.treatAsNameInSpiritState && selfTargetOk && cardInSpiritState) {
          const arr = Array.isArray(mod.treatAsNameInSpiritState) ? mod.treatAsNameInSpiritState : [mod.treatAsNameInSpiritState];
          arr.forEach(nm => { if (nm && !state.aliasNames.includes(nm)) state.aliasNames.push(nm); });
        }
        if (mod.aliasNames && selfTargetOk && (!mod.spiritStateOnly || cardInSpiritState)) {
          const arr = Array.isArray(mod.aliasNames) ? mod.aliasNames : [mod.aliasNames];
          arr.forEach(nm => { if (nm && !state.aliasNames.includes(nm)) state.aliasNames.push(nm); });
        }
        if (mod.allowFreeContractAdventOnSelf && selfTargetOk && (!mod.spiritStateOnly || cardInSpiritState)) {
          state.allowFreeContractAdventOnSelf = true;
        }
        if (mod.adventSourceAutoBrave && selfTargetOk) state.adventSourceAutoBrave = true;
        if (mod.adventAttachCardName && selfTargetOk) state.adventAttachCardName = String(mod.adventAttachCardName).trim();
        if (mod.treatAsSpiritBp && selfTargetOk) {
          state.treatAsSpiritBp = Math.max(state.treatAsSpiritBp, Number(mod.treatAsSpiritBp));
          state.type = "spirit";
          state.bp = Math.max(state.bp, state.treatAsSpiritBp);
        }
        if (mod.lifeCannotHitZeroByEffect && sameSide) state.lifeCannotHitZeroByEffect = true;
        if (mod.zeroGodSymbols) state.zeroGodSymbols = true;
        if (Array.isArray(mod.freePlayColors) && sameSide) state.freePlayColors.push(...mod.freePlayColors);
        if (mod.coreRemoveBonus && sameSide) state.coreRemoveBonus += Number(mod.coreRemoveBonus);
        const normArmorCol = (col) => {
          const k = String(col || "").trim().toLowerCase();
          const enMap = { red: "紅", purple: "紫", green: "綠", white: "白", yellow: "黃", blue: "藍" };
          return enMap[k] || COLOR_MAP[col] || col;
        };
        if (Array.isArray(mod.armorColors) && selfTargetOk) state.armorColors.push(...mod.armorColors.map(normArmorCol).filter(Boolean));
        if (Array.isArray(mod.heavyArmor) && selfTargetOk) state.armorColors.push(...mod.heavyArmor.map(normArmorCol).filter(Boolean));
        if (mod.armorFromOppSymbols && selfTargetOk) {
          const oppSide = card.owner === "p1" ? "p2" : "p1";
          const oppSyms = typeof getPlayerFieldSymbols === "function" ? getPlayerFieldSymbols(oppSide) : {};
          Object.entries(oppSyms).forEach(([col, cnt]) => { if ((Number(cnt) || 0) > 0 && !state.armorColors.includes(col)) state.armorColors.push(col); });
        }
        if (mod.armorFromOwnOpenhand && selfTargetOk) {
          Object.values(gameState.cards).forEach(ohc => {
            if (ohc.owner === card.owner && ohc.zone === `zone-openhand-${card.owner}`) {
              state.armorColors.push(...parseColorsFromText(lookupCatalog(ohc)?.attribute || ""));
            }
          });
        }
        if (mod.armorFromSelfColors && selfTargetOk) state.armorFromSelfColors = true;
        if (Array.isArray(mod.addSymbolColors) && selfTargetOk) state.addSymbolColors.push(...mod.addSymbolColors);
        if (Array.isArray(mod.addColoredSymbols) && selfTargetOk) {
          const cols = mod.addColoredSymbols.map(col => COLOR_MAP[col] || col).filter(Boolean);
          state.addColoredSymbols.push(...cols);
          state.symbols += cols.length;
        }
        if (Array.isArray(mod.lockEnemyCosts) && !sameSide && mod.lockEnemyCosts.map(Number).includes(baseCost)) state.cantAttackOrBlock = true;
        const cModCont = Number(mod.costMod ?? mod.costDelta ?? 0);
        if (cModCont && selfTargetOk) {
          state.cost = Math.max(0, state.cost + cModCont);
          state.costNoBrave = Math.max(0, state.costNoBrave + cModCont);
        }
        if (mod.setCostTo != null && selfTargetOk) {
          state.cost = Math.max(0, Number(mod.setCostTo));
          state.costNoBrave = Math.max(0, Number(mod.setCostTo));
        }
        if (mod.bpDelta && selfTargetOk) state.bp = Math.max(0, state.bp + Number(mod.bpDelta));
        if (mod.symbolDelta && sameSide && (ef.targetQuery ? tqOk : isSelfOrBraveHost)) {
          const sdN = Number(mod.symbolDelta);
          state.symbols += sdN;
          if (sdN > 0 && mod.symbolColor) {
            const scCol = COLOR_MAP[mod.symbolColor] || mod.symbolColor;
            for (let si = 0; si < sdN; si++) state.addColoredSymbols.push(scCol);
          }
        }
        if (mod.symbolDeltaPerQuery && selfTargetOk && mod.symbolDeltaPerQuery.query) {
          const spq = mod.symbolDeltaPerQuery;
          const qObj = spq.query;
          const qOwner = qObj.owner === "opponent" ? oppOf(sideOfCard(src)) : sideOfCard(src);
          const qZones = Array.isArray(qObj.zones) && qObj.zones.length ? qObj.zones : ["field"];
          const matchedCnt = Object.values(gameState.cards).filter(qc => {
            if (!qc || qc.isFaceDown || qc.isSoulState || qc.adventHostId) return false;
            if (qObj.owner && qObj.owner !== "any" && qc.owner !== qOwner) return false;
            const zOk = qZones.some(zk => (zk === "god" && qc.zone === `zone-god-${qc.owner}`) || (zk === "field" && qc.zone === `field-${qc.owner}`) || (zk === "trash" && qc.zone === `zone-trash-${qc.owner}`));
            if (!zOk) return false;
            const qCat = lookupCatalog(qc);
            if (Array.isArray(qObj.nameIncludes) && qObj.nameIncludes.length) {
              const nm = norm(qCat?.name || qc.name || "");
              if (!qObj.nameIncludes.some(sub => nm.includes(norm(sub)))) return false;
            }
            if (Array.isArray(qObj.families) && qObj.families.length) {
              const fams = getCardFamilies(qCat);
              if (!qObj.families.some(f => fams.includes(f))) return false;
            }
            return true;
          }).length;
          const addN = Math.floor(matchedCnt / Math.max(1, Number(spq.perCount || 1)));
          if (addN > 0) {
            state.symbols += addN;
            if (spq.symbolColor) {
              const scCol = COLOR_MAP[spq.symbolColor] || spq.symbolColor;
              for (let si = 0; si < addN; si++) state.addColoredSymbols.push(scCol);
            }
          }
        }
        if (mod.fixedSymbolCount != null && sameSide && (ef.targetQuery ? tqOk : isSelfOrBraveHost)) state.symbols = Number(mod.fixedSymbolCount);
        const ovSymCont = mod.overrideSymbolColors ?? mod.setSymbols;
        if (ovSymCont && selfTargetOk) {
          const cols = expandSymbolColorsSpec(ovSymCont);
          if (cols.length) {
            state.overrideSymbolColors = cols;
            state.symbols = cols.length;
          }
        }
        if (mod.unpreventable && sameSide) state.unpreventable = true;
        if (mod.extraDrawDiscardOne && sameSide) state.extraDrawDiscardOne = true;
        if (mod.godCoresProtected && sameSide) state.godCoresProtected = true;
        if (mod.mirageActive && sameSide) state.mirageActive = true;
        if (mod.mirageOppDrawCounter && sameSide) state.mirageOppDrawCounter = true;
        if (mod.noEnemyAdvent && !sameSide) state.noEnemyAdvent = true;
        if (mod.blockTaxReturnSpirit && !sameSide) state.blockTaxReturnSpirit = Math.max(state.blockTaxReturnSpirit || 0, Number(mod.blockTaxReturnSpirit));
        if (mod.burstTaxEnemyTrashToDeck && !sameSide) state.burstTaxEnemyTrashToDeck = Math.max(state.burstTaxEnemyTrashToDeck || 0, Number(mod.burstTaxEnemyTrashToDeck));
        if (mod.copySelfSymbolsToAllies && src.id !== card.id) {
          let copyMatch = false;
          if (ef.targetQuery) {
            copyMatch = ownerOk && tqOk;
          } else if (sameSide) {
            const isSpiritLike = baseType === "spirit" || (baseType === "brave" && card.zone?.startsWith("field-") && !card.braveHostId);
            if (Array.isArray(ef.allyFilterFamily) && ef.allyFilterFamily.length) {
              copyMatch = isSpiritLike && ef.allyFilterFamily.some(f => baseFams.includes(f));
            } else {
              const txt = norm(ef.text || "");
              const exNm = txt.match(/「([^」]+)」以外/);
              const famM = txt.match(/持有系統[:：]「([^」]+)」/);
              if (famM) {
                const excluded = Boolean(exNm && norm(cat.name) === norm(exNm[1]));
                copyMatch = isSpiritLike && !excluded && baseFams.includes(famM[1]);
              } else {
                copyMatch = isSpiritLike;
              }
            }
          }
          if (copyMatch) {
            state.symbols += getCardBaseSymbols(lookupCatalog(src));
          }
        }
      }

      for (const m of getBs5Modifiers()) {
        if (m.targetCardId && m.targetCardId !== card.id) continue;
        if (!m.targetCardId && m.owner && m.owner !== ownerSide) continue;
        const mod = m.modifier || {};
        const cModDyn = Number(mod.costMod ?? mod.costDelta ?? 0);
        if (cModDyn) {
          state.cost = Math.max(0, state.cost + cModDyn);
          state.costNoBrave = Math.max(0, state.costNoBrave + cModDyn);
        }
        if (mod.setCostTo != null) {
          state.cost = Math.max(0, Number(mod.setCostTo));
          state.costNoBrave = Math.max(0, Number(mod.setCostTo));
        }
        if (mod.bpDelta) state.bp = Math.max(0, state.bp + Number(mod.bpDelta));
        if (mod.symbolDelta) {
          const sdD = Number(mod.symbolDelta);
          state.symbols += sdD;
          if (sdD > 0 && mod.symbolColor) {
            const scColD = COLOR_MAP[mod.symbolColor] || mod.symbolColor;
            for (let si = 0; si < sdD; si++) state.addColoredSymbols.push(scColD);
          }
        }
        if (mod.fixedSymbolCount != null) state.symbols = Number(mod.fixedSymbolCount);
        const ovSymDyn = mod.overrideSymbolColors ?? mod.setSymbols;
        if (ovSymDyn) {
          const cols = expandSymbolColorsSpec(ovSymDyn);
          if (cols.length) {
            state.overrideSymbolColors = cols;
            state.symbols = cols.length;
          }
        }
        if (mod.treatAsMaxLv) state.maxLvOverride = true;
        if (mod.colorless) state.colors = [];
        if (Array.isArray(mod.addColors) && mod.addColors.length) {
          state.colors = [...new Set([...state.colors, ...mod.addColors])];
        }
        const normArmorDyn = (col) => { const k = String(col || "").trim().toLowerCase(); const enMap = { red: "紅", purple: "紫", green: "綠", white: "白", yellow: "黃", blue: "藍" }; return enMap[k] || COLOR_MAP[col] || col; };
        if (Array.isArray(mod.armorColors)) state.armorColors.push(...mod.armorColors.map(normArmorDyn).filter(Boolean));
        if (Array.isArray(mod.heavyArmor)) state.armorColors.push(...mod.heavyArmor.map(normArmorDyn).filter(Boolean));
        if (Array.isArray(mod.immuneToOpponentTypes)) {
          mod.immuneToOpponentTypes.forEach(tp => {
            const k = String(tp || "").toLowerCase();
            if (k === "spirit") state.immuneToOppSpirit = true;
            else if (k === "nexus") state.immuneToOppNexus = true;
            else if (k === "magic") state.immuneToOppMagic = true;
            else if (k === "brave") state.immuneToOppBrave = true;
            else if (k === "ultimate") state.immuneToOppUltimate = true;
            else if (k === "burst") state.immuneToOppBurst = true;
          });
        }
        if (mod.armorFromOwnOpenhand) {
          Object.values(gameState.cards).forEach(ohc => {
            if (ohc.owner === card.owner && ohc.zone === `zone-openhand-${card.owner}`) {
              state.armorColors.push(...parseColorsFromText(lookupCatalog(ohc)?.attribute || ""));
            }
          });
        }
        if (mod.armorFromSelfColors) state.armorFromSelfColors = true;
        if (Array.isArray(mod.lockEnemyCosts) && mod.lockEnemyCosts.map(Number).includes(baseCost)) state.cantAttackOrBlock = true;
        if (mod.unblockable) state.unblockable = true;
        if (mod.immuneToOppDestroy) state.immuneToOppDestroy = true;
        if (mod.immuneToOppBounce) state.immuneToOppBounce = true;
        if (mod.immuneToOppCoreMove) state.immuneToOppCoreMove = true;
        if (mod.immuneToOppNexus) state.immuneToOppNexus = true;
        if (mod.immuneToOppSpirit) state.immuneToOppSpirit = true;
        if (mod.immuneToOppBurst) state.immuneToOppBurst = true;
        if (mod.immuneToOppEffects) { state.immuneToOppEffects = true; state.immuneToOppDestroy = true; state.immuneToOppBounce = true; state.immuneToOppCoreMove = true; state.immuneToOppNexus = true; state.immuneToOppSpirit = true; state.immuneToOppBurst = true; }
        if (mod.immunityRule && typeof mod.immunityRule === "object") state.immunityRules.push(mod.immunityRule);
        if (mod.minCoresFloor) state.minCoresFloor = Math.max(state.minCoresFloor || 0, Number(mod.minCoresFloor) || 0);
        if (mod.bpDestroyAllTargets) state.bpDestroyAllTargets = true;
        if (mod.cantAttackOrBlock) state.cantAttackOrBlock = true;
        if (mod.cantBlock) state.cantBlock = true;
        if (mod.negateEffects) state.negateEffects = true;
        if (mod.noBurst) state.noBurst = true;
        if (mod.noMagic) state.noMagic = true;
        if (mod.noHandUse) state.noHandUse = true;
        if (mod.noEndAttackStep) state.noEndAttackStep = true;
        if (mod.noEndTurn) state.noEndTurn = true;
        if (mod.lockEnemyOpenhandCosts) state.lockEnemyOpenhandCosts = true;
        if (mod.destroyAtBattleEnd) state.destroyAtBattleEnd = true;
        if (mod.enemyLvCostDelta) state.enemyLvCostDelta = (state.enemyLvCostDelta || 0) + Number(mod.enemyLvCostDelta);
        if (mod.lvCostDelta) state.enemyLvCostDelta = (state.enemyLvCostDelta || 0) + Number(mod.lvCostDelta);
        if (mod.openhandProtected) state.openhandProtected = true;
        if (mod.cannotSwapByOwnEffect) state.cannotSwapByOwnEffect = true;
        if (mod.opponentLifeLocked) state.opponentLifeLocked = true;
        if (mod.ignoreWhiteProtection) state.ignoreWhiteProtection = true;
        if (mod.unpreventable) state.unpreventable = true;
        if (mod.noLeaveFieldReplace) state.noLeaveFieldReplace = normalizeNoLeaveRule(mod.noLeaveFieldReplace);
        if (mod.destroyBpBonus) state.destroyBpBonus += Number(mod.destroyBpBonus);
        if (mod.suppressEnemyDrawNexus) state.suppressEnemyDrawNexus = true;
        if (mod.triggerOnBlockEffectsOnAttack) state.triggerOnBlockEffectsOnAttack = true;
        if (mod.sagittNovaClashBurn) state.sagittNovaClashBurn = Math.max(state.sagittNovaClashBurn || 0, Number(mod.sagittNovaClashBurn));
        if (mod.maxLifeLossPerAttack) state.maxLifeLossPerAttack = Math.min(state.maxLifeLossPerAttack ?? 99, Number(mod.maxLifeLossPerAttack));
        if (mod.immuneLifeLossBelowCost) state.immuneLifeLossBelowCost = Math.max(state.immuneLifeLossBelowCost || 0, Number(mod.immuneLifeLossBelowCost));
        if (mod.lifeGuardExceptCost3to6) state.lifeGuardExceptCost3to6 = true;
        if (mod.lifeGuardLowCore) state.lifeGuardLowCore = Math.max(state.lifeGuardLowCore || 0, Number(mod.lifeGuardLowCore));
        if (mod.atField) state.atField = true;
        if (mod.immuneBattleDestroy) state.immuneBattleDestroy = true;
        if (mod.lifeCannotHitZeroByEffect) state.lifeCannotHitZeroByEffect = true;
        if (mod.zeroGodSymbols) state.zeroGodSymbols = true;
        if (Array.isArray(mod.freePlayColors)) state.freePlayColors.push(...mod.freePlayColors);
        if (Array.isArray(mod.addColoredSymbols)) {
          const cols = mod.addColoredSymbols.map(col => COLOR_MAP[col] || col).filter(Boolean);
          state.addColoredSymbols.push(...cols);
          state.symbols += cols.length;
        }
        if (mod.coreRemoveBonus) state.coreRemoveBonus += Number(mod.coreRemoveBonus);
        if (mod.treatAsSpiritBp) {
          state.treatAsSpiritBp = Math.max(state.treatAsSpiritBp, Number(mod.treatAsSpiritBp));
          state.type = "spirit";
          state.bp = Math.max(state.bp, state.treatAsSpiritBp);
        }
      }

      if (state.enemyLvCostDelta && Array.isArray(cat.levels) && cat.levels.length && !state.maxLvOverride) {
        const coresNow = typeof getDisplayedCardCoreCount === "function" ? getDisplayedCardCoreCount(card) : (card.cores || 0);
        const cntNow = Number(gameState[`${ownerSide}_count`] || 0);
        const adj = cat.levels.filter(l => l.count != null ? cntNow >= l.count : coresNow >= (Number(l.core || 0) + state.enemyLvCostDelta)).sort((a, b) => b.level - a.level)[0];
        state.lv = adj ? adj.level : 0;
        if (adj) state.bp = Number(adj.bp || 0);
      }

      if (state.maxLvOverride && Array.isArray(cat.levels) && cat.levels.length) {
        const topLv = [...cat.levels].sort((a, b) => b.level - a.level)[0];
        if (topLv) {
          state.lv = topLv.level;
          const topBp = Number(topLv.bp || 0);
          if (topBp > state.bp) state.bp = topBp;
        }
      }
      if (!state.openhandProtected && (String(card.zone || "").startsWith("hand-") || String(card.zone || "").startsWith("zone-openhand-"))) {
        const ownEffs = BSRuleCompiler.getEffectsForCard(card);
        if (ownEffs.some(ef => ef?.kind === "CONTINUOUS" && ef.modifier?.openhandProtected)) {
          state.openhandProtected = true;
        }
      }
      if (state.armorFromSelfColors && Array.isArray(state.colors) && state.colors.length) {
        state.armorColors.push(...state.colors);
      }
      state.armorColors = [...new Set(state.armorColors)];
      return state;
    },

    getHandCostDelta(player, targetData) {
      let delta = 0;
      const notes = [];
      const targetFams = targetData ? getCardFamilies(targetData) : [];
      const baseCost = targetData ? getCardBaseCost(targetData) : 0;
      const ownLife = Number(gameState[`${player}_life`]) || 0;
      for (const m of getBs5Modifiers()) {
        const mod = m.modifier || {};
        if (mod.enemyHandCostDelta && m.owner === player) {
          delta += Number(mod.enemyHandCostDelta);
          notes.push(`⚡ ${m.sourceName || "戰鬥效果"}：手牌/手元 Cost +${mod.enemyHandCostDelta}`);
        }
        if (mod.ownHandCostDelta && m.owner === player) {
          delta += Number(mod.ownHandCostDelta);
          notes.push(`⚡ ${m.sourceName || "效果"}：手牌/手元 Cost ${mod.ownHandCostDelta > 0 ? "+" : ""}${mod.ownHandCostDelta}`);
        }
        if (mod.ownFamilyCostEqualsLife && m.owner === player && targetFams.includes(mod.ownFamilyCostEqualsLife)) {
          delta += (ownLife - baseCost);
          notes.push(`⚡ ${m.sourceName || "效果"}：「${mod.ownFamilyCostEqualsLife}」Cost 變更為與生命值相同 (${ownLife})`);
        }
      }
      const freeCols = this.getPlayerRestriction(player, "freePlayColors");
      if (Array.isArray(freeCols) && freeCols.length && targetData) {
        const tCols = parseColorsFromText(targetData.attribute || "");
        if (tCols.some(col => freeCols.includes(col))) {
          delta = -baseCost;
          notes.push(`⚡ 場上常時效果：${freeCols.join("/")}色卡牌可免費使用 (Cost 0)`);
        }
      }
      return { delta, notes };
    },

    getMagicAccelReserveTax(player) {
      if (!player || (window.isFullManualMode && window.isFullManualMode())) return { tax: 0, label: "" };
      let totalTax = 0;
      let maxNoStackTax = 0;
      const labels = [];
      const seenNoStack = new Set();
      const normK = (s) => String(s || "").normalize("NFKC").replace(/＆/g, "&").toLowerCase();
      for (const { card: src, ef } of getActiveContinuousEffects()) {
        const mod = ef.modifier || {};
        const taxCfg = mod.magicAccelTaxReserveToTrash;
        if (!taxCfg) continue;
        if (sideOfCard(src) === player) continue;
        const srcOwner = sideOfCard(src);
        let amt = 0;
        let desc = "";
        if (typeof taxCfg === "number") {
          amt = Math.max(0, Number(taxCfg) || 0);
          desc = `${amt} 個 Core`;
        } else if (taxCfg && typeof taxCfg === "object") {
          if (taxCfg.mode === "own_card_count") {
            const names = (Array.isArray(taxCfg.nameIncludes) ? taxCfg.nameIncludes : []).map(normK).filter(Boolean);
            const fams = (Array.isArray(taxCfg.families) ? taxCfg.families : []).map(normK).filter(Boolean);
            const zones = Array.isArray(taxCfg.zones) && taxCfg.zones.length ? taxCfg.zones : ["field", "god"];
            let cnt = 0;
            for (const c of Object.values(gameState.cards)) {
              if (!c || c.owner !== srcOwner || c.isFaceDown || c.isSoulState || c.adventHostId) continue;
              const zOk = (zones.includes("field") && c.zone === `field-${srcOwner}`) || (zones.includes("god") && c.zone === `zone-god-${srcOwner}`);
              if (!zOk) continue;
              const cat = lookupCatalog(c);
              if (!cat) continue;
              const cNm = normK(cat.name);
              const cFm = normK(cat.family);
              const hitName = !names.length || names.some(k => cNm.includes(k));
              const hitFam = !fams.length || fams.some(k => cFm.includes(k));
              if (hitName && hitFam) cnt++;
            }
            amt = cnt * Math.max(1, Number(taxCfg.perCard || 1));
            const targetTag = (taxCfg.nameIncludes?.length ? `「${taxCfg.nameIncludes[0]}」` : (taxCfg.families?.length ? `「${taxCfg.families[0]}」` : "指定卡"));
            desc = `與對手場上${targetTag}同數（${amt} 個）Core`;
          } else {
            amt = Math.max(0, Number(taxCfg.fixedCount ?? taxCfg.count ?? 1) || 0);
            desc = `${amt} 個 Core`;
          }
        }
        if (amt <= 0) continue;
        if (ef.noStack) {
          const nsKey = lookupCatalog(src)?.number || lookupCatalog(src)?.name || src.id;
          if (seenNoStack.has(nsKey)) continue;
          seenNoStack.add(nsKey);
          maxNoStackTax = Math.max(maxNoStackTax, amt);
        } else {
          totalTax += amt;
        }
        labels.push(`${lookupCatalog(src)?.name || "對手場上效果"}：${desc}`);
      }
      return { tax: totalTax + maxNoStackTax, label: labels.join("；") };
    },

    getPlayerRestriction(player, prop) {
      const SUM_PROPS_FM = new Set(["coreRemoveBonus", "destroyBpBonus", "enemyLvCostDelta"]);
      if (window.isFullManualMode && window.isFullManualMode()) return SUM_PROPS_FM.has(prop) ? 0 : false;
      const SELF_PROPS = new Set([
        "maxLifeLossPerAttack", "noDeckMill", "ignoreWhiteProtection", "doubleBlockRequired",
        "destroyBpBonus", "noLeaveFieldReplace", "unpreventable", "extraDrawDiscardOne", "godCoresProtected",
        "mirageActive", "mirageOppDrawCounter", "sagittNovaClashBurn", "triggerOnBlockEffectsOnAttack",
        "suppressEnemyDrawNexus", "immuneLifeLossBelowCost", "lifeGuardExceptCost3to6", "lifeGuardLowCore",
        "lifeGuardAttackerQuery", "ownFamilyCostEqualsLife", "cost5AttackBurnOne",
        "lifeCannotHitZeroByEffect", "freePlayColors", "coreRemoveBonus", "handImmuneToOppEffects", "noHandUse", "maxOppDeckMillPerTurn", "redirectEnemyCoreGainToSelf"
      ]);
      const BOTH_SIDES_PROPS = new Set(["zeroGodSymbols", "noDeckMill"]);
      const SUM_PROPS = new Set(["coreRemoveBonus", "destroyBpBonus", "enemyLvCostDelta"]);
      if (SUM_PROPS.has(prop)) {
        let total = 0;
        for (const { card: src, ef } of getActiveContinuousEffects()) {
          const mod = ef.modifier || {};
          if (!mod[prop]) continue;
          const sameSide = sideOfCard(src) === player;
          if (SELF_PROPS.has(prop) ? sameSide : !sameSide) total += Number(mod[prop]) || 0;
        }
        for (const x of getBs5Modifiers()) {
          if (x && !x.targetCardId && (!x.owner || x.owner === player) && x.modifier && x.modifier[prop]) {
            total += Number(x.modifier[prop]) || 0;
          }
        }
        return total;
      }
      for (const { card: src, ef } of getActiveContinuousEffects()) {
        const mod = ef.modifier || {};
        if (!mod[prop]) continue;
        if (BOTH_SIDES_PROPS.has(prop)) return mod[prop];
        const sameSide = sideOfCard(src) === player;
        if (SELF_PROPS.has(prop) ? sameSide : !sameSide) return mod[prop];
      }
      const m = getBs5Modifiers().find(x => (!x.owner || x.owner === player) && x.modifier && x.modifier[prop]);
      return m ? m.modifier[prop] : false;
    },

    getZonePropLocks(player) {
      if (!player || (window.isFullManualMode && window.isFullManualMode())) return [];
      const locks = [];
      const pushLock = (mod, srcName) => {
        if (!mod) return;
        if (mod.lockEnemyOpenhandCosts) {
          locks.push({ zone: "openhand", zoneOwner: "self", prop: "cost", cardTypes: [], sourceName: srcName || "至高英雄獣トリスメギストス" });
        }
        if (mod.lockCardUseByZoneProp && typeof mod.lockCardUseByZoneProp === "object") {
          const r = mod.lockCardUseByZoneProp;
          locks.push({
            zone: String(r.zone || "openhand"),
            zoneOwner: String(r.zoneOwner || "self"),
            prop: String(r.prop || "cost"),
            cardTypes: Array.isArray(r.cardTypes) ? r.cardTypes : [],
            sourceName: srcName || "動態封鎖效果"
          });
        }
      };
      for (const { card: src, ef } of getActiveContinuousEffects()) {
        const mod = ef.modifier || {};
        if (!mod.lockEnemyOpenhandCosts && !mod.lockCardUseByZoneProp) continue;
        if (sideOfCard(src) !== player) {
          pushLock(mod, lookupCatalog(src)?.name || ef.header || "");
        }
      }
      for (const x of getBs5Modifiers()) {
        if (!x || x.targetCardId || (x.owner && x.owner !== player) || !x.modifier) continue;
        if (x.modifier.lockEnemyOpenhandCosts || x.modifier.lockCardUseByZoneProp) {
          pushLock(x.modifier, x.sourceName || "");
        }
      }
      return locks;
    },

    isCardBlockedByZonePropLock(player, card) {
      if (!player || !card) return null;
      const directLock = getBs5Modifiers().find(m => m && m.targetCardId === card.id && m.modifier?.cannotBeUsed);
      if (directLock) {
        return {
          blocked: true,
          prop: "card",
          sourceName: directLock.sourceName || "場上效果",
          reason: `🚫 受到對手效果（${directLock.sourceName || "場上效果"}）鎖定：此指定卡牌目前不可使用！`
        };
      }
      const locks = this.getZonePropLocks(player);
      if (!locks.length) return null;
      const cardCat = lookupCatalog(card);
      const cardEff = this.getEffectiveCard(card);
      const cardCost = getCardBaseCost(cardCat);
      const cardType = getCardTypeKey(card, cardCat);
      const zonePrefixMap = { openhand: "zone-openhand-", trash: "zone-trash-", field: "field-", god: "zone-god-", exclude: "zone-exclude-", hand: "hand-" };
      const zoneLblMap = { openhand: "手元區", trash: "廢棄區", field: "場上", god: "創界神區", exclude: "除外區", hand: "手牌" };
      for (const lk of locks) {
        if (lk.cardTypes.length && !lk.cardTypes.includes(cardType)) continue;
        const refOwners = lk.zoneOwner === "opponent" ? [oppOf(player)] : (lk.zoneOwner === "any" ? ["p1", "p2"] : [player]);
        const zPre = zonePrefixMap[lk.zone] || "zone-openhand-";
        const refCards = Object.values(gameState.cards).filter(x => {
          if (!x || x.id === card.id) return false;
          if (!refOwners.includes(x.owner)) return false;
          if (x.zone !== `${zPre}${x.owner}`) return false;
          if (lk.zone === "field" && (x.isFaceDown || x.isSoulState || x.adventHostId)) return false;
          return true;
        });
        if (!refCards.length) continue;
        if (lk.prop === "cost") {
          if (cardCost == null || Number.isNaN(Number(cardCost))) continue;
          const hit = refCards.some(rc => {
            const d = lookupCatalog(rc);
            return d && d.cost != null && d.cost !== "" && Number(getCardBaseCost(d)) === Number(cardCost);
          });
          if (hit) {
            return {
              blocked: true,
              prop: "cost",
              matchedValue: cardCost,
              sourceName: lk.sourceName,
              reason: `🚫 受到對手效果（${lk.sourceName}）限制：不可使用與${lk.zoneOwner === "opponent" ? "對手" : "自己"}${zoneLblMap[lk.zone] || lk.zone}相同 Cost (${cardCost}) 的卡牌！`
            };
          }
        } else if (lk.prop === "color") {
          const myCols = cardEff.colors || [];
          if (!myCols.length) continue;
          const hitCol = myCols.find(col => refCards.some(rc => (this.getEffectiveCard(rc).colors || []).includes(col)));
          if (hitCol) {
            return {
              blocked: true,
              prop: "color",
              matchedValue: hitCol,
              sourceName: lk.sourceName,
              reason: `🚫 受到對手效果（${lk.sourceName}）限制：不可使用與${zoneLblMap[lk.zone] || lk.zone}相同屬性 (${hitCol}) 的卡牌！`
            };
          }
        } else if (lk.prop === "family") {
          const myFams = cardEff.families || [];
          if (!myFams.length) continue;
          const hitFam = myFams.find(fm => refCards.some(rc => (this.getEffectiveCard(rc).families || []).includes(fm)));
          if (hitFam) {
            return {
              blocked: true,
              prop: "family",
              matchedValue: hitFam,
              sourceName: lk.sourceName,
              reason: `🚫 受到對手效果（${lk.sourceName}）限制：不可使用與${zoneLblMap[lk.zone] || lk.zone}相同系統 (${hitFam}) 的卡牌！`
            };
          }
        }
      }
      return null;
    },

    hasHandProtection(player) {
      if (!player) return false;
      if (this.getPlayerRestriction(player, "handImmuneToOppEffects")) return true;
      const handCount = Object.values(gameState.cards).filter(x => x.owner === player && x.zone === `hand-${player}`).length;
      for (const c of Object.values(gameState.cards)) {
        if (c.owner !== player || c.isFaceDown || c.isSoulState) continue;
        const inActiveZone = Boolean(c.zone?.startsWith("field-") || c.zone?.startsWith("zone-god-") || c.zone?.startsWith("zone-burst-"));
        if (!inActiveZone) continue;
        const cat = lookupCatalog(c);
        const effTxt = norm(cat?.effect || "");
        if (!/自己(?:的)?手牌(?:就)?(?:不能|不會|不)受到對手(?:的)?效果影響/.test(effTxt)) continue;
        // Find the specific clause / Lv block mentioning hand protection
        const blocks = effTxt.split(/(?=Lv\s*\d)/i);
        for (const blk of blocks) {
          if (!/自己(?:的)?手牌(?:就)?(?:不能|不會|不)受到對手(?:的)?效果影響/.test(blk)) continue;
          const lvM = blk.match(/^Lv\s*(\d+)/i);
          if (lvM && !c.zone?.startsWith("zone-burst-")) {
            const curLv = this.getEffectiveCard(c).lv || 1;
            if (curLv < Number(lvM[1])) continue;
          }
          const maxHandM = blk.match(/(?:假若|若)?自己有\s*(\d+)\s*張手牌或以下|手牌(?:在)?\s*(\d+)\s*張(?:或)?以下/);
          if (maxHandM) {
            const lim = Number(maxHandM[1] || maxHandM[2]);
            if (handCount > lim) continue;
          }
          const godFamM = blk.match(/持有系統[：:]\s*「([^」]+)」(?:的)?創界神/);
          if (godFamM) {
            const reqFam = godFamM[1];
            const hasGod = Object.values(gameState.cards).some(g => {
              if (g.owner !== player || g.isFaceDown || g.isSoulState) return false;
              if (!g.zone?.startsWith("zone-god-") && !g.zone?.startsWith("field-")) return false;
              const gc = lookupCatalog(g);
              const isGod = g.zone?.startsWith("zone-god-") || /創界神/.test(norm(gc?.type || "") + norm(gc?.family || ""));
              return isGod && norm(gc?.family || "").includes(reqFam);
            });
            if (!hasGod) continue;
          }
          return true;
        }
      }
      return false;
    },

    checkZeroBpStateBasedAction() {
      const removed = [];
      const seenIds = new Set();
      for (const m of [...getBs5Modifiers()]) {
        if (!m.targetCardId || !(Number(m.modifier?.bpDelta) < 0)) continue;
        const c = gameState.cards[m.targetCardId];
        if (!c || seenIds.has(c.id) || !c.zone?.startsWith("field-") || c.isFaceDown || c.isSoulState) continue;
        const eff = this.getEffectiveCard(c);
        if (eff.bp <= 0) {
          seenIds.add(c.id);
          const dest = m.modifier.onZeroBp === "deck_bottom" ? `deck-${c.owner}-bottom` : `zone-trash-${c.owner}`;
          removed.push({ card: c, dest, actorOwner: m.owner || oppOf(c.owner) });
        }
      }
      if (!removed.length) return 0;
      const hasAnyLeaveRep = removed.some(({ card }) =>
        Object.values(gameState.cards).some(x =>
          !x.isFaceDown && !x.isSoulState && x.owner === card.owner &&
          (x.zone?.startsWith("field-") || x.zone?.startsWith("zone-god-") || x.zone?.startsWith("zone-burst-")) &&
          BSRuleCompiler.getEffectsForCard(x).some(e => e.kind === "REPLACEMENT" && e.event === "BEFORE_CARD_LEAVE_FIELD")
        )
      );
      if (!hasAnyLeaveRep) {
        removed.forEach(({ card, dest }) => moveCardToZone(card.id, dest));
        return removed.length;
      }
      return (async () => {
        let movedCount = 0;
        for (const { card, dest, actorOwner } of removed) {
          const leaveRes = await BSGameBus.emitBefore("BEFORE_CARD_LEAVE_FIELD", {
            cardId: card.id,
            owner: card.owner,
            reason: "destroy",
            destroyReason: "bp_destroy",
            actorOwner
          });
          if (leaveRes?.stayOnField || leaveRes?.replacedLeave) continue;
          moveCardToZone(card.id, dest);
          movedCount++;
        }
        return movedCount;
      })();
    }
  };

  // Wire BSComputedState live into card stat rendering & symbol counting
  window.getCardEffectiveLvAndBp = function (card) {
    if (!card || inComputedRecursion) return getBaseLvBpRaw(card);
    inComputedRecursion = true;
    try {
      const eff = BSComputedState.getEffectiveCard(card);
      return { lv: eff.lv, bp: eff.bp, maxLvOverride: eff.maxLvOverride };
    } finally { inComputedRecursion = false; }
  };
  if (typeof origGetTotalSymbols === "function") {
    window.getCardTotalSymbolCount = function (card) {
      if (!card || inComputedRecursion) return origGetTotalSymbols(card);
      inComputedRecursion = true;
      try {
        const base = origGetTotalSymbols(card);
        const eff = BSComputedState.getEffectiveCard(card);
        if (Array.isArray(eff.overrideSymbolColors) && eff.overrideSymbolColors.length) {
          const braveExtra = (!card.braveHostId && card.zone?.startsWith("field-") && typeof braveChildren === "function")
            ? braveChildren(card).reduce((s, bc) => s + getCardBaseSymbols(lookupCatalog(bc)), 0)
            : 0;
          return eff.overrideSymbolColors.length + braveExtra;
        }
        return Math.max(base, eff.symbols);
      } finally { inComputedRecursion = false; }
    };
  }

  // =========================================================================
  // LAYER 2: 萬用 Query ＋ 戰場紅光直點 / 懸浮選卡 ＋ 10 原子 AST VM
  // =========================================================================
  let activeBoardClickCleanup = null;

  function clearBs5BoardPick() {
    window.__bsActiveBoardPicker = null;
    if (typeof activeBoardClickCleanup === "function") {
      activeBoardClickCleanup();
      activeBoardClickCleanup = null;
    }
    document.querySelectorAll(".oa-board-selectable, .oa-board-picked").forEach(el => {
      el.classList.remove("oa-board-selectable", "oa-board-picked");
      el.querySelector(".oa-pick-check-badge")?.remove();
    });
    if (typeof resetAllTouchDragState === "function") resetAllTouchDragState();
  }

  function evalExpr(expr, ctx) {
    if (typeof expr === "number") return expr;
    const s = String(expr || "0");
    const own = ctx.owner;
    const opp = oppOf(own);
    const selfEff = ctx.sourceCard ? BSComputedState.getEffectiveCard(ctx.sourceCard) : { lv: 1, bp: 0, cost: 0, costNoBrave: 0, symbols: 1, cat: {} };
    const env = {
      selfLv: () => selfEff.lv,
      selfBP: () => selfEff.bp,
      selfCost: () => selfEff.cost,
      selfCostNoBrave: () => selfEff.costNoBrave ?? selfEff.cost,
      selfSymbols: () => selfEff.symbols,
      ownOpenhandCount: () => Object.values(gameState.cards).filter(c => c.zone === `zone-openhand-${own}`).length,
      enemyOpenhandCount: () => Object.values(gameState.cards).filter(c => c.zone === `zone-openhand-${opp}`).length,
      selfNameIncludes: (kw) => norm(selfEff.cat?.name).includes(kw),
      selfBraveCount: () => (ctx.sourceCard && typeof braveChildren === "function") ? braveChildren(ctx.sourceCard).length : 0,
      blockerSymbols: () => {
        const blk = gameState.activeBattle?.blockerId ? gameState.cards[gameState.activeBattle.blockerId] : null;
        return blk ? BSComputedState.getEffectiveCard(blk).symbols : 0;
      },
      selfCores: () => {
        if (!ctx.sourceCard) return 0;
        return typeof getDisplayedCardCoreCount === "function" ? getDisplayedCardCoreCount(ctx.sourceCard) : (Number(ctx.sourceCard.cores) || 0);
      },
      ownFieldCores: () => Object.values(gameState.cards)
        .filter(c => c.owner === own && c.zone === `field-${own}` && !c.isFaceDown && !c.isSoulState && !c.braveHostId && !c.adventHostId)
        .reduce((sum, c) => sum + (typeof getDisplayedCardCoreCount === "function" ? getDisplayedCardCoreCount(c) : (Number(c.cores) || 0)), 0),
      oppFieldCores: () => Object.values(gameState.cards)
        .filter(c => c.owner === opp && c.zone === `field-${opp}` && !c.isFaceDown && !c.isSoulState && !c.braveHostId && !c.adventHostId)
        .reduce((sum, c) => sum + (typeof getDisplayedCardCoreCount === "function" ? getDisplayedCardCoreCount(c) : (Number(c.cores) || 0)), 0),
      ownGodCores: () => Object.values(gameState.cards)
        .filter(c => c.owner === own && c.zone === `zone-god-${own}` && !c.isFaceDown)
        .reduce((sum, c) => sum + (Number(c.cores) || 0), 0),
      oppGodCores: () => Object.values(gameState.cards)
        .filter(c => c.owner === opp && c.zone === `zone-god-${opp}` && !c.isFaceDown)
        .reduce((sum, c) => sum + (Number(c.cores) || 0), 0),
      ownReserveCores: () => (Number(gameState[`${own}_reserve`]) || 0) + (gameState.soulCoreLocation?.[own] === "reserve" ? 1 : 0),
      oppReserveCores: () => (Number(gameState[`${opp}_reserve`]) || 0) + (gameState.soulCoreLocation?.[opp] === "reserve" ? 1 : 0),
      ownTrashCores: () => (Number(gameState[`${own}_trash_core`]) || 0) + (gameState.soulCoreLocation?.[own] === "trash" ? 1 : 0),
      oppTrashCores: () => (Number(gameState[`${opp}_trash_core`]) || 0) + (gameState.soulCoreLocation?.[opp] === "trash" ? 1 : 0),
      ownLife: () => Number(gameState[`${own}_life`]) || 0,
      oppLife: () => Number(gameState[`${opp}_life`]) || 0,
      ownCount: () => Number(gameState[`${own}_count`]) || 0,
      oppCount: () => Number(gameState[`${opp}_count`]) || 0,
      ownTrashCount: () => Object.values(gameState.cards).filter(c => c.zone === `zone-trash-${own}`).length,
      ownFieldCount: () => Object.values(gameState.cards).filter(c => c.owner === own && c.zone === `field-${own}` && !c.isFaceDown && !c.isSoulState && !c.braveHostId && !c.adventHostId).length,
      ownGodCount: () => Object.values(gameState.cards).filter(c => c.owner === own && c.zone === `zone-god-${own}` && !c.isFaceDown).length,
      zoneCardCount: (ownerKey, zoneKey, filter = {}) => {
        const zArr = Array.isArray(zoneKey) ? zoneKey : [zoneKey || "field"];
        const q = { ...(filter && typeof filter === "object" ? filter : {}), owner: ownerKey || "self", zones: zArr };
        return evalQuery(q, ctx).length;
      },
      ownHandCount: () => Object.values(gameState.cards).filter(c => c.zone === `hand-${own}`).length,
      enemyHandCount: () => Object.values(gameState.cards).filter(c => c.zone === `hand-${opp}`).length,
      enemyHandAndOpenhandCount: () => Object.values(gameState.cards).filter(c => c.zone === `hand-${opp}` || c.zone === `zone-openhand-${opp}`).length,
      ownSetCardCount: () => Object.values(gameState.cards).filter(c => c.owner === own && c.zone === `zone-burst-${own}`).length,
      ownOtherSpiritCount: () => Object.values(gameState.cards).filter(c => { if (c.owner !== own || c.zone !== `field-${own}` || c.isFaceDown || c.isSoulState || c.id === ctx.sourceCard?.id) return false; const tk = getCardTypeKey(c, lookupCatalog(c)); return tk === "spirit" || (tk === "brave" && !c.braveHostId); }).length,
      enemyGodCount: () => Object.values(gameState.cards).filter(c => c.owner === opp && c.zone === `zone-god-${opp}` && !c.isFaceDown).length,
      enemyFieldCount: () => Object.values(gameState.cards).filter(c => c.owner === opp && c.zone === `field-${opp}` && !c.isFaceDown && !c.isSoulState && !c.braveHostId && !c.adventHostId).length,
      destroyedCount: () => Number(ctx.payload?.destroyedCount || (Array.isArray(ctx.vars?.destroyed) ? ctx.vars.destroyed.length : (ctx.vars?.__totalDestroyedCount || 1))),
      lastDestroyedCount: () => Number(ctx.vars?.__totalDestroyedCount || ctx.vars?.__lastDestroyedCount || (Array.isArray(ctx.vars?.destroyed) ? ctx.vars.destroyed.length : 0)),
      totalDestroyedCount: () => Number(ctx.vars?.__totalDestroyedCount || (Array.isArray(ctx.vars?.destroyed) ? ctx.vars.destroyed.length : 0)),
      returnedDeckCount: () => Number(ctx.payload?.returnedCount || 1),
      cardCost: (c) => c ? BSComputedState.getEffectiveCard(c).cost : 0,
      cardLv1BP: (c) => {
        if (!c) return 0;
        const lvls = lookupCatalog(c)?.levels || [];
        const l1 = lvls.find(l => Number(l.level) === 1) || lvls[0];
        return Number(l1?.bp || 0);
      },
      enemyTrashCount: () => Object.values(gameState.cards).filter(c => c.zone === `zone-trash-${opp}`).length,
      enemyTrashSpiritUltCount: () => Object.values(gameState.cards).filter(c => {
        if (c.zone !== `zone-trash-${opp}`) return false;
        const tk = getCardTypeKey(c, lookupCatalog(c));
        return tk === "spirit" || tk === "ultimate";
      }).length,
      cardSymbols: (c) => c ? BSComputedState.getEffectiveCard(c).symbols : 0,
      param: (key, fallback = 0) => {
        const pv = ctx.vars && ctx.vars.$params && ctx.vars.$params[String(key || "A")];
        return pv != null && !Number.isNaN(Number(pv)) ? Number(pv) : Number(fallback || 0);
      },
      sumCost: (arr) => Array.isArray(arr) ? arr.reduce((a, c) => a + getCardBaseCost(lookupCatalog(c)), 0) : 0,
      len: (arr) => Array.isArray(arr) ? arr.length : 0,
      max: Math.max, min: Math.min, floor: Math.floor
    };
    try {
      const fn = new Function(...Object.keys(env), "$ctx", `return (${s});`);
      const val = Number(fn(...Object.values(env), ctx.vars));
      return Number.isFinite(val) ? val : 0;
    } catch { return 0; }
  }
  window.__bsEvalExpr = evalExpr;

  function cardMatchesZoneKey(c, zk) {
    if (!c) return false;
    if (zk === "field") return c.zone === `field-${c.owner}` && !c.isFaceDown && !c.isSoulState && !c.adventHostId;
    if (zk === "god") return c.zone === `zone-god-${c.owner}` && !c.isFaceDown;
    if (zk === "hand") return c.zone === `hand-${c.owner}`;
    if (zk === "openhand") return c.zone === `zone-openhand-${c.owner}`;
    if (zk === "trash") return c.zone === `zone-trash-${c.owner}`;
    if (zk === "burst") return c.zone === `zone-burst-${c.owner}`;
    if (zk === "deck") return c.zone === `deck-${c.owner}`;
    if (zk === "exclude") return c.zone === `zone-exclude-${c.owner}`;
    if (zk === "soul_state") return Boolean(c.isSoulState);
    if (zk === "advent_source") return Boolean(c.adventHostId);
    return false;
  }

  function cardMatchesFilter(c, q, ctx, isSubQuery = false) {
    const eff = BSComputedState.getEffectiveCard(c);
    const srcEff = ctx.sourceCard ? BSComputedState.getEffectiveCard(ctx.sourceCard) : null;
    if (c.owner !== ctx.owner && eff.atField) {
      const hasOppSoulSpirit = Boolean(ctx.sourceCard && srcEff?.type === "spirit" && gameState.soulCoreLocation?.[ctx.owner] === ctx.sourceCard.id);
      if (!hasOppSoulSpirit) return false;
    }
    if (!ctx.asColorless && ctx.sourceCard && c.owner !== ctx.owner && eff.armorColors.length && srcEff?.colors?.some(col => eff.armorColors.includes(col))) {
      const ignoreWhite = Boolean(srcEff?.ignoreWhiteProtection || BSComputedState.getPlayerRestriction(ctx.owner, "ignoreWhiteProtection"));
      const unprevRule = ctx.__activeUnpreventable?.active ? ctx.__activeUnpreventable : null;
      const isGlobalUnprev = Boolean(srcEff?.unpreventable || BSComputedState.getPlayerRestriction(ctx.owner, "unpreventable") || (unprevRule && unprevRule.mode !== "except"));
      let bypassAllArmor = isGlobalUnprev;
      if (!bypassAllArmor && unprevRule && unprevRule.mode === "except") {
        const defCat = lookupCatalog(c) || {};
        const defType = String(defCat.type || "").toLowerCase();
        const defTags = new Set();
        if (c.zone?.startsWith("zone-god-") || defType.includes("創界神") || defType.includes("契約神")) defTags.add("god");
        if (defType.includes("nexus") || defType.includes("ネクサス")) defTags.add("nexus");
        if (defType.includes("spirit") || defType.includes("スピリット")) defTags.add("spirit");
        if (defType.includes("ultimate") || defType.includes("アルティメット")) defTags.add("ultimate");
        if (defType.includes("magic") || defType.includes("マジック")) defTags.add("magic");
        if (defType.includes("brave") || defType.includes("ブレイヴ")) defTags.add("brave");
        const colKeyMap = { "紅": "red", "紫": "purple", "綠": "green", "白": "white", "黃": "yellow", "藍": "blue" };
        (eff.colors || []).forEach(col => { if (colKeyMap[col]) defTags.add(colKeyMap[col]); });
        const exList = Array.isArray(unprevRule.exceptSources) ? unprevRule.exceptSources : [];
        if (!exList.some(k => defTags.has(k))) bypassAllArmor = true;
      }
      if (!bypassAllArmor) {
        const blockingCols = ignoreWhite ? eff.armorColors.filter(col => col !== "白") : eff.armorColors;
        if (srcEff.colors.some(col => blockingCols.includes(col))) return false;
      }
    }
    if (isSubQuery && Array.isArray(q.zones) && q.zones.length) {
      if (!q.zones.some(zk => cardMatchesZoneKey(c, zk))) return false;
    }
    if (q.anyOf && Array.isArray(q.anyOf)) {
      if (!q.anyOf.some(sub => cardMatchesFilter(c, sub, ctx, true))) return false;
    }
    if (q.types?.length) {
      const isSetBurst = Boolean(c.zone === `zone-burst-${c.owner}` && c.isFaceDown);
      if (isSetBurst) {
        if (!q.types.includes("burst")) return false;
      } else {
        const isFieldSpiritBrave = eff.type === "brave" && c.zone?.startsWith("field-") && !c.braveHostId;
        const typeMatched = q.types.includes(eff.type) || (isFieldSpiritBrave && q.types.includes("spirit"));
        if (!typeMatched) return false;
      }
    }
    if (q.families?.length && !q.families.some(f => eff.families.includes(f))) return false;
    if (q.excludeFamilies?.length && q.excludeFamilies.some(f => eff.families.includes(f))) return false;
    if (q.familiesAll?.length) {
      const okAll = q.familiesAll.every(group => String(group).split("|").some(f => eff.families.includes(f)));
      if (!okAll) return false;
    }
    const allCardNames = [norm(eff.cat?.name), ...(Array.isArray(eff.aliasNames) ? eff.aliasNames.map(norm) : [])].filter(Boolean);
    if (q.nameIncludes?.length && !q.nameIncludes.some(nm => allCardNames.some(cn => cn.includes(nm)))) return false;
    if (q.excludeNameExact && allCardNames.some(cn => cn === norm(q.excludeNameExact))) return false;
    if (q.excludeNameContains?.length && q.excludeNameContains.some(nm => allCardNames.some(cn => cn.includes(nm)))) return false;
    if (q.pureColor) {
      const reqPure = COLOR_MAP[q.pureColor] || q.pureColor;
      if (!(eff.colors.length === 1 && eff.colors[0] === reqPure)) return false;
    }
    if (q.colors?.length && !q.colors.some(col => eff.colors.includes(COLOR_MAP[col] || col))) return false;
    if (q.excludeSixColor && Array.isArray(eff.colors) && eff.colors.length >= 6) return false;
    if (q.hasKeyword && !norm(eff.cat?.effect).includes(q.hasKeyword) && !norm(eff.cat?.type).includes(q.hasKeyword)) return false;
    const bpCeilingBonus = srcEff?.destroyBpBonus || 0;
    const maxBp = q.maxBPExpr ? evalExpr(q.maxBPExpr, ctx) : q.maxBP;
    if (maxBp != null && eff.bp > maxBp + bpCeilingBonus) return false;
    const effCostVal = q.ignoreBraveCost ? (eff.costNoBrave ?? eff.cost) : eff.cost;
    const costVals = [effCostVal];
    if (ctx?.__isSelfHandTrashSummon && c.owner === ctx.owner && (c.zone?.startsWith("hand-") || c.zone?.startsWith("zone-trash-"))) {
      for (const cef of BSRuleCompiler.getEffectsForCard(c)) {
        if (cef?.kind === "CONTINUOUS" && cef.modifier?.effectSummonCostAs != null) {
          const altC = Number(cef.modifier.effectSummonCostAs);
          if (Number.isFinite(altC) && !costVals.includes(altC)) costVals.push(altC);
        }
      }
    }
    const maxCost = q.maxCostExpr ? evalExpr(q.maxCostExpr, ctx) : q.maxCost;
    if (maxCost != null && !costVals.some(v => v <= maxCost)) return false;
    if (q.minCost != null && !costVals.some(v => v >= Number(q.minCost))) return false;
    if (q.minBaseCost != null && (eff.costNoBrave ?? eff.cost) < Number(q.minBaseCost)) return false;
    if (q.maxBaseCost != null && (eff.costNoBrave ?? eff.cost) > Number(q.maxBaseCost)) return false;
    if (q.exactCost != null && !costVals.some(v => v === Number(q.exactCost))) return false;
    if (q.exactCosts?.length && !costVals.some(v => q.exactCosts.map(Number).includes(v))) return false;
    const maxSym = q.maxSymbolsExpr ? evalExpr(q.maxSymbolsExpr, ctx) : q.maxSymbols;
    if (maxSym != null && eff.symbols > maxSym) return false;
    if (q.minSymbols != null && eff.symbols < q.minSymbols) return false;
    if (q.exactSymbols != null && eff.symbols !== q.exactSymbols) return false;
    const cores = typeof getDisplayedCardCoreCount === "function" ? getDisplayedCardCoreCount(c) : (c.cores || 0);
    if (q.maxCores != null && cores > q.maxCores) return false;
    if (q.minCores != null && cores < q.minCores) return false;
    if (q.exactCores != null && cores !== q.exactCores) return false;
    if (q.minBP != null && eff.bp < Number(q.minBP)) return false;
    if (q.exactLv != null && eff.lv !== Number(q.exactLv)) return false;
    if (q.minLv != null && eff.lv < Number(q.minLv)) return false;
    if (q.maxLv != null && eff.lv > Number(q.maxLv)) return false;
    if (q.exhaustedOnly && ((Number(c.rotation) || 0) % 360) === 0) return false;
    if (q.refreshedOnly && ((Number(c.rotation) || 0) % 360) !== 0) return false;
    if (q.requireBraved && !(c.braveHostId || (typeof braveChildren === "function" && braveChildren(c).length > 0))) return false;
    if (q.spiritStateOnly && c.braveHostId) return false;
    if (q.requireAdvent && !(typeof adventChildren === "function" && adventChildren(c).length > 0)) return false;
    if (q.requireContract && !/契約/.test(norm(eff.cat?.type))) return false;
    if (q.blockingOnly && gameState.activeBattle?.blockerId !== c.id) return false;
    if ((q.attackingOnly || q.attacking) && gameState.activeBattle?.attackerId !== c.id && ctx.payload?.attackerId !== c.id) return false;
    if (q.battleParticipant) {
      const bpIds = [ctx.payload?.attackerId, ctx.payload?.blockerId, gameState.activeBattle?.attackerId, gameState.activeBattle?.blockerId].filter(Boolean);
      if (!bpIds.includes(c.id)) return false;
    }
    if (q.turnableOnly && !(typeof turnTarget === "function" && turnTarget(c))) return false;
    if (q.requireTurn && !/転醒|轉醒/.test(norm(eff.cat?.rarity)) && !(typeof turnNumber === "function" && turnNumber(eff.cat?.number || c.catalogNumber)) && !/《(?:転醒|轉醒)[：:]|轉醒不可同時|転醒.*同時/.test(norm(eff.cat?.effect))) return false;
    if (q.hasBurst && !/【(?:S|Ｓ)?(?:爆裂|バースト)[：:]/i.test(norm(eff.cat?.effect))) return false;
    if (q.hasSoulBurst && !/【(?:S|Ｓ)(?:爆裂|バースト)[：:]/i.test(norm(eff.cat?.effect))) return false;
    if (q.sameFamilyAs) {
      const refCard = ctx.vars.milled?.[0];
      const refFams = refCard ? getCardFamilies(lookupCatalog(refCard)) : [];
      if (!refFams.length || !refFams.some(f => eff.families.includes(f))) return false;
    }
    return true;
  }

  function cardZoneKeyOf(card) {
    const z = String(card?.zone || "");
    if (z.startsWith("hand-")) return "hand";
    if (z.startsWith("zone-openhand-")) return "openhand";
    if (z.startsWith("zone-trash-")) return "trash";
    if (z.startsWith("field-")) return "field";
    if (z.startsWith("zone-burst-")) return "burst";
    return z;
  }

  window.checkAdventTargetRule = function (card, target) {
    if (!card || !target) return { ok: false, reason: "缺少煌臨卡或目標卡" };
    const rules = BSRuleCompiler.getEffectsForCard(card).filter(e => e && e.kind === "ADVENT_RULE");
    const targetEffAdvent = BSComputedState.getEffectiveCard(target);
    const cardIsContractAdv = /契約煌臨/.test(norm(lookupCatalog(card)?.effect || ""));
    if (!rules.length) {
      const freeByTarget = Boolean(targetEffAdvent?.allowFreeContractAdventOnSelf && cardIsContractAdv);
      return { ok: true, hasRule: false, costMode: freeByTarget ? "free_no_cost" : "pay_soul_to_trash", paySoulCore: !freeByTarget, normalCoreCost: 0, freeTriggered: freeByTarget };
    }
    const own = card.owner;
    const activeTurn = gameState.activeTurnPlayer || "p1";
    const curPhase = gameState.currentPhase || "START";
    const ownCnt = Number(gameState[`${own}_count`]) || 0;
    const srcZone = cardZoneKeyOf(card);
    const failReasons = [];
    for (const r of rules) {
      const altMet = Boolean(r.altCondition && Object.keys(r.altCondition).length && evalCondition(r.altCondition, { owner: own, sourceCard: card, payload: {}, vars: {} }));
      const altOv = altMet ? (r.altOverride || {}) : {};

      const baseZones = Array.isArray(r.fromZones) && r.fromZones.length ? r.fromZones : ["hand"];
      const allowedZones = new Set([...baseZones, ...(Array.isArray(altOv.extraFromZones) ? altOv.extraFromZones : [])]);
      if (srcZone && !allowedZones.has(srcZone)) {
        const zLbl = { hand: "手牌", openhand: "手元區", trash: "廢棄區" };
        failReasons.push(`僅可從「${[...allowedZones].map(z => zLbl[z] || z).join("／")}」進行煌臨`); continue;
      }

      if (!altOv.anyTiming) {
        const timing = String(r.timing || "both_turns");
        if (timing === "own_turn" && activeTurn !== own) { failReasons.push("僅限自己回合可煌臨"); continue; }
        if (timing === "opp_turn" && activeTurn === own) { failReasons.push("僅限對手回合可煌臨"); continue; }
        if (timing === "own_attack" && !(activeTurn === own && curPhase === "ATTACK")) { failReasons.push("僅限自己的攻擊階段可煌臨"); continue; }
        if (timing === "opp_attack" && !(activeTurn !== own && curPhase === "ATTACK")) { failReasons.push("僅限對手的攻擊階段可煌臨"); continue; }
        if (timing === "both_attack" && curPhase !== "ATTACK") { failReasons.push("僅限互相的攻擊階段可煌臨"); continue; }
        if (timing === "own_main" && !(activeTurn === own && curPhase === "MAIN")) { failReasons.push("僅限自己的主要階段可煌臨"); continue; }
      }

      if (r.minCount != null && Number(r.minCount) > 0 && ownCnt < Number(r.minCount) && !altOv.ignoreMinCount) {
        failReasons.push(`需要計數值 ${r.minCount} 以上（目前 ${ownCnt}）`); continue;
      }
      if (r.condition && Object.keys(r.condition).length && !evalCondition(r.condition, { owner: own, sourceCard: card, payload: {}, vars: {} })) {
        failReasons.push("尚未滿足此卡的煌臨前提條件"); continue;
      }

      const ssMode = r.soulStateMode || (r.allowSoulState ? "allow" : "forbid");
      if (target.isSoulState && ssMode === "forbid") {
        failReasons.push("此卡不可對魂狀態的卡牌進行煌臨"); continue;
      }
      if (!target.isSoulState && ssMode === "only") {
        failReasons.push("此卡僅限對魂狀態的契約卡進行煌臨"); continue;
      }

      if (r.targetQuery && Object.keys(r.targetQuery).length) {
        const tq = { ...r.targetQuery };
        delete tq.zones;
        const okT = cardMatchesFilter(target, tq, { owner: own, sourceCard: card, payload: {}, vars: {}, asColorless: true });
        if (!okT) {
          const hints = [];
          if (tq.nameIncludes?.length) hints.push(`卡名含「${tq.nameIncludes.join("／")}」`);
          if (tq.families?.length) hints.push(`系統「${tq.families.join("／")}」`);
          if (tq.colors?.length) hints.push(`屬性「${tq.colors.join("／")}」`);
          if (tq.minCost != null) hints.push(`Cost ${tq.minCost} 以上`);
          if (tq.maxCost != null) hints.push(`Cost ${tq.maxCost} 以下`);
          if (tq.types?.length) hints.push(`種類 ${tq.types.join("/")}`);
          if (tq.requireAdvent) hints.push("煌臨中");
          if (tq.exhaustedOnly) hints.push("疲勞狀態");
          if (tq.refreshedOnly) hints.push("回復狀態");
          failReasons.push(hints.length ? `對象需滿足：${hints.join("、")}` : "目標卡牌不符合自定義煌臨對象條件");
          continue;
        }
      }

      const isContractRule = r.adventType === "contract_advent" || cardIsContractAdv;
      const freeByTarget = Boolean(targetEffAdvent?.allowFreeContractAdventOnSelf && isContractRule);
      const baseCostMode = r.costMode || (r.paySoulCore === false ? "free_no_cost" : "pay_soul_to_trash");
      const effCostMode = (altOv.freeCost || freeByTarget) ? "free_no_cost" : baseCostMode;
      const effNormalCost = (altOv.freeCost || freeByTarget) ? 0 : Math.max(0, Number(r.normalCoreCost || 0));
      return {
        ok: true,
        hasRule: true,
        rule: r,
        costMode: effCostMode,
        paySoulCore: effCostMode === "pay_soul_to_trash" || effCostMode === "pay_soul_and_cores",
        normalCoreCost: effNormalCost,
        freeTriggered: Boolean((altMet && altOv.freeCost) || freeByTarget),
        recoverSoulCoreToSelf: Boolean(altOv.recoverSoulCoreToSelf || r.recoverSoulCoreToSelf)
      };
    }
    return { ok: false, hasRule: true, reason: failReasons[0] || "不符合煌臨條件" };
  };

  window.evaluateMirageRule = function (card, data, prevZone = "") {
    if (!card || !data) return null;
    const rules = BSRuleCompiler.getEffectsForCard(card).filter(e => e && e.kind === "MIRAGE_RULE");
    if (!rules.length) return null;
    const r = rules[0];
    const own = card.owner;
    const srcKey = prevZone.startsWith("hand-") ? "hand" : (prevZone.startsWith("zone-openhand-") ? "openhand" : (prevZone.startsWith("zone-trash-") ? "trash" : ""));
    const allowZones = Array.isArray(r.allowFromZones) && r.allowFromZones.length ? r.allowFromZones : ["hand"];
    if (srcKey && !allowZones.includes(srcKey)) {
      const zLbl = { hand: "手牌", openhand: "手元區", trash: "廢棄區" };
      return { hasRule: true, baseCost: Number(r.mirageCost || 0), effectiveCost: Number(r.mirageCost || 0), zoneBlockedReason: `此幻境僅可從「${allowZones.map(z => zLbl[z] || z).join("／")}」設置` };
    }
    const baseCost = Math.max(0, Number(r.mirageCost ?? 0));
    const freeTriggered = Boolean(r.freeSetCondition && Object.keys(r.freeSetCondition).length && evalCondition(r.freeSetCondition, { owner: own, sourceCard: card, payload: {}, vars: {} }));
    let discountApplied = 0;
    if (!freeTriggered && r.costDiscountCondition && Object.keys(r.costDiscountCondition).length && Number(r.costDiscountAmount || 0) > 0) {
      if (evalCondition(r.costDiscountCondition, { owner: own, sourceCard: card, payload: {}, vars: {} })) {
        discountApplied = Number(r.costDiscountAmount || 0);
      }
    }
    const effectiveCost = freeTriggered ? 0 : Math.max(0, baseCost - discountApplied);
    return {
      hasRule: true,
      baseCost,
      effectiveCost,
      reductionStr: String(r.mirageReduction || "").trim(),
      freeTriggered,
      discountApplied
    };
  };

  function resolveDynamicCount(q, ctx) {
    const own = ctx.owner;
    const ownCnt = Number(gameState[`${own}_count`]) || 0;
    const paramRaw = q && q.countParam && ctx?.vars?.$params ? ctx.vars.$params[String(q.countParam)] : null;
    let count = (paramRaw != null && !Number.isNaN(Number(paramRaw)))
      ? Number(paramRaw)
      : (q.countExpr ? evalExpr(q.countExpr, ctx) : (q.count || 1));
    if (q.countBy) {
      const cb = q.countBy;
      if (cb.metric === "own_nexus_distinct_colors") {
        const cols = new Set();
        Object.values(gameState.cards).forEach(fc => {
          if (fc.owner !== own || !fc.zone?.startsWith("field-") || fc.isFaceDown || fc.isSoulState) return;
          const eff = BSComputedState.getEffectiveCard(fc);
          if (eff.type !== "nexus") return;
          if (cb.families?.length && !cb.families.some(f => eff.families.includes(f))) return;
          if (cb.excludeSixColor && eff.colors.length >= 6) return;
          eff.colors.forEach(col => cols.add(col));
        });
        count = cols.size;
      } else {
        let matched = Object.values(gameState.cards).filter(fc => {
          if (fc.owner !== own || (!fc.zone?.startsWith("field-") && !fc.zone?.startsWith("zone-god-")) || fc.isFaceDown || fc.isSoulState) return false;
          return cardMatchesFilter(fc, cb, ctx);
        }).length;
        if (cb.includeAdventSources) {
          Object.values(gameState.cards).forEach(fc => {
            if (fc.owner === own && fc.adventHostId && cardMatchesFilter(fc, cb, ctx)) matched++;
          });
        }
        count = Math.min(cb.maxCap || 99, Math.floor(matched / Math.max(1, cb.perCards || 1)));
      }
    }
    if (q.countUpgrade && ownCnt >= Number(q.countUpgrade.minCount || 999)) {
      if (q.countUpgrade.targetAdd) count += Number(q.countUpgrade.targetAdd);
      if (q.countUpgrade.maxPick) count = Number(q.countUpgrade.maxPick);
    }
    return Math.max(0, count);
  }

  function evalQuery(q, ctx) {
    if (!q) return [];
    if (q.card === "$self" || q.selfOnly) return ctx.sourceCard ? [ctx.sourceCard] : [];
    if (q.card === "$payload.card") {
      const pids = Array.isArray(ctx.payload?.trashedCardIds) && ctx.payload.trashedCardIds.length ? ctx.payload.trashedCardIds : (ctx.payload?.cardId ? [ctx.payload.cardId] : []);
      return pids.map(id => gameState.cards[id]).filter(c => c && (!q.nameIncludes?.length || cardMatchesFilter(c, { nameIncludes: q.nameIncludes }, ctx)));
    }
    if (q.card === "$prevTargets") {
      return Array.isArray(ctx.vars?.__prevTargets) && ctx.vars.__prevTargets.length ? ctx.vars.__prevTargets.filter(c => c && gameState.cards[c.id]) : (Array.isArray(ctx.vars?.__lastMovedCards) ? ctx.vars.__lastMovedCards.filter(c => c && gameState.cards[c.id]) : []);
    }
    if (q.card === "$payload.sourceCard") {
      const sid = ctx.payload?.sourceCardId || ctx.payload?.attackerId || ctx.payload?.cardId;
      const sc = sid ? gameState.cards[sid] : null;
      return sc ? [sc] : [];
    }
    if (q.card === "$ctx.discarded[0]") return ctx.vars.discarded?.[0] ? [ctx.vars.discarded[0]] : [];
    if (q.ref === "$ctx.played[0]") return ctx.vars.played?.[0] ? [ctx.vars.played[0]] : [];
    const ownerFilter = q.owner === "self" ? [ctx.owner] : (q.owner === "opponent" ? [oppOf(ctx.owner)] : ["p1", "p2"]);
    const rawZones = Array.isArray(q.zones) && q.zones.length ? [...q.zones] : [];
    if (Array.isArray(q.anyOf) && q.anyOf.length) {
      q.anyOf.forEach(sub => {
        if (Array.isArray(sub?.zones) && sub.zones.length) rawZones.push(...sub.zones);
        else if (Array.isArray(sub?.types) && sub.types.includes("burst")) rawZones.push("burst");
        else rawZones.push("field");
      });
    }
    if (!rawZones.length) rawZones.push("field");
    if (q.includeSoulState && !rawZones.includes("soul_state")) rawZones.push("soul_state");
    if (Array.isArray(q.types) && q.types.includes("burst") && !rawZones.includes("burst")) rawZones.push("burst");
    const zoneList = [...new Set(rawZones)];

    if (zoneList.length === 1 && zoneList[0] === "deck") {
      const who = ownerFilter[0];
      const deckIds = [...(gameState[`${who}Deck`] || [])];
      const count = resolveDynamicCount(q, ctx);
      const pickedIds = q.position === "bottom" ? deckIds.slice(-count).reverse() : deckIds.slice(0, count);
      return pickedIds.map(id => gameState.cards[id]).filter(Boolean);
    }

    if (zoneList.length === 1 && zoneList[0] === "advent_source") {
      const host = (q.ofCard && q.ofCard !== "$self" && gameState.cards[q.ofCard]) ? gameState.cards[q.ofCard] : ctx.sourceCard;
      if (!host || typeof adventChildren !== "function") return [];
      return adventChildren(host).filter(c => cardMatchesFilter(c, q, ctx));
    }

    const ownCnt = Number(gameState[`${ctx.owner}_count`]) || 0;
    const effQ = { ...q };
    if (q.countUpgrade && ownCnt >= Number(q.countUpgrade.minCount || 999) && q.countUpgrade.maxCostAdd) {
      effQ.maxCost = Number(effQ.maxCost || 0) + Number(q.countUpgrade.maxCostAdd);
    }

    let list = Object.values(gameState.cards).filter(c => {
      if (c.isStandbyLeaving && !effQ.includeStandby) return false;
      if (!ownerFilter.includes(c.owner)) return false;
      if (effQ.excludeSelf && ctx.sourceCard && c.id === ctx.sourceCard.id) return false;
      const zMatch = zoneList.some(zk => cardMatchesZoneKey(c, zk));
      if (!zMatch) return false;
      return cardMatchesFilter(c, effQ, ctx);
    });

    if ((effQ.mode === "highest_bp" || effQ.highestBP === true) && list.length) {
      const m = Math.max(...list.map(c => BSComputedState.getEffectiveCard(c).bp));
      list = list.filter(c => BSComputedState.getEffectiveCard(c).bp === m);
    } else if ((effQ.mode === "lowest_bp" || effQ.lowestBP === true) && list.length) {
      const m = Math.min(...list.map(c => BSComputedState.getEffectiveCard(c).bp));
      list = list.filter(c => BSComputedState.getEffectiveCard(c).bp === m);
    } else if (effQ.mode === "highest_cost" && list.length) {
      const costOf = c => { const e = BSComputedState.getEffectiveCard(c); return effQ.ignoreBraveCost ? (e.costNoBrave ?? e.cost) : e.cost; };
      const m = Math.max(...list.map(costOf));
      list = list.filter(c => costOf(c) === m);
    } else if (effQ.mode === "lowest_cost" && list.length) {
      const costOf = c => { const e = BSComputedState.getEffectiveCard(c); return effQ.ignoreBraveCost ? (e.costNoBrave ?? e.cost) : e.cost; };
      const m = Math.min(...list.map(costOf));
      list = list.filter(c => costOf(c) === m);
    }
    if (effQ.includeAdventSources && typeof adventChildren === "function") {
      const seenIds = new Set(list.map(c => c.id));
      const subQ = { ...effQ };
      delete subQ.zones;
      delete subQ.includeAdventSources;
      Object.values(gameState.cards).forEach(host => {
        if (!ownerFilter.includes(host.owner)) return;
        if (!(host.zone === `field-${host.owner}` || host.zone === `zone-god-${host.owner}`)) return;
        adventChildren(host).forEach(ac => {
          if (seenIds.has(ac.id)) return;
          if (effQ.excludeSelf && ctx.sourceCard && ac.id === ctx.sourceCard.id) return;
          if (cardMatchesFilter(ac, subQ, ctx)) {
            seenIds.add(ac.id);
            list.push(ac);
          }
        });
      });
    }
    return list;
  }
  window.__bsEvalQuery = evalQuery;

  function getLocalSeatOwner() {
    if (gameState.viewMode === "P1") return "p1";
    if (gameState.viewMode === "P2") return "p2";
    return null;
  }

  function isCardInHiddenZone(c) {
    if (!c) return false;
    const z = String(c.zone || "");
    return z.startsWith("hand-") || (z.startsWith("zone-burst-") && Boolean(c.isFaceDown));
  }

  let activeBs5HudSession = null;

  function setBs5HudSession(meta) {
    activeBs5HudSession = meta ? {
      actorOwner: meta.actorOwner ? String(meta.actorOwner).toLowerCase() : null,
      isPrivate: Boolean(meta.isPrivate),
      kind: meta.kind || "standby",
      rerender: typeof meta.rerender === "function" ? meta.rerender : null,
      lastViewMode: gameState.viewMode
    } : null;
  }

  function clearBs5HudSession() {
    activeBs5HudSession = null;
    document.getElementById("bs5-standby-hud")?.classList.remove("bs5-privacy-hidden");
  }

  function isViewerAuthorizedForPrivateHud(actorOwner) {
    const localOwner = getLocalSeatOwner();
    return Boolean(localOwner && actorOwner && localOwner === String(actorOwner).toLowerCase());
  }

  function syncBs5HudPrivacyForCurrentView() {
    const hud = document.getElementById("bs5-standby-hud");
    if (!hud || hud.classList.contains("hidden") || !activeBs5HudSession) {
      if (hud) hud.classList.remove("bs5-privacy-hidden");
      return false;
    }
    const viewChanged = activeBs5HudSession.lastViewMode !== gameState.viewMode;
    if (viewChanged) {
      activeBs5HudSession.lastViewMode = gameState.viewMode;
      if (typeof activeBs5HudSession.rerender === "function") {
        activeBs5HudSession.rerender();
      }
    }
    const mustHide = Boolean(
      activeBs5HudSession.isPrivate
      && activeBs5HudSession.actorOwner
      && !isViewerAuthorizedForPrivateHud(activeBs5HudSession.actorOwner)
    );
    hud.classList.toggle("bs5-privacy-hidden", mustHide);
    if (mustHide && typeof hideCardPreview === "function") hideCardPreview();
    return mustHide;
  }

  window.__bs5SyncHudPrivacy = syncBs5HudPrivacyForCurrentView;
  window.__bs5GetActiveHudSession = () => activeBs5HudSession;
  window.__bs5PromptCardPicker = (...args) => promptCardPicker(...args);

  function publishBs5LiveHud(payload) {
    if (isSyncing) return;
    const actorOwner = (payload.actorOwner || getLocalSeatOwner() || gameState.activeTurnPlayer || "p1").toLowerCase();
    const actorName = (gameState.seatNames?.[actorOwner] || "").trim() || actorOwner.toUpperCase();
    const rawCards = Array.isArray(payload.cards) ? payload.cards.slice(0, 16) : [];
    const isBlindPick = Boolean(payload.isBlindPick);
    const hasHiddenCards = !isBlindPick && rawCards.some(item => {
      const cObj = item?.id ? gameState.cards[item.id] : null;
      return Boolean(isCardInHiddenZone(cObj));
    });
    const isPrivate = Boolean(payload.isPrivate || hasHiddenCards);
    const safeCards = isPrivate
      ? []
      : rawCards.map(item => {
          const cObj = item?.id ? gameState.cards[item.id] : null;
          const mustMask = Boolean(item?.faceDown || isCardInHiddenZone(cObj));
          if (mustMask) {
            return {
              id: "",
              catalogNumber: "",
              picked: Boolean(item?.picked),
              ineligible: Boolean(item?.ineligible),
              faceDown: true,
              chip: item?.picked ? "✓ 已選" : "非公開"
            };
          }
          return item;
        });
    const safeTitle = isPrivate
      ? String(payload.privateTitle || "非公開區域選卡中")
      : String(payload.title || "效果處理中");
    const safeSubtitle = isPrivate
      ? String(payload.privateSubtitle || "手牌／覆蓋區已隱藏")
      : String(payload.subtitle || "");
    const safeRows = isPrivate
      ? (Array.isArray(payload.privateRows) && payload.privateRows.length
          ? payload.privateRows.slice(0, 6)
          : [{ tag: "🔒 隱私保護", desc: `${actorName} 正在從手牌／覆蓋區選擇卡牌或確認效果…` }])
      : (Array.isArray(payload.rows) ? payload.rows.slice(0, 12) : []);
    gameState.bs5LiveHud = {
      actorOwner,
      actorName,
      isPrivate,
      kind: payload.kind || "standby",
      title: safeTitle,
      subtitle: safeSubtitle,
      rows: safeRows,
      cards: safeCards,
      ts: Date.now()
    };
    updateRoomState();
  }

  function clearBs5LiveHud() {
    if (!gameState.bs5LiveHud) return;
    gameState.bs5LiveHud = null;
    if (!isSyncing) updateRoomState();
  }

  function renderBs5OpponentMirrorHud() {
    syncBs5HudPrivacyForCurrentView();
    const wrap = document.getElementById("bs5-opponent-mirror-hud");
    const shell = document.getElementById("bs5-mirror-shell");
    const tray = document.getElementById("bs5-mirror-tray");
    if (!wrap || !shell || !tray) return;
    const info = gameState.bs5LiveHud;
    const localOwner = getLocalSeatOwner();
    const hudEl = document.getElementById("bs5-standby-hud");
    const localHudOpen = Boolean(hudEl && !hudEl.classList.contains("hidden") && !hudEl.classList.contains("bs5-privacy-hidden"));
    if (!info || localHudOpen || (localOwner && info.actorOwner === localOwner)) {
      wrap.classList.add("hidden");
      shell.innerHTML = "";
      tray.innerHTML = "";
      tray.classList.add("hidden");
      return;
    }
    shell.innerHTML = `<div class="bs5-mirror-head"><span>👁️ ${escapeHtmlSimple(info.actorName)} 操作中（僅供檢視，不可點擊） · ${escapeHtmlSimple(info.title)}</span><span>${escapeHtmlSimple(info.subtitle || "")}</span></div>`;
    (info.rows || []).forEach(r => {
      const row = document.createElement("div");
      row.className = "bs5-row";
      row.style.cursor = "default";
      row.innerHTML = (r.tag ? `<div class="bs5-tag">${escapeHtmlSimple(r.tag)}</div>` : "")
        + `<div class="bs5-desc">${escapeHtmlSimple(r.desc || "")}</div>`;
      shell.appendChild(row);
    });
    tray.innerHTML = "";
    const cardList = info.isPrivate ? [] : (Array.isArray(info.cards) ? info.cards : []);
    if (cardList.length) {
      tray.classList.remove("hidden");
      cardList.forEach(item => {
        const cObj = item.id ? gameState.cards[item.id] : null;
        const hideFace = Boolean(item.faceDown || !item.id || isCardInHiddenZone(cObj));
        const cat = hideFace ? null : ((item.catalogNumber && window.catalogByNumber?.get(item.catalogNumber)) || (cObj ? lookupCatalog(cObj) : null));
        const img = hideFace ? "" : (cObj?.imgBase64 || cardImageCache[item.id] || cat?.image || "");
        const tile = document.createElement("div");
        tile.className = "oa-tray-card" + (item.ineligible ? " is-ineligible" : (item.picked ? " oa-board-picked" : ""));
        tile.style.cursor = "default";
        if (hideFace) tile.classList.add("face-down");
        else if (img) tile.style.backgroundImage = `url("${img}")`;
        if (item.chip) {
          const ch = document.createElement("div");
          ch.className = "bs5-card-chip";
          ch.textContent = item.chip;
          tile.appendChild(ch);
        }
        if (item.picked) {
          const b = document.createElement("div");
          b.className = "oa-pick-check-badge"; b.textContent = "✓";
          tile.appendChild(b);
        }
        tray.appendChild(tile);
      });
    } else {
      tray.classList.add("hidden");
    }
    wrap.classList.remove("hidden");
  }

  function promptCardPicker(cards, opts) {
    return new Promise(resolve => {
      if (!cards.length) return resolve([]);
      if (opts.preferTrigger) {
        const hasTrig = (card) => {
          const cat = lookupCatalog(card);
          return Boolean(
            BSRuleCompiler.getEffectsForCard(card).some(e => e.kind === "TRIGGERED" && Array.isArray(e.events) && e.events.includes(opts.preferTrigger))
            || (cat?.effect && BSRuleCompiler.compileCard(cat).some(e => e.kind === "TRIGGERED" && Array.isArray(e.events) && e.events.includes(opts.preferTrigger)))
          );
        };
        cards = [...cards].sort((a, b) => Number(hasTrig(b)) - Number(hasTrig(a)));
      }
      const getSumVal = (cardObj, sl) => {
        if (!cardObj || !sl?.field) return 0;
        const eff = BSComputedState.getEffectiveCard(cardObj);
        if (!eff) return 0;
        if (sl.field === "cost" && sl.ignoreBraveCost) return Number(eff.costNoBrave ?? eff.cost ?? 0);
        return Number(eff[sl.field] || 0);
      };
      const maxN = Math.max(0, opts.max || 1);
      const minPick = Math.max(0, Number(opts.minCount || 0));
      if (minPick > 0 && cards.length < minPick) return resolve([]);
      if (window.__bsSelfTestAutoPick) {
        if (opts.sumLimit && opts.sumLimit.field) {
          const autoPicked = [];
          let curSum = 0;
          const cap = Math.max(0, Number(opts.sumLimit.max || 0));
          for (const c of cards) {
            const v = getSumVal(c, opts.sumLimit);
            if (curSum + v <= cap) {
              autoPicked.push(c);
              curSum += v;
            }
          }
          return resolve(minPick > 0 && autoPicked.length < minPick ? [] : autoPicked);
        }
        const autoRes = cards.slice(0, opts.all ? cards.length : maxN);
        return resolve(minPick > 0 && autoRes.length < minPick ? [] : autoRes);
      }
      if (maxN === 0 && !opts.all) return resolve([]);
      if (opts.all && !opts.optional) {
        return resolve(cards.slice());
      }
      if (cards.length <= maxN && !opts.upTo && !opts.sumLimit && !opts.optional && !opts.exactRequired && cards.length === 1 && opts.autoSingle) {
        return resolve(cards.slice(0, 1));
      }
      const hud = document.getElementById("bs5-standby-hud");
      const shell = document.getElementById("bs5-shell");
      const tray = document.getElementById("bs5-tray");
      const act = document.getElementById("bs5-actions");
      if (!hud || !shell || !tray || !act) return resolve(cards.slice(0, maxN));

      clearBs5BoardPick();
      const picked = new Set();
      const onBoardCards = cards.filter(c => (c.zone?.startsWith("field-") || c.zone?.startsWith("zone-god-")) && document.getElementById(c.id));
      const useBoardDirect = onBoardCards.length === cards.length && !opts.forceTray;

      const toggleCardId = (cid) => {
        const c = gameState.cards[cid];
        if (!c) return;
        const cat = lookupCatalog(c);
        if (picked.has(cid)) picked.delete(cid);
        else {
          if (opts.distinctName && [...picked].some(id => lookupCatalog(gameState.cards[id])?.name === cat?.name)) return;
          if (opts.sumLimit) {
            const curSum = [...picked].reduce((acc, id) => acc + getSumVal(gameState.cards[id], opts.sumLimit), 0);
            const addVal = getSumVal(c, opts.sumLimit);
            if (curSum + addVal > opts.sumLimit.max) return;
          } else if (picked.size >= maxN) {
            if (maxN === 1) picked.clear();
            else return;
          }
          picked.add(cid);
        }
        render();
      };

      const hasHiddenCards = !opts.blindPick && cards.some(c => isCardInHiddenZone(c));
      const pickerActorOwner = (
        opts.actorOwner
        || (hasHiddenCards ? (cards.find(c => isCardInHiddenZone(c))?.owner || cards[0]?.owner) : null)
        || getLocalSeatOwner()
        || gameState.activeTurnPlayer
        || "p1"
      ).toLowerCase();

      const finish = (resultCards) => {
        clearBs5BoardPick();
        if (typeof hideCardPreview === "function") hideCardPreview();
        tray.innerHTML = "";
        tray.classList.add("hidden");
        hud.classList.add("hidden");
        clearBs5HudSession();
        clearBs5LiveHud();
        renderBs5OpponentMirrorHud();
        resolve(resultCards);
      };

      const render = () => {
        const sumField = opts.sumLimit?.field;
        const curSum = sumField ? [...picked].reduce((acc, id) => acc + getSumVal(gameState.cards[id], opts.sumLimit), 0) : 0;
        const needExact = Boolean(opts.exactRequired) && cards.length >= maxN;
        shell.innerHTML = `<div class="bs5-head"><span>🎯 ${opts.title || "選擇目標卡牌"}</span><span>已選 ${picked.size}${opts.sumLimit ? `（${sumField.toUpperCase()} ${curSum}/${opts.sumLimit.max}）` : ` / ${opts.all ? cards.length : maxN}`}${minPick > 0 ? `（至少 ${minPick} 張）` : ""}</span></div>`
          + (useBoardDirect ? `<div class="bs5-row" style="cursor:default"><div class="bs5-desc" style="color:#fde68a">請直接在戰場上點擊紅色發光的目標卡牌</div></div>` : "");

        if (useBoardDirect) {
          tray.innerHTML = ""; tray.classList.add("hidden");
          cards.forEach(c => {
            const el = document.getElementById(c.id);
            if (!el) return;
            el.classList.add("oa-board-selectable");
            el.classList.toggle("oa-board-picked", picked.has(c.id));
            el.querySelector(".oa-pick-check-badge")?.remove();
            if (picked.has(c.id)) {
              const b = document.createElement("div");
              b.className = "oa-pick-check-badge"; b.textContent = "✓";
              el.appendChild(b);
            }
          });
        } else {
          tray.innerHTML = ""; tray.classList.remove("hidden");
          cards.forEach(c => {
            const cat = lookupCatalog(c);
            const tile = document.createElement("div");
            tile.className = "oa-tray-card" + (picked.has(c.id) ? " oa-board-picked" : "");
            const img = c.imgBase64 || cardImageCache[c.id] || cat?.image || "";
            if (opts.blindPick) tile.classList.add("face-down");
            else if (img) tile.style.backgroundImage = `url("${img}")`;
            const hasPrefTrig = opts.preferTrigger ? Boolean(
              BSRuleCompiler.getEffectsForCard(c).some(e => e.kind === "TRIGGERED" && Array.isArray(e.events) && e.events.includes(opts.preferTrigger))
              || (cat?.effect && BSRuleCompiler.compileCard(cat).some(e => e.kind === "TRIGGERED" && Array.isArray(e.events) && e.events.includes(opts.preferTrigger)))
            ) : false;
            tile.title = opts.blindPick ? "對手手牌（背面盲選）" : `${cat?.name || c.catalogNumber || c.id}${opts.preferTrigger ? (hasPrefTrig ? "（✨ 有召喚時效果）" : "（無召喚時效果）") : ""}`;
            if (opts.preferTrigger) {
              const chip = document.createElement("div");
              chip.className = "bs5-card-chip";
              chip.textContent = hasPrefTrig ? "✨ 有召喚時" : "無召喚時";
              if (hasPrefTrig) chip.style.color = "#fde047";
              tile.appendChild(chip);
            }
            if (picked.has(c.id)) {
              const b = document.createElement("div");
              b.className = "oa-pick-check-badge"; b.textContent = "✓";
              tile.appendChild(b);
            }
            if (!opts.blindPick && img) {
              tile.addEventListener("mouseenter", () => {
                if (typeof controlMode !== "undefined" && controlMode === "PC" && typeof showCardPreviewNextToElement === "function") {
                  showCardPreviewNextToElement(tile, img, c.id, false);
                }
              });
              tile.addEventListener("mouseleave", () => {
                if (typeof controlMode !== "undefined" && controlMode === "PC" && typeof hideCardPreview === "function") hideCardPreview();
              });
            }
            if (!opts.blindPick && typeof window.attachBsInspectButton === "function") window.attachBsInspectButton(tile, c);
            tile.onclick = () => toggleCardId(c.id);
            tray.appendChild(tile);
          });
        }

        act.innerHTML = "";
        const okBtn = document.createElement("button");
        okBtn.className = "bs5-btn danger";
        okBtn.textContent = `✓ 確認執行 (${picked.size})`;
        okBtn.disabled = needExact ? picked.size !== maxN : (minPick > 0 ? picked.size < minPick : (!opts.upTo && !opts.optional && picked.size === 0));
        okBtn.onclick = () => finish([...picked].map(id => gameState.cards[id]).filter(Boolean));
        const skipBtn = document.createElement("button");
        skipBtn.className = "bs5-btn";
        skipBtn.textContent = opts.optional ? "不發動／略過" : "取消";
        skipBtn.onclick = () => finish([]);
        act.append(okBtn, skipBtn);
        setBs5HudSession({ actorOwner: pickerActorOwner, isPrivate: hasHiddenCards, kind: "pick" });
        hud.classList.remove("hidden");
        publishBs5LiveHud({
          actorOwner: pickerActorOwner,
          isPrivate: hasHiddenCards,
          isBlindPick: Boolean(opts.blindPick),
          kind: "pick",
          title: opts.title || "選擇目標卡牌",
          subtitle: `已選 ${picked.size}${opts.sumLimit ? `（${sumField.toUpperCase()} ${curSum}/${opts.sumLimit.max}）` : ` / ${maxN}`}`,
          rows: useBoardDirect ? [{ tag: "", desc: "正在戰場上選擇目標卡牌…" }] : [],
          cards: useBoardDirect ? [] : cards.map(c => ({
            id: c.id, catalogNumber: c.catalogNumber || "", picked: picked.has(c.id), faceDown: Boolean(opts.blindPick)
          }))
        });
        renderBs5OpponentMirrorHud();
      };

      if (useBoardDirect) {
        if (typeof hideCardPreview === "function") hideCardPreview();
        const candIds = new Set(cards.map(c => c.id));
        let tapStart = null;
        let lastTouchPickTs = 0;
        window.__bsActiveBoardPicker = { candIds, toggle: toggleCardId };
        const downHandler = (e) => {
          const cardEl = e.target?.closest?.(".card");
          if (!cardEl || !candIds.has(cardEl.id)) return;
          tapStart = { id: cardEl.id, x: e.clientX || 0, y: e.clientY || 0, pointerId: e.pointerId };
          if (typeof controlMode !== "undefined" && controlMode === "MOBILE") {
            e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
          }
        };
        const upHandler = (e) => {
          if (typeof controlMode === "undefined" || controlMode !== "MOBILE") return;
          const cardEl = e.target?.closest?.(".card");
          if (!cardEl || !candIds.has(cardEl.id)) { tapStart = null; return; }
          const moved = tapStart && tapStart.id === cardEl.id ? Math.hypot((e.clientX || 0) - tapStart.x, (e.clientY || 0) - tapStart.y) : 0;
          tapStart = null;
          if (moved > 24) return;
          lastTouchPickTs = Date.now();
          e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
          if (typeof hideCardPreview === "function") hideCardPreview();
          toggleCardId(cardEl.id);
        };
        const clickHandler = (e) => {
          const cardEl = e.target?.closest?.(".card");
          if (!cardEl || !candIds.has(cardEl.id)) return;
          e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
          if (Date.now() - lastTouchPickTs < 350) return;
          if (typeof hideCardPreview === "function") hideCardPreview();
          toggleCardId(cardEl.id);
        };
        document.addEventListener("pointerdown", downHandler, true);
        document.addEventListener("pointerup", upHandler, true);
        document.addEventListener("click", clickHandler, true);
        activeBoardClickCleanup = () => {
          document.removeEventListener("pointerdown", downHandler, true);
          document.removeEventListener("pointerup", upHandler, true);
          document.removeEventListener("click", clickHandler, true);
        };
      }

      render();
    });
  }

  function evalCondition(cond, ctx) {
    if (!cond) return true;
    if (Array.isArray(cond.allOf) && cond.allOf.length) {
      if (!cond.allOf.every(sub => evalCondition(sub, ctx))) return false;
    }
    if (!cond.matchCard && Array.isArray(cond.anyOf) && cond.anyOf.length) {
      if (!cond.anyOf.some(sub => evalCondition(sub, ctx))) return false;
    }
    if (cond.not && typeof cond.not === "object") {
      if (evalCondition(cond.not, ctx)) return false;
    }
    const own = ctx.owner;
    const opp = oppOf(own);
    const cnt = Number(gameState[`${own}_count`]) || 0;
    const life = Number(gameState[`${own}_life`]) || 0;
    const oppLife = Number(gameState[`${opp}_life`]) || 0;
    const turnCnt = Number(gameState.turnCount || 1);
    if (cond.minCount != null && cnt < Number(cond.minCount)) return false;
    if (cond.maxCount != null && cnt > Number(cond.maxCount)) return false;
    if (cond.maxLife != null && life > Number(cond.maxLife)) return false;
    if (cond.maxOppLife != null && oppLife > Number(cond.maxOppLife)) return false;
    if (cond.minTurnCount != null && turnCnt < Number(cond.minTurnCount)) return false;
    if (cond.soulCoreInTrash && gameState.soulCoreLocation?.[own] !== "trash") return false;
    if (cond.oppAttackStep && !((gameState.currentPhase || "") === "ATTACK" && (gameState.activeTurnPlayer || "p1") !== own)) return false;
    if (cond.oppHasCard) {
      const oq = { ...cond.oppHasCard, owner: "opponent", zones: cond.oppHasCard.zones || ["field"] };
      if (!evalQuery(oq, ctx).length) return false;
    }
    if (cond.prevSucceeded && !ctx.lastOk) return false;
    if (cond.prevZeroBpTriggered && !(ctx.lastZeroBpRemoved > 0)) return false;
    if (cond.prevVanishedMin != null && (ctx.lastVanishedCount || 0) < cond.prevVanishedMin) return false;
    if (cond.prevVanishedCount != null && (ctx.lastVanishedCount || 0) !== cond.prevVanishedCount) return false;
    if (cond.prevMovedCoresMin != null && (ctx.lastMovedCores || 0) < Number(cond.prevMovedCoresMin)) return false;
    if (cond.onlyIfTargetNotSelf && ctx.lastTargetWasSelf) return false;
    if (cond.summonedByBurst && !ctx.payload?.fromBurst) return false;
    if (cond.summonedByEffect && !(ctx.payload?.byEffect || ctx.payload?.fromEffect || ctx.payload?.freePlay || ctx.payload?.fromBurst)) return false;
    const reqCardName = cond.hasCardName || cond.hasAllyName;
    if (reqCardName) {
      const targets = (Array.isArray(reqCardName) ? reqCardName : String(reqCardName).split(/[\/／|]/)).map(s => norm(s)).filter(Boolean);
      const ok = Object.values(gameState.cards).some(c => {
        if (c.owner !== own || !(c.zone?.startsWith("field-") || c.zone?.startsWith("zone-god-") || c.isSoulState)) return false;
        const cEff = BSComputedState.getEffectiveCard(c);
        const names = [norm(lookupCatalog(c)?.name), ...(cEff?.aliasNames || []).map(norm)].filter(Boolean);
        return targets.some(t => names.some(nm => nm.includes(t)));
      });
      if (!ok) return false;
    }
    if (cond.hasOwnCard) {
      const baseZones = Array.isArray(cond.hasOwnCard.zones) && cond.hasOwnCard.zones.length
        ? [...cond.hasOwnCard.zones]
        : (cond.hasOwnCard.includeSoulState ? ["field", "god", "soul_state"] : ["field", "god"]);
      const q = { ...cond.hasOwnCard, owner: "self", zones: baseZones };
      let foundOwn = evalQuery(q, ctx).length > 0;
      if (!foundOwn && cond.hasOwnCard.includeAdventSources && typeof adventChildren === "function") {
        const subQ = { ...q };
        delete subQ.zones;
        foundOwn = Object.values(gameState.cards).some(host =>
          host.owner === own && (host.zone === `field-${own}` || host.zone === `zone-god-${own}`) &&
          adventChildren(host).some(ac => cardMatchesFilter(ac, subQ, { ...ctx, asColorless: true }, false))
        );
      }
      if (!foundOwn) return false;
    }
    if (cond.enemyOpenhandHas && !evalQuery({ ...cond.enemyOpenhandHas, owner: "opponent", zones: ["openhand"] }, ctx).length) return false;
    if (cond.minAllyFamilyCount) {
      const req = cond.minAllyFamilyCount;
      const n = evalQuery({ owner: "self", zones: ["field"], families: [req.family] }, ctx).length;
      if (n < Number(req.count || 1)) return false;
    }
    if (Array.isArray(cond.allTrashFamilies) && cond.allTrashFamilies.length) {
      const trashCards = Object.values(gameState.cards).filter(tc => tc.owner === own && tc.zone === `zone-trash-${own}`);
      for (const tc of trashCards) {
        const tfams = getCardFamilies(lookupCatalog(tc) || {});
        if (!cond.allTrashFamilies.some(f => tfams.includes(f))) return false;
      }
    }
    if (cond.minOwnSymbolColors != null) {
      const syms = typeof getPlayerFieldSymbols === "function" ? getPlayerFieldSymbols(own) : {};
      const sixCols = ["紅", "紫", "綠", "白", "黃", "藍"].filter(col => (Number(syms[col]) || 0) > 0);
      if (sixCols.length < Number(cond.minOwnSymbolColors)) return false;
    }
    if (cond.minFamilyColors) {
      const req = cond.minFamilyColors;
      const colSet = new Set();
      evalQuery({ owner: "self", zones: ["field", "god"], types: req.types || ["spirit", "nexus"], families: req.family ? [req.family] : [] }, ctx)
        .forEach(c => BSComputedState.getEffectiveCard(c).colors.forEach(col => colSet.add(col)));
      if (colSet.size < Number(req.count || 6)) return false;
    }
    if (cond.matchCard) {
      const ref = cond.matchCard === "$ctx.milled[0]" ? ctx.vars.milled?.[0] : null;
      if (!ref) return false;
      if (!cardMatchesFilter(ref, cond, ctx)) return false;
    }
    if (cond.cardCostMax) {
      const ref = cond.cardCostMax.ref === "$ctx.moved[0]" ? ctx.vars.moved?.[0] : null;
      if (!ref || getCardBaseCost(lookupCatalog(ref)) > Number(cond.cardCostMax.max)) return false;
    }
    if (cond.cardCostMin) {
      const ref = cond.cardCostMin.ref === "$ctx.moved[0]" ? ctx.vars.moved?.[0] : (ctx.vars.played?.[0] || null);
      if (!ref || getCardBaseCost(lookupCatalog(ref)) < Number(cond.cardCostMin.min)) return false;
    }
    if (cond.prevMovedCoresMin != null) {
      const movedC = Number(ctx.vars?.__lastMovedCores ?? ctx.lastMovedCores ?? 0);
      if (movedC < Number(cond.prevMovedCoresMin)) return false;
    }
    if (cond.noOppBravedInBattle) {
      const ab = gameState.activeBattle;
      const oppIds = [ab?.attackerId, ab?.blockerId].filter(Boolean).map(id => gameState.cards[id]).filter(c => c && c.owner === opp);
      const hasOppBraved = oppIds.some(c => Boolean(c.braveHostId || (typeof braveChildren === "function" && braveChildren(c).length > 0)));
      if (hasOppBraved) return false;
    }
    if (cond.prevAddedToHand) {
      if (!((ctx.vars?.__addedToHandCount || 0) > 0 || ctx.lastOk)) return false;
    }
    if (cond.prevSummonedAny) {
      const played = Array.isArray(ctx.vars?.played) ? ctx.vars.played : [];
      if (!played.length && !ctx.vars?.__summonedAny) return false;
    }
    if (cond.minOwnFieldCores != null || cond.maxOwnFieldCores != null) {
      const n = evalExpr("ownFieldCores()", ctx);
      if (cond.minOwnFieldCores != null && n < Number(cond.minOwnFieldCores)) return false;
      if (cond.maxOwnFieldCores != null && n > Number(cond.maxOwnFieldCores)) return false;
    }
    if (cond.minOppFieldCores != null || cond.maxOppFieldCores != null) {
      const n = evalExpr("oppFieldCores()", ctx);
      if (cond.minOppFieldCores != null && n < Number(cond.minOppFieldCores)) return false;
      if (cond.maxOppFieldCores != null && n > Number(cond.maxOppFieldCores)) return false;
    }
    if (cond.maxSelfCores != null) {
      const sc = ctx.sourceCard ? (typeof getDisplayedCardCoreCount === "function" ? getDisplayedCardCoreCount(ctx.sourceCard) : (Number(ctx.sourceCard.cores) || 0)) : 0;
      if (sc > Number(cond.maxSelfCores)) return false;
    }
    if (cond.minOwnGodCores != null && evalExpr("ownGodCores()", ctx) < Number(cond.minOwnGodCores)) return false;
    if (cond.minOwnReserveCores != null && evalExpr("ownReserveCores()", ctx) < Number(cond.minOwnReserveCores)) return false;
    if (cond.minOwnTrashCores != null && evalExpr("ownTrashCores()", ctx) < Number(cond.minOwnTrashCores)) return false;
    if (cond.prevPlayedMinCost != null) {
      const played = Array.isArray(ctx.vars?.played) ? ctx.vars.played : [];
      if (!played.some(p => getCardBaseCost(lookupCatalog(p)) >= Number(cond.prevPlayedMinCost))) return false;
    }
    if (cond.hasAdventSourceName) {
      const srcs = (ctx.sourceCard && typeof adventChildren === "function") ? adventChildren(ctx.sourceCard) : [];
      if (!srcs.some(sc => norm(lookupCatalog(sc)?.name).includes(cond.hasAdventSourceName))) return false;
    }
    if (cond.anyAttackStep && gameState.currentPhase !== "ATTACK") return false;
    if (cond.minLife != null && (Number(gameState[`${own}_life`]) || 0) < Number(cond.minLife)) return false;
    if (cond.maxHandCount != null || cond.minHandCount != null) {
      const hc = Object.values(gameState.cards).filter(c => c.owner === own && c.zone === `hand-${own}`).length;
      if (cond.maxHandCount != null && hc > Number(cond.maxHandCount)) return false;
      if (cond.minHandCount != null && hc < Number(cond.minHandCount)) return false;
    }
    if (cond.hasFamily) {
      const fNeed = String(cond.hasFamily).trim();
      const hasF = Object.values(gameState.cards).some(c => c.owner === own && (c.zone === `field-${own}` || c.zone === `zone-god-${own}`) && !c.isFaceDown && getCardFamilies(lookupCatalog(c)).includes(fNeed));
      if (!hasF) return false;
    }
    if (cond.ownAttackStep) {
      if ((gameState.currentPhase || "") !== "ATTACK" || (gameState.activeTurnPlayer || "p1") !== own) return false;
    }
    if (cond.summonedFromZone) {
      if (String(ctx.payload?.fromZone || "") !== String(cond.summonedFromZone)) return false;
    }
    if (cond.milledAnyMatch) {
      const milled = (Array.isArray(ctx.vars?.milled) && ctx.vars.milled.length)
        ? ctx.vars.milled
        : (Array.isArray(ctx.vars?.__allTrashedCards) ? ctx.vars.__allTrashedCards : []);
      if (!milled.some(mc => cardMatchesFilter(mc, cond.milledAnyMatch, { ...ctx, asColorless: true }))) return false;
    }
    if (cond.trashedAnyMatch) {
      const pool = [];
      const seenT = new Set();
      [ctx.vars?.__allTrashedCards, ctx.vars?.discarded, ctx.vars?.milled, ctx.vars?.destroyed].forEach(arr => {
        if (!Array.isArray(arr)) return;
        arr.forEach(mc => { if (mc && !seenT.has(mc.id)) { seenT.add(mc.id); pool.push(mc); } });
      });
      if (!pool.some(mc => cardMatchesFilter(mc, cond.trashedAnyMatch, { ...ctx, asColorless: true }))) return false;
    }
    if (cond.discardedAnyMatch) {
      const pool = [];
      const seenD = new Set();
      [ctx.vars?.__allDiscardedCards, ctx.vars?.discarded, ctx.vars?.__allTrashedCards].forEach(arr => {
        if (!Array.isArray(arr)) return;
        arr.forEach(mc => { if (mc && !seenD.has(mc.id)) { seenD.add(mc.id); pool.push(mc); } });
      });
      if (!pool.some(mc => cardMatchesFilter(mc, cond.discardedAnyMatch, { ...ctx, asColorless: true }))) return false;
    }
    if (cond.movedAnyMatch) {
      const pool = [];
      const seenM = new Set();
      [ctx.vars?.__allMovedCards, ctx.vars?.__lastMovedCards, ctx.vars?.moved, ctx.vars?.discarded, ctx.vars?.milled, ctx.vars?.played].forEach(arr => {
        if (!Array.isArray(arr)) return;
        arr.forEach(mc => { if (mc && !seenM.has(mc.id)) { seenM.add(mc.id); pool.push(mc); } });
      });
      if (!pool.some(mc => cardMatchesFilter(mc, cond.movedAnyMatch, { ...ctx, asColorless: true }))) return false;
    }
    if (cond.selfAttackingOnly) {
      const atkRefId = gameState.activeBattle?.attackerId || null;
      const selfHostId = ctx.sourceCard?.braveHostId || ctx.sourceCard?.id;
      if (!ctx.sourceCard || !atkRefId || (atkRefId !== ctx.sourceCard.id && atkRefId !== selfHostId)) return false;
    }
    if (cond.selfIsAttacker) {
      const atkRefId = gameState.activeBattle?.attackerId || ctx.payload?.attackerId || ctx.payload?.cardId;
      const selfHostId = ctx.sourceCard?.braveHostId || ctx.sourceCard?.id;
      if (!ctx.sourceCard || (atkRefId !== ctx.sourceCard.id && atkRefId !== selfHostId)) return false;
    }
    if (cond.destroyedMinBP != null) {
      if (Number(ctx.payload?.destroyedBP || 0) < Number(cond.destroyedMinBP)) return false;
    }
    if (cond.selfNameIncludes) {
      if (!ctx.sourceCard || !norm(lookupCatalog(ctx.sourceCard)?.name).includes(cond.selfNameIncludes)) return false;
    }
    if (cond.soulCoreInCount && gameState.soulCoreLocation?.[own] !== "count") return false;
    if (cond.selfInOpenhand && !(ctx.sourceCard && ctx.sourceCard.zone === `zone-openhand-${ctx.sourceCard.owner}`)) return false;
    if (cond.minOpenhandCount != null) {
      const ohCount = Object.values(gameState.cards).filter(c => c.zone === `zone-openhand-${own}`).length;
      if (ohCount < Number(cond.minOpenhandCount)) return false;
    }
    if (cond.maxEnemyTrashCount != null) {
      const etCount = Object.values(gameState.cards).filter(c => c.zone === `zone-trash-${opp}`).length;
      if (etCount > Number(cond.maxEnemyTrashCount)) return false;
    }
    if (cond.ownCountLessThanOpp) {
      const oppCnt = Number(gameState[`${opp}_count`]) || 0;
      if (cnt >= oppCnt) return false;
    }
    if (cond.minEnemyHandAndOpenhand != null) {
      const ehOh = Object.values(gameState.cards).filter(c => c.zone === `hand-${opp}` || c.zone === `zone-openhand-${opp}`).length;
      if (ehOh < Number(cond.minEnemyHandAndOpenhand)) return false;
    }
    if (cond.fromTrashUsed && !ctx.payload?.fromTrash) return false;
    if (cond.maxOwnLife != null && (Number(gameState[`${own}_life`]) || 0) > Number(cond.maxOwnLife)) return false;
    if (cond.maxOppCount != null) { const oppSide = own === "p1" ? "p2" : "p1"; if ((Number(gameState[`${oppSide}_count`]) || 0) > Number(cond.maxOppCount)) return false; }
    if (cond.maxHandCount != null) {
      const hc = Object.values(gameState.cards).filter(c => c.zone === `hand-${own}`).length;
      if (hc > Number(cond.maxHandCount)) return false;
    }
    if (cond.minSelfCores != null) {
      const sc = ctx.sourceCard ? (typeof getDisplayedCardCoreCount === "function" ? getDisplayedCardCoreCount(ctx.sourceCard) : (ctx.sourceCard.cores || 0)) : 0;
      if (sc < Number(cond.minSelfCores)) return false;
    }
    if (cond.hasGodFamily) {
      const reqFam = norm(cond.hasGodFamily);
      const okGodFam = Object.values(gameState.cards).some(c => c.owner === own && (c.zone === `zone-god-${own}` || c.zone === `field-${own}`) && !c.isFaceDown && !c.isSoulState && /創界神|契約nexus|契約ネクサス/i.test(lookupCatalog(c)?.type || "") && BSComputedState.getEffectiveCard(c).families.some(f => norm(f).includes(reqFam)));
      if (!okGodFam) return false;
    }
    if (cond.onlyGodNexusName) {
      const ownNexuses = Object.values(gameState.cards).filter(c => c.owner === own && (c.zone === `field-${own}` || c.zone === `zone-god-${own}`) && !c.isFaceDown && !c.isSoulState && /nexus|ネクサス|創界神/i.test(lookupCatalog(c)?.type || ""));
      if (!ownNexuses.length || !ownNexuses.every(c => norm(lookupCatalog(c)?.name).includes(cond.onlyGodNexusName))) return false;
    }
    if (cond.minBraveCount != null) {
      const bc = ctx.sourceCard && typeof braveChildren === "function" ? braveChildren(ctx.sourceCard).length : 0;
      if (bc < Number(cond.minBraveCount)) return false;
    }
    if (cond.hasMirageColor) {
      const reqCols = parseColorsFromText(Array.isArray(cond.hasMirageColor) ? cond.hasMirageColor.join("/") : String(cond.hasMirageColor));
      const mirOk = Object.values(gameState.cards).some(c => c.owner === own && c.zone === `zone-burst-${own}` && !c.isFaceDown && BSComputedState.getEffectiveCard(c).colors.some(col => reqCols.includes(col)));
      if (!mirOk) return false;
    }
    if (cond.hasOwnMirage) {
      const hasMir = Object.values(gameState.cards).some(c => c.owner === own && c.zone === `zone-burst-${own}` && !c.isFaceDown);
      if (!hasMir) return false;
    }
    if (cond.didAction) {
      const v = ctx.vars?.[cond.didAction];
      if (!v || (Array.isArray(v) && v.length === 0)) return false;
    }
    if (cond.minOwnFieldCount != null) {
      const fCnt = Object.values(gameState.cards).filter(c => c.owner === own && c.zone === `field-${own}` && !c.isFaceDown && !c.isSoulState && !c.adventHostId && !c.braveHostId).length;
      if (fCnt < Number(cond.minOwnFieldCount)) return false;
    }
    if (cond.vanishedTarget) {
      if (!(ctx.vanishedTarget || (ctx.lastVanishedCount || 0) > 0)) return false;
    }
    if (cond.hasAdventSourceColor) {
      const reqCols = parseColorsFromText(Array.isArray(cond.hasAdventSourceColor) ? cond.hasAdventSourceColor.join("/") : String(cond.hasAdventSourceColor));
      const advs = (ctx.sourceCard && typeof adventChildren === "function") ? adventChildren(ctx.sourceCard) : [];
      const okAdv = advs.some(ac => BSComputedState.getEffectiveCard(ac).colors.some(col => reqCols.includes(col)));
      if (!okAdv) return false;
    }
    return true;
  }
  window.__bsEvalCondition = evalCondition;

  function askOptionalNodeConfirm(card, titleText, yesLabel = "✓ 確認發動", noLabel = "略過") {
    if (window.__bsSelfTestAutoHook != null) return Promise.resolve(Boolean(window.__bsSelfTestAutoHook));
    return new Promise(resolve => {
      const hud = document.getElementById("bs5-standby-hud");
      const shell = document.getElementById("bs5-shell");
      const tray = document.getElementById("bs5-tray");
      const act = document.getElementById("bs5-actions");
      if (!hud || !shell || !act) return resolve(false);
      if (tray) { tray.innerHTML = ""; tray.classList.add("hidden"); }
      const cat = lookupCatalog(card);
      const optImg = card?.imgBase64 || cardImageCache[card?.id] || cat?.image || "";
      shell.innerHTML = `<div class="bs5-head"><span>✨ 效果確認</span><span>${cat?.name || card?.catalogNumber || ""}</span></div>`
        + `<div class="bs5-row" style="cursor:default">${optImg ? `<div class="bs5-mini-card-thumb" style="background-image:url('${optImg}')" title="點擊查看卡牌翻譯" onclick="event.stopPropagation();if(typeof openCardTranslation==='function')openCardTranslation(gameState.cards['${card?.id || ""}'])"></div>` : ""}<div class="bs5-row-main"><div class="bs5-desc">${titleText || "是否發動此效果？"}</div></div></div>`;
      act.innerHTML = "";
      const yes = document.createElement("button");
      yes.className = "bs5-btn emerald"; yes.textContent = yesLabel;
      const hideConfirm = isCardInHiddenZone(card);
      const confirmActor = (card?.owner || getLocalSeatOwner() || gameState.activeTurnPlayer || "p1").toLowerCase();
      yes.onclick = () => { hud.classList.add("hidden"); clearBs5HudSession(); clearBs5LiveHud(); renderBs5OpponentMirrorHud(); resolve(true); };
      const no = document.createElement("button");
      no.className = "bs5-btn"; no.textContent = noLabel;
      no.onclick = () => { hud.classList.add("hidden"); clearBs5HudSession(); clearBs5LiveHud(); renderBs5OpponentMirrorHud(); resolve(false); };
      act.append(yes, no);
      setBs5HudSession({ actorOwner: confirmActor, isPrivate: hideConfirm, kind: "confirm" });
      hud.classList.remove("hidden");
      publishBs5LiveHud({ actorOwner: confirmActor, isPrivate: hideConfirm, kind: "confirm", title: "✨ 效果確認", subtitle: hideConfirm ? "非公開區域" : (cat?.name || ""), rows: [{ tag: hideConfirm ? "手牌／覆蓋卡確認" : (cat?.name || ""), desc: hideConfirm ? "對手正在確認是否發動非公開區域效果…" : (titleText || "是否發動此效果？") }] });
      renderBs5OpponentMirrorHud();
    });
  }

  function promptRevealDeckFull(revealed, slots, opts) {
    return new Promise(resolve => {
      const hud = document.getElementById("bs5-standby-hud");
      const shell = document.getElementById("bs5-shell");
      const tray = document.getElementById("bs5-tray");
      const act = document.getElementById("bs5-actions");
      if (!hud || !shell || !tray || !act) return resolve([]);

      clearBs5BoardPick();
      if (window.__bsSelfTestAutoPick) {
        const autoRes = [];
        const usedIds = new Set();
        slots.forEach(sl => {
          let cnt = 0;
          for (const c of revealed) {
            if (cnt >= Number(sl.max || 1)) break;
            if (!usedIds.has(c.id) && sl.eligibleIds.has(c.id)) {
              usedIds.add(c.id);
              autoRes.push({ card: c, slot: sl });
              cnt++;
            }
          }
        });
        return resolve(autoRes);
      }
      const maxTotal = slots.reduce((s, sl) => s + Number(sl.max || 1), 0);
      const cardSlotMap = new Map();
      revealed.forEach(c => {
        const matchedIdx = slots.findIndex(sl => sl.eligibleIds.has(c.id));
        cardSlotMap.set(c.id, matchedIdx);
      });
      const totalEligible = [...cardSlotMap.values()].filter(v => v >= 0).length;
      const pickedSlotByCard = new Map();

      const finish = (arr) => {
        clearBs5BoardPick();
        tray.innerHTML = "";
        tray.classList.add("hidden");
        hud.classList.add("hidden");
        clearBs5HudSession();
        clearBs5LiveHud();
        renderBs5OpponentMirrorHud();
        resolve(arr);
      };

      const toggleCard = (cid) => {
        if (pickedSlotByCard.has(cid)) {
          pickedSlotByCard.delete(cid);
          render();
          return;
        }
        const matchingSlots = slots.map((sl, idx) => ({ sl, idx })).filter(({ sl }) => sl.eligibleIds.has(cid));
        if (!matchingSlots.length) return;
        let targetSlot = matchingSlots.find(({ sl, idx }) => {
          const used = [...pickedSlotByCard.values()].filter(v => v === idx).length;
          return used < Number(sl.max || 1);
        });
        if (!targetSlot && matchingSlots.length === 1 && Number(matchingSlots[0].sl.max || 1) === 1) {
          const idx = matchingSlots[0].idx;
          for (const [k, v] of [...pickedSlotByCard.entries()]) {
            if (v === idx) pickedSlotByCard.delete(k);
          }
          targetSlot = matchingSlots[0];
        }
        if (targetSlot) {
          pickedSlotByCard.set(cid, targetSlot.idx);
          render();
        }
      };

      const render = () => {
        const slotSummary = slots.length > 1
          ? slots.map((sl, i) => `${sl.label || `欄位${i + 1}`} ${[...pickedSlotByCard.values()].filter(v => v === i).length}/${sl.max || 1}`).join(" ｜ ")
          : `已選 ${pickedSlotByCard.size} / ${maxTotal}`;
        shell.innerHTML = `<div class="bs5-head"><span>🔍 ${opts.title || "公開卡組上方卡牌"}（共公開 ${revealed.length} 張）</span><span>${slotSummary}</span></div>`
          + (totalEligible === 0 ? `<div class="bs5-row" style="cursor:default"><div class="bs5-desc" style="color:#d1d5db">公開結果中沒有符合條件的對象卡牌，請確認後繼續。</div></div>` : "");

        tray.innerHTML = "";
        tray.classList.remove("hidden");
        revealed.forEach(c => {
          const cat = lookupCatalog(c);
          const matchingSlots = slots.map((sl, idx) => ({ sl, idx })).filter(({ sl }) => sl.eligibleIds.has(c.id));
          const isElig = matchingSlots.length > 0;
          const isPicked = pickedSlotByCard.has(c.id);
          const tile = document.createElement("div");
          tile.className = "oa-tray-card" + (isElig ? (isPicked ? " oa-board-picked" : "") : " is-ineligible");
          const img = c.imgBase64 || cardImageCache[c.id] || cat?.image || "";
          if (img) tile.style.backgroundImage = `url("${img}")`;
          tile.title = `${cat?.name || c.catalogNumber || c.id}${isElig ? "" : "（非對象）"}`;
          const chip = document.createElement("div");
          chip.className = "bs5-card-chip";
          chip.textContent = isElig
            ? (isPicked ? `✓ ${slots[pickedSlotByCard.get(c.id)]?.shortTag || "已選"}` : (matchingSlots[0].sl.shortTag || "可選"))
            : "非對象";
          tile.appendChild(chip);
          if (isPicked) {
            const b = document.createElement("div");
            b.className = "oa-pick-check-badge"; b.textContent = "✓";
            tile.appendChild(b);
          }
          if (img) {
            tile.addEventListener("mouseenter", () => {
              if (typeof controlMode !== "undefined" && controlMode === "PC" && typeof showCardPreviewNextToElement === "function") {
                showCardPreviewNextToElement(tile, img, c.id, false);
              }
            });
            tile.addEventListener("mouseleave", () => {
              if (typeof controlMode !== "undefined" && controlMode === "PC" && typeof hideCardPreview === "function") hideCardPreview();
            });
          }
          if (typeof window.attachBsInspectButton === "function") window.attachBsInspectButton(tile, c);
          if (isElig) tile.onclick = () => toggleCard(c.id);
          tray.appendChild(tile);
        });

        act.innerHTML = "";
        const okBtn = document.createElement("button");
        okBtn.className = "bs5-btn danger";
        okBtn.textContent = totalEligible === 0
          ? "✓ 確認（無符合對象）"
          : `✓ 確認執行 (${pickedSlotByCard.size})`;
        okBtn.onclick = () => {
          const res = [...pickedSlotByCard.entries()].map(([cid, sIdx]) => ({
            card: gameState.cards[cid],
            slot: slots[sIdx]
          })).filter(x => x.card);
          finish(res);
        };
        act.appendChild(okBtn);
        if (totalEligible > 0 && opts.optional !== false) {
          const skipBtn = document.createElement("button");
          skipBtn.className = "bs5-btn";
          skipBtn.textContent = "全部不選／繼續";
          skipBtn.onclick = () => finish([]);
          act.appendChild(skipBtn);
        }
        hud.classList.remove("hidden");
        publishBs5LiveHud({
          kind: "reveal",
          title: `${opts.title || "公開卡組上方卡牌"}（共公開 ${revealed.length} 張）`,
          subtitle: slotSummary,
          rows: totalEligible === 0 ? [{ tag: "", desc: "公開結果中沒有符合條件的對象卡牌" }] : [],
          cards: revealed.map(c => {
            const matchingSlots = slots.map((sl, idx) => ({ sl, idx })).filter(({ sl }) => sl.eligibleIds.has(c.id));
            const isElig = matchingSlots.length > 0;
            const isPicked = pickedSlotByCard.has(c.id);
            return {
              id: c.id,
              catalogNumber: c.catalogNumber || "",
              ineligible: !isElig,
              picked: isPicked,
              chip: isElig ? (isPicked ? `✓ ${slots[pickedSlotByCard.get(c.id)]?.shortTag || "已選"}` : (matchingSlots[0].sl.shortTag || "可選")) : "非對象"
            };
          })
        });
      };

      render();
    });
  }

  function promptReturnDeckOrder(cards, restTo) {
    return new Promise(resolve => {
      const allowChoice = restTo === "top_or_bottom";
      if (!Array.isArray(cards) || !cards.length) return resolve(allowChoice ? { dest: "bottom", order: [] } : []);
      if (window.__bsSelfTestAutoPick) return resolve(allowChoice ? { dest: "bottom", order: [...cards] } : [...cards]);
      if (!allowChoice && cards.length <= 1) return resolve([...cards]);
      const hud = document.getElementById("bs5-standby-hud");
      const shell = document.getElementById("bs5-shell");
      const tray = document.getElementById("bs5-tray");
      const act = document.getElementById("bs5-actions");
      if (!hud || !shell || !tray || !act) return resolve(allowChoice ? { dest: "bottom", order: [...cards] } : cards);

      const order = [...cards];
      let chosenDest = restTo === "top" ? "top" : "bottom";
      let dragIdx = null;

      const render = () => {
        const isTop = chosenDest === "top";
        shell.innerHTML = `<div class="bs5-head"><span>🔀 ${allowChoice ? "選擇返回卡組上方／下方並調整順序" : `調整返回卡組順序（${isTop ? "牌組最上方" : "牌組最下方"}）`}</span><span>由左至右 1 → ${order.length}</span></div>`
          + `<div class="bs5-row" style="cursor:default"><div class="bs5-desc" style="color:#fde68a">${order.length > 1 ? `請拖曳卡牌（或點 ◀ / ▶）調整返回順序：${isTop ? "左邊 #1 在最頂端" : "左邊 #1 先放回最下方"}` : "請選擇要返回牌組最上方或最下方。"}</div></div>`;

        tray.innerHTML = "";
        tray.classList.remove("hidden");
        order.forEach((c, idx) => {
          const cat = lookupCatalog(c);
          const wrap = document.createElement("div");
          wrap.className = "bs5-order-wrap";
          wrap.draggable = true;

          const num = document.createElement("div");
          num.className = "bs5-order-num";
          num.textContent = String(idx + 1);

          const tile = document.createElement("div");
          tile.className = "oa-tray-card";
          tile.style.margin = "0";
          const img = c.imgBase64 || cardImageCache[c.id] || cat?.image || "";
          if (img) tile.style.backgroundImage = `url("${img}")`;
          tile.title = `#${idx + 1} ${cat?.name || c.catalogNumber || c.id}`;
          if (typeof window.attachBsInspectButton === "function") window.attachBsInspectButton(tile, c);

          const arrows = document.createElement("div");
          arrows.className = "bs5-order-arrows";
          const bL = document.createElement("button");
          bL.type = "button"; bL.textContent = "◀"; bL.disabled = idx === 0;
          bL.onclick = (e) => { e.stopPropagation(); if (idx > 0) { [order[idx - 1], order[idx]] = [order[idx], order[idx - 1]]; render(); } };
          const bR = document.createElement("button");
          bR.type = "button"; bR.textContent = "▶"; bR.disabled = idx === order.length - 1;
          bR.onclick = (e) => { e.stopPropagation(); if (idx < order.length - 1) { [order[idx + 1], order[idx]] = [order[idx], order[idx + 1]]; render(); } };
          arrows.append(bL, bR);

          wrap.addEventListener("dragstart", () => { dragIdx = idx; wrap.style.opacity = "0.45"; });
          wrap.addEventListener("dragend", () => { dragIdx = null; wrap.style.opacity = "1"; });
          wrap.addEventListener("dragover", e => { e.preventDefault(); wrap.classList.add("is-drag-over"); });
          wrap.addEventListener("dragleave", () => wrap.classList.remove("is-drag-over"));
          wrap.addEventListener("drop", e => {
            e.preventDefault();
            wrap.classList.remove("is-drag-over");
            if (dragIdx === null || dragIdx === idx) return;
            const [moved] = order.splice(dragIdx, 1);
            order.splice(idx, 0, moved);
            render();
          });

          wrap.append(num, tile, arrows);
          tray.appendChild(wrap);
        });

        act.innerHTML = "";
        const finishOrd = (dest) => {
          tray.innerHTML = "";
          tray.classList.add("hidden");
          hud.classList.add("hidden");
          clearBs5HudSession();
          clearBs5LiveHud();
          renderBs5OpponentMirrorHud();
          resolve(allowChoice ? { dest, order } : order);
        };
        if (allowChoice) {
          const topBtn = document.createElement("button");
          topBtn.className = "bs5-btn gold";
          topBtn.textContent = `⬆️ 依序返回牌組頂 (${order.length} 張)`;
          topBtn.onclick = () => finishOrd("top");
          const btmBtn = document.createElement("button");
          btmBtn.className = "bs5-btn";
          btmBtn.textContent = `⬇️ 依序返回牌組底 (${order.length} 張)`;
          btmBtn.onclick = () => finishOrd("bottom");
          act.append(topBtn, btmBtn);
        } else {
          const okBtn = document.createElement("button");
          okBtn.className = "bs5-btn gold";
          okBtn.textContent = `✓ 依序返回${isTop ? "牌組頂" : "牌組底"} (${order.length} 張)`;
          okBtn.onclick = () => finishOrd(chosenDest);
          act.appendChild(okBtn);
        }
        hud.classList.remove("hidden");
        publishBs5LiveHud({
          kind: "reorder",
          title: `調整返回卡組順序（${isTop ? "牌組最上方" : "牌組最下方"}）`,
          subtitle: `共 ${order.length} 張`,
          cards: order.map((c, idx) => ({ id: c.id, catalogNumber: c.catalogNumber || "", chip: `#${idx + 1}` }))
        });
      };

      render();
    });
  }

  function getSubNodeTurnKey(node, ctx) {
    if (!node || (!node.oncePerTurn && !node.onceKey)) return null;
    const owner = ctx.owner || ctx.sourceCard?.owner || "p1";
    const nm = lookupCatalog(ctx.sourceCard)?.name || ctx.sourceCard?.catalogNumber || ctx.sourceCard?.id || "card";
    const tag = node.onceKey || node.text || "sub";
    if (node.oncePerTurn === "name") return `${owner}|name|${nm}|${tag}`;
    return `${owner}|card|${ctx.sourceCard?.id || nm}|${tag}`;
  }

  function nodeMatchesEffectTag(node, tag) {
    if (!node || !node.op) return false;
    const t = String(tag || "any");
    if (t === "any") return ["MOVE_CARDS", "MOVE_CORES", "SET_CARD_STATE", "ADD_MODIFIER", "MODIFY_COUNTER"].includes(node.op);
    if (t === "exclude") return node.op === "MOVE_CARDS" && node.to?.zone === "exclude";
    if (t === "destroy" || t === "bp_destroy") return node.op === "MOVE_CARDS" && node.to?.zone === "trash" && node.to?.reason === "destroy";
    if (t === "bounce") return node.op === "MOVE_CARDS" && ["hand", "openhand", "deck_bottom", "deck_top"].includes(node.to?.zone);
    if (t === "exhaust") return node.op === "SET_CARD_STATE" && (node.state === "exhaust" || node.state === "heavy_exhaust");
    if (t === "heavy_exhaust") return node.op === "SET_CARD_STATE" && node.state === "heavy_exhaust";
    if (t === "core_move") return node.op === "MOVE_CORES";
    if (t === "life_damage") return (node.op === "MOVE_CORES" && node.from?.zone === "life") || (node.op === "MODIFY_COUNTER" && node.stat === "life");
    return false;
  }

  function evalNodeUnpreventableRule(node, ctx) {
    if (!node) return null;
    if (node.unpreventable === true) {
      return { active: true, effectTag: "any", mode: "all", exceptSources: [] };
    }
    const r = node.unpreventableRule;
    if (r && typeof r === "object") {
      if (!r.cond || !Object.keys(r.cond).length || evalCondition(r.cond, ctx)) {
        return {
          active: true,
          effectTag: r.effectTag || "any",
          mode: r.mode === "except" ? "except" : "all",
          exceptSources: Array.isArray(r.exceptSources) ? r.exceptSources : []
        };
      }
    }
    if (Array.isArray(ctx?.__trailingMods) && ctx.__trailingMods.length && node.op) {
      for (const tm of ctx.__trailingMods) {
        if (!tm || (tm.modKind && tm.modKind !== "unpreventable")) continue;
        if (!nodeMatchesEffectTag(node, tm.effectTag || "any")) continue;
        if (tm.cond && Object.keys(tm.cond).length && !evalCondition(tm.cond, ctx)) continue;
        return {
          active: true,
          effectTag: tm.effectTag || "any",
          mode: tm.mode === "except" ? "except" : "all",
          exceptSources: Array.isArray(tm.exceptSources) ? tm.exceptSources : []
        };
      }
    }
    return null;
  }
  window.__bsEvalNodeUnpreventable = evalNodeUnpreventableRule;

  function evalNodeTrailingColorless(node, ctx) {
    if (!node || !node.op || !Array.isArray(ctx?.__trailingMods) || !ctx.__trailingMods.length) return false;
    for (const tm of ctx.__trailingMods) {
      if (!tm || tm.modKind !== "colorless") continue;
      if (!nodeMatchesEffectTag(node, tm.effectTag || "any")) continue;
      if (tm.cond && Object.keys(tm.cond).length && !evalCondition(tm.cond, ctx)) continue;
      return true;
    }
    return false;
  }

  async function executeAstNode(node, ctx) {
    if (!node) return { ok: false };
    if (ctx && !ctx.vars) ctx.vars = {};
    const prevUnprev = ctx.__activeUnpreventable || null;
    const prevAsColorless = ctx.asColorless;
    const nodeUnprev = evalNodeUnpreventableRule(node, ctx);
    if (nodeUnprev) ctx.__activeUnpreventable = nodeUnprev;
    if (evalNodeTrailingColorless(node, ctx)) ctx.asColorless = true;
    let addedTrailNoBurstMod = null;
    let addedTrailNoLeaveMod = null;
    const prevSuppressOnSummon = window.__bs5SuppressOnSummon;
    const prevSuppressLifeBurst = window.__bs5SuppressLifeBurst;
    if (Array.isArray(ctx?.__trailingMods) && ctx.__trailingMods.length && node.op) {
      for (const tm of ctx.__trailingMods) {
        if (!tm || !nodeMatchesEffectTag(node, tm.effectTag || "any")) continue;
        if (tm.cond && Object.keys(tm.cond).length && !evalCondition(tm.cond, ctx)) continue;
        if (tm.modKind === "noBurst") {
          window.__bs5SuppressLifeBurst = true;
          addedTrailNoBurstMod = { owner: oppOf(ctx.owner), sourceOwner: ctx.owner, sourceName: "尾句封爆裂", scope: "battle", modifier: { noBurst: true }, __trailingTemp: true };
          getBs5Modifiers().push(addedTrailNoBurstMod);
        } else if (tm.modKind === "noLeaveField") {
          addedTrailNoLeaveMod = { owner: ctx.owner, sourceOwner: ctx.owner, sourceCardId: ctx.sourceCard?.id || null, scope: "battle", modifier: { noLeaveFieldReplace: { sourceScope: "own", cause: "effect_destroy", victimTypes: ["Spirit", "Brave", "Ultimate", "Nexus"], allowSoulState: true } }, __trailingTemp: true };
          getBs5Modifiers().push(addedTrailNoLeaveMod);
        } else if (tm.modKind === "suppressVictimEffects") {
          window.__bs5SuppressOnSummon = true;
        }
      }
    }
    try {
      return await _executeAstNodeInner(node, ctx);
    } finally {
      ctx.__activeUnpreventable = prevUnprev;
      ctx.asColorless = prevAsColorless;
      window.__bs5SuppressOnSummon = prevSuppressOnSummon;
      window.__bs5SuppressLifeBurst = prevSuppressLifeBurst;
      if (addedTrailNoBurstMod || addedTrailNoLeaveMod) {
        const arr = getBs5Modifiers();
        for (let ti = arr.length - 1; ti >= 0; ti--) {
          if (arr[ti] === addedTrailNoBurstMod || arr[ti] === addedTrailNoLeaveMod) arr.splice(ti, 1);
        }
      }
    }
  }

  async function _executeAstNodeInner(node, ctx) {
    if (!node) return { ok: false };
    const subKey = getSubNodeTurnKey(node, ctx);
    if (subKey) {
      const maxU = Number(node.maxUsesPerTurn || 1);
      gameState.usedEffectsTurn = gameState.usedEffectsTurn || {};
      if ((Number(gameState.usedEffectsTurn[subKey]) || 0) >= maxU) {
        return { ok: false, skippedOnce: true };
      }
    }
    const gameOnceKey = node.oncePerGame
      ? `${ctx.owner}|${lookupCatalog(ctx.sourceCard)?.name || ctx.sourceCard?.id}|${node.onceKey || node.text || node.op || node.type}`
      : null;
    if (gameOnceKey) {
      gameState.usedEffectsGame = gameState.usedEffectsGame || {};
      if (gameState.usedEffectsGame[gameOnceKey]) {
        return { ok: false, skippedOnce: true };
      }
    }
    const isAlreadyPaidGodSkillCost = (n) => Boolean(
      ctx?.payload?.godSkillPaid &&
      n && n.op === "MOVE_CORES" &&
      n.from?.card === "$self" &&
      n.to?.zone === "space"
    );
    if (isAlreadyPaidGodSkillCost(node)) {
      return { ok: true, amount: Number(node.amount || 0), alreadyPaid: true };
    }
    if (node.type === "TRAILING_MOD") {
      return { ok: true, trailingMod: true };
    }
    if (node.whenCond && typeof node.whenCond === "object" && Object.keys(node.whenCond).length) {
      if (!evalCondition(node.whenCond, ctx)) {
        return { ok: false, skippedWhenCond: true };
      }
    }
    if (node.type === "SEQ") {
      if (node.optional) {
        const okOpt = await askOptionalNodeConfirm(ctx.sourceCard, node.text || "是否發動此連續效果？", "✓ 確認發動", "略過");
        if (!okOpt) return { ok: false, skippedOptional: true };
      }
      const seqTrailing = (node.nodes || []).filter(ch => ch && ch.type === "TRAILING_MOD");
      const prevTrailing = ctx.__trailingMods || null;
      if (seqTrailing.length) {
        ctx.__trailingMods = [...(prevTrailing || []), ...seqTrailing];
      }
      let last = { ok: true };
      let anyOk = false;
      try {
        for (const child of (node.nodes || [])) {
          if (child && child.type === "TRAILING_MOD") {
            continue;
          }
          if (isAlreadyPaidGodSkillCost(child)) {
            last = { ok: true, alreadyPaid: true };
            anyOk = true;
            ctx.lastOk = true;
            continue;
          }
          const prevOkBeforeChild = ctx.lastOk;
          last = await executeAstNode(child, ctx);
          if (last?.ok) anyOk = true;
          if (child && child.type === "DERIVED_BARRIER" && !child.before && !child.after) {
            ctx.lastOk = prevOkBeforeChild;
          } else {
            ctx.lastOk = Boolean(last.ok);
          }
          if (child && child.afterThisEffect) {
            await BSGameBus.drainDerivedEffects();
          }
        }
        return (anyOk && last?.skipped) ? { ...last, ok: true } : last;
      } finally {
        ctx.__trailingMods = prevTrailing;
      }
    }
    if (node.type === "DERIVED_BARRIER") {
      let beforeRes = { ok: true };
      if (node.before) {
        beforeRes = await executeAstNode(node.before, ctx);
        ctx.lastOk = Boolean(beforeRes.ok);
      }
      const barrierRes = await BSGameBus.drainDerivedEffects({ commitStandby: node.commitStandby !== false });
      if (node.after) {
        return executeAstNode(node.after, ctx);
      }
      return { ok: beforeRes.ok, barrier: true, drainedCount: barrierRes.drainedCount, committedCount: barrierRes.committedCount };
    }
    if (node.type === "IF") {
      if (evalCondition(node.cond || node.condition, ctx)) return executeAstNode(node.then, ctx);
      if (node.else) return executeAstNode(node.else, ctx);
      return { ok: false, skipped: true };
    }
    if (node.type === "PAY_THEN") {
      if (isAlreadyPaidGodSkillCost(node.cost)) {
        ctx.lastOk = true;
        const r = await executeAstNode(node.then, ctx);
        if (gameOnceKey && r?.ok) { gameState.usedEffectsGame[gameOnceKey] = 1; updateRoomState(); }
        return r;
      }
      const prevPrefTrig = ctx.preferTrigger;
      if (node.then?.op === "INVOKE_CARD_EFFECT" && node.then.trigger) ctx.preferTrigger = node.then.trigger;
      let costRes;
      try { costRes = await executeAstNode(node.cost, ctx); }
      finally { ctx.preferTrigger = prevPrefTrig; }
      ctx.lastOk = Boolean(costRes.ok);
      if (!costRes.ok) return { ok: false };
      if (gameOnceKey) { gameState.usedEffectsGame[gameOnceKey] = 1; updateRoomState(); }
      return executeAstNode(node.then, ctx);
    }
    if (node.type === "CHOOSE") {
      const opts = (Array.isArray(node.options) ? node.options : []).filter(o => o && !(o.type === "SEQ" && (!Array.isArray(o.nodes) || !o.nodes.length)));
      if (!opts.length) return { ok: false };
      if (window.__bsSelfTestAutoChoose != null) {
        const pickIdx = Math.max(0, Math.min(opts.length - 1, Number(window.__bsSelfTestAutoChoose) || 0));
        return executeAstNode(opts[pickIdx], ctx);
      }
      const hud = document.getElementById("bs5-standby-hud");
      const shell = document.getElementById("bs5-shell");
      const tray = document.getElementById("bs5-tray");
      const act = document.getElementById("bs5-actions");
      if (tray) { tray.innerHTML = ""; tray.classList.add("hidden"); }
      const optLabel = (opt) => opt?.text || (window.BSPhraseBridge?.summarizeNaturalZh ? window.BSPhraseBridge.summarizeNaturalZh(window.BSPhraseBridge.astToPhraseBlocks(opt)) : "") || opt?.then?.text || opt?.cost?.text || opt?.op || "執行效果";
      const idx = await new Promise(resolve => {
        const hideChoose = isCardInHiddenZone(ctx.sourceCard);
        const chooseActor = (ctx.owner || ctx.sourceCard?.owner || getLocalSeatOwner() || "p1").toLowerCase();
        const finish = (v) => { hud.classList.add("hidden"); clearBs5HudSession(); clearBs5LiveHud(); renderBs5OpponentMirrorHud(); resolve(v); };
        shell.innerHTML = `<div class="bs5-head"><span>⚖️ ${node.text || "選擇要執行的分支效果"}</span></div>`;
        const optAvailCount = (opt) => {
          const mcNode = opt?.op === "MOVE_CARDS" ? opt : (opt?.type === "SEQ" && opt.nodes?.[0]?.op === "MOVE_CARDS" ? opt.nodes[0] : (opt?.type === "PAY_THEN" && opt.cost?.op === "MOVE_CARDS" ? opt.cost : null));
          if (!mcNode || !mcNode.query || mcNode.mode === "reveal_deck") return null;
          let list = evalQuery(mcNode.query, ctx);
          if (mcNode.to?.zone === "field" && mcNode.to?.reason === "summon" && !mcNode.query?.types?.length && mcNode.query?.card !== "$self") {
            list = list.filter(c => { const tk = BSComputedState.getEffectiveCard(c).type; return tk === "spirit" || tk === "ultimate" || tk === "brave"; });
          }
          return list.length;
        };
        opts.forEach((opt, i) => {
          const cntAvail = optAvailCount(opt);
          const cntBadge = cntAvail === null ? "" : (cntAvail > 0 ? ` <span style="color:#6ee7b7;font-weight:800">（可選 ${cntAvail} 張）</span>` : ` <span style="color:#f87171;font-weight:700">（目前無符合）</span>`);
          const row = document.createElement("div");
          row.className = "bs5-row";
          if (cntAvail === 0) row.style.opacity = "0.58";
          row.innerHTML = `<div class="bs5-tag">選項 ${i + 1}</div><div class="bs5-desc">${optLabel(opt)}${cntBadge}</div>`;
          row.onclick = () => finish(i);
          shell.appendChild(row);
        });
        act.innerHTML = "";
        const cBtn = document.createElement("button");
        cBtn.className = "bs5-btn"; cBtn.textContent = "取消";
        cBtn.onclick = () => finish(-1);
        act.appendChild(cBtn);
        setBs5HudSession({ actorOwner: chooseActor, isPrivate: hideChoose, kind: "choose" });
        hud.classList.remove("hidden");
        publishBs5LiveHud({
          actorOwner: chooseActor,
          isPrivate: hideChoose,
          kind: "choose",
          title: node.text || "選擇分支效果",
          subtitle: `${opts.length} 個選項`,
          rows: opts.map((o, i) => ({ tag: `選項 ${i + 1}`, desc: optLabel(o) }))
        });
        renderBs5OpponentMirrorHud();
      });
      return idx >= 0 ? executeAstNode(opts[idx], ctx) : { ok: false };
    }
    if (node.type === "REPEAT") {
      const hasExpr = node.timesExpr != null && String(node.timesExpr).trim() !== "";
      const rawTimes = hasExpr ? evalExpr(node.timesExpr, ctx) : Number(node.times ?? 0);
      const times = Math.max(0, Math.min(20, Math.floor(Number(rawTimes) || 0)));
      if (times <= 0 || !node.body) return { ok: false, iterations: 0 };
      let last = { ok: false };
      let anyOk = false;
      for (let i = 0; i < times; i++) {
        last = await executeAstNode(node.body, ctx);
        if (last?.ok) anyOk = true;
      }
      return { ...last, ok: anyOk, iterations: times };
    }
    if (node.type === "PARAM_OVERRIDE") {
      const pKey = String(node.paramKey || "A");
      const defVal = node.defaultExpr ? evalExpr(node.defaultExpr, ctx) : Number(node.defaultVal ?? 1);
      const ovVal = node.overrideExpr ? evalExpr(node.overrideExpr, ctx) : Number(node.overrideVal ?? defVal);
      ctx.vars = ctx.vars || {};
      const prevParams = ctx.vars.$params ? { ...ctx.vars.$params } : null;
      ctx.vars.$params = { ...(prevParams || {}), [pKey]: defVal };
      let overridden = false;
      try {
        if (node.cost) {
          let wantPay = true;
          if (typeof window.__bsSelfTestAutoParamOverride === "boolean") {
            wantPay = window.__bsSelfTestAutoParamOverride;
          } else if (node.optional !== false && !window.__bsSelfTestAutoPick) {
            const promptMsg = node.text || `是否支付代價，將參數 #${pKey} 由「${defVal}」變更為「${ovVal}」？`;
            wantPay = await askOptionalNodeConfirm(ctx.sourceCard, promptMsg, `✨ 改寫為 ${ovVal}`, `維持 ${defVal}`);
          }
          if (wantPay) {
            const cRes = await executeAstNode(node.cost, ctx);
            if (cRes && cRes.ok) {
              ctx.vars.$params[pKey] = ovVal;
              overridden = true;
            }
          }
        } else if (node.cond) {
          if (evalCondition(node.cond, ctx)) {
            ctx.vars.$params[pKey] = ovVal;
            overridden = true;
          }
        }
        ctx.vars.__lastParamOverride = { key: pKey, value: ctx.vars.$params[pKey], overridden };
        if (!node.body) return { ok: true, overridden, paramKey: pKey, value: ctx.vars.$params[pKey] };
        const bodyRes = await executeAstNode(node.body, ctx);
        return { ...(bodyRes || { ok: false }), overridden, paramKey: pKey, value: ctx.vars.$params[pKey] };
      } finally {
        if (prevParams) ctx.vars.$params = prevParams;
        else delete ctx.vars.$params;
      }
    }

    // 10 Orthogonal Primitives
    switch (node.op) {
      case "MOVE_CARDS": {
        const own = ctx.owner;
        const ownCnt = Number(gameState[`${own}_count`]) || 0;

        // Helper: universal self-trigger detector for cards revealed from deck (e.g. PB46-006 デンオウベルト) or milled to trash
        const matchSourceClause = (clause, srcCard) => {
          if (!clause) return true;
          if (!srcCard) return false;
          const sEff = BSComputedState.getEffectiveCard(srcCard);
          const sName = norm(sEff.cat?.name || "");
          const names = [...clause.matchAll(/「([^」]+)」/g)].map(m => m[1]).filter(Boolean);
          if (names.length) {
            if (/系統/.test(clause)) {
              if (names.some(f => sEff.families.includes(f))) return true;
            }
            if (names.some(nm => sName.includes(nm) || sEff.families.includes(nm))) return true;
            return false;
          }
          const cols = parseColorsFromText(clause);
          if (cols.length && !cols.some(c => sEff.colors.includes(c))) return false;
          return true;
        };
        const getOnRevealSelfAction = (revCard, srcCard) => {
          const cat = lookupCatalog(revCard);
          if (!cat) return null;
          const astRevEf = BSRuleCompiler.getEffectsForCard(revCard).find(e => {
            if (e.kind !== "TRIGGERED" || !Array.isArray(e.events) || !e.events.includes("ON_REVEALED_FROM_DECK")) return false;
            const rb = String(e.revealedBy || "self");
            if (rb === "self" && srcCard && srcCard.owner !== revCard.owner) return false;
            if (rb === "opponent" && srcCard && srcCard.owner === revCard.owner) return false;
            const sEff = srcCard ? BSComputedState.getEffectiveCard(srcCard) : null;
            if (e.revealedByColor) {
              if (!sEff) return false;
              const reqCol = COLOR_MAP[e.revealedByColor] || e.revealedByColor;
              if (!sEff.colors.includes(reqCol)) return false;
            }
            if (e.revealedByType) {
              const reqTypes = (Array.isArray(e.revealedByType) ? e.revealedByType : [e.revealedByType]).map(t => String(t || "").toLowerCase()).filter(Boolean);
              if (reqTypes.length && (!sEff || !reqTypes.includes(String(sEff.type || "").toLowerCase()))) return false;
            }
            if (e.revealedByFamily) {
              if (!sEff) return false;
              const reqFams = Array.isArray(e.revealedByFamily) ? e.revealedByFamily : [e.revealedByFamily];
              if (reqFams.length && !reqFams.some(f => sEff.families.includes(f))) return false;
            }
            if (e.revealedByName) {
              if (!sEff) return false;
              const reqNm = norm(e.revealedByName);
              const allSrcNames = [norm(sEff?.cat?.name || ""), ...((sEff?.aliasNames || []).map(norm))].filter(Boolean);
              if (!allSrcNames.some(nm => nm.includes(reqNm))) return false;
            }
            return true;
          });
          if (astRevEf) {
            const destZ = astRevEf.revealDest || astRevEf.script?.to?.zone || "hand";
            const destMode = destZ === "openhand" ? "openhand" : (destZ === "field" ? "field" : (destZ === "deploy" ? "deploy" : "hand"));
            const shortTag = destMode === "openhand" ? "✨公開手元" : (destMode === "field" ? "✨公開召喚" : (destMode === "deploy" ? "✨公開配置" : "✨公開入手"));
            return { mode: destMode, shortTag, freePlay: destMode === "field" || destMode === "deploy", label: `${cat.name || revCard.catalogNumber} ${shortTag}` };
          }
          if (!cat.effect) return null;
          const txt = norm(cat.effect);
          const m = txt.match(/(?:因自己|透過自己|以自己)?([^。\n]{0,70}?)從卡組[，,]?(?:被)?公開(?:(?:或者|或|／|\/)放置在廢棄區)?(?:了)?的這張(?:卡牌|卡|Spirit|Nexus|Magic|Brave)[^。\n]{0,25}?(加入手牌|返回手牌|放置到手元區?|召喚|配置)/);
          if (!m) return null;
          if (!matchSourceClause(m[1], srcCard)) return null;
          const actTxt = m[2];
          const destMode = /手元/.test(actTxt) ? "openhand" : (/召喚/.test(actTxt) ? "field" : (/配置/.test(actTxt) ? "deploy" : "hand"));
          const shortTag = destMode === "openhand" ? "✨公開手元" : (destMode === "field" ? "✨公開召喚" : (destMode === "deploy" ? "✨公開配置" : "✨公開入手"));
          return { mode: destMode, shortTag, freePlay: destMode === "field" || destMode === "deploy", label: `${cat.name || revCard.catalogNumber} ${shortTag}` };
        };

        // A. Reveal Deck Mode (ALWAYS shows ALL revealed cards + Drag-to-Reorder Return 1->2->3)
        if (node.mode === "reveal_deck") {
          let revCount = Number(node.revealCount || 1);
          if (node.countUpgrade && ownCnt >= Number(node.countUpgrade.minCount || 999) && node.countUpgrade.revealAdd) {
            revCount += Number(node.countUpgrade.revealAdd);
          }
          const deck = gameState[`${own}Deck`] || [];
          const revealed = deck.slice(0, revCount).map(id => gameState.cards[id]).filter(Boolean);
          if (!revealed.length) return { ok: false };

          const rawSlots = Array.isArray(node.pickSlots) ? [...node.pickSlots] : [];
          if (node.countUpgrade && ownCnt >= Number(node.countUpgrade.minCount || 999) && node.countUpgrade.addPickSlot) {
            rawSlots.push(node.countUpgrade.addPickSlot);
          }

          const buildSlotFilterQuery = (sl) => ({
            types: sl.filterType ? (sl.filterType === "burst" ? undefined : [sl.filterType]) : undefined,
            hasBurst: sl.filterType === "burst",
            families: sl.filterFamily,
            nameIncludes: sl.filterName,
            excludeNameExact: sl.excludeSelfName,
            excludeNameContains: sl.excludeNameContains,
            pureColor: sl.filterColor && sl.filterColor.includes("純") ? parseColorsFromText(sl.filterColor)[0] : undefined,
            colors: sl.filterColor && !sl.filterColor.includes("純") ? parseColorsFromText(sl.filterColor) : undefined,
            minCost: sl.minCost,
            maxCost: sl.maxCost,
            requireTurn: sl.requireTurn,
            anyOf: Array.isArray(sl.anyOf) ? sl.anyOf.map(sub => buildSlotFilterQuery(sub)) : undefined
          });

          const slotConfigs = [];
          if (rawSlots.length) {
            const srcCatRev = ctx.sourceCard ? lookupCatalog(ctx.sourceCard) : null;
            const srcOcReq = Number(srcCatRev?.oc?.count || 0);
            for (const sl of rawSlots) {
              if (sl.requireOC && ownCnt < Number(sl.ocCount ?? srcOcReq)) continue;
              if (sl.minCount != null && ownCnt < Number(sl.minCount)) continue;
              const sq = buildSlotFilterQuery(sl);
              const mode = sl.pickMode || node.pickTo?.zone || "hand";
              const shortTag = mode === "deploy" ? "免費配置" : (mode === "summon" || mode === "field" ? "免費召喚" : (mode === "openhand" ? "放手元區" : (mode === "trash" ? "移廢棄區" : "加入手牌")));
              slotConfigs.push({
                label: sl.label || shortTag,
                shortTag,
                max: Number(sl.max || 1),
                mode,
                freePlay: Boolean(sl.freePlay ?? node.pickTo?.freePlay),
                eligibleIds: new Set(revealed.filter(c => cardMatchesFilter(c, sq, ctx)).map(c => c.id))
              });
            }
          } else {
            const maxPick = (node.countUpgrade && ownCnt >= Number(node.countUpgrade.minCount || 999) && node.countUpgrade.maxPick)
              ? Number(node.countUpgrade.maxPick) : Number(node.pickQuery?.count || 1);
            const mode = node.pickTo?.zone || "hand";
            const shortTag = mode === "field" ? (node.pickTo?.reason === "deploy" ? "免費配置" : "召喚/配置") : (mode === "openhand" ? "放手元區" : (mode === "trash" ? "移廢棄區" : "加入手牌"));
            slotConfigs.push({
              label: shortTag,
              shortTag,
              max: maxPick,
              mode,
              freePlay: Boolean(node.pickTo?.freePlay),
              eligibleIds: new Set(revealed.filter(c => cardMatchesFilter(c, node.pickQuery || {}, ctx)).map(c => c.id))
            });
          }

          // Dynamically append extraRevealPick slots from active CONTINUOUS effects on ctx.sourceCard (e.g. PB46-004【OC中】公開入手1張「デンライナー」)
          if (ctx.sourceCard) {
            for (const { card: cSrc, ef: cEf } of getActiveContinuousEffects()) {
              const erp = cEf?.modifier?.extraRevealPick;
              if (!erp) continue;
              const appliesToThisSource = (erp.anyAllyReveal || erp.sourceFamilies?.length) ? (cSrc.owner === own) : (cSrc.id === ctx.sourceCard.id);
              if (!appliesToThisSource) continue;
              if (erp.sourceFamilies?.length) {
                const srcFamsRev = BSComputedState.getEffectiveCard(ctx.sourceCard).families || [];
                if (!erp.sourceFamilies.some(f => srcFamsRev.includes(f))) continue;
              }
              const erpTKey = getTurnUsageKey(cSrc, cEf);
              if (erpTKey && (Number(gameState.usedEffectsTurn?.[erpTKey]) || 0) >= Number(cEf.maxUsesPerTurn || 1)) continue;
              const erpQ = {
                types: erp.types?.length ? erp.types : undefined,
                families: erp.families?.length ? erp.families : undefined,
                nameIncludes: erp.nameIncludes?.length ? erp.nameIncludes : undefined,
                colors: erp.colors?.length ? erp.colors : undefined,
                minCost: erp.minCost,
                maxCost: erp.maxCost,
                hasBurst: Boolean(erp.hasBurst)
              };
              const erpMode = erp.pickMode || "hand";
              const erpTag = erpMode === "openhand" ? "✨額外手元" : (erpMode === "field" ? "✨額外召喚" : (erpMode === "deploy" ? "✨額外配置" : "✨額外入手"));
              slotConfigs.push({
                label: erp.label || erpTag,
                shortTag: erpTag,
                max: Number(erp.max || 1),
                mode: erpMode,
                freePlay: Boolean(erp.freePlay),
                isExtraRevealPick: true,
                eligibleIds: new Set(revealed.filter(c => cardMatchesFilter(c, erpQ, ctx)).map(c => c.id))
              });
            }
          }

          // Dynamically append independent slots for any revealed card with its own "when revealed from deck" self-trigger (e.g. PB46-006)
          for (const rc of revealed) {
            const selfAct = getOnRevealSelfAction(rc, ctx.sourceCard);
            if (selfAct) {
              slotConfigs.push({
                label: selfAct.label,
                shortTag: selfAct.shortTag,
                max: 1,
                mode: selfAct.mode,
                freePlay: Boolean(selfAct.freePlay),
                isSelfRevealTrigger: true,
                eligibleIds: new Set([rc.id])
              });
            }
          }

          const pickedResults = await promptRevealDeckFull(revealed, slotConfigs, {
            title: node.text || "公開牌組：選擇卡牌",
            optional: node.optional !== false
          });

          const chosenIds = new Set(pickedResults.map(r => r.card.id));
          const restCards = revealed.filter(c => !chosenIds.has(c.id));

          let orderedRest = restCards;
          let restTo = node.restTo || "bottom";
          if (restTo === "top_or_bottom" && restCards.length >= 1) {
            const ordRes = await promptReturnDeckOrder(restCards, "top_or_bottom");
            restTo = ordRes?.dest || "bottom";
            orderedRest = Array.isArray(ordRes?.order) ? ordRes.order : restCards;
          } else if ((restTo === "top" || restTo === "bottom") && restCards.length >= 2) {
            orderedRest = await promptReturnDeckOrder(restCards, restTo);
          }

          try {
            const movedToOpenhandRev = [];
            for (const { card: c, slot } of pickedResults) {
              window.__bsBypassPlayPayment = Boolean(slot.freePlay);
              const mode = slot.mode;
              const destZ = (mode === "field" || mode === "summon" || mode === "deploy") ? `field-${own}`
                : (mode === "openhand" ? `zone-openhand-${own}` : (mode === "trash" ? `zone-trash-${own}` : `hand-${own}`));
              moveCardToZone(c.id, destZ);
              if (destZ === `zone-openhand-${own}`) movedToOpenhandRev.push(c);
            }
            window.__bsBypassPlayPayment = false;
            let revReturnedToDeck = 0;
            if (restTo === "top") {
              for (let i = orderedRest.length - 1; i >= 0; i--) {
                moveCardToZone(orderedRest[i].id, `deck-${own}-top`);
                revReturnedToDeck++;
              }
            } else if (restTo === "bottom") {
              for (let i = 0; i < orderedRest.length; i++) {
                moveCardToZone(orderedRest[i].id, `deck-${own}-bottom`);
                revReturnedToDeck++;
              }
            } else {
              for (const c of orderedRest) {
                const rz = restTo === "trash" ? `zone-trash-${own}` : `hand-${own}`;
                moveCardToZone(c.id, rz);
              }
              if (restTo === "trash" && orderedRest.length && typeof window.checkMilledSelfRecovery === "function") {
                await window.checkMilledSelfRecovery(orderedRest, own, ctx.sourceCard);
              }
            }
            if (movedToOpenhandRev.length && !isSyncing) {
              BSGameBus.emitAfter("AFTER_ALLY_TO_OPENHAND", { owner: own, cardId: movedToOpenhandRev[0].id });
            }
            if (revReturnedToDeck > 0 && !isSyncing) {
              BSGameBus.emitAfter("AFTER_CARD_RETURNED_TO_DECK", { owner: own, cardId: ctx.sourceCard?.id, returnedCount: revReturnedToDeck });
            }
          } finally { window.__bsBypassPlayPayment = false; }
          const pickedCards = pickedResults.map(x => x.card);
          ctx.vars = ctx.vars || {};
          ctx.vars.__lastMovedCards = pickedCards;
          ctx.vars.__allMovedCards = [...(ctx.vars.__allMovedCards || []), ...pickedCards];
          const revTrashed = [
            ...pickedResults.filter(x => x.slot?.mode === "trash").map(x => x.card),
            ...(restTo === "trash" ? orderedRest : [])
          ];
          if (revTrashed.length) {
            ctx.vars.__allTrashedCards = [...(ctx.vars.__allTrashedCards || []), ...revTrashed];
          }
          const addedHandN = pickedResults.filter(x => (x.slot?.mode || "hand") === "hand").length;
          ctx.vars.__addedToHandCount = (ctx.vars.__addedToHandCount || 0) + addedHandN;
          if (node.saveAs) ctx.vars[node.saveAs] = pickedCards;
          return { ok: pickedCards.length > 0, cards: pickedCards, addedToHandCount: addedHandN };
        }

        // B. Deck mill protection guard & maxOppDeckMillPerTurn cap
        let millCapTargetOwner = null;
        if (node.query?.zones?.includes("deck") && node.to?.zone === "trash") {
          const guarded = Object.values(gameState.cards).some(c => c.zone?.startsWith("field-") && BSComputedState.getEffectiveCard(c).noDeckMill);
          if (guarded) { showNotice("🛡️ 場上常時效果生效：雙方牌組不可被破棄！"); return { ok: false }; }
        }

        // C. Standard MOVE_CARDS
        const _isSelfHandTrashSummon = Boolean(
          (node.to?.zone === "field") &&
          (node.to?.reason === "summon" || node.to?.freePlay || node.to?.allReductionsSatisfied || node.to?.fixedCost != null) &&
          (node.query?.owner === "self") &&
          Array.isArray(node.query?.zones) && node.query.zones.some(z => z === "hand" || z === "trash")
        );
        const _mcQueryCtx = _isSelfHandTrashSummon ? { ...ctx, __isSelfHandTrashSummon: true } : ctx;
        let candidates = evalQuery(node.query, _mcQueryCtx);
        if (node.query?.zones?.includes("deck") && node.to?.zone === "trash" && candidates.length) {
          const deckOwner = candidates[0]?.owner;
          if (deckOwner && deckOwner !== own) {
            const millCap = Number(BSComputedState.getPlayerRestriction(deckOwner, "maxOppDeckMillPerTurn") || 0);
            if (millCap > 0) {
              gameState.oppDeckMillCountTurn = gameState.oppDeckMillCountTurn || { p1: 0, p2: 0 };
              const usedMill = Number(gameState.oppDeckMillCountTurn[deckOwner] || 0);
              const remain = Math.max(0, millCap - usedMill);
              if (remain <= 0) {
                if (!window.__bsSandboxSilent) showNotice(`🛡️ 場上常時效果生效：本回合對手最多只能破棄己方牌組 ${millCap} 張（已達上限）！`);
                return { ok: false };
              }
              candidates = candidates.slice(0, remain);
              millCapTargetOwner = deckOwner;
            }
          }
        }
        let maxN = resolveDynamicCount(node.query, ctx);
        let destZoneKey = node.to?.zone || "trash";
        const isEffectSummonAct = destZoneKey === "field" && (node.to?.reason === "summon" || node.to?.freePlay || node.to?.allReductionsSatisfied || node.to?.fixedCost != null);
        if (destZoneKey === "field" && node.to?.reason === "summon" && !node.query?.types?.length && node.query?.card !== "$self" && candidates.length) {
          const isSummonableType = (c) => { const tk = BSComputedState.getEffectiveCard(c).type; return tk === "spirit" || tk === "ultimate" || tk === "brave"; };
          candidates = candidates.filter(isSummonableType);
        }
        if (isEffectSummonAct && BSComputedState.getPlayerRestriction(own, "noEffectSummon")) {
          if (!window.__bsSandboxSilent) showNotice("🚫 受到對手場上效果限制：不可透過效果召喚 Spirit！");
          return { ok: false, blockedByNoEffectSummon: true };
        }
        const isOppDestroyAction = destZoneKey === "trash" && node.to?.reason === "destroy";
        const srcUnpreventable = Boolean(ctx.__activeUnpreventable?.active || (ctx.sourceCard && BSComputedState.getEffectiveCard(ctx.sourceCard).unpreventable) || BSComputedState.getPlayerRestriction(own, "unpreventable"));
        if (isOppDestroyAction && !srcUnpreventable && candidates.length) {
          const beforeImm = candidates.length;
          candidates = candidates.filter(c => !(c.owner !== own && BSComputedState.getEffectiveCard(c).immuneToOppDestroy));
          if (beforeImm > 0 && candidates.length === 0) {
            if (!window.__bsSandboxSilent) showNotice("🛡️ 對手場上常時效果生效：目標不會被對手效果破壞！");
            return { ok: false };
          }
        }
        const isOppBounceAction = destZoneKey === "hand" || destZoneKey === "deck_bottom" || destZoneKey === "deck_top";
        if (isOppBounceAction && !srcUnpreventable && candidates.length) {
          const beforeBnc = candidates.length;
          candidates = candidates.filter(c => !(c.owner !== own && c.zone?.startsWith("field-") && BSComputedState.getEffectiveCard(c).immuneToOppBounce));
          if (beforeBnc > 0 && candidates.length === 0) {
            if (!window.__bsSandboxSilent) showNotice("🛡️ 對手場上常時效果生效：目標不會被對手效果從場上返回手牌/卡組！");
            return { ok: false };
          }
        }
        if (!srcUnpreventable && candidates.length) {
          const beforeSrcImm = candidates.length;
          const moveActKind = isOppDestroyAction ? (node.query?.maxBP != null || node.query?.maxBPExpr ? "bp_destroy" : "destroy") : (isOppBounceAction ? "bounce" : (destZoneKey === "exclude" ? "exclude" : "move"));
          candidates = candidates.filter(c => !window.isCardProtectedFromSourceEffect(c, ctx, moveActKind));
          if (beforeSrcImm > 0 && candidates.length === 0) {
            if (!window.__bsSandboxSilent) showNotice("🛡️ 對手場上常時效果生效：目標不受此類型來源效果影響！");
            return { ok: false };
          }
        }
        if (!srcUnpreventable && candidates.length) {
          const beforeHandImm = candidates.length;
          candidates = candidates.filter(c => {
            if (c.owner === own) return true;
            if (c.zone?.startsWith("hand-") && BSComputedState.hasHandProtection(c.owner)) return false;
            if ((c.zone?.startsWith("hand-") || c.zone?.startsWith("zone-openhand-")) && BSComputedState.getEffectiveCard(c).openhandProtected) return false;
            return true;
          });
          if (beforeHandImm > 0 && candidates.length === 0) {
            if (!window.__bsSandboxSilent) showNotice("🛡️ 對手效果生效：對手手牌／手元不受對手效果影響！");
            return { ok: false, blockedByHandImmunity: true };
          }
        }
        if (node.costUpgrade && Number(node.costUpgrade.payCost) > 0 && candidates.length > maxN) {
          const payAmt = Number(node.costUpgrade.payCost);
          const availRes = Number(gameState[`${own}_reserve`]) || 0;
          if (availRes >= payAmt) {
            const wantUp = await askOptionalNodeConfirm(ctx.sourceCard, `是否額外支付 ${payAmt} Cost，將此效果目標上限強化為 ${node.costUpgrade.maxTargets} 張？`, `💎 支付 ${payAmt} Cost 強化`, `維持原本 ${maxN} 張`);
            if (wantUp) {
              gameState[`${own}_reserve`] = availRes - payAmt;
              gameState[`${own}_trash_core`] = (Number(gameState[`${own}_trash_core`]) || 0) + payAmt;
              updateAllUI(); updateRoomState();
              maxN = Number(node.costUpgrade.maxTargets || maxN);
            }
          }
        }
        if (node.countUpgrade && ownCnt >= Number(node.countUpgrade.minCount || 999)) {
          if (node.countUpgrade.toZone) destZoneKey = node.countUpgrade.toZone.replace(/^enemy_|^self_/, "");
        }

        // Official BS Privacy & Multiplayer opponent hand/field choice sync
        const isOppHandTarget = candidates.length > 0 && candidates.every(c => c.owner !== own && c.zone?.startsWith("hand-"));
        const effectiveChooser = (
          node.chooser === "opponent" ||
          /對手選擇(?:對手|自己)/.test(String(node.text || "")) ||
          (isOppHandTarget && destZoneKey === "openhand" && !node.blindPick)
        ) ? "opponent" : (node.chooser || "self");
        if (effectiveChooser === "opponent" && !node.blindPick && candidates.length > 0 && !window.__bsSelfTestAutoPick) {
          const opp = oppOf(own);
          const localSide = gameState.viewMode === "P2" ? "p2" : (gameState.viewMode === "P1" ? "p1" : "");
          const mustDelegateHandPrivacy = isOppHandTarget && localSide !== opp;
          const mustDelegateOnlineField = !isOppHandTarget && destZoneKey === "openhand" && localSide === own && Boolean(window.currentRoomCode);
          if (mustDelegateHandPrivacy || mustDelegateOnlineField) {
            gameState.pendingHandPick = {
              id: "bs5hp_" + Date.now(),
              mode: isOppHandTarget ? (destZoneKey === "openhand" ? "hand_to_openhand" : "hand_to_trash") : "field_to_openhand",
              sourceOwner: own, targetOwner: opp,
              count: maxN, maxTargets: maxN, targetKind: "any",
              cardName: lookupCatalog(ctx.sourceCard)?.name || "效果",
              timestamp: Date.now()
            };
            updateRoomState();
            if (!window.__bsSandboxSilent) {
              showNotice(`🔒 須由對手 (${opp.toUpperCase()}) 自行選擇 ${maxN} 張${isOppHandTarget ? "手牌" : "卡牌"}放置至${destZoneKey === "openhand" ? "手元區" : "目標區"}（發動方不可觀看對手手牌）！`);
            }
            return { ok: true, cards: [], pendingOpponentPick: true };
          }
        }

        let picked = [];
        const minReqCount = node.query?.minCount != null ? Math.max(0, Number(node.query.minCount) || 0) : 0;
        const isDeckBlindAction = Array.isArray(node.query?.zones) && node.query.zones.length === 1 && node.query.zones[0] === "deck";
        if (minReqCount > 0 && candidates.length < minReqCount) {
          if (ctx.isRootClick) showNotice(`符合條件的目標不足（至少須 ${minReqCount} 張，目前僅 ${candidates.length} 張）。`);
          return { ok: false };
        }
        if (isDeckBlindAction) {
          if (!candidates.length) return { ok: false };
          if (node.optional) {
            const actLabel = destZoneKey === "hand" ? `✓ 抽 ${candidates.length} 張牌` : `✓ 確認執行`;
            const ok = await askOptionalNodeConfirm(ctx.sourceCard, node.text || `是否從卡組移動 ${candidates.length} 張卡牌？`, actLabel, "略過");
            if (!ok) return { ok: false };
          }
          picked = candidates;
        } else {
          if (!candidates.length) {
            if (ctx.isRootClick) showNotice("目前沒有符合此效果條件的目標卡牌。");
            return { ok: false };
          }
          let resolvedSumLimit = null;
          const rawSl = node.query?.sumLimit || null;
          const slExpr = rawSl?.maxExpr || node.query?.sumLimitExpr || node.sumLimitExpr || "";
          if (rawSl || slExpr) {
            const slField = rawSl?.field || node.query?.sumLimitField || "cost";
            const slMax = slExpr ? evalExpr(slExpr, ctx) : Number(rawSl?.max || 0);
            resolvedSumLimit = {
              field: slField,
              max: Math.max(0, Number.isFinite(slMax) ? slMax : 0),
              ignoreBraveCost: Boolean(rawSl?.ignoreBraveCost || node.query?.ignoreBraveCost)
            };
          }
          picked = await promptCardPicker(candidates, {
            title: node.text || "選擇目標卡牌",
            max: resolvedSumLimit ? Math.max(maxN, candidates.length) : maxN,
            minCount: minReqCount,
            all: Boolean(node.query?.all || (node.to?.reason === "destroy" && (node.query?.maxBP != null || node.query?.maxBPExpr) && ctx.sourceCard && BSComputedState.getEffectiveCard(ctx.sourceCard).bpDestroyAllTargets)),
            upTo: Boolean(node.query?.upTo || resolvedSumLimit),
            sumLimit: resolvedSumLimit,
            distinctName: Boolean(node.query?.distinctName),
            exactRequired: Boolean(node.query?.exactRequired),
            blindPick: Boolean(node.blindPick),
            actorOwner: node.blindPick ? ctx.owner : undefined,
            preferTrigger: ctx.preferTrigger || null,
            autoSingle: Boolean(node.query?.card === "$self" || node.query?.selfOnly),
            optional: Boolean(node.optional)
          });
        }
        if (!picked.length || (minReqCount > 0 && picked.length < minReqCount)) return { ok: false };
        if (subKey) {
          gameState.usedEffectsTurn = gameState.usedEffectsTurn || {};
          gameState.usedEffectsTurn[subKey] = (Number(gameState.usedEffectsTurn[subKey]) || 0) + 1;
        }
        if (gameOnceKey) {
          gameState.usedEffectsGame = gameState.usedEffectsGame || {};
          gameState.usedEffectsGame[gameOnceKey] = 1;
        }

        if (node.to?.reason === "destroy" && typeof window.playAttackDestroyAnimation === "function") {
          window.playAttackDestroyAnimation(picked.map(c => c.id));
        }

        const rawFixedCost = node.to?.fixedCost ?? node.to?.payCost;
        const fixedPayCost = (destZoneKey === "field" || destZoneKey === "god") && !node.to?.freePlay && !node.to?.allReductionsSatisfied && rawFixedCost != null && Number(rawFixedCost) > 0
          ? Number(rawFixedCost) : 0;
        const isAllRedSummon = Boolean((destZoneKey === "field" || destZoneKey === "god") && !node.to?.freePlay && node.to?.allReductionsSatisfied);
        let computedPayTotal = fixedPayCost * picked.length;
        let allRedConfirmMsg = "";
        if (isAllRedSummon) {
          computedPayTotal = 0;
          const partsMsg = [];
          for (const pc of picked) {
            const calc = typeof window.__bsCalculateAllReducedCost === "function"
              ? window.__bsCalculateAllReducedCost(pc, own)
              : { cost: Number(lookupCatalog(pc)?.cost || 0), discount: 0, actual: Number(lookupCatalog(pc)?.cost || 0) };
            computedPayTotal += Math.max(0, Number(calc.actual || 0));
            partsMsg.push(`「${lookupCatalog(pc)?.name || pc.catalogNumber}」原費 ${calc.cost} − 全減輕 ${calc.discount} ＝ ${calc.actual}`);
          }
          allRedConfirmMsg = `✨ 全減輕滿足召喚：${partsMsg.join("；")}`;
        }
        if (computedPayTotal > 0) {
          const curRes = Number(gameState[`${own}_reserve`]) || 0;
          const soulLocNow = gameState.soulCoreLocation?.[own];
          const soulInRes = soulLocNow === "reserve" ? 1 : 0;
          const fieldPayers = Object.values(gameState.cards).filter(fc =>
            fc && fc.owner === own && fc.zone === `field-${own}` && !fc.isFaceDown && !fc.isSoulState && !fc.adventHostId && !fc.braveHostId
          );
          const fieldNormTotal = fieldPayers.reduce((s, fc) => s + (Number(fc.cores) || 0), 0);
          const soulFieldCard = fieldPayers.find(fc => soulLocNow === fc.id) || null;
          const totalAvail = curRes + soulInRes + fieldNormTotal + (soulFieldCard ? 1 : 0);
          if (totalAvail < computedPayTotal) {
            if (!window.__bsSandboxSilent) showNotice(`⚠️ 可用 Core 不足（${isAllRedSummon ? "全減輕後仍" : ""}需要支付 ${computedPayTotal} Cost，目前僅 ${totalAvail} 個）！`);
            return { ok: false };
          }
          if (isAllRedSummon && !window.__bsSelfTestAutoPick && !window.__bsSandboxSilent) {
            const okPay = await askOptionalNodeConfirm(picked[0], `${allRedConfirmMsg}（需支付 ${computedPayTotal} Cost，優先由預備區扣除）`, `💎 支付 ${computedPayTotal} Cost 召喚`, "取消");
            if (!okPay) return { ok: false };
          }
          let remPay = computedPayTotal;
          let normToTrash = 0;
          const takeRes = Math.min(curRes, remPay);
          if (takeRes > 0) {
            gameState[`${own}_reserve`] = curRes - takeRes;
            normToTrash += takeRes;
            remPay -= takeRes;
          }
          if (remPay > 0 && fieldPayers.length) {
            const sortedPayers = [...fieldPayers].sort((a, b) => (Number(b.cores) || 0) - (Number(a.cores) || 0));
            for (const fc of sortedPayers) {
              if (remPay <= 0) break;
              const availF = Number(fc.cores) || 0;
              if (availF <= 0) continue;
              const takeF = Math.min(availF, remPay);
              fc.cores = availF - takeF;
              normToTrash += takeF;
              remPay -= takeF;
            }
          }
          if (remPay > 0 && (soulInRes || soulFieldCard)) {
            gameState.soulCoreLocation = gameState.soulCoreLocation || { p1: "reserve", p2: "reserve" };
            gameState.soulCoreLocation[own] = "trash";
            remPay -= 1;
          }
          if (normToTrash > 0) {
            gameState[`${own}_trash_core`] = (Number(gameState[`${own}_trash_core`]) || 0) + normToTrash;
          }
          // Check depletion on field payers after payment
          for (const fc of fieldPayers) {
            const curTot = typeof getDisplayedCardCoreCount === "function" ? getDisplayedCardCoreCount(fc) : (Number(fc.cores) || 0);
            const effF = BSComputedState.getEffectiveCard(fc);
            const lv1Req = Number(effF.lv1Cost ?? 1);
            const fType = getCardTypeKey(fc, lookupCatalog(fc));
            if ((fType === "spirit" || fType === "ultimate" || (fType === "brave" && !fc.braveHostId)) && curTot < lv1Req) {
              moveCardToZone(fc.id, `zone-trash-${fc.owner}`);
            }
          }
          updateAllUI(); updateRoomState();
        } else if (isAllRedSummon && !window.__bsSandboxSilent) {
          showNotice(`${allRedConfirmMsg}（0 Cost 直接召喚！）`);
        }
        const prevSuppressSummon = window.__bs5SuppressOnSummon;
        const prevSuppressOracle = window.__bs5SuppressOracle;
        const prevBypassPay = Boolean(window.__bsBypassPlayPayment);
        window.__bsBypassPlayPayment = prevBypassPay || Boolean(node.to?.freePlay || isAllRedSummon || fixedPayCost > 0);
        if (node.to?.suppressOnSummon) window.__bs5SuppressOnSummon = true;
        if (node.to?.suppressOracle) window.__bs5SuppressOracle = true;
        let returnedToDeckCount = 0;
        const movedToOwnOpenhand = [];
        const movedToOpenhandEntries = [];
        const batchDestroyedEntries = [];
        const movedToTrashCards = [];
        const discardedFromHandCards = [];
        try {
          for (const c of picked) {
            const toOwner = node.to?.owner === "self" ? own : (node.to?.owner === "opponent" ? oppOf(own) : c.owner);
            const destZ = destZoneKey === "field" ? `field-${toOwner}`
              : destZoneKey === "god" ? `zone-god-${toOwner}`
              : destZoneKey === "hand" ? `hand-${toOwner}`
              : destZoneKey === "openhand" ? `zone-openhand-${toOwner}`
              : destZoneKey === "exclude" ? `zone-exclude-${toOwner}`
              : destZoneKey === "burst" ? `zone-burst-${toOwner}`
              : destZoneKey === "deck_bottom" ? `deck-${toOwner}-bottom`
              : destZoneKey === "deck_top" ? `deck-${toOwner}-top`
              : `zone-trash-${toOwner}`;
            let forbidSoulStateMove = false;
            if (!isSyncing && c.zone?.startsWith("field-") && !destZ.startsWith("field-") && (c.owner !== own || node.to?.reason === "destroy")) {
              const isBpDestroyNode = Boolean(
                node.to?.reason === "destroy" && (
                  node.destroyReason === "bp_destroy" || node.to?.destroyReason === "bp_destroy" ||
                  node.query?.maxBP != null || node.query?.maxBPExpr || node.query?.minBP != null ||
                  node.query?.sumLimit?.field === "bp" ||
                  node.query?.mode === "lowest_bp" || node.query?.mode === "highest_bp"
                )
              );
              const actualDestroyReason = node.destroyReason || node.to?.destroyReason || (
                isBpDestroyNode ? "bp_destroy" : (node.to?.reason === "destroy" ? "effect_destroy" : (node.to?.reason || "leave"))
              );
              const victimTypeKey = getCardTypeKey(c, lookupCatalog(c));
              const noLeaveEval = evaluateNoLeaveFieldReplace({
                leavingCard: c,
                actorOwner: own,
                sourceCardId: ctx.sourceCard?.id || null,
                destroyReason: actualDestroyReason,
                victimType: victimTypeKey,
                node
              });
              if (noLeaveEval.blocked) {
                forbidSoulStateMove = !noLeaveEval.allowSoulState;
                if (!window.__bsSandboxSilent) showNotice(`🚫 不能留在場上生效：「${lookupCatalog(c)?.name || "卡牌"}」無法發動留場替換效果！`);
              } else {
                const leaveRes = await BSGameBus.emitBefore("BEFORE_CARD_LEAVE_FIELD", {
                  cardId: c.id,
                  owner: c.owner,
                  reason: node.to?.reason || "leave",
                  destroyReason: actualDestroyReason,
                  victimType: victimTypeKey,
                  actorOwner: own,
                  sourceCardId: ctx.sourceCard?.id || null
                });
                if (leaveRes.stayOnField || leaveRes.replacedLeave) {
                  showNotice(leaveRes.stayOnField
                    ? `🛡️ 替換效果生效：「${lookupCatalog(c)?.name || "卡牌"}」以相同狀態留在場上！`
                    : `🛡️ 離場替換生效：「${lookupCatalog(c)?.name || "卡牌"}」已改為執行替換移動！`);
                  continue;
                }
              }
            }
            if (node.to?.removeCoreToSpace && (c.cores || 0) > 0) {
              c.cores = Math.max(0, c.cores - Number(node.to.removeCoreToSpace));
            }
            if (node.to?.faceDown) c.isFaceDown = true;
            const wasHandCard = Boolean(c.zone?.startsWith("hand-"));
            const wasFieldForDestroy = Boolean(c.zone?.startsWith("field-") && !c.isFaceDown && !c.isSoulState && destZ.startsWith("zone-trash-"));
            if (destZoneKey === "trash") {
              movedToTrashCards.push(c);
              if (wasHandCard) discardedFromHandCards.push(c);
            }
            const preDestLv = wasFieldForDestroy ? Math.max(1, BSComputedState.getEffectiveCard(c).lv || 1) : 1;
            const preDestBP = wasFieldForDestroy ? (BSComputedState.getEffectiveCard(c).bp || 0) : 0;
            const preDestSide = wasFieldForDestroy ? (c.zone.endsWith("p2") ? "p2" : "p1") : c.owner;
            const preDestIsNex = wasFieldForDestroy && typeof window.isNexusCard === "function" && window.isNexusCard(c);
            const moveOpts = forbidSoulStateMove ? { forbidSoulState: true } : {};
            if (wasFieldForDestroy) {
              moveOpts.suppressDestroyEvent = true;
              BSGameBus.markCardStandby(c.id, destZ, moveOpts);
              batchDestroyedEntries.push({ card: c, side: preDestSide, lv: preDestLv, bp: preDestBP, isNex: preDestIsNex });
            } else {
              if (destZoneKey === "burst" && node.to?.asMirage) {
                const oldMirages = Object.values(gameState.cards).filter(mc => mc && mc.id !== c.id && mc.owner === toOwner && mc.zone === `zone-burst-${toOwner}` && !mc.isFaceDown);
                oldMirages.forEach(om => moveCardToZone(om.id, `hand-${toOwner}`));
                c.isFaceDown = false;
              }
              if (destZoneKey === "field" && node.to?.asManifest) {
                const manGods = Object.values(gameState.cards).filter(gc => gc && gc.owner === toOwner && gc.zone === `zone-god-${toOwner}` && !gc.isFaceDown && (gc.cores || 0) >= 1);
                if (manGods.length) {
                  manGods[0].cores = Math.max(0, (manGods[0].cores || 0) - 1);
                  gameState[`${toOwner}_trash_core`] = (parseInt(gameState[`${toOwner}_trash_core`], 10) || 0) + 1;
                }
                window.__bsManifestingCardId = c.id;
                try {
                  moveCardToZone(c.id, destZ, moveOpts);
                  if ((c.cores || 0) === 0 && (parseInt(gameState[`${toOwner}_reserve`], 10) || 0) > 0) {
                    gameState[`${toOwner}_reserve`] -= 1;
                    c.cores = 1;
                  }
                } finally { window.__bsManifestingCardId = null; }
              } else {
                moveCardToZone(c.id, destZ, moveOpts);
              }
              if (millCapTargetOwner && destZoneKey === "trash") {
                gameState.oppDeckMillCountTurn = gameState.oppDeckMillCountTurn || { p1: 0, p2: 0 };
                gameState.oppDeckMillCountTurn[millCapTargetOwner] = (Number(gameState.oppDeckMillCountTurn[millCapTargetOwner]) || 0) + 1;
              }
            }
            if (destZoneKey === "deck_bottom" || destZoneKey === "deck_top") returnedToDeckCount++;
            if (destZoneKey === "openhand") {
              movedToOpenhandEntries.push({ card: c, receiverOwner: toOwner });
              if (toOwner === own) movedToOwnOpenhand.push(c);
            }
          }
        } finally {
          window.__bsBypassPlayPayment = prevBypassPay;
          window.__bs5SuppressOnSummon = prevSuppressSummon;
          window.__bs5SuppressOracle = prevSuppressOracle;
        }
        if (batchDestroyedEntries.length > 0) {
          ctx.vars = ctx.vars || {};
          ctx.vars.__lastDestroyedCount = batchDestroyedEntries.length;
          ctx.vars.__totalDestroyedCount = (Number(ctx.vars.__totalDestroyedCount) || 0) + batchDestroyedEntries.length;
        }
        if (batchDestroyedEntries.length > 0 && !isSyncing) {
          const bySide = new Map();
          const destroyEvs = [];
          batchDestroyedEntries.forEach(ent => {
            destroyEvs.push({ event: "AFTER_CARD_DESTROYED", payload: { cardId: ent.card.id, owner: ent.side, overrideLv: ent.lv, destroyedBP: ent.bp } });
            if (ent.isNex) destroyEvs.push({ event: "AFTER_OWN_NEXUS_DESTROYED", payload: { cardId: ent.card.id, owner: ent.side } });
            if (!bySide.has(ent.side)) bySide.set(ent.side, []);
            bySide.get(ent.side).push(ent);
          });
          for (const [dSide, group] of bySide.entries()) {
            const nonNexGroup = group.filter(g => !g.isNex);
            if (!nonNexGroup.length) continue;
            destroyEvs.push({ event: "AFTER_ENEMY_DESTROYED", payload: { cardId: nonNexGroup[0].card.id, owner: dSide, actorOwner: own, destroyedType: "spirit", sourceCardId: ctx.sourceCard?.id || null, attackerId: gameState.activeBattle?.attackerId || null, destroyedBP: Math.max(...nonNexGroup.map(g => g.bp)), destroyedCount: nonNexGroup.length } });
          }
          BSGameBus.emitBatch(destroyEvs);
          if (BSGameBus.getStandbyQueue().length === 0 || (BSGameBus.__selfTestSuppressHud && !window.__bsKeepStandbyLeavingInTest)) {
            BSGameBus.commitStandbyCards();
          }
        }
        if (returnedToDeckCount > 0 && !isSyncing) {
          BSGameBus.emitAfter("AFTER_CARD_RETURNED_TO_DECK", { owner: own, cardId: ctx.sourceCard?.id, returnedCount: returnedToDeckCount });
        }
        if (movedToOwnOpenhand.length > 0 && !isSyncing) {
          BSGameBus.emitAfter("AFTER_ALLY_TO_OPENHAND", { owner: own, cardId: movedToOwnOpenhand[0].id });
        }
        if (movedToOpenhandEntries.length > 0 && !isSyncing) {
          const seenRec = new Set();
          movedToOpenhandEntries.forEach(({ card: ohc, receiverOwner }) => {
            if (!seenRec.has(receiverOwner)) {
              seenRec.add(receiverOwner);
              BSGameBus.emitAfter("AFTER_ENEMY_TO_OPENHAND", { owner: receiverOwner, cardId: ohc.id });
              if (typeof window.notifyBurstEvent === "function") window.notifyBurstEvent("OPP_TO_OPENHAND", receiverOwner, { cardId: ohc.id });
            }
          });
        }
        if (isDeckBlindAction && destZoneKey === "trash" && picked.length && typeof window.checkMilledSelfRecovery === "function") {
          await window.checkMilledSelfRecovery(picked, own, ctx.sourceCard);
        }
        ctx.vars = ctx.vars || {};
        ctx.vars.__lastMovedCards = picked;
        ctx.vars.__allMovedCards = [...(ctx.vars.__allMovedCards || []), ...picked];
        if (movedToTrashCards.length) {
          ctx.vars.__allTrashedCards = [...(ctx.vars.__allTrashedCards || []), ...movedToTrashCards];
        }
        if (discardedFromHandCards.length) {
          ctx.vars.__allDiscardedCards = [...(ctx.vars.__allDiscardedCards || []), ...discardedFromHandCards];
          if (!isSyncing) {
            const srcEffD = ctx.sourceCard ? BSComputedState.getEffectiveCard(ctx.sourceCard) : null;
            const srcColsD = srcEffD?.colors || [];
            const discEvs = [];
            discardedFromHandCards.forEach(dc => {
              discEvs.push({
                event: "ON_DISCARDED_FROM_HAND",
                payload: { cardId: dc.id, owner: dc.owner, sourceOwner: own, sourceCardId: ctx.sourceCard?.id || null, sourceColors: srcColsD }
              });
            });
            const ownDisc = discardedFromHandCards.filter(dc => dc.owner === own);
            if (ownDisc.length) {
              discEvs.push({
                event: "AFTER_OWN_HAND_OR_DECK_TO_TRASH",
                payload: { owner: own, cardId: ownDisc[0].id, trashedCardIds: ownDisc.map(x => x.id), fromZone: "hand" }
              });
            }
            BSGameBus.emitBatch(discEvs);
          }
        }
        if (isDeckBlindAction && destZoneKey === "trash" && picked.length && !isSyncing) {
          const ownMilled = picked.filter(mc => mc.owner === own);
          if (ownMilled.length) {
            BSGameBus.emitAfter("AFTER_OWN_HAND_OR_DECK_TO_TRASH", { owner: own, cardId: ownMilled[0].id, trashedCardIds: ownMilled.map(x => x.id), fromZone: "deck" });
          }
        }
        if (destZoneKey === "field" && picked.length) { ctx.vars = ctx.vars || {}; ctx.vars.__summonedAny = true; }
        if (destZoneKey === "hand" && picked.length) { ctx.vars = ctx.vars || {}; ctx.vars.__addedToHandCount = (ctx.vars.__addedToHandCount || 0) + picked.length; }
        if (node.saveAs) ctx.vars[node.saveAs] = picked;
        ctx.lastZeroBpRemoved = await BSComputedState.checkZeroBpStateBasedAction();
        return { ok: true, cards: picked };
      }

      case "MOVE_CORES": {
        const own = ctx.owner;
        const amtParamRaw = node.amountParam && ctx?.vars?.$params ? ctx.vars.$params[String(node.amountParam)] : null;
        let amt = (amtParamRaw != null && !Number.isNaN(Number(amtParamRaw)))
          ? Number(amtParamRaw)
          : (node.amountExpr ? evalExpr(node.amountExpr, ctx) : Number(node.amount || 1));
        if (node.amountBy) {
          const ab = node.amountBy;
          const matched = evalQuery({ zones: ["field"], ...ab, owner: ab.owner || "self" }, ctx).length;
          const cap = ab.maxCount ?? ab.maxCap ?? node.maxCount ?? node.maxCap ?? 99;
          amt = Math.min(Number(cap), matched * Number(ab.perCardBonus || 1));
        } else if (node.maxCount != null || node.maxCap != null) {
          amt = Math.min(Number(node.maxCount ?? node.maxCap), amt);
        }
        if (amt <= 0 && !node.all) return { ok: false };

        const from = node.from || {};
        const to = node.to || {};
        const isLegacySelfGodGran = Boolean(
          from.query && from.query.owner === "opponent" && to.card === "$self"
          && ((from.query.zones || []).includes("god") || (from.query.types || []).includes("god"))
          && /自己[^。\n]*創界神/.test(norm(node.text || ""))
          && !/對手[^。\n]*創界神[^。\n]*放置(?:在|到|移至)這張/.test(norm(node.text || ""))
        );
        const effFromQuery = isLegacySelfGodGran ? { ...from.query, owner: "self" } : from.query;
        const isSelfGodGranMove = Boolean(
          effFromQuery && to.card === "$self"
          && ((effFromQuery.zones || []).includes("god") || (effFromQuery.types || []).includes("god"))
        );
        const _mcNodeUnprev = Boolean(
          ctx.__activeUnpreventable?.active ||
          node.cannotBePrevented || node.ignoreArmor ||
          (node.cannotPreventCond && evalCondition(node.cannotPreventCond, ctx))
        );
        const _mcSrcCtx = _mcNodeUnprev ? { ...ctx, __activeUnpreventable: { active: true, mode: "all", effectTag: "core_move", exceptSources: [] } } : ctx;
        let srcCards = from.card === "$self" ? [ctx.sourceCard] : (effFromQuery ? evalQuery(effFromQuery, _mcSrcCtx) : []);
        if (isSelfGodGranMove) {
          srcCards = srcCards.filter(sc => Number(sc.cores || 0) >= amt);
          if (!srcCards.length) {
            if (!window.__bsSandboxSilent) showNotice(`⚠️ 己方創界神 Nexus Core 不足 ${amt} 個，無法支付【界放:${amt}】！`);
            return { ok: false, reason: "insufficient_god_cores" };
          }
          if (!window.__bsSelfTestAutoPick) {
            if (srcCards.length === 1) {
              const gName = lookupCatalog(srcCards[0])?.name || srcCards[0].catalogNumber || "創界神";
              const okGran = await askOptionalNodeConfirm(
                ctx.sourceCard,
                `【界放：${amt}】是否將自己「${gName}」上的 ${amt} 個 Core 移至本卡，以發動界放追加效果？`,
                `✨ 支付 ${amt} Core 發動界放`,
                "不移動 Core（不發動追加）"
              );
              if (!okGran) return { ok: false, reason: "declined" };
            } else {
              srcCards = await promptCardPicker(srcCards, { title: `【界放：${amt}】選擇要支付 ${amt} 個 Core 的己方創界神 Nexus`, max: 1, autoSingle: false, optional: true });
              if (!srcCards.length) return { ok: false, reason: "declined" };
            }
          } else {
            srcCards = [srcCards[0]];
          }
        } else if (from.query && !from.allTargets && srcCards.length > 1) {
          srcCards = await promptCardPicker(srcCards, { title: node.text || "選擇移除 Core 對象", max: from.query.count || 1, optional: node.optional });
        }
        let dstCards = to.card === "$self" ? [ctx.sourceCard] : (to.query ? evalQuery(to.query, ctx) : []);
        if (to.query && !to.query.all && !to.distribute && dstCards.length > 1) {
          dstCards = await promptCardPicker(dstCards, { title: node.text || "選擇放置 Core 對象", max: to.query.count || 1, optional: node.optional });
        }
        ctx.lastTargetWasSelf = Boolean(dstCards.length && ctx.sourceCard && dstCards.every(dc => dc.id === ctx.sourceCard.id));
        ctx.lastVanishedCount = 0;

        const findRedirectCoreGuardian = (gainerSide) => {
          const oppSide = oppOf(gainerSide);
          return Object.values(gameState.cards).find(gc => {
            if (!gc || gc.owner !== oppSide || !gc.zone?.startsWith("field-") || gc.isFaceDown || gc.isSoulState || gc.adventHostId) return false;
            const gEff = BSComputedState.getEffectiveCard(gc);
            return BSRuleCompiler.getEffectsForCard(gc).some(ef => ef?.kind === "CONTINUOUS" && ef.modifier?.redirectEnemyCoreGainToSelf && (!ef.minLv || (gEff.lv || 1) >= Number(ef.minLv)));
          }) || null;
        };
        if (from.zone === "space") {
          const targetGainer = (to.zone === "life" || to.zone === "reserve" || to.zone === "trash_core")
            ? (to.owner === "opponent" ? oppOf(own) : own)
            : (dstCards[0]?.owner || own);
          const redirector = findRedirectCoreGuardian(targetGainer);
          if (redirector && amt > 0) {
            redirector.cores = (redirector.cores || 0) + amt;
            updateAllUI(); updateRoomState();
            if (!window.__bsSandboxSilent) showNotice(`⚡ 場上常時效果生效：對手從空間增加的 ${amt} 個 Core 改為放置於「${lookupCatalog(redirector)?.name || "己方卡牌"}」上！`);
            if (node.saveAs) ctx.vars[node.saveAs] = true;
            return { ok: true, amount: amt, redirectedTo: redirector.id };
          }
          if (to.zone === "life" || to.zone === "reserve" || to.zone === "trash_core") {
            const ow = to.owner === "opponent" ? oppOf(own) : own;
            updateCounter(`${ow}_${to.zone}`, amt);
            if (!isSyncing && !window.__bsSandboxSilent && amt > 0) setTimeout(() => BSGameBus.emitAfter("AFTER_ENEMY_GAIN_CORE_FROM_SPACE", { owner: ow, amount: amt }), 180);
            if (node.saveAs) ctx.vars[node.saveAs] = true;
            return { ok: true, amount: amt };
          }
          if (!dstCards.length) return { ok: false };
          const spawner = document.getElementById("center-core-spawner");
          dstCards.forEach(dc => {
            dc.cores = (dc.cores || 0) + amt;
            if (!window.__bsSandboxSilent) {
              triggerCardCoreFlash(dc.id, amt);
              const el = document.getElementById(dc.id);
              if (spawner && el) playCoreTransferAnimation(spawner, el.querySelector(".card-controls") || el, `+${amt} CORE`, "cost", amt);
            }
          });
          updateAllUI(); updateRoomState();
          const gainOwner = dstCards[0]?.owner || own;
          ctx.lastMovedCores = amt; ctx.vars = ctx.vars || {}; ctx.vars.__lastMovedCores = amt;
          if (!isSyncing && !window.__bsSandboxSilent && amt > 0) setTimeout(() => BSGameBus.emitAfter("AFTER_ENEMY_GAIN_CORE_FROM_SPACE", { owner: gainOwner, amount: amt }), 180);
          if (node.saveAs) ctx.vars[node.saveAs] = true;
          return { ok: true, amount: amt };
        }
        if (from.zone === "life") {
          const ow = from.owner === "opponent" ? oppOf(own) : own;
          const cur = Number(gameState[`${ow}_life`]) || 0;
          let take = Math.min(cur, amt);
          if (ow !== own && cur > 0 && cur - take <= 0 && BSComputedState.getPlayerRestriction(ow, "lifeCannotHitZeroByEffect")) {
            take = Math.max(0, cur - 1);
            if (!window.__bsSandboxSilent) showNotice("🛡️ 場上／幻境護盾生效：生命值不會因對手效果變成 0 點！");
          }
          if (take <= 0) return { ok: false };
          const prevNoBurst = window.__bs5SuppressLifeBurst;
          if (from.noBurst) window.__bs5SuppressLifeBurst = true;
          try {
            updateCounter(`${ow}_life`, -take);
            if (to.zone === "reserve") updateCounter(`${ow}_reserve`, take);
            else if (to.zone === "trash_core") updateCounter(`${ow}_trash_core`, take);
          } finally { window.__bs5SuppressLifeBurst = prevNoBurst; }
          return { ok: true, amount: take };
        }
        if (from.zone === "pay_cost") {
          const ow = from.owner === "opponent" ? oppOf(own) : own;
          const resNorm = Number(gameState[`${ow}_reserve`]) || 0;
          const soulLoc = gameState.soulCoreLocation?.[ow];
          const soulInRes = soulLoc === "reserve" ? 1 : 0;
          const fieldPayers = Object.values(gameState.cards).filter(fc =>
            fc && fc.owner === ow && fc.zone === `field-${ow}` && !fc.isFaceDown && !fc.isSoulState && !fc.adventHostId && !fc.braveHostId
          );
          const fieldNormTotal = fieldPayers.reduce((s, fc) => s + (Number(fc.cores) || 0), 0);
          const soulFieldCard = fieldPayers.find(fc => soulLoc === fc.id) || null;
          const totalAvail = resNorm + soulInRes + fieldNormTotal + (soulFieldCard ? 1 : 0);
          if (totalAvail < amt) {
            if (!window.__bsSandboxSilent) showNotice(`⚠️ 可用 Core 不足（需要支付 ${amt} Cost，目前預備區與場上合計僅 ${totalAvail} 個）！`);
            return { ok: false, reason: "insufficient_cost_cores" };
          }
          let rem = amt;
          let normToTrash = 0;
          let movedSoul = false;
          const takeRes = Math.min(resNorm, rem);
          if (takeRes > 0) {
            gameState[`${ow}_reserve`] = resNorm - takeRes;
            normToTrash += takeRes;
            rem -= takeRes;
          }
          if (rem > 0 && fieldPayers.length) {
            const sortedPayers = [...fieldPayers].sort((a, b) => (Number(b.cores) || 0) - (Number(a.cores) || 0));
            for (const fc of sortedPayers) {
              if (rem <= 0) break;
              const availF = Number(fc.cores) || 0;
              if (availF <= 0) continue;
              const takeF = Math.min(availF, rem);
              fc.cores = availF - takeF;
              normToTrash += takeF;
              rem -= takeF;
            }
          }
          if (rem > 0 && (soulInRes || soulFieldCard)) {
            gameState.soulCoreLocation = gameState.soulCoreLocation || { p1: "reserve", p2: "reserve" };
            gameState.soulCoreLocation[ow] = "trash";
            movedSoul = true;
            rem -= 1;
          }
          if (normToTrash > 0) {
            gameState[`${ow}_trash_core`] = (Number(gameState[`${ow}_trash_core`]) || 0) + normToTrash;
          }
          // Official BS depletion check after payment completes (cores < lv1Cost -> Depleted to Trash)
          const depletedCards = [];
          for (const fc of fieldPayers) {
            const curTot = typeof getDisplayedCardCoreCount === "function" ? getDisplayedCardCoreCount(fc) : (Number(fc.cores) || 0);
            const effF = BSComputedState.getEffectiveCard(fc);
            const lv1Req = Number(effF.lv1Cost ?? 1);
            const fType = getCardTypeKey(fc, lookupCatalog(fc));
            if ((fType === "spirit" || fType === "ultimate" || (fType === "brave" && !fc.braveHostId)) && curTot < lv1Req) {
              depletedCards.push(fc);
            }
          }
          for (const dc of depletedCards) {
            ctx.lastVanishedCount = (ctx.lastVanishedCount || 0) + 1;
            ctx.vanishedTarget = true;
            moveCardToZone(dc.id, `zone-trash-${dc.owner}`);
          }
          if (node.saveAs) ctx.vars[node.saveAs] = true;
          updateAllUI(); updateRoomState();
          return { ok: true, amount: amt, movedSoul, depletedCount: depletedCards.length };
        }
        if (from.zone === "reserve") {
          const ow = from.owner === "opponent" ? oppOf(own) : own;
          const cur = Number(gameState[`${ow}_reserve`]) || 0;
          if (cur < amt) return { ok: false };
          gameState[`${ow}_reserve`] = cur - amt;
          if (to.zone === "trash_core") gameState[`${ow}_trash_core`] = (Number(gameState[`${ow}_trash_core`]) || 0) + amt;
          else if (dstCards.length) dstCards[0].cores = (dstCards[0].cores || 0) + amt;
          updateAllUI(); updateRoomState();
          return { ok: true, amount: amt };
        }
        if (from.zone === "trash_core") {
          const ow = from.owner === "opponent" ? oppOf(own) : own;
          const emitTrashCoreSpirit = (dstCard, movedQty) => {
            if (isSyncing || !dstCard || movedQty <= 0 || !dstCard.zone?.startsWith("field-")) return;
            const dTk = getCardTypeKey(dstCard, lookupCatalog(dstCard));
            if (dTk === "spirit" || (dTk === "brave" && !dstCard.braveHostId)) {
              BSGameBus.emitAfter("AFTER_TRASH_CORE_TO_SPIRIT", { owner: own, cardId: ctx.sourceCard?.id || dstCard.id, targetCardId: dstCard.id, amount: movedQty });
            }
          };
          if (from.soulOnly) {
            if (gameState.soulCoreLocation?.[ow] !== "trash") return { ok: false };
            const destId = to.zone === "reserve" ? "reserve" : (dstCards[0]?.id || "reserve");
            setSoulCoreLocation(ow, destId);
            if (destId !== "reserve" && dstCards[0]) emitTrashCoreSpirit(dstCards[0], 1);
            return { ok: true, amount: 1 };
          }
          const avail = Number(gameState[`${ow}_trash_core`]) || 0;
          const moveN = node.all ? avail : Math.min(avail, amt);
          if (moveN <= 0) return { ok: false };
          if (to.zone === "reserve") {
            gameState[`${ow}_trash_core`] = avail - moveN;
            gameState[`${ow}_reserve`] = (Number(gameState[`${ow}_reserve`]) || 0) + moveN;
            updateAllUI(); updateRoomState();
            return { ok: true, amount: moveN };
          }
          if (!dstCards.length) return { ok: false };
          gameState[`${ow}_trash_core`] = avail - moveN;
          if (to.distribute && dstCards.length > 1) {
            for (let di = 0; di < moveN; di++) {
              const dc = dstCards[di % dstCards.length];
              dc.cores = (dc.cores || 0) + 1;
            }
            dstCards.forEach((dc, idxD) => {
              const got = Math.floor(moveN / dstCards.length) + (idxD < (moveN % dstCards.length) ? 1 : 0);
              if (got > 0) emitTrashCoreSpirit(dc, got);
            });
          } else {
            dstCards[0].cores = (dstCards[0].cores || 0) + moveN;
            emitTrashCoreSpirit(dstCards[0], moveN);
          }
          updateAllUI(); updateRoomState();
          ctx.lastMovedCores = moveN;
          ctx.vars = ctx.vars || {};
          ctx.vars.__lastMovedCores = moveN;
          return { ok: true, amount: moveN };
        }
        if (from.zone === "field_any") {
          const ow = from.owner === "opponent" ? oppOf(own) : own;
          const leaveMin = Number(from.leaveCores || 0);
          const bonusRm = (ow !== own && (to.zone === "reserve" || to.zone === "trash_core")) ? Number(BSComputedState.getPlayerRestriction(own, "coreRemoveBonus") || 0) : 0;
          const budget = Math.max(0, amt + bonusRm);
          const coreUnprev = Boolean(
            ctx.__activeUnpreventable?.active ||
            node.cannotBePrevented || node.ignoreArmor ||
            (node.cannotPreventCond && evalCondition(node.cannotPreventCond, ctx)) ||
            (ctx.sourceCard && BSComputedState.getEffectiveCard(ctx.sourceCard).unpreventable) ||
            BSComputedState.getPlayerRestriction(own, "unpreventable")
          );
          const faTypes = Array.isArray(from.types) && from.types.length ? from.types : null;
          const getRemovableFieldCards = () => Object.values(gameState.cards).filter(fc => {
            if (!fc || fc.owner !== ow || fc.zone !== `field-${ow}` || fc.isFaceDown || fc.isSoulState || fc.braveHostId || fc.adventHostId) return false;
            if (faTypes) {
              const fk = getCardTypeKey(fc, lookupCatalog(fc));
              const isSpBr = fk === "brave" && !fc.braveHostId;
              if (!faTypes.includes(fk) && !(isSpBr && faTypes.includes("spirit"))) return false;
            }
            if (!coreUnprev && ow !== own && window.isCardProtectedFromSourceEffect(fc, ctx, "core_move")) return false;
            if (!coreUnprev && ow !== own && BSComputedState.getEffectiveCard(fc).immuneToOppCoreMove) return false;
            const avail = Number(fc.cores) || 0;
            const effFloor = ow !== own ? Number(BSComputedState.getEffectiveCard(fc).minCoresFloor || 0) : 0;
            const minKeep = Math.max(leaveMin, effFloor);
            return avail > minKeep;
          });
          let movedTotal = 0;
          const touchedCards = new Set();
          let autoIdx = 0;
          for (let step = 0; step < budget; step++) {
            const elig = getRemovableFieldCards();
            if (!elig.length) break;
            let chosen = null;
            if (window.__bsSelfTestAutoPick) {
              chosen = elig[autoIdx % elig.length];
              autoIdx++;
            } else {
              const pList = await promptCardPicker(elig, {
                title: `${node.text || "選擇要移除 Core 的場上卡牌"}（第 ${step + 1}/${budget} 個 Core${node.upTo ? "，可提前結束" : ""}）`,
                max: 1,
                autoSingle: false,
                optional: Boolean(node.upTo || node.optional || movedTotal > 0)
              });
              chosen = pList[0] || null;
            }
            if (!chosen) break;
            chosen.cores = Math.max(0, (Number(chosen.cores) || 0) - 1);
            movedTotal += 1;
            touchedCards.add(chosen);
            if (dstCards.length) dstCards[0].cores = (dstCards[0].cores || 0) + 1;
            else if (to.zone === "reserve") gameState[`${chosen.owner}_reserve`] = (Number(gameState[`${chosen.owner}_reserve`]) || 0) + 1;
            else if (to.zone === "trash_core") gameState[`${chosen.owner}_trash_core`] = (Number(gameState[`${chosen.owner}_trash_core`]) || 0) + 1;
          }
          for (const tc of touchedCards) {
            const curDisp = typeof getDisplayedCardCoreCount === "function" ? getDisplayedCardCoreCount(tc) : (tc.cores || 0);
            const tKey = getCardTypeKey(tc, lookupCatalog(tc));
            const lv1Req = (tKey === "nexus") ? 0 : Number(BSComputedState.getEffectiveCard(tc).lv1Cost ?? 1);
            if (lv1Req > 0 && curDisp < lv1Req) {
              ctx.lastVanishedCount = (ctx.lastVanishedCount || 0) + 1;
              ctx.vanishedTarget = true;
              moveCardToZone(tc.id, `zone-trash-${tc.owner}`);
            }
          }
          if (gameOnceKey && movedTotal > 0) {
            gameState.usedEffectsGame = gameState.usedEffectsGame || {};
            gameState.usedEffectsGame[gameOnceKey] = 1;
          }
          ctx.lastMovedCores = movedTotal;
          if (node.saveAs && movedTotal > 0) ctx.vars[node.saveAs] = true;
          updateAllUI(); updateRoomState();
          return { ok: movedTotal > 0, amount: movedTotal };
        }
        if (srcCards.length) {
          let movedTotal = 0;
          const leaveMin = Number(from.leaveCores || 0);
          for (const sc of srcCards) {
            const coreUnprev = Boolean(ctx.__activeUnpreventable?.active || node.cannotBePrevented || node.ignoreArmor || (node.cannotPreventCond && evalCondition(node.cannotPreventCond, ctx)) || (ctx.sourceCard && BSComputedState.getEffectiveCard(ctx.sourceCard).unpreventable) || BSComputedState.getPlayerRestriction(own, "unpreventable"));
            if (!coreUnprev && sc.owner !== own && window.isCardProtectedFromSourceEffect(sc, ctx, "core_move")) {
              if (!window.__bsSandboxSilent) showNotice(`🛡️ 場上常時效果生效：「${lookupCatalog(sc)?.name || "Spirit"}」不受此來源效果影響！`);
              continue;
            }
            if (!coreUnprev && sc.owner !== own && sc.zone?.startsWith("field-") && BSComputedState.getEffectiveCard(sc).immuneToOppCoreMove) {
              if (!window.__bsSandboxSilent) showNotice(`🛡️ 場上常時效果生效：「${lookupCatalog(sc)?.name || "Spirit"}」不可被對手效果移動 Core！`);
              continue;
            }
            if (sc.owner !== own && sc.zone?.startsWith("zone-god-") && BSComputedState.getPlayerRestriction(sc.owner, "godCoresProtected")) {
              showNotice(`🛡️ 場上常時效果生效：「${lookupCatalog(sc)?.name || "創界神"}」上的 Core 不受對手效果影響！`);
              continue;
            }
            const avail = Number(sc.cores) || 0;
            const effFloor = (sc.owner !== own && sc.zone?.startsWith("field-")) ? Number(BSComputedState.getEffectiveCard(sc).minCoresFloor || 0) : 0;
            const effectiveMinKeep = Math.max(leaveMin, effFloor);
            const maxTake = effectiveMinKeep > 0 ? Math.max(0, avail - effectiveMinKeep) : avail;
            const bonusRm = (sc.owner !== own && (to.zone === "reserve" || to.zone === "trash_core")) ? Number(BSComputedState.getPlayerRestriction(own, "coreRemoveBonus") || 0) : 0;
            const take = Math.min(maxTake, amt + bonusRm);
            if (take <= 0) continue;
            sc.cores = avail - take;
            movedTotal += take;
            if (dstCards.length) dstCards[0].cores = (dstCards[0].cores || 0) + take;
            else if (to.zone === "reserve") gameState[`${sc.owner}_reserve`] = (Number(gameState[`${sc.owner}_reserve`]) || 0) + take;
            else if (to.zone === "trash_core") gameState[`${sc.owner}_trash_core`] = (Number(gameState[`${sc.owner}_trash_core`]) || 0) + take;
            if (sc.zone?.startsWith("field-") && (typeof getDisplayedCardCoreCount === "function" ? getDisplayedCardCoreCount(sc) : sc.cores) <= 0) {
              ctx.lastVanishedCount++;
              ctx.vanishedTarget = true;
              moveCardToZone(sc.id, `zone-trash-${sc.owner}`);
            }
          }
          if (gameOnceKey && movedTotal > 0) {
            gameState.usedEffectsGame = gameState.usedEffectsGame || {};
            gameState.usedEffectsGame[gameOnceKey] = 1;
          }
          ctx.lastMovedCores = movedTotal;
          if (node.saveAs && movedTotal > 0) ctx.vars[node.saveAs] = true;
          updateAllUI(); updateRoomState();
          return { ok: movedTotal > 0, amount: movedTotal };
        }
        if ((ctx.isRootClick || ctx.invokedFromEffect) && from.query && !srcCards.length && !window.__bsSandboxSilent) {
          showNotice("目前場上沒有符合此效果條件的移除 Core 目標。");
        }
        return { ok: false };
      }

      case "SET_CARD_STATE": {
        const isExhaustAct = node.state === "exhaust" || node.state === "heavy_exhaust";
        const bypassExProtect = Boolean(
          ctx.__activeUnpreventable?.active ||
          node.ignoreArmor || node.cannotBePrevented ||
          (node.cannotPreventCond && evalCondition(node.cannotPreventCond, ctx))
        );
        const exhaustQueryCtx = (isExhaustAct && bypassExProtect)
          ? { ...ctx, __activeUnpreventable: { active: true, mode: "all", effectTag: "exhaust", exceptSources: [] } }
          : ctx;
        let cands = evalQuery(node.query, exhaustQueryCtx);
        if (isExhaustAct && cands.length && !bypassExProtect) {
          const beforeExImm = cands.length;
          cands = cands.filter(c => !(c.owner !== ctx.owner && window.isCardProtectedFromSourceEffect(c, ctx, "exhaust")));
          if (beforeExImm > 0 && cands.length === 0) {
            if (!window.__bsSandboxSilent) showNotice("🛡️ 對手場上常時效果生效：目標不受此疲勞效果影響！");
            return { ok: false };
          }
        }
        const maxN = resolveDynamicCount(node.query, ctx);
        const picked = await promptCardPicker(cands, { title: node.text || "選擇狀態變更目標", max: maxN, all: Boolean(node.query?.all), upTo: Boolean(node.query?.upTo), autoSingle: Boolean(node.query?.card === "$self" || node.query?.selfOnly), optional: node.optional });
        if (!picked.length) return { ok: false };
        for (const c of picked) {
          const prevRot = (Number(c.rotation) || 0) % 360;
          if (node.state === "exhaust") c.rotation = 90;
          else if (node.state === "heavy_exhaust") c.rotation = 180;
          else if (node.state === "refresh") c.rotation = 0;
          const nowRot = (Number(c.rotation) || 0) % 360;
          if (!isSyncing && prevRot === 0 && nowRot > 0) {
            BSGameBus.emitAfter("AFTER_CARD_EXHAUSTED", { cardId: c.id, owner: c.owner, byEffect: true, byOwner: ctx.owner, sourceCardId: ctx.sourceCard?.id || null });
          } else if (!isSyncing && prevRot > 0 && nowRot === 0) {
            BSGameBus.emitAfter("AFTER_CARD_REFRESHED", { cardId: c.id, owner: c.owner, byEffect: true, byOwner: ctx.owner, sourceCardId: ctx.sourceCard?.id || null });
          }
          else if (node.state === "detach_and_flip") {
            if (c.braveHostId) {
              if (typeof detachBraveCard === "function") detachBraveCard(c.id);
              else { c.braveHostId = null; c.braveSlot = null; }
              if ((c.cores || 0) === 0 && (Number(gameState[`${c.owner}_reserve`]) || 0) > 0) {
                gameState[`${c.owner}_reserve`] -= 1;
                c.cores = 1;
              }
            }
            const beforeNumD = String(c.catalogNumber || "");
            if (typeof turnCard === "function" && typeof turnTarget === "function" && turnTarget(c)) {
              turnCard(c.id);
            } else {
              const mDF = beforeNumD.match(/^(.+)\(([AB])\)$/i);
              if (mDF) {
                const nextNumD = `${mDF[1]}(${mDF[2].toUpperCase() === "A" ? "B" : "A"})`;
                const nextCatD = window.catalogByNumber?.get(nextNumD);
                c.catalogNumber = nextNumD;
                if (nextCatD?.image) { c.imgBase64 = nextCatD.image; cardImageCache[c.id] = nextCatD.image; }
                delete cardHighResCache[c.id];
                applyTenseiAutoCountBonus(c, beforeNumD, nextNumD);
              }
            }
            if (ctx.eventResult) ctx.eventResult.stayOnField = true;
          }
          else if (node.state === "flip_turn") {
            const beforeNum = String(c.catalogNumber || "");
            if (typeof turnCard === "function" && typeof turnTarget === "function" && turnTarget(c)) {
              turnCard(c.id);
            } else {
              const mTurnF = beforeNum.match(/^(.+)\(([AB])\)$/i);
              if (mTurnF) {
                const nf = mTurnF[2].toUpperCase() === "A" ? "B" : "A";
                const nextNum = `${mTurnF[1]}(${nf})`;
                const nextCat = window.catalogByNumber?.get(nextNum);
                c.catalogNumber = nextNum;
                if (nextCat?.image) { c.imgBase64 = nextCat.image; cardImageCache[c.id] = nextCat.image; }
                delete cardHighResCache[c.id];
                applyTenseiAutoCountBonus(c, beforeNum, nextNum);
              } else {
                const mTurnU = beforeNum.match(/^(.+)_([AB])$/i);
                if (mTurnU) {
                  const nf = mTurnU[2].toUpperCase() === "A" ? "B" : "A";
                  const nextNum = `${mTurnU[1]}_${nf}`;
                  const nextCat = window.catalogByNumber?.get(nextNum);
                  if (nextCat) {
                    c.catalogNumber = nextNum;
                    if (nextCat.image) { c.imgBase64 = nextCat.image; cardImageCache[c.id] = nextCat.image; }
                    delete cardHighResCache[c.id];
                  }
                }
              }
            }
            if (ctx.eventResult) ctx.eventResult.stayOnField = true;
          }
          else if (node.state === "zero_turn" || node.state === "revert_turn") {
            const curNum = String(c.catalogNumber || "");
            const mTurn = curNum.match(/^(.+)\(([AB])\)$/i);
            if (mTurn) {
              const curFace = mTurn[2].toUpperCase();
              const nextFace = node.state === "revert_turn" ? "A" : (curFace === "A" ? "B" : "A");
              if (nextFace !== curFace) {
                const nextNum = `${mTurn[1]}(${nextFace})`;
                const nextCat = window.catalogByNumber?.get(nextNum);
                const nextImg = (typeof turnImageKey === "function" && cardImageCache[turnImageKey(c.owner, nextNum)]) || nextCat?.image || c.imgBase64;
                c.catalogNumber = nextNum;
                if (nextImg) { c.imgBase64 = nextImg; cardImageCache[c.id] = nextImg; }
                delete cardHighResCache[c.id];
              }
            }
          }
          const el = document.getElementById(c.id);
          if (el) applyCardVisualState(c, el);
        }
        updateAllUI(); updateRoomState();
        return { ok: true, cards: picked };
      }

      case "MODIFY_COUNTER": {
        const ow = node.owner === "opponent" ? oppOf(ctx.owner) : ctx.owner;
        const statKey = `${ow}_${node.stat || "count"}`;
        const delta = Number(node.delta || 0);
        if (node.maxCap != null && delta > 0) {
          const cur = Number(gameState[statKey]) || 0;
          const next = Math.min(Number(node.maxCap), cur + delta);
          if (next > cur) updateCounter(statKey, next - cur);
        } else {
          updateCounter(statKey, delta);
        }
        if (subKey) {
          gameState.usedEffectsTurn = gameState.usedEffectsTurn || {};
          gameState.usedEffectsTurn[subKey] = (Number(gameState.usedEffectsTurn[subKey]) || 0) + 1;
        }
        if (gameOnceKey) {
          gameState.usedEffectsGame = gameState.usedEffectsGame || {};
          gameState.usedEffectsGame[gameOnceKey] = 1;
        }
        return { ok: true };
      }

      case "ATTACH_CARD": {
        if (node.mode === "brave_self_to_advent_host") {
          const selfC = ctx.sourceCard;
          const hostC = selfC?.adventHostId ? gameState.cards[selfC.adventHostId] : null;
          if (!selfC || !hostC) return { ok: false };
          delete selfC.adventHostId;
          delete selfC.adventOrder;
          selfC.braveHostId = hostC.id;
          selfC.braveOrder = (typeof braveChildren === "function" ? Math.max(0, ...braveChildren(hostC).map(b => b.braveOrder || 0)) : 0) + 1;
          selfC.zone = hostC.zone;
          selfC.rotation = 0;
          selfC.isSoulState = false;
          updateAllUI(); updateRoomState();
          return { ok: true, cards: [selfC], host: hostC };
        }
        const cands = evalQuery(node.query, ctx);
        const picked = await promptCardPicker(cands, { title: node.text || "選擇附加卡牌", max: 1, optional: node.optional });
        if (!picked.length || !ctx.sourceCard) return { ok: false };
        const src = picked[0];
        if (node.mode === "add_advent_source") {
          const targetHost = ctx.sourceCard.braveHostId
            ? (gameState.cards[ctx.sourceCard.braveHostId] || ctx.sourceCard)
            : (ctx.sourceCard.adventHostId ? (gameState.cards[ctx.sourceCard.adventHostId] || ctx.sourceCard) : ctx.sourceCard);
          if (src.id === targetHost.id) return { ok: false };
          if ((src.cores || 0) > 0) { targetHost.cores = (targetHost.cores || 0) + src.cores; src.cores = 0; }
          if (gameState.soulCoreLocation?.[src.owner] === src.id) gameState.soulCoreLocation[src.owner] = targetHost.id;
          delete src.braveHostId;
          delete src.braveOrder;
          src.isSoulState = false;
          src.zone = targetHost.zone;
          src.adventHostId = targetHost.id;
          src.adventOrder = Date.now();
          updateAllUI(); updateRoomState();
          return { ok: true, cards: picked, host: targetHost };
        }
        if (node.mode === "contract_advent" || node.mode === "free_advent_onto_self") {
          const targets = node.mode === "free_advent_onto_self"
            ? [ctx.sourceCard]
            : evalQuery({ owner: "self", zones: ["field"], types: ["spirit"] }, ctx);
          const hostPicked = await promptCardPicker(targets, { title: "選擇煌臨目標 Spirit", max: 1, optional: true });
          if (!hostPicked.length) return { ok: false };
          const host = hostPicked[0];
          src.zone = host.zone; src.x = host.x; src.y = host.y; src.rx = host.rx; src.ry = host.ry;
          src.cores = (host.cores || 0) + (src.cores || 0); host.cores = 0;
          host.adventHostId = src.id; host.adventOrder = Date.now();
          updateAllUI(); updateRoomState();
          BSGameBus.emitAfter("AFTER_ADVENT", { cardId: src.id, owner: src.owner });
          return { ok: true, cards: [src] };
        }
        return { ok: false };
      }

      case "ADD_MODIFIER": {
        if (node.scope === "event") {
          Object.assign(ctx.eventResult, node.modifier || {});
          return { ok: true };
        }
        const modCopy = { ...(node.modifier || {}) };
        if (modCopy.symbolDeltaExpr) {
          modCopy.symbolDelta = evalExpr(modCopy.symbolDeltaExpr, ctx);
          delete modCopy.symbolDeltaExpr;
        }
        if (modCopy.gainColorFrom) {
          const refCard = modCopy.gainColorFrom === "$ctx.moved[0]" ? ctx.vars.moved?.[0] : null;
          if (refCard) {
            modCopy.addColors = BSComputedState.getEffectiveCard(refCard).colors || [];
          }
          delete modCopy.gainColorFrom;
        }
        if (modCopy.inheritStatsFromQuery) {
          const srcPicked = await promptCardPicker(evalQuery(modCopy.inheritStatsFromQuery, ctx), { title: "選擇繼承 BP 與標誌的疲勞 Spirit", max: 1, optional: true });
          if (!srcPicked.length) return { ok: false };
          const st = BSComputedState.getEffectiveCard(srcPicked[0]);
          modCopy.bpDelta = st.bp;
          modCopy.symbolDelta = st.symbols;
          delete modCopy.inheritStatsFromQuery;
        }
        const targets = node.targetQuery
          ? await promptCardPicker(evalQuery(node.targetQuery, ctx), { title: node.text || "選擇效果施加對象", max: resolveDynamicCount(node.targetQuery, ctx), all: Boolean(node.targetQuery.all), autoSingle: Boolean(node.targetQuery.card === "$self" || node.targetQuery.selfOnly), optional: node.optional })
          : [];
        if (targets.length) {
          ctx.vars = ctx.vars || {};
          ctx.vars.__prevTargets = targets;
          if (node.saveAs) ctx.vars[node.saveAs] = targets;
          const isOwnEndStepNow = (gameState.currentPhase === "END" && (gameState.activeTurnPlayer || "p1") === ctx.owner);
          const curTurnNum = parseInt(gameState.turnCount, 10) || 1;
          targets.forEach(t => getBs5Modifiers().push({ id: "m_" + Date.now() + Math.random(), scope: node.scope || "turn", owner: t.owner, sourceOwner: ctx.owner, createdTurn: curTurnNum, createdAtEndStep: isOwnEndStepNow, targetCardId: t.id, modifier: modCopy, sourceName: lookupCatalog(ctx.sourceCard)?.name || "" }));
        } else if (!node.targetQuery) {
          const isSelfCardMod = Boolean(modCopy.colorless || modCopy.addColors);
          const SELF_GLOBAL_KEYS = [
            "maxLifeLossPerAttack", "immuneLifeLossBelowCost", "lifeGuardExceptCost3to6", "lifeGuardLowCore",
            "ownFamilyCostEqualsLife", "ownHandCostDelta", "sagittNovaClashBurn", "triggerOnBlockEffectsOnAttack",
            "destroyBpBonus", "noLeaveFieldReplace", "ignoreWhiteProtection", "noDeckMill", "doubleBlockRequired",
            "suppressEnemyDrawNexus", "unpreventable", "designatedAttack", "extraDrawDiscardOne", "godCoresProtected", "cost5AttackBurnOne",
            "coreRemoveBonus", "lifeCannotHitZeroByEffect", "freePlayColors", "zeroGodSymbols"
          ];
          const isSelfLifeLock = Boolean(modCopy.opponentLifeLocked && /(?:自己|己方)(?:的)?生命值/.test(String(node.text || "")));
          const affectsSelf = isSelfCardMod || isSelfLifeLock || SELF_GLOBAL_KEYS.some(k => modCopy[k] != null && modCopy[k] !== false);
          const targetPlayer = affectsSelf ? ctx.owner : oppOf(ctx.owner);
          const srcTitle = lookupCatalog(ctx.sourceCard)?.name || "界放效果";
          getBs5Modifiers().push({
            id: "m_" + Date.now() + Math.random(),
            scope: node.scope || "turn",
            owner: targetPlayer,
            sourceOwner: ctx.owner,
            createdTurn: parseInt(gameState.turnCount, 10) || 1,
            createdAtEndStep: (gameState.currentPhase === "END" && (gameState.activeTurnPlayer || "p1") === ctx.owner),
            targetCardId: isSelfCardMod ? (ctx.sourceCard?.id || null) : null,
            modifier: modCopy,
            sourceName: srcTitle
          });
          if (modCopy.lockEnemyOpenhandCosts || modCopy.lockCardUseByZoneProp) {
            const lk = modCopy.lockCardUseByZoneProp || { zone: "openhand", zoneOwner: "self", prop: "cost" };
            const lkZonePre = { openhand: "zone-openhand-", trash: "zone-trash-", field: "field-", god: "zone-god-", exclude: "zone-exclude-", hand: "hand-" }[lk.zone || "openhand"] || "zone-openhand-";
            const lkOwner = lk.zoneOwner === "opponent" ? ctx.owner : targetPlayer;
            const ohCards = Object.values(gameState.cards).filter(c => c.owner === lkOwner && c.zone === `${lkZonePre}${lkOwner}`);
            const lockedSet = new Set();
            ohCards.forEach(c => {
              const d = lookupCatalog(c);
              if (d && d.cost != null && d.cost !== "" && !Number.isNaN(Number(d.cost))) lockedSet.add(Number(d.cost));
            });
            const sortedCosts = [...lockedSet].sort((a, b) => a - b);
            const scopeLbl = (node.scope || "battle") === "battle" ? "本次戰鬥期間" : "本回合期間";
            if (sortedCosts.length) {
              showNotice(`🚫 封鎖生效（${srcTitle}）：${scopeLbl}，${targetPlayer.toUpperCase()} 不可使用 Cost ${sortedCosts.join("、")} 的卡牌！`);
            } else {
              showNotice(`🚫 封鎖生效（${srcTitle}）：${scopeLbl}，${targetPlayer.toUpperCase()} 不可使用與手元區相同 Cost 的卡牌（目前手元區無卡）！`);
            }
            if (typeof window.syncBattleLockUI === "function") window.syncBattleLockUI();
          } else {
            if (!window.__bsSandboxSilent) {
              const scopeLbl = (node.scope === "until_next_own_end" || node.scope === "next_turn") ? "直到下一個自己的結束階段為止" : (node.scope === "permanent" ? "常駐" : (node.scope === "battle" ? "這次戰鬥期間" : "這個回合期間"));
              if (modCopy.maxLifeLossPerAttack != null) {
                showNotice(`🛡️ 效果生效（${srcTitle}）：${scopeLbl}，${targetPlayer.toUpperCase()} 生命值不會因對手攻擊減少超過 ${modCopy.maxLifeLossPerAttack} 點！`);
              } else if (modCopy.coreRemoveBonus) {
                showNotice(`⚡ 效果生效（${srcTitle}）：${scopeLbl}，${targetPlayer.toUpperCase()} 移除對手 Core 數量 +${modCopy.coreRemoveBonus}！`);
              } else if (modCopy.enemyLvCostDelta) {
                showNotice(`🔺 效果生效（${srcTitle}）：${scopeLbl}，${targetPlayer.toUpperCase()} 維持 Lv Cost +${modCopy.enemyLvCostDelta}！`);
              } else if (modCopy.noBurst) {
                showNotice(`🚫 效果生效（${srcTitle}）：${scopeLbl}，${targetPlayer.toUpperCase()} 不可發動爆裂！`);
              }
            }
            if (typeof window.syncBattleLockUI === "function") window.syncBattleLockUI();
          }
        }
        ctx.lastZeroBpRemoved = await BSComputedState.checkZeroBpStateBasedAction();
        updateAllUI(); updateRoomState();
        return { ok: true };
      }

      case "ACTIVATE_BURST": {
        const bursts = evalQuery({ owner: "self", zones: ["burst"], families: node.query?.families, hasSoulBurst: Boolean(node.query?.hasSoulBurst) }, ctx);
        const picked = await promptCardPicker(bursts, { title: "選擇要立即發動的爆裂", max: 1, optional: node.optional, forceTray: true });
        if (!picked.length) return { ok: false };
        if (typeof window.activateReadyBurstCard === "function") {
          window.activateReadyBurstCard(picked[0].id, { syncTrigger: true, bypassCondition: true });
        }
        return { ok: true, cards: picked };
      }

      case "INVOKE_CARD_EFFECT": {
        let targetCard = null;
        if (node.source === "self") targetCard = ctx.sourceCard;
        else if (node.source === "$ctx.copiedSrc[0]") targetCard = ctx.vars.copiedSrc?.[0];
        else if (node.sourceQuery) {
          const picked = await promptCardPicker(evalQuery(node.sourceQuery, ctx), { title: "選擇要借用效果的卡牌", max: 1, optional: node.optional, forceTray: true });
          targetCard = picked[0];
        }
        if (!targetCard) return { ok: false };
        const targetCat = lookupCatalog(targetCard);
        const targetName = targetCat?.name || targetCard.catalogNumber || targetCard.id;
        let allEffs = BSRuleCompiler.getEffectsForCard(targetCard).filter(e => e.kind === "TRIGGERED");
        const filterByTrig = (list) => {
          if (!node.trigger) return list;
          if (node.trigger === "GRAN_RELEASE") return list.filter(e => /界放/.test(e.header || "") || JSON.stringify(e.script || "").includes('"GRAN_RELEASE"') || e.events?.includes("ON_BURST"));
          return list.filter(e => Array.isArray(e.events) && e.events.includes(node.trigger));
        };
        let matchedList = filterByTrig(allEffs);
        if (!matchedList.length && targetCat?.effect) {
          const compiledFallback = BSRuleCompiler.compileCard(targetCat).filter(e => e.kind === "TRIGGERED");
          matchedList = filterByTrig(compiledFallback);
        }
        if (!matchedList.length) {
          if (!window.__bsSandboxSilent) {
            const trigLbl = node.trigger === "AFTER_SUMMON" ? "『召喚時』" : (node.trigger === "AFTER_ATTACK_DECLARE" ? "『攻擊時』" : "");
            showNotice(`⚠️「${targetName}」沒有可借用的${trigLbl}效果。`);
          }
          return { ok: false };
        }
        if (matchedList.length > 1) {
          const choiceNode = {
            type: "CHOOSE",
            text: `選擇要借用「${targetName}」發動的 1 個效果`,
            options: matchedList.map(ef => ({ ...ef.script, text: `${ef.header || "效果"}：${ef.script?.text || ""}` }))
          };
          const execSourceMulti = (targetCard.zone?.startsWith("field-") || targetCard.zone?.startsWith("zone-god-")) ? targetCard : ctx.sourceCard;
          return executeAstNode(choiceNode, {
            ...ctx,
            sourceCard: execSourceMulti,
            copiedCard: targetCard,
            asColorless: Boolean(node.asColorless || ctx.asColorless),
            invokedFromEffect: true,
            isRootClick: true
          });
        }
        if (!window.__bsSandboxSilent) {
          showNotice(`✨ 借用並發動「${targetName}」的${node.asColorless ? "無色" : ""}效果！`);
        }
        const execSource = (targetCard.zone?.startsWith("field-") || targetCard.zone?.startsWith("zone-god-")) ? targetCard : ctx.sourceCard;
        const invokedFromTrash = Boolean(ctx.payload?.fromTrash || targetCard.zone?.startsWith("zone-trash-"));
        return executeAstNode(matchedList[0].script, {
          ...ctx,
          sourceCard: execSource,
          copiedCard: targetCard,
          payload: { ...(ctx.payload || {}), fromTrash: invokedFromTrash },
          asColorless: Boolean(node.asColorless || ctx.asColorless),
          invokedFromEffect: true,
          isRootClick: true
        });
      }

      case "BP_COMPARE": {
        const own = ctx.owner;
        const ownQ = node.ownQuery || { owner: "self", zones: ["field"], types: ["spirit"], count: 1 };
        const oppQ = node.oppQuery || { owner: "opponent", zones: ["field"], types: ["spirit", "ultimate"], count: 1 };
        const ownPicked = await promptCardPicker(evalQuery(ownQ, ctx), { title: node.text || "選擇己方進行 BP 比拼的卡牌", max: resolveDynamicCount(ownQ, ctx), autoSingle: Boolean(ownQ.card === "$self" || ownQ.selfOnly), optional: node.optional });
        if (!ownPicked.length) return { ok: false };
        const oppCands = evalQuery(oppQ, ctx);
        const oppPicked = await promptCardPicker(oppCands, { title: node.text || "選擇對手進行 BP 比拼的卡牌", max: resolveDynamicCount(oppQ, ctx), upTo: Boolean(oppQ.upTo), optional: node.optional });
        if (!oppPicked.length) return { ok: false };
        const myCard = ownPicked[0];
        const myBp = Number(BSComputedState.getEffectiveCard(myCard).bp || 0);
        const unprevBp = Boolean(
          ctx.__activeUnpreventable?.active || node.cannotBePrevented ||
          BSComputedState.getPlayerRestriction(own, "unpreventableBattleEffects")
        );
        const losers = [];
        let selfLost = false;
        for (const oc of oppPicked) {
          const oppBp = Number(BSComputedState.getEffectiveCard(oc).bp || 0);
          if (oppBp <= myBp) {
            const blocked = !unprevBp && BSComputedState.getEffectiveCard(oc).immuneToOppDestroy;
            if (!blocked) losers.push({ card: oc, side: oc.owner, bp: oppBp, isOpp: true });
          }
          if (myBp <= oppBp) selfLost = true;
        }
        if (selfLost && !BSComputedState.getEffectiveCard(myCard).immuneToOppDestroy) {
          losers.push({ card: myCard, side: myCard.owner, bp: myBp, isOpp: false });
        }
        const destroyEvs = [];
        const oppDestroyed = [];
        for (const l of losers) {
          moveCardToZone(l.card.id, `zone-trash-${l.side}`, { suppressDestroyEvent: true });
          destroyEvs.push({ event: "AFTER_CARD_DESTROYED", payload: { cardId: l.card.id, owner: l.side, destroyedBP: l.bp } });
          if (l.isOpp) oppDestroyed.push(l.card);
        }
        if (oppDestroyed.length) {
          destroyEvs.push({ event: "AFTER_ENEMY_DESTROYED", payload: { cardId: oppDestroyed[0].id, owner: oppOf(own), actorOwner: own, destroyedType: "spirit", sourceCardId: ctx.sourceCard?.id || myCard.id, destroyedBP: Math.max(...oppDestroyed.map(x => Number(BSComputedState.getEffectiveCard(x).bp || 0))), destroyedCount: oppDestroyed.length } });
        }
        if (destroyEvs.length && !isSyncing) BSGameBus.emitBatch(destroyEvs);
        ctx.vars = ctx.vars || {};
        ctx.vars.destroyed = oppDestroyed;
        updateAllUI(); updateRoomState();
        return { ok: true, destroyed: oppDestroyed, selfDestroyed: selfLost };
      }
      case "MANUAL_REMIND": {
        if (typeof window.getManualFallbackEnabled === "function" && window.getManualFallbackEnabled()) {
          if (typeof window.dispatchManualFallbackReminder === "function") {
            window.dispatchManualFallbackReminder(ctx.sourceCard, "手動結算節點 (MANUAL_REMIND)", node.message || node.text || "", ctx.payload?.eventName || "");
          }
          return { ok: true, reminded: true };
        }
        return { ok: true, skipped: true };
      }

      case "CONTROL_FLOW_PHASE": {
        if (node.action === "end_battle_now") {
          const atkId = gameState.activeBattle?.attackerId || null;
          const blkId = gameState.activeBattle?.blockerId || null;
          if (typeof window.cancelActiveBattle === "function") window.cancelActiveBattle();
          else { gameState.activeBattle = null; updateAllUI(); updateRoomState(); }
          if (atkId || blkId) handleBattleEndCleanup(atkId, blkId);
          showNotice("⚡ 效果發動：即時完結本次戰鬥！");
          return { ok: true };
        }
        if (node.action === "end_attack_step") {
          if (BSComputedState.getPlayerRestriction(ctx.owner, "noEndAttackStep")) {
            showNotice("🚫 受到效果影響：不可用效果結束攻擊階段！");
            return { ok: false };
          }
          if (typeof window.setGamePhase === "function") window.setGamePhase("END");
          return { ok: true };
        }
        if (node.action === "end_attack_step_after_battle") {
          getBs5Modifiers().push({ id: "m_endatk_" + Date.now(), scope: "battle", owner: ctx.owner, modifier: { endAttackStepAfterBattle: true }, sourceName: lookupCatalog(ctx.sourceCard)?.name || "" });
          return { ok: true };
        }
        if (node.action === "skip_next_opponent_turn") {
          gameState.__bs5SkipNextTurnFor = oppOf(ctx.owner);
          showNotice(`⏭️ 已預約跳過 ${oppOf(ctx.owner).toUpperCase()} 的下一個回合！`);
          updateRoomState();
          return { ok: true };
        }
        if (node.action === "end_turn_now") {
          if (BSComputedState.getPlayerRestriction(gameState.activeTurnPlayer || ctx.owner, "noEndTurn")) {
            if (!window.__bsSandboxSilent) showNotice("🚫 受到效果影響：目前不可結束回合！");
            return { ok: false };
          }
          if (gameState.activeBattle) {
            if (typeof window.cancelActiveBattle === "function") window.cancelActiveBattle();
            else gameState.activeBattle = null;
          }
          if (!window.__bsSandboxSilent) showNotice("⏭️ 效果發動：即時完結這個回合！");
          if (typeof window.endTurnPhase === "function") window.endTurnPhase();
          else {
            gameState.activeTurnPlayer = oppOf(gameState.activeTurnPlayer || ctx.owner);
            gameState.currentPhase = "START";
            updateAllUI(); updateRoomState();
          }
          return { ok: true };
        }
        return { ok: false };
      }

      case "REORDER_CARDS": {
        const who = node.owner === "opponent" ? oppOf(ctx.owner) : ctx.owner;
        const deckKey = `${who}Deck`;
        const deckIds = gameState[deckKey];
        if (!Array.isArray(deckIds) || !deckIds.length) return { ok: false, cards: [] };
        const hasCountExpr = node.countExpr != null && String(node.countExpr).trim() !== "";
        const rawCnt = hasCountExpr ? evalExpr(node.countExpr, ctx) : Number(node.count ?? 3);
        const takeN = Math.max(1, Math.min(20, Math.min(deckIds.length, Math.floor(Number(rawCnt) || 1))));
        const fromBottom = node.position === "bottom";
        const slicedIds = fromBottom ? deckIds.slice(-takeN) : deckIds.slice(0, takeN);
        const peekCards = slicedIds.map(id => gameState.cards[id]).filter(Boolean);
        if (!peekCards.length) return { ok: false, cards: [] };

        let targetDest = node.dest || (node.allowBottom ? "top_or_bottom" : (fromBottom ? "bottom" : "top"));
        let ordered = [...peekCards];
        if (window.__bsSelfTestAutoPick) {
          if (targetDest === "top_or_bottom") targetDest = window.__bsSelfTestReorderDest || "top";
          if (window.__bsSelfTestReorderReverse) ordered = [...peekCards].reverse();
        } else if (targetDest === "top_or_bottom") {
          const ordRes = await promptReturnDeckOrder(peekCards, "top_or_bottom");
          targetDest = ordRes?.dest || "top";
          ordered = Array.isArray(ordRes?.order) && ordRes.order.length ? ordRes.order : [...peekCards];
        } else if (peekCards.length >= 2) {
          const ordRes = await promptReturnDeckOrder(peekCards, targetDest === "bottom" ? "bottom" : "top");
          ordered = Array.isArray(ordRes) && ordRes.length ? ordRes : [...peekCards];
        }

        const pickedSet = new Set(slicedIds);
        const remaining = deckIds.filter(id => !pickedSet.has(id));
        const orderedIds = ordered.map(c => c.id);
        if (targetDest === "bottom") {
          gameState[deckKey] = [...remaining, ...orderedIds];
        } else {
          gameState[deckKey] = [...orderedIds, ...remaining];
        }
        ordered.forEach(c => {
          c.zone = `deck-${who}`;
          c.isFaceDown = false;
          c.rotation = 0;
        });
        if (node.saveAs) ctx.vars[node.saveAs] = ordered;
        updateAllUI();
        updateRoomState();
        if (!window.__bsSandboxSilent) {
          showNotice(`🔀 已重新排列 ${who.toUpperCase()} 牌組 ${ordered.length} 張卡牌並放回牌組${targetDest === "bottom" ? "底" : "頂"}！`);
        }
        return { ok: true, cards: ordered, dest: targetDest };
      }

      case "GRAN_RELEASE": {
        const own = ctx.owner;
        const amt = Math.max(1, node.amountExpr ? evalExpr(node.amountExpr, ctx) : Number(node.amount || 1));
        const gq = { ...(node.godQuery || {}), owner: "self", zones: ["god"] };
        if (node.godName) {
          const gnArr = Array.isArray(node.godName) ? node.godName : [node.godName];
          gq.nameIncludes = [...new Set([...(Array.isArray(gq.nameIncludes) ? gq.nameIncludes : []), ...gnArr.filter(Boolean)])];
        }
        if (!Array.isArray(gq.types) || !gq.types.length) gq.types = ["god", "nexus"];
        const cands = evalQuery(gq, ctx).filter(c => Number(c.cores || 0) >= amt);
        if (!cands.length) {
          if (!window.__bsSandboxSilent) showNotice(`⚠️ 己方符合條件的創界神 Nexus Core 不足 ${amt} 個，無法發動【界放:${amt}】追加效果。`);
          return { ok: false, reason: "insufficient_god_cores" };
        }
        let chosenGod = null;
        if (window.__bsSelfTestAutoPick) {
          chosenGod = cands[0];
        } else if (cands.length === 1) {
          const gName = lookupCatalog(cands[0])?.name || cands[0].catalogNumber || "創界神";
          const ok = await askOptionalNodeConfirm(
            ctx.sourceCard,
            `【界放：${amt}】是否將自己「${gName}」上的 ${amt} 個 Core 移至本卡，以發動界放追加效果？`,
            `✨ 支付 ${amt} Core 發動界放`,
            "不移動 Core（不發動追加）"
          );
          if (!ok) return { ok: false, reason: "declined" };
          chosenGod = cands[0];
        } else {
          const picked = await promptCardPicker(cands, {
            title: `【界放：${amt}】請選擇要支付 ${amt} 個 Core 的己方創界神 Nexus`,
            max: 1,
            autoSingle: false,
            optional: true
          });
          if (!picked.length) return { ok: false, reason: "declined" };
          chosenGod = picked[0];
        }
        if (Number(chosenGod.cores || 0) < amt) return { ok: false, reason: "insufficient_god_cores" };
        chosenGod.cores = Number(chosenGod.cores || 0) - amt;
        if (ctx.sourceCard) {
          ctx.sourceCard.cores = Number(ctx.sourceCard.cores || 0) + amt;
        }
        if (!window.__bsSandboxSilent) {
          triggerCardCoreFlash(chosenGod.id, -amt);
          if (ctx.sourceCard) {
            triggerCardCoreFlash(ctx.sourceCard.id, amt);
            const gEl = document.getElementById(chosenGod.id);
            const sEl = document.getElementById(ctx.sourceCard.id);
            if (gEl && sEl) playCoreTransferAnimation(gEl, sEl, `✨ 界放:${amt}`, "cost", amt);
          }
        }
        ctx.lastMovedCores = amt;
        ctx.vars = ctx.vars || {};
        ctx.vars.granReleased = [chosenGod];
        updateAllUI(); updateRoomState();
        if (node.then) {
          const thenRes = await executeAstNode(node.then, ctx);
          return { ok: true, amount: amt, godCard: chosenGod, thenResult: thenRes };
        }
        return { ok: true, amount: amt, godCard: chosenGod };
      }

      case "MOVE_SOUL_CORE": {
        const ow = node.owner === "opponent" ? oppOf(ctx.owner) : ctx.owner;
        const curLoc = gameState.soulCoreLocation?.[ow] || "reserve";
        const allowedFrom = Array.isArray(node.fromZones) && node.fromZones.length ? node.fromZones : ["reserve", "trash", "count", "life"];
        const srcHostCard = curLoc && gameState.cards[curLoc] ? gameState.cards[curLoc] : null;
        const isOnField = Boolean(srcHostCard && srcHostCard.zone?.startsWith("field-"));
        const isOnSelf = Boolean(ctx.sourceCard && curLoc === ctx.sourceCard.id);
        const fromOk = allowedFrom.includes(curLoc) || (allowedFrom.includes("field") && isOnField) || (allowedFrom.includes("self") && isOnSelf);
        if (!fromOk) return { ok: false };
        const dest = node.toZone === "self" ? (ctx.sourceCard?.id || "reserve") : (node.toZone || "count");
        if (typeof setSoulCoreLocation === "function") setSoulCoreLocation(ow, dest);
        else { gameState.soulCoreLocation[ow] = dest; updateAllUI(); updateRoomState(); }
        if (dest === "trash") {
          if (srcHostCard && isOnField) {
            const curDisp = typeof getDisplayedCardCoreCount === "function" ? getDisplayedCardCoreCount(srcHostCard) : (Number(srcHostCard.cores) || 0);
            const lv1Req = Number(BSComputedState.getEffectiveCard(srcHostCard).lv1Cost ?? 1);
            if (lv1Req > 0 && curDisp < lv1Req) {
              moveCardToZone(srcHostCard.id, `zone-trash-${srcHostCard.owner}`, { suppressDestroyEvent: true });
            }
          }
          if (!isSyncing) {
            BSGameBus.emitAfter("AFTER_OWN_SOUL_CORE_TO_TRASH", { owner: ow, cardId: srcHostCard?.id || ctx.sourceCard?.id || null, sourceCardId: ctx.sourceCard?.id || srcHostCard?.id || null, fromField: isOnField });
          }
        }
        return { ok: true, from: curLoc, to: dest };
      }

      case "CHANGE_SWAP": {
        const src = ctx.sourceCard;
        if (!src) return { ok: false };
        const own = ctx.owner;
        const cands = evalQuery(node.targetQuery || { owner: "self", zones: ["field"], types: ["spirit"] }, ctx)
          .filter(c => !BSComputedState.getEffectiveCard(c).cannotSwapByOwnEffect);
        const picked = await promptCardPicker(cands, { title: node.text || "選擇【變換】替換的場上 Spirit", max: 1, optional: node.optional !== false });
        if (!picked.length) return { ok: false };
        const oldC = picked[0];
        const savedX = oldC.x, savedY = oldC.y, savedRx = oldC.rx, savedRy = oldC.ry;
        const savedCores = Number(oldC.cores || 0);
        const hadSoul = gameState.soulCoreLocation?.[own] === oldC.id;
        const prevBypass = window.__bsBypassPlayPayment;
        window.__bsBypassPlayPayment = true;
        try {
          oldC.cores = 0;
          if (hadSoul) gameState.soulCoreLocation[own] = src.id;
          const oldDest = node.oldToZone === "trash" ? `zone-trash-${own}` : `hand-${own}`;
          moveCardToZone(oldC.id, oldDest);
          moveCardToZone(src.id, `field-${own}`, { x: savedX, y: savedY, rx: savedRx, ry: savedRy });
          src.cores = (src.cores || 0) + savedCores;
          src.rotation = node.refreshNew === false ? (oldC.rotation || 0) : 0;
          if (gameState.activeBattle?.attackerId === oldC.id) gameState.activeBattle.attackerId = src.id;
          if (gameState.activeBattle?.blockerId === oldC.id) gameState.activeBattle.blockerId = src.id;
          const el = document.getElementById(src.id);
          if (el) applyCardVisualState(src, el);
        } finally {
          window.__bsBypassPlayPayment = prevBypass;
        }
        updateAllUI(); updateRoomState();
        if (!window.__bsSandboxSilent) showNotice(`⚡【變換】已以回復狀態替換為「${lookupCatalog(src)?.name || src.catalogNumber}」！`);
        return { ok: true, cards: [src], swappedOut: oldC };
      }

      default:
        return { ok: false };
    }
  }

  window.checkMilledSelfRecovery = async function (milledCards, actorOwner, sourceCard, opts = {}) {
    if (!Array.isArray(milledCards) || !milledCards.length || isSyncing) return [];
    const sEff = sourceCard ? BSComputedState.getEffectiveCard(sourceCard) : null;
    const sName = norm(sEff?.cat?.name || "");
    const isOracle = Boolean(opts?.isOracle);
    const eligible = [];
    for (const c of milledCards) {
      if (!c || c.zone !== `zone-trash-${c.owner}`) continue;
      const isByOpponent = Boolean(actorOwner && c.owner !== actorOwner);
      const cat = lookupCatalog(c);
      if (!cat) continue;
      const astMillEf = BSRuleCompiler.getEffectsForCard(c).find(e => {
        if (e.kind !== "TRIGGERED" || !Array.isArray(e.events) || !e.events.includes("ON_MILLED_FROM_DECK")) return false;
        const mb = String(e.milledBy || "any");
        if (mb === "opponent" && !isByOpponent) return false;
        if (mb === "self" && isByOpponent) return false;
        if (mb === "self_oracle" && (isByOpponent || !isOracle)) return false;
        if (e.milledByColor) {
          if (!sEff) return false;
          const reqCol = COLOR_MAP[e.milledByColor] || e.milledByColor;
          if (!sEff.colors.includes(reqCol)) return false;
        }
        if (e.milledByType) {
          const reqTypes = (Array.isArray(e.milledByType) ? e.milledByType : [e.milledByType]).map(t => String(t || "").toLowerCase()).filter(Boolean);
          if (reqTypes.length && (!sEff || !reqTypes.includes(String(sEff.type || "").toLowerCase()))) return false;
        }
        if (e.milledByFamily) {
          if (!sEff) return false;
          const reqFams = Array.isArray(e.milledByFamily) ? e.milledByFamily : [e.milledByFamily];
          if (reqFams.length && !reqFams.some(f => sEff.families.includes(f))) return false;
        }
        if (e.milledByName) {
          if (!sEff) return false;
          const reqNm = norm(e.milledByName);
          const allSrcNames = [sName, ...((sEff?.aliasNames || []).map(norm))].filter(Boolean);
          if (!allSrcNames.some(nm => nm.includes(reqNm))) return false;
        }
        return Boolean(e.script);
      });
      if (astMillEf) {
        eligible.push({ card: c, ef: astMillEf, isByOpponent });
        continue;
      }
      if (!cat.effect) continue;
      const txt = norm(cat.effect);
      if (isByOpponent) {
        const oppM = txt.match(/被對手「?捨棄卡組效果」?(?:捨棄|破棄)的這張(?:卡牌|卡|Spirit|Nexus|Magic|Brave)[^。\n]{0,40}?(召喚|配置|加入手牌|返回手牌|放置到手元區?)/);
        if (oppM) {
          const actTxt = oppM[1];
          const destZ = /手元/.test(actTxt) ? `zone-openhand-${c.owner}` : (/召喚|配置/.test(actTxt) ? `field-${c.owner}` : `hand-${c.owner}`);
          eligible.push({ card: c, destZ, actTxt, isByOpponent: true });
        }
        continue;
      }
      const m = txt.match(/(?:因自己|透過自己|以自己)?([^。\n]{0,70}?)從卡組[，,]?(?:公開(?:或者|或|／|\/))?(?:被)?(?:破棄|捨棄|放置[到在]?廢棄區|移至(?:了)?廢棄區)(?:了)?的這張(?:卡牌|卡|Spirit|Nexus|Magic|Brave)[^。\n]{0,25}?(加入手牌|返回手牌|放置到手元區?|召喚|配置)/);
      if (!m) continue;
      const clause = m[1] || "";
      const names = [...clause.matchAll(/「([^」]+)」/g)].map(x => x[1]).filter(Boolean);
      if (names.length && sEff) {
        if (!names.some(nm => sName.includes(nm) || sEff.families.includes(nm))) continue;
      }
      const cols = parseColorsFromText(clause);
      if (cols.length && sEff && !cols.some(col => sEff.colors.includes(col))) continue;
      const actTxt = m[2];
      const destZ = /手元/.test(actTxt) ? `zone-openhand-${c.owner}` : (/召喚|配置/.test(actTxt) ? `field-${c.owner}` : `hand-${c.owner}`);
      eligible.push({ card: c, destZ, actTxt, isByOpponent: false });
    }
    if (!eligible.length) return [];
    const picked = await promptCardPicker(eligible.map(e => e.card), {
      title: "✨ 破棄自觸發：選擇要發動／召喚／加入手牌的卡牌",
      max: eligible.length,
      upTo: true,
      optional: true,
      forceTray: true
    });
    for (const c of picked) {
      const info = eligible.find(e => e.card.id === c.id);
      if (!info) continue;
      if (info.ef?.script) {
        await executeAstNode(info.ef.script, {
          owner: c.owner,
          sourceCard: c,
          payload: { fromMilled: true, milledByOpponent: info.isByOpponent, sourceCard },
          vars: {},
          eventResult: {},
          isRootClick: true
        });
      } else if (info.destZ) {
        window.__bsBypassPlayPayment = info.destZ.startsWith("field-");
        try { moveCardToZone(c.id, info.destZ); } finally { window.__bsBypassPlayPayment = false; }
      }
    }
    return picked;
  };

  // =========================================================================
  // LAYER 1: 統一事件匯流排 (BSGameBus) ＋ 官方 BS 待機佇列 ＋ 替換攔截
  // =========================================================================
  const standbyQueue = [];
  const standbyLeavingCards = new Map();
  let isResolvingStandby = false;
  let standbyBatchDepth = 0;
  let activeStandbyRerender = null;
  let pendingSkipNextTurnTimer = null;
  const usedGameEffects = new Set();

  window.summarizeAstNodeText = function summarizeAstNodeText(node, depth = 0) {
    if (!node || typeof node !== "object" || depth > 5) return "";
    if (typeof node.text === "string" && node.text.trim()) return node.text.trim();
    const parts = [];
    if (Array.isArray(node.nodes)) {
      node.nodes.forEach(n => { const t = summarizeAstNodeText(n, depth + 1); if (t) parts.push(t); });
    } else if (node.type === "PAY_THEN") {
      const ct = summarizeAstNodeText(node.cost, depth + 1);
      const tt = summarizeAstNodeText(node.then, depth + 1);
      if (ct) parts.push(ct);
      if (tt) parts.push(tt);
    } else if (node.type === "IF") {
      const tt = summarizeAstNodeText(node.then, depth + 1);
      const et = summarizeAstNodeText(node.else, depth + 1);
      if (tt) parts.push(tt);
      if (et) parts.push(et);
    } else if (node.type === "CHOOSE" && Array.isArray(node.options)) {
      node.options.forEach(o => { const t = summarizeAstNodeText(o, depth + 1); if (t) parts.push(t); });
    } else if (node.type === "REPEAT") {
      const bt = summarizeAstNodeText(node.body, depth + 1);
      if (bt) parts.push(bt);
    }
    return parts.join(" → ");
  };

  function getTurnUsageKey(card, ef, payload = null) {
    const nm = lookupCatalog(card)?.name || card.catalogNumber || card.id;
    if (ef.oncePerPhase) {
      const ph = gameState.currentPhase || "MAIN";
      return `${card.owner}|phase|${ph}|${card.id}|${ef.header}`;
    }
    if (ef.oncePerTurn === "target") {
      const tid = payload?.attackerId || payload?.cardId || payload?.targetCardId || "any";
      return `${card.owner}|target|${card.id}|${tid}|${ef.header}`;
    }
    if (ef.oncePerTurn === "name") return `${card.owner}|name|${nm}|${ef.header}`;
    if (ef.oncePerTurn === "card" || ef.maxUsesPerTurn) return `${card.owner}|card|${card.id}|${ef.header}`;
    return null;
  }

  window.__bsGetTurnUsageKey = getTurnUsageKey;

  const BSGameBus = {
    async emitBefore(eventName, payload) {
      if (window.isFullManualMode && window.isFullManualMode()) return {};
      const eventResult = {};
      const activeTurnSide = gameState.activeTurnPlayer || "p1";
      const scanZones = eventName === "BEFORE_MAGIC_RESOLVE" ? ["hand", "openhand", "field", "god", "burst"] : ["field", "god", "burst"];
      const leavingCard = eventName === "BEFORE_CARD_LEAVE_FIELD" && payload?.cardId ? gameState.cards[payload.cardId] : null;
      if (eventName === "BEFORE_CARD_LEAVE_FIELD" && payload?.actorOwner) {
        const noLeaveEval = evaluateNoLeaveFieldReplace({
          leavingCard,
          actorOwner: payload.actorOwner,
          sourceCardId: payload.sourceCardId || null,
          destroyReason: payload.destroyReason || payload.reason || "leave",
          victimType: payload.victimType || (leavingCard ? getCardTypeKey(leavingCard, lookupCatalog(leavingCard)) : ""),
          noLeaveFieldReplace: payload.noLeaveFieldReplace || null
        });
        if (noLeaveEval.blocked) {
          return { blockedLeaveReplace: true, allowSoulState: noLeaveEval.allowSoulState };
        }
      }
      gameState.usedEffectsTurn = gameState.usedEffectsTurn || {};

      for (const c of Object.values(gameState.cards)) {
        if (c.isFaceDown || c.isSoulState) continue;
        const inMirageZone = Boolean(c.zone?.startsWith("zone-burst-") && !c.isFaceDown);
        const inZone = scanZones.some(zk => (zk === "field" && c.zone?.startsWith("field-")) || (zk === "god" && c.zone?.startsWith("zone-god-")) || (zk === "hand" && c.zone?.startsWith("hand-")) || (zk === "openhand" && c.zone?.startsWith("zone-openhand-")) || (zk === "burst" && inMirageZone));
        if (!inZone) continue;
        if (eventName === "BEFORE_MAGIC_RESOLVE" && payload.actorOwner && c.owner === payload.actorOwner) continue;
        if (eventName === "BEFORE_LIFE_REDUCE" && payload.player && c.owner !== payload.player) continue;
        if (eventName === "BEFORE_CARD_LEAVE_FIELD" && payload.owner && c.owner !== payload.owner) continue;
        const hooks = BSRuleCompiler.getEffectsForCard(c).filter(e => {
          if ((e.kind !== "REPLACEMENT" && e.kind !== "INTERRUPT") || e.event !== eventName) return false;
          const isMirEff = isMirageEffectMeta(e);
          return inMirageZone ? isMirEff : !isMirEff;
        });
        const inferReqPhase = (e) => {
          if (e.onlyPhase) return e.onlyPhase;
          const h = String(e.header || "");
          if (/『[^』]*攻擊階段』/.test(h)) return "ATTACK";
          if (/『[^』]*主要(?:階段|步驟)』/.test(h)) return "MAIN";
          if (/『[^』]*抽牌階段』/.test(h)) return "DRAW";
          if (/『[^』]*回復階段』/.test(h)) return "REFRESH";
          if (/『[^』]*Core階段』/i.test(h)) return "CORE";
          if (/『[^』]*開始階段』/.test(h)) return "START";
          if (/『[^』]*結束階段』/.test(h)) return "END";
          return null;
        };
        for (const hk of hooks) {
          if (hk.phaseOwner === "self" && c.owner !== activeTurnSide) continue;
          if (hk.phaseOwner === "opponent" && c.owner === activeTurnSide) continue;
          const hkReqPhase = inferReqPhase(hk);
          if (hkReqPhase && (gameState.currentPhase || "") !== hkReqPhase) continue;
          if (hk.requireBrave && !(c.braveHostId || (typeof braveChildren === "function" && braveChildren(c).length > 0))) continue;
          const hostC = c.braveHostId ? (gameState.cards[c.braveHostId] || c) : c;
          if (eventName === "BEFORE_CARD_LEAVE_FIELD") {
            if ((hk.selfOnlyLeave || hk.selfOnly) && hostC.id !== payload.cardId) continue;
            if (hk.leaveTargetFilter && (!leavingCard || !cardMatchesFilter(leavingCard, hk.leaveTargetFilter, { owner: c.owner, sourceCard: hostC, vars: {} }))) continue;
          }
          const tKey = getTurnUsageKey(c, hk, payload);
          const maxU = Number(hk.maxUsesPerTurn || (tKey ? 1 : 0));
          if (tKey && (Number(gameState.usedEffectsTurn[tKey]) || 0) >= maxU) continue;
          const curLv = BSComputedState.getEffectiveCard(hostC).lv;
          if (!c.braveHostId && (hk.minLv || 0) > 0 && curLv < hk.minLv) continue;
          const ctx = { owner: c.owner, sourceCard: hostC, payload, vars: {}, eventResult };
          if (!evalCondition(hk.condition, ctx)) continue;
          const accept = await this.askHookConfirm(c, hk);
          if (accept) {
            const prevLeavingZone = leavingCard ? String(leavingCard.zone || "") : "";
            const res = await executeAstNode(hk.script, ctx);
            if (eventName === "BEFORE_CARD_LEAVE_FIELD" && leavingCard && prevLeavingZone && String(leavingCard.zone || "") !== prevLeavingZone) {
              eventResult.replacedLeave = true;
            }
            const replaced = Boolean(eventResult.stayOnField || eventResult.replacedLeave || eventResult.preventLifeLoss || eventResult.preventLifeLossIfUnpaid || eventResult.cancelMagic);
            if (tKey && (res?.ok || replaced)) {
              gameState.usedEffectsTurn[tKey] = (Number(gameState.usedEffectsTurn[tKey]) || 0) + 1;
              updateRoomState();
            }
            if (replaced) return eventResult;
          }
        }
      }
      return eventResult;
    },

    askHookConfirm(card, hk) {
      if (window.__bsSelfTestAutoHook != null) return Promise.resolve(Boolean(window.__bsSelfTestAutoHook));
      return new Promise(resolve => {
        const hud = document.getElementById("bs5-standby-hud");
        const shell = document.getElementById("bs5-shell");
        const tray = document.getElementById("bs5-tray");
        const act = document.getElementById("bs5-actions");
        if (!hud || !shell || !act) return resolve(false);
        if (tray) { tray.innerHTML = ""; tray.classList.add("hidden"); }
        const cat = lookupCatalog(card);
        const hkImg = card?.imgBase64 || cardImageCache[card?.id] || cat?.image || "";
        shell.innerHTML = `<div class="bs5-head"><span>⚡ ${hk.kind === "INTERRUPT" ? "手牌／手元攔截效果" : "替換效果攔截"}</span><span>${cat?.name || card.catalogNumber}</span></div>`
          + `<div class="bs5-row" style="cursor:default">${hkImg ? `<div class="bs5-mini-card-thumb" style="background-image:url('${hkImg}')" title="點擊查看卡牌翻譯" onclick="event.stopPropagation();if(typeof openCardTranslation==='function')openCardTranslation(gameState.cards['${card?.id || ""}'])"></div>` : ""}<div class="bs5-row-main"><div class="bs5-tag">${hk.header}</div><div class="bs5-desc">${hk.script?.text || ""}</div></div></div>`;
        act.innerHTML = "";
        const hideHook = isCardInHiddenZone(card);
        const hookActor = (card?.owner || getLocalSeatOwner() || gameState.activeTurnPlayer || "p1").toLowerCase();
        const closeHook = (val) => {
          hud.classList.add("hidden");
          clearBs5HudSession();
          clearBs5LiveHud();
          renderBs5OpponentMirrorHud();
          resolve(val);
        };
        const yes = document.createElement("button");
        yes.className = "bs5-btn emerald"; yes.textContent = "✨ 發動攔截／替換";
        yes.onclick = () => closeHook(true);
        const no = document.createElement("button");
        no.className = "bs5-btn"; no.textContent = "略過";
        no.onclick = () => closeHook(false);
        act.append(yes, no);
        setBs5HudSession({ actorOwner: hookActor, isPrivate: hideHook, kind: "hook" });
        hud.classList.remove("hidden");
        publishBs5LiveHud({
          actorOwner: hookActor,
          isPrivate: hideHook,
          kind: "hook",
          title: hideHook ? "非公開區域效果確認" : (hk.kind === "INTERRUPT" ? "手牌／手元攔截效果" : "替換效果攔截"),
          subtitle: hideHook ? "手牌／覆蓋區已隱藏" : (cat?.name || card?.catalogNumber || ""),
          rows: hideHook
            ? [{ tag: "🔒 隱私保護", desc: "對手正在確認是否發動手牌／覆蓋區攔截或替換效果…" }]
            : [{ tag: hk.header || "", desc: hk.script?.text || "" }]
        });
        renderBs5OpponentMirrorHud();
      });
    },

    emitAfter(eventName, payload = {}) {
      if (isSyncing || (window.isFullManualMode && window.isFullManualMode())) return;
      const actorId = payload.cardId || payload.sourceCardId || null;
      const actorCard = actorId ? gameState.cards[actorId] : null;
      const isSelfOnly = ["AFTER_SUMMON", "AFTER_DEPLOY", "AFTER_ADVENT", "AFTER_MANIFEST", "AFTER_ATTACK_DECLARE", "AFTER_BLOCK_DECLARE", "AFTER_SELF_BLOCKED", "AFTER_TURN_FLIP", "AFTER_CARD_DESTROYED", "ON_DISCARDED_FROM_HAND", "ON_BURST", "FLASH_WINDOW", "MAIN_WINDOW", "MAIN_STEP_ACTIVATE"].includes(eventName);
      if (isSelfOnly && !actorCard) return;

      const activeTurnSide = gameState.activeTurnPlayer || "p1";
      const isAllyEvent = /^AFTER_ALLY_|^AFTER_OWN_|^AFTER_TRASH_CORE_TO_SPIRIT$|^AFTER_CARD_RETURNED_TO_DECK$/.test(eventName);
      const isEnemyEvent = /^AFTER_ENEMY_/.test(eventName);
      const actorOwner = payload.owner || actorCard?.owner || null;

      const candidates = [];
      if (isSelfOnly && actorCard) {
        candidates.push({ card: actorCard, hostCard: actorCard, fromBrave: false, fromAdventSource: false, fromSoulState: Boolean(actorCard.isSoulState) });
        if ((eventName === "AFTER_ATTACK_DECLARE" || eventName === "AFTER_BLOCK_DECLARE" || eventName === "AFTER_SELF_BLOCKED" || eventName === "FLASH_WINDOW") && typeof braveChildren === "function") {
          braveChildren(actorCard).forEach(b => { if (!b.isFaceDown) candidates.push({ card: b, hostCard: actorCard, fromBrave: true, fromAdventSource: false, fromSoulState: false }); });
        }
        if (typeof adventChildren === "function") {
          adventChildren(actorCard).forEach(ac => { if (!ac.isFaceDown) candidates.push({ card: ac, hostCard: actorCard, fromBrave: false, fromAdventSource: true, fromSoulState: false }); });
        }
      } else {
        for (const c of Object.values(gameState.cards)) {
          if (c.braveHostId || c.adventHostId) continue;
          const isFaceDownSetBurst = Boolean(c.isFaceDown && c.zone?.startsWith("zone-burst-"));
          const isHandZoneCand = Boolean(c.zone?.startsWith("hand-"));
          if (c.isFaceDown && !isFaceDownSetBurst && !isHandZoneCand) continue;
          if (isFaceDownSetBurst && !BSRuleCompiler.getEffectsForCard(c).some(e => e.kind === "TRIGGERED" && !e.isMirage && Array.isArray(e.events) && e.events.includes(eventName) && (e.script?.op === "ACTIVATE_BURST" || /設置中|爆裂|バースト/.test(String(e.header || ""))))) continue;
          const inSoul = Boolean(c.isSoulState);
          const inMirage = Boolean(!inSoul && !c.isFaceDown && c.zone?.startsWith("zone-burst-"));
          const inFieldOrGod = Boolean(!inSoul && (c.zone?.startsWith("field-") || c.zone?.startsWith("zone-god-")));
          const inTrashCand = Boolean(!inSoul && c.zone?.startsWith("zone-trash-"));
          const inOpenhandCand = Boolean(!inSoul && c.zone?.startsWith("zone-openhand-"));
          const inHandCand = Boolean(!inSoul && c.zone?.startsWith("hand-"));
          if (!inFieldOrGod && !inMirage && !isFaceDownSetBurst && !inSoul && !inTrashCand && !inOpenhandCand && !inHandCand) continue;
          if (inTrashCand && !BSRuleCompiler.getEffectsForCard(c).some(e => e.kind === "TRIGGERED" && e.fromTrashTrigger)) continue;
          if (inOpenhandCand && !BSRuleCompiler.getEffectsForCard(c).some(e => e.kind === "TRIGGERED" && (e.fromOpenhandTrigger || e.openhandOnly || e.condition?.selfInOpenhand))) continue;
          if (inHandCand && !BSRuleCompiler.getEffectsForCard(c).some(e => e.kind === "TRIGGERED" && e.fromHandTrigger && Array.isArray(e.events) && e.events.includes(eventName))) continue;
          if (isAllyEvent && actorOwner && c.owner !== actorOwner) continue;
          if (isEnemyEvent && actorOwner && c.owner === actorOwner) continue;
          if (eventName === "PHASE_OWN_ATTACK_START" && c.owner !== activeTurnSide) continue;
          if (eventName === "PHASE_ENEMY_ATTACK_START" && c.owner === activeTurnSide) continue;
          if (eventName === "PHASE_OWN_END_START" && c.owner !== activeTurnSide) continue;
          candidates.push({ card: c, hostCard: c, fromBrave: false, fromAdventSource: false, fromSoulState: inSoul, inMirage, inOpenhand: inOpenhandCand });
          if (inFieldOrGod && typeof braveChildren === "function") {
            braveChildren(c).forEach(b => { if (!b.isFaceDown) candidates.push({ card: b, hostCard: c, fromBrave: true, fromAdventSource: false, fromSoulState: false, inMirage: false }); });
          }
          if (inFieldOrGod && typeof adventChildren === "function") {
            adventChildren(c).forEach(ac => { if (!ac.isFaceDown) candidates.push({ card: ac, hostCard: c, fromBrave: false, fromAdventSource: true, fromSoulState: false, inMirage: false }); });
          }
        }
      }

      gameState.usedEffectsTurn = gameState.usedEffectsTurn || {};

      if (isSelfOnly && actorCard && typeof window.getManualFallbackEnabled === "function" && window.getManualFallbackEnabled() && typeof window.auditCardEffectAst === "function" && typeof window.dispatchManualFallbackReminder === "function") {
        const actorCat = lookupCatalog(actorCard);
        if (actorCat && String(actorCat.effect || "").trim().length >= 6) {
          const aud = window.auditCardEffectAst(actorCat);
          const relevant = (aud?.issues || []).filter(is => is.category === "empty_ast" || is.category === "missing_mechanic");
          if (relevant.length) {
            window.dispatchManualFallbackReminder(actorCard, relevant.map(x => x.reason).slice(0, 2).join("；"), "", eventName);
          }
        }
      }

      for (const item of candidates) {
        const c = item.card;
        const host = item.hostCard;
        const cat = lookupCatalog(c);
        if (!cat) continue;
        if (host.isStandbyLeaving && eventName !== "AFTER_CARD_DESTROYED" && eventName !== "AFTER_CARD_LEFT_FIELD_BY_OPP") continue;
        if (!item.fromSoulState && BSComputedState.getEffectiveCard(host).negateEffects) continue;
        const curLv = payload.overrideLv != null ? Number(payload.overrideLv) : BSComputedState.getEffectiveCard(host).lv;
        const ownCnt = Number(gameState[`${host.owner}_count`]) || 0;

        const inMir = Boolean(item.inMirage ?? (!item.fromSoulState && c.zone?.startsWith("zone-burst-")));
        const inHand = Boolean(c.zone?.startsWith("hand-"));
        const inTrash = Boolean(c.zone?.startsWith("zone-trash-"));
        const inOpenhand = Boolean(item.inOpenhand ?? (!item.fromSoulState && c.zone?.startsWith("zone-openhand-")));
        const effs = BSRuleCompiler.getEffectsForCard(c).filter(e => {
          if (e.kind !== "TRIGGERED" || !Array.isArray(e.events) || !e.events.includes(eventName)) return false;
          if (eventName === "ON_BURST") {
            if (payload.burstEventType && (e.burstCondition || (Array.isArray(e.burstConditions) && e.burstConditions.length))) {
              const eConds = new Set();
              if (e.burstCondition) eConds.add(String(e.burstCondition).toUpperCase());
              if (Array.isArray(e.burstConditions)) e.burstConditions.forEach(x => x && eConds.add(String(x).toUpperCase()));
              if (typeof window.burstConditionMatchesEvent === "function") {
                return window.burstConditionMatchesEvent(eConds, payload.burstEventType);
              }
              return eConds.has("ANY") || eConds.has(String(payload.burstEventType).toUpperCase());
            }
            return true;
          }
          if (inHand) return Boolean(e.fromHandAccel || e.fromHandChange || e.fromHandFlash || e.fromHandTrigger || payload.fromHandAccel);
          if (inOpenhand) return Boolean(e.fromOpenhandTrigger || e.openhandOnly || e.condition?.selfInOpenhand);
          if (e.openhandOnly) return false;
          if (inTrash) { if (eventName === "ON_DISCARDED_FROM_HAND") return Boolean(actorCard && c.id === actorCard.id); if (e.fromTrashFlash || e.fromTrashTrigger || payload.fromTrash) return true; if (eventName === "AFTER_CARD_DESTROYED" || eventName === "AFTER_CARD_LEFT_FIELD_BY_OPP") return Boolean(actorCard && c.id === actorCard.id); return false; }
          if (e.fromHandAccel || e.fromHandChange || e.fromHandFlash || e.fromHandTrigger || e.fromTrashFlash || e.fromTrashTrigger) return false;
          const isMirEff = isMirageEffectMeta(e);
          if (c.isFaceDown && c.zone?.startsWith("zone-burst-")) {
            const bHdr = String(e.header || "");
            if (/【(?:爆裂|バースト)[：:][^】]*煌臨/.test(bHdr) && !/召喚/.test(bHdr) && eventName !== "AFTER_ENEMY_ADVENT" && eventName !== "ON_BURST") return false;
            return Boolean(!e.isMirage && (e.script?.op === "ACTIVATE_BURST" || /設置中|爆裂|バースト/.test(bHdr)));
          }
          return inMir ? isMirEff : !isMirEff;
        });
        const curPhaseNow = gameState.currentPhase || "";
        const skipPhaseGateEv = eventName === "MAIN_STEP_ACTIVATE" || eventName.startsWith("PHASE_");
        for (const ef of effs) {
          if (ef.phaseOwner === "self" && host.owner !== activeTurnSide) continue;
          if (ef.onlyIfOwnLifeReduced && payload.player && payload.player !== host.owner) continue;
          if (!skipPhaseGateEv) {
            const efHdr = String(ef.header || "");
            const efReqPhase = ef.onlyPhase || (
              /『[^』]*攻擊階段』/.test(efHdr) ? "ATTACK" :
              (/『[^』]*主要(?:階段|步驟)』/.test(efHdr) ? "MAIN" :
              (/『[^』]*抽牌階段』/.test(efHdr) ? "DRAW" :
              (/『[^』]*回復階段』/.test(efHdr) ? "REFRESH" :
              (/『[^』]*Core階段』/i.test(efHdr) ? "CORE" :
              (/『[^』]*開始階段』/.test(efHdr) ? "START" :
              (/『[^』]*結束階段』/.test(efHdr) ? "END" : null))))))
            );
            if (efReqPhase && curPhaseNow && curPhaseNow !== efReqPhase) continue;
          }
          if (ef.phaseOwner === "opponent" && host.owner === activeTurnSide) continue;
          if (item.fromSoulState && !ef.fromSoulState) continue;
          if (item.fromAdventSource && !ef.fromAdventSource) continue;
          if (item.fromBrave && !ef.requireBrave && !ef.requireNexusBrave) continue;
          if (item.fromBrave && ef.requireNexusBrave && !(host.zone?.startsWith("zone-god-") || (typeof window.isNexusCard === "function" && window.isNexusCard(host)))) continue;
          if (!item.fromBrave && (ef.requireBrave || ef.requireNexusBrave) && !(typeof braveChildren === "function" && braveChildren(host).length > 0)) continue;
          if (ef.requireAdvent && !(typeof adventChildren === "function" && adventChildren(host).length > 0)) continue;
          if (!inMir && !inTrash && !inOpenhand && !item.fromSoulState && !item.fromBrave && !item.fromAdventSource && (ef.minLv || 0) > 0 && curLv < ef.minLv) continue;
          if (ef.requireOC && ownCnt < Number(ef.ocCount ?? cat.oc?.count ?? 0)) continue;
          if (eventName === "AFTER_SELF_BLOCKED" && actorCard && host.id !== actorCard.id) continue;
          if (ef.selfOnlyExhaust && actorCard && host.id !== actorCard.id) continue;
          if (ef.exhaustedBySelfEffect && (!payload.byEffect || payload.byOwner !== host.owner)) continue;
          if (eventName === "ON_DISCARDED_FROM_HAND") {
            const reqSide = ef.milledBy || ef.revealedBy || "";
            if (reqSide === "self" && payload.sourceOwner && payload.sourceOwner !== host.owner) continue;
            if (reqSide === "opponent" && payload.sourceOwner && payload.sourceOwner === host.owner) continue;
            const reqCols = ef.milledByColor || ef.revealedByColor || "";
            if (reqCols) {
              const reqList = Array.isArray(reqCols) ? reqCols : [reqCols];
              const sCols = Array.isArray(payload.sourceColors) ? payload.sourceColors : [];
              const colMatch = reqList.some(rc => {
                if (String(rc).startsWith("純")) {
                  const baseC = COLOR_MAP[String(rc).slice(1)] || String(rc).slice(1);
                  return sCols.length === 1 && sCols[0] === baseC;
                }
                return sCols.includes(COLOR_MAP[rc] || rc);
              });
              if (!colMatch) continue;
            }
          }
          if (ef.requireSelfInBattle && eventName === "AFTER_BATTLE_END") {
            const participated = Boolean((payload.attackerId && host.id === payload.attackerId) || (payload.blockerId && host.id === payload.blockerId));
            if (!participated) continue;
          }
          if (ef.condition && !evalCondition(ef.condition, { owner: host.owner, sourceCard: host, payload, vars: {} })) continue;
          if (ef.allyExcludeSelf && actorCard && host.id === actorCard.id) continue;
          if (eventName === "AFTER_ENEMY_DESTROYED") {
            if (payload.destroyedType === "nexus") continue;
            if (actorCard && typeof window.isNexusCard === "function" && window.isNexusCard(actorCard)) continue;
            if (payload.actorOwner && payload.actorOwner !== host.owner) continue;
          }
          if (eventName === "AFTER_ALLY_DESTROYED") {
            if (payload.destroyedType === "nexus") continue;
            if (actorCard && typeof window.isNexusCard === "function" && window.isNexusCard(actorCard)) continue;
          }
          const allyActor = eventName === "AFTER_ENEMY_DESTROYED"
            ? (payload.sourceCardId ? gameState.cards[payload.sourceCardId] : (payload.attackerId ? gameState.cards[payload.attackerId] : (gameState.activeBattle?.attackerId ? gameState.cards[gameState.activeBattle.attackerId] : null)))
            : (eventName === "AFTER_OWN_SOUL_CORE_TO_TRASH" ? (payload.sourceCardId ? gameState.cards[payload.sourceCardId] : actorCard) : actorCard);
          let reqNameFilters = Array.isArray(ef.allyFilterName) && ef.allyFilterName.length ? [...ef.allyFilterName] : [];
          if (!reqNameFilters.length && (eventName === "AFTER_ENEMY_DESTROYED" || eventName === "AFTER_ALLY_DESTROYED")) {
            const rawEfTxt = norm(ef.text || cat.effect || "");
            const mOwnNm = eventName === "AFTER_ENEMY_DESTROYED"
              ? rawEfTxt.match(/對手Spirit被自己(?:的)?「([^」]+)」(?:的)?效果破壞時/)
              : rawEfTxt.match(/自己(?:的)?「([^」]+)」被對手(?:的)?效果(?:消滅|破壞)/);
            if (mOwnNm && mOwnNm[1]) reqNameFilters.push(mOwnNm[1]);
          }
          const hasAnyAllyFilter = Boolean(
            ef.allyFilterFamily?.length || ef.allyFilterType?.length || ef.allyFilterColor || ef.allyFilterPureColor ||
            ef.allyMinCost != null || ef.allyMinBaseCost != null || ef.allyRequireBrave || reqNameFilters.length
          );
          if (hasAnyAllyFilter && !allyActor) continue;
          if (allyActor) {
            const actorEff = BSComputedState.getEffectiveCard(allyActor);
            if (ef.allyFilterFamily?.length && !ef.allyFilterFamily.some(f => actorEff.families.includes(f))) continue;
            if (ef.allyFilterType?.length) {
              const isSpBr = actorEff.type === "brave" && allyActor.zone?.startsWith("field-") && !allyActor.braveHostId;
              if (!ef.allyFilterType.includes(actorEff.type) && !(isSpBr && ef.allyFilterType.includes("spirit"))) continue;
            }
            if (ef.allyFilterColor && !actorEff.colors.includes(COLOR_MAP[ef.allyFilterColor] || ef.allyFilterColor)) continue;
            if (ef.allyFilterPureColor) {
              const reqPC = COLOR_MAP[ef.allyFilterPureColor] || ef.allyFilterPureColor;
              if (!(actorEff.colors.length === 1 && actorEff.colors[0] === reqPC)) continue;
            }
            if (ef.allyExcludeSixColor && Array.isArray(actorEff.colors) && actorEff.colors.length >= 6) continue;
            if (ef.allyMinCost != null && actorEff.cost < Number(ef.allyMinCost)) continue;
            if (ef.allyMinBaseCost != null && (actorEff.costNoBrave ?? actorEff.cost) < Number(ef.allyMinBaseCost)) continue;
            if (ef.allyRequireBrave && !(allyActor.braveHostId || (typeof braveChildren === "function" && braveChildren(allyActor).length > 0))) continue;
            if (reqNameFilters.length) {
              const aNames = [norm(actorEff.cat?.name), ...(actorEff.aliasNames || []).map(norm)].filter(Boolean);
              if (!reqNameFilters.some(nm => aNames.some(an => an.includes(norm(nm))))) continue;
            }
          }
          const tKey = getTurnUsageKey(c, ef, payload);
          const maxU = Number(ef.maxUsesPerTurn || (tKey ? 1 : 0));
          if (tKey && (Number(gameState.usedEffectsTurn[tKey]) || 0) >= maxU) continue;
          if (ef.script?.oncePerGame && (gameState.usedEffectsGame?.[`${host.owner}|${cat.name}|${ef.header}`] || usedGameEffects.has(`${host.owner}|${cat.name}|${ef.header}`))) continue;

          const isRuleFlagOnly = (n) => !n || (n.op === "ADD_MODIFIER" && Boolean(n.modifier?.ruleFlag)) || (n.type === "SEQ" && (!n.nodes?.length || n.nodes.every(isRuleFlagOnly)));
          if (isRuleFlagOnly(ef.script)) continue;
          const dup = standbyQueue.some(q => (q.cardId === host.id && q.ef === ef) || ((ef.noStack || ef.oncePerTurn === "name") && q.cardName === (cat.name || c.catalogNumber || c.id) && q.ef?.header === ef.header && (gameState.cards[q.cardId]?.owner === host.owner)));
          if (!dup) {
            standbyQueue.push({
              cardId: host.id, sourceCardId: c.id, ef, payload,
              cardName: cat.name || c.catalogNumber || c.id
            });
            this.sortStandbyQueue();
          }
        }
      }

      if (standbyBatchDepth === 0) this.flushStandbyQueue();
    },

    getStandbyQueue() {
      return standbyQueue.slice();
    },
    clearStandbyQueue() {
      standbyQueue.length = 0;
    },
    markCardStandby(cardId, destZone, opts = {}) {
      const c = gameState.cards[cardId];
      if (!c) return false;
      c.isStandbyLeaving = true;
      c.standbyDestZone = destZone;
      standbyLeavingCards.set(cardId, { cardId, destZone, opts });
      return true;
    },
    getStandbyLeavingCards() {
      return [...standbyLeavingCards.values()];
    },
    commitStandbyCards() {
      const entries = [...standbyLeavingCards.values()];
      standbyLeavingCards.clear();
      let moved = 0;
      for (const ent of entries) {
        const c = gameState.cards[ent.cardId];
        if (!c) continue;
        c.isStandbyLeaving = false;
        const dest = c.standbyDestZone || ent.destZone;
        delete c.standbyDestZone;
        if (dest && c.zone !== dest) {
          moveCardToZone(c.id, dest, ent.opts || {});
          moved++;
        }
      }
      return moved;
    },
    getStandbyItemPriority(it) {
      const turnSide = gameState.activeTurnPlayer || "p1";
      const isImm = Boolean(
        it?.ef?.priority === "immediate" ||
        it?.ef?.script?.priority === "immediate" ||
        it?.ef?.immediately ||
        it?.ef?.script?.immediately ||
        /立即|ただちに/.test(String(it?.ef?.header || ""))
      );
      const owner = gameState.cards[it?.cardId]?.owner || it?.payload?.owner || "";
      const isTurnOwner = owner === turnSide;
      if (isImm) return isTurnOwner ? 0 : 1;
      return isTurnOwner ? 2 : 3;
    },
    sortStandbyQueue() {
      standbyQueue.sort((a, b) => this.getStandbyItemPriority(a) - this.getStandbyItemPriority(b));
    },
    async resolveStandbyItem(item) {
      if (!item) return { ok: false };
      const idx = standbyQueue.indexOf(item);
      if (idx >= 0) standbyQueue.splice(idx, 1);
      const card = gameState.cards[item.cardId];
      const srcCard = gameState.cards[item.sourceCardId] || card;
      if (!card) return { ok: false };
      const tKey = getTurnUsageKey(srcCard, item.ef, item.payload);
      const maxU = Number(item.ef?.maxUsesPerTurn || (tKey ? 1 : 0));
      if (tKey) {
        gameState.usedEffectsTurn = gameState.usedEffectsTurn || {};
        if ((Number(gameState.usedEffectsTurn[tKey]) || 0) >= maxU) {
          showNotice(`⏳ 本回合已達次數上限（${item.cardName} · ${item.ef?.header || ""}）！`);
          return { ok: false };
        }
        gameState.usedEffectsTurn[tKey] = (Number(gameState.usedEffectsTurn[tKey]) || 0) + 1;
        if (item.ef?.oncePerTurn === "name" && (Number(gameState.usedEffectsTurn[tKey]) || 0) >= maxU) {
          for (let qi = standbyQueue.length - 1; qi >= 0; qi--) {
            const qCard = gameState.cards[standbyQueue[qi].sourceCardId] || gameState.cards[standbyQueue[qi].cardId];
            if (qCard && getTurnUsageKey(qCard, standbyQueue[qi].ef, standbyQueue[qi].payload) === tKey) standbyQueue.splice(qi, 1);
          }
        }
      }
      const isBurstEf = Boolean(item.ef?.events?.includes("ON_BURST") || item.ef?.burstCondition);
      const ctx = { owner: card.owner, sourceCard: card, sourceEffect: item.ef, isBurstEffect: isBurstEf, payload: item.payload || {}, vars: {}, eventResult: {}, isRootClick: true };
      return executeAstNode(item.ef?.script, ctx);
    },
    hasUsedGameEffect(key) {
      return usedGameEffects.has(key);
    },
    markUsedGameEffect(key) {
      if (key) usedGameEffects.add(key);
    },
    syncUsedGameEffectsFromState() {
      usedGameEffects.clear();
      if (gameState.usedEffectsGame && typeof gameState.usedEffectsGame === "object") {
        for (const [k, v] of Object.entries(gameState.usedEffectsGame)) {
          if (v) usedGameEffects.add(k);
        }
      }
    },
    resetAll() {
      standbyQueue.length = 0;
      standbyLeavingCards.forEach((_, cid) => { if (gameState.cards[cid]) { gameState.cards[cid].isStandbyLeaving = false; delete gameState.cards[cid].standbyDestZone; } });
      standbyLeavingCards.clear();
      isResolvingStandby = false;
      standbyBatchDepth = 0;
      activeStandbyRerender = null;
      usedGameEffects.clear();
      if (pendingSkipNextTurnTimer) {
        clearTimeout(pendingSkipNextTurnTimer);
        pendingSkipNextTurnTimer = null;
      }
      document.getElementById("bs5-standby-hud")?.classList.add("hidden");
      clearBs5LiveHud();
    },
    flushStandbyQueue() {
      if (!standbyQueue.length || this.__selfTestSuppressHud) return;
      if (typeof activeStandbyRerender === "function") {
        activeStandbyRerender();
      } else if (!isResolvingStandby) {
        this.promptStandbyQueue();
      }
    },

    async drainDerivedEffects(opts = {}) {
      let drainedCount = 0;
      const maxSteps = Math.max(1, Number(opts.maxSteps || 48));
      if (this.__selfTestSuppressHud) {
        while (standbyQueue.length > 0 && drainedCount < maxSteps) {
          this.sortStandbyQueue();
          const nextDerived = standbyQueue[0];
          await this.resolveStandbyItem(nextDerived);
          drainedCount++;
        }
      } else if (standbyQueue.length > 0) {
        const prevResolving = isResolvingStandby;
        const prevRerender = activeStandbyRerender;
        isResolvingStandby = false;
        activeStandbyRerender = null;
        try {
          const beforeLen = standbyQueue.length;
          await this.promptStandbyQueue();
          drainedCount = beforeLen;
        } finally {
          isResolvingStandby = prevResolving;
          activeStandbyRerender = prevRerender;
        }
      }
      const committedCount = opts.commitStandby === false ? 0 : this.commitStandbyCards();
      return { ok: true, drainedCount, committedCount };
    },

    emitBatch(eventList) {
      if (window.isFullManualMode && window.isFullManualMode()) return;
      standbyBatchDepth++;
      try {
        for (const item of (eventList || [])) {
          if (item && item.event) this.emitAfter(item.event, item.payload || {});
        }
      } finally {
        standbyBatchDepth = Math.max(0, standbyBatchDepth - 1);
        if (standbyBatchDepth === 0) this.flushStandbyQueue();
      }
    },

    async promptStandbyQueue() {
      if (isResolvingStandby || !standbyQueue.length) return;
      isResolvingStandby = true;
      try {
        while (standbyQueue.length) {
          const hud = document.getElementById("bs5-standby-hud");
          const shell = document.getElementById("bs5-shell");
          const tray = document.getElementById("bs5-tray");
          const act = document.getElementById("bs5-actions");
          if (!hud || !shell || !act) break;
          if (tray) { tray.innerHTML = ""; tray.classList.add("hidden"); }

          const pickedIdx = await new Promise(resolve => {
            const done = (idx) => {
              activeStandbyRerender = null;
              hud.classList.add("hidden");
              clearBs5HudSession();
              clearBs5LiveHud();
              renderBs5OpponentMirrorHud();
              resolve(idx);
            };
            const renderQueue = () => {
              this.sortStandbyQueue();
              const turnSide = gameState.activeTurnPlayer || "p1";
              const localOwner = getLocalSeatOwner();
              const getItemPrio = (it) => this.getStandbyItemPriority(it);
              const minPrio = standbyQueue.length ? Math.min(...standbyQueue.map(getItemPrio)) : 0;
              shell.innerHTML = `<div class="bs5-head"><span>⚡ 待機效果佇列（回合玩家優先結算）</span><span class="bs5-head-count">${standbyQueue.length} 項待處理</span></div>`;
              standbyQueue.forEach((item, i) => {
                const prio = getItemPrio(item);
                const srcC = gameState.cards[item.sourceCardId] || gameState.cards[item.cardId];
                const itemOwnerLower = (gameState.cards[item.cardId]?.owner || item.payload?.owner || "p1").toLowerCase();
                const itemOwner = itemOwnerLower.toUpperCase();
                const hideRowForViewer = isCardInHiddenZone(srcC) && (!localOwner || localOwner !== itemOwnerLower);
                const isLocked = prio > minPrio || hideRowForViewer;
                const row = document.createElement("div");
                row.className = "bs5-row" + (isLocked ? " bs5-row-locked" : "");
                if (isLocked) { row.style.opacity = "0.45"; row.style.cursor = "not-allowed"; }
                const prioTag = (prio === 0 || prio === 1) ? "🔥 立即" : (prio === 2 ? "⭐ 優先" : "⏳ 待命");
                const z = srcC?.zone || "";
                const zMeta = z.startsWith("hand-") ? { cls: "z-hand", lbl: "手牌" }
                  : (z.startsWith("zone-trash-") ? { cls: "z-trash", lbl: "廢棄區" }
                  : (z.startsWith("zone-burst-") ? { cls: "z-burst", lbl: srcC?.isFaceDown ? "爆裂" : "幻境" }
                  : { cls: "z-field", lbl: "場上" }));
                const catObj = srcC ? lookupCatalog(srcC) : null;
                const thumbImg = hideRowForViewer ? "" : (srcC?.imgBase64 || cardImageCache[srcC?.id] || catObj?.image || "");
                const thumbEl = document.createElement("div");
                thumbEl.className = "bs5-mini-card-thumb" + (hideRowForViewer ? " is-face-down" : "");
                if (!hideRowForViewer && thumbImg) thumbEl.style.backgroundImage = `url("${thumbImg}")`;
                if (!hideRowForViewer && srcC) {
                  thumbEl.title = `點擊查看「${item.cardName}」放大圖與翻譯`;
                  thumbEl.addEventListener("pointerdown", e => e.stopPropagation());
                  thumbEl.addEventListener("click", e => {
                    e.preventDefault(); e.stopPropagation();
                    if (typeof hideCardPreview === "function") hideCardPreview();
                    if (typeof openCardTranslation === "function") openCardTranslation(srcC);
                  });
                  if (thumbImg) {
                    thumbEl.addEventListener("mouseenter", () => {
                      if (typeof controlMode !== "undefined" && controlMode === "PC" && typeof showCardPreviewNextToElement === "function") {
                        showCardPreviewNextToElement(thumbEl, thumbImg, srcC.id, false);
                      }
                    });
                    thumbEl.addEventListener("mouseleave", () => {
                      if (typeof controlMode !== "undefined" && controlMode === "PC" && typeof hideCardPreview === "function") hideCardPreview();
                    });
                  }
                }
                if (hideRowForViewer) {
                  row.innerHTML = `<div class="bs5-row-main"><div class="bs5-row-top"><span class="bs5-zone-badge ${zMeta.cls}">${itemOwner}·非公開</span><span class="bs5-tag">🔒 非公開區域待機效果</span></div><div class="bs5-desc">對手正在確認是否發動手牌／覆蓋區效果…</div></div><span class="bs5-fire-chip">已保護</span>`;
                  row.prepend(thumbEl);
                } else {
                  const descTxt = (typeof window.summarizeAstNodeText === "function" ? window.summarizeAstNodeText(item.ef.script) : (item.ef.script?.text || "")) || item.ef.text || "";
                  const hdrTxt = item.ef.header || "";
                  row.innerHTML = `<div class="bs5-row-main"><div class="bs5-row-top"><span class="bs5-zone-badge ${zMeta.cls}">${itemOwner}·${zMeta.lbl}</span><span class="bs5-tag">${prioTag} ${item.cardName}</span><span class="bs5-hdr-sub">${hdrTxt}</span></div>${descTxt ? `<div class="bs5-desc">${descTxt}</div>` : ""}</div><span class="bs5-fire-chip">${isLocked ? "等待優先結算" : "發動 ▸"}</span>`;
                  row.prepend(thumbEl);
                  if (!isLocked) row.onclick = () => done(i);
                }
                shell.appendChild(row);
              });
              act.innerHTML = "";
              const skipAll = document.createElement("button");
              skipAll.className = "bs5-btn"; skipAll.textContent = "略過全部";
              skipAll.onclick = () => done(-1);
              act.appendChild(skipAll);
              const topItems = standbyQueue.filter(it => getItemPrio(it) === minPrio);
              const primaryActor = (gameState.cards[topItems[0]?.cardId]?.owner || topItems[0]?.payload?.owner || gameState.cards[standbyQueue[0]?.cardId]?.owner || "p1").toLowerCase();
              const allTopSameActorHidden = topItems.length > 0 && topItems.every(it => {
                const sCard = gameState.cards[it.sourceCardId] || gameState.cards[it.cardId];
                const ow = (gameState.cards[it.cardId]?.owner || it.payload?.owner || "p1").toLowerCase();
                return ow === primaryActor && isCardInHiddenZone(sCard);
              });
              const allQueueHidden = standbyQueue.length > 0 && standbyQueue.every(it => isCardInHiddenZone(gameState.cards[it.sourceCardId] || gameState.cards[it.cardId]));
              setBs5HudSession({ actorOwner: primaryActor, isPrivate: allTopSameActorHidden, kind: "standby", rerender: renderQueue });
              hud.classList.remove("hidden");
              publishBs5LiveHud({
                actorOwner: primaryActor,
                isPrivate: allQueueHidden,
                privateTitle: "待機效果確認中",
                kind: "standby",
                title: "待機效果佇列",
                subtitle: `待處理 ${standbyQueue.length} 項`,
                rows: standbyQueue.map(it => {
                  const sCard = gameState.cards[it.sourceCardId] || gameState.cards[it.cardId];
                  if (isCardInHiddenZone(sCard)) {
                    return { tag: "🔒 非公開區域待機效果", desc: "對手正在確認是否發動手牌／覆蓋卡效果…" };
                  }
                  return { tag: `${it.cardName} · ${it.ef.header}`, desc: it.ef.script?.text || "" };
                })
              });
              renderBs5OpponentMirrorHud();
            };
            activeStandbyRerender = renderQueue;
            renderQueue();
          });

          if (pickedIdx < 0) { standbyQueue.length = 0; break; }
          const item = standbyQueue.splice(pickedIdx, 1)[0];
          const card = gameState.cards[item.cardId];
          const srcCard = gameState.cards[item.sourceCardId] || card;
          if (!card) continue;

          const tKey = getTurnUsageKey(srcCard, item.ef, item.payload);
          if (tKey) {
            gameState.usedEffectsTurn = gameState.usedEffectsTurn || {};
            gameState.usedEffectsTurn[tKey] = (Number(gameState.usedEffectsTurn[tKey]) || 0) + 1;
          }
          if (item.ef.script?.oncePerGame) {
            const gk = `${card.owner}|${lookupCatalog(srcCard)?.name}|${item.ef.header}`;
            usedGameEffects.add(gk);
            gameState.usedEffectsGame = gameState.usedEffectsGame || {};
            gameState.usedEffectsGame[gk] = 1;
          }

          if (typeof window.playCardEffectFeedbackFx === "function") {
            window.playCardEffectFeedbackFx("activate", [card.id], { label: "✨ 效果發動" });
          }

          if (tKey) updateRoomState();
          const isBurstEf = Boolean(item.ef?.events?.includes("ON_BURST") || item.ef?.burstCondition);
          const ctx = { owner: card.owner, sourceCard: card, sourceEffect: item.ef, isBurstEffect: isBurstEf, payload: item.payload, vars: {}, eventResult: {}, isRootClick: true };
          await executeAstNode(item.ef.script, ctx);

          // Support repeatOnCount (e.g. BS69-067 Count 8+ repeat 1 time)
          const roc = item.ef.repeatOnCount;
          if (roc && (Number(gameState[`${card.owner}_count`]) || 0) >= Number(roc.minCount || 999)) {
            if (!roc.reqCardName || evalCondition({ hasCardName: roc.reqCardName }, ctx)) {
              showNotice(`✨ ${roc.label || "條件達成：效果再度發揮 1 次！"}`);
              await executeAstNode(item.ef.script, { owner: card.owner, sourceCard: card, payload: item.payload, vars: {}, eventResult: {} });
            }
          }
        }
      } finally {
        isResolvingStandby = false;
        if (standbyLeavingCards.size > 0) this.commitStandbyCards();
      }
    }
  };

  // =========================================================================
  // 單一路由接管：覆寫 triggerCardEffects (零重複彈窗) ＋ 全事件掛鉤
  // =========================================================================
  const LEGACY_TO_V5_EVENT = {
    ON_SUMMON: "AFTER_SUMMON",
    ON_DEPLOY: "AFTER_DEPLOY",
    ON_ADVENT: "AFTER_ADVENT",
    ON_MANIFEST: "AFTER_MANIFEST",
    ON_ATTACK: "AFTER_ATTACK_DECLARE",
    ON_BLOCK: "AFTER_BLOCK_DECLARE",
    ON_DESTROY: "AFTER_CARD_DESTROYED",
    ON_BURST: "ON_BURST",
    ON_ATTACK_STEP_START: "PHASE_OWN_ATTACK_START",
    ON_ENEMY_ATTACK_STEP_START: "PHASE_ENEMY_ATTACK_START",
    ON_OWN_NEXUS_DESTROY: "AFTER_OWN_NEXUS_DESTROYED",
    FLASH_ATTACK: "FLASH_WINDOW"
  };

  window.triggerCardEffects = function (cardId, triggerType = "ON_ATTACK", opts = {}) {
    if (window.isFullManualMode && window.isFullManualMode()) return;
    if (window.__bs5SuppressOnSummon && triggerType === "ON_SUMMON") return;
    const card = gameState.cards[cardId];
    if (!card || (card.isFaceDown && triggerType !== "ON_BURST") || card.isSoulState) return;
    if (!isSyncing && (triggerType === "ON_SUMMON" || triggerType === "ON_DEPLOY" || triggerType === "ON_ADVENT" || triggerType === "ON_MANIFEST")) {
      if (typeof window.notifyBurstEvent === "function") {
        window.notifyBurstEvent(
          triggerType === "ON_DEPLOY" ? "OPP_DEPLOY_EFFECT" : (triggerType === "ON_ADVENT" ? "OPP_ADVENT_EFFECT" : "OPP_SUMMON_EFFECT"),
          sideOfCard(card), { cardId }
        );
      }
    }
    const ev = LEGACY_TO_V5_EVENT[triggerType] || triggerType;
    const basePayload = {
      cardId, owner: card.owner,
      overrideLv: opts?.overrideLv ?? null,
      fromBurst: triggerType === "ON_BURST",
      burstEventType: opts?.burstEventType || "",
      byEffect: triggerType === "ON_MANIFEST" || Boolean(opts?.byEffect),
      fromEffect: triggerType === "ON_MANIFEST" || Boolean(opts?.fromEffect),
      manifestSummon: triggerType === "ON_MANIFEST",
      fromZone: opts?.fromZone || "",
      destroyedBP: opts?.destroyedBP || 0
    };
    const batch = [{ event: ev, payload: basePayload }];
    if (triggerType === "ON_MANIFEST") {
      // Official BS Ruling: Manifestation counts as BOTH Manifestation & Effect Summon (simultaneously triggers 顯現時 & 召喚時, deduped in BSGameBus)
      batch.push({ event: "AFTER_SUMMON", payload: basePayload });
    }
    if (triggerType === "ON_ATTACK") {
      batch.push({ event: "AFTER_ALLY_ATTACK", payload: { cardId, owner: card.owner } });
      batch.push({ event: "AFTER_ENEMY_ATTACK_OR_BLOCK", payload: { cardId, owner: card.owner } });
      if (BSComputedState.getPlayerRestriction(card.owner, "triggerOnBlockEffectsOnAttack")) {
        batch.push({ event: "AFTER_BLOCK_DECLARE", payload: { cardId, owner: card.owner, attackerId: cardId } });
      }
    } else if (triggerType === "ON_BLOCK") {
      batch.push({ event: "AFTER_ALLY_BLOCK", payload: { cardId, owner: card.owner } });
      batch.push({ event: "AFTER_ENEMY_ATTACK_OR_BLOCK", payload: { cardId, owner: card.owner } });
      if (gameState.activeBattle?.attackerId) {
        batch.push({ event: "AFTER_ALLY_BLOCKED", payload: { cardId: gameState.activeBattle.attackerId, blockerId: cardId, owner: oppOf(card.owner) } });
        batch.push({ event: "AFTER_SELF_BLOCKED", payload: { cardId: gameState.activeBattle.attackerId, blockerId: cardId, owner: oppOf(card.owner) } });
      }
    } else if (triggerType === "ON_DEPLOY") {
      batch.push({ event: "AFTER_ALLY_DEPLOY", payload: { cardId, owner: card.owner } });
      batch.push({ event: "AFTER_ALLY_PLAY_OR_TURN", payload: { cardId, owner: card.owner } });
    } else if (triggerType === "ON_SUMMON" || triggerType === "ON_MANIFEST") {
      batch.push({ event: "AFTER_ALLY_SUMMON", payload: { cardId, owner: card.owner } });
      if (triggerType === "ON_MANIFEST") batch.push({ event: "AFTER_ALLY_MANIFEST", payload: { cardId, owner: card.owner } });
      batch.push({ event: "AFTER_ALLY_PLAY_OR_TURN", payload: { cardId, owner: card.owner } });
    } else if (triggerType === "ON_ADVENT") {
      batch.push({ event: "AFTER_ALLY_ADVENT", payload: { cardId, owner: card.owner } });
    } else if (triggerType === "ON_DESTROY") {
      batch.push({ event: "AFTER_ENEMY_DESTROYED", payload: { cardId, owner: card.owner, destroyedBP: opts?.destroyedBP || 0 } });
    }
    BSGameBus.emitBatch(batch);
  };
  window.triggerOnAttackEffects = function (attackerId) {
    return window.triggerCardEffects(attackerId, "ON_ATTACK");
  };

  // Hook card rotation (Exhaust / Refresh listeners)
  const origRotate = rotateCardBySide;
  rotateCardBySide = function (id, right) {
    const c = gameState.cards[id];
    const prevRot = c ? ((Number(c.rotation) || 0) % 360) : 0;
    const res = origRotate(id, right);
    const nowRot = c ? ((Number(c.rotation) || 0) % 360) : 0;
    if (c && !isSyncing && !(window.isFullManualMode && window.isFullManualMode())) {
      if (prevRot === 0 && nowRot > 0) BSGameBus.emitAfter("AFTER_CARD_EXHAUSTED", { cardId: id, owner: c.owner });
      else if (prevRot > 0 && nowRot === 0) BSGameBus.emitAfter("AFTER_CARD_REFRESHED", { cardId: id, owner: c.owner });
    }
    return res;
  };

  // Hook Turn Flip (+ Official Tensei Rule: flipping (A) -> (B) auto-adds +1 Count!)
  function applyTenseiAutoCountBonus(cardObj, beforeNum, afterNum) {
    if (!cardObj || !beforeNum || !afterNum) return false;
    const isAToB = /(?:\(A\)|_A)$/i.test(beforeNum) && /(?:\(B\)|_B)$/i.test(afterNum);
    if (!isAToB) return false;
    const bCat = window.catalogByNumber?.get(afterNum) || lookupCatalog(cardObj);
    const bEff = norm(bCat?.effect || "");
    if (bEff && !/計數值\s*\+\s*1|カウント\s*\+\s*1|翻(?:轉為|到)此面|翻到這一面/.test(bEff) && /不增加計數/.test(bEff)) return false;
    if (typeof updateCounter === "function") updateCounter(`${cardObj.owner}_count`, 1);
    else gameState[`${cardObj.owner}_count`] = (Number(gameState[`${cardObj.owner}_count`]) || 0) + 1;
    cardObj.__autoTenseiCountApplied = Date.now();
    if (!window.__bsSandboxSilent && typeof showNotice === "function") {
      showNotice(`🔄 轉醒翻面至 B 面（${bCat?.name || afterNum}）：留在場上且自己計數值 +1！`);
    }
    return true;
  }
  if (typeof turnCard === "function") {
    const origTurn = turnCard;
    turnCard = function (id) {
      const preCard = gameState.cards[id];
      const preNum = String(preCard?.catalogNumber || "");
      const res = origTurn(id);
      if (!isSyncing) setTimeout(() => {
        const tc = gameState.cards[id];
        if (tc && preNum && tc.catalogNumber && tc.catalogNumber !== preNum) {
          applyTenseiAutoCountBonus(tc, preNum, String(tc.catalogNumber));
        }
        BSGameBus.emitBatch([
          { event: "AFTER_TURN_FLIP", payload: { cardId: id, owner: tc?.owner } },
          { event: "AFTER_ALLY_PLAY_OR_TURN", payload: { cardId: id, owner: tc?.owner } }
        ]);
      }, 360);
      return res;
    };
  }

  // Hook Grandwalker Skill -> capture preLv BEFORE core deduction, validate minLv/oncePerTurn, and pass overrideLv!
  const origGodSkill = window.useGrandwalkerSkill;
  if (typeof origGodSkill === "function") {
    window.useGrandwalkerSkill = function (cardId, cost, skillName) {
      const card = gameState.cards[cardId];
      const beforeCores = card ? (card.cores || 0) : 0;
      const preLv = card ? BSComputedState.getEffectiveCard(card).lv : 1;
      const preEffs = card ? (BSRuleCompiler.getEffectsForCard(card) || []) : [];
      const skillEffs = preEffs.filter(e => e.kind === "TRIGGERED" && (e.events?.includes("FLASH_WINDOW") || e.events?.includes("MAIN_STEP_ACTIVATE")) && /技/.test(e.header || ""));
      if (card && !isSyncing && skillEffs.length) {
        const minReqLv = Math.min(...skillEffs.map(e => Number(e.minLv || 0)));
        if (minReqLv > 0 && preLv < minReqLv) {
          showNotice(`此創界神技能需要 Lv${minReqLv} 或以上才可發動（目前 Lv${preLv}）！`);
          return;
        }
        gameState.usedEffectsTurn = gameState.usedEffectsTurn || {};
        const allExhausted = skillEffs.every(ef => {
          const tk = getTurnUsageKey(card, ef);
          return tk && (Number(gameState.usedEffectsTurn[tk]) || 0) >= Number(ef.maxUsesPerTurn || 1);
        });
        if (allExhausted) {
          showNotice(`本回合已發動過「${lookupCatalog(card)?.name || "創界神"}」的【${skillName || "契約技"}】（每回合 1 次）！`);
          return;
        }
      }
      const res = origGodSkill(cardId, cost, skillName);
      if (card && (card.cores || 0) < beforeCores && !isSyncing) {
        setTimeout(() => {
          const effs = BSRuleCompiler.getEffectsForCard(card) || [];
          const hasMain = effs.some(e => e.kind === "TRIGGERED" && e.events?.includes("MAIN_STEP_ACTIVATE"));
          const hasFlash = effs.some(e => e.kind === "TRIGGERED" && e.events?.includes("FLASH_WINDOW"));
          const evs = [];
          const pay = { cardId, owner: card.owner, godSkillPaid: true, overrideLv: Math.max(1, preLv) };
          if (hasMain && (!hasFlash || (gameState.currentPhase || "") === "MAIN")) {
            evs.push({ event: "MAIN_STEP_ACTIVATE", payload: pay });
          }
          if (hasFlash || !evs.length) {
            evs.push({ event: "FLASH_WINDOW", payload: pay });
          }
          BSGameBus.emitBatch(evs);
        }, 180);
      }
      return res;
    };
  }

  // Hook Magic Use -> BEFORE_MAGIC_RESOLVE Interrupt (BS70-XV04, BS75-X09)
  const origUseMagic = window.useMagicCard;
  if (typeof origUseMagic === "function") {
    window.useMagicCard = async function (cardId) {
      const mc = gameState.cards[cardId];
      if (mc && !isSyncing) {
        if (BSComputedState.getPlayerRestriction(mc.owner, "noHandUse") && mc.zone?.startsWith("hand-")) {
          showNotice("🚫 受到對手效果限制：目前不可使用手牌中的卡牌！");
          return;
        }
        if (BSComputedState.getPlayerRestriction(mc.owner, "noMagic")) {
          showNotice("🚫 受到場上效果限制：目前不可使用 Magic 卡！");
          return;
        }
        const hookRes = await BSGameBus.emitBefore("BEFORE_MAGIC_RESOLVE", { cardId, actorOwner: mc.owner });
        if (hookRes.cancelMagic) {
          moveCardToZone(mc.id, `zone-trash-${mc.owner}`);
          showNotice("🛡️ Magic 效果已被攔截並立即無效化！");
          return;
        }
      }
      return origUseMagic(cardId);
    };
  }

  // Hook Battle End + Life Cap (BS76-040) + Replacement (PB46-RV005 / BS75-CP06)
  window.handleBattleEndCleanup = handleBattleEndCleanup;
  function handleBattleEndCleanup(attackerId, blockerId = null) {
    const endAfter = getBs5Modifiers().some(m => m.scope === "battle" && m.modifier?.endAttackStepAfterBattle);
    const toDestroyIds = getBs5Modifiers().filter(m => m.scope === "battle" && m.modifier?.destroyAtBattleEnd && m.targetCardId).map(m => m.targetCardId);
    BSGameBus.emitAfter("AFTER_BATTLE_END", { cardId: attackerId || blockerId, attackerId, blockerId });
    for (let i = getBs5Modifiers().length - 1; i >= 0; i--) {
      if (getBs5Modifiers()[i].scope === "battle") getBs5Modifiers().splice(i, 1);
    }
    toDestroyIds.forEach(cid => {
      const c = gameState.cards[cid];
      if (c && c.zone?.startsWith("field-")) moveCardToZone(c.id, `zone-trash-${c.owner}`);
    });
    if (endAfter && typeof window.setGamePhase === "function") {
      setTimeout(() => window.setGamePhase("END"), 260);
    }
  }

  const origTakeLifeBattle = window.resolveBattleTakeLife;
  if (typeof origTakeLifeBattle === "function") {
    window.resolveBattleTakeLife = async function () {
      const ab = gameState.activeBattle;
      if (ab && !isSyncing) {
        const atkCard = ab.attackerId ? gameState.cards[ab.attackerId] : null;
        const atkEff = atkCard ? BSComputedState.getEffectiveCard(atkCard) : null;
        const atkCost = atkEff ? atkEff.cost : 0;
        const atkCores = atkCard ? (typeof getDisplayedCardCoreCount === "function" ? getDisplayedCardCoreCount(atkCard) : (atkCard.cores || 0)) : 0;
        const atkIsBraved = Boolean(atkCard && typeof braveChildren === "function" && braveChildren(atkCard).length > 0);

        if (BSComputedState.getPlayerRestriction(ab.defenderOwner, "opponentLifeLocked")) {
          ab.lifeDamage = 0;
          showNotice("🛡️ 場上效果生效：生命值目前鎖定不可削減！");
        }
        const minCostGuard = BSComputedState.getPlayerRestriction(ab.defenderOwner, "immuneLifeLossBelowCost");
        if (minCostGuard && atkCost < Number(minCostGuard)) {
          ab.lifeDamage = 0;
          showNotice(`🛡️ 激覇護盾生效：Cost ${minCostGuard} 以下的攻擊不會削減生命值！`);
        }
        if (BSComputedState.getPlayerRestriction(ab.defenderOwner, "lifeGuardExceptCost3to6") && (atkCost < 3 || atkCost > 6)) {
          ab.lifeDamage = 0;
          showNotice("🛡️ 神盾ノ輝生效：Cost 3～6 以外的攻擊不會削減生命值！");
        }
        const lowCoreMax = BSComputedState.getPlayerRestriction(ab.defenderOwner, "lifeGuardLowCore");
        if (lowCoreMax) {
          const hasMai = Object.values(gameState.cards).some(x => x.owner === ab.defenderOwner && (x.zone?.startsWith("field-") || x.zone?.startsWith("zone-god-") || x.isSoulState) && norm(lookupCatalog(x)?.name).includes("ヴィオレ魔"));
          if (atkCores <= Number(lowCoreMax) || (hasMai && atkIsBraved)) {
            ab.lifeDamage = 0;
            showNotice("🛡️ 護盾效果生效：本次攻擊不會削減生命值！");
          }
        }
        const guardAtkQ = BSComputedState.getPlayerRestriction(ab.defenderOwner, "lifeGuardAttackerQuery");
        if (guardAtkQ && atkCard && cardMatchesFilter(atkCard, guardAtkQ, { owner: ab.defenderOwner, sourceCard: null, payload: {}, vars: {}, asColorless: true })) {
          ab.lifeDamage = 0;
          showNotice("🛡️ 幻境／常時生命護盾生效：符合條件之對手攻擊不會削減生命值！");
        }
        const cap = BSComputedState.getPlayerRestriction(ab.defenderOwner, "maxLifeLossPerAttack");
        if (cap && Number(ab.lifeDamage || 0) > Number(cap)) {
          ab.lifeDamage = Number(cap);
          showNotice(`🛡️ 場上常時效果生效：本次攻擊生命值最多只減 ${cap} 點！`);
        }
        const hookRes = await BSGameBus.emitBefore("BEFORE_LIFE_REDUCE", { player: ab.defenderOwner, damage: ab.lifeDamage });
        if (hookRes.preventLifeLoss || hookRes.preventLifeLossIfUnpaid) {
          ab.lifeDamage = 0;
          showNotice("🛡️ 替換效果生效：本次生命值不會減少！");
        }
      }
      const atkId = ab?.attackerId;
      const defOwner = ab?.defenderOwner;
      const res = origTakeLifeBattle();
      const dmgTaken = Number(ab?.lifeDamage || 0);
      const atkCardRef = atkId ? gameState.cards[atkId] : null;
      const atkCostRef = atkCardRef ? BSComputedState.getEffectiveCard(atkCardRef).cost : 0;
      setTimeout(() => {
        if (defOwner && dmgTaken > 0) {
          if (atkCardRef && atkCostRef >= 5 && BSComputedState.getPlayerRestriction(atkCardRef.owner, "cost5AttackBurnOne")) {
            const curDefLife = Number(gameState[`${defOwner}_life`]) || 0;
            if (curDefLife > 0) {
              updateCounter(`${defOwner}_life`, -1);
              updateCounter(`${defOwner}_reserve`, 1);
              showNotice("🦀 「巨蟹武神キャンサードXV」加速效果發動：Cost 5 以上攻擊削減生命，對手生命值區再移 1 Core 至預備區！");
            }
          }
          BSGameBus.emitAfter("AFTER_LIFE_REDUCED", { player: defOwner, cardId: atkId, attackerId: atkId });
        }
        handleBattleEndCleanup(atkId);
      }, 650);
      return res;
    };
  }

  const origBpClash = window.resolveBattleBpComparison;
  if (typeof origBpClash === "function") {
    window.resolveBattleBpComparison = function (...args) {
      const ab = gameState.activeBattle;
      const atkId = ab?.attackerId;
      const blkId = ab?.blockerId;
      const defOwner = ab?.defenderOwner;
      const atkCard = atkId ? gameState.cards[atkId] : null;
      const blkCard = blkId ? gameState.cards[blkId] : null;
      const atkBp = atkCard ? BSComputedState.getEffectiveCard(atkCard).bp : 0;
      const blkBp = blkCard ? BSComputedState.getEffectiveCard(blkCard).bp : 0;
      const noDestroy = Boolean(args[0]);
      const atkWillWinSolo = !noDestroy && atkCard && blkCard && atkBp > blkBp;
      const res = origBpClash(...args);
      setTimeout(() => {
        if (atkWillWinSolo && !isSyncing && atkCard && defOwner) {
          const burnAmt = BSComputedState.getPlayerRestriction(atkCard.owner, "sagittNovaClashBurn");
          const atkNm = norm(lookupCatalog(atkCard)?.name || "");
          if (burnAmt && atkNm.includes("超龍騎神グラン・サジット・ノヴァ")) {
            const take = Math.min(Number(gameState[`${defOwner}_life`]) || 0, Number(burnAmt));
            if (take > 0) {
              updateCounter(`${defOwner}_life`, -take);
              updateCounter(`${defOwner}_reserve`, take);
              showNotice(`🔥 「最後のカード」效果發動：BP 比拼勝出，對手生命值區 ${take} 個 Core 移至預備區！`);
            }
          }
        }
        handleBattleEndCleanup(atkId, blkId);
      }, 780);
      return res;
    };
  }

  // Hook Phase & Turn End (Clear turn modifiers & skip turn support)
  const origSetPhase = window.setGamePhase;
  if (typeof origSetPhase === "function") {
    window.setGamePhase = function (phaseKey) {
      if (phaseKey === "START") {
        const curTurnNow = parseInt(gameState.turnCount, 10) || 1;
        const modsArr = getBs5Modifiers();
        for (let mi = modsArr.length - 1; mi >= 0; mi--) {
          const m = modsArr[mi];
          if (!m || m.scope === "battle" || (m.scope === "turn" && m.createdTurn != null && Number(m.createdTurn) < curTurnNow)) {
            modsArr.splice(mi, 1);
          }
        }
        gameState.usedEffectsTurn = {};
        gameState.oppDeckMillCountTurn = { p1: 0, p2: 0 };
      }
      if (phaseKey === "MAIN" && !isSyncing) {
        const turnSide = gameState.activeTurnPlayer || "p1";
        if (BSComputedState.getPlayerRestriction(turnSide, "skipNextMainStep")) {
          showNotice("⏭️ 受到對手效果（時の破壊者ロンバルディア・Ω）影響：本回合跳過主要階段，直接進入攻擊階段！");
          return window.setGamePhase("ATTACK");
        }
      }
      const prevPhaseBeforeSwitch = gameState.currentPhase || "START";
      const res = origSetPhase(phaseKey);
      if (prevPhaseBeforeSwitch === "MAIN" && phaseKey !== "MAIN") {
        const turnNow = gameState.activeTurnPlayer || "p1";
        const modsArrPh = getBs5Modifiers();
        for (let mi = modsArrPh.length - 1; mi >= 0; mi--) {
          const me = modsArrPh[mi];
          if (me && me.scope === "until_opp_next_main_end") {
            const srcOwn = me.sourceOwner || me.owner || "p1";
            if (turnNow !== srcOwn) modsArrPh.splice(mi, 1);
          }
        }
      }
      if (window.isFullManualMode && window.isFullManualMode()) return res;
      if (phaseKey === "ATTACK" && gameState.currentPhase === "ATTACK" && !isSyncing) {
        BSGameBus.emitBatch([
          { event: "PHASE_OWN_ATTACK_START", payload: { owner: gameState.activeTurnPlayer } },
          { event: "PHASE_ENEMY_ATTACK_START", payload: { owner: gameState.activeTurnPlayer } },
          { event: "PHASE_ANY_ATTACK_START", payload: { owner: gameState.activeTurnPlayer } }
        ]);
      } else if (phaseKey === "CORE" && !isSyncing) {
        BSGameBus.emitAfter("PHASE_OWN_CORE_START", { owner: gameState.activeTurnPlayer });
      } else if (phaseKey === "DRAW" && !isSyncing) {
        const turnSide = gameState.activeTurnPlayer || "p1";
        BSGameBus.emitAfter("PHASE_OWN_DRAW_START", { owner: turnSide });
        if (typeof window.triggerManualDrawPhaseSpecial === "function") {
          setTimeout(() => window.triggerManualDrawPhaseSpecial(turnSide), 380);
        }
      } else if (phaseKey === "END" && !isSyncing) {
        BSGameBus.emitBatch([
          { event: "PHASE_OWN_END_START", payload: { owner: gameState.activeTurnPlayer } },
          { event: "PHASE_ANY_END_START", payload: { owner: gameState.activeTurnPlayer } }
        ]);
      }
      return res;
    };
  }
  const origEndTurn = window.endTurnPhase;
  if (typeof origEndTurn === "function") {
    window.endTurnPhase = function (...args) {
      if (!isSyncing && !(window.isFullManualMode && window.isFullManualMode()) && BSComputedState.getPlayerRestriction(gameState.activeTurnPlayer || "p1", "noEndTurn")) {
        showNotice("🚫 受到場上效果限制：目前不可結束回合！");
        return;
      }
      const endingTurnPlayer = gameState.activeTurnPlayer || "p1";
      const modsArr = getBs5Modifiers();
      for (let mi = modsArr.length - 1; mi >= 0; mi--) {
        const modEntry = modsArr[mi];
        if (!modEntry) { modsArr.splice(mi, 1); continue; }
        if (modEntry.scope === "permanent") continue;
        if (modEntry.scope === "next_turn") {
          modEntry.scope = "turn";
          modEntry.createdTurn = (parseInt(gameState.turnCount, 10) || 1) + 1;
        } else if (modEntry.scope === "until_next_own_end") {
          const srcOwn = modEntry.sourceOwner || modEntry.owner || "p1";
          if (endingTurnPlayer === srcOwn) {
            if (modEntry.createdAtEndStep) modEntry.createdAtEndStep = false;
            else modsArr.splice(mi, 1);
          }
        } else if (modEntry.scope === "until_opp_next_main_end") {
          const srcOwn = modEntry.sourceOwner || modEntry.owner || "p1";
          if (endingTurnPlayer !== srcOwn) modsArr.splice(mi, 1);
        } else {
          modsArr.splice(mi, 1);
        }
      }
      gameState.usedEffectsTurn = {};
      gameState.oppDeckMillCountTurn = { p1: 0, p2: 0 };
      const res = origEndTurn(...args);
      if (gameState.__bs5SkipNextTurnFor && gameState.activeTurnPlayer === gameState.__bs5SkipNextTurnFor) {
        const skipped = gameState.__bs5SkipNextTurnFor;
        gameState.__bs5SkipNextTurnFor = null;
        updateRoomState();
        showNotice(`⏭️ 效果生效：已跳過 ${skipped.toUpperCase()} 的回合！`);
        if (pendingSkipNextTurnTimer) clearTimeout(pendingSkipNextTurnTimer);
        pendingSkipNextTurnTimer = setTimeout(() => {
          pendingSkipNextTurnTimer = null;
          origEndTurn(...args);
        }, 350);
      }
      return res;
    };
  }

  function canPreserveExistingCatalogAst(effInput, jsonInput) {
    if (!effInput || !jsonInput) return false;
    const rawJson = (jsonInput.value || "").trim();
    if (!rawJson) return false;
    const origEff = effInput.dataset.origEffect;
    try {
      const parsed = JSON.parse(rawJson);
      if (Array.isArray(parsed) && parsed.some(e => e && e.customEdited)) return true;
      if (origEff === undefined) return false;
      if (norm(effInput.value) !== norm(origEff)) return false;
      return Array.isArray(parsed) && parsed.length > 0 && parsed.some(e => Number(e?.schema || 0) >= 20);
    } catch {
      return false;
    }
  }

  // Auto-compile on single card save (Zero manual JSON! Preserves v24 AST when effect text is unchanged)
  const origSaveCatalog = saveCatalogCard;
  saveCatalogCard = async function (event) {
    const effInput = document.getElementById("catalog-effect");
    const jsonInput = document.getElementById("catalog-structured-effects");
    if (!window.__bs6SkipOfflineRecompile && effInput && jsonInput && effInput.value.trim() && !canPreserveExistingCatalogAst(effInput, jsonInput)) {
      const autoAst = BSRuleCompiler.compileCard({
        number: document.getElementById("catalog-number")?.value || "",
        name: document.getElementById("catalog-name")?.value || "",
        type: document.getElementById("catalog-type")?.value || "",
        attribute: document.getElementById("catalog-attribute")?.value || "",
        family: document.getElementById("catalog-family")?.value || "",
        effect: effInput.value
      });
      const check = BSRuleCompiler.validate(autoAst);
      if (check.ok && autoAst.length) jsonInput.value = JSON.stringify(autoAst);
    }
    return origSaveCatalog(event);
  };

  // Export lightweight pre-compile text & existing AST backup (.json, no images!)
  window.exportPreCompileCatalogBackup = async function () {
    await ensureCatalogData(false);
    const list = (catalogEntries || []).map(c => ({
      number: c.number,
      name: c.name || "",
      type: c.type || "",
      effect: c.effect || "",
      structuredEffects: Array.isArray(c.structuredEffects) ? c.structuredEffects : []
    }));
    if (!list.length) return showNotice("目前卡池沒有可匯出的資料。");
    const info = typeof window.detectCatalogEffectsVersion === "function" ? window.detectCatalogEffectsVersion() : {};
    const payload = {
      app: "BS_STRUCTURED_EFFECTS_IMPORT",
      backupType: "pre_compile_backup",
      version: info.version || AST_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      count: list.length,
      cards: list
    };
    const dateTag = new Date().toISOString().slice(0, 10);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `BS_編譯前效果文字備份_${dateTag}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    showNotice(`已匯出「BS_編譯前效果文字備份_${dateTag}.json」（共 ${list.length} 張卡片之原始效果文字與現有結構化效果，不含圖片）。若之後想反悔還原，直接點「⚡ 導入結構化效果」選回此檔案即可！`);
  };

  // Safe incremental auto-compile: ONLY compiles cards missing verified AST (never overwrites v24+/v25 or customEdited cards!)
  window.autoCompileEntireCatalogToAst = async function () {
    await ensureCatalogData(false);
    const isProtectedCard = (c) => Array.isArray(c?.structuredEffects) && c.structuredEffects.some(e => e && (e.customEdited || Number(e.schema || 0) >= 24));
    const targets = catalogEntries.filter(c => c?.effect && !isProtectedCard(c));
    const protectedCount = catalogEntries.length - targets.length;
    if (!targets.length) {
      return showNotice(`🛡️ 保護機制生效：目前卡池共 ${catalogEntries.length} 張卡片均已具備精修版／自定義 AST，無須離線編譯覆寫！`);
    }
    const ok = confirm(
      `偵測到 ${targets.length} 張尚未建立新版 AST 的卡片（其餘 ${protectedCount} 張精修版／手動編輯卡將自動跳過、絕不覆寫）。\n\n` +
      `確定只針對這 ${targets.length} 張新卡執行離線自動編譯並同步至雲端嗎？`
    );
    if (!ok) return;
    const items = [];
    let failCount = 0;
    for (const c of targets) {
      const ast = BSRuleCompiler.compileCard(c);
      if (BSRuleCompiler.validate(ast).ok && ast.length) items.push({ number: c.number, structuredEffects: ast });
      else if (ast.length) failCount++;
    }
    if (!items.length) return showNotice("待補編卡片中沒有可編譯的效果文字。");
    const cloud = await catalogCloud();
    catalogStatus(`🤖 正在補編 ${items.length} 張新卡至 v${AST_SCHEMA_VERSION} AST（已保護 ${protectedCount} 張既有精修卡）…`);
    const res = await cloud.batchPatchStructuredEffects(items, (done, total) => {
      catalogStatus(`🤖 補編寫入 v${AST_SCHEMA_VERSION} AST 中 (${done}/${total})…`);
    }, { version: AST_SCHEMA_VERSION });
    if (res?.updatedMap) {
      for (const c of catalogEntries) {
        const p = res.updatedMap.get(c.number);
        if (p) {
          c.structuredEffects = p.structuredEffects;
          c.revision = p.revision;
          delete c.__bs5CompiledCache;
        }
      }
    }
    await indexCatalogImages();
    if (typeof window.updateCatalogEffectsVersionUI === "function") window.updateCatalogEffectsVersionUI();
    showNotice(`🤖 增量自動補編完成！已為 ${res.count} 張新卡建立 v${AST_SCHEMA_VERSION} AST，並完整保留 ${protectedCount} 張原有精修／手動編輯卡（驗證失敗 ${failCount} 張）。`);
  };

  const actionsBar = document.querySelector("#card-db-modal .card-db-actions");
  if (actionsBar && !document.getElementById("btn-bs5-autocompile")) {
    const btn = document.createElement("button");
    btn.id = "btn-bs5-autocompile";
    btn.type = "button";
    btn.style.cssText = "border-color:rgba(52,211,153,0.85);color:#a7f3d0;background:rgba(6,78,59,0.72);font-weight:900";
    btn.textContent = `🤖 一鍵自動編譯全卡池 (v${AST_SCHEMA_VERSION} AST)`;
    btn.title = `將卡池內所有效果文字自動編譯為嚴格驗證的 v${AST_SCHEMA_VERSION} AST 並同步雲端（若已匯入 BS_AST_v20.json 則無須重複點擊）`;
    btn.onclick = () => window.autoCompileEntireCatalogToAst();
    actionsBar.appendChild(btn);
  }
  if (actionsBar && !document.getElementById("btn-bs5-backup-effects")) {
    const bBtn = document.createElement("button");
    bBtn.id = "btn-bs5-backup-effects";
    bBtn.type = "button";
    bBtn.style.cssText = "border-color:rgba(251,191,36,0.85);color:#fde68a;background:rgba(120,53,15,0.68);font-weight:900";
    bBtn.textContent = "💾 導出編譯前文字備份";
    bBtn.title = "匯出所有卡片目前的原始效果文字與現有結構化效果（極輕量純文字 .json，不含圖片），方便隨時反悔還原";
    bBtn.onclick = () => window.exportPreCompileCatalogBackup();
    actionsBar.appendChild(bBtn);
  }

  // Main Step Active Trigger helpers + Field card ⚡ 發動 button (e.g. BS70-CP01 契約域, PX26-19 Lv2 主要步驟)
  window.getCardGodActiveFlashEffects = function (card) {
    if (!card || card.isFaceDown || card.isSoulState || !card.zone?.startsWith("zone-god-")) return [];
    const effs = BSRuleCompiler.getEffectsForCard(card);
    return effs.filter(e => {
      if (e.kind !== "TRIGGERED" || !Array.isArray(e.events) || !e.events.includes("FLASH_WINDOW")) return false;
      if (e.fromSoulState || e.fromHandFlash || e.fromHandAccel || e.fromTrashFlash) return false;
      const hdr = String(e.header || "");
      // Exclude Core-cost God/Contract skills already rendered as skills[] buttons
      if (/【?(?:神技|契約技)\s*[:：]\s*\d+/.test(hdr)) return false;
      return true;
    });
  };

  window.activateCardSpecificGodEffect = async function (cardId, ef) {
    const card = gameState.cards[cardId];
    if (!card || !ef) return { ok: false };
    const curLv = BSComputedState.getEffectiveCard(card).lv || 1;
    if (ef.minLv && curLv < Number(ef.minLv)) {
      showNotice(`此效果需要 Lv${ef.minLv} 或以上（目前 Lv${curLv}）！`);
      return { ok: false };
    }
    const curPh = gameState.currentPhase || "";
    if (ef.onlyPhase && curPh && curPh !== ef.onlyPhase) {
      showNotice(`此效果僅能在 ${ef.onlyPhase} 階段發動！`);
      return { ok: false };
    }
    if (ef.phaseOwner === "self" && card.owner !== (gameState.activeTurnPlayer || "p1")) {
      showNotice("此效果僅能在自己的回合發動！");
      return { ok: false };
    }
    const tKey = getTurnUsageKey(card, ef);
    const maxU = Number(ef.maxUsesPerTurn || (tKey ? 1 : 0));
    if (tKey && (Number(gameState.usedEffectsTurn?.[tKey]) || 0) >= maxU) {
      showNotice(`⏳ 本回合已達次數上限（${ef.header || "主動效果"}）！`);
      return { ok: false };
    }
    const ctx = { owner: card.owner, sourceCard: card, sourceEffect: ef, payload: { cardId: card.id, owner: card.owner }, vars: {}, eventResult: {}, isRootClick: true };
    if (ef.condition && !evalCondition(ef.condition, ctx)) {
      showNotice(`尚未滿足發動條件（${ef.header || "主動效果"}）！`);
      return { ok: false };
    }
    if (tKey) {
      gameState.usedEffectsTurn = gameState.usedEffectsTurn || {};
      gameState.usedEffectsTurn[tKey] = (Number(gameState.usedEffectsTurn[tKey]) || 0) + 1;
      updateRoomState();
    }
    return executeAstNode(ef.script, ctx);
  };

  window.getCardMainStepEffects = function (card) {
    if (!card || card.isFaceDown || card.isSoulState) return [];
    const effs = BSRuleCompiler.getEffectsForCard(card).filter(e =>
      e.kind === "TRIGGERED" && Array.isArray(e.events) && e.events.includes("MAIN_STEP_ACTIVATE")
    );
    return effs;
  };

  window.activateCardMainStepEffect = function (cardId) {
    const card = gameState.cards[cardId];
    if (!card || card.isFaceDown || card.isSoulState) return;
    if ((gameState.currentPhase || "") !== "MAIN" || (gameState.activeTurnPlayer || "p1") !== card.owner) {
      showNotice("⏳ 此效果只能在自己的【主要階段】發動！");
      return;
    }
    const effs = window.getCardMainStepEffects(card);
    if (!effs.length) return;
    const curLv = BSComputedState.getEffectiveCard(card).lv;
    const eligible = effs.filter(ef => !(ef.minLv > 0 && curLv < ef.minLv));
    if (!eligible.length) {
      const needLv = Math.min(...effs.map(e => Number(e.minLv || 1)));
      showNotice(`此主要步驟效果需要 Lv${needLv} 或以上（目前 Lv${curLv}）！`);
      return;
    }
    BSGameBus.emitAfter("MAIN_STEP_ACTIVATE", { cardId: card.id, owner: card.owner });
  };

  function updateFieldMainActButton(el, card) {
    if (!el || !card) return;
    const isFieldCard = !(window.isFullManualMode && window.isFullManualMode()) && Boolean(card.zone?.startsWith("field-") && !card.isFaceDown && !card.isSoulState && !card.braveHostId && !card.adventHostId);
    const inOwnMain = (gameState.currentPhase || "") === "MAIN" && (gameState.activeTurnPlayer || "p1") === card.owner;
    const mainEffs = isFieldCard ? window.getCardMainStepEffects(card) : [];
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
          e.preventDefault(); e.stopPropagation();
          window.activateCardMainStepEffect(card.id);
        };
        el.append(btn);
      }
      const curLv = BSComputedState.getEffectiveCard(card).lv;
      const lvOk = mainEffs.some(ef => !(ef.minLv > 0 && curLv < ef.minLv));
      btn.style.opacity = lvOk ? "1" : "0.5";
      btn.title = lvOk ? "點擊發動此卡的【主要步驟】效果" : "等級不足，無法發動主要步驟效果";
    } else {
      btn?.remove();
    }
  }

  const previewMainActBtn = document.createElement("button");
  previewMainActBtn.id = "preview-main-act-btn";
  previewMainActBtn.type = "button";
  previewMainActBtn.textContent = "⚡ 發動效果";
  previewMainActBtn.className = "hidden pointer-events-auto";
  previewMainActBtn.onpointerdown = e => e.stopPropagation();
  previewMainActBtn.onclick = e => {
    e.preventDefault(); e.stopPropagation();
    const cid = activePreviewCardId;
    hideCardPreview();
    if (cid) window.activateCardMainStepEffect(cid);
  };
  document.getElementById("preview-action-row")?.append(previewMainActBtn);

  const origAttachMiniV5 = attachMiniTranslation;
  attachMiniTranslation = function (el, img, cardId) {
    origAttachMiniV5(el, img, cardId);
    if (el && cardId && gameState.cards[cardId]) updateFieldMainActButton(el, gameState.cards[cardId]);
  };
  const origSyncTurnV5 = syncTurnPreview;
  syncTurnPreview = function () {
    origSyncTurnV5();
    const c = activePreviewCardId ? gameState.cards[activePreviewCardId] : null;
    const inOwnMain = c && (gameState.currentPhase || "") === "MAIN" && (gameState.activeTurnPlayer || "p1") === c.owner;
    const show = Boolean(c && c.zone?.startsWith("field-") && !c.isFaceDown && !c.isSoulState && inOwnMain && controlMode !== "PC" && window.getCardMainStepEffects(c).length > 0);
    previewMainActBtn.classList.toggle("hidden", !show);
  };
  BSHookRegistry.register("preview:hide", () => {
    previewMainActBtn.classList.add("hidden");
  }, { id: "bs5MainAct:hidePreview", priority: 90 });
  BSHookRegistry.register("ui:afterUpdate", () => {
    Object.values(gameState.cards).forEach(c => {
      if (c.zone?.startsWith("field-")) {
        const el = document.getElementById(c.id);
        if (el && el.classList.contains("mini-translation-source")) updateFieldMainActButton(el, c);
      }
    });
    renderBs5OpponentMirrorHud();
  }, { id: "bs5MainAct:afterUpdate", priority: 90 });
  const origApplyStateV5 = window.applyGameState;
  window.applyGameState = function (state) {
    origApplyStateV5(state);
    BSGameBus.syncUsedGameEffectsFromState();
    renderBs5OpponentMirrorHud();
  };

  // Wire remaining AST v19 Modifier enforcements (count lock, life lock, double block, low-cost attack tax, reserve/life use tax)
  const origUpdateCounterV5 = window.updateCounter;
  if (typeof origUpdateCounterV5 === "function") {
    window.updateCounter = function (key, delta) {
      if (window.isFullManualMode && window.isFullManualMode()) return origUpdateCounterV5(key, delta);
      if ((key === "p1_count" || key === "p2_count") && delta !== 0 && !isSyncing) {
        const side = key.startsWith("p2") ? "p2" : "p1";
        const lockAt = BSComputedState.getPlayerRestriction(side, "lockEnemyCountAt");
        if (lockAt) {
          showNotice(`🚫 受到場上效果限制：${side.toUpperCase()} 計數值目前視為 ${lockAt} 且不可增減！`);
          return;
        }
      }
      if ((key === "p1_life" || key === "p2_life") && delta !== 0 && !isSyncing) {
        const side = key.startsWith("p2") ? "p2" : "p1";
        if (BSComputedState.getPlayerRestriction(side, "opponentLifeLocked")) {
          showNotice(`🛡️ 受到場上效果影響：${side.toUpperCase()} 生命值目前不可增減！`);
          return;
        }
      }
      return origUpdateCounterV5(key, delta);
    };
  }

  const origDeclareAtkV5 = window.declareAttackBattle;
  if (typeof origDeclareAtkV5 === "function") {
    window.declareAttackBattle = function (attackerId) {
      const atk = gameState.cards[attackerId];
      if (atk && !isSyncing) {
        if (BSComputedState.getEffectiveCard(atk).cantAttackOrBlock) {
          showNotice("🚫 受到場上效果限制：此卡目前不可進行攻擊！");
          return;
        }
        const lowTax = BSComputedState.getPlayerRestriction(atk.owner, "enemyLowCostAttackTax");
        const atkCost = getCardBaseCost(lookupCatalog(atk));
        if (lowTax && atkCost <= Number(lowTax.maxCost ?? 5)) {
          showNotice(`⚠️ 場上效果提醒（如封印大地:海）：Cost ${atkCost} 以下攻擊須將預備區 ${lowTax.reserveToTrash || 1} Core 移至廢棄區！`);
        }
        const eff = BSComputedState.getEffectiveCard(atk);
        if (eff.doubleBlockRequired) {
          showNotice(`⚔️ 雙體防禦效果生效：對手若防禦「${eff.cat?.name || ""}」必須同時以 2 張 Spirit 防禦！`);
        }
      }
      return origDeclareAtkV5(attackerId);
    };
  }

  const origUseMagicTaxV5 = window.useMagicCard;
  if (typeof origUseMagicTaxV5 === "function") {
    window.useMagicCard = async function (cardId) {
      const mc = gameState.cards[cardId];
      if (mc && !isSyncing) {
        const zPropLockMagic = BSComputedState.isCardBlockedByZonePropLock(mc.owner, mc);
        if (zPropLockMagic) {
          showNotice(zPropLockMagic.reason);
          return;
        }
        const maTax = BSComputedState.getMagicAccelReserveTax(mc.owner);
        if (maTax && maTax.tax > 0) {
          const curRes = Number(gameState[`${mc.owner}_reserve`] || 0);
          if (curRes < maTax.tax) {
            showNotice(`🚫 受到對手場上效果限制（${maTax.label}）：預備區不足 ${maTax.tax} 個 Core 移至廢棄區，無法使用此 Magic 卡！`);
            return;
          }
          updateCounter(`${mc.owner}_reserve`, -maTax.tax);
          updateCounter(`${mc.owner}_trash_core`, maTax.tax);
          showNotice(`⚠️ 場上效果生效（${maTax.label}）：已將預備區 ${maTax.tax} 個 Core 移至廢棄區以使用此 Magic！`);
        }
        const rTax = BSComputedState.getPlayerRestriction(mc.owner, "coreTaxReserveToTrash");
        if (rTax) showNotice(`⚠️ 場上效果提醒：使用 Magic／加速須額外從預備區移 ${rTax} Core 至廢棄區！`);
        const lTax = BSComputedState.getPlayerRestriction(mc.owner, "cardUseTaxLifeToSpace");
        if (lTax) showNotice(`⚠️ 場上效果提醒：使用手牌須將自己生命值區 ${lTax} Core 移至空間！`);
        const mLifeTax = BSComputedState.getPlayerRestriction(mc.owner, "magicTaxLifeToReserve");
        if (mLifeTax && getCardBaseCost(lookupCatalog(mc)) <= Number(mLifeTax.maxCost ?? 4)) {
          const reqLife = Number(mLifeTax.lifeCost ?? 2);
          const curLife = Number(gameState[`${mc.owner}_life`] || 0);
          if (curLife < reqLife) {
            showNotice(`🚫 受到對手場上效果限制：使用 Cost ${mLifeTax.maxCost} 以下 Magic 須將自己生命值 ${reqLife} 個 Core 移至預備區（生命值不足）！`);
            return;
          }
          updateCounter(`${mc.owner}_life`, -reqLife);
          updateCounter(`${mc.owner}_reserve`, reqLife);
          showNotice(`⚠️ 場上效果生效：已將自己生命值 ${reqLife} 個 Core 移至預備區以使用此 Magic！`);
        }
      }
      return origUseMagicTaxV5(cardId);
    };
  }

  // =========================================================================
  // v6.0 Magic Cast Resolver + Non-Grandwalker Field ⚡Flash Activation Button
  // =========================================================================
  window.onBs6MagicCastResolved = function (cardId) {
    if (window.isFullManualMode && window.isFullManualMode()) return;
    const card = gameState.cards[cardId];
    if (!card || isSyncing) return;
    const effs = BSRuleCompiler.getEffectsForCard(card).filter(e => e.kind === "TRIGGERED");
    const isMain = (gameState.currentPhase || "") === "MAIN" && (gameState.activeTurnPlayer || "p1") === card.owner;
    const batch = [];
    if (isMain && effs.some(e => e.events?.includes("MAIN_WINDOW"))) {
      batch.push({ event: "MAIN_WINDOW", payload: { cardId: card.id, owner: card.owner } });
    }
    if (effs.some(e => e.events?.includes("FLASH_WINDOW"))) {
      batch.push({ event: "FLASH_WINDOW", payload: { cardId: card.id, owner: card.owner } });
    }
    if (batch.length) {
      BSGameBus.emitBatch(batch);
    }
    const checkTrash = () => {
      if (isResolvingStandby || standbyQueue.length > 0) {
        setTimeout(checkTrash, 350);
        return;
      }
      const cur = gameState.cards[cardId];
      if (cur && cur.zone === `field-${cur.owner}`) {
        moveCardToZone(cur.id, `zone-trash-${cur.owner}`);
      }
    };
    setTimeout(checkTrash, 550);
  };

  window.getCardFieldFlashEffects = function (card) {
    if (!card || card.isFaceDown) return [];
    const inSoul = Boolean(card.isSoulState);
    const inMir = Boolean(!inSoul && card.zone?.startsWith("zone-burst-"));
    const inFld = Boolean(card.zone?.startsWith("field-"));
    if (!inFld && !inMir && !inSoul) return [];
    if ((gameState.currentPhase || "") !== "ATTACK") return [];
    const activeSide = gameState.activeTurnPlayer || "p1";
    const ownEffs = BSRuleCompiler.getEffectsForCard(card).filter(e => {
      if (e.kind !== "TRIGGERED" || !Array.isArray(e.events) || !e.events.includes("FLASH_WINDOW")) return false;
      if (e.fromHandAccel || e.fromHandChange || e.fromTrashFlash) return false;
      if (inSoul && !e.fromSoulState) return false;
      const isMirEff = isMirageEffectMeta(e);
      if (inMir ? !isMirEff : isMirEff) return false;
      if (e.phaseOwner === "self" && card.owner !== activeSide) return false;
      if (e.phaseOwner === "opponent" && card.owner === activeSide) return false;
      return true;
    });
    if (inFld && typeof braveChildren === "function") {
      braveChildren(card).forEach(b => {
        if (b.isFaceDown) return;
        BSRuleCompiler.getEffectsForCard(b).forEach(e => {
          if (e.kind === "TRIGGERED" && Array.isArray(e.events) && e.events.includes("FLASH_WINDOW") && e.requireBrave) {
            if (e.phaseOwner === "self" && card.owner !== activeSide) return;
            if (e.phaseOwner === "opponent" && card.owner === activeSide) return;
            ownEffs.push(e);
          }
        });
      });
    }
    return ownEffs;
  };

  window.getCardHandAccelEffects = function (card) {
    if (!card || !card.zone?.startsWith("hand-")) return [];
    const ph = gameState.currentPhase || "";
    if (ph !== "ATTACK" && ph !== "MAIN") return [];
    const activeTurnSide = gameState.activeTurnPlayer || "p1";
    const cat = lookupCatalog(card);
    const hasAccelOrChangeText = /【(?:加速|アクセル|變換|チェンジ)/.test(String(cat?.effect || ""));
    return BSRuleCompiler.getEffectsForCard(card).filter(e => {
      if (e.kind !== "TRIGGERED" || !(e.fromHandAccel || e.fromHandChange || e.fromHandFlash)) return false;
      if (e.fromHandTrigger) return false;
      if (e.fromHandFlash) {
        if (e.onlyPhase && ph !== e.onlyPhase) return false;
        if (e.phaseOwner === "self" && card.owner !== activeTurnSide) return false;
        if (e.phaseOwner === "opponent" && card.owner === activeTurnSide) return false;
      } else if (!e.customEdited && !hasAccelOrChangeText) {
        return false;
      }
      if (Array.isArray(e.events) && e.events.length && !e.events.includes("FLASH_WINDOW") && !e.events.includes("MAIN_WINDOW")) return false;
      return true;
    });
  };

  window.activateCardHandAccel = async function (cardId) {
    const card = gameState.cards[cardId];
    if (!card || !card.zone?.startsWith("hand-")) return;
    if (BSComputedState.getPlayerRestriction(card.owner, "noHandUse")) {
      showNotice("🚫 受到對手效果限制：目前不可使用手牌中的卡牌！");
      return;
    }
    if (BSComputedState.getPlayerRestriction(card.owner, "noMagic")) {
      showNotice("🚫 受到場上效果限制：目前不可使用【加速】效果！");
      return;
    }
    const zPropLockAccel = BSComputedState.isCardBlockedByZonePropLock(card.owner, card);
    if (zPropLockAccel) {
      showNotice(zPropLockAccel.reason);
      return;
    }
    const maTaxAccel = BSComputedState.getMagicAccelReserveTax(card.owner);
    if (maTaxAccel && maTaxAccel.tax > 0) {
      const curRes = Number(gameState[`${card.owner}_reserve`] || 0);
      if (curRes < maTaxAccel.tax) {
        showNotice(`🚫 受到對手場上效果限制（${maTaxAccel.label}）：預備區不足 ${maTaxAccel.tax} 個 Core 移至廢棄區，無法使用《加速》！`);
        return;
      }
      updateCounter(`${card.owner}_reserve`, -maTaxAccel.tax);
      updateCounter(`${card.owner}_trash_core`, maTaxAccel.tax);
      showNotice(`⚠️ 場上效果生效（${maTaxAccel.label}）：已將預備區 ${maTaxAccel.tax} 個 Core 移至廢棄區以使用《加速》！`);
    }
    const effs = window.getCardHandAccelEffects(card);
    if (!effs.length) return;
    BSGameBus.emitAfter("FLASH_WINDOW", { cardId: card.id, owner: card.owner, fromHandAccel: true });
  };

  window.activateCardTrashFlash = function (cardId) {
    const card = gameState.cards[cardId];
    if (!card || !card.zone?.startsWith("zone-trash-")) return;
    if (typeof closeZoneModal === "function") closeZoneModal();
    BSGameBus.emitAfter("FLASH_WINDOW", { cardId: card.id, owner: card.owner, fromTrash: true });
  };

  window.activateCardFieldFlashEffect = function (cardId) {
    const card = gameState.cards[cardId];
    if (!card || card.isFaceDown) return;
    const effs = window.getCardFieldFlashEffects(card);
    if (!effs.length) return;
    const curLv = BSComputedState.getEffectiveCard(card).lv;
    if (!card.isSoulState && !effs.some(ef => !(ef.minLv > 0 && curLv < ef.minLv))) {
      const needLv = Math.min(...effs.map(e => Number(e.minLv || 1)));
      showNotice(`此 Flash 效果需要 Lv${needLv} 或以上（目前 Lv${curLv}）！`);
      return;
    }
    BSGameBus.emitAfter("FLASH_WINDOW", { cardId: card.id, owner: card.owner });
  };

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
  window.layoutCardMiniButtons = layoutCardMiniButtons;

  // Re-measure exact pixel widths when hovering/focusing a card on desktop
  document.addEventListener("mouseenter", e => {
    const cardEl = e.target?.classList?.contains("mini-translation-source") ? e.target : null;
    if (cardEl) layoutCardMiniButtons(cardEl);
  }, true);
  document.addEventListener("focusin", e => {
    const cardEl = e.target?.closest?.(".mini-translation-source");
    if (cardEl) layoutCardMiniButtons(cardEl);
  }, true);

  function updateFieldFlashButton(el, card) {
    if (!el || !card) return;
    const show = !(window.isFullManualMode && window.isFullManualMode()) && Boolean((card.zone?.startsWith("field-") || card.zone?.startsWith("zone-burst-")) && !card.isFaceDown && !card.braveHostId && !card.adventHostId && window.getCardFieldFlashEffects(card).length > 0);
    el.classList.toggle("has-flash-act", show);
    let btn = el.querySelector(":scope > .mini-flash-act-btn");
    if (show) {
      if (!btn) {
        btn = document.createElement("button");
        btn.type = "button";
        btn.className = "mini-translate-btn mini-flash-act-btn";
        btn.textContent = "⚡Flash";
        btn.draggable = false;
        ["pointerdown", "mousedown", "dblclick", "dragstart"].forEach(ev => btn.addEventListener(ev, e => e.stopPropagation()));
        btn.onclick = e => {
          e.preventDefault(); e.stopPropagation();
          window.activateCardFieldFlashEffect(card.id);
        };
        el.append(btn);
      }
    } else {
      btn?.remove();
    }
    layoutCardMiniButtons(el);
  }

  function updateHandAccelButton(el, card) {
    if (!el || !card) return;
    const isOppHand = el.closest(".opponent-hand");
    const show = !(window.isFullManualMode && window.isFullManualMode()) && Boolean(!isOppHand && card.zone?.startsWith("hand-") && window.getCardHandAccelEffects(card).length > 0);
    el.classList.toggle("has-accel-act", show);
    let btn = el.querySelector(":scope > .mini-accel-btn");
    if (show) {
      if (!btn) {
        btn = document.createElement("button");
        btn.type = "button";
        btn.className = "mini-translate-btn mini-accel-btn";
        const _isChg = window.getCardHandAccelEffects(card).some(e => e.fromHandChange);
        btn.textContent = _isChg ? "⚡變換" : "⚡加速";
        btn.draggable = false;
        ["pointerdown", "mousedown", "dblclick", "dragstart"].forEach(ev => btn.addEventListener(ev, e => e.stopPropagation()));
        btn.onclick = e => { e.preventDefault(); e.stopPropagation(); window.activateCardHandAccel(card.id); };
        el.append(btn);
      }
    } else {
      btn?.remove();
    }
    layoutCardMiniButtons(el);
  }

  const previewFlashActBtn = document.createElement("button");
  previewFlashActBtn.id = "preview-flash-act-btn";
  previewFlashActBtn.type = "button";
  previewFlashActBtn.textContent = "⚡ Flash";
  previewFlashActBtn.className = "hidden pointer-events-auto";
  previewFlashActBtn.onpointerdown = e => e.stopPropagation();
  previewFlashActBtn.onclick = e => {
    e.preventDefault(); e.stopPropagation();
    const cid = activePreviewCardId;
    hideCardPreview();
    if (cid) window.activateCardFieldFlashEffect(cid);
  };
  const previewAccelBtn = document.createElement("button");
  previewAccelBtn.id = "preview-accel-btn";
  previewAccelBtn.type = "button";
  previewAccelBtn.textContent = "⚡ 加速";
  previewAccelBtn.className = "hidden pointer-events-auto";
  previewAccelBtn.onpointerdown = e => e.stopPropagation();
  previewAccelBtn.onclick = e => {
    e.preventDefault(); e.stopPropagation();
    const cid = activePreviewCardId;
    hideCardPreview();
    if (cid) window.activateCardHandAccel(cid);
  };
  document.getElementById("preview-action-row")?.append(previewFlashActBtn, previewAccelBtn);

  const origSyncTurnV68 = syncTurnPreview;
  syncTurnPreview = function () {
    origSyncTurnV68();
    const c = activePreviewCardId ? gameState.cards[activePreviewCardId] : null;
    const isMob = controlMode !== "PC";
    const showFlash = Boolean(isMob && c && (c.zone?.startsWith("field-") || c.zone?.startsWith("zone-burst-")) && !c.isFaceDown && !c.isSoulState && !c.braveHostId && !c.adventHostId && window.getCardFieldFlashEffects(c).length > 0);
    const showAccel = Boolean(isMob && c && c.zone?.startsWith("hand-") && !c.isFaceDown && window.getCardHandAccelEffects(c).length > 0);
    previewFlashActBtn.classList.toggle("hidden", !showFlash);
    previewAccelBtn.classList.toggle("hidden", !showAccel);
  };
  BSHookRegistry.register("preview:hide", () => {
    previewFlashActBtn.classList.add("hidden");
    previewAccelBtn.classList.add("hidden");
  }, { id: "bs6FlashAccel:hidePreview", priority: 95 });

  const origAttachMiniV6 = attachMiniTranslation;
  attachMiniTranslation = function (el, img, cardId) {
    origAttachMiniV6(el, img, cardId);
    if (el && cardId && gameState.cards[cardId]) {
      const c = gameState.cards[cardId];
      if (c.zone?.startsWith("field-") || (c.zone?.startsWith("zone-burst-") && !c.isFaceDown)) updateFieldFlashButton(el, c);
      else if (c.zone?.startsWith("hand-")) updateHandAccelButton(el, c);
    }
    if (el) layoutCardMiniButtons(el);
  };
  BSHookRegistry.register("ui:afterUpdate", () => {
    Object.values(gameState.cards).forEach(c => {
      const el = document.getElementById(c.id);
      if (!el) return;
      if (c.zone?.startsWith("field-") || (c.zone?.startsWith("zone-burst-") && !c.isFaceDown)) {
        updateFieldFlashButton(el, c);
        el.querySelector(":scope > .mini-accel-btn")?.remove();
        el.classList.remove("has-accel-act");
      } else if (c.zone?.startsWith("hand-")) {
        el.querySelector(":scope > .mini-flash-act-btn")?.remove();
        el.classList.remove("has-flash-act");
        updateHandAccelButton(el, c);
      } else {
        el.querySelector(":scope > .mini-flash-act-btn")?.remove();
        el.querySelector(":scope > .mini-accel-btn")?.remove();
        el.classList.remove("has-flash-act", "has-accel-act");
      }
      if (el.classList.contains("mini-translation-source")) layoutCardMiniButtons(el);
    });
  }, { id: "bs6FlashAccel:afterUpdate", priority: 95 });

  // Inject ⚡Flash button inside Trash Zone View Modal for Trash Flash cards (BSC50-XV03, BS57-X02)
  const origRenderZoneModalV63 = renderZoneModalContent;
  renderZoneModalContent = function () {
    origRenderZoneModalV63();
    if (!currentModalInfo || currentModalInfo.type !== "trash") return;
    const listEl = document.getElementById("zone-view-list");
    if (!listEl) return;
    const trashIds = getTrashCards(currentModalInfo.player).slice().reverse().map(c => c.id);
    [...listEl.children].forEach((tile, idx) => {
      const cid = trashIds[idx];
      const card = cid ? gameState.cards[cid] : null;
      if (!card) return;
      const hasTrashFlash = BSRuleCompiler.getEffectsForCard(card).some(e => e.kind === "TRIGGERED" && e.fromTrashFlash);
      if (!hasTrashFlash) return;
      const fBtn = document.createElement("button");
      fBtn.type = "button";
      fBtn.className = "w-full mt-1 py-1 px-2 text-[10px] font-black rounded-sm bg-purple-900/90 hover:bg-purple-500 text-purple-100 hover:text-black border border-purple-400/75 cursor-pointer transition-colors";
      fBtn.textContent = "⚡ 發動廢棄區 Flash";
      fBtn.onclick = e => { e.stopPropagation(); window.activateCardTrashFlash(cid); };
      tile.appendChild(fBtn);
    });
  };

  window.isCardProtectedFromSourceEffect = function (targetCard, ctx, actionKind = "") {
    if (!targetCard || !ctx || targetCard.owner === ctx.owner) return null;
    const srcCard = ctx.sourceCard || null;
    const eff = BSComputedState.getEffectiveCard(targetCard);
    const activeUnprev = ctx.__activeUnpreventable || null;
    const globalUnprev = Boolean((srcCard && BSComputedState.getEffectiveCard(srcCard).unpreventable) || BSComputedState.getPlayerRestriction(ctx.owner, "unpreventable"));
    if (globalUnprev || (activeUnprev?.active && activeUnprev.mode === "all")) return null;
    if (activeUnprev?.active && activeUnprev.mode === "except") {
      const defCat = lookupCatalog(targetCard) || {};
      const defType = String(defCat.type || "").toLowerCase();
      const defTags = new Set();
      if (targetCard.zone?.startsWith("zone-god-") || defType.includes("創界神") || defType.includes("契約神")) defTags.add("god");
      if (defType.includes("nexus") || defType.includes("ネクサス")) defTags.add("nexus");
      if (defType.includes("spirit") || defType.includes("スピリット")) defTags.add("spirit");
      if (defType.includes("ultimate") || defType.includes("アルティメット")) defTags.add("ultimate");
      if (defType.includes("magic") || defType.includes("マジック")) defTags.add("magic");
      if (defType.includes("brave") || defType.includes("ブレイヴ")) defTags.add("brave");
      (eff.colors || []).forEach(col => {
        const cm = { "紅": "red", "紫": "purple", "綠": "green", "白": "white", "黃": "yellow", "藍": "blue" };
        if (cm[col]) defTags.add(cm[col]);
      });
      const exList = Array.isArray(activeUnprev.exceptSources) ? activeUnprev.exceptSources : [];
      const isExceptedDef = exList.some(k => defTags.has(k));
      if (!isExceptedDef) return null;
    }
    const ignoreWhite = Boolean((srcCard && BSComputedState.getEffectiveCard(srcCard).ignoreWhiteProtection) || BSComputedState.getPlayerRestriction(ctx.owner, "ignoreWhiteProtection"));
    const targetIsWhite = Array.isArray(eff.colors) && eff.colors.includes("白");
    if (ignoreWhite && targetIsWhite) return null;
    const srcCat = srcCard ? (lookupCatalog(srcCard) || {}) : {};
    const srcType = String(srcCat.type || "").toLowerCase();
    const isSrcGod = Boolean(srcCard && (srcCard.zone?.startsWith("zone-god-") || srcType.includes("創界神") || srcType.includes("契約神")));
    const isSrcNexus = Boolean(srcCard && (isSrcGod || srcType.includes("nexus") || srcType.includes("ネクサス")));
    const isSrcSpirit = Boolean(srcCard && !isSrcGod && (srcType.includes("spirit") || srcType.includes("スピリット")));
    const isSrcMagic = Boolean(srcCard && (srcType.includes("magic") || srcType.includes("マジック")));
    const isSrcBrave = Boolean(srcCard && (srcType.includes("brave") || srcType.includes("ブレイヴ")));
    const isSrcUltimate = Boolean(srcCard && (srcType.includes("ultimate") || srcType.includes("アルティメット")));
    const isSrcBurst = Boolean(ctx.isBurstEffect || ctx.sourceEffect?.events?.includes("ON_BURST") || ctx.sourceEffect?.burstCondition);
    const isSrcColorless = Boolean(ctx.asColorless || ctx.colorless || (srcCard && BSComputedState.getEffectiveCard(srcCard).colorless));
    const srcEff = srcCard ? BSComputedState.getEffectiveCard(srcCard) : null;
    const srcCols = isSrcColorless ? [] : (Array.isArray(srcEff?.colors) ? srcEff.colors : (typeof parseColorsFromText === "function" ? parseColorsFromText(srcCat.attribute || "") : []));
    const srcTags = new Set();
    if (isSrcSpirit) srcTags.add("spirit");
    if (isSrcUltimate) srcTags.add("ultimate");
    if (isSrcNexus) srcTags.add("nexus");
    if (isSrcGod) srcTags.add("god");
    if (isSrcMagic) srcTags.add("magic");
    if (isSrcBrave) srcTags.add("brave");
    if (isSrcBurst) srcTags.add("burst");
    const colKeyMap = { "紅": "red", "紫": "purple", "綠": "green", "白": "white", "黃": "yellow", "藍": "blue" };
    srcCols.forEach(c => { if (colKeyMap[c]) srcTags.add(colKeyMap[c]); });
    if (actionKind) {
      srcTags.add(actionKind);
      if (actionKind === "bp_destroy") srcTags.add("destroy");
    }
    if (eff.immuneToOppEffects) return "all";
    if (Array.isArray(eff.immunityRules) && eff.immunityRules.length) {
      for (const ir of eff.immunityRules) {
        if (!ir || typeof ir !== "object") continue;
        const list = Array.isArray(ir.sources) ? ir.sources : [];
        if (ir.mode === "all") return "immunity_all";
        if (ir.mode === "except") {
          const hitException = list.some(k => srcTags.has(k));
          if (!hitException) return "immunity_except";
        } else if (ir.mode === "only") {
          const hitOnly = list.some(k => srcTags.has(k));
          if (hitOnly) return "immunity_only";
        }
      }
    }
    if (eff.immuneToOppNexus && isSrcNexus) return "nexus";
    if (eff.immuneToOppSpirit && isSrcSpirit) return "spirit";
    if (eff.immuneToOppMagic && isSrcMagic) return "magic";
    if (eff.immuneToOppBrave && isSrcBrave) return "brave";
    if (eff.immuneToOppUltimate && isSrcUltimate) return "ultimate";
    if (eff.immuneToOppBurst && isSrcBurst) return "burst";
    if (!isSrcColorless && Array.isArray(eff.armorColors) && eff.armorColors.length && srcCard) {
      if (srcCols.some(sc => eff.armorColors.includes(sc))) return "armor";
    }
    return null;
  };

  // Enforce BS69-X04 lockEnemyOpenhandCosts on hand/openhand -> field/god plays
  BSHookRegistry.register("card:beforeMove", ({ card: c, prevZone, targetZone }) => {
    if (window.isFullManualMode && window.isFullManualMode()) return;
    if (c && !isSyncing && /^hand-/.test(prevZone || "") && /^(field-|zone-god-|zone-burst-)/.test(String(targetZone || ""))) {
      if (BSComputedState.getPlayerRestriction(c.owner, "noHandUse")) {
        showNotice("🚫 受到對手效果限制：目前不可使用手牌中的卡牌！");
        return false;
      }
    }
    if (c && !isSyncing && /^(hand-|zone-openhand-)/.test(prevZone || "") && /^(field-|zone-god-)/.test(String(targetZone || ""))) {
      const zPropLockPlay = BSComputedState.isCardBlockedByZonePropLock(c.owner, c);
      if (zPropLockPlay) {
        showNotice(zPropLockPlay.reason);
        return false;
      }
    }
  }, { id: "bs6LockOh:beforeMove", priority: 5 });

  // Enforce BS73-AX03 blockTaxReturnSpirit & BS74-X09 burstTaxEnemyTrashToDeck
  const origSelectBlockerV61 = window.selectBattleBlocker;
  if (typeof origSelectBlockerV61 === "function") {
    window.selectBattleBlocker = async function (blockerId) {
      const blk = gameState.cards[blockerId];
      if (blk && !isSyncing) {
        if (BSComputedState.getEffectiveCard(blk).cantAttackOrBlock) {
          showNotice("🚫 受到場上效果限制：此卡目前不可進行防禦！");
          return;
        }
        const atkC = gameState.activeBattle?.attackerId ? gameState.cards[gameState.activeBattle.attackerId] : null;
        if (atkC && BSComputedState.getEffectiveCard(atkC).unblockable) {
          showNotice("🚫 攻擊中的 Spirit 受到效果影響：不可被防禦！");
          return;
        }
        const taxN = BSComputedState.getPlayerRestriction(blk.owner, "blockTaxReturnSpirit");
        if (taxN) {
          const ownSpirits = evalQuery({ owner: "self", zones: ["field"], types: ["spirit"] }, { owner: blk.owner, sourceCard: blk, vars: {} });
          if (ownSpirits.length < Number(taxN)) {
            showNotice(`🚫 受到場上效果（天魔王ゴッド・ゼクス）影響：場上不足 ${taxN} 張 Spirit 可返回卡組底，無法進行防禦！`);
            return;
          }
          const paid = await executeAstNode({
            op: "MOVE_CARDS",
            query: { owner: "self", zones: ["field"], types: ["spirit"], count: Number(taxN), exactRequired: true },
            to: { owner: "self", zone: "deck_bottom" },
            optional: true,
            text: `防禦條件：須將自己 ${taxN} 張 Spirit 返回卡組底才可進行防禦`
          }, { owner: blk.owner, sourceCard: blk, payload: {}, vars: {}, eventResult: {} });
          if (!paid.ok) {
            showNotice("🚫 未支付防禦代價，取消防禦。");
            return;
          }
        }
      }
      return origSelectBlockerV61(blockerId);
    };
  }

  const origActivateBurstV61 = window.activateReadyBurstCard;
  if (typeof origActivateBurstV61 === "function") {
    window.activateReadyBurstCard = async function (cardId) {
      const bc = gameState.cards[cardId];
      if (bc && !isSyncing) {
        const trashTax = BSComputedState.getPlayerRestriction(bc.owner, "burstTaxEnemyTrashToDeck");
        if (trashTax) {
          const trashCards = evalQuery({ owner: "self", zones: ["trash"] }, { owner: bc.owner, sourceCard: bc, vars: {} });
          if (trashCards.length < Number(trashTax)) {
            showNotice(`🚫 受到場上效果（零號キリンジ）影響：廢棄區不足 ${trashTax} 張卡牌可返回卡組底，無法發動爆裂！`);
            return;
          }
          const paid = await executeAstNode({
            op: "MOVE_CARDS",
            query: { owner: "self", zones: ["trash"], count: Number(trashTax), exactRequired: true },
            to: { owner: "self", zone: "deck_bottom" },
            optional: true,
            text: `爆裂發動條件：須將自己廢棄區 ${trashTax} 張卡牌返回卡組底`
          }, { owner: bc.owner, sourceCard: bc, payload: {}, vars: {}, eventResult: {} });
          if (!paid.ok) {
            showNotice("🚫 未支付爆裂代價，取消發動。");
            return;
          }
        }
      }
      return origActivateBurstV61(cardId);
    };
  }

  // =========================================================================
  // v6.0 Built-in Zero-Manual Gemini AI Auto-Compiler (for all future cards!)
  // =========================================================================
  const GEMINI_KEY_STORAGE = "bs_gemini_api_key";
  const BS6_AST_PROMPT_SPEC = [
    "You are a strict Battle Spirits TCG rule compiler. Convert the card effect text into a JSON array of BS v24 AST effect objects.",
    "OUTPUT ONLY A VALID JSON ARRAY (no markdown fences, no commentary).",
    "1. Ignore flavor text, 神託/真神託, 復活, keyword definitions (煌臨/顯現/幻境), 減輕標誌當作滿足, 標誌也當作, and hand cost changes.",
    "2. Each item: {schema:26, kind:'TRIGGERED'|'CONTINUOUS'|'REPLACEMENT'|'INTERRUPT'|'ADVENT_RULE'|'MIRAGE_RULE', header:string, minLv:number}.",
    "3. TRIGGERED events: AFTER_SUMMON, AFTER_DEPLOY, AFTER_ADVENT, AFTER_MANIFEST, AFTER_TURN_FLIP, AFTER_ATTACK_DECLARE, AFTER_BLOCK_DECLARE, AFTER_CARD_DESTROYED, AFTER_ENEMY_DESTROYED, AFTER_OWN_NEXUS_DESTROYED, AFTER_ALLY_SUMMON, AFTER_ALLY_DEPLOY, AFTER_ALLY_ADVENT, AFTER_ALLY_ATTACK, AFTER_ALLY_BLOCK, AFTER_CARD_EXHAUSTED, AFTER_LIFE_REDUCED, AFTER_BATTLE_END, PHASE_OWN_ATTACK_START, PHASE_ENEMY_ATTACK_START, PHASE_ANY_ATTACK_START, PHASE_OWN_END_START, MAIN_STEP_ACTIVATE, MAIN_WINDOW, FLASH_WINDOW, ON_BURST.",
    "4. Control nodes: SEQ({nodes}), PAY_THEN({optional,cost,then}), IF({cond,then,else}), CHOOSE({options}), REPEAT({times,timesExpr,body}).",
    "5. Atomic ops (NEVER invent ops, NEVER output ruleFlag): MOVE_CARDS, MOVE_CORES, SET_CARD_STATE, MODIFY_COUNTER, ATTACH_CARD, ADD_MODIFIER, ACTIVATE_BURST, INVOKE_CARD_EFFECT, CONTROL_FLOW_PHASE, REORDER_CARDS.",
    "6. Causal clauses (只要/那個時候/如此做時/且破壞時) MUST use PAY_THEN or IF({cond:{prevSucceeded:true}}).",
    "7. Attack-period continuous locks MUST include whileAttacking:{families:[...],minCost:...} or {selfOnly:true}.",
    "8. NEVER output nested arrays anywhere (Firestore forbids nested arrays)."
  ].join("\n");

  async function compileCardWithGeminiAI(cardData) {
    const apiKey = (localStorage.getItem(GEMINI_KEY_STORAGE) || "").trim();
    if (!apiKey) return null;
    const model = localStorage.getItem("bs_gemini_model") || "gemini-2.5-flash";
    const userPrompt = `Card: ${cardData.number || ""} ${cardData.name || ""} (${cardData.type || ""}, Cost ${cardData.cost ?? ""}, Attr ${cardData.attribute || ""}, Family ${cardData.family || ""})\nEffect Text:\n${cardData.effect || ""}`;
    const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: BS6_AST_PROMPT_SPEC + "\n\n" + userPrompt }] }],
        generationConfig: { temperature: 0.1, responseMimeType: "application/json" }
      })
    });
    if (!resp.ok) throw new Error(`Gemini API HTTP ${resp.status}`);
    const data = await resp.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const cleaned = rawText.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
    const parsed = JSON.parse(cleaned);
    if (!Array.isArray(parsed)) throw new Error("AI 回傳非陣列格式");
    const check = BSRuleCompiler.validate(parsed);
    if (!check.ok) throw new Error("AI AST 驗證未通過：" + check.errors.slice(0, 3).join("; "));
    return parsed;
  }

  const origSaveCatalogV6 = saveCatalogCard;
  saveCatalogCard = async function (event) {
    const effInput = document.getElementById("catalog-effect");
    const jsonInput = document.getElementById("catalog-structured-effects");
    const hasKey = Boolean((localStorage.getItem(GEMINI_KEY_STORAGE) || "").trim());
    const preserve = canPreserveExistingCatalogAst(effInput, jsonInput);
    window.__bs6SkipOfflineRecompile = false;
    try {
      if (hasKey && !preserve && effInput && jsonInput && effInput.value.trim()) {
        try {
          catalogStatus("🤖 正在透過 Gemini AI 語義編譯此卡效果…");
          const aiAst = await compileCardWithGeminiAI({
            number: document.getElementById("catalog-number")?.value || "",
            name: document.getElementById("catalog-name")?.value || "",
            type: document.getElementById("catalog-type")?.value || "",
            cost: document.getElementById("catalog-cost")?.value || "",
            attribute: document.getElementById("catalog-attribute")?.value || "",
            family: document.getElementById("catalog-family")?.value || "",
            effect: effInput.value
          });
          if (Array.isArray(aiAst) && aiAst.length) {
            jsonInput.value = JSON.stringify(aiAst);
            window.__bs6SkipOfflineRecompile = true;
            catalogStatus(`🤖 AI 編譯成功（${aiAst.length} 條 v24 AST），正在儲存…`);
          }
        } catch (aiErr) {
          console.warn("Gemini AI compile fallback to offline:", aiErr);
          catalogStatus("⚠️ AI 編譯失敗，改用離線編譯器：" + aiErr.message);
        }
      }
      return await origSaveCatalogV6(event);
    } finally {
      window.__bs6SkipOfflineRecompile = false;
    }
  };

  window.aiCompileMissingCatalogCards = async function () {
    const apiKey = (localStorage.getItem(GEMINI_KEY_STORAGE) || "").trim();
    if (!apiKey) {
      return showNotice("請先在上方「🤖 AI 自動編譯」欄位貼上你的免費 Gemini API Key（僅存於本機瀏覽器），儲存後新增任何新卡都會自動編譯！");
    }
    await ensureCatalogData(false);
    const missing = catalogEntries.filter(c => c?.effect && (!Array.isArray(c.structuredEffects) || !c.structuredEffects.some(e => e && (e.customEdited || Number(e.schema || 0) >= 24))));
    if (!missing.length) return showNotice("🎉 卡池全部卡片均已是最新 v24 AST，無須補編！");
    if (!confirm(`偵測到 ${missing.length} 張尚未擁有 v24 AST 的新卡，要立即使用 Gemini AI 逐張語義編譯並同步雲端嗎？\n（已擁有的 v21 卡資料不會被覆蓋）`)) return;
    const items = [];
    let fail = 0;
    for (let i = 0; i < missing.length; i++) {
      const c = missing[i];
      catalogStatus(`🤖 AI 語義編譯中 (${i + 1}/${missing.length})：${c.number} ${c.name}…`);
      try {
        const ast = await compileCardWithGeminiAI(c);
        if (ast && ast.length) items.push({ number: c.number, structuredEffects: ast });
      } catch (e) {
        fail++;
        console.warn("AI compile failed for", c.number, e);
      }
    }
    if (!items.length) return showNotice(`AI 編譯未產出可寫入項目（失敗 ${fail} 張），請檢查 API Key 或網路連線。`);
    const cloud = await catalogCloud();
    const res = await cloud.batchPatchStructuredEffects(items, (done, total) => {
      catalogStatus(`🤖 正在寫入 AI 編譯結果 (${done}/${total})…`);
    }, { version: AST_SCHEMA_VERSION });
    if (res?.updatedMap) {
      for (const c of catalogEntries) {
        const p = res.updatedMap.get(c.number);
        if (p) { c.structuredEffects = p.structuredEffects; c.revision = p.revision; delete c.__bs5CompiledCache; }
      }
    }
    await indexCatalogImages();
    if (typeof window.updateCatalogEffectsVersionUI === "function") window.updateCatalogEffectsVersionUI();
    showNotice(`🤖 AI 補編完成！成功編譯並同步 ${res.count} 張新卡至 v24 AST（失敗 ${fail} 張）。`);
  };

  const dbPanel = document.querySelector("#card-db-modal .card-db-panel");
  const dbStatus = document.getElementById("card-db-status");
  if (dbPanel && dbStatus && !document.getElementById("bs6-ai-compiler-bar")) {
    const aiBar = document.createElement("div");
    aiBar.id = "bs6-ai-compiler-bar";
    aiBar.style.cssText = "display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:6px 10px;margin:6px 0;background:rgba(12,24,38,0.65);border:1px solid rgba(56,189,248,0.45);border-radius:3px;font-size:12px";
    const savedKey = (localStorage.getItem(GEMINI_KEY_STORAGE) || "").trim();
    aiBar.innerHTML = `<span style="color:#7dd3fc;font-weight:900;white-space:nowrap">🤖 AI 自動編譯 (新增卡片零手動)：</span>`
      + `<input id="bs6-gemini-key-input" type="password" placeholder="貼上 Gemini API Key（僅存於本機）" value="${savedKey ? "••••••••" : ""}" style="flex:1 1 180px;max-width:260px;padding:4px 8px;font-size:11.5px">`
      + `<button type="button" id="bs6-save-gemini-key" style="border-color:#38bdf8;color:#bae6fd;background:rgba(12,74,110,0.65);font-weight:900">💾 儲存 Key</button>`
      + `<button type="button" id="bs6-ai-compile-missing" style="border-color:#a78bfa;color:#ddd6fe;background:rgba(76,29,149,0.65);font-weight:900">✨ AI 補編新卡</button>`
      + `<span id="bs6-ai-key-badge" style="font-size:11px;color:${savedKey ? "#6ee7b7" : "#9ca3af"}">${savedKey ? "✓ 已啟用：存新卡自動 AI 編譯" : "未設定（使用離線編譯）"}</span>`;
    dbStatus.before(aiBar);
    document.getElementById("bs6-save-gemini-key").onclick = () => {
      const inp = document.getElementById("bs6-gemini-key-input");
      const val = (inp?.value || "").trim();
      if (!val || val === "••••••••") {
        localStorage.removeItem(GEMINI_KEY_STORAGE);
        if (inp) inp.value = "";
        document.getElementById("bs6-ai-key-badge").textContent = "已清除 Key（改用離線編譯）";
        document.getElementById("bs6-ai-key-badge").style.color = "#9ca3af";
      } else {
        localStorage.setItem(GEMINI_KEY_STORAGE, val);
        if (inp) inp.value = "••••••••";
        document.getElementById("bs6-ai-key-badge").textContent = "✓ 已啟用：存新卡自動 AI 編譯";
        document.getElementById("bs6-ai-key-badge").style.color = "#6ee7b7";
        showNotice("已將 Gemini API Key 儲存於本機瀏覽器！之後新增或編輯卡片儲存時將自動由 AI 編譯為嚴格驗證的 v24 AST。");
      }
    };
    document.getElementById("bs6-ai-compile-missing").onclick = () => window.aiCompileMissingCatalogCards();
  }

  // (autoCompileEntireCatalogToAst already enforces incremental customEdited + schema>=24 protection directly above.)

  window.promptBs5CardPicker = promptCardPicker;
  Object.assign(window, { BSRuleCompiler, BSComputedState, BSGameBus, executeAstNode, cardMatchesFilter, evalQuery, evalExpr, evalCondition });
})();
