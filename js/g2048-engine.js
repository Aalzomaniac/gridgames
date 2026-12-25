// 2048 Engine: Classic 4x4, 3x3, 5x5, 6x6, Powers of 3 (Threes), Fibonacci, Reverse, Blocked, Timed & Zen

export const OBSTACLE = -1;

export const G2048_MODES = {
  classic4: {
    id: 'classic4',
    label: 'CLASSIC 2048',
    sub: '4×4 GRID',
    size: 4,
    ruleset: 'pow2',
    goal: 2048,
    obstacles: 0,
    timedSec: 0,
    zen: false,
    desc: 'Swipe to slide tiles. Equal numbers merge and double. Reach 2048.'
  },
  grid3: {
    id: 'grid3',
    label: 'TIGHT 3×3',
    sub: '3×3 GRID',
    size: 3,
    ruleset: 'pow2',
    goal: 256,
    obstacles: 0,
    timedSec: 0,
    zen: false,
    desc: 'Compact 3×3 board. Space disappears fast — reach 256.'
  },
  grid5: {
    id: 'grid5',
    label: 'WIDE 5×5',
    sub: '5×5 GRID',
    size: 5,
    ruleset: 'pow2',
    goal: 4096,
    obstacles: 0,
    timedSec: 0,
    zen: false,
    desc: 'Roomy 5×5 grid built for huge combo chains. Reach 4096.'
  },
  grid6: {
    id: 'grid6',
    label: 'MEGA 6×6',
    sub: '6×6 GRID',
    size: 6,
    ruleset: 'pow2',
    goal: 8192,
    obstacles: 0,
    timedSec: 0,
    zen: false,
    desc: 'Extended 6×6 board for marathon runs. Reach 8192.'
  },
  threes: {
    id: 'threes',
    label: 'POWERS OF 3',
    sub: 'THREES-STYLE',
    size: 4,
    ruleset: 'threes',
    goal: 768,
    obstacles: 0,
    timedSec: 0,
    zen: false,
    desc: 'Combine 1 + 2 to make 3. Then merge matching multiples: 3+3=6, 6+6=12, 12+12=24…'
  },
  fibonacci: {
    id: 'fibonacci',
    label: 'FIBONACCI',
    sub: 'ADJACENT SUM',
    size: 4,
    ruleset: 'fib',
    goal: 2584,
    obstacles: 0,
    timedSec: 0,
    zen: false,
    desc: 'Merge consecutive Fibonacci numbers: 1+1=2, 1+2=3, 2+3=5, 3+5=8, 5+8=13…'
  },
  reverse: {
    id: 'reverse',
    label: 'REVERSE 2048',
    sub: 'HALVE TO 2',
    size: 4,
    ruleset: 'reverse',
    goal: 2,
    obstacles: 0,
    timedSec: 0,
    zen: false,
    desc: 'Start high at 2048 & 1024. Merge matching tiles to divide them in half until you forge a 2.'
  },
  obstacle: {
    id: 'obstacle',
    label: 'BLOCKED 4×4',
    sub: 'LOCKED WALLS',
    size: 4,
    ruleset: 'pow2',
    goal: 1024,
    obstacles: 2,
    timedSec: 0,
    zen: false,
    desc: 'Two hatched wall tiles stay locked in place and split every lane. Reach 1024.'
  },
  timed: {
    id: 'timed',
    label: 'TIMED 2:00',
    sub: 'BLITZ RUN',
    size: 4,
    ruleset: 'pow2',
    goal: 2048,
    obstacles: 0,
    timedSec: 120,
    zen: false,
    desc: 'Score as high as possible before the 2-minute clock runs out.'
  },
  zen: {
    id: 'zen',
    label: 'ZEN ENDLESS',
    sub: 'NO LIMIT',
    size: 4,
    ruleset: 'pow2',
    goal: 0,
    obstacles: 0,
    timedSec: 0,
    zen: true,
    desc: 'Relaxed endless mode with generous undo history and no win interruption.'
  }
};

const FIB_SEQ = [1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377, 610, 987, 1597, 2584, 4181, 6765, 10946];
const FIB_MAP = new Map();
for (let i = 0; i < FIB_SEQ.length; i++) {
  if (!FIB_MAP.has(FIB_SEQ[i])) FIB_MAP.set(FIB_SEQ[i], i);
}

