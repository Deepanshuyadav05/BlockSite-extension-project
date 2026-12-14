// browser: WXT's cross-browser version of the `chrome` API (returns Promises).
// Browser: the type namespace, so we can name Chrome's types like Rule.
import { browser, type Browser } from 'wxt/browser';

// Reuse the type and matcher from 1.1, so there is one source of truth for "is this blocked?".
import { matchesTarget, type BlockTarget } from './domain';

// A short name for Chrome's rule type, so the signatures below stay readable.
type Rule = Browser.declarativeNetRequest.Rule;

// The blocked page path
// Where blocked visits are sent. Kept in one constant because both the DNR rules (step 3)
// and the in-page navigation listener (step 4) need the same path.
// Because it's a `const`, TypeScript gives it the exact type '/blocked.html', not just string;
// WXT's browser.runtime.getURL() needs that exact type to check the file exists.
export const BLOCKED_PAGE = '/blocked.html';

// toRule: one target becomes one DNR rule

// Converts one BlockTarget into one DNR rule.
// `id` is passed in because IDs are assigned when the whole list is built (1, 2, 3...).
export function toRule(target: BlockTarget, id: number): Rule{
    return {
        // Unique positive whole number. Chrome uses it to identify the rule when we remove it later.
        id,
        // Only matters when several rules match the same URL. Ours all redirect to the same page,
        // so they share the same priority.
        priority: 1,

        // WHAT to do: send the user to our page instead of the site.
        action: {
            type: 'redirect',
            // A path inside the extension. Chrome expands it to chrome-extension://<id>/blocked.html
            redirect: { extensionPath: BLOCKED_PAGE },
        },

        // WHEN to do it.
        condition: {
            // ||  = this domain or any subdomain (www., m., ...)
            // ^   = followed by a separator (/, ?, :) or the end of the URL, so /shorts doesn't match /shortsale
            // path is '' for a whole site, giving ||youtube.com^
            urlFilter: `||${target.domain}${target.path}^`,

            // Only the page itself. Images, scripts and videos embedded in other sites are left alone.
            resourceTypes: ['main_frame'],
        },
    }
}

//applyBlocklist: replace every rule in one step
// Makes Chrome's dynamic rules exactly match `targets`.
// The only function that changes blocking rules, used for local storage now and the API later.
//Promise<void> return type means the function runs asynchronously and eventually finishes (or throws/rejects with an error), without returning any useful value
export async function applyBlocklist(targets: BlockTarget[]): Promise<void>{
    // The rules Chrome currently has. We need their IDs to remove them.
    const oldRules = await browser.declarativeNetRequest.getDynamicRules()

    // One atomic call: remove all the old rules and add the new list together.
    // There's never a moment with no rules, and if any new rule is invalid,
    // Chrome rejects the whole call and keeps the old rules.
    await browser.declarativeNetRequest.updateDynamicRules({
        // Every existing ID, so nothing old is left behind.
        removeRuleIds: oldRules.map((rule) => rule.id),

        // New rules numbered from 1. map's index `i` starts at 0, and rule IDs must be positive, so i + 1.
        addRules: targets.map((target, i) => toRule(target, i + 1)),
    });
}

//   isBlockedUrl: "is this URL blocked?"

  // True if `url` matches ANY target in the list.
  // .some() stops at the first match. The actual rule is your tested matchesTarget from phase 1.1.
export function isBlockedUrl(url: string, targets: BlockTarget[]): boolean {
    return targets.some((target) => matchesTarget(url, target));
}

// reloadBlockedTabs: deal with tabs that are already open
// DNR only affects NEW requests. A tab already showing a newly blocked site would stay open,
// so we reload it: the reload is a new request, and DNR redirects it.
export async function reloadBlockedTabs(targets: BlockTarget[]): Promise<void> {
    // {} means no filter: every tab in every window.
    const tabs = await browser.tabs.query({});

    for (const tab of tabs) {
        // tab.id can be missing (some special tabs), and tab.url is missing for pages we have no
        // access to. Skip those, since there's nothing we can do with them.
        if (tab.id === undefined || !tab.url) continue;

        // Reload only tabs that are on a blocked site.
        if (isBlockedUrl(tab.url, targets)) {
            await browser.tabs.reload(tab.id);
        }
    }
}
