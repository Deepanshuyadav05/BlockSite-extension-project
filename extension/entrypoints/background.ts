import { browser } from 'wxt/browser';
// @/ is WXT's shortcut for the extension root folder.
import { applyBlocklist, BLOCKED_PAGE, isBlockedUrl, reloadBlockedTabs } from '@/lib/blocker';
import type { BlockTarget } from '@/lib/domain';
import { blocklistItem } from '@/lib/storage';

// TEMPORARY (phase 1.2 only): a hard-coded list so we can test blocking before the popup exists.
// Phase 1.4 removes this, and the list then comes from what the user adds in the popup.
const TEST_BLOCKLIST: BlockTarget[] = [
  { domain: 'x.com/', path: '' },        // whole site: tests the DNR redirect
  { domain: 'youtube.com', path: '/shorts' }, // one section: tests the path rule and in-page navigation
];

// defineBackground is WXT's wrapper for the service worker. It's auto-imported, so no import line.
// IMPORTANT: everything inside runs synchronously when the worker starts.
// All listeners are registered here at the top level, never after an `await`, so when Chrome
// wakes the worker for an event, the listener already exists to receive it.
export default defineBackground(() => {

  // Fires when the extension is installed, updated, or reloaded during development.
  browser.runtime.onInstalled.addListener(async () => {
    // TEMPORARY: save the test list (phase 1.4 removes this line).
    await blocklistItem.setValue(TEST_BLOCKLIST);

    // Read it back from storage, the single source of truth, and turn it into DNR rules.
    const targets = await blocklistItem.getValue();
    await applyBlocklist(targets);

    // Tabs already open on newly blocked sites get reloaded into the blocked page.
    await reloadBlockedTabs(targets);
  });

  // Fires when the browser starts. Dynamic rules already persist, so this is a safety net:
  // if storage and rules ever disagree, storage wins.
  // No tab reload here: restored tabs load fresh, so DNR handles them.
  browser.runtime.onStartup.addListener(async () => {
    await applyBlocklist(await blocklistItem.getValue());
  });

  // Fires when a page changes its URL WITHOUT a new request (history.pushState),
  // e.g. clicking "Shorts" inside YouTube. DNR never sees this, so we check it ourselves.
  browser.webNavigation.onHistoryStateUpdated.addListener(
      async (details) => {
        // frameId 0 = the main page. Other values are iframes inside it, which we ignore.
        if (details.frameId !== 0) return;

        // Read the list every time: the worker may have just woken up with empty memory.
        const targets = await blocklistItem.getValue();

        // Same tested rule as everywhere else.
        if (isBlockedUrl(details.url, targets)) {
          // Navigate this tab to our page. getURL builds chrome-extension://<id>/blocked.html
          await browser.tabs.update(details.tabId, {
            url: browser.runtime.getURL(BLOCKED_PAGE),
          });
        }
      },
      // Filter: only wake the worker for normal websites, not chrome:// or file:// pages.
      // Fewer wake-ups means less wasted work.
      { url: [{ schemes: ['http', 'https'] }] },
  );
});