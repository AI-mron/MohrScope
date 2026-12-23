"use strict";

const $ = (id) => document.getElementById(id);
const num = (id) => Number($(id).value);
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

function fmt(v, d = 2) {
  if (!Number.isFinite(v)) return "—";
  const clean = Math.abs(v) < 1e-10 ? 0 : v;
  return clean.toFixed(d);
}

function niceStep(range, targetTicks = 5) {
  if (range <= 0) return 10;
  const rough = range / targetTicks;
  const pow = Math.pow(10, Math.floor(Math.log10(rough)));
  const norm = rough / pow;
  if (norm < 1.5) return 1 * pow;
  if (norm < 3) return 2 * pow;
  if (norm < 7) return 5 * pow;
  return 10 * pow;
}

/* ==================== PURE ENGINEERING MATH ==================== */

/**
 * Compute 2D stress transformation, principal stresses, and max in-plane shear.
 * Positive normal stress = tension; positive tau_xy acts in +y on +x face.
 * Theta is measured CCW from +x to the outward normal +n of the selected plane.
 */
function calcStress(sx, sy, txy, thetaDeg) {
  const a = rad(thetaDeg);
  const avg = (sx + sy) / 2;
  const diff = (sx - sy) / 2;
  const R = Math.hypot(diff, txy);
  const thetaP = deg(0.5 * Math.atan2(2 * txy, sx - sy));

  const sn = avg + diff * Math.cos(2 * a) + txy * Math.sin(2 * a);
  const st = avg - diff * Math.cos(2 * a) - txy * Math.sin(2 * a);
  const tn = -diff * Math.sin(2 * a) + txy * Math.cos(2 * a);

  return {
    avg,
    R,
    s1: avg + R,
    s2: avg - R,
    thetaP,
    sn,
    st,
    tn,
  };
}

/**
 * Compute in-plane strain components, principal strains, and plane-stress
 * constitutive stresses from a rectangular (0/45/90) or delta (0/60/120) rosette.
 */
function calcRosette(type, A, B, C, E, nu) {
  let ex, ey, gamma;
  if (type === "rect") {
    ex = A;
    ey = C;
    gamma = 2 * B - A - C;
  } else {
    ex = A;
    ey = (2 * (B + C) - A) / 3;
    gamma = (2 / Math.sqrt(3)) * (B - C);
  }

  const avg = (ex + ey) / 2;
  const R = Math.hypot((ex - ey) / 2, gamma / 2);
  const ep1 = avg + R;
  const ep2 = avg - R;
  const gmax = 2 * R;
  const thetaP = deg(0.5 * Math.atan2(gamma, ex - ey));

  // E in GPa and strain in microstrain -> factor 0.001 yields MPa
  const Ef = E * 0.001;
  const denom = 1 - nu * nu;
  const sx = (Ef / denom) * (ex + nu * ey);
  const sy = (Ef / denom) * (ey + nu * ex);
  const txy = (Ef / (2 * (1 + nu))) * gamma;
  const st = calcStress(sx, sy, txy, 0);

  return {
    ex,
    ey,
    gamma,
    avg,
    R,
    ep1,
    ep2,
    gmax,
    thetaP,
    sx,
    sy,
    txy,
    s1: st.s1,
    s2: st.s2,
  };
}

/* ==================== 2D STRESS VIEW & INTERACTIVE PLOTS ==================== */

let mohrState = null;

function updateStress() {
  const sx = num("sx");
  const sy = num("sy");
  const txy = num("txy");
  const th = num("theta");
  if (![sx, sy, txy, th].every(Number.isFinite)) return;

  const r = calcStress(sx, sy, txy, th);
  $("theta-range").value = Math.max(-180, Math.min(180, th));

  $("sn").textContent = fmt(r.sn);
  $("tnt").textContent = fmt(r.tn);
  $("st").textContent = `${fmt(r.st)} MPa`;
  $("p1").textContent = `${fmt(r.s1)} MPa`;
  $("p2").textContent = `${fmt(r.s2)} MPa`;
  $("pangle").textContent = `${fmt(r.thetaP)}°`;
  $("maxshear").textContent = `${fmt(r.R)} MPa`;
  $("shearangle").textContent = `${fmt(r.thetaP + 45)}° / ${fmt(r.thetaP - 45)}°`;
  $("avg-rad").textContent = `${fmt(r.avg)} / ${fmt(r.R)} MPa`;

  drawMohr(sx, sy, txy, r, th);
  drawOriginalElement(sx, sy, txy);
  drawRotatedElement(r, th);
}

