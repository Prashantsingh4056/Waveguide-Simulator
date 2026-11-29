/**
 * simulator3d.js
 * Three.js 3D Rectangular Waveguide EM Field Simulator & 2D Cross-Section Heatmap.
 * Inspired by CST Studio Suite 2D/3D field plots.
 * Uses WGFields (emfields.js) for all physics calculations.
 */

const SIM_SCALE = 0.1; // 10 mm = 1 Three.js world unit

const SimState = {
    initialized: false,
    threeAvailable: false,
    scene: null,
    camera: null,
    renderer: null,
    controls: null,
    wgGroup: null,
    fieldMesh: null,
    fieldGeom: null,
    colorAttr: null,
    posAttr: null,

    // Simulation parameters
    aMM: 22.86,
    bMM: 10.16,
    lMM: 100,
    fGHz: 10,
    mode: null,
    fieldParams: null,
    peakScale: 1,

    // Visualization controls
    fieldType: 'E',        // 'E' | 'H'
    component: 'mag',      // 'mag' | 'Ex' | 'Ey' | 'Ez' | 'Hx' | 'Hy' | 'Hz'
    phaseDeg: 0,           // 0 - 360
    zSliceRatio: 0,        // 0 - 1 along L for 2D heatmap
    isPlaying: true,
    speed: 90,             // degrees per second
    lastFrameTime: 0,
    needsFieldUpdate: true,
    rafId: null,

    // Callbacks for UI sync
    onPhaseUpdate: null
};

/**
 * Initialize Three.js scene inside the target container.
 * Safe to call multiple times; only initializes once.
 */
function init3D(containerId, onPhaseUpdate) {
    SimState.onPhaseUpdate = onPhaseUpdate || null;
    if (SimState.initialized) {
        resize3D(containerId);
        return SimState.threeAvailable;
    }

    const container = document.getElementById(containerId);
    if (!container) return false;

    if (typeof THREE === 'undefined' || typeof THREE.OrbitControls === 'undefined') {
        SimState.threeAvailable = false;
        container.innerHTML = `
            <div class="sim-fallback">
                <p><strong>Three.js could not be loaded.</strong></p>
                <p>Please check your internet connection so the Three.js CDN scripts can load, or refresh the page.</p>
            </div>`;
        return false;
    }

    SimState.threeAvailable = true;
    SimState.initialized = true;

    const width = container.clientWidth || 720;
    const height = container.clientHeight || 460;

    // Scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1020);
    SimState.scene = scene;

    // Camera (isometric CST-like perspective)
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 200);
    camera.position.set(7.5, 5.2, 9.5);
    SimState.camera = camera;

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    SimState.renderer = renderer;

    // OrbitControls
    const controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.5;
    controls.maxDistance = 40;
    controls.target.set(0, 0, 0);
    SimState.controls = controls;

    // Subtle reference grid below waveguide
    const grid = new THREE.GridHelper(24, 24, 0x1e2d45, 0x131c31);
    grid.position.y = -2.2;
    scene.add(grid);

    // Waveguide group
    SimState.wgGroup = new THREE.Group();
    scene.add(SimState.wgGroup);

    buildWaveguideGeometry();
    startLoop();
    return true;
}

/**
 * Create a crisp canvas-based text sprite for 3D labels (axes, dimensions).
 */
function makeTextSprite(text, color = '#F1F5F9', fontSize = 36) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    ctx.font = `bold ${fontSize}px Inter, sans-serif`;
    const textW = ctx.measureText(text).width;
    canvas.width = Math.max(64, Math.ceil(textW + 24));
    canvas.height = fontSize + 20;

    ctx.font = `bold ${fontSize}px Inter, sans-serif`;
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);

    const tex = new THREE.CanvasTexture(canvas);
    tex.minFilter = THREE.LinearFilter;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    const aspect = canvas.width / canvas.height;
    const h = 0.42;
    sprite.scale.set(h * aspect, h, 1);
    return sprite;
}

/**
 * Build or rebuild the 3D rectangular waveguide mesh, metallic shell, axes, and labels.
 */
