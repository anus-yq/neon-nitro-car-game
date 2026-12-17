const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// UI Elements
const scoreEl = document.getElementById('scoreVal');
const speedEl = document.getElementById('speedVal');
const bestEl = document.getElementById('bestVal');
const nitroFill = document.getElementById('nitro-bar-fill');

const startScreen = document.getElementById('start-screen');
const pauseScreen = document.getElementById('pause-screen');
const spinScreen = document.getElementById('spin-screen');
const gameoverScreen = document.getElementById('gameover-screen');

const finalScoreEl = document.getElementById('finalScore');
const finalSpeedEl = document.getElementById('finalSpeed');
const finalBestEl = document.getElementById('finalBest');
const popupLayer = document.getElementById('popup-layer');

const startBtn = document.getElementById('startBtn');
const restartBtn = document.getElementById('restartBtn');
const muteBtn = document.getElementById('muteBtn');
const pauseBtn = document.getElementById('pauseBtn');
const resumeBtn = document.getElementById('resumeBtn');
const pauseSoundBtn = document.getElementById('pauseSoundBtn');
const pauseHomeBtn = document.getElementById('pauseHomeBtn');
const gameoverHomeBtn = document.getElementById('gameoverHomeBtn');
const seasonHudBtn = document.getElementById('seasonHudBtn');

const openSpinBtn = document.getElementById('openSpinBtn');
const spinHomeBtn = document.getElementById('spinHomeBtn');
const doSpinBtn = document.getElementById('doSpinBtn');
const spinResultText = document.getElementById('spinResultText');

const leftBtn = document.getElementById('leftBtn');
const brakeBtn = document.getElementById('brakeBtn');
const nitroBtn = document.getElementById('nitroBtn');
const rightBtn = document.getElementById('rightBtn');

// Audio Engine + Background Song Loop
let audioCtx = null;
let isMuted = false;
let bgmTimer = null;
let bgmStep = 0;

const songNotes = [261.63, 329.63, 392.00, 523.25, 392.00, 329.63, 293.66, 392.00];
const bassNotes = [130.81, 130.81, 164.81, 164.81, 146.83, 146.83, 196.00, 196.00];

function initAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
  startBackgroundSong();
}