function drawMohr(sx, sy, txy, r, th) {
  const svg = $("mohr");
  const W = 460;
  const H = 430;
  const padL = 48;
  const padR = 24;
  const padT = 26;
  const padB = 36;

  const maxAbsX = Math.max(Math.abs(r.s1), Math.abs(r.s2), Math.abs(sx), Math.abs(sy), 10);
  const maxAbsY = Math.max(r.R, Math.abs(txy), 10);
  const spanX = Math.max(maxAbsX * 1.25, r.R * 1.35 + Math.abs(r.avg));
  const spanY = Math.max(maxAbsY * 1.35, 10);

  // Use equal scale on both axes so Mohr's circle is a true circle
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const sc = Math.min(plotW / (2 * spanX), plotH / (2 * spanY));

  const cxPlot = padL + plotW / 2;
  const cyPlot = padT + plotH / 2;

  // Center the view around (avg, 0) if the circle is far from origin, while keeping origin visible when close
  const viewCenterX = Math.abs(r.avg) > r.R * 2.2 ? r.avg : 0;
  const X = (s) => cxPlot + (s - viewCenterX) * sc;
  const Y = (t) => cyPlot - t * sc;

  mohrState = { sx, sy, txy, r, th, X, Y, sc, viewCenterX, cxPlot, cyPlot };

  const minS = viewCenterX - plotW / (2 * sc);
  const maxS = viewCenterX + plotW / (2 * sc);
  const minT = -plotH / (2 * sc);
  const maxT = plotH / (2 * sc);
  const step = niceStep(Math.max(maxS - minS, maxT - minT), 6);

  let out = `<rect width="${W}" height="${H}" fill="#ffffff"/>`;

  // Grid lines & numeric ticks
  const startS = Math.ceil(minS / step) * step;
  for (let v = startS; v <= maxS; v += step) {
    const x = X(v);
    out += `<line x1="${x}" y1="${padT}" x2="${x}" y2="${H - padB}" stroke="#f1f5f9" stroke-width="1"/>`;
    if (Math.abs(v) > 1e-9 || viewCenterX !== 0) {
      out += `<text x="${x}" y="${H - padB + 16}" text-anchor="middle" font-size="10" font-family="JetBrains Mono, monospace" fill="#94a3b8">${fmt(v, 0)}</text>`;
    }
  }

  const startT = Math.ceil(minT / step) * step;
  for (let v = startT; v <= maxT; v += step) {
    const y = Y(v);
    out += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#f1f5f9" stroke-width="1"/>`;
    if (Math.abs(v) > 1e-9) {
      out += `<text x="${padL - 8}" y="${y + 3}" text-anchor="end" font-size="10" font-family="JetBrains Mono, monospace" fill="#94a3b8">${fmt(v, 0)}</text>`;
    }
  }

  // Main axes
  const axisY = Y(0);
  const axisX = X(0);
  out += `<line x1="${padL}" y1="${axisY}" x2="${W - padR}" y2="${axisY}" stroke="#94a3b8" stroke-width="1.3"/>`;
  if (axisX >= padL && axisX <= W - padR) {
    out += `<line x1="${axisX}" y1="${padT}" x2="${axisX}" y2="${H - padB}" stroke="#94a3b8" stroke-width="1.3"/>`;
  }

  // Axis labels
  out += `<text x="${W - padR}" y="${axisY - 7}" text-anchor="end" font-size="11" font-weight="600" fill="#475569">σ (MPa)</text>`;
  if (axisX >= padL && axisX <= W - padR) {
    out += `<text x="${axisX + 7}" y="${padT + 12}" font-size="11" font-weight="600" fill="#475569">τ (MPa)</text>`;
  }

  const cx = X(r.avg);
  const cy = Y(0);
  const rr = Math.max(r.R * sc, 0);

  // Mohr's circle
  if (rr > 0.5) {
    out += `<circle cx="${cx}" cy="${cy}" r="${rr}" fill="#eff6ff" fill-opacity="0.55" stroke="#2563eb" stroke-width="2.2"/>`;
  }

  // Reference diameter A(sx, txy) -- B(sy, -txy)
  out += `<line x1="${X(sx)}" y1="${Y(txy)}" x2="${X(sy)}" y2="${Y(-txy)}" stroke="#94a3b8" stroke-width="1.3" stroke-dasharray="4 4"/>`;

  // Selected plane radius C -> P(sn, tn)
  const px = X(r.sn);
  const py = Y(r.tn);
  out += `<line x1="${cx}" y1="${cy}" x2="${px}" y2="${py}" stroke="#d97706" stroke-width="2"/>`;

  // 2*theta arc from CA to CP
  if (rr > 20 && Math.abs(th % 180) > 0.5) {
    const arcR = Math.min(34, rr * 0.42);
    const phiA = Math.atan2(txy, sx - r.avg);
    const phiP = Math.atan2(r.tn, r.sn - r.avg);
    const ax1 = cx + arcR * Math.cos(phiA);
    const ay1 = cy - arcR * Math.sin(phiA);
    const ax2 = cx + arcR * Math.cos(phiP);
    const ay2 = cy - arcR * Math.sin(phiP);
    // In (sigma, +tau up), positive theta rotates CW by 2*theta
    let dPhi = phiA - phiP;
    while (dPhi > Math.PI) dPhi -= 2 * Math.PI;
    while (dPhi < -Math.PI) dPhi += 2 * Math.PI;
    const sweep = dPhi >= 0 ? 1 : 0;
    const largeArc = Math.abs(dPhi) > Math.PI ? 1 : 0;
    out += `<path d="M ${ax1} ${ay1} A ${arcR} ${arcR} 0 ${largeArc} ${sweep} ${ax2} ${ay2}" fill="none" stroke="#d97706" stroke-width="1.6"/>`;
    const midPhi = phiA - dPhi / 2;
    const lx = cx + (arcR + 13) * Math.cos(midPhi);
    const ly = cy - (arcR + 13) * Math.sin(midPhi);
    out += `<text x="${lx}" y="${ly + 3}" text-anchor="middle" font-size="10" font-weight="600" fill="#b45309">2θ</text>`;
  }

  // Principal & max shear markers
  const pts = [
    { id: "s1", x: X(r.s1), y: cy, color: "#2563eb", r: 4, label: `σ₁ = ${fmt(r.s1)} MPa` },
    { id: "s2", x: X(r.s2), y: cy, color: "#2563eb", r: 4, label: `σ₂ = ${fmt(r.s2)} MPa` },
    { id: "C", x: cx, y: cy, color: "#0f172a", r: 3.5, label: `Center C (${fmt(r.avg)}, 0)` },
    { id: "A", x: X(sx), y: Y(txy), color: "#0d9488", r: 5.5, label: `A (σx=${fmt(sx)}, τxy=${fmt(txy)})` },
    { id: "B", x: X(sy), y: Y(-txy), color: "#64748b", r: 4, label: `B (σy=${fmt(sy)}, -τxy=${fmt(-txy)})` },
    { id: "P", x: px, y: py, color: "#d97706", r: 6.5, label: `Plane P (σn=${fmt(r.sn)}, τnt=${fmt(r.tn)})` },
  ];

  // Static labels with smart offset away from center
  if (rr > 5) {
    out += `<text x="${X(r.s1) + 6}" y="${cy + 15}" font-size="10" font-weight="600" fill="#2563eb">σ₁</text>`;
    out += `<text x="${X(r.s2) - 14}" y="${cy + 15}" font-size="10" font-weight="600" fill="#2563eb">σ₂</text>`;
  }
  out += `<text x="${cx}" y="${cy + 16}" text-anchor="middle" font-size="10" font-weight="600" fill="#475569">C</text>`;

  const labelOffset = (x, y) => {
    const dx = x >= cx ? 9 : -9;
    const dy = y <= cy ? -9 : 14;
    const anchor = x >= cx ? "start" : "end";
    return { x: x + dx, y: y + dy, anchor };
  };

  const posA = labelOffset(X(sx), Y(txy));
  out += `<text x="${posA.x}" y="${posA.y}" text-anchor="${posA.anchor}" font-size="11" font-weight="600" fill="#0d9488">A</text>`;

  const posP = labelOffset(px, py);
  // Avoid overlapping A label if P is very close to A
  const tooClose = Math.hypot(px - X(sx), py - Y(txy)) < 18;
  if (!tooClose) {
    out += `<text x="${posP.x}" y="${posP.y}" text-anchor="${posP.anchor}" font-size="11" font-weight="700" fill="#b45309">P</text>`;
  }

  // Draw interactive points on top
  pts.forEach((p) => {
    const extra = p.id === "P" ? ' class="mohr-handle" style="cursor:grab"' : "";
    out += `<circle cx="${p.x}" cy="${p.y}" r="${p.r}" fill="${p.color}" stroke="#ffffff" stroke-width="1.5" data-tip="${p.label}"${extra}/>`;
  });

  svg.innerHTML = out;
}

