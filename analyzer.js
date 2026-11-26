window.TrennAgent = {
  calcE1RM(kg, reps) {
    const w = Number(kg) || 0;
    const r = Number(reps) || 0;
    if (w <= 0 || r <= 0) return 0;
    const effReps = Math.min(r, 15);
    return Math.round(w * (1 + effReps / 30) * 10) / 10;
  },

  classifyCustomExerciseMuscles(name) {
    const n = (name || '').toLowerCase();
    const m = {};
    if (n.includes('kätekõverd') || n.includes('chest') || n.includes('rind') || n.includes('rinnal')) {
      m.chest = 0.8; m.triceps = 0.5;
      if (n.includes('teemant')) { m.triceps = 1.0; m.chest = 0.5; }
    }
    if (n.includes('lõuatõm') || n.includes('bloki tõm') || n.includes('ploki tõm') || n.includes('selg')) {
      m.back = 1.0; m.biceps = 0.4;
    }
    if (n.includes('reie sirut') || n.includes('kükk') || n.includes('jalapress')) {
      m.quads = 1.0;
    }
    if (n.includes('reie kõverd') || n.includes('alaselg') || n.includes('seljapink')) {
      m.hamstrings = 0.8; m.back = 0.4;
    }
    if (n.includes('säär')) {
      m.calves = 1.0;
    }
    if (n.includes('biitseps') || n.includes('haamer')) {
      m.biceps = 1.0;
    }
    if (n.includes('prantsuse') || n.includes('triitseps')) {
      m.triceps = 1.0;
    }
    if (n.includes('õlg') || n.includes('shoulder') || n.includes('sholder') || n.includes('lendamine')) {
      m.shoulders = 1.0;
    }
    if (n.includes('kõhu') || n.includes('plank') || n.includes('vene') || n.includes('kaab') || n.includes('kand') || n.includes('päkk')) {
      m.core = 1.0;
    }
    return m;
  },

  findPreviousPerformance(state, currentWeek, dayCode, exId) {
    for (let w = currentWeek - 1; w >= 1; w--) {
      const sess = state.workouts[`W${w}_${dayCode}`];
      if (sess && !sess.skipped && sess.exercises && sess.exercises[exId]) {
        const exLog = sess.exercises[exId];
        const validSets = (exLog.sets || []).filter(s => s.done || (s.reps !== '' && Number(s.reps) > 0));
        if (validSets.length > 0) {
          return { week: w, log: exLog, validSets };
        }
      }
    }
    return null;
  },

  findAllNotesForExercise(state, dayCode, exId) {
    const notes = [];
    for (let w = 1; w <= 8; w++) {
      const sess = state.workouts[`W${w}_${dayCode}`];
      if (sess && sess.exercises && sess.exercises[exId] && sess.exercises[exId].note) {
        notes.push({ week: w, note: sess.exercises[exId].note });
      }
    }
    return notes;
  },

  analyzeExerciseLive(state, week, dayCode, cfg, exLog, targetSetsCount) {
    const prev = this.findPreviousPerformance(state, week, dayCode, cfg.id);
    const pastNotes = this.findAllNotesForExercise(state, dayCode, cfg.id);
    const isDeload = week === 4;

    let prevSummary = 'Varasem logi puudub';
    let prevTopKg = 0;
    let prevTopReps = 0;
    let prevE1RM = 0;
    let prevVol = 0;
    let prevRIR = null;

    if (prev) {
      prevRIR = prev.log.rir !== 'asend' && prev.log.rir !== '' ? Number(prev.log.rir) : null;
      prev.validSets.forEach(s => {
        const k = Number(s.kg) || 0;
        const r = Number(s.reps) || 0;
        prevVol += k * r;
        const e1 = this.calcE1RM(k, r);
        if (e1 > prevE1RM) prevE1RM = e1;
        if (k > prevTopKg || (k === prevTopKg && r > prevTopReps)) {
          prevTopKg = k;
          prevTopReps = r;
        }
      });
      const setFmt = prev.validSets.map(s => {
        if (cfg.isSidePlank) return `${s.reps || 0}/${s.rightSec || s.reps || 0}s`;
        if (cfg.isPlank) return `${s.reps || 0}s`;
        return `${s.kg || 0}×${s.reps || 0}`;
      }).join(', ');
      prevSummary = `N${prev.week}: ${setFmt}${prevE1RM > 0 ? ` • e1RM ${prevE1RM} kg` : ''}`;
    }

    // Compute smart target for today
    let suggestedKg = prev ? String(prevTopKg) : (cfg.defaultZeroWeight ? '0' : '');
    let suggestedReps = prev ? String(prevTopReps) : String(cfg.minRep);
    let targetHeadline = 'Vali kontrollitud algraskus (RIR 2–3)';
    let statusTone = 'neutral'; // 'neutral' | 'up' | 'warn'

    if (prev) {
      const reqCount = Math.max(1, cfg.setsNormal || 2);
      const recentSets = prev.validSets.slice(0, reqCount);
      const effectiveMaxRep = cfg.id === 'K7' && prevTopReps >= 16 ? 20 : cfg.maxRep;
      const allHitMax = recentSets.length >= Math.min(reqCount, prev.validSets.length) &&
                        recentSets.every(s => Number(s.reps) >= effectiveMaxRep);
      const allSameWeight = recentSets.every(s => Number(s.kg || 0) === prevTopKg);

      if (isDeload) {
        suggestedKg = String(prevTopKg);
        suggestedReps = String(Math.max(cfg.minRep, prevTopReps - 1));
        targetHeadline = `Deload siht: ${suggestedKg} kg × ${suggestedReps} (jäta RIR 4)`;
      } else if (cfg.isPlank) {
        const nextSec = Math.min(90, prevTopReps + 5);
        suggestedKg = '0';
        suggestedReps = String(nextSec);
        targetHeadline = `Siht täna: ${nextSec} sek selge asendiga (+5 s vs N${prev.week})`;
        statusTone = 'up';
      } else if (cfg.isBodyweight && prevTopKg === 0 && (!prev.log.variant || !prev.log.variant.includes('Plokil'))) {
        if (prevTopReps < effectiveMaxRep) {
          const nextR = prevTopReps + 1;
          suggestedKg = '0';
          suggestedReps = String(nextR);
          targetHeadline = `Siht täna: kasvata vähemalt 1. seerias ${nextR} korduseni (N${prev.week}: ${prevTopReps} kordust, RIR ${prev.log.rir})`;
          if (prevRIR !== null && prevRIR >= 2) statusTone = 'up';
        } else {
          suggestedKg = '2.5';
          suggestedReps = String(cfg.minRep);
          targetHeadline = `Kordusvahemik täis — proovi +2,5 kg lisaraskust × ${cfg.minRep}`;
          statusTone = 'up';
        }
      } else if (allHitMax && allSameWeight && (prevRIR === null || prevRIR >= 1)) {
        const step = cfg.stepKg || 2.5;
        const nextKg = Math.round((prevTopKg + step) * 10) / 10;
        suggestedKg = String(nextKg);
        suggestedReps = String(cfg.minRep);
        targetHeadline = `Siht täna: ${nextKg} kg × ${cfg.minRep}–${effectiveMaxRep} (+${step} kg vs N${prev.week})`;
        statusTone = 'up';
      } else if (!allSameWeight && prevTopKg > Number(recentSets[0].kg || 0)) {
        suggestedKg = String(prevTopKg);
        suggestedReps = String(prevTopReps);
        targetHeadline = `Siht täna: stabiliseeri kõik tööseeriad ${prevTopKg} kg × ${prevTopReps} peale`;
        statusTone = 'up';
      } else {
        const nextRep = Math.min(effectiveMaxRep, prevTopReps + 1);
        suggestedKg = String(prevTopKg);
        suggestedReps = String(nextRep);
        targetHeadline = `Siht täna: hoia ${prevTopKg} kg ja püüa ${nextRep} kordust seerias`;
      }
    }

    // Live Intra-Workout Feedback (as user checks off sets right now)
    const activeSets = (exLog.sets || []).slice(0, targetSetsCount);
    const doneNow = activeSets.filter(s => s.done);
    let liveFeedback = '';

    if (doneNow.length > 0) {
      let curBestE1RM = 0;
      let curVol = 0;
      doneNow.forEach(s => {
        const k = Number(s.kg) || 0;
        const r = Number(s.reps) || 0;
        curVol += k * r;
        const e1 = this.calcE1RM(k, r);
        if (e1 > curBestE1RM) curBestE1RM = e1;
      });

      const firstReps = Number(doneNow[0].reps) || 0;
      const lastSet = doneNow[doneNow.length - 1];
      const lastReps = Number(lastSet.reps) || 0;
      const lastKg = Number(lastSet.kg) || 0;

      if (doneNow.length >= 2 && lastKg === Number(doneNow[0].kg || 0) && (firstReps - lastReps) >= 3) {
        liveFeedback = `Kordused langesid (${firstReps} → ${lastReps}). Võta enne järgmist seeriat +60 s pausi või langeta raskust 5%.`;
        statusTone = 'warn';
      } else if (!cfg.isPlank && lastReps > 0 && lastReps < cfg.minRep - 1) {
        liveFeedback = `Seeria jäi alla sihtvahemiku (${cfg.repRange}). Järgmises seerias vali veidi kergem raskus puhta tehnikaga.`;
        statusTone = 'warn';
      } else if (curBestE1RM > prevE1RM && prevE1RM > 0) {
        const pct = (((curBestE1RM - prevE1RM) / prevE1RM) * 100).toFixed(1);
        liveFeedback = `Reaalaja edasiminek: e1RM ${curBestE1RM} kg (+${pct}% vs N${prev.week})! Hoia 2–3s kontrolli.`;
        statusTone = 'up';
      } else if (doneNow.length === targetSetsCount) {
        liveFeedback = `Kõik ${targetSetsCount} seeriat tehtud${curVol > 0 ? ` (maht ${Math.round(curVol)} kg)` : ''}. Märgi all viimase seeria RIR.`;
      }
    }

    // Historical note intelligence (e.g. RDL grip note)
    let noteInsight = '';
    const combinedNotes = pastNotes.map(n => n.note.toLowerCase()).join(' ');
    if (cfg.id === 'T2' && (combinedNotes.includes('käed väsivad') || combinedNotes.includes('hoidmisest'))) {
      noteInsight = 'Varasem märkus: haare väsib enne tagareit — kasuta tõsterihmasid (straps), et saaksid tõsta 62,5–65 kg peale.';
    } else if (combinedNotes.includes('väga raske') && statusTone !== 'up') {
      noteInsight = 'Varasem märkus: raskus oli piiri peal — keskendu täna puhtale tempole ilma kehahoovõtuta.';
    }

    return {
      prevSummary,
      prevE1RM,
      suggestedKg,
      suggestedReps,
      targetHeadline,
      liveFeedback,
      noteInsight,
      statusTone,
      hasSuggestion: prev !== null
    };
  },

  analyzeReadiness(state, week, dayIdx) {
    const today = state.diary[`W${week}_D${dayIdx}`] || {};
    const prevKey = dayIdx > 0 ? `W${week}_D${dayIdx - 1}` : (week > 1 ? `W${week - 1}_D6` : null);
    const yesterday = (prevKey && state.diary[prevKey]) ? state.diary[prevKey] : {};

    const sleepVal = today.sleep !== '' && today.sleep !== undefined ? Number(today.sleep)
      : (yesterday.sleep !== '' && yesterday.sleep !== undefined ? Number(yesterday.sleep) : null);
    const feelVal = today.feeling !== '' && today.feeling !== undefined ? Number(today.feeling) : null;
    const mealsCount = Object.values(today.mealsChecked || {}).filter(Boolean).length;

    let score = 82;
    const reasons = [];

    if (sleepVal !== null) {
      if (sleepVal >= 7.5) { score += 10; reasons.push(`uni ${sleepVal}h`); }
      else if (sleepVal >= 6.5) { score += 2; reasons.push(`uni ${sleepVal}h`); }
      else { score -= 22; reasons.push(`vähene uni (${sleepVal}h)`); }
    }
    if (feelVal !== null) {
      if (feelVal >= 4) { score += 8; reasons.push(`enesetunne ${feelVal}/5`); }
      else if (feelVal <= 2) { score -= 20; reasons.push(`madal enesetunne (${feelVal}/5)`); }
    }
    if (today.creatine) score += 3;

    score = Math.max(25, Math.min(99, score));

    let label = 'Valmisolek hea — treeni täismahus';
    let tone = 'ok';
    let actionHint = `Hoia kontrollitud 2–3s negatiivset faasi ja sihtvaru RIR ${window.WEEKS_META[week].targetRIR}.`;

    if (score < 65) {
      label = `Valmisolek madal (${score}%) — taastumine piiratud`;
      tone = 'warn';
      actionHint = 'Soovitus: lülita täna sisse "Väsinud (-1 seeria)" ja jäta igas seerias 3–4 kordust varusse.';
    } else if (sleepVal === null && feelVal === null) {
      label = 'Päeviku sisend täna märkimata';
      tone = 'neutral';
      actionHint = 'Märgi Päeviku vahelehel hommikukaal ja uni, et agent saaks täpsemalt koormust hinnata.';
    } else {
      label = `Valmisolek ${score}% (${reasons.join(', ')})`;
    }

    return { score, label, tone, actionHint, mealsCount };
  },

  computeWeeklyMuscleVolume(state, week) {
    const vol = {};
    Object.keys(window.MUSCLE_LABELS).forEach(m => { vol[m] = 0; });

    ['E', 'T', 'K', 'N', 'R', 'L', 'P'].forEach(code => {
      const sess = state.workouts[`W${week}_${code}`];
      if (!sess || sess.skipped) return;
      const dm = window.WORKOUT_DAYS[code];

      (dm.exercises || []).forEach(ex => {
        const exLog = (sess.exercises || {})[ex.id];
        if (!exLog) return;
        const doneCount = (exLog.sets || []).filter(s => s.done).length;
        if (doneCount > 0 && ex.muscles) {
          Object.entries(ex.muscles).forEach(([mKey, weight]) => {
            vol[mKey] = (vol[mKey] || 0) + doneCount * weight;
          });
        }
      });

      (sess.customExercises || []).forEach(ce => {
        const doneCount = (ce.sets || []).filter(s => s.done || (s.reps !== '' && Number(s.reps) > 0)).length;
        if (doneCount > 0) {
          const mMap = this.classifyCustomExerciseMuscles(ce.name);
          Object.entries(mMap).forEach(([mKey, weight]) => {
            vol[mKey] = (vol[mKey] || 0) + doneCount * weight;
          });
        }
      });
    });

    Object.keys(vol).forEach(k => { vol[k] = Math.round(vol[k] * 10) / 10; });
    return vol;
  },

  findNextUncompletedWorkout(state) {
    for (let w = 1; w <= 8; w++) {
      for (const code of ['E', 'T', 'K', 'N']) {
        const s = state.workouts[`W${w}_${code}`];
        if (s && s.skipped) continue;
        const hasDone = s && Object.values(s.exercises || {}).some(e => (e.sets || []).some(st => st.done));
        if (!hasDone) {
          return { week: w, dayCode: code };
        }
      }
    }
    return { week: state.activeWeek, dayCode: state.activeWorkoutDay === 'R' || state.activeWorkoutDay === 'L' || state.activeWorkoutDay === 'P' ? 'E' : state.activeWorkoutDay };
  },

  generateProgressionHighlights(state) {
    const items = [];
    ['E', 'T', 'K', 'N'].forEach(code => {
      window.WORKOUT_DAYS[code].exercises.forEach(ex => {
        let first = null;
        let latest = null;
        for (let w = 1; w <= 8; w++) {
          const s = state.workouts[`W${w}_${code}`];
          if (!s || s.skipped || !s.exercises || !s.exercises[ex.id]) continue;
          const valid = (s.exercises[ex.id].sets || []).filter(st => st.done);
          if (valid.length === 0) continue;
          let topKg = 0; let topReps = 0; let bestE1 = 0;
          valid.forEach(st => {
            const k = Number(st.kg) || 0;
            const r = Number(st.reps) || 0;
            const e1 = this.calcE1RM(k, r);
            if (e1 > bestE1) bestE1 = e1;
            if (k > topKg || (k === topKg && r > topReps)) { topKg = k; topReps = r; }
          });
          const snap = { w, topKg, topReps, bestE1, rir: s.exercises[ex.id].rir, variant: s.exercises[ex.id].variant };
          if (!first) first = snap;
          latest = snap;
        }
        if (first && latest && latest.w > first.w) {
          const diffKg = Math.round((latest.topKg - first.topKg) * 10) / 10;
          const diffE1Pct = first.bestE1 > 0 && latest.bestE1 > 0
            ? Math.round(((latest.bestE1 - first.bestE1) / first.bestE1) * 1000) / 10
            : 0;
          items.push({
            id: ex.id,
            name: ex.name,
            first,
            latest,
            diffKg,
            diffE1Pct,
            isBodyweight: Boolean(ex.isBodyweight || ex.isPlank)
          });
        }
      });
    });
    return items;
  },

  diagnoseNutritionAndRecovery(state) {
    const insights = [];
    const weekWeights = [];

    for (let w = 1; w <= 8; w++) {
      const wts = [];
      let mealsTotal = 0; let mealDays = 0;
      let ohtuCount = 0; let creatCount = 0; let mollerSum = 0;
      for (let d = 0; d < 7; d++) {
        const e = state.diary[`W${w}_D${d}`];
        if (!e) continue;
        if (e.weight !== '' && !isNaN(Number(e.weight))) wts.push(Number(e.weight));
        const mChecked = Object.values(e.mealsChecked || {}).filter(Boolean).length;
        if (mChecked > 0) { mealsTotal += mChecked; mealDays++; }
        if (e.mealsChecked && e.mealsChecked.ohtu) ohtuCount++;
        if (e.creatine) creatCount++;
        mollerSum += Number(e.mollerMl || 0);
      }
      if (wts.length > 0 || mealDays > 0 || creatCount > 0) {
        weekWeights.push({
          w,
          avgW: wts.length > 0 ? wts.reduce((a, b) => a + b, 0) / wts.length : null,
          wtsCount: wts.length,
          avgMeals: mealDays > 0 ? mealsTotal / mealDays : 0,
          ohtuCount,
          creatCount,
          avgMoller: Math.round(mollerSum / 7)
        });
      }
    }

    const withW = weekWeights.filter(x => x.avgW !== null);
    if (withW.length >= 2) {
      const firstW = withW[0];
      const lastW = withW[withW.length - 1];
      const totalGain = lastW.avgW - firstW.avgW;
      const weeksSpan = Math.max(1, lastW.w - firstW.w);
      const ratePerWeek = totalGain / weeksSpan;

      insights.push({
        tone: ratePerWeek >= 0.1 && ratePerWeek <= 0.35 ? 'ok' : 'warn',
        title: `Kaalutrend N${firstW.w} → N${lastW.w}: ${firstW.avgW.toFixed(2)} kg → ${lastW.avgW.toFixed(2)} kg (${totalGain >= 0 ? '+' : ''}${totalGain.toFixed(2)} kg)`,
        detail: `Keskmine tempo ${ratePerWeek >= 0 ? '+' : ''}${ratePerWeek.toFixed(2)} kg/ndl (siht 93–97 kg suunas on +0,15..+0,25 kg/ndl).`
      });

      // Check recent 3-week plateau + skipped 4th meal
      if (withW.length >= 3) {
        const prev2 = withW[withW.length - 3];
        const recentDiff = lastW.avgW - prev2.avgW;
        if (recentDiff < 0.15 && lastW.ohtuCount <= 2) {
          insights.push({
            tone: 'warn',
            title: 'Kasvupudelikael tuvastatud: 4. toidukord (õhtusöök) jääb sageli vahele',
            detail: `Viimase 2 nädala kaal püsib ~${lastW.avgW.toFixed(1)} kg juures ning N${lastW.w}-s oli 4. toidukord märgitud vaid ${lastW.ohtuCount} päeval. Lisa trennijärgsel süvaõppel kindlasti kohupiim + sai/puuvili, et kaal liiguks 88,5+ kg suunas.`
          });
        }
      }

      // Check Möller's D-vitamin
      if (lastW.avgMoller < 7) {
        insights.push({
          tone: 'neutral',
          title: `Möller's kalamaksaõli: keskmiselt ${lastW.avgMoller} ml/p (siht 10 ml = 20 µg D3)`,
          detail: 'Pimedal ajal (november–märts) hoia 10 ml hommikusöögi juures püsivana immuunsuse ja taastumise toetamiseks.'
        });
      }
    }

    insights.push({
      tone: 'neutral',
      title: 'Tehnika meelespea sinu päevikust',
      detail: 'Märkisid N2-s, et kipud seeriaid liiga kiirelt tegema. Hoia N6–N8 raskematel nädalatel igas korduses 2–3 sekundit kontrollitud langetust — see kasvatab lihasmassi efektiivsemalt ja kaitseb liigeseid.'
    });

    return insights;
  }
};
