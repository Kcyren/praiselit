import { useEffect, useState } from 'react';
import { nextService, type ChurchProfile, type ServiceSchedule } from '../lib/church';
import { isDesigned, type LoopSlide } from '../lib/welcomeDeck';
import { SlideView } from './SlideView';
import { AnnouncementSlide } from './AnnouncementSlide';

export const fmtCountdown = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
};

/** "Sunday Service starts in 04:32": the lineup's own time while it is still ahead, otherwise the next service in the
 *  church's week (worked out from today's date and the clock). Updated every second; nothing when over 6 hours away. */
function Countdown({ to, schedule, render }: { to: Date | null; schedule?: ServiceSchedule | null; render: (text: string | null, label: string) => React.ReactNode }) {
  const [now, setNow] = useState(() => Date.now());
  const on = !!to || !!schedule;
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [on]);
  const next = to && to.getTime() > now ? { at: to, name: undefined } : schedule ? nextService(schedule, new Date(now)) : null;
  const left = next ? next.at.getTime() - now : -1;
  const label = next?.name ? `${next.name} starts in` : 'Service starts in';
  return <>{render(left > 0 && left < 6 * 3600_000 ? fmtCountdown(left) : null, label)}</>;
}

/**
 * The welcome loop: welcome slide + announcements, changing every few seconds, with a
 * "Service starts in…" countdown. Shown on the projector before the service.
 * Only the small countdown re-renders every second (not the pictures).
 */
export function WelcomeLoop({
  slides, church, seconds, countdownTo, schedule, index: controlled, className = '', fill = false,
}: {
  /** null = the church welcome slide; or slides designed in the slide editor. */
  slides: LoopSlide[];
  church: ChurchProfile;
  seconds: number;
  countdownTo?: Date | null;
  /** The church's week of services: the countdown counts to the next one (when the lineup has no time ahead). */
  schedule?: ServiceSchedule | null;
  /** Show this slide instead of changing by itself. */
  index?: number;
  className?: string;
  /** Full screen: cover the whole parent instead of a 16:9 box. */
  fill?: boolean;
}) {
  const [i, setI] = useState(0);
  const n = slides.length;
  useEffect(() => {
    if (controlled !== undefined || n < 2) return;
    const t = setTimeout(() => setI((x) => (x + 1) % n), Math.max(3, seconds) * 1000);
    return () => clearTimeout(t);
  }, [i, n, seconds, controlled]);
  const at = controlled !== undefined ? ((controlled % Math.max(1, n)) + n) % Math.max(1, n) : Math.min(i, Math.max(0, n - 1));
  const cur = n ? slides[at] ?? null : null;
  return (
    <div className={`${fill ? 'h-full w-full' : ''} ${className}`}>
      <Countdown
        to={countdownTo ?? null}
        schedule={schedule}
        render={(text, label) => (
          <div key={`${at}`} className={fill ? 'h-full w-full' : undefined} style={{ animation: 'ps-fade-in 700ms ease-out' }}>
            {isDesigned(cur) ? (
              <div className={`relative ${fill ? 'h-full w-full' : ''}`}>
                <SlideView slide={cur.deck} style={cur.style} animate fill={fill} />
                {text && (
                  <div className="absolute inset-x-0 bottom-0 text-center font-semibold" style={{ fontSize: 'clamp(12px, 2.2vmin, 28px)', padding: '0.6vmin', background: 'rgba(0,0,0,.45)', color: '#fff' }}>
                    {label} <span className="font-mono">{text}</span>
                  </div>
                )}
              </div>
            ) : (
              <AnnouncementSlide item={cur} church={church} countdown={text} countdownLabel={label} fill={fill} />
            )}
          </div>
        )}
      />
    </div>
  );
}

/**
 * Auto-start: until `startAt`, `looping` is true (show the welcome loop); at that moment it turns
 * false by itself (show the first slide). `stop()` ends the loop early (the leader took over).
 */
export function useAutoStart(startAt: Date | null, enabled: boolean, initiallyLooping: boolean) {
  const [looping, setLooping] = useState(initiallyLooping);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  useEffect(() => {
    if (!looping || !enabled || !startAt) return;
    const ms = startAt.getTime() - Date.now();
    // Started by hand after the service time: it plays until it is stopped.
    if (ms <= 0) return;
    const t = setTimeout(() => {
      setLooping(false);
      setStartedAt(Date.now());
    }, Math.min(ms, 2 ** 31 - 1));
    return () => clearTimeout(t);
  }, [looping, enabled, startAt]);
  return { looping, setLooping, startedAt };
}
