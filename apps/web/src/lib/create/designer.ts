/**
 * The template designer: hundreds of finished, different-looking templates.
 *
 * Each template combines a church occasion (its own words), a layout (where things go and which
 * shapes frame them), a style kit (fonts, colours, background, effects, motion) and a size. Text is
 * sized to fit its box, so titles are never cut off, and backgrounds are darkened (or kept light
 * with dark text) so everything stays easy to read.
 */
import { defaultParams } from '../loops';
import { FORMATS, newProject, newQr, newScene, newShape, newText, type AnimIn, type Layer, type Project, type SceneBg, type ShapeKind, type TextEffect, type TextLayer } from './model';
import { fontString, layoutText } from './render';
import type { Template, TemplateCat } from './templates';

// ------------------------------------------------------------------ occasions (the words)

interface Copy {
  id: string;
  cat: TemplateCat;
  kicker: string;
  title: string;
  sub: string;
  /** Date and time. */
  when: string;
  where: string;
  /** A Bible verse and its reference (used by quote layouts and as a closing line). */
  verse: string;
  ref: string;
  symbol: ShapeKind;
}
const C = (id: string, cat: TemplateCat, kicker: string, title: string, sub: string, when: string, where: string, verse: string, ref: string, symbol: ShapeKind): Copy => ({ id, cat, kicker, title, sub, when, where, verse, ref, symbol });
const COPIES: Copy[] = [
  C('worship-night', 'Worship', "YOU'RE INVITED", 'Worship Night', 'An evening of praise and prayer', 'FRIDAY · 7:00 PM', 'Main Sanctuary', 'Let everything that has breath praise the Lord.', 'Psalm 150:6', 'flame'),
  C('youth-camp', 'Events', 'SUMMER 2027', 'Youth Camp', 'Three days of faith, friends and fun', 'JULY 14–16', 'Pine Ridge Campground', 'Let no one look down on you because you are young.', '1 Timothy 4:12', 'flame'),
  C('easter', 'Holidays', 'EASTER SUNDAY', 'He Is Risen', 'Celebrate the risen Saviour with us', 'APRIL 4 · 6 AM & 9 AM', 'Church Grounds', 'He is not here; he has risen!', 'Luke 24:6', 'cross'),
  C('christmas', 'Holidays', 'CHRISTMAS EVE', 'Candlelight Service', 'Carols, Scripture and candlelight', 'DEC 24 · 7:00 PM', 'Main Sanctuary', 'For unto us a child is born.', 'Isaiah 9:6', 'star'),
  C('baptism', 'Celebrations', 'BAPTISM SUNDAY', 'New Life', 'Celebrate those taking their next step', 'SUNDAY · 10:00 AM', 'Riverside Park', 'The old has gone, the new is here!', '2 Corinthians 5:17', 'dove'),
  C('wedding', 'Invitations', 'TOGETHER WITH THEIR FAMILIES', 'Grace & Daniel', 'invite you to celebrate their wedding', 'SATURDAY · MAY 16 · 3 PM', 'Hope Fellowship Chapel', 'Love is patient, love is kind.', '1 Corinthians 13:4', 'heart'),
  C('prayer', 'Worship', 'EVERY WEDNESDAY', 'Prayer Meeting', 'Come and seek His face together', 'WEDNESDAY · 6:00 PM', 'Prayer Room', 'Devote yourselves to prayer.', 'Colossians 4:2', 'candle'),
  C('bible-study', 'Events', 'NEW STUDY', 'Bible Study', 'Going deeper in the Gospel of John', 'TUESDAYS · 7:30 PM', 'Fellowship Hall', 'Your word is a lamp to my feet.', 'Psalm 119:105', 'book'),
  C('revival', 'Worship', 'THREE NIGHTS', 'Revival', 'Come hungry. Leave on fire.', 'MARCH 3–5 · 7 PM', 'Main Sanctuary', 'Will you not revive us again?', 'Psalm 85:6', 'flame'),
  C('concert', 'Events', 'LIVE IN CONCERT', 'Night of Praise', 'Worship band, choir and special guests', 'SATURDAY · 6:30 PM', 'Church Auditorium', 'Sing to the Lord a new song.', 'Psalm 96:1', 'star'),
  C('thanksgiving', 'Holidays', 'GIVE THANKS', 'Thanksgiving Service', 'A morning of gratitude and sharing', 'NOV 26 · 9:00 AM', 'Main Sanctuary', 'Give thanks to the Lord, for he is good.', 'Psalm 107:1', 'sprig'),
  C('mothers-day', 'Celebrations', 'HAPPY', "Mother's Day", 'Honouring every mother in our church', 'SUNDAY · MAY 10', 'Morning Service', 'Her children arise and call her blessed.', 'Proverbs 31:28', 'rose'),
  C('fathers-day', 'Celebrations', 'HAPPY', "Father's Day", 'Thank you for leading with faith', 'SUNDAY · JUNE 21', 'Morning Service', 'As for me and my household, we will serve the Lord.', 'Joshua 24:15', 'crown'),
  C('pastor', 'Celebrations', 'WITH GRATITUDE', 'Pastor Appreciation', 'Thank you for shepherding us in love', 'OCTOBER 11', 'After the Service', 'Be shepherds of God’s flock.', '1 Peter 5:2', 'heart'),
  C('vbs', 'Events', 'KIDS AGES 4–12', 'Vacation Bible School', 'Games, crafts, songs and Bible stories', 'JUNE 22–26 · 9 AM', 'Church Hall', 'Let the little children come to me.', 'Matthew 19:14', 'star'),
  C('choir', 'Worship', 'NOW RECRUITING', 'Join the Choir', 'All voices welcome. No audition.', 'THURSDAYS · 7 PM', 'Music Room', 'Make a joyful noise unto the Lord.', 'Psalm 100:1', 'star'),
  C('missions', 'Events', 'GO AND MAKE DISCIPLES', 'Missions Sunday', 'Hear stories from the field', 'SUNDAY · 10:00 AM', 'Main Sanctuary', 'Go and make disciples of all nations.', 'Matthew 28:19', 'cross'),
  C('women', 'Events', "WOMEN'S CONFERENCE", 'Rooted', 'Growing deep in God’s love', 'SEPT 18–19', 'Grace Center', 'Rooted and established in love.', 'Ephesians 3:17', 'sprig'),
  C('men', 'Events', "MEN'S BREAKFAST", 'Iron Sharpens Iron', 'Food, fellowship and the Word', 'SATURDAY · 7:00 AM', 'Fellowship Hall', 'As iron sharpens iron, so one person sharpens another.', 'Proverbs 27:17', 'cross'),
  C('memorial', 'Announcements', 'IN LOVING MEMORY', 'A Life Well Lived', 'Celebrating the life of Ruth Santos', 'SATURDAY · 2:00 PM', 'Chapel of Peace', 'Blessed are those who mourn, for they will be comforted.', 'Matthew 5:4', 'dove'),
  C('dedication', 'Celebrations', 'BABY DEDICATION', 'A Gift from God', 'Join us as we dedicate our little ones', 'SUNDAY · 10:00 AM', 'Main Sanctuary', 'Children are a heritage from the Lord.', 'Psalm 127:3', 'heart'),
  C('anniversary', 'Celebrations', '25 YEARS OF FAITHFULNESS', 'Church Anniversary', 'Thanking God for all He has done', 'AUGUST 9 · 9:00 AM', 'Church Grounds', 'Great is your faithfulness.', 'Lamentations 3:23', 'crown'),
  C('series', 'Sermons', 'NEW SERIES', 'Unshakable', 'Standing firm when life shakes', 'STARTS THIS SUNDAY', 'All Services', 'We are receiving a kingdom that cannot be shaken.', 'Hebrews 12:28', 'arch'),
  C('series2', 'Sermons', 'SERMON SERIES', 'The Way', 'Walking in the steps of Jesus', 'EVERY SUNDAY IN MARCH', 'All Services', 'I am the way and the truth and the life.', 'John 14:6', 'cross'),
  C('series3', 'Sermons', 'PART 1 OF 6', 'Fruit of the Spirit', 'Love · Joy · Peace · Patience', 'SUNDAY · 9 & 11 AM', 'Main Sanctuary', 'The fruit of the Spirit is love, joy, peace…', 'Galatians 5:22', 'leaf'),
  C('verse-shepherd', 'Verses', 'VERSE OF THE DAY', 'The Lord Is My Shepherd', 'I shall not want', 'PSALM 23:1', 'Read Psalm 23', 'The Lord is my shepherd; I shall not want.', 'Psalm 23:1', 'sprig'),
  C('verse-strength', 'Verses', 'VERSE OF THE DAY', 'Be Strong and Courageous', 'Do not be afraid', 'JOSHUA 1:9', 'For the Lord is with you', 'Be strong and courageous. Do not be afraid.', 'Joshua 1:9', 'crown'),
  C('verse-plans', 'Verses', 'PROMISE', 'Plans to Prosper You', 'Hope and a future', 'JEREMIAH 29:11', 'God keeps His word', 'For I know the plans I have for you.', 'Jeremiah 29:11', 'star'),
  C('verse-peace', 'Verses', 'PEACE', 'Be Still', 'and know that I am God', 'PSALM 46:10', 'Rest in Him', 'Be still, and know that I am God.', 'Psalm 46:10', 'dove'),
  C('verse-love', 'Verses', 'GOD SO LOVED', 'John 3:16', 'that He gave His only Son', 'JOHN 3:16', 'Whoever believes', 'For God so loved the world that he gave his one and only Son.', 'John 3:16', 'heart'),
  C('welcome', 'Announcements', 'GOOD MORNING', 'Welcome Home', 'We are so glad you are here', 'SUNDAY SERVICE', 'Coffee in the lobby after', 'How good and pleasant it is when God’s people live together in unity!', 'Psalm 133:1', 'church'),
  C('service-times', 'Announcements', 'JOIN US THIS SUNDAY', 'Sunday Service', 'Worship · Word · Fellowship', '9:00 AM & 11:00 AM', 'Grace Community Church', 'Let us not give up meeting together.', 'Hebrews 10:25', 'church'),
  C('giving', 'Announcements', 'GENEROSITY', 'Give Online', 'Every gift makes a difference', 'SCAN TO GIVE', 'Thank you for your generosity', 'God loves a cheerful giver.', '2 Corinthians 9:7', 'heart'),
  C('volunteer', 'Announcements', 'SERVE WITH US', 'Volunteers Needed', 'Kids · Music · Welcome team · Media', 'SIGN UP TODAY', 'At the Welcome Desk', 'Serve one another humbly in love.', 'Galatians 5:13', 'heart'),
  C('fundraiser', 'Events', 'BUILDING FUND', 'Bake Sale', 'Homemade treats for a great cause', 'SATURDAY · 8 AM – 1 PM', 'Church Parking Lot', 'Each of you should give what you have decided in your heart.', '2 Corinthians 9:7', 'heart'),
  C('outreach', 'Events', 'LOVE YOUR CITY', 'Community Outreach', 'Food packs, prayer and free check-ups', 'SATURDAY · 9:00 AM', 'Town Plaza', 'Let your light shine before others.', 'Matthew 5:16', 'sunburst'),
  C('new-year', 'Holidays', 'WATCH NIGHT SERVICE', 'Hello 2028', 'Pray in the new year with us', 'DEC 31 · 10:00 PM', 'Main Sanctuary', 'See, I am doing a new thing!', 'Isaiah 43:19', 'star'),
  C('good-friday', 'Holidays', 'GOOD FRIDAY', 'It Is Finished', 'A quiet service of remembrance', 'FRIDAY · 3:00 PM', 'Main Sanctuary', 'It is finished.', 'John 19:30', 'cross'),
  C('pentecost', 'Holidays', 'PENTECOST SUNDAY', 'Come, Holy Spirit', 'Wind, fire and a church on mission', 'SUNDAY · 10:00 AM', 'Main Sanctuary', 'They were all filled with the Holy Spirit.', 'Acts 2:4', 'dove'),
  C('kids', 'Events', 'KIDS CHURCH', 'Super Sunday', 'Big fun, big faith for little ones', 'EVERY SUNDAY · 10 AM', 'Kids Zone', 'Jesus grew in wisdom and stature.', 'Luke 2:52', 'star'),
  C('graduation', 'Celebrations', 'CONGRATULATIONS', 'Class of 2027', 'Celebrating our graduates', 'SUNDAY · JUNE 6', 'After the Service', 'Commit to the Lord whatever you do.', 'Proverbs 16:3', 'crown'),
  C('birthday', 'Celebrations', 'HAPPY BIRTHDAY', 'Pastor John', 'Blessings on your special day', 'JANUARY 18', 'From your church family', 'This is the day the Lord has made.', 'Psalm 118:24', 'star'),
  C('countdown', 'Countdowns', 'SERVICE STARTS SOON', 'Welcome', 'Please find a seat', '5 MINUTES', 'Silence your phone', 'Enter his gates with thanksgiving.', 'Psalm 100:4', 'sunburst'),
  C('lyrics', 'Worship', 'NOW SINGING', 'Amazing Grace', 'How sweet the sound', 'VERSE 1', 'That saved a wretch like me', 'Amazing grace, how sweet the sound, that saved a wretch like me.', 'John Newton', 'dove'),
];

