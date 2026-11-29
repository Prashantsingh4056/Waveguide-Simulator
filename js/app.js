/**
 * app.js
 * Application bootstrap: navigation, state management, event wiring.
 */

/* ========== Application State ========== */
const AppState = {
    rawInputs:    { ...WGInput.DEFAULTS },
    si:           null,       // { aM, bM, fHz, mMax, nMax }
    rawModes:     [],         // generated, unsorted
    sortedModes:  [],         // after merge-sort
    computedModes:[],         // sorted + propagation params
    sortTimeMs:   0,
    summary:      null,
    analysisRun:  false,
    currentMode:  null,       // selected in visualizer
    filterState:  { type: 'All', status: 'All', minGHz: '', maxGHz: '' },
    sweepFGHz:    10,
    sweepMinGHz:  1,
    sweepMaxGHz:  30
};

/* ========== Navigation ========== */
const NAV_SECTIONS = [
    'dashboard', 'configuration', 'mode-analysis',
    'propagation', 'frequency-explorer', 'simulator-3d',
    'search-filter', 'algorithm', 'about'
];

/**
 * Toggle the mobile sidebar drawer open or closed.
 * Optionally force a specific state via the forceOpen parameter.
 */
function toggleMobileMenu(forceOpen) {
    const sidebar  = document.getElementById('sidebar');
    const backdrop = document.getElementById('sidebar-backdrop');
    const btn      = document.getElementById('btn-hamburger');
    if (!sidebar) return;

    const isOpen = forceOpen !== undefined ? forceOpen : !sidebar.classList.contains('open');
    sidebar.classList.toggle('open', isOpen);
    if (backdrop) backdrop.classList.toggle('open', isOpen);
    if (btn) {
        btn.classList.toggle('active', isOpen);
        btn.setAttribute('aria-expanded', String(isOpen));
    }
}

/**
 * Switch the visible section in the single-page app and highlight the matching nav item.
 * Also triggers deferred chart/canvas redraws for sections that need live dimensions.
 */
function navigateTo(sectionId) {
    NAV_SECTIONS.forEach(id => {
        const el = document.getElementById('section-' + id);
        if (el) el.classList.toggle('active-section', id === sectionId);
    });
    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.toggle('active', item.dataset.section === sectionId);
    });
    document.getElementById('current-section-title').textContent =
        document.querySelector(`.nav-item[data-section="${sectionId}"] .nav-label`)?.textContent || '';

    // Close mobile drawer after selecting a section
    toggleMobileMenu(false);

    // Ensure hidden sections re-sync and redraw once visible (non-zero canvas dimensions)
    if (sectionId === 'dashboard') {
        requestAnimationFrame(() => renderCutoffChart());
    } else if (sectionId === 'frequency-explorer') {
        syncInputsIfChanged();
        requestAnimationFrame(() => renderFrequencyExplorer());
    } else if (sectionId === 'simulator-3d') {
        syncInputsIfChanged();
        requestAnimationFrame(() => {
            WGSim3D.init3D('sim-3d-container', onSimPhaseUpdate);
            WGSim3D.resize3D('sim-3d-container');
            syncSimulator3D();
        });
    }
}

/**
 * If the user modified input fields without clicking "Run Analysis",
 * silently re-run analysis when inputs are valid so Frequency Explorer & 3D Sim stay in sync.
 */
function syncInputsIfChanged() {
    const raw = WGInput.readInputs();
    const prev = AppState.rawInputs;
    const changed = !AppState.analysisRun ||
        raw.a !== prev.a || raw.b !== prev.b || raw.f !== prev.f ||
        raw.mMax !== prev.mMax || raw.nMax !== prev.nMax;
    if (changed && WGInput.validateInputs(raw).valid) {
        runAnalysis();
    }
}

/* ========== Main Analysis Pipeline ========== */
/**
 * Run the full analysis pipeline: read inputs → validate → generate modes → sort → compute propagation → render.
 * Updates all dashboard tables, charts, and 3D simulator with the latest results.
 */
