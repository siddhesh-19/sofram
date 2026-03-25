import { DateTime } from "luxon";

import { ApiError } from "./errors";

export function alignToSlot(dateTime: DateTime, slotMinutes: number) {
  const flooredMinutes = Math.floor(dateTime.minute / slotMinutes) * slotMinutes;

  return dateTime.set({ minute: flooredMinutes, second: 0, millisecond: 0 });
}

export function ensureIsoDate(value: string) {
  const date = DateTime.fromISO(value);

  if (!date.isValid) {
    throw new ApiError(400, "Invalid ISO date");
  }

  return date;
}

export function ensureIsoDay(value: string) {
  const date = DateTime.fromISO(value);

  if (!date.isValid || value.length !== 10) {
    throw new ApiError(400, "Invalid date. Expected YYYY-MM-DD.");
  }

  return value;
}

export function isWithinServicePeriod(
  startLocal: DateTime,
  opensAtLocal: string,
  closesAtLocal: string,
  slotMinutes: number
) {
  const open = DateTime.fromISO(`${startLocal.toISODate()}T${opensAtLocal}`, { zone: startLocal.zone });
  const close = DateTime.fromISO(`${startLocal.toISODate()}T${closesAtLocal}`, { zone: startLocal.zone });
  const latestStart = close.minus({ minutes: slotMinutes });

  return startLocal >= open && startLocal <= latestStart;
}

export function formatTimeLabel(dateTime: DateTime) {
  return dateTime.toFormat("HH:mm");
}

export function toUtcDate(dateTime: DateTime) {
  return dateTime.toUTC().toJSDate();
}

export function partySizeBucket(partySize: number) {
  if (partySize <= 2) {
    return 2;
  }

  if (partySize <= 4) {
    return 4;
  }

  if (partySize <= 6) {
    return 6;
  }

  if (partySize <= 8) {
    return 8;
  }

  return 10;
}
