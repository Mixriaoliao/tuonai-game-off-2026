'use strict';

// All positions use the 1000 × 450 coordinate system of the tabletop scene.
const rushBottleRest = { x: 50, y: 2, angle: 0, scale: 1 };
const rushBottleHeight = 450 * .94;
const rushBottleWidth = rushBottleHeight * 440 / 1024;
const rushBottlePivot = rushBottleHeight * .006;
const rushNipple = { x: .5, y: .015 };
const rushMouth = { x: -44, y: -260 };
const rushBodyHeight = 369;
const rushBodyWidth = rushBodyHeight * 512 / 645;

const rushSprites = {
  open: [0, 256, 320, 256],
  closed: [320, 256, 320, 256],
};
const rushArms = [
  { shoulder: { x: -91, y: -193 }, palm: { x: -36, y: -114 }, angle: .08,
    lengths: [86, 79], bend: -1, size: .85, contact: { x: .29, y: .383 } },
  { shoulder: { x: 88, y: -209 }, palm: { x: 30, y: -106 }, angle: 2.98,
    lengths: [139, 112], bend: -1, size: 1, contact: { x: .76, y: .425 } },
];

function mixRush(a, b, t) {
  return a + (b - a) * t;
}

function easeRush(x) {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

function mixRushPoint(a, b, t) {
  return { x: mixRush(a.x, b.x, t), y: mixRush(a.y, b.y, t) };
}

function spinRushPoint(point, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return { x: point.x * cos - point.y * sin, y: point.x * sin + point.y * cos };
}

function rushBottlePoint(pose, point) {
  const offset = spinRushPoint({
    x: (point.x - .5) * rushBottleWidth * pose.scale,
    y: (point.y * rushBottleHeight - rushBottlePivot) * pose.scale
  }, pose.angle);
  return { x: pose.x * 10 + offset.x, y: pose.y * 4.5 + rushBottlePivot + offset.y };
}

function rushBodyPoint(actor, point) {
  const turned = spinRushPoint(point, actor.lean);
  return { x: actor.x + turned.x * actor.mirror, y: actor.y + turned.y };
}

function rushLocalPoint(actor, point) {
  return spinRushPoint({ x: (point.x - actor.x) * actor.mirror, y: point.y - actor.y }, -actor.lean);
}

function aimRushBottle(mouth, angle) {
  const centered = { x: 0, y: 0, angle, scale: .84 };
  const tip = rushBottlePoint(centered, rushNipple);
  return { ...centered, x: (mouth.x - tip.x) / 10, y: (mouth.y - tip.y) / 4.5 };
}

// The middle joint solves from the shoulder and wrist so fingers stay on the prop.
function rushElbow(start, end, [upper, forearm], bend) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const distance = Math.max(1, Math.hypot(dx, dy));
  const bounded = Math.max(Math.abs(upper - forearm) + 1, Math.min(upper + forearm - 1, distance));
  const arc = Math.acos((upper ** 2 + bounded ** 2 - forearm ** 2) / (2 * upper * bounded));
  const direction = Math.atan2(dy, dx) + bend * arc;
  return { x: start.x + Math.cos(direction) * upper, y: start.y + Math.sin(direction) * upper };
}

function rushArmCurve(start, elbow, end, t) {
  const first = mixRushPoint(start, elbow, t);
  const second = mixRushPoint(elbow, end, t);
  const center = mixRushPoint(first, second, t);
  const angle = Math.atan2(second.y - first.y, second.x - first.x);
  return { ...center, angle };
}

class RushTugAnimation {
  constructor(actors, hands, smile, faces, limbs, poses) {
    this.actors = actors.getContext('2d');
    this.hands = hands.getContext('2d');
    this.smile = smile;
    this.poses = poses;
    this.faces = faces;
    this.limbs = limbs;
  }

  setPhase(phase, now) {
    this.phase = phase;
    this.since = now;
  }

  reset(round, now) {
    this.round = round;
    this.owner = null;
    this.seen = { you: -Infinity, rival: -Infinity };
    this.queued = { you: -Infinity, rival: -Infinity };
    this.setPhase('idle', now);
  }

  beginNext(now) {
    this.owner = null;
    this.setPhase('idle', now);
    const owner = this.queued.you > this.queued.rival ? 'you' : 'rival';
    if (now - this.queued[owner] > 990) return;
    this.queued[owner] = -Infinity;
    this.owner = owner;
    this.setPhase('reach', now);
  }