function elementArrowDefs(suffix) {
  return `
    <defs>
      <marker id="arr-blue-${suffix}" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6 Z" fill="#2563eb"/></marker>
      <marker id="arr-red-${suffix}" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6 Z" fill="#dc2626"/></marker>
      <marker id="arr-teal-${suffix}" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6 Z" fill="#0d9488"/></marker>
    </defs>`;
}

function buildBoxStresses(sn, st, tn, suffix, half = 38) {
  const normalArrow = (xFace, yFace, nx, ny, val) => {
    if (Math.abs(val) < 1e-6) return "";
    const tension = val > 0;
    const color = tension ? "#2563eb" : "#dc2626";
    const marker = tension ? `url(#arr-blue-${suffix})` : `url(#arr-red-${suffix})`;
    const len = 26;
    const gap = 4;
    if (tension) {
      return `<line x1="${xFace + nx * gap}" y1="${yFace + ny * gap}" x2="${xFace + nx * (gap + len)}" y2="${yFace + ny * (gap + len)}" stroke="${color}" stroke-width="2" marker-end="${marker}"/>`;
    }
    return `<line x1="${xFace + nx * (gap + len)}" y1="${yFace + ny * (gap + len)}" x2="${xFace + nx * gap}" y2="${yFace + ny * gap}" stroke="${color}" stroke-width="2" marker-end="${marker}"/>`;
  };

  const shearArrow = (x1, y1, x2, y2, val) => {
    if (Math.abs(val) < 1e-6) return "";
    const sx1 = val > 0 ? x1 : x2;
    const sy1 = val > 0 ? y1 : y2;
    const sx2 = val > 0 ? x2 : x1;
    const sy2 = val > 0 ? y2 : y1;
    return `<line x1="${sx1}" y1="${sy1}" x2="${sx2}" y2="${sy2}" stroke="#0d9488" stroke-width="1.8" marker-end="url(#arr-teal-${suffix})"/>`;
  };

  let g = `<rect x="${-half}" y="${-half}" width="${half * 2}" height="${half * 2}" fill="#f8fafc" stroke="#334155" stroke-width="1.6"/>`;
  g += normalArrow(half, 0, 1, 0, sn);
  g += normalArrow(-half, 0, -1, 0, sn);
  g += normalArrow(0, -half, 0, -1, st);
  g += normalArrow(0, half, 0, 1, st);

  const off = half + 7;
  const span = 22;
  g += shearArrow(off, span, off, -span, tn);
  g += shearArrow(-off, -span, -off, span, tn);
  g += shearArrow(-span, -off, span, -off, tn);
  g += shearArrow(span, off, -span, off, tn);
  return g;
}

