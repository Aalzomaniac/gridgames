// App Controller: routing, theme/sound/haptic toggles, stats, streak, Android bridge & SW
import { G2048_MODES } from './g2048-engine.js';
import { G2048UI } from './g2048-ui.js';
import { SUDOKU_MODES, getDailySpec } from './sudoku-engine.js';
import { SudokuUI } from './sudoku-ui.js';
import { feedback, formatTime, loadJSON, saveJSON, showToast, todayKey } from './utils.js';

const PREFS_KEY = 'grid_prefs_v1';
const STATS_KEY = 'grid_stats_v1';

const defaultPrefs = {
  theme: 'light',
  sound: true,
  haptic: true,
  difficulty: 'easy'
};

const defaultStats = {
  sudokuSolved: 0,
  bestTime: null,
  streak: 0,
  lastDaily: null,
  dailySolved: {}
};

const prefs = { ...defaultPrefs, ...loadJSON(PREFS_KEY, {}) };
const stats = { ...defaultStats, ...loadJSON(STATS_KEY, {}) };

const views = {
  home: document.getElementById('view-home'),
  sudoku: document.getElementById('view-sudoku'),
  g2048: document.getElementById('view-2048')
};

const dialogStats = document.getElementById('dialog-stats');
const dialogRules = document.getElementById('dialog-rules');
const dialogWin = document.getElementById('dialog-win');

function applyPrefs() {
  document.documentElement.setAttribute('data-theme', prefs.theme);
  const metaColor = document.getElementById('meta-theme-color');
  const isDark = prefs.theme === 'dark';
  if (metaColor) metaColor.setAttribute('content', isDark ? '#0a0a0a' : '#f6f5f1');
  if (window.GridAndroid && typeof window.GridAndroid.setDarkTheme === 'function') {
    window.GridAndroid.setDarkTheme(isDark);
  }

  feedback.sound = prefs.sound;
  feedback.haptic = prefs.haptic;

  document.getElementById('btn-sound').setAttribute('aria-pressed', String(prefs.sound));
  document.getElementById('btn-haptic').setAttribute('aria-pressed', String(prefs.haptic));
  document.getElementById('theme-label').textContent = isDark ? 'BLK' : 'WHT';

  document.querySelectorAll('.diff-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.diff === prefs.difficulty);
  });

  saveJSON(PREFS_KEY, prefs);
}

function showView(name) {
  Object.entries(views).forEach(([key, el]) => {
    el.classList.toggle('active', key === name);
  });
  window.scrollTo({ top: 0, behavior: 'instant' });
  if (name === 'home') {
    sudokuUI.pause();
    sudokuUI.stopTimer();
    g2048UI.stopTimer();
    refreshHomeMeta();
  }
}

function refreshHomeMeta() {
  const daily = getDailySpec();
  const modeLabel = SUDOKU_MODES[daily.mode].label;
  const solvedToday = Boolean(stats.dailySolved[daily.dateStr]);
  document.getElementById('hero-date').textContent = daily.dateStr;
  document.getElementById('daily-summary').textContent = solvedToday
    ? `${modeLabel} · SOLVED ✓`
    : `${modeLabel} (${daily.difficulty.toUpperCase()})`;
  document.getElementById('home-streak').textContent = String(stats.streak || 0);
}

function openRules(title, html) {
  document.getElementById('rules-title').textContent = title;
  document.getElementById('rules-content').innerHTML = html;
  dialogRules.showModal();
}

function openAllRules() {
  const html = `
    <h4>I. SUDOKU MODES</h4>
    <p><strong>Classic 9×9 / Mini 6×6 / Mini 4×4:</strong> Fill every row, column, and outlined box without repeating digits.</p>
    <p><strong>Killer:</strong> Digits inside dashed cages are unique and add up to the tiny corner sum.</p>
    <p><strong>X-Sudoku:</strong> Standard rules plus both hatched main diagonals contain 1–9.</p>
    <p><strong>Thermo:</strong> Digits strictly increase from the circular bulb to the tip.</p>
    <h4>II. 2048 MODES</h4>
    <p><strong>Classic / 3×3 / 5×5 / 6×6:</strong> Swipe to merge equal tiles and double them.</p>
    <p><strong>Powers of 3:</strong> Combine 1 + 2 = 3, then match 3+3=6, 6+6=12…</p>
    <p><strong>Fibonacci:</strong> Merge consecutive Fibonacci numbers (1+1=2, 1+2=3, 2+3=5, 3+5=8…).</p>
    <p><strong>Reverse 2048:</strong> Start at 2048 and merge equal tiles to halve down to 2.</p>
    <p><strong>Blocked / Timed / Zen:</strong> Fixed hatched walls, 2-minute blitz countdown, or endless undo mode.</p>
  `;
  openRules('FIELD MANUAL', html);
}

function openStats() {
  const bests = loadJSON('grid_2048_best_v1', {});
  const rows = Object.values(G2048_MODES)
    .map((m) => `<div class="stat-box"><div class="s-val">${bests[m.id] || 0}</div><div class="s-lbl">${m.label}</div></div>`)
    .join('');

  document.getElementById('stats-content').innerHTML = `
    <h4>SUDOKU</h4>
    <div class="stat-grid">
      <div class="stat-box"><div class="s-val">${stats.sudokuSolved}</div><div class="s-lbl">PUZZLES SOLVED</div></div>
      <div class="stat-box"><div class="s-val">${stats.streak}</div><div class="s-lbl">DAILY STREAK</div></div>
      <div class="stat-box"><div class="s-val">${stats.bestTime ? formatTime(stats.bestTime) : '--:--'}</div><div class="s-lbl">BEST TIME</div></div>
      <div class="stat-box"><div class="s-val">${Object.keys(stats.dailySolved).length}</div><div class="s-lbl">DAILIES DONE</div></div>
    </div>
    <h4>2048 HIGH SCORES</h4>
    <div class="stat-grid">${rows}</div>
  `;
  dialogStats.showModal();
}

