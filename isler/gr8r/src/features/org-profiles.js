import { demoIdentity } from '../data/demo-directory.mjs';
// Fictional role portraits only. Known people use initials, not fictional likenesses.
const profiles = new Map([
  // id                  name             title                         haircut     hair       skin       jacket     backdrop   detail
  ['demo-coord',      ['Kerem Erden',   'Genel Müdür',                'wave',    '#34333C', '#EAB18A', '#203752', '#92B4D7', 'tie glasses']],
  ['demo-finance',    ['Ece Alkan',     'Finans Müdürü',              'bob',     '#582D27', '#F6C3A2', '#254B50', '#93C9BE', 'earrings']],
  ['demo-franchise',  ['Baran Önder',   'Franchise Müdürü',           'crop',    '#33231F', '#CA8962', '#3A435D', '#E3B896', 'beard']],
  ['demo-hr',         ['Selin Uslu',    'İK Müdürü',                  'bun',     '#3C282D', '#E4A581', '#803B56', '#DFAABB', 'earrings glasses']],
  ['demo-reviews',    ['Aylin Demiröz', 'Müşteri Deneyimi Müdürü',    'waves',   '#8A482B', '#F8C8AA', '#34365F', '#B7A8DF', 'earrings']],
  ['demo-complaints', ['Emre Bilge',    'Müşteri İlişkileri Uzmanı',  'curls',   '#282229', '#CD8C67', '#2E6176', '#A4C9DA', 'glasses']],
  ['demo-worker',     ['Ozan Taner',    'Şube Müdürü',                'part',    '#47362F', '#DFAA82', '#254344', '#9EC6B9', 'tie beard']],
  ['demo-viewer',     ['İpek Başar',    'Şube Uzmanı',                'sweep',   '#36252A', '#EDB092', '#82472F', '#E4C39D', 'earrings']],
  ['demo-yonetici',   ['Deniz Soydan',  'Sistem Yöneticisi',          'braid',   '#28202A', '#B87758', '#493D67', '#C5B7DA', 'glasses earrings']],
  ['demo-nilufer',    ['Duru Aydın',    'Şube Müdürü',                'waves',   '#34222C', '#E6AB85', '#344967', '#9BC3CF', 'glasses earrings']],
  ['demo-osmangazi',  ['Can Aksoy',     'Şube Müdürü',                'part',    '#553021', '#F3BF95', '#553C56', '#DFB0BB', 'tie']],
  ['demo-tech-branch',    ['Arda Ilgaz',  'Ekspertiz Uzmanı',          'curls',   '#272633', '#BD7F5B', '#204C4C', '#9AC7AE', 'beard']],
  ['demo-tech-nilufer',   ['İdil Sarp',   'Ekspertiz Uzmanı',          'bun',     '#784632', '#F2BA96', '#3D5069', '#EBCA97', 'earrings']],
  ['demo-tech-osmangazi', ['Mert Özgür',  'Ekspertiz Uzmanı',          'crop',    '#382724', '#DAA77C', '#284B69', '#A8B6E6', 'glasses']],
]);

const front = {
  wave: 'M27 41Q20 29 27 19L23 19Q32 5 52 10C64 9 71 15 70 25Q74 32 68 42L64 29Q53 32 39 24Q33 28 30 40Z',
  crop: 'M27 41Q20 17 36 13Q48 7 62 14Q74 18 69 41L65 36L62 25Q49 28 34 25L31 36Z',
  part: 'M27 42Q18 19 36 13L34 10Q57 4 64 17Q75 19 68 43L65 34Q66 28 59 23Q52 30 32 29L30 37Z',
  curls: 'M27 42Q19 40 23 32Q15 25 25 21Q21 12 32 13Q35 3 44 10Q50 2 57 11Q68 7 68 18Q79 20 72 29Q76 38 68 42L63 29Q53 34 51 26Q44 33 38 25L31 31Z',
  bob: 'M24 52Q17 15 42 11Q68 6 72 30L72 57Q66 45 64 31Q52 28 44 20Q40 30 29 36Z',
  bun: 'M26 44C16 6 73 0 70 42Q61 37 54 22Q44 31 31 32Z',
  waves: 'M24 54C15 44 18 25 29 19Q40 5 54 12Q77 11 74 46L65 37Q56 31 54 21Q50 29 38 32Q26 36 24 54Z',
  sweep: 'M25 48Q14 14 43 11Q65 6 72 28L69 49Q65 36 60 24Q47 36 29 36Z',
  braid: 'M26 42Q15 23 33 15Q56 1 68 20L71 43Q66 39 64 30Q53 27 48 20Q42 29 33 30Z',
};
const back = {
  bob: 'M24 65Q13 14 42 12Q75 3 74 65Q66 73 48 71Q32 73 24 65Z',
  bun: 'M33 19C30 -3 66 -3 63 20Z',
  waves: 'M23 75C8 64 24 56 18 43Q16 10 48 13Q74 9 77 38C73 57 91 60 73 77Z',
  sweep: 'M20 76Q16 32 28 20Q42 4 63 17Q75 24 76 76Z',
  braid: 'M25 31C7 11 28 2 40 11Q49 4 58 11C74 2 90 20 71 34L72 73H24Z',
};