function drawOriginalElement(sx, sy, txy) {
  const svg = $("element-orig");
  const W = 300;
  const H = 225;
  const cx = 145;
  const cy = 112;
  const half = 38;

  let out = elementArrowDefs("orig");
  out += `<rect width="${W}" height="${H}" fill="#ffffff"/>`;
  out += `<g transform="translate(${cx} ${cy})">${buildBoxStresses(sx, sy, txy, "orig", half)}</g>`;
  out += `<text x="${cx + half + 36}" y="${cy + 4}" font-size="11" font-family="JetBrains Mono, monospace" fill="${sx < 0 ? "#dc2626" : "#2563eb"}">σx ${fmt(sx, 1)}</text>`;
  out += `<text x="${cx}" y="${cy - half - 35}" text-anchor="middle" font-size="11" font-family="JetBrains Mono, monospace" fill="${sy < 0 ? "#dc2626" : "#2563eb"}">σy ${fmt(sy, 1)}</text>`;
  if (Math.abs(txy) >= 1e-6) {
    out += `<text x="${cx + half + 14}" y="${cy - half - 8}" font-size="11" font-family="JetBrains Mono, monospace" fill="#0d9488">τxy ${fmt(txy, 1)}</text>`;
  }
  out += `<text x="${cx}" y="${H - 8}" text-anchor="middle" font-size="10" font-family="JetBrains Mono, monospace" fill="#64748b">Blue = tension · Red = compression · Teal = shear</text>`;
  svg.innerHTML = out;
}

