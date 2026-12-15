// Sound definitions for Sproto-Coop-Battle: one row per non-music sound id.
// build-sound-manifest.mjs turns these into docs/audio/prompts.json (generation prompts) and
// public/audio/sound_manifest.json (runtime manifest). Music and stingers live in
// docs/audio/prompts.music.json.
//
// Row: [id, group, durationSeconds, prompt-or-null(existing), triggers, options]
//   group: ui | player | enemy | boss | bar | world | ambience
//   options: { variants, alt: {n: prompt}, addVariants, variantPrompt: [..], fallback, gainDb, priority, maxInstances, pitchJitter, scope, influence,
//              loop, status, kind, tag:false, notes }
//   variants: N    -> takes <id>_01.._0N; take n uses alt[n] when given, else the row prompt.
//   addVariants: K -> keeps <id> as take 1 (pilot or already generated) and adds <id>_02..; take n
//                     uses variantPrompt[n-2]. Every take has its own prompt wording, so no prompt
//                     is ever generated twice.
export const STYLE_TAG = 'retro arcade style, punchy, slightly crunchy';
export const UI_TAG = 'retro game interface';

export const GROUP_DEFAULTS = {
  ui:       { bus: 'ui',       group: 'ui',     priority: 20, maxInstances: 2, pitchJitter: 0,    scope: 'boot',        influence: 0.7, kind: 'ui' },
  player:   { bus: 'sfx',      group: 'player', priority: 70, maxInstances: 4, pitchJitter: 0.03, scope: 'boot',        influence: 0.6, kind: 'sfx' },
  enemy:    { bus: 'sfx',      group: 'enemy',  priority: 50, maxInstances: 4, pitchJitter: 0.05, scope: 'boot',        influence: 0.6, kind: 'sfx' },
  world:    { bus: 'sfx',      group: 'world',  priority: 40, maxInstances: 2, pitchJitter: 0.02, scope: 'boot',        influence: 0.6, kind: 'sfx' },
  boss:     { bus: 'sfx',      group: 'boss',   priority: 90, maxInstances: 2, pitchJitter: 0.03, scope: 'boss:shared', influence: 0.5, kind: 'sfx' },
  bar:      { bus: 'sfx',      group: 'boss',   priority: 90, maxInstances: 3, pitchJitter: 0.04, scope: 'boss:12',     influence: 0.5, kind: 'sfx' },
  ambience: { bus: 'ambience', group: 'ambience', priority: 10, maxInstances: 1, pitchJitter: 0,  scope: 'level',       influence: 0.3, kind: 'ambience', loop: true },
};