// ------------------------------------------------------------------ style kits

interface Font { font: string; weight: number; italic?: boolean; upper?: boolean; spacing?: number }
interface Kit {
  id: string;
  name: string;
  light: boolean;
  bg: SceneBg;
  title: Font & { color: string; effect: TextEffect; effectColor: string; amount?: number };
  kicker: Font & { color: string };
  body: Font & { color: string };
  /** Shapes, lines and panels. */
  accent: string;
  /** Panel behind text (cards, bands, tickets). */
  panel: string;
  panelOpacity: number;
  anims: [AnimIn, AnimIn, AnimIn];
}
const loop = (id: string, dim: number, over: Partial<ReturnType<typeof defaultParams>> = {}): SceneBg => ({ kind: 'loop', id, params: { ...defaultParams(id), ...over }, dim });
const grad = (from: string, to: string, angle = 160): SceneBg => ({ kind: 'gradient', from, to, angle });
const K = (k: Kit) => k;
const KITS: Kit[] = [
  K({ id: 'gold-glory', name: 'Gold glory', light: false, bg: loop('heaven-rays', 0.45), title: { font: 'Lora', weight: 700, color: '#FFFFFF', effect: 'lift', effectColor: '#000000', amount: 70 }, kicker: { font: 'Montserrat', weight: 700, spacing: 30, upper: true, color: '#FFD66B' }, body: { font: 'Lora', weight: 400, italic: true, color: '#F5E6C8' }, accent: '#D4A64A', panel: '#000000', panelOpacity: 0.45, anims: ['fade', 'rise', 'fade'] }),
  K({ id: 'neon-stage', name: 'Neon stage', light: false, bg: loop('stage-beams', 0.4), title: { font: 'Arial Black', weight: 900, upper: true, color: '#FFFFFF', effect: 'neon', effectColor: '#FF2E97', amount: 70 }, kicker: { font: 'Montserrat', weight: 800, spacing: 25, upper: true, color: '#2EF2FF' }, body: { font: 'Montserrat', weight: 600, color: '#FFFFFF' }, accent: '#FF2E97', panel: '#0A0016', panelOpacity: 0.6, anims: ['pop', 'zoom-out', 'rise'] }),
  K({ id: 'revival-fire', name: 'Revival fire', light: false, bg: loop('ember-flare', 0.35), title: { font: 'Impact', weight: 900, upper: true, spacing: 4, color: '#FFD23F', effect: 'neon', effectColor: '#FF4500', amount: 65 }, kicker: { font: 'Montserrat', weight: 800, spacing: 25, upper: true, color: '#FFC94A' }, body: { font: 'Montserrat', weight: 600, color: '#FFFFFF' }, accent: '#FF5A1F', panel: '#140400', panelOpacity: 0.55, anims: ['zoom-in', 'pop', 'fade'] }),
  K({ id: 'midnight-galaxy', name: 'Midnight galaxy', light: false, bg: loop('galaxy-drift', 0.35), title: { font: 'Montserrat', weight: 800, color: '#FFFFFF', effect: 'shadow', effectColor: '#000000', amount: 60 }, kicker: { font: 'Montserrat', weight: 600, spacing: 35, upper: true, color: '#C4B5FD' }, body: { font: 'Inter', weight: 500, color: '#E0E7FF' }, accent: '#7B5CFF', panel: '#0B0620', panelOpacity: 0.55, anims: ['blur', 'fade', 'rise'] }),
  K({ id: 'living-water', name: 'Living water', light: false, bg: loop('living-water', 0.4), title: { font: 'Lora', weight: 600, color: '#FFFFFF', effect: 'shadow', effectColor: '#021424', amount: 70 }, kicker: { font: 'Montserrat', weight: 700, spacing: 30, upper: true, color: '#A6FFCB' }, body: { font: 'Inter', weight: 500, color: '#E0F2FE' }, accent: '#1FA2FF', panel: '#021424', panelOpacity: 0.5, anims: ['rise', 'fade', 'slide-up'] }),
  K({ id: 'blush-paper', name: 'Blush paper', light: true, bg: grad('#FFF7F8', '#F6DCE2'), title: { font: 'Lora', weight: 600, color: '#3A1F27', effect: 'none', effectColor: '#000000' }, kicker: { font: 'Montserrat', weight: 600, spacing: 30, upper: true, color: '#C2697F' }, body: { font: 'Lora', weight: 400, italic: true, color: '#7A5560' }, accent: '#C2697F', panel: '#FFFFFF', panelOpacity: 0.7, anims: ['fade', 'fade', 'fade'] }),
  K({ id: 'sage-linen', name: 'Sage linen', light: true, bg: grad('#F7FAF5', '#DCE8D6'), title: { font: 'Georgia', weight: 700, color: '#1F2A1E', effect: 'none', effectColor: '#000000' }, kicker: { font: 'Montserrat', weight: 600, spacing: 30, upper: true, color: '#5E7C5A' }, body: { font: 'Georgia', weight: 400, italic: true, color: '#3F4F3D' }, accent: '#5E7C5A', panel: '#FFFFFF', panelOpacity: 0.65, anims: ['fade', 'rise', 'fade'] }),
  K({ id: 'kraft', name: 'Kraft & ink', light: true, bg: grad('#F2E6D3', '#D9C3A0', 180), title: { font: 'Palatino Linotype', weight: 700, color: '#2B1D12', effect: 'none', effectColor: '#000000' }, kicker: { font: 'Trebuchet MS', weight: 700, spacing: 25, upper: true, color: '#8B5A2B' }, body: { font: 'Palatino Linotype', weight: 400, italic: true, color: '#4A3526' }, accent: '#6F4E37', panel: '#FFF8EC', panelOpacity: 0.6, anims: ['fade', 'wipe', 'fade'] }),
  K({ id: 'royal-velvet', name: 'Royal velvet', light: false, bg: grad('#1C0A33', '#3B1C5A', 150), title: { font: 'Georgia', weight: 700, color: '#FFE3A3', effect: 'lift', effectColor: '#000000', amount: 60 }, kicker: { font: 'Montserrat', weight: 700, spacing: 35, upper: true, color: '#E0C3FF' }, body: { font: 'Georgia', weight: 400, italic: true, color: '#F3E8FF' }, accent: '#D4A64A', panel: '#000000', panelOpacity: 0.35, anims: ['fade', 'zoom-in', 'fade'] }),
  K({ id: 'silent-night', name: 'Silent night', light: false, bg: loop('silent-night', 0.3), title: { font: 'Lora', weight: 700, color: '#FFFFFF', effect: 'lift', effectColor: '#000000', amount: 60 }, kicker: { font: 'Montserrat', weight: 700, spacing: 30, upper: true, color: '#FFF1C1' }, body: { font: 'Lora', weight: 400, italic: true, color: '#E0E7FF' }, accent: '#D4A64A', panel: '#04101E', panelOpacity: 0.55, anims: ['fade', 'rise', 'fade'] }),
  K({ id: 'aurora', name: 'Aurora', light: false, bg: loop('aurora-veil', 0.4), title: { font: 'Montserrat', weight: 800, color: '#FFFFFF', effect: 'shadow', effectColor: '#020617', amount: 70 }, kicker: { font: 'Montserrat', weight: 700, spacing: 30, upper: true, color: '#99F6E4' }, body: { font: 'Inter', weight: 500, color: '#E0FFF4' }, accent: '#00F5A0', panel: '#020617', panelOpacity: 0.5, anims: ['slide-up', 'fade', 'rise'] }),
  K({ id: 'rose-bokeh', name: 'Rose bokeh', light: false, bg: loop('bokeh-rise', 0.45), title: { font: 'Lora', weight: 700, italic: true, color: '#FFFFFF', effect: 'shadow', effectColor: '#1A0610', amount: 70 }, kicker: { font: 'Montserrat', weight: 700, spacing: 30, upper: true, color: '#FFD1DC' }, body: { font: 'Lora', weight: 400, color: '#FFE4EA' }, accent: '#FF5C8A', panel: '#1A0610', panelOpacity: 0.5, anims: ['fade', 'pop', 'fade'] }),
  K({ id: 'smoke', name: 'Smoke & light', light: false, bg: loop('smoke-wisps', 0.35), title: { font: 'Arial Black', weight: 900, upper: true, spacing: 6, color: '#FFFFFF', effect: 'echo', effectColor: '#1FA2FF', amount: 50 }, kicker: { font: 'JetBrains Mono', weight: 700, spacing: 20, upper: true, color: '#7DD3FC' }, body: { font: 'Inter', weight: 600, color: '#E5E7EB' }, accent: '#1FA2FF', panel: '#000000', panelOpacity: 0.55, anims: ['zoom-out', 'slide-left', 'fade'] }),
  K({ id: 'mono-black', name: 'Minimal black', light: false, bg: { kind: 'color', color: '#0A0A0A' }, title: { font: 'Inter', weight: 800, color: '#FFFFFF', effect: 'none', effectColor: '#000000' }, kicker: { font: 'Inter', weight: 600, spacing: 40, upper: true, color: '#A3A3A3' }, body: { font: 'Inter', weight: 400, color: '#D4D4D4' }, accent: '#FFFFFF', panel: '#1F1F1F', panelOpacity: 1, anims: ['wipe', 'fade', 'fade'] }),
  K({ id: 'mono-white', name: 'Minimal white', light: true, bg: { kind: 'color', color: '#FAFAF9' }, title: { font: 'Inter', weight: 800, color: '#111111', effect: 'none', effectColor: '#000000' }, kicker: { font: 'Inter', weight: 600, spacing: 40, upper: true, color: '#6B7280' }, body: { font: 'Inter', weight: 400, color: '#374151' }, accent: '#111111', panel: '#EEEEEE', panelOpacity: 1, anims: ['wipe', 'fade', 'fade'] }),
  K({ id: 'easter-dawn', name: 'Easter dawn', light: false, bg: loop('easter-dawn', 0.3), title: { font: 'Lora', weight: 700, upper: true, spacing: 6, color: '#FFFFFF', effect: 'lift', effectColor: '#1B0B14', amount: 70 }, kicker: { font: 'Montserrat', weight: 700, spacing: 30, upper: true, color: '#FFD166' }, body: { font: 'Lora', weight: 400, italic: true, color: '#FFF1E6' }, accent: '#FF7A59', panel: '#1B0B14', panelOpacity: 0.5, anims: ['rise', 'fade', 'fade'] }),
  K({ id: 'glory-clouds', name: 'Glory clouds', light: false, bg: loop('glory-clouds', 0.45), title: { font: 'Palatino Linotype', weight: 700, color: '#FFFFFF', effect: 'shadow', effectColor: '#1A1206', amount: 70 }, kicker: { font: 'Montserrat', weight: 700, spacing: 30, upper: true, color: '#FDE68A' }, body: { font: 'Palatino Linotype', weight: 400, italic: true, color: '#FFF7E0' }, accent: '#F59E0B', panel: '#1A1206', panelOpacity: 0.45, anims: ['fade', 'rise', 'fade'] }),
  K({ id: 'mountain', name: 'Mountain majesty', light: false, bg: loop('mountain-majesty', 0.4), title: { font: 'Montserrat', weight: 900, upper: true, spacing: 8, color: '#FFFFFF', effect: 'shadow', effectColor: '#000000', amount: 70 }, kicker: { font: 'Montserrat', weight: 600, spacing: 35, upper: true, color: '#BFDBFE' }, body: { font: 'Inter', weight: 500, color: '#E0F2FE' }, accent: '#38BDF8', panel: '#04121F', panelOpacity: 0.5, anims: ['slide-up', 'fade', 'fade'] }),
  K({ id: 'lanterns', name: 'Sky lanterns', light: false, bg: loop('sky-lanterns', 0.4), title: { font: 'Lora', weight: 700, color: '#FFE3A3', effect: 'neon', effectColor: '#FF9F1C', amount: 40 }, kicker: { font: 'Montserrat', weight: 700, spacing: 30, upper: true, color: '#FFFFFF' }, body: { font: 'Lora', weight: 400, italic: true, color: '#FFF1C1' }, accent: '#FF9F1C', panel: '#120C02', panelOpacity: 0.5, anims: ['rise', 'fade', 'fade'] }),
  K({ id: 'iridescent', name: 'Iridescent', light: false, bg: loop('iridescent', 0.4), title: { font: 'Montserrat', weight: 900, color: '#FFFFFF', effect: 'splice', effectColor: '#7B5CFF', amount: 50 }, kicker: { font: 'Montserrat', weight: 700, spacing: 30, upper: true, color: '#F0B6E5' }, body: { font: 'Montserrat', weight: 500, color: '#FFFFFF' }, accent: '#F15BB5', panel: '#0E0418', panelOpacity: 0.5, anims: ['pop', 'slide-right', 'fade'] }),
  K({ id: 'colour-haze', name: 'Colour haze', light: false, bg: loop('colour-haze', 0.35), title: { font: 'Trebuchet MS', weight: 800, color: '#FFFFFF', effect: 'shadow', effectColor: '#000000', amount: 60 }, kicker: { font: 'Trebuchet MS', weight: 700, spacing: 25, upper: true, color: '#FFE0B2' }, body: { font: 'Trebuchet MS', weight: 500, color: '#FFFFFF' }, accent: '#FF6F61', panel: '#000000', panelOpacity: 0.35, anims: ['zoom-in', 'fade', 'rise'] }),
  K({ id: 'tech', name: 'Tech glitch', light: false, bg: grad('#020617', '#0F172A', 180), title: { font: 'JetBrains Mono', weight: 800, upper: true, color: '#FFFFFF', effect: 'glitch', effectColor: '#2EF2FF', amount: 55 }, kicker: { font: 'JetBrains Mono', weight: 700, spacing: 20, upper: true, color: '#A3E635' }, body: { font: 'JetBrains Mono', weight: 500, color: '#CBD5E1' }, accent: '#22D3EE', panel: '#0F172A', panelOpacity: 0.9, anims: ['typewriter', 'wipe', 'fade'] }),
  K({ id: 'sunset-retro', name: 'Sunset retro', light: false, bg: grad('#FF7A59', '#4C1D95', 170), title: { font: 'Arial Black', weight: 900, upper: true, color: '#FFF7AE', effect: 'echo', effectColor: '#F72585', amount: 60 }, kicker: { font: 'Trebuchet MS', weight: 800, spacing: 25, upper: true, color: '#FFFFFF' }, body: { font: 'Trebuchet MS', weight: 600, color: '#FFFFFF' }, accent: '#FFD166', panel: '#1B0B14', panelOpacity: 0.4, anims: ['slide-right', 'pop', 'fade'] }),
  K({ id: 'kids', name: 'Kids bright', light: false, bg: loop('kids-church', 0.25), title: { font: 'Trebuchet MS', weight: 900, color: '#FFFFFF', effect: 'pill', effectColor: '#FF5C8A', amount: 50 }, kicker: { font: 'Trebuchet MS', weight: 800, spacing: 15, upper: true, color: '#FFF7AE' }, body: { font: 'Trebuchet MS', weight: 700, color: '#FFFFFF' }, accent: '#FACC15', panel: '#1E3A8A', panelOpacity: 0.55, anims: ['pop', 'pop', 'rise'] }),
  K({ id: 'confetti', name: 'Confetti party', light: false, bg: loop('confetti', 0.35), title: { font: 'Montserrat', weight: 900, color: '#FFFFFF', effect: 'lift', effectColor: '#000000', amount: 60 }, kicker: { font: 'Montserrat', weight: 800, spacing: 25, upper: true, color: '#FFD66B' }, body: { font: 'Montserrat', weight: 600, color: '#FFFFFF' }, accent: '#FF5C8A', panel: '#000000', panelOpacity: 0.4, anims: ['pop', 'rise', 'fade'] }),
  K({ id: 'starry', name: 'Starry host', light: false, bg: loop('starry-host', 0.3), title: { font: 'Georgia', weight: 700, color: '#FFFFFF', effect: 'neon', effectColor: '#4CC9F0', amount: 35 }, kicker: { font: 'Montserrat', weight: 700, spacing: 35, upper: true, color: '#BFDBFE' }, body: { font: 'Georgia', weight: 400, italic: true, color: '#E0E7FF' }, accent: '#4CC9F0', panel: '#03051A', panelOpacity: 0.55, anims: ['fade', 'blur', 'fade'] }),
  K({ id: 'ivory-gold', name: 'Ivory & gold', light: true, bg: grad('#FFFDF7', '#F3E9D2'), title: { font: 'Palatino Linotype', weight: 700, color: '#2C2418', effect: 'none', effectColor: '#000000' }, kicker: { font: 'Montserrat', weight: 600, spacing: 35, upper: true, color: '#B8892F' }, body: { font: 'Palatino Linotype', weight: 400, italic: true, color: '#6B5A3A' }, accent: '#C9A54C', panel: '#FFFFFF', panelOpacity: 0.7, anims: ['fade', 'fade', 'fade'] }),
  K({ id: 'sky-paper', name: 'Sky paper', light: true, bg: grad('#F5F9FF', '#D6E4FF'), title: { font: 'Montserrat', weight: 800, color: '#0B1530', effect: 'none', effectColor: '#000000' }, kicker: { font: 'Montserrat', weight: 700, spacing: 30, upper: true, color: '#2E5BFF' }, body: { font: 'Inter', weight: 500, color: '#334155' }, accent: '#2E5BFF', panel: '#FFFFFF', panelOpacity: 0.75, anims: ['rise', 'fade', 'fade'] }),
  K({ id: 'pentecost', name: 'Pentecost fire', light: false, bg: loop('pentecost-fire', 0.4), title: { font: 'Lora', weight: 700, color: '#FFFFFF', effect: 'neon', effectColor: '#FF5A1F', amount: 45 }, kicker: { font: 'Montserrat', weight: 800, spacing: 30, upper: true, color: '#FFC94A' }, body: { font: 'Lora', weight: 400, italic: true, color: '#FFE8D6' }, accent: '#FF5A1F', panel: '#140400', panelOpacity: 0.5, anims: ['rise', 'zoom-in', 'fade'] }),
  K({ id: 'rain', name: 'Quiet rain', light: false, bg: loop('rain-drops', 0.45), title: { font: 'Georgia', weight: 400, italic: true, color: '#FFFFFF', effect: 'shadow', effectColor: '#000000', amount: 60 }, kicker: { font: 'Inter', weight: 600, spacing: 35, upper: true, color: '#BAE6FD' }, body: { font: 'Inter', weight: 400, color: '#E2E8F0' }, accent: '#7DD3FC', panel: '#0B1220', panelOpacity: 0.5, anims: ['blur', 'fade', 'fade'] }),
];

