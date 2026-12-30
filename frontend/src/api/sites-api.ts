import {api} from "./client.ts";
import type {ApiResponse} from "../types/api.ts";
import type {BlockedSite} from "../types/site.ts";

// GET /api/sites → this user's sites, newest first.
export const getSites = async (): Promise<BlockedSite[]> => {
    // api.get<T>: tells axios what the response BODY looks like, so res.data is typed.
    const res = await api.get<ApiResponse<BlockedSite[]>>("/sites");
    // res.data = the body {success, message, data}; .data = the array inside it.
    // Components get just the array and never deal with res.data.data.
    return res.data.data;
};

// POST /api/sites → the new row. We send the raw text; the SERVER normalizes it.
export const addSite = async (input: string): Promise<BlockedSite> => {
    const res = await api.post<ApiResponse<BlockedSite>>("/sites", {input});
    return res.data.data;
};