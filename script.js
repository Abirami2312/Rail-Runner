const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const scoreEl = document.getElementById('score');
const levelEl = document.getElementById('level');
const speedEl = document.getElementById('speed');
const progressEl = document.getElementById('progress');
const healthEl = document.getElementById('health');
const timerEl = document.getElementById('timer');
const finalScoreEl = document.getElementById('finalScore');
const finalCoinsEl = document.getElementById('finalCoins');
const completeScoreEl = document.getElementById('completeScore');
const completeCoinsEl = document.getElementById('completeCoins');
const completeTitleEl = document.getElementById('completeTitle');
const startScreen = document.getElementById('startScreen');
const pauseScreen = document.getElementById('pauseScreen');
const gameOverScreen = document.getElementById('gameOverScreen');
const levelCompleteScreen = document.getElementById('levelCompleteScreen');
const startBtn = document.getElementById('startBtn');
const trainingBtn = document.getElementById('trainingBtn');
const resumeBtn = document.getElementById('resumeBtn');
const pauseRestartBtn = document.getElementById('pauseRestartBtn');
const pauseMenuBtn = document.getElementById('pauseMenuBtn');
const restartBtn = document.getElementById('restartBtn');
const gameOverMenuBtn = document.getElementById('gameOverMenuBtn');
const nextRunBtn = document.getElementById('nextRunBtn');
const victoryMenuBtn = document.getElementById('victoryMenuBtn');

let LANES = [200, 400];
const PLAYER_Y = 670;
let wallWidth = 72;
let currentLevel = 1;

let animationId = null;
let lastTime = 0;
let isRunning = false;
let isPaused = false;
let isTrainingMode = false;

let score = 0;
let coins = 0;
let health = 3;
let invulnTimer = 0;
let timeLeft = 0;
let highScore = Number(localStorage.getItem('railRunnerHighScore') || 0);

let speed = 340;
let trackOffset = 0;
let spawnTimer = 0;
let coinTimer = 0;
let animTime = 0;
let wheelAngle = 0;
let dangerDetected = false;
let shakeTimer = 0;
let damageFlash = 0;
let checkpoint = null;
let sparks = [];
let transitionBanner = null;

// Web Audio API engine & sound effects
let audioCtx = null;
let engineOsc = null;
let engineGain = null;

function initAudio() {
  if (!audioCtx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) audioCtx = new AudioCtx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
}

function startEngineSound() {
  initAudio();
  if (!audioCtx || engineOsc) return;
  engineOsc = audioCtx.createOscillator();
  engineGain = audioCtx.createGain();
  engineOsc.type = 'sawtooth';
  engineOsc.frequency.value = 55;
  engineGain.gain.value = 0.03;
  engineOsc.connect(engineGain);
  engineGain.connect(audioCtx.destination);
  engineOsc.start();
}

function stopEngineSound() {
  if (engineOsc) {
    try {
      engineOsc.stop();
      engineOsc.disconnect();
    } catch (_) {}
    engineOsc = null;
    engineGain = null;
  }
}

