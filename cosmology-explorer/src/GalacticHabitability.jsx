import React, { useState, useRef, useEffect, useCallback } from "react";

/* ============================================================================
   COSMOLOGY EXPLORER — Layer 3: The Galactic Habitability Index (GHI)
   ----------------------------------------------------------------------------
   Scores every location in a galaxy — parameterized by galactocentric radius r
   and cosmic time t — on a [0,1] habitability index, and shows the result as a
   heatmap. The signature result of the Galactic Habitable Zone literature
   (Lineweaver, Fenner & Gibson 2004; Gonzalez 2001; Prantzos 2008) is that the
   habitable region is an ANNULUS that migrates OUTWARD over cosmic time.

   GHI(r, t) = P_metals(r,t) · P_SN(r,t) · P_time(t)      each factor in [0,1]

   THREE FACTORS (mapping onto your spectroscopy / metals / supernova axes):

   1. P_metals — a BAND, not a floor. Too metal-poor → can't build rocky
      planets. Too metal-rich → Gonzalez's hot-Jupiter migration ejects
      terrestrials (the ceiling you asked to include). This is what makes the
      metal-rich inner galaxy hostile independently of supernovae.

   2. P_SN — supernova sterilization. SN rate tracks star formation, which is
      higher toward the inner disk (exponential profile) and early in cosmic
      time (star formation peaked near "cosmic noon", t ≈ 3.5 Gyr). High rate
      → low habitability.

   3. P_time — evolutionary lead time. Complex life needs a few Gyr of quiet
      after a planet forms; Earth took ~4 Gyr. Early cosmic time is penalized.

   Watch the bright band start narrow and inner-ish, then sweep outward and
   brighten as metals build in the outskirts and the inner SN rate settles.
   ========================================================================== */

const sigmoid = (x) => 1 / (1 + Math.exp(-x));
const T_NOW = 13.8;   // Gyr
const R_SUN = 8.0;    // kpc
const R_MAX = 20.0;   // kpc
const clamp01 = (v) => Math.max(0, Math.min(1, v));

/* [Fe/H](r,t): radial gradient (metal-rich inner) + enrichment over time,
   pinned so that (r=8 kpc, t=now) ≈ 0 dex = solar. */
function feh(r, t, p) {
  const enrich = p.fehSat * (Math.exp(-T_NOW / p.tau) - Math.exp(-t / p.tau));
  return p.grad * (r - R_SUN) + enrich;
}

/* factors */
function pMetals(r, t, p) {
  const m = feh(r, t, p);
  const floor = sigmoid((m - p.fehLo) / p.wMetal);   // rises above metal-poor floor
  const ceil = sigmoid((p.fehHi - m) / p.wMetal);    // falls above metal-rich ceiling
  return floor * ceil;
}
function snRate(r, t, p) {
  const radial = Math.exp(-r / p.rd);                       // exponential disk
  const time = (t / p.tPeak) * Math.exp(1 - t / p.tPeak);  // rise-then-fall, peak=1 at tPeak
  return radial * Math.max(0, time);                        // normalized so max ≈ 1
}
const pSN = (r, t, p) => Math.exp(-p.kSN * snRate(r, t, p));
const pTime = (t, p) => sigmoid((t - p.tDelay) / p.wTime);

function ghi(r, t, p, factor) {
  const Pm = pMetals(r, t, p);
  const Ps = pSN(r, t, p);
  const Pt = pTime(t, p);
  switch (factor) {
    case "metals": return clamp01(Pm);
    case "sn": return clamp01(Ps);
    case "time": return clamp01(Pt);
    default: return clamp01(Pm * Ps * Pt);
  }
}