function drawRotatedElement(r, th) {
  $("rot-angle-tag").textContent = `θ = ${fmt(th, 1)}°`;
  const svg = $("element-rot");
  const W = 300;
  const H = 225;
  const cx = 150;
  const cy = 108;
  const half = 38;
  const a = rad(th);

  let out = elementArrowDefs("rot");
  out += `<rect width="${W}" height="${H}" fill="#ffffff"/>`;

  // Reference +x axis and theta arc
  out += `<line x1="${cx}" y1="${cy}" x2="${cx + 78}" y2="${cy}" stroke="#cbd5e1" stroke-width="1.2" stroke-dasharray="3 3"/>`;
  out += `<line x1="${cx}" y1="${cy}" x2="${cx + 78 * Math.cos(a)}" y2="${cy - 78 * Math.sin(a)}" stroke="#d97706" stroke-width="1.3" stroke-dasharray="3 3"/>`;

  if (Math.abs(th % 360) > 0.5) {
    const ar = 58;
    const xEnd = cx + ar * Math.cos(a);
    const yEnd = cy - ar * Math.sin(a);
    const sweep = th >= 0 ? 0 : 1;
    const large = Math.abs(th % 360) > 180 ? 1 : 0;
    out += `<path d="M ${cx + ar} ${cy} A ${ar} ${ar} 0 ${large} ${sweep} ${xEnd} ${yEnd}" fill="none" stroke="#d97706" stroke-width="1.8"/>`;
  }

  out += `<g transform="translate(${cx} ${cy}) rotate(${-th})">${buildBoxStresses(r.sn, r.st, r.tn, "rot", half)}</g>`;
  out += `<text x="${cx}" y="${H - 8}" text-anchor="middle" font-size="11" font-family="JetBrains Mono, monospace" fill="#334155">σn=${fmt(r.sn, 1)} · σt=${fmt(r.st, 1)} · τnt=${fmt(r.tn, 1)} MPa</text>`;
  svg.innerHTML = out;
}

/* ==================== MOHR'S CIRCLE POINTER INTERACTION ==================== */

function initMohrInteraction() {
  const svg = $("mohr");
  const tooltip = $("mohr-tooltip");
  let dragging = false;

  const updateAngleFromPointer = (evt) => {
    if (!mohrState || mohrState.r.R < 1e-6) return;
    const rect = svg.getBoundingClientRect();
    const svgX = ((evt.clientX - rect.left) / rect.width) * 460;
    const svgY = ((evt.clientY - rect.top) / rect.height) * 430;

    const sigma = mohrState.viewCenterX + (svgX - mohrState.cxPlot) / mohrState.sc;
    const tau = -(svgY - mohrState.cyPlot) / mohrState.sc;

    const phiA = Math.atan2(mohrState.txy, mohrState.sx - mohrState.r.avg);
    const phiP = Math.atan2(tau, sigma - mohrState.r.avg);
    let newTheta = deg((phiA - phiP) / 2);

    // Keep theta continuous in [-180, 180] closest to current angle
    const cur = num("theta");
    while (newTheta - cur > 90) newTheta -= 180;
    while (newTheta - cur < -90) newTheta += 180;
    if (newTheta > 180) newTheta -= 360;
    if (newTheta < -180) newTheta += 360;

    $("theta").value = newTheta.toFixed(1);
    updateStress();
  };

  svg.addEventListener("pointerdown", (evt) => {
    if (!mohrState) return;
    dragging = true;
    svg.setPointerCapture(evt.pointerId);
    updateAngleFromPointer(evt);
  });

  svg.addEventListener("pointermove", (evt) => {
    if (dragging) {
      updateAngleFromPointer(evt);
      tooltip.classList.add("hidden");
      return;
    }
    const target = evt.target;
    if (target && target.dataset && target.dataset.tip) {
      const wrapRect = $("mohr-wrap").getBoundingClientRect();
      tooltip.textContent = target.dataset.tip;
      tooltip.style.left = `${evt.clientX - wrapRect.left}px`;
      tooltip.style.top = `${evt.clientY - wrapRect.top}px`;
      tooltip.classList.remove("hidden");
    } else {
      tooltip.classList.add("hidden");
    }
  });

  const stopDrag = () => {
    dragging = false;
  };
  svg.addEventListener("pointerup", stopDrag);
  svg.addEventListener("pointercancel", stopDrag);
  svg.addEventListener("pointerleave", () => {
    dragging = false;
    tooltip.classList.add("hidden");
  });
}

