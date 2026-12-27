import { chromium, webkit } from 'playwright';
const args = ['--window-position=40,40', '--autoplay-policy=no-user-gesture-required', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding'];
/** Installed Chrome with the real GPU, so that timings mean something. BROWSER=edge or BROWSER=webkit runs the same script elsewhere. */
export const launch = (opts = {}) => process.env.BROWSER === 'webkit' ? webkit.launch({ headless: opts.headless ?? false })
  : chromium.launch({ channel: process.env.BROWSER === 'edge' ? 'msedge' : 'chrome', headless: false, ...opts, args: [...args, ...(opts.args ?? [])] });
