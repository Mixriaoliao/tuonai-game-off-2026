'use strict';

const welcomeLaughTime = 3020;

// RMS sampled every 40 ms from the bundled MP3, indexed by media time.
const welcomeLaughEnvelope = [
  .18, .18, .23, .35, .27, .29, .36, .24, .21, .23, .21, .22, .29, .20, .21, .25,
  .17, .17, .26, .18, .26, .39, .45, .21, .48, .83, .57, .22, .38, .51, .37, .35,
  .97, 1, .34, .45, .72, .40, .19, .35, .64, .27, .16, .24, .29, .19, .16, .15,
  .22, .21, .16, .16, .16, .16, .22, .17, .10, .07, .04, .03, .02, .01, .01, 0
];

function laughEnergy(seconds) {
  if (seconds < 0) return 0;
  const frame = seconds / .04;
  const first = Math.floor(frame);
  return mixRush(welcomeLaughEnvelope[first] || 0, welcomeLaughEnvelope[first + 1] || 0, frame - first);
}

function welcomeLaughPose(seconds) {
  const energy = (laughEnergy(seconds - .012) + 2 * laughEnergy(seconds) + laughEnergy(seconds + .012)) / 4;
  const shoulder = .55 * laughEnergy(seconds - .040) + .30 * laughEnergy(seconds - .072)
    + .15 * laughEnergy(seconds - .110);
  return {
    jaw: easeRush((energy - .07) / .70),
    shoulder,
    recoil: shoulder - laughEnergy(seconds - .130)
  };
}

function drawLaughPose(ctx, poses, jaw, x, y, width, height) {
  const cells = 3;
  const cellWidth = poses.naturalWidth / cells;
  const cellHeight = poses.naturalHeight / cells;
  const frame = Math.round(jaw * (cells * cells - 1));
  ctx.drawImage(poses, (frame % cells) * cellWidth, Math.floor(frame / cells) * cellHeight,
    cellWidth, cellHeight, x, y, width, height);
}

class WelcomeLaughAnimation {
  constructor(canvas, sound, sprite) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.mesh = document.createElement('canvas');
    this.mesh.width = canvas.width;
    this.mesh.height = canvas.height;
    this.meshCtx = this.mesh.getContext('2d');
    this.sound = sound;
    this.sprite = sprite;
    this.poses = new Image();
    this.poses.fetchPriority = 'low';
    this.paint = this.paint.bind(this);
  }

  prime() {
    const sound = this.sound;
    if (!sound.dataset.src) return;
    sound.preload = 'auto';
    sound.src = sound.dataset.src;
    delete sound.dataset.src;
    this.poses.src = 'assets/sculptures/laugh-poses.webp';
  }

  start(reducedMotion) {
    this.prime();
    this.started = performance.now();
    this.motion = !reducedMotion;
    this.sound.volume = .69;
    this.sound.playbackRate = .92;
    this.sound.preservesPitch = false;
    this.sound.currentTime = 0;
    // Called directly inside the native click so Chrome and Safari allow audio.
    this.sound.play().catch(() => {});
    this.paint(this.started);
  }

  stop() {
    cancelAnimationFrame(this.request);
    this.sound.pause();
    this.sound.currentTime = 0;
  }

  paint(now) {
    const ctx = this.ctx;
    const { width, height } = this.canvas;
    const time = Math.max(0, (now - this.started) / 1000);
    const clock = this.sound.paused && !this.sound.ended ? -1 : this.sound.currentTime;
    const pose = this.motion ? welcomeLaughPose(clock) : { jaw: 1, shoulder: 0, recoil: 0 };
    const { shoulder, recoil } = pose;
    ctx.clearRect(0, 0, width, height);
    if (this.poses.naturalWidth || this.sprite.naturalWidth) {
      this.drawSprite(width, height, pose);
      ctx.save();
      ctx.translate(width / 2, height * .965);
      ctx.rotate(.046 * recoil - .031 * shoulder);
      ctx.scale(1 + .027 * shoulder, 1 - .042 * shoulder);
      ctx.drawImage(this.mesh, -width / 2, -height * .965);
      ctx.restore();
    }
    if (time < welcomeLaughTime / 1000) this.request = requestAnimationFrame(this.paint);
  }

  drawSprite(width, height, { jaw, shoulder, recoil }) {
    const ctx = this.meshCtx;
    ctx.clearRect(0, 0, width, height);
    const sprite = this.sprite;
    const w = width * .89;
    if (this.poses.naturalWidth) {
      const h = w * this.poses.naturalHeight / this.poses.naturalWidth;
      drawLaughPose(ctx, this.poses, jaw, (width - w) / 2, height * .965 - h, w, h);
      return;
    }
    const h = w * sprite.naturalHeight / sprite.naturalWidth;
    const bands = 54;
    const rowHeight = sprite.naturalHeight / bands;

    function warp(y) {
      const lowerJaw = easeRush((y - .205) / .19) * (1 - easeRush((y - .395) / .15));
      const shoulders = Math.exp(-((y - .53) ** 2) / .022);
      return y + (.085 * (jaw - 1)) * lowerJaw - .032 * shoulder * shoulders;
    }

    for (let i = 0; i < bands; i++) {
      const y = i / bands;
      const next = (i + 1) / bands;
      const top = Math.round(height * .965 + (warp(y) - 1) * h);
      const bottom = Math.round(height * .965 + (warp(next) - 1) * h);
      const neck = 1 - easeRush((y - .26) / .36);
      const widthAtRow = w * (1 + .031 * shoulder * Math.sin(y * Math.PI));
      const left = (width - widthAtRow) / 2 + neck * recoil * width * .022;
      ctx.drawImage(sprite, 0, i * rowHeight, sprite.naturalWidth, rowHeight,
        left, top, widthAtRow, bottom - top);
    }
  }
}
