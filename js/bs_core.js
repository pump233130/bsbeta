
function createHandSectionHTML(e,t,o) {
return` <div id="section-hand-${e}" class="h-[175px] hand-panel ${"p2"===e?"mb-1.5":"mt-1.5"} p-2 flex flex-col flex-none transition-all duration-300" ondrop="drop(event, 'hand-${e}')" ondragover="allowDrop(event)"> <div class="flex justify-between items-center mb-1 px-1 relative z-20 pointer-events-none"> <div class="text-[10px] font-extrabold tracking-widest text-[#c8aa76] uppercase" id="title-hand-${e}">${t}</div> <div class="flex items-center gap-1.5 pointer-events-auto"> <button id="btn-pin-hand-${e}" class="text-[9px] border border-[#c8aa76]/60 bg-[#c8aa76]/20 hover:bg-[#c8aa76] hover:text-black px-2 py-0.5 rounded-sm text-[#e0b25b] font-bold cursor-pointer transition-colors" onclick="toggleStickyHand()" title="開啟/關閉：上下捲動畫面時手牌常駐固定於畫面下方">📌 固定底部: ON</button> <button id="btn-toggle-hand-${e}" class="text-[9px] border border-[#b09466]/40 bg-black/60 hover:bg-[#c8aa76] hover:text-black px-2.5 py-0.5 rounded-sm text-[#dcd6cc] cursor-pointer transition-colors" onclick="toggleHand('${e}')">SHOW / HIDE</button> </div> </div> <div id="hand-${e}" class="flex-1 zone border-none flex flex-nowrap items-end justify-start gap-2 overflow-x-auto bg-transparent hand-zone custom-scrollbar ${o}" ondrop="drop(event, 'hand-${e}')" ondragover="allowDrop(event)"></div> </div>`
}
function createMainAreaHTML(e,t) {
const o=e.toUpperCase();
return` <div id="section-main-${e}" class="flex-none playmat-panel p-2.5 pt-7 grid grid-cols-[164px_1fr_164px] gap-2.5 relative transition-all duration-300"> <div class="player-status-badge" title="${o} 玩家在線狀態"> <span id="status-light-${e}" class="status-dot"></span> <span id="status-name-${e}" class="text-[9px] font-black text-[#dcd6cc] tracking-wider">${o}</span> </div> <div class="side-col-left flex flex-col gap-2"> <div class="counter-box relative flex-1 min-h-[150px] flex flex-col"> <div class="counter-title flex items-center justify-between pr-1"> <div class="flex items-center gap-1.5"> <span>Burst</span> <button class="text-[8px] border border-[#b09466]/45 bg-amber-950/50 hover:bg-[#c8aa76] hover:text-black text-[#e0b25b] px-1.5 py-0.5 rounded-sm font-black cursor-pointer transition-all shadow-sm" onclick="launchBurstFireworks('${e}')" title="向對手放射煙花特效">🎆 煙花</button> </div> <span id="val_${e}_burst_card_count" class="bg-black/70 border border-[#b09466]/40 text-[#e0b25b] px-2 py-0 rounded-sm text-[10px] font-black">0</span> </div> <div id="zone-burst-${e}" class="zone burst-zone custom-scrollbar flex-1 mt-1 text-stone-500 text-xs flex justify-center items-center" ondrop="drop(event, 'zone-burst-${e}')" ondragover="allowDrop(event)"></div> </div> <div id="life-box-${e}" class="counter-box relative flex-none" ondrop="dropOnCounterBox(event, '${e}', 'life')" ondragover="allowDrop(event)"> <div class="counter-title">Life</div> <button class="highlight-action-btn btn-take-life" onclick="takeLife('${e}')" title="扣減 1 點生命值並將 1 個 Core 移至預備區">⚡ TAKE</button> <div id="gems_${e}_life" class="core-gem-tray"></div> <div class="counter-value mt-0.5"> <button class="counter-btn" onclick="updateCounter('${e}_life', -1)">-</button> <span id="val_${e}_life">5</span> <button class="counter-btn" onclick="updateCounter('${e}_life', 1)">+</button> </div> <div class="soul-core-slot-wrap absolute bottom-1.5 right-2 z-50 flex items-center justify-center pointer-events-auto" id="slot_${e}_soul_life"></div> </div> <div id="reserve-box-${e}" class="counter-box relative flex-none" ondrop="dropOnCounterBox(event, '${e}', 'reserve')" ondragover="allowDrop(event)"> <div class="counter-title">Reserve</div> <button class="highlight-action-btn btn-pay-cost" onclick="payCost('${e}')" title="支付 1 個預備區 Core 至廢棄區">💎 PAY</button> <div id="gems_${e}_reserve" class="core-gem-tray"></div> <div class="counter-value mt-0.5"> <button class="counter-btn" onclick="updateCounter('${e}_reserve', -1)">-</button> <span id="val_${e}_reserve">3</span> <button class="counter-btn" onclick="updateCounter('${e}_reserve', 1)">+</button> </div> <div class="soul-core-slot-wrap absolute bottom-1.5 right-2 z-50 flex items-center justify-center pointer-events-auto" id="slot_${e}_soul_reserve"></div> </div> </div> <div id="field-${e}" class="zone field-zone relative overflow-hidden min-h-[370px]" ondrop="drop(event, 'field-${e}')" ondragover="allowDrop(event)"> <div class="field-label">${t}</div> <div id="victory-overlay-${e}" class="victory-banner hidden"> <div class="text-5xl font-black tracking-widest text-yellow-300 drop-shadow-[0_0_20px_rgba(250,204,21,1)]">VICTORY</div> <div class="text-sm font-bold text-white tracking-widest mt-1">${o} 獲勝！</div> </div> <div class="field-bottom-left-dock"> <div id="god-wrapper-${e}" class="god-zone-wrapper" ondrop="dropOnGodZone(event, '${e}')" ondragover="allowDrop(event)"> <div class="flex items-center justify-between gap-2 mb-1"> <div class="counter-title mb-0">創界神</div> <button class="compact-zone-button" onclick="openZoneModal('${e}', 'god')">檢視</button> <button id="btn-toggle-god-${e}" class="text-[9px] text-[#c8bea8] hover:text-white border border-[#b09466]/40 bg-black/60 hover:bg-[#c8aa76] hover:text-black px-2 py-0.5 rounded-sm leading-tight cursor-pointer transition-colors" onclick="toggleGodZone('${e}')" title="收起 / 展開創界神區域">▼</button> </div> <div id="zone-god-${e}" class="zone god-zone custom-scrollbar"></div> </div> <div id="openhand-wrapper-${e}" class="openhand-zone-wrapper" ondrop="drop(event, 'zone-openhand-${e}')" ondragover="allowDrop(event)"> <div class="flex items-center justify-between gap-2 mb-1"> <div class="counter-title mb-0 flex items-center gap-1.5"> <span>手元區</span> <span id="val_${e}_openhand_card_count" class="bg-black/70 border border-[#b09466]/40 text-[#e0b25b] px-1.5 py-0 rounded-sm text-[9px] font-black">0</span> </div> <button class="compact-zone-button" onclick="openZoneModal('${e}', 'openhand')">檢示</button> <button id="btn-toggle-openhand-${e}" class="text-[9px] text-[#c8bea8] hover:text-white border border-[#b09466]/40 bg-black/60 hover:bg-[#c8aa76] hover:text-black px-2 py-0.5 rounded-sm leading-tight cursor-pointer transition-colors" onclick="toggleOpenHandZone('${e}')" title="收起 / 展開手元區">▼</button> </div> <div id="zone-openhand-${e}" class="zone openhand-zone custom-scrollbar"></div> </div> </div> </div> <div class="side-col-right flex flex-col gap-2"> <div id="count-box-${e}" class="counter-box relative flex-none py-1 px-2 flex items-center justify-between" ondrop="dropOnCounterBox(event, '${e}', 'count')" ondragover="allowDrop(event)"> <div class="counter-title mb-0 text-[9px]">Count</div> <div class="counter-value text-xs gap-1.5"> <button class="counter-btn w-3.5 h-3.5 text-[10px]" onclick="updateCounter('${e}_count', -1)">-</button> <span id="val_${e}_count" class="min-w-[14px]">0</span> <button class="counter-btn w-3.5 h-3.5 text-[10px]" onclick="updateCounter('${e}_count', 1)">+</button> </div> <div class="soul-core-slot-wrap soul-core-slot-count relative z-50 flex items-center justify-center min-w-[20px] pointer-events-auto" id="slot_${e}_soul_count"></div> </div> <div id="deck-box-${e}" class="counter-box relative flex-none flex flex-col" ondrop="dropOnDeck(event, '${e}')" ondragover="allowDrop(event)" title="可將卡牌拖曳至此放回牌組頂或底；點擊卡背直接抽牌"> <div class="counter-title">Deck</div>\n                        \x3c!-- 電腦 / iPad 模式原本的完整獨立按鈕 --\x3e <button class="small-action-btn contract-deck-button" onclick="openContractCards('${e}')">契約</button> <input type="file" id="import-zip-${e}" accept=".zip" class="hidden" onchange="importZip(event, '${e}')"> <div class="flex gap-1 mt-1 mb-0.5 pc-ipad-only-ui"> <button class="action-btn" onclick="shuffleDeck('${e}')">洗牌</button> <button class="action-btn" onclick="openZoneModal('${e}', 'deck')">VIEW</button> </div> <div class="deck-cardback-visual cursor-grab active:cursor-grabbing" id="deck-visual-${e}" draggable="true" title="單擊抽 1 張牌至手牌；或按住直接拖動牌組頂第一張卡（正面）到任意區域"> <div class="deck-cardback-emblem">BS</div> <div class="deck-cardback-count transition-transform pointer-events-none" id="val_${e}_deck_count">0</div> </div> <button class="action-btn mb-0.5" onclick="deployTop('${e}')">公開卡牌</button> <div class="flex gap-1 pc-ipad-only-ui"> <button class="action-btn" onclick="drawCard('${e}', 'top')">抽牌組頂</button> <button class="action-btn" onclick="drawCard('${e}', 'bottom')">抽牌組底</button> </div>\n                        \x3c!-- 手機模式專屬：將其他不常用牌組功能整合為單一大按鈕 --\x3e <button class="action-btn phone-only-ui bg-[#c8aa76]/20 border-[#c8aa76]/70 text-[#e0b25b]" onclick="openDeckActionMenu('${e}')">⚙️ 牌組選單</button> </div> <div id="trash-card-box-${e}" class="counter-box relative flex-1 flex flex-col gap-1.5"> <div class="counter-title flex items-center justify-center gap-1.5"> <span>Trash</span> <span id="val_${e}_trash_card_count" class="bg-black/70 border border-[#b09466]/40 text-[#e0b25b] px-2 py-0 rounded-sm text-[10px] font-black">0</span> </div>\n                        \x3c!-- 電腦 / iPad 模式原本的 VIEW 按鈕 --\x3e <button class="small-action-btn pc-ipad-only-ui" onclick="openZoneModal('${e}', 'trash')">VIEW</button>\n                        \x3c!-- 手機模式專屬：大顆整合選單按鈕 --\x3e <button class="phone-only-ui text-xs border border-[#c8aa76]/75 bg-black/85 hover:bg-[#c8aa76] hover:text-black text-[#e0b25b] py-1.5 px-2 rounded-sm font-black cursor-pointer transition-colors w-full" onclick="openTrashActionMenu('${e}')">⚙️ 廢棄/除外選單</button> <div id="zone-trash-${e}" class="zone stack-zone flex-1 mt-0.5 text-stone-600 text-xs cursor-pointer" onclick="openZoneModal('${e}', 'trash')" ondrop="drop(event, 'zone-trash-${e}')" ondragover="allowDrop(event)" title="點擊檢視 Trash 廢棄區卡牌"> <span class="pointer-events-none select-none text-lg font-bold text-stone-600/80">0</span> </div>\n                        \x3c!-- 電腦 / iPad 模式原本的除外區完整按鈕列 --\x3e <div id="exclude-card-box-${e}" class="bg-black/50 border border-[#b09466]/30 hover:border-[#c8aa76] transition-colors px-2 py-1 flex items-center justify-between gap-1 relative rounded-sm" ondrop="drop(event, 'zone-exclude-${e}')" ondragover="allowDrop(event)" title="可將卡牌直接拖曳至此處除外"> <div class="flex items-center gap-1.5"> <span class="text-[9px] font-bold text-[#c8bea8]">除外區</span> <span id="val_${e}_exclude_card_count" class="bg-black/70 border border-[#b09466]/40 text-[#e0b25b] px-1.5 py-0 rounded-sm text-[9px] font-black">0</span> </div> <div class="flex items-center gap-1 pc-ipad-only-ui"> <button class="text-[8px] border border-[#b09466]/40 bg-black/60 hover:bg-[#c8aa76] hover:text-black px-2 py-0.5 rounded-sm text-[#dcd6cc] cursor-pointer transition-colors" onclick="openZoneModal('${e}', 'exclude')">VIEW</button> <button class="text-[8px] border border-[#b09466]/40 bg-[#c8aa76]/20 hover:bg-[#c8aa76] px-2 py-0.5 rounded-sm text-[#e0b25b] hover:text-black cursor-pointer font-bold transition-colors" onclick="moveAllTrashToExclude('${e}')" title="將 Trash 所有卡片移至除外區">全除外</button> </div> <button class="phone-only-ui text-[11px] text-[#e0b25b] font-black px-1.5 py-0.5 border border-[#c8aa76]/50 rounded-sm bg-black/70" onclick="openZoneModal('${e}', 'exclude')">檢視</button> <div id="zone-exclude-${e}" class="zone exclude-mini-zone hidden"></div> </div> </div> <div id="trash-core-box-${e}" class="counter-box relative flex-none" ondrop="dropOnCounterBox(event, '${e}', 'trash')" ondragover="allowDrop(event)"> <div class="flex items-center justify-between gap-1 mb-0.5 pc-ipad-only-ui"> <div class="counter-title mb-0 text-[9.5px] tracking-wider whitespace-nowrap">TRASH</div> <div class="flex items-center gap-1"> <button class="text-[7.5px] border border-[#b09466]/40 bg-black/45 hover:bg-[#c8aa76] hover:text-black px-1.5 py-0.5 rounded-sm text-[#dcd6cc] cursor-pointer transition-colors leading-none" onclick="recoverCore('${e}')" title="將 1 個 Core 移回預備區">↺1</button> <button class="text-[7.5px] border border-[#b09466]/40 bg-black/45 hover:bg-[#c8aa76] hover:text-black px-1.5 py-0.5 rounded-sm text-[#dcd6cc] cursor-pointer font-bold transition-colors leading-none" onclick="recoverAllCores('${e}')" title="將所有 Trash Core 移回預備區">ALL</button> <button class="text-[7.5px] px-1.5 py-0.5 font-black cursor-pointer btn-refresh-state leading-none" onclick="refreshState('${e}')" title="回復狀態：Trash Core 全回預備區 + 預備區 Core+1 + 抽 1 張卡 + 場上橫置卡牌全部轉正">⟳ 回復</button> </div> </div>\n                        \x3c!-- 2. 手機模式專屬：緊湊不重疊的「TRASH + ALL」與「⟳ 回復」按鈕 --\x3e <div class="phone-only-ui flex-col gap-1 mb-0.5 w-full"> <div class="flex items-center justify-between w-full gap-1"> <span class="counter-title mb-0">TRASH</span> <button class="text-[10px] border border-[#b09466]/60 bg-black/80 text-[#e5dccb] px-1.5 py-0.5 rounded-sm font-black leading-tight whitespace-nowrap" onclick="recoverAllCores('${e}')">ALL</button> </div> <button class="w-full py-1 text-[11px] font-black cursor-pointer btn-refresh-state rounded-sm leading-tight" onclick="refreshState('${e}')">⟳ 回復</button> </div> <div id="gems_${e}_trash_core" class="core-gem-tray mt-0.5"></div> <div class="counter-value mt-0.5"> <button class="counter-btn" onclick="updateCounter('${e}_trash_core', -1)">-</button> <span id="val_${e}_trash_core">0</span> <button class="counter-btn" onclick="updateCounter('${e}_trash_core', 1)">+</button> </div> <div class="soul-core-slot-wrap absolute bottom-1.5 right-2 z-50 flex items-center justify-center pointer-events-auto" id="slot_${e}_soul_trash"></div> </div> </div> </div>`
}
!function() {
const e=document.getElementById("playmat-root");
e&&(e.innerHTML='<div id="playmat-scale-outer"><div id="playmat-scale-stage">'+createHandSectionHTML("p2","Opponent Hand (P2)","opponent-hand")+createMainAreaHTML("p2","OPPONENT")+' <div id="center-core-bar" class="center-core-divider"> <div id="center-divider-hud-box" class="center-divider-hud" ondrop="dropOnCenterSpace(event)" ondragover="allowDrop(event)" title="將卡牌或區域的 Core 拖曳至此處即可移除回空間"> <span id="turn-counter-badge" class="text-[10px] sm:text-[11px] font-black tracking-wider text-[#e0b25b] bg-black/65 border border-[#b09466]/45 px-2 py-0.5 rounded-sm whitespace-nowrap">回合 1</span> <span class="h-3 w-[1px] bg-[#b09466]/45"></span> <div class="flex items-center gap-2"> <div id="center-core-spawner" class="center-core-spawner" draggable="true" title="拖動此實體藍色水晶 Core 到卡牌/區域可 +1 Core；將其他 Core 拖回此處可移除至空間"></div> <span class="text-[10px] font-bold tracking-wider text-[#a89f91]">空間 CORE (拖出+1 / 拖入移除)</span> </div> <span class="h-3 w-[1px] bg-[#b09466]/45"></span> <button id="btn-end-turn-phase" type="button" class="text-[10px] sm:text-[11px] font-black tracking-wider bg-[#c8aa76]/20 hover:bg-[#c8aa76] text-[#e0b25b] hover:text-black border border-[#c8aa76]/70 px-2.5 py-0.5 rounded-sm cursor-pointer transition-colors whitespace-nowrap" onclick="advanceNextPhaseOrEndTurn()" title="推進至下個階段；到達結束階段後點擊即結束回合">Core 階段 ➔</button> </div> </div>'+createMainAreaHTML("p1","YOU")+createHandSectionHTML("p1","Player Hand (P1)","")+"</div></div>")
}
();
let boardScale=1;
const BASE_BOARD_WIDTH=960,PHONE_BOARD_WIDTH=640;
function getActiveBaseBoardWidth() {
return void 0!==deviceMode&&"PHONE"===deviceMode?640:960
}
function updateHandOverlapLayout() {
const e=getActiveBaseBoardWidth();
const isPhone="PHONE"===deviceMode;
["p1","p2"].forEach(t=> {
const o=document.getElementById(`hand-${t}`),a=document.getElementById(`section-hand-${t}`);
if(!o||!a)return;
const n=Array.from(o.querySelectorAll(".card")),r=n.length,s=a.classList.contains("sticky-bottom-hand");
const phoneSticky=isPhone&&s;
const cardW=phoneSticky?74:100;
const l=phoneSticky?Math.max(260,window.innerWidth-10):(s?Math.floor((window.innerWidth-12)/(boardScale||1)):e);
if(phoneSticky) {
a.style.maxWidth=`${l}px`,a.style.width=`${l}px`,a.style.minWidth="0px";
} else if(s) {
a.style.maxWidth=`${l}px`,a.style.width="max-content",a.style.minWidth="340px";
} else {
a.style.maxWidth="100%",a.style.width="100%",a.style.minWidth="100%";
}
if(r<=1)return o.style.setProperty("--hand-card-gap","6px"),void n.forEach((e,t)=> {
e.style.zIndex=String(10+t)
});
const d=l-(phoneSticky?22:36);
if(cardW*r+6*(r-1)<=d)o.style.setProperty("--hand-card-gap","6px");
else {
const gap=Math.max(-(cardW-14),Math.floor((d-cardW*r)/(r-1)));
o.style.setProperty("--hand-card-gap",`${gap}px`)
}
n.forEach((e,t)=> {
e.style.zIndex=String(10+t)
})
})
}
function syncPinnedHandGeometry() {
const e=document.getElementById("playmat-root");
const isPhone="PHONE"===deviceMode;
[document.getElementById("section-hand-p1"),document.getElementById("section-hand-p2")].forEach(h=> {
if(!h)return;
if(h.classList.contains("sticky-bottom-hand")) {
h.style.transform=isPhone?"translateX(-50%)":`translateX(-50%) scale(${boardScale})`;
} else {
h.style.transform="";
}
}),updateHandOverlapLayout(),layoutCompactZones();
if(e) {
e.style.paddingBottom=isBottomHandPinned?(isPhone?"146px":`${Math.round(188*boardScale)+14}px`):"12px";
}
}
let lastResponsiveGeometry="";
function responsiveGeometryKey(e,t) {
return[e.clientWidth,e.clientHeight,e.getBoundingClientRect().top,t.offsetHeight,window.innerHeight,deviceMode,gameState.viewMode,isBottomHandPinned].join(":")
}
function updatePlaymatResponsiveScale() {
const e=document.getElementById("playmat-root"),t=document.getElementById("playmat-scale-outer"),o=document.getElementById("playmat-scale-stage"),a=document.getElementById("section-main-p1"),n=document.getElementById("section-main-p2");
if(!e||!t||!o)return;
if(responsiveGeometryKey(e,o)===lastResponsiveGeometry)return;
const r=getActiveBaseBoardWidth();
o.style.minWidth=`${r}px`,o.style.minHeight="0px",a&&(a.style.flex="0 0 auto"),n&&(n.style.flex="0 0 auto");
const s=Math.max(280,e.clientWidth),l=isBottomHandPinned?Math.round(182*Math.min(1,s/r)):12,d=Math.max(320,window.innerHeight-e.getBoundingClientRect().top-l);
if(s<r) {
boardScale=Number((s/r).toFixed(4)),o.style.width=`${r}px`;
const e=Math.floor(d/boardScale);
e>o.offsetHeight&&(o.style.minHeight=`${e}px`,a&&(a.style.flex="1 1 auto"),n&&(n.style.flex="1 1 auto")),o.style.transform=`scale(${boardScale})`,t.style.width=`${s}px`,t.style.height=`${Math.ceil(o.offsetHeight*boardScale)}px`
}
else boardScale=1,o.style.width="100%",d>o.offsetHeight&&(o.style.minHeight=`${d}px`,a&&(a.style.flex="1 1 auto"),n&&(n.style.flex="1 1 auto")),o.style.transform="none",t.style.width="100%",t.style.height=`${o.offsetHeight}px`;
syncPinnedHandGeometry(),lastResponsiveGeometry=responsiveGeometryKey(e,o)
}
const localSeatId="seat_"+Math.random().toString(36).substring(2,10)+"_"+Date.now(),gameState= {
p1_life:5,p1_reserve:3,p1_count:0,p1_trash_core:0,p2_life:5,p2_reserve:3,p2_count:0,p2_trash_core:0,cards: {
},p1Deck:[],p2Deck:[],soulCoreLocation: {
p1:"reserve",p2:"reserve"
},zoneCollapsed: {
god_p1:!1,god_p2:!1,openhand_p1:!1,openhand_p2:!1
},lastShuffle:null,lastLottery:null,lastActionEffect:null,lastPhaseBanner:null,lotteryPendingWinner:null,lotteryUsed:!1,currentPhase:"START",activeTurnPlayer:"p1",isFirstTurn:!0,activeBattle:null,tempBuffs:[],usedEffectsTurn:{},usedEffectsGame:{},oracleWindows:{p1:null,p2:null},revealWindows:{p1:null,p2:null},pendingHandPick:null,bs5LiveHud:null,bs5Modifiers:[],__bs5SkipNextTurnFor:null,seats: {
p1:null,p2:null
},seatNames: {
p1:"",p2:""
},viewMode:"SPECTATOR"
};
window.gameState=gameState;
let controlMode="PC",deviceMode="PC",activePreviewCardId=null,activePreviewTargetEl=null,previewCardScale=1,isBottomHandPinned=!0;
const FULL_MANUAL_STORAGE_KEY="bs_full_manual_mode_v1";
let fullManualMode=(()=>{try{return localStorage.getItem(FULL_MANUAL_STORAGE_KEY)==="1"}catch(e){return !1}})();
window.isFullManualMode=function(){return Boolean(fullManualMode)};
function syncFullManualModeUI(){
if(document.body)document.body.classList.toggle("bs-full-manual-mode",fullManualMode);
const btn=document.getElementById("btn-full-manual-toggle");
if(btn){
btn.textContent=fullManualMode?"🖐️ 完全手動: ON":"🖐️ 完全手動: OFF";
btn.setAttribute("aria-pressed",fullManualMode?"true":"false");
btn.classList.toggle("is-active",fullManualMode);
}
}
window.setFullManualMode=function(enabled,opts={}){
fullManualMode=Boolean(enabled);
try{localStorage.setItem(FULL_MANUAL_STORAGE_KEY,fullManualMode?"1":"0")}catch(e){}
if(fullManualMode){
typeof window.cancelPlayPayment==="function"&&window.cancelPlayPayment();
typeof window.closePlayPayConfirmModal==="function"&&window.closePlayPayConfirmModal();
typeof window.cancelMagicPayment==="function"&&window.cancelMagicPayment();
typeof window.closeOracleTriggerConfirm==="function"&&window.closeOracleTriggerConfirm();
typeof window.closeOracleHandConfirm==="function"&&window.closeOracleHandConfirm();
typeof window.closeAdventConfirmModal==="function"&&window.closeAdventConfirmModal();
typeof window.cancelManifestSelection==="function"&&window.cancelManifestSelection();
typeof window.closeSoulStateConfirmModal==="function"&&window.closeSoulStateConfirmModal();
typeof closeGodConfirmModal==="function"&&closeGodConfirmModal();
typeof window.clearAllReadyBursts==="function"&&window.clearAllReadyBursts();
typeof window.clearAllManualFallbackReminders==="function"&&window.clearAllManualFallbackReminders();
gameState.activeBattle=null;
gameState.pendingHandPick=null;
Object.values(gameState.cards).forEach(c=>{if(c&&c.battleState)c.battleState=""});
}
syncFullManualModeUI();
if(!opts?.skipUI&&typeof updateAllUI==="function")updateAllUI();
return fullManualMode;
};
window.toggleFullManualMode=function(){
const next=window.setFullManualMode(!fullManualMode);
if(!window.__bsSandboxSilent&&typeof showNotice==="function"){
showNotice(next
?"🖐️ 已開啟「完全手動模式：ON」：擺卡上場／創界神／幻境／合體全部免付費，停用所有自動效果、神託加 Core 與自動階段，純手動操作桌面。"
:"🤖 已關閉「完全手動模式：OFF」：已恢復全自動規則引擎、出牌支付與神託系統。");
}
return next;
};
syncFullManualModeUI();
const cardImageCache= {
},cardHighResCache= {
};
function releaseCardImage(e,t=!1) {
cardHighResCache[e]&&URL.revokeObjectURL(cardHighResCache[e]),delete cardHighResCache[e],t||delete cardImageCache[e]
}
let draggedCard=null,draggedSoulOwner=null,draggedGodCoreCardId=null,draggedZoneCoreInfo=null,isDraggingCenterCore=!1,zOrderCounter=1,isSyncing=!1,currentModalInfo=null,pendingDeckDrop=null,pendingGodDrop=null,lastSeenShuffleTime=Date.now(),lastSeenLotteryTime=Date.now(),lastSeenActionEffectTime=Date.now(),lastRenderedViewMode=null,isLotteryRunning=!1,lotteryStepTimer=null;
Object.defineProperty(window,"isSyncing",{configurable:!0,get(){return isSyncing},set(e){isSyncing=Boolean(e)}});
const shuffleFlashTimers= {
p1:null,p2:null
},zeroLifeTimers= {
p1:null,p2:null
},counterPopTimers=new WeakMap,BGM_VIDEO_ID="lco0dtB7Zu0",BGM_PLAYLIST_ID="PLF7xYcaSuflRdYfg-txshJhUJ8OMPYax7";
let ytBgmPlayer=null,isBgmReady=!1,isBgmPlaying=!1,bgmVolume=40,pendingBgmPlay=!1,isBgmMiniVideoVisible=!1,audioCtx=null;
function playSfx(e) {
try {
audioCtx||(audioCtx=new(window.AudioContext||window.webkitAudioContext)),"suspended"===audioCtx.state&&audioCtx.resume();
const t=audioCtx.currentTime;
"lotteryWin"===e?[523.25,659.25,783.99,1046.5].forEach((e,o)=> {
const a=audioCtx.createOscillator(),n=audioCtx.createGain();a.type="triangle",a.frequency.setValueAtTime(e,t+.08*o),n.gain.setValueAtTime(.001,t+.08*o),n.gain.exponentialRampToValueAtTime(.18,t+.08*o+.02),n.gain.exponentialRampToValueAtTime(.001,t+.08*o+.38),a.connect(n),n.connect(audioCtx.destination),a.start(t+.08*o),a.stop(t+.08*o+.4)
}):"seatJoin"===e?[587.33,880].forEach((e,o)=> {
const a=audioCtx.createOscillator(),n=audioCtx.createGain();a.type="sine",a.frequency.setValueAtTime(e,t+.09*o),n.gain.setValueAtTime(.001,t+.09*o),n.gain.exponentialRampToValueAtTime(.2,t+.09*o+.02),n.gain.exponentialRampToValueAtTime(.001,t+.09*o+.32),a.connect(n),n.connect(audioCtx.destination),a.start(t+.09*o),a.stop(t+.09*o+.34)
}):"seatLeave"===e&&[783.99,523.25].forEach((e,o)=> {
const a=audioCtx.createOscillator(),n=audioCtx.createGain();a.type="sine",a.frequency.setValueAtTime(e,t+.09*o),n.gain.setValueAtTime(.001,t+.09*o),n.gain.exponentialRampToValueAtTime(.18,t+.09*o+.02),n.gain.exponentialRampToValueAtTime(.001,t+.09*o+.32),a.connect(n),n.connect(audioCtx.destination),a.start(t+.09*o),a.stop(t+.09*o+.34)
})
}
catch(e) {
}
}
let isTopHeaderVisible=!0;
function toggleTopHeader(e=null) {
const t=document.getElementById("main-top-header"),o=document.getElementById("top-header-toggle-btn");
t&&o&&(isTopHeaderVisible="boolean"==typeof e?e:!isTopHeaderVisible,isTopHeaderVisible?(t.classList.remove("hidden"),o.classList.add("header-tab-hidden")):(t.classList.add("hidden"),o.classList.remove("header-tab-hidden")),setTimeout(()=> {
refreshAllFieldCardsPosition()
},60))
}
function toggleBgmMiniVideo(e=null) {
const t=document.getElementById("yt-bgm-host"),o=document.getElementById("btn-bgm-pip");
t&&(isBgmMiniVideoVisible="boolean"==typeof e?e:!isBgmMiniVideoVisible,isBgmMiniVideoVisible?(t.style.opacity="1",t.style.pointerEvents="auto",o&&o.classList.add("text-sky-300")):(t.style.opacity="0.002",t.style.pointerEvents="none",o&&o.classList.remove("text-sky-300")))
}
function loadYouTubeBgmApi() {
if(window.YT&&window.YT.Player)return void initYouTubeBgmPlayer();
if(document.getElementById("yt-iframe-api-script"))return;
const e=document.createElement("script");
e.id="yt-iframe-api-script",e.src="https://www.youtube.com/iframe_api",document.head.appendChild(e)
}
function initYouTubeBgmPlayer() {
if(ytBgmPlayer||!window.YT||!window.YT.Player)return;
const e= {
autoplay:0,controls:1,disablekb:1,fs:0,loop:1,listType:"playlist",list:BGM_PLAYLIST_ID,playlist:BGM_VIDEO_ID,modestbranding:1,playsinline:1,rel:0
};
window.location.protocol.startsWith("http")&&(e.origin=window.location.origin),ytBgmPlayer=new window.YT.Player("yt-bgm-player", {
height:"160",width:"240",videoId:BGM_VIDEO_ID,playerVars:e,events: {
onReady:e=> {
isBgmReady=!0;try {
e.target.setLoop(!0),e.target.unMute(),e.target.setVolume(bgmVolume),pendingBgmPlay&&(pendingBgmPlay=!1,e.target.playVideo(),isBgmPlaying=!0,updateBgmControlsUI())
}
catch(e) {
}
},onStateChange:e=> {
if(e.data===window.YT.PlayerState.ENDED)try {
e.target.seekTo(0),e.target.playVideo()
}
catch(e) {
}
else if(e.data===window.YT.PlayerState.PLAYING) {
try {
e.target.unMute(),e.target.setVolume(bgmVolume)
}
catch(e) {
}
isBgmPlaying=!0,updateBgmControlsUI()
}
else e.data===window.YT.PlayerState.PAUSED&&(isBgmPlaying=!1,updateBgmControlsUI())
},onError:()=> {
try {
ytBgmPlayer&&"function"==typeof ytBgmPlayer.loadVideoById&&ytBgmPlayer.loadVideoById(BGM_VIDEO_ID)
}
catch(e) {
}
}
}
})
}
function updateBgmControlsUI() {
const e=document.getElementById("btn-bgm-toggle"),t=document.getElementById("bgm-volume-label"),o=document.getElementById("bgm-volume-slider");
t&&(t.innerText=`${bgmVolume}%`),o&&String(o.value)!==String(bgmVolume)&&(o.value=bgmVolume),e&&(isBgmPlaying?(e.innerText="🎵 BGM ON",e.className="text-[11px] text-sky-300 hover:text-white font-bold cursor-pointer transition-colors flex items-center gap-1 whitespace-nowrap"):(e.innerText="🔇 BGM OFF",e.className="text-[11px] text-slate-400 hover:text-white font-bold cursor-pointer transition-colors flex items-center gap-1 whitespace-nowrap"))
}
function toggleBgmPlayback() {
if(loadYouTubeBgmApi(),isBgmPlaying) {
if(isBgmPlaying=!1,pendingBgmPlay=!1,isBgmReady&&ytBgmPlayer&&"function"==typeof ytBgmPlayer.pauseVideo)try {
ytBgmPlayer.pauseVideo()
}
catch(e) {
}
updateBgmControlsUI()
}
else {
if(isBgmPlaying=!0,toggleBgmMiniVideo(!0),isBgmReady&&ytBgmPlayer&&"function"==typeof ytBgmPlayer.playVideo)try {
ytBgmPlayer.unMute(),ytBgmPlayer.setVolume(bgmVolume),ytBgmPlayer.playVideo()
}
catch(e) {
}
else pendingBgmPlay=!0;
updateBgmControlsUI()
}
}
function changeBgmVolume(e) {
if(bgmVolume=Math.max(0,Math.min(100,parseInt(e,10)||0)),isBgmReady&&ytBgmPlayer&&"function"==typeof ytBgmPlayer.setVolume)try {
ytBgmPlayer.setVolume(bgmVolume),0===bgmVolume?ytBgmPlayer.mute():ytBgmPlayer.unMute()
}
catch(e) {
}
updateBgmControlsUI()
}
function setControlMode(e) {
"PHONE"===e||"MOBILE"===e?(deviceMode="PHONE",controlMode="MOBILE"):"IPAD"===e?(deviceMode="IPAD",controlMode="MOBILE"):(deviceMode="PC",controlMode="PC");
const t=document.getElementById("btn-mode-pc"),o=document.getElementById("btn-mode-ipad"),a=document.getElementById("btn-mode-phone"),n="text-[10px] sm:text-[11px] px-2 py-0.5 sm:py-1 rounded-sm bg-[#c8aa76] text-black font-bold cursor-pointer transition-all whitespace-nowrap",r="text-[10px] sm:text-[11px] px-2 py-0.5 sm:py-1 rounded-sm bg-transparent text-[#a89f91] hover:text-white cursor-pointer transition-all whitespace-nowrap";
document.body.classList.toggle("mobile-mode","MOBILE"===controlMode),document.body.classList.toggle("phone-mode","PHONE"===deviceMode),["section-main-p1","section-main-p2"].forEach(id=>{const p=document.getElementById(id);if(p){p.classList.toggle("grid-cols-[92px_1fr_92px]","PHONE"===deviceMode);p.classList.toggle("grid-cols-[164px_1fr_164px]","PHONE"!==deviceMode);}}),t&&(t.className="PC"===deviceMode?n:r),o&&(o.className="IPAD"===deviceMode?n:r),a&&(a.className="PHONE"===deviceMode?n:r),hideCardPreview(),["gems_p1_life","gems_p2_life","gems_p1_reserve","gems_p2_reserve","gems_p1_trash_core","gems_p2_trash_core"].forEach(e=> {
const t=document.getElementById(e);t&&delete t.dataset.renderedCount
}),renderPhysicalCoreTrays(),updatePlaymatResponsiveScale(),refreshAllFieldCardsPosition(),layoutCompactZones()
}
function autoDetectControlMode() {
const e="ontouchstart"in window||navigator.maxTouchPoints>0,t=/iPhone|iPod|Android.*Mobile/i.test(navigator.userAgent)||e&&window.innerWidth<640,o=/iPad|Android/i.test(navigator.userAgent)||"MacIntel"===navigator.platform&&navigator.maxTouchPoints>1;
setControlMode(e&&t?"PHONE":e&&o?"IPAD":"PC")
}
function showNotice(e) {
const t=document.getElementById("notice-modal"),o=document.getElementById("notice-modal-text");
o&&t&&(o.innerText=e,t.classList.remove("hidden"))
}
function closeNoticeModal() {
const e=document.getElementById("notice-modal");
e&&e.classList.add("hidden")
}
function triggerDeckShuffleFlash(e) {
const t=document.getElementById(`val_${e}_deck_count`),o=document.getElementById(`deck-box-${e}`),a=document.getElementById(`deck-visual-${e}`);
if(shuffleFlashTimers[e]&&(clearTimeout(shuffleFlashTimers[e]),shuffleFlashTimers[e]=null),t&&(t.classList.remove("deck-shuffle-flash"),t.offsetWidth,t.classList.add("deck-shuffle-flash"),t.addEventListener("animationend",()=>t.classList.remove("deck-shuffle-flash"), {
once:!0
})),o&&(o.style.borderColor="#ffffff",o.style.boxShadow="0 0 18px rgba(255, 255, 255, 0.85)"),a) {
const e=a.getBoundingClientRect();
if(e.width>0&&e.height>0)for(let t=0;t<5;t++) {
const o=document.createElement("div");
o.className="card-fx-ghost face-down",Object.assign(o.style, {
width:`${e.width}px`,height:`${e.height}px`,left:`${e.left}px`,top:`${e.top}px`,zIndex:String(16200+t)
}),document.body.appendChild(o);
const a=t%2==0?1:-1,n=a*(28+t%3*10),r=5*(t-2),s=a*(10+2*t);
o.animate([ {
transform:"translate(0px, 0px) rotate(0deg) scale(1)",opacity:.95
}, {
transform:`translate(${n}px, ${r}px) rotate(${s}deg) scale(1.06)`,opacity:1,offset:.35
}, {
transform:`translate(${.65*-n}px, ${-r}px) rotate(${.6*-s}deg) scale(1.04)`,opacity:1,offset:.7
}, {
transform:"translate(0px, 0px) rotate(0deg) scale(1)",opacity:0
}], {
duration:460,delay:45*t,easing:"cubic-bezier(0.22, 1, 0.36, 1)"
}).onfinish=()=>o.remove()
}
}
shuffleFlashTimers[e]=setTimeout(()=> {
t&&t.classList.remove("deck-shuffle-flash"),o&&(o.style.borderColor="",o.style.boxShadow=""),shuffleFlashTimers[e]=null
},760)
}
function triggerLifeChangeFlash(e,t) {
if(!t)return;
const o=document.getElementById(`section-main-${e}`),a=document.getElementById(`field-${e}`),n=document.getElementById(`life-box-${e}`),r=t<0?"flash-border-red":"flash-border-green";
[o,a,n].forEach(e=> {
e&&(e.classList.remove("flash-border-red","flash-border-green"),e.offsetWidth,e.classList.add(r),setTimeout(()=>e.classList.remove(r),780))
})
}
window.onYouTubeIframeAPIReady=function() {
initYouTubeBgmPlayer()
},loadYouTubeBgmApi();
const elementFlashTimers=new WeakMap;
function triggerElementCoreFlash(e,t) {
if(!e||!t)return;
const o=elementFlashTimers.get(e);
o&&clearTimeout(o);
const a=t<0?"flash-border-red":"flash-border-green";
e.classList.remove("flash-border-red","flash-border-green"),e.offsetWidth,e.classList.add(a);
const n=setTimeout(()=>e.classList.remove("flash-border-red","flash-border-green"),750);
elementFlashTimers.set(e,n)
}
function triggerElementColorFlash(e,t) {
if(!e)return;
const o=elementFlashTimers.get(e);
o&&clearTimeout(o);
const a= {
red:"flash-border-red",green:"flash-border-green",white:"flash-border-white",gray:"flash-border-gray"
}
[t];
if(!a)return;
e.classList.remove("flash-border-red","flash-border-green","flash-border-white","flash-border-gray"),e.offsetWidth,e.classList.add(a);
const n=setTimeout(()=>e.classList.remove("flash-border-red","flash-border-green","flash-border-white","flash-border-gray"),750);
elementFlashTimers.set(e,n)
}
function triggerCardZoneMoveFlash(e,t) {
if(t)if(t.startsWith("zone-trash-")) {
const t=document.getElementById(e);
t&&triggerElementColorFlash(t,"red")
}
else if(t.startsWith("zone-exclude-")) {
const t=document.getElementById(e);
t&&triggerElementColorFlash(t,"gray")
}
else if(t.startsWith("deck-")) {
const e=t.includes("p2")?"p2":"p1",o=document.getElementById(`deck-box-${e}`);
o&&triggerElementColorFlash(o,"white")
}
else if(t.startsWith("field-")||t.startsWith("zone-god-")||t.startsWith("zone-openhand-")) {
const t=document.getElementById(e);
t&&triggerElementColorFlash(t,"green")
}
else if(t.startsWith("hand-")) {
const o=t.includes("p2")?"p2":"p1",a=document.getElementById(e),n=document.getElementById(`section-hand-${o}`)||document.getElementById(t);
a&&triggerElementColorFlash(a,"green"),n&&triggerElementColorFlash(n,"green")
}
}
function shouldHideCardFaceInFlight(e,t) {
if(!e)return!0;
if(e.isFaceDown)return!0;
if(t&&t.startsWith("hand-")) {
const e=document.getElementById(t);
if(e&&e.classList.contains("opponent-hand"))return!0
}
return!1
}
function getZoneAnchorBoxRect(e,t="p1") {
if(!e)return null;
const o=e.includes("p2")?"p2":e.includes("p1")?"p1":t;
let a=null;
if(a=e.startsWith("deck-")?document.getElementById(`deck-box-${o}`):e.startsWith("zone-trash-")?document.getElementById(`zone-trash-${o}`)||document.getElementById(`trash-card-box-${o}`):e.startsWith("zone-exclude-")?document.getElementById(`exclude-card-box-${o}`)||document.getElementById(`zone-exclude-${o}`):e.startsWith("zone-god-")?document.getElementById(`zone-god-${o}`)||document.getElementById(`god-wrapper-${o}`):e.startsWith("zone-openhand-")?document.getElementById(`zone-openhand-${o}`)||document.getElementById(`openhand-wrapper-${o}`):document.getElementById(e),!a)return null;
const n=a.getBoundingClientRect(),r=100*boardScale,s=140*boardScale;
return {
left:n.left+(n.width-r)/2,top:n.top+(n.height-s)/2,width:r,height:s
}
}
function spawnDepositShockwave(e,t,o) {
const a=document.createElement("div");
a.className="deposit-shockwave-ring",a.style.left=`${e}px`,a.style.top=`${t}px`,"trash"===o?(a.style.border="4px solid #ef4444",a.style.boxShadow="0 0 35px 12px rgba(239, 68, 68, 0.95), inset 0 0 20px rgba(239, 68, 68, 0.8)"):"exclude"===o?(a.style.border="4px solid #9ca3af",a.style.boxShadow="0 0 35px 12px rgba(156, 163, 175, 0.95), inset 0 0 20px rgba(156, 163, 175, 0.8)"):(a.style.border="4px solid #ffffff",a.style.boxShadow="0 0 35px 12px rgba(255, 255, 255, 0.95), inset 0 0 20px rgba(255, 255, 255, 0.85)"),document.body.appendChild(a),a.animate([ {
transform:"translate(-50%, -50%) scale(0.7)",opacity:1
}, {
transform:"translate(-50%, -50%) scale(2.45)",opacity:0
}], {
duration:480,easing:"cubic-bezier(0.16, 1, 0.3, 1)",fill:"forwards"
}).onfinish=()=>a.remove()
}
function playZoneTransitionAnimation(e,t,o,a=null) {
if(!t||!o||t===o)return;
const n=gameState.cards[e];
if(!n)return;
const r=n.owner||"p1",s=document.getElementById(e);
if(o.startsWith("hand-")||o.startsWith("zone-openhand-")) {
const e=document.getElementById(o);
e&&(e.scrollLeft=e.scrollWidth)
}
const l=a&&a.width>0?a:getZoneAnchorBoxRect(t,r);
let d=null;
if(s) {
const e=s.getBoundingClientRect();
e.width>0&&e.height>0&&(d= {
left:e.left,top:e.top,width:e.width,height:e.height
})
}
if(d||(d=getZoneAnchorBoxRect(o,r)),!l||!d)return;
const c=l.left,i=l.top,u=d.left,m=d.top,g=u-c,p=m-i,f=o.startsWith("zone-trash-"),y=o.startsWith("zone-exclude-"),h=o.startsWith("deck-"),b=f||y||h,v=document.createElement("div");
v.className="card-fx-ghost",v.style.width=`${Math.round(100*boardScale)}px`,v.style.height=`${Math.round(140*boardScale)}px`;
const C=n.imgBase64||cardImageCache[e]||"";
if(shouldHideCardFaceInFlight(n,o)||!C?v.classList.add("face-down"):v.style.backgroundImage=`url(${C})`,v.style.left=`${c}px`,v.style.top=`${i}px`,document.body.appendChild(v),s&&(s.style.opacity="0"),!b) {
const e=t.startsWith("deck-"),o=e?.55:.92;
return void(v.animate([ {
transform:`translate(0px, 0px) scale(${o}) rotate(${e?-8:0}deg)`,opacity:.9
}, {
transform:`translate(${.68*g}px, ${.68*p}px) scale(1.12) rotate(2deg)`,opacity:1,offset:.68
}, {
transform:`translate(${g}px, ${p}px) scale(1) rotate(0deg)`,opacity:1
}], {
duration:270,easing:"cubic-bezier(0.22, 1, 0.36, 1)",fill:"forwards"
}).onfinish=()=> {
v.remove(),s&&(s.style.opacity="1")
})
}
const x=o.includes("p2")?"p2":o.includes("p1")?"p1":r,E=y?document.getElementById(`exclude-card-box-${x}`):f?document.getElementById(`trash-card-box-${x}`):document.getElementById(`deck-box-${x}`),w=f?"trash":y?"exclude":"deck";
setTimeout(()=> {
if(spawnDepositShockwave(u+50,m+70,w),E) {
const e=f?"trash-box-impact":y?"exclude-box-impact":"deck-box-impact";E.classList.remove(e),E.offsetWidth,E.classList.add(e),setTimeout(()=>E.classList.remove(e),580)
}
},140);
const S=f?"#ef4444":y?"#9ca3af":"#ffffff",I=f?"rgba(239, 68, 68, 0.95)":y?"rgba(156, 163, 175, 0.95)":"rgba(255, 255, 255, 0.95)";
v.style.borderColor=S,v.animate([ {
transform:"translate(0px, 0px) scale(0.95) rotate(0deg)",boxShadow:`0 8px 20px rgba(0,0,0,0.85), 0 0 15px ${I}`,opacity:1,offset:0
}, {
transform:`translate(${g}px, ${p}px) scale(2.2) rotate(${h?5:-5}deg)`,boxShadow:`0 25px 60px rgba(0,0,0,0.98), 0 0 55px 18px ${I}`,opacity:1,offset:.42
}, {
transform:`translate(${g}px, ${p}px) scale(2.05) rotate(2deg)`,boxShadow:`0 20px 50px rgba(0,0,0,0.95), 0 0 45px 14px ${I}`,opacity:1,offset:.65
}, {
transform:`translate(${g}px, ${p}px) scale(${h?.12:.76}) rotate(0deg)`,boxShadow:"0 2px 8px rgba(0,0,0,0.8)",opacity:h?.05:1,offset:1
}], {
duration:570,easing:"cubic-bezier(0.22, 1, 0.36, 1)",fill:"forwards"
}).onfinish=()=> {
v.remove(),s&&(s.style.opacity="1")
}
}
function triggerZeroLifeSequence(e) {
const t="p1"===e?"p2":"p1",o=document.getElementById(`section-main-${e}`),a=document.getElementById(`life-box-${e}`),n=document.getElementById(`victory-overlay-${t}`);
zeroLifeTimers[e]&&(clearTimeout(zeroLifeTimers[e]),zeroLifeTimers[e]=null),o&&o.classList.add("zero-life-shake"),a&&a.classList.add("zero-life-shake"),n&&n.classList.remove("hidden"),playFireworksShow(e);
const r=document.getElementById(`field-${e}`);
if(r) {
const e=r.getBoundingClientRect();
for(let t=0;t<6;t++)setTimeout(()=> {
const t=e.left+e.width*(.15+.7*Math.random()),o=e.top+e.height*(.2+.6*Math.random()),a=document.createElement("div");Object.assign(a.style, {
position:"fixed",left:`${t}px`,top:`${o}px`,width:"36px",height:"36px",borderRadius:"50%",background:"radial-gradient(circle, #fef08a 0%, #ef4444 50%, #7f1d1d 100%)",boxShadow:"0 0 40px 16px rgba(239,68,68,0.95)",pointerEvents:"none",zIndex:"16850"
}),document.body.appendChild(a),a.animate([ {
transform:"translate(-50%, -50%) scale(0.3)",opacity:1
}, {
transform:"translate(-50%, -50%) scale(4.2)",opacity:0
}], {
duration:520,easing:"cubic-bezier(0.16, 1, 0.3, 1)"
}).onfinish=()=>a.remove();for(let e=0;e<18;e++) {
const a=document.createElement("div"),n=6+8*Math.random(),r=e%3==0?"#fde047":e%2==0?"#ef4444":"#f97316";Object.assign(a.style, {
position:"fixed",left:`${t}px`,top:`${o}px`,width:`${n}px`,height:`${n}px`,borderRadius:"2px",background:r,boxShadow:`0 0 12px 2px ${r}`,pointerEvents:"none",zIndex:"16855"
}),document.body.appendChild(a);const s=2*Math.PI*e/18+.35*(Math.random()-.5),l=60+110*Math.random();a.animate([ {
transform:"translate(-50%, -50%) scale(1) rotate(0deg)",opacity:1
}, {
transform:`translate(calc(-50% + ${Math.cos(s)*l}px), calc(-50% + ${Math.sin(s)*l+25}px)) scale(0.1) rotate(220deg)`,opacity:0
}], {
duration:560+240*Math.random(),easing:"cubic-bezier(0.16, 1, 0.3, 1)"
}).onfinish=()=>a.remove()
}
},220*t)
}
zeroLifeTimers[e]=setTimeout(()=> {
o&&o.classList.remove("zero-life-shake"),a&&a.classList.remove("zero-life-shake"),n&&n.classList.add("hidden"),zeroLifeTimers[e]=null
},2200)
}
function startPlayerLottery() {
if(isLotteryRunning)return;
const e=Math.random()<.5?"p1":"p2",t=Date.now();
lastSeenLotteryTime=t,gameState.lotteryUsed=!0,gameState.lotteryPendingWinner=e,gameState.lastLottery= {
winner:e,timestamp:t
},runLotteryAnimation(e),updateRoomState()
}
function applyLotteryPendingUI() {
const e=document.getElementById("section-main-p1"),t=document.getElementById("section-main-p2"),o=document.getElementById("field-p1"),a=document.getElementById("field-p2"),n=document.getElementById("lottery-confirm-container"),r=document.getElementById("lottery-winner-text");
if(e?.classList.remove("lottery-winner-yellow"),t?.classList.remove("lottery-winner-yellow"),o?.classList.remove("lottery-winner-yellow"),a?.classList.remove("lottery-winner-yellow"),!isLotteryRunning&&gameState.lotteryPendingWinner) {
const s=gameState.lotteryPendingWinner,l="p1"===s?e:t,d="p1"===s?o:a;
l?.classList.add("lottery-winner-yellow"),d?.classList.add("lottery-winner-yellow"),r&&(r.innerText=`🎯 抽籤結果：${s.toUpperCase()}先攻`),n&&n.classList.remove("hidden")
}
else n&&n.classList.add("hidden")
}
function confirmLotteryResult() {
const winner=gameState.lotteryPendingWinner||"p1";
gameState.lotteryPendingWinner=null,gameState.activeTurnPlayer=winner,gameState.turnCount=1,gameState.isFirstTurn=!0,gameState.currentPhase="START",applyLotteryPendingUI(),updateAllUI(),updateRoomState(),typeof window.startFirstTurnOpening==="function"&&setTimeout(()=>window.startFirstTurnOpening(winner),120)
}
function syncActivePreviewTransform() {
if(!activePreviewCardId)return;
const e=gameState.cards[activePreviewCardId],t=document.getElementById("card-preview-img");
if(!e||!t)return;
t.style.transform="rotate(0deg)";
const o=cardHighResCache[activePreviewCardId]||e.imgBase64||cardImageCache[activePreviewCardId]||"";
e.isFaceDown?(t.classList.add("face-down"),t.style.backgroundImage="none"):(t.classList.remove("face-down"),t.style.backgroundImage=o?`url(${o})`:"none"),syncPreviewCoreControlBar()
}
function syncPreviewCoreControlBar() {
const e=document.getElementById("card-preview-core-bar"),t=document.getElementById("card-preview-core-count"),o=document.getElementById("card-preview-soul-btn"),a=document.getElementById("preview-deploy"),n=activePreviewCardId&&gameState.cards[activePreviewCardId]?.zone?.startsWith("hand-");
if(a?.classList.toggle("hidden",!("PHONE"===deviceMode&&n)),!e)return;
const r=activePreviewCardId?gameState.cards[activePreviewCardId]:null,s=r&&r.zone&&(r.zone.startsWith("field-")||r.zone.startsWith("zone-god-"));
if("PHONE"!==deviceMode&&"IPAD"!==deviceMode||!s)e.classList.add("hidden"),e.classList.remove("flex");
else if(e.classList.remove("hidden"),e.classList.add("flex"),t&&(t.innerText=getDisplayedCardCoreCount(r)),o) {
const e=r.zone.startsWith("zone-god-");
o.style.display=e?"none":"flex";
const t=gameState.soulCoreLocation?.[r.owner]===r.id;
o.classList.toggle("soul-active",t)
}
}
function adjustPreviewCardCore(e) {
activePreviewCardId&&(addCoreToCard(activePreviewCardId,e),syncPreviewCoreControlBar())
}
function togglePreviewCardSoul() {
if(!activePreviewCardId)return;
const e=gameState.cards[activePreviewCardId];
if(!e||!e.zone||!e.zone.startsWith("field-"))return;
const t=e.owner;
setSoulCoreLocation(t,gameState.soulCoreLocation[t]===e.id?"reserve":e.id),syncPreviewCoreControlBar()
}
function playPreviewCardTiltFeedback(e) {
const t=document.getElementById("card-preview-img");
if(!t)return;
const o=getComputedStyle(t).transform;
t.getAnimations().forEach(e=>e.cancel());
const a=e?10:-10;
t.animate([ {
transform:o
}, {
transform:`rotate(${a}deg) scale(1.015)`,offset:.4
}, {
transform:"rotate(0deg) scale(1)"
}], {
duration:340,easing:"cubic-bezier(0.22, 1, 0.36, 1)"
})
}
function playPreviewCardFlip3DFeedback(e) {
const t=document.getElementById("card-preview-img");
if(!t)return void(e&&e());
const o=t.animate([ {
transform:"perspective(900px) rotateY(0deg) scale(1)"
}, {
transform:"perspective(900px) rotateY(90deg) scale(1.06)"
}], {
duration:130,easing:"cubic-bezier(0.4, 0, 0.85, 0.65)",fill:"forwards"
});
o.onfinish=()=> {
e&&e();
const a=t.animate([ {
transform:"perspective(900px) rotateY(-90deg) scale(1.06)"
}, {
transform:"perspective(900px) rotateY(0deg) scale(1)"
}], {
duration:180,easing:"cubic-bezier(0.16, 1, 0.3, 1)",fill:"forwards"
});
a.onfinish=()=> {
o.cancel(),a.cancel(),t.style.transform="rotate(0deg)"
}
}
}
function deployPreviewHandCard() {
const e=gameState.cards[activePreviewCardId];
"PHONE"===deviceMode&&e?.zone?.startsWith("hand-")&&moveCardToZone(e.id,`field-${e.owner}`, {
rx:.5,ry:.5
})
}
function showCardPreviewNextToElement(e,t,o=null,a=!1) {
if(!e)return;
!e.isConnected&&o&&(e=document.getElementById(o)||e);
const n=o?gameState.cards[o]:null;
if(!(t||n&&n.isFaceDown))return;
const r=document.getElementById("card-preview"),s=document.getElementById("card-preview-img"),l=document.getElementById("card-preview-mobile-hint");
activePreviewCardId=o,activePreviewTargetEl=e;
const d=o&&cardHighResCache[o]?cardHighResCache[o]:t;
n&&n.isFaceDown?(s.classList.add("face-down"),s.style.backgroundImage="none"):(s.classList.remove("face-down"),s.style.backgroundImage=d?`url(${d})`:"none"),a?(r.classList.remove("pointer-events-none"),r.classList.add("pointer-events-auto"),s.style.cursor="pointer",l&&l.classList.remove("hidden")):(r.classList.remove("pointer-events-auto"),r.classList.add("pointer-events-none"),s.style.cursor="default",l&&l.classList.remove("hidden")),l&&l.classList.toggle("hidden","PC"===controlMode),"PC"===controlMode&&attachMiniTranslation(e,t,o),syncPreviewCoreControlBar(),syncTurnPreview(),r.style.width="max-content",r.style.maxWidth="none";
const c=window.visualViewport,i=c?.offsetLeft||0,u=c?.offsetTop||0,m=c?.width||innerWidth,g=c?.height||innerHeight,p=[...r.children].filter(e=>e!==s&&"none"!==getComputedStyle(e).display).reduce((e,t)=>e+t.getBoundingClientRect().height+12,0),f=e.getBoundingClientRect(),y=Math.max(f.left-i,i+m-f.right)-22,h="MOBILE"===controlMode&&y>=("PHONE"===deviceMode?220:135)?y:m-24,b=Math.max(.1,Math.min(previewCardScale,h/375,(g-p-30)/525)),v=Math.floor(375*b),C=Math.floor(525*b);
s.style.width=`${v}px`,s.style.height=`${C}px`,s.style.transform="rotate(0deg)",r.style.width=`${v}px`;
const x=r.getBoundingClientRect().height;
let E=f.right+10;
E+v>i+m-12&&(E=f.left-v-10),E=Math.max(i+12,Math.min(E,i+m-v-12));
const w=Math.max(u+12,Math.min(f.top+(f.height-x)/2,u+g-x-12));
r.style.left=`${Math.round(E)}px`,r.style.top=`${Math.round(w)}px`,r.style.opacity="1",r.style.visibility="visible"
}
const BSHookRegistry = (() => {
const _buckets = Object.create(null);
function _get(eventName) {
return _buckets[eventName] || (_buckets[eventName] = []);
}
return {
register(eventName, fn, opts = {}) {
if (!eventName || typeof fn !== "function") return () => {};
const list = _get(eventName);
const entry = {
id: opts.id || `hook_${list.length + 1}`,
fn,
priority: Number.isFinite(opts.priority) ? opts.priority : 100
};
if (opts.id) {
const idx = list.findIndex(x => x.id === opts.id);
if (idx !== -1) list.splice(idx, 1);
}
list.push(entry);
list.sort((a, b) => a.priority - b.priority);
return () => this.unregister(eventName, fn);
},
unregister(eventName, fnOrId) {
const list = _buckets[eventName];
if (!list) return false;
const before = list.length;
_buckets[eventName] = list.filter(x => x.fn !== fnOrId && x.id !== fnOrId);
return _buckets[eventName].length !== before;
},
runBefore(eventName, ctx) {
const list = _buckets[eventName];
if (!list || !list.length) return true;
for (let i = 0; i < list.length; i++) {
if (list[i].fn(ctx) === false) return false;
}
return true;
},
runAfter(eventName, ctx) {
const list = _buckets[eventName];
if (!list || !list.length) return;
for (let i = 0; i < list.length; i++) {
list[i].fn(ctx);
}
},
count(eventName) {
return eventName ? (_buckets[eventName]?.length || 0) : Object.values(_buckets).reduce((s, a) => s + a.length, 0);
},
events() {
return Object.keys(_buckets);
}
};
})();
window.BSHookRegistry = BSHookRegistry;
const BS_TARGET_PICK_SELECTOR=".oa-board-selectable,.blocker-selectable,.manifest-god-candidate,.magic-pay-candidate,.play-pay-candidate";
function isCardSelectableTarget(el) {
return Boolean(el&&el.matches&&el.matches(BS_TARGET_PICK_SELECTOR));
}
function isBoardTargetSelectionActive() {
return Boolean(window.__bsActiveBoardPicker||document.querySelector(".card.oa-board-selectable,.card.blocker-selectable,.card.manifest-god-candidate,.card.magic-pay-candidate,.card.play-pay-candidate"));
}
let _bsDragRafId=0,_bsDragPending=null,_bsActiveDragOverEl=null;
function bsSetDragOverTarget(el) {
if(_bsActiveDragOverEl===el)return;
if(_bsActiveDragOverEl)_bsActiveDragOverEl.classList.remove("drag-over");
_bsActiveDragOverEl=el||null;
if(_bsActiveDragOverEl)_bsActiveDragOverEl.classList.add("drag-over");
}
function bsClearDragOver() {
if(_bsDragRafId){cancelAnimationFrame(_bsDragRafId);_bsDragRafId=0;}
_bsDragPending=null;
if(_bsActiveDragOverEl){_bsActiveDragOverEl.classList.remove("drag-over");_bsActiveDragOverEl=null;}
document.querySelectorAll(".drag-over").forEach(x=>x.classList.remove("drag-over"));
}
function bsPlaceDragGhost(el,x,y,scale) {
if(!el)return;
if(el.style.left!=="0px")el.style.left="0px";
if(el.style.top!=="0px")el.style.top="0px";
el.style.transform=scale?`translate3d(${x}px, ${y}px, 0) translate(-50%, -50%) scale(${scale})`:`translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
}
function bsShowDragGhost(el,x,y,scale) {
if(!el)return;
bsPlaceDragGhost(el,x,y,scale);
el.style.display="block";
}
function bsMoveDragGhost(el,x,y,scale,resolveTarget) {
bsPlaceDragGhost(el,x,y,scale);
if(!resolveTarget)return;
_bsDragPending={x,y,resolveTarget};
if(_bsDragRafId)return;
_bsDragRafId=requestAnimationFrame(()=> {
_bsDragRafId=0;
const p=_bsDragPending;_bsDragPending=null;
if(!p)return;
const hit=document.elementFromPoint(p.x,p.y);
bsSetDragOverTarget(hit?p.resolveTarget(hit):null);
});
}
function resetAllTouchDragState() {
draggedCard=null,draggedSoulOwner=null,draggedGodCoreCardId=null,draggedZoneCoreInfo=null,isDraggingCenterCore=!1;
const g=document.getElementById("touch-drag-ghost");
g&&(g.style.display="none",g.style.backgroundImage="none",g.querySelectorAll(".brave-drag-copy").forEach(x=>x.remove()));
const cg=document.getElementById("core-drag-ghost");
cg&&(cg.style.display="none",cg.style.background="",cg.style.filter="");
bsClearDragOver();
document.querySelectorAll(".card").forEach(x=> {
if(x.style.opacity&&x.style.opacity!=="1")x.style.opacity="1";
});
}
window.isCardSelectableTarget=isCardSelectableTarget;
window.isBoardTargetSelectionActive=isBoardTargetSelectionActive;
window.resetAllTouchDragState=resetAllTouchDragState;
window.addEventListener("blur",resetAllTouchDragState);
window.addEventListener("touchcancel",resetAllTouchDragState,{passive:!0});
document.addEventListener("visibilitychange",()=>{document.hidden&&resetAllTouchDragState()});
function hideCardPreview() {
resetAllTouchDragState();
const e=document.getElementById("card-preview"),t=document.getElementById("card-preview-img"),o=document.getElementById("card-preview-mobile-hint"),a=document.getElementById("card-preview-core-bar");
activePreviewCardId=null,activePreviewTargetEl=null,document.getElementById("preview-turn-btn")?.classList.add("hidden"),document.querySelectorAll(".card.hand-card-popped").forEach(e=>e.classList.remove("hand-card-popped")),e&&(e.style.opacity="0",e.style.visibility="hidden",e.classList.remove("pointer-events-auto"),e.classList.add("pointer-events-none"),t&&(t.style.transform="rotate(0deg)"),o&&o.classList.add("hidden"),document.getElementById("preview-deploy")?.classList.add("hidden"),a&&(a.classList.add("hidden"),a.classList.remove("flex")));
BSHookRegistry.runAfter("preview:hide");
}
function changePreviewCardScale(e) {
const t=Math.max(50,Math.min(160,parseInt(e,10)||100));
previewCardScale=t/100;
const o=document.getElementById("preview-scale-label"),a=document.getElementById("preview-scale-slider");
o&&(o.innerText=`${t}%`),a&&String(a.value)!==String(t)&&(a.value=t);
try {
localStorage.setItem("bs_preview_card_scale",String(t))
}
catch(e) {
}
if(activePreviewTargetEl) {
const e=gameState.cards[activePreviewCardId];
showCardPreviewNextToElement(activePreviewTargetEl,e?.imgBase64||cardImageCache[activePreviewCardId]||"",activePreviewCardId,document.getElementById("card-preview").classList.contains("pointer-events-auto"))
}
}
try {
const e=localStorage.getItem("bs_preview_card_scale");
e&&changePreviewCardScale(e)
}
catch(e) {
}
function applyStickyHandUI() {
const e=document.getElementById("section-hand-p1"),t=document.getElementById("section-hand-p2"),o=document.getElementById("playmat-scale-stage"),a="P2"===gameState.viewMode?"p2":"p1",n="p1"===a?e:t,r="p1"==("p1"===a?"p2":"p1")?e:t;
r&&(r.classList.remove("sticky-bottom-hand"),o&&r.parentElement!==o&&o.insertBefore(r,o.firstChild)),n&&(n.classList.toggle("sticky-bottom-hand",isBottomHandPinned),isBottomHandPinned?n.parentElement!==document.body&&document.body.appendChild(n):o&&n.parentElement!==o&&o.appendChild(n)),["p1","p2"].forEach(e=> {
const t=document.getElementById(`btn-pin-hand-${e}`);t&&(t.style.display=e===a?"inline-block":"none",t.innerText=isBottomHandPinned?"📌 固定底部: ON":"📌 固定底部: OFF",t.className=isBottomHandPinned?"text-[9px] border border-[#c8aa76]/60 bg-[#c8aa76]/25 hover:bg-[#c8aa76] hover:text-black px-2 py-0.5 rounded-sm text-[#e0b25b] font-bold cursor-pointer transition-colors":"text-[9px] border border-[#b09466]/40 bg-black/60 hover:bg-[#c8aa76] hover:text-black px-2 py-0.5 rounded-sm text-[#a89f91] cursor-pointer transition-colors")
}),syncPinnedHandGeometry()
}
function toggleStickyHand() {
isBottomHandPinned=!isBottomHandPinned,applyStickyHandUI(),updatePlaymatResponsiveScale()
}
function closeZoneActionMenu() {
document.getElementById("zone-action-menu-modal")?.classList.add("hidden")
}
function openDeckActionMenu(e) {
const t=document.getElementById("zone-action-menu-modal"),o=document.getElementById("zone-action-menu-title"),a=document.getElementById("zone-action-menu-body");
if(!t||!o||!a)return;
const n=e.toUpperCase(),r=(gameState[`${e}Deck`]||[]).length;
o.innerText=`⚙️ ${n} 牌組功能選單 (${r} 張)`,a.innerHTML="",[ {
label:"🔀 洗牌 (SHUFFLE DECK)",style:"bg-[#c8aa76] text-black hover:bg-white font-black",fn:()=>shuffleDeck(e)
}, {
label:"🔍 檢視牌組內容 (VIEW DECK)",style:"bg-sky-950/70 border border-sky-400/60 text-sky-200 hover:bg-sky-500 hover:text-black font-bold",fn:()=>openZoneModal(e,"deck")
}, {
label:"✨ 公開牌組頂卡牌至場上",style:"bg-amber-950/60 border border-[#c8aa76]/60 text-[#fde68a] hover:bg-[#c8aa76] hover:text-black font-bold",fn:()=>deployTop(e)
}, {
label:"⬆️ 抽牌組頂 1 張 (DRAW TOP)",style:"bg-white/5 border border-[#b09466]/50 text-[#f5efe6] hover:bg-[#c8aa76] hover:text-black font-bold",fn:()=>drawCard(e,"top")
}, {
label:"⬇️ 抽牌組底 1 張 (DRAW BOTTOM)",style:"bg-white/5 border border-[#b09466]/50 text-[#f5efe6] hover:bg-[#c8aa76] hover:text-black font-bold",fn:()=>drawCard(e,"bottom")
}, {
label:"📂 匯入 .ZIP 牌組檔案 (IMPORT)",style:"bg-emerald-950/60 border border-emerald-500/60 text-emerald-200 hover:bg-emerald-500 hover:text-black font-bold",fn:()=>document.getElementById(`import-zip-${e}`)?.click()
}, {
label:"🗂️ 從全球卡組庫載入牌組",style:"bg-black/80 border border-[#c8aa76]/60 text-[#e0b25b] hover:bg-[#c8aa76] hover:text-black font-bold",fn:()=>openDeckVaultModal()
}].forEach(e=> {
const t=document.createElement("button");t.className=`w-full py-3 px-4 rounded-sm text-xs sm:text-sm tracking-wider cursor-pointer transition-all shadow-md text-center ${e.style}`,t.innerText=e.label,t.onclick=()=> {
closeZoneActionMenu(),e.fn()
},a.appendChild(t)
}),t.classList.remove("hidden")
}
function openTrashActionMenu(e) {
const t=document.getElementById("zone-action-menu-modal"),o=document.getElementById("zone-action-menu-title"),a=document.getElementById("zone-action-menu-body");
if(!t||!o||!a)return;
const n=e.toUpperCase(),r=getTrashCards(e).length,s=getExcludeCards(e).length;
o.innerText=`⚙️ ${n} 廢棄區 & 除外區選單`,a.innerHTML="",[ {
label:`🗑️ 檢視廢棄區 (TRASH: ${r} 張)`,style:"bg-[#c8aa76] text-black hover:bg-white font-black",fn:()=>openZoneModal(e,"trash")
}, {
label:`🚫 檢視除外區 (EXCLUDE: ${s} 張)`,style:"bg-sky-950/70 border border-sky-400/60 text-sky-200 hover:bg-sky-500 hover:text-black font-bold",fn:()=>openZoneModal(e,"exclude")
}, {
label:"⚡ 將廢棄區所有卡牌移至除外區 (全除外)",style:"bg-rose-950/70 border border-rose-500/60 text-rose-200 hover:bg-rose-600 hover:text-white font-bold",fn:()=>moveAllTrashToExclude(e)
}, {
label:"↺ 將廢棄區 1 個 Core 移回預備區",style:"bg-white/5 border border-[#b09466]/50 text-[#f5efe6] hover:bg-[#c8aa76] hover:text-black font-bold",fn:()=>recoverCore(e)
}, {
label:"💎 將廢棄區全部 Core 移回預備區 (ALL)",style:"bg-emerald-950/60 border border-emerald-500/60 text-emerald-200 hover:bg-emerald-500 hover:text-black font-bold",fn:()=>recoverAllCores(e)
}].forEach(e=> {
const t=document.createElement("button");t.className=`w-full py-3 px-4 rounded-sm text-xs sm:text-sm tracking-wider cursor-pointer transition-all shadow-md text-center ${e.style}`,t.innerText=e.label,t.onclick=()=> {
closeZoneActionMenu(),e.fn()
},a.appendChild(t)
}),t.classList.remove("hidden")
}
function runLotteryAnimation(e) {
lotteryStepTimer&&(clearTimeout(lotteryStepTimer),lotteryStepTimer=null),isLotteryRunning=!0,document.getElementById("lottery-confirm-container")?.classList.add("hidden");
const t=document.getElementById("section-main-p1"),o=document.getElementById("section-main-p2"),a=document.getElementById("field-p1"),n=document.getElementById("field-p2");
t?.classList.remove("lottery-highlight","lottery-winner-yellow"),o?.classList.remove("lottery-highlight","lottery-winner-yellow"),a?.classList.remove("lottery-winner-yellow"),n?.classList.remove("lottery-winner-yellow");
const r=[60,70,80,95,110,130,155,185,220,260,305,355,405,430,140],s=r.length,l="p1"===e?(s-1)%2==0?0:1:(s-1)%2==1?0:1;
let d=0;
!function a() {
t?.classList.remove("lottery-highlight"),o?.classList.remove("lottery-highlight");
const n=(l+d)%2==0?"p1":"p2";
("p1"===n?t:o)?.classList.add("lottery-highlight");
const c=r[d++];
lotteryStepTimer=d<s?setTimeout(a,c):setTimeout(()=> {
t?.classList.remove("lottery-highlight"),o?.classList.remove("lottery-highlight"),isLotteryRunning=!1,lotteryStepTimer=null,gameState.lotteryPendingWinner=e,playSfx("lotteryWin"),applyLotteryPendingUI()
},c)
}
()
}
function openResetModal() {
document.getElementById("reset-confirm-modal")?.classList.remove("hidden")
}
function closeResetModal() {
document.getElementById("reset-confirm-modal")?.classList.add("hidden")
}
function confirmResetGame() {
BSHookRegistry.runBefore("reset:before");
closeResetModal(),hideCardPreview(),closeZoneModal(),closeDeckChoiceModal(),closeGodConfirmModal(),document.getElementById("core-return-modal")?.classList.add("hidden"),lotteryStepTimer&&(clearTimeout(lotteryStepTimer),lotteryStepTimer=null),isLotteryRunning=!1,gameState.lotteryPendingWinner=null,applyLotteryPendingUI(),gameState.p1_life=5,gameState.p1_reserve=3,gameState.p1_count=0,gameState.p1_trash_core=0,gameState.p2_life=5,gameState.p2_reserve=3,gameState.p2_count=0,gameState.p2_trash_core=0,gameState.soulCoreLocation= {
p1:"reserve",p2:"reserve"
},gameState.lotteryUsed=!1;gameState.currentPhase="START";gameState.activeTurnPlayer="p1";gameState.isFirstTurn=!0;gameState.activeBattle=null;gameState.tempBuffs=[];gameState.usedEffectsTurn={};gameState.usedEffectsGame={};gameState.oracleWindows={p1:null,p2:null};gameState.revealWindows={p1:null,p2:null};gameState.pendingHandPick=null;gameState.bs5LiveHud=null;gameState.bs5Modifiers=[];gameState.__bs5SkipNextTurnFor=null;gameState.lastPhaseBanner=null;window.__lastSeenPhaseBannerId="";window.cancelMagicPayment&&window.cancelMagicPayment();window.closeAdventConfirmModal&&window.closeAdventConfirmModal();window.cancelManifestSelection&&window.cancelManifestSelection();window.closeSoulStateConfirmModal&&window.closeSoulStateConfirmModal();window.clearAllReadyBursts&&window.clearAllReadyBursts();window.BSUIBridge&&window.BSUIBridge.resetBridgeState&&window.BSUIBridge.resetBridgeState();window.syncOracleWindowsFromState&&window.syncOracleWindowsFromState();window.syncRevealWindowsFromState&&window.syncRevealWindowsFromState();
const e=[],t=[];
Object.values(gameState.cards).forEach(o=> {
restoreTurnFront(o),delete o.braveHostId,delete o.braveOrder,delete o.adventHostId,delete o.adventOrder,document.getElementById(o.id)?.remove(),o.zone=`deck-${o.owner}`,o.x=0,o.y=0,o.rotation=0,o.battleState="",o.isFaceDown=!1,o.isSoulState=!1,o.cores=0,o.zOrder=zOrderCounter++,"p1"===o.owner?e.push(o.id):"p2"===o.owner&&t.push(o.id)
});
for(let t=e.length-1;t>0;t--) {
const o=Math.floor(Math.random()*(t+1));
[e[t],e[o]]=[e[o],e[t]]
}
for(let e=t.length-1;e>0;e--) {
const o=Math.floor(Math.random()*(e+1));
[t[e],t[o]]=[t[o],t[e]]
}
gameState.p1Deck=e,gameState.p2Deck=t,updateAllUI(),e.length>0&&triggerDeckShuffleFlash("p1"),t.length>0&&triggerDeckShuffleFlash("p2"),updateRoomState();
BSHookRegistry.runAfter("reset:after");
}
function triggerCounterKeyFlash(e,t) {
if(!t)return;
"p1_life"===e&&triggerLifeChangeFlash("p1",t),"p2_life"===e&&triggerLifeChangeFlash("p2",t);
const o=document.getElementById(`val_${e}`);
if(o) {
const e=counterPopTimers.get(o);
e&&clearTimeout(e),o.classList.remove("counter-num-pop"),o.offsetWidth,o.classList.add("counter-num-pop"),counterPopTimers.set(o,setTimeout(()=>o.classList.remove("counter-num-pop"),500))
}
}
function resolveEffectCenterPoint(e) {
if(!e)return null;
if("string"==typeof e) {
const t=document.getElementById(e);
if(!t)return null;
const o=t.getBoundingClientRect();
return 0===o.width&&0===o.height?null: {
x:o.left+o.width/2,y:o.top+o.height/2
}
}
if(e instanceof Element) {
const t=e.getBoundingClientRect();
return 0===t.width&&0===t.height?null: {
x:t.left+t.width/2,y:t.top+t.height/2
}
}
return"object"==typeof e&&void 0!==e.left&&void 0!==e.top? {
x:e.left+(e.width||100)/2,y:e.top+(e.height||140)/2
}
:null
}
function playCoreTransferAnimation(e,t,o,a="cost",n=1) {
const r=resolveEffectCenterPoint(e),s=resolveEffectCenterPoint(t);
if(!r||!s)return;
const l=r.x,d=r.y,c=s.x,i=s.y,u=c-l,m=i-d,g= {
life: {
orbBg:"radial-gradient(circle at 30% 30%, #fef08a, #ef4444 60%, #991b1b)",orbBorder:"2px solid #ffffff",orbShadow:"0 0 12px 3px rgba(239, 68, 68, 0.9)",badgeBg:"rgba(127, 29, 29, 0.96)",badgeBorder:"2px solid #f87171",badgeColor:"#fef08a"
},cost: {
orbBg:"radial-gradient(circle at 30% 30%, #ffffff, #38bdf8 55%, #0284c7)",orbBorder:"2px solid #ffffff",orbShadow:"0 0 12px 3px rgba(56, 189, 248, 0.92)",badgeBg:"rgba(12, 74, 110, 0.96)",badgeBorder:"2px solid #38bdf8",badgeColor:"#ffffff"
},redWhite: {
orbBg:"radial-gradient(circle at 30% 30%, #ffffff, #f87171 45%, #dc2626)",orbBorder:"2px solid #ffffff",orbShadow:"0 0 12px 3px rgba(239, 68, 68, 0.92)",badgeBg:"rgba(127, 29, 29, 0.96)",badgeBorder:"2px solid #f87171",badgeColor:"#ffffff"
},refresh: {
orbBg:"radial-gradient(circle at 30% 30%, #d1fae5, #10b981 60%, #047857)",orbBorder:"2px solid #ffffff",orbShadow:"0 0 12px 3px rgba(16, 185, 129, 0.9)",badgeBg:"rgba(6, 78, 59, 0.96)",badgeBorder:"2px solid #34d399",badgeColor:"#a7f3d0"
},soulP1: {
orbBg:"radial-gradient(circle at 30% 30%, #fef08a, #ef4444 50%, #991b1b)",orbBorder:"2px solid #fef08a",orbShadow:"0 0 14px 4px rgba(239, 68, 68, 0.92)",badgeBg:"rgba(127, 29, 29, 0.96)",badgeBorder:"2px solid #fca5a5",badgeColor:"#fef08a"
},soulP2: {
orbBg:"radial-gradient(circle at 30% 30%, #fef08a, #ef4444 50%, #991b1b)",orbBorder:"2px solid #fef08a",orbShadow:"0 0 14px 4px rgba(239, 68, 68, 0.92)",badgeBg:"rgba(127, 29, 29, 0.96)",badgeBorder:"2px solid #fca5a5",badgeColor:"#fef08a"
}
},p=g[a]||g.cost,f=Math.min(Math.max(n,1),5);
for(let e=0;e<f;e++) {
const t=document.createElement("div");
t.className="core-fx-orb",t.style.background=p.orbBg,t.style.border=p.orbBorder,t.style.boxShadow=p.orbShadow,t.style.left=`${l}px`,t.style.top=`${d}px`,t.style.willChange="transform, opacity",document.body.appendChild(t);
const o=(e%2==0?1:-1)*(18+6*e);
t.animate([ {
transform:"translate3d(-50%, -50%, 0) scale(0.6)",opacity:.9
}, {
transform:`translate3d(calc(-50% + ${.5*u+o}px), calc(-50% + ${.5*m}px), 0) scale(1.55)`,opacity:1,offset:.5
}, {
transform:`translate3d(calc(-50% + ${u}px), calc(-50% + ${m}px), 0) scale(0.85)`,opacity:1
}], {
duration:380,delay:40*e,easing:"cubic-bezier(0.22, 1, 0.36, 1)",fill:"forwards"
}).onfinish=()=>t.remove()
}
if(o) {
const e=document.createElement("div");
e.className="core-fx-badge",e.innerText=o,e.style.background=p.badgeBg,e.style.border=p.badgeBorder,e.style.color=p.badgeColor,e.style.willChange="transform, opacity",e.style.left=`${Math.max(95,Math.min(window.innerWidth-95,(l+c)/2))}px`,e.style.top=`${Math.max(40,Math.min(window.innerHeight-40,(d+i)/2))}px`,document.body.appendChild(e),e.animate([ {
transform:"translate3d(-50%, -50%, 0) scale(0.5)",opacity:0
}, {
transform:"translate3d(-50%, -85%, 0) scale(1.18)",opacity:1,offset:.28
}, {
transform:"translate3d(-50%, -115%, 0) scale(1.05)",opacity:1,offset:.78
}, {
transform:"translate3d(-50%, -145%, 0) scale(0.9)",opacity:0
}], {
duration:780,easing:"cubic-bezier(0.22, 1, 0.36, 1)",fill:"forwards"
}).onfinish=()=>e.remove()
}
}
function triggerCardCoreFlash(e,t) {
if(!t)return;
const o=document.getElementById(e)?.querySelector(".card-cores");
if(o) {
const e=counterPopTimers.get(o);
e&&clearTimeout(e),o.classList.remove("counter-num-pop"),o.offsetWidth,o.classList.add("counter-num-pop"),counterPopTimers.set(o,setTimeout(()=>o.classList.remove("counter-num-pop"),500))
}
}
function applyZoneCollapsedUI() {
gameState.zoneCollapsed||(gameState.zoneCollapsed= {
god_p1:!1,god_p2:!1,openhand_p1:!1,openhand_p2:!1
}),["p1","p2"].forEach(e=> {
const t=document.getElementById(`zone-god-${e}`),o=document.getElementById(`btn-toggle-god-${e}`),a=!!gameState.zoneCollapsed[`god_${e}`];t&&o&&(t.style.display=a?"none":"inline-flex",o.innerText=a?"▲":"▼");const n=document.getElementById(`zone-openhand-${e}`),r=document.getElementById(`btn-toggle-openhand-${e}`),s=!!gameState.zoneCollapsed[`openhand_${e}`];n&&r&&(n.style.display=s?"none":"inline-flex",r.innerText=s?"▲":"▼")
})
}
function toggleGodZone(e,t=!1,o=!1) {
gameState.zoneCollapsed||(gameState.zoneCollapsed= {
god_p1:!1,god_p2:!1,openhand_p1:!1,openhand_p2:!1
});
const a=`god_${e}`;
gameState.zoneCollapsed[a]=!t&&!gameState.zoneCollapsed[a],applyZoneCollapsedUI(),o||updateRoomState()
}
function toggleOpenHandZone(e,t=!1,o=!1) {
gameState.zoneCollapsed||(gameState.zoneCollapsed= {
god_p1:!1,god_p2:!1,openhand_p1:!1,openhand_p2:!1
});
const a=`openhand_${e}`;
gameState.zoneCollapsed[a]=!t&&!gameState.zoneCollapsed[a],applyZoneCollapsedUI(),o||updateRoomState()
}
function getZoneSortedCards(e) {
return Object.values(gameState.cards).filter(t=>t.zone===e).sort((e,t)=>(e.zOrder||0)-(t.zOrder||0))
}
function getTrashCards(e) {
return getZoneSortedCards(`zone-trash-${e}`)
}
function getExcludeCards(e) {
return getZoneSortedCards(`zone-exclude-${e}`)
}
function getBurstCards(e) {
return getZoneSortedCards(`zone-burst-${e}`)
}
function getGodCards(e) {
return getZoneSortedCards(`zone-god-${e}`)
}
function getOpenHandCards(e) {
return getZoneSortedCards(`zone-openhand-${e}`)
}
function getDisplayedCardCoreCount(e) {
return e?(e.cores||0)+(e.zone&&e.zone.startsWith("field-")&&(gameState.soulCoreLocation?.p1===e.id||gameState.soulCoreLocation?.p2===e.id)?1:0):0
}
function getFieldUsableBounds(e) {
const isPhone="PHONE"===deviceMode,t=document.getElementById(e),o=t&&t.clientWidth>0?t.clientWidth:600,a=t&&t.clientHeight>0?t.clientHeight:380,n=Math.max(6,o-(isPhone?80:108)),r=Math.max(6,a-(isPhone?134:176));
return {
minX:8,minY:8,maxX:n,maxY:r,spanX:Math.max(1,n-8),spanY:Math.max(1,r-8)
}
}
function isTopOpponentField(e) {
return"field-p2"===e?"P2"!==gameState.viewMode:"field-p1"===e&&"P2"===gameState.viewMode
}
function getVisualFieldX(e,t,o=void 0) {
const {
minX:a,spanX:n
}
=getFieldUsableBounds(e);
let r="number"!=typeof o||isNaN(o)?Math.max(0,Math.min(1,((t||0)-a)/n)):Math.max(0,Math.min(1,o));
return isTopOpponentField(e)&&(r=1-r),Math.round(a+r*n)
}
function getStoredFieldXFromVisual(e,t) {
const {
minX:o,maxX:a,spanX:n
}
=getFieldUsableBounds(e);
let r=(Math.max(o,Math.min(t,a))-o)/n;
return isTopOpponentField(e)&&(r=1-r),r=Math.max(0,Math.min(1,r)), {
x:Math.round(o+r*n),rx:Number(r.toFixed(4))
}
}
function getVisualFieldY(e,t,o=void 0) {
const {
minY:a,spanY:n
}
=getFieldUsableBounds(e);
let r="number"!=typeof o||isNaN(o)?Math.max(0,Math.min(1,((t||0)-a)/n)):Math.max(0,Math.min(1,o));
return isTopOpponentField(e)&&(r=1-r),Math.round(a+r*n)
}
function getStoredFieldYFromVisual(e,t) {
const {
minY:o,maxY:a,spanY:n
}
=getFieldUsableBounds(e);
let r=(Math.max(o,Math.min(t,a))-o)/n;
return isTopOpponentField(e)&&(r=1-r),r=Math.max(0,Math.min(1,r)), {
y:Math.round(o+r*n),ry:Number(r.toFixed(4))
}
}
function refreshAllFieldCardsPosition() {
const e=document.getElementById("field-p1"),t=document.getElementById("field-p2"),o=document.getElementById("section-main-p1"),a=document.getElementById("section-main-p2"),n=isTopOpponentField("field-p1"),r=isTopOpponentField("field-p2");
e&&e.classList.toggle("opponent-field-top",n),t&&t.classList.toggle("opponent-field-top",r),o&&o.classList.toggle("opponent-main-area",n),a&&a.classList.toggle("opponent-main-area",r);
const boundsCache={};
Object.values(gameState.cards).forEach(e=> {
if(e.zone&&e.zone.startsWith("field-")) {
const t=document.getElementById(e.id);if(t) {
const b=boundsCache[e.zone]||(boundsCache[e.zone]=getFieldUsableBounds(e.zone)),{spanX:o,spanY:a,minX:n,minY:r}=b;
("number"!=typeof e.rx||isNaN(e.rx))&&(e.rx=Number(Math.max(0,Math.min(1,((e.x||40)-n)/o)).toFixed(4))),("number"!=typeof e.ry||isNaN(e.ry))&&(e.ry=Number(Math.max(0,Math.min(1,((e.y||40)-r)/a)).toFixed(4)));
const nx=`${getVisualFieldX(e.zone,e.x||0,e.rx)}px`,ny=`${getVisualFieldY(e.zone,e.y||0,e.ry)}px`,nz=String(e.zOrder||1);
if(t.style.position!=="absolute")t.style.position="absolute";
if(t.style.left!==nx)t.style.left=nx;
if(t.style.top!==ny)t.style.top=ny;
if(t.style.zIndex!==nz)t.style.zIndex=nz;
}
}
})
}
function moveAllTrashToExclude(e) {
const t=getTrashCards(e);
if(0===t.length)return;
const o=getZoneAnchorBoxRect(`zone-trash-${e}`,e),a=`zone-exclude-${e}`,n=document.getElementById(a);
t.forEach(e=> {
e.zone=a,e.isFaceDown=!1,e.rotation=0,e.x=0,e.y=0,e.zOrder=zOrderCounter++;let t=document.getElementById(e.id);t||(t=createCardElement(e)),t.style.position="",t.style.left="",t.style.top="",n&&n.appendChild(t),applyCardVisualState(e,t)
}),updateAllUI();
const r=t[t.length-1];
r&&(triggerCardZoneMoveFlash(r.id,a),playZoneTransitionAnimation(r.id,`zone-trash-${e}`,a,o)),updateRoomState()
}
function applyCardVisualState(e,t) {
if(!t||!e)return;
const o=resolveTurnImage(e);
o&&(e.imgBase64=o),e.isFaceDown&&t.querySelectorAll(":scope > .mini-translate-btn").forEach(b=>b.remove()),renderCardStats(e,t),t.classList.contains("mini-translation-source")&&updateMiniTurn(t,e);
const a=e.zone&&e.zone.startsWith("field-"),n=e.zone&&e.zone.startsWith("zone-god-"),r=(a||n)&&e.rotation||0;
t.style.transform=a||n?`rotate(${r}deg)`:"",positionCardOverlays(e,t);
const s=t.querySelector(".card-controls");
if(s&&(a||n)) {
const e=(r%360+360)%360,isPhone="PHONE"===deviceMode,t=90===e||270===e?(isPhone?52:70):(isPhone?68:90);
s.style.transform=`translate(-50%, -50%) rotate(${-r}deg) translateY(${t}px)`
}
const l=t.querySelector(".card-label"),d=e.imgBase64||cardImageCache[e.id]||"";
e.isFaceDown?(t.classList.add("face-down"),t.style.backgroundImage="none",l&&(l.innerText="")):(t.classList.remove("face-down"),d?(t.style.backgroundImage=`url(${d})`,l&&(l.innerText="")):(t.style.backgroundImage="none",l&&(l.innerText=e.id)));
const c=t.querySelector(".card-cores"),i=getDisplayedCardCoreCount(e);
c&&String(c.innerText)!==String(i)&&(c.innerText=i)
}
function playFireworksShow(e) {
const t="p1"===e?"p2":"p1",o=document.getElementById(`zone-burst-${e}`),a=document.getElementById(`field-${t}`);
if(!o||!a)return;
const n=o.getBoundingClientRect(),r=a.getBoundingClientRect(),s=n.left+n.width/2,l=n.top+n.height/2,d=[["#fde047","#f59e0b","#ffffff"],["#38bdf8","#818cf8","#e0f2fe"],["#f43f5e","#fb7185","#fef08a"],["#34d399","#a7f3d0","#fef08a"],["#c084fc","#f472b6","#ffffff"]];
for(let e=0;e<5;e++)setTimeout(()=> {
const t=r.left+r.width*(.18+.64*Math.random()),o=r.top+r.height*(.2+.6*Math.random()),a=d[e%d.length],n=document.createElement("div");Object.assign(n.style, {
position:"fixed",left:`${s}px`,top:`${l}px`,width:"10px",height:"10px",borderRadius:"50%",background:"#ffffff",boxShadow:`0 0 16px 6px ${a[0]}`,pointerEvents:"none",zIndex:"16800"
}),document.body.appendChild(n);const c=t-s,i=o-l;n.animate([ {
transform:"translate(-50%, -50%) scale(0.8)",opacity:1
}, {
transform:`translate(calc(-50% + ${.5*c}px), calc(-50% + ${.5*i-35}px)) scale(1.3)`,opacity:1,offset:.55
}, {
transform:`translate(calc(-50% + ${c}px), calc(-50% + ${i}px)) scale(0.5)`,opacity:.9
}], {
duration:340,easing:"cubic-bezier(0.22, 1, 0.36, 1)",fill:"forwards"
}).onfinish=()=> {
n.remove();const e=document.createElement("div");Object.assign(e.style, {
position:"fixed",left:`${t}px`,top:`${o}px`,width:"20px",height:"20px",borderRadius:"50%",border:`3px solid ${a[0]}`,boxShadow:`0 0 30px 10px ${a[0]}`,pointerEvents:"none",zIndex:"16790"
}),document.body.appendChild(e),e.animate([ {
transform:"translate(-50%, -50%) scale(0.3)",opacity:1
}, {
transform:"translate(-50%, -50%) scale(4.5)",opacity:0
}], {
duration:480,easing:"ease-out"
}).onfinish=()=>e.remove();for(let e=0;e<26;e++) {
const n=document.createElement("div"),r=a[e%a.length],s=5+5*Math.random();Object.assign(n.style, {
position:"fixed",left:`${t}px`,top:`${o}px`,width:`${s}px`,height:`${s}px`,borderRadius:"50%",background:r,boxShadow:`0 0 12px 3px ${r}`,pointerEvents:"none",zIndex:"16800"
}),document.body.appendChild(n);const l=2*Math.PI*e/26+.25*(Math.random()-.5),d=55+85*Math.random(),c=Math.cos(l)*d,i=Math.sin(l)*d+22;n.animate([ {
transform:"translate(-50%, -50%) scale(1)",opacity:1
}, {
transform:`translate(calc(-50% + ${.75*c}px), calc(-50% + ${.65*i}px)) scale(1.15)`,opacity:1,offset:.55
}, {
transform:`translate(calc(-50% + ${c}px), calc(-50% + ${i}px)) scale(0.15)`,opacity:0
}], {
duration:650+280*Math.random(),easing:"cubic-bezier(0.16, 1, 0.3, 1)",fill:"forwards"
}).onfinish=()=>n.remove()
}
}
},130*e)
}
function launchBurstFireworks(e) {
playFireworksShow(e);
const t=Date.now();
lastSeenActionEffectTime=t,gameState.lastActionEffect= {
type:"burstFireworks",player:e,timestamp:t
},updateRoomState()
}
function renderPhysicalCoreTrays() {
[ {
key:"p1_life",player:"p1",place:"life",trayId:"gems_p1_life",clickFn:()=>takeLife("p1"),title:"點擊扣減生命值，或按住拖曳此 Core 至卡牌/其他區域/空間"
}, {
key:"p2_life",player:"p2",place:"life",trayId:"gems_p2_life",clickFn:()=>takeLife("p2"),title:"點擊扣減生命值，或按住拖曳此 Core 至卡牌/其他區域/空間"
}, {
key:"p1_reserve",player:"p1",place:"reserve",trayId:"gems_p1_reserve",clickFn:()=>payCost("p1"),title:"點擊支付費用，或按住拖曳此 Core 至卡牌/其他區域/空間"
}, {
key:"p2_reserve",player:"p2",place:"reserve",trayId:"gems_p2_reserve",clickFn:()=>payCost("p2"),title:"點擊支付費用，或按住拖曳此 Core 至卡牌/其他區域/空間"
}, {
key:"p1_trash_core",player:"p1",place:"trash",trayId:"gems_p1_trash_core",clickFn:()=>recoverCore("p1"),title:"點擊移回預備區，或按住拖曳此 Core 至卡牌/預備區/空間"
}, {
key:"p2_trash_core",player:"p2",place:"trash",trayId:"gems_p2_trash_core",clickFn:()=>recoverCore("p2"),title:"點擊移回預備區，或按住拖曳此 Core 至卡牌/預備區/空間"
}].forEach(( {
key:e,player:t,place:o,trayId:a,clickFn:n,title:r
})=> {
const s=document.getElementById(a);if(!s)return;const l=Math.max(0,parseInt(gameState[e],10)||0),d=`${deviceMode}_${l}`;if(s.dataset.renderedCount===d)return;s.dataset.renderedCount=d,s.innerHTML="";const c="PHONE"===deviceMode?1:12,i=Math.min(l,c);for(let e=0;e<i;e++) {
const e=document.createElement("span");e.className="physical-core-gem interactive-core",e.title=r,e.draggable=!0,e.addEventListener("dragstart",e=> {
"MOBILE"!==controlMode?(e.stopPropagation(),draggedZoneCoreInfo= {
player:t,place:o
},draggedGodCoreCardId=null,draggedCard=null,draggedSoulOwner=null,isDraggingCenterCore=!1,e.dataTransfer.setData("text/plain",`ZONE_CORE:${t}:${o}`)):e.preventDefault()
}),e.addEventListener("dragend",()=> {
draggedZoneCoreInfo=null,document.querySelectorAll(".drag-over").forEach(e=>e.classList.remove("drag-over"))
});let a=null,l=0,d=0,c=!1;e.addEventListener("pointerdown",t=> {
if("MOBILE"===controlMode||"touch"===t.pointerType) {
t.preventDefault(),t.stopPropagation(),a=t.pointerId,l=t.clientX,d=t.clientY,c=!1;try {
e.setPointerCapture(t.pointerId)
}
catch(e) {
}
}
}),e.addEventListener("pointermove",e=> {
if(a!==e.pointerId)return;const n=Math.hypot(e.clientX-l,e.clientY-d);if(!c&&n>6) {
c=!0,draggedZoneCoreInfo= {
player:t,place:o
};bsShowDragGhost(document.getElementById("core-drag-ghost"),e.clientX,e.clientY)
}
if(c) {
e.preventDefault();bsMoveDragGhost(document.getElementById("core-drag-ghost"),e.clientX,e.clientY,null,hit=>hit.closest(".card")||hit.closest("#center-divider-hud-box, #center-core-spawner")||hit.closest("#trash-core-box-p1, #trash-core-box-p2, #reserve-box-p1, #reserve-box-p2, #life-box-p1, #life-box-p2, #count-box-p1, #count-box-p2"))
}
});const i=t=> {
if(a!==t.pointerId)return;try {
e.hasPointerCapture(t.pointerId)&&e.releasePointerCapture(t.pointerId)
}
catch(e) {
}
a=null;const o=document.getElementById("core-drag-ghost");if(o&&(o.style.display="none"),bsClearDragOver(),c) {
c=!1;const e=draggedZoneCoreInfo;if(draggedZoneCoreInfo=null,"pointerup"===t.type&&e) {
const o=document.elementFromPoint(t.clientX,t.clientY);if(!o)return;const a=o.closest(".card");if(a&&a.id)return void transferZoneCoreToTarget(e.player,e.place,"card",a.id);if(o.closest("#center-divider-hud-box, #center-core-spawner"))return void transferZoneCoreToTarget(e.player,e.place,"space",null);const n=o.closest("#trash-core-box-p1, #trash-core-box-p2, #reserve-box-p1, #reserve-box-p2, #life-box-p1, #life-box-p2, #count-box-p1, #count-box-p2");if(n) {
const t=n.id.endsWith("p2")?"p2":"p1",o=n.id.startsWith("trash-core")?"trash":n.id.startsWith("reserve")?"reserve":n.id.startsWith("life")?"life":"count";transferZoneCoreToTarget(e.player,e.place,o,t)
}
}
return
}
"pointerup"===t.type&&n()
};e.addEventListener("pointerup",i),e.addEventListener("pointercancel",i),e.onclick=e=> {
e.stopPropagation(),"MOBILE"!==controlMode&&n()
},s.appendChild(e)
}
if("PHONE"!==deviceMode&&l>c) {
const e=document.createElement("span");e.className="text-[10px] font-black text-sky-300 ml-0.5",e.innerText="+"+(l-c),s.appendChild(e)
}
})
}
function layoutCompactZones() {
const plans=[];
["p1","p2"].forEach(e=> {
["god","openhand"].forEach(t=> {
const o=document.getElementById(`zone-${t}-${e}`);if(!o)return;
const a=[...o.querySelectorAll(":scope > .card")],n=Math.max(0,o.clientWidth-68),r=Math.max(12,Math.min("god"===t?26:16,n/Math.max(1,a.length-1)));
plans.push([a,r]);
})
});
plans.forEach(([a,r])=>{a.forEach((e,t)=>{const v=6+t*r+"px";if(e.style.getPropertyValue("--stack-x")!==v)e.style.setProperty("--stack-x",v)})})
}
function updateAllUI() {
window._bsInUpdateAllUI=!0;
try {
BSHookRegistry.runBefore("ui:beforeUpdate");
refreshFieldStats(),["p1_life","p1_reserve","p1_count","p1_trash_core","p2_life","p2_reserve","p2_count","p2_trash_core"].forEach(e=> {
const t=document.getElementById("val_"+e);t&&String(t.innerText)!==String(gameState[e])&&(t.innerText=gameState[e])
}),renderPhysicalCoreTrays(),updateSoulTotals(),updateGodCoreBadges();
const e=document.getElementById("val_p1_deck_count");
e&&String(e.innerText)!==String(gameState.p1Deck.length)&&(e.innerText=gameState.p1Deck.length);
const t=document.getElementById("val_p2_deck_count");
t&&String(t.innerText)!==String(gameState.p2Deck.length)&&(t.innerText=gameState.p2Deck.length),["p1","p2"].forEach(e=> {
const t=getTrashCards(e),o=document.getElementById(`val_${e}_trash_card_count`);o&&String(o.innerText)!==String(t.length)&&(o.innerText=t.length),t.forEach((e,t)=> {
const o=document.getElementById(e.id);o&&(o.style.zIndex=String(10+t))
});const a=getExcludeCards(e),n=document.getElementById(`val_${e}_exclude_card_count`);n&&String(n.innerText)!==String(a.length)&&(n.innerText=a.length),a.forEach((e,t)=> {
const o=document.getElementById(e.id);o&&(o.style.zIndex=String(10+t))
});const r=getBurstCards(e),s=document.getElementById(`val_${e}_burst_card_count`);s&&String(s.innerText)!==String(r.length)&&(s.innerText=r.length);const l=r.length>0?140+70*(r.length-1):0;r.forEach((e,t)=> {
const o=document.getElementById(e.id);o&&(o.style.zIndex=String(10+t),1===r.length?o.style.top="calc(50% - 70px)":o.style.top=`${Math.max(6,Math.floor((150-l)/2))+70*t}px`)
});const d=getGodCards(e),c=document.getElementById(`zone-god-${e}`);c&&(c.classList.toggle("has-cards",d.length>0),d.forEach((e,t)=> {
const o=document.getElementById(e.id);o&&(o.style.zIndex=String(15+t))
}));const i=getOpenHandCards(e),u=document.getElementById(`val_${e}_openhand_card_count`);u&&String(u.innerText)!==String(i.length)&&(u.innerText=i.length);const m=document.getElementById(`zone-openhand-${e}`);m&&(m.classList.toggle("has-cards",i.length>0),i.forEach((e,t)=> {
const o=document.getElementById(e.id);o&&(o.style.zIndex=String(15+t))
}))
}),applyZoneCollapsedUI(),updateSoulCoreUI("p1"),updateSoulCoreUI("p2"),gameState.seats||(gameState.seats= {
p1:null,p2:null
}),document.getElementById("status-light-p1")?.classList.toggle("online",!!gameState.seats.p1),document.getElementById("status-light-p2")?.classList.toggle("online",!!gameState.seats.p2),updateSeatNameBadges();const _atp=gameState.activeTurnPlayer||"p1";document.getElementById("section-main-p1")?.classList.toggle("is-active-turn-mat","p1"===_atp),document.getElementById("section-main-p2")?.classList.toggle("is-active-turn-mat","p2"===_atp);
if(applyLotteryPendingUI(),lastRenderedViewMode!==gameState.viewMode) {
lastRenderedViewMode=gameState.viewMode;
const e=document.getElementById("section-main-p1"),t=document.getElementById("section-main-p2"),o=document.getElementById("section-hand-p1"),a=document.getElementById("section-hand-p2"),n=document.getElementById("center-core-bar"),r=document.getElementById("btn-view-p1"),s=document.getElementById("btn-view-p2"),l=document.getElementById("btn-view-spec"),d=document.getElementById("playmat-scale-stage")||document.querySelector("main"),c="text-[10px] sm:text-xs px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-sm bg-[#c8aa76] text-black font-bold cursor-pointer transition-all whitespace-nowrap",i="text-[10px] sm:text-xs px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-sm text-[#a89f91] hover:text-white cursor-pointer transition-all whitespace-nowrap";
"P1"===gameState.viewMode?(r.className=c,s.className=i,l.className=i,document.querySelector("#field-p1 .field-label").innerText="YOU",document.querySelector("#field-p2 .field-label").innerText="OPPONENT",document.getElementById("title-hand-p1").innerText="Player Hand (P1)",document.getElementById("title-hand-p2").innerText="Opponent Hand (P2)",document.getElementById("hand-p2").classList.add("opponent-hand"),document.getElementById("hand-p1").classList.remove("opponent-hand"),d.append(a,t,n,e,o)):"P2"===gameState.viewMode?(s.className=c,r.className=i,l.className=i,document.querySelector("#field-p2 .field-label").innerText="YOU",document.querySelector("#field-p1 .field-label").innerText="OPPONENT",document.getElementById("title-hand-p2").innerText="Player Hand (P2)",document.getElementById("title-hand-p1").innerText="Opponent Hand (P1)",document.getElementById("hand-p1").classList.add("opponent-hand"),document.getElementById("hand-p2").classList.remove("opponent-hand"),d.append(o,e,n,t,a)):(l.className=c,r.className=i,s.className=i,document.querySelector("#field-p1 .field-label").innerText="PLAYER 1",document.querySelector("#field-p2 .field-label").innerText="PLAYER 2",document.getElementById("title-hand-p1").innerText="Player 1 Hand (P1 - 觀戰公開)",document.getElementById("title-hand-p2").innerText="Player 2 Hand (P2 - 觀戰公開)",document.getElementById("hand-p1").classList.remove("opponent-hand"),document.getElementById("hand-p2").classList.remove("opponent-hand"),d.append(a,t,n,e,o))
}
applyStickyHandUI(),updateHandOverlapLayout(),layoutCompactZones(),updatePlaymatResponsiveScale(),refreshAllFieldCardsPosition(),currentModalInfo&&renderZoneModalContent();
BSHookRegistry.runAfter("ui:afterUpdate");
} finally {
window._bsInUpdateAllUI=!1;
}
}
!function() {
const e=document.getElementById("playmat-root");
if(!e)return;
let t=!1,o=0,a=0;
e.addEventListener("mousedown",n=> {
0===n.button&&(n.target.closest(".card, button, input, .physical-core-gem, .soul-core-token, .soul-core-slot-empty, .center-core-spawner, .deck-cardback-visual, .card-controls")||(t=!0,o=n.clientY,a=e.scrollTop,e.style.cursor="grabbing"))
}),window.addEventListener("mousemove",n=> {
if(!t)return;const r=n.clientY-o;e.scrollTop=a-r
}),window.addEventListener("mouseup",()=> {
t&&(t=!1,e.style.cursor="")
})
}
(),[ {
id:"zone-view-modal",closeFn:()=>closeZoneModal()
}, {
id:"zone-action-menu-modal",closeFn:()=>closeZoneActionMenu()
}, {
id:"deck-vault-modal",closeFn:()=>closeDeckVaultModal()
}, {
id:"deck-editor-modal",closeFn:()=>closeDeckEditorModal()
}, {
id:"mp-modal",closeFn:()=>closeMultiplayerModal()
}, {
id:"reset-confirm-modal",closeFn:()=>closeResetModal()
}, {
id:"deck-choice-modal",closeFn:()=>closeDeckChoiceModal()
}, {
id:"god-confirm-modal",closeFn:()=>closeGodConfirmModal()
}, {
id:"notice-modal",closeFn:()=>closeNoticeModal()
}, {
id:"card-db-modal",closeFn:()=>closeCardDatabase()
}, {
id:"deck-description-modal",closeFn:()=>closeDeckDescriptions()
}, {
id:"core-return-modal",closeFn:()=>document.getElementById("btn-core-return-reserve").click()
}].forEach(( {
id:e,closeFn:t
})=> {
const o=document.getElementById(e);o&&o.addEventListener("pointerdown",e=> {
e.target===o&&(e.stopPropagation(),t())
})
}),function() {
const e=document.getElementById("card-preview-img");
if(!e)return;
let t=null,o=0;
e.addEventListener("pointerup",a=> {
if("MOBILE"!==controlMode||!activePreviewCardId)return;a.preventDefault(),a.stopPropagation();const n=Date.now(),r=e.getBoundingClientRect(),s=a.clientX-r.left>=r.width/2;n-o<280?(o=0,t&&(clearTimeout(t),t=null),flipCardFace(activePreviewCardId,!0),playPreviewCardFlip3DFeedback(()=>syncActivePreviewTransform())):(o=n,t&&clearTimeout(t),t=setTimeout(()=> {
t=null;const e=gameState.cards[activePreviewCardId];e&&e.zone&&(e.zone.startsWith("field-")||e.zone.startsWith("zone-god-"))&&(rotateCardBySide(activePreviewCardId,s),playPreviewCardTiltFeedback(s),syncActivePreviewTransform())
},230))
}),document.addEventListener("pointerdown",e=> {
activePreviewTargetEl&&(e.target.closest("#card-preview")||activePreviewTargetEl.contains(e.target)||e.target.closest(".card")||hideCardPreview())
},!0);
let a=0;
const editableFieldSelector='input:not([type="file"]):not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="button"]):not([type="submit"]):not([type="reset"]),textarea,[contenteditable="true"]';
["pointerdown","mousedown","touchstart","touchend","click"].forEach(ev=> {
document.addEventListener(ev,e=> {
const field=e.target&&e.target.closest?e.target.closest(editableFieldSelector):null;
if(!field||field.disabled||field.readOnly)return;
if(typeof hideCardPreview==="function"&&activePreviewTargetEl)hideCardPreview();
e.stopPropagation();
if((ev==="pointerdown"||ev==="mousedown"||ev==="touchstart"||ev==="click")&&document.activeElement!==field) {
try {
field.focus({preventScroll:!0});
} catch(err) {
field.focus();
}
}
},!0);
});
document.addEventListener("touchend",e=> {
if(e.target.closest("input,textarea,select,button,label,#card-db-modal"))return;const t=Date.now();t-a<=320&&e.cancelable&&e.preventDefault(),a=t
}, {
passive:!1
}),document.addEventListener("dblclick",e=> {
!e.target.closest("input,textarea,select,label,#card-db-modal")&&"MOBILE"===controlMode&&e.cancelable&&e.preventDefault()
}, {
passive:!1
})
}
();
let seatAnnounceTimer=null;
const PLAYER_NICKNAME_STORAGE_KEY="bs_player_nickname";
let localPlayerName="";
try {
localPlayerName=(localStorage.getItem(PLAYER_NICKNAME_STORAGE_KEY)||"").trim().slice(0,16);
}
catch(e) {}
function getLocalPlayerName() {
return (localPlayerName||"").trim()||"玩家";
}
function escapeHtmlSimple(str) {
return String(str||"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]));
}
function updateSeatNameBadges() {
gameState.seatNames||(gameState.seatNames={p1:"",p2:""});
["p1","p2"].forEach(p=>{
const el=document.getElementById(`status-name-${p}`);
if(!el)return;
const label=p.toUpperCase();
const nm=gameState.seats?.[p]?(gameState.seatNames?.[p]||"").trim():"";
el.textContent=nm?`${label} · ${nm}`:label;
});
}
function setLocalPlayerName(val) {
localPlayerName=String(val||"").trim().slice(0,16);
try {
localStorage.setItem(PLAYER_NICKNAME_STORAGE_KEY,localPlayerName);
}
catch(e) {}
gameState.seatNames||(gameState.seatNames={p1:"",p2:""});
if("P1"===gameState.viewMode)gameState.seatNames.p1=getLocalPlayerName();
else if("P2"===gameState.viewMode)gameState.seatNames.p2=getLocalPlayerName();
updateSeatNameBadges();
if("P1"===gameState.viewMode||"P2"===gameState.viewMode)updateRoomState();
}
function clearLocalPlayerName() {
const inp=document.getElementById("player-nickname-input");
if(inp)inp.value="";
setLocalPlayerName("");
}
async function pasteLocalPlayerName() {
const inp=document.getElementById("player-nickname-input");
let pasted="";
try {
if(navigator.clipboard&&typeof navigator.clipboard.readText==="function") {
pasted=(await navigator.clipboard.readText()||"").trim();
}
} catch(e) {
pasted="";
}
if(!pasted) {
const manual=window.prompt("無法自動讀取剪貼簿（或剪貼簿為空），請在此貼上你的玩家暱稱：",inp?.value||"");
if(manual===null)return;
pasted=manual.trim();
}
const clean=pasted.slice(0,16);
if(inp)inp.value=clean;
setLocalPlayerName(clean);
}
function initPlayerNicknameInput() {
const inp=document.getElementById("player-nickname-input");
if(inp&&localPlayerName)inp.value=localPlayerName;
}
function showSeatAnnouncement(e,t="join",playerName="") {
const o=document.getElementById("seat-announce-toast"),a=document.getElementById("seat-announce-text");
const displayName=escapeHtmlSimple((playerName||"").trim()||"玩家");
o&&a&&("leave"===t?(playSfx("seatLeave"),a.innerHTML=`<span class="w-2.5 h-2.5 rounded-full bg-rose-400 shadow-[0_0_10px_#fb7185]"></span><span>📢 ${displayName} 已離開 ${e} (LEFT ${e})！</span>`):(playSfx("seatJoin"),a.innerHTML=`<span class="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_10px_#34d399]"></span><span>📢 ${displayName} 已加入 ${e} (JOINED AS ${e})！</span>`),o.classList.remove("opacity-0","-translate-y-3"),o.classList.add("opacity-100","translate-y-0"),seatAnnounceTimer&&clearTimeout(seatAnnounceTimer),seatAnnounceTimer=setTimeout(()=> {
o.classList.remove("opacity-100","translate-y-0"),o.classList.add("opacity-0","-translate-y-3")
},2600))
}
function setView(e) {
const t=gameState.viewMode;
if(e===t)return;
gameState.viewMode=e,gameState.seats||(gameState.seats= {
p1:null,p2:null
}),gameState.seatNames||(gameState.seatNames= {
p1:"",p2:""
});
const myName=getLocalPlayerName();
let leftName=myName;
"P1"===t&&"P1"!==e&&gameState.seats.p1===localSeatId&&(leftName=gameState.seatNames.p1||myName,gameState.seats.p1=null,gameState.seatNames.p1=""),"P2"===t&&"P2"!==e&&gameState.seats.p2===localSeatId&&(leftName=gameState.seatNames.p2||myName,gameState.seats.p2=null,gameState.seatNames.p2=""),"P1"===e?(gameState.seats.p1=localSeatId,gameState.seatNames.p1=myName):"P2"===e&&(gameState.seats.p2=localSeatId,gameState.seatNames.p2=myName);
const o=Date.now();
lastSeenActionEffectTime=o,"P1"===e||"P2"===e?(showSeatAnnouncement(e,"join",myName),gameState.lastActionEffect= {
type:"playerJoinedSeat",seat:e,playerName:myName,timestamp:o
}):"P1"!==t&&"P2"!==t||(showSeatAnnouncement(t,"leave",leftName),gameState.lastActionEffect= {
type:"playerLeftSeat",seat:t,playerName:leftName,timestamp:o
}),updateAllUI(),updateRoomState()
}
function toggleHand(e) {
const t=document.getElementById(`hand-${e}`),o=document.getElementById(`section-hand-${e}`);
"none"===t.style.display?(t.style.display="flex",o.classList.remove("h-auto")):(t.style.display="none",o.classList.add("h-auto"))
}
function playCountIncreaseAnimation(player,delta) {
if(window.__bsSandboxSilent||!player||!delta||delta<=0)return;
const box=document.getElementById(`count-box-${player}`);
if(!box)return;
box.classList.remove("count-surge-gold"),box.offsetWidth,box.classList.add("count-surge-gold");
setTimeout(()=>box.classList.remove("count-surge-gold"),760);
const rect=box.getBoundingClientRect();
if(!rect.width&&!rect.height)return;
const cx=rect.left+rect.width/2,cy=rect.top+rect.height/2;
const spawner=document.getElementById("center-core-spawner");
if(spawner) {
playCoreTransferAnimation(spawner,box,`✨ +${delta} COUNT`,"soulP1",Math.min(delta,4));
}
const ring=document.createElement("div");
Object.assign(ring.style,{position:"fixed",left:`${cx}px`,top:`${cy}px`,width:"44px",height:"44px",borderRadius:"50%",border:"3px solid #fde047",boxShadow:"0 0 26px 8px rgba(250,204,21,0.9), inset 0 0 12px rgba(254,240,138,0.8)",pointerEvents:"none",zIndex:"16050",transform:"translate(-50%,-50%)"});
document.body.appendChild(ring);
ring.animate([{transform:"translate(-50%,-50%) scale(0.45)",opacity:1},{transform:"translate(-50%,-50%) scale(2.4)",opacity:0}],{duration:560,easing:"cubic-bezier(0.16,1,0.3,1)",fill:"forwards"}).onfinish=()=>ring.remove();
const badge=document.createElement("div");
badge.className="core-fx-badge";
badge.innerText=`⚡ COUNT +${delta}`;
Object.assign(badge.style,{left:`${cx}px`,top:`${Math.max(28,cy-18)}px`,background:"linear-gradient(135deg,rgba(120,53,15,0.96),rgba(202,138,4,0.96))",border:"2px solid #fef08a",color:"#ffffff",textShadow:"0 1px 4px #000",boxShadow:"0 0 22px 4px rgba(250,204,21,0.85)"});
document.body.appendChild(badge);
badge.animate([{transform:"translate(-50%,-40%) scale(0.55)",opacity:0},{transform:"translate(-50%,-105%) scale(1.22)",opacity:1,offset:.3},{transform:"translate(-50%,-145%) scale(1.05)",opacity:1,offset:.78},{transform:"translate(-50%,-185%) scale(0.92)",opacity:0}],{duration:920,easing:"cubic-bezier(0.22,1,0.36,1)",fill:"forwards"}).onfinish=()=>badge.remove();
}
window.playCountIncreaseAnimation=playCountIncreaseAnimation;
function updateCounter(e,t) {
const o=parseInt(gameState[e],10)||0;
let a=o+t;
["p1_reserve","p1_trash_core","p2_reserve","p2_trash_core","p1_life","p2_life","p1_count","p2_count"].includes(e)&&a<0&&(a=0);
const n=a-o;
if(gameState[e]=a,0!==n) {
triggerCounterKeyFlash(e,n);
if(("p1_count"===e||"p2_count"===e)&&n>0) {
const cp="p2_count"===e?"p2":"p1";
playCountIncreaseAnimation(cp,n);
const ts=Date.now();
lastSeenActionEffectTime=ts,gameState.lastActionEffect={type:"countIncrease",player:cp,delta:n,timestamp:ts};
}
const t= {
p1_reserve:"reserve-box-p1",p2_reserve:"reserve-box-p2",p1_trash_core:"trash-core-box-p1",p2_trash_core:"trash-core-box-p2",p1_life:"life-box-p1",p2_life:"life-box-p2"
}
[e],r=document.getElementById("center-core-spawner");
if(t&&r) {
const o=e.endsWith("_life")?"life":"cost";
n>0?playCoreTransferAnimation(r,t,null,o,n):playCoreTransferAnimation(t,r,null,o,Math.abs(n));
const a=Date.now();
lastSeenActionEffectTime=a,gameState.lastActionEffect= {
type:"counterSpaceCore",boxId:t,orbTheme:o,delta:n,timestamp:a
}
}
"p1_life"===e&&o>0&&0===a?triggerZeroLifeSequence("p1"):"p2_life"===e&&o>0&&0===a&&triggerZeroLifeSequence("p2")
}
updateAllUI(),updateRoomState()
}
function payCost(e) {
if(gameState[`${e}_reserve`]<=0) {
if(gameState.soulCoreLocation?.[e]==="reserve")setSoulCoreLocation(e,"trash");
return;
}
gameState[`${e}_reserve`]-=1,gameState[`${e}_trash_core`]+=1;
const t=Date.now();
lastSeenActionEffectTime=t,gameState.lastActionEffect= {
type:"payCost",player:e,count:1,timestamp:t
},triggerCounterKeyFlash(`${e}_reserve`,-1),triggerCounterKeyFlash(`${e}_trash_core`,1),playCoreTransferAnimation(`reserve-box-${e}`,`trash-core-box-${e}`,"💎 PAY COST (-1 RESERVE ➔ TRASH)","cost",1),updateAllUI(),updateRoomState()
}
function recoverCore(e) {
gameState[`${e}_trash_core`]<=0||(gameState[`${e}_trash_core`]-=1,gameState[`${e}_reserve`]+=1,triggerCounterKeyFlash(`${e}_trash_core`,-1),triggerCounterKeyFlash(`${e}_reserve`,1),playCoreTransferAnimation(`trash-core-box-${e}`,`reserve-box-${e}`,"RECOVER CORE (+1 RESERVE)","refresh",1),updateAllUI(),updateRoomState())
}
function recoverAllCores(e) {
const t=parseInt(gameState[`${e}_trash_core`],10)||0,o="trash"===gameState.soulCoreLocation[e];
t<=0&&!o||(t>0&&(gameState[`${e}_trash_core`]=0,gameState[`${e}_reserve`]=(parseInt(gameState[`${e}_reserve`],10)||0)+t,triggerCounterKeyFlash(`${e}_trash_core`,-t),triggerCounterKeyFlash(`${e}_reserve`,t)),o&&(gameState.soulCoreLocation[e]="reserve",0===t&&(triggerCounterKeyFlash(`${e}_trash_core`,-1),triggerCounterKeyFlash(`${e}_reserve`,1))),playCoreTransferAnimation(`trash-core-box-${e}`,`reserve-box-${e}`,`RECOVER ALL (+${t+(o?1:0)} RESERVE)`,"refresh",t+(o?1:0)),updateAllUI(),updateRoomState())
}
function refreshState(e) {
const t=parseInt(gameState[`${e}_trash_core`],10)||0,o="trash"===gameState.soulCoreLocation[e],a=t+1;
gameState[`${e}_trash_core`]=0,gameState[`${e}_reserve`]=(parseInt(gameState[`${e}_reserve`],10)||0)+a,(t>0||o)&&triggerCounterKeyFlash(`${e}_trash_core`,-(t||1)),triggerCounterKeyFlash(`${e}_reserve`,a),o&&(gameState.soulCoreLocation[e]="reserve");
const n=t+(o?1:0)+1,r=t>0||o?`⟳ 回復狀態 (+${t} 回收 & +1 CORE)`:"⟳ 回復狀態 (+1 RESERVE CORE)",s=Date.now();
lastSeenActionEffectTime=s,gameState.lastActionEffect= {
type:"refreshState",player:e,count:n,timestamp:s
},playCoreTransferAnimation(`trash-core-box-${e}`,`reserve-box-${e}`,r,"refresh",n);
const l=`field-${e}`,d=`zone-god-${e}`;
Object.values(gameState.cards).forEach(e=> {
if(e.zone===l||e.zone===d) {
const t=((e.rotation||0)%360+360)%360;
if(t!==0||e.battleState) {
e.battleState="";
e.rotation=t>=180?90:0;
const o=document.getElementById(e.id);
o&&(applyCardVisualState(e,o),triggerElementColorFlash(o,"green"))
}
}
});
const c=gameState[`${e}Deck`];
c&&c.length>0?moveCardToZone(c[0],`hand-${e}`):(updateAllUI(),updateRoomState())
}
function takeLife(e) {
const t=parseInt(gameState[`${e}_life`],10)||0;
if(t<=0)return;
const o=t-1;
gameState[`${e}_life`]=o,gameState[`${e}_reserve`]+=1;
const a=Date.now();
lastSeenActionEffectTime=a,gameState.lastActionEffect= {
type:"takeLife",player:e,count:1,timestamp:a
},triggerCounterKeyFlash(`${e}_life`,-1),triggerCounterKeyFlash(`${e}_reserve`,1),playCoreTransferAnimation(`life-box-${e}`,`reserve-box-${e}`,"⚡ TAKE LIFE (-1 LIFE ➔ +1 RESERVE)","life",1),t>0&&0===o&&triggerZeroLifeSequence(e),updateAllUI(),updateRoomState()
}
function getSoulCoreLocationElement(e,t) {
if(!t)return null;
const o= {
reserve:`slot_${e}_soul_reserve`,trash:`slot_${e}_soul_trash`,count:`slot_${e}_soul_count`,life:`slot_${e}_soul_life`
},a= {
reserve:`reserve-box-${e}`,trash:`trash-core-box-${e}`,count:`count-box-${e}`,life:`life-box-${e}`
};
if(o[t]) {
const e=document.getElementById(o[t]);
if(e) {
const t=e.getBoundingClientRect();
if(t.width>0&&t.height>0)return e
}
return document.getElementById(a[t])
}
const n=document.getElementById(t);
return n?n.querySelector(".card-soul-btn")||n.querySelector(".card-controls")||n:null
}
function playSoulCoreMoveAnimation(e,t,o) {
if(!t||!o||t===o)return;
const a=getSoulCoreLocationElement(e,t),n=getSoulCoreLocationElement(e,o);
a&&n&&playCoreTransferAnimation(a,n,"★ SOUL CORE","p2"===e?"soulP2":"soulP1",1)
}
function bindSoulCoreDragEvents(e,t,o) {
e.style.touchAction="none",e.style.userSelect="none",e.draggable=!1,e.addEventListener("dragstart",e=>e.preventDefault());
let a=null,n=0,r=0,s=!1;
e.addEventListener("pointerdown",t=> {
if(void 0===t.button||0===t.button) {
t.preventDefault(),t.stopPropagation(),a=t.pointerId,n=t.clientX,r=t.clientY,s=!1;try {
e.setPointerCapture(t.pointerId)
}
catch(e) {
}
}
}),e.addEventListener("pointermove",e=> {
if(a!==e.pointerId)return;const o=t();if(o) {
if(!s&&Math.hypot(e.clientX-n,e.clientY-r)>5) {
s=!0,draggedSoulOwner=o,draggedCard=null,isDraggingCenterCore=!1,draggedZoneCoreInfo=null,draggedGodCoreCardId=null;const t=document.getElementById("core-drag-ghost");if(t){t.style.background="radial-gradient(circle at 35% 35%, #fecaca 0%, #ef4444 45%, #7f1d1d 100%)";bsShowDragGhost(t,e.clientX,e.clientY)}
}
if(s) {
e.preventDefault();bsMoveDragGhost(document.getElementById("core-drag-ghost"),e.clientX,e.clientY,null,hit=>hit.closest(".card")||hit.closest(`#trash-core-box-${o}, #reserve-box-${o}, #life-box-${o}, #count-box-${o}`))
}
}
});
const l=n=> {
if(a!==n.pointerId)return;
try {
e.hasPointerCapture(n.pointerId)&&e.releasePointerCapture(n.pointerId)
}
catch(e) {
}
a=null;
const r=document.getElementById("core-drag-ghost");
r&&(r.style.display="none",r.style.background="",r.style.filter=""),bsClearDragOver();
const l=t();
if(s) {
if(s=!1,draggedSoulOwner=null,"pointerup"===n.type&&l) {
const e=document.elementFromPoint(n.clientX,n.clientY);
if(!e)return;
const t=e.closest(".card");
if(t&&t.id) {
const e=gameState.cards[t.id];
if(e&&e.owner===l&&e.zone&&e.zone.startsWith("field-"))return void setSoulCoreLocation(l,e.id)
}
const o=e.closest(`#trash-core-box-${l}, #reserve-box-${l}, #life-box-${l}, #count-box-${l}`);
o&&setSoulCoreLocation(l,o.id.startsWith("trash-core")?"trash":o.id.startsWith("reserve")?"reserve":o.id.startsWith("life")?"life":"count")
}
}
else"pointerup"===n.type&&o&&o(n)
};
e.addEventListener("pointerup",l),e.addEventListener("pointercancel",l)
}
function createSoulCoreTokenElement(e) {
const t=document.createElement("div");
return t.className=`soul-core-token soul-core-${e}`,t.innerText="S",t.title="Soul Core (按住可直接拖曳至卡牌/Reserve/Trash/Life/Count，或點擊切換)",bindSoulCoreDragEvents(t,()=>e,()=> {
setSoulCoreLocation(e,"reserve"===gameState.soulCoreLocation[e]?"trash":"reserve")
}),t
}
function setSoulCoreLocation(e,t) {
const o=gameState.soulCoreLocation[e];
o!==t&&(["reserve","trash","count","life"].includes(o)?triggerCounterKeyFlash("trash"===o?`${e}_trash_core`:`${e}_${o}`,-1):o&&gameState.cards[o]&&triggerCardCoreFlash(o,-1),["reserve","trash","count","life"].includes(t)?triggerCounterKeyFlash("trash"===t?`${e}_trash_core`:`${e}_${t}`,1):t&&gameState.cards[t]&&triggerCardCoreFlash(t,1),playSoulCoreMoveAnimation(e,o,t)),gameState.soulCoreLocation[e]=t,updateAllUI(),updateRoomState()
}
function addSpawnedCoreToCard(e) {
const t=gameState.cards[e];
if(!t||!t.zone)return;
if(!t.zone.startsWith("field-")&&!t.zone.startsWith("zone-god-"))return;
t.cores=(t.cores||0)+1;
const o=document.getElementById(e);
if(o) {
const e=o.querySelector(".card-cores");
e&&(e.innerText=getDisplayedCardCoreCount(t))
}
const a=document.getElementById("center-core-spawner"),n=o?o.querySelector(".card-controls")||o:e;
a&&playCoreTransferAnimation(a,n,"+1 CORE","cost",1);
const r=Date.now();
lastSeenActionEffectTime=r,gameState.lastActionEffect= {
type:"centerCoreAdd",cardId:e,player:t.owner,count:1,timestamp:r
},triggerCardCoreFlash(e,1),updateAllUI(),updateRoomState()
}
function transferZoneCoreToTarget(e,t,o,a) {
const n= {
trash:`${e}_trash_core`,reserve:`${e}_reserve`,life:`${e}_life`,count:`${e}_count`
}
[t],r= {
trash:`trash-core-box-${e}`,reserve:`reserve-box-${e}`,life:`life-box-${e}`,count:`count-box-${e}`
}
[t];
if(!n||!r)return;
const s=parseInt(gameState[n],10)||0;
if(s<=0)return;
if("card"===o) {
const e=gameState.cards[a];
if(!e||!e.zone||!e.zone.startsWith("field-")&&!e.zone.startsWith("zone-god-"))return;
gameState[n]=s-1,e.cores=(e.cores||0)+1;
const t=document.getElementById(e.id);
if(t) {
const o=t.querySelector(".card-cores");
o&&(o.innerText=getDisplayedCardCoreCount(e))
}
playCoreTransferAnimation(r,t?t.querySelector(".card-controls")||t:e.id,"+1 CORE","cost",1);
const o=Date.now();
return lastSeenActionEffectTime=o,gameState.lastActionEffect= {
type:"zoneCoreTransfer",srcBoxId:r,targetType:"card",targetId:e.id,orbTheme:"cost",count:1,timestamp:o
},triggerCounterKeyFlash(n,-1),triggerCardCoreFlash(e.id,1),updateAllUI(),void updateRoomState()
}
if("space"===o) {
const e=document.getElementById("center-core-spawner");
gameState[n]=s-1;
const o="life"===t?"life":"cost";
e&&playCoreTransferAnimation(r,e,"-1 CORE ➔ 空間",o,1);
const a=Date.now();
return lastSeenActionEffectTime=a,gameState.lastActionEffect= {
type:"zoneCoreTransfer",srcBoxId:r,targetType:"space",targetId:"center-core-spawner",orbTheme:o,count:1,timestamp:a
},triggerCounterKeyFlash(n,-1),"p1_life"===n&&s>0&&0===gameState.p1_life&&triggerZeroLifeSequence("p1"),"p2_life"===n&&s>0&&0===gameState.p2_life&&triggerZeroLifeSequence("p2"),updateAllUI(),void updateRoomState()
}
const l=a||e;
if(l===e&&o===t)return;
const d= {
trash:`${l}_trash_core`,reserve:`${l}_reserve`,life:`${l}_life`,count:`${l}_count`
}
[o],c= {
trash:`trash-core-box-${l}`,reserve:`reserve-box-${l}`,life:`life-box-${l}`,count:`count-box-${l}`
}
[o];
if(!d||!c)return;
gameState[n]=s-1,gameState[d]=(parseInt(gameState[d],10)||0)+1;
const i="life"===t||"life"===o?"life":"trash"===t&&"reserve"===o?"refresh":"cost";
playCoreTransferAnimation(r,c,`CORE ➔ ${o.toUpperCase()}`,i,1);
const u=Date.now();
lastSeenActionEffectTime=u,gameState.lastActionEffect= {
type:"zoneCoreTransfer",srcBoxId:r,targetType:o,targetId:c,orbTheme:i,count:1,timestamp:u
},triggerCounterKeyFlash(n,-1),triggerCounterKeyFlash(d,1),"p1_life"===n&&s>0&&0===gameState.p1_life&&triggerZeroLifeSequence("p1"),"p2_life"===n&&s>0&&0===gameState.p2_life&&triggerZeroLifeSequence("p2"),updateAllUI(),updateRoomState()
}
function transferCardCoreToTarget(e,t,o) {
const a=gameState.cards[e];
if(!a||!a.zone)return;
if(!a.zone.startsWith("field-")&&!a.zone.startsWith("zone-god-")||(a.cores||0)<=0)return;
const n=document.getElementById(e),r=n?n.querySelector(".card-controls")||n:e;
if("space"===t) {
if(a.cores=(a.cores||0)-1,n) {
const e=n.querySelector(".card-cores");
e&&(e.innerText=getDisplayedCardCoreCount(a))
}
const t=document.getElementById("center-core-spawner");
t&&playCoreTransferAnimation(r,t,"-1 CORE ➔ 空間","cost",1);
const o=Date.now();
return lastSeenActionEffectTime=o,gameState.lastActionEffect= {
type:"cardCoreTransfer",sourceCardId:e,targetType:"space",targetId:"center-core-spawner",player:a.owner,count:1,timestamp:o
},triggerCardCoreFlash(e,-1),updateAllUI(),void updateRoomState()
}
if("card"===t) {
const t=o;
if(!t||t===e)return;
const s=gameState.cards[t];
if(!s||!s.zone||!s.zone.startsWith("field-")&&!s.zone.startsWith("zone-god-"))return;
if(a.cores=(a.cores||0)-1,s.cores=(s.cores||0)+1,n) {
const e=n.querySelector(".card-cores");
e&&(e.innerText=getDisplayedCardCoreCount(a))
}
const l=document.getElementById(t);
if(l) {
const e=l.querySelector(".card-cores");
e&&(e.innerText=getDisplayedCardCoreCount(s))
}
playCoreTransferAnimation(r,l?l.querySelector(".card-controls")||l:t,"CORE 轉移 (-1 ➔ +1)","cost",1);
const d=Date.now();
return lastSeenActionEffectTime=d,gameState.lastActionEffect= {
type:"cardCoreTransfer",sourceCardId:e,targetType:"card",targetId:t,player:a.owner,count:1,timestamp:d
},triggerCardCoreFlash(e,-1),triggerCardCoreFlash(t,1),updateAllUI(),void updateRoomState()
}
const s=o||a.owner,l= {
trash:`${s}_trash_core`,reserve:`${s}_reserve`,life:`${s}_life`,count:`${s}_count`
}
[t],d= {
trash:`trash-core-box-${s}`,reserve:`reserve-box-${s}`,life:`life-box-${s}`,count:`count-box-${s}`
}
[t];
if(!l||!d)return;
if(a.cores=(a.cores||0)-1,gameState[l]=(parseInt(gameState[l],10)||0)+1,n) {
const e=n.querySelector(".card-cores");
e&&(e.innerText=getDisplayedCardCoreCount(a))
}
playCoreTransferAnimation(r,d, {
trash:"CORE (-1 ➔ +1 TRASH)",reserve:"CORE (-1 ➔ +1 RESERVE)",life:"CORE (-1 ➔ +1 LIFE)",count:"CORE (-1 ➔ +1 COUNT)"
}
[t],"life"===t?"life":"cost",1);
const c=Date.now();
lastSeenActionEffectTime=c,gameState.lastActionEffect= {
type:"cardCoreTransfer",sourceCardId:e,targetType:t,targetId:d,player:s,count:1,timestamp:c
},triggerCardCoreFlash(e,-1),triggerCounterKeyFlash(l,1),updateAllUI(),updateRoomState()
}
function dropSoulCore(e,t,o) {
const a=e.dataTransfer.getData("text/plain");
(a&&a.startsWith("SOUL:")||draggedSoulOwner)&&(e.preventDefault(),e.stopPropagation(),document.querySelectorAll(".drag-over").forEach(e=>e.classList.remove("drag-over")),(a&&a.startsWith("SOUL:")?a.split(":")[1]:draggedSoulOwner)===t&&setSoulCoreLocation(t,o))
}
function dropOnTrashCoreBox(e,t) {
dropOnCounterBox(e,t,"trash")
}
function dropOnCounterBox(e,t,o) {
const a=e.dataTransfer.getData("text/plain");
if("CENTER_CORE"===a||isDraggingCenterCore)return e.preventDefault(),e.stopPropagation(),isDraggingCenterCore=!1,document.querySelectorAll(".drag-over").forEach(e=>e.classList.remove("drag-over")),void updateCounter("trash"===o?`${t}_trash_core`:`${t}_${o}`,1);
if(a&&a.startsWith("ZONE_CORE:")||draggedZoneCoreInfo) {
e.preventDefault(),e.stopPropagation(),document.querySelectorAll(".drag-over").forEach(e=>e.classList.remove("drag-over"));
let n=draggedZoneCoreInfo?.player,r=draggedZoneCoreInfo?.place;
if(a&&a.startsWith("ZONE_CORE:")) {
const e=a.split(":");
n=e[1],r=e[2]
}
return draggedZoneCoreInfo=null,void(n&&r&&transferZoneCoreToTarget(n,r,o,t))
}
if(a&&a.startsWith("CARD_CORE:")||a&&a.startsWith("GOD_CORE:")||draggedGodCoreCardId) {
e.preventDefault(),e.stopPropagation(),document.querySelectorAll(".drag-over").forEach(e=>e.classList.remove("drag-over"));
const n=a&&a.includes(":")?a.split(":")[1]:draggedGodCoreCardId;
return draggedGodCoreCardId=null,void(n&&gameState.cards[n]&&transferCardCoreToTarget(n,o,t))
}
dropSoulCore(e,t,o)
}
function dropOnCenterSpace(e) {
e.preventDefault(),e.stopPropagation(),document.querySelectorAll(".drag-over").forEach(e=>e.classList.remove("drag-over"));
const t=e.dataTransfer.getData("text/plain");
if(t&&t.startsWith("CARD_CORE:")||t&&t.startsWith("GOD_CORE:")||draggedGodCoreCardId) {
const e=t&&t.includes(":")?t.split(":")[1]:draggedGodCoreCardId;
return draggedGodCoreCardId=null,void(e&&gameState.cards[e]&&transferCardCoreToTarget(e,"space",null))
}
if(t&&t.startsWith("ZONE_CORE:")||draggedZoneCoreInfo) {
let e=draggedZoneCoreInfo?.player,o=draggedZoneCoreInfo?.place;
if(t&&t.startsWith("ZONE_CORE:")) {
const a=t.split(":");
e=a[1],o=a[2]
}
draggedZoneCoreInfo=null,e&&o&&transferZoneCoreToTarget(e,o,"space",null)
}
}
function updateSoulCoreUI(e) {
const t=gameState.soulCoreLocation[e]||"reserve";
["reserve","trash","count","life"].forEach(o=> {
const a=document.getElementById(`slot_${e}_soul_${o}`);if(a)if(a.innerHTML="",t===o)a.appendChild(createSoulCoreTokenElement(e));else {
const t=document.createElement("div");t.className="soul-core-slot-empty",t.innerText="S",t.title=`點擊將 Soul Core 移至 ${o.toUpperCase()}`,t.onclick=t=> {
t.stopPropagation(),setSoulCoreLocation(e,o)
},a.appendChild(t)
}
}),Object.values(gameState.cards).forEach(o=> {
if(o.owner!==e)return;const a=document.getElementById(o.id);if(!a)return;const n=a.querySelector(".card-soul-btn");t===o.id?(a.classList.add("has-soul-core"),n&&(n.classList.add("soul-active"),n.title="Soul Core 目前在此卡上 (點擊移回 Reserve，或直接拖曳)")):(a.classList.remove("has-soul-core"),n&&(n.classList.remove("soul-active"),n.title="點擊將 Soul Core 放置到此卡上"));const r=a.querySelector(".card-cores"),s=getDisplayedCardCoreCount(o);r&&String(r.innerText)!==String(s)&&(r.innerText=s)
})
}
!function() {
const e=document.getElementById("center-core-spawner"),t=document.getElementById("core-drag-ghost");
if(!e)return;
e.addEventListener("dragstart",e=> {
"MOBILE"!==controlMode?(e.stopPropagation(),isDraggingCenterCore=!0,draggedCard=null,draggedSoulOwner=null,e.dataTransfer.setData("text/plain","CENTER_CORE")):e.preventDefault()
}),e.addEventListener("dragend",()=> {
isDraggingCenterCore=!1,document.querySelectorAll(".drag-over").forEach(e=>e.classList.remove("drag-over"))
});
let o=null;
e.addEventListener("pointerdown",a=> {
if("MOBILE"===controlMode||"touch"===a.pointerType) {
a.preventDefault(),a.stopPropagation(),o=a.pointerId,isDraggingCenterCore=!0;try {
e.setPointerCapture(a.pointerId)
}
catch(e) {
}
bsShowDragGhost(t,a.clientX,a.clientY)
}
}),e.addEventListener("pointermove",e=> {
if(o!==e.pointerId||!isDraggingCenterCore)return;e.preventDefault();bsMoveDragGhost(t,e.clientX,e.clientY,null,hit=>hit.closest(".card")||hit.closest("#trash-core-box-p1, #trash-core-box-p2, #reserve-box-p1, #reserve-box-p2, #life-box-p1, #life-box-p2, #count-box-p1, #count-box-p2"))
});
const a=a=> {
if(o===a.pointerId) {
try {
e.hasPointerCapture(a.pointerId)&&e.releasePointerCapture(a.pointerId)
}
catch(e) {
}
if(o=null,isDraggingCenterCore=!1,t&&(t.style.display="none"),bsClearDragOver(),"pointerup"===a.type) {
const e=document.elementFromPoint(a.clientX,a.clientY);
if(!e)return;
const t=e.closest(".card");
if(t&&t.id)return void addSpawnedCoreToCard(t.id);
const o=e.closest("#trash-core-box-p1, #trash-core-box-p2, #reserve-box-p1, #reserve-box-p2, #life-box-p1, #life-box-p2, #count-box-p1, #count-box-p2");
if(o) {
const e=o.id.endsWith("p2")?"p2":"p1";
updateCounter(o.id.startsWith("trash-core")?`${e}_trash_core`:o.id.startsWith("reserve")?`${e}_reserve`:o.id.startsWith("life")?`${e}_life`:`${e}_count`,1)
}
}
}
};
e.addEventListener("pointerup",a),e.addEventListener("pointercancel",a)
}
();
const CUSTOM_CARDBACK_STORAGE_KEY="bs_custom_cardback_base64";
function applyCustomCardBackUrl(e) {
e&&document.documentElement.style.setProperty("--bs-cardback-svg",`url("${e}")`)
}
try {
const e=localStorage.getItem("bs_custom_cardback_base64");
e&&applyCustomCardBackUrl(e)
}
catch(e) {
}
async function uploadCustomCardBack(e) {
const t=e.target.files&&e.target.files[0];
if(t) {
try {
const o=await compressImageBlob(t,500,700,.88);
applyCustomCardBackUrl(o);
try {
localStorage.setItem("bs_custom_cardback_base64",o)
}
catch(e) {
}
cardImageCache.custom_cardback=o,window.uploadPlayerCardImages&&window.uploadPlayerCardImages("system", {
custom_cardback:o
}),window.saveGlobalCardBackToCloud&&await window.saveGlobalCardBackToCloud(o),showNotice("已成功上傳並全球同步套用你的 BS 卡背至所有玩家！")
}
catch(e) {
console.error("Upload cardback failed:",e),showNotice("讀取卡背圖片失敗。")
}
e.target.value=""
}
}
function compressImageBlob(e,t=500,o=700,a=.84) {
return new Promise((n,r)=> {
const s=URL.createObjectURL(e),l=new Image;l.onload=()=> {
URL.revokeObjectURL(s);let e=l.naturalWidth||t,r=l.naturalHeight||o;const d=Math.min(t/e,o/r,1);e=Math.round(e*d),r=Math.round(r*d);const c=document.createElement("canvas");c.width=e,c.height=r;const i=c.getContext("2d");i.imageSmoothingEnabled=!0,i.imageSmoothingQuality="high",i.drawImage(l,0,0,e,r),n(c.toDataURL("image/jpeg",a))
},l.onerror=()=> {
URL.revokeObjectURL(s),r(new Error("圖片無法解碼，請使用 JPG、PNG 或 WebP 圖片。"))
},l.src=s
})
}
let catalogEntries=[],catalogRevision=null,catalogImage="",catalogImageFile=null,catalogBusy=!1,catalogImageVersion=0;
Object.defineProperty(window,"catalogEntries",{configurable:!0,get(){return catalogEntries},set(e){catalogEntries=Array.isArray(e)?e:[]}});
const catalogStatus=e=> {
document.getElementById("card-db-status").textContent=e
};
function normalizeCatalogCard(e) {
if(!e||"object"!=typeof e||Array.isArray(e))throw Error("卡片資料格式不正確");
const t=String(e.number||"").trim().toUpperCase(),o=String(e.name||"").trim();
if(!/^[A-Z0-9][A-Z0-9-]{0,63}(?:\([AB]\))?$/.test(t))throw Error("卡號格式不正確（可用 (A) 或 (B) 面）");
if(!o||o.length>200)throw Error(`${t} 請填寫卡名（最多 200 字）`);
const a=String(e.type||"").trim(),n=String(e.effect||"").trim();
if(a.length>80||n.length>16e3)throw Error(`${t} 的種類或效果太長`);
const r=(e,o,a)=> {
if(""===e||null==e)return null;
const n=Number(e);
if(!Number.isSafeInteger(n)||n<0||n>o)throw Error(`${t} 的${a}不正確`);
return n
},s=r(e.cost,999,"費用");
if(void 0!==e.levels&&!Array.isArray(e.levels))throw Error(`${t} 的 levels 必須是陣列`);
const l=(e.levels||[]).map(e=> {
if(!e||"object"!=typeof e)throw Error(`${t} 的等級格式不正確`);const o=r(e.level,99,"等級"),a=r(e.core,999,"Core"),n=r(e.bp,999999999,"BP");if(null===o||0===o||null===a||null===n)throw Error(`${t} 的每個等級需要等級、Core 和 BP`);const s=r(e.count,999,"Count");return {
level:o,core:a,bp:n,...null===s? {
}
: {
count:s
}
}
});
if(l.length>20||new Set(l.map(e=>e.level)).size!==l.length)throw Error(`${t} 的等級重複或過多`);
if(e.oc&&(null===r(e.oc.count,999,"OC Count")||null===r(e.oc.bp,999999999,"OC BP")))throw Error("請填齊 OC Count 及 BP 加成");
const d=String(e.image||"");
if(d&&(!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(d)||d.length>6e5))throw Error(`${t} 的圖片格式不正確或太大`);
const c= {
};
for(const o of["attribute","family","rarity","reduction","symbol"])if(c[o]=String(e[o]||"").trim(),c[o].length>200)throw Error(`${t} 的卡片資料太長`);
return {
...c,imageKeys:[...new Set((Array.isArray(e.imageKeys)?e.imageKeys:[]).filter(e=>/^[a-f0-9]{64}$/.test(e)))].slice(0,100),number:t,name:o,type:a,cost:s,...e.oc? {
oc: {
count:r(e.oc.count,999,"OC Count"),bp:r(e.oc.bp,999999999,"OC BP")
}
}
: {
},levels:l.sort((e,t)=>e.level-t.level),effect:n,...(Array.isArray(e.structuredEffects)&&e.structuredEffects.length?{structuredEffects:e.structuredEffects.slice(0,24)}:{}),image:d,imageKey:/^[a-f0-9]{64}$/.test(e.imageKey||"")?e.imageKey:""
}
}
async function catalogCloud() {
for(let e=0;e<80;e++) {
if(window.cardCatalogCloud)return window.cardCatalogCloud;
await new Promise(e=>setTimeout(e,100))
}
throw Error("無法連接共用資料庫，請檢查網路並重新載入。")
}
async function openCardDatabase() {
cancelCatalogEdit(),document.getElementById("card-db-modal").classList.remove("hidden"),await refreshCardDatabase(!1)
}
function closeCardDatabase() {
catalogImageVersion++,catalogEditContext=null,document.getElementById("card-db-modal").classList.add("hidden")
}
async function refreshCardDatabase(force=!1) {
catalogStatus(force?"正在從雲端重新載入卡池…":"正在載入共用卡片資料…");
try {
catalogEntries=await(await catalogCloud()).list(!!force),renderCardDatabase(),await indexCatalogImages(),window.updateCatalogEffectsVersionUI&&window.updateCatalogEffectsVersionUI(),catalogStatus(`共 ${catalogEntries.length} 張卡片`)
}
catch(e) {
catalogStatus("載入失敗："+e.message)
}
}
window.BSRefinedTracker = (function () {
const STORE_KEY = "bs_refined_cards_v1";
let cache = null;
function load() {
if (cache) return cache;
try { cache = JSON.parse(localStorage.getItem(STORE_KEY) || "{}"); } catch (e) { cache = {}; }
if (!cache || typeof cache !== "object") cache = {};
return cache;
}
function save() {
try { localStorage.setItem(STORE_KEY, JSON.stringify(load())); } catch (e) {}
}
function normNum(num) { return String(num || "").trim().toUpperCase(); }
return {
markMany(numbers, deckLabel = "") {
const db = load();
const now = new Date().toISOString().slice(0, 10);
const cleanNums = [];
(numbers || []).forEach(n => {
const k = normNum(n);
if (!k) return;
cleanNums.push(k);
db[k] = { deck: deckLabel || db[k]?.deck || "v28", date: now };
});
if (deckLabel && cleanNums.length) {
db.__decks = db.__decks || {};
db.__decks[String(deckLabel).trim().toLowerCase()] = { numbers: [...new Set(cleanNums)], date: now, label: deckLabel };
}
save();
},
getInfo(cardOrNum) {
const c = (cardOrNum && typeof cardOrNum === "object") ? cardOrNum : (window.catalogByNumber?.get(normNum(cardOrNum)) || null);
const num = normNum(typeof cardOrNum === "string" ? cardOrNum : c?.number);
const stored = load()[num];
if (stored) return { refined: true, deck: stored.deck || "已精修", date: stored.date || "" };
if (c && Array.isArray(c.structuredEffects) && c.structuredEffects.length) {
const withDeck = c.structuredEffects.find(e => e && e.refinedDeck);
if (withDeck) return { refined: true, deck: String(withDeck.refinedDeck), date: "" };
if (c.structuredEffects.some(e => e && (Number(e.schema || 0) >= 28 || e.customEdited))) {
return { refined: true, deck: c.structuredEffects.some(e => e?.customEdited) ? "手動自訂" : "v28", date: "" };
}
}
return { refined: false, deck: "", date: "" };
},
isRefined(cardOrNum) { return this.getInfo(cardOrNum).refined; },
getDeckStats(entriesOrRec) {
const seen = new Set();
let total = 0, refined = 0;
const pendingNums = [];
let rawList = [];
if (Array.isArray(entriesOrRec)) rawList = entriesOrRec;
else if (entriesOrRec && typeof entriesOrRec === "object") {
if (Array.isArray(entriesOrRec.cardNumbers) && entriesOrRec.cardNumbers.length) rawList = entriesOrRec.cardNumbers;
else if (Array.isArray(entriesOrRec.entries) && entriesOrRec.entries.length) rawList = entriesOrRec.entries;
else if (Array.isArray(entriesOrRec.cards) && entriesOrRec.cards.length) rawList = entriesOrRec.cards;
}
for (const ent of rawList) {
const num = normNum(typeof ent === "string" ? ent : (ent?.catalogNumber || ent?.number || (typeof extractCardNumberFromFilename === "function" ? extractCardNumberFromFilename(ent?.name) : "")));
if (!num || seen.has(num)) continue;
seen.add(num);
total++;
if (this.isRefined(num)) refined++;
else pendingNums.push(num);
}
if (total === 0 && entriesOrRec && typeof entriesOrRec === "object" && !Array.isArray(entriesOrRec)) {
const dName = String(entriesOrRec.name || "").trim().toLowerCase();
const db = load();
const reg = dName && db.__decks?.[dName];
if (reg && Array.isArray(reg.numbers) && reg.numbers.length) {
return this.getDeckStats(reg.numbers);
}
if (dName && Array.isArray(window.catalogEntries) && window.catalogEntries.length) {
const tagged = window.catalogEntries.filter(c => Array.isArray(c?.structuredEffects) && c.structuredEffects.some(e => String(e?.refinedDeck || "").trim().toLowerCase() === dName));
if (tagged.length) {
const expectedTotal = Math.max(tagged.length, Number(entriesOrRec.uniqueCount || 0));
return { total: expectedTotal, refined: tagged.length, pending: Math.max(0, expectedTotal - tagged.length), complete: expectedTotal > 0 && tagged.length >= expectedTotal, pendingNums: [] };
}
}
}
return { total, refined, pending: total - refined, complete: total > 0 && refined === total, pendingNums };
}
};
})();
window._catalogRefinedFilter = "all";
window.setCatalogRefinedFilter = function (mode) {
window._catalogRefinedFilter = mode || "all";
document.querySelectorAll("#catalog-refined-filter-bar .bs-refined-filter-btn").forEach(btn => {
btn.classList.toggle("is-active", btn.dataset.refFilter === window._catalogRefinedFilter);
});
renderCardDatabase();
};
function renderCardDatabase() {
const e=document.getElementById("card-db-list");
e.replaceChildren();
const t=document.getElementById("card-db-search").value.trim().toLowerCase();
const baseList=catalogEntries.filter(x=>`${x.number} ${x.name}`.toLowerCase().includes(t));
let refCnt=0;
baseList.forEach(x=>{ if(window.BSRefinedTracker.isRefined(x)) refCnt++; });
const pendCnt=baseList.length-refCnt;
const fBar=document.getElementById("catalog-refined-filter-bar");
if(fBar){
const bAll=fBar.querySelector('[data-ref-filter="all"]');
const bRef=fBar.querySelector('[data-ref-filter="refined"]');
const bPen=fBar.querySelector('[data-ref-filter="pending"]');
if(bAll) bAll.textContent=`全部 (${baseList.length})`;
if(bRef) bRef.textContent=`✅ 已精修 (${refCnt})`;
if(bPen) bPen.textContent=`⏳ 待精修 (${pendCnt})`;
}
const mode=window._catalogRefinedFilter||"all";
const filtered=mode==="refined"?baseList.filter(x=>window.BSRefinedTracker.isRefined(x)):(mode==="pending"?baseList.filter(x=>!window.BSRefinedTracker.isRefined(x)):baseList);
for(const o of filtered) {
const tile=document.createElement("div");
tile.className="pool-card-tile";
const rInfo=window.BSRefinedTracker.getInfo(o);
const a=document.createElement("button");
a.type="button",a.title=o.number+" "+o.name+(rInfo.refined?` [✅ 已精修 · ${rInfo.deck}]`:" [⏳ 待精修]"),a.setAttribute("aria-label",a.title);
const n=document.createElement("img");
if(n.alt=a.title,o.image?n.src=o.image:(n.alt=o.number+"（未導入卡圖）",n.className="pool-missing-image"),a.append(n),a.onclick=()=> {
catalogDeleteMode?(catalogSelected.has(o.number)?catalogSelected.delete(o.number):catalogSelected.add(o.number),renderCardDatabase(),updateCatalogDeleteCount()):editCatalogCard(o.number)
},catalogDeleteMode) {
const cb=document.createElement("input");
cb.type="checkbox",cb.checked=catalogSelected.has(o.number),cb.setAttribute("aria-label","選取 "+o.number),cb.onchange=()=> {
cb.checked?catalogSelected.add(o.number):catalogSelected.delete(o.number),updateCatalogDeleteCount()
},tile.append(cb)
}
if(rInfo.refined){
const rb=document.createElement("span");
rb.className="pool-refined-badge";
rb.textContent=rInfo.deck&&rInfo.deck!=="v28"?`✅ ${rInfo.deck}`:"✅ 已精修";
tile.append(rb);
}
tile.append(a),e.append(tile)
}
}
function newCatalogCard() {
catalogBusy||(document.getElementById("card-db-list").classList.add("hidden"),document.querySelector("#card-db-modal .card-db-actions").classList.add("hidden"),document.getElementById("catalog-delete-one").classList.add("hidden"),delete document.getElementById("catalog-number").dataset.original,catalogImageVersion++,catalogRevision=null,catalogImage="",catalogImageFile=null,document.getElementById("card-db-form").reset(),delete document.getElementById("catalog-effect").dataset.origEffect,catalogSourceKey="",catalogEditContext=null,setCatalogLevels([]),document.getElementById("catalog-number").readOnly=!1,document.getElementById("card-db-form-title").textContent="新增卡片",document.getElementById("catalog-image-preview").classList.add("hidden"),document.getElementById("card-db-form").classList.remove("hidden"),document.getElementById("card-db-form").scrollIntoView( {
block:"nearest"
}))
}
function editCatalogCard(e) {
if(catalogBusy)return;
const t=catalogEntries.find(t=>t.number===e);
t&&(newCatalogCard(),catalogRevision=t.revision,catalogImage=t.image||"",catalogSourceKey=t.imageKey||"",["number","name","type","cost","effect","attribute","family","rarity","reduction","symbol"].forEach(e=>document.getElementById("catalog-"+e).value=t[e]??""),(document.getElementById("catalog-effect").dataset.origEffect=t.effect??""),document.getElementById("catalog-number").readOnly=!1,document.getElementById("catalog-number").dataset.original=e,document.getElementById("catalog-delete-one").classList.remove("hidden"),setCatalogLevels(t.levels||[]),setBraveBonus(t.braveBonus),setCatalogOC(t.oc),(document.getElementById("catalog-structured-effects")&&(document.getElementById("catalog-structured-effects").value=Array.isArray(t.structuredEffects)&&t.structuredEffects.length?JSON.stringify(t.structuredEffects,null,2):"")),document.getElementById("card-db-form-title").textContent="編輯 "+e,showCatalogImage())
}
function showCatalogImage() {
const e=document.getElementById("catalog-image-preview");
catalogImage?(e.src=catalogImage,e.classList.remove("hidden")):(e.removeAttribute("src"),e.classList.add("hidden"))
}
function extractCardNumberFromFilename(e) {
const t=String(e||"").replace(/^.*[\\/]/,"").replace(/\.[^.]+$/,"").normalize("NFKC").trim().toUpperCase();
if(!t||/^(?:FB_IMG|IMG|IMAGE|SCREENSHOT|PHOTO|PXL|DSC|WA)/i.test(t))return "";
const o=t.match(/\b([A-Z]{1,4}\d{1,3}-(?:10TH|TCP|TRV|RV|TX|CX|NX|XV|XX|CP|SP|LT|X|D|M|R|C|T)?[A-Z]{0,2}\d{1,4})(?:\s*\(([AB])\))?(?=[-_\s]|$)/);
if(!o)return "";
let a=o[1],face=o[2]||"";
if(!face) {
const n=t.slice((o.index||0)+o[0].length).match(/^[-_\s]+([AB])(?=[-_\s]|$)/);
if(n)face=n[1];
}
return face?`${a}(${face})`:a
}
async function selectCatalogImage(e) {
const t=e.target.files?.[0];
if(!t)return;
if(!t.type.startsWith("image/")||t.size>12582912)return catalogStatus("請選擇 12 MB 以內的圖片"),void(e.target.value="");
const o=++catalogImageVersion;
try {
const e=await compressImageBlob(t,400,560,.7);
if(o!==catalogImageVersion)return;
catalogImage=e,catalogSourceKey="",catalogImageFile=t,showCatalogImage();
const a=extractCardNumberFromFilename(t.name),n=document.getElementById("catalog-number");
a&&n?(n.value=a,catalogStatus(`卡牌圖片已載入，已自動偵測檔名並填入卡號：${a}`)):catalogStatus("卡牌圖片已載入。")
}
catch(e) {
catalogStatus("圖片讀取失敗："+e.message)
}
}
function cancelCatalogEdit() {
document.getElementById("card-db-list").classList.remove("hidden"),document.querySelector("#card-db-modal .card-db-actions").classList.remove("hidden"),catalogImageVersion++,catalogEditContext=null,document.getElementById("card-db-form").classList.add("hidden")
}
async function saveCatalogCard(e) {
if(e.preventDefault(),catalogBusy)return;
catalogBusy=!0,document.getElementById("catalog-save").disabled=!0;
const t=catalogEditContext,o=catalogRevision;
try {
const e= {
number:document.getElementById("catalog-number").value,name:document.getElementById("catalog-name").value,type:document.getElementById("catalog-type").value,cost:document.getElementById("catalog-cost").value,...Object.fromEntries(["attribute","family","rarity","reduction","symbol"].map(e=>[e,document.getElementById("catalog-"+e).value])),mirageCost:document.getElementById("catalog-mirage-cost")?.value??"",mirageReduction:document.getElementById("catalog-mirage-reduction")?.value??"",levels:readCatalogLevels(),braveBonus:readBraveBonus(),oc:readCatalogOC(),effect:document.getElementById("catalog-effect").value,structuredEffects:(()=>{const raw=(document.getElementById("catalog-structured-effects")?.value||"").trim();if(!raw)return[];const parsed=JSON.parse(raw);if(!Array.isArray(parsed))throw Error("結構化效果 JSON 必須是陣列 [...]");return parsed;})(),image:catalogImage
};
e.imageKey=catalogSourceKey||await cardImageKey(e.image),e.imageKeys=catalogEntries.find(t=>t.number===(document.getElementById("catalog-number").dataset.original||e.number))?.imageKeys||[];
const a=normalizeCatalogCard(e);
return catalogStatus("正在儲存…"),await(await catalogCloud()).save(a,o,document.getElementById("catalog-number").dataset.original||a.number),await finishCatalogLink(a,t),cancelCatalogEdit(),await refreshCardDatabase(),catalogStatus(a.number+" 已儲存至共用資料庫"),!0
}
catch(e) {
return catalogStatus("儲存失敗："+e.message),!1
}
finally {
catalogBusy=!1,document.getElementById("catalog-save").disabled=!1
}
}
const DECK_VAULT_DB_NAME="BSPrototypeDeckVaultDB",DECK_VAULT_STORE_NAME="savedDecks";
let currentEditingDeckId=null,currentEditingEntries=[],currentEditingCoverImage="";
function buildUniqueEntriesFromCardsArray(e) {
const t=new Map;
return(e||[]).forEach((e,o)=> {
e&&(t.has(e)?t.get(e).count+=1:t.set(e, {
imgBase64:e,count:1,name:`Card #${t.size+1}`
}))
}),Array.from(t.values())
}
function expandEntriesToCardsArray(e) {
const t=[];
return(e||[]).forEach(e=> {
const o=deckEntryCount(e);for(let a=0;a<o;a++)t.push(e.imgBase64)
}),t
}
function getDeckEntriesFromRecord(e) {
return e?Array.isArray(e.entries)&&e.entries.length>0?e.entries.map((e,t)=>( {
imgBase64:e.imgBase64,catalogNumber:e.catalogNumber||"",count:Math.max(0,parseInt(e.count,10)||0),name:e.name||`Card #${t+1}`
})):Array.isArray(e.cards)?buildUniqueEntriesFromCardsArray(e.cards):[]:[]
}
function openDeckVaultDB() {
return new Promise((e,t)=> {
if(!window.indexedDB)return void t(new Error("IndexedDB not supported"));const o=window.indexedDB.open(DECK_VAULT_DB_NAME);o.onupgradeneeded=e=> {
const t=e.target.result;t.objectStoreNames.contains("savedDecks")||t.createObjectStore("savedDecks", {
keyPath:"id"
})
},o.onsuccess=t=>e(t.target.result),o.onerror=e=>t(e.target.error)
})
}
async function waitForDeckCloud() {
for(let e=0;e<100;e++) {
if(window.saveGlobalDeckToCloud)return;
await new Promise(e=>setTimeout(e,100))
}
throw new Error("共享卡組庫連線尚未就緒，請檢查網路後再試。")
}
async function saveDeckToVaultDB(e,t,o=null,a=null,customCover=null) {
try {
const n=a?[]:await getAllDecksFromVaultDB(!0),r=a?await getDeckFromVaultDB(a):await getDeckFromVaultDB(n.find(t=>t.name===e)?.id);
let s=[];
s=Array.isArray(t)&&t.length>0&&"object"==typeof t[0]?t.filter(e=>e&&e.imgBase64&&(parseInt(e.count,10)||0)>0):buildUniqueEntriesFromCardsArray(t),await prepareTurnEntries(s);
const chosenCover=customCover||(r?.coverImage&&s.some(x=>x.imgBase64===r.coverImage)?r.coverImage:"")||s[0]?.imgBase64||"";
const l=s.reduce((e,t)=>e+deckEntryCount(t),0),d= {
id:r?r.id:(a||"deck_"+Date.now()+"_"+Math.random().toString(36).substring(2,7)),name:e,cardCount:l,uniqueCount:s.length,coverImage:chosenCover,entries:s,cardBack:o||(r?r.cardBack:null),updatedAt:Date.now()
};
await waitForDeckCloud(),await window.saveGlobalDeckToCloud(d);
try {
const e=await openDeckVaultDB();
await new Promise((t,o)=> {
const a=e.transaction("savedDecks","readwrite");a.objectStore("savedDecks").put(d),a.oncomplete=()=>t(d),a.onerror=e=>o(e.target.error),a.onabort=()=>o(a.error||new Error("卡組儲存已中止"))
}),e.close()
}
catch(e) {
console.warn("Shared deck saved; local cache unavailable:",e)
}
return deckVaultLocalMeta=null,d
}
catch(e) {
throw console.warn("Save shared deck failed:",e),e
}
}
async function getAllDecksFromVaultDB(e=!1) {
let t=[];
try {
if(e&&deckVaultLocalMeta&&Date.now()-deckVaultLocalMeta.time<15e3)t=deckVaultLocalMeta.rows;
else {
const o=await openDeckVaultDB();
try {
t=await new Promise((t,a)=> {
const n=o.transaction("savedDecks","readonly").objectStore("savedDecks");if(!e) {
const e=n.getAll();return e.onsuccess=()=>t(e.result||[]),void(e.onerror=()=>a(e.error))
}
const r=[],s=n.openCursor();s.onsuccess=()=> {
const e=s.result;if(!e)return t(r);r.push(deckVaultMetadata(e.value)),e.continue()
},s.onerror=()=>a(s.error)
}),deckVaultLocalMeta= {
time:Date.now(),rows:e?t:t.map(deckVaultMetadata)
}
}
finally {
o.close()
}
}
}
catch(e) {
console.warn("Read decks from IndexedDB failed:",e)
}
const o=new Map(t.map(e=>[e.id,e]));
for(const t of Object.values(window.globalCloudDecksCache|| {
})) {
if(!t?.id)continue;
const a=o.get(t.id);
if(!a||(t.updatedAt||0)>=(a.updatedAt||0)) {
const n=a&&(t.updatedAt||0)===(a.updatedAt||0);
o.set(t.id,e?(()=>{const m=deckVaultMetadata(t);if(!m.cardNumbers.length&&a?.cardNumbers?.length)m.cardNumbers=a.cardNumbers;return m;})():!n||t.entries?.length||t.cards?.length?t: {
...a,...t,entries:getDeckEntriesFromRecord(a)
})
}
}
return[...o.values()].sort((e,t)=>(t.updatedAt||0)-(e.updatedAt||0))
}
async function deleteDeckFromVaultDB(e) {
let t;
try {
t=await openDeckVaultDB(),await new Promise((o,a)=> {
const n=t.transaction("savedDecks","readwrite");n.objectStore("savedDecks").delete(e),n.oncomplete=o,n.onerror=()=>a(n.error),n.onabort=()=>a(n.error)
})
}
catch(e) {
console.error("Delete local deck failed:",e)
}
finally {
t?.close(),deckVaultLocalMeta=null
}
window.deleteGlobalDeckFromCloud&&await window.deleteGlobalDeckFromCloud(e),await renderDeckVaultList()
}
async function clearAllDecksFromVault() {
let e;
try {
e=await openDeckVaultDB(),await new Promise((t,o)=> {
const a=e.transaction("savedDecks","readwrite");a.objectStore("savedDecks").clear(),a.oncomplete=t,a.onerror=()=>o(a.error),a.onabort=()=>o(a.error)
})
}
catch(e) {
console.error("Clear deck vault failed:",e)
}
finally {
e?.close(),deckVaultLocalMeta=null
}
window.clearAllGlobalDecksFromCloud&&await window.clearAllGlobalDecksFromCloud(),await renderDeckVaultList(),showNotice("已成功清空全球與本機所有已儲存的卡組資料庫！")
}
function applyDeckCardsToPlayer(e,t,o=null,a="",n=[],opts={}) {
if(!Array.isArray(t)||!t.length)return showNotice("該卡組內沒有任何卡牌資料！");
const r=n.length?n:buildUniqueEntriesFromCardsArray(t),s= {
};
if(t=t.filter(e=>!isTurnBack(r.find(t=>t.imgBase64===e)|| {
imgBase64:e
})),!Array.isArray(t)||0===t.length)return void showNotice("該卡組內沒有任何卡牌資料！");
registerTurnFaces(e,r,s),Object.keys(gameState.cards).forEach(t=> {
gameState.cards[t].owner===e&&(document.getElementById(t)?.remove(),releaseCardImage(t),delete gameState.cards[t])
}),gameState[`${e}Deck`]=[];
const l= {
...s
};
if(o) {
applyCustomCardBackUrl(o);
try {
localStorage.setItem("bs_custom_cardback_base64",o)
}
catch(e) {
}
cardImageCache.custom_cardback=o,l.custom_cardback=o
}
const deckGen=Date.now().toString(36).slice(-5);
t.forEach((t,o)=> {
const a=`${e}_${deckGen}_card_${o}`;cardImageCache[a]=t,l[a]=t,gameState.cards[a]= {
id:a,owner:e,zone:`deck-${e}`,x:0,y:0,imgBase64:t,catalogNumber:lookupCatalog(r.find(e=>e.imgBase64===t)|| {
imgBase64:t
})?.number||n.find(e=>e.imgBase64===t)?.catalogNumber||extractCardNumberFromFilename(n.find(e=>e.imgBase64===t)?.name)||"",rotation:0,isFaceDown:!1,cores:0,zOrder:zOrderCounter++
},gameState[`${e}Deck`].push(a)
});const __noticeTxt=`已成功載入 ${a?`「${a}」(${t.length} 張)`:`${t.length} 張高清卡牌`} 至 ${e.toUpperCase()} 牌組！`;updateAllUI();if(!opts?.deferFlash)triggerDeckShuffleFlash(e);updateRoomState();window.uploadPlayerCardImages&&window.uploadPlayerCardImages(e,l);if(!opts?.silentNotice)showNotice(__noticeTxt);return {ok:!0,noticeText:__noticeTxt,count:t.length,deckName:a};
}
async function loadSavedDeckToPlayer(e,t,opts={}) {
let o=await getDeckFromVaultDB(e);
if(!o){if(!opts?.silentNotice)showNotice("找不到該卡組資料！");return {ok:!1,error:"找不到該卡組資料！"};}
if(window.globalCloudDecksCache?.[e]&&window.fetchGlobalDeckEntriesFromCloud)try {
o=await window.fetchGlobalDeckEntriesFromCloud(e)||o
}
catch(err) {
const msg="讀取共享卡組失敗："+err.message;
if(!opts?.silentNotice)showNotice(msg);
return {ok:!1,error:msg};
}
const entries=getDeckEntriesFromRecord(o),a=expandEntriesToCardsArray(entries);
closeDeckVaultModal();
return applyDeckCardsToPlayer(t,a,o.cardBack||null,o.name,entries,opts);
}
async function openDeckVaultModal() {
const e=document.getElementById("deck-vault-modal");
e&&e.classList.remove("hidden"),window.refreshGlobalDecksFromCloud&&await window.refreshGlobalDecksFromCloud(!1),await renderDeckVaultList()
}
function closeDeckVaultModal() {
const e=document.getElementById("deck-vault-modal");
e&&e.classList.add("hidden")
}
async function openDeckEditorModal(e) {
if(typeof window.openUnifiedDeckBuilder==="function")return window.openUnifiedDeckBuilder(e);
let t=await getDeckFromVaultDB(e);
if(!t)return void showNotice("找不到要編輯的卡組！");
window.globalCloudDecksCache?.[e]&&window.fetchGlobalDeckEntriesFromCloud&&(t=await window.fetchGlobalDeckEntriesFromCloud(e)||t),currentEditingDeckId=t.id,currentEditingEntries=await prepareTurnEntries(getDeckEntriesFromRecord(t)),currentEditingCoverImage=t.coverImage||currentEditingEntries[0]?.imgBase64||"";
const o=document.getElementById("deck-editor-name-input");
o&&(o.value=t.name||"未命名卡組"),renderDeckEditorGrid(),document.getElementById("deck-editor-modal")?.classList.remove("hidden")
}
function closeDeckEditorModal() {
closePoolDeckBuilder(),currentEditingDeckId=null,currentEditingEntries=[],document.getElementById("deck-editor-modal")?.classList.add("hidden"),hideCardPreview()
}
function updateDeckEditorTotalBadge() {
const e=currentEditingEntries.reduce((e,t)=>e+deckEntryCount(t),0),bCnt=currentEditingEntries.filter(x=>(parseInt(x.count,10)||0)>0&&isTurnBack(x)).length,t=currentEditingEntries.filter(e=>(parseInt(e.count,10)||0)>0&&!isTurnBack(e)).length,o=document.getElementById("deck-editor-total-badge");
o&&(o.innerText=bCnt>0?`總張數：${e} 張 (${t} 種卡｜含 ${bCnt} 張 B 面配對)`:`總張數：${e} 張 (${t} 種卡)`)
}
function changeEditorCardQuantity(e,t) {
if(!currentEditingEntries[e])return;
const entry=currentEditingEntries[e],isB=isTurnBack(entry);
const o=isB?(t>0?1:0):Math.max(0,Math.min(40,(parseInt(entry.count,10)||0)+t));
entry.count=o;
const a=document.getElementById(`editor-card-qty-${e}`),n=document.getElementById(`editor-card-wrap-${e}`);
a&&(a.innerText=isB?(o>0?"B 面資料":"已停用"):`${o} 張`),n&&(n.style.opacity=0===o?"0.42":"1"),updateDeckEditorTotalBadge()
}
function setEditorCardQuantityDirect(e,t) {
if(!currentEditingEntries[e])return;
const entry=currentEditingEntries[e],isB=isTurnBack(entry);
const o=isB?(parseInt(t,10)>0?1:0):Math.max(0,Math.min(40,parseInt(t,10)||0));
entry.count=o;
const a=document.getElementById(`editor-card-qty-${e}`),n=document.getElementById(`editor-card-wrap-${e}`);
a&&(a.innerText=isB?(o>0?"B 面資料":"已停用"):`${o} 張`),n&&(n.style.opacity=0===o?"0.42":"1"),updateDeckEditorTotalBadge()
}
function renderDeckEditorGrid() {
const e=document.getElementById("deck-editor-grid");
if(!e)return;
e.innerHTML="",updateDeckEditorTotalBadge();
if(0===currentEditingEntries.length)return void(e.innerHTML='<div class="col-span-full text-center text-stone-400 py-12 font-bold">目前此卡組沒有卡片，請點擊上方「＋ 追加新卡圖」新增卡片。</div>');
const presentFaces=new Set(currentEditingEntries.filter(x=>(parseInt(x.count,10)||0)>0).map(x=>turnInfo(x)?.number).filter(Boolean));
currentEditingEntries.forEach((t,o)=> {
const ti=turnInfo(t),isB="B"===ti?.face,isA="A"===ti?.face;
const partnerNum=ti?`${ti.base}(${isA?"B":"A"})`:"";
const hasPartner=Boolean(partnerNum&&(presentFaces.has(partnerNum)||window.catalogByNumber?.get(partnerNum)?.image));
const a=document.createElement("div");a.id=`editor-card-wrap-${o}`,a.className="flex flex-col items-center border bg-[#141210] p-2.5 rounded-sm gap-2 shadow-md transition-opacity "+(isB?"border-sky-400/55":(isA?"border-amber-400/55":"border-[#b09466]/45")),0===(t.count||0)&&(a.style.opacity="0.42");
if(ti){
const abTag=document.createElement("div");
abTag.className="w-full text-center text-[10px] font-black py-0.5 px-1 rounded-sm border "+(isB?"bg-sky-950/75 text-sky-200 border-sky-400/50":(hasPartner?"bg-emerald-950/75 text-emerald-200 border-emerald-400/50":"bg-amber-950/75 text-amber-200 border-amber-400/50"));
abTag.textContent=isB?"🔄 B 面（不計入張數）":(hasPartner?"🔄 A 面（已配對 B 面）":"🔄 A 面（未見 B 面圖）");
abTag.title=`雙面卡號：${ti.number}`;
a.appendChild(abTag);
}
const n=document.createElement("div");n.className="w-[106px] h-[148px] bg-black border border-[#b09466]/60 rounded-sm bg-cover bg-center cursor-pointer shadow-lg",t.imgBase64&&(n.style.backgroundImage=`url(${t.imgBase64})`),n.addEventListener("mouseenter",()=> {
"PC"===controlMode&&t.imgBase64&&showCardPreviewNextToElement(n,t.imgBase64,null,!1)
}),n.addEventListener("mouseleave",()=> {
"PC"===controlMode&&hideCardPreview()
}),n.addEventListener("click",e=> {
e.stopPropagation(),showCardPreviewNextToElement(n,t.imgBase64,null,!1)
});const r=document.createElement("div");r.className="flex items-center justify-between w-full bg-black/80 border border-[#b09466]/40 px-2 py-1 rounded-sm";const s=document.createElement("button");s.className="w-6 h-6 bg-rose-950/70 hover:bg-rose-600 text-rose-200 hover:text-white border border-rose-500/40 rounded-sm font-black text-sm flex items-center justify-center cursor-pointer transition-colors",s.innerText="-",s.onclick=()=>changeEditorCardQuantity(o,-1);const l=document.createElement("span");l.id=`editor-card-qty-${o}`,l.className="text-xs font-black "+(isB?"text-sky-300":"text-[#f5efe6]"),l.innerText=isB?((t.count||0)>0?"B 面資料":"已停用"):`${t.count||0} 張`;const d=document.createElement("button");d.className="w-6 h-6 bg-emerald-950/70 hover:bg-emerald-500 text-emerald-200 hover:text-black border border-emerald-500/40 rounded-sm font-black text-sm flex items-center justify-center cursor-pointer transition-colors",d.innerText="+",d.onclick=()=>changeEditorCardQuantity(o,1),r.append(s,l,d);const c=document.createElement("div");c.className=(isB?"grid grid-cols-2":"grid grid-cols-4")+" gap-1 w-full";(isB?[[0,"停用"],[1,"啟用B面"]]:[[0,"0張"],[1,"1張"],[2,"2張"],[3,"3張"]]).forEach(([qVal,qLbl])=> {
const btn=document.createElement("button");btn.className="text-[10px] border border-[#b09466]/35 bg-black/60 hover:bg-[#c8aa76] hover:text-black text-[#c8bea8] py-0.5 rounded-sm font-bold cursor-pointer transition-colors",btn.innerText=qLbl,btn.onclick=()=>setEditorCardQuantityDirect(o,qVal),c.appendChild(btn)
});const cvBtn=document.createElement("button");cvBtn.type="button";const isCov=currentEditingCoverImage&&t.imgBase64===currentEditingCoverImage;cvBtn.className=isCov?"w-full text-[10px] py-0.5 rounded-sm font-black bg-[#c8aa76] text-black border border-[#fef08a] cursor-pointer":"w-full text-[10px] py-0.5 rounded-sm font-bold bg-black/70 text-[#e0b25b] hover:bg-[#c8aa76] hover:text-black border border-[#b09466]/45 cursor-pointer transition-colors";cvBtn.innerText=isCov?"★ 目前封面":"🖼️ 設為封面";cvBtn.onclick=()=> {currentEditingCoverImage=t.imgBase64;renderDeckEditorGrid()};a.append(n,r,c,cvBtn),e.appendChild(a)
})
}
async function addExtraCardImagesToEditor(e) {
const t=Array.from(e.target.files||[]);
if(0!==t.length) {
try {
for(const e of t) {
const t=await compressImageBlob(e,500,700,.84),o=currentEditingEntries.find(e=>e.imgBase64===t);
o?o.count=(parseInt(o.count,10)||0)+1:currentEditingEntries.push( {
imgBase64:t,count:1,name:e.name.replace(/\.[^.]+$/,""),catalogNumber:extractCardNumberFromFilename(e.name)
})
}
if(document.getElementById("pool-deck-builder")&&!document.getElementById("pool-deck-builder").classList.contains("hidden")&&typeof window.syncExtraImagesIntoPoolBuilder==="function"){window.syncExtraImagesIntoPoolBuilder(currentEditingEntries);}else{renderDeckEditorGrid();}
}
catch(e) {
console.error("Add extra card image failed:",e),showNotice("讀取新增卡圖失敗。")
}
e.target.value=""
}
}
async function saveDeckEditorChanges() {
if(!currentEditingDeckId)return;
const e=document.getElementById("deck-editor-name-input"),t=(e?.value||"").trim()||"未命名卡組",o=currentEditingEntries.filter(e=>e&&e.imgBase64&&(parseInt(e.count,10)||0)>0);
if(0!==o.length) {
try {
await saveDeckToVaultDB(t,o,null,currentEditingDeckId,currentEditingCoverImage||null)
}
catch(e) {
return void showNotice("儲存卡組失敗："+(e.message||"請檢查瀏覽器儲存空間。"))
}
closeDeckEditorModal(),await renderDeckVaultList(),showNotice(`已成功儲存卡組「${t}」（共 ${o.reduce((e,t)=>e+deckEntryCount(t),0)} 張卡，${o.length} 種不重複卡圖）！`)
}
else showNotice("卡組至少需要保留 1 張卡片！若要刪除整副卡組請在卡組庫點擊「刪除」。")
}
async function renderDeckVaultList() {
const e=++deckVaultRenderVersion,t=document.getElementById("deck-vault-list"),o=document.getElementById("deck-vault-count-badge");
if(!t)return;
if(!catalogEntries.length&&typeof ensureCatalogData==="function"){try{await ensureCatalogData(!1);}catch(_e){}}
const a=await getAllDecksFromVaultDB(!0);
e===deckVaultRenderVersion&&(deckVaultPage=Math.min(deckVaultPage,Math.max(0,Math.ceil(a.length/18)-1)),o&&(o.innerText=`${a.length} 副卡組`),t.innerHTML="",0!==a.length?a.slice(18*deckVaultPage,18*deckVaultPage+18).forEach(e=> {
const o=getDeckEntriesFromRecord(e),a=e.cardCount||o.reduce((e,t)=>e+deckEntryCount(t),0),n=e.uniqueCount||o.length,r=document.createElement("div");r.className="flex flex-col justify-between border border-[#b09466]/45 bg-[#121110]/90 p-3 rounded-sm gap-3 shadow-lg hover:border-[#e0b25b] transition-colors";const s=document.createElement("div");s.className="flex items-start gap-3";const l=document.createElement("div");l.className="w-[68px] h-[95px] flex-shrink-0 bg-black border border-[#b09466]/50 rounded-sm bg-cover bg-center shadow-md";const d=e.coverImage||o[0]?.imgBase64||"";d&&(l.style.backgroundImage=`url(${d})`);const c=document.createElement("div");c.className="flex-1 min-w-0 flex flex-col gap-1";const i=document.createElement("div");i.className="text-sm font-black text-[#f5efe6] truncate",i.title=e.name,i.innerText=e.name;const u=document.createElement("div");u.className="text-xs font-bold text-[#e0b25b]",u.innerText=`總張數：${a} 張 (${n} 種卡圖)`;const m=e.updatedAt?new Date(e.updatedAt).toLocaleString("zh-HK", {
hour12:!1
}):"",g=document.createElement("div");g.className="text-[10px] text-[#a89f91]",g.innerText=`更新時間：${m}`;const rStat=window.BSRefinedTracker?window.BSRefinedTracker.getDeckStats((o&&o.length)?o:e):null;const rp=document.createElement("div");const applyPill=(st)=>{if(!st||st.total<=0){rp.className="deck-refined-pill is-pending";rp.textContent=`⏳ 0/${n||0} 待精修`;return;}rp.className="deck-refined-pill "+(st.complete?"is-done":(st.refined>0?"is-partial":"is-pending"));rp.textContent=st.complete?`✅ ${st.refined}/${st.total} 已精修`:(st.refined>0?`🛠️ ${st.refined}/${st.total} 已精修`:`⏳ 0/${st.total} 待精修`);rp.title=st.pendingNums.length?("待精修："+st.pendingNums.slice(0,12).join("、")+(st.pendingNums.length>12?"…":"")):"此卡組全部卡片已完成精修";};applyPill(rStat);c.append(i,u,rp,g);if((!rStat||rStat.total===0)&&e.id&&typeof getDeckFromVaultDB==="function"){getDeckFromVaultDB(e.id).then(full=>{const ents=getDeckEntriesFromRecord(full);if(ents.length&&window.BSRefinedTracker)applyPill(window.BSRefinedTracker.getDeckStats(ents));}).catch(()=>{});}s.append(l,c);const p=document.createElement("div");p.className="flex items-center gap-1.5 pt-1 border-t border-[#b09466]/20 flex-wrap";const f=document.createElement("button");f.className="flex-1 bg-sky-950/60 border border-sky-400/50 hover:bg-sky-500 hover:text-black text-sky-200 text-xs font-black py-1.5 px-2 rounded-sm cursor-pointer transition-colors whitespace-nowrap",f.innerText="載入 P1",f.onclick=()=>loadSavedDeckToPlayer(e.id,"p1");const y=document.createElement("button");y.className="flex-1 bg-amber-950/60 border border-amber-400/50 hover:bg-amber-400 hover:text-black text-amber-200 text-xs font-black py-1.5 px-2 rounded-sm cursor-pointer transition-colors whitespace-nowrap",y.innerText="載入 P2",y.onclick=()=>loadSavedDeckToPlayer(e.id,"p2");const h=document.createElement("button");h.className="bg-emerald-950/60 border border-emerald-400/50 hover:bg-emerald-400 hover:text-black text-emerald-200 text-xs font-black px-2.5 py-1.5 rounded-sm cursor-pointer transition-colors whitespace-nowrap",h.innerText="✏️ 編輯張數",h.title="自由調整此卡組內每張卡片的投入數量",h.onclick=()=>openDeckEditorModal(e.id);const b=document.createElement("button");b.className="bg-rose-950/50 border border-rose-500/45 hover:bg-rose-600 hover:text-white text-rose-300 text-xs font-bold px-2.5 py-1.5 rounded-sm cursor-pointer transition-colors",b.innerText="刪除",b.title="從資料庫刪除此卡組",b.onclick=()=>deleteDeckFromVaultDB(e.id);const v=document.createElement("button");v.className=h.className,v.textContent="添加描述",v.onclick=()=>openDeckDescriptions(e.id),p.append(f,y,h,v,b),r.style.contentVisibility="auto",r.style.containIntrinsicSize="300px 175px",r.append(s,p),t.appendChild(r)
}):t.innerHTML='\n                    <div class="col-span-full flex flex-col items-center justify-center py-14 text-center gap-2 border border-dashed border-[#b09466]/30 rounded-sm bg-black/40">\n                        <div class="text-[#c8bea8] text-sm font-bold">目前卡組庫尚無任何已儲存的牌組</div>\n                        <div class="text-[#a89f91] text-xs">你可以點擊右上角「＋ 新增匯入 .ZIP 卡組」，或直接從 P1 / P2 Deck 點擊 IMPORT 匯入，系統都會自動去重壓縮並儲存至此處！</div>\n                    </div>\n                ',renderDeckVaultPager(a.length))
}
async function parseZipAndSaveToVault(e) {
const t=new JSZip,o=await t.loadAsync(e),a=e.name.replace(/\.zip$/i,"")||"Deck_"+(new Date).toLocaleTimeString(),n=Object.entries(o.files).filter(([e,t])=>!t.dir&&!e.includes("__MACOSX")).filter(([e])=>/\.(jpg|jpeg|png|webp|gif|avif|bmp)$/i.test(e)),r=[],s=[],l=[];
let d=null;
for(const[e,t]of n) {
const o=await t.async("blob"),a=e.split("/").pop();
if(/^(back|cardback|card_back|bs_back|卡背)\.(jpg|jpeg|png|webp)$/i.test(a)) {
d=await compressImageBlob(o,500,700,.9);
continue
}
const n=await compressImageBlob(o,500,700,.84);
r.push(n),s.push(o),l.push(a)
}
if(!r.length)throw new Error("ZIP 內沒有可匯入的卡圖（支援 JPG、PNG、WebP、GIF、AVIF、BMP）。");
const c=buildUniqueEntriesFromCardsArray(r).map(e=>( {
...e,name:l[r.indexOf(e.imgBase64)],catalogNumber:extractCardNumberFromFilename(l[r.indexOf(e.imgBase64)])
}));
return await saveDeckToVaultDB(a,c,d), {
deckName:a,cardImagesArray:r,highResBlobs:s,customBackBase64:d,entries:c
}
}
async function importZipToVaultOnly(e) {
const t=e.target.files&&e.target.files[0];
if(t) {
try {
const {
deckName:e,cardImagesArray:o
}
=await parseZipAndSaveToVault(t);
await renderDeckVaultList(),showNotice(`已將卡組「${e}」(${o.length} 張卡) 去重儲存至卡組庫！你可點擊「✏️ 編輯張數」自由調整每張卡的數量。`)
}
catch(e) {
console.error("Error importing zip to vault:",e),showNotice("匯入失敗："+(e.message||"無法讀取 ZIP 或儲存卡組，請檢查檔案及瀏覽器儲存空間。"))
}
e.target.value=""
}
}
async function importZip(e,t) {
const o=e.target.files[0];
if(o) {
try {
const {
deckName:e,cardImagesArray:a,highResBlobs:n,customBackBase64:r,entries:s
}
=await parseZipAndSaveToVault(o);
applyDeckCardsToPlayer(t,a,r,e,s),a.map((e,t)=>( {
image:e,blob:n[t]
})).filter(( {
image:e
})=>!isTurnBack(s.find(t=>t.imgBase64===e)|| {
})).forEach((e,o)=> {
const cid=gameState[`${t}Deck`]?.[o];if(cid)cardHighResCache[cid]=URL.createObjectURL(e.blob)
})
}
catch(e) {
console.error("Error reading zip",e),showNotice("匯入失敗："+(e.message||"無法讀取 ZIP 或儲存卡組，請檢查檔案及瀏覽器儲存空間。"))
}
e.target.value=""
}
}
function shuffleDeck(e) {
const t=gameState[`${e}Deck`];
if(!t||0===t.length)return;
for(let e=t.length-1;e>0;e--) {
const o=Math.floor(Math.random()*(e+1));
[t[e],t[o]]=[t[o],t[e]]
}
const o=Date.now();
lastSeenShuffleTime=o,gameState.lastShuffle= {
player:e,timestamp:o
},updateAllUI(),triggerDeckShuffleFlash(e),updateRoomState()
}
function promptReturnCores(e,t,o,a=null) {
const n=document.getElementById("core-return-modal"),r=document.getElementById("core-return-desc"),s=[];
t>0&&s.push(`${t} 個 Core`),o&&s.push("Soul Core"),r.innerText=`此卡上有 ${s.join(" 與 ")}，請選擇要將歸還的 Core 放到哪個區域（點擊空白處歸還預備區）：`;
const l=t+(o?1:0);
n.classList.remove("hidden"),document.getElementById("btn-core-return-reserve").onclick=()=> {
t>0&&(gameState[`${e}_reserve`]+=t,triggerCounterKeyFlash(`${e}_reserve`,t)),o&&(gameState.soulCoreLocation[e]="reserve",0===t&&triggerCounterKeyFlash(`${e}_reserve`,1)),n.classList.add("hidden"),a&&playCoreTransferAnimation(a,`reserve-box-${e}`,`+${l} CORE ➔ RESERVE`,"cost",l);
const r=Date.now();
lastSeenActionEffectTime=r,gameState.lastActionEffect= {
type:"returnCoreReserve",player:e,count:l,timestamp:r
},updateAllUI(),updateRoomState()
},document.getElementById("btn-core-return-trash").onclick=()=> {
t>0&&(gameState[`${e}_trash_core`]+=t,triggerCounterKeyFlash(`${e}_trash_core`,t)),o&&(gameState.soulCoreLocation[e]="trash",0===t&&triggerCounterKeyFlash(`${e}_trash_core`,1)),n.classList.add("hidden"),a&&playCoreTransferAnimation(a,`trash-core-box-${e}`,`+${l} CORE ➔ TRASH`,"redWhite",l);
const r=Date.now();
lastSeenActionEffectTime=r,gameState.lastActionEffect= {
type:"returnCoreTrash",player:e,count:l,timestamp:r
},updateAllUI(),updateRoomState()
}
}
function moveCardToZone(e,t,o= {
}) {
const a=gameState.cards[e];
if(a&&t.startsWith("deck-")&&restoreTurnFront(a),!a)return;
const n=a.owner,r=a.zone||"",s=r.startsWith("zone-god-"),l=t.startsWith("zone-god-"),d=t.startsWith("zone-openhand-");
const _moveCtx={id:e,card:a,prevZone:r,targetZone:t,options:o};
if(!BSHookRegistry.runBefore("card:beforeMove",_moveCtx))return;
hideCardPreview();
let c=o.startRect||null;
if(!c) {
const t=document.getElementById(e);
if(t) {
const e=t.getBoundingClientRect();
e.width>0&&e.height>0&&(c= {
left:e.left,top:e.top,width:e.width,height:e.height
})
}
}
["p1","p2"].forEach(t=> {
const o=gameState[`${t}Deck`].indexOf(e);-1!==o&&gameState[`${t}Deck`].splice(o,1)
});
let i=0,u=!1;
if(s&&t!==r?(a.cores=0,a.rotation=0):t.startsWith("field-")||((a.cores||0)>0&&(i=a.cores,a.cores=0),gameState.soulCoreLocation[n]===e&&(u=!0,gameState.soulCoreLocation[n]="reserve"),a.rotation=0,a.battleState=""),l&&!s&&(a.cores=0,a.rotation=0,a.isFaceDown=!1),d&&(toggleOpenHandZone(t.endsWith("p2")?"p2":"p1",!0),a.cores=0,a.rotation=0,a.isFaceDown=!1),t===`deck-${n}-top`||t.endsWith("-top")) {
const o=t.startsWith("deck-p2")?"p2":t.startsWith("deck-p1")?"p1":n;
a.zone=`deck-${o}`,a.x=0,a.y=0,a.rotation=0,a.isFaceDown=!1,gameState[`${o}Deck`].unshift(e),document.getElementById(e)?.remove()
}
else if(t===`deck-${n}-bottom`||t.endsWith("-bottom")) {
const o=t.startsWith("deck-p2")?"p2":t.startsWith("deck-p1")?"p1":n;
a.zone=`deck-${o}`,a.x=0,a.y=0,a.rotation=0,a.isFaceDown=!1,gameState[`${o}Deck`].push(e),document.getElementById(e)?.remove()
}
else {
a.zone=t,a.zOrder=zOrderCounter++,(t.startsWith("zone-trash-")||t.startsWith("zone-exclude-")||t.startsWith("zone-openhand-"))&&(a.isFaceDown=!1);
let n=document.getElementById(e);
if(n||(n=createCardElement(a)),t.startsWith("field-")) {
const {
minX:r,minY:s,spanX:l,spanY:d
}
=getFieldUsableBounds(t);
if(void 0!==o.rx&&void 0!==o.ry)a.rx=Math.max(0,Math.min(1,o.rx)),a.ry=Math.max(0,Math.min(1,o.ry)),a.x=Math.round(r+a.rx*l),a.y=Math.round(s+a.ry*d);
else if(void 0!==o.x&&void 0!==o.y)a.x=o.x,a.y=o.y,a.rx=Number(Math.max(0,Math.min(1,(a.x-r)/l)).toFixed(4)),a.ry=Number(Math.max(0,Math.min(1,(a.y-s)/d)).toFixed(4));
else {
const o=Object.values(gameState.cards).filter(o=>o.zone===t&&o.id!==e).length%5*.035;
a.rx=Number(Math.max(.1,Math.min(.85,.44+o)).toFixed(4)),a.ry=Number(Math.max(.1,Math.min(.85,.36+o)).toFixed(4)),a.x=Math.round(r+a.rx*l),a.y=Math.round(s+a.ry*d)
}
n.style.position="absolute",n.style.left=`${getVisualFieldX(t,a.x,a.rx)}px`,n.style.top=`${getVisualFieldY(t,a.y,a.ry)}px`,n.style.zIndex=String(a.zOrder)
}
else a.x=0,a.y=0,a.rx=void 0,a.ry=void 0,n.style.position="",n.style.left="",n.style.top="";
const r=document.getElementById(t);
r&&r.appendChild(n),applyCardVisualState(a,n)
}
if(d&&(i>0||u)) {
i>0&&(gameState[`${n}_reserve`]+=i,triggerCounterKeyFlash(`${n}_reserve`,i)),u&&(gameState.soulCoreLocation[n]="reserve",0===i&&triggerCounterKeyFlash(`${n}_reserve`,1));
const e=i+(u?1:0);
playCoreTransferAnimation(c||getZoneAnchorBoxRect(a.zone,n),`reserve-box-${n}`,`+${e} CORE ➔ RESERVE`,"cost",e),i=0,u=!1
}
updateAllUI(),r&&r!==a.zone&&(triggerCardZoneMoveFlash(e,a.zone),playZoneTransitionAnimation(e,r,a.zone,c)),updateRoomState(),(i>0||u)&&promptReturnCores(n,i,u,getZoneAnchorBoxRect(a.zone,n)||c);
BSHookRegistry.runAfter("card:afterMove",_moveCtx);
}
function drawCard(e,t) {
const o=gameState[`${e}Deck`];
if(!o||0===o.length)return showNotice("牌組已經空了！");
moveCardToZone("top"===t?o[0]:o[o.length-1],`hand-${e}`)
}
function deployTop(e) {
const t=gameState[`${e}Deck`];
if(!t||0===t.length)return showNotice("牌組已經空了！");
const o=t[0];
gameState.cards[o]&&(gameState.cards[o].isFaceDown=!1),moveCardToZone(o,`field-${e}`)
}
function rotateCardBySide(e,t) {
const o=gameState.cards[e];
if(!o||!o.zone||o.isSoulState)return;
if(!o.zone.startsWith("field-")&&!o.zone.startsWith("zone-god-"))return;
const deg=((Number(o.rotation||0)%360)+360)%360;
if(o.zone.startsWith("field-")) {
if(window.isFullManualMode&&window.isFullManualMode()) {
o.battleState="";
o.rotation=t?Math.min(180,deg+90):Math.max(0,deg-90);
} else {
const curPh=gameState.currentPhase||"START";
const activeTurn=gameState.activeTurnPlayer||"p1";
const ab=gameState.activeBattle;
if(t) {
const canCombat = typeof window.isCombatEligibleCard === "function" ? window.isCombatEligibleCard(o) : true;
const useV2Bridge = Boolean(window.BSUIBridge);
const effRot = useV2Bridge ? window.BSUIBridge.getEffectiveCardStats?.(o) : window.BSComputedState?.getEffectiveCard?.(o);
const canBlockExh = Boolean(effRot?.restrictions?.canBlockExhausted ?? effRot?.canBlockExhausted);
const cantAtkOrBlk = Boolean(effRot?.restrictions?.cantAttackOrBlock ?? effRot?.cantAttackOrBlock);
const cantBlk = Boolean(effRot?.restrictions?.cantBlock ?? effRot?.cantBlock);
const cantAtk = Boolean(effRot?.restrictions?.cantAttack ?? effRot?.cantAttack);
const atkCardRef = ab?.attackerId ? gameState.cards[ab.attackerId] : null;
const atkEffRot = atkCardRef ? (useV2Bridge ? window.BSUIBridge.getEffectiveCardStats?.(atkCardRef) : window.BSComputedState?.getEffectiveCard?.(atkCardRef)) : null;
const atkUnblockable = Boolean(atkEffRot?.restrictions?.unblockable ?? atkEffRot?.unblockable);

if(curPh==="ATTACK" && deg===0 && o.owner===activeTurn && !ab && canCombat) {
if(cantAtkOrBlk || cantAtk) {
if(typeof showNotice==="function") showNotice("🚫 受到場上效果限制：此卡目前不可進行攻擊！");
return;
}
if(!useV2Bridge) {
o.rotation=90;
o.battleState="attacking";
}
if(typeof window.declareAttackBattle==="function") window.declareAttackBattle(o.id);
} else if(curPh==="ATTACK" && (deg===0 || (deg===90 && canBlockExh)) && ab && (ab.step==="BLOCK_DECLARE" || (!useV2Bridge && ab.status==="DECLARE")) && o.owner===ab.defenderOwner && canCombat) {
if(cantAtkOrBlk || cantBlk) {
if(typeof showNotice==="function") showNotice("🚫 受到場上效果限制：此卡目前不可進行防禦！");
return;
}
if(atkUnblockable) {
if(typeof showNotice==="function") showNotice("🚫 攻擊中的 Spirit 受到效果影響：不可被防禦！");
return;
}
if(!useV2Bridge) {
o.rotation=90;
o.battleState="blocking";
}
if(typeof window.selectBattleBlocker==="function") window.selectBattleBlocker(o.id);
} else if(deg===90 && ab && (ab.attackerId===o.id || ab.blockerId===o.id)) {
if(typeof window.pulseBattleHud==="function") window.pulseBattleHud();
return;
} else if(deg===0) {
o.rotation=90;
o.battleState="";
} else if(deg===90 && (o.battleState==="attacking" || o.battleState==="blocking")) {
o.battleState="";
o.rotation=90;
} else if(deg===90) {
o.battleState="";
o.rotation=180;
} else {
o.battleState="";
o.rotation=180;
}
} else {
if(ab && ab.attackerId===o.id) {
if(typeof window.cancelActiveBattle==="function") window.cancelActiveBattle();
return;
}
if(ab && ab.blockerId===o.id) {
if(window.BSUIBridge) {
if(typeof showNotice==="function") showNotice("⚠️ 自動規則模式下防禦已宣告，不可重選防禦者");
return;
}
if(typeof window.reselectBattleBlocker==="function") window.reselectBattleBlocker();
return;
}
o.battleState="";
o.rotation=deg>=180?90:0;
}
}
} else {
o.rotation=t?Math.min(180,deg+90):Math.max(0,deg-90);
}
const a=document.getElementById(e);
a&&applyCardVisualState(o,a),updateAllUI(),updateRoomState()
}
function playCardFlip3DAnimation(e,t=null) {
const o=document.getElementById(e),a=gameState.cards[e];
if(!o||!a)return void(t&&t());
if(o._bsFlipAnim1){try{o._bsFlipAnim1.cancel()}catch(_){}}
if(o._bsFlipAnim2){try{o._bsFlipAnim2.cancel()}catch(_){}}
const preImg=!a.isFaceDown?(resolveTurnImage(a)||a.imgBase64||cardImageCache[e]):null;
if(preImg&&!a._bsPreloaded){const im=new Image();im.src=preImg;a._bsPreloaded=!0;}
const n=a.zone&&(a.zone.startsWith("field-")||a.zone.startsWith("zone-god-")),r=a.zone&&a.zone.startsWith("hand-")&&!o.closest(".opponent-hand"),s=n&&a.rotation||0,l=r&&(o.matches(":hover")||o.classList.contains("hand-card-popped")),d=l?"translate3d(0,-48px,0) ":n&&s?`translateZ(0) rotate(${s}deg) `:"translateZ(0) ",c=l?1.14:1.12,i=l?1.06:1;
o.classList.add("is-flipping");
const u=o.animate([ {
transform:`${d}perspective(800px) rotateY(0deg) scale(${i})`
}, {
transform:`${d}perspective(800px) rotateY(90deg) scale(${c})`
}], {
duration:130,easing:"cubic-bezier(0.4, 0, 0.85, 0.65)",fill:"forwards"
});
o._bsFlipAnim1=u;
u.onfinish=()=> {
if(o._bsFlipAnim1!==u)return;
t?t():applyCardVisualState(a,o);
const v=o.animate([ {
transform:`${d}perspective(800px) rotateY(-90deg) scale(${c})`
}, {
transform:`${d}perspective(800px) rotateY(0deg) scale(${i})`
}], {
duration:175,easing:"cubic-bezier(0.16, 1, 0.3, 1)",fill:"forwards"
});
o._bsFlipAnim2=v;
v.onfinish=()=> {
if(o._bsFlipAnim2!==v)return;
o._bsFlipAnim1=null,o._bsFlipAnim2=null,u.cancel(),v.cancel(),o.classList.remove("is-flipping"),applyCardVisualState(a,o)
}
}
}
function flipCardFace(e,t=!1) {
const o=gameState.cards[e];
if(!o||!o.zone)return;
if(!(o.zone.startsWith("field-")||o.zone.startsWith("zone-god-")||o.zone.startsWith("hand-")||o.zone.startsWith("zone-burst-")))return;
const r=Boolean(o.zone.startsWith("zone-burst-")&&o.isFaceDown&&!o.v2IsMirage&&!isSyncing&&!(window.isFullManualMode&&window.isFullManualMode()));
if(r&&"function"==typeof window.BSUIBridge?.activateBurstCard){const e2=window.BSUIBridge.activateBurstCard(e);if(e2&&"NONE"!==e2.status&&"BYPASSED"!==e2.status)return e2}
o.isFaceDown=!o.isFaceDown;
const a=document.getElementById(e);
playCardFlip3DAnimation(e,()=> {
a&&applyCardVisualState(o,a)
}),!t&&o.isFaceDown&&hideCardPreview();
if(o.zone.startsWith("zone-burst-")&&o.isFaceDown) {
const ts=Math.max(Date.now(),(gameState.lastActionEffect?.timestamp||0)+1);
gameState.lastActionEffect={type:"mirageSet",cardId:e,theme:"red",loops:2,timestamp:ts};
lastSeenActionEffectTime=ts;
setTimeout(()=>window.playMirageOrbitEffect&&window.playMirageOrbitEffect(e,"red",2),340);
}
updateRoomState()
}
function createCardElement(e) {
const t=document.createElement("div");
t.className="card",t.id=e.id,t.draggable=!0;
const o=document.createElement("span");
o.className="card-label pointer-events-none select-none",t.appendChild(o);
const a=document.createElement("div");
a.className="card-controls",["click","dblclick","mousedown","pointerdown","dragstart"].forEach(e=> {
a.addEventListener(e,e=>e.stopPropagation())
}),a.addEventListener("touchstart",e=>e.stopPropagation(), {
passive:!0
});
const n=document.createElement("button");
n.className="card-btn card-core-minus-btn",n.innerText="-",n.title="減少 1 個 Core (歸還至 Reserve)",n.onclick=t=> {
t.stopPropagation(),addCoreToCard(e.id,-1)
};
const r=document.createElement("div");
r.className="card-core-pill",r.title="點擊直接移 1 個 Core（或剩餘 Soul Core）至預備區；按住可拖曳至其他卡牌或區域";
const s=document.createElement("span");
s.className="card-core-dot";
const l=document.createElement("div");
l.className="card-cores",l.innerText=getDisplayedCardCoreCount(e),r.append(s,l),r.draggable=!0,r.addEventListener("dragstart",t=> {
const o=gameState.cards[e.id];o&&o.zone&&(o.zone.startsWith("field-")||o.zone.startsWith("zone-god-"))&&(o.cores||0)>0?(t.stopPropagation(),draggedGodCoreCardId=e.id,draggedCard=null,draggedSoulOwner=null,isDraggingCenterCore=!1,t.dataTransfer.setData("text/plain",`CARD_CORE:${e.id}`)):t.preventDefault()
}),r.addEventListener("dragend",()=> {
draggedGodCoreCardId=null,document.querySelectorAll(".drag-over").forEach(e=>e.classList.remove("drag-over"))
}),r.addEventListener("click",t=> {
if("MOBILE"===controlMode)return;t.stopPropagation(),moveOneCardCoreToReserve(e.id)
});
let d=null,coreTapX=0,coreTapY=0,coreHasDragged=!1;
r.addEventListener("pointerdown",t=> {
const o=gameState.cards[e.id];
const hasNormalCore=(o?.cores||0)>0;
const hasSoulOnly=o&&o.zone?.startsWith("field-")&&gameState.soulCoreLocation?.[o.owner]===o.id;
if(!(o&&o.zone&&(o.zone.startsWith("field-")||o.zone.startsWith("zone-god-"))&&(hasNormalCore||hasSoulOnly))||"MOBILE"!==controlMode&&"touch"!==t.pointerType)return;
t.preventDefault(),t.stopPropagation(),d=t.pointerId,coreTapX=t.clientX,coreTapY=t.clientY,coreHasDragged=!1;
try {
r.setPointerCapture(t.pointerId)
}
catch(e) {
}
}),r.addEventListener("pointermove",t=> {
if(d!==t.pointerId)return;
const o=gameState.cards[e.id];
if(!coreHasDragged&&(o?.cores||0)>0&&Math.hypot(t.clientX-coreTapX,t.clientY-coreTapY)>6) {
coreHasDragged=!0,draggedGodCoreCardId=e.id;
bsShowDragGhost(document.getElementById("core-drag-ghost"),t.clientX,t.clientY)
}
if(!coreHasDragged||!draggedGodCoreCardId)return;
t.preventDefault(),t.stopPropagation();bsMoveDragGhost(document.getElementById("core-drag-ghost"),t.clientX,t.clientY,null,hit=>{const s=hit.closest(".card");if(s&&s.id!==draggedGodCoreCardId)return s;return hit.closest("#center-divider-hud-box, #center-core-spawner")||hit.closest("#trash-core-box-p1, #trash-core-box-p2, #reserve-box-p1, #reserve-box-p2, #life-box-p1, #life-box-p2, #count-box-p1, #count-box-p2")})
});
const c=t=> {
if(d!==t.pointerId)return;
try {
r.hasPointerCapture(t.pointerId)&&r.releasePointerCapture(t.pointerId)
}
catch(e) {
}
d=null;
const wasDrag=coreHasDragged;
coreHasDragged=!1;
const a=draggedGodCoreCardId;
draggedGodCoreCardId=null;
const o=document.getElementById("core-drag-ghost");
if(o&&(o.style.display="none"),bsClearDragOver(),!wasDrag) {
if("pointerup"===t.type)moveOneCardCoreToReserve(e.id);
return
}
if("pointerup"===t.type&&a) {
const o=document.elementFromPoint(t.clientX,t.clientY);
if(!o)return;
const n=o.closest(".card");
if(n&&n.id&&n.id!==a)return void transferCardCoreToTarget(a,"card",n.id);
if(o.closest("#center-divider-hud-box, #center-core-spawner"))return void transferCardCoreToTarget(a,"space",null);
const s=o.closest("#trash-core-box-p1, #trash-core-box-p2, #reserve-box-p1, #reserve-box-p2, #life-box-p1, #life-box-p2, #count-box-p1, #count-box-p2");
if(s) {
const e=s.id.endsWith("p2")?"p2":"p1";
transferCardCoreToTarget(a,s.id.startsWith("trash-core")?"trash":s.id.startsWith("reserve")?"reserve":s.id.startsWith("life")?"life":"count",e)
}
}
};
r.addEventListener("pointerup",c),r.addEventListener("pointercancel",c);
const i=document.createElement("button");
i.className="card-btn card-core-plus-btn",i.innerText="+",i.title="增加 1 個 Core (優先從 Reserve 拿取)",i.onclick=t=> {
t.stopPropagation(),addCoreToCard(e.id,1)
};
const u=document.createElement("button");
u.className="card-btn card-soul-btn font-black",u.innerText="S",bindSoulCoreDragEvents(u,()=>gameState.soulCoreLocation[e.owner]===e.id?e.owner:null,()=> {
const t=e.owner;setSoulCoreLocation(t,gameState.soulCoreLocation[t]===e.id?"reserve":e.id)
}),a.append(n,r,i,u),t.appendChild(a);
let m=null;
t.addEventListener("click",o=> {
if("PC"!==controlMode||o.target.closest(".card-controls"))return;const a=t.getBoundingClientRect(),n=o.clientX-a.left>=a.width/2;null===m&&(m=setTimeout(()=> {
m=null;const t=gameState.cards[e.id];t&&t.zone&&(t.zone.startsWith("field-")||t.zone.startsWith("zone-god-"))&&rotateCardBySide(e.id,n)
},210))
}),t.addEventListener("dblclick",t=> {
"PC"!==controlMode||t.target.closest(".card-controls")||(t.preventDefault(),t.stopPropagation(),null!==m&&(clearTimeout(m),m=null),flipCardFace(e.id))
});
let g=!1,p=0,f=0,y=null;
t.addEventListener("pointerdown",ev=> {
if("MOBILE"!==controlMode||ev.target.closest(".card-controls"))return;
if(isCardSelectableTarget(t)||isBoardTargetSelectionActive()) {
y=null,g=!1;
return;
}
if(null!==y) {
y=null,g=!1,resetAllTouchDragState();
}
ev.preventDefault(),ev.stopPropagation(),y=ev.pointerId,p=ev.clientX,f=ev.clientY,g=!1;try {
t.setPointerCapture(ev.pointerId)
}
catch(err) {
}
}),t.addEventListener("pointermove",o=> {
if("MOBILE"!==controlMode||y!==o.pointerId)return;
if(isCardSelectableTarget(t)||isBoardTargetSelectionActive()) {
y=null,g=!1,resetAllTouchDragState();
return;
}
const a=Math.hypot(o.clientX-p,o.clientY-f);!g&&a>10&&(g=!0,startTouchCardDrag(e.id,t,o.clientX,o.clientY)),g&&(o.preventDefault(),moveTouchCardDrag(o.clientX,o.clientY))
});
const h=o=> {
if(y===o.pointerId||("lostpointercapture"===o.type&&null!==y)) {
const wasDrag=g;
try {
null!==o.pointerId&&t.hasPointerCapture&&t.hasPointerCapture(o.pointerId)&&t.releasePointerCapture(o.pointerId)
}
catch(err) {
}
y=null,g=!1;
if(wasDrag) {
if("pointerup"===o.type)endTouchCardDrag(e.id,o.clientX,o.clientY);
else resetAllTouchDragState();
return;
}
if("pointerup"===o.type&&"MOBILE"===controlMode) {
if(isCardSelectableTarget(t)||isBoardTargetSelectionActive()) {
hideCardPreview();
return;
}
if(t.closest(".opponent-hand"))return;
const cardObj=gameState.cards[e.id],imgSrc=cardObj?.imgBase64||cardImageCache[e.id];
activePreviewCardId===e.id?hideCardPreview():(document.querySelectorAll(".card.hand-card-popped").forEach(x=>x.classList.remove("hand-card-popped")),t.closest(".hand-zone")&&t.classList.add("hand-card-popped"),showCardPreviewNextToElement(t,imgSrc,e.id,!0))
}
}
};
return t.addEventListener("pointerup",h),t.addEventListener("pointercancel",h),t.addEventListener("lostpointercapture",h),t.addEventListener("dragover",e=>e.preventDefault()),t.addEventListener("drop",t=> {
const o=t.dataTransfer.getData("text/plain");if("CENTER_CORE"===o||isDraggingCenterCore)return t.preventDefault(),t.stopPropagation(),isDraggingCenterCore=!1,void addSpawnedCoreToCard(e.id);if(o&&o.startsWith("ZONE_CORE:")||draggedZoneCoreInfo) {
t.preventDefault(),t.stopPropagation();let a=draggedZoneCoreInfo?.player,n=draggedZoneCoreInfo?.place;if(o&&o.startsWith("ZONE_CORE:")) {
const e=o.split(":");a=e[1],n=e[2]
}
return draggedZoneCoreInfo=null,void(a&&n&&transferZoneCoreToTarget(a,n,"card",e.id))
}
if(o&&o.startsWith("CARD_CORE:")||o&&o.startsWith("GOD_CORE:")||draggedGodCoreCardId) {
t.preventDefault(),t.stopPropagation();const a=o&&o.includes(":")?o.split(":")[1]:draggedGodCoreCardId;return draggedGodCoreCardId=null,void(a&&a!==e.id&&transferCardCoreToTarget(a,"card",e.id))
}
if(o&&o.startsWith("SOUL:")||draggedSoulOwner) {
t.preventDefault(),t.stopPropagation();const a=o&&o.startsWith("SOUL:")?o.split(":")[1]:draggedSoulOwner;a===e.owner&&e.zone&&e.zone.startsWith("field-")&&setSoulCoreLocation(a,e.id)
}
}),t.addEventListener("dragstart",o=> {
"MOBILE"===controlMode||o.target.closest(".card-controls")?o.preventDefault():(null!==m&&(clearTimeout(m),m=null),hideCardPreview(),draggedCard=e.id,draggedSoulOwner=null,o.dataTransfer.setData("text/plain",e.id),t.style.opacity="0.5")
}),t.addEventListener("dragend",()=> {
t.style.opacity="1",draggedCard=null,document.querySelectorAll(".drag-over").forEach(e=>e.classList.remove("drag-over"))
}),t.addEventListener("mouseenter",o=> {
if("PC"!==controlMode||o.target.closest(".card-controls"))return;const a=gameState.cards[e.id];if(t.closest(".opponent-hand")||a&&a.isFaceDown)return;const n=a?.imgBase64||cardImageCache[e.id];n&&showCardPreviewNextToElement(t,n,e.id,!1)
}),t.addEventListener("mouseleave",()=> {
"PC"===controlMode&&hideCardPreview()
}),applyCardVisualState(e,t),t
}
function startTouchCardDrag(e,t,o,a) {
hideCardPreview(),draggedCard=e,draggedSoulOwner=null,t.style.opacity="0.4";
const n=document.getElementById("touch-drag-ghost");
if(!n)return;
const r=gameState.cards[e],s=r?.imgBase64||cardImageCache[e]||"";
n.style.backgroundImage=r&&!r.isFaceDown&&s?`url(${s})`:"none";
bsShowDragGhost(n,o,a,(1.06*boardScale).toFixed(3))
}
function moveTouchCardDrag(e,t) {
bsMoveDragGhost(document.getElementById("touch-drag-ghost"),e,t,(1.06*boardScale).toFixed(3),a=>a.closest(".god-zone-wrapper")||a.closest(".openhand-zone-wrapper")||a.closest("#exclude-card-box-p1, #exclude-card-box-p2")||a.closest("#deck-box-p1, #deck-box-p2")||a.closest(".zone")||a.closest(".hand-panel"))
}
function endTouchCardDrag(e,t,o) {
resetAllTouchDragState();
const r=document.elementFromPoint(t,o);
if(!r)return;
const s=r.closest("#god-wrapper-p1, #god-wrapper-p2");
if(s)return void triggerGodZoneConfirmForCard(e,s.id.endsWith("p2")?"p2":"p1");
const l=r.closest("#openhand-wrapper-p1, #openhand-wrapper-p2, #zone-openhand-p1, #zone-openhand-p2");
if(l)return void moveCardToZone(e,"zone-openhand-"+(l.id.endsWith("p2")?"p2":"p1"));
const d=r.closest("#exclude-card-box-p1, #exclude-card-box-p2");
if(d)return void moveCardToZone(e,"zone-exclude-"+(d.id.endsWith("p2")?"p2":"p1"));
const c=r.closest("#deck-box-p1, #deck-box-p2");
if(c)return void triggerDeckChoiceForCard(e,c.id.endsWith("p2")?"p2":"p1");
const i=r.closest("#section-hand-p1, #section-hand-p2");
if(i)return void moveCardToZone(e,i.id.endsWith("p2")?"hand-p2":"hand-p1");
const u=r.closest(".zone");
if(u&&u.id) {
const a=u.id;
if(a.startsWith("zone-god-"))return void triggerGodZoneConfirmForCard(e,a.endsWith("p2")?"p2":"p1");
if(a.startsWith("field-")) {
const n=u.getBoundingClientRect(), {
minX:r,maxX:s,minY:l,maxY:d
}
=getFieldUsableBounds(a),c=(t-n.left)/(boardScale||1)-50,i=(o-n.top)/(boardScale||1)-70,m=Math.max(r,Math.min(c,s)),g=Math.max(l,Math.min(i,d)),p=getStoredFieldXFromVisual(a,m),f=getStoredFieldYFromVisual(a,g);
moveCardToZone(e,a, {
x:p.x,y:f.y,rx:p.rx,ry:f.ry
})
}
else moveCardToZone(e,a)
}
}
function addCoreToCard(e,t) {
const o=gameState.cards[e];
if(!o)return;
const a=o.owner;
if(o.zone&&o.zone.startsWith("zone-god-")) {
if((o.cores||0)+t<0)return;
o.cores=(o.cores||0)+t;
const n=document.getElementById(e);
if(n) {
const e=n.querySelector(".card-cores");
e&&(e.innerText=getDisplayedCardCoreCount(o))
}
const r=document.getElementById("center-core-spawner"),s=n?n.querySelector(".card-controls")||n:e;
return r&&(t>0?playCoreTransferAnimation(r,s,null,"cost",t):t<0&&playCoreTransferAnimation(s,r,null,"cost",Math.abs(t))),triggerCardCoreFlash(e,t),triggerElementCoreFlash(document.getElementById(`god-wrapper-${a}`),t),updateAllUI(),void updateRoomState()
}
if(t>0&&gameState[`${a}_reserve`]<t) {
if(o.zone&&o.zone.startsWith("field-")&&gameState.soulCoreLocation?.[a]==="reserve")setSoulCoreLocation(a,e);
return;
}
if((o.cores||0)+t<0) {
if(t<0&&o.zone&&o.zone.startsWith("field-")&&gameState.soulCoreLocation?.[a]===e)setSoulCoreLocation(a,"reserve");
return;
}
o.cores=(o.cores||0)+t,gameState[`${a}_reserve`]-=t;
const n=document.getElementById(e);
if(n) {
const e=n.querySelector(".card-cores");
e&&(e.innerText=getDisplayedCardCoreCount(o))
}
const r=n?n.querySelector(".card-controls")||n:e;
t>0?playCoreTransferAnimation(`reserve-box-${a}`,r,null,"cost",t):t<0&&playCoreTransferAnimation(r,`reserve-box-${a}`,null,"cost",Math.abs(t)),triggerCardCoreFlash(e,t),triggerCounterKeyFlash(`${a}_reserve`,-t),updateAllUI(),updateRoomState()
}
function triggerGodZoneConfirmForCard(e,t) {
if(window.isFullManualMode&&window.isFullManualMode()) {
if(e&&gameState.cards[e]&&gameState.cards[e].zone!==`zone-god-${t}`) {
toggleGodZone(t,!0),moveCardToZone(e,`zone-god-${t}`);
}
return;
}
e&&gameState.cards[e]&&gameState.cards[e].zone!==`zone-god-${t}`&&(pendingGodDrop= {
cardId:e,player:t
},document.getElementById("god-confirm-modal")?.classList.remove("hidden"),document.getElementById("btn-god-confirm-yes").onclick=()=> {
const e=pendingGodDrop;closeGodConfirmModal(),e&&(toggleGodZone(e.player,!0),moveCardToZone(e.cardId,`zone-god-${e.player}`))
})
}
function dropOnGodZone(e,t) {
e.preventDefault(),e.stopPropagation(),document.querySelectorAll(".drag-over").forEach(e=>e.classList.remove("drag-over"));
const o=e.dataTransfer.getData("text/plain");
o&&o.startsWith("SOUL:")||draggedSoulOwner||triggerGodZoneConfirmForCard(o||draggedCard,t)
}
function closeGodConfirmModal() {
pendingGodDrop=null,document.getElementById("god-confirm-modal")?.classList.add("hidden")
}
function triggerDeckChoiceForCard(e,t) {
e&&gameState.cards[e]&&(pendingDeckDrop= {
cardId:e,player:t
},document.getElementById("deck-choice-modal")?.classList.remove("hidden"),document.getElementById("btn-deck-choice-top").onclick=()=> {
const e=pendingDeckDrop;closeDeckChoiceModal(),e&&moveCardToZone(e.cardId,`deck-${e.player}-top`)
},document.getElementById("btn-deck-choice-bottom").onclick=()=> {
const e=pendingDeckDrop;closeDeckChoiceModal(),e&&moveCardToZone(e.cardId,`deck-${e.player}-bottom`)
})
}
function dropOnDeck(e,t) {
e.preventDefault(),e.stopPropagation(),document.querySelectorAll(".drag-over").forEach(e=>e.classList.remove("drag-over"));
const o=e.dataTransfer.getData("text/plain");
o&&o.startsWith("SOUL:")||draggedSoulOwner||triggerDeckChoiceForCard(o||draggedCard,t)
}
function closeDeckChoiceModal() {
pendingDeckDrop=null,document.getElementById("deck-choice-modal")?.classList.add("hidden")
}
function openZoneModal(e,t) {
currentModalInfo= {
player:e,type:t
},document.getElementById("zone-view-modal").classList.remove("hidden"),renderZoneModalContent()
}
function closeZoneModal() {
currentModalInfo=null,document.getElementById("zone-view-modal").classList.add("hidden"),hideCardPreview()
}
function renderZoneModalContent() {
if(!currentModalInfo)return;
const {
player:e,type:t
}
=currentModalInfo,o=document.getElementById("zone-view-title"),a=document.getElementById("zone-view-list");
a.innerHTML="";
let n=[];
"deck"===t?(n=[...gameState[`${e}Deck`]],o.innerText=`${e.toUpperCase()} DECK (${n.length} CARDS)`):"god"===t?(n=getGodCards(e).map(e=>e.id),o.innerText=`${e.toUpperCase()} 創界神（點擊預覽）`):"openhand"===t?(n=getOpenHandCards(e).map(e=>e.id),o.innerText=`${e.toUpperCase()} 手元區（點擊卡牌放到場上）`):"exclude"===t?(n=getExcludeCards(e).slice().reverse().map(e=>e.id),o.innerText=`${e.toUpperCase()} 除外區 (${n.length} CARDS)`):(n=getTrashCards(e).slice().reverse().map(e=>e.id),o.innerText=`${e.toUpperCase()} TRASH (${n.length} CARDS)`),0!==n.length?n.forEach((o,n)=> {
const r=gameState.cards[o];if(!r)return;const s=r.imgBase64||cardImageCache[o]||"",l=document.createElement("div");l.className="flex flex-col items-center border border-gray-700 bg-[#111] p-2 rounded gap-1.5";const d=document.createElement("div");d.className="text-[10px] text-gray-400 font-bold",d.innerText="deck"===t?`TOP #${n+1}`:"exclude"===t?`除外 #${n+1}`:`TRASH #${n+1}`;const c=document.createElement("div");c.className="w-[100px] h-[140px] bg-black border border-gray-600 rounded bg-cover bg-center cursor-pointer",s&&(c.style.backgroundImage=`url(${s})`),c.addEventListener("mouseenter",()=> {
"openhand"!==t&&"PC"===controlMode&&s&&showCardPreviewNextToElement(c,s,o,!1)
}),c.addEventListener("mouseleave",()=> {
"PC"===controlMode&&hideCardPreview()
}),c.addEventListener("click",a=>"god"===t?(a.stopPropagation(),void showCardPreviewNextToElement(c,s,o,!0)):"openhand"===t?(a.stopPropagation(),void moveCardToZone(o,`field-${e}`)):void("MOBILE"===controlMode&&s&&(a.stopPropagation(),activePreviewCardId===o?hideCardPreview():showCardPreviewNextToElement(c,s,o,!1))));const i=document.createElement("div");i.className="grid grid-cols-2 gap-1 w-full mt-1";const u=[ {
label:"HAND",target:`hand-${e}`
}, {
label:"手元",target:`zone-openhand-${e}`
}, {
label:"FIELD",target:`field-${e}`
}, {
label:"BURST",target:`zone-burst-${e}`
},"trash"===t? {
label:"除外區",target:`zone-exclude-${e}`
}
: {
label:"TRASH",target:`zone-trash-${e}`
},"exclude"===t? {
label:"DECK TOP",target:`deck-${e}-top`
}
: {
label:"除外區",target:`zone-exclude-${e}`
}, {
label:"DECK TOP",target:`deck-${e}-top`
}, {
label:"DECK BTM",target:`deck-${e}-bottom`
}],m=new Set;if(u.forEach(e=> {
if(m.has(e.target))return;m.add(e.target);const t=document.createElement("button");t.className="text-[9px] border border-gray-500 bg-black text-white hover:bg-white hover:text-black py-0.5 font-bold cursor-pointer",t.innerText=e.label,t.onclick=()=>moveCardToZone(o,e.target),i.appendChild(t)
}),"god"===t) {
const e=document.createElement("div");e.className="god-modal-core flex items-center gap-3";const t=document.createElement("span");t.dataset.godCoreCount=o,t.textContent=getDisplayedCardCoreCount(r),[-1,1].forEach(a=> {
const n=document.createElement("button");n.textContent=a<0?"−":"+",n.className="counter-btn",n.onclick=()=> {
addCoreToCard(o,a),t.textContent=getDisplayedCardCoreCount(gameState.cards[o]),syncPreviewCoreControlBar()
},e.append(n),a<0&&e.append(t)
}),l.append(c,e)
}
else"openhand"===t?l.append(c):l.append(d,c,i);a.appendChild(l)
}):a.innerHTML='<div class="col-span-full text-center text-gray-500 py-12 font-bold">目前此區域沒有任何卡牌。</div>'
}
function allowDrop(e) {
e.preventDefault(),e.stopPropagation(),document.querySelectorAll(".drag-over").forEach(e=>e.classList.remove("drag-over"));
const t=e.target.closest(".god-zone-wrapper")||e.target.closest(".openhand-zone-wrapper")||e.target.closest("#center-divider-hud-box")||e.target.closest(".hand-panel")||e.target.closest(".zone")||e.target.closest(".counter-box");
t&&t.classList.add("drag-over")
}
function drop(e,t) {
e.preventDefault(),e.stopPropagation(),document.querySelectorAll(".drag-over").forEach(e=>e.classList.remove("drag-over"));
const o=e.dataTransfer.getData("text/plain");
if("CENTER_CORE"===o||isDraggingCenterCore||o&&o.startsWith("SOUL:")||draggedSoulOwner||o&&o.startsWith("ZONE_CORE:")||draggedZoneCoreInfo||o&&o.startsWith("CARD_CORE:")||o&&o.startsWith("GOD_CORE:")||draggedGodCoreCardId)return;
const a=o||draggedCard;
if(!a||!gameState.cards[a])return;
const n=document.getElementById(t);
if(n)if(t.startsWith("field-")) {
const o=n.getBoundingClientRect(), {
minX:r,maxX:s,minY:l,maxY:d
}
=getFieldUsableBounds(t),c=(e.clientX-o.left)/(boardScale||1)-50,i=(e.clientY-o.top)/(boardScale||1)-70,u=Math.max(r,Math.min(c,s)),m=Math.max(l,Math.min(i,d)),g=getStoredFieldXFromVisual(t,u),p=getStoredFieldYFromVisual(t,m);
moveCardToZone(a,t, {
x:g.x,y:p.y,rx:g.rx,ry:p.ry
})
}
else moveCardToZone(a,t)
}
function openMultiplayerModal() {
document.getElementById("mp-modal").classList.remove("hidden");
refreshOnlineRoomsList();
}
function closeMultiplayerModal() {
document.getElementById("mp-modal").classList.add("hidden")
}
async function joinRoomByCode(code) {
const c=String(code||"").trim().toUpperCase();
if(!c)return;
if(closeMultiplayerModal(),window.initMultiplayer&&await window.initMultiplayer(c,!1)) {
const t=document.getElementById("room-status-badge");
t.innerText=`ROOM: ${c}`,t.classList.remove("hidden");
}
}
async function refreshOnlineRoomsList() {
const listEl=document.getElementById("mp-online-rooms-list");
if(!listEl)return;
listEl.innerHTML='<div class="text-center text-xs text-stone-400 py-4">正在搜尋在線房間…</div>';
if(!window.listActiveRooms) {
listEl.innerHTML='<div class="text-center text-xs text-stone-400 py-4">連線模組尚未就緒，請稍後再試。</div>';
return;
}
try {
const rooms=await window.listActiveRooms();
if(!rooms.length) {
listEl.innerHTML='<div class="text-center text-xs text-stone-400 py-4">目前沒有在線房間，點擊下方「＋ 建立新房間」開始對戰！</div>';
return;
}
listEl.innerHTML="";
rooms.forEach(r=>{
const btn=document.createElement("button");
btn.type="button";
btn.className="w-full text-left flex items-center justify-between gap-2 px-3 py-2.5 rounded-sm border transition-colors cursor-pointer "+(r.isCurrent?"border-emerald-400/70 bg-emerald-950/40":"border-[#b09466]/45 bg-[#141210] hover:border-[#e0b25b] hover:bg-[#1f1a14]");
const p1Tag=r.p1Occupied?`<span class="text-emerald-300 font-bold">P1: ${escapeHtmlSimple(r.p1Name||"已就座")}</span>`:`<span class="text-stone-500">P1: 空位</span>`;
const p2Tag=r.p2Occupied?`<span class="text-amber-300 font-bold">P2: ${escapeHtmlSimple(r.p2Name||"已就座")}</span>`:`<span class="text-stone-500">P2: 空位</span>`;
btn.innerHTML=`<div class="flex flex-col gap-0.5 min-w-0"><div class="flex items-center gap-2"><span class="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399]"></span><span class="text-sm font-black text-[#f5efe6] tracking-widest">${escapeHtmlSimple(r.code)}</span>${r.isCurrent?'<span class="text-[10px] bg-emerald-600 text-black px-1.5 py-0 rounded-sm font-black">目前房間</span>':""}</div><div class="text-[11px] flex items-center gap-2.5 flex-wrap">${p1Tag}<span class="text-stone-600">|</span>${p2Tag}</div></div><span class="flex-shrink-0 text-xs font-black px-2.5 py-1 rounded-sm ${r.isCurrent?"bg-emerald-900/60 text-emerald-200 border border-emerald-500/40":"bg-[#c8aa76]/20 text-[#e0b25b] border border-[#c8aa76]/60"}">${r.isCurrent?"已連線":"加入 ➔"}</span>`;
btn.onclick=()=>joinRoomByCode(r.code);
listEl.appendChild(btn);
});
}
catch(err) {
listEl.innerHTML=`<div class="text-center text-xs text-rose-400 py-4">讀取房間列表失敗：${escapeHtmlSimple(err.message||"請稍後重試")}</div>`;
}
}
function generateRoomCode() {
let e="";
for(let t=0;t<6;t++)e+="ABCDEFGHJKLMNPQRSTUVWXYZ23456789".charAt(Math.floor(32*Math.random()));
return e
}
async function createRoom() {
const e=generateRoomCode();
if(closeMultiplayerModal(),window.initMultiplayer&&await window.initMultiplayer(e,!0)) {
const t=document.getElementById("room-status-badge");
t.innerText=`ROOM: ${e}`,t.classList.remove("hidden")
}
}
async function joinRoom() {
const e=document.getElementById("join-room-code").value.trim().toUpperCase();
if(!e)return showNotice("請輸入房間代碼 (Room Code)！");
if(closeMultiplayerModal(),window.initMultiplayer&&await window.initMultiplayer(e,!1)) {
const t=document.getElementById("room-status-badge");
t.innerText=`ROOM: ${e}`,t.classList.remove("hidden")
}
}
async function copyTextToClipboard(text) {
const str=String(text??"");
if(!str)return !1;
try {
if(navigator.clipboard&&typeof navigator.clipboard.writeText==="function") {
await navigator.clipboard.writeText(str);
return !0;
}
}
catch(e) {
}
try {
const ta=document.createElement("textarea");
ta.value=str;
ta.setAttribute("readonly","");
ta.style.cssText="position:fixed;left:-9999px;top:0;opacity:0;";
document.body.appendChild(ta);
ta.focus();
ta.select();
ta.setSelectionRange(0,str.length);
const ok=document.execCommand("copy");
document.body.removeChild(ta);
return !!ok;
}
catch(e) {
return !1;
}
}
window.copyTextToClipboard=copyTextToClipboard;
async function copyRoomCode() {
const e=document.getElementById("room-status-badge").innerText.replace("ROOM: ","").trim();
try {
localStorage.setItem("bs_last_copied_room_code",e)
}
catch(e) {
}
const ok=await copyTextToClipboard(e);
showNotice(ok?"房間代碼已複製："+e:"無法自動存取剪貼簿，房間代碼為："+e)
}
async function pasteAndJoinRoom() {
const e=document.getElementById("join-room-code");
let t="";
if(navigator.clipboard&&navigator.clipboard.readText)try {
const e=await navigator.clipboard.readText();
e&&(t=e.replace(/ROOM:\s*/i,"").trim().toUpperCase())
}
catch(e) {
}
if(!t)try {
t=(localStorage.getItem("bs_last_copied_room_code")||"").trim().toUpperCase()
}
catch(e) {
}
!t&&e&&e.value.trim()&&(t=e.value.trim().toUpperCase()),t?(e&&(e.value=t),await joinRoom()):showNotice("無法自動讀取剪貼簿（或尚未複製房間號碼），請在輸入框長按貼上代碼！")
}
function buildStatePayload() {
return {
turnFaces:gameState.turnFaces|| {
},p1_life:gameState.p1_life,p1_reserve:gameState.p1_reserve,p1_count:gameState.p1_count,p1_trash_core:gameState.p1_trash_core,p2_life:gameState.p2_life,p2_reserve:gameState.p2_reserve,p2_count:gameState.p2_count,p2_trash_core:gameState.p2_trash_core,p1Deck:gameState.p1Deck,p2Deck:gameState.p2Deck,soulCoreLocation:gameState.soulCoreLocation,zoneCollapsed:gameState.zoneCollapsed|| {
god_p1:!1,god_p2:!1,openhand_p1:!1,openhand_p2:!1
},lastShuffle:gameState.lastShuffle,lastLottery:gameState.lastLottery,lastActionEffect:gameState.lastActionEffect,lastPhaseBanner:gameState.lastPhaseBanner||null,lotteryPendingWinner:gameState.lotteryPendingWinner||null,lotteryUsed:!!gameState.lotteryUsed,currentPhase:gameState.currentPhase||"START",activeTurnPlayer:gameState.activeTurnPlayer||"p1",isFirstTurn:!!gameState.isFirstTurn,activeBattle:gameState.activeBattle||null,tempBuffs:Array.isArray(gameState.tempBuffs)?gameState.tempBuffs:[],usedEffectsTurn:gameState.usedEffectsTurn||{},usedEffectsGame:gameState.usedEffectsGame||{},oracleWindows:gameState.oracleWindows||{p1:null,p2:null},revealWindows:gameState.revealWindows||{p1:null,p2:null},pendingHandPick:gameState.pendingHandPick||null,bs5LiveHud:gameState.bs5LiveHud||null,bs5Modifiers:Array.isArray(gameState.bs5Modifiers)?gameState.bs5Modifiers:[],__bs5SkipNextTurnFor:gameState.__bs5SkipNextTurnFor||null,seats:gameState.seats|| {
p1:null,p2:null
},seatNames:gameState.seatNames|| {
p1:"",p2:""
},cards:Object.values(gameState.cards).map(e=>( {
id:e.id,owner:e.owner,zone:e.zone,x:e.x,y:e.y,rx:e.rx,ry:e.ry,rotation:e.rotation||0,isFaceDown:!!e.isFaceDown,isSoulState:!!e.isSoulState,cores:e.cores,catalogNumber:e.catalogNumber||"",braveHostId:e.braveHostId||null,braveOrder:e.braveOrder||0,battleState:e.battleState||"",zOrder:e.zOrder||1
}))
}
}
function updateRoomState() {
!isSyncing&&window.sendGameState&&window.sendGameState((window.buildStatePayload||buildStatePayload)())
}
async function manualCleanupRooms() {
window.cleanupInactiveRooms&&(showNotice(`已成功清除 ${await window.cleanupInactiveRooms(!0)} 個無人使用或閒置的房間！`),refreshOnlineRoomsList())
}
if(["p1","p2"].forEach(e=> {
const t=document.getElementById(`deck-visual-${e}`);if(!t)return;t.addEventListener("dragstart",t=> {
if("MOBILE"===controlMode)return void t.preventDefault();const a=gameState[`${e}Deck`];if(!a||0===a.length)return t.preventDefault(),void showNotice("牌組已經空了！");const n=a[0],r=gameState.cards[n];r&&(r.isFaceDown=!1),draggedCard=n,draggedSoulOwner=null,isDraggingCenterCore=!1,draggedZoneCoreInfo=null,draggedGodCoreCardId=null,t.dataTransfer.setData("text/plain",n);const s=document.getElementById("touch-drag-ghost"),l=r?.imgBase64||cardImageCache[n]||"";s&&l&&t.dataTransfer.setDragImage&&(s.style.backgroundImage=`url(${l})`,s.style.left="-9999px",s.style.top="-9999px",s.style.display="block",t.dataTransfer.setDragImage(s,50,70),setTimeout(()=> {
o||(s.style.display="none")
},60))
}),t.addEventListener("dragend",()=> {
draggedCard=null,document.querySelectorAll(".drag-over").forEach(e=>e.classList.remove("drag-over"))
}),t.addEventListener("click",t=> {
t.stopPropagation(),"MOBILE"!==controlMode&&drawCard(e,"top")
});let o=null,a=0,n=0,r=!1,s=null;t.addEventListener("pointerdown",e=> {
if("MOBILE"===controlMode||"mouse"!==e.pointerType) {
e.preventDefault(),e.stopPropagation(),o=e.pointerId,a=e.clientX,n=e.clientY,r=!1,s=null;try {
t.setPointerCapture(e.pointerId)
}
catch(e) {
}
}
}),t.addEventListener("pointermove",t=> {
if(o===t.pointerId) {
if(!r&&Math.hypot(t.clientX-a,t.clientY-n)>6) {
const o=gameState[`${e}Deck`];if(!o||0===o.length)return;r=!0,s=o[0];const a=gameState.cards[s];a&&(a.isFaceDown=!1),draggedCard=s;const n=document.getElementById("touch-drag-ghost");if(n) {
const e=a?.imgBase64||cardImageCache[s]||"";n.style.backgroundImage=e?`url(${e})`:"none";bsShowDragGhost(n,t.clientX,t.clientY,(1.06*boardScale).toFixed(3))
}
}
r&&(t.preventDefault(),moveTouchCardDrag(t.clientX,t.clientY))
}
});const l=a=> {
if(o===a.pointerId) {
try {
t.hasPointerCapture(a.pointerId)&&t.releasePointerCapture(a.pointerId)
}
catch(e) {
}
if(o=null,r) {
r=!1;const e=s;if(s=null,"pointerup"===a.type&&e) {
const t=gameState.cards[e];t&&(t.isFaceDown=!1),endTouchCardDrag(e,a.clientX,a.clientY)
}
else {
const e=document.getElementById("touch-drag-ghost");e&&(e.style.display="none"),document.querySelectorAll(".drag-over").forEach(e=>e.classList.remove("drag-over")),draggedCard=null
}
return
}
"pointerup"===a.type&&drawCard(e,"top")
}
};t.addEventListener("pointerup",l),t.addEventListener("pointercancel",l)
}),document.addEventListener("dragleave",e=> {
const t=e.target.closest(".god-zone-wrapper")||e.target.closest(".openhand-zone-wrapper")||e.target.closest(".hand-panel")||e.target.closest(".zone")||e.target.closest(".counter-box");t&&t.classList.remove("drag-over")
}),window.applyGameState=e=> {
if(!e)return;e.turnFaces||(gameState.turnFaces= {
}),isSyncing=!0;const t=gameState.p1_life,o=gameState.p2_life;["p1_life","p1_reserve","p1_count","p1_trash_core","p2_life","p2_reserve","p2_count","p2_trash_core"].forEach(t=> {
void 0!==e[t]&&e[t]!==gameState[t]&&triggerCounterKeyFlash(t,e[t]-gameState[t])
}),void 0!==e.p1_life&&t>0&&0===e.p1_life&&triggerZeroLifeSequence("p1"),void 0!==e.p2_life&&o>0&&0===e.p2_life&&triggerZeroLifeSequence("p2");let a=null;e.lastShuffle&&e.lastShuffle.timestamp>lastSeenShuffleTime&&(lastSeenShuffleTime=e.lastShuffle.timestamp,gameState.lastShuffle=e.lastShuffle,a=e.lastShuffle.player);let n=null;e.lastLottery&&e.lastLottery.timestamp>lastSeenLotteryTime&&(lastSeenLotteryTime=e.lastLottery.timestamp,gameState.lastLottery=e.lastLottery,n=e.lastLottery.winner);let r=null;e.lastActionEffect&&e.lastActionEffect.timestamp>lastSeenActionEffectTime&&(lastSeenActionEffectTime=e.lastActionEffect.timestamp,gameState.lastActionEffect=e.lastActionEffect,r=e.lastActionEffect);const s= {
p1:gameState.soulCoreLocation?.p1,p2:gameState.soulCoreLocation?.p2
};["p1_life","p1_reserve","p1_count","p1_trash_core","p2_life","p2_reserve","p2_count","p2_trash_core","turnFaces","soulCoreLocation","zoneCollapsed","lotteryUsed","lotteryPendingWinner","lastPhaseBanner","currentPhase","activeTurnPlayer","isFirstTurn","activeBattle","tempBuffs","usedEffectsTurn","usedEffectsGame","oracleWindows","revealWindows","pendingHandPick","bs5LiveHud","bs5Modifiers","__bs5SkipNextTurnFor","seats","seatNames"].forEach(t=> {
void 0!==e[t]&&(gameState[t]=e[t])
}),Array.isArray(e.p1Deck)&&(gameState.p1Deck=e.p1Deck),Array.isArray(e.p2Deck)&&(gameState.p2Deck=e.p2Deck),gameState.seats||(gameState.seats= {
p1:null,p2:null
}),"P1"===gameState.viewMode&&(gameState.seats.p1=localSeatId),"P2"===gameState.viewMode&&(gameState.seats.p2=localSeatId);const l=[],d=[],c=[];if(Array.isArray(e.cards)) {
const t=new Set(e.cards.map(e=>e.id));Object.keys(gameState.cards).forEach(e=> {
t.has(e)||(document.getElementById(e)?.remove(),releaseCardImage(e,!1),delete gameState.cards[e])
}),e.cards.forEach(e=> {
const t=cardImageCache[e.id]||gameState.cards[e.id]?.imgBase64||(e.catalogNumber&&window.catalogByNumber?.get(e.catalogNumber)?.image)||"";(e.zOrder||0)>=zOrderCounter&&(zOrderCounter=(e.zOrder||0)+1);const o=void 0!==e.rotation?e.rotation:e.isTapped?90:0;if(gameState.cards[e.id]) {
const a=gameState.cards[e.id],n=a.zone,r=a.cores||0,s=e.cores||0;if(s!==r&&l.push( {
id:e.id,owner:e.owner,zone:e.zone,delta:s-r
}),e.zone&&e.zone!==n) {
let t=null;const o=document.getElementById(e.id);if(o) {
const e=o.getBoundingClientRect();e.width>0&&e.height>0&&(t= {
left:e.left,top:e.top,width:e.width,height:e.height
})
}
d.push( {
id:e.id,prevZone:n,targetZone:e.zone,startRect:t
})
}
else(!!e.isFaceDown!=!!a.isFaceDown||e.catalogNumber!==a.catalogNumber)&&c.push( {
id:e.id,oldFaceDown:!!a.isFaceDown,newFaceDown:!!e.isFaceDown
});a.zone=e.zone,a.braveHostId=e.braveHostId||null,a.braveOrder=e.braveOrder||0,a.x=e.x||0,a.y=e.y||0,a.rx="number"==typeof e.rx?e.rx:void 0,a.ry="number"==typeof e.ry?e.ry:void 0,a.rotation=o,a.battleState=e.battleState||"",a.isFaceDown=!!e.isFaceDown,a.isSoulState=!!e.isSoulState,a.cores=s,a.catalogNumber!==e.catalogNumber&&delete cardHighResCache[e.id],a.catalogNumber=e.catalogNumber||"",a.zOrder=e.zOrder||a.zOrder||1,t&&(a.imgBase64=t)
}
else gameState.cards[e.id]= {
id:e.id,owner:e.owner,braveHostId:e.braveHostId||null,braveOrder:e.braveOrder||0,zone:e.zone,x:e.x||0,y:e.y||0,rx:"number"==typeof e.rx?e.rx:void 0,ry:"number"==typeof e.ry?e.ry:void 0,imgBase64:t,catalogNumber:e.catalogNumber||"",rotation:o,battleState:e.battleState||"",isFaceDown:!!e.isFaceDown,isSoulState:!!e.isSoulState,cores:e.cores||0,zOrder:e.zOrder||1
}
});const missingNums=[...new Set(e.cards.filter(x=>x.catalogNumber&&!cardImageCache[x.id]&&!gameState.cards[x.id]?.imgBase64&&!window.catalogByNumber?.get(String(x.catalogNumber).trim().toUpperCase())?.image).map(x=>String(x.catalogNumber).trim().toUpperCase()))];if(missingNums.length&&window.cardCatalogCloud?.fetchMissingByNumbers){window.cardCatalogCloud.fetchMissingByNumbers(missingNums).catch(()=>{});}const o=new Set(c.map(e=>e.id));Object.values(gameState.cards).sort((e,t)=>(e.zOrder||0)-(t.zOrder||0)).forEach(e=> {
if(e.zone&&e.zone.startsWith("deck-"))return void document.getElementById(e.id)?.remove();let t=document.getElementById(e.id);t||(t=createCardElement(e));const a=document.getElementById(e.zone);a&&t.parentElement!==a&&a.appendChild(t),e.zone&&e.zone.startsWith("field-")?(t.style.position="absolute",t.style.left=`${getVisualFieldX(e.zone,e.x,e.rx)}px`,t.style.top=`${getVisualFieldY(e.zone,e.y,e.ry)}px`,t.style.zIndex=String(e.zOrder||1)):(t.style.position="",t.style.left="",t.style.top=""),o.has(e.id)||applyCardVisualState(e,t)
})
}
if(updateAllUI(),["p1","p2"].forEach(e=> {
const t=gameState.soulCoreLocation?.[e];s[e]&&t&&s[e]!==t&&playSoulCoreMoveAnimation(e,s[e],t)
}),l.forEach(e=> {
if(triggerCardCoreFlash(e.id,e.delta),!r||"centerCoreAdd"!==r.type&&"godCoreToTrash"!==r.type&&"cardCoreTransfer"!==r.type)if(e.zone&&e.zone.startsWith("zone-god-")) {
triggerElementCoreFlash(document.getElementById(`god-wrapper-${e.owner}`),e.delta);const t=document.getElementById("center-core-spawner"),o=document.getElementById(e.id),a=o?o.querySelector(".card-controls")||o:e.id;t&&a&&(e.delta>0?playCoreTransferAnimation(t,a,null,"cost",e.delta):e.delta<0&&playCoreTransferAnimation(a,t,null,"cost",Math.abs(e.delta)))
}
else if(e.zone&&e.zone.startsWith("field-")) {
const t=document.getElementById(e.id),o=t?t.querySelector(".card-controls")||t:e.id;e.delta>0?playCoreTransferAnimation(`reserve-box-${e.owner}`,o,null,"cost",e.delta):e.delta<0&&playCoreTransferAnimation(o,`reserve-box-${e.owner}`,null,"cost",Math.abs(e.delta))
}
}),d.forEach(e=> {
triggerCardZoneMoveFlash(e.id,e.targetZone),playZoneTransitionAnimation(e.id,e.prevZone,e.targetZone,e.startRect)
}),c.forEach(e=> {
const t=gameState.cards[e.id],o=document.getElementById(e.id);t&&o&&playCardFlip3DAnimation(e.id,()=>applyCardVisualState(t,o))
}),a&&triggerDeckShuffleFlash(a),n&&runLotteryAnimation(n),r) {
const e=r.player,t=r.count||1;if("takeLife"===r.type)playCoreTransferAnimation(`life-box-${e}`,`reserve-box-${e}`,"⚡ TAKE LIFE (-1 LIFE ➔ +1 RESERVE)","life",1);else if("payCost"===r.type)playCoreTransferAnimation(`reserve-box-${e}`,`trash-core-box-${e}`,"💎 PAY COST (-1 RESERVE ➔ TRASH)","cost",1);else if("refreshState"===r.type)playCoreTransferAnimation(`trash-core-box-${e}`,`reserve-box-${e}`,`⟳ 回復狀態 (+${t} RESERVE)`,"refresh",t);else if("returnCoreReserve"===r.type)playCoreTransferAnimation(`trash-card-box-${e}`,`reserve-box-${e}`,`+${t} CORE ➔ RESERVE`,"cost",t);else if("returnCoreTrash"===r.type)playCoreTransferAnimation(`trash-card-box-${e}`,`trash-core-box-${e}`,`+${t} CORE ➔ TRASH`,"redWhite",t);else if("centerCoreAdd"===r.type&&r.cardId) {
const e=document.getElementById("center-core-spawner"),t=document.getElementById(r.cardId),o=t?t.querySelector(".card-controls")||t:r.cardId;e&&o&&playCoreTransferAnimation(e,o,"+1 CORE","cost",1)
}
else if("cardCoreTransfer"===r.type&&r.sourceCardId) {
const e=document.getElementById(r.sourceCardId),o=e?e.querySelector(".card-controls")||e:r.sourceCardId;let a=r.targetId;if("card"===r.targetType) {
const e=document.getElementById(r.targetId);a=e?e.querySelector(".card-controls")||e:r.targetId
}
playCoreTransferAnimation(o,a,null,"life"===r.targetType?"life":"cost",t)
}
else if("zoneCoreTransfer"===r.type&&r.srcBoxId) {
let e=r.targetId;if("card"===r.targetType) {
const t=document.getElementById(r.targetId);e=t?t.querySelector(".card-controls")||t:r.targetId
}
playCoreTransferAnimation(r.srcBoxId,e,null,r.orbTheme||"cost",t)
}
else if("burstFireworks"===r.type&&r.player)playFireworksShow(r.player);else if("playerJoinedSeat"===r.type&&r.seat)showSeatAnnouncement(r.seat,"join",r.playerName||"");else if("playerLeftSeat"===r.type&&r.seat)showSeatAnnouncement(r.seat,"leave",r.playerName||"");else if("countIncrease"===r.type&&r.player&&r.delta>0)playCountIncreaseAnimation(r.player,r.delta);else if("counterSpaceCore"===r.type&&r.boxId) {
const e=document.getElementById("center-core-spawner"),t=r.delta||0,o=r.orbTheme||"cost";e&&0!==t&&(t>0?playCoreTransferAnimation(e,r.boxId,null,o,t):playCoreTransferAnimation(r.boxId,e,null,o,Math.abs(t)))
}
}
window.syncOracleWindowsFromState&&window.syncOracleWindowsFromState();window.syncRevealWindowsFromState&&window.syncRevealWindowsFromState();isSyncing=!1
},window.applyCardImages=e=> {
e&&(Object.entries(e).forEach(([e,t])=> {
if(("custom_cardback"===e||"__custom_cardback__"===e)&&t)return cardImageCache.custom_cardback=t,void applyCustomCardBackUrl(t);cardImageCache[e]=t,gameState.cards[e]&&(gameState.cards[e].imgBase64=t);const o=document.getElementById(e);o&&gameState.cards[e]&&applyCardVisualState(gameState.cards[e],o)
}),currentModalInfo&&renderZoneModalContent(),refreshTurnImages(),window.syncOracleWindowsFromState&&window.syncOracleWindowsFromState(),window.syncRevealWindowsFromState&&window.syncRevealWindowsFromState())
},Object.assign(window, {
gameState:gameState,cardImageCache:cardImageCache,localSeatId:localSeatId,applyCustomCardBackUrl:applyCustomCardBackUrl,buildStatePayload:buildStatePayload,setControlMode:setControlMode,toggleBgmPlayback:toggleBgmPlayback,changeBgmVolume:changeBgmVolume,toggleBgmMiniVideo:toggleBgmMiniVideo,changePreviewCardScale:changePreviewCardScale,uploadCustomCardBack:uploadCustomCardBack,adjustPreviewCardCore:adjustPreviewCardCore,togglePreviewCardSoul:togglePreviewCardSoul,openResetModal:openResetModal,closeResetModal:closeResetModal,confirmResetGame:confirmResetGame,openMultiplayerModal:openMultiplayerModal,closeMultiplayerModal:closeMultiplayerModal,openDeckVaultModal:openDeckVaultModal,closeDeckVaultModal:closeDeckVaultModal,importZipToVaultOnly:importZipToVaultOnly,loadSavedDeckToPlayer:loadSavedDeckToPlayer,deleteDeckFromVaultDB:deleteDeckFromVaultDB,clearAllDecksFromVault:clearAllDecksFromVault,openDeckEditorModal:openDeckEditorModal,closeDeckEditorModal:closeDeckEditorModal,addExtraCardImagesToEditor:addExtraCardImagesToEditor,saveDeckEditorChanges:saveDeckEditorChanges,createRoom:createRoom,joinRoom:joinRoom,pasteAndJoinRoom:pasteAndJoinRoom,copyRoomCode:copyRoomCode,manualCleanupRooms:manualCleanupRooms,setView:setView,setLocalPlayerName:setLocalPlayerName,clearLocalPlayerName:clearLocalPlayerName,pasteLocalPlayerName:pasteLocalPlayerName,joinRoomByCode:joinRoomByCode,refreshOnlineRoomsList:refreshOnlineRoomsList,toggleHand:toggleHand,toggleStickyHand:toggleStickyHand,toggleTopHeader:toggleTopHeader,toggleGodZone:toggleGodZone,toggleOpenHandZone:toggleOpenHandZone,startPlayerLottery:startPlayerLottery,confirmLotteryResult:confirmLotteryResult,updateCounter:updateCounter,takeLife:takeLife,payCost:payCost,recoverCore:recoverCore,recoverAllCores:recoverAllCores,refreshState:refreshState,moveAllTrashToExclude:moveAllTrashToExclude,shuffleDeck:shuffleDeck,drawCard:drawCard,deployTop:deployTop,importZip:importZip,openZoneModal:openZoneModal,closeZoneModal:closeZoneModal,openDeckActionMenu:openDeckActionMenu,openTrashActionMenu:openTrashActionMenu,closeZoneActionMenu:closeZoneActionMenu,closeDeckChoiceModal:closeDeckChoiceModal,closeGodConfirmModal:closeGodConfirmModal,closeNoticeModal:closeNoticeModal,allowDrop:allowDrop,drop:drop,dropOnDeck:dropOnDeck,dropOnGodZone:dropOnGodZone,dropOnCounterBox:dropOnCounterBox,dropOnTrashCoreBox:dropOnTrashCoreBox,dropOnCenterSpace:dropOnCenterSpace,dropSoulCore:dropSoulCore,launchBurstFireworks:launchBurstFireworks,renderDeckVaultList:renderDeckVaultList
}),window.addEventListener("resize",()=> {
updatePlaymatResponsiveScale(),refreshAllFieldCardsPosition(),layoutCompactZones(),hideCardPreview()
}),"undefined"!=typeof ResizeObserver) {
const e=new ResizeObserver(()=> {
updatePlaymatResponsiveScale(),refreshAllFieldCardsPosition()
}),t=document.getElementById("field-p1"),o=document.getElementById("field-p2"),a=document.getElementById("playmat-scale-stage");
t&&e.observe(t),o&&e.observe(o),a&&e.observe(a)
}
initPlayerNicknameInput(),autoDetectControlMode(),updateAllUI(),updatePlaymatResponsiveScale();
var catalogSourceKey="",catalogEditContext=null,descriptionDeck=null,translationCard=null;
function addCatalogLevel(e= {
}) {
const t=document.createElement("div");
t.className="catalog-level-row";
for(const[o,a,n]of[["level","Lv",99],["core","Lv cost / Count",999],["bp","BP",999999999]]) {
const r=document.createElement("label");
r.textContent=a;
const s=document.createElement("input");
s.type="core"===o?"text":"number",s.min="level"===o?1:0,s.max=n,s.step=1,s.dataset.levelField=o,s.setAttribute("aria-label",a),s.value="core"===o&&null!=e.count?"C"+e.count:e[o]??"",r.append(s),t.append(r)
}
const o=document.createElement("button");
o.type="button",o.textContent="×",o.setAttribute("aria-label","刪除此等級"),o.onclick=()=>t.remove(),t.append(o),document.getElementById("catalog-level-rows").append(t)
}
function setCatalogLevels(e) {
document.getElementById("catalog-level-rows").replaceChildren(),(e.length?e:[ {
}]).forEach(addCatalogLevel)
}
function readCatalogLevels() {
return[...document.querySelectorAll(".catalog-level-row")].map(e=>Object.fromEntries([...e.querySelectorAll("input")].map(e=>[e.dataset.levelField,e.value.trim()]))).filter(e=>Object.values(e).some(Boolean)).map(e=> {
if(!/^\d+$/.test(e.level)||!/^C?\d+$/i.test(e.core)||!/^\d+$/.test(e.bp||"0"))throw Error("等級請填 Lv、Lv cost（數字或 C6）及 BP");return {
level:+e.level,core:/^C/i.test(e.core)?0:+e.core,bp:+e.bp||0,.../^C/i.test(e.core)? {
count:+e.core.slice(1)
}
: {
}
}
})
}
function parseCatalogText(e) {
const t= {
number:"",name:"",type:"",cost:"",attribute:"",family:"",rarity:"",reduction:"",symbol:"",levels:[],effect:"",oc:null
},o= {
"編號":"number","编号":"number","卡號":"number","卡名":"name","名稱":"name",name:"name","種類":"type",type:"type","屬性":"attribute","系統":"family",cost:"cost","費用":"cost","稀有":"rarity","減輕":"reduction","標誌":"symbol","詳細等級":"levels","效果":"effect",effect:"effect"
};
let a=null,n=!1;
const r=[];
function s(e) {
for(const o of e.matchAll(/Lv\s*(\d+)\s*\[\s*(C?)(\d+)\s*\]\s*(\d[\d,]*)?/gi))t.levels.push( {
level:+o[1],core:o[2]?0:+o[3],bp:o[4]?+o[4].replace(/,/g,""):0,...o[2]? {
count:+o[3]
}
: {
}
});
const o=e.match(/OC\s*\[\s*(\d+)\+?\s*\]\s*\+([\d,]+)/i);
o&&(t.oc= {
count:+o[1],bp:+o[2].replace(/,/g,"")
})
}
for(const l of e.split(/\r?\n/)) {
const e=l.normalize("NFKC").trim();
if(!e)continue;
if("effect"===a) {
r.push(l);
continue
}
if("levels"===a&&!/^(?:Lv\s*\d+|OC)\s*\[/.test(e)) {
a="effect",r.push(l);
continue
}
const d=e.match(/^(詳細等級|編號|编号|卡號|卡名|名稱|Name|種類|Type|屬性|系統|Cost|費用|稀有|減輕|標誌|效果|Effect)(?:\s*[:：]\s*|\s+|$)(.*)$/i);
if(d) {
a=o[d[1].toLowerCase()],n=!0;
const e=d[2].trim();
"levels"===a?s(e):"effect"===a?e&&r.push(e):e&&(t[a]=e);
continue
}
if("levels"===a) {
s(e);
continue
}
const c=e.match(/^Lv\s*(\d+)\s*[|,]\s*(\d+)\s*[|,]\s*(\d[\d,]*)$/i);
c?t.levels.push( {
level:+c[1],core:+c[2],bp:+c[3].replace(/,/g,"")
}):/^Lv\s*\d/i.test(e)?(a="effect",r.push(l)):a&&!["reduction","symbol"].includes(a)&&(t[a]?(a="effect",r.push(l)):t[a]=e)
}
return t.number||(t.number=e.normalize("NFKC").match(/\b[A-Z]{1,5}\d{1,3}-[A-Z]?\d{2,4}\b(?:\([AB]\))?/i)?.[0]||""),t.number=t.number.toUpperCase(),t.effect=r.join("\n").trim()||(n?"":e.trim()),t
}
function applyCatalogText(e=!0) {
const t=parseCatalogText(document.getElementById("catalog-ocr-text").value);
for(const o of["number","name","type","cost","effect","attribute","family","rarity","reduction","symbol"]) {
const a=document.getElementById("catalog-"+o);
!t[o]||!e&&a.value||(a.value=t[o])
}
!t.levels.length||!e&&[...document.querySelectorAll(".catalog-level-row input")].some(e=>e.value)||setCatalogLevels(t.levels),setCatalogOC(t.oc),setBraveBonus(t.braveBonus),catalogStatus("已分析並填入表格，可直接修改後儲存。")
}
async function cardImageKey(e) {
if(!e)return "";
window.cardKeyCache??=new Map;
if(!window.cardKeyCache.has(e)){
if(typeof crypto!=="undefined"&&crypto.subtle&&typeof crypto.subtle.digest==="function"){
window.cardKeyCache.set(e,crypto.subtle.digest("SHA-256",(new TextEncoder).encode(e)).then(b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("")));
}else{
let h1=0x811c9dc5,h2=0x01000193;
for(let i=0;i<e.length;i++){const ch=e.charCodeAt(i);h1=Math.imul(h1^ch,0x01000193);h2=Math.imul(h2^(ch+i),0x85ebca6b);}
window.cardKeyCache.set(e,Promise.resolve("fnv_"+(h1>>>0).toString(16).padStart(8,"0")+(h2>>>0).toString(16).padStart(8,"0")));
}
}
return window.cardKeyCache.get(e);
}
async function indexCatalogImages() {
window.catalogByNumber=new Map(catalogEntries.map(e=>[e.number,e])),window.catalogByImage=new Map,window.catalogByKey=new Map,window.BSUIBridge?.invalidateCatalogCard?.(),await Promise.all(catalogEntries.map(async e=> {
e.image&&window.catalogByImage.set(e.image,e);const t=e.imageKey||await cardImageKey(e.image);t&&window.catalogByKey.set(t,e);for(const t of e.imageKeys||[])window.catalogByKey.set(t,e)
})),await indexCatalogVisuals(),refreshTurnCounts(),refreshTurnImages(),refreshFieldStats(),descriptionDeck&&renderDeckDescriptions(),translationCard&&renderTranslation()
}
function lookupCatalog(e) {
if(!e)return null;
const t=e.imgBase64||cardImageCache[e.id]||"",o=e.catalogNumber||extractCardNumberFromFilename(e.name),a=window.catalogByNumber?.get(o)||window.catalogByImage?.get(t);
if(a)return a;
if(!t)return null;
window.resolvedCardKeys??=new Map;
const n=window.resolvedCardKeys.get(t);
if(n) {
const e=window.catalogByKey?.get(n);
return e||lookupCatalogVisual(t)
}
return window.resolvedCardKeys.set(t,"pending"),cardImageKey(t).then(e=> {
window.resolvedCardKeys.set(t,e),refreshFieldStats(),refreshTurnCounts(),translationCard&&renderTranslation(),contractPlayer&&renderContractCards(),descriptionDeck&&renderDeckDescriptions()
}),null
}
function setCatalogOC(e) {
document.getElementById("catalog-oc-count").value=e?.count??"",document.getElementById("catalog-oc-bp").value=e?.bp??""
}
function readCatalogOC() {
const e=document.getElementById("catalog-oc-count").value,t=document.getElementById("catalog-oc-bp").value;
return""===e&&""===t?null: {
count:e,bp:t
}
}
function updateSoulTotals() {
for(const e of["p1","p2"])for(const[t,o]of[["reserve","reserve"],["trash","trash_core"]]) {
const a=document.getElementById("val_"+e+"_"+o);
a&&(a.textContent=(gameState[e+"_"+o]||0)+(gameState.soulCoreLocation?.[e]===t?1:0))
}
}
function updateGodCoreBadges() {
for(const e of Object.values(gameState.cards)) {
const t=document.getElementById(e.id);
if(!t)continue;
let o=t.querySelector(".god-core-badge");
e.zone?.startsWith("zone-god-")?(o||(o=document.createElement("span"),o.className="god-core-badge",t.append(o)),o.textContent="◆ "+getDisplayedCardCoreCount(e)):o?.remove()
}
}
async function prepareTurnEntries(e) {
return catalogEntries.length||await ensureCatalogData(),await Promise.all(e.map(async e=> {
if(!e.imgBase64)return;window.resolvedCardKeys??=new Map,resolvedCardKeys.set(e.imgBase64,await cardImageKey(e.imgBase64));let t=lookupCatalog(e);t||(await catalogVisualHash(e.imgBase64),t=lookupCatalog(e)),t&&(e.catalogNumber=t.number)
})),e
}
function refreshTurnCounts() {
deckVaultLocalMeta=null,document.getElementById("deck-editor-modal").classList.contains("hidden")||updateDeckEditorTotalBadge(),document.getElementById("pool-deck-builder").classList.contains("hidden")||renderPoolBuilderDeck()
}
function turnNumber(e) {
const m=String(e||"").normalize("NFKC").trim().toUpperCase().match(/^([A-Z0-9_][A-Z0-9_-]*?)(?:\s*\(([AB])\)|_([AB]))$/);
return m?[m[0],m[1],m[2]||m[3]]:null
}
function turnInfo(e) {
if(!e)return null;
const t=lookupCatalog(e),rawNum=t?.number||e.catalogNumber||extractCardNumberFromFilename(e.name)||e.name,o=turnNumber(rawNum);
if(!o)return null;
const canon=`${o[1]}(${o[2]})`;
return {
data:t||{ number:canon },number:canon,base:o[1],face:o[2]
}
}
function isTurnBack(e) {
return"B"===turnInfo(e)?.face
}
function deckEntryCount(e) {
return isTurnBack(e)?0:Math.max(0,parseInt(e.count,10)||0)
}
function turnImageKey(e,t) {
return"turn_"+e+"_"+t.replace(/[^A-Z0-9-]/g,"_")
}
function registerTurnFaces(e,t,o) {
gameState.turnFaces??= {},gameState.turnFaces[e]=[];
for(const a of t) {
const ti=turnInfo(a);
if(!(ti&&a.imgBase64&&a.count>0))continue;
const n=ti.number;
gameState.turnFaces[e].includes(n)||gameState.turnFaces[e].push(n);
const r=turnImageKey(e,n);
cardImageCache[r]=a.imgBase64,o[r]=a.imgBase64;
const partner=`${ti.base}(${"A"===ti.face?"B":"A"})`;
if(!gameState.turnFaces[e].includes(partner)) {
const pCat=window.catalogByNumber?.get(partner);
if(pCat?.image) {
gameState.turnFaces[e].push(partner);
const pr=turnImageKey(e,partner);
cardImageCache[pr]=pCat.image,o[pr]=pCat.image;
}
}
}
}
function turnTarget(e) {
if(!e||e.isFaceDown)return null;
const t=turnInfo(e);
if(!t)return null;
const o=`${t.base}(${"A"===t.face?"B":"A"})`;
const inFaces=(gameState.turnFaces?.[e.owner]||[]).includes(o);
const n=(inFaces?cardImageCache[turnImageKey(e.owner,o)]:null)||window.catalogByNumber?.get(o)?.image||null;
return n? {
number:o,image:n
}
:null
}
function resolveTurnImage(e) {
const t=turnInfo(e);
return t&&gameState.turnFaces?.[e.owner]?.includes(t.number)?cardImageCache[turnImageKey(e.owner,t.number)]:null
}
function restoreTurnFront(e) {
const t=turnInfo(e);
if("B"!==t?.face)return;
const o=`${t.base}(A)`,a=cardImageCache[turnImageKey(e.owner,o)]||window.catalogByNumber?.get(o)?.image||null;
a&&(e.catalogNumber=o,e.imgBase64=a,cardImageCache[e.id]=a,delete cardHighResCache[e.id])
}
function updateMiniTurn(e,t) {
const o=!!turnTarget(t);
e.classList.toggle("has-turn",o);
let a=e.querySelector(".mini-turn-btn");
if(o) {
if(!a) {
a=document.createElement("button"),a.type="button",a.className="mini-translate-btn mini-turn-btn",a.textContent="転醒";
for(const e of["pointerdown","mousedown","dblclick","dragstart"])a.addEventListener(e,e=>e.stopPropagation());
a.onclick=e=> {
e.preventDefault(),e.stopPropagation(),turnCard(t.id)
},e.append(a)
}
}
else a?.remove()
}
function syncTurnPreview() {
const e=document.getElementById("preview-turn-btn");
e?.classList.toggle("hidden",!turnTarget(gameState.cards[activePreviewCardId])||"PC"===controlMode)
}
function turnCard(e) {
const t=gameState.cards[e],o=turnTarget(t);
if(window.turnBusy??=new Set,!o||turnBusy.has(e))return;
turnBusy.add(e);
const a=t.catalogNumber,n=t.zone;
playCardFlip3DAnimation(e,()=> {
if(gameState.cards[e]!==t||t.zone!==n||t.catalogNumber!==a)return;t.catalogNumber=o.number,t.imgBase64=o.image,cardImageCache[e]=o.image,cardHighResCache[e]&&URL.revokeObjectURL(cardHighResCache[e]),delete cardHighResCache[e];const r=document.getElementById(e);r&&(applyCardVisualState(t,r),updateMiniTurn(r,t)),activePreviewCardId===e&&syncActivePreviewTransform(),translationCard===t&&renderTranslation(),announceCardFlash(e,attributeFlashColors(lookupCatalog(t)?.attribute)),updateRoomState()
}),activePreviewCardId===e&&playPreviewCardFlip3DFeedback(()=> {
}),setTimeout(()=>turnBusy.delete(e),380)
}
function refreshTurnImages() {
for(const e of Object.values(gameState.cards)) {
const t=resolveTurnImage(e);
if(t) {
e.imgBase64=t;
const o=document.getElementById(e.id);
o&&applyCardVisualState(e,o)
}
}
syncTurnPreview()
}
function renderCardStats(e,t) {
let o=t.querySelector(".card-level-badge");
const a=e.braveHostId||e.isFaceDown||!e.zone?.startsWith("field-")&&!e.zone?.startsWith("zone-god-")?null:lookupCatalog(e),lvArr=Array.isArray(a?.levels)?a.levels:[];
if(!lvArr.length)return void o?.remove();
const n=gameState[e.owner+"_count"]||0,r=getDisplayedCardCoreCount(e),s=lvArr.filter(e=>null!=e.count?n>=e.count:r>=e.core).sort((e,t)=>t.level-e.level)[0];
const created=!o;
o||(o=document.createElement("span"),o.className="card-level-badge",t.append(o));
const l=s?s.bp+(a.oc&&n>=a.oc.count?a.oc.bp:0)+(typeof braveBonusFor==="function"?braveBonusFor(e):0):0;
const nextTxt=s?"Lv"+s.level+(l?" / BP "+l:""):"Lv —";
const ovKey=`${e.zone||""}|${e.rotation||0}|${deviceMode}`;
if(o.textContent!==nextTxt)o.textContent=nextTxt;
if(created||t.dataset.bsOvKey!==ovKey){t.dataset.bsOvKey=ovKey;positionCardOverlays(e,t);}
}
function refreshFieldStats() {
Object.values(gameState.cards).forEach(e=> {
const t=document.getElementById(e.id);t&&renderCardStats(e,t)
})
}
async function ensureCatalogData(force=!1) {
try {
const prevEntries=catalogEntries;
const nextEntries=await(await catalogCloud()).list(!!force);
const changed=force||nextEntries!==prevEntries||!window.catalogByNumber?.size;
catalogEntries=nextEntries;
if(changed) {
await indexCatalogImages();
window.updateCatalogEffectsVersionUI&&window.updateCatalogEffectsVersionUI();
}
return !0;
}
catch(e) {
return catalogStatus("資料庫載入失敗："+e.message),!1
}
}
async function openDeckDescriptions(e) {
try {
let t=await getDeckFromVaultDB(e);
if(window.globalCloudDecksCache?.[e]&&window.fetchGlobalDeckEntriesFromCloud&&(t=await window.fetchGlobalDeckEntriesFromCloud(e)||t),!t)throw Error("找不到卡組");
descriptionDeck= {
...t,entries:getDeckEntriesFromRecord(t)
},await ensureCatalogData(),renderDeckDescriptions(),document.getElementById("deck-description-status")&&(document.getElementById("deck-description-status").textContent="點擊卡牌，匯入資料圖片或修改描述。"),document.getElementById("deck-description-modal").classList.remove("hidden")
}
catch(e) {
showNotice("讀取卡組失敗："+e.message)
}
}
function closeDeckDescriptions() {
document.getElementById("deck-description-modal").classList.add("hidden"),descriptionDeck=null
}
function renderDeckDescriptions() {
const e=document.getElementById("deck-description-grid");
e.replaceChildren();
let missingCount=0,unlinkedCount=0;
descriptionDeck.entries.forEach(t=> {
const cat=lookupCatalog(t);
const o=document.createElement("button");
o.className="deck-description-card";
const a=document.createElement("img");
a.src=t.imgBase64,a.alt=t.name;
const badge=document.createElement("div");
badge.className="deck-desc-badge";
if(!cat) {
unlinkedCount++;
badge.classList.add("is-unlinked");
badge.textContent="未導入卡池";
} else if(!cat.reduction && !cat.symbol) {
missingCount++;
o.classList.add("missing-sym-card");
badge.classList.add("is-missing");
badge.textContent="⚠ 未填輕減/標誌";
badge.title="尚未填寫減輕與標誌";
} else {
badge.classList.add("is-filled");
const parts=[];
if(cat.reduction) parts.push("減:"+cat.reduction);
if(cat.symbol) parts.push("標:"+cat.symbol);
badge.textContent="✓ "+parts.join(" ");
badge.title=badge.textContent;
}
const n=document.createElement("span");
n.textContent=cat?.name||t.catalogNumber||"尚未導入";
o.append(a,badge,n);
o.onclick=()=>editCardDescription({entry:t,deck:descriptionDeck});
e.append(o);
});
const titleEl=document.getElementById("deck-description-name");
if(titleEl) {
const summary=missingCount>0?`（未填輕減/標誌：${missingCount} 張）`:(unlinkedCount>0?`（未導入卡池：${unlinkedCount} 張）`:"（已全數填寫）");
titleEl.textContent=descriptionDeck.name+" "+summary;
}
}
async function editCardDescription(e) {
if(catalogBusy)return catalogStatus("請等候目前辨識或儲存完成。");
const t=e.entry?.imgBase64||e.card?.imgBase64||cardImageCache[e.card?.id]||"";
if(document.getElementById("card-db-modal").classList.remove("hidden"),catalogStatus("正在載入卡牌資料…"),!await ensureCatalogData())return void catalogStatus("無法讀取資料庫，請關閉後重試。");
await cardImageKey(t).then(e=> {
window.resolvedCardKeys??=new Map,window.resolvedCardKeys.set(t,e)
});
const o=lookupCatalog(e.entry||e.card);
o?editCatalogCard(o.number):newCatalogCard(),catalogEditContext=e,catalogSourceKey=await cardImageKey(t),t&&(catalogImage=t.length>6e5?await compressImageBlob(await(await fetch(t)).blob(),400,560,.7):t,showCatalogImage()),catalogStatus(o?"可修改卡牌資料並儲存。":"尚未導入，請輸入資料或匯入資料圖片。"),document.getElementById("card-db-form").scrollIntoView( {
block:"start"
})
}
async function finishCatalogLink(e,t=catalogEditContext) {
if(t) {
if(t.deck) {
const o=t.deck.entries.map(o=>o===t.entry? {
...o,catalogNumber:e.number,imgBase64:e.image||o.imgBase64
}
:o);
try {
await saveDeckToVaultDB(t.deck.name,o,t.deck.cardBack,t.deck.id),t.deck.entries=o,descriptionDeck=t.deck,renderDeckDescriptions()
}
catch(t) {
throw catalogEntries=await(await catalogCloud()).list(),catalogRevision=catalogEntries.find(t=>t.number===e.number)?.revision??null,Error("資料已儲存，但卡組關聯失敗："+t.message+"。可重試儲存。")
}
}
t.card&&(t.card.catalogNumber=e.number,t.card.imgBase64=e.image||t.card.imgBase64,cardImageCache[t.card.id]=t.card.imgBase64,releaseReplacementHighRes(t.card.id),replacementImagePayload(t.card),applyCardVisualState(t.card,document.getElementById(t.card.id)),window.uploadPlayerCardImages?.(t.card.owner,replacementImagePayload(t.card)),updateRoomState()),document.getElementById("card-db-modal").classList.add("hidden"),catalogEditContext=null
}
}
function attachMiniTranslation(e,t,o) {
if(!e||gameState.cards[o]?.isFaceDown)return;
e.classList.add("mini-translation-source"),"static"===getComputedStyle(e).position&&(e.style.position="relative"),e._translationCard=gameState.cards[o]|| {
imgBase64:t
};
let a=e.querySelector(":scope > .mini-translate-main-btn");
if(!a) {
a=document.createElement("button"),a.type="button",a.className="mini-translate-btn mini-translate-main-btn",a.textContent="翻譯",a.draggable=!1;
for(const e of["pointerdown","mousedown","dblclick","dragstart"])a.addEventListener(e,e=>e.stopPropagation());
a.addEventListener("click",t=> {
t.preventDefault(),t.stopPropagation(),openCardTranslation(e._translationCard)
}),e.append(a),positionCardOverlays(e._translationCard,e)
}
updateMiniTurn(e,e._translationCard)
}
async function openCardTranslation(e=null) {
const t=e||gameState.cards[activePreviewCardId];
if(t?.isFaceDown)return;
translationCard=t|| {
imgBase64:activePreviewTargetEl?.style.backgroundImage?.slice(5,-2)||""
},document.getElementById("card-translation").classList.remove("hidden"),document.getElementById("translation-title").textContent="載入中…",document.getElementById("translation-content").textContent="",hideCardPreview();
const o=await ensureCatalogData();
translationCard&&(renderTranslation(),o||(document.getElementById("translation-content").textContent="無法讀取卡池，請稍後重試。"))
}
function renderTranslation() {
const e=lookupCatalog(translationCard);
renderTranslationLink(e),document.getElementById("translation-title").textContent=e?`${e.number} ${e.name}`:"尚未導入",document.getElementById("translation-content").textContent=e?[`${e.type||""}　費用 ${e.cost??"—"}`,...[["屬性",e.attribute],["系統",e.family],["稀有",e.rarity],["減輕",e.reduction],["標誌",e.symbol]].filter(([,e])=>e).map(([e,t])=>`${e}：${t}`),...e.levels.map(e=>`Lv${e.level}　${null!=e.count?"Count "+e.count:"Lv cost "+e.core}${e.bp?"　BP "+e.bp:""}`),...(e.braveBonus?[`合体 [${e.braveBonus.core}] +${e.braveBonus.bp}`]:[]),...e.oc?[`OC Count ${e.oc.count}+　BP +${e.oc.bp}`]:[],"",e.effect||"尚未填寫效果"].join("\n"):"此卡牌尚未導入資料，可編輯卡片描述。"
}
function closeCardTranslation() {
document.getElementById("card-translation").classList.add("hidden"),translationCard=null
}
window.attachBsInspectButton = function (tile, cardObj) {
if (!tile || !cardObj || cardObj.isFaceDown) return;
const btn = document.createElement("button");
btn.type = "button";
btn.className = "bs-tile-inspect-btn";
btn.textContent = "🔍 譯";
btn.title = "點擊放大／查看卡牌翻譯與效果";
btn.addEventListener("pointerdown", e => { e.stopPropagation(); });
btn.addEventListener("click", e => {
e.preventDefault();
e.stopPropagation();
if (typeof hideCardPreview === "function") hideCardPreview();
openCardTranslation(cardObj);
});
tile.appendChild(btn);
};
function editTranslationCard() {
translationCard&&editCardDescription( {
card:translationCard
})
}
document.addEventListener("keydown",e=> {
"Escape"===e.key&&(closeCardTranslation(),closeDeckDescriptions())
});
var catalogDeleteMode=!1,catalogSelected=new Set;
function updateCatalogDeleteCount() {
const e=document.getElementById("catalog-delete-selected");
e.textContent=`刪除所選 (${catalogSelected.size})`,e.disabled=!catalogSelected.size,e.classList.toggle("hidden",!catalogDeleteMode)
}
function toggleCatalogDeleteMode() {
catalogBusy||(catalogDeleteMode=!catalogDeleteMode,catalogSelected.clear(),document.getElementById("catalog-delete-mode").textContent=catalogDeleteMode?"取消刪除":"刪除模式",updateCatalogDeleteCount(),renderCardDatabase())
}
async function deleteCatalogCards(e=null) {
if(catalogBusy)return;
const t=catalogEntries.filter(t=>e?t.number===e:catalogSelected.has(t.number));
if(t.length&&confirm(`確定刪除 ${t.length} 張卡片？`)) {
catalogBusy=!0;
try {
await(await catalogCloud()).remove(t),catalogSelected.clear(),cancelCatalogEdit(),await refreshCardDatabase(),updateCatalogDeleteCount(),catalogStatus(`已刪除 ${t.length} 張卡片`)
}
catch(e) {
catalogStatus("刪除失敗："+e.message)
}
finally {
catalogBusy=!1
}
}
}
document.getElementById("card-db-modal").addEventListener("paste",async e=> {
if(document.getElementById("card-db-form").classList.contains("hidden"))return;const t=[...e.clipboardData?.items||[]].find(e=>e.type.startsWith("image/"));if(t) {
e.preventDefault();const o=t.getAsFile();o&&await selectCatalogImage( {
target: {
files:[o],value:""
}
})
}
});
var catalogQuickBusy=!1;
async function pasteAnalyzeSaveCatalog() {
if(catalogBusy||catalogQuickBusy)return;
catalogQuickBusy=!0;
const e=document.getElementById("catalog-quick-save"),t=catalogImageVersion,o=catalogEditContext;
e.disabled=!0;
try {
let a;
try {
a=await navigator.clipboard.readText()
}
catch(e) {
return catalogStatus("無法讀取剪貼簿，請先在文字框貼上，再按「分析文字並填入表格」及儲存。"),void document.getElementById("catalog-ocr-text").focus()
}
if(t!==catalogImageVersion||o!==catalogEditContext||document.getElementById("card-db-modal").classList.contains("hidden"))return;
const n=parseCatalogText(a);
if(document.getElementById("catalog-ocr-text").value=a,!n.number||!n.name)return void catalogStatus("文字必須包含編號及卡名，尚未儲存，請檢查貼上的內容。");
for(const e of["number","name","type","cost","effect","attribute","family","rarity","reduction","symbol"])document.getElementById("catalog-"+e).value=n[e];
if(setCatalogOC(n.oc),setBraveBonus(n.braveBonus),setCatalogLevels(n.levels),!document.getElementById("card-db-form").reportValidity())return;
await saveCatalogCard( {
preventDefault() {
}
})&&o?.deck&&(document.getElementById("card-db-modal").classList.add("hidden"),document.getElementById("deck-description-modal").classList.remove("hidden"))
}
catch(e) {
catalogStatus("快速儲存失敗："+e.message)
}
finally {
catalogQuickBusy=!1,e.disabled=!1
}
}
async function pasteCatalogText() {
try {
document.getElementById("catalog-ocr-text").value=await navigator.clipboard.readText(),catalogStatus("已貼上文字，點擊分析即可填表。")
}
catch(e) {
document.getElementById("catalog-ocr-text").focus(),catalogStatus("請在文字框按 Ctrl+V（手機可長按貼上）。")
}
}
for(const e of["pointerdown","mousedown","touchstart","touchend","keydown"])document.getElementById("card-db-modal").addEventListener(e,t=> {
t.stopPropagation(),"pointerdown"===e&&t.target.matches("input:not([type=file]):not([type=checkbox]):not([type=radio]),textarea")&&t.target.focus( {
preventScroll:!0
})
});
async function catalogVisualHash(e) {
return window.poolVisualCache??=new Map,poolVisualCache.has(e)||poolVisualCache.set(e,(async()=> {
try {
const t=new Image;await new Promise((o,a)=> {
t.onload=o,t.onerror=a,t.src=e
});const o=document.createElement("canvas");o.width=9,o.height=8;const a=o.getContext("2d");a.drawImage(t,0,0,9,8);const n=a.getImageData(0,0,9,8).data;let r="";for(let e=0;e<8;e++)for(let t=0;t<8;t++) {
const o=4*(9*e+t),a=o+4;r+=n[o]+n[o+1]+n[o+2]-(n[a]+n[a+1]+n[a+2])>12?"1":"0"
}
return r
}
catch(e) {
return null
}
})()),poolVisualCache.get(e)
}
function lookupCatalogVisual(e) {
return window.poolVisualResults??=new Map,poolVisualResults.has(e)?poolVisualResults.get(e):(poolVisualResults.set(e,null),catalogVisualHash(e).then(t=> {
if(!t)return;const o=(window.poolVisualIndex||[]).map(e=>( {
...e,diff:[...e.hash].reduce((e,o,a)=>e+(o!==t[a]),0)
})).sort((e,t)=>e.diff-t.diff);o[0]?.diff<=2&&(!o[1]||o[1].diff-o[0].diff>=4)&&(poolVisualResults.set(e,o[0].card),refreshFieldStats(),refreshTurnCounts(),translationCard&&renderTranslation(),contractPlayer&&renderContractCards())
}),null)
}
function renderTranslationLink(e) {
if(document.getElementById("translation-link-box").classList.toggle("hidden",!!e),e)return;
const t=document.getElementById("translation-link"),o=t.value;
t.replaceChildren();
for(const e of catalogEntries) {
const o=document.createElement("option");
o.value=e.number,o.textContent=e.number+" "+e.name,t.append(o)
}
[...t.options].some(e=>e.value===o)&&(t.value=o)
}
async function linkTranslationCard() {
const e=translationCard,t=document.getElementById("translation-link").value,o=catalogEntries.find(e=>e.number===t);
if(e&&o)try {
const a=e.imgBase64||cardImageCache[e.id]||"",n=await cardImageKey(a),r=[...new Set([...o.imageKeys||[],n].filter(Boolean))];
if(r.length>100)throw Error("此卡牌已連結過多卡圖");
await(await catalogCloud()).save( {
...o,imageKeys:r
},o.revision,o.number),e.catalogNumber=t,updateRoomState(),await ensureCatalogData(),translationCard&&renderTranslation()
}
catch(e) {
document.getElementById("translation-content").textContent="連結失敗："+e.message
}
}
