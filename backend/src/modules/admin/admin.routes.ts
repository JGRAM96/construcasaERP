import { Router, type RequestHandler } from "express";
import {
  getAdminOperations,
  getAdminMetrics,
  getAdminOrganizations,
  getAdminStripeFailures,
  getAdminSystemErrors,
  getAdminRevenueRisk,
  getAdminMrr,
  getAdminChurn,
  getAdminConversion,
  getAdminUsageRisk,
  getAdminAutomationActivity,
  getAdminConversionSignals,
  getAdminPriorities,
} from "./admin.controller";
import { requirePlatformAdmin } from "../../core/admin/requirePlatformAdmin";
import { asAuthorizationGuard } from "../../core/middleware/authorizationGuard";

const router = Router();

router.use(asAuthorizationGuard(requirePlatformAdmin));

function adminHandler(handler: RequestHandler): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

router.get("/operations", adminHandler(getAdminOperations));
router.get("/metrics", adminHandler(getAdminMetrics));
router.get("/organizations", adminHandler(getAdminOrganizations));
router.get("/stripe-failures", adminHandler(getAdminStripeFailures));
router.get("/errors", adminHandler(getAdminSystemErrors));
router.get("/revenue-risk", adminHandler(getAdminRevenueRisk));
router.get("/mrr", adminHandler(getAdminMrr));
router.get("/churn", adminHandler(getAdminChurn));
router.get("/conversion", adminHandler(getAdminConversion));
router.get("/usage-risk", adminHandler(getAdminUsageRisk));
router.get("/automation-activity", adminHandler(getAdminAutomationActivity));
router.get("/conversion-signals", adminHandler(getAdminConversionSignals));
router.get("/priorities", adminHandler(getAdminPriorities));

export { router as adminRoutes };