function recordSudokuWin({ mode, difficulty, dailyDate, elapsed, mistakes }) {
  stats.sudokuSolved++;
  if (!stats.bestTime || elapsed < stats.bestTime) {
    stats.bestTime = elapsed;
  }

  if (dailyDate) {
    if (!stats.dailySolved[dailyDate]) {
      stats.dailySolved[dailyDate] = true;
      const yesterday = new Date(Date.now() - 86400000);
      const yKey = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
      if (stats.lastDaily === yKey) stats.streak++;
      else if (stats.lastDaily !== dailyDate) stats.streak = 1;
      stats.lastDaily = dailyDate;
    }
  }
  saveJSON(STATS_KEY, stats);

  document.getElementById('win-title').textContent = dailyDate ? 'DAILY SOLVED' : 'PUZZLE SOLVED';
  document.getElementById('win-content').innerHTML = `
    <div class="stat-grid">
      <div class="stat-box"><div class="s-val">${formatTime(elapsed)}</div><div class="s-lbl">TIME</div></div>
      <div class="stat-box"><div class="s-val">${mistakes}</div><div class="s-lbl">MISTAKES</div></div>
    </div>
    <p>Mode: <strong>${SUDOKU_MODES[mode].label}</strong> (${difficulty.toUpperCase()})</p>
  `;
  dialogWin.dataset.mode = mode;
  dialogWin.dataset.diff = difficulty;
  dialogWin.showModal();
}

const sudokuUI = new SudokuUI({
  onWin: recordSudokuWin,
  onShowRules: openRules
});

const g2048UI = new G2048UI({
  onShowRules: openRules,
  onBestUpdate: () => {}
});

// Header toggles
document.getElementById('btn-home').addEventListener('click', () => {
  feedback.tick('tap');
  showView('home');
});
document.getElementById('sudoku-back').addEventListener('click', () => {
  feedback.tick('tap');
  showView('home');
});
document.getElementById('g2048-back').addEventListener('click', () => {
  feedback.tick('tap');
  showView('home');
});

document.getElementById('btn-sound').addEventListener('click', () => {
  prefs.sound = !prefs.sound;
  applyPrefs();
  feedback.tick('tap');
  showToast(prefs.sound ? 'SOUND ON' : 'SOUND OFF');
});

document.getElementById('btn-haptic').addEventListener('click', () => {
  prefs.haptic = !prefs.haptic;
  applyPrefs();
  feedback.tick('tap');
  showToast(prefs.haptic ? 'HAPTICS ON' : 'HAPTICS OFF');
});

document.getElementById('btn-theme').addEventListener('click', () => {
  prefs.theme = prefs.theme === 'light' ? 'dark' : 'light';
  applyPrefs();
  feedback.tick('tap');
});

// Difficulty selector
document.querySelectorAll('.diff-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    prefs.difficulty = btn.dataset.diff;
    applyPrefs();
    feedback.tick('tap');
  });
});

// Launch buttons
document.getElementById('btn-daily-launch').addEventListener('click', () => {
  feedback.tick('tap');
  showView('sudoku');
  sudokuUI.startDaily();
});

document.querySelectorAll('[data-launch]').forEach((card) => {
  card.addEventListener('click', () => {
    const game = card.dataset.launch;
    const mode = card.dataset.mode;
    feedback.tick('tap');
    if (game === 'sudoku') {
      showView('sudoku');
      sudokuUI.resumeIfMatches(mode, prefs.difficulty);
    } else {
      showView('g2048');
      g2048UI.openMode(mode);
    }
  });
});

// Footer & dialogs
document.getElementById('btn-stats').addEventListener('click', openStats);
document.getElementById('btn-rules').addEventListener('click', openAllRules);

document.getElementById('btn-reset-stats').addEventListener('click', () => {
  if (!confirm('Reset all saved scores, streaks, and Sudoku records?')) return;
  localStorage.removeItem(STATS_KEY);
  localStorage.removeItem('grid_2048_best_v1');
  Object.assign(stats, defaultStats);
  g2048UI.bests = {};
  dialogStats.close();
  refreshHomeMeta();
  showToast('RECORDS CLEARED');
});

document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
  btn.addEventListener('click', () => btn.closest('dialog')?.close());
});

document.getElementById('win-home-btn').addEventListener('click', () => {
  dialogWin.close();
  showView('home');
});

document.getElementById('win-next-btn').addEventListener('click', () => {
  dialogWin.close();
  sudokuUI.startNew(dialogWin.dataset.mode || 'classic', dialogWin.dataset.diff || prefs.difficulty);
});

// Android Hardware / Gesture Back button handler
window.__GRID_BACK__ = () => {
  if (dialogStats.open) { dialogStats.close(); return true; }
  if (dialogRules.open) { dialogRules.close(); return true; }
  if (dialogWin.open) { dialogWin.close(); return true; }
  if (views.sudoku.classList.contains('active') || views.g2048.classList.contains('active')) {
    showView('home');
    return true;
  }
  return false;
};

// Register Service Worker only on HTTP(S) web hosting (skip inside Android WebViewAssetLoader offline shell)
if ('serviceWorker' in navigator && location.hostname !== 'appassets.androidplatform.net') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').then(() => {
      const badge = document.getElementById('offline-badge');
      if (badge) badge.textContent = 'OFFLINE OK';
    }).catch(() => {});
  });
} else {
  const badge = document.getElementById('offline-badge');
  if (badge) badge.textContent = 'APK OFFLINE';
}

// Boot
applyPrefs();
refreshHomeMeta();
