/**
 * visualization.js
 * SVG/Canvas waveguide cross-section and field-pattern visualization.
 */

const VIS_COLORS = {
    guide:     '#172033',
    border:    '#38BDF8',
    eField:    '#EF4444',
    hField:    '#38BDF8',
    axis:      '#94A3B8',
    label:     '#F1F5F9',
    arrowHead: '#38BDF8',
    te:        '#38BDF8',
    tm:        '#A78BFA'
};

/* ===== Waveguide cross-section SVG ===== */
/**
 * Draw the rectangular waveguide cross-section with labels.
 * @param {string} svgId - DOM id of <svg> element
 * @param {number} aMM   - Broad dimension in mm
 * @param {number} bMM   - Narrow dimension in mm
 * @param {object} [selectedMode] - Mode object (optional)
 */
function drawWaveguideCrossSection(svgId, aMM, bMM, selectedMode) {
    const svg = document.getElementById(svgId);
    if (!svg) return;

    const W   = svg.clientWidth  || 480;
    const H   = svg.clientHeight || 320;

    // Keep waveguide aspect ratio with padding
    const PAD  = 60;
    const ratio = aMM / bMM;
    let gW, gH;
    if (ratio > (W - 2 * PAD) / (H - 2 * PAD)) {
        gW = W - 2 * PAD;
        gH = gW / ratio;
    } else {
        gH = H - 2 * PAD;
        gW = gH * ratio;
    }

    const gX = (W - gW) / 2;
    const gY = (H - gH) / 2;

    // Build SVG content
    let content = `
<rect x="${gX}" y="${gY}" width="${gW}" height="${gH}"
      fill="#0D1829" stroke="${VIS_COLORS.border}" stroke-width="2.5" rx="4"/>`;

    // Field pattern overlay
    if (selectedMode) {
        content += drawFieldPattern(gX, gY, gW, gH, selectedMode);
    }

    // Coordinate axes (bottom-left corner)
    const ax = gX + gW + 20, ay = gY + gH + 15;
    content += `
<!-- Axes -->
<g stroke="${VIS_COLORS.axis}" stroke-width="1.5" fill="${VIS_COLORS.axis}">
  <line x1="${gX-20}" y1="${ay-5}" x2="${gX+28}" y2="${ay-5}"/>
  <polygon points="${gX+28},${ay-9} ${gX+35},${ay-5} ${gX+28},${ay-1}"/>
  <text x="${gX+38}" y="${ay}" font-size="12" fill="${VIS_COLORS.label}" font-family="Inter,sans-serif">x</text>
  <line x1="${gX-20}" y1="${ay-5}" x2="${gX-20}" y2="${ay-50}"/>
  <polygon points="${gX-24},${ay-50} ${gX-20},${ay-57} ${gX-16},${ay-50}"/>
  <text x="${gX-27}" y="${ay-62}" font-size="12" fill="${VIS_COLORS.label}" font-family="Inter,sans-serif">y</text>
</g>`;

    // z-direction arrow (propagation)
    content += `
<g fill="${VIS_COLORS.arrowHead}" stroke="${VIS_COLORS.arrowHead}">
  <line x1="${gX+gW/2-30}" y1="${gY+gH+28}" x2="${gX+gW/2+28}" y2="${gY+gH+28}" stroke-width="2"/>
  <polygon points="${gX+gW/2+28},${gY+gH+23} ${gX+gW/2+40},${gY+gH+28} ${gX+gW/2+28},${gY+gH+33}"/>
  <text x="${gX+gW/2+44}" y="${gY+gH+33}" font-size="12" fill="${VIS_COLORS.label}" font-family="Inter,sans-serif">z (propagation)</text>
</g>`;

    // Dimension labels
    // a (bottom)
    content += `
<g fill="${VIS_COLORS.label}" font-family="Inter,sans-serif" font-size="12">
  <line x1="${gX}" y1="${gY+gH+12}" x2="${gX+gW}" y2="${gY+gH+12}" stroke="${VIS_COLORS.border}" stroke-width="1" marker-start="url(#arr)" marker-end="url(#arr)"/>
  <text x="${gX+gW/2}" y="${gY+gH+10}" text-anchor="middle" dy="-2" font-weight="bold">a = ${aMM.toFixed(2)} mm</text>
  <line x1="${gX-16}" y1="${gY}" x2="${gX-16}" y2="${gY+gH}" stroke="${VIS_COLORS.border}" stroke-width="1"/>
  <text x="${gX-18}" y="${gY+gH/2}" text-anchor="middle" transform="rotate(-90,${gX-18},${gY+gH/2})" font-weight="bold">b = ${bMM.toFixed(2)} mm</text>
</g>`;

    // Mode label
    if (selectedMode) {
        const modeColor = selectedMode.type === 'TE' ? VIS_COLORS.te : VIS_COLORS.tm;
        content += `
<rect x="${gX+6}" y="${gY+6}" width="68" height="22" rx="4" fill="#0B1020CC"/>
<text x="${gX+40}" y="${gY+21}" text-anchor="middle" font-size="13" font-weight="bold"
      fill="${modeColor}" font-family="Inter,sans-serif">${selectedMode.modeName}</text>`;
    }

    svg.innerHTML = content;
}

