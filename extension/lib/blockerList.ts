import { applyBlocklist, reloadBlockedTabs } from './blocker';
import { PROTECTED_DOMAINS } from './config';
import { normalizeSite, type BlockTarget } from './domain';
import type { Result } from './messages';
import { blocklistItem } from './storage';

// Two targets are the same entry when both domain and path match.
// Objects can't be compared with === (that checks if they're the SAME object in memory),
// so we compare their fields.
function sameTarget(a: BlockTarget, b: BlockTarget): boolean {
    return a.domain === b.domain && a.path === b.path;
}

// GET_BLOCKLIST: return the saved list. The popup calls this every time it opens,
// because a popup starts with empty memory.
export async function getBlocklist(): Promise<Result<BlockTarget[]>> {
    return { ok: true, data: await blocklistItem.getValue() };
}

// ADD_SITE: clean the input, reject duplicates, save, update Chrome's rules, reload open tabs.
export async function addSite(
    input: string,
): Promise<Result<{ added: BlockTarget; blocklist: BlockTarget[] }>> {
    // 1. Every new entry goes through normalizeSite. That's the rule the x.com bug taught us.
    const normalized = normalizeSite(input, PROTECTED_DOMAINS);

    // On failure, pass the friendly message through. We build a new object instead of
    // returning `normalized` itself because it's a different type (NormalizeResult, not Result).
    if (!normalized.ok) return {ok: false, error: normalized.error};

    const target = normalized.target;

    // 2. Read the current list from storage, the source of truth.
    const current = await blocklistItem.getValue();

    // Exact duplicate: same domain AND same path.
    if (current.some((t) => sameTarget(t, target))) {
        return {ok: false, error: 'This site is already blocked.'};
    }

    // 3. Build a NEW array instead of changing `current` with push().
    //    [...current, target] copies the old items and adds the new one at the end.
    const blocklist = [...current, target];

    // 4. Save FIRST. If the next step fails, the next startup rebuilds the rules from storage.
    await blocklistItem.setValue(blocklist);

    // 5. Rebuild Chrome's rules from the full list (replace-everything, from 1.2).
    await applyBlocklist(blocklist);

    // 6. Reload tabs open on the NEW site only, so tabs on sites already blocked aren't reloaded again.
    await reloadBlockedTabs([target]);

    // Return the clean target so the popup can show what was actually saved.
    return {ok: true, data: {added: target, blocklist}};
}

// DELETE_SITE: remove one entry, save, update Chrome's rules.
// (In 1.4B this gets a lockPassword parameter and checks it first.)
export async function deleteSite(target: BlockTarget): Promise<Result<BlockTarget[]>> {
    // 1. Read the current list from storage, the source of truth.
    const current = await blocklistItem.getValue();

    // 2. filter builds a NEW array with only the items where the test returns true.
    //    Test: "is this item NOT the target?", so everything except the target is kept.
    const blocklist = current.filter((t) => !sameTarget(t, target));

    // 3. Same length means nothing was removed: the target wasn't in the list.
    if (blocklist.length === current.length) {
        return { ok: false, error: 'That site is not in your blocklist.' };
    }

    // 4. Save first, then rebuild the rules from the new list.
    //    No tab reload: unblocking doesn't need to change any open page.
    await blocklistItem.setValue(blocklist);
    await applyBlocklist(blocklist);

    // Return the new list so the popup can redraw without asking again.
    return { ok: true, data: blocklist };
}