# StressLab 2D

An interactive, browser-based educational tool for **2D stress transformation** and **strain-rosette analysis**. Built with plain HTML, CSS and JavaScript—no framework or build step required.

## Run locally
Open `index.html` in a modern browser, or serve the folder with any static web server. The app has no backend and does not send entered values anywhere.

## Features
- Calculate normal and shear stress on a selected plane.
- Principal stresses, principal direction and maximum in-plane shear.
- Interactive Mohr's circle and a rotated stress-element sketch.
- Rectangular (0°, 45°, 90°) and delta (0°, 60°, 120°) strain rosettes.
- Recover in-plane strain components and principal strains.
- Convert strain to stress using isotropic linear elasticity under plane stress.
- Built-in numerical reference checks.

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
Use the **Validation** tab and select **Run all tests**. The checks include two stress-transformation cases, one rectangular rosette and one delta rosette. Tolerance is ±0.01 in the displayed units. For a formal submission, retain your own hand calculations and compare each intermediate quantity, not only the final outputs.

## Deployment
This is a static site. Enable **GitHub Pages** in repository Settings → Pages, choose the deployment source **Deploy from a branch**, select the default branch and `/ (root)`, then save. The site will be served at the repository's GitHub Pages URL.

## Project structure
```
index.html
css/style.css
js/app.js
README.md
```