function runAnalysis() {
    // 1. Read and validate inputs
    const raw = WGInput.readInputs();
    const { valid, errors } = WGInput.validateInputs(raw);

    clearValidationErrors();
    if (!valid) {
        showValidationErrors(errors);
        return;
    }

    AppState.rawInputs = raw;
    AppState.si        = WGInput.convertToSI(raw);
    const { aM, bM, fHz, mMax, nMax } = AppState.si;

    // 2. Generate modes
    AppState.rawModes = WGModes.generateModes(aM, bM, mMax, nMax);

    // 3. Sort with Merge Sort
    const { sorted, timeMs } = WGAlgorithms.sortModesByCutoff(AppState.rawModes);
    AppState.sortedModes = sorted;
    AppState.sortTimeMs  = timeMs;

    // 4. Compute propagation parameters
    AppState.computedModes = WGCalc.computeAllPropagation(AppState.sortedModes, fHz);

    // 5. Summary statistics
    AppState.summary     = WGModes.buildModeSummary(AppState.computedModes);
    AppState.analysisRun = true;

    // 5b. Sync Frequency Explorer range & operating frequency with current inputs
    AppState.sweepFGHz = raw.f;
    const maxFcGHz = AppState.computedModes.length
        ? AppState.computedModes[AppState.computedModes.length - 1].cutoffFrequencyGHz
        : 30;
    const neededMax = Math.max(30, Math.ceil(Math.max(raw.f * 1.5, maxFcGHz * 1.1)));
    if (raw.f > AppState.sweepMaxGHz || AppState.sweepMaxGHz < 1) {
        AppState.sweepMaxGHz = neededMax;
    }
    if (raw.f < AppState.sweepMinGHz) {
        AppState.sweepMinGHz = Math.max(0.1, Number((raw.f * 0.5).toFixed(2)));
    }
    const sweepSlider = document.getElementById('sweep-slider');
    const sweepMinEl  = document.getElementById('sweep-min-input');
    const sweepMaxEl  = document.getElementById('sweep-max-input');
    if (sweepMinEl) sweepMinEl.value = AppState.sweepMinGHz;
    if (sweepMaxEl) sweepMaxEl.value = AppState.sweepMaxGHz;
    if (sweepSlider) {
        sweepSlider.min   = AppState.sweepMinGHz;
        sweepSlider.max   = AppState.sweepMaxGHz;
        sweepSlider.value = AppState.sweepFGHz;
    }

    // 6. Render all sections
    renderAll();

    // 7. Status bar
    setStatus('Analysis complete', 'success');
    document.getElementById('status-freq').textContent = `f = ${raw.f} GHz`;
}

/* ========== Render All Sections ========== */
/**
 * Call every individual render function to update all visible sections at once.
 * Invoked after a successful analysis run to keep the entire UI consistent.
 */
function renderAll() {
    renderSummaryCards();
    renderModeTable();
    renderFilterTable();
    renderPropagationTable();
    renderFirst5Table();
    renderCutoffChart();
    updateVisualizerModeList();
    renderAlgorithmSection();
    renderFrequencyExplorer();
    renderDegenerateModes();
    renderNotableModes();
    renderModeCounts();
    populateSimModeSelector();
    syncSimulator3D();
    renderAbout();
}

/* ========== Summary Cards ========== */
/**
 * Populate the top-of-dashboard KPI summary cards with totals, dominant mode, and propagation counts.
 * Also renders the dominant mode detail card with cutoff frequency and mode indices.
 */
function renderSummaryCards() {
    if (!AppState.summary) return;
    const s = AppState.summary;
    const r = AppState.rawInputs;

    setCard('card-dominant',    s.dominantName,          'dominant-mode');
    setCard('card-op-freq',     `${r.f} GHz`,            'op-freq');
    setCard('card-total-modes', s.total,                 'total-modes');
    setCard('card-propagating', s.propagating,           'propagating');
    setCard('card-evanescent',  s.evanescent,            'evanescent');
    setCard('card-at-cutoff',   s.atCutoff,              'at-cutoff');

    // Dominant mode details card
    const dm = s.dominant;
    if (dm) {
        const el = document.getElementById('dominant-detail');
        if (el) el.innerHTML = `
            <div class="dominant-card">
                <div class="dominant-name">${dm.modeName}</div>
                <div class="dominant-info">fc = ${dm.cutoffFrequencyGHz.toFixed(4)} GHz</div>
                <div class="dominant-info">m = ${dm.m}, n = ${dm.n}</div>
                <div class="badge badge-${dm.type.toLowerCase()}">${dm.type}</div>
            </div>`;
    }
}

/**
 * Set the text content of a summary card DOM element by its ID.
 * A lightweight helper used by renderSummaryCards to avoid repetitive getElementById calls.
 */
function setCard(id, value, type) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
}

/* ========== Mode Table ========== */
/**
 * Render the full sortable mode table in the Mode Analysis section.
 * Highlights the dominant mode with a star badge and color-codes propagation status.
 */
function renderModeTable(modes) {
    const data = modes || AppState.computedModes;
    const tbody = document.getElementById('mode-table-body');
    if (!tbody) return;

    if (!data.length) {
        tbody.innerHTML = '<tr><td colspan="6" class="empty-state">No modes to display.</td></tr>';
        return;
    }

    tbody.innerHTML = data.map((m, idx) => {
        const statusClass = statusToClass(m.propagationStatus);
        const isDominant  = AppState.summary && m.modeName === AppState.summary.dominantName;
        return `<tr class="${isDominant ? 'dominant-row' : ''} ${idx % 2 ? 'odd' : ''}">
            <td><span class="mode-badge badge-${m.type.toLowerCase()}">${m.modeName}</span>${isDominant ? ' <span class="dom-star" title="Dominant mode">★</span>' : ''}</td>
            <td>${m.type}</td>
            <td>${m.m}</td>
            <td>${m.n}</td>
            <td>${m.cutoffFrequencyGHz.toFixed(4)}</td>
            <td><span class="status-badge ${statusClass}">${m.propagationStatus}</span></td>
        </tr>`;
    }).join('');
}

/* ========== Propagation Table ========== */
/**
 * Render the propagation parameters table (β, vp, vg, wave impedance) in the Propagation Analysis section.
 * Evanescent modes show α instead of β; non-applicable fields display a dash.
 */
