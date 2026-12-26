import {z} from "zod";
import {passwordSchema} from "../auth/auth-validations.js";

// For CHECKING an existing lock password: it only has to be there.
// The 8-character rule is for creating one; here a short guess is simply wrong.
// max 68: bcrypt only reads the first 72 bytes, so longer input is pointless.
// Exported because deleting sites (2.3) needs it too.
export const lockPasswordField = z.string({ error: "Lock password is required" })
    .min(1, "Lock password is required")
    .max(68, "Lock password is too long");

// POST /api/lock
export const setLockSchema = z.strictObject({
    password: passwordSchema,
});

// PATCH /api/lock
export const changeLockSchema = z.strictObject({
    currentPassword: lockPasswordField,
    newPassword: passwordSchema,
});

export type ChangeLockSchemaType = z.infer<typeof changeLockSchema>;

// DELETE /api/lock (turn protection off)
// lockPasswordField, not passwordSchema: we're CHECKING an existing password, not creating one.
export const removeLockSchema = z.strictObject({
    password: lockPasswordField,
})