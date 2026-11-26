let state = {
  activeTab: 'trenn',
  activeWeek: 6,
  activeWorkoutDay: 'E',
  activeDiaryDayIndex: 0,
  quickMode45: false,
  tiredMode: false,
  cycleNumber: 1,
  archivedCycles: [],
  agentChatHistory: [],
  settings: {
    startDate: '2026-10-26',
    geminiApiKey: ''
  },
  workouts: {},
  diary: {}
};

let restTimerInterval = null;
let restTimerRemaining = 0;
let restTimerTotal = 0;
let restTimerPaused = false;
let restTimerLabelText = 'Puhkepaus';

let stopwatchInterval = null;
let stopwatchSeconds = 0;
let stopwatchRunning = false;
let deferredInstallPrompt = null;

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  const installCard = document.getElementById('pwaInstallBanner');
  if (installCard) installCard.classList.remove('hidden');
});

async function triggerPwaInstall() {
  if (!deferredInstallPrompt) {
    showToast('Ava brauseri menüüst "Add to Home Screen" / "Lisa avakuvale"');
    return;
  }
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  const installCard = document.getElementById('pwaInstallBanner');
  if (installCard) installCard.classList.add('hidden');
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function saveState() {
  window.TrennDB.saveState(state);
}

function getExerciseConfig(dayCode, exIndex, week) {
  const base = window.WORKOUT_DAYS[dayCode].exercises[exIndex];
  const copy = { ...base };

  if (base.id === 'N6') {
    if (week <= 4) {
      copy.name = 'Vene keerd (N1–N4)';
      copy.repRange = '20 kokku';
      copy.minRep = 20;
      copy.maxRep = 20;
      copy.isPlank = false;
      copy.isSidePlank = false;
      copy.noteHint = '20 kordust kokku (10/pool). Märgi lisaraskus (ilma = 0 kg).';
    } else {
      copy.name = 'Küljeplank (N5–N8)';
      copy.repRange = '30–60 s / pool';
      copy.minRep = 45;
      copy.maxRep = 60;
      copy.isPlank = true;
      copy.isSidePlank = true;
      copy.noteHint = 'Märgi mõlema poole (Vasak s / Parem s) sekundid.';
    }
  }

  let sets = copy.setsNormal;
  if (week === 4) {
    sets = copy.setsDeload;
  } else if (state.quickMode45) {
    sets = copy.setsQuick;
  }

  if (state.tiredMode && sets > 0 && week !== 4) {
    sets = Math.max(1, sets - 1);
  }

  copy.targetSets = sets;
  return copy;
}

function getProgramMondayDate() {
  const parts = (state.settings.startDate || '2026-10-26').split('-').map(Number);
  const d = new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
  const day = d.getDay();
  const diff = (day === 0 ? -6 : 1) - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function getDateForWeekAndDay(week, dayIndex) {
  const monday = getProgramMondayDate();
  const target = new Date(monday);
  target.setDate(monday.getDate() + (week - 1) * 7 + dayIndex);
  return target;
}

function formatDateEE(dateObj) {
  const dd = String(dateObj.getDate()).padStart(2, '0');
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const yyyy = dateObj.getFullYear();
  return `${dd}.${mm}.${yyyy}`;
}

function formatDateISO(dateObj) {
  const dd = String(dateObj.getDate()).padStart(2, '0');
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const yyyy = dateObj.getFullYear();
  return `${yyyy}-${mm}-${dd}`;
}

function playTimerBeep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const notes = [587.33, 783.99, 1046.50];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.14);
      gain.gain.setValueAtTime(0.2, ctx.currentTime + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.14 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.14);
      osc.stop(ctx.currentTime + idx * 0.14 + 0.36);
    });
  } catch (e) {}
}

function showToast(msg) {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const el = document.createElement('div');
  el.className = 'toast-item';
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 220);
  }, 2200);
}

function showConfirmModal(title, message, onConfirm) {
  const modal = document.getElementById('confirmModal');
  document.getElementById('confirmTitle').textContent = title;
  document.getElementById('confirmMessage').textContent = message;
  modal.classList.remove('hidden');

  const cancelBtn = document.getElementById('confirmCancelBtn');
  const okBtn = document.getElementById('confirmOkBtn');
  const cleanup = () => {
    modal.classList.add('hidden');
    cancelBtn.onclick = null;
    okBtn.onclick = null;
  };
  cancelBtn.onclick = cleanup;
  okBtn.onclick = () => {
    cleanup();
    onConfirm();
  };
}

function getSessionData(week, dayCode) {
  const key = `W${week}_${dayCode}`;
  if (!state.workouts[key]) {
    state.workouts[key] = {
      completedDate: '',
      durationMin: '',
      warmupDone: false,
      skipped: false,
      skipReason: '',
      freeFormLog: '',
      sessionNote: '',
      exercises: {},
      customExercises: []
    };
  }
  const session = state.workouts[key];
  if (session.skipped === undefined) session.skipped = false;
  if (session.skipReason === undefined) session.skipReason = '';
  if (session.freeFormLog === undefined) session.freeFormLog = '';
  if (!Array.isArray(session.customExercises)) session.customExercises = [];
  if (!session.exercises) session.exercises = {};

  const dayExercises = (window.WORKOUT_DAYS[dayCode] && window.WORKOUT_DAYS[dayCode].exercises) || [];
  dayExercises.forEach((ex, idx) => {
    const cfg = getExerciseConfig(dayCode, idx, week);
    const defaultCount = Math.max(1, cfg.targetSets || ex.setsNormal || 3);
    if (!session.exercises[ex.id]) {
      const initialSets = [];
      for (let i = 0; i < defaultCount; i++) {
        initialSets.push({ kg: ex.defaultZeroWeight ? '0' : '', reps: '', rightSec: '', done: false });
      }
      session.exercises[ex.id] = {
        rir: ex.isPlank ? 'asend' : window.WEEKS_META[week].defaultRIR,
        note: '',
        variant: ex.variants ? ex.variants[0] : '',
        customSetCount: null,
        sets: initialSets
      };
    } else {
      session.exercises[ex.id].sets.forEach(s => {
        if (s.rightSec === undefined) s.rightSec = '';
      });
    }
  });
  return session;
}

function getActiveSetsCountForExercise(session, cfg) {
  const exLog = session.exercises[cfg.id];
  if (exLog && typeof exLog.customSetCount === 'number' && exLog.customSetCount >= 1) {
    return exLog.customSetCount;
  }
  return cfg.targetSets;
}

function isDayWorkoutCompleted(week, dayCode) {
  const s = state.workouts[`W${week}_${dayCode}`];
  if (!s || s.skipped) return false;
  const hasPlannedDone = Object.values(s.exercises || {}).some(e => e.sets && e.sets.some(st => st.done));
  const hasCustomDone = Array.isArray(s.customExercises) && s.customExercises.some(ce => ce.sets && ce.sets.some(st => st.done || st.reps !== '' || st.kg !== ''));
  const hasFreeText = Boolean(s.freeFormLog && s.freeFormLog.trim() !== '');
  return Boolean(s.completedDate || hasPlannedDone || hasCustomDone || hasFreeText);
}

// ====================================================
// HEADER & NAVIGATION
// ====================================================
function renderHeader() {
  const wMeta = window.WEEKS_META[state.activeWeek];
  const dayMeta = window.WORKOUT_DAYS[state.activeWorkoutDay];

  const badge = document.getElementById('headerDayBadge');
  badge.textContent = state.activeTab === 'trenn' ? dayMeta.code : `N${state.activeWeek}`;

  const targetRirText = state.tiredMode ? '3–4' : `~${wMeta.targetRIR}`;
  const cycPrefix = (state.cycleNumber && state.cycleNumber > 1) ? `T${state.cycleNumber} • ` : '';
  document.getElementById('headerSubtitle').textContent =
    `${cycPrefix}Nädal ${state.activeWeek} • ${wMeta.stage} • RIR ${targetRirText}`;

  const weekBar = document.getElementById('weekSelectorBar');
  weekBar.innerHTML = '';
  for (let w = 1; w <= 8; w++) {
    const isCurrent = w === state.activeWeek;
    let workoutsDone = 0;
    ['E', 'T', 'K', 'N', 'R', 'L', 'P'].forEach(d => {
      if (isDayWorkoutCompleted(w, d)) workoutsDone++;
    });

    const btn = document.createElement('button');
    btn.onclick = () => {
      state.activeWeek = w;
      saveState();
      renderAll();
    };
    btn.className = `pill-btn tabular ${isCurrent ? 'active' : ''}`;
    btn.innerHTML = `
      <span class="pill-main">N${w}</span>
      <span class="pill-sub ${!isCurrent && workoutsDone >= 4 ? 'text-ok' : ''}">${workoutsDone}/4</span>
    `;
    weekBar.appendChild(btn);
  }
}

function switchTab(tabName) {
  state.activeTab = tabName;
  saveState();
  ['trenn', 'agent', 'paevik', 'areng', 'chati'].forEach(t => {
    const sec = document.getElementById(`tab-${t}`);
    const btn = document.getElementById(`navBtn-${t}`);
    if (t === tabName) {
      sec.classList.remove('hidden');
      btn.classList.add('active');
    } else {
      sec.classList.add('hidden');
      btn.classList.remove('active');
    }
  });
  renderAll();
}

// ====================================================
// TAB 1: TRENN + LIVE AGENT STRIPS
// ====================================================
function addPlannedSet(exId) {
  const session = getSessionData(state.activeWeek, state.activeWorkoutDay);
  const exIdx = window.WORKOUT_DAYS[state.activeWorkoutDay].exercises.findIndex(e => e.id === exId);
  if (exIdx === -1) return;
  const cfg = getExerciseConfig(state.activeWorkoutDay, exIdx, state.activeWeek);
  const exLog = session.exercises[exId];

  const currentCount = getActiveSetsCountForExercise(session, cfg);
  const newCount = currentCount + 1;
  exLog.customSetCount = newCount;

  while (exLog.sets.length < newCount) {
    const last = exLog.sets.length > 0 ? exLog.sets[exLog.sets.length - 1] : { kg: cfg.defaultZeroWeight ? '0' : '', reps: '', rightSec: '' };
    exLog.sets.push({
      kg: last.kg !== undefined ? last.kg : (cfg.defaultZeroWeight ? '0' : ''),
      reps: last.reps || '',
      rightSec: last.rightSec || '',
      done: false
    });
  }
  saveState();
  renderHeader();
  renderWorkoutTab();
}

function removePlannedSet(exId) {
  const session = getSessionData(state.activeWeek, state.activeWorkoutDay);
  const exIdx = window.WORKOUT_DAYS[state.activeWorkoutDay].exercises.findIndex(e => e.id === exId);
  if (exIdx === -1) return;
  const cfg = getExerciseConfig(state.activeWorkoutDay, exIdx, state.activeWeek);
  const exLog = session.exercises[exId];

  const currentCount = getActiveSetsCountForExercise(session, cfg);
  if (currentCount <= 1) return;
  const newCount = currentCount - 1;
  exLog.customSetCount = newCount;
  if (exLog.sets.length > newCount) {
    exLog.sets.pop();
  }
  saveState();
  renderHeader();
  renderWorkoutTab();
}

function applyAgentTarget(exId, kgStr, repsStr) {
  const session = getSessionData(state.activeWeek, state.activeWorkoutDay);
  const exIdx = window.WORKOUT_DAYS[state.activeWorkoutDay].exercises.findIndex(e => e.id === exId);
  if (exIdx === -1) return;
  const cfg = getExerciseConfig(state.activeWorkoutDay, exIdx, state.activeWeek);
  const exLog = session.exercises[exId];
  const count = getActiveSetsCountForExercise(session, cfg);

  while (exLog.sets.length < count) {
    exLog.sets.push({ kg: '', reps: '', rightSec: '', done: false });
  }

  for (let i = 0; i < count; i++) {
    if (!exLog.sets[i].done) {
      exLog.sets[i].kg = kgStr;
      exLog.sets[i].reps = repsStr;
      if (cfg.isSidePlank) exLog.sets[i].rightSec = repsStr;
    }
  }
  saveState();
  renderWorkoutTab();
  showToast(`Siht (${kgStr} kg × ${repsStr}) täidetud`);
}

