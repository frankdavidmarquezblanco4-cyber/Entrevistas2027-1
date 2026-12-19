const NAME_PART = /^[\p{L}\p{M}]+(?:[.'’\-][\p{L}\p{M}]+)*\.?$/u;
const CLASSROOM_CHARACTERS = /^[\p{L}\p{M}\p{N} .ºª°/#_-]+$/u;
const PHONE_CHARACTERS = /^\+?[0-9](?:[0-9\s().-]*[0-9])?$/;
const TIME_24_HOUR = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export function isValidFullName(value: string): boolean {
  const normalized = value.trim().replace(/\s+/g, " ");
  if (normalized.length < 2 || normalized.length > 200) return false;
  const parts = normalized.split(" ");
  return parts.length >= 2 && parts.every(part => NAME_PART.test(part));
}

export function isValidClassroom(value: string): boolean {
  const normalized = value.trim();
  return normalized.length >= 1 && normalized.length <= 100
    && /[\p{L}\p{N}]/u.test(normalized)
    && CLASSROOM_CHARACTERS.test(normalized);
}

export function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function isValidPhone(value: string): boolean {
  const normalized = value.trim();
  if (!PHONE_CHARACTERS.test(normalized)) return false;
  const digits = normalized.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15;
}

export function isValidTime(value: string): boolean {
  return TIME_24_HOUR.test(value);
}
