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
    playerRadius: 20,          // Collision circle radius
    playerHalfW: 16,           // Horizontal half-width for arena boundary clamping
    playerHeight: 54,          // Visual standing height of character
    playerGroundRatio: 0.84,   // Playable cloud deck top Y as fraction of viewport height
    playerAccel: 2600,         // Ground horizontal acceleration (px/s^2)
    playerAirAccel: 1950,      // Air horizontal acceleration (px/s^2)
    playerTurnAccelMult: 1.85, // Snappy turn-around boost when reversing direction
    playerMaxSpeed: 390,       // Max horizontal run speed (px/s)
    playerGroundFriction: 11.5,// Ground deceleration damping
    playerAirDrag: 2.8,        // Smooth horizontal air drag
    playerGravity: 1650,       // Downward gravitational acceleration (px/s^2)
    playerFallMultiplier: 1.32,// Snappier downward arc after jump apex
    playerApexThreshold: 95,   // |vy| threshold for floaty jump apex hang time
    playerApexGravMult: 0.78,  // Reduced gravity right at jump peak
    playerJumpVelocity: 720,   // Initial upward jump impulse (~157px max height)
    playerJumpCut: 0.52,       // Short-hop multiplier when releasing Space early
    playerMaxFallSpeed: 880,   // Terminal velocity clamp
    playerCoyoteTime: 0.12,    // Grace period for jumping just after leaving platform
    playerJumpBuffer: 0.13,    // Input buffer window right before landing
    playerEdgeGrace: 8,        // Forgiving landing margin on cloud edges
    playerHardFallDist: 175,   // Vertical drop (px) considered a hard fall
    playerHardFallSpeed: 620,  // Impact speed (px/s) considered a hard fall
    playerFireRate: 0.145,     // Seconds between forge bolts
    bulletSpeed: 880,
    bulletLife: 1.25,
    comboDuration: 3.4,
    dilationMaxEnergy: 100,
    dilationDrainRate: 28,     // Energy per second while active
    dilationRechargeRate: 20,  // Energy per second while inactive
    tutorialMaxEnergy: 150,    // Generous energy pool in the easy tutorial level
    tutorialRechargeRate: 36,  // Fast calm recharge in tutorial mode
    level2MaxEnergy: 70,       // Tight, limited energy pool in challenging Level 2
    level2RechargeRate: 10,    // Slower energy recharge in Level 2
    dilationMinRestart: 20,    // Threshold to unlock after draining dry
    dilationTimeScale: 0.25,   // Time multiplier inside the dilation ring
    cloudMinDuration: 5,       // Minimum compressed cloud lifetime (s)
    cloudMaxDuration: 40,      // Maximum stretched cloud lifetime (s)
    cloudDilateStep: 3.5,      // Seconds added (stretch) or removed (compress) per step
    cloudStretchEnergyCost: 15,// Dilation energy consumed per cloud stretch
    cloudCompressEnergyCost: 10,// Dilation energy consumed per cloud compression
    cloudStableRatio: 0.35,    // Above this % lifetime, clouds are solid usable platforms
    grazeRadius: 34,
    shiftBaseQuota: 10,
    shiftQuotaStep: 4,
  };

  function getGroundY() {
    return Math.round(view.height * CONFIG.playerGroundRatio);
  }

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
    levelLabel: document.getElementById('hud-level-label'),
    shift: document.getElementById('hud-shift'),
    shiftBar: document.getElementById('hud-shift-bar'),
    hull: document.getElementById('hud-hull'),
    dilationBar: document.getElementById('hud-dilation-bar'),
    dilationValue: document.getElementById('hud-dilation-value'),
    dilationState: document.getElementById('hud-dilation-state'),
    costStretch: document.getElementById('cost-stretch'),
    costCompress: document.getElementById('cost-compress'),

    cloudInspector: document.getElementById('cloud-inspector'),
    inspectorName: document.getElementById('inspector-name'),
    inspectorState: document.getElementById('inspector-state'),
    inspectorTime: document.getElementById('inspector-time'),
    inspectorBar: document.getElementById('inspector-bar'),
    inspectorRatio: document.getElementById('inspector-ratio'),
    btnCloudCompress: document.getElementById('btn-cloud-compress'),
    btnCloudStretch: document.getElementById('btn-cloud-stretch'),

    overlayTitle: document.getElementById('overlay-title'),
    overlayPause: document.getElementById('overlay-pause'),
    overlayGameover: document.getElementById('overlay-gameover'),
    overlayTutorialComplete: document.getElementById('overlay-tutorial-complete'),
    overlayLevel2Complete: document.getElementById('overlay-level2-complete'),

    tutorialBanner: document.getElementById('tutorial-banner'),
    hudControls: document.getElementById('hud-controls'),
    tutorialStepBadge: document.getElementById('tutorial-step-badge'),
    tutorialHintText: document.getElementById('tutorial-hint-text'),
    tutScore: document.getElementById('tut-score'),
    tutTime: document.getElementById('tut-time'),
    tutEnergyBonus: document.getElementById('tut-energy-bonus'),
    l2Score: document.getElementById('l2-score'),
    l2Time: document.getElementById('l2-time'),
    l2EnergyBonus: document.getElementById('l2-energy-bonus'),

    titleBest: document.getElementById('title-best'),
    goScore: document.getElementById('go-score'),
    goBest: document.getElementById('go-best'),
    goShift: document.getElementById('go-shift'),
    goKills: document.getElementById('go-kills'),
    newBestBadge: document.getElementById('new-best-badge'),

    btnTutorial: document.getElementById('btn-tutorial'),
    btnLevel2: document.getElementById('btn-level2'),
    btnStart: document.getElementById('btn-start'),
    btnResume: document.getElementById('btn-resume'),
    btnRestartPause: document.getElementById('btn-restart-pause'),
    btnTitlePause: document.getElementById('btn-title-pause'),
    btnRetry: document.getElementById('btn-retry'),
    btnTitleGo: document.getElementById('btn-title-go'),
    btnTutLevel2: document.getElementById('btn-tut-level2'),
    btnTutArcade: document.getElementById('btn-tut-arcade'),
    btnTutReplay: document.getElementById('btn-tut-replay'),
    btnTutTitle: document.getElementById('btn-tut-title'),
    btnL2Arcade: document.getElementById('btn-l2-arcade'),
    btnL2Replay: document.getElementById('btn-l2-replay'),
    btnL2Title: document.getElementById('btn-l2-title'),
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
    bgmTimer: null,
    bgmStep: 0,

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
      if (this.muted) {
        this.stopMusic();
      } else if (gameState.phase === 'playing') {
        this.startMusic();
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

    playCloudSelect() {
      this.playTone({ type: 'sine', freq: 620, endFreq: 920, duration: 0.1, gain: 0.06 });
      this.playTone({ type: 'triangle', freq: 930, endFreq: 1180, duration: 0.09, gain: 0.035, delay: 0.03 });
    },

    playCloudStretch() {
      this.playTone({ type: 'sine', freq: 380, endFreq: 760, duration: 0.18, gain: 0.065 });
      this.playTone({ type: 'triangle', freq: 570, endFreq: 990, duration: 0.16, gain: 0.035, delay: 0.03 });
    },

    playCloudCompress() {
      this.playTone({ type: 'triangle', freq: 640, endFreq: 260, duration: 0.14, gain: 0.065 });
      this.playTone({ type: 'sine', freq: 440, endFreq: 190, duration: 0.12, gain: 0.04, delay: 0.025 });
    },

    playEnergyDenied() {
      this.playTone({ type: 'sawtooth', freq: 170, endFreq: 120, duration: 0.12, gain: 0.045 });
      this.playTone({ type: 'sawtooth', freq: 150, endFreq: 105, duration: 0.12, gain: 0.04, delay: 0.09 });
    },

    playButtonClick() {
      this.playTone({ type: 'triangle', freq: 540, endFreq: 760, duration: 0.06, gain: 0.04 });
    },

    startMusic() {
      if (this.muted || this.bgmTimer !== null) return;
      const ac = this.ensure();
      if (!ac) return;
      // Whimsical sky-foundry pentatonic arpeggio loop (C5, E5, G5, A5, D5, E5, G5, B5)
      const notes = [523.25, 659.25, 783.99, 880.0, 587.33, 659.25, 783.99, 987.77];
      const bass = [130.81, 130.81, 164.81, 164.81, 146.83, 146.83, 196.0, 196.0];
      const tick = () => {
        if (this.muted || gameState.phase !== 'playing') return;
        const idx = this.bgmStep % notes.length;
        this.playTone({ type: 'sine', freq: notes[idx], duration: 0.28, gain: 0.022 });
        if (idx % 2 === 0) {
          this.playTone({ type: 'triangle', freq: bass[idx], duration: 0.48, gain: 0.024 });
        }
        this.bgmStep += 1;
      };
      tick();
      this.bgmTimer = window.setInterval(tick, 340);
    },

    stopMusic() {
      if (this.bgmTimer !== null) {
        window.clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
    },

    playJump() {
      this.playTone({ type: 'triangle', freq: 270, endFreq: 560, duration: 0.14, gain: 0.07 });
      this.playTone({ type: 'sine', freq: 420, endFreq: 740, duration: 0.11, gain: 0.04, delay: 0.02 });
    },

    playLand(heavy = false) {
      this.playTone({
        type: heavy ? 'triangle' : 'sine',
        freq: heavy ? 120 : 145,
        endFreq: heavy ? 46 : 68,
        duration: heavy ? 0.14 : 0.09,
        gain: heavy ? 0.085 : 0.055,
      });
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

    // Keep player inside resized viewport & seated on cloud deck
    if (gameState && gameState.player) {
      const pl = gameState.player;
      const minX = CONFIG.playerHalfW + 14;
      const maxX = Math.max(minX, width - CONFIG.playerHalfW - 14);
      const groundCenterY = getGroundY() - pl.height * 0.5;
      const minY = pl.height * 0.5 + 64;
      pl.x = clamp(pl.x, minX, maxX);
      if (pl.grounded || pl.y >= groundCenterY) {
        pl.y = groundCenterY;
        pl.vy = 0;
        pl.grounded = true;
      } else {
        pl.y = clamp(pl.y, minY, groundCenterY);
      }
    }

    if (gameState && gameState.goal && gameState.goal.active) {
      positionTutorialGoal();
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
      phase: 'title',          // 'title' | 'playing' | 'paused' | 'gameover' | 'tutorial_complete'
      mode: 'arcade',          // 'arcade' | 'tutorial'
      score: 0,
      bestScore: best,
      newBest: false,
      shift: 1,
      shiftProgress: 0,
      shiftQuota: CONFIG.shiftBaseQuota,
      combo: 0,
      comboTimer: 0,
      maxCombo: 0,

      tutorial: {
        moved: false,
        cloudLanded: false,
        cloudSelected: false,
        cloudStretched: false,
        cloudCompressed: false,
        elapsed: 0,
        completed: false,
      },

      goal: {
        active: false,
        x: view.width * 0.86,
        y: getGroundY() - 280,
        width: 150,
        height: 44,
        phase: 0,
      },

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
        energyPulseTimer: 0,
        compressPulseTimer: 0,
        energyDeniedTimer: 0,
      },

      player: {
        x: view.width * 0.5,
        y: getGroundY() - CONFIG.playerHeight * 0.5,
        vx: 0,
        vy: 0,
        radius: CONFIG.playerRadius,
        halfW: CONFIG.playerHalfW,
        height: CONFIG.playerHeight,
        facing: 1,             // 1 = right, -1 = left
        grounded: true,
        standingCloudId: null,
        lastLandedCloudId: null,
        cloudHopStreak: 0,
        landings: 0,
        hardFalls: 0,
        isFalling: false,
        fallStartY: getGroundY() - CONFIG.playerHeight * 0.5,
        fallDistance: 0,
        peakFallSpeed: 0,
        dropThroughTimer: 0,
        coyoteTimer: 0,
        jumpBuffer: 0,
        jumpHeld: false,
        runCycle: 0,
        scaleX: 1,
        scaleY: 1,
        scarfWave: 0,
        blinkTimer: 2.6,
        aimAngle: 0,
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
        driftingClouds: [],
        movingBlocks: [],
        energyBeams: [],
      },

      selectedCloudId: null,
      hoveredCloudId: null,

      particles: [],
      floatingTexts: [],

      spawners: {
        enemyTimer: 0.75,
        ingotTimer: 2.2,
        cloudTimer: 2.4,
      },

      background: {
        sparkles: [],
        mountains: [],
        clouds: [],
        foundries: [],
        smokePuffs: [],
        airships: [],
        birds: [],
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
  // 8. CARTOON SKY & FANTASY CLOUD FACTORY WORLD GENERATION
  // --------------------------------------------------------------------------
  function generateMountainRidge(segments, baseY, minAmp, maxAmp, peakChance) {
    const pts = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const wave =
        Math.sin(t * Math.PI * 2.5 + rand(-0.2, 0.2)) * 0.35 +
        Math.sin(t * Math.PI * 6.0 + rand(-0.3, 0.3)) * 0.2;
      const peak = Math.random() < peakChance ? rand(0.55, 1.0) : rand(0.15, 0.52);
      const h = lerp(minAmp, maxAmp, clamp(peak + wave * 0.25, 0, 1));
      pts.push({
        t,
        y: baseY - h,
        hasSnow: h > maxAmp * 0.62,
      });
    }
    return pts;
  }

  function initBackground() {
    const bg = gameState.background;
    bg.sparkles = [];
    bg.mountains = [];
    bg.clouds = [];
    bg.foundries = [];
    bg.smokePuffs = [];
    bg.airships = [];
    bg.birds = [];
    bg.embers = [];

    // Gentle twinkling sunlit sky motes
    for (let i = 0; i < 36; i++) {
      bg.sparkles.push({
        x: Math.random(),
        y: rand(0.05, 0.65),
        size: rand(1.4, 3.2),
        phase: rand(0, Math.PI * 2),
        speed: rand(1.2, 2.8),
      });
    }

    // 3 atmospheric-perspective cartoon mountain ranges fitting single screen
    bg.mountains = [
      {
        fill: '#89c4ee',
        shade: '#6aa9d9',
        outline: 'rgba(62, 118, 168, 0.28)',
        snow: '#f7fcff',
        baseY: 0.90,
        pts: generateMountainRidge(12, 0.84, 0.08, 0.26, 0.55),
      },
      {
        fill: '#5ba2d6',
        shade: '#4384ba',
        outline: 'rgba(42, 92, 140, 0.30)',
        snow: '#e6f6ff',
        baseY: 0.94,
        pts: generateMountainRidge(10, 0.89, 0.06, 0.19, 0.45),
      },
      {
        fill: '#4690b8',
        shade: '#357499',
        outline: 'rgba(32, 74, 106, 0.28)',
        snow: null,
        baseY: 1.0,
        pts: generateMountainRidge(14, 0.93, 0.03, 0.11, 0.3),
      },
    ];

    // Charming floating fantasy cloud factories (normalized slots so all fit on one screen)
    const factorySpecs = [
      { xNorm: 0.17, yNorm: 0.59, scale: 0.92, stacks: 2, speed: 4.5, palette: 'cream', bobSpeed: 0.9, gearDir: 1 },
      { xNorm: 0.50, yNorm: 0.65, scale: 1.15, stacks: 3, speed: 3.2, palette: 'gold', bobSpeed: 0.7, gearDir: -1 },
      { xNorm: 0.83, yNorm: 0.56, scale: 0.86, stacks: 2, speed: 5.0, palette: 'coral', bobSpeed: 1.05, gearDir: 1 },
    ];
    factorySpecs.forEach((spec, idx) => {
      bg.foundries.push({
        x: spec.xNorm * view.width,
        yNorm: spec.yNorm,
        scale: spec.scale,
        w: 168 * spec.scale,
        h: 108 * spec.scale,
        stacks: spec.stacks,
        palette: spec.palette,
        speed: spec.speed,
        bobSpeed: spec.bobSpeed,
        bobPhase: idx * 2.1,
        gearAngle: idx * 0.8,
        gearDir: spec.gearDir,
        smokeTimer: rand(0.1, 0.5),
      });
    });

    // Cute tiny drifting sky-blimps for fantasy factory charm
    bg.airships = [
      { x: view.width * 0.28, yNorm: 0.28, scale: 0.75, speed: 19, bobPhase: 0.4, color: '#ff8a5b' },
      { x: view.width * 0.74, yNorm: 0.40, scale: 0.55, speed: 13, bobPhase: 2.3, color: '#ffd15c' },
    ];

    // Expressive flapping cartoon birds
    for (let i = 0; i < 6; i++) {
      bg.birds.push({
        x: rand(0, view.width),
        yNorm: rand(0.12, 0.42),
        size: rand(6, 11),
        speed: rand(26, 44),
        flapPhase: rand(0, Math.PI * 2),
        flapSpeed: rand(5.5, 8.2),
      });
    }

    // 3 parallax layers of fluffy cartoon clouds
    const layers = [
      { count: 6, speed: 9, yMin: 0.14, yMax: 0.44, sizeMin: 0.65, sizeMax: 0.95, alpha: 0.86 },
      { count: 6, speed: 18, yMin: 0.38, yMax: 0.72, sizeMin: 0.80, sizeMax: 1.15, alpha: 0.78 },
      { count: 5, speed: 28, yMin: 0.86, yMax: 0.97, sizeMin: 1.15, sizeMax: 1.55, alpha: 0.96 },
    ];
    layers.forEach((layer, layerIndex) => {
      for (let i = 0; i < layer.count; i++) {
        bg.clouds.push({
          layer: layerIndex,
          x: ((i + rand(0.1, 0.9)) / layer.count) * (view.width + 260) - 130,
          yNorm: rand(layer.yMin, layer.yMax),
          rx: rand(76, 118) * rand(layer.sizeMin, layer.sizeMax),
          ry: rand(26, 42) * rand(layer.sizeMin, layer.sizeMax),
          speed: layer.speed * rand(0.85, 1.18),
          alpha: layer.alpha,
          bobPhase: rand(0, Math.PI * 2),
          puffs: [
            { ox: -0.52, oy: 0.14, r: 0.46 },
            { ox: -0.22, oy: -0.22, r: 0.64 },
            { ox: 0.14, oy: -0.32, r: 0.70 },
            { ox: 0.46, oy: -0.02, r: 0.54 },
            { ox: 0.66, oy: 0.18, r: 0.36 },
          ],
        });
      }
    });

    // Sunlit airy floating motes & golden dust
    for (let i = 0; i < 38; i++) {
      bg.embers.push({
        x: Math.random() * view.width,
        y: Math.random() * view.height,
        vx: rand(-12, 18),
        vy: rand(-34, -12),
        size: rand(1.6, 3.6),
        alpha: rand(0.35, 0.85),
        hue: Math.random() > 0.35 ? 'sun' : 'cyan',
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

    dom.overlayTutorialComplete.classList.toggle('visible', p === 'tutorial_complete');
    dom.overlayTutorialComplete.setAttribute('aria-hidden', String(p !== 'tutorial_complete'));

    dom.overlayLevel2Complete.classList.toggle('visible', p === 'level2_complete');
    dom.overlayLevel2Complete.setAttribute('aria-hidden', String(p !== 'level2_complete'));

    const showHud = p === 'playing' || p === 'paused';
    dom.hud.classList.toggle('visible', showHud);
    dom.hud.setAttribute('aria-hidden', String(!showHud));
    dom.gaugeWrap.classList.toggle('visible', showHud);
    dom.gaugeWrap.setAttribute('aria-hidden', String(!showHud));
    dom.hudControls.classList.toggle('hidden', !showHud);
    dom.tutorialBanner.classList.toggle('hidden', !(showHud && gameState.mode === 'tutorial'));
    if (!showHud) {
      dom.cloudInspector.classList.add('hidden');
    }

    dom.titleBest.textContent = String(gameState.bestScore);
  }

  function positionTutorialGoal() {
    const deckY = getGroundY();
    gameState.goal.x = Math.min(view.width - 104, view.width * 0.86);
    gameState.goal.y = Math.max(175, deckY - 270);
    gameState.goal.width = clamp(view.width * 0.12, 128, 168);
    gameState.goal.height = 42;
  }

  function seedTutorialLevel() {
    const deckY = getGroundY();
    positionTutorialGoal();
    gameState.goal.active = true;
    gameState.goal.phase = 0;

    // Gentle, wide, very slow-moving cloud staircase leading right to the Goal Beacon
    const steps = [
      { x: view.width * 0.28, y: Math.max(165, deckY - 92), width: 162, speed: 6, duration: 38, dir: 1 },
      { x: view.width * 0.48, y: Math.max(160, deckY - 168), width: 168, speed: 5, duration: 40, dir: -1 },
      { x: view.width * 0.68, y: Math.max(155, deckY - 236), width: 164, speed: 6, duration: 40, dir: 1 },
    ];
    for (let i = 0; i < steps.length; i++) {
      spawnDriftingCloud({ ...steps[i], instant: true });
    }

    // Welcoming Aether Ingot breadcrumbs guiding the jump arc toward the Goal
    spawnIngot(view.width * 0.28, Math.max(115, deckY - 148));
    spawnIngot(view.width * 0.48, Math.max(115, deckY - 224));
    spawnIngot(view.width * 0.68, Math.max(115, deckY - 292));
  }

  function seedLevel2() {
    const deckY = getGroundY();
    positionTutorialGoal();
    gameState.goal.y = Math.max(155, deckY - 305);
    gameState.goal.width = clamp(view.width * 0.10, 108, 140);
    gameState.goal.active = true;
    gameState.goal.phase = 0;

    // Narrower, faster drifting clouds with shorter lifetimes across wider gaps
    const platforms = [
      { x: view.width * 0.24, y: Math.max(155, deckY - 102), width: 92, speed: 40, duration: 9.5, dir: 1 },
      { x: view.width * 0.44, y: Math.max(150, deckY - 188), width: 84, speed: 46, duration: 8.5, dir: -1 },
      { x: view.width * 0.64, y: Math.max(145, deckY - 266), width: 78, speed: 52, duration: 8.0, dir: 1 },
      { x: view.width * 0.76, y: Math.max(145, deckY - 160), width: 88, speed: 42, duration: 9.0, dir: -1 },
    ];
    for (let i = 0; i < platforms.length; i++) {
      spawnDriftingCloud({ ...platforms[i], instant: true });
    }

    // Two patrolling sky-cinders guarding the upper ascent
    spawnEnemy('cinder', { x: view.width * 0.56, y: Math.max(130, deckY - 235) });
    spawnEnemy('cinder', { x: view.width * 0.80, y: Math.max(130, deckY - 255) });

    // Moving Sky-Forge Obstacle Blocks with 3 distinct movement patterns
    spawnMovingBlock({
      pattern: 'vertical',
      x: view.width * 0.34,
      y: Math.max(150, deckY - 145),
      width: 58,
      height: 30,
      rangeY: 58,
      speed: 2.2,
      hazard: false,
    });
    spawnMovingBlock({
      pattern: 'horizontal',
      x: view.width * 0.55,
      y: Math.max(145, deckY - 224),
      width: 66,
      height: 28,
      rangeX: 95,
      speed: 2.0,
      hazard: true,
    });
    spawnMovingBlock({
      pattern: 'orbit',
      x: view.width * 0.74,
      y: Math.max(140, deckY - 250),
      width: 52,
      height: 28,
      rangeX: 54,
      rangeY: 42,
      speed: 2.3,
      hazard: true,
    });
  }

  function startLevel2() {
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
    audio.ensure();
    gameState.mode = 'level2';
    resetRunState();
    gameState.shift = 2;
    gameState.phase = 'playing';
    syncOverlays();
    updateHud(true);
    audio.playShiftUp();
    audio.startMusic();
  }

  function computeEnergyEfficiencyBonus(maxBonus) {
    const ratio = clamp(gameState.dilation.energy / Math.max(1, gameState.dilation.maxEnergy), 0, 1);
    return Math.round(ratio * maxBonus);
  }

  function completeLevel2() {
    if (gameState.tutorial.completed) return;
    gameState.tutorial.completed = true;
    gameState.phase = 'level2_complete';
    gameState.dilation.active = false;
    audio.updateDilationHum(false, 0);

    const clearBonus = 1000;
    const energyBonus = computeEnergyEfficiencyBonus(600);
    const totalBonus = clearBonus + energyBonus;
    const g = gameState.goal;
    addScore(totalBonus, g.x, g.y - 44, '#ffe066', false);
    spawnFloatingText(g.x, g.y - 72, `ENERGY BONUS +${energyBonus}`, '#4de3ff', 13);

    spawnRing(g.x, g.y - 34, 160, '#ffe066', 0.65, 4);
    spawnRing(g.x, g.y - 34, 110, '#4de3ff', 0.5, 3);
    spawnParticles(g.x, g.y - 34, 26, '#ffe066', 90, 270, 3, 6.5, 0.35, 0.85);
    spawnParticles(g.x, g.y - 34, 18, '#4de3ff', 80, 240, 2.5, 5.5, 0.3, 0.75);
    audio.playShiftUp();

    dom.l2Score.textContent = String(gameState.score);
    dom.l2Time.textContent = `${gameState.tutorial.elapsed.toFixed(1)}s`;
    dom.l2EnergyBonus.textContent = `+${energyBonus}`;
    updateHud(true);
    syncOverlays();
  }

  function startTutorial() {
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
    audio.ensure();
    gameState.mode = 'tutorial';
    resetRunState();
    gameState.phase = 'playing';
    syncOverlays();
    updateHud(true);
    audio.playShiftUp();
    audio.startMusic();
  }

  function completeTutorial() {
    if (gameState.tutorial.completed) return;
    gameState.tutorial.completed = true;
    gameState.phase = 'tutorial_complete';
    gameState.dilation.active = false;
    audio.updateDilationHum(false, 0);

    const clearBonus = 500;
    const energyBonus = computeEnergyEfficiencyBonus(300);
    const totalBonus = clearBonus + energyBonus;
    const g = gameState.goal;
    addScore(totalBonus, g.x, g.y - 44, '#ffe066', false);
    spawnFloatingText(g.x, g.y - 72, `ENERGY BONUS +${energyBonus}`, '#4de3ff', 13);

    // Celebratory golden & cyan confetti burst at the Goal Beacon
    spawnRing(g.x, g.y - 34, 150, '#ffe066', 0.65, 4);
    spawnRing(g.x, g.y - 34, 100, '#4de3ff', 0.5, 3);
    spawnParticles(g.x, g.y - 34, 24, '#ffe066', 90, 260, 3, 6.5, 0.35, 0.85);
    spawnParticles(g.x, g.y - 34, 18, '#4de3ff', 80, 240, 2.5, 5.5, 0.3, 0.75);
    audio.playShiftUp();

    dom.tutScore.textContent = String(gameState.score);
    dom.tutTime.textContent = `${gameState.tutorial.elapsed.toFixed(1)}s`;
    dom.tutEnergyBonus.textContent = `+${energyBonus}`;
    updateHud(true);
    syncOverlays();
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

    const isTutorial = gameState.mode === 'tutorial';
    const isLevel2 = gameState.mode === 'level2';
    gameState.dilation.active = false;
    gameState.dilation.radius = 0;
    gameState.dilation.alpha = 0;
    gameState.dilation.maxEnergy = isTutorial
      ? CONFIG.tutorialMaxEnergy
      : isLevel2
      ? CONFIG.level2MaxEnergy
      : CONFIG.dilationMaxEnergy;
    gameState.dilation.energy = gameState.dilation.maxEnergy;
    gameState.dilation.cooldownLock = false;
    gameState.dilation.energyPulseTimer = 0;
    gameState.dilation.compressPulseTimer = 0;
    gameState.dilation.energyDeniedTimer = 0;

    gameState.tutorial.moved = false;
    gameState.tutorial.cloudLanded = false;
    gameState.tutorial.cloudSelected = false;
    gameState.tutorial.cloudStretched = false;
    gameState.tutorial.cloudCompressed = false;
    gameState.tutorial.elapsed = 0;
    gameState.tutorial.completed = false;
    gameState.goal.active = false;

    const pl = gameState.player;
    pl.x = isTutorial || isLevel2 ? Math.max(82, view.width * 0.12) : view.width * 0.5;
    pl.y = getGroundY() - pl.height * 0.5;
    pl.vx = 0;
    pl.vy = 0;
    pl.facing = 1;
    pl.grounded = true;
    pl.standingCloudId = null;
    pl.lastLandedCloudId = null;
    pl.cloudHopStreak = 0;
    pl.landings = 0;
    pl.hardFalls = 0;
    pl.isFalling = false;
    pl.fallStartY = pl.y;
    pl.fallDistance = 0;
    pl.peakFallSpeed = 0;
    pl.dropThroughTimer = 0;
    pl.coyoteTimer = 0;
    pl.jumpBuffer = 0;
    pl.jumpHeld = false;
    pl.runCycle = 0;
    pl.scaleX = 1;
    pl.scaleY = 1;
    pl.aimAngle = 0;
    pl.hp = CONFIG.playerMaxHp;
    pl.invulnTimer = 1.1;
    pl.fireCooldown = 0;
    pl.bank = 0;

    gameState.entities.bullets.length = 0;
    gameState.entities.enemyBullets.length = 0;
    gameState.entities.enemies.length = 0;
    gameState.entities.ingots.length = 0;
    gameState.entities.rings.length = 0;
    gameState.entities.driftingClouds.length = 0;
    gameState.entities.movingBlocks.length = 0;
    gameState.entities.energyBeams.length = 0;
    gameState.selectedCloudId = null;
    gameState.hoveredCloudId = null;
    gameState.particles.length = 0;
    gameState.floatingTexts.length = 0;

    gameState.spawners.enemyTimer = 0.65;
    gameState.spawners.ingotTimer = 1.8;
    gameState.spawners.cloudTimer = 3.0;

    if (isTutorial) {
      seedTutorialLevel();
      spawnRing(pl.x, pl.y, 110, '#ffe066', 0.55);
    } else if (isLevel2) {
      seedLevel2();
      spawnRing(pl.x, pl.y, 110, '#ff9d47', 0.55);
    } else {
      // Seed an inviting set of drifting cloud objects across the sky
      seedInitialDriftingClouds();

      // Seed inviting jump-reachable ingots along the cloud deck
      const deckY = getGroundY();
      spawnIngot(view.width * 0.34, deckY - 125);
      spawnIngot(view.width * 0.66, deckY - 125);
      spawnRing(pl.x, pl.y, 120, '#5ce6ff', 0.55);
    }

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
    gameState.mode = 'arcade';
    resetRunState();
    gameState.phase = 'playing';
    syncOverlays();
    updateHud(true);
    audio.playShiftUp();
    audio.startMusic();
  }

  function togglePause() {
    if (gameState.phase === 'playing') {
      gameState.phase = 'paused';
      gameState.dilation.active = false;
      audio.updateDilationHum(false, 0);
      audio.stopMusic();
      syncOverlays();
    } else if (gameState.phase === 'paused') {
      gameState.phase = 'playing';
      gameState.lastTimestamp = performance.now();
      audio.startMusic();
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
    gameState.selectedCloudId = null;
    gameState.hoveredCloudId = null;
    gameState.goal.active = false;
    gameState.mode = 'arcade';
    canvas.classList.remove('pointer-cloud');
    audio.updateDilationHum(false, 0);
    audio.stopMusic();
    syncOverlays();
  }

  function endGame() {
    gameState.phase = 'gameover';
    gameState.dilation.active = false;
    audio.updateDilationHum(false, 0);
    audio.stopMusic();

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
  function spawnRing(x, y, maxRadius, color, duration = 0.45, lineWidth = 2.5, shrink = false) {
    gameState.entities.rings.push({
      x,
      y,
      r: shrink ? maxRadius : 8,
      maxRadius,
      color,
      life: duration,
      maxLife: duration,
      lineWidth,
      shrink,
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

  // --------------------------------------------------------------------------
  // 10B. DRIFTING CLOUD OBJECTS (position, size, speed, duration, state)
  // --------------------------------------------------------------------------
  let nextDriftingCloudId = 1;

  function createDriftingCloud(options = {}) {
    const deckY = getGroundY();
    const width = options.width !== undefined ? options.width : rand(92, 152);
    const height = options.height !== undefined ? options.height : width * rand(0.32, 0.39);
    const minX = width * 0.5 + 32;
    const maxX = Math.max(minX, view.width - width * 0.5 - 32);
    const minY = Math.max(130, view.height * 0.24);
    const maxY = Math.max(minY + 40, deckY - 96);

    const x = options.x !== undefined ? clamp(options.x, minX, maxX) : rand(minX, maxX);
    const y = options.y !== undefined ? clamp(options.y, minY, maxY) : rand(minY, maxY);
    const duration = options.duration !== undefined ? options.duration : rand(13, 22);
    const dir = options.dir !== undefined ? options.dir : (Math.random() < 0.5 ? -1 : 1);
    const speedMag = options.speed !== undefined ? options.speed : rand(14, 34);

    return {
      id: nextDriftingCloudId++,
      x,
      y,
      baseY: y,
      width,
      baseWidth: width,
      height,
      scale: options.instant ? 1 : 0.18,
      stretchScaleX: 1,
      stretchScaleY: 1,
      baseSpeed: speedMag,
      vx: dir * speedMag,
      vy: 0,
      bobPhase: rand(0, Math.PI * 2),
      bobSpeed: rand(1.0, 1.8),
      bobAmp: rand(4, 9),
      baseDuration: duration,
      duration,
      timeLeft: options.timeLeft !== undefined ? options.timeLeft : duration,
      dilationRatio: 1,
      age: 0,
      state: options.instant ? 'drifting' : 'forming', // 'forming' | 'drifting' | 'warning' | 'dispersing' | 'dispersed'
      isPlatform: Boolean(options.instant),
      alpha: options.instant ? 1 : 0,
      dilated: false,
      managedFlash: 0,
      formDuration: 0.45,
      disperseDuration: 0.72,
      disperseProgress: 0,
      shedTimer: rand(0.2, 0.45),
      lastScoreAt: -10,
      puffs: [
        { ox: -0.34, oy: 0.12, r: rand(0.28, 0.34) },
        { ox: -0.14, oy: -0.18, r: rand(0.36, 0.42) },
        { ox: 0.12, oy: -0.22, r: rand(0.38, 0.44) },
        { ox: 0.34, oy: 0.06, r: rand(0.29, 0.36) },
      ],
    };
  }

  function spawnDriftingCloud(options = {}) {
    const cloud = createDriftingCloud(options);
    gameState.entities.driftingClouds.push(cloud);
    return cloud;
  }

  function isCloudStablePlatform(cloud) {
    return Boolean(
      cloud &&
      cloud.state === 'drifting' &&
      cloud.timeLeft > cloud.duration * CONFIG.cloudStableRatio
    );
  }

  function getCloudPlatformSurface(cloud) {
    return {
      topY: cloud.y - cloud.height * 0.36 * cloud.scale * cloud.stretchScaleY,
      halfW: cloud.width * 0.44 * cloud.scale * cloud.stretchScaleX,
    };
  }

  function seedInitialDriftingClouds() {
    const deckY = getGroundY();
    const presets = [
      { x: view.width * 0.28, y: Math.max(150, deckY - 106), width: 142, speed: 18, duration: 18, dir: 1 },
      { x: view.width * 0.50, y: Math.max(150, deckY - 202), width: 156, speed: 15, duration: 22, dir: -1 },
      { x: view.width * 0.72, y: Math.max(150, deckY - 110), width: 134, speed: 20, duration: 16, dir: -1 },
      { x: view.width * 0.36, y: Math.max(130, deckY - 290), width: 124, speed: 22, duration: 15, dir: 1 },
      { x: view.width * 0.64, y: Math.max(130, deckY - 298), width: 132, speed: 17, duration: 20, dir: -1 },
    ];
    for (let i = 0; i < presets.length; i++) {
      spawnDriftingCloud({ ...presets[i], instant: true });
    }
  }

  let nextMovingBlockId = 1;

  function spawnMovingBlock(options = {}) {
    const block = {
      id: nextMovingBlockId++,
      pattern: options.pattern || 'horizontal', // 'horizontal' | 'vertical' | 'orbit'
      anchorX: options.x !== undefined ? options.x : view.width * 0.5,
      anchorY: options.y !== undefined ? options.y : view.height * 0.5,
      x: options.x !== undefined ? options.x : view.width * 0.5,
      y: options.y !== undefined ? options.y : view.height * 0.5,
      dx: 0,
      dy: 0,
      width: options.width || 60,
      height: options.height || 28,
      rangeX: options.rangeX !== undefined ? options.rangeX : 80,
      rangeY: options.rangeY !== undefined ? options.rangeY : 50,
      speed: options.speed !== undefined ? options.speed : 2.0,
      phase: options.phase !== undefined ? options.phase : rand(0, Math.PI * 2),
      hazard: Boolean(options.hazard),
      dilated: false,
    };
    gameState.entities.movingBlocks.push(block);
    return block;
  }

  function updateMovingBlocks(dt) {
    const blocks = gameState.entities.movingBlocks;
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      b.dilated = isInsideDilation(b.x, b.y);
      const localDt = dt * (b.dilated ? gameState.dilation.timeScale : 1);
      b.phase += localDt * b.speed;

      const prevX = b.x;
      const prevY = b.y;
      if (b.pattern === 'horizontal') {
        b.x = b.anchorX + Math.sin(b.phase) * b.rangeX;
        b.y = b.anchorY;
      } else if (b.pattern === 'vertical') {
        b.x = b.anchorX;
        b.y = b.anchorY + Math.sin(b.phase) * b.rangeY;
      } else if (b.pattern === 'orbit') {
        b.x = b.anchorX + Math.cos(b.phase) * b.rangeX;
        b.y = b.anchorY + Math.sin(b.phase) * b.rangeY;
      }
      b.dx = b.x - prevX;
      b.dy = b.y - prevY;
    }
  }

  function resolveMovingBlockCollisions() {
    const blocks = gameState.entities.movingBlocks;
    if (blocks.length === 0) return;
    const pl = gameState.player;
    const pHalfW = pl.halfW;
    const pHalfH = pl.height * 0.5;

    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      const bHalfW = b.width * 0.5;
      const bHalfH = b.height * 0.5;

      const overlapX = (pHalfW + bHalfW) - Math.abs(pl.x - b.x);
      const overlapY = (pHalfH + bHalfH) - Math.abs(pl.y - b.y);
      if (overlapX <= 0 || overlapY <= 0) continue;

      if (b.hazard) {
        damagePlayer(b.x, b.y);
      }

      // Resolve along the minimum penetration axis (AABB)
      if (overlapX < overlapY) {
        if (pl.x < b.x) {
          pl.x = b.x - bHalfW - pHalfW;
          if (pl.vx > 0) pl.vx = 0;
        } else {
          pl.x = b.x + bHalfW + pHalfW;
          if (pl.vx < 0) pl.vx = 0;
        }
      } else {
        if (pl.y < b.y) {
          // Landed on top of the moving block
          const wasAirborne = !pl.grounded;
          pl.y = b.y - bHalfH - pHalfH;
          if (pl.vy > 0) pl.vy = 0;
          pl.grounded = true;
          pl.isFalling = false;
          pl.fallDistance = 0;
          pl.x = clamp(pl.x + b.dx, pHalfW + 14, view.width - pHalfW - 14);
          if (wasAirborne && !b.hazard) {
            addScore(75, pl.x, b.y - bHalfH - 18, '#ffe066', false);
          }
        } else {
          // Bonked head on bottom of the moving block
          pl.y = b.y + bHalfH + pHalfH;
          if (pl.vy < 0) pl.vy = 0;
          spawnParticles(pl.x, b.y + bHalfH, 4, '#ffd15c', 30, 90, 1.8, 3.2, 0.14, 0.3);
        }
      }
    }
  }

  function findCloudAtPoint(px, py) {
    const clouds = gameState.entities.driftingClouds;
    for (let i = clouds.length - 1; i >= 0; i--) {
      const cl = clouds[i];
      if (cl.state === 'dispersing' || cl.state === 'dispersed') continue;
      const rx = cl.width * 0.52 * cl.scale + 8;
      const ry = cl.height * 0.62 * cl.scale + 8;
      const dx = px - cl.x;
      const dy = py - cl.y;
      if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1) {
        return cl;
      }
    }
    return null;
  }

  function getSelectedCloud() {
    if (gameState.selectedCloudId === null) return null;
    const clouds = gameState.entities.driftingClouds;
    for (let i = 0; i < clouds.length; i++) {
      if (clouds[i].id === gameState.selectedCloudId) {
        return clouds[i];
      }
    }
    return null;
  }

  function selectCloud(cloud) {
    if (!cloud) {
      gameState.selectedCloudId = null;
      return;
    }
    gameState.selectedCloudId = cloud.id;
    if (gameState.mode === 'tutorial') {
      gameState.tutorial.cloudSelected = true;
    }
    spawnRing(cloud.x, cloud.y, Math.max(cloud.width, cloud.height) * 0.68, '#ffd15c', 0.34, 2.5);
    audio.playCloudSelect();
  }

  function spawnEnergyBeam(fromX, fromY, cloud, color = '#4de3ff', duration = 0.42) {
    gameState.entities.energyBeams.push({
      fromX,
      fromY,
      cloudId: cloud.id,
      toX: cloud.x,
      toY: cloud.y,
      color,
      life: duration,
      maxLife: duration,
      seed: rand(0, Math.PI * 2),
    });
  }

  function dilateCloud(cloud, deltaSeconds) {
    if (!cloud || cloud.state === 'dispersing' || cloud.state === 'dispersed') return false;
    const isStretch = deltaSeconds > 0;
    const step = Math.abs(deltaSeconds);

    if (isStretch) {
      const cost = CONFIG.cloudStretchEnergyCost;
      // Check dilation energy availability before stretching
      if (gameState.dilation.cooldownLock || gameState.dilation.energy < cost) {
        gameState.dilation.energyDeniedTimer = 0.35;
        spawnFloatingText(cloud.x, cloud.y - cloud.height * 0.72, `NEED ${cost} EN`, '#ff6259', 13);
        audio.playEnergyDenied();
        updateHud(true);
        return false;
      }

      if (cloud.duration >= CONFIG.cloudMaxDuration && cloud.timeLeft >= CONFIG.cloudMaxDuration) {
        spawnFloatingText(cloud.x, cloud.y - cloud.height * 0.72, 'MAX DURATION', '#ffd15c', 12);
        return false;
      }

      // Consume dilation energy
      gameState.dilation.energy = Math.max(0, gameState.dilation.energy - cost);
      gameState.dilation.energyPulseTimer = 0.38;
      if (gameState.dilation.energy <= 0) {
        gameState.dilation.cooldownLock = true;
      }

      const nextDuration = clamp(cloud.duration + step, CONFIG.cloudMinDuration, CONFIG.cloudMaxDuration);
      cloud.duration = nextDuration;
      cloud.timeLeft = Math.min(cloud.duration, cloud.timeLeft + step);
      cloud.dilationRatio = cloud.duration / cloud.baseDuration;
      cloud.managedFlash = 0.48;
      cloud.stretchScaleX = 1.32;
      cloud.stretchScaleY = 0.80;

      // Update width & slow horizontal drift slightly as cloud stretches
      cloud.width = clamp(cloud.baseWidth * lerp(0.84, 1.32, (cloud.dilationRatio - 0.5) / 1.5), 74, 220);
      const dir = cloud.vx >= 0 ? 1 : -1;
      cloud.vx = dir * (cloud.baseSpeed / clamp(cloud.dilationRatio, 0.72, 1.55));

      if (cloud.timeLeft > cloud.duration * 0.35 && cloud.state === 'warning') {
        cloud.state = 'drifting';
      }

      // Rich stretch visual effects: backpack beam, double rings, horizontal sparkle burst
      const pl = gameState.player;
      const packX = pl.x - pl.facing * 12;
      const packY = pl.y + 4;
      spawnEnergyBeam(packX, packY, cloud, '#4de3ff', 0.42);
      spawnRing(cloud.x, cloud.y, cloud.width * 0.86, '#4de3ff', 0.42, 3);
      spawnRing(cloud.x, cloud.y, cloud.width * 0.62, '#ffe066', 0.32, 2.2);
      for (let s = 0; s < 14; s++) {
        const side = s % 2 === 0 ? 1 : -1;
        gameState.particles.push({
          x: cloud.x + side * rand(4, cloud.width * 0.25),
          y: cloud.y + rand(-cloud.height * 0.35, cloud.height * 0.35),
          vx: side * rand(85, 225),
          vy: rand(-55, 55),
          size: rand(2.2, 4.8),
          color: s % 3 === 0 ? '#ffe066' : s % 3 === 1 ? '#ffffff' : '#4de3ff',
          life: rand(0.28, 0.55),
          maxLife: 0.55,
          drag: rand(2.2, 3.6),
        });
      }
      spawnFloatingText(cloud.x, cloud.y - cloud.height * 0.76, `+${step.toFixed(1)}s · -${cost} EN`, '#5ce6ff', 13);
      if (gameState.mode === 'tutorial') {
        gameState.tutorial.cloudStretched = true;
      }
      audio.playCloudStretch();
    } else {
      const cost = CONFIG.cloudCompressEnergyCost;
      // Check dilation energy availability before compressing
      if (gameState.dilation.cooldownLock || gameState.dilation.energy < cost) {
        gameState.dilation.energyDeniedTimer = 0.35;
        spawnFloatingText(cloud.x, cloud.y - cloud.height * 0.72, `NEED ${cost} EN`, '#ff6259', 13);
        audio.playEnergyDenied();
        updateHud(true);
        return false;
      }

      // Consume dilation energy
      gameState.dilation.energy = Math.max(0, gameState.dilation.energy - cost);
      gameState.dilation.compressPulseTimer = 0.38;
      if (gameState.dilation.energy <= 0) {
        gameState.dilation.cooldownLock = true;
      }

      const nextDuration = clamp(cloud.duration - step, CONFIG.cloudMinDuration, CONFIG.cloudMaxDuration);
      cloud.duration = nextDuration;
      cloud.timeLeft = Math.max(0, cloud.timeLeft - step);
      cloud.dilationRatio = cloud.duration / cloud.baseDuration;
      cloud.managedFlash = 0.38;
      // Snappy horizontal squeeze / shrink impulse
      cloud.stretchScaleX = 0.68;
      cloud.stretchScaleY = 1.32;

      // Condense width & speed up horizontal drift slightly as cloud compresses
      cloud.width = clamp(cloud.baseWidth * lerp(0.84, 1.32, (cloud.dilationRatio - 0.5) / 1.5), 74, 220);
      const dir = cloud.vx >= 0 ? 1 : -1;
      cloud.vx = dir * (cloud.baseSpeed / clamp(cloud.dilationRatio, 0.65, 1.55));

      // Amber tether beam + imploding shrink rings + inward-suction sparkle burst
      const pl = gameState.player;
      spawnEnergyBeam(pl.x - pl.facing * 12, pl.y + 4, cloud, '#ffaa4a', 0.38);
      spawnRing(cloud.x, cloud.y, cloud.width * 0.96, '#ff9d47', 0.36, 3, true);
      spawnRing(cloud.x, cloud.y, cloud.width * 0.64, '#ffe08a', 0.28, 2.2, true);
      for (let s = 0; s < 12; s++) {
        const ang = (s / 12) * Math.PI * 2 + rand(-0.2, 0.2);
        const startDist = cloud.width * rand(0.45, 0.68);
        const sx = cloud.x + Math.cos(ang) * startDist;
        const sy = cloud.y + Math.sin(ang) * startDist * 0.55;
        const speed = rand(120, 210);
        gameState.particles.push({
          x: sx,
          y: sy,
          vx: -Math.cos(ang) * speed,
          vy: -Math.sin(ang) * speed * 0.6,
          size: rand(2.2, 4.6),
          color: s % 3 === 0 ? '#fff5d6' : s % 3 === 1 ? '#ffd15c' : '#ff9442',
          life: rand(0.24, 0.42),
          maxLife: 0.42,
          drag: 1.4,
        });
      }

      if (cloud.timeLeft <= 0) {
        cloud.state = 'dispersing';
        cloud.disperseProgress = 0;
        addScore(60, cloud.x, cloud.y - 12, '#ffd15c', false);
        spawnParticles(cloud.x, cloud.y, 14, '#ffe08a', 45, 165, 2.5, 5.5, 0.28, 0.62);
        spawnFloatingText(cloud.x, cloud.y - cloud.height * 0.72, `COMPRESSED! -${cost} EN`, '#ffd15c', 13);
      } else {
        if (cloud.timeLeft <= cloud.duration * 0.35) {
          cloud.state = 'warning';
        }
        spawnFloatingText(cloud.x, cloud.y - cloud.height * 0.76, `-${step.toFixed(1)}s · -${cost} EN`, '#ffb55e', 13);
      }
      if (gameState.mode === 'tutorial') {
        gameState.tutorial.cloudCompressed = true;
      }
      audio.playCloudCompress();
    }

    updateHud(true);
    return true;
  }

  function stretchSelectedCloud() {
    const target = getSelectedCloud();
    if (!target) return false;
    return dilateCloud(target, CONFIG.cloudDilateStep);
  }

  function compressSelectedCloud() {
    const target = getSelectedCloud();
    if (!target) return false;
    return dilateCloud(target, -CONFIG.cloudDilateStep);
  }

  function stabilizeCloud(cloud, amount, awardPoints = true) {
    if (cloud.state === 'dispersing' || cloud.state === 'dispersed') return false;
    const prevState = cloud.state;
    cloud.timeLeft = Math.min(cloud.duration, cloud.timeLeft + amount);
    cloud.managedFlash = 0.28;
    if (cloud.timeLeft > cloud.duration * 0.35 && prevState === 'warning') {
      cloud.state = 'drifting';
    }
    if (awardPoints && gameState.phase === 'playing' && gameState.time - cloud.lastScoreAt > 1.4) {
      cloud.lastScoreAt = gameState.time;
      addScore(40, cloud.x, cloud.y - cloud.height * 0.65, '#4ee8ff', false);
      spawnParticles(cloud.x, cloud.y, 5, '#63ebff', 35, 110, 2, 4, 0.2, 0.4);
      audio.playGraze();
    }
    return true;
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
      } else if (gameState.phase === 'playing' && gameState.selectedCloudId !== null) {
        if (code === 'KeyE' || code === 'Equal' || code === 'NumpadAdd') {
          stretchSelectedCloud();
        } else if (code === 'KeyQ' || code === 'Minus' || code === 'NumpadSubtract') {
          compressSelectedCloud();
        }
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
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      gameState.input.mouseX = mx;
      gameState.input.mouseY = my;
      gameState.input.mouseMoved = true;

      if (gameState.phase === 'playing') {
        const hitCloud = findCloudAtPoint(mx, my);
        gameState.hoveredCloudId = hitCloud ? hitCloud.id : null;
        canvas.classList.toggle('pointer-cloud', Boolean(hitCloud));
      } else {
        gameState.hoveredCloudId = null;
        canvas.classList.remove('pointer-cloud');
      }
    });

    canvas.addEventListener('mousedown', (e) => {
      if (gameState.phase !== 'playing') return;
      audio.ensure();
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      gameState.input.mouseX = mx;
      gameState.input.mouseY = my;

      if (e.button === 0) {
        const hitCloud = findCloudAtPoint(mx, my);
        if (hitCloud) {
          // Clicking a cloud selects it and highlights its remaining lifetime
          selectCloud(hitCloud);
          gameState.input.mouseFire = false;
          updateHud(true);
        } else {
          // Clicking empty sky clears selection and fires normally
          if (gameState.selectedCloudId !== null) {
            gameState.selectedCloudId = null;
            updateHud(true);
          }
          gameState.input.mouseFire = true;
        }
      }
      if (e.button === 2) gameState.input.mouseDilate = true;
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) gameState.input.mouseFire = false;
      if (e.button === 2) gameState.input.mouseDilate = false;
    });

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // Mouse wheel stretches (up) or compresses (down) selected/hovered cloud
    canvas.addEventListener('wheel', (e) => {
      if (gameState.phase !== 'playing') return;
      const target =
        getSelectedCloud() ||
        (gameState.hoveredCloudId !== null
          ? gameState.entities.driftingClouds.find((c) => c.id === gameState.hoveredCloudId)
          : null);
      if (!target) return;
      e.preventDefault();
      audio.ensure();
      if (gameState.selectedCloudId !== target.id) {
        gameState.selectedCloudId = target.id;
      }
      if (e.deltaY < 0) dilateCloud(target, CONFIG.cloudDilateStep);
      else if (e.deltaY > 0) dilateCloud(target, -CONFIG.cloudDilateStep);
    }, { passive: false });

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
    dom.btnTutorial.addEventListener('click', startTutorial);
    dom.btnLevel2.addEventListener('click', startLevel2);
    dom.btnStart.addEventListener('click', startGame);
    dom.btnResume.addEventListener('click', togglePause);
    dom.btnRestartPause.addEventListener('click', () =>
      gameState.mode === 'tutorial' ? startTutorial() : gameState.mode === 'level2' ? startLevel2() : startGame()
    );
    dom.btnTitlePause.addEventListener('click', returnToTitle);
    dom.btnRetry.addEventListener('click', () => (gameState.mode === 'level2' ? startLevel2() : startGame()));
    dom.btnTitleGo.addEventListener('click', returnToTitle);
    dom.btnTutLevel2.addEventListener('click', startLevel2);
    dom.btnTutArcade.addEventListener('click', startGame);
    dom.btnTutReplay.addEventListener('click', startTutorial);
    dom.btnTutTitle.addEventListener('click', returnToTitle);
    dom.btnL2Arcade.addEventListener('click', startGame);
    dom.btnL2Replay.addEventListener('click', startLevel2);
    dom.btnL2Title.addEventListener('click', returnToTitle);
    dom.btnPause.addEventListener('click', togglePause);
    dom.btnMute.addEventListener('click', () => audio.toggleMute());
    dom.btnCloudStretch.addEventListener('click', () => {
      audio.ensure();
      stretchSelectedCloud();
    });
    dom.btnCloudCompress.addEventListener('click', () => {
      audio.ensure();
      compressSelectedCloud();
    });

    // Tactile click sound for all UI buttons
    if (typeof document.querySelectorAll === 'function') {
      const allButtons = document.querySelectorAll('button');
      for (let i = 0; i < allButtons.length; i++) {
        allButtons[i].addEventListener('click', () => audio.playButtonClick());
      }
    }
  }

  // --------------------------------------------------------------------------
  // 12. SIMULATION UPDATE
  // --------------------------------------------------------------------------
  function updateBackground(dt) {
    const bg = gameState.background;
    const dilationFactor = gameState.dilation.active ? 0.45 : 1;

    // Floating fantasy cloud factories gently drift and puff cartoon steam clouds
    for (let i = 0; i < bg.foundries.length; i++) {
      const f = bg.foundries[i];
      f.x -= f.speed * dt * dilationFactor;
      f.bobPhase += dt * f.bobSpeed * dilationFactor;
      f.gearAngle += dt * 0.85 * f.gearDir * dilationFactor;

      if (f.x + f.w * 0.85 < -110) {
        f.x = view.width + f.w * 0.75 + 60;
      }

      // Emit fluffy rising cartoon smoke puffs from stacks
      f.smokeTimer -= dt * dilationFactor;
      if (f.smokeTimer <= 0 && bg.smokePuffs.length < 48) {
        f.smokeTimer = rand(0.42, 0.78);
        const stackIndex = Math.floor(Math.random() * f.stacks);
        const baseY = view.height * f.yNorm + Math.sin(f.bobPhase) * 6;
        const sx =
          f.x -
          f.w * 0.24 +
          (f.stacks > 1 ? (stackIndex / (f.stacks - 1)) * (f.w * 0.48) : f.w * 0.24);
        const sy = baseY - f.h * 0.86;
        bg.smokePuffs.push({
          x: sx,
          y: sy,
          vx: rand(-18, -6),
          vy: rand(-34, -20),
          r: rand(7, 12) * f.scale,
          grow: rand(10, 16),
          life: rand(1.9, 3.0),
          maxLife: 3.0,
        });
      }
    }

    // Update rising cartoon smoke puffs
    for (let i = bg.smokePuffs.length - 1; i >= 0; i--) {
      const sp = bg.smokePuffs[i];
      sp.life -= dt * dilationFactor;
      if (sp.life <= 0) {
        bg.smokePuffs.splice(i, 1);
        continue;
      }
      sp.x += sp.vx * dt * dilationFactor;
      sp.y += sp.vy * dt * dilationFactor;
      sp.r += sp.grow * dt * dilationFactor;
    }

    // Mini drifting sky-blimps
    for (let i = 0; i < bg.airships.length; i++) {
      const a = bg.airships[i];
      a.x += a.speed * dt * dilationFactor;
      a.bobPhase += dt * 1.3 * dilationFactor;
      if (a.x > view.width + 110) {
        a.x = -110;
      }
    }

    // Soaring cartoon birds
    for (let i = 0; i < bg.birds.length; i++) {
      const b = bg.birds[i];
      b.x += b.speed * dt * dilationFactor;
      b.flapPhase += dt * b.flapSpeed * dilationFactor;
      if (b.x > view.width + 40) {
        b.x = -40;
        b.yNorm = rand(0.11, 0.40);
      }
    }

    // Parallax fluffy clouds
    for (let i = 0; i < bg.clouds.length; i++) {
      const c = bg.clouds[i];
      c.x -= c.speed * dt * dilationFactor;
      c.bobPhase += dt * 0.65 * dilationFactor;
      if (c.x + c.rx * 1.3 < -120) {
        c.x = view.width + c.rx * 1.2 + rand(25, 110);
      }
    }

    // Sunlit airy sparkles
    for (let i = 0; i < bg.embers.length; i++) {
      const e = bg.embers[i];
      const slow = isInsideDilation(e.x, e.y) ? 0.28 : 1;
      e.x += (e.vx + Math.sin(gameState.time * 1.4 + e.phase) * 14) * dt * slow;
      e.y += e.vy * dt * slow;
      if (e.y < -16 || e.x < -20 || e.x > view.width + 20) {
        e.x = Math.random() * view.width;
        e.y = view.height + rand(4, 20);
      }
    }
  }

  function updatePlayer(dt) {
    const pl = gameState.player;
    const keys = gameState.input.keys;
    const groundY = getGroundY();
    const floorCenterY = groundY - pl.height * 0.5;

    // 1. Smooth horizontal movement (ArrowLeft/A and ArrowRight/D) with turn-around snap
    let moveX = 0;
    if (keys.KeyA || keys.ArrowLeft) moveX -= 1;
    if (keys.KeyD || keys.ArrowRight) moveX += 1;

    if (moveX !== 0) {
      pl.facing = moveX;
      if (gameState.mode === 'tutorial') gameState.tutorial.moved = true;
      const reversing = pl.vx !== 0 && Math.sign(pl.vx) !== moveX;
      const baseAccel = pl.grounded ? CONFIG.playerAccel : CONFIG.playerAirAccel;
      const accel = reversing ? baseAccel * CONFIG.playerTurnAccelMult : baseAccel;
      pl.vx += moveX * accel * dt;
    } else {
      // Smooth ground friction or gentle air drag when no horizontal key is held
      const damping = pl.grounded ? CONFIG.playerGroundFriction : CONFIG.playerAirDrag;
      pl.vx *= Math.exp(-damping * dt);
      if (Math.abs(pl.vx) < 6) pl.vx = 0;
    }

    pl.vx = clamp(pl.vx, -CONFIG.playerMaxSpeed, CONFIG.playerMaxSpeed);

    // 2. Jump input (Space) with coyote time & jump buffering
    const jumpPressed = Boolean(keys.Space);
    if (jumpPressed && !pl.jumpHeld) {
      pl.jumpBuffer = CONFIG.playerJumpBuffer;
    }
    if (!jumpPressed && pl.jumpHeld && pl.vy < 0) {
      // Variable jump height: short hop on early release
      pl.vy *= CONFIG.playerJumpCut;
    }
    pl.jumpHeld = jumpPressed;

    if (pl.grounded) {
      pl.coyoteTimer = CONFIG.playerCoyoteTime;
    } else {
      pl.coyoteTimer = Math.max(0, pl.coyoteTimer - dt);
    }

    if (pl.jumpBuffer > 0) {
      pl.jumpBuffer = Math.max(0, pl.jumpBuffer - dt);
    }

    if (pl.jumpBuffer > 0 && pl.coyoteTimer > 0) {
      const jumpedFromCloud = pl.standingCloudId !== null;
      const launchY = pl.y + pl.height * 0.5;
      pl.vy = -CONFIG.playerJumpVelocity;
      pl.grounded = false;
      pl.standingCloudId = null;
      pl.isFalling = false;
      pl.fallStartY = pl.y;
      pl.fallDistance = 0;
      pl.peakFallSpeed = 0;
      pl.coyoteTimer = 0;
      pl.jumpBuffer = 0;
      // Cartoon squash-and-stretch on takeoff
      pl.scaleX = 0.80;
      pl.scaleY = 1.24;
      spawnParticles(pl.x, jumpedFromCloud ? launchY : groundY - 4, 6, '#ffffff', 35, 125, 3, 6.5, 0.22, 0.45);
      audio.playJump();
    }

    // Allow dropping down through a temporary cloud platform with S / ArrowDown
    if (pl.dropThroughTimer > 0) {
      pl.dropThroughTimer = Math.max(0, pl.dropThroughTimer - dt);
    }
    const wantsDropDown = Boolean(keys.KeyS || keys.ArrowDown);
    if (wantsDropDown && pl.standingCloudId !== null && pl.dropThroughTimer <= 0) {
      pl.dropThroughTimer = 0.26;
      pl.standingCloudId = null;
      pl.grounded = false;
      pl.isFalling = true;
      pl.fallStartY = pl.y;
      pl.fallDistance = 0;
      pl.peakFallSpeed = Math.max(pl.vy, 90);
      pl.vy = Math.max(pl.vy, 90);
    }

    // 3. Gravity with apex hang time & falling state detection
    const prevStandingCloudId = pl.standingCloudId;
    const wasFalling = pl.isFalling;
    if (!pl.grounded) {
      const nearApex = Math.abs(pl.vy) < CONFIG.playerApexThreshold;
      const gravMult = nearApex
        ? CONFIG.playerApexGravMult
        : pl.vy > 0
        ? CONFIG.playerFallMultiplier
        : 1;
      pl.vy = Math.min(CONFIG.playerMaxFallSpeed, pl.vy + CONFIG.playerGravity * gravMult * dt);
    }

    // Integrate position
    const prevFeetY = pl.y + pl.height * 0.5;
    pl.x += pl.vx * dt;
    pl.y += pl.vy * dt;

    // 4. Keep player inside the game environment bounds
    const minX = pl.halfW + 14;
    const maxX = Math.max(minX, view.width - pl.halfW - 14);
    const minY = pl.height * 0.5 + 64;

    if (pl.x <= minX) {
      pl.x = minX;
      if (pl.vx < 0) pl.vx = 0;
    } else if (pl.x >= maxX) {
      pl.x = maxX;
      if (pl.vx > 0) pl.vx = 0;
    }

    if (pl.y <= minY) {
      pl.y = minY;
      if (pl.vy < 0) pl.vy = 0;
    }

    // 5. Swept continuous collision detection: cloud deck & stable cloud platforms
    const currFeetY = pl.y + pl.height * 0.5;
    let landedOnCloud = null;

    if (pl.vy >= 0 && pl.dropThroughTimer <= 0) {
      const clouds = gameState.entities.driftingClouds;

      // First keep the player smoothly anchored if already riding a stable cloud platform
      if (prevStandingCloudId !== null) {
        for (let i = 0; i < clouds.length; i++) {
          const cl = clouds[i];
          if (cl.id !== prevStandingCloudId) continue;
          if (!isCloudStablePlatform(cl)) {
            // Cloud turned unstable or dispersed underneath the player
            pl.isFalling = true;
            pl.fallStartY = pl.y;
            spawnParticles(pl.x, prevFeetY, 6, '#ffe0b5', 30, 100, 2.5, 5, 0.2, 0.45);
            spawnFloatingText(pl.x, pl.y - 24, 'UNSTABLE!', '#ffad54', 12);
            break;
          }
          const surf = getCloudPlatformSurface(cl);
          const halfW = surf.halfW + pl.halfW * 0.35 + CONFIG.playerEdgeGrace;
          if (pl.x >= cl.x - halfW && pl.x <= cl.x + halfW) {
            landedOnCloud = { cl, topY: surf.topY, wasAirborne: false };
          }
          break;
        }
      }

      // Swept vertical check against all stable cloud platforms (highest surface first)
      if (!landedOnCloud) {
        let bestTopY = Infinity;
        for (let i = 0; i < clouds.length; i++) {
          const cl = clouds[i];
          if (!isCloudStablePlatform(cl)) continue;
          const surf = getCloudPlatformSurface(cl);
          const halfW = surf.halfW + pl.halfW * 0.35 + CONFIG.playerEdgeGrace;
          if (
            pl.x >= cl.x - halfW &&
            pl.x <= cl.x + halfW &&
            prevFeetY <= surf.topY + 14 &&
            currFeetY >= surf.topY &&
            surf.topY < bestTopY
          ) {
            bestTopY = surf.topY;
            landedOnCloud = { cl, topY: surf.topY, wasAirborne: !pl.grounded };
          }
        }
      }
    }

    if (landedOnCloud) {
      const { cl, topY, wasAirborne } = landedOnCloud;
      const impactSpeed = Math.max(pl.vy, pl.peakFallSpeed);
      const dropDist = Math.max(0, pl.fallDistance);
      pl.y = topY - pl.height * 0.5;
      pl.vy = 0;
      pl.grounded = true;
      pl.standingCloudId = cl.id;
      pl.isFalling = false;
      pl.fallDistance = 0;
      pl.peakFallSpeed = 0;
      pl.fallStartY = pl.y;

      // Gently carry the player with the drifting cloud platform
      pl.x = clamp(pl.x + cl.vx * dt * (cl.dilated ? gameState.dilation.timeScale : 1), minX, maxX);

      if (wasAirborne) {
        pl.landings += 1;
        if (gameState.mode === 'tutorial') gameState.tutorial.cloudLanded = true;
        const isNewCloudHop = pl.lastLandedCloudId !== null && pl.lastLandedCloudId !== cl.id;
        pl.lastLandedCloudId = cl.id;

        if (isNewCloudHop) {
          pl.cloudHopStreak = Math.min(6, pl.cloudHopStreak + 1);
          const hopPts = 50 * pl.cloudHopStreak;
          addScore(hopPts, pl.x, topY - 46, '#4de3ff', false);
          spawnRing(pl.x, topY, 44, '#4de3ff', 0.32, 2.2);
          spawnFloatingText(pl.x, topY - 26, `CLOUD HOP ×${pl.cloudHopStreak}`, '#ffe066', 12);
        } else if (pl.cloudHopStreak === 0) {
          pl.cloudHopStreak = 1;
        }

        stabilizeCloud(cl, 2.2, true);
        const isHardFall = dropDist >= CONFIG.playerHardFallDist || impactSpeed >= CONFIG.playerHardFallSpeed;
        if (impactSpeed > 120) {
          const squash = isHardFall ? 0.32 : clamp(impactSpeed / 850, 0.14, 0.26);
          pl.scaleX = 1 + squash;
          pl.scaleY = 1 - squash * 0.85;
          spawnParticles(pl.x, topY, isHardFall ? 12 : 6, isHardFall ? '#ffe08a' : '#ffffff', 45, isHardFall ? 175 : 125, 3, isHardFall ? 6.5 : 5.5, 0.2, 0.45);
          if (isHardFall) {
            pl.hardFalls += 1;
            gameState.shake = Math.max(gameState.shake, 6);
          }
          audio.playLand(isHardFall);
        }
      }
    } else {
      pl.standingCloudId = null;

      // Sky-void falling safety rescue check (if player ever falls below viewport)
      if (pl.y - pl.height * 0.5 > view.height + 24) {
        pl.isFalling = false;
        pl.fallDistance = 0;
        pl.peakFallSpeed = 0;
        pl.cloudHopStreak = 0;
        const rescue = gameState.entities.driftingClouds.find((c) => isCloudStablePlatform(c));
        if (rescue) {
          const surf = getCloudPlatformSurface(rescue);
          pl.x = rescue.x;
          pl.y = surf.topY - pl.height * 0.5;
          pl.standingCloudId = rescue.id;
        } else {
          pl.x = view.width * 0.5;
          pl.y = floorCenterY;
        }
        pl.vx = 0;
        pl.vy = 0;
        pl.grounded = true;
        spawnFloatingText(pl.x, pl.y - 34, 'FELL!', '#ff6259', 15);
        damagePlayer(pl.x, pl.y + 40);
      } else if (pl.y >= floorCenterY) {
        const wasAirborne = !pl.grounded;
        const impactSpeed = Math.max(pl.vy, pl.peakFallSpeed);
        const dropDist = Math.max(0, pl.fallDistance);
        pl.y = floorCenterY;
        pl.vy = 0;
        pl.grounded = true;
        pl.isFalling = false;
        pl.fallDistance = 0;
        pl.peakFallSpeed = 0;
        pl.fallStartY = pl.y;
        pl.lastLandedCloudId = null;
        pl.cloudHopStreak = 0;

        if (wasAirborne) {
          pl.landings += 1;
          const isHardFall = dropDist >= CONFIG.playerHardFallDist || impactSpeed >= CONFIG.playerHardFallSpeed;
          if (impactSpeed > 120) {
            const squash = isHardFall ? 0.34 : clamp(impactSpeed / 850, 0.14, 0.28);
            pl.scaleX = 1 + squash;
            pl.scaleY = 1 - squash * 0.85;
            spawnParticles(pl.x, groundY - 3, isHardFall ? 14 : 7, isHardFall ? '#ffe08a' : '#ffffff', 45, isHardFall ? 185 : 145, 3, isHardFall ? 6.8 : 6, 0.22, 0.48);
            if (isHardFall) {
              pl.hardFalls += 1;
              gameState.shake = Math.max(gameState.shake, 7);
              spawnFloatingText(pl.x, groundY - 58, 'HARD LAND!', '#ffd15c', 12);
            }
            audio.playLand(isHardFall);
          }
        }
      } else {
        pl.grounded = false;
        // Falling detection tracking
        if (pl.vy > 40) {
          if (!wasFalling) {
            pl.fallStartY = pl.y;
            pl.peakFallSpeed = pl.vy;
          }
          pl.isFalling = true;
          pl.fallDistance = Math.max(pl.fallDistance, pl.y - pl.fallStartY);
          pl.peakFallSpeed = Math.max(pl.peakFallSpeed, pl.vy);
        } else {
          pl.isFalling = false;
          pl.fallStartY = pl.y;
        }
      }
    }

    // 6. Visible Destination Beacon (Tutorial & Level 2 Goal Island)
    if (gameState.goal.active && (gameState.mode === 'tutorial' || gameState.mode === 'level2')) {
      const g = gameState.goal;
      g.phase += dt * 3;
      const gTopY = g.y - g.height * 0.42;
      const gHalfW = g.width * 0.48;
      if (
        pl.vy >= 0 &&
        pl.x >= g.x - gHalfW &&
        pl.x <= g.x + gHalfW &&
        prevFeetY <= gTopY + 18 &&
        currFeetY >= gTopY
      ) {
        pl.y = gTopY - pl.height * 0.5;
        pl.vy = 0;
        pl.grounded = true;
      }
      // Trigger level completion upon reaching the Goal Beacon archway
      if (Math.abs(pl.x - g.x) <= g.width * 0.46 && Math.abs(pl.y - (gTopY - 26)) <= 54) {
        if (gameState.mode === 'level2') {
          completeLevel2();
        } else {
          completeTutorial();
        }
        return;
      }
    }

    // 6B. Solid AABB collision against Moving Obstacle Blocks
    resolveMovingBlockCollisions();

    // 7. Character secondary motion (squash/stretch recovery, run cycle, scarf, blink)
    pl.scaleX = lerp(pl.scaleX, 1, clamp(dt * 12, 0, 1));
    pl.scaleY = lerp(pl.scaleY, 1, clamp(dt * 12, 0, 1));
    pl.bank = lerp(pl.bank, clamp(pl.vx / CONFIG.playerMaxSpeed, -1, 1), clamp(dt * 10, 0, 1));
    pl.scarfWave += dt * (5 + Math.abs(pl.vx) * 0.025);
    pl.thrusterPulse += dt * 18;

    if (pl.grounded && Math.abs(pl.vx) > 20) {
      pl.runCycle += dt * (Math.abs(pl.vx) * 0.042);
    } else if (pl.grounded) {
      pl.runCycle = 0;
    }

    pl.blinkTimer -= dt;
    if (pl.blinkTimer <= -0.14) {
      pl.blinkTimer = rand(2.2, 4.4);
    }

    if (pl.invulnTimer > 0) {
      pl.invulnTimer = Math.max(0, pl.invulnTimer - dt);
    }

    // Aim direction (mouse if moved, otherwise facing direction)
    if (gameState.input.mouseMoved) {
      pl.aimAngle = Math.atan2(gameState.input.mouseY - pl.y, gameState.input.mouseX - pl.x);
      if (Math.abs(gameState.input.mouseX - pl.x) > 12 && moveX === 0) {
        pl.facing = gameState.input.mouseX >= pl.x ? 1 : -1;
      }
    } else {
      pl.aimAngle = pl.facing >= 0 ? 0 : Math.PI;
    }

    // Firing forge bolts
    pl.fireCooldown = Math.max(0, pl.fireCooldown - dt);
    const wantsFire = gameState.input.mouseFire || keys.KeyF || keys.KeyJ || keys.KeyZ;
    if (wantsFire && pl.fireCooldown <= 0) {
      pl.fireCooldown = CONFIG.playerFireRate;
      const cos = Math.cos(pl.aimAngle);
      const sin = Math.sin(pl.aimAngle);
      const noseX = pl.x + cos * (pl.radius + 8);
      const noseY = pl.y - 4 + sin * (pl.radius + 8);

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
    // Space is now dedicated to jumping; Shift or Right-Click triggers Dilation
    const wantsDilate = keys.ShiftLeft || keys.ShiftRight || gameState.input.mouseDilate;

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
      const rechargeRate =
        gameState.mode === 'tutorial'
          ? CONFIG.tutorialRechargeRate
          : gameState.mode === 'level2'
          ? CONFIG.level2RechargeRate
          : CONFIG.dilationRechargeRate;
      d.energy = Math.min(d.maxEnergy, d.energy + rechargeRate * dt);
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

      // 1. Forge bolts gently stabilize drifting clouds they pass through
      const clouds = gameState.entities.driftingClouds;
      for (let cIdx = 0; cIdx < clouds.length; cIdx++) {
        const cl = clouds[cIdx];
        if (cl.state === 'dispersing' || cl.state === 'dispersed') continue;
        if (
          Math.abs(b.x - cl.x) <= cl.width * 0.45 &&
          Math.abs(b.y - cl.y) <= cl.height * 0.55
        ) {
          stabilizeCloud(cl, 2.2, true);
        }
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

  function updateDriftingClouds(dt) {
    const clouds = gameState.entities.driftingClouds;
    const isPlaying = gameState.phase === 'playing';

    for (let i = clouds.length - 1; i >= 0; i--) {
      const cl = clouds[i];
      cl.dilated = isPlaying && isInsideDilation(cl.x, cl.y);
      const timeScale = cl.dilated ? gameState.dilation.timeScale : 1;
      const localDt = dt * timeScale;

      cl.age += dt;
      cl.bobPhase += localDt * cl.bobSpeed;
      const targetSX = clamp(lerp(0.84, 1.24, (cl.dilationRatio - 0.5) / 1.2), 0.78, 1.32);
      const targetSY = clamp(1 / Math.sqrt(targetSX), 0.84, 1.16);
      cl.stretchScaleX = lerp(cl.stretchScaleX, targetSX, clamp(dt * 8, 0, 1));
      cl.stretchScaleY = lerp(cl.stretchScaleY, targetSY, clamp(dt * 8, 0, 1));
      if (cl.managedFlash > 0) {
        cl.managedFlash = Math.max(0, cl.managedFlash - dt);
      }

      // Drift horizontally and bounce softly at left/right arena bounds
      const minX = cl.width * 0.5 + 24;
      const maxX = Math.max(minX, view.width - cl.width * 0.5 - 24);
      cl.x += cl.vx * localDt;
      if (cl.x <= minX) {
        cl.x = minX;
        cl.vx = Math.abs(cl.vx);
      } else if (cl.x >= maxX) {
        cl.x = maxX;
        cl.vx = -Math.abs(cl.vx);
      }

      // Keep vertical anchor cleanly inside sky area even after resize
      const minY = Math.max(120, view.height * 0.22);
      const maxY = Math.max(minY + 40, getGroundY() - 92);
      cl.baseY = clamp(cl.baseY, minY, maxY);
      cl.y = cl.baseY + Math.sin(cl.bobPhase) * cl.bobAmp;

      // Dilation Field slows decay AND gently replenishes cloud duration
      if (cl.dilated && cl.state !== 'dispersing' && cl.state !== 'dispersed') {
        cl.timeLeft = Math.min(cl.duration, cl.timeLeft + 4.2 * dt);
      }

      // State machine: forming -> drifting (usable platform!) -> warning (unstable) -> dispersing -> dispersed
      if (cl.state === 'forming') {
        const p = clamp(cl.age / cl.formDuration, 0, 1);
        cl.scale = lerp(0.18, 1, 1 - Math.pow(1 - p, 3));
        cl.alpha = p;
        cl.isPlatform = false;
        if (p >= 1) {
          cl.scale = 1;
          cl.alpha = 1;
          cl.state = 'drifting';
          cl.isPlatform = true;
        }
      } else if (cl.state === 'drifting' || cl.state === 'warning') {
        // Clouds slowly lose duration over time unless managed
        cl.timeLeft = Math.max(0, cl.timeLeft - localDt);

        if (cl.timeLeft <= 0) {
          cl.state = 'dispersing';
          cl.isPlatform = false;
          cl.disperseProgress = 0;
          spawnParticles(cl.x, cl.y, 10, '#ffffff', 35, 120, 3, 6.5, 0.35, 0.72);
          if (isPlaying) {
            spawnFloatingText(cl.x, cl.y - 10, 'DISPERSED', '#e6f5ff', 12);
          }
        } else if (cl.timeLeft <= cl.duration * CONFIG.cloudStableRatio) {
          cl.state = 'warning';
          cl.isPlatform = false;
          cl.shedTimer -= dt;
          if (cl.shedTimer <= 0) {
            cl.shedTimer = rand(0.28, 0.5);
            spawnParticles(
              cl.x + rand(-cl.width * 0.32, cl.width * 0.32),
              cl.y + rand(-cl.height * 0.2, cl.height * 0.25),
              1,
              '#fff7e6',
              12,
              38,
              2.5,
              5,
              0.3,
              0.65
            );
          }
        } else {
          cl.state = 'drifting';
          cl.isPlatform = true;
        }
      } else if (cl.state === 'dispersing') {
        cl.isPlatform = false;
        cl.disperseProgress += dt / cl.disperseDuration;
        cl.scale = lerp(1, 1.38, cl.disperseProgress);
        cl.alpha = clamp(1 - cl.disperseProgress, 0, 1);
        if (cl.disperseProgress >= 1) {
          cl.state = 'dispersed';
          if (gameState.selectedCloudId === cl.id) {
            gameState.selectedCloudId = null;
          }
          if (gameState.hoveredCloudId === cl.id) {
            gameState.hoveredCloudId = null;
          }
          clouds.splice(i, 1);
        }
      }
    }
  }

  function updateSpawners(dt) {
    // Easy tutorial level stays peaceful with zero enemies and gentle replenishment
    if (gameState.mode === 'tutorial') {
      // Level 2: faster, shorter-lived replacement clouds + occasional sky-cinder
    if (gameState.mode === 'level2') {
      const sp = gameState.spawners;
      sp.cloudTimer -= dt;
      if (sp.cloudTimer <= 0) {
        if (gameState.entities.driftingClouds.length < 4) {
          spawnDriftingCloud({
            width: rand(76, 94),
            speed: rand(38, 54),
            duration: rand(7.5, 10.5),
          });
        }
        sp.cloudTimer = 1.8;
      }
      sp.enemyTimer -= dt;
      if (sp.enemyTimer <= 0) {
        if (gameState.entities.enemies.length < 3) {
          spawnEnemy('cinder');
        }
        sp.enemyTimer = 4.5;
      }
      return;
    }

    const sp = gameState.spawners;
      sp.cloudTimer -= dt;
      if (sp.cloudTimer <= 0) {
        if (gameState.entities.driftingClouds.length < 3) {
          const deckY = getGroundY();
          spawnDriftingCloud({
            x: view.width * 0.48,
            y: Math.max(160, deckY - 168),
            width: 168,
            speed: 5,
            duration: 40,
          });
        }
        sp.cloudTimer = 2.0;
      }
      return;
    }

    // Level 2: faster, shorter-lived replacement clouds + occasional sky-cinder
    if (gameState.mode === 'level2') {
      const sp = gameState.spawners;
      sp.cloudTimer -= dt;
      if (sp.cloudTimer <= 0) {
        if (gameState.entities.driftingClouds.length < 4) {
          spawnDriftingCloud({
            width: rand(76, 94),
            speed: rand(38, 54),
            duration: rand(7.5, 10.5),
          });
        }
        sp.cloudTimer = 1.8;
      }
      sp.enemyTimer -= dt;
      if (sp.enemyTimer <= 0) {
        if (gameState.entities.enemies.length < 3) {
          spawnEnemy('cinder');
        }
        sp.enemyTimer = 4.5;
      }
      return;
    }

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

    // Spawn new drifting clouds when older ones disperse
    sp.cloudTimer -= dt;
    if (sp.cloudTimer <= 0) {
      if (gameState.entities.driftingClouds.length < 6) {
        spawnDriftingCloud();
      }
      sp.cloudTimer = rand(2.6, 4.2);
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
      const eased = 1 - Math.pow(1 - p, 3);
      r.r = r.shrink ? lerp(r.maxRadius, 8, eased) : lerp(8, r.maxRadius, eased);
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

    // Dilation gauge pulse timers
    if (gameState.dilation.energyPulseTimer > 0) {
      gameState.dilation.energyPulseTimer = Math.max(0, gameState.dilation.energyPulseTimer - dt);
    }
    if (gameState.dilation.compressPulseTimer > 0) {
      gameState.dilation.compressPulseTimer = Math.max(0, gameState.dilation.compressPulseTimer - dt);
    }
    if (gameState.dilation.energyDeniedTimer > 0) {
      gameState.dilation.energyDeniedTimer = Math.max(0, gameState.dilation.energyDeniedTimer - dt);
    }

    // Glowing energy tether beams from backpack to stretched clouds
    const beams = gameState.entities.energyBeams;
    const pl = gameState.player;
    for (let i = beams.length - 1; i >= 0; i--) {
      const bm = beams[i];
      bm.life -= dt;
      if (bm.life <= 0) {
        beams.splice(i, 1);
        continue;
      }
      bm.fromX = pl.x - pl.facing * 12;
      bm.fromY = pl.y + 4;
      const target = gameState.entities.driftingClouds.find((c) => c.id === bm.cloudId);
      if (target) {
        bm.toX = target.x;
        bm.toY = target.y;
      }
    }
  }

  function update(dt) {
    gameState.time += dt;
    updateBackground(dt);

    // On title screen, gently animate Pip the Cloud-Forge Aviator on the cloud deck
    if (gameState.phase === 'title') {
      const pl = gameState.player;
      const deckY = getGroundY();
      const wanderX = view.width * 0.5 + Math.sin(gameState.time * 0.65) * Math.min(180, view.width * 0.18);
      pl.vx = (wanderX - pl.x) / Math.max(dt, 0.001);
      pl.facing = pl.vx >= 0 ? 1 : -1;
      pl.x = wanderX;
      pl.y = deckY - pl.height * 0.5 - Math.abs(Math.sin(gameState.time * 2.2)) * 10;
      pl.grounded = true;
      pl.runCycle += dt * 7.5;
      pl.scarfWave += dt * 7;
      pl.scaleX = 1;
      pl.scaleY = 1;
      pl.blinkTimer -= dt;
      if (pl.blinkTimer <= -0.14) pl.blinkTimer = rand(2.2, 4.4);
      updateDriftingClouds(dt);
      if (gameState.entities.driftingClouds.length < 5) {
        spawnDriftingCloud();
      }
      updateFx(dt);
      return;
    }

    if (gameState.phase !== 'playing') {
      updateFx(dt);
      return;
    }

    if (gameState.mode === 'tutorial' || gameState.mode === 'level2') {
      gameState.tutorial.elapsed += dt;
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

    updateDriftingClouds(dt);
    updateMovingBlocks(dt);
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
  // 13. CARTOON 2D RENDERING PIPELINE
  // --------------------------------------------------------------------------
  function drawSkyAndStars() {
    const w = view.width;
    const h = view.height;

    // Vibrant sunlit cartoon blue sky gradient
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#1e88e5');
    grad.addColorStop(0.32, '#42b6f5');
    grad.addColorStop(0.66, '#87dcff');
    grad.addColorStop(0.88, '#d4f4ff');
    grad.addColorStop(1, '#fff6d4');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Radiant cartoon sun in upper-right sky
    const sunX = w * 0.80;
    const sunY = h * 0.20;
    const sunR = Math.min(w, h) * 0.088;

    // Slowly rotating sunlit god-rays fanning across the sky
    ctx.save();
    ctx.translate(sunX, sunY);
    ctx.rotate(gameState.time * 0.045);
    const rayCount = 12;
    const rayLen = Math.max(w, h) * 1.25;
    for (let i = 0; i < rayCount; i++) {
      const a0 = (i / rayCount) * Math.PI * 2;
      const a1 = a0 + (Math.PI / rayCount) * 0.56;
      const rayGrad = ctx.createRadialGradient(0, 0, sunR * 0.6, 0, 0, rayLen * 0.65);
      rayGrad.addColorStop(0, 'rgba(255, 248, 196, 0.30)');
      rayGrad.addColorStop(0.5, 'rgba(255, 245, 190, 0.10)');
      rayGrad.addColorStop(1, 'rgba(255, 245, 190, 0)');
      ctx.fillStyle = rayGrad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, rayLen, a0, a1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Soft outer halo glow
    const halo = ctx.createRadialGradient(sunX, sunY, sunR * 0.4, sunX, sunY, sunR * 3.8);
    halo.addColorStop(0, 'rgba(255, 250, 200, 0.82)');
    halo.addColorStop(0.28, 'rgba(255, 224, 125, 0.42)');
    halo.addColorStop(0.65, 'rgba(255, 232, 160, 0.12)');
    halo.addColorStop(1, 'rgba(255, 232, 160, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * 3.8, 0, Math.PI * 2);
    ctx.fill();

    // Crisp cel-shaded cartoon sun disc
    ctx.save();
    ctx.fillStyle = '#ffe169';
    ctx.strokeStyle = 'rgba(255, 195, 72, 0.65)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner bright solar core
    ctx.fillStyle = '#fff9d6';
    ctx.beginPath();
    ctx.arc(sunX - sunR * 0.12, sunY - sunR * 0.12, sunR * 0.70, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Subtle twinkling sunlit sky sparkles
    const sparkles = gameState.background.sparkles;
    for (let i = 0; i < sparkles.length; i++) {
      const s = sparkles[i];
      const alpha = 0.25 + 0.48 * Math.max(0, Math.sin(gameState.time * s.speed + s.phase));
      if (alpha < 0.08) continue;
      const sx = s.x * w;
      const sy = s.y * h;
      const sz = s.size;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(sx, sy - sz);
      ctx.lineTo(sx + sz * 0.32, sy - sz * 0.32);
      ctx.lineTo(sx + sz, sy);
      ctx.lineTo(sx + sz * 0.32, sy + sz * 0.32);
      ctx.lineTo(sx, sy + sz);
      ctx.lineTo(sx - sz * 0.32, sy + sz * 0.32);
      ctx.lineTo(sx - sz, sy);
      ctx.lineTo(sx - sz * 0.32, sy - sz * 0.32);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function drawMountains() {
    const w = view.width;
    const h = view.height;
    const ranges = gameState.background.mountains;

    for (let r = 0; r < ranges.length; r++) {
      const range = ranges[r];
      const pts = range.pts;
      if (pts.length < 2) continue;

      // Main silhouette with rounded smooth cartoon peaks
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-10, h + 10);
      ctx.lineTo(-10, pts[0].y * h);
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i];
        const p1 = pts[i + 1];
        const mx = ((p0.t + p1.t) * 0.5) * w;
        const my = ((p0.y + p1.y) * 0.5) * h;
        ctx.quadraticCurveTo(p0.t * w, p0.y * h, mx, my);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(w + 10, last.y * h);
      ctx.lineTo(w + 10, h + 10);
      ctx.closePath();
      ctx.fillStyle = range.fill;
      ctx.fill();

      // Subtle crisp cartoon ridge outline
      ctx.strokeStyle = range.outline;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Clip inside mountain body to draw cel-shaded shadow slopes & snow caps
      ctx.clip();
      for (let i = 1; i < pts.length - 1; i++) {
        const p = pts[i];
        const prev = pts[i - 1];
        const next = pts[i + 1];
        if (p.y < prev.y && p.y < next.y) {
          const px = p.t * w;
          const py = p.y * h;
          const leftSlopeX = ((p.t + prev.t) * 0.5) * w;
          const leftSlopeY = ((p.y + prev.y) * 0.5) * h + 85;

          // Left-facing shaded slope (sun is on the right)
          ctx.fillStyle = range.shade;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(leftSlopeX - 24, leftSlopeY + 40);
          ctx.lineTo(px + 10, h);
          ctx.closePath();
          ctx.fill();

          // Stylized rounded cartoon snow cap
          if (range.snow && p.hasSnow) {
            ctx.fillStyle = range.snow;
            ctx.beginPath();
            ctx.moveTo(px, py - 2);
            ctx.lineTo(px + 34, py + 42);
            ctx.quadraticCurveTo(px + 14, py + 32, px + 2, py + 46);
            ctx.quadraticCurveTo(px - 10, py + 30, px - 28, py + 38);
            ctx.closePath();
            ctx.fill();
          }
        }
      }
      ctx.restore();
    }

    // Soft sunlit atmospheric mist along mountain bases
    const mist = ctx.createLinearGradient(0, h * 0.72, 0, h * 0.96);
    mist.addColorStop(0, 'rgba(218, 245, 255, 0)');
    mist.addColorStop(0.65, 'rgba(235, 250, 255, 0.36)');
    mist.addColorStop(1, 'rgba(255, 250, 232, 0.55)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, h * 0.72, w, h * 0.28);
  }

  function drawBirdsAndAirships() {
    // Expressive flapping cartoon birds
    const birds = gameState.background.birds;
    ctx.save();
    ctx.strokeStyle = 'rgba(46, 90, 134, 0.62)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (let i = 0; i < birds.length; i++) {
      const b = birds[i];
      const by = b.yNorm * view.height + Math.sin(b.flapPhase * 0.5) * 4;
      const flap = Math.sin(b.flapPhase) * b.size * 0.52;
      ctx.beginPath();
      ctx.moveTo(b.x - b.size, by + flap);
      ctx.quadraticCurveTo(b.x - b.size * 0.45, by - b.size * 0.38, b.x, by);
      ctx.quadraticCurveTo(b.x + b.size * 0.45, by - b.size * 0.38, b.x + b.size, by + flap);
      ctx.stroke();
    }
    ctx.restore();

    // Cute miniature sky-blimps carrying cloud-foundry supplies
    const ships = gameState.background.airships;
    for (let i = 0; i < ships.length; i++) {
      const a = ships[i];
      const ay = a.yNorm * view.height + Math.sin(a.bobPhase) * 7;
      ctx.save();
      ctx.translate(a.x, ay);
      ctx.scale(a.scale, a.scale);

      // Tail fin
      ctx.fillStyle = '#4f6d8f';
      ctx.strokeStyle = '#2c4866';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-26, -2);
      ctx.lineTo(-40, -14);
      ctx.lineTo(-36, 0);
      ctx.lineTo(-40, 12);
      ctx.lineTo(-26, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Balloon body
      ctx.fillStyle = a.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, 32, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Cream stripe
      ctx.fillStyle = '#fff8e2';
      ctx.beginPath();
      ctx.ellipse(0, 0, 28, 6.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Gloss highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.beginPath();
      ctx.ellipse(6, -7.5, 16, 3.8, -0.1, 0, Math.PI * 2);
      ctx.fill();

      // Gondola cables & basket
      ctx.strokeStyle = '#3b4e63';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-8, 15);
      ctx.lineTo(-7, 24);
      ctx.moveTo(8, 15);
      ctx.lineTo(7, 24);
      ctx.stroke();

      ctx.fillStyle = '#9c663d';
      ctx.beginPath();
      ctx.roundRect(-10, 23, 20, 8, 3);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    }
  }

  function drawCartoonGear(x, y, radius, teeth, angle, fill, stroke) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i < teeth * 2; i++) {
      const a = (i / (teeth * 2)) * Math.PI * 2;
      const r = i % 2 === 0 ? radius : radius * 0.72;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff3cf';
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawDistantFoundries() {
    const bg = gameState.background;

    // 1. Rising cartoon smoke puffs behind the stacks
    for (let i = 0; i < bg.smokePuffs.length; i++) {
      const sp = bg.smokePuffs[i];
      const alpha = clamp(sp.life / sp.maxLife, 0, 1) * 0.85;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = 'rgba(118, 172, 214, 0.36)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 2. Colorful floating fantasy cloud factories perched on fluffy clouds
    const palettes = {
      cream: { wall: '#fff3db', shade: '#ecd5b0', roof: '#4e8db8', dome: '#e39a4b', trim: '#c9823c' },
      gold: { wall: '#ffefc7', shade: '#edd093', roof: '#d97254', dome: '#f2b84b', trim: '#b8762c' },
      coral: { wall: '#ffe9de', shade: '#ebc5b5', roof: '#3c96a8', dome: '#f0925b', trim: '#b55e3c' },
    };

    const foundries = bg.foundries;
    for (let i = 0; i < foundries.length; i++) {
      const f = foundries[i];
      const pal = palettes[f.palette] || palettes.cream;
      const baseY = view.height * f.yNorm + Math.sin(f.bobPhase) * 6;
      const w = f.w;
      const h = f.h;
      const outline = '#3d5873';

      ctx.save();
      ctx.translate(f.x, baseY);

      // Spinning golden gear on left side & windmill gear on right
      drawCartoonGear(-w * 0.44, -h * 0.28, 22 * f.scale, 8, f.gearAngle, '#f0b84e', outline);
      drawCartoonGear(w * 0.46, -h * 0.38, 16 * f.scale, 6, -f.gearAngle * 1.25, '#59d2f2', outline);

      // Candy-striped brass smokestacks
      for (let s = 0; s < f.stacks; s++) {
        const sx = -w * 0.24 + (f.stacks > 1 ? (s / (f.stacks - 1)) * (w * 0.48) : w * 0.24);
        const sh = h * (0.42 + (s % 2) * 0.16);
        const sw = 16 * f.scale;

        ctx.fillStyle = '#cf8d48';
        ctx.strokeStyle = outline;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(sx - sw * 0.5, -h * 0.44 - sh, sw, sh + 8, 4);
        ctx.fill();
        ctx.stroke();

        // Cream decorative stripe
        ctx.fillStyle = '#fff5de';
        ctx.fillRect(sx - sw * 0.5 + 1.5, -h * 0.44 - sh + 10 * f.scale, sw - 3, 6 * f.scale);

        // Flared chimney cap
        ctx.fillStyle = '#f2c15c';
        ctx.beginPath();
        ctx.roundRect(sx - sw * 0.68, -h * 0.44 - sh - 5, sw * 1.36, 7 * f.scale, 3);
        ctx.fill();
        ctx.stroke();
      }

      // Main cozy fantasy factory hall
      ctx.fillStyle = pal.wall;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(-w * 0.42, -h * 0.48, w * 0.84, h * 0.54, 12 * f.scale);
      ctx.fill();
      ctx.stroke();

      // Right sunlit highlight strip & left shadow panel
      ctx.fillStyle = pal.shade;
      ctx.beginPath();
      ctx.roundRect(-w * 0.42, -h * 0.48, w * 0.22, h * 0.54, [12 * f.scale, 0, 0, 12 * f.scale]);
      ctx.fill();

      // Sloped storybook roof
      ctx.fillStyle = pal.roof;
      ctx.beginPath();
      ctx.roundRect(-w * 0.46, -h * 0.56, w * 0.92, h * 0.16, 8 * f.scale);
      ctx.fill();
      ctx.stroke();

      // Central brass copper dome
      ctx.fillStyle = pal.dome;
      ctx.beginPath();
      ctx.arc(0, -h * 0.54, w * 0.18, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing cerulean Aether Crystal spire crowning the dome
      ctx.save();
      ctx.fillStyle = '#4ee8ff';
      ctx.shadowColor = '#4ee8ff';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(0, -h * 0.92);
      ctx.lineTo(9 * f.scale, -h * 0.72);
      ctx.lineTo(0, -h * 0.64);
      ctx.lineTo(-9 * f.scale, -h * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#2a6f91';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();

      // Arched glowing warm factory windows
      const winCount = 3;
      for (let k = 0; k < winCount; k++) {
        const wx = -w * 0.24 + k * (w * 0.24);
        const wy = -h * 0.22;
        const ww = 16 * f.scale;
        const wh = 22 * f.scale;
        ctx.fillStyle = k === 1 ? '#57e3ff' : '#ffd86b';
        ctx.strokeStyle = outline;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(wx, wy, ww * 0.5, Math.PI, 0);
        ctx.lineTo(wx + ww * 0.5, wy + wh * 0.55);
        ctx.lineTo(wx - ww * 0.5, wy + wh * 0.55);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Big fluffy cel-shaded cloud pedestal supporting the fantasy factory
      const puffs = [
        { ox: -0.44, oy: 0.14, r: 0.24 },
        { ox: -0.22, oy: 0.08, r: 0.30 },
        { ox: 0.02, oy: 0.14, r: 0.32 },
        { ox: 0.26, oy: 0.08, r: 0.29 },
        { ox: 0.45, oy: 0.14, r: 0.23 },
      ];
      // Shadow underside
      ctx.fillStyle = '#c4e6fa';
      for (let p = 0; p < puffs.length; p++) {
        const pf = puffs[p];
        ctx.beginPath();
        ctx.arc(pf.ox * w, pf.oy * h + 10 * f.scale, pf.r * w * 0.62, 0, Math.PI * 2);
        ctx.fill();
      }
      // Crisp bright white cloud body
      ctx.fillStyle = '#ffffff';
      for (let p = 0; p < puffs.length; p++) {
        const pf = puffs[p];
        ctx.beginPath();
        ctx.arc(pf.ox * w, pf.oy * h, pf.r * w * 0.60, 0, Math.PI * 2);
        ctx.fill();
      }
      // Soft cloud outline rim
      ctx.strokeStyle = 'rgba(72, 134, 184, 0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, h * 0.14, w * 0.52, Math.PI * 0.08, Math.PI * 0.92);
      ctx.stroke();

      ctx.restore();
    }
  }

  function drawClouds(layerFilter) {
    const clouds = gameState.background.clouds;
    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i];
      if (c.layer !== layerFilter) continue;
      const cy = c.yNorm * view.height + Math.sin(c.bobPhase) * (layerFilter === 2 ? 2 : 5);

      ctx.save();
      ctx.globalAlpha = c.alpha;

      // Pastel sky-blue cartoon shadow belly
      ctx.fillStyle = layerFilter === 0 ? '#d8f1ff' : layerFilter === 1 ? '#cbe9fb' : '#bfe3fa';
      for (let p = 0; p < c.puffs.length; p++) {
        const pf = c.puffs[p];
        ctx.beginPath();
        ctx.arc(c.x + pf.ox * c.rx, cy + pf.oy * c.ry + 6, pf.r * c.rx * 0.62, 0, Math.PI * 2);
        ctx.fill();
      }

      // Bright sunlit cream-white top puffs
      ctx.fillStyle = layerFilter === 2 ? '#fffef9' : '#ffffff';
      for (let p = 0; p < c.puffs.length; p++) {
        const pf = c.puffs[p];
        ctx.beginPath();
        ctx.arc(c.x + pf.ox * c.rx, cy + pf.oy * c.ry, pf.r * c.rx * 0.60, 0, Math.PI * 2);
        ctx.fill();
      }

      // Subtle cel-outline below cloud base
      ctx.strokeStyle = 'rgba(72, 134, 184, 0.22)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(c.x + c.rx * 0.04, cy + c.ry * 0.36, c.rx * 0.68, c.ry * 0.22, 0, 0.12, Math.PI - 0.12);
      ctx.stroke();

      ctx.restore();
    }
  }

  function drawEmbers() {
    const embers = gameState.background.embers;
    for (let i = 0; i < embers.length; i++) {
      const e = embers[i];
      const inside = isInsideDilation(e.x, e.y);
      ctx.fillStyle =
        inside
          ? `rgba(48, 224, 255, ${(e.alpha * 0.95).toFixed(3)})`
          : e.hue === 'cyan'
          ? `rgba(255, 255, 255, ${(e.alpha * 0.85).toFixed(3)})`
          : `rgba(255, 232, 128, ${(e.alpha * 0.9).toFixed(3)})`;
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

    // Translucent magical sapphire-cyan atmospheric tint (crisp on bright sky)
    const fill = ctx.createRadialGradient(pl.x, pl.y, d.radius * 0.1, pl.x, pl.y, d.radius);
    fill.addColorStop(0, `rgba(18, 92, 168, ${(0.14 * d.alpha).toFixed(3)})`);
    fill.addColorStop(0.75, `rgba(16, 130, 200, ${(0.24 * d.alpha).toFixed(3)})`);
    fill.addColorStop(1, `rgba(255, 214, 102, ${(0.28 * d.alpha).toFixed(3)})`);
    ctx.fillStyle = fill;
    ctx.fillRect(pl.x - d.radius, pl.y - d.radius, d.radius * 2, d.radius * 2);

    // Subtle blueprint coordinate grid revealed inside dilation lens
    ctx.strokeStyle = `rgba(255, 255, 255, ${(0.28 * d.alpha).toFixed(3)})`;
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

      // Halo glow & crisp cartoon diamond outline
      ctx.shadowColor = '#ffd166';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#ffd659';
      ctx.strokeStyle = '#6b4416';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(10, 0);
      ctx.lineTo(0, 12);
      ctx.lineTo(-10, 0);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.stroke();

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
        ctx.shadowColor = en.dilated ? '#16a8e8' : '#ff6b2b';
        ctx.shadowBlur = 10;
        ctx.fillStyle = flash ? '#ffffff' : en.dilated ? '#38ccff' : '#ff6b2b';
        ctx.strokeStyle = '#2d1c22';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, en.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.stroke();

        ctx.fillStyle = flash ? '#ffffff' : '#ffe380';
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
        // Brass wings with cartoon outline
        ctx.fillStyle = flash ? '#ffffff' : '#d49a45';
        ctx.strokeStyle = '#24364a';
        ctx.lineWidth = 2.2;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(-6, -24);
        ctx.lineTo(8, -10);
        ctx.lineTo(8, 10);
        ctx.lineTo(-6, 24);
        ctx.lineTo(-16, 12);
        ctx.lineTo(-16, -12);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Dark iron core
        ctx.fillStyle = flash ? '#ffffff' : '#31455e';
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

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
        ctx.fillStyle = flash ? '#ffffff' : '#4a5f78';
        ctx.strokeStyle = en.dilated ? '#38ccff' : '#223244';
        ctx.lineWidth = 3;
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

        // Brass rim accent
        ctx.strokeStyle = en.dilated ? '#9ef0ff' : '#ffd166';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Inner molten fissure
        ctx.shadowBlur = 0;
        ctx.fillStyle = en.dilated ? '#5ce6ff' : '#ff8c3a';
        ctx.beginPath();
        ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (en.type === 'siphon') {
        const ang = Math.atan2(en.vy, en.vx);
        ctx.rotate(ang);
        ctx.shadowColor = en.dilated ? '#16a8e8' : '#ff4d42';
        ctx.shadowBlur = 10;
        ctx.fillStyle = flash ? '#ffffff' : en.dilated ? '#38ccff' : '#ff4d42';
        ctx.strokeStyle = '#2a1b24';
        ctx.lineWidth = 2.2;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(19, 0);
        ctx.lineTo(-14, -10);
        ctx.lineTo(-8, 0);
        ctx.lineTo(-14, 10);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.stroke();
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
      ctx.shadowBlur = 8;
      ctx.fillStyle = '#ffe97d';
      ctx.strokeStyle = '#223850';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(-10, -3.2, 20, 6.4, 3.2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.stroke();
      ctx.fillStyle = '#2fd6ff';
      ctx.beginPath();
      ctx.arc(6.5, 0, 2.3, 0, Math.PI * 2);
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
      ctx.shadowColor = b.dilated ? '#16a8e8' : '#ff4d3b';
      ctx.shadowBlur = b.dilated ? 12 : 8;
      ctx.fillStyle = b.dilated ? '#38ccff' : '#ff553b';
      ctx.strokeStyle = '#2a1c22';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.stroke();
      ctx.fillStyle = '#fff5d9';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawCloudDeck() {
    const w = view.width;
    const h = view.height;
    const deckY = getGroundY();

    ctx.save();
    // Main solid brass-and-wood fantasy sky deck beneath the cloud cushion
    const deckGrad = ctx.createLinearGradient(0, deckY, 0, h);
    deckGrad.addColorStop(0, '#fffdf6');
    deckGrad.addColorStop(0.22, '#e2f4ff');
    deckGrad.addColorStop(0.55, '#bddcf2');
    deckGrad.addColorStop(1, '#8fb8d8');
    ctx.fillStyle = deckGrad;
    ctx.fillRect(0, deckY + 6, w, h - deckY);

    // Repeating fluffy cartoon cloud bumps lining the playable top floor
    const bumpSpan = 64;
    const count = Math.ceil(w / bumpSpan) + 2;
    ctx.fillStyle = '#cbe7fa';
    for (let i = -1; i < count; i++) {
      ctx.beginPath();
      ctx.arc(i * bumpSpan + bumpSpan * 0.5, deckY + 14, 34, Math.PI, 0);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    for (let i = -1; i < count; i++) {
      ctx.beginPath();
      ctx.arc(i * bumpSpan + bumpSpan * 0.5, deckY + 8, 34, Math.PI, 0);
      ctx.fill();
    }

    // Crisp sunlit golden-brass walkway trim right along the landing plane
    ctx.fillStyle = '#f2be5c';
    ctx.strokeStyle = '#385470';
    ctx.lineWidth = 2;
    ctx.fillRect(-2, deckY, w + 4, 8);
    ctx.strokeRect(-2, deckY, w + 4, 8);

    // Subtle brass rivets along the walkway trim
    ctx.fillStyle = '#9e6c28';
    for (let rx = 24; rx < w; rx += 56) {
      ctx.beginPath();
      ctx.arc(rx, deckY + 4, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPlayer() {
    const pl = gameState.player;
    const groundY = getGroundY();
    const blinking = pl.invulnTimer > 0 && Math.floor(pl.invulnTimer * 16) % 2 === 0;
    const feetY = pl.y + pl.height * 0.5;
    let shadowY = groundY;

    // 1. Soft grounding shadow snaps onto the highest stable cloud platform beneath Pip
    const clouds = gameState.entities.driftingClouds;
    for (let i = 0; i < clouds.length; i++) {
      const cl = clouds[i];
      if (!isCloudStablePlatform(cl)) continue;
      const surf = getCloudPlatformSurface(cl);
      if (pl.x >= cl.x - surf.halfW - 6 && pl.x <= cl.x + surf.halfW + 6 && surf.topY >= feetY - 4 && surf.topY < shadowY) {
        shadowY = surf.topY;
      }
    }
    const heightAboveSurface = Math.max(0, shadowY - feetY);
    const shadowScale = clamp(1 - heightAboveSurface / 260, 0.28, 1);
    ctx.save();
    ctx.fillStyle = `rgba(38, 78, 118, ${(0.28 * shadowScale).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(pl.x, shadowY + 2.5, 20 * shadowScale, 5.5 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Crisp falling wind-streak lines when descending swiftly
    if (pl.isFalling && pl.vy > 210) {
      const streakAlpha = clamp((pl.vy - 210) / 420, 0.2, 0.72);
      ctx.save();
      ctx.strokeStyle = `rgba(255, 255, 255, ${streakAlpha.toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      for (let s = -1; s <= 1; s += 2) {
        const sx = pl.x + s * 22;
        const len = 14 + (pl.vy / 880) * 18;
        ctx.beginPath();
        ctx.moveTo(sx, pl.y - len);
        ctx.lineTo(sx, pl.y + 8);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Character body pivoted at feet for crisp squash-and-stretch
    ctx.save();
    ctx.translate(pl.x, feetY);
    if (blinking) ctx.globalAlpha = 0.5;
    ctx.scale(pl.facing * pl.scaleX, pl.scaleY);

    const outline = '#1e324a';
    const isMoving = Math.abs(pl.vx) > 20;
    const stride = pl.grounded && isMoving ? Math.sin(pl.runCycle) : 0;
    const bob = pl.grounded && isMoving ? Math.abs(Math.cos(pl.runCycle)) * -3.5 : 0;

    // Slight forward lean while running
    ctx.rotate(clamp(pl.vx * 0.00028 * pl.facing, -0.14, 0.14));
    ctx.translate(0, bob);

    // Fluttering sky-forge scarf trailing behind neck (lifts upward when falling!)
    const fallLift = pl.isFalling ? -clamp(pl.vy / 48, 0, 14) : 0;
    const wave1 = Math.sin(pl.scarfWave) * 4 + fallLift * 0.55;
    const wave2 = Math.cos(pl.scarfWave * 1.15) * 6 + fallLift;
    ctx.fillStyle = '#ff6b4a';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-4, -29);
    ctx.quadraticCurveTo(-18, -28 + wave1, -28, -22 + wave2);
    ctx.lineTo(-24, -15 + wave2);
    ctx.quadraticCurveTo(-14, -21 + wave1, -4, -22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Back leg / boot
    ctx.fillStyle = '#6c472e';
    const backLegX = pl.grounded ? -stride * 9 : -6;
    const backLegY = pl.grounded ? -Math.max(0, -stride * 5) : -8;
    ctx.beginPath();
    ctx.roundRect(backLegX - 6, backLegY - 12, 12, 12, 5);
    ctx.fill();
    ctx.stroke();

    // Glowing cerulean Aether-Core backpack
    ctx.fillStyle = '#335273';
    ctx.beginPath();
    ctx.roundRect(-18, -32, 11, 18, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = gameState.dilation.active ? '#c4f9ff' : '#4ce6ff';
    ctx.shadowColor = '#4ce6ff';
    ctx.shadowBlur = gameState.dilation.active ? 14 : 6;
    ctx.beginPath();
    ctx.roundRect(-16, -28, 7, 10, 2.5);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Front leg / boot
    ctx.fillStyle = '#8a5938';
    const frontLegX = pl.grounded ? stride * 9 : 6;
    const frontLegY = pl.grounded ? -Math.max(0, stride * 5) : -6;
    ctx.beginPath();
    ctx.roundRect(frontLegX - 6, frontLegY - 12, 12, 12, 5);
    ctx.fill();
    ctx.stroke();

    // Cozy cream-and-brass cloud-aviator tunic torso
    ctx.fillStyle = '#fff5dc';
    ctx.beginPath();
    ctx.roundRect(-11, -32, 22, 21, 8);
    ctx.fill();
    ctx.stroke();

    // Brass belt & buckle
    ctx.fillStyle = '#c9823c';
    ctx.fillRect(-10.5, -18, 21, 4.5);
    ctx.fillStyle = '#ffd15c';
    ctx.fillRect(-3.5, -19, 7, 6.5);
    ctx.strokeRect(-3.5, -19, 7, 6.5);

    // Front waving / running arm holding a cute mini brass wrench-blaster
    const armSwing = pl.grounded ? -stride * 0.45 : -0.55;
    ctx.save();
    ctx.translate(4, -27);
    ctx.rotate(armSwing);
    ctx.fillStyle = '#fff5dc';
    ctx.beginPath();
    ctx.roundRect(-3, -3, 14, 7.5, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffdfb8';
    ctx.beginPath();
    ctx.arc(11, 1, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Cheerful round cartoon head
    ctx.fillStyle = '#ffe0bd';
    ctx.beginPath();
    ctx.arc(1, -40, 13.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Rosy cheek
    ctx.fillStyle = 'rgba(255, 138, 128, 0.52)';
    ctx.beginPath();
    ctx.ellipse(9, -37.5, 3.2, 2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Expressive eyes (with cute periodic blink)
    if (pl.blinkTimer < 0) {
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(4, -40);
      ctx.lineTo(9, -40);
      ctx.stroke();
    } else {
      ctx.fillStyle = outline;
      ctx.beginPath();
      ctx.ellipse(6.5, -40, 2.2, 3.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(7.3, -41.2, 0.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // Happy little smile
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(6.5, -36.5, 3.2, 0.15, Math.PI * 0.72);
    ctx.stroke();

    // Sky-teal aviator cap
    ctx.fillStyle = '#2da8d8';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, -43, 13.8, Math.PI * 0.95, Math.PI * 2.02);
    ctx.quadraticCurveTo(0, -46, -13.8, -42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Iconic amber-brass aviator goggles resting on cap brim
    ctx.fillStyle = '#e6a83c';
    ctx.beginPath();
    ctx.roundRect(1, -50, 14, 8.5, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#9ef4ff';
    ctx.beginPath();
    ctx.arc(8, -45.8, 3.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(9.1, -46.9, 1.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawEnergyBeams() {
    const beams = gameState.entities.energyBeams;
    if (beams.length === 0) return;

    for (let i = 0; i < beams.length; i++) {
      const bm = beams[i];
      const alpha = clamp(bm.life / bm.maxLife, 0, 1);
      const dx = bm.toX - bm.fromX;
      const dy = bm.toY - bm.fromY;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = -dy / dist;
      const ny = dx / dist;
      const segments = 10;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Outer luminous cyan aura beam
      ctx.strokeStyle = bm.color;
      ctx.shadowColor = bm.color;
      ctx.shadowBlur = 16;
      ctx.lineWidth = 6 * alpha + 1.5;
      ctx.beginPath();
      for (let s = 0; s <= segments; s++) {
        const t = s / segments;
        const env = Math.sin(t * Math.PI);
        const wave = Math.sin(t * 14 - gameState.time * 28 + bm.seed) * 10 * env;
        const px = bm.fromX + dx * t + nx * wave;
        const py = bm.fromY + dy * t + ny * wave;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Inner bright white-gold energy core
      ctx.strokeStyle = '#fff9d6';
      ctx.shadowBlur = 6;
      ctx.lineWidth = 2.4 * alpha + 0.5;
      ctx.stroke();
      ctx.restore();
    }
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
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.42, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    vig.addColorStop(0, 'rgba(255, 255, 255, 0)');
    vig.addColorStop(1, gameState.dilation.active ? 'rgba(18, 92, 168, 0.34)' : 'rgba(28, 102, 172, 0.22)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }

  function drawDriftingClouds() {
    const clouds = gameState.entities.driftingClouds;
    for (let i = 0; i < clouds.length; i++) {
      const cl = clouds[i];
      const pct = clamp(cl.timeLeft / cl.duration, 0, 1);
      const isWarning = cl.state === 'warning';
      const jitterX = isWarning ? Math.sin(gameState.time * 34 + cl.id) * 1.8 : 0;

      ctx.save();
      ctx.globalAlpha = cl.alpha;
      ctx.translate(cl.x + jitterX, cl.y);
      ctx.scale(cl.scale * cl.stretchScaleX, cl.scale * cl.stretchScaleY);

      // Soft ambient highlight when dilated or recently managed
      if (cl.dilated || cl.managedFlash > 0) {
        ctx.shadowColor = '#4de3ff';
        ctx.shadowBlur = cl.managedFlash > 0 ? 20 : 14;
      } else if (isWarning) {
        ctx.shadowColor = '#ffaa4a';
        ctx.shadowBlur = 10 + Math.sin(gameState.time * 12) * 4;
      }

      // Shadow underside puffs
      ctx.fillStyle = isWarning ? '#ffe4bf' : cl.dilated ? '#b6ecff' : '#c8e8fb';
      for (let p = 0; p < cl.puffs.length; p++) {
        const pf = cl.puffs[p];
        ctx.beginPath();
        ctx.arc(pf.ox * cl.width, pf.oy * cl.height + 6, pf.r * cl.width * 0.56, 0, Math.PI * 2);
        ctx.fill();
      }

      // Crisp bright cel-shaded cloud puffs
      ctx.fillStyle =
        cl.managedFlash > 0
          ? '#f0fcff'
          : isWarning
          ? '#fff6e3'
          : '#ffffff';
      for (let p = 0; p < cl.puffs.length; p++) {
        const pf = cl.puffs[p];
        ctx.beginPath();
        ctx.arc(pf.ox * cl.width, pf.oy * cl.height, pf.r * cl.width * 0.54, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;

      // Usable platform deck cap on stable clouds (dashed warning edge when unstable!)
      const usablePlatform = isCloudStablePlatform(cl);
      const isPlayerStanding = gameState.player.standingCloudId === cl.id;
      const deckHalfW = cl.width * 0.43;
      const deckTopY = -cl.height * 0.36;

      if (usablePlatform) {
        ctx.save();
        // Solid brass-and-cream temporary platform landing plank
        ctx.fillStyle = cl.dilated ? '#7defff' : isPlayerStanding ? '#ffe282' : '#f4c25e';
        ctx.strokeStyle = cl.dilated ? '#1d6f94' : '#35506c';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-deckHalfW, deckTopY, deckHalfW * 2, 7.5, 4);
        ctx.fill();
        ctx.stroke();

        // Subtle sunlit top sheen
        ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.fillRect(-deckHalfW + 5, deckTopY + 1.2, deckHalfW * 2 - 10, 2);

        // Little brass deck rivets
        ctx.fillStyle = cl.dilated ? '#2684ad' : '#9c6a26';
        for (let r = -1; r <= 1; r++) {
          ctx.beginPath();
          ctx.arc(r * (deckHalfW * 0.65), deckTopY + 4, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else if (isWarning) {
        // Unstable cloud cannot hold weight — show dashed warning outline
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 145, 62, 0.85)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(-deckHalfW, deckTopY + 2);
        ctx.lineTo(deckHalfW, deckTopY + 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // Mouse hover / selection highlight ring & corner brackets
      const isSelected = cl.id === gameState.selectedCloudId;
      const isHovered = cl.id === gameState.hoveredCloudId && !isSelected;

      if (isHovered) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        ctx.ellipse(0, -cl.height * 0.04, cl.width * 0.56, cl.height * 0.64, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      if (isSelected) {
        const pulse = 1 + Math.sin(gameState.time * 6) * 0.04;
        const rx = cl.width * 0.58 * pulse;
        const ry = cl.height * 0.68 * pulse;

        ctx.save();
        ctx.shadowColor = isWarning ? '#ff9d47' : '#ffd15c';
        ctx.shadowBlur = 18;
        ctx.strokeStyle = isWarning ? '#ffad54' : '#ffe066';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(0, -cl.height * 0.04, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Crisp cyan corner selection brackets
        const bx = cl.width * 0.60;
        const by = cl.height * 0.68;
        const len = 11;
        ctx.strokeStyle = '#5ce6ff';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        // Top-left
        ctx.moveTo(-bx, -by + len); ctx.lineTo(-bx, -by); ctx.lineTo(-bx + len, -by);
        // Top-right
        ctx.moveTo(bx - len, -by); ctx.lineTo(bx, -by); ctx.lineTo(bx, -by + len);
        // Bottom-left
        ctx.moveTo(-bx, by - len); ctx.lineTo(-bx, by); ctx.lineTo(-bx + len, by);
        // Bottom-right
        ctx.moveTo(bx - len, by); ctx.lineTo(bx, by); ctx.lineTo(bx, by - len);
        ctx.stroke();
        ctx.restore();

        // Bold floating lifetime badge right above the selected cloud
        const ratioSuffix = Math.abs(cl.dilationRatio - 1) > 0.04 ? ` · ${cl.dilationRatio.toFixed(1)}×` : '';
        const labelText = `CLOUD #${pad2(cl.id)} · ${cl.timeLeft.toFixed(1)}s${ratioSuffix}`;
        const tagY = -cl.height * 0.88 - 10;
        ctx.save();
        ctx.font = "700 12px 'Cascadia Mono', Consolas, monospace";
        const tw = ctx.measureText(labelText).width || 110;
        const pillW = tw + 18;
        const pillH = 22;
        ctx.fillStyle = 'rgba(18, 40, 68, 0.9)';
        ctx.strokeStyle = isWarning ? '#ff9d47' : '#ffe066';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(-pillW * 0.5, tagY - pillH * 0.5, pillW, pillH, 999);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isWarning ? '#ffd08a' : '#fff7d6';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(labelText, 0, tagY + 0.5);
        ctx.restore();
      }

      // Sleek diegetic duration meter underneath each active cloud
      if (cl.state === 'drifting' || cl.state === 'warning') {
        const barW = Math.max(42, cl.width * 0.5);
        const barH = 4.5;
        const barY = cl.height * 0.48;
        ctx.fillStyle = 'rgba(20, 44, 72, 0.45)';
        ctx.beginPath();
        ctx.roundRect(-barW * 0.5, barY, barW, barH, 3);
        ctx.fill();

        ctx.fillStyle = isWarning ? '#ff9d47' : cl.dilated ? '#4de3ff' : '#63d9a8';
        ctx.beginPath();
        ctx.roundRect(-barW * 0.5, barY, barW * pct, barH, 3);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  function drawGoalBeacon() {
    if (!gameState.goal.active) return;
    const g = gameState.goal;
    const w = g.width;
    const h = g.height;
    const bob = Math.sin(gameState.time * 2.2) * 3;
    const y = g.y + bob;
    const topY = y - h * 0.42;

    ctx.save();
    // Rising luminous golden-cyan sky pillar so the destination is unmistakable
    const pillar = ctx.createLinearGradient(0, topY - 220, 0, topY);
    pillar.addColorStop(0, 'rgba(255, 224, 102, 0)');
    pillar.addColorStop(0.55, 'rgba(255, 224, 102, 0.16)');
    pillar.addColorStop(1, 'rgba(77, 227, 255, 0.34)');
    ctx.fillStyle = pillar;
    ctx.fillRect(g.x - w * 0.28, topY - 220, w * 0.56, 220);

    // Golden-cyan celebratory archway gate
    ctx.save();
    ctx.translate(g.x, topY);
    ctx.strokeStyle = '#ffd15c';
    ctx.shadowColor = '#ffe066';
    ctx.shadowBlur = 16;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, -18, w * 0.26, Math.PI, 0);
    ctx.lineTo(w * 0.26, 0);
    ctx.moveTo(-w * 0.26, -18);
    ctx.lineTo(-w * 0.26, 0);
    ctx.stroke();

    // Inner glowing portal shimmer
    ctx.shadowBlur = 0;
    const portalGrad = ctx.createRadialGradient(0, -22, 4, 0, -22, w * 0.24);
    portalGrad.addColorStop(0, 'rgba(255, 250, 210, 0.85)');
    portalGrad.addColorStop(0.55, 'rgba(77, 227, 255, 0.45)');
    portalGrad.addColorStop(1, 'rgba(77, 227, 255, 0)');
    ctx.fillStyle = portalGrad;
    ctx.beginPath();
    ctx.arc(0, -18, w * 0.23, Math.PI, 0);
    ctx.lineTo(w * 0.23, 0);
    ctx.lineTo(-w * 0.23, 0);
    ctx.closePath();
    ctx.fill();

    // Floating rotating Aether Star inside the Goal arch
    ctx.save();
    ctx.translate(0, -26 + Math.sin(gameState.time * 4) * 4);
    ctx.rotate(gameState.time * 1.6);
    ctx.fillStyle = '#fff5be';
    ctx.strokeStyle = '#c47b1e';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const r = i % 2 === 0 ? 11 : 5;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Floating GOAL banner pill right above the arch
    const tagY = -w * 0.26 - 38;
    ctx.font = "700 12px 'Cascadia Mono', Consolas, monospace";
    ctx.fillStyle = '#ffd15c';
    ctx.strokeStyle = '#1f3b59';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-34, tagY - 11, 68, 22, 999);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#162c42';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GOAL ★', 0, tagY + 0.5);
    ctx.restore();

    // Fluffy cloud island base beneath the finish deck
    const puffs = [
      { ox: -0.34, oy: 0.14, r: 0.26 },
      { ox: -0.06, oy: 0.10, r: 0.34 },
      { ox: 0.22, oy: 0.12, r: 0.30 },
      { ox: 0.40, oy: 0.18, r: 0.22 },
    ];
    ctx.fillStyle = '#cbe7fb';
    for (let i = 0; i < puffs.length; i++) {
      ctx.beginPath();
      ctx.arc(g.x + puffs[i].ox * w, y + puffs[i].oy * h + 8, puffs[i].r * w * 0.58, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < puffs.length; i++) {
      ctx.beginPath();
      ctx.arc(g.x + puffs[i].ox * w, y + puffs[i].oy * h, puffs[i].r * w * 0.56, 0, Math.PI * 2);
      ctx.fill();
    }

    // Solid golden brass checkered finish platform
    ctx.fillStyle = '#ffe066';
    ctx.strokeStyle = '#24415e';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(g.x - w * 0.48, topY, w * 0.96, 10, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#264363';
    for (let k = 0; k < 5; k++) {
      if (k % 2 === 0) {
        ctx.fillRect(g.x - w * 0.42 + k * (w * 0.17), topY + 2, w * 0.13, 6);
      }
    }

    ctx.restore();
  }

  function drawMovingBlocks() {
    const blocks = gameState.entities.movingBlocks;
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      const hw = b.width * 0.5;
      const hh = b.height * 0.5;

      ctx.save();
      // Subtle dashed movement rail showing the block's pattern path
      ctx.strokeStyle = b.hazard ? 'rgba(255, 130, 62, 0.28)' : 'rgba(56, 98, 138, 0.24)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      if (b.pattern === 'horizontal') {
        ctx.moveTo(b.anchorX - b.rangeX, b.anchorY);
        ctx.lineTo(b.anchorX + b.rangeX, b.anchorY);
      } else if (b.pattern === 'vertical') {
        ctx.moveTo(b.anchorX, b.anchorY - b.rangeY);
        ctx.lineTo(b.anchorX, b.anchorY + b.rangeY);
      } else if (b.pattern === 'orbit') {
        ctx.ellipse(b.anchorX, b.anchorY, b.rangeX, b.rangeY, 0, 0, Math.PI * 2);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.translate(b.x, b.y);
      if (b.dilated) {
        ctx.shadowColor = '#4de3ff';
        ctx.shadowBlur = 14;
      } else if (b.hazard) {
        ctx.shadowColor = '#ff7b3a';
        ctx.shadowBlur = 10;
      }

      // Main cartoon iron/brass block body
      ctx.fillStyle = b.dilated ? '#45b7d6' : b.hazard ? '#592e2e' : '#405d7d';
      ctx.strokeStyle = b.dilated ? '#c8f8ff' : '#1b2c3e';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, b.width, b.height, 7);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.stroke();

      // Hazard molten stripes OR neutral brass trim plate
      if (b.hazard) {
        ctx.fillStyle = '#ff7a38';
        for (let sx = -hw + 8; sx < hw - 8; sx += 14) {
          ctx.fillRect(sx, -hh + 5, 7, b.height - 10);
        }
      } else {
        ctx.fillStyle = '#f0bc5e';
        ctx.fillRect(-hw + 6, -hh + 4, b.width - 12, 5);
      }

      // Corner rivets
      ctx.fillStyle = '#fff0c2';
      for (const rx of [-hw + 6, hw - 6]) {
        for (const ry of [-hh + 6, hh - 6]) {
          ctx.beginPath();
          ctx.arc(rx, ry, 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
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
    drawMountains();
    drawBirdsAndAirships();
    drawDistantFoundries();
    drawClouds(1);
    drawEmbers();

    // Active gameplay layer
    drawCloudDeck();
    drawGoalBeacon();
    drawDriftingClouds();
    drawMovingBlocks();
    drawDilationField();
    drawIngots();
    drawBullets();
    drawEnemies();
    drawPlayer();
    drawEnergyBeams();
    drawRingsParticlesAndText();

    // Soft foreground cloud sea framing the bottom edge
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

    const levelTag = gameState.mode === 'tutorial' ? 'LEVEL' : gameState.mode === 'level2' ? 'LEVEL' : 'SHIFT';
    const levelVal = gameState.mode === 'tutorial' ? 'TUTORIAL' : gameState.mode === 'level2' ? '02' : pad2(gameState.shift);
    if (force || c.shift !== levelVal || c.levelTag !== levelTag) {
      c.shift = levelVal;
      c.levelTag = levelTag;
      dom.levelLabel.textContent = levelTag;
      dom.shift.textContent = levelVal;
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

    const curEn = Math.round(gameState.dilation.energy);
    const maxEn = Math.round(gameState.dilation.maxEnergy);
    const dilPct = Math.round((gameState.dilation.energy / gameState.dilation.maxEnergy) * 100);
    const canAffordStretch = !gameState.dilation.cooldownLock && gameState.dilation.energy >= CONFIG.cloudStretchEnergyCost;
    const canAffordCompress = !gameState.dilation.cooldownLock && gameState.dilation.energy >= CONFIG.cloudCompressEnergyCost;

    if (force || c.dilPct !== dilPct) {
      c.dilPct = dilPct;
      dom.dilationBar.style.width = `${dilPct}%`;
    }
    dom.dilationBar.classList.toggle('low', !canAffordStretch || gameState.dilation.cooldownLock);
    dom.dilationValue.textContent = `${curEn} / ${maxEn} EN`;
    dom.dilationValue.classList.toggle('low', !canAffordCompress || gameState.dilation.cooldownLock);
    dom.costStretch.classList.toggle('unaffordable', !canAffordStretch);
    dom.costCompress.classList.toggle('unaffordable', !canAffordCompress);

    const label = gameState.dilation.active
      ? 'ACTIVE'
      : gameState.dilation.cooldownLock
      ? 'VENTING'
      : !canAffordCompress
      ? 'EMPTY'
      : !canAffordStretch
      ? 'LOW'
      : 'READY';
    if (force || c.dilLabel !== label) {
      c.dilLabel = label;
      dom.dilationState.textContent = label;
      dom.dilationState.classList.toggle('active', label === 'ACTIVE');
      dom.dilationState.classList.toggle('low', label === 'VENTING' || label === 'LOW' || label === 'EMPTY');
      dom.gaugeWrap.classList.toggle('dilating', label === 'ACTIVE');
    }

    dom.gaugeWrap.classList.toggle('energy-pulse', gameState.dilation.energyPulseTimer > 0);
    dom.gaugeWrap.classList.toggle('energy-pulse-compress', gameState.dilation.compressPulseTimer > 0);
    dom.gaugeWrap.classList.toggle('energy-denied', gameState.dilation.energyDeniedTimer > 0);

    // Selected cloud lifetime inspector panel
    const sel = gameState.phase === 'playing' || gameState.phase === 'paused' ? getSelectedCloud() : null;
    if (sel) {
      dom.cloudInspector.classList.remove('hidden');
      const isWarn = sel.state === 'warning';
      const stateLabel = sel.dilated
        ? 'DILATED'
        : isCloudStablePlatform(sel)
        ? 'PLATFORM'
        : sel.state.toUpperCase();
      const pct = Math.round(clamp(sel.timeLeft / sel.duration, 0, 1) * 100);
      dom.inspectorName.textContent = `CLOUD #${pad2(sel.id)}`;
      dom.inspectorState.textContent = stateLabel;
      dom.inspectorState.classList.toggle('warning', isWarn && !sel.dilated);
      dom.inspectorState.classList.toggle('dilated', sel.dilated);
      dom.inspectorTime.textContent = `${sel.timeLeft.toFixed(1)}s / ${sel.duration.toFixed(0)}s`;
      dom.inspectorBar.style.width = `${pct}%`;
      dom.inspectorBar.classList.toggle('warning', isWarn && !sel.dilated);
      dom.cloudInspector.classList.toggle('warning', isWarn && !sel.dilated);
      dom.inspectorRatio.textContent = `${sel.dilationRatio.toFixed(2)}×`;
      dom.inspectorRatio.classList.toggle('stretched', sel.dilationRatio > 1.03);
      dom.inspectorRatio.classList.toggle('compressed', sel.dilationRatio < 0.97);

      const canStretch =
        !gameState.dilation.cooldownLock &&
        gameState.dilation.energy >= CONFIG.cloudStretchEnergyCost &&
        !(sel.duration >= CONFIG.cloudMaxDuration && sel.timeLeft >= CONFIG.cloudMaxDuration);
      dom.btnCloudStretch.disabled = !canStretch;
      dom.btnCloudStretch.classList.toggle('insufficient', !canStretch);

      const canCompress =
        !gameState.dilation.cooldownLock &&
        gameState.dilation.energy >= CONFIG.cloudCompressEnergyCost &&
        sel.state !== 'dispersing' &&
        sel.state !== 'dispersed';
      dom.btnCloudCompress.disabled = !canCompress;
      dom.btnCloudCompress.classList.toggle('insufficient', !canCompress);
    } else {
      dom.cloudInspector.classList.add('hidden');
    }

    // Friendly rotating tutorial step banner
    if (gameState.mode === 'tutorial' && (gameState.phase === 'playing' || gameState.phase === 'paused')) {
      const tut = gameState.tutorial;
      if (!tut.moved) {
        dom.tutorialStepBadge.textContent = 'STEP 1 / 5';
        dom.tutorialHintText.textContent = 'Use A / D or Arrow Keys to move across the cloud deck';
      } else if (!tut.cloudLanded) {
        dom.tutorialStepBadge.textContent = 'STEP 2 / 5';
        dom.tutorialHintText.textContent = 'Press Space to jump onto a brass-topped cloud platform';
      } else if (!tut.cloudSelected) {
        dom.tutorialStepBadge.textContent = 'STEP 3 / 5';
        dom.tutorialHintText.textContent = 'Left-click any cloud to select it and view its lifetime';
      } else if (!tut.cloudStretched) {
        dom.tutorialStepBadge.textContent = 'STEP 4 / 5';
        dom.tutorialHintText.textContent = 'Click + STRETCH (or press E) to extend a cloud’s lifetime (-15 EN)';
      } else if (!tut.cloudCompressed) {
        dom.tutorialStepBadge.textContent = 'STEP 5 / 5';
        dom.tutorialHintText.textContent = 'Click − COMPRESS (or press Q) to shrink a cloud’s lifetime (-10 EN)';
      } else {
        dom.tutorialStepBadge.textContent = 'FINAL STEP';
        dom.tutorialHintText.textContent = 'Hop up to the glowing Golden GOAL ★ island to finish!';
      }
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
    seedInitialDriftingClouds();
    bindEvents();
    syncOverlays();
    updateHud(true);

    // Expose read-only diagnostic snapshot for inspection/debugging if desired
    window.DILATE_CLOUD_FOUNDRIES = {
      getState: () => ({
        phase: gameState.phase,
        mode: gameState.mode,
        score: gameState.score,
        bestScore: gameState.bestScore,
        shift: gameState.shift,
        hp: gameState.player.hp,
        dilationEnergy: Math.round(gameState.dilation.energy),
        maxDilationEnergy: Math.round(gameState.dilation.maxEnergy),
        canStretch: !gameState.dilation.cooldownLock && gameState.dilation.energy >= CONFIG.cloudStretchEnergyCost,
        canCompress: !gameState.dilation.cooldownLock && gameState.dilation.energy >= CONFIG.cloudCompressEnergyCost,
        enemiesCount: gameState.entities.enemies.length,
        movingBlocks: gameState.entities.movingBlocks.map((b) => ({
          id: b.id,
          pattern: b.pattern,
          x: Math.round(b.x),
          y: Math.round(b.y),
          hazard: b.hazard,
        })),
        goal: gameState.goal.active ? { x: Math.round(gameState.goal.x), y: Math.round(gameState.goal.y), active: true } : null,
        tutorial: { ...gameState.tutorial },
        x: Math.round(gameState.player.x),
        y: Math.round(gameState.player.y),
        vx: Math.round(gameState.player.vx),
        vy: Math.round(gameState.player.vy),
        grounded: gameState.player.grounded,
        standingCloudId: gameState.player.standingCloudId,
        lastLandedCloudId: gameState.player.lastLandedCloudId,
        cloudHopStreak: gameState.player.cloudHopStreak,
        landings: gameState.player.landings,
        hardFalls: gameState.player.hardFalls,
        isFalling: gameState.player.isFalling,
        fallDistance: Math.round(gameState.player.fallDistance),
        groundY: getGroundY(),
        selectedCloudId: gameState.selectedCloudId,
        hoveredCloudId: gameState.hoveredCloudId,
        driftingClouds: gameState.entities.driftingClouds.map((c) => ({
          id: c.id,
          x: Math.round(c.x),
          y: Math.round(c.y),
          width: Math.round(c.width),
          height: Math.round(c.height),
          vx: Number(c.vx.toFixed(1)),
          baseDuration: Number(c.baseDuration.toFixed(1)),
          duration: Number(c.duration.toFixed(1)),
          timeLeft: Number(c.timeLeft.toFixed(1)),
          dilationRatio: Number(c.dilationRatio.toFixed(2)),
          state: c.state,
          isPlatform: isCloudStablePlatform(c),
        })),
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
