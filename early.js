// Included in the document so gestures can arrive before the module graph.
(() => {
  const root = document.currentScript.parentElement;
  if (['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
      && new URLSearchParams(location.search).get('theme') === 'bright') {
    root.dataset.theme = 'bright';
  }
  const backlog = [];
  let receive;
  const collect = event => {
    const target = event.target.closest?.('.wulf-spin, .wulf-card');
    if (!target || target.disabled) return;
    if (event.type === 'pointerdown' || event.type === 'click') {
      target.closest('.wulf-lp').removeAttribute('data-idle');
    }
    if (target.matches('.wulf-spin')) {
      if (event.type !== 'click') return;
    } else {
      if (event.type === 'click' && event.detail !== 0) return;
      if (event.type === 'pointerdown') {
        if (event.button !== 0 || !event.isPrimary) return;
        target.setPointerCapture(event.pointerId);
      }
      if (event.type === 'pointermove' && !target.hasPointerCapture(event.pointerId)) return;
    }
    if (receive) receive(event);
    else backlog.push(event);
  };
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'lostpointercapture', 'click']) {
    document.addEventListener(type, collect);
  }
  window.WulfLP = {
    bind(handler) {
      receive = handler;
      backlog.splice(0).forEach(handler);
    }
  };
})();
