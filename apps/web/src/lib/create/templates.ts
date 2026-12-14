/** Ready-made starting points for church videos, invitations and graphics. */
import { defaultParams } from '../loops';
import { FORMATS, newProject, newQr, newScene, newShape, newText, type AnimIn, type Layer, type Project, type SceneBg } from './model';

const loopBg = (id: string, dim = 0.15): SceneBg => ({ kind: 'loop', id, params: defaultParams(id), dim });
const fmt = (id: string) => FORMATS.find((f) => f.id === id)!;

export type TemplateCat = 'Invitations' | 'Events' | 'Worship' | 'Sermons' | 'Verses' | 'Announcements' | 'Celebrations' | 'Holidays' | 'Countdowns';
export const TEMPLATE_CATS: TemplateCat[] = ['Invitations', 'Events', 'Worship', 'Sermons', 'Verses', 'Announcements', 'Celebrations', 'Holidays', 'Countdowns'];

export interface Template {
  id: string;
  name: string;
  desc: string;
  format: string;
  cat: TemplateCat;
  /** Made on a light background (dark text): takes the light colour themes. */
  light?: boolean;
  make: () => Project;
}
const still = (p: Project) => { for (const s of p.scenes) for (const l of s.layers) l.anim = { in: 'none', out: 'none', inDur: 0.5, outDur: 0.5 }; return p; };
const A = (i: AnimIn, o: AnimIn = 'fade', inDur = 0.7): Layer['anim'] => ({ in: i, out: o, inDur, outDur: 0.4 });

