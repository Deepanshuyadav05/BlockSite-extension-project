class ApiErrorClass extends Error {
    statusCode: number;
    errors: unknown[];
    // A fixed name the frontend can check, e.g. "WRONG_LOCK_PASSWORD".
    // Most errors don't have one, so it can be undefined.
    code: string | undefined;

    constructor(statusCode: number, message: string, errors: unknown[] = [], code?: string) {
        super(message);
        this.name = "ApiError";
        this.statusCode = statusCode;
        this.errors = errors;
        this.code = code;
    }

    static badRequest(message = "Bad request", errors: unknown[] = []): ApiErrorClass {
        return new ApiErrorClass(400, message, errors);
    }

    static unauthorized(message = "Unauthorized"): ApiErrorClass {
        return new ApiErrorClass(401, message);
    }

    // // `code` is optional, so your existing forbidden("...") calls still work
    //We are using code here to separate the lock password problem where
    //If we have set the log password first, then we will send the user to the set log page. But if the password entered is wrong, then we will show the error under the field
    static forbidden(message = "Forbidden", code?:string): ApiErrorClass {
        return new ApiErrorClass(403, message, [], code);
    }

    static notFound(message = "Not found"): ApiErrorClass {
        return new ApiErrorClass(404, message);
    }

    static conflict(message = "Conflict"): ApiErrorClass {
        return new ApiErrorClass(409, message);
    }

    static internalServerError(message = "Internal Server Error"): ApiErrorClass {
        return new ApiErrorClass(500, message);
    }

    static tooManyRequests(message = "Too many requests"): ApiErrorClass {
        return new ApiErrorClass(429, message);
    }
}

export default ApiErrorClass;