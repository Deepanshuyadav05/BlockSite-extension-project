
import {Router} from "express";
import {lockLimiter} from "../../middlewares/rate-limit-middleware.js";
import zodValidationMiddleware from "../../middlewares/zod-validation-middleware.js";
import {requireAuth} from "../auth/auth-middlewares.js";
import * as sites_controller from "./sites-controllers.js";
import {addSiteSchema, deleteSitesSchema} from "./sites-validations.js";

const route = Router();

// Every sites route needs a logged-in user.
route.use(requireAuth);

route.get("/", sites_controller.listSitesController);
// Adding needs no password: it only makes the rules stricter.
route.post("/", zodValidationMiddleware(addSiteSchema), sites_controller.addSiteController);
// The SAME lockLimiter as PATCH /api/lock, so wrong guesses on both routes share the 5 attempts.
// Validation runs first, so a malformed body doesn't use up an attempt.
route.delete("/", zodValidationMiddleware(deleteSitesSchema), lockLimiter, sites_controller.deleteSitesController);

export default route;