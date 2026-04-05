// app.js

// ══════════════════════════════════════
//  ONBOARDING CLICK HANDLERS (must be global)
// ══════════════════════════════════════
function toggleGenre(el) {
  el.classList.toggle('selected');
  el.style.background  = el.classList.contains('selected') ? 'rgba(201,169,110,.2)' : 'rgba(255,255,255,.04)';
  el.style.borderColor = el.classList.contains('selected') ? '#c9a96e' : 'rgba(255,255,255,.1)';
}

function selectStyle(el) {
  document.querySelectorAll('#style-grid .onboard-card').forEach(function(c){
    c.classList.remove('selected');
    c.style.background  = 'rgba(255,255,255,.04)';
    c.style.borderColor = 'rgba(255,255,255,.1)';
  });
  el.classList.add('selected');
  el.style.background  = 'rgba(201,169,110,.2)';
  el.style.borderColor = '#c9a96e';
}

function selectMode(el) {
  document.querySelectorAll('.mode-card').forEach(function(c){
    c.classList.remove('selected');
    c.style.background  = 'rgba(255,255,255,.04)';
    c.style.borderColor = 'rgba(255,255,255,.1)';
  });
  el.classList.add('selected');
  el.style.background  = 'rgba(201,169,110,.2)';
  el.style.borderColor = '#c9a96e';
}

function selectPlayMode(el) {
  // walk up to the actual card with data-playmode
  while (el && !el.dataset.playmode) el = el.parentElement;
  if (!el) return;
  document.querySelectorAll('[data-playmode]').forEach(function(c){
    c.classList.remove('selected');
    c.style.background  = 'rgba(255,255,255,.04)';
    c.style.borderColor = 'rgba(255,255,255,.1)';
  });
  el.classList.add('selected');
  el.style.background  = 'rgba(201,169,110,.2)';
  el.style.borderColor = '#c9a96e';
}

var onboardData = { genres:[], style:'', mode:'passive', playMode:'choice' };

function nextStep(step) {
  if (step === 2) {
    var sel = document.querySelectorAll('#genre-grid .onboard-card.selected');
    onboardData.genres = Array.from(sel).map(function(el){ return el.dataset.val; });
    if (!onboardData.genres.length) { alert('Pick at least one genre!'); return; }
  }
  if (step === 3) {
    var styleEl = document.querySelector('#style-grid .onboard-card.selected');
    if (!styleEl) { alert('Pick a language style!'); return; }
    onboardData.style = styleEl.dataset.val;
    var modeEl = document.querySelector('[data-mode].selected');
    onboardData.mode = modeEl ? modeEl.dataset.mode : 'passive';
    buildStep3();
  }
  document.querySelectorAll('.onboard-step').forEach(function(s){ s.style.display='none'; });
  document.getElementById('step-'+step).style.display = 'block';
}

function buildStep3() {
  var sum = document.getElementById('onboard-summary');
  sum.innerHTML = onboardData.genres.concat([onboardData.style.split(',')[0]]).map(function(t){
    return '<span class="onboard-tag">'+t+'</span>';
  }).join('');

  var suggestions = {
    'dark romance':    ['I am the rival of a dangerous mafia boss','I am a villain\'s forbidden obsession'],
    'anime':           ['I am Mikasa and Eren confesses his love to me','I am a new student at Konoha academy'],
    'action thriller': ['I am a spy who just discovered my partner is a traitor'],
    'fantasy':         ['I am a sorceress summoned to serve a dark king'],
    'marvel superhero':['I am a new Avenger meeting Tony Stark'],
    'mystery noir':    ['I am a detective investigating my own disappearance'],
    'horror':          ['I wake up in a house I do not recognize'],
    'comedy':          ['I am Joey Tribbiani recruited by Nick Fury'],
    'sci-fi':          ['I am the last human on a ship full of AIs'],
    'historical':      ['I am a lady in 1800s London with a dangerous secret']
  };
  var sugg = document.getElementById('onboard-suggestions');
  sugg.innerHTML = '';
  onboardData.genres.slice(0,2).forEach(function(g){
    (suggestions[g]||[]).slice(0,2).forEach(function(s){
      var pill = document.createElement('span');
      pill.className = 'pill';
      pill.textContent = s;
      pill.onclick = function(){ document.getElementById('prompt-input').value = s; };
      sugg.appendChild(pill);
    });
  });
}

