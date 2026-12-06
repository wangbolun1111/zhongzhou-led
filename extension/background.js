/**
 * 点击扩展图标：在独立窗口里打开大屏版，并尽可能切到全屏。
 * led.html 内部会按 2752×688 的设计尺寸等比适配，所以窗口不精确也不影响版式。
 */
const LED_PAGE = 'led.html';

chrome.action.onClicked.addListener(async () => {
  const url = chrome.runtime.getURL(LED_PAGE);

  // 复用已打开的大屏窗口，避免每次点都新开
  const existing = await chrome.tabs.query({ url });
  if (existing.length > 0) {
    const tab = existing[0];
    await chrome.windows.update(tab.windowId, { focused: true, state: 'fullscreen' });
    return;
  }

  const win = await chrome.windows.create({
    url,
    width: 2752,
    height: 688,
    type: 'popup',
    focused: true,
  });

  if (win && win.id) {
    try {
      await chrome.windows.update(win.id, { state: 'fullscreen' });
    } catch {
      /* 某些环境不允许直接全屏，保持普通窗口即可 */
    }
  }
});