function applyAllDayTargets(week, dayCode) {
  state.activeWeek = week;
  state.activeWorkoutDay = dayCode;
  state.activeDiaryDayIndex = window.WORKOUT_DAYS[dayCode].dayIndex;
  const session = getSessionData(week, dayCode);
  const dm = window.WORKOUT_DAYS[dayCode];

  (dm.exercises || []).forEach((_, idx) => {
    const cfg = getExerciseConfig(dayCode, idx, week);
    const exLog = session.exercises[cfg.id];
    const count = getActiveSetsCountForExercise(session, cfg);
    const analysis = window.TrennAgent.analyzeExerciseLive(state, week, dayCode, cfg, exLog, count);
    if (analysis.hasSuggestion) {
      for (let i = 0; i < count; i++) {
        if (exLog.sets[i] && !exLog.sets[i].done) {
          exLog.sets[i].kg = analysis.suggestedKg;
          exLog.sets[i].reps = analysis.suggestedReps;
          if (cfg.isSidePlank) exLog.sets[i].rightSec = analysis.suggestedReps;
        }
      }
    }
  });

  saveState();
  switchTab('trenn');
  showToast(`N${week} ${dayCode} sihtraskused eeltäidetud`);
}

function toggleQuickMode() {
  state.quickMode45 = !state.quickMode45;
  saveState();
  renderWorkoutTab();
  showToast(state.quickMode45 ? '45 min kiirkava sees' : 'Täiskava taastatud');
}

function toggleTiredMode() {
  state.tiredMode = !state.tiredMode;
  saveState();
  renderHeader();
  renderWorkoutTab();
  showToast(state.tiredMode ? 'Väsinud režiim: -1 seeria' : 'Tavamaht taastatud');
}

function toggleWarmupDone() {
  const session = getSessionData(state.activeWeek, state.activeWorkoutDay);
  session.warmupDone = !session.warmupDone;
  saveState();
  renderWorkoutTab();
}

function toggleWorkoutSkipped() {
  const session = getSessionData(state.activeWeek, state.activeWorkoutDay);
  session.skipped = !session.skipped;
  if (session.skipped) {
    session.completedDate = '';
    showToast('Päev märgitud vahelejäänuks');
  } else {
    showToast('Treeningpäev taastatud');
  }
  saveState();
  renderHeader();
  renderWorkoutTab();
}

function stepSessionDuration(delta) {
  const session = getSessionData(state.activeWeek, state.activeWorkoutDay);
  let cur = session.durationMin !== '' ? Number(session.durationMin) : 65;
  cur = Math.max(15, cur + delta);
  session.durationMin = String(cur);
  saveState();
  renderWorkoutTab();
}

