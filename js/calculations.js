/**
 * calculations.js
 * Core electromagnetic calculations for rectangular waveguide analysis.
 * All SI units internally; display conversion handled separately.
 */

const C = 2.998e8;          // Speed of light (m/s)
const ETA0 = 376.730313668; // Free-space intrinsic impedance (Ω)

/**
 * Compute the cutoff frequency fc(m,n) in Hz for an air-filled rectangular waveguide.
 * Uses fc = (c / 2) * sqrt((m / a)^2 + (n / b)^2) with dimensions a and b in meters.
 */
function calcCutoffFrequency(m, n, a, b) {
    return (C / 2) * Math.sqrt(Math.pow(m / a, 2) + Math.pow(n / b, 2));
}

/**
 * Compute the free-space wavenumber k0 = 2πf / c in rad/m.
 * Represents the spatial phase rate of a plane wave in unbounded free space.
 */
function calcK0(f) {
    return (2 * Math.PI * f) / C;
}

/**
 * Compute the angular operating frequency ω = 2πf in rad/s.
 * Used to derive phase velocity and time-harmonic field variations.
 */
function calcOmega(f) {
    return 2 * Math.PI * f;
}

/**
 * Classify a mode as 'Propagating', 'Evanescent', or 'At Cutoff' by comparing f to fc.
 * Uses a relative tolerance (default 1e-6) to detect when f sits right on cutoff.
 */
function getPropagationStatus(f, fc, tol = 1e-6) {
    const relDiff = Math.abs(f - fc) / (fc || 1);
    if (relDiff < tol) return 'At Cutoff';
    if (f > fc) return 'Propagating';
    return 'Evanescent';
}

/**
 * Calculate the waveguide phase constant β = k0 * sqrt(1 - (fc/f)^2) in rad/m.
 * Returns 0 when the operating frequency is at or below cutoff.
 */
function calcBeta(k0, f, fc) {
    if (f <= fc) return 0;
    return k0 * Math.sqrt(1 - Math.pow(fc / f, 2));
}

/**
 * Calculate the attenuation constant α = k0 * sqrt((fc/f)^2 - 1) in Np/m for evanescent modes.
 * Returns 0 when the mode is propagating (f >= fc).
 */
function calcAlpha(k0, f, fc) {
    if (f >= fc) return 0;
    return k0 * Math.sqrt(Math.pow(fc / f, 2) - 1);
}

/**
 * Calculate the waveguide phase velocity vp = ω / β in m/s.
 * Returns Infinity when β is 0 (at or below cutoff).
 */
function calcPhaseVelocity(omega, beta) {
    if (beta === 0) return Infinity;
    return omega / beta;
}

/**
 * Calculate the waveguide group velocity vg = c * sqrt(1 - (fc/f)^2) in m/s.
 * Represents energy transport speed and returns 0 when at or below cutoff.
 */
function calcGroupVelocity(f, fc) {
    if (f <= fc) return 0;
    return C * Math.sqrt(1 - Math.pow(fc / f, 2));
}

/**
 * Calculate the Transverse Electric wave impedance ZTE = η0 / sqrt(1 - (fc/f)^2) in Ohms.
 * Approaches Infinity as f approaches fc from above.
 */
function calcZTE(f, fc) {
    if (f <= fc) return Infinity;
    return ETA0 / Math.sqrt(1 - Math.pow(fc / f, 2));
}

/**
 * Calculate the Transverse Magnetic wave impedance ZTM = η0 * sqrt(1 - (fc/f)^2) in Ohms.
 * Approaches 0 Ohms as f approaches fc from above.
 */
function calcZTM(f, fc) {
    if (f <= fc) return 0;
    return ETA0 * Math.sqrt(1 - Math.pow(fc / f, 2));
}

/**
 * Compute and populate all propagation parameters (β, α, vp, vg, Z, vp*vg) on a single mode object.
 * Branches between 'Propagating', 'Evanescent', and 'At Cutoff' regimes based on f vs fc.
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
 * Compute propagation parameters for every mode in the array at operating frequency f (Hz).
 * Clones each mode object first so the input array is not mutated in place.
 */
function computeAllPropagation(modes, f) {
    return modes.map(m => computePropagation(Object.assign({}, m), f));
}

/**
 * Find the dominant mode in the array (the mode with the lowest cutoff frequency).
 * Returns null if the mode list is empty.
 */
function findDominantMode(modes) {
    if (!modes || modes.length === 0) return null;
    return modes.reduce((min, m) => m.cutoffFrequencyHz < min.cutoffFrequencyHz ? m : min, modes[0]);
}

/**
 * Group modes whose cutoff frequencies are within tolHz (default 1 MHz) of each other.
 * Returns only groups containing two or more degenerate modes.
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
 * Find the propagating mode with the highest phase velocity vp.
 * Returns null if no modes are currently propagating.
 */
function findHighestPhaseVelocityMode(modes) {
    const prop = modes.filter(m => m.propagationStatus === 'Propagating');
    if (!prop.length) return null;
    return prop.reduce((max, m) => m.phaseVelocity > max.phaseVelocity ? m : max, prop[0]);
}

/**
 * Find the propagating mode with the lowest group velocity vg.
 * Returns null if no modes are currently propagating.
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

