import { RestaurantStatus } from "@prisma/client";

import type { AuthUser } from "../lib/auth";
import { ApiError } from "../lib/errors";
import { prisma } from "../prisma";

export async function listPendingRestaurants() {
  const restaurants = await prisma.restaurant.findMany({
    where: {
      status: RestaurantStatus.PENDING
    },
    include: {
      location: true
    },
    orderBy: {
      createdAt: "asc"
    }
  });

  return {
    restaurants
  };
}

export async function approveRestaurant(auth: AuthUser, restaurantId: string) {
  const restaurant = await prisma.restaurant.findUnique({
    where: { id: restaurantId }
  });

  if (!restaurant) {
    throw new ApiError(404, "Restaurant not found");
  }

  const updatedRestaurant = await prisma.restaurant.update({
    where: { id: restaurantId },
    data: {
      status: RestaurantStatus.ACTIVE
    },
    include: {
      location: true
    }
  });

  await prisma.adminAuditLog.create({
    data: {
      actorUserId: auth.id,
      action: "restaurant.approved",
      targetType: "restaurant",
      targetId: restaurantId,
      payload: {
        restaurantName: updatedRestaurant.name
      }
    }
  });

  return {
    restaurant: updatedRestaurant
  };
}

export async function listAuditLogs() {
  const logs = await prisma.adminAuditLog.findMany({
    include: {
      actor: true
    },
    orderBy: {
      createdAt: "desc"
    },
    take: 100
  });

  return {
    auditLogs: logs.map((log) => ({
      id: log.id,
      action: log.action,
      targetType: log.targetType,
      targetId: log.targetId,
      createdAt: log.createdAt,
      actor: {
        id: log.actor.id,
        displayName: log.actor.displayName,
        email: log.actor.email
      },
      payload: log.payload
    }))
  };
}
