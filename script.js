const canvas = document.getElementById("courtCanvas");
const ctx = canvas.getContext("2d");

const homeScoreEl = document.getElementById("homeScore");
const awayScoreEl = document.getElementById("awayScore");
const rallyStatusEl = document.getElementById("rallyStatus");
const levelBadgeEl = document.getElementById("levelBadge");
const hudMetricEl = document.getElementById("hudMetric");
const serveBtn = document.getElementById("serveBtn");
const rotateBtn = document.getElementById("rotateBtn");
const muteBtn = document.getElementById("muteBtn");
const resetBtn = document.getElementById("resetBtn");
const homeScreen = document.getElementById("homeScreen");
const startGameBtn = document.getElementById("startGameBtn");
const level1Btn = document.getElementById("level1Btn");
const level2Btn = document.getElementById("level2Btn");
const levelCompleteScreen = document.getElementById("levelCompleteScreen");
const completeBadge = document.getElementById("completeBadge");
const completeTitle = document.getElementById("completeTitle");
const completeMessage = document.getElementById("completeMessage");
const finalScoreValue = document.getElementById("finalScoreValue");
const continueLevel2Btn = document.getElementById("continueLevel2Btn");
const playAgainBtn = document.getElementById("playAgainBtn");
const mainMenuBtn = document.getElementById("mainMenuBtn");

// Court dimensions inside 960x540 canvas
const COURT = {
  x: 70,
  y: 55,
  w: 820,
  h: 430,
  netX: 480,
  attackOffset: 136, // 3m attack line from center
};

// Standard 6-position coordinates on Home (left) side
const HOME_SLOTS = [
  { pos: 1, role: "Server", x: 165, y: 390 }, // P1: Back Right
  { pos: 2, role: "Front R", x: 385, y: 390 }, // P2: Front Right
  { pos: 3, role: "Middle", x: 385, y: 270 }, // P3: Front Center
  { pos: 4, role: "Front L", x: 385, y: 150 }, // P4: Front Left
  { pos: 5, role: "Back L", x: 165, y: 150 }, // P5: Back Left
  { pos: 6, role: "Libero", x: 165, y: 270 }, // P6: Back Center
];

// Opponent (Away) 6-position coordinates on Right side
const AWAY_SLOTS = [
  { pos: 1, role: "Server", x: 795, y: 150 },
  { pos: 2, role: "Front R", x: 575, y: 150 },
  { pos: 3, role: "Middle", x: 575, y: 270 },
  { pos: 4, role: "Front L", x: 575, y: 390 },
  { pos: 5, role: "Back L", x: 795, y: 390 },
  { pos: 6, role: "Libero", x: 795, y: 270 },
];

const PLAYER_NAMES = ["S", "OP", "MB1", "OH1", "OH2", "L"];

let homeScore = 0;
let awayScore = 0;
let selectedIndex = 0; // Index in homePlayers
let rallyActive = false;
let gameStarted = false;
let currentLevel = 1;
const LEVEL1_TARGET = 10;
const LEVEL1_TIME_LIMIT = 45;
const LEVEL2_MAX_MOVES = 12;
let movesLeft = LEVEL2_MAX_MOVES;
let timeLeft = LEVEL1_TIME_LIMIT;
let levelTimerInterval = null;
let levelEnded = false;
let level2Unlocked = localStorage.getItem("volleyball_level2_unlocked") === "true";
let formationRewarded = false;
const ENV_MODES = ["NORMAL", "WIND", "SLICK"];
let envMode = "NORMAL";
const hitEffects = [];
let messageText = "Press SPACE or click Serve to start!";
let messageTimer = 0;

const keys = {};

const homePlayers = HOME_SLOTS.map((slot, i) => ({
  id: i,
  label: PLAYER_NAMES[i],
  pos: slot.pos,
  role: slot.role,
  x: slot.x,
  y: slot.y,
  homeX: slot.x,
  homeY: slot.y,
  radius: 20,
  color: "#0ea5e9",
}));

const awayPlayers = AWAY_SLOTS.map((slot, i) => ({
  id: i,
  label: `A${i + 1}`,
  pos: slot.pos,
  role: slot.role,
  x: slot.x,
  y: slot.y,
  homeX: slot.x,
  homeY: slot.y,
  radius: 20,
  color: "#f43f5e",
}));

const ball = {
  x: HOME_SLOTS[0].x + 24,
  y: HOME_SLOTS[0].y - 10,
  z: 28, // height above court for 2.5D shadow & arc
  vx: 0,
  vy: 0,
  vz: 0,
  swerveY: 0,
  radius: 13,
  lastTouch: "home",
  targetX: null,
  targetY: null,
  trail: [],
};

let roundRestartTimer = null;

let isMuted = false;
let audioCtx = null;

