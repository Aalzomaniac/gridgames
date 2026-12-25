// Sudoku Engine: Classic 9x9, Mini 6x6, Mini 4x4, Diagonal (X), Killer, Thermo & Daily
import { hashString, mulberry32, shuffle, todayKey } from './utils.js';

export const SUDOKU_MODES = {
  classic: {
    id: 'classic',
    label: 'CLASSIC 9×9',
    size: 9,
    boxR: 3,
    boxC: 3,
    diagonal: false,
    killer: false,
    thermo: false,
    desc: 'Every row, column, and 3×3 box contains digits 1–9 once.'
  },
  mini6: {
    id: 'mini6',
    label: 'MINI 6×6',
    size: 6,
    boxR: 2,
    boxC: 3,
    diagonal: false,
    killer: false,
    thermo: false,
    desc: 'Fast 6×6 grid. Every row, column, and 2×3 box contains 1–6 once.'
  },
  mini4: {
    id: 'mini4',
    label: 'MINI 4×4',
    size: 4,
    boxR: 2,
    boxC: 2,
    diagonal: false,
    killer: false,
    thermo: false,
    desc: 'Bite-sized 4×4 grid. Every row, column, and 2×2 box contains 1–4 once.'
  },
  diagonal: {
    id: 'diagonal',
    label: 'X-SUDOKU 9×9',
    size: 9,
    boxR: 3,
    boxC: 3,
    diagonal: true,
    killer: false,
    thermo: false,
    desc: 'Classic Sudoku rules plus both hatched main diagonals must contain 1–9.'
  },
  killer: {
    id: 'killer',
    label: 'KILLER 9×9',
    size: 9,
    boxR: 3,
    boxC: 3,
    diagonal: false,
    killer: true,
    thermo: false,
    desc: 'Digits inside each dashed cage must be unique and add up to the corner sum.'
  },
  thermo: {
    id: 'thermo',
    label: 'THERMO 9×9',
    size: 9,
    boxR: 3,
    boxC: 3,
    diagonal: false,
    killer: false,
    thermo: true,
    desc: 'Digits along each thermometer strictly increase from the circular bulb to the tip.'
  }
};

export function getDailySpec(dateStr = todayKey()) {
  const cycle = ['classic', 'diagonal', 'mini6', 'killer', 'thermo'];
  const h = hashString(`GRID_DAILY_${dateStr}`);
  const mode = cycle[h % cycle.length];
  const diffs = ['easy', 'medium', 'hard'];
  const difficulty = diffs[(h >>> 4) % diffs.length];
  return { mode, difficulty, dateStr, seed: h };
}

function emptyGrid(size) {
  return Array.from({ length: size }, () => Array(size).fill(0));
}

export function isValidPlacement(grid, r, c, val, spec) {
  const { size, boxR, boxC, diagonal } = spec;
  for (let i = 0; i < size; i++) {
    if (i !== c && grid[r][i] === val) return false;
    if (i !== r && grid[i][c] === val) return false;
  }
  const br = Math.floor(r / boxR) * boxR;
  const bc = Math.floor(c / boxC) * boxC;
  for (let dr = 0; dr < boxR; dr++) {
    for (let dc = 0; dc < boxC; dc++) {
      const rr = br + dr;
      const cc = bc + dc;
      if ((rr !== r || cc !== c) && grid[rr][cc] === val) return false;
    }
  }
  if (diagonal) {
    if (r === c) {
      for (let i = 0; i < size; i++) {
        if (i !== r && grid[i][i] === val) return false;
      }
    }
    if (r + c === size - 1) {
      for (let i = 0; i < size; i++) {
        if (i !== r && grid[i][size - 1 - i] === val) return false;
      }
    }
  }
  return true;
}

function solveGrid(grid, spec, rng, countOnly = false, limit = 2) {
  const { size } = spec;
  let solutions = 0;

  function findEmpty() {
    let best = null;
    let bestCount = size + 1;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (grid[r][c] === 0) {
          let count = 0;
          for (let v = 1; v <= size; v++) {
            if (isValidPlacement(grid, r, c, v, spec)) count++;
          }
          if (count === 0) return { r, c, count: 0 };
          if (count < bestCount) {
            bestCount = count;
            best = { r, c, count };
            if (count === 1) return best;
          }
        }
      }
    }
    return best;
  }

  function backtrack() {
    if (solutions >= limit) return true;
    const cell = findEmpty();
    if (!cell) {
      solutions++;
      return !countOnly;
    }
    if (cell.count === 0) return false;

    const nums = shuffle(
      Array.from({ length: size }, (_, i) => i + 1),
      rng
    );
    for (const v of nums) {
      if (isValidPlacement(grid, cell.r, cell.c, v, spec)) {
        grid[cell.r][cell.c] = v;
        if (backtrack() && !countOnly) return true;
        grid[cell.r][cell.c] = 0;
      }
    }
    return false;
  }

  backtrack();
  return solutions;
}

