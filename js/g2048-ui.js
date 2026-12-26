// 2048 UI Controller with smooth swipe detection & keyboard/dpad support
import { G2048_MODES, OBSTACLE, createG2048, moveG2048, undoG2048 } from './g2048-engine.js';
import { feedback, formatTime, loadJSON, saveJSON } from './utils.js';

const SAVE_PREFIX = 'grid_2048_save_';
const BEST_KEY = 'grid_2048_best_v1';

export class G2048UI {
  constructor({ onShowRules, onBestUpdate }) {
    this.onShowRules = onShowRules;
    this.onBestUpdate = onBestUpdate;
    this.state = null;
    this.bests = loadJSON(BEST_KEY, {});
    this.timerId = null;
    this.lastNewKey = null;
    this.lastMerged = new Set();

    this.elTitle = document.getElementById('g2048-title');
    this.elSub = document.getElementById('g2048-subtitle');
    this.elScore = document.getElementById('g2048-score');
    this.elBest = document.getElementById('g2048-best');
    this.elGoal = document.getElementById('g2048-goal-badge');
    this.elTimer = document.getElementById('g2048-timer-badge');
    this.elMoves = document.getElementById('g2048-moves-badge');
    this.elBoard = document.getElementById('g2048-board');
    this.elVeil = document.getElementById('g2048-veil');
    this.elVeilTitle = document.getElementById('g2048-veil-title');
    this.elVeilSub = document.getElementById('g2048-veil-sub');
    this.btnContinue = document.getElementById('g2048-continue-btn');
    this.btnUndo = document.getElementById('g2048-undo');
    this.elTip = document.getElementById('g2048-rule-tip');

    this.bindEvents();
  }

