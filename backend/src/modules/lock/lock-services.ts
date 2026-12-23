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

// The shared check: used by changeLockService below and by deleting sites in 2.3.
// Returns nothing when the password is correct, throws when it isn't.
export const verifyLockPassword = async (userId: string, password: string) => {
    const lockHash = await getLockHash(userId);

    // 403, not 401: a 401 would make your frontend refresh the token and retry.
    // The difference shows up in Phase 3, when the dashboard has to react differently:
    //   - "Set a lock password first" → send the user to the set-lock page
    //   - "Wrong lock password" → show the error under the password field
    if (lockHash === null) {
        throw ApiErrorClass.forbidden("Set a lock password first", "LOCK_NOT_SET");
    }

    const isMatch = await comparePassword(password, lockHash);
    if (!isMatch) throw ApiErrorClass.forbidden("Wrong lock password", "WRONG_LOCK_PASSWORD");
};

// PATCH: change the lock. The current password must be correct.
export const changeLockService = async (userId: string, {currentPassword, newPassword}: ChangeLockSchemaType) => {
    // Throws if it's wrong, so the lines below never run.
    await verifyLockPassword(userId, currentPassword);

    const lockPasswordHash = await hashPassword(newPassword);
    await db.update(userTable).set({lockPasswordHash}).where(eq(userTable.id, userId));
}