// ══════════════════════════════════════
//  SPLASH
// ══════════════════════════════════════
var introAudio = null;
function playWelcomeIntro() {
  introAudio = new Audio('intro.mp3?v='+Date.now());
  introAudio.play().catch(function(){});
}
function stopIntro() {
  if (introAudio) { introAudio.pause(); introAudio.currentTime=0; introAudio=null; }
}

window.addEventListener('load', function(){
  var splash = document.getElementById('splash-screen');
  splash.addEventListener('click', function(){
    splash.style.opacity = '0';
    splash.style.transition = 'opacity 0.8s';
    setTimeout(function(){ splash.style.display='none'; }, 800);
    playWelcomeIntro();
    document.getElementById('onboarding-screen').style.display = 'flex';
  });
});

// ══════════════════════════════════════
//  AUDIO
// ══════════════════════════════════════
var currentAudio = null;
var muted        = false;

function stopCurrentAudio() {
  if (currentAudio) { currentAudio.pause(); currentAudio.currentTime=0; currentAudio=null; }
  if (window.speechSynthesis) window.speechSynthesis.cancel();
}

function speakOne(text, gender, emotion, style, onDone) {
  if (!text||!text.trim()||muted) { if(onDone) onDone(); return; }
  fetch('http://localhost:8001/speak', {
    method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify({text:text.trim(), gender:gender||'neutral', emotion:emotion||'calm', style:style||''})
  }).then(function(r){ return r.blob(); })
    .then(function(blob){
      var url=URL.createObjectURL(blob);
      var a=new Audio(url);
      currentAudio=a;
      a.onended=function(){ URL.revokeObjectURL(url); currentAudio=null; if(onDone) onDone(); };
      a.onerror=function(){ currentAudio=null; if(onDone) onDone(); };
      a.play().catch(function(){ if(onDone) onDone(); });
    }).catch(function(){
      if(window.speechSynthesis){
        var u=new SpeechSynthesisUtterance(text.trim());
        u.rate=0.88;
        u.onend=function(){ if(onDone) onDone(); };
        u.onerror=function(){ if(onDone) onDone(); };
        window.speechSynthesis.speak(u);
      } else { if(onDone) onDone(); }
    });
}

// ══════════════════════════════════════
//  STATE
// ══════════════════════════════════════
var state = { prompt:'', title:'', characters:[], history:[], currentScene:null, sceneIndex:0, historyOpen:false };
var playerGender = 'neutral';
var genderMap    = {};

var EMOTION_CONFIG = {
  romance:  {color:'#e8aac0',badge:'rgba(232,120,160,.15)',icon:'🌹'},
  happy:    {color:'#f7d96e',badge:'rgba(247,200,80,.15)', icon:'✨'},
  tension:  {color:'#9a8fa0',badge:'rgba(140,100,160,.15)',icon:'⚡'},
  danger:   {color:'#e05555',badge:'rgba(220,50,50,.15)',  icon:'🔴'},
  calm:     {color:'#7ecdc4',badge:'rgba(80,190,180,.15)', icon:'🌊'},
  adventure:{color:'#8bcf72',badge:'rgba(100,200,80,.15)',icon:'🗺'}
};
var EMOTION_BG = {
  romance:   'linear-gradient(135deg,#1a0010,#3d0030,#1a0010)',
  happy:     'linear-gradient(135deg,#1a1200,#3d3000,#1a1200)',
  tension:   'linear-gradient(135deg,#0d001a,#1a0035,#0d001a)',
  danger:    'linear-gradient(135deg,#1a0000,#3d0000,#1a0000)',
  calm:      'linear-gradient(135deg,#001a1a,#00353d,#001a1a)',
  adventure: 'linear-gradient(135deg,#001a00,#003d10,#001a00)'
};

// ══════════════════════════════════════
//  HELPERS
// ══════════════════════════════════════
function setPrompt(t){ var e=document.getElementById('prompt-input'); if(e){e.value=t;e.focus();} }
function escQ(s){ return s.replace(/'/g,"\\'").replace(/"/g,'&quot;'); }
function clean(s){ return (s||'').replace(/\*\*(.*?)\*\*/g,'$1').replace(/\*(.*?)\*/g,'$1').trim(); }