function playSfx(freq, duration, type = 'square', volume = 0.06) {
  if (!audioCtx) return;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
  gain.gain.setValueAtTime(volume, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}

function spawnSparks(x, y, color = '#fbbf24') {
  for (let i = 0; i < 14; i++) {
    const angle = Math.random() * Math.PI * 2;
    const spd = 80 + Math.random() * 180;
    sparks.push({
      x,
      y,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd,
      life: 0.35 + Math.random() * 0.2,
      maxLife: 0.55,
      color
    });
  }
}

const player = {
  lane: 0,
  x: LANES[0],
  y: PLAYER_Y,
  width: 42,
  height: 54,
  jumpZ: 0,
  jumpVel: 0,
  isJumping: false
};

let obstacles = [];
let pickups = [];
let trackDamages = [];
let damageTimer = 0.8;

function resetGame() {
  score = 0;
  coins = 0;
  health = 3;
  invulnTimer = 0;
  speed = 340;
  trackOffset = 0;
  spawnTimer = 0.6;
  coinTimer = 0.4;
  damageTimer = 0.8;
  obstacles = [];
  pickups = [];
  trackDamages = [];
  dangerDetected = false;
  shakeTimer = 0;
  damageFlash = 0;
  sparks = [];
  checkpoint = isTrainingMode ? null : { y: -2600 };

  player.lane = 0;
  player.x = LANES[0];
  player.jumpZ = 0;
  player.jumpVel = 0;
  player.isJumping = false;

  scoreEl.textContent = '0';
  healthEl.textContent = '3';
  speedEl.textContent = String(Math.round(speed));
  progressEl.textContent = isTrainingMode ? '--' : '0%';
}

function startGame(level = 1) {
  isTrainingMode = false;
  currentLevel = level;
  if (currentLevel === 2) {
    // Level 2: narrower navigation areas and more damaged sections
    LANES = [225, 375];
    wallWidth = 122;
  } else {
    LANES = [200, 400];
    wallWidth = 72;
  }
  resetGame();
  if (currentLevel === 2) {
    speed = 390;
    damageTimer = 0.45;
    timeLeft = 25;
    timerEl.textContent = '25s';
  } else {
    timeLeft = 0;
    timerEl.textContent = '--';
  }
  levelEl.textContent = String(currentLevel);
  speedEl.textContent = String(Math.round(speed));
  transitionBanner = { text: `LEVEL ${currentLevel}`, timer: 1.5 };
  startEngineSound();
  isRunning = true;
  isPaused = false;
  startScreen.classList.add('hidden');
  pauseScreen.classList.add('hidden');
  gameOverScreen.classList.add('hidden');
  levelCompleteScreen.classList.add('hidden');
  lastTime = performance.now();
  animationId = requestAnimationFrame(gameLoop);
}

function startTraining() {
  isTrainingMode = true;
  currentLevel = 1;
  LANES = [200, 400];
  wallWidth = 72;
  timeLeft = 0;
  timerEl.textContent = '--';
  levelEl.textContent = 'TRN';
  speedEl.textContent = '240';
  progressEl.textContent = '--';
  transitionBanner = { text: 'TRAINING MODE', timer: 1.5 };
  startEngineSound();
  resetGame();
  speed = 240;
  // Pre-place a few spaced-out damaged track sections for practice (no time limit)
  trackDamages = [
    { lane: 0, x: LANES[0], y: 180, height: 84, type: 'missing_sleepers' },
    { lane: 1, x: LANES[1], y: -80, height: 84, type: 'broken_rail' },
    { lane: 0, x: LANES[0], y: -360, height: 84, type: 'damaged_section' }
  ];
  isRunning = true;
  isPaused = false;
  startScreen.classList.add('hidden');
  pauseScreen.classList.add('hidden');
  gameOverScreen.classList.add('hidden');
  levelCompleteScreen.classList.add('hidden');
  lastTime = performance.now();
  animationId = requestAnimationFrame(gameLoop);
}

function pauseGame() {
  if (!isRunning || isPaused) return;
  isPaused = true;
  stopEngineSound();
  if (animationId) cancelAnimationFrame(animationId);
  pauseScreen.classList.remove('hidden');
}

function resumeGame() {
  if (!isRunning || !isPaused) return;
  isPaused = false;
  startEngineSound();
  pauseScreen.classList.add('hidden');
  lastTime = performance.now();
  animationId = requestAnimationFrame(gameLoop);
}

function goToMainMenu() {
  isRunning = false;
  isPaused = false;
  stopEngineSound();
  if (animationId) cancelAnimationFrame(animationId);
  currentLevel = 1;
  LANES = [200, 400];
  wallWidth = 72;
  resetGame();
  pauseScreen.classList.add('hidden');
  gameOverScreen.classList.add('hidden');
  levelCompleteScreen.classList.add('hidden');
  startScreen.classList.remove('hidden');
  draw();
}

function completeLevel() {
  isRunning = false;
  stopEngineSound();
  playSfx(660, 0.25, 'triangle', 0.08);
  if (animationId) cancelAnimationFrame(animationId);

  const finalScore = Math.floor(score);
  if (finalScore > highScore) {
    highScore = finalScore;
    localStorage.setItem('railRunnerHighScore', String(highScore));
  }

  completeScoreEl.textContent = finalScore;
  completeCoinsEl.textContent = coins;
  if (currentLevel === 1) {
    completeTitleEl.textContent = 'LEVEL 1 COMPLETE!';
    nextRunBtn.textContent = 'NEXT LEVEL (LEVEL 2)';
  } else {
    completeTitleEl.textContent = 'LEVEL 2 COMPLETE!';
    nextRunBtn.textContent = 'PLAY AGAIN';
  }
  levelCompleteScreen.classList.remove('hidden');
}

function takeDamage() {
  if (invulnTimer > 0) return;
  health -= 1;
  healthEl.textContent = String(Math.max(0, health));
  shakeTimer = 0.35;
  damageFlash = 0.35;
  invulnTimer = 1.0;
  spawnSparks(player.x, player.y, '#ef4444');
  playSfx(140, 0.22, 'sawtooth', 0.09);
  if (health <= 0) {
    endGame();
  }
}

function endGame() {
  isRunning = false;
  stopEngineSound();
  if (animationId) cancelAnimationFrame(animationId);

  const finalScore = Math.floor(score);
  if (finalScore > highScore) {
    highScore = finalScore;
    localStorage.setItem('railRunnerHighScore', String(highScore));
  }

  finalScoreEl.textContent = finalScore;
  finalCoinsEl.textContent = coins;
  gameOverScreen.classList.remove('hidden');
}

function moveLane(dir) {
  if (!isRunning || isPaused) return;
  const next = Math.max(0, Math.min(1, player.lane + dir));
  player.lane = next;
}

function jump() {
  if (!isRunning || isPaused || player.isJumping) return;
  player.isJumping = true;
  player.jumpVel = 520;
  playSfx(360, 0.12, 'sine', 0.06);
}

const keys = {};

document.addEventListener('keydown', (e) => {
  keys[e.key] = true;

  if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
    if (isRunning) {
      if (isPaused) resumeGame();
      else pauseGame();
    }
    return;
  }

  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
    moveLane(-1);
  } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
    moveLane(1);
  } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    e.preventDefault();
  } else if (e.key === ' ') {
    e.preventDefault();
    if (!isRunning && !startScreen.classList.contains('hidden')) {
      startGame();
    } else {
      jump();
    }
  }
});