function renderWorkoutTab() {
  const week = state.activeWeek;
  const dayCode = state.activeWorkoutDay;
  const wMeta = window.WEEKS_META[week];
  const dayMeta = window.WORKOUT_DAYS[dayCode];
  const session = getSessionData(week, dayCode);
  const isWeekend = dayMeta.isWeekendFree;

  // Readiness Banner
  const readiness = window.TrennAgent.analyzeReadiness(state, week, dayMeta.dayIndex);
  const rBanner = document.getElementById('readinessBanner');
  rBanner.className = `card ${readiness.tone === 'warn' ? 'card-warn' : (readiness.tone === 'ok' ? 'card-ok' : '')}`;
  rBanner.innerHTML = `
    <div class="row-between">
      <span style="font-size:12px;font-weight:700;">${escapeHtml(readiness.label)}</span>
      <button onclick="switchTab('agent')" class="badge ${readiness.tone === 'warn' ? 'badge-warn' : 'badge-ok'}">Ava Agent →</button>
    </div>
    <div class="text-muted" style="font-size:11px;margin-top:3px;">${escapeHtml(readiness.actionHint)}</div>
  `;

  // 7-Day Selector
  const daySelector = document.getElementById('workoutDaySelector');
  daySelector.innerHTML = '';
  ['E', 'T', 'K', 'N', 'R', 'L', 'P'].forEach(code => {
    const dm = window.WORKOUT_DAYS[code];
    const isSelected = code === dayCode;
    const sess = getSessionData(week, code);

    let statusText = '';
    let statusCls = '';

    if (sess.skipped) {
      statusText = 'Vahel';
      statusCls = 'text-warn';
    } else if (!dm.isWeekendFree) {
      let doneSets = 0;
      let totalSets = 0;
      dm.exercises.forEach((_, idx) => {
        const cfg = getExerciseConfig(code, idx, week);
        const count = getActiveSetsCountForExercise(sess, cfg);
        totalSets += count;
        const exLog = sess.exercises[cfg.id];
        for (let i = 0; i < count; i++) {
          if (exLog.sets[i] && exLog.sets[i].done) doneSets++;
        }
      });
      const custDone = (sess.customExercises || []).reduce((acc, ce) => acc + ce.sets.filter(s => s.done).length, 0);
      statusText = `${doneSets + custDone}/${totalSets}`;
      if (totalSets > 0 && doneSets >= totalSets) statusCls = 'text-ok';
    } else {
      const custDone = (sess.customExercises || []).reduce((acc, ce) => acc + ce.sets.filter(s => s.done).length, 0);
      const hasFree = Boolean(sess.freeFormLog && sess.freeFormLog.trim() !== '');
      if (custDone > 0) { statusText = `${custDone} s`; statusCls = 'text-ok'; }
      else if (hasFree || sess.completedDate) { statusText = 'Tehtud'; statusCls = 'text-ok'; }
      else { statusText = 'Vaba'; }
    }

    const btn = document.createElement('button');
    btn.onclick = () => {
      state.activeWorkoutDay = code;
      state.activeDiaryDayIndex = dm.dayIndex;
      saveState();
      renderAll();
    };
    btn.className = `pill-btn tabular ${isSelected ? 'active' : ''} ${sess.skipped && !isSelected ? 'skipped-day' : ''}`;
    btn.innerHTML = `
      <span class="pill-main">${code}</span>
      <span class="pill-sub ${!isSelected ? statusCls : ''}">${statusText}</span>
    `;
    daySelector.appendChild(btn);
  });

  // Day Summary Header
  const plannedDate = getDateForWeekAndDay(week, dayMeta.dayIndex);
  let activeTotalSets = 0;
  let activeDoneSets = 0;
  dayMeta.exercises.forEach((_, idx) => {
    const cfg = getExerciseConfig(dayCode, idx, week);
    const count = getActiveSetsCountForExercise(session, cfg);
    activeTotalSets += count;
    const exLog = session.exercises[cfg.id];
    for (let i = 0; i < count; i++) {
      if (exLog.sets[i] && exLog.sets[i].done) activeDoneSets++;
    }
  });

  const customTotalSets = (session.customExercises || []).reduce((acc, ce) => acc + ce.sets.length, 0);
  const customDoneSets = (session.customExercises || []).reduce((acc, ce) => acc + ce.sets.filter(s => s.done).length, 0);

  document.getElementById('dayTitleText').textContent = dayMeta.fullTitle;
  document.getElementById('deloadBadge').classList.toggle('hidden', !(week === 4 && !isWeekend));
  document.getElementById('skippedDayBadge').classList.toggle('hidden', !session.skipped);
  document.getElementById('copyPrevWeekBtn').classList.toggle('hidden', isWeekend);

  if (isWeekend) {
    document.getElementById('dayMetaText').textContent =
      `${formatDateEE(plannedDate)} • Vaba vorm / lisatrenn (${customDoneSets}/${customTotalSets} seeriat)`;
  } else {
    document.getElementById('dayMetaText').textContent =
      `${formatDateEE(plannedDate)} • ${activeTotalSets} seeriat${customTotalSets > 0 ? ` + ${customTotalSets} vaba` : ''} • ${state.quickMode45 ? '~45 min' : dayMeta.durationText}`;
  }

  // Skipped Toggle
  const skipBtn = document.getElementById('skippedToggleBtn');
  const skipTitle = document.getElementById('skippedToggleTitle');
  const skipStatus = document.getElementById('skippedToggleStatus');
  const skipReasonWrap = document.getElementById('skippedReasonWrap');
  if (session.skipped) {
    skipBtn.className = 'subcard row-between card-warn';
    skipTitle.textContent = 'Märgitud: Sel päeval ei jõudnud trenni';
    skipStatus.textContent = 'Vahel ✓';
    skipStatus.className = 'badge badge-warn';
    skipReasonWrap.classList.remove('hidden');
    document.getElementById('skippedReasonInput').value = session.skipReason || '';
  } else {
    skipBtn.className = 'subcard row-between';
    skipTitle.textContent = 'Sel päeval ei jõudnud trenni';
    skipStatus.textContent = 'Märgi';
    skipStatus.className = 'badge';
    skipReasonWrap.classList.add('hidden');
  }

  // Mode Toggles & Progress
  const plannedTogglesWrap = document.getElementById('plannedDayTogglesWrap');
  const setsProgressWrap = document.getElementById('setsProgressWrap');
  if (isWeekend) {
    plannedTogglesWrap.classList.add('hidden');
    setsProgressWrap.classList.add('hidden');
  } else {
    plannedTogglesWrap.classList.remove('hidden');
    setsProgressWrap.classList.remove('hidden');

    document.getElementById('quickModeStatus').textContent = state.quickMode45 ? 'Sees' : 'Väljas';
    document.getElementById('quickModeStatus').className = state.quickMode45 ? 'text-ok' : 'text-dim';

    document.getElementById('tiredModeStatus').textContent = state.tiredMode ? 'Sees' : 'Väljas';
    document.getElementById('tiredModeStatus').className = state.tiredMode ? 'text-warn' : 'text-dim';

    document.getElementById('warmupCheckBadge').textContent = session.warmupDone ? 'Tehtud ✓' : '—';
    document.getElementById('warmupCheckBadge').className = session.warmupDone ? 'text-ok' : 'text-dim';

    const pct = activeTotalSets > 0 ? Math.round((activeDoneSets / activeTotalSets) * 100) : 0;
    document.getElementById('setsProgressText').textContent = session.skipped
      ? 'Päev märgitud vahelejäänuks'
      : `Tehtud: ${activeDoneSets} / ${activeTotalSets} seeriat (${pct}%)`;
    document.getElementById('weekRuleBadge').textContent = state.tiredMode ? 'Siht: RIR 3–4' : `Siht: RIR ~${wMeta.targetRIR}`;
    document.getElementById('setsProgressBar').style.width = session.skipped ? '0%' : `${pct}%`;
  }

  document.getElementById('sessionDateInput').value = session.completedDate || '';
  document.getElementById('sessionDurationInput').value = session.durationMin || '';
  document.getElementById('sessionNoteInput').value = session.sessionNote || '';
  document.getElementById('freeFormWorkoutInput').value = session.freeFormLog || '';

  // Render Planned Exercise Cards
  const cardsContainer = document.getElementById('exerciseCardsContainer');
  cardsContainer.innerHTML = '';

  if (!isWeekend && !session.skipped) {
    dayMeta.exercises.forEach((_, exIdx) => {
      const cfg = getExerciseConfig(dayCode, exIdx, week);
      const exLog = session.exercises[cfg.id];
      const displaySetsCount = getActiveSetsCountForExercise(session, cfg);

      if (displaySetsCount === 0) {
        const skippedCard = document.createElement('div');
        skippedCard.className = 'card row-between text-muted';
        skippedCard.style.padding = '9px 12px';
        skippedCard.innerHTML = `
          <span style="font-size:12px;">${exIdx + 1}. ${escapeHtml(cfg.name)} (45m kiirkavas vahel)</span>
          <button onclick="addPlannedSet('${cfg.id}')" class="btn-xs">+ Lisa seeria</button>
        `;
        cardsContainer.appendChild(skippedCard);
        return;
      }

      while (exLog.sets.length < displaySetsCount) {
        exLog.sets.push({ kg: cfg.defaultZeroWeight ? '0' : '', reps: '', rightSec: '', done: false });
      }

      let exDoneCount = 0;
      for (let sIdx = 0; sIdx < displaySetsCount; sIdx++) {
        if (exLog.sets[sIdx] && exLog.sets[sIdx].done) exDoneCount++;
      }
      const isExComplete = displaySetsCount > 0 && exDoneCount === displaySetsCount;

      // LIVE REAL-TIME AGENT ANALYSIS FOR THIS EXERCISE
      const liveInfo = window.TrennAgent.analyzeExerciseLive(state, week, dayCode, cfg, exLog, displaySetsCount);
      const stripClass = liveInfo.statusTone === 'up' ? 'agent-up' : (liveInfo.statusTone === 'warn' ? 'agent-warn' : '');

      const card = document.createElement('div');
      card.className = `card ${isExComplete ? 'card-ok' : ''}`;

      const variantsHtml = (cfg.variants || []).map(v => {
        const activeV = (exLog.variant || cfg.variants[0]) === v;
        return `<button onclick="selectExerciseVariant('${cfg.id}', '${v.replace(/'/g, "\\'")}')" class="chip ${activeV ? 'active' : ''}">${escapeHtml(v)}</button>`;
      }).join('');

      let setsRowsHtml = '';
      for (let sIdx = 0; sIdx < displaySetsCount; sIdx++) {
        const setObj = exLog.sets[sIdx] || { kg: '', reps: '', rightSec: '', done: false };
        const kgPh = liveInfo.suggestedKg !== '' ? liveInfo.suggestedKg : (cfg.defaultZeroWeight ? '0' : '20');
        const repPh = liveInfo.suggestedReps !== '' ? liveInfo.suggestedReps : String(cfg.minRep);
        const safeName = cfg.name.replace(/'/g, "\\'");

        if (cfg.isSidePlank) {
          setsRowsHtml += `
            <div class="set-row tabular ${setObj.done ? 'done' : ''}">
              <span class="set-num">${sIdx + 1}</span>
              <div class="stepper">
                <button onclick="stepSetValue('${cfg.id}', ${sIdx}, 'reps', -5)" class="step-btn">-</button>
                <div class="step-val-wrap">
                  <input type="number" inputmode="numeric" placeholder="${repPh}" value="${escapeHtml(setObj.reps)}" onchange="updateSetField('${cfg.id}', ${sIdx}, 'reps', this.value)" class="step-input" />
                  <div class="step-unit">Vasak s</div>
                </div>
                <button onclick="stepSetValue('${cfg.id}', ${sIdx}, 'reps', 5)" class="step-btn">+</button>
              </div>
              <div class="stepper">
                <button onclick="stepSetValue('${cfg.id}', ${sIdx}, 'rightSec', -5)" class="step-btn">-</button>
                <div class="step-val-wrap">
                  <input type="number" inputmode="numeric" placeholder="${repPh}" value="${escapeHtml(setObj.rightSec || '')}" onchange="updateSetField('${cfg.id}', ${sIdx}, 'rightSec', this.value)" class="step-input" />
                  <div class="step-unit">Parem s</div>
                </div>
                <button onclick="stepSetValue('${cfg.id}', ${sIdx}, 'rightSec', 5)" class="step-btn">+</button>
              </div>
              <button onclick="toggleSetComplete('${cfg.id}', ${sIdx}, ${cfg.restSec}, '${safeName}')" class="check-btn">✓</button>
            </div>
          `;
        } else {
          const repStep = cfg.isPlank ? 5 : 1;
          setsRowsHtml += `
            <div class="set-row tabular ${setObj.done ? 'done' : ''}">
              <span class="set-num">${sIdx + 1}</span>
              <div class="stepper">
                <button onclick="stepSetValue('${cfg.id}', ${sIdx}, 'kg', -2.5)" class="step-btn">-</button>
                <div class="step-val-wrap">
                  <input type="number" step="0.5" inputmode="decimal" placeholder="${kgPh}" value="${escapeHtml(setObj.kg)}" onchange="updateSetField('${cfg.id}', ${sIdx}, 'kg', this.value)" class="step-input" />
                  <div class="step-unit">kg</div>
                </div>
                <button onclick="stepSetValue('${cfg.id}', ${sIdx}, 'kg', 2.5)" class="step-btn">+</button>
              </div>
              <div class="stepper">
                <button onclick="stepSetValue('${cfg.id}', ${sIdx}, 'reps', -${repStep})" class="step-btn">-</button>
                <div class="step-val-wrap">
                  <input type="number" inputmode="numeric" placeholder="${repPh}" value="${escapeHtml(setObj.reps)}" onchange="updateSetField('${cfg.id}', ${sIdx}, 'reps', this.value)" class="step-input" />
                  <div class="step-unit">${cfg.isPlank ? 'sek' : 'kord'}</div>
                </div>
                <button onclick="stepSetValue('${cfg.id}', ${sIdx}, 'reps', ${repStep})" class="step-btn">+</button>
              </div>
              <button onclick="toggleSetComplete('${cfg.id}', ${sIdx}, ${cfg.restSec}, '${safeName}')" class="check-btn">✓</button>
            </div>
          `;
        }
      }

      const rirOptions = ['0', '1', '2', '3', '4', 'asend'];
      const rirPillsHtml = rirOptions.map(rVal => {
        const isSel = String(exLog.rir) === rVal;
        return `<button onclick="updateExerciseMeta('${cfg.id}', 'rir', '${rVal}')" class="chip ${isSel ? 'active' : ''}">${rVal}</button>`;
      }).join('');

      card.innerHTML = `
        <div class="row-start">
          <div style="min-width:0;">
            <div style="font-size:13px;font-weight:700;">${exIdx + 1}. ${escapeHtml(cfg.name)}</div>
            <div class="text-dim" style="font-size:11px;margin-top:2px;">
              <strong class="text-muted">${displaySetsCount} × ${escapeHtml(cfg.repRange)}</strong> • Tempo: ${escapeHtml(cfg.tempo || 'kontrollitud')}
            </div>
          </div>
          <button onclick="startRestTimer(${cfg.restSec}, '${cfg.name.replace(/'/g, "\\'")}')" class="btn-xs" style="flex-shrink:0;">
            Paus ${escapeHtml(cfg.restLabel)}
          </button>
        </div>

        <div class="agent-strip ${stripClass}">
          <div class="row-between">
            <div class="agent-title">${escapeHtml(liveInfo.targetHeadline)}</div>
            ${liveInfo.hasSuggestion && !isExComplete ? `
              <button onclick="applyAgentTarget('${cfg.id}', '${liveInfo.suggestedKg}', '${liveInfo.suggestedReps}')" class="btn-xs" style="flex-shrink:0;">
                Täida siht
              </button>
            ` : ''}
          </div>
          <div class="agent-detail tabular">${escapeHtml(liveInfo.prevSummary)}</div>
          ${liveInfo.liveFeedback ? `<div class="agent-detail ${liveInfo.statusTone === 'warn' ? 'text-warn' : 'text-ok'}" style="font-weight:600;margin-top:3px;">${escapeHtml(liveInfo.liveFeedback)}</div>` : ''}
          ${liveInfo.noteInsight ? `<div class="agent-detail text-warn" style="margin-top:3px;">${escapeHtml(liveInfo.noteInsight)}</div>` : ''}
        </div>

        <div class="row-between" style="flex-wrap:wrap;margin-bottom:8px;">
          <div style="display:flex;flex-wrap:wrap;gap:4px;">${variantsHtml}</div>
          <div style="display:flex;gap:4px;margin-left:auto;">
            <button onclick="removePlannedSet('${cfg.id}')" class="btn-xs text-muted">- Seeria</button>
            <button onclick="addPlannedSet('${cfg.id}')" class="btn-xs">+ Seeria</button>
          </div>
        </div>

        <div class="stack-sm">
          ${setsRowsHtml}
        </div>

        <div style="margin-top:10px;padding-top:8px;border-top:1px solid var(--border);" class="stack-sm">
          <div class="row-between" style="flex-wrap:wrap;">
            <span class="text-muted" style="font-size:11px;">Viimase seeria RIR:</span>
            <div style="display:flex;gap:4px;flex-wrap:wrap;">${rirPillsHtml}</div>
          </div>
          <input type="text" class="input" placeholder="Märkus (nt rihmad, masina seadistus...)" value="${escapeHtml(exLog.note || '')}" onchange="updateExerciseMeta('${cfg.id}', 'note', this.value)" />
        </div>
      `;
      cardsContainer.appendChild(card);
    });
  }

  // Custom / Free-form Section
  const weekendImporter = document.getElementById('weekendTemplateImporter');
  weekendImporter.classList.toggle('hidden', !isWeekend);
  document.getElementById('customSectionTitle').textContent = isWeekend
    ? `${dayMeta.fullTitle.split('—')[0].trim()} — Vabas vormis treening`
    : 'Lisaharjutused vabas vormis';

  const customContainer = document.getElementById('customExercisesContainer');
  customContainer.innerHTML = '';

  (session.customExercises || []).forEach((ce, cIdx) => {
    const card = document.createElement('div');
    card.className = 'subcard stack-sm';

    const cSetsHtml = ce.sets.map((sObj, sIdx) => `
      <div class="set-row tabular ${sObj.done ? 'done' : ''}">
        <span class="set-num">${sIdx + 1}</span>
        <div class="stepper">
          <button onclick="stepCustomSetValue('${ce.id}', ${sIdx}, 'kg', -2.5)" class="step-btn">-</button>
          <div class="step-val-wrap">
            <input type="number" step="0.5" inputmode="decimal" placeholder="0" value="${escapeHtml(sObj.kg)}" onchange="updateCustomSetField('${ce.id}', ${sIdx}, 'kg', this.value)" class="step-input" />
            <div class="step-unit">kg</div>
          </div>
          <button onclick="stepCustomSetValue('${ce.id}', ${sIdx}, 'kg', 2.5)" class="step-btn">+</button>
        </div>
        <div class="stepper">
          <button onclick="stepCustomSetValue('${ce.id}', ${sIdx}, 'reps', -1)" class="step-btn">-</button>
          <div class="step-val-wrap">
            <input type="number" inputmode="numeric" placeholder="10" value="${escapeHtml(sObj.reps)}" onchange="updateCustomSetField('${ce.id}', ${sIdx}, 'reps', this.value)" class="step-input" />
            <div class="step-unit">kord / s</div>
          </div>
          <button onclick="stepCustomSetValue('${ce.id}', ${sIdx}, 'reps', 1)" class="step-btn">+</button>
        </div>
        <button onclick="toggleCustomSetDone('${ce.id}', ${sIdx})" class="check-btn">✓</button>
      </div>
    `).join('');

    card.innerHTML = `
      <div class="row-between">
        <span style="font-size:12px;font-weight:700;">${cIdx + 1}. ${escapeHtml(ce.name)}</span>
        <div style="display:flex;gap:4px;">
          <button onclick="removeCustomSet('${ce.id}')" class="btn-xs text-muted">-S</button>
          <button onclick="addCustomSet('${ce.id}')" class="btn-xs">+S</button>
          <button onclick="deleteCustomExercise('${ce.id}')" class="btn-xs text-danger">✕</button>
        </div>
      </div>
      <div class="stack-sm">${cSetsHtml}</div>
      <input type="text" class="input" placeholder="Märkus harjutuse juurde..." value="${escapeHtml(ce.note || '')}" onchange="updateCustomExerciseNote('${ce.id}', this.value)" />
    `;
    customContainer.appendChild(card);
  });
}

function updateSetField(exId, setIdx, field, val) {
  const session = getSessionData(state.activeWeek, state.activeWorkoutDay);
  const exLog = session.exercises[exId];
  exLog.sets[setIdx][field] = val;

  if (field === 'kg' && val !== '') {
    for (let i = setIdx + 1; i < exLog.sets.length; i++) {
      if (exLog.sets[i] && exLog.sets[i].kg === '' && !exLog.sets[i].done) {
        exLog.sets[i].kg = val;
      }
    }
  }
  if (field === 'reps' && exId === 'N6' && state.activeWeek >= 5 && exLog.sets[setIdx].rightSec === '') {
    exLog.sets[setIdx].rightSec = val;
  }
  saveState();
  renderWorkoutTab();
}

function stepSetValue(exId, setIdx, field, delta) {
  const session = getSessionData(state.activeWeek, state.activeWorkoutDay);
  const exLog = session.exercises[exId];
  const exIdx = window.WORKOUT_DAYS[state.activeWorkoutDay].exercises.findIndex(e => e.id === exId);
  const cfg = getExerciseConfig(state.activeWorkoutDay, exIdx, state.activeWeek);
  const count = getActiveSetsCountForExercise(session, cfg);
  const liveInfo = window.TrennAgent.analyzeExerciseLive(state, state.activeWeek, state.activeWorkoutDay, cfg, exLog, count);

  let cur = exLog.sets[setIdx][field];
  if (cur === '' || cur === null || cur === undefined) {
    if (setIdx > 0 && exLog.sets[setIdx - 1][field] !== '') {
      cur = Number(exLog.sets[setIdx - 1][field]);
    } else if (field === 'kg' && liveInfo.suggestedKg !== '') {
      cur = Number(liveInfo.suggestedKg);
    } else if ((field === 'reps' || field === 'rightSec') && liveInfo.suggestedReps !== '') {
      cur = Number(liveInfo.suggestedReps);
    } else {
      cur = field === 'kg' ? (cfg.defaultZeroWeight ? 0 : 20) : cfg.minRep;
    }
  } else {
    cur = Number(cur) + delta;
  }
  if (cur < 0) cur = 0;
  cur = Math.round(cur * 10) / 10;
  updateSetField(exId, setIdx, field, String(cur));
}

function toggleSetComplete(exId, setIdx, restSec, exName) {
  const session = getSessionData(state.activeWeek, state.activeWorkoutDay);
  const exLog = session.exercises[exId];
  const exIdx = window.WORKOUT_DAYS[state.activeWorkoutDay].exercises.findIndex(e => e.id === exId);
  const cfg = getExerciseConfig(state.activeWorkoutDay, exIdx, state.activeWeek);
  const count = getActiveSetsCountForExercise(session, cfg);
  const liveInfo = window.TrennAgent.analyzeExerciseLive(state, state.activeWeek, state.activeWorkoutDay, cfg, exLog, count);

  const setObj = exLog.sets[setIdx];
  setObj.done = !setObj.done;

  if (setObj.done) {
    if (session.skipped) session.skipped = false;
    if (setObj.kg === '') {
      if (setIdx > 0 && exLog.sets[setIdx - 1].kg !== '') setObj.kg = exLog.sets[setIdx - 1].kg;
      else if (liveInfo.suggestedKg !== '') setObj.kg = liveInfo.suggestedKg;
      else if (cfg.defaultZeroWeight) setObj.kg = '0';
    }
    if (setObj.reps === '') {
      if (setIdx > 0 && exLog.sets[setIdx - 1].reps !== '') setObj.reps = exLog.sets[setIdx - 1].reps;
      else if (liveInfo.suggestedReps !== '') setObj.reps = liveInfo.suggestedReps;
      else setObj.reps = String(cfg.minRep);
    }
    if (cfg.isSidePlank && (!setObj.rightSec || setObj.rightSec === '')) {
      setObj.rightSec = setObj.reps;
    }
    if (!session.completedDate) {
      session.completedDate = formatDateISO(new Date());
    }
    if (!stopwatchRunning && stopwatchSeconds === 0) {
      toggleWorkoutStopwatch();
    }
    startRestTimer(restSec, `${exName} (${setIdx + 1}. seeria)`);
  }

  saveState();
  renderHeader();
  renderWorkoutTab();
}

function selectExerciseVariant(exId, variantName) {
  const session = getSessionData(state.activeWeek, state.activeWorkoutDay);
  session.exercises[exId].variant = variantName;
  saveState();
  renderWorkoutTab();
}

function updateExerciseMeta(exId, field, value) {
  const session = getSessionData(state.activeWeek, state.activeWorkoutDay);
  session.exercises[exId][field] = value;
  saveState();
  renderWorkoutTab();
}

function updateSessionMeta(field, value) {
  const session = getSessionData(state.activeWeek, state.activeWorkoutDay);
  session[field] = value;
  if (field === 'freeFormLog' && value.trim() !== '' && !session.completedDate) {
    session.completedDate = formatDateISO(new Date());
  }
  saveState();
  renderHeader();
}

function copyAllPreviousWeekWeights() {
  const dayMeta = window.WORKOUT_DAYS[state.activeWorkoutDay];
  const session = getSessionData(state.activeWeek, state.activeWorkoutDay);
  let count = 0;
  dayMeta.exercises.forEach(ex => {
    const prev = window.TrennAgent.findPreviousPerformance(state, state.activeWeek, state.activeWorkoutDay, ex.id);
    if (prev) {
      prev.validSets.forEach((ps, idx) => {
        if (!session.exercises[ex.id].sets[idx]) {
          session.exercises[ex.id].sets[idx] = { kg: '', reps: '', rightSec: '', done: false };
        }
        session.exercises[ex.id].sets[idx].kg = ps.kg;
        session.exercises[ex.id].sets[idx].reps = ps.reps;
        session.exercises[ex.id].sets[idx].rightSec = ps.rightSec || '';
      });
      if (prev.log.variant) session.exercises[ex.id].variant = prev.log.variant;
      count++;
    }
  });
  if (count > 0) {
    saveState();
    renderWorkoutTab();
    showToast(`${count} harjutuse eelmise korra näitajad kopeeritud`);
  } else {
    showToast('Varasemaid tulemusi ei leitud');
  }
}

// Custom Exercises
function addCustomExercise(prefillName = '', prefillSetsCount = 3, prefillRepHint = '') {
  const inputEl = document.getElementById('newCustomExInput');
  const name = (prefillName || (inputEl ? inputEl.value : '')).trim();
  if (!name) {
    showToast('Sisesta harjutuse nimi');
    if (inputEl) inputEl.focus();
    return;
  }
  const session = getSessionData(state.activeWeek, state.activeWorkoutDay);
  const setsArr = [];
  for (let i = 0; i < Math.max(1, prefillSetsCount || 3); i++) {
    setsArr.push({ kg: '0', reps: prefillRepHint ? String(prefillRepHint) : '', done: false });
  }
  session.customExercises.push({
    id: 'cust_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
    name, note: '', sets: setsArr
  });
  if (!prefillName && inputEl) inputEl.value = '';
  if (session.skipped) session.skipped = false;
  saveState();
  renderHeader();
  renderWorkoutTab();
}

function importPlannedDayToCustom(sourceDayCode) {
  const srcMeta = window.WORKOUT_DAYS[sourceDayCode];
  if (!srcMeta || !srcMeta.exercises.length) return;
  const session = getSessionData(state.activeWeek, state.activeWorkoutDay);
  srcMeta.exercises.forEach((_, idx) => {
    const cfg = getExerciseConfig(sourceDayCode, idx, state.activeWeek);
    if (cfg.targetSets > 0) {
      const setsArr = [];
      for (let i = 0; i < cfg.targetSets; i++) {
        setsArr.push({ kg: cfg.defaultZeroWeight ? '0' : '', reps: '', done: false });
      }
      session.customExercises.push({
        id: 'cust_' + Date.now() + '_' + idx + '_' + Math.floor(Math.random() * 1000),
        name: `${cfg.name} (${cfg.repRange})`,
        note: '',
        sets: setsArr
      });
    }
  });
  if (session.skipped) session.skipped = false;
  saveState();
  renderHeader();
  renderWorkoutTab();
  showToast(`${srcMeta.shortTitle} harjutused lisatud`);
}

function addCustomSet(customExId) {
  const session = getSessionData(state.activeWeek, state.activeWorkoutDay);
  const ex = session.customExercises.find(c => c.id === customExId);
  if (!ex) return;
  const last = ex.sets.length > 0 ? ex.sets[ex.sets.length - 1] : { kg: '0', reps: '' };
  ex.sets.push({ kg: last.kg !== undefined ? last.kg : '0', reps: last.reps || '', done: false });
  saveState();
  renderWorkoutTab();
}

function removeCustomSet(customExId) {
  const session = getSessionData(state.activeWeek, state.activeWorkoutDay);
  const ex = session.customExercises.find(c => c.id === customExId);
  if (!ex || ex.sets.length <= 1) return;
  ex.sets.pop();
  saveState();
  renderWorkoutTab();
}

function deleteCustomExercise(customExId) {
  const session = getSessionData(state.activeWeek, state.activeWorkoutDay);
  session.customExercises = session.customExercises.filter(c => c.id !== customExId);
  saveState();
  renderHeader();
  renderWorkoutTab();
}

function updateCustomSetField(customExId, setIdx, field, val) {
  const session = getSessionData(state.activeWeek, state.activeWorkoutDay);
  const ex = session.customExercises.find(c => c.id === customExId);
  if (!ex || !ex.sets[setIdx]) return;
  ex.sets[setIdx][field] = val;
  if (field === 'kg' && val !== '') {
    for (let i = setIdx + 1; i < ex.sets.length; i++) {
      if (ex.sets[i].kg === '') ex.sets[i].kg = val;
    }
  }
  saveState();
  renderHeader();
  renderWorkoutTab();
}

function stepCustomSetValue(customExId, setIdx, field, delta) {
  const session = getSessionData(state.activeWeek, state.activeWorkoutDay);
  const ex = session.customExercises.find(c => c.id === customExId);
  if (!ex || !ex.sets[setIdx]) return;
  let cur = ex.sets[setIdx][field];
  if (cur === '' || cur === null || cur === undefined) {
    cur = setIdx > 0 && ex.sets[setIdx - 1][field] !== '' ? Number(ex.sets[setIdx - 1][field]) : (field === 'kg' ? 0 : 10);
  } else {
    cur = Number(cur) + delta;
  }
  if (cur < 0) cur = 0;
  cur = Math.round(cur * 10) / 10;
  updateCustomSetField(customExId, setIdx, field, String(cur));
}

function toggleCustomSetDone(customExId, setIdx) {
  const session = getSessionData(state.activeWeek, state.activeWorkoutDay);
  const ex = session.customExercises.find(c => c.id === customExId);
  if (!ex || !ex.sets[setIdx]) return;
  const setObj = ex.sets[setIdx];
  setObj.done = !setObj.done;
  if (setObj.done) {
    if (setObj.kg === '') setObj.kg = setIdx > 0 && ex.sets[setIdx - 1].kg !== '' ? ex.sets[setIdx - 1].kg : '0';
    if (setObj.reps === '') setObj.reps = setIdx > 0 && ex.sets[setIdx - 1].reps !== '' ? ex.sets[setIdx - 1].reps : '10';
    if (!session.completedDate) session.completedDate = formatDateISO(new Date());
    if (session.skipped) session.skipped = false;
    if (!stopwatchRunning && stopwatchSeconds === 0) toggleWorkoutStopwatch();
    startRestTimer(90, `${ex.name} (${setIdx + 1}. seeria)`);
  }
  saveState();
  renderHeader();
  renderWorkoutTab();
}

function updateCustomExerciseNote(customExId, val) {
  const session = getSessionData(state.activeWeek, state.activeWorkoutDay);
  const ex = session.customExercises.find(c => c.id === customExId);
  if (ex) { ex.note = val; saveState(); }
}

// ====================================================
// TAB 2: REAALAJA TREENINGUAGENT (DETERMINISTIC + GEMINI API)
// ====================================================
function renderAgentTab() {
  // 1. Next Workout Prescription Card
  const nextTarget = window.TrennAgent.findNextUncompletedWorkout(state);
  const nw = nextTarget.week;
  const nd = nextTarget.dayCode;
  const dm = window.WORKOUT_DAYS[nd];
  const sess = getSessionData(nw, nd);

  const nextListHtml = dm.exercises.map((ex, idx) => {
    const cfg = getExerciseConfig(nd, idx, nw);
    const count = getActiveSetsCountForExercise(sess, cfg);
    if (count === 0) return '';
    const info = window.TrennAgent.analyzeExerciseLive(state, nw, nd, cfg, sess.exercises[cfg.id], count);
    return `
      <div class="subcard row-between tabular">
        <div style="min-width:0;">
          <div style="font-size:12px;font-weight:700;">${idx + 1}. ${escapeHtml(cfg.name)}</div>
          <div class="text-muted" style="font-size:11px;margin-top:2px;">${escapeHtml(info.targetHeadline)}</div>
        </div>
        <span class="badge ${info.statusTone === 'up' ? 'badge-ok' : ''}" style="flex-shrink:0;">
          ${count}×${info.suggestedKg ? `${info.suggestedKg}kg` : cfg.repRange}
        </span>
      </div>
    `;
  }).join('');

  document.getElementById('agentNextWorkoutCard').innerHTML = `
    <div class="row-between" style="margin-bottom:8px;">
      <div>
        <div class="text-dim" style="font-size:10px;font-weight:700;text-transform:uppercase;">Järgmine kavajärgne trenn</div>
        <div style="font-size:14px;font-weight:700;">Nädal ${nw} • ${escapeHtml(dm.fullTitle)}</div>
      </div>
      <button onclick="applyAllDayTargets(${nw}, '${nd}')" class="btn btn-primary" style="font-size:11px;padding:7px 10px;">
        Ava & täida sihid
      </button>
    </div>
    <div class="stack-sm">${nextListHtml}</div>
  `;

  // 2. Weekly Muscle Volume Audit (Pick latest week that has workouts, or activeWeek)
  let volWeek = state.activeWeek;
  const curVol = window.TrennAgent.computeWeeklyMuscleVolume(state, volWeek);
  const totalCurSets = Object.values(curVol).reduce((a, b) => a + b, 0);
  if (totalCurSets === 0 && volWeek > 1) {
    for (let w = volWeek - 1; w >= 1; w--) {
      const vTest = window.TrennAgent.computeWeeklyMuscleVolume(state, w);
      if (Object.values(vTest).reduce((a, b) => a + b, 0) > 0) {
        volWeek = w;
        break;
      }
    }
  }
  const volMap = window.TrennAgent.computeWeeklyMuscleVolume(state, volWeek);

  const volRowsHtml = Object.entries(window.MUSCLE_LABELS).map(([mKey, meta]) => {
    const setsDone = volMap[mKey] || 0;
    const pct = Math.min(100, Math.round((setsDone / meta.optMax) * 100));
    const isOk = setsDone >= meta.optMin;
    return `
      <div style="margin-bottom:7px;">
        <div class="row-between tabular" style="font-size:11px;margin-bottom:3px;">
          <span style="font-weight:600;">${escapeHtml(meta.name)}</span>
          <span class="${isOk ? 'text-ok' : 'text-muted'}">${setsDone} seeriat (siht ${meta.optMin}–${meta.optMax})</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${pct}%;background:${isOk ? 'var(--ok)' : '#71717a'};"></div>
        </div>
      </div>
    `;
  }).join('');

  document.getElementById('agentVolumeAuditCard').innerHTML = `
    <div class="row-between" style="margin-bottom:8px;">
      <div style="font-size:13px;font-weight:700;">Lihasgruppide nädalamaht (Nädal ${volWeek})</div>
      <span class="badge">Kava + vaba vorm</span>
    </div>
    <div>${volRowsHtml}</div>
  `;

  // 3. Strength Progression & Bottlenecks
  const highlights = window.TrennAgent.generateProgressionHighlights(state);
  const gainers = highlights.filter(h => h.diffKg > 0 || h.diffE1Pct > 0).sort((a, b) => b.diffE1Pct - a.diffE1Pct).slice(0, 6);

  const gainersHtml = gainers.length > 0 ? gainers.map(g => `
    <div class="subcard row-between tabular">
      <div style="min-width:0;">
        <div style="font-size:12px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(g.name)}</div>
        <div class="text-dim" style="font-size:10px;">N${g.first.w}: ${g.first.topKg}kg×${g.first.topReps} → N${g.latest.w}: ${g.latest.topKg}kg×${g.latest.topReps}</div>
      </div>
      <span class="badge badge-ok" style="flex-shrink:0;">
        ${g.diffKg > 0 ? `+${g.diffKg} kg` : `+${g.diffE1Pct}%`}
      </span>
    </div>
  `).join('') : '<div class="text-muted" style="font-size:12px;">Andmed kogunevad pärast 2. treeningnädalat.</div>';

  document.getElementById('agentStrengthCard').innerHTML = `
    <div style="font-size:13px;font-weight:700;margin-bottom:8px;">Tugevaimad edasiminekud tsüklis</div>
    <div class="stack-sm">${gainersHtml}</div>
  `;

  // 4. Nutrition, Weight & Technique Diagnostics
  const diagList = window.TrennAgent.diagnoseNutritionAndRecovery(state);
  document.getElementById('agentDiagnosticsCard').innerHTML = `
    <div style="font-size:13px;font-weight:700;margin-bottom:8px;">Kaalu, taastumise ja tehnika diagnostika</div>
    <div class="stack-sm">
      ${diagList.map(d => `
        <div class="subcard ${d.tone === 'warn' ? 'card-warn' : (d.tone === 'ok' ? 'card-ok' : '')}">
          <div style="font-size:12px;font-weight:700;">${escapeHtml(d.title)}</div>
          <div class="text-muted" style="font-size:11px;margin-top:3px;line-height:1.4;">${escapeHtml(d.detail)}</div>
        </div>
      `).join('')}
    </div>
  `;

  // 5. Live Gemini Coach Chat UI
  document.getElementById('geminiApiKeyInput').value = state.settings.geminiApiKey || '';
  renderAgentChatMessages();
}

function saveGeminiApiKey(val) {
  state.settings.geminiApiKey = (val || '').trim();
  saveState();
  showToast(state.settings.geminiApiKey ? 'Gemini API võti salvestatud lokaalselt' : 'API võti eemaldatud');
}

function renderAgentChatMessages() {
  const box = document.getElementById('agentChatMessages');
  if (!box) return;
  const hist = state.agentChatHistory || [];
  if (hist.length === 0) {
    box.innerHTML = `<div class="text-dim" style="font-size:11px;">Küsi agendilt harjutuste asendusi, tehnikat või nädala analüüsi. Ilma API võtmeta vastab lokaalne reeglimootor; Gemini API võtmega vastab mudel otse sinu treeningandmete pealt.</div>`;
    return;
  }
  box.innerHTML = hist.slice(-10).map(msg => `
    <div class="${msg.role === 'user' ? 'chat-bubble-user' : 'chat-bubble-ai'}">${escapeHtml(msg.text)}</div>
  `).join('');
  box.scrollTop = box.scrollHeight;
}

function buildLocalFallbackAnswer(question) {
  const q = question.toLowerCase();
  const nextT = window.TrennAgent.findNextUncompletedWorkout(state);
  const diag = window.TrennAgent.diagnoseNutritionAndRecovery(state);

  if (q.includes('asend') || q.includes('bench') || q.includes('lamades')) {
    return 'Lamades surumise parimad 1:1 asendused esmaspäeval on hantlitega lamades surumine (sügavam venitus, õlasõbralik) või rinna trenažöör (Chest Press). Saad need valida otse harjutuse kaardilt.';
  }
  if (q.includes('kaal') || q.includes('toit') || q.includes('97')) {
    return diag.map(d => `• ${d.title}: ${d.detail}`).join('\n\n');
  }
  if (q.includes('rdl') || q.includes('jõutõmme') || q.includes('haare')) {
    return 'Sinu N3 märkus näitab, et Rumeenia jõutõmbes (60 kg) väsivad käed enne tagareit. Kasuta tõsterihmasid (lifting straps) — nii saad tagareie ja tuhara koormuse viia 65–75 kg peale ilma haarde taha jäämata.';
  }
  return `Lokaalne ülevaade: sinu järgmine trenn on Nädal ${nextT.week} (${window.WORKOUT_DAYS[nextT.dayCode].fullTitle}). Vaata ülalolevalt kaardilt täpseid sihtraskusi või lisa seadetes Gemini API võti vabavormiliseks AI-vestluseks.`;
}

async function askAgentQuestion(prefillText = '') {
  const input = document.getElementById('agentChatInput');
  const question = (prefillText || (input ? input.value : '')).trim();
  if (!question) return;
  if (!prefillText && input) input.value = '';

  if (!Array.isArray(state.agentChatHistory)) state.agentChatHistory = [];
  state.agentChatHistory.push({ role: 'user', text: question });
  renderAgentChatMessages();

  const apiKey = (state.settings.geminiApiKey || '').trim();
  if (!apiKey) {
    const localAns = buildLocalFallbackAnswer(question);
    state.agentChatHistory.push({ role: 'ai', text: localAns });
    saveState();
    renderAgentChatMessages();
    return;
  }

  state.agentChatHistory.push({ role: 'ai', text: 'Analüüsin sinu treeningpäevikut...' });
  renderAgentChatMessages();

  try {
    const contextReport = buildChatReportText('all').slice(0, 14000);
    const systemPrompt = `Sa oled konkreetne, asjalik jõusaali- ja taastumistreener. Kasutaja (23a, 192cm, eesmärk 93–97 kg ja lihasmass + võitlusvalmidus) treeningulogi on allpool. Vasta eesti keeles, lühidalt ja täpsete numbritega.\n\nANDMED:\n${contextReport}`;

    const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: `${systemPrompt}\n\nKÜSIMUS: ${question}` }] }]
      })
    });
    const data = await resp.json();
    state.agentChatHistory.pop();
    if (data && data.candidates && data.candidates[0]?.content?.parts?.[0]?.text) {
      state.agentChatHistory.push({ role: 'ai', text: data.candidates[0].content.parts[0].text.trim() });
    } else {
      const errMsg = data?.error?.message || 'API vastus puudub';
      state.agentChatHistory.push({ role: 'ai', text: `API tõrge (${errMsg}). Lokaalne vastus:\n` + buildLocalFallbackAnswer(question) });
    }
  } catch (err) {
    state.agentChatHistory.pop();
    state.agentChatHistory.push({ role: 'ai', text: 'Ühendus puudub (offline). Lokaalne vastus:\n' + buildLocalFallbackAnswer(question) });
  }
  saveState();
  renderAgentChatMessages();
}

