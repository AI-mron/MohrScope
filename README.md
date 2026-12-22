# MohrScope

An interactive, browser-based educational tool for **2D stress transformation** and **strain-rosette analysis**. Built with plain HTML, CSS and JavaScript—no framework or build step required.

## Run locally
Open `index.html` in a modern browser, or serve the folder with any static web server. The app has no backend and does not send entered values anywhere.

## Features
- Calculate normal and shear stress on a selected plane ($\sigma_n$, $\sigma_t$, $\tau_{nt}$).
- Principal stresses, principal direction, and maximum in-plane shear.
- Interactive Mohr's circle (drag the plane marker to rotate $\theta$, hover points for exact coordinates, $2\theta$ arc, numeric axis ticks).
- Physically accurate original and rotated stress elements (tension/compression color-coding and shear arrows on all faces).
- Rectangular (0°, 45°, 90°) and delta (0°, 60°, 120°) strain rosettes with gauge diagram and strain Mohr's circle.
- Recover in-plane strain components ($\varepsilon_x$, $\varepsilon_y$, $\gamma_{xy}$), principal strains, and maximum in-plane shear strain ($\gamma_{\max}$).
- Convert strain to stress using isotropic linear elasticity under plane stress.
- Auto-running validation comparison table with one-click case loading into the calculator.

## Equations and conventions

### 2D stress transformation
For a plane whose outward normal is at counter-clockwise angle θ from +x:

```text
σn  = (σx + σy)/2 + (σx - σy)/2 cos(2θ) + τxy sin(2θ)
τnt = -(σx - σy)/2 sin(2θ) + τxy cos(2θ)
σavg = (σx + σy)/2
R = sqrt[((σx - σy)/2)^2 + τxy^2]
σ1,2 = σavg ± R
θp = 0.5 atan2(2τxy, σx - σy)
τmax,in-plane = R
```

The second principal direction is θp + 90°. Maximum shear planes are θp ± 45°.

### Strain rosettes
Gauge strain at angle α:

```text
εα = εx cos²(α) + εy sin²(α) + (γxy/2) sin(2α)
```

Rectangular rosette:

```text
εx = εA
εy = εC
γxy = 2εB - εA - εC
```

Delta rosette:

```text
εx = εA
εy = [2(εB + εC) - εA]/3
γxy = 2(εB - εC)/sqrt(3)
```

Principal strains:

```text
ε1,2 = (εx + εy)/2 ± sqrt[((εx - εy)/2)^2 + (γxy/2)^2]
θp = 0.5 atan2(γxy, εx - εy)
```

### Plane-stress constitutive equations
With E entered in GPa and strain entered in µε, the app uses the equivalent MPa conversion:

```text
σx = E(εx + ν εy)/(1 - ν²)
σy = E(εy + ν εx)/(1 - ν²)
τxy = E γxy/[2(1 + ν)]
```

Here the displayed implementation converts the E·µε product to MPa using the factor 0.001. Principal stresses are then calculated from the resulting σx, σy and τxy.

## Sign conventions and assumptions
- Positive normal stress means tension; negative means compression.
- Positive τxy acts in the +y direction on the +x face.
- θ is measured counter-clockwise from +x to the outward normal of the plane.
- The transformed shear component is positive in the +t direction, where +t is 90° counter-clockwise from +n.
- Small strains and isotropic, homogeneous, linear-elastic material behaviour are assumed.
- Strain-to-stress conversion assumes plane stress, not plane strain.
- No temperature, plasticity, anisotropy, residual stress or out-of-plane stress effects are included.

## Validation
Open the **Validation** tab to view the automatic comparison of all four reference cases against independent hand calculations (tolerance ±0.01 in displayed units), and use **Load** on any row to inspect the case interactively:

| Scenario | Inputs | Key Expected Outputs |
| --- | --- | --- |
| 2D Stress · General biaxial | $\sigma_x=80, \sigma_y=20, \tau_{xy}=30\text{ MPa}, \theta=25^\circ$ | $\sigma_1=92.43,\ \sigma_2=7.57,\ \sigma_n=92.27,\ \tau_{nt}=-3.70\text{ MPa}$ |
| 2D Stress · Pure normal difference | $\sigma_x=50, \sigma_y=-10, \tau_{xy}=0\text{ MPa}, \theta=45^\circ$ | $\sigma_1=50.00,\ \sigma_2=-10.00,\ \sigma_n=20.00,\ \tau_{nt}=-30.00\text{ MPa}$ |
| Rectangular rosette (0/45/90) | $\varepsilon=(400, 250, -100)\ \mu\varepsilon,\ E=200\text{ GPa},\ \nu=0.3$ | $\varepsilon_x=400,\ \varepsilon_y=-100,\ \gamma_{xy}=200,\ \varepsilon_1=419.26\ \mu\varepsilon$ |
| Delta rosette (0/60/120) | $\varepsilon=(300, 100, -100)\ \mu\varepsilon,\ E=200\text{ GPa},\ \nu=0.3$ | $\varepsilon_x=300,\ \varepsilon_y=-100,\ \gamma_{xy}=230.94,\ \varepsilon_1=330.94\ \mu\varepsilon$ |

## Deployment
This is a static site. Enable **GitHub Pages** in repository Settings → Pages, choose the deployment source **Deploy from a branch**, select the default branch and `/ (root)`, then save. The site will be served at the repository's GitHub Pages URL.

## Project structure
```
index.html
css/style.css
js/app.js
README.md
```