function buildWaveguideGeometry() {
    if (!SimState.wgGroup || !SimState.threeAvailable) return;

    // Dispose previous children
    while (SimState.wgGroup.children.length > 0) {
        const child = SimState.wgGroup.children.pop();
        if (child.geometry) child.geometry.dispose();
        if (child.material) {
            if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
            else child.material.dispose();
        }
    }

    const aVis = SimState.aMM * SIM_SCALE;
    const bVis = SimState.bMM * SIM_SCALE;
    const lVis = SimState.lMM * SIM_SCALE;

    // 1. Subdivided waveguide field surface (BufferGeometry with vertexColors)
    const segX = 28;
    const segY = 14;
    const segZ = 88;
    const geom = new THREE.BoxGeometry(aVis, bVis, lVis, segX, segY, segZ);
    const posAttr = geom.attributes.position;
    const colors = new Float32Array(posAttr.count * 3);
    const colorAttr = new THREE.BufferAttribute(colors, 3);
    geom.setAttribute('color', colorAttr);

    const mat = new THREE.MeshBasicMaterial({
        vertexColors: true,
        side: THREE.DoubleSide
    });

    const mesh = new THREE.Mesh(geom, mat);
    SimState.wgGroup.add(mesh);
    SimState.fieldMesh = mesh;
    SimState.fieldGeom = geom;
    SimState.posAttr = posAttr;
    SimState.colorAttr = colorAttr;

    // 2. Metallic waveguide edges & port rims
    const edgeGeom = new THREE.EdgesGeometry(new THREE.BoxGeometry(aVis + 0.02, bVis + 0.02, lVis + 0.02));
    const edgeMat = new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.75 });
    SimState.wgGroup.add(new THREE.LineSegments(edgeGeom, edgeMat));

    // CST-style outer bounding wireframe box
    const outerPad = 0.65;
    const outerGeom = new THREE.EdgesGeometry(
        new THREE.BoxGeometry(aVis + outerPad * 2, bVis + outerPad * 2, lVis + outerPad * 0.6)
    );
    const outerMat = new THREE.LineBasicMaterial({ color: 0x475569, transparent: true, opacity: 0.45 });
    SimState.wgGroup.add(new THREE.LineSegments(outerGeom, outerMat));

    // Input port highlight frame (z = -lVis/2 -> physical z = 0)
    const portGeom = new THREE.EdgesGeometry(new THREE.PlaneGeometry(aVis + 0.04, bVis + 0.04));
    const portMat = new THREE.LineBasicMaterial({ color: 0xef4444 });
    const portIn = new THREE.LineSegments(portGeom, portMat);
    portIn.position.z = -lVis / 2 - 0.015;
    SimState.wgGroup.add(portIn);

    // 3. Coordinate Axes Triad (X=red, Y=green, Z=blue) placed to the side
    const triadOrigin = new THREE.Vector3(aVis / 2 + 1.1, -bVis / 2 - 0.35, lVis / 2 - 0.8);
    const axLen = 0.9;
    const axX = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), triadOrigin, axLen, 0xef4444, 0.22, 0.12);
    const axY = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), triadOrigin, axLen, 0x22c55e, 0.22, 0.12);
    const axZ = new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1), triadOrigin, axLen, 0x38bdf8, 0.22, 0.12);
    SimState.wgGroup.add(axX, axY, axZ);

    const lblX = makeTextSprite('X', '#EF4444', 34);
    lblX.position.copy(triadOrigin).add(new THREE.Vector3(axLen + 0.25, 0, 0));
    const lblY = makeTextSprite('Y', '#22C55E', 34);
    lblY.position.copy(triadOrigin).add(new THREE.Vector3(0, axLen + 0.25, 0));
    const lblZ = makeTextSprite('Z', '#38BDF8', 34);
    lblZ.position.copy(triadOrigin).add(new THREE.Vector3(0, 0, axLen + 0.25));
    SimState.wgGroup.add(lblX, lblY, lblZ);

    // 4. Propagation Direction Arrow along +Z above waveguide
    const propStart = new THREE.Vector3(0, bVis / 2 + 0.45, -lVis / 2 + 0.4);
    const propArrow = new THREE.ArrowHelper(
        new THREE.Vector3(0, 0, 1),
        propStart,
        Math.max(1.5, lVis * 0.35),
        0x38bdf8,
        0.35,
        0.18
    );
    SimState.wgGroup.add(propArrow);
    const propLbl = makeTextSprite('Propagation (+z)', '#38BDF8', 28);
    propLbl.position.set(0, bVis / 2 + 0.8, -lVis / 2 + lVis * 0.22);
    SimState.wgGroup.add(propLbl);

    // 5. Dimension Labels (a, b, L)
    const dimA = makeTextSprite(`a = ${SimState.aMM.toFixed(2)} mm`, '#F1F5F9', 28);
    dimA.position.set(0, -bVis / 2 - 0.45, lVis / 2 + 0.25);
    const dimB = makeTextSprite(`b = ${SimState.bMM.toFixed(2)} mm`, '#F1F5F9', 28);
    dimB.position.set(-aVis / 2 - 0.95, 0, lVis / 2 + 0.15);
    const dimL = makeTextSprite(`L = ${SimState.lMM.toFixed(0)} mm`, '#94A3B8', 28);
    dimL.position.set(-aVis / 2 - 0.85, -bVis / 2 - 0.35, 0);
    SimState.wgGroup.add(dimA, dimB, dimL);

    SimState.needsFieldUpdate = true;
}