/* ==================== STRAIN ROSETTE VIEW ==================== */

function updateRosette() {
  const type = $("rosette-type").value;
  const A = num("ea");
  const B = num("eb");
  const C = num("ec");
  const E = num("young");
  const nu = num("poisson");
  const errEl = $("rosette-error");

  if (![A, B, C, E, nu].every(Number.isFinite) || E <= 0 || nu <= -1 || nu >= 0.5) {
    errEl.textContent = "Check inputs: E must be > 0 GPa and Poisson’s ratio ν must be in (-1, 0.5).";
    errEl.classList.remove("hidden");
    return;
  }
  errEl.classList.add("hidden");

  const res = calcRosette(type, A, B, C, E, nu);

  $("ex").textContent = `${fmt(res.ex)} µε`;
  $("ey").textContent = `${fmt(res.ey)} µε`;
  $("gxy").textContent = `${fmt(res.gamma)} µε`;
  $("ep1").textContent = `${fmt(res.ep1)} µε`;
  $("ep2").textContent = `${fmt(res.ep2)} µε`;
  $("gmax").textContent = `${fmt(res.gmax)} µε`;
  $("epangle").textContent = `${fmt(res.thetaP)}° / ${fmt(res.thetaP + 90)}°`;

  $("rsx").textContent = fmt(res.sx);
  $("rsy").textContent = fmt(res.sy);
  $("rtxy").textContent = fmt(res.txy);
  $("rp1").textContent = fmt(res.s1);
  $("rp2").textContent = fmt(res.s2);

  const steps =
    type === "rect"
      ? [
          { title: "1. In-plane normal strains", code: `εx = εA = ${fmt(A)} µε,  εy = εC = ${fmt(C)} µε` },
          { title: "2. Engineering shear strain", code: `γxy = 2εB − εA − εC = ${fmt(res.gamma)} µε` },
        ]
      : [
          { title: "1. In-plane normal strains", code: `εx = εA = ${fmt(A)} µε,  εy = [2(εB+εC)−εA]/3 = ${fmt(res.ey)} µε` },
          { title: "2. Engineering shear strain", code: `γxy = 2(εB − εC)/√3 = ${fmt(res.gamma)} µε` },
        ];

  steps.push(
    { title: "3. Principal strains & γmax", code: `ε1 = ${fmt(res.ep1)} µε,  ε2 = ${fmt(res.ep2)} µε,  γmax = ${fmt(res.gmax)} µε` },
    { title: "4. Principal directions (θp1, θp2)", code: `tan(2θp1) = γxy / (εx − εy) → θp1 = ${fmt(res.thetaP)}°,  θp2 = θp1 + 90° = ${fmt(res.thetaP + 90)}°` },
    { title: "5. Plane-stress Hooke’s law", code: `σx = ${fmt(res.sx)} MPa,  σy = ${fmt(res.sy)} MPa,  τxy = ${fmt(res.txy)} MPa` }
  );

  $("rosette-steps").innerHTML = steps
    .map((s) => `<div class="step-box"><strong>${s.title}</strong><code>${s.code}</code></div>`)
    .join("");

  drawRosette(type, [A, B, C]);
  drawStrainMohr(res);
}

function drawRosette(type, readings) {
  const angles = type === "rect" ? [0, 45, 90] : [0, 60, 120];
  $("angle-b").textContent = `${angles[1]}°`;
  $("angle-c").textContent = `${angles[2]}°`;

  const svg = $("rosette-svg");
  const cx = 105;
  const cy = 175;
  const len = 112;
  const colors = ["#2563eb", "#0d9488", "#d97706"];

  let out = `<rect width="340" height="225" fill="#ffffff"/>`;
  out += `<line x1="${cx - 25}" y1="${cy}" x2="${cx + 170}" y2="${cy}" stroke="#e2e8f0" stroke-dasharray="3 3"/>`;
  out += `<line x1="${cx}" y1="${cy + 25}" x2="${cx}" y2="${cy - 145}" stroke="#e2e8f0" stroke-dasharray="3 3"/>`;

  angles.forEach((degVal, i) => {
    const a = rad(degVal);
    const x2 = cx + len * Math.cos(a);
    const y2 = cy - len * Math.sin(a);
    const lx = cx + (len + 18) * Math.cos(a);
    const ly = cy - (len + 18) * Math.sin(a);

    out += `<line x1="${cx}" y1="${cy}" x2="${x2}" y2="${y2}" stroke="${colors[i]}" stroke-width="4.5" stroke-linecap="round"/>`;
    out += `<text x="${lx}" y="${ly + 4}" text-anchor="${degVal === 90 ? "middle" : "start"}" font-size="11" font-weight="700" fill="${colors[i]}">${["A", "B", "C"][i]} (${degVal}°): ${fmt(readings[i], 0)} µε</text>`;
  });

  out += `<circle cx="${cx}" cy="${cy}" r="5" fill="#0f172a"/>`;
  svg.innerHTML = out;
}

