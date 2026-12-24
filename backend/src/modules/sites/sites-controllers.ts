import type {Request, Response} from "express";
import ApiErrorClass from "../../utils/api-error-class.js";
import ApiResponseClass from "../../utils/api-response-class.js";
import * as sites_service from "./sites-services.js";

export const listSitesController = async (req: Request, res: Response) => {
    if (!req.userId) throw ApiErrorClass.unauthorized();
    const sites = await sites_service.listSitesService(req.userId);
    return ApiResponseClass.ok(res, "Sites fetched successfully", sites);
};

export const addSiteController = async (req: Request, res: Response) => {
    if (!req.userId) throw ApiErrorClass.unauthorized();
    const site = await sites_service.addSiteService(req.userId, req.body.input);
    // 201 Created, with the new row (so the dashboard can show it without fetching the list again).
    return ApiResponseClass.created(res, "Site blocked successfully", site);
};

export const deleteSitesController = async (req: Request, res: Response) => {
    if (!req.userId) throw ApiErrorClass.unauthorized();
    const result = await sites_service.deleteSitesService(req.userId, req.body);
    return ApiResponseClass.ok(res, "Sites unblocked successfully", result);
};