function playSound(type) {
  if (isMuted) return;
  if (!audioCtx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    audioCtx = new AudioContext();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume();
  }

  const now = audioCtx.currentTime;
  const playTone = (freq, endFreq, duration, oscType = "sine", delay = 0, vol = 0.14) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = oscType;
    osc.frequency.setValueAtTime(freq, now + delay);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + delay + duration);
    }
    gain.gain.setValueAtTime(vol, now + delay);
    gain.gain.exponentialRampToValueAtTime(0.001, now + delay + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now + delay);
    osc.stop(now + delay + duration);
  };

  if (type === "click") {
    playTone(620, 480, 0.05, "triangle", 0, 0.1);
  } else if (type === "intercept") {
    playTone(300, 540, 0.09, "sine", 0, 0.16);
  } else if (type === "score") {
    playTone(523, 523, 0.1, "triangle", 0, 0.14);
    playTone(659, 659, 0.14, "triangle", 0.09, 0.14);
  } else if (type === "win") {
    playTone(523, 523, 0.12, "triangle", 0, 0.15);
    playTone(659, 659, 0.12, "triangle", 0.12, 0.15);
    playTone(784, 784, 0.25, "triangle", 0.24, 0.16);
  } else if (type === "loss") {
    playTone(340, 220, 0.28, "sawtooth", 0, 0.1);
  }
}

function updateScoreboard(statusText) {
  homeScoreEl.textContent = homeScore;
  awayScoreEl.textContent = awayScore;
  levelBadgeEl.textContent = `LVL ${currentLevel}`;
  hudMetricEl.textContent = currentLevel === 1 ? `TIME: ${timeLeft}s` : `MOVES: ${movesLeft}`;
  if (statusText) {
    rallyStatusEl.textContent = statusText;
    rallyStatusEl.classList.remove("win", "loss");
    if (statusText.includes("WIN")) {
      rallyStatusEl.classList.add("win");
    } else if (statusText.includes("LOSS") || statusText.includes("OUT OF MOVES")) {
      rallyStatusEl.classList.add("loss");
    }
  }
}

function showBanner(text, duration = 110) {
  messageText = text;
  messageTimer = duration;
}

function checkFormation() {
  let misplaced = [];
  homePlayers.forEach((p, idx) => {
    const isFrontRow = p.pos === 2 || p.pos === 3 || p.pos === 4;
    const inFrontZone = p.x >= COURT.netX - COURT.attackOffset;
    const distToSlot = Math.hypot(p.x - p.homeX, p.y - p.homeY);

    if ((isFrontRow && !inFrontZone) || (!isFrontRow && inFrontZone) || distToSlot > 60) {
      misplaced.push({ playerNum: idx + 1, pos: p.pos, role: p.role, wrongRow: isFrontRow !== inFrontZone });
    }
  });

  if (misplaced.length === 0) {
    if (!formationRewarded) {
      formationRewarded = true;
      homeScore += 5;
      playSound("score");
      updateScoreboard("FORMATION OK");
      showBanner("Perfect 6-Player Formation! +5 Bonus Points!", 100);
    }
  } else {
    formationRewarded = false;
    const first = misplaced[0];
    const rowHint = first.pos >= 2 && first.pos <= 4 ? "Front Row" : "Back Row";
    showBanner(`Hint: Move Player #${first.playerNum} to P${first.pos} (${rowHint} - ${first.role})`, 70);
  }
}
function resetPositions() {
  homePlayers.forEach((p) => {
    p.x = p.homeX;
    p.y = p.homeY;
  });
  awayPlayers.forEach((p) => {
    p.x = p.homeX;
    p.y = p.homeY;
  });
}

function placeBallAtServer() {
  const server = homePlayers.find((p) => p.pos === 1) || homePlayers[0];
  selectedIndex = homePlayers.indexOf(server);
  ball.x = server.x + 24;
  ball.y = server.y - 8;
  ball.z = 26;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.lastTouch = "home";
}

function endLevel2OutOfMoves() {
  playSound("loss");
  levelEnded = true;
  rallyActive = false;
  if (roundRestartTimer) {
    clearTimeout(roundRestartTimer);
    roundRestartTimer = null;
  }
  ball.targetX = null;
  ball.targetY = null;
  ball.trail = [];
  localStorage.setItem("volleyball_level2_final_score", String(homeScore));
  updateScoreboard("OUT OF MOVES");
  completeBadge.textContent = "LEVEL 2 ENDED";
  completeTitle.textContent = "Out of Moves!";
  completeMessage.textContent = "You used all 12 repositioning moves. Place players accurately!";
  continueLevel2Btn.style.display = "none";
  finalScoreValue.textContent = homeScore;
  levelCompleteScreen.classList.remove("hidden");
}