/* colormap: dark → deep blue → teal → green → gold (life brightening) */
const CMAP = [
  [0.0, [10, 13, 24]], [0.25, [30, 44, 92]], [0.5, [24, 110, 120]],
  [0.75, [96, 170, 92]], [1.0, [233, 196, 106]],
];
function ghiColor(v) {
  v = clamp01(v);
  for (let i = 1; i < CMAP.length; i++) {
    if (v <= CMAP[i][0]) {
      const [a, c0] = CMAP[i - 1], [b, c1] = CMAP[i];
      const f = (v - a) / (b - a);
      return [
        Math.round(c0[0] + f * (c1[0] - c0[0])),
        Math.round(c0[1] + f * (c1[1] - c0[1])),
        Math.round(c0[2] + f * (c1[2] - c0[2])),
      ];
    }
  }
  return [233, 196, 106];
}

const DEFAULTS = {
  grad: -0.07,   // dex/kpc — radial metallicity gradient (negative = inner metal-rich)
  tau: 3.0,      // Gyr — enrichment timescale
  fehSat: 1.5,   // dex — enrichment amplitude
  fehLo: -1.0,   // dex — metal-poor floor (below → no rocky planets)
  fehHi: 0.3,    // dex — metal-rich CEILING (above → hot-Jupiter ejection)
  wMetal: 0.15,  // dex — softness of the metallicity band edges
  rd: 3.5,       // kpc — SFR / SN disk scale length
  tPeak: 3.5,    // Gyr — cosmic star-formation peak
  kSN: 3.0,      // SN sterilization sensitivity
  tDelay: 4.0,   // Gyr — evolutionary lead time
  wTime: 1.5,    // Gyr — softness of the time gate
};

/* plot box (CSS px); canvas heatmap + SVG overlay share this coordinate box */
const BW = 560, BH = 380;
const PAD = { l: 46, r: 16, t: 22, b: 40 };
const IW = BW - PAD.l - PAD.r, IH = BH - PAD.t - PAD.b;
const COLS = 220, ROWS = 150;
const rToX = (r) => PAD.l + (r / R_MAX) * IW;
const tToY = (t) => PAD.t + (1 - t / T_NOW) * IH;   // t=now at top, t=0 at bottom

