'use strict';

const C = document.getElementById('game');
const ctx = C.getContext('2d');
const W = 1440;
const H = 810;
const portraitStage = window.matchMedia?.('(max-aspect-ratio: 1 / 1)');
const compactStage = window.matchMedia?.('(max-aspect-ratio: 1 / 1), (max-width: 599px)');

// Explicit deployment mode: <html data-game-mode="solo"> disables all LAN UI & /api/* calls
const GAME_MODE = document.documentElement?.dataset?.gameMode || 'lan';
function isLanEnabled() {
  if (GAME_MODE === 'solo') return false;
  const proto = window.location?.protocol || '';
  return proto === 'http:' || proto === 'https:';
}

// Stable role IDs. 00 is the hidden awakened character; retired IDs stay empty.
const R = [
  { name: 'Milk Frog', skill: 'Hidden form · 10× HP and attack', trait: 'awake', traitDesc: 'Golden shockwaves and a heavy build', v: 0, atk: 0, guard: 0, heal: 0 },
  { name: 'Little Frog', skill: 'Quick Bash · +12% attack', trait: 'dash_cd', traitDesc: '12% shorter dash cooldown', v: 18, atk: 0.12 },
  { name: 'Milk Egg', skill: 'Round Guard · −10% damage taken', trait: 'mass', traitDesc: '+14% mass and knockback resistance', v: 16, guard: 0.10 },
  { name: 'Milk Mouse', skill: 'Swift Strike · +9% attack', trait: 'dash_spd', traitDesc: '+14% dash speed', v: 20, atk: 0.09 },
  { name: 'Milk Powder', skill: 'Soft Shield · −12% damage taken', trait: 'shield', traitDesc: 'Getting hit triggers a shield ring', v: 24, guard: 0.12 },
  { name: 'Milk Pup', skill: 'Pursuit · +11% attack', trait: 'chase', traitDesc: 'Hits shorten the next dash cooldown', v: 22, atk: 0.11 },
  { name: 'Milk Bean', skill: 'Bounce Bash · +10% attack', trait: 'bounce', traitDesc: '+18% bounce and knockback', v: 21, atk: 0.10 },
  { name: 'Milk Poop', skill: 'Steady Guard · −7% damage taken', trait: 'steady', traitDesc: '+20% knockback resistance', v: 13, guard: 0.07 },
  null,
  { name: 'Milk Chick', skill: 'Wing Slam · +12% attack', trait: 'crit', traitDesc: '+16% crit chance on fast hits', v: 23, atk: 0.12 },
  { name: 'Nai Sigma', skill: 'Heavy Punch · +16% attack', trait: 'heavy', traitDesc: 'Charged hits trigger 22% more impact shake', v: 28, atk: 0.16 },
  { name: 'Milk Cat', skill: 'Counter · +8% attack', trait: 'counter', traitDesc: 'Reflects 22% of damage taken', v: 14, atk: 0.08 },
  { name: 'Milk Fish', skill: 'Glide · +7% attack', trait: 'glide', traitDesc: '+18% glide speed and a wake', v: 18, atk: 0.07 },
  { name: 'Big Ears', skill: 'Ear Guard · −10% damage taken', trait: 'ear_guard', traitDesc: '+12% knockback resistance and a shield flash', v: 19, guard: 0.10 },
  { name: 'Milk Deity', skill: 'Rally · +6% attack, −4% damage taken', trait: 'inspire', traitDesc: 'Team dashes recharge 10% faster', v: 20, atk: 0.06, guard: 0.04 },
  { name: 'Milk Angel', skill: 'Heal · +3 HP per second', trait: 'angel', traitDesc: 'Periodically casts a golden healing aura', v: 17, heal: 3 },
  { name: 'Hopper Frog', skill: 'Leap Bash · +10% attack', trait: 'leap', traitDesc: 'Charged hits trigger a 14% stronger shockwave', v: 25, atk: 0.10 }
];
const isKnownRole = id => Number.isInteger(id) && Boolean(R[id]);
const teamRoleIds = R.flatMap((role, id) => role && id > 0 ? [id] : []);
const roleCount = teamRoleIds.length + 1;

// Four rotor positions: indices 0,1 are front (attack fit); indices 2,3 are back (guard/heal fit)
const POS = [
  { name: 'Front Left', roleHint: '⚔ Front · Attack', x: -0.46, y: 0.17, front: true },
  { name: 'Front Right', roleHint: '⚔ Front · Attack', x: 0.46, y: 0.17, front: true },
  { name: 'Rear Right', roleHint: '🛡 Rear · Guard or Heal', x: 0.38, y: -0.14, front: false },
  { name: 'Rear Left', roleHint: '🛡 Rear · Guard or Heal', x: -0.38, y: -0.14, front: false }
];

const ARENA_CX = 720;
const ARENA_CY = 512;
const ARENA_RX = 490;
const ARENA_RY = 185;
const MATCH_DURATION = 150;
const RUSH_DURATION_MS = 10000;
const OPPONENT_SIP_INTERVALS = [238, 175, 285, 167, 220, 190, 258, 172];
const HOLD_MS = 300;
const PHASE_GUARD_MS = 320;
const PERFECT_CHARGE_MIN_MS = 650;
const PERFECT_CHARGE_MAX_MS = 950;
const MAX_CHARGE_MS = 1200;

// Local progression & discovery store
const STORE_KEY = 'nai_family_top_progress_v4';
const progressStore = (() => {
  const def = { bestRush: 0, wins: 0, matches: 0, awakenedCount: 0, seenRoles: [] };
  function load() {
    try {
      if (typeof localStorage === 'undefined') return { ...def, seenRoles: [] };
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return { ...def, seenRoles: [] };
      const parsed = JSON.parse(raw);
      return {
        bestRush: Number(parsed.bestRush) || 0,
        wins: Number(parsed.wins) || 0,
        matches: Number(parsed.matches) || 0,
        awakenedCount: Number(parsed.awakenedCount) || 0,
        seenRoles: Array.isArray(parsed.seenRoles) ? [...new Set(parsed.seenRoles.filter(isKnownRole))] : []
      };
    } catch (e) {
      return { ...def, seenRoles: [] };
    }
  }
  const data = load();
  function save() {
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(STORE_KEY, JSON.stringify(data));
    } catch (e) {}
  }
  return {
    data,
    recordRush(n) {
      if (n > data.bestRush) {
        data.bestRush = n;
        save();
        return true;
      }
      return false;
    },
    recordMatch(team, isAwake, outcome) {
      data.matches++;
      if (outcome === 'win') data.wins++;
      if (isAwake) {
        data.awakenedCount++;
        if (!data.seenRoles.includes(0)) data.seenRoles.push(0);
      }
      for (const id of team) {
        if (isKnownRole(id) && !data.seenRoles.includes(id)) data.seenRoles.push(id);
      }
      save();
    }
  };
})();

// P0-2: Two-tier WebP asset loader (Tier-1 blocks #load for ~360KB only; Tier-2 roles load lazily on-demand)
const images = {
  arena: new Image(),
  rotor: new Image(),
  rotorEnemy: new Image(),
  roles: new Array(R.length).fill(null),
  roleOrbits: new Array(R.length).fill(null)
};
const failedAssets = [];
let assetsReady = false;

function trackImage(im, labelName, src) {
  im._label = labelName;
  im._failed = false;
  im._requested = true;
  im.onerror = () => {
    if (!im._failed) {
      im._failed = true;
      failedAssets.push(labelName);
      updateAssetWarning();
    }
  };
  im.src = src;
  return im;
}

function ensureRoleImage(id) {
  if (!isKnownRole(id)) return null;
  if (!images.roles[id]) {
    const fname = 'role_' + String(id).padStart(2, '0') + '.webp';
    images.roles[id] = trackImage(new Image(), fname, 'assets/render/' + fname);
  }
  return images.roles[id];
}

function ensureRoleOrbit(id) {
  if (!images.roleOrbits[id]) {
    const name = 'orbit_' + String(id).padStart(2, '0') + '.webp';
    images.roleOrbits[id] = trackImage(new Image(), name, 'assets/render/' + name);
  }
  return images.roleOrbits[id];
}

function updateAssetWarning() {
  const warnEl = document.getElementById('asset-warn');
  if (!warnEl) return;
  if (failedAssets.length > 0) {
    const preview = failedAssets.slice(0, 4).join(', ') + (failedAssets.length > 4 ? ` and more (${failedAssets.length} total)` : '');
    warnEl.textContent = `Some images did not load (${preview}). Showing fallback labels.`;
    warnEl.hidden = false;
  } else {
    warnEl.hidden = true;
  }
}

trackImage(images.arena, 'arena.webp', 'assets/arena.webp');
trackImage(images.rotor, 'rotor.webp', 'assets/rotor.webp');
trackImage(images.rotorEnemy, 'rotor_enemy.webp', 'assets/rotor_enemy.webp');

// Unlock first screen as soon as the 3 core Tier-1 images (~360 KB) decode (or safety timeout)
const tier1Assets = [images.arena, images.rotor, images.rotorEnemy];
function markTier1Ready() {
  if (assetsReady) return;
  assetsReady = true;
  const loadEl = document.getElementById('load');
  if (loadEl) loadEl.style.display = 'none';
  updateAssetWarning();
  // Warm up welcome & common showcase roles lazily in background without blocking interaction
  const showcase = [1, 4, 6, 3, 2, 9, 15, 7];
  const warmOrder = [...new Set([...showcase, ...teamRoleIds, 0])];
  warmOrder.forEach((id, idx) => {
    setTimeout(() => ensureRoleImage(id), 40 + idx * 35);
  });
}

const tier1FallbackTimer = setTimeout(markTier1Ready, 2800);
Promise.all(
  tier1Assets.map(im =>
    typeof im.decode === 'function'
      ? im.decode().catch(() => {
          if (!im.complete || !im.naturalWidth) {
            if (!im._failed) {
              im._failed = true;
              failedAssets.push(im._label || im.src);
            }
          }
        })
      : Promise.resolve()
  )
).then(() => {
  if (typeof clearTimeout === 'function') clearTimeout(tier1FallbackTimer);
  markTier1Ready();
});