function renderPropagationTable(modes) {
    const data  = modes || AppState.computedModes;
    const tbody = document.getElementById('prop-table-body');
    if (!tbody) return;

    if (!data.length) {
        tbody.innerHTML = '<tr><td colspan="6" class="empty-state">No modes to display.</td></tr>';
        return;
    }

    tbody.innerHTML = data.map((m, idx) => {
        const isProp = m.propagationStatus === 'Propagating';
        const isEvan = m.propagationStatus === 'Evanescent';
        const sc     = statusToClass(m.propagationStatus);
        const beta   = isProp ? m.beta.toFixed(2)             : (isEvan ? `α=${m.alpha.toFixed(2)} Np/m` : '—');
        const vp     = isProp ? formatSci(m.phaseVelocity)    : '—';
        const vg     = isProp ? formatSci(m.groupVelocity)    : '—';
        const Z      = isProp ? m.waveImpedance.toFixed(2)    : '—';
        return `<tr class="${idx % 2 ? 'odd' : ''}">
            <td><span class="mode-badge badge-${m.type.toLowerCase()}">${m.modeName}</span></td>
            <td class="mono">${beta}</td>
            <td class="mono">${vp}</td>
            <td class="mono">${vg}</td>
            <td class="mono">${Z}</td>
            <td><span class="status-badge ${sc}">${m.propagationStatus}</span></td>
        </tr>`;
    }).join('');
}

/* ========== First 5 Modes Table ========== */
/**
 * Render the ranked "First 5 Modes" table showing the five lowest cutoff frequency modes.
 * Used in the dashboard to give a quick overview of the dominant mode ladder.
 */
function renderFirst5Table() {
    const first5 = AppState.computedModes.slice(0, 5);
    const tbody  = document.getElementById('first5-table-body');
    if (!tbody) return;

    tbody.innerHTML = first5.map((m, i) => {
        const sc  = statusToClass(m.propagationStatus);
        return `<tr>
            <td class="rank">${i + 1}</td>
            <td><span class="mode-badge badge-${m.type.toLowerCase()}">${m.modeName}</span></td>
            <td>${m.type}</td>
            <td>${m.cutoffFrequencyGHz.toFixed(4)}</td>
            <td><span class="status-badge ${sc}">${m.propagationStatus}</span></td>
        </tr>`;
    }).join('');
}

/* ========== Cutoff Chart ========== */
/**
 * Trigger a redraw of the cutoff frequency bar chart on the dashboard canvas.
 * Guards against drawing when no modes have been computed yet.
 */
function renderCutoffChart() {
    if (!AppState.computedModes.length) return;
    WGCharts.drawCutoffChart('cutoff-chart', AppState.computedModes, AppState.rawInputs.f);
}

/* ========== Degenerate Modes ========== */
/**
 * Find and display groups of nearly-degenerate modes (within 10 MHz tolerance).
 * Renders each group as a labeled badge cluster in the Mode Analysis section.
 */
function renderDegenerateModes() {
    const groups = WGCalc.findDegenerateModes(AppState.computedModes, 1e7); // 10 MHz tol
    const el     = document.getElementById('degenerate-info');
    if (!el) return;

    if (!groups.length) {
        el.innerHTML = '<p class="muted">No nearly-degenerate modes detected within 10 MHz tolerance.</p>';
        return;
    }
    el.innerHTML = groups.map(g =>
        `<div class="degen-group">
            <strong>Degenerate pair/group:</strong>
            ${g.map(m => `<span class="mode-badge badge-${m.type.toLowerCase()}">${m.modeName} (${m.cutoffFrequencyGHz.toFixed(4)} GHz)</span>`).join(' & ')}
        </div>`
    ).join('');
}

/* ========== Visualizer Mode List ========== */
/**
 * Repopulate the mode dropdown in the 2D visualizer panel after each analysis run.
 * Also refreshes the SVG cross-section to reflect the currently selected mode.
 */
function updateVisualizerModeList() {
    const sel = document.getElementById('vis-mode-select');
    if (!sel) return;
    sel.innerHTML = '<option value="">-- Select Mode --</option>' +
        AppState.computedModes.map(m =>
            `<option value="${m.modeName}">${m.modeName} (fc=${m.cutoffFrequencyGHz.toFixed(2)} GHz)</option>`
        ).join('');

    // Also update visualization with current inputs
    const r = AppState.rawInputs;
    WGVisualization.updateVisualization('waveguide-svg', r.a, r.b, AppState.currentMode);
}

/* ========== Frequency Explorer ========== */
/**
 * Render the entire Frequency Explorer section: sweep chart, dot chart, and stats table.
 * Guards against running when no modes are available.
 */
function renderFrequencyExplorer() {
    if (!AppState.computedModes.length) return;
    updateSweepCharts();
    updateSweepStats();
}

/**
 * Redraw both the propagating-mode-count sweep chart and the cutoff dot chart for the current sweep frequency.
 * Called whenever the user moves the frequency slider or changes sweep range bounds.
 */
function updateSweepCharts() {
    const f    = AppState.sweepFGHz;
    const fMin = AppState.sweepMinGHz;
    const fMax = AppState.sweepMaxGHz;
    WGCharts.drawSweepChart('sweep-chart', AppState.sortedModes, f, fMin, fMax);
    WGCharts.drawModeCutoffDots('dot-chart', AppState.sortedModes, f);
}

/**
 * Recompute propagation parameters at the current sweep frequency and update all stat labels and the live mode table.
 * This is the core "live" update that makes the Frequency Explorer interactive.
 */
