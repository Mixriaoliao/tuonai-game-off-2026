'use strict';

const panels = {
  welcome: 'welcome-paper',
  rush: 'rush-dial',
  challenge: 'challenge-paper',
  team: 'draft-paper',
  position: 'draft-paper',
  briefing: 'briefing-paper',
  battle: 'match-hud',
  end: 'result-ticket',
  waiting: 'room-ticket',
  connecting: 'room-ticket'
};
const controlMounts = {
  welcome: 'welcome-controls',
  rush: 'arena-controls',
  team: 'draft-controls',
  position: 'draft-controls',
  briefing: 'briefing-controls',
  battle: 'arena-controls',
  end: 'result-controls',
  waiting: 'room-controls',
  connecting: 'room-controls'
};
const panelIds = [...new Set(Object.values(panels))];
const presentationElements = new Map();
const reducedUiMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

function element(id) {
  if (!presentationElements.has(id)) presentationElements.set(id, document.getElementById(id));
  return presentationElements.get(id);
}

function text(id, value) {
  const node = element(id);
  const next = String(value);
  if (node.textContent !== next) node.textContent = next;
}

function width(id, fraction) {
  const node = element(id);
  const next = `${clamp(fraction, 0, 1) * 100}%`;
  if (node.style.width !== next) node.style.width = next;
}

function actions(primary, secondary = '', extra = '') {
  for (const [id, label] of [['btn-primary', primary], ['btn-secondary', secondary], ['btn-extra', extra]]) {
    element(id).hidden = !label;
    if (label) text(id, label);
  }
}

function renderWelcomeControls() {
  actions('开始游戏', '', isLanEnabled() ? (net.requested ? '加入房间' : '双人房间') : '');
  const single = homeOptions()[welcomeChoice] === '单人开始';
  element('btn-extra').classList.toggle('welcome-selected', !single);
}

let welcomeAdvance;
let welcomeTrigger;
let welcomeAction;
const welcomeLaugh = new WelcomeLaughAnimation(
  element('welcome-laugh-art'), element('welcome-laugh-audio'), element('naiwa-smile')
);

function refreshMuteButton() {
  const control = element('audio-toggle');
  control.setAttribute('aria-pressed', String(gameAudio.muted));
  control.setAttribute('aria-label', gameAudio.muted ? '开启音效' : '静音');
  element('welcome-laugh-audio').muted = gameAudio.muted;
}

for (const input of ['pointerdown', 'keydown']) {
  window.addEventListener(input, event => {
    if (input === 'keydown' && event.key !== 'Shift' && event.key !== 'Enter') return;
    if (!gameAudio.context && !gameAudio.muted) SFX.unlock();
  }, true);
}
element('audio-toggle').addEventListener('click', () => {
  gameAudio.toggle();
  if (!gameAudio.muted) SFX.unlock();
  refreshMuteButton();
});
refreshMuteButton();

function hideWelcomeLaugh(restoreFocus = false) {
  clearTimeout(welcomeAdvance);
  welcomeAction = null;
  welcomeLaugh.stop();
  element('welcome-paper').removeAttribute('data-laughing');
  const sticker = element('welcome-laugh');
  sticker.removeAttribute('data-intro');
  sticker.hidden = true;
  element('welcome-menu').hidden = false;
  if (restoreFocus) welcomeTrigger.focus({ preventScroll: true });
}

function continueWelcome() {
  const action = welcomeAction;
  hideWelcomeLaugh(!action);
  if (action && state === 'welcome') action();
}

function showWelcomeLaugh(trigger, advance) {
  const sticker = element('welcome-laugh');
  if (!assetsReady || state !== 'welcome' || !sticker.hidden) return;
  if (advance && reducedUiMotion.matches) {
    SFX.confirm();
    advance();
    return;
  }

  welcomeTrigger = trigger;
  welcomeAction = advance;
  element('welcome-paper').setAttribute('data-laughing', '');
  element('welcome-menu').hidden = true;
  sticker.toggleAttribute('data-intro', Boolean(advance));
  sticker.setAttribute('aria-label', advance ? '奶蛙大笑。点击跳过' : '奶蛙大笑。点击返回首页');
  sticker.hidden = false;
  sticker.focus({ preventScroll: true });
  welcomeLaugh.start(reducedUiMotion.matches);
  if (advance) welcomeAdvance = setTimeout(continueWelcome, welcomeLaughTime);
}

