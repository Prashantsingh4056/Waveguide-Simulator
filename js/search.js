/**
 * search.js
 * Search and filter interface layer — calls WGAlgorithms primitives,
 * formats results for UI rendering.
 */

/**
 * Search for a mode by name (case-insensitive) using WGAlgorithms.linearSearchByName.
 * Validates that the query is non-empty and returns a result object for the UI.
 */
function searchByName(modes, modeName) {
    if (!modeName || !modeName.trim()) {
        return { found: false, error: 'Please enter a mode name (e.g. TE10).' };
    }
    const result = WGAlgorithms.linearSearchByName(modes, modeName);
    return result;
}

/**
 * Convert GHz filter bounds to Hz and delegate multi-criteria filtering to WGAlgorithms.combinedFilter.
 * Supports filtering by mode type, propagation status, and cutoff frequency range simultaneously.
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
 * Serialize the computed mode table (cutoff, status, β, vp, vg, impedance, α) into a CSV string.
 * Formats non-applicable fields as 'N/A' depending on whether a mode is propagating or evanescent.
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
 * Create a temporary Blob URL for the generated CSV text and trigger a browser file download.
 * Revokes the object URL immediately afterward to free memory.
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