function useLevel2Move() {
  if (currentLevel !== 2 || levelEnded) return;
  movesLeft = Math.max(0, movesLeft - 1);
  updateScoreboard();
  if (movesLeft === 0) {
    endLevel2OutOfMoves();
  }
}

function rotateHomeTeam() {
  // Standard clockwise rotation: P1 -> P6 -> P5 -> P4 -> P3 -> P2 -> P1
  homePlayers.forEach((p) => {
    p.pos = p.pos === 1 ? 6 : p.pos - 1;
    const targetSlot = HOME_SLOTS.find((s) => s.pos === p.pos);
    p.homeX = targetSlot.x;
    p.homeY = targetSlot.y;
    p.role = targetSlot.role;
    p.x = targetSlot.x;
    p.y = targetSlot.y;
  });
  if (!rallyActive) {
    placeBallAtServer();
  }
  useLevel2Move();
  showBanner("Team Rotated Clockwise!", 90);
}

function cycleEnvSwitch() {
  if (currentLevel !== 2) {
    envMode = "NORMAL";
    return;
  }
  const nextIdx = (ENV_MODES.indexOf(envMode) + 1) % ENV_MODES.length;
  envMode = ENV_MODES[nextIdx];
  if (envMode === "WIND") {
    showBanner("ENV SWITCH: CROSSWIND! Ball curves mid-air!", 90);
  } else if (envMode === "SLICK") {
    showBanner("ENV SWITCH: SLICK COURT! Fast movement!", 90);
  } else {
    showBanner("ENV SWITCH: NORMAL COURT", 70);
  }
}

function launchIncomingBall() {
  if (!gameStarted) return;
  resetPositions();
  if (currentLevel === 2 && Math.random() < 0.45) {
    cycleEnvSwitch();
  }

  // Pick a random opponent server & target zone
  const awayServer = awayPlayers[Math.floor(Math.random() * awayPlayers.length)];
  const targetSlot = HOME_SLOTS[Math.floor(Math.random() * HOME_SLOTS.length)];
  let targetX;
  let targetY;
  let flightFrames;

  if (currentLevel === 2) {
    // Unpredictable court areas + mix of fast spikes and slow floaters
    targetX = COURT.x + 28 + Math.random() * (COURT.netX - COURT.x - 56);
    targetY = COURT.y + 28 + Math.random() * (COURT.h - 56);
    const isFastShot = Math.random() < 0.6;
    flightFrames = isFastShot ? 30 + Math.random() * 8 : 75 + Math.random() * 20;
    ball.swerveY = (Math.random() < 0.5 ? -1 : 1) * (0.04 + Math.random() * 0.05);
  } else {
    targetX = Math.max(COURT.x + 25, Math.min(COURT.netX - 25, targetSlot.x + (Math.random() - 0.5) * 40));
    targetY = Math.max(COURT.y + 25, Math.min(COURT.y + COURT.h - 25, targetSlot.y + (Math.random() - 0.5) * 40));
    flightFrames = 105 + Math.random() * 20;
    ball.swerveY = 0;
  }
  ball.x = awayServer.x - 18;
  ball.y = awayServer.y;
  ball.z = 26;
  ball.vx = (targetX - ball.x) / flightFrames;
  ball.vy = (targetY - ball.y) / flightFrames;
  ball.vz = (0.18 * flightFrames) / 2 - ball.z / flightFrames;
  ball.lastTouch = "away";
  ball.targetX = targetX;
  ball.targetY = targetY;
  ball.trail = [];
  rallyActive = true;

  updateScoreboard(`LVL ${currentLevel} • INCOMING`);
  showBanner(`Incoming Ball to P${targetSlot.pos} (${targetSlot.role})!`, 75);
}

function stopLevelTimer() {
  if (levelTimerInterval) {
    clearInterval(levelTimerInterval);
    levelTimerInterval = null;
  }
}

function endLevel1(won) {
  levelEnded = true;
  rallyActive = false;
  stopLevelTimer();
  if (roundRestartTimer) {
    clearTimeout(roundRestartTimer);
    roundRestartTimer = null;
  }
  ball.targetX = null;
  ball.targetY = null;
  ball.trail = [];
  localStorage.setItem("volleyball_level1_final_score", String(homeScore));

  if (won) {
    playSound("win");
    level2Unlocked = true;
    localStorage.setItem("volleyball_level2_unlocked", "true");
    syncLevel2LockState();
    updateScoreboard("YOU WIN!");
    completeBadge.textContent = "LEVEL 1 COMPLETE";
    completeTitle.textContent = "🎉 Congratulations!";
    completeMessage.textContent = "You mastered the 6 court positions and unlocked Level 2!";
    continueLevel2Btn.style.display = "block";
  } else {
    playSound("loss");
    updateScoreboard("TIME UP - LOSS");
    completeBadge.textContent = "TIME'S UP";
    completeTitle.textContent = "Almost There!";
    completeMessage.textContent = `Reach ${LEVEL1_TARGET} points before time runs out to unlock Level 2.`;
    continueLevel2Btn.style.display = "none";
  }
  finalScoreValue.textContent = homeScore;
  levelCompleteScreen.classList.remove("hidden");
}

