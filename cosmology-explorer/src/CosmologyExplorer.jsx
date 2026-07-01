import React, { useState, useMemo, useCallback } from "react";

/* ============================================================================
   COSMOLOGY EXPLORER — Layer 1: The Expansion History
   ----------------------------------------------------------------------------
   A live flat-ΛCDM instrument. Drag H0 and Ω_m; watch the model curve chase
   the cosmic-chronometer H(z) data and the χ² update in real time.

   THE PHYSICS (flat ΛCDM, matter + dark energy, radiation negligible at z<2):

       H(z) = H0 * sqrt( Ω_m*(1+z)^3  +  Ω_Λ )      with  Ω_Λ = 1 - Ω_m

   Matter dilutes as volume grows: its density scales like (1+z)^3, so it
   dominated the early (high-z) universe. Dark energy (Λ) has constant density,
   so it wins late. The sqrt is just the Friedmann equation solved for H.

   THE FIT: cosmic chronometers measure H(z) directly (differential ages of
   passively-evolving galaxies — no distance ladder, no standard candle). We
   score a model by chi-square:

       χ² = Σ_i [ (H_obs(z_i) - H_model(z_i)) / σ_i ]²

   With N points and 2 free parameters, dof = N - 2. A χ²/dof near 1 means the
   model fits within the error bars; well below 1 (as here) usually means the
   published errors are conservative.
   ========================================================================== */

/* ---------------------------------------------------------------------------
   DATA: cosmic chronometer H(z) compilation [z, H(z) km/s/Mpc, σ].
   This is the widely-used ~31-point CC set (Simon 2005; Stern 2010;
   Moresco 2012/2015/2016; Zhang 2014; Ratsimbazafy 2017).
   NOTE: reconcile against your provenanced cc_hz.csv before you publish any
   number — the z=0.4783 → 80.9 ± 9.0 (Moresco 2016) point matches your file,
   which is a good sign the rest line up, but verify. You can paste your own
   set in the "Swap data" panel below.
   ------------------------------------------------------------------------- */
const DEFAULT_CC = [
  [0.07, 69.0, 19.6], [0.09, 69.0, 12.0], [0.12, 68.6, 26.2],
  [0.17, 83.0, 8.0],  [0.179, 75.0, 4.0], [0.199, 75.0, 5.0],
  [0.20, 72.9, 29.6], [0.27, 77.0, 14.0], [0.28, 88.8, 36.6],
  [0.352, 83.0, 14.0],[0.3802, 83.0, 13.5],[0.40, 95.0, 17.0],
  [0.4004, 77.0, 10.2],[0.4247, 87.1, 11.2],[0.4497, 92.8, 12.9],
  [0.47, 89.0, 34.0], [0.4783, 80.9, 9.0], [0.48, 97.0, 62.0],
  [0.593, 104.0, 13.0],[0.68, 92.0, 8.0], [0.781, 105.0, 12.0],
  [0.875, 125.0, 17.0],[0.88, 90.0, 40.0],[0.90, 117.0, 23.0],
  [1.037, 154.0, 20.0],[1.30, 168.0, 17.0],[1.363, 160.0, 33.6],
  [1.43, 177.0, 18.0],[1.53, 140.0, 14.0],[1.75, 202.0, 40.0],
  [1.965, 186.5, 50.4],
];

// Reference cosmologies for context (H0, Ω_m).
const PLANCK = { H0: 67.4, Om: 0.315, label: "Planck 2018" };
const SH0ES = { H0: 73.04, sig: 1.04, label: "SH0ES (local H0)" };

/* ---- ΛCDM model + χ² --------------------------------------------------- */
const Hz = (z, H0, Om) => H0 * Math.sqrt(Om * (1 + z) ** 3 + (1 - Om));

function chiSquare(data, H0, Om) {
  let s = 0;
  for (const [z, H, sig] of data) {
    const r = (H - Hz(z, H0, Om)) / sig;
    s += r * r;
  }
  return s;
}

// Coarse-then-nothing grid search — plenty fast in JS, returns the minimum.
function bestFit(data) {
  let best = { H0: 70, Om: 0.3, chi2: Infinity };
  for (let H0 = 60; H0 <= 80; H0 += 0.1) {
    for (let Om = 0.05; Om <= 0.6; Om += 0.0025) {
      const c = chiSquare(data, H0, Om);
      if (c < best.chi2) best = { H0, Om, chi2: c };
    }
  }
  return best;
}