// The welcome mount owns native clicks, including keyboard activation.
// The shared buttons use their game pointer handlers in each other mount.
const welcomeControls = element('welcome-controls');
for (const type of ['pointerdown', 'pointerup']) {
  welcomeControls.addEventListener(type, event => event.stopPropagation(), true);
}
welcomeControls.addEventListener('click', event => {
  if (event.target.id === 'btn-primary') showWelcomeLaugh(event.target, start);
  else if (event.target.id === 'btn-extra' && isLanEnabled()) showWelcomeLaugh(event.target, joinRoom);
});
element('welcome-mascot').addEventListener('click', event => showWelcomeLaugh(event.currentTarget));
element('welcome-laugh').addEventListener('click', continueWelcome);
for (const type of ['keydown', 'keyup']) {
  window.addEventListener(type, event => {
    if (event.key !== 'Shift' || element('welcome-laugh').hidden) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
}
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !element('welcome-laugh').hidden) hideWelcomeLaugh(true);
});

const rushCheers = [
  '奶牙集合，开吸！',
  '一口下去，肚皮打雷！',
  '奶泡排队上陀螺！',
  '别给对面留泡沫！',
  '奶瓶要长腿逃跑了！',
  '两颗奶牙扛起一桌奶！'
];
const rushBottle = new RushMilkBottle(element('rush-bottle'), element('rush-liquid'));
const rushTug = new RushTugAnimation(
  element('rush-characters'), element('rush-hands'),
  element('naiwa-smile'), element('naiwa-faces'), element('naiwa-limbs'), welcomeLaugh.poses
);

function primeRushArt() {
  for (const image of element('rush-dial').querySelectorAll('img[data-src]')) {
    image.src = image.dataset.src;
    delete image.dataset.src;
  }
}

function renderRushPanel(now) {
  const elapsed = now - rushStart;
  const motionOff = reducedUiMotion.matches;
  const pose = rushTug.update(now, rushStart, lastPlayerSipAt, lastOpponentSipAt, motionOff);
  const panel = element('rush-dial');
  const pull = rushTug.owner || 'idle';
  if (panel.dataset.pull !== pull) panel.dataset.pull = pull;
  rushBottle.update(now, rushStart, pose, rush + opponentSips, motionOff);
  rushTug.paint(now);

  text('rush-time', (Math.max(0, RUSH_DURATION_MS - elapsed) / 1000).toFixed(1));
  text('rush-score', `${rush} 口`);
  text('rush-hp', `基础血量 ${milkHealth(rush)}`);
  text('rush-rival-name', net.active ? '对手' : '人机');
  text('rush-rival-score', net.active ? '待结算' : `${opponentSips} 口`);
  text('rush-rival-hp', net.active ? '组队后同步' : `基础血量 ${milkHealth(opponentSips)}`);
  text('rush-subtitle', net.active ? '你和对手一起抢奶奶' : '你和电脑一起抢奶奶');

  const cheer = element('rush-cheer');
  const line = elapsed >= 8250 ? '最后几口，奶牙开大！'
    : rushCheers[(Math.floor(elapsed / 1900) + Math.floor(rush / 9)) % rushCheers.length];
  if (cheer.textContent !== line) {
    cheer.textContent = line;
    if (!reducedUiMotion.matches) {
      cheer.getAnimations().forEach(animation => animation.cancel());
      cheer.animate([
        { opacity: .4, transform: 'translateY(7px) rotate(-3deg) scale(.92)' },
        { opacity: 1, transform: 'translateY(-2px) rotate(1deg) scale(1.06)', offset: .54 },
        { opacity: 1, transform: 'none' }
      ], { duration: 385, easing: 'ease-out' });
    }
  }
  actions('连续抢奶奶');
}

element('challenge-accept').addEventListener('click', () => confirmChallenge(true));
element('challenge-skip').addEventListener('click', () => confirmChallenge(false));

function renderChallengePanel() {
  const qualified = rush >= 100;
  text('challenge-summary', qualified
    ? `喝了 ${rush} 口 · 四人上阵，凑齐 520 共振`
    : `喝了 ${rush} 口 · 喝满 100 口可挑战`);
  text('challenge-accept', qualified ? '挑战觉醒' : '重新抢奶');
  const solution = qualified ? find520() : null;
  const lineup = element('challenge-lineup');
  lineup.hidden = !solution;
  if (solution) {
    for (const [i, mark] of Array.from(lineup.children).entries()) {
      const label = `${POS[i].name} ${R[solution[i]].name}`;
      if (mark.textContent !== label) mark.textContent = label;
    }
  }
  element('challenge-accept').classList.toggle('shift-choice', challengeChoice);
  element('challenge-skip').classList.toggle('shift-choice', !challengeChoice);
}

