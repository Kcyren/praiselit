import { Link } from 'react-router-dom';

export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden="true">
      <rect width="512" height="512" rx="112" fill="#0E1726" />
      <circle cx="256" cy="256" r="170" fill="none" stroke="#E0B15A" strokeOpacity=".3" strokeWidth="10" />
      <rect x="232" y="110" width="48" height="292" rx="12" fill="#E0B15A" />
      <rect x="160" y="180" width="192" height="48" rx="12" fill="#E0B15A" />
    </svg>
  );
}

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-3" aria-label="Psalter home">
      <LogoMark size={36} />
      <div className="leading-tight">
        <div className="font-serif text-xl font-semibold tracking-wide">Psalter</div>
        <div className="text-[11px] text-muted tracking-wider uppercase">Songs of worship</div>
      </div>
    </Link>
  );
}
