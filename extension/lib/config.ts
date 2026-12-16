// Domains that can never be blocked: the dashboard the user needs in order to unblock sites.
// Passed to normalizeSite, which rejects them and all their subdomains and paths.
// Empty for now: localhost is already rejected as a 1-label domain.
// When you deploy the dashboard (phase 5), add its domain here, e.g. ['blocksite.app'].
export const PROTECTED_DOMAINS: string[] = [];