  update(now, round, playerSip, rivalSip, reducedMotion) {
    if (this.round !== round || this.reducedMotion !== reducedMotion) this.reset(round, now);
    if (reducedMotion) {
      this.plan(now, true);
      return this.pose;
    }
    const inputs = { you: playerSip, rival: rivalSip };
    for (const side of ['you', 'rival']) {
      if (inputs[side] <= this.seen[side]) continue;
      this.seen[side] = inputs[side];
      if (side !== this.owner || this.phase === 'lower' || this.phase === 'release') {
        this.queued[side] = inputs[side];
      }
    }
    this.advance(now);
    this.plan(now, false);
    return this.pose;
  }

  advance(now) {
    const elapsed = now - this.since;
    const other = this.owner === 'you' ? 'rival' : 'you';
    if (this.phase === 'idle') this.beginNext(now);
    else if (this.phase === 'reach' && elapsed >= 134) this.setPhase('pull', now);
    else if (this.phase === 'pull' && elapsed >= 136) this.setPhase('drink', now);
    else if (this.phase === 'drink' && elapsed >= 195 &&
        (now - this.queued[other] < 990 || now - this.seen[this.owner] > 238)) {
      this.setPhase('lower', now);
    } else if (this.phase === 'lower' && elapsed >= 161) this.setPhase('release', now);
    else if (this.phase === 'release' && elapsed >= 126) this.beginNext(now);
  }

  plan(now, reducedMotion) {
    const elapsed = now - this.since;
    const reach = this.phase === 'reach' ? easeRush(elapsed / 134)
      : this.phase === 'release' ? 1 - easeRush(elapsed / 126) : Number(this.owner !== null);
    const draw = this.phase === 'pull' ? easeRush(elapsed / 136)
      : this.phase === 'lower' ? 1 - easeRush(elapsed / 161) : Number(this.phase === 'drink');
    const mirror = this.owner === 'you' ? -1 : 1;
    const swallowing = this.phase === 'drink'
      ? Math.sin(elapsed * .018) * easeRush(elapsed / 96) : 0;
    const actor = {
      mirror,
      x: 500 + mirror * (260 - 34 * reach + 9 * draw),
      y: 435 + 2 * reach - 1.6 * swallowing,
      lean: -.155 * reach + .078 * draw + .014 * swallowing
    };
    const mouth = rushBodyPoint(actor, rushMouth);
    const wanted = aimRushBottle(mouth, mirror * (1.04 + .037 * swallowing));
    this.pose = {
      x: mixRush(rushBottleRest.x, wanted.x, draw),
      y: mixRush(rushBottleRest.y, wanted.y, draw),
      scale: mixRush(rushBottleRest.scale, wanted.scale, draw),
      angle: mixRush(rushBottleRest.angle, wanted.angle, draw)
    };
    this.actor = actor;
    this.mouth = mouth;
    this.reach = reach;
    this.expression = easeRush((draw - .68) / .30);
    this.grip = ['pull', 'drink', 'lower'].includes(this.phase);
    this.reducedMotion = reducedMotion;
  }

  poseArm(arm) {
    const x = .5 + (arm.contact.x - .5) * this.actor.mirror;
    const grip = rushBottlePoint(this.pose, { x, y: arm.contact.y });
    const target = rushLocalPoint(this.actor, grip);
    const palm = mixRushPoint(arm.palm, target, this.reach);
    // Both palms face the bottle. Stagger their positions and wrist angles.
    const near = arm.size === 1;
    const outAngle = Math.PI + (near ? -.27 : .28) - .19 * this.pose.angle * this.actor.mirror;
    const wrapped = Math.atan2(Math.sin(outAngle - arm.angle), Math.cos(outAngle - arm.angle));
    const angle = arm.angle + wrapped * this.reach;
    const size = 70 * arm.size;
    const wrist = { x: palm.x - Math.cos(angle) * size * .38, y: palm.y - Math.sin(angle) * size * .38 };
    const elbow = rushElbow(arm.shoulder, wrist, arm.lengths, arm.bend);
    return { palm, wrist, elbow, size, angle };
  }

  drawArm(ctx, arm, joint) {
    // One continuous silhouette bends through the elbow and follows the wrist.
    const segments = 20;
    const shoulder = arm.shoulder;
    const wrist = joint.wrist;
    const guides = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const center = rushArmCurve(shoulder, joint.elbow, wrist, t);
      const radius = (31 - 9 * t + 2 * Math.sin(Math.PI * t)) * arm.size;
      const nx = -Math.sin(center.angle) * radius;
      const ny = Math.cos(center.angle) * radius;
      guides.push({ ...center, radius, top: [center.x - nx, center.y - ny], bottom: [center.x + nx, center.y + ny] });
    }
    const first = guides[0];
    const last = guides[segments];
    const silhouette = new Path2D();
    silhouette.moveTo(...first.top);
    for (const point of guides.slice(1)) silhouette.lineTo(...point.top);
    silhouette.quadraticCurveTo(
      last.x + Math.cos(last.angle) * last.radius * .84,
      last.y + Math.sin(last.angle) * last.radius * .84, ...last.bottom);
    for (let i = segments - 1; i >= 0; i--) silhouette.lineTo(...guides[i].bottom);
    silhouette.quadraticCurveTo(
      first.x - Math.cos(first.angle) * first.radius,
      first.y - Math.sin(first.angle) * first.radius, ...first.top);
    silhouette.closePath();