// ------------------------------------------------------------------ fitting text

let mctx: CanvasRenderingContext2D | undefined;
/** Shrink the font until the text fits its width in at most `lines` lines, then size the box to it. */
function fit(l: TextLayer, lines = 2): TextLayer {
  mctx ??= document.createElement('canvas').getContext('2d')!;
  let size = l.size;
  for (let i = 0; i < 30; i++) {
    const t = { ...l, size };
    mctx.font = fontString(t);
    const words = (t.uppercase ? t.text.toUpperCase() : t.text).split(/\s+/);
    const widest = Math.max(...words.map((w) => mctx!.measureText(w).width + w.length * (t.letterSpacing / 100) * size));
    const n = layoutText(mctx, t).length;
    if (widest <= l.w * 0.96 && n <= lines + (t.text.split('\n').length - 1)) break;
    size = Math.round(size * 0.92);
  }
  const t = { ...l, size };
  mctx.font = fontString(t);
  return { ...t, h: Math.ceil(layoutText(mctx, t).length * size * t.lineHeight + size * 0.3) };
}

// ------------------------------------------------------------------ layouts

type Size = { w: number; h: number };
interface Ctx { p: Size; d: number; c: Copy; k: Kit; m: number; wide: boolean; tall: boolean; part: 'all' | 'hook' | 'info' | 'when' }
const A = (i: AnimIn, inDur = 0.8, start = 0): Pick<Layer, 'anim' | 'start'> => ({ anim: { in: i, out: 'fade', inDur, outDur: 0.4 }, start });

