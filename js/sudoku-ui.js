// Sudoku UI Controller
import { SUDOKU_MODES, generateSudoku, getConflicts, getDailySpec, isSolved } from './sudoku-engine.js';
import { feedback, formatTime, loadJSON, saveJSON, showToast } from './utils.js';

const SAVE_KEY = 'grid_sudoku_save_v1';

export class SudokuUI {
  constructor({ onWin, onShowRules }) {
    this.onWin = onWin;
    this.onShowRules = onShowRules;
    this.game = null;
    this.selected = null; // [r, c]
    this.notesMode = false;
    this.paused = false;
    this.timerId = null;

    this.elTitle = document.getElementById('sudoku-title');
    this.elSubtitle = document.getElementById('sudoku-subtitle');
    this.elMistakes = document.getElementById('sudoku-mistakes');
    this.elTimer = document.getElementById('sudoku-timer');
    this.elGrid = document.getElementById('sudoku-grid');
    this.elOverlay = document.getElementById('sudoku-overlay');
    this.elNumpad = document.getElementById('sudoku-numpad');
    this.elHintBar = document.getElementById('sudoku-hint-bar');
    this.elProgressLabel = document.getElementById('sudoku-progress-label');
    this.elProgressFill = document.getElementById('sudoku-progress-fill');
    this.elPauseVeil = document.getElementById('sudoku-pause-veil');
    this.elLoading = document.getElementById('sudoku-loading');

    this.cellEls = [];
    this.lastPlacedKey = null;
    this.lastErrorKey = null;

    this.btnNotes = document.getElementById('sdk-notes');
    this.btnHint = document.getElementById('sdk-hint');
    this.btnUndo = document.getElementById('sdk-undo');

    this.bindEvents();
  }

