(() => {
  const INTERCEPT_APIS = [
    /^https:\/\/weread\.qq\.com\/web\/book\/chapter\/[et]_\d$/,
    'https://weread.qq.com/web/book/publicinfos',
    'https://weread.qq.com/web/book/publicchapterInfos',
    'https://weread.qq.com/web/book/info',
    'https://weread.qq.com/web/book/chapterInfos',
    'https://weread.qq.com/web/book/outline',
    'https://weread.qq.com/web/book/readInfo',
  ];

  function matchRule(endpoint) {
    return INTERCEPT_APIS.some(rule => {
      if (typeof rule === 'string') return rule === endpoint;
      if (rule instanceof RegExp) return rule.test(endpoint);
      return false;
    });
  }

  function emit(url, request, response) {
    window.postMessage({
      from: 'weread-dl',
      site: url.origin,
      api: url.pathname,
      pathname: url.pathname,
      search: url.search,
      url: url.href,
      request: request,
      response: response,
    }, '*');
  }

  const origXHROpen = XMLHttpRequest.prototype.open;
  const origXHRSend = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function (method, url) {
    this._url = url;
    return origXHROpen.apply(this, arguments);
  };

  XMLHttpRequest.prototype.send = function (postData) {
    this.addEventListener('load', () => {
      const url = new URL(this._url, window.location.origin);
      const endpoint = url.origin + url.pathname;
      if (matchRule(endpoint)) {
        emit(url, postData, this.response);
      }
    }, { once: true });
    return origXHRSend.apply(this, arguments);
  };

  const origFetch = window.fetch;
  window.fetch = async (...args) => {
    const response = await origFetch(...args);
    const [resource, options] = args;
    let _url, request;
    if (resource instanceof Request) {
      _url = resource.url;
      request = options || resource;
    } else {
      _url = resource.toString();
      request = options;
    }
    const url = new URL(_url, window.location.origin);
    const endpoint = url.origin + url.pathname;
    if (matchRule(endpoint)) {
      response.clone().text().then(data => {
        emit(url, request, data);
      }).catch(() => {});
    }
    return response;
  };

})();