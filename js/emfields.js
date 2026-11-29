/**
 * emfields.js
 * Pure electromagnetic field computation engine for rectangular waveguides.
 * Implements exact TE and TM modal field equations derived from Maxwell's equations.
 * Separated from Three.js / Canvas rendering logic.
 */

const EM_C    = 2.998e8;
const EM_MU0  = 4 * Math.PI * 1e-7;
const EM_EPS0 = 1 / (EM_MU0 * EM_C * EM_C);
const EM_ETA0 = Math.sqrt(EM_MU0 / EM_EPS0); // ~376.7303 Ω

/**
 * Precompute modal wave numbers (kx, ky, kc), propagation/attenuation constants, and Maxwell field coefficients.
 * Bundles everything needed to evaluate 3D and 2D fields for a given mode, geometry, and operating frequency.
 */
function computeModeFieldParams(mode, aM, bM, fHz) {
    const { m, n, type } = mode;
    const kx   = (m * Math.PI) / aM;
    const ky   = (n * Math.PI) / bM;
    const kc2  = kx * kx + ky * ky;
    const kc   = Math.sqrt(kc2);
    const k0   = (2 * Math.PI * fHz) / EM_C;
    const omega = 2 * Math.PI * fHz;
    const fcHz = (EM_C / 2) * Math.sqrt(Math.pow(m / aM, 2) + Math.pow(n / bM, 2));

    const relDiff = Math.abs(fHz - fcHz) / (fcHz || 1);
    let status = 'Evanescent';
    if (relDiff < 1e-6) {
        status = 'At Cutoff';
    } else if (fHz > fcHz) {
        status = 'Propagating';
    }

    const beta    = status === 'Propagating' ? Math.sqrt(Math.max(0, k0 * k0 - kc2)) : 0;
    const alpha   = status === 'Evanescent'  ? Math.sqrt(Math.max(0, kc2 - k0 * k0)) : 0;
    const lambdaG = beta > 0 ? (2 * Math.PI) / beta : Infinity;

    // Reference modal amplitudes (H0 = 1 A/m for TE, E0 = η0 V/m for TM)
    const H0 = 1.0;
    const E0 = EM_ETA0;

    // Precompute spatial scale factors from Maxwell's curl equations
    const invKc2 = kc2 > 0 ? 1 / kc2 : 0;

    return {
        modeName: mode.modeName,
        type,
        m,
        n,
        aM,
        bM,
        fHz,
        fcHz,
        kx,
        ky,
        kc,
        kc2,
        invKc2,
        k0,
        omega,
        beta,
        alpha,
        lambdaG,
        status,
        H0,
        E0,
        // Precomputed coefficients
        te_Ex_coef:  omega * EM_MU0 * ky * invKc2 * H0,
        te_Ey_coef:  omega * EM_MU0 * kx * invKc2 * H0,
        te_Hxy_prop: beta * invKc2 * H0,
        te_Hxy_evan: alpha * invKc2 * H0,
        tm_Exy_prop: beta * invKc2 * E0,
        tm_Exy_evan: alpha * invKc2 * E0,
        tm_Hx_coef:  omega * EM_EPS0 * ky * invKc2 * E0,
        tm_Hy_coef:  omega * EM_EPS0 * kx * invKc2 * E0
    };
}

/**
 * Evaluate all six electromagnetic field components (Ex, Ey, Ez, Hx, Hy, Hz) and magnitudes at (x, y, z, φ).
 * Handles Propagating, Evanescent (exponential decay e^-αz), and At Cutoff regimes using TE/TM modal equations.
 */
