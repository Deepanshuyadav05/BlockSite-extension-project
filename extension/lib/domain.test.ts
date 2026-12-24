// The three Vitest building blocks: describe groups tests, it is one test, expect makes a check.
import { describe, expect, it } from 'vitest';

// The functions under test. `type` marks BlockTarget as a type-only import (removed from the compiled JS).
import { matchesTarget, normalizeSite, type BlockTarget } from './domain';

// Calls normalizeSite, asserts it succeeded, and returns the target.
// Keeps every "should succeed" test to one line.
function targetOf(input: string, protectedDomains?: string[]) {
  const result = normalizeSite(input, protectedDomains);
  // If normalizeSite failed, the test fails here with "expected false to be true".
  expect(result.ok).toBe(true);
  // result.target only exists when ok is true (type narrowing); undefined never happens in a passing test.
  return result.ok ? result.target : undefined;
}

describe('normalizeSite: whole domains', () => {
  // [what the user types, the domain we expect to store]
  it.each([
    ['youtube.com', 'youtube.com'], // already clean
    ['  YouTube.COM  ', 'youtube.com'], // spaces trimmed, lowercased
    ['https://www.youtube.com/', 'youtube.com'], // scheme, www. and "/" removed
    ['http://youtube.com', 'youtube.com'], // http is allowed too
    ['www.google.co.uk', 'google.co.uk'], // 3-part domains keep all parts
    ['m.youtube.com', 'm.youtube.com'], // other subdomains are kept
    ['youtube.com:8080', 'youtube.com'], // port dropped
    ['user:pass@reddit.com', 'reddit.com'], // username and password dropped
    ['reddit.com.', 'reddit.com'], // trailing dot removed
    ['bücher.de', 'xn--bcher-kva.de'], // non-English letters converted to punycode
    ['www.com', 'www.com'], // "www" is the site's name here, so it's kept
  ])('%s → %s', (input, domain) => {
    // path '' = whole site: none of these inputs had a path.
    expect(targetOf(input)).toEqual({ domain, path: '' });
  });
});

describe('normalizeSite: paths', () => {
  // [input, expected domain, expected path]
  it.each([
    ['youtube.com/shorts', 'youtube.com', '/shorts'], // basic section
    ['https://www.youtube.com/shorts/', 'youtube.com', '/shorts'], // trailing slash removed
    ['youtube.com/Shorts', 'youtube.com', '/shorts'], // path lowercased
    ['youtube.com/shorts/abc123?feature=share', 'youtube.com', '/shorts/abc123'], // query dropped
    ['instagram.com/reels#top', 'instagram.com', '/reels'], // hash dropped
    ['reddit.com/r/popular', 'reddit.com', '/r/popular'], // multi-segment path
  ])('%s → %s + %s', (input, domain, path) => {
    expect(targetOf(input)).toEqual({ domain, path });
  });
});

describe('normalizeSite: rejects', () => {
  // Only `ok` is checked, not the message text, so wording can change without breaking tests.
  it.each([
    [''], // empty
    ['   '], // only spaces
    ['chrome://settings'], // Chrome internal page
    ['chrome-extension://abc/popup.html'], // an extension's page
    ['file:///C:/notes.txt'], // local file
    ['localhost'], // 1 label: not a public site
    ['youtube'], // 1 label
    ['192.168.1.1'], // IPv4: numeric TLD
    ['[::1]'], // IPv6: brackets fail the label check
    ['exa_mple.com'], // underscore not allowed in a label
    ['-bad.com'], // label starts with a hyphen
    ['not a website'], // spaces make new URL() throw
    ['youtube.com/sh*rts'], // * is a DNR wildcard
    ['youtube.com/a^b'], // ^ is a DNR separator
    ['youtube.com/a|b'], // | is a DNR anchor
  ])('%j', (input) => {
    expect(normalizeSite(input).ok).toBe(false);
  });
  it('rejects a path longer than 512 characters', () => {
    // "/" + 512 letters = 513 characters
    expect(normalizeSite(`youtube.com/${'a'.repeat(512)}`).ok).toBe(false);
  });

  it('allows a path of exactly 512 characters', () => {
    // "/" + 511 letters = 512 characters
    expect(normalizeSite(`youtube.com/${'a'.repeat(511)}`).ok).toBe(true);
  });
});

describe('normalizeSite: protected domains', () => {
  // Stands in for the dashboard's domain.
  const protectedDomains = ['blocksite.app'];

  it('rejects the protected domain, its subdomains and its paths', () => {
    expect(normalizeSite('blocksite.app', protectedDomains).ok).toBe(false);
    expect(normalizeSite('https://api.blocksite.app', protectedDomains).ok).toBe(false);
    expect(normalizeSite('blocksite.app/dashboard', protectedDomains).ok).toBe(false);
  });

  it('allows a look-alike domain', () => {
    // Proves the "." in endsWith(`.${p}`): notblocksite.app is a different site.
    expect(targetOf('notblocksite.app', protectedDomains)).toEqual({
      domain: 'notblocksite.app',
      path: '',
    });
  });
});

describe('matchesTarget', () => {
  const wholeSite: BlockTarget = { domain: 'youtube.com', path: '' };
  const shorts: BlockTarget = { domain: 'youtube.com', path: '/shorts' };

  // [tab URL, stored target, should it be blocked?]
  it.each([
    // Whole-site target
    ['https://youtube.com', wholeSite, true], // exact domain
    ['https://www.youtube.com/watch?v=x', wholeSite, true], // www subdomain, any page
    ['https://m.youtube.com/', wholeSite, true], // other subdomain
    ['https://youtube.com./watch', wholeSite, true], // trailing-dot trick doesn't get past it
    ['https://notyoutube.com', wholeSite, false], // look-alike domain

    // Path target
    ['https://www.youtube.com/shorts', shorts, true], // exact section
    ['https://www.youtube.com/shorts/abc123', shorts, true], // child page
    ['https://www.youtube.com/SHORTS/abc', shorts, true], // uppercase path
    ['https://www.youtube.com/shorts?x=1', shorts, true], // query doesn't matter
    ['https://www.youtube.com/shortsale', shorts, false], // segment rule: not a match
    ['https://www.youtube.com/watch?v=x', shorts, false], // other section of the same site
    ['https://www.youtube.com/', shorts, false], // home page isn't under /shorts

    // Not websites
    ['chrome://settings', wholeSite, false], // Chrome pages never match
    ['not a url', wholeSite, false], // invalid URL doesn't crash
  ])('%s with %o → %s', (url, target, expected) => {
    expect(matchesTarget(url, target)).toBe(expected);
  });
});