// Local sound bank with synthesized feedback while clips load.
const SFX = (() => {
  let ac = null;
  function ensure() {
    if (ac) {
      if (ac.state === 'suspended') ac.resume().catch(() => {});
      return ac;
    }
    const Ctx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!Ctx) return null;
    try {
      ac = new Ctx();
      if (typeof gameAudio !== 'undefined') gameAudio.attach(ac);
    } catch (e) {
      ac = null;
    }
    return ac;
  }

  function tone(freq, dur, type = 'triangle', gainVal = 0.08, endFreq = null) {
    if (typeof gameAudio !== 'undefined' && gameAudio.muted) return;
    const a = ensure();
    if (!a) return;
    try {
      const now = a.currentTime;
      const osc = a.createOscillator();
      const g = a.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
      g.gain.setValueAtTime(gainVal, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
      osc.connect(g);
      g.connect(a.destination);
      osc.start(now);
      osc.stop(now + dur + 0.01);
    } catch (e) {}
  }

  function clip(name, volume, rate = 1, delay = 0) {
    if (typeof gameAudio === 'undefined' || gameAudio.muted) return null;
    ensure();
    return gameAudio.play(name, volume, rate, delay);
  }

  function played(name, volume, rate = 1) {
    return (typeof gameAudio !== 'undefined' && gameAudio.muted) || Boolean(clip(name, volume, rate));
  }

  return {
    unlock: ensure,
    clip,
    tick() { if (!played('menu', .39)) tone(520, 0.042, 'triangle', 0.055, 640); },
    confirm() { if (!played('confirm', .44)) tone(440, 0.085, 'sine', 0.075, 680); },
    undo() { if (!played('back', .42)) tone(420, 0.11, 'sine', 0.07, 250); },
    seat() { if (!played('place', .57)) tone(290, .14, 'triangle', .07, 100); },
    rushTap(count) {
      if (played('sip', .25, .92 + Math.min(count, 115) * .0025)) return;
      const pitch = 310 + Math.min(count, 115) * 4.8;
      tone(pitch, 0.038, 'triangle', 0.05, pitch * 1.12);
    },
    milestone(step) {
      if (played('milestone', .53, .91 + step*.044)) return;
      const base = 440 + step * 95;
      tone(base, 0.12, 'triangle', 0.08);
      setTimeout(() => tone(base * 1.25, 0.16, 'sine', 0.09), 65);
    },
    awake() {
      if (played('awake', .67)) return;
      tone(523.25, 0.18, 'triangle', 0.09);
      setTimeout(() => tone(659.25, 0.18, 'triangle', 0.09), 90);
      setTimeout(() => tone(783.99, 0.24, 'triangle', 0.10), 180);
      setTimeout(() => tone(1046.5, 0.36, 'sine', 0.11), 270);
    },
    dash(power, perfect = false) {
      if (!played('dash', .31 + power*.23, .79 + power*.46)) {
        tone(220 + power * 190, 0.12, 'sawtooth', 0.055, 460 + power * 260);
      }
      if (perfect && !played('perfect', .54)) tone(880, 0.16, 'triangle', 0.085, 1175);
    },
    clash(intensity, streak = 1) {
      if (played('clash', .33 + Math.min(1, intensity)*.42, 1.15 - Math.min(1, intensity)*.23)) return;
      const vol = 0.06 + Math.min(1, intensity) * 0.12;
      const streakBoost = Math.min(4, streak - 1) * 55;
      tone(140 + intensity * 75, 0.11, 'square', vol, 55);
      tone(520 + intensity * 240 + streakBoost, 0.07, 'triangle', vol * 0.7, 220);
    },
    shield() { if (!played('shield', .42)) tone(760, 0.12, 'sine', 0.06, 520); },
    heal() { if (!played('heal', .44)) tone(620, 0.16, 'sine', 0.05, 880); },
    result(outcome) {
      if (played(outcome, .58)) return;
      if (outcome === 'win') {
        tone(523, 0.16, 'triangle', 0.09);
        setTimeout(() => tone(659, 0.16, 'triangle', 0.09), 120);
        setTimeout(() => tone(784, 0.30, 'triangle', 0.10), 240);
      } else if (outcome === 'draw') {
        tone(440, 0.16, 'triangle', 0.08);
        setTimeout(() => tone(440, 0.24, 'triangle', 0.08), 150);
      } else {
        tone(392, 0.16, 'sine', 0.08);
        setTimeout(() => tone(330, 0.26, 'sine', 0.08), 150);
      }
    }
  };
})();

// Camera trauma system (trauma^2 + summed sines, decays cleanly to 0 in real time)
const cam = {
  trauma: 0,
  t: 0,
  decay: 1.5,
  maxOffsetX: 16,
  maxOffsetY: 11,
  addTrauma(amount) {
    this.trauma = clamp(this.trauma + amount, 0, 1);
  },
  step(realDt) {
    if (this.trauma <= 0) return { x: 0, y: 0 };
    this.trauma = Math.max(0, this.trauma - this.decay * realDt);
    this.t += realDt * 34;
    if (this.trauma === 0) return { x: 0, y: 0 };
    const shake = this.trauma * this.trauma;
    return {
      x: this.maxOffsetX * shake * Math.sin(this.t * 1.7),
      y: this.maxOffsetY * shake * Math.sin(this.t * 2.3)
    };
  }
};

// Core game state
let state = 'welcome';
let rush = 0;
let rushStart = 0;
let opponentSips = 0;
let nextOpponentSipAt = 0;
let lastPlayerSipAt = -Infinity;
let lastOpponentSipAt = -Infinity;
let slots = [null, null, null, null];
let cursor = 0;
let slotCursor = 0;
let selected = null;
let challengeEnabled = false;
let challengeChoice = false;

// Unified Shift + Pointer input state
let down = false;
let downAt = 0;
let downCode = '';
let downPhase = '';
const rushHeldCodes = new Set();
let phaseAt = 0;

let play = null;
let notice = '';
let noticeUntil = 0;
let last = performance.now();
let welcomeChoice = 0;
let lastSeenEvtId = 0;
let matchRecorded = false;

const net = {
  active: false,
  room: '',
  role: '',
  token: '',
  invite: '',
  polling: false,
  error: '',
  opponentOffline: false,
  rematchRequested: false,
  lanBabyMult: 1,
  requested: isLanEnabled() ? new URLSearchParams(window.location?.search || '').get('room') || '' : ''
};

function homeOptions() {
  if (isLanEnabled()) {
    return net.requested ? ['Join Room'] : ['Solo', 'Host Room'];
  }
  return ['Solo'];
}

async function request(path, body = {}) {
  const res = await fetch('/api/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ room: net.room, token: net.token, ...body })
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || 'Network error');
  return data;
}

async function joinRoom() {
  if (!isLanEnabled()) {
    start();
    return;
  }
  state = 'connecting';
  net.error = '';
  net.opponentOffline = false;
  net.rematchRequested = false;
  try {
    const data = await request('join', { room: net.requested });
    net.active = true;
    net.room = data.room;
    net.token = data.token;
    net.role = data.role;
    net.lanBabyMult = data.lan_baby_mult || 1;
    const host = ['127.0.0.1', 'localhost'].includes(window.location.hostname)
      ? data.lan_ip
      : window.location.hostname;
    net.invite =
      window.location.protocol +
      '//' +
      host +
      (window.location.port ? ':' + window.location.port : '') +
      '/?room=' +
      data.room;
    start();
  } catch (e) {
    state = 'welcome';
    net.error = e.message;
    say('Could not connect. ' + e.message);
  }
}

async function readyOnline() {
  if (!isLanEnabled()) return;
  state = 'waiting';
  net.error = '';
  net.rematchRequested = false;
  lastSeenEvtId = 0;
  try {
    const res = await request('ready', { design: { team: slots.slice(), rush, challenge: challengeEnabled } });
    if (res.lan_baby_mult) net.lanBabyMult = res.lan_baby_mult;
    pollOnline();
  } catch (e) {
    state = 'team';
    say('Could not get ready. ' + e.message);
  }
}

async function requestRematch() {
  if (!net.active || net.rematchRequested) return;
  net.rematchRequested = true;
  try {
    const res = await request('rematch');
    if (res.reset) {
      net.rematchRequested = false;
      start();
    } else {
      say('Rematch requested. Waiting for rival.');
      pollOnline();
    }
  } catch (e) {
    net.rematchRequested = false;
    say('Could not start rematch. ' + e.message);
  }
}

// P1-1: Strict non-overlapping floating callout lanes (max 2 active, guaranteed >= 54px vertical separation)
function pushFx(list, item) {
  if (!list) return;
  item.x = clamp(item.x, 180, W - 180);
  item.y = clamp(item.y, 130, H - 150);
  // Replace same-lane label directly
  if (item.tagKey) {
    const sameIdx = list.findIndex(prev => prev.tagKey === item.tagKey);
    if (sameIdx >= 0) {
      list[sameIdx] = item;
      return;
    }
  }
  // Enforce vertical separation against any existing label whose horizontal span could overlap
  for (const prev of list) {
    if (Math.abs(prev.x - item.x) < 320 && Math.abs(prev.y - item.y) < 54) {
      item.y = prev.y >= item.y ? Math.max(130, prev.y - 58) : Math.min(H - 150, prev.y + 58);
    }
  }
  if (list.length >= 2) {
    const dropIdx = list.findIndex(x => !x.big);
    list.splice(dropIdx >= 0 ? dropIdx : 0, 1);
  }
  list.push(item);
}