function evaluateFieldAt(p, x, y, z, phi) {
    const cx = Math.cos(p.kx * x);
    const sx = Math.sin(p.kx * x);
    const cy = Math.cos(p.ky * y);
    const sy = Math.sin(p.ky * y);

    let Ex = 0, Ey = 0, Ez = 0;
    let Hx = 0, Hy = 0, Hz = 0;

    if (p.status === 'Propagating') {
        const theta = phi - p.beta * z;
        const cosT  = Math.cos(theta);
        const sinT  = Math.sin(theta);

        if (p.type === 'TE') {
            Hz =  p.H0 * cx * cy * cosT;
            Ex = -p.te_Ex_coef * cx * sy * sinT;
            Ey =  p.te_Ey_coef * sx * cy * sinT;
            Ez =  0;
            Hx = -p.te_Hxy_prop * p.kx * sx * cy * sinT;
            Hy = -p.te_Hxy_prop * p.ky * cx * sy * sinT;
        } else {
            Ez =  p.E0 * sx * sy * cosT;
            Ex =  p.tm_Exy_prop * p.kx * cx * sy * sinT;
            Ey =  p.tm_Exy_prop * p.ky * sx * cy * sinT;
            Hx = -p.tm_Hx_coef * sx * cy * sinT;
            Hy =  p.tm_Hy_coef * cx * sy * sinT;
            Hz =  0;
        }
    } else if (p.status === 'Evanescent') {
        const decay = Math.exp(-p.alpha * z);
        const cosP  = Math.cos(phi);
        const sinP  = Math.sin(phi);

        if (p.type === 'TE') {
            Hz =  p.H0 * cx * cy * decay * cosP;
            Ex = -p.te_Ex_coef * cx * sy * decay * sinP;
            Ey =  p.te_Ey_coef * sx * cy * decay * sinP;
            Ez =  0;
            Hx =  p.te_Hxy_evan * p.kx * sx * cy * decay * cosP;
            Hy =  p.te_Hxy_evan * p.ky * cx * sy * decay * cosP;
        } else {
            Ez =  p.E0 * sx * sy * decay * cosP;
            Ex = -p.tm_Exy_evan * p.kx * cx * sy * decay * cosP;
            Ey = -p.tm_Exy_evan * p.ky * sx * cy * decay * cosP;
            Hx = -p.tm_Hx_coef * sx * cy * decay * sinP;
            Hy =  p.tm_Hy_coef * cx * sy * decay * sinP;
            Hz =  0;
        }
    } else {
        // At Cutoff (beta = 0, alpha = 0): purely transverse standing oscillation
        const cosP = Math.cos(phi);
        const sinP = Math.sin(phi);

        if (p.type === 'TE') {
            Hz =  p.H0 * cx * cy * cosP;
            Ex = -p.te_Ex_coef * cx * sy * sinP;
            Ey =  p.te_Ey_coef * sx * cy * sinP;
            Ez =  0;
            Hx =  0;
            Hy =  0;
        } else {
            Ez =  p.E0 * sx * sy * cosP;
            Ex =  0;
            Ey =  0;
            Hx = -p.tm_Hx_coef * sx * cy * sinP;
            Hy =  p.tm_Hy_coef * cx * sy * sinP;
            Hz =  0;
        }
    }

    const Emag = Math.sqrt(Ex * Ex + Ey * Ey + Ez * Ez);
    const Hmag = Math.sqrt(Hx * Hx + Hy * Hy + Hz * Hz);

    return { Ex, Ey, Ez, Hx, Hy, Hz, Emag, Hmag };
}

/**
 * Extract the non-negative scalar field magnitude for rainbow color mapping from an evaluated field object.
 * Returns |E| or |H| when component is 'mag', or the absolute value of the requested Cartesian component.
 */
function pickFieldValue(f, fieldType, component) {
    if (component === 'mag') {
        return fieldType === 'E' ? f.Emag : f.Hmag;
    }
    return Math.abs(f[component] || 0);
}

/**
 * Sample the waveguide volume across multiple phases to find the global peak field value.
 * Used to normalize the 3D and 2D rainbow color scale consistently across animation frames.
 */
function computePeakScale(p, fieldType, component) {
    let peak = 0;
    const NX = 12, NY = 8, NZ = 16;
    const L  = 0.1; // sample over 100mm
    // Sample multiple phases to get true time-invariant peak for color scale
    for (let ip = 0; ip < 4; ip++) {
        const phi = (ip * Math.PI) / 4;
        for (let iz = 0; iz <= NZ; iz++) {
            const z = (iz / NZ) * L;
            for (let iy = 0; iy <= NY; iy++) {
                const y = (iy / NY) * p.bM;
                for (let ix = 0; ix <= NX; ix++) {
                    const x = (ix / NX) * p.aM;
                    const val = pickFieldValue(evaluateFieldAt(p, x, y, z, phi), fieldType, component);
                    if (val > peak) peak = val;
                }
            }
        }
    }
    return peak > 1e-12 ? peak : 1e-12;
}

/**
 * Map a normalized field intensity t in [0, 1] to a 5-stop CST-style rainbow RGB color (blue → cyan → green → yellow → red).
 * Writes the resulting [0..1] RGB triplet directly into outArr starting at offset idx.
 */
function writeRainbowRGB(t, outArr, idx) {
    const c = t < 0 ? 0 : (t > 1 ? 1 : t);
    let r = 0, g = 0, b = 0;
    if (c < 0.25) {
        const u = c * 4;
        r = 0; g = u; b = 1;
    } else if (c < 0.5) {
        const u = (c - 0.25) * 4;
        r = 0; g = 1; b = 1 - u;
    } else if (c < 0.75) {
        const u = (c - 0.5) * 4;
        r = u; g = 1; b = 0;
    } else {
        const u = (c - 0.75) * 4;
        r = 1; g = 1 - u; b = 0;
    }
    outArr[idx]     = r;
    outArr[idx + 1] = g;
    outArr[idx + 2] = b;
}

window.WGFields = {
    EM_C,
    EM_MU0,
    EM_EPS0,
    EM_ETA0,
    computeModeFieldParams,
    evaluateFieldAt,
    pickFieldValue,
    computePeakScale,
    writeRainbowRGB
};
