import {z} from "zod";
import {lockPasswordField} from "../lock/lock-validations.js";

// POST /api/sites
// strictObject: unknown fields (like a stray "email") are rejected with a 400 instead of silently dropped.
export const addSiteSchema = z.strictObject({
    // Only "is it text, and not absurdly long". The real cleaning is normalizeSite in the service,
    // which also handles an empty string ("Please enter a website.").
    // The 2048 cap stops someone from sending megabytes of text to be parsed.
    input: z.string({error: "Please enter a website."})
        .max(2048, "That address is too long."),
});

// DELETE /api/sites
export const deleteSitesSchema = z.strictObject({
    // z.uuid(): each id must look like a real UUID. "abc" gets a clear 400 here
    // instead of a confusing database error later.
    // 1 to 100: at least one site, and a cap so nobody can send a huge array.
    ids: z.array(z.uuid("Invalid site id"), {error: "ids must be a list of site ids"})
        .min(1, "Select at least one site")
        .max(100, "You can delete at most 100 sites at once"),
    // The same field as PATCH /api/lock, so both routes validate the password the same way.
    lockPassword: lockPasswordField.optional(),
});

export type DeleteSitesSchemaType = z.infer<typeof deleteSitesSchema>;