function clearAgentChat() {
  state.agentChatHistory = [];
  saveState();
  renderAgentChatMessages();
}

// ====================================================
// REST TIMER & STOPWATCH
// ====================================================
function startRestTimer(seconds, label = 'Puhkepaus') {
  if (restTimerInterval) clearInterval(restTimerInterval);
  restTimerTotal = seconds;
  restTimerRemaining = seconds;
  restTimerPaused = false;
  restTimerLabelText = label;

  document.getElementById('restTimerCard').classList.remove('timer-finished');
  updateRestTimerUI();
  restTimerInterval = setInterval(() => {
    if (!restTimerPaused) {
      restTimerRemaining--;
      if (restTimerRemaining <= 0) {
        restTimerRemaining = 0;
        clearInterval(restTimerInterval);
        restTimerInterval = null;
        playTimerBeep();
        document.getElementById('restTimerCard').classList.add('timer-finished');
        document.getElementById('restTimerStatusLabel').textContent = 'Paus läbi — alusta seeriat';
        showToast('Puhkepaus on läbi');
      }
      updateRestTimerUI();
    }
  }, 1000);
}

function toggleRestTimerPause() {
  if (!restTimerInterval && restTimerRemaining === 0) {
    startRestTimer(90, 'Paus 90 s');
    return;
  }
  restTimerPaused = !restTimerPaused;
  updateRestTimerUI();
}

