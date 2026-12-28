import { setup, showError, loaded } from './common.js';

async function scratch() {
  const { find, image, motion, game, state, start, finish, reduced, present } = await setup();
  const card = find('card');
  const canvas = find('foil');
  const ctx = canvas.getContext('2d');
  const size = canvas.width;
  const closed = find('closed');
  const firstFrame = present(closed);
  const foil = image('foil');
  const tiles = image('tiles');
  const miss = image('miss');
  const symbols = document.createElement('canvas');
  symbols.width = symbols.height = size;
  symbols.className = 'wulf-symbols';
  const face = symbols.getContext('2d');
  card.prepend(image('board'), symbols);
  find('tip').textContent = game.action;
  card.setAttribute('aria-label', game.action);

  // Count only opaque foil, excluding gaps and the transparent outside of the board.
  const mask = document.createElement('canvas');
  // The gaps between tile centres on the 720-unit artboard fall at 262 and 458.
  const side = 90;
  const split = Math.round(side * 262 / 720);
  mask.width = mask.height = side;
  const sample = mask.getContext('2d', { willReadFrequently: true });
  function coverage() {
    sample.clearRect(0, 0, side, side);
    sample.drawImage(canvas, 0, 0, side, side);
    const pixels = sample.getImageData(0, 0, side, side).data;
    const cells = Array(9).fill(0);
    let total = 0;
    for (let i = 0; i < side * side; i++) {
      const alpha = pixels[i * 4 + 3];
      total += alpha;
      const x = i % side;
      const y = Math.floor(i / side);
      const col = x < split ? 0 : x < side - split ? 1 : 2;
      const row = y < split ? 0 : y < side - split ? 1 : 2;
      cells[row * 3 + col] += alpha;
    }
    return { cells, total };
  }

  let attempt = 1;
  let active;
  let hintTimer;
  let lastSpark = 0;
  let sampleFrame;
  await Promise.all([firstFrame, ...[foil, tiles, miss, find('board')].map(loaded)]);
  face.drawImage(tiles, 0, 0);
  // GC GC SC on top. Swap two symbols in row two to avoid a diagonal match.
  face.drawImage(miss, 414, 66);
  face.drawImage(tiles, 414, 240, 160, 160, 240, 240, 160, 160);
  face.drawImage(tiles, 240, 240, 160, 160, 414, 240, 160, 160);
  ctx.drawImage(foil, 0, 0);
  const full = coverage();
  closed.remove();
  if (!reduced) {
    for (let i = 0; i < 9; i++) {
      const shine = document.createElement('i');
      shine.className = 'wulf-foil-shine';
      shine.style.left = (83 + i % 3 * 196) / 7.2 + '%';
      shine.style.top = (83 + Math.floor(i / 3) * 196) / 7.2 + '%';
      shine.style.setProperty('--wulf-delay', motion.foilShine * (.08 + i * .052) + 'ms');
      card.append(shine);
    }
  }
  const guide = document.createElement('span');
  guide.className = 'wulf-guide';
  guide.hidden = true;
  guide.append(image('trail'), image('pulse'), image('hand'));
  const matched = image('matched');
  card.append(matched);
  // Only the winning row is staggered. Keep the two dimmed rows together.
  for (let col = 0; col < 3; col++) {
    const cell = matched.cloneNode();
    cell.className = 'wulf-match';
    const edges = [0, 36.4, 63.6, 100];
    cell.style.clipPath = 'inset(0 ' + (100 - edges[col + 1]) + '% 62% ' + edges[col] + '%)';
    cell.style.transitionDelay = motion.rowStep * col + 'ms';
    card.append(cell);
  }
  card.append(image('stars'), guide);
  hintTimer = setTimeout(() => { guide.hidden = false; }, game.hintMs);

  function interact() {
    clearTimeout(hintTimer);
    guide.hidden = true;
    start();
  }

  // Overlay a cropped copy of the actual coin, underneath the remaining foil.
  const opened = new Set();
  function bounce(i) {
    if (reduced || opened.has(i)) return;
    opened.add(i);
    const coin = document.createElement('canvas');
    coin.className = 'wulf-jump';
    coin.width = coin.height = 112;
    const x = Math.round((108 + i % 3 * 196) * size / 720);
    const y = Math.round((108 + Math.floor(i / 3) * 196) * size / 720);
    coin.getContext('2d').drawImage(symbols, x, y, 112, 112, 0, 0, 112, 112);
    coin.style.cssText = 'left:' + x / size * 100 + '%;top:' + y / size * 100 + '%;width:17.5%';
    canvas.before(coin);
    coin.animate([
      { transform: 'scale(1)' },
      { transform: 'translateY(-8%) scale(1.13)', offset: .4 },
      { transform: 'scale(.98)', offset: .8 },
      { transform: 'scale(1)' }
    ], { duration: motion.coinJump, easing: 'ease-out' }).onfinish = () => coin.remove();
  }

  function shakeRow() {
    const row = document.createElement('canvas');
    row.width = size;
    row.height = 234;
    row.getContext('2d').drawImage(symbols, 0, 0);
    row.className = 'wulf-shake';
    symbols.style.clipPath = 'inset(36% 0 0)';
    symbols.after(row);
    row.animate([0, -4, 4, -3, 2, 0].map(x => ({ transform: 'translateX(' + x + 'px)' })),
      { duration: motion.shake }).onfinish = () => {
      symbols.style.clipPath = '';
      row.remove();
    };
  }

  function restore() {
    const begin = performance.now();
    ctx.globalCompositeOperation = 'source-over';
    canvas.style.opacity = '1';
    function paint(now) {
      ctx.clearRect(0, 0, size, size);
      let progress;
      for (let i = 0; i < 9; i++) {
        const col = i % 3;
        const row = Math.floor(i / 3);
        progress = reduced ? 1 : Math.max(0, Math.min(1,
          (now - begin - (col + row * 2) * motion.restoreStep) / motion.restore));
        const x = Math.round((col * 196 + 74) * size / 720);
        const y = Math.round((row * 196 + 74) * size / 720);
        const width = 160 * (1 - (1 - progress) ** 3);
        ctx.globalAlpha = progress;
        ctx.drawImage(foil, x, y, 160, 160, x + (160 - width) / 2, y, width, 160);
      }
      ctx.globalAlpha = 1;
      if (progress < 1) return requestAnimationFrame(paint);
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(foil, 0, 0);
      face.clearRect(0, 0, size, size);
      face.drawImage(tiles, 0, 0);
      opened.clear();
      attempt = 2;
      state('retry', game.retry);
      card.disabled = false;
      guide.hidden = false;
    }
    paint(begin);
  }

  function reveal() {
    if (card.disabled) return;
    card.disabled = true;
    active = null;
    cancelAnimationFrame(sampleFrame);
    sampleFrame = 0;
    canvas.style.opacity = '0';
    if (attempt === 2) {
      finish();
      return;
    }
    state('miss');
    if (!reduced) setTimeout(shakeRow, motion.foilFade);
    setTimeout(restore, reduced ? motion.reducedPause : motion.missHold);
  }



  function particles(x, y) {
    if (reduced || performance.now() - lastSpark < motion.sparkInterval) return;
    lastSpark = performance.now();
    for (let i = 0; i < 6; i++) {
      const spark = document.createElement('i');
      spark.className = 'wulf-flake';
      spark.style.left = x / size * 100 + '%';
      spark.style.top = y / size * 100 + '%';
      card.append(spark);
      spark.animate([
        { transform: 'translate(0,0)', opacity: 1 },
        { transform: 'translate(' + (Math.random() * 100 - 50) + 'px,' +
          (Math.random() * 90 - 60) + 'px) rotate(240deg)', opacity: 0 }
      ], { duration: motion.flake }).onfinish = () => spark.remove();
    }
  }

  function point(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: (event.clientX - rect.left) * size / rect.width,
      y: (event.clientY - rect.top) * size / rect.height };
  }

  function erase({ x, y }) {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(active.x, active.y);
    ctx.lineTo(x, y);
    if (!reduced) {
      ctx.strokeStyle = '#fff6b38c';
      ctx.lineWidth = size * .222;
      ctx.stroke();
      ctx.strokeStyle = '#fff7dc';
      ctx.lineWidth = size * .207;
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'destination-out';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = size * .2;
    ctx.stroke();
    particles(x, y);
    active.x = x;
    active.y = y;
    if (!sampleFrame) sampleFrame = requestAnimationFrame(() => {
      sampleFrame = 0;
      const left = coverage();
      const cleared = left.cells.map((alpha, i) => 1 - alpha / full.cells[i]);
      cleared.forEach((value, i) => { if (value >= .45) bounce(i); });
      const row = cleared.slice(0, 3).every(value => value >= game.cellThreshold);
      if (row || 1 - left.total / full.total >= game.threshold) reveal();
    });
  }

  function down(event) {
    if (active || card.disabled) return;
    interact();
    active = { ...point(event), id: event.pointerId, moved: false };
  }
  function move(event) {
    if (active?.id !== event.pointerId) return;
    const pos = point(event);
    if (!active.moved && Math.hypot(pos.x - active.x, pos.y - active.y) < 10) return;
    active.moved = true;
    erase(pos);
  }
  function up(event) {
    if (active?.id !== event.pointerId) return;
    if (!active.moved) reveal();
    active = null;
  }
  function cancel(event) {
    if (active?.id === event.pointerId) active = null;
  }
  function activate() {
    if (!card.disabled) {
      interact();
      reveal();
    }
  }
  return { down, move, up, cancel, activate };
}

// Capture the pointer immediately, then process its events in order once
// the canvas is drawn. A drag during loading remains a drag, not a tap.
const ready = scratch().catch(showError);
const actions = { pointerdown: 'down', pointermove: 'move', pointerup: 'up', lostpointercapture: 'cancel', click: 'activate' };
window.WulfLP.bind(event => ready.then(game => game?.[actions[event.type]](event)));
