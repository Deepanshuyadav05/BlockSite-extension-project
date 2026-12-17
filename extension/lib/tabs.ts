import { browser } from 'wxt/browser';
import { PROTECTED_DOMAINS } from './config';
import { normalizeSite, type NormalizedResult } from './domain';

const CANNOT_BLOCK = "This page can't be blocked.";

// Returns the active tab's site as a WHOLE-DOMAIN target (path ""), or an error.
export async function getCurrentTabSite(): Promise<NormalizedResult> {
    // active: the selected tab. currentWindow: in the window this popup belongs to.
    // It returns an array (the API can match many tabs); here there's at most one.
    // Destructuring [tab] takes the first item. With noUncheckedIndexedAccess it's typed
    // Tab | undefined, which is honest: there might be no tab.
    //(this .query is provided by chrome API)
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });

    // tab.url is missing for pages we can't read (some chrome:// pages, the Web Store).
    if (!tab?.url) return { ok: false, error: CANNOT_BLOCK };

    let url: URL;
    try {
        url = new URL(tab.url);
    } catch {
        return { ok: false, error: CANNOT_BLOCK };
    }

    // Only normal websites. chrome://, file://, chrome-extension:// (our own pages) are rejected.
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        return { ok: false, error: CANNOT_BLOCK };
    }

    // Pass ONLY the hostname, never the full URL, so the result is the whole site (path "").
    // normalizeSite still does its job: strips www., checks labels, rejects protected domains.
    return normalizeSite(url.hostname, PROTECTED_DOMAINS);
}