/**
 * waveguide.js
 * Input validation and unit conversion utilities.
 */

const DEFAULTS = {
    a:    22.86,   // mm
    b:    10.16,   // mm
    f:    10,      // GHz
    mMax: 5,
    nMax: 5
};

/**
 * Validate waveguide dimensions (a > b > 0), positive operating frequency, and positive integer mode bounds.
 * Returns an object containing a boolean valid flag and an array of descriptive error messages.
 */
function validateInputs(inputs) {
    const errors = [];
    const { a, b, f, mMax, nMax } = inputs;

    if (isNaN(a) || a <= 0)        errors.push('Broad dimension (a) must be a positive number.');
    if (isNaN(b) || b <= 0)        errors.push('Narrow dimension (b) must be a positive number.');
    if (!isNaN(a) && !isNaN(b) && a <= b) errors.push('Broad dimension (a) must be greater than narrow dimension (b).');
    if (isNaN(f) || f <= 0)        errors.push('Operating frequency (f) must be a positive number.');
    if (!Number.isInteger(mMax) || mMax < 1) errors.push('m_max must be a positive integer ≥ 1.');
    if (!Number.isInteger(nMax) || nMax < 1) errors.push('n_max must be a positive integer ≥ 1.');

    return { valid: errors.length === 0, errors };
}

/**
 * Convert user-facing waveguide inputs from millimeters and GHz into SI units (meters and Hz).
 * Rounds mMax and nMax to integers so downstream mode loops remain exact.
 */
function convertToSI(raw) {
    return {
        aM:   raw.a / 1000,          // mm → m
        bM:   raw.b / 1000,
        fHz:  raw.f * 1e9,           // GHz → Hz
        mMax: Math.round(raw.mMax),
        nMax: Math.round(raw.nMax)
    };
}

/**
 * Read and parse the current waveguide configuration values from the DOM input fields.
 * Returns an object with numeric fields { a, b, f, mMax, nMax }.
 */
function readInputs() {
    return {
        a:    parseFloat(document.getElementById('input-a').value),
        b:    parseFloat(document.getElementById('input-b').value),
        f:    parseFloat(document.getElementById('input-f').value),
        mMax: parseInt(document.getElementById('input-mmax').value, 10),
        nMax: parseInt(document.getElementById('input-nmax').value, 10)
    };
}

/**
 * Populate the waveguide configuration input fields in the DOM with standard WR-90 defaults.
 * Sets a = 22.86 mm, b = 10.16 mm, f = 10 GHz, mMax = 5, and nMax = 5.
 */
function loadDefaults() {
    document.getElementById('input-a').value    = DEFAULTS.a;
    document.getElementById('input-b').value    = DEFAULTS.b;
    document.getElementById('input-f').value    = DEFAULTS.f;
    document.getElementById('input-mmax').value = DEFAULTS.mMax;
    document.getElementById('input-nmax').value = DEFAULTS.nMax;
}

window.WGInput = { DEFAULTS, validateInputs, convertToSI, readInputs, loadDefaults };

