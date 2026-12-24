// COPY of extension/lib/domain.ts. Keep the two files identical (apart from this comment).
// The server must clean input exactly like the extension does, or the same site could be
// stored in two different forms. Change both files in the same commit.

/** A site to block. path "" means the whole site; "/shorts" means that section only. */

//What do we store for each blocked item?
export type BlockTarget = {domain: string, path: string};

//what normalize site return
//Here we will use a discriminated union type in which the `ok` field tells TypeScript which one to pick
export type NormalizedResult =
//either Success with target
    | {ok: true, target: BlockTarget}
    //or failure with an error message
    | {ok: false, error: string}

//A full domain name can at most be 253 characters. It is a DNS standard
const MAX_DOMAIN_LENGTH = 253
// The longest path we store. Matches varchar(512) in the backend's blocked_sites table,
// so a valid site can never be too long for the database.
const MAX_PATH_LENGTH = 512;

// One label (a part between dots), following the DNS rules:
//   ^             start of the label
//   [a-z0-9]      first character: a letter or digit (not a hyphen)
//   (             optional group: the rest of the label
//     [a-z0-9-]{0,61}   0 to 61 middle characters; hyphens allowed
//     [a-z0-9]          last character: a letter or digit (not a hyphen)
//   )?            the group is optional, so one-character labels like "m" pass
//   $             end of the label
// Maximum length: 1 + 61 + 1 = 63, which is the DNS limit for a label.
const LABEL_PATTERN = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;

// The same message is returned from several places, so keep it in one constant.
const INVALID = "That doesn't look like a valid website.";

//The function: normalizeSite cleans what the user typed, once, when they save.
export function normalizeSite(input: string, protectedDomains: string[] = []): NormalizedResult {
    //input is whatever the user type and protectedDomain is the domain that must never be blocked, like ur dashboard
    // step 1 : empty input
    const trimmed = input.trim(); //Remove the extra spaces at both ends
    if(!trimmed) return {ok: false, error: 'Please enter a website.'};

    //Step 2 : make sure new URL() can parse it
    // Does the text already start with a scheme like "https://" or "chrome://"?
    //   ^                 at the very start
    //   [a-z]             a scheme starts with a letter
    //   [a-z0-9+.-]*      then any letters, digits, +, . or -
    //   :\/\/             followed by "://" (slashes escaped with \)
    //   i                 ignore case, so "HTTPS://" also counts
    const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed);

    // new URL("youtube.com") would throw, so add "https://" when the user didn't type a scheme.
    // We don't add it when there is one, so "chrome://settings" stays as it is and gets rejected below.
    const candidate = hasScheme ? trimmed : `https://${trimmed}`;

    // Step 3: parse it
    // Declared outside the try block so it can be used after it.
    let url: URL;
    try {
        // Splits the address into parts, lowercases the hostname and converts it to punycode.
        url = new URL(candidate);
    } catch {
        // new URL() throws for text that can't be a URL, like "not a website".
        // We turn that crash into a normal error result.
        return { ok: false, error: INVALID };
    }

    // Step 4: only normal websites
    // Rejects chrome://, chrome-extension://, file://, ftp:// and so on.
    // DNR can't block Chrome's internal pages anyway, and local files aren't websites.
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        return { ok: false, error: "Chrome's internal pages can't be blocked." };
    }

    // Step 5: clean the domain
    // Start from the hostname, which is already lowercase and punycode.
    // Remove a trailing dot: "reddit.com." is valid DNS but means the same as "reddit.com".
    //   \.   a literal dot
    //   $    at the end
    let domain = url.hostname.replace(/\.$/, '');

    // "www.youtube.com" is the same site as "youtube.com". Store the short form so
    // duplicates are caught. DNR's "||" also matches subdomains, so this blocks www too.
    //The second condition in the if block is just because a website which is www.com
    if (domain.startsWith('www.') && domain.slice(4).includes('.')) domain = domain.slice(4);  // 4 = length of "www."

    // Step 6: check it's a real domain
    // Break it into labels: "m.youtube.com" → ["m", "youtube", "com"]
    const labels = domain.split('.');

    // The last label (the TLD), e.g. "com" in "youtube.com" or "1" in "192.168.1.1".
    // With noUncheckedIndexedAccess, indexing an array gives string | undefined,
    // because TypeScript can't prove the index exists. `?? ''` means "use '' if undefined".
    // split() always returns at least one item, so the fallback never actually runs,
    // but it satisfies the type checker without hiding a real problem.
    //We are doing this just to avoid the TypeScript error of an empty array inside the next `if` block Last condition
    const tld = labels[labels.length - 1] ?? '';

    if (
        // Fewer than 2 labels: "localhost" or "youtube" isn't a public website.
        labels.length < 2 ||

        // Longer than DNS allows.
        domain.length > MAX_DOMAIN_LENGTH ||

        // Any label breaking the DNS rules: "exa_mple" (underscore), "-bad" (leading hyphen),
        // "[::1]" (an IPv6 address has brackets and colons).
        !labels.every((label) => LABEL_PATTERN.test(label)) ||

        // Last label only digits means an IPv4 address like 192.168.1.1. Real TLDs are never numbers.
        //   ^\d+$   from start to end, one or more digits only
        /^\d+$/.test(tld)
    ) {
        return { ok: false, error: INVALID };
    }

    // Step 7: protected domains
    // If the user blocked your dashboard, they couldn't open it to unblock anything.
    // Block both the exact domain and any subdomain (api.blocksite.app).
    // The "." in front stops look-alikes: "notblocksite.app" doesn't end with ".blocksite.app".
    // .some() is true if at least one protected domain matches.
    if (protectedDomains.some((p) => domain === p || domain.endsWith(`.${p}`))) {
        return { ok: false, error: "This site can't be blocked." };
    }

    // Step 8: clean the path

    // url.pathname never includes ?query or #hash, so those are already gone.
    // Remove trailing slashes so "/shorts/" and "/shorts" are the same entry,
    // and "/" (no path) becomes "", which means the whole site.
    //   \/+   one or more slashes
    //   $     at the end
    // Lowercase so "/Shorts" and "/shorts" are one entry and match the same pages.
    const path = url.pathname.replace(/\/+$/, '').toLowerCase();
    // Too long to store. (new URL percent-encodes special characters, so this is the stored length.)
    if (path.length > MAX_PATH_LENGTH) {
        return { ok: false, error: 'That address is too long.' };
    }

    // In DNR filters, * means "anything", ^ means "a separator", and | is an anchor.
    // If they appeared in a path, the DNR rule would mean something other than what the user typed.
    //   [*^|]   any one of these three characters
    if (/[*^|]/.test(path)) {
        return { ok: false, error: "That address has characters that can't be used in a block rule." };
    }

    // Step 9: success

    // Every check passed. Return the clean target.
    return { ok: true, target: { domain, path } };

}

