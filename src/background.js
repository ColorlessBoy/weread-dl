chrome.runtime.onInstalled.addListener(async () => {
  chrome.declarativeContent.onPageChanged.removeRules(undefined, () => {
    const readerRule = {
      conditions: [
        new chrome.declarativeContent.PageStateMatcher({
          pageUrl: {
            urlPrefix: 'https://weread.qq.com/web/reader/'
          },
        }),
      ],
      actions: [
        new chrome.declarativeContent.ShowAction(),
      ],
    };
    chrome.declarativeContent.onPageChanged.addRules([readerRule]);
  });
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'download') {
    chrome.downloads.download({
      url: message.url,
      filename: message.filename,
      saveAs: true,
    }, (downloadId) => {
      sendResponse({ downloadId });
    });
    return true;
  }
});