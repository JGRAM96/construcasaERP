/**
 * Organization Invitations Routes
 * Mount at /organization
 * GET /organization/invitations/me - Pending invitations for the logged-in user
 */

import { Router } from "express";
import { authenticateUser } from "../../../core/auth/auth.middleware";
import {
  getMyInvitationsHandler,
  acceptInvitationByTokenHandler,
  declineInvitationHandler,
  getInvitationIdByTokenHandler,
} from "./invitations.controller";

export const invitationsRouter = Router();

invitationsRouter.get(
  "/invitations/resolve-token",
  authenticateUser,
  getInvitationIdByTokenHandler
);

invitationsRouter.get(
  "/invitations/me",
  authenticateUser,
  getMyInvitationsHandler
);

invitationsRouter.post(
  "/invitations/accept",
  authenticateUser,
  acceptInvitationByTokenHandler
);

invitationsRouter.post(
  "/invitations/:id/decline",
  authenticateUser,
  declineInvitationHandler
);