function startLevel1Timer() {
  stopLevelTimer();
  timeLeft = LEVEL1_TIME_LIMIT;
  levelEnded = false;
  levelTimerInterval = setInterval(() => {
    if (!gameStarted || levelEnded || currentLevel !== 1) return;
    timeLeft -= 1;
    if (timeLeft <= 0) {
      timeLeft = 0;
      endLevel1(homeScore >= LEVEL1_TARGET);
    } else {
      updateScoreboard();
    }
  }, 1000);
}

function serveBall() {
  if (!gameStarted) return;
  if (levelEnded) {
    restartLevel();
    return;
  }
  if (roundRestartTimer) {
    clearTimeout(roundRestartTimer);
    roundRestartTimer = null;
  }
  if (rallyActive) {
    // Try manual hit if ball is near selected player
    tryPlayerHit(homePlayers[selectedIndex]);
    return;
  }
  launchIncomingBall();
}

function tryPlayerHit(player) {
  const dx = ball.x - player.x;
  const dy = ball.y - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist < player.radius + ball.radius + 22 && ball.z < 55) {
    ball.vx = 5.2 + Math.random() * 1.8;
    ball.vy = (Math.random() - 0.5) * 3.2;
    ball.vz = 5.6;
    ball.lastTouch = "home";
    showBanner(`${player.label} (P${player.pos}) Pass!`, 50);
    return true;
  }
  return false;
}

function scorePoint(winner) {
  rallyActive = false;
  ball.targetX = null;
  ball.targetY = null;
  ball.trail = [];

  if (winner === "home") {
    homeScore += 1;
    rotateHomeTeam();
    updateScoreboard("HOME POINT");
    showBanner("Point! Next incoming ball...", 90);
  } else {
    awayScore += 1;
    if (currentLevel === 1) {
      homeScore = Math.max(0, homeScore - 1);
      updateScoreboard("MISSED (-1)");
      showBanner("Missed Interception! -1 Point. Next ball...", 90);
    } else {
      updateScoreboard("AWAY POINT");
      showBanner("Away Scores! Next incoming ball...", 90);
    }
  }

  if (roundRestartTimer) clearTimeout(roundRestartTimer);
  roundRestartTimer = setTimeout(() => {
    roundRestartTimer = null;
    if (gameStarted && !rallyActive) {
      launchIncomingBall();
    }
  }, 1200);
}