function playTone(freq, type, duration, vol = 0.08) {
  if (isMuted || !audioCtx || audioCtx.state !== 'running') return;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
  gain.gain.setValueAtTime(vol, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}

function startBackgroundSong() {
  if (bgmTimer) return;
  bgmTimer = setInterval(() => {
    if (isMuted || !audioCtx || audioCtx.state !== 'running') return;
    const idx = bgmStep % songNotes.length;
    playTone(songNotes[idx], 'triangle', 0.16, 0.04);
    if (bgmStep % 2 === 0) {
      playTone(bassNotes[idx], 'sine', 0.22, 0.055);
    }
    bgmStep++;
  }, 210);
}

function playCoinSound() {
  playTone(880, 'sine', 0.12, 0.12);
  setTimeout(() => playTone(1320, 'sine', 0.18, 0.12), 60);
}

function playBoostSound() {
  playTone(320, 'sawtooth', 0.25, 0.1);
  setTimeout(() => playTone(640, 'sawtooth', 0.3, 0.1), 80);
}

function playCrashSound() {
  playTone(110, 'sawtooth', 0.45, 0.22);
  playTone(65, 'square', 0.5, 0.22);
}

function syncSoundUI() {
  muteBtn.textContent = isMuted ? '🔇' : '🔊';
  pauseSoundBtn.textContent = isMuted ? '🔇 SOUND: OFF' : '🔊 SOUND: ON';
}

function toggleSound() {
  if (!audioCtx) initAudio();
  isMuted = !isMuted;
  syncSoundUI();
}

muteBtn.addEventListener('click', toggleSound);
pauseSoundBtn.addEventListener('click', toggleSound);

// Game State
let width = 0;
let height = 0;
let laneCount = 4;
let roadMargin = 38;
let roadWidth = 0;
let laneWidth = 0;

let isRunning = false;
let isPaused = false;
let isGameOver = false;

let selectedVehicle = 'car';
let currentSeason = 'summer'; // Never changes automatically

let score = 0;
let bonusScore = 0;
let bestScore = Number(localStorage.getItem('neon_nitro_best')) || 0;
bestEl.textContent = bestScore;

let baseSpeed = 6;
let currentSpeed = 6;
let maxKmh = 120;
let nitro = 50;
let isNitroActive = false;
let isBrakeActive = false;
let roadOffset = 0;
let shakeTime = 0;
let weatherParticles = [];

const vehicleConfigs = {
  car: { w: 44, h: 82, body: '#ff1e56', accent: '#ffffff' },
  bike: { w: 28, h: 66, body: '#00d2ff', accent: '#ffd700' },
  rickshaw: { w: 48, h: 74, body: '#facc15', accent: '#16a34a' }
};

const seasonConfigs = {
  summer: {
    label: '☀️ Summer',
    bg: '#090d1a',
    road: '#161d31',
    shoulder: '#2a3655',
    neon: '#00f0ff',
    line: 'rgba(255, 255, 255, 0.25)',
    grip: 1.0
  },
  rainy: {
    label: '🌧️ Rainy',
    bg: '#06101c',
    road: '#101b2d',
    shoulder: '#1e3a5f',
    neon: '#38bdf8',
    line: 'rgba(147, 197, 253, 0.35)',
    grip: 0.72
  },
  winter: {
    label: '❄️ Winter',
    bg: '#131b2e',
    road: '#243049',
    shoulder: '#cbd5e1',
    neon: '#e0f2fe',
    line: 'rgba(255, 255, 255, 0.45)',
    grip: 0.82
  }
};

// Input State
const keys = { left: false, right: false, nitro: false, brake: false };

// Player Vehicle
const player = { x: 0, y: 0, w: 44, h: 82, vx: 0, tilt: 0 };
let traffic = [];
let pickups = [];
let particles = [];
let spawnTimer = 0;
let pickupTimer = 0;

function initWeather() {
  weatherParticles = [];
  if (currentSeason === 'summer') return;
  const count = currentSeason === 'rainy' ? 65 : 42;
  for (let i = 0; i < count; i++) {
    weatherParticles.push({
      x: Math.random() * (width || 480),
      y: Math.random() * (height || 860),
      len: currentSeason === 'rainy' ? 14 + Math.random() * 10 : 4 + Math.random() * 3,
      spd: currentSeason === 'rainy' ? 11 + Math.random() * 4 : 2.2 + Math.random() * 2,
      drift: currentSeason === 'winter' ? (Math.random() - 0.5) * 1.2 : -1.4
    });
  }
}

function setVehicle(veh) {
  if (!vehicleConfigs[veh]) return;
  selectedVehicle = veh;
  const cfg = vehicleConfigs[veh];
  player.w = cfg.w;
  player.h = cfg.h;
  document.querySelectorAll('[data-vehicle]').forEach((btn) => {
    btn.classList.toggle('selected', btn.dataset.vehicle === veh);
  });
}

function setSeason(season) {
  if (!seasonConfigs[season]) return;
  currentSeason = season;
  seasonHudBtn.textContent = seasonConfigs[season].label;
  document.querySelectorAll('[data-season]').forEach((btn) => {
    btn.classList.toggle('selected', btn.dataset.season === season);
  });
  initWeather();
}

document.querySelectorAll('[data-vehicle]').forEach((btn) => {
  btn.addEventListener('click', () => setVehicle(btn.dataset.vehicle));
});

document.querySelectorAll('[data-season]').forEach((btn) => {
  btn.addEventListener('click', () => setSeason(btn.dataset.season));
});

// Manual season toggle on HUD (never automatic)
seasonHudBtn.addEventListener('click', () => {
  const list = ['summer', 'rainy', 'winter'];
  const next = list[(list.indexOf(currentSeason) + 1) % list.length];
  setSeason(next);
});

function resize() {
  const rect = canvas.parentElement.getBoundingClientRect();
  width = canvas.width = rect.width;
  height = canvas.height = rect.height;
  roadWidth = width - roadMargin * 2;
  laneWidth = roadWidth / laneCount;
  if (!isRunning) {
    player.x = width / 2 - player.w / 2;
    player.y = height - 165;
  }
  initWeather();
}

window.addEventListener('resize', resize);
resize();

function hideAllOverlays() {
  startScreen.classList.add('hidden');
  pauseScreen.classList.add('hidden');
  spinScreen.classList.add('hidden');
  gameoverScreen.classList.add('hidden');
}

function goHome() {
  isRunning = false;
  isPaused = false;
  isGameOver = false;
  keys.left = keys.right = keys.nitro = keys.brake = false;
  hideAllOverlays();
  startScreen.classList.remove('hidden');
  resize();
}

function pauseGame() {
  if (!isRunning || isPaused || isGameOver) return;
  isPaused = true;
  keys.left = keys.right = keys.nitro = keys.brake = false;
  pauseScreen.classList.remove('hidden');
}

function resumeGame() {
  if (!isRunning || !isPaused) return;
  isPaused = false;
  pauseScreen.classList.add('hidden');
  requestAnimationFrame(gameLoop);
}

pauseBtn.addEventListener('click', () => {
  if (isPaused) resumeGame();
  else pauseGame();
});

resumeBtn.addEventListener('click', resumeGame);
pauseHomeBtn.addEventListener('click', goHome);
gameoverHomeBtn.addEventListener('click', goHome);

// Controls
window.addEventListener('keydown', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = true;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true;
  if (e.code === 'ArrowDown' || e.code === 'KeyS') keys.brake = true;
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'ShiftLeft') {
    if (isGameOver) {
      startGame();
      return;
    }
    keys.nitro = true;
  }
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (isPaused) resumeGame();
    else pauseGame();
  }
  if (e.code === 'Enter' && (!isRunning || isGameOver) && !isPaused) {
    startGame();
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
  if (e.code === 'ArrowDown' || e.code === 'KeyS') keys.brake = false;
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'ShiftLeft') {
    keys.nitro = false;
  }
});

