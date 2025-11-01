/* LifeGame core */
const $ = sel => document.querySelector(sel);
const $$ = sel => Array.from(document.querySelectorAll(sel));

const VERSION = 1;
const XP_PER_LEVEL = 500;

const defaultState = {
  version: VERSION,
  player: { name: "Player", xp: 0, level: 1, coins: 0, streak: 0 },
  habits: [
    { id: cid(), name: "Study 60 min", xp: 50, coins: 5, doneToday: 0 },
    { id: cid(), name: "Practice 25 MCQs", xp: 40, coins: 4, doneToday: 0 },
  ],
  wheel: ["Revise Polity", "Solve 10 Quant", "Current Affairs 30m"],
  rewards: [
    { id: cid(), title: "Watch 1 episode", cost: 50 },
    { id: cid(), title: "Dessert break", cost: 40 },
  ],
  inventory: [],
  streakMap: initStreakMap(30),
  lastDate: todayKey(),
  pomo: {
    focusMin: 25, breakMin: 5, auto: true,
    bossLevel: 1, bossHP: 100, bossHPMax: 100
  }
};

let S = loadState();
migrate();
renderAll();
tickWheel(); // initial wheel draw

/* ---------- State Helpers ---------- */
function cid(){ return Math.random().toString(36).slice(2,9); }
function todayKey(){ const d=new Date(); return d.toISOString().slice(0,10); }

function loadState(){
  try{
    const raw = localStorage.getItem("lifegame-state");
    if(!raw) return structuredClone(defaultState);
    const obj = JSON.parse(raw);
    return Object.assign(structuredClone(defaultState), obj);
  }catch(e){ return structuredClone(defaultState); }
}
function saveState(){
  localStorage.setItem("lifegame-state", JSON.stringify(S));
}

function migrate(){
  // Reset "doneToday" when date changes
  if(S.lastDate !== todayKey()){
    S.habits.forEach(h => h.doneToday = 0);
    S.lastDate = todayKey();
  }
}

function addXP(n){
  S.player.xp += n;
  while(S.player.xp >= XP_PER_LEVEL){
    S.player.xp -= XP_PER_LEVEL;
    S.player.level++;
    confetti();
  }
  saveState(); uiHeader();
}

function addCoins(n){ S.player.coins += n; saveState(); uiHeader(); }

/* ---------- Header/UI ---------- */
function uiHeader(){
  $("#playerName").textContent = S.player.name || "Player";
  $("#level").textContent = S.player.level;
  $("#xp").textContent = S.player.xp;
  $("#xpNext").textContent = XP_PER_LEVEL;
  $("#coins").textContent = S.player.coins;
  $("#streak").textContent = S.player.streak;
  $("#todayDate").textContent = new Date().toDateString();
  $("#xpBar").style.width = ((S.player.xp/XP_PER_LEVEL)*100)+"%";
}
function renderAll(){
  uiHeader();
  renderHabits();
  renderWheel();
  renderWheelFull();
  renderStreakMaps();
  renderStore();
  setupPomodoroDashboard();
}
/* ---------- Navigation ---------- */
$("#nav").addEventListener("click", e=>{
  if(e.target.tagName!=="BUTTON") return;
  const view = e.target.dataset.view;
  $$("#nav button").forEach(b=>b.classList.toggle("active", b.dataset.view===view));
  $$("main > section").forEach(sec=>sec.classList.add("hidden"));
  $("#view-"+view).classList.remove("hidden");
});

/* ---------- Habits ---------- */
function renderHabits(){
  const container = $("#habitList"); container.innerHTML="";
  const container2 = $("#habitList2"); container2.innerHTML="";
  S.habits.forEach(h=>{
    const row = el("div","row",`
      <div><strong>${escapeHTML(h.name)}</strong><div class="muted">+${h.xp} XP, +${h.coins} coins</div></div>
      <div>
        <span class="pill">Done today: ${h.doneToday}</span>
        <button class="btn small good" data-act="done">Complete</button>
        <button class="btn small secondary" data-act="edit">Edit</button>
        <button class="btn small bad" data-act="del">Delete</button>
      </div>`);
    row.querySelector("[data-act='done']").onclick = ()=>{
      h.doneToday++;
      addXP(h.xp);
      addCoins(h.coins);
      saveState(); renderHabits();
    };
    row.querySelector("[data-act='edit']").onclick = ()=>{
      const name = prompt("Habit name:", h.name); if(name===null) return;
      const xp = +prompt("XP per completion:", h.xp); if(!isFinite(xp)) return;
      const coins = +prompt("Coins reward:", h.coins); if(!isFinite(coins)) return;
      h.name=name; h.xp=xp; h.coins=coins; saveState(); renderHabits();
    };
    row.querySelector("[data-act='del']").onclick = ()=>{
      if(confirm("Delete habit?")){ S.habits=S.habits.filter(x=>x.id!==h.id); saveState(); renderHabits(); }
    };
    container.append(row.cloneNode(true));
    container2.append(row);
  });
}
$("#addHabitBtn, #addHabitBtn2").forEach ? null : (function(){})(); // Safari safeguard
$("#addHabitBtn").addEventListener("click",()=> $("#view-habit").classList.remove("hidden"));
$("#addHabitBtn2").addEventListener("click",()=> $("#habitName").focus());
$("#createHabit").addEventListener("click",()=>{
  const name = $("#habitName").value.trim(); if(!name) return;
  const xp = +$("#habitXP").value||10;
  const coins = +$("#habitCoins").value||0;
  S.habits.push({id:cid(), name, xp, coins, doneToday:0});
  $("#habitName").value="";
  saveState(); renderHabits();
});