/**
 * Update simulation parameters (dimensions, frequency, mode) and recompute peak scale.
 */
function updateSimulationParams({ aMM, bMM, lMM, fGHz, mode, fieldType, component }) {
    const dimsChanged =
        (aMM !== undefined && aMM !== SimState.aMM) ||
        (bMM !== undefined && bMM !== SimState.bMM) ||
        (lMM !== undefined && lMM !== SimState.lMM);

    if (aMM !== undefined) SimState.aMM = aMM;
    if (bMM !== undefined) SimState.bMM = bMM;
    if (lMM !== undefined) SimState.lMM = lMM;
    if (fGHz !== undefined) SimState.fGHz = fGHz;
    if (mode !== undefined) SimState.mode = mode;
    if (fieldType !== undefined) SimState.fieldType = fieldType;
    if (component !== undefined) SimState.component = component;

    if (SimState.mode) {
        SimState.fieldParams = WGFields.computeModeFieldParams(
            SimState.mode,
            SimState.aMM / 1000,
            SimState.bMM / 1000,
            SimState.fGHz * 1e9
        );
        SimState.peakScale = WGFields.computePeakScale(
            SimState.fieldParams,
            SimState.fieldType,
            SimState.component
        );
    } else {
        SimState.fieldParams = null;
        SimState.peakScale = 1;
    }

    if (dimsChanged && SimState.initialized && SimState.threeAvailable) {
        buildWaveguideGeometry();
    }

    SimState.needsFieldUpdate = true;
    renderFieldFrame();
}

/**
 * Update 3D vertex colors and 2D cross-section heatmap for the current phase.
 */
function renderFieldFrame() {
    const p = SimState.fieldParams;
    if (!p) return;

    const phi = (SimState.phaseDeg * Math.PI) / 180;
    const aM = SimState.aMM / 1000;
    const bM = SimState.bMM / 1000;
    const lM = SimState.lMM / 1000;
    const invPeak = 1 / (SimState.peakScale || 1);

    // 1. Update 3D BufferGeometry vertex colors in-place
    if (SimState.threeAvailable && SimState.posAttr && SimState.colorAttr) {
        const pos = SimState.posAttr.array;
        const col = SimState.colorAttr.array;
        const aVis = SimState.aMM * SIM_SCALE;
        const bVis = SimState.bMM * SIM_SCALE;
        const lVis = SimState.lMM * SIM_SCALE;
        const count = SimState.posAttr.count;

        for (let i = 0; i < count; i++) {
            const i3 = i * 3;
            const x = ((pos[i3] / aVis) + 0.5) * aM;
            const y = ((pos[i3 + 1] / bVis) + 0.5) * bM;
            const z = ((pos[i3 + 2] / lVis) + 0.5) * lM;

            const f = WGFields.evaluateFieldAt(p, x, y, z, phi);
            const val = WGFields.pickFieldValue(f, SimState.fieldType, SimState.component);
            WGFields.writeRainbowRGB(val * invPeak, col, i3);
        }
        SimState.colorAttr.needsUpdate = true;
    }

    // 2. Update 2D cross-sectional heatmap
    draw2DHeatmap('sim-heatmap-canvas', p, phi, invPeak);
    SimState.needsFieldUpdate = false;

    // 3. Immediately render 3D frame so mode/parameter changes appear even when paused
    if (SimState.threeAvailable && SimState.renderer && SimState.scene && SimState.camera) {
        SimState.renderer.render(SimState.scene, SimState.camera);
    }
}

/**
 * Draw the 2D x-y cross-sectional heatmap onto a canvas.
 */
function draw2DHeatmap(canvasId, p, phi, invPeak) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || !p) return;

    const W = canvas.width || 320;
    const H = canvas.height || 180;
    const ctx = canvas.getContext('2d');

    const imgData = ctx.createImageData(W, H);
    const data = imgData.data;
    const zSlice = SimState.zSliceRatio * (SimState.lMM / 1000);
    const rgb = [0, 0, 0];

    for (let py = 0; py < H; py++) {
        // Canvas y=0 is top (physical y = bM)
        const y = (1 - py / (H - 1)) * p.bM;
        for (let px = 0; px < W; px++) {
            const x = (px / (W - 1)) * p.aM;
            const f = WGFields.evaluateFieldAt(p, x, y, zSlice, phi);
            const val = WGFields.pickFieldValue(f, SimState.fieldType, SimState.component);
            WGFields.writeRainbowRGB(val * invPeak, rgb, 0);

            const idx = (py * W + px) * 4;
            data[idx] = Math.round(rgb[0] * 255);
            data[idx + 1] = Math.round(rgb[1] * 255);
            data[idx + 2] = Math.round(rgb[2] * 255);
            data[idx + 3] = 255;
        }
    }

    ctx.putImageData(imgData, 0, 0);
}