function bindTouchButton(btn, keyName) {
  const press = (e) => {
    e.preventDefault();
    keys[keyName] = true;
    btn.classList.add('active');
  };
  const release = (e) => {
    e.preventDefault();
    keys[keyName] = false;
    btn.classList.remove('active');
  };
  btn.addEventListener('touchstart', press, { passive: false });
  btn.addEventListener('touchend', release, { passive: false });
  btn.addEventListener('mousedown', press);
  btn.addEventListener('mouseup', release);
  btn.addEventListener('mouseleave', release);
}

bindTouchButton(leftBtn, 'left');
bindTouchButton(brakeBtn, 'brake');
bindTouchButton(nitroBtn, 'nitro');
bindTouchButton(rightBtn, 'right');

// Swipe Steering on Canvas
let touchStartX = null;
canvas.addEventListener('touchstart', (e) => {
  touchStartX = e.touches[0].clientX;
}, { passive: true });

canvas.addEventListener('touchmove', (e) => {
  if (touchStartX === null || !isRunning || isPaused) return;
  const dx = e.touches[0].clientX - touchStartX;
  player.x += dx * 1.15;
  touchStartX = e.touches[0].clientX;
}, { passive: true });

canvas.addEventListener('touchend', () => {
  touchStartX = null;
});

function showPopup(text, x, y, color = '#00f0ff') {
  const el = document.createElement('div');
  el.className = 'popup-text';
  el.textContent = text;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.style.color = color;
  popupLayer.appendChild(el);
  setTimeout(() => el.remove(), 800);
}

function startGame() {
  initAudio();
  resize();
  setVehicle(selectedVehicle);
  isRunning = true;
  isPaused = false;
  isGameOver = false;
  score = 0;
  baseSpeed = 6.2;
  currentSpeed = baseSpeed;
  maxKmh = 120;
  nitro = 50;
  traffic = [];
  pickups = [];
  particles = [];
  spawnTimer = 0;
  pickupTimer = 0;
  player.x = width / 2 - player.w / 2;
  player.y = height - 165;
  player.vx = 0;
  player.tilt = 0;
  hideAllOverlays();
  requestAnimationFrame(gameLoop);
}

startBtn.addEventListener('click', startGame);
restartBtn.addEventListener('click', startGame);