export const TEMPLATES: Template[] = [
  {
    id: 'invite-video', name: 'Invitation video', desc: '3 scenes: invite, event details, where and when', format: 'video', cat: 'Invitations',
    make: () => {
      const p = newProject(fmt('video'), 'Invitation video');
      const s1 = newScene('Invite', 4, loopBg('heaven-rays'));
      s1.layers = [
        newText(p, 4, { name: 'Small title', text: "YOU'RE INVITED", y: 400, size: 64, weight: 600, letterSpacing: 40, color: '#F5E6C8', anim: { in: 'fade', out: 'fade', inDur: 0.8, outDur: 0.5 } }),
        newText(p, 4, { name: 'Title', text: 'Worship Night', y: 560, h: 220, size: 180, font: 'Lora', weight: 600, effect: 'lift', effectAmount: 60, anim: { in: 'rise', out: 'fade', inDur: 1, outDur: 0.5 }, start: 0.3 }),
      ];
      const s2 = newScene('Details', 4, loopBg('bokeh-rise'));
      s2.layers = [
        newShape(p, 4, 'rect', { name: 'Card', w: 1300, h: 520, fill: '#000000', radius: 40, opacity: 0.45, anim: { in: 'zoom-in', out: 'fade', inDur: 0.6, outDur: 0.5 } }),
        newText(p, 4, { name: 'Line 1', text: 'An evening of praise, prayer and fellowship', y: 470, size: 64, weight: 500, font: 'Lora', italic: true, anim: { in: 'fade', out: 'fade', inDur: 0.8, outDur: 0.4 }, start: 0.2 }),
        newText(p, 4, { name: 'Line 2', text: 'Everyone is welcome!', y: 620, size: 96, weight: 800, color: '#FFD66B', effect: 'neon', effectColor: '#FF9F1C', effectAmount: 40, anim: { in: 'pop', out: 'fade', inDur: 0.6, outDur: 0.4 }, start: 0.8 }),
      ];
      const s3 = newScene('When & where', 5, loopBg('cross-light', 0.35));
      s3.transition = { kind: 'zoom', dur: 0.7 };
      s3.layers = [
        newText(p, 5, { name: 'Date', text: 'FRIDAY · 7:00 PM', y: 330, size: 110, weight: 800, anim: { in: 'slide-up', out: 'none', inDur: 0.7, outDur: 0.4 } }),
        newText(p, 5, { name: 'Place', text: 'Main Sanctuary', y: 480, size: 72, weight: 500, color: '#F5E6C8', anim: { in: 'fade', out: 'none', inDur: 0.8, outDur: 0.4 }, start: 0.4 }),
        { ...newQr(p, 5, 'https://psalter-eosin.vercel.app'), y: 790, w: 300, h: 300, anim: { in: 'pop', out: 'none', inDur: 0.6, outDur: 0.4 }, start: 0.9 },
      ];
      p.scenes = [s1, s2, s3];
      return p;
    },
  },
  {
    id: 'reel-invite', name: 'Event reel', desc: 'Vertical invite for TikTok, Reels and Stories', format: 'reel', cat: 'Events',
    make: () => {
      const p = newProject(fmt('reel'), 'Event reel');
      const s1 = newScene('Hook', 3, loopBg('stage-beams'));
      s1.layers = [newText(p, 3, { name: 'Hook', text: 'THIS SUNDAY', y: 820, w: 960, h: 420, size: 190, weight: 900, font: 'Arial Black', effect: 'glitch', effectColor: '#2EF2FF', effectAmount: 50, anim: { in: 'pop', out: 'fade', inDur: 0.5, outDur: 0.4 } })];
      const s2 = newScene('Event', 4, loopBg('pulse-rings'));
      s2.layers = [
        newText(p, 4, { name: 'Event', text: 'Youth Night', y: 760, w: 960, h: 300, size: 170, font: 'Lora', weight: 700, effect: 'neon', effectColor: '#FF2E97', effectAmount: 60, anim: { in: 'zoom-out', out: 'fade', inDur: 0.7, outDur: 0.4 } }),
        newText(p, 4, { name: 'Time', text: '6 PM · Bring a friend!', y: 1020, w: 960, h: 140, size: 72, weight: 600, effect: 'pill', effectColor: '#FF2E97', anim: { in: 'rise', out: 'fade', inDur: 0.6, outDur: 0.4 }, start: 0.5 }),
      ];
      const s3 = newScene('See you', 3, loopBg('confetti'));
      s3.layers = [newText(p, 3, { name: 'Outro', text: 'See you there!', y: 900, w: 960, h: 300, size: 140, weight: 800, anim: { in: 'typewriter', out: 'none', inDur: 1.2, outDur: 0.4 } })];
      p.scenes = [s1, s2, s3];
      return p;
    },
  },
  {
    id: 'invite-card', name: 'Invitation card', desc: 'Printable 5×7 invitation (wedding, dedication, anniversary)', format: 'invite', cat: 'Invitations', light: true,
    make: () => {
      const p = newProject(fmt('invite'), 'Invitation card');
      const s = p.scenes[0]!;
      s.name = 'Card';
      s.background = { kind: 'gradient', from: '#FFFDF7', to: '#F3E9D2', angle: 160 };
      s.layers = [
        newShape(p, 6, 'rect', { name: 'Frame', w: 1340, h: 1940, fill: '', stroke: '#C9A54C', strokeWidth: 6, radius: 24 }),
        newText(p, 6, { name: 'Intro', text: 'Together with their families', y: 420, size: 54, font: 'Lora', italic: true, weight: 400, color: '#6B5A3A' }),
        newText(p, 6, { name: 'Names', text: 'Anna & Mark', y: 700, h: 300, size: 150, font: 'Lora', weight: 600, color: '#2C2418' }),
        newShape(p, 6, 'line', { name: 'Divider', y: 900, w: 420, h: 20, stroke: '#C9A54C', strokeWidth: 4 }),
        newText(p, 6, { name: 'Invite', text: 'request the honour of your presence\nat the celebration of their marriage', y: 1100, h: 220, size: 58, font: 'Lora', weight: 400, color: '#4A3E2A', lineHeight: 1.4 }),
        newText(p, 6, { name: 'Date', text: 'SATURDAY, JUNE 12 · 2:00 PM', y: 1380, size: 56, weight: 700, color: '#2C2418', letterSpacing: 12 }),
        newText(p, 6, { name: 'Place', text: 'Grace Community Church', y: 1480, size: 54, font: 'Lora', weight: 500, color: '#6B5A3A' }),
        { ...newQr(p, 6, 'RSVP'), name: 'RSVP QR', y: 1760, w: 220, h: 220, color: '#2C2418', bg: '' },
      ];
      for (const l of s.layers) l.anim = { in: 'none', out: 'none', inDur: 0.5, outDur: 0.5 };
      return p;
    },
  },
  {
    id: 'announcement', name: 'Sunday announcement', desc: 'Square post for Facebook and Instagram', format: 'post', cat: 'Announcements',
    make: () => {
      const p = newProject(fmt('post'), 'Sunday announcement');
      const s = p.scenes[0]!;
      s.background = loopBg('glory-clouds', 0.3);
      s.layers = [
        newText(p, 6, { name: 'Kicker', text: 'JOIN US THIS SUNDAY', y: 300, size: 52, weight: 700, letterSpacing: 30, color: '#FFD66B' }),
        newText(p, 6, { name: 'Title', text: 'Family Service', y: 470, h: 240, size: 130, font: 'Lora', weight: 700, effect: 'shadow', effectAmount: 50 }),
        newText(p, 6, { name: 'Time', text: '9:00 AM & 11:00 AM', y: 700, size: 64, weight: 600, effect: 'pill', effectColor: '#0B1530', effectAmount: 50 }),
      ];
      for (const l of s.layers) l.anim = { in: 'fade', out: 'none', inDur: 0.6, outDur: 0.5 };
      return p;
    },
  },
  {
    id: 'flyer', name: 'Event flyer', desc: 'A5 flyer to print or post', format: 'flyer', cat: 'Events',
    make: () => {
      const p = newProject(fmt('flyer'), 'Event flyer');
      const s = p.scenes[0]!;
      s.background = { kind: 'gradient', from: '#14233D', to: '#3B1C5A', angle: 170 };
      s.layers = [
        newShape(p, 6, 'ellipse', { name: 'Glow', y: 900, w: 1500, h: 1500, fill: '#7B5CFF', fill2: '#14233D', opacity: 0.45 }),
        newText(p, 6, { name: 'Kicker', text: 'YOUTH CONFERENCE', y: 520, size: 90, weight: 700, letterSpacing: 25, color: '#FFD66B' }),
        newText(p, 6, { name: 'Title', text: 'ON FIRE', y: 900, w: 1600, h: 480, size: 380, font: 'Arial Black', weight: 900, effect: 'neon', effectColor: '#FF5A1F', effectAmount: 70, curve: 18 }),
        newText(p, 6, { name: 'Verse', text: '"Never be lacking in zeal" · Romans 12:11', y: 1300, size: 64, font: 'Lora', italic: true, weight: 400 }),
        newShape(p, 6, 'rect', { name: 'Bar', y: 1800, w: 1400, h: 300, fill: '#FFFFFF', radius: 30, opacity: 0.1 }),
        newText(p, 6, { name: 'Details', text: 'MARCH 21–23 · MAIN HALL\nRegister at the welcome desk', y: 1800, h: 260, size: 74, weight: 700, lineHeight: 1.35 }),
      ];
      for (const l of s.layers) l.anim = { in: 'none', out: 'none', inDur: 0.5, outDur: 0.5 };
      return p;
    },
  },
  {
    id: 'sermon-series', name: 'Sermon series title', desc: 'Title slide for a sermon series', format: 'slide', cat: 'Sermons',
    make: () => {
      const p = newProject(fmt('slide'), 'Sermon series');
      const s = p.scenes[0]!;
      s.background = loopBg('light-shafts', 0.35);
      s.layers = [
        newText(p, 6, { name: 'Series', text: 'A NEW SERMON SERIES', y: 330, size: 48, weight: 700, letterSpacing: 40, color: '#FFD66B', anim: A('fade') }),
        newText(p, 6, { name: 'Title', text: 'Unshakable', y: 520, h: 260, size: 220, font: 'Lora', weight: 700, effect: 'lift', effectAmount: 70, anim: A('rise', 'fade', 1) }),
        newShape(p, 6, 'line', { name: 'Divider', y: 690, w: 360, h: 20, stroke: '#FFD66B', strokeWidth: 5, anim: A('wipe') }),
        newText(p, 6, { name: 'Text', text: 'Hebrews 12:28', y: 780, size: 60, font: 'Lora', italic: true, weight: 400, color: '#F5E6C8', anim: A('fade'), start: 0.4 }),
      ];
      return p;
    },
  },
  {
    id: 'verse-post', name: 'Bible verse post', desc: 'A verse to share on social media', format: 'post', cat: 'Verses',
    make: () => {
      const p = newProject(fmt('post'), 'Bible verse');
      const s = p.scenes[0]!;
      s.background = loopBg('glory-clouds', 0.45);
      s.layers = [
        newShape(p, 6, 'star', { name: 'Mark', y: 230, w: 70, h: 70, fill: '#FFD66B', sides: 8 }),
        newText(p, 6, { name: 'Verse', text: '"The Lord is my shepherd;\nI shall not want."', y: 520, h: 360, size: 82, font: 'Lora', italic: true, weight: 500, lineHeight: 1.3, effect: 'shadow', effectAmount: 40 }),
        newText(p, 6, { name: 'Reference', text: 'PSALM 23:1', y: 800, size: 44, weight: 700, letterSpacing: 30, color: '#FFD66B' }),
      ];
      return still(p);
    },
  },
  {
    id: 'countdown', name: 'Service countdown', desc: 'A 5-4-3-2-1 countdown before the service starts', format: 'video', cat: 'Countdowns',
    make: () => {
      const p = newProject(fmt('video'), 'Countdown');
      p.scenes = [5, 4, 3, 2, 1].map((n) => {
        const sc = newScene(String(n), 1, loopBg('pulse-rings', 0.25));
        sc.transition = { kind: 'zoom', dur: 0.25 };
        sc.layers = [
          newText(p, 1, { name: 'Number', text: String(n), y: 540, h: 520, size: 460, font: 'Arial Black', weight: 900, effect: 'neon', effectColor: '#1FA2FF', effectAmount: 60, anim: A('pop', 'none', 0.35) }),
          newText(p, 1, { name: 'Label', text: 'SERVICE STARTS IN', y: 190, size: 44, weight: 700, letterSpacing: 30, color: '#BFDBFE', anim: A('none', 'none') }),
        ];
        return sc;
      });
      const end = newScene('Welcome', 4, loopBg('heaven-rays', 0.2));
      end.transition = { kind: 'fade-white', dur: 0.6 };
      end.layers = [newText(p, 4, { name: 'Welcome', text: 'Welcome Home', y: 540, h: 260, size: 190, font: 'Lora', weight: 700, effect: 'lift', effectAmount: 60, anim: A('rise', 'fade', 1) })];
      p.scenes.push(end);
      return p;
    },
  },
  {
    id: 'birthday', name: 'Birthday greeting', desc: 'Happy birthday post for a member or pastor', format: 'post', cat: 'Celebrations',
    make: () => {
      const p = newProject(fmt('post'), 'Birthday greeting');
      const s = p.scenes[0]!;
      s.background = loopBg('balloons', 0.1);
      s.layers = [
        newText(p, 6, { name: 'Title', text: 'Happy Birthday', y: 400, h: 220, size: 140, font: 'Lora', weight: 700, effect: 'lift', effectAmount: 60, anim: A('pop') }),
        newText(p, 6, { name: 'Name', text: 'PASTOR JOHN', y: 570, size: 70, weight: 800, letterSpacing: 20, effect: 'pill', effectColor: '#FF5C8A', anim: A('rise'), start: 0.3 }),
        newText(p, 6, { name: 'Verse', text: '"This is the day the Lord has made" · Psalm 118:24', y: 760, w: 900, h: 140, size: 40, font: 'Lora', italic: true, weight: 400, anim: A('fade'), start: 0.6 }),
      ];
      return p;
    },
  },
  {
    id: 'christmas-reel', name: 'Christmas service reel', desc: 'Vertical Christmas invitation', format: 'reel', cat: 'Holidays',
    make: () => {
      const p = newProject(fmt('reel'), 'Christmas reel');
      const s1 = newScene('Merry Christmas', 4, loopBg('silent-night', 0.1));
      s1.layers = [
        newShape(p, 4, 'star', { name: 'Star', y: 520, w: 180, h: 180, fill: '#FFF1C1', fill2: '#D4A64A', sides: 8, anim: A('zoom-in') }),
        newText(p, 4, { name: 'Title', text: 'Merry\nChristmas', y: 900, w: 960, h: 520, size: 190, font: 'Lora', weight: 700, lineHeight: 1.05, effect: 'lift', effectAmount: 60, anim: A('rise', 'fade', 1) }),
      ];
      const s2 = newScene('Service', 4, loopBg('christmas-lights', 0.35));
      s2.layers = [
        newText(p, 4, { name: 'Invite', text: 'JOIN US FOR', y: 700, size: 60, weight: 700, letterSpacing: 30, color: '#FFD66B', anim: A('fade') }),
        newText(p, 4, { name: 'Event', text: 'Candlelight Service', y: 900, w: 960, h: 340, size: 130, font: 'Lora', weight: 700, anim: A('slide-up'), start: 0.3 }),
        newText(p, 4, { name: 'Time', text: 'DEC 24 · 7 PM', y: 1150, size: 72, weight: 800, effect: 'pill', effectColor: '#D7263D', anim: A('pop'), start: 0.7 }),
      ];
      p.scenes = [s1, s2];
      return p;
    },
  },
  {
    id: 'prayer-card', name: 'Prayer card', desc: 'A prayer or devotion for the feed', format: 'portrait', cat: 'Verses',
    make: () => {
      const p = newProject(fmt('portrait'), 'Prayer card');
      const s = p.scenes[0]!;
      s.background = loopBg('holy-glow', 0.35);
      s.layers = [
        newText(p, 6, { name: 'Kicker', text: 'TODAY\'S PRAYER', y: 260, size: 44, weight: 700, letterSpacing: 30, color: '#FFD66B' }),
        newText(p, 6, { name: 'Prayer', text: 'Lord, give me a quiet heart\nthat trusts You in every step.', y: 640, w: 900, h: 420, size: 76, font: 'Lora', weight: 500, lineHeight: 1.35 }),
        newText(p, 6, { name: 'Amen', text: 'Amen.', y: 990, size: 64, font: 'Lora', italic: true, weight: 500, color: '#F5E6C8' }),
      ];
      return still(p);
    },
  },
  {
    id: 'youth-story', name: 'Youth night story', desc: 'Bright story graphic for the youth', format: 'story', cat: 'Events',
    make: () => {
      const p = newProject(fmt('story'), 'Youth night');
      const s = p.scenes[0]!;
      s.background = loopBg('youth-neon', 0.15);
      s.layers = [
        newText(p, 6, { name: 'Kicker', text: 'FRIDAY NIGHT', y: 560, size: 70, weight: 800, letterSpacing: 30, color: '#2EF2FF' }),
        newText(p, 6, { name: 'Title', text: 'YOUTH\nNIGHT', y: 880, w: 1000, h: 520, size: 230, font: 'Arial Black', weight: 900, lineHeight: 0.95, effect: 'glitch', effectColor: '#FF2E97', effectAmount: 50 }),
        newText(p, 6, { name: 'Details', text: 'Games · Worship · Food', y: 1230, size: 60, weight: 600 }),
        newText(p, 6, { name: 'Time', text: '6:30 PM · CHURCH HALL', y: 1400, size: 56, weight: 800, effect: 'pill', effectColor: '#FF2E97' }),
      ];
      return still(p);
    },
  },
  {
    id: 'thank-you', name: 'Thank you video', desc: 'Short square video to thank volunteers or givers', format: 'square-video', cat: 'Celebrations',
    make: () => {
      const p = newProject(fmt('square-video'), 'Thank you');
      const s1 = newScene('Thank you', 4, loopBg('bokeh-rise', 0.2));
      s1.layers = [newText(p, 4, { name: 'Title', text: 'Thank You!', y: 500, h: 240, size: 170, font: 'Lora', weight: 700, effect: 'lift', effectAmount: 60, anim: A('pop') })];
      const s2 = newScene('Message', 4, loopBg('bokeh-rise', 0.35));
      s2.layers = [newText(p, 4, { name: 'Message', text: 'To every volunteer who\nserves with joy', y: 540, w: 900, h: 300, size: 76, weight: 600, lineHeight: 1.3, anim: A('typewriter', 'fade', 1.4) })];
      p.scenes = [s1, s2];
      return p;
    },
  },
  {
    id: 'easter-video', name: 'Easter video', desc: 'He is risen: Easter service video', format: 'video', cat: 'Holidays',
    make: () => {
      const p = newProject(fmt('video'), 'Easter');
      const s1 = newScene('He is risen', 4, loopBg('easter-dawn', 0.1));
      s1.layers = [
        newText(p, 4, { name: 'Title', text: 'HE IS RISEN', y: 480, h: 240, size: 190, font: 'Lora', weight: 700, letterSpacing: 10, effect: 'lift', effectAmount: 70, anim: A('rise', 'fade', 1.2) }),
        newText(p, 4, { name: 'Verse', text: 'Matthew 28:6', y: 650, size: 60, font: 'Lora', italic: true, weight: 400, color: '#FFF1C1', anim: A('fade'), start: 0.8 }),
      ];
      const s2 = newScene('Service', 4, loopBg('cross-light', 0.3));
      s2.transition = { kind: 'fade-white', dur: 0.8 };
      s2.layers = [
        newText(p, 4, { name: 'Event', text: 'Easter Sunday Service', y: 470, size: 120, weight: 800, anim: A('slide-up') }),
        newText(p, 4, { name: 'Time', text: '8 AM · 10 AM · 12 NN', y: 620, size: 66, weight: 600, color: '#FFD66B', anim: A('fade'), start: 0.4 }),
      ];
      p.scenes = [s1, s2];
      return p;
    },
  },
  {
    id: 'wedding-invite', name: 'Wedding invitation', desc: 'Floral printable wedding invitation', format: 'invite', cat: 'Invitations', light: true,
    make: () => {
      const p = newProject(fmt('invite'), 'Wedding invitation');
      const s = p.scenes[0]!;
      s.background = { kind: 'gradient', from: '#FFFFFF', to: '#F6E7EA', angle: 160 };
      s.layers = [
        newShape(p, 6, 'sprig', { name: 'Leaves left', x: 260, y: 300, w: 220, h: 400, rotation: -35, fill: '#9CAF88', sides: 7 }),
        newShape(p, 6, 'sprig', { name: 'Leaves right', x: 1240, y: 300, w: 220, h: 400, rotation: 35, fill: '#9CAF88', sides: 7 }),
        newShape(p, 6, 'rose', { name: 'Rose', x: 750, y: 300, w: 220, h: 220, fill: '#F4B6C2', fill2: '#E86A92' }),
        newText(p, 6, { name: 'Intro', text: 'Please join us for the wedding of', y: 620, size: 52, font: 'Lora', italic: true, weight: 400, color: '#7A5560' }),
        newText(p, 6, { name: 'Names', text: 'Grace\n&\nDaniel', y: 960, h: 560, size: 170, font: 'Lora', weight: 600, lineHeight: 1.05, color: '#3A1F27' }),
        newText(p, 6, { name: 'Date', text: 'SATURDAY · MAY 16 · 3 PM', y: 1340, size: 52, weight: 700, letterSpacing: 14, color: '#3A1F27' }),
        newText(p, 6, { name: 'Place', text: 'Hope Fellowship Chapel', y: 1440, size: 54, font: 'Lora', weight: 500, color: '#7A5560' }),
        newShape(p, 6, 'leaf', { name: 'Leaf', y: 1640, w: 60, h: 110, fill: '#9CAF88', rotation: 90 }),
        newText(p, 6, { name: 'RSVP', text: 'Kindly reply by April 30', y: 1780, size: 44, font: 'Lora', italic: true, weight: 400, color: '#7A5560' }),
      ];
      return still(p);
    },
  },
  {
    id: 'worship-lyrics', name: 'Worship lyrics', desc: 'Lyric slides over moving backgrounds', format: 'video', cat: 'Worship',
    make: () => {
      const p = newProject(fmt('video'), 'Worship lyrics');
      const lines = ['Holy, holy, holy\nLord God Almighty', 'Early in the morning\nour song shall rise to Thee', 'Holy, holy, holy\nmerciful and mighty'];
      p.scenes = lines.map((t, i) => {
        const sc = newScene(`Verse ${i + 1}`, 6, loopBg('aurora-veil', 0.35));
        sc.layers = [newText(p, 6, { name: 'Lyrics', text: t, y: 540, w: 1700, h: 360, size: 110, weight: 700, lineHeight: 1.25, effect: 'shadow', effectAmount: 60, anim: A('fade', 'fade', 0.8) })];
        return sc;
      });
      return p;
    },
  },
  {
    id: 'baptism', name: 'Baptism celebration', desc: 'Celebrate new believers', format: 'post', cat: 'Celebrations',
    make: () => {
      const p = newProject(fmt('post'), 'Baptism');
      const s = p.scenes[0]!;
      s.background = loopBg('baptism-waters', 0.2);
      s.layers = [
        newShape(p, 6, 'dove', { name: 'Dove', y: 280, w: 200, h: 140, fill: '#FFFFFF' }),
        newText(p, 6, { name: 'Title', text: 'Baptism Sunday', y: 500, h: 220, size: 120, font: 'Lora', weight: 700, effect: 'lift', effectAmount: 60 }),
        newText(p, 6, { name: 'Verse', text: 'New life in Christ · 2 Corinthians 5:17', y: 650, size: 44, font: 'Lora', italic: true, weight: 400 }),
        newText(p, 6, { name: 'Date', text: 'THIS SUNDAY · 10 AM', y: 820, size: 56, weight: 800, effect: 'pill', effectColor: '#1FA2FF' }),
      ];
      return still(p);
    },
  },
  {
    id: 'church-cover', name: 'Church page cover', desc: 'Facebook page cover', format: 'cover', cat: 'Announcements',
    make: () => {
      const p = newProject(fmt('cover'), 'Page cover');
      const s = p.scenes[0]!;
      s.background = loopBg('mountain-majesty', 0.3);
      s.layers = [
        newText(p, 6, { name: 'Name', text: 'Grace Community Church', y: 260, w: 1500, h: 160, size: 110, font: 'Lora', weight: 700, effect: 'shadow', effectAmount: 60 }),
        newText(p, 6, { name: 'Times', text: 'SUNDAYS · 9 AM & 11 AM · EVERYONE WELCOME', y: 400, w: 1500, size: 40, weight: 700, letterSpacing: 16, color: '#FFD66B' }),
      ];
      return still(p);
    },
  },
  {
    id: 'welcome-slide', name: 'Welcome slide', desc: 'Welcome screen for the projector', format: 'slide', cat: 'Announcements',
    make: () => {
      const p = newProject(fmt('slide'), 'Welcome slide');
      const s = p.scenes[0]!;
      s.background = loopBg('colour-haze', 0.3);
      s.layers = [
        newText(p, 6, { name: 'Kicker', text: 'GOOD MORNING', y: 380, size: 56, weight: 700, letterSpacing: 40, color: '#FFD66B', anim: A('fade') }),
        newText(p, 6, { name: 'Title', text: 'Welcome Home', y: 540, h: 240, size: 200, font: 'Lora', weight: 700, effect: 'lift', effectAmount: 60, anim: A('rise', 'fade', 1) }),
        newText(p, 6, { name: 'Note', text: 'We are so glad you are here', y: 700, size: 60, font: 'Lora', italic: true, weight: 400, anim: A('fade'), start: 0.5 }),
      ];
      return p;
    },
  },
];