/* ---------- Pomodoro ---------- */
let pTimer = null, pMode="focus", pRemain=0;
function setupPomodoroDashboard(){
  $("#pomoLabel").textContent = "Ready";
  $("#pomoTime").textContent = fmt(S.pomo.focusMin*60);
}
$("#openPomodoro").addEventListener("click",()=>{
  $$("#nav button")[2].click();
});
$("#pomoStart").addEventListener("click",()=>{ startPomodoroMini(); });
$("#pomoReset").addEventListener("click",()=>{ stopTimer(); pMode="focus"; pRemain=S.pomo.focusMin*60; updateMini(); });

function startPomodoroMini(){
  if(pTimer) return;
  pMode="focus"; pRemain=S.pomo.focusMin*60; updateMini();
  pTimer = setInterval(()=>{
    pRemain--; updateMini();
    if(pRemain<=0){ clearInterval(pTimer); pTimer=null; applyPomodoroDamage(); }
  },1000);
}
function updateMini(){
  $("#pomoLabel").textContent = (pMode==="focus"?"Focus ":"Break ")+fmt(pRemain);
  $("#pomoTime").textContent = fmt(pRemain);
}
function stopTimer(){ if(pTimer){ clearInterval(pTimer); pTimer=null; } }

// Full view
let fullTimer=null, fullMode="focus", fullRemain=0;
function updateBossUI(){
  $("#bossName").textContent = `Chapter Slime Lv.${S.pomo.bossLevel}`;
  $("#bossHP").textContent = S.pomo.bossHP;
  $("#bossHPMax").textContent = S.pomo.bossHPMax;
  $("#bossBar").style.width = Math.max(0,(S.pomo.bossHP/S.pomo.bossHPMax)*100)+"%";
}
function setFullTimer(mode){
  fullMode=mode;
  fullRemain = (mode==="focus"? S.pomo.focusMin : S.pomo.breakMin)*60;
  $("#pomoMode").textContent = (mode==="focus"?"Focus ":"Break ")+fmt(fullRemain);
  $("#pomoTimeFull").textContent = fmt(fullRemain);
}
$("#pStart").addEventListener("click",()=>{
  if(fullTimer) return;
  if(fullRemain<=0) setFullTimer("focus");
  fullTimer = setInterval(()=>{
    fullRemain--; $("#pomoTimeFull").textContent = fmt(fullRemain); $("#pomoMode").textContent = (fullMode==="focus"?"Focus ":"Break ")+fmt(fullRemain);
    if(fullRemain<=0){
      clearInterval(fullTimer); fullTimer=null;
      if(fullMode==="focus"){
        applyPomodoroDamage();
        if(S.pomo.auto){ setFullTimer("break"); $("#pStart").click(); }
      }else{
        if(S.pomo.auto){ setFullTimer("focus"); $("#pStart").click(); }
      }
    }
  },1000);
});
$("#pStop").addEventListener("click",()=>{ if(fullTimer){ clearInterval(fullTimer); fullTimer=null; }});
$("#pReset").addEventListener("click",()=>{ if(fullTimer){ clearInterval(fullTimer); fullTimer=null; } setFullTimer("focus"); });
$("#optFocus").addEventListener("change",e=>{ S.pomo.focusMin=+e.target.value||25; saveState(); setFullTimer("focus"); });
$("#optBreak").addEventListener("change",e=>{ S.pomo.breakMin=+e.target.value||5; saveState(); });
$("#optAuto").addEventListener("change",e=>{ S.pomo.auto=(e.target.value==="true"); saveState(); });

function applyPomodoroDamage(){
  // Each focus session deals 25 dmg
  S.pomo.bossHP -= 25;
  if(S.pomo.bossHP<=0){
    addCoins(30);
    addXP(100);
    S.pomo.bossLevel++;
    S.pomo.bossHPMax = Math.round(S.pomo.bossHPMax*1.25 + 20);
    S.pomo.bossHP = S.pomo.bossHPMax;
    confetti();
  }
  saveState(); updateBossUI();
}
updateBossUI(); setFullTimer("focus");

