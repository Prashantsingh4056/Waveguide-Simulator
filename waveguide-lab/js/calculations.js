/**
 * calculations.js
 * Core electromagnetic calculations for rectangular waveguide analysis.
 * All SI units internally; display conversion handled separately.
 */

const C = 2.998e8;          // Speed of light (m/s)
const ETA0 = 376.730313668; // Free-space intrinsic impedance (Ω)

/**
 * Calculate cutoff frequency for a rectangular waveguide mode.
 * fc(m,n) = (c/2) * sqrt[(m/a)^2 + (n/b)^2]
 * @param {number} m - Mode index m
 * @param {number} n - Mode index n
 * @param {number} a - Broad dimension in meters
 * @param {number} b - Narrow dimension in meters
 * @returns {number} Cutoff frequency in Hz
 */
function calcCutoffFrequency(m, n, a, b) {
    return (C / 2) * Math.sqrt(Math.pow(m / a, 2) + Math.pow(n / b, 2));
}

/**
 * Calculate the free-space wavenumber k0.
 * k0 = 2πf/c
 * @param {number} f - Frequency in Hz
 * @returns {number} k0 in rad/m
 */
function calcK0(f) {
    return (2 * Math.PI * f) / C;
}

/**
 * Calculate angular frequency ω.
 * @param {number} f - Frequency in Hz
 * @returns {number} ω in rad/s
 */
function calcOmega(f) {
    return 2 * Math.PI * f;
}

/**
 * Determine propagation status of a mode.
 * @param {number} f  - Operating frequency in Hz
 * @param {number} fc - Cutoff frequency in Hz
 * @param {number} tol - Relative tolerance (default 1e-6)
 * @returns {string} 'Propagating' | 'Evanescent' | 'At Cutoff'
 */
function getPropagationStatus(f, fc, tol = 1e-6) {
    const relDiff = Math.abs(f - fc) / (fc || 1);
    if (relDiff < tol) return 'At Cutoff';
    if (f > fc) return 'Propagating';
    return 'Evanescent';
}

/**
 * Calculate propagation constant β for a propagating mode.
 * β = k0 * sqrt[1 - (fc/f)^2]
 * @param {number} k0 - Free-space wavenumber
 * @param {number} f  - Operating frequency in Hz
 * @param {number} fc - Cutoff frequency in Hz
 * @returns {number} β in rad/m (0 if evanescent)
 */
function calcBeta(k0, f, fc) {
    if (f <= fc) return 0;
    return k0 * Math.sqrt(1 - Math.pow(fc / f, 2));
}

/**
 * Calculate attenuation constant α for an evanescent mode.
 * α = k0 * sqrt[(fc/f)^2 - 1]
 * @param {number} k0 - Free-space wavenumber
 * @param {number} f  - Operating frequency in Hz
 * @param {number} fc - Cutoff frequency in Hz
 * @returns {number} α in Np/m (0 if propagating)
 */
function calcAlpha(k0, f, fc) {
    if (f >= fc) return 0;
    return k0 * Math.sqrt(Math.pow(fc / f, 2) - 1);
}

/**
 * Calculate phase velocity vp = ω/β
 * @param {number} omega - Angular frequency in rad/s
 * @param {number} beta  - Propagation constant in rad/m
 * @returns {number} vp in m/s
 */
function calcPhaseVelocity(omega, beta) {
    if (beta === 0) return Infinity;
    return omega / beta;
}

/**
 * Calculate group velocity vg = c * sqrt[1 - (fc/f)^2]
 * @param {number} f  - Operating frequency in Hz
 * @param {number} fc - Cutoff frequency in Hz
 * @returns {number} vg in m/s
 */
function calcGroupVelocity(f, fc) {
    if (f <= fc) return 0;
    return C * Math.sqrt(1 - Math.pow(fc / f, 2));
}

/**
 * Calculate TE wave impedance ZTE = η0 / sqrt[1-(fc/f)^2]
 * @param {number} f  - Operating frequency in Hz
 * @param {number} fc - Cutoff frequency in Hz
 * @returns {number} ZTE in Ω
 */
function calcZTE(f, fc) {
    if (f <= fc) return Infinity;
    return ETA0 / Math.sqrt(1 - Math.pow(fc / f, 2));
}

/**
 * Calculate TM wave impedance ZTM = η0 * sqrt[1-(fc/f)^2]
 * @param {number} f  - Operating frequency in Hz
 * @param {number} fc - Cutoff frequency in Hz
 * @returns {number} ZTM in Ω
 */
function calcZTM(f, fc) {
    if (f <= fc) return 0;
    return ETA0 * Math.sqrt(1 - Math.pow(fc / f, 2));
}

