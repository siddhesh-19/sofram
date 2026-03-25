import { Algorithm, hash, verify } from "@node-rs/argon2";
import { Role, type Prisma, type PrismaClient } from "@prisma/client";
import crypto from "crypto";
import jwt from "jsonwebtoken";

import { config } from "../config";

export type AuthUser = {
  id: string;
  email: string;
  displayName: string;
  locale: string;
  roles: Role[];
  restaurantMemberships: Array<{
    restaurantId: string;
    restaurantName: string;
    role: string;
  }>;
};

export type AuthTokenPayload = {
  sub: string;
  email: string;
  roles: Role[];
};

export const authUserInclude = {
  userRoles: true,
  restaurantMemberships: {
    include: {
      restaurant: true
    }
  }
} satisfies Prisma.UserInclude;

export async function hashPassword(password: string) {
  return hash(password, {
    algorithm: Algorithm.Argon2id,
    memoryCost: 19_456,
    timeCost: 2,
    parallelism: 1
  });
}

export async function verifyPassword(password: string, hashedPassword: string) {
  return verify(hashedPassword, password);
}

export function buildAuthUser(
  user: Prisma.UserGetPayload<{
    include: typeof authUserInclude;
  }>
): AuthUser {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    locale: user.locale,
    roles: user.userRoles.map((entry) => entry.role),
    restaurantMemberships: user.restaurantMemberships.map((membership) => ({
      restaurantId: membership.restaurantId,
      restaurantName: membership.restaurant.name,
      role: membership.role
    }))
  };
}

export function signAccessToken(user: AuthUser) {
  const payload: AuthTokenPayload = {
    sub: user.id,
    email: user.email,
    roles: user.roles
  };

  return jwt.sign(payload, config.JWT_ACCESS_SECRET, {
    algorithm: "HS256",
    expiresIn: "15m"
  });
}

export function verifyAccessToken(token: string) {
  return jwt.verify(token, config.JWT_ACCESS_SECRET) as AuthTokenPayload;
}

export function createRefreshToken() {
  return crypto.randomBytes(48).toString("base64url");
}

export function hashRefreshToken(token: string) {
  return crypto.createHmac("sha256", config.JWT_REFRESH_SECRET).update(token).digest("hex");
}

export async function issueSession(
  db: PrismaClient | Prisma.TransactionClient,
  user: Prisma.UserGetPayload<{
    include: typeof authUserInclude;
  }>,
  deviceName?: string
) {
  const authUser = buildAuthUser(user);
  const accessToken = signAccessToken(authUser);
  const refreshToken = createRefreshToken();

  await db.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hashRefreshToken(refreshToken),
      deviceName,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    }
  });

  return {
    accessToken,
    refreshToken,
    user: authUser
  };
}