function primeDraftArt() {
  for (const id of ['draft-title-select', 'draft-title-position', 'draft-naiwa-preload']) {
    const image = element(id);
    if (!image.dataset.src) continue;
    image.src = image.dataset.src;
    delete image.dataset.src;
  }
}

function renderDraftHeading(choosingPosition) {
  const heading = element('draft-heading');
  const mode = choosingPosition ? 'position' : 'select';
  if (heading.dataset.mode === mode) return;
  heading.dataset.mode = mode;

  const label = element('draft-heading-label');
  const select = element('draft-title-select');
  const position = element('draft-title-position');
  const art = choosingPosition ? position : select;
  text('draft-heading-label', choosingPosition ? '站位' : '选人');
  delete heading.dataset.ready;
  label.classList.remove('visually-hidden');
  select.hidden = position.hidden = true;

  const reveal = () => {
    if (heading.dataset.mode !== mode || !art.naturalWidth) return;
    heading.dataset.ready = '';
    label.classList.add('visually-hidden');
    art.hidden = false;
  };
  if (art.complete && art.naturalWidth) reveal();
  else art.decode().then(reveal).catch(() => {});
}

const draftTurntable = new FigureTurntable(element('draft-sculpture'), element('draft-figure'), reducedUiMotion);
const winnerStage = new FigureTurntable(element('winner-sculpture'), element('winner-portrait'), reducedUiMotion);

function renderDraftFigure(roleId, now) {
  const preview = element('draft-preview');
  preview.hidden = roleId == null;
  if (preview.hidden) {
    draftTurntable.show(null);
    return;
  }

  const portrait = element('draft-figure');
  const key = String(roleId).padStart(2, '0');
  if (portrait.dataset.role !== key) {
    portrait.dataset.role = key;
    portrait.src = `assets/sculptures/still-${key}.webp`;
    portrait.decode().catch(() => {
      if (portrait.dataset.role === key) portrait.src = `assets/role_${key}.webp`;
    });
  }
  draftTurntable.show(roleId);
  draftTurntable.paint(now);
}

function renderDraftPanel(now, message) {
  const options = menu();
  const option = options[cursor % options.length];
  const choosingPosition = state === 'position';
  const roleId = choosingPosition ? selected : option?.id;
  const role = R[roleId];
  const previewId = role ? roleId : awake() ? 0 : null;
  const previewRole = R[previewId];
  const placed = slots.filter(id => id != null).length;
  const position = POS[slotCursor];
  renderDraftHeading(choosingPosition);
  text('draft-count', `已上阵 ${placed} 人`);
  for (const [index, mark] of Array.from(element('draft-slots').children).entries()) {
    mark.classList.toggle('filled', slots[index] != null);
  }
  text('draft-milk', `奶力 ${rush} 口 · 基础血量 ${milkHealth(rush)}`);
  text('draft-name', previewRole?.name || '');
  text('draft-skill', previewRole?.skill || '');
  element('draft-details').hidden = !previewRole;
  element('draft-seat').hidden = !choosingPosition;
  if (choosingPosition) {
    const fit = isSlotFit(selected, slotCursor) ? '契合 · 100%' : '错位 · 50%';
    text('draft-seat', `${position.name} · ${fit}`);
  }
  renderDraftFigure(previewId, now);

  const error = /未能准备|站位已满|至少一位/.test(message) ? message : '';
  element('draft-feedback').hidden = !error;
  text('draft-feedback', error);

  if (choosingPosition) actions('确认上阵', placed < slots.length - 1 ? '切换站位' : '', '返回选人');
  else actions(role ? '选定' : option?.name || '',
    options.length > 1 ? '切换' : '', placed > 0 && option?.kind !== 'fight' ? '直接开战' : '');
}

function heroTitle(id, label, asset) {
  const heading = element(id);
  if (heading.dataset.label === label) return;
  heading.dataset.label = label;
  const [word, art] = heading.children;
  word.textContent = label;
  word.classList.remove('visually-hidden');
  art.hidden = true;
  if (!asset) return;
  art.src = `assets/ceremony/${asset}.webp`;
  art.decode().then(() => {
    if (heading.dataset.label !== label) return;
    word.classList.add('visually-hidden');
    art.hidden = false;
  }).catch(() => {});
}

