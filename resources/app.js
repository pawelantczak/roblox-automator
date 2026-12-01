(function () {
  let isRunning = false;
  let currentConfig = {};
  let currentAfkMinutes = 10;
  let currentScanSeconds = 15;
  let logsPaused = false;
  let isProgrammaticScroll = false;
  let pendingLogs = [];
  let localScanRem = null;
  let localAfkRem = null;

  setInterval(() => {
    if (!isRunning) return;
    if (localScanRem !== null && localScanRem > 0) {
      localScanRem -= 1;
      const scanEl = document.getElementById('ribbonScanStatus');
      if (scanEl) scanEl.textContent = `${localScanRem}s`;
    }
    if (localAfkRem !== null && localAfkRem > 0) {
      localAfkRem -= 1;
      const afkEl = document.getElementById('ribbonAfkStatus');
      if (afkEl) afkEl.textContent = formatDuration(localAfkRem);
    }
    document.querySelectorAll('.card-macro-rem').forEach((el) => {
      const rem = parseInt(el.dataset.rem || '0', 10);
      if (rem > 1) {
        const next = rem - 1;
        el.dataset.rem = String(next);
        el.textContent = `${next}s`;
      } else if (rem === 1) {
        el.dataset.rem = '0';
        el.textContent = 'planned';
      }
    });
  }, 1000);

  function sendCommand(cmd) {
    if (window.ipc && window.ipc.postMessage) {
      window.ipc.postMessage(JSON.stringify(cmd));
    }
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDuration(secs) {
    if (secs === null || secs === undefined) return '--';
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    if (h > 0) {
      return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m`;
    }
    return `${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
  }

  const toggleMasterBtn = document.getElementById('toggleMasterBtn');
  const pulseDot = document.getElementById('pulseDot');
  const pulseLabel = document.getElementById('pulseLabel');
  const logsConsole = document.getElementById('logsConsole');
  const resumeLogsBtn = document.getElementById('resumeLogsBtn');
  const settingsModal = document.getElementById('settingsModal');
  const settingsError = document.getElementById('settingsError');

  toggleMasterBtn.addEventListener('click', () => {
    sendCommand({ type: isRunning ? 'stopAutomator' : 'startAutomator' });
  });

  document.getElementById('testJumpBtn').addEventListener('click', () => {
    sendCommand({ type: 'triggerTestJump' });
  });

  const ribbonEventEnabled = document.getElementById('ribbonEventEnabled');
  const ribbonEventToggleLabel = document.getElementById('ribbonEventToggleLabel');
  const ribbonEventKeywords = document.getElementById('ribbonEventKeywords');

  function sendEventTrackingUpdate() {
    const keywords = ribbonEventKeywords.value
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    const enabled = Boolean(ribbonEventEnabled.checked);
    ribbonEventToggleLabel.textContent = enabled ? 'ON' : 'OFF';
    ribbonEventToggleLabel.style.color = enabled ? '#34d399' : '#64748b';
    sendCommand({ type: 'setEventTracking', enabled, keywords });
  }

  ribbonEventEnabled.addEventListener('change', sendEventTrackingUpdate);
  ribbonEventKeywords.addEventListener('change', sendEventTrackingUpdate);
  ribbonEventKeywords.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      sendEventTrackingUpdate();
      ribbonEventKeywords.blur();
    }
  });

  document.getElementById('scanUpBtn').addEventListener('click', () => {
    const next = Math.min(60, currentScanSeconds + 1);
    if (next !== currentScanSeconds) {
      currentScanSeconds = next;
      document.getElementById('ribbonScanSeconds').textContent = `${next}s`;
      sendCommand({ type: 'setScanInterval', seconds: next });
    }
  });

  document.getElementById('scanDownBtn').addEventListener('click', () => {
    const next = Math.max(1, currentScanSeconds - 1);
    if (next !== currentScanSeconds) {
      currentScanSeconds = next;
      document.getElementById('ribbonScanSeconds').textContent = `${next}s`;
      sendCommand({ type: 'setScanInterval', seconds: next });
    }
  });

  document.getElementById('afkUpBtn').addEventListener('click', () => {
    const next = Math.min(19, currentAfkMinutes + 1);
    if (next !== currentAfkMinutes) {
      currentAfkMinutes = next;
      document.getElementById('ribbonAfkMinutes').textContent = `${next}m`;
      sendCommand({ type: 'setAntiAfkInterval', minutes: next });
    }
  });

  document.getElementById('afkDownBtn').addEventListener('click', () => {
    const next = Math.max(1, currentAfkMinutes - 1);
    if (next !== currentAfkMinutes) {
      currentAfkMinutes = next;
      document.getElementById('ribbonAfkMinutes').textContent = `${next}m`;
      sendCommand({ type: 'setAntiAfkInterval', minutes: next });
    }
  });

  // Macro controls wired to backend recorder & replayer
  const macroStatBox = document.getElementById('macroStatBox');
  const ribbonMacroEnabled = document.getElementById('ribbonMacroEnabled');
  const ribbonMacroToggleLabel = document.getElementById('ribbonMacroToggleLabel');
  const macroRecordBtn = document.getElementById('macroRecordBtn');
  const macroWindowSelect = document.getElementById('macroWindowSelect');
  const macroPlayBtn = document.getElementById('macroPlayBtn');
  const macroClearBtn = document.getElementById('macroClearBtn');
  const macroSummaryLabel = document.getElementById('macroSummaryLabel');
  let macroRecordingState = false;
  let macroPlayingState = false;

  ribbonMacroEnabled.addEventListener('change', () => {
    const on = ribbonMacroEnabled.checked;
    ribbonMacroToggleLabel.textContent = on ? 'ON' : 'OFF';
    ribbonMacroToggleLabel.style.color = on ? '#fbbf24' : '#94a3b8';
    sendCommand({ type: 'setMacroEnabled', enabled: on });
  });

  macroRecordBtn.addEventListener('click', () => {
    if (macroRecordingState) {
      sendCommand({ type: 'stopMacroRecording' });
    } else {
      const idx = parseInt(macroWindowSelect.value, 10);
      sendCommand({ type: 'startMacroRecording', windowIndex: Number.isNaN(idx) ? 0 : idx });
    }
  });

  macroPlayBtn.addEventListener('click', () => {
    const idx = parseInt(macroWindowSelect.value, 10);
    sendCommand({ type: 'testMacro', windowIndex: Number.isNaN(idx) ? 0 : idx });
  });

  macroClearBtn.addEventListener('click', () => {
    if (macroPlayingState) {
      sendCommand({ type: 'stopMacroPlayback' });
    } else {
      sendCommand({ type: 'clearMacro' });
    }
  });

  function renderLogs(logs) {
    if (logs && logs.length > 0) {
      logsConsole.innerHTML = logs.map(entry => {
        const cls = entry.level === 'error'
          ? 'log-error'
          : entry.level === 'warn'
            ? 'log-warn'
            : entry.level === 'action'
              ? 'log-action'
              : 'log-info';
        return `<div class="${cls} mono">[${escapeHtml(entry.timestamp)}] ${escapeHtml(entry.message)}</div>`;
      }).join('');
    } else {
      logsConsole.innerHTML = '<div class="mono" style="color:#64748b">// Console cleared</div>';
    }
    isProgrammaticScroll = true;
    logsConsole.scrollTop = logsConsole.scrollHeight;
    requestAnimationFrame(() => {
      isProgrammaticScroll = false;
    });
  }

  logsConsole.addEventListener('scroll', () => {
    if (isProgrammaticScroll) return;
    const distanceFromBottom = logsConsole.scrollHeight - logsConsole.scrollTop - logsConsole.clientHeight;
    if (distanceFromBottom > 12 && !logsPaused) {
      logsPaused = true;
      resumeLogsBtn.classList.remove('hidden');
    }
  });

  resumeLogsBtn.addEventListener('click', () => {
    logsPaused = false;
    resumeLogsBtn.classList.add('hidden');
    renderLogs(pendingLogs);
  });

  document.getElementById('downloadLogsBtn').addEventListener('click', () => {
    sendCommand({ type: 'exportLogsJsonl' });
  });

  document.getElementById('clearLogsBtn').addEventListener('click', () => {
    logsPaused = false;
    pendingLogs = [];
    resumeLogsBtn.classList.add('hidden');
    logsConsole.innerHTML = '';
    sendCommand({ type: 'clearLogs' });
  });

  document.getElementById('openSettingsBtn').addEventListener('click', () => {
    settingsError.classList.add('hidden');
    sendCommand({ type: 'getConfig' });
    settingsModal.classList.remove('hidden');
  });

  document.getElementById('closeSettingsBtn').addEventListener('click', () => {
    settingsModal.classList.add('hidden');
  });
  document.getElementById('cancelSettingsBtn').addEventListener('click', () => {
    settingsModal.classList.add('hidden');
  });

  document.getElementById('settingsForm').addEventListener('submit', (e) => {
    e.preventDefault();
    settingsError.classList.add('hidden');

    const splitList = (id) => document.getElementById(id).value.split(',').map(s => s.trim()).filter(Boolean);
    const prevUiStrings = currentConfig.uiStrings || {};
    const appTitle = prevUiStrings.appTitle || 'Roblox Automator';

    const updated = {
      ...currentConfig,
      checkIntervalSeconds: parseFloat(document.getElementById('cfgInterval').value) || 15.0,
      uiRefreshIntervalMs: Math.round((parseFloat(document.getElementById('cfgUiRefreshSec').value) || 2.0) * 1000),
      reconnectCooldownSeconds: parseFloat(document.getElementById('cfgCooldown').value) || 30.0,
      targetProcessNames: splitList('cfgTargetProcesses'),
      reconnectButtonPhrases: splitList('cfgReconnectButtonPhrases'),
      disconnectKeywords: splitList('cfgDisconnectKeywords'),
      ignorePhrases: splitList('cfgIgnorePhrases'),
      macroDelaySeconds: (() => {
        const v = parseFloat(document.getElementById('cfgMacroDelaySeconds').value);
        return Number.isNaN(v) ? 30.0 : v;
      })(),
      debugMode: document.getElementById('cfgDebugMode').checked,
      uiStrings: {
        ...prevUiStrings,
        appTitle
      }
    };

    sendCommand({ type: 'saveConfig', config: updated });
  });

  function populateConfig(cfg) {
    currentConfig = cfg;
    document.getElementById('cfgInterval').value = cfg.checkIntervalSeconds ?? 15.0;
    document.getElementById('cfgUiRefreshSec').value = ((cfg.uiRefreshIntervalMs ?? 2000) / 1000);
    document.getElementById('cfgCooldown').value = cfg.reconnectCooldownSeconds ?? 30.0;
    document.getElementById('cfgTargetProcesses').value = (cfg.targetProcessNames ?? []).join(', ');
    const buttonPhrases = cfg.reconnectButtonPhrases || [];
    document.getElementById('cfgReconnectButtonPhrases').value = Array.isArray(buttonPhrases) ? buttonPhrases.join(', ') : buttonPhrases;
    document.getElementById('cfgDisconnectKeywords').value = (cfg.disconnectKeywords ?? []).join(', ');
    document.getElementById('cfgIgnorePhrases').value = (cfg.ignorePhrases ?? []).join(', ');
    document.getElementById('cfgMacroDelaySeconds').value = cfg.macroDelaySeconds ?? 30.0;
    document.getElementById('cfgDebugMode').checked = cfg.debugMode ?? false;

    const appTitle = cfg.uiStrings?.appTitle || 'Roblox Automator';
    document.title = appTitle;
  }

  function renderTelemetry(data) {
    isRunning = Boolean(data.running);

    if (isRunning) {
      toggleMasterBtn.className = 'btn btn-danger mono';
      toggleMasterBtn.textContent = 'Stop All';
      pulseDot.classList.add('active');
      if (data.sessionUptimeSecs !== null && data.sessionUptimeSecs !== undefined) {
        pulseLabel.textContent = formatDuration(data.sessionUptimeSecs);
        pulseLabel.style.color = '#34d399';
      } else {
        pulseLabel.textContent = 'RUNNING';
        pulseLabel.style.color = '#34d399';
      }
    } else {
      toggleMasterBtn.className = 'btn btn-primary mono';
      toggleMasterBtn.textContent = 'Start All';
      pulseDot.classList.remove('active');
      pulseLabel.textContent = 'STOPPED';
      pulseLabel.style.color = '#94a3b8';
    }

    if (data.appVersion) {
      const verEl = document.getElementById('appVersionBadge');
      if (verEl) {
        verEl.textContent = `v${data.appVersion}`;
      }
    }

    const winCount = data.instances ? data.instances.length : 0;
    document.getElementById('activeWinsCount').textContent = winCount;
    const winsUnitEl = document.getElementById('activeWinsUnit');
    if (winsUnitEl) {
      winsUnitEl.textContent = winCount === 1 ? 'window' : 'windows';
    }

    const restarts = data.totalRestarts ?? 0;
    document.getElementById('ribbonTotalRestarts').textContent = `${restarts} ${restarts === 1 ? 'rejoin' : 'rejoins'}`;

    if (macroWindowSelect) {
      const prevVal = macroWindowSelect.value;
      if (winCount === 0) {
        if (macroWindowSelect.options.length !== 1 || macroWindowSelect.options[0].value !== '') {
          macroWindowSelect.innerHTML = '<option value="">--</option>';
        }
        macroWindowSelect.disabled = true;
      } else {
        macroWindowSelect.disabled = false;
        const needsRebuild =
          macroWindowSelect.options.length !== winCount ||
          (macroWindowSelect.options.length > 0 && macroWindowSelect.options[0].value === '');
        if (needsRebuild) {
          macroWindowSelect.innerHTML = Array.from({ length: winCount }, (_, i) => {
            return `<option value="${i}">#${i + 1}</option>`;
          }).join('');
          if (prevVal && Array.from(macroWindowSelect.options).some(o => o.value === prevVal)) {
            macroWindowSelect.value = prevVal;
          }
        }
      }
    }

    if (ribbonMacroEnabled) {
      const mOn = Boolean(data.macroEnabled);
      ribbonMacroEnabled.checked = mOn;
      ribbonMacroToggleLabel.textContent = mOn ? 'ON' : 'OFF';
      ribbonMacroToggleLabel.style.color = mOn ? '#fbbf24' : '#94a3b8';
    }

    macroRecordingState = Boolean(data.macroRecording);
    macroPlayingState = Boolean(data.macroPlaying);
    macroRecordBtn.classList.toggle('recording', macroRecordingState);
    macroStatBox.classList.toggle('recording', macroRecordingState);
    macroRecordBtn.title = macroRecordingState ? 'Stop macro recording' : 'Record macro in selected window';
    macroRecordBtn.disabled = macroPlayingState || (!macroRecordingState && winCount === 0);

    const stepCount = data.macroStepCount ?? 0;
    const durSecs = ((data.macroDurationMs ?? 0) / 1000).toFixed(1);
    if (macroRecordingState && data.macroCountdownSecs) {
      macroSummaryLabel.textContent = `Starting in ${data.macroCountdownSecs}...`;
      macroSummaryLabel.style.color = '#fbbf24';
    } else if (macroRecordingState) {
      macroSummaryLabel.textContent = 'Recording (leave win)...';
      macroSummaryLabel.style.color = '#fb7185';
    } else if (macroPlayingState) {
      macroSummaryLabel.textContent = 'Playing macro...';
      macroSummaryLabel.style.color = '#34d399';
    } else if (stepCount > 0) {
      macroSummaryLabel.textContent = `${stepCount} steps · ${durSecs}s`;
      macroSummaryLabel.style.color = '#34d399';
    } else {
      macroSummaryLabel.textContent = 'No macro';
      macroSummaryLabel.style.color = '';
    }
    macroPlayBtn.disabled = macroRecordingState || macroPlayingState || stepCount === 0 || winCount === 0;
    if (macroPlayingState) {
      macroClearBtn.innerHTML = '&#9632;';
      macroClearBtn.classList.add('macro-stop-btn');
      macroClearBtn.title = 'Stop macro playback';
      macroClearBtn.disabled = false;
    } else {
      macroClearBtn.innerHTML = '&#10005;';
      macroClearBtn.classList.remove('macro-stop-btn');
      macroClearBtn.title = 'Clear recorded macro';
      macroClearBtn.disabled = macroRecordingState || stepCount === 0;
    }

    if (data.scanIntervalSeconds) {
      currentScanSeconds = data.scanIntervalSeconds;
      document.getElementById('ribbonScanSeconds').textContent = `${currentScanSeconds}s`;
    }
    const scanStatusEl = document.getElementById('ribbonScanStatus');
    if (!isRunning) {
      localScanRem = null;
      scanStatusEl.textContent = 'PAUSED';
      scanStatusEl.style.color = '#94a3b8';
    } else {
      localScanRem = data.nextScanRemainingSecs ?? 0;
      scanStatusEl.textContent = `${localScanRem}s`;
      scanStatusEl.style.color = '#38bdf8';
    }

    const eventOn = Boolean(data.autoTeleportToEvent);
    ribbonEventEnabled.checked = eventOn;
    ribbonEventToggleLabel.textContent = eventOn ? 'ON' : 'OFF';
    ribbonEventToggleLabel.style.color = eventOn ? '#34d399' : '#64748b';
    if (document.activeElement !== ribbonEventKeywords && Array.isArray(data.eventTargetKeywords)) {
      ribbonEventKeywords.value = data.eventTargetKeywords.join(', ');
    }

    if (data.antiAfkIntervalMinutes) {
      currentAfkMinutes = data.antiAfkIntervalMinutes;
      document.getElementById('ribbonAfkMinutes').textContent = `${currentAfkMinutes}m`;
    }

    const afkStatusEl = document.getElementById('ribbonAfkStatus');
    if (!data.antiAfkEnabled) {
      localAfkRem = null;
      afkStatusEl.textContent = 'OFF';
      afkStatusEl.style.color = '#64748b';
    } else if (!isRunning) {
      localAfkRem = null;
      afkStatusEl.textContent = 'PAUSED';
      afkStatusEl.style.color = '#94a3b8';
    } else {
      localAfkRem = data.nextAfkRemainingSecs ?? 0;
      afkStatusEl.textContent = formatDuration(localAfkRem);
      afkStatusEl.style.color = '#38bdf8';
    }

    const grid = document.getElementById('cctvGrid');
    if (!grid.dataset.modeBound) {
      grid.dataset.modeBound = '1';
      grid.addEventListener('click', (e) => {
        const btn = e.target.closest('.card-mode-btn');
        if (!btn) return;
        const id = Number(btn.dataset.instanceId);
        const currentlyKeepAlive = btn.dataset.keepAlive === 'true';
        if (Number.isFinite(id)) {
          sendCommand({ type: 'setInstanceKeepAliveOnly', instanceId: id, enabled: !currentlyKeepAlive });
        }
      });
    }
    const count = data.instances ? data.instances.length : 0;
    const cols = count <= 1 ? 1 : (count <= 4 ? count : (count <= 6 || count === 9 ? 3 : 4));
    const rows = count > 0 ? Math.ceil(count / cols) : 1;
    grid.style.setProperty('--grid-cols', String(cols));
    grid.dataset.count = String(count);
    grid.dataset.rows = String(rows);

    if (count > 0) {
      grid.innerHTML = data.instances.map((inst, idx) => {
        const stateStr = String(inst.state || 'IDLE');
        let badgeClass = 'badge-healthy';
        let badgeText = stateStr;
        let cardClass = '';
        if (stateStr === 'IDLE' || stateStr === 'DISCOVERING') {
          badgeClass = 'badge-idle';
        } else if (stateStr === 'DISCONNECTED' || stateStr === 'ERROR') {
          badgeClass = 'badge-error';
          cardClass = stateStr === 'ERROR' ? 'state-error' : 'state-disconnected';
        } else if (stateStr === 'RECONNECTING' || stateStr === 'NAVIGATING') {
          badgeClass = 'badge-warn';
          cardClass = 'state-reconnecting';
        } else if (inst.pendingMacroSecs !== null && inst.pendingMacroSecs !== undefined && !inst.macroPlaying) {
          badgeClass = 'badge-warn';
          badgeText = 'PENDING MACRO';
        }

        const thumbHtml = inst.screenshotBase64
          ? `<img src="data:image/jpeg;base64,${escapeHtml(inst.screenshotBase64)}" alt="Roblox #${idx + 1}">`
          : `<div class="mono" style="color:#64748b;font-size:13px;">No Frame</div>`;

        const eventCropHtml = inst.eventCropBase64
          ? `<img src="data:image/jpeg;base64,${escapeHtml(inst.eventCropBase64)}" alt="Target crop" class="event-crop-overlay">`
          : '';

        const reconnectCropHtml = inst.reconnectCropBase64
          ? `<img src="data:image/jpeg;base64,${escapeHtml(inst.reconnectCropBase64)}" alt="Reconnect crop" class="reconnect-crop-overlay">`
          : '';

        const errHtml = inst.failureReason
          ? `<div class="card-error-line mono" title="${escapeHtml(inst.failureReason)}">${escapeHtml(inst.failureReason)}</div>`
          : '';

        const cooldownTag = inst.cooldownRemainingSecs
          ? `Cooldown: ${inst.cooldownRemainingSecs}s`
          : '';

        const thumbClass = inst.failureReason ? 'card-thumb has-error' : 'card-thumb';
        const keepAlive = Boolean(inst.keepAliveOnly);
        const modeTitle = keepAlive
          ? 'Keep-Alive Only: Anti-AFK + Auto-Reconnect only (Smart Click & Macro skipped). Click to switch to Full.'
          : 'Full automation: Anti-AFK, Reconnect, Smart Click & Macro enabled. Click to switch to Keep-Alive Only.';

        const rightFooterHtml = inst.macroPlaying
          ? `<span>Macro: <strong style="color:#34d399">playing...</strong></span>`
          : (inst.pendingMacroSecs !== null && inst.pendingMacroSecs !== undefined)
            ? `<span>Macro: <strong class="card-macro-rem" data-rem="${escapeHtml(inst.pendingMacroSecs)}" style="color:#fbbf24">${inst.pendingMacroSecs === 0 ? 'planned' : `${escapeHtml(inst.pendingMacroSecs)}s`}</strong></span>`
            : `<span>Restarts: <strong style="color:#f1f5f9">${escapeHtml(inst.restarts ?? 0)}</strong></span>`;

        return `
          <div class="card ${cardClass}">
            <div class="${thumbClass}">
              ${thumbHtml}
              <div class="card-overlay-top">
                <span class="tag mono">#${idx + 1}</span>
                <span class="badge mono ${badgeClass}">${escapeHtml(badgeText)}</span>
              </div>
              <div class="card-overlay-bottom">
                <span class="tag mono">${escapeHtml(inst.eventStatus || 'Standby')}</span>
              </div>
              ${eventCropHtml}
              ${reconnectCropHtml}
              ${errHtml}
            </div>
            <div class="card-footer mono">
              <button type="button" class="card-mode-btn ${keepAlive ? 'keep-alive' : ''}" data-instance-id="${escapeHtml(inst.instanceId)}" data-keep-alive="${keepAlive}" title="${escapeHtml(modeTitle)}">${keepAlive ? 'AFK+Reconn' : 'Full'}</button>
              <span>${escapeHtml(cooldownTag)}</span>
              ${rightFooterHtml}
            </div>
          </div>
        `;
      }).join('');
    } else {
      grid.innerHTML = `
      <div class="empty-state mono">
          <span>No active game windows detected</span>
        </div>
      `;
    }

    pendingLogs = data.logs || [];
    if (!logsPaused) {
      renderLogs(pendingLogs);
    }
  }

  // Single typed event entrypoint invoked by Rust EventLoopProxy
  window.handleNativeEvent = function (event) {
    if (!event || !event.type) return;
    switch (event.type) {
      case 'telemetrySnapshot':
        renderTelemetry(event.payload);
        break;
      case 'configLoaded':
        populateConfig(event.payload);
        break;
      case 'configSaved':
        populateConfig(event.payload);
        settingsModal.classList.add('hidden');
        break;
      case 'logsJsonlExported': {
        const filename = event.payload?.filename || 'roblox-automator-logs.jsonl';
        const content = event.payload?.content || '';
        const a = document.createElement('a');
        a.href = 'data:application/x-ndjson;charset=utf-8,' + encodeURIComponent(content);
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        break;
      }
      case 'actionError':
        settingsError.textContent = event.payload?.message || 'Validation error';
        settingsError.classList.remove('hidden');
        break;
    }
  };
})();
