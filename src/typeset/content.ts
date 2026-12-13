import type { BioParagraph } from './types';
import { LINKS } from '../data/links';

export const HEADLINE = "I'm Liam, a designer and developer.";

/**
 * The bio, as paragraphs of runs. Runs with an `href` are set underlined.
 *
 * TODO: the filler copy comes from the mockups and is a stand-in for the real
 * bio. Keep each link phrase as its own run so it stays a link when rewritten.
 */
export const BIO: BioParagraph[] = [
  [
    { text: 'Voluptae nat. Ectatur aut modit, velenti scimenis exped quaepudit, sitio omnimporpor acesti ' },
    { text: 'my work', href: '/work', internal: true },
    {
      text:
        ' qui aut ut la sinvell oreperum nosa volupta comnis reperru ntisquibusam lab id ut eicipsum comnient lit et, is qui cus quid et eatium, alibusa pienture que re nonseque ellum vendebit quia verovid endent pligenimus si nus, cus, quae rem laut estiatur ad que lacessi utent.',
    },
  ],
  [
    {
      text:
        'Mi, voluptatur as magnimo lorpore provit am nientureped est que inveroreium dolorectus evenihi litatem sed qui dicae officipsa sam voluption plibus prore pa dest quatatus mos et maiones equasimin netur? Qui conseque il in perrum simagniet re il in rero ',
    },
    { text: 'say hi', href: '/connect', internal: true },
    { text: ' anytime.' },
  ],
  [
    { text: 'Uciist arum, as si blab ipsum rerum ad quam lis eossusdam evel ero, and I would love ' },
    { text: 'to speak more at events about design.', href: LINKS.talk },
  ],
  [
    {
      text:
        'Officid empedis porem quam explit ullaut rescium, sinverro mod quo velit ea sinctur, quaernatur? Doluptur aborecte velicaborio cus, se verit, illaut lia de pra quatemp eribus rem imustib usant, the code lives on ',
    },
    { text: 'GitHub', href: LINKS.github },
    { text: ', volupti ipiet fugias ut quam que nonsedi tature ligent.' },
  ],
  [
    {
      text:
        'Bisi doloribus volupis aut utet quasimp orendi offic temquae nimagnatibus nihillor aut hil ipsunt, solo volut dem. Ita dolorio. Nemporum ute volor minturi onectore dolorio modis etur seriorempore nonseque pa am, sam volum aborera qui odiaes ratibus, cus estem repe duntet et explabo resedit pos vel idis ex es rem ad et omnimet volum ius aut exces duntem sument aut et eum aut exerit, ommos senimil lamusapisim conest evenis doluptas es solo que et, quam rest, te se porepresed ea nonsequatem sit et moluptias min noneces et la con restis di acessita escietur?',
    },
  ],
  [
    {
      text:
        'Hilla sundi sunt. Empore ium nimusant, as conserspient que dolore consequodi dolore nis pro el in eatem dellut volorem. Nam eicto bernam eatem. Ut aborectem il magnitas que culparumquos aut et vel il mod magnia dolector assunt doluptiurio demperum int, cuscia perio del millore volore si nam quatur aut odio enest, si nos atem fugit et ligenia si dit, ut eic tem quis expelec erchit pa quo de lia corerionest asperum.',
    },
  ],
];
