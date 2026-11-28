# Waveguide Lab — ECT 307 Microwave Engineering

**Interactive Rectangular Waveguide Analysis & Simulation Platform**

A complete, interactive web application for B.Tech ECE Microwave Engineering (ECT 307).

---

## 🚀 How to Run

### Option 1 — VS Code Live Server (Recommended)

1. Open the project folder in VS Code.
2. Install the **Live Server** extension (Ritwick Dey).
3. Right-click `index.html` → **Open with Live Server**.
4. The application opens at `http://127.0.0.1:5500`.

### Option 2 — Direct Browser

Double-click `index.html` in Windows Explorer to open it in your browser.

*Note: Some features may require a local HTTP server depending on browser security restrictions and external library dependencies.*

### Option 3 — Python HTTP Server

```bash
python -m http.server 8080
```

Open `http://localhost:8080` in your browser.

### OR

### Option 4 — Live Deployment

Access the hosted application directly without downloading or installing anything:

🌐 **[https://waveguide-simulator.netlify.app/](https://waveguide-simulator.netlify.app/)**

---

## 📁 Project Structure

```text
CST Assignment/
│
├── index.html              — Main application structure & all sections
│
├── css/
│   └── style.css           — Dark theme, layout & responsive design
│
├── images/
│   └── logo.png            — Application logo
│
├── js/
│   ├── calculations.js     — Electromagnetic formulas (fc, β, λp, λg, ZTE, ZTM)
│   ├── modes.js            — TE/TM mode generation & statistics
│   ├── algorithms.js       — Merge Sort, Linear Search & Filter functions
│   ├── search.js           — Search/filter interface & CSV export
│   ├── waveguide.js        — Input validation & unit conversion
│   ├── charts.js           — Canvas-based charts (bar & sweep)
│   ├── visualization.js    — SVG waveguide cross-section & field patterns
│   ├── emfields.js         — Electromagnetic field equations & TE/TM field calculations
│   ├── simulator3d.js     — Three.js 3D waveguide simulation, field visualization & animation
│   └── app.js              — Navigation, application state, event wiring & rendering
│
└── README.md               — Project documentation & setup instructions
```

---

## 🌐 Live Demo

**WAVEGUIDE LAB:** https://waveguide-simulator.netlify.app/

---

## 🧮 Implemented Algorithms

| Algorithm | Location | Complexity |
|---|---|---|
| Mode Generation (nested loop) | `modes.js → generateModes()` | O(M×N) time, O(M×N) space |
| Merge Sort (manual) | `algorithms.js → mergeSort()` | O(N log N) time, O(N) space |
| Linear Search | `algorithms.js → linearSearchByName()` | O(N) time, O(1) space |
| Combined Filter | `algorithms.js → combinedFilter()` | O(N) per pass |
| Duplicate Guard | `modes.js` using `Set` | O(1) amortized per insert |

---

## 📐 Electromagnetic Formulas

### Cutoff Frequency
```
fc(m,n) = (c/2) × √[ (m/a)² + (n/b)² ]
```

### Propagation Parameters (f > fc)
```
k₀ = 2πf/c              [rad/m]
β  = k₀ × √[1-(fc/f)²]  [rad/m]   propagation constant
vp = ω/β                 [m/s]     phase velocity (> c)
vg = c × √[1-(fc/f)²]   [m/s]     group velocity (< c)
ZTE = η₀ / √[1-(fc/f)²] [Ω]       TE wave impedance
ZTM = η₀ × √[1-(fc/f)²] [Ω]       TM wave impedance
```

### Attenuation (f < fc)
```
α = k₀ × √[(fc/f)²-1]  [Np/m]
```

### Physical Verification
```
vp × vg = c²     (holds for all propagating modes)
vp > c, vg < c   (always)
```

---

## ✅ Reference Values (WR-90, f = 10 GHz)

| Mode | fc (GHz) | Status at 10 GHz |
|------|----------|------------------|
| TE₁₀ | 6.5573   | ✅ Propagating |
| TE₂₀ | 13.1146  | ❌ Evanescent |
| TE₀₁ | 14.7539  | ❌ Evanescent |
| TE₁₁ | 16.1455  | ❌ Evanescent |
| TM₁₁ | 16.1455  | ❌ Evanescent |

> TE₁₁ and TM₁₁ are degenerate (same cutoff frequency).

---

## 🎨 Application Sections

1. **Dashboard** — Summary cards, cutoff frequency chart, first-5 modes table, quick input
2. **Waveguide Config** — Detailed parameters, geometry SVG, formula reference
3. **Mode Analysis** — All modes table, degenerate mode detection, mode counts
4. **Propagation** — Full propagation parameter table (β, vp, vg, Z, α)
5. **Frequency Explorer** — Slider-based sweep, live propagation mode count chart
6. **Search & Filter** — Linear search by name, combined type/status/frequency filters
7. **Algorithm Analysis** — Pseudocode, complexity tables, sort timing, first-5 results
8. **About / Docs** — Formula reference, file structure, running instructions

---

## 🛠 Technology Stack

- **HTML5** — Application structure, semantic layout
- **CSS3** — Dark theme, CSS Grid/Flexbox, responsive, animations
- **Vanilla JavaScript ES6+** — All calculations, algorithms, state, event handling
- **HTML Canvas** — Bar chart, sweep chart, mode-cutoff dot chart
- **SVG** — Waveguide cross-section and field-pattern visualization

No frameworks. No build tools. No dependencies. 100% client-side.

---

## 👨‍🎓 Academic Context

- **Subject:** ECT 307 — Microwave Engineering
- **Degree:** B.Tech Electronics & Communication Engineering
- **Assignment:** Interactive Rectangular Waveguide Analysis Platform
- **Demonstrates:** Engineering mathematics, DSA (sorting, searching, filtering), frontend development
