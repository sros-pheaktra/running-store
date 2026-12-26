const SCHEDULE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/;

/** Normalize a stored schedule string for a native datetime-local picker. */
export function toScheduleInputValue(value: string | null | undefined): string {
  if (!value) return '';
  const match = SCHEDULE_PATTERN.exec(value.trim());
  if (!match) return '';
  const [, year, month, day, hour, minute] = match;
  return `${year}-${month}-${day}T${hour}:${minute}`;
}

/** Format a stored schedule for display. Legacy free-text values are returned unchanged. */
export function formatEventSchedule(value: string | null | undefined, locale = 'en-GB'): string {
  if (!value) return '';
  const normalized = toScheduleInputValue(value);
  if (!normalized) return value.trim();
  const [datePart, timePart] = normalized.split('T');
  const [year, month, day] = datePart.split('-').map(Number);
  const [hour, minute] = timePart.split(':').map(Number);
  const date = new Date(year, month - 1, day, hour, minute);
  if (Number.isNaN(date.getTime())) return value.trim();
  try {
    const dayLabel = new Intl.DateTimeFormat(locale, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }).format(date);
    return `${dayLabel} · ${timePart}`;
  } catch {
    return `${datePart} · ${timePart}`;
  }
}
