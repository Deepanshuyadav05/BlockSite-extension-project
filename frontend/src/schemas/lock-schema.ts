
import {z} from "zod";
import {lockPasswordSchema} from "./auth-schema.ts";

// TURN ON: a new lock password + the same again.
export const turnOnLockSchema = z.object({
    password: lockPasswordSchema,              // same 8–68 rule as the backend's setLockSchema
    confirmPassword: z.string(),           // only compared, never sent
})
    // Runs after the fields above pass: checks the whole object.
    // path: which field the error belongs to, so it shows under "Confirm password".
    .refine((data) => data.password === data.confirmPassword, {
        message: "Passwords don't match",
        path: ["confirmPassword"],
    });

export type TurnOnLockFormValues = z.infer<typeof turnOnLockSchema>;

// CHANGE: the current one + a new one + the new one again.
export const changeLockSchema = z.object({
    // Only "not empty": we're CHECKING an existing password, so no 8-character rule
    // (same as the backend's lockPasswordField).
    currentPassword: z.string().min(1, "Enter your current lock password"),
    newPassword: lockPasswordSchema,
    confirmPassword: z.string(),
})
    .refine((data) => data.newPassword === data.confirmPassword, {
        message: "Passwords don't match",
        path: ["confirmPassword"],
    });

export type ChangeLockFormValues = z.infer<typeof changeLockSchema>;