async function pollOnline() {
  if (!net.active || net.polling) return;
  net.polling = true;
  try {
    const p = await request('poll');
    if (!net.active) return;
    net.error = '';
    net.opponentOffline = !!p.opponent_offline;
    if (p.lan_baby_mult) net.lanBabyMult = p.lan_baby_mult;

    if (!p.play && state === 'end' && net.rematchRequested) {
      net.rematchRequested = false;
      start();
      return;
    }

    if (p.play) {
      const inc = p.play;
      const prevFx = play?.fx || [];
      const prevParticles = play?.particles || [];
      const prevRings = play?.rings || [];
      const prevSelfGhost = play?.self?.hpGhost ?? inc.self.hp;
      const prevEnemyGhost = play?.enemy?.hpGhost ?? inc.enemy.hp;

      if (Array.isArray(inc.events)) {
        for (const ev of inc.events) {
          if (ev.id > lastSeenEvtId) {
            lastSeenEvtId = ev.id;
            const isSelfEvent = ev.side === inc.selfSide;
            if (ev.kind === 'hit') {
              pushFx(prevFx, {
                x: ev.x,
                y: ev.y - 96,
                life: 0.92,
                maxLife: 0.92,
                text: ev.text,
                color: isSelfEvent ? '#ffe998' : '#ffb4a2',
                big: (ev.intensity || 0) >= 0.65,
                tagKey: isSelfEvent ? 'hit_self' : 'hit_enemy'
              });
              spawnClashVfx(prevParticles, prevRings, ev.x, ev.y, ev.intensity || 0.5);
              cam.addTrauma(0.22 + (ev.intensity || 0.5) * 0.45);
              SFX.clash(ev.intensity || 0.5, 1);
            } else if (ev.kind === 'heal') {
              pushFx(prevFx, { x: ev.x, y: ev.y - 104, life: 0.95, maxLife: 0.95, text: ev.text, color: '#9ef0b8', big: false, tagKey: 'heal' });
              SFX.heal();
            }
          }
        }
      }

      const wasEnded = play?.ended;
      inc.self.hpGhost = prevSelfGhost;
      inc.enemy.hpGhost = prevEnemyGhost;
      inc.self.squash = play?.self?.squash || 0;
      inc.enemy.squash = play?.enemy?.squash || 0;
      inc.self.trail = play?.self?.trail || [];
      inc.enemy.trail = play?.enemy?.trail || [];

      play = {
        self: inc.self,
        enemy: inc.enemy,
        elapsed: inc.elapsed,
        ended: inc.ended,
        endReason: inc.endReason || '',
        fx: prevFx,
        particles: prevParticles,
        rings: prevRings,
        hitstop: 0
      };
      if (inc.ended) {
        if (!wasEnded) {
          phaseAt = performance.now();
          const out = getOutcome(play.self, play.enemy);
          if (!matchRecorded) {
            matchRecorded = true;
            progressStore.recordMatch(play.self.team, play.self.baby, out);
          }
          SFX.result(out);
        }
        state = 'end';
      } else {
        state = 'battle';
      }
    }

    if (net.active && (state === 'waiting' || state === 'battle' || (state === 'end' && net.rematchRequested))) {
      setTimeout(pollOnline, 100);
    }
  } catch (e) {
    net.error = e.message;
    say('Connection interrupted. Retrying. ' + e.message);
    if (net.active && (state === 'waiting' || state === 'battle' || (state === 'end' && net.rematchRequested))) {
      setTimeout(pollOnline, 750);
    }
  } finally {
    net.polling = false;
  }
}

function doAttack(power, perfect = false) {
  if (!play || play.ended) return;
  if (net.active) {
    SFX.dash(power, perfect);
    request('action', { power, perfect }).catch(e => say('Network error. ' + e.message));
    return;
  }
  if (play.self.dashCd > 0) return;
  applyDash(play.self, play.enemy, power, perfect);
  SFX.dash(power, perfect);
  if (perfect) {
    pushFx(play.fx, {
      x: play.self.x,
      y: play.self.y - 122,
      life: 0.78,
      maxLife: 0.78,
      text: '★ Perfect charge!',
      color: '#fff49c',
      big: true,
      tagKey: 'perfect_launch'
    });
  }
}

function copyInvite() {
  if (!net.invite) return;
  if (navigator?.clipboard?.writeText) {
    navigator.clipboard.writeText(net.invite).then(
      () => say('Invite link copied'),
      () => fallbackCopyInvite()
    );
    return;
  }
  fallbackCopyInvite();
}

function fallbackCopyInvite() {
  try {
    const input = document.createElement('input');
    input.value = net.invite;
    input.style.position = 'fixed';
    input.style.opacity = '0';
    document.body.appendChild(input);
    input.select();
    const ok = document.execCommand('copy');
    input.remove();
    say(ok ? 'Invite link copied' : 'Enter the invite link shown on screen.');
  } catch (e) {
    say('Enter the invite link shown on screen.');
  }
}

function restart() {
  if (net.active) {
    net.active = false;
    net.requested = '';
    net.room = '';
    net.token = '';
    net.error = '';
    net.opponentOffline = false;
    net.rematchRequested = false;
    state = 'welcome';
    welcomeChoice = 0;
    phaseAt = performance.now();
    return;
  }
  start();
}

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

function adjacent(s, a, b) {
  const x = s.indexOf(a);
  const y = s.indexOf(b);
  return x >= 0 && y >= 0 && (Math.abs(x - y) === 1 || Math.abs(x - y) === 3);
}

function score(s) {
  let x = 420;
  for (let i = 0; i < 4; i++) {
    if (isKnownRole(s[i])) x += R[s[i]].v + [0, 2, 5, 8][i] + ((s[i] * (i + 1)) % 7);
  }
  if (adjacent(s, 4, 6)) x += 6;
  return x;
}

let guideCacheKey = '';
let guideCacheValue = null;
function find520(prefix = slots) {
  const key = JSON.stringify(prefix);
  if (key === guideCacheKey) return guideCacheValue;
  const a = prefix.map(id => isKnownRole(id) && id !== 0 ? id : null);
  const used = new Set(a.filter(x => x != null));
  function go(i) {
    if (i === 4) return score(a) === 520 ? a.slice() : null;
    if (a[i] != null) return go(i + 1);
    for (const id of teamRoleIds) {
      if (used.has(id)) continue;
      a[i] = id;
      used.add(id);
      const ans = go(i + 1);
      if (ans) return ans;
      used.delete(id);
      a[i] = null;
    }
    return null;
  }
  guideCacheKey = key;
  return (guideCacheValue = go(0));
}

function awake() {
  return challengeEnabled && rush >= 100 && slots.every(x => x !== null) && score(slots) === 520;
}

function isSlotFit(id, slotIdx) {
  if (!id || !isKnownRole(id)) return false;
  const role = R[id];
  const front = slotIdx < 2;
  return front ? !!role.atk : !!(role.guard || role.heal);
}

function stats(team) {
  let atk = 0;
  let guard = 0;
  let heal = 0;
  let massBonus = 0;
  let dashSpdBonus = 0;
  let dashCdMul = 1.0;
  let bounceBonus = 0;
  let fitCount = 0;
  let totalCount = 0;
  const traits = {};

  for (let i = 0; i < 4; i++) {
    const id = team[i];
    if (!id || !isKnownRole(id)) continue;
    totalCount++;
    const role = R[id];
    const fit = isSlotFit(id, i);
    if (fit) fitCount++;
    const k = fit ? 1 : 0.5;
    atk += (role.atk || 0) * k;
    guard += (role.guard || 0) * k;
    heal += (role.heal || 0) * k;
    traits[role.trait] = k;

    if (role.trait === 'dash_cd') dashCdMul -= 0.12 * k;
    else if (role.trait === 'dash_spd') dashSpdBonus += 0.14 * k;
    else if (role.trait === 'glide') dashSpdBonus += 0.18 * k;
    else if (role.trait === 'mass') massBonus += 0.14 * k;
    else if (role.trait === 'steady') massBonus += 0.20 * k;
    else if (role.trait === 'ear_guard') massBonus += 0.12 * k;
    else if (role.trait === 'bounce') bounceBonus += 0.18 * k;
    else if (role.trait === 'inspire') dashCdMul -= 0.10 * k;
  }

  const combo = adjacent(team, 4, 6);
  if (combo) {
    atk += 0.05;
    guard += 0.05;
  }

  return {
    atk: Math.min(0.8, atk),
    guard: Math.min(0.45, guard),
    heal,
    combo,
    mass: 1.0 + massBonus,
    dashSpd: 1.0 + dashSpdBonus,
    dashCd: Math.max(0.32, 0.58 * dashCdMul),
    bounce: 0.86 + bounceBonus,
    fitCount,
    totalCount,
    traits
  };
}

function menu() {
  const cmds = [];
  if (slots.some(x => x)) {
    cmds.push({ kind: 'fight', name: 'Start Battle' });
  }
  if (slots.every(x => x !== null)) return cmds;
  return [
    ...cmds,
    ...teamRoleIds.filter(id => !slots.includes(id))
      .map(id => ({ kind: 'role', id, name: R[id].name }))
  ];
}

function say(s, showOnStage = true) {
  notice = showOnStage ? s : '';
  noticeUntil = performance.now() + 2600;
  const statusEl = document.getElementById('status');
  if (statusEl) statusEl.textContent = s;
}

function start() {
  rush = 0;
  rushStart = performance.now();
  opponentSips = 0;
  nextOpponentSipAt = rushStart + 510;
  lastPlayerSipAt = -Infinity;
  lastOpponentSipAt = -Infinity;
  slots = [null, null, null, null];
  cursor = 0;
  slotCursor = 0;
  selected = null;
  challengeEnabled = false;
  challengeChoice = false;
  matchRecorded = false;
  rushHeldCodes.clear();
  state = 'rush';
  phaseAt = rushStart;
  say('Milk Rush. Tap the screen or press Shift for 10 seconds. Each sip adds 2 base HP.');
}

function milkHealth(sips) {
  return 1200 + Math.min(sips, 100) * 2;
}

function updateOpponentSips(now) {
  if (net.active) return;
  const deadline = rushStart + RUSH_DURATION_MS;
  while (nextOpponentSipAt <= now && nextOpponentSipAt < deadline) {
    // The player gets the bottle first if their pull has just started.
    if (nextOpponentSipAt >= lastPlayerSipAt && nextOpponentSipAt < lastPlayerSipAt + 85) {
      nextOpponentSipAt = lastPlayerSipAt + 85;
      continue;
    }
    lastOpponentSipAt = nextOpponentSipAt;
    nextOpponentSipAt += OPPONENT_SIP_INTERVALS[opponentSips % OPPONENT_SIP_INTERVALS.length];
    opponentSips++;
  }
}

function finishRush(now = performance.now()) {
  updateOpponentSips(now);
  const isNewRecord = progressStore.recordRush(rush);
  state = 'challenge';
  rushHeldCodes.clear();
  phaseAt = now;
  const recTxt = isNewRecord && rush > 0 ? ' (new record!)' : '';
  say(`${rush} sips${recTxt}. Try Milk Frog Awakening or go straight to the draft.`, false);
}

function confirmChallenge(accept) {
  if (state !== 'challenge' || performance.now() - phaseAt < PHASE_GUARD_MS) return;
  SFX.confirm();
  if (accept && rush < 100) {
    start();
    return;
  }
  challengeEnabled = accept;
  enterTeam();
}

function enterTeam() {
  slots = [null, null, null, null];
  cursor = 0;
  selected = null;
  state = 'team';
  phaseAt = performance.now();
  say(`Draft your team. ${rush} sips, ${milkHealth(rush)} base HP.`, false);
}