// Spin Wheel System (Home screen)
const wheelCanvas = document.getElementById('wheelCanvas');
const wCtx = wheelCanvas.getContext('2d');
const spinPrizes = [
  { label: '+100 PTS', bonus: 100, color: '#ff1e56' },
  { label: '+250 PTS', bonus: 250, color: '#00b4d8' },
  { label: '+50 PTS', bonus: 50, color: '#10b981' },
  { label: '+500 PTS', bonus: 500, color: '#a855f7' },
  { label: '+150 PTS', bonus: 150, color: '#f59e0b' },
  { label: '+300 PTS', bonus: 300, color: '#3b82f6' }
];
let wheelAngle = 0;
let isSpinning = false;

function drawSpinWheel() {
  const cx = wheelCanvas.width / 2;
  const cy = wheelCanvas.height / 2;
  const r = cx - 4;
  const arc = (Math.PI * 2) / spinPrizes.length;

  wCtx.clearRect(0, 0, wheelCanvas.width, wheelCanvas.height);

  spinPrizes.forEach((p, i) => {
    const start = wheelAngle + i * arc;
    const end = start + arc;
    wCtx.beginPath();
    wCtx.moveTo(cx, cy);
    wCtx.arc(cx, cy, r, start, end);
    wCtx.closePath();
    wCtx.fillStyle = p.color;
    wCtx.fill();
    wCtx.strokeStyle = '#ffffff';
    wCtx.lineWidth = 2;
    wCtx.stroke();

    wCtx.save();
    wCtx.translate(cx, cy);
    wCtx.rotate(start + arc / 2);
    wCtx.fillStyle = '#ffffff';
    wCtx.font = 'bold 11px sans-serif';
    wCtx.textAlign = 'right';
    wCtx.fillText(p.label, r - 10, 4);
    wCtx.restore();
  });

  wCtx.beginPath();
  wCtx.arc(cx, cy, 14, 0, Math.PI * 2);
  wCtx.fillStyle = '#0f1322';
  wCtx.fill();
}

openSpinBtn.addEventListener('click', () => {
  initAudio();
  spinResultText.textContent = 'Spin karein aur inam jeetein!';
  drawSpinWheel();
  hideAllOverlays();
  spinScreen.classList.remove('hidden');
});

spinHomeBtn.addEventListener('click', () => {
  if (!isSpinning) goHome();
});

doSpinBtn.addEventListener('click', () => {
  if (isSpinning) return;
  initAudio();
  isSpinning = true;
  spinResultText.textContent = 'Spinning...';
  playCoinSound();

  const targetSpin = Math.PI * 2 * 5 + Math.random() * Math.PI * 2;
  const duration = 2200;
  const startTime = performance.now();
  const initialAngle = wheelAngle;

  function stepSpin(now) {
    const t = Math.min(1, (now - startTime) / duration);
    const ease = 1 - Math.pow(1 - t, 3);
    wheelAngle = initialAngle + targetSpin * ease;
    drawSpinWheel();

    if (t < 1) {
      requestAnimationFrame(stepSpin);
    } else {
      isSpinning = false;
      const arc = (Math.PI * 2) / spinPrizes.length;
      const pointerAngle = (((Math.PI * 1.5 - wheelAngle) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const idx = Math.floor(pointerAngle / arc) % spinPrizes.length;
      const prize = spinPrizes[idx];

      bonusScore += prize.bonus;
      const totalDisplay = Math.floor(score + bonusScore);
      scoreEl.textContent = totalDisplay;
      if (totalDisplay > bestScore) {
        bestScore = totalDisplay;
        localStorage.setItem('neon_nitro_best', bestScore);
        bestEl.textContent = bestScore;
      }
      spinResultText.textContent = `🎉 Inam mila: ${prize.label}!`;
      playBoostSound();
    }
  }

  requestAnimationFrame(stepSpin);
});

// Spawn Traffic
function spawnTraffic() {
  const lane = Math.floor(Math.random() * laneCount);
  const kinds = ['car', 'bike', 'rickshaw'];
  const kind = kinds[Math.floor(Math.random() * kinds.length)];
  const vCfg = vehicleConfigs[kind];
  const carW = vCfg.w;
  const carH = vCfg.h;
  const x = roadMargin + lane * laneWidth + (laneWidth - carW) / 2;

  for (const t of traffic) {
    if (Math.abs(t.y - -100) < 150 && t.lane === lane) return;
  }

  const palette = [
    { body: '#ff3b5c', accent: '#ff9eb0' },
    { body: '#ff9f1c', accent: '#ffe066' },
    { body: '#a855f7', accent: '#e9d5ff' },
    { body: '#10b981', accent: '#a7f3d0' },
    { body: '#3b82f6', accent: '#bfdbfe' }
  ];
  const color = palette[Math.floor(Math.random() * palette.length)];

  traffic.push({
    lane,
    kind,
    x,
    y: -100,
    w: carW,
    h: carH,
    speedOffset: 1.8 + Math.random() * 2.2,
    color,
    passed: false
  });
}

// Spawn Coin or Nitro Cell
function spawnPickup() {
  const lane = Math.floor(Math.random() * laneCount);
  const size = 24;
  const x = roadMargin + lane * laneWidth + laneWidth / 2;
  const type = Math.random() < 0.72 ? 'coin' : 'nitro';
  pickups.push({ x, y: -40, r: size / 2, type });
}

function createParticles(x, y, color, count = 14) {
  for (let i = 0; i < count; i++) {
    particles.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 8,
      vy: (Math.random() - 0.5) * 8,
      life: 1,
      color
    });
  }
}

