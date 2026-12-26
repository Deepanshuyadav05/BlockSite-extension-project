
import type {Request, Response} from "express";
import ApiErrorClass from "../../utils/api-error-class.js";
import ApiResponseClass from "../../utils/api-response-class.js";
import * as lock_service from "./lock-services.js";

export const getLockStatusController = async (req: Request, res: Response) => {
    // requireAuth already guarantees userId. This check is for TypeScript, as in getMeController.
    if (!req.userId) throw ApiErrorClass.unauthorized();
    const response = await lock_service.getLockStatusService(req.userId);
    return ApiResponseClass.ok(res, "Lock status fetched successfully", response);
};

export const setLockController = async (req: Request, res: Response) => {
    if (!req.userId) throw ApiErrorClass.unauthorized();
    await lock_service.setLockService(req.userId, req.body.password);
    return ApiResponseClass.created(res, "Lock password set successfully", {isSet: true});
};

export const changeLockController = async (req: Request, res: Response) => {
    if (!req.userId) throw ApiErrorClass.unauthorized();
    await lock_service.changeLockService(req.userId, req.body);
    return ApiResponseClass.ok(res, "Lock password changed successfully");
};
export const removeLockController = async (req: Request, res: Response) => {
    if (!req.userId) throw ApiErrorClass.unauthorized();
    await lock_service.removeLockService(req.userId, req.body.password);
    // Return the new state (like setLockController) so the dashboard can update its
    // checkbox without fetching the status again.
    return ApiResponseClass.ok(res, "Lock password protection turned off", {isSet: false});
};