function updateGame() {
  // Move selected player with WASD / Arrow keys
  const activePlayer = homePlayers[selectedIndex];
  const speed = currentLevel === 2 && envMode === "SLICK" ? 5.8 : 4.2;
  if (keys["ArrowUp"] || keys["KeyW"]) activePlayer.y -= speed;
  if (keys["ArrowDown"] || keys["KeyS"]) activePlayer.y += speed;
  if (keys["ArrowLeft"] || keys["KeyA"]) activePlayer.x -= speed;
  if (keys["ArrowRight"] || keys["KeyD"]) activePlayer.x += speed;

  // Keep player inside Home half
  activePlayer.x = Math.max(COURT.x + 18, Math.min(COURT.netX - 24, activePlayer.x));
  activePlayer.y = Math.max(COURT.y + 18, Math.min(COURT.y + COURT.h - 18, activePlayer.y));

  if (!rallyActive) return;

  // Ball physics
  ball.trail.push({ x: ball.x, y: ball.y - ball.z });
  if (ball.trail.length > 10) ball.trail.shift();

  ball.x += ball.vx;
  ball.y += ball.vy;
  if (currentLevel === 2) {
    ball.vy += ball.swerveY;
    if (envMode === "WIND") {
      ball.vy += 0.08; // Crosswind curves ball
    }
  }
  ball.z += ball.vz;
  ball.vz -= 0.18; // gravity

  // Gentle AI for Away team: closest away player moves toward ball
  if (ball.x > COURT.netX) {
    let closest = awayPlayers[0];
    let minDist = Infinity;
    awayPlayers.forEach((p) => {
      const d = Math.hypot(ball.x - p.x, ball.y - p.y);
      if (d < minDist) {
        minDist = d;
        closest = p;
      }
    });
    const angle = Math.atan2(ball.y - closest.y, ball.x - closest.x);
    const aiSpeed = currentLevel === 2 ? 4.2 : 3.0;
    if (minDist > 12) {
      closest.x += Math.cos(angle) * aiSpeed;
      closest.y += Math.sin(angle) * aiSpeed;
    }
    // Away hit: aim toward a varying Home court zone
    if (minDist < closest.radius + ball.radius + 10 && ball.z < 48 && ball.lastTouch === "home") {
      const targetSlot = HOME_SLOTS[Math.floor(Math.random() * HOME_SLOTS.length)];
      const aimX = targetSlot.x + (Math.random() - 0.5) * 45;
      const aimY = targetSlot.y + (Math.random() - 0.5) * 45;
      const frames = currentLevel === 2 ? 44 + Math.random() * 10 : 68 + Math.random() * 14;
      ball.vx = (aimX - ball.x) / frames;
      ball.vy = (aimY - ball.y) / frames;
      ball.vz = (0.18 * frames) / 2 - ball.z / frames;
      ball.targetX = aimX;
      ball.targetY = aimY;
      ball.lastTouch = "away";
      showBanner(`Opponent #${awayPlayers.indexOf(closest) + 1} attacks P${targetSlot.pos}!`, 45);
    }
  }

  // Accurate collision detection for Home player interception
  if (ball.x < COURT.netX && ball.lastTouch === "away" && ball.z <= 42 && ball.z >= 0) {
    const hitMargin = currentLevel === 2 ? 2 : 6;
    for (let i = 0; i < homePlayers.length; i++) {
      const p = homePlayers[i];
      const d = Math.hypot(ball.x - p.x, ball.y - p.y);
      if (d <= p.radius + ball.radius + hitMargin) {
        playSound("intercept");
        const accuratePos = Math.hypot(p.x - p.homeX, p.y - p.homeY) <= 55;
        const pointsEarned = accuratePos ? 3 : 1;
        homeScore += pointsEarned;
        hitEffects.push({
          x: ball.x,
          y: ball.y - ball.z,
          radius: 14,
          alpha: 1,
          text: accuratePos ? `+${pointsEarned} PERFECT!` : `+${pointsEarned}`,
          color: accuratePos ? "#fbbf24" : "#38bdf8",
        });

        ball.vx = 5.4 + Math.random() * 1.5;
        ball.vy = (Math.random() - 0.5) * 3.0;
        ball.vz = 5.6;
        ball.lastTouch = "home";
        ball.targetX = null;
        ball.targetY = null;
        updateScoreboard(accuratePos ? "PERFECT INTERCEPT!" : "INTERCEPTED!");
        showBanner(
          accuratePos
            ? `Perfect Position! Player #${i + 1} (P${p.pos}) +${pointsEarned}`
            : `Intercepted by Player #${i + 1} (P${p.pos})! +${pointsEarned}`,
          75
        );
        if (currentLevel === 1 && homeScore >= LEVEL1_TARGET) {
          endLevel1(true);
        }
        break;
      }
    }
  }

  // Check if ball hits the floor
  if (ball.z <= 0) {
    ball.z = 0;
    const inBoundsY = ball.y >= COURT.y && ball.y <= COURT.y + COURT.h;
    const inHome = ball.x >= COURT.x && ball.x < COURT.netX && inBoundsY;
    const inAway = ball.x > COURT.netX && ball.x <= COURT.x + COURT.w && inBoundsY;

    if (inAway) {
      scorePoint("home");
    } else if (inHome) {
      scorePoint("away");
    } else {
      // Out of bounds
      scorePoint(ball.lastTouch === "home" ? "away" : "home");
    }
  }
}