/**
 * Run the full propagation calculation for a single mode.
 * @param {object} mode - Mode object (mutated in-place)
 * @param {number} f    - Operating frequency in Hz
 * @returns {object} Updated mode object
 */
function computePropagation(mode, f) {
    const fc = mode.cutoffFrequencyHz;
    const status = getPropagationStatus(f, fc);
    mode.propagationStatus = status;

    const k0 = calcK0(f);
    const omega = calcOmega(f);

    if (status === 'Propagating') {
        const beta = calcBeta(k0, f, fc);
        const vp   = calcPhaseVelocity(omega, beta);
        const vg   = calcGroupVelocity(f, fc);
        const Z    = mode.type === 'TE' ? calcZTE(f, fc) : calcZTM(f, fc);

        mode.beta          = beta;
        mode.phaseVelocity = vp;
        mode.groupVelocity = vg;
        mode.waveImpedance = Z;
        mode.alpha         = 0;

        // Sanity: vp * vg should ≈ c²
        mode.vpvgProduct = vp * vg;
    } else if (status === 'Evanescent') {
        mode.beta          = 0;
        mode.phaseVelocity = 0;
        mode.groupVelocity = 0;
        mode.waveImpedance = 0;
        mode.alpha         = calcAlpha(k0, f, fc);
        mode.vpvgProduct   = 0;
    } else {
        // At Cutoff
        mode.beta          = 0;
        mode.phaseVelocity = 0;
        mode.groupVelocity = 0;
        mode.waveImpedance = mode.type === 'TE' ? Infinity : 0;
        mode.alpha         = 0;
        mode.vpvgProduct   = 0;
    }

    return mode;
}

/**
 * Run propagation calculations for all modes.
 * @param {Array} modes - Array of mode objects
 * @param {number} f    - Operating frequency in Hz
 * @returns {Array} Modes with propagation parameters filled
 */
function computeAllPropagation(modes, f) {
    return modes.map(m => computePropagation(Object.assign({}, m), f));
}

/**
 * Find the dominant mode (lowest cutoff frequency).
 * @param {Array} modes - Sorted array of mode objects
 * @returns {object|null} Dominant mode
 */
function findDominantMode(modes) {
    if (!modes || modes.length === 0) return null;
    return modes.reduce((min, m) => m.cutoffFrequencyHz < min.cutoffFrequencyHz ? m : min, modes[0]);
}

/**
 * Find modes with nearly identical cutoff frequencies.
 * @param {Array} modes - Mode objects
 * @param {number} tolHz - Absolute tolerance in Hz (default 1 MHz)
 * @returns {Array} Groups of degenerate modes
 */
function findDegenerateModes(modes, tolHz = 1e6) {
    const groups = [];
    const visited = new Set();

    for (let i = 0; i < modes.length; i++) {
        if (visited.has(i)) continue;
        const group = [modes[i]];
        visited.add(i);
        for (let j = i + 1; j < modes.length; j++) {
            if (visited.has(j)) continue;
            if (Math.abs(modes[i].cutoffFrequencyHz - modes[j].cutoffFrequencyHz) <= tolHz) {
                group.push(modes[j]);
                visited.add(j);
            }
        }
        if (group.length > 1) groups.push(group);
    }
    return groups;
}

/**
 * Find mode with highest phase velocity among propagating modes.
 * @param {Array} modes
 * @returns {object|null}
 */
function findHighestPhaseVelocityMode(modes) {
    const prop = modes.filter(m => m.propagationStatus === 'Propagating');
    if (!prop.length) return null;
    return prop.reduce((max, m) => m.phaseVelocity > max.phaseVelocity ? m : max, prop[0]);
}

/**
 * Find mode with lowest group velocity among propagating modes.
 * @param {Array} modes
 * @returns {object|null}
 */
function findLowestGroupVelocityMode(modes) {
    const prop = modes.filter(m => m.propagationStatus === 'Propagating');
    if (!prop.length) return null;
    return prop.reduce((min, m) => m.groupVelocity < min.groupVelocity ? m : min, prop[0]);
}

// Export for use in other modules via global namespace
window.WGCalc = {
    C, ETA0,
    calcCutoffFrequency,
    calcK0, calcOmega,
    getPropagationStatus,
    calcBeta, calcAlpha,
    calcPhaseVelocity, calcGroupVelocity,
    calcZTE, calcZTM,
    computePropagation, computeAllPropagation,
    findDominantMode, findDegenerateModes,
    findHighestPhaseVelocityMode, findLowestGroupVelocityMode
};