    ctx.save();
    ctx.clip(silhouette);
    const middle = guides[segments / 2];
    const span = middle.radius * 1.48;
    const skin = ctx.createLinearGradient(middle.x, middle.y - span, middle.x, middle.y + span);
    skin.addColorStop(0, '#e9ae50');
    skin.addColorStop(.34, '#f7c365');
    skin.addColorStop(.59, '#efb75a');
    skin.addColorStop(.86, '#d29a43');
    skin.addColorStop(1, '#ca8b37');
    ctx.fillStyle = skin;
    ctx.fill(silhouette);
    const opacity = ctx.globalAlpha;
    const left = Math.min(...guides.map(point => point.x - point.radius));
    const right = Math.max(...guides.map(point => point.x + point.radius));
    ctx.globalAlpha = opacity * .2;
    ctx.drawImage(this.limbs, 103, 23, 17, 98, left, middle.y - span, right - left, 2 * span);

    const highlight = new Path2D();
    highlight.moveTo(first.x, first.y - first.radius * .36);
    highlight.quadraticCurveTo(joint.elbow.x, joint.elbow.y - middle.radius * .56,
      last.x, last.y - last.radius * .36);
    ctx.globalAlpha = opacity * .08;
    ctx.strokeStyle = '#ffe0a4';
    ctx.lineCap = 'round';
    for (const spread of [1.33, 1.05, .76]) {
      ctx.lineWidth = middle.radius * spread;
      ctx.stroke(highlight);
    }
    ctx.restore();
  }

  drawPalm(ctx, joint, closed) {
    const { palm, size, angle } = joint;
    ctx.save();
    ctx.translate(palm.x, palm.y);
    ctx.rotate(angle);
    ctx.drawImage(this.limbs, ...(closed ? rushSprites.closed : rushSprites.open),
      -size / 2, -size * .47, size, size * .94);
    ctx.restore();
  }

  drawIdle(ctx, mirror, now, alpha = 1) {
    if (!this.poses.naturalWidth && !this.smile.naturalWidth) return;
    const breathe = this.reducedMotion ? 0 : (1 + Math.sin(now * .004 + mirror)) * .004;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(500 + 260 * mirror, 435);
    ctx.scale(mirror * (1 + breathe * .7), 1 - breathe);
    if (this.poses.naturalWidth) drawLaughPose(ctx, this.poses, 1, -155, -rushBodyHeight, 310, rushBodyHeight);
    else ctx.drawImage(this.smile, -155, -rushBodyHeight, 310, rushBodyHeight);
    ctx.restore();
  }

  intoActor(ctx) {
    ctx.translate(this.actor.x, this.actor.y);
    ctx.scale(this.actor.mirror, 1);
    ctx.rotate(this.actor.lean);
  }

  drawBody(ctx) {
    ctx.drawImage(this.faces, 0, 0, 512, 645, -rushBodyWidth / 2, -rushBodyHeight, rushBodyWidth, rushBodyHeight);
    if (this.expression > 0) {
      ctx.save();
      ctx.globalAlpha *= this.expression;
      ctx.drawImage(this.faces, 512, 0, 512, 645, -rushBodyWidth / 2, -rushBodyHeight, rushBodyWidth, rushBodyHeight);
      ctx.restore();
    }
  }

  paint(now) {
    const back = this.actors;
    const front = this.hands;
    back.clearRect(0, 0, 1000, 450);
    front.clearRect(0, 0, 1000, 450);
    if (!this.owner || !this.faces.naturalWidth || !this.limbs.naturalWidth) {
      this.drawIdle(back, -1, now);
      this.drawIdle(back, 1, now);
      return;
    }

    const mix = easeRush(this.reach / .22);
    const mirror = this.actor.mirror;
    this.drawIdle(back, -mirror, now);
    if (mix < 1) this.drawIdle(back, mirror, now, 1 - mix);
    const [farArm, nearArm] = rushArms;
    const far = this.poseArm(farArm);
    const near = this.poseArm(nearArm);

    back.save();
    back.globalAlpha = mix;
    this.intoActor(back);
    this.drawBody(back);
    this.drawArm(back, nearArm, near);
    back.restore();

    front.save();
    front.globalAlpha = mix;
    this.intoActor(front);
    this.drawArm(front, farArm, far);
    this.drawPalm(front, far, this.grip);
    this.drawPalm(front, near, this.grip);
    front.restore();
  }
}
