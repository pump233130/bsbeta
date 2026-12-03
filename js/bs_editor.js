
(function () {
"use strict";
const HISTORY_KEY = "bs_effect_edit_history_v1";
const AUTO_EXP_KEY = "bs_effect_editor_auto_export_v1";
const VIEW_MODE_KEY = "bs_effect_editor_view_mode_v1";
const UNSUPPORTED_KEY = "bs_effect_unsupported_inbox_v1";
const EVENT_OPTIONS = [
["AFTER_SUMMON", "召喚時 (AFTER_SUMMON)"],
["AFTER_ATTACK_DECLARE", "攻擊時 (AFTER_ATTACK_DECLARE)"],
["AFTER_ADVENT", "煌臨時 (AFTER_ADVENT)"],
["AFTER_MANIFEST", "顯現時 (AFTER_MANIFEST)"],
["AFTER_DEPLOY", "配置時 (AFTER_DEPLOY)"],
["AFTER_TURN_FLIP", "轉醒時 (AFTER_TURN_FLIP)"],
["AFTER_BLOCK_DECLARE", "防禦時 (AFTER_BLOCK_DECLARE)"],
["AFTER_SELF_BLOCKED", "這張Spirit被防禦時 (AFTER_SELF_BLOCKED)"],
["AFTER_BATTLE_END", "戰鬥結束時 (AFTER_BATTLE_END)"],
["AFTER_CARD_DESTROYED", "這張卡破壞時 (AFTER_CARD_DESTROYED)"],
["AFTER_CARD_LEFT_FIELD_BY_OPP", "因對手離場時 (AFTER_CARD_LEFT_FIELD_BY_OPP)"],
["FLASH_WINDOW", "Flash 窗口 (FLASH_WINDOW)"],
["MAIN_WINDOW", "Magic 主要 (MAIN_WINDOW)"],
["MAIN_STEP_ACTIVATE", "主要步驟啟動 (MAIN_STEP_ACTIVATE)"],
["ON_BURST", "爆裂發動 (ON_BURST)"],
["PHASE_OWN_CORE_START", "自己 Core 階段開始時 (PHASE_OWN_CORE_START)"],
["PHASE_OWN_DRAW_START", "自己抽牌階段開始時 (PHASE_OWN_DRAW_START)"],
["PHASE_OWN_ATTACK_START", "自己攻擊階段開始時"],
["PHASE_ENEMY_ATTACK_START", "對手攻擊階段開始時"],
["PHASE_ANY_ATTACK_START", "互相攻擊階段開始時"],
["PHASE_OWN_END_START", "自己結束階段"],
["PHASE_ANY_END_START", "互相結束階段 (PHASE_ANY_END_START)"],
["AFTER_ALLY_SUMMON", "己方召喚時 (AFTER_ALLY_SUMMON)"],
["AFTER_ALLY_ADVENT", "己方煌臨時 (AFTER_ALLY_ADVENT)"],
["AFTER_ALLY_MANIFEST", "己方 Spirit 顯現時 (AFTER_ALLY_MANIFEST)"],
["AFTER_ALLY_DEPLOY", "己方配置時 (AFTER_ALLY_DEPLOY)"],
["AFTER_ALLY_ATTACK", "己方攻擊時 (AFTER_ALLY_ATTACK)"],
["AFTER_ALLY_BLOCK", "己方防禦時 (AFTER_ALLY_BLOCK)"],
["AFTER_ALLY_BLOCKED", "己方被阻擋時 (AFTER_ALLY_BLOCKED)"],
["AFTER_ALLY_PLAY_OR_TURN", "己方召喚/配置/轉醒時"],
["AFTER_ALLY_DESTROYED", "己方 Spirit 被破壞時 (AFTER_ALLY_DESTROYED)"],
["AFTER_ALLY_TO_OPENHAND", "己方卡牌放手元區時"],
["AFTER_ENEMY_TO_OPENHAND", "對手手元區放置卡牌時 (AFTER_ENEMY_TO_OPENHAND)"],
["AFTER_OWN_BURST_ACTIVATED", "自己爆裂發動後 (AFTER_OWN_BURST_ACTIVATED)"],
["AFTER_OWN_BURST_SET", "自己爆裂設置時 (AFTER_OWN_BURST_SET)"],
["AFTER_OWN_COUNT_INCREASED", "自己計數值增加時"],
["AFTER_TRASH_CORE_TO_SPIRIT", "廢棄區Core移至Spirit時"],
["AFTER_OWN_SOUL_CORE_TO_TRASH", "己方Spirit魂Core移至廢棄區時 (AFTER_OWN_SOUL_CORE_TO_TRASH)"],
["AFTER_CARD_RETURNED_TO_DECK", "卡牌返回卡組時"],
["AFTER_ENEMY_DESTROYED", "對手Spirit/Ultimate被破壞時"],
["AFTER_ENEMY_ATTACK_OR_BLOCK", "對手攻擊或防禦時"],
["AFTER_ENEMY_GAIN_CORE_FROM_SPACE", "對手從空間增加Core時"],
["AFTER_ENEMY_HAND_INCREASED", "對手手牌增加時"],
["AFTER_LIFE_REDUCED", "生命值減少時"],
["AFTER_OWN_NEXUS_DESTROYED", "自己Nexus被破壞時"],
["AFTER_CARD_EXHAUSTED", "卡牌疲勞時"],
["AFTER_CARD_REFRESHED", "卡牌回復時"],
["ON_MILLED_FROM_DECK", "從卡組被破棄／捨棄時 (ON_MILLED_FROM_DECK)"],
["ON_DISCARDED_FROM_HAND", "手牌被效果破棄／捨棄時 (ON_DISCARDED_FROM_HAND)"],
["AFTER_OWN_HAND_OR_DECK_TO_TRASH", "自己手牌／卡組有卡放至廢棄區時 (AFTER_OWN_HAND_OR_DECK_TO_TRASH)"],
["ON_REVEALED_FROM_DECK", "從卡組被公開時 (ON_REVEALED_FROM_DECK)"],
...(window.BSEngineV2?.V2_EDITOR_EXTRA_EVENTS || [
["AFTER_TENSEI", "轉醒後 (AFTER_TENSEI)"],
["AFTER_CONTRACT_ADVENT", "契約煌臨時 (AFTER_CONTRACT_ADVENT)"],
["AFTER_GRAN_RELEASE", "界放發揮後 (AFTER_GRAN_RELEASE)"],
["AFTER_CARD_ANNIHILATED", "這張卡消滅時 (AFTER_CARD_ANNIHILATED)"],
["AFTER_CARD_LEFT_FIELD", "離開場上時 (AFTER_CARD_LEFT_FIELD)"],
["AFTER_CARD_MOVED", "卡牌移動後 (AFTER_CARD_MOVED)"],
["AFTER_BRAVE_ATTACHED", "合體時 (AFTER_BRAVE_ATTACHED)"],
["AFTER_BURST_SET", "爆裂設置時 (AFTER_BURST_SET)"],
["AFTER_MIRAGE_SET", "幻境設置時 (AFTER_MIRAGE_SET)"],
["AFTER_MAGIC_USED", "魔法卡使用後 (AFTER_MAGIC_USED)"],
["AFTER_BURST_DECLARED", "爆裂宣告翻開時 (AFTER_BURST_DECLARED)"]
])
];
const BURST_CONDITION_OPTIONS = [
["LIFE_REDUCED", "自己生命值減少後 (LIFE_REDUCED)"],
["OPP_SUMMON_OR_ADVENT_EFFECT", "對手『召喚／煌臨時』發揮後"],
["OPP_ADVENT_EFFECT", "對手僅『煌臨時』發揮後 (OPP_ADVENT_EFFECT)"],
["OPP_SUMMON_EFFECT", "對手僅『召喚時』發揮後 (OPP_SUMMON_EFFECT)"],
["OPP_SUMMON_OR_DEPLOY_EFFECT", "對手『召喚／配置時』發揮後"],
["OWN_SPIRIT_DESTROYED", "自己 Spirit 被破壞／消滅後"],
["OWN_SPIRIT_LEFT_FIELD", "自己 Spirit 離開場上後"],
["OPP_ATTACK", "對手 Spirit 攻擊後"],
["OPP_HAND_INCREASED", "對手手牌增加後"],
["OPP_TO_OPENHAND", "對手以效果放卡至手元區後 (OPP_TO_OPENHAND)"],
["OWN_SPIRIT_BLOCKED", "自己 Spirit 被阻擋時"],
...(window.BSEngineV2?.V2_EDITOR_EXTRA_BURST_CONDITIONS || [
["OPP_DEPLOY_EFFECT", "對手僅『配置時』發揮後 (OPP_DEPLOY_EFFECT)"],
["OWN_SPIRIT_DESTROYED_OR_BLOCKED", "自己 Spirit 被破壞／消滅或被阻擋後 (OWN_SPIRIT_DESTROYED_OR_BLOCKED)"],
["ALLY_DESTROYED_BY_OPP", "自己 Spirit 因對手效果被破壞後 (ALLY_DESTROYED_BY_OPP)"],
["OPP_MAGIC_USED", "對手使用魔法卡後 (OPP_MAGIC_USED)"]
]),
["ANY", "任意時機（手動翻開）"]
];
const REPLACE_EVENTS = [
["BEFORE_CARD_LEAVE_FIELD", "離場前替換 (BEFORE_CARD_LEAVE_FIELD)"],
["BEFORE_LIFE_REDUCE", "生命值減少前替換 (BEFORE_LIFE_REDUCE)"]
];
const INTERRUPT_EVENTS = [
["BEFORE_MAGIC_RESOLVE", "Magic 解決前攔截 (BEFORE_MAGIC_RESOLVE)"]
];
const NODE_TYPE_OPTIONS = [
["OP:MOVE_CARDS", "📦 移動卡牌 / 抽牌 / 破壞 / 召喚 / 公開 (MOVE_CARDS)"],
["OP:MOVE_CORES", "💎 移動／增減 Core (MOVE_CORES)"],
["OP:MODIFY_COUNTER", "⚡ 增減計數值 / 生命 / 預備區 (MODIFY_COUNTER)"],
["OP:SET_CARD_STATE", "🔄 變更狀態：回復／疲勞／重疲勞／轉醒 (SET_CARD_STATE)"],
["OP:ADD_MODIFIER", "🛡️ 施加常時／回合／戰鬥 Modifier (ADD_MODIFIER)"],
["OP:INVOKE_CARD_EFFECT", "🔮 借用／複製卡牌效果 (INVOKE_CARD_EFFECT)"],
["OP:ATTACH_CARD", "✨ 附加煌臨元／免費煌臨 (ATTACH_CARD)"],
["OP:ACTIVATE_BURST", "💥 立即發動爆裂 (ACTIVATE_BURST)"],
["OP:CONTROL_FLOW_PHASE", "⏭️ 階段／戰鬥流程控制 (CONTROL_FLOW_PHASE)"],
["OP:REORDER_CARDS", "🔀 查看並重排卡組順序 (REORDER_CARDS)"],
["OP:GRAN_RELEASE", "✨ 【界放】己方創界神移 Core 至自身 ➔ 追加效果 (GRAN_RELEASE)"],
["OP:MOVE_SOUL_CORE", "🔴 移動魂 Core（計數區⇄預備／廢棄）(MOVE_SOUL_CORE)"],
["OP:CHANGE_SWAP", "⚡ 【變換】手牌與場上戰魂互換 (CHANGE_SWAP)"],
["OP:MANUAL_REMIND", "💬 手動結算提醒（僅兜底開關 ON 時顯示）(MANUAL_REMIND)"],
["CTRL:SEQ", "📑 順序執行多步驟 (SEQ)"],
["CTRL:PAY_THEN", "💰 支付代價 ➔ 然後執行 (PAY_THEN)"],
["CTRL:IF", "❓ 條件分支 (IF)"],
["CTRL:CHOOSE", "🔀 玩家多選一分支 (CHOOSE)"],
["CTRL:REPEAT", "🔁 重複執行 (REPEAT)"],
["CTRL:DERIVED_BARRIER", "⏳ 這個效果發揮後：先結算派生效果 (DERIVED_BARRIER)"],
["CTRL:TRAILING_MOD", "🛡️ 尾句強化：計數/條件時不可防止或無色 (TRAILING_MOD)"],
...(window.BSEngineV2?.V2_EDITOR_EXTRA_NODES || [
["OP:BP_COMPARE", "⚔️ BP 比拼破壞敗者 (BP_COMPARE)"],
["CTRL:PARAM_OVERRIDE", "🏷️ 前置改寫數值：寫有的 X 變更為 Y (PARAM_OVERRIDE)"]
])
];
const ZONES_LIST = [
["field", "場上(field)"], ["god", "創界神(god)"], ["hand", "手牌(hand)"],
["openhand", "手元(openhand)"], ["trash", "廢棄區(trash)"], ["deck", "牌組(deck)"],
["burst", "爆裂/幻境(burst)"], ["exclude", "除外區(exclude)"],
["soul_state", "魂狀態"], ["advent_source", "煌臨元"]
];
const TYPES_LIST = [
["spirit", "Spirit"], ["ultimate", "Ultimate"], ["nexus", "Nexus"],
["brave", "Brave"], ["magic", "Magic"], ["god", "創界神"], ["burst", "Burst"]
];
const COLORS_LIST = ["紅", "紫", "綠", "白", "黃", "藍"];
const MODIFIER_CATALOG = [
["bpDelta", "BP 增減 (數字，例 5000 / -5000)", "number"],
["costMod", "自身 Cost 增減 (數字，例 6 / -2)", "number"],
["setCostTo", "固定 Cost 變為指定數值（例：變為 2）", "number"],
["maxBraveCount", "最多可同時合體的 Brave 數（例：2＝雙合體）", "number"],
["lifeDamageUnpreventableByColors", "此卡造成對手生命值減少不被指定色效果防止（例：白）", "colors"],
["treatReductionAsColor", "減輕標誌全部視為指定屬性顏色（例：紅）", "string"],
["symbolDelta", "標誌增減 (數字，例 1)", "number"],
["symbolDeltaExpr", "動態標誌公式 (例 selfBraveCount())", "string"],
["fixedSymbolCount", "固定標誌數 (數字)", "number"],
["overrideSymbolColors", "覆寫標誌顏色與數量 (例 藍5 或 藍,藍,藍,藍,藍)", "string"],
["armorColors", "裝甲／抗性顏色 (逗號分隔，例 紅,紫,白)", "array"],
["armorFromOwnOpenhand", "手元區同色抗性（動態繼承己方手元顏色）", "boolean"],
["armorFromOppSymbols", "超重裝甲：∞（動態繼承對手場上標誌色）", "boolean"],
["immuneToOppBounce", "防對手效果返回手牌／卡組", "boolean"],
["cantBlock", "目標不可進行防禦", "boolean"],
["addColors", "追加屬性顏色 (逗號分隔)", "array"],
["addSymbolColors", "標誌也當作指定顏色 (逗號，例 白)", "array"],
["addColoredSymbols", "追加指定顏色標誌 (+1標且計入輕減，逗號，例 紅)", "array"],
["treatAsNameInSpiritState", "Spirit狀態時視為指定卡名 (例 仮面ライダー電王)", "string"],
["aliasNames", "常駐卡名別名 (逗號分隔)", "array"],
["allowFreeContractAdventOnSelf", "允許視為已付[魂Core]對自身《契約煌臨》", "boolean"],
["adventSourceAutoBrave", "成為煌臨元時自動改與該 Spirit 合體", "boolean"],
["adventAttachCardName", "煌臨後追加己方指定卡名(含魂狀態/煌臨元)為煌臨元", "string"],
["copySelfSymbolsToAllies", "複製自身標誌給己方符合對象", "boolean"],
["colorless", "變為無色", "boolean"],
["unblockable", "不能被防禦", "boolean"],
["canBlockExhausted", "疲勞狀態可防禦", "boolean"],
["cantAttackOrBlock", "不可攻擊／防禦", "boolean"],
["negateEffects", "效果無效化", "boolean"],
["treatAsMaxLv", "視為最高 Lv", "boolean"],
["destroyBpBonus", "破壞上限 BP 加成 (數字)", "number"],
["bpDestroyAllTargets", "BP 破壞效果對象改為全部", "boolean"],
["immuneToOppCoreMove", "不可被對手效果移動 Core", "boolean"],
["minCoresFloor", "對手效果不可將 Core 移至低於 N 個 (數字)", "number"],
["coreRemoveBonus", "移除對手 Core 數量 +N (數字)", "number"],
["redirectEnemyCoreGainToSelf", "對手空間加 Core 改放這張卡上", "boolean"],
["maxOppDeckMillPerTurn", "對手每回合最多捨棄己方卡組張數", "number"],
["extraDrawCount", "抽牌階段額外抽牌數 (數字)", "number"],
["noLeaveFieldReplace", "不能留在場上（封鎖留場替換・結構化條件）", "noLeaveRule"],
["extraDrawDiscardOne", "抽牌階段 +1 抽並棄 1", "boolean"],
["noDiscardAtCount", "達指定 Count 免棄牌 (數字)", "number"],
["noDeckMill", "雙方牌組不可捨棄/破棄", "boolean"],
["immuneToOppDestroy", "不會被對手效果破壞", "boolean"],
["immunityRule", "不受對手效果影響（無視一切／除豁免外可按＋添加）", "immunityRule"],
["immuneToOppEffects", "完全不受對手效果影響（含破壞/彈回/移Core）", "boolean"],
["immuneToOppNexus", "不受對手 Nexus／創界神效果影響", "boolean"],
["immuneToOppSpirit", "不受對手 Spirit 效果影響", "boolean"],
["immuneToOppBurst", "不受對手爆裂效果影響", "boolean"],
["handImmuneToOppEffects", "己方手牌不受對手效果影響", "boolean"],
["extraRevealPick", "本卡公開牌組時額外挑選對象", "extraRevealPick"],
["noBurst", "對手不可發動爆裂", "boolean"],
["noMagic", "對手不可使用 Magic/加速", "boolean"],
["noHandUse", "不可使用手牌中的卡牌", "boolean"],
["noEndAttackStep", "對手不可用效果結束攻階", "boolean"],
["noEndTurn", "不可結束回合", "boolean"],
["noEnemyAdvent", "對手不可煌臨", "boolean"],
["godCoresProtected", "己方創界神 Core 受保護", "boolean"],
["opponentLifeLocked", "生命值鎖定不可削減", "boolean"],
["maxLifeLossPerAttack", "單次攻擊最多扣血 (數字)", "number"],
["doubleBlockRequired", "需 2 體同時防禦", "boolean"],
["ignoreWhiteProtection", "無視白色防性／抗性", "boolean"],
["unpreventable", "防禦與抗性不可阻擋", "boolean"],
["suppressEnemyDrawNexus", "封鎖對手抽牌階段 Nexus", "boolean"],
["lockEnemyOpenhandCosts", "鎖定與對手手元同 Cost 卡", "boolean"],
["enemyLvCostDelta", "對手 Lv 維持 Core 增減 (數字)", "number"],
["enemyHandCostDelta", "對手手牌 Cost 增減 (數字)", "number"],
["ownHandCostDelta", "己方手牌 Cost 增減 (數字)", "number"],
["ownFamilyCostEqualsLife", "指定系統費用＝生命值 (系統名)", "string"],
["coreTaxReserveToTrash", "對手攻擊需預備區移Core至廢棄 (數字)", "number"],
["blockTaxReturnSpirit", "對手防禦需退回 Spirit 數 (數字)", "number"],
["burstTaxEnemyTrashToDeck", "對手爆裂需廢棄區回卡組數 (數字)", "number"],
["burstRequiresPayCost", "對手發動爆裂需支付 Cost", "boolean"],
["magicTaxDestroySpirit", "對手用 Magic 需破壞己方 Spirit 數 (數字)", "number"],
["cardUseTaxLifeToSpace", "對手用卡需生命移空間數 (數字)", "number"],
["lifeGuardAttackerQuery", "生命護盾：符合條件之對手攻擊不扣血", "attackerQuery"],
["lifeGuardLowCore", "Core≤N 攻擊不扣血 (舊版簡寫，數字)", "number"],
["immuneLifeLossBelowCost", "Cost≤N 攻擊不扣血 (數字)", "number"],
["lifeGuardExceptCost3to6", "僅 Cost 3~6 可扣血", "boolean"],
["destroyAtBattleEnd", "戰鬥結束時破壞此卡", "boolean"],
["skipNextMainStep", "跳過對手下回合主要階段", "boolean"],
["preventLeaveField", "替換：留在場上不離場", "boolean"],
["preventLifeLoss", "替換：生命值不會減少", "boolean"],
["symbolDeltaPerQuery", "依指定場上對象數追加標誌 (JSON 物件)", "string"],
["lvCostDelta", "單體 Lv 維持 Core 增減 (數字)", "number"],
["openhandProtected", "手牌／手元區自身不受對手效果影響", "boolean"],
["satisfyReduction", "減輕標誌當作滿足（召喚／配置時滿足 N 個指定色減輕標誌）", "satisfyReduction", "費用鎖定"],
["magicAccelTaxReserveToTrash", "對手使用 Magic／加速需從預備區移 Core 至廢棄區（固定數 或 與己方指定卡同數）", "magicAccelTax", "費用鎖定"],
["noEffectSummon", "封鎖對手以效果召喚（含《顯現》與免費召喚）", "boolean", "費用鎖定"],
["cannotBeUsed", "指定該張卡牌不可使用（鎖定對手手元／手牌單張卡）", "boolean", "費用鎖定"],
["unpreventableBattleEffects", "自己的指定攻擊／BP比拼效果不能被對手效果防止", "boolean", "攻擊阻擋"],
["cannotMoveCores", "指定對象上的 Core 不能移動（連刃・烈火等）", "boolean", "攻擊阻擋"],
["attackWithoutExhausting", "攻擊時不會疲勞（無限界放等）", "boolean", "攻擊阻擋"],
["noFlashOnBlock", "被防禦時雙方不可進行〈Flash〉時機", "boolean", "攻擊阻擋"],
["discardHandToNegateOppEffect", "成為對手效果對象時，捨棄自己1張手牌即可不受對手效果影響", "boolean", "免疫防禦"],
["effectSummonCostAs", "手牌／廢棄區被自己效果召喚時，這張卡 Cost 可視為 N", "effectSummonCostAs", "費用鎖定"],
["openhandReduction", "手牌／手元條件追加減輕標誌 (例 紫1)", "string"],
["immuneToOpponentTypes", "不受對手指定種類效果影響 (逗號，例 spirit,nexus)", "array"],
["magicTaxLifeToReserve", "對手低費 Magic 須移生命值至預備區 (JSON)", "string"],
["cannotSwapByOwnEffect", "不可被己方變換效果替換離場", "boolean"],
["heavyArmor", "重裝甲顏色 (中英文逗號分隔，例 red,purple,white)", "array"],
["armorFromSelfColors", "【超重裝甲：可變】不受與自身同色的對手效果影響", "boolean", "抗性免疫"],
["atField", "【A.T.力場】不受放置魂Core對手Spirit以外效果影響", "boolean", "抗性免疫"],
["immuneBattleDestroy", "不會被 BP 比拼破壞", "boolean", "抗性免疫"],
["lifeCannotHitZeroByEffect", "自己生命值不能被對手效果變成 0", "boolean", "生命護盾"],
["preventLifeLossIfUnpaid", "替換：對手未付代價則生命值不會減少", "boolean", "生命護盾"],
["stayOnField", "替換：留在場上不離場 (stayOnField)", "boolean", "替換保護"],
["cancelMagic", "攔截：無效化對手 Magic 效果", "boolean", "替換保護"],
["designatedAttack", "指定攻擊對手 Spirit / Ultimate", "boolean", "戰鬥進攻"],
["cost5AttackBurnOne", "原本 Cost 5+ 己方攻擊戰鬥完結扣對手 1 血", "boolean", "戰鬥進攻"],
["sagittNovaClashBurn", "超龍騎神 BP 比拼破壞對手時扣對手生命數 (數字)", "number", "戰鬥進攻"],
["triggerOnBlockEffectsOnAttack", "己方『防禦時』效果於攻擊時亦可發揮", "boolean", "戰鬥進攻"],
["onZeroBp", "BP 變為 0 時追加處理 (destroy / deck_bottom / hand)", "string", "戰鬥進攻"],
["symbolColor", "搭配 symbolDelta 指定追加標誌顏色 (例 紅/紫/綠/白/黃/藍)", "string", "數值標誌"],
["zeroGodSymbols", "雙方創界神 Nexus 標誌變為 0", "boolean", "數值標誌"],
["treatAsSpiritBp", "【轉神】視為指定 BP 的 Spirit (數字，例 20000)", "number", "數值標誌"],
["gainColorFrom", "獲得前步對象之顏色 (例 $ctx.moved[0])", "string", "數值標誌"],
["inheritStatsFromQuery", "繼承符合篩選之疲勞 Spirit 的 BP 與標誌 (JSON)", "string", "數值標誌"],
["freePlayColors", "手牌指定顏色卡牌可免支付費用使用 (逗號，例 紫)", "array", "費用鎖定"],
["lockEnemyCosts", "封鎖對手指定 Cost 不可攻擊／防禦 (逗號，例 2,3,5,7,11,13)", "array", "費用鎖定"],
["lockEnemyCountAt", "鎖定對手計數值固定為 N 且不可增減 (數字，例 5)", "number", "費用鎖定"],
["enemyLowCostAttackTax", "對手低費 Spirit 攻擊需付預備區 Core 稅 (JSON)", "string", "費用鎖定"]
];
const ROOT_CAUSE_TAGS = [
"公開漏條件/去向錯", "多句截斷漏動作", "移Core目標/數量錯",
"觸發時機錯", "篩選條件錯", "常時效果/屬性錯",
"替換/攔截保護錯", "魂狀態/煌臨元漏標", "全新機制/複合效果"
];
let curCardNumber = "";
let beforeSnapshot = [];
let draftEffects = [];
let activeTab = "visual";
let editorViewMode = "phrase";
let paletteTargetCtx = null;
let copyModalSelectedNum = "";
let activePopoverEl = null;
let selectedTags = new Set();
let jsonDraftText = "";
let jsonParseErr = "";
let collapsedEffects = new Set();
let expandedAdvPanels = new Set();
let pinnedFlowEnabled = false;
let pinnedFlowIdx = 0;
let selectedDeckFilterId = "";
let deckCardNumbersCache = new Map();
let cardListDisplayLimit = 60;
let cardSearchIndexRef = null;
let cardSearchIndexMap = new Map();
let cardListDebounceTimer = null;
let flowRefreshTimer = null;
let validateDebounceTimer = null;
let cloudStagingList = [];
let cloudStagingLoaded = false;
let cloudStagingCountKnown = 0;
function deepClone(obj) {
return JSON.parse(JSON.stringify(obj == null ? [] : obj));
}
function stripInternalKeys(val) {
if (Array.isArray(val)) return val.map(stripInternalKeys);
if (val && typeof val === "object") {
const out = {};
for (const [k, v] of Object.entries(val)) {
if (k.startsWith("__") || v === undefined) continue;
out[k] = stripInternalKeys(v);
}
return out;
}
return val;
}
function loadHistory() {
if (cloudStagingLoaded) return cloudStagingList;
try {
const raw = localStorage.getItem(HISTORY_KEY);
const arr = raw ? JSON.parse(raw) : [];
return Array.isArray(arr) ? arr : [];
} catch { return []; }
}
function saveHistory(arr) {
cloudStagingList = Array.isArray(arr) ? arr : [];
cloudStagingLoaded = true;
cloudStagingCountKnown = cloudStagingList.length;
try { localStorage.setItem(HISTORY_KEY, JSON.stringify(cloudStagingList)); } catch {}
updateDiffBadges(cloudStagingCountKnown);
}
function updateDiffBadges(explicitCount = null) {
const n = explicitCount != null ? Number(explicitCount) : (cloudStagingLoaded ? cloudStagingList.length : Math.max(cloudStagingCountKnown, loadHistory().length));
cloudStagingCountKnown = n;
const topBadge = document.getElementById("effect-editor-diff-badge");
if (topBadge) {
topBadge.textContent = String(n);
topBadge.classList.toggle("hidden", n === 0);
}
const batchBtn = document.getElementById("bsee-btn-export-batch");
if (batchBtn) batchBtn.textContent = `📥 一次過下載暫存檔 (${n})`;
const stTab = document.getElementById("bsee-tab-staging");
if (stTab) stTab.textContent = `☁️ 暫存區 (${n})`;
updateToolboxCountBadge();
}
function updateToolboxCountBadge() {
const unsupN = typeof loadUnsupportedInbox === "function" ? loadUnsupportedInbox().length : 0;
const totalN = unsupN + (Number(cloudStagingCountKnown) || 0);
const badge = document.getElementById("bsee-toolbox-count");
if (badge) {
badge.textContent = String(totalN);
badge.classList.toggle("hidden", totalN <= 0);
}
}
window.BS_EFFECT_EDITOR_CAPABILITIES = {
nodeSpecs: NODE_TYPE_OPTIONS.map(x => x[0]),
makeDefaultNode,
dualLayerModes: ["quick", "expert"],
hasActionPalette: true,
hasCopyFromCard: true,
quickCoversAllOps: true,
quickCoversRuleCards: ["ADVENT_RULE", "MIRAGE_RULE"],
hasPrePostHooks: true,
hasNestedContainerSeqAppend: true,
hasTabbedTargetBuilder: true,
hasTabbedCondBuilder: true,
hasFormulaBuilder: true,
hasToolboxMenu: true,
hasPresetLibraryModal: true,
hasStepDragReorder: true,
hasMetaAccordion: true
};
window.__bseeTestSelectCard = function (cardObj) {
const savedMode = editorViewMode;
const savedTab = activeTab;
const savedDraft = deepClone(draftEffects);
const savedBefore = deepClone(beforeSnapshot);
const savedCard = curCardNumber;
const savedPinned = pinnedFlowEnabled;
const savedTags = new Set(selectedTags);
const noteEl = document.getElementById("bsee-user-note");
const savedNote = noteEl ? noteEl.value : "";
const modal = document.getElementById("bs-effect-editor-modal");
const wasHidden = modal ? modal.classList.contains("hidden") : true;
const num = String(cardObj?.number || "__T142_CARD").toUpperCase();
const hadOrig = window.catalogByNumber?.has(num);
const origCat = hadOrig ? window.catalogByNumber.get(num) : null;
if (window.catalogByNumber) window.catalogByNumber.set(num, cardObj);
editorViewMode = "quick";
activeTab = "visual";
pinnedFlowEnabled = false;
selectCardInEffectEditor(num);
return {
getDraft: () => stripInternalKeys(draftEffects),
cleanup: () => {
window.closeBseeDropdowns();
window.closePresetLibraryModal();
closeTokPopover();
if (window.catalogByNumber) {
if (hadOrig) window.catalogByNumber.set(num, origCat);
else window.catalogByNumber.delete(num);
}
editorViewMode = savedMode;
activeTab = savedTab;
draftEffects = savedDraft;
beforeSnapshot = savedBefore;
curCardNumber = savedCard;
pinnedFlowEnabled = savedPinned;
selectedTags = savedTags;
if (noteEl) noteEl.value = savedNote;
renderTagChips();
window.toggleBseeMetaAccordion(false);
renderEffectEditorContent(true);
if (modal && wasHidden) modal.classList.add("hidden");
}
};
};
window.syncEffectDiffBadgeCount = function (n) {
cloudStagingCountKnown = Math.max(0, Number(n || 0));
updateDiffBadges(cloudStagingCountKnown);
};
window.refreshCloudEffectDiffStaging = async function (showToast = false) {
const stEl = document.getElementById("bsee-status-msg");
if (!window.effectDiffCloud?.list) {
updateDiffBadges();
return loadHistory();
}
try {
if (stEl && showToast) stEl.textContent = "🔄 正在從雲端暫存區同步所有玩家的修改紀錄…";
const list = await window.effectDiffCloud.list();
saveHistory(list);
renderEffectEditorCardList();
if (activeTab === "staging" || activeTab === "diff") renderEffectEditorContent();
if (stEl && showToast) stEl.textContent = `✅ 已同步雲端暫存區：目前共有 ${list.length} 張卡牌待下載回報。`;
return list;
} catch (err) {
console.warn("Refresh cloud effectDiffReports failed:", err);
if (stEl && showToast) stEl.textContent = "⚠️ 雲端暫存區同步失敗，改顯示本機紀錄：" + (err.message || err);
return loadHistory();
}
};
function computeEffectAstDiff(beforeVal, afterVal, basePath = "") {
const diffs = [];
const a = stripInternalKeys(beforeVal);
const b = stripInternalKeys(afterVal);
function walk(v1, v2, p) {
if (JSON.stringify(v1) === JSON.stringify(v2)) return;
if (v1 === undefined) { diffs.push({ type: "ADDED", path: p || "$", after: v2 }); return; }
if (v2 === undefined) { diffs.push({ type: "REMOVED", path: p || "$", before: v1 }); return; }
const isObj1 = v1 && typeof v1 === "object";
const isObj2 = v2 && typeof v2 === "object";
if (!isObj1 || !isObj2 || Array.isArray(v1) !== Array.isArray(v2)) {
diffs.push({ type: "CHANGED", path: p || "$", before: v1, after: v2 });
return;
}
if (Array.isArray(v1)) {
const maxLen = Math.max(v1.length, v2.length);
for (let i = 0; i < maxLen; i++) walk(v1[i], v2[i], `${p}[${i}]`);
return;
}
const keys = new Set([...Object.keys(v1), ...Object.keys(v2)]);
for (const k of keys) {
if (k === "customEdited") continue;
walk(v1[k], v2[k], p ? `${p}.${k}` : k);
}
}
walk(a, b, basePath);
return diffs;
}
window.computeEffectAstDiff = computeEffectAstDiff;
function makeDefaultQuery(owner = "opponent") {
return { owner, zones: ["field"], types: ["spirit"], count: 1 };
}
function makeDefaultNode(spec) {
if (spec === "CTRL:SEQ") return { type: "SEQ", nodes: [makeDefaultNode("OP:MODIFY_COUNTER")], text: "" };
if (spec === "CTRL:PAY_THEN") return { type: "PAY_THEN", optional: true, cost: makeDefaultNode("OP:MOVE_CARDS"), then: makeDefaultNode("OP:MODIFY_COUNTER"), text: "" };
if (spec === "CTRL:IF") return { type: "IF", cond: { minCount: 2 }, then: makeDefaultNode("OP:MODIFY_COUNTER"), text: "" };
if (spec === "CTRL:CHOOSE") return { type: "CHOOSE", options: [makeDefaultNode("OP:MODIFY_COUNTER"), makeDefaultNode("OP:MOVE_CORES")], text: "選擇以下 1 項執行" };
if (spec === "CTRL:REPEAT") return { type: "REPEAT", times: 2, body: makeDefaultNode("OP:MODIFY_COUNTER"), text: "" };
if (spec === "CTRL:DERIVED_BARRIER") return { type: "DERIVED_BARRIER", text: "這個效果發揮後" };
if (spec === "CTRL:TRAILING_MOD") return { type: "TRAILING_MOD", cond: { minCount: 2 }, effectTag: "exclude", modKind: "unpreventable", mode: "all", exceptSources: [] };
if (spec === "CTRL:PARAM_OVERRIDE") return {
type: "PARAM_OVERRIDE",
paramKey: "A",
defaultVal: 1,
overrideVal: 10,
optional: true,
cost: { op: "MOVE_CORES", from: { owner: "self", zone: "pay_cost" }, to: { owner: "self", zone: "trash_core" }, amount: 7, optional: false, text: "支付 7 Cost" },
body: { op: "MOVE_CARDS", query: { owner: "opponent", zones: ["field"], types: ["spirit", "ultimate"], count: 1, countParam: "A" }, to: { owner: "card_owner", zone: "openhand" }, optional: true, text: "將對手 #A 張 Spirit/Ultimate 放置在手元區" },
text: "只要支付 7 Cost，將寫有的「1張」變更為「10張」"
};
const op = spec.replace(/^OP:/, "");
if (op === "MOVE_CARDS") return { op: "MOVE_CARDS", query: makeDefaultQuery("opponent"), to: { owner: "card_owner", zone: "trash", reason: "destroy" }, optional: true, text: "破壞對手 1 張 Spirit" };
if (op === "MOVE_CORES") return { op: "MOVE_CORES", from: { zone: "space" }, to: { query: makeDefaultQuery("self") }, amount: 1, optional: false, text: "從空間放置 1 個 Core" };
if (op === "MODIFY_COUNTER") return { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1, optional: false, text: "自己計數值 +1" };
if (op === "SET_CARD_STATE") return { op: "SET_CARD_STATE", state: "refresh", query: { card: "$self" }, optional: false, text: "回復這張 Spirit" };
if (op === "ADD_MODIFIER") return { op: "ADD_MODIFIER", scope: "turn", targetQuery: { card: "$self" }, modifier: { bpDelta: 5000 }, optional: false, text: "本回合 BP +5000" };
if (op === "INVOKE_CARD_EFFECT") return { op: "INVOKE_CARD_EFFECT", source: "$ctx.copiedSrc[0]", trigger: "AFTER_SUMMON", asColorless: true, text: "無色發揮該卡召喚時效果" };
if (op === "ATTACH_CARD") return { op: "ATTACH_CARD", mode: "add_advent_source", query: { owner: "self", zones: ["hand"], count: 1 }, host: "$self", optional: true, text: "增加為煌臨元" };
if (op === "ACTIVATE_BURST") return { op: "ACTIVATE_BURST", query: { owner: "self", zones: ["burst"] }, optional: true, text: "立即發動爆裂" };
if (op === "GRAN_RELEASE") return {
op: "GRAN_RELEASE",
amount: 1,
godQuery: { owner: "self", zones: ["god"], types: ["god", "nexus"], count: 1 },
then: { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1, text: "界放達成追加效果" },
optional: true,
text: "【界放:1】自己創界神 Nexus 上 1 個 Core 移至自身，達成時發揮追加效果"
};
if (op === "MOVE_SOUL_CORE") return { op: "MOVE_SOUL_CORE", fromZones: ["reserve", "trash"], toZone: "count", optional: true, text: "將魂 Core 移至計數區" };
if (op === "CHANGE_SWAP") return { op: "CHANGE_SWAP", targetQuery: makeDefaultQuery("self"), refreshNew: true, optional: true, text: "以回復狀態與場上 Spirit 替換" };
if (op === "BP_COMPARE") return { op: "BP_COMPARE", ownQuery: { card: "$self" }, oppQuery: makeDefaultQuery("opponent"), optional: true, text: "與對手 1 張 Spirit 進行 BP 比拼並破壞敗者" };
if (op === "CONTROL_FLOW_PHASE") return { op: "CONTROL_FLOW_PHASE", action: "end_attack_step", optional: false, text: "結束攻擊階段" };
if (op === "MANUAL_REMIND") return { op: "MANUAL_REMIND", message: "請手動結算此效果（僅於手動兜底開關 ON 時提醒）", optional: false, text: "手動結算提醒" };
return { op: "REORDER_CARDS", owner: "self", zone: "deck", position: "top", count: 3, dest: "top", optional: false, text: "查看自己卡組上方 3 張卡牌並依任意順序放回卡組頂" };
}
function makePresetEffect(presetKey) {
if (presetKey === "advent_rule_preset") {
return {
schema: 28, customEdited: true, kind: "ADVENT_RULE",
adventType: "contract_advent", timing: "both_attack", minCount: 3,
costMode: "pay_soul_to_trash", paySoulCore: true,
fromZones: ["hand"], soulStateMode: "allow", allowSoulState: true,
targetQuery: { types: ["spirit"], families: [], colors: [], minCost: null },
header: "〈Flash〉《契約煌臨：C3以上》『互相的攻擊階段』"
};
}
if (presetKey === "mirage_rule_preset") {
return {
schema: 28, customEdited: true, kind: "MIRAGE_RULE",
mirageCost: 3, mirageReduction: "紫1 白1", allowFromZones: ["hand"],
header: "【幻境】Cost 3（紫1白1）"
};
}
return {
schema: 28, customEdited: true, kind: "TRIGGERED", minLv: 1,
events: ["AFTER_SUMMON"], header: "『召喚時』", script: null
};
}
function updateValidationStatus() {
const badge = document.getElementById("bsee-valid-badge");
const saveBtn = document.getElementById("bsee-save-btn");
if (!badge) return;
if (activeTab === "json" && jsonParseErr) {
badge.textContent = "❌ JSON 語法錯誤";
badge.style.background = "rgba(127,29,29,0.85)";
badge.style.borderColor = "#f87171";
badge.style.color = "#fecaca";
if (saveBtn) saveBtn.disabled = true;
return;
}
const chk = window.BSRuleCompiler?.validate ? window.BSRuleCompiler.validate(draftEffects) : { ok: true, errors: [] };
let v2Chk = { valid: true, errors: [] };
if (window.BSEngineV2?.editorEffectsToV2Card && curCardNumber) {
const curCat = window.catalogByNumber?.get(curCardNumber) || { number: curCardNumber, name: curCardNumber, type: "Spirit" };
v2Chk = window.BSEngineV2.editorEffectsToV2Card(curCat, draftEffects);
}
const allOk = Boolean(chk.ok && v2Chk.valid);
const allErrs = [...(chk.errors || []), ...(v2Chk.errors || [])];
if (allOk) {
badge.textContent = `✅ AST + v2 驗證通過 (${draftEffects.length} 條)`;
badge.style.background = "rgba(6,78,59,0.7)";
badge.style.borderColor = "rgba(52,211,153,0.75)";
badge.style.color = "#a7f3d0";
if (saveBtn) saveBtn.disabled = !curCardNumber;
} else {
badge.textContent = `❌ 驗證失敗 (${allErrs.length})`;
badge.title = allErrs.join("\n");
badge.style.background = "rgba(127,29,29,0.85)";
badge.style.borderColor = "#f87171";
badge.style.color = "#fecaca";
if (saveBtn) saveBtn.disabled = true;
}
}
function renderTagChips() {
const host = document.getElementById("bsee-tag-chips");
if (!host) return;
host.innerHTML = "";
ROOT_CAUSE_TAGS.forEach(tag => {
const btn = document.createElement("button");
btn.type = "button";
btn.className = "bsee-tag-chip" + (selectedTags.has(tag) ? " active" : "");
btn.textContent = tag;
btn.onclick = () => {
if (selectedTags.has(tag)) selectedTags.delete(tag);
else selectedTags.add(tag);
renderTagChips();
};
host.appendChild(btn);
});
updateBseeMetaSummary();
}
function updateBseeMetaSummary() {
const sumEl = document.getElementById("bsee-meta-summary");
if (!sumEl) return;
const tagCnt = selectedTags.size;
const hasNote = Boolean((document.getElementById("bsee-user-note")?.value || "").trim());
if (!tagCnt && !hasNote) sumEl.textContent = "未填";
else sumEl.textContent = [tagCnt ? `已選 ${tagCnt} 項` : "", hasNote ? "有備註" : ""].filter(Boolean).join(" · ");
}
window.updateBseeMetaSummary = updateBseeMetaSummary;
window.toggleBseeMetaAccordion = function (forceOpen = null) {
const body = document.getElementById("bsee-meta-accordion-body");
const btn = document.getElementById("bsee-meta-accordion-toggle");
const arrow = document.getElementById("bsee-meta-arrow");
if (!body || !btn) return;
const nextOpen = forceOpen !== null ? Boolean(forceOpen) : body.classList.contains("hidden");
body.classList.toggle("hidden", !nextOpen);
btn.setAttribute("aria-expanded", nextOpen ? "true" : "false");
if (arrow) arrow.textContent = nextOpen ? "▾" : "▸";
};
const BSEE_SIDEBAR_KEY = "bs_bsee_sidebar_collapsed_v1";
window.toggleBseeSidebar = function (forceCollapsed = null) {
const bodyEl = document.querySelector("#bs-effect-editor-modal .bsee-body");
const btn = document.getElementById("bsee-btn-toggle-sidebar");
if (!bodyEl) return false;
const next = forceCollapsed !== null ? Boolean(forceCollapsed) : !bodyEl.classList.contains("is-sidebar-collapsed");
bodyEl.classList.toggle("is-sidebar-collapsed", next);
if (btn) {
btn.textContent = next ? "◨ 展開側欄" : "◧ 收合側欄";
btn.setAttribute("aria-pressed", next ? "true" : "false");
}
try { localStorage.setItem(BSEE_SIDEBAR_KEY, next ? "1" : "0"); } catch (e) {}
return next;
};
try {
if (localStorage.getItem(BSEE_SIDEBAR_KEY) === "1") window.toggleBseeSidebar(true);
} catch (e) {}
function getSafeViewportBox() {
const vv = window.visualViewport;
const vLeft = vv ? Math.round(vv.offsetLeft || 0) : 0;
const vTop = vv ? Math.round(vv.offsetTop || 0) : 0;
const vw = Math.min(
window.innerWidth || 1024,
document.documentElement?.clientWidth || window.innerWidth || 1024,
vv && vv.width ? Math.round(vv.width) : 99999
);
const vh = Math.min(
window.innerHeight || 768,
document.documentElement?.clientHeight || window.innerHeight || 768,
vv && vv.height ? Math.round(vv.height) : 99999
);
return { left: vLeft, top: vTop, width: Math.max(280, vw), height: Math.max(240, vh) };
}
window.closeBseeDropdowns = function () {
document.querySelectorAll("#bs-effect-editor-modal .bsee-dd-menu").forEach(m => {
m.classList.add("hidden");
m.style.position = "";
m.style.left = "";
m.style.top = "";
m.style.right = "";
m.style.maxHeight = "";
m.style.zIndex = "";
});
document.querySelectorAll("#bs-effect-editor-modal .bsee-dd-wrap > button[aria-expanded]").forEach(b => b.setAttribute("aria-expanded", "false"));
};
window.toggleBseeDropdown = function (menuId, triggerBtn) {
const menu = document.getElementById(menuId);
if (!menu) return;
const willOpen = menu.classList.contains("hidden");
window.closeBseeDropdowns();
if (willOpen) {
closeTokPopover();
menu.classList.remove("hidden");
if (triggerBtn) triggerBtn.setAttribute("aria-expanded", "true");
if (triggerBtn && triggerBtn.getBoundingClientRect) {
const vp = getSafeViewportBox();
const PAD = 12, GAP = 6;
const r = triggerBtn.getBoundingClientRect();
menu.style.position = "fixed";
menu.style.right = "auto";
menu.style.zIndex = "32550";
menu.style.overflowY = "auto";
menu.style.maxHeight = `${Math.max(160, vp.height - PAD * 2)}px`;
const mw = menu.offsetWidth || 256;
const mh = Math.min(menu.scrollHeight + 4, vp.height - PAD * 2);
const left = Math.max(vp.left + PAD, Math.min(r.left, vp.left + vp.width - mw - PAD));
const spaceBelow = Math.max(0, (vp.top + vp.height - PAD) - (r.bottom + GAP));
const spaceAbove = Math.max(0, (r.top - GAP) - (vp.top + PAD));
let top, maxH;
if (spaceBelow >= mh) { top = r.bottom + GAP; maxH = spaceBelow; }
else if (spaceAbove >= mh) { top = r.top - GAP - mh; maxH = spaceAbove; }
else if (spaceBelow >= spaceAbove) { top = r.bottom + GAP; maxH = spaceBelow; }
else { maxH = spaceAbove; top = Math.max(vp.top + PAD, r.top - GAP - Math.min(mh, maxH)); }
top = Math.max(vp.top + PAD, Math.min(top, vp.top + vp.height - PAD - Math.min(mh, maxH)));
menu.style.maxHeight = `${Math.max(140, Math.floor((vp.top + vp.height - PAD) - top))}px`;
menu.style.left = `${Math.round(left)}px`;
menu.style.top = `${Math.round(top)}px`;
}
}
};
function ensureCardSearchIndex() {
const all = Array.isArray(catalogEntries) ? catalogEntries : [];
if (cardSearchIndexRef === all && cardSearchIndexMap.size === all.length) return;
cardSearchIndexRef = all;
cardSearchIndexMap = new Map();
for (let i = 0; i < all.length; i++) {
const c = all[i];
cardSearchIndexMap.set(c.number, `${c.number} ${c.name || ""} ${c.family || ""} ${c.effect || ""}`.toLowerCase());
}
}
async function populateEffectEditorDeckFilter() {
const sel = document.getElementById("bsee-deck-filter");
if (!sel || typeof getAllDecksFromVaultDB !== "function") return;
try {
const decks = await getAllDecksFromVaultDB(true);
const prevVal = selectedDeckFilterId;
const frag = document.createDocumentFragment();
const totalAll = Array.isArray(catalogEntries) ? catalogEntries.length : 0;
const allOpt = document.createElement("option");
allOpt.value = "";
allOpt.textContent = `📂 依卡組篩選：全部卡池 (${totalAll} 張)`;
frag.appendChild(allOpt);
(decks || []).forEach(d => {
const opt = document.createElement("option");
opt.value = d.id;
opt.textContent = `🗂️ ${d.name || "未命名卡組"} (${d.cardCount || d.uniqueCount || 0} 張)`;
if (d.id === prevVal) opt.selected = true;
frag.appendChild(opt);
});
sel.replaceChildren(frag);
if (prevVal && !(decks || []).some(d => d.id === prevVal)) {
selectedDeckFilterId = "";
sel.value = "";
}
} catch (err) {
console.warn("Populate deck filter warning:", err);
}
}
window.onEffectEditorDeckFilterChange = async function () {
const sel = document.getElementById("bsee-deck-filter");
const metaEl = document.getElementById("bsee-deck-filter-meta");
selectedDeckFilterId = sel ? sel.value : "";
cardListDisplayLimit = 60;
if (!selectedDeckFilterId) {
renderEffectEditorCardList();
return;
}
if (!deckCardNumbersCache.has(selectedDeckFilterId)) {
if (metaEl && metaEl.firstElementChild) metaEl.firstElementChild.textContent = "⏳ 讀取卡組卡片清單中…";
try {
let deckObj = await getDeckFromVaultDB(selectedDeckFilterId);
if (window.globalCloudDecksCache?.[selectedDeckFilterId] && window.fetchGlobalDeckEntriesFromCloud) {
deckObj = await window.fetchGlobalDeckEntriesFromCloud(selectedDeckFilterId) || deckObj;
}
const entries = getDeckEntriesFromRecord(deckObj);
const orderList = [];
const numSet = new Set();
entries.forEach(en => {
const cat = lookupCatalog(en);
const num = String(cat?.number || en.catalogNumber || "").trim().toUpperCase();
if (num && !numSet.has(num)) {
numSet.add(num);
orderList.push(num);
}
});
deckCardNumbersCache.set(selectedDeckFilterId, { name: deckObj?.name || "卡組", set: numSet, order: orderList });
} catch (err) {
console.warn("Deck filter hydrate failed:", err);
deckCardNumbersCache.set(selectedDeckFilterId, { name: "卡組", set: new Set(), order: [] });
}
}
renderEffectEditorCardList();
};
window.scheduleEffectEditorCardList = function () {
cardListDisplayLimit = 60;
if (cardListDebounceTimer) clearTimeout(cardListDebounceTimer);
cardListDebounceTimer = setTimeout(() => {
cardListDebounceTimer = null;
renderEffectEditorCardList();
}, 120);
};
function updateCardListActiveHighlight() {
const listEl = document.getElementById("bsee-card-list");
if (!listEl) return;
listEl.querySelectorAll(".bsee-card-pick-row.active").forEach(el => el.classList.remove("active"));
const curBtn = listEl.querySelector(`[data-card-num="${CSS.escape(curCardNumber)}"]`);
if (curBtn) curBtn.classList.add("active");
}
window.renderEffectEditorCardList = function () {
const listEl = document.getElementById("bsee-card-list");
if (!listEl) return;
ensureCardSearchIndex();
const q = (document.getElementById("bsee-card-search")?.value || "").trim().toLowerCase();
const flt = document.getElementById("bsee-card-filter")?.value || "all";
const editedSet = new Set(loadHistory().map(h => h.card?.number));
const all = Array.isArray(catalogEntries) ? catalogEntries : [];
const deckEntry = selectedDeckFilterId ? deckCardNumbersCache.get(selectedDeckFilterId) : null;
let pool = all;
if (deckEntry) {
const byNum = window.catalogByNumber || new Map(all.map(c => [c.number, c]));
pool = deckEntry.order.map(num => byNum.get(num)).filter(Boolean);
}
const filtered = pool.filter(c => {
if (flt === "edited" && !editedSet.has(c.number)) return false;
if (flt === "custom" && !(Array.isArray(c.structuredEffects) && c.structuredEffects.some(e => e?.customEdited))) return false;
if (flt === "noast" && Array.isArray(c.structuredEffects) && c.structuredEffects.length > 0) return false;
if (!q) return true;
return (cardSearchIndexMap.get(c.number) || "").includes(q);
});
const metaEl = document.getElementById("bsee-deck-filter-meta");
if (metaEl && metaEl.firstElementChild) {
metaEl.firstElementChild.textContent = deckEntry ? `🗂️ 卡組：${deckEntry.name}` : "📂 全部卡池";
}
const cntEl = document.getElementById("bsee-list-count-badge");
if (cntEl) cntEl.textContent = `${filtered.length} 張`;
const slice = filtered.slice(0, cardListDisplayLimit);
if (!slice.length) {
listEl.innerHTML = '<div style="text-align:center;color:#9ca3af;font-size:11px;padding:10px">找不到符合的卡牌</div>';
return;
}
const frag = document.createDocumentFragment();
for (let i = 0; i < slice.length; i++) {
const c = slice[i];
const btn = document.createElement("button");
btn.type = "button";
btn.setAttribute("data-card-num", c.number);
btn.className = "bsee-card-pick-row" + (c.number === curCardNumber ? " active" : "");
const hasCust = Array.isArray(c.structuredEffects) && c.structuredEffects.some(e => e?.customEdited);
const hasEd = editedSet.has(c.number);
const astLen = Array.isArray(c.structuredEffects) ? c.structuredEffects.length : 0;
btn.innerHTML = `<span style="font-weight:900;color:#fde68a;flex-shrink:0">${escapeHtmlSimple(c.number)}</span>`
+ `<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#e7dfd3">${escapeHtmlSimple(c.name || "")}</span>`
+ `<span style="font-size:9.5px;padding:1px 4px;border-radius:2px;background:${hasCust ? "rgba(88,28,135,0.8)" : (astLen ? "rgba(6,78,59,0.7)" : "rgba(127,29,29,0.7)")};color:#fff;flex-shrink:0">${hasEd ? "📝" : ""}${hasCust ? "自訂" : (astLen ? `${astLen}條` : "無")}</span>`;
btn.onclick = () => selectCardInEffectEditor(c.number);
frag.appendChild(btn);
}
if (filtered.length > slice.length) {
const moreBtn = document.createElement("button");
moreBtn.type = "button";
moreBtn.className = "bsee-btn";
moreBtn.style.width = "100%";
moreBtn.textContent = `▼ 載入更多（還有 ${filtered.length - slice.length} 張）`;
moreBtn.onclick = () => { cardListDisplayLimit += 80; renderEffectEditorCardList(); };
frag.appendChild(moreBtn);
}
listEl.replaceChildren(frag);
};
function selectCardInEffectEditor(cardNumber) {
const num = String(cardNumber || "").trim().toUpperCase();
const cat = window.catalogByNumber?.get(num) || (catalogEntries || []).find(c => c.number === num);
if (!cat) return;
curCardNumber = cat.number;
const rawCurrent = (Array.isArray(cat.effects) && cat.effects.length) || (Array.isArray(cat.structuredEffects) && cat.structuredEffects.length)
? (window.BSEngineV2?.v2CardToEditorEffects
? window.BSEngineV2.v2CardToEditorEffects(cat)
: deepClone(cat.structuredEffects || cat.effects))
: (window.BSRuleCompiler?.compileCard ? deepClone(window.BSRuleCompiler.compileCard(cat)) : []);
beforeSnapshot = stripInternalKeys(rawCurrent);
draftEffects = deepClone(beforeSnapshot);
collapsedEffects.clear();
expandedAdvPanels.clear();
pinnedFlowIdx = 0;
jsonParseErr = "";
jsonDraftText = "";
const existingHist = loadHistory().find(h => h.card?.number === curCardNumber);
selectedTags = new Set(existingHist?.tags || []);
const noteEl = document.getElementById("bsee-user-note");
if (noteEl) noteEl.value = existingHist?.userNote || "";
renderTagChips();
window.toggleBseeMetaAccordion(false);
const badge = document.getElementById("bsee-current-card-badge");
if (badge) badge.textContent = `${cat.number} · ${cat.name || ""}`;
const imgEl = document.getElementById("bsee-ref-img");
if (imgEl) {
if (cat.image) { imgEl.src = cat.image; imgEl.classList.remove("hidden"); }
else imgEl.classList.add("hidden");
}
const titleEl = document.getElementById("bsee-ref-title");
if (titleEl) titleEl.textContent = `${cat.number} ${cat.name || ""}`;
const metaEl = document.getElementById("bsee-ref-meta");
if (metaEl) metaEl.textContent = [cat.type, cat.cost != null ? `Cost ${cat.cost}` : "", cat.attribute, cat.family].filter(Boolean).join(" ｜ ");
const effEl = document.getElementById("bsee-ref-effect");
if (effEl) effEl.textContent = cat.effect || "（此卡尚未填寫效果文字）";
updateCardListActiveHighlight();
renderEffectEditorContent(true);
}
function el(tag, attrs = {}, children = []) {
const node = document.createElement(tag);
for (const [k, v] of Object.entries(attrs)) {
if (k === "className") node.className = v;
else if (k === "style" && typeof v === "object") Object.assign(node.style, v);
else if (k === "text") node.textContent = v;
else if (k.startsWith("on") && typeof v === "function") node[k] = v;
else if (k === "disabled" || k === "checked" || k === "selected" || k === "readOnly") node[k] = Boolean(v);
else if (v !== undefined && v !== null) node.setAttribute(k, String(v));
}
(Array.isArray(children) ? children : [children]).forEach(ch => {
if (ch == null || ch === false) return;
node.append(typeof ch === "string" ? document.createTextNode(ch) : ch);
});
return node;
}
function makeSafeDelBtn(title, onDel, text = "✕", extraClass = "bsee-btn danger") {
return el("button", {
type: "button",
className: extraClass,
text,
title,
style: extraClass.includes("bsee-btn") ? { padding: "2px 6px", flexShrink: "0" } : {},
onmousedown: (ev) => { ev.preventDefault(); ev.stopPropagation(); },
onclick: (ev) => { ev.preventDefault(); ev.stopPropagation(); closeTokPopover(); onDel(ev); }
});
}
function makeField(label, inputEl) {
const isDirectCtrl = inputEl && /^(INPUT|SELECT|TEXTAREA)$/.test(inputEl.tagName || "");
return el(isDirectCtrl ? "label" : "div", { className: "bsee-field" }, [el("span", { text: label }), inputEl]);
}
function csvToArr(str) {
return String(str || "").split(/[,，、|\/]+/).map(s => s.trim()).filter(Boolean);
}
function arrToCsv(arr) {
return Array.isArray(arr) ? arr.join(", ") : "";
}
function isNonEmptyVal(v) {
if (v === undefined || v === null || v === "" || v === false) return false;
if (Array.isArray(v)) return v.length > 0;
if (typeof v === "object") return Object.keys(v).length > 0;
return true;
}
const BSEE_UNPREV_EFFECT_TAGS = [
["any", "這個效果（全部）"], ["exclude", "「除外效果」"], ["destroy", "「破壞效果」"], ["bp_destroy", "「BP破壞效果」"],
["exhaust", "「疲労効果」"], ["heavy_exhaust", "「重疲労効果」"], ["bounce", "「彈回／手元效果」"],
["core_move", "「移除Core效果」"], ["life_damage", "「生命減少效果」"]
];
const BSEE_UNPREV_DEF_OPTS = [
["spirit", "Spirit"], ["ultimate", "Ultimate"], ["nexus", "Nexus"], ["god", "創界神"],
["magic", "Magic"], ["brave", "Brave"], ["red", "紅色"], ["purple", "紫色"],
["green", "綠色"], ["white", "白色"], ["yellow", "黃色"], ["blue", "藍色"]
];
const CIRCLED_NUMS = ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨", "⑩"];
const EVENT_SHORT_MAP = {
AFTER_SUMMON: "召喚時", AFTER_ATTACK_DECLARE: "攻擊時", AFTER_ADVENT: "煌臨時",
AFTER_MANIFEST: "顯現時", AFTER_DEPLOY: "配置時", AFTER_TURN_FLIP: "轉醒時",
AFTER_BLOCK_DECLARE: "防禦時", AFTER_BATTLE_END: "戰鬥結束時", AFTER_CARD_DESTROYED: "破壞時",
AFTER_CARD_LEFT_FIELD_BY_OPP: "因對手離場時", FLASH_WINDOW: "Flash", MAIN_WINDOW: "Magic主要",
MAIN_STEP_ACTIVATE: "主要階段啟動", ON_BURST: "爆裂發動",
PHASE_OWN_ATTACK_START: "己方攻階開始", PHASE_ENEMY_ATTACK_START: "對手攻階開始",
PHASE_ANY_ATTACK_START: "雙方攻階開始", PHASE_OWN_END_START: "己方結束階段",
AFTER_ALLY_SUMMON: "己方召喚時", AFTER_ALLY_ADVENT: "己方煌臨時",
AFTER_ALLY_DEPLOY: "己方配置時", AFTER_ALLY_ATTACK: "己方攻擊時",
AFTER_ALLY_BLOCK: "己方防禦時", AFTER_ALLY_BLOCKED: "己方被阻擋時",
AFTER_ALLY_PLAY_OR_TURN: "己方登場/轉醒", AFTER_ALLY_TO_OPENHAND: "己方放手元時", AFTER_ENEMY_TO_OPENHAND: "對手放手元時", AFTER_OWN_BURST_ACTIVATED: "自己爆裂發動後", AFTER_OWN_BURST_SET: "自己爆裂設置時",
AFTER_OWN_COUNT_INCREASED: "計數增加時", AFTER_TRASH_CORE_TO_SPIRIT: "廢棄Core移場時",
AFTER_CARD_RETURNED_TO_DECK: "回卡組時", AFTER_ENEMY_DESTROYED: "對手被破壞時",
AFTER_ENEMY_ATTACK_OR_BLOCK: "對手攻/防時", AFTER_ENEMY_HAND_INCREASED: "對手增手牌時",
AFTER_ENEMY_GAIN_CORE_FROM_SPACE: "對手空間加Core", ON_MILLED_FROM_DECK: "被捨棄卡組時",
AFTER_LIFE_REDUCED: "生命削減時", AFTER_CARD_EXHAUSTED: "疲勞時", AFTER_CARD_REFRESHED: "回復時",
BEFORE_CARD_LEAVE_FIELD: "離場前", BEFORE_LIFE_REDUCE: "扣血前", BEFORE_MAGIC_RESOLVE: "Magic解決前",
...(window.BSEngineV2?.V2_EDITOR_EXTRA_EVENT_SHORTS || {
AFTER_TENSEI: "轉醒後", AFTER_CONTRACT_ADVENT: "契約煌臨時", AFTER_GRAN_RELEASE: "界放後",
AFTER_CARD_ANNIHILATED: "消滅時", AFTER_CARD_LEFT_FIELD: "離場時", AFTER_CARD_MOVED: "移動後",
AFTER_BRAVE_ATTACHED: "合體時", AFTER_BURST_SET: "爆裂設置時", AFTER_MIRAGE_SET: "幻境設置時",
AFTER_MAGIC_USED: "魔法使用後", AFTER_BURST_DECLARED: "爆裂宣告時"
})
};
const ZONE_SHORT_MAP = {
field: "場上", god: "創界神", hand: "手牌", openhand: "手元", trash: "廢棄區",
deck: "牌組", deck_top: "牌組頂", deck_bottom: "牌組底", burst: "爆裂區",
exclude: "除外區", soul_state: "魂狀態", advent_source: "煌臨元",
self: "這張卡自身", space: "空間", reserve: "預備區", trash_core: "廢棄區Core", life: "生命值", count: "計數區"
};
const TYPE_SHORT_MAP = { spirit: "Spirit", ultimate: "Ultimate", nexus: "Nexus", brave: "Brave", magic: "Magic", god: "創界神", burst: "爆裂" };
window.__getBseeEditorMeta = () => ({
events: EVENT_OPTIONS.map(x => x[0]),
burstConditions: BURST_CONDITION_OPTIONS.map(x => x[0]),
modifiers: MODIFIER_CATALOG.map(x => x[0]),
flags: EFFECT_FLAG_DEFS.map(x => x[0]),
conditions: ["minCount", "maxCount", "maxOppCount", "ownCountLessThanOpp", "minLife", "maxLife", "maxOwnLife", "maxOppLife", "minTurnCount", "hasCardName", "hasFamily", "hasGodFamily", "onlyGodNexusName", "hasAdventSourceName", "hasAdventSourceColor", "minBraveCount", "minOwnSymbolColors", "minOwnFieldCount", "minOwnFieldCores", "maxOwnFieldCores", "minSelfCores", "maxSelfCores", "hasOwnMirage", "hasMirageColor", "soulCoreInTrash", "soulCoreInCount", "selfInOpenhand", "minHandCount", "maxHandCount", "minOpenhandCount", "maxEnemyTrashCount", "allTrashFamilies", "fromTrashUsed", "prevSucceeded", "prevZeroBpTriggered", "prevVanishedMin", "prevVanishedCount", "prevMovedCoresMin", "prevPlayedMinCost", "selfAttackingOnly", "ownAttackStep", "oppAttackStep", "anyAttackStep", "noOppBravedInBattle"]
});
const EFFECT_FLAG_DEFS = [
["isMirage", "🌌 僅幻境【設置中】生效", "🌌 幻境設置中"],
["requireSelfInBattle", "⚔️ 僅參與本次戰鬥", "⚔️ 限參戰中"],
["fromOpenhandTrigger", "🖐️ 手元區可用（在手元區時可觸發）", "🖐️ 手元可用"],
["openhandOnly", "🖐️ 僅手元區觸發（限卡片在手元區）", "🖐️ 僅手元區"],
["fromSoulState", "魂狀態可用", "👻 魂狀態"],
["fromAdventSource", "煌臨元可用", "✨ 煌臨元"],
["fromTrashFlash", "廢棄區 Flash", "♻️ 廢棄Flash"],
["fromTrashTrigger", "廢棄區自動觸發", "♻️ 廢棄觸發"], ["exhaustedBySelfEffect", "僅限因自己效果疲勞時觸發", "⚡ 效果疲勞"],
["fromHandAccel", "手牌【加速】", "⚡ 手牌加速"],
["fromHandTrigger", "手牌觸發（攻階開始捨棄等）", "🃏 手牌觸發"],
["fromHandFlash", "手牌 Flash（非加速，如光翼蛇）", "⚡ 手牌Flash"],
["onlyIfOwnLifeReduced", "僅限己方生命減少時觸發", "❤️ 限己方扣血"],
["fromHandChange", "手牌【變換】", "⚡ 手牌變換"],
["requireOC", "需【OC中】", "🔥 需OC中"],
["requireAdvent", "需【煌臨中】", "✨ 需煌臨中"],
["requireBrave", "需【合體中】", "⚔️ 需合體中"],
["selfAttackingOnly", "僅限自身攻擊時", "⚔️ 自身攻擊時"],
["noStack", "不可重複", "1× 不可重複"],
["allyExcludeSelf", "己方觸發排除自身", "排除自身"],
...(window.BSEngineV2?.V2_EDITOR_EXTRA_FLAGS || [
["oncePerGame", "🌟 整場對戰限 1 次 (oncePerGame)", "🌟 整場1次"],
["oncePerPhase", "⏱️ 每階段限 1 次 (oncePerPhase)", "⏱️ 階段1次"],
["selfOnlyLeave", "🛡️ 僅限此卡自身離場 (selfOnlyLeave)", "🛡️ 僅自身離場"],
["soulStateMode", "👻 契約魂狀態留場置換 (soulStateMode)", "👻 魂狀態留場"],
["requireSoulCore", "🔴 需持有魂 Core (requireSoulCore)", "🔴 需魂Core"],
["requireNexusBrave", "🏛️ 需與 Nexus 合體 (requireNexusBrave)", "🏛️ 需Nexus合體"],
["allowSoulState", "👻 允許含魂狀態對象 (allowSoulState)", "👻 含魂狀態"],
["selfOnlyExhaust", "🌀 僅限此卡自身疲勞 (selfOnlyExhaust)", "🌀 僅自身疲勞"],
["requireConfirm", "✅ 強制彈出確認提示 (requireConfirm)", "✅ 確認彈窗"],
["fromOpenhandMagic", "🖐️ 手元區可使用魔法 (fromOpenhandMagic)", "🖐️ 手元魔法"],
["freeCastOnLifeReduced", "🩸 生命減少時免費施放 (freeCastOnLifeReduced)", "🩸 扣血免費"],
["byOpponentOnly", "🎯 僅限對手效果觸發 (byOpponentOnly)", "🎯 僅對手觸發"],
["ignoreBurstLock", "💥 無視爆裂封鎖發動 (ignoreBurstLock)", "💥 無視封爆"],
["magicMainAndFlash", "✨ 魔法 Main/Flash 雙時機 (magicMainAndFlash)", "✨ Main/Flash"]
])
];
function makeSvgArrow() {
const span = el("span", { className: "bsee-flow-arrow", "aria-hidden": "true" });
span.innerHTML = '<svg width="16" height="12" viewBox="0 0 16 12" fill="none"><path d="M1 6H13M9.5 2L14 6L9.5 10" stroke="currentColor" stroke-width="1.6" stroke-linecap="square" stroke-linejoin="miter"/></svg>';
return span;
}
function summarizeCondShort(cond) {
if (!cond || typeof cond !== "object") return "";
const parts = [];
if (Array.isArray(cond.allOf) && cond.allOf.length) parts.push(`(${cond.allOf.map(s => summarizeCondShort(s)).slice(0, 2).join(" 且 ")}${cond.allOf.length > 2 ? "…" : ""})`);
if (!cond.matchCard && Array.isArray(cond.anyOf) && cond.anyOf.length) parts.push(`(${cond.anyOf.map(s => summarizeCondShort(s)).slice(0, 2).join(" 或 ")}${cond.anyOf.length > 2 ? "…" : ""})`);
if (cond.not && typeof cond.not === "object") parts.push(`非(${summarizeCondShort(cond.not)})`);
if (cond.minCount != null) parts.push(`計數 ≥ ${cond.minCount}`);
if (cond.maxCount != null) parts.push(`計數 ≤ ${cond.maxCount}`);
if (cond.maxOppCount != null) parts.push(`對手計數 ≤ ${cond.maxOppCount}`);
if (cond.ownCountLessThanOpp) parts.push("己方計數 < 對手");
if (cond.maxLife != null || cond.maxOwnLife != null) parts.push(`生命 ≤ ${cond.maxLife ?? cond.maxOwnLife}`);
if (cond.minLife != null) parts.push(`生命 ≥ ${cond.minLife}`);
if (cond.maxOppLife != null) parts.push(`對手生命 ≤ ${cond.maxOppLife}`);
if (cond.minTurnCount != null) parts.push(`回合 ≥ ${cond.minTurnCount}`);
if (cond.hasCardName || cond.hasAllyName) parts.push(`有「${cond.hasCardName || cond.hasAllyName}」`);
if (cond.hasAdventSourceName) parts.push(`煌臨元「${cond.hasAdventSourceName}」`);
if (cond.hasAdventSourceColor) parts.push(`煌臨元${cond.hasAdventSourceColor}色`);
if (cond.hasGodFamily) parts.push(`有系統「${cond.hasGodFamily}」創界神`);
if (cond.onlyGodNexusName) parts.push(`僅創界神「${cond.onlyGodNexusName}」`);
if (cond.hasFamily) parts.push(`有系統「${cond.hasFamily}」`);
if (cond.minBraveCount != null) parts.push(`合體 ≥ ${cond.minBraveCount}`);
if (cond.minOwnSymbolColors != null) parts.push(`己方標誌 ≥ ${cond.minOwnSymbolColors}色`);
if (cond.minOwnFieldCount != null) parts.push(`己方場上 ≥ ${cond.minOwnFieldCount}張`);
if (cond.hasMirageColor) parts.push(`幻境(${Array.isArray(cond.hasMirageColor) ? cond.hasMirageColor.join("/") : cond.hasMirageColor})`);
if (cond.hasOwnMirage) parts.push("已設幻境");
if (cond.soulCoreInTrash) parts.push("魂Core在廢棄");
if (cond.soulCoreInCount) parts.push("魂Core在計數");
if (cond.selfInOpenhand) parts.push("自身在手元區");
if (cond.minHandCount != null) parts.push(`手牌 ≥ ${cond.minHandCount}`);
if (cond.maxHandCount != null) parts.push(`手牌 ≤ ${cond.maxHandCount}`);
if (cond.minOpenhandCount != null) parts.push(`手元 ≥ ${cond.minOpenhandCount}`);
if (cond.maxEnemyTrashCount != null) parts.push(`對手廢棄 ≤ ${cond.maxEnemyTrashCount}`);
if (Array.isArray(cond.allTrashFamilies) && cond.allTrashFamilies.length) parts.push(`廢棄區全為「${cond.allTrashFamilies.join("/")}」`);
if (cond.fromTrashUsed) parts.push("自廢棄區發動");
if (cond.prevSucceeded) parts.push("上步成功");
if (cond.prevZeroBpTriggered) parts.push("令BP變為0");
if (cond.prevVanishedMin != null) parts.push(`消滅 ≥ ${cond.prevVanishedMin}`);
if (cond.prevVanishedCount != null) parts.push(`消滅＝${cond.prevVanishedCount}`);
if (cond.prevMovedCoresMin != null) parts.push(`移Core ≥ ${cond.prevMovedCoresMin}`);
if (cond.prevPlayedMinCost != null) parts.push(`登場Cost ≥ ${cond.prevPlayedMinCost}`);
if (cond.selfAttackingOnly || cond.selfIsAttacker) parts.push("⚔️ 僅自身攻擊時");
if (cond.ownAttackStep) parts.push("己方攻階");
if (cond.oppAttackStep) parts.push("對手攻階");
if (cond.anyAttackStep) parts.push("雙方攻階");
if (cond.minSelfCores != null) parts.push(`自身Core ≥ ${cond.minSelfCores}`);
if (cond.maxSelfCores != null) parts.push(`自身Core ≤ ${cond.maxSelfCores}`);
if (cond.minOwnFieldCores != null) parts.push(`自己場上Core ≥ ${cond.minOwnFieldCores}`);
if (cond.maxOwnFieldCores != null) parts.push(`自己場上Core ≤ ${cond.maxOwnFieldCores}`);
if (cond.minOppFieldCores != null) parts.push(`對手場上Core ≥ ${cond.minOppFieldCores}`);
if (cond.maxOppFieldCores != null) parts.push(`對手場上Core ≤ ${cond.maxOppFieldCores}`);
if (cond.minOwnGodCores != null) parts.push(`自己創界神Core ≥ ${cond.minOwnGodCores}`);
if (cond.minOwnReserveCores != null) parts.push(`自己預備區Core ≥ ${cond.minOwnReserveCores}`);
if (cond.minOwnTrashCores != null) parts.push(`自己廢棄區Core ≥ ${cond.minOwnTrashCores}`);
if (cond.prevMovedCoresMin != null) parts.push(`藉此放置${cond.prevMovedCoresMin}個以上Core時`);
if (cond.noOppBravedInBattle) parts.push("對手合體怪未在戰鬥中");
if (cond.prevAddedToHand) parts.push("藉此加入手牌時");
if (cond.prevSummonedAny) parts.push("以此效果召喚時");
if (cond.summonedByBurst) parts.push("爆裂召喚");
if (cond.summonedFromZone) parts.push(`自${ZONE_SHORT_MAP[cond.summonedFromZone] || cond.summonedFromZone}召喚`);
if (cond.hasOwnCard) parts.push(`有${summarizeQueryShort(cond.hasOwnCard)}`);
if (cond.oppHasCard) parts.push(`對手有${summarizeQueryShort(cond.oppHasCard)}`);
if (cond.enemyOpenhandHas) parts.push(`對手手元有${summarizeQueryShort(cond.enemyOpenhandHas)}`);
if (cond.minAllyFamilyCount) parts.push(`己方「${cond.minAllyFamilyCount.family || ""}」≥${cond.minAllyFamilyCount.count || 1}`);
if (cond.trashedAnyMatch) parts.push(`🗑️ 藉此送至廢棄區含：${summarizeQueryShort(cond.trashedAnyMatch)}`);
if (cond.discardedAnyMatch) parts.push(`🗑️ 藉此捨棄含：${summarizeQueryShort(cond.discardedAnyMatch)}`);
if (cond.movedAnyMatch) parts.push(`📦 藉此移動含：${summarizeQueryShort(cond.movedAnyMatch)}`);
if (cond.milledAnyMatch) parts.push(`♻️ 藉此磨牌含：${summarizeQueryShort(cond.milledAnyMatch)}`);
if (cond.matchCard) parts.push(`前步卡符合條件`);
if (cond.selfNameIncludes) parts.push(`自身含「${cond.selfNameIncludes}」`);
if (cond.summonedByEffect) parts.push("✨ 以效果召喚");
if (cond.destroyedMinBP != null) parts.push(`破壞BP ≥ ${cond.destroyedMinBP}`);
if (cond.didAction) parts.push("前步已執行動作");
if (cond.minEnemyHandAndOpenhand != null) parts.push(`對手手牌+手元 ≥ ${cond.minEnemyHandAndOpenhand}`);
if (cond.onlyIfTargetNotSelf) parts.push("對象非自身");
if (cond.vanishedTarget) parts.push("令對手消滅");
if (cond.expr) parts.push(describeFormulaZh(cond.expr));
if (cond.cardCostMin != null) parts.push(`對象Cost ≥ ${cond.cardCostMin}`);
if (cond.cardCostMax != null) parts.push(`對象Cost ≤ ${cond.cardCostMax}`);
if (cond.minFamilyColors) parts.push(`「${cond.minFamilyColors.family || ""}」≥${cond.minFamilyColors.count || 6}色標誌`);
return parts.length ? parts.slice(0, 3).join(" & ") + (parts.length > 3 ? "…" : "") : "自訂條件";
}
function summarizeQueryShort(q) {
if (!q || typeof q !== "object") return "目標";
if (q.card === "$self" || q.selfOnly) return "自身";
if (q.card === "$payload.card") return "該對象卡牌";
if (q.card === "$prevTargets") return "前步指定的對象";
if (q.card === "$payload.sourceCard") return "觸發的己方卡牌";
if (q.card === "$ctx.discarded[0]") return "前步棄卡";
if (q.ref === "$ctx.played[0]") return "前步召喚卡";
const parts = [];
if (q.owner === "opponent") parts.push("對手");
else if (q.owner === "self") parts.push("自己");
else if (q.owner === "any") parts.push("雙方");
if (q.all) parts.push(q.minCount > 0 ? `全部(至少${q.minCount}張)` : "全部");
else if (q.countExpr) parts.push(`${describeFormulaZh(q.countExpr)}${q.minCount > 0 ? `(至少${q.minCount}張)` : ""}`);
else if (q.count != null) parts.push(`${(q.upTo && Number(q.count) >= 90) ? "任意張" : `${q.upTo ? "最多" : ""}${q.count}張`}${q.minCount > 0 ? `(至少${q.minCount}張)` : ""}`);
else if (q.minCount > 0) parts.push(`至少${q.minCount}張`);
if (q.pureColor) parts.push(`純${q.pureColor}色`);
else if (Array.isArray(q.colors) && q.colors.length) parts.push(`${q.colors.slice(0, 2).join("/")}色`);
if (Array.isArray(q.families) && q.families.length) parts.push(`「${q.families.slice(0, 2).join("/")}」`);
if (Array.isArray(q.nameIncludes) && q.nameIncludes.length) parts.push(`「${q.nameIncludes.slice(0, 2).join("/")}」`);
if (q.maxBP != null) parts.push(`BP≤${q.maxBP}`);
else if (q.maxBPExpr) parts.push(`BP≤${describeFormulaZh(q.maxBPExpr)}`);
if (q.minBP != null) parts.push(`BP≥${q.minBP}`);
if (q.exactCost != null) parts.push(`C=${q.exactCost}`);
if (Array.isArray(q.exactCosts) && q.exactCosts.length) parts.push(`C=${q.exactCosts.join("/")}`);
if (q.maxCost != null) parts.push(`C≤${q.maxCost}`);
else if (q.maxCostExpr) parts.push(`C≤${describeFormulaZh(q.maxCostExpr)}`);
if (q.minBaseCost != null) parts.push(`原本C≥${q.minBaseCost}`);
if (q.maxBaseCost != null) parts.push(`原本C≤${q.maxBaseCost}`);
if (q.minCost != null) parts.push(`C≥${q.minCost}`);
if (q.maxCores != null) parts.push(`Core≤${q.maxCores}`);
if (q.minCores != null) parts.push(`Core≥${q.minCores}`);
if (q.exactCores != null) parts.push(`Core=${q.exactCores}`);
if (q.minSymbols != null) parts.push(`標≥${q.minSymbols}`);
if (q.maxSymbols != null) parts.push(`標≤${q.maxSymbols}`);
else if (q.maxSymbolsExpr) parts.push(`標≤${describeFormulaZh(q.maxSymbolsExpr)}`);
if (q.exactSymbols != null) parts.push(`標=${q.exactSymbols}`);
if (q.highestBP) parts.push("BP最高");
if (q.lowestBP || q.mode === "lowest_bp") parts.push("BP最低");
if (q.hasSoulBurst) parts.push("[S爆裂]");
if (q.mode === "lowest_bp") parts.push("BP最低");
if (q.distinctName) parts.push("不同卡名");
if (q.excludeSelf) parts.push("自身以外");
if (q.excludeSixColor) parts.push("6色以外");
if (q.ignoreBraveCost) parts.push("無視Brave費");
if (q.requireContract) parts.push("契約");
if (q.requireBraved) parts.push("合體中");
if (q.spiritStateOnly) parts.push("Spirit狀態");
if (q.sumLimit?.field || q.sumLimitExpr) {
const f = (q.sumLimit?.field || "cost").toUpperCase();
const rawLim = q.sumLimit?.maxExpr || q.sumLimitExpr || q.sumLimit?.max;
const lim = (q.sumLimit?.maxExpr || q.sumLimitExpr) && typeof describeFormulaZh === "function" ? describeFormulaZh(rawLim) : rawLim;
parts.push(`合計${f}≤${lim}`);
}
if (Array.isArray(q.anyOf) && q.anyOf.length) parts.push(`(${q.anyOf.map(sub => summarizeQueryShort(sub)).slice(0, 2).join(" 或 ")})`);
const hasGodType = Array.isArray(q.types) && q.types.includes("god");
const nonFieldZones = Array.isArray(q.zones) ? q.zones.filter(z => z && z !== "field" && !(hasGodType && z === "god")) : [];
if (nonFieldZones.length) parts.push(nonFieldZones.map(z => ZONE_SHORT_MAP[z] || z).slice(0, 2).join("/"));
if (Array.isArray(q.types) && q.types.length) parts.push(q.types.map(t => TYPE_SHORT_MAP[t] || t).slice(0, 4).join("/"));
else if (!nonFieldZones.length && Array.isArray(q.zones) && q.zones.length) parts.push(q.zones.map(z => ZONE_SHORT_MAP[z] || z).slice(0, 2).join("/"));
return parts.join("") || "目標卡";
}
function summarizeWhileAttackingShort(wa, selfAttackingOnly) {
if (selfAttackingOnly || wa === true || (wa && typeof wa === "object" && wa.selfOnly)) return "自身攻擊期間";
if (!wa || typeof wa !== "object") return "";
return `${summarizeQueryShort(wa)}攻擊期間`;
}
function openWhileAttackingPopover(anchor, wa, selfAttackingOnly, onApply) {
const initQ = (selfAttackingOnly || wa === true)
? { selfOnly: true }
: (wa && typeof wa === "object" ? deepClone(wa) : { owner: "self", types: ["spirit"] });
openQuickQueryFilterPopover(anchor, initQ, (nq) => {
onApply(nq && nq.selfOnly ? true : nq);
});
}
function summarizeModifierShort(mod) {
if (!mod || typeof mod !== "object") return "持續效果";
const out = [];
if (mod.bpDelta) out.push(`BP ${mod.bpDelta > 0 ? "+" : ""}${mod.bpDelta}`);
if (mod.costMod || mod.costDelta) { const cm = Number(mod.costMod ?? mod.costDelta); out.push(`Cost ${cm > 0 ? "+" : ""}${cm}`); }
if (mod.symbolDelta) out.push(`標誌 +${mod.symbolDelta}`);
if (mod.fixedSymbolCount != null) out.push(`固定 ${mod.fixedSymbolCount} 標`);
if (mod.overrideSymbolColors || mod.setSymbols) { const ov = mod.overrideSymbolColors || mod.setSymbols; out.push(`覆寫標誌:${Array.isArray(ov) ? ov.join("") : ov}`); }
if (Array.isArray(mod.heavyArmor) && mod.heavyArmor.length) out.push(`超裝甲:${mod.heavyArmor.join("/")}`);
if (Array.isArray(mod.armorColors) && mod.armorColors.length) out.push(`裝甲:${mod.armorColors.join("/")}`);
if (Array.isArray(mod.addSymbolColors) && mod.addSymbolColors.length) out.push(`標誌兼${mod.addSymbolColors.join("/")}`);
if (Array.isArray(mod.addColoredSymbols) && mod.addColoredSymbols.length) out.push(`追加${mod.addColoredSymbols.join("/")}標`);
if (mod.treatAsNameInSpiritState) out.push(`Spirit時視為「${mod.treatAsNameInSpiritState}」`);
if (mod.allowFreeContractAdventOnSelf) out.push("免魂Core契約煌臨");
if (mod.adventSourceAutoBrave) out.push("煌臨元自動合體");
if (mod.adventAttachCardName) out.push(`追加「${mod.adventAttachCardName}」為煌臨元`);
if (mod.destroyBpBonus) out.push(`BP破壞+${mod.destroyBpBonus}`);
if (mod.lvCostDelta) out.push(`維持Lv Cost ${mod.lvCostDelta > 0 ? "+" : ""}${mod.lvCostDelta}`);
if (mod.enemyLvCostDelta) out.push(`對手維持Lv Cost ${mod.enemyLvCostDelta > 0 ? "+" : ""}${mod.enemyLvCostDelta}`);
if (mod.satisfyReduction) out.push(formatSingleModifierLabel("satisfyReduction", mod.satisfyReduction));
if (mod.magicAccelTaxReserveToTrash) out.push(formatSingleModifierLabel("magicAccelTaxReserveToTrash", mod.magicAccelTaxReserveToTrash));
if (mod.noLeaveFieldReplace) {
const r = window.normalizeNoLeaveRule ? window.normalizeNoLeaveRule(mod.noLeaveFieldReplace) : null;
if (r && typeof mod.noLeaveFieldReplace === "object") {
const cLbl = { bp_destroy: "BP破", effect_destroy: "效破", battle_destroy: "戰破", any_leave: "離場" }[r.cause] || r.cause;
out.push(`${cLbl}${(r.victimTypes || []).join("/")}不能留場`);
} else out.push("不能留在場上");
}
if (mod.coreRemoveBonus) out.push(`移Core+${mod.coreRemoveBonus}`);
if (mod.treatAsSpiritBp) out.push(`轉神 BP${mod.treatAsSpiritBp}`);
if (mod.treatAsMaxLv) out.push("視為最高Lv");
if (mod.zeroGodSymbols) out.push("創界神0標");
if (Array.isArray(mod.freePlayColors) && mod.freePlayColors.length) out.push(`${mod.freePlayColors.join("/")}卡0費`);
if (mod.atField) out.push("A.T.力場");
if (mod.immuneBattleDestroy) out.push("防戰破");
if (mod.lifeCannotHitZeroByEffect) out.push("效果生命防0");
if (mod.immuneToOppDestroy) out.push("防對手破壞");
if (mod.unblockable) out.push("不可防禦");
if (mod.canBlockExhausted) out.push("疲勞可防禦");
if (mod.noBurst) out.push("封爆裂");
if (mod.noMagic) out.push("封Magic");
if (mod.noEffectSummon) out.push("封效果召喚");
if (mod.cannotBeUsed) out.push("該張卡牌不可使用");
if (mod.unpreventableBattleEffects) out.push("指定攻擊／BP比拼不可防止");
if (mod.cannotMoveCores) out.push("Core不能移動");
if (mod.attackWithoutExhausting) out.push("攻擊時不疲勞");
if (mod.noFlashOnBlock) out.push("防禦時禁Flash");
if (mod.effectSummonCostAs != null) out.push(`手牌/廢棄區被效果召喚時視為Cost ${mod.effectSummonCostAs}`);
if (mod.noEndAttackStep) out.push("不可結攻階");
if (mod.noDeckMill) out.push("防磨牌");
if (mod.preventLifeLoss) out.push("防止扣血");
if (mod.stayOnField || mod.preventLeaveField) out.push("留在場上");
if (mod.cancelMagic || mod.negateMagic) out.push("無效化Magic");
if (mod.designatedAttack) out.push("指定攻擊");
if (mod.cantAttackOrBlock) out.push("不可攻防");
if (mod.negateEffects) out.push("效果無效");
if (mod.colorless) out.push("視為無色");
if (mod.enemyLvCostDelta) out.push(`對手Lv維持+${mod.enemyLvCostDelta}`);
if (mod.lockCardUseByZoneProp) {
const lk = mod.lockCardUseByZoneProp;
const zL = { openhand: "手元區", trash: "廢棄區", field: "場上", god: "創界神", exclude: "除外區", hand: "手牌" }[lk.zone || "openhand"] || lk.zone;
const pL = { cost: "相同Cost", color: "相同屬性", family: "相同系統" }[lk.prop || "cost"] || lk.prop;
out.push(`封鎖與${lk.zoneOwner === "opponent" ? "己方" : "對手"}${zL}${pL}卡`);
} else if (mod.lockEnemyOpenhandCosts) {
out.push("封鎖與對手手元同Cost卡");
}
if (mod.ruleFlag) {
const rawTxt = String(mod.label || "").trim();
return rawTxt ? `⚠️ 待補動作：「${rawTxt.slice(0, 26)}${rawTxt.length > 26 ? "…" : ""}」` : "⚠️ 待補動作（點此換成真正積木）";
}
if (!out.length) {
const ks = Object.keys(mod).filter(k => mod[k] !== undefined && mod[k] !== false && k !== "ruleFlag" && k !== "label");
if (!ks.length) return "尚未設定屬性";
const zhLabels = ks.slice(0, 3).map(k => {
const lbl = typeof formatSingleModifierLabel === "function" ? formatSingleModifierLabel(k, mod[k]) : k;
return String(lbl || k).replace(/^[🛡️🚫⚔️✨💥🔒⚡💎🖐️🌌🔴🔵🟢🟣🟡⚪❤️🎯📌🔄📦🌟]+\s*/, "").trim();
});
return zhLabels.join("・") + (ks.length > 3 ? "…" : "");
}
return out.slice(0, 3).join("・") + (out.length > 3 ? "…" : "");
}
function summarizeOpShort(node) {
if (!node || typeof node !== "object") return "動作";
const op = node.op;
if (op === "MOVE_CARDS") {
if (node.mode === "reveal_deck") {
const restLbl = ZONE_SHORT_MAP[node.restTo] || (node.restTo === "bottom" ? "牌組底" : node.restTo === "top" ? "牌組頂" : "廢棄區");
return `公開牌組 ${node.revealCount || 1} 張（餘➔${restLbl}）`;
}
const q = node.query || {};
const toZ = node.to?.zone || "trash";
const cnt = q.all ? "全部" : (q.countExpr ? `[${q.countExpr}]` : (q.count ?? 1));
const isDeck = Array.isArray(q.zones) && q.zones.length === 1 && q.zones[0] === "deck";
if (isDeck && toZ === "hand") return `${q.owner === "opponent" ? "對手" : ""}抽 ${cnt} 張${q.position === "bottom" ? "(牌組底)" : ""}`;
if (isDeck && toZ === "trash") return `捨棄${q.owner === "opponent" ? "對手" : ""}牌組${q.position === "bottom" ? "底" : "頂"} ${cnt} 張`;
if (Array.isArray(q.zones) && q.zones.includes("hand") && toZ === "trash") return `捨棄${q.owner === "opponent" ? "對手" : ""}手牌 ${cnt} 張`;
if (node.to?.reason === "destroy") return `破壞 ${summarizeQueryShort(q)}`;
if (toZ === "field" || toZ === "god") return `${node.to?.freePlay ? "免費" : (node.to?.payCost != null ? `付${node.to.payCost}` : "")}${node.to?.reason === "deploy" ? "配置" : "召喚"} ${summarizeQueryShort(q)}`;
if (toZ === "hand") return `${summarizeQueryShort(q)} 回手牌`;
if (toZ === "deck_bottom" || toZ === "deck_top") return `${summarizeQueryShort(q)} ➔ ${ZONE_SHORT_MAP[toZ]}`;
if (toZ === "openhand") return `${summarizeQueryShort(q)} 放手元`;
if (toZ === "exclude") return `除外 ${summarizeQueryShort(q)}`;
return `${summarizeQueryShort(q)} ➔ ${ZONE_SHORT_MAP[toZ] || toZ}`;
}
if (op === "MOVE_CORES") {
const fr = node.from || {};
const to = node.to || {};
const isLegacySelfGod = Boolean(fr.query && fr.query.owner === "opponent" && to.card === "$self" && ((fr.query.zones || []).includes("god") || (fr.query.types || []).includes("god")) && /自己[^。\n]*創界神/.test(String(node.text || "")));
const dispFrQ = isLegacySelfGod ? { ...fr.query, owner: "self" } : fr.query;
const frLbl = fr.card === "$self" ? "自身" : (dispFrQ ? summarizeQueryShort(dispFrQ) : `${fr.owner === "opponent" ? "對手" : ""}${ZONE_SHORT_MAP[fr.zone] || fr.zone || "空間"}`);
const toLbl = to.card === "$self" ? "自身" : (to.query ? summarizeQueryShort(to.query) : `${to.owner === "opponent" ? "對手" : ""}${ZONE_SHORT_MAP[to.zone] || to.zone || "預備區"}`);
let amt = node.all ? "全部" : (node.amountExpr ? `[${node.amountExpr}]` : (node.amount ?? 1));
if (node.amountBy) {
const ab = node.amountBy;
const capTxt = (ab.maxCount ?? ab.maxCap) != null ? `・最多${ab.maxCount ?? ab.maxCap}` : "";
amt = `依${summarizeQueryShort({ ...ab, count: undefined })}數${capTxt}`;
} else if (node.maxCount != null || node.maxCap != null) {
amt = `${amt}(最多${node.maxCount ?? node.maxCap})`;
}
return `${frLbl} ➔ ${toLbl} (${amt} Core)`;
}
if (op === "GRAN_RELEASE") {
const gq = node.godQuery || {};
const cols = Array.isArray(gq.colors) && gq.colors.length ? gq.colors.join("/") : "";
const fams = Array.isArray(gq.families) && gq.families.length ? `「${gq.families.slice(0, 2).join("/")}」` : "";
const nms = Array.isArray(gq.nameIncludes) && gq.nameIncludes.length ? `「${gq.nameIncludes.slice(0, 2).join("/")}」` : "";
return `【界放:${node.amount || 1}】自己${cols}${fams}${nms}創界神 ➔ 自身`;
}
if (op === "MOVE_SOUL_CORE") {
const frs = (node.fromZones || ["reserve", "trash"]).map(z => ZONE_SHORT_MAP[z] || z).join("/");
return `魂Core ${frs} ➔ ${ZONE_SHORT_MAP[node.toZone] || node.toZone || "計數區"}`;
}
if (op === "MODIFY_COUNTER") {
const ow = node.owner === "opponent" ? "對手" : "自己";
const st = ZONE_SHORT_MAP[node.stat || "count"] || node.stat;
const d = Number(node.delta || 0);
return `${ow}${st} ${d >= 0 ? "+" : ""}${d}`;
}
if (op === "SET_CARD_STATE") {
const stLbl = { refresh: "回復", exhaust: "疲勞", heavy_exhaust: "重疲勞", flip_turn: "轉醒翻面", zero_turn: "零轉醒翻面", revert_turn: "翻回A面" }[node.state] || node.state;
return `${stLbl} ${summarizeQueryShort(node.query)}`;
}
if (op === "CHANGE_SWAP") return `【變換】互換 ${summarizeQueryShort(node.targetQuery)}`;
if (op === "ADD_MODIFIER") {
const sc = { turn: "本回合", battle: "本戰", until_next_own_end: "至下個己方結束階段", next_turn: "至下回合", event: "替換", permanent: "常駐" }[node.scope] || "";
return `${sc ? sc + " " : ""}${summarizeModifierShort(node.modifier)}`;
}
if (op === "INVOKE_CARD_EFFECT") return `${node.asColorless ? "無色" : ""}借用 ${EVENT_SHORT_MAP[node.trigger] || "卡牌"}效果`;
if (op === "ATTACH_CARD") return `${node.mode === "add_advent_source" ? "追加煌臨元" : "煌臨"} ${summarizeQueryShort(node.query)}`;
if (op === "ACTIVATE_BURST") return "立即發動爆裂";
if (op === "CONTROL_FLOW_PHASE") {
return { end_attack_step: "結束攻擊階段", end_attack_step_after_battle: "戰畢結束攻階", end_battle_now: "即時完結戰鬥", skip_next_opponent_turn: "跳過對手下回合", end_turn_now: "即時結束回合" }[node.action] || node.action;
}
if (op === "REORDER_CARDS") return `重排${node.owner === "opponent" ? "對手" : ""}牌組${node.position === "bottom" ? "底" : "頂"} ${node.countExpr || node.count || 3} 張`;
if (op === "MANUAL_REMIND") return `💬 手動提醒：${String(node.message || node.text || "請手動結算").slice(0, 18)}`;
return node.text || op || "動作";
}
function jumpToEffectEditorPath(efIdx, targetPath, opts = {}) {
const needExpandCard = collapsedEffects.has(efIdx);
if (needExpandCard) collapsedEffects.delete(efIdx);
let needRerender = needExpandCard;
if (opts.openAdvKey && !expandedAdvPanels.has(opts.openAdvKey)) {
expandedAdvPanels.add(opts.openAdvKey);
needRerender = true;
}
if (needRerender) renderEffectEditorContent(false);
requestAnimationFrame(() => {
const container = document.getElementById("bsee-content");
if (!container) return;
const targetEl = (targetPath && container.querySelector(`[data-bsee-path="${CSS.escape(targetPath)}"]`))
|| container.querySelector(`[data-bsee-ef-card="${efIdx}"]`);
if (!targetEl) return;
targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
targetEl.classList.remove("bsee-jump-highlight");
void targetEl.offsetWidth;
targetEl.classList.add("bsee-jump-highlight");
setTimeout(() => targetEl.classList.remove("bsee-jump-highlight"), 1300);
});
}
function makeFlowButton(efIdx, path, cls, label, stepBadge = null, jumpOpts = {}) {
const kids = [];
if (stepBadge) kids.push(el("span", { className: "bsee-fnode-step", text: stepBadge }));
kids.push(el("span", { className: "bsee-fnode-txt", text: label }));
return el("button", {
type: "button",
className: `bsee-fnode ${cls}`,
title: `${label}（點擊展開並跳轉至對應編輯區塊）`,
onclick: (ev) => {
ev.stopPropagation();
jumpToEffectEditorPath(efIdx, path, jumpOpts);
}
}, kids);
}
function buildScriptFlowNodes(efIdx, node, path, stepPrefix = null) {
if (!node || typeof node !== "object") return [el("span", { className: "bsee-fmuted", text: "（尚未設定動作）" })];
if (node.type === "SEQ") {
const list = Array.isArray(node.nodes) ? node.nodes : [];
if (!list.length) return [makeFlowButton(efIdx, path, "is-op", "空白序列 (SEQ)")];
const out = [];
list.forEach((ch, i) => {
if (i > 0) out.push(makeSvgArrow());
const badge = CIRCLED_NUMS[i] || `#${i + 1}`;
out.push(...buildScriptFlowNodes(efIdx, ch, `${path}.nodes.${i}`, badge));
});
return out;
}
if (node.type === "PAY_THEN") {
const out = [];
out.push(makeFlowButton(efIdx, `${path}.cost`, "is-cost", `💰 ${summarizeOpShort(node.cost)}`, stepPrefix));
out.push(makeSvgArrow());
out.push(...buildScriptFlowNodes(efIdx, node.then, `${path}.then`, null));
return out;
}
if (node.type === "IF") {
const condTxt = summarizeCondShort(node.cond);
const branch = el("div", { className: "bsee-fbranch" });
branch.appendChild(makeFlowButton(efIdx, `${path}.cond`, "is-cond", `❓ ${condTxt}`, stepPrefix));
const lanes = el("div", { className: "bsee-fbranch-lanes" });
const yesLane = el("div", { className: "bsee-fbranch-lane" }, [
el("span", { className: "bsee-flane-tag is-yes", text: "✅ 達成時" }),
makeSvgArrow(),
...buildScriptFlowNodes(efIdx, node.then, `${path}.then`, null)
]);
const noLane = el("div", { className: "bsee-fbranch-lane" }, [
el("span", { className: "bsee-flane-tag is-no", text: "❌ 未達成時" }),
makeSvgArrow(),
...(node.else ? buildScriptFlowNodes(efIdx, node.else, `${path}.else`, null) : [el("span", { className: "bsee-fmuted", text: "略過" })])
]);
lanes.append(yesLane, noLane);
branch.appendChild(lanes);
return [branch];
}
if (node.type === "CHOOSE") {
const optsArr = Array.isArray(node.options) ? node.options : [];
const branch = el("div", { className: "bsee-fbranch" });
branch.appendChild(makeFlowButton(efIdx, path, "is-trigger", `🔀 多選一 (${optsArr.length})`, stepPrefix));
const lanes = el("div", { className: "bsee-fbranch-lanes" });
optsArr.forEach((optN, i) => {
lanes.appendChild(el("div", { className: "bsee-fbranch-lane" }, [
el("span", { className: "bsee-flane-tag is-opt", text: `選項 ${CIRCLED_NUMS[i] || i + 1}` }),
makeSvgArrow(),
...buildScriptFlowNodes(efIdx, optN, `${path}.options.${i}`, null)
]));
});
branch.appendChild(lanes);
return [branch];
}
if (node.op === "GRAN_RELEASE") {
const out = [makeFlowButton(efIdx, path, "is-cost", `✨ ${summarizeOpShort(node)}`, stepPrefix)];
if (node.then) {
out.push(makeSvgArrow());
out.push(...buildScriptFlowNodes(efIdx, node.then, `${path}.then`, null));
}
return out;
}
if (node.type === "REPEAT") {
const repLbl = node.timesExpr ? `🔁 重複 [${node.timesExpr}] 次` : `🔁 重複 ${node.times || 2} 次`;
const box = el("div", { className: "bsee-frepeat" }, [
makeFlowButton(efIdx, path, "is-cond", repLbl, stepPrefix),
makeSvgArrow(),
...buildScriptFlowNodes(efIdx, node.body, `${path}.body`, null)
]);
return [box];
}
if (node.type === "PARAM_OVERRIDE") {
const pk = String(node.paramKey || "A");
const out = [makeFlowButton(efIdx, path, "is-cond", `🏷️ 改寫 #${pk} (${node.defaultVal ?? 1}➔${node.overrideVal ?? 10})`, stepPrefix)];
if (node.body) {
out.push(makeSvgArrow());
out.push(...buildScriptFlowNodes(efIdx, node.body, `${path}.body`, null));
}
return out;
}
if (node.type === "DERIVED_BARRIER") {
return [makeFlowButton(efIdx, path, "is-cond", "⏳ 這個效果發揮後", stepPrefix)];
}
if (node.type === "TRAILING_MOD") {
const tmTag = (BSEE_UNPREV_EFFECT_TAGS.find(x => x[0] === (node.effectTag || "any"))?.[1]) || "這個效果";
const tmCond = (node.cond && Object.keys(node.cond).length) ? `${summarizeCondShort(node.cond)}時：` : "";
const tmAct = node.modKind === "colorless" ? "視為無色" : "不可被對手效果防止";
return [makeFlowButton(efIdx, path, "is-cond", `🛡️ ${tmCond}${tmTag}${tmAct}`, stepPrefix)];
}
return [makeFlowButton(efIdx, path, "is-op", summarizeOpShort(node), stepPrefix)];
}
function renderEffectMiniFlowchart(ef, idx) {
const strip = el("div", { className: "bsee-flow-strip" });
const kind = ef.kind || "TRIGGERED";
const row = el("div", { className: "bsee-flow-row" });
if (kind === "TRIGGERED") {
const evs = Array.isArray(ef.events) && ef.events.length ? ef.events : [];
const evLbl = evs.length ? evs.map(e => EVENT_SHORT_MAP[e] || e).slice(0, 2).join(" / ") + (evs.length > 2 ? "…" : "") : "未設觸發時機";
const lvTag = (ef.minLv || 0) > 0 ? `Lv${ef.minLv}+ ` : "";
row.appendChild(makeFlowButton(idx, `ef-${idx}-events`, "is-trigger", `⚡ ${lvTag}${evLbl}`));
} else if (kind === "CONTINUOUS") {
const lvTag = (ef.minLv || 0) > 0 ? `Lv${ef.minLv}+ ` : "";
row.appendChild(makeFlowButton(idx, `ef-${idx}-meta`, "is-aura", `🛡️ ${lvTag}常時效果`));
} else if (kind === "REPLACEMENT") {
row.appendChild(makeFlowButton(idx, `ef-${idx}-events`, "is-cost", `🔄 替換：${EVENT_SHORT_MAP[ef.event] || ef.event || "事件前"}`));
} else if (kind === "INTERRUPT") {
row.appendChild(makeFlowButton(idx, `ef-${idx}-events`, "is-cost", `🚫 攔截：${EVENT_SHORT_MAP[ef.event] || ef.event || "事件前"}`));
} else if (kind === "ADVENT_RULE") {
const aLbl = { contract_advent: "契約煌臨", advent: "煌臨", "煌臨": "煌臨", super_advent: "超煌臨", super_contract_advent: "超契約煌臨", ura_advent: "裏煌臨", manifest: "顯現" }[ef.adventType] || "煌臨";
const cTag = (ef.minCount || 0) > 0 ? `・C${ef.minCount}+` : "";
row.appendChild(makeFlowButton(idx, `ef-${idx}-advent`, "is-rule", `✨ ${aLbl}${cTag}`));
} else if (kind === "MIRAGE_RULE") {
row.appendChild(makeFlowButton(idx, `ef-${idx}-mirage`, "is-rule", `🌌 幻境 Cost ${ef.mirageCost ?? 2}${ef.mirageReduction ? `(${ef.mirageReduction})` : ""}`));
}
const activeFlags = EFFECT_FLAG_DEFS.filter(([fk]) => Boolean(ef[fk])).map(([, , shortL]) => shortL);
if (ef.whileAttacking && !ef.selfAttackingOnly && !ef.condition?.selfAttackingOnly) activeFlags.push(`⚔️ ${summarizeWhileAttackingShort(ef.whileAttacking, false)}`);
if (ef.priority === "immediate") activeFlags.unshift("⚡ 立即優先");
if (ef.onlyPhase) activeFlags.push(`限${ef.onlyPhase}階`);
if (ef.oncePerGame) activeFlags.push("整場1次");
else if (ef.oncePerPhase) activeFlags.push("每階1次");
else if (ef.maxUsesPerTurn && Number(ef.maxUsesPerTurn) > 1) activeFlags.push(`每回合${ef.maxUsesPerTurn}次`);
else if (ef.oncePerTurn === "card") activeFlags.push("1回合1次");
else if (ef.oncePerTurn === "name") activeFlags.push("同名1次");
if (activeFlags.length) {
row.appendChild(makeFlowButton(idx, `ef-${idx}-flags`, "is-flag", activeFlags.slice(0, 2).join("・") + (activeFlags.length > 2 ? ` +${activeFlags.length - 2}` : ""), null, { openAdvKey: `flags:ef-${idx}` }));
}
if (ef.condition) {
row.appendChild(makeSvgArrow());
row.appendChild(makeFlowButton(idx, `ef-${idx}-cond`, "is-cond", `❓ ${summarizeCondShort(ef.condition)}`));
}
if (kind === "CONTINUOUS") {
row.appendChild(makeSvgArrow());
row.appendChild(makeFlowButton(idx, `ef-${idx}-mod`, "is-op", `✨ ${summarizeModifierShort(ef.modifier)}`));
if (ef.targetQuery) {
row.appendChild(makeSvgArrow());
row.appendChild(makeFlowButton(idx, `ef-${idx}-tq`, "is-trigger", `🎯 ${summarizeQueryShort(ef.targetQuery)}`));
}
} else if (kind === "ADVENT_RULE") {
const costTxt = ef.costMode === "free_no_cost" || ef.paySoulCore === false ? "免費煌臨" : (ef.costMode === "pay_normal_cores" ? `一般Core×${ef.normalCoreCost || 1}` : "魂Core→廢棄區");
row.appendChild(makeSvgArrow());
row.appendChild(makeFlowButton(idx, `ef-${idx}-advent`, "is-cost", `💰 ${costTxt}`));
row.appendChild(makeSvgArrow());
row.appendChild(makeFlowButton(idx, `ef-${idx}-tq`, "is-op", `🎯 ${summarizeQueryShort(ef.targetQuery)}`));
if (ef.altCondition) {
row.appendChild(makeSvgArrow());
row.appendChild(makeFlowButton(idx, `ef-${idx}-alt`, "is-cond", `🆓 ${summarizeCondShort(ef.altCondition)} ➔ 免費`));
}
} else if (kind === "MIRAGE_RULE") {
const fz = (Array.isArray(ef.allowFromZones) && ef.allowFromZones.length ? ef.allowFromZones : ["hand"]).map(z => ZONE_SHORT_MAP[z] || z).join("/");
row.appendChild(makeSvgArrow());
row.appendChild(makeFlowButton(idx, `ef-${idx}-mirage`, "is-op", `📦 來源：${fz}`));
if (ef.freeSetCondition) {
row.appendChild(makeSvgArrow());
row.appendChild(makeFlowButton(idx, `ef-${idx}-freeset`, "is-cond", `🆓 ${summarizeCondShort(ef.freeSetCondition)}`));
}
} else {
row.appendChild(makeSvgArrow());
buildScriptFlowNodes(idx, ef.script, `ef-${idx}-script`, null).forEach(n => row.appendChild(n));
}
strip.appendChild(el("div", { className: "bsee-flow-label" }, [
el("span", { text: "🔀 效果流程預覽（點擊任一節點直接展開並定位編輯）" }),
el("span", { text: collapsedEffects.has(idx) ? "表單已收合" : "即時同步" })
]));
strip.appendChild(row);
return strip;
}
const popoverStack = [];
function closeTopTokPopover() {
const topEl = popoverStack.pop();
if (topEl) topEl.remove();
activePopoverEl = popoverStack.length ? popoverStack[popoverStack.length - 1] : null;
}
function closeTokPopover() {
while (popoverStack.length) {
const p = popoverStack.pop();
if (p) p.remove();
}
if (activePopoverEl) {
activePopoverEl.remove();
activePopoverEl = null;
}
}
document.addEventListener("pointerdown", (ev) => {
if (!ev.target.closest?.(".bsee-dd-wrap, .bsee-dd-menu")) window.closeBseeDropdowns();
if (!popoverStack.length) return;
if (popoverStack.some(p => p.contains(ev.target))) return;
if (ev.target.closest?.(".bsee-tok, .bsee-mod-chip, .bsee-tok-chip, .bsee-hook-btn, .bspb-plus-btn, .bspb-chip, .bspb-prefix-pill-btn, .bspb-step-val, .bspb-act-btn")) return;
closeTokPopover();
}, true);
function positionTokPopover(pop, anchorEl, opts = {}) {
if (!pop || !pop.isConnected) return;
const PAD = 12, GAP = 6;
const vp = opts.viewportOverride || getSafeViewportBox();
const maxAllowedH = Math.max(160, vp.height - PAD * 2);
const maxAllowedW = Math.max(260, vp.width - PAD * 2);
pop.style.maxWidth = `${maxAllowedW}px`;
pop.style.maxHeight = `${maxAllowedH}px`;
let r = null;
if (anchorEl && anchorEl.isConnected && typeof anchorEl.getBoundingClientRect === "function") {
const br = anchorEl.getBoundingClientRect();
if (br.width > 0 || br.height > 0 || br.left > 0 || br.top > 0) r = br;
}
if (!r && opts.fallbackRect) r = opts.fallbackRect;
if (!r) {
r = {
left: vp.left + Math.round(vp.width * 0.25),
right: vp.left + Math.round(vp.width * 0.75),
top: vp.top + Math.round(vp.height * 0.2),
bottom: vp.top + Math.round(vp.height * 0.2) + 32
};
}
const pw = Math.min(pop.offsetWidth || (opts.wide ? 620 : 340), maxAllowedW);
const naturalH = Math.max(pop.scrollHeight + 4, pop.offsetHeight || 0, 120);
const ph = Math.min(naturalH, maxAllowedH);
const spaceBelow = Math.max(0, (vp.top + vp.height - PAD) - (r.bottom + GAP));
const spaceAbove = Math.max(0, (r.top - GAP) - (vp.top + PAD));
let top, availH;
if (spaceBelow >= ph) {
top = r.bottom + GAP;
availH = spaceBelow;
} else if (spaceAbove >= ph) {
top = r.top - GAP - ph;
availH = spaceAbove;
} else if (spaceBelow >= spaceAbove && spaceBelow >= 220) {
top = r.bottom + GAP;
availH = spaceBelow;
} else if (spaceAbove >= 220) {
availH = spaceAbove;
top = Math.max(vp.top + PAD, r.top - GAP - Math.min(ph, availH));
} else {
availH = maxAllowedH;
top = vp.top + Math.max(PAD, Math.round((vp.height - Math.min(ph, availH)) / 2));
}
top = Math.max(vp.top + PAD, Math.min(top, vp.top + vp.height - PAD - Math.min(ph, availH)));
const finalMaxH = Math.max(140, Math.floor((vp.top + vp.height - PAD) - top));
const offset = opts.isNested ? 18 : 0;
const left = Math.max(vp.left + PAD, Math.min(r.left + offset, vp.left + vp.width - pw - PAD));
pop.style.maxHeight = `${finalMaxH}px`;
pop.style.left = `${Math.round(left)}px`;
pop.style.top = `${Math.round(top)}px`;
}
window.__bseePositionPopover = positionTokPopover;
function repositionAllTokPopovers() {
popoverStack.forEach(p => {
if (p && p.isConnected && p._bseePosMeta) {
positionTokPopover(p, p._bseePosMeta.anchorEl, p._bseePosMeta.opts);
}
});
}
window.addEventListener("resize", repositionAllTokPopovers);
if (window.visualViewport) window.visualViewport.addEventListener("resize", repositionAllTokPopovers);
function openTokPopover(anchorEl, title, buildBodyFn, opts = {}) {
const capturedRect = (anchorEl && anchorEl.isConnected && typeof anchorEl.getBoundingClientRect === "function")
? (() => { const b = anchorEl.getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom, width: b.width, height: b.height }; })()
: null;
const isNested = opts.nested !== undefined ? Boolean(opts.nested) : Boolean(anchorEl?.closest?.(".bsee-tok-popover"));
if (!isNested) closeTokPopover();
const pop = el("div", { className: "bsee-tok-popover" + (opts.wide ? " is-wide" : "") });
pop.style.zIndex = String(32600 + popoverStack.length * 12);
const closeSelf = () => {
const idx = popoverStack.indexOf(pop);
if (idx !== -1) {
popoverStack.splice(idx, 1);
}
pop.remove();
activePopoverEl = popoverStack.length ? popoverStack[popoverStack.length - 1] : null;
};
["pointerdown", "mousedown", "touchstart", "keydown"].forEach(evName => {
pop.addEventListener(evName, e => {
if (evName === "keydown" && e.key === "Escape") { closeSelf(); return; }
e.stopPropagation();
});
});
pop.appendChild(el("div", { className: "bsee-tok-pop-head" }, [
el("span", { text: title }),
el("button", { type: "button", className: "bsee-btn", text: "✕", onclick: closeSelf })
]));
buildBodyFn(pop, closeSelf);
document.body.appendChild(pop);
popoverStack.push(pop);
activePopoverEl = pop;
const posOpts = { ...opts, isNested, fallbackRect: capturedRect };
pop._bseePosMeta = { anchorEl, opts: posOpts };
positionTokPopover(pop, anchorEl, posOpts);
requestAnimationFrame(() => positionTokPopover(pop, anchorEl, posOpts));
}
function makeTokBtn(cls, text, title, onOpen) {
return el("button", {
type: "button",
className: `bsee-tok ${cls}`,
text,
title: `${title}（點擊就地修改）`,
onclick: (ev) => { ev.stopPropagation(); onOpen(ev.currentTarget); }
});
}
function openSelectPopover(anchor, title, options, currentVal, onSelect) {
openTokPopover(anchor, title, (pop, close) => {
const list = el("div", { className: "bsee-tok-pop-list" });
options.forEach(([v, l]) => {
list.appendChild(el("button", {
type: "button",
className: "bsee-tok-pop-opt" + (String(v) === String(currentVal) ? " active" : ""),
text: l,
onclick: () => { close(); onSelect(v); }
}));
});
pop.appendChild(list);
});
}
function openMultiCheckPopover(anchor, title, items, currentArr, onApply) {
const selSet = new Set(Array.isArray(currentArr) ? currentArr : []);
openTokPopover(anchor, title, (pop, close) => {
const box = el("div", { className: "bsee-checks", style: { maxHeight: "230px", overflowY: "auto" } });
items.forEach(([k, l]) => {
const cb = el("input", { type: "checkbox" });
cb.checked = selSet.has(k);
cb.onchange = () => { if (cb.checked) selSet.add(k); else selSet.delete(k); };
box.appendChild(el("label", {}, [cb, l]));
});
pop.appendChild(box);
pop.appendChild(el("div", { style: { display: "flex", justifyContent: "space-between", gap: "6px" } }, [
el("button", { type: "button", className: "bsee-btn danger", text: "🗑️ 清空全部", onclick: () => { close(); onApply([]); } }),
el("div", { style: { display: "flex", gap: "6px" } }, [
el("button", { type: "button", className: "bsee-btn", text: "取消", onclick: close }),
el("button", { type: "button", className: "bsee-btn primary", text: "✓ 套用", onclick: () => { close(); onApply([...selSet]); } })
])
]));
});
}
const FORMULA_VAR_GROUPS = [
{
group: "🔵 雙方 Core 數量（場上／自身／創界神／預備／廢棄）", cls: "is-var-board", items: [
["ownFieldCores()", "自己場上 Core 數"],
["oppFieldCores()", "對手場上 Core 數"],
["selfCores()", "這張卡上 Core 數"],
["ownGodCores()", "自己創界神 Core 數"],
["oppGodCores()", "對手創界神 Core 數"],
["ownReserveCores()", "自己預備區 Core 數"],
["oppReserveCores()", "對手預備區 Core 數"],
["ownTrashCores()", "自己廢棄區 Core 數"],
["oppTrashCores()", "對手廢棄區 Core 數"]
]
},
{
group: "自身屬性", cls: "is-var-self", items: [
["selfLv()", "自身 Lv"],
["selfBP()", "自身 BP"],
["selfCost()", "自身 Cost（含合體）"],
["selfCostNoBrave()", "自身原本 Cost"],
["selfSymbols()", "自身標誌數"],
["selfBraveCount()", "合體 Brave 數"]
]
},
{
group: "雙方計數・生命・場上", cls: "is-var-board", items: [
["ownCount()", "自己計數值"],
["oppCount()", "對手計數值"],
["ownLife()", "自己生命值"],
["oppLife()", "對手生命值"],
["ownHandCount()", "自己手牌數"],
["enemyHandCount()", "對手手牌數"],
["ownOpenhandCount()", "自己手元張數"],
["enemyOpenhandCount()", "對手手元張數"],
["enemyHandAndOpenhandCount()", "對手手牌＋手元"],
["ownSetCardCount()", "自己蓋覆／幻境數"],
["ownOtherSpiritCount()", "其他己方 Spirit 數"],
["ownFieldCount()", "自己場上卡數"],
["enemyFieldCount()", "對手場上卡數"],
["ownGodCount()", "自己創界神數"],
["enemyGodCount()", "對手創界神數"],
["ownTrashCount()", "自己廢棄區張數"],
["enemyTrashCount()", "對手廢棄區張數"],
["enemyTrashSpiritUltCount()", "對手廢棄區 S/U 數"]
]
},
{
group: "上步與事件動態數值", cls: "is-var-ctx", items: [
["len($ctx.destroyed)", "上步破壞張數"],
["len($ctx.moved)", "上步移動張數"],
["len($ctx.milled)", "上步破棄張數"],
["len($ctx.played)", "上步登場張數"],
["len($ctx.ret)", "上步返回張數"],
["sumCost($ctx.destroyed)", "破壞卡 Cost 合計"],
["cardCost($ctx.milled[0])", "破棄卡 Cost"],
["cardCost($ctx.exhausted[0])", "疲勞卡 Cost"],
["cardCost($ctx.ret[0])", "返回卡 Cost"],
["cardLv1BP($ctx.discarded[0])", "捨棄卡 Lv1 BP"],
["cardSymbols($ctx.played[0])", "登場卡標誌數"],
["blockerSymbols()", "防禦者標誌數"],
["destroyedCount()", "事件破壞數"],
["returnedDeckCount()", "事件回卡組數"]
]
}
];
const FORMULA_VAR_ZH_MAP = Object.fromEntries(FORMULA_VAR_GROUPS.flatMap(g => g.items));
function validateFormulaExpr(raw) {
const s = String(raw || "").trim();
if (!s) return { ok: true, empty: true, msg: "留空（改用固定數值）" };
if (/[;{}]|=>|(?:window|document|eval|Function|fetch|import)/.test(s)) {
return { ok: false, msg: "包含不允許的語法關鍵字" };
}
try {
const allowedNames = [
"selfCores", "ownFieldCores", "oppFieldCores", "ownGodCores", "oppGodCores", "ownReserveCores", "oppReserveCores", "ownTrashCores", "oppTrashCores",
"selfLv", "selfBP", "selfCost", "selfCostNoBrave", "selfSymbols",
"ownOpenhandCount", "enemyOpenhandCount", "selfNameIncludes", "selfBraveCount",
"blockerSymbols", "ownLife", "oppLife", "ownCount", "oppCount",
"ownHandCount", "enemyHandCount", "enemyHandAndOpenhandCount", "ownSetCardCount",
"ownOtherSpiritCount", "ownFieldCount", "enemyFieldCount", "ownGodCount", "enemyGodCount",
"ownTrashCount", "enemyTrashCount", "enemyTrashSpiritUltCount",
"destroyedCount", "returnedDeckCount", "cardCost", "cardLv1BP", "cardSymbols",
"sumCost", "len", "zoneCardCount", "max", "min", "floor", "$ctx"
];
new Function(...allowedNames, `return (${s});`);
return { ok: true, msg: "公式語法合法" };
} catch (err) {
return { ok: false, msg: `公式語法錯誤：${err.message || err}` };
}
}
function describeFormulaZh(expr) {
const s = String(expr || "").trim();
if (!s) return "（未設定動態數量，沿用固定數值）";
if (/^\d+$/.test(s)) return `固定 ${s}`;
const EXACT_ZH = {
"max(0, 5 - ownLife())": "自己已減少生命值（補至 5 點）",
"max(0, 4 - ownHandCount())": "補至手牌 4 張",
"max(0, enemyGodCount() - 1)": "對手創界神留 1 張外全部",
"max(0, enemyHandCount() - 3)": "對手手牌留 3 張外全部",
"max(0, enemyHandCount() - ownHandCount())": "對手手牌超出自己手牌的張數",
"max(0, selfSymbols() - blockerSymbols())": "自身標誌減防禦者標誌數",
"len($ctx.destroyed)": "上步破壞張數",
"len($ctx.moved)": "上步移動張數",
"len($ctx.milled)": "上步破棄張數",
"len($ctx.played)": "上步登場張數",
"len($ctx.ret)": "上步返回張數",
"max(1, len($ctx.destroyed))": "上步破壞張數（至少 1）",
"max(1, destroyedCount())": "事件破壞張數（至少 1）",
"destroyedCount()": "事件破壞張數",
"lastDestroyedCount()": "本效果破壞張數",
"totalDestroyedCount()": "本效果合計破壞張數",
"sumCost($ctx.destroyed)": "上步破壞卡 Cost 合計",
"selfBP()": "這張卡的 BP",
"ownCount()": "自己計數值",
"oppLife()": "對手生命值",
"selfLv()": "這張卡的 Lv",
"selfBraveCount()": "這張卡合體 Brave 數",
"ownSetCardCount()": "自己已設置卡數",
"enemyHandAndOpenhandCount()": "對手手牌＋手元總數",
"returnedDeckCount()": "返回卡組張數",
"cardCost($ctx.milled[0])": "上步破棄卡的 Cost",
"cardCost($ctx.exhausted[0])": "上步疲勞卡的 Cost",
"cardCost($ctx.ret[0])": "上步返回卡的 Cost",
"cardLv1BP($ctx.discarded[0])": "上步捨棄卡的 Lv1 BP",
"cardSymbols($ctx.played[0])": "上步登場卡的標誌數"
};
if (EXACT_ZH[s]) return EXACT_ZH[s];
let out = s;
out = out.replace(/zoneCardCount\(\s*['"](self|opponent|any)['"]\s*,\s*['"]([a-z_]+)['"](?:\s*,\s*(\{[^}]*\}))?\s*\)/g, (_, ow, zn, flt) => {
const owL = ow === "opponent" ? "對手" : (ow === "any" ? "雙方" : "自己");
const znL = ZONE_SHORT_MAP[zn] || zn;
let det = "";
if (flt) {
const fm = flt.match(/families\s*:\s*\[([^\]]+)\]/);
const tm = flt.match(/types\s*:\s*\[([^\]]+)\]/);
if (fm) det += `「${fm[1].replace(/['"\s]/g, "").replace(/,/g, "/")}」`;
if (tm) det += tm[1].replace(/['"\s]/g, "").replace(/spirit/gi, "Spirit").replace(/nexus/gi, "Nexus").replace(/ultimate/gi, "Ultimate").replace(/,/g, "/");
}
return `${owL}${znL}${det || "符合條件"}張數`;
});
out = out.replace(/len\(\$ctx\.returnedEnemyHand\)/g, "彈回對手手牌張數");
out = out.replace(/len\(\$ctx\.([a-zA-Z0-9_]+)\)/g, "上步動作張數");
Object.keys(FORMULA_VAR_ZH_MAP).sort((a, b) => b.length - a.length).forEach(k => {
out = out.split(k).join(FORMULA_VAR_ZH_MAP[k]);
});
out = out.replace(/selfNameIncludes\(\s*['"]([^'"]+)['"]\s*\)/g, "自身卡名含「$1」");
for (let pass = 0; pass < 3; pass++) {
out = out
.replace(/floor\(\s*([^()]+?)\s*\/\s*(\d+)\s*\)/g, "$1每 $2 計 1")
.replace(/floor\(([^()]+)\)/g, "無條件捨去($1)")
.replace(/max\(\s*0\s*,\s*5\s*-\s*自己生命值\s*\)/g, "自己已減少生命值")
.replace(/max\(\s*0\s*,\s*(\d+)\s*-\s*([^()]+)\)/g, "補至 $1（$1 - $2）")
.replace(/max\(\s*0\s*,\s*([^()]+?)\s*-\s*(\d+)\s*\)/g, "$1留 $2 外全部")
.replace(/max\(\s*0\s*,\s*([^()]+)\)/g, "$1")
.replace(/max\(\s*(\d+)\s*,\s*([^()]+)\)/g, "$2（至少 $1）")
.replace(/min\(\s*(\d+)\s*,\s*([^()]+)\)/g, "$2（最多 $1）")
.replace(/min\(\s*([^(),]+)\s*,\s*(\d+)\s*\)/g, "$1（最多 $2）")
.replace(/min\(\s*([^(),]+)\s*,\s*([^()]+)\s*\)/g, "$1與$2取較小值");
}
out = out.replace(/\s*\*\s*1\b/g, "").replace(/\s*\*\s*/g, " × ").replace(/\s*\/\s*/g, " ÷ ").replace(/\s*\?\s*/g, " 時為 ").replace(/\s*:\s*/g, "，否則為 ");
return out;
}
function buildFormulaFromParts({ varExpr, op = "", operand = 1, floorVal = "", capVal = "" }) {
let base = String(varExpr || "").trim();
if (!base) return "";
const n = Number(operand);
if (op === "mul" && Number.isFinite(n)) base = `${base} * ${n}`;
else if (op === "div" && Number.isFinite(n) && n > 0) base = `floor(${base} / ${n})`;
else if (op === "add" && Number.isFinite(n)) base = `${base} + ${n}`;
else if (op === "sub" && Number.isFinite(n)) base = `${base} - ${n}`;
else if (op === "sub_from" && Number.isFinite(n)) base = `${n} - ${base}`;
if (floorVal !== "" && floorVal != null && Number.isFinite(Number(floorVal))) base = `max(${Number(floorVal)}, ${base})`;
if (capVal !== "" && capVal != null && Number.isFinite(Number(capVal))) base = `min(${Number(capVal)}, ${base})`;
return base;
}
window.BSFormulaHelper = {
FORMULA_VAR_GROUPS,
describeFormulaZh,
validateFormulaExpr,
buildFormulaFromParts
};
function openFormulaBuilderPopover(anchor, currentExpr, fieldLabel, onApply) {
let exprText = String(currentExpr || "").trim();
openTokPopover(anchor, `📊 動態數量選擇器 — ${fieldLabel || "依場上或上步結果計算"}`, (pop, close) => {
const previewEl = el("div", {
className: "bsee-formula-preview",
style: { padding: "10px 12px", fontSize: "13.5px", fontWeight: "900", borderLeft: "3px solid #f59e0b", background: "rgba(38,28,12,0.72)", color: "#fef3c7" }
});
const rawInp = el("input", { className: "bsee-input", value: exprText, placeholder: "系統會自動填入，無須手打…" });
const refreshPreview = () => {
const v = validateFormulaExpr(rawInp.value);
previewEl.classList.toggle("is-invalid", !v.ok);
if (!v.ok) {
previewEl.textContent = `⚠️ ${v.msg}`;
} else {
previewEl.textContent = `📖 中文語意：${describeFormulaZh(rawInp.value)}`;
}
};
rawInp.oninput = refreshPreview;
refreshPreview();
pop.appendChild(previewEl);
const presetBox = el("div", { className: "bspb-cat-picker" }, [
el("div", { style: { fontSize: "11px", fontWeight: "900", color: "#fde68a" }, text: "⚡ 常見 BS 卡面寫法（一撳即揀，唔洗識公式）" }),
el("div", { className: "bsee-formula-chips" }, [
["💥 與上步破壞張數相同", "len($ctx.destroyed)"],
["↩️ 與上步返回／移動張數相同", "len($ctx.moved)"],
["🏛️ 對手創界神留 1 張外全部", "max(0, enemyGodCount() - 1)"],
["❤️ 補至自己生命值變為 5（已減生命）", "max(0, 5 - ownLife())"],
["🃏 補至自己手牌變為 4 張", "max(0, 4 - ownHandCount())"],
["💎 與自己計數值相同", "ownCount()"],
["💎 自己計數每 2 計 1", "floor(ownCount() / 2)"],
["⚔️ 與這張卡 BP 相同", "selfBP()"],
["🖐️ 對手手牌＋手元總張數", "enemyHandAndOpenhandCount()"],
["🔥 上步破壞卡 Cost 合計", "sumCost($ctx.destroyed)"]
].map(([lbl, code]) => el("button", {
type: "button",
className: "bsee-formula-chip is-op",
text: lbl,
onclick: () => { rawInp.value = code; refreshPreview(); }
})))
]);
pop.appendChild(presetBox);
pop.appendChild(el("div", { style: { fontSize: "11px", fontWeight: "900", color: "#7dd3fc", marginTop: "2px" }, text: "① 自訂組合：先揀「依據邊個數值」" }));
let activeVarTab = 0;
const tabBar = el("div", { className: "bsee-pop-tabs" });
const chipPane = el("div", { className: "bsee-formula-chips" });
const renderVarChips = () => {
tabBar.replaceChildren();
FORMULA_VAR_GROUPS.forEach((grp, gi) => {
tabBar.appendChild(el("button", {
type: "button",
className: "bsee-pop-tab" + (activeVarTab === gi ? " is-active" : ""),
text: grp.group,
onclick: () => { activeVarTab = gi; renderVarChips(); }
}));
});
chipPane.replaceChildren();
const grp = FORMULA_VAR_GROUPS[activeVarTab] || FORMULA_VAR_GROUPS[0];
grp.items.forEach(([code, lbl]) => {
chipPane.appendChild(el("button", {
type: "button",
className: `bsee-formula-chip ${grp.cls}`,
text: lbl,
onclick: () => {
rawInp.value = code;
refreshPreview();
}
}));
});
};
renderVarChips();
pop.append(tabBar, chipPane);
pop.appendChild(el("div", { style: { fontSize: "11px", fontWeight: "900", color: "#a7f3d0", marginTop: "2px" }, text: "② 再揀「點樣換算／上限」（可略過）" }));
const customG = el("div", { className: "bsee-grid", style: { gridTemplateColumns: "1.2fr 0.7fr 1.1fr auto", alignItems: "end" } });
const opSel = el("select", { className: "bsee-select" }, [
el("option", { value: "", text: "直接相同（不換算）" }),
el("option", { value: "sub", text: "留 N 張外全部（減 N）" }),
el("option", { value: "div", text: "每 N 個計 1 個" }),
el("option", { value: "mul", text: "乘以 N 倍" }),
el("option", { value: "add", text: "多加 N 個" }),
el("option", { value: "sub_from", text: "補滿至 N（N 減去此數）" })
]);
const nInp = el("input", { className: "bsee-input", type: "number", value: "1", placeholder: "N" });
const capInp = el("input", { className: "bsee-input", type: "number", min: "0", max: "99", placeholder: "最多不超過" });
const flrInp = el("input", { className: "bsee-input", type: "number", min: "0", max: "99", placeholder: "最少" });
const applyCalcBtn = el("button", {
type: "button", className: "bsee-btn sky", text: "套用換算",
onclick: () => {
const base = rawInp.value.trim() || "ownCount()";
const useFloor = (opSel.value === "sub" || opSel.value === "sub_from") && flrInp.value === "" ? "0" : flrInp.value;
rawInp.value = buildFormulaFromParts({ varExpr: base, op: opSel.value, operand: nInp.value, floorVal: useFloor, capVal: capInp.value });
refreshPreview();
}
});
customG.append(makeField("換算方式", opSel), makeField("數字 N", nInp), makeField("最多 / 最少（選填）", el("div", { style: { display: "flex", gap: "4px" } }, [capInp, flrInp])), applyCalcBtn);
pop.appendChild(customG);
const advFold = el("details", { className: "bsee-fx-advanced-fold", style: { marginTop: "2px", borderTop: "1px dashed rgba(212,177,106,0.22)", paddingTop: "5px" } }, [
el("summary", { style: { fontSize: "11px", color: "#9ca3af", cursor: "pointer", userSelect: "none" }, text: "⚙️ 進階檢視：查看／微調底層公式代碼（一般玩家無須展開）" }),
el("div", { style: { marginTop: "5px" } }, [rawInp])
]);
pop.appendChild(advFold);
pop.appendChild(el("div", { style: { display: "flex", justifyContent: "space-between", gap: "6px", paddingTop: "6px", borderTop: "1px solid rgba(212,177,106,0.22)" } }, [
el("button", { type: "button", className: "bsee-btn danger", text: "🗑️ 改回固定數字", onclick: () => { close(); onApply(""); } }),
el("div", { style: { display: "flex", gap: "6px" } }, [
el("button", { type: "button", className: "bsee-btn", text: "取消", onclick: close }),
el("button", { type: "button", className: "bsee-btn primary", text: "✓ 套用公式", onclick: () => {
const val = rawInp.value.trim();
const chk = validateFormulaExpr(val);
if (!chk.ok) { refreshPreview(); return; }
close(); onApply(val);
} })
])
]));
}, { wide: true });
}
function makeFormulaInputRow(initialVal, placeholder, onValChange, fieldLabel) {
const inp = el("input", { className: "bsee-input", value: initialVal || "", placeholder: placeholder || "點右邊「📊 選動態數量」免打公式" });
const zhHint = el("div", { style: { fontSize: "11px", color: "#fde68a", marginTop: "2px" }, text: initialVal ? `📖 ${describeFormulaZh(initialVal)}` : "" });
const syncZh = () => { zhHint.textContent = inp.value.trim() ? `📖 ${describeFormulaZh(inp.value.trim())}` : ""; };
inp.oninput = () => { syncZh(); onValChange(inp.value.trim()); };
const btn = el("button", {
type: "button", className: "bsee-btn sky", style: { padding: "4px 8px", fontSize: "11px", flexShrink: "0" },
text: "📊 選動態數量", title: "開啟白話動態數量選擇器（免看英文代碼）",
onclick: (ev) => {
ev.stopPropagation();
openFormulaBuilderPopover(ev.currentTarget, inp.value, fieldLabel, (nextExpr) => {
inp.value = nextExpr;
syncZh();
onValChange(nextExpr);
});
}
});
return { wrap: el("div", { style: { display: "flex", flexDirection: "column" } }, [el("div", { className: "bsee-input-with-fx" }, [inp, btn]), zhHint]), input: inp, button: btn };
}
const BSCatalogPickerIndex = (() => {
let cachedRef = null;
let cachedLen = -1;
let families = [];
let cardNames = [];
let quotedTerms = [];
function rebuild() {
const list = Array.isArray(catalogEntries) ? catalogEntries : [];
if (cachedRef === list && cachedLen === list.length && families.length) return;
cachedRef = list;
cachedLen = list.length;
const famCnt = new Map();
const qCnt = new Map();
const nmSet = new Set();
for (const c of list) {
if (!c) continue;
if (c.name) nmSet.add(String(c.name).trim());
for (const fam of String(c.family || "").split(/[・･/／、,，\s]+/)) {
const f = fam.trim();
if (f) famCnt.set(f, (famCnt.get(f) || 0) + 1);
}
const eff = String(c.effect || "");
for (const m of eff.matchAll(/「([^」]{1,22})」/g)) {
const t = m[1].trim();
if (t) qCnt.set(t, (qCnt.get(t) || 0) + 1);
}
}
families = [...famCnt.entries()].sort((a, b) => b[1] - a[1]).map(x => x[0]);
quotedTerms = [...qCnt.entries()].sort((a, b) => b[1] - a[1]).map(x => x[0]);
cardNames = [...nmSet].sort((a, b) => a.localeCompare(b));
}
function getCurrentCardQuotedTerms() {
const cat = curCardNumber ? (window.catalogByNumber?.get(curCardNumber) || (catalogEntries || []).find(c => c.number === curCardNumber)) : null;
const out = [];
if (cat) {
const eff = String(cat.effect || "");
for (const m of eff.matchAll(/「([^」]{1,24})」/g)) {
const t = m[1].trim();
if (t && !out.includes(t)) out.push(t);
}
for (const f of String(cat.family || "").split(/[・･/／、,，\s]+/)) {
const t = f.trim();
if (t && !out.includes(t)) out.push(t);
}
}
return out;
}
return {
getFamilies() { rebuild(); return families; },
getCardNames() { rebuild(); return cardNames; },
getQuotedTerms() { rebuild(); return quotedTerms; },
getCurrentCardQuotedTerms
};
})();
window.BSCatalogPickerIndex = BSCatalogPickerIndex;
function buildCatalogQuickPickSection(opts = {}) {
const box = el("div", { className: "bspb-cat-picker", "data-bsee-cat-picker": opts.mode || "both" });
const cardTerms = BSCatalogPickerIndex.getCurrentCardQuotedTerms();
const allFams = BSCatalogPickerIndex.getFamilies();
const allNames = BSCatalogPickerIndex.getCardNames();
const allQuoted = BSCatalogPickerIndex.getQuotedTerms();
const famSet = new Set(allFams);
const searchInp = el("input", {
className: "bsee-input",
type: "search",
placeholder: opts.mode === "family" ? "🔍 搜尋全卡池系統（點膠囊即選）…" : (opts.mode === "name" ? "🔍 搜尋全卡池卡名／關鍵字（點膠囊即選）…" : "🔍 搜尋全卡池 106 系統／468 卡名（點膠囊即填入，免打日文）…")
});
const pillsWrap = el("div", { className: "bspb-cat-pill-row" });
const renderPills = () => {
pillsWrap.replaceChildren();
const kw = (searchInp.value || "").trim().toLowerCase();
const selF = new Set(opts.getFamilies ? opts.getFamilies() : []);
const selN = new Set(opts.getNames ? opts.getNames() : []);
const curHits = cardTerms.filter(t => !kw || t.toLowerCase().includes(kw));
curHits.slice(0, 12).forEach(t => {
const isFam = famSet.has(t);
const picked = isFam ? selF.has(t) : selN.has(t);
pillsWrap.appendChild(el("button", {
type: "button",
className: "bspb-cat-pill is-gold" + (picked ? " is-picked" : ""),
title: isFam ? `本卡原文／系統「${t}」（點擊加入／移除系統）` : `本卡原文關鍵字「${t}」（點擊加入／移除卡名）`,
text: `${picked ? "✓ " : "📌 "}${t}`,
onclick: (ev) => {
ev.stopPropagation();
if (isFam && opts.mode !== "name" && opts.onToggleFamily) opts.onToggleFamily(t);
else if (opts.onToggleName) opts.onToggleName(t);
else if (opts.onToggleFamily) opts.onToggleFamily(t);
renderPills();
}
}));
});
if (opts.mode !== "name" && opts.onToggleFamily) {
const fList = allFams.filter(f => !curHits.includes(f) && (!kw || f.toLowerCase().includes(kw))).slice(0, kw ? 28 : 18);
fList.forEach(f => {
const picked = selF.has(f);
pillsWrap.appendChild(el("button", {
type: "button",
className: "bspb-cat-pill" + (picked ? " is-picked" : ""),
title: `系統「${f}」`,
text: `${picked ? "✓ " : "🏷️ "}${f}`,
onclick: (ev) => { ev.stopPropagation(); opts.onToggleFamily(f); renderPills(); }
}));
});
}
if (opts.mode !== "family" && opts.onToggleName) {
const pool = kw ? [...new Set([...allQuoted, ...allNames])] : allQuoted;
const nList = pool.filter(nm => !curHits.includes(nm) && !famSet.has(nm) && (!kw || nm.toLowerCase().includes(kw))).slice(0, kw ? 24 : 14);
nList.forEach(nm => {
const picked = selN.has(nm);
pillsWrap.appendChild(el("button", {
type: "button",
className: "bspb-cat-pill" + (picked ? " is-picked" : ""),
title: `卡名包含「${nm}」`,
text: `${picked ? "✓ " : "🃏 "}${nm}`,
onclick: (ev) => { ev.stopPropagation(); opts.onToggleName(nm); renderPills(); }
}));
});
}
if (!pillsWrap.children.length) {
pillsWrap.appendChild(el("span", { style: { fontSize: "11px", color: "#9ca3af" }, text: "沒有相符項目，可直接於下方輸入自訂字詞。" }));
}
};
searchInp.oninput = renderPills;
box.append(
el("div", { style: { fontSize: "10.5px", fontWeight: "900", color: "#fde68a" }, text: "✨ 卡池即點即揀（📌 本卡原文優先 · 🏷️ 系統 · 🃏 卡名）" }),
searchInp,
pillsWrap
);
renderPills();
return box;
}
function openQuickQueryFilterPopover(anchor, q, onApply) {
q = q || {};
const draft = deepClone(q);
let activeTab = "basic";
const TABS = [
["basic", "1. 基礎維度"],
["numeric", "2. 數值與公式"],
["state", "3. 狀態與極值"],
["exclude", "4. 排除條件"],
["anyof", "5. 複合 OR"]
];
const setOrDel = (obj, k, val) => {
if (val === undefined || val === "" || val === null || val === false || (Array.isArray(val) && !val.length)) delete obj[k];
else {
obj[k] = val;
if (obj === draft && k !== "selfOnly" && k !== "card") {
delete draft.selfOnly;
if (draft.card === "$self") delete draft.card;
}
}
};
const parseNumArr = (txt) => String(txt || "").split(/[,，\s]+/).map(s => s.trim()).filter(Boolean).map(Number).filter(n => Number.isFinite(n));
openTokPopover(anchor, "🎯 多維目標篩選器（Target Builder）", (pop, close) => {
const tabBar = el("div", { className: "bsee-pop-tabs" });
const pane = el("div", { className: "bsee-pop-tab-pane" });
const addIn = (grid, lbl, key, mode, ph) => {
const cur = mode === "arr" ? arrToCsv(draft[key]) : (mode === "numArr" ? (Array.isArray(draft[key]) ? draft[key].join(", ") : "") : (draft[key] ?? ""));
const inp = el("input", { className: "bsee-input", ...(mode === "num" ? { type: "number" } : {}), value: cur, placeholder: ph || "" });
inp.oninput = () => {
const val = mode === "arr" ? csvToArr(inp.value)
: (mode === "numArr" ? parseNumArr(inp.value)
: (mode === "num" ? (inp.value === "" ? undefined : Number(inp.value)) : inp.value.trim()));
setOrDel(draft, key, val);
};
grid.appendChild(makeField(lbl, inp));
};
const renderActivePane = () => {
tabBar.replaceChildren();
TABS.forEach(([tk, tl]) => {
const cntSuffix = tk === "anyof" && Array.isArray(draft.anyOf) && draft.anyOf.length ? ` (${draft.anyOf.length})` : "";
tabBar.appendChild(el("button", {
type: "button",
className: "bsee-pop-tab" + (activeTab === tk ? " is-active" : ""),
"data-bsee-qtab": tk,
text: tl + cntSuffix,
onclick: () => { activeTab = tk; renderActivePane(); repositionAllTokPopovers(); }
}));
});
pane.replaceChildren();
const isSelfMode = Boolean(draft.selfOnly || draft.card === "$self");
const modeRow = el("div", { style: { display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap", marginBottom: "6px" } }, [
el("button", {
type: "button",
className: "bspb-cat-pill" + (isSelfMode ? " is-picked" : ""),
"data-bsee-q-mode-self": "1",
text: `${isSelfMode ? "✓ " : ""}🃏 這張卡自身`,
title: "限定只對這張卡自己生效",
onclick: (ev) => {
ev.stopPropagation();
Object.keys(draft).forEach(k => delete draft[k]);
draft.selfOnly = true;
renderActivePane();
}
}),
el("button", {
type: "button",
className: "bspb-cat-pill" + (!isSelfMode ? " is-picked" : ""),
"data-bsee-q-mode-filter": "1",
text: `${!isSelfMode ? "✓ " : ""}🎯 篩選指定卡牌（系統／卡名／種類…）`,
title: "解除「自身」鎖定，改為篩選自己或對手的指定卡牌",
onclick: (ev) => {
ev.stopPropagation();
delete draft.selfOnly;
if (draft.card === "$self") delete draft.card;
if (!draft.owner) draft.owner = "self";
renderActivePane();
}
})
]);
pane.appendChild(modeRow);
const livePreview = el("div", {
"data-bsee-q-live-preview": "1",
style: { padding: "6px 10px", marginBottom: "6px", borderLeft: "3px solid #38bdf8", borderRadius: "3px", background: "rgba(12,42,64,0.45)", fontSize: "12px", fontWeight: "900", color: "#e0f2fe" },
text: `🎯 目前目標：${summarizeQueryShort(draft)}`
});
pane.appendChild(livePreview);
if (activeTab === "basic") {
const quickTopRow = el("div", { style: { display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap", marginBottom: "6px" } }, [
el("button", {
type: "button",
className: "bspb-cat-pill" + (draft.excludeSelf ? " is-picked" : ""),
"data-bsee-q-exclude-self-quick": "1",
text: `${draft.excludeSelf ? "✓ " : ""}🚫 排除這張卡自身（這張卡以外）`,
title: "勾選後即代表「這張Spirit以外」（免再去第4分頁搵）",
onclick: (ev) => { ev.stopPropagation(); setOrDel(draft, "excludeSelf", !draft.excludeSelf); renderActivePane(); }
}),
el("span", { style: { fontSize: "11px", color: "#a8a29e" }, text: "💡 提示：多個卡名／系統直接複選即代表「或 (/)」，免開第 5 分頁" })
]);
pane.appendChild(quickTopRow);
const g1 = el("div", { className: "bsee-grid", style: { gridTemplateColumns: "1fr 1fr" } });
const owS = el("select", { className: "bsee-select" }, [
el("option", { value: "", text: "沿用預設擁有者" }),
el("option", { value: "opponent", text: "對手 (opponent)" }),
el("option", { value: "self", text: "自己 (self)" }),
el("option", { value: "any", text: "雙方 (any)" })
]);
owS.value = draft.owner || "";
owS.onchange = () => setOrDel(draft, "owner", owS.value);
g1.appendChild(makeField("擁有者 (owner)", owS));
const pureS = el("select", { className: "bsee-select" }, [
el("option", { value: "", text: "不限純色 (pureColor)" }),
...COLORS_LIST.map(c => el("option", { value: c, text: `純${c}色（僅單一顏色）` }))
]);
pureS.value = draft.pureColor || "";
pureS.onchange = () => setOrDel(draft, "pureColor", pureS.value);
g1.appendChild(makeField("限定純色 (pureColor)", pureS));
addIn(g1, "系統 OR (families)", "families", "arr", "例: 光導, 仮面");
addIn(g1, "系統 AND (familiesAll)", "familiesAll", "arr", "須同時具備（逗號分隔）");
addIn(g1, "卡名包含 (nameIncludes)", "nameIncludes", "arr", "例: 電王, 契約神");
addIn(g1, "包含關鍵字 (hasKeyword)", "hasKeyword", "str", "例: 契約, 転醒, 界放");
pane.appendChild(buildCatalogQuickPickSection({
mode: "both",
getFamilies: () => Array.isArray(draft.families) ? draft.families : [],
getNames: () => Array.isArray(draft.nameIncludes) ? draft.nameIncludes : [],
onToggleFamily: (f) => {
const cur = new Set(Array.isArray(draft.families) ? draft.families : []);
if (cur.has(f)) cur.delete(f); else cur.add(f);
setOrDel(draft, "families", [...cur]);
renderActivePane();
},
onToggleName: (nm) => {
const cur = new Set(Array.isArray(draft.nameIncludes) ? draft.nameIncludes : []);
if (cur.has(nm)) cur.delete(nm); else cur.add(nm);
setOrDel(draft, "nameIncludes", [...cur]);
renderActivePane();
}
}));
pane.appendChild(g1);
const colsSet = new Set(Array.isArray(draft.colors) ? draft.colors : []);
const cWrap = el("div", { className: "bsee-checks" }, [el("strong", { text: "顏色 (colors)：", style: { color: "#f9a8d4" } })]);
COLORS_LIST.forEach(col => {
const cb = el("input", { type: "checkbox" }); cb.checked = colsSet.has(col);
cb.onchange = () => { if (cb.checked) colsSet.add(col); else colsSet.delete(col); setOrDel(draft, "colors", [...colsSet]); };
cWrap.appendChild(el("label", {}, [cb, col]));
});
pane.appendChild(cWrap);
const tpSet = new Set(Array.isArray(draft.types) ? draft.types : []);
const tWrap = el("div", { className: "bsee-checks" }, [el("strong", { text: "卡種 (types)：", style: { color: "#93c5fd" } })]);
TYPES_LIST.forEach(([tk, tl]) => {
const cb = el("input", { type: "checkbox" }); cb.checked = tpSet.has(tk);
cb.onchange = () => { if (cb.checked) tpSet.add(tk); else tpSet.delete(tk); setOrDel(draft, "types", [...tpSet]); };
tWrap.appendChild(el("label", {}, [cb, tl]));
});
pane.appendChild(tWrap);
const znSet = new Set(Array.isArray(draft.zones) ? draft.zones : []);
const zWrap = el("div", { className: "bsee-checks" }, [el("strong", { text: "區域 (zones)：", style: { color: "#6ee7b7" } })]);
ZONES_LIST.forEach(([zk, zl]) => {
const cb = el("input", { type: "checkbox" }); cb.checked = znSet.has(zk);
cb.onchange = () => { if (cb.checked) znSet.add(zk); else znSet.delete(zk); setOrDel(draft, "zones", [...znSet]); };
zWrap.appendChild(el("label", {}, [cb, zl]));
});
pane.appendChild(zWrap);
const g2 = el("div", { className: "bsee-grid", style: { gridTemplateColumns: "1fr 1fr" } });
const posS = el("select", { className: "bsee-select" }, [
el("option", { value: "", text: "不限卡組端" }),
el("option", { value: "top", text: "卡組頂 (top)" }),
el("option", { value: "bottom", text: "卡組底 (bottom)" })
]);
posS.value = draft.position || "";
posS.onchange = () => setOrDel(draft, "position", posS.value);
g2.appendChild(makeField("卡組位置 (position)", posS));
addIn(g2, "同系統來源 (sameFamilyAs)", "sameFamilyAs", "str", "例: $ctx.milled[0]");
pane.appendChild(g2);
} else if (activeTab === "numeric") {
const g = el("div", { className: "bsee-grid", style: { gridTemplateColumns: "1fr 1fr" } });
addIn(g, "Cost 下限 (minCost)", "minCost", "num", "例: 4");
addIn(g, "Cost 上限 (maxCost)", "maxCost", "num", "例: 6");
addIn(g, "原本 Cost 下限 (minBaseCost)", "minBaseCost", "num", "例: 5（本來Cost 5以上）");
addIn(g, "原本 Cost 上限 (maxBaseCost)", "maxBaseCost", "num", "例: 6（本來Cost 6以下）");
const mcFx = makeFormulaInputRow(draft.maxCostExpr || "", "例: ownCount() / cardCost($ctx.ret[0])", (v) => setOrDel(draft, "maxCostExpr", v), "Cost 上限公式 (maxCostExpr)");
g.appendChild(makeField("Cost 上限動態公式 (maxCostExpr)", mcFx.wrap));
addIn(g, "指定精確 Cost (exactCosts)", "exactCosts", "numArr", "例: 3, 5, 7（留空不限）");
addIn(g, "BP 下限 (minBP)", "minBP", "num", "例: 5000");
addIn(g, "BP 上限 (maxBP)", "maxBP", "num", "例: 10000");
const mbFx = makeFormulaInputRow(draft.maxBPExpr || "", "例: selfBP() / cardLv1BP($ctx.discarded[0])", (v) => setOrDel(draft, "maxBPExpr", v), "BP 上限公式 (maxBPExpr)");
g.appendChild(makeField("BP 上限動態公式 (maxBPExpr)", mbFx.wrap));
addIn(g, "Core 上限 / 下限 / 精確 (maxCores)", "maxCores", "num", "例: 1");
addIn(g, "Core 下限 (minCores)", "minCores", "num", "例: 2");
addIn(g, "精確 Core 數 (exactCores)", "exactCores", "num", "例: 1");
addIn(g, "標誌數下限 (minSymbols)", "minSymbols", "num", "例: 2");
addIn(g, "標誌數上限 (maxSymbols)", "maxSymbols", "num", "例: 1");
const msFx = makeFormulaInputRow(draft.maxSymbolsExpr || "", "例: cardSymbols($ctx.played[0])", (v) => setOrDel(draft, "maxSymbolsExpr", v), "標誌數上限公式 (maxSymbolsExpr)");
g.appendChild(makeField("標誌數上限公式 (maxSymbolsExpr)", msFx.wrap));
addIn(g, "精確標誌數 (exactSymbols)", "exactSymbols", "num", "例: 2");
addIn(g, "精確等級 (exactLv)", "exactLv", "num", "例: 1");
addIn(g, "等級區間下限 (minLv)", "minLv", "num", "例: 2");
addIn(g, "最少須滿足張數 (minCount)", "minCount", "num", "例: 1（全部手牌至少1張）");
pane.appendChild(g);
const slG = el("div", { className: "bsee-grid", style: { gridTemplateColumns: "150px 1fr", paddingTop: "6px", borderTop: "1px solid rgba(212,177,106,0.2)" } });
const slFld = el("select", { className: "bsee-select" }, [
el("option", { value: "", text: "無合計上限" }),
el("option", { value: "cost", text: "合計 Cost 上限" }),
el("option", { value: "bp", text: "合計 BP 上限" }),
el("option", { value: "lv", text: "合計 Lv 上限" })
]);
slFld.value = draft.sumLimit?.field || (draft.sumLimitExpr ? "cost" : "");
const slCurVal = draft.sumLimit?.maxExpr || draft.sumLimitExpr || (draft.sumLimit?.max != null ? String(draft.sumLimit.max) : "");
const syncSl = (rawText) => {
const f = slFld.value;
const raw = String(rawText ?? slFx.input.value).trim();
if (!f || !raw) { delete draft.sumLimit; delete draft.sumLimitExpr; }
else {
const sl = { field: f };
if (/^\d+$/.test(raw)) sl.max = Number(raw);
else sl.maxExpr = raw;
if (draft.ignoreBraveCost) sl.ignoreBraveCost = true;
draft.sumLimit = sl;
delete draft.sumLimitExpr;
}
};
const slFx = makeFormulaInputRow(slCurVal, "數字 (10) 或動態公式 selfCost()", (v) => syncSl(v), "合計上限值／公式 (sumLimit.maxExpr)");
slFld.onchange = () => syncSl();
slG.append(makeField("合計上限種類 (sumLimit)", slFld), makeField("合計上限值／公式", slFx.wrap));
pane.appendChild(slG);
const cbObj = draft.countBy || null;
const cbRow = el("div", { style: { display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap", padding: "6px 8px", border: "1px solid rgba(56,189,248,0.35)", borderRadius: "3px", background: "rgba(10,30,46,0.45)" } });
const cbChk = el("input", { type: "checkbox" }); cbChk.checked = Boolean(cbObj);
const cbFam = el("input", { className: "bsee-input", style: { width: "110px" }, value: arrToCsv(cbObj?.families), placeholder: "系統（例: 光導）" });
const cbPer = el("input", { className: "bsee-input", type: "number", min: "1", max: "10", style: { width: "56px" }, value: cbObj?.perCards ?? 1 });
const cbCap = el("input", { className: "bsee-input", type: "number", min: "1", max: "99", style: { width: "56px" }, value: cbObj?.maxCap ?? 3 });
const syncCb = () => {
if (!cbChk.checked) { delete draft.countBy; return; }
draft.countBy = {
owner: cbObj?.owner || "self",
zones: cbObj?.zones || ["field"],
types: cbObj?.types || ["spirit"],
families: csvToArr(cbFam.value),
perCards: Math.max(1, Number(cbPer.value || 1)),
maxCap: Math.max(1, Number(cbCap.value || 3))
};
};
cbChk.onchange = syncCb; cbFam.oninput = syncCb; cbPer.oninput = syncCb; cbCap.oninput = syncCb;
cbRow.append(el("label", { style: { fontSize: "11.5px", color: "#bae6fd", fontWeight: "800", display: "inline-flex", alignItems: "center", gap: "4px" } }, [cbChk, "📊 依場上卡數動態決定張數 (countBy)：每"]), cbPer, el("span", { style: { fontSize: "11px" }, text: "張系統" }), cbFam, el("span", { style: { fontSize: "11px" }, text: "上限" }), cbCap);
pane.appendChild(cbRow);
const ibCb = el("input", { type: "checkbox" }); ibCb.checked = Boolean(draft.ignoreBraveCost);
ibCb.onchange = () => {
setOrDel(draft, "ignoreBraveCost", ibCb.checked);
if (draft.sumLimit) { if (ibCb.checked) draft.sumLimit.ignoreBraveCost = true; else delete draft.sumLimit.ignoreBraveCost; }
};
const ofSelfCb = el("input", { type: "checkbox" }); ofSelfCb.checked = draft.ofCard === "$self";
ofSelfCb.onchange = () => setOrDel(draft, "ofCard", ofSelfCb.checked ? "$self" : undefined);
pane.appendChild(el("div", { className: "bsee-checks" }, [
el("label", {}, [ibCb, "無視 Brave 加成 Cost（依原本 Cost 判定 ignoreBraveCost）"]),
el("label", {}, [ofSelfCb, "限定此卡所屬煌臨元 (ofCard: $self)"])
]));
} else if (activeTab === "state") {
const stChecks = [
["exhaustedOnly", "僅疲勞狀態 (exhaustedOnly)"],
["refreshedOnly", "僅回復狀態 (refreshedOnly)"],
["attackingOnly", "僅攻擊中 (attackingOnly)"],
["blockingOnly", "僅防禦中 (blockingOnly)"],
["requireBraved", "需合體中 (requireBraved)"],
["spiritStateOnly", "⚔️ 僅處於 Spirit 狀態（未合體 Brave）(spiritStateOnly)"],
["requireAdvent", "需煌臨中 (requireAdvent)"],
["requireContract", "需契約卡 (requireContract)"],
["requireTurn", "需【轉醒】卡 (requireTurn)"],
["turnableOnly", "僅可翻面轉醒 (turnableOnly)"],
["hasBurst", "需持有【爆裂／S爆裂】 (hasBurst)"],
["hasSoulBurst", "💥 僅限持有【S爆裂】 (hasSoulBurst)"],
["highestBP", "🏆 只選 BP 最高者 (highestBP)"],
["lowestBP", "📉 只選 BP 最低者 (lowestBP)"],
["includeSoulState", "👻 包含魂狀態契約卡 (includeSoulState)"],
["includeAdventSources", "✨ 包含煌臨元 (includeAdventSources)"],
["upTo", "最多／任意張數 (upTo)"],
["all", "全部符合對象 (all)"],
["exactRequired", "必須湊滿指定張數 (exactRequired)"],
["distinctName", "🚫 不可選同名卡 (distinctName)"]
];
const fWrap = el("div", { className: "bsee-checks" });
stChecks.forEach(([fk, fl]) => {
const cb = el("input", { type: "checkbox" }); cb.checked = Boolean(draft[fk]);
cb.onchange = () => setOrDel(draft, fk, cb.checked);
fWrap.appendChild(el("label", {}, [cb, fl]));
});
pane.appendChild(fWrap);
const g = el("div", { className: "bsee-grid", style: { gridTemplateColumns: "1fr 1fr" } });
const modeS = el("select", { className: "bsee-select" }, [
el("option", { value: "", text: "一般挑選（無極值排序）" }),
el("option", { value: "lowest_bp", text: "📉 BP 最低者 (lowest_bp)" }),
el("option", { value: "highest_cost", text: "📈 Cost 最高者 (highest_cost)" }),
el("option", { value: "lowest_cost", text: "📉 Cost 最低者 (lowest_cost)" })
]);
modeS.value = draft.mode || "";
modeS.onchange = () => setOrDel(draft, "mode", modeS.value);
g.appendChild(makeField("極值篩選模式 (mode)", modeS));
const cntFx = makeFormulaInputRow(draft.countExpr || "", "動態張數公式（選填）", (v) => setOrDel(draft, "countExpr", v), "挑選張數公式 (countExpr)");
g.appendChild(makeField("動態張數公式 (countExpr)", cntFx.wrap));
pane.appendChild(g);
} else if (activeTab === "exclude") {
const exSelfCb = el("input", { type: "checkbox" }); exSelfCb.checked = Boolean(draft.excludeSelf);
exSelfCb.onchange = () => setOrDel(draft, "excludeSelf", exSelfCb.checked);
const exSixCb = el("input", { type: "checkbox" }); exSixCb.checked = Boolean(draft.excludeSixColor);
exSixCb.onchange = () => setOrDel(draft, "excludeSixColor", exSixCb.checked);
pane.appendChild(el("div", { className: "bsee-checks" }, [
el("label", {}, [exSelfCb, "排除這張卡自身 (excludeSelf)"]),
el("label", {}, [exSixCb, "🌈 排除 6 色卡牌（6色以外，excludeSixColor）"])
]));
const g = el("div", { className: "bsee-grid", style: { gridTemplateColumns: "1fr 1fr" } });
addIn(g, "排除系統 (excludeFamilies)", "excludeFamilies", "arr", "例: 眷屬, 創界神");
addIn(g, "排除精確卡名 (excludeNameExact)", "excludeNameExact", "str", "例: 魔界預言者マル・ドロム");
addIn(g, "排除卡名包含 (excludeNameContains)", "excludeNameContains", "arr", "例: 創界神（逗號分隔）");
pane.appendChild(g);
} else if (activeTab === "anyof") {
const arr = Array.isArray(draft.anyOf) ? draft.anyOf : [];
pane.appendChild(el("div", { style: { fontSize: "11.5px", color: "#cbbba0" }, text: "滿足以下任意 1 組子條件即符合篩選（常用於「系統A 或 名含B 或 Cost≤3 的卡」）：" }));
if (!arr.length) {
pane.appendChild(el("div", { style: { fontSize: "11.5px", color: "#9ca3af", padding: "8px 0" }, text: "尚未設定複合 OR 子條件。" }));
}
arr.forEach((sub, si) => {
const subObj = sub && typeof sub === "object" ? sub : {};
const row = el("div", { className: "bsee-subrow", "data-bsee-anyof-idx": String(si) });
row.appendChild(el("div", { className: "bsee-subrow-head" }, [
el("span", { text: `🔀 OR 分支 #${si + 1}：${summarizeQueryShort(subObj)}` }),
el("button", { type: "button", className: "bsee-btn danger", style: { padding: "1px 6px", fontSize: "10.5px" }, text: "✕ 刪除", onclick: () => {
const rem = arr.filter((_, k) => k !== si);
setOrDel(draft, "anyOf", rem);
renderActivePane();
} })
]));
const sg = el("div", { className: "bsee-grid", style: { gridTemplateColumns: "1fr 1fr 1fr" } });
const bindSub = (lbl, sk, mode, ph) => {
const cur = mode === "arr" ? arrToCsv(subObj[sk]) : (subObj[sk] ?? "");
const inp = el("input", { className: "bsee-input", ...(mode === "num" ? { type: "number" } : {}), value: cur, placeholder: ph || "" });
inp.oninput = () => {
const v = mode === "arr" ? csvToArr(inp.value) : (mode === "num" ? (inp.value === "" ? undefined : Number(inp.value)) : inp.value.trim());
setOrDel(subObj, sk, v);
arr[si] = subObj;
draft.anyOf = arr;
};
sg.appendChild(makeField(lbl, inp));
};
bindSub("卡種 (types)", "types", "arr", "spirit, nexus, brave");
bindSub("系統 (families)", "families", "arr", "例: 光導");
bindSub("卡名含 (nameIncludes)", "nameIncludes", "arr", "例: 電王");
bindSub("顏色 (colors)", "colors", "arr", "紅, 紫, 白");
bindSub("Cost 上限", "maxCost", "num", "例: 5");
bindSub("BP 上限", "maxBP", "num", "例: 10000");
row.appendChild(sg);
pane.appendChild(row);
});
pane.appendChild(el("button", {
type: "button", className: "bsee-btn sky", style: { alignSelf: "flex-start" },
text: "＋ 新增複合 OR 篩選分支 (anyOf)",
onclick: () => {
draft.anyOf = [...arr, { types: ["spirit"] }];
renderActivePane();
}
}));
}
};
renderActivePane();
pop.append(tabBar, pane);
pop.appendChild(el("div", { style: { display: "flex", justifyContent: "space-between", gap: "6px", paddingTop: "6px", borderTop: "1px solid rgba(212,177,106,0.22)" } }, [
el("button", { type: "button", className: "bsee-btn danger", text: "🗑️ 清空篩選", onclick: () => {
const cleaned = { ...q };
["families", "familiesAll", "nameIncludes", "hasKeyword", "sameFamilyAs", "maxBP", "minBP", "maxBPExpr", "maxCost", "minCost", "maxCostExpr", "exactCost", "exactCosts", "maxCores", "minCores", "exactCores", "minLv", "maxLv", "exactLv", "minSymbols", "maxSymbols", "maxSymbolsExpr", "exactSymbols", "colors", "pureColor", "sumLimit", "sumLimitExpr", "ignoreBraveCost", "excludeSelf", "excludeFamilies", "excludeNameExact", "excludeNameContains", "exhaustedOnly", "refreshedOnly", "attackingOnly", "attacking", "blockingOnly", "requireBraved", "requireAdvent", "requireContract", "requireTurn", "turnableOnly", "hasBurst", "highestBP", "mode", "includeSoulState", "includeAdventSources", "exactRequired", "distinctName", "anyOf", "countExpr"].forEach(k => delete cleaned[k]);
close(); onApply(cleaned);
} }),
el("div", { style: { display: "flex", gap: "6px" } }, [
el("button", { type: "button", className: "bsee-btn", text: "取消", onclick: close }),
el("button", { type: "button", className: "bsee-btn primary", text: "✓ 套用篩選", onclick: () => { close(); onApply(draft); } })
])
]));
}, { wide: true });
}
function openQuickCondPopover(anchor, cond, onApply) {
const draft = deepClone(cond || {});
const _inferCondTab = (d) => {
if (!d || typeof d !== "object") return "count_life";
const hasAny = (ks) => ks.some(k => d[k] !== undefined && d[k] !== false && d[k] !== "");
if (hasAny(["trashedAnyMatch", "discardedAnyMatch", "movedAnyMatch", "milledAnyMatch", "prevSucceeded", "prevZeroBpTriggered", "prevVanishedMin", "prevVanishedCount", "prevMovedCoresMin", "prevPlayedMinCost", "destroyedMinBP", "summonedFromZone", "summonedByBurst", "summonedByEffect", "onlyIfTargetNotSelf", "vanishedTarget", "didAction"])) return "prev";
if (hasAny(["allOf", "not"]) || (!d.matchCard && Array.isArray(d.anyOf) && d.anyOf.length)) return "logic";
if (hasAny(["minCount", "maxCount", "maxOppCount", "ownCountLessThanOpp", "maxLife", "maxOwnLife", "minLife", "maxOppLife", "minTurnCount", "minOwnFieldCores", "maxOwnFieldCores", "minOppFieldCores", "maxOppFieldCores", "minSelfCores", "maxSelfCores", "minOwnGodCores", "minOwnReserveCores", "minOwnTrashCores"])) return "count_life";
if (hasAny(["hasCardName", "hasFamily", "hasGodFamily", "onlyGodNexusName", "hasOwnCard", "oppHasCard", "minOwnFieldCount", "minOwnSymbolColors", "minBraveCount", "minSelfCores", "selfNameIncludes", "hasAdventSourceName", "hasAdventSourceColor"])) return "board";
if (hasAny(["minHandCount", "maxHandCount", "minOpenhandCount", "maxEnemyTrashCount", "allTrashFamilies", "enemyOpenhandHas", "selfInOpenhand", "fromTrashUsed"])) return "zones";
if (hasAny(["ownAttackStep", "oppAttackStep", "anyAttackStep", "selfAttackingOnly", "selfIsAttacker", "soulCoreInTrash", "soulCoreInCount", "hasOwnMirage", "hasMirageColor"])) return "battle";
return "count_life";
};
let activeTab = _inferCondTab(draft);
const TABS = [
["count_life", "1.計數／生命／Core"],
["board", "2.場面／卡名"],
["zones", "3.手牌／廢棄"],
["battle", "4.戰鬥／魂"],
["prev", "5.上步／事件"],
["logic", "6.複合邏輯"]
];
const setOrDel = (obj, k, val) => {
if (val === undefined || val === "" || val === null || val === false || (Array.isArray(val) && !val.length)) delete obj[k];
else obj[k] = val;
};
openTokPopover(anchor, "❓ 前提與分支條件拼砌器（Condition Builder）", (pop, close) => {
const tabBar = el("div", { className: "bsee-pop-tabs" });
const pane = el("div", { className: "bsee-pop-tab-pane" });
const addIn = (grid, lbl, key, mode, ph) => {
const cur = mode === "arr" ? arrToCsv(draft[key]) : (draft[key] ?? "");
const inp = el("input", { className: "bsee-input", ...(mode === "num" ? { type: "number" } : {}), value: cur, placeholder: ph || "" });
inp.oninput = () => {
const val = mode === "arr" ? csvToArr(inp.value) : (mode === "num" ? (inp.value === "" ? undefined : Number(inp.value)) : inp.value.trim());
setOrDel(draft, key, val);
};
grid.appendChild(makeField(lbl, inp));
};
const addChecks = (container, items) => {
const ch = el("div", { className: "bsee-checks" });
items.forEach(([k, l]) => {
const cb = el("input", { type: "checkbox" }); cb.checked = Boolean(draft[k]);
cb.onchange = () => setOrDel(draft, k, cb.checked);
ch.appendChild(el("label", {}, [cb, l]));
});
container.appendChild(ch);
};
const renderActivePane = () => {
tabBar.replaceChildren();
const logicCnt = (Array.isArray(draft.allOf) ? draft.allOf.length : 0) + (!draft.matchCard && Array.isArray(draft.anyOf) ? draft.anyOf.length : 0) + (draft.not ? 1 : 0);
TABS.forEach(([tk, tl]) => {
tabBar.appendChild(el("button", {
type: "button",
className: "bsee-pop-tab" + (activeTab === tk ? " is-active" : ""),
"data-bsee-ctab": tk,
text: tl + (tk === "logic" && logicCnt ? ` (${logicCnt})` : ""),
onclick: () => { activeTab = tk; renderActivePane(); repositionAllTokPopovers(); }
}));
});
pane.replaceChildren();
const activeCondKeys = Object.keys(draft);
if (activeCondKeys.length) {
const aStrip = el("div", { className: "bspb-cond-active-strip", "data-bsee-cond-active": "1" }, [
el("span", { style: { fontSize: "11px", fontWeight: "900", color: "#5eead4" }, text: `已啟用 (${activeCondKeys.length})：` })
]);
activeCondKeys.forEach(ck => {
const oneLbl = summarizeCondShort({ [ck]: draft[ck] }) || ck;
aStrip.appendChild(el("span", { className: "bsee-tok-chip" }, [
el("span", { className: "bsee-tok-chip-btn", text: oneLbl }),
el("button", { type: "button", className: "bsee-tok-chip-del", text: "✕", title: `移除條件「${oneLbl}」`, onclick: (ev) => { ev.stopPropagation(); delete draft[ck]; renderActivePane(); } })
]));
});
aStrip.appendChild(el("button", {
type: "button", className: "bsee-btn danger", style: { padding: "2px 7px", fontSize: "11px", marginLeft: "auto" },
text: "🧹 清空全部條件",
onclick: (ev) => { ev.stopPropagation(); Object.keys(draft).forEach(k => delete draft[k]); renderActivePane(); }
}));
pane.appendChild(aStrip);
}
const quickCondBar = el("div", { className: "bspb-cat-picker", "data-bsee-cond-quick": "1", style: { padding: "5px 8px" } }, [
el("div", { style: { fontSize: "10.5px", fontWeight: "900", color: "#fde68a" }, text: "⚡ 常用 BS 條件（一撳即開關）" }),
el("div", { className: "bspb-cat-pill-row" }, [
["✨ 以效果召喚時", () => Boolean(draft.summonedByEffect), () => setOrDel(draft, "summonedByEffect", !draft.summonedByEffect)],
["🔵 自身 Core ≥ 3", () => Number(draft.minSelfCores) === 3, () => setOrDel(draft, "minSelfCores", Number(draft.minSelfCores) === 3 ? undefined : 3)],
["🔴 魂Core在計數區", () => Boolean(draft.soulCoreInCount), () => setOrDel(draft, "soulCoreInCount", !draft.soulCoreInCount)],
["💎 計數值 ≥ 2", () => Number(draft.minCount) === 2, () => setOrDel(draft, "minCount", Number(draft.minCount) === 2 ? undefined : 2)],
["💎 計數值 ≥ 4", () => Number(draft.minCount) === 4, () => setOrDel(draft, "minCount", Number(draft.minCount) === 4 ? undefined : 4)],
["⚔️ 僅自身攻擊時", () => Boolean(draft.selfAttackingOnly), () => setOrDel(draft, "selfAttackingOnly", !draft.selfAttackingOnly)],
["🔵 己方場上Core ≥ 4", () => Number(draft.minOwnFieldCores) === 4, () => setOrDel(draft, "minOwnFieldCores", Number(draft.minOwnFieldCores) === 4 ? undefined : 4)],
["🔵 藉此移Core≥4個時", () => draft.prevMovedCoresMin != null, () => { if (draft.prevMovedCoresMin != null) delete draft.prevMovedCoresMin; else draft.prevMovedCoresMin = 4; }],
["⚔️ 對手合體怪未在戰鬥", () => Boolean(draft.noOppBravedInBattle), () => setOrDel(draft, "noOppBravedInBattle", !draft.noOppBravedInBattle)],
["🃏 藉此加入手牌時", () => Boolean(draft.prevAddedToHand), () => setOrDel(draft, "prevAddedToHand", !draft.prevAddedToHand)],
["✨ 以此效果召喚時", () => Boolean(draft.prevSummonedAny), () => setOrDel(draft, "prevSummonedAny", !draft.prevSummonedAny)],
["🖐️ 對手手元有指定卡", () => Boolean(draft.enemyOpenhandHas), () => {
if (draft.enemyOpenhandHas) { delete draft.enemyOpenhandHas; return; }
openQuickQueryFilterPopover(anchor, { owner: "opponent", zones: ["openhand"], minCost: 4 }, (nq) => { draft.enemyOpenhandHas = nq; renderActivePane(); });
}],
["🗑️ 藉此捨棄指定卡時", () => Boolean(draft.trashedAnyMatch), () => {
if (draft.trashedAnyMatch) { delete draft.trashedAnyMatch; return; }
openQuickQueryFilterPopover(anchor, { colors: ["綠"], families: [] }, (nq) => { draft.trashedAnyMatch = nq; renderActivePane(); });
}],
["✓ 上步成功時", () => Boolean(draft.prevSucceeded), () => setOrDel(draft, "prevSucceeded", !draft.prevSucceeded)]
].map(([lbl, isOnFn, toggleFn]) => el("button", {
type: "button",
className: "bspb-cat-pill" + (isOnFn() ? " is-picked" : ""),
text: `${isOnFn() ? "✓ " : ""}${lbl}`,
onclick: (ev) => { ev.stopPropagation(); toggleFn(); renderActivePane(); }
})))
]);
pane.appendChild(quickCondBar);
if (activeTab === "count_life") {
const g = el("div", { className: "bsee-grid", style: { gridTemplateColumns: "1fr 1fr" } });
addIn(g, "己方計數 ≥ (minCount)", "minCount", "num", "例: 6");
addIn(g, "己方計數 ≤ (maxCount)", "maxCount", "num", "例: 5（轉醒上限）");
addIn(g, "對手計數 ≤ (maxOppCount)", "maxOppCount", "num", "例: 4");
addIn(g, "己方生命 ≤ (maxLife)", "maxLife", "num", "例: 3");
addIn(g, "己方生命 ≥ (minLife)", "minLife", "num", "例: 2");
addIn(g, "對手生命 ≤ (maxOppLife)", "maxOppLife", "num", "例: 3");
addIn(g, "對局回合數 ≥ (minTurnCount)", "minTurnCount", "num", "例: 2");
pane.appendChild(g);
const gCore = el("div", { className: "bsee-grid", style: { gridTemplateColumns: "1fr 1fr", marginTop: "6px", paddingTop: "6px", borderTop: "1px dashed rgba(56,189,248,0.35)" } });
addIn(gCore, "🔵 自己場上合計 Core ≥", "minOwnFieldCores", "num", "例: 4");
addIn(gCore, "🔵 自己場上合計 Core ≤", "maxOwnFieldCores", "num", "例: 6");
addIn(gCore, "🔵 這張卡上 Core ≥", "minSelfCores", "num", "例: 3");
addIn(gCore, "🔵 這張卡上 Core ≤", "maxSelfCores", "num", "例: 2");
addIn(gCore, "🔵 對手場上合計 Core ≥", "minOppFieldCores", "num", "例: 4");
addIn(gCore, "🔵 對手場上合計 Core ≤", "maxOppFieldCores", "num", "例: 3");
addIn(gCore, "🔵 自己創界神合計 Core ≥", "minOwnGodCores", "num", "例: 6");
addIn(gCore, "🔵 自己預備區 Core ≥", "minOwnReserveCores", "num", "例: 3");
addIn(gCore, "🔵 自己廢棄區 Core ≥", "minOwnTrashCores", "num", "例: 3");
pane.append(
el("div", { style: { fontSize: "11px", fontWeight: "900", color: "#7dd3fc", marginTop: "6px" }, text: "🔵 Core 數量條件（場上／自身／創界神／預備區／廢棄區）" }),
gCore
);
addChecks(pane, [["ownCountLessThanOpp", "己方計數 ＜ 對手計數 (ownCountLessThanOpp)"]]);
} else if (activeTab === "board") {
pane.appendChild(buildCatalogQuickPickSection({
mode: "both",
getFamilies: () => draft.hasFamily ? [draft.hasFamily] : [],
getNames: () => draft.hasCardName ? String(draft.hasCardName).split("/").map(s => s.trim()).filter(Boolean) : [],
onToggleFamily: (f) => {
setOrDel(draft, "hasFamily", draft.hasFamily === f ? undefined : f);
renderActivePane();
},
onToggleName: (nm) => {
const cur = draft.hasCardName ? String(draft.hasCardName).split("/").map(s => s.trim()).filter(Boolean) : [];
const idx = cur.indexOf(nm);
if (idx >= 0) cur.splice(idx, 1); else cur.push(nm);
setOrDel(draft, "hasCardName", cur.length ? cur.join("/") : undefined);
renderActivePane();
}
}));
const g = el("div", { className: "bsee-grid", style: { gridTemplateColumns: "1fr 1fr" } });
addIn(g, "己方有卡名（支援 / 分隔多卡名）", "hasCardName", "str", "例: 電王 / モモタロス");
addIn(g, "己方有系統創界神 (hasGodFamily)", "hasGodFamily", "str", "例: 光導");
addIn(g, "對象卡 Cost 下限 (cardCostMin)", "cardCostMin", "num", "例: 7");
addIn(g, "對象卡 Cost 上限 (cardCostMax)", "cardCostMax", "num", "例: 3");
const mfcI = el("input", { className: "bsee-input", value: draft.minFamilyColors ? `${draft.minFamilyColors.family || ""}:${draft.minFamilyColors.count || 6}` : "", placeholder: "例: 審判:6（系統:色數）" });
mfcI.oninput = () => {
const raw = mfcI.value.trim();
if (!raw) delete draft.minFamilyColors;
else {
const [fam, cnt] = raw.split(/[:：]/);
draft.minFamilyColors = { family: (fam || "").trim(), count: Math.max(1, Number(cnt || 6)), types: ["spirit", "nexus"] };
}
};
g.appendChild(makeField("指定系統湊足色數 (minFamilyColors)", mfcI));
addIn(g, "場上僅有此名創界神 (onlyGodNexusName)", "onlyGodNexusName", "str", "例: 創界神ダン");
addIn(g, "己方場上有系統 (hasFamily)", "hasFamily", "str", "例: 眷屬");
addIn(g, "自身卡名包含 (selfNameIncludes)", "selfNameIncludes", "str", "例: 月光龍");
addIn(g, "煌臨元卡名包含 (hasAdventSourceName)", "hasAdventSourceName", "str", "例: 契約神");
addIn(g, "煌臨元顏色 (hasAdventSourceColor)", "hasAdventSourceColor", "str", "例: 紅");
addIn(g, "合體 Brave 數 ≥ (minBraveCount)", "minBraveCount", "num", "例: 1");
addIn(g, "己方場上卡數 ≥ (minOwnFieldCount)", "minOwnFieldCount", "num", "例: 3");
addIn(g, "己方標誌顏色數 ≥ (minOwnSymbolColors)", "minOwnSymbolColors", "num", "例: 6（六天連鎖）");
pane.appendChild(g);
const qRow = el("div", { className: "bsee-subrow" });
qRow.appendChild(el("div", { className: "bsee-subrow-head" }, [
el("span", { text: "🎯 場面存在特定卡牌條件 (hasOwnCard / oppHasCard)" })
]));
const qBtns = el("div", { style: { display: "flex", gap: "6px", flexWrap: "wrap" } });
qBtns.appendChild(makeTokBtn(draft.hasOwnCard ? "tok-target" : "tok-add", draft.hasOwnCard ? `己方有：${summarizeQueryShort(draft.hasOwnCard)}` : "＋ 己方存在特定卡 (hasOwnCard)", "用目標篩選器編輯 hasOwnCard", (a) => openQuickQueryFilterPopover(a, draft.hasOwnCard || { owner: "self", zones: ["field", "god"], types: ["spirit"] }, (nq) => { draft.hasOwnCard = nq; renderActivePane(); })));
if (draft.hasOwnCard) qBtns.appendChild(el("button", { type: "button", className: "bsee-btn danger", style: { padding: "1px 6px", fontSize: "10.5px" }, text: "✕", onclick: () => { delete draft.hasOwnCard; renderActivePane(); } }));
qBtns.appendChild(makeTokBtn(draft.oppHasCard ? "tok-target" : "tok-add", draft.oppHasCard ? `對手有：${summarizeQueryShort(draft.oppHasCard)}` : "＋ 對手存在特定卡 (oppHasCard)", "用目標篩選器編輯 oppHasCard", (a) => openQuickQueryFilterPopover(a, draft.oppHasCard || { owner: "opponent", zones: ["field"], types: ["spirit"] }, (nq) => { draft.oppHasCard = nq; renderActivePane(); })));
if (draft.oppHasCard) qBtns.appendChild(el("button", { type: "button", className: "bsee-btn danger", style: { padding: "1px 6px", fontSize: "10.5px" }, text: "✕", onclick: () => { delete draft.oppHasCard; renderActivePane(); } }));
qRow.appendChild(qBtns);
pane.appendChild(qRow);
} else if (activeTab === "zones") {
const g = el("div", { className: "bsee-grid", style: { gridTemplateColumns: "1fr 1fr" } });
addIn(g, "藉此放置/移動 Core 數 ≥ (prevMovedCoresMin)", "prevMovedCoresMin", "num", "例: 4");
addIn(g, "己方手牌張數 ≥ (minHandCount)", "minHandCount", "num", "例: 4");
addIn(g, "己方手牌張數 ≤ (maxHandCount)", "maxHandCount", "num", "例: 4（手牌保護門檻）");
addIn(g, "己方手元張數 ≥ (minOpenhandCount)", "minOpenhandCount", "num", "例: 5");
addIn(g, "對手手牌＋手元 ≥ (minEnemyHandAndOpenhand)", "minEnemyHandAndOpenhand", "num", "例: 5");
addIn(g, "對手廢棄區張數 ≤ (maxEnemyTrashCount)", "maxEnemyTrashCount", "num", "例: 5");
addIn(g, "己方廢棄區全為指定系統 (allTrashFamilies)", "allTrashFamilies", "arr", "例: 締皇, 眷屬");
pane.appendChild(g);
addChecks(pane, [
["selfInOpenhand", "這張卡在手元區 (selfInOpenhand)"],
["fromTrashUsed", "自廢棄區發動／加入 (fromTrashUsed)"]
]);
const eohWrap = el("div", { style: { display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" } });
eohWrap.appendChild(makeTokBtn(draft.enemyOpenhandHas ? "tok-target" : "tok-add", draft.enemyOpenhandHas ? `對手手元有：${summarizeQueryShort(draft.enemyOpenhandHas)}` : "＋ 對手手元有特定卡 (enemyOpenhandHas)", "設定對手手元篩選條件", (a) => openQuickQueryFilterPopover(a, draft.enemyOpenhandHas || { owner: "opponent", zones: ["openhand"] }, (nq) => { draft.enemyOpenhandHas = nq; renderActivePane(); })));
if (draft.enemyOpenhandHas) eohWrap.appendChild(el("button", { type: "button", className: "bsee-btn danger", style: { padding: "1px 6px", fontSize: "10.5px" }, text: "✕", onclick: () => { delete draft.enemyOpenhandHas; renderActivePane(); } }));
pane.appendChild(eohWrap);
} else if (activeTab === "battle") {
addChecks(pane, [
["selfAttackingOnly", "⚔️ 僅限自身攻擊時 (selfAttackingOnly)"],
["selfIsAttacker", "⚔️ 自身為攻擊方 (selfIsAttacker)"],
["ownAttackStep", "己方攻擊階段 (ownAttackStep)"],
["oppAttackStep", "對手攻擊階段 (oppAttackStep)"],
["anyAttackStep", "互相的攻擊階段 (anyAttackStep)"],
["soulCoreInTrash", "🔴 魂Core在廢棄區 (soulCoreInTrash)"],
["soulCoreInCount", "🔴 魂Core在計數區 (soulCoreInCount)"],
["hasOwnMirage", "🌌 己方已設置幻境 (hasOwnMirage)"],
["noOppBravedInBattle", "⚔️ 對手合體Spirit/Ultimate未在戰鬥中 (noOppBravedInBattle)"]
]);
const g = el("div", { className: "bsee-grid", style: { gridTemplateColumns: "1fr 1fr" } });
addIn(g, "自身 Core ≥ (minSelfCores)", "minSelfCores", "num", "例: 3");
addIn(g, "己方幻境顏色 (hasMirageColor)", "hasMirageColor", "arr", "例: 紅, 紫");
pane.appendChild(g);
} else if (activeTab === "prev") {
addChecks(pane, [
["prevSucceeded", "✅ 上一步成功／如果這樣做 (prevSucceeded)"],
["prevSummonedAny", "✨ 以這個效果召喚了卡牌時（不受中間 IF 影響）"],
["prevZeroBpTriggered", "💥 藉此令 BP 變為 0 時 (prevZeroBpTriggered)"],
["onlyIfTargetNotSelf", "目標非這張卡自身 (onlyIfTargetNotSelf)"],
["summonedByEffect", "✨ 以效果進行了召喚時 (summonedByEffect)"],
["summonedByBurst", "💥 藉【爆裂】召喚時 (summonedByBurst)"],
["vanishedTarget", "💀 對象藉此消滅 (vanishedTarget)"],
["didAction", "前段動作有實際執行 (didAction)"]
]);
const g = el("div", { className: "bsee-grid", style: { gridTemplateColumns: "1fr 1fr" } });
addIn(g, "藉此消滅張數 ≥ (prevVanishedMin)", "prevVanishedMin", "num", "例: 1");
addIn(g, "藉此消滅精確張數 (prevVanishedCount)", "prevVanishedCount", "num", "例: 2");
addIn(g, "前步移動 Core ≥ (prevMovedCoresMin)", "prevMovedCoresMin", "num", "例: 1");
addIn(g, "前步登場卡 Cost ≥ (prevPlayedMinCost)", "prevPlayedMinCost", "num", "例: 5");
addIn(g, "被破壞對象 BP ≥ (destroyedMinBP)", "destroyedMinBP", "num", "例: 10000");
const sfzS = el("select", { className: "bsee-select" }, [
el("option", { value: "", text: "不限召喚來源區" }),
...ZONES_LIST.map(([zk, zl]) => el("option", { value: zk, text: `自 ${zl} 召喚` }))
]);
sfzS.value = draft.summonedFromZone || "";
sfzS.onchange = () => setOrDel(draft, "summonedFromZone", sfzS.value);
g.appendChild(makeField("召喚來源區 (summonedFromZone)", sfzS));
pane.appendChild(g);
const matchBox = el("div", { className: "bsee-subrow" });
matchBox.appendChild(el("div", { className: "bsee-subrow-head" }, [
el("span", { text: "🗑️ 檢核「以這個效果送至廢棄區／移動的卡牌」是否包含指定條件卡：" })
]));
const addCardMatchRow = (key, icon, activePrefix, addLabel, defaultQ) => {
const row = el("div", { style: { display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" } });
row.appendChild(makeTokBtn(
draft[key] ? "tok-target" : "tok-add",
draft[key] ? `${icon} ${activePrefix}：${summarizeQueryShort(draft[key])}` : `＋ ${icon} ${addLabel}`,
`點擊開啟多維目標篩選器設定 ${key}`,
(a) => openQuickQueryFilterPopover(a, draft[key] || defaultQ, (nq) => { draft[key] = nq; renderActivePane(); })
));
if (draft[key]) {
row.appendChild(el("button", { type: "button", className: "bsee-btn danger", style: { padding: "1px 6px", fontSize: "10.5px" }, text: "✕", onclick: () => { delete draft[key]; renderActivePane(); } }));
}
matchBox.appendChild(row);
};
addCardMatchRow("trashedAnyMatch", "🗑️", "藉此送至廢棄區含", "藉此捨棄／送至廢棄區的卡含符合條件 (trashedAnyMatch)", { colors: ["綠"], families: ["眷属", "締皇"] });
if (draft.discardedAnyMatch) {
addCardMatchRow("discardedAnyMatch", "🗑️", "藉此手牌捨棄含", "藉此捨棄手牌含符合條件 (discardedAnyMatch)", { colors: ["綠"] });
}
addCardMatchRow("movedAnyMatch", "📦", "藉此移動含", "藉此移動的卡含符合條件 (movedAnyMatch)", { types: ["spirit"] });
addCardMatchRow("milledAnyMatch", "♻️", "藉此破棄卡組含", "藉此破棄卡組含符合條件 (milledAnyMatch)", { types: ["spirit"] });
pane.appendChild(matchBox);
} else if (activeTab === "logic") {
pane.appendChild(el("div", { style: { fontSize: "11.5px", color: "#cbbba0" }, text: "使用官方規則布林運算組合多個子條件（全部支援遞迴編輯，100% 無損保存）：" }));
const andBox = el("div", { className: "bsee-subrow" });
const allArr = Array.isArray(draft.allOf) ? draft.allOf : [];
andBox.appendChild(el("div", { className: "bsee-subrow-head" }, [
el("span", { text: `🔗 全部滿足 (AND / allOf：${allArr.length} 項)` }),
el("button", { type: "button", className: "bsee-btn sky", style: { padding: "2px 7px", fontSize: "11px" }, text: "＋ 新增 AND 子條件", onclick: () => {
draft.allOf = [...allArr, { minCount: 2 }];
renderActivePane();
} })
]));
allArr.forEach((sc, si) => {
const line = el("div", { style: { display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" } });
line.append(
makeTokBtn("tok-cond", `AND #${si + 1}：${summarizeCondShort(sc)}`, "點擊編輯此 AND 子條件", (a) => openQuickCondPopover(a, sc, (nc) => {
if (nc) { draft.allOf[si] = nc; } else { draft.allOf = draft.allOf.filter((_, k) => k !== si); if (!draft.allOf.length) delete draft.allOf; }
renderActivePane();
})),
el("button", { type: "button", className: "bsee-btn danger", style: { padding: "1px 6px", fontSize: "10.5px" }, text: "✕", onclick: () => {
draft.allOf = allArr.filter((_, k) => k !== si);
if (!draft.allOf.length) delete draft.allOf;
renderActivePane();
} })
);
andBox.appendChild(line);
});
pane.appendChild(andBox);
const orBox = el("div", { className: "bsee-subrow" });
if (draft.matchCard) {
orBox.appendChild(el("div", { style: { fontSize: "11px", color: "#fde68a" }, text: `🔒 此條件含 matchCard (${draft.matchCard}) 舊格式 anyOf，已自動保護原結構無損。` }));
} else {
const anyArr = Array.isArray(draft.anyOf) ? draft.anyOf : [];
orBox.appendChild(el("div", { className: "bsee-subrow-head" }, [
el("span", { text: `🔀 任一滿足 (OR / anyOf：${anyArr.length} 項)` }),
el("button", { type: "button", className: "bsee-btn sky", style: { padding: "2px 7px", fontSize: "11px" }, text: "＋ 新增 OR 子條件", onclick: () => {
draft.anyOf = [...anyArr, { maxLife: 3 }];
renderActivePane();
} })
]));
anyArr.forEach((sc, si) => {
const line = el("div", { style: { display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" } });
line.append(
makeTokBtn("tok-cond", `OR #${si + 1}：${summarizeCondShort(sc)}`, "點擊編輯此 OR 子條件", (a) => openQuickCondPopover(a, sc, (nc) => {
if (nc) { draft.anyOf[si] = nc; } else { draft.anyOf = draft.anyOf.filter((_, k) => k !== si); if (!draft.anyOf.length) delete draft.anyOf; }
renderActivePane();
})),
el("button", { type: "button", className: "bsee-btn danger", style: { padding: "1px 6px", fontSize: "10.5px" }, text: "✕", onclick: () => {
draft.anyOf = anyArr.filter((_, k) => k !== si);
if (!draft.anyOf.length) delete draft.anyOf;
renderActivePane();
} })
);
orBox.appendChild(line);
});
}
pane.appendChild(orBox);
const notBox = el("div", { className: "bsee-subrow" });
notBox.appendChild(el("div", { className: "bsee-subrow-head" }, [
el("span", { text: "🚫 否定條件 (NOT / 不滿足時成立)" }),
draft.not
? el("button", { type: "button", className: "bsee-btn danger", style: { padding: "1px 6px", fontSize: "10.5px" }, text: "✕ 移除 NOT", onclick: () => { delete draft.not; renderActivePane(); } })
: el("button", { type: "button", className: "bsee-btn sky", style: { padding: "2px 7px", fontSize: "11px" }, text: "＋ 加入 NOT 條件", onclick: () => { draft.not = { soulCoreInTrash: true }; renderActivePane(); } })
]));
if (draft.not) {
notBox.appendChild(makeTokBtn("tok-cond", `非(${summarizeCondShort(draft.not)})`, "點擊編輯否定內部條件", (a) => openQuickCondPopover(a, draft.not, (nc) => {
if (nc) draft.not = nc; else delete draft.not;
renderActivePane();
})));
}
pane.appendChild(notBox);
}
};
renderActivePane();
pop.append(tabBar, pane);
pop.appendChild(el("div", { style: { display: "flex", justifyContent: "space-between", gap: "6px", paddingTop: "6px", borderTop: "1px solid rgba(212,177,106,0.22)" } }, [
el("button", { type: "button", className: "bsee-btn danger", text: "🗑️ 移除條件", onclick: () => { close(); onApply(undefined); } }),
el("div", { style: { display: "flex", gap: "6px" } }, [
el("button", { type: "button", className: "bsee-btn", text: "取消", onclick: close }),
el("button", { type: "button", className: "bsee-btn primary", text: "✓ 套用條件", onclick: () => { close(); onApply(Object.keys(draft).length ? draft : undefined); } })
])
]));
}, { wide: true });
}
function formatSingleModifierLabel(mk, val) {
const labelMap = {
bpDelta: (v) => `BP ${Number(v) >= 0 ? "+" : ""}${v}`,
costMod: (v) => `Cost ${Number(v) >= 0 ? "+" : ""}${v}`,
setCostTo: (v) => `💰 Cost 變為 ${v}`,
maxBraveCount: (v) => `⚔️ 最多合體 ${v} 個 Brave（雙合體）`,
lifeDamageUnpreventableByColors: (v) => `🛡️ 扣血不被${[].concat(v || []).join("/")}色效果防止`,
treatReductionAsColor: (v) => `💎 減輕標誌全部視為${v}色`,
heavyArmor: (v) => `🛡️ 超裝甲：${[].concat(v || []).join("/")}`,
costDelta: (v) => `Cost ${Number(v) >= 0 ? "+" : ""}${v}`,
symbolDelta: (v) => `標誌 ${Number(v) >= 0 ? "+" : ""}${v}`,
fixedSymbolCount: (v) => `固定 ${v} 標`,
overrideSymbolColors: (v) => `💎 變為 ${Array.isArray(v) ? `${v.length}個${v[0] || ""}標` : v}`,
setSymbols: (v) => `💎 變為 ${Array.isArray(v) ? `${v.length}個${v[0] || ""}標` : v}`,
destroyBpBonus: (v) => `BP破壞上限 +${v}`,
noLeaveFieldReplace: () => "🚫 不能留在場上",
unblockable: () => "⚔️ 不可防禦",
immuneToOppDestroy: () => "🛡️ 防對手破壞",
canBlockExhausted: () => "🛡️ 疲勞可防禦",
treatAsMaxLv: () => "⭐ 視為最高Lv",
noDeckMill: () => "🛡️ 雙方防磨牌",
noBurst: () => "🚫 封對手爆裂",
noMagic: () => "🚫 封對手Magic",
noEffectSummon: () => "🚫 封對手效果召喚（含顯現）",
cannotBeUsed: () => "🚫 該張指定卡牌不可使用",
unpreventableBattleEffects: () => "⚔️ 指定攻擊／BP比拼不可防止",
cannotMoveCores: () => "🔒 Core 不能移動",
attackWithoutExhausting: () => "⚡ 攻擊時不疲勞",
noFlashOnBlock: () => "🚫 防禦時雙方禁 Flash",
discardHandToNegateOppEffect: () => "🛡️ 捨棄1手牌防對手效果",
effectSummonCostAs: (v) => `💎 手牌/廢棄區被效果召喚時視為 Cost ${v}`,
noEndAttackStep: () => "🚫 不可結束攻階",
ignoreWhiteProtection: () => "穿透白色防性",
unpreventable: () => "防性/抗性無效",
immunityRule: (v) => { const m = { spirit: "Spirit", ultimate: "Ultimate", nexus: "Nexus", god: "創界神", magic: "Magic", brave: "Brave", burst: "爆裂", red: "紅", purple: "紫", green: "綠", white: "白", yellow: "黃", blue: "藍", bp_destroy: "BP破壞", destroy: "破壞", bounce: "彈回", core_move: "移Core", exhaust: "疲勞" }; if (!v || v.mode === "all") return "🛡️ 無視一切對手效果"; const list = (v.sources || []).map(k => m[k] || k).join("／") || "未選"; return v.mode === "except" ? `🛡️ 不受「${list}」以外對手效果影響` : `🛡️ 不受「${list}」對手效果影響`; },
armorColors: (v) => `裝甲:${Array.isArray(v) ? v.join("/") : v}`,
armorFromOwnOpenhand: () => "🛡️ 手元區同色抗性",
immuneToOppBounce: () => "🛡️ 防對手彈回",
cantBlock: () => "🚫 不可防禦",
addColors: (v) => `追加色:${Array.isArray(v) ? v.join("/") : v}`,
addSymbolColors: (v) => `標誌兼:${Array.isArray(v) ? v.join("/") : v}`,
addColoredSymbols: (v) => `追加${Array.isArray(v) ? v.join("/") : v}標`,
treatAsNameInSpiritState: (v) => `Spirit視為「${v}」`,
aliasNames: (v) => `卡名別名「${Array.isArray(v) ? v.join("/") : v}」`,
allowFreeContractAdventOnSelf: () => "免魂Core契約煌臨",
adventSourceAutoBrave: () => "煌臨元自動合體",
adventAttachCardName: (v) => `追加「${v}」為煌臨元`,
coreRemoveBonus: (v) => `移Core +${v}`,
atField: () => "A.T.力場",
lockEnemyOpenhandCosts: () => "🚫 封鎖與對手手元同 Cost 卡",
lockCardUseByZoneProp: (v) => {
const lk = (v && typeof v === "object") ? v : { zone: "openhand", zoneOwner: "self", prop: "cost" };
const zL = { openhand: "手元區", trash: "廢棄區", field: "場上", god: "創界神", exclude: "除外區", hand: "手牌" }[lk.zone || "openhand"] || lk.zone;
const pL = { cost: "相同Cost", color: "相同屬性", family: "相同系統" }[lk.prop || "cost"] || lk.prop;
return `🚫 動態封鎖與${lk.zoneOwner === "opponent" ? "己方" : "對手"}${zL}${pL}卡`;
},
immuneBattleDestroy: () => "防戰鬥破壞",
lifeCannotHitZeroByEffect: () => "效果生命防歸0",
zeroGodSymbols: () => "創界神0標誌",
freePlayColors: (v) => `${Array.isArray(v) ? v.join("/") : v}卡0費`,
treatAsSpiritBp: (v) => `轉神 BP${v}`,
stayOnField: () => "替換:留在場上",
preventLeaveField: () => "替換:留在場上",
preventLifeLoss: () => "替換:防扣血",
armorFromSelfColors: () => "🛡️ 【超重裝甲：可變】",
cancelMagic: () => "🚫 無效化 Magic",
designatedAttack: () => "🎯 指定攻擊",
cost5AttackBurnOne: () => "🔥 Cost5+戰後扣1血",
sagittNovaClashBurn: (v) => `🔥 BP比拼破壞扣${v}血`,
triggerOnBlockEffectsOnAttack: () => "⚔️ 防禦時效果攻擊亦發動",
onZeroBp: (v) => `💥 BP0時:${v === "deck_bottom" ? "回卡組底" : (v === "hand" ? "回手牌" : "破壞")}`,
symbolColor: (v) => `標誌色:${v}`,
gainColorFrom: (v) => `繼承色(${v})`,
inheritStatsFromQuery: () => "🧬 繼承目標BP與標誌",
lockEnemyCosts: (v) => `🚫 鎖對手Cost ${Array.isArray(v) ? v.join("/") : v}`,
lockEnemyCountAt: (v) => `🔒 鎖對手計數＝${v}`,
enemyLowCostAttackTax: () => "💎 對手低費攻擊需付Core稅",
preventLifeLossIfUnpaid: () => "🛡️ 未付代價不減生命",
lvCostDelta: (v) => `🔺 維持Lv Cost ${Number(v) >= 0 ? "+" : ""}${v}`,
enemyLvCostDelta: (v) => `🔺 對手維持Lv Cost ${Number(v) >= 0 ? "+" : ""}${v}`,
magicAccelTaxReserveToTrash: (v) => {
if (!v) return "🚫 對手用Magic/加速須移預備區Core至廢棄";
if (typeof v === "number") return `🚫 對手用Magic/加速須移預備區${v}Core至廢棄`;
if (v.mode === "own_card_count") {
const nm = (Array.isArray(v.nameIncludes) && v.nameIncludes.length) ? `「${v.nameIncludes[0]}」` : ((Array.isArray(v.families) && v.families.length) ? `「${v.families[0]}」` : "指定卡");
return `🚫 對手用Magic/加速須移預備區與己方${nm}同數Core至廢棄`;
}
return `🚫 對手用Magic/加速須移預備區${v.fixedCount || 1}Core至廢棄`;
},
satisfyReduction: (v) => {
if (!v) return "💎 減輕標誌當作滿足";
if (typeof v === "string") return `💎 減輕標誌[${v}]當作滿足`;
if (v.all) return "💎 全部減輕標誌當作滿足";
const cnt = Number(v.count || 1);
const cols = Array.isArray(v.colors) && v.colors.length ? v.colors.join("/") : "任意色";
return `💎 ${cnt}個減輕標誌[${cols}]當作滿足`;
}
};
if (labelMap[mk]) return labelMap[mk](val);
const meta = MODIFIER_CATALOG.find(x => x[0] === mk);
const baseName = meta ? meta[1].split("(")[0].trim() : mk;
if (typeof val === "boolean") return baseName;
if (Array.isArray(val)) return `${baseName}: ${val.join("/")}`;
if (typeof val === "object" && val !== null) return baseName;
return `${baseName}: ${val}`;
}
function defaultValueForModifierKey(mk) {
const presets = {
noLeaveFieldReplace: { sourceScope: "self", cause: "bp_destroy", victimTypes: ["Spirit", "Brave"], allowSoulState: true },
destroyBpBonus: 5000, bpDelta: 5000, costMod: 6, symbolDelta: 1, fixedSymbolCount: 2, overrideSymbolColors: "藍5",
addColoredSymbols: ["紅"], addSymbolColors: ["白"], armorColors: ["紅", "白"],
addColors: ["紅"], freePlayColors: ["白"],
treatAsNameInSpiritState: "仮面ライダー電王",
adventAttachCardName: "俺、参上！仮面ライダー電王",
coreRemoveBonus: 1, maxLifeLossPerAttack: 1, treatAsSpiritBp: 20000,
onZeroBp: "destroy", symbolColor: "紅", gainColorFrom: "$ctx.moved[0]",
lockEnemyCosts: [2, 3, 5, 7, 11, 13], lockEnemyCountAt: 5, sagittNovaClashBurn: 2,
satisfyReduction: { count: 1, colors: ["綠"] },
lvCostDelta: 1, effectSummonCostAs: 5,
magicAccelTaxReserveToTrash: { mode: "own_card_count", fixedCount: 1, nameIncludes: [], families: [], zones: ["field", "god"] }
};
if (Object.prototype.hasOwnProperty.call(presets, mk)) return deepClone(presets[mk]);
const meta = MODIFIER_CATALOG.find(x => x[0] === mk);
const kind = meta?.[2] || "boolean";
if (kind === "number") return 1;
if (kind === "array") return ["紅"];
if (kind === "string") return "";
if (kind === "attackerQuery") return { types: ["spirit", "ultimate"], maxCores: 1 };
if (kind === "extraRevealPick") return { label: "額外入手", max: 1, pickMode: "hand", nameIncludes: ["デンライナー"] };
return true;
}
function openSingleModifierValuePopover(anchor, mk, mod, onApply) {
const meta = MODIFIER_CATALOG.find(x => x[0] === mk);
const val = mod[mk];
const kind = meta ? meta[2] : (typeof val === "boolean" ? "boolean" : (typeof val === "number" ? "number" : (Array.isArray(val) ? "array" : "string")));
if (kind === "attackerQuery" || kind === "extraRevealPick") {
openQuickModifierPopover(anchor, mod, onApply);
return;
}
if (kind === "magicAccelTax") {
const curCfg = (val && typeof val === "object")
? deepClone(val)
: { mode: "fixed", fixedCount: Number(val || 1), nameIncludes: [], families: [], zones: ["field", "god"] };
openTokPopover(anchor, "🚫 對手用 Magic／《加速》預備區移 Core 稅（點選設定）", (pop, close) => {
let mode = curCfg.mode === "own_card_count" ? "own_card_count" : "fixed";
let fixedN = Math.max(1, Number(curCfg.fixedCount || 1));
let names = Array.isArray(curCfg.nameIncludes) ? [...curCfg.nameIncludes] : [];
let fams = Array.isArray(curCfg.families) ? [...curCfg.families] : [];
const bodyDiv = el("div", { style: { display: "flex", flexDirection: "column", gap: "8px" } });
const renderBody = () => {
bodyDiv.replaceChildren();
bodyDiv.appendChild(el("div", { style: { display: "flex", gap: "6px", flexWrap: "wrap" } }, [
el("button", { type: "button", className: "bspb-cat-pill" + (mode === "own_card_count" ? " is-picked" : ""), text: "🎯 與自己場上／創界神指定卡數量相同", onclick: () => { mode = "own_card_count"; renderBody(); } }),
el("button", { type: "button", className: "bspb-cat-pill" + (mode === "fixed" ? " is-picked" : ""), text: "🔢 固定移 N 個 Core", onclick: () => { mode = "fixed"; renderBody(); } })
]));
if (mode === "fixed") {
const r = el("div", { style: { display: "flex", alignItems: "center", gap: "6px" } }, [
el("span", { style: { fontSize: "12px", color: "#fde68a", fontWeight: "800" }, text: "須從預備區移至廢棄區的 Core 數：" }),
...[1, 2, 3, 4].map(n => el("button", { type: "button", className: "bspb-cat-pill" + (fixedN === n ? " is-picked" : ""), text: `${n} 個`, onclick: () => { fixedN = n; renderBody(); } }))
]);
bodyDiv.appendChild(r);
} else {
const nmInp = el("input", { className: "bsee-input", value: arrToCsv(names), placeholder: "點上方本卡金色膠囊自動填入，例如：イザナギ＆イザナミ" });
nmInp.oninput = () => { names = csvToArr(nmInp.value); };
const fmInp = el("input", { className: "bsee-input", value: arrToCsv(fams), placeholder: "（選填）若依系統計數，點上方系統膠囊" });
fmInp.oninput = () => { fams = csvToArr(fmInp.value); };
bodyDiv.append(
buildCatalogQuickPickSection({
mode: "both",
getFamilies: () => fams,
getNames: () => names,
onToggleFamily: (f) => { const s = new Set(fams); if (s.has(f)) s.delete(f); else s.add(f); fams = [...s]; renderBody(); },
onToggleName: (n) => { const s = new Set(names); if (s.has(n)) s.delete(n); else s.add(n); names = [...s]; renderBody(); }
}),
makeField("計數自己的卡名（可複選，點膠囊免打字）", nmInp),
makeField("或計數自己的系統（選填）", fmInp)
);
}
};
renderBody();
pop.append(
bodyDiv,
el("div", { style: { display: "flex", justifyContent: "space-between", gap: "6px", paddingTop: "6px", borderTop: "1px solid rgba(212,177,106,0.22)" } }, [
el("button", { type: "button", className: "bsee-btn danger", text: "🗑️ 移除此屬性", onclick: () => { const nx = { ...mod }; delete nx[mk]; close(); onApply(nx); } }),
el("div", { style: { display: "flex", gap: "6px" } }, [
el("button", { type: "button", className: "bsee-btn", text: "取消", onclick: close }),
el("button", { type: "button", className: "bsee-btn primary", text: "✓ 套用", onclick: () => {
const nx = { ...mod, [mk]: { mode, fixedCount: fixedN, nameIncludes: names, families: fams, zones: ["field", "god"] } };
close(); onApply(nx);
} })
])
])
);
}, { wide: true });
return;
}
if (kind === "effectSummonCostAs") {
let curCost = Number(val ?? 5);
openTokPopover(anchor, "💎 被自己效果從手牌／廢棄區召喚時視為 Cost", (pop, close) => {
const numInp = el("input", { className: "bsee-input", type: "number", min: "0", max: "20", value: curCost });
numInp.oninput = () => { curCost = Math.max(0, Number(numInp.value || 0)); renderQuick(); };
const qRow = el("div", { style: { display: "flex", gap: "5px", flexWrap: "wrap" } });
const renderQuick = () => {
qRow.replaceChildren();
[3, 4, 5, 6, 7].forEach(n => {
qRow.appendChild(el("button", {
type: "button", className: "bspb-cat-pill" + (curCost === n ? " is-picked" : ""),
text: `Cost ${n}`, onclick: () => { curCost = n; numInp.value = String(n); renderQuick(); }
}));
});
};
renderQuick();
pop.append(
el("div", { style: { fontSize: "11.5px", color: "#d6cab2" }, text: "自己的「從手牌／廢棄區召喚卡牌」效果發揮時，這張卡的 Cost 可改視為：" }),
qRow,
makeField("自訂 Cost 數值", numInp),
el("div", { style: { display: "flex", justifyContent: "space-between", gap: "6px", paddingTop: "6px", borderTop: "1px solid rgba(212,177,106,0.22)" } }, [
el("button", { type: "button", className: "bsee-btn danger", text: "🗑️ 移除此屬性", onclick: () => { const nx = { ...mod }; delete nx[mk]; close(); onApply(nx); } }),
el("div", { style: { display: "flex", gap: "6px" } }, [
el("button", { type: "button", className: "bsee-btn", text: "取消", onclick: close }),
el("button", { type: "button", className: "bsee-btn primary", text: "✓ 套用", onclick: () => { close(); onApply({ ...mod, [mk]: curCost }); } })
])
])
);
});
return;
}
if (kind === "satisfyReduction") {
const curObj = (val && typeof val === "object")
? { all: Boolean(val.all), count: Number(val.count || 1), colors: Array.isArray(val.colors) ? [...val.colors] : ["綠"] }
: { all: false, count: 1, colors: ["綠"] };
openTokPopover(anchor, "💎 減輕標誌當作滿足（點選設定）", (pop, close) => {
let isAll = Boolean(curObj.all);
let cnt = Math.max(1, curObj.count || 1);
const colSet = new Set(curObj.colors);
const cntRow = el("div", { style: { display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" } }, [
el("span", { style: { fontSize: "12px", fontWeight: "800", color: "#fde68a" }, text: "當作滿足的減輕個數：" })
]);
const colWrap = el("div", { style: { display: "flex", gap: "5px", flexWrap: "wrap" } });
const colHint = el("div", { style: { fontSize: "11.5px", color: "#d6cab2", marginTop: "4px" }, text: "指定滿足的減輕顏色（可複選，留空代表任意色）：" });
const COL_OPTS = [["紅", "🔴 紅"], ["紫", "🟣 紫"], ["綠", "🟢 綠"], ["白", "⚪ 白"], ["黃", "🟡 黃"], ["藍", "🔵 藍"], ["全", "🌈 全色"], ["神", "🏛️ 神"]];
const renderColBtns = () => {
colWrap.replaceChildren();
colHint.style.display = isAll ? "none" : "";
colWrap.style.display = isAll ? "none" : "flex";
COL_OPTS.forEach(([ck, cl]) => {
const on = colSet.has(ck);
colWrap.appendChild(el("button", {
type: "button", className: "bspb-cat-pill" + (on ? " is-picked" : ""),
text: `${on ? "✓ " : ""}${cl}`,
onclick: () => { if (colSet.has(ck)) colSet.delete(ck); else colSet.add(ck); renderColBtns(); }
}));
});
};
const renderCntBtns = () => {
cntRow.querySelectorAll("button").forEach(b => b.remove());
[1, 2, 3].forEach(n => {
cntRow.appendChild(el("button", {
type: "button", className: "bspb-cat-pill" + (!isAll && cnt === n ? " is-picked" : ""),
text: `${n} 個`, onclick: () => { isAll = false; cnt = n; renderCntBtns(); renderColBtns(); }
}));
});
cntRow.appendChild(el("button", {
type: "button", className: "bspb-cat-pill" + (isAll ? " is-picked" : ""),
text: "🌟 全部減輕", onclick: () => { isAll = true; renderCntBtns(); renderColBtns(); }
}));
};
renderCntBtns();
renderColBtns();
pop.append(
cntRow, colHint, colWrap,
el("div", { style: { display: "flex", justifyContent: "space-between", gap: "6px", paddingTop: "6px", borderTop: "1px solid rgba(212,177,106,0.22)" } }, [
el("button", { type: "button", className: "bsee-btn danger", text: "🗑️ 移除此屬性", onclick: () => { const nx = { ...mod }; delete nx[mk]; close(); onApply(nx); } }),
el("div", { style: { display: "flex", gap: "6px" } }, [
el("button", { type: "button", className: "bsee-btn", text: "取消", onclick: close }),
el("button", { type: "button", className: "bsee-btn primary", text: "✓ 套用", onclick: () => {
const nx = { ...mod, [mk]: isAll ? { all: true } : { count: cnt, colors: [...colSet] } };
close(); onApply(nx);
} })
])
])
);
}, { wide: true });
return;
}
const title = meta ? meta[1].split("(")[0].trim() : mk;
openTokPopover(anchor, `✏️ 修改屬性：${title}`, (pop, close) => {
let curVal = val;
if (kind === "boolean") {
const cb = el("input", { type: "checkbox" }); cb.checked = Boolean(val);
cb.onchange = () => { curVal = cb.checked; };
pop.appendChild(el("label", { style: { display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", cursor: "pointer" } }, [cb, `啟用「${title}」`]));
} else if (kind === "number") {
const inp = el("input", { className: "bsee-input", type: "number", value: val ?? 0 });
inp.oninput = () => { curVal = Number(inp.value || 0); };
pop.appendChild(makeField(meta ? meta[1] : mk, inp));
setTimeout(() => inp.focus(), 20);
} else if (kind === "array") {
const inp = el("input", { className: "bsee-input", value: arrToCsv(val), placeholder: "逗號分隔，例: 紅, 白" });
inp.oninput = () => { curVal = csvToArr(inp.value); };
pop.appendChild(makeField(meta ? meta[1] : mk, inp));
setTimeout(() => inp.focus(), 20);
} else {
const inp = el("input", { className: "bsee-input", value: String(val ?? "") });
inp.oninput = () => { curVal = inp.value.trim(); };
pop.appendChild(makeField(meta ? meta[1] : mk, inp));
setTimeout(() => inp.focus(), 20);
}
pop.appendChild(el("div", { style: { display: "flex", justifyContent: "space-between", gap: "6px" } }, [
el("button", { type: "button", className: "bsee-btn danger", text: "🗑️ 移除此屬性", onclick: () => { const nx = { ...mod }; delete nx[mk]; close(); onApply(nx); } }),
el("div", { style: { display: "flex", gap: "6px" } }, [
el("button", { type: "button", className: "bsee-btn", text: "取消", onclick: close }),
el("button", { type: "button", className: "bsee-btn primary", text: "✓ 套用", onclick: () => { const nx = { ...mod }; if (curVal === false || curVal === "" || (Array.isArray(curVal) && !curVal.length)) delete nx[mk]; else nx[mk] = curVal; close(); onApply(nx); } })
])
]));
});
}
function openAddModifierAttributePopover(anchor, mod, onApply) {
const curMod = mod || {};
const PRIORITY_KEYS = [
"effectSummonCostAs", "magicAccelTaxReserveToTrash", "satisfyReduction", "lvCostDelta", "noLeaveFieldReplace", "destroyBpBonus", "costMod", "overrideSymbolColors", "bpDelta", "symbolDelta", "addColoredSymbols",
"unblockable", "immuneToOppDestroy", "armorColors", "canBlockExhausted", "treatAsMaxLv",
"cannotBeUsed", "noEffectSummon", "noBurst", "noMagic", "noDeckMill", "noEndAttackStep", "ignoreWhiteProtection",
"treatAsNameInSpiritState", "allowFreeContractAdventOnSelf", "adventSourceAutoBrave", "adventAttachCardName"
];
const ordered = [
...PRIORITY_KEYS.map(k => MODIFIER_CATALOG.find(x => x[0] === k)).filter(Boolean),
...MODIFIER_CATALOG.filter(x => !PRIORITY_KEYS.includes(x[0]))
];
openTokPopover(anchor, "＋ 新增常時／Buff 屬性", (pop, close) => {
const sInp = el("input", { className: "bsee-input", type: "search", placeholder: "搜尋中文關鍵字：留場、破壞、BP、標誌、防禦、裝甲、卡名、爆裂…" });
const list = el("div", { className: "bsee-tok-pop-list" });
const renderList = () => {
const kw = sInp.value.trim().toLowerCase();
list.replaceChildren();
const items = ordered.filter(([mk, lbl]) => !Object.prototype.hasOwnProperty.call(curMod, mk) && (!kw || `${mk} ${lbl}`.toLowerCase().includes(kw)));
if (!items.length) {
list.appendChild(el("div", { style: { fontSize: "11px", color: "#9ca3af", padding: "10px", textAlign: "center" }, text: "無符合且尚未加入的屬性" }));
return;
}
items.slice(0, 32).forEach(([mk, lbl, kind]) => {
const badge = kind === "noLeaveRule" ? "結構條件" : (kind === "boolean" ? "開關" : (kind === "number" ? "數值" : (kind === "array" ? "清單" : "文字")));
list.appendChild(el("button", {
type: "button",
className: "bsee-tok-pop-opt",
onclick: () => {
const initV = defaultValueForModifierKey(mk);
const nextMod = { ...curMod, [mk]: initV };
close();
onApply(nextMod);
}
}, [
el("span", { text: lbl }),
el("span", { style: { fontSize: "10px", color: "#c084fc", flexShrink: "0" }, text: badge })
]));
});
};
sInp.oninput = renderList;
renderList();
pop.append(sInp, list);
setTimeout(() => sInp.focus(), 20);
});
}
function appendQuickModifierChips(container, mod, onApply) {
const curMod = (mod && typeof mod === "object") ? mod : {};
const keys = Object.keys(curMod);
if (!keys.length) {
container.appendChild(makeTokBtn("tok-mod", "尚未設定屬性", "點擊選擇常用屬性", (a) => openAddModifierAttributePopover(a, curMod, onApply)));
} else {
keys.forEach(mk => {
if (mk === "noLeaveFieldReplace") {
const nlr = window.normalizeNoLeaveRule ? window.normalizeNoLeaveRule(curMod[mk]) : { sourceScope: "self", cause: "bp_destroy", victimTypes: ["Spirit", "Brave"], allowSoulState: true };
const updNlr = (patch) => onApply({ ...curMod, noLeaveFieldReplace: { ...nlr, ...patch } });
const scOpts = [["self", "這張卡"], ["own", "己方所有卡"]];
const caOpts = [["bp_destroy", "BP破壞效果"], ["effect_destroy", "任意效果破壞"], ["battle_destroy", "戰鬥破壞"], ["any_leave", "任意離場"]];
const scTxt = scOpts.find(x => x[0] === nlr.sourceScope)?.[1] || "這張卡";
const caTxt = caOpts.find(x => x[0] === nlr.cause)?.[1] || "BP破壞效果";
const vtTxt = (nlr.victimTypes && nlr.victimTypes.length ? nlr.victimTypes : ["Spirit", "Brave"]).join(" / ");
const wrap = el("span", { className: "bsee-nlr-inline" }, [
"🚫 被",
makeTokBtn("tok-target", scTxt, "切換生效來源（僅這張卡／己方所有卡）", (a) => openSelectPopover(a, "生效來源 (sourceScope)", [["self", "這張卡（含合體 Brave）"], ["own", "己方所有效果"]], nlr.sourceScope, (v) => updNlr({ sourceScope: v }))),
"的",
makeTokBtn("tok-cond", caTxt, "切換觸發離場原因", (a) => openSelectPopover(a, "觸發離場原因 (cause)", [["bp_destroy", "僅限 BP 破壞效果"], ["effect_destroy", "任意效果破壞"], ["battle_destroy", "戰鬥破壞"], ["any_leave", "任意離場"]], nlr.cause, (v) => updNlr({ cause: v }))),
"破壞的",
makeTokBtn("tok-target", vtTxt, "複選受封鎖卡種", (a) => openMultiCheckPopover(a, "受封鎖卡種 (victimTypes)", [["Spirit", "Spirit"], ["Brave", "Brave"], ["Ultimate", "Ultimate"], ["Nexus", "Nexus"]], nlr.victimTypes || ["Spirit", "Brave"], (arr) => updNlr({ victimTypes: arr.length ? arr : ["Spirit"] }))),
"不能留在場上",
makeTokBtn("tok-num", nlr.allowSoulState !== false ? "👻 保留魂狀態" : "🚫 連魂狀態封鎖", "切換是否仍允許契約卡轉為魂狀態（官方規則預設保留）", () => updNlr({ allowSoulState: nlr.allowSoulState === false })),
makeSafeDelBtn("移除「不能留在場上」規則", () => { const nx = { ...curMod }; delete nx[mk]; onApply(nx); }, "✕", "bsee-tok-chip-del")
]);
container.appendChild(wrap);
return;
}
const chip = el("span", { className: "bsee-mod-chip" });
chip.appendChild(el("button", {
type: "button",
className: "bsee-mod-chip-btn",
text: formatSingleModifierLabel(mk, curMod[mk]),
title: `點擊修改「${mk}」數值或條件`,
onclick: (ev) => { ev.stopPropagation(); openSingleModifierValuePopover(ev.currentTarget, mk, curMod, onApply); }
}));
chip.appendChild(el("button", {
type: "button",
className: "bsee-mod-chip-del",
text: "✕",
title: `移除屬性「${mk}」`,
onmousedown: (ev) => { ev.preventDefault(); ev.stopPropagation(); },
onclick: (ev) => {
ev.preventDefault();
ev.stopPropagation();
closeTokPopover();
const nx = { ...curMod };
delete nx[mk];
onApply(nx);
}
}));
container.appendChild(chip);
});
}
container.appendChild(makeTokBtn("tok-add", "＋ 加屬性", "疊加更多常時／Buff 屬性（如不能留在場上、BP破壞+5000）", (a) => openAddModifierAttributePopover(a, curMod, onApply)));
}
function openQuickModifierPopover(anchor, mod, onApply) {
const draft = deepClone(mod || {});
delete draft.ruleFlag;
delete draft.label;
openTokPopover(anchor, "🛡️ 編輯效果屬性（現代化中文選單）", (pop, close) => {
const chipsWrap = el("div", { style: { display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center", minHeight: "30px" } });
const renderChips = () => {
chipsWrap.replaceChildren();
const keys = Object.keys(draft).filter(k => draft[k] !== undefined && draft[k] !== false && k !== "ruleFlag" && k !== "label");
if (!keys.length) {
chipsWrap.appendChild(el("span", { style: { fontSize: "12px", color: "#9ca3af" }, text: "尚未加入屬性，請點下方「＋ 選擇屬性」一鍵加入。" }));
} else {
keys.forEach(mk => {
const lbl = formatSingleModifierLabel(mk, draft[mk]);
chipsWrap.appendChild(el("span", { className: "bsee-tok-chip" }, [
el("button", { type: "button", className: "bsee-tok-chip-btn", text: lbl, onclick: (ev) => {
ev.stopPropagation();
openSingleModifierValuePopover(ev.currentTarget, draft, mk, (nm) => {
Object.keys(draft).forEach(k => delete draft[k]);
Object.assign(draft, nm);
renderChips();
});
} }),
el("button", { type: "button", className: "bsee-tok-chip-del", text: "✕", onclick: (ev) => {
ev.stopPropagation();
delete draft[mk];
renderChips();
} })
]));
});
}
};
renderChips();
pop.append(
chipsWrap,
el("div", { style: { display: "flex", justifyContent: "space-between", gap: "6px", paddingTop: "8px", borderTop: "1px solid rgba(212,177,106,0.25)" } }, [
el("button", { type: "button", className: "bsee-btn", text: "＋ 選擇屬性（110+ 項中文分類）", onclick: (ev) => {
ev.stopPropagation();
openAddModifierAttributePopover(ev.currentTarget, draft, (nm) => {
Object.keys(draft).forEach(k => delete draft[k]);
Object.assign(draft, nm);
renderChips();
});
} }),
el("div", { style: { display: "flex", gap: "6px" } }, [
el("button", { type: "button", className: "bsee-btn", text: "取消", onclick: close }),
el("button", { type: "button", className: "bsee-btn primary", text: "✓ 套用屬性", onclick: () => { close(); onApply(draft); } })
])
])
);
}, { wide: true });
}
function appendNodeToContainer(curChild, newNode) {
if (!curChild || typeof curChild !== "object") return newNode;
if (curChild.type === "SEQ") {
return { ...curChild, nodes: [...(Array.isArray(curChild.nodes) ? curChild.nodes : []), newNode] };
}
return { type: "SEQ", nodes: [curChild, newNode], text: curChild.text || "" };
}
function openQuickInsertActionPopover(anchor, title, onPickNode) {
openTokPopover(anchor, title || "➕ 選擇要插入的動作積木", (pop, close) => {
const quickList = [
["🃏 抽 1 張牌 (MOVE_CARDS)", () => ({ op: "MOVE_CARDS", query: { owner: "self", zones: ["deck"], position: "top", count: 1 }, to: { owner: "self", zone: "hand" }, optional: false, text: "從卡組上抽1張卡牌" })],
["💥 破壞對手 1 張 Spirit (MOVE_CARDS)", () => makeDefaultNode("OP:MOVE_CARDS")],
["💎 增減／移動 Core (MOVE_CORES)", () => makeDefaultNode("OP:MOVE_CORES")],
["⚡ 自己計數值 +1 (MODIFY_COUNTER)", () => makeDefaultNode("OP:MODIFY_COUNTER")],
["🔄 回復／疲勞／轉醒 (SET_CARD_STATE)", () => makeDefaultNode("OP:SET_CARD_STATE")],
["🛡️ 賦予期間效果 (BP+/不可防禦/封鎖等)", () => makeDefaultNode("OP:ADD_MODIFIER")],
["⏳ 插入「這個效果發揮後」派生界線 (DERIVED_BARRIER)", () => makeDefaultNode("CTRL:DERIVED_BARRIER")]
];
const list = el("div", { className: "bsee-tok-pop-list" });
quickList.forEach(([lbl, mk]) => {
list.appendChild(el("button", {
type: "button", className: "bsee-tok-pop-opt", text: lbl,
onclick: () => { close(); onPickNode(mk()); }
}));
});
list.appendChild(el("button", {
type: "button", className: "bsee-tok-pop-opt active", text: "🔍 開啟完整可搜尋積木庫…",
onclick: () => {
close();
window.openActionCommandPalette({ label: title || "插入積木至指定位置", onPick: onPickNode });
}
}));
pop.appendChild(list);
});
}
function makeContainerAppendBtn(containerName, curChild, onSetChild) {
return el("button", {
type: "button",
className: "bsee-tok tok-add",
"data-bsee-container-append": containerName,
text: "＋ 追加步驟",
title: `在此分支（${containerName}）尾端追加下一步（自動轉為 SEQ 多步驟序列）`,
onclick: (ev) => {
ev.stopPropagation();
openQuickInsertActionPopover(ev.currentTarget, `➕ 追加步驟至「${containerName}」`, (newNode) => {
onSetChild(appendNodeToContainer(curChild, newNode));
});
}
});
}
function openPreHookPopover(anchor, node, onReplace, onInsertBefore) {
openTokPopover(anchor, "⤴ 執行前插槽（Pre-Hook）", (pop, close) => {
const list = el("div", { className: "bsee-tok-pop-list" });
const items = [
["❓ 包入前提條件（IF：滿足條件才執行此步）", "wrap_if", () => {
onReplace({ type: "IF", cond: { minCount: 2 }, then: node, text: node.text || "" });
}],
["💰 包入代價支付（PAY_THEN：先支付代價，成功後執行此步）", "wrap_pay", () => {
onReplace({ type: "PAY_THEN", optional: true, cost: makeDefaultNode("OP:MOVE_CARDS"), then: node, text: node.text || "" });
}],
["⏳ 前方插入「此效果發揮後」派生界線 (DERIVED_BARRIER)", "insert_barrier_before", () => {
onInsertBefore(makeDefaultNode("CTRL:DERIVED_BARRIER"));
}],
["⬆️ 在此步之前插入新動作…", "insert_before", () => {
openQuickInsertActionPopover(anchor, "⬆️ 在此步之前插入動作", onInsertBefore);
}]
];
items.forEach(([lbl, key, fn]) => {
list.appendChild(el("button", {
type: "button", className: "bsee-tok-pop-opt", "data-bsee-hook-opt": key, text: lbl,
onclick: () => { close(); fn(); }
}));
});
pop.appendChild(list);
});
}
function openPostHookPopover(anchor, node, onReplace, onInsertAfter) {
openTokPopover(anchor, "⤵ 執行後插槽（Post-Hook）", (pop, close) => {
const list = el("div", { className: "bsee-tok-pop-list" });
const items = [
["✅ 接續「如果這樣做／上步成功時」分支 (IF prevSucceeded)", "post_succeeded", () => {
onInsertAfter({ type: "IF", cond: { prevSucceeded: true }, then: makeDefaultNode("OP:MODIFY_COUNTER"), text: "如果這樣做時" });
}],
["🗑️ 接續「藉此捨棄／送至廢棄區的卡符合條件時」分支 (IF trashedAnyMatch)", "post_trashed_match", () => {
onInsertAfter({ type: "IF", cond: { trashedAnyMatch: { colors: ["綠"], families: ["眷属", "締皇"] } }, then: makeDefaultNode("OP:MOVE_CARDS"), text: "指定卡牌以這個效果送至廢棄區時" });
}],
["💀 接續「藉此消滅對手時」分支 (IF prevVanishedMin ≥ 1)", "post_vanished", () => {
onInsertAfter({ type: "IF", cond: { prevVanishedMin: 1 }, then: makeDefaultNode("OP:MODIFY_COUNTER"), text: "藉此消滅對手時" });
}],
["💥 接續「藉此令 BP 變為 0 時」分支 (IF prevZeroBpTriggered)", "post_zerobp", () => {
onInsertAfter({ type: "IF", cond: { prevZeroBpTriggered: true }, then: makeDefaultNode("OP:MODIFY_COUNTER"), text: "藉此令BP變為0時" });
}],
["⏳ 接續「這個效果發揮後」派生界線 (DERIVED_BARRIER)", "post_barrier", () => {
onInsertAfter(makeDefaultNode("CTRL:DERIVED_BARRIER"));
}],
["⬇️ 在此步之後插入新動作…", "insert_after", () => {
openQuickInsertActionPopover(anchor, "⬇️ 在此步之後插入動作", onInsertAfter);
}],
["🔀 轉為多選一分支 (CHOOSE)", "wrap_choose", () => {
onReplace({ type: "CHOOSE", options: [node, makeDefaultNode("OP:MODIFY_COUNTER")], text: "選擇以下 1 項執行" });
}]
];
items.forEach(([lbl, key, fn]) => {
list.appendChild(el("button", {
type: "button", className: "bsee-tok-pop-opt", "data-bsee-hook-opt": key, text: lbl,
onclick: () => { close(); fn(); }
}));
});
pop.appendChild(list);
});
}
function renderQuickEffectBody(ef, idx, updEf) {
const canvas = el("div", { className: "bsee-sentence-canvas" });
const kind = ef.kind || "TRIGGERED";
const PHASE_OPTS = [
["", "不限階段"], ["START", "開始階段"], ["CORE", "Core階段"],
["DRAW", "抽牌階段"], ["REFRESH", "回復階段"], ["MAIN", "主要階段"],
["ATTACK", "攻擊階段"], ["END", "結束階段"]
];
const makePhaseCapsule = () => {
const phLbl = PHASE_OPTS.find(x => x[0] === (ef.onlyPhase || ""))?.[1] || ef.onlyPhase;
return makeTokBtn(ef.onlyPhase ? "tok-cond" : "tok-add", ef.onlyPhase ? `⏱️ 限${phLbl}` : "＋ 限定階段", "限定此效果僅於特定階段生效 (onlyPhase)", (a) => openSelectPopover(a, "⏱️ 限定階段 (onlyPhase)", PHASE_OPTS, ef.onlyPhase || "", (v) => updEf({ onlyPhase: v || undefined })));
};
const makeUsageLimitCapsule = () => {
const parts = [];
if (ef.oncePerGame) parts.push("整場1次");
if (ef.oncePerPhase) parts.push("每階1次");
if (ef.maxUsesPerTurn != null && Number(ef.maxUsesPerTurn) > 0) parts.push(`每回合${ef.maxUsesPerTurn}次`);
else if (ef.oncePerTurn === "card") parts.push("每回合1次");
else if (ef.oncePerTurn === "name") parts.push("同名每回合1次");
else if (ef.oncePerTurn === "target") parts.push("各卡每回合1次");
if (ef.noStack) parts.push("不可重複");
const lbl = parts.length ? `🔒 ${parts.join("・")}` : "不限次數";
return makeTokBtn(parts.length ? "tok-cond" : "tok-add", lbl, "設定次數上限與不可重複 (oncePerTurn / oncePerGame / maxUsesPerTurn / noStack)", (a) => openTokPopover(a, "🔒 效果次數與重複限制", (pop, close) => {
const optSel = el("select", { className: "bsee-select" }, [
el("option", { value: "", text: "無每回合1次限定" }),
el("option", { value: "card", text: "每回合 1 次（此卡獨立計算）" }),
el("option", { value: "name", text: "每回合 1 次（同名卡共享）" }),
el("option", { value: "target", text: "各卡每回合 1 次（每隻各自獨立 1 次）" })
]);
optSel.value = ef.oncePerTurn || "";
const maxInp = el("input", { className: "bsee-input", type: "number", min: "1", max: "20", value: ef.maxUsesPerTurn ?? "", placeholder: "留空不限（例：2＝每回合最多2次）" });
const opgCb = el("input", { type: "checkbox" }); opgCb.checked = Boolean(ef.oncePerGame);
const oppCb = el("input", { type: "checkbox" }); oppCb.checked = Boolean(ef.oncePerPhase);
const nsCb = el("input", { type: "checkbox" }); nsCb.checked = Boolean(ef.noStack);
pop.append(
makeField("每回合 1 次模式 (oncePerTurn)", optSel),
makeField("每回合最多發動次數 (maxUsesPerTurn)", maxInp),
el("div", { className: "bsee-checks" }, [
el("label", {}, [opgCb, "整場遊戲 1 次 (oncePerGame)"]),
el("label", {}, [oppCb, "每階段 1 次 (oncePerPhase)"]),
el("label", {}, [nsCb, "1× 不可重複 (noStack)"])
]),
el("div", { style: { display: "flex", justifyContent: "space-between", gap: "6px" } }, [
el("button", { type: "button", className: "bsee-btn danger", text: "清空全部限制", onclick: () => {
close();
updEf({ oncePerTurn: undefined, oncePerGame: undefined, oncePerPhase: undefined, maxUsesPerTurn: undefined, noStack: undefined });
} }),
el("button", { type: "button", className: "bsee-btn primary", text: "✓ 套用", onclick: () => {
const patch = {
oncePerTurn: optSel.value || undefined,
oncePerGame: opgCb.checked ? true : undefined,
oncePerPhase: oppCb.checked ? true : undefined,
maxUsesPerTurn: maxInp.value !== "" ? Math.max(1, Number(maxInp.value)) : undefined,
noStack: nsCb.checked ? true : undefined
};
close(); updEf(patch);
} })
])
);
}));
};
const makePriorityCapsule = () => {
const isImm = ef.priority === "immediate";
return makeTokBtn(isImm ? "tok-trig" : "tok-add", isImm ? "⚡ 立即優先 (immediate)" : "＋ 立即優先", "設定「立即／ただちに」優先插隊至同時觸發佇列前端 (priority)", (a) => openSelectPopover(a, "⚡ 同時觸發結算優先度 (priority)", [["normal", "一般時序（回合玩家自選順序）"], ["immediate", "⚡ 立即優先（優先於一般同時觸發）"]], isImm ? "immediate" : "normal", (v) => updEf({ priority: v === "immediate" ? "immediate" : undefined })));
};
const makeQuickFlagChips = () => {
const nodes = [];
const activeDefs = EFFECT_FLAG_DEFS.filter(([fk]) => Boolean(ef[fk]));
const applyFlagArr = (arr) => {
const s = new Set(arr);
const patch = {};
EFFECT_FLAG_DEFS.forEach(([k]) => { patch[k] = s.has(k) ? true : undefined; });
if (!s.has("selfAttackingOnly") && (ef.whileAttacking === true || ef.whileAttacking?.selfOnly)) patch.whileAttacking = undefined;
updEf(patch);
};
activeDefs.forEach(([fk, , sl]) => {
nodes.push(el("span", { className: "bsee-tok-chip is-flag" }, [
el("button", { type: "button", className: "bsee-tok-chip-btn", text: sl, title: "點擊修改觸發／生效限定", onclick: (ev) => {
ev.stopPropagation();
openMultiCheckPopover(ev.currentTarget, "🏷️ 觸發／生效限定（可複選）", EFFECT_FLAG_DEFS.map(([k, l]) => [k, l]), EFFECT_FLAG_DEFS.filter(([k]) => ef[k] || (k === "selfAttackingOnly" && (ef.whileAttacking === true || ef.whileAttacking?.selfOnly))).map(([k]) => k), applyFlagArr);
} }),
el("button", { type: "button", className: "bsee-tok-chip-del", text: "✕", title: `移除限定「${sl}」`, onmousedown: (ev) => { ev.preventDefault(); ev.stopPropagation(); }, onclick: (ev) => {
ev.preventDefault(); ev.stopPropagation(); closeTokPopover();
const patch = { [fk]: undefined };
if (fk === "selfAttackingOnly" && (ef.whileAttacking === true || ef.whileAttacking?.selfOnly)) patch.whileAttacking = undefined;
updEf(patch);
} })
]));
});
const hasWaSelf = Boolean(ef.whileAttacking === true || ef.whileAttacking?.selfOnly);
if (hasWaSelf && !ef.selfAttackingOnly) {
nodes.push(el("span", { className: "bsee-tok-chip is-flag" }, [
el("span", { className: "bsee-tok-chip-btn", text: "⚔️ 自身攻擊時" }),
el("button", { type: "button", className: "bsee-tok-chip-del", text: "✕", title: "移除自身攻擊時限定", onmousedown: (ev) => { ev.preventDefault(); ev.stopPropagation(); }, onclick: (ev) => {
ev.preventDefault(); ev.stopPropagation(); closeTokPopover();
updEf({ whileAttacking: undefined, selfAttackingOnly: undefined });
} })
]));
}
nodes.push(makeTokBtn("tok-add", "＋ 狀態限定", "勾選 OC中／合體中／煌臨中／自身攻擊時／手元區／魂狀態／不可重複等", (a) => openMultiCheckPopover(a, "🏷️ 觸發／生效限定（可複選）", EFFECT_FLAG_DEFS.map(([k, l]) => [k, l]), EFFECT_FLAG_DEFS.filter(([k]) => ef[k] || (k === "selfAttackingOnly" && hasWaSelf)).map(([k]) => k), applyFlagArr)));
return nodes;
};
const makeQuickCondChip = (emptyLabel) => {
if (!ef.condition) {
return makeTokBtn("tok-add", emptyLabel, "新增前提條件", (a) => openQuickCondPopover(a, {}, (nc) => { if (nc) updEf({ condition: nc }); }));
}
return el("span", { className: "bsee-tok-chip" }, [
el("button", { type: "button", className: "bsee-tok-chip-btn", text: `❓ 若 ${summarizeCondShort(ef.condition)}`, title: "點擊修改前提條件", onclick: (ev) => {
ev.stopPropagation();
openQuickCondPopover(ev.currentTarget, ef.condition, (nc) => { updEf({ condition: nc || undefined }); });
} }),
el("button", { type: "button", className: "bsee-tok-chip-del", text: "✕", title: "移除前提條件", onmousedown: (ev) => { ev.preventDefault(); ev.stopPropagation(); }, onclick: (ev) => {
ev.preventDefault(); ev.stopPropagation(); closeTokPopover();
updEf({ condition: undefined });
} })
]);
};
if (kind === "CONTINUOUS") {
const GLOBAL_ONLY_MODS = new Set([
"noEndAttackStep", "noBurst", "noMagic", "noHandUse", "noEffectSummon", "noDeckMill", "noEndTurn",
"lockEnemyCountAt", "burstRequiresPayCost", "burstTaxEnemyTrashToDeck", "blockTaxReturnSpirit",
"coreTaxReserveToTrash", "cardUseTaxLifeToSpace", "magicTaxLifeToReserve", "magicTaxDestroySpirit",
"magicAccelTaxReserveToTrash", "enemyLowCostAttackTax", "maxLifeLossPerAttack", "opponentLifeLocked",
"handImmuneToOppEffects", "suppressEnemyDrawNexus", "immuneLifeLossBelowCost", "lifeGuardExceptCost3to6",
"lifeGuardLowCore", "lifeGuardAttackerQuery", "lifeCannotHitZeroByEffect", "zeroGodSymbols",
"freePlayColors", "lockEnemyCosts", "coreRemoveBonus", "enemyLvCostDelta", "cost5AttackBurnOne",
"sagittNovaClashBurn", "triggerOnBlockEffectsOnAttack", "ignoreWhiteProtection", "unpreventable",
"doubleBlockRequired", "maxOppDeckMillPerTurn", "redirectEnemyCoreGainToSelf", "godCoresProtected", "unpreventableBattleEffects"
]);
const modKeysNow = Object.keys(ef.modifier || {}).filter(k => ef.modifier[k] !== undefined && ef.modifier[k] !== false);
const isSatisfyRedOnly = modKeysNow.includes("satisfyReduction");
const hasCustomTarget = Boolean(ef.targetQuery && !ef.targetQuery.selfOnly && ef.targetQuery.card !== "$self");
const hasExplicitSelfFilter = Boolean(ef.targetQuery && ef.targetQuery.owner === "self" && (ef.targetQuery.nameIncludes?.length || ef.targetQuery.families?.length || ef.targetQuery.colors?.length || ef.targetQuery.types?.length));
const isGlobalRuleMode = !isSatisfyRedOnly && !hasExplicitSelfFilter && modKeysNow.length > 0 && modKeysNow.every(k => GLOBAL_ONLY_MODS.has(k));
const s1 = el("div", { className: "bsee-sent-step is-rule-step", "data-bsee-path": `ef-${idx}-cont` });
const s1Body = el("div", { className: "bsee-sent-step-body" });
const l1 = el("div", { className: "bsee-sent-line" });
l1.append(
"🛡️ 常時",
makeTokBtn("tok-num", `Lv${ef.minLv ?? 1}+`, "修改最低 Lv", (a) => openSelectPopover(a, "最低等級", [["0", "Lv0 (不限)"], ["1", "Lv1+"], ["2", "Lv2+"], ["3", "Lv3+"]], ef.minLv ?? 1, (v) => updEf({ minLv: Number(v) }))),
makeTokBtn(ef.phaseOwner ? "tok-cond" : "tok-add", { "": "＋ 回合歸屬", self: "自己回合", opponent: "對手回合", both: "雙方回合" }[ef.phaseOwner || ""] || "＋ 回合歸屬", "修改常時生效回合歸屬", (a) => openSelectPopover(a, "階段歸屬", [["", "不限回合"], ["self", "自己回合"], ["opponent", "對手回合"], ["both", "雙方回合"]], ef.phaseOwner || "", (v) => updEf({ phaseOwner: v || undefined }))),
makePhaseCapsule(),
...makeQuickFlagChips()
);
if (ef.minHostCores != null) {
l1.appendChild(el("span", { className: "bsee-tok-chip is-flag" }, [
el("button", { type: "button", className: "bsee-tok-chip-btn", text: `🔵 主體Core ≥ ${ef.minHostCores}`, onclick: (ev) => {
ev.stopPropagation();
openTokPopover(ev.currentTarget, "🔵 合體主體 Core 門檻", (pop, close) => {
const inp = el("input", { className: "bsee-input", type: "number", min: "1", max: "20", value: ef.minHostCores });
pop.append(makeField("主體至少需 Core 數", inp), el("button", { type: "button", className: "bsee-btn primary", text: "✓ 套用", onclick: () => { close(); updEf({ minHostCores: Math.max(1, Number(inp.value || 1)) }); } }));
});
} }),
el("button", { type: "button", className: "bsee-tok-chip-del", text: "✕", onclick: () => updEf({ minHostCores: undefined }) })
]));
}
s1Body.appendChild(l1);
const l2 = el("div", { className: "bsee-sent-line" });
const waSummary = summarizeWhileAttackingShort(ef.whileAttacking, ef.selfAttackingOnly);
l2.append("⚔️ 攻擊期間：");
if (waSummary) {
l2.appendChild(el("span", { className: "bsee-tok-chip is-cond", "data-bsee-cont-while-atk": "1" }, [
el("button", {
type: "button", className: "bsee-tok-chip-btn", text: `⚔️ ${waSummary} ▾`,
title: "點擊修改「誰攻擊期間」條件（自身／任意己方／指定系統・卡名・Cost）",
onclick: (ev) => {
ev.stopPropagation();
openWhileAttackingPopover(ev.currentTarget, ef.whileAttacking, ef.selfAttackingOnly, (nextWa) => updEf({ whileAttacking: nextWa, selfAttackingOnly: undefined }));
}
}),
el("button", {
type: "button", className: "bsee-tok-chip-del", text: "✕", title: "移除攻擊期間限定",
onmousedown: (ev) => { ev.preventDefault(); ev.stopPropagation(); },
onclick: (ev) => { ev.preventDefault(); ev.stopPropagation(); closeTokPopover(); updEf({ whileAttacking: undefined, selfAttackingOnly: undefined }); }
})
]));
} else {
const waAddBtn = makeTokBtn("tok-add", "＋ 設誰攻擊期間（如「霊獣/樹魔」攻擊期間）", "設定「某系統／卡名／自身 Spirit 攻擊期間」才生效", (a) => openWhileAttackingPopover(a, ef.whileAttacking, ef.selfAttackingOnly, (nextWa) => updEf({ whileAttacking: nextWa, selfAttackingOnly: undefined })));
waAddBtn.setAttribute("data-bsee-cont-while-atk", "0");
l2.appendChild(waAddBtn);
}
l2.append("｜ ❓ 條件：", makeQuickCondChip("＋ 加前提條件（手元≥5／Count≥8／有指定卡…）"));
s1Body.appendChild(l2);
const l3 = el("div", { className: "bsee-sent-line", "data-bsee-path": `ef-${idx}-mod` });
const openContTargetPicker = (anc) => {
const initQ = ef.targetQuery ? deepClone(ef.targetQuery) : (isSatisfyRedOnly ? { owner: "self", types: ["spirit", "god", "nexus"] } : { selfOnly: true });
openQuickQueryFilterPopover(anc, initQ, (nq) => updEf({ targetQuery: nq }));
};
if (isSatisfyRedOnly) {
const redTargetLbl = (ef.targetQuery && !ef.targetQuery.selfOnly && ef.targetQuery.card !== "$self")
? summarizeQueryShort(ef.targetQuery)
: "點此揀適用卡牌（如「霊獣/樹魔」Spirit/創界神）▾";
l3.append(
"📦 適用召喚／配置卡：",
makeTokBtn(hasCustomTarget ? "tok-target" : "tok-cond", redTargetLbl, "點擊選擇邊啲召喚／配置卡牌享有減輕標誌滿足（內含本卡原文金色膠囊免打日文）", openContTargetPicker),
"➔"
);
} else if (isGlobalRuleMode) {
l3.append("🌐 全場／對手規則：");
} else {
l3.append(
"🎯 影響對象：",
makeTokBtn("tok-target", ef.targetQuery ? summarizeQueryShort(ef.targetQuery) : "這張卡自身", "點擊切換「這張卡自身」或篩選自己／對手指定卡牌", openContTargetPicker),
"賦予"
);
}
appendQuickModifierChips(l3, ef.modifier, (nm) => {
const patch = { modifier: nm };
if (nm?.satisfyReduction && (!ef.targetQuery || ef.targetQuery.selfOnly || ef.targetQuery.card === "$self")) {
patch.targetQuery = { owner: "self", types: ["spirit", "god", "nexus"] };
}
updEf(patch);
});
const IMM_Q_OPTS = [
["spirit", "Spirit 效果"], ["ultimate", "Ultimate 效果"], ["nexus", "Nexus 效果"], ["god", "創界神效果"],
["magic", "Magic 效果"], ["brave", "Brave 效果"], ["burst", "爆裂效果"],
["red", "紅色"], ["purple", "紫色"], ["green", "綠色"], ["white", "白色"], ["yellow", "黃色"], ["blue", "藍色"],
["bp_destroy", "BP破壞"], ["destroy", "破壞"], ["bounce", "彈回"], ["core_move", "移Core"], ["exhaust", "疲勞"]
];
const curImm = ef.modifier?.immunityRule;
if (!curImm && !isGlobalRuleMode && !isSatisfyRedOnly) {
l3.appendChild(makeTokBtn("tok-add", "＋ 設不受效果影響", "加入常駐效果免疫（無視一切／除豁免外／僅指定）", () => {
updEf({ modifier: { ...(ef.modifier || {}), immunityRule: { mode: "all", sources: [] } } });
}));
} else if (curImm) {
const updImm = (patch) => updEf({ modifier: { ...(ef.modifier || {}), immunityRule: { ...curImm, ...patch } } });
const iMap = Object.fromEntries(IMM_Q_OPTS);
l3.appendChild(makeTokBtn("tok-cond", curImm.mode === "all" ? "模式：無視一切" : (curImm.mode === "except" ? "模式：除豁免外全免疫" : "模式：僅免疫指定"), "切換常駐免疫模式", (a) => {
openSelectPopover(a, "常駐免疫模式", [["all", "🛡️ 無視一切對手效果"], ["except", "🛡️ 除豁免項目外，不受對手所有效果影響"], ["only", "🛡️ 僅不受指定來源的對手效果影響"]], curImm.mode || "all", (v) => updImm({ mode: v }));
}));
if (curImm.mode !== "all") {
(curImm.sources || []).forEach(sk => {
l3.appendChild(el("span", { className: "bsee-tok-chip" }, [
el("span", { className: "bsee-tok-chip-btn", text: iMap[sk] || sk }),
el("button", { type: "button", className: "bsee-tok-chip-del", text: "✕", onclick: () => updImm({ sources: curImm.sources.filter(x => x !== sk) }) })
]));
});
l3.appendChild(makeTokBtn("tok-add", curImm.mode === "except" ? "＋ 加豁免" : "＋ 加免疫項", "新增豁免或指定免疫項目", (a) => {
openMultiCheckPopover(a, curImm.mode === "except" ? "新增豁免項目（以下效果仍會生效）" : "新增免疫來源", IMM_Q_OPTS, curImm.sources || [], (arr) => updImm({ sources: arr }));
}));
}
}
if (isGlobalRuleMode) {
l3.appendChild(makeTokBtn("tok-add", "＋ 改指定單卡對象", "若此效果同時需賦予指定場上卡牌 Buff，點此指定對象", openContTargetPicker));
}
s1Body.appendChild(l3);
s1.appendChild(s1Body);
canvas.appendChild(s1);
return canvas;
}
if (kind === "ADVENT_RULE") {
const ADV_TYPE_OPTS = [
["contract_advent", "《契約煌臨》"],
["advent", "《煌臨》"],
["super_advent", "《超煌臨》"],
["super_contract_advent", "《超契約煌臨》"],
["ura_advent", "《裏煌臨》"],
["manifest", "《顯現》（魂Core→廢棄＋對象契約神扣1Core・獨立召喚）"]
];
const ADV_TIMING_OPTS = [
["own_turn", "『自己的回合』"],
["opp_turn", "『對手的回合』"],
["both_turns", "『互相的回合』"],
["own_attack", "『自己的攻擊階段』"],
["opp_attack", "『對手的攻擊階段』"],
["both_attack", "『互相的攻擊階段』"],
["own_main", "『自己的主要階段』"]
];
const ADV_COST_OPTS = [
["pay_soul_to_trash", "標準：支付 [魂Core] 至廢棄區"],
["free_no_cost", "無條件免費（免付魂Core）"],
["pay_soul_any_zone", "無視魂Core位置（已在廢棄區也可）"],
["pay_normal_cores", "改支付一般 Core N 個至廢棄區"],
["pay_soul_and_cores", "支付 [魂Core] ＋ 額外一般 Core N 個"]
];
const ADV_SOUL_OPTS = [
["allow", "👻 允許場上與魂狀態皆可"],
["forbid", "🚫 不可對魂狀態煌臨"],
["only", "👻 僅限對魂狀態契約卡煌臨"]
];
const ADV_ZONES = [["hand", "手牌 (hand)"], ["openhand", "手元區 (openhand)"], ["trash", "廢棄區 (trash)"]];
const normAdvType = ef.adventType === "煌臨" ? "advent" : (ef.adventType || "contract_advent");
const isManifest = normAdvType === "manifest";
const curTiming = ef.timing || "both_attack";
const curCostMode = ef.costMode || (ef.paySoulCore === false ? "free_no_cost" : "pay_soul_to_trash");
const curSsMode = ef.soulStateMode || (ef.allowSoulState ? "allow" : "forbid");
const curFromZones = Array.isArray(ef.fromZones) && ef.fromZones.length ? ef.fromZones : ["hand"];
const minCnt = Number(ef.minCount ?? 0);
const s1 = el("div", { className: "bsee-sent-step is-rule-step", "data-bsee-path": `ef-${idx}-advent` });
const s1Body = el("div", { className: "bsee-sent-step-body" });
const costTokBtn = makeTokBtn("tok-dest", curCostMode === "pay_normal_cores" ? `一般Core×${ef.normalCoreCost ?? 1}` : (curCostMode === "pay_soul_and_cores" ? `魂Core+一般×${ef.normalCoreCost ?? 1}` : (ADV_COST_OPTS.find(x => x[0] === curCostMode)?.[1]?.replace(/^標準：/, "") || curCostMode)), "修改費用支付方式", (a) => openTokPopover(a, isManifest ? "💰 顯現魂Core費用方式" : "💰 煌臨費用支付方式", (pop, close) => {
const cmS = el("select", { className: "bsee-select" });
ADV_COST_OPTS.forEach(([v, l]) => { const o = el("option", { value: v, text: l }); if (curCostMode === v) o.selected = true; cmS.appendChild(o); });
const ncI = el("input", { className: "bsee-input", type: "number", min: "1", max: "20", value: ef.normalCoreCost ?? 1 });
pop.append(
makeField("費用支付方式", cmS),
makeField("額外一般 Core 數（僅一般Core模式用）", ncI),
el("button", { type: "button", className: "bsee-btn primary", text: "✓ 套用", onclick: () => {
const v = cmS.value;
const patch = { costMode: v, paySoulCore: v === "pay_soul_to_trash" || v === "pay_soul_and_cores" };
if (v === "pay_normal_cores" || v === "pay_soul_and_cores") patch.normalCoreCost = Math.max(1, Number(ncI.value || 1));
else patch.normalCoreCost = undefined;
close(); updEf(patch);
} })
);
}));
const l1 = el("div", { className: "bsee-sent-line" });
l1.append(
"✨",
makeTokBtn("tok-trig", ADV_TYPE_OPTS.find(x => x[0] === normAdvType)?.[1]?.replace(/（.*）/, "") || "《煌臨》", "切換煌臨／契約煌臨／超煌臨／顯現類型", (a) => openSelectPopover(a, "✨ 選擇煌臨／顯現種類", ADV_TYPE_OPTS, normAdvType, (v) => {
if (v === "manifest") {
updEf({
adventType: "manifest",
costMode: "pay_soul_to_trash",
paySoulCore: true,
manifestGodCoreCost: ef.manifestGodCoreCost ?? 1,
soulStateMode: "forbid",
allowSoulState: false,
targetQuery: ef.targetQuery || { types: ["god", "nexus"], nameIncludes: [] }
});
} else if (v === "contract_advent" || v === "super_contract_advent") {
const patch = { adventType: v };
if (!ef.soulStateMode && ef.allowSoulState === undefined) { patch.soulStateMode = "allow"; patch.allowSoulState = true; }
updEf(patch);
} else {
updEf({ adventType: v });
}
})),
"時機",
makeTokBtn("tok-cond", ADV_TIMING_OPTS.find(x => x[0] === curTiming)?.[1] || curTiming, "修改可發動時機", (a) => openSelectPopover(a, "⏱️ 可發動時機", ADV_TIMING_OPTS, curTiming, (v) => updEf({ timing: v }))),
makeTokBtn("tok-num", minCnt > 0 ? `C${minCnt}+` : "不限計數", "修改最低計數門檻", (a) => openTokPopover(a, "⚡ 最低計數條件 (C+)", (pop, close) => {
const inp = el("input", { className: "bsee-input", type: "number", min: "0", max: "30", value: minCnt });
pop.append(makeField("需要計數值（0＝不限）", inp), el("button", { type: "button", className: "bsee-btn primary", text: "✓ 套用", onclick: () => { close(); updEf({ minCount: Math.max(0, Number(inp.value || 0)) }); } }));
})),
"來源",
makeTokBtn("tok-target", curFromZones.map(z => ZONE_SHORT_MAP[z] || z).join("/"), "修改可發動來源區（手牌／手元區／廢棄區）", (a) => openMultiCheckPopover(a, "📦 可發動來源區", ADV_ZONES, curFromZones, (arr) => updEf({ fromZones: arr.length ? arr : ["hand"] })))
);
if (!isManifest) {
l1.append(
"費用", costTokBtn,
makeTokBtn(curSsMode === "forbid" ? "tok-add" : "tok-mod", curSsMode === "allow" ? "👻 允許魂狀態" : (curSsMode === "only" ? "👻 僅魂狀態" : "🚫 禁魂狀態"), "設定是否可對魂狀態契約卡煌臨", (a) => openSelectPopover(a, "👻 魂狀態對象判定", ADV_SOUL_OPTS, curSsMode, (v) => updEf({ soulStateMode: v, allowSoulState: v !== "forbid" }))),
makeTokBtn(ef.recoverSoulCoreToSelf ? "tok-mod" : "tok-add", ef.recoverSoulCoreToSelf ? "🔴 煌臨後回收魂Core" : "＋ 回收魂Core", "切換煌臨後從廢棄區回收魂Core至自身", () => updEf({ recoverSoulCoreToSelf: ef.recoverSoulCoreToSelf ? undefined : true }))
);
}
const freeSoulMin = ef.freeSoulAtMinCount != null ? Number(ef.freeSoulAtMinCount) : null;
l1.append(
makeTokBtn(
freeSoulMin != null ? "tok-cond" : "tok-add",
freeSoulMin != null ? `⚡ C≥${freeSoulMin}免魂Core${ef.freeSoulOncePerTurn === "name" ? "(同名1次)" : ""}` : "＋ ⚡ 計數達標免魂Core",
"設定「計數值 ≥ N 時，可視為已將[魂Core]移至廢棄區」（如 BSC50-XV02 C6+免魂Core）",
(a) => openTokPopover(a, "⚡ 計數達標時免支付魂 Core 設定", (pop, close) => {
const cntI = el("input", { className: "bsee-input", type: "number", min: "1", max: "20", value: freeSoulMin ?? 6 });
const optCb = el("input", { type: "checkbox" }); optCb.checked = (ef.freeSoulOncePerTurn || "name") === "name";
pop.append(
makeField("計數值下限（計數 ≥ N 時免付魂Core）", cntI),
el("div", { className: "bsee-checks" }, [el("label", {}, [optCb, "🔒 限〔每回合1次：同名〕"])]),
el("div", { style: { display: "flex", justifyContent: "space-between", gap: "6px" } }, [
el("button", { type: "button", className: "bsee-btn danger", text: "取消免魂Core", onclick: () => { close(); updEf({ freeSoulAtMinCount: undefined, freeSoulOncePerTurn: undefined }); } }),
el("button", { type: "button", className: "bsee-btn primary", text: "✓ 套用", onclick: () => { close(); updEf({ freeSoulAtMinCount: Math.max(1, Number(cntI.value || 6)), freeSoulOncePerTurn: optCb.checked ? "name" : undefined }); } })
])
);
})
)
);
s1Body.appendChild(l1);
const l2 = el("div", { className: "bsee-sent-line", "data-bsee-path": `ef-${idx}-tq` });
if (!isManifest) {
const tq = ef.targetQuery || { types: ["spirit"] };
const tqTypes = Array.isArray(tq.types) && tq.types.length ? tq.types : ["spirit"];
l2.append(
"🎯 煌臨對象：",
makeTokBtn("tok-target", tqTypes.map(t => TYPE_SHORT_MAP[t] || t).join(" / "), "修改對象種類 (Spirit / Ultimate / Brave)", (a) => openMultiCheckPopover(a, "對象種類", [["spirit", "Spirit"], ["ultimate", "Ultimate"], ["brave", "Brave"], ["nexus", "Nexus"]], tqTypes, (arr) => updEf({ targetQuery: { ...tq, types: arr.length ? arr : ["spirit"] } }))),
makeTokBtn("tok-target", summarizeQueryShort(tq), "修改對象系統／顏色／Cost／狀態條件", (a) => openQuickQueryFilterPopover(a, tq, (nq) => updEf({ targetQuery: nq }))),
makeQuickCondChip("＋ 煌臨前提條件")
);
s1Body.appendChild(l2);
} else {
const mtq = ef.targetQuery || { types: ["god", "nexus"] };
const mtqTypes = Array.isArray(mtq.types) && mtq.types.length ? mtq.types : ["god", "nexus"];
const mtqSum = summarizeQueryShort(mtq);
const curGodCost = curCostMode === "free_no_cost" ? 0 : Math.max(0, Number(ef.manifestGodCoreCost ?? 1));
l2.append(
"🎯 顯現對象：",
makeTokBtn("tok-target", mtqTypes.map(t => TYPE_SHORT_MAP[t] || t).join(" / "), "修改顯現對象種類（通常為創界神 / Nexus）", (a) => openMultiCheckPopover(a, "顯現對象種類", [["god", "創界神Nexus"], ["nexus", "Nexus"], ["spirit", "Spirit"]], mtqTypes, (arr) => updEf({ targetQuery: { ...mtq, types: arr.length ? arr : ["god", "nexus"] } }))),
makeTokBtn("tok-target", mtqSum || "點此選對象契約神", "點擊設定顯現對象契約神卡名／系統／最低Core數（內含本卡原文金色膠囊免打日文）", (a) => openQuickQueryFilterPopover(a, mtq, (nq) => updEf({ targetQuery: nq }))),
"｜ 代價：",
costTokBtn,
makeTokBtn("tok-num", curGodCost > 0 ? `＋ 對象扣 ${curGodCost} Cost` : "＋ 對象免扣 Core", "設定從對象契約神上移至廢棄區的普通 Core 數（標準為 1 Cost）", (a) => openSelectPopover(a, "💎 從對象契約神上支付 Cost 數", [["1", "1 Cost（標準顯現）"], ["2", "2 Cost"], ["3", "3 Cost"], ["0", "0 Cost（免從對象扣 Core）"]], String(curGodCost), (v) => updEf({ manifestGodCoreCost: Number(v) })))
);
s1Body.appendChild(l2);
const l2b = el("div", { className: "bsee-sent-line" });
l2b.append("❓ 顯現前提：", makeQuickCondChip("＋ 新增顯現場面條件"));
s1Body.appendChild(l2b);
s1Body.appendChild(el("div", {
className: "bsee-manifest-note",
style: { fontSize: "11px", color: "#93c5fd", padding: "5px 8px", marginTop: "2px", borderLeft: "2px solid rgba(96,165,250,0.65)", background: "rgba(15,23,42,0.45)", borderRadius: "2px", lineHeight: "1.5" },
text: "📘 官方《顯現》結算：魂Core→廢棄 ＋ 契約神扣普通Core→廢棄 ＋ 獨立召喚上場（不重疊）並從預備區／場上補齊 Lv1 Core；同時觸發「顯現時」＋「召喚時」（視為以效果召喚）＋《真・神託》及對手召喚時爆裂，亦受「封鎖效果召喚」限制。"
}));
}
s1.appendChild(s1Body);
canvas.appendChild(s1);
const s2 = el("div", { className: "bsee-sent-step is-ctrl-step", "data-bsee-path": `ef-${idx}-alt` });
const s2Body = el("div", { className: "bsee-sent-step-body" });
const l3 = el("div", { className: "bsee-sent-line" });
const verbName = isManifest ? "顯現" : "煌臨";
if (ef.altCondition) {
const ov = ef.altOverride || { freeCost: true };
const ovSummary = [
ov.freeCost ? (isManifest ? "🆓 免魂Core（視為魂Core已放廢棄）" : "🆓 免費煌臨") : "",
ov.anyTiming ? "⏱️ 無視時機" : "",
ov.ignoreMinCount ? "無視C門檻" : "",
!isManifest && ov.recoverSoulCoreToSelf ? "🔴 回收魂Core" : "",
Array.isArray(ov.extraFromZones) && ov.extraFromZones.length ? `＋自${ov.extraFromZones.map(z => ZONE_SHORT_MAP[z] || z).join("/")}${verbName}` : ""
].filter(Boolean).join("・") || "點此設定放寬項目";
l3.append(
"⚡ 滿足條件",
makeTokBtn("tok-cond", `❓ ${summarizeCondShort(ef.altCondition)}`, `修改條件放寬${verbName}前提`, (a) => openQuickCondPopover(a, ef.altCondition, (nc) => {
if (nc && Object.keys(nc).length) updEf({ altCondition: nc });
else updEf({ altCondition: undefined, altOverride: undefined });
})),
"時 ➔",
makeTokBtn("tok-dest", ovSummary, `修改條件達成時的${verbName}放寬項目`, (a) => openTokPopover(a, `⚡ 條件放寬${verbName}規則`, (pop, close) => {
const draftOv = deepClone(ov);
const ch = el("div", { className: "bsee-checks" });
const ovOpts = isManifest
? [
["freeCost", "🆓 視為已將 [魂Core] 放置到廢棄區（免魂Core顯現）"],
["anyTiming", "⏱️ 無視時機限制"],
["ignoreMinCount", "無視基礎計數門檻 (C+)"]
]
: [
["freeCost", "🆓 免支付魂Core與一切費用（免費煌臨）"],
["anyTiming", "⏱️ 無視時機限制"],
["ignoreMinCount", "無視基礎計數門檻 (C+)"],
["recoverSoulCoreToSelf", "🔴 煌臨後回收魂Core至本卡"]
];
ovOpts.forEach(([k, l]) => {
const cb = el("input", { type: "checkbox" }); cb.checked = Boolean(draftOv[k]);
cb.onchange = () => { if (cb.checked) draftOv[k] = true; else delete draftOv[k]; };
ch.appendChild(el("label", {}, [cb, l]));
});
const extSet = new Set(Array.isArray(draftOv.extraFromZones) ? draftOv.extraFromZones : []);
[["openhand", `條件達成時可從「手元區」${verbName}`], ["trash", `條件達成時可從「廢棄區」${verbName}`]].forEach(([zk, zl]) => {
const cb = el("input", { type: "checkbox" }); cb.checked = extSet.has(zk);
cb.onchange = () => { if (cb.checked) extSet.add(zk); else extSet.delete(zk); };
ch.appendChild(el("label", {}, [cb, zl]));
});
pop.append(ch, el("button", { type: "button", className: "bsee-btn primary", text: "✓ 套用", onclick: () => {
if (extSet.size) draftOv.extraFromZones = [...extSet]; else delete draftOv.extraFromZones;
close(); updEf({ altOverride: draftOv });
} }));
})),
makeSafeDelBtn(`移除條件放寬${verbName}規則`, () => updEf({ altCondition: undefined, altOverride: undefined }), "✕", "bsee-btn danger")
);
} else {
l3.append(
makeTokBtn(
"tok-add",
isManifest ? "＋ 新增條件免魂Core／擴大來源顯現規則" : "＋ 新增條件免費／替代煌臨規則",
isManifest ? "滿足條件時（如 C≥6）視為已將魂Core放廢棄區，或開放從手元／廢棄區顯現" : "滿足特定條件時免費煌臨、無視時機或擴充手元/廢棄區來源",
() => updEf({ altCondition: { minCount: 6 }, altOverride: { freeCost: true } })
)
);
}
s2Body.appendChild(l3);
s2.appendChild(s2Body);
canvas.appendChild(s2);
return canvas;
}
if (kind === "MIRAGE_RULE") {
const MIR_GEMS = ["紅", "紫", "綠", "白", "黃", "藍", "究", "神", "全"];
const MIR_ZONES = [["hand", "手牌 (hand)"], ["openhand", "手元區 (openhand)"], ["trash", "廢棄區 (trash)"]];
const curCost = Math.max(0, Number(ef.mirageCost ?? 2));
const curRed = String(ef.mirageReduction || "").trim();
const curZones = Array.isArray(ef.allowFromZones) && ef.allowFromZones.length ? ef.allowFromZones : ["hand"];
const curDisc = Math.max(0, Number(ef.costDiscountAmount ?? 0));
const s1 = el("div", { className: "bsee-sent-step is-rule-step", "data-bsee-path": `ef-${idx}-mirage` });
const s1Body = el("div", { className: "bsee-sent-step-body" });
const l1 = el("div", { className: "bsee-sent-line" });
l1.append(
"🌌 【幻境】設置費用",
makeTokBtn("tok-num", `Cost ${curCost}`, "修改幻境設置費用（下限 0）", (a) => openTokPopover(a, "🌌 幻境基礎 Cost (mirageCost)", (pop, close) => {
const inp = el("input", { className: "bsee-input", type: "number", min: "0", max: "99", value: curCost });
pop.append(makeField("設置 Cost（最小 0）", inp), el("button", { type: "button", className: "bsee-btn primary", text: "✓ 套用", onclick: () => { close(); updEf({ mirageCost: Math.max(0, Number(inp.value || 0)) }); } }));
})),
"輕減",
makeTokBtn("tok-mod", curRed ? `(${curRed})` : "(無輕減)", "修改幻境輕減顏色標誌", (a) => openTokPopover(a, "🎨 幻境輕減顏色 (mirageReduction)", (pop, close) => {
const inp = el("input", { className: "bsee-input", value: curRed, placeholder: "例：白1 紫1 或 紅2" });
const parseRed = (str) => {
const c = {};
for (const tk of String(str || "").trim().split(/\s+/)) {
const m = tk.match(/^([紅紫綠白黃藍究神全])(\d+)$/);
if (m) c[m[1]] = (c[m[1]] || 0) + Number(m[2]);
}
return c;
};
const fmtRed = (c) => MIR_GEMS.filter(k => c[k] > 0).map(k => `${k}${c[k]}`).join(" ");
const gemRow = el("div", { className: "bsee-chip-row" });
MIR_GEMS.forEach(col => {
gemRow.appendChild(el("button", {
type: "button", className: "bsee-tag-chip", text: `+${col}`,
onclick: () => { const c = parseRed(inp.value); c[col] = (c[col] || 0) + 1; inp.value = fmtRed(c); }
}));
});
pop.append(
makeField("輕減標誌字串", inp),
gemRow,
el("div", { style: { display: "flex", justifyContent: "space-between", gap: "6px" } }, [
el("button", { type: "button", className: "bsee-btn danger", text: "清空輕減", onclick: () => { close(); updEf({ mirageReduction: "" }); } }),
el("button", { type: "button", className: "bsee-btn primary", text: "✓ 套用", onclick: () => { close(); updEf({ mirageReduction: inp.value.trim() }); } })
])
);
})),
"，可自",
makeTokBtn("tok-target", curZones.map(z => ZONE_SHORT_MAP[z] || z).join(" / "), "修改可設置幻境的來源區", (a) => openMultiCheckPopover(a, "📦 可設置幻境來源區 (allowFromZones)", MIR_ZONES, curZones, (arr) => updEf({ allowFromZones: arr.length ? arr : ["hand"] }))),
"設置（替換舊幻境時原幻境回手牌）"
);
s1Body.appendChild(l1);
const l2 = el("div", { className: "bsee-sent-line", "data-bsee-path": `ef-${idx}-freeset` });
if (ef.freeSetCondition) {
l2.append(
el("span", { className: "bsee-tok-chip" }, [
el("button", { type: "button", className: "bsee-tok-chip-btn", text: `🆓 若 ${summarizeCondShort(ef.freeSetCondition)} ➔ 免費設置`, title: "修改免費設置條件", onclick: (ev) => {
ev.stopPropagation();
openQuickCondPopover(ev.currentTarget, ef.freeSetCondition, (nc) => updEf({ freeSetCondition: nc || undefined }));
} }),
el("button", { type: "button", className: "bsee-tok-chip-del", text: "✕", title: "移除免費設置條件", onclick: (ev) => { ev.stopPropagation(); closeTokPopover(); updEf({ freeSetCondition: undefined }); } })
])
);
} else {
l2.append(makeTokBtn("tok-add", "＋ 條件免費設置 (freeSetCondition)", "滿足條件時不支付 Cost 設置幻境", (a) => openQuickCondPopover(a, { minCount: 2 }, (nc) => { if (nc) updEf({ freeSetCondition: nc }); })));
}
if (ef.costDiscountCondition || curDisc > 0) {
l2.append(
"💎 若",
makeTokBtn("tok-cond", ef.costDiscountCondition ? summarizeCondShort(ef.costDiscountCondition) : "無條件", "修改幻境減費條件 (costDiscountCondition)", (a) => openQuickCondPopover(a, ef.costDiscountCondition || {}, (nc) => updEf({ costDiscountCondition: nc || undefined }))),
"➔ 設置",
makeTokBtn("tok-num", `Cost -${curDisc}`, "修改幻境減費額度 (costDiscountAmount)", (a) => openTokPopover(a, "💎 幻境設置減費額度", (pop, close) => {
const inp = el("input", { className: "bsee-input", type: "number", min: "0", max: "20", value: curDisc });
pop.append(makeField("減少 Cost 數值", inp), el("button", { type: "button", className: "bsee-btn primary", text: "✓ 套用", onclick: () => { close(); updEf({ costDiscountAmount: Math.max(0, Number(inp.value || 0)) }); } }));
})),
makeSafeDelBtn("移除條件減費設定", () => updEf({ costDiscountCondition: undefined, costDiscountAmount: 0 }), "✕", "bsee-btn danger")
);
} else {
l2.append(makeTokBtn("tok-add", "＋ 條件減費設置 (costDiscount)", "滿足條件時降低幻境設置 Cost", () => updEf({ costDiscountCondition: { minCount: 1 }, costDiscountAmount: 1 })));
}
s1Body.appendChild(l2);
s1.appendChild(s1Body);
canvas.appendChild(s1);
return canvas;
}
const topLine = el("div", { className: "bsee-sent-line", "data-bsee-path": `ef-${idx}-events` });
const evList = kind === "TRIGGERED" ? (Array.isArray(ef.events) ? ef.events : []) : (ef.event ? [ef.event] : []);
const evLabel = evList.length ? evList.map(e => EVENT_SHORT_MAP[e] || e).join(" / ") : "選擇觸發時機";
const poLbl = { "": "雙方/不限回合", self: "自己回合", opponent: "對手回合", both: "雙方回合" }[ef.phaseOwner || ""] || "不限回合";
topLine.append(
"當",
makeTokBtn("tok-trig", `⚡ ${evLabel}`, "修改觸發時機", (a) => {
if (kind === "TRIGGERED") {
openMultiCheckPopover(a, "⚡ 選擇觸發時機（可複選）", EVENT_OPTIONS, evList, (arr) => {
const nextEvs = arr.length ? arr : ["AFTER_SUMMON"];
const patch = { events: nextEvs };
if (nextEvs.includes("ON_BURST") && !ef.burstCondition) patch.burstCondition = "LIFE_REDUCED";
updEf(patch);
});
} else {
const opts = kind === "REPLACEMENT" ? REPLACE_EVENTS : INTERRUPT_EVENTS;
openSelectPopover(a, "選擇攔截／替換事件", opts, ef.event || opts[0][0], (v) => updEf({ event: v }));
}
}),
"（Lv",
makeTokBtn("tok-num", `${ef.minLv ?? 1}+`, "修改最低等級", (a) => openSelectPopover(a, "最低等級", [["0", "Lv0 (不限)"], ["1", "Lv1+"], ["2", "Lv2+"], ["3", "Lv3+"]], ef.minLv ?? 1, (v) => updEf({ minLv: Number(v) }))),
makeTokBtn("tok-cond", poLbl, "修改回合歸屬 (phaseOwner)", (a) => openSelectPopover(a, "階段歸屬 (phaseOwner)", [["", "不限回合"], ["self", "自己回合"], ["opponent", "對手回合"], ["both", "雙方回合"]], ef.phaseOwner || "", (v) => updEf({ phaseOwner: v || undefined }))),
makePhaseCapsule(),
makeUsageLimitCapsule(),
makePriorityCapsule(),
...makeQuickFlagChips(),
"）"
);
topLine.append(makeQuickCondChip("＋ 加前提條件"));
canvas.appendChild(topLine);
const metaCapsules = [];
const hasBurstEv = kind === "TRIGGERED" && (evList.includes("ON_BURST") || Boolean(ef.burstCondition) || (Array.isArray(ef.burstConditions) && ef.burstConditions.length > 0));
if (hasBurstEv) {
const curBCs = [...new Set([...(ef.burstCondition ? [ef.burstCondition] : []), ...(Array.isArray(ef.burstConditions) ? ef.burstConditions : [])])];
const bcLbl = curBCs.length
? curBCs.map(k => (BURST_CONDITION_OPTIONS.find(x => x[0] === k)?.[1] || k).replace(/\s*\([^)]+\)$/, "")).join(" / ")
: "請選擇爆裂發動條件";
metaCapsules.push(
el("span", { style: { fontSize: "11.5px", fontWeight: "800", color: "#fde047" }, text: "💥 爆裂條件：" }),
makeTokBtn("tok-trig", bcLbl, "設定爆裂發動條件 (burstCondition / burstConditions，嚴格區分召喚／煌臨)", (a) => openMultiCheckPopover(a, "💥 爆裂發動條件（可複選）", BURST_CONDITION_OPTIONS, curBCs, (arr) => {
if (arr.length === 1) updEf({ burstCondition: arr[0], burstConditions: undefined });
else if (arr.length > 1) updEf({ burstCondition: arr[0], burstConditions: arr });
else updEf({ burstCondition: undefined, burstConditions: undefined });
}))
);
}
const hasAllyCtx = evList.some(e => e.startsWith("AFTER_ALLY_")) || Boolean(ef.allyFilterFamily || ef.allyFilterName || ef.allyFilterType || ef.allyFilterColor || ef.allyFilterPureColor || ef.allyMinCost != null || ef.allyMinBaseCost != null || ef.allyExcludeSelf);
if (hasAllyCtx) {
const allyParts = [
ef.allyFilterFamily?.length ? `系統「${[].concat(ef.allyFilterFamily).join("/")}」` : "",
ef.allyFilterName?.length ? `名含「${[].concat(ef.allyFilterName).join("/")}」` : "",
ef.allyFilterType?.length ? `種類:${[].concat(ef.allyFilterType).map(t => TYPE_SHORT_MAP[t] || t).join("/")}` : "",
ef.allyFilterPureColor ? `純${ef.allyFilterPureColor}色` : "",
ef.allyFilterColor?.length ? `${[].concat(ef.allyFilterColor).join("/")}色` : "",
ef.allyMinCost != null ? `Cost≥${ef.allyMinCost}` : "",
ef.allyMinBaseCost != null ? `原Cost≥${ef.allyMinBaseCost}` : "",
ef.allyExcludeSelf ? "排除自身" : ""
].filter(Boolean);
metaCapsules.push(
el("span", { style: { fontSize: "11.5px", fontWeight: "800", color: "#93c5fd" }, text: "👥 己方聯動對象：" }),
makeTokBtn(allyParts.length ? "tok-target" : "tok-add", allyParts.length ? allyParts.join("・") : "＋ 設己方聯動過濾 (allyFilter)", "設定己方觸發來源系統／卡名／種類／顏色／Cost／原本Cost／排除自身", (a) => openTokPopover(a, "👥 己方聯動來源過濾 (allyFilter*)", (pop, close) => {
const g = el("div", { className: "bsee-grid", style: { gridTemplateColumns: "1fr 1fr" } });
const fI = el("input", { className: "bsee-input", value: arrToCsv(ef.allyFilterFamily), placeholder: "例: 仮面, 光導" });
const nI = el("input", { className: "bsee-input", value: arrToCsv(ef.allyFilterName), placeholder: "例: 電王" });
const tI = el("input", { className: "bsee-input", value: arrToCsv(ef.allyFilterType), placeholder: "spirit, nexus, brave" });
const cI = el("input", { className: "bsee-input", value: arrToCsv(ef.allyFilterColor), placeholder: "紅, 紫, 白" });
const pcS = el("select", { className: "bsee-select" }, [el("option", { value: "", text: "不限純色" }), ...COLORS_LIST.map(c => el("option", { value: c, text: `純${c}色` }))]);
pcS.value = ef.allyFilterPureColor || "";
const mcI = el("input", { className: "bsee-input", type: "number", min: "0", max: "30", value: ef.allyMinCost ?? "", placeholder: "含合體 Cost" });
const mbcI = el("input", { className: "bsee-input", type: "number", min: "0", max: "30", value: ef.allyMinBaseCost ?? "", placeholder: "原本 Cost（無視Brave）" });
const exCb = el("input", { type: "checkbox" }); exCb.checked = Boolean(ef.allyExcludeSelf);
g.append(
makeField("系統 (allyFilterFamily)", fI),
makeField("卡名包含 (allyFilterName)", nI),
makeField("種類 (allyFilterType)", tI),
makeField("顏色 (allyFilterColor)", cI),
makeField("限定純色 (allyFilterPureColor)", pcS),
makeField("最低 Cost (allyMinCost)", mcI),
makeField("原本最低 Cost (allyMinBaseCost)", mbcI)
);
pop.append(
g,
el("div", { className: "bsee-checks" }, [el("label", {}, [exCb, "排除這張卡自身 (allyExcludeSelf)"])]),
el("div", { style: { display: "flex", justifyContent: "space-between", gap: "6px" } }, [
el("button", { type: "button", className: "bsee-btn danger", text: "清空過濾", onclick: () => {
close();
updEf({ allyFilterFamily: undefined, allyFilterName: undefined, allyFilterType: undefined, allyFilterColor: undefined, allyFilterPureColor: undefined, allyMinCost: undefined, allyMinBaseCost: undefined, allyExcludeSelf: undefined });
} }),
el("button", { type: "button", className: "bsee-btn primary", text: "✓ 套用", onclick: () => {
const fa = csvToArr(fI.value), na = csvToArr(nI.value), ta = csvToArr(tI.value), ca = csvToArr(cI.value);
close();
updEf({
allyFilterFamily: fa.length ? fa : undefined,
allyFilterName: na.length ? na : undefined,
allyFilterType: ta.length ? ta : undefined,
allyFilterColor: ca.length ? ca : undefined,
allyFilterPureColor: pcS.value || undefined,
allyMinCost: mcI.value !== "" ? Number(mcI.value) : undefined,
allyMinBaseCost: mbcI.value !== "" ? Number(mbcI.value) : undefined,
allyExcludeSelf: exCb.checked ? true : undefined
});
} })
])
);
}))
);
}
const SRC_TYPE_OPTS = [["god", "創界神"], ["spirit", "Spirit"], ["ultimate", "Ultimate"], ["nexus", "Nexus"], ["brave", "Brave"], ["magic", "Magic"]];
const hasMillCtx = evList.includes("ON_MILLED_FROM_DECK") || Boolean(ef.milledBy || ef.milledByColor || ef.milledByName || ef.milledByType);
if (hasMillCtx) {
const MB_OPTS = [["opponent", "對手效果破棄"], ["self", "自己效果破棄"], ["self_oracle", "自己《神託》移至廢棄區"], ["any", "雙方效果皆可"]];
const curMb = ef.milledBy || "opponent";
const curMtArr = (Array.isArray(ef.milledByType) ? ef.milledByType : (ef.milledByType ? [ef.milledByType] : [])).filter(Boolean);
const mtLbl = curMtArr.map(t => TYPE_SHORT_MAP[t] || t).join("/");
const mbTxt = [
MB_OPTS.find(x => x[0] === curMb)?.[1] || curMb,
ef.milledByColor ? `${ef.milledByColor}色效果` : "",
mtLbl ? `${mtLbl}效果` : "",
ef.milledByName ? `名含「${ef.milledByName}」` : ""
].filter(Boolean).join("・");
metaCapsules.push(
el("span", { style: { fontSize: "11.5px", fontWeight: "800", color: "#fca5a5" }, text: "♻️ 磨牌來源：" }),
makeTokBtn("tok-cond", mbTxt, "設定從卡組捨棄／破棄觸發來源 (milledBy / milledByType / milledByColor / milledByName)", (a) => openTokPopover(a, "♻️ 磨牌觸發來源設定", (pop, close) => {
const mbS = el("select", { className: "bsee-select" });
MB_OPTS.forEach(([v, l]) => { const o = el("option", { value: v, text: `${l} (${v})` }); if (curMb === v) o.selected = true; mbS.appendChild(o); });
const mtSet = new Set(curMtArr);
const mtWrap = el("div", { className: "bsee-checks" });
SRC_TYPE_OPTS.forEach(([tk, tl]) => {
const cb = el("input", { type: "checkbox" }); cb.checked = mtSet.has(tk);
cb.onchange = () => { if (cb.checked) mtSet.add(tk); else mtSet.delete(tk); };
mtWrap.appendChild(el("label", {}, [cb, tl]));
});
const mcS = el("select", { className: "bsee-select" }, [el("option", { value: "", text: "不限來源顏色" }), ...COLORS_LIST.map(c => el("option", { value: c, text: `${c}色` }))]);
mcS.value = ef.milledByColor || "";
const mnI = el("input", { className: "bsee-input", value: ef.milledByName || "", placeholder: "例：ヘルメス（留空不限）" });
pop.append(
makeField("捨棄卡組來源 (milledBy)", mbS),
makeField("來源卡種限定（全不勾＝不限）(milledByType)", mtWrap),
makeField("來源效果顏色 (milledByColor)", mcS),
makeField("來源卡名包含 (milledByName)", mnI),
el("button", { type: "button", className: "bsee-btn primary", text: "✓ 套用", onclick: () => {
const nextMt = [...mtSet];
close();
updEf({ milledBy: mbS.value, milledByType: nextMt.length ? nextMt : undefined, milledByColor: mcS.value || undefined, milledByName: mnI.value.trim() || undefined });
} })
);
}))
);
}
const hasRevCtx = evList.includes("ON_REVEALED_FROM_DECK") || Boolean(ef.revealedBy || ef.revealedByColor || ef.revealedByName || ef.revealedByType || ef.revealDest);
if (hasRevCtx) {
const RB_OPTS = [["self", "自己效果公開"], ["opponent", "對手效果公開"], ["any", "雙方效果皆可"]];
const RD_OPTS = [["hand", "加入手牌"], ["openhand", "放置手元區"], ["field", "免費召喚"], ["deploy", "免費配置"]];
const curRb = ef.revealedBy || "self";
const curRd = ef.revealDest || "hand";
const curRtArr = (Array.isArray(ef.revealedByType) ? ef.revealedByType : (ef.revealedByType ? [ef.revealedByType] : [])).filter(Boolean);
const rtLbl = curRtArr.map(t => TYPE_SHORT_MAP[t] || t).join("/");
const rbTxt = [
RB_OPTS.find(x => x[0] === curRb)?.[1] || curRb,
ef.revealedByColor ? `${ef.revealedByColor}色效果` : "",
rtLbl ? `${rtLbl}效果` : "",
ef.revealedByName ? `名含「${ef.revealedByName}」` : "",
`➔ ${RD_OPTS.find(x => x[0] === curRd)?.[1] || curRd}`
].filter(Boolean).join("・");
metaCapsules.push(
el("span", { style: { fontSize: "11.5px", fontWeight: "800", color: "#6ee7b7" }, text: "🔍 公開來源：" }),
makeTokBtn("tok-dest", rbTxt, "設定從卡組公開觸發來源與去向 (revealedBy / revealedByType / revealedByColor / revealedByName / revealDest)", (a) => openTokPopover(a, "🔍 卡組公開觸發來源設定", (pop, close) => {
const rbS = el("select", { className: "bsee-select" });
RB_OPTS.forEach(([v, l]) => { const o = el("option", { value: v, text: `${l} (${v})` }); if (curRb === v) o.selected = true; rbS.appendChild(o); });
const rtSet = new Set(curRtArr);
const rtWrap = el("div", { className: "bsee-checks" });
SRC_TYPE_OPTS.forEach(([tk, tl]) => {
const cb = el("input", { type: "checkbox" }); cb.checked = rtSet.has(tk);
cb.onchange = () => { if (cb.checked) rtSet.add(tk); else rtSet.delete(tk); };
rtWrap.appendChild(el("label", {}, [cb, tl]));
});
const rcS = el("select", { className: "bsee-select" }, [el("option", { value: "", text: "不限來源顏色" }), ...COLORS_LIST.map(c => el("option", { value: c, text: `${c}色` }))]);
rcS.value = ef.revealedByColor || "";
const rnI = el("input", { className: "bsee-input", value: ef.revealedByName || "", placeholder: "例：白銀（留空不限）" });
const rdS = el("select", { className: "bsee-select" });
RD_OPTS.forEach(([v, l]) => { const o = el("option", { value: v, text: `${l} (${v})` }); if (curRd === v) o.selected = true; rdS.appendChild(o); });
pop.append(
makeField("公開來源玩家 (revealedBy)", rbS),
makeField("來源卡種限定（全不勾＝不限）(revealedByType)", rtWrap),
makeField("來源效果顏色 (revealedByColor)", rcS),
makeField("來源卡名包含 (revealedByName)", rnI),
makeField("公開後去向 (revealDest)", rdS),
el("button", { type: "button", className: "bsee-btn primary", text: "✓ 套用", onclick: () => {
const nextRt = [...rtSet];
close();
updEf({ revealedBy: rbS.value, revealedByType: nextRt.length ? nextRt : undefined, revealedByColor: rcS.value || undefined, revealedByName: rnI.value.trim() || undefined, revealDest: rdS.value });
} })
);
}))
);
}
if (metaCapsules.length) {
canvas.appendChild(el("div", { className: "bsee-header-meta-row" }, metaCapsules));
}
return canvas;
}
const PB_OWNER_OPTS = [
["opponent", "對手"],
["self", "自己"],
["any", "雙方"]
];
const PB_OWNER_LBL = { opponent: "對手", self: "自己", any: "雙方", card_owner: "原本持有者" };
const PB_DEST_OPTS = [
["openhand", "手元區"],
["trash", "廢棄區"],
["hand", "手牌"],
["deck_bottom", "卡組底"],
["deck_top", "卡組頂"],
["field", "場上（召喚/配置）"],
["exclude", "除外區"],
["burst", "爆裂區"]
];
const PB_TYPE_OPTS = [
["spirit", "Spirit"],
["ultimate", "Ultimate"],
["spirit,ultimate", "Spirit/Ultimate"],
["nexus", "Nexus"],
["god", "創界神Nexus"],
["brave", "Brave"],
["magic", "Magic"],
["", "任意卡牌"]
];
const PB_SCOPE_OPTS = [
["battle", "這次戰鬥期間"],
["turn", "這個回合期間"],
["until_next_own_end", "直到下個自己結束階段"],
["until_opp_next_main_end", "直至下一個對手主要階段完結"],
["permanent", "這場對戰常駐"]
];
const PB_SCOPE_LBL = { battle: "這次戰鬥期間", turn: "這個回合期間", until_next_own_end: "直到下個自己結束階段", until_opp_next_main_end: "直至下一個對手主要階段完結", next_turn: "直到下個自己結束階段", permanent: "常駐", event: "此次事件" };
const PB_PROP_OPTS = [
["cost", "相同 Cost 數值"],
["color", "相同屬性顏色"],
["family", "相同系統"]
];
const PB_COLOR_OPTS = [
["", "不限屬性"],
["紅", "紅色"],
["紫", "紫色"],
["綠", "綠色"],
["白", "白色"],
["黃", "黃色"],
["藍", "藍色"]
];
const PB_ZONE_LBL = { field: "場上", field_any: "場上任意卡牌（跨卡分配）", openhand: "手元區", hand: "手牌", god: "創界神區", trash: "廢棄區", deck: "卡組", deck_bottom: "卡組底", deck_top: "卡組頂", burst: "爆裂區", exclude: "除外區", soul_state: "魂狀態", space: "空間", reserve: "預備區", trash_core: "廢棄區", life: "生命值", count: "計數區", pay_cost: "支付 Cost" };
function pbTypesLabel(types) {
if (!Array.isArray(types) || !types.length) return "卡牌";
const m = { spirit: "Spirit", ultimate: "Ultimate", nexus: "Nexus", god: "創界神Nexus", brave: "Brave", magic: "Magic", burst: "爆裂" };
return types.map(t => m[t] || t).join("/");
}
function pbCountLabel(q) {
if (!q || typeof q !== "object") return "1 張";
if (q.countParam) return `#${q.countParam} 張`;
if (q.all) return q.minCount > 0 ? `全部(至少${q.minCount}張)` : "全部";
if (q.countExpr) return `📊 ${describeFormulaZh(q.countExpr)}`;
const n = Number(q.count ?? 1);
return ((q.upTo && n >= 90) ? "任意張" : (q.upTo ? `最多 ${n} 張` : `${n} 張`)) + (q.minCount > 0 ? `(至少${q.minCount})` : "");
}
function pbDestActionLabel(toObj) {
const z = toObj?.zone || "trash";
if (z === "trash" && toObj?.reason === "destroy") return "破壞 ➔ 廢棄區";
if (z === "openhand") return "放置在 ➔ 手元區";
if (z === "hand") return "返回／加入 ➔ 手牌";
if (z === "deck_bottom") return "返回 ➔ 卡組底";
if (z === "deck_top") return "返回 ➔ 卡組頂";
if (z === "field") return toObj?.freePlay ? "免費召喚/配置 ➔ 場上" : "移至 ➔ 場上";
if (z === "exclude") return "除外 ➔ 除外區";
return `移至 ➔ ${PB_ZONE_LBL[z] || z}`;
}
function astNodeToPhraseRow(node) {
if (!node || typeof node !== "object") return null;
const raw = deepClone(node);
if (raw.type === "DERIVED_BARRIER") {
return {
role: "barrier",
raw,
beforeRows: raw.before ? astToPhraseBlocks(raw.before).rows : [],
afterRows: raw.after ? astToPhraseBlocks(raw.after).rows : []
};
}
if (raw.type === "TRAILING_MOD") {
return { role: "trailing_mod", raw };
}
if (raw.type === "PARAM_OVERRIDE") {
return {
role: "param_override",
raw,
costRow: raw.cost ? astNodeToPhraseRow(raw.cost) : null,
bodyRows: raw.body ? astToPhraseBlocks(raw.body).rows : []
};
}
if (raw.type === "PAY_THEN") {
return {
role: "pay_then",
raw,
costRows: raw.cost ? astToPhraseBlocks(raw.cost).rows : [],
thenRows: raw.then ? astToPhraseBlocks(raw.then).rows : []
};
}
if (raw.type === "IF") {
return {
role: "if",
raw,
thenRows: raw.then ? astToPhraseBlocks(raw.then).rows : [],
elseRows: raw.else ? astToPhraseBlocks(raw.else).rows : [],
showElse: Boolean(raw.else)
};
}
if (raw.type === "REPEAT") {
return {
role: "repeat",
raw,
bodyRows: raw.body ? astToPhraseBlocks(raw.body).rows : []
};
}
if (raw.type === "CHOOSE") {
return {
role: "choose",
raw,
optionRows: (Array.isArray(raw.options) ? raw.options : []).map(o => astToPhraseBlocks(o).rows)
};
}
if (raw.op === "GRAN_RELEASE") {
return {
role: "gran_release",
raw,
thenRows: raw.then ? astToPhraseBlocks(raw.then).rows : []
};
}
return { role: "step", raw };
}
function astToPhraseBlocks(scriptNode) {
if (!scriptNode || typeof scriptNode !== "object") {
return { kind: "PHRASE_TREE", isSeq: false, seqMeta: null, rows: [] };
}
if (scriptNode.type === "SEQ") {
const seqMeta = deepClone(scriptNode);
delete seqMeta.nodes;
const rows = (Array.isArray(scriptNode.nodes) ? scriptNode.nodes : []).map(astNodeToPhraseRow).filter(Boolean);
return { kind: "PHRASE_TREE", isSeq: true, seqMeta, rows };
}
const r = astNodeToPhraseRow(scriptNode);
return { kind: "PHRASE_TREE", isSeq: false, seqMeta: null, rows: r ? [r] : [] };
}
function phraseRowToAstNode(row) {
if (!row || typeof row !== "object") return null;
const base = deepClone(row.raw || {});
if (row.role === "trailing_mod") {
return base;
}
if (row.role === "barrier") {
if (row.beforeRows && row.beforeRows.length) base.before = phraseBlocksToAst({ rows: row.beforeRows, isSeq: row.beforeRows.length > 1 });
else if (base.before && (!row.beforeRows || !row.beforeRows.length)) delete base.before;
if (row.afterRows && row.afterRows.length) base.after = phraseBlocksToAst({ rows: row.afterRows, isSeq: row.afterRows.length > 1 });
else if (base.after && (!row.afterRows || !row.afterRows.length)) delete base.after;
return base;
}
const emptySeq = () => ({ type: "SEQ", nodes: [] });
if (row.role === "param_override") {
if (row.costRow) base.cost = phraseRowToAstNode(row.costRow);
else delete base.cost;
base.body = (row.bodyRows && row.bodyRows.length) ? phraseBlocksToAst({ rows: row.bodyRows, isSeq: row.bodyRows.length > 1 }) : emptySeq();
return base;
}
if (row.role === "pay_then") {
base.cost = (row.costRows && row.costRows.length) ? phraseBlocksToAst({ rows: row.costRows, isSeq: row.costRows.length > 1 }) : emptySeq();
base.then = (row.thenRows && row.thenRows.length) ? phraseBlocksToAst({ rows: row.thenRows, isSeq: row.thenRows.length > 1 }) : emptySeq();
return base;
}
if (row.role === "if") {
base.then = (row.thenRows && row.thenRows.length) ? phraseBlocksToAst({ rows: row.thenRows, isSeq: row.thenRows.length > 1 }) : emptySeq();
if (row.elseRows && row.elseRows.length) base.else = phraseBlocksToAst({ rows: row.elseRows, isSeq: row.elseRows.length > 1 });
else if (row.showElse) base.else = emptySeq();
else delete base.else;
return base;
}
if (row.role === "repeat") {
base.body = (row.bodyRows && row.bodyRows.length) ? phraseBlocksToAst({ rows: row.bodyRows, isSeq: row.bodyRows.length > 1 }) : emptySeq();
return base;
}
if (row.role === "choose") {
base.options = (row.optionRows || []).map(rs => (rs && rs.length) ? phraseBlocksToAst({ rows: rs, isSeq: rs.length > 1 }) : emptySeq());
return base;
}
if (row.role === "gran_release") {
base.then = (row.thenRows && row.thenRows.length) ? phraseBlocksToAst({ rows: row.thenRows, isSeq: row.thenRows.length > 1 }) : emptySeq();
return base;
}
return base;
}
function phraseBlocksToAst(tree) {
if (!tree || !Array.isArray(tree.rows) || !tree.rows.length) return null;
const nodes = tree.rows.map(phraseRowToAstNode).filter(Boolean);
if (!nodes.length) return null;
if (nodes.length === 1 && !tree.isSeq) return nodes[0];
if (tree.seqMeta && typeof tree.seqMeta === "object") {
return { ...deepClone(tree.seqMeta), type: "SEQ", nodes };
}
return nodes.length === 1 ? nodes[0] : { type: "SEQ", nodes };
}
function summarizeSingleNodeNaturalZh(node) {
if (!node || typeof node !== "object") return "";
if (node.type === "SEQ") return (node.nodes || []).map(summarizeSingleNodeNaturalZh).filter(Boolean).join(" ");
if (node.type === "DERIVED_BARRIER") {
const parts = [];
if (node.before) parts.push(summarizeSingleNodeNaturalZh(node.before));
parts.push("這個效果發揮後，");
if (node.after) parts.push(summarizeSingleNodeNaturalZh(node.after));
return parts.join("");
}
if (node.type === "PARAM_OVERRIDE") {
const pKey = String(node.paramKey || "A");
const bodyStr = summarizeSingleNodeNaturalZh(node.body);
const condPart = node.cost ? `只要${summarizeSingleNodeNaturalZh(node.cost)}` : (node.cond ? `若滿足（${summarizeCondShort(node.cond)}）` : "條件達成時");
return `${bodyStr} ${condPart}，這個效果寫有的「${node.defaultVal ?? 1}」就變更為「${node.overrideVal ?? 10}」（#${pKey}）。`;
}
if (node.type === "TRAILING_MOD") {
const condPart = (node.cond && Object.keys(node.cond).length) ? `${summarizeCondShort(node.cond)}時，` : "";
const tagLbl = BSEE_UNPREV_EFFECT_TAGS.find(x => x[0] === (node.effectTag || "any"))?.[1] || "這個效果";
const exMap = Object.fromEntries(BSEE_UNPREV_DEF_OPTS);
if (node.modKind === "noBurst") return `${condPart}對手不可因${tagLbl}發揮爆裂效果。`;
if (node.modKind === "noLeaveField") return `${condPart}被${tagLbl}破壞的對象不能留在場上。`;
if (node.modKind === "suppressVictimEffects") return `${condPart}被${tagLbl}影響的對象不能發揮效果／《神託》。`;
const actLbl = node.modKind === "colorless"
? "視為無色"
: (node.mode === "except"
? `不受「${(node.exceptSources || []).map(k => exMap[k] || k).join("／") || "指定"}」以外效果防止`
: "不能被對手的效果防止");
const tagPhrase = tagLbl.startsWith("這個") ? tagLbl : `這個${tagLbl}`;
return `${condPart}${tagPhrase}${actLbl}。`;
}
const onceStepPfx = node.oncePerGame ? "整場對戰1次，" : (node.oncePerTurn === "name" ? "同名每回合1次，" : (node.oncePerTurn === "card" ? "每回合1次，" : ""));
const whenPfx = onceStepPfx + ((node.whenCond && Object.keys(node.whenCond).length) ? `${summarizeCondShort(node.whenCond)}時，` : "");
if (node.type === "PAY_THEN") {
const costStr = summarizeSingleNodeNaturalZh(node.cost).replace(/[。．]+$/, "");
return `${whenPfx}藉由${costStr}，使${summarizeSingleNodeNaturalZh(node.then)}`;
}
if (node.type === "IF") {
const s = `如果${summarizeCondShort(node.cond || node.condition)}，${summarizeSingleNodeNaturalZh(node.then)}`;
return node.else ? `${s}；否則${summarizeSingleNodeNaturalZh(node.else)}` : s;
}
if (node.type === "REPEAT") {
const tLbl = node.timesExpr ? describeFormulaZh(node.timesExpr) : `${node.times || 1} 次`;
return `重複（${tLbl}）：${summarizeSingleNodeNaturalZh(node.body)}`;
}
if (node.type === "CHOOSE") return (node.options || []).map(summarizeSingleNodeNaturalZh).filter(Boolean).join(" 或者 ");
if (node.op === "MOVE_CARDS") {
if (node.mode === "reveal_deck") {
const sMap = { hand: "加入手牌", deploy: "免費配置", summon: "免費召喚", openhand: "放手元區", trash: "移廢棄區" };
const slTxt = Array.isArray(node.pickSlots) && node.pickSlots.length
? node.pickSlots.map((sl, si) => `槽${si + 1}➔${sMap[sl.pickMode || node.pickTo?.zone || "hand"] || "加入手牌"}`).join("／") + "，"
: "";
return `${whenPfx}公開牌組 ${node.revealCount || 3} 張（${slTxt}餘➔${node.restTo === "trash" ? "廢棄區" : (node.restTo === "top" ? "牌組頂" : "牌組底")}）。`;
}
const q = node.query || {};
const modal = node.optional ? "可以" : "須";
const z = node.to?.zone || "trash";
const actPhrase = (z === "trash" && node.to?.reason === "destroy") ? "破壞"
: (z === "openhand" ? "放置至手元區"
: (z === "hand" ? "返回／加入手牌"
: (z === "deck_bottom" ? "返回卡組底"
: (z === "deck_top" ? "返回卡組頂"
: (z === "field" ? (node.to?.asManifest ? "視為已放魂Core至廢棄區《顯現》召喚" : (node.to?.allReductionsSatisfied ? "減輕全部滿足狀態下召喚" : (node.to?.freePlay ? "免費召喚／配置" : (node.to?.fixedCost != null ? `支付 ${node.to.fixedCost} Cost 召喚` : (node.to?.payCost != null ? `支付 ${node.to.payCost} Cost 召喚` : "召喚／配置上場")))))
: (z === "god" ? (node.to?.freePlay ? "免費配置至創界神區" : "配置至創界神區")
: (z === "burst" && node.to?.asMirage ? "免費設置為幻境（原幻境回手）" : (z === "exclude" ? "除外" : `移至${PB_ZONE_LBL[z] || z}`))))))));
if (q.card === "$self" || q.card === "$payload.card" || q.card === "$payload.sourceCard" || q.card === "$prevTargets") {
const refName = q.card === "$self" ? "這張卡牌" : (q.card === "$payload.card" ? "該對象卡牌" : (q.card === "$payload.sourceCard" ? "觸發的己方卡牌" : "前步指定的對象"));
return `${whenPfx}${refName}${modal}${actPhrase}。`;
}
if (q.owner === "self" && Array.isArray(q.zones) && q.zones.includes("deck") && z === "hand") {
return `${whenPfx}自己${modal}從卡組抽 ${pbCountLabel(q)}卡牌。`;
}
const ow = PB_OWNER_LBL[q.owner || "opponent"] || "";
const cnt = pbCountLabel(q);
const col = Array.isArray(q.colors) && q.colors.length ? q.colors.join("/") + "色" : "";
const tp = pbTypesLabel(q.types);
const unpSuffix = node.unpreventableRule
? `（${node.unpreventableRule.cond && Object.keys(node.unpreventableRule.cond).length ? summarizeCondShort(node.unpreventableRule.cond) + "時" : ""}不可被對手效果防止）`
: (node.unpreventable ? "（不可被對手效果防止）" : "");
const srcZStr = (z === "field" && Array.isArray(q.zones) && q.zones.length && !q.zones.includes("field"))
? `從${q.zones.map(zk => PB_ZONE_LBL[zk] || zk).join("/")}` : "";
const pickModePfx = node.peekAndPick ? "檢視對手手牌/手元並選擇" : (node.blindPick ? "以不觀看內容選擇" : (node.chooser === "opponent" ? "由對手自行選擇" : ""));
const supNote = node.to?.suppressOracle && node.to?.suppressOnSummon ? "（《神託》與召喚時效果不能發揮）"
: (node.to?.suppressOracle ? "（《神託》效果不能以這個效果發揮）"
: (node.to?.suppressOnSummon ? "（召喚時效果不能發揮）" : ""));
return `${whenPfx}${pickModePfx}${srcZStr}${ow}${cnt}${col}${tp}${modal}${actPhrase}${unpSuffix}${supNote}。`;
}
if (node.op === "MOVE_CORES") {
const amt = node.amountParam ? `#${node.amountParam}` : (node.amountExpr ? describeFormulaZh(node.amountExpr) : (node.amount || 1));
if (node.from?.zone === "pay_cost") return `支付 ${amt} Cost`;
const f = node.from || {};
const t = node.to || {};
const epStr = (ep, isDst) => {
if (!ep || typeof ep !== "object") return isDst ? "目標" : "空間";
if (ep.card === "$self") return isDst ? "這張卡上" : "這張卡上";
if (ep.query) return `${summarizeQueryShort(ep.query)}上`;
const z = PB_ZONE_LBL[ep.zone] || (isDst ? "預備區" : "空間");
const ow = (ep.zone && ep.zone !== "space" && ep.owner === "opponent") ? "對手" : "";
return `${ow}${z}`;
};
const optPfx = node.optional ? "可以" : "";
const fromTxt = epStr(f, false);
const toTxt = epStr(t, true);
const unpCore = node.unpreventableRule
? `（${node.unpreventableRule.cond && Object.keys(node.unpreventableRule.cond).length ? summarizeCondShort(node.unpreventableRule.cond) + "時" : ""}不可被對手效果防止）`
: (node.unpreventable ? "（不可被對手效果防止）" : "");
return `${whenPfx}${optPfx}從${fromTxt}將 ${amt} 個 Core 移至${toTxt}${unpCore}。`;
}
if (node.op === "SET_CARD_STATE") {
const stLbl = { refresh: "回復", exhaust: "疲勞", heavy_exhaust: "重疲勞", flip_turn: "轉醒" }[node.state || "refresh"] || "變更狀態";
const q = node.query || { card: "$self" };
const qTxt = q.card === "$self" ? "這張卡" : summarizeQueryShort(q);
const optPfx = node.optional ? "可以" : "";
let anti = "";
if (node.cannotPreventCond && Object.keys(node.cannotPreventCond).length) {
anti = `（${summarizeCondShort(node.cannotPreventCond)}時，不能被對手效果防止）`;
} else if (node.ignoreArmor || node.cannotBePrevented) {
anti = "（不能被對手效果防止）";
}
return `${whenPfx}${optPfx}${stLbl}${qTxt}${anti}。`;
}
if (node.op === "ADD_MODIFIER") {
const sc = PB_SCOPE_LBL[node.scope || "turn"] || "期間";
const mod = node.modifier || {};
if (mod.lockCardUseByZoneProp || mod.lockEnemyOpenhandCosts) {
const lk = mod.lockCardUseByZoneProp || { zone: "openhand", zoneOwner: "self", prop: "cost" };
const zOwner = lk.zoneOwner === "opponent" ? "自己" : "對手";
const zLbl = PB_ZONE_LBL[lk.zone || "openhand"] || lk.zone;
const pLbl = { cost: "相同 Cost 數值", color: "相同屬性", family: "相同系統" }[lk.prop || "cost"] || lk.prop;
return `${sc}，對手就不可使用與${zOwner}${zLbl}的卡牌${pLbl}的卡牌。`;
}
return `${sc}，施加「${summarizeModifierShort(mod)}」。`;
}
if (node.op === "ACTIVATE_BURST") {
return `${whenPfx}${node.optional ? "可以" : "須"}立即發動自己設置的 1 張${node.query?.hasSoulBurst ? "[S爆裂]" : "爆裂"}卡。`;
}
if (node.op === "BP_COMPARE") {
return `${whenPfx}自己${summarizeQueryShort(node.ownQuery || { types: ["spirit"] })}與對手${summarizeQueryShort(node.oppQuery || { types: ["spirit", "ultimate"] })}進行 BP 比拼（同低者破壞）。`;
}
if (node.op === "GRAN_RELEASE") {
const gCol = (node.godQuery?.colors || []).join("");
const gNms = [...new Set([...(Array.isArray(node.godQuery?.nameIncludes) ? node.godQuery.nameIncludes : []), ...(node.godName ? [].concat(node.godName) : [])].filter(Boolean))];
const gNmStr = gNms.length ? `「${gNms.join("/")}」` : "";
return `【界放:${node.amount || 1}】自己${gCol}創界神Nexus${gNmStr}上 ${node.amount || 1} 個Core只要放置在這張卡上，${summarizeSingleNodeNaturalZh(node.then)}`;
}
return summarizeOpShort(node) + "。";
}
window.BSPhraseBridge = {
PHRASE_CATEGORIES: [
{ id: "flow", label: "銜接／流程", color: "#f59e0b" },
{ id: "target", label: "對象片語", color: "#38bdf8" },
{ id: "ref", label: "動態參照", color: "#2dd4bf" },
{ id: "action", label: "執行動作", color: "#34d399" },
{ id: "mod", label: "強制／期限", color: "#c084fc" },
{ id: "param", label: "變數改寫 #A", color: "#facc15" }
],
PARTS_CATALOG: null,
getPartsCatalog: () => PB_PARTS_CATALOG,
compileTokenTray: (tokens) => compileTokenTray(tokens),
astToPhraseBlocks,
phraseBlocksToAst,
summarizeNaturalZh: (scriptOrTree) => {
const ast = scriptOrTree && scriptOrTree.kind === "PHRASE_TREE" ? phraseBlocksToAst(scriptOrTree) : scriptOrTree;
return summarizeSingleNodeNaturalZh(ast);
}
};
function makePbChip(cat, text, title, onClick) {
return el("button", {
type: "button",
className: `bspb-chip cat-${cat}`,
title: title || text,
text,
onclick: (ev) => { ev.stopPropagation(); if (typeof onClick === "function") onClick(ev.currentTarget); }
});
}
function makePbGlue(text) {
return el("span", { className: "bspb-glue", text });
}
function openPbCountPopover(anchor, q, onUpdateQuery, onWrapParamOverride) {
openTokPopover(anchor, "🔢 設定張數／上限／變數 #A", (body) => {
let curCount = Number(q.count ?? 1);
let curUpTo = Boolean(q.upTo);
let curAll = Boolean(q.all);
let curMin = q.minCount != null ? Number(q.minCount) : "";
let curParam = String(q.countParam || "");
const r1 = el("div", { style: { display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" } });
const numInp = el("input", { type: "number", className: "bsee-input", value: String(curCount), min: "1", max: "99", style: { width: "68px" } });
numInp.oninput = () => { curCount = Math.max(1, Number(numInp.value) || 1); };
const upChk = el("input", { type: "checkbox" }); upChk.checked = curUpTo;
upChk.onchange = () => { curUpTo = upChk.checked; if (curUpTo) { curAll = false; allChk.checked = false; } };
const allChk = el("input", { type: "checkbox" }); allChk.checked = curAll;
allChk.onchange = () => { curAll = allChk.checked; if (curAll) { curUpTo = false; upChk.checked = false; } };
r1.append(
el("span", { style: { fontSize: "11px", color: "#d4b16a" }, text: "張數：" }), numInp,
el("label", { style: { fontSize: "11px", display: "inline-flex", alignItems: "center", gap: "3px" } }, [upChk, "最多 (upTo)"]),
el("label", { style: { fontSize: "11px", display: "inline-flex", alignItems: "center", gap: "3px" } }, [allChk, "全部"])
);
body.appendChild(r1);
const r2 = el("div", { style: { display: "flex", alignItems: "center", gap: "6px", marginTop: "6px" } });
const minInp = el("input", { type: "number", className: "bsee-input", value: curMin === "" ? "" : String(curMin), min: "0", max: "99", placeholder: "選填", style: { width: "68px" } });
minInp.oninput = () => { curMin = minInp.value === "" ? "" : Math.max(0, Number(minInp.value) || 0); };
r2.append(el("span", { style: { fontSize: "11px", color: "#b8ad99" }, text: "最少須滿張數 (minCount)：" }), minInp);
body.appendChild(r2);
const actRow = el("div", { style: { display: "flex", gap: "6px", marginTop: "8px", flexWrap: "wrap" } });
actRow.appendChild(el("button", {
type: "button", className: "bsee-btn primary", text: "✓ 套用張數",
onclick: () => {
const nq = { ...q, count: curCount };
if (curUpTo) nq.upTo = true; else delete nq.upTo;
if (curAll) nq.all = true; else delete nq.all;
if (curMin !== "" && curMin > 0) nq.minCount = curMin; else delete nq.minCount;
delete nq.countParam;
closeTokPopover();
onUpdateQuery(nq);
}
}));
if (typeof onWrapParamOverride === "function") {
actRow.appendChild(el("button", {
type: "button", className: "bsee-btn", style: { borderColor: "#facc15", color: "#fef08a" },
text: curParam ? `🏷️ 已綁定 #${curParam}` : "🏷️ 設為變數 #A（前置支付改寫）",
onclick: () => {
closeTokPopover();
onWrapParamOverride(curCount);
}
}));
}
body.appendChild(actRow);
});
}
function openPbZonePropLockPopover(anchor, curLock, onApply) {
const lk = { zone: "openhand", zoneOwner: "self", prop: "cost", cardTypes: [], ...(curLock || {}) };
openTokPopover(anchor, "🔗 設定動態區域屬性參照封鎖", (body) => {
const zSel = el("select", { className: "bsee-select" });
[["openhand", "手元區"], ["trash", "廢棄區"], ["field", "場上"], ["god", "創界神區"], ["exclude", "除外區"]].forEach(([v, l]) => {
const o = el("option", { value: v, text: l }); if (lk.zone === v) o.selected = true; zSel.appendChild(o);
});
const oSel = el("select", { className: "bsee-select" });
[["self", "對手（被封鎖方自己）"], ["opponent", "自己（發動方）"], ["any", "雙方"]].forEach(([v, l]) => {
const o = el("option", { value: v, text: l }); if (lk.zoneOwner === v) o.selected = true; oSel.appendChild(o);
});
const pSel = el("select", { className: "bsee-select" });
PB_PROP_OPTS.forEach(([v, l]) => {
const o = el("option", { value: v, text: l }); if (lk.prop === v) o.selected = true; pSel.appendChild(o);
});
body.append(
makeField("參照區域持有者", oSel),
makeField("參照區域", zSel),
makeField("動態比對屬性", pSel),
el("button", {
type: "button", className: "bsee-btn primary", style: { marginTop: "8px" }, text: "✓ 套用動態封鎖",
onclick: () => {
closeTokPopover();
onApply({ zone: zSel.value, zoneOwner: oSel.value, prop: pSel.value, cardTypes: [] });
}
})
);
});
}
function openPbParamMetaPopover(anchor, rawNode, onApply) {
openTokPopover(anchor, "🏷️ 編輯參數改寫（寫有的 X 變更為 Y）", (body) => {
const kInp = el("input", { className: "bsee-input", value: String(rawNode.paramKey || "A"), maxlength: "6" });
const dInp = el("input", { type: "number", className: "bsee-input", value: String(rawNode.defaultVal ?? 1) });
const oInp = el("input", { type: "number", className: "bsee-input", value: String(rawNode.overrideVal ?? 10) });
const cAmt = el("input", { type: "number", className: "bsee-input", value: String(rawNode.cost?.amount ?? 7), min: "1", max: "99" });
body.append(
makeField("參數代號（例：A）", kInp),
makeField("原本寫有的預設數值（例：1）", dInp),
makeField("改寫後的數值（例：10）", oInp),
makeField("前置支付固定 Cost（不可減輕）", cAmt),
el("button", {
type: "button", className: "bsee-btn primary", style: { marginTop: "8px" }, text: "✓ 套用改寫規則",
onclick: () => {
const pk = (kInp.value || "A").trim().toUpperCase().slice(0, 6) || "A";
const dv = Number(dInp.value) || 1;
const ov = Number(oInp.value) || 10;
const ca = Math.max(1, Number(cAmt.value) || 7);
const next = {
...rawNode,
paramKey: pk,
defaultVal: dv,
overrideVal: ov,
cost: rawNode.cost ? { ...rawNode.cost, amount: ca, text: `支付 ${ca} Cost` } : { op: "MOVE_CORES", from: { owner: "self", zone: "pay_cost" }, to: { owner: "self", zone: "trash_core" }, amount: ca, optional: false, text: `支付 ${ca} Cost` },
text: `只要支付 ${ca} Cost，將寫有的「${dv}」變更為「${ov}」`
};
closeTokPopover();
onApply(next);
}
})
);
});
}
function openPbActionPicker(anchor, onPick, opts = {}) {
const title = opts.title || "＋ 選擇要加入的效果（全中文・全 14 種動作）";
const emptySeq = () => ({ type: "SEQ", nodes: [] });
openTokPopover(anchor, title, (pop, close) => {
const pick = (astNode) => { close(); onPick(astNode); };
const grid = (items) => el("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "5px" } }, items.map(([lbl, fn]) =>
el("button", { type: "button", className: "bsee-btn", style: { textAlign: "left", padding: "5px 8px" }, text: lbl, onclick: fn })
));
const ctrlItems = [
["⚖️ 或者（多選一）", () => pick({ type: "CHOOSE", options: [emptySeq(), emptySeq()] })],
["❓ 如果…（條件才執行）", () => pick({ type: "IF", cond: {}, then: emptySeq() })],
["🔗 藉由…使…（代價➔結果）", () => pick({ type: "PAY_THEN", cost: emptySeq(), then: emptySeq() })],
["✨ 【界放】創界神移Core", () => pick({ op: "GRAN_RELEASE", amount: 1, godQuery: { owner: "self", zones: ["god"], types: ["god", "nexus"], count: 1 }, then: emptySeq(), optional: true })],
["🛡️ 尾句強化（封爆裂／不可防止／無色）", () => pick({ type: "TRAILING_MOD", cond: null, effectTag: "any", modKind: "unpreventable", mode: "all", exceptSources: [] })],
["⚡ 這個效果發揮後", () => pick({ type: "DERIVED_BARRIER", commitStandby: true })],
["🏷️ 支付Cost改寫張數 #A", () => pick(makeDefaultNode("CTRL:PARAM_OVERRIDE"))],
["🔁 重複執行 N 次", () => pick({ type: "REPEAT", times: 2, body: emptySeq() })],
["💬 自定義文字效果", () => pick({ op: "MANUAL_REMIND", message: "輸入自定義中文效果", text: "輸入自定義中文效果" })]
];
if (typeof opts.onOpenTray === "function") {
ctrlItems.push(["🧱 逐粒自由組句槽", () => { close(); opts.onOpenTray(); }]);
}
pop.append(
el("div", { style: { fontSize: "10.5px", fontWeight: "900", color: "#34d399" }, text: "常用效果動作（14 種全覆蓋）" }),
grid([
["💥 破壞場上卡牌", () => pick({ op: "MOVE_CARDS", query: { owner: "opponent", zones: ["field"], types: ["spirit"], count: 1 }, to: { owner: "card_owner", zone: "trash", reason: "destroy" }, optional: false })],
["🗑️ 捨棄卡牌（卡組／手牌）", () => pick({ op: "MOVE_CARDS", query: { owner: "self", zones: ["deck"], position: "top", count: 3 }, to: { owner: "self", zone: "trash" }, optional: true })],
["✨ 免費召喚／配置上場", () => pick({ op: "MOVE_CARDS", query: { owner: "self", zones: ["trash"], count: 1 }, to: { owner: "self", zone: "field", reason: "summon", freePlay: true }, optional: true })],
["🃏 抽牌", () => pick({ op: "MOVE_CARDS", query: { owner: "self", zones: ["deck"], position: "top", count: 1 }, to: { owner: "self", zone: "hand" }, optional: false })],
["🔍 公開卡組檢索（支援多欄位）", () => pick({ op: "MOVE_CARDS", mode: "reveal_deck", revealCount: 3, pickQuery: { owner: "self", zones: ["deck"], count: 1, upTo: true }, pickTo: { owner: "self", zone: "hand", freePlay: false }, restTo: "bottom", optional: true })],
["↩️ 返回手牌／卡組底", () => pick({ op: "MOVE_CARDS", query: { owner: "opponent", zones: ["field"], types: ["spirit"], count: 1 }, to: { owner: "card_owner", zone: "hand" }, optional: false })],
["🖐️ 放置至手元區", () => pick({ op: "MOVE_CARDS", query: { owner: "opponent", zones: ["field"], types: ["spirit", "ultimate"], count: 1 }, to: { owner: "card_owner", zone: "openhand" }, optional: false })],
["🚫 除外卡牌", () => pick({ op: "MOVE_CARDS", query: { owner: "opponent", zones: ["trash"], count: 1 }, to: { owner: "card_owner", zone: "exclude" }, optional: false })],
["🔵 移動／增加 Core", () => pick({ op: "MOVE_CORES", from: { zone: "space" }, to: { card: "$self" }, amount: 1, optional: false })],
["🔴 移動 [魂Core]", () => pick({ op: "MOVE_SOUL_CORE", owner: "self", fromZones: ["self", "field", "reserve"], toZone: "trash", optional: true })],
["⚔️ BP 比拼破壞（雙方選卡同低破壞）", () => pick({ op: "BP_COMPARE", ownQuery: { owner: "self", zones: ["field"], types: ["spirit"], count: 1 }, oppQuery: { owner: "opponent", zones: ["field"], types: ["spirit", "ultimate"], count: 1 }, optional: false })],
["💥 立即發動已設置爆裂／S爆裂", () => pick({ op: "ACTIVATE_BURST", optional: true, query: { hasSoulBurst: false } })],
["💎 計數值／生命值 +1", () => pick({ op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1, optional: false })],
["🔄 回復／疲勞／重疲勞／轉醒", () => pick({ op: "SET_CARD_STATE", state: "refresh", query: { card: "$self" }, optional: false })],
["🛡️ 期間效果 (BP+/不可防禦)", () => pick({ op: "ADD_MODIFIER", scope: "turn", targetQuery: { card: "$self" }, modifier: { bpDelta: 5000 }, optional: false })],
["🛡️ 動態同Cost封鎖", () => pick({ op: "ADD_MODIFIER", scope: "battle", modifier: { lockCardUseByZoneProp: { zone: "openhand", zoneOwner: "self", prop: "cost", cardTypes: [] } }, optional: false })],
["🔮 借用／發揮其他卡效果", () => pick({ op: "INVOKE_CARD_EFFECT", source: "$ctx.copiedSrc[0]", trigger: "AFTER_SUMMON", asColorless: true, optional: false })],
["⏭️ 結束戰鬥／攻階／跳回合", () => pick({ op: "CONTROL_FLOW_PHASE", action: "end_battle_now", optional: false })],
["✨ 追加煌臨元／免費煌臨", () => pick({ op: "ATTACH_CARD", mode: "add_advent_source", query: { owner: "self", zones: ["hand"], count: 1 }, host: "$self", optional: true })],
["⚡ 【變換】與場上戰魂互換", () => pick({ op: "CHANGE_SWAP", targetQuery: { owner: "self", zones: ["field"], types: ["spirit"], count: 1 }, refreshNew: true, optional: true })],
["🔀 查看並重排卡組順序", () => pick({ op: "REORDER_CARDS", owner: "self", zone: "deck", position: "top", count: 3, dest: "top", optional: false })]
]),
el("div", { style: { fontSize: "11px", fontWeight: "900", color: "#f59e0b", marginTop: "4px" }, text: "銜接・條件・二選一・尾句強化" }),
grid(ctrlItems)
);
}, { wide: true });
}
function renderPhraseRowElement(efIdx, row, onUpdateRow, navOpts = {}) {
const raw = row.raw || {};
const roleCls = row.role === "trailing_mod" ? "role-trailing" : (row.role === "barrier" ? "role-barrier" : (row.role === "param_override" ? "role-param" : (row.role !== "step" ? "role-ctrl" : "")));
const wrap = el("div", { className: `bspb-row ${roleCls}`, "data-bspb-role": row.role, "data-bspb-op": raw.op || raw.type || "" });
const top = el("div", { className: "bspb-row-top" });
const sent = el("div", { className: "bspb-sentence" });
const acts = el("div", { className: "bspb-row-acts" });
const openStepOncePopover = (anc) => openTokPopover(anc, "🔒 設定此單一步驟的次數限制（例：之後，每回合 1 次）", (pop, close) => {
const mkO = (lbl, patchObj, active) => el("button", {
type: "button", className: "bsee-btn" + (active ? " primary" : ""), style: { textAlign: "left", width: "100%" },
text: lbl, onclick: () => { close(); patchRaw(patchObj); }
});
const autoKey = raw.onceKey || `STEP_${raw.op || raw.type || "N"}_${Date.now().toString(36).slice(-4)}`;
pop.append(
mkO("✓ 不限次數（跟隨整條效果）", { oncePerTurn: undefined, oncePerGame: undefined, onceKey: undefined }, !raw.oncePerTurn && !raw.oncePerGame),
mkO("🔒 每回合 1 次（此卡獨立計算）", { oncePerTurn: "card", oncePerGame: undefined, onceKey: autoKey }, raw.oncePerTurn === "card"),
mkO("🔒 同名每回合 1 次（同名卡共享）", { oncePerTurn: "name", oncePerGame: undefined, onceKey: autoKey }, raw.oncePerTurn === "name"),
mkO("🌟 整場對戰 1 次 (oncePerGame)", { oncePerTurn: undefined, oncePerGame: true, onceKey: autoKey }, Boolean(raw.oncePerGame))
);
});
if (row.role !== "barrier" && row.role !== "trailing_mod") {
const stepOnceBtn = el("button", {
type: "button", className: "bspb-act-btn",
"data-bspb-step-once": raw.oncePerTurn || (raw.oncePerGame ? "game" : "none"),
style: (raw.oncePerTurn || raw.oncePerGame) ? { borderColor: "rgba(251,191,36,0.85)", color: "#fde68a", background: "rgba(120,53,15,0.45)" } : { borderColor: "rgba(148,163,184,0.35)", color: "#cbd5e1" },
title: "設定此單一步驟「每回合 1 次／同名 1 次／整場 1 次」",
text: "🔒",
onclick: (ev) => { ev.stopPropagation(); openStepOncePopover(ev.currentTarget); }
});
acts.appendChild(stepOnceBtn);
}
if (navOpts.onReplace) acts.appendChild(el("button", { type: "button", className: "bspb-act-btn", style: { borderColor: "rgba(250,204,21,0.55)", color: "#fef08a" }, title: "換成其他效果", text: "🔄", onclick: (ev) => { ev.stopPropagation(); navOpts.onReplace(ev.currentTarget); } }));
if (navOpts.onInsertAfter) acts.appendChild(el("button", { type: "button", className: "bspb-act-btn", style: { borderColor: "rgba(52,211,153,0.65)", color: "#a7f3d0" }, title: "在此句後面追加效果", text: "＋", onclick: (ev) => { ev.stopPropagation(); navOpts.onInsertAfter(ev.currentTarget); } }));
if (navOpts.onMoveUp) acts.appendChild(el("button", { type: "button", className: "bspb-act-btn", title: "上移一句", text: "▲", onclick: navOpts.onMoveUp }));
if (navOpts.onMoveDown) acts.appendChild(el("button", { type: "button", className: "bspb-act-btn", title: "下移一句", text: "▼", onclick: navOpts.onMoveDown }));
if (navOpts.onDelete) acts.appendChild(el("button", { type: "button", className: "bspb-act-btn danger", title: "移除此句效果", text: "✕", onclick: navOpts.onDelete }));
const patchRaw = (patch) => onUpdateRow({ ...row, raw: { ...raw, ...patch } });
const appendInlineWhenCond = (showAddChip = false) => {
if (raw.oncePerTurn || raw.oncePerGame) {
const onceLbl = raw.oncePerGame ? "🌟 整場對戰1次" : (raw.oncePerTurn === "name" ? "🔒 同名每回合1次" : "🔒 每回合1次");
const oncePill = makeRemovablePrefixPill("", onceLbl, "點擊切換此單步的次數限制", openStepOncePopover, () => patchRaw({ oncePerTurn: undefined, oncePerGame: undefined, onceKey: undefined }));
oncePill.setAttribute("data-bspb-step-once-pill", "1");
sent.appendChild(oncePill);
}
const hasWhen = Boolean(raw.whenCond && Object.keys(raw.whenCond).length);
if (hasWhen) {
sent.appendChild(makeRemovablePrefixPill(
"is-cond",
`${summarizeCondShort(raw.whenCond)}時`,
"點擊編輯此句的前提條件（無須外包「如果」框）",
(anc) => openQuickCondPopover(anc, raw.whenCond, (nc) => patchRaw({ whenCond: nc && Object.keys(nc).length ? nc : undefined })),
() => patchRaw({ whenCond: undefined })
));
sent.appendChild(makePbGlue("，"));
} else if (showAddChip) {
sent.appendChild(makePbChip("ref", "＋ 條件時", "直接掛載「有某卡在場時／計數≥N時」，唔使再包外層「如果」框", (anc) => {
openQuickCondPopover(anc, {}, (nc) => patchRaw({ whenCond: nc && Object.keys(nc).length ? nc : undefined }));
}));
}
};
const appendInlineUnpreventableChip = (defaultTag = "any") => {
const curUr = raw.unpreventableRule || (raw.unpreventable ? { effectTag: defaultTag, mode: "all", exceptSources: [], cond: null } : null);
const hasCond = Boolean(curUr?.cond && Object.keys(curUr.cond).length);
const setUr = (ruleObj) => {
const nx = { ...raw };
delete nx.unpreventable;
if (ruleObj) nx.unpreventableRule = ruleObj;
else delete nx.unpreventableRule;
onUpdateRow({ ...row, raw: nx });
};
const openUnprevPop = (anc) => openTokPopover(anc, "🛡️ 不可防止／穿透抗性設定", (pop, close) => {
const mk = (t, fn, extraCls = "") => el("button", { type: "button", className: "bsee-btn" + (extraCls ? " " + extraCls : ""), style: { textAlign: "left", width: "100%" }, text: t, onclick: (ev) => { ev.stopPropagation(); close(); fn(); } });
pop.append(
curUr
? mk("🗑️ 移除「不可防止」（回復為一般可被防止）", () => setUr(null), "danger")
: mk("✓ 一般（可被對手效果防止・目前未啟用）", () => setUr(null), "is-active"),
mk("🛡️ 無條件：不能被對手的效果防止", () => setUr({ effectTag: defaultTag, mode: "all", exceptSources: [], cond: null })),
mk("🛡️ 計數值 ≥ 2 時：不能被對手的效果防止", () => setUr({ effectTag: defaultTag, mode: "all", exceptSources: [], cond: { minCount: 2 } })),
mk("🛡️ 自身 Core ≥ 3 時：不能被對手的效果防止", () => setUr({ effectTag: defaultTag, mode: "all", exceptSources: [], cond: { minSelfCores: 3 } })),
mk("⚙️ 自訂「不可防止」達成條件…", () => openQuickCondPopover(anc, curUr?.cond || {}, (nc) => setUr({ effectTag: defaultTag, mode: curUr?.mode || "all", exceptSources: curUr?.exceptSources || [], cond: nc && Object.keys(nc).length ? nc : null }))),
mk("🎯 設為「指定來源以外不可防止」…", () => openMultiCheckPopover(anc, "選擇仍可防止此效果的來源（豁免對象）", BSEE_UNPREV_DEF_OPTS, curUr?.exceptSources || [], (arr) => setUr({ effectTag: defaultTag, mode: "except", exceptSources: arr, cond: curUr?.cond || null })))
);
});
if (curUr) {
const lbl = hasCond ? `🛡️ ${summarizeCondShort(curUr.cond)}時不可防止` : (curUr.mode === "except" ? "🛡️ 除豁免外不可防止" : "🛡️ 不能被對手效果防止");
sent.appendChild(el("span", { className: "bspb-unprev-pill" }, [
makePbChip("param", lbl, "點擊修改不可防止條件或豁免對象", openUnprevPop),
el("button", {
type: "button", className: "bspb-prefix-pill-x", "data-bspb-unprev-clear": "1",
title: "一鍵移除「不可防止」", text: "✕",
onclick: (ev) => { ev.stopPropagation(); setUr(null); }
})
]));
} else {
const addBtn = makePbChip("ref", "＋ 🛡️不可防止", "目前未啟用不可防止（此為選填新增按鈕，點擊可設定）", openUnprevPop);
addBtn.classList.add("is-add-hint");
sent.appendChild(addBtn);
}
};
if (row.role === "step") {
acts.prepend(el("button", {
type: "button", className: "bspb-act-btn",
style: { borderColor: "rgba(45,212,191,0.65)", color: "#99f6e4", padding: "0 6px", fontWeight: "800" },
title: "為這一句加前提條件（例如「以效果召喚時」、「有『XX』在場時」），唔使另開「如果」框",
text: "❓ 條件",
onclick: (ev) => {
ev.stopPropagation();
openQuickCondPopover(ev.currentTarget, raw.whenCond || {}, (nc) => patchRaw({ whenCond: nc && Object.keys(nc).length ? nc : undefined }));
}
}));
}
const renderSubSlot = (label, list, onChangeList, slotOpts = {}) => {
const items = Array.isArray(list) ? list : [];
const headRight = el("div", { style: { display: "inline-flex", alignItems: "center", gap: "5px" } }, [
el("button", {
type: "button", className: "bspb-plus-btn is-back", style: { padding: "1px 7px", fontSize: "11px" },
"data-bspb-slot-add": slotOpts.slotKey || label,
title: `在「${label}」內加入效果`,
text: "＋ 加入效果",
onclick: (ev) => {
ev.stopPropagation();
openPbActionPicker(ev.currentTarget, (astNode) => {
onChangeList([...items, astNodeToPhraseRow(astNode)]);
}, { title: `＋ 選擇「${label}」要執行的效果` });
}
}),
slotOpts.extraBtn || null
]);
const head = el("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "6px", flexWrap: "wrap" } }, [
el("div", { className: "bspb-sub-lbl", text: label }),
headRight
]);
const box = el("div", { className: "bspb-sub", "data-bspb-slot": slotOpts.slotKey || "" }, [head]);
if (!items.length) {
box.appendChild(el("button", {
type: "button",
className: "bspb-plus-btn is-back",
style: { width: "100%", justifyContent: "center", padding: "7px 10px", borderStyle: "dashed", opacity: "0.92" },
"data-bspb-slot-empty-add": slotOpts.slotKey || label,
text: slotOpts.emptyText || `＋ 點此自己揀「${label}」要做乜嘢效果`,
onclick: (ev) => {
ev.stopPropagation();
openPbActionPicker(ev.currentTarget, (astNode) => {
onChangeList([astNodeToPhraseRow(astNode)]);
}, { title: `＋ 選擇「${label}」要執行的效果` });
}
}));
} else {
items.forEach((cr, ci) => {
box.appendChild(renderPhraseRowElement(efIdx, cr, (nr) => {
const nxt = [...items]; nxt[ci] = nr; onChangeList(nxt);
}, {
onReplace: (anc) => openPbActionPicker(anc, (astNode) => {
const nxt = [...items]; nxt[ci] = astNodeToPhraseRow(astNode); onChangeList(nxt);
}, { title: `🔄 將此句更換為其他效果` }),
onInsertAfter: (anc) => openPbActionPicker(anc, (astNode) => {
const nxt = [...items]; nxt.splice(ci + 1, 0, astNodeToPhraseRow(astNode)); onChangeList(nxt);
}, { title: `＋ 在「${label}」後面追加效果` }),
onMoveUp: ci > 0 ? () => {
const nxt = [...items]; [nxt[ci - 1], nxt[ci]] = [nxt[ci], nxt[ci - 1]]; onChangeList(nxt);
} : null,
onMoveDown: ci < items.length - 1 ? () => {
const nxt = [...items]; [nxt[ci], nxt[ci + 1]] = [nxt[ci + 1], nxt[ci]]; onChangeList(nxt);
} : null,
onDelete: () => {
onChangeList(items.filter((_, k) => k !== ci));
}
}));
});
}
return box;
};
if (row.role === "trailing_mod") {
const hasTmCond = Boolean(raw.cond && Object.keys(raw.cond).length);
const tagLbl = BSEE_UNPREV_EFFECT_TAGS.find(x => x[0] === (raw.effectTag || "any"))?.[1] || "這個效果";
const exMap = Object.fromEntries(BSEE_UNPREV_DEF_OPTS);
const tmCurVal = raw.modKind === "noBurst" ? "noBurst"
: (raw.modKind === "noLeaveField" ? "noLeaveField"
: (raw.modKind === "suppressVictimEffects" ? "suppressVictimEffects"
: (raw.modKind === "colorless" ? "colorless"
: (raw.mode === "except" ? "unpreventable_except" : "unpreventable_all"))));
const actLbl = {
noBurst: "🚫 對手不可因這個效果發動爆裂",
noLeaveField: "⛔ 被破壞的對象不能留在場上",
suppressVictimEffects: "🔇 對象不能發揮效果／《神託》",
colorless: "🌈 視為無色（穿透各色裝甲）",
unpreventable_except: `🛡️ 不受「${(raw.exceptSources || []).map(k => exMap[k] || k).join("／") || "點此選豁免"}」以外效果防止`,
unpreventable_all: "🛡️ 不能被對手的效果防止"
}[tmCurVal] || "🛡️ 不能被對手的效果防止";
sent.append(
makePbChip("ref", hasTmCond ? `${summarizeCondShort(raw.cond)}時 ▾` : "無條件（常駐） ▾", "點擊設定尾句強化條件（如魂Core在計數區、計數 ≥ 2、有指定卡在場等）", (anc) => {
openQuickCondPopover(anc, raw.cond || {}, (nc) => patchRaw({ cond: nc && Object.keys(nc).length ? nc : null }));
}),
makePbGlue(tagLbl.startsWith("這個") ? "，" : "，這個"),
makePbChip("mod", `${tagLbl} ▾`, "點擊選擇此尾句強化前段邊一種效果（如「除外效果」「破壞效果」「疲勞效果」）", (anc) => {
openSelectPopover(anc, "選擇指向前段的效果類別", BSEE_UNPREV_EFFECT_TAGS, raw.effectTag || "any", (v) => patchRaw({ effectTag: v }));
}),
makePbChip("param", `${actLbl} ▾`, "點擊切換尾句強化內容（封爆裂／不可防止／視為無色／不能留場／對象效果無效）", (anc) => {
openSelectPopover(anc, "尾句強化內容（全 6 類 BS 尾句）", [
["unpreventable_all", "🛡️ 不能被對手的效果防止（無視一切抗性）"],
["unpreventable_except", "🛡️ 不受［指定豁免］以外效果防止"],
["noBurst", "🚫 對手不可因這個／這些效果發動爆裂"],
["colorless", "🌈 視為無色（穿透各色裝甲）"],
["noLeaveField", "⛔ 被破壞的對象不能留在場上"],
["suppressVictimEffects", "🔇 對象不能發揮破壞／召喚時效果或《神託》"]
], tmCurVal, (v) => {
if (v === "colorless" || v === "noBurst" || v === "noLeaveField" || v === "suppressVictimEffects") patchRaw({ modKind: v });
else if (v === "unpreventable_except") patchRaw({ modKind: "unpreventable", mode: "except" });
else patchRaw({ modKind: "unpreventable", mode: "all" });
});
})
);
if (tmCurVal === "unpreventable_except") {
sent.appendChild(makePbChip("action", "＋ 設豁免對象", "選擇仍可防止此效果的來源", (anc) => {
openMultiCheckPopover(anc, "選擇豁免對象（以下來源仍可防止）", BSEE_UNPREV_DEF_OPTS, raw.exceptSources || [], (arr) => patchRaw({ exceptSources: arr }));
}));
}
top.append(sent, acts);
wrap.appendChild(top);
return wrap;
}
if (row.role === "barrier") {
sent.append(
makePbChip("flow", "『這個效果發揮後』", "按 BS 官方規則：先清倉前段所有派生效果與 Ver. 17.0 待機離場，再繼續執行下一句", null)
);
top.append(sent, acts);
wrap.appendChild(top);
if (row.beforeRows && row.beforeRows.length) {
wrap.appendChild(renderSubSlot("前段效果", row.beforeRows, (nxt) => onUpdateRow({ ...row, beforeRows: nxt }), { slotKey: "barrier-before" }));
}
if (row.afterRows && row.afterRows.length) {
wrap.appendChild(renderSubSlot("發揮後執行", row.afterRows, (nxt) => onUpdateRow({ ...row, afterRows: nxt }), { slotKey: "barrier-after" }));
}
return wrap;
}
if (row.role === "param_override") {
const pKey = String(raw.paramKey || "A");
const defV = Number(raw.defaultVal ?? 1);
const ovV = Number(raw.overrideVal ?? 10);
const payAmt = raw.cost?.amount ?? 7;
sent.append(
makePbChip("flow", "只要", "前置改寫條件", null),
makePbChip("action", raw.cost ? `支付 ${payAmt} Cost` : "滿足條件", "點擊修改前置支付費用與改寫數值", (anc) => openPbParamMetaPopover(anc, raw, (nx) => onUpdateRow({ ...row, raw: nx, costRow: nx.cost ? astNodeToPhraseRow(nx.cost) : null }))),
makePbGlue("，這個效果寫有的"),
makePbChip("param", `「${defV}」（#${pKey}）`, "點擊修改預設值與參數名", (anc) => openPbParamMetaPopover(anc, raw, (nx) => onUpdateRow({ ...row, raw: nx, costRow: nx.cost ? astNodeToPhraseRow(nx.cost) : null }))),
makePbGlue("就變更為"),
makePbChip("param", `「${ovV}」`, "點擊修改變更後數值", (anc) => openPbParamMetaPopover(anc, raw, (nx) => onUpdateRow({ ...row, raw: nx, costRow: nx.cost ? astNodeToPhraseRow(nx.cost) : null })))
);
top.append(sent, acts);
wrap.appendChild(top);
wrap.appendChild(renderSubSlot(`▶ 套用參數 #${pKey} 的主語句`, row.bodyRows || [], (nxt) => onUpdateRow({ ...row, bodyRows: nxt }), { slotKey: "param-body" }));
return wrap;
}
if (row.role === "pay_then") {
appendInlineWhenCond(true);
sent.append(makePbChip("flow", "藉由以下代價，使以下結果發生", "BS 卡面「藉由 A，使 B」：只有先完成代價 A，才執行結果 B", null));
top.append(sent, acts);
wrap.appendChild(top);
wrap.append(
renderSubSlot("💰 藉由（代價）", row.costRows || [], (nxt) => onUpdateRow({ ...row, costRows: nxt }), { slotKey: "pay-cost" }),
renderSubSlot("✨ 使（結果）", row.thenRows || [], (nxt) => onUpdateRow({ ...row, thenRows: nxt }), { slotKey: "pay-then" })
);
return wrap;
}
if (row.role === "if") {
const cond = raw.cond || raw.condition || {};
const hasCond = Boolean(cond && Object.keys(cond).length);
const hasElse = Boolean(row.showElse || (row.elseRows && row.elseRows.length));
sent.append(
makePbChip("flow", "如果", "條件分支", null),
makePbChip("ref", hasCond ? summarizeCondShort(cond) : "點此選條件 ▾", "點擊編輯條件（含一鍵常用條件：以效果召喚、自身Core≥3、魂Core在計數區等）", (anc) => openQuickCondPopover(anc, cond, (nc) => patchRaw({ cond: nc, condition: undefined })))
);
if (!hasElse) {
sent.appendChild(makePbChip("action", "＋ 添加「否則」", "條件未達成時改執行另一段效果", () => onUpdateRow({ ...row, showElse: true, elseRows: [] })));
}
if (navOpts.onWrapPrev && !(row.thenRows && row.thenRows.length)) {
sent.appendChild(makePbChip("param", "⬆️ 把上一句移入此條件框", "把上方剛寫好的效果直接收進「✓ 達成時」內執行", navOpts.onWrapPrev));
}
top.append(sent, acts);
wrap.appendChild(top);
wrap.appendChild(renderSubSlot("✓ 達成時", row.thenRows || [], (nxt) => onUpdateRow({ ...row, thenRows: nxt }), { slotKey: "if-then" }));
if (hasElse) {
wrap.appendChild(renderSubSlot("✕ 否則（未達成時）", row.elseRows || [], (nxt) => onUpdateRow({ ...row, elseRows: nxt }), {
slotKey: "if-else",
extraBtn: el("button", { type: "button", className: "bspb-act-btn danger", text: "移除否則", onclick: () => onUpdateRow({ ...row, showElse: false, elseRows: [] }) })
}));
}
return wrap;
}
if (row.role === "gran_release") {
const gq = raw.godQuery || { owner: "self", zones: ["god"], types: ["god", "nexus"], count: 1 };
const gCol = (gq.colors && gq.colors[0]) || "";
const gNames = [...new Set([...(Array.isArray(gq.nameIncludes) ? gq.nameIncludes : []), ...(raw.godName ? [].concat(raw.godName) : [])].filter(Boolean))];
const gNameChip = makePbChip(gNames.length ? "param" : "ref", gNames.length ? `「${gNames.join("/")}」▾` : "＋ 指定創界神卡名", "點擊指定界放對象創界神卡名（例：イザナミ / イザナギ，內嵌本卡原文金色膠囊免打日文）", (anc) => {
openTokPopover(anc, "🏛️ 指定【界放】對象創界神卡名", (pop, close) => {
let curN = [...gNames];
const nmInp = el("input", { className: "bsee-input", value: arrToCsv(curN), placeholder: "點上方本卡原文金色膠囊，例：イザナミ" });
nmInp.oninput = () => { curN = csvToArr(nmInp.value); };
const wrapDiv = el("div", { style: { display: "flex", flexDirection: "column", gap: "6px" } });
const renderPicker = () => {
wrapDiv.replaceChildren(
buildCatalogQuickPickSection({
mode: "name",
getNames: () => curN,
onToggleName: (nm) => {
const s = new Set(curN); if (s.has(nm)) s.delete(nm); else s.add(nm);
curN = [...s]; nmInp.value = curN.join(", "); renderPicker();
}
}),
makeField("創界神卡名包含（可複選，留空不限）", nmInp)
);
};
renderPicker();
pop.append(
wrapDiv,
el("div", { style: { display: "flex", justifyContent: "space-between", gap: "6px", paddingTop: "6px", borderTop: "1px solid rgba(212,177,106,0.22)" } }, [
el("button", { type: "button", className: "bsee-btn danger", text: "不限卡名", onclick: () => { const ng = { ...gq }; delete ng.nameIncludes; close(); patchRaw({ godQuery: ng, godName: undefined }); } }),
el("button", { type: "button", className: "bsee-btn primary", text: "✓ 套用卡名", onclick: () => { const ng = { ...gq }; if (curN.length) ng.nameIncludes = curN; else delete ng.nameIncludes; close(); patchRaw({ godQuery: ng, godName: undefined }); } })
])
);
}, { wide: true });
});
gNameChip.setAttribute("data-bspb-gran-name", gNames.join("/") || "");
sent.append(
makePbChip("target", "自己", "界放限定自己創界神", null),
makePbChip("target", gCol ? `${gCol}色` : "任意屬性", "點擊切換創界神顏色", (anc) => openSelectPopover(anc, "創界神屬性", PB_COLOR_OPTS, gCol, (v) => {
const ng = { ...gq }; if (v) ng.colors = [v]; else delete ng.colors; patchRaw({ godQuery: ng });
})),
makePbChip("target", "創界神Nexus", "點擊進階篩選創界神（系統/卡名等）", (anc) => openQuickQueryFilterPopover(anc, gq, (ng) => patchRaw({ godQuery: ng }))),
gNameChip,
makePbGlue("上"),
makePbChip("action", `${raw.amount || 1} 個 Core`, "點擊調整界放 Core 數量", (anc) => openSelectPopover(anc, "界放 Core 數", [["1", "1 個 Core"], ["2", "2 個 Core"], ["3", "3 個 Core"], ["4", "4 個 Core"]], String(raw.amount || 1), (v) => patchRaw({ amount: Number(v) || 1 }))),
makePbChip("flow", "只要放置在", "界放支付動作", null),
makePbChip("target", "這張Spirit上", "移動至本卡", null)
);
top.append(sent, acts);
wrap.appendChild(top);
wrap.appendChild(renderSubSlot("✨ 界放達成時發揮", row.thenRows || [], (nxt) => onUpdateRow({ ...row, thenRows: nxt }), { slotKey: "gran-then" }));
return wrap;
}
if (row.role === "repeat") {
const repLbl = raw.timesExpr ? `🔁 ${describeFormulaZh(raw.timesExpr)}（重複） ▾` : `🔁 重複 ${raw.times || 2} 次 ▾`;
sent.append(
makePbChip("flow", repLbl, "點擊設定「每有 N 個 Core／手牌／計數值計 1 次」或固定次數", (anc) => openTokPopover(anc, "🔁 設定重複次數／每有 N 個 Core・張計 1 次", (pop, close) => {
const mk = (lbl, fn) => el("button", { type: "button", className: "bsee-btn", style: { textAlign: "left", width: "100%" }, text: lbl, onclick: () => { close(); fn(); } });
const perVarSel = el("select", { className: "bsee-select" }, [
["ownFieldCores()", "🔵 自己場上 Core 數"],
["oppFieldCores()", "🔵 對手場上 Core 數"],
["selfCores()", "🔵 這張卡上 Core 數"],
["ownGodCores()", "🔵 自己創界神 Core 數"],
["ownReserveCores()", "🔵 自己預備區 Core 數"],
["ownTrashCores()", "🔵 自己廢棄區 Core 數"],
["ownHandCount()", "🖐️ 自己手牌張數"],
["enemyHandCount()", "🖐️ 對手手牌張數"],
["ownOpenhandCount()", "🖐️ 自己手元張數"],
["ownCount()", "💎 自己計數值"],
["oppLife()", "❤️ 對手生命值 Core 數"],
["ownLife()", "❤️ 自己生命值 Core 數"]
].map(([v, l]) => el("option", { value: v, text: l })));
const perDivInp = el("input", { className: "bsee-input", type: "number", min: "1", max: "20", value: "2", style: { width: "62px" } });
const perRow = el("div", { style: { display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap", padding: "6px 8px", border: "1px solid rgba(56,189,248,0.45)", borderRadius: "4px", background: "rgba(12,42,64,0.45)" } }, [
perVarSel,
el("span", { style: { fontSize: "12px", fontWeight: "800", color: "#e0f2fe" }, text: "每有" }),
perDivInp,
el("span", { style: { fontSize: "12px", fontWeight: "800", color: "#e0f2fe" }, text: "計 1 次" }),
el("button", {
type: "button", className: "bsee-btn primary", text: "✓ 套用",
onclick: () => {
const v = perVarSel.value;
const d = Math.max(1, Number(perDivInp.value || 1));
close();
patchRaw({ timesExpr: d === 1 ? v : `floor(${v} / ${d})`, times: undefined });
}
})
]);
pop.append(
el("div", { style: { fontSize: "11px", fontWeight: "900", color: "#7dd3fc" }, text: "🔵 快速拼砌「每有 N 個 Core／張計 1 次」（免打公式）" }),
perRow,
el("div", { style: { fontSize: "11px", fontWeight: "900", color: "#fde68a", marginTop: "4px" }, text: "⚡ 常見 BS 一鍵範本" }),
el("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "4px" } }, [
mk("🔵 自己場上每有 2 個 Core 計 1 次", () => patchRaw({ timesExpr: "floor(ownFieldCores() / 2)", times: undefined })),
mk("🔵 自己場上每有 3 個 Core 計 1 次", () => patchRaw({ timesExpr: "floor(ownFieldCores() / 3)", times: undefined })),
mk("🔵 這張卡上每 1 個 Core 計 1 次", () => patchRaw({ timesExpr: "selfCores()", times: undefined })),
mk("❤️ 對手生命值每 1 個 Core 計 1 次", () => patchRaw({ timesExpr: "oppLife()", times: undefined })),
mk("🖐️ 自己每有 3 張手牌計 1 次", () => patchRaw({ timesExpr: "floor(ownHandCount() / 3)", times: undefined })),
mk("💎 自己計數值每 2 計 1 次", () => patchRaw({ timesExpr: "floor(ownCount() / 2)", times: undefined }))
]),
mk("📊 進階自訂公式（開啟完整白話公式器）…", () => openFormulaBuilderPopover(anc, raw.timesExpr || "", "重複執行次數", (fx) => patchRaw(fx ? { timesExpr: fx, times: undefined } : { timesExpr: undefined, times: 2 }))),
el("div", { style: { fontSize: "11px", fontWeight: "900", color: "#7dd3fc", marginTop: "4px" }, text: "固定重複次數" }),
el("div", { style: { display: "flex", gap: "6px", flexWrap: "wrap" } }, [2, 3, 4, 5].map(n => el("button", {
type: "button", className: "bspb-cat-pill" + (!raw.timesExpr && Number(raw.times || 2) === n ? " is-picked" : ""),
text: `${n} 次`, onclick: () => { close(); patchRaw({ times: n, timesExpr: undefined }); }
})))
);
}, { wide: true }))
);
top.append(sent, acts);
wrap.appendChild(top);
wrap.appendChild(renderSubSlot("🔁 每次執行的效果", row.bodyRows || [], (nxt) => onUpdateRow({ ...row, bodyRows: nxt }), { slotKey: "repeat-body" }));
return wrap;
}
if (row.role === "choose") {
const optList = Array.isArray(row.optionRows) && row.optionRows.length ? row.optionRows : [[], []];
sent.append(
makePbChip("flow", `⚖️ 或者（多選一：共 ${optList.length} 項）`, "從以下選項中選擇 1 項執行", null),
makePbChip("action", "＋ 新增「或者」選項", "再追加 1 個空白可選分支", () => {
const nextOpts = optList.map(a => [...a]);
nextOpts.push([]);
onUpdateRow({ ...row, optionRows: nextOpts });
})
);
top.append(sent, acts);
wrap.appendChild(top);
const gridBox = el("div", { className: "bspb-choose-grid" });
optList.forEach((optRs, oi) => {
const col = el("div", { className: "bspb-choose-col" });
col.appendChild(renderSubSlot(`選項 ${oi + 1}`, optRs, (nxtList) => {
const nextOpts = optList.map((a, k) => k === oi ? nxtList : [...a]);
onUpdateRow({ ...row, optionRows: nextOpts });
}, {
slotKey: `choose-opt-${oi}`,
extraBtn: optList.length > 2 ? el("button", {
type: "button", className: "bspb-act-btn danger", text: "刪除此選項",
onclick: () => {
const nextOpts = optList.filter((_, k) => k !== oi);
onUpdateRow({ ...row, optionRows: nextOpts });
}
}) : null
}));
gridBox.appendChild(col);
});
wrap.appendChild(gridBox);
return wrap;
}
if (raw.op === "MOVE_CARDS" && raw.mode === "reveal_deck") {
appendInlineWhenCond(false);
const slots = Array.isArray(raw.pickSlots) ? raw.pickSlots : [];
const restMap = { bottom: "卡組底", top: "卡組頂", top_or_bottom: "自選頂/底", trash: "廢棄區", hand: "加入手牌" };
const pickDestMap = { hand: "加入手牌", openhand: "放置手元區", field: raw.pickTo?.freePlay ? "免費召喚/配置" : "召喚/配置", trash: "廢棄區" };
sent.append(
makePbChip("mod", raw.optional ? "可以 ▾" : "須 ▾", "切換「可以（可選）」⇄「須（強制）」", () => patchRaw({ optional: !raw.optional })),
makePbGlue("從自己卡組上公開"),
el("span", { className: "bspb-stepper" }, [
el("button", { type: "button", className: "bspb-step-btn", text: "−", onclick: () => patchRaw({ revealCount: Math.max(1, Number(raw.revealCount || 3) - 1) }) }),
el("button", { type: "button", className: "bspb-step-val", text: `${raw.revealCount || 3} 張`, onclick: (ev) => openSelectPopover(ev.currentTarget, "公開張數", [["1", "1 張"], ["2", "2 張"], ["3", "3 張"], ["4", "4 張"], ["5", "5 張"], ["6", "6 張"]], String(raw.revealCount || 3), (v) => patchRaw({ revealCount: Number(v) || 3 })) }),
el("button", { type: "button", className: "bspb-step-btn", text: "+", onclick: () => patchRaw({ revealCount: Math.min(20, Number(raw.revealCount || 3) + 1) }) })
]),
makePbGlue("；")
);
if (!slots.length) {
sent.append(
makePbChip("target", `挑 ${summarizeQueryShort(raw.pickQuery || { count: 1 })} ▾`, "設定公開後挑選對象（卡名／系統／顏色／種類）", (anc) => openQuickQueryFilterPopover(anc, raw.pickQuery || { owner: "self", zones: ["deck"], count: 1, upTo: true }, (nq) => patchRaw({ pickQuery: nq }))),
makePbChip("action", `➔ ${pickDestMap[raw.pickTo?.zone || "hand"] || "加入手牌"} ▾`, "切換挑中卡牌去向", (anc) => openSelectPopover(anc, "挑中去向", [["hand", "加入手牌"], ["openhand", "放置手元區"], ["field_free", "免費召喚／配置"], ["field_pay", "付費召喚／配置"], ["trash", "放置廢棄區"]], raw.pickTo?.zone === "field" ? (raw.pickTo?.freePlay ? "field_free" : "field_pay") : (raw.pickTo?.zone || "hand"), (v) => {
if (v === "field_free") patchRaw({ pickTo: { owner: "self", zone: "field", freePlay: true, reason: "summon" } });
else if (v === "field_pay") patchRaw({ pickTo: { owner: "self", zone: "field", freePlay: false, reason: "summon" } });
else patchRaw({ pickTo: { owner: "self", zone: v, freePlay: false } });
}))
);
} else {
sent.appendChild(makePbChip("ref", `多欄位檢索 (${slots.length} 槽)`, "在下方各欄位點選條件", null));
}
sent.append(
makePbChip("action", "＋ 加挑選欄位", "新增多欄位挑選（例：1張創界神＋1張指定系統）", () => {
const base = slots.length ? [...slots] : [{ label: "欄位 1", max: 1, pickMode: raw.pickTo?.zone || "hand" }];
base.push({ label: `欄位 ${base.length + 1}`, max: 1, pickMode: "hand" });
patchRaw({ pickSlots: base });
}),
makePbGlue("，剩餘 ➔"),
makePbChip("mod", `${restMap[raw.restTo || "bottom"] || raw.restTo} ▾`, "切換未挑中卡牌去向", (anc) => openSelectPopover(anc, "剩餘卡牌去向", [["bottom", "返回卡組底"], ["top", "返回卡組頂"], ["top_or_bottom", "自選卡組頂或底"], ["trash", "捨棄至廢棄區"], ["hand", "全部加入手牌"]], raw.restTo || "bottom", (v) => patchRaw({ restTo: v })))
);
top.append(sent, acts);
wrap.appendChild(top);
if (slots.length) {
const sBox = el("div", { className: "bspb-sub" });
slots.forEach((sl, si) => {
const slColType = `${sl.filterColor || ""}${sl.filterType ? (TYPE_SHORT_MAP[sl.filterType] || sl.filterType) : ""}`;
const slSum = [
sl.max ? `最多${sl.max}張` : "1張",
slColType,
sl.filterFamily?.length ? `系統「${[].concat(sl.filterFamily).join("/")}」` : "",
sl.filterName?.length ? `名含「${[].concat(sl.filterName).join("/")}」` : "",
sl.minCost != null ? `C≥${sl.minCost}` : "",
sl.maxCost != null ? `C≤${sl.maxCost}` : "",
sl.excludeNameContains?.length ? `排除含「${[].concat(sl.excludeNameContains).join("/")}」` : "",
sl.excludeSelfName ? `除「${sl.excludeSelfName}」外` : ""
].filter(Boolean).join("・") || sl.label || `欄位 ${si + 1}`;
const SL_DEST_OPTS = [
["hand", "✋ 加入手牌"],
["deploy", "✨ 免費配置（不支付Cost）"],
["summon", "✨ 免費召喚（不支付Cost）"],
["openhand", "🖐️ 放置到手元區"],
["trash", "🗑️ 放置到廢棄區"]
];
const curSlMode = sl.pickMode || (sl.freePlay && sl.filterType === "nexus" ? "deploy" : (raw.pickTo?.zone || "hand"));
const curSlDestLbl = SL_DEST_OPTS.find(x => x[0] === curSlMode)?.[1] || "✋ 加入手牌";
const slDestChip = makePbChip("action", `➔ ${curSlDestLbl} ▾`, "直接點擊切換此槽挑中卡牌的去向（加入手牌／免費配置／免費召喚／手元／廢棄）", (anc) => {
openSelectPopover(anc, `📦 槽 ${si + 1} 挑中去向`, SL_DEST_OPTS, curSlMode, (v) => {
const ns = slots.map((x, k) => {
if (k !== si) return x;
const nx = { ...x, pickMode: v };
if (v === "deploy" || v === "summon") nx.freePlay = true; else delete nx.freePlay;
return nx;
});
patchRaw({ pickSlots: ns });
});
});
slDestChip.setAttribute("data-bspb-slot-dest", curSlMode);
const rowDiv = el("div", { style: { display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" } }, [
el("span", { className: "bspb-sub-lbl", text: `槽 ${si + 1}：` }),
makePbChip("target", `${slSum} ▾`, "點擊修改此挑選槽位的系統／卡名／種類／顏色／張數", (anc) => openTokPopover(anc, `🔍 編輯公開挑選槽 #${si + 1}`, (pop, close) => {
const dSl = deepClone(sl);
const lbI = el("input", { className: "bsee-input", value: dSl.label || "" });
const mxI = el("input", { className: "bsee-input", type: "number", min: "1", max: "10", value: dSl.max || 1 });
const pmS = el("select", { className: "bsee-select" }, SL_DEST_OPTS.map(([k, l]) => el("option", { value: k, text: l }))); pmS.value = curSlMode;
const tpS = el("select", { className: "bsee-select" }, [el("option", { value: "", text: "不限卡種" }), ...TYPES_LIST.map(([k, l]) => el("option", { value: k, text: l }))]); tpS.value = dSl.filterType || "";
const colI = el("input", { className: "bsee-input", value: dSl.filterColor || "", placeholder: "例: 純紫 / 紅 / 綠" });
const famI = el("input", { className: "bsee-input", value: arrToCsv(dSl.filterFamily), placeholder: "系統（逗號分隔）" });
const nmI = el("input", { className: "bsee-input", value: arrToCsv(dSl.filterName), placeholder: "卡名包含（逗號分隔）" });
const exContI = el("input", { className: "bsee-input", value: arrToCsv(dSl.excludeNameContains), placeholder: "例: ゴッドシーカー, パイオニア（逗號分隔）" });
const minCI = el("input", { className: "bsee-input", type: "number", min: "0", max: "20", value: dSl.minCost ?? "", placeholder: "例: 4（Cost 4 或以上）" });
const maxCI = el("input", { className: "bsee-input", type: "number", min: "0", max: "20", value: dSl.maxCost ?? "", placeholder: "例: 6（Cost 6 或以下）" });
const exI = el("input", { className: "bsee-input", value: dSl.excludeSelfName || "", placeholder: "排除精確卡名" });
pop.append(
buildCatalogQuickPickSection({
mode: "both",
getFamilies: () => csvToArr(famI.value),
getNames: () => csvToArr(nmI.value),
onToggleFamily: (f) => { const s = new Set(csvToArr(famI.value)); if (s.has(f)) s.delete(f); else s.add(f); famI.value = [...s].join(", "); },
onToggleName: (n) => { const s = new Set(csvToArr(nmI.value)); if (s.has(n)) s.delete(n); else s.add(n); nmI.value = [...s].join(", "); }
}),
makeField("挑中卡牌去向（加入手牌／免費配置／免費召喚…）", pmS),
makeField("欄位名稱", lbI), makeField("最多張數", mxI), makeField("限定卡種", tpS),
makeField("顏色／純色", colI), makeField("系統", famI), makeField("卡名包含", nmI),
makeField("最低 Cost (minCost)", minCI), makeField("最高 Cost (maxCost)", maxCI),
makeField("排除卡名包含（沒有含有）", exContI), makeField("排除精確卡名", exI),
el("button", { type: "button", className: "bsee-btn primary", text: "✓ 套用槽位", onclick: () => {
const nx = { ...dSl, label: lbI.value.trim() || `欄位 ${si + 1}`, max: Math.max(1, Number(mxI.value || 1)), pickMode: pmS.value };
if (pmS.value === "deploy" || pmS.value === "summon") nx.freePlay = true; else delete nx.freePlay;
if (tpS.value) nx.filterType = tpS.value; else delete nx.filterType;
if (colI.value.trim()) nx.filterColor = colI.value.trim(); else delete nx.filterColor;
const fa = csvToArr(famI.value); if (fa.length) nx.filterFamily = fa; else delete nx.filterFamily;
const na = csvToArr(nmI.value); if (na.length) nx.filterName = na; else delete nx.filterName;
const ec = csvToArr(exContI.value); if (ec.length) nx.excludeNameContains = ec; else delete nx.excludeNameContains;
if (minCI.value !== "") nx.minCost = Number(minCI.value); else delete nx.minCost;
if (maxCI.value !== "") nx.maxCost = Number(maxCI.value); else delete nx.maxCost;
if (exI.value.trim()) nx.excludeSelfName = exI.value.trim(); else delete nx.excludeSelfName;
const ns = slots.map((x, k) => k === si ? nx : x);
close(); patchRaw({ pickSlots: ns });
} })
);
}, { wide: true })),
slDestChip,
el("button", { type: "button", className: "bspb-act-btn danger", text: "✕", title: "刪除此槽位", onclick: () => {
const rem = slots.filter((_, k) => k !== si);
patchRaw({ pickSlots: rem.length ? rem : undefined });
} })
]);
sBox.appendChild(rowDiv);
});
wrap.appendChild(sBox);
}
return wrap;
}
if (raw.op === "MOVE_CARDS" && raw.mode !== "reveal_deck") {
const q = raw.query || makeDefaultQuery("opponent");
const to = raw.to || { owner: "card_owner", zone: "openhand" };
const SPECIAL_REF_CARDS = { "$self": "🃏 這張卡自身", "$payload.card": "⚡ 該對象卡牌（被破壞／捨棄的卡）", "$payload.sourceCard": "⚡ 觸發此事件的己方卡牌", "$prevTargets": "📌 前步指定的對象" };
const isSpecialRefCard = Boolean(q.card && SPECIAL_REF_CARDS[q.card]);
const tVal = Array.isArray(q.types) ? q.types.join(",") : "";
const isDeckSrc = Array.isArray(q.zones) && q.zones.includes("deck");
const wrapAsParam = (defCount) => {
const taggedBody = { ...raw, query: { ...q, count: defCount, countParam: "A" } };
const paramNode = {
type: "PARAM_OVERRIDE",
paramKey: "A",
defaultVal: defCount,
overrideVal: Math.max(defCount + 1, 10),
optional: true,
cost: { op: "MOVE_CORES", from: { owner: "self", zone: "pay_cost" }, to: { owner: "self", zone: "trash_core" }, amount: 7, optional: false, text: "支付 7 Cost" },
body: taggedBody,
text: `只要支付 7 Cost，將寫有的「${defCount}張」變更為「${Math.max(defCount + 1, 10)}張」`
};
onUpdateRow(astNodeToPhraseRow(paramNode));
};
const PB_RICH_DEST_OPTS = [
["destroy", "💥 破壞 ➔ 廢棄區"],
["discard", "🗑️ 捨棄 ➔ 廢棄區"],
["openhand", "🖐️ 放置在 ➔ 手元區"],
["hand", "↩️ 返回／加入 ➔ 手牌"],
["deck_bottom", "⬇️ 返回 ➔ 卡組底"],
["deck_top", "⬆️ 返回 ➔ 卡組頂"],
["free_summon", "✨ 免費召喚 ➔ 場上"],
["all_red_summon", "✨ 全減輕召喚（減輕全滿足）➔ 場上"],
["free_manifest", "✨ 免魂Core《顯現》 ➔ 場上"],
["free_deploy", "🏰 免費配置 ➔ 場上 (Nexus)"],
["free_deploy_god", "🏛️ 免費配置 ➔ 創界神區"],
["pay_summon", "💎 付固定 Cost 召喚 ➔ 場上"],
["exclude", "🚫 除外 ➔ 除外區"],
["burst_set", "🃏 作為爆裂設置（覆蓋）"],
["mirage_set", "🌌 作為幻境設置（表側）"]
];
const curDestKey = to.zone === "trash" ? (to.reason === "destroy" ? "destroy" : "discard")
: (to.zone === "god" ? "free_deploy_god"
: (to.zone === "field" ? (to.asManifest ? "free_manifest" : (to.allReductionsSatisfied ? "all_red_summon" : (to.fixedCost != null || to.payCost > 0 ? "pay_summon" : (to.reason === "deploy" ? "free_deploy" : "free_summon"))))
: (to.zone === "burst" ? (to.asMirage ? "mirage_set" : "burst_set") : (to.zone || "openhand"))));
const richDestLabel = (() => {
if (curDestKey === "pay_summon") return `💎 付 ${to.fixedCost ?? to.payCost ?? 1} Cost 召喚 ➔ 場上`;
return PB_RICH_DEST_OPTS.find(x => x[0] === curDestKey)?.[1] || pbDestActionLabel(to);
})();
appendInlineWhenCond(false);
const defMcTag = to.zone === "exclude" ? "exclude" : (to.zone === "trash" && to.reason === "destroy" ? "destroy" : (["hand", "openhand", "deck_bottom", "deck_top"].includes(to.zone) ? "bounce" : "any"));
if (isSpecialRefCard) {
const refShortMap = { "$self": "這張卡自身", "$payload.card": "⚡ 該對象卡牌", "$payload.sourceCard": "⚡ 觸發的己方卡牌", "$prevTargets": "📌 前步指定的對象" };
sent.append(
makePbChip("target", `${refShortMap[q.card] || "這張卡自身"} ▾`, "點擊切換單卡動態參照（這張卡自身／該對象卡牌／觸發的己方卡牌／前步指定對象）或改為篩選其他卡牌", (anc) => openSelectPopover(anc, "🎯 選擇目標對象模式", [
["$self", "🃏 這張卡自身 ($self)"],
["$payload.card", "⚡ 該對象卡牌（被破壞／捨棄／移離的該張卡）"],
["$payload.sourceCard", "⚡ 觸發此事件的己方卡牌 ($payload.sourceCard)"],
["$prevTargets", "📌 前步指定的對象 ($prevTargets)"],
["filter", "🔍 改為篩選其他區域卡牌…"]
], q.card, (v) => {
if (v === "filter") patchRaw({ query: makeDefaultQuery("opponent") });
else patchRaw({ query: { card: v } });
}))
);
} else {
const mcStepper = el("span", { className: "bspb-stepper" }, [
!q.all && el("button", { type: "button", className: "bspb-step-btn", title: "張數 -1", text: "−", onclick: () => patchRaw({ query: { ...q, count: Math.max(1, Number(q.count || 1) - 1) } }) }),
el("button", { type: "button", className: "bspb-step-val", style: { color: q.countParam ? "#fef08a" : "#bae6fd" }, title: "點擊設定張數／最多 N 張／全部／或設為變數 #A", text: pbCountLabel(q), onclick: (ev) => openPbCountPopover(ev.currentTarget, q, (nq) => patchRaw({ query: nq }), wrapAsParam) }),
!q.all && el("button", { type: "button", className: "bspb-step-btn", title: "張數 +1", text: "+", onclick: () => patchRaw({ query: { ...q, count: Math.min(20, Number(q.count || 1) + 1) } }) })
]);
sent.append(
makePbChip("target", PB_OWNER_LBL[q.owner || "opponent"] || "對手", "點擊切換對象陣營，或改為這張卡自身／該對象卡牌", (anc) => openSelectPopover(anc, "對象陣營或動態參照", [...PB_OWNER_OPTS, ["$self", "🃏 這張卡自身 ($self)"], ["$payload.card", "⚡ 該對象卡牌 ($payload.card)"], ["$payload.sourceCard", "⚡ 觸發的己方卡牌 ($payload.sourceCard)"]], q.owner || "opponent", (v) => { if (v.startsWith("$")) patchRaw({ query: { card: v } }); else patchRaw({ query: { ...q, owner: v } }); })),
mcStepper
);
if (isDeckSrc) {
sent.appendChild(makePbChip("ref", q.position === "bottom" ? "卡組下方 ▾" : "卡組上方 ▾", "切換從卡組上方或下方抽取／捨棄", (anc) => openSelectPopover(anc, "卡組位置", [["top", "卡組上方 (top)"], ["bottom", "卡組下方 (bottom)"]], q.position || "top", (v) => patchRaw({ query: { ...q, position: v } }))));
}
const hasExtraDeckFilter = isDeckSrc && Boolean(q.families?.length || q.nameIncludes?.length || q.colors?.length || q.pureColor || q.minCost != null || q.maxCost != null || q.types?.length);
if (!isDeckSrc || hasExtraDeckFilter) {
sent.append(
makePbChip("target", pbTypesLabel(q.types), "點擊切換卡種（Spirit / Ultimate / Nexus 等）", (anc) => openSelectPopover(anc, "目標卡種", PB_TYPE_OPTS, tVal, (v) => {
const nq = { ...q }; if (v) nq.types = v.split(","); else delete nq.types; patchRaw({ query: nq });
})),
makePbChip("ref", `篩選(${summarizeQueryShort(q)}) ▾`, "點擊開啟選卡器（本卡原文＋卡池系統／卡名即點即揀・BP・Cost・區域・狀態・OR複合）", (anc) => openQuickQueryFilterPopover(anc, q, (nq) => patchRaw({ query: nq })))
);
} else {
sent.appendChild(makePbChip("ref", "⚙️ 篩選 ▾", "點擊設定進階抽牌／破棄條件", (anc) => openQuickQueryFilterPopover(anc, q, (nq) => patchRaw({ query: nq }))));
}
}
sent.append(
makePbChip("mod", raw.optional ? "可以 ▾" : "須 ▾", "點擊切換「須（強制）」⇄「可以（可選）」", () => patchRaw({ optional: !raw.optional })),
makePbChip("action", `${richDestLabel} ▾`, "點擊切換執行動作與去向（破壞／捨棄／免費召喚／免費配置／手元／回手／卡組底／除外等）", (anc) => openSelectPopover(anc, "移動動作與去向", PB_RICH_DEST_OPTS, curDestKey, (v) => {
const ow = v.startsWith("free_") || v === "pay_summon" || v === "burst_set" || v === "mirage_set" ? "self" : (to.owner || "card_owner");
if (v === "destroy") patchRaw({ to: { owner: ow, zone: "trash", reason: "destroy" } });
else if (v === "discard") patchRaw({ to: { owner: q.owner === "self" ? "self" : ow, zone: "trash" } });
else if (v === "free_summon") patchRaw({ to: { owner: "self", zone: "field", reason: "summon", freePlay: true } });
else if (v === "all_red_summon") patchRaw({ to: { owner: "self", zone: "field", reason: "summon", allReductionsSatisfied: true } });
else if (v === "free_manifest") patchRaw({ to: { owner: "self", zone: "field", reason: "manifest", asManifest: true, freePlay: true } });
else if (v === "free_deploy") patchRaw({ to: { owner: "self", zone: "field", reason: "deploy", freePlay: true } });
else if (v === "free_deploy_god") patchRaw({ to: { owner: "self", zone: "god", reason: "deploy", freePlay: true } });
else if (v === "pay_summon") patchRaw({ to: { owner: "self", zone: "field", reason: "summon", fixedCost: 1 } });
else if (v === "burst_set") patchRaw({ to: { owner: "self", zone: "burst", faceDown: true } });
else if (v === "mirage_set") patchRaw({ to: { owner: "self", zone: "burst", faceDown: false, asMirage: true } });
else patchRaw({ to: { owner: ow, zone: v } });
}))
);
const isOppHandMove = Boolean(q.owner === "opponent" && Array.isArray(q.zones) && (q.zones.includes("hand") || q.zones.includes("openhand")));
if (isOppHandMove) {
const curPickMode = raw.peekAndPick ? "peek" : (raw.blindPick ? "blind" : (raw.chooser === "opponent" ? "opp" : "normal"));
const pickLbl = curPickMode === "peek" ? "👁️ 檢視對手手牌/手元並自選 ▾"
: (curPickMode === "blind" ? "🙈 不觀看內容盲選 ▾"
: (curPickMode === "opp" ? "👤 由對手自行選擇 ▾" : "＋ 👁️ 檢視／盲選／對手自選"));
const bpChip = makePbChip(curPickMode === "normal" ? "ref" : "param", pickLbl, "設定挑選對手手牌／手元方式（檢視並自選／不看內容盲選／由對手自行選擇）", (anc) => {
openSelectPopover(anc, "👁️ 選擇對手手牌／手元的方式", [
["peek", "👁️ 檢視對手所有手牌／手元並由自己挑選 (peekAndPick)"],
["blind", "🙈 自己以不觀看內容方式隨機盲選 (blindPick)"],
["opp", "👤 由對手自行選擇其手牌 (chooser: opponent)"],
["normal", "一般選取（無特殊限制）"]
], curPickMode, (v) => {
if (v === "peek") patchRaw({ peekAndPick: true, blindPick: undefined, chooser: "self" });
else if (v === "blind") patchRaw({ peekAndPick: undefined, blindPick: true, chooser: "self" });
else if (v === "opp") patchRaw({ peekAndPick: undefined, blindPick: undefined, chooser: "opponent" });
else patchRaw({ peekAndPick: undefined, blindPick: undefined, chooser: undefined });
});
});
if (curPickMode === "normal") bpChip.classList.add("is-add-hint");
bpChip.setAttribute("data-bspb-blind-pick", curPickMode);
sent.appendChild(bpChip);
}
if (["free_summon", "pay_summon", "free_deploy", "free_deploy_god"].includes(curDestKey)) {
const supOra = Boolean(to.suppressOracle);
const supSum = Boolean(to.suppressOnSummon);
const hasSup = supOra || supSum;
const supLbl = supOra && supSum ? "🔇 不觸發《神託》＆召喚時"
: (supOra ? "🔇 不觸發《神託》" : (supSum ? "🔇 不觸發召喚時效果" : "＋ 🔇 禁神託／召喚時"));
const openSupPop = (anc) => openTokPopover(anc, "🔇 限制此召喚／配置效果的後續觸發", (pop, close) => {
const mk = (t, patchTo) => el("button", { type: "button", className: "bsee-btn", style: { textAlign: "left", width: "100%" }, text: t, onclick: () => { close(); patchRaw({ to: { ...to, ...patchTo } }); } });
pop.append(
mk("✓ 一般（正常觸發《神託》與召喚時效果）", { suppressOracle: undefined, suppressOnSummon: undefined }),
mk("🔇 《神託》效果不能以這個效果發揮", { suppressOracle: true, suppressOnSummon: undefined }),
mk("🔇 召喚時／配置時效果不能以這個效果發揮", { suppressOracle: undefined, suppressOnSummon: true }),
mk("🔇 《神託》與召喚時效果皆不能發揮", { suppressOracle: true, suppressOnSummon: true })
);
});
if (hasSup) {
const supPill = el("span", { className: "bspb-unprev-pill", "data-bspb-suppress-oracle": "1" }, [
makePbChip("param", supLbl, "點擊修改是否禁止觸發《神託》或召喚時效果", openSupPop),
el("button", { type: "button", className: "bspb-prefix-pill-x", title: "恢復正常觸發", text: "✕", onclick: (ev) => { ev.stopPropagation(); patchRaw({ to: { ...to, suppressOracle: undefined, suppressOnSummon: undefined } }); } })
]);
sent.appendChild(supPill);
} else {
const supBtn = makePbChip("ref", supLbl, "點擊設定「《神託》效果不能以這個效果發揮」或「召喚時效果不能發揮」", openSupPop);
supBtn.classList.add("is-add-hint");
supBtn.setAttribute("data-bspb-suppress-oracle", "0");
sent.appendChild(supBtn);
}
}
if (curDestKey === "pay_summon") {
const curFc = Number(to.fixedCost ?? to.payCost ?? 1);
sent.appendChild(makePbChip("param", `💎 支付 ${curFc} Cost ▾`, "點擊更改召喚所需支付的固定 Cost", (anc) => {
openSelectPopover(anc, "選擇固定支付 Cost", [["0", "0 Cost (免費)"], ["1", "1 Cost"], ["2", "2 Cost"], ["3", "3 Cost"], ["4", "4 Cost"], ["5", "5 Cost"]], String(curFc), (v) => {
const n = Number(v);
if (n <= 0) patchRaw({ to: { owner: "self", zone: "field", reason: "summon", freePlay: true } });
else patchRaw({ to: { owner: "self", zone: "field", reason: "summon", fixedCost: n } });
});
}));
sent.lastChild.setAttribute("data-bspb-fixed-cost", String(curFc));
}
if (!isSpecialRefCard && (q.owner !== "self" || raw.unpreventableRule || raw.unpreventable)) {
appendInlineUnpreventableChip(defMcTag);
}
} else if (raw.op === "MOVE_CORES") {
const f = raw.from || {};
const t = raw.to || {};
if (f.zone === "pay_cost") {
sent.append(
makePbChip("action", `支付 ${raw.amount || 1} Cost`, "效果內固定 Cost 支付（不可減輕）", (anc) => openSelectPopover(anc, "支付 Cost 數量", [["1", "1 Cost"], ["2", "2 Cost"], ["3", "3 Cost"], ["5", "5 Cost"], ["7", "7 Cost"], ["10", "10 Cost"]], String(raw.amount || 7), (v) => patchRaw({ amount: Number(v) || 1 }))),
makePbGlue("（不可減輕，移至廢棄區）")
);
} else {
const formatCoreEp = (ep, isDst) => {
if (!ep || typeof ep !== "object") return isDst ? "這張卡上" : "空間";
if (ep.card === "$self") return isDst ? "這張卡上" : "這張卡";
if (ep.query) return `${summarizeQueryShort(ep.query)}${isDst ? "上" : ""}`;
const zLbl = PB_ZONE_LBL[ep.zone] || (isDst ? "預備區" : "空間");
const owPfx = (ep.zone && ep.zone !== "space") ? (ep.owner === "opponent" ? "對手" : "自己") : "";
return `${owPfx}${zLbl}`;
};
const openCoreEpMenu = (anc, title, curEp, isFrom, onSet) => openTokPopover(anc, title, (pop, close) => {
if (curEp?.query) {
pop.appendChild(el("button", {
type: "button", className: "bsee-btn primary", style: { width: "100%", textAlign: "left" },
text: "🎯 編輯目前卡牌條件（卡名／系統／創界神／種類…）",
onclick: () => { close(); openQuickQueryFilterPopover(anc, curEp.query, (nq) => onSet({ query: nq })); }
}));
}
const mkOpt = (lbl, fn) => el("button", { type: "button", className: "bsee-btn", style: { textAlign: "left", padding: "5px 8px" }, text: lbl, onclick: () => { close(); fn(); } });
pop.appendChild(el("div", { style: { fontSize: "10.5px", fontWeight: "900", color: "#38bdf8" }, text: "直接選擇區域／自身（完全對稱）" }));
const zoneBtns = [
mkOpt("🌌 空間", () => onSet({ zone: "space" })),
mkOpt("🃏 這張卡自身", () => onSet({ card: "$self" })),
mkOpt("💎 自己預備區", () => onSet({ owner: "self", zone: "reserve" })),
mkOpt("🗑️ 自己廢棄區", () => onSet({ owner: "self", zone: "trash_core" })),
mkOpt("❤️ 自己生命值區", () => onSet({ owner: "self", zone: "life" })),
mkOpt("⚡ 自己計數區", () => onSet({ owner: "self", zone: "count" })),
mkOpt("💎 對手預備區", () => onSet({ owner: "opponent", zone: "reserve" })),
mkOpt("🗑️ 對手廢棄區", () => onSet({ owner: "opponent", zone: "trash_core" })),
mkOpt("❤️ 對手生命值區", () => onSet({ owner: "opponent", zone: "life" }))
];
if (isFrom) {
zoneBtns.unshift(
mkOpt("⚔️ 對手場上任意卡牌（跨卡分配 Core）", () => onSet({ owner: "opponent", zone: "field_any" })),
mkOpt("⚔️ 自己場上任意卡牌（跨卡分配 Core）", () => onSet({ owner: "self", zone: "field_any" }))
);
zoneBtns.push(mkOpt("💰 支付固定 Cost", () => onSet({ owner: "self", zone: "pay_cost" })));
}
pop.appendChild(el("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "5px" } }, zoneBtns));
pop.appendChild(el("div", { style: { fontSize: "10.5px", fontWeight: "900", color: "#34d399", marginTop: "4px" }, text: "指定卡牌對象（卡池即點即揀卡名／系統／創界神）" }));
pop.appendChild(el("div", { style: { display: "flex", flexDirection: "column", gap: "5px" } }, [
mkOpt("🎯 自己指定卡牌（卡名／系統／場上＋創界神…）", () => {
const initQ = { owner: "self", zones: ["field", "god"], count: 1 };
onSet({ query: initQ });
openQuickQueryFilterPopover(anc, initQ, (nq) => onSet({ query: nq }));
}),
mkOpt("🏛️ 自己創界神 Nexus（可篩卡名／純色）", () => {
const initQ = { owner: "self", zones: ["god"], types: ["god", "nexus"], count: 1 };
onSet({ query: initQ });
openQuickQueryFilterPopover(anc, initQ, (nq) => onSet({ query: nq }));
}),
mkOpt("🎯 對手指定卡牌（場上／創界神…）", () => {
const initQ = { owner: "opponent", zones: ["field", "god"], count: 1 };
onSet({ query: initQ });
openQuickQueryFilterPopover(anc, initQ, (nq) => onSet({ query: nq }));
}),
mkOpt("🏛️ 雙方創界神 Nexus（自己或對手任選 1 張）", () => {
const initQ = { owner: "any", zones: ["god"], types: ["god", "nexus"], count: 1 };
onSet({ query: initQ });
openQuickQueryFilterPopover(anc, initQ, (nq) => onSet({ query: nq }));
})
]));
}, { wide: true });
appendInlineWhenCond(false);
const fTxt = formatCoreEp(f, false);
const tTxt = formatCoreEp(t, true);
const amtDisplay = raw.all ? "全部 Core"
: (raw.amountBy ? `依「${(raw.amountBy.families || []).join("/") || "場上"}」卡數(最多${raw.amountBy.maxCount ?? raw.amountBy.maxCap ?? 3})`
: (raw.amountExpr ? `📊 ${describeFormulaZh(raw.amountExpr)} 個 Core` : `${raw.upTo ? "最多 " : ""}${raw.amount || 1} 個 Core`));
sent.append(
makePbChip("mod", raw.optional ? "可以 ▾" : "須 ▾", "點擊切換「須（強制）」⇄「可以（可選）」", () => patchRaw({ optional: !raw.optional })),
makePbGlue("從"),
makePbChip("target", `${fTxt} ▾`, "點擊切換 Core 來源（空間／這張卡／自己或對手預備區・廢棄區・生命值・指定卡牌…）", (anc) => openCoreEpMenu(anc, "Core 來源位置", f, true, (nf) => patchRaw({ from: nf }))),
makePbGlue("將"),
el("span", { className: "bspb-stepper" }, [
!raw.all && !raw.amountBy && !raw.amountExpr && el("button", { type: "button", className: "bspb-step-btn", title: "Core 數 -1", text: "−", onclick: () => patchRaw({ amount: Math.max(1, Number(raw.amount || 1) - 1) }) }),
el("button", { type: "button", className: "bspb-step-val", title: "點擊設定固定數／全部／最多N個／依場上卡數／公式", text: amtDisplay, onclick: (ev) => openTokPopover(ev.currentTarget, "💎 Core 數量與計算方式", (pop, close) => {
const fAmt = el("input", { className: "bsee-input", type: "number", min: "1", max: "99", value: raw.amount ?? 1 });
const upCb = el("input", { type: "checkbox" }); upCb.checked = Boolean(raw.upTo);
const allCb = el("input", { type: "checkbox" }); allCb.checked = Boolean(raw.all);
const exSoulCb = el("input", { type: "checkbox" }); exSoulCb.checked = Boolean(f.excludeSoul);
let fxVal = raw.amountExpr || "";
const fxRow = makeFormulaInputRow(fxVal, "選填動態公式（如 floor(ownFieldCores() / 2)）", (v) => { fxVal = v; }, "Core 數量公式");
const coreQuickPills = el("div", { style: { display: "flex", gap: "4px", flexWrap: "wrap", marginBottom: "4px" } }, [
["🔵 己方場上每2Core計1", "floor(ownFieldCores() / 2)"],
["🔵 己方場上每3Core計1", "floor(ownFieldCores() / 3)"],
["🔵 自身Core數", "selfCores()"],
["💎 己方計數值", "ownCount()"],
["🖐️ 己方手元每2計1", "floor(ownOpenhandCount() / 2)"]
].map(([ql, qexpr]) => el("button", {
type: "button",
className: "bspb-cat-pill" + (fxVal === qexpr ? " is-picked" : ""),
text: ql,
onclick: (ev2) => { ev2.stopPropagation(); fxVal = qexpr; fxRow.input.value = qexpr; allCb.checked = false; }
})));
pop.append(
el("div", { style: { fontSize: "11px", fontWeight: "900", color: "#7dd3fc" }, text: "⚡ 依 Core／場上數動態計算（一撳即入）" }),
coreQuickPills,
makeField("固定個數（無公式時用）", fAmt),
el("div", { className: "bsee-checks" }, [
el("label", {}, [upCb, "最多 (upTo)"]),
el("label", {}, [allCb, "全部 Core (all)"]),
el("label", {}, [exSoulCb, "排除 [魂Core]"])
]),
makeField("動態公式（留空用固定數）", fxRow.wrap),
el("button", { type: "button", className: "bsee-btn primary", text: "✓ 套用", onclick: () => {
const nx = { ...raw, from: { ...f, ...(exSoulCb.checked ? { excludeSoul: true } : {}) } };
if (!exSoulCb.checked) delete nx.from.excludeSoul;
if (allCb.checked) { nx.all = true; nx.amount = 99; delete nx.amountExpr; delete nx.upTo; }
else if (fxVal.trim()) { delete nx.all; nx.amountExpr = fxVal.trim(); }
else { delete nx.all; delete nx.amountExpr; nx.amount = Math.max(1, Number(fAmt.value || 1)); if (upCb.checked) nx.upTo = true; else delete nx.upTo; }
close(); onUpdateRow({ ...row, raw: nx });
} })
);
}) }),
!raw.all && !raw.amountBy && !raw.amountExpr && el("button", { type: "button", className: "bspb-step-btn", title: "Core 數 +1", text: "+", onclick: () => patchRaw({ amount: Math.min(20, Number(raw.amount || 1) + 1) }) })
]),
makePbChip("action", `移至 ➔ ${tTxt} ▾`, "點擊切換放置目標（空間／這張卡／自己或對手廢棄區・預備區・生命值・指定卡牌…）", (anc) => openCoreEpMenu(anc, "Core 放置目標", t, false, (nt) => patchRaw({ to: nt }))),
t.query && (() => {
const isDist = Boolean(t.distribute);
const dChip = makePbChip(isDist ? "param" : "ref", isDist ? "🎯 任意分配 ✓" : "＋ 🎯 任意分配", "切換是否將 Core 自由分配至多張符合條件的對象卡牌上（如 BSC50-CX01）", () => {
const nt = { ...t }; if (isDist) delete nt.distribute; else nt.distribute = true;
patchRaw({ to: nt });
});
if (!isDist) dChip.classList.add("is-add-hint");
dChip.setAttribute("data-bspb-core-distribute", isDist ? "1" : "0");
return dChip;
})()
);
if (f.zone === "trash_core" || f.zone === "field_any" || f.excludeSoul) {
const exS = Boolean(f.excludeSoul);
const exChip = makePbChip(exS ? "param" : "ref", exS ? "🚫 不含[魂Core] ✓" : "＋ 🚫 排除[魂Core]", "切換是否排除 [魂Core]（[魂Core]以外）", () => {
const nf = { ...f };
if (exS) delete nf.excludeSoul; else nf.excludeSoul = true;
patchRaw({ from: nf });
});
if (!exS) exChip.classList.add("is-add-hint");
exChip.setAttribute("data-bspb-exclude-soul", exS ? "1" : "0");
sent.appendChild(exChip);
}
if (f.owner === "opponent" || f.query?.owner === "opponent" || raw.unpreventableRule || raw.unpreventable) {
appendInlineUnpreventableChip(f.zone === "life" ? "life_damage" : "core_move");
}
}
} else if (raw.op === "BP_COMPARE") {
appendInlineWhenCond(false);
const oq = raw.ownQuery || { owner: "self", zones: ["field"], types: ["spirit"], count: 1 };
const eq = raw.oppQuery || { owner: "opponent", zones: ["field"], types: ["spirit", "ultimate"], count: 1 };
sent.append(
makePbChip("mod", raw.optional ? "可以 ▾" : "須 ▾", "切換強制／可選", () => patchRaw({ optional: !raw.optional })),
makePbChip("target", oq.card === "$self" ? "這張卡自身 ▾" : `己方 ${summarizeQueryShort(oq)} ▾`, "點擊切換「這張卡自身」或篩選己方卡牌進行 BP 比拼", (anc) => openTokPopover(anc, "選擇己方 BP 比拼卡牌", (pop, close) => {
const mk = (t, fn) => el("button", { type: "button", className: "bsee-btn", style: { textAlign: "left", width: "100%" }, text: t, onclick: () => { close(); fn(); } });
pop.append(
mk("🃏 這張卡自身 ($self)", () => patchRaw({ ownQuery: { card: "$self" } })),
mk("🎯 篩選己方場上 Spirit（系統／卡名／Cost…）", () => {
const initQ = oq.card === "$self" ? { owner: "self", zones: ["field"], types: ["spirit"], count: 1 } : oq;
openQuickQueryFilterPopover(anc, initQ, (nq) => patchRaw({ ownQuery: nq }));
})
);
})),
makePbGlue("與"),
makePbChip("target", `對手 ${summarizeQueryShort(eq)} ▾`, "設定對手進行 BP 比拼的卡牌條件", (anc) => openQuickQueryFilterPopover(anc, eq, (nq) => patchRaw({ oppQuery: nq }))),
makePbChip("action", "⚔️ 進行 BP 比拼（同低破壞）", "雙方比較 BP，BP 相同或較低者破壞", null)
);
appendInlineUnpreventableChip("bp_destroy");
} else if (raw.op === "MOVE_SOUL_CORE") {
appendInlineWhenCond(false);
const scZones = [["self", "這張卡自身"], ["field", "場上"], ["reserve", "預備區"], ["trash", "廢棄區"], ["count", "計數區"], ["life", "生命值區"]];
const scToOpts = [["count", "計數區"], ["reserve", "預備區"], ["trash", "廢棄區"], ["self", "這張卡自身"]];
const curFrom = Array.isArray(raw.fromZones) && raw.fromZones.length ? raw.fromZones : ["reserve", "trash"];
const curTo = raw.toZone || "count";
const curOw = raw.owner || "self";
sent.append(
makePbChip("mod", raw.optional ? "可以 ▾" : "須 ▾", "切換強制／可選", () => patchRaw({ optional: !raw.optional })),
makePbGlue("將"),
makePbChip("target", `${curOw === "opponent" ? "對手" : "自己"} ▾`, "切換擁有者", (anc) => openSelectPopover(anc, "魂 Core 擁有者", [["self", "自己"], ["opponent", "對手"]], curOw, (v) => patchRaw({ owner: v }))),
makePbChip("target", `${curFrom.map(z => ZONE_SHORT_MAP[z] || z).join(" / ")} ▾`, "複選魂 Core 允許來源區域", (anc) => openMultiCheckPopover(anc, "🔴 魂 Core 允許來源區（可複選）", scZones, curFrom, (arr) => patchRaw({ fromZones: arr.length ? arr : ["reserve"] }))),
makePbGlue("的 [魂Core] 移至"),
makePbChip("action", `${scToOpts.find(x => x[0] === curTo)?.[1] || curTo} ▾`, "選擇魂 Core 目標去向", (anc) => openSelectPopover(anc, "🔴 魂 Core 去向", scToOpts, curTo, (v) => patchRaw({ toZone: v })))
);
} else if (raw.op === "INVOKE_CARD_EFFECT") {
appendInlineWhenCond(false);
const srcMode = raw.sourceQuery ? "query" : (raw.source || "$ctx.copiedSrc[0]");
const srcLbl = raw.sourceQuery ? `挑選(${summarizeQueryShort(raw.sourceQuery)})` : (srcMode === "self" ? "這張卡自身" : "前步選取／捨棄的卡");
const trigOpts = [["AFTER_SUMMON", "召喚時"], ["AFTER_ATTACK_DECLARE", "攻擊時"], ["MAIN_WINDOW", "主要效果"], ["FLASH_WINDOW", "Flash"], ["GRAN_RELEASE", "界放"]];
sent.append(
makePbChip("mod", raw.optional ? "可以 ▾" : "須 ▾", "切換強制／可選", () => patchRaw({ optional: !raw.optional })),
makePbChip("param", raw.asColorless ? "🌈 無色發揮 ▾" : "一般發揮 ▾", "切換是否當作無色效果發揮（穿透裝甲）", () => patchRaw({ asColorless: !raw.asColorless })),
makePbChip("target", `${srcLbl} ▾`, "切換借用來源卡牌", (anc) => openSelectPopover(anc, "借用來源", [["$ctx.copiedSrc[0]", "前步選取／捨棄的卡 ($ctx.copiedSrc[0])"], ["self", "這張卡自身 (self)"], ["query", "從區域挑選指定卡牌…"]], srcMode, (v) => {
if (v === "query") {
const initQ = raw.sourceQuery || { owner: "self", zones: ["hand"], types: ["magic"], count: 1 };
patchRaw({ source: undefined, sourceQuery: initQ });
openQuickQueryFilterPopover(anc, initQ, (nq) => patchRaw({ sourceQuery: nq }));
} else {
patchRaw({ source: v, sourceQuery: undefined });
}
})),
makePbGlue("的"),
makePbChip("action", `${trigOpts.find(x => x[0] === (raw.trigger || "AFTER_SUMMON"))?.[1] || raw.trigger}效果 ▾`, "切換借用時機", (anc) => openSelectPopover(anc, "借用效果時機", trigOpts, raw.trigger || "AFTER_SUMMON", (v) => patchRaw({ trigger: v })))
);
} else if (raw.op === "CONTROL_FLOW_PHASE") {
appendInlineWhenCond(false);
const cfOpts = [
["end_battle_now", "即時完結本次戰鬥"],
["end_attack_step", "立即結束攻擊階段"],
["end_attack_step_after_battle", "戰鬥完結後結束攻擊階段"],
["end_current_step", "立即結束目前階段"],
["end_turn_now", "即時完結這個回合"],
["skip_next_opponent_turn", "跳過對手下一個回合"]
];
sent.append(
makePbChip("mod", raw.optional ? "可以 ▾" : "須 ▾", "切換強制／可選", () => patchRaw({ optional: !raw.optional })),
makePbChip("action", `⏭️ ${cfOpts.find(x => x[0] === (raw.action || "end_battle_now"))?.[1] || raw.action} ▾`, "切換流程控制動作", (anc) => openSelectPopover(anc, "流程控制動作", cfOpts, raw.action || "end_battle_now", (v) => patchRaw({ action: v })))
);
} else if (raw.op === "ATTACH_CARD") {
appendInlineWhenCond(false);
const atOpts = [
["add_advent_source", "追加為這張卡的煌臨元"],
["free_advent_onto_self", "免費煌臨在這張卡上"],
["contract_advent", "從手牌進行契約煌臨"],
["brave_self_to_advent_host", "自身改與煌臨主體合體"]
];
sent.append(
makePbChip("mod", raw.optional ? "可以 ▾" : "須 ▾", "切換強制／可選", () => patchRaw({ optional: !raw.optional })),
makePbGlue("將"),
makePbChip("target", `${summarizeQueryShort(raw.query || { owner: "self", zones: ["hand"], count: 1 })} ▾`, "篩選要附加的卡牌", (anc) => openQuickQueryFilterPopover(anc, raw.query || { owner: "self", zones: ["hand"], count: 1 }, (nq) => patchRaw({ query: nq }))),
makePbChip("action", `✨ ${atOpts.find(x => x[0] === (raw.mode || "add_advent_source"))?.[1] || raw.mode} ▾`, "切換附加模式", (anc) => openSelectPopover(anc, "附加模式", atOpts, raw.mode || "add_advent_source", (v) => patchRaw({ mode: v })))
);
} else if (raw.op === "ACTIVATE_BURST") {
appendInlineWhenCond(false);
const curBQ = raw.query || { owner: "self", zones: ["burst"] };
const isSB = Boolean(curBQ.hasSoulBurst);
const hasAdvFilter = Boolean(curBQ.families?.length || curBQ.nameIncludes?.length || curBQ.colors?.length);
const bLbl = hasAdvFilter ? summarizeQueryShort(curBQ) : (isSB ? "1 張 [S爆裂] 卡" : "任意爆裂卡");
sent.append(
makePbChip("mod", raw.optional ? "可以 ▾" : "須 ▾", "切換強制／可選", () => patchRaw({ optional: !raw.optional })),
makePbChip("action", "💥 立即發動設置中的爆裂", "無視條件直接發動覆蓋中的爆裂卡", null),
makePbChip("target", `${bLbl} ▾`, "切換任意爆裂／僅限 [S爆裂]／或自訂系統卡名篩選", (anc) => openTokPopover(anc, "💥 設定可立即發動的爆裂條件", (pop, close) => {
const mkB = (t, fn, pri = false) => el("button", { type: "button", className: "bsee-btn" + (pri ? " primary" : ""), style: { textAlign: "left", width: "100%" }, text: t, onclick: () => { close(); fn(); } });
pop.append(
mkB("💥 任意已設置爆裂卡", () => { const nq = { ...curBQ }; delete nq.hasSoulBurst; patchRaw({ query: nq }); }, !isSB && !hasAdvFilter),
mkB("🔥 僅限 [S爆裂] 卡 (hasSoulBurst)", () => patchRaw({ query: { ...curBQ, hasSoulBurst: true } }), isSB && !hasAdvFilter),
mkB("🎯 進階篩選（限定系統／卡名／顏色…）", () => openQuickQueryFilterPopover(anc, curBQ, (nq) => patchRaw({ query: nq })), hasAdvFilter)
);
}))
);
} else if (raw.op === "CHANGE_SWAP") {
appendInlineWhenCond(false);
const rfOn = raw.refreshNew !== false;
sent.append(
makePbChip("mod", raw.optional !== false ? "可以 ▾" : "須 ▾", "切換強制／可選", () => patchRaw({ optional: raw.optional === false })),
makePbChip("action", "⚡ 【變換】與場上", "手牌【變換】互換", null),
makePbChip("target", `${summarizeQueryShort(raw.targetQuery || { owner: "self", zones: ["field"], types: ["spirit"], count: 1 })} ▾`, "篩選場上替換對象", (anc) => openQuickQueryFilterPopover(anc, raw.targetQuery || { owner: "self", zones: ["field"], types: ["spirit"], count: 1 }, (nq) => patchRaw({ targetQuery: nq }))),
makePbChip("mod", rfOn ? "回復狀態互換 ▾" : "繼承原狀態互換 ▾", "切換上場狀態", () => patchRaw({ refreshNew: !rfOn }))
);
} else if (raw.op === "REORDER_CARDS") {
appendInlineWhenCond(false);
const destOpts = [["top", "放回牌組頂"], ["bottom", "放回牌組底"], ["top_or_bottom", "自選牌組頂或底"]];
const curD = raw.dest || (raw.allowBottom ? "top_or_bottom" : "top");
sent.append(
makePbChip("mod", raw.optional ? "可以 ▾" : "須 ▾", "切換強制／可選", () => patchRaw({ optional: !raw.optional })),
makePbGlue("查看"),
makePbChip("target", `${raw.owner === "opponent" ? "對手" : "自己"} ▾`, "切換卡組擁有者", (anc) => openSelectPopover(anc, "目標卡組", [["self", "自己卡組"], ["opponent", "對手卡組"]], raw.owner || "self", (v) => patchRaw({ owner: v }))),
makePbChip("ref", `${raw.position === "bottom" ? "卡組底" : "卡組頂"} ▾`, "切換查看位置", (anc) => openSelectPopover(anc, "查看位置", [["top", "卡組頂"], ["bottom", "卡組底"]], raw.position || "top", (v) => patchRaw({ position: v }))),
el("span", { className: "bspb-stepper" }, [
el("button", { type: "button", className: "bspb-step-btn", text: "−", onclick: () => patchRaw({ count: Math.max(1, Number(raw.count || 3) - 1) }) }),
el("button", { type: "button", className: "bspb-step-val", text: `${raw.count || 3} 張` }),
el("button", { type: "button", className: "bspb-step-btn", text: "+", onclick: () => patchRaw({ count: Math.min(20, Number(raw.count || 3) + 1) }) })
]),
makePbChip("action", `🔀 ${destOpts.find(x => x[0] === curD)?.[1] || "放回牌組頂"} ▾`, "切換重排去向", (anc) => openSelectPopover(anc, "放回位置", destOpts, curD, (v) => patchRaw({ dest: v, allowBottom: v === "top_or_bottom" ? true : undefined })))
);
} else if (raw.op === "ADD_MODIFIER" && raw.modifier?.ruleFlag) {
const origTxt = String(raw.modifier?.label || raw.text || "（舊自動編譯未識別句段）").trim();
wrap.setAttribute("data-bspb-ruleflag-stub", "1");
wrap.style.borderLeftColor = "#f59e0b";
sent.style.flexDirection = "column";
sent.style.alignItems = "flex-start";
sent.style.gap = "6px";
sent.append(
el("div", { style: { display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" } }, [
makePbChip("param", "⚠️ 待補動作（點此更換）▾", "點擊立即打開中文動作選單，將此未識別句段換成真正可執行積木", (anc) => navOpts.onReplace ? navOpts.onReplace(anc) : openPbActionPicker(anc, (astNode) => onUpdateRow(astNodeToPhraseRow(astNode)), { title: "🔄 選擇要替換成的積木" })),
el("span", { style: { fontSize: "12px", color: "#fde68a", fontWeight: "700" }, text: `「${origTxt}」` })
]),
el("div", { style: { display: "flex", alignItems: "center", gap: "5px", flexWrap: "wrap" } }, [
makePbChip("action", "🔄 一鍵換成真正積木 ▾", "打開全部 20+ 種中文動作選單直接替換", (anc) => navOpts.onReplace ? navOpts.onReplace(anc) : openPbActionPicker(anc, (astNode) => onUpdateRow(astNodeToPhraseRow(astNode)), { title: "🔄 將待補動作換成真正積木" })),
makePbChip("ref", "✨ 免費召喚", "換成從手牌／廢棄區免費召喚", () => onUpdateRow(astNodeToPhraseRow({ op: "MOVE_CARDS", optional: true, query: { owner: "self", zones: ["hand"], count: 1 }, to: { owner: "self", zone: "field", reason: "summon", freePlay: true }, text: origTxt }))),
makePbChip("ref", "🔵 移動Core", "換成移動 Core", () => onUpdateRow(astNodeToPhraseRow({ op: "MOVE_CORES", from: { card: "$self" }, to: { zone: "space" }, amount: 2, optional: false, text: origTxt }))),
makePbChip("ref", "🔴 移魂Core", "換成移魂 Core", () => onUpdateRow(astNodeToPhraseRow({ op: "MOVE_SOUL_CORE", owner: "self", fromZones: ["self", "field", "reserve"], toZone: "trash", optional: true, text: origTxt }))),
makePbChip("ref", "⚔️ BP比拼", "換成雙方 BP 比拼", () => onUpdateRow(astNodeToPhraseRow({ op: "BP_COMPARE", ownQuery: { owner: "self", zones: ["field"], types: ["spirit"], count: 1 }, oppQuery: { owner: "opponent", zones: ["field"], types: ["spirit", "ultimate"], count: 1 }, optional: false, text: origTxt }))),
makePbChip("ref", "💥 發動爆裂", "換成立即發動已設置爆裂", () => onUpdateRow(astNodeToPhraseRow({ op: "ACTIVATE_BURST", optional: true, query: { hasSoulBurst: false }, text: origTxt })))
])
);
} else if (raw.op === "ADD_MODIFIER") {
const mod = raw.modifier || {};
const isZoneLock = Boolean(mod.lockCardUseByZoneProp || mod.lockEnemyOpenhandCosts);
sent.append(
makePbChip("mod", PB_SCOPE_LBL[raw.scope || "turn"] || "期間", "點擊切換有效期間（這次戰鬥期間／這個回合期間／直到下個自己結束階段）", (anc) => openSelectPopover(anc, "有效期間", PB_SCOPE_OPTS, raw.scope || "battle", (v) => patchRaw({ scope: v })))
);
if (isZoneLock) {
const lk = mod.lockCardUseByZoneProp || { zone: "openhand", zoneOwner: "self", prop: "cost", cardTypes: [] };
const zLbl = `${lk.zoneOwner === "opponent" ? "自己" : "對手"}${PB_ZONE_LBL[lk.zone || "openhand"] || lk.zone}`;
const pLbl = { cost: "相同 Cost 數值", color: "相同屬性", family: "相同系統" }[lk.prop || "cost"] || lk.prop;
sent.append(
makePbGlue("，"),
makePbChip("target", "對手", "受封鎖玩家", null),
makePbGlue("就"),
makePbChip("action", "不可使用", "動態卡牌使用封鎖（遵守不能優先原則）", null),
makePbGlue("與"),
makePbChip("ref", `${zLbl}卡牌 ${pLbl}`, "點擊調整參照區域與動態比對屬性（Cost／顏色／系統）", (anc) => openPbZonePropLockPopover(anc, lk, (nlk) => {
const nm = { ...mod, lockCardUseByZoneProp: nlk };
delete nm.lockEnemyOpenhandCosts;
patchRaw({ modifier: nm });
})),
makePbGlue("的卡牌")
);
} else if (raw.scope === "event" && (mod.stayOnField || mod.preventLeaveField || mod.preventLifeLoss || mod.cancelMagic || mod.negateMagic)) {
const evActLbl = (mod.stayOnField || mod.preventLeaveField) ? "🛡️ 此次替換 ➔ 留在場上（取消離場）"
: (mod.preventLifeLoss ? "❤️ 此次替換 ➔ 防止生命值減少" : "✨ 此次攔截 ➔ 無效化對手 Magic");
sent.replaceChildren(
makePbChip("action", evActLbl, "點擊修改此事件替換結果（留在場上／防扣血／無效Magic）", (anc) => openSelectPopover(anc, "🛡️ 選擇事件替換結果", [
["stay", "🛡️ 留在場上（取消本次離場）"],
["life", "❤️ 防止本次生命值減少"],
["magic", "✨ 無效化對手 Magic 效果"]
], (mod.stayOnField || mod.preventLeaveField) ? "stay" : (mod.preventLifeLoss ? "life" : "magic"), (v) => {
patchRaw({ scope: "event", modifier: v === "stay" ? { stayOnField: true } : (v === "life" ? { preventLifeLoss: true } : { cancelMagic: true }) });
}))
);
} else {
sent.append(
makePbGlue("，"),
makePbChip("mod", raw.optional ? "可以 ▾" : "須 ▾", "切換「可以（可選）」⇄「須（強制）」", () => patchRaw({ optional: !raw.optional })),
makePbChip("target", raw.targetQuery ? summarizeQueryShort(raw.targetQuery) : "全域／對手玩家", "點擊選擇對象（自身／前步指定對象／觸發的己方卡／全域／自訂篩選）", (anc) => openTokPopover(anc, "🎯 選擇施加效果對象", (pop, close) => {
const mkT = (lbl, fn, pri = false) => el("button", { type: "button", className: "bsee-btn" + (pri ? " primary" : ""), style: { textAlign: "left", width: "100%" }, text: lbl, onclick: () => { close(); fn(); } });
pop.append(
raw.targetQuery && !["$self", "$prevTargets", "$payload.sourceCard"].includes(raw.targetQuery.card) && mkT("🎯 編輯目前篩選條件（種類／系統／張數…）", () => openQuickQueryFilterPopover(anc, raw.targetQuery, (nq) => patchRaw({ targetQuery: nq })), true),
mkT("📌 前步指定的對象 ($prevTargets)", () => patchRaw({ targetQuery: { card: "$prevTargets" } })),
mkT("🃏 這張卡自身 ($self)", () => patchRaw({ targetQuery: { card: "$self" } })),
mkT("⚡ 觸發此事件的己方卡牌 ($payload.sourceCard)", () => patchRaw({ targetQuery: { card: "$payload.sourceCard" } })),
mkT("🌐 全域／對手玩家（無單卡目標）", () => patchRaw({ targetQuery: undefined })),
mkT("🔍 自訂篩選特定區域／系統／張數…", () => {
const initQ = (raw.targetQuery && !raw.targetQuery.card) ? raw.targetQuery : { owner: "opponent", zones: ["field"], types: ["spirit", "ultimate"], count: 1 };
openQuickQueryFilterPopover(anc, initQ, (nq) => patchRaw({ targetQuery: nq }));
})
);
})),
makePbChip("action", summarizeModifierShort(mod), "點擊編輯持續效果內容", (anc) => openQuickModifierPopover(anc, mod, (nm) => patchRaw({ modifier: nm })))
);
}
} else if (raw.op === "MODIFY_COUNTER") {
appendInlineWhenCond(false);
const owLbl = raw.owner === "opponent" ? "對手" : "自己";
const statMap = { count: "計數值", life: "生命值" };
const stKey = raw.stat || "count";
const dNum = Number(raw.delta ?? 1);
const dTxt = dNum >= 0 ? `+${dNum}` : String(dNum);
sent.append(
makePbChip("target", owLbl, "點擊切換陣營（自己／對手）", (anc) => openSelectPopover(anc, "陣營", [["self", "自己"], ["opponent", "對手"]], raw.owner || "self", (v) => patchRaw({ owner: v }))),
makePbChip("ref", statMap[stKey] || stKey, "點擊切換數值種類（計數值／生命值）", (anc) => openSelectPopover(anc, "數值種類", [["count", "計數值 (Count)"], ["life", "生命值 (Life)"]], stKey, (v) => patchRaw({ stat: v }))),
el("span", { className: "bspb-stepper" }, [
el("button", { type: "button", className: "bspb-step-btn", title: "數值 -1", text: "−", onclick: () => patchRaw({ delta: (Number(raw.delta ?? 1) - 1) || -1 }) }),
el("button", { type: "button", className: "bspb-step-val", title: "點擊直接選擇增減值", text: dTxt, onclick: (ev) => openSelectPopover(ev.currentTarget, "增減數值", [["-3", "-3"], ["-2", "-2"], ["-1", "-1"], ["1", "+1"], ["2", "+2"], ["3", "+3"], ["5", "+5"]], String(dNum), (v) => patchRaw({ delta: Number(v) })) }),
el("button", { type: "button", className: "bspb-step-btn", title: "數值 +1", text: "+", onclick: () => patchRaw({ delta: (Number(raw.delta ?? 1) + 1) || 1 }) })
]),
makePbChip("mod", raw.optional ? "可以" : "須", "切換「須（強制）」⇄「可以（可選）」", () => patchRaw({ optional: !raw.optional }))
);
} else if (raw.op === "SET_CARD_STATE") {
appendInlineWhenCond(false);
const stOpts = [["refresh", "回復"], ["exhaust", "疲勞"], ["heavy_exhaust", "重疲勞"], ["flip_turn", "轉醒翻面"], ["detach_and_flip", "🔗 分離並轉醒翻面"]];
const stLbl = stOpts.find(x => x[0] === (raw.state || "refresh"))?.[1] || "回復";
const q = raw.query || { card: "$self" };
const isSelfTarget = q.card === "$self";
const isSingleRefTarget = isSelfTarget || q.card === "$payload.sourceCard" || q.card === "$payload.card" || q.card === "$prevTargets";
const qTxt = isSelfTarget ? "這張卡" : summarizeQueryShort(q);
const openStateTargetMenu = (anc) => openTokPopover(anc, "選擇狀態變更目標", (pop, close) => {
if (!isSelfTarget) {
pop.appendChild(el("button", {
type: "button", className: "bsee-btn primary", style: { width: "100%", textAlign: "left" },
text: "🎯 編輯目前目標條件（種類／卡名／系統／張數…）",
onclick: () => { close(); openQuickQueryFilterPopover(anc, q, (nq) => patchRaw({ query: nq })); }
}));
}
const mk = (lbl, fn) => el("button", { type: "button", className: "bsee-btn", style: { textAlign: "left", padding: "5px 8px" }, text: lbl, onclick: () => { close(); fn(); } });
pop.appendChild(el("div", { style: { display: "flex", flexDirection: "column", gap: "5px" } }, [
mk("🃏 這張卡", () => patchRaw({ query: { card: "$self" } })),
mk("⚡ 觸發此事件的己方卡牌 ($payload.sourceCard)", () => patchRaw({ query: { card: "$payload.sourceCard" } })),
mk("🎯 對手 Spirit / Ultimate / 創界神Nexus", () => {
const initQ = { owner: "opponent", zones: ["field", "god"], types: ["spirit", "ultimate", "god"], count: 2 };
patchRaw({ query: initQ });
}),
mk("🎯 對手場上 Spirit / Ultimate", () => patchRaw({ query: { owner: "opponent", zones: ["field"], types: ["spirit", "ultimate"], count: 1 } })),
mk("⚔️ 本次參戰的己方對象卡牌（戰鬥完結回復等）", () => {
const initQ = { owner: "self", zones: ["field"], types: ["spirit"], battleParticipant: true, count: 1 };
patchRaw({ query: initQ });
openQuickQueryFilterPopover(anc, initQ, (nq) => patchRaw({ query: { ...nq, battleParticipant: true } }));
}),
mk("🎯 自己場上／創界神卡牌（自訂篩選）", () => {
const initQ = { owner: "self", zones: ["field", "god"], count: 1 };
patchRaw({ query: initQ });
openQuickQueryFilterPopover(anc, initQ, (nq) => patchRaw({ query: nq }));
})
]));
});
sent.append(
makePbChip("mod", raw.optional ? "可以" : "須", "點擊切換「須（強制）」⇄「可以（可選）」", () => patchRaw({ optional: !raw.optional })),
makePbChip("action", stLbl, "點擊切換狀態動作（回復／疲勞／重疲勞／轉醒）", (anc) => openSelectPopover(anc, "狀態變更", stOpts, raw.state || "refresh", (v) => patchRaw({ state: v }))),
makePbChip("target", qTxt, "點擊切換或篩選目標對象（支援 Spirit/Ultimate/創界神Nexus）", openStateTargetMenu)
);
if (!isSingleRefTarget) {
sent.appendChild(el("span", { className: "bspb-stepper" }, [
!q.all && el("button", { type: "button", className: "bspb-step-btn", title: "張數 -1", text: "−", onclick: () => patchRaw({ query: { ...q, count: Math.max(1, Number(q.count || 1) - 1) } }) }),
el("button", { type: "button", className: "bspb-step-val", style: { color: "#bae6fd" }, title: "點擊設定張數／最多 N 張／全部", text: pbCountLabel(q), onclick: (ev) => openPbCountPopover(ev.currentTarget, q, (nq) => patchRaw({ query: nq }), null) }),
!q.all && el("button", { type: "button", className: "bspb-step-btn", title: "張數 +1", text: "+", onclick: () => patchRaw({ query: { ...q, count: Math.min(20, Number(q.count || 1) + 1) } }) })
]));
}
if (!isSingleRefTarget && (raw.state === "refresh" || q.battleParticipant)) {
const isBp = Boolean(q.battleParticipant);
const bpBtn = makePbChip(isBp ? "param" : "ref", isBp ? "⚔️ 僅本次參戰卡牌 ✓" : "＋ ⚔️ 限本次參戰", "切換是否只限本次戰鬥參戰（攻擊／防禦）的卡牌（如 BS45-X07 戰鬥完結回復）", () => {
const nq = { ...q };
if (isBp) delete nq.battleParticipant; else nq.battleParticipant = true;
patchRaw({ query: nq });
});
if (!isBp) bpBtn.classList.add("is-add-hint");
bpBtn.setAttribute("data-bspb-battle-participant", isBp ? "1" : "0");
sent.appendChild(bpBtn);
}
if (raw.state === "exhaust" || raw.state === "heavy_exhaust") {
const hasCondAnti = Boolean(raw.cannotPreventCond && Object.keys(raw.cannotPreventCond).length);
const isAntiOn = hasCondAnti || Boolean(raw.ignoreArmor || raw.cannotBePrevented);
const clearAnti = () => patchRaw({ ignoreArmor: undefined, cannotBePrevented: undefined, cannotPreventCond: undefined });
const openScsAnti = (anc) => openTokPopover(anc, "🛡️ 防止／抗性穿透設定", (pop, close) => {
const mk = (lbl, fn, extraCls = "") => el("button", { type: "button", className: "bsee-btn" + (extraCls ? " " + extraCls : ""), style: { textAlign: "left", width: "100%" }, text: lbl, onclick: (ev) => { ev.stopPropagation(); close(); fn(); } });
pop.append(
isAntiOn
? mk("🗑️ 移除「不可防止」（回復為一般可被防止）", clearAnti, "danger")
: mk("✓ 一般（可被抗性防止・目前未啟用）", clearAnti, "is-active"),
mk("🛡️ 無條件：不能被對手效果防止", () => patchRaw({ cannotBePrevented: true, cannotPreventCond: undefined })),
mk("🛡️ 自身 Core ≥ 3 時：不能被對手效果防止", () => patchRaw({ cannotBePrevented: undefined, cannotPreventCond: { minSelfCores: 3 } })),
mk("⚙️ 自訂「不能被防止」達成條件…", () => openQuickCondPopover(anc, raw.cannotPreventCond || {}, (nc) => patchRaw({ cannotBePrevented: undefined, cannotPreventCond: nc && Object.keys(nc).length ? nc : undefined })))
);
});
if (isAntiOn) {
const antiLbl = hasCondAnti ? `🛡️ ${summarizeCondShort(raw.cannotPreventCond)}時不可防止` : "🛡️ 不能被對手效果防止";
sent.appendChild(el("span", { className: "bspb-unprev-pill" }, [
makePbChip("param", antiLbl, "點擊修改不可防止條件", openScsAnti),
el("button", { type: "button", className: "bspb-prefix-pill-x", "data-bspb-unprev-clear": "1", title: "一鍵移除「不可防止」", text: "✕", onclick: (ev) => { ev.stopPropagation(); clearAnti(); } })
]));
} else {
const addBtn = makePbChip("ref", "＋ 🛡️不可防止設定", "目前未啟用不可防止（此為選填新增按鈕，點擊可設定）", openScsAnti);
addBtn.classList.add("is-add-hint");
sent.appendChild(addBtn);
}
}
} else if (raw.op === "MANUAL_REMIND") {
const msg = raw.message || raw.text || "點擊輸入自定義效果文字";
sent.append(
makePbChip("action", `💬 ${msg}`, "點擊直接修改自定義文字內容", (anc) => openTokPopover(anc, "✏️ 編輯自定義效果文字", (pop, close) => {
const inp = el("textarea", { className: "bsee-textarea", rows: "3", value: raw.message || raw.text || "", placeholder: "輸入任何你想記錄或提示的中文效果…" });
pop.append(inp, el("div", { style: { display: "flex", justifyContent: "flex-end", gap: "6px" } }, [
el("button", { type: "button", className: "bsee-btn primary", text: "✓ 確定", onclick: () => { const v = inp.value.trim(); close(); if (v) patchRaw({ message: v, text: v }); } })
]));
setTimeout(() => inp.focus(), 10);
}))
);
} else {
sent.append(
makePbChip("action", summarizeOpShort(raw), "點擊修改此動作文字備註或切換細節", (anc) => openTokPopover(anc, "✏️ 編輯此步驟", (pop, close) => {
const inp = el("input", { className: "bsee-input", value: raw.text || "", placeholder: "輸入中文效果說明…" });
pop.append(
makeField("步驟中文說明", inp),
el("div", { style: { display: "flex", justifyContent: "space-between", gap: "6px" } }, [
el("button", { type: "button", className: "bsee-btn primary", text: "✓ 確定", onclick: () => { close(); patchRaw({ text: inp.value.trim() || undefined }); } })
])
);
setTimeout(() => inp.focus(), 10);
})),
makePbChip("mod", raw.optional ? "可以" : "須", "切換強制／可選", () => patchRaw({ optional: !raw.optional }))
);
}
top.append(sent, acts);
wrap.appendChild(top);
return wrap;
}
const pbExpandedTokenTray = new Set();
function makeRemovablePrefixPill(kindCls, text, title, onEdit, onRemove) {
return el("span", { className: `bspb-prefix-pill ${kindCls || ""}` }, [
el("button", { type: "button", className: "bspb-prefix-pill-btn", title, text, onclick: (ev) => onEdit && onEdit(ev.currentTarget) }),
el("button", { type: "button", className: "bspb-prefix-pill-x", title: "移除此項目", text: "✕", onclick: (ev) => { ev.stopPropagation(); onRemove && onRemove(); } })
]);
}
function renderPhraseEffectBody(ef, idx, updEf) {
const wrap = el("div", { className: "bspb-wrap", "data-bsee-phrase-body": String(idx) });
if (ef.kind === "ADVENT_RULE" || ef.kind === "MIRAGE_RULE" || ef.kind === "CONTINUOUS") {
wrap.appendChild(renderQuickEffectBody(ef, idx, updEf));
return wrap;
}
const evList = Array.isArray(ef.events) && ef.events.length ? ef.events : ["AFTER_SUMMON"];
const tree = astToPhraseBlocks(ef.script);
const commitTree = (nextTree) => {
const nextScript = phraseBlocksToAst(nextTree);
updEf({ script: nextScript });
};
const insertPhraseNodeAt = (astNode, afterIdx = null) => {
const nr = astNodeToPhraseRow(astNode);
const nextRows = [...tree.rows];
if (afterIdx != null && afterIdx >= 0 && afterIdx < nextRows.length) nextRows.splice(afterIdx + 1, 0, nr);
else nextRows.push(nr);
commitTree({ ...tree, isSeq: nextRows.length > 1, rows: nextRows });
};
const openFrontPrefixMenu = (anchor) => openTokPopover(anchor, "＋ 在前面添加（等級／條件／情況／自定義）", (pop, close) => {
const mkBtn = (lbl, sub, fn) => el("button", {
type: "button", className: "bsee-dd-item",
onclick: () => { close(); fn(); }
}, [el("span", { text: lbl }), el("span", { className: "bsee-dd-sub", text: sub })]);
pop.append(
mkBtn("📊 添加等級 (Lv)", "Lv1 / Lv2 / Lv3…", () => openSelectPopover(anchor, "選擇發動等級", [["1", "Lv1+"], ["2", "Lv2+"], ["3", "Lv3+"], ["4", "Lv4+"], ["0", "不限 Lv (Lv0+)"]], String(ef.minLv ?? 1), (v) => updEf({ minLv: Number(v) }))),
mkBtn("❓ 添加發動條件", "計數／場上／手牌等", () => openQuickCondPopover(anchor, ef.condition || {}, (nc) => updEf({ condition: nc && Object.keys(nc).length ? nc : undefined }))),
mkBtn("⏱️ 添加情況／階段／次數", "回合1次・合體中・階段限定", () => openTokPopover(anchor, "⏱️ 選擇發動情況或限制", (p2, close2) => {
const optRow = (t, patch) => el("button", { type: "button", className: "bsee-btn", style: { textAlign: "left" }, text: t, onclick: () => { close2(); updEf(patch); } });
p2.append(
el("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "5px" } }, [
optRow("🖐️ 於手牌發動", { fromHandTrigger: true }),
optRow("1× 這個效果不可重複", { noStack: true }),
optRow("❤️ 僅自己生命減少時", { onlyIfOwnLifeReduced: true }),
optRow("❤️ 自己生命減少時可不支付Cost使用", { freeCastOnLifeReduced: true }),
optRow("⏱️ 每個階段 1 次 (oncePerPhase)", { oncePerPhase: true, oncePerTurn: undefined }),
optRow("🌌 幻境【設置中】限定 (isMirage)", { isMirage: true }),
optRow("🔒 每回合 1 次", { oncePerTurn: "card" }),
optRow("🔒 同名每回合 1 次", { oncePerTurn: "name" }),
optRow("🔒 各卡每回合 1 次（如戰畢各回復1次）", { oncePerTurn: "target" }),
optRow("⚔️ 攻擊階段限定", { onlyPhase: "ATTACK" }),
optRow("📜 主要階段限定", { onlyPhase: "MAIN" }),
optRow("👤 自己回合限定", { phaseOwner: "self" }),
optRow("👤 對手回合限定", { phaseOwner: "opponent" }),
optRow("⚡ 【OC中】限定", { requireOC: true }),
optRow("✨ 【煌臨中】限定", { requireAdvent: true }),
optRow("🔗 Spirit 合體中限定", { requireBrave: true, requireNexusBrave: undefined }),
optRow("🏛️ Nexus 合體中限定", { requireNexusBrave: true, requireBrave: undefined }),
optRow("🖐️ 手元區發動", { fromOpenhandTrigger: true }),
optRow("🗑️ 廢棄區發動", { fromTrashTrigger: true }),
optRow("🌟 整場對戰 1 次", { oncePerGame: true })
])
);
})),
mkBtn("✏️ 添加自定義前置文字", "任意輸入想加的字", () => openTokPopover(anchor, "✏️ 輸入自定義前置文字", (p2, close2) => {
const inp = el("input", { className: "bsee-input", placeholder: "例如：【魂狀態】、【OC中】、【合體中】、或任何自訂條件…" });
p2.append(inp, el("div", { style: { display: "flex", justifyContent: "flex-end", gap: "6px" } }, [
el("button", { type: "button", className: "bsee-btn primary", text: "✓ 添加", onclick: () => {
const v = inp.value.trim(); close2();
if (!v) return;
const list = Array.isArray(ef.customPrefixes) ? [...ef.customPrefixes] : [];
list.push(v);
updEf({ customPrefixes: list });
} })
]));
setTimeout(() => inp.focus(), 10);
}))
);
});
const openBackActionMenu = (anchor, afterIdx = null) => openPbActionPicker(anchor, (astNode) => {
insertPhraseNodeAt(astNode, afterIdx);
}, {
title: "＋ 選擇後面要加的效果（全中文）",
onOpenTray: () => { pbExpandedTokenTray.add(idx); renderEffectEditorContent(false); }
});
const triggerBar = el("div", { className: "bspb-trigger-bar", "data-bspb-trigger-bar": String(idx) });
triggerBar.appendChild(el("button", {
type: "button", className: "bspb-plus-btn", "data-bspb-front-plus": String(idx),
title: "在前面添加：等級 (Lv)／條件／情況／任何自定義",
text: "＋",
onclick: (ev) => { ev.stopPropagation(); openFrontPrefixMenu(ev.currentTarget); }
}));
if (ef.minLv != null) {
triggerBar.appendChild(makeRemovablePrefixPill(
"", `Lv${ef.minLv}+`, "點擊修改發動等級 (Lv)",
(anc) => openSelectPopover(anc, "發動等級", [["0", "不限 Lv (0)"], ["1", "Lv1+"], ["2", "Lv2+"], ["3", "Lv3+"], ["4", "Lv4+"]], String(ef.minLv), (v) => updEf({ minLv: Number(v) })),
() => updEf({ minLv: undefined })
));
}
if (ef.condition && Object.keys(ef.condition).length) {
triggerBar.appendChild(makeRemovablePrefixPill(
"is-cond", `條件：${summarizeCondShort(ef.condition)}`, "點擊編輯發動條件",
(anc) => openQuickCondPopover(anc, ef.condition, (nc) => updEf({ condition: nc && Object.keys(nc).length ? nc : undefined })),
() => updEf({ condition: undefined })
));
}
if (ef.oncePerTurn) {
const l = ef.oncePerTurn === "name" ? "同名每回合1次" : (ef.oncePerTurn === "target" ? "各卡每回合1次" : "每回合1次");
triggerBar.appendChild(makeRemovablePrefixPill("", l, "點擊切換每回合次數模式（此卡1次／同名1次／各卡各1次）", (anc) => openSelectPopover(anc, "回合次數限制", [["card", "每回合 1 次（此卡）"], ["name", "同名每回合 1 次"], ["target", "各卡每回合 1 次（每隻各自1次，如BS45-X07）"]], ef.oncePerTurn, (v) => updEf({ oncePerTurn: v })), () => updEf({ oncePerTurn: undefined })));
}
if (ef.oncePerPhase) {
triggerBar.appendChild(makeRemovablePrefixPill("", "⏱️ 每個階段1次", "每個階段可發動 1 次（非全回合 1 次）", null, () => updEf({ oncePerPhase: undefined })));
}
if (ef.isMirage) {
triggerBar.appendChild(makeRemovablePrefixPill("is-cond", "🌌 幻境設置中", "此效果僅於卡片作為【幻境】設置於爆裂區時有效", null, () => updEf({ isMirage: undefined })));
}
if (ef.oncePerGame) {
triggerBar.appendChild(makeRemovablePrefixPill("", "整場對戰1次", "整場對戰限 1 次", null, () => updEf({ oncePerGame: undefined })));
}
if (ef.phaseOwner) {
const poLbl = { self: "自己回合", opponent: "對手回合", both: "雙方回合" }[ef.phaseOwner] || ef.phaseOwner;
triggerBar.appendChild(makeRemovablePrefixPill("", poLbl, "點擊切換回合歸屬", (anc) => openSelectPopover(anc, "回合限定", [["self", "自己回合"], ["opponent", "對手回合"], ["both", "雙方回合"]], ef.phaseOwner, (v) => updEf({ phaseOwner: v })), () => updEf({ phaseOwner: undefined })));
}
if (ef.onlyPhase) {
const phLbl = { START: "開始階段", CORE: "Core階段", DRAW: "抽牌階段", REFRESH: "回復階段", MAIN: "主要階段", ATTACK: "攻擊階段", END: "結束階段" }[ef.onlyPhase] || ef.onlyPhase;
triggerBar.appendChild(makeRemovablePrefixPill("", `${phLbl}限定`, "點擊切換階段限定", (anc) => openSelectPopover(anc, "限定階段", [["START", "開始階段"], ["CORE", "Core階段"], ["DRAW", "抽牌階段"], ["REFRESH", "回復階段"], ["MAIN", "主要階段"], ["ATTACK", "攻擊階段"], ["END", "結束階段"]], ef.onlyPhase, (v) => updEf({ onlyPhase: v })), () => updEf({ onlyPhase: undefined })));
}
if (ef.noStack) {
triggerBar.appendChild(makeRemovablePrefixPill("", "1× 不可重複", "這個效果不能重複", null, () => updEf({ noStack: undefined })));
}
if (ef.fromHandTrigger) {
triggerBar.appendChild(makeRemovablePrefixPill("is-cond", "🖐️ 於手牌發動", "手牌中的這張卡牌可觸發此效果", null, () => updEf({ fromHandTrigger: undefined })));
}
if (ef.fromOpenhandTrigger) {
triggerBar.appendChild(makeRemovablePrefixPill("is-cond", "🖐️ 於手元區發動", "手元區中的這張卡牌可觸發此效果", null, () => updEf({ fromOpenhandTrigger: undefined })));
}
if (ef.fromTrashTrigger) {
triggerBar.appendChild(makeRemovablePrefixPill("is-cond", "🗑️ 於廢棄區發動", "廢棄區中的這張卡牌可觸發此效果", null, () => updEf({ fromTrashTrigger: undefined })));
}
if (ef.onlyIfOwnLifeReduced) {
triggerBar.appendChild(makeRemovablePrefixPill("is-cond", "❤️ 僅自己生命減少時", "僅於自己生命值削減時觸發", null, () => updEf({ onlyIfOwnLifeReduced: undefined })));
}
if (ef.requireOC) {
triggerBar.appendChild(makeRemovablePrefixPill("is-cond", "⚡ 【OC中】", "須處於 OC 狀態", null, () => updEf({ requireOC: undefined })));
}
if (ef.requireAdvent) {
triggerBar.appendChild(makeRemovablePrefixPill("is-cond", "✨ 【煌臨中】", "須處於煌臨狀態", null, () => updEf({ requireAdvent: undefined })));
}
if (ef.freeCastOnLifeReduced) {
triggerBar.appendChild(makeRemovablePrefixPill("is-cond", "❤️ 自己生命減少時免費使用", "於自己生命值因對手減少時，可不支付 Cost 使用此 Magic", null, () => updEf({ freeCastOnLifeReduced: undefined })));
}
if (ef.requireBrave) {
triggerBar.appendChild(makeRemovablePrefixPill("is-cond", "🔗 Spirit合體中", "點擊可切換 Spirit合體中 ⇄ Nexus合體中", () => updEf({ requireBrave: undefined, requireNexusBrave: true }), () => updEf({ requireBrave: undefined })));
}
if (ef.requireNexusBrave) {
triggerBar.appendChild(makeRemovablePrefixPill("is-cond", "🏛️ Nexus合體中", "點擊可切換 Nexus合體中 ⇄ Spirit合體中", () => updEf({ requireNexusBrave: undefined, requireBrave: true }), () => updEf({ requireNexusBrave: undefined })));
}
if (Array.isArray(ef.fromZones) && ef.fromZones.length) {
const zLbl = ef.fromZones.map(z => PB_ZONE_LBL[z] || z).join("／");
triggerBar.appendChild(makeRemovablePrefixPill("is-cond", `於${zLbl}發動`, "點擊調整發動所在區域", (anc) => openSelectPopover(anc, "發動區域", [["openhand", "手元區"], ["trash", "廢棄區"], ["hand", "手牌"]], ef.fromZones[0], (v) => updEf({ fromZones: [v] })), () => updEf({ fromZones: undefined })));
}
if (Array.isArray(ef.customPrefixes) && ef.customPrefixes.length) {
ef.customPrefixes.forEach((txt, ci) => {
triggerBar.appendChild(makeRemovablePrefixPill(
"is-custom", txt, "點擊修改此自定義前置文字",
(anc) => openTokPopover(anc, "✏️ 修改自定義前置", (p2, close2) => {
const inp = el("input", { className: "bsee-input", value: txt });
p2.append(inp, el("div", { style: { display: "flex", justifyContent: "flex-end" } }, [
el("button", { type: "button", className: "bsee-btn primary", text: "✓ 確定", onclick: () => {
const nv = inp.value.trim(); close2();
const nl = [...ef.customPrefixes];
if (nv) nl[ci] = nv; else nl.splice(ci, 1);
updEf({ customPrefixes: nl.length ? nl : undefined });
} })
]));
setTimeout(() => inp.focus(), 10);
}),
() => {
const nl = ef.customPrefixes.filter((_, k) => k !== ci);
updEf({ customPrefixes: nl.length ? nl : undefined });
}
));
});
}
const isReplaceKind = ef.kind === "REPLACEMENT" || ef.kind === "INTERRUPT";
if (isReplaceKind) {
const REP_OPTS = [
["BEFORE_CARD_LEAVE_FIELD", "🛡️ 被對手移離場上時（離場替換）"],
["BEFORE_LIFE_REDUCE", "❤️ 自己生命值減少前（扣血替換）"],
["BEFORE_MAGIC_RESOLVE", "✨ 對手 Magic 結算前（攔截）"]
];
const curRepEv = ef.event || "BEFORE_CARD_LEAVE_FIELD";
const curRepLbl = REP_OPTS.find(x => x[0] === curRepEv)?.[1] || curRepEv;
const repEvChip = makePbChip("flow", `${curRepLbl} ▾`, "點擊切換替換／攔截觸發時機（離場前／扣血前／Magic前）", (anc) => openSelectPopover(anc, "🛡️ 選擇替換觸發時機", REP_OPTS, curRepEv, (v) => {
updEf({ event: v, header: REP_OPTS.find(x => x[0] === v)?.[1]?.replace(/^[^ ]+ /, "") || ef.header });
}));
repEvChip.setAttribute("data-bspb-replace-event", curRepEv);
triggerBar.appendChild(repEvChip);
if (curRepEv === "BEFORE_CARD_LEAVE_FIELD") {
const isSelfL = Boolean(ef.selfOnlyLeave || ef.selfOnly || !ef.leaveTargetFilter);
const lTargetLbl = isSelfL ? "🃏 對象：僅這張卡自身離場時 ▾" : `🎯 對象：${summarizeQueryShort(ef.leaveTargetFilter)} 離場時 ▾`;
triggerBar.appendChild(makePbChip("target", lTargetLbl, "切換是「這張卡自身離場時」或「自己指定系統／種類卡牌離場時」", (anc) => openTokPopover(anc, "🎯 離場替換的對象卡牌", (pop, close) => {
pop.append(
el("button", { type: "button", className: "bsee-btn" + (isSelfL ? " primary" : ""), style: { textAlign: "left", width: "100%" }, text: "🃏 僅這張卡自身被移離場上時", onclick: () => { close(); updEf({ selfOnlyLeave: true, selfOnly: undefined, leaveTargetFilter: undefined }); } }),
el("button", { type: "button", className: "bsee-btn" + (!isSelfL ? " primary" : ""), style: { textAlign: "left", width: "100%" }, text: "🎯 自己指定系統／卡名卡牌被移離場上時（開啟選卡器）…", onclick: () => {
close();
const initF = ef.leaveTargetFilter || { owner: "self", types: ["spirit"] };
openQuickQueryFilterPopover(anc, initF, (nq) => updEf({ selfOnlyLeave: undefined, selfOnly: undefined, leaveTargetFilter: nq }));
} })
);
})));
}
} else {
const evDisplay = evList.map(e => (EVENT_OPTIONS.find(o => o[0] === e)?.[1] || e).replace(/\s*\([^)]+\)/, "")).join(" ／ ");
triggerBar.appendChild(makePbChip("flow", `『${evDisplay}』`, "點擊更改觸發時機", (anc) => openMultiCheckPopover(anc, "選擇觸發時機", EVENT_OPTIONS, evList, (arr) => {
const nextEvs = arr.length ? arr : ["AFTER_SUMMON"];
const nextDisp = nextEvs.map(e => (EVENT_OPTIONS.find(o => o[0] === e)?.[1] || e).replace(/\s*\([^)]+\)/, "")).join("／");
const patch = { events: nextEvs, header: `『${nextDisp}』` };
if (nextEvs.includes("ON_BURST") && !ef.burstCondition) patch.burstCondition = "LIFE_REDUCED";
updEf(patch);
})));
}
if (!isReplaceKind && evList.includes("ON_BURST")) {
const curBcArr = Array.isArray(ef.burstConditions) && ef.burstConditions.length
? ef.burstConditions
: (ef.burstCondition ? [ef.burstCondition] : []);
const curBcLbl = curBcArr.length
? curBcArr.map(bc => (BURST_CONDITION_OPTIONS.find(o => o[0] === bc)?.[1] || bc).replace(/\s*\([^)]+\)/, "")).join(" ／ ")
: "點此選爆裂觸發條件";
const bcChip = makePbChip("param", `💥 爆裂條件：${curBcLbl} ▾`, "點擊設定或複選此爆裂的觸發條件（例：對手手牌增加後＋對手放手元區後）", (anc) => {
openMultiCheckPopover(anc, "💥 選擇爆裂觸發條件（可複選）", BURST_CONDITION_OPTIONS, curBcArr.length ? curBcArr : ["LIFE_REDUCED"], (arr) => {
const clean = (arr || []).filter(Boolean);
if (clean.length <= 1) updEf({ burstCondition: clean[0] || "LIFE_REDUCED", burstConditions: undefined });
else updEf({ burstCondition: clean[0], burstConditions: clean });
});
});
bcChip.setAttribute("data-bspb-burst-cond", curBcArr.join(",") || "unset");
triggerBar.appendChild(bcChip);
}
const ALLY_EVENTS = new Set([
"AFTER_ALLY_ATTACK", "AFTER_ALLY_BLOCK", "AFTER_ALLY_BLOCKED", "AFTER_ALLY_SUMMON", "AFTER_ALLY_DEPLOY",
"AFTER_ALLY_ADVENT", "AFTER_ALLY_MANIFEST", "AFTER_ALLY_DESTROYED", "AFTER_ALLY_PLAY_OR_TURN",
"AFTER_BATTLE_END", "AFTER_ENEMY_DESTROYED", "AFTER_CARD_LEFT_FIELD_BY_OPP", "AFTER_TRASH_CORE_TO_SPIRIT", "AFTER_OWN_SOUL_CORE_TO_TRASH", "AFTER_OWN_HAND_OR_DECK_TO_TRASH"
]);
const hasAllyFilterNow = Boolean(
ef.allyFilterFamily?.length || ef.allyFilterName?.length || ef.allyFilterColor || ef.allyFilterPureColor || ef.allyFilterType?.length ||
ef.allyMinCost != null || ef.allyMinBaseCost != null || ef.allyRequireBrave
);
if (!isReplaceKind && (hasAllyFilterNow || evList.some(ev => ALLY_EVENTS.has(ev)))) {
const afParts = [];
if (ef.allyRequireBrave) afParts.push("合體中");
if (ef.allyExcludeSixColor) afParts.push("6色以外");
if (ef.allyFilterPureColor) afParts.push(`純${ef.allyFilterPureColor}色(1色)`);
if (ef.allyFilterColor) afParts.push(`${ef.allyFilterColor}色`);
if (ef.allyFilterFamily?.length) afParts.push(`系統「${[].concat(ef.allyFilterFamily).join("/")}」`);
if (ef.allyFilterName?.length) afParts.push(`名含「${[].concat(ef.allyFilterName).join("/")}」`);
if (ef.allyMinBaseCost != null) afParts.push(`原本Cost≥${ef.allyMinBaseCost}`);
else if (ef.allyMinCost != null) afParts.push(`Cost≥${ef.allyMinCost}`);
if (ef.allyFilterType?.length) afParts.push([].concat(ef.allyFilterType).map(t => TYPE_SHORT_MAP[t] || t).join("/"));
const openAllyFilterPop = (anc) => openTokPopover(anc, "🎯 設定觸發的對象卡牌條件（例：該張 Spirit 持有「眷属/締皇」）", (pop, close) => {
let fams = Array.isArray(ef.allyFilterFamily) ? [...ef.allyFilterFamily] : [];
let nms = Array.isArray(ef.allyFilterName) ? [...ef.allyFilterName] : [];
let col = ef.allyFilterColor || "";
let pCol = ef.allyFilterPureColor || "";
const tpSet = new Set(Array.isArray(ef.allyFilterType) ? ef.allyFilterType : []);
const famI = el("input", { className: "bsee-input", value: arrToCsv(fams), placeholder: "點上方金色膠囊免打日文，例：眷属, 締皇" });
famI.oninput = () => { fams = csvToArr(famI.value); };
const nmI = el("input", { className: "bsee-input", value: arrToCsv(nms), placeholder: "卡名包含（逗號分隔）" });
nmI.oninput = () => { nms = csvToArr(nmI.value); };
const colS = el("select", { className: "bsee-select" }, PB_COLOR_OPTS.map(([k, l]) => el("option", { value: k, text: l }))); colS.value = col;
colS.onchange = () => { col = colS.value; };
const pColS = el("select", { className: "bsee-select" }, PB_COLOR_OPTS.map(([k, l]) => el("option", { value: k, text: k ? `純${l}（1色限定）` : "不限純色" }))); pColS.value = pCol;
pColS.onchange = () => { pCol = pColS.value; };
const mcI = el("input", { className: "bsee-input", type: "number", min: "0", max: "20", value: ef.allyMinCost ?? "", placeholder: "例：4（含合體Cost）" });
const mbcI = el("input", { className: "bsee-input", type: "number", min: "0", max: "20", value: ef.allyMinBaseCost ?? "", placeholder: "例：6（原本Cost）" });
let exSix = Boolean(ef.allyExcludeSixColor);
let reqBrv = Boolean(ef.allyRequireBrave);
const exSixCb = el("input", { type: "checkbox" }); exSixCb.checked = exSix; exSixCb.onchange = () => { exSix = exSixCb.checked; };
const reqBrvCb = el("input", { type: "checkbox" }); reqBrvCb.checked = reqBrv; reqBrvCb.onchange = () => { reqBrv = reqBrvCb.checked; };
const tpWrap = el("div", { className: "bsee-checks" });
tpWrap.appendChild(el("label", {}, [reqBrvCb, "🔗 須合體中 (allyRequireBrave)"]));
tpWrap.appendChild(el("label", {}, [exSixCb, "🌈 6色以外"]));
[["spirit", "Spirit"], ["ultimate", "Ultimate"], ["nexus", "Nexus"], ["brave", "Brave"]].forEach(([tk, tl]) => {
const cb = el("input", { type: "checkbox" }); cb.checked = tpSet.has(tk);
cb.onchange = () => { if (cb.checked) tpSet.add(tk); else tpSet.delete(tk); };
tpWrap.appendChild(el("label", {}, [cb, tl]));
});
const pickHost = el("div");
const renderPick = () => {
pickHost.replaceChildren(buildCatalogQuickPickSection({
mode: "both",
getFamilies: () => fams,
getNames: () => nms,
onToggleFamily: (f) => { const s = new Set(fams); if (s.has(f)) s.delete(f); else s.add(f); fams = [...s]; famI.value = fams.join(", "); renderPick(); },
onToggleName: (n) => { const s = new Set(nms); if (s.has(n)) s.delete(n); else s.add(n); nms = [...s]; nmI.value = nms.join(", "); renderPick(); }
}));
};
renderPick();
pop.append(
pickHost,
el("div", { className: "bsee-grid", style: { gridTemplateColumns: "1fr 1fr" } }, [
makeField("限定系統 (allyFilterFamily)", famI),
makeField("限定卡名包含 (allyFilterName)", nmI),
makeField("限定顏色 (allyFilterColor)", colS),
makeField("限定純色／1色 (allyFilterPureColor)", pColS),
makeField("Cost ≥ (allyMinCost)", mcI),
makeField("原本 Cost ≥ (allyMinBaseCost)", mbcI)
]),
makeField("限定對象種類", tpWrap),
el("div", { style: { display: "flex", justifyContent: "space-between", gap: "6px", paddingTop: "6px", borderTop: "1px solid rgba(212,177,106,0.22)" } }, [
el("button", { type: "button", className: "bsee-btn danger", text: "清空對象條件", onclick: () => { close(); updEf({ allyFilterFamily: undefined, allyFilterName: undefined, allyFilterColor: undefined, allyFilterType: undefined, allyMinCost: undefined, allyMinBaseCost: undefined }); } }),
el("button", { type: "button", className: "bsee-btn primary", text: "✓ 套用觸發對象", onclick: () => {
close();
updEf({
allyFilterFamily: fams.length ? fams : undefined,
allyFilterName: nms.length ? nms : undefined,
allyFilterColor: col || undefined,
allyFilterPureColor: pCol || undefined,
allyExcludeSixColor: exSix || undefined,
allyRequireBrave: reqBrv || undefined,
allyFilterType: tpSet.size ? [...tpSet] : undefined,
allyMinCost: mcI.value !== "" ? Number(mcI.value) : undefined,
allyMinBaseCost: mbcI.value !== "" ? Number(mbcI.value) : undefined
});
} })
])
);
}, { wide: true });
if (hasAllyFilterNow) {
const afPill = makeRemovablePrefixPill("is-cond", `🎯 觸發對象：${afParts.join("・")} ▾`, "點擊修改觸發此效果的對象卡牌條件", openAllyFilterPop, () => updEf({ allyFilterFamily: undefined, allyFilterName: undefined, allyFilterColor: undefined, allyFilterType: undefined, allyMinCost: undefined, allyMinBaseCost: undefined }));
afPill.setAttribute("data-bspb-ally-filter", "1");
triggerBar.appendChild(afPill);
} else {
const afAdd = makePbChip("ref", "＋ 🎯 觸發對象條件", "點擊限定只有特定系統／顏色／Cost 的卡牌攻擊或登場時才觸發", openAllyFilterPop);
afAdd.classList.add("is-add-hint");
afAdd.setAttribute("data-bspb-ally-filter", "0");
triggerBar.appendChild(afAdd);
}
}
const isMillEv = evList.includes("ON_MILLED_FROM_DECK") || evList.includes("ON_DISCARDED_FROM_HAND");
const isRevEv = evList.includes("ON_REVEALED_FROM_DECK");
const hasSrcFiltNow = Boolean(
ef.milledBy || ef.milledByColor || ef.milledByName || ef.milledByFamily?.length || ef.milledByType?.length ||
ef.revealedBy || ef.revealedByColor || ef.revealedByName || ef.revealedByFamily?.length || ef.revealedByType?.length
);
if (!isReplaceKind && (isMillEv || isRevEv || hasSrcFiltNow)) {
const srcSide = ef.revealedBy || ef.milledBy || "";
const srcColRaw = ef.revealedByColor || ef.milledByColor || "";
const srcCols = Array.isArray(srcColRaw) ? srcColRaw : (srcColRaw ? [srcColRaw] : []);
const srcNm = ef.revealedByName || ef.milledByName || "";
const srcFamRaw = ef.revealedByFamily || ef.milledByFamily || "";
const srcFams = Array.isArray(srcFamRaw) ? srcFamRaw : (srcFamRaw ? [srcFamRaw] : []);
const srcTypes = Array.isArray(ef.revealedByType) && ef.revealedByType.length ? ef.revealedByType : (Array.isArray(ef.milledByType) ? ef.milledByType : []);
const sideLblMap = { self: "自己", self_oracle: "自己《神託》", opponent: "對手", any: "雙方" };
const sParts = [];
if (srcSide) sParts.push(sideLblMap[srcSide] || srcSide);
if (srcCols.length) sParts.push(`${srcCols.join("/")}色`);
if (srcFams.length) sParts.push(`系統「${srcFams.join("/")}」`);
if (srcNm) sParts.push(`「${srcNm}」`);
if (srcTypes.length) sParts.push(srcTypes.map(t => TYPE_SHORT_MAP[t] || t).join("/"));
const srcSummary = sParts.length ? `${sParts.join("")}效果` : "";
const openMillRevPop = (anc) => openTokPopover(anc, "📦 設定從卡組公開／磨牌的來源效果條件", (pop, close) => {
let side = srcSide || "self";
const colSet = new Set(srcCols);
const tpSet = new Set(srcTypes);
let nmVal = srcNm;
let famArr = [...srcFams];
const sideS = el("select", { className: "bsee-select" }, [
["self", "自己效果 (self)"],
["self_oracle", "僅自己《神託》／《真・神託》 (self_oracle)"],
["opponent", "對手效果 (opponent)"],
["any", "雙方任意效果 (any)"]
].map(([k, l]) => el("option", { value: k, text: l })));
sideS.value = side; sideS.onchange = () => { side = sideS.value; };
const colWrap = el("div", { style: { display: "flex", gap: "5px", flexWrap: "wrap" } });
const renderCols = () => {
colWrap.replaceChildren();
[["紅", "🔴 紅"], ["紫", "🟣 紫"], ["綠", "🟢 綠"], ["白", "⚪ 白"], ["黃", "🟡 黃"], ["藍", "🔵 藍"], ["純赤", "純赤"], ["純紫", "純紫"], ["純綠", "純綠"], ["純白", "純白"]].forEach(([ck, cl]) => {
const on = colSet.has(ck);
colWrap.appendChild(el("button", {
type: "button", className: "bspb-cat-pill" + (on ? " is-picked" : ""),
text: `${on ? "✓ " : ""}${cl}`,
onclick: (ev) => { ev.stopPropagation(); if (colSet.has(ck)) colSet.delete(ck); else colSet.add(ck); renderCols(); }
}));
});
};
renderCols();
const tpWrap = el("div", { className: "bsee-checks" });
[["god", "🏛️ 創界神Nexus (god)"], ["spirit", "Spirit"], ["nexus", "Nexus"], ["magic", "Magic"]].forEach(([tk, tl]) => {
const cb = el("input", { type: "checkbox" }); cb.checked = tpSet.has(tk);
cb.onchange = () => { if (cb.checked) tpSet.add(tk); else tpSet.delete(tk); };
tpWrap.appendChild(el("label", {}, [cb, tl]));
});
const famI = el("input", { className: "bsee-input", value: arrToCsv(famArr), placeholder: "例：神星, 烈火（點上方金色膠囊免打字）" });
famI.oninput = () => { famArr = csvToArr(famI.value); };
const nmI = el("input", { className: "bsee-input", value: nmVal, placeholder: "例：ヘルメス / 契約神ヤマトタケル（點上方膠囊免打字）" });
nmI.oninput = () => { nmVal = nmI.value.trim(); };
const pickHost = el("div");
const renderPick = () => {
pickHost.replaceChildren(buildCatalogQuickPickSection({
mode: "both",
getFamilies: () => famArr,
getNames: () => nmVal ? [nmVal] : [],
onToggleFamily: (f) => { const s = new Set(famArr); if (s.has(f)) s.delete(f); else s.add(f); famArr = [...s]; famI.value = famArr.join(", "); renderPick(); },
onToggleName: (n) => { nmVal = nmVal === n ? "" : n; nmI.value = nmVal; renderPick(); }
}));
};
renderPick();
pop.append(
makeField("來源效果歸屬（自己／神託／對手）", sideS),
el("div", { style: { fontSize: "11.5px", color: "#d6cab2" }, text: "限定來源效果顏色（可複選，留空不限）：" }),
colWrap,
makeField("限定來源卡種（如限「創界神Nexus」效果）", tpWrap),
pickHost,
makeField("限定來源系統 (milledByFamily / revealedByFamily)", famI),
makeField("限定來源卡名包含", nmI),
el("div", { style: { display: "flex", justifyContent: "space-between", gap: "6px", paddingTop: "6px", borderTop: "1px solid rgba(212,177,106,0.22)" } }, [
el("button", { type: "button", className: "bsee-btn danger", text: "清空來源條件", onclick: () => {
close();
updEf({ milledBy: undefined, milledByColor: undefined, milledByName: undefined, milledByFamily: undefined, milledByType: undefined, revealedBy: undefined, revealedByColor: undefined, revealedByName: undefined, revealedByFamily: undefined, revealedByType: undefined });
} }),
el("button", { type: "button", className: "bsee-btn primary", text: "✓ 套用來源條件", onclick: () => {
close();
const colArr = [...colSet];
const colOut = colArr.length === 1 ? colArr[0] : (colArr.length > 1 ? colArr : undefined);
const tpOut = tpSet.size ? [...tpSet] : undefined;
const nmOut = nmVal || undefined;
const patch = {};
const famOut = famArr.length ? famArr : undefined;
if (isRevEv || !isMillEv) { patch.revealedBy = side; patch.revealedByColor = colOut; patch.revealedByName = nmOut; patch.revealedByFamily = famOut; patch.revealedByType = tpOut; }
if (isMillEv || !isRevEv) { patch.milledBy = side; patch.milledByColor = colOut; patch.milledByName = nmOut; patch.milledByFamily = famOut; patch.milledByType = tpOut; }
updEf(patch);
} })
])
);
}, { wide: true });
if (srcSummary) {
const mrPill = makeRemovablePrefixPill("is-cond", `📦 來源效果：${srcSummary} ▾`, "點擊修改磨牌／公開的來源效果條件（顏色／神託／創界神／卡名）", openMillRevPop, () => updEf({ milledBy: undefined, milledByColor: undefined, milledByName: undefined, milledByType: undefined, revealedBy: undefined, revealedByColor: undefined, revealedByName: undefined, revealedByType: undefined }));
mrPill.setAttribute("data-bspb-mill-reveal-src", "1");
triggerBar.appendChild(mrPill);
} else {
const mrAdd = makePbChip("ref", "＋ 📦 設來源效果條件（顏色／卡名／神託）", "點擊限定由自己綠色效果／特定創界神／《神託》公開或磨牌時才觸發", openMillRevPop);
mrAdd.classList.add("is-add-hint");
mrAdd.setAttribute("data-bspb-mill-reveal-src", "0");
triggerBar.appendChild(mrAdd);
}
}
triggerBar.appendChild(el("button", {
type: "button", className: "bspb-plus-btn is-back", "data-bspb-back-plus": String(idx),
title: "在後面添加效果／流程／分支",
text: "＋",
onclick: (ev) => { ev.stopPropagation(); openBackActionMenu(ev.currentTarget, null); }
}));
wrap.appendChild(triggerBar);
if (tree.rows.length > 0) {
wrap.appendChild(el("div", { className: "bspb-compact-preview", "data-bspb-preview": String(idx), text: window.BSPhraseBridge.summarizeNaturalZh(tree) }));
const rowsBox = el("div", { className: "bspb-rows" });
tree.rows.forEach((row, rIdx) => {
rowsBox.appendChild(renderPhraseRowElement(idx, row, (updatedRow) => {
const nextRows = [...tree.rows];
nextRows[rIdx] = updatedRow;
commitTree({ ...tree, rows: nextRows });
}, {
onReplace: (anc) => openPbActionPicker(anc, (astNode) => {
const nextRows = [...tree.rows];
nextRows[rIdx] = astNodeToPhraseRow(astNode);
commitTree({ ...tree, rows: nextRows });
}, { title: "🔄 將此句更換為其他效果" }),
onInsertAfter: (anc) => openBackActionMenu(anc, rIdx),
onWrapPrev: rIdx > 0 ? () => {
const prevRow = tree.rows[rIdx - 1];
const wrapped = { ...row, thenRows: [prevRow, ...(row.thenRows || [])] };
const nextRows = [...tree.rows];
nextRows.splice(rIdx - 1, 2, wrapped);
commitTree({ ...tree, isSeq: nextRows.length > 1, rows: nextRows });
} : null,
onMoveUp: rIdx > 0 ? () => {
const nextRows = [...tree.rows];
[nextRows[rIdx - 1], nextRows[rIdx]] = [nextRows[rIdx], nextRows[rIdx - 1]];
commitTree({ ...tree, isSeq: nextRows.length > 1, rows: nextRows });
} : null,
onMoveDown: rIdx < tree.rows.length - 1 ? () => {
const nextRows = [...tree.rows];
[nextRows[rIdx], nextRows[rIdx + 1]] = [nextRows[rIdx + 1], nextRows[rIdx]];
commitTree({ ...tree, isSeq: nextRows.length > 1, rows: nextRows });
} : null,
onDelete: () => {
const nextRows = tree.rows.filter((_, k) => k !== rIdx);
commitTree({ ...tree, isSeq: nextRows.length > 1, rows: nextRows });
}
}));
});
wrap.appendChild(rowsBox);
}
if (pbExpandedTokenTray.has(idx)) {
const trayWrap = renderFreeTokenBuilder(idx, tree, commitTree, (n) => insertPhraseNodeAt(n, null));
const closeBtn = el("button", { type: "button", className: "bspb-act-btn", text: "✕ 收合組句槽", onclick: () => { pbExpandedTokenTray.delete(idx); renderEffectEditorContent(false); } });
trayWrap.querySelector(".bspb-tray-head > div")?.appendChild(closeBtn);
wrap.appendChild(trayWrap);
}
const emptySeq2 = () => ({ type: "SEQ", nodes: [] });
const repQuickBtns = isReplaceKind ? [
el("button", { type: "button", className: "bspb-dock-btn is-mod", "data-bspb-dock-replace-stay": "1", text: "🛡️ ＋ 留在場上", title: "一鍵加入「以相同狀態留在場上」替換", onclick: () => insertPhraseNodeAt({ op: "ADD_MODIFIER", scope: "event", modifier: { stayOnField: true }, text: "留在場上" }) }),
el("button", { type: "button", className: "bspb-dock-btn is-mod", "data-bspb-dock-replace-turn": "1", text: "🔄 ＋ 轉醒翻面留場", title: "一鍵加入「翻轉轉醒並留在場上」", onclick: () => {
const curRows = [...tree.rows, astNodeToPhraseRow({ op: "SET_CARD_STATE", state: "flip_turn", query: { card: "$self" }, optional: false, text: "翻轉轉醒" }), astNodeToPhraseRow({ op: "ADD_MODIFIER", scope: "event", modifier: { stayOnField: true }, text: "轉醒留在場上" })];
commitTree({ ...tree, isSeq: curRows.length > 1, rows: curRows });
} }),
el("button", { type: "button", className: "bspb-dock-btn is-act", "data-bspb-dock-replace-hand": "1", text: "↩️ ＋ 改為返回手牌", title: "一鍵加入「這張卡可以返回手牌」（如 BS55-TX02(B)）", onclick: () => insertPhraseNodeAt({ op: "MOVE_CARDS", optional: true, query: { card: "$self" }, to: { owner: "self", zone: "hand" }, text: "這張卡可以返回手牌" }) }),
el("button", { type: "button", className: "bspb-dock-btn is-cond", "data-bspb-dock-replace-life": "1", text: "❤️ ＋ 防止生命減少", title: "一鍵加入「防止本次生命值減少」", onclick: () => insertPhraseNodeAt({ op: "ADD_MODIFIER", scope: "event", modifier: { preventLifeLoss: true }, text: "防止生命值減少" }) })
] : [];
const directDock = el("div", { className: "bspb-direct-dock", "data-bspb-direct-dock": String(idx) }, [
...repQuickBtns,
el("button", { type: "button", className: "bspb-dock-btn", text: "＋ 接著做…", title: "從 14 種動作中選取下一步", onclick: (ev) => { ev.stopPropagation(); openBackActionMenu(ev.currentTarget, null); } }),
el("button", { type: "button", className: "bspb-dock-btn is-ref", text: "❓ ＋ 如果…就…", title: "加入條件分支（達成時可無限加多種不同效果）", onclick: () => insertPhraseNodeAt({ type: "IF", cond: {}, then: emptySeq2() }, null) }),
el("button", { type: "button", className: "bspb-dock-btn is-flow", text: "💰 ＋ 只要…／那個時候", title: "加入代價➔多結果銜接", onclick: () => insertPhraseNodeAt({ type: "PAY_THEN", cost: emptySeq2(), then: emptySeq2() }, null) }),
el("button", { type: "button", className: "bspb-dock-btn is-flow", text: "⚖️ ＋ 或者（二選一）", title: "加入並排二選一分支", onclick: () => insertPhraseNodeAt({ type: "CHOOSE", options: [emptySeq2(), emptySeq2()] }, null) }),
el("button", { type: "button", className: "bspb-dock-btn is-flow", "data-bspb-dock-repeat": "1", text: "🔁 ＋ 每有N張／重複", title: "加入「自己每有3張手牌計1次／重複N次」框", onclick: () => insertPhraseNodeAt({ type: "REPEAT", timesExpr: "floor(ownHandCount() / 3)", body: emptySeq2() }, null) }),
el("button", { type: "button", className: "bspb-dock-btn is-param", text: "✨ ＋ 界放", title: "加入【界放】創界神移 Core ➔ 多結果", onclick: () => insertPhraseNodeAt({ op: "GRAN_RELEASE", amount: 1, godQuery: { owner: "self", zones: ["god"], types: ["god", "nexus"], count: 1 }, then: emptySeq2(), optional: true }, null) }),
el("button", { type: "button", className: "bspb-dock-btn is-param", text: "🛡️ ＋ 尾句強化", title: "加入尾句（封爆裂／不可防止／無色／不能留場）", onclick: () => insertPhraseNodeAt({ type: "TRAILING_MOD", cond: null, effectTag: "any", modKind: "noBurst", mode: "all", exceptSources: [] }, null) }),
el("button", { type: "button", className: "bspb-dock-btn", text: "🔴 ＋ 移魂Core", title: "加入移動 [魂Core] 步驟", onclick: () => insertPhraseNodeAt({ op: "MOVE_SOUL_CORE", owner: "self", fromZones: ["reserve", "trash"], toZone: "count", optional: true }, null) }),
el("button", { type: "button", className: "bspb-dock-btn is-flow", text: "⚡ ＋ 這個效果發揮後", title: "插入官方派生清倉界線", onclick: () => insertPhraseNodeAt({ type: "DERIVED_BARRIER", commitStandby: true }, null) })
]);
wrap.appendChild(directDock);
return wrap;
}
const PB_PARTS_CATALOG = {
flow: [
{ id: "flow_trailing", cat: "flow", label: "🛡️ 尾句強化（不可防止／無色）", instantCtrl: () => makeDefaultNode("CTRL:TRAILING_MOD") },
{ id: "flow_barrier", cat: "flow", label: "⚡ 這個效果發揮後", instantCtrl: () => makeDefaultNode("CTRL:DERIVED_BARRIER") },
{ id: "flow_choose", cat: "flow", label: "⚖️ 或者（二選一）", instantCtrl: () => ({ type: "CHOOSE", options: [{ type: "SEQ", nodes: [] }, { type: "SEQ", nodes: [] }], text: "選擇以下 1 項執行" }) },
{ id: "flow_pay_then", cat: "flow", label: "🔗 藉由…使…（代價➔結果）", instantCtrl: () => makeDefaultNode("CTRL:PAY_THEN") },
{ id: "flow_if", cat: "flow", label: "❓ 如果…（條件分支）", instantCtrl: () => makeDefaultNode("CTRL:IF") },
{ id: "flow_repeat", cat: "flow", label: "🔁 重複 2 次", instantCtrl: () => makeDefaultNode("CTRL:REPEAT") }
],
target: [
{ id: "own_opp", cat: "target", label: "對手", patch: { owner: "opponent" } },
{ id: "own_self", cat: "target", label: "自己", patch: { owner: "self" } },
{ id: "own_selfcard", cat: "target", label: "這張卡", patch: { selfCard: true } },
{ id: "cnt_1", cat: "target", label: "1 張", patch: { count: 1, upTo: false, all: false } },
{ id: "cnt_3up", cat: "target", label: "最多 3 張", patch: { count: 3, upTo: true, all: false } },
{ id: "cnt_all", cat: "target", label: "全部", patch: { all: true, upTo: false } },
{ id: "tp_sp", cat: "target", label: "Spirit", patch: { addType: "spirit" } },
{ id: "tp_ult", cat: "target", label: "Ultimate", patch: { addType: "ultimate" } },
{ id: "tp_spult", cat: "target", label: "Spirit/Ultimate", patch: { types: ["spirit", "ultimate"] } },
{ id: "tp_nex", cat: "target", label: "Nexus", patch: { addType: "nexus" } },
{ id: "tp_god", cat: "target", label: "創界神Nexus", patch: { types: ["god", "nexus"], zone: "god" } },
{ id: "tp_brv", cat: "target", label: "Brave", patch: { addType: "brave" } }
],
ref: [
{ id: "col_red", cat: "ref", label: "紅色", patch: { addColor: "紅" } },
{ id: "col_pur", cat: "ref", label: "紫色", patch: { addColor: "紫" } },
{ id: "col_grn", cat: "ref", label: "綠色", patch: { addColor: "綠" } },
{ id: "col_wht", cat: "ref", label: "白色", patch: { addColor: "白" } },
{ id: "col_ylw", cat: "ref", label: "黃色", patch: { addColor: "黃" } },
{ id: "col_blu", cat: "ref", label: "藍色", patch: { addColor: "藍" } },
{ id: "bp_10k", cat: "ref", label: "BP 10000 以下", patch: { maxBP: 10000 } },
{ id: "cost_5", cat: "ref", label: "Cost 5 以下", patch: { maxCost: 5 } },
{ id: "ref_oh_cost", cat: "ref", label: "與對手手元區相同 Cost", patch: { lockZoneProp: { zone: "openhand", zoneOwner: "self", prop: "cost", cardTypes: [] } } },
{ id: "ref_tr_cost", cat: "ref", label: "與對手廢棄區相同 Cost", patch: { lockZoneProp: { zone: "trash", zoneOwner: "self", prop: "cost", cardTypes: [] } } }
],
action: [
{ id: "act_openhand", cat: "action", label: "放置至手元區", patch: { action: "move_cards", dest: "openhand" } },
{ id: "act_destroy", cat: "action", label: "破壞", patch: { action: "move_cards", dest: "trash", reason: "destroy" } },
{ id: "act_bounce", cat: "action", label: "返回手牌", patch: { action: "move_cards", dest: "hand" } },
{ id: "act_deckbtm", cat: "action", label: "返回卡組底", patch: { action: "move_cards", dest: "deck_bottom" } },
{ id: "act_exclude", cat: "action", label: "除外", patch: { action: "move_cards", dest: "exclude" } },
{ id: "act_draw", cat: "action", label: "抽牌", patch: { action: "draw" } },
{ id: "act_reveal", cat: "action", label: "公開卡組頂 3 張檢索", patch: { action: "reveal_deck" } },
{ id: "act_godcore", cat: "action", label: "1 Core 移至這張卡", patch: { action: "god_core_to_self", coreAmt: 1 } },
{ id: "act_spacecore", cat: "action", label: "從空間 +1 Core", patch: { action: "space_core", coreAmt: 1 } },
{ id: "act_count", cat: "action", label: "計數值 +1", patch: { action: "count_add", delta: 1 } },
{ id: "act_refresh", cat: "action", label: "回復", patch: { action: "state", state: "refresh" } },
{ id: "act_exhaust", cat: "action", label: "疲勞", patch: { action: "state", state: "exhaust" } },
{ id: "act_lockuse", cat: "action", label: "不可使用（動態封鎖）", patch: { action: "lock_use" } },
{ id: "act_unblock", cat: "action", label: "不可防禦", patch: { action: "mod", modKey: "unblockable" } },
{ id: "act_noburst", cat: "action", label: "不可發動爆裂", patch: { action: "mod", modKey: "noBurst" } }
],
mod: [
{ id: "mod_must", cat: "mod", label: "須（強制）", patch: { optional: false } },
{ id: "mod_may", cat: "mod", label: "可以（可選）", patch: { optional: true } },
{ id: "sc_battle", cat: "mod", label: "這次戰鬥期間", patch: { scope: "battle" } },
{ id: "sc_turn", cat: "mod", label: "這個回合期間", patch: { scope: "turn" } },
{ id: "sc_nextend", cat: "mod", label: "直到下個自己結束階段", patch: { scope: "until_next_own_end" } }
],
param: [
{ id: "prm_tag1", cat: "param", label: "🏷️ 寫有的「1張」(#A)", patch: { paramKey: "A", defaultVal: 1 } },
{ id: "prm_ov10", cat: "param", label: "➔ 變更為「10張」", patch: { overrideVal: 10 } },
{ id: "prm_pay7", cat: "param", label: "💎 只要支付 7 Cost", patch: { payCostAmt: 7 } },
{ id: "prm_pay3", cat: "param", label: "💎 只要支付 3 Cost", patch: { payCostAmt: 3 } }
]
};
function compileTokenTray(tokens) {
if (!Array.isArray(tokens) || !tokens.length) return null;
const st = {
owner: "opponent", selfCard: false, count: 1, upTo: false, all: false,
types: [], colors: [], zone: "field", maxBP: null, maxCost: null,
action: "", dest: "openhand", reason: "", coreAmt: 1, delta: 1, state: "refresh",
modKey: "", lockZoneProp: null, optional: false, scope: "battle",
paramKey: "", defaultVal: null, overrideVal: null, payCostAmt: null
};
tokens.forEach(tok => {
const p = tok?.patch || {};
if (p.owner) st.owner = p.owner;
if (p.selfCard) st.selfCard = true;
if (p.count != null) st.count = p.count;
if (p.upTo != null) st.upTo = p.upTo;
if (p.all != null) st.all = p.all;
if (Array.isArray(p.types)) st.types = [...p.types];
if (p.addType && !st.types.includes(p.addType)) st.types.push(p.addType);
if (p.addColor && !st.colors.includes(p.addColor)) st.colors.push(p.addColor);
if (p.zone) st.zone = p.zone;
if (p.maxBP != null) st.maxBP = p.maxBP;
if (p.maxCost != null) st.maxCost = p.maxCost;
if (p.action) st.action = p.action;
if (p.dest) st.dest = p.dest;
if (p.reason) st.reason = p.reason;
if (p.coreAmt != null) st.coreAmt = p.coreAmt;
if (p.delta != null) st.delta = p.delta;
if (p.state) st.state = p.state;
if (p.modKey) st.modKey = p.modKey;
if (p.lockZoneProp) st.lockZoneProp = deepClone(p.lockZoneProp);
if (typeof p.optional === "boolean") st.optional = p.optional;
if (p.scope) st.scope = p.scope;
if (p.paramKey) st.paramKey = p.paramKey;
if (p.defaultVal != null) st.defaultVal = p.defaultVal;
if (p.overrideVal != null) st.overrideVal = p.overrideVal;
if (p.payCostAmt != null) st.payCostAmt = p.payCostAmt;
});
const buildQuery = () => {
if (st.selfCard) return { card: "$self" };
const q = { owner: st.owner, zones: [st.zone || "field"], types: st.types.length ? st.types : ["spirit", "ultimate"], count: st.count };
if (st.all) q.all = true;
else if (st.upTo) q.upTo = true;
if (st.colors.length) q.colors = [...st.colors];
if (st.maxBP != null) q.maxBP = st.maxBP;
if (st.maxCost != null) q.maxCost = st.maxCost;
return q;
};
let mainNode = null;
if (st.action === "lock_use" || (st.lockZoneProp && !st.action)) {
const lk = st.lockZoneProp || { zone: "openhand", zoneOwner: "self", prop: "cost", cardTypes: [] };
const lockNode = { op: "ADD_MODIFIER", scope: st.scope || "battle", modifier: { lockCardUseByZoneProp: lk }, optional: false, text: "動態封鎖對手使用與指定區域相同屬性卡牌" };
if (st.zone === "god" || tokens.some(t => t.id === "act_godcore")) {
const gq = { owner: "self", zones: ["god"], types: ["god", "nexus"], count: 1, ...(st.colors.length ? { colors: [...st.colors] } : {}) };
mainNode = {
type: "PAY_THEN", optional: true,
cost: { op: "MOVE_CORES", from: { query: gq }, to: { card: "$self" }, amount: st.coreAmt || 1, optional: true, text: `自己${st.colors.join("")}創界神Nexus上${st.coreAmt || 1}個Core放置在這張卡上` },
then: lockNode
};
} else {
mainNode = lockNode;
}
} else if (st.action === "god_core_to_self") {
const gq = { owner: "self", zones: ["god"], types: ["god", "nexus"], count: 1, ...(st.colors.length ? { colors: [...st.colors] } : {}) };
mainNode = { op: "MOVE_CORES", from: { query: gq }, to: { card: "$self" }, amount: st.coreAmt || 1, optional: st.optional, text: `自己${st.colors.join("")}創界神Nexus上${st.coreAmt || 1}個Core放置在這張卡上` };
} else if (st.action === "space_core") {
mainNode = { op: "MOVE_CORES", from: { zone: "space" }, to: st.selfCard ? { card: "$self" } : { owner: "self", zone: "reserve" }, amount: st.coreAmt || 1, optional: st.optional, text: `從空間放置 ${st.coreAmt || 1} 個 Core` };
} else if (st.action === "draw") {
mainNode = { op: "MOVE_CARDS", query: { owner: "self", zones: ["deck"], position: "top", count: st.count || 1 }, to: { owner: "self", zone: "hand" }, optional: st.optional, text: `從自己卡組抽 ${st.count || 1} 張牌` };
} else if (st.action === "reveal_deck") {
mainNode = { op: "MOVE_CARDS", mode: "reveal_deck", revealCount: 3, pickQuery: { owner: "self", zones: ["deck"], count: 1, upTo: true }, pickTo: { owner: "self", zone: "hand", freePlay: false }, restTo: "bottom", optional: true, text: "公開卡組頂 3 張檢索" };
} else if (st.action === "count_add") {
mainNode = { op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: st.delta || 1, optional: st.optional, text: `自己計數值 +${st.delta || 1}` };
} else if (st.action === "state") {
mainNode = { op: "SET_CARD_STATE", state: st.state || "refresh", query: buildQuery(), optional: st.optional, text: st.state === "exhaust" ? "使目標疲勞" : "回復目標" };
} else if (st.action === "mod") {
const mod = {}; mod[st.modKey || "unblockable"] = true;
const isGlobal = st.modKey === "noBurst";
mainNode = { op: "ADD_MODIFIER", scope: st.scope || "battle", ...(isGlobal ? {} : { targetQuery: { card: "$self" } }), modifier: mod, optional: false, text: "施加期間限定效果" };
} else {
const toObj = { owner: "card_owner", zone: st.dest || "openhand" };
if (st.reason) toObj.reason = st.reason;
mainNode = { op: "MOVE_CARDS", query: buildQuery(), to: toObj, optional: st.optional, text: "移動目標卡牌" };
}
if (st.paramKey || st.overrideVal != null || st.payCostAmt != null) {
const pk = st.paramKey || "A";
const dv = st.defaultVal != null ? st.defaultVal : (mainNode.query?.count ?? 1);
const ov = st.overrideVal != null ? st.overrideVal : Math.max(dv + 1, 10);
const payAmt = st.payCostAmt != null ? st.payCostAmt : 7;
if (mainNode.query) {
mainNode.query.count = dv;
mainNode.query.countParam = pk;
}
return {
type: "PARAM_OVERRIDE",
paramKey: pk,
defaultVal: dv,
overrideVal: ov,
optional: true,
cost: { op: "MOVE_CORES", from: { owner: "self", zone: "pay_cost" }, to: { owner: "self", zone: "trash_core" }, amount: payAmt, optional: false, text: `支付 ${payAmt} Cost` },
body: mainNode,
text: `只要支付 ${payAmt} Cost，這個效果寫有的「${dv}」就變更為「${ov}」`
};
}
return mainNode;
}
const pbDraftTrays = new Map();
const pbActivePalCat = new Map();
function renderFreeTokenBuilder(efIdx, tree, commitTree, appendPhraseNode) {
if (!pbDraftTrays.has(efIdx)) pbDraftTrays.set(efIdx, []);
if (!pbActivePalCat.has(efIdx)) pbActivePalCat.set(efIdx, "target");
const box = el("div", { className: "bspb-builder-box", "data-bspb-builder": String(efIdx) });
const rerenderBuilder = () => {
box.innerHTML = "";
const trayTokens = pbDraftTrays.get(efIdx) || [];
const activeCat = pbActivePalCat.get(efIdx) || "target";
const hasTarget = trayTokens.some(t => t.cat === "target");
const hasAction = trayTokens.some(t => t.cat === "action");
const hintCat = !hasTarget ? "target" : (!hasAction ? "action" : "mod");
const head = el("div", { className: "bspb-tray-head" }, [
el("span", { className: "bspb-tray-title", text: "🧱 自由組句槽（從下方 6 類零件盤逐粒撳入去砌，再按確認加入效果）" }),
el("div", { style: { display: "inline-flex", gap: "5px", flexWrap: "wrap" } }, [
trayTokens.length > 0 && el("button", {
type: "button", className: "bspb-act-btn", text: "↺ 清空句槽",
onclick: () => { pbDraftTrays.set(efIdx, []); rerenderBuilder(); }
}),
el("button", {
type: "button",
className: "bspm-btn primary",
disabled: trayTokens.length === 0,
text: "✓ 確認加入此句至上方效果",
onclick: () => {
const built = compileTokenTray(trayTokens);
if (!built) return;
pbDraftTrays.set(efIdx, []);
appendPhraseNode(built);
}
})
])
]);
box.appendChild(head);
const slots = el("div", { className: "bspb-tray-slots", "data-bspb-tray-slots": String(efIdx) });
if (!trayTokens.length) {
slots.appendChild(el("span", { className: "bspb-tray-empty", text: "空白句槽：點擊下方零件（例如先按「對象」[對手] ➔ [最多 3 張] ➔ [Spirit/Ultimate]，再按「動作」[放置至手元區]）…" }));
} else {
trayTokens.forEach((tok, ti) => {
slots.appendChild(el("span", { className: `bspb-tray-token cat-${tok.cat}` }, [
el("span", { text: tok.label }),
el("button", {
type: "button", className: "bspb-tray-del", title: "拔走這粒積木", text: "✕",
onclick: () => { trayTokens.splice(ti, 1); rerenderBuilder(); }
})
]));
});
}
box.appendChild(slots);
if (trayTokens.length) {
const previewNode = compileTokenTray(trayTokens);
box.appendChild(el("div", { className: "bspb-tray-preview", text: `⚡ 即時翻譯：${summarizeSingleNodeNaturalZh(previewNode)}` }));
}
const tabs = el("div", { className: "bspb-pal-tabs" }, window.BSPhraseBridge.PHRASE_CATEGORIES.map((c, ci) =>
el("button", {
type: "button",
className: "bspb-pal-tab" + (activeCat === c.id ? " is-active" : "") + (hintCat === c.id && activeCat !== c.id ? " is-hint" : ""),
"data-bspb-pal-tab": c.id,
onclick: () => { pbActivePalCat.set(efIdx, c.id); rerenderBuilder(); }
}, [
el("span", { style: { display: "inline-block", width: "8px", height: "8px", borderRadius: "2px", background: c.color } }),
el("span", { text: `${ci + 1}. ${c.label}` })
])
));
box.appendChild(tabs);
const grid = el("div", { className: "bspb-pal-grid", "data-bspb-pal-grid": activeCat });
(PB_PARTS_CATALOG[activeCat] || []).forEach(part => {
grid.appendChild(makePbChip(part.cat, `＋ ${part.label}`, part.instantCtrl ? "點擊直接插入此流程結構至上方效果" : "點擊把此碎片放入自由組句槽", () => {
if (typeof part.instantCtrl === "function") {
appendPhraseNode(part.instantCtrl());
return;
}
trayTokens.push(part);
rerenderBuilder();
}));
});
box.appendChild(grid);
};
rerenderBuilder();
return box;
}
window.__bseePhraseRenderProbe = function (effectsArr) {
const savedMode = editorViewMode;
const savedDraft = deepClone(draftEffects);
const host = document.createElement("div");
host.id = "__st_bspb_probe_" + Date.now();
host.style.cssText = "position:fixed;left:-9999px;top:0;width:960px;visibility:hidden;pointer-events:auto;";
document.body.appendChild(host);
editorViewMode = "phrase";
draftEffects = deepClone(Array.isArray(effectsArr) ? effectsArr : []);
const mountAll = () => {
host.innerHTML = "";
draftEffects.forEach((ef, idx) => {
const upd = (patch) => {
const nx = { ...draftEffects[idx], ...patch, customEdited: true };
for (const k of Object.keys(nx)) { if (nx[k] === undefined) delete nx[k]; }
draftEffects[idx] = nx;
mountAll();
};
host.appendChild(renderPhraseEffectBody(ef, idx, upd));
});
};
mountAll();
return {
host,
getDraft: () => stripInternalKeys(draftEffects),
rerender: mountAll,
cleanup: () => {
closeTokPopover();
host.remove();
editorViewMode = savedMode;
draftEffects = savedDraft;
}
};
};
window.setEffectEditorViewMode = function () {
editorViewMode = "phrase";
document.getElementById("bsee-mode-phrase")?.classList.add("is-active");
if (activeTab !== "visual") { activeTab = "visual"; }
closeTokPopover();
renderEffectEditorContent(false);
};
const ACTION_PALETTE_ITEMS = [
{ cat: "base", title: "🃏 抽牌（從牌組頂抽 1 張）", desc: "MOVE_CARDS：deck ➔ hand", kw: "抽 抽牌 draw 卡組 手牌", makeNode: () => ({ op: "MOVE_CARDS", query: { owner: "self", zones: ["deck"], position: "top", count: 1 }, to: { owner: "self", zone: "hand" }, optional: false, text: "從自己卡組抽 1 張牌" }) },
{ cat: "base", title: "💥 破壞對手 Spirit（炸卡）", desc: "MOVE_CARDS：對手場上 BP 以下破壞", kw: "炸 破壞 destroy spirit bp", makeNode: () => ({ op: "MOVE_CARDS", query: { owner: "opponent", zones: ["field"], types: ["spirit"], maxBP: 10000, count: 1 }, to: { owner: "card_owner", zone: "trash", reason: "destroy" }, optional: true, text: "破壞對手 1 張 BP10000 以下 Spirit" }) },
{ cat: "base", title: "↩️ 對手 Spirit 或【爆裂】返回卡組底", desc: "跨區跨類選取：場上 Spirit／蓋覆 Burst ➔ 卡組底", kw: "回底 卡組底 彈 爆裂 burst spirit pb46 モモタロス", makeNode: () => ({ op: "MOVE_CARDS", query: { owner: "opponent", zones: ["field", "burst"], types: ["spirit", "burst"], count: 1 }, to: { owner: "card_owner", zone: "deck_bottom" }, optional: true, text: "將對手 1 張 Spirit 或【爆裂】返回卡組最下方" }) },
{ cat: "base", title: "↩️ 彈回對手卡牌至手牌（回手）", desc: "MOVE_CARDS：對手場上 ➔ 手牌", kw: "回手 返回手牌 bounce hand", makeNode: () => ({ op: "MOVE_CARDS", query: { owner: "opponent", zones: ["field"], types: ["spirit", "ultimate"], count: 1 }, to: { owner: "card_owner", zone: "hand" }, optional: true, text: "將對手 1 張 Spirit 返回手牌" }) },
{ cat: "base", title: "🔍 公開牌組頂檢索（reveal_deck）", desc: "公開 3 張挑選加入手牌／手元，餘放底或廢棄", kw: "公開 檢索 reveal 牌組 找卡", makeNode: () => ({ op: "MOVE_CARDS", mode: "reveal_deck", revealCount: 3, pickQuery: { owner: "self", zones: ["deck"], count: 1, upTo: true }, pickTo: { owner: "self", zone: "hand", freePlay: false }, restTo: "bottom", optional: true, text: "公開卡組頂 3 張，挑選對象加入手牌" }) },
{ cat: "base", title: "♻️ 廢棄區回收至手牌", desc: "MOVE_CARDS：己方廢棄區 ➔ 手牌", kw: "回收 廢棄區 trash 手牌 墓地", makeNode: () => ({ op: "MOVE_CARDS", query: { owner: "self", zones: ["trash"], count: 1 }, to: { owner: "self", zone: "hand" }, optional: true, text: "從廢棄區回收 1 張卡牌加入手牌" }) },
{ cat: "base", title: "⚡ 自己計數值 +1 (Count)", desc: "MODIFY_COUNTER：count +1", kw: "計數 count +1 契約", makeNode: () => ({ op: "MODIFY_COUNTER", owner: "self", stat: "count", delta: 1, optional: false, text: "自己計數值 +1" }) },
{ cat: "base", title: "💎 從空間加 1 個 Core", desc: "MOVE_CORES：空間 ➔ 己方 Spirit/自身", kw: "加core 空間 core 充能", makeNode: () => ({ op: "MOVE_CORES", from: { zone: "space" }, to: { card: "$self" }, amount: 1, optional: false, text: "從空間放置 1 個 Core 到這張卡上" }) },
{ cat: "base", title: "🔥 削對手生命值至空間（依場上卡數＋上限）", desc: "MOVE_CORES：對手生命 ➔ 空間（amountBy + maxCount）", kw: "生命 燒血 扣血 光導 上限 bs47 空間 life", makeNode: () => ({ op: "MOVE_CORES", from: { owner: "opponent", zone: "life" }, to: { zone: "space" }, amountBy: { owner: "self", zones: ["field"], types: ["spirit"], families: ["光導"], perCardBonus: 1, maxCount: 3 }, optional: false, text: "依己方指定系統 Spirit 數（最多 3 個）將對手生命值移至空間" }) },
{ cat: "base", title: "💎 移除對手 Spirit 上 Core 至預備區", desc: "MOVE_CORES：對手場上 ➔ 預備區（消滅）", kw: "移core 拔core 消滅 預備區", makeNode: () => ({ op: "MOVE_CORES", from: { query: { owner: "opponent", zones: ["field"], types: ["spirit"], count: 1 } }, to: { owner: "opponent", zone: "reserve" }, amount: 2, optional: true, text: "將對手 1 張 Spirit 上 2 個 Core 移至預備區" }) },
{ cat: "base", title: "🔄 回復自身（Refresh）", desc: "SET_CARD_STATE：refresh $self", kw: "回復 refresh 站起來 連擊", makeNode: () => ({ op: "SET_CARD_STATE", state: "refresh", query: { card: "$self" }, optional: false, text: "回復這張 Spirit" }) },
{ cat: "base", title: "💤 疲勞／重疲勞對手 Spirit", desc: "SET_CARD_STATE：exhaust / heavy_exhaust", kw: "疲勞 重疲勞 exhaust 橫置", makeNode: () => ({ op: "SET_CARD_STATE", state: "exhaust", query: { owner: "opponent", zones: ["field"], types: ["spirit"], count: 1 }, optional: true, text: "使對手 1 張 Spirit 疲勞" }) },
{ cat: "adv", title: "✨ 【界放】己方創界神移 Core 至自身 ➔ 追加效果", desc: "GRAN_RELEASE：嚴格足額扣己方創界神 Core 後觸發 then", kw: "界放 gran release 創界神 追加", makeNode: () => makeDefaultNode("OP:GRAN_RELEASE") },
{ cat: "adv", title: "🔴 移動 [魂Core]（計數區⇄預備／廢棄）", desc: "MOVE_SOUL_CORE：妖蛇／計數區魂Core 專用", kw: "魂core soul core 計數區 妖蛇", makeNode: () => makeDefaultNode("OP:MOVE_SOUL_CORE") },
{ cat: "adv", title: "⚡ 【變換】手牌與場上 Spirit 互換", desc: "CHANGE_SWAP：繼承 Core 並回復上場", kw: "變換 change swap 互換 替換", makeNode: () => makeDefaultNode("OP:CHANGE_SWAP") },
{ cat: "adv", title: "🛡️ 施加不可防禦 (unblockable)", desc: "ADD_MODIFIER：本回合／本戰不可被防禦", kw: "不可防禦 unblockable 穿防 攻擊", makeNode: () => ({ op: "ADD_MODIFIER", scope: "battle", targetQuery: { card: "$self" }, modifier: { unblockable: true }, optional: false, text: "這次戰鬥中，這張 Spirit 不會被防禦" }) },
{ cat: "adv", title: "💎 施加 BP 加成／追加標誌 Buff", desc: "ADD_MODIFIER：本回合 BP +5000 / 標誌 +1", kw: "buff bp 標誌 symbol 加攻", makeNode: () => ({ op: "ADD_MODIFIER", scope: "turn", targetQuery: { card: "$self" }, modifier: { bpDelta: 5000, symbolDelta: 1 }, optional: false, text: "本回合 BP +5000、標誌 +1" }) },
{ cat: "adv", title: "✨ 追加煌臨元／自身合體至煌臨主體", desc: "ATTACH_CARD：add_advent_source / brave_self_to_advent_host", kw: "煌臨元 合體 brave attach 電王", makeNode: () => ({ op: "ATTACH_CARD", mode: "add_advent_source", query: { owner: "self", zones: ["field", "soul_state", "advent_source"], count: 1 }, host: "$self", optional: true, text: "追加對象卡作為煌臨元" }) },
{ cat: "adv", title: "⏭️ 結束攻擊階段／結束戰鬥／結束回合", desc: "CONTROL_FLOW_PHASE：流程控制", kw: "結束 攻階 戰鬥 回合 跳過 end", makeNode: () => ({ op: "CONTROL_FLOW_PHASE", action: "end_attack_step", optional: false, text: "結束攻擊階段" }) },
{ cat: "adv", title: "🔀 查看並重排卡組順序", desc: "REORDER_CARDS：查看牌組頂並依任意順序放回", kw: "重排 排序 看牌頂 reorder", makeNode: () => makeDefaultNode("OP:REORDER_CARDS") },
{ cat: "ctrl", title: "❓ 條件分支（IF 達成時／未達成時）", desc: "CTRL:IF：滿足條件才執行 then，否則執行 else", kw: "if 條件 分支 如果 否則", makeNode: () => makeDefaultNode("CTRL:IF") },
{ cat: "ctrl", title: "💰 支付代價 ➔ 成功後執行（PAY_THEN）", desc: "CTRL:PAY_THEN：先做代價，成功才執行結果", kw: "代價 pay then 只要 捨棄", makeNode: () => makeDefaultNode("CTRL:PAY_THEN") },
{ cat: "ctrl", title: "🔁 重複執行 N 次（REPEAT）", desc: "CTRL:REPEAT：固定或公式次數重複", kw: "重複 repeat 次數 迴圈", makeNode: () => makeDefaultNode("CTRL:REPEAT") },
{ cat: "ctrl", title: "⏳ 這個效果發揮後（派生結算界線）", desc: "CTRL:DERIVED_BARRIER：先等待前段派生效果與待機離場全結算再執行後段", kw: "發揮後 派生 derived barrier 待機", makeNode: () => makeDefaultNode("CTRL:DERIVED_BARRIER") },
{ cat: "ctrl", title: "🏷️ 前置改寫數值（PARAM_OVERRIDE：寫有的 X 變更為 Y）", desc: "執行前先詢問支付 Cost 或判條件，改寫參數 #A 後單次同時結算主動作", kw: "變更為 改為 寫有的 支付 cost param override 1張 10張", makeNode: () => makeDefaultNode("CTRL:PARAM_OVERRIDE") },
{ cat: "adv", title: "🔮 借用卡牌效果發揮（INVOKE_CARD_EFFECT）", desc: "無色／免付費借用召喚時、攻擊時、主要或界放效果", kw: "借用 複製 發揮 invoke colorless 無色", makeNode: () => makeDefaultNode("OP:INVOKE_CARD_EFFECT") },
{ cat: "adv", title: "💥 立即發動設置中爆裂（ACTIVATE_BURST）", desc: "ACTIVATE_BURST：無視條件立即翻開並發動己方爆裂", kw: "爆裂 burst 立即發動 activate", makeNode: () => makeDefaultNode("OP:ACTIVATE_BURST") },
{ cat: "adv", title: "🚫 施加「不能留在場上（封鎖留場替換）」", desc: "ADD_MODIFIER：自訂來源／原因／卡種／魂狀態之結構化封鎖", kw: "不能留在場上 留場 替換 封鎖 noLeaveFieldReplace 哥吉拉 cb28", makeNode: () => ({ op: "ADD_MODIFIER", scope: "battle", modifier: { noLeaveFieldReplace: { sourceScope: "self", cause: "bp_destroy", victimTypes: ["Spirit", "Brave"], allowSoulState: true } }, optional: false, text: "這次戰鬥中，被這張卡的BP破壞效果破壞的Spirit/Brave不能留在場上" }) },
{ cat: "adv", title: "💬 手動結算提醒節點 (MANUAL_REMIND)", desc: "僅於頂部「手動兜底提示：ON」時彈出邊角提醒，OFF 時靜默", kw: "手動 提醒 兜底 manual remind 臨時", makeNode: () => makeDefaultNode("OP:MANUAL_REMIND") },
{ cat: "adv", title: "💎 雙方全手牌返回各自卡組底", desc: "MOVE_CARDS：雙方(any)全部手牌 ➔ 各自卡組底", kw: "雙方 互相 手牌 回底 卡組底 量子爆發 cb29", makeNode: () => ({ op: "MOVE_CARDS", query: { owner: "any", zones: ["hand"], all: true }, to: { owner: "card_owner", zone: "deck_bottom" }, optional: false, text: "互相各自全部手牌返回各自卡組最下方" }) },
{ cat: "adv", title: "💥 合計最多自身 Cost 破壞（動態 sumLimit）", desc: "MOVE_CARDS：sumLimit.maxExpr = selfCost()", kw: "合計 自身cost 破壞 sumlimit selfcost cb29 クアンタ", makeNode: () => ({ op: "MOVE_CARDS", query: { owner: "opponent", zones: ["field"], types: ["spirit", "ultimate"], sumLimit: { field: "cost", maxExpr: "selfCost()" } }, to: { owner: "card_owner", zone: "trash", reason: "destroy" }, optional: false, text: "破壞對手任意數量合計最多自身Cost的Spirit/Ultimate" }) },
{ cat: "adv", title: "💥 無視 Brave Cost 合計 10 以下破壞", desc: "MOVE_CARDS：ignoreBraveCost + sumLimit 10", kw: "無視brave 合計 cost 10 破壞 ignoreBraveCost cb16 トランザム", makeNode: () => ({ op: "MOVE_CARDS", query: { owner: "opponent", zones: ["field"], types: ["spirit"], ignoreBraveCost: true, sumLimit: { field: "cost", max: 10, ignoreBraveCost: true } }, to: { owner: "card_owner", zone: "trash", reason: "destroy" }, optional: false, text: "無視Brave的Cost，破壞對手任意數量合計最多Cost 10的Spirit" }) },
{ cat: "adv", title: "💎 覆寫標誌顏色與數量（例：變為 5 個藍色標誌）", desc: "ADD_MODIFIER：overrideSymbolColors = 藍5", kw: "標誌 5個 藍色 覆寫 overrideSymbolColors setSymbols cb16 トランザム", makeNode: () => ({ op: "ADD_MODIFIER", scope: "battle", targetQuery: { card: "$self" }, modifier: { overrideSymbolColors: ["藍", "藍", "藍", "藍", "藍"] }, optional: false, text: "這次戰鬥期間，這張Spirit的標誌變為5個藍色標誌" }) },
{ cat: "base", title: "↩️ 對手手元區 1 張返回卡組最下方", desc: "MOVE_CARDS：對手 openhand ➔ deck_bottom", kw: "手元 openhand 回底 卡組最下方 bs69 劍獸", makeNode: () => ({ op: "MOVE_CARDS", query: { owner: "opponent", zones: ["openhand"], count: 1 }, to: { owner: "card_owner", zone: "deck_bottom" }, optional: true, text: "對手手元區 1 張卡牌返回卡組最下方" }) },
{ cat: "adv", title: "🚫 戰鬥期間封鎖對手使用與手元區同 Cost 卡牌", desc: "ADD_MODIFIER (全域)：lockEnemyOpenhandCosts (BS69-X04)", kw: "手元 同cost 封鎖 lockEnemyOpenhandCosts bs69 界放", makeNode: () => ({ op: "ADD_MODIFIER", scope: "battle", modifier: { lockEnemyOpenhandCosts: true }, optional: false, text: "這次戰鬥期間，對手不可使用與對手手元區相同Cost的卡牌" }) },
{ cat: "adv", title: "🚫 戰鬥期間對手不可使用手牌中的卡牌", desc: "ADD_MODIFIER (全域)：noHandUse (BS47-074)", kw: "禁手牌 不可使用手牌 noHandUse 星讀 bs47", makeNode: () => ({ op: "ADD_MODIFIER", scope: "battle", modifier: { noHandUse: true }, optional: false, text: "這次戰鬥期間，對手不可使用手牌中的卡牌" }) },
{ cat: "adv", title: "⚔️ BP 比拼破壞敗者 (BP_COMPARE)", desc: "BP_COMPARE：己方與對手 Spirit BP 比拼並破壞敗者", kw: "bp 比拼 破壞 決鬥 compare", makeNode: () => makeDefaultNode("OP:BP_COMPARE") },
{ cat: "tpl", title: "✨ 魔法〈Main/Flash〉含派生隔離與確認彈窗", desc: "TRIGGERED (MAIN_WINDOW/FLASH_WINDOW) + DERIVED_BARRIER + requireConfirm", kw: "魔法 magic main flash 派生 確認彈窗", makeEffect: () => ({ schema: 28, customEdited: true, kind: "TRIGGERED", events: ["MAIN_WINDOW", "FLASH_WINDOW"], header: "〈Main / Flash〉魔法效果", requireConfirm: true, magicMainAndFlash: true, script: { type: "SEQ", nodes: [{ op: "MOVE_CARDS", query: { owner: "opponent", zones: ["field"], types: ["spirit"], count: 1 }, to: { owner: "card_owner", zone: "trash", reason: "destroy" }, optional: false, text: "破壞對手 1 張 Spirit" }, { type: "DERIVED_BARRIER", text: "這個效果發揮後" }, { op: "MOVE_CARDS", query: { owner: "self", zones: ["deck"], position: "top", count: 1 }, to: { owner: "self", zone: "hand" }, optional: false, text: "抽 1 張牌" }] } }) },
{ cat: "tpl", title: "🖐️ 手元區魔法發動範本（無視禁手牌）", desc: "TRIGGERED (FLASH_WINDOW) + fromOpenhandMagic + requireConfirm", kw: "手元 openhand 魔法 magic 無視禁手牌", makeEffect: () => ({ schema: 28, customEdited: true, kind: "TRIGGERED", events: ["FLASH_WINDOW"], header: "〈Flash〉手元區魔法", fromOpenhandMagic: true, requireConfirm: true, script: { op: "ADD_MODIFIER", scope: "battle", targetQuery: { owner: "self", zones: ["field"], types: ["spirit"], count: 1 }, modifier: { bpDelta: 5000 }, optional: false, text: "這次戰鬥期間，自己 1 張 Spirit BP +5000" } }) },
{ cat: "tpl", title: "💥 爆裂觸發範本（對手使用魔法後＋派生隔離）", desc: "TRIGGERED (ON_BURST) + OPP_MAGIC_USED + DERIVED_BARRIER", kw: "爆裂 burst 魔法後 opp_magic_used 派生 確認", makeEffect: () => ({ schema: 28, customEdited: true, kind: "TRIGGERED", events: ["ON_BURST"], burstCondition: "OPP_MAGIC_USED", header: "【爆裂：對手使用魔法卡後】", requireConfirm: true, script: { type: "SEQ", nodes: [{ op: "MOVE_CARDS", query: { owner: "opponent", zones: ["field"], types: ["spirit"], count: 1 }, to: { owner: "card_owner", zone: "trash", reason: "destroy" }, optional: false, text: "破壞對手 1 張 Spirit" }, { type: "DERIVED_BARRIER", text: "這個效果發揮後" }, { op: "MOVE_CARDS", query: { card: "$self" }, to: { owner: "self", zone: "field", reason: "summon", freePlay: true }, optional: true, text: "這張卡無需支付 Cost 召喚" }] } }) },
{ cat: "tpl", title: "🚫 攔截無效化對手魔法 (BEFORE_MAGIC_RESOLVE)", desc: "INTERRUPT (BEFORE_MAGIC_RESOLVE) + cancelMagic", kw: "攔截 無效 魔法 cancelMagic interrupt 反制", makeEffect: () => ({ schema: 28, customEdited: true, kind: "INTERRUPT", event: "BEFORE_MAGIC_RESOLVE", header: "『對手魔法解決前攔截』", modifier: { cancelMagic: true }, text: "無效化對手的魔法卡效果" }) }
];
window.openActionCommandPalette = function (efIdxOrCustom = null) {
const isCustom = efIdxOrCustom && typeof efIdxOrCustom === "object" && typeof efIdxOrCustom.onPick === "function";
if (!isCustom && !curCardNumber) return showNotice("請先從左側選擇一張卡牌。");
paletteTargetCtx = efIdxOrCustom;
const modal = document.getElementById("bsee-action-palette");
const badge = document.getElementById("bsee-palette-target-badge");
const inp = document.getElementById("bsee-palette-search");
if (badge) {
badge.textContent = isCustom
? (efIdxOrCustom.label || "將插入至指定插槽")
: (efIdxOrCustom == null ? "將插入為新效果條目" : `將追加至效果 #${efIdxOrCustom + 1}`);
}
if (inp) inp.value = "";
if (modal) modal.classList.remove("hidden");
renderActionCommandPalette();
if (inp) setTimeout(() => inp.focus(), 30);
};
window.closeActionCommandPalette = function () {
document.getElementById("bsee-action-palette")?.classList.add("hidden");
paletteTargetCtx = null;
};
window.renderActionCommandPalette = function () {
const host = document.getElementById("bsee-palette-list");
if (!host) return;
const q = (document.getElementById("bsee-palette-search")?.value || "").trim().toLowerCase();
const matched = ACTION_PALETTE_ITEMS.filter(it => !q || `${it.title} ${it.desc} ${it.kw}`.toLowerCase().includes(q));
if (!matched.length) {
host.innerHTML = '<div style="text-align:center;color:#9ca3af;padding:30px">找不到符合關鍵字的動作，請嘗試「抽」「炸」「界放」「魂Core」「不可防禦」「卡名」。</div>';
return;
}
const groups = [["base", "📦 常用動作"], ["adv", "✨ 進階機制與持續效果"], ["ctrl", "🔀 流程控制結構"], ["tpl", "🧱 BS 常用整條積木範本"]];
const frag = document.createDocumentFragment();
groups.forEach(([gk, gl]) => {
const items = matched.filter(x => x.cat === gk);
if (!items.length) return;
frag.appendChild(el("div", { style: { fontSize: "11px", fontWeight: "900", color: "#fde68a", marginTop: "4px" }, text: gl }));
const grid = el("div", { className: "bsee-palette-grid" });
items.forEach(it => {
const cls = gk === "adv" ? " cat-adv" : gk === "ctrl" ? " cat-ctrl" : gk === "tpl" ? " cat-tpl" : "";
grid.appendChild(el("button", {
type: "button",
className: "bsee-palette-item" + cls,
onclick: () => applyPaletteItem(it)
}, [
el("div", { style: { fontSize: "12px", fontWeight: "900", color: "#f5efe6" }, text: it.title }),
el("div", { style: { fontSize: "10.5px", color: "#a89f91" }, text: it.desc })
]));
});
frag.appendChild(grid);
});
host.replaceChildren(frag);
};
function applyPaletteItem(item) {
const targetIdx = paletteTargetCtx;
closeActionCommandPalette();
if (targetIdx && typeof targetIdx === "object" && typeof targetIdx.onPick === "function") {
const picked = item.makeNode ? item.makeNode() : (item.makeEffect ? (item.makeEffect().script || makeDefaultNode("OP:MODIFY_COUNTER")) : makeDefaultNode("OP:MODIFY_COUNTER"));
targetIdx.onPick(picked);
return;
}
if (item.makeEffect) {
draftEffects.push(item.makeEffect());
pinnedFlowIdx = draftEffects.length - 1;
} else if (targetIdx != null && draftEffects[targetIdx] && draftEffects[targetIdx].kind !== "CONTINUOUS" && draftEffects[targetIdx].kind !== "ADVENT_RULE" && draftEffects[targetIdx].kind !== "MIRAGE_RULE") {
const ef = draftEffects[targetIdx];
const newNode = item.makeNode();
const curScr = ef.script;
let nextScr;
if (!curScr) nextScr = newNode;
else if (curScr.type === "SEQ") nextScr = { ...curScr, nodes: [...(curScr.nodes || []), newNode] };
else nextScr = { type: "SEQ", nodes: [curScr, newNode], text: curScr.text || "" };
draftEffects[targetIdx] = { ...ef, schema: 27, customEdited: true, script: nextScr };
pinnedFlowIdx = targetIdx;
} else {
draftEffects.push({
schema: 27, customEdited: true, kind: "TRIGGERED",
events: ["AFTER_SUMMON"], header: "Lv1『這張Spirit召喚時』", minLv: 1,
script: item.makeNode()
});
pinnedFlowIdx = draftEffects.length - 1;
}
jsonDraftText = "";
renderEffectEditorContent(false);
}
window.openCopyEffectModal = function () {
if (!curCardNumber) return showNotice("請先從左側選擇要編輯的目標卡牌。");
copyModalSelectedNum = "";
const modal = document.getElementById("bsee-copy-effect-modal");
const inp = document.getElementById("bsee-copy-search");
if (inp) inp.value = "";
if (modal) modal.classList.remove("hidden");
renderCopyEffectCardList();
if (inp) setTimeout(() => inp.focus(), 30);
};
window.closeCopyEffectModal = function () {
document.getElementById("bsee-copy-effect-modal")?.classList.add("hidden");
};
window.renderCopyEffectCardList = function () {
const listEl = document.getElementById("bsee-copy-card-list");
if (!listEl) return;
ensureCardSearchIndex();
const q = (document.getElementById("bsee-copy-search")?.value || "").trim().toLowerCase();
const all = Array.isArray(catalogEntries) ? catalogEntries : [];
const matched = all.filter(c => {
const hasEff = Array.isArray(c.structuredEffects) && c.structuredEffects.length > 0;
if (!hasEff) return false;
if (!q) return true;
return (cardSearchIndexMap.get(c.number) || "").includes(q);
}).slice(0, 80);
if (!matched.length) {
listEl.innerHTML = '<div style="text-align:center;color:#9ca3af;font-size:11px;padding:16px">找不到有效果的卡牌</div>';
return;
}
const frag = document.createDocumentFragment();
matched.forEach(c => {
const btn = el("button", {
type: "button",
className: "bsee-card-pick-row" + (c.number === copyModalSelectedNum ? " active" : ""),
onclick: () => { copyModalSelectedNum = c.number; renderCopyEffectCardList(); renderCopyEffectDetail(c); }
});
btn.innerHTML = `<span style="font-weight:900;color:#fde68a;flex-shrink:0">${escapeHtmlSimple(c.number)}</span>`
+ `<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#e7dfd3">${escapeHtmlSimple(c.name || "")}</span>`
+ `<span style="font-size:9.5px;padding:1px 5px;border-radius:2px;background:rgba(6,78,59,0.75);color:#a7f3d0">${c.structuredEffects.length}條</span>`;
frag.appendChild(btn);
});
listEl.replaceChildren(frag);
};
function renderCopyEffectDetail(cat) {
const detail = document.getElementById("bsee-copy-detail");
if (!detail || !cat) return;
const effs = Array.isArray(cat.structuredEffects) ? cat.structuredEffects : [];
const frag = document.createDocumentFragment();
frag.appendChild(el("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap", paddingBottom: "8px", borderBottom: "1px solid rgba(186,158,108,0.3)" } }, [
el("div", {}, [
el("div", { style: { fontSize: "13px", fontWeight: "900", color: "#fde68a" }, text: `${cat.number} ${cat.name || ""}` }),
el("div", { style: { fontSize: "11px", color: "#b8ad99" }, text: `共 ${effs.length} 條效果｜點擊下方「複製此條」即可直接套入目前編輯中的 ${curCardNumber}` })
]),
el("button", {
type: "button", className: "bsee-btn primary", text: `📋 複製全部 (${effs.length} 條)`,
onclick: () => {
effs.forEach(ef => draftEffects.push({ ...deepClone(stripInternalKeys(ef)), schema: 27, customEdited: true }));
pinnedFlowIdx = Math.max(0, draftEffects.length - 1);
closeCopyEffectModal();
renderEffectEditorContent(false);
}
})
]));
if (cat.effect) {
frag.appendChild(el("div", { style: { whiteSpace: "pre-wrap", fontSize: "11px", color: "#cbbba0", background: "rgba(0,0,0,0.45)", padding: "6px 8px", border: "1px solid rgba(186,158,108,0.2)", borderRadius: "2px", maxHeight: "95px", overflowY: "auto" }, text: cat.effect }));
}
effs.forEach((ef, i) => {
const box = el("div", { className: "bsee-card-item", style: { borderLeft: "3px solid #a855f7" } });
box.appendChild(el("div", { className: "bsee-card-item-head" }, [
el("span", { style: { fontSize: "11.5px", fontWeight: "900", color: "#f5efe6" }, text: `#${i + 1} [${(ef.kind === "ADVENT_RULE" && ef.adventType === "manifest") ? "顯現規則" : ({ TRIGGERED: "觸發", CONTINUOUS: "常時", REPLACEMENT: "替換", INTERRUPT: "攔截", ADVENT_RULE: "煌臨規則", MIRAGE_RULE: "幻境規則" }[ef.kind] || "觸發")}] ${ef.header || "（未命名）"}` }),
el("button", {
type: "button", className: "bsee-btn emerald", text: "📋 複製此條效果",
onclick: () => {
draftEffects.push({ ...deepClone(stripInternalKeys(ef)), schema: 27, customEdited: true });
pinnedFlowIdx = draftEffects.length - 1;
closeCopyEffectModal();
renderEffectEditorContent(false);
}
})
]));
const previewFlow = renderEffectMiniFlowchart(ef, i);
previewFlow.querySelectorAll("button").forEach(b => { b.disabled = true; b.style.cursor = "default"; });
box.appendChild(previewFlow);
frag.appendChild(box);
});
detail.replaceChildren(frag);
}
function renderVisualTab(container) {
if (!curCardNumber) {
container.innerHTML = '<div style="text-align:center;color:#9ca3af;padding:50px 20px;font-size:13px">請從左側卡池清單選擇一張卡牌開始編輯效果，或在戰場點擊任一張卡的「翻譯 ➔ 🛠️ 編輯效果」。</div>';
return;
}
if (!draftEffects.length) {
container.innerHTML = '<div style="text-align:center;color:#c8bea8;padding:42px 20px;border:1px dashed rgba(186,158,108,0.35);border-radius:4px">此卡目前尚未建立結構化效果條目。<br><span style="font-size:11.5px;color:#9ca3af">請點擊上方「＋ 觸發效果／＋ 常時效果」或「📦 插入常用效果模板」開始自定義！</span></div>';
return;
}
const kindColors = { TRIGGERED: "#38bdf8", CONTINUOUS: "#34d399", REPLACEMENT: "#c084fc", INTERRUPT: "#fb7185", ADVENT_RULE: "#f59e0b", MIRAGE_RULE: "#60a5fa" };
const kindZhNames = { TRIGGERED: "觸發", CONTINUOUS: "常時", REPLACEMENT: "替換", INTERRUPT: "攔截", ADVENT_RULE: "煌臨規則", MIRAGE_RULE: "幻境規則" };
if (pinnedFlowIdx >= draftEffects.length) pinnedFlowIdx = Math.max(0, draftEffects.length - 1);
renderStickyFlowDock();
const curCatInfo = window.catalogByNumber?.get(curCardNumber);
const isTenseiBFace = Boolean(/(?:\(B\)|_B)$/i.test(curCardNumber || "") && /翻(?:轉為|到)此面|翻到這一面/.test(curCatInfo?.effect || ""));
if (isTenseiBFace) {
container.appendChild(el("div", {
"data-bspb-tensei-b-banner": "1",
style: {
display: "flex", alignItems: "center", gap: "8px", padding: "8px 12px", marginBottom: "10px",
border: "1px solid rgba(251,191,36,0.45)", borderLeft: "3px solid #f59e0b", borderRadius: "4px",
background: "linear-gradient(90deg, rgba(120,53,15,0.28), rgba(20,18,16,0.75))", color: "#fde68a", fontSize: "12px", fontWeight: "700"
}
}, [
el("span", { text: "🔄 轉醒 B 面內建規則：" }),
el("span", { style: { color: "#e7dcc7", fontWeight: "600" }, text: "由 A 面翻轉至此面時，引擎會自動「留在場上」並「自己計數值 +1」（無須再手動砌積木）。" })
]));
}
draftEffects.forEach((ef, idx) => {
const isCol = collapsedEffects.has(idx);
const card = el("div", {
className: "bsee-card-item",
"data-bsee-ef-card": String(idx),
"data-bsee-path": `ef-${idx}-card`,
style: { borderLeft: `3px solid ${kindColors[ef.kind] || "#c8aa76"}` },
onpointerdown: () => {
if (pinnedFlowIdx !== idx) {
pinnedFlowIdx = idx;
scheduleFlowAndValidateRefresh(idx);
}
}
});
const updEf = (patch, opts = {}) => {
const nextEf = { ...draftEffects[idx], ...patch, schema: Math.max(28, Number(draftEffects[idx]?.schema || 28)), customEdited: true };
for (const [k, v] of Object.entries(patch || {})) {
if (v === undefined) delete nextEf[k];
}
draftEffects[idx] = nextEf;
pinnedFlowIdx = idx;
if (opts.structural === false) {
const tEl = document.querySelector(`[data-bsee-ef-title="${idx}"]`);
if (tEl && patch.header !== undefined) tEl.textContent = patch.header || "（未命名效果標題）";
scheduleFlowAndValidateRefresh(idx);
} else {
renderEffectEditorContent();
}
};
const head = el("div", { className: "bsee-card-item-head" }, [
el("div", { style: { display: "flex", alignItems: "center", gap: "8px", minWidth: "0", flex: "1" } }, [
el("span", { style: { fontSize: "10.5px", fontWeight: "900", padding: "2px 6px", borderRadius: "2px", background: kindColors[ef.kind] || "#c8aa76", color: "#000" }, text: `#${idx + 1} ${(ef.kind === "ADVENT_RULE" && ef.adventType === "manifest") ? "顯現規則" : (kindZhNames[ef.kind] || "觸發")}` }),
el("span", { "data-bsee-ef-title": String(idx), style: { fontSize: "12px", fontWeight: "900", color: "#f5efe6", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, text: ef.header || "（未命名效果標題）" })
]),
el("div", { style: { display: "flex", alignItems: "center", gap: "4px" } }, [
el("button", { type: "button", className: "bsee-btn", text: isCol ? "▼ 展開" : "▲ 收合", onclick: () => { if (isCol) collapsedEffects.delete(idx); else collapsedEffects.add(idx); renderEffectEditorContent(); } }),
idx > 0 && el("button", { type: "button", className: "bsee-btn", text: "↑", onclick: () => { [draftEffects[idx - 1], draftEffects[idx]] = [draftEffects[idx], draftEffects[idx - 1]]; pinnedFlowIdx = idx - 1; renderEffectEditorContent(); } }),
idx < draftEffects.length - 1 && el("button", { type: "button", className: "bsee-btn", text: "↓", onclick: () => { [draftEffects[idx + 1], draftEffects[idx]] = [draftEffects[idx], draftEffects[idx + 1]]; pinnedFlowIdx = idx + 1; renderEffectEditorContent(); } }),
el("button", { type: "button", className: "bsee-btn", text: "📋 複製", onclick: () => { draftEffects.splice(idx + 1, 0, deepClone(ef)); pinnedFlowIdx = idx + 1; renderEffectEditorContent(); } }),
el("button", { type: "button", className: "bsee-btn danger", text: "🗑️ 刪除", onclick: () => { draftEffects.splice(idx, 1); pinnedFlowIdx = Math.max(0, idx - 1); renderEffectEditorContent(); } })
])
]);
card.appendChild(head);
const flowHost = el("div", { "data-bsee-ef-flow": String(idx) });
if (editorViewMode === "expert" || isCol) {
flowHost.appendChild(renderEffectMiniFlowchart(ef, idx));
}
card.appendChild(flowHost);
if (isCol) { container.appendChild(card); return; }
try {
card.appendChild(renderPhraseEffectBody(ef, idx, updEf));
} catch (renderErr) {
console.error("[BSEE phrase render error]", curCardNumber, idx, renderErr);
card.appendChild(el("div", { className: "bsee-render-err" }, [
el("div", { style: { fontWeight: "900", marginBottom: "4px" }, text: `⚠️ 效果 #${idx + 1} 直覺砌句渲染異常：${renderErr?.message || String(renderErr)}` }),
el("button", { type: "button", className: "bsee-btn sky", text: "切換至「{} JSON」檢視此卡", onclick: () => setEffectEditorTab("json") })
]));
}
container.appendChild(card);
});
}
function renderStickyFlowDock() {
const dock = document.getElementById("bsee-sticky-dock");
if (!dock) return;
if (activeTab !== "visual" || !curCardNumber || !draftEffects.length) {
dock.classList.add("hidden");
dock.innerHTML = "";
return;
}
dock.classList.remove("hidden");
const kindColors = { TRIGGERED: "#38bdf8", CONTINUOUS: "#34d399", REPLACEMENT: "#c084fc", INTERRUPT: "#fb7185", ADVENT_RULE: "#f59e0b", MIRAGE_RULE: "#60a5fa" };
if (pinnedFlowIdx >= draftEffects.length) pinnedFlowIdx = Math.max(0, draftEffects.length - 1);
const navPills = el("div", { className: "bsee-quicknav-pills" });
draftEffects.forEach((ef, idx) => {
const BURST_SHORT = { LIFE_REDUCED: "生命減少", OPP_SUMMON_OR_DEPLOY_EFFECT: "召喚/配置", OPP_SUMMON_OR_ADVENT_EFFECT: "召喚/煌臨", OPP_SUMMON_EFFECT: "召喚時", OPP_ADVENT_EFFECT: "煌臨時", OPP_ATTACK: "攻擊後", OWN_SPIRIT_DESTROYED: "破壞後", OWN_SPIRIT_LEFT_FIELD: "離場後", OPP_HAND_INCREASED: "手牌增加", OWN_SPIRIT_BLOCKED: "被阻擋", ANY: "任意" };
const shortKind = ef.kind === "TRIGGERED" && ef.events?.length
? (ef.events[0] === "ON_BURST" && ef.burstCondition ? `爆裂(${BURST_SHORT[ef.burstCondition] || ef.burstCondition})` : (EVENT_SHORT_MAP[ef.events[0]] || ef.events[0]))
: ((ef.kind === "ADVENT_RULE" && ef.adventType === "manifest") ? "顯現規則" : ({ CONTINUOUS: "常時效果", REPLACEMENT: "替換", INTERRUPT: "攔截", ADVENT_RULE: "煌臨規則", MIRAGE_RULE: "幻境規則" }[ef.kind] || ef.kind));
const pill = el("button", {
type: "button",
className: "bsee-qnav-pill" + (idx === pinnedFlowIdx ? " is-pinned-focus" : ""),
style: { borderLeftColor: kindColors[ef.kind] || "#c8aa76" },
title: `#${idx + 1} ${ef.header || shortKind}`,
text: `#${idx + 1} ${shortKind}`,
onclick: () => {
pinnedFlowIdx = idx;
renderStickyFlowDock();
jumpToEffectEditorPath(idx, `ef-${idx}-card`);
}
});
navPills.appendChild(pill);
});
const navActions = el("div", { className: "bsee-quicknav-actions" }, [
el("button", {
type: "button",
id: "bsee-btn-toggle-overview-flow",
className: "bsee-btn" + (pinnedFlowEnabled ? " is-active" : ""),
text: pinnedFlowEnabled ? "🗺️ 總覽流程圖 ▾" : "🗺️ 總覽流程圖 ▸",
title: "展開或收合目前聚焦效果的置頂總覽流程圖",
onclick: () => { pinnedFlowEnabled = !pinnedFlowEnabled; renderStickyFlowDock(); }
}),
el("button", {
type: "button", className: "bsee-btn", text: "▼ 展開",
title: "展開全部效果卡",
onclick: () => { collapsedEffects.clear(); renderEffectEditorContent(false); }
}),
el("button", {
type: "button", className: "bsee-btn", text: "▲ 收合",
title: "收合全部效果卡",
onclick: () => { draftEffects.forEach((_, i) => collapsedEffects.add(i)); renderEffectEditorContent(false); }
})
]);
dock.setAttribute("data-bsee-dock-overview", pinnedFlowEnabled ? "open" : "closed");
const frag = document.createDocumentFragment();
frag.appendChild(el("div", { className: "bsee-quicknav" }, [navPills, navActions]));
if (pinnedFlowEnabled && draftEffects[pinnedFlowIdx]) {
const ef = draftEffects[pinnedFlowIdx];
const flowEl = renderEffectMiniFlowchart(ef, pinnedFlowIdx);
const lbl = flowEl.querySelector(".bsee-flow-label span:first-child");
if (lbl) lbl.textContent = `🗺️ 總覽流程圖（效果 #${pinnedFlowIdx + 1}：${ef.header || ef.kind || "效果"}）`;
frag.appendChild(flowEl);
}
dock.replaceChildren(frag);
}
function scheduleFlowAndValidateRefresh(efIdx) {
if (flowRefreshTimer) clearTimeout(flowRefreshTimer);
flowRefreshTimer = setTimeout(() => {
flowRefreshTimer = null;
if (activeTab === "visual") {
const host = document.querySelector(`[data-bsee-ef-flow="${efIdx}"]`);
if (host && draftEffects[efIdx]) {
if (editorViewMode === "expert" || collapsedEffects.has(efIdx)) host.replaceChildren(renderEffectMiniFlowchart(draftEffects[efIdx], efIdx));
else host.replaceChildren();
}
renderStickyFlowDock();
}
}, 65);
if (validateDebounceTimer) clearTimeout(validateDebounceTimer);
validateDebounceTimer = setTimeout(() => {
validateDebounceTimer = null;
updateValidationStatus();
}, 150);
}
function renderJsonTab(container) {
if (!curCardNumber) {
container.innerHTML = '<div style="text-align:center;color:#9ca3af;padding:40px">請先從左側選擇一張卡牌。</div>';
return;
}
if (!jsonDraftText) jsonDraftText = JSON.stringify(draftEffects, null, 2);
const ta = el("textarea", { className: "bsee-textarea", style: { flex: "1", minHeight: "460px", fontFamily: "ui-monospace,SFMono-Regular,Menlo,monospace", fontSize: "12px", lineHeight: "1.5" } });
ta.value = jsonDraftText;
const errDiv = el("div", { style: { fontSize: "11.5px", color: "#f87171", minHeight: "18px" }, text: jsonParseErr });
let jsonTimer = null;
ta.oninput = () => {
jsonDraftText = ta.value;
if (jsonTimer) clearTimeout(jsonTimer);
jsonTimer = setTimeout(() => {
jsonTimer = null;
try {
const parsed = JSON.parse(ta.value);
if (!Array.isArray(parsed)) throw new Error("根節點必須是 JSON 陣列 [...]");
draftEffects = parsed;
jsonParseErr = "";
errDiv.textContent = "";
} catch (e) {
jsonParseErr = "JSON 語法錯誤：" + e.message;
errDiv.textContent = jsonParseErr;
}
updateValidationStatus();
}, 180);
};
const fmtBtn = el("button", { type: "button", className: "bsee-btn", text: "✨ 格式化 JSON", onclick: () => { if (!jsonParseErr) { jsonDraftText = JSON.stringify(draftEffects, null, 2); renderEffectEditorContent(); } } });
container.append(el("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center" } }, [el("span", { style: { fontSize: "11.5px", color: "#c8bea8" }, text: "可直接編寫完整 AST JSON（與可視化模式即時雙向同步）：" }), fmtBtn]), errDiv, ta);
}
function renderDiffTab(container) {
if (!curCardNumber) {
container.innerHTML = '<div style="text-align:center;color:#9ca3af;padding:40px">請先從左側選擇一張卡牌。</div>';
return;
}
const diffs = computeEffectAstDiff(beforeSnapshot, draftEffects);
const head = el("div", { style: { fontSize: "12px", fontWeight: "900", color: "#fde68a" }, text: `📊 「${curCardNumber}」修改前後差異（共 ${diffs.length} 處變更）` });
container.appendChild(head);
if (!diffs.length) {
container.appendChild(el("div", { style: { fontSize: "12px", color: "#9ca3af", padding: "16px", border: "1px dashed rgba(255,255,255,0.15)", borderRadius: "4px" }, text: "目前尚未與原始 AST 產生任何差異。" }));
} else {
diffs.forEach(d => {
const cls = d.type === "ADDED" ? "bsee-diff-add" : (d.type === "REMOVED" ? "bsee-diff-rem" : "bsee-diff-chg");
const icon = d.type === "ADDED" ? "＋ 新增" : (d.type === "REMOVED" ? "－ 移除" : "✎ 修改");
const txt = d.type === "ADDED"
? `${icon} ${d.path} = ${JSON.stringify(d.after)}`
: d.type === "REMOVED"
? `${icon} ${d.path} (原: ${JSON.stringify(d.before)})`
: `${icon} ${d.path}\n  前: ${JSON.stringify(d.before)}\n  後: ${JSON.stringify(d.after)}`;
container.appendChild(el("div", { className: `bsee-diff-row ${cls}`, style: { whiteSpace: "pre-wrap" }, text: txt }));
});
}
}
function renderStagingTab(container) {
const hist = loadHistory();
const banner = el("div", { style: { border: "1px solid rgba(56,189,248,0.45)", borderRadius: "4px", padding: "10px 12px", background: "rgba(12,42,68,0.38)", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" } }, [
el("div", { style: { display: "flex", flexDirection: "column", gap: "2px" } }, [
el("div", { style: { fontSize: "13px", fontWeight: "900", color: "#bae6fd" }, text: `☁️ 多人共用雲端暫存區（共 ${hist.length} 張待回報卡牌）` }),
el("div", { style: { fontSize: "11px", color: "#cbd5e1" }, text: "儲存位置：Firestore / effectDiffReports（獨立於卡池與對局房間；多位玩家同時修改會自動集中彙整，可隨時一次過下載或清除，清除絕不影響卡池已套用效果）" })
]),
el("div", { style: { display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" } }, [
el("button", { type: "button", className: "bsee-btn", text: "🔄 重新整理", onclick: () => window.refreshCloudEffectDiffStaging(true) }),
el("button", { type: "button", className: "bsee-btn sky", text: `📥 一次過下載全部 (${hist.length})`, onclick: () => window.exportAllEffectDiffReports(false) }),
el("button", { type: "button", className: "bsee-btn emerald", text: "📥 下載並清空暫存", onclick: () => window.exportAllEffectDiffReports(true) }),
el("button", { type: "button", className: "bsee-btn danger", text: "🗑️ 清除全部暫存", onclick: () => window.clearEffectDiffHistory() })
])
]);
container.appendChild(banner);
if (!hist.length) {
container.appendChild(el("div", { style: { textAlign: "center", color: "#9ca3af", padding: "36px 20px", border: "1px dashed rgba(255,255,255,0.18)", borderRadius: "4px", fontSize: "12.5px" }, text: "目前雲端暫存區是空的。任何玩家使用效果編輯器儲存修改後，就會自動出現在這裡等候一次過下載。" }));
return;
}
hist.forEach(h => {
const editorsStr = (Array.isArray(h.editors) && h.editors.length ? h.editors : ["玩家"]).join("、");
const timeStr = h.editedAt ? new Date(h.editedAt).toLocaleString("zh-HK", { hour12: false }) : "";
const row = el("div", { className: "bsee-card-item", style: { padding: "9px 11px", display: "flex", flexDirection: "column", gap: "6px" } });
const top = el("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" } }, [
el("div", { style: { display: "flex", alignItems: "center", gap: "7px", flexWrap: "wrap" } }, [
el("span", { style: { fontWeight: "900", color: "#fde68a", fontSize: "12.5px" }, text: `${h.card?.number || ""} ${h.card?.name || ""}` }),
el("span", { style: { fontSize: "10.5px", padding: "1px 6px", borderRadius: "2px", background: "rgba(56,189,248,0.22)", border: "1px solid rgba(56,189,248,0.5)", color: "#bae6fd", fontWeight: "700" }, text: `👤 ${editorsStr}${h.editCount > 1 ? ` (${h.editCount}次)` : ""}` }),
el("span", { style: { fontSize: "10.5px", padding: "1px 6px", borderRadius: "2px", background: "rgba(245,158,11,0.2)", border: "1px solid rgba(251,191,36,0.5)", color: "#fde68a", fontWeight: "700" }, text: `${(h.diffSummary || []).length} 處變更` }),
timeStr && el("span", { style: { fontSize: "10.5px", color: "#9ca3af" }, text: timeStr })
]),
el("div", { style: { display: "flex", alignItems: "center", gap: "5px" } }, [
el("button", { type: "button", className: "bsee-btn", text: "✏️ 載入編輯", onclick: () => { activeTab = "visual"; selectCardInEffectEditor(h.card?.number); } }),
el("button", { type: "button", className: "bsee-btn danger", text: "🗑️ 刪除此筆", onclick: () => window.removeSingleCloudEffectDiff(h.docId || h.card?.number) })
])
]);
row.appendChild(top);
if ((h.tags && h.tags.length) || h.userNote) {
row.appendChild(el("div", { style: { fontSize: "11px", color: "#ddd6fe" }, text: `${h.tags?.length ? `🏷️ ${h.tags.join(" / ")}` : ""}${h.userNote ? (h.tags?.length ? " ｜ " : "") + `💬 ${h.userNote}` : ""}` }));
}
const previewDiffs = (h.diffSummary || []).slice(0, 4);
if (previewDiffs.length) {
const diffLines = previewDiffs.map(d => `${d.type} ${d.path}: ${d.before !== undefined ? JSON.stringify(d.before) + " ➔ " : ""}${d.after !== undefined ? JSON.stringify(d.after) : "(移除)"}`).join("\n");
row.appendChild(el("div", { className: "bsee-diff-row bsee-diff-chg", style: { whiteSpace: "pre-wrap", fontSize: "10.5px" }, text: diffLines + ((h.diffSummary || []).length > 4 ? `\n… 還有 ${h.diffSummary.length - 4} 處變更` : "") }));
}
container.appendChild(row);
});
}
function renderEffectEditorContent(resetScroll = false) {
const container = document.getElementById("bsee-content");
if (!container) return;
const prevScroll = resetScroll ? 0 : container.scrollTop;
container.innerHTML = "";
["visual", "json", "diff", "staging"].forEach(t => {
document.getElementById(`bsee-tab-${t}`)?.classList.toggle("is-active", activeTab === t);
});
document.getElementById("bsee-mode-phrase")?.classList.toggle("is-active", editorViewMode === "phrase");
document.getElementById("bsee-mode-quick")?.classList.toggle("is-active", editorViewMode === "quick");
document.getElementById("bsee-mode-expert")?.classList.toggle("is-active", editorViewMode === "expert");
if (activeTab === "visual") renderVisualTab(container);
else {
renderStickyFlowDock();
if (activeTab === "json") renderJsonTab(container);
else if (activeTab === "staging") renderStagingTab(container);
else renderDiffTab(container);
}
container.scrollTop = prevScroll;
updateValidationStatus();
}
window.setEffectEditorTab = async function (tab) {
if (activeTab === "json" && jsonParseErr && tab !== "json") {
return showNotice("JSON 語法仍有錯誤，請先修正後再切換回可視化模式。");
}
if (tab === "json") jsonDraftText = JSON.stringify(draftEffects, null, 2);
activeTab = tab;
if (tab === "staging") await window.refreshCloudEffectDiffStaging(false);
renderEffectEditorContent(true);
};
window.addEffectToEditor = function (kind, eventCode = "AFTER_SUMMON", eventLabel = "召喚時") {
if (!curCardNumber) return showNotice("請先從左側選擇一張卡牌。");
if (kind === "CONTINUOUS") {
draftEffects.push({ schema: 28, customEdited: true, kind: "CONTINUOUS", header: "【常時】", modifier: {}, text: "" });
} else if (kind === "REPLACEMENT") {
draftEffects.push({ schema: 28, customEdited: true, kind: "REPLACEMENT", event: "BEFORE_CARD_LEAVE_FIELD", header: "【離場替換】", script: null });
} else if (kind === "ADVENT_RULE") {
draftEffects.push(makePresetEffect("advent_rule_preset"));
} else if (kind === "MIRAGE_RULE") {
draftEffects.push(makePresetEffect("mirage_rule_preset"));
} else if (kind === "INTERRUPT") {
draftEffects.push({ schema: 28, customEdited: true, kind: "INTERRUPT", event: "BEFORE_MAGIC_RESOLVE", header: "【攔截無效】", script: null });
} else {
const ev = eventCode || "AFTER_SUMMON";
const lbl = eventLabel || "召喚時";
draftEffects.push({ schema: 28, customEdited: true, kind: "TRIGGERED", events: [ev], header: `『${lbl}』`, script: null });
}
pinnedFlowIdx = draftEffects.length - 1;
collapsedEffects.delete(pinnedFlowIdx);
jsonDraftText = JSON.stringify(draftEffects, null, 2);
renderEffectEditorContent();
};
window.recompileCurrentEditorCard = function () {
if (!curCardNumber) return;
const cat = window.catalogByNumber?.get(curCardNumber);
if (!cat || !window.BSRuleCompiler?.compileCard) return;
draftEffects = deepClone(window.BSRuleCompiler.compileCard(cat));
jsonDraftText = JSON.stringify(draftEffects, null, 2);
jsonParseErr = "";
renderEffectEditorContent();
};
window.revertCurrentEditorCard = function () {
if (!curCardNumber) return;
draftEffects = deepClone(beforeSnapshot);
jsonDraftText = JSON.stringify(draftEffects, null, 2);
jsonParseErr = "";
renderEffectEditorContent();
};
function buildSingleCardDiffRecord() {
const cat = window.catalogByNumber?.get(curCardNumber) || (catalogEntries || []).find(c => c.number === curCardNumber) || {};
const afterClean = stripInternalKeys(draftEffects).map(e => ({ ...e, schema: Math.max(28, Number(e?.schema || 28)), customEdited: true }));
const beforeClean = stripInternalKeys(beforeSnapshot);
return {
card: {
number: cat.number || curCardNumber,
name: cat.name || "",
type: cat.type || "",
cost: cat.cost ?? null,
attribute: cat.attribute || "",
family: cat.family || "",
effect: cat.effect || ""
},
tags: [...selectedTags],
userNote: (document.getElementById("bsee-user-note")?.value || "").trim(),
editedAt: new Date().toISOString(),
diffSummary: computeEffectAstDiff(beforeClean, afterClean),
before: beforeClean,
after: afterClean
};
}
function triggerJsonDownload(payloadObj, filename) {
const blob = new Blob([JSON.stringify(payloadObj, null, 2)], { type: "application/json;charset=utf-8" });
const url = URL.createObjectURL(blob);
const a = document.createElement("a");
a.href = url;
a.download = filename;
document.body.appendChild(a);
a.click();
document.body.removeChild(a);
setTimeout(() => URL.revokeObjectURL(url), 4000);
}
function makeTimeStampTag() {
const d = new Date();
const p = n => String(n).padStart(2, "0");
return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
}
window.exportSingleCurrentDiffReport = function () {
if (!curCardNumber) return showNotice("尚未選擇卡牌。");
const rec = buildSingleCardDiffRecord();
rec.editorName = typeof getLocalPlayerName === "function" ? getLocalPlayerName() : "玩家";
rec.editors = [rec.editorName];
const payload = {
app: "BS_EFFECT_DIFF_REPORT",
engineVersion: window.BS_APP_VERSION || "7.4.3.5",
schemaVersion: 25,
exportedAt: new Date().toISOString(),
mode: "single_card",
totalCards: 1,
modifications: [rec]
};
const safeNum = rec.card.number.replace(/[^A-Z0-9_-]/gi, "_");
triggerJsonDownload(payload, `BS_效果比較回報_${safeNum}_${makeTimeStampTag()}.json`);
};
window.exportAllEffectDiffReports = async function (clearAfterDownload = false) {
const hist = await window.refreshCloudEffectDiffStaging(false);
if (!hist.length) return showNotice("雲端暫存區目前是空的，尚無待下載的效果修改比較檔！");
const allEditors = [...new Set(hist.flatMap(h => Array.isArray(h.editors) ? h.editors : ["玩家"]))];
const payload = {
app: "BS_EFFECT_DIFF_REPORT",
engineVersion: window.BS_APP_VERSION || "7.4.3.5",
schemaVersion: 25,
exportedAt: new Date().toISOString(),
mode: "cloud_shared_staging_batch",
stagingCollection: "effectDiffReports",
totalCards: hist.length,
editors: allEditors,
tagStats: hist.reduce((acc, h) => { (h.tags || []).forEach(t => { acc[t] = (acc[t] || 0) + 1; }); return acc; }, {}),
modifications: hist
};
triggerJsonDownload(payload, `BS_多人雲端效果比較回報_${hist.length}張_${makeTimeStampTag()}.json`);
if (clearAfterDownload) {
if (confirm(`已完成下載 ${hist.length} 張卡牌的比較回報檔！是否立即清除雲端暫存區這 ${hist.length} 筆紀錄？（不影響卡池已套用的效果）`)) {
await window.clearEffectDiffHistory(true);
return;
}
}
showNotice(`📥 已一次過下載雲端暫存區共 ${hist.length} 張卡牌的比較回報檔（參與玩家：${allEditors.join("、")}）！傳給 AI 後可隨時按「🗑️ 清除雲端暫存」清空暫存區。`);
};
window.copyCurrentEffectDiffSummary = async function () {
const hist = await window.refreshCloudEffectDiffStaging(false);
const list = hist.length ? hist : (curCardNumber ? [buildSingleCardDiffRecord()] : []);
if (!list.length) return showNotice("雲端暫存區目前沒有可複製的修改紀錄。");
const lines = [`=== BS v${window.BS_APP_VERSION || "7.4.3.5"} 多人雲端效果修改比較摘要（共 ${list.length} 張）===`];
list.forEach(r => {
const edStr = Array.isArray(r.editors) && r.editors.length ? `［編輯者：${r.editors.join("、")}］` : "";
lines.push(`\n[${r.card.number}] ${r.card.name} ${edStr} (${(r.tags || []).join("/") || "未分類"})${r.userNote ? " — " + r.userNote : ""}`);
lines.push(`原文：${String(r.card.effect || "").replace(/\n/g, " / ")}`);
(r.diffSummary || []).forEach(d => {
lines.push(`  - ${d.type} ${d.path}: ${d.before !== undefined ? JSON.stringify(d.before) + " -> " : ""}${d.after !== undefined ? JSON.stringify(d.after) : "(刪除)"}`);
});
});
const text = lines.join("\n");
const ok = typeof window.copyTextToClipboard === "function"
? await window.copyTextToClipboard(text)
: false;
if (ok) {
showNotice("📋 已將雲端暫存區效果修改比較摘要複製到剪貼簿！");
} else {
showNotice("無法存取剪貼簿，請改用「📥 一次過下載暫存檔」下載 .json 檔。");
}
};
window.removeSingleCloudEffectDiff = async function (docId) {
if (!docId) return;
if (!confirm(`確定從雲端暫存區移除「${docId}」的比較紀錄？（不影響卡池已套用的效果）`)) return;
try {
if (window.effectDiffCloud?.remove) await window.effectDiffCloud.remove(docId);
const next = loadHistory().filter(h => (h.docId || h.card?.number) !== docId);
saveHistory(next);
renderEffectEditorCardList();
if (activeTab === "staging" || activeTab === "diff") renderEffectEditorContent();
} catch (err) {
showNotice("移除失敗：" + (err.message || err));
}
};
window.clearEffectDiffHistory = async function (skipConfirm = false) {
const cur = await window.refreshCloudEffectDiffStaging(false);
if (!cur.length) return showNotice("雲端暫存區已經是空的！");
if (!skipConfirm && !confirm(`確定清除雲端暫存區內全部 ${cur.length} 筆修改比較文檔？（只清除暫存回報檔，絕不影響卡池已套用的效果）`)) return;
try {
if (window.effectDiffCloud?.clearAll) await window.effectDiffCloud.clearAll();
saveHistory([]);
renderEffectEditorCardList();
if (activeTab === "staging" || activeTab === "diff") renderEffectEditorContent();
const stEl = document.getElementById("bsee-status-msg");
if (stEl) stEl.textContent = "🗑️ 已清空雲端暫存區全部文檔。";
showNotice(`🗑️ 已清除雲端暫存區全部 ${cur.length} 筆比較文檔！`);
} catch (err) {
showNotice("清除雲端暫存失敗：" + (err.message || err));
}
};
window.saveEffectEditorAutoExportPref = function (checked) {
try { localStorage.setItem(AUTO_EXP_KEY, checked ? "1" : "0"); } catch {}
};
window.saveEffectEditorChanges = async function () {
if (!curCardNumber) return showNotice("尚未選擇卡牌。");
if (activeTab === "json" && jsonParseErr) return showNotice(jsonParseErr);
const cleanAfter = stripInternalKeys(draftEffects).map(e => ({ ...e, schema: Math.max(28, Number(e?.schema || 28)), customEdited: true }));
const chk = window.BSRuleCompiler?.validate ? window.BSRuleCompiler.validate(cleanAfter) : { ok: true, errors: [] };
if (!chk.ok) return showNotice("AST 驗證失敗：\n" + chk.errors.join("\n"));
if (window.BSEngineV2?.editorEffectsToV2Card) {
const curCat = window.catalogByNumber?.get(curCardNumber) || { number: curCardNumber, name: curCardNumber, type: "Spirit" };
const v2Chk = window.BSEngineV2.editorEffectsToV2Card(curCat, cleanAfter);
if (!v2Chk.valid) return showNotice("v2 Schema 驗證失敗：\n" + v2Chk.errors.join("\n"));
}
const saveBtn = document.getElementById("bsee-save-btn");
const stEl = document.getElementById("bsee-status-msg");
if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = "⏳ 儲存同步中…"; }
if (stEl) stEl.textContent = "正在寫入雲端卡池與多人共用暫存區…";
try {
const rec = buildSingleCardDiffRecord();
rec.editorName = typeof getLocalPlayerName === "function" ? getLocalPlayerName() : "玩家";
const cloud = await catalogCloud();
const res = await cloud.batchPatchStructuredEffects([{ number: curCardNumber, structuredEffects: cleanAfter }]);
const patchedRev = res?.updatedMap?.get(curCardNumber)?.revision;
const mirRuleSaved = cleanAfter.find(e => e && e.kind === "MIRAGE_RULE");
const updateCatObj = (c) => {
if (!c) return;
c.structuredEffects = deepClone(cleanAfter);
if (mirRuleSaved && mirRuleSaved.mirageCost != null) {
c.mirageCost = Number(mirRuleSaved.mirageCost);
c.mirageReduction = String(mirRuleSaved.mirageReduction || "").trim();
}
if (patchedRev) c.revision = patchedRev;
delete c.__bs5CompiledCache;
delete c.__bs5SuppAtkStart;
};
updateCatObj(window.catalogByNumber?.get(curCardNumber));
updateCatObj((catalogEntries || []).find(c => c.number === curCardNumber));
window.BSUIBridge?.invalidateCatalogCard?.(curCardNumber);
const formNum = (document.getElementById("catalog-number")?.value || "").trim().toUpperCase();
const jsonHidden = document.getElementById("catalog-structured-effects");
if (formNum === curCardNumber && jsonHidden) jsonHidden.value = JSON.stringify(cleanAfter, null, 2);
let stagedTotal = 0;
if (window.effectDiffCloud?.save) {
const stRes = await window.effectDiffCloud.save(rec);
stagedTotal = stRes?.totalCount || 0;
const freshList = await window.effectDiffCloud.list();
saveHistory(freshList);
stagedTotal = freshList.length;
} else {
const hist = loadHistory();
const existIdx = hist.findIndex(h => h.card?.number === curCardNumber);
if (existIdx >= 0) {
const origBefore = hist[existIdx].before;
hist[existIdx] = { ...rec, editors: [rec.editorName], before: origBefore, diffSummary: computeEffectAstDiff(origBefore, rec.after) };
} else {
hist.push({ ...rec, editors: [rec.editorName] });
}
saveHistory(hist);
stagedTotal = hist.length;
}
beforeSnapshot = deepClone(cleanAfter);
draftEffects = deepClone(cleanAfter);
jsonDraftText = JSON.stringify(draftEffects, null, 2);
const autoExp = document.getElementById("bsee-auto-export-chk")?.checked;
if (autoExp) {
const payload = {
app: "BS_EFFECT_DIFF_REPORT",
engineVersion: window.BS_APP_VERSION || "7.4.3.5",
schemaVersion: 25,
exportedAt: new Date().toISOString(),
mode: "auto_on_save",
totalCards: 1,
modifications: [rec]
};
const safeNum = curCardNumber.replace(/[^A-Z0-9_-]/gi, "_");
triggerJsonDownload(payload, `BS_效果比較回報_${safeNum}_${makeTimeStampTag()}.json`);
}
if (typeof updateAllUI === "function") updateAllUI();
renderEffectEditorCardList();
renderEffectEditorContent();
if (stEl) stEl.textContent = `✅ 已套用「${curCardNumber}」並寫入雲端共用暫存區（目前累計 ${stagedTotal} 張）！${autoExp ? "（同時已下載單張檔）" : ""}`;
} catch (err) {
console.error("Save custom effect failed:", err);
showNotice("儲存效果失敗：" + (err.message || err));
if (stEl) stEl.textContent = "❌ 儲存失敗：" + (err.message || err);
} finally {
if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = "💾 儲存效果並套用"; }
updateValidationStatus();
}
};
window.openEffectEditor = async function (cardNumber = null) {
const modal = document.getElementById("bs-effect-editor-modal");
if (!modal) return;
modal.classList.remove("hidden");
const chk = document.getElementById("bsee-auto-export-chk");
if (chk) {
try { chk.checked = localStorage.getItem(AUTO_EXP_KEY) === "1"; } catch { chk.checked = false; }
}
renderTagChips();
await Promise.all([
ensureCatalogData(false),
window.refreshCloudEffectDiffStaging(false),
window.refreshGlobalDecksFromCloud ? window.refreshGlobalDecksFromCloud(false) : Promise.resolve()
]);
await populateEffectEditorDeckFilter();
renderEffectEditorCardList();
if (cardNumber) {
selectCardInEffectEditor(cardNumber);
} else if (!curCardNumber && Array.isArray(catalogEntries) && catalogEntries.length) {
selectCardInEffectEditor(catalogEntries[0].number);
} else if (curCardNumber) {
selectCardInEffectEditor(curCardNumber);
}
};
function loadUnsupportedInbox() {
try {
const raw = localStorage.getItem(UNSUPPORTED_KEY);
const arr = raw ? JSON.parse(raw) : [];
return Array.isArray(arr) ? arr : [];
} catch { return []; }
}
function saveUnsupportedInbox(list) {
const clean = Array.isArray(list) ? list : [];
try { localStorage.setItem(UNSUPPORTED_KEY, JSON.stringify(clean)); } catch {}
updateUnsupportedInboxBadge(clean.length);
}
function updateUnsupportedInboxBadge(explicitCount = null) {
const n = explicitCount != null ? Number(explicitCount) : loadUnsupportedInbox().length;
const btn = document.getElementById("bsee-btn-unsupported-inbox");
if (btn) {
btn.textContent = `📋 待補清單 (${n})`;
btn.classList.toggle("amber", n > 0);
}
const title = document.getElementById("bsee-unsup-inbox-title");
if (title) title.textContent = `📋 待補專屬選項清單 (${n} 張)`;
updateToolboxCountBadge();
}
window.buildUnsupportedCardRecord = function (cat, currentEffects, note = "") {
const c = cat || {};
const num = String(c.number || curCardNumber || "").trim().toUpperCase();
const cleanAst = stripInternalKeys(Array.isArray(currentEffects) ? currentEffects : (Array.isArray(c.structuredEffects) ? c.structuredEffects : []));
return {
number: num,
name: String(c.name || ""),
type: String(c.type || ""),
cost: c.cost ?? null,
attribute: String(c.attribute || ""),
family: String(c.family || ""),
rarity: String(c.rarity || ""),
reduction: String(c.reduction || ""),
symbol: String(c.symbol || ""),
levels: Array.isArray(c.levels) ? deepClone(c.levels) : [],
...(c.braveBonus ? { braveBonus: deepClone(c.braveBonus) } : {}),
...(c.oc ? { oc: deepClone(c.oc) } : {}),
effect: String(c.effect || ""),
structuredEffects: cleanAst,
note: String(note || "").trim(),
reportedAt: new Date().toISOString()
};
};
window.openUnsupportedReportPrompt = function () {
if (!curCardNumber) return showNotice("請先從左側選擇一張卡牌。");
const cat = window.catalogByNumber?.get(curCardNumber);
if (!cat) return showNotice("找不到目前選擇的卡牌資料。");
const list = loadUnsupportedInbox();
const existing = list.find(x => x.number === cat.number);
const pv = document.getElementById("bsee-unsup-card-preview");
const inp = document.getElementById("bsee-unsup-note-input");
if (pv) pv.textContent = `${cat.number} ${cat.name || ""}${existing ? "（已在待補清單內，送出將覆蓋更新備註與 AST）" : ""}`;
if (inp) inp.value = existing?.note || document.getElementById("bsee-user-note")?.value?.trim() || "";
document.getElementById("bsee-unsupported-report-modal")?.classList.remove("hidden");
if (inp) setTimeout(() => inp.focus(), 30);
};
window.closeUnsupportedReportPrompt = function () {
document.getElementById("bsee-unsupported-report-modal")?.classList.add("hidden");
};
window.confirmAddUnsupportedCard = function () {
if (!curCardNumber) return;
const cat = window.catalogByNumber?.get(curCardNumber);
if (!cat) return;
const note = document.getElementById("bsee-unsup-note-input")?.value?.trim() || "";
const rec = window.buildUnsupportedCardRecord(cat, draftEffects, note);
const list = loadUnsupportedInbox().filter(x => x && x.number !== rec.number);
list.unshift(rec);
saveUnsupportedInbox(list);
closeUnsupportedReportPrompt();
const stEl = document.getElementById("bsee-status-msg");
if (stEl) stEl.textContent = `🚩 已將「${rec.number} ${rec.name}」加入待補專屬選項清單（目前累計 ${list.length} 張，零圖片）。`;
};
window.openUnsupportedInboxModal = function () {
renderUnsupportedInboxList();
document.getElementById("bsee-unsupported-inbox-modal")?.classList.remove("hidden");
};
window.closeUnsupportedInboxModal = function () {
document.getElementById("bsee-unsupported-inbox-modal")?.classList.add("hidden");
};
function renderUnsupportedInboxList() {
const host = document.getElementById("bsee-unsup-inbox-list");
const list = loadUnsupportedInbox();
updateUnsupportedInboxBadge(list.length);
if (!host) return;
if (!list.length) {
host.innerHTML = '<div style="text-align:center;color:#9ca3af;padding:44px 16px;font-size:12.5px">目前待補清單為空。<br>若遇到現有積木／屬性無法表達的卡片，請點擊頂部「🚩 回報無法處理此卡」收集於此。</div>';
return;
}
const frag = document.createDocumentFragment();
list.forEach(item => {
const row = el("div", { className: "bsee-inbox-row" });
const head = el("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" } }, [
el("div", { style: { display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" } }, [
el("span", { style: { fontSize: "13px", fontWeight: "900", color: "#fde68a" }, text: `${item.number} ${item.name || ""}` }),
el("span", { style: { fontSize: "10.5px", color: "#b8ad99" }, text: `${item.type || ""}｜Cost ${item.cost ?? "—"}｜${item.attribute || ""}｜${item.family || ""}` })
]),
el("div", { style: { display: "flex", alignItems: "center", gap: "5px" } }, [
el("button", { type: "button", className: "bsee-btn sky", text: "🔍 跳轉編輯", onclick: () => { closeUnsupportedInboxModal(); selectCardInEffectEditor(item.number); } }),
makeSafeDelBtn(`移除 ${item.number}`, () => {
const next = loadUnsupportedInbox().filter(x => x.number !== item.number);
saveUnsupportedInbox(next);
renderUnsupportedInboxList();
}, "✕ 移除", "bsee-btn danger")
])
]);
row.appendChild(head);
if (item.note) {
row.appendChild(el("div", { style: { fontSize: "11.5px", color: "#fef3c7", background: "rgba(120,53,15,0.4)", border: "1px solid rgba(245,158,11,0.5)", borderRadius: "2px", padding: "4px 8px" }, text: `📝 備註：${item.note}` }));
}
if (item.effect) {
row.appendChild(el("div", { style: { whiteSpace: "pre-wrap", fontSize: "11px", lineHeight: "1.5", color: "#d6cbb9", background: "rgba(0,0,0,0.45)", padding: "5px 8px", borderRadius: "2px", maxHeight: "88px", overflowY: "auto" }, text: item.effect }));
}
frag.appendChild(row);
});
host.replaceChildren(frag);
}
window.downloadAllUnsupportedCardsJson = function () {
const list = loadUnsupportedInbox();
if (!list.length) return showNotice("待補清單目前是空的，請先點擊「🚩 回報無法處理此卡」加入卡牌！");
const now = new Date();
const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
const payload = {
app: "BS_UNSUPPORTED_CARDS_INBOX",
engineVersion: window.BS_APP_VERSION || "7.4.3.5",
exportedAt: now.toISOString(),
totalCards: list.length,
note: "極輕量純文字待補清單（不含任何 Base64 圖片），可直接提供 AI 批次補齊專屬規則引擎與編輯器選項。",
cards: list
};
triggerJsonDownload(payload, `BS_待補專屬選項清單_${dateStr}.json`);
};
window.copyAllUnsupportedCardsSummary = async function () {
const list = loadUnsupportedInbox();
if (!list.length) return showNotice("待補清單目前是空的！");
const lines = [`=== BS v${window.BS_APP_VERSION || "7.4.3.5"} 待補專屬選項清單（共 ${list.length} 張）===`];
list.forEach((c, i) => {
lines.push(`\n${i + 1}. ${c.number} ${c.name} [${c.type}｜Cost ${c.cost ?? "—"}｜${c.attribute || ""}｜${c.family || ""}｜減輕:${c.reduction || "無"}｜標誌:${c.symbol || "無"}]`);
if (c.note) lines.push(`   🚩 無法處理處：${c.note}`);
lines.push(`   📜 原始效果：\n${c.effect || "(無)"}`);
});
const ok = typeof copyTextToClipboard === "function" ? await copyTextToClipboard(lines.join("\n")) : false;
showNotice(ok ? `已複製 ${list.length} 張待補卡片純文字摘要到剪貼簿！` : "複製失敗，請改用「一次過下載 (.json)」。");
};
window.clearAllUnsupportedCards = function () {
const list = loadUnsupportedInbox();
if (!list.length) return;
if (!confirm(`確定要清空全部 ${list.length} 張待補卡片嗎？`)) return;
saveUnsupportedInbox([]);
renderUnsupportedInboxList();
};
window.closeEffectEditor = function () {
window.closeBseeDropdowns();
closeTokPopover();
closeActionCommandPalette();
closeCopyEffectModal();
closeUnsupportedReportPrompt();
closeUnsupportedInboxModal();
document.getElementById("bs-effect-editor-modal")?.classList.add("hidden");
};
["bsee-action-palette", "bsee-copy-effect-modal", "bsee-unsupported-report-modal", "bsee-unsupported-inbox-modal"].forEach(mid => {
const mEl = document.getElementById(mid);
if (!mEl) return;
["pointerdown", "mousedown", "touchstart", "touchend", "keydown"].forEach(ev => {
mEl.addEventListener(ev, e => {
if (ev === "keydown" && e.key === "Escape") { mEl.classList.add("hidden"); return; }
e.stopPropagation();
if (ev === "pointerdown" && e.target === mEl) mEl.classList.add("hidden");
});
});
});
window.editTranslationCardEffects = async function () {
if (!translationCard) return showNotice("找不到目前檢視的卡牌。");
await ensureCatalogData(false);
const cat = lookupCatalog(translationCard);
if (!cat?.number) {
return showNotice("此卡牌尚未連結卡池資料，請先點「編輯卡片描述」導入卡號與卡名後即可編輯效果！");
}
closeCardTranslation();
await window.openEffectEditor(cat.number);
};
const eeModal = document.getElementById("bs-effect-editor-modal");
if (eeModal) {
["pointerdown", "mousedown", "touchstart", "touchend", "keydown"].forEach(ev => {
eeModal.addEventListener(ev, e => {
if (ev === "keydown" && e.key === "Escape") { closeEffectEditor(); return; }
e.stopPropagation();
if (ev === "pointerdown" && e.target === eeModal) closeEffectEditor();
});
});
}
updateDiffBadges();
updateUnsupportedInboxBadge();
})();