function buildGenderMap(chars) {
  var map={};
  var fN=['emma','sophia','olivia','ava','mia','luna','aria','zoe','lily','sarah','emily','ella',
    'chloe','grace','maya','natasha','scarlett','aurora','diana','violet','rose','mikasa','hinata',
    'sakura','nezuko','rem','erza','nami','robin','lucy','alice','elena','bella','katarina','sofia'];
  var mN=['james','john','robert','michael','william','david','richard','thomas','liam','noah',
    'ethan','mason','logan','lucas','oliver','victor','marcus','leo','max','alex','ryan','sam',
    'jake','adam','luke','eren','levi','naruto','sasuke','goku','luffy','zoro','kakashi','tony',
    'alessandro','marco','viktor','joey','walter','luca','kaito'];
  (chars||[]).forEach(function(c){
    var f=(c.name||'').split(' ')[0].toLowerCase();
    if(c.gender==='female'||fN.indexOf(f)!==-1) map[c.name]='female';
    else if(c.gender==='male'||mN.indexOf(f)!==-1) map[c.name]='male';
    else map[c.name]='neutral';
  });
  return map;
}

function detectPlayerGender(chars) {
  var you=(chars||[]).find(function(c){return c.name==='You';});
  if(you&&you.gender==='female') return 'female';
  if(you&&you.gender==='male')   return 'male';
  var p=(state.prompt||'').toLowerCase();
  if(/i am mikasa|i am a girl|i am a woman|female/.test(p)) return 'female';
  if(/i am a guy|i am a man|\bmale\b/.test(p)) return 'male';
  return 'neutral';
}

// ══════════════════════════════════════
//  RENDER
// ══════════════════════════════════════
function showLoading() {
  document.getElementById('scene-text').innerHTML='<p class="scene-narration" style="color:var(--muted)">Weaving your story...</p>';
  document.getElementById('emotion-badge').style.display='none';
  document.getElementById('choices-area').innerHTML='<div class="loading"><div class="spinner"></div>Generating...</div>';
  document.getElementById('dice-area').style.display='none';
  var ciw=document.getElementById('custom-input-wrap');
  if(ciw) ciw.style.display='none';
}

function disableChoices(d) {
  document.querySelectorAll('.choice-btn').forEach(function(b){b.disabled=d;});
  var db=document.querySelector('.btn-dice');
  if(db) db.disabled=d;
}

function showChoices(choices) {
  var nums=['I','II','III'];
  var playMode=onboardData.playMode||'choice';
  document.getElementById('dice-area').style.display='none';
  var ciw=document.getElementById('custom-input-wrap');
  if(ciw) ciw.style.display='none';

  if(playMode==='dice'){
    document.getElementById('choices-area').innerHTML=choices.map(function(c,i){
      return '<div class="choice-display"><span class="choice-num">'+(nums[i]||i+1)+'.</span>'+c+'</div>';
    }).join('');
    document.getElementById('dice-area').style.display='block';
    window._currentChoices=choices;
  } else if(playMode==='custom'){
    document.getElementById('choices-area').innerHTML=choices.map(function(c,i){
      return '<button class="choice-btn" onclick="makeChoice(\''+escQ(c)+'\')">'
        +'<span class="choice-num">'+(nums[i]||i+1)+'.</span>'+c+'</button>';
    }).join('');
    if(ciw) ciw.style.display='flex';
  } else {
    document.getElementById('choices-area').innerHTML=choices.map(function(c,i){
      return '<button class="choice-btn" onclick="makeChoice(\''+escQ(c)+'\')">'
        +'<span class="choice-num">'+(nums[i]||i+1)+'.</span>'+c+'</button>';
    }).join('');
  }
}

function rollDice() {
  var choices=window._currentChoices||[];
  if(!choices.length) return;
  var btn=document.querySelector('.btn-dice');
  var faces=['⚀','⚁','⚂','⚃','⚄','⚅'];
  var spins=0;
  btn.disabled=true;
  var spin=setInterval(function(){
    btn.textContent=faces[Math.floor(Math.random()*6)]+' Rolling...';
    spins++;
    if(spins>10){
      clearInterval(spin);
      var roll=Math.floor(Math.random()*choices.length);
      btn.textContent=faces[roll]+' '+choices[roll];
      setTimeout(function(){ makeChoice(choices[roll]); },800);
    }
  },80);
}

