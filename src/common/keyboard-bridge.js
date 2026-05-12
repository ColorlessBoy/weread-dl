document.addEventListener('__weread_dl_key__', function(e) {
  var key = e.detail && e.detail.key;
  if (!key) return;
  var code = key === 'ArrowLeft' ? 37 : key === 'ArrowRight' ? 39 : 0;
  [document, window, document.body].forEach(function(t) {
    if (!t) return;
    ['keydown', 'keypress', 'keyup'].forEach(function(type) {
      t.dispatchEvent(new KeyboardEvent(type, {
        key: key,
        code: key,
        keyCode: code,
        which: code,
        bubbles: true,
        cancelable: true,
        composed: true
      }));
    });
  });
});

document.addEventListener('__weread_dl_click__', function(e) {
  var text = e.detail && e.detail.text;
  if (!text) return;
  // 在页面中查找包含指定文本的元素并点击
  var all = document.querySelectorAll('button, a, div, span, p');
  for (var i = 0; i < all.length; i++) {
    var txt = (all[i].textContent || '').trim();
    if (txt === text) {
      all[i].click();
      return;
    }
  }
});
