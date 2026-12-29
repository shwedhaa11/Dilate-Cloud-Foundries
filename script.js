/* ============================================================================
 * Dilate Cloud Foundries — 2D Sky-Forge Arcade Game
 * Pure HTML / CSS / JavaScript (Canvas 2D + Procedural Web Audio)
 * ============================================================================ */
(() => {
  'use strict';

  // --------------------------------------------------------------------------
  // 1. CONFIGURATION & CONSTANTS
  // --------------------------------------------------------------------------
  const STORAGE_KEY = 'dilate_cloud_foundries_best_v1';

  const CONFIG = {
    maxDelta: 0.05,            // Clamp frame dt (seconds) to avoid physics spikes
    playerMaxHp: 3,
    playerRadius: 16,
    playerAccel: 2100,
    playerMaxSpeed: 430,
    playerDrag: 5.2,
    playerFireRate: 0.145,     // Seconds between forge bolts
    bulletSpeed: 880,
    bulletLife: 1.25,
    comboDuration: 3.4,
    dilationMaxEnergy: 100,
    dilationDrainRate: 28,     // Energy per second while active
    dilationRechargeRate: 20,  // Energy per second while inactive
    dilationMinRestart: 20,    // Threshold to unlock after draining dry
    dilationTimeScale: 0.25,   // Time multiplier inside the dilation ring
    grazeRadius: 34,
    shiftBaseQuota: 10,
    shiftQuotaStep: 4,
  };

  // --------------------------------------------------------------------------
  // 2. DOM REFERENCES
  // --------------------------------------------------------------------------
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

  const dom = {
    hud: document.getElementById('hud'),
    gaugeWrap: document.getElementById('gauge-wrap'),
    score: document.getElementById('hud-score'),
    best: document.getElementById('hud-best'),
    combo: document.getElementById('hud-combo'),
    shift: document.getElementById('hud-shift'),
    shiftBar: document.getElementById('hud-shift-bar'),
    hull: document.getElementById('hud-hull'),
    dilationBar: document.getElementById('hud-dilation-bar'),
    dilationState: document.getElementById('hud-dilation-state'),

    overlayTitle: document.getElementById('overlay-title'),
    overlayPause: document.getElementById('overlay-pause'),
    overlayGameover: document.getElementById('overlay-gameover'),

    titleBest: document.getElementById('title-best'),
    goScore: document.getElementById('go-score'),
    goBest: document.getElementById('go-best'),
    goShift: document.getElementById('go-shift'),
    goKills: document.getElementById('go-kills'),
    newBestBadge: document.getElementById('new-best-badge'),

    btnStart: document.getElementById('btn-start'),
    btnResume: document.getElementById('btn-resume'),
    btnRestartPause: document.getElementById('btn-restart-pause'),
    btnTitlePause: document.getElementById('btn-title-pause'),
    btnRetry: document.getElementById('btn-retry'),
    btnTitleGo: document.getElementById('btn-title-go'),
    btnPause: document.getElementById('btn-pause'),
    btnMute: document.getElementById('btn-mute'),
    iconSoundOn: document.getElementById('icon-sound-on'),
    iconSoundOff: document.getElementById('icon-sound-off'),
  };

  // --------------------------------------------------------------------------
  // 3. SAFE STORAGE HELPERS
  // --------------------------------------------------------------------------
  function loadBestScore() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? parseInt(raw, 10) : 0;
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch {
      return 0;
    }
  }

  function saveBestScore(value) {
    try {
      window.localStorage.setItem(STORAGE_KEY, String(Math.floor(value)));
    } catch {
      // Ignore storage errors in restricted environments
    }
  }

  // --------------------------------------------------------------------------
  // 4. PROCEDURAL WEB AUDIO ENGINE
  // --------------------------------------------------------------------------
  const audio = {
    ctx: null,
    muted: false,
    dilationGain: null,
    dilationOsc: null,

    ensure() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        try {
          this.ctx = new AudioCtx();
        } catch {
          return null;
        }
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    },

    toggleMute() {
      this.muted = !this.muted;
      dom.iconSoundOn.classList.toggle('hidden', this.muted);
      dom.iconSoundOff.classList.toggle('hidden', !this.muted);
      if (this.muted && this.dilationGain && this.ctx) {
        this.dilationGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      }
    },

    playTone({ type = 'triangle', freq = 440, endFreq = null, duration = 0.12, gain = 0.08, delay = 0 }) {
      const ac = this.ensure();
      if (!ac) return;
      const now = ac.currentTime + delay;
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freq), now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
      }
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(gain, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(g);
      g.connect(ac.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    },

    playShot() {
      this.playTone({ type: 'triangle', freq: 520, endFreq: 190, duration: 0.07, gain: 0.045 });
    },

    playEnemyHit(dilated) {
      this.playTone({
        type: 'square',
        freq: dilated ? 420 : 210,
        endFreq: dilated ? 680 : 120,
        duration: 0.06,
        gain: 0.032,
      });
    },

    playShatter(dilated) {
      this.playTone({
        type: dilated ? 'triangle' : 'sawtooth',
        freq: dilated ? 640 : 190,
        endFreq: dilated ? 140 : 52,
        duration: dilated ? 0.22 : 0.18,
        gain: dilated ? 0.085 : 0.07,
      });
      if (dilated) {
        this.playTone({ type: 'sine', freq: 960, endFreq: 1440, duration: 0.14, gain: 0.05 });
      }
    },

    playIngot(combo) {
      const base = 460 + Math.min(combo, 12) * 38;
      this.playTone({ type: 'sine', freq: base, endFreq: base * 1.25, duration: 0.11, gain: 0.065 });
      this.playTone({ type: 'triangle', freq: base * 1.5, duration: 0.14, gain: 0.035, delay: 0.035 });
    },

    playGraze() {
      this.playTone({ type: 'sine', freq: 980, endFreq: 1320, duration: 0.06, gain: 0.03 });
    },

    playPlayerHit() {
      this.playTone({ type: 'sawtooth', freq: 165, endFreq: 48, duration: 0.3, gain: 0.11 });
      this.playTone({ type: 'square', freq: 110, endFreq: 42, duration: 0.26, gain: 0.06, delay: 0.04 });
    },

    playShiftUp() {
      this.playTone({ type: 'triangle', freq: 392, duration: 0.16, gain: 0.07, delay: 0 });
      this.playTone({ type: 'triangle', freq: 523.25, duration: 0.18, gain: 0.07, delay: 0.09 });
      this.playTone({ type: 'sine', freq: 783.99, duration: 0.28, gain: 0.08, delay: 0.18 });
    },

    updateDilationHum(active, intensity) {
      if (this.muted || (!active && !this.dilationGain)) return;
      const ac = this.ensure();
      if (!ac) return;

      if (!this.dilationOsc) {
        this.dilationOsc = ac.createOscillator();
        this.dilationGain = ac.createGain();
        this.dilationOsc.type = 'sine';
        this.dilationOsc.frequency.value = 108;
        this.dilationGain.gain.value = 0;
        this.dilationOsc.connect(this.dilationGain);
        this.dilationGain.connect(ac.destination);
        this.dilationOsc.start();
      }

      const targetGain = active ? Math.min(0.055, intensity * 0.055) : 0;
      const targetFreq = active ? 96 + intensity * 38 : 90;
      this.dilationGain.gain.setTargetAtTime(targetGain, ac.currentTime, 0.08);
      this.dilationOsc.frequency.setTargetAtTime(targetFreq, ac.currentTime, 0.08);
    },
  };

  // --------------------------------------------------------------------------
  // 5. VIEWPORT & HIGH-DPI CANVAS SIZING
  // --------------------------------------------------------------------------
  const view = {
    width: 1280,
    height: 720,
    dpr: 1,
  };

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(320, Math.round(rect.width || window.innerWidth));
    const height = Math.max(240, Math.round(rect.height || window.innerHeight));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    view.width = width;
    view.height = height;
    view.dpr = dpr;

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Scale dilation radius nicely to viewport
    if (gameState && gameState.dilation) {
      gameState.dilation.maxRadius = clamp(Math.min(width, height) * 0.34, 170, 270);
    }

    // Keep player inside resized viewport
    if (gameState && gameState.player) {
      const margin = gameState.player.radius + 14;
      gameState.player.x = clamp(gameState.player.x, margin, width - margin);
      gameState.player.y = clamp(gameState.player.y, margin, height - margin);
    }
  }

  // --------------------------------------------------------------------------
  // 6. UTILITY HELPERS
  // --------------------------------------------------------------------------
  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function distSq(ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    return dx * dx + dy * dy;
  }

  function pad2(n) {
    return String(Math.max(1, Math.floor(n))).padStart(2, '0');
  }

  function isInsideDilation(x, y) {
    const d = gameState.dilation;
    if (d.radius < 12) return false;
    return distSq(x, y, gameState.player.x, gameState.player.y) <= d.radius * d.radius;
  }

  // --------------------------------------------------------------------------
  // 7. MAIN GAME STATE
  // --------------------------------------------------------------------------
  function createInitialState() {
    const best = loadBestScore();
    return {
      phase: 'title',          // 'title' | 'playing' | 'paused' | 'gameover'
      score: 0,
      bestScore: best,
      newBest: false,
      shift: 1,
      shiftProgress: 0,
      shiftQuota: CONFIG.shiftBaseQuota,
      combo: 0,
      comboTimer: 0,
      maxCombo: 0,

      time: 0,
      lastTimestamp: 0,
      rafId: 0,
      hitStop: 0,
      shake: 0,

      stats: {
        kills: 0,
        ingots: 0,
        grazes: 0,
      },

      dilation: {
        active: false,
        radius: 0,
        maxRadius: 230,
        energy: CONFIG.dilationMaxEnergy,
        maxEnergy: CONFIG.dilationMaxEnergy,
        alpha: 0,
        cooldownLock: false,
        timeScale: CONFIG.dilationTimeScale,
      },

      player: {
        x: view.width * 0.5,
        y: view.height * 0.52,
        vx: 0,
        vy: 0,
        radius: CONFIG.playerRadius,
        aimAngle: -Math.PI * 0.5,
        hp: CONFIG.playerMaxHp,
        maxHp: CONFIG.playerMaxHp,
        invulnTimer: 0,
        fireCooldown: 0,
        bank: 0,
        thrusterPulse: 0,
      },

      entities: {
        bullets: [],
        enemyBullets: [],
        enemies: [],
        ingots: [],
        rings: [],
      },

      particles: [],
      floatingTexts: [],

      spawners: {
        enemyTimer: 0.75,
        ingotTimer: 2.2,
      },

      background: {
        stars: [],
        clouds: [],
        foundries: [],
        embers: [],
      },

      input: {
        keys: Object.create(null),
        mouseX: view.width * 0.5,
        mouseY: view.height * 0.25,
        mouseMoved: false,
        mouseFire: false,
        mouseDilate: false,
        touchId: null,
        touchLastX: 0,
        touchLastY: 0,
      },

      hudCache: {
        score: -1,
        best: -1,
        combo: -1,
        shift: -1,
        shiftPct: -1,
        hp: -1,
        dilPct: -1,
        dilLabel: '',
      },
    };
  }

  const gameState = createInitialState();

  // --------------------------------------------------------------------------
  // 8. BACKGROUND WORLD GENERATION
  // --------------------------------------------------------------------------
  function initBackground() {
    const bg = gameState.background;
    bg.stars = [];
    bg.clouds = [];
    bg.foundries = [];
    bg.embers = [];

    // Subtle high-altitude stars
    for (let i = 0; i < 42; i++) {
      bg.stars.push({
        x: Math.random(),
        y: rand(0.02, 0.52),
        size: rand(0.8, 2.0),
        phase: rand(0, Math.PI * 2),
        speed: rand(0.5, 1.4),
      });
    }

    // Distant floating cloud foundry silhouettes
    const foundryCount = 5;
    for (let i = 0; i < foundryCount; i++) {
      const w = rand(110, 195);
      const h = rand(65, 125);
      bg.foundries.push({
        x: (i / foundryCount) * (view.width + 320) - 160 + rand(-40, 40),
        yOffset: rand(0.58, 0.72),
        w,
        h,
        stacks: Math.floor(rand(2, 4)),
        speed: rand(7, 13),
        glowPhase: rand(0, Math.PI * 2),
      });
    }

    // 3 parallax cloud strata
    const layers = [
      { count: 7, speed: 12, yMin: 0.22, yMax: 0.58, scaleMin: 0.65, scaleMax: 0.95, alpha: 0.24 },
      { count: 8, speed: 24, yMin: 0.45, yMax: 0.80, scaleMin: 0.9, scaleMax: 1.35, alpha: 0.34 },
      { count: 6, speed: 40, yMin: 0.76, yMax: 0.96, scaleMin: 1.25, scaleMax: 1.75, alpha: 0.48 },
    ];
    layers.forEach((layer, layerIndex) => {
      for (let i = 0; i < layer.count; i++) {
        bg.clouds.push({
          layer: layerIndex,
          x: Math.random() * (view.width + 420) - 210,
          yNorm: rand(layer.yMin, layer.yMax),
          rx: rand(95, 165) * layer.scaleMax * 0.72,
          ry: rand(26, 48) * layer.scaleMax * 0.75,
          speed: layer.speed * rand(0.85, 1.2),
          alpha: layer.alpha,
          puffs: [
            { ox: -0.45, oy: 0.08, s: rand(0.55, 0.75) },
            { ox: -0.15, oy: -0.22, s: rand(0.68, 0.9) },
            { ox: 0.2, oy: -0.14, s: rand(0.62, 0.85) },
            { ox: 0.48, oy: 0.12, s: rand(0.5, 0.7) },
          ],
        });
      }
    });

    // Ambient warm foundry embers rising from below
    for (let i = 0; i < 46; i++) {
      bg.embers.push({
        x: Math.random() * view.width,
        y: Math.random() * view.height,
        vx: rand(-16, 22),
        vy: rand(-55, -18),
        size: rand(1.1, 2.8),
        alpha: rand(0.25, 0.8),
        hue: Math.random() > 0.3 ? 'amber' : 'cyan',
        phase: rand(0, Math.PI * 2),
      });
    }
  }

  // --------------------------------------------------------------------------
  // 9. STATE TRANSITIONS & OVERLAYS
  // --------------------------------------------------------------------------
  function syncOverlays() {
    const p = gameState.phase;
    dom.overlayTitle.classList.toggle('visible', p === 'title');
    dom.overlayTitle.setAttribute('aria-hidden', String(p !== 'title'));

    dom.overlayPause.classList.toggle('visible', p === 'paused');
    dom.overlayPause.setAttribute('aria-hidden', String(p !== 'paused'));

    dom.overlayGameover.classList.toggle('visible', p === 'gameover');
    dom.overlayGameover.setAttribute('aria-hidden', String(p !== 'gameover'));

    const showHud = p === 'playing' || p === 'paused';
    dom.hud.classList.toggle('visible', showHud);
    dom.hud.setAttribute('aria-hidden', String(!showHud));
    dom.gaugeWrap.classList.toggle('visible', showHud);
    dom.gaugeWrap.setAttribute('aria-hidden', String(!showHud));

    dom.titleBest.textContent = String(gameState.bestScore);
  }

  function resetRunState() {
    gameState.score = 0;
    gameState.newBest = false;
    gameState.shift = 1;
    gameState.shiftProgress = 0;
    gameState.shiftQuota = CONFIG.shiftBaseQuota;
    gameState.combo = 0;
    gameState.comboTimer = 0;
    gameState.maxCombo = 0;
    gameState.hitStop = 0;
    gameState.shake = 0;

    gameState.stats.kills = 0;
    gameState.stats.ingots = 0;
    gameState.stats.grazes = 0;

    gameState.dilation.active = false;
    gameState.dilation.radius = 0;
    gameState.dilation.alpha = 0;
    gameState.dilation.energy = CONFIG.dilationMaxEnergy;
    gameState.dilation.cooldownLock = false;

    const pl = gameState.player;
    pl.x = view.width * 0.5;
    pl.y = view.height * 0.56;
    pl.vx = 0;
    pl.vy = 0;
    pl.aimAngle = -Math.PI * 0.5;
    pl.hp = CONFIG.playerMaxHp;
    pl.invulnTimer = 1.1;
    pl.fireCooldown = 0;
    pl.bank = 0;

    gameState.entities.bullets.length = 0;
    gameState.entities.enemyBullets.length = 0;
    gameState.entities.enemies.length = 0;
    gameState.entities.ingots.length = 0;
    gameState.entities.rings.length = 0;
    gameState.particles.length = 0;
    gameState.floatingTexts.length = 0;

    gameState.spawners.enemyTimer = 0.65;
    gameState.spawners.ingotTimer = 1.8;

    // Seed an inviting first pair of ingots and one gentle ring
    spawnIngot(view.width * 0.36, view.height * 0.34);
    spawnIngot(view.width * 0.64, view.height * 0.34);
    spawnRing(pl.x, pl.y, 120, '#5ce6ff', 0.55);

    // Force fresh HUD sync
    gameState.hudCache.score = -1;
    gameState.hudCache.hp = -1;
    gameState.hudCache.shift = -1;
    gameState.hudCache.combo = -1;
  }

  function startGame() {
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
    audio.ensure();
    resetRunState();
    gameState.phase = 'playing';
    syncOverlays();
    updateHud(true);
    audio.playShiftUp();
  }

  function togglePause() {
    if (gameState.phase === 'playing') {
      gameState.phase = 'paused';
      gameState.dilation.active = false;
      audio.updateDilationHum(false, 0);
      syncOverlays();
    } else if (gameState.phase === 'paused') {
      gameState.phase = 'playing';
      gameState.lastTimestamp = performance.now();
      syncOverlays();
    }
  }

  function returnToTitle() {
    gameState.phase = 'title';
    gameState.dilation.active = false;
    gameState.dilation.radius = 0;
    gameState.dilation.alpha = 0;
    gameState.entities.bullets.length = 0;
    gameState.entities.enemyBullets.length = 0;
    gameState.entities.enemies.length = 0;
    gameState.entities.ingots.length = 0;
    gameState.floatingTexts.length = 0;
    audio.updateDilationHum(false, 0);
    syncOverlays();
  }

  function endGame() {
    gameState.phase = 'gameover';
    gameState.dilation.active = false;
    audio.updateDilationHum(false, 0);

    if (gameState.score > gameState.bestScore) {
      gameState.bestScore = gameState.score;
      gameState.newBest = true;
      saveBestScore(gameState.bestScore);
    }

    dom.goScore.textContent = String(gameState.score);
    dom.goBest.textContent = String(gameState.bestScore);
    dom.goShift.textContent = pad2(gameState.shift);
    dom.goKills.textContent = String(gameState.stats.kills);
    dom.newBestBadge.classList.toggle('hidden', !gameState.newBest);

    syncOverlays();
  }

  // --------------------------------------------------------------------------
  // 10. ENTITY SPAWNERS & FX HELPERS
  // --------------------------------------------------------------------------
  function spawnRing(x, y, maxRadius, color, duration = 0.45, lineWidth = 2.5) {
    gameState.entities.rings.push({
      x,
      y,
      r: 8,
      maxRadius,
      color,
      life: duration,
      maxLife: duration,
      lineWidth,
    });
  }

  function spawnParticles(x, y, count, color, speedMin = 60, speedMax = 240, sizeMin = 2, sizeMax = 5, lifeMin = 0.25, lifeMax = 0.65) {
    for (let i = 0; i < count; i++) {
      const a = rand(0, Math.PI * 2);
      const sp = rand(speedMin, speedMax);
      gameState.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: rand(sizeMin, sizeMax),
        color,
        life: rand(lifeMin, lifeMax),
        maxLife: lifeMax,
        drag: rand(1.8, 3.8),
      });
    }
  }

  function spawnFloatingText(x, y, text, color = '#ffd166', size = 15) {
    gameState.floatingTexts.push({
      x,
      y,
      vy: -56,
      text,
      color,
      size,
      life: 0.78,
      maxLife: 0.78,
    });
  }

  function addScore(points, x, y, labelColor = '#ffd166', bumpCombo = false) {
    if (bumpCombo) {
      gameState.combo = Math.min(25, gameState.combo + 1);
      gameState.comboTimer = CONFIG.comboDuration;
      if (gameState.combo > gameState.maxCombo) {
        gameState.maxCombo = gameState.combo;
      }
    }
    const mult = Math.max(1, 1 + Math.floor(gameState.combo / 3));
    const total = Math.round(points * mult);
    gameState.score += total;
    if (gameState.score > gameState.bestScore) {
      gameState.bestScore = gameState.score;
      gameState.newBest = true;
      saveBestScore(gameState.bestScore);
    }
    spawnFloatingText(x, y, `+${total}`, labelColor, mult > 1 ? 16 : 14);
  }

  function spawnEdgePoint(margin = 44) {
    const side = Math.floor(Math.random() * 4);
    const w = view.width;
    const h = view.height;
    if (side === 0) return { x: rand(40, w - 40), y: -margin };
    if (side === 1) return { x: w + margin, y: rand(50, h - 50) };
    if (side === 2) return { x: rand(40, w - 40), y: h + margin };
    return { x: -margin, y: rand(50, h - 50) };
  }

  function spawnEnemy(forcedType = null, pos = null) {
    const shift = gameState.shift;
    let type = forcedType;
    if (!type) {
      const roll = Math.random();
      if (shift >= 3 && roll > 0.80) type = 'siphon';
      else if (shift >= 2 && roll > 0.56) type = 'anvil';
      else if (roll > 0.68) type = 'turret';
      else type = 'cinder';
    }

    const p = pos || spawnEdgePoint(48);
    const pl = gameState.player;
    const angle = Math.atan2(pl.y - p.y, pl.x - p.x);

    if (type === 'cinder') {
      const speed = rand(82, 128) + shift * 7;
      gameState.entities.enemies.push({
        type: 'cinder',
        x: p.x,
        y: p.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 17,
        hp: 2,
        maxHp: 2,
        speed,
        score: 100,
        hitFlash: 0,
        phase: rand(0, Math.PI * 2),
        dilated: false,
      });
    } else if (type === 'turret') {
      const destX = clamp(rand(110, view.width - 110), 90, view.width - 90);
      const destY = clamp(rand(110, view.height - 150), 90, view.height - 130);
      gameState.entities.enemies.push({
        type: 'turret',
        x: p.x,
        y: p.y,
        vx: 0,
        vy: 0,
        destX,
        destY,
        radius: 21,
        hp: 3,
        maxHp: 3,
        score: 180,
        fireTimer: rand(1.1, 1.8),
        charge: 0,
        hitFlash: 0,
        phase: rand(0, Math.PI * 2),
        dilated: false,
      });
    } else if (type === 'anvil') {
      const speed = rand(52, 74) + shift * 4;
      gameState.entities.enemies.push({
        type: 'anvil',
        x: p.x,
        y: p.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 28,
        hp: 5 + Math.floor(shift / 3),
        maxHp: 5 + Math.floor(shift / 3),
        speed,
        score: 260,
        hitFlash: 0,
        rot: rand(0, Math.PI * 2),
        rotSpeed: rand(-1.3, 1.3),
        dilated: false,
      });
    } else if (type === 'siphon') {
      const speed = rand(230, 290) + shift * 8;
      gameState.entities.enemies.push({
        type: 'siphon',
        x: p.x,
        y: p.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 14,
        hp: 2,
        maxHp: 2,
        speed,
        score: 200,
        hitFlash: 0,
        phase: rand(0, Math.PI * 2),
        dilated: false,
      });
    }
  }

  function spawnIngot(x, y) {
    gameState.entities.ingots.push({
      x: clamp(x, 70, view.width - 70),
      y: clamp(y, 95, view.height - 115),
      vx: rand(-24, 24),
      vy: rand(-24, 24),
      radius: 11,
      life: 11,
      phase: rand(0, Math.PI * 2),
      value: 150,
    });
  }

  function advanceShiftProgress(amount) {
    gameState.shiftProgress += amount;
    if (gameState.shiftProgress >= gameState.shiftQuota) {
      gameState.shift += 1;
      gameState.shiftProgress -= gameState.shiftQuota;
      gameState.shiftQuota = CONFIG.shiftBaseQuota + (gameState.shift - 1) * CONFIG.shiftQuotaStep;

      // Clear enemy bolts into rewarding sparks on shift completion
      for (let i = gameState.entities.enemyBullets.length - 1; i >= 0; i--) {
        const b = gameState.entities.enemyBullets[i];
        spawnParticles(b.x, b.y, 4, '#5ce6ff', 40, 120, 1.8, 3.5, 0.2, 0.45);
      }
      gameState.entities.enemyBullets.length = 0;

      // Restore 1 hull integrity pip if damaged
      if (gameState.player.hp < gameState.player.maxHp) {
        gameState.player.hp += 1;
      }

      // Bonus pressure refill
      gameState.dilation.energy = Math.min(gameState.dilation.maxEnergy, gameState.dilation.energy + 35);
      gameState.dilation.cooldownLock = false;

      spawnRing(gameState.player.x, gameState.player.y, Math.max(view.width, view.height) * 0.55, '#ffd166', 0.75, 4);
      spawnFloatingText(gameState.player.x, gameState.player.y - 38, `SHIFT ${pad2(gameState.shift)}`, '#5ce6ff', 22);
      audio.playShiftUp();
    }
  }

  // --------------------------------------------------------------------------
  // 11. INPUT HANDLING
  // --------------------------------------------------------------------------
  function bindEvents() {
    window.addEventListener('resize', resizeCanvas);

    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }
      gameState.input.keys[code] = true;

      if (code === 'KeyM') {
        audio.toggleMute();
      } else if (code === 'KeyP' || code === 'Escape') {
        if (gameState.phase === 'playing' || gameState.phase === 'paused') {
          togglePause();
        }
      } else if (code === 'Enter') {
        if (gameState.phase === 'title' || gameState.phase === 'gameover') {
          startGame();
        } else if (gameState.phase === 'paused') {
          togglePause();
        }
      } else if (code === 'KeyR' && gameState.phase === 'gameover') {
        startGame();
      }
    });

    window.addEventListener('keyup', (e) => {
      gameState.input.keys[e.code] = false;
    });

    window.addEventListener('blur', () => {
      gameState.input.keys = Object.create(null);
      gameState.input.mouseFire = false;
      gameState.input.mouseDilate = false;
      if (gameState.phase === 'playing') {
        togglePause();
      }
    });

    canvas.addEventListener('mousemove', (e) => {
      const rect = canvas.getBoundingClientRect();
      gameState.input.mouseX = e.clientX - rect.left;
      gameState.input.mouseY = e.clientY - rect.top;
      gameState.input.mouseMoved = true;
    });

    canvas.addEventListener('mousedown', (e) => {
      if (gameState.phase !== 'playing') return;
      audio.ensure();
      if (e.button === 0) gameState.input.mouseFire = true;
      if (e.button === 2) gameState.input.mouseDilate = true;
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) gameState.input.mouseFire = false;
      if (e.button === 2) gameState.input.mouseDilate = false;
    });

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // Simple touch drag-to-pilot + auto-fire on touch devices
    canvas.addEventListener('touchstart', (e) => {
      if (gameState.phase !== 'playing' || e.changedTouches.length === 0) return;
      audio.ensure();
      const t = e.changedTouches[0];
      gameState.input.touchId = t.identifier;
      gameState.input.touchLastX = t.clientX;
      gameState.input.touchLastY = t.clientY;
      gameState.input.mouseFire = true;
      if (e.touches.length >= 2) {
        gameState.input.mouseDilate = true;
      }
    }, { passive: true });

    canvas.addEventListener('touchmove', (e) => {
      if (gameState.phase !== 'playing' || gameState.input.touchId === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === gameState.input.touchId) {
          const dx = t.clientX - gameState.input.touchLastX;
          const dy = t.clientY - gameState.input.touchLastY;
          gameState.input.touchLastX = t.clientX;
          gameState.input.touchLastY = t.clientY;
          const pl = gameState.player;
          pl.x = clamp(pl.x + dx * 1.15, pl.radius + 14, view.width - pl.radius - 14);
          pl.y = clamp(pl.y + dy * 1.15, pl.radius + 14, view.height - pl.radius - 14);
        }
      }
    }, { passive: true });

    canvas.addEventListener('touchend', (e) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === gameState.input.touchId) {
          gameState.input.touchId = null;
          gameState.input.mouseFire = false;
          gameState.input.mouseDilate = false;
        }
      }
    }, { passive: true });

    // UI Buttons
    dom.btnStart.addEventListener('click', startGame);
    dom.btnResume.addEventListener('click', togglePause);
    dom.btnRestartPause.addEventListener('click', startGame);
    dom.btnTitlePause.addEventListener('click', returnToTitle);
    dom.btnRetry.addEventListener('click', startGame);
    dom.btnTitleGo.addEventListener('click', returnToTitle);
    dom.btnPause.addEventListener('click', togglePause);
    dom.btnMute.addEventListener('click', () => audio.toggleMute());
  }

  // --------------------------------------------------------------------------
  // 12. SIMULATION UPDATE
  // --------------------------------------------------------------------------
  function updateBackground(dt) {
    const bg = gameState.background;
    const dilationFactor = gameState.dilation.active ? 0.52 : 1;

    for (let i = 0; i < bg.foundries.length; i++) {
      const f = bg.foundries[i];
      f.x -= f.speed * dt * dilationFactor;
      f.glowPhase += dt * 1.8;
      if (f.x + f.w < -120) {
        f.x = view.width + rand(60, 180);
        f.yOffset = rand(0.58, 0.72);
      }
    }

    for (let i = 0; i < bg.clouds.length; i++) {
      const c = bg.clouds[i];
      c.x -= c.speed * dt * dilationFactor;
      if (c.x + c.rx * 1.4 < -120) {
        c.x = view.width + c.rx * 1.3 + rand(40, 160);
      }
    }

    for (let i = 0; i < bg.embers.length; i++) {
      const e = bg.embers[i];
      const slow = isInsideDilation(e.x, e.y) ? 0.28 : 1;
      e.x += (e.vx + Math.sin(gameState.time * 1.7 + e.phase) * 14) * dt * slow;
      e.y += e.vy * dt * slow;
      if (e.y < -16 || e.x < -20 || e.x > view.width + 20) {
        e.x = Math.random() * view.width;
        e.y = view.height + rand(6, 24);
      }
    }
  }

  function updatePlayer(dt) {
    const pl = gameState.player;
    const keys = gameState.input.keys;

    let ix = 0;
    let iy = 0;
    if (keys.KeyA || keys.ArrowLeft) ix -= 1;
    if (keys.KeyD || keys.ArrowRight) ix += 1;
    if (keys.KeyW || keys.ArrowUp) iy -= 1;
    if (keys.KeyS || keys.ArrowDown) iy += 1;

    if (ix !== 0 || iy !== 0) {
      const len = Math.hypot(ix, iy);
      ix /= len;
      iy /= len;
      pl.vx += ix * CONFIG.playerAccel * dt;
      pl.vy += iy * CONFIG.playerAccel * dt;
    }

    // Apply atmospheric drag
    const dragFactor = Math.exp(-CONFIG.playerDrag * dt);
    pl.vx *= dragFactor;
    pl.vy *= dragFactor;

    const speed = Math.hypot(pl.vx, pl.vy);
    if (speed > CONFIG.playerMaxSpeed) {
      const s = CONFIG.playerMaxSpeed / speed;
      pl.vx *= s;
      pl.vy *= s;
    }

    pl.x += pl.vx * dt;
    pl.y += pl.vy * dt;

    const marginX = pl.radius + 14;
    const marginTop = pl.radius + 64;
    const marginBottom = pl.radius + 62;
    pl.x = clamp(pl.x, marginX, view.width - marginX);
    pl.y = clamp(pl.y, marginTop, view.height - marginBottom);

    pl.bank = lerp(pl.bank, clamp(pl.vx / CONFIG.playerMaxSpeed, -1, 1), clamp(dt * 10, 0, 1));
    pl.thrusterPulse += dt * 22;

    if (pl.invulnTimer > 0) {
      pl.invulnTimer = Math.max(0, pl.invulnTimer - dt);
    }

    // Determine aim angle (mouse if moved, otherwise nearest enemy, else up)
    if (gameState.input.mouseMoved) {
      pl.aimAngle = Math.atan2(gameState.input.mouseY - pl.y, gameState.input.mouseX - pl.x);
    } else if (gameState.entities.enemies.length > 0) {
      let nearest = null;
      let bestDist = Infinity;
      for (let i = 0; i < gameState.entities.enemies.length; i++) {
        const en = gameState.entities.enemies[i];
        const d = distSq(pl.x, pl.y, en.x, en.y);
        if (d < bestDist) {
          bestDist = d;
          nearest = en;
        }
      }
      if (nearest) {
        pl.aimAngle = Math.atan2(nearest.y - pl.y, nearest.x - pl.x);
      }
    }

    // Firing forge bolts
    pl.fireCooldown = Math.max(0, pl.fireCooldown - dt);
    const wantsFire = gameState.input.mouseFire || keys.KeyF || keys.KeyJ || keys.KeyZ;
    if (wantsFire && pl.fireCooldown <= 0) {
      pl.fireCooldown = CONFIG.playerFireRate;
      const cos = Math.cos(pl.aimAngle);
      const sin = Math.sin(pl.aimAngle);
      const noseX = pl.x + cos * (pl.radius + 6);
      const noseY = pl.y + sin * (pl.radius + 6);

      gameState.entities.bullets.push({
        x: noseX,
        y: noseY,
        vx: cos * CONFIG.bulletSpeed,
        vy: sin * CONFIG.bulletSpeed,
        life: CONFIG.bulletLife,
        radius: 5,
        angle: pl.aimAngle,
      });

      // Tiny muzzle puff
      spawnParticles(noseX, noseY, 2, '#ffd166', 45, 110, 1.5, 2.8, 0.08, 0.18);
      audio.playShot();
    }
  }

  function updateDilation(dt) {
    const d = gameState.dilation;
    const keys = gameState.input.keys;
    const wantsDilate = keys.Space || keys.ShiftLeft || keys.ShiftRight || gameState.input.mouseDilate;

    if (wantsDilate && !d.cooldownLock && d.energy > 0) {
      if (!d.active) {
        spawnRing(gameState.player.x, gameState.player.y, d.maxRadius * 1.05, '#5ce6ff', 0.32, 2.5);
      }
      d.active = true;
      d.energy = Math.max(0, d.energy - CONFIG.dilationDrainRate * dt);
      if (d.energy <= 0) {
        d.active = false;
        d.cooldownLock = true;
        spawnFloatingText(gameState.player.x, gameState.player.y - 26, 'VENTING', '#ff6259', 13);
      }
    } else {
      d.active = false;
      d.energy = Math.min(d.maxEnergy, d.energy + CONFIG.dilationRechargeRate * dt);
      if (d.cooldownLock && d.energy >= CONFIG.dilationMinRestart) {
        d.cooldownLock = false;
      }
    }

    const targetRadius = d.active ? d.maxRadius : 0;
    const targetAlpha = d.active ? 1 : 0;
    const lerpRate = d.active ? 12 : 9;
    d.radius = lerp(d.radius, targetRadius, clamp(dt * lerpRate, 0, 1));
    d.alpha = lerp(d.alpha, targetAlpha, clamp(dt * lerpRate, 0, 1));

    audio.updateDilationHum(d.active, d.alpha);
  }

  function damagePlayer(sourceX, sourceY) {
    const pl = gameState.player;
    if (pl.invulnTimer > 0) return;

    pl.hp = Math.max(0, pl.hp - 1);
    pl.invulnTimer = 1.65;
    gameState.combo = 0;
    gameState.comboTimer = 0;
    gameState.hitStop = 0.085;
    gameState.shake = 14;

    // Knockback away from impact
    const ang = Math.atan2(pl.y - sourceY, pl.x - sourceX);
    pl.vx += Math.cos(ang) * 320;
    pl.vy += Math.sin(ang) * 320;

    spawnParticles(pl.x, pl.y, 20, '#ff8e47', 100, 320, 2, 5.5, 0.25, 0.65);
    spawnRing(pl.x, pl.y, 130, '#ff6259', 0.4, 3.5);
    audio.playPlayerHit();

    if (pl.hp <= 0) {
      endGame();
    }
  }

  function destroyEnemy(index, dilatedKill) {
    const en = gameState.entities.enemies[index];
    gameState.entities.enemies.splice(index, 1);

    gameState.stats.kills += 1;
    advanceShiftProgress(1);

    const pts = dilatedKill ? en.score * 2 : en.score;
    addScore(pts, en.x, en.y, dilatedKill ? '#5ce6ff' : '#ffd166', true);

    if (dilatedKill) {
      gameState.dilation.energy = Math.min(gameState.dilation.maxEnergy, gameState.dilation.energy + 9);
      spawnRing(en.x, en.y, en.radius * 3.1, '#5ce6ff', 0.36, 2.5);
      spawnParticles(en.x, en.y, 18, '#5ce6ff', 80, 280, 2, 5, 0.25, 0.62);
      spawnParticles(en.x, en.y, 8, '#ffd166', 60, 210, 2, 4.5, 0.22, 0.52);
    } else {
      spawnRing(en.x, en.y, en.radius * 2.5, '#ff9a44', 0.32, 2.2);
      spawnParticles(en.x, en.y, 14, '#ff9a44', 70, 250, 2, 4.8, 0.22, 0.55);
    }

    // Anvil splits into 2 sparks UNLESS shattered inside the Dilation Field!
    if (en.type === 'anvil' && !dilatedKill) {
      spawnEnemy('cinder', { x: en.x - 16, y: en.y });
      spawnEnemy('cinder', { x: en.x + 16, y: en.y });
      spawnFloatingText(en.x, en.y + 20, 'SPLIT!', '#ff9a44', 12);
    } else if (Math.random() < (dilatedKill ? 0.42 : 0.22)) {
      spawnIngot(en.x, en.y);
    }

    gameState.hitStop = Math.max(gameState.hitStop, en.type === 'anvil' ? 0.045 : 0.018);
    gameState.shake = Math.max(gameState.shake, en.type === 'anvil' ? 8 : 4);
    audio.playShatter(dilatedKill);
  }

  function updateBullets(dt) {
    const bullets = gameState.entities.bullets;
    const enemies = gameState.entities.enemies;

    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;

      if (b.life <= 0 || b.x < -30 || b.x > view.width + 30 || b.y < -30 || b.y > view.height + 30) {
        bullets.splice(i, 1);
        continue;
      }

      let hit = false;
      for (let j = enemies.length - 1; j >= 0; j--) {
        const en = enemies[j];
        const hitR = b.radius + en.radius * (en.dilated ? 1.15 : 1);
        if (distSq(b.x, b.y, en.x, en.y) <= hitR * hitR) {
          const dmg = en.dilated ? 1.5 : 1;
          en.hp -= dmg;
          en.hitFlash = 0.11;
          spawnParticles(b.x, b.y, 4, en.dilated ? '#5ce6ff' : '#ffd166', 40, 140, 1.5, 3, 0.12, 0.28);
          if (en.hp <= 0) {
            destroyEnemy(j, en.dilated);
          } else {
            audio.playEnemyHit(en.dilated);
          }
          hit = true;
          break;
        }
      }

      if (hit) {
        bullets.splice(i, 1);
      }
    }
  }

  function updateEnemies(dt) {
    const enemies = gameState.entities.enemies;
    const pl = gameState.player;

    for (let i = enemies.length - 1; i >= 0; i--) {
      const en = enemies[i];
      en.dilated = isInsideDilation(en.x, en.y);
      const localDt = dt * (en.dilated ? gameState.dilation.timeScale : 1);

      if (en.hitFlash > 0) en.hitFlash = Math.max(0, en.hitFlash - dt);

      if (en.type === 'cinder') {
        en.phase += localDt * 4;
        const desiredAngle = Math.atan2(pl.y - en.y, pl.x - en.x);
        const curAngle = Math.atan2(en.vy, en.vx);
        let diff = desiredAngle - curAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const newAngle = curAngle + clamp(diff, -1.9 * localDt, 1.9 * localDt);
        en.vx = Math.cos(newAngle) * en.speed;
        en.vy = Math.sin(newAngle) * en.speed;
        en.x += en.vx * localDt;
        en.y += en.vy * localDt;
      } else if (en.type === 'turret') {
        en.phase += localDt * 3;
        const dx = en.destX - en.x;
        const dy = en.destY - en.y;
        const d = Math.hypot(dx, dy);
        if (d > 14) {
          en.x += (dx / d) * 105 * localDt;
          en.y += (dy / d) * 105 * localDt;
        } else {
          en.fireTimer -= localDt;
          if (en.fireTimer < 0.65 && en.fireTimer > 0) {
            en.charge = 1 - en.fireTimer / 0.65;
          } else {
            en.charge = 0;
          }
          if (en.fireTimer <= 0) {
            const ang = Math.atan2(pl.y - en.y, pl.x - en.x);
            const sp = 215 + gameState.shift * 12;
            gameState.entities.enemyBullets.push({
              x: en.x + Math.cos(ang) * (en.radius + 4),
              y: en.y + Math.sin(ang) * (en.radius + 4),
              vx: Math.cos(ang) * sp,
              vy: Math.sin(ang) * sp,
              radius: 7,
              life: 4.5,
              grazed: false,
              dilated: false,
            });
            en.fireTimer = Math.max(1.3, 2.35 - gameState.shift * 0.08);
            en.charge = 0;
            spawnParticles(en.x, en.y, 5, '#ff8e47', 40, 110, 1.8, 3.2, 0.14, 0.3);
          }
        }
      } else if (en.type === 'anvil') {
        en.rot += en.rotSpeed * localDt;
        const desiredAngle = Math.atan2(pl.y - en.y, pl.x - en.x);
        const curAngle = Math.atan2(en.vy, en.vx);
        let diff = desiredAngle - curAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const newAngle = curAngle + clamp(diff, -0.65 * localDt, 0.65 * localDt);
        en.vx = Math.cos(newAngle) * en.speed;
        en.vy = Math.sin(newAngle) * en.speed;
        en.x += en.vx * localDt;
        en.y += en.vy * localDt;
      } else if (en.type === 'siphon') {
        en.phase += localDt * 9;
        en.x += en.vx * localDt;
        en.y += en.vy * localDt;
        if (en.x < -110 || en.x > view.width + 110 || en.y < -110 || en.y > view.height + 110) {
          enemies.splice(i, 1);
          continue;
        }
      }

      // Check collision with player
      const colR = pl.radius + en.radius * 0.85;
      if (distSq(pl.x, pl.y, en.x, en.y) <= colR * colR) {
        damagePlayer(en.x, en.y);
      }
    }
  }

  function updateEnemyBullets(dt) {
    const bullets = gameState.entities.enemyBullets;
    const pl = gameState.player;

    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.dilated = isInsideDilation(b.x, b.y);
      const localDt = dt * (b.dilated ? gameState.dilation.timeScale : 1);

      b.x += b.vx * localDt;
      b.y += b.vy * localDt;
      b.life -= localDt;

      if (b.life <= 0 || b.x < -30 || b.x > view.width + 30 || b.y < -30 || b.y > view.height + 30) {
        bullets.splice(i, 1);
        continue;
      }

      const d2 = distSq(pl.x, pl.y, b.x, b.y);
      const hitR = pl.radius * 0.8 + b.radius;
      if (d2 <= hitR * hitR) {
        bullets.splice(i, 1);
        damagePlayer(b.x, b.y);
        continue;
      }

      // Vapor graze bonus while dodging dilated bolts closely
      if (!b.grazed && b.dilated && d2 <= CONFIG.grazeRadius * CONFIG.grazeRadius) {
        b.grazed = true;
        gameState.stats.grazes += 1;
        gameState.dilation.energy = Math.min(gameState.dilation.maxEnergy, gameState.dilation.energy + 6);
        addScore(35, pl.x + (b.x - pl.x) * 0.6, pl.y - 18, '#5ce6ff', false);
        spawnParticles((pl.x + b.x) * 0.5, (pl.y + b.y) * 0.5, 5, '#5ce6ff', 40, 120, 1.5, 3, 0.14, 0.3);
        audio.playGraze();
      }
    }
  }

  function updateIngots(dt) {
    const ingots = gameState.entities.ingots;
    const pl = gameState.player;

    for (let i = ingots.length - 1; i >= 0; i--) {
      const ing = ingots[i];
      ing.phase += dt * 4;
      ing.life -= dt;
      ing.x += ing.vx * dt;
      ing.y += ing.vy * dt;
      ing.vx *= Math.exp(-2.2 * dt);
      ing.vy *= Math.exp(-2.2 * dt);

      // Gentle magnetic pull toward skiff when nearby (stronger during dilation!)
      const magnetRadius = gameState.dilation.active ? 165 : 105;
      const d2 = distSq(ing.x, ing.y, pl.x, pl.y);
      if (d2 < magnetRadius * magnetRadius && d2 > 4) {
        const d = Math.sqrt(d2);
        const pull = (1 - d / magnetRadius) * (gameState.dilation.active ? 540 : 340);
        ing.vx += ((pl.x - ing.x) / d) * pull * dt;
        ing.vy += ((pl.y - ing.y) / d) * pull * dt;
      }

      if (d2 <= (pl.radius + ing.radius + 6) * (pl.radius + ing.radius + 6)) {
        ingots.splice(i, 1);
        gameState.stats.ingots += 1;
        gameState.dilation.energy = Math.min(gameState.dilation.maxEnergy, gameState.dilation.energy + 18);
        addScore(ing.value, ing.x, ing.y, '#ffd166', true);
        advanceShiftProgress(0.5);
        spawnParticles(ing.x, ing.y, 10, '#ffd166', 60, 175, 1.8, 3.8, 0.18, 0.42);
        spawnRing(ing.x, ing.y, 44, '#ffd166', 0.28, 2);
        audio.playIngot(gameState.combo);
        continue;
      }

      if (ing.life <= 0) {
        ingots.splice(i, 1);
      }
    }
  }

  function updateSpawners(dt) {
    const sp = gameState.spawners;
    sp.enemyTimer -= dt;
    if (sp.enemyTimer <= 0) {
      const cap = Math.min(18, 6 + gameState.shift * 2);
      if (gameState.entities.enemies.length < cap) {
        spawnEnemy();
        if (gameState.shift >= 3 && Math.random() < 0.35 && gameState.entities.enemies.length < cap) {
          spawnEnemy('cinder');
        }
      }
      sp.enemyTimer = Math.max(0.52, 1.52 - gameState.shift * 0.085);
    }

    sp.ingotTimer -= dt;
    if (sp.ingotTimer <= 0) {
      if (gameState.entities.ingots.length < 4) {
        spawnIngot(rand(100, view.width - 100), rand(110, view.height - 135));
      }
      sp.ingotTimer = rand(3.6, 5.4);
    }
  }

  function updateFx(dt) {
    // Rings
    for (let i = gameState.entities.rings.length - 1; i >= 0; i--) {
      const r = gameState.entities.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        gameState.entities.rings.splice(i, 1);
        continue;
      }
      const p = 1 - r.life / r.maxLife;
      r.r = lerp(8, r.maxRadius, 1 - Math.pow(1 - p, 3));
    }

    // Particles
    for (let i = gameState.particles.length - 1; i >= 0; i--) {
      const p = gameState.particles[i];
      const slow = isInsideDilation(p.x, p.y) ? 0.35 : 1;
      p.life -= dt;
      if (p.life <= 0) {
        gameState.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt * slow;
      p.y += p.vy * dt * slow;
      const damp = Math.exp(-p.drag * dt);
      p.vx *= damp;
      p.vy *= damp;
    }

    // Floating Texts
    for (let i = gameState.floatingTexts.length - 1; i >= 0; i--) {
      const ft = gameState.floatingTexts[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        gameState.floatingTexts.splice(i, 1);
        continue;
      }
      ft.y += ft.vy * dt;
      ft.vy *= Math.exp(-2.5 * dt);
    }

    // Screen shake decay
    if (gameState.shake > 0) {
      gameState.shake = Math.max(0, gameState.shake - dt * 34);
    }
  }

  function update(dt) {
    gameState.time += dt;
    updateBackground(dt);

    // On title screen, gently animate the hovering skiff & ambient world
    if (gameState.phase === 'title') {
      const pl = gameState.player;
      pl.x = view.width * 0.5 + Math.sin(gameState.time * 0.7) * Math.min(120, view.width * 0.14);
      pl.y = view.height * 0.76 + Math.cos(gameState.time * 1.15) * 14;
      pl.bank = Math.cos(gameState.time * 0.7) * 0.35;
      pl.aimAngle = -Math.PI * 0.5 + Math.sin(gameState.time * 0.55) * 0.14;
      pl.thrusterPulse += dt * 18;
      updateFx(dt);
      return;
    }

    if (gameState.phase !== 'playing') {
      updateFx(dt);
      return;
    }

    // Brief hit-stop freeze for juicy impacts
    if (gameState.hitStop > 0) {
      gameState.hitStop = Math.max(0, gameState.hitStop - dt);
      updateFx(dt * 0.25);
      return;
    }

    // Combo decay
    if (gameState.combo > 0) {
      gameState.comboTimer -= dt;
      if (gameState.comboTimer <= 0) {
        gameState.combo = 0;
        gameState.comboTimer = 0;
      }
    }

    updatePlayer(dt);
    updateDilation(dt);
    updateSpawners(dt);
    updateBullets(dt);
    updateEnemies(dt);
    updateEnemyBullets(dt);
    updateIngots(dt);
    updateFx(dt);
    updateHud(false);
  }

  // --------------------------------------------------------------------------
  // 13. RENDERING PIPELINE
  // --------------------------------------------------------------------------
  function drawSkyAndStars() {
    const w = view.width;
    const h = view.height;

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#0f1a2b');
    grad.addColorStop(0.42, '#1d344c');
    grad.addColorStop(0.74, '#363b4c');
    grad.addColorStop(0.92, '#694037');
    grad.addColorStop(1, '#8c4c34');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle warm sun/forge glow near lower horizon
    const glow = ctx.createRadialGradient(w * 0.5, h * 0.96, 10, w * 0.5, h * 0.96, Math.max(w, h) * 0.58);
    glow.addColorStop(0, 'rgba(255, 166, 84, 0.30)');
    glow.addColorStop(0.45, 'rgba(255, 118, 62, 0.12)');
    glow.addColorStop(1, 'rgba(255, 118, 62, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // Twinkling high-altitude stars
    const stars = gameState.background.stars;
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const alpha = 0.28 + 0.35 * Math.sin(gameState.time * s.speed + s.phase);
      ctx.fillStyle = `rgba(220, 238, 255, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.x * w, s.y * h, s.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawDistantFoundries() {
    const foundries = gameState.background.foundries;
    for (let i = 0; i < foundries.length; i++) {
      const f = foundries[i];
      const baseY = view.height * f.yOffset;
      ctx.save();
      ctx.translate(f.x, baseY);

      // Silhouette body
      ctx.fillStyle = 'rgba(18, 29, 44, 0.72)';
      ctx.beginPath();
      ctx.roundRect(0, -f.h * 0.42, f.w, f.h * 0.55, 6);
      ctx.fill();

      // Tapered underside keel
      ctx.beginPath();
      ctx.moveTo(f.w * 0.12, f.h * 0.12);
      ctx.lineTo(f.w * 0.88, f.h * 0.12);
      ctx.lineTo(f.w * 0.68, f.h * 0.36);
      ctx.lineTo(f.w * 0.32, f.h * 0.36);
      ctx.closePath();
      ctx.fill();

      // Smokestacks
      for (let s = 0; s < f.stacks; s++) {
        const sx = f.w * (0.2 + s * (0.6 / Math.max(1, f.stacks - 1))) - 7;
        const sh = f.h * (0.48 + (s % 2) * 0.18);
        ctx.fillStyle = 'rgba(22, 34, 52, 0.78)';
        ctx.fillRect(sx, -f.h * 0.42 - sh, 14, sh + 4);

        // Warm rim glow on stack lip
        const pulse = 0.35 + 0.25 * Math.sin(f.glowPhase + s);
        ctx.fillStyle = `rgba(255, 160, 74, ${pulse.toFixed(3)})`;
        ctx.fillRect(sx + 1, -f.h * 0.42 - sh - 2, 12, 3);
      }

      // Furnace vent windows
      const ventPulse = 0.35 + 0.25 * Math.sin(f.glowPhase * 1.4);
      ctx.fillStyle = `rgba(255, 174, 88, ${ventPulse.toFixed(3)})`;
      for (let v = 0; v < 4; v++) {
        ctx.fillRect(f.w * 0.16 + v * (f.w * 0.18), -f.h * 0.22, f.w * 0.08, 6);
      }

      ctx.restore();
    }
  }

  function drawClouds(layerFilter) {
    const clouds = gameState.background.clouds;
    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i];
      if (c.layer !== layerFilter) continue;
      const cy = c.yNorm * view.height;

      // Cloud body (cool slate top)
      ctx.save();
      ctx.fillStyle =
        layerFilter === 0
          ? `rgba(46, 68, 92, ${c.alpha})`
          : layerFilter === 1
          ? `rgba(58, 72, 92, ${c.alpha})`
          : `rgba(74, 56, 62, ${c.alpha})`;

      for (let p = 0; p < c.puffs.length; p++) {
        const pf = c.puffs[p];
        ctx.beginPath();
        ctx.ellipse(c.x + pf.ox * c.rx, cy + pf.oy * c.ry, c.rx * pf.s * 0.6, c.ry * pf.s, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Furnace amber underlit belly
      ctx.fillStyle =
        layerFilter === 2
          ? 'rgba(255, 146, 72, 0.22)'
          : layerFilter === 1
          ? 'rgba(255, 152, 82, 0.11)'
          : 'rgba(130, 175, 215, 0.06)';
      ctx.beginPath();
      ctx.ellipse(c.x, cy + c.ry * 0.42, c.rx * 0.78, c.ry * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawEmbers() {
    const embers = gameState.background.embers;
    for (let i = 0; i < embers.length; i++) {
      const e = embers[i];
      const inside = isInsideDilation(e.x, e.y);
      ctx.fillStyle =
        inside || e.hue === 'cyan'
          ? `rgba(92, 230, 255, ${(e.alpha * (inside ? 0.9 : 0.45)).toFixed(3)})`
          : `rgba(255, 178, 96, ${e.alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(e.x, e.y, inside ? e.size * 1.35 : e.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawDilationField() {
    const d = gameState.dilation;
    if (d.radius < 4 || d.alpha < 0.02) return;

    const pl = gameState.player;
    ctx.save();

    // Clip to dilation lens
    ctx.beginPath();
    ctx.arc(pl.x, pl.y, d.radius, 0, Math.PI * 2);
    ctx.clip();

    // Translucent cyan-teal atmospheric tint
    const fill = ctx.createRadialGradient(pl.x, pl.y, d.radius * 0.1, pl.x, pl.y, d.radius);
    fill.addColorStop(0, `rgba(92, 230, 255, ${(0.06 * d.alpha).toFixed(3)})`);
    fill.addColorStop(0.75, `rgba(60, 195, 240, ${(0.14 * d.alpha).toFixed(3)})`);
    fill.addColorStop(1, `rgba(255, 209, 102, ${(0.22 * d.alpha).toFixed(3)})`);
    ctx.fillStyle = fill;
    ctx.fillRect(pl.x - d.radius, pl.y - d.radius, d.radius * 2, d.radius * 2);

    // Subtle blueprint coordinate grid revealed inside dilation lens
    ctx.strokeStyle = `rgba(110, 235, 255, ${(0.14 * d.alpha).toFixed(3)})`;
    ctx.lineWidth = 1;
    const step = 36;
    const startX = Math.floor((pl.x - d.radius) / step) * step;
    const startY = Math.floor((pl.y - d.radius) / step) * step;
    ctx.beginPath();
    for (let x = startX; x <= pl.x + d.radius; x += step) {
      ctx.moveTo(x, pl.y - d.radius);
      ctx.lineTo(x, pl.y + d.radius);
    }
    for (let y = startY; y <= pl.y + d.radius; y += step) {
      ctx.moveTo(pl.x - d.radius, y);
      ctx.lineTo(pl.x + d.radius, y);
    }
    ctx.stroke();

    // Rotating inner compass ring
    ctx.translate(pl.x, pl.y);
    ctx.rotate(gameState.time * 0.4);
    ctx.strokeStyle = `rgba(255, 214, 112, ${(0.26 * d.alpha).toFixed(3)})`;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, d.radius * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Outer crystalline dilation rim
    ctx.save();
    ctx.strokeStyle = `rgba(92, 230, 255, ${(0.88 * d.alpha).toFixed(3)})`;
    ctx.lineWidth = 2.6;
    ctx.shadowColor = '#5ce6ff';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(pl.x, pl.y, d.radius, 0, Math.PI * 2);
    ctx.stroke();

    // Subtle secondary golden arc segment
    ctx.strokeStyle = `rgba(255, 209, 102, ${(0.65 * d.alpha).toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.shadowColor = '#ffd166';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(pl.x, pl.y, d.radius - 6, gameState.time * 0.9, gameState.time * 0.9 + Math.PI * 0.55);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(pl.x, pl.y, d.radius - 6, gameState.time * 0.9 + Math.PI, gameState.time * 0.9 + Math.PI * 1.55);
    ctx.stroke();
    ctx.restore();
  }

  function drawIngots() {
    const ingots = gameState.entities.ingots;
    for (let i = 0; i < ingots.length; i++) {
      const ing = ingots[i];
      const bob = Math.sin(ing.phase) * 4;
      const blink = ing.life < 2.5 ? 0.45 + 0.55 * Math.sin(ing.life * 18) : 1;

      ctx.save();
      ctx.globalAlpha = blink;
      ctx.translate(ing.x, ing.y + bob);
      ctx.rotate(Math.sin(ing.phase * 0.6) * 0.2);

      // Halo glow
      ctx.shadowColor = '#ffd166';
      ctx.shadowBlur = 14;
      ctx.fillStyle = '#ffe59a';
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(10, 0);
      ctx.lineTo(0, 12);
      ctx.lineTo(-10, 0);
      ctx.closePath();
      ctx.fill();

      // Inner cerulean core
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#5ce6ff';
      ctx.beginPath();
      ctx.moveTo(0, -5.5);
      ctx.lineTo(4.5, 0);
      ctx.lineTo(0, 5.5);
      ctx.lineTo(-4.5, 0);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }
  }

  function drawEnemies() {
    const enemies = gameState.entities.enemies;
    const pl = gameState.player;

    for (let i = 0; i < enemies.length; i++) {
      const en = enemies[i];
      const scale = en.dilated ? 1.15 : 1;
      const flash = en.hitFlash > 0;

      ctx.save();
      ctx.translate(en.x, en.y);
      ctx.scale(scale, scale);

      if (en.dilated) {
        ctx.strokeStyle = 'rgba(92, 230, 255, 0.72)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.arc(0, 0, en.radius + 7, gameState.time * 1.5, gameState.time * 1.5 + Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      if (en.type === 'cinder') {
        const pulse = 1 + Math.sin(en.phase) * 0.08;
        ctx.scale(pulse, pulse);
        ctx.shadowColor = en.dilated ? '#5ce6ff' : '#ff7b3a';
        ctx.shadowBlur = 14;
        ctx.fillStyle = flash ? '#ffffff' : en.dilated ? '#63dcff' : '#ff7b3a';
        ctx.beginPath();
        ctx.arc(0, 0, en.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.shadowBlur = 0;
        ctx.fillStyle = flash ? '#ffffff' : '#ffe39f';
        ctx.beginPath();
        ctx.arc(0, 0, en.radius * 0.48, 0, Math.PI * 2);
        ctx.fill();
      } else if (en.type === 'turret') {
        // Telegraph line before firing
        if (en.charge > 0) {
          ctx.save();
          ctx.scale(1 / scale, 1 / scale);
          ctx.strokeStyle = `rgba(255, 118, 72, ${(0.25 + en.charge * 0.65).toFixed(3)})`;
          ctx.lineWidth = 1.2 + en.charge * 1.6;
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(pl.x - en.x, pl.y - en.y);
          ctx.stroke();
          ctx.restore();
        }

        const ang = Math.atan2(pl.y - en.y, pl.x - en.x);
        ctx.rotate(ang);
        // Brass wings
        ctx.fillStyle = flash ? '#ffffff' : '#b7894f';
        ctx.beginPath();
        ctx.moveTo(-6, -24);
        ctx.lineTo(8, -10);
        ctx.lineTo(8, 10);
        ctx.lineTo(-6, 24);
        ctx.lineTo(-16, 12);
        ctx.lineTo(-16, -12);
        ctx.closePath();
        ctx.fill();

        // Dark iron core
        ctx.fillStyle = flash ? '#ffffff' : '#2a3444';
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.fill();

        // Glowing eye
        ctx.shadowColor = en.dilated ? '#5ce6ff' : '#ff5f4c';
        ctx.shadowBlur = 10;
        ctx.fillStyle = en.dilated ? '#5ce6ff' : en.charge > 0 ? '#ffe082' : '#ff6a4f';
        ctx.beginPath();
        ctx.arc(8, 0, 5.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (en.type === 'anvil') {
        ctx.rotate(en.rot);
        ctx.shadowColor = en.dilated ? '#5ce6ff' : '#ff9447';
        ctx.shadowBlur = en.dilated ? 16 : 8;
        ctx.fillStyle = flash ? '#ffffff' : '#4a5568';
        ctx.strokeStyle = en.dilated ? '#5ce6ff' : '#e0b36a';
        ctx.lineWidth = 2.6;

        // Octagonal riveted cloud mine
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          const r = k % 2 === 0 ? en.radius : en.radius * 0.78;
          if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Inner molten fissure
        ctx.shadowBlur = 0;
        ctx.fillStyle = en.dilated ? '#7cebff' : '#ff9a44';
        ctx.beginPath();
        ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (en.type === 'siphon') {
        const ang = Math.atan2(en.vy, en.vx);
        ctx.rotate(ang);
        ctx.shadowColor = en.dilated ? '#5ce6ff' : '#ff6259';
        ctx.shadowBlur = 12;
        ctx.fillStyle = flash ? '#ffffff' : en.dilated ? '#63dcff' : '#ff6259';
        ctx.beginPath();
        ctx.moveTo(19, 0);
        ctx.lineTo(-14, -10);
        ctx.lineTo(-8, 0);
        ctx.lineTo(-14, 10);
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
    }
  }

  function drawBullets() {
    // Player forge bolts
    const bullets = gameState.entities.bullets;
    for (let i = 0; i < bullets.length; i++) {
      const b = bullets[i];
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.angle);
      ctx.shadowColor = '#ffd166';
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#fff1be';
      ctx.beginPath();
      ctx.roundRect(-10, -2.6, 20, 5.2, 3);
      ctx.fill();
      ctx.fillStyle = '#5ce6ff';
      ctx.beginPath();
      ctx.arc(7, 0, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Enemy molten bolts
    const eBullets = gameState.entities.enemyBullets;
    for (let i = 0; i < eBullets.length; i++) {
      const b = eBullets[i];
      ctx.save();
      ctx.translate(b.x, b.y);
      const r = b.dilated ? b.radius * 1.35 : b.radius;
      ctx.shadowColor = b.dilated ? '#5ce6ff' : '#ff5f4c';
      ctx.shadowBlur = b.dilated ? 14 : 10;
      ctx.fillStyle = b.dilated ? '#5ce6ff' : '#ff6b4a';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#fff5d9';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawPlayer() {
    const pl = gameState.player;
    const blinking = pl.invulnTimer > 0 && Math.floor(pl.invulnTimer * 16) % 2 === 0;

    ctx.save();
    ctx.translate(pl.x, pl.y);
    if (blinking) ctx.globalAlpha = 0.48;

    ctx.rotate(pl.aimAngle + Math.PI * 0.5);
    ctx.scale(1 - Math.abs(pl.bank) * 0.14, 1);

    // Thruster flame plume
    const flameLen = 12 + Math.sin(pl.thrusterPulse) * 5 + (Math.hypot(pl.vx, pl.vy) / 60);
    const flameGrad = ctx.createLinearGradient(0, 12, 0, 14 + flameLen);
    flameGrad.addColorStop(0, '#fff2c2');
    flameGrad.addColorStop(0.45, '#5ce6ff');
    flameGrad.addColorStop(1, 'rgba(92, 230, 255, 0)');
    ctx.fillStyle = flameGrad;
    ctx.beginPath();
    ctx.moveTo(-6, 13);
    ctx.lineTo(0, 14 + flameLen);
    ctx.lineTo(6, 13);
    ctx.closePath();
    ctx.fill();

    // Swept brass skiff wings
    ctx.fillStyle = '#d4a45c';
    ctx.strokeStyle = '#ffebc2';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(18, 12);
    ctx.lineTo(7, 9);
    ctx.lineTo(0, 15);
    ctx.lineTo(-7, 9);
    ctx.lineTo(-18, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Center hull
    ctx.fillStyle = '#26384e';
    ctx.beginPath();
    ctx.moveTo(0, -15);
    ctx.lineTo(7, 7);
    ctx.lineTo(0, 11);
    ctx.lineTo(-7, 7);
    ctx.closePath();
    ctx.fill();

    // Luminous dilation core cockpit
    ctx.shadowColor = '#5ce6ff';
    ctx.shadowBlur = gameState.dilation.active ? 18 : 10;
    ctx.fillStyle = gameState.dilation.active ? '#baf7ff' : '#5ce6ff';
    ctx.beginPath();
    ctx.ellipse(0, -3, 3.6, 6.2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawRingsParticlesAndText() {
    // Shockwave rings
    const rings = gameState.entities.rings;
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      const alpha = r.life / r.maxLife;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.lineWidth * alpha + 0.5;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Particles
    const particles = gameState.particles;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const alpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Floating score popups
    const texts = gameState.floatingTexts;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < texts.length; i++) {
      const ft = texts[i];
      const alpha = clamp(ft.life / ft.maxLife, 0, 1);
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${ft.size}px 'Cascadia Mono', Consolas, monospace`;
      ctx.fillStyle = 'rgba(10, 18, 28, 0.72)';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1.5);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();
  }

  function drawVignette() {
    const w = view.width;
    const h = view.height;
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.34, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, gameState.dilation.active ? 'rgba(6, 22, 36, 0.52)' : 'rgba(8, 12, 22, 0.44)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }

  function render() {
    ctx.save();

    if (gameState.shake > 0.2) {
      const sx = (Math.random() - 0.5) * gameState.shake;
      const sy = (Math.random() - 0.5) * gameState.shake;
      ctx.translate(sx, sy);
    }

    drawSkyAndStars();
    drawClouds(0);
    drawDistantFoundries();
    drawClouds(1);
    drawEmbers();

    // Active gameplay layer
    drawDilationField();
    drawIngots();
    drawBullets();
    drawEnemies();
    drawPlayer();
    drawRingsParticlesAndText();

    // Foreground cloud wisp strip
    drawClouds(2);
    drawVignette();

    ctx.restore();
  }

  // --------------------------------------------------------------------------
  // 14. HUD SYNCHRONIZATION (Dirty-Checked)
  // --------------------------------------------------------------------------
  function updateHud(force) {
    const c = gameState.hudCache;
    if (force || c.score !== gameState.score) {
      c.score = gameState.score;
      dom.score.textContent = String(gameState.score);
    }
    if (force || c.best !== gameState.bestScore) {
      c.best = gameState.bestScore;
      dom.best.textContent = String(gameState.bestScore);
    }

    const mult = Math.max(1, 1 + Math.floor(gameState.combo / 3));
    if (force || c.combo !== mult) {
      c.combo = mult;
      dom.combo.textContent = `x${mult}`;
      dom.combo.classList.toggle('hidden', mult <= 1);
    }

    if (force || c.shift !== gameState.shift) {
      c.shift = gameState.shift;
      dom.shift.textContent = pad2(gameState.shift);
    }

    const shiftPct = Math.round(clamp(gameState.shiftProgress / gameState.shiftQuota, 0, 1) * 100);
    if (force || c.shiftPct !== shiftPct) {
      c.shiftPct = shiftPct;
      dom.shiftBar.style.width = `${shiftPct}%`;
    }

    if (force || c.hp !== gameState.player.hp) {
      c.hp = gameState.player.hp;
      const pips = dom.hull.children;
      for (let i = 0; i < pips.length; i++) {
        pips[i].classList.toggle('active', i < gameState.player.hp);
      }
    }

    const dilPct = Math.round((gameState.dilation.energy / gameState.dilation.maxEnergy) * 100);
    if (force || c.dilPct !== dilPct) {
      c.dilPct = dilPct;
      dom.dilationBar.style.width = `${dilPct}%`;
    }

    const label = gameState.dilation.active
      ? 'ACTIVE'
      : gameState.dilation.cooldownLock
      ? 'VENTING'
      : dilPct < 25
      ? 'LOW'
      : 'READY';
    if (force || c.dilLabel !== label) {
      c.dilLabel = label;
      dom.dilationState.textContent = label;
      dom.dilationState.classList.toggle('active', label === 'ACTIVE');
      dom.dilationState.classList.toggle('low', label === 'VENTING' || label === 'LOW');
      dom.gaugeWrap.classList.toggle('dilating', label === 'ACTIVE');
    }
  }

  // --------------------------------------------------------------------------
  // 15. MAIN GAME LOOP
  // --------------------------------------------------------------------------
  function gameLoop(timestamp) {
    if (gameState.lastTimestamp === 0) {
      gameState.lastTimestamp = timestamp;
    }
    const rawDt = (timestamp - gameState.lastTimestamp) / 1000;
    gameState.lastTimestamp = timestamp;
    const dt = Math.min(Math.max(rawDt, 0), CONFIG.maxDelta);

    update(dt);
    render();

    gameState.rafId = window.requestAnimationFrame(gameLoop);
  }

  // --------------------------------------------------------------------------
  // 16. INITIALIZATION
  // --------------------------------------------------------------------------
  function initGame() {
    resizeCanvas();
    initBackground();
    bindEvents();
    syncOverlays();
    updateHud(true);

    // Expose read-only diagnostic snapshot for inspection/debugging if desired
    window.DILATE_CLOUD_FOUNDRIES = {
      getState: () => ({
        phase: gameState.phase,
        score: gameState.score,
        bestScore: gameState.bestScore,
        shift: gameState.shift,
        hp: gameState.player.hp,
        dilationEnergy: Math.round(gameState.dilation.energy),
      }),
    };

    gameState.lastTimestamp = performance.now();
    gameState.rafId = window.requestAnimationFrame(gameLoop);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initGame);
  } else {
    initGame();
  }
})();