function renderBriefing(message) {
  heroTitle('briefing-title', '开战', 'ready');
  const players = slots.filter(id => id != null).length;
  text('briefing-line', `已上阵 ${players} 人 · ${awake() ? '奶蛙已觉醒' : '就位'}`);
  const error = /^未能准备/.test(message) ? message : '';
  element('briefing-feedback').hidden = !error;
  text('briefing-feedback', error);
  actions('开始战斗', menu().length > 1 ? '继续选人' : '');
}

let lastBattleSecond = -1;

function renderMatchPanel(now) {
  for (const [side, fighter] of [['home', play.self], ['away', play.enemy]]) {
    const meter = element(`hud-${side}-meter`);
    const value = String(Math.ceil(fighter.hp));
    const capacity = String(Math.ceil(fighter.max));
    if (meter.getAttribute('aria-valuenow') !== value) meter.setAttribute('aria-valuenow', value);
    if (meter.getAttribute('aria-valuemax') !== capacity) meter.setAttribute('aria-valuemax', capacity);
    width(`hp-${side}-fill`, fighter.hp / fighter.max);
    width(`hp-${side}-ghost`, (fighter.hpGhost ?? fighter.hp) / fighter.max);
  }
  const remaining = Math.max(0, MATCH_DURATION - Math.floor(play.elapsed));
  text('match-timer', `${remaining} 秒`);
  if (remaining !== lastBattleSecond) {
    lastBattleSecond = remaining;
    if (remaining > 0 && remaining <= 3) SFX.clip('clock', .56, 1 + (3-remaining)*.12);
  }
  element('match-warning').hidden = !net.active || !net.opponentOffline;
  actions('短按突进 · 长按蓄力');

  const holding = down && downPhase === 'battle';
  const chargeMs = holding ? now - downAt : 0;
  const showCharge = chargeMs >= HOLD_MS;
  const chargePanel = element('dock-charge-wrap');
  if (chargePanel.hidden === showCharge) {
    chargePanel.hidden = !showCharge;
    if (showCharge) SFX.clip('charge', .34);
  }
  if (!showCharge) {
    text('dock-charge-label', '');
    return;
  }

  const ready = chargeMs >= PERFECT_CHARGE_MIN_MS && chargeMs <= PERFECT_CHARGE_MAX_MS;
  const feedback = ready ? 'release' : 'holding';
  if (chargePanel.dataset.feedback !== feedback) chargePanel.dataset.feedback = feedback;
  text('dock-charge-label', ready ? '松手' : '蓄力');
  width('dock-charge-fill', chargeMs / MAX_CHARGE_MS);
  element('dock-charge-fill').classList.toggle('perfect', ready);
}

let winnerStarted = 0;
let winnerLaughAudio = null;
let resultSpeech = null;

function placeWinnerOnTable() {
  const { front } = resultStageLayout();
  const stage = element('stage').getBoundingClientRect();
  const scene = element('game').getBoundingClientRect();
  const scale = Math.min(scene.width / W, scene.height / H);
  const x = scene.left - stage.left + (scene.width - W * scale) * .5 + front.x * scale;
  const y = scene.top - stage.top + (scene.height - H * scale) *
    (portraitStage?.matches ? .35 : .5) + front.y * scale;
  const reveal = element('winner-reveal');
  reveal.style.setProperty('--winner-x', `${x}px`);
  reveal.style.setProperty('--winner-y', `${y}px`);
}
new ResizeObserver(() => {
  if (!element('winner-reveal').hidden) placeWinnerOnTable();
}).observe(element('stage'));

function renderWinner(now, outcome) {
  const reveal = element('winner-reveal');
  if (outcome === 'draw') return;
  if (reveal.hidden) {
    reveal.dataset.winner = outcome === 'win' ? 'home' : 'away';
    reveal.setAttribute('aria-label', outcome === 'win' ? '我方陀螺变成大笑的奶娃' : '对手陀螺变成大笑的奶娃');
    reveal.hidden = false;
    placeWinnerOnTable();
    if (!element('winner-portrait').getAttribute('src')) element('winner-portrait').src = 'assets/sculptures/still-laugh.webp';
    winnerStarted = now;
    resultSpeech = SFX.clip(outcome === 'win' ? 'winVoice' : 'loseVoice', .61, 1, .09);
    winnerLaughAudio = SFX.clip('laugh', .69, .92, .87);
    winnerStage.show('laugh');
  }
  const mediaTime = winnerLaughAudio?.position() ?? Math.max(0, (now - winnerStarted) / 1000 - .87) * .92;
  const reaction = reducedUiMotion.matches ? { jaw: 1, shoulder: 0, recoil: 0 } : welcomeLaughPose(mediaTime);
  if (mediaTime >= 2.56) reaction.jaw = .9;
  winnerStage.paint(now, reaction);
}