function drawCourt() {
  // Outer arena floor
  ctx.fillStyle = "#162032";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Court surface
  const grad = ctx.createLinearGradient(COURT.x, COURT.y, COURT.x + COURT.w, COURT.y + COURT.h);
  grad.addColorStop(0, "#d97706");
  grad.addColorStop(0.5, "#ea580c");
  grad.addColorStop(1, "#d97706");
  ctx.fillStyle = grad;
  ctx.fillRect(COURT.x, COURT.y, COURT.w, COURT.h);

  // Subtle front-row & back-row zone shading
  ctx.fillStyle = "rgba(56, 189, 248, 0.08)";
  ctx.fillRect(COURT.netX - COURT.attackOffset, COURT.y, COURT.attackOffset, COURT.h);
  ctx.fillStyle = "rgba(244, 63, 94, 0.08)";
  ctx.fillRect(COURT.netX, COURT.y, COURT.attackOffset, COURT.h);

  if (currentLevel === 2 && envMode === "WIND") {
    ctx.fillStyle = "rgba(56, 189, 248, 0.12)";
    ctx.fillRect(COURT.x, COURT.y, COURT.w, COURT.h);
  } else if (currentLevel === 2 && envMode === "SLICK") {
    ctx.fillStyle = "rgba(186, 230, 253, 0.14)";
    ctx.fillRect(COURT.x, COURT.y, COURT.w, COURT.h);
  }

  // Subtle wood plank lines
  ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
  ctx.lineWidth = 1;
  for (let y = COURT.y + 20; y < COURT.y + COURT.h; y += 22) {
    ctx.beginPath();
    ctx.moveTo(COURT.x, y);
    ctx.lineTo(COURT.x + COURT.w, y);
    ctx.stroke();
  }

  // Clear boundary lines
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 4;
  ctx.strokeRect(COURT.x, COURT.y, COURT.w, COURT.h);

  // Center line
  ctx.beginPath();
  ctx.moveTo(COURT.netX, COURT.y);
  ctx.lineTo(COURT.netX, COURT.y + COURT.h);
  ctx.stroke();

  // 3-meter attack lines (Home & Away)
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(COURT.netX - COURT.attackOffset, COURT.y);
  ctx.lineTo(COURT.netX - COURT.attackOffset, COURT.y + COURT.h);
  ctx.moveTo(COURT.netX + COURT.attackOffset, COURT.y);
  ctx.lineTo(COURT.netX + COURT.attackOffset, COURT.y + COURT.h);
  ctx.stroke();
  ctx.setLineDash([]);

  // Front-row & Back-row zone labels
  ctx.font = "bold 11px Segoe UI, sans-serif";
  ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
  ctx.textAlign = "center";
  ctx.fillText("BACK ROW", COURT.x + (COURT.w / 2 - COURT.attackOffset) / 2, COURT.y + 20);
  ctx.fillText("FRONT ROW", COURT.netX - COURT.attackOffset / 2, COURT.y + 20);
  ctx.fillText("FRONT ROW", COURT.netX + COURT.attackOffset / 2, COURT.y + 20);
  ctx.fillText("BACK ROW", COURT.x + COURT.w - (COURT.w / 2 - COURT.attackOffset) / 2, COURT.y + 20);

  // Court position markings (P1-P6) on both sides
  HOME_SLOTS.forEach((slot) => {
    ctx.beginPath();
    ctx.arc(slot.x, slot.y, 26, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
    ctx.font = "bold 11px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`P${slot.pos}`, slot.x, slot.y);
  });

  AWAY_SLOTS.forEach((slot) => {
    ctx.beginPath();
    ctx.arc(slot.x, slot.y, 26, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  });

  // Net posts & net mesh in the center
  ctx.fillStyle = "#e2e8f0";
  ctx.fillRect(COURT.netX - 6, COURT.y - 14, 12, 16);
  ctx.fillRect(COURT.netX - 6, COURT.y + COURT.h - 2, 12, 16);

  ctx.strokeStyle = "#f8fafc";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(COURT.netX, COURT.y - 6);
  ctx.lineTo(COURT.netX, COURT.y + COURT.h + 6);
  ctx.stroke();

  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(COURT.netX, COURT.y - 6);
  ctx.lineTo(COURT.netX, COURT.y + COURT.h + 6);
  ctx.stroke();
  ctx.setLineDash([]);

  // Side labels
  ctx.font = "bold 13px Segoe UI, sans-serif";
  ctx.fillStyle = "rgba(255, 255, 255, 0.65)";
  ctx.textAlign = "center";
  ctx.fillText("HOME COURT (6 POSITIONS)", COURT.x + COURT.w * 0.25, COURT.y - 16);
  ctx.fillText("AWAY COURT", COURT.x + COURT.w * 0.75, COURT.y - 16);
}

function drawPlayers(players, isHome) {
  players.forEach((p, idx) => {
    const isSelected = isHome && idx === selectedIndex;

    // Selection ring
    if (isSelected) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius + 7, 0, Math.PI * 2);
      ctx.strokeStyle = "#fbbf24";
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Player shadow
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + p.radius - 2, p.radius * 0.85, 7, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0, 0, 0, 0.3)";
    ctx.fill();

    // Simple player character: jersey body + head
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fillStyle = p.color;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();

    // Small head above jersey
    ctx.beginPath();
    ctx.arc(p.x, p.y - p.radius - 5, 7, 0, Math.PI * 2);
    ctx.fillStyle = isHome ? "#fde68a" : "#fed7aa";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = isHome ? "#1e293b" : "#881337";
    ctx.stroke();

    // Opponent headband to keep teams visually distinct
    if (!isHome) {
      ctx.fillStyle = "#fbbf24";
      ctx.fillRect(p.x - 6, p.y - p.radius - 9, 12, 3);
    }

    // Player number (1 to 6)
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 15px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(isHome ? String(idx + 1) : `A${idx + 1}`, p.x, p.y + 1);

    // Position badge (P1..P6)
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(p.x - 15, p.y + p.radius + 4, 30, 15);
    ctx.fillStyle = isHome ? "#38bdf8" : "#fda4af";
    ctx.font = "bold 10px Segoe UI, sans-serif";
    ctx.fillText(`P${p.pos}`, p.x, p.y + p.radius + 12);
  });
}