// A person can appear in a node and its flyout at the same time.
let serial = 0;
export function demoProfile(id) {
  const identity = demoIdentity(id);
  if (identity?.named) return { name: identity.name, title: identity.title, avatar: '' };
  const profile = profiles.get(id) || (identity && profiles.get('demo-tech-branch'));
  if (!profile) return null;
  const [legacyName, legacyTitle, cut, hair, skin, coat, backdrop, detail] = profile;
  const name = identity?.name || legacyName, title = identity?.title || legacyTitle;
  const gradient = 'org-portrait-' + ++serial;
  const avatar = `<svg width="100%" height="100%" viewBox="0 0 96 96" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
    <defs><linearGradient id="${gradient}" x2="0.85" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="${backdrop}"/></linearGradient></defs>
    <rect width="96" height="96" fill="url(#${gradient})"/>
    ${back[cut] ? `<path fill="${hair}" d="${back[cut]}"/>` : ''}
    <path fill="${coat}" d="M4 96Q6 79 21 74L39 67H57L75 74Q90 79 92 96Z"/>
    <path fill="#F7FAFF" d="M30 71L37 65H59L66 71L52 96H44Z"/>
    <path fill="#fff" opacity=".12" d="M19 76L34 67L42 96L25 82L31 79ZM77 76L62 67L54 96L71 82L65 79Z"/>
    <path fill="${skin}" d="M38 55H58V69L48 77L38 69Z"/>
    <path fill="#582A29" opacity=".23" d="M38 58H58V66L46 72L38 68Z"/>
    ${detail.includes('tie') ? '<path fill="#8A3D4E" d="M42 75H54L50 82L53 96H43L46 82Z"/>' : ''}
    <path fill="#DBE4F2" d="M37 65L48 76L40 80L32 69ZM59 65L48 76L56 80L64 69Z"/>
    <g fill="${skin}"><ellipse cx="29" cy="45" rx="5" ry="7"/><ellipse cx="67" cy="45" rx="5" ry="7"/>
      <path d="M28 37Q28 15 48 15Q68 15 68 37L66 50Q64 63 50 67H46Q32 63 30 50Z"/></g>
    <path fill="#743B31" opacity=".13" d="M53 17Q74 23 66 50Q62 65 48 67Q62 58 60 39Z"/>
    <path fill="${hair}" d="${front[cut]}"/>
    <path fill="none" stroke="#fff" stroke-width="2.8" opacity=".13" stroke-linecap="round" d="M31 23Q38 14 49 15"/>
    ${detail.includes('earrings') ? '<g fill="#FFE2A8" stroke="#AC783F" stroke-width=".6"><circle cx="28" cy="51" r="2.4"/><circle cx="68" cy="51" r="2.4"/></g>' : ''}
    ${detail.includes('beard') ? `<path fill="${hair}" opacity=".92" d="M29 42Q31 52 39 54Q48 50 57 54Q64 52 67 42Q69 64 50 68H46Q28 64 29 42ZM39 56Q48 64 57 56Q48 54 39 56Z" fill-rule="evenodd"/>` : ''}
    <g fill="none" stroke-linecap="round">
      <path stroke="${hair}" stroke-width="2.2" d="M34 38Q38 35 43 37M53 37Q58 35 62 38"/>
      <path stroke="#71372F" opacity=".38" stroke-width="1.6" d="M48 44L46 50L49 51"/>
      <path stroke="#863B3A" stroke-width="2" d="M42 56Q48 60 54 56"/>
    </g>
    <g fill="#29202A"><ellipse cx="39" cy="43" rx="2.1" ry="2.5"/><ellipse cx="57" cy="43" rx="2.1" ry="2.5"/></g>
    ${detail.includes('glasses') ? '<g fill="none" stroke="#263343" stroke-width="1.8"><rect x="31" y="39" width="15" height="10" rx="4"/><rect x="50" y="39" width="15" height="10" rx="4"/><path d="M46 42H50M27 40L31 41M65 41L69 40"/></g>' : ''}
  </svg>`;
  return { name, title, avatar };
}