function renderResultPanel(now) {
  const { self, enemy } = play;
  const outcome = getOutcome(self, enemy);
  const ticket = element('result-ticket');
  if (ticket.dataset.outcome !== outcome) ticket.dataset.outcome = outcome;
  heroTitle('result-title', outcome === 'win' ? '胜利' : outcome === 'draw' ? '平局' : '失败',
    outcome === 'draw' ? '' : outcome);
  text('result-clashes', self.clashes || 0);
  text('result-perfect', self.perfectHits || 0);
  text('result-damage', Math.round(self.damage));
  actions(net.active && net.rematchRequested ? '等待重赛' : '再来一局', net.active ? '回首页' : '换人');
  renderWinner(now, outcome);
}

function renderRoomPanel(message) {
  const host = net.role === 'host';
  const warning = net.opponentOffline ? '对手未响应' : net.error || (/邀请链接/.test(message) ? message : '');
  text('room-title', state === 'connecting' ? '连接房间' : '等待对手');
  text('room-link', net.invite);
  element('room-link').hidden = !host || !net.invite;
  text('room-status', warning);
  element('room-status').hidden = !warning;
  actions(host ? '复制链接' : '', '退出房间');
}

let presentedPhase = '';
function playStageCue(name, phase, volume) {
  if (SFX.clip(name, volume) || gameAudio.ready) return;
  const readyBy = performance.now() + 1700;
  gameAudio.loading?.then(() => {
    if (state === phase && performance.now() < readyBy) SFX.clip(name, volume);
  });
}

function syncPresentation(now) {
  const phase = assetsReady ? state : 'loading';
  const briefing = phase === 'team' && menu()[cursor]?.kind === 'fight';
  const screen = briefing ? 'briefing' : phase;
  if (screen !== presentedPhase) {
    presentedPhase = screen;
    element('app').dataset.phase = phase;
    element('app').toggleAttribute('data-briefing', briefing);
    element('audio-toggle').hidden = phase === 'loading';
    for (const id of panelIds) element(id).hidden = panels[screen] !== id;
    const menuActions = element('dock-actions');
    const mount = controlMounts[screen];
    if (mount) element(mount).append(menuActions);
    menuActions.hidden = !mount;
    if (screen !== 'team' && screen !== 'position') draftTurntable.show(null);
    if (phase === 'welcome' || phase === 'rush') primeRushArt();
    if (phase === 'rush' || phase === 'team' || phase === 'position') primeDraftArt();
    if (phase === 'welcome') welcomeLaugh.prime();
    if (phase === 'rush') playStageCue('rushVoice', phase, .62);
    if (briefing) SFX.clip('ready', .52);
    if (phase === 'battle') {
      lastBattleSecond = -1;
      playStageCue('battleVoice', phase, .68);
      if (draftTurntable.renderer) loadFigureBytes('laugh').catch(() => {});
    }
    if (phase !== 'end') {
      element('winner-reveal').hidden = true;
      winnerStage.show(null);
      winnerLaughAudio?.stop();
      resultSpeech?.stop();
      winnerLaughAudio = resultSpeech = null;
    }
    if (phase !== 'battle') element('match-warning').hidden = true;
    if (phase !== 'welcome') {
      element('btn-extra').classList.remove('welcome-selected');
      if (!element('welcome-laugh').hidden) hideWelcomeLaugh();
    }
  }

  const message = notice && now < noticeUntil ? notice : '';
  if (phase === 'welcome') renderWelcomeControls();
  else if (phase === 'rush') renderRushPanel(now);
  else if (phase === 'challenge') renderChallengePanel();
  else if (briefing) renderBriefing(message);
  else if (phase === 'team' || phase === 'position') renderDraftPanel(now, message);
  else if (phase === 'battle' && play) renderMatchPanel(now);
  else if (phase === 'end' && play) renderResultPanel(now);
  else if (phase === 'waiting' || phase === 'connecting') renderRoomPanel(message);

  const stageMessage = (phase === 'welcome' || phase === 'battle' || phase === 'end')
    && /失败|网络错误|连接波动|奶蛙觉醒/.test(message) ? message : '';
  text('scene-notice', stageMessage);
  element('scene-notice').hidden = !stageMessage;
}