function canMerge(a, b, ruleset) {
  if (a <= 0 || b <= 0) return false;
  if (ruleset === 'pow2') return a === b;
  if (ruleset === 'reverse') return a === b && a > 2;
  if (ruleset === 'threes') {
    if ((a === 1 && b === 2) || (a === 2 && b === 1)) return true;
    return a >= 3 && a === b;
  }
  if (ruleset === 'fib') {
    if (a === 1 && b === 1) return true;
    const ia = FIB_MAP.get(a);
    const ib = FIB_MAP.get(b);
    if (ia === undefined || ib === undefined) return false;
    // Allow 1+2=3 explicitly because FIB_MAP stores first index of 1 as 0
    if ((a === 1 && b === 2) || (a === 2 && b === 1)) return true;
    return Math.abs(ia - ib) === 1;
  }
  return false;
}

function mergedValue(a, b, ruleset) {
  if (ruleset === 'reverse') return a / 2;
  return a + b;
}

function spawnValue(ruleset) {
  const r = Math.random();
  if (ruleset === 'pow2') return r < 0.88 ? 2 : 4;
  if (ruleset === 'threes') return r < 0.4 ? 1 : r < 0.8 ? 2 : 3;
  if (ruleset === 'fib') return r < 0.72 ? 1 : 2;
  if (ruleset === 'reverse') return r < 0.65 ? 2048 : r < 0.9 ? 1024 : 512;
  return 2;
}

export function createG2048(modeId) {
  const spec = G2048_MODES[modeId] || G2048_MODES.classic4;
  const size = spec.size;
  const grid = Array.from({ length: size }, () => Array(size).fill(0));

  if (spec.obstacles > 0) {
    const fixed = [[1, 1], [2, 2]];
    for (const [r, c] of fixed) {
      if (r < size && c < size) grid[r][c] = OBSTACLE;
    }
  }

  const state = {
    mode: spec.id,
    size,
    ruleset: spec.ruleset,
    goal: spec.goal,
    timedSec: spec.timedSec,
    timeLeft: spec.timedSec,
    zen: spec.zen,
    grid,
    score: 0,
    moves: 0,
    won: false,
    keepPlaying: spec.zen,
    over: false,
    history: []
  };

  if (spec.ruleset === 'reverse') {
    spawnTile(state, 2048);
    spawnTile(state, 2048);
    spawnTile(state, 1024);
  } else {
    spawnTile(state);
    spawnTile(state);
  }

  return state;
}

function emptyCells(grid) {
  const cells = [];
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r].length; c++) {
      if (grid[r][c] === 0) cells.push([r, c]);
    }
  }
  return cells;
}

export function spawnTile(state, forcedVal = null) {
  const empties = emptyCells(state.grid);
  if (empties.length === 0) return null;
  const [r, c] = empties[Math.floor(Math.random() * empties.length)];
  state.grid[r][c] = forcedVal ?? spawnValue(state.ruleset);
  return `${r},${c}`;
}

function slideLineWithCoords(items, ruleset) {
  // items: [{ r, c, v }]
  const out = items.map((it) => ({ r: it.r, c: it.c, v: it.v }));
  const moves = []; // { fromR, fromC, toR, toC, fromVal, toVal, merged }
  const mergedKeys = new Set();
  let gain = 0;
  let segStart = 0;

  while (segStart < items.length) {
    if (items[segStart].v === OBSTACLE) {
      out[segStart].v = OBSTACLE;
      segStart++;
      continue;
    }
    let segEnd = segStart;
    while (segEnd < items.length && items[segEnd].v !== OBSTACLE) segEnd++;

    const compact = [];
    for (let i = segStart; i < segEnd; i++) {
      out[i].v = 0;
      if (items[i].v > 0) compact.push(items[i]);
    }

    let write = segStart;
    for (let i = 0; i < compact.length; i++) {
      const dest = items[write];
      if (i + 1 < compact.length && canMerge(compact[i].v, compact[i + 1].v, ruleset)) {
        const val = mergedValue(compact[i].v, compact[i + 1].v, ruleset);
        out[write].v = val;
        mergedKeys.add(`${dest.r},${dest.c}`);
        moves.push({
          fromR: compact[i].r,
          fromC: compact[i].c,
          toR: dest.r,
          toC: dest.c,
          fromVal: compact[i].v,
          toVal: val,
          merged: true,
          source: true
        });
        moves.push({
          fromR: compact[i + 1].r,
          fromC: compact[i + 1].c,
          toR: dest.r,
          toC: dest.c,
          fromVal: compact[i + 1].v,
          toVal: val,
          merged: true,
          source: true
        });
        gain += ruleset === 'reverse' ? (2048 / val) * 16 : val;
        i++;
      } else {
        out[write].v = compact[i].v;
        moves.push({
          fromR: compact[i].r,
          fromC: compact[i].c,
          toR: dest.r,
          toC: dest.c,
          fromVal: compact[i].v,
          toVal: compact[i].v,
          merged: false,
          source: false
        });
      }
      write++;
    }

    segStart = segEnd;
  }

  const changed = items.some((it, idx) => it.v !== out[idx].v);
  return { result: out.map((o) => o.v), mergedKeys, moves, gain, changed };
}

