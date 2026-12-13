const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d", { alpha: false });
const status = document.querySelector("#status");
const play = document.querySelector("#play");
const nightButton = document.querySelector("#night");
const viewSelect = document.querySelector("#view");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const officePoint = [-23.6115854, -46.6969299];
const presets = {
  office: [0, 0, 850, -0.72],
  berrini: [650, 100, 1250, -0.48],
  river: [-520, 60, 1500, -0.95],
  bridge: [-450, -280, 1800, -0.45],
};
let scene;
let target = [...presets.office];
let yaw = -0.72;
let pitch = 0.55;
let paused = reduceMotion;
let night = false;
const pointers = new Map();
let pinchDistance = null;
let last = 0;
let frameId = 0;

const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const project = (x, z, elevation, scale, cx, cy) => {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const horizontal = (x - target[0]) * c - (z - target[1]) * s;
  const depth = (x - target[0]) * s + (z - target[1]) * c;
  return [cx + horizontal * scale, cy + (depth * Math.sin(pitch) - elevation * Math.cos(pitch)) * scale];
};

function resize() {
  const ratio = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(innerWidth * ratio);
  canvas.height = Math.round(innerHeight * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}

function polygon(points, fill, stroke = null, lineWidth = 1) {
  if (points.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.lineWidth = lineWidth;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

function path(points, color, width, scale, cx, cy) {
  if (points.length < 2) return;
  ctx.beginPath();
  const first = project(points[0][0], points[0][1], 0, scale, cx, cy);
  ctx.moveTo(...first);
  for (let i = 1; i < points.length; i++) ctx.lineTo(...project(points[i][0], points[i][1], 0, scale, cx, cy));
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke();
}

function draw(now = 0) {
  const width = innerWidth, height = innerHeight;
  const scale = Math.min(width / 4800, height / 3900) * (1380 / target[2]);
  const cx = width * 0.53;
  const cy = height * 0.56;
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  if (night) {
    sky.addColorStop(0, "#111c31"); sky.addColorStop(.54, "#4c536a"); sky.addColorStop(1, "#ae7656");
  } else {
    sky.addColorStop(0, "#315471"); sky.addColorStop(.53, "#8fa3a8"); sky.addColorStop(1, "#d49b69");
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  // City ground plane and the mapped patches of vegetation.
  const ground = [project(-2500, -2200, -1, scale, cx, cy), project(2500, -2200, -1, scale, cx, cy), project(2500, 2200, -1, scale, cx, cy), project(-2500, 2200, -1, scale, cx, cy)];
  polygon(ground, night ? "#293a3a" : "#596b5e");
  for (const area of scene.green) polygon(area.map(([x, z]) => project(x, z, 0, scale, cx, cy)), night ? "#314d49" : "#52705b", night ? "#4c665b" : "#89937c", .5);
  for (const area of scene.water) polygon(area.map(([x, z]) => project(x, z, 0, scale, cx, cy)), night ? "#344e62" : "#759ba3");

  // Road classes retain the hierarchy visible in the OSM extract.
  for (const [kind, points] of scene.roads) {
    const major = ["motorway", "trunk", "primary"].includes(kind);
    const secondary = ["secondary", "tertiary"].includes(kind);
    path(points, night ? (major ? "#b27b5d" : "#495a63") : (major ? "#e5bd8f" : "#87928c"), major ? 4.1 : secondary ? 2.2 : 1.15, scale, cx, cy);
  }

  const buildings = scene.buildings.map((building) => {
    const average = building.p.reduce((sum, point) => sum + (point[0] * Math.sin(yaw) + point[1] * Math.cos(yaw)), 0) / building.p.length;
    return { ...building, depth: average };
  }).sort((a, b) => a.depth - b.depth);
  const camera = [Math.sin(yaw), Math.cos(yaw)];
  let office = null;
  for (const building of buildings) {
    const pts = building.p;
    if (pts.length < 3) continue;
    const roof = pts.map(([x, z]) => project(x, z, building.h, scale, cx, cy));
    const base = pts.map(([x, z]) => project(x, z, 0, scale, cx, cy));
    const isOffice = building.name === "Tower Bridge Corporate";
    if (isOffice) office = { roof, building };
    // Only the two camera-facing edges receive walls, which keeps dense blocks legible.
    let signed = 0;
    for (let i = 0; i < pts.length; i++) signed += pts[i][0] * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * pts[i][1];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const outward = signed >= 0 ? [dz, -dx] : [-dz, dx];
      if (outward[0] * camera[0] + outward[1] * camera[1] < 0) continue;
      const face = [base[i], base[(i + 1) % pts.length], roof[(i + 1) % pts.length], roof[i]];
      const shade = clamp(.5 + (outward[0] * camera[0] + outward[1] * camera[1]) / Math.hypot(dx, dz) * .28, .25, .8);
      const tint = isOffice ? (night ? [57, 137, 180] : [55, 142, 180]) : (night ? [45, 57, 72] : [105, 116, 117]);
      const glow = night && !isOffice && building.h > 24;
      const color = glow ? `rgb(${Math.round(tint[0] + 38)} ${Math.round(tint[1] + 23)} ${Math.round(tint[2] + 6)})` : `rgb(${Math.round(tint[0] * shade)} ${Math.round(tint[1] * shade)} ${Math.round(tint[2] * shade)})`;
      polygon(face, color, isOffice ? "#7bd2ff88" : null, isOffice ? .65 : 0);
    }
    const roofColor = isOffice ? (night ? "#67bce2" : "#8ed7ee") : night ? "#6a7781" : "#b4b2a4";
    polygon(roof, roofColor, isOffice ? "#c1f0ff" : "#ffffff20", isOffice ? .9 : .35);
  }
  if (office) {
    const p = office.building.p.reduce((out, point) => [out[0] + point[0] / office.building.p.length, out[1] + point[1] / office.building.p.length], [0, 0]);
    const [px, py] = project(p[0], p[1], office.building.h + 20, scale, cx, cy);
    const pulse = .5 + .5 * Math.sin(now * .002);
    ctx.beginPath(); ctx.arc(px, py, 5 + pulse * 4, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(120,210,255,${.35 + pulse * .35})`; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.beginPath(); ctx.arc(px, py, 2.5, 0, Math.PI * 2); ctx.fillStyle = "#eafaff"; ctx.fill();
  }
  const vignette = ctx.createRadialGradient(cx, cy, height * .14, cx, cy, Math.max(width, height) * .75);
  vignette.addColorStop(0, "transparent"); vignette.addColorStop(1, "#06101b77");
  ctx.fillStyle = vignette; ctx.fillRect(0, 0, width, height);
}

function animate(now) {
  const dt = last ? Math.min((now - last) / 1000, .05) : 0;
  last = now;
  if (!paused) yaw += dt * .035;
  draw(now);
  frameId = requestAnimationFrame(animate);
}

function setPaused(value) {
  paused = value;
  play.textContent = paused ? "Reproduzir" : "Pausar";
}

viewSelect.addEventListener("change", () => {
  target = [...presets[viewSelect.value]];
  yaw = target[3];
});
play.addEventListener("click", () => setPaused(!paused));
nightButton.addEventListener("click", () => {
  night = !night;
  nightButton.textContent = night ? "Ver dia" : "Ver noite";
  nightButton.setAttribute("aria-pressed", String(night));
});
window.addEventListener("keydown", (event) => {
  if (event.code === "Space" && !event.target.matches("button,select,input")) {
    event.preventDefault(); setPaused(!paused);
  }
});
canvas.addEventListener("pointerdown", (event) => {
  canvas.setPointerCapture(event.pointerId);
  pointers.set(event.pointerId, [event.clientX, event.clientY]);
  if (pointers.size === 2) {
    const [[ax, ay], [bx, by]] = [...pointers.values()];
    pinchDistance = Math.hypot(ax - bx, ay - by);
  }
  setPaused(true);
});
canvas.addEventListener("pointermove", (event) => {
  const previous = pointers.get(event.pointerId);
  if (!previous) return;
  pointers.set(event.pointerId, [event.clientX, event.clientY]);
  if (pointers.size === 1) {
    yaw -= (event.clientX - previous[0]) * .004;
    pitch = clamp(pitch + (event.clientY - previous[1]) * .003, .18, 1.05);
  } else if (pointers.size === 2) {
    const [[ax, ay], [bx, by]] = [...pointers.values()];
    const distance = Math.hypot(ax - bx, ay - by);
    if (pinchDistance && distance) target[2] = clamp(target[2] * pinchDistance / distance, 500, 4000);
    pinchDistance = distance;
  }
});
const releasePointer = (event) => {
  pointers.delete(event.pointerId);
  pinchDistance = null;
};
canvas.addEventListener("pointerup", releasePointer);
canvas.addEventListener("pointercancel", releasePointer);
canvas.addEventListener("wheel", (event) => {
  event.preventDefault();
  target[2] = clamp(target[2] * Math.exp(event.deltaY * .001), 500, 4000);
}, { passive: false });
window.addEventListener("resize", resize);

async function start() {
  try {
    const response = await fetch("scene.json");
    if (!response.ok) throw new Error("Não foi possível carregar o arquivo local da cidade.");
    scene = await response.json();
    resize();
    status.remove();
    setPaused(paused);
    frameId = requestAnimationFrame(animate);
  } catch (error) {
    status.textContent = `${error.message} Inicie um servidor local na pasta sao-paulo.`;
    cancelAnimationFrame(frameId);
  }
}

start();
