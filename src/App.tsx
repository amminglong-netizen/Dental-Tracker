import { CalendarClock, Check, ChevronLeft, ChevronRight, Download, Plus, Settings, Trash2, Upload, Wallet } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input, Textarea } from '@/components/ui/input';
import { Field } from '@/components/ui/label';
import { downloadFile, type SaveStatus, type Store } from '@/data/store';
import { formatDate, formatDateLong, formatMonth, monthGrid, monthOf, shiftMonth, todayISO, WEEKDAY_SHORT_VI, type ISODate, type MonthRef } from '@/lib/dates';
import {
  daysBetween,
  estimatedFinish,
  money,
  nextAppointment,
  normalize,
  sortVisits,
  upcoming,
  visitNumbers,
  type DentalData,
  type DentalSettings,
  type Visit,
} from '@/lib/dental';
import { cn, errorMessage, formatMoney } from '@/lib/utils';

const uid = () => (crypto?.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));
const toNumber = (s: string) => {
  const n = Number(s.replace(/[^\d]/g, ''));
  return n > 0 ? n : null;
};

export function App({ store }: { store: Store }) {
  const [data, setData] = useState<DentalData>(() => store.load());
  const [status, setStatus] = useState<SaveStatus>('saved');
  const [visitDialog, setVisitDialog] = useState<{ visit?: Visit; kind: Visit['kind']; date?: ISODate } | null>(null);
  const [apptOpen, setApptOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const today = todayISO();

  useEffect(() => store.onRemoteChange(setData), [store]);
  useEffect(
    () =>
      store.onStatus((s, msg) => {
        setStatus(s);
        if (s === 'error' && msg) toast.error(msg);
      }),
    [store],
  );

  const update = (fn: (d: DentalData) => DentalData) => {
    setData((prev) => {
      const next = normalize(fn(structuredClone(prev)));
      store.save(next);
      return next;
    });
  };

  const next = nextAppointment(data);
  const m = money(data);
  const finish = estimatedFinish(data);
  const numbers = useMemo(() => visitNumbers(data), [data]);
  const history = useMemo(() => sortVisits(data.visits).reverse(), [data.visits]);
  const isNew = data.visits.length === 0 && !data.settings.first_appointment && !data.settings.total_cost;

  useEffect(() => {
    if (isNew) setSettingsOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveVisit = (v: Visit) => {
    update((d) => {
      const i = d.visits.findIndex((x) => x.id === v.id);
      if (i >= 0) d.visits[i] = v;
      else d.visits.push(v);
      return d;
    });
  };

  return (
    <div className="mx-auto min-h-dvh max-w-2xl px-3 pb-12 pt-safe md:px-6">
      <header className="mb-4 flex items-center gap-3">
        <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-sky-600 text-2xl">🦷</div>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-bold">Lịch nha khoa</h1>
          <p className="truncate text-sm text-slate-500">
            {[data.settings.treatment, data.settings.clinic].filter(Boolean).join(' · ') || `Mỗi ${Math.round(data.settings.interval_days / 7)} tuần khám 1 lần`}
          </p>
        </div>
        <SaveBadge kind={store.kind} status={status} />
        <Button variant="outline" size="icon" onClick={() => setSettingsOpen(true)} aria-label="Cài đặt">
          <Settings />
        </Button>
      </header>

      {/* next appointment */}
      <Card className="overflow-hidden">
        <div className="bg-sky-600 p-4 text-white md:p-5">
          <div className="text-sm text-sky-100">Lần khám tiếp theo{next.source === 'override' ? ' (hẹn của phòng khám)' : ''}</div>
          {next.date ? (
            <>
              <div className="mt-1 text-2xl font-bold md:text-3xl">{formatDateLong(next.date)}</div>
              <div className="mt-1 text-sm font-medium">
                <Countdown days={daysBetween(today, next.date)} />
              </div>
            </>
          ) : (
            <div className="mt-1 text-lg font-semibold">Chưa có lịch — nhập ngày hẹn đầu tiên</div>
          )}
        </div>
        <CardContent className="grid grid-cols-2 gap-2 p-3 md:p-4">
          <Button variant="success" size="lg" onClick={() => setVisitDialog({ kind: 'visit', date: today })}>
            <Check /> Đã khám
          </Button>
          <Button variant="outline" size="lg" onClick={() => setApptOpen(true)}>
            <CalendarClock /> Đổi ngày hẹn
          </Button>
        </CardContent>
      </Card>

      {/* money */}
      <Card className="mt-3">
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Wallet className="size-4 text-emerald-600" /> Chi phí
          </CardTitle>
          <Button size="sm" variant="ghost" onClick={() => setVisitDialog({ kind: 'payment', date: today })}>
            <Plus /> Ghi đóng tiền
          </Button>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-2 text-center">
            <Money label="Tổng chi phí" value={m.total} empty="Chưa nhập" onEmpty={() => setSettingsOpen(true)} />
            <Money label="Đã đóng" value={m.paid} cls="text-emerald-600" />
            <Money label={m.remaining !== null && m.remaining < 0 ? 'Đóng dư' : 'Còn lại'} value={m.remaining === null ? null : Math.abs(m.remaining)} cls="text-red-600" empty="—" />
          </div>
          {m.percent !== null && (
            <div className="mt-3">
              <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${m.percent}%` }} />
              </div>
              <div className="mt-1.5 flex justify-between text-xs text-slate-500">
                <span>Đã đóng {m.percent}%</span>
                {m.visitsLeft ? (
                  <span>
                    Còn ~{m.visitsLeft} lần × {formatMoney(m.averagePerVisit)}
                    {finish ? ` · xong ~${formatDate(finish)}` : ''}
                  </span>
                ) : m.remaining !== null && m.remaining <= 0 ? (
                  <span className="font-semibold text-emerald-600">✓ Đã đóng đủ</span>
                ) : null}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <CalendarCard data={data} today={today} onPick={(date) => setVisitDialog({ kind: 'visit', date })} onOpenVisit={(v) => setVisitDialog({ visit: v, kind: v.kind })} />

      {/* upcoming */}
      {next.date && (
        <Card className="mt-3">
          <CardHeader>
            <CardTitle>Lịch hẹn dự kiến</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y text-sm">
              {upcoming(data, 4).map((d, i) => (
                <li key={d} className="flex items-center justify-between py-2">
                  <span className={cn(i === 0 && 'font-semibold')}>{formatDateLong(d)}</span>
                  <span className="text-xs text-slate-500">Lần {numbers.size + i + 1}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-slate-500">Tự tính {Math.round(data.settings.interval_days / 7)} tuần sau lần khám gần nhất. Phòng khám hẹn ngày khác thì bấm “Đổi ngày hẹn”.</p>
          </CardContent>
        </Card>
      )}

      {/* history */}
      <Card className="mt-3">
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>Lịch sử khám & đóng tiền</CardTitle>
          <Button size="sm" variant="ghost" onClick={() => setVisitDialog({ kind: 'visit' })}>
            <Plus /> Thêm lần cũ
          </Button>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <p className="py-4 text-center text-sm text-slate-500">Chưa có lần khám nào. Sau mỗi lần đi khám, bấm “Đã khám”.</p>
          ) : (
            <ul className="divide-y">
              {history.map((v) => (
                <li key={v.id}>
                  <button className="flex w-full items-center gap-3 py-2.5 text-left" onClick={() => setVisitDialog({ visit: v, kind: v.kind })}>
                    <div
                      className={cn(
                        'grid size-10 shrink-0 place-items-center rounded-xl text-xs font-bold',
                        v.kind === 'visit' ? 'bg-emerald-50 text-emerald-700' : 'bg-violet-50 text-violet-700',
                      )}
                    >
                      {v.kind === 'visit' ? `#${numbers.get(v.id)}` : '₫'}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium">
                        {v.kind === 'visit' ? `Lần khám ${numbers.get(v.id)}` : 'Đóng tiền'} · {formatDate(v.date)}
                      </div>
                      {v.note && <div className="truncate text-xs text-slate-500">{v.note}</div>}
                    </div>
                    <div className={cn('shrink-0 text-sm font-semibold tabular-nums', v.amount ? 'text-emerald-700' : 'text-slate-400')}>
                      {v.amount ? formatMoney(v.amount) : 'Không đóng'}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <VisitDialog
        state={visitDialog}
        lastAmount={[...sortVisits(data.visits)].reverse().find((v) => v.kind === 'visit' && v.amount)?.amount ?? null}
        number={(v) => numbers.get(v.id)}
        onClose={() => setVisitDialog(null)}
        onSave={(v) => {
          saveVisit(v);
          toast.success(v.kind === 'visit' ? `Đã ghi lần khám ${formatDate(v.date)}` : 'Đã ghi khoản đóng tiền');
          setVisitDialog(null);
        }}
        onDelete={(v) => {
          update((d) => ({ ...d, visits: d.visits.filter((x) => x.id !== v.id) }));
          toast.success('Đã xóa');
          setVisitDialog(null);
        }}
      />
      <AppointmentDialog
        open={apptOpen}
        current={next.date}
        hasOverride={next.source === 'override'}
        onClose={() => setApptOpen(false)}
        onSave={(date) => {
          update((d) => {
            if (d.visits.some((v) => v.kind === 'visit')) d.settings.next_override = date;
            else {
              d.settings.first_appointment = date;
              d.settings.next_override = null;
            }
            return d;
          });
          toast.success(date ? `Đã đặt lịch hẹn ${formatDate(date)}` : 'Đã quay về lịch tự động');
          setApptOpen(false);
        }}
      />
      <SettingsDialog
        open={settingsOpen}
        data={data}
        onClose={() => setSettingsOpen(false)}
        onSave={(s) => {
          update((d) => ({ ...d, settings: { ...d.settings, ...s } }));
          toast.success('Đã lưu cài đặt');
          setSettingsOpen(false);
        }}
        onRestore={(d) => update(() => d)}
      />
    </div>
  );
}

function Countdown({ days }: { days: number }) {
  if (days === 0) return <span className="rounded-full bg-white/20 px-2 py-0.5">Hôm nay</span>;
  if (days === 1) return <span className="rounded-full bg-white/20 px-2 py-0.5">Ngày mai</span>;
  if (days > 0) return <span className="rounded-full bg-white/20 px-2 py-0.5">Còn {days} ngày</span>;
  return <span className="rounded-full bg-red-500 px-2 py-0.5">Trễ {-days} ngày — đã khám thì bấm “Đã khám”</span>;
}

function Money({ label, value, cls, empty = '0đ', onEmpty }: { label: string; value: number | null; cls?: string; empty?: string; onEmpty?: () => void }) {
  return (
    <div className="rounded-xl bg-slate-50 p-2">
      <div className="text-[11px] font-medium text-slate-500">{label}</div>
      {value === null ? (
        <button className="mt-0.5 text-sm font-semibold text-sky-700 underline-offset-2 hover:underline disabled:no-underline" onClick={onEmpty} disabled={!onEmpty}>
          {empty}
        </button>
      ) : (
        <div className={cn('mt-0.5 text-sm font-bold tabular-nums md:text-base', cls)}>{formatMoney(value) || '0đ'}</div>
      )}
    </div>
  );
}

function SaveBadge({ kind, status }: { kind: Store['kind']; status: SaveStatus }) {
  if (kind === 'local') return <Badge className="hidden border-slate-200 bg-white text-slate-500 sm:inline-flex">Lưu trên máy</Badge>;
  return (
    <span className="flex items-center gap-1.5 text-xs text-slate-500" title="Lưu cloud trong tài khoản Claude">
      <span className={cn('size-2 rounded-full', status === 'saved' ? 'bg-emerald-500' : status === 'saving' ? 'bg-amber-400' : 'bg-red-500')} />
      <span className="hidden sm:inline">{status === 'saved' ? 'Đã lưu' : status === 'saving' ? 'Đang lưu…' : 'Lỗi lưu'}</span>
    </span>
  );
}

function CalendarCard({ data, today, onPick, onOpenVisit }: { data: DentalData; today: ISODate; onPick: (d: ISODate) => void; onOpenVisit: (v: Visit) => void }) {
  const [month, setMonth] = useState<MonthRef>(monthOf(today));
  const byDate = useMemo(() => {
    const map = new Map<string, Visit[]>();
    for (const v of data.visits) map.set(v.date, [...(map.get(v.date) ?? []), v]);
    return map;
  }, [data.visits]);
  const planned = useMemo(() => new Set(upcoming(data, 26)), [data]);
  const next = nextAppointment(data).date;
  return (
    <Card className="mt-3">
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle>Lịch</CardTitle>
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Tháng trước">
            <ChevronLeft />
          </Button>
          <span className="min-w-[7.5rem] text-center text-sm font-semibold">{formatMonth(month)}</span>
          <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Tháng sau">
            <ChevronRight />
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-7 gap-1 pb-1 text-center text-[11px] font-medium text-slate-500">
          {[1, 2, 3, 4, 5, 6, 0].map((d) => (
            <div key={d}>{WEEKDAY_SHORT_VI[d]}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {monthGrid(month, 1)
            .flat()
            .map((date, i) => {
              if (!date) return <div key={i} />;
              const items = byDate.get(date) ?? [];
              const visit = items.find((v) => v.kind === 'visit');
              const paidOnly = !visit && items.length > 0;
              const isPlanned = !items.length && planned.has(date);
              return (
                <button
                  key={date}
                  data-date={date}
                  onClick={() => (items[0] ? onOpenVisit(visit ?? items[0]) : onPick(date))}
                  className={cn(
                    'relative flex aspect-square items-center justify-center rounded-lg border text-sm transition active:scale-95',
                    visit ? 'border-emerald-600 bg-emerald-500 font-bold text-white' : paidOnly ? 'border-violet-300 bg-violet-100 text-violet-800' : 'border-slate-100 bg-white',
                    isPlanned && (date === next ? 'border-2 border-sky-500 bg-sky-50 font-bold text-sky-700' : 'border-dashed border-sky-300 text-sky-700'),
                    date === today && 'ring-2 ring-slate-900 ring-offset-1',
                  )}
                  aria-label={formatDate(date)}
                >
                  {Number(date.slice(8))}
                  {items.some((v) => v.amount) && <span className={cn('absolute bottom-0.5 text-[8px] leading-none', visit ? 'text-emerald-100' : 'text-violet-500')}>₫</span>}
                </button>
              );
            })}
        </div>
        <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600">
          <Legend cls="bg-emerald-500" label="Đã khám" />
          <Legend cls="border-2 border-sky-500 bg-sky-50" label="Hẹn tiếp theo" />
          <Legend cls="border border-dashed border-sky-300" label="Dự kiến" />
          <Legend cls="bg-violet-200" label="Đóng tiền" />
        </div>
      </CardContent>
    </Card>
  );
}

function Legend({ cls, label }: { cls: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn('size-3 rounded-sm', cls)} />
      {label}
    </span>
  );
}

function MoneyInput({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <Input id={id} inputMode="numeric" placeholder="VD: 1500000" value={value} onChange={(e) => onChange(e.target.value.replace(/[^\d]/g, ''))} />
      {toNumber(value) && <p className="mt-1 text-right text-xs text-slate-500">{formatMoney(toNumber(value))}</p>}
    </div>
  );
}

function VisitDialog({
  state,
  lastAmount,
  number,
  onClose,
  onSave,
  onDelete,
}: {
  state: { visit?: Visit; kind: Visit['kind']; date?: ISODate } | null;
  lastAmount: number | null;
  number: (v: Visit) => number | undefined;
  onClose: () => void;
  onSave: (v: Visit) => void;
  onDelete: (v: Visit) => void;
}) {
  const [kind, setKind] = useState<Visit['kind']>('visit');
  const [date, setDate] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const confirm = useConfirm();
  useEffect(() => {
    if (!state) return;
    setKind(state.visit?.kind ?? state.kind);
    setDate(state.visit?.date ?? state.date ?? '');
    setAmount(String(state.visit ? (state.visit.amount ?? '') : state.kind === 'visit' ? (lastAmount ?? '') : ''));
    setNote(state.visit?.note ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  const editing = state?.visit;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!date) return toast.error('Chọn ngày.');
    if (kind === 'payment' && !toNumber(amount)) return toast.error('Nhập số tiền đã đóng.');
    const now = new Date().toISOString();
    onSave({
      id: editing?.id ?? uid(),
      kind,
      date,
      amount: toNumber(amount),
      note: note.trim() || null,
      created_at: editing?.created_at ?? now,
      updated_at: now,
    });
  };

  return (
    <Dialog open={!!state} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? (editing.kind === 'visit' ? `Lần khám ${number(editing) ?? ''}` : 'Khoản đóng tiền') : kind === 'visit' ? 'Ghi lần khám' : 'Ghi đóng tiền'}</DialogTitle>
          <DialogDescription>{kind === 'visit' ? 'Ngày đi khám và số tiền đóng hôm đó (nếu có).' : 'Đóng tiền mà không đi khám (VD: chuyển khoản).'}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <form onSubmit={submit} className="space-y-4">
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
              {(['visit', 'payment'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setKind(k)}
                  className={cn('rounded-md py-1.5 text-sm font-medium text-slate-600', kind === k && 'bg-white text-slate-900 shadow-sm')}
                >
                  {k === 'visit' ? 'Đi khám' : 'Chỉ đóng tiền'}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Ngày" htmlFor="v-date">
                <Input id="v-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </Field>
              <Field label={kind === 'visit' ? 'Số tiền đóng' : 'Số tiền *'} htmlFor="v-amount">
                <MoneyInput id="v-amount" value={amount} onChange={setAmount} />
              </Field>
            </div>
            <Field label="Ghi chú" htmlFor="v-note">
              <Textarea id="v-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="VD: thay dây cung, siết niềng…" />
            </Field>
            <Button type="submit" variant="success" className="w-full" size="lg">
              <Check /> Lưu
            </Button>
            {editing && (
              <Button
                type="button"
                variant="outline"
                className="w-full text-red-600"
                onClick={async () => {
                  if (await confirm({ title: 'Xóa mục này?', description: `${formatDate(editing.date)} · ${formatMoney(editing.amount) || 'không đóng tiền'}`, confirmText: 'Xóa', destructive: true }))
                    onDelete(editing);
                }}
              >
                <Trash2 /> Xóa
              </Button>
            )}
          </form>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

function AppointmentDialog({
  open,
  current,
  hasOverride,
  onClose,
  onSave,
}: {
  open: boolean;
  current: ISODate | null;
  hasOverride: boolean;
  onClose: () => void;
  onSave: (d: ISODate | null) => void;
}) {
  const [date, setDate] = useState('');
  useEffect(() => {
    if (open) setDate(current ?? '');
  }, [open, current]);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Đổi ngày hẹn</DialogTitle>
          <DialogDescription>Ngày phòng khám hẹn cho lần tới. Sau khi khám, lịch lại tự tính 3 tuần.</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          <Field label="Ngày hẹn" htmlFor="appt">
            <Input id="appt" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Button className="w-full" size="lg" onClick={() => (date ? onSave(date) : toast.error('Chọn ngày.'))}>
            Lưu ngày hẹn
          </Button>
          {hasOverride && (
            <Button variant="outline" className="w-full" onClick={() => onSave(null)}>
              Bỏ hẹn riêng, dùng lịch tự động
            </Button>
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

function SettingsDialog({
  open,
  data,
  onClose,
  onSave,
  onRestore,
}: {
  open: boolean;
  data: DentalData;
  onClose: () => void;
  onSave: (s: Partial<DentalSettings>) => void;
  onRestore: (d: DentalData) => void;
}) {
  const [treatment, setTreatment] = useState('');
  const [clinic, setClinic] = useState('');
  const [total, setTotal] = useState('');
  const [weeks, setWeeks] = useState('3');
  const [first, setFirst] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const confirm = useConfirm();
  const hasVisits = data.visits.some((v) => v.kind === 'visit');

  useEffect(() => {
    if (!open) return;
    setTreatment(data.settings.treatment);
    setClinic(data.settings.clinic);
    setTotal(String(data.settings.total_cost ?? ''));
    setWeeks(String(Math.max(1, Math.round(data.settings.interval_days / 7))));
    setFirst(data.settings.first_appointment ?? '');
  }, [open, data.settings]);

  const stamp = todayISO();
  const exportCsv = async () => {
    const rows = [['Loại', 'Ngày', 'Số tiền (VND)', 'Ghi chú']].concat(
      sortVisits(data.visits).map((v) => [v.kind === 'visit' ? 'Khám' : 'Đóng tiền', formatDate(v.date), String(v.amount ?? ''), v.note ?? '']),
    );
    const csv = '﻿' + rows.map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\r\n');
    await downloadFile(`nha-khoa-${stamp}.csv`, csv, 'text/csv;charset=utf-8').catch((e) => toast.error(errorMessage(e)));
  };
  const backup = () =>
    downloadFile(`nha-khoa-backup-${stamp}.json`, JSON.stringify({ app: 'dental-tracker', ...data }, null, 2), 'application/json').catch((e) =>
      toast.error(errorMessage(e)),
    );
  const restore = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text());
      if (parsed.app !== 'dental-tracker') throw new Error('File không phải bản sao lưu của app nha khoa.');
      const d = normalize(parsed);
      if (await confirm({ title: 'Khôi phục dữ liệu?', description: `Thay toàn bộ dữ liệu hiện tại bằng bản sao lưu (${d.visits.length} mục).`, confirmText: 'Khôi phục', destructive: true })) {
        onRestore(d);
        toast.success('Đã khôi phục');
        onClose();
      }
    } catch (e) {
      toast.error(e instanceof SyntaxError ? 'File không đúng định dạng.' : errorMessage(e));
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cài đặt</DialogTitle>
          <DialogDescription>Thông tin điều trị để app tính lịch hẹn và số tiền còn lại.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const w = Math.min(52, Math.max(1, Math.floor(Number(weeks) || 3)));
              onSave({ treatment: treatment.trim(), clinic: clinic.trim(), total_cost: toNumber(total), interval_days: w * 7, first_appointment: first || null });
            }}
          >
            <div className="grid grid-cols-2 gap-3">
              <Field label="Điều trị" htmlFor="s-treat">
                <Input id="s-treat" value={treatment} onChange={(e) => setTreatment(e.target.value)} placeholder="VD: Niềng răng" />
              </Field>
              <Field label="Phòng khám" htmlFor="s-clinic">
                <Input id="s-clinic" value={clinic} onChange={(e) => setClinic(e.target.value)} />
              </Field>
            </div>
            <Field label="Tổng chi phí điều trị" htmlFor="s-total" hint="Để tính số tiền còn lại">
              <MoneyInput id="s-total" value={total} onChange={setTotal} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Khám mỗi (tuần)" htmlFor="s-weeks">
                <Input id="s-weeks" type="number" inputMode="numeric" min={1} max={52} value={weeks} onChange={(e) => setWeeks(e.target.value)} />
              </Field>
              {!hasVisits && (
                <Field label="Ngày hẹn đầu tiên" htmlFor="s-first">
                  <Input id="s-first" type="date" value={first} onChange={(e) => setFirst(e.target.value)} />
                </Field>
              )}
            </div>
            <Button type="submit" className="w-full" size="lg">
              Lưu
            </Button>
          </form>
          <div className="mt-6 border-t pt-4">
            <div className="mb-2 text-sm font-semibold">Dữ liệu</div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={exportCsv} disabled={!data.visits.length}>
                <Download /> Xuất CSV
              </Button>
              <Button variant="outline" size="sm" onClick={backup}>
                <Download /> Tải bản sao lưu
              </Button>
              <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
                <Upload /> Khôi phục
              </Button>
              <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => e.target.files?.[0] && restore(e.target.files[0])} />
            </div>
          </div>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