/* ---- redshift colormap (blue → red, because that's literally redshift) -- */
const STOPS = [
  [0.0, [47, 111, 176]], [0.2, [69, 167, 196]], [0.4, [207, 230, 216]],
  [0.6, [242, 193, 78]], [0.8, [232, 135, 60]], [1.0, [208, 57, 43]],
];
function redshiftColor(t) {
  t = Math.max(0, Math.min(1, t));
  for (let i = 1; i < STOPS.length; i++) {
    if (t <= STOPS[i][0]) {
      const [t0, c0] = STOPS[i - 1], [t1, c1] = STOPS[i];
      const f = (t - t0) / (t1 - t0);
      const c = c0.map((v, k) => Math.round(v + f * (c1[k] - v)));
      return `rgb(${c[0]},${c[1]},${c[2]})`;
    }
  }
  return "rgb(208,57,43)";
}

/* ---- plot geometry ----------------------------------------------------- */
const W = 720, H = 460;
const M = { l: 58, r: 18, t: 20, b: 46 };
const PW = W - M.l - M.r, PH = H - M.t - M.b;
const Z_MAX = 2.05, H_MIN = 50, H_MAX = 220;
const xPx = (z) => M.l + (z / Z_MAX) * PW;
const yPx = (h) => M.t + (1 - (h - H_MIN) / (H_MAX - H_MIN)) * PH;