function txt(x: Ctx, role: 'kicker' | 'title' | 'sub' | 'body', text: string, fx: number, fy: number, wf: number, sizeK: number, extra: Partial<TextLayer> = {}, lines = 2): TextLayer {
  const f = role === 'title' ? x.k.title : role === 'kicker' ? x.k.kicker : x.k.body;
  const base = newText(x.p, x.d, {
    name: role === 'title' ? 'Title' : role === 'kicker' ? 'Kicker' : role === 'sub' ? 'Subtitle' : 'Details',
    text, font: f.font, weight: f.weight, italic: !!f.italic, uppercase: !!f.upper, letterSpacing: f.spacing ?? 0, color: f.color,
    size: Math.round(x.m * sizeK), x: x.p.w * fx, y: x.p.h * fy, w: x.p.w * wf, lineHeight: role === 'title' ? 1.05 : 1.3,
    ...(role === 'title' ? { effect: x.k.title.effect, effectColor: x.k.title.effectColor, effectAmount: x.k.title.amount ?? 50 } : {}),
    ...(x.k.light || role !== 'body' || x.k.title.effect === 'none' ? {} : { effect: 'shadow' as TextEffect, effectColor: '#000000', effectAmount: 45 }),
    ...extra,
  });
  return fit(base, lines);
}
const titleText = (c: Copy) => c.title;