/**
 * Generate SVG markup for the 2D field pattern overlay inside the cross-section rectangle.
 * TE modes render sinusoidal E-field lines and H-field dot/cross markers; TM modes render concentric ellipses.
 * Returns an SVG fragment string — does not write to the DOM directly.
 */
function drawFieldPattern(gX, gY, gW, gH, mode) {
    const { type, m, n } = mode;
    let svgOut = '';
    const LINES = 12;

    if (type === 'TE') {
        // Draw E-field lines (horizontal, sinusoidal variation along x, uniform along z)
        // E_y ∝ cos(mπx/a) for TE_m0; generalized for TE_mn
        const color = VIS_COLORS.eField;
        for (let row = 1; row <= LINES; row++) {
            const yFrac = row / (LINES + 1);
            const yPos  = gY + yFrac * gH;
            // amplitude varies as sin(nπy/b)
            const amp = Math.sin(n === 0 ? Math.PI : n * Math.PI * yFrac);
            const pts = [];
            for (let s = 0; s <= 40; s++) {
                const xFrac = s / 40;
                const xPos  = gX + xFrac * gW;
                // E_y ~ sin(mπx/a) if m>0, else uniform
                const ex = m === 0 ? 1 : Math.sin(m * Math.PI * xFrac);
                const dy = ex * amp * 7;
                pts.push(`${xPos},${yPos + dy}`);
            }
            svgOut += `<polyline points="${pts.join(' ')}" fill="none" stroke="${color}" stroke-width="0.9" opacity="0.6"/>`;
        }
        // H-field dots/crosses
        const cols = Math.max(m, 1) * 3 + 2;
        const rows = Math.max(n, 1) * 2 + 2;
        for (let ci = 1; ci <= cols; ci++) {
            for (let ri = 1; ri <= rows; ri++) {
                const hx = gX + (ci / (cols + 1)) * gW;
                const hy = gY + (ri / (rows + 1)) * gH;
                const hAmp = Math.cos(m * Math.PI * ci / (cols + 1));
                const sym = hAmp >= 0 ? '·' : '×';
                svgOut += `<text x="${hx}" y="${hy}" text-anchor="middle" dominant-baseline="central"
                            font-size="10" fill="${VIS_COLORS.hField}" opacity="0.5"
                            font-family="monospace">${sym}</text>`;
            }
        }
    } else {
        // TM: E field lines radiate from zero crossings
        const color = VIS_COLORS.tm;
        const cols  = m + 1, rows = n + 1;
        for (let ci = 1; ci <= cols; ci++) {
            for (let ri = 1; ri <= rows; ri++) {
                const cx = gX + (ci * gW / (cols + 1));
                const cy = gY + (ri * gH / (rows + 1));
                const r  = Math.min(gW / (cols * 2), gH / (rows * 2)) * 0.75;
                // Draw elliptical field loops
                svgOut += `<ellipse cx="${cx}" cy="${cy}" rx="${r}" ry="${r * 0.6}"
                            fill="none" stroke="${color}" stroke-width="1" opacity="0.55"/>`;
                svgOut += `<ellipse cx="${cx}" cy="${cy}" rx="${r * 0.55}" ry="${r * 0.3}"
                            fill="none" stroke="${color}" stroke-width="0.7" opacity="0.4"/>`;
                // Central dot
                svgOut += `<circle cx="${cx}" cy="${cy}" r="2.5" fill="${color}" opacity="0.7"/>`;
            }
        }
    }
    return svgOut;
}

/**
 * Update the waveguide visualization and field description.
 * @param {string} svgId
 * @param {number} aMM
 * @param {number} bMM
 * @param {object|null} mode
 */
function updateVisualization(svgId, aMM, bMM, mode) {
    drawWaveguideCrossSection(svgId, aMM, bMM, mode);

    const descEl = document.getElementById('field-description');
    if (!descEl) return;

    if (!mode) {
        descEl.innerHTML = '<p>Select a mode above to view field distribution.</p>';
        return;
    }

    const isTE = mode.type === 'TE';
    const desc = isTE
        ? `<strong>${mode.modeName}</strong>: Transverse Electric mode — the electric field has 
           <em>no</em> z-component (E<sub>z</sub> = 0). The H-field has a z-component. 
           With m=${mode.m} half-wave variations along <em>a</em> and n=${mode.n} along <em>b</em>.
           ${mode.m === 1 && mode.n === 0 ? '<br><strong>This is the dominant TE<sub>10</sub> mode.</strong>' : ''}`
        : `<strong>${mode.modeName}</strong>: Transverse Magnetic mode — the magnetic field has 
           <em>no</em> z-component (H<sub>z</sub> = 0). The E-field has a z-component.
           With m=${mode.m} half-wave variations along <em>a</em> and n=${mode.n} along <em>b</em>.
           TM modes require both m ≥ 1 and n ≥ 1.`;

    descEl.innerHTML = `
        <div class="field-desc-box">
            <span class="badge badge-${isTE ? 'te' : 'tm'}">${mode.type}</span>
            <p>${desc}</p>
            <p class="note">⚠️ Field patterns shown are illustrative representations of transverse field topology.
            They reflect mode-index variations (m, n) but are not full 3-D EM field simulations.</p>
        </div>`;
}

window.WGVisualization = { drawWaveguideCrossSection, updateVisualization };