document.addEventListener('keyup', (e) => {
  keys[e.key] = false;
});

startBtn.addEventListener('click', () => startGame(1));
trainingBtn.addEventListener('click', startTraining);
resumeBtn.addEventListener('click', resumeGame);
pauseRestartBtn.addEventListener('click', () => (isTrainingMode ? startTraining() : startGame(currentLevel)));
pauseMenuBtn.addEventListener('click', goToMainMenu);
restartBtn.addEventListener('click', () => (isTrainingMode ? startTraining() : startGame(currentLevel)));
gameOverMenuBtn.addEventListener('click', goToMainMenu);
nextRunBtn.addEventListener('click', () => startGame(currentLevel === 1 ? 2 : 1));
victoryMenuBtn.addEventListener('click', goToMainMenu);

function spawnObstacle() {
  const lane = Math.floor(Math.random() * 2);
  const isLowBarrier = Math.random() < 0.35;
  const isMoving = Math.random() < 0.45;
  obstacles.push({
    lane,
    x: LANES[lane],
    y: -120,
    width: isLowBarrier ? 64 : 74,
    height: isLowBarrier ? 34 : 110,
    jumpable: isLowBarrier,
    moving: isMoving,
    moveDir: lane === 0 ? 1 : -1,
    moveSpeed: isMoving ? (currentLevel === 2 ? 120 : 90) : 0,
    color: isLowBarrier ? '#f59e0b' : '#ef4444'
  });
}

