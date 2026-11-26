window.STORAGE_KEY = 'est_8week_gym_tracker_v1';
window.IDB_NAME = 'trenn_agent_pwa_db';
window.IDB_STORE = 'state_store';

window.TrennDB = {
  dbInstance: null,

  open() {
    return new Promise((resolve) => {
      if (!window.indexedDB) return resolve(null);
      try {
        const req = indexedDB.open(window.IDB_NAME, 1);
        req.onupgradeneeded = (e) => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains(window.IDB_STORE)) {
            db.createObjectStore(window.IDB_STORE);
          }
        };
        req.onsuccess = (e) => {
          this.dbInstance = e.target.result;
          resolve(this.dbInstance);
        };
        req.onerror = () => resolve(null);
      } catch (err) {
        resolve(null);
      }
    });
  },

  async requestPersistentStorage() {
    try {
      if (navigator.storage && navigator.storage.persist) {
        await navigator.storage.persist();
      }
    } catch (e) {}
  },

  countCompletedSetsInSession(sess) {
    if (!sess) return 0;
    let cnt = sess.skipped ? 1 : 0;
    Object.values(sess.exercises || {}).forEach((ex) => {
      (ex.sets || []).forEach((s) => { if (s.done || s.reps !== '') cnt++; });
    });
    (sess.customExercises || []).forEach((ce) => {
      (ce.sets || []).forEach((s) => { if (s.done || s.reps !== '') cnt++; });
    });
    if (sess.freeFormLog && sess.freeFormLog.trim()) cnt += 2;
    return cnt;
  },

  scoreDiaryEntry(entry) {
    if (!entry) return 0;
    let sc = 0;
    if (entry.weight !== '' && entry.weight !== undefined) sc += 2;
    if (entry.sleep !== '' && entry.sleep !== undefined) sc += 1;
    if (entry.feeling !== '' && entry.feeling !== undefined) sc += 1;
    if (entry.creatine) sc += 1;
    if (entry.mollerMl > 0) sc += 1;
    if (Object.values(entry.mealsChecked || {}).some(Boolean)) sc += 1;
    if (entry.note) sc += 1;
    return sc;
  },

  mergeStates(seedState, savedState) {
    if (!savedState) return JSON.parse(JSON.stringify(seedState));
    const merged = JSON.parse(JSON.stringify(seedState));

    merged.activeTab = savedState.activeTab || merged.activeTab;
    merged.activeWeek = savedState.activeWeek || merged.activeWeek;
    merged.activeWorkoutDay = savedState.activeWorkoutDay || merged.activeWorkoutDay;
    merged.activeDiaryDayIndex = savedState.activeDiaryDayIndex !== undefined ? savedState.activeDiaryDayIndex : merged.activeDiaryDayIndex;
    merged.quickMode45 = Boolean(savedState.quickMode45);
    merged.tiredMode = Boolean(savedState.tiredMode);
    merged.cycleNumber = savedState.cycleNumber || merged.cycleNumber || 1;
    merged.archivedCycles = Array.isArray(savedState.archivedCycles) ? savedState.archivedCycles : [];
    merged.agentChatHistory = Array.isArray(savedState.agentChatHistory) ? savedState.agentChatHistory : [];
    merged.settings = { ...(merged.settings || {}), ...(savedState.settings || {}) };

    // Merge workouts keeping whichever has richer logged data
    const allWorkoutKeys = new Set([
      ...Object.keys(merged.workouts || {}),
      ...Object.keys(savedState.workouts || {})
    ]);
    allWorkoutKeys.forEach((k) => {
      const sSeed = (merged.workouts || {})[k];
      const sSaved = (savedState.workouts || {})[k];
      if (!sSeed) {
        merged.workouts[k] = sSaved;
      } else if (sSaved) {
        if (this.countCompletedSetsInSession(sSaved) >= this.countCompletedSetsInSession(sSeed)) {
          merged.workouts[k] = sSaved;
        }
      }
    });

    // Merge diary keeping richer entry
    const allDiaryKeys = new Set([
      ...Object.keys(merged.diary || {}),
      ...Object.keys(savedState.diary || {})
    ]);
    allDiaryKeys.forEach((k) => {
      const dSeed = (merged.diary || {})[k];
      const dSaved = (savedState.diary || {})[k];
      if (!dSeed) {
        merged.diary[k] = dSaved;
      } else if (dSaved) {
        if (this.scoreDiaryEntry(dSaved) >= this.scoreDiaryEntry(dSeed)) {
          merged.diary[k] = dSaved;
        }
      }
    });

    return merged;
  },

  async loadInitialState(defaultSeed) {
    await this.open();
    await this.requestPersistentStorage();

    let idbData = null;
    if (this.dbInstance) {
      idbData = await new Promise((resolve) => {
        try {
          const tx = this.dbInstance.transaction(window.IDB_STORE, 'readonly');
          const req = tx.objectStore(window.IDB_STORE).get('main');
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => resolve(null);
        } catch (e) {
          resolve(null);
        }
      });
    }

    let lsData = null;
    try {
      const raw = localStorage.getItem(window.STORAGE_KEY);
      if (raw) lsData = JSON.parse(raw);
    } catch (e) {}

    // Pick newest saved state or merge with seed
    let baseSaved = idbData || lsData;
    if (idbData && lsData) {
      const tIdb = idbData._updatedAt || 0;
      const tLs = lsData._updatedAt || 0;
      baseSaved = tIdb >= tLs ? this.mergeStates(lsData, idbData) : this.mergeStates(idbData, lsData);
    }

    const finalState = this.mergeStates(defaultSeed, baseSaved);
    this.saveState(finalState);
    return finalState;
  },

  saveState(stateObj) {
    stateObj._updatedAt = Date.now();
    try {
      localStorage.setItem(window.STORAGE_KEY, JSON.stringify(stateObj));
    } catch (e) {}

    if (this.dbInstance) {
      try {
        const tx = this.dbInstance.transaction(window.IDB_STORE, 'readwrite');
        tx.objectStore(window.IDB_STORE).put(stateObj, 'main');
      } catch (e) {}
    }
  }
};
