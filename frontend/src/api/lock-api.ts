import {api} from "./client.ts";
import type {ApiResponse} from "../types/api.ts";
import type {LockStatus} from "../types/site.ts";

// GET /api/lock → is protection on?
export const getLockStatus = async (): Promise<LockStatus> => {
    const res = await api.get<ApiResponse<LockStatus>>("/lock");
    return res.data.data;
};