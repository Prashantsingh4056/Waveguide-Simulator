/**
 * search.js
 * Search and filter interface layer — calls WGAlgorithms primitives,
 * formats results for UI rendering.
 */

/**
 * Search for a mode by name and return a rich result object.
 * Uses Linear Search — O(N).
 * @param {Array}  modes    - Full sorted mode array (with propagation data)
 * @param {string} modeName - User input, e.g. "TE10"
 * @returns {object}
 */
function searchByName(modes, modeName) {
    if (!modeName || !modeName.trim()) {
        return { found: false, error: 'Please enter a mode name (e.g. TE10).' };
    }
    const result = WGAlgorithms.linearSearchByName(modes, modeName);
    return result;
}

/**
 * Filter modes by a combined criteria object.
 * @param {Array}  modes
 * @param {object} criteria  - { type, status, minGHz, maxGHz }
 * @returns {Array}
 */
function applyFilters(modes, criteria = {}) {
    const opts = {
        type:   criteria.type   || 'All',
        status: criteria.status || 'All',
        minHz:  criteria.minGHz !== undefined ? criteria.minGHz * 1e9 : undefined,
        maxHz:  criteria.maxGHz !== undefined ? criteria.maxGHz * 1e9 : undefined
    };
    return WGAlgorithms.combinedFilter(modes, opts);
}

/**
 * Export mode data to a CSV string.
 * @param {Array} modes - Mode objects (sorted, with propagation data)
 * @returns {string} CSV text
 */
function exportToCSV(modes) {
    const header = [
        'Mode', 'Type', 'm', 'n',
        'Cutoff Frequency (GHz)',
        'Status',
        'Beta (rad/m)',
        'Phase Velocity (m/s)',
        'Group Velocity (m/s)',
        'Wave Impedance (Ohm)',
        'Alpha (Np/m)'
    ].join(',');

    const rows = modes.map(m => {
        const fc  = m.cutoffFrequencyGHz.toFixed(4);
        const b   = m.propagationStatus === 'Propagating' ? m.beta.toFixed(4)          : 'N/A';
        const vp  = m.propagationStatus === 'Propagating' ? m.phaseVelocity.toExponential(4) : 'N/A';
        const vg  = m.propagationStatus === 'Propagating' ? m.groupVelocity.toExponential(4) : 'N/A';
        const Z   = m.propagationStatus === 'Propagating' ? m.waveImpedance.toFixed(4)  : 'N/A';
        const al  = m.propagationStatus === 'Evanescent'  ? m.alpha.toFixed(4)          : 'N/A';
        return [m.modeName, m.type, m.m, m.n, fc, m.propagationStatus, b, vp, vg, Z, al].join(',');
    });

    return [header, ...rows].join('\n');
}

/**
 * Trigger a CSV download in the browser.
 * @param {string} csvText - CSV content
 * @param {string} filename
 */
function downloadCSV(csvText, filename = 'waveguide_analysis.csv') {
    const blob = new Blob([csvText], { type: 'text/csv' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
}

window.WGSearch = { searchByName, applyFilters, exportToCSV, downloadCSV };

