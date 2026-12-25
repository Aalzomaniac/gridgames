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

    // Pointer/Touch swipe gestures on the board frame
    const frame = document.getElementById('g2048-frame');
    let startX = 0;
    let startY = 0;
    let tracking = false;

    frame.addEventListener(
      'touchstart',
      (e) => {
        if (!e.touches.length) return;
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        tracking = true;
      },
      { passive: true }
    );

    frame.addEventListener(
      'touchmove',
      (e) => {
        if (tracking) e.preventDefault();
      },
      { passive: false }
    );

    frame.addEventListener(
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
    this.render();

    if (res.justWon && !this.state.keepPlaying) {
      feedback.tick('win');
      this.showVeil('GOAL REACHED', `SCORE: ${this.state.score}`, true);
    } else if (this.state.over) {
      this.stopTimer();
      feedback.tick('error');
      this.showVeil('NO MOVES LEFT', `SCORE: ${this.state.score}`, false);
    }
  }

  showVeil(title, sub, allowContinue) {
    this.elVeilTitle.textContent = title;
    this.elVeilSub.textContent = sub;
    this.btnContinue.classList.toggle('hidden', !allowContinue);
    this.elVeil.classList.remove('hidden');
  }

  getTier(val, ruleset) {
    if (val <= 0) return 0;
    if (ruleset === 'reverse') {
      if (val >= 1024) return 1;
      if (val >= 256) return 2;
      if (val >= 64) return 3;
      if (val >= 8) return 4;
      return 5;
    }
    if (ruleset === 'threes') {
      if (val <= 3) return 1;
      if (val <= 24) return 2;
      if (val <= 96) return 3;
      if (val <= 384) return 4;
      return 5;
    }
    if (ruleset === 'fib') {
      if (val <= 3) return 1;
      if (val <= 21) return 2;
      if (val <= 144) return 3;
      if (val <= 987) return 4;
      return 5;
    }
    if (val <= 8) return 1;
    if (val <= 32) return 2;
    if (val <= 128) return 3;
    if (val <= 512) return 4;
    return 5;
  }

  getFontSize(val, size) {
    const digits = String(val).length;
    const base = size === 3 ? 2.1 : size === 4 ? 1.65 : size === 5 ? 1.3 : 1.05;
    if (digits >= 5) return `${base * 0.6}rem`;
    if (digits === 4) return `${base * 0.72}rem`;
    if (digits === 3) return `${base * 0.85}rem`;
    return `${base}rem`;
  }

  render() {
    if (!this.state) return;
    const spec = G2048_MODES[this.state.mode];
    const { size, grid, score, moves, ruleset } = this.state;

    this.elTitle.textContent = spec.label;
    this.elSub.textContent = spec.sub;
    this.elScore.textContent = String(score);
    this.elBest.textContent = String(this.bests[this.state.mode] || 0);
    this.elGoal.textContent = spec.zen ? 'ENDLESS' : `GOAL: ${spec.goal}`;
    this.elMoves.textContent = `MOVES: ${moves}`;
    this.elTip.textContent = spec.desc;
    this.btnUndo.disabled = this.state.history.length === 0;

    if (this.state.timedSec > 0) {
      this.elTimer.classList.remove('hidden');
      this.elTimer.textContent = formatTime(this.state.timeLeft);
    } else {
      this.elTimer.classList.add('hidden');
    }

    this.elBoard.style.gridTemplateColumns = `repeat(${size}, 1fr)`;
    this.elBoard.style.gridTemplateRows = `repeat(${size}, 1fr)`;
    this.elBoard.innerHTML = '';

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const val = grid[r][c];
        const slot = document.createElement('div');
        slot.className = 'tile-slot';

        if (val === OBSTACLE) {
          slot.classList.add('obstacle');
          slot.setAttribute('aria-label', 'Locked wall');
        } else if (val > 0) {
          const tier = this.getTier(val, ruleset);
          slot.classList.add('filled', `tier-${tier}`);
          slot.style.fontSize = this.getFontSize(val, size);
          slot.textContent = String(val);

          const k = `${r},${c}`;
          if (k === this.lastNewKey) slot.classList.add('is-new');
          if (this.lastMerged.has(k)) slot.classList.add('is-merged');
        }

        this.elBoard.appendChild(slot);
      }
    }
  }
}
