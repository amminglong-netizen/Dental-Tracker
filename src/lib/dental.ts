import { addDays, compareDates, isValidISODate, type ISODate } from './dates';

/**
 * One entry in the history. A "visit" is a trip to the clinic (usually with a
 * payment); a "payment" is money paid without a visit (e.g. a bank transfer).
 */
export interface Visit {
  id: string;
  kind: 'visit' | 'payment';
  date: ISODate;
  amount: number | null; // VND
  note: string | null;
  created_at: string;
  updated_at: string;
}

export interface DentalSettings {
  treatment: string; // e.g. "Niềng răng"
  clinic: string;
  total_cost: number | null; // whole treatment, VND
  interval_days: number; // 21 = every 3 weeks
  first_appointment: ISODate | null; // used until the first visit is recorded
  next_override: ISODate | null; // appointment set by the clinic, overrides the 3-week rule
}

export interface DentalData {
  v: 1;
  settings: DentalSettings;
  visits: Visit[];
}

export const DEFAULT_SETTINGS: DentalSettings = {
  treatment: '',
  clinic: '',
  total_cost: null,
  interval_days: 21,
  first_appointment: null,
  next_override: null,
};

export function emptyData(): DentalData {
  return { v: 1, settings: { ...DEFAULT_SETTINGS }, visits: [] };
}

export function normalize(raw: unknown): DentalData {
  const d = (raw ?? {}) as Partial<DentalData>;
  const s = { ...DEFAULT_SETTINGS, ...(d.settings ?? {}) };
  if (!(s.interval_days >= 1)) s.interval_days = 21;
  const visits = Array.isArray(d.visits)
    ? d.visits.filter((v) => v && isValidISODate(v.date)).map((v) => ({ ...v, kind: v.kind === 'payment' ? 'payment' : 'visit' }) as Visit)
    : [];
  return { v: 1, settings: s, visits };
}

/** Oldest first; same day: visit before payment, then by creation. */
export function sortVisits(visits: Visit[]): Visit[] {
  return [...visits].sort(
    (a, b) => compareDates(a.date, b.date) || (a.kind === b.kind ? 0 : a.kind === 'visit' ? -1 : 1) || (a.created_at < b.created_at ? -1 : 1),
  );
}

export function clinicVisits(data: DentalData): Visit[] {
  return sortVisits(data.visits.filter((v) => v.kind === 'visit'));
}

export function lastVisit(data: DentalData): Visit | undefined {
  const v = clinicVisits(data);
  return v[v.length - 1];
}

/** 1-based visit number of each clinic visit ("Lần 3"). */
export function visitNumbers(data: DentalData): Map<string, number> {
  return new Map(clinicVisits(data).map((v, i) => [v.id, i + 1]));
}

/**
 * Next appointment:
 *  - an appointment the clinic set (override) if it is after the last visit,
 *  - otherwise last visit + interval (3 weeks),
 *  - before any visit: the first appointment from settings.
 */
export function nextAppointment(data: DentalData): { date: ISODate | null; source: 'override' | 'interval' | 'first' | 'none' } {
  const last = lastVisit(data);
  const { next_override, interval_days, first_appointment } = data.settings;
  if (next_override && (!last || next_override > last.date)) return { date: next_override, source: 'override' };
  if (last) return { date: addDays(last.date, interval_days), source: 'interval' };
  if (first_appointment) return { date: first_appointment, source: 'first' };
  return { date: null, source: 'none' };
}

export function daysBetween(from: ISODate, to: ISODate): number {
  const [a, b] = [from, to].map((d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)));
  return Math.round((b - a) / 86_400_000);
}

export interface MoneySummary {
  total: number | null;
  paid: number;
  remaining: number | null; // null when the total cost is unknown; may be negative (overpaid)
  percent: number | null;
  averagePerVisit: number | null; // average amount paid at visits that had a payment
  visitsLeft: number | null; // estimate from the average payment
}

export function money(data: DentalData): MoneySummary {
  const paid = data.visits.reduce((s, v) => s + (v.amount && v.amount > 0 ? v.amount : 0), 0);
  const total = data.settings.total_cost && data.settings.total_cost > 0 ? data.settings.total_cost : null;
  const remaining = total === null ? null : total - paid;
  const paying = data.visits.filter((v) => v.kind === 'visit' && v.amount && v.amount > 0);
  const averagePerVisit = paying.length ? Math.round(paying.reduce((s, v) => s + (v.amount ?? 0), 0) / paying.length) : null;
  const visitsLeft = remaining !== null && averagePerVisit ? Math.max(0, Math.ceil(remaining / averagePerVisit)) : null;
  return { total, paid, remaining, percent: total ? Math.min(100, Math.round((paid / total) * 100)) : null, averagePerVisit, visitsLeft };
}

/** The next `count` planned appointments, every interval from the next one. */
export function upcoming(data: DentalData, count: number): ISODate[] {
  const { date } = nextAppointment(data);
  if (!date) return [];
  return Array.from({ length: count }, (_, i) => addDays(date, i * data.settings.interval_days));
}

/** Estimated date the balance is paid off, assuming the average payment per visit. */
export function estimatedFinish(data: DentalData): ISODate | null {
  const m = money(data);
  if (m.visitsLeft === null || m.visitsLeft === 0) return null;
  return upcoming(data, m.visitsLeft)[m.visitsLeft - 1] ?? null;
}
