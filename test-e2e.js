const { chromium } = require('playwright');
const EXT = '/Users/penglingwei/Documents/weread-dl/src';
const PROFILE = '/tmp/wrd-e2e';
const URL = 'https://weread.qq.com/web/reader/3ff42483643425f44736837357132325943614b383354373148446f6235457a0bckecc32f3013eccbc87e4b62e';

(async () => {
  const browser = await chromium.launchPersistentContext(PROFILE, {
    headless: false,
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  const page = browser.pages()[0] || await browser.newPage();
  var errors = [];

  page.on('pageerror', err => errors.push(err.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text().slice(0, 200)); });

  // ---- Step 1: Login ----
  console.log('[1] 打开微信读书登录...');
  await page.goto('https://weread.qq.com/', { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});

  var loginStart = Date.now();
  while (Date.now() - loginStart < 90000) {
    var cookies = await browser.cookies('https://weread.qq.com');
    if (cookies.some(c => c.name === 'wr_skey' || c.name === 'wr_vid')) {
      console.log('[1] ✅ 检测到登录状态');
      break;
    }
    await page.waitForTimeout(2000);
  }

  // ---- Step 2: Navigate to reading page ----
  console.log('[2] 跳转到阅读页...');
  await page.goto(URL, { waitUntil: 'load', timeout: 30000 }).catch(e => console.log('   nav:', e.message.slice(0, 60)));
  await page.waitForTimeout(8000);

  // ---- Step 3: Check panel ----
  console.log('[3] 检查面板和自动翻页API...');
  var r1 = await page.evaluate(() => ({
    panel: !!document.querySelector('#__weread_dl_panel__'),
    toggle: !!document.querySelector('#__weread_dl_toggle__'),
    autoLabel: !!document.querySelector('#__weread_dl_auto_read__'),
    stateFn: typeof window.__weread_dl_auto_state,
    startFn: typeof window.__weread_dl_auto_start,
    pauseFn: typeof window.__weread_dl_auto_pause,
    stopFn: typeof window.__weread_dl_auto_stop,
  }));
  console.log('   ' + JSON.stringify(r1));

  // ---- Step 4: Check cached data ----
  console.log('[4] 检查缓存...');
  var r2 = await page.evaluate(async () => {
    try {
      var bid = location.pathname.split('/').pop().split('k')[0];
      var db = await new Promise(r => { var q = indexedDB.open('weread_dl', 1); q.onsuccess = () => r(q.result); });
      var tx = db.transaction(['chapters', 'tocs', 'details'], 'readonly');
      var [t, c, d] = await Promise.all([
        new Promise(r => { tx.objectStore('tocs').get(bid).onsuccess = e => r(e.target.result); }),
        new Promise(r => { tx.objectStore('chapters').get(bid).onsuccess = e => r(e.target.result); }),
        new Promise(r => { tx.objectStore('details').get(bid).onsuccess = e => r(e.target.result); }),
      ]);
      return { toc: t?.toc?.length || 0, chapters: c?.chapters?.length || 0, meta: !!d?.detail };
    } catch (e) { return { error: e.message }; }
  });
  console.log('   ' + JSON.stringify(r2));

  // ---- Step 5: Test state transitions ----
  console.log('[5] 自动翻页状态机测试...');
  var r3 = await page.evaluate(() => {
    try {
      var s = [];
      s.push(window.__weread_dl_auto_state().state);
      window.__weread_dl_auto_start({ direction: 'next', interval: 3, isScroll: false });
      s.push(window.__weread_dl_auto_state().state);
      window.__weread_dl_auto_pause();
      s.push(window.__weread_dl_auto_state().state);
      window.__weread_dl_auto_start({});
      s.push(window.__weread_dl_auto_state().state);
      window.__weread_dl_auto_stop();
      s.push(window.__weread_dl_auto_state().state);
      return { states: s };
    } catch (e) { return { error: e.message }; }
  });
  console.log('   ' + JSON.stringify(r3));

  // ---- Results ----
  await page.screenshot({ path: '/tmp/weread-e2e.png' });

  var pass = r1.panel && r2.toc > 0 && r2.chapters > 0 && r2.meta && !r3.error;
  console.log('\n========== ' + (pass ? '✅ PASS' : '❌ FAIL') + ' ==========');
  if (!r1.panel) console.log('  - Panel missing');
  if (!r1.stateFn) console.log('  - Auto state function missing');
  if (!r2.toc) console.log('  - No TOC');
  if (!r2.chapters) console.log('  - No chapters');
  if (!r2.meta) console.log('  - No metadata');
  if (r3.error) console.log('  - State error:', r3.error);
  if (errors.length) console.log('  - Console errors:', errors.slice(0, 3));

  await browser.close();
  process.exit(pass ? 0 : 1);
})().catch(e => { console.error('FATAL:', e.message); process.exit(1); });
