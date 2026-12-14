# Fighter variable table (rows 9 and 10)

Generated from `public/js/manifest.js`, `public/assets/fighters/<id>/native.json` and `tools/native-roster.json` at `main` 8bbf425, and checked against Sproto Fighter `public/fighters/pose-atlas.json` at its `origin/main` 3ec67bce. **None of the clips listed here exists upstream either**, so every one is new art (draw it for Sproto Fighter and re-import; see [fighters.md](fighters.md)).

Use one row per chat. `{FIGHTER_ID}`, `{FIGHTER_NAME}`, `{ACCENT}` and `{SOURCE_ID}` fill the templates in [fighters.md](fighters.md). The accent is the roster health/name colour, not body paint: the body colours come from the attached frames. Images = one T-pose sheet plus the clip sheets (dash, jump, airKick, cast, recoil: 1 each; heavy, ranged, special: 2 each).

Reference files for every row (attach all three):

- `public/assets/fighters/{FIGHTER_ID}/native-0.webp` (full-resolution frames; crop the guard pose, frame 0 in `native.json`, if the page is busy)
- `public/assets/fighters/{FIGHTER_ID}/atlas.webp` (64 px compact atlas, the whole pose set)
- Sproto Fighter `public/fighters/poses/{SOURCE_ID}/` guard and attack frames (256x256, anchor [112,210]), when that checkout is available

## Row 9: native single fighters (183 fighters, 542 missing clips, 948 images including 183 T-pose sheets)

