/**
 * charts.js
 * Canvas-based charts: cutoff frequency bar chart and frequency sweep chart.
 */

/* ---- Shared drawing helpers ---- */
const CHART_COLORS = {
    propagating: '#22C55E',
    evanescent:  '#EF4444',
    atCutoff:    '#F59E0B',
    opFreqLine:  '#38BDF8',
    te:          '#38BDF8',
    tm:          '#A78BFA',
    grid:        '#1E2D45',
    text:        '#94A3B8',
    dominant:    '#F59E0B'
};

// Polyfill roundRect for browsers that lack it
if (!CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function(x, y, w, h, r) {
        r = Math.min(r, w / 2, h / 2);
        this.moveTo(x + r, y);
        this.lineTo(x + w - r, y);
        this.quadraticCurveTo(x + w, y, x + w, y + r);
        this.lineTo(x + w, y + h - r);
        this.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        this.lineTo(x + r, y + h);
        this.quadraticCurveTo(x, y + h, x, y + h - r);
        this.lineTo(x, y + r);
        this.quadraticCurveTo(x, y, x + r, y);
        this.closePath();
        return this;
    };
}

/**
 * Clear the canvas and fill it with the dark background color.
 * Should be called at the start of every chart redraw to avoid ghosting.
 */
function clearCanvas(ctx, canvas) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
}

/**
 * Draw equally-spaced horizontal grid lines across the chart area.
 * Used as a background reference layer before plotting bars or lines.
 */
function drawGrid(ctx, x0, y0, chartW, chartH, hLines) {
    ctx.strokeStyle = CHART_COLORS.grid;
    ctx.lineWidth   = 0.5;
    for (let i = 0; i <= hLines; i++) {
        const y = y0 + (chartH * i) / hLines;
        ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + chartW, y); ctx.stroke();
    }
}

/* ---- Cutoff Frequency Bar Chart ---- */
/**
 * Draw the cutoff frequency bar chart on a canvas element.
 * @param {string} canvasId - DOM id of <canvas>
 * @param {Array}  modes    - Sorted mode objects with propagation status
 * @param {number} fGHz     - Operating frequency in GHz
 */
function drawCutoffChart(canvasId, modes, fGHz) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || !modes.length) return;

    // Responsive width
    canvas.width  = canvas.offsetWidth  || 700;
    canvas.height = canvas.offsetHeight || 320;

    const ctx    = canvas.getContext('2d');
    clearCanvas(ctx, canvas);

    const PAD   = { top: 30, right: 20, bottom: 70, left: 68 };
    const chartW = canvas.width  - PAD.left - PAD.right;
    const chartH = canvas.height - PAD.top  - PAD.bottom;
    const x0     = PAD.left;
    const y0     = PAD.top;

    // Max cutoff for y-axis
    const maxFc = Math.max(...modes.map(m => m.cutoffFrequencyGHz), fGHz) * 1.15;

    drawGrid(ctx, x0, y0, chartW, chartH, 5);

    // Y-axis ticks
    ctx.fillStyle  = CHART_COLORS.text;
    ctx.font       = '11px Inter, sans-serif';
    ctx.textAlign  = 'right';
    for (let i = 0; i <= 5; i++) {
        const val = (maxFc * i) / 5;
        const y   = y0 + chartH - (chartH * i) / 5;
        ctx.fillText(val.toFixed(1) + ' GHz', x0 - 6, y + 4);
    }

    // Y-axis label
    ctx.save();
    ctx.translate(14, y0 + chartH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.fillStyle = CHART_COLORS.text;
    ctx.font      = '12px Inter, sans-serif';
    ctx.fillText('Cutoff Frequency (GHz)', 0, 0);
    ctx.restore();

    // Bars
    const barW   = Math.max(8, Math.min(36, (chartW / modes.length) * 0.65));
    const barGap = chartW / modes.length;

    modes.forEach((m, i) => {
        const barH    = (m.cutoffFrequencyGHz / maxFc) * chartH;
        const bx      = x0 + i * barGap + (barGap - barW) / 2;
        const by      = y0 + chartH - barH;

        // Color by status
        let color = m.propagationStatus === 'Propagating' ? CHART_COLORS.propagating
                  : m.propagationStatus === 'At Cutoff'   ? CHART_COLORS.atCutoff
                  :                                         CHART_COLORS.evanescent;

        // Gradient fill
        const grad = ctx.createLinearGradient(bx, by, bx, y0 + chartH);
        grad.addColorStop(0, color);
        grad.addColorStop(1, color + '44');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(bx, by, barW, barH, 3);
        ctx.fill();

        // Mode label
        ctx.fillStyle  = CHART_COLORS.text;
        ctx.font       = '9px Inter, sans-serif';
        ctx.textAlign  = 'center';
        ctx.save();
        ctx.translate(bx + barW / 2, y0 + chartH + 8);
        ctx.rotate(-Math.PI / 4);
        ctx.fillText(m.modeName, 0, 0);
        ctx.restore();
    });

    // Operating frequency line
    const lineY = y0 + chartH - (fGHz / maxFc) * chartH;
    ctx.strokeStyle = CHART_COLORS.opFreqLine;
    ctx.lineWidth   = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath(); ctx.moveTo(x0, lineY); ctx.lineTo(x0 + chartW, lineY); ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = CHART_COLORS.opFreqLine;
    ctx.font      = 'bold 11px Inter, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`f = ${fGHz.toFixed(2)} GHz`, x0 + 4, lineY - 5);

    // Title
    ctx.fillStyle = '#F1F5F9';
    ctx.font      = 'bold 13px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Cutoff Frequency vs Mode', x0 + chartW / 2, y0 - 10);

    // Legend
    const legendItems = [
        { label: 'Propagating', color: CHART_COLORS.propagating },
        { label: 'Evanescent',  color: CHART_COLORS.evanescent  },
        { label: 'At Cutoff',   color: CHART_COLORS.atCutoff    },
        { label: 'Operating f', color: CHART_COLORS.opFreqLine, dash: true }
    ];
    let lx = x0;
    legendItems.forEach(li => {
        ctx.fillStyle = li.color;
        ctx.fillRect(lx, y0 + chartH + 44, 10, 10);
        ctx.fillStyle  = CHART_COLORS.text;
        ctx.font       = '10px Inter, sans-serif';
        ctx.textAlign  = 'left';
        ctx.fillText(li.label, lx + 13, y0 + chartH + 53);
        lx += 90;
    });
}

