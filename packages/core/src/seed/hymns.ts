/**
 * Public-domain hymns used to seed the official library (and the offline demo).
 * Chords are written on the first verse/chorus; later verses get chords copied
 * automatically by word position (see fillChordsFromFirst).
 */
import type { SongRecord } from '../types';
import { fillChordsFromFirst, parseChordPro, serializeChordPro } from '../chordpro';

type Seed = Omit<SongRecord, 'body' | 'source' | 'updatedAt'> & { raw: string };

const SEEDS: Seed[] = [
  {
    id: 'amazing-grace',
    title: 'Amazing Grace',
    artist: 'John Newton',
    type: 'worship',
    key: 'G',
    tempo: 76,
    timeSig: '3/4',
    year: 1779,
    themes: ['Grace', 'Salvation', 'Testimony'],
    scripture: ['Ephesians 2:8-9', '1 Chronicles 17:16-17'],
    copyright: 'Public Domain',
    instruments: ['Guitar', 'Piano'],
    strumming: 'D - D U D U',
    raw: `
{verse 1}
A[G]mazing grace, how [G7]sweet the [C]sound
That [G]saved a wretch like [D]me
I [G]once was lost, but [G7]now am [C]found
Was [G]blind, but [D]now I [G]see

{verse 2}
'Twas grace that taught my heart to fear
And grace my fears relieved
How precious did that grace appear
The hour I first believed

{verse 3}
Through many dangers, toils and snares
I have already come
'Tis grace hath brought me safe thus far
And grace will lead me home

{verse 4}
When we've been there ten thousand years
Bright shining as the sun
We've no less days to sing God's praise
Than when we'd first begun
`,
  },
  {
    id: 'holy-holy-holy',
    title: 'Holy, Holy, Holy',
    artist: 'Reginald Heber',
    type: 'worship',
    key: 'D',
    tempo: 92,
    timeSig: '4/4',
    year: 1826,
    themes: ['Holiness', 'Trinity', 'Adoration'],
    scripture: ['Revelation 4:8-11', 'Isaiah 6:3'],
    copyright: 'Public Domain',
    instruments: ['Piano', 'Organ', 'Guitar'],
    raw: `
{verse 1}
[D]Holy, [Bm]holy, [G]holy! [D]Lord God Al[A]mighty!
[D]Early in the [G]morning our [D]song shall [E]rise to [A]Thee
[D]Holy, [Bm]holy, [G]holy, [D]merciful and [A]mighty!
[Bm]God in three [G]Persons, [D]blessed [A]Trin[D]ity!

{verse 2}
Holy, holy, holy! All the saints adore Thee
Casting down their golden crowns around the glassy sea
Cherubim and seraphim falling down before Thee
Which wert, and art, and evermore shalt be

{verse 3}
Holy, holy, holy! Though the darkness hide Thee
Though the eye of sinful man Thy glory may not see
Only Thou art holy; there is none beside Thee
Perfect in power, in love and purity

{verse 4}
Holy, holy, holy! Lord God Almighty!
All Thy works shall praise Thy name, in earth and sky and sea
Holy, holy, holy, merciful and mighty!
God in three Persons, blessed Trinity!
`,
  },
  {
    id: 'it-is-well',
    title: 'It Is Well With My Soul',
    artist: 'Horatio Spafford',
    type: 'worship',
    key: 'C',
    tempo: 72,
    timeSig: '4/4',
    year: 1873,
    aliases: ['When Peace Like a River'],
    themes: ['Peace', 'Trust', 'Suffering', 'Hope'],
    scripture: ['Philippians 4:7', 'Isaiah 26:3'],
    copyright: 'Public Domain',
    arrangement: 'V1, C, V2, C, V3, C, V4, C',
    instruments: ['Piano', 'Guitar'],
    raw: `
{verse 1}
When [C]peace like a [F]river at[C]tendeth my way
When [Am]sorrows like [D7]sea billows [G]roll
What[C]ever my [F]lot, Thou hast [C]taught me to [Am]say
It is [C]well, it is [G7]well with my [C]soul

{chorus}
[G]It is well [C](it is well)
[G7]With my soul [C](with my soul)
It is [F]well, it is [C]well with [G7]my [C]soul

{verse 2}
Though Satan should buffet, though trials should come
Let this blest assurance control
That Christ hath regarded my helpless estate
And hath shed His own blood for my soul

{verse 3}
My sin, oh, the bliss of this glorious thought
My sin, not in part but the whole
Is nailed to the cross, and I bear it no more
Praise the Lord, praise the Lord, O my soul

{verse 4}
And Lord, haste the day when my faith shall be sight
The clouds be rolled back as a scroll
The trump shall resound, and the Lord shall descend
Even so, it is well with my soul
`,
  },
  {
    id: 'blessed-assurance',
    title: 'Blessed Assurance',
    artist: 'Fanny Crosby',
    type: 'praise',
    key: 'D',
    tempo: 68,
    timeSig: '9/8',
    year: 1873,
    aliases: ['This Is My Story'],
    themes: ['Assurance', 'Testimony', 'Joy'],
    scripture: ['Hebrews 10:22', '1 John 5:13'],
    copyright: 'Public Domain',
    arrangement: 'V1, C, V2, C, V3, C',
    instruments: ['Piano', 'Guitar'],
    raw: `
{verse 1}
[D]Blessed as[G]surance, [D]Jesus is mine
O what a fore[E7]taste of [A]glory di[A7]vine
[D]Heir of sal[G]vation, [D]purchase of God
[G]Born of His [D]Spirit, [A7]washed in His [D]blood

{chorus}
[D]This is my story, [G]this is my [D]song
Praising my Savior [A]all the day [A7]long
[D]This is my story, [G]this is my [D]song
[G]Praising my [D]Savior [A7]all the day [D]long

{verse 2}
Perfect submission, perfect delight
Visions of rapture now burst on my sight
Angels descending bring from above
Echoes of mercy, whispers of love

{verse 3}
Perfect submission, all is at rest
I in my Savior am happy and blest
Watching and waiting, looking above
Filled with His goodness, lost in His love
`,
  },
  {
    id: 'come-thou-fount',
    title: 'Come, Thou Fount of Every Blessing',
    artist: 'Robert Robinson',
    type: 'praise',
    key: 'D',
    tempo: 90,
    timeSig: '3/4',
    year: 1758,
    aliases: ['Come Thou Fount'],
    themes: ['Grace', 'Thanksgiving', 'Surrender'],
    scripture: ['1 Samuel 7:12'],
    copyright: 'Public Domain',
    instruments: ['Guitar', 'Piano'],
    raw: `
{verse 1}
[D]Come, Thou Fount of [G]every [D]blessing
Tune my heart to [A]sing Thy [D]grace
Streams of mercy, [G]never [D]ceasing
Call for songs of [A]loudest [D]praise
[D]Teach me some me[G]lodious [D]sonnet
[Bm]Sung by flaming [A]tongues a[D]bove
Praise the mount, I'm [G]fixed up[D]on it
Mount of Thy re[A]deeming [D]love

{verse 2}
Here I raise mine Ebenezer
Hither by Thy help I'm come
And I hope, by Thy good pleasure
Safely to arrive at home
Jesus sought me when a stranger
Wandering from the fold of God
He, to rescue me from danger
Interposed His precious blood

{verse 3}
O to grace how great a debtor
Daily I'm constrained to be
Let Thy goodness, like a fetter
Bind my wandering heart to Thee
Prone to wander, Lord, I feel it
Prone to leave the God I love
Here's my heart, O take and seal it
Seal it for Thy courts above
`,
  },
  {
    id: 'doxology',
    title: 'Doxology',
    artist: 'Thomas Ken',
    type: 'praise',
    key: 'G',
    tempo: 80,
    timeSig: '4/4',
    year: 1674,
    aliases: ['Praise God From Whom All Blessings Flow', 'Old Hundredth'],
    themes: ['Thanksgiving', 'Trinity', 'Benediction'],
    scripture: ['Psalm 150:6'],
    copyright: 'Public Domain',
    instruments: ['Piano', 'Organ', 'Guitar'],
    raw: `
{verse 1}
[G]Praise God, from [D]whom all [Em]blessings [D]flow
[G]Praise Him, all [C]creatures [D]here be[G]low
[G]Praise Him a[D]bove, ye [Em]heavenly [D]host
[C]Praise Father, [G]Son, and [D]Holy [G]Ghost

{tag}
[C]A[G]men
`,
  },
  {
    id: 'joyful-joyful',
    title: 'Joyful, Joyful, We Adore Thee',
    artist: 'Henry van Dyke',
    type: 'praise',
    key: 'G',
    tempo: 104,
    timeSig: '4/4',
    year: 1907,
    aliases: ['Hymn to Joy'],
    themes: ['Joy', 'Creation', 'Adoration'],
    scripture: ['Psalm 98:4', 'Psalm 19:1'],
    copyright: 'Public Domain',
    instruments: ['Piano', 'Guitar', 'Drums', 'Bass'],
    strumming: 'D D U U D U',
    raw: `
{verse 1}
[G]Joyful, joyful, [C]we a[G]dore Thee
[G]God of glory, [D]Lord of [G]love
[G]Hearts unfold like [C]flowers be[G]fore Thee
[G]Opening to the [D]sun a[G]bove
[D]Melt the clouds of [G]sin and [D]sadness
[D]Drive the [G]dark of [D]doubt a[A]way
[G]Giver of im[C]mortal [G]gladness
[G]Fill us [C]with the [G]light [D]of [G]day

{verse 2}
All Thy works with joy surround Thee
Earth and heaven reflect Thy rays
Stars and angels sing around Thee
Center of unbroken praise
Field and forest, vale and mountain
Flowery meadow, flashing sea
Singing bird and flowing fountain
Call us to rejoice in Thee

{verse 3}
Mortals, join the mighty chorus
Which the morning stars began
Father love is reigning o'er us
Brother love binds man to man
Ever singing, march we onward
Victors in the midst of strife
Joyful music leads us sunward
In the triumph song of life
`,
  },
  {
    id: 'to-god-be-the-glory',
    title: 'To God Be the Glory',
    artist: 'Fanny Crosby',
    type: 'praise',
    key: 'G',
    tempo: 100,
    timeSig: '4/4',
    year: 1875,
    themes: ['Glory', 'Salvation', 'Praise'],
    scripture: ['John 3:16', 'Psalm 126:3'],
    copyright: 'Public Domain',
    arrangement: 'V1, C, V2, C, V3, C',
    instruments: ['Piano', 'Guitar', 'Drums', 'Bass'],
    raw: `
{verse 1}
To [G]God be the glory, great [C]things He hath [G]done
So [G]loved He the world that He [A7]gave us His [D]Son
Who [G]yielded His life an a[C]tonement for [G]sin
And [C]opened the [G]life gate that [D]all may go [G]in

{chorus}
[D]Praise the Lord, praise the Lord
[G]Let the earth hear His voice
[D]Praise the Lord, praise the Lord
[G]Let the people rejoice
O [G]come to the Father through [C]Jesus the [G]Son
And [C]give Him the [G]glory, great [D]things He hath [G]done

{verse 2}
O perfect redemption, the purchase of blood
To every believer the promise of God
The vilest offender who truly believes
That moment from Jesus a pardon receives

{verse 3}
Great things He hath taught us, great things He hath done
And great our rejoicing through Jesus the Son
But purer and higher and greater will be
Our wonder, our transport, when Jesus we see
`,
  },
  {
    id: 'be-thou-my-vision',
    title: 'Be Thou My Vision',
    artist: 'Irish traditional, tr. Mary Byrne & Eleanor Hull',
    type: 'worship',
    key: 'D',
    tempo: 84,
    timeSig: '3/4',
    year: 1912,
    themes: ['Devotion', 'Surrender', 'Wisdom'],
    scripture: ['Psalm 16:8', 'Proverbs 3:5-6'],
    copyright: 'Public Domain',
    instruments: ['Guitar', 'Piano', 'Violin'],
    raw: `
{verse 1}
[D]Be Thou my [G]Vision, O [D]Lord of my [Bm]heart
[G]Naught be all [D]else to me, [G]save that Thou [A]art
[D]Thou my best [Bm]Thought, by [G]day or by [A]night
[G]Waking or [D]sleeping, Thy [G]presence my [D]light

{verse 2}
Be Thou my Wisdom, and Thou my true Word
I ever with Thee and Thou with me, Lord
Thou my great Father, I Thy true son
Thou in me dwelling, and I with Thee one

{verse 3}
Riches I heed not, nor man's empty praise
Thou mine Inheritance, now and always
Thou and Thou only, first in my heart
High King of Heaven, my Treasure Thou art

{verse 4}
High King of Heaven, my victory won
May I reach Heaven's joys, O bright Heaven's Sun
Heart of my own heart, whatever befall
Still be my Vision, O Ruler of all
`,
  },
  {
    id: 'what-a-friend',
    title: 'What a Friend We Have in Jesus',
    artist: 'Joseph M. Scriven',
    type: 'worship',
    key: 'F',
    tempo: 76,
    timeSig: '4/4',
    year: 1855,
    themes: ['Prayer', 'Friendship', 'Comfort'],
    scripture: ['Philippians 4:6', 'John 15:15'],
    copyright: 'Public Domain',
    instruments: ['Piano', 'Guitar'],
    raw: `
{verse 1}
[F]What a Friend we [Bb]have in [F]Jesus
All our sins and [C]griefs to [F]bear
What a privilege to [Bb]carry
[F]Everything to [C]God in [F]prayer
[C]O what peace we often forfeit
[F]O what needless [G7]pain we [C]bear
[F]All because we [Bb]do not [F]carry
Everything to [C]God in [F]prayer

{verse 2}
Have we trials and temptations
Is there trouble anywhere
We should never be discouraged
Take it to the Lord in prayer
Can we find a friend so faithful
Who will all our sorrows share
Jesus knows our every weakness
Take it to the Lord in prayer

{verse 3}
Are we weak and heavy laden
Cumbered with a load of care
Precious Savior, still our refuge
Take it to the Lord in prayer
Do thy friends despise, forsake thee
Take it to the Lord in prayer
In His arms He'll take and shield thee
Thou wilt find a solace there
`,
  },
  {
    id: 'nothing-but-the-blood',
    title: 'Nothing But the Blood',
    artist: 'Robert Lowry',
    type: 'praise',
    key: 'G',
    tempo: 96,
    timeSig: '4/4',
    year: 1876,
    aliases: ['What Can Wash Away My Sin'],
    themes: ['Cross', 'Forgiveness', 'Communion'],
    scripture: ['Hebrews 9:22', '1 John 1:7'],
    copyright: 'Public Domain',
    arrangement: 'V1, C, V2, C, V3, C, V4, C',
    instruments: ['Guitar', 'Piano', 'Drums', 'Bass'],
    raw: `
{verse 1}
[G]What can wash a[C]way my [G]sin
[G]Nothing but the [D]blood of [G]Jesus
[G]What can make me [C]whole a[G]gain
[G]Nothing but the [D]blood of [G]Jesus

{chorus}
[G]Oh, precious [C]is the [G]flow
That makes me white as [D]snow
[G]No other [C]fount I [G]know
[G]Nothing but the [D]blood of [G]Jesus

{verse 2}
For my pardon this I see
Nothing but the blood of Jesus
For my cleansing this my plea
Nothing but the blood of Jesus

{verse 3}
Nothing can for sin atone
Nothing but the blood of Jesus
Naught of good that I have done
Nothing but the blood of Jesus

{verse 4}
This is all my hope and peace
Nothing but the blood of Jesus
This is all my righteousness
Nothing but the blood of Jesus
`,
  },
  {
    id: 'when-i-survey',
    title: 'When I Survey the Wondrous Cross',
    artist: 'Isaac Watts',
    type: 'worship',
    key: 'D',
    tempo: 70,
    timeSig: '4/4',
    year: 1707,
    themes: ['Cross', 'Surrender', 'Communion'],
    scripture: ['Galatians 6:14', 'Philippians 3:7-8'],
    copyright: 'Public Domain',
    instruments: ['Piano', 'Guitar', 'Organ'],
    raw: `
{verse 1}
When [D]I sur[G]vey the [D]wondrous [A]cross
On [D]which the [G]Prince of [D]glory [A]died
My [D]richest [G]gain I [D]count but [Bm]loss
And [G]pour con[D]tempt on [A]all my [D]pride

{verse 2}
Forbid it, Lord, that I should boast
Save in the death of Christ my God
All the vain things that charm me most
I sacrifice them to His blood

{verse 3}
See from His head, His hands, His feet
Sorrow and love flow mingled down
Did e'er such love and sorrow meet
Or thorns compose so rich a crown

{verse 4}
Were the whole realm of nature mine
That were a present far too small
Love so amazing, so divine
Demands my soul, my life, my all
`,
  },
];

const SEED_DATE = '2026-12-03T00:00:00.000Z';

export const SEED_SONGS: SongRecord[] = SEEDS.map(({ raw, ...s }) => ({
  ...s,
  body: serializeChordPro(fillChordsFromFirst(parseChordPro(raw)), { includeMeta: false }),
  source: 'official',
  updatedAt: SEED_DATE,
}));
