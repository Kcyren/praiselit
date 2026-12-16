/**
 * Icons for slides (Insert → Icons): church and sermon icons drawn for Psalter, plus the Lucide set (loaded only when the
 * picker opens). Each is one SVG path in a 24 × 24 box, drawn as lines, so its colour can be changed like a shape's.
 */

export interface IconDef {
  /** Shown in the picker and saved with the shape. */
  name: string;
  d: string;
  cat: string;
}

const circle = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;

/** Drawn for Psalter: prayer, worship, the cross, communion, the Bible, the church year, and the service itself. */
export const FAITH_ICONS: IconDef[] = ([
  ['Praying hands', 'M12 3c-1.2 0-1.9 1-1.9 2.4L9.6 11l-3.2 3.6a1.4 1.4 0 0 0 0 1.9L8.8 19M12 3c1.2 0 1.9 1 1.9 2.4l.5 5.6 3.2 3.6a1.4 1.4 0 0 1 0 1.9L15.2 19M12 3v13M8.8 19l3.2-3 3.2 3M3.8 18.2l3 3M20.2 18.2l-3 3M9.6 11.5l1.2 1.7M14.4 11.5l-1.2 1.7'],
  ['Kneeling in prayer', `${circle(12, 4.2, 2)}M11.6 6.6l-1.1 7 3.3 6.4M13.8 20H6.5M11.3 8.6l3.4 2 .4-3.2`],
  ['Raised hands', `${circle(12, 5, 2)}M12 7.5V15M12 15l-2.6 6M12 15l2.6 6M12 9.5L7 3.5M12 9.5l5-6`],
  ['Open hands', 'M3 10v3.5A6.5 6.5 0 0 0 9.5 20h5a6.5 6.5 0 0 0 6.5-6.5V10M3 10c3.2 0 6 1.8 9 4.2 3-2.4 5.8-4.2 9-4.2M12 14.2V20'],
  ['Hands holding heart', 'M12 11.5C9.5 9.6 8 8.3 8 6.6A2 2 0 0 1 12 5.8a2 2 0 0 1 4 .8c0 1.7-1.5 3-4 4.9zM3 12l3.5 5.5c.8 1.2 2 2 3.5 2h4c1.5 0 2.7-.8 3.5-2L21 12M3 12l4 2M21 12l-4 2'],
  ['Cross', 'M12 2v20M7 7.5h10'],
  ['Celtic cross', `M12 2v20M6.5 8h11${circle(12, 8, 3.5)}`],
  ['Three crosses', 'M12 3v13M9 6.5h6M5 8v9M3 10.5h4M19 8v9M17 10.5h4M2 21c4-3.5 16-3.5 20 0'],
  ['Cross on hill', 'M2 21l7-9 3.5 4 3-3L22 21zM12 2.5v7M9.5 5h5'],
  ['Empty tomb', `M3 20h18M4.5 20v-6a7 7 0 0 1 14 0v6M9 20v-4a2.5 2.5 0 0 1 5 0v4${circle(19.5, 16.5, 3)}`],
  ['Crown of thorns', 'M3 12a9 4 0 1 0 18 0a9 4 0 1 0-18 0M5 10.2 4 7M9 8.7l-.5-3M15 8.7l.5-3M19 10.2 20 7M7 15.5 6 18.5M12 16v3M17 15.5l1 3'],
  ['Dove', 'M3 13c3 0 5.5-1.2 7.5-3.5L13 4c.8 2.5.6 4.8-.6 6.8 2-1 4.4-1.2 6.6-.3l2-1-1.5 2.6c-1.2 3.2-4.3 5.4-8.5 5.4L8 21v-3.6c-2.4-.3-4.3-1.9-5-4.4zM16.5 11h.01'],
  ['Fish', 'M21 12c-3.2-5-10-6.5-16 3.5M21 12c-3.2 5-10 6.5-16-3.5'],
  ['Communion cup', 'M7 3h10v3.5a5 5 0 0 1-10 0zM12 11.5V18M8 21h8M10 18h4M12 5v3M10.6 6.2h2.8'],
  ['Bread', 'M4 12c0-3.6 3.6-6.2 8-6.2s8 2.6 8 6.2c0 1.1-.9 2-2 2v5H6v-5c-1.1 0-2-.9-2-2zM9 9.2l1 2M13 8.6l1 2'],
  ['Bread and cup', 'M2.5 15c0-2.2 2-3.8 4.6-3.8s4.6 1.6 4.6 3.8c0 .7-.5 1.2-1.2 1.2V20H3.7v-3.8c-.7 0-1.2-.5-1.2-1.2zM14 3h7v3a3.5 3.5 0 0 1-7 0zM17.5 9.5V17M15 20h5M16 17h3'],
  ['Wine and wheat', 'M14 3h7v2.5a3.5 3.5 0 0 1-7 0zM17.5 9v8M15 20h5M7 21V9M7 9c-1.6-1-1.6-3 0-4.5C8.6 6 8.6 8 7 9zM7 13c-1.8.2-3-.8-3.3-2.6 1.8-.2 3 .8 3.3 2.6zM7 13c1.8.2 3-.8 3.3-2.6-1.8-.2-3 .8-3.3 2.6zM7 17c-1.8.2-3-.8-3.3-2.6 1.8-.2 3 .8 3.3 2.6zM7 17c1.8.2 3-.8 3.3-2.6-1.8-.2-3 .8-3.3 2.6z'],
  ['Bible', 'M5 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5zM5 3v18M12 7v7M9.5 9.5h5M8 17h7'],
  ['Open Bible', 'M2 5c3-1 6-1 10 1 4-2 7-2 10-1v14c-3-1-6-1-10 1-4-2-7-2-10-1zM12 6v14M7 8v5M5.5 9.5h3M15 9h4M15 12h4'],
  ['Scroll of Scripture', 'M6 4h12a2 2 0 0 1 0 4h-1v10a2 2 0 0 1-2 2H5a2 2 0 0 1 0-4h1zM6 4a2 2 0 0 0 0 4h1M9 11h5M9 14h5'],
  ['Ten Commandments', 'M4 20V8a4 4 0 0 1 8 0v12zM12 20V8a4 4 0 0 1 8 0v12zM6.5 10.5h3M6.5 13.5h3M14.5 10.5h3M14.5 13.5h3M3 20h18'],
  ['Preaching', `${circle(12, 5, 2)}M5 12h14M6 12l1.8 9h8.4L18 12M8.5 12l1-3.5h5l1 3.5M10 16h4`],
  ['Pastor with Bible', `${circle(12, 4.5, 2)}M8 21v-7a4 4 0 0 1 8 0v7M10.5 11.5h3v4h-3zM12 11.5v4`],
  ['Pulpit with cross', 'M5 9h14M6 9l2 12h8l2-12M12 12v5M10 14h4M8 9V7h8v2'],
  ['Church', 'M12 2v4M10 4h4M6 21V11l6-5 6 5v10M3 21h18M10 21v-4a2 2 0 0 1 4 0v4'],
  ['Chapel bell', 'M6 17V11a6 6 0 0 1 12 0v6l2 2H4zM10 21a2 2 0 0 0 4 0M12 3v2'],
  ['Candle', 'M9 10h6v11H9zM12 10V7.5M12 7.5c-1.3-1-1.3-2.8 0-4.5 1.3 1.7 1.3 3.5 0 4.5z'],
  ['Oil lamp', 'M2.5 13.5h12.5a5.5 3 0 0 0 5.5-3l-2.5 1H8a5 3 0 0 0-5.5 2zM8 16.5h6M11 13.5v3M5.5 11c-1-1-1-2.6 0-4.2 1 1.6 1 3.2 0 4.2z'],
  ['Burning bush', 'M12 3c1 3 4 4 4 8a4 4 0 0 1-8 0c0-1.6.8-2.6 1.5-3.6.4 1.4 1.2 1.8 1.8 2.1C11.8 7.6 12 5.4 12 3zM4 21c1-3 3-4 4-4M20 21c-1-3-3-4-4-4M12 21v-6M8 21h8'],
  ['Star of Bethlehem', 'M12 2l1.5 6.5L20 10l-6.5 1.5L12 22l-1.5-10.5L4 10l6.5-1.5z'],
  ['Manger', 'M3 9h18M5 9l2 8h10l2-8M6 21l2-4M18 21l-2-4M8 9c1-2.5 7-2.5 8 0'],
  ['Shepherd staff', 'M10 21V8a4.5 4.5 0 1 1 9 0'],
  ['Lamb', `M6.5 10a3 3 0 0 1 4.8-2.2 3 3 0 0 1 4.9 1A3 3 0 0 1 17 15H7.5a2.7 2.7 0 0 1-1-5zM8.5 15v4.5M15 15v4.5M17 9.5l2.6-1.3 1.4 1.6-1 2.4`],
  ['Olive branch', 'M4 20C9 15 14 10 20 4M8 16c-2 0-3.5-1-4-3 2 0 3.5 1 4 3zM11 13c0-2 1-3.5 3-4 0 2-1 3.5-3 4zM13 11c-2 0-3.5-1-4-3 2 0 3.5 1 4 3zM16 8c0-2 1-3.5 3-4 0 2-1 3.5-3 4z'],
  ['Baptism', 'M12 3c-2.5 3-4 5-4 7a4 4 0 0 0 8 0c0-2-1.5-4-4-7zM3 18c1.5 1 3 1 4.5 0s3-1 4.5 0 3 1 4.5 0 3-1 4.5 0M3 21.5c1.5 1 3 1 4.5 0s3-1 4.5 0 3 1 4.5 0 3-1 4.5 0'],
  ['Heart with cross', 'M12 21C5 16 3 12 3 9a4.5 4.5 0 0 1 9-1 4.5 4.5 0 0 1 9 1c0 3-2 7-9 12zM12 8.5V16M9.5 11h5'],
  ['Missions (globe and cross)', `${circle(12, 15, 7)}M5 15h14M12 8c-2.2 2-2.2 12 0 14M12 8c2.2 2 2.2 12 0 14M12 2v4M10.5 3.5h3`],
  ['Noah\'s ark', 'M2 15h20l-3 5H5zM6 15v-4h12v4M9 11V8h6v3M3 8a9 9 0 0 1 18 0'],
  ['Wedding rings', `${circle(9, 14.5, 5)}${circle(15, 10, 5)}M13.5 3.5 15 2l1.5 1.5L15 5z`],
  ['Offering', 'M3 12h18l-2.5 7h-13zM8 9.5a4 4 0 0 1 8 0M12 4v2M7.5 6l1 1.2M16.5 6l-1 1.2'],
  ['Tithe envelope', 'M3 6h18v12H3zM3 6l9 7 9-7M12 15.5v-3M10.5 14h3'],
  ['Silence your phone', `M9 6h6v12H9zM11.5 15.5h1${circle(12, 12, 10)}M4.9 4.9l14.2 14.2`],
  ['Fellowship', `${circle(7, 6, 2)}${circle(17, 6, 2)}${circle(12, 9, 2)}M3 18v-3a4 4 0 0 1 4-4M21 18v-3a4 4 0 0 0-4-4M8 21v-3a4 4 0 0 1 8 0v3`],
  ['Prayer request', 'M4 4h16v11H9l-5 4zM12 6.5v6M9.5 9h5'],
  ['Altar call', `${circle(12, 4, 2)}M12 6.5V14M12 14l-3 7M12 14l3 7M8 9.5l4 1.5 4-1.5M3 21h18`],
  ['Healing', 'M12 21C5 16 3 12 3 9a4.5 4.5 0 0 1 9-1 4.5 4.5 0 0 1 9 1c0 3-2 7-9 12zM7 11h3l1.5-3 2 5 1.5-2H17'],
  ['Sunrise (resurrection)', 'M12 2v4M4.9 6.9l2.1 2.1M19.1 6.9 17 9M2 18h20M6 18a6 6 0 0 1 12 0M8 22h8'],
  ['Shield of faith', 'M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5zM12 7v9M9 10h6'],
  ['Sword of the Spirit', 'M14.5 3H21v6.5L9 21.5 2.5 15zM5.5 12.5l6 6M2 22l3-3'],
  ['Helmet of salvation', 'M4 15a8 8 0 0 1 16 0v3h-5v-3M4 15v3h5v-3M12 7V3M12 12v3'],
  ['Mustard seed', 'M12 21V10M12 10c-3 0-5-2-5-5 3 0 5 2 5 5zM12 13c3 0 5-2 5-5-3 0-5 2-5 5zM8 21h8'],
  ['Vine and branches', 'M12 3v18M12 8c-2 0-4-1-5-3M12 12c2 0 4-1 5-3M12 16c-2 0-4-1-5-3' + circle(6.5, 7, 1.2) + circle(17.5, 11, 1.2) + circle(6.5, 15, 1.2)],
  ['Lighthouse', 'M10 3h4l1 4H9zM9 7h6l1.5 14h-9zM8.5 12h7M8 17h8M3 5l3 1M21 5l-3 1'],
  ['Footprints', 'M8 13c-1.5 0-2.5-1.5-2.5-4S6.5 4 8 4s2.5 2 2.5 5-1 4-2.5 4zM6 16h4M16 20c-1.5 0-2.5-1.5-2.5-4s1-5 2.5-5 2.5 2 2.5 5-1 4-2.5 4zM14 22.5h4'],
  ['Alpha and Omega', 'M3 20l4-14 4 14M4.6 15h4.8M13 20h3v-1.5a5 5 0 1 1 4 0V20h-1'],
  ['Hourglass (time)', 'M6 2h12M6 22h12M7 2c0 5 10 5 10 10S7 17 7 22M17 2c0 5-10 5-10 10s10 5 10 10'],
  ['Worship music', 'M9 18V5l11-2v13' + circle(6.5, 18, 2.5) + circle(17.5, 16, 2.5)],
  ['Choir', `${circle(6, 7, 2)}${circle(12, 5, 2)}${circle(18, 7, 2)}M3 21v-7a3 3 0 0 1 6 0M9 21v-9a3 3 0 0 1 6 0v9M15 14a3 3 0 0 1 6 0v7`],
  ['Calendar of events', 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4M12 13v5M9.5 15.5h5'],
] as [string, string][]).map(([name, d]) => ({ name, d, cat: 'Church & Sermon' }));

/** Icons from the Lucide set that suit sermons and church slides, shown first after Psalter's own. */
export const SERMON_PICKS = [
  'church', 'cross', 'book-open', 'book-open-text', 'book-heart', 'bible', 'heart', 'heart-handshake', 'hand-heart', 'hand-helping', 'handshake', 'hands',
  'flame', 'sun', 'sunrise', 'sunset', 'star', 'sparkles', 'crown', 'bird', 'feather', 'fish', 'wheat', 'grape', 'wine', 'droplet', 'droplets', 'waves',
  'mountain', 'mountain-snow', 'tent', 'sprout', 'tree-pine', 'trees', 'leaf', 'flower', 'flower-2', 'rainbow', 'cloud-sun', 'anchor', 'key', 'shield',
  'shield-check', 'sword', 'scroll', 'scroll-text', 'lamp', 'lightbulb', 'music', 'music-2', 'mic', 'mic-vocal', 'megaphone', 'speech', 'message-circle-heart',
  'phone', 'phone-off', 'smartphone', 'bell', 'bell-off', 'volume-x', 'users', 'users-round', 'user', 'baby', 'person-standing', 'accessibility', 'gift',
  'calendar', 'calendar-heart', 'clock', 'hourglass', 'map-pin', 'globe', 'earth', 'house', 'home', 'hand', 'hand-coins', 'coins', 'piggy-bank', 'wallet',
  'heart-pulse', 'stethoscope', 'hospital', 'graduation-cap', 'school', 'notebook-pen', 'pen-line', 'pencil', 'video', 'tv', 'presentation', 'coffee',
  'utensils', 'cake', 'party-popper', 'ribbon', 'infinity', 'sparkle', 'gem', 'lock-open', 'door-open', 'footprints', 'compass', 'route', 'signpost',
];

/** Every icon: Psalter's church and sermon icons first, then sermon picks from Lucide, then all the rest of Lucide. */
export async function loadIcons(): Promise<IconDef[]> {
  const { LUCIDE } = await import('./lucide');
  const label = (k: string) => k.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());
  const picks = SERMON_PICKS.filter((k) => LUCIDE[k]).map((k) => ({ name: label(k), d: LUCIDE[k]!, cat: 'Church & Sermon' }));
  const seen = new Set(SERMON_PICKS);
  const rest = Object.keys(LUCIDE).filter((k) => !seen.has(k)).map((k) => ({ name: label(k), d: LUCIDE[k]!, cat: 'All icons' }));
  return [...FAITH_ICONS, ...picks, ...rest];
}