function choose() {
  const opts = menu();
  const o = opts[cursor % opts.length];
  if (!o) return;
  if (o.kind === 'fight') {
    SFX.confirm();
    beginBattle();
    return;
  }
  const firstEmpty = slots.findIndex(x => x == null);
  if (firstEmpty < 0) return;
  selected = o.id;
  ensureRoleImage(selected);
  slotCursor = firstEmpty;
  state = 'position';
  SFX.confirm();
}

function cyclePosition() {
  for (let offset = 1; offset < slots.length; offset++) {
    const next = (slotCursor + offset) % slots.length;
    if (slots[next] != null) continue;
    slotCursor = next;
    SFX.tick();
    break;
  }
}

function place() {
  if (selected == null) return;
  if (slots[slotCursor] != null) {
    say('This slot is taken. Pick an open slot.');
    return;
  }
  slots[slotCursor] = selected;
  const placedName = R[selected].name;
  const fit = isSlotFit(selected, slotCursor);
  selected = null;
  state = 'team';
  const nextRoleIdx = slots.every(x => x != null) ? 0 : menu().findIndex(x => x.kind === 'role');
  cursor = nextRoleIdx >= 0 ? nextRoleIdx : 0;

  if (awake()) {
    ensureRoleImage(0);
    SFX.awake();
    say('★ Milk Frog awakened and will join the fight! ★');
  } else {
    SFX.seat();
    say(`Placed ${placedName} at ${POS[slotCursor].name} (${fit ? '✓ 100% fit' : '△ 50% fit'})`);
  }
}

function fighter(team, baby = false, side = 'self', babyMult = null) {
  const st = stats(team);
  const mult = baby ? (babyMult != null ? babyMult : 10) : 1;
  const max = milkHealth(side === 'self' ? rush : opponentSips) * mult;
  const startX = side === 'self' ? ARENA_CX - 255 : ARENA_CX + 255;
  const startY = side === 'self' ? ARENA_CY + 24 : ARENA_CY - 24;
  return {
    team: team.slice(),
    st,
    baby,
    babyMult: mult,
    max,
    hp: max,
    hpGhost: max,
    x: startX,
    y: startY,
    vx: 0,
    vy: 0,
    r: baby ? 134 : 122,
    mass: st.mass * (baby && mult > 1 ? 1.8 : baby ? 1.15 : 1.0),
    angle: 0,
    omega: side === 'self' ? 7.5 : -7.5,
    dashCd: 0,
    dashBoost: 0,
    chargePower: 0,
    perfectCharge: false,
    streak: 0,
    bestStreak: 0,
    perfectHits: 0,
    squash: 0,
    trail: [],
    shock: 0,
    blink: 0,
    shieldFlash: 0,
    healFlash: 0,
    healTick: 0,
    damage: 0,
    blocked: 0,
    healed: 0,
    comboHits: 0,
    attacks: 0,
    clashes: 0,
    skillProcs: 0
  };
}

function beginBattle() {
  if (!slots.some(x => x != null)) {
    say('Place at least one fighter before starting.');
    return;
  }
  if (net.active) {
    readyOnline();
    return;
  }
  const foeTeam = [2, 9, 4, 6];
  for (const id of [...slots, ...foeTeam]) {
    if (id != null) ensureRoleImage(id);
  }
  const enemy = fighter(foeTeam, false, 'enemy', 1);
  const isAwake = awake();
  if (isAwake) ensureRoleImage(0);
  matchRecorded = false;
  cam.trauma = 0;
  play = {
    self: fighter(slots, isAwake, 'self', isAwake ? 10 : 1),
    enemy,
    elapsed: 0,
    nextAI: 1.15,
    hitCd: 0,
    hitstop: 0,
    fx: [],
    particles: [],
    rings: [],
    ended: false,
    endReason: ''
  };
  state = 'battle';
  phaseAt = performance.now();
  say(isAwake ? 'Milk Frog awakened · 10× HP and attack' : 'Tap to dash. Hold to charge. Release in the gold zone.', isAwake);
}

function applyDash(attacker, target, power, perfect = false) {
  const p = clamp(power, 0, 1);
  const dx = target.x - attacker.x;
  const dy = target.y - attacker.y;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = dx / dist;
  const ny = dy / dist;
  const tx = -ny;
  const ty = nx;
  const curve = p < 0.25 ? 0.08 : 0.025;
  const perfBoost = perfect ? 1.20 : 1.0;
  const impulse = (430 + p * 460) * attacker.st.dashSpd * perfBoost;
  attacker.vx += (nx + tx * curve) * impulse;
  attacker.vy += (ny + ty * curve) * impulse * 0.72;
  attacker.omega = Math.sign(attacker.omega || 1) * Math.min(22, Math.abs(attacker.omega) + 4 + p * 7 + (perfect ? 3 : 0));
  attacker.dashBoost = 0.50 + p * 0.35 + (perfect ? 0.15 : 0);
  attacker.chargePower = p;
  attacker.perfectCharge = !!perfect;
  attacker.dashCd = attacker.st.dashCd * (1 + p * 0.32);
  attacker.squash = Math.max(attacker.squash, 0.35 + p * 0.35);
  attacker.attacks++;
}

function spawnClashVfx(particles, rings, cx, cy, intensity, isLarge = false) {
  rings.push({
    x: cx,
    y: cy,
    r: 16,
    maxR: 95 + intensity * 85 + (isLarge ? 35 : 0),
    life: isLarge ? 0.42 : 0.34,
    maxLife: isLarge ? 0.42 : 0.34,
    color: isLarge ? '#fff49c' : intensity > 0.6 ? '#ffe082' : '#fff2d0'
  });
  const count = (isLarge ? 18 : 8) + Math.round(intensity * 12);
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 120 + Math.random() * (220 + intensity * 240);
    particles.push({
      x: cx,
      y: cy,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd * 0.7 - 55,
      size: 4 + Math.random() * (isLarge ? 7 : 5),
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 15,
      life: 0.35 + Math.random() * 0.35,
      maxLife: 0.7,
      color: i % 3 === 0 ? '#ffd87a' : i % 3 === 1 ? '#d89b56' : '#fff5d6'
    });
  }
}

function resolveCollision(a, b, nx, ny, impactSpeed, preA = null, preB = null) {
  const cx = (a.x + b.x) * 0.5;
  const cy = (a.y + b.y) * 0.5;
  const appA = preA != null ? preA : Math.max(0, a.vx * nx + a.vy * ny);
  const appB = preB != null ? preB : Math.max(0, -(b.vx * nx + b.vy * ny));
  const aDrive = appA * 1.15 + (a.dashBoost > 0 ? 280 : 0) + impactSpeed * 0.25;
  const bDrive = appB * 1.15 + (b.dashBoost > 0 ? 280 : 0) + impactSpeed * 0.25;
  const intensity = clamp(impactSpeed / 520, 0.15, 1);

  if (aDrive > bDrive * 1.15) {
    a.streak = Math.min(5, (a.streak || 0) + 1);
    a.bestStreak = Math.max(a.bestStreak || 0, a.streak);
    b.streak = 0;
  } else if (bDrive > aDrive * 1.15) {
    b.streak = Math.min(5, (b.streak || 0) + 1);
    b.bestStreak = Math.max(b.bestStreak || 0, b.streak);
    a.streak = 0;
  }

  let isLargeTier = false;

  function applyContactDamage(attacker, target, drive, isSelfAttacker) {
    const speedFactor = clamp(drive / 320, 0.35, 2.2);
    const powerBonus = attacker.dashBoost > 0 ? attacker.chargePower * 34 : 0;
    const streakMul = 1 + Math.max(0, (attacker.streak || 1) - 1) * 0.06;
    let raw = (26 * speedFactor + powerBonus) * (1 + attacker.st.atk) * streakMul * attacker.babyMult;
    let tag = '';
    const traits = attacker.st.traits || {};

    if (attacker.dashBoost > 0 && attacker.perfectCharge) {
      raw *= 1.25;
      attacker.perfectHits = (attacker.perfectHits || 0) + 1;
      attacker.skillProcs++;
      tag = '★ PERFECT!';
      isLargeTier = true;
    } else if (attacker.dashBoost > 0 && attacker.chargePower >= 0.45 && traits.heavy) {
      raw *= 1.22;
      attacker.skillProcs++;
      tag = 'PUNCH!';
      isLargeTier = true;
    } else if (speedFactor >= 1.35 && traits.crit) {
      raw *= 1.16;
      attacker.skillProcs++;
      tag = 'WING CRIT!';
      isLargeTier = true;
    } else if (attacker.dashBoost > 0 && traits.leap) {
      raw *= 1.14;
      attacker.skillProcs++;
      tag = 'LEAP!';
    } else if (attacker.baby) {
      tag = 'FROG BASH!';
      isLargeTier = true;
    }

    const blocked = raw * target.st.guard;
    const dmg = Math.max(1, raw - blocked);
    target.hp = Math.max(0, target.hp - dmg);
    attacker.damage += dmg;
    attacker.clashes++;
    if (attacker.st.combo) attacker.comboHits++;
    target.blocked += blocked;
    attacker.shock = 1;
    target.blink = 1;
    attacker.squash = Math.min(1, (attacker.squash || 0) + 0.55);
    target.squash = Math.min(1, (target.squash || 0) + 0.80);

    if (blocked >= 6 && (target.st.traits?.shield || target.st.traits?.ear_guard)) {
      target.shieldFlash = 1;
      target.skillProcs++;
      SFX.shield();
    }

    if (target.st.traits?.counter && dmg >= 14 && target.hp > 0) {
      const cdmg = dmg * 0.22 * target.st.traits.counter;
      attacker.hp = Math.max(0, attacker.hp - cdmg);
      target.damage += cdmg;
      target.skillProcs++;
      pushFx(play.fx, {
        x: attacker.x,
        y: attacker.y - 114,
        life: 0.82,
        maxLife: 0.82,
        text: `Counter -${Math.round(cdmg)}`,
        color: '#a8e6ff',
        big: false,
        tagKey: 'counter'
      });
    }

    if (traits.chase && attacker.dashBoost > 0) {
      attacker.dashCd = Math.max(0.15, attacker.dashCd * 0.78);
      attacker.skillProcs++;
    }

    attacker.chargePower = 0;
    attacker.perfectCharge = false;
    attacker.dashBoost = 0;

    // P1-1: Lift impact readout cleanly above the spinning-top silhouettes & coalesce duplicates
    const streakTxt = isSelfAttacker && attacker.streak >= 2 ? ` ×${attacker.streak}` : '';
    pushFx(play.fx, {
      x: cx,
      y: cy - (isSelfAttacker ? 142 : 78),
      life: isLargeTier ? 0.98 : 0.85,
      maxLife: isLargeTier ? 0.98 : 0.85,
      text: `${tag}${streakTxt} -${Math.round(dmg)}`.trim(),
      color: isLargeTier && isSelfAttacker ? '#fff59c' : isSelfAttacker ? '#ffe998' : '#ffb4a2',
      big: isLargeTier,
      tagKey: isSelfAttacker ? 'hit_self' : 'hit_enemy'
    });
  }

  applyContactDamage(a, b, aDrive, true);
  if (b.hp > 0) applyContactDamage(b, a, bDrive, false);

  spawnClashVfx(play.particles, play.rings, cx, cy, intensity, isLargeTier);
  cam.addTrauma(isLargeTier ? 0.68 : 0.28 + intensity * 0.28);
  if (isLargeTier) play.hitstop = Math.max(play.hitstop, 0.08);
  else if (intensity > 0.5) play.hitstop = Math.max(play.hitstop, 0.045);
  SFX.clash(intensity, Math.max(a.streak || 1, b.streak || 1));

  if (a.hp <= 0 || b.hp <= 0) {
    play.ended = true;
    play.endReason = 'ko';
    state = 'end';
    phaseAt = performance.now();
    cam.addTrauma(0.85);
    const out = getOutcome(a, b);
    if (!matchRecorded) {
      matchRecorded = true;
      progressStore.recordMatch(a.team, a.baby, out);
    }
    SFX.result(out);
  }
}