function drawPlayerVehicle(x, y, w, h, tilt) {
  const cfg = vehicleConfigs[selectedVehicle];
  const sCfg = seasonConfigs[currentSeason];

  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(tilt);

  ctx.shadowColor = isNitroActive ? '#00f0ff' : sCfg.neon;
  ctx.shadowBlur = isNitroActive ? 22 : 12;
  ctx.fillStyle = cfg.body;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, selectedVehicle === 'bike' ? 14 : 11);
  ctx.fill();
  ctx.shadowBlur = 0;

  if (selectedVehicle === 'bike') {
    ctx.fillStyle = '#0b132b';
    ctx.fillRect(-5, -h / 2 + 2, 10, 14);
    ctx.fillRect(-5, h / 2 - 16, 10, 14);
    ctx.fillStyle = cfg.accent;
    ctx.beginPath();
    ctx.arc(0, -2, 6, 0, Math.PI * 2);
    ctx.fill();
  } else if (selectedVehicle === 'rickshaw') {
    ctx.fillStyle = cfg.accent;
    ctx.beginPath();
    ctx.roundRect(-w / 2 + 4, -h / 2 + 12, w - 8, h - 22, 8);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-5, -h / 2 - 2, 10, 8);
  } else {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-7, -h / 2 + 4, 4, h - 12);
    ctx.fillRect(3, -h / 2 + 4, 4, h - 12);
    ctx.fillStyle = '#0b132b';
    ctx.beginPath();
    ctx.roundRect(-w / 2 + 6, -h / 2 + 18, w - 12, 34, 6);
    ctx.fill();
  }

  // Brake lights when braking
  if (isBrakeActive) {
    ctx.fillStyle = '#ff2a2a';
    ctx.shadowColor = '#ff2a2a';
    ctx.shadowBlur = 12;
    ctx.fillRect(-w / 2 + 3, h / 2 - 5, 9, 5);
    ctx.fillRect(w / 2 - 12, h / 2 - 5, 9, 5);
    ctx.shadowBlur = 0;
  }

  if (isNitroActive) {
    ctx.fillStyle = '#00f0ff';
    const flameH = 16 + Math.random() * 14;
    ctx.beginPath();
    ctx.moveTo(-11, h / 2);
    ctx.lineTo(-7, h / 2 + flameH);
    ctx.lineTo(-3, h / 2);
    ctx.moveTo(3, h / 2);
    ctx.lineTo(7, h / 2 + flameH);
    ctx.lineTo(11, h / 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawTrafficVehicle(car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.fillStyle = car.color.body;
  ctx.beginPath();
  ctx.roundRect(0, 0, car.w, car.h, car.kind === 'bike' ? 12 : 10);
  ctx.fill();

  if (car.kind === 'rickshaw') {
    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.roundRect(4, 10, car.w - 8, car.h - 20, 7);
    ctx.fill();
  } else {
    ctx.fillStyle = '#121829';
    ctx.beginPath();
    ctx.roundRect(5, 16, car.w - 10, car.h - 34, 6);
    ctx.fill();
  }

  ctx.fillStyle = '#ff2a2a';
  ctx.fillRect(5, car.h - 5, 8, 4);
  ctx.fillRect(car.w - 13, car.h - 5, 8, 4);
  ctx.restore();
}

function drawRoadAndSeason() {
  const sCfg = seasonConfigs[currentSeason];

  ctx.fillStyle = sCfg.bg;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = sCfg.road;
  ctx.fillRect(roadMargin, 0, roadWidth, height);

  ctx.fillStyle = sCfg.shoulder;
  ctx.fillRect(roadMargin - 8, 0, 8, height);
  ctx.fillRect(width - roadMargin, 0, 8, height);

  const postSpacing = 60;
  const offset = roadOffset % postSpacing;
  for (let y = offset - postSpacing; y < height; y += postSpacing) {
    ctx.fillStyle = sCfg.neon;
    ctx.fillRect(roadMargin - 6, y, 4, 12);
    ctx.fillRect(width - roadMargin + 2, y, 4, 12);
  }

  ctx.strokeStyle = sCfg.line;
  ctx.lineWidth = 3;
  ctx.setLineDash([28, 28]);
  ctx.lineDashOffset = -roadOffset;
  for (let i = 1; i < laneCount; i++) {
    const lx = roadMargin + i * laneWidth;
    ctx.beginPath();
    ctx.moveTo(lx, 0);
    ctx.lineTo(lx, height);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Manual Season Weather Overlay
  if (currentSeason === 'rainy') {
    ctx.strokeStyle = 'rgba(147, 197, 253, 0.55)';
    ctx.lineWidth = 2;
    weatherParticles.forEach((p) => {
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + p.drift * 2, p.y + p.len);
      ctx.stroke();
    });
  } else if (currentSeason === 'winter') {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    weatherParticles.forEach((p) => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.len / 2, 0, Math.PI * 2);
      ctx.fill();
    });
  }
}