export function moveG2048(state, dir) {
  if (state.over) return { moved: false };
  const { size, ruleset } = state;
  const snapshot = {
    grid: state.grid.map((r) => r.slice()),
    score: state.score,
    moves: state.moves
  };

  let moved = false;
  let totalGain = 0;
  const mergedKeys = new Set();
  const animations = [];

  const processLine = (getCoord, setLine) => {
    const items = [];
    for (let i = 0; i < size; i++) {
      const [r, c] = getCoord(i);
      items.push({ r, c, v: state.grid[r][c] });
    }
    const { result, mergedKeys: lineMerged, moves: lineMoves, gain, changed } = slideLineWithCoords(items, ruleset);
    if (changed) moved = true;
    totalGain += gain;
    lineMerged.forEach((k) => mergedKeys.add(k));
    animations.push(...lineMoves);
    setLine(result);
  };

  if (dir === 'left') {
    for (let r = 0; r < size; r++) {
      processLine((i) => [r, i], (res) => (state.grid[r] = res));
    }
  } else if (dir === 'right') {
    for (let r = 0; r < size; r++) {
      processLine(
        (i) => [r, size - 1 - i],
        (res) => {
          for (let i = 0; i < size; i++) state.grid[r][size - 1 - i] = res[i];
        }
      );
    }
  } else if (dir === 'up') {
    for (let c = 0; c < size; c++) {
      processLine(
        (i) => [i, c],
        (res) => {
          for (let i = 0; i < size; i++) state.grid[i][c] = res[i];
        }
      );
    }
  } else if (dir === 'down') {
    for (let c = 0; c < size; c++) {
      processLine(
        (i) => [size - 1 - i, c],
        (res) => {
          for (let i = 0; i < size; i++) state.grid[size - 1 - i][c] = res[i];
        }
      );
    }
  }

  if (!moved) return { moved: false };

  const maxHist = state.zen ? 30 : 8;
  state.history.push(snapshot);
  if (state.history.length > maxHist) state.history.shift();

  state.score += Math.round(totalGain);
  state.moves++;
  const newKey = spawnTile(state);

  // Check win condition
  let justWon = false;
  if (!state.won && !state.zen && state.goal > 0) {
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const v = state.grid[r][c];
        if (v > 0) {
          if (state.ruleset === 'reverse' && v <= state.goal) justWon = true;
          else if (state.ruleset !== 'reverse' && v >= state.goal) justWon = true;
        }
      }
    }
    if (justWon) state.won = true;
  }

  if (!hasMoves(state)) {
    state.over = true;
  }

  return { moved: true, mergedKeys, newKey, animations, justWon, gained: Math.round(totalGain) };
}

export function hasMoves(state) {
  const { size, grid, ruleset } = state;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const v = grid[r][c];
      if (v === 0) return true;
      if (v === OBSTACLE) continue;
      if (c + 1 < size && grid[r][c + 1] > 0 && canMerge(v, grid[r][c + 1], ruleset)) return true;
      if (r + 1 < size && grid[r + 1][c] > 0 && canMerge(v, grid[r + 1][c], ruleset)) return true;
    }
  }
  return false;
}

export function undoG2048(state) {
  if (!state.history.length) return false;
  const prev = state.history.pop();
  state.grid = prev.grid;
  state.score = prev.score;
  state.moves = prev.moves;
  state.over = false;
  return true;
}
