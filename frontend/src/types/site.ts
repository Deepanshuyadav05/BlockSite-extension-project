// One blocked site, the same shape the backend's GET /api/sites will return.
export type BlockedSite = {
    id: string;
    domain: string;
    path: string;
    createdAt: string;    // a string, not a Date: JSON has no Date type (same as user.ts)
};

// GET /api/lock
export type LockStatus = {
    isSet: boolean;       // true = protection on
};