function updateSweepStats() {
    const f   = AppState.sweepFGHz * 1e9;
    const all = AppState.sortedModes;
    if (!all.length) return;

    const recomputed = WGCalc.computeAllPropagation(all, f);
    const prop       = recomputed.filter(m => m.propagationStatus === 'Propagating');
    const evan       = recomputed.filter(m => m.propagationStatus === 'Evanescent');

    setText('sweep-prop-count',  prop.length);
    setText('sweep-evan-count',  evan.length);
    setText('sweep-freq-label',  `${AppState.sweepFGHz.toFixed(2)} GHz`);

    if (prop.length) {
        const dom = prop[0];
        setText('sweep-dominant',    dom.modeName);
        setText('sweep-beta',        dom.beta.toFixed(2) + ' rad/m');
        setText('sweep-vp',          formatSci(dom.phaseVelocity) + ' m/s');
        setText('sweep-vg',          formatSci(dom.groupVelocity) + ' m/s');
        setText('sweep-Z',           dom.waveImpedance.toFixed(2) + ' Ω');
    } else {
        ['sweep-dominant','sweep-beta','sweep-vp','sweep-vg','sweep-Z'].forEach(id => setText(id, '—'));
    }

    // Live Mode Transition Table inside Frequency Explorer
    const sweepTbody = document.getElementById('sweep-mode-table-body');
    if (sweepTbody) {
        sweepTbody.innerHTML = recomputed.map((m, idx) => {
            const isProp = m.propagationStatus === 'Propagating';
            const isEvan = m.propagationStatus === 'Evanescent';
            const sc     = statusToClass(m.propagationStatus);
            const ba     = isProp ? m.beta.toFixed(2) : (isEvan ? `α=${m.alpha.toFixed(2)}` : '0');
            const vp     = isProp ? formatSci(m.phaseVelocity) : '—';
            const vg     = isProp ? formatSci(m.groupVelocity) : '—';
            const Z      = isProp ? m.waveImpedance.toFixed(2) : '—';
            return `<tr class="${idx % 2 ? 'odd' : ''}">
                <td><span class="mode-badge badge-${m.type.toLowerCase()}">${m.modeName}</span></td>
                <td class="mono">${m.cutoffFrequencyGHz.toFixed(4)}</td>
                <td class="mono">${ba}</td>
                <td class="mono">${vp}</td>
                <td class="mono">${vg}</td>
                <td class="mono">${Z}</td>
                <td><span class="status-badge ${sc}">${m.propagationStatus}</span></td>
            </tr>`;
        }).join('');
    }
}

/* ========== 3D EM Field Simulator Integration ========== */
/**
 * Populate the 3D simulator mode dropdown with all computed modes, preserving the previous selection if still valid.
 * Falls back to the dominant mode when the previous selection no longer exists.
 */
function populateSimModeSelector() {
    const sel = document.getElementById('sim-mode-select');
    if (!sel || !AppState.computedModes.length) return;

    const prevVal = sel.value;
    sel.innerHTML = AppState.computedModes.map(m =>
        `<option value="${m.modeName}">${m.modeName} (fc=${m.cutoffFrequencyGHz.toFixed(2)} GHz, ${m.propagationStatus})</option>`
    ).join('');

    const stillExists = AppState.computedModes.some(m => m.modeName === prevVal);
    if (stillExists) {
        sel.value = prevVal;
    } else if (AppState.summary && AppState.summary.dominantName) {
        sel.value = AppState.summary.dominantName;
    }
}

/**
 * Repopulate the component selector dropdown to match the currently selected field type (E or H).
 * E-field options are Ex/Ey/Ez; H-field options are Hx/Hy/Hz, each with a magnitude option.
 */
function updateSimComponentOptions() {
    const fieldType = document.getElementById('sim-field-type')?.value || 'E';
    const compSel   = document.getElementById('sim-component-select');
    if (!compSel) return;

    if (fieldType === 'E') {
        compSel.innerHTML = `
            <option value="mag">|E| Magnitude</option>
            <option value="Ex">Ex</option>
            <option value="Ey">Ey</option>
            <option value="Ez">Ez</option>`;
    } else {
        compSel.innerHTML = `
            <option value="mag">|H| Magnitude</option>
            <option value="Hx">Hx</option>
            <option value="Hy">Hy</option>
            <option value="Hz">Hz</option>`;
    }
}

/**
 * Callback fired by the 3D simulator on every animation frame to sync the phase slider and label in the UI.
 * Keeps the phase slider thumb visually in step with the running animation.
 */
function onSimPhaseUpdate(deg) {
    const slider = document.getElementById('sim-phase-slider');
    const label  = document.getElementById('sim-phase-val');
    if (slider) slider.value = Math.round(deg);
    if (label)  label.textContent = `${Math.round(deg)}°`;
}

/**
 * Push current waveguide dimensions, frequency, mode, and field options into the 3D simulator.
 * Also updates the colorbar legend, 2D heatmap labels, and the modal parameter panel.
 */