function renderScene(data) {
  var emotion=data.emotion||'calm';
  var cfg=EMOTION_CONFIG[emotion]||EMOTION_CONFIG.calm;
  if(data.title&&!state.title){ state.title=data.title; document.getElementById('story-title').textContent=data.title; }
  var badge=document.getElementById('emotion-badge');
  badge.style.cssText='display:inline-flex;color:'+cfg.color+';border-color:'+cfg.color+';background:'+cfg.badge;
  badge.textContent=cfg.icon+' '+emotion.toUpperCase();
  if(data.characters&&data.characters.length){ genderMap=buildGenderMap(data.characters); playerGender=detectPlayerGender(data.characters); }
  document.getElementById('scene-bg').style.background=EMOTION_BG[emotion]||EMOTION_BG.calm;
  updateBG(emotion);
  if(emotion==='danger') triggerGlitch();

  var scenes=data.scenes||[];
  var choices=(data.choices||[]).map(clean).filter(Boolean);
  var wrap=document.getElementById('scene-text');
  wrap.innerHTML='';
  stopCurrentAudio();

  var speechItems=[];
  scenes.forEach(function(part){
    var text=clean(part.text||'');
    if(!text) return;
    var isNar=part.type==='narration';
    var charName=part.character||'';
    var gender,style;
    if(onboardData.mode==='passive'){ gender='narrator_passive'; style='narrator_passive'; }
    else {
      if(isNar){ gender='narrator'; style='narrator_active'; }
      else {
        speechItems.push({text:charName, gender:'narrator', emotion:emotion, style:'narrator_active'});
        gender=genderMap[charName]||'neutral';
        var co=(data.characters||[]).find(function(c){return c.name===charName;});
        style=co?(co.style||''):'';
      }
    }
    var el;
    if(isNar||onboardData.mode==='passive'){
      el=document.createElement('p'); el.className='scene-narration'; el.textContent=text;
    } else {
      el=document.createElement('div'); el.className='scene-dialogue';
      var nm=document.createElement('span'); nm.className='dialogue-char-name'; nm.textContent=charName+':';
      var ln=document.createElement('span'); ln.className='dialogue-char-line'; ln.textContent=' '+text;
      el.appendChild(nm); el.appendChild(ln);
    }
    wrap.appendChild(el);
    speechItems.push({text:text, gender:gender, emotion:emotion, style:style});
  });

  showChoices(choices);

  // prefetch all audio then play sequentially
  var blobs=new Array(speechItems.length).fill(null);
  speechItems.forEach(function(item,i){
    if(muted){ blobs[i]='err'; return; }
    fetch('http://localhost:8001/speak',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({text:item.text,gender:item.gender,emotion:item.emotion,style:item.style})
    }).then(function(r){return r.blob();}).then(function(b){blobs[i]=b;}).catch(function(){blobs[i]='err';});
  });

  function tryPlay(i){
    if(i>=speechItems.length) return;
    if(blobs[i]===null){ setTimeout(function(){tryPlay(i);},20); return; }
    if(blobs[i]==='err'){ tryPlay(i+1); return; }
    var url=URL.createObjectURL(blobs[i]);
    var a=new Audio(url);
    currentAudio=a;
    a.onended=function(){URL.revokeObjectURL(url);currentAudio=null;tryPlay(i+1);};
    a.onerror=function(){currentAudio=null;tryPlay(i+1);};
    a.play().catch(function(){tryPlay(i+1);});
  }
  tryPlay(0);
}

function showError(msg){
  document.getElementById('scene-text').innerHTML='<p class="scene-narration" style="color:var(--danger)">⚠ '+msg+'</p>';
  document.getElementById('choices-area').innerHTML='';
}

// ══════════════════════════════════════
//  CONTROLS
// ══════════════════════════════════════
function toggleMute(){
  muted=!muted;
  document.getElementById('mute-btn').textContent=muted?'🔇 Muted':'🔊 Voice';
  if(muted) stopCurrentAudio();
}

function toggleHistory(){
  state.historyOpen=!state.historyOpen;
  var panel=document.getElementById('history-panel');
  var btn=document.getElementById('history-btn');
  if(state.historyOpen){renderHistoryPanel();panel.classList.add('open');btn.classList.add('active');}
  else{panel.classList.remove('open');btn.classList.remove('active');}
}

