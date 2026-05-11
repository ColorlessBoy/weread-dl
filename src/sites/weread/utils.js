(() => {
  const CryptoJS = window.CryptoJS;

  function md5(data) {
    return CryptoJS.MD5(data).toString();
  }

  function hash(data) {
    if (typeof data === 'number') {
      data = data.toString();
    }
    if (typeof data !== 'string') {
      return data;
    }

    const dataMd5 = md5(data);
    let result = dataMd5.substr(0, 3);

    const encoded = (function (s) {
      if (/^\d*$/.test(s)) {
        const len = s.length;
        const parts = [];
        for (let i = 0; i < len; i += 9) {
          const chunk = s.slice(i, Math.min(i + 9, len));
          parts.push(parseInt(chunk).toString(16));
        }
        return ['3', parts];
      }
      let hex = '';
      for (let i = 0; i < s.length; i++) {
        hex += s.charCodeAt(i).toString(16);
      }
      return ['4', [hex]];
    })(data);

    result += encoded[0];
    result += '2' + dataMd5.substr(dataMd5.length - 2, 2);

    const parts = encoded[1];
    for (let i = 0; i < parts.length; i++) {
      let lenHex = parts[i].length.toString(16);
      if (lenHex.length === 1) lenHex = '0' + lenHex;
      result += lenHex;
      result += parts[i];
      if (i < parts.length - 1) result += 'g';
    }

    if (result.length < 20) {
      result += dataMd5.substr(0, 20 - result.length);
    }

    return result + md5(result).substr(0, 3);
  }

  window.weread_dl_utils = { hash };
})();