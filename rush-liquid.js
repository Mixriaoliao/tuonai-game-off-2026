'use strict';

// Interior of the bottle below the cap, measured against the transparent art.
const rushVesselOutline = [
  [.15, .407], [.85, .407], [.866, .432], [.92, .474], [.942, .511],
  [.942, .897], [.928, .936], [.896, .963], [.844, .973],
  [.156, .973], [.104, .963], [.072, .936], [.058, .897], [.058, .511],
  [.08, .474], [.134, .432]
];

function polygonArea(points) {
  if (points.length < 3) return 0;
  let sum = 0;
  let previous = points[points.length - 1];
  for (const point of points) {
    sum += previous[0] * point[1] - point[0] * previous[1];
    previous = point;
  }
  return Math.abs(sum) * .5;
}

function clipMilkVolume(points, nx, ny, level) {
  const section = [];
  let previous = points[points.length - 1];
  let before = nx * previous[0] + ny * previous[1] - level;
  for (const point of points) {
    const after = nx * point[0] + ny * point[1] - level;
    if ((before >= 0) !== (after >= 0)) {
      const t = before / (before - after);
      section.push([previous[0] + (point[0] - previous[0]) * t, previous[1] + (point[1] - previous[1]) * t]);
    }
    if (after >= 0) section.push(point);
    previous = point;
    before = after;
  }
  return polygonArea(section);
}

class RushMilkBottle {
  constructor(bottle, canvas) {
    this.bottle = bottle;
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.outline = rushVesselOutline.map(([x, y]) => [x * canvas.width, y * canvas.height]);
    this.area = polygonArea(this.outline);
    this.mask = new Path2D();
    this.mask.moveTo(...this.outline[0]);
    for (const point of this.outline.slice(1)) this.mask.lineTo(...point);
    this.mask.closePath();
    this.color = this.ctx.createLinearGradient(18, 0, canvas.width - 18, 0);
    this.color.addColorStop(0, '#d9a154');
    this.color.addColorStop(.12, '#efd098');
    this.color.addColorStop(.48, '#fff0cd');
    this.color.addColorStop(.77, '#fffae5');
    this.color.addColorStop(1, '#e9bc76');
  }

  update(now, round, pose, sips, reducedMotion) {
    if (this.round !== round) {
      this.round = round;
      this.lastTime = now;
      this.fill = .80;
      this.surfaceAngle = 0;
      this.surfaceVelocity = 0;
      this.ripple = 0;
      this.sips = 0;
    }

    const dt = Math.max(0, Math.min(.045, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.pose = pose;
    const targetFill = .08 + .72 * Math.exp(-sips / 79);
    const added = Math.max(0, sips - this.sips);
    this.sips = sips;

    if (reducedMotion) {
      this.surfaceAngle = this.surfaceVelocity = this.ripple = 0;
      this.fill = targetFill;
    } else {
      this.fill += (targetFill - this.fill) * (1 - Math.exp(-9 * dt));
      this.surfaceVelocity += Math.sign(pose.angle) * Math.min(.9, .44 * added);
      this.ripple = Math.min(5, this.ripple + added * 1.2) * Math.exp(-5.2 * dt);
      this.stepSurface(dt);
    }

    const { x, y, angle, scale } = this.pose;
    this.bottle.style.setProperty('--bottle-x', `${x.toFixed(3)}%`);
    this.bottle.style.setProperty('--bottle-y', `${y.toFixed(3)}%`);
    this.bottle.style.setProperty('--bottle-angle', `${angle.toFixed(4)}rad`);
    this.bottle.style.setProperty('--bottle-scale', scale.toFixed(4));
    this.paint(now, reducedMotion);
  }

  stepSurface(dt) {
    // Damped angular response to gravity in bottle coordinates.
    const steps = Math.max(1, Math.ceil(dt * 120));
    const step = dt / steps;
    for (let i = 0; i < steps; i++) {
      const force = 175 * (this.pose.angle - this.surfaceAngle) - 9 * this.surfaceVelocity;
      this.surfaceVelocity += force * step;
      this.surfaceAngle += this.surfaceVelocity * step;
      if (Math.abs(this.surfaceAngle) > 1.37) {
        this.surfaceAngle = Math.sign(this.surfaceAngle) * 1.37;
        this.surfaceVelocity *= -.19;
      }
    }
  }

  levelFor(nx, ny) {
    const projections = this.outline.map(([x, y]) => nx * x + ny * y);
    let low = Math.min(...projections);
    let high = Math.max(...projections);
    const wanted = this.fill * this.area;
    for (let i = 0; i < 14; i++) {
      const level = (low + high) * .5;
      if (clipMilkVolume(this.outline, nx, ny, level) > wanted) low = level;
      else high = level;
    }
    return (low + high) * .5;
  }

  paint(now, reducedMotion) {
    const ctx = this.ctx;
    const nx = Math.sin(this.surfaceAngle);
    const ny = Math.cos(this.surfaceAngle);
    const level = this.levelFor(nx, ny);
    const tangent = this.outline.map(([x, y]) => ny * x - nx * y);
    const start = Math.min(...tangent) - 8;
    const end = Math.max(...tangent) + 8;
    const wave = reducedMotion ? 0 : Math.min(9, this.ripple + Math.abs(this.surfaceVelocity) * .62);
    const deep = Math.hypot(this.canvas.width, this.canvas.height);
    const surface = [];
    for (let i = 0; i <= 28; i++) {
      const t = start + (end - start) * i / 28;
      const displacement = wave * Math.sin(t * .025 - now * .012);
      surface.push([nx * (level + displacement) + ny * t, ny * (level + displacement) - nx * t]);
    }
    const edge = new Path2D();
    edge.moveTo(...surface[0]);
    for (const point of surface.slice(1)) edge.lineTo(...point);
    const fluid = new Path2D(edge);
    const far = surface[surface.length - 1];
    fluid.lineTo(far[0] + nx * deep, far[1] + ny * deep);
    fluid.lineTo(surface[0][0] + nx * deep, surface[0][1] + ny * deep);
    fluid.closePath();

    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.save();
    ctx.clip(this.mask);
    ctx.globalAlpha = .89;
    ctx.fillStyle = this.color;
    ctx.fill(fluid);
    ctx.globalAlpha = .88;
    ctx.strokeStyle = '#fff5d6';
    ctx.lineWidth = 4.2;
    ctx.stroke(edge);
    ctx.globalAlpha = .42;
    ctx.fillStyle = '#c09054';
    for (let i = 2; i < surface.length; i += 2) {
      const [x, y] = surface[i];
      const diameter = 1 + (i * 7) % 5;
      ctx.beginPath();
      ctx.arc(x + nx * (5 + i % 3), y + ny * (5 + i % 3), diameter * .61, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
