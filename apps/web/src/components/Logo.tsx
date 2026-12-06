import { Link } from 'react-router-dom';

/** The Psalter mark: an open songbook with music rising from it. */
export function BookMark({ size = 32, color = '#D7B56F', className = '' }: { size?: number; color?: string; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="60 50 136 136" aria-hidden="true" className={className}>
      <g fill={color}>
        <path d="M64 123c21-7 41-6 59 3v57c-18-9-38-10-59-3z" />
        <path d="M133 126c18-9 38-10 59-3v57c-21-7-41-6-59 3z" />
        <rect x="100" y="83" width="8" height="33" rx="4" />
        <rect x="124" y="57" width="8" height="59" rx="4" />
        <rect x="148" y="73" width="8" height="43" rx="4" />
      </g>
    </svg>
  );
}

/** App icon: gold mark on deep navy, rounded. */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden="true">
      <rect width="512" height="512" rx="112" fill="#14233D" />
      <g transform="translate(-38 -20) scale(2.3)" fill="#D7B56F">
        <path d="M64 123c21-7 41-6 59 3v57c-18-9-38-10-59-3z" />
        <path d="M133 126c18-9 38-10 59-3v57c-21-7-41-6-59 3z" />
        <rect x="100" y="83" width="8" height="33" rx="4" />
        <rect x="124" y="57" width="8" height="59" rx="4" />
        <rect x="148" y="73" width="8" height="43" rx="4" />
      </g>
    </svg>
  );
}

/** Wordmark: icon + PSALTER + tagline. */
export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-3" aria-label="Psalter home">
      <LogoMark size={38} />
      <div className="leading-tight">
        <div className="font-serif text-[1.35rem] tracking-[0.18em]" style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}>PSALTER</div>
        <div className="text-[0.65625rem] text-muted">Songs of worship, for the whole church.</div>
      </div>
    </Link>
  );
}