function renderHistoryPanel(){
  var list=document.getElementById('history-list');
  if(!state.history.length){list.innerHTML='<p style="color:var(--muted);font-style:italic">No history yet.</p>';return;}
  list.innerHTML=state.history.map(function(h,i){
    return '<div class="history-item"><div class="history-num">Scene '+(i+1)+' — <span style="color:var(--accent)">'+(h.emotion||'')+'</span></div>'
      +'<div class="history-scene">'+(h.scene||'')+'</div>'
      +(h.chosen?'<div class="chosen">▶ You: "'+h.chosen+'"</div>':'')+'</div>';
  }).join('');
}

function makeCustomChoice(){
  var input=document.getElementById('custom-input');
  var val=(input.value||'').trim();
  if(!val) return;
  input.value='';
  makeChoice(val.replace(/["""'']/g,"'").replace(/[^\x20-\x7E]/g,''));
}

// ══════════════════════════════════════
//  STORY
// ══════════════════════════════════════
async function startStory(){
  var prompt=document.getElementById('prompt-input').value.trim();
  if(!prompt){document.getElementById('prompt-input').focus();return;}
  var playModeEl=document.querySelector('[data-playmode].selected');
  onboardData.playMode=playModeEl?playModeEl.dataset.playmode:'choice';
  var enriched=prompt;
  if(onboardData.genres.length) enriched+='. Genre: '+onboardData.genres.join(', ')+'.';
  if(onboardData.style) enriched+='. Language style: '+onboardData.style+'.';
  if(onboardData.mode) enriched+='. '+onboardData.mode.toUpperCase()+' MODE.';
  state.prompt=enriched;
  stopIntro();
  var btn=document.getElementById('start-btn');
  btn.disabled=true;
  document.getElementById('onboarding-screen').style.display='none';
  document.getElementById('story-screen').classList.add('active');
  showLoading(); updateBG('calm');
  try{
    var raw=await callAI(buildFirstMessage(enriched));
    var data=parseSceneJSON(raw);
    state.currentScene=data; state.characters=data.characters||[]; state.sceneIndex=1;
    renderScene(data);
  }catch(e){showError(e.message);}
  btn.disabled=false;
}

async function makeChoice(choice){
  if(!state.currentScene) return;
  disableChoices(true);
  stopCurrentAudio();
  var sceneText=(state.currentScene.scenes||[]).filter(function(s){return s.type==='narration';}).map(function(s){return s.text;}).join(' ');
  state.history.push({scene:sceneText,emotion:state.currentScene.emotion||'calm',chosen:choice});
  if(state.historyOpen) renderHistoryPanel();
  showLoading();
  try{
    var raw=await callAI(buildNextMessage(state.history,state.characters,choice,state.prompt));
    var data=parseSceneJSON(raw);
    if(data.characters&&data.characters.length){
      var names={};state.characters.forEach(function(c){names[c.name]=true;});
      var merged=state.characters.slice();
      data.characters.forEach(function(c){if(!names[c.name])merged.push(c);});
      state.characters=merged.length>6?state.characters:merged;
    }
    state.currentScene=data; state.sceneIndex++;
    setTimeout(function(){renderScene(data);},1000);
  }catch(e){showError(e.message+' — try again.');disableChoices(false);}
}

function resetStory(){
  stopCurrentAudio();
  state.prompt='';state.title='';state.characters=[];state.history=[];
  state.currentScene=null;state.sceneIndex=0;state.historyOpen=false;
  playerGender='neutral';genderMap={};
  onboardData={genres:[],style:'',mode:'passive',playMode:'choice'};
  window._currentChoices=[];
  document.getElementById('story-screen').classList.remove('active');
  document.getElementById('onboarding-screen').style.display='flex';
  document.querySelectorAll('.onboard-step').forEach(function(s){s.style.display='none';});
  document.getElementById('step-1').style.display='block';
  document.querySelectorAll('.onboard-card').forEach(function(c){
    c.classList.remove('selected');
    c.style.background='rgba(255,255,255,.04)';
    c.style.borderColor='rgba(255,255,255,.1)';
  });
  document.getElementById('story-title').textContent='';
  document.getElementById('scene-bg').style.background='';
  document.getElementById('history-panel').classList.remove('open');
  document.getElementById('history-btn').classList.remove('active');
  updateBG('calm');
}

window.addEventListener('beforeunload',function(){stopCurrentAudio();stopIntro();});
window.addEventListener('load',function(){
  var inp=document.getElementById('custom-input');
  if(inp) inp.addEventListener('keydown',function(e){if(e.key==='Enter')makeCustomChoice();});
});