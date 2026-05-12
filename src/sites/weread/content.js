(() => {
  var MSGS = [], panel = null, contentEl = null, progressEl = null, autoReadEl = null;

  var toggleBtn = null;

  function togglePanel(show) {
    if (!panel) return;
    if (show === undefined) show = panel.style.display === 'none';
    panel.style.display = show ? 'flex' : 'none';
    if (toggleBtn) toggleBtn.style.display = show ? 'none' : 'flex';
  }

  function initUI() {
    try {
    if (document.querySelector('#__weread_dl_panel__')) return;
    console.log('[weread-dl] initUI starting');
    var parts = window.location.pathname.split('/');
    var bid = parts[parts.length - 1].split('k')[0];

    // Floating restore button (shown when panel is closed)
    toggleBtn = document.createElement('div');
    toggleBtn.id = '__weread_dl_toggle__';
    toggleBtn.title = '打开导出面板';
    toggleBtn.style.cssText = 'position:fixed;bottom:20px;right:20px;z-index:99999;width:44px;height:44px;border-radius:50%;background:#00b894;color:#fff;font-size:20px;display:none;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 4px 16px rgba(0,184,148,0.4);transition:all 0.3s';
    toggleBtn.textContent = '📖';
    toggleBtn.onclick = function () { togglePanel(true); };
    toggleBtn.onmouseenter = function () { toggleBtn.style.transform = 'scale(1.1)'; };
    toggleBtn.onmouseleave = function () { toggleBtn.style.transform = 'scale(1)'; };
    document.body.appendChild(toggleBtn);

    // === Status Panel ===
    panel = document.createElement('div');
    panel.id = '__weread_dl_panel__';
    panel.style.cssText = 'position:fixed;bottom:20px;right:20px;z-index:99999;width:460px;max-height:480px;background:#1a1a2e;color:#e0e0e0;border-radius:10px;box-shadow:0 8px 32px rgba(0,0,0,0.5);font:13px/1.5 -apple-system,BlinkMacSystemFont,sans-serif;display:flex;flex-direction:column;overflow:hidden;transition:all 0.3s';

    // Header
    var hdr = document.createElement('div');
    hdr.style.cssText = 'display:flex;align-items:center;justify-content:space-between;padding:10px 14px;background:#16213e;border-radius:10px 10px 0 0;cursor:pointer';
    var titleSpan = document.createElement('span');
    titleSpan.id = '__weread_dl_panel_title__';
    var ver = '1.0';
    try { ver = chrome.runtime.getManifest().version; } catch(e) {}
    titleSpan.textContent = '📖 微信读书导出助手';
    titleSpan.style.cssText = 'font-weight:700;font-size:14px;color:#fff';
    var minBtn = document.createElement('button');
    minBtn.textContent = '—';
    minBtn.title = '最小化';
    minBtn.style.cssText = 'background:0;border:none;color:#888;font-size:18px;cursor:pointer;padding:0 6px';
    minBtn.onclick = function (e) { e.stopPropagation(); togglePanel(false); };
    var closeBtn = document.createElement('button');
    closeBtn.textContent = '✕';
    closeBtn.title = '关闭';
    closeBtn.style.cssText = 'background:0;border:none;color:#888;font-size:16px;cursor:pointer;padding:0 6px;margin-left:4px';
    closeBtn.onclick = function (e) { e.stopPropagation(); togglePanel(false); };
    hdr.appendChild(titleSpan);
    hdr.appendChild(minBtn);
    panel.appendChild(hdr);

    // Progress bar + count
    var progRow = document.createElement('div');
    progRow.style.cssText = 'padding:6px 14px;display:flex;align-items:center;gap:10px;background:#16213e';
    var barOuter = document.createElement('div');
    barOuter.style.cssText = 'flex:1;height:6px;background:#2a2a4a;border-radius:3px;overflow:hidden';
    var barInner = document.createElement('div');
    barInner.id = '__weread_dl_bar__';
    barInner.style.cssText = 'height:100%;width:0%;background:linear-gradient(90deg,#00b894,#00cec9);border-radius:3px;transition:width 0.5s';
    barOuter.appendChild(barInner);
    var countSpan = document.createElement('span');
    countSpan.id = '__weread_dl_count__';
    countSpan.textContent = '0/0';
    countSpan.style.cssText = 'font-size:12px;color:#b2bec3;white-space:nowrap';
    progRow.appendChild(barOuter);
    progRow.appendChild(countSpan);
    panel.appendChild(progRow);

    // Auto-read controls row
    var autoCtrlRow = document.createElement('div');
    autoCtrlRow.style.cssText = 'display:flex;align-items:center;gap:8px;padding:2px 14px;background:#16213e';
    var intervalLabel = document.createElement('span');
    intervalLabel.textContent = '间隔';
    intervalLabel.style.cssText = 'font-size:11px;color:#636e72';
    var intervalInput = document.createElement('input');
    intervalInput.type = 'number';
    intervalInput.min = '2';
    intervalInput.max = '60';
    intervalInput.value = '5';
    intervalInput.style.cssText = 'width:45px;padding:2px 4px;border:1px solid #2a2a4a;border-radius:3px;background:#0f0f23;color:#dfe6e9;font-size:12px;text-align:center';
    intervalInput.onchange = function () {
      if (window.__weread_dl_setInterval) window.__weread_dl_setInterval(parseInt(this.value) || 5);
    };
    var intervalUnit = document.createElement('span');
    intervalUnit.textContent = '秒/页';
    intervalUnit.style.cssText = 'font-size:11px;color:#636e72';
    // Auto-read label
    autoReadEl = document.createElement('span');
    autoReadEl.style.cssText = 'font-size:11px;color:#b2bec3;margin-left:auto';
    autoReadEl.textContent = '⏹ 自动阅读: 未启动';
    autoCtrlRow.appendChild(intervalLabel);
    autoCtrlRow.appendChild(intervalInput);
    autoCtrlRow.appendChild(intervalUnit);
    autoCtrlRow.appendChild(autoReadEl);
    panel.appendChild(autoCtrlRow);
 
    // Log content area
    contentEl = document.createElement('div');
    contentEl.style.cssText = 'flex:1;overflow-y:auto;padding:8px 14px;background:#0f0f23;min-height:200px;max-height:280px';
    contentEl.innerHTML = '<div style="color:#636e72;font-style:italic;padding:4px 0">等待页面加载...</div>';
    panel.appendChild(contentEl);

    // Footer buttons
    var ft = document.createElement('div');
    ft.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;padding:10px 14px;background:#16213e;border-radius:0 0 10px 10px';
    var btnStyle = 'flex:1;min-width:60px;padding:8px 4px;border:none;border-radius:6px;font-size:12px;font-weight:600;cursor:pointer;color:#fff;text-align:center;white-space:nowrap;transition:all 0.15s';
    var makeBtn = function (text, bg, hoverBg, onClick) {
      var b = document.createElement('button');
      b.textContent = text;
      b.style.cssText = btnStyle + ';background:' + bg;
      b.onmouseenter = function () { b.style.background = hoverBg; };
      b.onmouseleave = function () { b.style.background = bg; };
      b.onclick = onClick;
      return b;
    };

    // Button state management
    var autoStartBtn, autoMidBtn;
    var autoState = 'idle';

    var autoTimeEl = document.createElement('div');

    function updateAutoBtns() {
      var info = window.__weread_dl_auto_state ? window.__weread_dl_auto_state() : { state: 'idle', page: 0, elapsed: '', eta: '', total: 0 };
      if (autoTimeEl) {
        if (info.state === 'running' || info.state === 'paused') {
          autoTimeEl.textContent = info.elapsed + ' | ' + info.page + '页 ' + info.cached + '/' + info.total + '章 ' + info.eta;
        } else {
          autoTimeEl.textContent = '';
        }
      }
      if (info.state === 'running') {
        autoStartBtn.textContent = '⏸ 暂停';
        autoStartBtn.style.background = '#fdcb6e';
        autoStartBtn.style.color = '#1a1a2e';
        autoMidBtn.textContent = '■ 停止';
        autoMidBtn.style.background = '#d63031';
        autoMidBtn.style.color = '#fff';
      } else if (info.state === 'paused') {
        autoStartBtn.textContent = '▶ 继续';
        autoStartBtn.style.background = '#00b894';
        autoStartBtn.style.color = '#fff';
        autoMidBtn.textContent = '■ 停止';
        autoMidBtn.style.background = '#d63031';
        autoMidBtn.style.color = '#fff';
      } else {
        autoStartBtn.textContent = '▶ 自动翻页';
        autoStartBtn.style.background = '#6c5ce7';
        autoStartBtn.style.color = '#fff';
        autoMidBtn.textContent = '–';
        autoMidBtn.style.background = '#636e72';
        autoMidBtn.style.color = '#b2bec3';
      }
    }
    setInterval(updateAutoBtns, 1000);

    autoStartBtn = makeBtn('▶ 自动翻页', '#6c5ce7', '#5a4bd1', function () {
      if (window.__weread_dl_auto_start) {
        var info = window.__weread_dl_auto_state ? window.__weread_dl_auto_state() : { state: 'idle' };
        if (info.state === 'running') {
          window.__weread_dl_auto_pause();
          log('auto', '已暂停');
        } else {
          window.__weread_dl_auto_start({ direction: 'next', interval: parseInt(intervalInput.value) || 2, isScroll: true });
          log('auto', '已启动/继续');
        }
      } else {
        log('warning', '自动翻页模块未加载');
      }
    });
    autoMidBtn = makeBtn('–', '#636e72', '#555', function () {
      if (window.__weread_dl_auto_state && window.__weread_dl_auto_state() !== 'idle') {
        window.__weread_dl_auto_stop();
        log('auto', '已停止');
      }
    });
    ft.appendChild(autoStartBtn);
    ft.appendChild(autoMidBtn);
    ft.appendChild(makeBtn('📄 HTML', '#0984e3', '#0766b5', function () {
      log('info', '正在生成HTML...');
      window.weread_dl_store.generateHTML();
    }));
    ft.appendChild(makeBtn('📚 EPUB', '#00b894', '#00a381', function () {
      log('info', '正在生成EPUB...');
      window.weread_dl_store.generateEPUB();
    }));
    ft.appendChild(makeBtn('🗑 清理', '#e17055', '#d63031', function () {
      window.weread_dl_store.clearBookData(bid).then(function () {
        log('success', '缓存已清理');
        setTimeout(function () { location.reload(); }, 1000);
      }).catch(function (e) {
        log('error', '清理失败: ' + e.message);
      });
    }));
    autoTimeEl.style.cssText = 'padding:2px 14px;font-size:11px;color:#636e72;background:#16213e;text-align:center';
    autoTimeEl.textContent = '';
    panel.appendChild(ft);
    panel.insertBefore(autoTimeEl, ft);

    document.body.appendChild(panel);
    log('info', '面板已加载，等待数据...');

    // Initial progress
    updateProgress();
    setInterval(updateProgress, 3000);
    window.weread_dl_store.initBookState(bid);
  } catch (e) { console.error('[weread-dl] initUI error:', e.message); }
  }

  function log(level, msg) {
    var time = new Date();
    var ts = time.getHours().toString().padStart(2,'0') + ':' + time.getMinutes().toString().padStart(2,'0') + ':' + time.getSeconds().toString().padStart(2,'0');
    var icons = { info: 'ℹ️', success: '✅', warning: '⚠️', error: '❌', auto: '▶', download: '📥', ready: '📖' };
    var colors = { info: '#74b9ff', success: '#00b894', warning: '#fdcb6e', error: '#ff7675', auto: '#a29bfe', download: '#00cec9', ready: '#dfe6e9' };
    var icon = icons[level] || '•';
    var color = colors[level] || '#b2bec3';

    console.debug('[weread-dl]', msg);

    if (!contentEl) return;
    var line = document.createElement('div');
    line.style.cssText = 'padding:2px 0;font-size:12px;line-height:1.6;word-break:break-all';
    line.innerHTML = '<span style="color:#636e72;margin-right:6px">' + ts + '</span><span style="margin-right:4px">' + icon + '</span><span style="color:' + color + '">' + escapeHtml(msg) + '</span>';
    contentEl.appendChild(line);
    contentEl.scrollTop = contentEl.scrollHeight;

    // Keep max 100 messages
    while (contentEl.children.length > 100) contentEl.removeChild(contentEl.firstChild);
  }

  function escapeHtml(s) {
    return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  function updateProgress() {
    if (!window.weread_dl_store) return;
    var parts = window.location.pathname.split('/');
    var bid = parts[parts.length - 1].split('k')[0];
    window.weread_dl_store.getBookProgress(bid).then(function (p) {
      var bar = document.querySelector('#__weread_dl_bar__');
      var count = document.querySelector('#__weread_dl_count__');
      var title = document.querySelector('#__weread_dl_panel_title__');
      if (bar) {
        var pct = p.total > 0 ? Math.round(p.downloaded / p.total * 100) : 0;
        bar.style.width = pct + '%';
      }
      if (count) count.textContent = p.downloaded + '/' + p.total;
      if (title && p.title) title.textContent = '📖 ' + p.title.slice(0, 30) + (p.title.length > 30 ? '..' : '');
    });
  }

  function setAutoReadStatus(text, isRunning) {
    if (autoReadEl) {
      autoReadEl.textContent = (isRunning ? '▶' : '⏹') + ' ' + text;
      autoReadEl.style.color = isRunning ? '#a29bfe' : '#b2bec3';
    }
  }

  // Init when DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initUI);
  } else {
    initUI();
  }

  // Lookup chapter name from titles map (stored by updateChapterTitles)
  function getChapterTitle(cid) {
    if (window.weread_dl_store) window.weread_dl_store.getChapterTitleByCid(cid);
  }

  // Expose logger for auto.js and others
  window.__weread_dl_log = log;
  window.__weread_dl_setAutoRead = setAutoReadStatus;

  var _loggedChapters = {};

  // === Receive intercepted API data ===
  window.addEventListener('message', function (event) {
    if (!event.data || event.data.from !== 'weread-dl') return;

    var data = event.data;
    if (data.site !== 'https://weread.qq.com') return;

    var pathname = data.pathname, search = data.search, request = data.request, response = data.response;
    var bookId;

    switch (pathname) {
      case '/web/book/chapter/e_0':
      case '/web/book/chapter/t_0': {
        var req = JSON.parse(request);
        if (!_loggedChapters[req.c]) {
          _loggedChapters[req.c] = true;
          setTimeout(function () { getChapterTitle(req.c); }, 200);
        }
        window.weread_dl_store.storeBookChapter(req.b, req.c, pathname, response).then(function () {
          window.weread_dl_store.markChapterDownloaded(req.c);
        });
        break;
      }
      case '/web/book/chapter/e_1':
      case '/web/book/chapter/e_2':
      case '/web/book/chapter/e_3':
      case '/web/book/chapter/t_1': {
        var req = JSON.parse(request);
        window.weread_dl_store.storeBookChapter(req.b, req.c, pathname, response).then(function () {
          window.weread_dl_store.markChapterDownloaded(req.c);
        });
        break;
      }
      case '/web/book/outline': {
        if (request) {
          var rd = JSON.parse(request);
          bookId = rd.bookId;
        }
        if (bookId) {
          window.weread_dl_store.storeBookToc(bookId, JSON.parse(response)).then(function () {
            log('success', '已获取书籍目录');
            return window.weread_dl_store.updatePageCatalog(window.weread_dl_utils.hash(bookId));
          }).then(function () {
            log('info', '目录已同步到界面');
          });
        }
        break;
      }
      case '/web/book/readInfo': {
        bookId = new URLSearchParams(search).get('bookId');
        if (bookId) {
          window.weread_dl_store.storeBookDetail(bookId, JSON.parse(response)).then(function () {
            log('ready', '已获取书籍元数据');
          });
        }
        break;
      }
      case '/web/book/publicinfos':
      case '/web/book/chapterInfos':
      case '/web/book/publicchapterInfos': {
        bookId = JSON.parse(request).bookIds[0];
        if (pathname === '/web/book/publicinfos' || pathname === '/web/book/info') {
          window.weread_dl_store.storeBookDetail(bookId, JSON.parse(response)).then(function () {
            log('ready', '已获取书籍元数据');
          });
        } else {
          window.weread_dl_store.storeBookToc(bookId, JSON.parse(response)).then(function () {
            log('success', '已获取书籍目录');
            return window.weread_dl_store.updatePageCatalog(window.weread_dl_utils.hash(bookId));
          });
        }
        break;
      }
      case '/web/book/info': {
        bookId = new URLSearchParams(search).get('bookId');
        if (bookId) {
          window.weread_dl_store.storeBookDetail(bookId, JSON.parse(response)).then(function () {
            log('ready', '已获取书籍元数据');
          });
        }
        break;
      }
    }
  });

  // === 测试指令桥接 ===
  window.addEventListener('message', function (event) {
    if (!event.data || event.data.from !== 'weread-dl-test') return;
    var cmd = event.data.cmd;
    try {
      if (cmd === 'start-auto') {
        if (window.__weread_dl_auto_start) {
          window.__weread_dl_auto_start({ direction: 'next', interval: event.data.interval || 3, isScroll: true });
        }
      } else if (cmd === 'stop-auto') {
        if (window.__weread_dl_auto_stop) window.__weread_dl_auto_stop();
      } else if (cmd === 'generate-html') {
        if (window.weread_dl_store) window.weread_dl_store.generateHTML();
      } else if (cmd === 'generate-epub') {
        if (window.weread_dl_store) window.weread_dl_store.generateEPUB();
      } else if (cmd === 'get-epub-data') {
        if (window.weread_dl_store) {
          window.weread_dl_store.generateEPUBData().then(function(result) {
            document.body.setAttribute('data-weread-epub', JSON.stringify(result));
          });
        }
      }
    } catch (e) { console.warn('[weread-dl] test cmd error:', e.message); }
  });
})();
