import {and, count, desc, eq, inArray} from "drizzle-orm";
import {db} from "../../db/index.js";
import {blockedSiteTable} from "../../db/schema.js";
import ApiErrorClass from "../../utils/api-error-class.js";
import {checkLockIfSet} from "../lock/lock-services.js";
import {normalizeSite} from "./sites-domain.js";
import type {DeleteSitesSchemaType} from "./sites-validations.js";

// Same idea as PROTECTED_DOMAINS in the extension's config.ts: sites that can never be blocked.
// Empty for now; in phase 5 add the dashboard's domain here AND in the extension.
const PROTECTED_DOMAINS: string[] = [];

// Chrome allows the extension 5,000 redirect rules. Stay well under it, so the extension
// can always apply the whole list.
const MAX_SITES_PER_USER = 1000;

// The columns we send to the dashboard. Defined once so all three routes return the same shape.
// user_id is left out: the dashboard already knows who it is.
const siteColumns = {
    id: blockedSiteTable.id,
    domain: blockedSiteTable.domain,
    path: blockedSiteTable.path,
    createdAt: blockedSiteTable.createdAt,
};

// GET: this user's sites, newest first.
// No "not found" case: a user with no sites simply gets an empty array.
export const listSitesService = async (userId: string) => {
    return db.select(siteColumns)
        .from(blockedSiteTable)
        .where(eq(blockedSiteTable.userId, userId))
        .orderBy(desc(blockedSiteTable.createdAt));   // desc = newest first
};

// POST: clean the input, check the cap, insert.
export const addSiteService = async (userId: string, input: string) => {
    // 1. Exactly the same cleaning as the extension.
    const normalized = normalizeSite(input, PROTECTED_DOMAINS);
    // normalizeSite's messages are written for users, so pass them straight through.
    if (!normalized.ok) throw ApiErrorClass.badRequest(normalized.error);
    const {domain, path} = normalized.target;

    // 2. The cap. count() makes Postgres count the rows instead of sending them all to us.
    //    It returns one row: [{ total: 37 }].
    //    (Two requests at once could reach 1,001. That's fine here: the cap only needs to be
    //    roughly right, because Chrome's real limit is 5,000.)
    const [result] = await db.select({total: count()})
        .from(blockedSiteTable)
        .where(eq(blockedSiteTable.userId, userId));
    //?? 0 (Nullish Coalescing): Acts as a fallback. If result?.total evaluates to null or undefined, it uses 0 instead. (Unlike ||, it will not overwrite a legitimate 0).
    //Mean it will return the right-hand side (the RHS) if the LHS is null or undefined
    if ((result?.total ?? 0) >= MAX_SITES_PER_USER) {
        // A code, because a future paid plan could show "Upgrade for more sites" here.
        throw ApiErrorClass.forbidden(
            `You can block at most ${MAX_SITES_PER_USER} sites.`,
            "SITE_LIMIT_REACHED",
        );
    }

    // 3. Insert. If (user, domain, path) already exists, onConflictDoNothing makes Postgres skip
    //    the insert instead of throwing. `target` names the unique constraint's columns.
    //    returning() gives back the new row, or nothing if it was skipped.
    const [site] = await db.insert(blockedSiteTable)
        .values({userId, domain, path})
        .onConflictDoNothing({
            //`target` is the property given by "on conflict, do nothing" by Postgres and inside it we can send all the properties that we want not to be sent
            //This will work when all the properties that we have sent are the same, like the user ID, the domain, and path. All should be the same, then only the "on conflict, do nothing" will trigger
            //And that is why we are sending the user ID
            target: [blockedSiteTable.userId, blockedSiteTable.domain, blockedSiteTable.path],
        })
        .returning(siteColumns);

    // Nothing came back = the row already existed = a duplicate.
    // Same message as the extension's duplicate error.
    if (!site) throw ApiErrorClass.conflict("This site is already blocked.");

    return site;
};


// DELETE: check the lock password once, then delete every selected site in one query.
export const deleteSitesService = async (userId: string, {ids, lockPassword}: DeleteSitesSchemaType) => {
        // Lock off → passes straight through. Lock on → 403 LOCK_REQUIRED / WRONG_LOCK_PASSWORD,
        // so the delete below never runs. Still all or nothing
    await checkLockIfSet(userId, lockPassword);

    // DELETE ... WHERE user_id = me AND id IN (ids) RETURNING id
    //   - user_id = me is the OWNERSHIP check: another user's id simply doesn't match.
    //   - inArray builds the "id IN (...)" part from the array.
    const deleted = await db.delete(blockedSiteTable)
        .where(and(
            eq(blockedSiteTable.userId, userId),
            inArray(blockedSiteTable.id, ids),
        ))
        .returning({id: blockedSiteTable.id});

    // Tell the dashboard which ones were really removed (ids that didn't exist or weren't
    // this user's are just not in the list). [{id: "a"}, {id: "b"}] → ["a", "b"]
    return {deletedIds: deleted.map((row) => row.id)};
};