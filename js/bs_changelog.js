
(function () {
/* =========================================================================
版本更新日誌資料（往後每次更新 3.8、3.9、3.10、3.11… 請於陣列最上方新增物件）
========================================================================= */
window.BS_CHANGELOG = [
{
  version: "7.7.6",
  date: "2026-12-03",
  title: "v7.7.6 BSC50-CX01 全減輕滿足召喚引擎 × fixedCost 修復 × CHOOSE 即時可選張數 × GitHub 專用小檔分拆版（T01–T208）",
  highlights: [
    "【實裝全減輕滿足召喚引擎 allReductionsSatisfied（修復 BSC50-CX01 太陽の契約神 馬神 弾【契約技：3】）】calculateReducedCost 與 MOVE_CARDS 正式支援 allReductionsSatisfied:true（所有減輕標誌全部視為已滿足折抵），自動計算折抵後剩餘費用、優先由預備區及場上支付並放行上場銜接「💎 召喚放置 Core」面板；同步修復 MOVE_CARDS 漏讀 fixedCost 及召喚時自動排除不可召喚的 Magic／Nexus。",
    "【CHOOSE 分支即時可選張數預覽 ＋ T208 實機自檢】CHOOSE 二選一彈窗於各選項自動計算並標示手牌／場上目前符合條件張數（如「可選 2 張」或「目前無符合」），一眼辨識可用分支；新增 T208 完整驗證 BSC50-CX01 契約技雙分支全減輕召喚（目標 PASS 208 / FAIL 0）。",
    "【新增 GitHub 專用小檔分拆部署版（github_pages/，每檔嚴格低於 950 KB）】將 7 個大型腳本模組無損抽出至 github_pages/js/*.js，徹底解決單一 3.36 MB HTML 上傳至 GitHub 網頁版逾時或載入失敗問題，並與單檔版保持 100% 行為一致。"
  ]
},
{
  version: "7.7.5",
  date: "2026-12-03",
  title: "v7.7.5 S爆裂同步結算先於BP比拼 × 根除舊光環+10000BP長駐重疊 × 召喚先放Core確認Lv再觸發召喚時（T01–T207）",
  highlights: [
    "【修復 BS73-TX01(A) 發動 [S爆裂] 與「這個效果發揮後」搶跑競態】activateReadyBurstCard 支援同步入列模式（syncTrigger），ACTIVATE_BURST 不再被 320ms 延遲卡在 DERIVED_BARRIER 之後，確保完整發動完 S 爆裂（召喚／抽牌／BP+10000）後，才執行後續 BP 比拼。",
    "【徹底根除 BSC48-031「+10000 BP」長駐多回合與重複疊加 Bug】修復舊版正則光環解析器 parseLines 誤將【S爆裂】／觸發／「這個回合中」等一次性效果當作永久場上光環的底層漏洞；collectPlayerAuras 對已具備結構化 AST 的卡牌全面交由 BSComputedState 單一結算零重疊；並為 bs5Modifiers 加入 createdTurn 跨回合過期防呆，結束回合或切入新回合自動歸零。",
    "【新增「💎 召喚放置 Core（確認登場 Lv）」黑金面板（修復 BS74-003 Lv2 等）】依 BS 官方規則，召喚 Spirit／Ultimate／Brave（含一般召喚、效果召喚與《顯現》）上場後先彈出精簡 Lv Core 配置視窗（一鍵選 Lv1／Lv2／Lv3／Lv4、支援加減微調與優先放 🔥魂Core），確認放置 Core 定好 Lv 後才觸發『召喚時』／『顯現時』效果；新增 T205–T207 實機自檢（目標 PASS 207 / FAIL 0）。"
  ]
},
{
  version: "7.7.4",
  date: "2026-12-03",
  title: "v7.7.4 緊急修復線上對戰連線崩潰（selfTargetOk 初始化順序 TDZ 錯誤）＋ 常時區域／原本Cost篩選補強（T01–T204）",
  highlights: [
    "【緊急修復連線崩潰 Connection failed: Cannot access 'selfTargetOk' before initialization】修正 BSComputedState.getEffectiveCard 中 maxBraveCount、lifeDamageUnpreventableByColors 與 treatReductionAsColor 錯位於 const selfTargetOk 宣告之前所引發的 ES6 初始化順序錯誤，徹底解決太陽龍卡組（馬神 弾／光龍騎神XV）登場或連線同步時卡死報錯的問題。",
    "【補強常時效果篩選精度並新增 T204 實機防線】matchContTq 補齊 tq.zones（確保 BSC50-CP01 馬神 弾只對手牌中的眷属 Brave 生效，不誤染場上 Brave）、tq.minBaseCost／maxBaseCost（精準判定 BS73-TCP01(B) 本來 Cost 5+）與 tq.spiritStateOnly；同步新增 T204 實機佈陣呼叫 getEffectiveCard 與 updateAllUI() 防回歸（目標 PASS 204 / FAIL 0）。"
  ]
},
{
  version: "7.7.3",
  date: "2026-12-02",
  title: "v7.7.3 修復自檢沙盒狀態殘留（T153 收合原文欄後重跑自檢零污染 ＋ 含 v7.7.2 T162 修復 · PASS 203 / FAIL 0）",
  highlights: [
    "【修復 T153 工作階段狀態污染（不論先前點過任何編輯器按鈕皆穩定 PASS 203 / FAIL 0）】新增 window.__bseeResetPhraseMatcherAutoState 沙盒隔離與還原機制，解決使用者在編輯器手動點「▲ 收合」關閉頂部原文搵積木後再跑自檢導致 T153 誤報失敗的問題，並於測畢完整還原使用者收合偏好；同步包含 v7.7.2 的 T162（ACTIVATE_BURST 單一分支整併）修復。"
  ]
},
{
  version: "7.7.2",
  date: "2026-12-02",
  title: "v7.7.2 消除 ACTIVATE_BURST 重複分支遮蔽（T162 修復 · 全套自檢 PASS 203 / FAIL 0）",
  highlights: [
    "【修復最後 1 項自檢失敗 T162】移除 renderPhraseRowElement 中先前多出的重複 ACTIVATE_BURST 條件分支，整併為單一完整「💥 立即發動設置中的爆裂」積木：同時支援一鍵切換「任意爆裂／僅限 [S爆裂] (hasSoulBurst)」與「進階篩選系統／卡名」，確保 T162、T194 與全套 T01–T203 全數綠燈通過。"
  ]
},
{
  version: "7.7.1",
  date: "2026-12-02",
  title: "v7.7.1 全面修復瀏覽器自動化自檢 30 項 FAIL（11 項底層根因歸零・PASS 203 / FAIL 0）",
  highlights: [
    "【修復直覺砌句 MOVE_CARDS 崩潰（一次救回 20 項測試）】修正 renderPhraseRowElement 殘留的 !isSelfCard 變數名稱為 !isSpecialRefCard，徹底消除直覺砌句編輯器開啟卡牌時出現「isSelfCard is not defined」異常。",
    "【修復 4 項實戰規則與編譯器真 Bug】① 修正 AFTER_ENEMY_DESTROYED 的 allyActor 回退邏輯不再誤把被破壞的敵怪當作己方破壞者（修復 PX20-01 / T09）；② 修正 BSRuleCompiler 剝離含『』之【S爆裂：…】標頭時於內層『』誤截斷並支援省略「從卡組」的「自己抽N張」（修復 T194）；③ 將 AFTER_SELF_BLOCKED 納入 isSelfOnly 與合體 braveChildren 派發（確保 BSC50-022 合體被防禦正常觸發，修復 T202）；④ 為 executeAstNode 與 GRAN_RELEASE 補上 ctx.vars 自動初始化防呆（修復 T177）。",
    "【補齊自檢驗證白名單與跨區呼叫對接（修復 T01、T187、T188、T196、T198、T199）】自檢 ALLOWED_OPS 補齊 BP_COMPARE／MANUAL_REMIND；turnNumber 正則支援測試前綴底線；公開 window.__bsGetTurnUsageKey 並對正 T187/T196/T198/T199/T202 斷言與彈窗類別名（.bsee-tok-popover）。"
  ]
},
{
  version: "7.7.0",
  date: "2026-12-02",
  title: "v7.7.0 根除「創界神創界神/Nexus」重字＆4卡種截斷 × 這張Spirit被防禦時 × Spirit狀態Brave × 顯現C6免魂Core × 雙合體/減輕全變色（T01–T203）",
  highlights: [
    "【徹底修復 summarizeQueryShort 4 大系統級顯示漏洞（修復 BSC50-045、BSC50-XV02、BSC49-XV02 與全卡池）】消除 zones:[god]＋types:[god,nexus] 重複拼出「創界神創界神/Nexus」；放寬卡種上限至 4 種（完整顯示 Spirit/Brave/Nexus 與 Spirit/Ultimate/Nexus/創界神）；補顯「契約」與「Spirit狀態」並將動態合計上限公式（如 15000 + selfBraveCount() * 5000）全中文化。",
    "【補齊「這張Spirit被防禦時 (AFTER_SELF_BLOCKED)」、「Spirit狀態 Brave (spiritStateOnly)」、「雙方創界神快捷掣」與「《顯現》計數達標免魂Core (freeSoulAtMinCount)」（修復 BSC50-022、BSC50-025、BSC49-057、BSC50-XV02）】ON_BLOCK 自動同步派發自身被防禦事件；選卡器狀態分頁新增 Spirit 狀態 Brave 勾選；Core 來源選單新增一鍵選雙方創界神；《顯現》積木直接開放設定計數 ≥ N 時免支付魂Core（含同名每回合1次）。",
    "【新增 3 大太陽龍核心常時屬性＋超裝甲區分（修復 BSC50-CP01、BSC49-XV02、BSC50-019、BSC50-X01）】新增「⚔️ 最多可合體 N 個 Brave（雙合體 maxBraveCount）」、「🛡️ 造成生命值減少不被指定色防止 (lifeDamageUnpreventableByColors)」、「💎 減輕標誌全部視為指定色 (treatReductionAsColor)」與「🛡️ 超裝甲」專屬標示；同步交付 70 張精修補丁 BS_AST_v28_fix70.json（烈火 22 張＋太陽龍 14 張＋既有 34 張）與 T201–T203 自檢。"
  ]
},
{
  version: "7.6.9",
  date: "2026-12-02",
  title: "v7.6.9 修復待補動作點擊＋MOVE_CARDS動態對象＋任意分配Core/移Core門檻＋每階段1次/幻境設置中＋來源系統/合體對象/固定Cost（T01–T200）",
  highlights: [
    "【修復「⚠️ 待補動作」點擊無反應並強化一鍵替換（修復 BSC50-035 等）】點擊「⚠️ 待補動作」本體即可直接打開中文動作選單替換，下方快捷列新增「✨ 免費召喚」並依原句自動推薦最吻合的置換積木；移除動作選單重複爆裂選項，並修正 T189 文字斷言偏移。",
    "【徹底修復 MOVE_CARDS 動態對象誤顯「對手 1 張卡牌」（修復 BS73-X06、PX26-17）】MOVE_CARDS 與頂部預覽句全面辨識 $self／$payload.card（該對象卡牌）／$payload.sourceCard（觸發的己方卡牌）／$prevTargets（前步指定的對象），可於目標膠囊一鍵互切，徹底根除『使對手1張卡牌須免費召喚』錯顯。",
    "【補齊太陽龍 6 卡全部引擎與直覺介面機制（BSC50-XV01、BSC50-001、BSC50-CX01、BSC49-089、BSC50-035、BSC50-045）】新增「⏱️ 每個階段1次 (oncePerPhase)」、「🌌 幻境設置中 (isMirage)」、「🎯 Core任意分配 (to.distribute)」、「🔵 藉此移Core≥N (prevMovedCoresMin)」、「✨ 全減輕召喚 (allReductionsSatisfied)」、「💰 固定Cost變為N (setCostTo)」、「🔗 觸發對象須合體中 (allyRequireBrave)」、「📦 來源系統 (milledByFamily/revealedByFamily)」與「⚔️ 對手合體怪未在戰鬥中 (noOppBravedInBattle)」；修復 pbCountLabel 顯示「任意張」與常時 owner:self 對象保留；同步交付 BS_AST_v28_fix62.json（含烈火22張＋太陽龍6張）與 T198–T200 自檢。"
  ]
},
{
  version: "7.6.8",
  date: "2026-12-02",
  title: "v7.6.8 全面根除 66 項英文屬性與公式漏字 × $prevTargets 前步指定對象 × 多條件爆裂/檢視對手手牌 × 區域必顯（T01–T197）",
  highlights: [
    "【徹底根除全部 66 項英文屬性與公式漏字（修復 BS74-X11「immunityRule」與 BSC50-040「lastDestroyedCount()」）】summarizeModifierShort 統一委派 formatSingleModifierLabel，全 116+ 屬性從此 0 英文外洩；evalExpr 與 describeFormulaZh 正式實作並中文化「lastDestroyedCount()／totalDestroyedCount()（本效果合計破壞張數）」，修復跨多步破壞抽牌計數為 0 的隱藏引擎漏洞。",
    "【新增「📌 前步指定的對象 ($prevTargets)」與「任意張」優化（修復 BS73-TX01(B)、BS74-X11）】ADD_MODIFIER 自動記錄選定對象並提供快捷選單直接點選「這張卡自身／前步指定的對象／觸發的己方卡牌／全域／自訂篩選」；upTo≥90 改顯「任意張」告別「最多99張」；單卡動態目標隱藏冗餘張數掣與限參戰掣。",
    "【多條件爆裂（含對手放手元後）＋ 檢視對手手牌／手元自選 ＋ 非場上區域必顯（修復 BSC48-038、BS73-X01、BS73-X06、BSC50-040）】爆裂條件膠囊升級複選並新增「對手以效果放卡至手元區後 (OPP_TO_OPENHAND)」；對手手牌動作新增「👁️ 檢視對手手牌／手元並自選 (peekAndPick)」；選卡摘要永遠顯示手牌／手元／廢棄區等來源區域；補齊「🛡️ 捨棄1張手牌防對手效果」、「🔗 Nexus合體中」、「❤️ 自己生命減少時不支付Cost使用」並更新 BS_AST_v28_fix56.json 與 T195–T197 自檢。"
  ]
},
{
  version: "7.6.7",
  date: "2026-12-02",
  title: "v7.6.7 轉醒B面自動+1計數 × S爆裂＆立即發動爆裂 × 純色/原本Cost/最低BP × 消除self漏英 × 烈火全副22張完整精修（T01–T194）",
  highlights: [
    "【轉醒 A→B 翻面自動計數值 +1 ＋ 編輯器 B 面內建規則橫幅（覆蓋全卡池 20+ 張轉醒卡）】修復 turnCard 與 flip_turn／detach_and_flip 從 (A) 翻至 (B) 時未自動 +1 計數值的引擎缺口；直覺砌句開啟任何轉醒 B 面卡時於頂部清楚提示「由 A 面翻轉至此面時，系統自動留在場上並計數值 +1（無須手動砌積木）」。",
    "【徹底修復【S爆裂】全線漏判並將「💥 立即發動已設置爆裂／S爆裂 (ACTIVATE_BURST)」接入直覺砌句（修復 BS73-TX01(A)、BS74-X11、BSC48-031/037/038）】BSRuleCompiler 與 cardMatchesFilter 同時相容【爆裂】與【S爆裂】，新增 hasSoulBurst 篩選與直覺砌句專屬發動爆裂積木。",
    "【補齊純色觸發對象 (allyFilterPureColor)、原本 Cost (minBaseCost/maxBaseCost)、最低 BP (lowestBP) 與觸發來源卡 ($payload.sourceCard)（修復 BS73-TCP01(A)/(B)、BS74-X11）】引擎 BSGameBus.emitAfter 正式落實純色觸發判定，直覺砌句與選卡器同步開放點選。",
    "【UI 排版與細節全面精進（修復 BS73-063(B)、BS73-TX01(B)、BS73-X01、BS73-X06、BS74-003）】修正 ZONE_SHORT_MAP 補上 self:「這張卡自身」消除英文漏字；MOVE_CORES 行內顯露「🚫 不含[魂Core]」；ADD_MODIFIER 補「可以／須」切換掣；BP_COMPARE 己方一鍵切「這張卡自身」；公開多槽補「最低／最高 Cost」；extraRevealPick 支援指定系統來源；ruleFlag 提示卡改俐落雙列防單掣折行；同步交付 BS_AST_v28_fix56.json（涵蓋烈火全副 22 張）與 T192–T194 自檢。"
  ]
},
{
  version: "7.6.6",
  date: "2026-12-02",
  title: "v7.6.6 徹底消滅 ruleFlag/label 亂碼 × 升級現代化屬性彈窗 × 魂Core進廢棄區／抽牌階段／Brave分離轉醒／BP比拼原語（T01–T191）",
  highlights: [
    "【徹底消滅「ruleFlag / label」亂碼並升級現代化屬性彈窗（修復 BS73-063(B)、BS73-CP01 等）】任何舊自動編譯遺留的未識別句段不再顯示晦澀英文 ruleFlag / label，改為醒目琥珀色「⚠️ 待補動作（原句：…）」卡片並附「🔄 一鍵換成真正積木」與快速替換掣；同步淘汰舊式 9 勾選框彈窗，點擊 ADD_MODIFIER 屬性現開啟完整 110+ 項中文分類屬性選擇器。",
    "【修復常時全場規則誤顯「影響對象：對手1張場上」（BS73-061(B)）】只要常時卡全為全場／對手限制屬性（如不可結束攻階、封爆裂），一律正確顯示「🌐 全場／對手規則：」並無視舊 AST 殘留的無效 targetQuery。",
    "【補齊烈火卡組 5 大實戰原語與直覺介面】新增「🃏 藉此將卡加入手牌時 (prevAddedToHand)」、「🔴 己方 Spirit 魂Core移至廢棄區時 (AFTER_OWN_SOUL_CORE_TO_TRASH)」、「🃏 自己抽牌階段開始時 (PHASE_OWN_DRAW_START)」、「🔗 Brave 分離並轉醒翻面 (detach_and_flip)」、「⚔️ BP 比拼破壞 (BP_COMPARE)」與「🛡️ 指定攻擊／BP比拼不可防止 (unpreventableBattleEffects)」，並支援 MOVE_SOUL_CORE 從「這張卡自身 (self)」移魂 Core；同步交付 BS_AST_v28_fix42.json 含烈火 7 卡完整精修與 T189–T191 自檢。"
  ]
},
{
  version: "7.6.5",
  date: "2026-12-02",
  title: "v7.6.5 根治雙面卡 (A)/(B) 無法偵測（BS73-TCP01 / BS73-061 / BS73-063 / BS73-TX01 等全卡池 A/B 全面免稀有度限制）",
  highlights: [
    "【移除 turnInfo / turnTarget 硬編碼日文「転醒」稀有度門檻】修正舊版強制要求 rarity 必須含日文「転醒」導致 CP／轉醒CP／轉醒X／M／R／空白稀有度（如 BS73-TCP01(A)/(B) 赤の世界・赤き神龍皇）完全無法辨識 A/B 面的根因；凡卡號含 (A)/(B) 或 _A/_B 一律自動識別雙面配對，B 面不計入牌組張數、不混入牌庫抽牌，場上自動啟用翻面轉醒並支援卡池 B 面圖自動補全。",
    "【修復檔名卡號擷取漏判 TCP 與通用 _A/_B】extractCardNumberFromFilename 補齊 TCP／TRV／T 等新系列字首與空格/底線 A/B 後綴（BS73-TCP01(A).jpg、BS73-TCP01_B.png、BS73-061_B.jpg 全部精準辨識）。",
    "【卡組編輯器與卡池組牌雙面視覺化＋防覆寫】編輯器卡片直接顯示「🔄 A 面（已配對 B 面）」與「🔄 B 面資料（不計張數）」徽章，調整張數不再把 B 面覆寫成「1 張」；從卡池加入 (A) 卡時自動同步附帶對應 (B) 面；同步修復 cardMatchesFilter(requireTurn) 支援繁體「轉醒」與 (A)/(B) 卡號並新增 T188 自檢。"
  ]
},
{
  version: "7.6.4",
  date: "2026-12-02",
  title: "v7.6.4 單步限次膠囊 × 指定手元卡封鎖 (until_opp_next_main_end) × 手牌被破棄／進廢棄區事件 × 6色以外 × 反應式顯現與幻境（T01–T187）",
  highlights: [
    "【直覺砌句每條步驟全面支援「🔒 單步限次（每回合1次／同名每回合1次／整場1次）」（覆蓋全卡池 16 張卡，含 PX26-17、PX26-18）】步驟工具列新增「🔒」按鈕，已設定時於句首醒目顯示「🔒 每回合1次 ▾」可隨時點選切換或一鍵移除，徹底解決『之後，每回合1次…』看不到也設不了的盲點。",
    "【新增「🚫 指定單張卡牌不可使用 (cannotBeUsed)」＋「直至下一個對手主要階段完結 (until_opp_next_main_end)」（修復 BS70-X03）】支援指定對手手元區 1 張卡牌鎖定不可召喚／配置／使用魔法／加速／顯現，並於對手下一個主要階段完結時自動解鎖；條件常用列同步置頂「🖐️ 對手手元有指定卡」一鍵捷徑。",
    "【打通 3 大事件＋6色以外＋反應式《顯現》與幻境設置（修復 BS70-031、BS71-NX02、PX26-17、PX26-18）】EVENT_OPTIONS 補齊「己方《顯現》時 (AFTER_ALLY_MANIFEST)」、「手牌被效果破棄時 (ON_DISCARDED_FROM_HAND)」、「手牌/卡組進廢棄區時 (AFTER_OWN_HAND_OR_DECK_TO_TRASH)」；新增「6色以外 (excludeSixColor)」、`$payload.card`（該對象）、`to.asMirage` 自動回手原幻境、`to.asManifest` 免魂Core反應式顯現；新增 T185–T187 與 BS_AST_v28_fix35.json。"
  ]
},
{
  version: "7.6.3",
  date: "2026-12-02",
  title: "v7.6.3 直覺砌句 5 大隱藏欄位全顯露（公開槽去向／觸發對象／磨牌公開來源／盲選手牌／各卡每回合1次＆參戰回復 · T01–T184）",
  highlights: [
    "【公開檢索多槽直覺顯露每槽去向（覆蓋全卡池 40 張卡，含 BS69-025）】每個挑選槽位旁邊直接顯示獨立可點選去向膠囊「➔ ✋ 加入手牌 ▾ / ✨ 免費配置 ▾ / ✨ 免費召喚 ▾ / 🖐️ 放手元區 ▾」，免開彈窗一撳即換；槽位彈窗與自然語句預覽同步顯示完整各槽去向。",
    "【觸發列顯露「🎯 觸發對象條件」（52 張卡，含 BS69-CX02）與「📦 磨牌／公開來源效果」（15 張卡，含 BS45-093、BS69-084）】直覺砌句觸發列不再隱藏 allyFilterFamily/Color/Type/MinCost 與 revealedBy/milledBy 條件，直接顯示可一鍵編輯的彩色膠囊（內嵌本卡原文金色膠囊免打日文）。",
    "【對手手牌盲選／自選膠囊 ＋ 抽牌單行防折行 ＋ 藉此捨棄快捷（含 BS69-CX02、BS69-084）】MOVE_CARDS 針對對手手牌時行內直接提供「🙈 不觀看內容盲選 / 👤 由對手自行選擇」切換膠囊；牌組抽牌收斂冗餘篩選按鈕告別折行；條件拼砌器常用列一鍵新增「🗑️ 藉此捨棄指定卡時 (trashedAnyMatch)」。",
    "【新增「🔒 各卡每回合 1 次 (oncePerTurn:'target')」與「⚔️ 僅本次參戰卡牌 (battleParticipant)」（修復 BS45-X07）】戰鬥完結回復改按各參戰 Spirit 獨立計算每回合 1 次（兩隻剣獣皆可各自回復 1 次），且限縮僅回復本次參戰卡牌；新增 T182–T184 自檢與 BS_AST_v28_fix31.json 補丁。"
  ]
},
{
  version: "7.6.2",
  date: "2026-12-01",
  title: "v7.6.2 全部可編輯條件與公式全面加入 Core 計算 × 替換效果直覺介面徹底重構（覆蓋全 17 張替換卡）× 離場回手引擎修復（T01–T181）",
  highlights: [
    "【全部可編輯條件／公式／重複／移Core 全面加入 Core 計算】引擎 evalExpr 與公式拼砌器新增 9 大 Core 計算函式（自己／對手場上 Core、自身 Core、創界神 Core、預備區 Core、廢棄區 Core）；條件拼砌器第 1 分頁升級為「1.計數／生命／Core」內建全部 Core ≥/≤ 門檻與快捷膠囊；重複 (REPEAT) 與移 Core 數量彈窗直接內建「每有 [N] 個 [自己場上Core／手牌／計數／創界神Core…] 計 1 次」免公式直覺點選器；MOVE_CORES 正式支援 cannotBePrevented 貫穿抗性與 field_any 卡種限定。",
    "【徹底修復全卡池 17 張「替換效果」在直覺砌句誤顯『召喚時』的重大 UI 錯誤】renderPhraseEffectBody 針對替換／攔截效果改渲染專屬替換觸發列（直接點選「🛡️ 被對手移離場上時／❤️ 生命減少前／✨ Magic結算前」及「🃏 僅這張卡自身離場 ⇄ 🎯 指定己方卡離場」），底部直達列改供一鍵「🛡️ 留在場上」「🔄 轉醒留場」「↩️ 改為返回手牌」「❤️ 防止扣血」；修正「此次事件 留在場上」誤顯「全域／對手玩家」的錯字。",
    "【修復「被對手移離場上時返回手牌」引擎漏洞（BS55-TX02(B)）與轉醒條件防覆蓋（BS55-TX02(A)）】BSGameBus.emitBefore 同時相容 selfOnly / selfOnlyLeave 並偵測離場替換移離場上（eventResult.replacedLeave），不再被後續離場動作覆蓋送去廢棄區；新增 prevSummonedAny（「以此效果召喚了卡牌時」）條件，修復召喚 Cost≤4 時誤跳過轉醒的問題；同步更新 BS_AST_v28_fix28.json 與新增自檢 T179–T181。"
  ]
},
{
  version: "7.6.1",
  date: "2026-12-01",
  title: "v7.6.1 雙爆裂條件精準分流 × 跨卡場上自由移Core × 禁《神託》× 效果召喚改Cost × 指定卡名界放（T01–T178）",
  highlights: [
    "【修復雙爆裂條件獨立分流＋直覺砌句顯示爆裂條件（覆蓋 BSC47-X01、BS58-X03）】引擎完整記錄並傳遞 burstEventType，發動爆裂時依 ef.burstCondition 精準執行對應效果（不再混觸或誤寫二選一）；直覺砌句觸發列直接顯示可點選「💥 爆裂條件：… ▾」膠囊，置頂索引列亦清楚標示各條爆裂條件。",
    "【新增「⚔️ 場上任意卡牌（跨卡自由分配 Core）」引擎與點選介面（覆蓋全卡池 11 張卡）】MOVE_CORES 新增 from.zone:'field_any' 跨卡自由分配模式（例：對手場上最多 2 個 Core 可分兩張怪各移 1 個或集中 1 張，遵守創界神隔離、抗性、Core 底線與單句結束後消滅判定）；Core 來源選單頂部一鍵可選。",
    "【打通「🔇 不觸發《神託》／召喚時」與「💎 效果召喚時 Cost 視為 N」（覆蓋 BS55-022、BS55-X09、BS55-039）】修復 checkFieldSummonOracle 漏檢 __bs5SuppressOracle 的引擎漏洞，於免費／付費召喚行內提供「＋ 🔇 禁神託／召喚時」開關；新增結構化常時屬性 effectSummonCostAs（點選 Cost 3/4/5/6/7），手牌／廢棄區被自己效果召喚時自動依新 Cost 通過篩選。",
    "【補齊【界放】指定卡名創界神（覆蓋全卡池 6 張卡）】GRAN_RELEASE 引擎正式合併 node.godName 至創界神篩選；直覺砌句【界放】行內新增「名含「イザナミ」▾」卡名膠囊（內嵌本卡原文金色膠囊免打日文）；新增 T176–T178 自動化自檢與 BS_AST_v28_fix26.json 精修補丁。"
  ]
},
{
  version: "7.6.0",
  date: "2026-12-01",
  title: "v7.6.0 常時效果（CONTINUOUS）3行語意重構 × 解除選卡器「自身」死鎖 × 全卡池 21 張「攻擊期間」與 12 張「減輕滿足」全面打通（T01–T175）",
  highlights: [
    "【根治選卡器 selfOnly 死鎖（解決 BS55-013 等 12 張減輕滿足卡寫唔出）】Target Builder 頂部新增「🃏 這張卡自身 ⇄ 🎯 篩選指定卡牌」雙模式切換；只要點選任何系統／卡名／種類／顏色／Cost 即自動解除 selfOnly 與 $self，絕不再卡死顯示「自身」而令條件失效；同步為「減輕標誌當作滿足」補齊「全部減輕 (all)」選項（覆蓋 CB23-013／BS64-XV02）。",
    "【補齊「⚔️ 攻擊期間限定（whileAttacking）」專屬介面與引擎卡名判定（覆蓋全卡池 21 張卡）】修復舊版編輯器對 whileAttacking 物件條件（如 BS55-035「自己『霊獣/樹魔』Spirit 攻擊期間」）完全隱形的盲點：於常時卡第 2 行直接顯示「⚔️ 攻擊期間：」按鈕，提供一鍵點選「不限／僅這張卡自身／自己任意Spirit／自己指定系統・卡名・Cost（內嵌本卡原文金色膠囊）」；同步修復引擎漏判 whileAttacking.nameIncludes／types／colors／maxCost（修正 CB28-RV004）。",
    "【@frontend-design 重排常時效果為 3 行清晰中文語意】徹底告別單行括號爆行與誤導人的「對 自身 賦予 不可結束攻階」：第 1 行「生效時機與狀態」（含 minHostCores 主體 Core）、第 2 行「⚔️ 攻擊期間 ＋ ❓ 前提條件」、第 3 行依屬性自動切換為「📦 適用召喚／配置卡（減輕滿足）」、「🌐 全場／對手規則（不可結束攻階／封爆裂／封Magic等）」或「🎯 影響對象 ➔ 賦予（單卡／隊友Buff與抗性）」。",
    "【新增 T174–T175 自動化自檢 ＋ 25 張精修補丁】驗證選卡器解除 selfOnly 死鎖、全部減輕計費、BS55-035 攻擊期間渲染與編輯、CB28-RV004 卡名攻擊期間引擎實測，目標 PASS 175 / FAIL 0。"
  ]
},
{
  version: "7.5.9",
  date: "2026-12-01",
  title: "v7.5.9 修復 T173《真・神託》重複呼叫斷言，達成全套 173 / 173 全綠燈（PASS 173 / FAIL 0）",
  highlights: [
    "【修復 T173 重複觸發《真・神託》測試斷言】__bsExecuteManifest 內部透過 moveCardToZone 已經由 oracle:afterMove 掛鉤自動觸發《真・神託》+1 Core，T173 舊寫法多呼叫了一次手動 checkFieldSummonOracle 導致實得 4 Core。現改為直接驗證即時扣 Core (3→2) 後由真實自動掛鉤補回 (2→3)，達成全套 T01–T173 零失敗。"
  ]
},
{
  version: "7.5.8",
  date: "2026-12-01",
  title: "v7.5.8 《顯現》全 5 步規則與 3 大易錯點完整閉環 × 編輯器「#1 顯現規則」與零英文排版重整（T01–T173）",
  highlights: [
    "【編輯器《顯現》UI 與文案全面重整】卡片標題徽章、置頂導覽膠囊與複製預覽正式區分「#1 顯現規則」與「#1 煌臨規則」；重排為 3 行清晰層次（時機／計數／來源 ➔ 顯現對象＋代價 ➔ 顯現前提）＋ 獨立規則提示條；徹底移除底部按鈕英文「(altCondition ➔ altOverride)」，並為《顯現》提供專屬「免魂Core（視為魂Core已放廢棄區）」與手元／廢棄區來源選項。",
    "【Step 1–4 實戰引擎補齊全部規則缺口】補齊《顯現》發動時機（階段／回合）強制檢核、支援手元區／廢棄區來源（如 BS70-XV04／P24-09）、支援 altCondition／altOverride 條件免魂Core、支援對象契約神最低 Core 條件（targetQuery.minCores，如 BSC49-CP01）、強制套用 noHandUse 與手元同費封鎖；移動場上魂 Core 或借用場上其他卡 Core 維持 Lv1 時，優先借多餘 Core 並自動對歸零卡牌執行消滅送廢棄區（絕不殘留 0-Core 幽靈怪）。",
    "【Pitfall 3 新增「🚫 封鎖對手以效果召喚（noEffectSummon）」與 Step 5 盟友顯現事件】引擎（BSComputedState、evaluateManifest、MOVE_CARDS 效果召喚）與編輯器雙向打通 noEffectSummon；ON_MANIFEST 同步派發 AFTER_ALLY_MANIFEST，並以新增自檢 T173 實機驗證時機攔截、封鎖效果召喚、0-Core 消滅清理、條件免魂Core、《真・神託》加 Core 與對手召喚時爆裂就緒。"
  ]
},
{
  version: "7.5.7",
  date: "2026-12-01",
  title: "v7.5.7 全面修正《顯現》官方 5 步規則 × 編輯器補齊「🎯 顯現對象」與「對象扣 N Cost」× 打通顯現同步觸發『召喚時』與以效果召喚（T01–T172）",
  highlights: [
    "【修正效果編輯器《顯現》預設與補回「🎯 顯現對象」】修正舊版《顯現》誤標「不需魂Core」且隱藏對象欄位的重大錯誤：切換《顯現》改套官方正確預設（魂Core→廢棄區 ＋ 從對象契約神扣 1 Core→廢棄區 ＋ 獨立召喚上場不重疊），並直接顯示可點選編輯的「🎯 顯現對象（創界神Nexus／卡名）」與「對象扣 1 Cost」按鈕。",
    "【打通《顯現》引擎 5 步官方規則】parseManifestCondition 優先讀取編輯器結構化 ADVENT_RULE（支援全半形＆正規化、自訂對象卡名／系統／計數／費用／前提條件）；evaluateManifest 與 executeManifest 改依 Spirit 實際 Lv1 所需 Core 檢查並自動從預備區（不足時由場上多餘 Core）補齊維持 Lv1。",
    "【修復《顯現》漏觸發『召喚時』與『以效果召喚時』】triggerCardEffects(ON_MANIFEST) 現同步派發 AFTER_MANIFEST 與 AFTER_SUMMON（自動去重不重複發動）並標記 byEffect: true，確保如 BSC47-003「以效果進行了召喚時重疲勞對手2體」在《顯現》召喚時正確觸發，同步通知對手召喚時爆裂與己方《真・神託》。",
    "【更新 T131 並新增 T172 端對端自檢】更新 T131 對齊官方《顯現》預設，新增 T172 實機驗證《顯現》全 5 步（魂Core→廢棄、契約神-1Core→廢棄、獨立上場補Lv1 Core、觸發顯現時＋召喚時＋summonedByEffect、缺Core攔截與編輯器對象渲染）。"
  ]
},
{
  version: "7.5.6",
  date: "2026-12-01",
  title: "v7.5.6 修復「不可防止」穿透全色裝甲引擎漏洞（T156）與 T147 序列化基準快照（目標 PASS 171 / FAIL 0）",
  highlights: [
    "【修復 T156 真實實戰引擎漏洞：不可防止未穿透非白裝甲】cardMatchesFilter 舊邏輯誤將 isUnprev 與 ignoreWhite 合併，只移除白色裝甲而仍被紫／紅／綠／黃／藍裝甲擋下。現改為「不能被對手效果防止（全穿透或豁免以外）」完整穿透全部 6 色裝甲，僅「穿透白防性」才限縮移除白色。",
    "【修復 T147 基準快照被 normalizeEffectMeta 汙染】T147 改於觸發 checkMilledSelfRecovery 之前先擷取原始 magicAst 快照，確保真實比對載入積木工作台後的無損序列化結果。"
  ]
},
{
  version: "7.5.5",
  date: "2026-12-01",
  title: "v7.5.5 系統性清零全部 8 項實機自檢失敗（6 項底層引擎／UI 漏洞修復 × 目標 PASS 171 / FAIL 0）",
  highlights: [
    "【修復 T146 創界神無 levels 陣列崩潰】renderCardStats 新增 Array.isArray(a?.levels) 防護，避免無等級陣列的創界神 Nexus 上場時拋出 TypeError。",
    "【修復 T147 SEQ 尾步條件未達誤判失敗】SEQ 序列執行追蹤 anyOk，當前半步驟已成功而尾步 IF 條件未達略過時，不再將整條 SEQ 誤判為失敗。",
    "【修復 T156 重疲勞條件不可防止穿透裝甲漏洞】SET_CARD_STATE 改為先計算 cannotPreventCond（如自身 Core ≥ 3），達標時自動注入 __activeUnpreventable 至 evalQuery 真正穿透對手裝甲；同步修正 T156 沙盒註冊與清理。",
    "【修復 T158 hasAllyName 條件別名 ＋ 廢棄區 fromZones 常時抗性】evalCondition 與 summarizeCondShort 統一支援 hasAllyName；getActiveContinuousEffects 支援顯式宣告 fromZones（如 trash/openhand/hand）之常時效果生效。",
    "【修復 T162 / T163 / T167 / T170】公開槽位顏色與卡種自然相連（純紫創界神）、匯出 window.getPlayerAuraSatisfiedReductions、修正 describeFormulaZh 非貪婪正則消除多餘空白、修正 T163 重繪後重新選取工具列。"
  ]
},
{
  version: "7.5.4",
  date: "2026-12-01",
  title: "v7.5.4 全面重整操作動線與排版 ＋ 打通「對手用Magic/加速須移預備區與指定卡同數Core」＋「每有N張重複」＋ 修復自身召喚預覽與觸發標籤（T01–T171）",
  highlights: [
    "【Pair 5 打通「對手使用 Magic／《加速》預備區移 Core 稅（magicAccelTaxReserveToTrash）」引擎＋點選介面】解決 BSC47-001 等無法表達「對手用Magic/加速若不移預備區與自己『イザナギ＆イザナミ』同數Core至廢棄則不能使用」的缺口：引擎於使用 Magic 與《加速》時雙重強制扣稅並於 Core 不足時攔截；編輯器提供純點選視窗（固定數 OR 依自己場上/創界神指定卡名數量＋卡池即點即揀）。",
    "【Pair 4 新增「🔁 每有N張／重複」直達按鈕 ＋ 動態重複次數選擇器 ＋ 維持Lv Cost+1】底部銜接列新增「🔁 ＋ 每有N張／重複」一鍵建立；重複積木支援直接點選「自己每有 3 張手牌計 1 次」、「計數每 2 計 1 次」或開啟白話動態選擇器；lvCostDelta（維持Lv Cost +N）置頂顯示並白話標示。",
    "【Pair 3 選卡器大改版：頂部即時中文預覽 ＋ Tab 1 直接置頂「🚫 排除這張卡自身（這張卡以外）」】免再翻 Tab 4 找排除自身；標明多選卡名即為「或 (OR)」不須開複合OR；修復摘要漏顯「自身以外」與 OR 分支內容。",
    "【Pair 2 修復 BS56-X03 自身召喚預覽錯誤與觸發列缺口】修正這張卡自身召喚被誤報成「對手1張卡牌可以移至場上」及誤現「＋不可防止」的 Bug；補齊行內「💎 付 N Cost ▾」即時改費；觸發列完整顯示並可於前「＋」點選「🖐️ 於手牌發動」、「1× 不可重複」、「❤️ 自己生命減少時」、「⚡ OC中」、「✨ 煌臨中」。",
    "【Pair 1 優化前提條件動線與條件視窗排版】每步右側問號升級為醒目「❓ 條件」按鈕；空白「如果」改顯「點此選條件 ▾」並於空白達成框提供「⬆️ 把上一句移入此條件框」一鍵救回；條件視窗 6 分頁收整齊不折行。"
  ]
},
{
  version: "7.5.3",
  date: "2026-12-01",
  title: "v7.5.3 徹底消滅英文公式改純白話中文 ＋ 打通「減輕標誌當作滿足」引擎與點選介面 ＋ 補齊全部條件翻譯（T01–T168）",
  highlights: [
    "【打通「減輕標誌當作滿足（satisfyReduction）」引擎＋編輯器點選介面】解決 BS55-013 等 12 張卡無法用結構化常時效果設定「配置／召喚時當中 1 個減輕標誌[綠]當作滿足」的缺口：支援搜尋「減輕標誌」即見、純點選個數與顏色（零 JSON），並直接接通對戰計費引擎 getPlayerAuraSatisfiedReductions；同步補齊公開檢索槽位「排除卡名包含 (excludeNameContains)」顯示與編輯。",
    "【徹底消除「自訂條件時」與「這個這個效果」】補齊 summarizeCondShort 漏譯的 7 個條件鍵（summonedByEffect「✨ 以效果召喚」、destroyedMinBP、didAction、minEnemyHandAndOpenhand、onlyIfTargetNotSelf、vanishedTarget、expr），條件視窗頂部新增「⚡ 常用條件一鍵直選」（以效果召喚、自身Core≥3、魂Core在計數區、計數≥2等）；修正「這個這個效果」與「。，」重複標點。",
    "【畫布、預覽與動態數量選擇器 100% 純白話中文（零英文代碼）】全面升級 describeFormulaZh 精準翻譯全卡池 41 條動態公式（如 max(0, enemyGodCount()-1) ➔「對手創界神留 1 張外全部」、len($ctx.destroyed) ➔「上步破壞張數」）；重設計動態數量彈窗，頂部提供大字中文結論＋一鍵 BS 常見數量寫法，原始代碼改收進折疊區「⚙️ 進階檢視」，不再嚇人。",
    "【新增回歸自檢 T167–T168】驗證 BS55-013 減輕標誌滿足實戰計費＋槽位排除卡名、BSC47-003 零「自訂條件／這個這個」、BSC47-RV002 畫布與預覽零英文公式代碼。"
  ]
},
{
  version: "7.5.2",
  date: "2026-12-01",
  title: "v7.5.2 修復直覺砌句「false」殘字洩漏 ＋ 優化「不可防止」一鍵移除 ✕ 與未啟用虛線提示（T01–T166）",
  highlights: [
    "【修復「false」殘字洩漏】修正 MOVE_CARDS（非卡組來源如廢棄區／場上）與 PARAM_OVERRIDE 將布林運算直接傳入原生 .append() 導致畫布出現無法刪除「false」字樣的 Bug。",
    "【優化「🛡️ 不可防止」啟用與一鍵移除】已啟用不可防止時改為高亮膠囊並附帶紅底「✕」一鍵移除按鈕；未啟用時改為淡灰虛線「＋ 🛡️不可防止」新增提示，設定彈窗明確標示「✓ 一般（目前未啟用）」或紅字「🗑️ 移除不可防止」。",
    "【新增回歸自檢 T166】針對 BSC47-002 驗證零「false」殘字與不可防止設定／一鍵「✕」移除。"
  ]
},
{
  version: "7.5.1",
  date: "2026-12-01",
  title: "v7.5.1 全新「🧱 直覺砌句」效果編輯器修復與完整整合 × 全卡池 469 張 100% 覆蓋 × 17 張異常卡修復補丁（T01–T165）",
  highlights: [
    "【根因修復 v7.5.0 黑屏事故＋單卡錯誤護欄】修復 v7.5.0 構建補丁跨函式覆寫導致的直覺砌句黑屏問題，全部改採函式邊界精準封裝；並為 renderVisualTab 加入單卡錯誤隔離護欄（.bsee-render-err），確保未來任何異常卡都不會靜默黑屏，新增 T165 實機渲染回歸自檢（直接驗證 BS31-017）。",
    "【預設啟用「🧱 直覺砌句」全覆蓋工作台】整合全 14 種引擎動作與 reveal_deck 多欄位檢索（補齊 公開卡組檢索、🔴 移動魂Core、🔮 借用無色效果、⏭️ 結束戰鬥/攻階/跳回合、✨ 追加煌臨元、💥 立即發動爆裂、⚡ 變換互換、🔀 查看重排卡組），全卡池 469 張卡 / 997 條 AST 零死框。",
    "【卡池即點即揀選卡器（BSCatalogPickerIndex）】選卡器與條件器自動從本卡原文抽取「…」關鍵字置頂，並動態建立全卡池 106 個系統膠囊牆＋468 張卡名搜尋即點選，徹底免手打日文；同步補齊 countBy、ofCard、cardCostMax、cardCostMin、minFamilyColors 最後 5 個欄位斷層。",
    "【並排二選一（CHOOSE）＋ 條件/代價多結果 ＋ 對稱 Core 區域 ＋ 6 類尾句強化 ＋ Schema 28 防降級】「或者（多選一）」採並排雙欄呈現，底部常駐直達銜接列；新建「如果／尾句強化」零垃圾預設，條件視窗頂部設已啟用膠囊逐粒 ✕ 移除與「🧹 清空全部條件」；Core 來源/去向完全對稱；尾句強化擴充至 6 類（含封爆裂 noBurst、不能留場 noLeaveField）並接通 Region 26 執行期；存檔鎖定 schema 28。"
  ]
},
{
  version: "7.4.3.39",
  date: "2026-11-30",
  title: "v7.4.3.39 徹底修復效果編輯器彈窗衝出螢幕／無法點擊 Bug ＋ 近全螢幕大工作台、一鍵收合側欄與大字大按鈕升級",
  highlights: [
    "【根治彈窗衝出螢幕底邊與最底按鈕無法點擊 (Smart Viewport Clamp)】重構 openTokPopover 與下拉選單定位引擎：改以 visualViewport 實測可視範圍，自動比較按鈕上下方空間並優先展開於寬敞一側，同時動態夾緊 maxHeight 確保 100% 落於螢幕安全區內；加入二次量度與視窗縮放即時重定位，並移除開窗位移動畫避免偏移。",
    "【修復彈窗內長按鈕截斷、壓扁與二層子視窗誤關】彈窗標題列改為 sticky 置頂，內層選項改為自動換行、min-height 36px 與 flex-shrink: 0 絕不壓扁；切換分頁或由選項開啟下一層「自訂條件／豁免對象」視窗時自動保位重算，底部「✓ 套用」掣於任何高度螢幕均可順暢點擊。",
    "【升級近全螢幕大工作台 ＋ 一鍵「◧ 收合側欄」】效果編輯器外殼擴大至 width: min(1720px, 99vw) × height: 97dvh，頂部新增「◧ 收合側欄」按鈕可隨時收起左側卡表騰出全寬畫布；同步放大片語膠囊、加減數值掣、操作按鈕與彈窗字級，閱讀與點擊手感大幅提升。",
    "【新增 T159 實機佈局與彈窗防出界自檢（累計 T01–T159）】實機斷言底部錨點防出界、最底選項實際點擊開二層視窗寫回 AST、極矮視窗（500px）夾緊捲動，以及側欄一鍵收合／展開。"
  ]
},
{
  version: "7.4.3.38",
  date: "2026-11-30",
  title: "v7.4.3.38 BS 原生思維升級：新增「🛡️ 尾句強化積木（不可防止／無色）」、行內「＋ 條件時」掛載、全動作不可防止與修復「否則」false 殘留",
  highlights: [
    "【全新 BS 尾句修飾積木 (CTRL:TRAILING_MOD)】完全貼合 BS 卡面由上到下逐句撰寫思維！遇到『自己的計數值在2或以上時，這個「除外效果」不能被對手的效果防止』或『視為無色』時，直接於主動作下方加入「🛡️ 尾句強化」即可，無須再倒轉頭寫兩組『如果／否則』；引擎執行 SEQ 時自動對前段對應動作生效。",
    "【行內前置條件「＋ 條件時」(whenCond) ＋ BS 原生文法】「藉由…使…（代價➔結果）」與各動作積木均支援行內直接掛載「……時」條件（例如『有「イザナギ&イザナミ」在場時』），免除多餘外層「如果」方框；同時統一將字眼改為 BS 卡面原生用語「藉由以下代價，使以下結果發生」與「『這個效果發揮後』」。",
    "【全動作補齊「🛡️ 不可防止」與「除外效果」類別】碎片砌句模式的 MOVE_CARDS（除外／破壞／彈回／手元）與 MOVE_CORES 全面開放行內「不可防止」設定，效果類別補齊「除外效果」，並打通執行期 SET_CARD_STATE 與 MOVE_CARDS(exclude) 的抗性穿透。",
    "【原文搵積木支援尾句自動配對 ＋ 修復「如果／否則」印出 false Bug】BSPhraseMatcher 新增自動識別「計數≥N時，這個『XX效果』不能被對手效果防止／視為無色」並轉為尾句強化積木；徹底修復開啟「否則」時畫面誤印出 false 字樣的 DOM 漏洞，並新增 T158 端對端自檢（累計 T01–T158）。"
  ]
},
{
  version: "7.4.3.37",
  date: "2026-11-30",
  title: "v7.4.3.37 徹底修復「或者」及所有分支容器（如果／只要就／重複／界放）零垃圾預設與每個選項獨立「＋／🔄／✕」自由拼砌",
  highlights: [
    "【「或者」不再強塞抽牌／計數垃圾，亦移除英文 (OR)】新增「⚖️ 或者（多選一）」時直接建立兩個乾淨空白插槽（選項 1／選項 2），每個選項內皆有「＋ 點此自己揀要做乜嘢效果」與頂部「＋ 加入效果」按鈕，完全由你自行選擇。",
    "【修復所有分支容器子步驟缺少操作按鈕】統一升級「或者」、「如果（含＋添加『否則』）」、「只要…就…」、「這個效果發揮後」、「重複執行」、「界放」與「參數改寫」全部子插槽：每一條子步驟均具備「🔄 一鍵換其他效果」、「＋ 後面追加」、「▲▼ 排序」與「✕ 移除」。",
    "【修復刪清子選項導致選項消失的底層序列化漏洞】空分支改以合法空序列（SEQ: []）保存，清空選項 2 後插槽仍保留為空白可再選，不再整條消失，且對戰實機自動略過未填寫的空選項。",
    "【新增 T157 實機點擊自檢（累計 T01–T157）】完整驗證新增「或者」零垃圾、選項 2 自由選效果、「🔄」替換與「✕」刪清保留插槽。"
  ]
},
{
  version: "7.4.3.36",
  date: "2026-11-30",
  title: "v7.4.3.36 徹底修復 Core 移動來源鎖死／目標無法選指定卡名（如「黃泉」/「神產」）× 重疲勞不可防止與效果召喚條件",
  highlights: [
    "【修復 Core 移動來源 (from) 鎖死與去向 (to) 無法指定卡牌】來源與去向改為統一自由選單：任何時候點擊都可一鍵切換「空間／這張卡／自己或對手預備區・廢棄區・生命值」或「指定場上／創界神卡牌（可設卡名如『黃泉/神產』、系統、顏色）」；絕不再鎖死於創界神查詢。",
    "【補齊自然中文顯示與篩選資訊】Core 移動與預覽改以完整查詢摘要顯示（直接列出「黃泉/神產」等卡名與系統，不再吞字）。",
    "【升級回復／疲勞／重疲勞 (SET_CARD_STATE) 引擎與介面】支援直選「對手 Spirit / Ultimate / 創界神Nexus」與 inline「− / +」張數掣，新增「🛡️ 不可防止設定（含條件式如自身 Core ≥ 3 時不能被對手效果防止）」及「✨ 以效果進行了召喚時 (summonedByEffect)」條件判定。",
    "【新增 T156 端對端自檢（累計 T01–T156）】完整驗證從空間移 Core 至「黃泉/神產」、來源由創界神切回空間、以效果召喚條件與 Core ≥ 3 無視抗性重疲勞。"
  ]
},
{
  version: "7.4.3.35",
  date: "2026-11-30",
  title: "v7.4.3.35 根治編輯器 5 項按鈕按不到／選單裁切／假預設 Bug ＋ T155 實機點擊自檢",
  highlights: [
    "【修復 el() 布林屬性漏洞（disabled='false' 永鎖按鈕）】改為直接設定原生 DOM 布林屬性（disabled/checked/selected/readOnly），徹底修復「✓ 確認加入此句至上方效果」放入零件後仍永久禁用的嚴重 Bug。",
    "【修復「❓ 添加發動條件」函式拼寫錯誤】將兩處誤寫的 openQuickConditionPopover 修正為 openQuickCondPopover，點擊前面「＋ ➔ 添加發動條件」即正常彈出 6 分頁條件視窗。",
    "【修復下拉選單被外框裁切與全域 pointerdown 搶先關閉彈窗】toggleBseeDropdown 改以 position: fixed 視窗邊界夾緊定位（徹底不受 .bsee-main overflow:hidden 裁切），並將所有新版片語按鈕 class（.bspb-plus-btn/.bspb-chip/.bspb-prefix-pill-btn/.bspb-step-val/.bspb-act-btn）補入全域 pointerdown 白名單。",
    "【修復「🧩 積木」模式空白效果仍顯示假「自己計數區 +1」】新增淨『召喚時』(script: null) 時於積木模式改顯乾淨空白提示，並新增 T155 實機模擬點擊全流程自檢（累計 T01–T155）。"
  ]
},
{
  version: "7.4.3.34",
  date: "2026-11-30",
  title: "v7.4.3.34 全中文新增效果（全面移除「光環」詞彙）× 淨時機空白建立與前後「＋」自由加減 × 每步可編輯與刪清歸零",
  highlights: [
    "【新增效果與編輯器 100% 全中文並全面移除「光環」詞彙】移除所有英文代碼顯示（TRIGGERED／CONTINUOUS 等）並將編輯器內全部「光環」改為官方正名「常時效果／持續效果／期間效果」；「＋ 新增效果」直接選擇純中文時機（召喚時、攻擊時、配置時、煌臨時、顯現時、轉醒時、防禦時、破壞時、閃光時機、主要階段、爆裂發動時、常時效果、離場替換、攔截無效等）。",
    "【點選『召喚時』＝真正淨『召喚時』】不再強塞預設 Lv1+、不再強塞「自己計數區 +1」、不再預設抌大型「自由組句槽」框架；畫面簡潔呈現「[＋] [『召喚時』] [＋]」。",
    "【前面「＋」自由添加前置／後面「＋」自由添加效果】前面「＋」自由決定是否添加等級(Lv)、發動條件、情況/回合/階段限制或任何自定義前置文字（每粒皆可點擊修改或按 ✕ 移除）；後面「＋」任選任何中文效果動作、流程分支或自定義文字。",
    "【全部步驟可編輯、內建「− / +」加減掣與隨時「✕」刪清歸零】計數值／張數／Core 全部補齊即場「− / +」按鈕，並允許刪除最後一步歸零；新增 T154 沙盒自檢（累計 T01–T154）。"
  ]
},
{
  version: "7.4.3.33",
  date: "2026-11-30",
  title: "v7.4.3.33 根治自檢卡死與 5 項缺陷 × 重構「自由組句槽＋6 類逐粒積木零件盤」× 補齊「或者」與原文搵積木預設展開",
  highlights: [
    "【根治瀏覽器自檢卡死與參數錯位】修復 MOVE_CARDS 誤清 window.__bsBypassPlayPayment、補齊兩處 ALLOWED_CTRL 加入 PARAM_OVERRIDE/DERIVED_BARRIER 與 validate() 遞迴、修正 makeTestCard 及 T146/T147/T148/T149/T152 參數錯位，並於 runBrowserSelfTestSuite 加入完整 try/finally、即時進度顯示與單項 4 秒超時熔斷。",
    "【重構「🧱 碎片砌句」為真正自由逐粒拼裝】取代原本硬寫套裝按鈕，改為「空白自由組句槽 ＋ 6 類完整積木零件盤（銜接／對象／篩選參照／動作／強制期限／變數改寫）」：逐粒點擊拼入句槽、單粒可按 ✕ 拔除、即時高亮下一步推薦分類並翻譯自然中文後一鍵加入效果。",
    "【補齊「或者（二選一 CHOOSE）」與修正語句顯示】新增「⚖️ 或者（多選一）」積木與原文「或者／或是」拆解、支援無限新增／刪除選項；修正 MOVE_CORES from.card === '$self' 誤顯為「來源」改為「這張卡」，以及消除「放置在至手元區」語病。",
    "【切入 🧱 碎片砌句預設展開「✨ 原文搵積木」與新增 T153】進入碎片砌句模式時頂部直接展開原文輸入欄與範例 1／範例 2 快捷鈕，並新增 T153 全面驗證（累計 153 項沙盒自檢：T01–T153）。"
  ]
},
{
  version: "7.4.3.32",
  date: "2026-11-30",
  title: "v7.4.3.32 頂部原文輸入➔智能積木配對推薦器（Phase 10–11）× 全鏈路端對端自檢封版（T01–T152）",
  highlights: [
    "【Phase 10.1 純前端 BS 卡文斷句與同義詞檢索引擎（BSPhraseMatcher）】支援中／日文卡文自動斷句與觸發時機偵測，精準對應手元放置、破壞、彈回、抽牌、公開檢索、計數、Core 移動、回復／疲勞、這個效果發揮後（DERIVED_BARRIER）、創界神移 Core ➔ 動態同 Cost 封鎖（lockCardUseByZoneProp），並嚴格遵循官方同時處理規則自動融合「支付 N Cost 將寫有的『X』變更為『Y』」為單一 PARAM_OVERRIDE 積木。",
    "【Phase 10.2 編輯器頂部可折疊「✨ 原文搵積木」智能工作列】支援一鍵帶入目前卡牌原文與快速測試範例，即時輸出 🟢 高信心／🟡 相似候選（點擊即時切換 Top 3 候選積木）／🔴 未支援片段（一鍵轉 MANUAL_REMIND 或送入待補清單）草稿帶，並可一鍵「套用至目前效果（自動切換 🧱 碎片砌句）」、「追加為新觸發效果」或「＋ 單句插入」。",
    "【Phase 11 安全護欄強化與端對端回歸封版】更新 #region 26 needsGranHeal 同步放行自訂 lockCardUseByZoneProp 動態封鎖卡；新增 T151（原文智能拆解＋三色信心驗證）與 T152（原文➔Matcher➔碎片調整➔AST➔規則引擎實戰執行＋Firestore 零嵌套陣列端對端測試），全系統達 152 項自動化沙盒自檢（T01–T152）。"
  ]
},
{
  version: "7.4.3.31",
  date: "2026-11-30",
  title: "v7.4.3.31 碎片化語意積木畫布（Phase 8–9）：動態區域屬性封鎖 × 前置參數改寫 #A × 6色語意片語砌句模式",
  highlights: [
    "【Phase 8.1 廣義化動態區域屬性封鎖（lockCardUseByZoneProp）】BSComputedState 新增即時動態計算之區域屬性封鎖（支援手元區／廢棄區／場上等與 Cost／屬性／系統動態比對，戰鬥中途增減手元即時生效），完整接線至 Magic、手牌加速與出牌攔截並 100% 向下相容舊鍵 lockEnemyOpenhandCosts。",
    "【Phase 8.2 前置參數改寫控制節點（PARAM_OVERRIDE）與不可減輕固定 Cost 支付】引擎新增 PARAM_OVERRIDE（如「只要支付 7 Cost，寫有的『1張』變更為『10張』」於主動作執行前先決定 #A 並一次性同時結算）與 MOVE_CORES 固定費用支付（優先預備區、不足扣場上並依官方規則消滅判定）；resolveDynamicCount 與 evalExpr 同步支援 countParam 與 param()。",
    "【Phase 9 全新「🧱 碎片砌句」模式與雙向無損轉譯（BSPhraseBridge）】效果編輯器新增第三模式「🧱 碎片砌句」（與「🧩 積木」「⚙️ 專家」即時雙向無損同步同一份 AST），以 6 類詞性色塊（橙銜接、藍對象、青動態參照、綠動作、紫強制/期限、金變數 #A）呈現自然語句、支援單擊同詞性替換（Tap-to-Swap）及數值粒一鍵標記 #A 掛接前置改寫。",
    "【新增 T148–T150 自動化沙盒自檢】實機驗證手元放置＋派生界線＋綠創界神移Core動態同Cost封鎖（T148）、支付7Cost一次改寫10張同時離場（T149）與 6 色片語雙向 100% 無損往返（T150），累計 150 項自動化自檢。"
  ]
},
{
  version: "7.4.3.30",
  date: "2026-11-30",
  title: "v7.4.3.30 積木編輯器實戰三大補完：磨牌/公開來源卡種限定 × 至少N張(minCount) × 藉此送至廢棄區條件(trashedAnyMatch)",
  highlights: [
    "【1. 磨牌／公開觸發來源卡種限定（milledByType / revealedByType）】於 #region 26 引擎與 #region 29 積木標頭彈窗補齊「來源卡種」複選（創界神 / Spirit / Ultimate / Nexus / Brave / Magic），嚴格遵守官方創界神隔離規則（創界神 god 不與一般 Nexus 混淆），解決同名不同卡種（如『ヘルメス』創界神 vs Spirit）誤觸發問題，同時補齊公開觸發的卡名與卡種比對。",
    "【2. 最少須滿足張數（minCount）引擎強制檢核與積木顯示】MOVE_CARDS 與選卡器全面執行 minCount 下限判定（例：BS69-084「捨棄自己全部手牌(至少1張或以上)」，0 張手牌即判代價失敗）；張數彈窗與 Target Builder 同步開放 minCount 輸入，積木膠囊即時顯示為「全部 (至少1張)」。",
    "【3. 藉此送至廢棄區／移動卡牌條件（trashedAnyMatch / discardedAnyMatch / movedAnyMatch）】引擎於整條效果 ctx 跨步累計所有捨棄／磨牌／破壞至廢棄區卡牌（即使中間隔了抽牌步驟仍可精準檢核）；「⤵ 後置」插槽新增一鍵快捷按鈕，Condition Builder 開啟時自動跳轉至已設定條件所屬分頁，並補齊中文摘要徹底消滅「❓ 自訂條件」。",
    "【修復 T146 字串換行語法並新增 T147 自動化自檢】修復 v7.4.3.29 中 T146 測試資料未轉義換行，並新增 T147 端到端實測 BS69-084 三大機制與積木無損序列化（累積 147 項自檢：T01–T147）。"
  ]
},
{
  version: "7.4.3.29",
  date: "2026-11-29",
  title: "v7.4.3.29 新增「🖐️ 完全手動模式」一鍵切換（純實體桌遊沙盒：零付費擺卡、零自動效果與神託加Core、純手動旋轉）",
  highlights: [
    "【頂部一鍵切換「🖐️ 完全手動: OFF / ON」】預設 OFF 不影響全自動引擎，開關狀態自動記憶於瀏覽器；開啟後即時清場並切換為純實體桌遊沙盒模式。",
    "【擺卡上場／創界神／幻境／合體完全免付費】停用出牌支付確認窗、幻境費用窗、合體扣費窗與煌臨魂Core付費攔截，拖入創界神區亦直接配置免確認，0 預備區 Core 亦可自由擺放任何卡牌。",
    "【停用所有自動效果與創界神神託自動加 Core】全面旁路 BSGameBus（前後觸發／待機佇列）、神託翻牌彈窗、場上召喚自動加創界神 Core、契約域自動加 Count、爆裂發光提醒、契約魂狀態離場彈窗與常時／臨時 AST 修正；手動加減 Core、空間藍 Core 拖曳、魂 Core、翻譯與線上同步全面保留。",
    "【純手動旋轉、階段與潔淨桌面 ＋ T146 自檢】場上單擊左右側純粹做 0°⇄90°⇄180° 旋轉（不開戰鬥條、不觸發攻擊／防禦效果），階段切換與結束回合不跑自動抽牌／加Core流程，並隱藏全部自動發動懸停按鈕與減輕費用徽章；新增 T146 自動化自檢（累積 146 項）。"
  ]
},
{
  version: "7.4.3.28",
  date: "2026-11-28",
  title: "v7.4.3.28 單一全覆蓋無代碼積木工作台 × 官方綜合規則基建全補齊 × 桌面極致精簡介面（Phase 1–5 結案）",
  highlights: [
    "【Phase 1 官方規則引擎基建 100% 對齊】補齊 21 種實戰 Modifier（MODIFIER_CATALOG 達 107 項，含【超重裝甲：可變】armorFromSelfColors 與 symbolColor）、新增 CTRL:DERIVED_BARRIER（「這個效果發揮後」強制派生清倉＋Ver. 17.0 待機離場）、實作四層官方同時觸發優先度（priority: 'immediate'）與跨回合期限（scope: 'until_next_own_end' / 'permanent'），並全面擴充 evalCondition（allOf/anyOf/not 通用布林＋49 條件）與 evalQuery（59 目標篩選鍵）。",
    "【Phase 2 全覆蓋無代碼積木工作台（零跳專家模式）】補齊全部 14 種 Op（含 INVOKE_CARD_EFFECT、ATTACH_CARD、ACTIVATE_BURST、CONTROL_FLOW_PHASE、REORDER_CARDS、MOVE_SOUL_CORE、CHANGE_SWAP）、新增 ADVENT_RULE（契約煌臨／顯現）與 MIRAGE_RULE（幻境設置）專屬規則積木卡、完整開放效果標頭層級膠囊與 MOVE_CARDS (reveal_deck) 多槽位挑選（pickSlots）。",
    "【Phase 3 前後插槽 × 5 分頁篩選 × 6 分類條件 × 無代碼公式拼砌器】每個積木步驟新增「⤴ 前置 / ⤵ 後置」插槽支援就地包入 IF / PAY_THEN / DERIVED_BARRIER / 上步結果分支；全 7 個嵌套容器支援「＋ 追加步驟」自動轉 SEQ；新增 5 分頁 Target Builder、6 分類 AND/OR/NOT Condition Builder 及支援中文即時預覽的無代碼公式積木拼砌器（evalExpr 補齊 38 項環境函數）。",
    "【Phase 4 桌面大螢幕黑曜鎏金極致精簡介面】頂部 bsee-head 收斂為「卡牌＋驗證徽章」＋「🧰 工具箱 ▾」＋「關閉 ✕」；bsee-toolbar 合併為「＋ 新增效果 ▾」並將 34 項超長模板升級為可搜尋 6 分類範本庫彈窗；消除三重重複流程圖（單行索引列＋可選總覽流程圖）；卡片底部精簡為 6 粒高泛用積木並支援 SEQ 拖曳把手重排／上下快移；左側邊欄改為預設收合手風琴大幅擴展原文對照區。",
    "【Phase 5 全量無損回歸與 145 項自動化自檢】修復 needsGranHeal 誤覆寫與 renderPendingHandPickModal 單機 ui:afterUpdate 漏掛；全 447 張卡 / 969 條實戰 AST / 1,990 節點 / 54 條公式達成 100% 無損序列化與 0 驗證錯誤，#region 28 自動化沙盒自檢擴充至 T01–T145（145 項）。"
  ]
},
{
  version: "7.4.3.27",
  date: "2026-11-28",
  title: "v7.4.3.27 拆分式「不可防止」積木（含條件與效果類別）× 常駐免疫豁免編輯器（BSC47-003）",
  highlights: [
    "【拆分式動作級「不可防止」規則（unpreventableRule）】任何動作積木（破壞／重疲勞／彈回／移Core／狀態變更等）皆可直接點擊「＋ 不可防止」，拆分為可獨立點選的［條件（如自身Core≥3）］＋［效果類別（疲労効果／BP破壞效果／全部效果等）］＋［不可防止模式（無視一切防禦／除豁免來源外不可防止）］，完美支援 BSC47-003 神産ノ獣オオヤビコ 等條件貫穿效果。",
    "【常駐／光環「不受效果影響」豁免編輯器（immunityRule）】新增結構化 immunityRule，支援「無視一切對手效果」、「除指定豁免外全免疫（可按 ＋ 動態添加 Magic／Spirit／創界神／顏色／BP破壞／疲勞效果等豁免）」與「僅免疫指定來源」，同時整合至快速積木與專家表單。",
    "【執行期全動作貫穿與疲勞抗性補齊】SET_CARD_STATE（疲勞／重疲勞）、MOVE_CARDS、MOVE_CORES 與 isCardProtectedFromSourceEffect 全面接通 immunityRule 與 unpreventableRule，並新增 T123 自動化自檢驗證。"
  ]
},
{
  version: "7.4.3.26",
  date: "2026-11-27",
  title: "v7.4.3.26 還原原版戰場格紋質感 × 全站40+視窗與按鈕徹底統一 × 發動卡縮圖 × 選卡放大翻譯掣",
  highlights: [
    "【還原原版高質感戰場格紋】移除 #region 4d 誤覆蓋的 .playmat-panel 背景，完整恢復原本 45°/-45° 交錯編織斜紋桌面質感。",
    "【真正全站統一（CSS 最高層級覆蓋）】將「高級半透明 × 左右開放設計」與統一按鈕系統移至 <body> 尾端（#region 30），徹底覆蓋先前被較後 <style> 蓋掉的支付費用確認、神託視窗（.god-oracle-window）、公開選卡托盤（#bs5-tray）、手牌選卡彈窗、卡組庫、對局確認彈窗與所有輔助視窗，按鈕形狀與配色完全一致。",
    "【效果發動最左側迷你卡縮圖】待機效果佇列（promptStandbyQueue）、效果確認（askOptionalNodeConfirm）與攔截／替換確認（askHookConfirm）最左方新增 34×48px 迷你卡面縮圖（非公開對手卡則顯示卡背），點擊縮圖即可放大檢視翻譯且不誤觸發動。",
    "【選卡介面獨立「🔍 譯」放大翻譯按鈕】於所有選卡／公開卡組／神託／排卡組順序／手元選卡卡片右上角加入獨立「🔍 譯」按鈕（即使非對象灰階卡亦可點擊檢視），並將翻譯側欄 z-index 提升至最頂層，確保任何選卡介面都可隨時放大看卡與查翻譯。"
  ]
},
{
  version: "7.4.3.25",
  date: "2026-11-27",
  title: "v7.4.3.25 主介面一鍵抓異常 × 全站統一左右開放半透明設計 × 觸感點擊動效 × 積木編輯器快捷列",
  highlights: [
    "【主介面獨立「📸 抓異常」快捷掣】於主戰場頂部控制列新增獨立按鈕，實戰遇到效果無觸發或異常時無需層層點選，一鍵直開回報中心並自動展開「現場抓取戰場異常抽屜」聚焦輸入框。",
    "【全站統一高級半透明 × 左右開放設計】將回報中心、可視化效果編輯器、卡池、組牌器、卡組庫、對局確認視窗與待機／鏡像 HUD 統一為「左右開放漸層消隱＋上下鎏金細線」半透明磨砂玻璃架構，並統一全站按鈕圓角、邊框、字重與色彩階層，徹底告別雜亂多風格按鈕。",
    "【點擊觸感回饋與介面動畫銜接】新增全站輕量鎏金點擊波紋回饋與按壓回彈手感，搭配視窗／抽屜／積木展開的順滑過渡動畫（完整支援 prefers-reduced-motion）。",
    "【效果編輯器「砌積木」快捷升級】快速積木模式每張效果卡底部新增「🧱 快捷積木條」（破壊／抽牌／彈回手元／移Core計數／界放追加／封鎖光環／條件IF／代價觸發，一鍵即時拼入流程並附鎖扣連接線），同時於積木庫補齊手元同費封鎖（lockEnemyOpenhandCosts）、禁手牌（noHandUse）與手元回卡組底積木。"
  ]
},
{
  version: "7.4.3.24",
  date: "2026-11-27",
  title: "v7.4.3.24 黑曜鎏金視覺翻新：自動驗證回報中心 × 對戰介面質感升級",
  highlights: [
    "【自動驗證與異常回報中心全面美化】重塑為黑曜石與拉絲古金質感面板，新增「內嵌式快速抓取戰場異常抽屜」（取代原本彈出式 prompt，支援一鍵選擇異常分類、填寫卡號與現象，並直接匯出含完整 reproSeed 快照的 .json）；分類篩選改為連貫分段頁籤，異常卡片加入語意色左側飾條、雙欄期望／實際對照與單筆 .json 快速匯出。",
    "【對戰介面視覺層次與操作手感升級】優化頂部控制列磨砂玻璃景深與古金邊線一致性，強化回合輪替戰場光暈、計數／生命／預備／創界神／手元區的微立體質感，以及待機佇列與對手鏡像 HUD 的文字清晰度與按壓回饋。",
    "【無障礙與動效節制】全面使用明確屬性過渡、等寬數字對齊（tabular-nums）與 prefers-reduced-motion 支援，零更動現有規則引擎與手牌隱私保護。"
  ]
},
{
  version: "7.4.3.23",
  date: "2026-11-27",
  title: "v7.4.3.23 界放追加效果編譯修復 × 手元區去向精準判定 × 雲端舊AST自動自癒（BS69-X04）",
  highlights: [
    "【界放（GRAN_RELEASE）追加效果完整保留】修正規則編譯器解析「自己…創界神Nexus上N個Core只要放置在這張Spirit上，…」時截斷後半句追加效果的缺陷，改為原生輸出 OP:GRAN_RELEASE 並自動編譯 then 追加動作（如 BS69-X04 戰鬥期間封鎖對手使用與手元區同 Cost 卡牌）。",
    "【全域玩家封鎖旗標編譯修正】compileSingleSentenceToAst 新增辨識 lockEnemyOpenhandCosts（不可使用與對手手元區相同 Cost 卡牌）與 noHandUse（不可使用手牌中的卡牌），並對全域玩家限制省略 targetQuery，避免誤綁 $self 導致實戰無法觸發。",
    "【手元區來源／去向防混淆與雲端舊AST自癒】parseTargetQueryFromClause 先剝離去向動詞再判來源區域（支援「手元區1張」與「放置往手元區」），修正「對手手元區1張卡牌可以返回卡組最下方」被誤判為回手元區的問題；getEffectsForCard 對未手動編輯（!customEdited）的舊雲端 AST 自動自癒重編，並新增 T122 自動化自檢。"
  ]
},
{
  version: "7.4.3.22",
  date: "2026-11-27",
  title: "v7.4.3.22 手牌選卡與條件召喚隱私全面強化（視角自動隱藏 × 零張數外洩 × 攔截/待機列遮罩）",
  highlights: [
    "【本機與連線手牌選卡視角隔離】新增統一的 HUD 隱私控制器（activeBs5HudSession + syncBs5HudPrivacyForCurrentView）：凡涉及手牌或覆蓋爆裂的選卡（promptCardPicker）、手牌條件召喚／使用、效果確認（askOptionalNodeConfirm）、攔截／替換確認（askHookConfirm）、分支選擇（CHOOSE）與待機佇列（promptStandbyQueue），只要目前視角非該卡牌持有者（含切換 P1／P2 座位或觀戰模式），系統自動隱藏 #bs5-standby-hud 並切換為唯讀隱私提示，切回持有者視角立即無縫恢復。",
    "【杜絕鏡像外洩符合條件手牌張數】強化 publishBs5LiveHud 與 renderBs5OpponentMirrorHud：對手檢視手牌／覆蓋區選卡時不再於鏡像托盤顯示任何卡背方塊（cards 清空且標題改為中性狀態），避免透過可選張數反推對手手牌內容。",
    "【手牌待機佇列與離線手牌彈窗防漏】promptStandbyQueue 針對非本機視角的手牌／覆蓋爆裂觸發列自動遮蔽卡名與效果文字並鎖定點擊；修正 renderPendingHandPickModal 在離線或觀戰時仍向對手顯示手牌的問題，並新增 T121 手牌隱私自動化自檢。"
  ]
},
{
  version: "7.4.3.21",
  date: "2026-11-27",
  title: "v7.4.3.21 手牌隱私遮蔽修復 × 破壞事件嚴格過濾 × 多主動效果創界神獨立按鈕",
  highlights: [
    "【手牌與覆蓋區隱私保護】publishBs5LiveHud 與對手鏡像 HUD 自動遮蔽手牌選卡、手牌待機觸發與覆蓋爆裂確認的卡面、卡號與效果文字，杜絕透過鏡像偷看對手手牌。",
    "【修正 AFTER_ENEMY_DESTROYED 誤觸發】破壞地卡（Nexus）不再觸發「對手 Spirit 被破壞時」；補傳破壞者 actorOwner 並嚴格執行來源卡名過濾（修正 CB28-X01 ゴジラウルティマ<S.P> 被非ゴジラ或地卡破壞誤觸發）。",
    "【多主動效果創界神獨立按鈕】新增 getCardGodActiveFlashEffects / activateCardSpecificGodEffect，讓擁有多個主動效果的創界神（如 BSC44-CX01 契約神ククルカン、BS59-X09 創界神クロノス、BS70-CP01）各自顯示獨立按鈕直接發動。"
  ]
},
{
  version: "7.4.3.20",
  date: "2026-11-27",
  title: "v7.4.3.20 Phase 5 網頁內建全自動化驗證與異常回報中心框架（BSAutoVerifyHub）",
  highlights: [
    "【新增 window.BSAutoVerifyHub 可插拔驗證底座】預留 Phase 1（語意審計）、Phase 2（單卡自動搭台）、Phase 3（Ver.17.0 官方規則不變量裁判）、Phase 4（雙 AI 實戰對局）四層引擎插槽，支援統一調度與例外捕捉。",
    "【統一 5 大異常分類與零 Base64 重現場景匯出】自動歸類 NEVER_TRIGGERED / EFFECT_MISMATCH / RULE_VIOLATION / UI_OR_FLOW_HANG / UNSUPPORTED_MECHANIC，附帶精簡戰場 reproSeed，支援一鍵匯出純文字 JSON／Markdown 或現場抓取戰場異常快照。"
  ]
},
{
  version: "7.4.3.19",
  date: "2026-11-27",
  title: "v7.4.3.19 核心引擎徹底重構 × 待機佇列優先級鎖定 × 抗性貫穿修正 × 17 項 AST 缺口全補齊",
  highlights: [
    "【待機佇列優先順序鎖定與權限防誤點】BSGameBus.promptStandbyQueue 嚴格鎖定「立即 > 回合玩家 > 非回合玩家」結算順序，低優先級列鎖定不可搶先點選並標示所屬玩家標籤；同步補傳 sourceEffect 與 isBurstEffect 修正爆裂免疫漏判。",
    "【抗性、貫穿與常駐光環修正】修復 bpDelta 無 targetQuery 時外洩至全體友軍的 Bug；修正 isCardProtectedFromSourceEffect 支援 unpreventable／ignoreWhiteProtection 貫穿及全部卡牌類型免疫（immuneToOpponentTypes）；heavyArmor 英文色名自動正規化。",
    "【Ver.17.0 離場待機狀態與 17 項 AST 缺口全線打通】補齊 PHASE_OWN_CORE_START、didAction（MOVE_CORES saveAs）、minOwnFieldCount、vanishedTarget、hasAdventSourceColor、noDiscardAtCount、symbolDeltaPerQuery、redirectEnemyCoreGainToSelf、lvCostDelta、openhandProtected、openhandReduction、maxOppDeckMillPerTurn、magicTaxLifeToReserve、cannotSwapByOwnEffect、highestBP 等全部引擎支援並同步至視覺化效果編輯器。"
  ]
},
{
  version: "7.4.3.18",
  date: "2026-11-27",
  title: "v7.4.3.18 紅契約（相棒竜グロウ）全副 21 張精修 × maxOppCount × immuneToOppSpirit × 效果編輯器同步（T118–T120）",
  highlights: [
    "【新增 evalCondition：maxOppCount 與來源免疫：immuneToOppSpirit】支援 BS60-074 溶岩海のエデラ砦（對手計數值≤4期間不受對手效果影響）與 BS61-007 スティール・ハープン・トプス（OC中疲勞炎契約Spirit不受對手Spirit/Nexus效果影響），並雙向同步至視覺化效果編輯器。",
    "【紅契約全副 21 張黃金 AST v28 補丁】補齊 BS52-TX01(B) 根幻回帰與原本Cost5+標誌、BS52-TX01(A) 原本Cost5+純紅限制、BS60-074 對手C≤4免疫、BS61-007 OC中Spirit/Nexus雙免疫、BS61-CP04 幻境補標 isMirage:true、BS63-CP04 超契約煌臨規則、BSC45-087 對手回合扣血事件與 BSC45-XV01 龍星皇離場手牌1Cost召喚＋不結束攻階。"
  ]
},
{
  version: "7.4.3.17",
  date: "2026-11-27",
  title: "v7.4.3.17 氣兵全副 23 張精修 × allTrashFamilies 與 minOwnSymbolColors 條件引擎 × 效果編輯器同步（T115–T117）",
  highlights: [
    "【新增 evalCondition：allTrashFamilies 與 minOwnSymbolColors】支援 BS73-054(B) 氣兵墓場（己方廢棄區全部卡皆屬指定系統時開啟對手攻階稅）與 BS73-AX03 天魔王 -氣ノ型-【六天連鎖：標誌2色】（場上存在2色以上標誌時攻擊中動器/氣兵追加白標誌），並雙向同步至視覺化效果編輯器。",
    "【氣兵全副 23 張黃金 AST v28 補丁】補齊 BS73-054(B) 攻階稅、BS73-068(B) 動器/氣兵攻擊中不可結束攻階、BS73-071(A) 手牌≤5 免疫、BS73-079/082/BS74-039/BS73-032 契約神ヤマトタケル磨牌自觸發（ON_MILLED_FROM_DECK）、BS73-AX03 動器/氣兵 Cost6+ 攻防時手牌 1 Cost 召喚與六天連鎖、BS74-065 破壞時回底加 Core、BS74-085 原本 Cost 合計至 9 (ignoreBraveCost)、BS73-036 重裝甲紅/紫/白光環及 BS73-039 低血手牌免費召喚。"
  ]
},
{
  version: "7.4.3.16",
  date: "2026-11-27",
  title: "v7.4.3.16 徹底修復 T26（INVOKE_CARD_EFFECT 的 ctx.asColorless 無色效果穿透裝甲）",
  highlights: [
    "【修復 T26：ctx.asColorless 無色效果穿透顏色裝甲】BS70-CX01 契約技透過 INVOKE_CARD_EFFECT 傳遞 ctx.asColorless: true（而非修改自身場上卡色），isCardProtectedFromSourceEffect 現優先檢查 ctx.asColorless || ctx.colorless || srcEff.colorless，當為無色效果時完全穿透 armorColors（如紫裝甲／超重裝甲）。",
    "【離線回歸強化（T113）】於 T113 同步加入 asColorless: true 穿透測試，確保離線與線上全卡池 114/114 皆可鎖定驗證。"
  ]
},
{
  version: "7.4.3.15",
  date: "2026-11-27",
  title: "v7.4.3.15 修復全卡池自檢 T18 與 T26（無色效果穿透裝甲＋審判封煌臨條件對齊）",
  highlights: [
    "【修復 T26：無色效果 (colorless) 穿透顏色裝甲】修正 isCardProtectedFromSourceEffect 檢查 armorColors 時誤讀靜態原卡屬性 (srcCat.attribute) 而繞過 BSComputedState 動態無色化的漏洞；改為讀取 BSComputedState.getEffectiveCard(srcCard).colors（無色時為 []），確保 BS70-CX01 等無色效果必定穿透紫／紅等顏色裝甲。",
    "【修復 T18：BS67-073 封煌臨「有審判 Spirit」條件對齊】因審判精修補丁已為 BS67-073 黄昏のレクリス 補齊官方『自己有系統：「審判」的 Spirit 期間』條件，T18 測試同步於 p2 場上配置審判 Spirit 並驗證有／無審判 Spirit 時的正確切換。"
  ]
},
{
  version: "7.4.3.14",
  date: "2026-11-26",
  title: "v7.4.3.14 鉄騎皇全副 17 張精修 × 因效果疲勞/回復派生閉環 × 超重裝甲:∞ × 效果編輯器同步（T112–T114）",
  highlights: [
    "【修復 SET_CARD_STATE 疲勞／回復派生與 exhaustedBySelfEffect 閘門】修正 AST 執行 exhaust / heavy_exhaust / refresh 時未觸發 AFTER_CARD_EXHAUSTED / AFTER_CARD_REFRESHED 的底層缺陷，並帶入 byEffect / byOwner / sourceCardId，確保「因自己效果疲勞時」不會被普通攻擊疲勞誤觸發。",
    "【新增 armorFromOppSymbols（【超重裝甲：∞】）與統一裝甲顏色抗性】BSComputedState 動態讀取對手場上標誌色並寫入 armorColors，並於 isCardProtectedFromSourceEffect 統一攔截對應顏色的對手 Spirit/Brave/Ultimate/Nexus/Magic 破壞與彈回。",
    "【效果編輯器全欄位同步】TRIGGERED 旗標區新增 exhaustedBySelfEffect（僅限因自己效果疲勞時觸發）；MODIFIER_CATALOG 新增 armorFromOppSymbols（超重裝甲：∞）。",
    "【鉄騎皇全副 17 張黃金 AST v28 補丁】修正 BS75-X09 打斷 Magic 誤設為煌臨、BS75-080 幻境設置中召喚騎士契約與公開免費設幻境、BS75-038 超重裝甲:∞、BS75-027 Lv2 Flash 移 Core 代價、BS75-X07 爆裂封鎖與回復追加綠標誌、BS75-034/032/031/029/032/066 疲勞派生效果及 BS75-075 公開加入手牌。"
  ]
},
{
  version: "7.4.3.13",
  date: "2026-11-26",
  title: "v7.4.3.13 超神光龍全副 20 張精修 × noHandUse 手牌封鎖 × Nexus/爆裂抗性 × 原本Cost過濾（T109–T111）",
  highlights: [
    "【新增 noHandUse（不可使用手牌中的卡牌）與全域膠囊】支援 BS47-074 鋼星騎スコルリッター 【星読】加入光導後於戰鬥期間封鎖對手使用任何手牌（包含召喚、Magic 與手牌 Flash/加速），並於頂部狀態列顯示提示及隨戰鬥結束自動解除。",
    "【新增 immuneToOppNexus 與 immuneToOppBurst（不受對手 Nexus／爆裂效果影響）】支援 BS47-056 光星姫ヴァージニア Lv2–3 保護己方全部「光導」Spirit 不受對手創界神／地卡／爆裂的破壞、彈回與移 Core 影響，並將上述 3 項機制同步開放於視覺化效果編輯器。",
    "【修復 AFTER_ENEMY_DESTROYED 來源卡與原本 Cost 檢核 (allyMinBaseCost)】修正 PX20-01 永遠のキズナ 馬神 弾 觸發時誤以被破壞方代替破壞方檢查系統的漏洞，並支援 allyMinBaseCost（精準區分「原本是 Cost 6 或以上」與合體後 Cost）。",
    "【超神光龍全副 20 張黃金 AST v28 補丁】補齊 BS47-042（Lv2–3 重裝甲：紅/紫/綠）、BS51-10THX04（超煌臨補標 requireAdvent:true 與固定拔 2 血）、BSC49-CP03 創界神ダン（神託回收＋神技4移Core＋不可結束攻階＋手牌≤6免疫）、BSC49-CP02（契約技3限定主要階段）、PX20-01（神域原本Cost6+＋Lv2六色神標誌）、BS47-027（光導Core底線1）、BS47-056（Nexus/爆裂免疫）、BS50-085（禁止於主要階段使用）與 BS47-074（手牌封鎖）。"
  ]
},
{
  version: "7.4.3.12",
  date: "2026-11-26",
  title: "v7.4.3.12 審判全副 18 張精修 × targetQuery.attacking 僅攻擊中篩選 × 效果編輯器同步（T106–T108）",
  highlights: [
    "【BSComputedState 與效果編輯器新增 targetQuery.attacking（僅攻擊中目標）】支援 BS67-069 審判銃ジャッジメントデイ 【合體中】『自己的攻擊階段』僅令「攻擊中」的己方「審判」Spirit 視為最高 Lv，非攻擊中戰魂不再誤享最高 Lv，並同步開放於視覺化效果編輯器。",
    "【審判全副 18 張黃金 AST v28 補丁】補齊 BS68-X09 フェイタル・ジャッジメント（主要階段手牌捨棄 7 張不同卡名審判免費召喚）、BS63-X09 ザ・ジャッジメント（己方生命值削減時手牌全減輕召喚＋補1血）、BS64-047 ジャッジフィンクス（對手攻階手牌 fromHandFlash 召喚）、BS67-079 デッドフレイム（幻境 isMirage:true 鎖定不可結束攻階）、BS67-073 黄昏のレクリス（補上需有審判 Spirit 條件與 Lv2 Core 階段抽 1 替換）、BS68-006 デッド・スタリオン（拆分自身攻擊與 Cost 7+ 審判攻擊雙觸發，避免自身 Cost 4 被 allyMinCost 誤濾）及 BS63-081 審判の日（Lv1–2 六色標誌 addSymbolColors）。",
    "【新增 T106–T108 自動化規則自檢（累計 108 項）】實測驗證手牌扣血觸發＋對手攻階手牌 Flash、幻境限定不可結束攻階＋合體僅攻擊中最高 Lv、六色標誌與主階手牌 Flash 閘門。"
  ]
},
{
  version: "7.4.3.11",
  date: "2026-11-26",
  title: "v7.4.3.11 黃泉（イザナギ＆イザナミ）全副 18 張精修 × 磨牌來源別名 (aliasNames) 支援（T103–T105）",
  highlights: [
    "【checkMilledSelfRecovery 支援來源卡名別名 (aliasNames)】修正 BS55-070 反魂ノ黄泉路 被 BSC47-CX01（卡名視為「創界神イザナギ&イザナミ」）磨進廢棄區時，milledByName 只檢查原名而漏判別名的邊界漏洞。",
    "【黃泉全副 18 張黃金 AST v28 補丁】補齊 BSC47-CX01 契約神（視為創界神別名＋契約域）、BS57-X02 ヒルコ（攻階開始手牌捨棄抽1）、BS56-X03 オノゴロウ（己方扣血至3以下手牌1Cost召喚）、BS55-039 山神（己方回合靈獸/樹魔抗性）、BSC47-X01 黃泉鳥（雙爆裂條件補齊 OPP_SUMMON_OR_DEPLOY_EFFECT）、BS55-TX02(B) 醒獸帝（Lv2–3 離場回手替換）、BS55-070 反魂ノ黄泉路（磨牌回手）與 BS55-X09 創界神（綠/紫雙色標誌）。",
    "【新增 T103–T105 自動化規則自檢（累計 105 項）】實測驗證別名磨牌自觸發、低血手牌1費召喚與攻階開始手牌捨棄抽牌。"
  ]
},
{
  version: "7.4.3.10",
  date: "2026-11-26",
  title: "v7.4.3.10 妖蛇 18/18 全數達標 × 蓋亞全副 18 張精修 × hasGodFamily 創界神系統條件（T102）",
  highlights: [
    "【妖蛇 15/18 ➔ 18/18 全數精修】補齊先前仍停留在 schema 27 的 3 張卡（BSC44-CX01 翼蛇之契約神、BS62-018 羽蛇神官、BS62-X09 創界神ククルカン），同步補全攻階／主階限定並全面升級至 schema 28 + refinedDeck:'妖蛇'。",
    "【蓋亞全副 18 張黃金 AST v28 補丁】補齊 BS70-074 封印大地:氷山（Lv2 己方有原初創界神且手牌≤5 手牌抗性）、BS71-CP01 星断の大鎌（合體蓋亞契約域完全免疫＋原初Nexus配置抽1）、BS69-011 幻境攻階限定，並全副 18 張補齊攻擊階段閘門。",
    "【新增條件 hasGodFamily 並同步開放於效果編輯器】evalCondition 與效果編輯器正式支援 hasGodFamily（檢查己方場上是否擁有指定系統之創界神 Nexus，如「原初」），並新增 T102 自檢（累計 102 項）。"
  ]
},
{
  version: "7.4.3.9",
  date: "2026-11-26",
  title: "v7.4.3.9 根治雲端卡組覆蓋導致沒有剔號 × 時冠全副 22 張精修 × 完全免疫 immuneToOppEffects × 破百項自檢（T98–T101）",
  highlights: [
    "【三層根治卡組庫沒有「✅ 已精修」剔號】修復 getAllDecksFromVaultDB(true) 合併雲端 globalCloudDecksCache 摘要時把本機 IndexedDB 的 cardNumbers 覆蓋清空的底層缺陷；BSRefinedTracker 同步支援以「卡池 refinedDeck 標籤 / 導入記錄 / 非同步補拉雲端卡組」三層回退，確保卡組庫內全部 29 副卡組每一副都精準顯示 ✅ 已精修、🛠️ 部分精修 或 ⏳ 待精修 狀態膠囊。",
    "【時冠全副 22 張黃金 AST v28 補丁】補齊 BS73-056 レーヴィヒ（離場減計數留場替換）、BS74-063 クロノ・ダイル（廢棄區護血回卡組底並結束階段）、BSC47-009 ウォッチャ（Lv2 手牌≤5 不受對手效果影響）、BSC47-RV011 親衛隊（廢棄區返卡組改免費設幻境）、BS55-TX03(B) ロンバルディア・Ω（Lv2–3 完全不受對手效果影響）與 BS59-X09 創界神クロノス（防破壞與攻階限定）。",
    "【新增完全免疫 immuneToOppEffects 並同步開放於效果編輯器】BSComputedState、MOVE_CARDS 與 MOVE_CORES 完整實裝 immuneToOppEffects（同時阻擋對手效果破壞、彈回與移動 Core）；效果編輯器 MODIFIER_CATALOG 同步補齊 immuneToOppEffects 與 handImmuneToOppEffects，並新增 T98–T101（累計 101 項自動化規則自檢）。"
  ]
},
{
  version: "7.4.3.8",
  date: "2026-11-26",
  title: "v7.4.3.8 修復卡組庫「✅ 已精修」剔號顯示 × 荷爾密斯/Keroro (keroroZ) 全副 18 張精修 × 核心底線保護與指定卡名磨牌自觸發（T94–T97）",
  highlights: [
    "【徹底修復卡組庫不顯示「✅ 已精修」剔號】deckVaultMetadata 精簡摘要正式保留輕量 cardNumbers 卡號清單，renderDeckVaultList 渲染前自動確保卡池已載入並支援以 cardNumbers 計算精修進度；導入精修補丁後自動清除舊摘要快取，令「妖蛇」「gcline」「keroroZ」立即亮起綠色 ✅ X/Y 已精修 剔號膠囊。",
    "【荷爾密斯／Keroro (keroroZ) 全副 18 張黃金 AST v28 補丁】補齊 BS69-025 勇士エウリュティオス（Lv2–3 綠色眷屬/締皇最少保留 3 Core 保護）、BS69-028 知見之勇士（Lv2 對手放手元重疲勞）、BS69-071 螺旋道與 BS69-084 フォルクリバース（ヘルメス創界神磨牌自觸發回手＋加 Core）、BS69-CP01 ケロロドラゴン（公開1費召喚＋+10000BP＋扣血追加）、BS69-026 乱波之勇士（攻階劍獸召喚手牌1費召喚）與 BS71-CP03 翼刃（合體創界神不受對手效果影響）。",
    "【新增引擎能力與效果編輯器同步】BSComputedState 與 MOVE_CORES 新增 minCoresFloor（防對手效果移至低於 N 個 Core）；checkMilledSelfRecovery 新增 milledByName（限定指定卡名來源磨牌觸發）；效果編輯器同步開放 minCoresFloor 與 milledByName 自定義欄位，並新增 T94–T97 自檢（共 97 項）。"
  ]
},
{
  version: "7.4.3.7",
  date: "2026-11-26",
  title: "v7.4.3.7 哥斯拉 (gcline) 全副 20 張精修 × 「✅ 已精修進度檢查」功能 × 效果編輯器全自定義同步（T88–T93）",
  highlights: [
    "【全新「✅ 已精修進度追蹤」功能（卡池＋卡組庫）】新增 window.BSRefinedTracker，自動識別 schema ≥ 28、導入精修補丁或於效果編輯器手動調整過的卡片；卡池新增「全部 / ✅ 已精修 / ⏳ 待精修」即時篩選列與卡圖角標，卡組庫每副牌組同步顯示「✅ 20/20 已精修 / 🛠️ X/Y 已精修」進度膠囊，一眼掌握邊副改完、邊張待修。",
    "【哥斯拉 (gcline) 全副 20 張黃金 AST v28 補丁】完整修正 CB28-X01（先選破壞最高 BP 再可選除外不留場＋補齊手牌 1 Cost 觸發召喚）、CB28-RV018（補上 ATTACK 階段限定與防彈回 immuneToOppBounce）、P23-14（補齊廢棄區己方ゴジラ離場觸發爆裂與 OPP_SUMMON_EFFECT）、SD56-RV008（補齊手牌扣血免費使用）、CB28-XX01（改為防移動 Core 與防彈回）與 CB28-014（OC 全體 BP 破壞）。",
    "【新增引擎能力：bpDestroyAllTargets 與 immuneToOppCoreMove】支援 CB28-014 怪獣王ゴジラ(1989) 【OC中】將 BP 破壞效果對象升級為全體，以及 CB28-XX01 ゴジラ・アース 攻擊階段免疫對手效果移動 Core。",
    "【效果編輯器全欄位自定義同步】將近期新增與修改的規則全面開放於視覺化效果編輯器：EVENT_OPTIONS 新增 ON_REVEALED_FROM_DECK / PHASE_ANY_END_START / AFTER_ALLY_DESTROYED；BURST_CONDITION_OPTIONS 新增 OPP_ADVENT_EFFECT / OPP_SUMMON_EFFECT；旗標新增 fromHandFlash / onlyIfOwnLifeReduced；ON_MILLED_FROM_DECK 支援 self_oracle 與顏色來源 milledByColor；MODIFIER_CATALOG 補齊 bpDestroyAllTargets / immuneToOppCoreMove / coreRemoveBonus 等全部屬性並以 T93 自動驗證。"
  ]
},
{
  version: "7.4.3.6",
  date: "2026-11-26",
  title: "v7.4.3.6 妖蛇全副精修 × 引擎 5 大核心修復 × 效果處理系 UI 輕量化重塑 × 全域效果狀態列（T82–T87）",
  highlights: [
    "【修復跨回合效果過早清空與手牌攻階開始觸發（BSC44-X01、BSC45-099）】修復 setGamePhase('START') 誤刪 next_turn／turn 效果的底層漏洞（導致暴風雪之壁在進入己方回合時消失）；BSGameBus.emitAfter 放行手牌 isFaceDown 狀態並於進入結束階段補發 PHASE_ANY_END_START；coreRemoveBonus 等數值光環改為累加計算並於發動時即時提示。",
    "【卡組公開／破棄／神託自觸發全面升級（BS44-088 スネークビジョン、BS74-086 キズナリターン）】checkMilledSelfRecovery 與 reveal_deck 正式支援 ON_MILLED_FROM_DECK / ON_REVEALED_FROM_DECK AST（含顏色來源 milledByColor 與神託來源 self_oracle），同步修復「從卡組，公開或者放置在廢棄區」雙路徑正規式並於《神託》棄牌傳遞 isOracle:true。",
    "【新增「全域持續效果狀態列」與廢棄區發動自動除外（BSC45-099 等）】於戰場頂部新增 #bs-global-status-strip 即時狀態膠囊列，清楚標示暴風雪之壁（單次攻擊最多扣1血）、創世王蛇（移除Core+1）、維持Lv Cost+1、爆裂禁用等生效中效果與持續期間；INVOKE_CARD_EFFECT 從廢棄區呼叫時自動帶入 fromTrash:true 以正確執行除外。",
    "【支援手牌非加速 Flash 召喚（BS66-020 光翼蛇トナティウ）與卡池 AST 一鍵匯出】getCardHandAccelEffects 正式放行 fromHandFlash（遵守 phaseOwner 與 onlyPhase），不再被【加速】文字守衛誤擋；卡池工具列新增「📤 匯出結構化效果 (AST)」按鈕方便隨時備份與比對。",
    "【效果處理系 HUD UI 輕量化重塑（#bs5-standby-hud）】將待機佇列改版為精簡雙欄指令列（左側區域／時機膠囊＋卡名＋精簡兩行說明，右側「發動 ▸」按鈕），降低視覺干擾並保留更多戰場可視空間；配套推出妖蛇全副 18 張黃金 AST 補丁（BS_AST_v28_妖蛇_patch.json）並新增 T82–T87 自檢（共 87 項）。"
  ]
},
{
  version: "7.4.3.5",
  date: "2026-11-26",
  title: "v7.4.3.5 系統性 6 大引擎漏洞修復：爆裂精準判定 × 待機描述自癒 × 同名一次去重 × 手牌扣血免費魔法 × 雲端手牌觸發自癒（T76–T81）",
  highlights: [
    "【爆裂條件精準拆分（修正 BS62-025 等）】將「僅煌臨時」從 OPP_SUMMON_OR_ADVENT_EFFECT 獨立為 OPP_ADVENT_EFFECT，「僅召喚時」獨立為 OPP_SUMMON_EFFECT，杜絕對手普通召喚或攻擊時誤觸發『煌臨時』限定爆裂。",
    "【待機效果佇列描述自癒與版本號同步】新增 window.summarizeAstNodeText 遞迴萃取 SEQ/IF/PAY_THEN 子步驟說明，修復花翼蛇、創世王蛇等待機卡片出現空白說明的問題；同步將佇列標題與自檢報告版本號改為動態讀取 BS_APP_VERSION。",
    "【同名每回合1次嚴格去重與發動前複檢】BSGameBus.emitAfter 對 oncePerTurn:name / noStack 在待機佇列內強制去重（廢棄區 2 張同名卡只入列 1 次），resolveStandbyItem 發動前亦複檢回合次數上限並自動清除同回合已達上限的同名待機項。",
    "【手牌生命削減免費使用魔法（SD56-RV008 覇王爆炎撃、SD56-RV009 絶甲氷盾）】支援編譯與補充『自己生命值被對手削減時，可以以不支付Cost方式使用』為 fromHandTrigger + AFTER_LIFE_REDUCED，己方扣血時自動入待機列提示免費使用。",
    "【雲端舊 AST 手牌攻階觸發自癒（BSC44-X01、BS57-X02）】normalizeEffectMeta 與 getEffectsForCard 自動補標 fromHandTrigger: true（即使雲端已存舊版 PHASE_OWN_ATTACK_START AST），確保進入攻擊階段時必能從手牌入列捨棄。"
  ]
},
{
  version: "7.4.3.4",
  date: "2026-11-26",
  title: "v7.4.3.4 實戰 6 大回饋修復 × 447 張卡池全面審計（T71–T75）",
  highlights: [
    "【界放手元同費封鎖即時提示與橫幅連動（BS69-X04）】ADD_MODIFIER 施加 lockEnemyOpenhandCosts 時立即計算對手手元區 Cost 並彈出明確禁用提示（例如「不可使用 Cost 5、6 的卡牌」）；getActiveBattleLockedCostsInfo 同步讀取 bs5Modifiers，讓頂部戰鬥鎖定橫幅與手牌「🚫 Cost X 禁用」標記即時亮燈。",
    "【階段限定觸發閘門與效果編輯器擴充（CB28-RV018 等 12+ 張）】BSGameBus.emitBefore / emitAfter 正式強制檢查 onlyPhase（並從標題『互相的/自己的/對手的攻擊階段』等自動推斷），杜絕攻擊階段觸發效果在主要階段誤觸發；視覺化效果編輯器新增「限定階段 (onlyPhase)」下拉選單、「手牌觸發 (fromHandTrigger)」旗標，並大幅擴充發動前提條件 (condition) 選項。",
    "【修正假重裝甲與計數條件標誌徽章（CB28-CX01、CB11-X01）】排除「不可被【重裝甲】/【超重裝甲】以外防止」的防禦穿透描述誤判為自身裝甲；parseConditionFlags 與 isCondMet 新增 minCount 計數值門檻檢查，且 is-armor 徽章遵守條件檢核，計數 0 時不再誤掛【重裝甲】與【+1紅色標誌】。",
    "【妖蛇主要階段移魂Core至計數區（BS62-018 等 4 張）】BSRuleCompiler 將「自己預備區/廢棄區的[魂Core]可以放置在計數區」正確編譯為 MOVE_SOUL_CORE 並以 IF(prevSucceeded) 銜接「那個時候，從空間取2個Core放廢棄區」，點擊⚡發動即可完整執行。",
    "【創世王蛇去除誤掛⚡加速＋攻階開始手牌捨棄觸發（BSC44-X01、BS57-X02）】修正手牌⚡加速按鈕過濾守衛（無【加速】/【變換】字樣不再誤顯）；BSRuleCompiler 與 BSGameBus 新增 fromHandTrigger，進入己方攻擊階段時自動掃描手牌並入待機列，支援捨棄並發動 coreRemoveBonus +1 / 抽 1 張。"
  ]
},
{
  version: "7.4.3.3",
  date: "2026-11-26",
  title: "v7.4.3.3 實戰修復：手牌不受對手效果影響 × 對手手牌選擇零窺視隱私保護 × 【界放】創界神付費確認（T68–T70）",
  highlights: [
    "【手牌抗性保護（T68）】BSComputedState 新增 handImmuneToOppEffects 與 hasHandProtection 即時判定（自動檢核地卡 Lv、對應系統創界神與手牌張數上限，如原初地卡 Lv2 手牌≤5），MOVE_CARDS 全面攔截對手將受保護手牌移至手元區／廢棄區。",
    "【對手選牌隱私保護（T69）】修復「對手選擇對手手牌放置手元區」在舊 AST 缺 chooser 或本機模式下直接向發動方公開對手全部手牌的漏洞，強制改派 pendingHandPick 由對手自行決定，發動方絕不可窺視對手手牌。",
    "【界放創界神付費環節（T70）】強化 GRAN_RELEASE 與舊版 MOVE_CORES（創界神→本卡）界放流程：強制檢查創界神 Core 足額並彈出明確的【界放：N】付費確認／創界神選擇視窗，不足額或拒絕支付時絕不觸發界放追加效果（保留前半段基礎效果）。"
  ]
},
{
  version: "7.4.3.2",
  date: "2026-11-26",
  title: "v7.4.3.2 修復左上角四段版本號同步顯示 × 卡池版本徽章防 v1 覆蓋誤顯",
  highlights: [
    "【左上角與日誌標題版本同步】#region 19 版本控制器升級支援四段版本號（如 7.4.3.2）並將 BS_DEFAULT_VERSION、重設按鈕與匯出 engineVersion 全部同步更新，不再被舊版 7.4.2 覆蓋。",
    "【修復卡池顯示 v1 問題】修正 detectCatalogEffectsVersion 當雲端 metadata 殘留舊版 effectsVersion: 1 時蓋過實際卡片 schema（如 v28）的邏輯，改取兩者最大值（Math.max），卡池徽章恢復正確顯示。"
  ]
},
{
  version: "7.4.3.1",
  date: "2026-11-26",
  title: "v7.4.3.1 TDD 第二批底層規則升級：Ver. 17.0 卡片待機狀態 × 同時觸發排序與此效果發揮後 × 雙段 Flash 狀態機（T65–T67）",
  highlights: [
    "【Ver. 17.0 卡片待機狀態】BSGameBus 新增 markCardStandby / getStandbyLeavingCards / commitStandbyCards；待機離場期間卡片標記 isStandbyLeaving，evalQuery 禁止新效果選取、emitAfter 禁止觸發非離場效果，並於待機佇列結算完畢後才統一離場。",
    "【同時觸發排序 × 立即優先 × 此效果發揮後】BSGameBus 新增 sortStandbyQueue，依「立即（immediately）＞ 回合玩家 ＞ 非回合玩家」自動排序待機佇列；executeAstNode 的 SEQ 節點新增 afterThisEffect 插入點，支援先結算前段派生效果再執行後段。",
    "【攻擊步驟雙段 Flash 狀態機】activeBattle 正式加入 step（FLASH_1 → BLOCK_DECLARE → FLASH_2 → BP_COMPARE）與 flashTurn（防禦方先手→攻擊方），新增 window.getBattleTimingState / passBattleFlashPriority 並於戰鬥操作列顯示即時 Flash 優先權切換鈕。",
    "【收尾既有回歸與 TDD 擴充至 T01–T67】同步收尾 T54（體檢器支援「生命」與「生命值」）及 T57（flip_turn 支援 _A/_B 配對翻面），並新增 T65–T67 共 3 項實機斷言，全部 67 項自檢零回歸。"
  ]
},
{
  version: "7.4.3",
  date: "2026-11-26",
  title: "v7.4.3 TDD 官方規則漏洞第一批快修（T58–T64）× 既有底層與自檢修復",
  highlights: [
    "【置換效果單次鎖定與幻境區覆蓋】修正 BSGameBus.emitBefore 單一事件可被重複置換的漏洞（首次生效即止），並將表側幻境區（zone-burst-）納入置換掃描，修復 BS70-051 等幻境生命置換。",
    "【蓋覆爆裂特殊觸發】修正 BSGameBus.emitAfter 無條件跳過 isFaceDown 的問題，令蓋覆於爆裂區的特殊條件卡（如 BS69-033 對手放手元觸發）可正常進入待機佇列。",
    "【BP 比拼與 0-BP 離場置換】修正 resolveBattleBpComparison 提前清除 BATTLE 期間限定 Buff 與繞過 BEFORE_CARD_LEAVE_FIELD 的漏洞；同步令 checkZeroBpStateBasedAction 尊重離場置換效果。",
    "【同時破壞單次觸發】MOVE_CARDS 同時破壞多張 Spirit 時改由單一批次同步發送 AFTER_ENEMY_DESTROYED（攜帶實際 destroyedCount），遵守官方『同時破壞只觸發 1 次』規則。",
    "【SEQ optional 與每回合1次離場重置】補齊 executeAstNode SEQ 節點的 optional:true 詢問；卡片離場時自動清除 oncePerTurn:'card' 實例紀錄（保留 oncePerTurn:'name' 同名鎖定）。",
    "【根治 4 項既有底層隱患】修復 #region 28 T54 未跳脫換行導致整段自檢無法載入、BSComputedState ownerOk TDZ 崩潰（T51）、window.evalExpr/evalCondition 缺漏（T52/T53）與 BSGameBus.resolveStandbyItem（T57），並新增 T58–T64 共 7 項 TDD 實機斷言。"
  ]
},
{
  version: "7.4.2",
  date: "2026-11-26",
  title: "v7.4.2 全卡池 62 張體檢異常根治 × 6 大引擎事件/抗性補齊 × 體檢器 4 類誤報歸零（TDD: T56–T57）",
  highlights: [
    "【系統性除錯：體檢器 4 類誤報徹底歸零】根治 BS75-CX02 / CB07-056 / CB07-004 長句跨距與省略主詞之 owner_mismatch 誤報、BS73-CX03 / BSC47-CX04 非轉醒卡引用《轉醒》之 turn_flip 誤報、BSC47-RV010(B) B面內建計數+1 與負值扣除之 count_delta_diff 誤報，以及 enemyHandAndOpenhandCount / enemyHandCostDelta / ownFamilyCostEqualsLife 等已覆蓋手元之誤報。",
    "【規則引擎 6 大底層補齊】新增 AFTER_ENEMY_TO_OPENHAND（對手手元區放置卡牌時觸發）、AFTER_OWN_BURST_ACTIVATED（己方爆裂發動後觸發）、armorFromOwnOpenhand（動態繼承己方手元區全部顏色抗性，支援超神星龍ノヴァXV）、immuneToOppBounce（防對手效果返回手牌/卡組）、cantBlock（不可防禦單向封鎖）；強化 evalExpr（cardLv1BP / enemyTrashCount / enemyTrashSpiritUltCount）、evalCondition（maxEnemyTrashCount / ownCountLessThanOpp / minEnemyHandAndOpenhand / fromTrashUsed / maxHandCount / minSelfCores），並讓 SET_CARD_STATE flip_turn 於 BEFORE_CARD_LEAVE_FIELD 替換中自動翻面留場。",
    "【配套全量修復補丁 BS_AST_v28_audit_fix.json】針對 4 包 62 張可疑卡中全部 57 張真實缺漏卡完成全自動 AST 修復（含 9 張轉醒、9 張幻境、9 張無視Brave Cost、2 張結構化不能留場、12 張手元區、2 張不可防禦、1 張變換與 13 張截斷多段動作），經 1:1 驗證導入後 62 / 62 歸零（0 異常）。",
    "【TDD 沙盒自檢擴充至 T01–T57】新增 T56（體檢器 4 類誤報歸零＋真實缺漏防回歸）與 T57（對手放手元／爆裂發動後／手元同色抗性／防彈回／不可防禦／動態公式／離場轉醒留場），全數 57 項維持 PASS 57 / FAIL 0。"
  ]
},
{
  version: "7.4.1",
  date: "2026-11-26",
  title: "v7.4.1 結構化「不能留在場上」精準規則 × 專家模式 3 項排版修復 × 體檢器指向誤報修正",
  highlights: [
    "【結構化 noLeaveFieldReplace 精準規則】升級支援 { sourceScope, cause, victimTypes, allowSoulState }（完全向下相容舊布林值 true），並支援常時光環 whileAttacking: true；於 MOVE_CARDS 與 BEFORE_CARD_LEAVE_FIELD 全鏈路傳遞 sourceCardId、destroyReason（自動辨識 bp_destroy）與目標卡種，4 項條件全數符合才封鎖留場替換，且預設遵守官方規則允許契約卡轉為魂狀態。",
    "【CB28-008 リトルゴジラ [2] 精準範本】預設 AST 正式鎖定 whileAttacking: true、sourceScope: \"self\"、cause: \"bp_destroy\"、victimTypes: [\"Spirit\", \"Brave\"]、allowSoulState: true。",
    "【雙模式編輯器同步與專家模式 3 項排版修復】快速模式新增可點擊修改的填空句型詞塊「被 [這張卡] 的 [BP破壞效果] 破壞的 [Spirit / Brave] 不能留在場上」；專家模式新增結構化設定面板，同時修復右側「階段歸屬／回合次數限制」防溢出換行、補齊「觸發限定」中可刪除的「⚔️ 自身攻擊時」標籤（同步支援 whileAttacking: true），並統一勾選型 Modifier 與輸入框的垂直對齊高度。",
    "【強化 TDD T51 四大邊界驗證 ＋ 體檢器指向誤報修正】T51 完整實測 BP破壞 Spirit（封鎖）／非BP與戰鬥破壞 Spirit（不誤封）／BP破壞 Ultimate（不誤封）／BP破壞契約 Spirit（封鎖留場替換但仍允許轉魂狀態）；同時修復體檢器「對手1張…Spirit」誤報 owner_mismatch 的正規式漏洞，全數 55 項維持 PASS 55 / FAIL 0。"
  ]
},
{
  version: "7.4",
  date: "2026-11-26",
  title: "v7.4 🩺 原文 vs AST 自動捉漏體檢器 × 🎛️ 手動結算兜底提醒獨立開關（預設純全自動）",
  highlights: [
    "【🩺 原文 vs AST 自動捉漏體檢器】於效果編輯器與卡池頂部新增「🩺 自動捉漏體檢」，支援掃描「全部卡池」或「指定單一副卡組」，自動揪出 5 大高風險異常：缺漏關鍵機制、己方／對手指向可疑、疑似多句截斷漏動作、標誌顏色／數值不一致、空白／未編譯效果。",
    "【分組檢視 × 每 20 張分包純文字匯出】體檢面板支援「按錯誤類型分組檢視」，每張異常卡標示具體可疑原因並提供「🛠️ 跳去編輯」與「🚩 加入待補清單」；支援按每 20 張一包匯出純文字 JSON（嚴格零 Base64 圖片），直接銜接小批量高準確率重轉流程。",
    "【🎛️ 手動結算兜底提醒開關（預設 OFF）】頂部控制列新增「🤖 純全自動 / 💬 手動兜底提示：ON」獨立開關（記憶於 localStorage，預設關閉）。OFF 時維持 100% 純全自動零干擾；ON 時支援效果編輯器 OP:MANUAL_REMIND 節點，並於對局觸發未編譯或缺漏機制卡時於戰場邊角彈出不卡操作的原卡中文提醒條（附「✓ 已手動處理」關閉鈕）。",
    "【TDD 沙盒自檢擴充至 T01–T55】新增 T54（體檢器 5 類異常精準捉漏＋正確卡片零誤報＋20 張分包零圖片驗證）與 T55（手動兜底開關 OFF 完全靜默 vs ON 正常派發與手動關閉驗證），全數 55 項維持 PASS 55 / FAIL 0。"
  ]
},
{
  version: "7.3.2",
  date: "2026-11-26",
  title: "v7.3.2 修復編輯器無法刪除已加選項 × CB29-X07 / CB16-XX01 專屬引擎 × 🚩 無法處理卡片統一收集箱",
  highlights: [
    "【根治效果編輯器無法刪除選項 Bug】修正專家模式 <label> 與輸入框 blur 吞掉 ✕ 刪除點擊的底層根因，並補齊快速模式與專家模式所有已加項目的直覺 ✕ 刪除與清空鍵（Modifier 屬性詞塊、觸發限定標籤逐項移除、前提條件、對象篩選條件、動作步驟拆框與 SEQ 自動解包），刪除後即時寫出乾淨 AST 並同步刷新頂部流程圖。",
    "【CB29-X07 ダブルオークアンタ 完整支援】新增 Modifier 動態自身 Cost 加減（costMod）、evalExpr 動態公式 selfCost()、MOVE_CARDS 動態合計上限（sumLimit.maxExpr / sumLimitExpr），以及雙方（any / both）全部手牌一鍵返回各自卡組底。",
    "【CB16-XX01 トランザムライザー 完整支援】新增 ignoreBraveCost（合計／Cost 篩選無視合體 Brave 所加 Cost）、條件 minOpenhandCount（手元區張數 ≥ N）與 Modifier 覆寫標誌顏色與數量（overrideSymbolColors / setSymbols，例：變為 5 個藍色標誌），完整連動場上減輕與戰鬥扣血。",
    "【🚩 回報無法處理此卡統一收集箱】效果編輯器頂部新增「🚩 回報無法處理此卡」與「📋 待補清單 (N)」管理視窗，依卡號自動去重存入本機（嚴格不含 Base64 圖片），支援選填備註、單筆刪除、一鍵下載 BS_待補專屬選項清單_YYYY-MM-DD.json 與複製純文字摘要。",
    "【TDD 沙盒自檢擴充至 T01–T53】新增 T52（CB29-X07）與 T53（CB16-XX01 ＋ 待補清單無圖片防呆驗證），全數 53 項維持 PASS 53 / FAIL 0。"
  ]
},
{
  version: "7.3.1",
  date: "2026-11-26",
  title: "v7.3.1 「不能留在場上」封鎖留場替換 × 僅限自身攻擊時光環 × 快速模式 [+ 加屬性] 多詞塊編輯",
  highlights: [
    "【規則引擎：不能留在場上（noLeaveFieldReplace）】於 BSComputedState、MOVE_CARDS 與 BEFORE_CARD_LEAVE_FIELD 雙層結算中正式實作 noLeaveFieldReplace，當破壞／離場效果具此屬性時，被破壞的 Spirit / Brave 無法發動月光神龍、時冠護航等任何留場替換效果。",
    "【常時光環：僅限自身攻擊時（selfAttackingOnly / whileAttacking）】支援常時效果與條件勾選「⚔️ 僅限自身攻擊時」（並相容合體宿主攻擊判定），使 CB28-008 リトルゴジラ [2] #3（【OC中】攻擊時 BP 破壞上限 +5000 且被破壞者不能留在場上）100% 精準生效與退場。",
    "【快速模式 [+ 加屬性] 多詞塊編輯】快速模式常時效果與 ADD_MODIFIER 改為逐項可點擊修改、可個別移除（✕）的屬性詞塊，旁設 [+ 加屬性] 搜尋式選單，一鍵疊加「不能留在場上」「破壞上限 BP 加成」等全部 Modifier；同時於 [+ 加條件] 補齊「⚔️ 僅限自身攻擊時」。",
    "【快速模式抽牌顯示修正】普通抽牌（未限定種類）改為直覺句型「🃏 [自己] 從牌組[頂]抽 [1 張] 牌」，其他未限定種類的移動動作顯示為「[任意卡牌]」，不再誤顯示成 [Spirit]。",
    "【TDD 沙盒自檢擴充至 T01–T51】新增 T51（CB28-008 風格：BP 破壞上限 +5000＋不能留在場上封鎖留場替換＋僅限自身攻擊時與 OC 判定），全數 51 項維持 PASS 51 / FAIL 0。"
  ]
},
{
  version: "7.3",
  date: "2026-11-26",
  title: "v7.3 雙神卡引擎補齊（BS47-10THX01 × PB46-RVXX01）＋ 效果編輯器 4 合 1 雙層直覺化升級",
  highlights: [
    "【BS47-10THX01 超神光龍完全支援】MOVE_CORES（含生命值區→空間）正式支援「依場上符合條件卡數動態計算（amountBy）」與「數量上限（maxCount / maxCap）」，並於編輯器開放可視化設定面板，與【煌臨中】＋【界放：3】完整連動。",
    "【PB46-RVXX01 俺、参上! モモタロス完全支援】evalQuery／cardMatchesFilter 支援跨區跨類選取「對手 Spirit 或蓋覆【爆裂（Burst）】」返回卡組底；新增 Spirit 狀態卡名視為（treatAsNameInSpiritState / aliasNames）、免費魂Core 契約煌臨（allowFreeContractAdventOnSelf）、煌臨後自動合體與跨區追加煌臨元（adventSourceAutoBrave / adventAttachCardName / ATTACH_CARD），並修正 Brave 常時光環作用主體（isSelfOrBraveHost）支援【合體中】不可防禦與 Count≥8 追加彩色標誌（addColoredSymbols）。",
    "【效果編輯器雙層模式：快速積木 ↔ 專家完整表單】頂部一鍵切換「🧩 快速積木（填空造句）」與「⚙️ 專家完整表單」，雙向即時同步同一份 AST 資料，零功能損失。",
    "【填空造句 × 搜尋式動作面板 × 從其他卡複製效果】快速模式將複雜 AST 轉為可點擊詞塊的中文句型，就地彈出精簡選單修改；新增中文關鍵字「🔍 ＋ 新增動作」指令面板與「📋 從其他卡複製效果」偷師視窗，大幅縮短調校時間。",
    "【TDD 沙盒自檢擴充至 T01–T50】新增 T49（動態數量上限移 Core 與界放 3）與 T50（跨目標回底 Burst、卡名視為、Brave 特殊契約煌臨自動合體追加煌臨元、合體不可防禦與彩色標誌），全數 50 項維持 PASS 50 / FAIL 0。"
  ]
},
{
  version: "7.2",
  date: "2026-11-26",
  title: "v7.2 手元區觸發 × 【界放】專屬結算 × 效果編輯器極速引擎（卡組篩選・零卡頓・置頂流程圖）",
  highlights: [
    "【手元區觸發完整支援】規則引擎（BSGameBus）與條件判定新增 fromOpenhandTrigger（手元區可用）、openhandOnly（僅手元區觸發）與 selfInOpenhand 條件，同時於 MOVE_CARDS 補齊固定支付費用（to.payCost）從手元區召喚結算（例：PB46-RV001 己方召喚／契約煌臨時付 1 Cost 自手元召喚）。",
    "【界放（GRAN_RELEASE）專屬引擎與 BS69-X04 修正】新增一級節點 OP:GRAN_RELEASE（嚴格檢核己方對應顏色／系統創界神 Nexus 足額 Core，移至自身後才觸發追加效果，不足或放棄則保留前半段）；根治編譯器解析界放時被後半句「對手」污染 owner 的缺陷，並加上 MOVE_CORES 執行期自保與編輯器擁有者選擇器，讓 BS69-X04／BS47-10THX01 立即正確鎖定己方創界神。",
    "【效果編輯器零卡頓重構】建立卡池搜尋快取索引、120ms 搜尋防抖、DocumentFragment 分批載入與切換卡牌局部更新，並將非結構性欄位改為就地修改＋局部重繪流程圖，徹底消除打字跳動與換卡卡頓。",
    "【依卡組篩選 × 置頂常駐流程圖】左側清單頂部新增「📂 依卡組篩選」下拉選單，一鍵過濾卡組庫任一副牌組內卡片；右側頂部升級為不透明深色「📌 釘選置頂流程圖停靠區」，捲動編輯深層步驟時流程預覽圖常駐可見並即時同步。",
    "【TDD 沙盒自檢擴充至 T01–T48】新增 T47（手元區觸發與付費召喚）與 T48（【界放】足額／不足結算與 BS69-X04 己方創界神修正），全部 48 項維持 PASS 48 / FAIL 0，且 100% 維持既有 AST 與 customEdited 保護。"
  ]
},
{
  version: "7.1.1",
  date: "2026-11-26",
  title: "v7.1.1 效果編輯器直覺化升級：即時 Mini Flowchart 流程預覽圖 × 進階摺疊精簡表單 × 巢狀層級導覽",
  highlights: [
    "【即時效果流程預覽圖（Mini Flowchart Preview）】每條效果卡片頂部新增純 HTML/CSS/SVG 即時視覺流程圖，以語意色塊與箭頭串連「觸發時機 ➔ 前提條件 ➔ 步驟 ①②③」；支援 IF（✅ 達成時／❌ 未達成時）雙路分叉、PAY_THEN（代價 ➔ 接著）、REPEAT 次數與 CHOOSE 多選一，收合表單時依然可一眼讀懂全卡邏輯。",
    "【流程圖點擊連動與高亮定位】點擊流程圖內任一節點，自動展開對應效果卡片、平滑捲動至該編輯區塊並以金邊脈衝高亮標示；表單數值修改後流程圖同步即時重繪。",
    "【編輯表單常用露出・進階摺疊】重構目標篩選（query）與觸發條件（cond）面板，預設只顯示核心欄位與已填寫數值的欄位，其餘空白進階項目收納至「▶ 展開進階篩選／條件（已設定 X 項）」摺疊區；13 項細碎觸發限定勾選框預設收合為俐落標籤列，點擊即展開編輯。",
    "【快速導覽列與巢狀層級色條】右側頂部新增懸浮「效果快速導覽／▼ 全部展開／▲ 全部收合」列，並為巢狀流程（SEQ / IF / PAY_THEN / CHOOSE / REPEAT）加上分色左側導引條與縮排；同時升級三段式版本號解析（BS v7.1.1）自動覆蓋舊快取，底層規則引擎與 T01–T46 自檢零改動維持 PASS 46 / FAIL 0。"
  ]
},
{
  version: "7.1",
  date: "2026-11-26",
  title: "v7.1 Phase 6 新機制大擴充：妖蛇計數區魂Core × 【變換】 × 場上Magic × 【轉神】 × 【A.T.力場】 × 94 張新卡 AST v27 補丁",
  highlights: [
    "【妖蛇計數區魂 Core 與移除加碼】新增 MOVE_SOUL_CORE opcode（預備／廢棄區⇄計數區移動魂 Core）、soulCoreInCount 條件與 coreRemoveBonus（移除對手 Core 數量 +1），完整支援創界神／契約神ククルカン妖蛇軸。",
    "【手牌變換／零轉醒／即時結束回合】新增 CHANGE_SWAP opcode（手牌【變換】以回復狀態互換並繼承 Core 與戰鬥狀態，手牌按鈕自動顯示 ⚡變換）、SET_CARD_STATE(zero_turn / revert_turn) 與 CONTROL_FLOW_PHASE(end_turn_now)，支援高達 00（トランザムライザー／ELSクアンタ／セラヴィー）與出擊轉醒。",
    "【場上 Magic 與創界神轉神】BSComputedState 整合 zeroGodSymbols（雙方創界神標誌歸 0）、freePlayColors（指定顏色免費出牌）、treatAsSpiritBp（【轉神】創界神化身指定 BP 戰魂直接參戰）與 CONTINUOUS 層級 treatAsMaxLv，支援ヴァイオレットフィールド、アディショナル・インパクト、神の化身 呉爾羅與哥斯拉軸。",
    "【A.T.力場與高階防禦護盾】實作 atField（僅受對手放置魂 Core 之 Spirit 效果影響）、immuneBattleDestroy（不受 BP 比拼破壞）、lifeCannotHitZeroByEffect（防止對手效果將生命扣至 0）與 onlyGodNexusName／minBraveCount／hasMirageColor 條件；MOVE_CARDS／SET_CARD_STATE／ADD_MODIFIER 補齊強制 $self 目標免彈窗直套（autoSingle），自動化自檢 T01–T46 全數極速 PASS。"
  ]
},
{
  version: "7.0.1",
  date: "2026-11-25",
  title: "v7.0.1 手機與 iPad 觸控實戰補強版：目標選取優先權、魂Core防重疊、彈窗工具列防爆框與觸控防卡死",
  highlights: [
    "【修復目標選取與放大預覽衝突】為戰場選取目標（.oa-board-selectable／.blocker-selectable／顯現／魔術／付費候選）建立統一優先權機制（isCardSelectableTarget／isBoardTargetSelectionActive），手機與 iPad 觸控模式下直接以 capture 階段 pointerup 選取／取消選取敵我目標，暫停該次點擊的放大預覽彈窗。",
    "【徹底分離魂 Core (S) 與 ＋ 按鈕】將手機與 iPad 模式下 LIFE、RESERVE、TRASH、COUNT 區塊的 Soul Core 槽位（.soul-core-slot-wrap）由絕對定位改為獨立底行並加上虛線分隔，確保點擊 ＋ 掣絕不誤觸魂 Core。",
    "【修復彈窗按鈕爆框與文字直排】為卡組庫（#deck-vault-toolbar）與卡組編輯器（#deck-editor-toolbar）補上強制自動換行（flex-wrap）與手機精簡尺寸（white-space: nowrap），所有工具列按鈕完整留在視窗框內、絕不超出右邊界。",
    "【消除觸控點擊殘影與卡牌卡死】將觸控拖曳門檻由 2px 調升至 10px 避免快速點擊誤觸拖曳，新增 lostpointercapture／window blur／visibilitychange 全域清理引擎（resetAllTouchDragState），杜絕半透明殘影、浮空幽靈卡或指針鎖死；自動化自檢擴充至 T01–T42（全數 PASS）。"
  ]
},
{
  version: "7.0",
  date: "2026-11-25",
  title: "v7.0 里程碑大改版正式發版：全自動規則引擎 × AST v26 (353 張卡) × 三端無衝突黑金介面 × 集中式 Hook 架構",
  highlights: [
    "【Phase 2 核心引擎修復與同步強化】修復跨玩家跳回合同步（__bs5SkipNextTurnFor）、confirmResetGame 徹底清理對局旗標與待機佇列、解除 copySelfSymbolsToAllies 硬編碼以支援通用己方 Spirit 標誌複製，並完善 REORDER_CARDS 與 REPEAT 雙向一致性。",
    "【Phase 3 AST v26 規則庫與 353 張卡升級】升級 24 張《煌臨／契約煌臨／超煌臨》ADVENT_RULE 與 11 張【幻境】MIRAGE_RULE（支援「全1」六色萬能輕減），完整整合 9 筆雲端修改回報並保留 customEdited: true 最高優先保護，匯出 window.adventChildren／window.adventHost 打通全引擎煌臨元判定。",
    "【Phase 4 三模式排版治理與黑金視覺打磨】清理 PC / iPad / Phone 重複樣式衝突，全面升級 copyTextToClipboard 現代化剪貼簿引擎；建立黑金設計變數、當前回合主戰場暖金內外緣光暈（.is-active-turn-mat）與狀態徽章點綴、tabular-nums 等寬數字、按鈕觸感回饋，以及 :focus-visible 鍵盤焦點與 prefers-reduced-motion 無障礙支援。",
    "【Phase 5 集中式 Hook 架構收斂】導入 BSHookRegistry 集中式生命週期事件註冊表（ui:beforeUpdate / ui:afterUpdate / card:beforeMove / card:afterMove / preview:hide / reset:before / reset:after），將 35 處高深度 Monkey-Patch 包裝器平鋪收斂（updateAllUI、hideCardPreview、confirmResetGame 降至 0 層重寫）；瀏覽器自動化沙盒自檢擴充至 T01–T41（全數 PASS）。"
  ]
},
{
  version: "6.22",
  date: "2026-11-25",
  title: "v6.22 Phase 4b 戰場視覺層次、微互動回饋、焦點可及性 (focus-visible) 與三端觸控手感打磨",
  highlights: [
    "【戰場視覺層次與回合光環】建立黑金設計變數系統（--bs-obsidian-*／--bs-gold-*），新增當前回合玩家主戰場暖金內外緣光暈（.is-active-turn-mat）與回合狀態徽章金邊點綴（同時壓低非當前回合邊框明度形成克制對比，保持中央放卡區深沉純淨）、卡組疊層立體陰影、計數器與創界神／手元區微光頂邊，並為所有數值計數器套用等寬數字（tabular-nums）消除快速加減時的水平抖動。",
    "【微互動與三端觸控手感打磨】加入桌面卡牌懸停微浮光影、牌組卡背按壓回彈、全區操作按鈕按壓觸感回饋（active detent），以及 iPad／手機模式移除瀏覽器預設點擊灰框（-webkit-tap-highlight-color）並加大觸控點擊熱區。",
    "【鍵盤焦點可及性與動態減敏支援】為所有可互動按鈕、輸入框與卡牌加入高對比亮金 :focus-visible 鍵盤焦點環（滑鼠點擊不殘留外框），並完整支援 prefers-reduced-motion 動態減敏偏好；瀏覽器自動化自檢擴充至 T01–T40（全數 PASS）。"
  ]
},
{
  version: "6.21",
  date: "2026-11-25",
  title: "v6.21 Phase 3 規則庫圓滿收官 (AST v26) ＋ Phase 4a 三模式排版衝突治理與現代化剪貼簿引擎",
  highlights: [
    "【Phase 3 圓滿完成・BS_AST_v26.json 規則庫升級】完成 24 張《煌臨／契約煌臨／超煌臨》ADVENT_RULE（含 BS51-10THX04 超煌臨 requireAdvent 與 CB11-X01 生命 ≤ 3 雙規則條件免費煌臨）及 11 張【幻境】MIRAGE_RULE（支援「全1」六色萬能輕減解析與匹配）；完整整合 9 筆多人雲端修改回報並保留 customEdited: true 最高優先保護，修復 SD60-001 與 BS58-029 預設值問題，並匯出 window.adventChildren／window.adventHost 徹底打通全引擎煌臨元判定。",
    "【Phase 2 核心同步與光環通用化回顧】完成跨玩家跳回合同步（__bs5SkipNextTurnFor）、confirmResetGame 徹底清理對局暫存旗標與待機佇列、解除 copySelfSymbolsToAllies 硬編碼以支援 targetQuery／allyFilterFamily／通用己方 Spirit 標誌複製，以及 REORDER_CARDS 與 REPEAT 雙向一致性。",
    "【Phase 4a 三模式樣式衝突治理與現代化剪貼簿】清理 #region 2、#region 3、#region 11 與 #region 20 之間重複與相互覆寫的 PC / iPad / Phone 排版與 !important 規則；全面升級 copyRoomCode、自檢報告與雲端比較摘要為優先使用 navigator.clipboard.writeText 並附帶 textarea execCommand 後備的 copyTextToClipboard 引擎；瀏覽器自動化自檢擴充至 T01–T39（全數 PASS）。"
  ]
},
{
  version: "6.20",
  date: "2026-11-25",
  title: "v6.20 深度審查與全面重構：條件免費煌臨＋完整煌臨費用/來源/對象判定、獨立幻境規則(MIRAGE_RULE)含彩色輕減、通用生命護盾與標誌色追加、場景感知篩選器防呆",
  highlights: [
    "【深度擴充《煌臨／契約煌臨》規則 (ADVENT_RULE)】新增 5 種基礎費用模式（標準魂Core、無視魂Core位置、支付一般Core、魂Core＋額外Core、無條件免費）、完整「條件達成時免費／替代煌臨」(altCondition＋altOverride：支援計數/生命/魂Core在廢棄區/場上有指定卡名/對手場上有指定卡/攻階條件達成後自動免費煌臨、放寬時機、開放從手元/廢棄區煌臨或煌臨後回收魂Core)、來源區複選(手牌/手元/廢棄)與魂狀態三態模式(允許/禁止/僅限)；並修復煌臨對象不符時拖曳會漏掉成普通召喚的底層 Bug。",
    "【全新「＋ 幻境規則 (MIRAGE_RULE)」＋ 修復彩色幻境輕減解析】修復 parseMirageFromEffect 無法解析【幻境：Cost 3(紫1白1)】等帶顏色輕減的缺陷；於效果編輯器新增專屬 MIRAGE_RULE 面板，可直接設定幻境 Cost、9色幻境輕減寶石、可設置來源區、條件免費設置幻境與條件減費，儲存後即時與卡池及對局付費彈窗雙向同步。",
    "【嚴格審查修復 5 項底層引擎與 UI 斷層】① 修復 evalQuery 遺漏處理 {selfOnly:true} 導致在 MOVE_CARDS 誤選 selfOnly 會抓錯卡的 Bug；② 改造 renderQueryEditor 為場景感知模式（動作區不再出現混淆的 selfOnly，常時光環/煌臨對象/生命護盾區隱藏無關的張數/合計/區域，補齊 minBP/minLv/maxLv/refreshedOnly/requireBraved/requireContract）；③ matchContTq 與 getActiveContinuousEffects 全面對齊 cardMatchesFilter 與 evalCondition；④ 新增通用 Modifier：lifeGuardAttackerQuery（如 Core≤1 的對手 Spirit/Ultimate 攻擊不扣血，支援 SD60-001）與 addSymbolColors（如標誌也當作白色，直接聯動減輕計算）；⑤ 新增 T33 沙盒自檢（共 33 項）。"
  ]
},
{
  version: "6.19",
  date: "2026-11-25",
  title: "v6.19 效果編輯器與規則引擎擴充：幻境/Burst、煌臨對象判定、防對手破壞、複合對象(anyOf)、戰鬥完結回復、公開額外入手與棄牌組自召喚",
  highlights: [
    "【幻境 (Mirage) / 爆裂 (Burst) 專屬編輯選項】新增 isMirage（幻境【設置中】）旗標與 ON_BURST 爆裂條件面板（支援 9 種爆裂發動條件複選），無須依賴標題關鍵字即可讓自定義幻境／爆裂效果精準生效。",
    "【煌臨 (ADVENT_RULE) 規則與對象判定】新增第 5 種效果類型 ADVENT_RULE，可完整自定義煌臨類型（契約煌臨／煌臨／超煌臨／裏煌臨）、時機（自己/對手/雙方回合與攻擊階段）、最低計數值、是否允許魂狀態、是否支付魂 Core 及完整對象判定（卡名／系統／顏色／種類／Cost／OR 複合條件），拖曳煌臨至不符合對象時即時攔截並提示原因。",
    "【全面實裝 6 項進階自定義引擎能力】① immuneToOppDestroy（防對手效果破壞）＋ Query OR 複合多組對象（anyOf，如己方「電王」與 Brave「タロス」皆不受對手效果破壞）；② 支援單條常時同時設定 noDeckMill（雙方卡組不可捨棄）＋ immuneToOppDestroy；③ 幻境對手增加手牌時抽牌（含牌組頂/底 position 選項）；④ AFTER_BATTLE_END 補齊 blockerId 並新增 requireSelfInBattle（參與本次戰鬥完結時回復自身，每回合1次）；⑤ 新增 extraRevealPick Modifier（【OC中】等條件下於本卡公開牌組時自動追加獨立挑選欄，如公開入手 1 張「デンライナー」）；⑥ 新增 ON_MILLED_FROM_DECK（被對手／自己捨棄卡組時觸發免費召喚自身，如 BS58-029）。",
    "【新增 8 組實戰模板 ＋ T32 自動化自檢】編輯器內建上述所有場景的一鍵模板，並新增 T32 自檢（共 32 項）全面驗證 7 項新能力。"
  ]
},
{
  version: "6.18",
  date: "2026-11-25",
  title: "v6.18 修復效果編輯器無法滾動裁切問題 ＋ 全新「☁️ 雲端共用比較暫存區」多人同步彙整與一鍵清除",
  highlights: [
    "【徹底修復效果編輯器無法滾動／下方被裁切】移除 .bsee-card-item 在 Flex 欄位內因 overflow:hidden 與預設 flex-shrink:1 導致被壓縮截斷的排版缺陷；為左右欄所有子元件加上 flex-shrink:0、明確捲軸樣式、觸控 pan-y 支援與重新渲染時保留捲動位置，再多層巢狀條件／步驟都能順暢捲到底部填寫。",
    "【全新跨玩家雲端暫存位置（effectDiffReports）】於 Firestore 建立獨立新集合 artifacts/bsbeta-52f46/public/data/effectDiffReports 與輕量計數 globalSettings/effectDiffMeta：多位玩家同時使用效果編輯器修改不同卡片時，系統自動將每張卡的修改前後 AST、逐欄位 Diff、修改者暱稱、錯誤標籤與備註集中暫存於雲端，互不覆寫。",
    "【一次過下載全部 ＋ 隨時單筆／全部清除】新增「☁️ 雲端暫存區 (N)」分頁，可即時檢視所有玩家已送出的修改明細，支援「🔄 重新整理」、「📥 一次過下載全部暫存比較檔」、「📥 下載並清空暫存」與「🗑️ 隨時清除全部／單筆暫存文檔」（清除暫存絕不影響卡池已套用的效果）；同時將單張儲存自動下載改為選配，避免連續修改時重複跳出下載。"
  ]
},
{
  version: "6.17",
  date: "2026-11-25",
  title: "v6.17 全新內建「🛠️ 自定義可視化效果編輯器」＋ 翻譯面板直達 ＋ 自動導出修改比較回報檔",
  highlights: [
    "【三處快速入口】頂部控制列新增專屬「🛠️ 效果編輯」按鈕（附累積回報筆數徽章）；每張卡點擊「翻譯」側邊欄除了「編輯卡片描述」外新增「🛠️ 編輯效果」直達按鈕；卡池編輯表單亦內建直達捷徑。",
    "【全引擎 AST 可視化框架編輯器】完整開放所有 4 種效果類型（TRIGGERED／CONTINUOUS／REPLACEMENT／INTERRUPT）、34+ 觸發事件、全套旗標（魂狀態／煌臨元／廢棄區 Flash／加速／OC／合體／不可重複）、條件與常時光環、以及遞歸可視化動作積木樹（SEQ／PAY_THEN／IF／CHOOSE／REPEAT ＋ MOVE_CARDS／公開多槽／MOVE_CORES／SET_CARD_STATE／MODIFY_COUNTER／ADD_MODIFIER／INVOKE_CARD_EFFECT／ATTACH_CARD 等），並提供常用模板與進階 JSON 雙向同步。",
    "【最高優先覆寫保護（customEdited）】凡透過效果編輯器儲存的自定義效果都會標記 customEdited: true，直接同步雲端卡池並即時於當前戰場生效，且不受舊版自動補編或文字自癒覆寫。",
    "【自動導出修改前後比較報告檔】儲存修改後自動產生精簡純文字 JSON 比較檔（不含卡圖，內含原文、修改前 AST、修改後 AST、逐欄位 Diff 摘要與問題分類標籤／備註），支援單張儲存即自動下載與「累積多張一次匯出批次報告」，方便整批回報進行結構性優化；同步新增 T31 自檢（共 31 項）。"
  ]
},
{
  version: "6.16",
  date: "2026-11-25",
  title: "v6.16 修復〈Flash〉《契約煌臨》與魂狀態補移Core、抽牌階段張數解析、並/且複合句加Core與多句公開卡組自癒",
  highlights: [
    "【修復〈Flash〉《契約煌臨》無法發動 ＋ 魂狀態煌臨移 Core】isAdventCard() 與手牌煌臨徽章全面兼容〈Flash〉／[Flash]／【Flash】括號寫法（修復 PB46-001 等電王及新版契約煌臨卡）；當目標處於魂狀態（如 PB46-CX01）時，煌臨確認彈窗內建「從預備區移入 Core（- / +）」選項，一鍵完成付魂Core ➔ 重疊煌臨 ➔ 移入Core ➔ 觸發煌臨時效果。",
    "【修復召喚效果『使計數值+1，並從空間加Core』漏加 Core】compileBlockBodyToAst 正式支援「，並／並且／同時／然後」拆句，且執行期 normalizeEffectMeta 自動偵測並自癒雲端已被截斷的複合句（修復 PB46-001 召喚/煌臨時只加計數未加 Core 與 PX26-07）；同步修復 MOVE_CORES 空間移至廢棄區（PB46-RV005 神域）並補上空間加 Core 飛行動畫。",
    "【修復多句公開卡組斷句誤判 ＋ 執行期自動自癒】編譯器自動合併「公開卡組＋當中/將其中＋剩餘卡牌」連續句子，執行期自動自癒已被舊離線編譯器寫壞的公開卡 AST（修復 PB46-CX01 把非タロス判成加入手牌、剩餘誤回卡組底）；公開置入手元區後自動廣播 AFTER_ALLY_TO_OPENHAND 觸發 PB46-RV005，修正 PB46-RV005 Lv2 手牌 Brave「タロス」替換、CB04-070 隨意張數與 BS47-056/BS75-031/BSC50-003/BSC50-013 剩餘回頂或底選擇。",
    "【修復抽牌階段少抽 1 張牌 ＋ 升級至 30 項自檢】detectPhaseSpecialActions 全面兼容「抽牌張數+1／抽牌數+1／多抽1張」與各式抽後捨棄句型並修復 [不可重複] 提前中斷掃描（修復 PB46-005 等抽牌階段少抽）；canPreserveExistingCatalogAst 改保留 schema >= 20；新增 T29、T30 自動化自檢。"
  ]
},
{
  version: "6.15",
  date: "2026-11-25",
  title: "v6.15 徹底修復「新加卡組與新卡其他玩家看不到／變黑卡／殘缺張數」多層雲端同步自癒引擎",
  highlights: [
    "【即時補拉缺失卡池卡（治本修復黑卡與殘缺卡組）】新增 cardCatalogCloud.fetchMissingByNumbers()：無論對手在對戰房間打出新卡（applyGameState）或展開精簡卡組（hydrateCompactDeckEntries），只要偵測到本機卡池缺少對應卡號，立即直連雲端補拉該卡資料與卡圖並即時回填戰場與本機快取。",
    "【自動清除殘缺本機卡組快取】修復舊版將未補齊的新卡靜默丟棄並覆寫本機 IndexedDB（導致顯示如「5 張 (19 種卡圖)」）的問題；開啟卡組或編輯張數時自動校驗 entries 完整性，發現殘缺立即重抓雲端完整版本自癒。",
    "【新卡組跨玩家即時可見（decksMeta 輕量同步）】取消卡組庫 10 分鐘盲等冷卻，改用 globalSettings/decksMeta 單次輕量時間戳檢查，任何玩家新增或修改卡組後，其他玩家開啟卡組庫立即看到最新卡組。",
    "【卡池防時鐘偏差與即時更新】修復卡池記憶體快取永不檢查更新與跨裝置時鐘差導致增量漏卡的問題（加入 2 分鐘重疊緩衝與 cardCount 總數校驗）；同步隱藏對手手牌背面誤露出的卡片 ID 文字並新增 T28 自動自檢。"
  ]
},
{
  version: "6.14",
  date: "2026-11-25",
  title: "v6.14 修復 BS70-CX01 無色契約技複製召喚時、PB46-006 公開入手、PB46-CX01 攻擊階段開始時與全卡池魂狀態／廢棄區觸發",
  highlights: [
    "【BS70-CX01 / BS46-X10 / 創界神共通修復】INVOKE_CARD_EFFECT 正式傳遞 asColorless 無色狀態（穿透敵方有色裝甲）、支援即時補編未編譯卡之召喚時效果、多條召喚時彈出分支選單、選牌器標示「✨ 有召喚時」徽章；創界神技能改在扣 Core 前鎖定等級（overrideLv）並預先檢查每回合次數，修復所有 Lv2 神技／契約技扣完 Core 掉等失效問題。",
    "【通用公開／破棄自觸發引擎】reveal_deck 新增通用偵測器，支援 PB46-006 デンオウベルト 等「因指定卡名／系統效果從卡組被公開時加入手牌／放手元」效果，於公開視窗自動建立獨立「✨ 公開入手」欄位且不佔用原卡片挑選名額；同步於卡組破棄與神託棄牌加入破棄自觸發回手偵測。",
    "【攻擊階段開始時 ＋ 魂狀態 ＋ 廢棄區全域修復】補齊 PB46-CX01 攻擊階段開始時（魂狀態／契約煌臨元／場上回收《契約煌臨》電王）、修復 BSGameBus 魂狀態 Lv0 被 minLv 攔截問題、修復 skipNextMainStep 跳轉攻擊階段漏發事件、補齊 SD41-002 廢棄區 Flash 與 BS75-CX02 魂狀態 Flash 按鈕、補齊 PB46-X02／CB11-001／SD51-004／BSC47-RV012(A) 細節，並新增通用補編確保全卡池任一張『攻擊階段開始時』都不漏發。",
    "【自動化規則自檢升級至 27 項】新增 T26（BS70-CX01 無色複製召喚時穿透紫裝甲 ＋ Lv2 創界神 overrideLv）與 T27（PB46-CX01 魂狀態攻擊階段開始時回收 ＋ PB46-006 公開自觸發加入手牌 ＋ SD41-002 廢棄區 Flash ＋ BS75-CX02 魂狀態 Flash）。"
  ]
},
{
  version: "6.13",
  date: "2026-11-25",
  title: "v6.13 修正 T24 測試卡費用假設（Cost≤3 邊界雙向驗證）＋ 徹底隔離沙盒非同步計時器",
  highlights: [
    "【T24 精準雙向邊界驗證】修正 T24 誤將 Cost 4 的 BS55-060 放入廢棄區測試 BS73-CX03『Cost 3 或以下回卡組底』的假設，改以真實 Cost 3 以下卡（如 BS47-057／BS69-078）驗證回卡組底，同時驗證 Cost 4 的 BS55-060 精準留在廢棄區。",
    "【沙盒非同步計時器零洩漏】moveCardToZone 在沙盒自檢靜音期間不排程 240/280ms 延遲事件計時器，避免測試完成後觸發殘留通知。",
    "【T01 標題同步】T01 項目名稱更新為「AST v25 語法結構完整性」。"
  ]
},
{
  version: "6.12",
  date: "2026-11-25",
  title: "v6.12 全面修復動態減費／破壞時觸發／魂狀態移Core加計數／回卡組加計數與契約技 CHOOSE 分支 ＋ 計數增加動畫",
  highlights: [
    "【全卡池 19 張破壞時效果一次修復】修復 BSGameBus.emitAfter 在卡牌移入廢棄區（inTrash）時誤攔截 AFTER_CARD_DESTROYED 的共通 Bug，BS69-078 封印大地：海與全 5 張封印大地等 19 張破壞時效果全面正常觸發。",
    "【動態減費與減輕全卡池補完】支援 BS69-NX01（依場上及雙方廢棄區 Nexus 數每張 Cost -2、最多 -12）、PB46-X01（Count 10+ 依手元「タロス」減費）、BSC47-002（計數較少追加紫減輕）、BS75-CX02（無 Spirit 變 3 費）、BS50-085/086 自身 6 色減輕與 BSC50-CP01 限定 Brave 減輕過濾。",
    "【魂狀態／契約煌臨元監聽與移Core觸發】新增 AFTER_TRASH_CORE_TO_SPIRIT 與 AFTER_OWN_COUNT_INCREASED，emitAfter 支援魂狀態與契約煌臨元卡片監聽及〔不能重複〕去重，徹底修復 BS62-CX01 相棒翼竜テラード與 BS66-CX01 プチグロウ。",
    "【返回卡組觸發與契約技雙分支】MOVE_CARDS 移牌回卡組頂／底時自動廣播 AFTER_CARD_RETURNED_TO_DECK（修復 BS73-CX03 契約域 +2 計數與 BS74-073 Lv2 移對手神 Core）；修正創界神主要階段契約技觸發、CHOOSE 多人同步與短分支離線編譯。",
    "【計數增加專屬金色動畫 ＋ 沙盒自檢 25 項零視覺殘留】updateCounter 新增金色能量與浮動 +N COUNT 動畫並同步對手端；自檢期間完全靜音階段橫幅並新增 T21–T25（共 25 項）。"
  ]
},
{
  version: "6.11",
  date: "2026-11-24",
  title: "v6.11 根治編輯單卡儲存時覆蓋 v24 AST 條件的 Bug ＋ 補齊離線編譯與自動回補 minAllyFamilyCount",
  highlights: [
    "【單卡儲存保護精修 v24 AST】修復在卡池僅修改減輕／標誌／等級／系統／卡圖並按「儲存並關閉」時，saveCatalogCard 誤以離線正則編譯器覆蓋既有 v24 AST（以及 AI 編譯後又被離線覆蓋）的重大 Bug；現在效果文字未變更時完整保留既有精修 AST。",
    "【離線編譯與執行期自動回補】extractConditionObj 與 normalizeEffectMeta 補齊「自己有 N 張持有系統：『X』的 Spirit」條件（minAllyFamilyCount）與「這張 Spirit 不能受到防禦」自身限定，無須重導卡池即可立刻修復 BS47-057 並通過全部 20 項自檢。",
    "【系統分隔符全相容】強化 getCardFamilies 支援全形／半形中點、間隔號與空白（・･·‧•/／、,，）。"
  ]
},
{
  version: "6.10",
  date: "2026-11-24",
  title: "v6.10 自動化自檢擴充至 20 項（新增 T16–T20）＋ 順手修補 4 項高階規則引擎細節",
  highlights: [
    "【新增 T16–T20 瀏覽器自動化規則自檢】全面涵蓋爆裂觸發與封爆裂（T16）、不可結束攻擊階段／不可防禦條件／雙重防禦（T17）、煌臨／顯現事件閉環與封煌臨（T18）、破壞上限加成／單次攻擊護血／防破棄牌組／對手計數鎖定（T19）及 0-BP 自動離場檢查與場上標誌減輕費用計算（T20）。",
    "【同步修補 4 項真實引擎缺口】① 爆裂條件偵測完整接軌 v24 AST events:['ON_BURST'] 與「生命值減少後」寫法；② notifyBurstEvent 與爆裂就緒發光同步納入 AST noBurst 封鎖；③ 常駐光環補齊 minAllyFamilyCount 條件判定（BS47-057 須 2 張以上光導 Spirit 才不可防禦）；④ BS74-063 計數鎖定（lockEnemyCountAt）改為嚴格禁止增減（含扣減）。"
  ]
},
{
  version: "6.9",
  date: "2026-11-24",
  title: "v6.9 修復懸浮「翻譯」按鈕被 ⚡Flash / ⚡加速 搶佔消失的 Bug ＋ T15 攻擊階段與防重疊自檢完整補齊",
  highlights: [
    "【根治「翻譯」按鈕偶發消失 Bug】修正 attachMiniTranslation 誤將已掛載的 ⚡Flash / ⚡加速 / ⚡發動 / 解除 / 顕現 按鈕當成「翻譯」按鈕而跳過建立的問題，並於翻面為蓋牌時一併清除所有頂部懸浮按鈕。",
    "【T15 自檢補齊 ATTACK 階段與手牌加速雙測】修正 T15 未切換至 ATTACK 階段導致 ⚡Flash 隱藏的假陽性，同步驗證「先更新 UI 再懸停」的真實順序下，戰場 翻譯＋⚡Flash 與手牌 翻譯＋⚡加速 皆完整顯示且零重疊。"
  ]
},
{
  version: "6.8",
  date: "2026-11-24",
  title: "v6.8 徹底修復卡牌頂部懸浮按鈕重疊（「翻譯」與「⚡Flash」「⚡加速」「⚡發動」「転醒」等全動態防重疊排版）",
  highlights: [
    "【卡牌頂部多按鈕動態自動排版引擎】新增統一的 layoutCardMiniButtons 自動量測排版機制，徹底根治「翻譯」與「⚡Flash」、「⚡加速」、「⚡發動」、「転醒」、「解除」、「顕現」、「使用」、「✨復活」任意 2~5 顆按鈕並存或橫置旋轉時互相遮蓋重疊的問題。",
    "【iPad / 手機預覽列補齊入口】在行動裝置卡片放大預覽底部操作列補齊「⚡ Flash」與「⚡ 加速」按鈕，並於自動化自檢新增 T15（懸浮多按鈕零重疊實測驗證）。"
  ]
},
{
  version: "6.7",
  date: "2026-11-24",
  title: "v6.7 根治新舊引擎 BP 光環雙重疊加 ＋ 戰場卡面 Lv/BP 徽章統一接軌 AST 單一計算源",
  highlights: [
    "【根治常駐 BP 光環雙倍疊加 Bug】修復舊版正則光環引擎（collectPlayerAuras / getCardEffectiveLvAndBp）與新版 v24 AST 計算層（BSComputedState）對同一張卡重複累加 bpDelta 的問題：幻境 BS69-011、BSC47-RV011 等具備 AST 常駐 BP 光環的卡片不再重複計算兩次（+5000BP 不再誤算成 +10000BP）。",
    "【卡面 Lv/BP 徽章統一單一資料源】戰場卡面顯示（renderCardStats）與 Lv/BP 變化動畫改為統一呼叫 window.getCardEffectiveLvAndBp（由 BSComputedState 輸出），確保 BS71-066、BS49-X07、BSC49-XV11、BS69-011、BSC47-RV011 及 Flash 增減 BP 均能即時精準顯示於卡面並隨階段自動切換。"
  ]
},
{
  version: "6.6",
  date: "2026-11-24",
  title: "v6.6 自檢除錯修補：26 張常駐光環自動階段限定引擎補強 ＋ T04/T07 動態取樣與原初測試卡補齊",
  highlights: [
    "【引擎常駐光環階段守門補強】getActiveContinuousEffects 自動從效果標題推斷『攻擊階段』／『主要階段』限定（無須重導 JSON，立即為 BS69-011、BS73-AX03、BS74-X09、BS70-040、BSC49-XV05 等 26 張常駐卡補上嚴格階段過濾）。",
    "【T04 / T07 自檢案例與專用實測牌組修正】修正 T04 誤將 Cost 4 的 BS55-060 當作 Cost 3 的測試假設（改動態自卡池挑選真實鎖定 Cost 與非鎖定 Cost Spirit 驗證）；修正 T07 誤將「眷属・爬獣」BS69-004 當作「原初」Spirit（改動態挑選真實「原初」Spirit 並將 BS69-008／BS69-X01 追加進專用測試牌組，絕不刪除舊卡），同時加測 BS69-011 主要階段自動退場驗證。"
  ]
},
{
  version: "6.5",
  date: "2026-11-24",
  title: "v6.5 內建「🤖 瀏覽器自動化規則自檢工具」：14 項實機引擎沙盒驗證 ＋ 一鍵 PASS/FAIL 報告匯出",
  highlights: [
    "【瀏覽器內建自動化自檢引擎】在「🗂️ 卡組庫」與「🧪 實測驗證專用測試牌組清單」加入「🤖 自動跑一輪自檢」按鈕，於完全隔離的記憶體沙盒內自動擺場、執行 14 項真實引擎斷言測試（涵蓋 AST v24 完整性、常駐光環過濾、離場留場替換、對手破壞連動、幻境反擊抽牌、跨回合跳主要階段、手元同費封鎖、手牌加速／廢棄區 Flash 與動態改費），測完自動無痕還原對局狀態。",
    "【即時進度條與一鍵複製報告】逐項顯示 PASS / FAIL / SKIP 狀態、耗時（ms）與實測斷言數值，並提供「📋 複製報告」按鈕，發現異常時可一鍵貼回精準除錯。"
  ]
},
{
  version: "6.4",
  date: "2026-11-24",
  title: "v6.4 卡組庫新增「🧪 實測驗證專用測試牌組」：自動累積追加新測試卡、永不刪除舊卡、支援單鍵雙邊載入 P1+P2",
  highlights: [
    "【專用實測測試牌組自動建立與累積追加】開啟「🗂️ 卡組庫」時自動建立並置頂「🧪 實測驗證專用測試牌組」（固定 ID 同步雲端與本機），自動從卡池收錄 v6.2 與 v6.3 全部 48 張實測卡與對應轉醒 A/B 面；往後新增測試卡一律只追加合併，絕不刪除既有卡片。",
    "【單鍵雙邊載入 P1+P2】在專用測試牌組卡片上新增「⚡ 雙邊 P1+P2」按鈕，單人實測雙方互動（對手破壞、對手抽牌、對手防禦稅、疲勞防禦等）時可一鍵將測試牌組同時載入 P1 與 P2。",
    "【內建實測清單與手動批次追加卡號】點擊「📋 測試清單」即可對照每批測試卡的收錄狀態與操作提示，亦可隨時貼上任意卡號批次追加進測試牌組（同樣保證永不刪舊卡）。"
  ]
},
{
  version: "6.3",
  date: "2026-11-24",
  title: "v6.3 規則閉環大升級：6 項引擎觸發／攔截閉環 ＋ 手牌【加速】與廢棄區 Flash 快捷鈕 ＋ 全確認視窗半透明化",
  highlights: [
    "【事件與替換全面閉環】補齊 AFTER_ENEMY_DESTROYED（附帶 destroyedBP，修通 BSC49-054／BSC50-X01／CB11-019／PX20-01／SD49-X01）、AFTER_ENEMY_HAND_INCREASED（修通 BS73-032 幻境抽牌）、AFTER_ALLY_PLAY_OR_TURN 轉醒連動，並正式接入 BEFORE_CARD_LEAVE_FIELD 離場留場替換（BSC47-RV010(B)／BSC50-020）。",
    "【4 項戰鬥／手牌限制旗標實戰生效】正式攔截 cantAttackOrBlock（含 BSC49-XV09 指定 Cost 鎖攻防）、unblockable（不可防禦）、lockEnemyOpenhandCosts（BS69-X04 手元同費封鎖），並支援 canBlockExhausted 疲勞狀態直接點擊防禦（BS70-040／BS75-CX02 騎裝甲全白銀光環）。",
    "【手牌【加速】與廢棄區 Flash 快捷入口】攻擊階段於手牌【加速】卡上方顯示 ⚡加速 按鈕（BSC45-XV03／BSC45-XV05／BSC49-XV05／BSC49-XV12），廢棄區檢視窗內為復活型 Flash 卡（BSC50-XV03／BS57-X02）加上 ⚡發動 Flash 鈕，並支援合體 Brave（如 BSC50-020）顯示宿主 ⚡Flash。",
    "【全對局確認彈窗統一半透明毛玻璃化】將出牌付費、Core 歸還、神託確認、煌臨確認、設置創界神、牌組頂底與魂狀態彈窗全面升級為低遮蔽半透明毛玻璃風格，操作時不再遮擋戰場視野。"
  ]
},
{
  version: "6.2",
  date: "2026-11-24",
  title: "v6.2 修復抽牌階段特別效果（BS61-CP04 灼熱の谷 / BS60-074 溶岩海のエデラ砦）與階段視窗全新半透明化",
  highlights: [
    "【修復 BS61-CP04 灼熱の谷點擊選項無效】重寫抽牌階段特別效果解析與執行管線：點擊「灼熱の谷」後確實連抽 2 張牌（多張可疊加同時發動），隨後立即開啟半透明手牌選擇列捨棄 1 張手牌；並同步修復 BS60-074 溶岩海のエデラ砦（Lv2 抽 2 棄 1，Count 5+ 自動免捨棄）與手動點擊抽牌階段流程。",
    "【階段特別效果視窗全新半透明化】全面移除舊版全螢幕黑底遮罩彈窗（#bs-phase-action-modal），改用與 v5/v6 引擎一致的頂部浮動半透明毛玻璃橫幅（backdrop-filter + 金色漸層細線 + 滑鼠懸停掃光選項列），選擇時完整看清戰場與手牌。",
    "【補齊 BS61-CP04 幻境效果與選牌預覽】支援「對手以效果從空間增加 Core 時」自動觸發設置中灼熱の谷回收廢棄區 1 張純紅卡；半透明手牌選擇列新增滑鼠懸停大圖預覽。"
  ]
},
{
  version: "6.1",
  date: "2026-11-24",
  title: "v6.1 全面深度檢修：修復 7 大核心引擎 Bug ＋ 完整實作 16 項特殊規則 Modifier ＋ 幻境區隔離與 Flash 入口",
  highlights: [
    "【修復致命崩潰與歸屬反轉】修正 checkZeroBpStateBasedAction 殘留 ReferenceError (bs5Modifiers)；修正全域 ADD_MODIFIER 與 getHandCostDelta 歸屬方向，暴風雪牆LT／假面之魂／激覇ウォール／神盾ノ輝／巨人大帝XV 全面準確作用於正確陣營。",
    "【修復戰鬥完結與幻境區】selfIsAttacker 改讀事件 payload 保留之攻擊者 ID，修復 BS70-XV01、BSC45-XV01、BS55-TX02(B)、CB07-XX01 戰鬥完結燒血；常駐與觸發掃描納入表側幻境區並與場上效果嚴格隔離，表側幻境亦顯示 ⚡Flash 按鈕。",
    "【完整實作 16 項特殊規則 Modifier】支援條件型生命護盾（BS70-CP02 / BS73-079 / BSC50-041）、手牌費用＝生命值（BS70-079 / BSC50-036）、BP比拼勝出燒血（BS52-CP14）、抽牌階段抽2棄1（BS61-CP04）、防禦稅回底（BS73-AX03）、爆裂廢棄區稅（BS74-X09）、禁對手煌臨（BS67-073）、創界神Core保護（BS70-075）、繼承顏色（BSC50-XV05）、攻擊時發動防禦效果（BSC50-026）與無法防止（BSC50-XV01 / CB11-X01）。",
    "【每場遊戲 1 次連線同步】usedEffectsGame 正式納入房間狀態同步並下放至子節點，BS43-RVXX01／SD51-X02 等遊戲中 1 次分支嚴格鎖定不重複觸發。"
  ]
},
{
  version: "6.0",
  date: "2026-11-24",
  title: "v6.0 全自動規則引擎大重構：5 大底層硬傷根治、Magic/Flash/結束階段全解鎖、連線同步 Modifier ＋ 內建零手動 AI 自動編譯器",
  highlights: [
    "【根治 5 大底層引擎硬傷】停用 #region 19 重複契約域加計數鉤子；修正 BSComputedState 只掃描場上/創界神表側卡並實作 whileAttacking（攻擊期間條件，不再 24 小時誤鎖爆裂與結束階段）；將臨時 bs5Modifiers 納入房間連線即時同步。",
    "【解鎖 Magic 卡、22+ 張非創界神 Flash 與結束階段】施放 Magic 卡自動觸發〈主要〉/〈Flash〉AST 並於結算後送入廢棄區；場上具 Flash 效果卡牌於攻擊階段自動顯示「⚡Flash」按鈕；推進至結束階段自動發射 PHASE_OWN_END_START。",
    "【強化 AST VM 精準結算】補齊 MOVE_CORES 留 Core（BS44-088）、純魂Core回收（BS40-067）、自選數量 upTo、MOVE_CARDS 付費強化 costUpgrade（BS69-031），且 optional 效果一律顯示確認不再跳過吞牌。",
    "【修復離線編譯器 ＋ 內建 Gemini AI 自動編譯】修正離線編譯器「黄泉誤判黃色 / 放手元誤搜手元 / 剩餘卡牌誤返對手 / 故事文字誤判破壞」4 大 Bug；新增可選 Gemini API Key（存於本機），未來新增任意新卡存檔即自動由 AI 編譯並通過嚴格驗證，徹底零手動輸入。"
  ]
},
{
  version: "5.5",
  date: "2026-11-24",
  title: "v5.5 0/328 快取自癒、地卡顯現免 Core、主要步驟契約域/發動按鈕、去除常駐與神託誤彈、對手唯讀同步效果視窗與編譯前備份",
  highlights: [
    "【修復 0/328 效果庫快取脫鉤】當雲端效果庫版本 > 0 但本機快取結構化卡片數為 0 時自動觸發重拉自癒；導入結構化效果 JSON 後立即同步寫入記憶體並清除舊即時編譯快取。",
    "【地卡《大地顯現》完整支援（修復 PX26-19）】解析 C6 以上與大地顯現格式，地卡顯現免除場上／預備區剩餘 Core 維持門檻、落地不誤扣預備區 Core，並同步批次觸發顯現時＋配置時＋蓋亞契約域。",
    "【主要步驟主動起動系統（修復 BS70-CP01、PX26-19）】新增 MAIN_STEP_ACTIVATE 事件，己方主要階段於創界神顯示「✨ 契約域」按鈕、於場上地卡／戰魂顯示「⚡ 發動」按鈕。",
    "【徹底清除常駐減輕與真・神託誤彈】升級 BSRuleCompiler 剝除背景故事文字、過濾神託／復活／減輕滿足／標誌改色／手牌改費與純 ruleFlag 廢節點；修復火山配置時被計數 6+ 強化句誤鎖與目標對象誤選己方問題。",
    "【雙方即時唯讀同步效果介面】發動待機佇列、公開牌組檢索、選目標或返牌排序時，對手與觀戰者畫面同步顯示不可點擊的「👁️ 對手操作中」檢視視窗。",
    "【新增編譯前效果文字備份】於「🤖 一鍵自動編譯全卡池 (v20 AST)」旁新增「💾 導出編譯前文字備份」按鈕，隨時保留純文字備份與還原點。"
  ]
},
{
  version: "5.4",
  date: "2026-11-23",
  title: "v5.4 架構大瘦身重構（拆除 ~3,700 行舊版死碼）、修復攻擊階段雙重觸發、同步破壞事件批次與 AST v19 引擎升級",
  highlights: [
    "【架構大幅瘦身】徹底移除 #region 25 中已被 v5 引擎取代的 ~3,700 行舊版 v4.32 效果執行器死碼與多餘彈窗 DOM，並精簡舊版更新日誌，整體檔案體積縮減逾 200 KB（約 17%）。",
    "【修復雙重觸發與同步破壞批次】移除 #region 25 重複的攻擊階段開始觸發鉤子（改由 v5 BSGameBus.emitBatch 單一同步派發）；破壞離場時同步批次廣播 AFTER_CARD_DESTROYED、AFTER_OWN_NEXUS_DESTROYED 與新增的 AFTER_ENEMY_DESTROYED，支援同連鎖自選發動順序。",
    "【AST v19 規則引擎與 Modifier 補齊】升級 AST_SCHEMA_VERSION 至 19，新增即時完結戰鬥（BS63-090）、從廢棄區／手元區召喚來源追蹤（BS68-NX01、BS70-XV02）、煌臨元卡名條件（BS51-10THX04、BS75-X07）、指定 Lv 篩選（BS64-XV02），並接通雙體防禦、低費攻擊稅、維持 Lv Core+1、無視白抗、鎖定計數／生命、爆裂付費與禁結束回合等常時 Modifier。"
  ]
},
{
  version: "5.3",
  date: "2026-11-23",
  title: "v5.3 緊急修復更新日誌腳本語法錯誤與減輕／手牌變費正則換行錯誤（全面恢復 📜 日誌與手牌動態變費）",
  highlights: [
    "【修復 📜 日誌按鈕完全無反應】清除 v4.38 更新日誌字串中未跳脫雙引號導致整段 #region 21 腳本語法中止的問題。",
    "【修復 #region 13 正則表達式】修正手牌動態變費與場上光環改費模組中的正則換行與 \\b 跳脫，恢復標誌統計與 BS63-090／BSC45-XV06 全卡池變費。"
  ]
},
{
  version: "5.2",
  date: "2026-11-23",
  title: "v5.2 契約技去重扣費、同時誘發同步選序、友軍召喚／煌臨廣播與全卡池手牌動態變費引擎",
  highlights: [
    "【修復契約技雙重扣 Core】創界神技能按鈕已扣 Core 時，待機佇列執行 AST 不再重複檢查扣除（BS69-CX01、BS70-CP01、BSC47-CX01）。",
    "【同時誘發同步進佇列】實裝 BSGameBus.emitBatch 與即時重繪，地卡配置時與蓋亞契約域同步顯示供自選先後順序。",
    "【友軍召喚／煌臨廣播＋無時機框 Lv 編譯】新增 AFTER_ALLY_SUMMON／AFTER_ALLY_ADVENT，完整修復 BS63-081 審判の日 Lv2。",
    "【手牌／手元動態變費】支援卡名＋魂狀態＋煌臨元條件（BS63-090 變 4 Cost）、中文計數/生命條件、比例減費、攻擊階段 Flash 替代費用與 BSC45-XV06 對手手牌 Cost +2。"
  ]
},
{
  version: "5.1",
  date: "2026-11-23",
  title: "v5.1 底層規則引擎全面修復：階段/擁有者權限閘門、公開全顯示＋拖曳排序、煌臨/顯現支付實裝、戰鬥回復保護與橫幅加速",
  highlights: [
    "【事件權限閘門】嚴格驗證 phaseOwner 與 ALLY/ENEMY 歸屬，修正對手卡片在己方階段誤觸發。",
    "【公開卡牌全量顯示＋返回拖曳排序】公開牌組一律完整顯示全部卡牌，多張返牌提供 1→2→3 拖曳排序視窗。",
    "【煌臨／顯現支付條件與 Brave 視同 Spirit】強制檢核魂Core／創界神 Core 支付，未合體 Brave 同步視同 Spirit。"
  ]
},
{
  version: "5.0",
  date: "2026-11-23",
  title: "v5.0 四層通用 BS 規則引擎：GameBus 待機佇列 ＋ ComputedState 常時層 ＋ 10 原子 AST VM ＋ 全自動編譯器",
  highlights: [
    "【BSGameBus ＋ 10 原子 AST VM】整合 BEFORE/AFTER 事件與官方待機佇列，支援 SEQ / PAY_THEN / IF / CHOOSE / REPEAT 控制流與戰場紅光直點選目標。",
    "【BSComputedState ＋ 自動編譯】即時動態重算 BP / Lv / 標誌 / 裝甲與各式封鎖限制，新增或編輯卡片自動編譯 AST。"
  ]
},
{
  version: "4.0 – 4.39",
  date: "2026-11-22 ~ 11-23",
  title: "v4 系列里程碑：戰鬥動畫系統、魂狀態復活、爆裂發光提醒、結構化效果導入與光環連動",
  highlights: [
    "【戰鬥與魂狀態系統】實裝空間下方戰鬥操作列、BP 碰撞／生命值撞擊動畫、Lv/BP 數字滾動、契約牌魂狀態留場與復活、煌臨源單獨留場。",
    "【爆裂與結構化效果管線】實裝爆裂條件即時監聽發光提醒、公開檢索視窗、批次導入/匯出結構化效果 JSON 與 Firestore 防呆清洗。",
    "【最高 Lv 與 6 色標誌光環】實裝 getCardEffectiveLvAndBp 與 getCardSymbolColorSet，全面連動最高 Lv 光環與 6 色條件。"
  ]
},
{
  version: "3.7 – 3.24",
  date: "2026-11-20 ~ 11-21",
  title: "v3 系列里程碑：減輕標誌寶石、神託與出牌付費系統、幻境、階段追蹤列與手機/iPad 體驗最佳化",
  highlights: [
    "【完整 BS 核心機制】依序實裝煌臨、創界神技與域、顯現、減輕與標誌寶石統計、Magic 卡手牌施放、創界神神託自動偵測、出牌完整付費確認、公開卡牌排序與幻境系統。",
    "【階段列與常駐光環】實裝中央階段追蹤列、自動開局流程、階段限定常駐與期間限定 Buff 系統。",
    "【效能與跨裝置優化】完成 Firebase 增量同步快取、卡組庫封面與緊湊壓縮、手機模式超大戰場空間與觸控防誤捲動最佳化。"
  ]
}
];
function renderChangelogModal() {
const body = document.getElementById("changelog-body");
const badge = document.getElementById("changelog-current-ver");
if (badge && window.BS_APP_VERSION) badge.textContent = `v${window.BS_APP_VERSION}`;
if (!body) return;
body.innerHTML = "";
(window.BS_CHANGELOG || []).forEach((entry, idx) => {
const card = document.createElement("section");
card.className = "changelog-entry" + (idx === 0 ? " is-latest" : "");
const head = document.createElement("div");
head.className = "changelog-entry-head";
const left = document.createElement("div");
left.className = "flex items-center gap-2 flex-wrap";
const verSpan = document.createElement("span");
verSpan.className = "changelog-ver-pill";
verSpan.textContent = `v${entry.version}`;
const titleSpan = document.createElement("span");
titleSpan.className = "text-sm sm:text-base font-black text-[#f5efe6]";
titleSpan.textContent = entry.title || "";
left.append(verSpan, titleSpan);
if (idx === 0) {
const latestTag = document.createElement("span");
latestTag.className = "text-[10px] font-black bg-amber-950/90 border border-[#e0b25b] text-[#fde047] px-1.5 py-0.5 rounded-sm";
latestTag.textContent = "最新";
left.append(latestTag);
}
const dateSpan = document.createElement("span");
dateSpan.className = "text-xs font-bold text-[#a89f91]";
dateSpan.textContent = entry.date || "";
head.append(left, dateSpan);
card.append(head);
if (Array.isArray(entry.sections)) {
entry.sections.forEach(sec => {
const secWrap = document.createElement("div");
const h = document.createElement("div");
h.className = "changelog-group-title";
h.textContent = sec.heading || "";
const ul = document.createElement("ul");
ul.className = "changelog-list";
(sec.items || []).forEach(txt => {
const li = document.createElement("li");
li.textContent = txt;
ul.append(li);
});
secWrap.append(h, ul);
card.append(secWrap);
});
} else if (Array.isArray(entry.highlights) || Array.isArray(entry.items)) {
const ul = document.createElement("ul");
ul.className = "changelog-list";
(entry.highlights || entry.items || []).forEach(txt => {
const li = document.createElement("li");
li.textContent = txt;
ul.append(li);
});
card.append(ul);
}
body.append(card);
});
}
window.openChangelogModal = function () {
const modal = document.getElementById("changelog-modal");
if (!modal) return;
if (typeof hideCardPreview === "function") hideCardPreview();
renderChangelogModal();
modal.classList.remove("hidden");
};
window.closeChangelogModal = function () {
document.getElementById("changelog-modal")?.classList.add("hidden");
};
const modalEl = document.getElementById("changelog-modal");
if (modalEl) {
modalEl.addEventListener("pointerdown", e => {
if (e.target === modalEl) {
e.stopPropagation();
closeChangelogModal();
}
});
}
document.addEventListener("keydown", e => {
if (e.key === "Escape") closeChangelogModal();
});
})();