function spawnCoin() {
  const lane = Math.floor(Math.random() * 2);
  pickups.push({
    lane,
    x: LANES[lane],
    y: -40,
    radius: 14
  });
}

function spawnTrackDamage() {
  const lane = Math.floor(Math.random() * 2);
  const types = ['broken_rail', 'missing_sleepers', 'damaged_section'];
  const type = types[Math.floor(Math.random() * types.length)];
  trackDamages.push({
    lane,
    x: LANES[lane],
    y: -100,
    height: 84,
    type
  });
}

function update(dt) {
  if (!isTrainingMode) {
    speed += dt * 10;
  }
  score += dt * 25;
  scoreEl.textContent = Math.floor(score);
  speedEl.textContent = String(Math.round(speed));

  if (checkpoint) {
    const pct = Math.max(0, Math.min(100, Math.round(((checkpoint.y + 2600) / (player.y + 2600)) * 100)));
    progressEl.textContent = `${pct}%`;
  }

  trackOffset = (trackOffset + speed * dt) % 48;
  animTime += dt;
  wheelAngle += (speed * dt) * 0.08;
  if (engineOsc) {
    engineOsc.frequency.value = 45 + (speed / 400) * 35;
  }
  if (damageFlash > 0) damageFlash = Math.max(0, damageFlash - dt);
  if (transitionBanner) {
    transitionBanner.timer -= dt;
    if (transitionBanner.timer <= 0) transitionBanner = null;
  }
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i];
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.life -= dt;
    if (s.life <= 0) sparks.splice(i, 1);
  }

  // Level 2 countdown timer
  if (!isTrainingMode && currentLevel === 2) {
    timeLeft -= dt;
    timerEl.textContent = `${Math.ceil(Math.max(0, timeLeft))}s`;
    if (timeLeft <= 0) {
      endGame();
      return;
    }
  }
  if (checkpoint) {
    checkpoint.y += speed * dt;
    if (checkpoint.y >= player.y) {
      completeLevel();
      return;
    }
  }

  // Smooth horizontal lane transition, clamped to the two railway tracks
  const targetX = LANES[player.lane];
  player.x += (targetX - player.x) * Math.min(1, dt * 16);
  player.x = Math.max(LANES[0], Math.min(LANES[LANES.length - 1], player.x));

  // Forward / backward position adjustment, clamped to the playable game area
  const moveSpeed = 280;
  const minY = 110;
  const maxY = canvas.height - 40;
  if (keys['ArrowUp'] || keys['w'] || keys['W']) {
    player.y = Math.max(minY, player.y - moveSpeed * dt);
  }
  if (keys['ArrowDown'] || keys['s'] || keys['S']) {
    player.y = Math.min(maxY, player.y + moveSpeed * dt);
  }

  // Jump physics
  if (player.isJumping) {
    player.jumpZ += player.jumpVel * dt;
    player.jumpVel -= 1450 * dt;
    if (player.jumpZ <= 0) {
      player.jumpZ = 0;
      player.jumpVel = 0;
      player.isJumping = false;
    }
  }

  // Spawners (training mode only loops a few damaged track sections, no obstacles or time limit)
  if (!isTrainingMode) {
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnObstacle();
      spawnTimer = Math.max(0.55, 1.35 - (speed - 340) / 800);
    }

    coinTimer -= dt;
    if (coinTimer <= 0) {
      spawnCoin();
      coinTimer = 0.6 + Math.random() * 0.6;
    }

    damageTimer -= dt;
    if (damageTimer <= 0) {
      spawnTrackDamage();
      damageTimer = currentLevel === 2
        ? 0.45 + Math.random() * 0.55
        : 0.9 + Math.random() * 1.1;
    }
  }

  dangerDetected = false;
  if (shakeTimer > 0) shakeTimer = Math.max(0, shakeTimer - dt);
  if (invulnTimer > 0) invulnTimer = Math.max(0, invulnTimer - dt);

  for (let i = trackDamages.length - 1; i >= 0; i--) {
    const dmg = trackDamages[i];
    dmg.y += speed * dt;

    const sameLane = Math.abs(player.x - dmg.x) < 35;
    // Detect dangerous area ahead on the current track
    if (sameLane && dmg.y < player.y && player.y - dmg.y < 200) {
      dangerDetected = true;
    }

    // Vehicle interaction with damaged track sections
    const onDamage = sameLane && Math.abs(player.y - dmg.y) < dmg.height * 0.42;
    if (onDamage && player.jumpZ <= 12) {
      if (dmg.type === 'missing_sleepers') {
        shakeTimer = 0.25;
        speed = Math.max(260, speed - 40 * dt);
      } else if (dmg.type === 'broken_rail' || dmg.type === 'damaged_section') {
        takeDamage();
        if (!isRunning) return;
      }
    }

    if (dmg.y > canvas.height + 120) {
      if (isTrainingMode) {
        // Recycle the training damaged section back to the top
        dmg.y = -180;
      } else {
        trackDamages.splice(i, 1);
      }
    }
  }

  // Update obstacles & check collisions
  for (let i = obstacles.length - 1; i >= 0; i--) {
    const obs = obstacles[i];
    obs.y += speed * dt;

    if (obs.moving) {
      obs.x += obs.moveDir * obs.moveSpeed * dt;
      if (obs.x >= LANES[1]) {
        obs.x = LANES[1];
        obs.moveDir = -1;
      } else if (obs.x <= LANES[0]) {
        obs.x = LANES[0];
        obs.moveDir = 1;
      }
    }

    const hitX = Math.abs(player.x - obs.x) < (player.width + obs.width) * 0.42;
    const hitY = Math.abs(player.y - obs.y) < (player.height + obs.height) * 0.42;

    if (hitX && hitY) {
      if (!(obs.jumpable && player.jumpZ > 28)) {
        takeDamage();
        if (!isRunning) return;
      }
    }

    if (obs.y > canvas.height + 120) {
      obstacles.splice(i, 1);
    }
  }

  // Update coins
  for (let i = pickups.length - 1; i >= 0; i--) {
    const coin = pickups[i];
    coin.y += speed * dt;

    const hitX = Math.abs(player.x - coin.x) < player.width * 0.5 + coin.radius;
    const hitY = Math.abs(player.y - coin.y) < player.height * 0.5 + coin.radius;

    if (hitX && hitY) {
      coins += 1;
      score += 50;
      playSfx(880, 0.09, 'sine', 0.05);
      pickups.splice(i, 1);
      continue;
    }

    if (coin.y > canvas.height + 40) {
      pickups.splice(i, 1);
    }
  }
}