export const SOUNDS = [
  // ---------------- UI ----------------
  ['ui_move', 'ui', 0.5, 'Soft short menu cursor tick, tiny clean digital blip', ['ui:move'], { fallback: 'menu', gainDb: -4, maxInstances: 1 }],
  ['ui_confirm', 'ui', 0.5, null, ['ui:confirm'], { status: 'existing', fallback: 'menu' }],
  ['ui_back', 'ui', 0.5, 'Menu back button blip, short descending two-tone digital click', ['ui:back'], { fallback: 'menu' }],
  ['ui_error', 'ui', 0.5, 'Menu error buzz, short low double buzz, denied', ['ui:error'], { fallback: 'hurt' }],
  ['ui_toggle', 'ui', 0.5, 'Switch toggle click, crisp click with a tiny rising chirp', ['ui:toggle'], { fallback: 'menu' }],
  ['ui_page', 'ui', 0.5, 'Page flip, quick soft swish with a small digital tick', ['ui:page'], { fallback: 'menu' }],
  ['ui_pause', 'ui', 0.6, 'Pause menu opening, soft low whoosh with a muted click', ['ui:pause'], { fallback: 'menu' }],
  ['ui_join', 'ui', 0.8, 'Player joined chime, bright rising three-note arpeggio', ['ui:join', 'derive:seat_join'], { fallback: 'join' }],
  ['ui_leave', 'ui', 0.6, 'Player left tone, soft descending two-note blip', ['ui:leave', 'derive:seat_leave'], { fallback: 'menu' }],
  ['ui_connect', 'ui', 1.0, 'Online connected chime, warm rising synth tone with a soft sparkle', ['ui:connect'], {}],
  ['ui_disconnect', 'ui', 1.0, 'Connection lost tone, falling glitchy synth blip with a burst of static', ['ui:disconnect', 'ui:reconnecting'], {}],
  ['ui_type', 'ui', 0.5, 'Single keyboard key press, tiny crisp plastic click', ['ui:type'], { gainDb: -6, maxInstances: 2 }],
  ['ui_dialogue_blip', 'ui', 0.5, 'Dialogue text blip, short soft square-wave beep', ['ui:dialogue'], { gainDb: -6, maxInstances: 1 }],
  ['ui_unlock', 'ui', 1.5, 'Unlock reward jingle, sparkly rising chime with a bright shimmer', ['ui:unlock', 'ui:relic'], {}],
  ['ui_new_best', 'ui', 1.5, 'New high score jingle, quick bright ascending arpeggio ending in a sparkle', ['ui:new_best'], {}],
  ['ui_payout_coin', 'ui', 1.0, 'Prize payout, cascade of small coins clinking into a metal tray', ['ui:payout'], {}],
  ['ui_boot', 'ui', 1.2, 'Boot-up chime, soft warm synth swell ending in a clean digital ping', ['ui:boot'], {}],

  // ---------------- Player: movement ----------------
  ['sfx_player_step', 'player', 0.5, 'Single light sneaker footstep on hard pavement, short soft scuff', ['derive:footstep'], { variants: 4, alt: { 4: 'Single sneaker footstep on concrete, light rubber tap with a soft scrape' }, gainDb: -12, pitchJitter: 0.06, maxInstances: 4, priority: 30 }],
  ['sfx_player_jump', 'player', 0.5, 'Quick jump takeoff, short springy whoosh', ['ev:jump'], { fallback: 'jump', gainDb: -4 }],
  ['sfx_player_land', 'player', 0.5, 'Landing on hard ground, short low thud with a light dusty scuff', ['derive:land'], { variants: 3, alt: { 3: 'Feet landing after a jump, quick muffled thump with a gritty crunch' }, gainDb: -6, pitchJitter: 0.06 }],
  ['sfx_player_dash', 'player', 0.5, 'Fast dash, short sharp air whoosh with a sneaker skid', ['derive:dash'], { fallback: 'jump' }],

  // ---------------- Player: melee whooshes by swing family ----------------
  ['sfx_player_swing', 'player', 0.5, null, ['ev:swing'], { status: 'existing', fallback: 'swing', addVariants: 3, variantPrompt: ['Quick melee whoosh through the air, short punchy swipe', 'Fast arm swipe, crisp airy whoosh with a slight rising tail', 'Snappy short swing whoosh, tight and dry'], pitchJitter: 0.06, notes: 'generic whoosh: dash attack, air kick, launcher, grab' }],
  ['sfx_swing_cut', 'player', 0.5, 'Fast blade swing, thin sharp airy swish', ['derive:swing_cut'], { variants: 4, alt: { 3: 'Sword slash through the air, crisp metallic swish', 4: 'Quick katana swipe, thin whistling swoosh' }, fallback: 'swing', pitchJitter: 0.06 }],
  ['sfx_swing_weight', 'player', 0.6, 'Heavy weapon swing, deep slow whoosh of displaced air', ['derive:swing_weight'], { variants: 4, alt: { 3: 'Big hammer swing, heavy rumbling whoosh', 4: 'Massive axe swing, slow deep swoosh with a low growl of air' }, fallback: 'swing', pitchJitter: 0.06 }],
  ['sfx_swing_turn', 'player', 0.5, 'Staff twirl, spinning whooshing air', ['derive:swing_turn'], { variants: 4, alt: { 3: 'Spinning staff whirl, rapid fluttering whoosh', 4: 'Twirling pole weapon, quick double swish' }, fallback: 'swing', pitchJitter: 0.06 }],
  ['sfx_swing_thrust', 'player', 0.5, 'Quick spear thrust, short sharp stabbing whoosh', ['derive:swing_thrust'], { addVariants: 2, variantPrompt: ['Spear lunge, fast piercing air stab', 'Lance poke, short tight whoosh with a sharp tip'], fallback: 'swing', pitchJitter: 0.06 }],

  // ---------------- Player: impacts ----------------
  ['sfx_player_punch_hit', 'player', 0.6, null, ['ev:hit', 'derive:knee'], { status: 'existing', fallback: 'hit', pitchJitter: 0.06, addVariants: 3, variantPrompt: ['Fist smacking a body, short punchy thud with a crisp slap', 'Hard punch connecting, dense low whack with a crunchy edge', 'Quick jab impact, tight snappy thump'], notes: 'generic contact; knee strike' }],
  ['sfx_hit_cut', 'player', 0.5, 'Blade slash hitting a body, sharp slice with a meaty thwack', ['derive:hit_cut'], { variants: 4, alt: { 3: 'Sword cutting into an enemy, slicing swipe with a fleshy smack', 4: 'Sharp blade strike on a target, quick slash with a crunchy chop' }, fallback: 'hit', pitchJitter: 0.06 }],
  ['sfx_hit_blunt', 'player', 0.6, 'Heavy blunt weapon striking a body, deep crunchy thud', ['derive:hit_blunt'], { variants: 4, alt: { 3: 'Hammer smashing into a body, heavy bassy whump with crunch', 4: 'Club bashing a target, thick dull thwack with a gritty crack' }, fallback: 'hit', pitchJitter: 0.06 }],
  ['sfx_hit_finisher', 'player', 0.8, 'Powerful finishing blow, big crunchy smack with a bassy boom', ['derive:finisher', 'derive:launcher'], { addVariants: 1, variantPrompt: ['Massive final punch, explosive smack with a deep thunderous boom'], fallback: 'hit', priority: 75 }],
  ['sfx_crate_hit', 'world', 0.5, 'Wooden crate struck, hollow knock with a creak', ['derive:crate_hit'], { fallback: 'hit' }],
  ['sfx_crate_break', 'world', 0.8, 'Wooden crate smashing apart, splintering crack and scattered planks', ['ev:crate'], { fallback: 'crate' }],

  // ---------------- Player: class shots ----------------
  ['sfx_bow_fire', 'player', 0.5, 'Bowstring release, taut twang with a quick arrow whoosh', ['ev:bowfire'], { fallback: 'bowfire' }],
  ['sfx_bow_power', 'player', 0.8, 'Powerful bow shot, heavy string snap and a long piercing arrow whoosh', ['derive:power_shot'], { fallback: 'bowfire' }],
  ['sfx_arrow_hit', 'player', 0.5, 'Arrow thunking into a target, sharp wooden thock', ['derive:arrow_hit'], { fallback: 'hit' }],
  ['sfx_mage_bolt', 'player', 0.5, 'Magic bolt cast, bright zappy energy pew with a sparkle', ['ev:magicbolt'], { fallback: 'magicbolt' }],
  ['sfx_healer_bolt', 'player', 0.5, 'Light holy bolt cast, soft bright bell-like pew', ['derive:healer_bolt'], { fallback: 'magicbolt' }],
  ['sfx_mage_orb', 'player', 1.0, 'Arcane orb cast, deep humming energy swell launching forward', ['ev:orbcast'], { fallback: 'orbcast' }],
  ['sfx_magic_hit', 'player', 0.5, 'Magic energy impact, crackling sparkly zap burst', ['derive:magic_hit'], { fallback: 'hit' }],
  ['sfx_heal', 'player', 0.8, 'Healing sparkle, warm rising chime shimmer', ['ev:heal', 'derive:mend'], { fallback: 'heal' }],

  // ---------------- Player: defense ----------------
  ['sfx_block_raise', 'player', 0.5, 'Raising a shield, quick metallic shuffle clank', ['derive:block'], { fallback: 'shield', gainDb: -4 }],
  ['sfx_block_chip', 'player', 0.5, 'Attack blocked by a metal shield, solid clang with a dull thud', ['derive:block_chip'], { fallback: 'shield' }],
  ['sfx_parry', 'player', 0.6, 'Perfect parry, bright ringing metallic ting with a sharp sparkle', ['derive:parry'], { fallback: 'shield', priority: 80 }],
  ['sfx_guard_hit', 'enemy', 0.5, 'Hit glancing off a heavy shield, dull metallic clonk', ['derive:guard_hit'], { fallback: 'shield' }],
  ['sfx_guard_break', 'enemy', 0.8, 'Heavy shield cracking apart, metal crack and clatter', ['derive:guard_break'], { fallback: 'shield', priority: 75 }],
  ['sfx_deflect', 'player', 0.5, 'Projectile knocked out of the air, quick bright metallic ping', ['derive:deflect'], { fallback: 'shield' }],

  // ---------------- Player: grapple, specials ----------------
  ['sfx_grab', 'player', 0.5, 'Grabbing someone, quick cloth rustle and firm grip slap', ['derive:grab'], { fallback: 'swing' }],
  ['sfx_body_throw', 'player', 0.8, 'Body thrown and slamming onto the ground, heavy whoosh then a thud', ['derive:player_throw'], { fallback: 'throw' }],
  ['sfx_spin_special', 'player', 1.0, 'Spinning attack, fast whirling whoosh circling around', ['ev:special'], { fallback: 'special' }],
  ['sfx_slam_land', 'player', 1.0, 'Ground slam, heavy body crashing into the floor with a deep shockwave boom', ['derive:slam'], { fallback: 'boom', priority: 75 }],

  // ---------------- Player: saved powers ----------------
  ['sfx_power_activate', 'player', 1.2, 'Power-up activation, rising energy surge ending in a bright burst', ['derive:power_use'], { addVariants: 1, variantPrompt: ['Super move charging, quick rising electric whoosh that bursts into a sparkling blast'], fallback: 'transform', priority: 85 }],
  ['sfx_power_storm', 'player', 1.5, 'Swirling wind storm blast, roaring gust with crackling energy', ['derive:power_storm'], { addVariants: 1, variantPrompt: ['Tornado attack unleashed, howling whirlwind with crackling static bursts'], fallback: 'boom', priority: 80 }],
  ['sfx_power_meteor_fall', 'player', 1.0, 'Meteor falling, descending fiery whistle', ['derive:meteor_fall'], { addVariants: 1, variantPrompt: ['Flaming rock plunging from the sky, roaring whistle rising in pitch'], maxInstances: 3, pitchJitter: 0.06 }],
  ['sfx_power_meteor_hit', 'player', 0.8, 'Meteor impact, fiery explosion crunch with rock debris', ['derive:meteor_hit'], { addVariants: 1, variantPrompt: ['Fireball crashing into the ground, crunchy explosive boom with scattering stones'], fallback: 'boom', maxInstances: 4, pitchJitter: 0.06 }],
  ['sfx_power_lightning', 'player', 0.8, 'Lightning bolt strike, sharp electric crack with a sizzling buzz', ['derive:lightning'], { addVariants: 1, variantPrompt: ['Thunderbolt hitting the ground, loud electric snap with a crackling zap tail'], fallback: 'laser', maxInstances: 4, pitchJitter: 0.05 }],

  // ---------------- Pickups ----------------
  ['sfx_coin_pickup', 'world', 0.5, null, ['derive:gem'], { status: 'existing', addVariants: 2, variantPrompt: ['Small coin collected, quick bright twinkling ding', 'Gem pickup, sparkly two-note metallic chime'], pitchJitter: 0.04, fallback: 'coin', priority: 60 }],
  ['sfx_snack_pickup', 'world', 0.5, 'Eating a snack, quick crunchy bite followed by a happy chime', ['derive:snack'], { fallback: 'heal', priority: 60 }],
  ['sfx_power_saved', 'world', 0.8, 'Power-up collected, bright magical rising chime', ['derive:power_saved'], { fallback: 'coin', priority: 60 }],
  ['sfx_ufo_pickup', 'world', 1.0, 'Small hovering spaceship powering up, warbly rising sci-fi hum', ['derive:ufo_pickup'], { fallback: 'ufo', priority: 70 }],

  // ---------------- UFO ----------------
  ['sfx_ufo_laser', 'player', 0.5, 'Small laser blaster shot, quick bright zap', ['ev:laser'], { fallback: 'laser', gainDb: -4, maxInstances: 3 }],
  ['sfx_ufo_ball', 'player', 0.5, 'Bouncy ball launched, rubbery boing pop', ['ev:ball'], { fallback: 'ball' }],
  ['sfx_ufo_ball_boom', 'player', 0.8, 'Small bouncy explosion, poppy blast with a cartoon puff', ['derive:ufo_ball_boom'], { fallback: 'boom' }],
  ['sfx_ufo_shield', 'player', 0.5, 'Energy shield absorbing a hit, shimmering electric zap', ['derive:ufo_shield_hit'], { fallback: 'shield' }],
  ['sfx_ufo_eject', 'player', 1.0, 'Small spaceship breaking down, sputtering sci-fi pop and crash', ['derive:ufo_eject'], { fallback: 'boom' }],

  // ---------------- Player status ----------------
  ['sfx_player_hurt', 'player', 0.5, 'Fighter getting hit, sharp smack with a short pained grunt', ['ev:hurt'], { variants: 3, alt: { 2: 'Fighter taking a punch, quick thwack with a gasping grunt', 3: 'Fighter hit hard, punchy body smack with a sharp grunt of pain' }, fallback: 'hurt', priority: 80, pitchJitter: 0.06 }],
  ['sfx_player_down', 'player', 1.0, 'Fighter collapsing to the ground, heavy body fall with a groan', ['ev:down'], { fallback: 'down', priority: 85 }],
  ['sfx_revive_tick', 'player', 0.5, 'Soft revive progress sparkle, a single gentle chime tick', ['derive:revive_progress'], { gainDb: -6, maxInstances: 2 }],
  ['sfx_revive', 'player', 1.0, 'Revived, warm ascending heal chime with an energetic whoosh', ['ev:revive'], { fallback: 'revive', priority: 85 }],
  ['sfx_player_ko', 'player', 1.5, 'Fighter knocked out for good, descending deflating tone ending in a final thud', ['derive:player_ko'], { fallback: 'ko', priority: 90 }],
  ['sfx_respawn', 'player', 1.0, 'Respawn drop-in, descending whoosh from above', ['ev:respawn'], { fallback: 'respawn', priority: 80 }],
  ['sfx_down_tick', 'player', 0.5, 'Countdown clock tick, single short sharp tick', ['derive:down_countdown'], { fallback: 'menu', gainDb: -6, maxInstances: 1 }],
  ['sfx_ability_ready', 'player', 0.5, 'Ability ready ping, short bright high chime', ['derive:ability_ready'], { fallback: 'stage', gainDb: -6, maxInstances: 1 }],
  ['sfx_heartbeat_loop', 'player', 6.05, null, ['derive:low_health'], { status: 'existing', fallback: null, loop: true, tag: false, gainDb: -8, maxInstances: 1, priority: 95, pitchJitter: 0, notes: 'shared generic pack (audio-overhaul/shared-pack), 6.05 s ~70 bpm, click-free loop; AUDIO_SPEC §9 low-health heartbeat at -8 dB', source: { generator: 'elevenlabs', model: 'eleven_text_to_sound_v3', flow_id: '3jOmPvrjWMphsQEldbTm', generation_id: 'VfVqy8tEsrfw2vbMkFPX', pack: 'audio-overhaul/shared-pack', notes: 're-cut with a 0.8 s crossfade; 28 credits for the whole pack, logged under phase0 by the orchestrator' } }],

  // ---------------- Enemies (Shadow Sprotos) ----------------
  ['sfx_enemy_hurt', 'enemy', 0.6, null, ['ev:hit'], { status: 'existing', fallback: 'hit', addVariants: 3, variantPrompt: ['Small shadow creature hurt, short gritty squeak and grunt', 'Little dark imp yelping in pain, quick raspy squeal', 'Shadow minion hit, brief growling grunt with a hiss'], notes: 'pilot take + three new takes (_02.._04), layered under the weapon impact' }],
  ['sfx_enemy_swing_club', 'enemy', 0.5, 'Heavy wooden club swing, low whooshing swipe', ['derive:eswing_club'], { variants: 3, alt: { 2: 'Heavy wooden bat swung hard, deep woody swoosh', 3: 'Big cudgel swipe, low thick whoosh' }, fallback: 'eswing' }],
  ['sfx_enemy_swing_knife', 'enemy', 0.5, 'Quick knife slash, thin sharp swish', ['derive:eswing_knife'], { variants: 3, alt: { 2: 'Dagger slash, quick high whistling swipe', 3: 'Short blade swipe, crisp tight swish' }, fallback: 'eswing' }],
  ['sfx_enemy_swing_pike', 'enemy', 0.6, 'Long pike thrust, stretched whooshing stab', ['derive:eswing_pike'], { variants: 3, alt: { 2: 'Polearm jab, long airy piercing whoosh', 3: 'Spear stab from a soldier, stretched sharp swoosh' }, fallback: 'eswing' }],
  ['sfx_enemy_warn_alert', 'enemy', 0.5, 'Short urgent warning alert, two-tone electronic beep', ['ev:warn'], { fallback: 'warn', priority: 65, maxInstances: 2 }],
  ['sfx_enemy_warn_knife', 'enemy', 0.5, 'Knife being drawn from a sheath, quick metallic shing', ['derive:warn_knife'], { fallback: 'warn' }],
  ['sfx_enemy_warn_bow', 'enemy', 0.6, 'Bowstring being drawn back, creaking taut stretch', ['derive:warn_bow'], { fallback: 'warn' }],
  ['sfx_enemy_warn_bolt', 'enemy', 0.6, 'Dark magic charging, low crackling hum rising', ['derive:warn_bolt'], { fallback: 'warn' }],
  ['sfx_enemy_warn_twin', 'enemy', 0.6, 'Two dark energy charges syncing, pulsing double hum', ['derive:warn_twin'], { fallback: 'warn' }],
  ['sfx_enemy_knife_throw', 'enemy', 0.5, 'Thrown knife spinning through the air, whirring whoosh', ['derive:shot_knife'], { fallback: 'throw' }],
  ['sfx_enemy_arrow', 'enemy', 0.5, 'Dark arrow loosed, sharp twang and hiss', ['derive:shot_arrow'], { fallback: 'throw' }],
  ['sfx_enemy_bolt', 'enemy', 0.5, 'Dark magic bolt fired, low buzzing zap', ['derive:shot_bolt'], { fallback: 'throw' }],
  ['sfx_enemy_twin', 'enemy', 0.5, 'Twin dark energy shot, doubled pulsing pew', ['derive:shot_twin'], { fallback: 'throw' }],
  ['sfx_enemy_knockdown', 'enemy', 0.6, 'Body knocked down onto the floor, heavy thud with a small bounce', ['derive:enemy_knockdown'], { variants: 2, alt: { 2: 'Enemy slammed to the ground, dull body flop with a dusty thump' }, fallback: 'ko', pitchJitter: 0.06 }],
  ['sfx_enemy_death', 'enemy', 0.8, 'Shadow creature dissolving, dark puff with a fading whispery hiss', ['derive:enemy_death', 'ev:ko'], { fallback: 'ko', notes: 'ev:ko when no player died' }],
  ['sfx_enemy_spawn', 'enemy', 0.8, 'Shadow creature appearing, dark smoky whoosh', ['derive:enemy_spawn'], { gainDb: -4, maxInstances: 3 }],
  ['sfx_wave_lock', 'world', 1.0, 'Arena locking, heavy metal gate slamming shut with a short alarm ping', ['ev:wave'], { fallback: 'wave', priority: 70 }],
  ['sfx_wave_go', 'world', 0.8, 'Go signal, bright rising two-note horn blip', ['ev:go'], { fallback: 'go', priority: 70 }],

  // ---------------- Bosses: shared ----------------
  ['sfx_boss_intro_sting', 'boss', 3.0, null, ['ev:bossin'], { status: 'existing', addVariants: 1, variantPrompt: ['Menacing boss entrance hit, huge distorted synth stab with a sub drop and long metallic echo'], fallback: 'bossin', priority: 100, maxInstances: 1 }],
  ['sfx_boss_phase_riser', 'boss', 2.5, null, ['ev:transform:boss'], { status: 'existing', addVariants: 1, variantPrompt: ['Boss power-up riser, swelling distorted synth whoosh climbing in pitch into a heavy slam'], fallback: 'transform', priority: 100, maxInstances: 1 }],
  ['sfx_boss_explode', 'boss', 3.0, null, ['ev:bossdown:boss'], { status: 'existing', addVariants: 1, variantPrompt: ['Giant robot destroyed, huge blast with shrieking metal, chain explosions and falling debris'], fallback: 'bossdown', priority: 100, maxInstances: 1 }],
  ['sfx_boss_laser_charge', 'boss', 1.8, null, ['derive:boss_fire_windup:artillery'], { fallback: 'warn', status: 'existing', notes: 'artillery family fire wind-up' }],
  ['sfx_boss_mecha_stomp', 'boss', 1.2, null, ['derive:boss_step:mecha', 'derive:boss_enter_step'], { status: 'existing', fallback: 'boom', gainDb: -4 }],
  ['sfx_boss_step', 'boss', 0.6, 'Mechanical walker footstep, quick heavy metal clank on stone', ['derive:boss_step'], { variants: 2, alt: { 2: 'Heavy robot foot landing, short thudding metal clunk with a hydraulic hiss' }, gainDb: -6, pitchJitter: 0.05, notes: 'blade/artillery/uncanny/bar walkers' }],
  ['sfx_boss_hit', 'boss', 0.5, 'Heavy metal armor struck, dense clank with a crunchy ring', ['ev:bosshit'], { variants: 4, alt: { 2: 'Thick armored hull punched, heavy metallic thunk with a short ring', 3: 'Giant robot armor hit, heavy metallic clang with a gritty crunch', 4: 'Steel plating struck hard, deep ringing bonk with rattling metal' }, fallback: 'bosshit', maxInstances: 3, pitchJitter: 0.06 }],
  ['sfx_boss_fire_windup', 'boss', 1.0, 'Heavy weapon powering up, mechanical whir rising to a click', ['derive:boss_fire_windup'], { fallback: 'warn', maxInstances: 1 }],
  ['sfx_boss_homing_missile', 'boss', 1.0, 'Missile launch, rocket whoosh with a hissing trail', ['derive:boss_missile'], { fallback: 'bossfire' }],
  ['sfx_boss_missile_boom', 'boss', 0.8, 'Missile explosion, punchy blast with debris', ['derive:boss_missile_boom'], { variants: 3, alt: { 2: 'Rocket blast, crunchy explosion with a short rumbling tail', 3: 'Small shell exploding, sharp boom with scattering shrapnel' }, fallback: 'boom', maxInstances: 3 }],
  ['sfx_boss_bomb_lob', 'boss', 0.6, 'Mortar bomb launched, hollow thump pop', ['derive:boss_bomb_lob'], { fallback: 'bossfire' }],
  ['sfx_boss_bomb_land', 'boss', 1.0, 'Bomb landing explosion, heavy boom with ground rumble', ['derive:boss_bomb_land'], { variants: 2, alt: { 2: 'Mortar shell impact, deep thudding explosion with dirt spray' }, fallback: 'boom', maxInstances: 3 }],
  ['sfx_boss_charge_windup', 'boss', 1.0, 'Giant machine revving up, engine roar building with grinding gears', ['derive:boss_charge_windup'], { fallback: 'warn', maxInstances: 1 }],
  ['sfx_boss_charge_rush', 'boss', 1.0, 'Heavy machine charging forward, thundering metal footsteps and engine roar', ['derive:boss_charge_rush'], { fallback: 'special', maxInstances: 1 }],
  ['sfx_boss_wall_hit', 'boss', 1.0, 'Giant machine crashing into a wall, massive metal crunch and boom', ['derive:boss_wall_hit'], { fallback: 'boom', maxInstances: 1 }],
  ['sfx_boss_sweep_warn', 'boss', 0.8, 'Huge machine turning around, hydraulic servo whine with a warning beep', ['derive:boss_sweep_warn'], { fallback: 'warn', maxInstances: 1 }],
  ['sfx_boss_sweep_hit', 'boss', 1.0, 'Huge tail sweep, heavy whoosh into a shockwave thud', ['derive:boss_sweep_hit'], { fallback: 'boom', maxInstances: 1 }],
  ['sfx_boss_enrage', 'boss', 1.5, 'Boss enrage alarm, aggressive rising mechanical roar with a pulsing warning klaxon', ['derive:boss_enrage'], { maxInstances: 1, fallback: 'warn', notes: 'one-shot when boss hp drops below 25 %' }],
  ['sfx_boss_mark', 'boss', 0.6, 'Target lock-on beep, two quick high electronic pings, retro radar', ['derive:boss_mark'], { maxInstances: 2, fallback: 'warn', notes: 'bomber target mark (fx mark)' }],
  ['sfx_boss_intro_impact', 'boss', 2.6, null, ['ev:bossin'], { status: 'existing', fallback: null, maxInstances: 1, notes: 'shared generic pack: deep entrance impact layered under sfx_boss_intro_sting (AUDIO_SPEC §5 boss intro impact)', source: { generator: 'elevenlabs', model: 'eleven_text_to_sound_v3', flow_id: '3jOmPvrjWMphsQEldbTm', generation_id: 'pW7G5XSF3aLEvTwjUI5k', pack: 'audio-overhaul/shared-pack' } }],
  ['sfx_boss_summon', 'boss', 1.2, 'Dark portal summoning, swirling whoosh with a deep pulse', ['derive:boss_summon'], { fallback: 'special', maxInstances: 1 }],
  ['sfx_boss_extra_warn', 'boss', 1.2, 'Danger warning, rising alarm siren pulse over an electric hum', ['derive:boss_signature_warn', 'derive:boss_special_warn'], { fallback: 'warn', maxInstances: 1, notes: 'phase-2 signature/special zone telegraph' }],
  ['sfx_boss_transform_servo', 'boss', 0.6, 'Mechanical servo whir and heavy clank as armor plates lock into place', ['derive:transform_key'], { variants: 2, alt: { 2: 'Robotic joint shifting, quick motor buzz ending in a solid metal latch' }, pitchJitter: 0.05 }],
  ['sfx_boss_transform_pulse', 'boss', 1.2, 'Energy pulse surge, deep throbbing electric whoomp', ['derive:transform_pulse'], { maxInstances: 1 }],
  ['sfx_boss_transform_steam', 'boss', 1.0, 'Pressurized steam jet blast, sharp hiss', ['derive:transform_jet'], { maxInstances: 2 }],
  ['sfx_boss_explode_small', 'boss', 0.8, 'Small mechanical explosion, sharp pop blast with flying metal debris', ['derive:boss_death_boom'], { variants: 3, alt: { 2: 'Machine part bursting, quick crunchy explosion with metal fragments', 3: 'Small blast on a damaged machine, crackling pop explosion with sparks' }, fallback: 'boom', maxInstances: 3, pitchJitter: 0.08 }],
  ['sfx_fire_lane_loop', 'boss', 3.0, 'Flames burning on the ground, steady crackling fire', ['derive:fire_lane'], { loop: true, tag: false, influence: 0.4, gainDb: -8, maxInstances: 1, pitchJitter: 0 }],
  // Shot per family (ev:bossfire with snap.boss.bi -> family)
  ['sfx_boss_shot_mecha', 'boss', 0.6, 'Heavy cannon shot, deep mechanical boom with a hydraulic kick', ['ev:bossfire:mecha'], { fallback: 'bossfire', maxInstances: 3, scope: 'boss:mecha' }],
  ['sfx_boss_shot_blade', 'boss', 0.6, 'Spinning blade projectile launched, sharp metallic whirring shing', ['ev:bossfire:blade'], { fallback: 'bossfire', maxInstances: 3, scope: 'boss:blade' }],
  ['sfx_boss_shot_artillery', 'boss', 0.6, 'Rail gun shot, sharp electric zap crack', ['ev:bossfire:artillery'], { fallback: 'bossfire', maxInstances: 3, scope: 'boss:artillery' }],
  ['sfx_boss_shot_uncanny', 'boss', 0.6, 'Organic goo projectile spat out, wet squelchy launch', ['ev:bossfire:uncanny'], { fallback: 'bossfire', maxInstances: 3, scope: 'boss:uncanny' }],

  // ---------------- Bosses: per-boss phase-2 signature / special impacts ----------------
  ['sfx_boss01_signature', 'boss', 1.0, 'Giant electromagnet clamp slamming shut, heavy magnetic thunk with a metallic hum', ['derive:boss_signature:0'], { scope: 'boss:0', fallback: 'boom' }],
  ['sfx_boss01_special', 'boss', 1.5, 'Deep underwater pressure implosion, crushing boom with a bubbling rumble', ['derive:boss_special:0'], { scope: 'boss:0', fallback: 'boom' }],
  ['sfx_boss02_signature', 'boss', 1.0, 'Two giant axes chopping into the floor, double heavy metal chop', ['derive:boss_signature:1'], { scope: 'boss:1', fallback: 'boom' }],
  ['sfx_boss02_special', 'boss', 1.5, 'Huge guillotine blades crashing down, ringing metal slices and a heavy impact', ['derive:boss_special:1'], { scope: 'boss:1', fallback: 'boom' }],
  ['sfx_boss03_signature', 'boss', 1.0, 'Heavy canister landing and bursting, metal clunk with a wet sludge splash', ['derive:boss_signature:2'], { scope: 'boss:2', fallback: 'boom' }],
  ['sfx_boss03_special', 'boss', 1.5, 'Toxic sludge bombs bursting, thick gloopy splashes with fizzing hiss', ['derive:boss_special:2'], { scope: 'boss:2', fallback: 'boom' }],
  ['sfx_boss04_signature', 'boss', 1.0, 'Giant pumpkin smashing on the ground, wet hollow crunch', ['derive:boss_signature:3'], { scope: 'boss:3', fallback: 'boom' }],
  ['sfx_boss04_special', 'boss', 1.5, 'Cursed pumpkin explosion, fiery burst with an eerie ghostly whoosh', ['derive:boss_special:3'], { scope: 'boss:3', fallback: 'boom' }],
  ['sfx_boss05_signature', 'boss', 1.0, 'Twin rail cannons firing in alternation, two sharp electric cracks', ['derive:boss_signature:4'], { scope: 'boss:4', fallback: 'boom' }],
  ['sfx_boss05_special', 'boss', 1.5, 'Rail cannon barrage, rapid electric cracks with roaring plasma', ['derive:boss_special:4'], { scope: 'boss:4', fallback: 'boom' }],
  ['sfx_boss06_signature', 'boss', 1.0, 'Two giant swords slashing across, double ringing metal slice', ['derive:boss_signature:5'], { scope: 'boss:5', fallback: 'boom' }],
  ['sfx_boss06_special', 'boss', 1.5, 'Sword plunging into the ground, ringing slash into a deep earthquake rumble', ['derive:boss_special:5'], { scope: 'boss:5', fallback: 'boom' }],
  ['sfx_boss07_signature', 'boss', 1.0, 'Two huge mauls slamming stone, massive double crunching thud', ['derive:boss_signature:6'], { scope: 'boss:6', fallback: 'boom' }],
  ['sfx_boss07_special', 'boss', 1.5, 'Stone fortress shockwave, marching rumbling impacts with crumbling rubble', ['derive:boss_special:6'], { scope: 'boss:6', fallback: 'boom' }],
  ['sfx_boss08_signature', 'boss', 1.0, 'Giant lance thrusting forward, rushing metal whoosh into a hard clang', ['derive:boss_signature:7'], { scope: 'boss:7', fallback: 'boom' }],
  ['sfx_boss08_special', 'boss', 1.5, 'Falling bomb barrage, rapid whistling drops and fizzing acid explosions', ['derive:boss_special:7'], { scope: 'boss:7', fallback: 'boom' }],
  ['sfx_boss09_signature', 'boss', 1.0, 'Giant pincers snapping shut, double heavy metallic clamp', ['derive:boss_signature:8'], { scope: 'boss:8', fallback: 'boom' }],
  ['sfx_boss09_special', 'boss', 1.5, 'Huge claws crushing together, wet organic crunch with grinding metal', ['derive:boss_special:8'], { scope: 'boss:8', fallback: 'boom' }],
  ['sfx_boss10_signature', 'boss', 1.0, 'Twin scythes slicing in an X, two sharp crossing metal swishes', ['derive:boss_signature:9'], { scope: 'boss:9', fallback: 'boom' }],
  ['sfx_boss10_special', 'boss', 1.5, 'Whirling crescent energy storm, swirling whooshes with a shimmering portal hum', ['derive:boss_special:9'], { scope: 'boss:9', fallback: 'boom' }],
  ['sfx_boss11_signature', 'boss', 1.0, 'Chain claw lunging out, rattling chain whip and a claw snap', ['derive:boss_signature:10'], { scope: 'boss:10', fallback: 'boom' }],
  ['sfx_boss11_special', 'boss', 1.5, 'Heavy chains crashing down, rattling links slamming the floor', ['derive:boss_special:10'], { scope: 'boss:10', fallback: 'boom' }],
  ['sfx_boss12_signature', 'boss', 1.0, 'Giant mechanical fist punching the floor, massive boxing impact boom', ['derive:boss_signature:11'], { scope: 'boss:11', fallback: 'boom' }],
  ['sfx_boss12_special', 'boss', 1.5, 'Electric shockwave blast, crackling high-voltage boom spreading outward', ['derive:boss_special:11'], { scope: 'boss:11', fallback: 'boom' }],

  // ---------------- Bar boss (stage 13: Sprotel Bitcoin -> Blue Marlin) ----------------
  ['sfx_bar_snack_burst', 'bar', 0.6, 'Snacks flung in a burst, quick popping throws with crinkly wrappers', ['ev:bossfire:bar:0'], { fallback: 'bossfire' }],
  ['sfx_bar_mug_lob', 'bar', 0.6, 'Beer mug tossed through the air, glassy whoosh with a liquid slosh', ['ev:bossfire:bar:1'], { fallback: 'bossfire' }],
  ['sfx_bar_mug_land', 'bar', 0.8, 'Beer mug smashing on the floor, glass shatter with a splash', ['derive:bar_mug_land'], { fallback: 'boom' }],
  ['sfx_bar_cocktail_fan', 'bar', 0.6, 'Cocktail glasses flung in a fan, clinking glassy whooshes', ['ev:bossfire:bar:2'], { fallback: 'bossfire' }],
  ['sfx_bar_cup_bounce', 'bar', 0.5, 'Plastic cup bouncing on a hard floor, hollow plastic tock', ['ev:bossfire:bar:3', 'derive:bar_cup_bounce'], { fallback: 'bossfire', maxInstances: 4 }],
  ['sfx_bar_fish_wave', 'bar', 0.6, 'Fish flopping through the air, wet slappy whoosh', ['ev:bossfire:bar:4'], { fallback: 'bossfire' }],
  ['sfx_bar_bill_laser', 'bar', 0.6, 'Swordfish bill laser, sharp high-pitched energy lance zing', ['ev:bossfire:marlin:0'], { fallback: 'bossfire' }],
  ['sfx_bar_launcher', 'bar', 0.5, 'Small missile launcher firing, quick hissing rocket pop', ['ev:bossfire:marlin:1'], { fallback: 'bossfire', maxInstances: 5 }],
  ['sfx_bar_bubbles', 'bar', 1.0, 'Big bubbles blowing out underwater, gloopy bubbling pops', ['ev:bossfire:marlin:2'], { fallback: 'bossfire' }],
  ['sfx_bar_jukebox_glitch', 'bar', 1.5, 'Old jukebox needle scratch and a glitchy record skip', ['derive:bar_intro'], { maxInstances: 1 }],
  ['sfx_bar_marlin_sonar', 'bar', 1.2, 'Deep sonar ping echoing underwater', ['derive:bar_transform'], { maxInstances: 1 }],

  // ---------------- Ambience beds (one per stage; stage 13 reuses amb_bar processed "wrong") ----------------
  ['amb_marina', 'ambience', 22, 'Quiet harbour at sunset, gentle water lapping against a wooden pier, distant creaking boats and faint gulls', ['music:ambience:0'], { scope: 'level:0' }],
  ['amb_bar', 'ambience', 22, 'Empty neon nightclub, low electrical buzz of neon signs, faint muffled bass through the walls, an occasional glass clink', ['music:ambience:1', 'music:ambience:12'], { scope: ['level:1', 'level:12'], notes: 'stage 13 plays it at playbackRate 0.94 through a 1.8 kHz lowpass' }],
  ['amb_mudline', 'ambience', 22, 'Underground sewer tunnel, dripping water echoes, a distant pump thumping, low murky drone', ['music:ambience:2'], { scope: 'level:2' }],
  ['amb_ranch', 'ambience', 22, 'Eerie farm at dusk, dry wind through tall grass, a creaking windmill, distant crows and crickets', ['music:ambience:3'], { scope: 'level:3' }],
  ['amb_neon', 'ambience', 22, 'Futuristic city at night, distant traffic hum, electric buzz of billboards, faint far-off sirens', ['music:ambience:4'], { scope: 'level:4' }],
  ['amb_circuit', 'ambience', 22, 'Night rail yard, electrical transformer hum, distant train rumble and clanking metal', ['music:ambience:5'], { scope: 'level:5' }],
  ['amb_moonkeep', 'ambience', 22, 'Castle courtyard at night, crackling torches, wind howling over stone walls, a distant owl', ['music:ambience:6'], { scope: 'level:6' }],
  ['amb_crown', 'ambience', 22, 'Grand underground casino hall, distant slot machine chimes, low murmuring crowd, clockwork gears ticking', ['music:ambience:7'], { scope: 'level:7' }],
  ['amb_hatchery', 'ambience', 22, 'Organic laboratory, wet pulsing hums, bubbling liquid tanks, soft squelches', ['music:ambience:8'], { scope: 'level:8' }],
  ['amb_verse', 'ambience', 22, 'Outer space void, deep resonant cosmic drone with shimmering crystal tones', ['music:ambience:9'], { scope: 'level:9' }],
  ['amb_rooftop', 'ambience', 22, 'City rooftop at dusk, strong wind gusts, distant traffic far below, humming air vents', ['music:ambience:10'], { scope: 'level:10' }],
  ['amb_codebreak', 'ambience', 22, 'Inside a vast digital shaft, electrical hum, data chirps and glitchy beeps over a low machine drone', ['music:ambience:11'], { scope: 'level:11' }],
];