  bindEvents() {
    document.getElementById('sdk-undo').addEventListener('click', () => this.undo());
    document.getElementById('sdk-erase').addEventListener('click', () => this.erase());
    this.btnNotes.addEventListener('click', () => this.toggleNotes());
    this.btnHint.addEventListener('click', () => this.useHint());
    document.getElementById('sdk-pause').addEventListener('click', () => this.togglePause());
    document.getElementById('sudoku-resume-btn').addEventListener('click', () => this.togglePause(false));
    document.getElementById('sdk-new').addEventListener('click', () => {
      if (!this.game) return;
      this.startNew(this.game.mode, this.game.difficulty);
    });
    document.getElementById('sdk-rules').addEventListener('click', () => {
      if (!this.game) return;
      const spec = SUDOKU_MODES[this.game.mode];
      this.onShowRules(spec.label, `<p>${spec.desc}</p><p>Tap <strong>NOTES</strong> to toggle pencil candidates. Auto-clear removes matching notes in the same row, column, and box when you place a digit.</p>`);
    });

    // Keyboard support for desktop testing & Bluetooth keyboards
    document.addEventListener('keydown', (e) => {
      const view = document.getElementById('view-sudoku');
      if (!view || !view.classList.contains('active') || !this.game || this.paused) return;
      if (e.key >= '1' && e.key <= String(this.game.size)) {
        this.inputDigit(Number(e.key));
      } else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
        this.erase();
      } else if (e.key.toLowerCase() === 'n') {
        this.toggleNotes();
      } else if (e.key.toLowerCase() === 'z' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        this.undo();
      } else if (this.selected) {
        let [r, c] = this.selected;
        const max = this.game.size - 1;
        if (e.key === 'ArrowUp') r = Math.max(0, r - 1);
        else if (e.key === 'ArrowDown') r = Math.min(max, r + 1);
        else if (e.key === 'ArrowLeft') c = Math.max(0, c - 1);
        else if (e.key === 'ArrowRight') c = Math.min(max, c + 1);
        else return;
        e.preventDefault();
        this.selected = [r, c];
        this.renderBoard();
      }
    });
  }

  startNew(modeId, difficulty = 'easy', options = {}) {
    this.stopTimer();
    this.paused = false;
    this.notesMode = false;
    this.elPauseVeil.classList.add('hidden');
    this.elLoading.classList.remove('hidden');

    // Yield one frame so the generating indicator renders immediately on phones
    requestAnimationFrame(() => {
      setTimeout(() => {
        this.game = generateSudoku(modeId, difficulty, options);
        this.selected = this.findFirstEmpty();
        this.save();
        this.elLoading.classList.add('hidden');
        this.renderAll();
        this.startTimer();
      }, 20);
    });
  }

  startDaily() {
    const daily = getDailySpec();
    const saved = loadJSON(SAVE_KEY, null);
    if (saved && saved.dailyDate === daily.dateStr && !saved.completed) {
      this.game = saved;
      this.selected = this.findFirstEmpty();
      this.paused = false;
      this.elPauseVeil.classList.add('hidden');
      this.renderAll();
      this.startTimer();
      showToast('RESUMED DAILY');
      return;
    }
    this.startNew(daily.mode, daily.difficulty, { seed: daily.seed, dailyDate: daily.dateStr });
  }

  resumeIfMatches(modeId, difficulty) {
    const saved = loadJSON(SAVE_KEY, null);
    if (saved && saved.mode === modeId && saved.difficulty === difficulty && !saved.completed && !saved.dailyDate) {
      this.game = saved;
      this.selected = this.findFirstEmpty();
      this.paused = false;
      this.elPauseVeil.classList.add('hidden');
      this.renderAll();
      this.startTimer();
      return true;
    }
    this.startNew(modeId, difficulty);
    return false;
  }

  findFirstEmpty() {
    if (!this.game) return null;
    for (let r = 0; r < this.game.size; r++) {
      for (let c = 0; c < this.game.size; c++) {
        if (this.game.board[r][c] === 0) return [r, c];
      }
    }
    return [0, 0];
  }

  save() {
    if (this.game) saveJSON(SAVE_KEY, this.game);
  }

  startTimer() {
    this.stopTimer();
    this.timerId = setInterval(() => {
      if (!this.game || this.paused || this.game.completed) return;
      this.game.elapsed++;
      this.elTimer.textContent = formatTime(this.game.elapsed);
      if (this.game.elapsed % 5 === 0) this.save();
    }, 1000);
  }

  stopTimer() {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  pause() {
    this.paused = true;
    this.elPauseVeil.classList.remove('hidden');
    this.save();
  }

  togglePause(force) {
    if (!this.game || this.game.completed) return;
    this.paused = typeof force === 'boolean' ? force : !this.paused;
    this.elPauseVeil.classList.toggle('hidden', !this.paused);
    feedback.tick('tap');
  }

  toggleNotes() {
    this.notesMode = !this.notesMode;
    this.btnNotes.setAttribute('aria-pressed', String(this.notesMode));
    feedback.tick('tap');
    showToast(this.notesMode ? 'NOTES ON' : 'NOTES OFF');
  }

  pushHistory() {
    this.game.history.push({
      board: this.game.board.map((r) => r.slice()),
      notes: this.game.notes.map((r) => r.map((n) => n.slice()))
    });
    if (this.game.history.length > 40) this.game.history.shift();
  }

  undo() {
    if (!this.game || this.paused || this.game.completed) return;
    const prev = this.game.history.pop();
    if (!prev) return;
    this.game.board = prev.board;
    this.game.notes = prev.notes;
    feedback.tick('tap');
    this.save();
    this.renderBoard();
    this.renderNumpad();
    this.updateMeta();
  }

  erase() {
    if (!this.game || this.paused || this.game.completed || !this.selected) return;
    const [r, c] = this.selected;
    if (this.game.givens[r][c] !== 0) return;
    if (this.game.board[r][c] === 0 && this.game.notes[r][c].length === 0) return;
    this.pushHistory();
    this.game.board[r][c] = 0;
    this.game.notes[r][c] = [];
    feedback.tick('tap');
    this.save();
    this.renderBoard();
    this.renderNumpad();
    this.updateMeta();
  }

  useHint() {
    if (!this.game || this.paused || this.game.completed) return;
    if (this.game.hintsLeft <= 0) {
      showToast('NO HINTS LEFT');
      return;
    }
    let target = this.selected;
    if (!target || this.game.givens[target[0]][target[1]] !== 0 || this.game.board[target[0]][target[1]] === this.game.solution[target[0]][target[1]]) {
      target = null;
      for (let r = 0; r < this.game.size && !target; r++) {
        for (let c = 0; c < this.game.size; c++) {
          if (this.game.board[r][c] !== this.game.solution[r][c]) {
            target = [r, c];
            break;
          }
        }
      }
    }
    if (!target) return;
    this.pushHistory();
    const [r, c] = target;
    const val = this.game.solution[r][c];
    this.game.board[r][c] = val;
    this.game.notes[r][c] = [];
    this.game.hintsLeft--;
    this.selected = [r, c];
    this.clearPeerNotes(r, c, val);
    feedback.tick('merge');
    this.save();
    this.renderBoard();
    this.renderNumpad();
    this.updateMeta();
    this.checkWin();
  }

  clearPeerNotes(r, c, val) {
    const { size, boxR, boxC, notes } = this.game;
    for (let i = 0; i < size; i++) {
      notes[r][i] = notes[r][i].filter((n) => n !== val);
      notes[i][c] = notes[i][c].filter((n) => n !== val);
    }
    const br = Math.floor(r / boxR) * boxR;
    const bc = Math.floor(c / boxC) * boxC;
    for (let dr = 0; dr < boxR; dr++) {
      for (let dc = 0; dc < boxC; dc++) {
        notes[br + dr][bc + dc] = notes[br + dr][bc + dc].filter((n) => n !== val);
      }
    }
  }

  inputDigit(val) {
    if (!this.game || this.paused || this.game.completed || !this.selected) return;
    const [r, c] = this.selected;
    if (this.game.givens[r][c] !== 0) return;

    if (this.notesMode) {
      if (this.game.board[r][c] !== 0) return;
      this.pushHistory();
      const arr = this.game.notes[r][c];
      const idx = arr.indexOf(val);
      if (idx >= 0) arr.splice(idx, 1);
      else arr.push(val);
      arr.sort((a, b) => a - b);
      feedback.tick('tap');
      this.save();
      this.renderBoard();
      this.updateMeta();
      return;
    }

    if (this.game.board[r][c] === val) return;
    this.pushHistory();
    this.game.board[r][c] = val;
    this.game.notes[r][c] = [];

    if (val !== this.game.solution[r][c]) {
      this.game.mistakes++;
      this.lastErrorKey = `${r},${c}`;
      this.lastPlacedKey = `${r},${c}`;
      feedback.tick('error');
      if (this.game.mistakes >= this.game.maxMistakes) {
        this.save();
        this.renderBoard();
        this.updateMeta();
        showToast('3 MISTAKES — KEEP GOING OR RESTART');
        return;
      }
    } else {
      this.lastErrorKey = null;
      this.lastPlacedKey = `${r},${c}`;
      this.clearPeerNotes(r, c, val);
      feedback.tick('tap');
    }

    this.save();
    this.renderBoard();
    this.renderNumpad();
    this.updateMeta();
    this.checkWin();
  }

  checkWin() {
    if (!isSolved(this.game)) return;
    this.game.completed = true;
    this.stopTimer();
    this.save();
    feedback.tick('win');
    this.onWin({
      mode: this.game.mode,
      difficulty: this.game.difficulty,
      dailyDate: this.game.dailyDate,
      elapsed: this.game.elapsed,
      mistakes: this.game.mistakes
    });
  }

  renderAll() {
    this.buildBoardDOM();
    this.updateMeta();
    this.renderBoard();
    this.renderOverlay();
    this.renderNumpad();
  }

  updateMeta() {
    if (!this.game) return;
    const spec = SUDOKU_MODES[this.game.mode];
    this.elTitle.textContent = this.game.dailyDate ? `DAILY // ${spec.label}` : spec.label;
    this.elSubtitle.textContent = this.game.dailyDate
      ? `${this.game.dailyDate} · ${this.game.difficulty.toUpperCase()}`
      : this.game.difficulty.toUpperCase();
    this.elMistakes.textContent = `${this.game.mistakes}/${this.game.maxMistakes}`;
    this.elTimer.textContent = formatTime(this.game.elapsed);
    this.btnHint.textContent = `HINT(${this.game.hintsLeft})`;
    this.btnUndo.disabled = this.game.history.length === 0;
    this.btnNotes.setAttribute('aria-pressed', String(this.notesMode));

    // Live completion progress bar
    const total = this.game.size * this.game.size;
    let filled = 0;
    for (let r = 0; r < this.game.size; r++) {
      for (let c = 0; c < this.game.size; c++) {
        if (this.game.board[r][c] > 0) filled++;
      }
    }
    const pct = Math.round((filled / total) * 100);
    if (this.elProgressLabel) this.elProgressLabel.textContent = `${filled} / ${total} · ${pct}%`;
    if (this.elProgressFill) this.elProgressFill.style.width = `${pct}%`;

    if (this.selected && this.game.killer) {
      const [sr, sc] = this.selected;
      const cage = this.game.cages.find((cg) => cg.cells.some(([r, c]) => r === sr && c === sc));
      this.elHintBar.textContent = cage ? `CAGE SUM: ${cage.sum} (${cage.cells.length} CELLS)` : '';
    } else if (this.game.thermo) {
      this.elHintBar.textContent = 'BULB → TIP INCREASING';
    } else if (this.game.diagonal) {
      this.elHintBar.textContent = 'DIAGONALS: 1–9';
    } else {
      this.elHintBar.textContent = '';
    }
  }

  buildBoardDOM() {
    if (!this.game) return;
    const { size, boxR, boxC, diagonal, cages } = this.game;

    const anchorMap = new Map();
    if (cages && cages.length) {
      for (const cg of cages) {
        anchorMap.set(`${cg.anchor[0]},${cg.anchor[1]}`, cg.sum);
      }
    }

    this.elGrid.style.gridTemplateColumns = `repeat(${size}, 1fr)`;
    this.elGrid.style.gridTemplateRows = `repeat(${size}, 1fr)`;
    this.elGrid.innerHTML = '';
    this.cellEls = [];

    for (let r = 0; r < size; r++) {
      const rowEls = [];
      for (let c = 0; c < size; c++) {
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.className = 'sdk-cell';
        cell.setAttribute('role', 'gridcell');
        cell.setAttribute('aria-label', `Row ${r + 1}, Column ${c + 1}`);

        if ((c + 1) % boxC === 0 && c < size - 1) cell.classList.add('box-right');
        if ((r + 1) % boxR === 0 && r < size - 1) cell.classList.add('box-bottom');
        if (c === size - 1) cell.classList.add('edge-right');
        if (r === size - 1) cell.classList.add('edge-bottom');
        if (diagonal && (r === c || r + c === size - 1)) cell.classList.add('diag');

        const sumLabel = anchorMap.get(`${r},${c}`);
        if (sumLabel !== undefined) {
          const badge = document.createElement('span');
          badge.className = 'sdk-cage-sum';
          badge.textContent = String(sumLabel);
          cell.appendChild(badge);
        }

        const valSpan = document.createElement('span');
        valSpan.className = 'sdk-val';
        cell.appendChild(valSpan);

        const notesWrap = document.createElement('div');
        notesWrap.className = `sdk-notes size-${size}`;
        const noteSpans = [];
        for (let d = 1; d <= size; d++) {
          const s = document.createElement('span');
          notesWrap.appendChild(s);
          noteSpans.push(s);
        }
        cell.appendChild(notesWrap);

        cell.addEventListener('click', () => {
          this.selected = [r, c];
          this.lastPlacedKey = null;
          this.lastErrorKey = null;
          feedback.tick('tap');
          this.renderBoard();
          this.updateMeta();
        });

        this.elGrid.appendChild(cell);
        rowEls.push({ cell, valSpan, notesWrap, noteSpans });
      }
      this.cellEls.push(rowEls);
    }
  }

  renderBoard() {
    if (!this.game) return;
    if (this.cellEls.length !== this.game.size) this.buildBoardDOM();

    const { size, boxR, boxC, diagonal, board, givens, notes } = this.game;
    const conflicts = getConflicts(this.game);
    const [sr, sc] = this.selected || [-1, -1];
    const selectedVal = sr >= 0 ? board[sr][sc] : 0;

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const { cell, valSpan, notesWrap, noteSpans } = this.cellEls[r][c];
        const k = `${r},${c}`;
        const val = board[r][c];
        const isSel = r === sr && c === sc;
        const isPeer =
          sr >= 0 &&
          (r === sr ||
            c === sc ||
            (Math.floor(r / boxR) === Math.floor(sr / boxR) &&
              Math.floor(c / boxC) === Math.floor(sc / boxC)) ||
            (diagonal &&
              ((r === c && sr === sc) || (r + c === size - 1 && sr + sc === size - 1))));

        cell.classList.toggle('peer', isPeer && !isSel);
        cell.classList.toggle('same-num', selectedVal > 0 && val === selectedVal && !isSel);
        cell.classList.toggle('selected', isSel);
        cell.classList.toggle('given', givens[r][c] !== 0);
        cell.classList.toggle('user-val', givens[r][c] === 0 && val !== 0);
        cell.classList.toggle('conflict', conflicts.has(k));

        // Trigger one-shot spring / shake animations smoothly
        cell.classList.remove('just-placed', 'just-error');
        if (k === this.lastPlacedKey || k === this.lastErrorKey) {
          void cell.offsetWidth;
          if (k === this.lastPlacedKey) cell.classList.add('just-placed');
          if (k === this.lastErrorKey) cell.classList.add('just-error');
        }

        if (val !== 0) {
          valSpan.textContent = String(val);
          notesWrap.classList.add('hidden');
        } else {
          valSpan.textContent = '';
          const cellNotes = notes[r][c];
          if (cellNotes.length > 0) {
            notesWrap.classList.remove('hidden');
            for (let d = 1; d <= size; d++) {
              noteSpans[d - 1].textContent = cellNotes.includes(d) ? String(d) : '';
            }
          } else {
            notesWrap.classList.add('hidden');
          }
        }
      }
    }

    this.lastPlacedKey = null;
    this.lastErrorKey = null;
  }

  renderOverlay() {
    if (!this.game) return;
    const { size, cages, thermos } = this.game;
    const svg = this.elOverlay;
    const unit = 100 / size;
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.innerHTML = '';

    const ns = 'http://www.w3.org/2000/svg';

    // Thermo paths (drawn behind text contrast via subtle translucent monochrome stroke)
    if (thermos && thermos.length) {
      for (const path of thermos) {
        const pts = path
          .map(([r, c]) => `${(c + 0.5) * unit},${(r + 0.5) * unit}`)
          .join(' ');
        const poly = document.createElementNS(ns, 'polyline');
        poly.setAttribute('points', pts);
        poly.setAttribute('fill', 'none');
        poly.setAttribute('stroke', 'currentColor');
        poly.setAttribute('stroke-width', String(unit * 0.24));
        poly.setAttribute('stroke-linecap', 'round');
        poly.setAttribute('stroke-linejoin', 'round');
        poly.setAttribute('opacity', '0.18');
        svg.appendChild(poly);

        const [br, bc] = path[0];
        const bulb = document.createElementNS(ns, 'circle');
        bulb.setAttribute('cx', String((bc + 0.5) * unit));
        bulb.setAttribute('cy', String((br + 0.5) * unit));
        bulb.setAttribute('r', String(unit * 0.34));
        bulb.setAttribute('fill', 'currentColor');
        bulb.setAttribute('opacity', '0.22');
        svg.appendChild(bulb);
      }
    }

    // Killer dashed cage borders
    if (cages && cages.length) {
      const inset = 0.85;
      for (const cg of cages) {
        const set = new Set(cg.cells.map(([r, c]) => `${r},${c}`));
        for (const [r, c] of cg.cells) {
          const x0 = c * unit + inset;
          const x1 = (c + 1) * unit - inset;
          const y0 = r * unit + inset;
          const y1 = (r + 1) * unit - inset;

          const edges = [
            [!set.has(`${r - 1},${c}`), x0, y0, x1, y0],
            [!set.has(`${r + 1},${c}`), x0, y1, x1, y1],
            [!set.has(`${r},${c - 1}`), x0, y0, x0, y1],
            [!set.has(`${r},${c + 1}`), x1, y0, x1, y1]
          ];
          for (const [draw, lx1, ly1, lx2, ly2] of edges) {
            if (!draw) continue;
            const line = document.createElementNS(ns, 'line');
            line.setAttribute('x1', String(lx1));
            line.setAttribute('y1', String(ly1));
            line.setAttribute('x2', String(lx2));
            line.setAttribute('y2', String(ly2));
            line.setAttribute('stroke', 'currentColor');
            line.setAttribute('stroke-width', '0.45');
            line.setAttribute('stroke-dasharray', '1.4 1.1');
            line.setAttribute('opacity', '0.68');
            svg.appendChild(line);
          }
        }
      }
    }
  }

  renderNumpad() {
    if (!this.game) return;
    const { size, board } = this.game;
    const counts = Array(size + 1).fill(0);
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (board[r][c] > 0) counts[board[r][c]]++;
      }
    }

    this.elNumpad.style.gridTemplateColumns = `repeat(${size <= 6 ? size : 9}, 1fr)`;
    this.elNumpad.innerHTML = '';

    for (let d = 1; d <= size; d++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'num-btn';
      const remaining = Math.max(0, size - counts[d]);
      if (remaining === 0) btn.classList.add('complete');
      btn.setAttribute('aria-label', `Place ${d}`);

      const digit = document.createElement('span');
      digit.className = 'num-digit';
      digit.textContent = String(d);

      const left = document.createElement('span');
      left.className = 'num-left';
      left.textContent = remaining === 0 ? '✓' : String(remaining);

      btn.appendChild(digit);
      btn.appendChild(left);
      btn.addEventListener('click', () => this.inputDigit(d));
      this.elNumpad.appendChild(btn);
    }
  }
}