////////////////////////////////////////////////////////////////////////////////////////
// In phase 1.2 the background will use this to ask "is the page this tab just moved to blocked?". It catches in-page navigation, like clicking Shorts inside YouTube, which DNR can't see.
// Returns true if `url` (the full address of a page) falls under `target`.
//matchesTarget gets the URL of a tab, every time a page changes
export function matchesTarget(url: string, target: BlockTarget): boolean {

    let u: URL;  //URL is an inbuild type of JS
    try {
        u = new URL(url);   // tab URLs are usually valid, but don't crash if one isn't
    } catch {
        return false;       // not a URL, so not blocked
    }

    // Tabs can be on chrome://newtab, chrome-extension://, etc. Those are never blocked.
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;

    // Same trailing-dot cleanup as above, so "youtube.com." still matches.
    const host = u.hostname.replace(/\.$/, '');

    // The domain matches if it's exactly the target or a subdomain of it.
    // We don't remove "www." here: "www.youtube.com" already ends with ".youtube.com".
    const domainMatches = host === target.domain || host.endsWith(`.${target.domain}`);
    if (!domainMatches) return false;

    // No path means the whole site is blocked, and the domain matched.
    if (!target.path) return true;

    // Lowercase to compare the same way paths were stored.
    const path = u.pathname.toLowerCase();

    // Whole-segment match: exactly "/shorts", or a child like "/shorts/abc".
    // The "/" in `${target.path}/` stops "/shortsale" from matching "/shorts".
    return path === target.path || path.startsWith(`${target.path}/`);

}


// Two targets are the same entry when both domain and path match.
// (Moved here from blockerList.ts so the popup can use it too.)
export function sameTarget(a: BlockTarget, b: BlockTarget): boolean {
    return a.domain === b.domain && a.path === b.path;
}

// How a target is shown to the user: { domain: 'youtube.com', path: '/shorts' } → "youtube.com/shorts".
// One function, so the preview, the list and the messages all show it the same way.
export function formatTarget(target: BlockTarget): string {
    return target.domain + target.path;
}