function generateSolved(spec, rng) {
  const grid = emptyGrid(spec.size);
  // Seed first box (or diagonal-safe row) for variety & speed
  if (spec.diagonal) {
    // Fast randomized diagonal solver
    const nums = shuffle(Array.from({ length: spec.size }, (_, i) => i + 1), rng);
    for (let i = 0; i < spec.size; i++) {
      grid[i][i] = nums[i];
    }
    if (!solveGrid(grid, spec, rng, false, 1)) {
      const fresh = emptyGrid(spec.size);
      solveGrid(fresh, spec, rng, false, 1);
      return fresh;
    }
    return grid;
  }

  solveGrid(grid, spec, rng, false, 1);
  return grid;
}

function buildKillerCages(solution, rng) {
  const size = solution.length;
  const visited = Array.from({ length: size }, () => Array(size).fill(false));
  const cages = [];
  const dirs = [[0, 1], [1, 0], [0, -1], [-1, 0]];

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (visited[r][c]) continue;
      const targetLen = 2 + Math.floor(rng() * 3); // 2..4 cells
      const cells = [[r, c]];
      const vals = new Set([solution[r][c]]);
      visited[r][c] = true;

      while (cells.length < targetLen) {
        const candidates = [];
        for (const [cr, cc] of cells) {
          for (const [dr, dc] of dirs) {
            const nr = cr + dr;
            const nc = cc + dc;
            if (
              nr >= 0 && nr < size && nc >= 0 && nc < size &&
              !visited[nr][nc] && !vals.has(solution[nr][nc])
            ) {
              candidates.push([nr, nc]);
            }
          }
        }
        if (candidates.length === 0) break;
        const pick = candidates[Math.floor(rng() * candidates.length)];
        visited[pick[0]][pick[1]] = true;
        vals.add(solution[pick[0]][pick[1]]);
        cells.push(pick);
      }

      const sum = cells.reduce((acc, [rr, cc]) => acc + solution[rr][cc], 0);
      // Anchor sum badge at top-most, left-most cell
      const sorted = cells.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      cages.push({ cells, anchor: sorted[0], sum });
    }
  }
  return cages;
}

function buildThermos(solution, rng) {
  const size = solution.length;
  const used = Array.from({ length: size }, () => Array(size).fill(false));
  const dirs = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  const thermos = [];
  const targetCount = 5 + Math.floor(rng() * 3); // 5..7 thermometers

  // Sort candidate starts favoring low digits (1, 2, 3) for longer strictly increasing paths
  const starts = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (solution[r][c] <= 4) starts.push([r, c]);
    }
  }
  const ordered = shuffle(starts, rng).sort((a, b) => solution[a[0]][a[1]] - solution[b[0]][b[1]]);

  for (const [sr, sc] of ordered) {
    if (thermos.length >= targetCount) break;
    if (used[sr][sc]) continue;

    const path = [[sr, sc]];
    const maxLen = 4 + Math.floor(rng() * 3); // 4..6 cells
    while (path.length < maxLen) {
      const [cr, cc] = path[path.length - 1];
      const curVal = solution[cr][cc];
      const nexts = [];
      for (const [dr, dc] of dirs) {
        const nr = cr + dr;
        const nc = cc + dc;
        if (
          nr >= 0 && nr < size && nc >= 0 && nc < size &&
          !used[nr][nc] &&
          !path.some(([pr, pc]) => pr === nr && pc === nc) &&
          solution[nr][nc] > curVal
        ) {
          nexts.push([nr, nc, solution[nr][nc]]);
        }
      }
      if (nexts.length === 0) break;
      // Prefer gentle increases so paths can grow longer
      nexts.sort((a, b) => a[2] - b[2]);
      const pick = nexts[rng() < 0.7 ? 0 : Math.floor(rng() * nexts.length)];
      path.push([pick[0], pick[1]]);
    }

    if (path.length >= 3) {
      path.forEach(([pr, pc]) => (used[pr][pc] = true));
      thermos.push(path);
    }
  }

  return thermos;
}