function adjustRestTimer(deltaSec) {
  if (!restTimerInterval && restTimerRemaining === 0) {
    startRestTimer(Math.max(15, 60 + deltaSec), 'Puhkepaus');
    return;
  }
  restTimerRemaining = Math.max(0, restTimerRemaining + deltaSec);
  restTimerTotal = Math.max(restTimerTotal, restTimerRemaining);
  updateRestTimerUI();
}

function stopRestTimer() {
  if (restTimerInterval) clearInterval(restTimerInterval);
  restTimerInterval = null;
  restTimerRemaining = 0;
  restTimerTotal = 0;
  document.getElementById('restTimerCard').classList.remove('timer-finished');
  document.getElementById('restTimerCountdown').textContent = '00:00';
  document.getElementById('restTimerStatusLabel').textContent = 'Puhkepaus';
  document.getElementById('restTimerProgress').style.width = '0%';
  document.getElementById('restTimerPlayPauseBtn').textContent = '▶';
}

function updateRestTimerUI() {
  const mins = String(Math.floor(restTimerRemaining / 60)).padStart(2, '0');
  const secs = String(restTimerRemaining % 60).padStart(2, '0');
  document.getElementById('restTimerCountdown').textContent = `${mins}:${secs}`;
  document.getElementById('restTimerStatusLabel').textContent = restTimerPaused ? 'Pausil' : restTimerLabelText;
  document.getElementById('restTimerPlayPauseBtn').textContent = restTimerPaused ? '▶' : '⏸';
  const pct = restTimerTotal > 0 ? Math.round(((restTimerTotal - restTimerRemaining) / restTimerTotal) * 100) : 0;
  document.getElementById('restTimerProgress').style.width = `${pct}%`;
}