export default function GalacticHabitability() {
  const [p, setP] = useState(DEFAULTS);
  const [factor, setFactor] = useState("ghi");
  const canvasRef = useRef(null);

  // redraw the heatmap whenever params or the selected factor change
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    const img = ctx.createImageData(COLS, ROWS);
    for (let iy = 0; iy < ROWS; iy++) {
      const t = T_NOW * (1 - iy / (ROWS - 1));   // iy=0 top = now
      for (let ix = 0; ix < COLS; ix++) {
        const r = (ix / (COLS - 1)) * R_MAX;
        const [R, G, B] = ghiColor(ghi(r, t, p, factor));
        const k = (iy * COLS + ix) * 4;
        img.data[k] = R; img.data[k + 1] = G; img.data[k + 2] = B; img.data[k + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [p, factor]);

  const set = useCallback((key) => (v) => setP((s) => ({ ...s, [key]: +v })), []);
  const ghiNow = ghi(R_SUN, T_NOW, p, "ghi");

  const mono = "'IBM Plex Mono', ui-monospace, monospace";
  const cond = "'IBM Plex Sans Condensed', system-ui, sans-serif";
  const rTicks = [0, 5, 8, 10, 15, 20];
  const tTicks = [0, 3.5, 7, 10.5, 13.8];

  const factors = [
    ["ghi", "GHI (product)"], ["metals", "P_metals"],
    ["sn", "P_SN"], ["time", "P_time"],
  ];

  return (
    <div style={{ color: "#c8d2e0", fontFamily: mono }}
         className="w-full p-5">
      <div className="max-w-5xl mx-auto">

        <div className="flex items-baseline justify-between border-b pb-3 mb-4"
             style={{ borderColor: "#1b2436" }}>
          <div>
            <div style={{ fontFamily: cond, letterSpacing: "0.06em" }}
                 className="text-2xl font-bold text-slate-100">
              GALACTIC HABITABILITY INDEX
            </div>
            <div className="text-xs mt-0.5" style={{ color: "#5f6f88" }}>
              Layer 3 — the habitable annulus across radius &amp; cosmic time
            </div>
          </div>
          <div className="text-xs text-right" style={{ color: "#5f6f88" }}>
            GHI = P<sub>metals</sub>·P<sub>SN</sub>·P<sub>time</sub>
          </div>
        </div>

        <div className="grid gap-4" style={{ gridTemplateColumns: "minmax(0,1fr) 240px" }}>

          {/* heatmap + overlay */}
          <div className="rounded-lg p-2" style={{ background: "#0b0f1c", border: "1px solid #1b2436" }}>
            <div style={{ position: "relative", width: "100%", aspectRatio: `${BW}/${BH}` }}>
              <canvas ref={canvasRef} width={COLS} height={ROWS}
                      style={{ position: "absolute", left: `${(PAD.l / BW) * 100}%`,
                               top: `${(PAD.t / BH) * 100}%`, width: `${(IW / BW) * 100}%`,
                               height: `${(IH / BH) * 100}%`, imageRendering: "auto" }} />
              <svg viewBox={`0 0 ${BW} ${BH}`} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
                {/* frame */}
                <rect x={PAD.l} y={PAD.t} width={IW} height={IH} fill="none" stroke="#26324a" />
                {/* solar radius */}
                <line x1={rToX(R_SUN)} x2={rToX(R_SUN)} y1={PAD.t} y2={PAD.t + IH}
                      stroke="#9fb3d6" strokeWidth="1" strokeDasharray="3 3" opacity="0.6" />
                <text x={rToX(R_SUN)} y={PAD.t - 6} textAnchor="middle" fill="#9fb3d6"
                      fontSize="10" fontFamily={mono}>r☉</text>
                {/* "now" marker at top */}
                <text x={PAD.l + IW - 4} y={PAD.t + 12} textAnchor="end" fill="#e9c46a"
                      fontSize="10" fontFamily={mono}>◂ now</text>
                {/* ticks */}
                {rTicks.map((r) => (
                  <text key={"r" + r} x={rToX(r)} y={PAD.t + IH + 16} textAnchor="middle"
                        fill="#4a5872" fontSize="10" fontFamily={mono}>{r}</text>
                ))}
                {tTicks.map((t) => (
                  <text key={"t" + t} x={PAD.l - 6} y={tToY(t) + 3} textAnchor="end"
                        fill="#4a5872" fontSize="10" fontFamily={mono}>{t}</text>
                ))}
                <text x={PAD.l + IW / 2} y={BH - 6} textAnchor="middle" fill="#7285a3"
                      fontSize="12" fontFamily={cond}>galactocentric radius  r  [kpc]</text>
                <text transform={`translate(12 ${PAD.t + IH / 2}) rotate(-90)`} textAnchor="middle"
                      fill="#7285a3" fontSize="12" fontFamily={cond}>cosmic time  t  [Gyr]</text>
              </svg>
            </div>

            {/* legend */}
            <div className="flex items-center gap-2 mt-2 px-1">
              <span className="text-xs" style={{ color: "#5f6f88", fontFamily: mono }}>0</span>
              <div style={{ flex: 1, height: 8, borderRadius: 2,
                            background: "linear-gradient(90deg,rgb(10,13,24),rgb(30,44,92),rgb(24,110,120),rgb(96,170,92),rgb(233,196,106))" }} />
              <span className="text-xs" style={{ color: "#5f6f88", fontFamily: mono }}>1</span>
              <span className="text-xs ml-2" style={{ color: "#7285a3", fontFamily: mono }}>
                {factors.find((f) => f[0] === factor)[1]}
              </span>
            </div>
          </div>

          {/* controls */}
          <div className="flex flex-col gap-3">
            <div className="rounded-lg p-2" style={{ background: "#0b0f1c", border: "1px solid #1b2436" }}>
              <div className="text-xs mb-2" style={{ color: "#7285a3" }}>view factor</div>
              <div className="grid grid-cols-2 gap-1">
                {factors.map(([id, lab]) => (
                  <button key={id} onClick={() => setFactor(id)}
                          className="rounded px-2 py-1.5 text-xs"
                          style={{ fontFamily: mono,
                                   background: factor === id ? "#1c2f22" : "#12182a",
                                   border: `1px solid ${factor === id ? "#2f5a3c" : "#26324a"}`,
                                   color: factor === id ? "#7fd39b" : "#8496b3" }}>{lab}</button>
                ))}
              </div>
            </div>

            <div className="rounded-lg p-2" style={{ background: "#0b0f1c", border: "1px solid #1b2436" }}>
              <div className="flex items-baseline justify-between">
                <span className="text-xs" style={{ color: "#5f6f88", fontFamily: mono }}>GHI(r☉, now)</span>
                <span className="text-sm" style={{ color: "#e9c46a", fontFamily: mono }}>{ghiNow.toFixed(3)}</span>
              </div>
            </div>

            <div className="rounded-lg p-2 flex flex-col gap-2"
                 style={{ background: "#0b0f1c", border: "1px solid #1b2436" }}>
              <Mini label="metal ceiling [Fe/H]hi" hot min={-0.5} max={1.0} step={0.05}
                    value={p.fehHi} onChange={set("fehHi")} mono={mono} />
              <Mini label="metal floor [Fe/H]lo" min={-2.0} max={-0.2} step={0.05}
                    value={p.fehLo} onChange={set("fehLo")} mono={mono} />
              <Mini label="radial grad [dex/kpc]" min={-0.15} max={0} step={0.005}
                    value={p.grad} onChange={set("grad")} mono={mono} />
              <Mini label="enrich τ [Gyr]" min={1} max={8} step={0.1}
                    value={p.tau} onChange={set("tau")} mono={mono} />
              <Mini label="SN sensitivity k" min={0.5} max={8} step={0.1}
                    value={p.kSN} onChange={set("kSN")} mono={mono} />
              <Mini label="disk scale rd [kpc]" min={1.5} max={6} step={0.1}
                    value={p.rd} onChange={set("rd")} mono={mono} />
              <Mini label="SFR peak [Gyr]" min={1} max={7} step={0.1}
                    value={p.tPeak} onChange={set("tPeak")} mono={mono} />
              <Mini label="evolution delay [Gyr]" min={0} max={8} step={0.1}
                    value={p.tDelay} onChange={set("tDelay")} mono={mono} />
            </div>

            <button onClick={() => setP(DEFAULTS)}
                    className="rounded px-3 py-2 text-xs"
                    style={{ background: "#12182a", border: "1px solid #26324a",
                             color: "#8496b3", fontFamily: mono }}>reset all</button>
          </div>
        </div>

        <div className="text-xs mt-4" style={{ color: "#3f4c63" }}>
          The bright band is the Galactic Habitable Zone. Drag the metal ceiling down and watch the
          inner galaxy darken — that's Gonzalez's hot-Jupiter penalty. Switch to P_metals / P_SN / P_time
          to see each factor's contribution in isolation.
        </div>
      </div>
    </div>
  );
}

function Mini({ label, min, max, step, value, onChange, mono, hot }) {
  return (
    <div>
      <div className="flex items-baseline justify-between mb-0.5">
        <span className="text-xs" style={{ color: hot ? "#e9c46a" : "#8496b3", fontFamily: mono }}>{label}</span>
        <span className="text-xs" style={{ color: hot ? "#e9c46a" : "#c8d2e0", fontFamily: mono }}>{value}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value}
             onChange={(e) => onChange(e.target.value)}
             className="w-full" style={{ accentColor: hot ? "#e9c46a" : "#5a7", height: 4 }} />
    </div>
  );
}