function drawTracks() {
  // Industrial concrete/asphalt base
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Side industrial walls / warehouse platforms
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, wallWidth, canvas.height);
  ctx.fillRect(canvas.width - wallWidth, 0, wallWidth, canvas.height);

  // Hazard-striped concrete curbs
  for (let y = trackOffset - 48; y < canvas.height; y += 48) {
    ctx.fillStyle = '#eab308';
    ctx.fillRect(wallWidth - 6, y, 6, 24);
    ctx.fillRect(canvas.width - wallWidth, y, 6, 24);
    ctx.fillStyle = '#111827';
    ctx.fillRect(wallWidth - 6, y + 24, 6, 24);
    ctx.fillRect(canvas.width - wallWidth, y + 24, 6, 24);
  }

  // Two railway tracks with ballast, wooden sleepers, and steel rails
  for (const laneX of LANES) {
    // Gravel ballast bed
    ctx.fillStyle = '#273549';
    ctx.fillRect(laneX - 58, 0, 116, canvas.height);

    // Wooden railway sleepers
    ctx.fillStyle = '#78350f';
    for (let y = trackOffset - 48; y < canvas.height; y += 48) {
      ctx.fillRect(laneX - 46, y, 92, 10);
    }

    // Steel rails
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(laneX - 34, 0, 6, canvas.height);
    ctx.fillRect(laneX + 28, 0, 6, canvas.height);
  }

  // Broken rails, missing sleepers, and damaged railway sections
  for (const dmg of trackDamages) {
    const top = dmg.y - dmg.height / 2;

    if (dmg.type === 'missing_sleepers' || dmg.type === 'damaged_section') {
      // Cover sleepers with darkened/cracked ballast
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(dmg.x - 50, top, 100, dmg.height);

      // Re-draw rails over the missing-sleeper gap
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(dmg.x - 34, top, 6, dmg.height);
      ctx.fillRect(dmg.x + 28, top, 6, dmg.height);
    }

    if (dmg.type === 'broken_rail' || dmg.type === 'damaged_section') {
      // Gap in the steel rails
      ctx.fillStyle = '#273549';
      ctx.fillRect(dmg.x - 36, dmg.y - 16, 10, 32);
      ctx.fillRect(dmg.x + 26, dmg.y - 16, 10, 32);

      // Jagged/bent rail ends
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(dmg.x - 34, dmg.y - 20, 8, 5);
      ctx.fillRect(dmg.x - 35, dmg.y + 15, 8, 5);
      ctx.fillRect(dmg.x + 27, dmg.y - 20, 8, 5);
      ctx.fillRect(dmg.x + 28, dmg.y + 15, 8, 5);
    }

    if (dmg.type === 'damaged_section') {
      // Cracked ballast / hazard markings
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(dmg.x - 24, dmg.y - 12);
      ctx.lineTo(dmg.x - 6, dmg.y + 4);
      ctx.lineTo(dmg.x + 18, dmg.y - 8);
      ctx.stroke();
    }
  }

  // Draw finishing checkpoint banner across both tracks
  if (checkpoint && checkpoint.y > -60 && checkpoint.y < canvas.height + 60) {
    const cy = checkpoint.y;
    const squareSize = 20;
    for (let x = wallWidth; x < canvas.width - wallWidth; x += squareSize) {
      const idx = Math.floor((x - wallWidth) / squareSize);
      ctx.fillStyle = idx % 2 === 0 ? '#22c55e' : '#f8fafc';
      ctx.fillRect(x, cy - 12, squareSize, 12);
      ctx.fillStyle = idx % 2 === 0 ? '#f8fafc' : '#22c55e';
      ctx.fillRect(x, cy, squareSize, 12);
    }
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(canvas.width / 2 - 95, cy - 11, 190, 22);
    ctx.fillStyle = '#4ade80';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`FINISH - LEVEL ${currentLevel}`, canvas.width / 2, cy);
  }
}