function drawBall() {
  // Landing target marker / highlighted interception area for incoming ball
  if (rallyActive && ball.lastTouch === "away" && ball.targetX !== null) {
    if (currentLevel === 1) {
      ctx.beginPath();
      ctx.arc(ball.targetX, ball.targetY, 28, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(34, 197, 94, 0.22)";
      ctx.fill();
      ctx.strokeStyle = "#4ade80";
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = "#dcfce7";
      ctx.font = "bold 10px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("MOVE HERE", ball.targetX, ball.targetY + 38);
    } else {
      ctx.beginPath();
      ctx.arc(ball.targetX, ball.targetY, 18, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(251, 191, 36, 0.75)";
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // Motion trail
  ball.trail.forEach((pt, i) => {
    const alpha = ((i + 1) / ball.trail.length) * 0.35;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, ball.radius * 0.55, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(254, 240, 138, ${alpha})`;
    ctx.fill();
  });

  // Shadow on court
  const shadowScale = Math.max(0.45, 1 - ball.z / 160);
  ctx.beginPath();
  ctx.ellipse(
    ball.x,
    ball.y + 8,
    ball.radius * shadowScale,
    ball.radius * 0.45 * shadowScale,
    0,
    0,
    Math.PI * 2
  );
  ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
  ctx.fill();

  // Volleyball drawn above shadow by ball.z
  const drawY = ball.y - ball.z;
  ctx.beginPath();
  ctx.arc(ball.x, drawY, ball.radius, 0, Math.PI * 2);
  ctx.fillStyle = "#fef08a";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#1e293b";
  ctx.stroke();

  // Volleyball seam lines
  ctx.beginPath();
  ctx.arc(ball.x, drawY, ball.radius * 0.72, -0.4, 2.2);
  ctx.strokeStyle = "#0284c7";
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawBanner() {
  if (messageTimer > 0) {
    messageTimer -= 1;
    ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
    ctx.fillRect(canvas.width / 2 - 190, 12, 380, 30);
    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(canvas.width / 2 - 190, 12, 380, 30);

    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 13px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(messageText, canvas.width / 2, 27);
  }
}

function drawSelectedHud() {
  const p = homePlayers[selectedIndex];
  const rowLabel = p.x >= COURT.netX - COURT.attackOffset ? "FRONT ROW" : "BACK ROW";
  const lvlPart =
    currentLevel === 1
      ? `  |  Score: ${homeScore}/${LEVEL1_TARGET}  |  Time: ${timeLeft}s`
      : `  |  Env: ${envMode}  |  Moves: ${movesLeft}`;
  const text = `Selected: #${selectedIndex + 1} (P${p.pos} - ${rowLabel})${lvlPart}`;

  ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
  ctx.fillRect(COURT.x, 12, 460, 26);
  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(COURT.x, 12, 460, 26);

  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 11.5px Segoe UI, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(text, COURT.x + 10, 25);
}

function drawHitEffects() {
  for (let i = hitEffects.length - 1; i >= 0; i--) {
    const fx = hitEffects[i];
    ctx.save();
    ctx.globalAlpha = fx.alpha;
    ctx.beginPath();
    ctx.arc(fx.x, fx.y, fx.radius, 0, Math.PI * 2);
    ctx.strokeStyle = fx.color;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = fx.color;
    ctx.font = "bold 14px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(fx.text, fx.x, fx.y - fx.radius - 6);
    ctx.restore();

    fx.radius += 1.6;
    fx.alpha -= 0.035;
    if (fx.alpha <= 0) {
      hitEffects.splice(i, 1);
    }
  }
}

function gameLoop() {
  updateGame();
  drawCourt();
  drawPlayers(homePlayers, true);
  drawPlayers(awayPlayers, false);
  drawBall();
  drawHitEffects();
  drawSelectedHud();
  drawBanner();
  requestAnimationFrame(gameLoop);
}

// Event listeners
window.addEventListener("keydown", (e) => {
  keys[e.code] = true;
  if (e.code === "Space") {
    e.preventDefault();
    serveBall();
  } else if (e.code === "KeyR") {
    rotateHomeTeam();
  } else if (e.key >= "1" && e.key <= "6") {
    const posNum = Number(e.key);
    const idx = homePlayers.findIndex((p) => p.pos === posNum);
    if (idx !== -1) selectedIndex = idx;
  }
});

window.addEventListener("keyup", (e) => {
  keys[e.code] = false;
});

let isDraggingPlayer = false;

function getCanvasCoords(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) * (canvas.width / rect.width),
    y: (e.clientY - rect.top) * (canvas.height / rect.height),
  };
}

canvas.addEventListener("mousedown", (e) => {
  const { x, y } = getCanvasCoords(e);
  homePlayers.forEach((p, idx) => {
    if (Math.hypot(x - p.x, y - p.y) <= p.radius + 8) {
      selectedIndex = idx;
      isDraggingPlayer = true;
      canvas.style.cursor = "grabbing";
      showBanner(`Selected Player #${idx + 1} (P${p.pos} - ${p.role})`, 60);
    }
  });
});

canvas.addEventListener("mousemove", (e) => {
  const { x, y } = getCanvasCoords(e);
  if (!isDraggingPlayer) {
    const hovering = homePlayers.some((p) => Math.hypot(x - p.x, y - p.y) <= p.radius + 8);
    canvas.style.cursor = hovering ? "grab" : "default";
    return;
  }
  const p = homePlayers[selectedIndex];
  p.x = Math.max(COURT.x + 18, Math.min(COURT.netX - 24, x));
  p.y = Math.max(COURT.y + 18, Math.min(COURT.y + COURT.h - 18, y));
});

window.addEventListener("mouseup", () => {
  if (isDraggingPlayer) {
    checkFormation();
    useLevel2Move();
  }
  isDraggingPlayer = false;
  canvas.style.cursor = "default";
});

canvas.addEventListener("mouseleave", () => {
  isDraggingPlayer = false;
  canvas.style.cursor = "default";
});

function restartLevel() {
  homeScore = 0;
  awayScore = 0;
  rallyActive = false;
  levelEnded = false;
  formationRewarded = false;
  envMode = "NORMAL";
  movesLeft = LEVEL2_MAX_MOVES;
  timeLeft = LEVEL1_TIME_LIMIT;
  ball.targetX = null;
  ball.targetY = null;
  ball.trail = [];
  ball.swerveY = 0;
  levelCompleteScreen.classList.add("hidden");
  if (roundRestartTimer) {
    clearTimeout(roundRestartTimer);
    roundRestartTimer = null;
  }
  resetPositions();
  placeBallAtServer();
  updateScoreboard(`LVL ${currentLevel} • READY`);
  if (currentLevel === 1) {
    startLevel1Timer();
    showBanner("Level 1 Restarted! Arrange players & press SPACE!", 110);
  } else {
    stopLevelTimer();
    showBanner("Level 2 Restarted! 12 Moves Limit! Press SPACE!", 130);
  }
}

serveBtn.addEventListener("click", () => {
  playSound("click");
  serveBall();
});
rotateBtn.addEventListener("click", () => {
  playSound("click");
  rotateHomeTeam();
});
muteBtn.addEventListener("click", () => {
  isMuted = !isMuted;
  muteBtn.textContent = isMuted ? "🔇 Muted" : "🔊 Sound";
  if (!isMuted) playSound("click");
});
resetBtn.addEventListener("click", () => {
  playSound("click");
  restartLevel();
});

function syncLevel2LockState() {
  const descEl = level2Btn.querySelector(".level-desc");
  if (level2Unlocked) {
    level2Btn.classList.remove("locked");
    descEl.textContent = "Pro • Fast Rally";
  } else {
    level2Btn.classList.add("locked");
    descEl.textContent = "🔒 Complete Level 1";
  }
}

function selectLevel(level) {
  if (level === 2 && !level2Unlocked) {
    return;
  }
  currentLevel = level;
  level1Btn.classList.toggle("active", level === 1);
  level2Btn.classList.toggle("active", level === 2);
}

level1Btn.addEventListener("click", () => selectLevel(1));
level2Btn.addEventListener("click", () => selectLevel(2));

continueLevel2Btn.addEventListener("click", () => {
  levelCompleteScreen.classList.add("hidden");
  selectLevel(2);
  restartLevel();
});

playAgainBtn.addEventListener("click", () => {
  playSound("click");
  levelCompleteScreen.classList.add("hidden");
  restartLevel();
});

mainMenuBtn.addEventListener("click", () => {
  playSound("click");
  stopLevelTimer();
  rallyActive = false;
  gameStarted = false;
  levelEnded = false;
  levelCompleteScreen.classList.add("hidden");
  homeScreen.classList.remove("hidden");
  syncLevel2LockState();
});

syncLevel2LockState();

startGameBtn.addEventListener("click", () => {
  gameStarted = true;
  homeScreen.classList.add("hidden");
  homeScore = 0;
  awayScore = 0;
  rallyActive = false;
  resetPositions();
  placeBallAtServer();
  updateScoreboard(`LVL ${currentLevel} • READY`);
  if (currentLevel === 1) {
    startLevel1Timer();
    showBanner("Step 1: Arrange Players 1-6 (Front: P2-P4, Back: P1,P5,P6). Press SPACE!", 160);
  } else {
    stopLevelTimer();
    movesLeft = LEVEL2_MAX_MOVES;
    showBanner("Level 2 (Pro): 12 Moves Limit! Fast shots & sharp angles!", 130);
  }
});

updateScoreboard("READY");
placeBallAtServer();
gameLoop();
