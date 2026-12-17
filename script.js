/* Super Platformer
   Original canvas platform game. jQuery handles UI, buttons and touch controls. */
$(function () {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const W = canvas.width, H = canvas.height;
  const $score = $("#score"), $coins = $("#coins"), $timer = $("#timer"), $level = $("#level");
  let state = "menu", score = 0, coinCount = 0, levelIndex = 0, timeLeft = 120;
  let lastTime = 0, timerAccumulator = 0, cameraX = 0, muted = false, audioCtx = null;
  let platforms = [], coins = [], enemies = [], decorations = [], particles = [];
  const keys = { left:false, right:false, jump:false };
  const hero = { x:70, y:350, w:34, h:44, vx:0, vy:0, grounded:false, invulnerable:0, facing:1 };
  const GRAVITY = 1650, MOVE = 285, JUMP = 625;

  const levels = [
    { length:2200, sky:"#78d9f5", hill:"#65c77a", ground:"#45ad58",
      platforms:[[0,470,580,70],[650,420,220,28],[930,365,180,28],[1170,430,250,28],[1510,385,210,28],[1810,445,390,28]],
      coinSpots:[[170,410],[260,410],[430,390],[720,360],[800,360],[1000,305],[1060,305],[1260,370],[1360,370],[1580,325],[1650,325],[1880,385],[1970,385]],
      enemySpots:[[380,430],[760,380],[1280,390],[1640,345],[1910,405]] },
    { length:2500, sky:"#8bd6ff", hill:"#72bb88", ground:"#389b64",
      platforms:[[0,470,430,70],[500,415,190,28],[760,350,190,28],[1030,420,220,28],[1330,365,190,28],[1600,420,220,28],[1900,350,190,28],[2200,445,300,55]],
      coinSpots:[[120,410],[220,410],[560,355],[640,355],[820,290],[900,290],[1100,360],[1190,360],[1380,305],[1470,305],[1680,360],[1770,360],[1960,290],[2050,290],[2320,390]],
      enemySpots:[[300,430],[590,375],[880,310],[1150,380],[1710,380],[2020,310],[2350,405]] },
    { length:2800, sky:"#91d7f7", hill:"#72b78b", ground:"#32935a",
      platforms:[[0,470,500,70],[570,410,190,28],[830,350,180,28],[1080,410,200,28],[1360,345,190,28],[1630,405,210,28],[1920,340,190,28],[2190,400,200,28],[2460,445,340,55]],
      coinSpots:[[140,410],[300,410],[640,350],[710,350],[890,290],[960,290],[1150,350],[1230,350],[1420,285],[1500,285],[1690,345],[1780,345],[1980,280],[2050,280],[2250,340],[2340,340],[2560,390],[2650,390]],
      enemySpots:[[350,430],[650,370],[930,310],[1170,370],[1720,365],[2000,300],[2300,360],[2600,405]] }
  ];

  function sound(freq, duration=0.12, type="square") {
    if (muted) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
      osc.type = type; osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.07, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
      osc.connect(gain); gain.connect(audioCtx.destination);
      osc.start(); osc.stop(audioCtx.currentTime + duration);
    } catch(e) {}
  }
  function updateHud() {
    $score.text(String(score).padStart(6,"0"));
    $coins.text(coinCount);
    $timer.text(Math.ceil(timeLeft)).toggleClass("warning", timeLeft < 20);
    $level.text((levelIndex+1)+" / "+levels.length);
  }
  function loadLevel(index) {
    const data = levels[index];
    platforms = data.platforms.map(p=>({x:p[0],y:p[1],w:p[2],h:p[3]}));
    coins = data.coinSpots.map(p=>({x:p[0],y:p[1],r:10,taken:false,bob:Math.random()*6}));
    enemies = data.enemySpots.map(p=>({x:p[0],y:p[1],w:32,h:30,vx:65,alive:true,min:p[0]-75,max:p[0]+75}));
    decorations = [];
    for(let x=35;x<data.length;x+=180+Math.random()*130) decorations.push({x,tree:Math.random()>.45,size:.7+Math.random()*.7});
    hero.x=70; hero.y=360; hero.vx=0; hero.vy=0; hero.grounded=false; cameraX=0;
    timeLeft=120; timerAccumulator=0; updateHud();
  }
  function startGame() {
    score=0; coinCount=0; levelIndex=0; loadLevel(0);
    state="playing"; $("#startScreen,#endScreen").addClass("hidden");
    lastTime=performance.now(); requestAnimationFrame(loop);
    sound(520,.16); setTimeout(()=>sound(720,.18),120);
  }
  function endGame(win, message) {
    state=win?"won":"over";
    $("#endEyebrow").text(win?"ADVENTURE COMPLETE":"GAME OVER");
    $("#endTitle").text(win?"YOU WIN!":"OH NO!");
    $("#endMessage").text(message);
    $("#finalScore").text(score);
    $("#endScreen").removeClass("hidden");
    if(win){ sound(660,.18); setTimeout(()=>sound(880,.25),150); }
    else sound(130,.35,"sawtooth");
  }
  function rects(a,b) { return a.x < b.x+b.w && a.x+a.w > b.x && a.y < b.y+b.h && a.y+a.h > b.y; }
  function addParticles(x,y,color,n=7) {
    for(let i=0;i<n;i++) particles.push({x,y,vx:(Math.random()-.5)*190,vy:-Math.random()*180,life:.5,color});
  }

  function update(dt) {
    if(state!=="playing") return;
    timerAccumulator+=dt;
    if(timerAccumulator>=1){ timeLeft-=Math.floor(timerAccumulator); timerAccumulator%=1; updateHud(); }
    if(timeLeft<=0){ endGame(false,"Time ran out! Give it another try."); return; }

    const direction=(keys.right?1:0)-(keys.left?1:0);
    hero.vx=direction*MOVE;
    if(direction) hero.facing=direction;
    if(keys.jump && hero.grounded){ hero.vy=-JUMP; hero.grounded=false; sound(380,.1); }
    keys.jump=false;
    const oldY=hero.y;
    hero.x+=hero.vx*dt;
    hero.x=Math.max(0,Math.min(levels[levelIndex].length-hero.w,hero.x));
    hero.vy+=GRAVITY*dt; hero.y+=hero.vy*dt;
    hero.grounded=false;

    // Land on platforms only while falling.
    if(hero.vy>=0){
      for(const p of platforms){
        if(hero.x+hero.w>p.x && hero.x<p.x+p.w && oldY+hero.h<=p.y+5 && hero.y+hero.h>=p.y){
          hero.y=p.y-hero.h; hero.vy=0; hero.grounded=true;
        }
      }
    }
    // Pipes are solid obstacles: stand on top or bump into their sides.
    for(let px=560;px<levels[levelIndex].length-180;px+=620){
      const pipe={x:px-7,y:397,w:76,h:73};
      if(rects(hero,pipe)){
        if(hero.vy>=0 && oldY+hero.h<=pipe.y+8){hero.y=pipe.y-hero.h;hero.vy=0;hero.grounded=true;}
        else if(hero.x+hero.w/2<pipe.x+pipe.w/2){hero.x=pipe.x-hero.w;}
        else {hero.x=pipe.x+pipe.w;}
      }
    }
    // Coins
    for(const c of coins){
      if(!c.taken && Math.abs((hero.x+hero.w/2)-c.x)<24 && Math.abs((hero.y+hero.h/2)-(c.y+Math.sin(performance.now()/180+c.bob)*4))<28){
        c.taken=true; coinCount++; score+=100; updateHud(); sound(900,.08); addParticles(c.x,c.y,"#ffe45c",5);
      }
    }
    // Enemies: stomp from above, otherwise lose points and bounce back.
    for(const e of enemies){
      if(!e.alive) continue;
      e.x+=e.vx*dt; if(e.x<e.min || e.x>e.max) e.vx*=-1;
      if(rects(hero,e)){
        if(hero.vy>80 && oldY+hero.h<=e.y+12){
          e.alive=false; hero.vy=-JUMP*.48; score+=200; updateHud(); sound(190,.12); addParticles(e.x+15,e.y,"#a45a35",9);
        } else if(hero.invulnerable<=0){
          hero.invulnerable=1.25; score=Math.max(0,score-100); hero.vx=hero.x<e.x?-220:220; hero.vy=-280;
          updateHud(); sound(120,.18,"sawtooth");
        }
      }
    }
    hero.invulnerable=Math.max(0,hero.invulnerable-dt);
    if(hero.y>H+100){ endGame(false,"You fell off the course. Try jumping across the gaps!"); return; }
    // Finish flag at the end of the course.
    if(hero.x>levels[levelIndex].length-105){
      score+=500; levelIndex++;
      if(levelIndex>=levels.length){ updateHud(); endGame(true,"You cleared all three levels. The kingdom is cheering for you!"); return; }
      loadLevel(levelIndex); sound(740,.2); return;
    }
    cameraX=Math.max(0,Math.min(levels[levelIndex].length-W,hero.x-W*.36));
    particles=particles.filter(p=>p.life>0);
    particles.forEach(p=>{p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=400*dt;p.life-=dt;});
  }

  function drawBackground() {
    const data=levels[levelIndex]||levels[0];
    const grad=ctx.createLinearGradient(0,0,0,H); grad.addColorStop(0,data.sky); grad.addColorStop(1,"#d7f6e8");
    ctx.fillStyle=grad; ctx.fillRect(0,0,W,H);
    // Sun
    ctx.fillStyle="#fff2a6"; ctx.beginPath();ctx.arc(800,85,42,0,Math.PI*2);ctx.fill();
    // distant mountains
    for(let i=-1;i<7;i++){
      const x=i*230-(cameraX*.18%230);
      ctx.fillStyle="#85c7a0";ctx.beginPath();ctx.moveTo(x,390);ctx.lineTo(x+115,170+(i%2)*35);ctx.lineTo(x+245,390);ctx.fill();
      ctx.fillStyle="#d8f4dc";ctx.beginPath();ctx.moveTo(x+80,238);ctx.lineTo(x+115,170+(i%2)*35);ctx.lineTo(x+150,238);ctx.fill();
    }
    // clouds
    for(let i=0;i<8;i++){
      const x=((i*190-cameraX*.35)%(W+180)+W+180)%(W+180)-70, y=65+(i%3)*58;
      ctx.fillStyle="#ffffffcc";ctx.beginPath();ctx.arc(x,y,19,0,7);ctx.arc(x+22,y-10,25,0,7);ctx.arc(x+48,y,18,0,7);ctx.fill();
    }
    for(const d of decorations){
      const x=d.x-cameraX*.78;if(x<-70||x>W+70)continue;
      if(d.tree){
        ctx.fillStyle="#8b5635";ctx.fillRect(x-7,355,14,70*d.size);
        ctx.fillStyle="#238b59";ctx.beginPath();ctx.arc(x,345,27*d.size,0,7);ctx.arc(x-18,358,19*d.size,0,7);ctx.arc(x+18,358,19*d.size,0,7);ctx.fill();
      } else {
        ctx.fillStyle="#f4a4a4";ctx.beginPath();ctx.arc(x,390,17*d.size,0,7);ctx.fill();
        ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(x-5,385,5,0,7);ctx.arc(x+6,385,5,0,7);ctx.fill();
      }
    }
  }
  function drawWorld() {
    ctx.save();ctx.translate(-cameraX,0);
    const length=levels[levelIndex].length;
    // ground segments
    for(const ground of platforms.filter(p=>p.y>=470)){
      ctx.fillStyle=levels[levelIndex].ground;ctx.fillRect(ground.x,ground.y,ground.w,100);
      ctx.fillStyle="#8ce06e";ctx.fillRect(ground.x,ground.y,ground.w,9);
      for(let x=ground.x;x<ground.x+ground.w;x+=42){ctx.fillStyle="#31894d";ctx.fillRect(x,ground.y+18,22,5);ctx.fillRect(x+20,ground.y+40,15,5);}
    }
    // platforms and brick tops
    for(const p of platforms){
      if(p.y>=470) continue;
      ctx.fillStyle="#b96b35";ctx.fillRect(p.x,p.y,p.w,p.h);
      ctx.fillStyle="#f6b65a";ctx.fillRect(p.x,p.y,p.w,7);
      for(let x=p.x+8;x<p.x+p.w-5;x+=35){ctx.strokeStyle="#8e4d2b";ctx.lineWidth=2;ctx.strokeRect(x,p.y+9,30,p.h-11);}
    }
    // pipes
    for(let x=560;x<length-180;x+=620){
      ctx.fillStyle="#159b52";ctx.fillRect(x,405,62,65);
      ctx.fillStyle="#2bc66a";ctx.fillRect(x-7,397,76,15);
      ctx.fillStyle="#08763f";ctx.fillRect(x+48,408,8,58);
    }
    // coins
    for(const c of coins) if(!c.taken){
      const y=c.y+Math.sin(performance.now()/180+c.bob)*4;
      ctx.fillStyle="#ffb82e";ctx.beginPath();ctx.ellipse(c.x,y,8,12,0,0,7);ctx.fill();
      ctx.strokeStyle="#fff18b";ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(c.x,y,3,8,0,0,7);ctx.stroke();
    }
    // enemies
    for(const e of enemies) if(e.alive){
      ctx.fillStyle="#9c5538";ctx.beginPath();ctx.roundRect(e.x,e.y+5,e.w,e.h-5,10);ctx.fill();
      ctx.fillStyle="#f7d5a0";ctx.fillRect(e.x+5,e.y+18,22,8);
      ctx.fillStyle="#fff";ctx.fillRect(e.x+7,e.y+9,6,8);ctx.fillRect(e.x+20,e.y+9,6,8);
      ctx.fillStyle="#222";ctx.fillRect(e.x+10,e.y+12,3,4);ctx.fillRect(e.x+22,e.y+12,3,4);
      ctx.fillStyle="#633";ctx.fillRect(e.x+4,e.y+28,9,4);ctx.fillRect(e.x+22,e.y+28,9,4);
    }
    // finish pole and flag
    ctx.fillStyle="#f4f4e8";ctx.fillRect(length-80,260,8,210);
    ctx.fillStyle="#ffcf42";ctx.beginPath();ctx.arc(length-76,252,9,0,7);ctx.fill();
    ctx.fillStyle="#ef4f54";ctx.beginPath();ctx.moveTo(length-72,270);ctx.lineTo(length-8,290);ctx.lineTo(length-72,310);ctx.fill();
    // hero: pixel-art adventurer
    if(!(hero.invulnerable>0 && Math.floor(performance.now()/90)%2===0)){
      ctx.save();ctx.translate(hero.x+hero.w/2,hero.y+hero.h/2);ctx.scale(hero.facing,1);
      ctx.fillStyle="#5b3828";ctx.fillRect(-13,13,11,9);ctx.fillRect(3,13,11,9);
      ctx.fillStyle="#2464bd";ctx.fillRect(-14,-2,28,20);
      ctx.fillStyle="#f3c18d";ctx.fillRect(-12,-18,24,18);
      ctx.fillStyle="#e34d3e";ctx.fillRect(-15,-25,30,8);ctx.fillRect(-10,-31,22,8);
      ctx.fillStyle="#4a2c24";ctx.fillRect(-11,-8,23,5);
      ctx.fillStyle="#fff";ctx.fillRect(3,-14,6,7);ctx.fillStyle="#222";ctx.fillRect(6,-12,3,4);
      ctx.fillStyle="#ffd45c";ctx.fillRect(-12,3,8,5);ctx.fillRect(4,3,8,5);
      ctx.restore();
    }
    for(const p of particles){ctx.globalAlpha=Math.max(0,p.life*2);ctx.fillStyle=p.color;ctx.fillRect(p.x,p.y,5,5);ctx.globalAlpha=1;}
    ctx.restore();
  }
  function draw() { drawBackground(); drawWorld(); }
  function loop(now) {
    if(state!=="playing") return;
    const dt=Math.min((now-lastTime)/1000,.033);lastTime=now;
    update(dt);draw();
    if(state==="playing") requestAnimationFrame(loop);
  }

  // Keyboard
  $(document).on("keydown",function(e){
    if(["ArrowLeft","ArrowRight","ArrowUp"," ","Spacebar"].includes(e.key)) e.preventDefault();
    if(e.key==="ArrowLeft"||e.key.toLowerCase()==="a") keys.left=true;
    if(e.key==="ArrowRight"||e.key.toLowerCase()==="d") keys.right=true;
    if(e.key===" "||e.key==="ArrowUp"||e.key.toLowerCase()==="w") { if(!keys.jump) keys.jump=true; }
  }).on("keyup",function(e){
    if(e.key==="ArrowLeft"||e.key.toLowerCase()==="a") keys.left=false;
    if(e.key==="ArrowRight"||e.key.toLowerCase()==="d") keys.right=false;
  });
  $(".control-btn").on("pointerdown",function(e){
    e.preventDefault();const c=$(this).data("control");
    if(c==="jump") keys.jump=true; else keys[c]=true;
    this.setPointerCapture?.(e.originalEvent.pointerId);
  }).on("pointerup pointercancel lostpointercapture",function(){
    const c=$(this).data("control");if(c!=="jump")keys[c]=false;
  });
  $("#startBtn,#restartBtn").on("click",startGame);
  $("#soundBtn").on("click",function(){muted=!muted;$(this).text(muted?"×":"♫").toggleClass("muted",muted);if(!muted)sound(620);});
  // Draw a preview behind the start screen.
  loadLevel(0); draw(); updateHud();
});