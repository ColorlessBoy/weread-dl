(() => {
  var wantStop = false, wantPause = false, isRunning = false, isPaused = false;
  var startTime = 0, totalChapters = 0, _bid = '', _cached = 0;
  var autoLog = function (msg) { var l = window.__weread_dl_log; if (l) l('auto', msg); };
  var setStatus = window.__weread_dl_setAutoRead || function () {};

  function sleep(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }

  function initAutoReadUI() {
    if (document.querySelector('#__weread_dl_auto_read__')) return;
    var span = document.createElement('span');
    span.id = '__weread_dl_auto_read__';
    span.style.cssText = 'position:fixed;top:20px;right:20px;z-index:99999;font-size:13px;font-weight:600;cursor:default;background:rgba(26,26,46,0.85);color:#a29bfe;padding:6px 12px;border:none;border-radius:6px';
    document.body.appendChild(span);
  }

  function fmtTime(ms) {
    var s = Math.floor(ms / 1000);
    if (s < 60) return s + '秒';
    var m = Math.floor(s / 60), sec = s % 60;
    if (m < 60) return m + '分' + sec + '秒';
    var h = Math.floor(m / 60); m = m % 60;
    return h + '时' + m + '分';
  }

  var _interval = 2;
  window.__weread_dl_getInterval = function () { return _interval; };
  window.__weread_dl_setInterval = function (s) { _interval = Math.max(1, s); };

  function getCachedInfo() {
    try {
      var parts = window.location.pathname.split('/');
      _bid = parts[parts.length - 1].split('k')[0];
      var req = indexedDB.open('weread_dl', 1);
      req.onsuccess = function () {
        var tx = req.result.transaction(['chapters', 'tocs'], 'readonly');
        tx.objectStore('chapters').get(_bid).onsuccess = function (e) {
          _cached = (e.target.result && Array.isArray(e.target.result.chapters)) ? e.target.result.chapters.filter(function(c){return c['/web/book/chapter/e_0']&&c['/web/book/chapter/e_1']&&c['/web/book/chapter/e_3'];}).length : 0;
        };
        tx.objectStore('tocs').get(_bid).onsuccess = function (e) {
          if (e.target.result && Array.isArray(e.target.result.toc)) totalChapters = e.target.result.toc.length;
        };
      };
    } catch (e) {}
  }
  setInterval(function () { getCachedInfo(); }, 3000);

  function isAllCached() {
    return new Promise(function (resolve) {
      try {
        var parts = window.location.pathname.split('/');
        var bid = parts[parts.length - 1].split('k')[0];
        var req = indexedDB.open('weread_dl', 1);
        req.onsuccess = function () {
          var tx = req.result.transaction(['chapters', 'tocs'], 'readonly');
          tx.objectStore('tocs').get(bid).onsuccess = function (e) {
            var tocObj = e.target.result;
            var total = (tocObj && Array.isArray(tocObj.toc)) ? tocObj.toc.length : 0;
            if (total === 0) { resolve(false); return; }
            tx.objectStore('chapters').get(bid).onsuccess = function (ev) {
              var chObj = ev.target.result;
              var cids = new Set();
              if (chObj && Array.isArray(chObj.chapters)) {
                chObj.chapters.forEach(function (c) {
                  if (c['/web/book/chapter/e_0'] && c['/web/book/chapter/e_1'] && c['/web/book/chapter/e_3']) cids.add(c.cid);
                });
              }
              var count = 0;
              tocObj.toc.forEach(function (ch) {
                var cid = window.weread_dl_utils.hash(ch.chapterUid);
                if (cids.has(cid)) count++;
              });
              resolve(count >= total && total > 0);
            };
          };
        };
        req.onerror = function () { resolve(false); };
      } catch (e) { resolve(false); }
    });
  }

  function getTimeInfo() {
    if (!startTime) return { elapsed: '', eta: '', cached: 0, page: 0 };
    var elapsed = Date.now() - startTime;
    var cached = Math.max(_cached, 1);
    var eta = '';
    if (totalChapters > 0 && cached < totalChapters) {
      var perChapter = elapsed / cached;
      eta = '预计剩余' + fmtTime((totalChapters - cached) * perChapter);
    }
    return { elapsed: '已用' + fmtTime(elapsed), eta: eta, cached: _cached, page: 0 };
  }

  function updateUI() {
    var el = document.querySelector('#__weread_dl_auto_read__');
    if (!el) return;
    var ti = getTimeInfo();
    if (isPaused) el.textContent = '⏸ ' + ti.elapsed + ' ' + ti.cached + '/' + totalChapters + '章';
    else if (isRunning) el.textContent = '▶ ' + ti.elapsed + ' ' + ti.eta;
    else el.textContent = '■ 自动阅读: 关';
  }

  function checkContinue() {
    if (wantStop) { isRunning = false; isPaused = false; updateUI(); return false; }
    if (wantPause) { isPaused = true; wantPause = false; updateUI(); return false; }
    return true;
  }

  // 大幅滚动触发内容加载
  function scrollDown() {
    var reader = document.querySelector('.renderTargetContainer') || document.querySelector('[class*="readerContent"]') || document.querySelector('[class*="reader"]');
    if (reader && reader !== document.documentElement) {
      reader.scrollTop += reader.clientHeight * 5;
    } else {
      window.scrollBy(0, window.innerHeight * 5);
    }
  }

  async function run() {
    if (!checkContinue()) return;
    isRunning = true; isPaused = false; updateUI();

    autoLog('开始（键盘翻页）');

    while (checkContinue()) {
      if (await isAllCached()) {
        autoLog('全部缓存完成!');
        isRunning = false; updateUI(); return;
      }

      // 先大幅滚动触发加载
      scrollDown();

      // 按右箭头翻页
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', bubbles: true }));

      updateUI();

      await sleep(_interval * 1000);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAutoReadUI);
  } else {
    initAutoReadUI();
  }

  function updateTotalChapters() {
    try {
      var parts = window.location.pathname.split('/');
      var bid = parts[parts.length - 1].split('k')[0];
      var req = indexedDB.open('weread_dl', 1);
      req.onsuccess = function () {
        var tx = req.result.transaction('tocs', 'readonly');
        tx.objectStore('tocs').get(bid).onsuccess = function (e) {
          if (e.target.result && Array.isArray(e.target.result.toc)) totalChapters = e.target.result.toc.length;
        };
      };
    } catch (e) {}
  }

  window.__weread_dl_auto_state = function () {
    var ti = getTimeInfo();
    return Object.assign({ state: isPaused ? 'paused' : (isRunning ? 'running' : 'idle'), page: 0, elapsed: ti.elapsed, eta: ti.eta, total: totalChapters, cached: ti.cached, estTotal: totalChapters, interval: _interval });
  };

  window.__weread_dl_auto_start = function (args) {
    if (isRunning && !isPaused) { autoLog('已在运行中'); return; }
    if (isPaused) {
      wantPause = false; isPaused = false; isRunning = true; updateUI();
      run(); return;
    }
    wantStop = false; wantPause = false; startTime = Date.now();
    updateTotalChapters(); getCachedInfo();
    autoLog('启动');
    run();
  };

  window.__weread_dl_auto_pause = function () {
    if (!isRunning || isPaused) return;
    wantPause = true; autoLog('已暂停');
  };

  window.__weread_dl_auto_stop = function () {
    if (!isRunning && !isPaused) return;
    wantStop = true; updateUI(); autoLog('已停止');
  };

  chrome.runtime.onMessage.addListener(function (msg) {
    switch (msg.type) {
      case 'start': window.__weread_dl_auto_start(msg.args); break;
      case 'pause': window.__weread_dl_auto_pause(); break;
      case 'stop': window.__weread_dl_auto_stop(); break;
    }
  });
})();