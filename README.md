# Cosmology Explorer

An interactive, in-browser instrument for two connected questions:

- **When** is the universe habitable? — a live flat-ΛCDM expansion-history fitter that runs against cosmic chronometer *H(z)* data and lets you feel the Hubble tension by dragging H₀.
- **Where** in a galaxy is it habitable? — a Galactic Habitability Index that renders the habitable annulus across galactocentric radius and cosmic time, and lets you toggle the contested metal-rich penalty on and off.

Everything runs client-side. The physics is a handful of small, auditable functions — no server, no hidden fitting library.

## Quickstart

```bash
npm install
npm run dev
```

Then open the local URL Vite prints (default http://localhost:5173).

Build a static bundle with `npm run build` (output in `dist/`), preview it with `npm run preview`.

## What's inside

```
src/
├── App.jsx                    # tab shell: Expansion History / Galactic Habitability
├── CosmologyExplorer.jsx      # flat-ΛCDM Hubble diagram + live χ² fit
├── GalacticHabitability.jsx   # GHI heatmap over (radius × cosmic time)
├── main.jsx                   # React entry
└── index.css                  # Tailwind + IBM Plex fonts
```

## The science

### Expansion history

Flat ΛCDM, matter + dark energy (radiation is negligible at the z < 2 where the
data lives):

```
H(z) = H₀ · sqrt( Ω_m·(1+z)³ + Ω_Λ )        Ω_Λ = 1 − Ω_m
```

Matter density dilutes as `(1+z)³` and dominates the early universe; the
cosmological constant is constant and takes over late. Models are scored against
the cosmic-chronometer *H(z)* compilation by chi-square:

```
χ² = Σ_i [ (H_obs(zᵢ) − H_model(zᵢ)) / σᵢ ]²      dof = N − 2
```

"Snap to best fit" grid-searches the χ² surface and lands near
**H₀ ≈ 68, Ω_m ≈ 0.32, χ²/dof ≈ 0.5**. The low χ²/dof reflects conservative
published chronometer errors, not overfitting. Planck 2018 and the SH0ES local
H₀ are drawn for reference so the Hubble tension is visible.

**Data note:** the embedded 31-point set is the widely-used CC compilation
(Simon 2005; Stern 2010; Moresco 2012/2015/2016; Zhang 2014; Ratsimbazafy 2017).
Reconcile against your own provenanced values before publishing any number — you
can paste a `z, H, sigma` CSV into the in-app "swap data" panel.

### Galactic Habitability Index

```
GHI(r, t) = P_metals(r,t) · P_SN(r,t) · P_time(t)      each factor in [0,1]
```

- **P_metals** — a *band*, not a floor. Too metal-poor → no rocky planets. Too
  metal-rich → hot-Jupiter migration ejects terrestrials (Gonzalez 2001). The
  metal ceiling slider toggles between the "band" and "floor-only" (Lineweaver)
  pictures.
- **P_SN** — supernova sterilization, higher toward the inner disk and near the
  cosmic star-formation peak (~3.5 Gyr).
- **P_time** — evolutionary lead time; complex life needs a few Gyr of quiet.

The product is the Galactic Habitable Zone: a ring that migrates outward over
cosmic time. Use the factor toggle to inspect each mechanism in isolation.

**Known simplification:** `P_time` is a flat cosmic-time gate. A more physical
version keys the evolutionary clock to when local metallicity first crossed the
planet-forming floor. Marked as a refinement in the code.

## References

- Lineweaver, Fenner & Gibson (2004), *Science* 303, 59 — the Galactic Habitable Zone.
- Gonzalez, Brownlee & Ward (2001), *Icarus* 152, 185 — metallicity ceiling argument.
- Prantzos (2008), *Space Science Reviews* — GHZ critique and modeling.
- Moresco et al. (2016), *JCAP* — cosmic chronometer H(z) measurements.

## License

MIT — see [LICENSE](./LICENSE).
