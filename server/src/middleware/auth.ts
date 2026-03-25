import type { NextFunction, Request, Response } from "express";
import { Role } from "@prisma/client";

import { buildAuthUser, verifyAccessToken, authUserInclude } from "../lib/auth";
import { ApiError } from "../lib/errors";
import { prisma } from "../prisma";

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const header = req.header("authorization");

    if (!header?.startsWith("Bearer ")) {
      throw new ApiError(401, "Missing bearer token");
    }

    const token = header.replace("Bearer ", "");
    const payload = verifyAccessToken(token);

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      include: authUserInclude
    });

    if (!user) {
      throw new ApiError(401, "User session is no longer valid");
    }

    req.auth = buildAuthUser(user);
    next();
  } catch (error) {
    next(error);
  }
}

export function requireRole(roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      if (!req.auth) {
        throw new ApiError(401, "Authentication required");
      }

      const hasRole = req.auth.roles.some((role) => roles.includes(role));

      if (!hasRole) {
        throw new ApiError(403, "You do not have permission to perform this action");
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}
