// Test fixture: a pastor-style PowerPoint (title slides in CAPS, lyric slides with Shift+Enter line breaks,
// one song without a title slide). Usage: node scripts/make-test-pptx.mjs out.pptx
import PptxGenJS from 'pptxgenjs';

const out = process.argv[2] ?? 'test-lineup.pptx';
const pres = new PptxGenJS();
const lyric = (lines) => {
  const s = pres.addSlide();
  s.addText(lines.map((t, i) => ({ text: t, options: { breakLine: i < lines.length - 1, softBreakBefore: false } })), { x: 0.5, y: 1, w: 9, h: 4, fontSize: 32 });
};
const title = (t) => pres.addSlide().addText(t, { x: 0.5, y: 2, w: 9, h: 1.5, fontSize: 48, bold: true });

title('GREAT IS THY FAITHFULNESS');
lyric(['Great is Thy faithfulness, O God my Father', 'There is no shadow of turning with Thee']);
lyric(['Thou changest not, Thy compassions they fail not', 'As Thou hast been Thou forever wilt be']);
lyric(['Great is Thy faithfulness, great is Thy faithfulness', 'Morning by morning new mercies I see']);
title('PURIHIN ANG PANGINOON');
lyric(['Purihin ang Panginoon, umawit ng kagalakan', 'Ikaw ang aking Diyos, ikaw ang aking buhay']);
lyric(['Sambahin ang kanyang pangalan', 'Sa buong mundo ay ipahayag']);
title('AMAZING GRACE');
lyric(['Amazing grace how sweet the sound', 'That saved a wretch like me']);
lyric(['I once was lost but now am found', 'Was blind but now I see']);

await pres.writeFile({ fileName: out });
console.log('wrote', out);
