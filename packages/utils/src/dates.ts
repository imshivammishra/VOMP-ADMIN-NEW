// Developed by Builtify.

import dayjs from 'dayjs';
import timezone from 'dayjs/plugin/timezone';
import utc from 'dayjs/plugin/utc';

dayjs.extend(utc);
dayjs.extend(timezone);

const IST = 'Asia/Kolkata';

/** Format a UTC ISO string into IST display per copilot rules §6. */
export const formatIST = (iso: string, fmt = 'D MMM YYYY, h:mm A'): string =>
  dayjs.utc(iso).tz(IST).format(fmt);

/** Format a calendar date (no TZ) for display, e.g. "12 Aug 2026". */
export const formatEventDate = (isoDate: string): string => dayjs(isoDate).format('D MMM YYYY');

/** Get inclusive list of YYYY-MM-DD strings between start and end. */
export const expandDateRange = (start: string, end?: string): string[] => {
  const s = dayjs(start);
  const e = end ? dayjs(end) : s;
  if (e.isBefore(s)) return [];
  const out: string[] = [];
  for (let d = s; !d.isAfter(e); d = d.add(1, 'day')) {
    out.push(d.format('YYYY-MM-DD'));
  }
  return out;
};
