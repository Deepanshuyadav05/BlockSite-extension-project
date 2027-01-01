import { z } from "zod";

const emailSchema = z.email("Invalid email address")
const passwordSchema = z.string()
    .min(8, "Password must be at least 8 characters")
    .max(68, "Password must be at most 68 characters")

export const loginSchema = z.object({
    email: emailSchema,
    password: passwordSchema,
});

export type LoginFormValues = z.infer<typeof loginSchema>;

export const signupSchema = z.object({
    name:  z.string().trim()
        .min(3, "Name should be at least 3 characters")
        .max(35, "Name should be at most 35 characters"),
    email: emailSchema,
    password: passwordSchema,
})

export type SignupFormValues = z.infer<typeof signupSchema>;


export const forgotPasswordSchema = z.object({
    email: emailSchema,   // reuse the single-field rule inside the form shape
})

export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>


export const resetPasswordSchema = z.object({
    password: passwordSchema,
})
export type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>

export const lockPasswordSchema = z.string()