function stepSoloPhysics(dt) {
  if (!play || play.ended) return;
  if (play.hitstop > 0) {
    play.hitstop = Math.max(0, play.hitstop - dt);
    return;
  }

  play.elapsed += dt;
  const a = play.self;
  const b = play.enemy;

  for (const [f, opp, dir] of [[a, b, 1], [b, a, -1]]) {
    if (f.st.heal > 0) {
      const v = Math.min(f.max - f.hp, f.st.heal * dt);
      f.hp += v;
      f.healed += v;
      f.healTick += dt;
      if (f.healTick >= 4.0) {
        f.healTick -= 4.0;
        if (v > 0) {
          f.healFlash = 1;
          f.skillProcs++;
          pushFx(play.fx, {
            x: f.x,
            y: f.y - 104,
            life: 0.9,
            maxLife: 0.9,
            text: `+${Math.round(f.st.heal * 4)} Heal`,
            color: '#9ef0b8',
            big: false,
            tagKey: 'heal'
          });
          SFX.heal();
        }
      }
    }

    f.dashCd = Math.max(0, f.dashCd - dt);
    f.dashBoost = Math.max(0, f.dashBoost - dt);
    f.shock = Math.max(0, f.shock - dt * 2.8);
    f.blink = Math.max(0, f.blink - dt * 3.2);
    f.shieldFlash = Math.max(0, f.shieldFlash - dt * 2.5);
    f.healFlash = Math.max(0, f.healFlash - dt * 1.8);
    f.squash = Math.max(0, (f.squash || 0) - dt * 5.2);

    if (f.hpGhost > f.hp) {
      f.hpGhost = Math.max(f.hp, f.hpGhost - f.max * 0.45 * dt);
    } else {
      f.hpGhost = f.hp;
    }

    const cxDx = ARENA_CX - f.x;
    const cxDy = ARENA_CY - f.y;
    const oppDx = opp.x - f.x;
    const oppDy = opp.y - f.y;
    const oppD = Math.hypot(oppDx, oppDy) || 1;
    const ax = cxDx * 0.55 + (oppDx / oppD) * 95 + (-oppDy / oppD) * 32 * dir;
    const ay = cxDy * 0.85 + (oppDy / oppD) * 68 + (oppDx / oppD) * 20 * dir;

    f.vx += ax * dt;
    f.vy += ay * dt;

    const damp = Math.exp(-1.55 * dt);
    f.vx *= damp;
    f.vy *= damp;

    const spd = Math.hypot(f.vx, f.vy);
    if (spd > 980) {
      const s = 980 / spd;
      f.vx *= s;
      f.vy *= s;
    }

    if (spd > 320 || f.dashBoost > 0) {
      f.trail.push({ x: f.x, y: f.y, life: 0.18 });
      if (f.trail.length > 5) f.trail.shift();
    }
    for (const tr of f.trail) tr.life -= dt;
    f.trail = f.trail.filter(tr => tr.life > 0);

    f.x += f.vx * dt;
    f.y += f.vy * dt;

    const baseOmega = 7.2 * dir;
    f.omega += (baseOmega - f.omega) * Math.min(1, dt * 1.8);
    f.angle += f.omega * dt;

    const ex = (f.x - ARENA_CX) / (ARENA_RX - f.r * 0.45);
    const ey = (f.y - ARENA_CY) / (ARENA_RY - f.r * 0.25);
    const er = Math.hypot(ex, ey);
    if (er > 1) {
      f.x = ARENA_CX + (ex / er) * (ARENA_RX - f.r * 0.45);
      f.y = ARENA_CY + (ey / er) * (ARENA_RY - f.r * 0.25);
      const bnx = ex / er;
      const bny = ey / er;
      const vn = f.vx * bnx + f.vy * bny;
      if (vn > 0) {
        f.vx -= 1.65 * vn * bnx;
        f.vy -= 1.65 * vn * bny;
      }
    }
  }

  play.nextAI -= dt;
  if (play.nextAI <= 0 && !play.ended && b.dashCd <= 0) {
    const power = Math.random() < 0.32 ? 0.68 : 0.08;
    applyDash(b, a, power, false);
    play.nextAI = 1.15 + Math.random() * 0.85;
  }

  play.hitCd = Math.max(0, play.hitCd - dt);
  const dx = b.x - a.x;
  const dy = (b.y - a.y) * 1.35;
  const dist = Math.hypot(dx, dy);
  const minDist = (a.r + b.r) * 0.84;

  if (dist < minDist && dist > 1e-4) {
    const nx = dx / dist;
    const ny = dy / dist;
    const overlap = minDist - dist;
    const invMa = 1 / a.mass;
    const invMb = 1 / b.mass;
    const invSum = invMa + invMb;

    a.x -= nx * overlap * (invMa / invSum);
    a.y -= (ny / 1.35) * overlap * (invMa / invSum);
    b.x += nx * overlap * (invMb / invSum);
    b.y += (ny / 1.35) * overlap * (invMb / invSum);

    const preA = Math.max(0, a.vx * nx + a.vy * ny);
    const preB = Math.max(0, -(b.vx * nx + b.vy * ny));
    const rvx = b.vx - a.vx;
    const rvy = b.vy - a.vy;
    const vn = rvx * nx + rvy * ny;

    if (vn < 0) {
      const restitution = Math.min(1.22, (a.st.bounce + b.st.bounce) * 0.52);
      const j = Math.max(110, (-(1 + restitution) * vn) / invSum);
      a.vx -= j * invMa * nx;
      a.vy -= j * invMa * ny * 0.8;
      b.vx += j * invMb * nx;
      b.vy += j * invMb * ny * 0.8;

      if (play.hitCd <= 0) {
        play.hitCd = 0.20;
        resolveCollision(a, b, nx, ny, Math.abs(vn), preA, preB);
      }
    }
  }

  if (play.elapsed >= MATCH_DURATION && !play.ended) {
    play.ended = true;
    play.endReason = 'timeout';
    state = 'end';
    phaseAt = performance.now();
    const out = getOutcome(a, b);
    if (!matchRecorded) {
      matchRecorded = true;
      progressStore.recordMatch(a.team, a.baby, out);
    }
    SFX.result(out);
  }
}

function getOutcome(a, b) {
  const ra = a.hp / a.max;
  const rb = b.hp / b.max;
  if (Math.abs(ra - rb) < 1e-6) return 'draw';
  return ra > rb ? 'win' : 'lose';
}

function tap() {
  if (state === 'welcome') {
    const opts = homeOptions();
    if (opts.length === 1 && opts[0] === 'Solo') {
      SFX.confirm();
      start();
    } else {
      welcomeChoice = (welcomeChoice + 1) % opts.length;
      SFX.tick();
    }
  } else if (state === 'rush') {
    const now = performance.now();
    if (now >= rushStart + RUSH_DURATION_MS) {
      finishRush(now);
      return;
    }
    updateOpponentSips(now);
    rush++;
    lastPlayerSipAt = now;
    SFX.rushTap(rush);
    if (rush === 25 || rush === 50 || rush === 75 || rush === 100) {
      const step = rush / 25;
      SFX.milestone(step);
    }
  } else if (state === 'challenge') {
    challengeChoice = !challengeChoice;
    SFX.tick();
  } else if (state === 'team' && menu().length > 1) {
    cursor = (cursor + 1) % menu().length;
    SFX.tick();
  } else if (state === 'position') {
    cyclePosition();
  } else if (state === 'battle') {
    doAttack(0, false);
  } else if (state === 'waiting' && net.role === 'host') {
    copyInvite();
  } else if (state === 'end') {
    if (net.active) {
      requestRematch();
    } else {
      restart();
    }
  }
}

function hold(ms) {
  if (state === 'welcome') {
    SFX.confirm();
    if (homeOptions()[welcomeChoice] === 'Solo') start();
    else joinRoom();
    return;
  }
  if (state === 'rush') {
    return;
  }
  if (state === 'challenge') {
    confirmChallenge(challengeChoice);
    return;
  }
  if (state === 'team') {
    choose();
    return;
  }
  if (state === 'position') {
    place();
    return;
  }
  if (state === 'battle') {
    const perfect = ms >= PERFECT_CHARGE_MIN_MS && ms <= PERFECT_CHARGE_MAX_MS;
    const power = clamp((ms - HOLD_MS) / (MAX_CHARGE_MS - HOLD_MS), 0.2, 1);
    doAttack(power, perfect);
    return;
  }
  if (state === 'waiting' || state === 'connecting') {
    SFX.undo();
    restart();
    say('Left the room and returned to the menu.');
    return;
  }
  if (state === 'end') {
    restart();
  }
}

