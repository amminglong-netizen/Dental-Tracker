import { describe, expect, it } from 'vitest';
import { emptyData, estimatedFinish, money, nextAppointment, normalize, upcoming, visitNumbers, type DentalData, type Visit } from '../src/lib/dental';

let n = 0;
const visit = (date: string, amount: number | null, kind: Visit['kind'] = 'visit'): Visit => ({
  id: 'v' + ++n, kind, date, amount, note: null, created_at: `2026-01-01T00:00:${String(n).padStart(2, '0')}Z`, updated_at: '',
});
const data = (over: Partial<DentalData['settings']> = {}, visits: Visit[] = []): DentalData => {
  const d = emptyData();
  d.settings = { ...d.settings, ...over };
  d.visits = visits;
  return d;
};

describe('dental tracker', () => {
  it('before any visit the first appointment is next', () => {
    expect(nextAppointment(data({ first_appointment: '2026-12-10' }))).toEqual({ date: '2026-12-10', source: 'first' });
    expect(nextAppointment(data())).toEqual({ date: null, source: 'none' });
  });

  it('next appointment is 3 weeks after the last visit (follows the real visit date)', () => {
    const d = data({}, [visit('2026-11-16', 1_500_000), visit('2026-12-09', 1_500_000)]); // last one was 2 days late
    expect(nextAppointment(d)).toEqual({ date: '2026-12-30', source: 'interval' });
    expect(upcoming(d, 3)).toEqual(['2026-12-30', '2027-01-20', '2027-02-10']);
  });

  it('an appointment set by the clinic wins until a visit after it is recorded', () => {
    const d = data({ next_override: '2027-01-04' }, [visit('2026-12-09', 1_000_000)]);
    expect(nextAppointment(d)).toEqual({ date: '2027-01-04', source: 'override' });
    d.visits.push(visit('2027-01-04', 1_000_000));
    expect(nextAppointment(d)).toEqual({ date: '2027-01-25', source: 'interval' });
  });

  it('payments without a visit count toward money but not the schedule', () => {
    const d = data({ total_cost: 30_000_000 }, [visit('2026-11-16', 2_000_000), visit('2026-11-20', 5_000_000, 'payment')]);
    expect(nextAppointment(d).date).toBe('2026-12-07');
    expect(money(d)).toMatchObject({ total: 30_000_000, paid: 7_000_000, remaining: 23_000_000, percent: 23, averagePerVisit: 2_000_000, visitsLeft: 12 });
    expect([...visitNumbers(d).values()]).toEqual([1]);
  });

  it('works without a total cost and handles overpayment', () => {
    expect(money(data({}, [visit('2026-11-16', 1_000_000)]))).toMatchObject({ total: null, paid: 1_000_000, remaining: null, visitsLeft: null });
    expect(money(data({ total_cost: 1_000_000 }, [visit('2026-11-16', 1_200_000)]))).toMatchObject({ remaining: -200_000, percent: 100, visitsLeft: 0 });
  });

  it('estimates the finish date from the average payment', () => {
    const d = data({ total_cost: 6_000_000 }, [visit('2026-11-16', 1_500_000), visit('2026-12-07', 1_500_000)]);
    // 3,000,000 left → 2 more visits: 28/12 and 18/01
    expect(estimatedFinish(d)).toBe('2027-01-18');
  });

  it('visit numbers follow dates, not entry order', () => {
    const late = visit('2026-12-07', 0);
    const early = visit('2026-11-16', 0);
    expect(visitNumbers(data({}, [late, early])).get(early.id)).toBe(1);
  });

  it('normalize repairs partial / old data', () => {
    const d = normalize({ settings: { interval_days: 0 }, visits: [{ id: 'x', date: 'bad' }, { id: 'y', date: '2026-12-01', kind: 'zzz' }] });
    expect(d.settings.interval_days).toBe(21);
    expect(d.visits.map((v) => [v.id, v.kind])).toEqual([['y', 'visit']]);
  });
});