/**
 * Main animation loop (requestAnimationFrame).
 */
function startLoop() {
    if (SimState.rafId !== null) return;
    SimState.lastFrameTime = performance.now();

    function tick(now) {
        SimState.rafId = requestAnimationFrame(tick);
        const dt = Math.min((now - SimState.lastFrameTime) / 1000, 0.1);
        SimState.lastFrameTime = now;

        // Only compute frames if simulator section is visible
        const sec = document.getElementById('section-simulator-3d');
        const isVisible = sec && sec.classList.contains('active-section');

        if (isVisible) {
            if (SimState.isPlaying && SimState.fieldParams) {
                SimState.phaseDeg = (SimState.phaseDeg + SimState.speed * dt) % 360;
                if (SimState.onPhaseUpdate) SimState.onPhaseUpdate(SimState.phaseDeg);
                renderFieldFrame();
            } else if (SimState.needsFieldUpdate && SimState.fieldParams) {
                renderFieldFrame();
            }

            if (SimState.controls) SimState.controls.update();
            if (SimState.renderer && SimState.scene && SimState.camera) {
                SimState.renderer.render(SimState.scene, SimState.camera);
            }
        }
    }
    SimState.rafId = requestAnimationFrame(tick);
}

/* ---- Playback & Camera Controls ---- */
/**
 * Start or resume animation playback.
 * Sets isPlaying to true, timestamps the frame, and immediately renders one field frame.
 */
function play() {
    SimState.isPlaying = true;
    SimState.lastFrameTime = performance.now();
    SimState.needsFieldUpdate = true;
    renderFieldFrame();
}
/**
 * Pause animation without resetting the phase.
 * The last rendered field frame stays on screen until play() is called again.
 */
function pause() { SimState.isPlaying = false; }
/**
 * Stop animation and reset the phase back to 0°.
 * Triggers one immediate field frame render at zero phase.
 */
function stop() {
    SimState.isPlaying = false;
    SimState.phaseDeg = 0;
    if (SimState.onPhaseUpdate) SimState.onPhaseUpdate(0);
    SimState.needsFieldUpdate = true;
    renderFieldFrame();
}
/**
 * Reset phase, z-slice, and camera to defaults and restart playback.
 * Equivalent to clicking both Stop and Reset View simultaneously.
 */
function resetSim() {
    SimState.phaseDeg = 0;
    SimState.zSliceRatio = 0;
    SimState.isPlaying = true;
    if (SimState.onPhaseUpdate) SimState.onPhaseUpdate(0);
    resetCamera();
    SimState.needsFieldUpdate = true;
    renderFieldFrame();
}
/**
 * Set the animation phase to a specific angle (degrees) and render one frame.
 * Used when the user drags the phase slider in paused/manual mode.
 */
function setPhase(deg) {
    SimState.phaseDeg = ((deg % 360) + 360) % 360;
    SimState.needsFieldUpdate = true;
    renderFieldFrame();
}
/**
 * Set the playback speed in degrees of phase advance per second.
 * Higher values make the wave animation appear faster.
 */
function setSpeed(degPerSec) {
    SimState.speed = degPerSec;
}
/**
 * Set the z-axis slice position for the 2D cross-sectional heatmap.
 * ratio = 0 means the input port face, ratio = 1 means the output port face.
 */
function setZSlice(ratio) {
    SimState.zSliceRatio = Math.max(0, Math.min(1, ratio));
    SimState.needsFieldUpdate = true;
    renderFieldFrame();
}
/**
 * Reset the Three.js camera to its default isometric view position.
 * Recenters OrbitControls target to origin and updates the projection.
 */
function resetCamera() {
    if (!SimState.camera || !SimState.controls) return;
    const lVis = SimState.lMM * SIM_SCALE;
    SimState.camera.position.set(lVis * 0.72, lVis * 0.48, lVis * 0.9);
    SimState.controls.target.set(0, 0, 0);
    SimState.controls.update();
}
/**
 * Handle browser window resize events for the 3D canvas.
 * Updates renderer dimensions and camera aspect ratio to prevent distortion.
 */
function resize3D(containerId) {
    const container = document.getElementById(containerId);
    if (!container || !SimState.renderer || !SimState.camera) return;
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (w > 0 && h > 0) {
        SimState.camera.aspect = w / h;
        SimState.camera.updateProjectionMatrix();
        SimState.renderer.setSize(w, h);
    }
}

window.WGSim3D = {
    SimState,
    init3D,
    updateSimulationParams,
    renderFieldFrame,
    play,
    pause,
    stop,
    resetSim,
    setPhase,
    setSpeed,
    setZSlice,
    resetCamera,
    resize3D
};