interface Layout { id: string; name: string; build: (x: Ctx) => Layer[] }
const L = (id: string, name: string, build: (x: Ctx) => Layer[]): Layout => ({ id, name, build });
/** Which pieces a scene shows: a hook (kicker + title), the info, or when/where. */
const show = (x: Ctx, what: 'kicker' | 'title' | 'sub' | 'when' | 'where') =>
  x.part === 'all' || (x.part === 'hook' && (what === 'kicker' || what === 'title')) || (x.part === 'info' && (what === 'title' || what === 'sub')) || (x.part === 'when' && (what === 'when' || what === 'where'));

const LAYOUTS: Layout[] = [
  L('center', 'Centred', (x) => {
    const [a, b, c] = x.k.anims;
    const out: Layer[] = [];
    if (show(x, 'kicker')) out.push({ ...txt(x, 'kicker', x.c.kicker, 0.5, 0.3, 0.84, 0.042), ...A(a) });
    if (show(x, 'title')) out.push({ ...txt(x, 'title', titleText(x.c), 0.5, 0.45, 0.86, 0.15), ...A(b, 1, 0.2) });
    if (show(x, 'sub')) out.push({ ...newShape(x.p, x.d, 'line', { name: 'Divider', x: x.p.w / 2, y: x.p.h * 0.58, w: x.m * 0.3, h: 20, stroke: x.k.accent, strokeWidth: Math.max(3, x.m * 0.005) }), ...A('wipe', 0.6, 0.5) });
    if (show(x, 'sub')) out.push({ ...txt(x, 'sub', x.c.sub, 0.5, 0.65, 0.8, 0.045), ...A(c, 0.8, 0.6) });
    if (show(x, 'when')) out.push({ ...txt(x, 'body', x.c.when, 0.5, x.part === 'when' ? 0.42 : 0.77, 0.8, 0.05, { weight: 800, color: x.k.title.color, effect: 'pill', effectColor: x.k.accent, effectAmount: 50, italic: false }), ...A('pop', 0.6, 0.8) });
    if (show(x, 'where')) out.push({ ...txt(x, 'body', x.c.where, 0.5, x.part === 'when' ? 0.56 : 0.86, 0.8, 0.038), ...A('fade', 0.6, 1) });
    return out;
  }),
  L('editorial', 'Editorial left', (x) => {
    const left = x.wide ? 0.08 : 0.1, wf = x.wide ? 0.6 : 0.8, cx = left + wf / 2;
    const out: Layer[] = [{ ...newShape(x.p, x.d, 'rect', { name: 'Accent bar', x: x.p.w * (left - 0.03), y: x.p.h * 0.5, w: Math.max(6, x.m * 0.012), h: x.p.h * 0.5, fill: x.k.accent }), ...A('wipe', 0.6) }];
    if (show(x, 'kicker')) out.push({ ...txt(x, 'kicker', x.c.kicker, cx, 0.3, wf, 0.04, { align: 'left' }), ...A('slide-right', 0.7) });
    if (show(x, 'title')) out.push({ ...txt(x, 'title', titleText(x.c), cx, 0.44, wf, 0.16, { align: 'left' }), ...A('slide-right', 0.9, 0.2) });
    if (show(x, 'sub')) out.push({ ...txt(x, 'sub', x.c.sub, cx, 0.6, wf, 0.045, { align: 'left' }), ...A('fade', 0.8, 0.5) });
    if (show(x, 'when')) out.push({ ...txt(x, 'body', x.c.when, cx, x.part === 'when' ? 0.44 : 0.72, wf, 0.05, { align: 'left', weight: 800, italic: false, color: x.k.accent }), ...A('slide-up', 0.6, 0.7) });
    if (show(x, 'where')) out.push({ ...txt(x, 'body', x.c.where, cx, x.part === 'when' ? 0.56 : 0.8, wf, 0.04, { align: 'left' }), ...A('fade', 0.6, 0.9) });
    return out;
  }),
  L('band', 'Centre band', (x) => {
    const out: Layer[] = [{ ...newShape(x.p, x.d, 'rect', { name: 'Band', x: x.p.w / 2, y: x.p.h * 0.48, w: x.p.w, h: x.p.h * (x.wide ? 0.36 : 0.26), fill: x.k.panel, opacity: Math.min(0.85, x.k.panelOpacity + 0.15) }), ...A('wipe', 0.7) }];
    if (show(x, 'kicker')) out.push({ ...txt(x, 'kicker', x.c.kicker, 0.5, x.wide ? 0.22 : 0.28, 0.84, 0.04), ...A('fade') });
    if (show(x, 'title')) out.push({ ...txt(x, 'title', titleText(x.c), 0.5, 0.48, 0.86, 0.14, {}, 1), ...A(x.k.anims[1], 0.9, 0.3) });
    if (show(x, 'sub')) out.push({ ...txt(x, 'sub', x.c.sub, 0.5, x.wide ? 0.76 : 0.7, 0.8, 0.045), ...A('fade', 0.8, 0.6) });
    if (show(x, 'when')) out.push({ ...txt(x, 'body', `${x.c.when}\n${x.c.where}`, 0.5, x.part === 'when' ? 0.48 : 0.84, 0.84, 0.042, { weight: 700, italic: false }, 3), ...A('rise', 0.7, 0.8) });
    return out;
  }),
  L('framed', 'Framed card', (x) => {
    const inset = x.m * 0.06;
    const out: Layer[] = [
      { ...newShape(x.p, x.d, 'rect', { name: 'Frame', x: x.p.w / 2, y: x.p.h / 2, w: x.p.w - inset * 2, h: x.p.h - inset * 2, fill: '', stroke: x.k.accent, strokeWidth: Math.max(3, x.m * 0.006), radius: x.m * 0.02 }), ...A('fade', 1) },
      { ...newShape(x.p, x.d, 'rect', { name: 'Inner frame', x: x.p.w / 2, y: x.p.h / 2, w: x.p.w - inset * 2.6, h: x.p.h - inset * 2.6, fill: '', stroke: x.k.accent, strokeWidth: Math.max(1, x.m * 0.002), radius: x.m * 0.015, opacity: 0.7 }), ...A('fade', 1.2) },
    ];
    if (show(x, 'kicker')) out.push({ ...txt(x, 'kicker', x.c.kicker, 0.5, 0.28, 0.7, 0.036), ...A('fade') });
    if (show(x, 'title')) out.push({ ...txt(x, 'title', titleText(x.c), 0.5, 0.43, 0.72, 0.14), ...A(x.k.anims[1], 1, 0.3) });
    if (show(x, 'sub')) out.push({ ...txt(x, 'sub', x.c.sub, 0.5, 0.58, 0.68, 0.042), ...A('fade', 0.8, 0.6) });
    if (show(x, 'when')) out.push({ ...txt(x, 'body', x.c.when, 0.5, x.part === 'when' ? 0.44 : 0.7, 0.7, 0.042, { weight: 700, italic: false, letterSpacing: 10 }), ...A('fade', 0.7, 0.8) });
    if (show(x, 'where')) out.push({ ...txt(x, 'body', x.c.where, 0.5, x.part === 'when' ? 0.55 : 0.78, 0.7, 0.036), ...A('fade', 0.7, 1) });
    return out;
  }),
  L('symbol', 'Symbol on top', (x) => {
    const s = x.m * 0.16;
    const sym = x.c.symbol === 'dove' ? newShape(x.p, x.d, 'dove', { fill: x.k.title.color }) : newShape(x.p, x.d, x.c.symbol, { fill: x.k.accent, fill2: x.k.title.color, sides: x.c.symbol === 'star' ? 8 : 7 });
    const out: Layer[] = [{ ...sym, name: 'Symbol', x: x.p.w / 2, y: x.p.h * 0.24, w: s * (x.c.symbol === 'cross' ? 0.65 : x.c.symbol === 'dove' ? 1.3 : 1), h: s * (x.c.symbol === 'dove' ? 0.9 : 1), ...A('zoom-in', 0.8) }];
    if (show(x, 'kicker')) out.push({ ...txt(x, 'kicker', x.c.kicker, 0.5, 0.38, 0.84, 0.038), ...A('fade', 0.7, 0.3) });
    if (show(x, 'title')) out.push({ ...txt(x, 'title', titleText(x.c), 0.5, 0.51, 0.86, 0.14), ...A(x.k.anims[1], 0.9, 0.4) });
    if (show(x, 'sub')) out.push({ ...txt(x, 'sub', x.c.sub, 0.5, 0.65, 0.8, 0.044), ...A('fade', 0.8, 0.7) });
    if (show(x, 'when')) out.push({ ...txt(x, 'body', `${x.c.when} · ${x.c.where}`, 0.5, x.part === 'when' ? 0.55 : 0.8, 0.84, 0.04, { weight: 700, italic: false }), ...A('rise', 0.7, 0.9) });
    return out;
  }),
  L('badge', 'Round seal', (x) => {
    const s = Math.min(x.p.w, x.p.h) * 0.7;
    const out: Layer[] = [
      { ...newShape(x.p, x.d, 'seal', { name: 'Seal', x: x.p.w / 2, y: x.p.h * 0.45, w: s, h: s, fill: x.k.panel, opacity: Math.max(0.6, x.k.panelOpacity), stroke: x.k.accent, strokeWidth: Math.max(3, x.m * 0.006), sides: 12 }), ...A('zoom-in', 0.8) },
      { ...newShape(x.p, x.d, 'ring', { name: 'Ring', x: x.p.w / 2, y: x.p.h * 0.45, w: s * 0.86, h: s * 0.86, fill: x.k.accent, opacity: 0.35 }), ...A('fade', 1, 0.2) },
    ];
    if (show(x, 'kicker')) out.push({ ...txt(x, 'kicker', x.c.kicker, 0.5, 0.45 - (s * 0.24) / x.p.h, s / x.p.w * 0.6, 0.03), ...A('fade', 0.6, 0.4) });
    if (show(x, 'title')) out.push({ ...txt(x, 'title', titleText(x.c), 0.5, 0.45, (s / x.p.w) * 0.62, 0.11, {}, 3), ...A('pop', 0.6, 0.5) });
    if (show(x, 'sub')) out.push({ ...txt(x, 'sub', x.c.sub, 0.5, 0.45 + (s * 0.6) / x.p.h, 0.8, 0.04), ...A('fade', 0.8, 0.8) });
    if (show(x, 'when')) out.push({ ...txt(x, 'body', `${x.c.when} · ${x.c.where}`, 0.5, x.part === 'when' ? 0.45 : Math.min(0.92, 0.45 + (s * 0.6) / x.p.h + 0.08), 0.86, 0.036, { weight: 700, italic: false }), ...A('fade', 0.7, 1) });
    return out;
  }),
  L('ribbon', 'Ribbon banner', (x) => {
    const out: Layer[] = [];
    if (show(x, 'kicker')) out.push({ ...txt(x, 'kicker', x.c.kicker, 0.5, 0.3, 0.84, 0.042), ...A('fade') });
    if (show(x, 'title')) {
      const t = txt(x, 'title', titleText(x.c), 0.5, 0.46, x.wide ? 0.6 : 0.74, 0.12, { effect: 'none' }, 1);
      out.push({ ...newShape(x.p, x.d, 'ribbon', { name: 'Ribbon', x: x.p.w / 2, y: x.p.h * 0.46, w: Math.min(x.p.w * 0.96, t.w * 1.25), h: t.h * 1.5, fill: x.k.accent, fill2: x.k.light ? '' : x.k.panel }), ...A('wipe', 0.7, 0.2) });
      out.push({ ...t, color: x.k.light ? '#FFFFFF' : x.k.title.color, ...A('fade', 0.6, 0.6) });
    }
    if (show(x, 'sub')) out.push({ ...txt(x, 'sub', x.c.sub, 0.5, 0.63, 0.8, 0.045), ...A('fade', 0.8, 0.8) });
    if (show(x, 'when')) out.push({ ...txt(x, 'body', x.c.when, 0.5, x.part === 'when' ? 0.42 : 0.74, 0.84, 0.05, { weight: 800, italic: false, color: x.k.title.color }), ...A('rise', 0.6, 1) });
    if (show(x, 'where')) out.push({ ...txt(x, 'body', x.c.where, 0.5, x.part === 'when' ? 0.54 : 0.83, 0.84, 0.038), ...A('fade', 0.6, 1.1) });
    return out;
  }),
  L('outline-giant', 'Giant outline', (x) => {
    const out: Layer[] = [];
    if (show(x, 'title')) {
      out.push({ ...txt(x, 'title', titleText(x.c), 0.5, 0.42, 0.96, 0.26, { effect: 'hollow', effectColor: x.k.accent, color: x.k.accent, opacity: 0.45, name: 'Big outline' }, 2), ...A('zoom-out', 1.2) });
      out.push({ ...txt(x, 'title', titleText(x.c), 0.5, 0.46, 0.8, 0.12), ...A(x.k.anims[1], 0.9, 0.4) });
    }
    if (show(x, 'kicker')) out.push({ ...txt(x, 'kicker', x.c.kicker, 0.5, 0.2, 0.84, 0.04), ...A('fade', 0.6, 0.2) });
    if (show(x, 'sub')) out.push({ ...txt(x, 'sub', x.c.sub, 0.5, 0.68, 0.8, 0.045), ...A('fade', 0.8, 0.7) });
    if (show(x, 'when')) out.push({ ...txt(x, 'body', `${x.c.when}\n${x.c.where}`, 0.5, x.part === 'when' ? 0.46 : 0.82, 0.84, 0.04, { weight: 700, italic: false }, 3), ...A('rise', 0.7, 0.9) });
    return out;
  }),
  L('bottom', 'Bottom heavy', (x) => {
    const out: Layer[] = [{ ...newShape(x.p, x.d, 'rect', { name: 'Shade', x: x.p.w / 2, y: x.p.h * 0.8, w: x.p.w, h: x.p.h * 0.4, fill: x.k.light ? '#FFFFFF' : '#000000', fill2: x.k.panel, opacity: x.k.light ? 0.5 : 0.55 }), ...A('fade', 1) }];
    if (show(x, 'kicker')) out.push({ ...txt(x, 'kicker', x.c.kicker, x.wide ? 0.3 : 0.5, 0.1, x.wide ? 0.5 : 0.84, 0.035, x.wide ? { align: 'left' } : {}), ...A('fade') });
    if (show(x, 'title')) out.push({ ...txt(x, 'title', titleText(x.c), 0.5, 0.66, 0.9, 0.15), ...A('slide-up', 0.9, 0.3) });
    if (show(x, 'sub')) out.push({ ...txt(x, 'sub', x.c.sub, 0.5, 0.8, 0.84, 0.042), ...A('fade', 0.7, 0.6) });
    if (show(x, 'when')) out.push({ ...txt(x, 'body', `${x.c.when} · ${x.c.where}`, 0.5, x.part === 'when' ? 0.5 : 0.9, 0.9, 0.036, { weight: 700, italic: false, color: x.k.kicker.color }), ...A('fade', 0.7, 0.9) });
    return out;
  }),
  L('quote', 'Verse quote', (x) => {
    const out: Layer[] = [];
    if (show(x, 'kicker')) out.push({ ...txt(x, 'kicker', x.c.kicker, 0.5, 0.18, 0.84, 0.036), ...A('fade') });
    if (show(x, 'title') || show(x, 'sub')) {
      out.push({ ...txt(x, 'title', '“', 0.5, 0.3, 0.3, 0.22, { font: 'Georgia', color: x.k.accent, effect: 'none', name: 'Quote mark' }, 1), ...A('pop', 0.6, 0.2) });
      out.push({ ...txt(x, 'title', x.c.verse, 0.5, 0.5, 0.82, 0.075, { font: x.k.body.font, italic: true, weight: 600, uppercase: false, letterSpacing: 0, lineHeight: 1.25 }, 5), ...A(x.k.anims[0] === 'typewriter' ? 'typewriter' : 'fade', 1.2, 0.4) });
      out.push({ ...txt(x, 'kicker', x.c.ref, 0.5, 0.73, 0.8, 0.04, { color: x.k.accent }), ...A('fade', 0.6, 1.2) });
    }
    if (show(x, 'when')) out.push({ ...txt(x, 'body', `${x.c.title} · ${x.c.when}`, 0.5, x.part === 'when' ? 0.5 : 0.86, 0.84, 0.034), ...A('fade', 0.6, 1.4) });
    return out;
  }),
  L('ticket', 'Ticket', (x) => {
    const tw = x.p.w * (x.wide ? 0.62 : 0.84), th = x.p.h * (x.wide ? 0.62 : 0.5), ty = 0.5;
    const out: Layer[] = [
      { ...newShape(x.p, x.d, 'rect', { name: 'Ticket', x: x.p.w / 2, y: x.p.h * ty, w: tw, h: th, fill: x.k.panel, opacity: Math.max(0.75, x.k.panelOpacity), radius: x.m * 0.04, stroke: x.k.accent, strokeWidth: Math.max(3, x.m * 0.005) }), ...A('pop', 0.6) },
      { ...newShape(x.p, x.d, 'line', { name: 'Tear line', x: x.p.w / 2, y: x.p.h * ty + th * 0.22, w: tw * 0.86, h: 20, stroke: x.k.accent, strokeWidth: Math.max(2, x.m * 0.004), dash: 'dashed' }), ...A('wipe', 0.6, 0.4) },
    ];
    const iw = tw / x.p.w * 0.86;
    if (show(x, 'kicker')) out.push({ ...txt(x, 'kicker', x.c.kicker, 0.5, ty - (th * 0.36) / x.p.h, iw, 0.034), ...A('fade', 0.5, 0.3) });
    if (show(x, 'title')) out.push({ ...txt(x, 'title', titleText(x.c), 0.5, ty - (th * 0.1) / x.p.h, iw, 0.12, {}, 2), ...A('fade', 0.7, 0.4) });
    if (show(x, 'when')) out.push({ ...txt(x, 'body', `${x.c.when} · ${x.c.where}`, 0.5, ty + (th * 0.34) / x.p.h, iw, 0.036, { weight: 700, italic: false }), ...A('fade', 0.6, 0.6) });
    if (show(x, 'sub')) out.push({ ...txt(x, 'sub', x.c.sub, 0.5, ty + th / x.p.h / 2 + 0.07, 0.84, 0.04), ...A('fade', 0.6, 0.8) });
    return out;
  }),
  L('pills', 'Info pills', (x) => {
    const out: Layer[] = [];
    if (show(x, 'kicker')) out.push({ ...txt(x, 'kicker', x.c.kicker, 0.5, 0.2, 0.84, 0.04), ...A('fade') });
    if (show(x, 'title')) out.push({ ...txt(x, 'title', titleText(x.c), 0.5, 0.36, 0.88, 0.15), ...A(x.k.anims[1], 0.9, 0.2) });
    const pill = (t: string, fy: number, delay: number) => ({ ...txt(x, 'body', t, 0.5, fy, 0.84, 0.042, { weight: 700, italic: false, color: x.k.light ? '#FFFFFF' : x.k.title.color, effect: 'pill', effectColor: x.k.accent, effectAmount: 50 }), ...A('slide-left', 0.5, delay) });
    if (show(x, 'sub')) out.push({ ...txt(x, 'sub', x.c.sub, 0.5, 0.52, 0.8, 0.042), ...A('fade', 0.6, 0.5) });
    if (show(x, 'when')) out.push(pill(x.c.when, x.part === 'when' ? 0.42 : 0.66, 0.7), pill(x.c.where, x.part === 'when' ? 0.56 : 0.78, 0.9));
    return out;
  }),
  L('split', 'Split colour', (x) => {
    const out: Layer[] = [{ ...newShape(x.p, x.d, 'rect', { name: 'Colour block', x: x.wide ? x.p.w * 0.2 : x.p.w / 2, y: x.wide ? x.p.h / 2 : x.p.h * 0.18, w: x.wide ? x.p.w * 0.4 : x.p.w, h: x.wide ? x.p.h : x.p.h * 0.36, fill: x.k.accent, opacity: 0.92 }), ...A('wipe', 0.7) }];
    const onBlock = x.k.light ? '#FFFFFF' : '#0B0B0B';
    if (show(x, 'kicker')) out.push({ ...txt(x, 'kicker', x.c.kicker, x.wide ? 0.2 : 0.5, x.wide ? 0.5 : 0.18, x.wide ? 0.34 : 0.84, 0.045, { color: onBlock, effect: 'none' }, 3), ...A('fade', 0.6, 0.3) });
    if (show(x, 'title')) out.push({ ...txt(x, 'title', titleText(x.c), x.wide ? 0.7 : 0.5, x.wide ? 0.4 : 0.5, x.wide ? 0.52 : 0.86, 0.14), ...A('slide-left', 0.8, 0.4) });
    if (show(x, 'sub')) out.push({ ...txt(x, 'sub', x.c.sub, x.wide ? 0.7 : 0.5, x.wide ? 0.6 : 0.66, x.wide ? 0.52 : 0.8, 0.042), ...A('fade', 0.7, 0.6) });
    if (show(x, 'when')) out.push({ ...txt(x, 'body', `${x.c.when}\n${x.c.where}`, x.wide ? 0.7 : 0.5, x.part === 'when' ? 0.5 : x.wide ? 0.78 : 0.8, x.wide ? 0.52 : 0.84, 0.04, { weight: 700, italic: false }, 3), ...A('rise', 0.6, 0.8) });
    return out;
  }),
  L('floral', 'Floral corners', (x) => {
    const s = x.m * 0.3, leaf = x.k.light ? '#9CAF88' : '#7C8B3B', bloom = x.k.light ? x.k.accent : '#F4B6C2';
    const out: Layer[] = [
      { ...newShape(x.p, x.d, 'sprig', { name: 'Leaves', x: s * 0.45, y: s * 0.55, w: s * 0.55, h: s, rotation: 135, fill: leaf, sides: 7 }), ...A('fade', 1) },
      { ...newShape(x.p, x.d, 'sprig', { name: 'Leaves', x: x.p.w - s * 0.45, y: x.p.h - s * 0.55, w: s * 0.55, h: s, rotation: -45, fill: leaf, sides: 7 }), ...A('fade', 1) },
      { ...newShape(x.p, x.d, 'rose', { name: 'Rose', x: s * 0.62, y: s * 0.5, w: s * 0.42, h: s * 0.42, fill: bloom, fill2: x.k.light ? '#FFFFFF' : x.k.accent }), ...A('zoom-in', 0.8, 0.2) },
      { ...newShape(x.p, x.d, 'blossom', { name: 'Blossom', x: x.p.w - s * 0.62, y: x.p.h - s * 0.5, w: s * 0.36, h: s * 0.36, fill: bloom }), ...A('zoom-in', 0.8, 0.3) },
    ];
    if (show(x, 'kicker')) out.push({ ...txt(x, 'kicker', x.c.kicker, 0.5, 0.3, 0.7, 0.034), ...A('fade', 0.7, 0.3) });
    if (show(x, 'title')) out.push({ ...txt(x, 'title', titleText(x.c), 0.5, 0.45, 0.72, 0.14, { font: x.k.light ? 'Lora' : x.k.title.font }), ...A('fade', 1, 0.5) });
    if (show(x, 'sub')) out.push({ ...txt(x, 'sub', x.c.sub, 0.5, 0.59, 0.68, 0.042), ...A('fade', 0.8, 0.8) });
    if (show(x, 'when')) out.push({ ...txt(x, 'body', x.c.when, 0.5, x.part === 'when' ? 0.45 : 0.7, 0.72, 0.04, { weight: 700, italic: false, letterSpacing: 8 }), ...A('fade', 0.7, 1) });
    if (show(x, 'where')) out.push({ ...txt(x, 'body', x.c.where, 0.5, x.part === 'when' ? 0.56 : 0.78, 0.7, 0.036), ...A('fade', 0.7, 1.1) });
    return out;
  }),
  L('neon-frame', 'Neon frame', (x) => {
    const fw = x.p.w * (x.wide ? 0.7 : 0.82), fh = x.p.h * (x.wide ? 0.66 : 0.52);
    const out: Layer[] = [{ ...newShape(x.p, x.d, 'rect', { name: 'Neon frame', x: x.p.w / 2, y: x.p.h * 0.47, w: fw, h: fh, fill: '', stroke: x.k.accent, strokeWidth: Math.max(4, x.m * 0.01), radius: x.m * 0.05 }), ...A('blur', 0.8) }];
    const iw = (fw / x.p.w) * 0.84;
    if (show(x, 'kicker')) out.push({ ...txt(x, 'kicker', x.c.kicker, 0.5, 0.47 - (fh * 0.3) / x.p.h, iw, 0.036), ...A('fade', 0.6, 0.3) });
    if (show(x, 'title')) out.push({ ...txt(x, 'title', titleText(x.c), 0.5, 0.47, iw, 0.14, { effect: 'neon', effectColor: x.k.accent, effectAmount: 55 }), ...A('pop', 0.7, 0.4) });
    if (show(x, 'sub')) out.push({ ...txt(x, 'sub', x.c.sub, 0.5, 0.47 + (fh * 0.3) / x.p.h, iw, 0.04), ...A('fade', 0.6, 0.6) });
    if (show(x, 'when')) out.push({ ...txt(x, 'body', `${x.c.when} · ${x.c.where}`, 0.5, x.part === 'when' ? 0.47 : Math.min(0.92, 0.47 + fh / x.p.h / 2 + 0.08), 0.86, 0.038, { weight: 700, italic: false }), ...A('rise', 0.6, 0.9) });
    return out;
  }),
  L('date-block', 'Date block', (x) => {
    const bs = x.m * 0.34, bx = x.wide ? x.p.w * 0.22 : x.p.w / 2, by = x.wide ? x.p.h / 2 : x.p.h * 0.26;
    const [day, ...rest] = x.c.when.split(/ · |, /);
    const out: Layer[] = [{ ...newShape(x.p, x.d, 'rect', { name: 'Date block', x: bx, y: by, w: bs, h: bs, fill: x.k.accent, radius: x.m * 0.03 }), ...A('pop', 0.6) }];
    out.push({ ...txt(x, 'title', day ?? '', bx / x.p.w, by / x.p.h, (bs / x.p.w) * 0.86, 0.07, { color: x.k.light ? '#FFFFFF' : '#0B0B0B', effect: 'none', font: x.k.kicker.font, uppercase: true, letterSpacing: 4 }, 3), ...A('fade', 0.5, 0.3) });
    const cx = x.wide ? 0.66 : 0.5, wf = x.wide ? 0.56 : 0.86;
    if (show(x, 'kicker')) out.push({ ...txt(x, 'kicker', x.c.kicker, cx, x.wide ? 0.26 : 0.47, wf, 0.036), ...A('fade', 0.6, 0.4) });
    if (show(x, 'title')) out.push({ ...txt(x, 'title', titleText(x.c), cx, x.wide ? 0.44 : 0.59, wf, 0.13), ...A(x.k.anims[1], 0.8, 0.5) });
    if (show(x, 'sub')) out.push({ ...txt(x, 'sub', x.c.sub, cx, x.wide ? 0.62 : 0.72, wf, 0.04), ...A('fade', 0.6, 0.7) });
    if (show(x, 'when')) out.push({ ...txt(x, 'body', `${rest.join(' · ') || x.c.when} · ${x.c.where}`, cx, x.part === 'when' ? 0.5 : x.wide ? 0.76 : 0.83, wf, 0.036, { weight: 700, italic: false }), ...A('fade', 0.6, 0.9) });
    return out;
  }),
  L('arch', 'Chapel arch', (x) => {
    const aw = Math.min(x.p.w * 0.7, x.p.h * 0.5), ah = Math.min(x.p.h * 0.8, aw * 1.45);
    const out: Layer[] = [{ ...newShape(x.p, x.d, 'arch', { name: 'Arch', x: x.p.w / 2, y: x.p.h * 0.5, w: aw, h: ah, fill: x.k.panel, opacity: Math.max(0.55, x.k.panelOpacity), stroke: x.k.accent, strokeWidth: Math.max(3, x.m * 0.006) }), ...A('rise', 0.9) }];
    const iw = (aw / x.p.w) * 0.84;
    if (show(x, 'kicker')) out.push({ ...txt(x, 'kicker', x.c.kicker, 0.5, 0.5 - (ah * 0.2) / x.p.h, iw, 0.03, {}, 3), ...A('fade', 0.6, 0.4) });
    if (show(x, 'title')) out.push({ ...txt(x, 'title', titleText(x.c), 0.5, 0.5, iw, 0.11, {}, 3), ...A('fade', 0.9, 0.5) });
    if (show(x, 'sub')) out.push({ ...txt(x, 'sub', x.c.sub, 0.5, 0.5 + (ah * 0.22) / x.p.h, iw, 0.034, {}, 3), ...A('fade', 0.7, 0.8) });
    if (show(x, 'when')) out.push({ ...txt(x, 'body', `${x.c.when}\n${x.c.where}`, 0.5, x.part === 'when' ? 0.5 : Math.min(0.95, 0.5 + ah / x.p.h / 2 + 0.06), 0.84, 0.034, { weight: 700, italic: false }, 3), ...A('fade', 0.7, 1) });
    return out;
  }),
];

