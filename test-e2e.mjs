import { chromium } from 'playwright';

const EXT = '/Users/penglingwei/Documents/weread-dl/src';
const PROFILE = '/tmp/weread-dl-verify';
const URL = 'https://weread.qq.com/web/reader/3ff42483643425f44736837357132325943614b383354373148446f6235457a0bckecc32f3013eccbc87e4b62e';

const browser = await chromium.launchPersistentContext(PROFILE, {
  headless: false,
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
});
const page = browser.pages()[0] || await browser.newPage();

var logs = [];
page.on('console', msg => {
  var t = msg.text();
  if (t.includes('weread-dl') || msg.type() === 'error') logs.push('[' + msg.type() + '] ' + t.slice(0, 250));
});

console.log('1. Navigating to reading page...');
await page.goto(URL, { waitUntil: 'load', timeout: 30000 }).catch(e => console.log('  Nav:', e.message.slice(0, 80)));
await page.waitForTimeout(12000);

console.log('2. Page URL:', page.url().split('?')[0]);

var checks = await page.evaluate(() => {
  var r = {};
  r.panel = !!document.querySelector('#__weread_dl_panel__');
  r.exportBtn = !!document.querySelector('#__weread_dl_export__');
  r.autoRead = !!document.querySelector('#__weread_dl_auto_read__');
  r.panelVisible = r.panel ? document.querySelector('#__weread_dl_panel__').style.display !== 'none' : false;
  r.logLines = document.querySelector('#__weread_dl_panel__ > div:nth-child(3)')?.childElementCount || 0;
  return r;
});
console.log('3. UI:', JSON.stringify(checks));

var store = await page.evaluate(async () => {
  try {
    var bid = location.pathname.split('/').pop().split('k')[0];
    var db = await new Promise(r => { var req = indexedDB.open('weread_dl', 1); req.onsuccess = () => r(req.result); });
    var tx = db.transaction(['chapters', 'tocs', 'details'], 'readonly');
    var [tocs, chs, dets] = await Promise.all([
      new Promise(r => { tx.objectStore('tocs').get(bid).onsuccess = e => r(e.target.result); }),
      new Promise(r => { tx.objectStore('chapters').get(bid).onsuccess = e => r(e.target.result); }),
      new Promise(r => { tx.objectStore('details').get(bid).onsuccess = e => r(e.target.result); }),
    ]);
    return { toc: tocs?.toc?.length || 0, chapters: chs?.chapters?.length || 0, meta: !!dets?.detail };
  } catch (e) { return { error: e.message }; }
});
console.log('4. Storage:', JSON.stringify(store));

var panelLogs = await page.evaluate(() => {
  var el = document.querySelector('#__weread_dl_panel__ > div:nth-child(3)');
  if (!el) return [];
  return Array.from(el.children).slice(-5).map(d => d.textContent.replace(/^\d{2}:\d{2}:\d{2}\s*/, '').trim());
});
console.log('5. Last panel logs:');
panelLogs.forEach(l => console.log('   ' + l));

var passed = checks.panel && store.toc > 0 && store.chapters > 0;
console.log('\n' + (passed ? '✅ PASS' : '❌ FAIL'));
if (!checks.panel) console.log('   - Panel not found');
if (!store.toc) console.log('   - TOC not cached');
if (!store.chapters) console.log('   - Chapters not cached');
if (!store.meta) console.log('   - Metadata not cached');

await page.screenshot({ path: 'test-e2e.png' });
console.log('\nScreenshot: test-e2e.png');
console.log('Browser open. Ctrl+C to close.');
await new Promise(() => {});