/* ---------- Wheel ---------- */
function renderWheel(){
  drawWheel($("#wheelCanvas"), S.wheel);
}
function renderWheelFull(){
  drawWheel($("#wheelCanvasFull"), S.wheel);
  const list = $("#wheelTasks"); list.innerHTML="";
  S.wheel.forEach((t,i)=>{
    const row = el("div","row",`<div>${escapeHTML(t)}</div><div><button class="btn small bad">Remove</button></div>`);
    row.querySelector("button").onclick=()=>{ S.wheel.splice(i,1); saveState(); renderWheelFull(); renderWheel(); };
    list.append(row);
  });
}
function tickWheel(){ renderWheel(); renderWheelFull(); }

$("#wheelInput").addEventListener("keydown", e=>{
  if(e.key==="Enter" && e.target.value.trim()){
    S.wheel.push(e.target.value.trim()); e.target.value=""; saveState(); tickWheel();
  }
});
$("#wheelInputFull").addEventListener("keydown", e=>{
  if(e.key==="Enter" && e.target.value.trim()){
    S.wheel.push(e.target.value.trim()); e.target.value=""; saveState(); tickWheel();
  }
});
$("#spinBtn, #spinBtnFull").forEach ? null : (function(){})(); // Safari
$("#spinBtn").addEventListener("click",()=> spinWheel($("#wheelCanvas")));
$("#spinBtnFull").addEventListener("click",()=>{
  const idx = spinWheel($("#wheelCanvasFull"));
  if(idx>=0){ $("#wheelResult").textContent = "Result: "+S.wheel[idx]; }
});
$("#openWheel").addEventListener("click",()=> $$("#nav button")[3].click());

function drawWheel(canvas, items){
  if(!canvas) return;
  const ctx = canvas.getContext("2d");
  const N = Math.max(1, items.length);
  const R = Math.min(canvas.width, canvas.height)/2;
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.save(); ctx.translate(canvas.width/2, canvas.height/2);
  for(let i=0;i<N;i++){
    const a0 = (i/N)*2*Math.PI, a1=((i+1)/N)*2*Math.PI;
    ctx.beginPath();
    ctx.moveTo(0,0);
    ctx.arc(0,0,R,a0,a1);
    ctx.closePath();
    ctx.fillStyle = `hsl(${(i*360/N)|0},70%,70%)`;
    ctx.fill();
    ctx.strokeStyle="#fff"; ctx.lineWidth=2; ctx.stroke();
    // Label
    ctx.save();
    ctx.rotate((a0+a1)/2);
    ctx.textAlign="right"; ctx.font="14px system-ui"; ctx.fillStyle="#0b1220";
    ctx.fillText(items[i]||"—", R-10, 4);
    ctx.restore();
  }
  // pointer
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(canvas.width/2,0);
  ctx.lineTo(canvas.width/2-10,20);
  ctx.lineTo(canvas.width/2+10,20);
  ctx.closePath();
  ctx.fillStyle="#0b1220"; ctx.fill();
}

function spinWheel(canvas){
  if(!canvas || S.wheel.length===0) return -1;
  const N=S.wheel.length;
  const idx = Math.floor(Math.random()*N);
  // simple spin animation using CSS transform
  canvas.style.transition="transform 1.2s cubic-bezier(.2,.8,.2,1)";
  const turns = 5 + Math.random()*2;
  const anglePer = 360/N;
  const angle = turns*360 - (idx*anglePer + anglePer/2);
  canvas.style.transform=`rotate(${angle}deg)`;
  setTimeout(()=>{ canvas.style.transition=""; canvas.style.transform=""; confetti(); },1300);
  return idx;
}

/* ---------- Streak Map ---------- */
function initStreakMap(n){
  return Array.from({length:n}, (_,i)=>({ day:i+1, done:false }));
}
function renderStreakMaps(){
  const maps = [$("#streakMap"), $("#streakMapFull")];
  maps.forEach(m=>{ if(!m) return; m.innerHTML=""; S.streakMap.forEach((t,i)=>{
    const d = document.createElement("div");
    d.className = "tile "+(t.done?"done":"");
    m.append(d);
  }); });
  // Stats
  const stats = $("#streakStats"); if(stats){
    const nDone = S.streakMap.filter(t=>t.done).length;
    stats.innerHTML = `<div class="row"><div>Days complete</div><div><strong>${nDone}/${S.streakMap.length}</strong></div></div>`;
  }
}
function markStreak(){
  // Allow marking next incomplete tile only
  const idx = S.streakMap.findIndex(t=>!t.done);
  if(idx===-1) return;
  S.streakMap[idx].done = true;
  S.player.streak++;
  addCoins(5);
  saveState(); renderStreakMaps(); uiHeader(); confetti();
}
$("#markStreak, #markStreakFull").forEach ? null : (function(){})(); // Safari
$("#markStreak").addEventListener("click", markStreak);
$("#markStreakFull").addEventListener("click", markStreak);
$("#openStreak").addEventListener("click",()=> $$("#nav button")[4].click());