// P0-1: Unified press/release/cancel state machine shared by Keyboard Shift & Pointer Events
function pressDown(code) {
  if (!assetsReady) return;
  const now = performance.now();
  if (state === 'rush') {
    if (rushHeldCodes.has(code)) return;
    rushHeldCodes.add(code);
    tap();
    return;
  }
  if ((state === 'challenge' || state === 'team' || state === 'end') && now - phaseAt < PHASE_GUARD_MS) return;
  if (down) return;
  down = true;
  downAt = now;
  downCode = code;
  downPhase = state;
}

function pressUp(code) {
  if (rushHeldCodes.has(code)) {
    rushHeldCodes.delete(code);
  }
  if (!down || code !== downCode) return;
  const ms = performance.now() - downAt;
  down = false;
  if (downPhase === 'rush' || downPhase !== state) return;
  if (ms >= HOLD_MS) hold(ms);
  else tap();
}

function pressCancel(code) {
  if (code) rushHeldCodes.delete(code);
  else rushHeldCodes.clear();
  if (!code || code === downCode) {
    down = false;
    downCode = '';
    downPhase = '';
  }
}

window.addEventListener('keydown', e => {
  if (e.key !== 'Shift' || e.repeat) return;
  e.preventDefault();
  pressDown(e.code || 'Shift');
});

window.addEventListener('keyup', e => {
  if (e.key !== 'Shift') return;
  e.preventDefault();
  pressUp(e.code || 'Shift');
});

window.addEventListener('blur', () => pressCancel());

// Wire real DOM touch/mouse buttons & canvas pointer events cleanly (zero double-firing!)
const controlButtons = {
  btnPrimary: document.getElementById('btn-primary'),
  btnSecondary: document.getElementById('btn-secondary'),
  btnExtra: document.getElementById('btn-extra')
};

function bindTouchControls() {
  if (C && typeof C.addEventListener === 'function') {
    C.addEventListener('pointerdown', e => {
      if (!assetsReady) return;
      e.preventDefault();
      if (state === 'welcome') {
        SFX.confirm();
        if (homeOptions()[welcomeChoice] === 'Solo') start();
        else joinRoom();
        return;
      }
      if (state === 'end') {
        if (performance.now() - phaseAt < PHASE_GUARD_MS) return;
        if (net.active) requestRematch();
        else restart();
        return;
      }
      const code = 'canvas_' + (e.pointerId ?? 0);
      try { C.setPointerCapture?.(e.pointerId); } catch (_) {}
      pressDown(code);
    });
    C.addEventListener('pointerup', e => {
      e.preventDefault();
      pressUp('canvas_' + (e.pointerId ?? 0));
    });
    C.addEventListener('pointercancel', e => pressCancel('canvas_' + (e.pointerId ?? 0)));
    C.addEventListener('lostpointercapture', e => pressCancel('canvas_' + (e.pointerId ?? 0)));
  }

  const bp = controlButtons.btnPrimary;
  if (bp && typeof bp.addEventListener === 'function') {
    bp.addEventListener('pointerdown', e => {
      if (!assetsReady) return;
      e.preventDefault();
      if (state === 'welcome') {
        SFX.confirm();
        start();
        return;
      }
      if (state === 'team') {
        if (performance.now() - phaseAt < PHASE_GUARD_MS) return;
        choose();
        return;
      }
      if (state === 'position') {
        place();
        return;
      }
      if (state === 'end') {
        if (performance.now() - phaseAt < PHASE_GUARD_MS) return;
        if (net.active) requestRematch();
        else restart();
        return;
      }
      if (state === 'waiting' && net.role === 'host') {
        copyInvite();
        return;
      }
      // Rush & Battle use authentic unified pressDown/pressUp (supports tap dash & 0.65-0.95s perfect charge!)
      const code = 'btn_' + (e.pointerId ?? 0);
      try { bp.setPointerCapture?.(e.pointerId); } catch (_) {}
      pressDown(code);
    });
    const endPrimary = e => {
      e.preventDefault();
      pressUp('btn_' + (e.pointerId ?? 0));
    };
    const cancelPrimary = e => {
      pressCancel('btn_' + (e.pointerId ?? 0));
    };
    bp.addEventListener('pointerup', endPrimary);
    bp.addEventListener('pointercancel', cancelPrimary);
    bp.addEventListener('lostpointercapture', cancelPrimary);
  }

  const bs = controlButtons.btnSecondary;
  if (bs && typeof bs.addEventListener === 'function') {
    bs.addEventListener('pointerdown', e => {
      if (!assetsReady) return;
      e.preventDefault();
      if (state === 'team') {
        if (performance.now() - phaseAt < PHASE_GUARD_MS) return;
        tap();
      } else if (state === 'position') {
        tap();
      } else if (state === 'waiting' || state === 'connecting') {
        SFX.undo();
        restart();
        say('Left the room and returned to the menu.');
      } else if (state === 'end' && net.active) {
        restart();
      } else if (state === 'end' && performance.now() - phaseAt >= PHASE_GUARD_MS) {
        enterTeam();
      }
    });
  }

  const be = controlButtons.btnExtra;
  if (be && typeof be.addEventListener === 'function') {
    be.addEventListener('pointerdown', e => {
      if (!assetsReady) return;
      e.preventDefault();
      if (state === 'welcome' && isLanEnabled()) {
        SFX.confirm();
        joinRoom();
      } else if (state === 'team' && slots.some(x => x != null)) {
        SFX.confirm();
        beginBattle();
      } else if (state === 'position') {
        selected = null;
        state = 'team';
        SFX.undo();
      }
    });
  }
}
bindTouchControls();

// Drawing helpers
function txt(t, x, y, size = 28, color = '#fff9e9', align = 'left', weight = 700, maxWidth) {
  ctx.font = `${weight} ${size}px system-ui, 'Microsoft YaHei', 'PingFang SC', sans-serif`;
  ctx.textAlign = align;
  ctx.fillStyle = color;
  if (maxWidth === undefined) ctx.fillText(t, x, y);
  else ctx.fillText(t, x, y, maxWidth);
}

function impactFont(size) {
  return `850 ${size}px system-ui, 'Microsoft YaHei', 'PingFang SC', sans-serif`;
}

function drawImpactLabel(text, x, y, size, color, maxWidth) {
  ctx.save();
  ctx.font = impactFont(size);
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#10212c';
  ctx.lineWidth = Math.max(2.5, size * .105);
  ctx.strokeText(text, x, y, maxWidth);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y, maxWidth);
  ctx.restore();
}

function drawRoleFallback(id, x, y, w, h) {
  const cx = x + w / 2;
  const cy = y + h * 0.62;
  const r = Math.min(w, h) * 0.34;
  ctx.save();
  ctx.fillStyle = id === 0 ? '#ffd24c' : id === 4 ? '#f48fb1' : '#f7c85c';
  ctx.strokeStyle = '#4e2e16';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  txt(R[id]?.name || '?', cx, cy + 7, Math.max(15, Math.round(r * 0.55)), '#3b2110', 'center', 800);
  ctx.restore();
}

function imgFit(im, x, y, w, h, fallbackId = null) {
  if (!im?.complete || !im.naturalWidth) {
    if (fallbackId != null) drawRoleFallback(fallbackId, x, y, w, h);
    return;
  }
  const scale = Math.min(w / im.naturalWidth, h / im.naturalHeight);
  const dw = im.naturalWidth * scale;
  const dh = im.naturalHeight * scale;
  ctx.drawImage(im, x + (w - dw) / 2, y + (h - dh), dw, dh);
}

function background() {
  ctx.clearRect(0, 0, W, H);
}

// Geometry measured in the shared 840×712 artwork.
const rotorArt = {
  width: 840, height: 712,
  deckX: 421, deckY: 323, tipY: 704,
  rimX: 410, rimY: 181,
  hubOutline: 'M 380 31 C 380 15 401 7 420 7 C 440 7 463 14 463 30 L 462 75 Q 473 87 464 97 C 505 103 536 123 542 149 L 542 193 Q 536 221 492 233 L 490 314 Q 491 341 421 343 Q 350 342 352 314 L 352 232 Q 302 224 301 192 L 302 151 C 303 122 337 108 381 97 Q 374 89 380 77 Z'
};

// Normalized foot anchors of the existing role sprites, in role ID order.
const roleFeet = [
  [.490, .983], [.429, .950], [.504, .981], [.435, .980],
  [.491, .983], [.498, .982], [.504, .906], [.499, .982],
  null, [.592, .948], [.491, .986], [.601, .964],
  [.469, .985], [.498, .983], [.497, .985], [.539, .983], [.482, .980]
];

function rotorFrame(w) {
  const sx = (w * 0.83) / (rotorArt.rimX * 2);
  const sy = sx * 0.92;
  const tipY = w * 0.26;
  const top = tipY - rotorArt.tipY * sy;
  return {
    sx, sy, tipY, top,
    left: -rotorArt.deckX * sx,
    axleY: top + rotorArt.deckY * sy,
    rx: rotorArt.rimX * sx,
    ry: rotorArt.rimY * sy
  };
}

function drawContactShadow(x, y, rx, ry, opacity) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  shadow.addColorStop(0, `rgba(39, 19, 8, ${opacity})`);
  shadow.addColorStop(0.55, `rgba(39, 19, 8, ${opacity * 0.52})`);
  shadow.addColorStop(1, 'rgba(39, 19, 8, 0)');
  ctx.fillStyle = shadow;
  ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
  ctx.restore();
}

