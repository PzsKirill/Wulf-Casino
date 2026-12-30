import { createTracking } from './tracking.js?v=2c48c48b28';

function element(tag, name, text) {
  const node = document.createElement(tag);
  node.className = 'wulf-' + name;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Wait only for the first screen. decode() can wait for a compositor frame
// even after load, especially on cold startup and in background tabs.
export function loaded(img) {
  if (img.complete) return img.naturalWidth ? Promise.resolve() : Promise.reject(new Error(img.src));
  return new Promise((resolve, reject) => {
    img.addEventListener('load', resolve, { once: true });
    img.addEventListener('error', () => reject(new Error(img.src)), { once: true });
  });
}

export async function setup() {
  const root = document.querySelector('.wulf-lp');
  const find = name => root.querySelector('.wulf-' + name);
  const variant = root.dataset.game;
  const response = await fetch(root.dataset.config);
  if (!response.ok) throw new Error('Config HTTP ' + response.status);
  const config = await response.json();
  const { assets, motion, offers, copy } = config;
  const game = config[variant];
  const { track, destination } = createTracking(config, variant);
  const dialog = find('dialog');
  const dock = find('dock');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Show focus rings only while the visitor is using a keyboard.
  addEventListener('keydown', () => { root.dataset.keys = ''; }, true);
  addEventListener('pointerdown', () => { delete root.dataset.keys; }, true);
  const price = copy.sc + ' ' + copy.pricePrefix + ' ' + offers.welcome.price;
  for (const [key, ms] of Object.entries(motion)) root.style.setProperty('--wulf-' + key, ms + 'ms');

  function image(name, alt = '', file = assets[name] ?? name + '.webp') {
    const img = element('img', name);
    img.alt = alt;
    img.draggable = false;
    if (['logo', 'gc', 'sc', 'age', 'rim', 'disc', 'cap', 'pointer'].includes(name)) {
      img.fetchPriority = 'high';
      img.decoding = 'sync';
    }
    if (['pack', 'green', 'close', 'rays', 'jackpot', 'matched', 'stars'].includes(name)) {
      img.fetchPriority = 'low';
    }
    img.src = 'assets/img/' + file;
    return img;
  }

  if (config.theme === 'bright') root.dataset.theme = 'bright';
  if (root.dataset.theme === 'bright') {
    const decor = element('div', 'decor');
    decor.setAttribute('aria-hidden', 'true');
    const wide = matchMedia('(min-width: 920px)');
    function decorate() {
      const names = wide.matches ? ['slot', 'cards', 'chip', 'gold', 'emerald'] : ['chip', 'gold'];
      decor.replaceChildren(...names.map(name => {
        const img = image(name);
        img.fetchPriority = 'low';
        return img;
      }));
    }
    wide.addEventListener('change', decorate);
    find('page').prepend(decor);
    decorate();
  }

  function offer(joining = false) {
    const { gc, sc } = joining ? offers.joining : offers.welcome;
    const line = element('div', 'offer');
    const gold = element('span', 'currency');
    const green = element('span', 'currency');
    gold.append(image('gc'), element('strong', 'count', gc), ' ' + copy.gc);
    green.append(image('sc'), element('strong', 'count', sc + ' ' + copy.bonus),
      ' ' + (joining ? copy.sc + ' ' + copy.joiningSuffix : price));
    line.append(gold, ' ', element('strong', 'plus', '+'), ' ', green);
    return line;
  }

  function claim() {
    const link = element('a', 'button', copy.claim);
    link.href = destination;
    link.addEventListener('click', () => track('Lead'));
    return link;
  }

  const pinned = claim();
  const resultOffer = offer();
  pinned.hidden = true;
  dock.prepend(pinned);

  const panel = element('div', 'panel');
  const close = element('button', 'dismiss');
  close.type = 'button';
  close.append(image('close', copy.close));
  let closing = false;
  async function dismiss() {
    if (closing || !dialog.open) return;
    closing = true;
    if (root.dataset.theme === 'design') dialog.dataset.closing = '';
    if (!reduced) {
      panel.animate([{ transform: getComputedStyle(panel).transform }, { transform: 'translateY(20px)' }],
        { duration: motion.panelOut, easing: 'ease-in', fill: 'forwards' });
      await dialog.animate([{ opacity: getComputedStyle(dialog).opacity }, { opacity: 0 }],
        { duration: motion.panelOut, easing: 'ease-in', fill: 'forwards' }).finished;
    }
    dialog.close();
  }
  close.addEventListener('click', dismiss);
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    dismiss();
  });
  const title = element('h2', 'title', copy.unlocked);
  title.id = 'wulf-bonus';
  const amount = element('div', 'total');
  const digits = element('span', 'digits', offers.welcome.gc);
  digits.setAttribute('aria-hidden', 'true');
  amount.append(element('span', 'sr', offers.welcome.gc), digits, element('span', 'label', copy.gc));
  function countUp() {
    const target = Number(offers.welcome.gc.replaceAll(',', ''));
    if (!Number.isFinite(target)) return;
    const formatter = new Intl.NumberFormat('en-US');
    const begin = performance.now() + motion.countDelay;
    digits.textContent = '0';
    function frame(time) {
      if (closing || !dialog.open) return;
      const t = Math.max(0, (time - begin) / motion.countUp);
      if (t >= 1) {
        digits.textContent = offers.welcome.gc;
        return;
      }
      digits.textContent = formatter.format(Math.floor(target * (1 - (1 - t) ** 3)));
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
  const ticket = element('div', 'ticket');
  ticket.append(element('span', 'badge', copy.badge), image('green'),
    element('strong', 'value', offers.welcome.sc), ' ' + price);
  const joining = element('div', 'joining');
  joining.append(offer(true), element('p', 'signup', copy.signup));
  panel.append(close, title, image('pack'), amount, ticket, claim(), joining);
  const overlay = element('div', 'overlay');
  overlay.append(panel, find('footer').cloneNode(true));
  dialog.append(overlay);
  dialog.addEventListener('close', () => {
    delete dialog.dataset.closing;
    root.dataset.state = 'claimed-ready';
    dock.prepend(resultOffer);
    pinned.hidden = false;
    pinned.focus({ preventScroll: true });
  });

  function state(name, message = '') {
    root.dataset.state = name;
    find('status').textContent = message;
  }

  function start() {
    track('GameStart');
    state('playing');
  }

  function finish() {
    state('won', game.result);
    find('game').append(resultOffer);
    const delay = motion.winStart + (variant === 'scratch' ? 3 * motion.rowStep : 0);
    let burst;
    if (!reduced) setTimeout(() => {
      burst = celebrate(root, find(variant === 'spin' ? 'wheel' : 'card'), image, motion);
    }, delay);
    setTimeout(() => {
      if (burst?.isConnected) dialog.prepend(burst);
      dialog.showModal();
      dialog.scrollTop = 0;
      if (!reduced) countUp();
      track('GameComplete');
    }, reduced ? motion.reducedPause : delay + motion.popupAfter);
  }

  async function present(...art) {
    await Promise.all(art.map(loaded));
    root.removeAttribute('data-loading');
  }

  track('PageView');
  return { root, motion, find, image, game, state, start, finish, reduced, present };
}

function celebrate(root, origin, image, motion) {
  const box = origin.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height * .48;
  const layer = element('div', 'confetti');
  layer.setAttribute('aria-hidden', 'true');
  root.append(layer);
  const flash = element('i', 'flash');
  layer.append(flash);
  flash.style.left = x + 'px';
  flash.style.top = y + 'px';
  flash.animate([
    { opacity: 0, transform: 'scale(.25)' },
    { opacity: .8, transform: 'scale(.85)', offset: .24 },
    { opacity: 0, transform: 'scale(1.7)' }
  ], { duration: motion.flash, easing: 'ease-out' });

  // Ballistic flight from the centre of the artwork, in viewport pixels.
  const spread = Math.min(innerWidth * .52, box.width * 1.65);
  const status = root.querySelector('.wulf-status').getBoundingClientRect();
  const offer = root.querySelector('.wulf-game .wulf-offer').getBoundingClientRect();
  for (let i = 0; i < 68; i++) {
    const coin = i % 4 === 0;
    const piece = coin ? image(i % 8 ? 'gc' : 'sc') : element('i', 'paper');
    layer.append(piece);
    const size = coin ? 28 + Math.random() * 36 : 5 + Math.random() * 6;
    piece.style.width = size + 'px';
    piece.style.left = x - size / 2 + 'px';
    piece.style.top = y - size / 2 + 'px';
    const dx = (i % 8 < 4 ? -1 : 1) * (.28 + Math.random() * .86) * spread;
    const rise = y * (.48 + Math.random() * .58);
    const drop = innerHeight - y + size * 2;
    const gravity = (Math.sqrt(rise) + Math.sqrt(rise + drop)) ** 2;
    const lift = 2 * Math.sqrt(rise * gravity);
    const spin = (Math.random() - .5) * 950;
    const frames = [];
    for (let j = 0; j <= 24; j++) {
      const t = j / 24;
      const tx = dx * (1 - (1 - t) ** 3) + 14 * Math.sin(t * 9 + i) * t;
      const ty = gravity * t * t - lift * t;
      // Fade behind the result text and the price, even on a short screen.
      const distance = Math.min(offer.top - y - ty,
        status.height ? Math.max(status.top - y - ty, y + ty - status.bottom,
          Math.abs(tx) - status.width / 2) : Infinity);
      const visibility = Math.max(.03, Math.min(1, distance / size));
      frames.push({
        transform: 'translate3d(' + tx + 'px,' + ty + 'px,0) rotate(' + spin * t +
          'deg) rotateY(' + t * (coin ? 690 : 920) + 'deg) scale(' + Math.min(1, .2 + t * 5) + ')',
        opacity: visibility * Math.min(1, (1 - t) * 5)
      });
    }
    const delay = motion.burst * Math.random() * .12;
    piece.animate(frames, {
      duration: (motion.burst - delay) * (.78 + Math.random() * .22),
      delay, fill: 'forwards'
    });
  }
  setTimeout(() => layer.remove(), motion.burst);
  return layer;
}


export function showError(error) {
  console.error('[WulfLP]', error);
  document.querySelector('.wulf-lp').removeAttribute('data-loading');
  const status = document.querySelector('.wulf-status');
  status.textContent = 'Unable to load the game. Please reload the page.';
  status.setAttribute('role', 'alert');
}
