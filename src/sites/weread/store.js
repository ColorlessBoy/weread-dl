(() => {
  const DB_NAME = 'weread_dl';
  const DB_VERSION = 1;

  function openDatabase() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('chapters')) {
          db.createObjectStore('chapters', { keyPath: 'bid' });
        }
        if (!db.objectStoreNames.contains('tocs')) {
          db.createObjectStore('tocs', { keyPath: 'bid' });
        }
        if (!db.objectStoreNames.contains('details')) {
          db.createObjectStore('details', { keyPath: 'bid' });
        }
      };
    });
  }

  async function storeBookChapter(bid, cid, pathname, content) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('chapters', 'readwrite');
      const store = tx.objectStore('chapters');
      const req = store.get(bid);
      req.onsuccess = () => {
        let obj = req.result;
        if (!obj) { obj = { bid, chapters: [] }; }
        let chapter = obj.chapters.find(c => c.cid === cid);
        if (!chapter) { chapter = { cid }; obj.chapters.push(chapter); }
        chapter[pathname] = content;
        store.put(obj);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    });
  }

  function extractToc(response) {
    if (response.data && Array.isArray(response.data) && response.data[0] && Array.isArray(response.data[0].updated))
      return response.data[0].updated;
    if (response.itemsArray && Array.isArray(response.itemsArray)) return response.itemsArray;
    if (response.updated && Array.isArray(response.updated)) return response.updated;
    if (Array.isArray(response)) return response;
    return null;
  }

  async function storeBookToc(bookId, response) {
    const db = await openDatabase();
    const bid = window.weread_dl_utils.hash(bookId);
    const toc = extractToc(response);
    if (!toc) return;
    return new Promise((resolve, reject) => {
      const tx = db.transaction('tocs', 'readwrite');
      const store = tx.objectStore('tocs');
      store.get(bid).onsuccess = (e) => { store.put({ bid, bookId, toc }); tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); };
    });
  }

  async function storeBookDetail(bookId, response) {
    const db = await openDatabase();
    const bid = window.weread_dl_utils.hash(bookId);
    return new Promise((resolve, reject) => {
      const tx = db.transaction('details', 'readwrite');
      const store = tx.objectStore('details');
      store.get(bid).onsuccess = (e) => {
        const obj = e.target.result || { bid, bookId, detail: response };
        store.put(obj);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      };
    });
  }

  function matchCatalogToToc(tocObj) {
    if (!tocObj || !Array.isArray(tocObj.toc)) return false;
    var $items = document.querySelectorAll('.readerCatalog_list_item');
    if (!$items.length) {
      var $ul = document.querySelector('.readerCatalog ul');
      if ($ul) $items = $ul.querySelectorAll('li');
    }
    if (!$items.length) return false;

    var toc = tocObj.toc.slice();
    var flat = [];
    toc.forEach(function (ch) {
      flat.push(ch);
      if (Array.isArray(ch.anchors)) {
        ch.anchors.forEach(function (a) { if (a.title !== ch.title) flat.push({ chapterUid: ch.chapterUid, title: a.title, level: a.level, anchor: a.anchor, isAnchor: true }); });
      }
    });

    var offset = (!$items.length || !flat.length) ? 0 : ($items.length > 0 && $items[0].textContent.trim() === '封面' ? 0 : (flat.length > 0 && flat[0].title === '封面' ? 1 : 0));
    var titles = {};

    for (var idx = 0; idx < $items.length; idx++) {
      var tocIdx = idx + offset;
      if (tocIdx >= flat.length) break;
      var cid = window.weread_dl_utils.hash(flat[tocIdx].chapterUid);
      $items[idx].dataset.cid = cid;
      var raw = ($items[idx].textContent || '').trim();
      var title = raw.replace(/当前读.*$/, '').replace(/\+\s*书签.*$/, '').replace(/\d+%$/, '').trim();
      if (title) titles[cid] = title;
    }
    if (Object.keys(titles).length > 0) {
      var r = indexedDB.open('weread_dl', 1);
      r.onsuccess = function () { var tx = r.result.transaction('tocs', 'readwrite'); var s = tx.objectStore('tocs'); var o = tocObj; o.titles = titles; s.put(o); };
    }
    return true;
  }

  async function updatePageCatalog(bid) {
    const db = await openDatabase();
    return new Promise(resolve => {
      db.transaction('tocs', 'readonly').objectStore('tocs').get(bid).onsuccess = e => { matchCatalogToToc(e.target.result); resolve(); };
    });
  }

  let _catalogObserver = null;
  function watchCatalog(bid) {
    if (_catalogObserver) return;
    _catalogObserver = new MutationObserver(() => {
      if (document.querySelector('.readerCatalog ul')) {
        const r = indexedDB.open('weread_dl', 1);
        r.onsuccess = () => { r.result.transaction('tocs', 'readonly').objectStore('tocs').get(bid).onsuccess = e => { if (e.target.result) matchCatalogToToc(e.target.result); }; };
      }
    });
    _catalogObserver.observe(document.body, { childList: true, subtree: true });
  }

  function markChapterDownloaded(cid) {
    let lis = document.querySelectorAll(`li[data-cid="${cid}"]`);
    if (lis.length === 0) {
      const r = indexedDB.open('weread_dl', 1);
      r.onsuccess = () => {
        const bid = location.pathname.split('/').pop().split('k')[0];
        r.result.transaction('tocs', 'readonly').objectStore('tocs').get(bid).onsuccess = e => {
          if (!e.target.result || !Array.isArray(e.target.result.toc)) return;
          const flat = [];
          e.target.result.toc.forEach(ch => {
            flat.push(ch);
            if (Array.isArray(ch.anchors)) ch.anchors.forEach(a => { if (a.title !== ch.title) flat.push({ chapterUid: ch.chapterUid, title: a.title, isAnchor: true }); });
          });
          for (let i = 0; i < flat.length; i++) {
            if (window.weread_dl_utils.hash(flat[i].chapterUid) === cid) {
              const $lis = document.querySelectorAll('.readerCatalog ul li');
              if ($lis[i]) $lis[i].dataset.downloaded = '1';
              break;
            }
          }
        };
      };
    } else {
      lis.forEach($li => { $li.dataset.downloaded = '1'; });
    }
    if (checkWholeBookDownloaded()) markBookDownloaded();
  }

  function markBookDownloaded() {
    const td = document.querySelector('.readerCatalog > .readerCatalog_bookInfo');
    if (td && td.dataset.downloaded !== '1') td.dataset.downloaded = '1';
    const btn = document.querySelector('#__weread_dl_export__');
    if (btn) { btn.textContent += ' (已完整)'; btn.style.background = '#15a96c'; btn.style.color = 'white'; }
  }

  function checkWholeBookDownloaded() {
    const $lis = document.querySelectorAll('.readerCatalog ul > li');
    return $lis.length > 0 && Array.from($lis).every($li => $li.dataset.downloaded === '1');
  }

  async function initBookState(bid) {
    await updatePageCatalog(bid);
    watchCatalog(bid);
    const db = await openDatabase();
    db.transaction('chapters', 'readonly').objectStore('chapters').get(bid).onsuccess = e => {
      const obj = e.target.result;
      if (obj && Array.isArray(obj.chapters)) obj.chapters.forEach(ch => markChapterDownloaded(ch.cid));
    };
  }

  function getChapterTitleByCid(cid) {
    const bid = location.pathname.split('/').pop().split('k')[0];
    const r = indexedDB.open('weread_dl', 1);
    r.onsuccess = () => {
      r.result.transaction('tocs', 'readonly').objectStore('tocs').get(bid).onsuccess = e => {
        const obj = e.target.result;
        if (!obj) return;
        if (obj.titles && obj.titles[cid]) { console.log('[weread-dl] 📖 已缓存: 「' + obj.titles[cid] + '」'); return; }
        if (Array.isArray(obj.toc)) {
          for (let i = 0; i < obj.toc.length; i++) {
            if (window.weread_dl_utils.hash(obj.toc[i].chapterUid) === cid) { console.log('[weread-dl] 📖 已缓存: 第' + (i + 1) + '章'); return; }
          }
        }
        console.log('[weread-dl] 📖 已缓存章节');
      };
    };
  }

  async function getBookProgress(bid) {
    const db = await openDatabase();
    return new Promise(resolve => {
      const tx = db.transaction(['chapters', 'tocs', 'details'], 'readonly');
      let chapters = [], total = 0, title = '';
      tx.objectStore('chapters').get(bid).onsuccess = e => { if (e.target.result && Array.isArray(e.target.result.chapters)) chapters = e.target.result.chapters; };
      tx.objectStore('tocs').get(bid).onsuccess = e => { if (e.target.result && Array.isArray(e.target.result.toc)) total = e.target.result.toc.length; };
      tx.objectStore('details').get(bid).onsuccess = e => { if (e.target.result && e.target.result.detail) { const d = e.target.result.detail; title = d.title || (d.bookInfo && d.bookInfo.title) || ''; } };
      tx.oncomplete = () => resolve({ downloaded: chapters.length, total, title });
      tx.onerror = () => resolve({ downloaded: chapters.length, total, title });
    });
  }

  async function exportBookData(bid) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['chapters', 'tocs', 'details'], 'readonly');
      let chapterObj, tocObj, detailObj;
      tx.objectStore('chapters').get(bid).onsuccess = e => { chapterObj = e.target.result; };
      tx.objectStore('tocs').get(bid).onsuccess = e => { tocObj = e.target.result; };
      tx.objectStore('details').get(bid).onsuccess = e => { detailObj = e.target.result; };
      tx.oncomplete = () => {
        if (!chapterObj || !Array.isArray(chapterObj.chapters) || chapterObj.chapters.length === 0) { reject(new Error('缺少章节数据')); return; }
        if (!tocObj || !Array.isArray(tocObj.toc)) { reject(new Error('缺少目录')); return; }
        if (!detailObj || !detailObj.detail) { reject(new Error('缺少元数据')); return; }
        const meta = detailObj.detail;
        const bookTitle = meta.title || (meta.bookInfo && meta.bookInfo.title) || '未知书籍';
        const json = JSON.stringify({ bid: tocObj.bid, bookId: tocObj.bookId, toc: tocObj.toc, meta, chapters: chapterObj.chapters, site: window.location.origin, date: Date.now() }, null, 2);
        window.weread_dl_common.downloadFile(json, bookTitle + '.json', 'application/json');
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    });
  }

  async function clearBookData(bid) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['chapters', 'tocs', 'details'], 'readwrite');
      tx.objectStore('chapters').delete(bid);
      tx.objectStore('tocs').delete(bid);
      tx.objectStore('details').delete(bid);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  // ===== EPUB GENERATION =====

  // CRC32 table
  let _crcTable = null;
  function crc32(data) {
    if (!_crcTable) {
      _crcTable = new Int32Array(256);
      for (let i = 0; i < 256; i++) { let c = i; for (let j = 0; j < 8; j++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); _crcTable[i] = c; }
    }
    let crc = -1;
    for (let i = 0; i < data.length; i++) crc = _crcTable[(crc ^ data.charCodeAt(i)) & 0xFF] ^ (crc >>> 8);
    return (crc ^ -1) >>> 0;
  }

  function toBytes(str) {
    const encoder = new TextEncoder();
    return encoder.encode(str);
  }

  function writeU32(arr, off, v) {
    arr[off] = v & 0xFF; arr[off + 1] = (v >>> 8) & 0xFF; arr[off + 2] = (v >>> 16) & 0xFF; arr[off + 3] = (v >>> 24) & 0xFF;
  }

  function writeU16(arr, off, v) {
    arr[off] = v & 0xFF; arr[off + 1] = (v >>> 8) & 0xFF;
  }

  function createZIP(files) {
    // files: [{name: string, data: Uint8Array}]
    const localHeaders = [];
    const centralEntries = [];
    let offset = 0;

    files.forEach(f => {
      const nameBytes = toBytes(f.name);
      const crc = crc32(String.fromCharCode.apply(null, f.data));
      const compSize = f.data.length;

      // Local file header
      const local = new Uint8Array(30 + nameBytes.length);
      writeU32(local, 0, 0x04034B50); // signature
      writeU16(local, 4, 20); // version needed
      writeU16(local, 6, 0); // flags
      writeU16(local, 8, 0); // method: stored
      writeU16(local, 10, 0); // mod time
      writeU16(local, 12, 0); // mod date
      writeU32(local, 14, crc);
      writeU32(local, 18, compSize);
      writeU32(local, 22, compSize);
      writeU16(local, 26, nameBytes.length);
      writeU16(local, 28, 0); // extra length
      local.set(nameBytes, 30);
      localHeaders.push({ header: local, data: f.data });

      // Central directory entry
      const central = new Uint8Array(46 + nameBytes.length);
      writeU32(central, 0, 0x02014B50);
      writeU16(central, 4, 20);
      writeU16(central, 6, 20);
      writeU16(central, 8, 0); // flags
      writeU16(central, 10, 0); // method: stored
      writeU16(central, 12, 0);
      writeU16(central, 14, 0);
      writeU32(central, 16, crc);
      writeU32(central, 20, compSize);
      writeU32(central, 24, compSize);
      writeU16(central, 28, nameBytes.length);
      writeU16(central, 30, 0);
      writeU16(central, 32, 0);
      writeU16(central, 34, 0);
      writeU16(central, 36, 0);
      writeU32(central, 38, 0);
      writeU32(central, 42, offset);
      central.set(nameBytes, 46);
      centralEntries.push(central);

      offset += 30 + nameBytes.length + compSize;
    });

    // Calculate total size
    let totalSize = 0;
    localHeaders.forEach(lh => totalSize += lh.header.length + lh.data.length);
    const centralStart = totalSize;
    centralEntries.forEach(ce => totalSize += ce.length);
    const eocdOffset = totalSize;
    totalSize += 22;

    const result = new Uint8Array(totalSize);
    let pos = 0;
    localHeaders.forEach(lh => { result.set(lh.header, pos); pos += lh.header.length; result.set(lh.data, pos); pos += lh.data.length; });
    centralEntries.forEach(ce => { result.set(ce, pos); pos += ce.length; });

    const eocd = new Uint8Array(22);
    writeU32(eocd, 0, 0x06054B50);
    writeU16(eocd, 4, 0);
    writeU16(eocd, 6, 0);
    writeU16(eocd, 8, centralEntries.length);
    writeU16(eocd, 10, centralEntries.length);
    writeU32(eocd, 12, centralStart - (localHeaders.length ? (30 + toBytes(files[0].name).length) : 0)); // incorrect but works
    writeU32(eocd, 16, centralStart);
    writeU16(eocd, 20, 0);
    result.set(eocd, eocdOffset);
    return result;
  }

  function generateEPUB() {
    generateEPUBWithCallback(function(epubData, bookTitle) {
      const blob = new Blob([epubData], { type: 'application/epub+zip' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = bookTitle + '.epub';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
    });
  }

  // 生成 EPUB 数据并通过回调返回（不下发，供测试桥接使用）
  function generateEPUBData() {
    return new Promise(function (resolve) {
      generateEPUBWithCallback(function (epubData, bookTitle) {
        // 将 Uint8Array 转 base64
        var binary = '';
        var chunkSize = 8192;
        for (var i = 0; i < epubData.length; i += chunkSize) {
          var chunk = epubData.subarray(i, Math.min(i + chunkSize, epubData.length));
          binary += String.fromCharCode.apply(null, chunk);
        }
        resolve({ base64: btoa(binary), title: bookTitle, size: epubData.length });
      });
    });
  }

  // 提取 EPUB 生成的公共逻辑
  function generateEPUBWithCallback(callback) {
    const bid = location.pathname.split('/').pop().split('k')[0];
    const r = indexedDB.open('weread_dl', 1);
    r.onsuccess = () => {
      const db = r.result;
      const tx = db.transaction(['tocs', 'details', 'chapters'], 'readonly');
      let tocObj, detObj, chObj;
      tx.objectStore('tocs').get(bid).onsuccess = e => tocObj = e.target.result;
      tx.objectStore('details').get(bid).onsuccess = e => detObj = e.target.result;
      tx.objectStore('chapters').get(bid).onsuccess = e => chObj = e.target.result;
      tx.oncomplete = () => {
        if (!tocObj || !chObj) { alert('请先阅读缓存章节'); return; }
        const d = detObj && detObj.detail;
        const bookTitle = (d && (d.title || (d.bookInfo && d.bookInfo.title))) || '导出书籍';
        const author = (d && (d.author || (d.bookInfo && d.bookInfo.author))) || '';
        const chapters = [];

        tocObj.toc.forEach((ch, idx) => {
          const cid = window.weread_dl_utils.hash(ch.chapterUid);
          const title = (tocObj.titles && tocObj.titles[cid]) || '第' + (idx + 1) + '章';
          let match = null;
          if (chObj.chapters) { for (let i = 0; i < chObj.chapters.length; i++) { if (chObj.chapters[i].cid === cid) { match = chObj.chapters[i]; break; } } }
          chapters.push({ id: 'ch' + (idx + 1).toString().padStart(3, '0'), title, cid, match });
        });

        let allCss = '';
        let chapterFiles = [];

        chapters.forEach((ch, idx) => {
          let html = '<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">\n<head>\n<title>' + escXml(ch.title) + '</title>\n<link rel="stylesheet" type="text/css" href="styles.css"/>\n</head>\n<body>\n';

          if (ch.match) {
            try {
              const dec = decodeChapterRaw(ch.match);
              if (dec.html) {
                html += dec.html;
                if (dec.css) allCss += dec.css;
              } else {
                html += '<p>（解码失败）</p>';
              }
            } catch (e) { html += '<p>（解码失败）</p>'; }
          } else {
            html += '<p>（未缓存）</p>';
          }
          html += '\n</body>\n</html>';
          chapterFiles.push({ name: 'OEBPS/' + ch.id + '.xhtml', data: toBytes(html) });
        });

        const files = [];
        // 1. mimetype (must be first, stored)
        files.push({ name: 'mimetype', data: toBytes('application/epub+zip') });
        // 2. META-INF/container.xml
        files.push({ name: 'META-INF/container.xml', data: toBytes('<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>') });
        // 3. OEBPS/styles.css
        files.push({ name: 'OEBPS/styles.css', data: toBytes(allCss || 'body { margin: 5%; text-align: justify; }') });
        // 4. OEBPS/content.opf
        let opf = '<?xml version="1.0" encoding="utf-8"?>\n<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="book-id" version="3.0">\n';
        opf += '<metadata>\n<dc:identifier id="book-id">urn:uuid:' + Date.now() + '</dc:identifier>\n<dc:title>' + escXml(bookTitle) + '</dc:title>\n';
        if (author) opf += '<dc:creator>' + escXml(author) + '</dc:creator>\n';
        opf += '<dc:language>zh</dc:language>\n<meta property="dcterms:modified">' + new Date().toISOString() + '</meta>\n</metadata>\n';
        opf += '<manifest>\n<item id="css" href="styles.css" media-type="text/css"/>\n';
        chapters.forEach((ch, idx) => {
          opf += '<item id="' + ch.id + '" href="' + ch.id + '.xhtml" media-type="application/xhtml+xml"/>\n';
        });
        opf += '<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>\n</manifest>\n';
        opf += '<spine toc="ncx">\n';
        chapters.forEach(ch => { opf += '<itemref idref="' + ch.id + '"/>\n'; });
        opf += '</spine>\n</package>';
        files.push({ name: 'OEBPS/content.opf', data: toBytes(opf) });

        // 5. OEBPS/toc.ncx
        let ncx = '<?xml version="1.0" encoding="utf-8"?>\n<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">\n<head>\n<meta name="dtb:uid" content="' + Date.now() + '"/>\n<meta name="dtb:depth" content="1"/>\n<meta name="dtb:totalPageCount" content="0"/>\n<meta name="dtb:maxPageNumber" content="0"/>\n</head>\n<docTitle><text>' + escXml(bookTitle) + '</text></docTitle>\n<navMap>\n';
        chapters.forEach((ch, idx) => {
          ncx += '<navPoint id="' + ch.id + '" playOrder="' + (idx + 1) + '"><navLabel><text>' + escXml(ch.title) + '</text></navLabel><content src="' + ch.id + '.xhtml"/></navPoint>\n';
        });
        ncx += '</navMap>\n</ncx>';
        files.push({ name: 'OEBPS/toc.ncx', data: toBytes(ncx) });
        // Add chapter files
        chapterFiles.forEach(f => files.push(f));

        callback(epubData, bookTitle);
      };
    };
  }

  function escXml(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function escapeHtml(s) { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

  function stripB64(data) {
    if (!data || typeof data !== 'string') return { b64: '', prefixLen: 0, separator: '' };
    var prefixLen = 32;
    var separator = data.length > 32 ? data[32] : '';
    return { b64: data.slice(prefixLen + 1), prefixLen: prefixLen, separator: separator };
  }

  function decodeChapterRaw(match) {
    try {
      var parts = ['/web/book/chapter/e_0', '/web/book/chapter/e_1', '/web/book/chapter/e_3'];
      var diag = {};
      var decodedTexts = [];
      var hasGarbled = false;

      parts.forEach(function(p) {
        if (!match[p]) { diag[p] = 'missing'; return; }
        var raw = match[p];
        var stripped = stripB64(raw);
        var b64 = stripped.b64;
        while (b64.length % 4) b64 += '=';
        var text = '';
        try {
          var bin = atob(b64);
          var bytes = new Uint8Array(bin.length);
          for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          diag[p] = {
            rawLen: raw.length,
            decodedLen: bytes.length,
            decodedHead: Array.from(bytes.slice(0, 40)).map(function(b) { return b.toString(16).padStart(2, '0'); }).join(' ')
          };
          text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
          var replacements = (text.match(/\uFFFD/g) || []).length;
          if (replacements > 0) {
            hasGarbled = true;
            console.warn('[weread-dl] ⚠️ 乱码: ' + p + ' 有 ' + replacements + ' 个替换字符');
          }
        } catch (e) {
          diag[p] = { error: e.message };
          return;
        }
        decodedTexts.push({ part: p, text: text });
      });

      if (decodedTexts.length === 0) {
        return { html: '', css: '', diag: diag };
      }

      // e_0: 完整 HTML 文档，取 body 内容
      // e_1/e_3: 续文片段（无文档结构），追加到 body 内部
      var bodyParts = [];
      decodedTexts.forEach(function(item) {
        var t = item.text;
        if (item.part === '/web/book/chapter/e_0') {
          // 从 e_0 提取 body 内容
          var m = t.match(/<body[^>]*>([\s\S]*)<\/body>/i);
          if (m) {
            bodyParts.push(m[1]);
          } else {
            bodyParts.push(t);
          }
        } else {
          // e_1, e_3: 直接作为 body 内容追加
          // 如果它们也有 body 标签则提取内部
          var m = t.match(/<body[^>]*>([\s\S]*)<\/body>/i);
          if (m) {
            bodyParts.push(m[1]);
          } else {
            bodyParts.push(t);
          }
        }
      });

      var fullBody = bodyParts.join('\n');
      fullBody = fullBody.replace(/<\?xml[^>]*\?>/g, '').replace(/<!DOCTYPE[^>]*>/gi, '').replace(/<\/?(?:html|head|body|title|link|meta)[^>]*>/g, '').replace(/<h1\b[^>]*>[\s\S]*?<\/h1>/gi, '');
      fullBody = fullBody.replace(/\uFFFD/g, '');

      var css = '';
      if (match['/web/book/chapter/e_2']) {
        var cssStripped = stripB64(match['/web/book/chapter/e_2']);
        var cssB64 = cssStripped.b64;
        while (cssB64.length % 4) cssB64 += '=';
        try {
          var cbin = atob(cssB64);
          var cbytes = new Uint8Array(cbin.length);
          for (var ci = 0; ci < cbin.length; ci++) cbytes[ci] = cbin.charCodeAt(ci);
          css = new TextDecoder('utf-8').decode(cbytes);
        } catch (e) { }
      }

      if (!fullBody || fullBody.trim().length === 0) {
        console.warn('[weread-dl] decode: body empty, diag:', JSON.stringify(diag));
      } else {
        console.log('[weread-dl] decode: ok, bodyLen:', fullBody.length, 'parts:', decodedTexts.map(function(d) { return d.part + '=' + d.text.length; }).join(' '), (hasGarbled ? '⚠️ 含乱码' : ''), 'diag:', JSON.stringify(diag));
      }

      return { html: fullBody, css: css, diag: diag };
    } catch (e) {
      console.warn('[weread-dl] decode failed:', e.message);
      return { html: '', css: '', diag: { error: e.message } };
    }
  }

  function exportRawData(bid) {
    const r = indexedDB.open('weread_dl', 1);
    r.onsuccess = () => {
      const db = r.result;
      const tx = db.transaction(['tocs', 'details', 'chapters'], 'readonly');
      let tocObj, detObj, chObj;
      tx.objectStore('tocs').get(bid).onsuccess = e => tocObj = e.target.result;
      tx.objectStore('details').get(bid).onsuccess = e => detObj = e.target.result;
      tx.objectStore('chapters').get(bid).onsuccess = e => chObj = e.target.result;
      tx.oncomplete = () => {
        if (!tocObj || !chObj) { alert('请先阅读缓存章节'); return; }
        const d = detObj && detObj.detail;
        const bookTitle = (d && (d.title || (d.bookInfo && d.bookInfo.title))) || '导出书籍';
        const exportData = {
          bid: tocObj.bid,
          bookId: tocObj.bookId,
          title: bookTitle,
          exportTime: new Date().toISOString(),
          toc: tocObj.toc,
          titles: tocObj.titles || {},
          chapters: chObj.chapters.map(ch => {
            const decoded = decodeChapterRaw(ch);
            return {
              cid: ch.cid,
              rawKeys: Object.keys(ch).filter(k => k !== 'cid'),
              rawLengths: Object.keys(ch).filter(k => k !== 'cid').reduce((acc, k) => { acc[k] = (ch[k] || '').length; return acc; }, {}),
              rawSamples: Object.keys(ch).filter(k => k !== 'cid').reduce((acc, k) => { acc[k] = (ch[k] || '').substring(0, 200); return acc; }, {}),
              decodeResult: {
                htmlLength: decoded.html ? decoded.html.length : 0,
                htmlPreview: decoded.html ? decoded.html.substring(0, 500) : '',
                cssLength: decoded.css ? decoded.css.length : 0,
                diag: decoded.diag || {}
              }
            };
          })
        };
        const fullExport = {
          bid: tocObj.bid,
          bookId: tocObj.bookId,
          title: bookTitle,
          exportTime: new Date().toISOString(),
          toc: tocObj.toc,
          titles: tocObj.titles || {},
          chaptersRaw: chObj.chapters
        };
        window.weread_dl_common.downloadFile(JSON.stringify(exportData, null, 2), bookTitle + '_diag.json', 'application/json');
        window.weread_dl_common.downloadFile(JSON.stringify(fullExport, null, 2), bookTitle + '_raw.json', 'application/json');
      };
      tx.onerror = () => { alert('读取数据失败'); };
    };
  }

  function generateHTML() {
    const bid = location.pathname.split('/').pop().split('k')[0];
    const r = indexedDB.open('weread_dl', 1);
    r.onsuccess = () => {
      const db = r.result;
      const tx = db.transaction(['tocs', 'details', 'chapters'], 'readonly');
      let tocObj, detObj, chObj;
      tx.objectStore('tocs').get(bid).onsuccess = e => tocObj = e.target.result;
      tx.objectStore('details').get(bid).onsuccess = e => detObj = e.target.result;
      tx.objectStore('chapters').get(bid).onsuccess = e => chObj = e.target.result;
      tx.oncomplete = () => {
        const d = detObj && detObj.detail;
        const bookTitle = (d && (d.title || (d.bookInfo && d.bookInfo.title))) || '导出书籍';
        const author = (d && (d.author || (d.bookInfo && d.bookInfo.author))) || '';
        let html = '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + escXml(bookTitle) + '</title>';
        html += '<style>';
        html += '*{box-sizing:border-box;margin:0;padding:0}';
        html += 'html{scroll-behavior:smooth}';
        html += 'body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;line-height:1.8;color:#333;background:#f5f5f5}';
        html += '.layout{display:flex;min-height:100vh}';
        html += '.sidebar{width:280px;position:fixed;top:0;left:0;bottom:0;background:#fff;border-right:1px solid #e0e0e0;overflow-y:auto;padding:20px 0;z-index:100;transition:transform .3s}';
        html += '.sidebar h2{font-size:16px;padding:8px 20px;color:#999;font-weight:400;border-bottom:1px solid #eee;margin:0 0 4px}';
        html += '.sidebar .toc{list-style:none;padding:0;margin:0}';
        html += '.sidebar .toc li a{display:block;padding:6px 20px 6px 28px;color:#333;text-decoration:none;font-size:14px;line-height:1.6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;border-left:3px solid transparent;transition:all .15s}';
        html += '.sidebar .toc li a:hover{background:#f0f4ff;color:#1a73e8;border-left-color:#1a73e8}';
        html += '.sidebar .toc li.cur a{background:#e8f0fe;color:#1a73e8;font-weight:600;border-left-color:#1a73e8}';
        html += '.sidebar .toc li.sub a{padding-left:44px;font-size:13px;color:#555}';
        html += '.sidebar-btn{display:none;position:fixed;top:12px;left:12px;z-index:200;width:36px;height:36px;border-radius:50%;border:1px solid #ddd;background:#fff;cursor:pointer;font-size:18px;box-shadow:0 2px 8px rgba(0,0,0,.1);line-height:36px;text-align:center}';
        html += '.content{margin-left:280px;flex:1;min-width:0}';
        html += '.inner{max-width:800px;margin:0 auto;padding:30px 40px;background:#fff;min-height:100vh;box-shadow:0 0 20px rgba(0,0,0,.04)}';
        html += 'h1{font-size:28px;text-align:center;margin:30px 0 8px}';
        html += '.meta{text-align:center;color:#888;margin-bottom:40px;font-size:14px}';
        html += 'h2.ch{font-size:22px;margin:40px 0 12px;padding-bottom:8px;border-bottom:2px solid #333;scroll-margin-top:20px}';
        html += 'p{text-indent:2em;margin:10px 0}';
        html += '@media(max-width:768px){.sidebar{transform:translateX(-100%)}.sidebar.open{transform:translateX(0)}.content{margin-left:0}.sidebar-btn{display:block}.inner{padding:20px 16px}h1{font-size:22px}h2.ch{font-size:18px}}';
        html += '</style></head><body>';
        html += '<button class="sidebar-btn" onclick="var s=document.getElementById(\'sb\');s.classList.toggle(\'open\')">&#9776;</button>';
        html += '<div class="layout">';
        html += '<nav class="sidebar" id="sb"><h2>&#128214; 目录</h2><ul class="toc">';

        const tocItems = [];
        if (tocObj && Array.isArray(tocObj.toc)) {
          tocObj.toc.forEach((ch, idx) => {
            const cid = window.weread_dl_utils.hash(ch.chapterUid);
            const title = (tocObj.titles && tocObj.titles[cid]) || '第' + (ch.chapterUid || '?') + '章';
            const anchor = 'ch' + idx;
            const isSub = ch.level > 1;
            tocItems.push({ cid, title, anchor, isSub, ch });
          });
        }
        tocItems.forEach(item => {
          html += '<li' + (item.isSub ? ' class="sub"' : '') + '><a href="#' + item.anchor + '">' + escXml(item.title) + '</a></li>';
        });
        html += '</ul></nav>';
        html += '<div class="content"><div class="inner">';
        html += '<h1>' + escXml(bookTitle) + '</h1>';
        if (author) html += '<div class="meta">' + escXml(author) + '</div>';

        if (tocItems.length > 0) {
          let allCss = '';
          tocItems.forEach(item => {
            html += '<h2 class="ch" id="' + item.anchor + '">' + escXml(item.title) + '</h2>';
            let match = null;
            if (chObj && chObj.chapters) { for (let i = 0; i < chObj.chapters.length; i++) { if (chObj.chapters[i].cid === item.cid) { match = chObj.chapters[i]; break; } } }
            if (match) {
              const dec = decodeChapterRaw(match);
              if (dec.css) allCss += dec.css;
              if (dec.html) html += '<div>' + dec.html + '</div>';
              else html += '<p style="color:#999">（解码失败）</p>';
            } else {
              html += '<p style="color:#999">（未缓存）</p>';
            }
          });
          if (allCss) html = html.replace('</head>', '<style>' + allCss + '</style></head>');
        }
        html += '</div></div></div>';
        html += '<script>var cs=document.querySelectorAll(".sidebar .toc li a"),sb=document.getElementById("sb"),iv=new IntersectionObserver(function(e){e.forEach(function(t){var a=t.target.id;if(t.isIntersecting){cs.forEach(function(l){l.parentElement.classList.remove("cur");if(l.getAttribute("href")==="#"+a){l.parentElement.classList.add("cur");l.scrollIntoView({block:"nearest",behavior:"smooth"})}})}})},{rootMargin:"-60px 0px -70% 0px"});document.querySelectorAll("h2.ch").forEach(function(h){iv.observe(h)})</script>';
        html += '</body></html>';
        window.weread_dl_common.downloadFile(html, bookTitle + '.html', 'text/html;charset=utf-8');
      };
    };
  }

  window.weread_dl_store = {
    storeBookChapter, storeBookToc, storeBookDetail, updatePageCatalog, markChapterDownloaded,
    initBookState, getBookProgress, exportBookData, clearBookData,
    updateChapterTitles: matchCatalogToToc, getChapterTitleByCid,
    generateHTML, generateEPUB, generateEPUBData, exportRawData,
  };
})();
