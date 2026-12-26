import { chromium } from 'playwright';
/** Installed Chrome with the real GPU, so that timings mean something. */
export const launch = (opts = {}) => chromium.launch({ channel: 'chrome', headless: false, ...opts,
  args: ['--window-position=40,40', '--autoplay-policy=no-user-gesture-required', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', ...(opts.args ?? [])] });