/* ---- Frequency Sweep Line Chart ---- */
/**
 * Draw a phase velocity vs frequency sweep chart.
 * @param {string} canvasId
 * @param {Array}  modes    - Mode objects (must have cutoffFrequencyHz)
 * @param {number} fGHz     - Current operating frequency
 * @param {number} fMinGHz  - Sweep min
 * @param {number} fMaxGHz  - Sweep max
 */
function drawSweepChart(canvasId, modes, fGHz, fMinGHz, fMaxGHz) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;

    canvas.width  = canvas.offsetWidth  || 700;
    canvas.height = canvas.offsetHeight || 300;

    const ctx    = canvas.getContext('2d');
    clearCanvas(ctx, canvas);

    const PAD    = { top: 30, right: 20, bottom: 55, left: 70 };
    const chartW  = canvas.width  - PAD.left - PAD.right;
    const chartH  = canvas.height - PAD.top  - PAD.bottom;
    const x0      = PAD.left;
    const y0      = PAD.top;

    // We plot: how many modes are propagating at each frequency across the sweep
    const STEPS   = 300;
    const fStep   = (fMaxGHz - fMinGHz) / STEPS;
    const counts  = [];
    for (let s = 0; s <= STEPS; s++) {
        const freq  = (fMinGHz + s * fStep) * 1e9;
        const count = modes.filter(m => m.cutoffFrequencyHz < freq).length;
        counts.push(count);
    }

    const maxCount = Math.max(...counts, 1);
    drawGrid(ctx, x0, y0, chartW, chartH, 5);

    // Y-axis ticks
    ctx.fillStyle = CHART_COLORS.text;
    ctx.font      = '11px Inter, sans-serif';
    ctx.textAlign = 'right';
    for (let i = 0; i <= maxCount; i++) {
        const y = y0 + chartH - (chartH * i) / maxCount;
        if (Number.isFinite(y)) {
            ctx.fillText(i, x0 - 6, y + 4);
        }
    }
    // Y-axis label
    ctx.save();
    ctx.translate(14, y0 + chartH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.font      = '12px Inter, sans-serif';
    ctx.fillStyle = CHART_COLORS.text;
    ctx.fillText('Propagating Modes', 0, 0);
    ctx.restore();

    // X-axis ticks
    ctx.textAlign = 'center';
    for (let i = 0; i <= 5; i++) {
        const fVal = fMinGHz + ((fMaxGHz - fMinGHz) * i) / 5;
        const xp   = x0 + (chartW * i) / 5;
        ctx.fillStyle = CHART_COLORS.text;
        ctx.fillText(fVal.toFixed(1) + ' GHz', xp, y0 + chartH + 16);
    }

    // X-axis label
    ctx.fillStyle = CHART_COLORS.text;
    ctx.textAlign = 'center';
    ctx.font      = '12px Inter, sans-serif';
    ctx.fillText('Operating Frequency (GHz)', x0 + chartW / 2, y0 + chartH + 38);

    // Step line
    ctx.strokeStyle = CHART_COLORS.te;
    ctx.lineWidth   = 2;
    ctx.setLineDash([]);
    ctx.beginPath();
    counts.forEach((cnt, s) => {
        const xp = x0 + (chartW * s) / STEPS;
        const yp = y0 + chartH - (chartH * cnt) / maxCount;
        s === 0 ? ctx.moveTo(xp, yp) : ctx.lineTo(xp, yp);
    });
    ctx.stroke();

    // Current frequency vertical line
    const span = Math.max(fMaxGHz - fMinGHz, 0.001);
    const ratio = Math.max(0, Math.min(1, (fGHz - fMinGHz) / span));
    const curX = x0 + ratio * chartW;
    ctx.strokeStyle = CHART_COLORS.opFreqLine;
    ctx.lineWidth   = 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath(); ctx.moveTo(curX, y0); ctx.lineTo(curX, y0 + chartH); ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = CHART_COLORS.opFreqLine;
    ctx.font      = 'bold 11px Inter, sans-serif';
    ctx.textAlign = ratio > 0.78 ? 'right' : (ratio < 0.22 ? 'left' : 'center');
    const curCount = modes.filter(m => m.cutoffFrequencyHz < fGHz * 1e9).length;
    ctx.fillText(`f=${fGHz.toFixed(2)}GHz → ${curCount} modes`, curX, y0 + 14);

    // Title
    ctx.fillStyle = '#F1F5F9';
    ctx.font      = 'bold 13px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Propagating Mode Count vs Frequency', x0 + chartW / 2, y0 - 12);
}

