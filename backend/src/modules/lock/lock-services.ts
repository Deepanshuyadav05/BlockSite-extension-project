import {and, eq, isNull} from "drizzle-orm";
import {db} from "../../db/index.js";
import {userTable} from "../../db/schema.js";
import ApiErrorClass from "../../utils/api-error-class.js";
import {comparePassword, hashPassword} from "../auth/auth-utils/auth-bcrypt.js";
import type {ChangeLockSchemaType} from "./lock-validations.js";

// Reads the user's lock hash. null = no lock set yet.
// Not exported: the hash should never leave this file.
const getLockHash = async (userId: string) => {
    // select({...}) fetches only this column instead of the whole user row.
    const [user] = await db.select({lockPasswordHash: userTable.lockPasswordHash})
        .from(userTable).where(eq(userTable.id, userId)).limit(1);
    // Possible if the account was deleted while its access token is still valid.
    if (!user) throw ApiErrorClass.notFound("User not found");
    return user.lockPasswordHash;
};


export const getLockStatusService = async (userId: string) => {
    const lockHash = await getLockHash(userId);
    //here we check does lockHash have a value or is it null
    return {isSet: lockHash !== null};
};

// Compares a typed password with a stored hash. Shared by the two checks below,
// so "wrong password" is written in one place only.
const assertLockMatches = async (password: string, lockHash: string) => {
    const isMatch = await comparePassword(password, lockHash);
    if (!isMatch) throw ApiErrorClass.forbidden("Wrong lock password", "WRONG_LOCK_PASSWORD");
};

// POST: set the lock for the first time.
export const setLockService = async (userId: string, password: string) => {
    const lockPasswordHash = await hashPassword(password);

    // "Set it ONLY IF it's still null", in one query, so two requests can't both succeed.
    const [updated] = await db.update(userTable)
        .set({lockPasswordHash})
        .where(and(eq(userTable.id, userId), isNull(userTable.lockPasswordHash)))
        .returning({id: userTable.id});

    // No row came back = nothing was updated = a lock already exists.
    if (!updated) throw ApiErrorClass.conflict("A lock password is already set");
};

// STRICT check: the lock MUST be set. Used by change (PATCH) and turn off (DELETE).
// Returns the hash it verified, so the caller can update "only if it's still this hash"
export const verifyLockPassword = async (userId: string, password: string) => {
    const lockHash = await getLockHash(userId);

    // 403, not 401: a 401 would make your frontend refresh the token and retry.
    // The difference shows up in Phase 3, when the dashboard has to react differently:
    //   - "Set a lock password first" → send the user to the set-lock page
    //   - "Wrong lock password" → show the error under the password field
    if (lockHash === null) {
        throw ApiErrorClass.forbidden("Set a lock password first", "LOCK_NOT_SET");
    }

    await assertLockMatches(password, lockHash);
    // Why are we returning log hash from here?
    //   So the next query can say "update only if the hash is still the one I just checked."
    //   Turning the lock off takes two steps with a gap between them:
    //
    //   Step 1: read the hash, compare it with the typed password   ← check
    //           ...a few milliseconds pass (bcrypt is slow on purpose: ~250 ms)...
    //   Step 2: UPDATE users SET lock_password_hash = NULL          ← act
    //
    //   If something changes the lock during that gap, step 2 acts on stale information. To guard against that, step 2 needs to know what it checked. That's the hash:
    return lockHash;
};

// PATCH: change the lock. The current password must be correct.
export const changeLockService = async (userId: string, {currentPassword, newPassword}: ChangeLockSchemaType) => {
    // Throws if it's wrong, so the lines below never run.
    const verifiedHash = await verifyLockPassword(userId, currentPassword);
    const lockPasswordHash = await hashPassword(newPassword);

    // "Replace it only if it's STILL the hash I just checked." If another request changed or
    // turned off the lock in between, nothing matches and we don't overwrite their change.
    const [updated] = await db.update(userTable)
        .set({lockPasswordHash})
        .where(and(eq(userTable.id, userId), eq(userTable.lockPasswordHash, verifiedHash)))
        .returning({id: userTable.id});

    if (!updated) throw ApiErrorClass.conflict("Your lock password was just changed. Please try again.");
}