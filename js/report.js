(function () {
  const MONTH_NAMES_ES = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
  ];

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
    const isExpress = Boolean(completedInfo && completedInfo.isExpress);
    const stdMin = isExpress ? 30 : who === 'eileen' ? 85 : 105;

    if (!completedInfo || !completedInfo.completedAt) {
      return {
        durationMin: stdMin,
        startMinsOfDay: null,
        endMinsOfDay: null,
        rangeLabel: `~${formatDuration(stdMin)}`,
        shortRange: `~${formatDuration(stdMin)}`,
        isExpress,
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
        shortRange: `~${formatDuration(stdMin)}`,
        isExpress,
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
        const minBound = isExpress ? 15 : 25;
        const maxBound = isExpress ? 70 : 210;
        if (diffMin >= minBound && diffMin <= maxBound) {
          durationMin = diffMin + (isExpress ? 5 : 10);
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
      isExpress,
      estimated
    };
  }

  function computePeriodStats(who, profileState, dateItems, targetDays, DATA) {
    const completedDays = (profileState && profileState.completedDays) || {};
    const dailyLogs = (profileState && profileState.dailyLogs) || {};
    const habitsCfg = who === 'eileen' ? DATA.EILEEN_HABITS_CONFIG : DATA.HABITS_CONFIG;
    const waterGoalMl = habitsCfg.waterGoalMl;
    const sleepItems = habitsCfg.sleepItems;

    let daysDone = 0;
    let expressDays = 0;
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

    for (const d of dateItems) {
      const doneInfo = completedDays[d.dateKey] || null;
      const log = dailyLogs[d.dateKey] || null;

      if (doneInfo) {
        daysDone++;
        if (doneInfo.isExpress) expressDays++;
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
          isExpress: Boolean(doneInfo.isExpress),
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

    const safeTarget = Math.max(1, targetDays);
    const daysPct = Math.min(100, Math.round((daysDone / safeTarget) * 100));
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

    let avgWindow = 'Sin cierres aún';
    if (startMinsList.length > 0 && endMinsList.length > 0) {
      const avgStart = startMinsList.reduce((a, b) => a + b, 0) / startMinsList.length;
      const avgEnd = endMinsList.reduce((a, b) => a + b, 0) / endMinsList.length;
      avgWindow = `~${formatClock12FromMins(avgStart)} – ${formatClock12FromMins(avgEnd)}`;
    }

    return {
      who,
      name: who === 'eileen' ? 'Eileen' : 'Alejandro',
      daysDone,
      targetDays: safeTarget,
      expressDays,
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

  function computeVerdict(ale, ei, combinedMinutes, periodLabel) {
    let verdictTitle = `¡A darle con toda ${periodLabel}!`;
    let verdictCopy = 'Al marcar "Terminar el Día" se guardan automáticamente los días, porcentajes y horarios.';
    let winner = 'none';

    if (ale.overallScore > 0 || ei.overallScore > 0) {
      const diff = ale.overallScore - ei.overallScore;
      if (Math.abs(diff) <= 3) {
        winner = 'tie';
        verdictTitle = '¡Empate de pareja impecable!';
        verdictCopy = `Llevan prácticamente el mismo ritmo (${ale.overallScore}% vs ${ei.overallScore}%) y juntos suman ${formatDuration(combinedMinutes)} entrenando.`;
      } else if (diff > 3) {
        winner = 'alejandro';
        verdictTitle = `Alejandro lidera ${periodLabel}`;
        verdictCopy = `Va arriba por ${diff} pts (${ale.overallScore}% vs ${ei.overallScore}%). ¡Juntos acumulan ${formatDuration(combinedMinutes)} entrenando!`;
      } else {
        winner = 'eileen';
        verdictTitle = `Eileen lidera ${periodLabel}`;
        verdictCopy = `Va arriba por ${Math.abs(diff)} pts (${ei.overallScore}% vs ${ale.overallScore}%). ¡Juntos acumulan ${formatDuration(combinedMinutes)} entrenando!`;
      }
    }
    return { winner, verdictTitle, verdictCopy };
  }

  function buildWeeklyComparison(aleState, eiState, weekDates, DATA, Storage) {
    const ale = computePeriodStats('alejandro', aleState, weekDates, 5, DATA);
    const ei = computePeriodStats('eileen', eiState, weekDates, 5, DATA);
    const combinedMinutes = ale.totalMinutes + ei.totalMinutes;
    const coupleDays = weekDates.filter(
      (d) => ale.dayBreakdown[d.dateKey]?.done && ei.dayBreakdown[d.dateKey]?.done
    ).length;
    const coupleStreak = Storage ? Storage.getCoupleStreakInfo(aleState, eiState) : { streak: 0, totalCoupleDays: 0 };

    const first = weekDates[0];
    const last = weekDates[4] || weekDates[weekDates.length - 1];
    const rangeSubtitle = first && last ? `Semana del ${first.dayNum} al ${last.dayNum}` : 'Esta semana';
    const verdict = computeVerdict(ale, ei, combinedMinutes, 'la semana');

    return {
      ale,
      ei,
      coupleDays,
      coupleStreak,
      combinedMinutes,
      combinedTimeLabel: formatDuration(combinedMinutes),
      rangeSubtitle,
      ...verdict,
      weekDates
    };
  }

  function buildMonthlyComparison(aleState, eiState, year, monthIndex, DATA, Storage) {
    const cal = Storage.getMonthDates(year, monthIndex);
    const weekdaysInMonth = cal.days.filter((d) => d.dayIndex >= 1 && d.dayIndex <= 5).length;
    const ale = computePeriodStats('alejandro', aleState, cal.days, weekdaysInMonth, DATA);
    const ei = computePeriodStats('eileen', eiState, cal.days, weekdaysInMonth, DATA);
    const combinedMinutes = ale.totalMinutes + ei.totalMinutes;
    const coupleDays = cal.days.filter(
      (d) => ale.dayBreakdown[d.dateKey]?.done && ei.dayBreakdown[d.dateKey]?.done
    ).length;
    const coupleStreak = Storage.getCoupleStreakInfo(aleState, eiState);
    const monthTitle = `${MONTH_NAMES_ES[monthIndex]} ${year}`;
    const verdict = computeVerdict(ale, ei, combinedMinutes, `en ${MONTH_NAMES_ES[monthIndex]}`);

    return {
      year,
      monthIndex,
      monthTitle,
      cal,
      weekdaysInMonth,
      ale,
      ei,
      coupleDays,
      coupleStreak,
      combinedMinutes,
      combinedTimeLabel: formatDuration(combinedMinutes),
      ...verdict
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

  function renderVsCard(ale, ei, combinedTimeLabel, winner, coupleDays, coupleStreakCount) {
    const aleEx = ale.expressDays > 0 ? ` · ${ale.expressDays} exp` : '';
    const eiEx = ei.expressDays > 0 ? ` · ${ei.expressDays} exp` : '';
    return `
      <div class="wr-vs-card">
        <div class="wr-player ${winner === 'alejandro' ? 'is-leader' : ''}">
          ${winner === 'alejandro' ? `<span class="wr-crown">MVP</span>` : ''}
          <div class="wr-avatar"><img src="./assets/stickers/couple-abs.gif" alt="Alejandro" decoding="async" /></div>
          <div class="wr-player-name">Alejandro</div>
          <div class="wr-player-score tabular is-ale">${ale.overallScore}%</div>
          <div class="wr-player-sub tabular">${ale.daysDone}/${ale.targetDays} días · ${ale.totalTimeLabel}${aleEx}</div>
        </div>

        <div class="wr-vs-mid">
          <span class="wr-vs-badge">VS</span>
          <div class="wr-combined">
            <strong>${combinedTimeLabel}</strong>
            <span>juntos</span>
          </div>
          <div class="wr-combo-chip tabular">${coupleDays} ${coupleDays === 1 ? 'combo' : 'combos'}</div>
        </div>

        <div class="wr-player ${winner === 'eileen' ? 'is-leader' : ''}">
          ${winner === 'eileen' ? `<span class="wr-crown">MVP</span>` : ''}
          <div class="wr-avatar"><img src="./assets/stickers/eileen-gym.gif" alt="Eileen" decoding="async" /></div>
          <div class="wr-player-name">Eileen</div>
          <div class="wr-player-score tabular is-ei">${ei.overallScore}%</div>
          <div class="wr-player-sub tabular">${ei.daysDone}/${ei.targetDays} días · ${ei.totalTimeLabel}${eiEx}</div>
        </div>
      </div>
      <div class="wr-couple-strip">
        <img src="./assets/stickers/badge-heart.png" alt="" decoding="async" />
        <span>Racha en pareja actual: <strong>${coupleStreakCount} ${coupleStreakCount === 1 ? 'día' : 'días'} juntos</strong> · Días combo en este periodo: <strong>${coupleDays}</strong></span>
      </div>
    `;
  }

  function renderWeeklyModalHtml(report, DATA, icon, isWeekend) {
    const { ale, ei, combinedTimeLabel, winner, verdictTitle, verdictCopy, weekDates, coupleDays, coupleStreak } = report;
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
          ? `<span class="wr-day-done is-ale">${icon('check', 11)} ${aDay.timing.shortRange}${aDay.isExpress ? ' <em>30m</em>' : ''}</span>`
          : aDay && aDay.inProgress
          ? `<span class="wr-day-prog">En curso (${aDay.checkedCount})</span>`
          : `<span class="wr-day-empty">—</span>`;

        const eCell = eDay && eDay.done
          ? `<span class="wr-day-done is-ei">${icon('check', 11)} ${eDay.timing.shortRange}${eDay.isExpress ? ' <em>30m</em>' : ''}</span>`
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

      ${renderVsCard(ale, ei, combinedTimeLabel, winner, coupleDays, coupleStreak ? coupleStreak.streak : 0)}

      <div class="wr-section">
        <div class="wr-section-title">${icon('activity', 14)} <span>Rendimiento semanal</span></div>
        ${renderMetricBarsRow('Días entrenados', `${ale.daysDone}/5`, ale.daysPct, `${ei.daysDone}/5`, ei.daysPct)}
        ${renderMetricBarsRow('Horas de entreno aprox.', ale.totalTimeLabel, aleHoursBar, ei.totalTimeLabel, eiHoursBar)}
        ${renderMetricBarsRow('Porcentaje de ejercicios', `${ale.exercisePct}%`, ale.exercisePct, `${ei.exercisePct}%`, ei.exercisePct)}
        ${renderMetricBarsRow('Hidratación (vs meta)', `${ale.avgWaterL}L (${ale.waterPct}%)`, ale.waterPct, `${ei.avgWaterL}L (${ei.waterPct}%)`, ei.waterPct)}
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
        <p class="wr-sched-note">Incluye días normales y días Modo Express (30m) calculados según la hora en que marcaron "Terminar el Día".</p>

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

  function renderMonthlyModalHtml(monthly, icon, selectedDateKey) {
    const { cal, monthTitle, ale, ei, coupleDays, coupleStreak, combinedTimeLabel, winner, verdictTitle, verdictCopy } = monthly;
    const maxMins = Math.max(ale.totalMinutes, ei.totalMinutes, 105);
    const aleHoursBar = ale.totalMinutes > 0 ? Math.round((ale.totalMinutes / maxMins) * 100) : 0;
    const eiHoursBar = ei.totalMinutes > 0 ? Math.round((ei.totalMinutes / maxMins) * 100) : 0;

    let cellsHtml = '';
    for (let i = 0; i < cal.leadingBlanks; i++) {
      cellsHtml += `<div class="mcal-cell is-blank"></div>`;
    }

    for (const d of cal.days) {
      const aDone = Boolean(ale.dayBreakdown[d.dateKey]?.done);
      const eDone = Boolean(ei.dayBreakdown[d.dateKey]?.done);
      const both = aDone && eDone;
      const hasExpress = Boolean(ale.dayBreakdown[d.dateKey]?.isExpress || ei.dayBreakdown[d.dateKey]?.isExpress);
      const isSelected = selectedDateKey === d.dateKey;

      const stateClass = both
        ? 'is-both'
        : aDone
        ? 'is-ale'
        : eDone
        ? 'is-ei'
        : '';

      cellsHtml += `
        <button
          type="button"
          class="mcal-cell ${stateClass} ${d.isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''}"
          data-cal-date="${d.dateKey}"
        >
          <span class="mcal-num tabular">${d.dayNum}</span>
          <span class="mcal-dots">
            ${aDone ? '<i class="mcal-dot is-ale"></i>' : ''}
            ${eDone ? '<i class="mcal-dot is-ei"></i>' : ''}
          </span>
          ${hasExpress ? '<span class="mcal-exp" title="Modo Express 30m"></span>' : ''}
        </button>
      `;
    }

    let detailHtml = '';
    if (selectedDateKey) {
      const aD = ale.dayBreakdown[selectedDateKey];
      const eD = ei.dayBreakdown[selectedDateKey];
      const parts = selectedDateKey.split('-');
      const label = `${Number(parts[2])} ${MONTH_NAMES_ES[Number(parts[1]) - 1]}`;
      const aTxt = aD && aD.done
        ? `${aD.timing.shortRange} (${aD.pct}%${aD.isExpress ? ' · Express 30m' : ''})`
        : 'Sin registro';
      const eTxt = eD && eD.done
        ? `${eD.timing.shortRange} (${eD.pct}%${eD.isExpress ? ' · Express 30m' : ''})`
        : 'Sin registro';
      detailHtml = `
        <div class="mcal-detail-box">
          <div class="mcal-detail-date">${label}</div>
          <div class="mcal-detail-line"><span class="wr-who is-ale">Ale:</span> <span>${aTxt}</span></div>
          <div class="mcal-detail-line"><span class="wr-who is-ei">Eil:</span> <span>${eTxt}</span></div>
        </div>
      `;
    }

    return `
      <div class="wr-section">
        <div class="mcal-nav">
          <button type="button" class="mcal-nav-btn" data-month-delta="-1" aria-label="Mes anterior">${icon('chevronLeft', 16)}</button>
          <strong class="mcal-month-title">${monthTitle}</strong>
          <button type="button" class="mcal-nav-btn" data-month-delta="1" aria-label="Mes siguiente">${icon('chevronRight', 16)}</button>
        </div>

        <div class="mcal-weekdays">
          <span>L</span><span>M</span><span>X</span><span>J</span><span>V</span><span>S</span><span>D</span>
        </div>
        <div class="mcal-grid">
          ${cellsHtml}
        </div>

        <div class="mcal-legend">
          <span><i class="mcal-dot is-ale"></i> Alejandro</span>
          <span><i class="mcal-dot is-ei"></i> Eileen</span>
          <span><i class="mcal-dot is-both"></i> Ambos (Combo)</span>
          <span><i class="mcal-dot is-exp"></i> Express 30m</span>
        </div>
        ${detailHtml}
      </div>

      ${renderVsCard(ale, ei, combinedTimeLabel, winner, coupleDays, coupleStreak ? coupleStreak.streak : 0)}

      <div class="wr-section">
        <div class="wr-section-title">${icon('activity', 14)} <span>Métricas de ${monthTitle}</span></div>
        ${renderMetricBarsRow('Días entrenados del mes', `${ale.daysDone}/${ale.targetDays}`, ale.daysPct, `${ei.daysDone}/${ei.targetDays}`, ei.daysPct)}
        ${renderMetricBarsRow('Horas totales del mes', ale.totalTimeLabel, aleHoursBar, ei.totalTimeLabel, eiHoursBar)}
        ${renderMetricBarsRow('Cumplimiento ejercicios', `${ale.exercisePct}%`, ale.exercisePct, `${ei.exercisePct}%`, ei.exercisePct)}
        ${renderMetricBarsRow('Hidratación mensual', `${ale.avgWaterL}L (${ale.waterPct}%)`, ale.waterPct, `${ei.avgWaterL}L (${ei.waterPct}%)`, ei.waterPct)}
        ${renderMetricBarsRow('Hábitos de sueño', `${ale.sleepPct}%`, ale.sleepPct, `${ei.sleepPct}%`, ei.sleepPct)}
      </div>

      <div class="wr-section">
        <div class="wr-section-title">${icon('clock', 14)} <span>Horario promedio en ${monthTitle}</span></div>
        <div class="wr-schedule-summary">
          <div class="wr-sched-pill">
            <span class="wr-sched-label is-ale">Alejandro</span>
            <strong class="tabular">${ale.avgWindow}</strong>
          </div>
          <div class="wr-sched-pill">
            <span class="wr-sched-label is-ei">Eileen</span>
            <strong class="tabular">${ei.avgWindow}</strong>
          </div>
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
    buildMonthlyComparison,
    renderWeeklyModalHtml,
    renderMonthlyModalHtml,
    formatDuration
  };
})();