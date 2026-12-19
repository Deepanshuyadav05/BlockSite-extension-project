import type {LoginSchemaType, SignupSchemaType} from "./auth-validations.js";
import {refreshTokenTable, userTable, userTokenTable} from "../../db/schema.js";
import {db} from "../../db/index.js";
import {and, eq, isNull} from "drizzle-orm";
import ApiErrorClass from "../../utils/api-error-class.js";
import {generateToken, hashToken} from "./auth-utils/auth-token.js"
import {comparePassword, DUMMY_HASH, hashPassword} from "./auth-utils/auth-bcrypt.js"
import {sendResetPasswordEmail, sendVerificationEmail} from "./auth-utils/auth-emails.js";
import {generateAccessToken, generateRefreshToken} from "./auth-utils/auth-jwt.js";

//signup
export const SignupService = async({ name, email, password }:SignupSchemaType) => {
    const user = await db.select().from(userTable).where(eq(userTable.email, email)).limit(1)
    if (user.length > 0) throw ApiErrorClass.conflict("User already exists");

    const passwordHash = await hashPassword(password)
    const emailVerificationToken = generateToken()
    const tokenHash = hashToken(emailVerificationToken)

    const userData = await db.transaction(async (tx) => {

        //The .returning() clause at the end of a Drizzle query tells the database to send back the data it just modified or inserted.
        const [newUser] = await tx.insert(userTable).values({name, email, passwordHash}).returning()
        if(!newUser) throw ApiErrorClass.internalServerError("Failed to create user");

        const expiresAtTime = new Date(Date.now() + 24 * 60 * 60 * 1000)
        await tx.insert(userTokenTable).values({userId: newUser.id, type: "email_verification", tokenHash, expiresAt: expiresAtTime})

        return newUser;
    })


    try {
        await sendVerificationEmail(email, name, emailVerificationToken)

    }catch(err){
        console.error("Verification email failed:", err);
        await db.delete(userTable).where(eq(userTable.id, userData.id))
        throw ApiErrorClass.internalServerError("Registration failed because the verification email could not be sent. Please try again.");
    }

    //- passwordHash: _ — pulls the passwordHash field out and names it _ (a throwaway variable name, by convention meaning "I don't need this, I'm just discarding it")
    //...safeUser — the rest operator collects everything else from user (id, name, email, createdAt, updatedAt) into a new object called safeUser
    const {passwordHash: _, lockPasswordHash: __, ...safeUserData} = userData;

    return safeUserData;

}

//email-verify
export const EmailVerificationService = async(token:string) => {
    const verifyTokenHash:string = hashToken(token)

    // it takes the first element of the array and puts it in tokenRow
    const [tokenRow] = await db.select().from(userTokenTable).where(and(eq(userTokenTable.tokenHash, verifyTokenHash), eq(userTokenTable.type, "email_verification"))).limit(1)

    if(!tokenRow || tokenRow.expiresAt < new Date()){
        //if we have token, but we are still in this if block then the token is expired and we can clear the tokenRow for cleanup
        if (tokenRow) await db.delete(userTokenTable).where(eq(userTokenTable.id, tokenRow.id))
        throw ApiErrorClass.badRequest("Invalid or expired verification link")
    }

    const updatedUser = await db.transaction(async (tx) => {
        const [user] = await tx.update(userTable).set({isEmailVerified: true}).where(eq(userTable.id, tokenRow.userId)).returning()
        //if we have verified the email then we can clean up the tokenRow
        await tx.delete(userTokenTable).where(eq(userTokenTable.id, tokenRow.id))

        return user;
    })

    if(!updatedUser) throw ApiErrorClass.notFound("User not found");
    const { passwordHash: _, lockPasswordHash: __, ...safeUserData } = updatedUser;
    return safeUserData;
}

//Login
export const loginService = async({email, password}:LoginSchemaType) => {
    const [user] = await db.select().from(userTable).where(eq(userTable.email, email)).limit(1)

    if(!user) {
        await comparePassword(password, DUMMY_HASH)
        throw ApiErrorClass.unauthorized("Invalid credentials");
    }

    const isMatch = await comparePassword(password, user.passwordHash)
    if(!isMatch) throw ApiErrorClass.unauthorized("Invalid credentials");

    const isVerified = user.isEmailVerified
    if(!isVerified) throw ApiErrorClass.forbidden("Email not verified. Please verify your email before logging in.");

    const accessToken = generateAccessToken(user.id)
    const refreshToken = generateRefreshToken(user.id)
    const hashedRefreshToken = hashToken(refreshToken)

    await db.insert(refreshTokenTable).values({
        userId: user.id,
        tokenHash: hashedRefreshToken,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    })

    const { passwordHash: _, lockPasswordHash: __, ...safeUserData } = user

    return {user : safeUserData, accessToken, refreshToken};



}

