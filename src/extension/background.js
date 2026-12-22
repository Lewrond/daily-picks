/* global chrome */
const PAGE = chrome.runtime.getURL('index.html')

/** Two copies of the app would overwrite each other's saved data, so an open one is brought to the front instead. */
async function openApp() {
  const [open] = (await chrome.runtime.getContexts({ contextTypes: ['TAB'] })).filter(({ documentUrl }) => documentUrl?.startsWith(PAGE))

  if (open) {
    await chrome.tabs.update(open.tabId, { active: true })
    await chrome.windows.update(open.windowId, { focused: true })
  } else {
    await chrome.tabs.create({ url: PAGE })
  }
}

chrome.action.onClicked.addListener(openApp)
chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') { openApp() }
})
