import {api} from "./client.ts";
import type {ApiResponse} from "../types/api.ts";
import type {LockStatus} from "../types/site.ts";

// GET /api/lock → is protection on?
export const getLockStatus = async (): Promise<LockStatus> => {
    const res = await api.get<ApiResponse<LockStatus>>("/lock");
    return res.data.data;
};

// POST /api/lock → turn protection on.
export const setLock = async (password: string): Promise<LockStatus> => {
    const res = await api.post<ApiResponse<LockStatus>>("/lock", {password});
    return res.data.data;                    // {isSet: true}
};

// PATCH /api/lock → change it. The backend sends no data back.
export const changeLock = async (body: {currentPassword: string; newPassword: string}): Promise<void> => {
    await api.patch("/lock", body);
};
// DELETE /api/lock → turn protection off. Like deleteSites, the body goes in `data`.
export const removeLock = async (password: string): Promise<LockStatus> => {
    const res = await api.delete<ApiResponse<LockStatus>>("/lock", {data: {password}});
    return res.data.data;                    // {isSet: false}
}