| Fighter id | Source id | Name | Accent | Missing clips | Images |
| --- | --- | --- | --- | --- | --- |
| `mox` | `mox` | Yannix | `#a49eff` | ranged | 3 |
| `guest07` | `guest07` | Juicy | `#c3d3df` | dash, jump, airKick, heavy, ranged, cast, recoil, special | 12 |
| `guest08` | `guest08` | Yoyo | `#accdbf` | dash, jump, airKick, heavy, cast, recoil, special | 10 |
| `guest11` | `guest11` | Chode Adoration | `#b8bedb` | dash, jump, airKick, heavy, ranged, cast, recoil, special | 12 |
| `guest12` | `guest12` | $Bitcoin Obama | `#c4d5b5` | dash, jump, airKick, heavy, ranged, cast, recoil, special | 12 |
| `guest14` | `guest14` | Virtuagram | `#becfce` | dash, jump, airKick, heavy, cast, recoil, special | 10 |
| `mandela` | `mandela` | Bitcoin Mandela | `#5288ef` | dash, jump, airKick, heavy, ranged, cast, recoil, special | 12 |
| `bigswole` | `bigswole` | Big Swole | `#4395fb` | dash, jump, airKick, heavy, ranged, cast, recoil, special | 12 |
| `nate` | `nate` | Little Foot Nate | `#97aee7` | dash, jump, airKick, heavy, ranged, cast, recoil, special | 12 |
| `nick` | `nick` | Nick | `#3158ee` | dash, jump, airKick, heavy | 6 |
| `captain` | `captain` | Yelnacio Globulous | `#ef473b` | dash, jump, airKick, heavy, ranged | 8 |
| `highsproto` | `highsproto` | High Sproto | `#79a9e8` | dash, jump, airKick, heavy, ranged | 8 |
| `erik` | `erik` | Erik Stevens | `#f0c94d` | dash, jump, airKick, heavy | 6 |
| `bimba` | `bimba` | BIMBA | `#ffd637` | dash, jump, airKick, heavy | 6 |
| `gpm` | `gpm` | GPM | `#f9da38` | dash, jump, airKick, heavy | 6 |
| `leviosa` | `leviosa` | Bitcoinium Leviosa | `#ffed48` | dash, jump, airKick, heavy | 6 |
| `lifeisameme` | `lifeisameme` | Lifeisameme | `#ffe841` | dash, jump, airKick, heavy | 6 |
| `thxobama` | `thxobama` | thxObama | `#f5d83c` | dash, jump, airKick, heavy, ranged | 8 |
| `rlarsson` | `rlarsson` | rlarsson.eth | `#f4df4f` | dash, jump, airKick, heavy | 6 |
| `blorfo` | `blorfo` | Blorfo | `#4658ef` | dash, jump, airKick, heavy | 6 |
| `michael` | `michael` | Michael D. Sproto - Chad Dev | `#fff5d4` | dash, jump, airKick, heavy, ranged | 8 |
| `freshprince` | `freshprince` | FreshPrinceOfBellend | `#ffe963` | dash, jump, airKick, heavy | 6 |
| `mlk` | `mlk` | Bitcoin MLK | `#c1a0ff` | dash, jump, airKick, heavy | 6 |
| `sproto102` | `sproto102` | Collector | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `sproto215` | `sproto215` | Muzzle | `#b59aff` | dash, jump, airKick, heavy | 6 |
| `sproto313` | `sproto313` | duality | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `sproto651` | `sproto651` | Sproto Picasso | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `sproto763` | `sproto763` | Snarf | `#ff655e` | dash, jump, airKick, heavy | 6 |
| `sproto818` | `sproto818` | lab experiment | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `sproto831` | `sproto831` | The Villain | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `sproto834` | `sproto834` | Sproto #834 | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `sproto837` | `sproto837` | Bitcoin Robin Williams | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `sproto865` | `sproto865` | Artdude | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `sproto943` | `sproto943` | Artchick | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `sproto999` | `sproto999` | 999 | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `sproto1011` | `sproto1011` | Sir Sproto | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `sproto1093` | `sproto1093` | GodsSon | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `sproto1187` | `sproto1187` | Dad | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `sproto1335` | `sproto1335` | Crackhead | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `sproto1345` | `sproto1345` | whale head | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `sproto1414` | `sproto1414` | Chiller | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `sproto1477` | `sproto1477` | Stalker | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `sproto1601` | `sproto1601` | 888 | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `sproto1668` | `sproto1668` | Goldie | `#ffe168` | dash, jump, airKick, heavy | 6 |
| `sproto1815` | `sproto1815` | Jessica | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `sproto2101` | `sproto2101` | The Jay | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `sproto2177` | `sproto2177` | Spronic | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `sproto2322` | `sproto2322` | Whitey | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `sproto2381` | `sproto2381` | 𝒮𝗉𝗋𝗈𝗋𝖺𝖾𝗆𝗈𝗇 | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `sproto2531` | `sproto2531` | Sproto Gremlin | `#60aaff` | dash, jump, airKick, heavy, ranged | 8 |
| `sproto2569` | `sproto2569` | Clownie | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `sproto2616` | `sproto2616` | sun god | `#60aaff` | dash, jump, airKick, heavy, ranged | 8 |
| `sproto2789` | `sproto2789` | retainer | `#b59aff` | dash, jump, airKick, heavy | 6 |
| `sproto2884` | `sproto2884` | Sprite | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `sproto3152` | `sproto3152` | Pissing Sproto | `#b59aff` | dash, jump, airKick, heavy, ranged | 8 |
| `sproto3215` | `sproto3215` | Captain Green | `#ffe168` | dash, jump, airKick, heavy | 6 |
| `uncmasterflex` | `uncmasterflex` | UNC Master Flex | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `vitaliketh` | `vitaliketh` | vitalik.eth | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `urmometh` | `urmometh` | urmom.eth | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `chaton` | `chaton` | Chaton von Sproto | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `loadthebags` | `loadthebags` | LoadTheBags | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `sisma` | `sisma` | SISMA | `#60aaff` | dash, jump, airKick, heavy, ranged | 8 |
| `captainhowdy` | `captainhowdy` | Captain Howdy | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `sprotosales` | `sprotosales` | Sproto Sales | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `sprog` | `sprog` | Sprog | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `jasper` | `jasper` | Jasper | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `aaron` | `aaron` | Aaron | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `brainsprot` | `brainsprot` | Brain Sprot | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `sober` | `sober` | Sober | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `olnoname` | `olnoname` | ol’ no name | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `greatcharly` | `greatcharly` | Great Charly.eth | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `satoshi` | `satoshi` | Satoshi Sprototo | `#ffd347` | dash, jump, airKick, heavy | 6 |
| `xalt` | `xalt` | Xalt | `#ff655b` | dash, jump, airKick, heavy | 6 |
| `potocaicai` | `potocaicai` | Poto Cai Cai | `#ffe85b` | dash, jump, airKick, heavy | 6 |
| `reverend` | `reverend` | Reverend Cloud | `#ffdf39` | dash, jump, airKick, heavy, ranged | 8 |
| `sprotopotamus` | `sprotopotamus` | Sprotopotamus | `#ffdf39` | dash, jump, airKick, heavy, ranged | 8 |
| `willuminati` | `willuminati` | WILLUMINATI | `#ffe227` | dash, jump, airKick, heavy, ranged | 8 |
| `pirate` | `pirate` | P/ RATΞ | `#fff1b8` | dash, jump, airKick, heavy, ranged | 8 |
| `prim` | `prim` | prim | `#ffdf41` | dash, jump, airKick, heavy, ranged | 8 |
| `benjamin` | `benjamin` | Benjamin Button | `#ffe14d` | dash, jump, airKick, heavy, ranged | 8 |
| `maxbiggums` | `maxbiggums` | Max Biggums | `#ffe14d` | dash, jump, airKick, heavy, ranged | 8 |
| `xav` | `xav` | Xav | `#ffe33d` | dash, jump, airKick, heavy, ranged | 8 |
| `emix` | `emix` | 0xEmix0 | `#ffdd38` | dash, jump, airKick, heavy, ranged | 8 |
| `pinewaffle` | `pinewaffle` | pinewaffle | `#ffe64d` | dash, jump, airKick, heavy, ranged | 8 |
| `rainman` | `rainman` | Rainman_four20 | `#ffdf42` | dash, jump, airKick, heavy, ranged | 8 |
| `wifebeater` | `wifebeater` | wifebeater.eth | `#ffe341` | dash, jump, airKick, heavy, ranged | 8 |
| `fiatfudder` | `fiatfudder` | FIAT FUDDER | `#ffe441` | dash, jump, airKick, heavy, ranged | 8 |
| `moonshiller` | `moonshiller` | MoonShiller | `#e43b32` | dash, jump, airKick, heavy, ranged | 8 |
| `godether` | `godether` | GodEther.eth | `#ffe141` | dash, jump, airKick, heavy, ranged | 8 |
| `aleksander` | `aleksander` | Aleksander | `#ffe341` | dash, jump, airKick, heavy, ranged | 8 |
| `realityarchitect` | `realityarchitect` | RealityArchitect.eth | `#ffe147` | dash, jump, airKick, heavy, ranged | 8 |
| `mrgoldrobe` | `mrgoldrobe` | MrGoldRobe.eth | `#ffe14c` | dash, jump, airKick, heavy, ranged | 8 |
| `sproteth` | `sproteth` | sprot.eth | `#ffe34d` | dash, jump, airKick, heavy | 6 |
| `danocrypto` | `danocrypto` | Dano Crypto | `#f5dd44` | dash, jump, airKick, heavy | 6 |
| `buddhashadow` | `buddhashadow` | SPROTO BUDDHA (Shadow Mode) | `#ffe238` | dash, jump, airKick, heavy | 6 |
| `nomis` | `nomis` | nomis | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `clobrwn` | `clobrwn` | CloBrwn | `#ee5151` | dash, jump, airKick, heavy | 6 |
| `sirbitcoin` | `sirbitcoin` | sir bitcoin | `#a995ff` | dash, jump, airKick, heavy | 6 |
| `saburdo` | `saburdo` | saburdo | `#60aaff` | dash, jump, airKick, heavy | 6 |
| `hermionemichelleamyrose` | `hermionemichelleamyrose` | HermioneMichelleAmyRose | `#ee5151` | dash, jump, airKick, heavy | 6 |
| `pongohpos10i` | `pongohpos10i` | Pongo HPOS10I | `#ffdf50` | dash, jump, airKick, heavy | 6 |
| `julian` | `julian` | JULIAN | `#a995ff` | dash, jump, airKick, heavy | 6 |
| `stoto` | `stoto` | stoto | `#f5d941` | ranged | 3 |
| `herbpowell` | `herbpowell` | Herb Powell | `#f64a3f` | ranged | 3 |
| `sirdidit` | `sirdidit` | sirdidit | `#ffcc35` | ranged | 3 |
| `ceo` | `ceo` | CEO | `#a8b0ff` | ranged | 3 |
| `ciphersproto` | `ciphersproto` | Cipher Sproto | `#53c7f1` | ranged | 3 |
| `rmacpdx` | `rmacpdx` | RMacPDX | `#79b4ff` | ranged | 3 |
| `azkarah` | `azkarah` | Azkarah | `#f0a6df` | ranged | 3 |
| `mrhorsemeat` | `mrhorsemeat` | Mr. Horse Meat | `#f64a3f` | ranged | 3 |
| `wyrmblvnt` | `wyrmblvnt` | wyrmblvnt | `#ffcc35` | ranged | 3 |
| `aktree-reborn` | `aktree` | Ak Tree | `#a8b0ff` | ranged | 3 |
| `fplgremlin` | `fplgremlin` | FPL Gremlin | `#53c7f1` | ranged | 3 |
| `chrisfowler` | `chrisfowler` | Chris Fowler | `#fd8758` | ranged | 3 |
| `spruto` | `spruto` | Spruto | `#79b4ff` | ranged | 3 |
| `ghostsprotocol` | `ghostsprotocol` | ghost sprotocol | `#f0a6df` | ranged | 3 |
| `tdeth` | `tdeth` | TD.eth | `#f5d941` | ranged | 3 |
| `vicoo` | `vicoo` | sprotolicious | `#f64a3f` | ranged | 3 |
| `chonky` | `chonky` | Chonky | `#ffcc35` | ranged | 3 |
| `degenpress` | `degenpress` | degenpress.base.eth | `#a8b0ff` | ranged | 3 |
| `giavannykitchens` | `giavannykitchens` | Giavanny Kitchens | `#53c7f1` | ranged | 3 |
| `rektina` | `rektina` | rektina | `#79b4ff` | ranged | 3 |
| `melo` | `melo` | melo | `#f5d941` | ranged | 3 |
| `kern` | `kern` | Kern | `#f64a3f` | ranged | 3 |
| `bs9090eth` | `bs9090eth` | bs9090.eth | `#a8b0ff` | ranged | 3 |
| `renzo` | `renzo` | RENZO | `#53c7f1` | ranged | 3 |
| `micsash` | `micsash` | Micsash __/acc | `#fd8758` | ranged | 3 |
| `davidcd` | `davidcd` | (Da,vid) DC | `#79b4ff` | ranged | 3 |
| `samixsproto` | `samixsproto` | samiXsproto | `#f0a6df` | ranged | 3 |
| `wireitwell` | `wireitwell` | _wireitwell_ | `#f5d941` | ranged | 3 |
| `cryptoboy` | `cryptoboy` | CryptoBoy | `#f64a3f` | ranged | 3 |
| `osho` | `osho` | Osho | `#ffcc35` | ranged | 3 |
| `pr0lificeth` | `pr0lificeth` | Pr0lific.eth | `#a8b0ff` | ranged | 3 |
| `bidnehhh` | `bidnehhh` | Bidnehhh | `#53c7f1` | ranged | 3 |
| `jayquant` | `jayquant` | JayQuant | `#fd8758` | ranged | 3 |
| `infinitysplitter` | `infinitysplitter` | infinitysplitter | `#79b4ff` | ranged | 3 |
| `hdizzy` | `hdizzy` | HDIZZY ~ 197 IQ | `#f0a6df` | ranged | 3 |
| `cryptoviking420` | `cryptoviking420` | 420cryptoviking | `#f5d941` | ranged | 3 |
| `sweatpantstrust` | `sweatpantstrust` | in sweatpants we trust | `#f64a3f` | ranged | 3 |
| `sprotomichaelsaylor` | `sprotomichaelsaylor` | SprotoMichaelSaylor | `#a8b0ff` | ranged | 3 |
| `zippy` | `zippy` | zippy | `#53c7f1` | ranged | 3 |
| `bitcoind1rk` | `bitcoind1rk` | BITCOIN D1RK D1GGLER | `#79b4ff` | ranged | 3 |
| `felixsprotoarc` | `felixsprotoarc` | felix (sproto arc) | `#f0a6df` | ranged | 3 |
| `onememeaday` | `onememeaday` | 1 meme a day til $10 | `#f5d941` | ranged | 3 |
| `zudi` | `zudi` | Zudi | `#f64a3f` | ranged | 3 |
| `frej` | `frej` | FREJ | `#ffde38` | ranged | 3 |
| `crippledlover` | `crippledlover` | Crippled lover | `#ff575a` | ranged | 3 |
| `usedtowels` | `usedtowels` | usedtowels | `#ffde38` | ranged | 3 |
| `drzmoody` | `drzmoody` | DrZMoody | `#ff575a` | ranged | 3 |
| `cam` | `cam` | Cam | `#5cb3ff` | ranged | 3 |
| `croy` | `croy` | Croy | `#ffde38` | ranged | 3 |
| `stonkyleg69` | `stonkyleg69` | StonkyLeg69 | `#ff575a` | ranged | 3 |
| `janitor` | `janitor` | Janitor | `#5cb3ff` | ranged | 3 |
| `indiapolice` | `indiapolice` | IndiaPolice | `#ffde38` | ranged | 3 |
| `veryseriousinvestor` | `veryseriousinvestor` | veryseriousinvestor | `#ff575a` | ranged | 3 |
| `agentsproto` | `agentsproto` | Agent SPROTO | `#5cb3ff` | ranged | 3 |
| `glow` | `glow` | glow | `#ffde38` | ranged | 3 |
| `tingsmol` | `tingsmol` | tingsmol | `#ff575a` | ranged | 3 |
| `johnson` | `johnson` | Johnson | `#5cb3ff` | ranged | 3 |
| `loqi` | `loqi` | loqi | `#ffde38` | ranged | 3 |
| `marfrog` | `marfrog` | MarFrog | `#ff575a` | ranged | 3 |
| `familywagon` | `familywagon` | familywagon.eth | `#5cb3ff` | ranged | 3 |
| `otorps` | `otorps` | Otorps | `#ffde38` | ranged | 3 |
| `berserk` | `berserk` | 𝔅𝔢𝔯𝔰𝔢𝔯𝔎 | `#ff575a` | ranged | 3 |
| `crumpleii` | `crumpleii` | c𝘙𝘶𝘮ple 𝐈𝐈 | `#5cb3ff` | ranged | 3 |
| `feistyboi` | `feistyboi` | Feisty boi | `#ffde38` | ranged | 3 |
| `isaac` | `isaac` | Isaac | `#ff575a` | ranged | 3 |
| `mikemike` | `mikemike` | Mike Mike | `#5cb3ff` | ranged | 3 |
| `godsson` | `godsson` | GodsSon | `#ffde38` | ranged | 3 |
| `durlan` | `durlan` | Durlan | `#ff575a` | ranged | 3 |
| `dollarbitcoin` | `dollarbitcoin` | $Bitcoin | `#5cb3ff` | ranged | 3 |
| `lowernipple` | `lowernipple` | SPROTO | `#ffde38` | ranged | 3 |
| `obamasega420` | `obamasega420` | YES_WE_CAN_OBAMASEGA_420 | `#ff575a` | ranged | 3 |
| `bigal` | `bigal` | Big al | `#5cb3ff` | ranged | 3 |
| `cryptorizzler` | `cryptorizzler` | CryptoRizzler | `#ffde38` | ranged | 3 |
| `cryptomonger` | `cryptomonger` | Crypto Monger | `#ff575a` | ranged | 3 |
| `teahupoo` | `teahupoo` | 0xTeahupoo | `#ffde38` | ranged | 3 |
| `homosproto` | `homosproto` | I Am Homo Sproto | `#ff575a` | ranged | 3 |
| `pars` | `pars` | PARS SPRO TOTO | `#5cb3ff` | ranged | 3 |
| `accidentallyrich` | `accidentallyrich` | AccidentallyRich.eth | `#ffde38` | ranged | 3 |
| `np` | `np` | NP | `#ff575a` | ranged | 3 |
| `slabcorn` | `slabcorn` | Slabcorn | `#5cb3ff` | ranged | 3 |
| `stonedalabamahuman` | `stonedalabamahuman` | StonedAlabamaHuman | `#bd173a` | ranged | 3 |