function syncSimulator3D() {
    if (typeof WGSim3D === 'undefined' || !AppState.computedModes.length) return;

    const modeName  = document.getElementById('sim-mode-select')?.value;
    const mode      = AppState.computedModes.find(m => m.modeName === modeName) || AppState.computedModes[0];
    const fieldType = document.getElementById('sim-field-type')?.value || 'E';
    const component = document.getElementById('sim-component-select')?.value || 'mag';
    const lInput    = parseFloat(document.getElementById('sim-length-input')?.value);
    const lMM       = (!isNaN(lInput) && lInput >= 20 && lInput <= 500) ? lInput : 100;

    const aMM  = AppState.rawInputs.a;
    const bMM  = AppState.rawInputs.b;
    const fGHz = AppState.rawInputs.f;

    WGSim3D.updateSimulationParams({ aMM, bMM, lMM, fGHz, mode, fieldType, component });

    const p    = WGSim3D.SimState.fieldParams;
    const peak = WGSim3D.SimState.peakScale;
    const unit = fieldType === 'E' ? 'V/m' : 'A/m';

    // Update colorbar legend
    setText('sim-colorbar-unit', unit);
    setText('sim-colorbar-max',  peak >= 1000 ? peak.toExponential(2) : peak.toFixed(2));
    setText('sim-colorbar-mid',  (peak * 0.5) >= 1000 ? (peak * 0.5).toExponential(2) : (peak * 0.5).toFixed(2));
    setText('sim-colorbar-min',  '0');

    // Update 2D heatmap labels
    setText('sim-hm-a', aMM.toFixed(2));
    setText('sim-hm-b', bMM.toFixed(2));
    setText('sim-zslice-mm', (WGSim3D.SimState.zSliceRatio * lMM).toFixed(1));

    // Update parameters panel
    if (p) {
        setText('sim-param-mode',    `${p.modeName} (m=${p.m}, n=${p.n})`);
        setText('sim-param-dims',    `${aMM.toFixed(2)} × ${bMM.toFixed(2)} × ${lMM.toFixed(0)} mm`);
        setText('sim-param-freq',    `${fGHz.toFixed(2)} GHz`);
        setText('sim-param-fc',      `${(p.fcHz / 1e9).toFixed(4)} GHz`);
        setText('sim-param-beta',    p.status === 'Propagating' ? `${p.beta.toFixed(3)} rad/m` : '0 (Evanescent)');
        setText('sim-param-alpha',   p.status === 'Evanescent'  ? `${p.alpha.toFixed(3)} Np/m` : '0');
        setText('sim-param-lambdag', isFinite(p.lambdaG) ? `${(p.lambdaG * 1000).toFixed(2)} mm` : '∞');
        setText('sim-param-status',  p.status);

        const badge = document.getElementById('sim-evanescent-badge');
        if (badge) {
            badge.textContent = p.status;
            badge.className   = `status-badge ${statusToClass(p.status)}`;
        }
        const evanNote = document.getElementById('sim-evanescent-note');
        if (evanNote) {
            evanNote.style.display = p.status === 'Evanescent' ? 'block' : 'none';
        }
    }
}

/* ========== Filter Table (Search & Filter section) ========== */
/**
 * Render the Search & Filter table with the given mode array (defaults to all computed modes).
 * Color-codes each row's propagation status and marks the dominant mode with a star.
 */
function renderFilterTable(modes) {
    const data  = modes || AppState.computedModes;
    const tbody = document.getElementById('filter-table-body');
    if (!tbody) return;

    if (!data.length) {
        tbody.innerHTML = '<tr><td colspan="6" class="empty-state">No modes to display.</td></tr>';
        return;
    }

    tbody.innerHTML = data.map((m, idx) => {
        const statusClass = statusToClass(m.propagationStatus);
        const isDominant  = AppState.summary && m.modeName === AppState.summary.dominantName;
        return `<tr class="${isDominant ? 'dominant-row' : ''} ${idx % 2 ? 'odd' : ''}">
            <td><span class="mode-badge badge-${m.type.toLowerCase()}">${m.modeName}</span>${isDominant ? ' <span class="dom-star">★</span>' : ''}</td>
            <td>${m.type}</td>
            <td>${m.m}</td>
            <td>${m.n}</td>
            <td>${m.cutoffFrequencyGHz.toFixed(4)}</td>
            <td><span class="status-badge ${statusClass}">${m.propagationStatus}</span></td>
        </tr>`;
    }).join('');
}

/* ========== Mode Counts ========== */
/**
 * Update the TE, TM, and total mode count badges in the UI.
 * Reads precomputed counts from the active AppState summary.
 */
function renderModeCounts() {
    if (!AppState.summary) return;
    const s = AppState.summary;
    setText('count-te',    s.te);
    setText('count-tm',    s.tm);
    setText('count-total', s.total);
}

/* ========== Notable Propagation Modes ========== */
/**
 * Find and display the modes with the highest phase velocity and lowest group velocity.
 * Populates the notable propagation cards in the Propagation Analysis section.
 */