function toggleWorkoutStopwatch() {
  const btn = document.getElementById('toggleStopwatchBtn');
  if (stopwatchRunning) {
    clearInterval(stopwatchInterval);
    stopwatchRunning = false;
    btn.textContent = 'Jätka';
    const mins = Math.max(1, Math.round(stopwatchSeconds / 60));
    updateSessionMeta('durationMin', String(mins));
    renderWorkoutTab();
    showToast(`Kestus (${mins} min) salvestatud`);
  } else {
    stopwatchRunning = true;
    btn.textContent = 'Stopp';
    stopwatchInterval = setInterval(() => {
      stopwatchSeconds++;
      const m = String(Math.floor(stopwatchSeconds / 60)).padStart(2, '0');
      const s = String(stopwatchSeconds % 60).padStart(2, '0');
      document.getElementById('workoutStopwatchDisplay').textContent = `${m}:${s}`;
    }, 1000);
  }
}

function resetWorkoutStopwatch() {
  if (stopwatchInterval) clearInterval(stopwatchInterval);
  stopwatchRunning = false;
  stopwatchSeconds = 0;
  document.getElementById('workoutStopwatchDisplay').textContent = '00:00';
  document.getElementById('toggleStopwatchBtn').textContent = 'Start';
}

// ====================================================
// TAB 3: PÄEVIK & TOIT
// ====================================================
function getDiaryEntry(week, dayIdx) {
  const key = `W${week}_D${dayIdx}`;
  if (!state.diary[key]) {
    state.diary[key] = {
      weight: '', sleep: '', feeling: '', powderGrams: '',
      creatine: false, mollerMl: 0, mealsChecked: {}, mealNotes: {},
      foodTags: [], foodFreeText: '', note: ''
    };
  }
  const entry = state.diary[key];
  if (entry.mollerMl === undefined) entry.mollerMl = 0;
  if (!entry.mealsChecked) entry.mealsChecked = {};
  if (!entry.mealNotes) entry.mealNotes = {};
  if (!Array.isArray(entry.foodTags)) entry.foodTags = [];
  if (entry.foodFreeText === undefined) entry.foodFreeText = '';
  return entry;
}

function renderDiaryTab() {
  const week = state.activeWeek;
  const dayIdx = state.activeDiaryDayIndex;
  const entry = getDiaryEntry(week, dayIdx);
  const dayInfo = window.ALL_DAYS_WEEK[dayIdx];
  const dateObj = getDateForWeekAndDay(week, dayIdx);

  const bar = document.getElementById('diaryDaySelector');
  bar.innerHTML = '';
  let weighInsThisWeek = 0;
  let weightSum = 0;

  window.ALL_DAYS_WEEK.forEach(d => {
    const dEntry = getDiaryEntry(week, d.index);
    if (dEntry.weight !== '' && !isNaN(Number(dEntry.weight))) {
      weighInsThisWeek++;
      weightSum += Number(dEntry.weight);
    }
    const isSelected = d.index === dayIdx;
    const hasMeals = Object.values(dEntry.mealsChecked || {}).some(Boolean) || (dEntry.foodTags && dEntry.foodTags.length > 0);
    const hasData = dEntry.weight !== '' || dEntry.sleep !== '' || hasMeals || dEntry.creatine;

    const btn = document.createElement('button');
    btn.onclick = () => {
      state.activeDiaryDayIndex = d.index;
      state.activeWorkoutDay = d.code;
      saveState();
      renderAll();
    };
    btn.className = `pill-btn tabular ${isSelected ? 'active' : ''}`;
    btn.innerHTML = `
      <span class="pill-main">${d.code}</span>
      <span class="pill-sub ${!isSelected && hasData ? 'text-ok' : ''}">${dEntry.weight ? dEntry.weight : (hasData ? '•' : '—')}</span>
    `;
    bar.appendChild(btn);
  });

  document.getElementById('diaryHeaderTitle').textContent = `${dayInfo.name}, ${formatDateEE(dateObj)}`;
  document.getElementById('diaryHeaderSub').textContent = `Nädal ${week} • ${dayInfo.workout}`;

  const weighBadge = document.getElementById('weighInCountBadge');
  weighBadge.textContent = `${weighInsThisWeek} / 3 kaalumist`;
  weighBadge.className = `badge tabular ${weighInsThisWeek >= 3 ? 'badge-ok' : ''}`;

  const avgWeightStr = weighInsThisWeek > 0 ? (weightSum / weighInsThisWeek).toFixed(2) : '—';
  document.getElementById('weekAvgWeightBadge').textContent = `Keskm: ${avgWeightStr}`;

  document.getElementById('diaryWeightInput').value = entry.weight;
  document.getElementById('diarySleepInput').value = entry.sleep;
  document.getElementById('diaryFoodFreeTextInput').value = entry.foodFreeText || '';
  document.getElementById('diaryNoteInput').value = entry.note || '';

  const feelContainer = document.getElementById('feelingButtonsContainer');
  feelContainer.innerHTML = '';
  for (let f = 1; f <= 5; f++) {
    const isSel = Number(entry.feeling) === f;
    const btn = document.createElement('button');
    btn.onclick = () => saveDiaryField('feeling', f);
    btn.className = `pill-btn ${isSel ? 'active' : ''}`;
    btn.style.padding = '8px 0';
    btn.textContent = String(f);
    feelContainer.appendChild(btn);
  }
  document.getElementById('diaryFeelingLabel').textContent =
    entry.feeling ? window.FEELING_LABELS[entry.feeling].text : 'Valimata';

  const mealSlotsContainer = document.getElementById('mealSlotsContainer');
  mealSlotsContainer.innerHTML = '';
  window.UNIVERSAL_MEAL_SLOTS.forEach(slot => {
    const isEaten = !!entry.mealsChecked[slot.id];
    const customMealNote = (entry.mealNotes && entry.mealNotes[slot.id]) || '';
    const wrap = document.createElement('div');
    wrap.className = `subcard ${isEaten ? 'card-ok' : ''}`;
    wrap.innerHTML = `
      <div class="row-between">
        <div style="min-width:0;flex:1;cursor:pointer;" onclick="toggleMealEaten('${slot.id}')">
          <div style="font-size:12px;font-weight:700;">${escapeHtml(slot.title)}</div>
          <div class="text-dim" style="font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(slot.hint)}</div>
        </div>
        <button onclick="toggleMealEaten('${slot.id}')" class="btn ${isEaten ? 'btn-ok' : ''}" style="padding:5px 10px;font-size:11px;">
          ${isEaten ? 'Sõin ✓' : 'Sõin'}
        </button>
      </div>
      <input type="text" class="input" style="margin-top:6px;padding:5px 8px;font-size:11px;" placeholder="Täpsustus (valikuline)..." value="${escapeHtml(customMealNote)}" onchange="updateMealCustomNote('${slot.id}', this.value)" />
    `;
    mealSlotsContainer.appendChild(wrap);
  });

  const tagsContainer = document.getElementById('foodTagsContainer');
  tagsContainer.innerHTML = '';
  window.QUICK_FOOD_TAGS.forEach(tag => {
    const isActive = entry.foodTags.includes(tag);
    const btn = document.createElement('button');
    btn.onclick = () => toggleFoodTag(tag);
    btn.className = `chip ${isActive ? 'active' : ''}`;
    btn.textContent = isActive ? `${tag} ✓` : `+ ${tag}`;
    tagsContainer.appendChild(btn);
  });

  const mollerContainer = document.getElementById('mollerButtonsContainer');
  mollerContainer.innerHTML = '';
  const currentMoller = window.MOLLER_OPTIONS.find(m => m.ml === Number(entry.mollerMl)) || window.MOLLER_OPTIONS[0];
  document.getElementById('mollerSummaryBadge').textContent =
    currentMoller.ml > 0 ? `${currentMoller.ml} ml (${currentMoller.d3} µg D3)` : '0 ml';

  window.MOLLER_OPTIONS.forEach(opt => {
    const isSel = Number(entry.mollerMl) === opt.ml;
    const btn = document.createElement('button');
    btn.onclick = () => { entry.mollerMl = opt.ml; saveState(); renderDiaryTab(); };
    btn.className = `pill-btn ${isSel ? 'active' : ''}`;
    btn.innerHTML = `<span class="pill-main">${opt.label}</span><span class="pill-sub">${opt.sub}</span>`;
    mollerContainer.appendChild(btn);
  });

  const creatBtn = document.getElementById('creatineToggleBtn');
  const creatBadge = document.getElementById('creatineCheckBadge');
  creatBtn.className = `subcard row-between ${entry.creatine ? 'card-ok' : ''}`;
  creatBadge.className = `badge ${entry.creatine ? 'badge-ok' : ''}`;
  creatBadge.textContent = entry.creatine ? '5 g ✓' : 'Märgi 5 g';

  const powderG = entry.powderGrams !== '' ? Number(entry.powderGrams) : 0;
  const powderProt = Math.round(powderG * 0.76 * 10) / 10;
  document.getElementById('powderProteinEquivalent').textContent =
    powderG > 0 ? `${powderG} g (${powderProt} g valku)` : 'Võtmata';

  [0, 25, 35, 40].forEach(preset => {
    const b = document.getElementById(`powderBtn${preset}`);
    if (b) {
      const isMatch = entry.powderGrams !== '' && Number(entry.powderGrams) === preset;
      b.className = `pill-btn ${isMatch ? 'active' : ''}`;
    }
  });
}

function toggleMealEaten(slotId) {
  const entry = getDiaryEntry(state.activeWeek, state.activeDiaryDayIndex);
  entry.mealsChecked[slotId] = !entry.mealsChecked[slotId];
  saveState();
  renderDiaryTab();
}

function updateMealCustomNote(slotId, val) {
  const entry = getDiaryEntry(state.activeWeek, state.activeDiaryDayIndex);
  entry.mealNotes[slotId] = val;
  if (val.trim() !== '') entry.mealsChecked[slotId] = true;
  saveState();
  renderDiaryTab();
}

function toggleFoodTag(tag) {
  const entry = getDiaryEntry(state.activeWeek, state.activeDiaryDayIndex);
  const idx = entry.foodTags.indexOf(tag);
  if (idx === -1) entry.foodTags.push(tag);
  else entry.foodTags.splice(idx, 1);
  saveState();
  renderDiaryTab();
}