// ------------------------------------------------------------------ putting it together

/** The sizes, in the order templates cycle through them. */
const FMT_ORDER = ['post', 'story', 'video', 'portrait', 'reel', 'invite', 'slide', 'flyer', 'square-video', 'cover', 'poster'];

function compose(c: Copy, layout: Layout, kit: Kit, fmtId: string): Project {
  const f = FORMATS.find((x) => x.id === fmtId)!;
  const p = newProject(f, c.title);
  const m = Math.min(f.w, f.h), wide = f.w / f.h > 1.3, tall = f.h / f.w > 1.3;
  const scene = (name: string, d: number, part: Ctx['part']) => {
    const s = newScene(name, d, kit.bg);
    s.layers = layout.build({ p: f, d, c, k: kit, m, wide, tall, part });
    if (!f.video) for (const l of s.layers) l.anim = { in: 'none', out: 'none', inDur: 0.5, outDur: 0.5 };
    return s;
  };
  if (f.video) {
    const s1 = scene('Hook', 4, 'hook'), s2 = scene('Message', 4, 'info'), s3 = scene('When & where', 5, 'when');
    s2.transition = { kind: (['fade', 'slide-left', 'zoom', 'wipe', 'iris', 'fade-white'] as const)[(c.id.length + layout.id.length) % 6]!, dur: 0.6 };
    s3.transition = { kind: (['zoom', 'fade', 'cover-up', 'blur', 'doors', 'slide-up'] as const)[(kit.id.length + c.id.length) % 6]!, dur: 0.6 };
    if (c.cat === 'Announcements' || c.cat === 'Events' || c.cat === 'Invitations') {
      const q = Math.round(m * 0.2);
      s3.layers.push({ ...newQr(f, 5, 'https://psalter-eosin.vercel.app'), x: f.w / 2, y: f.h * 0.82, w: q, h: q, start: 1.2, anim: { in: 'pop', out: 'none', inDur: 0.5, outDur: 0.4 } });
    }
    p.scenes = [s1, s2, s3];
  } else {
    p.scenes = [scene(c.title, 6, 'all')];
  }
  p.name = c.title;
  return p;
}