export default function CosmologyExplorer() {
  const [H0, setH0] = useState(70);
  const [Om, setOm] = useState(0.3);
  const [data, setData] = useState(DEFAULT_CC);
  const [showPlanck, setShowPlanck] = useState(true);
  const [showSh0es, setShowSh0es] = useState(true);
  const [swapOpen, setSwapOpen] = useState(false);
  const [csvText, setCsvText] = useState("");
  const [csvErr, setCsvErr] = useState("");

  const dof = data.length - 2;
  const chi2 = useMemo(() => chiSquare(data, H0, Om), [data, H0, Om]);

  const modelPath = useMemo(() => {
    const pts = [];
    for (let i = 0; i <= 160; i++) {
      const z = (i / 160) * Z_MAX;
      pts.push(`${xPx(z).toFixed(1)},${yPx(Hz(z, H0, Om)).toFixed(1)}`);
    }
    return "M" + pts.join("L");
  }, [H0, Om]);

  const planckPath = useMemo(() => {
    const pts = [];
    for (let i = 0; i <= 160; i++) {
      const z = (i / 160) * Z_MAX;
      pts.push(`${xPx(z).toFixed(1)},${yPx(Hz(z, PLANCK.H0, PLANCK.Om)).toFixed(1)}`);
    }
    return "M" + pts.join("L");
  }, []);

  const snap = useCallback(() => {
    const b = bestFit(data);
    setH0(+b.H0.toFixed(2));
    setOm(+b.Om.toFixed(3));
  }, [data]);

  const applyCsv = () => {
    const rows = [];
    for (const line of csvText.split(/\n+/)) {
      const t = line.trim();
      if (!t || t.startsWith("#")) continue;
      const p = t.split(/[,\s]+/).map(Number);
      if (p.length < 3 || p.some(Number.isNaN)) {
        setCsvErr(`Can't parse: "${line.trim()}" — need  z, H, sigma  per line.`);
        return;
      }
      rows.push([p[0], p[1], p[2]]);
    }
    if (rows.length < 3) { setCsvErr("Need at least 3 points to fit."); return; }
    setCsvErr("");
    setData(rows);
  };

  const yTicks = [50, 90, 130, 170, 210];
  const xTicks = [0, 0.5, 1.0, 1.5, 2.0];

  const mono = "'IBM Plex Mono', ui-monospace, monospace";
  const cond = "'IBM Plex Sans Condensed', system-ui, sans-serif";

  return (
    <div style={{ color: "#c8d2e0", fontFamily: mono }}
         className="w-full p-5">
      <div className="max-w-5xl mx-auto">

        {/* header */}
        <div className="flex items-baseline justify-between border-b pb-3 mb-4"
             style={{ borderColor: "#1b2436" }}>
          <div>
            <div style={{ fontFamily: cond, letterSpacing: "0.06em" }}
                 className="text-2xl font-bold text-slate-100">
              COSMOLOGY EXPLORER
            </div>
            <div className="text-xs mt-0.5" style={{ color: "#5f6f88" }}>
              Layer 1 — expansion history · flat ΛCDM vs. cosmic chronometers
            </div>
          </div>
          <div className="text-xs text-right" style={{ color: "#5f6f88" }}>
            H(z) = H₀√(Ω<sub>m</sub>(1+z)³ + Ω<sub>Λ</sub>)
          </div>
        </div>

        <div className="grid gap-4" style={{ gridTemplateColumns: "minmax(0,1fr) 240px" }}>

          {/* ---- plot ---- */}
          <div className="rounded-lg p-2" style={{ background: "#0b0f1c", border: "1px solid #1b2436" }}>
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
              {/* gridlines */}
              {yTicks.map((h) => (
                <g key={"y" + h}>
                  <line x1={M.l} x2={W - M.r} y1={yPx(h)} y2={yPx(h)}
                        stroke="#141c2c" strokeWidth="1" />
                  <text x={M.l - 8} y={yPx(h) + 4} textAnchor="end"
                        fill="#4a5872" fontSize="11" fontFamily={mono}>{h}</text>
                </g>
              ))}
              {xTicks.map((z) => (
                <g key={"x" + z}>
                  <line x1={xPx(z)} x2={xPx(z)} y1={M.t} y2={H - M.b}
                        stroke="#141c2c" strokeWidth="1" />
                  <text x={xPx(z)} y={H - M.b + 18} textAnchor="middle"
                        fill="#4a5872" fontSize="11" fontFamily={mono}>{z.toFixed(1)}</text>
                </g>
              ))}
              {/* axis labels */}
              <text x={M.l + PW / 2} y={H - 6} textAnchor="middle"
                    fill="#7285a3" fontSize="12" fontFamily={cond}>redshift  z</text>
              <text transform={`translate(14 ${M.t + PH / 2}) rotate(-90)`} textAnchor="middle"
                    fill="#7285a3" fontSize="12" fontFamily={cond}>H(z)  [km s⁻¹ Mpc⁻¹]</text>

              {/* Planck reference curve */}
              {showPlanck && (
                <path d={planckPath} fill="none" stroke="#4a5f8a"
                      strokeWidth="1.5" strokeDasharray="4 4" opacity="0.7" />
              )}

              {/* model curve */}
              <path d={modelPath} fill="none" stroke="#e9c46a" strokeWidth="2.5" />

              {/* SH0ES local-H0 marker at z→0 */}
              {showSh0es && (
                <g>
                  <line x1={xPx(0)} x2={xPx(0)} y1={yPx(SH0ES.H0 - SH0ES.sig)}
                        y2={yPx(SH0ES.H0 + SH0ES.sig)} stroke="#e76f51" strokeWidth="2" />
                  <circle cx={xPx(0)} cy={yPx(SH0ES.H0)} r="3.5" fill="#e76f51" />
                </g>
              )}

              {/* data: error bars + spectral points */}
              {data.map(([z, h, sig], i) => {
                const c = redshiftColor(z / Z_MAX);
                return (
                  <g key={i}>
                    <line x1={xPx(z)} x2={xPx(z)} y1={yPx(h - sig)} y2={yPx(h + sig)}
                          stroke={c} strokeWidth="1.2" opacity="0.55" />
                    <circle cx={xPx(z)} cy={yPx(h)} r="3.2" fill={c}
                            stroke="#080b14" strokeWidth="0.8" />
                  </g>
                );
              })}
            </svg>
          </div>

          {/* ---- controls / readout ---- */}
          <div className="flex flex-col gap-4">

            <div className="rounded-lg p-3" style={{ background: "#0b0f1c", border: "1px solid #1b2436" }}>
              <Slider label="H₀" unit="km/s/Mpc" min={60} max={80} step={0.1}
                      value={H0} onChange={setH0} mono={mono} />
              <div className="h-3" />
              <Slider label="Ω_m" unit="" min={0.05} max={0.6} step={0.005}
                      value={Om} onChange={setOm} mono={mono} />
              <div className="text-xs mt-2" style={{ color: "#5f6f88" }}>
                Ω_Λ = {(1 - Om).toFixed(3)} &nbsp;(flat)
              </div>
            </div>

            <div className="rounded-lg p-3" style={{ background: "#0b0f1c", border: "1px solid #1b2436" }}>
              <Stat k="χ²" v={chi2.toFixed(2)} mono={mono} />
              <Stat k="χ²/dof" v={(chi2 / dof).toFixed(3)} mono={mono}
                    hot={chi2 / dof > 2} />
              <Stat k="dof" v={dof} mono={mono} />
              <Stat k="N points" v={data.length} mono={mono} />
            </div>

            <div className="flex flex-col gap-2">
              <button onClick={snap}
                      className="rounded px-3 py-2 text-xs font-semibold"
                      style={{ background: "#1c2f22", border: "1px solid #2f5a3c",
                               color: "#7fd39b", fontFamily: mono }}>
                ↳ SNAP TO BEST FIT
              </button>
              <button onClick={() => { setH0(70); setOm(0.3); }}
                      className="rounded px-3 py-2 text-xs"
                      style={{ background: "#12182a", border: "1px solid #26324a",
                               color: "#8496b3", fontFamily: mono }}>
                reset sliders
              </button>
              <label className="flex items-center gap-2 text-xs mt-1" style={{ color: "#8496b3" }}>
                <input type="checkbox" checked={showPlanck}
                       onChange={(e) => setShowPlanck(e.target.checked)} />
                Planck 2018 curve
              </label>
              <label className="flex items-center gap-2 text-xs" style={{ color: "#8496b3" }}>
                <input type="checkbox" checked={showSh0es}
                       onChange={(e) => setShowSh0es(e.target.checked)} />
                SH0ES local H₀
              </label>
              <button onClick={() => setSwapOpen((s) => !s)}
                      className="rounded px-3 py-2 text-xs mt-1"
                      style={{ background: "#12182a", border: "1px solid #26324a",
                               color: "#8496b3", fontFamily: mono }}>
                {swapOpen ? "× close data panel" : "swap data (paste CSV)"}
              </button>
            </div>
          </div>
        </div>

        {/* ---- CSV swap ---- */}
        {swapOpen && (
          <div className="rounded-lg p-3 mt-4" style={{ background: "#0b0f1c", border: "1px solid #1b2436" }}>
            <div className="text-xs mb-2" style={{ color: "#7285a3" }}>
              One point per line: &nbsp;<span style={{ color: "#e9c46a" }}>z, H, sigma</span>
              &nbsp;— commas or spaces, # for comments. Paste your provenanced cc_hz.csv here.
            </div>
            <textarea value={csvText} onChange={(e) => setCsvText(e.target.value)}
                      rows={5} spellCheck={false}
                      placeholder={"0.07, 69.0, 19.6\n0.09, 69.0, 12.0\n..."}
                      className="w-full rounded p-2 text-xs"
                      style={{ background: "#080b14", color: "#c8d2e0",
                               border: "1px solid #26324a", fontFamily: mono }} />
            {csvErr && <div className="text-xs mt-1" style={{ color: "#e76f51" }}>{csvErr}</div>}
            <div className="flex gap-2 mt-2">
              <button onClick={applyCsv}
                      className="rounded px-3 py-1.5 text-xs font-semibold"
                      style={{ background: "#1c2f22", border: "1px solid #2f5a3c",
                               color: "#7fd39b", fontFamily: mono }}>apply</button>
              <button onClick={() => { setData(DEFAULT_CC); setCsvErr(""); }}
                      className="rounded px-3 py-1.5 text-xs"
                      style={{ background: "#12182a", border: "1px solid #26324a",
                               color: "#8496b3", fontFamily: mono }}>restore default 31</button>
            </div>
          </div>
        )}

        <div className="text-xs mt-4" style={{ color: "#3f4c63" }}>
          Point color encodes redshift (blue → red). Model curve = your current (H₀, Ω_m).
          Best-fit snap runs a grid search over the χ² surface — the surface itself is Layer 2.
        </div>
      </div>
    </div>
  );
}

/* ---- small components -------------------------------------------------- */
function Slider({ label, unit, min, max, step, value, onChange, mono }) {
  return (
    <div>
      <div className="flex items-baseline justify-between mb-1">
        <span className="text-sm text-slate-200" style={{ fontFamily: mono }}>{label}</span>
        <span className="text-sm" style={{ color: "#e9c46a", fontFamily: mono }}>
          {value}{unit && <span style={{ color: "#5f6f88" }}> {unit}</span>}
        </span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value}
             onChange={(e) => onChange(+e.target.value)}
             className="w-full" style={{ accentColor: "#e9c46a" }} />
    </div>
  );
}
function Stat({ k, v, mono, hot }) {
  return (
    <div className="flex items-baseline justify-between py-0.5">
      <span className="text-xs" style={{ color: "#5f6f88", fontFamily: mono }}>{k}</span>
      <span className="text-sm" style={{ color: hot ? "#e76f51" : "#c8d2e0", fontFamily: mono }}>{v}</span>
    </div>
  );
}
