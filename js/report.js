(function () {
  function formatClock12FromMins(totalMins) {
    let m = ((Math.round(totalMins) % 1440) + 1440) % 1440;
    const h24 = Math.floor(m / 60);
    const min = String(m % 60).padStart(2, '0');
    const suffix = h24 >= 12 ? 'pm' : 'am';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${h12}:${min} ${suffix}`;
  }

  function formatDuration(totalMin) {
    const mins = Math.max(0, Math.round(totalMin || 0));
    if (mins === 0) return '0m';
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h === 0) return `${m}m`;
    if (m === 0) return `${h}h`;
    return `${h}h ${String(m).padStart(2, '0')}m`;
  }

  function computeSessionTiming(who, completedInfo, dayLog) {
    const stdMin = who === 'eileen' ? 85 : 105;
    if (!completedInfo || !completedInfo.completedAt) {
      return {
        durationMin: stdMin,
        startMinsOfDay: null,
        endMinsOfDay: null,
        rangeLabel: `~${formatDuration(stdMin)}`,
        estimated: true
      };
    }

    const endDate = new Date(completedInfo.completedAt);
    if (Number.isNaN(endDate.getTime())) {
      return {
        durationMin: stdMin,
        startMinsOfDay: null,
        endMinsOfDay: null,
        rangeLabel: `~${formatDuration(stdMin)}`,
        estimated: true
      };
    }

    let durationMin = stdMin;
    let estimated = true;

    const rawStart = completedInfo.startedAt || (dayLog && dayLog.startedAt) || null;
    if (rawStart) {
      const startDate = new Date(rawStart);
      if (!Number.isNaN(startDate.getTime())) {
        const diffMin = Math.round((endDate.getTime() - startDate.getTime()) / 60000);
        // Use measured span (plus 10m warmup buffer) when realistic; otherwise back-calculate from finish time
        if (diffMin >= 25 && diffMin <= 210) {
          durationMin = diffMin + 10;
          estimated = false;
        }
      }
    }

    const endMins = endDate.getHours() * 60 + endDate.getMinutes();
    const startMins = ((endMins - durationMin) % 1440 + 1440) % 1440;

    return {
      durationMin,
      startMinsOfDay: startMins,
      endMinsOfDay: endMins,
      rangeLabel: `~${formatClock12FromMins(startMins)} – ${formatClock12FromMins(endMins)}`,
      shortRange: `${formatClock12FromMins(startMins)} – ${formatClock12FromMins(endMins)}`,
      endLabel: formatClock12FromMins(endMins),
      estimated
    };
  }

  function computeProfileWeeklyStats(who, profileState, weekDates, DATA) {
    const completedDays = (profileState && profileState.completedDays) || {};
    const dailyLogs = (profileState && profileState.dailyLogs) || {};
    const habitsCfg = who === 'eileen' ? DATA.EILEEN_HABITS_CONFIG : DATA.HABITS_CONFIG;
    const waterGoalMl = habitsCfg.waterGoalMl;
    const sleepItems = habitsCfg.sleepItems;

    let daysDone = 0;
    let totalMinutes = 0;
    let exercisesDone = 0;
    let exercisesTotal = 0;
    let waterSumMl = 0;
    let waterDays = 0;
    let sleepDoneSum = 0;
    let sleepDays = 0;

    const startMinsList = [];
    const endMinsList = [];
    const dayBreakdown = {};

    for (const d of weekDates) {
      const doneInfo = completedDays[d.dateKey] || null;
      const log = dailyLogs[d.dateKey] || null;

      if (doneInfo) {
        daysDone++;
        const timing = computeSessionTiming(who, doneInfo, log);
        totalMinutes += timing.durationMin;
        if (timing.startMinsOfDay !== null) startMinsList.push(timing.startMinsOfDay);
        if (timing.endMinsOfDay !== null) endMinsList.push(timing.endMinsOfDay);

        const dCount = Number(doneInfo.doneCount || 0);
        const tCount = Number(doneInfo.totalCount || 0);
        exercisesDone += dCount;
        exercisesTotal += tCount;

        dayBreakdown[d.dateKey] = {
          done: true,
          timing,
          pct: tCount > 0 ? Math.round((dCount / tCount) * 100) : 100
        };
      } else if (log && log.checked) {
        const checkedCount = Object.values(log.checked).filter(Boolean).length;
        if (checkedCount > 0) {
          dayBreakdown[d.dateKey] = {
            done: false,
            inProgress: true,
            checkedCount
          };
        }
      }

      if (log && Number(log.waterMl) > 0) {
        waterSumMl += Number(log.waterMl);
        waterDays++;
      }

      if (log && log.sleep) {
        const sCount = sleepItems.filter((it) => log.sleep[it.id]).length;
        if (sCount > 0) {
          sleepDoneSum += sCount;
          sleepDays++;
        }
      }
    }

    const daysPct = Math.min(100, Math.round((daysDone / 5) * 100));
    const exercisePct =
      exercisesTotal > 0 ? Math.min(100, Math.round((exercisesDone / exercisesTotal) * 100)) : 0;
    const avgWaterMl = waterDays > 0 ? Math.round(waterSumMl / waterDays) : 0;
    const waterPct =
      waterDays > 0 ? Math.min(100, Math.round((avgWaterMl / waterGoalMl) * 100)) : 0;
    const sleepPct =
      sleepDays > 0
        ? Math.min(100, Math.round((sleepDoneSum / (sleepDays * sleepItems.length)) * 100))
        : 0;

    const overallScore = Math.round(
      daysPct * 0.5 + exercisePct * 0.25 + waterPct * 0.15 + sleepPct * 0.1
    );

    let avgWindow = 'Sin cierres esta semana';
    if (startMinsList.length > 0 && endMinsList.length > 0) {
      const avgStart = startMinsList.reduce((a, b) => a + b, 0) / startMinsList.length;
      const avgEnd = endMinsList.reduce((a, b) => a + b, 0) / endMinsList.length;
      avgWindow = `~${formatClock12FromMins(avgStart)} – ${formatClock12FromMins(avgEnd)}`;
    }

    return {
      who,
      name: who === 'eileen' ? 'Eileen' : 'Alejandro',
      daysDone,
      daysPct,
      totalMinutes,
      totalTimeLabel: formatDuration(totalMinutes),
      exercisesDone,
      exercisesTotal,
      exercisePct,
      avgWaterMl,
      avgWaterL: (avgWaterMl / 1000).toFixed(1),
      waterGoalL: (waterGoalMl / 1000).toFixed(1),
      waterPct,
      waterDays,
      sleepPct,
      overallScore,
      avgWindow,
      dayBreakdown
    };
  }

  function buildWeeklyComparison(aleState, eiState, weekDates, DATA) {
    const ale = computeProfileWeeklyStats('alejandro', aleState, weekDates, DATA);
    const ei = computeProfileWeeklyStats('eileen', eiState, weekDates, DATA);
    const combinedMinutes = ale.totalMinutes + ei.totalMinutes;

    const first = weekDates[0];
    const last = weekDates[4] || weekDates[weekDates.length - 1];
    const rangeSubtitle = first && last ? `Semana del ${first.dayNum} al ${last.dayNum}` : 'Esta semana';

    let verdictTitle = '¡A darle con toda esta semana!';
    let verdictCopy = 'Cada vez que cierren un día con "Terminar el Día", aquí se calcularán sus horas y horarios.';
    let winner = 'none';

    if (ale.overallScore > 0 || ei.overallScore > 0) {
      const diff = ale.overallScore - ei.overallScore;
      if (Math.abs(diff) <= 3) {
        winner = 'tie';
        verdictTitle = '¡Empate de pareja impecable!';
        verdictCopy = `Los dos llevan el mismo ritmo (${ale.overallScore}% vs ${ei.overallScore}%) y juntos suman ${formatDuration(combinedMinutes)} entrenando.`;
      } else if (diff > 3) {
        winner = 'alejandro';
        verdictTitle = 'Alejandro lidera la semana';
        verdictCopy = `Va arriba por ${diff} pts (${ale.overallScore}% vs ${ei.overallScore}%). ¡Entre los dos ya acumulan ${formatDuration(combinedMinutes)} de entreno!`;
      } else {
        winner = 'eileen';
        verdictTitle = 'Eileen lidera la semana';
        verdictCopy = `Va arriba por ${Math.abs(diff)} pts (${ei.overallScore}% vs ${ale.overallScore}%). ¡Entre los dos ya acumulan ${formatDuration(combinedMinutes)} de entreno!`;
      }
    }

    return {
      ale,
      ei,
      combinedMinutes,
      combinedTimeLabel: formatDuration(combinedMinutes),
      rangeSubtitle,
      winner,
      verdictTitle,
      verdictCopy,
      weekDates
    };
  }

  function renderMetricBarsRow(title, aleText, aleBarPct, eiText, eiBarPct) {
    const aW = Math.max(0, Math.min(100, aleBarPct));
    const eW = Math.max(0, Math.min(100, eiBarPct));
    return `
      <div class="wr-metric-row">
        <div class="wr-metric-title">${title}</div>
        <div class="wr-bar-pair">
          <div class="wr-bar-line">
            <span class="wr-who is-ale">Ale</span>
            <div class="wr-track"><div class="wr-fill is-ale" style="width:${aW}%"></div></div>
            <span class="wr-val tabular">${aleText}</span>
          </div>
          <div class="wr-bar-line">
            <span class="wr-who is-ei">Eil</span>
            <div class="wr-track"><div class="wr-fill is-ei" style="width:${eW}%"></div></div>
            <span class="wr-val tabular">${eiText}</span>
          </div>
        </div>
      </div>
    `;
  }

  function renderWeeklyModalHtml(report, DATA, icon, isWeekend) {
    const { ale, ei, combinedTimeLabel, winner, verdictTitle, verdictCopy, weekDates } = report;
    const maxMins = Math.max(ale.totalMinutes, ei.totalMinutes, 105);
    const aleHoursBar = ale.totalMinutes > 0 ? Math.round((ale.totalMinutes / maxMins) * 100) : 0;
    const eiHoursBar = ei.totalMinutes > 0 ? Math.round((ei.totalMinutes / maxMins) * 100) : 0;

    const visibleDays = weekDates.filter((d) => {
      if (d.dayIndex >= 1 && d.dayIndex <= 5) return true;
      return Boolean(ale.dayBreakdown[d.dateKey]?.done || ei.dayBreakdown[d.dateKey]?.done);
    });

    const dayRowsHtml = visibleDays
      .map((d) => {
        const meta = DATA.DAYS_META.find((x) => x.index === d.dayIndex) || { short: '?' };
        const aDay = ale.dayBreakdown[d.dateKey];
        const eDay = ei.dayBreakdown[d.dateKey];

        const aCell = aDay && aDay.done
          ? `<span class="wr-day-done is-ale">${icon('check', 11)} ${aDay.timing.shortRange}</span>`
          : aDay && aDay.inProgress
          ? `<span class="wr-day-prog">En curso (${aDay.checkedCount})</span>`
          : `<span class="wr-day-empty">—</span>`;

        const eCell = eDay && eDay.done
          ? `<span class="wr-day-done is-ei">${icon('check', 11)} ${eDay.timing.shortRange}</span>`
          : eDay && eDay.inProgress
          ? `<span class="wr-day-prog">En curso (${eDay.checkedCount})</span>`
          : `<span class="wr-day-empty">—</span>`;

        return `
          <div class="wr-day-row">
            <span class="wr-day-name">${meta.short} ${d.dayNum}</span>
            <div class="wr-day-cells">
              <div class="wr-day-col">${aCell}</div>
              <div class="wr-day-col">${eCell}</div>
            </div>
          </div>
        `;
      })
      .join('');

    return `
      ${
        !isWeekend
          ? `<div class="wr-preview-pill">${icon('calendar', 13)} <span>Vista previa · El cierre completo se destaca cada sábado en la mañana</span></div>`
          : ''
      }

      <div class="wr-vs-card">
        <div class="wr-player ${winner === 'alejandro' ? 'is-leader' : ''}">
          ${winner === 'alejandro' ? `<span class="wr-crown">${icon('crown', 13)}</span>` : ''}
          <div class="wr-avatar"><img src="./assets/stickers/couple-abs.gif" alt="Alejandro" decoding="async" /></div>
          <div class="wr-player-name">Alejandro</div>
          <div class="wr-player-score tabular is-ale">${ale.overallScore}%</div>
          <div class="wr-player-sub tabular">${ale.daysDone}/5 días · ${ale.totalTimeLabel}</div>
        </div>

        <div class="wr-vs-mid">
          <span class="wr-vs-badge">VS</span>
          <div class="wr-combined">
            <strong>${combinedTimeLabel}</strong>
            <span>juntos</span>
          </div>
        </div>

        <div class="wr-player ${winner === 'eileen' ? 'is-leader' : ''}">
          ${winner === 'eileen' ? `<span class="wr-crown">${icon('crown', 13)}</span>` : ''}
          <div class="wr-avatar"><img src="./assets/stickers/eileen-gym.gif" alt="Eileen" decoding="async" /></div>
          <div class="wr-player-name">Eileen</div>
          <div class="wr-player-score tabular is-ei">${ei.overallScore}%</div>
          <div class="wr-player-sub tabular">${ei.daysDone}/5 días · ${ei.totalTimeLabel}</div>
        </div>
      </div>

      <div class="wr-section">
        <div class="wr-section-title">${icon('activity', 14)} <span>Rendimiento cara a cara</span></div>
        ${renderMetricBarsRow('Días entrenados', `${ale.daysDone}/5`, ale.daysPct, `${ei.daysDone}/5`, ei.daysPct)}
        ${renderMetricBarsRow('Horas de entreno aprox.', ale.totalTimeLabel, aleHoursBar, ei.totalTimeLabel, eiHoursBar)}
        ${renderMetricBarsRow('Cumplimiento ejercicios', `${ale.exercisePct}%`, ale.exercisePct, `${ei.exercisePct}%`, ei.exercisePct)}
        ${renderMetricBarsRow(
          'Hidratación (vs meta personal)',
          `${ale.avgWaterL}L (${ale.waterPct}%)`,
          ale.waterPct,
          `${ei.avgWaterL}L (${ei.waterPct}%)`,
          ei.waterPct
        )}
        ${renderMetricBarsRow('Hábitos de sueño', `${ale.sleepPct}%`, ale.sleepPct, `${ei.sleepPct}%`, ei.sleepPct)}
      </div>

      <div class="wr-section">
        <div class="wr-section-title">${icon('clock', 14)} <span>Horarios de entreno (inicio aprox. → cierre)</span></div>
        <div class="wr-schedule-summary">
          <div class="wr-sched-pill">
            <span class="wr-sched-label is-ale">Alejandro suele entrenar</span>
            <strong class="tabular">${ale.avgWindow}</strong>
          </div>
          <div class="wr-sched-pill">
            <span class="wr-sched-label is-ei">Eileen suele entrenar</span>
            <strong class="tabular">${ei.avgWindow}</strong>
          </div>
        </div>
        <p class="wr-sched-note">Calculado a partir de la hora exacta en que cada uno marcó "Terminar el Día".</p>

        <div class="wr-days-table">
          <div class="wr-days-head">
            <span>Día</span>
            <div class="wr-day-cells">
              <span class="wr-who is-ale">Alejandro</span>
              <span class="wr-who is-ei">Eileen</span>
            </div>
          </div>
          ${dayRowsHtml}
        </div>
      </div>

      <div class="wr-verdict">
        <img src="./assets/stickers/badge-trophy.png" alt="" decoding="async" />
        <div>
          <strong>${verdictTitle}</strong>
          <p>${verdictCopy}</p>
        </div>
      </div>
    `;
  }

  window.FitCouple = window.FitCouple || {};
  window.FitCouple.Report = {
    buildWeeklyComparison,
    renderWeeklyModalHtml,
    formatDuration
  };
})();