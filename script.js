/**
 * =====================================================================
 *  溫暖手作火漆封蠟慰勞卡片 — 互動動畫、手勢、音效與特效邏輯
 * =====================================================================
 */

(function () {
  "use strict";

  // ── DOM 元素參照 ──────────────────────────────────────────────
  const stage = document.getElementById("stage");
  const envelopeInteractive = document.getElementById("envelope-interactive");
  const envelopeFlapWrap = document.getElementById("envelope-flap-wrap");
  const swipeHint = document.getElementById("swipe-hint");
  const dragProgressFill = document.getElementById("drag-progress-fill");
  const letterOverlay = document.getElementById("letter-overlay");
  const cardScrollArea = document.getElementById("card-scroll-area");
  const closeEnvelopeBtn = document.getElementById("close-envelope-btn");
  const soundToggleBtn = document.getElementById("sound-toggle");
  const soundLabel = soundToggleBtn.querySelector(".sound-label");
  const fxCanvas = document.getElementById("fx-canvas");

  // ── 狀態變數 ──────────────────────────────────────────────────
  let state = "closed"; // 'closed' | 'opening' | 'open' | 'closing'
  let timers = [];

  function schedule(fn, ms) {
    const id = window.setTimeout(fn, ms);
    timers.push(id);
    return id;
  }

  function clearAllTimers() {
    timers.forEach((id) => window.clearTimeout(id));
    timers = [];
  }

  // ===================================================================
  //  1. 載入 content.js 文字內容
  // ===================================================================
  function hydrateContent() {
    const data = window.CARD_CONTENT;
    if (!data) return;

    if (data.pageTitle) {
      document.title = data.pageTitle;
    }

    // 信封畫面文字
    if (data.envelope) {
      setText("env-top-label", data.envelope.topLabel);
      setText("env-recipient", data.envelope.recipient);
      setText("env-subtext", data.envelope.subText);
      setText("env-hint-text", data.envelope.hintText);
    }

    // 信紙內容
    if (data.letter) {
      const letter = data.letter;
      setText("preview-title", letter.title);
      setText("letter-eyebrow", letter.eyebrow);
      setText("letter-title", letter.title);
      setText("letter-greeting", letter.greeting);

      // 動態產生內文段落並接續延遲動畫順序
      const paraContainer = document.getElementById("letter-paragraphs");
      paraContainer.innerHTML = "";
      const paragraphs = Array.isArray(letter.paragraphs) ? letter.paragraphs : [];
      let delayIndex = 2;

      paragraphs.forEach((text) => {
        if (!text || !text.trim()) return;
        const p = document.createElement("p");
        p.className = "reveal-item";
        p.style.setProperty("--delay", String(delayIndex));
        p.textContent = text;
        paraContainer.appendChild(p);
        delayIndex += 1;
      });

      // 重點金句框
      const quoteWrap = document.getElementById("letter-quote-wrap");
      const quoteEl = document.getElementById("letter-quote");
      if (letter.highlightQuote && letter.highlightQuote.trim()) {
        quoteEl.textContent = letter.highlightQuote;
        quoteWrap.classList.remove("is-hidden");
        quoteWrap.style.setProperty("--delay", String(delayIndex));
        delayIndex += 1;
      } else {
        quoteWrap.classList.add("is-hidden");
      }

      // 結尾語
      const closingEl = document.getElementById("letter-closing");
      closingEl.textContent = letter.closing || "";
      closingEl.style.setProperty("--delay", String(delayIndex));
      delayIndex += 1;

      // 署名、日期與小印章
      const footerEl = document.querySelector(".card-footer");
      footerEl.style.setProperty("--delay", String(delayIndex));
      delayIndex += 1;

      setText("letter-signature", letter.signature);
      setText("letter-date", letter.date);

      const stampEl = document.getElementById("letter-stamp");
      if (letter.stampText && letter.stampText.trim()) {
        stampEl.textContent = letter.stampText;
        stampEl.classList.remove("is-hidden");
      } else {
        stampEl.classList.add("is-hidden");
      }

      // 底部重播按鈕
      const actionsEl = document.querySelector(".card-actions");
      actionsEl.style.setProperty("--delay", String(delayIndex));
    }
  }

  function setText(id, value) {
    const el = document.getElementById(id);
    if (el && typeof value === "string") {
      el.textContent = value;
    }
  }

  // ===================================================================
  //  2. Web Audio API 輕柔合成音效引擎（免外部音檔，支援靜音開關）
  // ===================================================================
  class SoundEngine {
    constructor() {
      this.enabled = true;
      this.ctx = null;
    }

    ensureContext() {
      if (!this.enabled) return null;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    toggle() {
      this.enabled = !this.enabled;
      if (this.enabled) {
        this.playSoftTick();
      }
      return this.enabled;
    }

    // 柔和按鈕回饋音
    playSoftTick() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.16);
    }

    // 火漆拆封 + 細微紙張摩擦聲
    playWaxPop() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      // 溫潤封蠟輕脆彈開聲
      const popOsc = ctx.createOscillator();
      const popGain = ctx.createGain();
      popOsc.type = "triangle";
      popOsc.frequency.setValueAtTime(240, now);
      popOsc.frequency.exponentialRampToValueAtTime(95, now + 0.09);
      popGain.gain.setValueAtTime(0.001, now);
      popGain.gain.linearRampToValueAtTime(0.11, now + 0.01);
      popGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
      popOsc.connect(popGain);
      popGain.connect(ctx.destination);
      popOsc.start(now);
      popOsc.stop(now + 0.12);

      // 輕柔紙張滑開沙沙聲
      this.playPaperRustle(now + 0.04, 0.24, 1500, 0.045);
    }

    // 展開卡片時的溫暖豎琴／音樂盒和弦
    playOpenChime() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      // 溫暖大七和弦五聲分解音 (C5, E5, G5, B5, D6)
      const notes = [523.25, 659.25, 783.99, 987.77, 1174.66];

      notes.forEach((freq, i) => {
        const start = now + i * 0.085;
        const osc = ctx.createOscillator();
        const overtone = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, start);

        overtone.type = "triangle";
        overtone.frequency.setValueAtTime(freq * 2, start);

        const overtoneGain = ctx.createGain();
        overtoneGain.gain.setValueAtTime(0.12, start);

        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.068 - i * 0.007, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.35);

        osc.connect(gain);
        overtone.connect(overtoneGain);
        overtoneGain.connect(gain);
        gain.connect(ctx.destination);

        osc.start(start);
        overtone.start(start);
        osc.stop(start + 1.4);
        overtone.stop(start + 1.4);
      });
    }

    // 收進信封時的柔和摺紙與低迴提示音
    playCloseFold() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      this.playPaperRustle(now, 0.22, 1100, 0.038);

      const notes = [523.25, 392.0];
      notes.forEach((freq, i) => {
        const start = now + i * 0.11;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.045, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.5);
      });
    }

    playPaperRustle(startTime, duration, centerFreq, peakGain) {
      const ctx = this.ctx;
      if (!ctx) return;
      const sampleCount = Math.floor(ctx.sampleRate * duration);
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.6;
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(centerFreq, startTime);
      filter.Q.setValueAtTime(1.1, startTime);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(peakGain, startTime + duration * 0.25);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(startTime);
      noise.stop(startTime + duration + 0.02);
    }
  }

  const sound = new SoundEngine();

  soundToggleBtn.addEventListener("click", () => {
    const isOn = sound.toggle();
    soundToggleBtn.setAttribute("aria-pressed", String(isOn));
    soundLabel.textContent = isOn ? "音效已開" : "已靜音";
  });

  // ===================================================================
  //  3. 暖光微塵與開啟慶祝特效畫布引擎
  // ===================================================================
  class ParticleEngine {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      this.motes = [];
      this.bursts = [];
      this.running = false;
      this.lastTime = 0;

      this.resize();
      this.initAmbientMotes();
      window.addEventListener("resize", () => this.resize());
      this.start();
    }

    resize() {
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    initAmbientMotes() {
      if (this.reducedMotion) return;
      const count = Math.min(28, Math.max(16, Math.floor(this.width / 46)));
      this.motes = [];
      for (let i = 0; i < count; i++) {
        this.motes.push(this.createMote(true));
      }
    }

    createMote(randomY = false) {
      return {
        x: Math.random() * this.width,
        y: randomY ? Math.random() * this.height : this.height + 12,
        r: 1.2 + Math.random() * 2.4,
        vx: (Math.random() - 0.5) * 8,
        vy: -(7 + Math.random() * 14),
        phase: Math.random() * Math.PI * 2,
        baseAlpha: 0.14 + Math.random() * 0.28,
      };
    }

    // 從信封開口優雅綻放金箔、花瓣與微光星塵
    burstFrom(originX, originY) {
      if (this.reducedMotion) return;

      const palette = [
        "#D9AF62", // 暖燙金
        "#F3D79B", // 香檳金
        "#C8614E", // 溫柔火漆紅
        "#EABBA7", // 暖杏粉
        "#FFF8E7", // 象牙白
        "#C79B52", // 古銅金
      ];

      const total = this.width < 520 ? 48 : 66;
      for (let i = 0; i < total; i++) {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.05;
        const speed = 150 + Math.random() * 340;
        const types = ["leaf", "leaf", "petal", "star"];
        const kind = types[Math.floor(Math.random() * types.length)];

        this.bursts.push({
          kind,
          x: originX + (Math.random() - 0.5) * 80,
          y: originY + (Math.random() - 0.5) * 18,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 40,
          gravity: kind === "star" ? 120 : 210 + Math.random() * 90,
          drag: 0.985,
          size: kind === "star" ? 4.5 + Math.random() * 4.5 : 5 + Math.random() * 6,
          color: palette[Math.floor(Math.random() * palette.length)],
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 6.5,
          spinPhase: Math.random() * Math.PI * 2,
          spinSpeed: 3 + Math.random() * 5,
          swayPhase: Math.random() * Math.PI * 2,
          swayAmp: 18 + Math.random() * 26,
          life: 0,
          maxLife: 2.8 + Math.random() * 1.9,
        });
      }
    }

    start() {
      if (this.running) return;
      this.running = true;
      this.lastTime = performance.now();
      const loop = (now) => {
        if (!this.running) return;
        const dt = Math.min((now - this.lastTime) / 1000, 0.05);
        this.lastTime = now;
        this.updateAndDraw(dt, now / 1000);
        window.requestAnimationFrame(loop);
      };
      window.requestAnimationFrame(loop);
    }

    updateAndDraw(dt, timeSec) {
      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.width, this.height);

      // 1. 柔和飄浮暖光微塵
      for (let i = 0; i < this.motes.length; i++) {
        const m = this.motes[i];
        m.x += (m.vx + Math.sin(timeSec * 0.7 + m.phase) * 6) * dt;
        m.y += m.vy * dt;

        if (m.y < -16) {
          this.motes[i] = this.createMote(false);
          continue;
        }
        if (m.x < -16) m.x = this.width + 12;
        if (m.x > this.width + 16) m.x = -12;

        const alpha = m.baseAlpha * (0.55 + 0.45 * Math.sin(timeSec * 1.4 + m.phase));
        const grad = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r * 2.4);
        grad.addColorStop(0, `rgba(255, 241, 206, ${alpha})`);
        grad.addColorStop(0.5, `rgba(222, 184, 118, ${alpha * 0.55})`);
        grad.addColorStop(1, "rgba(222, 184, 118, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r * 2.4, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. 慶祝撒花與星光
      for (let i = this.bursts.length - 1; i >= 0; i--) {
        const p = this.bursts[i];
        p.life += dt;
        if (p.life >= p.maxLife || p.y > this.height + 40) {
          this.bursts.splice(i, 1);
          continue;
        }

        p.vx *= Math.pow(p.drag, dt * 60);
        p.vy = p.vy * Math.pow(p.drag, dt * 60) + p.gravity * dt;
        p.x += (p.vx + Math.sin(p.life * 3.2 + p.swayPhase) * p.swayAmp) * dt;
        p.y += p.vy * dt;
        p.rotation += p.vRot * dt;
        p.spinPhase += p.spinSpeed * dt;

        const fadeRatio = p.life > p.maxLife * 0.65
          ? 1 - (p.life - p.maxLife * 0.65) / (p.maxLife * 0.35)
          : Math.min(1, p.life / 0.14);

        ctx.save();
        ctx.globalAlpha = Math.max(0, fadeRatio * 0.92);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);

        if (p.kind === "leaf") {
          // 翻轉燙金紙片
          ctx.scale(Math.cos(p.spinPhase), 1);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size * 0.55, -p.size * 0.34, p.size * 1.1, p.size * 0.68);
        } else if (p.kind === "petal") {
          // 柔和花瓣
          ctx.scale(0.6 + 0.4 * Math.abs(Math.cos(p.spinPhase)), 1);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size * 0.62, p.size * 0.34, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // 四角星芒閃光
          const twinkle = 0.55 + 0.45 * Math.sin(p.spinPhase * 2);
          ctx.scale(twinkle, twinkle);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          const s = p.size;
          ctx.moveTo(0, -s);
          ctx.quadraticCurveTo(0, 0, s, 0);
          ctx.quadraticCurveTo(0, 0, 0, s);
          ctx.quadraticCurveTo(0, 0, -s, 0);
          ctx.quadraticCurveTo(0, 0, 0, -s);
          ctx.fill();
        }

        ctx.restore();
      }
    }
  }

  const particles = new ParticleEngine(fxCanvas);

  // ===================================================================
  //  4. 信封展開與收回動畫編排
  // ===================================================================
  function setEnvelopeVars(
    { flapAngle, letterLift, letterScale, sealLift, sealScale, sealOpacity },
    syncFlapLayer = true
  ) {
    if (flapAngle !== undefined) {
      envelopeInteractive.style.setProperty("--flap-angle", `${flapAngle}deg`);
      if (syncFlapLayer) {
        envelopeFlapWrap.dataset.flapBehind = flapAngle >= 88 ? "true" : "false";
      }
    }
    if (letterLift !== undefined) {
      envelopeInteractive.style.setProperty("--letter-lift", `${letterLift}%`);
    }
    if (letterScale !== undefined) {
      envelopeInteractive.style.setProperty("--letter-scale", String(letterScale));
    }
    if (sealLift !== undefined) {
      envelopeInteractive.style.setProperty("--seal-lift", `${sealLift}px`);
    }
    if (sealScale !== undefined) {
      envelopeInteractive.style.setProperty("--seal-scale", String(sealScale));
    }
    if (sealOpacity !== undefined) {
      envelopeInteractive.style.setProperty("--seal-opacity", String(sealOpacity));
    }
  }

  function resetEnvelopeVisuals() {
    envelopeInteractive.classList.remove("is-dragging");
    swipeHint.classList.remove("is-dragging");
    dragProgressFill.style.width = "0%";
    envelopeInteractive.style.setProperty("--tilt-x", "0deg");
    envelopeInteractive.style.setProperty("--tilt-y", "0deg");
    setEnvelopeVars({
      flapAngle: 0,
      letterLift: 0,
      letterScale: 0.98,
      sealLift: 0,
      sealScale: 1,
      sealOpacity: 1,
    });
  }

  function openEnvelope() {
    if (state !== "closed") return;
    clearAllTimers();
    state = "opening";
    stage.dataset.state = "opening";

    const alreadyPastMidpoint = drag.progress * 168 >= 88;
    envelopeInteractive.classList.remove("is-dragging");
    swipeHint.classList.remove("is-dragging");
    dragProgressFill.style.width = "100%";
    envelopeInteractive.style.setProperty("--tilt-x", "0deg");
    envelopeInteractive.style.setProperty("--tilt-y", "0deg");

    // 階段 1：火漆封蠟輕輕開啟、摺蓋向上掀開（保留在口袋前方直到轉過 90 度）
    sound.playWaxPop();
    setEnvelopeVars(
      {
        sealLift: -24,
        sealScale: 1.12,
        sealOpacity: 0,
        flapAngle: 180,
      },
      alreadyPastMidpoint
    );

    // 摺蓋旋轉過 90 度時切換層級到信紙後方
    schedule(() => {
      envelopeFlapWrap.dataset.flapBehind = "true";
    }, alreadyPastMidpoint ? 0 : 175);

    // 階段 2：摺蓋掀開到位後，信紙從信封口袋滑出並綻放慶祝星光
    schedule(() => {
      envelopeFlapWrap.dataset.flapBehind = "true";
      setEnvelopeVars({
        letterLift: -54,
        letterScale: 1.03,
      });

      sound.playOpenChime();

      const rect = envelopeInteractive.getBoundingClientRect();
      particles.burstFrom(rect.left + rect.width / 2, rect.top + rect.height * 0.32);
    }, 250);

    // 階段 3：柔和展開成完整可閱讀的慰勞信卡片
    schedule(() => {
      state = "open";
      stage.dataset.state = "open";
      cardScrollArea.scrollTop = 0;
      letterOverlay.setAttribute("aria-hidden", "false");
    }, 700);
  }

  function closeEnvelope() {
    if (state !== "open") return;
    clearAllTimers();
    state = "closing";
    sound.playCloseFold();

    // 階段 1：收起大卡片，回到信紙半抽出的信封畫面
    stage.dataset.state = "opening";
    letterOverlay.setAttribute("aria-hidden", "true");

    // 階段 2：信紙平順滑回信封口袋中
    schedule(() => {
      setEnvelopeVars({
        letterLift: 0,
        letterScale: 0.98,
      });
    }, 210);

    // 階段 3：摺蓋蓋回並恢復火漆印章
    schedule(() => {
      envelopeInteractive.style.setProperty("--flap-angle", "0deg");
    }, 520);

    schedule(() => {
      envelopeFlapWrap.dataset.flapBehind = "false";
    }, 680);

    schedule(() => {
      setEnvelopeVars({
        sealLift: 0,
        sealScale: 1,
        sealOpacity: 1,
      });
      dragProgressFill.style.width = "0%";
      state = "closed";
      stage.dataset.state = "closed";
    }, 840);
  }

  // ===================================================================
  //  5. 手勢引擎：點擊 + 向上滑動即時回饋 + 桌機微 3D 傾斜
  // ===================================================================
  let drag = {
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    startTime: 0,
    lastY: 0,
    lastTime: 0,
    vy: 0, // 向上滑動速度 (px/ms)
    progress: 0,
    moved: false,
  };

  const DRAG_DISTANCE = 135; // 完整拉開所需向上距離 (px)
  const OPEN_THRESHOLD = 0.42; // 放開即自動打開的進度門檻

  envelopeInteractive.addEventListener("pointerdown", (e) => {
    if (state !== "closed") return;
    if (e.button !== undefined && e.button !== 0) return;

    drag.active = true;
    drag.pointerId = e.pointerId;
    drag.startX = e.clientX;
    drag.startY = e.clientY;
    drag.lastY = e.clientY;
    drag.startTime = performance.now();
    drag.lastTime = drag.startTime;
    drag.vy = 0;
    drag.progress = 0;
    drag.moved = false;

    envelopeInteractive.setPointerCapture(e.pointerId);
    envelopeInteractive.classList.add("is-dragging");
    swipeHint.classList.add("is-dragging");
  });

  envelopeInteractive.addEventListener("pointermove", (e) => {
    if (state !== "closed") return;

    // 桌機滑鼠未拖曳時的細緻 3D 光影微傾斜
    if (!drag.active) {
      if (e.pointerType === "mouse") {
        const rect = envelopeInteractive.getBoundingClientRect();
        const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
        const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
        envelopeInteractive.style.setProperty("--tilt-y", `${(nx * 5).toFixed(2)}deg`);
        envelopeInteractive.style.setProperty("--tilt-x", `${(-ny * 4.2).toFixed(2)}deg`);
      }
      return;
    }

    if (e.pointerId !== drag.pointerId) return;

    const now = performance.now();
    const dx = e.clientX - drag.startX;
    const dy = drag.startY - e.clientY; // 正值代表向上拖曳

    if (Math.hypot(dx, dy) > 8) {
      drag.moved = true;
    }

    const dt = Math.max(now - drag.lastTime, 1);
    drag.vy = (drag.lastY - e.clientY) / dt;
    drag.lastY = e.clientY;
    drag.lastTime = now;

    // 計算即時拖曳進度 (0 ~ 1)
    const progress = Math.max(0, Math.min(1, dy / DRAG_DISTANCE));
    drag.progress = progress;

    // 同步連動火漆、信封摺蓋角度與微微露出的信紙
    const flapAngle = progress * 168;
    const letterPeek = progress > 0.34 ? -((progress - 0.34) / 0.66) * 28 : 0;

    setEnvelopeVars({
      flapAngle,
      letterLift: letterPeek,
      letterScale: 0.98 + progress * 0.02,
      sealLift: -progress * 20,
      sealScale: 1 + progress * 0.1,
      sealOpacity: Math.max(0, 1 - progress * 1.35),
    });

    dragProgressFill.style.width = `${Math.round(progress * 100)}%`;
  });

  function finishDrag(e) {
    if (!drag.active || e.pointerId !== drag.pointerId) return;
    drag.active = false;

    if (envelopeInteractive.hasPointerCapture(e.pointerId)) {
      envelopeInteractive.releasePointerCapture(e.pointerId);
    }

    const elapsed = performance.now() - drag.startTime;
    const dx = e.clientX - drag.startX;
    const dy = drag.startY - e.clientY;
    const dist = Math.hypot(dx, dy);

    const isTap = dist < 12 && elapsed < 500;
    const isUpwardFlick = drag.vy > 0.42 && dy > 22;

    if (isTap || drag.progress >= OPEN_THRESHOLD || isUpwardFlick) {
      openEnvelope();
    } else {
      resetEnvelopeVisuals();
    }
  }

  envelopeInteractive.addEventListener("pointerup", finishDrag);
  envelopeInteractive.addEventListener("pointercancel", (e) => {
    if (!drag.active || e.pointerId !== drag.pointerId) return;
    drag.active = false;
    resetEnvelopeVisuals();
  });

  envelopeInteractive.addEventListener("pointerleave", () => {
    if (!drag.active && state === "closed") {
      envelopeInteractive.style.setProperty("--tilt-x", "0deg");
      envelopeInteractive.style.setProperty("--tilt-y", "0deg");
    }
  });

  // 鍵盤無障礙操作
  envelopeInteractive.addEventListener("keydown", (e) => {
    if (state === "closed" && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      openEnvelope();
    }
  });

  // 收起信封重播按鈕與 Esc 鍵支援
  closeEnvelopeBtn.addEventListener("click", closeEnvelope);
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && state === "open") {
      closeEnvelope();
    }
  });

  // ── 初始化 ────────────────────────────────────────────────────
  hydrateContent();
  resetEnvelopeVisuals();
})();
