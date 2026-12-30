import {isAxiosError} from "axios";

// The codes your backend sends. Typed, so a typo like "WRONG_PASSWORD" is a TS error.
export type ApiErrorCode =
    | "LOCK_NOT_SET"
    | "LOCK_REQUIRED"
    | "WRONG_LOCK_PASSWORD"
    | "SITE_LIMIT_REACHED";

export type ApiError = {
    message: string;                // safe to show to the user
    status: number | null;          // null = the server never answered
    code: ApiErrorCode | undefined;
};

// What your errorHandlerMiddleware sends: {success: false, message, errors, code}.
type ErrorBody = {
    message?: string;
    code?: ApiErrorCode;
};

// Turns ANYTHING that was thrown into one simple shape, so components never dig
// through error.response?.data?.… themselves.
export const getApiError = (error: unknown): ApiError => {
    // `unknown`: a catch can receive anything (axios error, TypeError, string), so check first.
    // isAxiosError<ErrorBody> also tells TS what error.response.data looks like.
    if (!isAxiosError<ErrorBody>(error)) {
        return {message: "Something went wrong", status: null, code: undefined};
    }

    // No response = the request never got an answer: server down, Wi-Fi off, CORS.
    if (!error.response) {
        return {message: "Can't reach the server. Check your connection.", status: null, code: undefined};
    }

    const {status, data} = error.response;
    return {
        // Your backend's messages are written for users ("This site is already blocked."),
        // so pass them through. The fallback covers bodies that didn't come from your
        // error handler (e.g. a proxy's 502 page).
        message: data?.message ?? "Something went wrong",
        status,
        code: data?.code,
    };
};