function draw() {
  drawTracks();

  // Draw coins
  for (const coin of pickups) {
    ctx.beginPath();
    ctx.arc(coin.x, coin.y, coin.radius, 0, Math.PI * 2);
    ctx.fillStyle = '#fbbf24';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#f59e0b';
    ctx.stroke();
  }

  // Draw obstacles
  for (const obs of obstacles) {
    ctx.fillStyle = obs.color;
    ctx.beginPath();
    ctx.roundRect(obs.x - obs.width / 2, obs.y - obs.height / 2, obs.width, obs.height, 8);
    ctx.fill();

    // Train headlights / barrier stripes
    ctx.fillStyle = obs.jumpable ? '#fef3c7' : '#fca5a5';
    ctx.fillRect(obs.x - obs.width / 2 + 8, obs.y + obs.height / 2 - 14, obs.width - 16, 6);

    // Moving blocker indicator
    if (obs.moving) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(obs.x - 10, obs.y - 6, 20, 12);
      ctx.fillStyle = '#fbbf24';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(obs.moveDir > 0 ? '>' : '<', obs.x, obs.y);
    }
  }

  // Draw player shadow
  const shadowScale = Math.max(0.5, 1 - player.jumpZ / 160);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
  ctx.beginPath();
  ctx.ellipse(player.x, player.y + 22, 20 * shadowScale, 8 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Draw 2D railway maintenance vehicle with animations
  const shakeX = shakeTimer > 0 ? (Math.random() - 0.5) * 8 : 0;
  const bobY = isRunning && !player.isJumping ? Math.sin(animTime * 22) * 1.2 : 0;
  const drawY = player.y - player.jumpZ + bobY;
  const vx = player.x + shakeX;
  const vy = drawY;
  const tilt = (LANES[player.lane] - player.x) * 0.0025;

  ctx.save();
  ctx.translate(vx, vy);
  ctx.rotate(tilt);
  if (invulnTimer > 0 && Math.floor(animTime * 16) % 2 === 0) {
    ctx.globalAlpha = 0.45;
  }

  // Headlight beams projecting forward
  const beamGrad = ctx.createLinearGradient(0, -28, 0, -150);
  beamGrad.addColorStop(0, 'rgba(254, 240, 138, 0.35)');
  beamGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(-16, -28);
  ctx.lineTo(-42, -150);
  ctx.lineTo(42, -150);
  ctx.lineTo(16, -28);
  ctx.closePath();
  ctx.fill();

  // Steel rail wheels with rotation spoke
  const wheelPositions = [
    [-23, -14],
    [23, -14],
    [-23, 14],
    [23, 14]
  ];
  for (const [wx, wy] of wheelPositions) {
    ctx.fillStyle = '#475569';
    ctx.fillRect(wx - 3, wy - 6, 6, 12);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(wx - 2, wy + Math.sin(wheelAngle) * 4);
    ctx.lineTo(wx + 2, wy + Math.sin(wheelAngle) * 4);
    ctx.stroke();
  }

  // Main yellow maintenance vehicle body
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.roundRect(-22, -28, 44, 56, 8);
  ctx.fill();

  // Front hazard bumper
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(-20, -28, 40, 6);

  // Front headlight bulbs
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(-16, -29, 7, 4);
  ctx.fillRect(9, -29, 7, 4);

  // Cab windshield
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.roundRect(-15, -18, 30, 14, 4);
  ctx.fill();

  // Rear flatbed / tool rack
  ctx.fillStyle = '#d97706';
  ctx.fillRect(-16, 2, 32, 18);

  // Blinking warning beacon on roof (red when danger detected, amber otherwise)
  const beaconRate = dangerDetected ? 18 : 8;
  const beaconOn = !isRunning || Math.sin(animTime * beaconRate) > 0;
  ctx.beginPath();
  ctx.arc(0, -2, 5, 0, Math.PI * 2);
  ctx.fillStyle = dangerDetected
    ? (beaconOn ? '#ef4444' : '#7f1d1d')
    : (beaconOn ? '#fef08a' : '#b45309');
  ctx.fill();

  // Danger detection indicator above vehicle
  if (dangerDetected && isRunning) {
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(0, -44, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, -43);
  }

  ctx.restore();

  // Collision spark particles
  for (const s of sparks) {
    ctx.globalAlpha = Math.max(0, s.life / s.maxLife);
    ctx.fillStyle = s.color;
    ctx.fillRect(s.x - 2, s.y - 2, 4, 4);
  }
  ctx.globalAlpha = 1;

  // Red collision screen flash
  if (damageFlash > 0) {
    ctx.fillStyle = `rgba(239, 68, 68, ${damageFlash * 0.6})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  // Level transition banner animation
  if (transitionBanner) {
    const alpha = Math.min(1, transitionBanner.timer * 1.5);
    ctx.fillStyle = `rgba(15, 23, 42, ${0.82 * alpha})`;
    ctx.fillRect(0, canvas.height / 2 - 42, canvas.width, 84);
    ctx.fillStyle = `rgba(56, 189, 248, ${alpha})`;
    ctx.font = '900 32px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(transitionBanner.text, canvas.width / 2, canvas.height / 2);
  }
}

function gameLoop(now) {
  if (!isRunning || isPaused) return;
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;

  update(dt);
  draw();

  if (isRunning) {
    animationId = requestAnimationFrame(gameLoop);
  }
}

// Initial render showing tracks and maintenance vehicle at starting point
draw();
