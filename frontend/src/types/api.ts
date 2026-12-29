// Every successful response from your ApiResponseClass looks like this.
// <T> = the type of `data`, which is different for each endpoint.
export type ApiResponse<T> = {
    success: true;
    message: string;
    data: T;
};