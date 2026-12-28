// Read the query in this tab, independently of any cached page HTML.
export function createTracking({ links, tracking }, variant) {
  const url = new URL(links.destination);
  const params = url.searchParams;
  const subid = tracking.subidParameter || tracking.preview.subidParameter;
  const label = tracking.variantParameter || tracking.preview.variantParameter;
  for (const [key, value] of new URLSearchParams(location.search)) {
    if (key === 'subid') params.append(subid, value);
    else if (key === 'fbclid' || key.startsWith('utm_')) params.append(key, value);
  }
  params.append(label, variant);

  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  const pixel = !local && tracking.pixelId ? initPixel(tracking.pixelId) : null;
  const sent = new Set();
  function track(event) {
    if (sent.has(event)) return;
    sent.add(event);
    const data = { variant };
    if (!pixel) {
      console.info('[WulfLP]', event, data);
      return;
    }
    const custom = event === 'GameStart' || event === 'GameComplete';
    pixel(custom ? 'trackSingleCustom' : 'trackSingle', tracking.pixelId, event, data);
  }
  return { track, destination: url.href };
}

// Only the optional Meta SDK uses its own global queue.
function initPixel(id) {
  if (window.fbq) return window.fbq;
  function fbq() {
    if (fbq.callMethod) fbq.callMethod.apply(fbq, arguments);
    else fbq.queue.push(arguments);
  }
  fbq.queue = [];
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = '2.0';
  window.fbq = fbq;
  const script = document.createElement('script');
  script.async = true;
  script.src = 'https://connect.facebook.net/en_US/fbevents.js';
  document.head.append(script);
  fbq('init', id);
  return fbq;
}