function renderNotableModes() {
    const modes = AppState.computedModes;

    const hvp = WGCalc.findHighestPhaseVelocityMode(modes);
    const lgv = WGCalc.findLowestGroupVelocityMode(modes);

    const vpEl = document.getElementById('highest-vp-info');
    if (vpEl) {
        vpEl.innerHTML = hvp
            ? `<div class="detail-item"><label>Mode</label><value>${hvp.modeName}</value></div>
               <div class="detail-item"><label>v<sub>p</sub></label><value>${formatSci(hvp.phaseVelocity)} m/s</value></div>
               <div class="detail-item"><label>f_c</label><value>${hvp.cutoffFrequencyGHz.toFixed(4)} GHz</value></div>`
            : '<p class="muted">No propagating modes.</p>';
    }

    const vgEl = document.getElementById('lowest-vg-info');
    if (vgEl) {
        vgEl.innerHTML = lgv
            ? `<div class="detail-item"><label>Mode</label><value>${lgv.modeName}</value></div>
               <div class="detail-item"><label>v<sub>g</sub></label><value>${formatSci(lgv.groupVelocity)} m/s</value></div>
               <div class="detail-item"><label>f_c</label><value>${lgv.cutoffFrequencyGHz.toFixed(4)} GHz</value></div>`
            : '<p class="muted">No propagating modes.</p>';
    }
}



/**
 * Search for a user-entered mode name using linear search and render its details.
 * Displays propagation parameters if propagating, attenuation if evanescent, or a not-found notice.
 */
function runSearch() {
    const q   = document.getElementById('search-input').value.trim();
    const res = document.getElementById('search-result');
    if (!AppState.computedModes.length) {
        res.innerHTML = '<p class="error-msg">Run analysis first.</p>';
        return;
    }
    const { found, mode, index } = WGSearch.searchByName(AppState.computedModes, q);
    if (!found) {
        res.innerHTML = `<div class="search-miss"><span class="icon-x">✗</span> Mode <strong>${q.toUpperCase()}</strong> not found in generated modes.</div>`;
        return;
    }
    const sc = statusToClass(mode.propagationStatus);
    const isProp = mode.propagationStatus === 'Propagating';
    res.innerHTML = `
    <div class="search-hit">
        <div class="search-hit-header">
            <span class="mode-badge badge-${mode.type.toLowerCase()}">${mode.modeName}</span>
            <span class="status-badge ${sc}">${mode.propagationStatus}</span>
            <span class="search-idx">Found at index ${index} (Linear Search, O(N))</span>
        </div>
        <div class="search-hit-details">
            <div class="detail-item"><label>Type</label><value>${mode.type}</value></div>
            <div class="detail-item"><label>m</label><value>${mode.m}</value></div>
            <div class="detail-item"><label>n</label><value>${mode.n}</value></div>
            <div class="detail-item"><label>Cutoff Freq</label><value>${mode.cutoffFrequencyGHz.toFixed(4)} GHz</value></div>
            ${isProp ? `
            <div class="detail-item"><label>β</label><value>${mode.beta.toFixed(2)} rad/m</value></div>
            <div class="detail-item"><label>v<sub>p</sub></label><value>${formatSci(mode.phaseVelocity)} m/s</value></div>
            <div class="detail-item"><label>v<sub>g</sub></label><value>${formatSci(mode.groupVelocity)} m/s</value></div>
            <div class="detail-item"><label>Wave Impedance</label><value>${mode.waveImpedance.toFixed(2)} Ω</value></div>
            <div class="detail-item"><label>v<sub>p</sub>×v<sub>g</sub></label><value>${formatSci(mode.vpvgProduct)} m²/s² (c²≈${formatSci(WGCalc.C**2)})</value></div>
            ` : (mode.propagationStatus === 'Evanescent' ? `<div class="detail-item"><label>α</label><value>${mode.alpha.toFixed(4)} Np/m</value></div>` : '')}
        </div>
    </div>`;
}

/**
 * Apply type, propagation status, and cutoff frequency range filters to the mode list.
 * Updates the filtered table and displays how many modes matched.
 */
function runFilter() {
    if (!AppState.computedModes.length) return;
    const type   = document.getElementById('filter-type').value;
    const status = document.getElementById('filter-status').value;
    const minG   = parseFloat(document.getElementById('filter-min-ghz').value);
    const maxG   = parseFloat(document.getElementById('filter-max-ghz').value);

    const criteria = {
        type,
        status,
        minGHz: isNaN(minG) ? undefined : minG,
        maxGHz: isNaN(maxG) ? undefined : maxG
    };

    const filtered = WGSearch.applyFilters(AppState.computedModes, criteria);
    renderFilterTable(filtered);

    const info = document.getElementById('filter-result-info');
    if (info) info.textContent = `${filtered.length} of ${AppState.computedModes.length} modes match.`;
}

/**
 * Reset all search/filter controls back to their default "All" / empty values.
 * Restores the full mode table and clears the match count message.
 */
function clearFilters() {
    document.getElementById('filter-type').value   = 'All';
    document.getElementById('filter-status').value = 'All';
    document.getElementById('filter-min-ghz').value = '';
    document.getElementById('filter-max-ghz').value = '';
    renderFilterTable();
    const info = document.getElementById('filter-result-info');
    if (info) info.textContent = '';
}

/* ========== Algorithm Section ========== */
/**
 * Populate the Algorithm Analysis section with the measured Merge Sort runtime and mode count.
 * Also renders the first five sorted modes as an example output list.
 */
