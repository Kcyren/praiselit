import type { CSSProperties } from 'react';
import { textOn, type Announcement, type ChurchProfile } from '../lib/church';

/**
 * One 16:9 announcement or welcome slide. Sizes use container units, so the same slide
 * looks right as a small preview, on a phone, or full-screen on a projector.
 */
export function AnnouncementSlide({
  item,
  church,
  countdown,
  countdownLabel = 'Service starts in',
  className = '',
  fill = false,
}: {
  /** null = the church welcome slide. */
  item: Announcement | null;
  church: ChurchProfile;
  /** "Service starts in 04:32" bar, if set. */
  countdown?: string | null;
  /** The words before the countdown ("Sunday Service starts in"). */
  countdownLabel?: string;
  className?: string;
  /** Full screen: cover the whole parent (any shape) instead of a 16:9 box. */
  fill?: boolean;
}) {
  // 1% of the slide's width; full screen, of the widest 16:9 slide that fits.
  const u = (n: number) => (fill ? `min(${n}cqw, ${+(n * 16 / 9).toFixed(3)}cqh)` : `${n}cqw`);
  const brand = church.color || '#14233D';
  const ink = textOn(brand);
  const box: CSSProperties = { containerType: fill ? 'size' : 'inline-size', background: `radial-gradient(120% 90% at 20% 10%, ${brand}, color-mix(in srgb, ${brand} 55%, black))`, color: ink };
  const cover = item?.image && item.layout === 'cover';

  return (
    <div className={`relative ${fill ? 'h-full' : 'aspect-video'} w-full overflow-hidden select-none ${className}`} style={box}>
      {cover && (
        <>
          <img src={item!.image} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0" style={{ background: 'linear-gradient(to top, rgba(0,0,0,.78), rgba(0,0,0,.15) 60%, transparent)' }} />
        </>
      )}

      {item === null ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center" style={{ padding: u(6), gap: u(1.6) }}>
          {church.logo && <img src={church.logo} alt="" style={{ maxHeight: u(22), maxWidth: u(40) }} className="object-contain drop-shadow-lg" />}
          <div className="font-serif font-semibold leading-tight" style={{ fontSize: u(6) }}>{church.name || 'Welcome'}</div>
          {church.tagline && <div style={{ fontSize: u(2.4), opacity: 0.85 }}>{church.tagline}</div>}
          {church.welcome && <div style={{ fontSize: u(2.8), opacity: 0.95, maxWidth: u(75) }}>{church.welcome}</div>}
        </div>
      ) : (
        <div
          className={`absolute inset-0 flex ${cover ? 'items-end' : 'items-center'} ${item.image && !cover ? 'flex-row' : ''}`}
          style={{ padding: u(6), gap: u(4), color: cover ? '#fff' : ink }}
        >
          {item.image && !cover && (
            <img src={item.image} alt="" className="object-cover shadow-2xl" style={{ borderRadius: u(1.2), width: u(42), height: u(42), maxHeight: u(44) }} />
          )}
          <div className="min-w-0 flex-1" style={{ textAlign: item.image ? 'left' : 'center' }}>
            <div className="font-serif font-semibold leading-tight" style={{ fontSize: item.body ? u(5.2) : u(6.4) }}>{item.title}</div>
            {item.body && (
              <div className="whitespace-pre-line" style={{ fontSize: u(2.6), marginTop: u(1.6), opacity: 0.95, lineHeight: 1.35 }}>{item.body}</div>
            )}
          </div>
        </div>
      )}

      {church.logo && item !== null && (
        <img src={church.logo} alt="" className="absolute object-contain opacity-90" style={{ top: u(2.4), right: u(2.4), height: u(6), maxWidth: u(18) }} />
      )}
      {countdown && <CountdownBadge text={countdown} label={countdownLabel} fill={fill} />}
    </div>
  );
}

/**
 * The countdown on a welcome slide: a small solid black box at the top centre, above the slide's own words.
 * The time is size 56 on the slide editor's scale (a slide is 960 points wide). Its parent must set
 * containerType: 'size' when `fill`, otherwise 'inline-size'.
 */
export function CountdownBadge({ text, label, fill = false }: { text: string; label: string; fill?: boolean }) {
  const u = (n: number) => (fill ? `min(${n}cqw, ${+(n * 16 / 9).toFixed(3)}cqh)` : `${n}cqw`);
  const pt = (n: number) => u(+(n / 9.6).toFixed(3));
  return (
    <div className="absolute inset-x-0 flex justify-center pointer-events-none" style={{ top: u(0.3) }} data-countdown>
      <div className="flex flex-col items-center text-center" style={{ background: '#000', color: '#fff', borderRadius: u(1), padding: `${u(0.6)} ${u(2)} ${u(0.3)}` }}>
        <div className="font-semibold uppercase leading-none whitespace-nowrap" style={{ fontSize: pt(17), letterSpacing: '0.08em' }}>{label}</div>
        <div className="font-mono font-bold leading-none tabular-nums whitespace-nowrap" style={{ fontSize: pt(56), marginTop: u(0.2) }}>{text}</div>
      </div>
    </div>
  );
}