function resetDailyMeals() {
  const entry = getDiaryEntry(state.activeWeek, state.activeDiaryDayIndex);
  entry.mealsChecked = {};
  entry.mealNotes = {};
  entry.foodTags = [];
  entry.foodFreeText = '';
  saveState();
  renderDiaryTab();
  showToast('Päeva toiduvalikud nullitud');
}

function saveDiaryField(field, value) {
  const entry = getDiaryEntry(state.activeWeek, state.activeDiaryDayIndex);
  entry[field] = value;
  saveState();
  renderDiaryTab();
}

function stepDiaryValue(field, delta) {
  const entry = getDiaryEntry(state.activeWeek, state.activeDiaryDayIndex);
  let cur = entry[field];
  if (cur === '' || cur === null || isNaN(Number(cur))) {
    cur = field === 'weight' ? 87.4 : 7.5;
  } else {
    cur = Number(cur) + delta;
  }
  if (cur < 0) cur = 0;
  cur = Math.round(cur * 100) / 100;
  saveDiaryField(field, String(cur));
}

function toggleCreatine() {
  const entry = getDiaryEntry(state.activeWeek, state.activeDiaryDayIndex);
  entry.creatine = !entry.creatine;
  saveState();
  renderDiaryTab();
}

// ====================================================
// TAB 4: ARENG & TSÜKLI HALDUS
// ====================================================
function getWeeklyStats() {
  const stats = [];
  let prevAvgW = null;
  for (let w = 1; w <= 8; w++) {
    const startD = getDateForWeekAndDay(w, 0);
    const endD = getDateForWeekAndDay(w, 6);
    let weights = []; let sleeps = []; let feelings = []; let creatineDays = 0;

    for (let dIdx = 0; dIdx < 7; dIdx++) {
      const e = state.diary[`W${w}_D${dIdx}`];
      if (e) {
        if (e.weight !== '' && !isNaN(Number(e.weight))) weights.push(Number(e.weight));
        if (e.sleep !== '' && !isNaN(Number(e.sleep))) sleeps.push(Number(e.sleep));
        if (e.feeling !== '' && !isNaN(Number(e.feeling))) feelings.push(Number(e.feeling));
        if (e.creatine) creatineDays++;
      }
    }

    let workoutsDone = 0; let skippedCount = 0;
    ['E', 'T', 'K', 'N', 'R', 'L', 'P'].forEach(code => {
      if (isDayWorkoutCompleted(w, code)) workoutsDone++;
      const s = state.workouts[`W${w}_${code}`];
      if (s && s.skipped) skippedCount++;
    });

    const avgW = weights.length > 0 ? weights.reduce((a, b) => a + b, 0) / weights.length : null;
    const avgS = sleeps.length > 0 ? sleeps.reduce((a, b) => a + b, 0) / sleeps.length : null;
    const avgF = feelings.length > 0 ? feelings.reduce((a, b) => a + b, 0) / feelings.length : null;

    let diffW = null;
    if (avgW !== null && prevAvgW !== null) diffW = avgW - prevAvgW;
    if (avgW !== null) prevAvgW = avgW;

    stats.push({
      week: w,
      dateRange: `${formatDateEE(startD).slice(0, 5)}–${formatDateEE(endD).slice(0, 5)}`,
      avgW, diffW, weighCount: weights.length,
      workoutsDone, skippedCount, avgS, avgF, creatineDays
    });
  }
  return stats;
}

function startNewEightWeekCycle() {
  showConfirmModal(
    'Alusta uut 8-nädalast tsüklit?',
    'Praegune tsükkel salvestatakse arhiivi ning uus N1 algab sinu viimaste raskuste pealt (midagi ei lähe kaotsi).',
    () => {
      if (!Array.isArray(state.archivedCycles)) state.archivedCycles = [];
      state.archivedCycles.push({
        cycleNumber: state.cycleNumber || 1,
        startDate: state.settings.startDate,
        archivedAt: formatDateISO(new Date()),
        workouts: JSON.parse(JSON.stringify(state.workouts)),
        diary: JSON.parse(JSON.stringify(state.diary))
      });

      // Seed W1 of new cycle with latest weights as baseline reference in W1 notes/placeholders
      const nextWorkouts = {};
      ['E', 'T', 'K', 'N'].forEach(code => {
        nextWorkouts[`W1_${code}`] = {
          completedDate: '', durationMin: '', warmupDone: false, skipped: false, skipReason: '', freeFormLog: '', sessionNote: '',
          exercises: {}, customExercises: []
        };
        window.WORKOUT_DAYS[code].exercises.forEach(ex => {
          const prev = window.TrennAgent.findPreviousPerformance(state, 9, code, ex.id);
          const sets = (prev ? prev.validSets : []).map(ps => ({
            kg: ps.kg, reps: ps.reps, rightSec: ps.rightSec || '', done: false
          }));
          while (sets.length < ex.setsNormal) {
            sets.push({ kg: ex.defaultZeroWeight ? '0' : '', reps: '', rightSec: '', done: false });
          }
          nextWorkouts[`W1_${code}`].exercises[ex.id] = {
            rir: '3', note: '', variant: prev && prev.log.variant ? prev.log.variant : (ex.variants ? ex.variants[0] : ''),
            customSetCount: null, sets
          };
        });
      });

      state.cycleNumber = (state.cycleNumber || 1) + 1;
      state.settings.startDate = formatDateISO(new Date());
      state.workouts = nextWorkouts;
      state.diary = {};
      state.activeWeek = 1;
      state.activeWorkoutDay = 'E';
      saveState();
      renderAll();
      showToast(`Tsükkel ${state.cycleNumber} alustatud!`);
    }
  );
}

function renderArengTab() {
  document.getElementById('settingStartDate').value = state.settings.startDate;
  document.getElementById('cycleBadgeText').textContent = `Tsükkel ${state.cycleNumber || 1} (arhiivis ${(state.archivedCycles || []).length})`;

  const weeklyStats = getWeeklyStats();
  const advisorEl = document.getElementById('weightTrendAdvisorCard');
  const weeksWithDiff = weeklyStats.filter(s => s.diffW !== null);

  let advisorDecision = 'Märgi hommikukaal vähemalt 3 korda nädalas';
  let advisorDetail = 'Nädala keskmine hommikukaal näitab ilma kaloreid lugemata, kas taastud ja kasvad.';

  if (weeksWithDiff.length > 0) {
    const firstWithW = weeklyStats.find(s => s.avgW !== null);
    const latestWithW = weeklyStats.filter(s => s.avgW !== null).slice(-1)[0];
    const span = Math.max(1, latestWithW.week - firstWithW.week);
    const avgWeeklyChange = (latestWithW.avgW - firstWithW.avgW) / span;

    if (avgWeeklyChange < 0.1) {
      advisorDecision = 'Kaalutõus on aeglustunud — lisa 1 kindel vahepala';
      advisorDetail = `Keskmine muutus N${firstWithW.week}→N${latestWithW.week} on +${avgWeeklyChange.toFixed(2)} kg/ndl. Hoia 4. toidukord (õhtune kohupiim + sai) igapäevasena.`;
    } else if (avgWeeklyChange <= 0.3) {
      advisorDecision = `Ideaalne kasvutempo (+${avgWeeklyChange.toFixed(2)} kg/ndl)`;
      advisorDetail = `Kaal on liikunud ${firstWithW.avgW.toFixed(2)} kg → ${latestWithW.avgW.toFixed(2)} kg. Jätka samas rütmis!`;
    } else {
      advisorDecision = `Kiirem tõusutempo (+${avgWeeklyChange.toFixed(2)} kg/ndl)`;
      advisorDetail = 'Kreatiini algusfaasis on +1 kg vee arvelt ootuspärane; jälgi järgmise 2 nädala trendi.';
    }
  }

  advisorEl.innerHTML = `
    <div class="text-dim" style="font-size:10px;font-weight:700;text-transform:uppercase;">Kaalutrendi kompass (siht 93–97 kg)</div>
    <div style="font-size:13px;font-weight:700;margin-top:2px;">${escapeHtml(advisorDecision)}</div>
    <div class="text-muted" style="font-size:11px;margin-top:3px;">${escapeHtml(advisorDetail)}</div>
  `;

  const select = document.getElementById('progressionExerciseSelect');
  if (select.options.length === 0) {
    ['E', 'T', 'K', 'N'].forEach(code => {
      window.WORKOUT_DAYS[code].exercises.forEach(ex => {
        const opt = document.createElement('option');
        opt.value = `${code}_${ex.id}`;
        opt.textContent = `${code}: ${ex.name}`;
        select.appendChild(opt);
      });
    });
  }
  renderExerciseProgressionHistory();

  const cardsWrap = document.getElementById('weeklySummaryCardsContainer');
  cardsWrap.innerHTML = '';

  weeklyStats.forEach(st => {
    const wMeta = window.WEEKS_META[st.week];
    const card = document.createElement('div');
    card.className = `card tabular ${st.week === state.activeWeek ? 'card-ok' : ''}`;

    const diffText = st.diffW !== null
      ? `<span class="${st.diffW >= 0 ? 'text-ok' : 'text-muted'}">(${st.diffW > 0 ? '+' : ''}${st.diffW.toFixed(2)})</span>`
      : '';

    card.innerHTML = `
      <div class="row-between" style="margin-bottom:8px;">
        <span style="font-size:12px;font-weight:700;">Nädal ${st.week} — ${escapeHtml(wMeta.stage)}</span>
        <span class="text-dim" style="font-size:11px;">${st.dateRange}</span>
      </div>
      <div class="grid-2">
        <div class="subcard">
          <div class="text-dim" style="font-size:10px;">Keskmine kaal (${st.weighCount}x)</div>
          <div style="font-size:12px;font-weight:700;margin-top:2px;">${st.avgW ? `${st.avgW.toFixed(2)} kg` : '—'} ${diffText}</div>
        </div>
        <div class="subcard">
          <div class="text-dim" style="font-size:10px;">Tehtud trennid</div>
          <div class="${st.workoutsDone >= 4 ? 'text-ok' : ''}" style="font-size:12px;font-weight:700;margin-top:2px;">${st.workoutsDone} / 4</div>
        </div>
        <div class="subcard">
          <div class="text-dim" style="font-size:10px;">Uni & enesetunne</div>
          <div style="font-size:12px;font-weight:700;margin-top:2px;">${st.avgS ? `${st.avgS.toFixed(1)} h` : '—'} • ${st.avgF ? `${st.avgF.toFixed(1)}/5` : '—'}</div>
        </div>
        <div class="subcard">
          <div class="text-dim" style="font-size:10px;">Kreatiin (5g)</div>
          <div style="font-size:12px;font-weight:700;margin-top:2px;">${st.creatineDays} / 7 p</div>
        </div>
      </div>
    `;
    cardsWrap.appendChild(card);
  });
}