/* ---------- Store ---------- */
function renderStore(){
  const list = $("#storeList"); list.innerHTML="";
  S.rewards.forEach(r=>{
    const div = el("div","item",`
      <div><strong>${escapeHTML(r.title)}</strong><div class="muted">Cost: ${r.cost} 🪙</div></div>
      <div>
        <button class="btn small coin" data-act="buy">Buy</button>
        <button class="btn small bad" data-act="del">Delete</button>
      </div>`);
    div.querySelector("[data-act='buy']").onclick=()=>{
      if(S.player.coins < r.cost){ alert("Not enough coins."); return; }
      S.player.coins -= r.cost;
      S.inventory.push({id:cid(), title:r.title, at: Date.now()});
      saveState(); renderStore(); uiHeader();
    };
    div.querySelector("[data-act='del']").onclick=()=>{
      if(confirm("Delete reward?")){ S.rewards=S.rewards.filter(x=>x.id!==r.id); saveState(); renderStore(); }
    };
    list.append(div);
  });
  const inv = $("#inventory"); inv.innerHTML="";
  if(S.inventory.length===0) inv.innerHTML = `<div class="row"><div class="muted">No items yet.</div></div>`;
  S.inventory.slice().reverse().forEach(it=>{
    const row = el("div","row",`<div>${escapeHTML(it.title)}</div><div class="muted">${new Date(it.at).toLocaleString()}</div>`);
    inv.append(row);
  });
}
$("#addReward").addEventListener("click",()=>{
  const title = prompt("Reward title (e.g., 1 episode):"); if(!title) return;
  const cost = +prompt("Coins cost:", 40); if(!isFinite(cost)) return;
  S.rewards.push({id:cid(), title, cost});
  saveState(); renderStore();
});

/* ---------- Settings ---------- */
$("#savePlayer").addEventListener("click",()=>{
  const v = $("#playerInput").value.trim(); if(!v) return;
  S.player.name = v; saveState(); uiHeader();
});
$("#exportJson").addEventListener("click",()=>{
  const data = JSON.stringify(S, null, 2);
  const blob = new Blob([data], {type:"application/json"});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href=url; a.download = "lifegame-backup-"+todayKey()+".json";
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
});
$("#importJson").addEventListener("click",()=>{
  const f = $("#importFile").files[0]; if(!f) return alert("Choose a JSON file first.");
  const reader = new FileReader();
  reader.onload = () => {
    try{
      const obj = JSON.parse(reader.result);
      S = Object.assign(structuredClone(defaultState), obj);
      saveState(); renderAll(); alert("Import successful.");
    }catch(e){ alert("Invalid JSON."); }
  };
  reader.readAsText(f);
});

/* ---------- Small Helpers ---------- */
function el(tag, cls, html){ const d=document.createElement(tag); d.className=cls||""; d.innerHTML=html||""; return d; }
function fmt(s){ const m=Math.floor(s/60), r=(s%60).toString().padStart(2,"0"); return `${m}:${r}`; }
function escapeHTML(s){ return s.replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

/* ---------- Confetti ---------- */
function confetti(){
  const canvas = $("#confetti"); const ctx = canvas.getContext("2d");
  const W = canvas.width = innerWidth, H = canvas.height = innerHeight;
  const N = 120, parts = [];
  for(let i=0;i<N;i++){
    parts.push({x:Math.random()*W, y:-20, r:3+Math.random()*5, v:2+Math.random()*3, a:Math.random()*360});
  }
  let t=0, maxT=120;
  function step(){
    ctx.clearRect(0,0,W,H);
    parts.forEach(p=>{
      p.y += p.v; p.x += Math.sin((p.y+p.a)/20)*1.2;
      ctx.beginPath(); ctx.arc(p.x,p.y,p.r,0,Math.PI*2);
      ctx.fillStyle=`hsl(${(p.a+p.y)%360},80%,60%)`; ctx.fill();
    });
    t++; if(t<maxT) requestAnimationFrame(step); else ctx.clearRect(0,0,W,H);
  }
  step();
}

/* ---------- Init ---------- */
$("#playerInput").value = S.player.name;
$("#openStreak").addEventListener("click",()=>{}); // placeholder
$("#openPomodoro").addEventListener("click",()=>{}); // placeholder
updateMini();

/* End of script */
