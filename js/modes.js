/**
 * modes.js
 * TE/TM mode generation for rectangular waveguide analysis.
 */

/**
 * Enumerate all valid TE (m + n > 0) and TM (m >= 1, n >= 1) modes up to mMax and nMax.
 * Computes each mode's cutoff frequency and returns an array of initialized mode objects.
 */
function generateModes(a, b, mMax, nMax) {
    const modes = [];
    const seen  = new Set();   // duplicate guard: "TE_m_n" or "TM_m_n"

    // --- TE Modes ---
    for (let m = 0; m <= mMax; m++) {
        for (let n = 0; n <= nMax; n++) {
            if (m === 0 && n === 0) continue;   // TE00 is invalid
            const key = `TE_${m}_${n}`;
            if (seen.has(key)) continue;
            seen.add(key);

            const fc = WGCalc.calcCutoffFrequency(m, n, a, b);
            modes.push({
                modeName:           `TE${m}${n}`,
                type:               'TE',
                m,
                n,
                cutoffFrequencyHz:  fc,
                cutoffFrequencyGHz: fc / 1e9,
                propagationStatus:  '',   // filled later
                beta:               0,
                alpha:              0,
                phaseVelocity:      0,
                groupVelocity:      0,
                waveImpedance:      0,
                vpvgProduct:        0
            });
        }
    }

    // --- TM Modes ---
    for (let m = 1; m <= mMax; m++) {
        for (let n = 1; n <= nMax; n++) {
            const key = `TM_${m}_${n}`;
            if (seen.has(key)) continue;
            seen.add(key);

            const fc = WGCalc.calcCutoffFrequency(m, n, a, b);
            modes.push({
                modeName:           `TM${m}${n}`,
                type:               'TM',
                m,
                n,
                cutoffFrequencyHz:  fc,
                cutoffFrequencyGHz: fc / 1e9,
                propagationStatus:  '',
                beta:               0,
                alpha:              0,
                phaseVelocity:      0,
                groupVelocity:      0,
                waveImpedance:      0,
                vpvgProduct:        0
            });
        }
    }

    return modes;
}

/**
 * Count the number of TE, TM, and total modes in the given mode array.
 * Returns an object with { te, tm, total } counts.
 */
function countModes(modes) {
    const te = modes.filter(m => m.type === 'TE').length;
    const tm = modes.filter(m => m.type === 'TM').length;
    return { te, tm, total: modes.length };
}

/**
 * Build a summary statistics object from a computed mode array, including propagating, evanescent, and at-cutoff counts.
 * Also identifies the dominant mode (lowest cutoff frequency) for dashboard KPI cards.
 */
function buildModeSummary(modes) {
    const counts = countModes(modes);
    const propagating = modes.filter(m => m.propagationStatus === 'Propagating');
    const evanescent  = modes.filter(m => m.propagationStatus === 'Evanescent');
    const atCutoff    = modes.filter(m => m.propagationStatus === 'At Cutoff');
    const dominant    = WGCalc.findDominantMode(modes);

    return {
        ...counts,
        propagating:  propagating.length,
        evanescent:   evanescent.length,
        atCutoff:     atCutoff.length,
        dominant,
        dominantName: dominant ? dominant.modeName : 'N/A'
    };
}

window.WGModes = { generateModes, countModes, buildModeSummary };