function renderAlgorithmSection() {
    const info = WGAlgorithms.ALGORITHM_INFO;

    // Sort info
    setText('algo-sort-time',  `${AppState.sortTimeMs.toFixed(3)} ms`);
    setText('algo-sort-count', AppState.sortedModes.length + ' modes');

    // First 5
    const f5el = document.getElementById('algo-first5');
    if (f5el) {
        f5el.innerHTML = AppState.computedModes.slice(0, 5)
            .map((m, i) => `<li>${i+1}. <span class="mode-badge badge-${m.type.toLowerCase()}">${m.modeName}</span> — ${m.cutoffFrequencyGHz.toFixed(4)} GHz</li>`)
            .join('');
    }
}

/* ========== About / Documentation ========== */
/**
 * Update the dynamic waveguide dimension and frequency values shown in the About section.
 * Keeps the documentation reference aligned with the user's current configuration.
 */
function renderAbout() {
    // Static — already in HTML but we can update dynamic values
    setText('about-a', AppState.rawInputs.a + ' mm');
    setText('about-b', AppState.rawInputs.b + ' mm');
    setText('about-f', AppState.rawInputs.f + ' GHz');
}

/* ========== Event Listeners ========== */
/**
 * Wire up all DOM event listeners for navigation, buttons, search/filter, sliders, and 3D controls.
 * Called once on DOMContentLoaded during application startup.
 */
function initEvents() {
    // Mobile hamburger menu
    document.getElementById('btn-hamburger')?.addEventListener('click', () => toggleMobileMenu());
    document.getElementById('sidebar-backdrop')?.addEventListener('click', () => toggleMobileMenu(false));
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape') toggleMobileMenu(false);
    });

    // Navigation
    document.querySelectorAll('.nav-item').forEach(item => {
        item.addEventListener('click', () => navigateTo(item.dataset.section));
    });

    // Buttons
    document.getElementById('btn-run').addEventListener('click', runAnalysis);
    document.getElementById('btn-generate').addEventListener('click', () => {
        runAnalysis();
        navigateTo('mode-analysis');
    });
    document.getElementById('btn-reset').addEventListener('click', () => {
        WGInput.loadDefaults();
        clearValidationErrors();
        setStatus('Inputs reset', 'info');
    });
    document.getElementById('btn-example').addEventListener('click', () => {
        WGInput.loadDefaults();
        setStatus('Example loaded — click Run Analysis', 'info');
    });
    document.getElementById('btn-reset-nav').addEventListener('click', () => {
        WGInput.loadDefaults();
        clearValidationErrors();
        setStatus('Reset', 'info');
    });

    // Export CSV
    document.getElementById('btn-export-csv').addEventListener('click', () => {
        if (!AppState.computedModes.length) return;
        const csv = WGSearch.exportToCSV(AppState.computedModes);
        WGSearch.downloadCSV(csv, `waveguide_analysis_${Date.now()}.csv`);
    });

    // Search
    document.getElementById('btn-search').addEventListener('click', runSearch);
    document.getElementById('search-input').addEventListener('keydown', e => {
        if (e.key === 'Enter') runSearch();
    });

    // Filter
    document.getElementById('btn-apply-filter').addEventListener('click', runFilter);
    document.getElementById('btn-clear-filter').addEventListener('click', clearFilters);

    // Visualizer mode selector (optional legacy element)
    document.getElementById('vis-mode-select')?.addEventListener('change', e => {
        const name = e.target.value;
        AppState.currentMode = AppState.computedModes.find(m => m.modeName === name) || null;
        WGVisualization.updateVisualization(
            'waveguide-svg',
            AppState.rawInputs.a,
            AppState.rawInputs.b,
            AppState.currentMode
        );
    });

    // Frequency Explorer slider
    const slider = document.getElementById('sweep-slider');
    if (slider) {
        slider.addEventListener('input', e => {
            AppState.sweepFGHz = parseFloat(e.target.value);
            updateSweepCharts();
            updateSweepStats();
        });
    }

    // Sweep range
    document.getElementById('sweep-min-input').addEventListener('change', e => {
        const v = parseFloat(e.target.value);
        if (!isNaN(v) && v > 0 && v < AppState.sweepMaxGHz) {
            AppState.sweepMinGHz = v;
            const slider = document.getElementById('sweep-slider');
            if (slider) {
                slider.min = v;
                if (AppState.sweepFGHz < v) {
                    AppState.sweepFGHz = v;
                    slider.value = v;
                }
            }
            updateSweepCharts();
            updateSweepStats();
        }
    });
    document.getElementById('sweep-max-input').addEventListener('change', e => {
        const v = parseFloat(e.target.value);
        if (!isNaN(v) && v > AppState.sweepMinGHz) {
            AppState.sweepMaxGHz = v;
            const slider = document.getElementById('sweep-slider');
            if (slider) {
                slider.max = v;
                if (AppState.sweepFGHz > v) {
                    AppState.sweepFGHz = v;
                    slider.value = v;
                }
            }
            updateSweepCharts();
            updateSweepStats();
        }
    });

    // Live input sync: if user edits waveguide dimensions/frequency, update Frequency Explorer & 3D Sim if active
    ['input-a', 'input-b', 'input-f', 'input-mmax', 'input-nmax'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener('change', () => {
                const raw = WGInput.readInputs();
                if (WGInput.validateInputs(raw).valid) {
                    runAnalysis();
                }
            });
        }
    });

    // 3D EM Field Simulator controls
    document.getElementById('sim-mode-select')?.addEventListener('change', syncSimulator3D);
    document.getElementById('sim-mode-select')?.addEventListener('input', syncSimulator3D);
    document.getElementById('sim-field-type')?.addEventListener('change', () => {
        updateSimComponentOptions();
        syncSimulator3D();
    });
    document.getElementById('sim-component-select')?.addEventListener('change', syncSimulator3D);
    document.getElementById('sim-length-input')?.addEventListener('change', syncSimulator3D);
    document.getElementById('sim-length-input')?.addEventListener('input', syncSimulator3D);
    document.getElementById('sim-speed-select')?.addEventListener('change', e => {
        WGSim3D.setSpeed(parseFloat(e.target.value));
    });
    document.getElementById('sim-btn-play')?.addEventListener('click', () => {
        syncSimulator3D();
        WGSim3D.play();
    });
    document.getElementById('sim-btn-pause')?.addEventListener('click', () => WGSim3D.pause());
    document.getElementById('sim-btn-stop')?.addEventListener('click', () => {
        syncSimulator3D();
        WGSim3D.stop();
    });
    document.getElementById('sim-btn-reset')?.addEventListener('click', () => {
        syncSimulator3D();
        WGSim3D.resetSim();
    });
    document.getElementById('sim-btn-reset-view')?.addEventListener('click', () => WGSim3D.resetCamera());
    document.getElementById('sim-phase-slider')?.addEventListener('input', e => {
        WGSim3D.pause();
        const deg = parseFloat(e.target.value);
        setText('sim-phase-val', `${Math.round(deg)}°`);
        WGSim3D.setPhase(deg);
    });
    document.getElementById('sim-zslice-slider')?.addEventListener('input', e => {
        const ratio = parseFloat(e.target.value);
        const lMM = WGSim3D.SimState.lMM || 100;
        setText('sim-zslice-mm', (ratio * lMM).toFixed(1));
        WGSim3D.setZSlice(ratio);
    });

    // Window resize: redraw charts and 3D canvas
    window.addEventListener('resize', debounce(() => {
        if (AppState.analysisRun) {
            renderCutoffChart();
            updateSweepCharts();
            WGVisualization.updateVisualization(
                'waveguide-svg', AppState.rawInputs.a, AppState.rawInputs.b, AppState.currentMode
            );
            WGSim3D.resize3D('sim-3d-container');
        }
    }, 250));
}