## Row 10: returning (legacy) fighters

Legacy frames are 128x128 cells in `public/assets/fighters/<id>/detail-N.webp` (2048x256 pages, 16 columns x 2 rows) with the foot point below. Fighters marked `cell: 64` in the manifest also keep a 64 px `atlas.webp`. Their clips live in the pinned `public/js/manifest.js`. Clip lengths proposed here copy the lengths the other legacy fighters already use (cast 4, recoil 3, special 4, dash 3, jump 4, heavy 5, airKick 4). The six original fighters also have 128x128 source poses in `art/fighter-poses/<id>/NN.png` (attach `00.png`, the guard).

| Fighter id | Name | Accent | Foot in the 128x128 frame | Missing clips (new art) | Death frames unplayed (code only) | Images |
| --- | --- | --- | --- | --- | --- | --- |
| `sproto3106` | Sproto Sheriff | `#ff655e` | [56, 105] | dash, jump, airKick, heavy | no | 5 |
| `vamp` | VAMP | `#5b83f4` | [66, 105] | dash, jump, airKick, heavy | no | 5 |
| `guest09` | Red Kev | `#ff5a5a` | [60, 105] | dash, jump, airKick, heavy | no | 5 |
| `guest10` | Sprotel Bitcoin | `#d9ccaa` | [60, 105] | dash, jump, airKick, heavy | no | 5 |
| `rivet` | Golden Sproto | `#ffda55` | [60, 105] | dash, jump, airKick, heavy | no | 5 |
| `dumpstar` | Dumpstar | `#77a9ff` | [57, 105] | cast, recoil, special, dash, jump, airKick, heavy | no | 8 |
| `zephyr` | Halloween 2008 | `#ffa74f` | [64, 108] | cast, recoil, special, dash, jump, airKick, heavy | yes | 8 |
| `vela` | Morelight | `#6ba9ff` | [64, 108] | dash, jump, airKick, heavy | yes | 5 |
| `bront` | Fat Head Dave | `#ed9471` | [64, 108] | cast, recoil, special, dash, jump, airKick, heavy | yes | 8 |
| `crapto` | Crapto | `#d1a86c` | [64, 108] | cast, recoil, special, dash, jump, airKick, heavy | yes | 8 |
| `alpha777` | Alpha 777 | `#98aa6c` | [64, 108] | cast, recoil, special, dash, jump, airKick, heavy | yes | 8 |
| `rune` | Bongraker | `#f1b2d6` | [64, 108] | cast, recoil, special, dash, jump, airKick, heavy | yes | 8 |
| `anni` | ANNI niM.A.T. | `#ff4a39` | [64, 108] | dash, jump, airKick, heavy | yes | 5 |
| `cyberviber` | cyberviber | `#ffce32` | [64, 108] | dash, jump, airKick, heavy | yes | 5 |
| `guest13` | Jahon | `#d6c3ad` | [64, 108] | cast, recoil, special, dash, jump, airKick, heavy | yes | 8 |
| `thesprotowholivedeth` | thesprotowholived.eth | `#ffdf50` | [64, 108] | dash, jump, airKick, heavy | yes | 5 |

Row 10 total: 101 images (one T-pose sheet per fighter that needs new art, one sheet per clip).
