import {Router} from "express";
import {lockLimiter} from "../../middlewares/rate-limit-middleware.js";
import zodValidationMiddleware from "../../middlewares/zod-validation-middleware.js";
import {requireAuth} from "../auth/auth-middlewares.js";
import * as lock_controller from "./lock-controllers.js";
import {changeLockSchema, removeLockSchema, setLockSchema} from "./lock-validations.js";

const route = Router();

// Applies to every route below, so a new route can't be left unprotected by accident.
route.use(requireAuth);

route.get("/", lock_controller.getLockStatusController);
// No lockLimiter: there's no existing password to guess here.
route.post("/", zodValidationMiddleware(setLockSchema), lock_controller.setLockController);
// Validation first, so an empty form doesn't use up one of the 5 attempts.
route.patch("/", zodValidationMiddleware(changeLockSchema), lockLimiter, lock_controller.changeLockController);
// The SAME lockLimiter instance as PATCH and DELETE /api/sites: one shared counter per user,
// so 5 wrong guesses in total across all three, not 5 per route.
route.delete("/", zodValidationMiddleware(removeLockSchema), lockLimiter, lock_controller.removeLockController);

export default route;