function drawRotorHub(image, frame, w) {
  if (image) {
    rotorArt.hubPath ??= new Path2D(rotorArt.hubOutline);
    ctx.save();
    ctx.translate(frame.left, frame.top);
    ctx.scale(frame.sx, frame.sy);
    ctx.clip(rotorArt.hubPath);
    ctx.drawImage(image, 0, 0, rotorArt.width, rotorArt.height);
    ctx.restore();
    return;
  }

  ctx.fillStyle = '#8a6548';
  ctx.fillRect(-w * 0.066, frame.axleY - w * 0.10, w * 0.132, w * 0.10);
  ctx.fillStyle = '#b3a596';
  ctx.beginPath();
  ctx.ellipse(0, frame.axleY - w * 0.10, w * 0.070, w * 0.024, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawSteelRod(a, b, w) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  if (length < 1) return;
  const diameter = Math.max(2.4, w * 0.0155);

  ctx.save();
  ctx.translate(a.x, a.y - w * 0.002);
  ctx.rotate(Math.atan2(dy, dx));
  const steel = ctx.createLinearGradient(0, -diameter * 0.5, 0, diameter * 0.5);
  steel.addColorStop(0, '#706357');
  steel.addColorStop(0.22, '#ebddc4');
  steel.addColorStop(0.49, '#aba59d');
  steel.addColorStop(0.85, '#66594d');
  steel.addColorStop(1, '#403128');
  ctx.fillStyle = steel;
  ctx.shadowColor = 'rgba(43, 22, 10, .46)';
  ctx.shadowOffsetY = diameter * 0.47;
  ctx.shadowBlur = diameter * 0.50;
  ctx.fillRect(0, -diameter * 0.5, length, diameter);
  ctx.restore();
}

function drawRotorSeat(pad, w, selected) {
  const rx = w * 0.064;
  const ry = w * 0.026;
  const thickness = Math.max(1.6, w * 0.007);
  drawContactShadow(pad.x - rx * 0.18, pad.y + ry * 0.45, rx * 1.4, ry * 1.6, 0.52);

  ctx.fillStyle = selected ? '#926024' : '#4e4339';
  ctx.beginPath();
  ctx.ellipse(pad.x, pad.y + thickness, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  const metal = ctx.createLinearGradient(0, pad.y - ry, 0, pad.y + ry);
  metal.addColorStop(0, selected ? '#f2d396' : '#b5a491');
  metal.addColorStop(0.55, selected ? '#cca064' : '#847a6f');
  metal.addColorStop(1, selected ? '#a77942' : '#6d6257');
  ctx.fillStyle = metal;
  ctx.beginPath();
  ctx.ellipse(pad.x, pad.y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  for (const side of [-1, 1]) {
    const x = pad.x + rx * 0.73 * side;
    const radius = Math.max(1.1, w * 0.008);
    ctx.fillStyle = '#54473b';
    ctx.beginPath();
    ctx.ellipse(x, pad.y + ry * 0.03, radius, radius * 0.54, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#cbbb9e';
    ctx.beginPath();
    ctx.ellipse(x, pad.y - radius * 0.14, radius * 0.83, radius * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRotorRider(pad, w, nowMs, hideUnloaded) {
  const image = assetsReady ? ensureRoleImage(pad.id) : images.roles[pad.id];
  const size = w * 0.238 * (1 + pad.depth * 0.10);
  if (!image?.complete || !image.naturalWidth) {
    if (!hideUnloaded) drawRoleFallback(pad.id, pad.x - size / 2, pad.y - size, size, size);
    return;
  }

  const [footX, footY] = roleFeet[pad.id];
  drawContactShadow(pad.x, pad.y, size * 0.24, size * 0.060, 0.64);
  ctx.save();
  ctx.translate(pad.x, pad.y);
  if (pad.angle !== undefined) {
    ctx.rotate(Math.sin(pad.angle) * 0.035 + Math.sin(nowMs * 0.0028 + pad.i) * 0.012);
  }
  const orbit = pad.angle !== undefined && assetsReady ? ensureRoleOrbit(pad.id) : null;
  const left = -size * footX;
  const top = -size * footY;
  if (orbit?.complete && orbit.naturalWidth) {
    const grid = 4;
    const frames = grid * grid;
    const angle = (Math.PI / 2 - pad.angle) / (Math.PI * 2);
    const frame = ((Math.round(angle * frames) % frames) + frames) % frames;
    const cellWidth = orbit.naturalWidth / grid;
    const cellHeight = orbit.naturalHeight / grid;
    ctx.drawImage(orbit, (frame % grid) * cellWidth, Math.floor(frame / grid) * cellHeight,
      cellWidth, cellHeight, left, top, size, size);
  } else {
    ctx.drawImage(image, left, top, size, size);
  }
  ctx.restore();
}

function drawTop(x, y, w, team, angle = 0, opts = {}) {
  const {
    baby = false,
    scale = 1,
    isEnemy = false,
    shieldFlash = 0,
    healFlash = 0,
    blink = 0,
    charging = 0,
    inPerfectWindow = false,
    squash = 0,
    tilt = 0,
    showEmptyPads = false,
    activePad = -1,
    hideUnloaded = false,
    nowMs = 0
  } = opts;
  const h = w * 0.64;
  const rotor = rotorFrame(w);
  const { axleY, tipY, rx, ry } = rotor;
  const body = isEnemy && images.rotorEnemy.complete && images.rotorEnemy.naturalWidth ? images.rotorEnemy : images.rotor;
  const image = body.complete && body.naturalWidth ? body : null;

  const sx = scale * (1 + squash * 0.16);
  const sy = scale * (1 - squash * 0.13);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sx, sy);

  // The window casts the body shadow down and left. The pin meets the table
  // at a much tighter contact shadow, independent of the spinning lean.
  drawContactShadow(-w * 0.152, tipY + w * 0.017, w * 0.50, w * 0.098, 0.40);
  drawContactShadow(-w * 0.008, tipY + w * 0.003, w * 0.092, w * 0.029, 0.64);
  if (tilt) {
    ctx.translate(0, tipY);
    ctx.rotate(tilt);
    ctx.translate(0, -tipY);
  }

  if (charging > 0) {
    ctx.save();
    ctx.strokeStyle = inPerfectWindow
      ? 'rgba(255, 252, 185, 0.96)'
      : `rgba(255, 212, 88, ${0.42 + charging * 0.48})`;
    ctx.lineWidth = inPerfectWindow ? 9 : 4.5 + charging * 3.5;
    ctx.beginPath();
    ctx.ellipse(0, h * 0.12, w * (0.51 + charging * 0.06), h * (0.23 + charging * 0.03), 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (image) {
    ctx.drawImage(image, rotor.left, rotor.top, rotorArt.width * rotor.sx, rotorArt.height * rotor.sy);
  } else {
    ctx.fillStyle = '#806954';
    ctx.beginPath();
    ctx.moveTo(-w * 0.060, axleY + ry);
    ctx.lineTo(w * 0.060, axleY + ry);
    ctx.lineTo(0, tipY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = isEnemy ? '#725f52' : '#b47d41';
    ctx.beginPath();
    ctx.ellipse(0, axleY + w * 0.020, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const pads = POS.map((slot, i) => {
    if (angle === null) {
      return { i, id: team[i], x: slot.x * rx * 1.34,
        y: axleY + slot.y * ry * 3.46, depth: slot.y / 0.17 };
    }
    const a = i * (Math.PI / 2) + angle + Math.PI * 0.25;
    const depth = Math.sin(a);
    return { i, id: team[i], angle: a, depth,
      x: Math.cos(a) * rx * 0.72, y: axleY + depth * ry * 0.72 };
  }).sort((back, front) => back.depth - front.depth);

  let frontRod;
  if (adjacent(team, 4, 6)) {
    const [a, b] = pads.filter(p => p.id === 4 || p.id === 6);
    if (b.depth < 0) drawSteelRod(a, b, w);
    else if (a.depth >= 0) frontRod = [a, b];
    else {
      const t = -a.depth / (b.depth - a.depth);
      const middle = { x: a.x + (b.x - a.x) * t, y: axleY };
      drawSteelRod(a, middle, w);
      frontRod = [middle, b];
    }
  }

  let hubDrawn = false;
  for (const p of pads) {
    if (!hubDrawn && p.depth >= 0) {
      drawRotorHub(image, rotor, w);
      if (frontRod) drawSteelRod(frontRod[0], frontRod[1], w);
      hubDrawn = true;
    }
    const occupied = isKnownRole(p.id);
    if (!occupied && (showEmptyPads || activePad === p.i)) drawRotorSeat(p, w, activePad === p.i);
    if (occupied) drawRotorRider(p, w, nowMs, hideUnloaded);
  }
  if (!hubDrawn) drawRotorHub(image, rotor, w);

  if (baby) {
    const hover = Math.sin(nowMs * 0.004) * 4;
    ctx.save();
    const grad = ctx.createRadialGradient(0, -h * 0.56 + hover, w * 0.04, 0, -h * 0.56 + hover, w * 0.27);
    grad.addColorStop(0, 'rgba(255, 228, 120, 0.58)');
    grad.addColorStop(1, 'rgba(255, 210, 80, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, -h * 0.56 + hover, w * 0.27, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    const babyIm = assetsReady ? ensureRoleImage(0) : images.roles[0];
    imgFit(babyIm, -w * 0.16, -h * 0.98 + hover, w * 0.32, h * 0.64, 0);
  }

  if (shieldFlash > 0) {
    ctx.save();
    ctx.strokeStyle = `rgba(138, 226, 255, ${shieldFlash * 0.85})`;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.08, w * 0.51, h * 0.34, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  if (healFlash > 0) {
    ctx.save();
    ctx.strokeStyle = `rgba(132, 245, 168, ${healFlash * 0.8})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.04, w * (0.44 + (1 - healFlash) * 0.15), h * (0.28 + (1 - healFlash) * 0.10), 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  if (blink > 0.35) {
    ctx.save();
    ctx.fillStyle = `rgba(255, 245, 220, ${(blink - 0.35) * 0.32})`;
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.08, w * 0.46, h * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

const openingDuration = 5.2;
const openingContact = 1.62;
const openingReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
const openingTeams = [[1, 4, 6, 3], [9, 2, 15, 7]];
let openingStartedAt = null;

function openingPose(elapsed, portrait, reducedMotion) {
  const layout = portrait
    ? { x: 747, y: 355, heading: -0.82, widths: [750, 525] }
    : { x: 1118, y: 415, heading: -0.94, widths: [518, 382] };
  const beat = reducedMotion ? 0 : elapsed % openingDuration;
  const impactAge = beat - openingContact;
  const approach = clamp((beat - 0.16) / (openingContact - 0.16), 0, 1);
  const rebound = clamp(impactAge / 2.15, 0, 1);
  const clearance = impactAge < 0 ? 1 - approach ** 2 : 1 - (1 - rebound) ** 3;
  const recoil = impactAge > 0 ? Math.sin(impactAge * 19) * Math.exp(-impactAge * 6) * 0.092 : 0;
  const lean = 0.10 * approach * (1 - approach) + recoil;

  // Both projected rims pass through the same contact point when reach is 1.
  // Motion is a welcome-screen pose, independent of the live match.
  const tops = layout.widths.map((w, index) => {
    const rim = rotorFrame(w);
    const side = index === 0 ? -1 : 1;
    const reach = 1 + clearance * (index === 0 ? 0.44 : 0.48);
    const x = layout.x + side * Math.cos(layout.heading) * rim.rx * reach;
    const deckY = layout.y + side * Math.sin(layout.heading) * rim.ry * reach;
    const angle = (index === 0 ? 0.26 : 1.4) - (reducedMotion ? 0 : side * elapsed * 2.18);
    const wobble = Math.sin(elapsed * 4.1 + index * 1.5) * 0.017 * clearance;
    return {
      x, deckY, y: deckY - rim.axleY, w, angle,
      team: openingTeams[index], isEnemy: index === 1,
      tilt: reducedMotion ? 0 : wobble - side * lean
    };
  });
  return { x: layout.x, y: layout.y, impactAge, tops };
}

function drawOpeningImpact(x, y, age) {
  const duration = 0.30;
  if (age < 0 || age >= duration) return;
  const fade = 1 - age / duration;
  ctx.save();
  ctx.translate(x, y);
  const radius = 15 + age * 50;
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
  glow.addColorStop(0, `rgba(255, 218, 157, ${fade * 0.7})`);
  glow.addColorStop(1, 'rgba(255, 218, 157, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
  for (let i = 0; i < 10; i++) {
    const heading = i * 2.399;
    const distance = 4 + age * (90 + 15 * (i % 4));
    const left = Math.cos(heading) * distance;
    const top = Math.sin(heading) * distance * 0.55 - age * 56 + age ** 2 * 190;
    ctx.globalAlpha = fade;
    ctx.fillStyle = i % 3 === 0 ? '#ffe5a9' : '#bb895b';
    ctx.fillRect(left, top, 2.5 + i % 3, 1.8);
  }
  ctx.restore();
}

function welcome(now) {
  background();
  if (!assetsReady) return;
  openingStartedAt ??= now;
  const reduceMotion = openingReducedMotion?.matches;
  const opening = openingPose((now - openingStartedAt) / 1000, portraitStage?.matches, reduceMotion);
  for (const top of opening.tops.sort((back, front) => back.deckY - front.deckY)) {
    drawTop(top.x, top.y, top.w, top.team, top.angle, {
      isEnemy: top.isEnemy, tilt: top.tilt, hideUnloaded: true, nowMs: reduceMotion ? 0 : now
    });
  }
  drawOpeningImpact(opening.x, opening.y, opening.impactAge);
}

function rushScreen(now) {
  background();
  if (now >= rushStart + RUSH_DURATION_MS) finishRush(now);
  else updateOpponentSips(now);
}

const shortLandscape = window.matchMedia?.('(min-aspect-ratio: 1 / 1) and (min-width: 600px) and (max-height: 550px)');

function teamScreen(now) {
  background();
  const portrait = portraitStage?.matches;
  const landscape = shortLandscape?.matches;
  const boardX = portrait ? 720 : 1050;
  const boardY = portrait ? 420 : landscape ? 474 : 470;
  const diameter = portrait ? 824 : landscape ? 657 : 640;

  const angle = state === 'position' || openingReducedMotion?.matches ? null : now * 0.00060;
  drawTop(boardX, boardY, diameter, slots, angle, {
    baby: awake(), showEmptyPads: true, activePad: state === 'position' ? slotCursor : -1, nowMs: now
  });
}

function framePortraitMatch() {
  const { self, enemy } = play;
  const horizontal = Math.max(Math.abs(self.x - ARENA_CX), Math.abs(enemy.x - ARENA_CX)) + 235;
  const above = ARENA_CY - Math.min(self.y, enemy.y) + 216;
  const below = Math.max(self.y, enemy.y) - ARENA_CY + 145;
  const scale = Math.max(1, Math.min(1.42, (W / 2 - 20) / horizontal,
    (ARENA_CY - 18) / above, (H - ARENA_CY - 18) / below));
  ctx.translate(ARENA_CX, ARENA_CY);
  ctx.scale(scale, scale);
  ctx.translate(-ARENA_CX, -ARENA_CY);
}

function drawBattleCallouts(effects, dt) {
  if (!effects.length) return;
  const compact = compactStage?.matches;
  const landscape = shortLandscape?.matches;
  const minBaseline = compact ? 212 : 153;
  const labels = effects.map(fx => {
    const size = compact ? (fx.big ? 54 : 44)
      : landscape ? (fx.big ? 43 : 36)
      : fx.big ? 34 : 27;
    const progress = 1 - fx.life / (fx.maxLife || 0.9);
    ctx.font = impactFont(size);
    const { actualBoundingBoxAscent: ascent, actualBoundingBoxDescent: descent } = ctx.measureText(fx.text);
    return { fx, size, ascent, descent, y: Math.max(minBaseline, fx.y - progress * 52) };
  }).sort((a, b) => a.fx.y - b.fx.y);

  if (labels.length === 2) {
    const [upper, lower] = labels;
    // Independent lifetimes can close the original lane gap as the labels move.
    const gap = upper.descent + lower.ascent + (upper.size + lower.size) * 0.06 + 8;
    upper.y = Math.max(minBaseline, Math.min(upper.y, lower.y - gap));
    lower.y = Math.max(lower.y, upper.y + gap);
  }

  for (const { fx, size, y } of labels) {
    const width = Math.min(410, (fx.x - 32) * 2, (W - fx.x - 32) * 2);
    drawImpactLabel(fx.text, fx.x, y, size, fx.color || '#ffedd0', width);
    fx.life -= dt;
  }
}

function resultStageLayout() {
  return portraitStage?.matches
    ? { rear: { x: 1036, y: 554, width: 360 }, front: { x: 695, y: 570, width: 610 } }
    : { rear: { x: 1260, y: 552, width: 310 }, front: { x: 1051, y: 620, width: 502 } };
}

function drawResultScene(now) {
  const { self, enemy } = play;
  const outcome = getOutcome(self, enemy);
  const awayInFront = outcome === 'lose';
  const { rear, front } = resultStageLayout();
  const topFrames = [rear, front];
  const fighters = awayInFront ? [self, enemy] : [enemy, self];
  const age = Math.max(0, now - phaseAt);
  const motion = !openingReducedMotion?.matches;
  for (let i = 0; i < fighters.length; i++) {
    const transform = i === 1 && outcome !== 'draw';
    const fade = transform ? (motion ? clamp(1 - (age - 45) / 440, 0, 1) : 0) : 1;
    if (fade <= 0) continue;
    const fighter = fighters[i];
    const top = topFrames[i];
    ctx.save();
    ctx.globalAlpha *= fade;
    drawTop(top.x, top.y, top.width * (transform ? .4 + .6 * fade : 1), fighter.team, null, {
      baby: fighter.baby,
      isEnemy: fighter === enemy,
      nowMs: motion ? now : 0
    });
    ctx.restore();
  }
}

function battleScreen(now, dt) {
  if (state === 'battle' && !net.active) {
    const steps = 2;
    const subDt = dt / steps;
    for (let s = 0; s < steps; s++) {
      stepSoloPhysics(subDt);
    }
  } else if (net.active && play) {
    for (const f of [play.self, play.enemy]) {
      if (f.hpGhost > f.hp) f.hpGhost = Math.max(f.hp, f.hpGhost - f.max * 0.45 * dt);
      else f.hpGhost = f.hp;
      f.squash = Math.max(0, (f.squash || 0) - dt * 5.2);
    }
  }

  background();

  const fighting = state === 'battle';
  if (!fighting) {
    drawResultScene(now);
    return;
  }
  const shakeOff = cam.step(dt);
  ctx.save();
  if (compactStage?.matches) framePortraitMatch();
  ctx.translate(shakeOff.x, shakeOff.y);

  drawContactShadow(ARENA_CX, ARENA_CY + 26, ARENA_RX * 1.04, ARENA_RY, 0.08);

  const a = play.self;
  const b = play.enemy;

  const battleChargeMs = down && downPhase === 'battle' ? now - downAt : 0;
  const chargingPct = clamp(battleChargeMs / MAX_CHARGE_MS, 0, 1);
  const inPerfectWindow = battleChargeMs >= PERFECT_CHARGE_MIN_MS && battleChargeMs <= PERFECT_CHARGE_MAX_MS;

  const renderList = [
    { f: a, isEnemy: false, charging: chargingPct, inPerfectWindow },
    { f: b, isEnemy: true, charging: 0, inPerfectWindow: false }
  ].sort((u, v) => u.f.y - v.f.y);

  for (const item of renderList) {
    const f = item.f;
    const depthScale = clamp(0.76 + ((f.y - (ARENA_CY - ARENA_RY)) / (ARENA_RY * 2)) * 0.34, 0.72, 1.12);
    const drawW = (f.baby ? 430 : 395) * depthScale;
    drawTop(f.x, f.y, drawW, f.team, f.angle, {
      baby: f.baby,
      isEnemy: item.isEnemy,
      shieldFlash: f.shieldFlash,
      healFlash: f.healFlash,
      blink: f.blink,
      charging: item.charging,
      inPerfectWindow: item.inPerfectWindow,
      squash: f.squash || 0,
      tilt: openingReducedMotion?.matches ? 0 : clamp(f.vx / 12000, -0.045, 0.045),
      nowMs: now
    });
  }

  for (const ring of play.rings || []) {
    const t = 1 - ring.life / ring.maxLife;
    const rad = ring.r + (ring.maxR - ring.r) * t;
    ctx.save();
    ctx.strokeStyle = ring.color;
    ctx.globalAlpha = Math.max(0, ring.life / ring.maxLife);
    ctx.lineWidth = 5 * (1 - t) + 1;
    ctx.beginPath();
    ctx.ellipse(ring.x, ring.y, rad, rad * 0.45, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ring.life -= dt;
  }
  if (play.rings) play.rings = play.rings.filter(r => r.life > 0);

  for (const pt of play.particles || []) {
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.rot);
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.fillRect(-pt.size / 2, -pt.size * 0.35, pt.size, pt.size * 0.7);
    ctx.restore();
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 420 * dt;
    pt.rot += pt.vrot * dt;
    pt.life -= dt;
  }
  if (play.particles) play.particles = play.particles.filter(p => p.life > 0);

  drawBattleCallouts(play.fx || [], dt);
  if (play.fx) play.fx = play.fx.filter(f => f.life > 0);

  ctx.restore();
}

function frame(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
  last = now;

  if (state !== 'welcome') openingStartedAt = null;
  if (state === 'welcome') welcome(now);
  else if (state === 'rush') rushScreen(now);
  else if (state === 'team' || state === 'position') teamScreen(now);
  else if (state === 'battle' || state === 'end') battleScreen(now, dt);
  else background();

  if (typeof syncPresentation === 'function') syncPresentation(now);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
