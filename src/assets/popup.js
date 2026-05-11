document.addEventListener('DOMContentLoaded', () => {
  const startBtn = document.querySelector('#start');
  const stopBtn = document.querySelector('#stop');

  startBtn.addEventListener('click', (evt) => {
    evt.preventDefault();
    const formData = new FormData(document.querySelector('form') || evt.target.closest('form') || new FormData());
    const directionEl = document.querySelector('input[name="direction"]:checked');
    const intervalEl = document.querySelector('input[name="interval"]');
    const isScrollEl = document.querySelector('input[name="isScroll"]');

    const direction = directionEl ? directionEl.value : 'next';
    let interval = parseInt(intervalEl ? intervalEl.value : '5');
    if (isNaN(interval)) interval = 5;
    const isScroll = isScrollEl ? isScrollEl.checked : true;

    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        chrome.tabs.sendMessage(tabs[0].id, {
          type: 'start',
          args: { direction, interval, isScroll },
        });
      }
    });
  });

  stopBtn.addEventListener('click', (evt) => {
    evt.preventDefault();
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) {
        chrome.tabs.sendMessage(tabs[0].id, { type: 'stop' });
      }
    });
  });
});