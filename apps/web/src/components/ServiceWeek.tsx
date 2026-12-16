import { Plus, Trash2 } from 'lucide-react';
import { DAY_NAMES, WEEK, nextService, weekServices, type ServiceSchedule, type ServiceSlot } from '../lib/church';

/**
 * The church's week of services, Monday to Sunday. Each day can have several (morning prayer, Sunday school,
 * morning and night service…). The welcome loop's countdown counts to the next one, by today's date and the clock.
 */
export function ServiceWeek({ value, onChange }: { value: ServiceSchedule; onChange: (services: ServiceSlot[]) => void }) {
  const list = weekServices(value);
  const set = (next: ServiceSlot[]) => onChange([...next].sort((a, b) => WEEK.indexOf(a.day as never) - WEEK.indexOf(b.day as never) || a.time.localeCompare(b.time)));
  const patch = (i: number, p: Partial<ServiceSlot>) => set(list.map((s, j) => (j === i ? { ...s, ...p } : s)));
  const next = nextService(value);
  const today = new Date().getDay();
  return (
    <div className="space-y-2">
      {WEEK.map((day) => {
        const rows = list.map((s, i) => ({ s, i })).filter((r) => r.s.day === day);
        return (
          <div key={day} className={`rounded-lg border px-3 py-2 ${day === today ? 'border-accent/60' : 'border-line/60'}`} role="group" aria-label={DAY_NAMES[day]}>
            <div className="flex items-center gap-2">
              <div className="font-medium w-28">{DAY_NAMES[day]}{day === today && <span className="ml-1.5 text-xs text-accent">today</span>}</div>
              {!rows.length && <div className="text-sm text-muted flex-1">No service</div>}
              <div className="flex-1" />
              <button type="button" className="btn-ghost h-8 px-2 text-sm" onClick={() => set([...list, { day, time: rows.at(-1)?.s.time ?? '09:00' }])} aria-label={`Add a service on ${DAY_NAMES[day]}`}>
                <Plus size={15} /> Add
              </button>
            </div>
            {rows.map(({ s, i }) => (
              <div key={i} className="flex flex-wrap items-center gap-2 mt-1.5">
                <input type="time" className="input h-9 w-[130px]" value={s.time} aria-label={`${DAY_NAMES[day]} start time`} onChange={(e) => e.target.value && patch(i, { time: e.target.value })} />
                <input className="input h-9 flex-1 min-w-[160px]" value={s.name ?? ''} placeholder="Name (e.g. Sunday Morning Service)" aria-label={`${DAY_NAMES[day]} service name`} onChange={(e) => patch(i, { name: e.target.value || undefined })} />
                <button type="button" className="btn-ghost h-9 w-9 grid place-items-center" aria-label={`Remove the ${DAY_NAMES[day]} ${s.time} service`} onClick={() => set(list.filter((_, j) => j !== i))}>
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        );
      })}
      <div className="text-xs text-muted">
        {next
          ? <>Next: <b>{next.name ?? 'Service'}</b>, {DAY_NAMES[next.at.getDay()]} {next.at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. The welcome loop shows “{next.name ?? 'Service'} starts in 04:32” before it.</>
          : 'Add your services. The welcome loop counts down to the next one.'}
      </div>
    </div>
  );
}