/* ========== Utility helpers ========== */
/**
 * Map a mode propagation status string to its corresponding CSS badge class.
 * Returns 'status-prop', 'status-evan', or 'status-cutoff'.
 */
function statusToClass(status) {
    if (status === 'Propagating') return 'status-prop';
    if (status === 'Evanescent')  return 'status-evan';
    return 'status-cutoff';
}

/**
 * Format a numeric value in scientific notation with 3 decimal places.
 * Handles Infinity and zero cleanly for table and card display.
 */
function formatSci(val) {
    if (!isFinite(val)) return '∞';
    if (val === 0)      return '0';
    return val.toExponential(3);
}

/**
 * Safely set the textContent of a DOM element by ID if it exists.
 * Prevents null-reference errors when updating optional or section-specific labels.
 */
function setText(id, val) {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
}

/**
 * Update the top-bar status message text and severity styling ('info', 'success', etc.).
 * Gives immediate visual feedback after user actions like Run Analysis or Reset.
 */
function setStatus(msg, type = 'info') {
    const el = document.getElementById('status-msg');
    if (!el) return;
    el.textContent  = msg;
    el.className    = 'status-msg status-' + type;
}

/**
 * Render a list of input validation error messages and reveal the error banner.
 * Called when validateInputs() detects invalid or out-of-range waveguide parameters.
 */
function showValidationErrors(errors) {
    const el = document.getElementById('validation-errors');
    if (!el) return;
    el.innerHTML = errors.map(e => `<div class="error-item">⚠ ${e}</div>`).join('');
    el.style.display = 'block';
}

/**
 * Clear all displayed validation error messages and hide the error banner.
 * Called before re-validating inputs or when resetting the form.
 */
function clearValidationErrors() {
    const el = document.getElementById('validation-errors');
    if (el) { el.innerHTML = ''; el.style.display = 'none'; }
}

/**
 * Wrap a function so it only executes after ms milliseconds of inactivity.
 * Used on window resize events to avoid excessive chart and 3D canvas redraws.
 */
function debounce(fn, ms) {
    let t;
    return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

/* ========== Boot ========== */
document.addEventListener('DOMContentLoaded', () => {
    WGInput.loadDefaults();
    navigateTo('dashboard');
    initEvents();

    // Draw placeholder visualization
    WGVisualization.updateVisualization('waveguide-svg', WGInput.DEFAULTS.a, WGInput.DEFAULTS.b, null);

    // Set sweep slider range
    const slider = document.getElementById('sweep-slider');
    if (slider) {
        slider.min   = 0.1;
        slider.max   = AppState.sweepMaxGHz;
        slider.step  = 0.05;
        slider.value = AppState.sweepFGHz;
    }
    document.getElementById('sweep-min-input').value = AppState.sweepMinGHz;
    document.getElementById('sweep-max-input').value = AppState.sweepMaxGHz;

    // Auto-run default WR-90 analysis on boot so all sections (including Frequency Explorer & 3D Sim) are live immediately
    runAnalysis();
});
