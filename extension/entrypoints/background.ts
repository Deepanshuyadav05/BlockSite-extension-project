import { browser } from 'wxt/browser';
// @/ is WXT's shortcut for the extension root folder.
import { applyBlocklist, BLOCKED_PAGE, isBlockedUrl, reloadBlockedTabs } from '@/lib/blocker';
import type { BlockTarget } from '@/lib/domain';
import { blocklistItem } from '@/lib/storage';
import type {Message, Result} from "@/lib/messages.ts";
import {addSite, deleteSite, getBlocklist} from "@/lib/blockerList.ts";

// Routes one message to the right function. Kept outside the listener so the listener stays
// short, and so it can return a Promise (the listener itself must return `true`, see below).
async function handleMessage(message: Message): Promise<Result<unknown>> {
    switch (message.type) {
        case 'GET_BLOCKLIST':
            return getBlocklist();
        case 'ADD_SITE':
            return addSite(message.input);      // TypeScript knows `input` exists in this case
        case 'DELETE_SITE':
            return deleteSite(message.target);  // ...and `target` exists in this one
        default: {
            // Exhaustiveness check: if every type is handled above, `message` is `never` here.
            // Add a new message type without a case, and this line becomes a compile error.
            const unhandled: never = message;
            // Runtime safety too: a message with an unknown type (e.g. typed in the console) ends up here.
            return { ok: false, error: `Unknown message: ${JSON.stringify(unhandled)}` };
        }
    }
}

export default defineBackground(() => {
    // Installed, updated or reloaded in dev: rebuild rules from whatever is saved.
    // The test list is gone. The list now only changes through ADD_SITE / DELETE_SITE.
    browser.runtime.onInstalled.addListener(async () => {
        await applyBlocklist(await blocklistItem.getValue());
    });

    // Browser started: same safety net as before.
    browser.runtime.onStartup.addListener(async () => {
        await applyBlocklist(await blocklistItem.getValue());
    });

    // Messages from the popup (and any other page of this extension).
    // Web pages can't reach this listener: they'd need onMessageExternal (phase 4).
    browser.runtime.onMessage.addListener((message: Message, _sender, sendResponse) => {
        // Start the async work. Don't await it here, because the listener must return right away.
        handleMessage(message)
            // Success or an expected failure ({ ok: false }): send it back as it is.
            .then(sendResponse)
            // Unexpected crash (e.g. Chrome rejected the rules): log the details for us,
            // and send the user a safe, general message.
            .catch((error) => {
                console.error('[BlockSite] message failed:', message, error);
                sendResponse({ ok: false, error: 'Something went wrong. Please try again.' });
            });

        // Keep the channel open: the reply comes later, from .then / .catch above.
        // Without this, the popup gets "The message port closed before a response was received."
        return true;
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