function getRemoveCount(spec, difficulty) {
  if (spec.size === 4) {
    return { easy: 6, medium: 8, hard: 9, expert: 10 }[difficulty] ?? 8;
  }
  if (spec.size === 6) {
    return { easy: 14, medium: 18, hard: 21, expert: 23 }[difficulty] ?? 18;
  }
  if (spec.killer) {
    // Killer uses cage sums as clues, so leave fewer givens
    return { easy: 54, medium: 60, hard: 66, expert: 72 }[difficulty] ?? 60;
  }
  if (spec.thermo) {
    return { easy: 44, medium: 50, hard: 55, expert: 60 }[difficulty] ?? 50;
  }
  return { easy: 36, medium: 45, hard: 51, expert: 56 }[difficulty] ?? 45;
}

export function generateSudoku(modeId, difficulty = 'easy', options = {}) {
  const spec = SUDOKU_MODES[modeId] || SUDOKU_MODES.classic;
  const seed = options.seed ?? Math.floor(Math.random() * 1e9);
  const rng = mulberry32(seed);
  const solution = generateSolved(spec, rng);
  const puzzle = solution.map((row) => row.slice());

  const cages = spec.killer ? buildKillerCages(solution, rng) : [];
  const thermos = spec.thermo ? buildThermos(solution, rng) : [];

  const targetRemove = getRemoveCount(spec, difficulty);
  const coords = shuffle(
    Array.from({ length: spec.size * spec.size }, (_, i) => [Math.floor(i / spec.size), i % spec.size]),
    rng
  );

  let removed = 0;
  for (const [r, c] of coords) {
    if (removed >= targetRemove) break;
    const backup = puzzle[r][c];
    puzzle[r][c] = 0;

    // For classic/mini/diagonal verify uniqueness within fast cap
    if (!spec.killer && !spec.thermo && removed < 48) {
      const copy = puzzle.map((row) => row.slice());
      const count = solveGrid(copy, spec, mulberry32(seed + 17), true, 2);
      if (count !== 1) {
        puzzle[r][c] = backup;
        continue;
      }
    }
    removed++;
  }

  return {
    mode: spec.id,
    difficulty,
    size: spec.size,
    boxR: spec.boxR,
    boxC: spec.boxC,
    diagonal: spec.diagonal,
    killer: spec.killer,
    thermo: spec.thermo,
    dailyDate: options.dailyDate || null,
    solution,
    givens: puzzle.map((row) => row.slice()),
    board: puzzle.map((row) => row.slice()),
    notes: Array.from({ length: spec.size }, () =>
      Array.from({ length: spec.size }, () => [])
    ),
    cages,
    thermos,
    mistakes: 0,
    maxMistakes: 3,
    hintsLeft: 3,
    elapsed: 0,
    history: [],
    completed: false
  };
}

export function getConflicts(game) {
  const { size, boxR, boxC, diagonal, board, cages, thermos } = game;
  const bad = new Set();
  const key = (r, c) => `${r},${c}`;

  // Standard row/col/box/diag duplicates
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const v = board[r][c];
      if (!v) continue;
      if (!isValidPlacement(board, r, c, v, { size, boxR, boxC, diagonal })) {
        bad.add(key(r, c));
      }
    }
  }

  // Killer cage checks (duplicate or sum mismatch when full / exceeded)
  if (cages && cages.length) {
    for (const cage of cages) {
      const seen = new Map();
      let sum = 0;
      let filled = 0;
      for (const [r, c] of cage.cells) {
        const v = board[r][c];
        if (!v) continue;
        filled++;
        sum += v;
        if (seen.has(v)) {
          bad.add(key(r, c));
          bad.add(seen.get(v));
        } else {
          seen.set(v, key(r, c));
        }
      }
      if ((filled === cage.cells.length && sum !== cage.sum) || sum > cage.sum) {
        for (const [r, c] of cage.cells) {
          if (board[r][c]) bad.add(key(r, c));
        }
      }
    }
  }

  // Thermo strict increasing checks
  if (thermos && thermos.length) {
    for (const path of thermos) {
      for (let i = 0; i < path.length; i++) {
        const [r1, c1] = path[i];
        const v1 = board[r1][c1];
        if (!v1) continue;
        for (let j = i + 1; j < path.length; j++) {
          const [r2, c2] = path[j];
          const v2 = board[r2][c2];
          if (!v2) continue;
          if (v2 <= v1) {
            bad.add(key(r1, c1));
            bad.add(key(r2, c2));
          }
        }
      }
    }
  }

  return bad;
}

export function isSolved(game) {
  const { size, board, solution } = game;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (board[r][c] === 0) return false;
      if (board[r][c] !== solution[r][c]) return false;
    }
  }
  return true;
}