//refreshToken
export const refreshTokenService = async(token:string) => {
    const hashedRefreshToken = hashToken(token)
    const [refreshTokenRow] = await db.select().from(refreshTokenTable).where(eq(refreshTokenTable.tokenHash, hashedRefreshToken)).limit(1)

    if(!refreshTokenRow) throw ApiErrorClass.unauthorized("Invalid or expired token");

    // token was real but already used -> someone else has a copy, kill all sessions of this user
    if(refreshTokenRow.revokedAt){
        await db.update(refreshTokenTable).set({revokedAt: new Date()}).where(and(eq(refreshTokenTable.userId, refreshTokenRow.userId), isNull(refreshTokenTable.revokedAt)))
        throw ApiErrorClass.unauthorized("Token reuse detected. Please login again.");
    }

    if(refreshTokenRow.expiresAt < new Date()) throw ApiErrorClass.unauthorized("Invalid or expired token");

    const newRefreshToken = generateRefreshToken(refreshTokenRow.userId)
    const newAccessToken = generateAccessToken(refreshTokenRow.userId)

    await db.transaction(async (tx) => {
        await tx.update(refreshTokenTable).set({revokedAt: new Date()}).where(eq(refreshTokenTable.id, refreshTokenRow.id))
        await tx.insert(refreshTokenTable).values({
            userId: refreshTokenRow.userId,
            tokenHash: hashToken(newRefreshToken),
            expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
        })
    })

    return {newAccessToken, newRefreshToken}
}

//get-me
export const getMeService = async(userId:string) => {
    const [user] = await db.select().from(userTable).where(eq(userTable.id, userId)).limit(1)
    if(!user) throw ApiErrorClass.notFound("User not found");
    const { passwordHash: _, lockPasswordHash: __, ...safeUserData } = user
    return safeUserData;
}

//logout
export const logoutService = async(token:string) => {
    const tokenHash = hashToken(token);

    //  token that's already revoked keeps its original timestamp
    await db.update(refreshTokenTable).set({revokedAt: new Date()}).where(and(eq(refreshTokenTable.tokenHash, tokenHash), isNull(refreshTokenTable.revokedAt)))

}

//forgot-password
export const forgotPasswordService = async (email:string) => {
    const [user] = await db.select().from(userTable).where(eq(userTable.email, email)).limit(1)
    if(!user) return // don't reveal whether the email exists let the controller send generic message

    const resetToken = generateToken();

    await db.transaction(async (tx) => {
        // remove any older reset tokens so only the newest link works
        await tx.delete(userTokenTable).where(and(eq(userTokenTable.userId, user.id), eq(userTokenTable.type, "password_reset")))
        await tx.insert(userTokenTable).values({
            userId: user.id,
            type: "password_reset",
            tokenHash: hashToken(resetToken),
            expiresAt: new Date(Date.now() + 15 * 60 * 1000) //15min
        })
    })

    try {
        await sendResetPasswordEmail(user.email, user.name, resetToken)
    } catch (err) {
        console.error("Reset password email failed:", err)
    }
}

//reset password
export const resetPasswordService = async(token:string, newPassword:string) => {
    const hashedToken = hashToken(token)
    const [tokenRow] = await db.select().from(userTokenTable)
        .where(and(eq(userTokenTable.tokenHash, hashedToken), eq(userTokenTable.type, "password_reset")))
        .limit(1)

    if(!tokenRow || tokenRow.expiresAt < new Date()){
        // expired token -> clean it up
        if (tokenRow) await db.delete(userTokenTable).where(eq(userTokenTable.id, tokenRow.id))
        throw ApiErrorClass.badRequest("Invalid or expired reset link")
    }

    const passwordHash = await hashPassword(newPassword)

    await db.transaction(async (tx) => {
        await tx.update(userTable).set({ passwordHash }).where(eq(userTable.id, tokenRow.userId))
        // token is single-use
        await tx.delete(userTokenTable).where(eq(userTokenTable.id, tokenRow.id))
        // log out every session, in case the account was compromised
        await tx.update(refreshTokenTable).set({ revokedAt: new Date() })
            .where(and(eq(refreshTokenTable.userId, tokenRow.userId), isNull(refreshTokenTable.revokedAt)))
    })

}

//resend email verification
export const resendEmailVerifyService = async (email:string) => {
    const [user] = await db.select().from(userTable).where(eq(userTable.email, email)).limit(1)
    //we don't want to reveal that the user with this email exists or not to make it safe from hacker
    if(!user || user.isEmailVerified) return

    const verificationToken = generateToken()
    const expiresAtTime = new Date(Date.now() + 24 * 60 * 60 * 1000)
    await db.transaction(async (tx) => {
        await tx.delete(userTokenTable).where(and(eq(userTokenTable.userId, user.id), eq(userTokenTable.type, "email_verification")))

        await tx.insert(userTokenTable).values({
            userId: user.id,
            type: 'email_verification',
            tokenHash: hashToken(verificationToken),
            expiresAt: expiresAtTime
        })
    })


    try {
        await sendVerificationEmail(user.email, user.name, verificationToken)
    } catch (err) {
        console.error("Resend verification email failed:", err)
    }

}