  bindEvents() {
    this.btnUndo.addEventListener('click', () => {
      if (!this.state || !undoG2048(this.state)) return;
      feedback.tick('tap');
      this.elVeil.classList.add('hidden');
      this.lastNewKey = null;
      this.lastMerged = new Set();
      this.save();
      this.render();
    });

    document.getElementById('g2048-new').addEventListener('click', () => {
      if (!this.state) return;
      this.startNew(this.state.mode);
    });

    document.getElementById('g2048-retry-btn').addEventListener('click', () => {
      if (!this.state) return;
      this.startNew(this.state.mode);
    });

    this.btnContinue.addEventListener('click', () => {
      if (!this.state) return;
      this.state.keepPlaying = true;
      this.elVeil.classList.add('hidden');
      this.save();
    });

    document.getElementById('g2048-rules').addEventListener('click', () => {
      if (!this.state) return;
      const spec = G2048_MODES[this.state.mode];
      this.onShowRules(spec.label, `<p>${spec.desc}</p><p>Swipe directly on the grid, tap the D-pad arrows, or use keyboard arrow/WASD keys.</p>`);
    });

    // D-pad buttons
    document.querySelectorAll('.dpad-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.performMove(btn.dataset.dir);
      });
    });

    // Full-screen touch swipe gestures anywhere on the 2048 view
    const swipeSurface = document.getElementById('view-2048');
    let startX = 0;
    let startY = 0;
    let tracking = false;

    swipeSurface.addEventListener(
      'touchstart',
      (e) => {
        if (!e.touches.length) return;
        if (e.target.closest('button')) return;
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        tracking = true;
      },
      { passive: true }
    );

    swipeSurface.addEventListener(
      'touchmove',
      (e) => {
        if (tracking) e.preventDefault();
      },
      { passive: false }
    );

    swipeSurface.addEventListener(
      'touchend',
      (e) => {
        if (!tracking || !e.changedTouches.length) return;
        tracking = false;
        const dx = e.changedTouches[0].clientX - startX;
        const dy = e.changedTouches[0].clientY - startY;
        const absX = Math.abs(dx);
        const absY = Math.abs(dy);
        if (Math.max(absX, absY) < 22) return;
        if (absX > absY) this.performMove(dx > 0 ? 'right' : 'left');
        else this.performMove(dy > 0 ? 'down' : 'up');
      },
      { passive: true }
    );

    // Keyboard support
    document.addEventListener('keydown', (e) => {
      const view = document.getElementById('view-2048');
      if (!view || !view.classList.contains('active') || !this.state) return;
      const map = {
        ArrowUp: 'up', w: 'up', W: 'up',
        ArrowDown: 'down', s: 'down', S: 'down',
        ArrowLeft: 'left', a: 'left', A: 'left',
        ArrowRight: 'right', d: 'right', D: 'right'
      };
      if (map[e.key]) {
        e.preventDefault();
        this.performMove(map[e.key]);
      }
    });
  }

  openMode(modeId) {
    const saved = loadJSON(`${SAVE_PREFIX}${modeId}`, null);
    if (saved && !saved.over && (saved.timedSec === 0 || saved.timeLeft > 0)) {
      this.state = saved;
      this.lastNewKey = null;
      this.lastMerged = new Set();
      this.elVeil.classList.add('hidden');
      this.render();
      this.startTimerIfNeeded();
      return;
    }
    this.startNew(modeId);
  }

  startNew(modeId) {
    this.stopTimer();
    this.state = createG2048(modeId);
    this.lastNewKey = null;
    this.lastMerged = new Set();
    this.elVeil.classList.add('hidden');
    this.save();
    this.render();
    this.startTimerIfNeeded();
  }

  startTimerIfNeeded() {
    this.stopTimer();
    if (!this.state || !this.state.timedSec || this.state.over) return;
    this.timerId = setInterval(() => {
      if (!this.state || this.state.over) {
        this.stopTimer();
        return;
      }
      this.state.timeLeft = Math.max(0, this.state.timeLeft - 1);
      this.elTimer.textContent = formatTime(this.state.timeLeft);
      if (this.state.timeLeft === 0) {
        this.state.over = true;
        this.stopTimer();
        feedback.tick('error');
        this.save();
        this.showVeil("TIME'S UP", `FINAL SCORE: ${this.state.score}`, false);
      }
    }, 1000);
  }

  stopTimer() {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  save() {
    if (!this.state) return;
    saveJSON(`${SAVE_PREFIX}${this.state.mode}`, this.state);
  }

  performMove(dir) {
    if (!this.state || this.state.over) return;
    if (!this.elVeil.classList.contains('hidden')) return;

    const res = moveG2048(this.state, dir);
    if (!res.moved) return;

    this.lastNewKey = res.newKey;
    this.lastMerged = res.mergedKeys;

    const prevBest = this.bests[this.state.mode] || 0;
    if (this.state.score > prevBest) {
      this.bests[this.state.mode] = this.state.score;
      saveJSON(BEST_KEY, this.bests);
      if (this.onBestUpdate) this.onBestUpdate(this.state.mode, this.state.score);
    }

    feedback.tick(res.mergedKeys.size > 0 ? 'merge' : 'tap');
    this.save();
    this.animateAndRender(res.animations, res.mergedKeys, res.newKey);

    if (res.justWon && !this.state.keepPlaying) {
      feedback.tick('win');
      setTimeout(() => this.showVeil('GOAL REACHED', `SCORE: ${this.state.score}`, true), 260);
    } else if (this.state.over) {
      this.stopTimer();
      feedback.tick('error');
      setTimeout(() => this.showVeil('NO MOVES LEFT', `SCORE: ${this.state.score}`, false), 260);
    }
  }

  showVeil(title, sub, allowContinue) {
    this.elVeilTitle.textContent = title;
    this.elVeilSub.textContent = sub;
    this.btnContinue.classList.toggle('hidden', !allowContinue);
    this.elVeil.classList.remove('hidden');
  }

  getGradientIndex(val, ruleset) {
    if (val <= 0) return 0;
    if (ruleset === 'reverse') {
      const steps = [2048, 1024, 512, 256, 128, 64, 32, 16, 8, 4, 2];
      const idx = steps.indexOf(val);
      return idx >= 0 ? Math.min(11, idx) : 11;
    }
    if (ruleset === 'threes') {
      const steps = [1, 2, 3, 6, 12, 24, 48, 96, 192, 384, 768, 1536];
      const idx = steps.indexOf(val);
      return idx >= 0 ? idx : Math.min(11, Math.round(Math.log2(val)));
    }
    if (ruleset === 'fib') {
      const steps = [1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377, 610, 987, 1597, 2584];
      const idx = steps.indexOf(val);
      return idx >= 0 ? idx % 12 : 11;
    }
    // Standard powers of 2: 2 -> g-0, 4 -> g-1, ..., 2048 -> g-10, 4096+ -> g-11
    return Math.min(11, Math.max(0, Math.round(Math.log2(val)) - 1));
  }

  getFontSize(val, size) {
    const digits = String(val).length;
    const base = size === 3 ? 2.1 : size === 4 ? 1.6 : size === 5 ? 1.25 : 1.0;
    if (digits >= 5) return `${base * 0.58}rem`;
    if (digits === 4) return `${base * 0.72}rem`;
    if (digits === 3) return `${base * 0.85}rem`;
    return `${base}rem`;
  }

  getCellMetrics(size) {
    const layer = this.elBoard.querySelector('.g2048-tile-layer');
    const gap = 8;
    const rect = layer ? layer.getBoundingClientRect() : this.elBoard.getBoundingClientRect();
    const w = Math.max(100, rect.width);
    const cellSize = (w - gap * (size - 1)) / size;
    return { gap, cellSize };
  }

  ensureLayers() {
    if (!this.state) return;
    const { size, grid } = this.state;
    let bg = this.elBoard.querySelector('.g2048-bg-grid');
    let layer = this.elBoard.querySelector('.g2048-tile-layer');
    if (!bg || !layer || Number(this.elBoard.dataset.size) !== size) {
      this.elBoard.innerHTML = '';
      this.elBoard.dataset.size = String(size);

      bg = document.createElement('div');
      bg.className = 'g2048-bg-grid';
      bg.style.gridTemplateColumns = `repeat(${size}, 1fr)`;
      bg.style.gridTemplateRows = `repeat(${size}, 1fr)`;

      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          const slot = document.createElement('div');
          slot.className = 'tile-bg-slot';
          if (grid[r][c] === OBSTACLE) slot.classList.add('obstacle');
          bg.appendChild(slot);
        }
      }

      layer = document.createElement('div');
      layer.className = 'g2048-tile-layer';

      this.elBoard.appendChild(bg);
      this.elBoard.appendChild(layer);
    }
    return layer;
  }

  updateHeaderMeta() {
    const spec = G2048_MODES[this.state.mode];
    this.elTitle.textContent = this.state.mode === 'classic4' ? '2048' : spec.label;
    this.elSub.textContent = spec.sub;
    this.elScore.textContent = String(this.state.score);
    this.elBest.textContent = String(this.bests[this.state.mode] || 0);
    this.elGoal.textContent = spec.zen ? 'ENDLESS' : `GOAL: ${spec.goal}`;
    this.elMoves.textContent = `MOVES: ${this.state.moves}`;
    this.elTip.innerHTML = `<strong>HOW TO PLAY:</strong> ${spec.desc}`;
    this.btnUndo.disabled = this.state.history.length === 0;

    if (this.state.timedSec > 0) {
      this.elTimer.classList.remove('hidden');
      this.elTimer.textContent = formatTime(this.state.timeLeft);
    } else {
      this.elTimer.classList.add('hidden');
    }
  }

  makeTileEl(val, r, c, cellSize, gap, extraClass = '') {
    const el = document.createElement('div');
    const gIdx = this.getGradientIndex(val, this.state.ruleset);
    el.className = `tile-moving g-${gIdx} ${extraClass}`.trim();
    const tx = `${c * (cellSize + gap)}px`;
    const ty = `${r * (cellSize + gap)}px`;
    el.style.width = `${cellSize}px`;
    el.style.height = `${cellSize}px`;
    el.style.fontSize = this.getFontSize(val, this.state.size);
    el.style.setProperty('--tx', tx);
    el.style.setProperty('--ty', ty);
    el.style.transform = `translate3d(${tx}, ${ty}, 0)`;
    el.textContent = String(val);
    return el;
  }

  animateAndRender(animations, mergedKeys, newKey) {
    if (!this.state) return;
    this.updateHeaderMeta();
    const layer = this.ensureLayers();
    const { size } = this.state;
    const { gap, cellSize } = this.getCellMetrics(size);

    clearTimeout(this._animTimer);
    layer.innerHTML = '';

    // 1. Place all moving source tiles at their OLD coordinates
    const movers = animations.map((mv) => {
      const el = this.makeTileEl(
        mv.fromVal,
        mv.fromR,
        mv.fromC,
        cellSize,
        gap,
        mv.source ? 'is-merged-src' : ''
      );
      layer.appendChild(el);
      return { el, mv };
    });

    // 2. Next frame: slide every tile smoothly to its destination coordinate
    requestAnimationFrame(() => {
      movers.forEach(({ el, mv }) => {
        const tx = `${mv.toC * (cellSize + gap)}px`;
        const ty = `${mv.toR * (cellSize + gap)}px`;
        el.style.setProperty('--tx', tx);
        el.style.setProperty('--ty', ty);
        el.style.transform = `translate3d(${tx}, ${ty}, 0)`;
      });
    });

    // 3. After slide finishes, swap merged collisions into new gradient color + pop animation
    this._animTimer = setTimeout(() => {
      this.renderTiles(mergedKeys, newKey);
    }, 165);
  }

  renderTiles(mergedKeys = new Set(), newKey = null) {
    if (!this.state) return;
    const layer = this.ensureLayers();
    const { size, grid } = this.state;
    const { gap, cellSize } = this.getCellMetrics(size);
    layer.innerHTML = '';

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const val = grid[r][c];
        if (val <= 0) continue;
        const k = `${r},${c}`;
        const cls = mergedKeys.has(k) ? 'is-merged' : k === newKey ? 'is-new' : '';
        layer.appendChild(this.makeTileEl(val, r, c, cellSize, gap, cls));
      }
    }
  }

  render() {
    if (!this.state) return;
    this.updateHeaderMeta();
    this.ensureLayers();
    this.renderTiles(this.lastMerged, this.lastNewKey);
  }
}