function drawStrainMohr(res) {
  const svg = $("strain-mohr");
  const W = 340;
  const H = 225;
  const pad = 34;

  const maxAbs = Math.max(Math.abs(res.ep1), Math.abs(res.ep2), res.R, 20);
  const span = maxAbs * 1.3;
  const sc = Math.min((W - 2 * pad) / (2 * span), (H - 2 * pad) / (2 * span));
  const viewCenter = Math.abs(res.avg) > res.R * 2 ? res.avg : 0;

  const X = (e) => W / 2 + (e - viewCenter) * sc;
  const Y = (gHalf) => H / 2 - gHalf * sc;

  const cx = X(res.avg);
  const cy = Y(0);
  const rr = res.R * sc;

  let out = `<rect width="${W}" height="${H}" fill="#ffffff"/>`;
  out += `<line x1="20" y1="${cy}" x2="${W - 20}" y2="${cy}" stroke="#cbd5e1" stroke-width="1.2"/>`;
  if (X(0) > 20 && X(0) < W - 20) {
    out += `<line x1="${X(0)}" y1="16" x2="${X(0)}" y2="${H - 16}" stroke="#cbd5e1" stroke-width="1.2"/>`;
  }

  if (rr > 0.5) {
    out += `<circle cx="${cx}" cy="${cy}" r="${rr}" fill="#ecfdf5" fill-opacity="0.65" stroke="#0d9488" stroke-width="2"/>`;
  }

  const ax = X(res.ex);
  const ay = Y(res.gamma / 2);
  const bx = X(res.ey);
  const by = Y(-res.gamma / 2);

  out += `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="#94a3b8" stroke-dasharray="4 4"/>`;
  out += `<circle cx="${ax}" cy="${ay}" r="4.5" fill="#2563eb"/>`;
  out += `<circle cx="${X(res.ep1)}" cy="${cy}" r="3.5" fill="#0d9488"/>`;
  out += `<circle cx="${X(res.ep2)}" cy="${cy}" r="3.5" fill="#0d9488"/>`;

  out += `<text x="${W - 18}" y="${cy - 6}" text-anchor="end" font-size="10" fill="#64748b">ε (µε)</text>`;
  out += `<text x="${X(res.ep1) + 5}" y="${cy + 14}" font-size="10" font-weight="600" fill="#0d9488">ε₁</text>`;
  out += `<text x="${X(res.ep2) - 14}" y="${cy + 14}" font-size="10" font-weight="600" fill="#0d9488">ε₂</text>`;
  out += `<text x="${ax + 7}" y="${ay - 6}" font-size="10" font-weight="600" fill="#2563eb">(εx, γxy/2)</text>`;

  svg.innerHTML = out;
}

/* ==================== VALIDATION VIEW ==================== */

const VALIDATION_CASES = [
  {
    name: "2D Stress · General biaxial",
    kind: "stress",
    input: [80, 20, 30, 25],
    inputLabel: "σx=80, σy=20, τxy=30 MPa, θ=25°",
    expected: { s1: 92.4264, s2: 7.5736, sn: 92.265, tn: -3.6977 },
  },
  {
    name: "2D Stress · Pure normal difference",
    kind: "stress",
    input: [50, -10, 0, 45],
    inputLabel: "σx=50, σy=-10, τxy=0 MPa, θ=45°",
    expected: { s1: 50, s2: -10, sn: 20, tn: -30 },
  },
  {
    name: "Rosette · Rectangular (0/45/90)",
    kind: "rect",
    input: [400, 250, -100, 200, 0.3],
    inputLabel: "ε=(400, 250, -100) µε, E=200 GPa, ν=0.3",
    expected: { ex: 400, ey: -100, gamma: 200, ep1: 419.2582, sx: 81.3187, sy: 4.3956, txy: 15.3846 },
  },
  {
    name: "Rosette · Delta (0/60/120)",
    kind: "delta",
    input: [300, 100, -100, 200, 0.3],
    inputLabel: "ε=(300, 100, -100) µε, E=200 GPa, ν=0.3",
    expected: { ex: 300, ey: -100, gamma: 400 / Math.sqrt(3), ep1: 330.9401, sx: 59.3407, sy: -2.1978, txy: 17.7646 },
  },
];

