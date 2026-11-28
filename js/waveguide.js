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
 * Validate user inputs.
 * @param {object} inputs - { a, b, f, mMax, nMax }  (a,b in mm; f in GHz)
 * @returns {{ valid: boolean, errors: string[] }}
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
 * Convert raw form inputs to SI values.
 * @param {object} raw - { a (mm), b (mm), f (GHz), mMax, nMax }
 * @returns {object}   - { aM, bM, fHz, mMax, nMax }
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
 * Read inputs from the DOM and return a parsed object.
 * @returns {object} { a, b, f, mMax, nMax }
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
 * Load defaults into the DOM inputs.
 */
function loadDefaults() {
    document.getElementById('input-a').value    = DEFAULTS.a;
    document.getElementById('input-b').value    = DEFAULTS.b;
    document.getElementById('input-f').value    = DEFAULTS.f;
    document.getElementById('input-mmax').value = DEFAULTS.mMax;
    document.getElementById('input-nmax').value = DEFAULTS.nMax;
}

window.WGInput = { DEFAULTS, validateInputs, convertToSI, readInputs, loadDefaults };