function renderExerciseProgressionHistory() {
  const select = document.getElementById('progressionExerciseSelect');
  if (!select.value) return;
  const [dayCode, exId] = select.value.split('_');
  const cardsContainer = document.getElementById('progressionHistoryCards');
  const chartContainer = document.getElementById('progressionMiniChart');
  cardsContainer.innerHTML = '';

  let maxMetric = 1;
  const weekPoints = [];

  for (let w = 1; w <= 8; w++) {
    const sess = getSessionData(w, dayCode);
    const exLog = sess.exercises[exId];
    const setsWithData = sess.skipped ? [] : exLog.sets.filter(s => s.done);
    let topKg = 0; let topReps = 0; let topE1 = 0;
    setsWithData.forEach(s => {
      const kg = Number(s.kg) || 0;
      const reps = Number(s.reps) || 0;
      const e1 = window.TrennAgent.calcE1RM(kg, reps);
      if (e1 > topE1) topE1 = e1;
      if (kg > topKg || (kg === topKg && reps > topReps)) { topKg = kg; topReps = reps; }
    });
    const metric = topE1 > 0 ? topE1 : topReps;
    if (metric > maxMetric) maxMetric = metric;
    weekPoints.push({ w, setsWithData, topKg, topReps, topE1, metric, skipped: sess.skipped });
  }

  chartContainer.innerHTML = `
    <div class="text-dim" style="font-size:10px;margin-bottom:8px;">Tipp-seeriatrend / e1RM (N1–N8)</div>
    <div class="grid-8 tabular" style="align-items:end;height:84px;padding-top:14px;">
      ${weekPoints.map(pt => {
        const hPct = pt.metric > 0 ? Math.max(16, Math.round((pt.metric / maxMetric) * 100)) : 8;
        const barBg = pt.setsWithData.length > 0 ? 'var(--ok)' : '#27272a';
        const topLabel = pt.setsWithData.length > 0 ? (pt.topKg > 0 ? `${pt.topKg}` : `${pt.topReps}`) : '—';
        return `
          <div style="display:flex;flex-direction:column;align-items:center;height:100%;justify-content:flex-end;">
            <span class="text-muted" style="font-size:9px;margin-bottom:2px;">${topLabel}</span>
            <div style="width:100%;border-radius:4px 4px 0 0;background:${barBg};height:${hPct}%;"></div>
            <span class="text-dim" style="font-size:9px;margin-top:3px;">N${pt.w}</span>
          </div>
        `;
      }).join('')}
    </div>
  `;

  weekPoints.forEach(pt => {
    const el = document.createElement('div');
    el.className = 'subcard row-between tabular';
    if (pt.setsWithData.length > 0) {
      const str = pt.setsWithData.map(s => {
        if (exId === 'N6' && pt.w >= 5) return `${s.reps || 0}/${s.rightSec || s.reps || 0}s`;
        if (exId === 'T6') return `${s.reps || 0}s`;
        return `${s.kg || 0}×${s.reps || 0}`;
      }).join(' ');
      el.innerHTML = `<span class="text-muted" style="font-size:11px;font-weight:700;">N${pt.w}</span><span style="font-size:11px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-left:6px;">${escapeHtml(str)}</span>`;
    } else {
      el.innerHTML = `<span class="text-dim" style="font-size:11px;">N${pt.w}</span><span class="text-dim" style="font-size:11px;">${pt.skipped ? 'Vahel' : '—'}</span>`;
    }
    cardsContainer.appendChild(el);
  });
}

function updateSettings(field, value) {
  state.settings[field] = value;
  saveState();
  renderAll();
  showToast('Seaded salvestatud');
}

// ====================================================
// TAB 5: ANDMED / EKSPORT / BACKUP
// ====================================================
function formatFoodSummaryForDay(e) {
  const mealParts = [];
  window.UNIVERSAL_MEAL_SLOTS.forEach(slot => {
    const checked = !!e.mealsChecked[slot.id];
    const customNote = (e.mealNotes && e.mealNotes[slot.id] || '').trim();
    if (checked || customNote) {
      const cleanName = slot.title.replace(/^\d+\.\s*/, '');
      mealParts.push(customNote ? `${cleanName} (${customNote})` : `${cleanName} ✓`);
    }
  });
  if (Array.isArray(e.foodTags) && e.foodTags.length > 0) mealParts.push(`Lisaks: ${e.foodTags.join(', ')}`);
  if (e.foodFreeText && e.foodFreeText.trim() !== '') mealParts.push(e.foodFreeText.trim());
  return mealParts.length > 0 ? mealParts.join(' | ') : 'märkimata';
}

function formatSessionReportLines(w, code) {
  const dm = window.WORKOUT_DAYS[code];
  const sess = getSessionData(w, code);
  let lines = [];
  if (sess.skipped) {
    lines.push(`  • ${dm.fullTitle}: VAHELE JÄÄNUD${sess.skipReason ? ` (${sess.skipReason})` : ''}`);
    return lines;
  }
  let exLines = [];
  (dm.exercises || []).forEach((_, idx) => {
    const cfg = getExerciseConfig(code, idx, w);
    const exLog = sess.exercises[cfg.id];
    const count = getActiveSetsCountForExercise(sess, cfg);
    const doneSets = exLog.sets.slice(0, count).filter(s => s.done);
    if (doneSets.length > 0) {
      const setStr = doneSets.map(s => {
        if (cfg.isSidePlank) return `${s.reps || 0}s/${s.rightSec || s.reps || 0}s`;
        if (cfg.isPlank) return `${s.reps || 0}s`;
        return `${s.kg || 0}kg×${s.reps || 0}`;
      }).join(', ');
      exLines.push(`    - ${cfg.name}${exLog.variant ? ` [${exLog.variant}]` : ''}: ${setStr} (RIR ${exLog.rir || '—'})${exLog.note ? ` // ${exLog.note}` : ''}`);
    }
  });
  (sess.customExercises || []).forEach(ce => {
    const validSets = (ce.sets || []).filter(s => s.done || s.reps !== '');
    if (validSets.length > 0) {
      const cStr = validSets.map(s => `${s.kg || 0}kg×${s.reps || 0}`).join(', ');
      exLines.push(`    - [Vaba vorm] ${ce.name}: ${cStr}${ce.note ? ` // ${ce.note}` : ''}`);
    }
  });
  if (sess.freeFormLog && sess.freeFormLog.trim() !== '') {
    exLines.push(`    - [Tekstilogi]: ${sess.freeFormLog.trim()}`);
  }
  if (exLines.length > 0 || sess.completedDate) {
    lines.push(`  • ${dm.fullTitle} (${sess.completedDate || 'märkimata'}, ${sess.durationMin ? `${sess.durationMin} min` : '—'}):`);
    lines.push(...exLines);
    if (sess.sessionNote) lines.push(`    Märkus: ${sess.sessionNote}`);
  }
  return lines;
}

function buildWeekReportBlock(w) {
  const wMeta = window.WEEKS_META[w];
  const weeklyStats = getWeeklyStats()[w - 1];
  let lines = [];
  lines.push(`=== NÄDAL ${w}: ${wMeta.stage.toUpperCase()} (${weeklyStats.dateRange}) ===`);
  lines.push(`• Keskmine kaal: ${weeklyStats.avgW ? `${weeklyStats.avgW.toFixed(2)} kg` : '—'} (${weeklyStats.weighCount}x)` +
    (weeklyStats.diffW !== null ? ` | Muutus: ${weeklyStats.diffW > 0 ? '+' : ''}${weeklyStats.diffW.toFixed(2)} kg` : ''));
  lines.push(`• Uni: ${weeklyStats.avgS ? `${weeklyStats.avgS.toFixed(1)} h` : '—'} | Tunne: ${weeklyStats.avgF ? `${weeklyStats.avgF.toFixed(1)}/5` : '—'} | Trennid: ${weeklyStats.workoutsDone}/4 | Kreatiin: ${weeklyStats.creatineDays}/7`);

  ['E', 'T', 'K', 'N', 'R', 'L', 'P'].forEach(code => {
    const dayLines = formatSessionReportLines(w, code);
    if (dayLines.length > 0) lines.push(...dayLines);
  });
  return lines.join('\n');
}

function buildChatReportText(mode) {
  const header = `TREENINGU- JA TAASTUMISRAPORT (Tsükkel ${state.cycleNumber || 1})\n`;
  if (mode === 'today') {
    const w = state.activeWeek;
    const dIdx = state.activeDiaryDayIndex;
    const dInfo = window.ALL_DAYS_WEEK[dIdx];
    const e = getDiaryEntry(w, dIdx);
    const out = [
      header,
      `=== Nädal ${w}, ${dInfo.name} (${formatDateEE(getDateForWeekAndDay(w, dIdx))}) ===`,
      `• Kaal: ${e.weight ? `${e.weight} kg` : '—'} | Uni: ${e.sleep ? `${e.sleep} h` : '—'} | Tunne: ${e.feeling || '—'}/5`,
      `• Toit: ${formatFoodSummaryForDay(e)}`,
      `• Lisandid: Sheik ${e.powderGrams ? `${e.powderGrams}g` : '—'} | Möller ${e.mollerMl || 0}ml | Kreatiin: ${e.creatine ? '5g ✓' : '—'}`,
      e.note ? `• Märkus: ${e.note}` : ''
    ].filter(Boolean);
    out.push(...formatSessionReportLines(w, dInfo.code));
    return out.join('\n');
  }
  if (mode === 'week') return `${header}\n${buildWeekReportBlock(state.activeWeek)}`;
  const blocks = [header];
  for (let w = 1; w <= 8; w++) blocks.push(buildWeekReportBlock(w));
  return blocks.join('\n\n');
}

function renderChatiTab() {
  const dayInfo = window.ALL_DAYS_WEEK[state.activeDiaryDayIndex];
  document.getElementById('copyBtnWeekLabel').textContent = `Nädal ${state.activeWeek}`;
  document.getElementById('copyBtnTodayLabel').textContent = `N${state.activeWeek} ${dayInfo.name}`;
  document.getElementById('chatReportPreview').value = buildChatReportText('week');
}

function copyTextToClipboardFallback(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).catch(() => {});
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  try { document.execCommand('copy'); } catch (e) {}
  document.body.removeChild(ta);
}

function generateAndCopyChatReport(mode) {
  const reportText = buildChatReportText(mode);
  document.getElementById('chatReportPreview').value = reportText;
  copyTextToClipboardFallback(reportText);
  document.getElementById('chatCopySuccessBanner').classList.remove('hidden');
  showToast('Aruanne kopeeritud lõikelauale');
}

function copyPreviewTextarea() {
  copyTextToClipboardFallback(document.getElementById('chatReportPreview').value);
  showToast('Tekst kopeeritud');
}

function copyBackupJSONToClipboard() {
  const jsonStr = JSON.stringify(state);
  document.getElementById('backupJsonTextarea').value = jsonStr;
  copyTextToClipboardFallback(jsonStr);
  showToast('Varukoopia JSON kopeeritud');
}

function restoreBackupFromTextarea() {
  const raw = document.getElementById('backupJsonTextarea').value.trim();
  if (!raw) { showToast('Kleebi esmalt JSON-kood'); return; }
  try {
    const parsed = JSON.parse(raw);
    if (parsed && parsed.workouts && parsed.diary) {
      state = window.TrennDB.mergeStates(state, parsed);
      saveState();
      renderAll();
      showToast('Andmed edukalt ühendatud ja taastatud');
    } else {
      showToast('Vigane JSON formaat');
    }
  } catch (e) {
    showToast('JSON-koodi lugemine ebaõnnestus');
  }
}

function importBackupJSONFile(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const parsed = JSON.parse(e.target.result);
      if (parsed && parsed.workouts && parsed.diary) {
        state = window.TrennDB.mergeStates(state, parsed);
        saveState();
        renderAll();
        showToast('JSON failist andmed taastatud!');
      } else {
        showToast('Vigane varukoopia fail');
      }
    } catch (err) {
      showToast('Faili lugemine ebaõnnestus');
    }
  };
  reader.readAsText(file);
}

function exportBackupJSONFile() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url.toString();
  a.download = `treeningpaevik_varukoopia_${formatDateISO(new Date())}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast('JSON varukoopia alla laaditud');
}

function confirmResetToSeedData() {
  showConfirmModal(
    'Taasta algseis (N1–N5 varukoopia)?',
    'See asendab praeguse seadme muudatused sinu eellaetud 26.11.2026 varukoopiaga.',
    () => {
      state = JSON.parse(JSON.stringify(window.INITIAL_SEED_DATA));
      saveState();
      renderAll();
      showToast('Algseis (N1–N5) taastatud');
    }
  );
}

function renderAll() {
  renderHeader();
  if (state.activeTab === 'trenn') renderWorkoutTab();
  if (state.activeTab === 'agent') renderAgentTab();
  if (state.activeTab === 'paevik') renderDiaryTab();
  if (state.activeTab === 'areng') renderArengTab();
  if (state.activeTab === 'chati') renderChatiTab();
}

window.addEventListener('DOMContentLoaded', async () => {
  state = await window.TrennDB.loadInitialState(window.INITIAL_SEED_DATA);
  if (!['trenn', 'agent', 'paevik', 'areng', 'chati'].includes(state.activeTab)) {
    state.activeTab = 'trenn';
  }
  switchTab(state.activeTab);

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
});
