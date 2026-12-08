// Original Sproto Fighter projectile art. Cells are 96 px on an eight-column sheet.
(function (root) {
'use strict';
// Each entry gives fighterId:cell. Signature shots also carry the two source signature indices.
const byShape = {
  scrap: `dumpstar:0`,
  referenceB: `sproto3106:1`,
  brokenHeart: `vamp:2`,
  signature: `guest09:3:8:8 rivet:5:0:0 rune:34:5:5 guest08:149:7:7 guest14:152:13:13 nick:156:22:6 erik:159:25:9 bimba:160:26:10
    gpm:161:27:11 leviosa:162:28:12 lifeisameme:163:29:13 rlarsson:165:31:15 blorfo:166:32:0 freshprince:168:34:2
    mlk:169:35:3 sproto102:170:36:4 sproto215:171:37:5 sproto313:172:39:7 sproto763:174:42:10 sproto818:175:43:11
    sproto831:176:44:12 sproto834:177:46:14 sproto837:178:47:15 sproto865:179:48:0 sproto943:180:49:1
    sproto999:181:50:2 sproto1011:182:51:3 sproto1093:183:52:4 sproto1187:184:53:5 sproto1335:185:54:6
    sproto1345:186:55:7 sproto1414:187:56:8 sproto1477:188:57:9 sproto1668:190:61:13 sproto1815:191:62:14
    sproto1870:192:63:15 sproto2101:193:66:2 sproto2177:194:67:3 sproto2322:195:69:5 sproto2381:196:71:7
    sproto2569:198:73:9 sproto2789:200:75:11 sproto2884:201:76:12 sproto3215:203:80:0 vaudream:204:83:3
    uncmasterflex:205:84:4 urmometh:207:87:7 chaton:208:88:8 loadthebags:209:89:9 captainhowdy:211:91:11
    sprotosales:212:92:12 sprog:213:93:13 jasper:214:94:14 aaron:215:95:15 brainsprot:216:96:0 sober:217:98:2
    olnoname:218:100:4 greatcharly:219:101:5 duo:268:21:5 sproto282:269:38:6 sproto704:270:41:9 sproto832:271:45:13
    sproto1499:272:58:10 sproto1625:273:60:12 sproto2010:274:64:0 sproto2075:275:65:1 sproto2210:276:68:4
    sproto2344:277:70:6 sproto3181:278:79:15 sproto3224:279:81:1 sproto3235:280:82:2 gryph:281:85:5 godmod3d:282:97:1
    nosmileclown:283:99:3`,
  gift: `guest10:4`,
  ring: `corn:6 pilgrim:28 satoshi:220 sprotopotamus:135 benjamin:226 wifebeater:11 aleksander:232 sproteth:27
    danocrypto:235 nomis:223 saburdo:221 stoto:221 tdeth:246 melo:231 wireitwell:220 cryptoviking420:250
    onememeaday:252 croy:254 veryseriousinvestor:230 johnson:241 otorps:223 isaac:247 dollarbitcoin:26
    cryptorizzler:259 homosproto:253 slabcorn:6 sprotopia:260 laserbach:220 sprotomidnightfx:164 cantankerous:233
    yusuf:257 jameskaminski:136`,
  pixel: `forchaneth:7 spunow:7 sirdidit:7 wyrmblvnt:7 chonky:7 osho:7`,
  spark: `lilgoldied:11 sprotocius:25 seph0x:26 reverend:164 xav:227 pinewaffle:228 moonshiller:231 realityarchitect:233
    clobrwn:238 hermionemichelleamyrose:240 chrisfowler:235 micsash:246 jayquant:249 crippledlover:6 cam:222
    indiapolice:256 tingsmol:240 familywagon:235 feistyboi:26 durlan:261 bigal:225 teahupoo:253 np:249 lestrange:252
    freedfrida:263 mildtacos:238 d86:259 autistophrenicsprotagonist:228 bobdobbs:251 86gwei:257 zakarum:242`,
  orb: `tradertimmy:27 prim:225 emix:28 rainman:229 godether:25 mrgoldrobe:234 ciphersproto:242 fplgremlin:25
    giavannykitchens:28 renzo:35 bidnehhh:226 zippy:242 frej:227 drzmoody:232 janitor:234 glow:257 marfrog:259
    crumpleii:258 godsson:255 obamasega420:232 accidentallyrich:261`,
  pumpkin: `zephyr:29`,
  egg: `vela:30`,
  boulder: `bront:31`,
  acid: `crapto:32`,
  seven: `alpha777:33`,
  prism: `anni:35 cyberviber:135 thesprotowholivedeth:136 thxobama:164 xalt:221 willuminati:223 maxbiggums:27 fiatfudder:230
    pongohpos10i:241 ceo:226 aktree-reborn:245 degenpress:247 bs9090eth:248 pr0lificeth:222 sprotomichaelsaylor:251
    usedtowels:253 stonkyleg69:255 agentsproto:231 loqi:258 berserk:260 mikemike:248 cryptomonger:254 pars:250
    cryptobartender:233 contresens:35 sprotosurvivor:228 sprotolg:229 gluttony:256 sidelinereferee:263 bgbadger:239`,
  serpent: `guest13:36`,
  mindBeam: `mox:137`,
  drop: `guest07:148 herbpowell:148 mrhorsemeat:148 vicoo:148 kern:148 cryptoboy:148 sweatpantstrust:148 zudi:148`,
  heart: `guest11:150`,
  coin: `guest12:151 potocaicai:222 sirbitcoin:239 julian:225 razz:229 kerrieanne:227 slakesly:245 zebracorn:252`,
  chain: `mandela:153`,
  rock: `bigswole:154`,
  paw: `nate:155`,
  eyeLaser: `captain:157 theo:237`,
  joint: `highsproto:158`,
  chadCoin: `michael:167`,
  painting: `sproto651:173`,
  yellowEight: `sproto1601:189`,
  miniSproto: `sproto2531:197`,
  sun: `sproto2616:199`,
  pelvicStream: `sproto3152:202`,
  ethereum: `vitaliketh:206`,
  retain: `sisma:210`,
  skullBones: `pirate:224`,
  darkRing: `buddhashadow:236`,
  arrow: `rmacpdx:243 spruto:243 rektina:243 davidcd:243 infinitysplitter:243 bitcoind1rk:243`,
  needle: `azkarah:244 ghostsprotocol:244 samixsproto:244 hdizzy:244 felixsprotoarc:244 twinnyneutron:244`,
  lowerTorsoBolt: `lowernipple:262`,
  catToss: `stonedalabamahuman:264`,
  twin: `zepump:12 peterpan:12 solanadelray-duo:12`,
};
// Animated shots are keyed by the first atlas cell. Repeated indices preserve frame holds.
const flight = {
  7: [7,8,9,10],
  36: [36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,
    61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76,77,78,79,80,81,82,83,84,85,
    86,87,88,89,90,91,92,93,94,95,96,97,98,99,100,101,55,56,57,58,59,60,61,102,103,
    104,105,106,107,108,109,110,111,112,113,114,75,76,115,116,117,118,119,120,121,84,85,122,123,124,
    125,126,127,128,129,130,131,132,133,134],
  137: [137,138,139,140,141,142,140,143,144,145,146,147],
  264: [264,265,266,267],
  12: [12,13,14,15,15,16,14,13,12,17,18,19,19,18,20,21,22,23,16,15,15,16,14,22,24,
    17,18,19,19,18,17,24,22,14,16,15,15,16,23,22,21,20,18,19,19,18,17,12,13,14,
    16,15,15,14,13,12,21,20,19,19,18,20,21,12,23,16,15,15,16,14,13,24,17,18,19,
    19,18,17,24,22,23,16,15,15,16,23,22,24,20,18,19,19,18,17,24,13,14,16,15,15,
    14,23,12,21,20,18,19,19,20,21],
};
const overrides = {
  dumpstar: {size: 35},
  sproto3106: {aim: false, size: 35},
  vamp: {size: 35},
  guest09: {size: 35},
  rivet: {size: 35},
  sproto1011: {size: 41},
  captainhowdy: {size: 40},
  guest10: {size: 35},
  vela: {spin: 8.4},
  anni: {size: 34},
  theo: {aim: false, mirrorX: true},
  highsproto: {wobble: [0.15,19.2]},
  michael: {spin: 5.4},
  sproto1601: {aim: false, wobble: [0.12,14.4]},
  sproto2531: {aim: false, mirrorX: true},
  sproto2616: {spin: 3.3},
  vitaliketh: {aim: false, spin: 6.6},
  sisma: {aim: false, size: 47},
  pirate: {spin: 11.4},
  buddhashadow: {spin: 2.7},
  stonedalabamahuman: {frameMs: 66.66666666666667, aim: false, mirrorX: true},
  'solanadelray-duo': {size: 41},
};
const registry = {};
for (const [shape, members] of Object.entries(byShape)) {
  for (const member of members.split(/\s+/)) {
    const [id, cell, ...signature] = member.split(':');
    registry[id] = {
      frames: flight[cell] || [Number(cell)], frameMs: 1000 / 60, aim: true, spin: 0, size: 38,
      sourceShape: [shape, ...signature].join(':'), ...overrides[id],
    };
  }
}
root.CoopFighterProjectiles = registry;
})(window);