function runTests() {
  const tol = 0.01;
  const tbody = $("test-tbody");
  tbody.innerHTML = VALIDATION_CASES.map((c, idx) => {
    const got = c.kind === "stress" ? calcStress(...c.input) : calcRosette(c.kind, ...c.input);
    const checks = Object.entries(c.expected).map(([k, exp]) => {
      const val = got[k];
      const pass = Math.abs(val - exp) <= tol;
      return `<div>${k}: <b>${fmt(exp, 3)}</b> vs ${fmt(val, 3)} ${pass ? "✓" : "✕"}</div>`;
    });
    const allPass = Object.entries(c.expected).every(([k, exp]) => Math.abs(got[k] - exp) <= tol);

    return `
      <tr>
        <td><strong>${c.name}</strong></td>
        <td class="val-mono">${c.inputLabel}</td>
        <td class="val-mono"><div class="val-compare">${checks.join("")}</div></td>
        <td><span class="status-pill ${allPass ? "pass" : "fail"}">${allPass ? "PASS" : "FAIL"}</span></td>
        <td><button class="btn-chip load-case-btn" type="button" data-idx="${idx}">Load</button></td>
      </tr>`;
  }).join("");

  document.querySelectorAll(".load-case-btn").forEach((btn) => {
    btn.addEventListener("click", () => loadValidationCase(Number(btn.dataset.idx)));
  });
}

function loadValidationCase(idx) {
  const c = VALIDATION_CASES[idx];
  if (c.kind === "stress") {
    const [sx, sy, txy, th] = c.input;
    $("sx").value = sx;
    $("sy").value = sy;
    $("txy").value = txy;
    $("theta").value = th;
    updateStress();
    switchView("stress");
  } else {
    const [A, B, C, E, nu] = c.input;
    $("rosette-type").value = c.kind;
    $("ea").value = A;
    $("eb").value = B;
    $("ec").value = C;
    $("young").value = E;
    $("poisson").value = nu;
    updateRosette();
    switchView("rosette");
  }
}

/* ==================== NAVIGATION & EVENT BINDINGS ==================== */

function switchView(viewName) {
  document.querySelectorAll(".nav-tab").forEach((tab) => {
    const active = tab.dataset.view === viewName;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", String(active));
  });
  document.querySelectorAll(".view").forEach((v) => v.classList.add("hidden"));
  $(`${viewName}-view`).classList.remove("hidden");

  const units = {
    stress: "MPa · deg",
    rosette: "µε · GPa · MPa",
    validation: "tol ±0.01",
  };
  $("active-units").textContent = units[viewName] || "SI";
}

document.querySelectorAll(".nav-tab").forEach((tab) => {
  tab.addEventListener("click", () => switchView(tab.dataset.view));
});

["sx", "sy", "txy", "theta"].forEach((id) => $(id).addEventListener("input", updateStress));
$("theta-range").addEventListener("input", (e) => {
  $("theta").value = e.target.value;
  updateStress();
});

$("stress-reset").addEventListener("click", () => {
  $("sx").value = 80;
  $("sy").value = 20;
  $("txy").value = 30;
  $("theta").value = 25;
  updateStress();
});

$("principal-angle").addEventListener("click", () => {
  $("theta").value = fmt(calcStress(num("sx"), num("sy"), num("txy"), 0).thetaP, 2);
  updateStress();
});

$("max-shear-angle").addEventListener("click", () => {
  $("theta").value = fmt(calcStress(num("sx"), num("sy"), num("txy"), 0).thetaP + 45, 2);
  updateStress();
});

["ea", "eb", "ec", "young", "poisson", "rosette-type"].forEach((id) => {
  $(id).addEventListener("input", updateRosette);
});

$("rosette-reset").addEventListener("click", () => {
  $("rosette-type").value = "rect";
  $("ea").value = 400;
  $("eb").value = 250;
  $("ec").value = -100;
  $("young").value = 200;
  $("poisson").value = 0.3;
  updateRosette();
});

$("run-tests").addEventListener("click", runTests);

initMohrInteraction();
updateStress();
updateRosette();
runTests();
