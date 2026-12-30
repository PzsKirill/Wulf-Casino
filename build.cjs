// Generate both first screens from the same JSON used by the game modules.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const escape = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');

// Browsers may keep old files for a while after a release. A version in every
// address makes the page, its modules and its config change together.
const scripts = ['common', 'spin', 'scratch', 'tracking'].map(name => `assets/js/${name}.js`);
const styles = ['common', 'spin', 'scratch'].map(name => `assets/css/${name}.css`);
const imports = /(from '\.\/\w+\.js)(?:\?v=\w+)?'/g;
const version = () => crypto.createHash('sha256')
  .update([...scripts, ...styles, 'config/landing.json']
    .map(file => read(file).replace(imports, "$1'")).join('\n'))
  .digest('hex').slice(0, 10);

function render(variant) {
  const cfg = JSON.parse(read('config/landing.json'));
  const { assets, copy, colors, links, offers: { welcome } } = cfg;
  const game = cfg[variant];
  const img = (key, alt = '') => {
    const name = assets[key];
    const type = name.endsWith('.svg') ? 'svg+xml' : path.extname(name).slice(1);
    const data = fs.readFileSync(path.join(__dirname, 'assets/img', name)).toString('base64');
    return `<img class="wulf-${key}" src="data:image/${type};base64,${data}" alt="${escape(alt)}" draggable="false">`;
  };
  const palette = Object.entries(colors).map(([name, value]) => {
    const rgb = value.slice(1).match(/../g).map(pair => parseInt(pair, 16));
    return `--wulf-${name}:${value};--wulf-${name}-rgb:${rgb.join(',')}`;
  }).join(';');
  const large = '(min-width: 768px) and (min-height: 801px)';
  const preloads = variant === 'spin' ? [
    ['rim', large], ['disc', large],
    ['compact-rim', 'not all and ' + large], ['compact-disc', 'not all and ' + large],
    ['cap'], ['pointer']
  ] : [['closed']];
  const action = escape(game.action);
  const fields = {
    variant, version: version(), theme: cfg.theme === 'bright' ? 'bright' : 'design', early: read('early.js'), palette: escape(palette),
    brand: escape(cfg.brand), title: escape(game.title), subtitle: escape(game.subtitle),
    logo: img('logo', cfg.brand), age: img('age', copy.age),
    notice: escape(copy.notice), restriction: escape(copy.restriction),
    terms: escape(copy.terms), rules: links.terms ? `href="${escape(links.terms)}"` : 'aria-disabled="true"',
    offer: `<span class="wulf-currency">${img('gc')}<strong class="wulf-count">${escape(welcome.gc)}</strong> ${escape(copy.gc)}</span> <strong class="wulf-plus">+</strong> <span class="wulf-currency">${img('sc')}<strong class="wulf-count">${escape(welcome.sc)} ${escape(copy.bonus)}</strong> ${escape([copy.sc, copy.pricePrefix, welcome.price].join(' '))}</span>`,
    preloads: preloads.map(([name, media]) => `<link rel="preload" href="assets/img/${name}.webp" as="image" fetchpriority="high"${media ? ` media="${media}"` : ''}>`).join('\n  '),
    game: variant === 'spin'
      ? `<div class="wulf-wheel" aria-hidden="true"></div>
          <button type="button" class="wulf-button wulf-spin">${action}</button>`
      : `<button type="button" class="wulf-card" aria-label="${action}">
            <canvas class="wulf-foil" width="640" height="640"></canvas>
            <img class="wulf-closed" src="assets/img/closed.webp" alt="" draggable="false" decoding="sync">
          </button>
          <p class="wulf-tip">${action}</p>`
  };
  return read('page.html').replace(/{{(\w+)}}/g, (_, key) => fields[key]);
}

if (require.main === module) {
  for (const file of scripts) {
    const source = read(file);
    const stamped = source.replace(imports, `$1?v=${version()}'`);
    if (stamped !== source) fs.writeFileSync(path.join(__dirname, file), stamped);
  }
  for (const game of ['spin', 'scratch']) {
    fs.writeFileSync(path.join(__dirname, game, 'index.html'), render(game));
    // Public preview of the bright theme on hosts where ?theme= is disabled.
    const preview = path.join(__dirname, 'bright', game);
    fs.mkdirSync(preview, { recursive: true });
    fs.writeFileSync(path.join(preview, 'index.html'), render(game)
      .replace('<base href="../">', '<base href="../../">')
      .replace(/data-theme="\w+"/, 'data-theme="bright"'));
  }
}
module.exports = render;