function updateWeather() {
  weatherParticles.forEach((p) => {
    p.y += p.spd;
    p.x += p.drift;
    if (p.y > height) {
      p.y = -15;
      p.x = Math.random() * width;
    }
    if (p.x < 0) p.x = width;
    if (p.x > width) p.x = 0;
  });
}

function endGame() {
  isRunning = false;
  isPaused = false;
  isGameOver = true;
  shakeTime = 18;
  playCrashSound();
  createParticles(player.x + player.w / 2, player.y + player.h / 2, '#ff3b5c', 30);

  const finalScore = Math.floor(score + bonusScore);
  if (finalScore > bestScore) {
    bestScore = finalScore;
    localStorage.setItem('neon_nitro_best', bestScore);
    bestEl.textContent = bestScore;
  }

  finalScoreEl.textContent = finalScore;
  finalSpeedEl.textContent = `${maxKmh} KM/H`;
  finalBestEl.textContent = bestScore;

  setTimeout(() => {
    gameoverScreen.classList.remove('hidden');
  }, 450);
}

function gameLoop() {
  if (isPaused) return;
  if (!isRunning && shakeTime <= 0) return;

  ctx.save();
  updateWeather();

  if (shakeTime > 0) {
    const dx = (Math.random() - 0.5) * 12;
    const dy = (Math.random() - 0.5) * 12;
    ctx.translate(dx, dy);
    shakeTime--;
  }

  if (isRunning) {
    const sCfg = seasonConfigs[currentSeason];
    baseSpeed = Math.min(15, 6.2 + score * 0.0012);
    isBrakeActive = keys.brake;

    if (keys.nitro && nitro > 0) {
      isNitroActive = true;
      nitro = Math.max(0, nitro - 0.55);
      currentSpeed = baseSpeed * 1.55;
    } else if (isBrakeActive) {
      isNitroActive = false;
      nitro = Math.min(100, nitro + 0.08);
      currentSpeed = Math.max(2.8, baseSpeed * 0.52);
    } else {
      isNitroActive = false;
      nitro = Math.min(100, nitro + 0.06);
      currentSpeed = baseSpeed;
    }

    const kmh = Math.round(currentSpeed * 20);
    if (kmh > maxKmh) maxKmh = kmh;
    speedEl.textContent = `${kmh} KM/H`;
    nitroFill.style.width = `${nitro}%`;
    score += currentSpeed * 0.06;
    const displayScore = Math.floor(score + bonusScore);
    scoreEl.textContent = displayScore;

    const steerSpeed = 7.2 * sCfg.grip;
    if (keys.left) {
      player.vx = -steerSpeed;
      player.tilt = -0.12;
    } else if (keys.right) {
      player.vx = steerSpeed;
      player.tilt = 0.12;
    } else {
      player.vx *= 0.8;
      player.tilt *= 0.82;
    }

    player.x += player.vx;
    const minX = roadMargin + 6;
    const maxX = width - roadMargin - player.w - 6;
    player.x = Math.max(minX, Math.min(maxX, player.x));

    roadOffset += currentSpeed * 1.4;
    spawnTimer += currentSpeed;
    const spawnThreshold = Math.max(210, 390 - score * 0.05);
    if (spawnTimer > spawnThreshold) {
      spawnTraffic();
      spawnTimer = 0;
    }

    pickupTimer += currentSpeed;
    if (pickupTimer > 480) {
      spawnPickup();
      pickupTimer = 0;
    }
  }

  drawRoadAndSeason();

  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i];
    if (isRunning) p.y += currentSpeed;

    ctx.save();
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fillStyle = p.type === 'coin' ? '#ffd700' : '#00f0ff';
    ctx.shadowColor = p.type === 'coin' ? '#ffd700' : '#00f0ff';
    ctx.shadowBlur = 12;
    ctx.fill();
    ctx.fillStyle = '#070913';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.type === 'coin' ? '$' : '⚡', p.x, p.y + 1);
    ctx.restore();

    if (
      isRunning &&
      p.x + p.r > player.x &&
      p.x - p.r < player.x + player.w &&
      p.y + p.r > player.y &&
      p.y - p.r < player.y + player.h
    ) {
      if (p.type === 'coin') {
        score += 50;
        playCoinSound();
        showPopup('+50', p.x, p.y, '#ffd700');
        createParticles(p.x, p.y, '#ffd700', 10);
      } else {
        nitro = Math.min(100, nitro + 35);
        playBoostSound();
        showPopup('NITRO +35%', p.x - 25, p.y, '#00f0ff');
        createParticles(p.x, p.y, '#00f0ff', 12);
      }
      pickups.splice(i, 1);
      continue;
    }

    if (p.y > height + 50) pickups.splice(i, 1);
  }

  for (let i = traffic.length - 1; i >= 0; i--) {
    const car = traffic[i];
    if (isRunning) car.y += Math.max(2.5, currentSpeed - car.speedOffset);
    drawTrafficVehicle(car);

    if (isRunning && !car.passed && car.y > player.y + player.h) {
      car.passed = true;
      const dist = Math.abs(car.x + car.w / 2 - (player.x + player.w / 2));
      if (dist < player.w + 26) {
        score += 25;
        showPopup('NEAR MISS +25', player.x, player.y - 10, '#00f0ff');
      }
    }

    const pad = 6;
    if (
      isRunning &&
      player.x + pad < car.x + car.w - pad &&
      player.x + player.w - pad > car.x + pad &&
      player.y + pad < car.y + car.h - pad &&
      player.y + player.h - pad > car.y + pad
    ) {
      endGame();
    }

    if (car.y > height + 120) traffic.splice(i, 1);
  }

  if (!isGameOver) {
    drawPlayerVehicle(player.x, player.y, player.w, player.h, player.tilt);
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    pt.x += pt.vx;
    pt.y += pt.vy;
    pt.life -= 0.03;
    ctx.globalAlpha = Math.max(0, pt.life);
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x, pt.y, 5, 5);
    ctx.globalAlpha = 1;
    if (pt.life <= 0) particles.splice(i, 1);
  }

  ctx.restore();
  if ((isRunning || shakeTime > 0) && !isPaused) {
    requestAnimationFrame(gameLoop);
  }
}

drawSpinWheel();
syncSoundUI();