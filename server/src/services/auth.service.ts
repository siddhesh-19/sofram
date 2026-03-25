import { Role } from "@prisma/client";

import { authUserInclude, hashPassword, hashRefreshToken, issueSession, verifyPassword } from "../lib/auth";
import { ApiError } from "../lib/errors";
import { prisma } from "../prisma";

type RegisterInput = {
  email: string;
  password: string;
  displayName: string;
  phoneE164?: string;
  locale?: string;
  deviceName?: string;
};

type LoginInput = {
  email: string;
  password: string;
  deviceName?: string;
};

export async function registerUser(input: RegisterInput) {
  const existingUser = await prisma.user.findUnique({
    where: { email: input.email.toLowerCase() }
  });

  if (existingUser) {
    throw new ApiError(409, "An account already exists for that email address");
  }

  return prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email: input.email.toLowerCase(),
        passwordHash: await hashPassword(input.password),
        displayName: input.displayName,
        phoneE164: input.phoneE164,
        locale: input.locale ?? "en-GB",
        userRoles: {
          create: {
            role: Role.DINER
          }
        }
      },
      include: authUserInclude
    });

    return issueSession(tx, user, input.deviceName);
  });
}

export async function loginUser(input: LoginInput) {
  const user = await prisma.user.findUnique({
    where: { email: input.email.toLowerCase() },
    include: authUserInclude
  });

  if (!user) {
    throw new ApiError(401, "Invalid email or password");
  }

  const isValidPassword = await verifyPassword(input.password, user.passwordHash);

  if (!isValidPassword) {
    throw new ApiError(401, "Invalid email or password");
  }

  return issueSession(prisma, user, input.deviceName);
}

export async function refreshSession(refreshToken: string, deviceName?: string) {
  const tokenHash = hashRefreshToken(refreshToken);
  const tokenRecord = await prisma.refreshToken.findFirst({
    where: {
      tokenHash,
      revokedAt: null,
      expiresAt: {
        gt: new Date()
      }
    },
    include: {
      user: {
        include: authUserInclude
      }
    }
  });

  if (!tokenRecord) {
    throw new ApiError(401, "Refresh token is invalid or expired");
  }

  return prisma.$transaction(async (tx) => {
    await tx.refreshToken.update({
      where: { id: tokenRecord.id },
      data: {
        revokedAt: new Date()
      }
    });

    return issueSession(tx, tokenRecord.user, deviceName ?? tokenRecord.deviceName ?? undefined);
  });
}

export async function revokeSession(refreshToken: string) {
  const tokenHash = hashRefreshToken(refreshToken);

  await prisma.refreshToken.updateMany({
    where: {
      tokenHash,
      revokedAt: null
    },
    data: {
      revokedAt: new Date()
    }
  });
}