let cache: Template[] | undefined;
/** About 800 designs: every occasion in many layouts, styles and sizes — no two the same. */
export function designedTemplates(count = 800): Template[] {
  if (cache) return cache;
  const out: Template[] = [];
  const seen = new Set<string>();
  const nC = COPIES.length, nL = LAYOUTS.length, nK = KITS.length, nF = FMT_ORDER.length;
  for (let i = 0; out.length < count && i < count * 4; i++) {
    const r = Math.floor(i / nC);
    const c = COPIES[i % nC]!;
    const layout = LAYOUTS[(i + r * 5) % nL]!;
    const kit = KITS[(i * 7 + r * 3) % nK]!;
    // Verses and countdowns suit the quote and centred layouts best.
    const lay = c.cat === 'Verses' && r % 3 === 0 ? LAYOUTS.find((x) => x.id === 'quote')! : layout;
    const fmtId = c.id === 'countdown' || c.id === 'lyrics' ? (r % 2 ? 'video' : 'reel') : FMT_ORDER[(i * 3 + r) % nF]!;
    const id = `d-${c.id}-${lay.id}-${kit.id}-${fmtId}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const f = FORMATS.find((x) => x.id === fmtId)!;
    out.push({
      id, name: c.title, cat: c.cat, format: fmtId, light: kit.light,
      desc: `${lay.name} · ${kit.name} · ${f.name}`,
      make: () => compose(c, lay, kit, fmtId),
    });
  }
  return (cache = out);
}
export const DESIGN_KITS = KITS.map((k) => k.name);