/* ---- Cutoff frequency dot chart for explorer ---- */
/**
 * Draw a horizontal dot-plot showing each mode's cutoff frequency position on a linear scale.
 * Dots are color-coded (green = propagating, red = evanescent) with a vertical marker for the operating frequency.
 */
function drawModeCutoffDots(canvasId, modes, fGHz) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || !modes.length) return;
    canvas.width  = canvas.offsetWidth  || 700;
    canvas.height = canvas.offsetHeight || 180;
    const ctx = canvas.getContext('2d');
    clearCanvas(ctx, canvas);

    const PAD    = { left: 60, right: 24 };
    const chartW  = canvas.width - PAD.left - PAD.right;
    const cy      = Math.round(canvas.height * 0.56);
    const maxFc   = Math.max(...modes.map(m => m.cutoffFrequencyGHz), fGHz) * 1.1;

    // Axis line
    ctx.strokeStyle = '#1E2D45';
    ctx.lineWidth   = 2;
    ctx.beginPath(); ctx.moveTo(PAD.left, cy); ctx.lineTo(PAD.left + chartW, cy); ctx.stroke();

    // Mode dots (stagger labels vertically so close modes don't overlap)
    modes.forEach((m, idx) => {
        const xp    = PAD.left + (m.cutoffFrequencyGHz / maxFc) * chartW;
        const isAt  = Math.abs(fGHz - m.cutoffFrequencyGHz) / (m.cutoffFrequencyGHz || 1) < 1e-4;
        const color = isAt ? CHART_COLORS.atCutoff : (m.cutoffFrequencyGHz < fGHz ? CHART_COLORS.propagating : CHART_COLORS.evanescent);
        ctx.beginPath();
        ctx.arc(xp, cy, 6, 0, 2 * Math.PI);
        ctx.fillStyle = color;
        ctx.fill();
        if (idx < 14) {
            const labelY = idx % 2 === 0 ? cy - 14 : cy + 22;
            ctx.fillStyle  = '#F1F5F9';
            ctx.font       = '9px Inter, sans-serif';
            ctx.textAlign  = 'center';
            ctx.fillText(m.modeName, xp, labelY);
        }
    });

    // Operating frequency arrow
    const fxp = PAD.left + Math.min(1, Math.max(0, fGHz / maxFc)) * chartW;
    ctx.strokeStyle = CHART_COLORS.opFreqLine;
    ctx.lineWidth   = 2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(fxp, 20); ctx.lineTo(fxp, canvas.height - 20); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle  = CHART_COLORS.opFreqLine;
    ctx.font       = 'bold 11px Inter, sans-serif';
    ctx.textAlign  = 'center';
    ctx.fillText(`f = ${fGHz.toFixed(2)} GHz`, fxp, 14);

    // X labels
    ctx.fillStyle = CHART_COLORS.text;
    ctx.font      = '10px Inter, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('0 GHz', PAD.left - 10, canvas.height - 6);
    ctx.textAlign = 'right';
    ctx.fillText(maxFc.toFixed(1) + ' GHz', PAD.left + chartW, canvas.height - 6);
}

window.WGCharts = { drawCutoffChart, drawSweepChart, drawModeCutoffDots };
