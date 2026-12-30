import { setup, showError } from './common.js?v=2c48c48b28';

// One angular timeline drives both the disc and the pointer. The Hermite
// segments share their end velocities, including the entry to the last wedge.
function rotation(from, to, duration, kickMs) {
  const back = from - 9;
  const near = to - 32;
  const exit = 105;
  const speed = (near - back - .18 * exit) / (.075 + .24 + .18);
  const knots = [
    [0, from, 0], [.06, back, 0],
    [.21, back + speed * .075, speed], [.45, back + speed * .315, speed],
    [.81, near, exit], [.964, to + 2.4, 0], [1, to, 0]
  ];
  const frames = [];
  const hits = [];
  let boundary = from + 22.5;
  let previous = from;
  const steps = Math.ceil(duration / 10);
  let segment = 0;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    while (t > knots[segment + 1][0]) segment++;
    const [a, start, v] = knots[segment];
    const [b, end, w] = knots[segment + 1];
    const u = (t - a) / (b - a);
    const angle = start + (end - start) * u * u * (3 - 2 * u)
      + (b - a) * u * (1 - u) * (v * (1 - u) - w * u);
    frames.push({ transform: 'rotate(' + angle + 'deg)' });
    if (angle >= boundary) {
      hits.push((i - 1 + (boundary - previous) / (angle - previous)) / steps);
      boundary += 45;
    }
    previous = angle;
  }
  const pointer = [{ offset: 0, transform: 'rotate(0deg)' }];
  hits.forEach((offset, i) => {
    const gap = (hits[i + 1] ?? 1) - offset;
    const length = Math.min(kickMs / duration, gap * .94);
    const tilt = Math.min(12, 6 + 110 / (gap * duration));
    for (const [phase, degrees] of [[0, 0], [.25, -tilt], [.77, 1.5], [1, 0]]) {
      pointer.push({ offset: offset + length * phase, transform: 'rotate(' + degrees + 'deg)' });
    }
  });
  return { frames, pointer };
}

async function spin() {
  const { find, image, motion, game, state, start, finish, reduced, present } = await setup();
  const wheel = find('wheel');
  const button = find('spin');
  const prefix = matchMedia('(min-width: 768px) and (min-height: 801px)').matches ? '' : 'compact-';
  const disc = image('disc', '', prefix + 'disc.webp');
  const rim = image('rim', '', prefix + 'rim.webp');
  const cap = image('cap');
  const pointer = image('pointer');
  wheel.append(rim, disc, cap, pointer);
  button.textContent = game.action;
  await present(rim, disc, cap, pointer);

  // Keep the effects off the critical download path.
  const shade = document.createElement('span');
  shade.className = 'wulf-shade';
  cap.before(shade, image('more'), image('outline'));
  if (!reduced) {
    wheel.prepend(image('rays'));
    const chase = document.createElement('span');
    chase.className = 'wulf-chase';
    for (let i = 0; i < 16; i++) {
      const bulb = document.createElement('i');
      const angle = i * Math.PI / 8;
      bulb.style.left = 50 + 42.1 * Math.sin(angle) + '%';
      bulb.style.top = 50 - 42.1 * Math.cos(angle) + '%';
      bulb.style.animationDelay = (i / 16 - 1) * motion.chase + 'ms';
      chase.append(bulb);
    }
    const sheen = document.createElement('span');
    sheen.className = 'wulf-sheen';
    wheel.append(chase, sheen);
    wheel.append(image('trails'), image('glints'), image('lights'), image('retry'), image('jackpot'));
  }
  let angle = 0;
  let spinsLeft = game.spins;
  return async () => {
    start();
    const last = --spinsLeft === 0;
    // The top sector at zero degrees is Welcome Pack. Its neighbour is 45° away.
    const shortStop = game.spins === 1 ? 90 : last ? 0 : -45;
    const fullStop = 360 * (Math.floor(angle / 360) + 5) + (last ? 0 : 315);
    const target = reduced ? shortStop : fullStop;
    const path = reduced ? null : rotation(angle, target, game.durationMs, motion.tick);
    const turn = disc.animate(path?.frames ?? [
      { transform: 'rotate(' + angle + 'deg)' },
      { transform: 'rotate(' + target + 'deg)' }
    ], {
      duration: reduced ? motion.reducedTurn : game.durationMs,
      easing: reduced ? 'ease-in-out' : 'linear',
      fill: 'forwards'
    });
    if (path) pointer.animate(path.pointer, game.durationMs);
    await turn.finished;
    angle = target;
    disc.style.transform = 'rotate(' + angle + 'deg)';
    turn.cancel();
    if (last) {
      button.hidden = true;
      finish();
    } else {
      state('retry', game.retry);
      button.textContent = game.again;
      button.disabled = false;
      button.focus({ preventScroll: true });
    }
  };
}

// A click during loading reserves exactly one turn.
const ready = spin().catch(showError);
window.WulfLP.bind(async event => {
  const button = event.target;
  if (button.disabled) return;
  button.disabled = true;
  const turn = await ready;
  if (turn) await turn();
});
