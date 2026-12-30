// Welche Modelle aus welchen KayKit-Dateien gebaut werden, mit welchen Teilen und Animationen.
// Pfade relativ zum Ordner mit den Klonen (siehe build-assets.mjs).
//
// Aus den KayKit-Figuren kommen nur die Animationen (anim_*). Die Figuren selbst sind eigene Modelle (formen/) und hängen
// am selben Skelett.
const ADV = 'KayKit-Character-Pack-Adventures-1.0/addons/kaykit_character_pack_adventures/Characters/gltf/';
const SKEL = 'KayKit-Character-Pack-Skeletons-1.0/addons/kaykit_character_pack_skeletons/Characters/gltf/';

// Helden: Bewegung, Sprung, Sprint, Treffer, Tod, Jubel und die Angriffe der fünf Helden
// (Stich für die Lanze, Hieb in den Boden für das Erdbeben, erhobene Hände für Meteor & Co.)
const HERO_CLIPS = [
  'Idle', 'Walking_A', 'Running_A', 'Jump_Start', 'Jump_Idle', 'Jump_Land', 'Dodge_Forward', 'Hit_A', 'Death_A',
  'Cheer', 'Spellcast_Shoot', '1H_Melee_Attack_Slice_Horizontal', '2H_Melee_Attack_Spin', '2H_Ranged_Shoot', 'Throw',
  '1H_Melee_Attack_Stab', '2H_Melee_Attack_Chop', 'Spellcast_Raise',
];
// Gegner mit Skelett (Goblins, Orks, Untote, Golems …): Gehen und Rennen, Auftauchen, Treffer, Tod (Lebende fallen um, Skelette
// zerfallen), Jubel, wenn der Held fällt, und die Angriffe: Hiebe, beidhändiger Schlag, Faust, Wurf, Zauber, Schild.
// Werden in js/crowd.js beim Start in eine Knochen-Textur gebacken.
const SKEL_CLIPS = [
  'Idle', 'Walking_D_Skeletons', 'Walking_A', 'Running_A', 'Running_C', 'Hit_A', 'Death_A', 'Death_C_Skeletons', 'Spawn_Ground_Skeletons',
  '1H_Melee_Attack_Chop', '1H_Melee_Attack_Slice_Diagonal', 'Dualwield_Melee_Attack_Slice', '2H_Melee_Attack_Chop', 'Unarmed_Melee_Attack_Punch_A',
  'Throw', 'Blocking', 'Block_Hit', 'Spellcast_Shoot', 'Spellcast_Raise', 'Cheer',
];
// Bosse: schwere Hiebe mit der Zweihandwaffe, Fäuste, große Zauber (js/bosskoerper.js)
const BOSS_CLIPS = [
  'Idle_B', 'Idle_Combat', '2H_Melee_Idle', 'Unarmed_Idle', 'Walking_A', 'Walking_C', 'Running_A', 'Running_B', '2H_Melee_Attack_Spin', '2H_Melee_Attack_Spinning', '2H_Melee_Attack_Slice', '2H_Melee_Attack_Chop', '2H_Melee_Attack_Stab', '1H_Melee_Attack_Jump_Chop',
  'Unarmed_Melee_Attack_Punch_B', 'Unarmed_Melee_Attack_Kick', 'Jump_Start', 'Jump_Idle', 'Jump_Land', 'Throw', 'Taunt', 'Taunt_Longer', 'Spellcast_Long', 'Spellcast_Summon', 'Spellcast_Raise', 'Spellcast_Shoot', 'Spellcasting', 'Cheer', 'Hit_A', 'Hit_B', 'Death_A', 'Death_B',
];
// Welt-Requisiten (statisch, ohne Animation) – alle in einem Paket, Palettenfarben als Vertex-Farben
const HEX = 'KayKit-Medieval-Hexagon-Pack-1.0/addons/kaykit_medieval_hexagon_pack/Assets/gltf/decoration/nature/';
const HAL = 'KayKit-Halloween-Bits-1.0/addons/kaykit_halloween_bits/Assets/gltf/';
const DUN = 'KayKit-Dungeon-Remastered-1.0/addons/kaykit_dungeon_remastered/Assets/gltf/';
const HXB = 'KayKit-Medieval-Hexagon-Pack-1.0/addons/kaykit_medieval_hexagon_pack/Assets/gltf/buildings/';
const HXP = 'KayKit-Medieval-Hexagon-Pack-1.0/addons/kaykit_medieval_hexagon_pack/Assets/gltf/decoration/props/';
const WORLD_PROPS = {
  // Natur (Medieval Hexagon)
  pine: HEX + 'tree_single_A.gltf', pineRound: HEX + 'tree_single_B.gltf',
  rockA: HEX + 'rock_single_C.gltf', rockB: HEX + 'rock_single_E.gltf', rockC: HEX + 'rock_single_D.gltf',
  reed: HEX + 'waterplant_B.gltf', lily: HEX + 'waterlily_B.gltf', stump: HEX + 'tree_single_A_cut.gltf',
  cloud: HEX + 'cloud_big.gltf', cloudSmall: HEX + 'cloud_small.gltf',
  // Herbstbäume, Ruinen und Friedhöfe (Halloween Bits)
  pineAutumn: HAL + 'tree_pine_orange_medium.gltf', pineAutumnY: HAL + 'tree_pine_yellow_small.gltf',
  deadTree: HAL + 'tree_dead_large.gltf', deadTreeB: HAL + 'tree_dead_medium.gltf',
  pillar: HAL + 'pillar.gltf', pillarBroken: HAL + 'fence_pillar_broken.gltf', arch: HAL + 'arch.gltf',
  fence: HAL + 'fence_seperate.gltf', fenceBroken: HAL + 'fence_seperate_broken.gltf', fencePost: HAL + 'fence_pillar.gltf',
  gravestone: HAL + 'gravestone.gltf', grave: HAL + 'grave_A.gltf', cross: HAL + 'gravemarker_A.gltf',
  lantern: HAL + 'post_lantern.gltf', pumpkin: HAL + 'pumpkin_orange.gltf', jack: HAL + 'pumpkin_orange_jackolantern.gltf',
  candles: HAL + 'candle_triple.gltf',
  // Truhe, Säulenstumpf und Vorräte (Dungeon Remastered); chestFar: gleiche Truhe ohne Gold darin, für die Ferne
  chest: DUN + 'chest_gold.glb', chestFar: DUN + 'chest.glb', column: DUN + 'column.gltf.glb', barrel: DUN + 'barrel_small.gltf.glb',
  crate: DUN + 'box_large.gltf.glb',
  // Herbstwald: Hof mit Haus, Mühle (Flügel als eigenes Teil), Brunnen, Holzzaun, Säcke und Holzstapel
  // (weitere Baum-, Kürbis- und Dachfarben entstehen im Spiel durch Umfärben – kostet kein Paket)
  house: HXB + 'red/building_home_A_red.gltf', windmill: HXB + 'red/building_windmill_red.gltf',
  well: HXB + 'yellow/building_well_yellow.gltf', fenceWood: HXB + 'neutral/fence_wood_straight.gltf',
  sack: HXP + 'sack.gltf', lumber: HXP + 'resource_lumber.gltf',
  // Geistermoor: kleiner toter Baum, Krypta, zweites Grab, Fackel, Schädel
  deadTreeS: HAL + 'tree_dead_small.gltf', crypt: HAL + 'crypt.gltf', graveB: HAL + 'grave_B.gltf',
  torch: DUN + 'torch_lit.gltf.glb', skull: HAL + 'skull.gltf',
  // Frostgipfel braucht keine eigenen Modelle: Schnee und Eis färbt das Spiel auf die vorhandenen
};

export const MODELS = {
  // Animationen: ein Paket für alle Helden, eins für die Skelett-Gegner
  anim_held: { src: ADV + 'Knight.glb', clips: HERO_CLIPS },
  anim_skel: { src: SKEL + 'Skeleton_Minion.glb', clips: SKEL_CLIPS },
  anim_boss: { src: SKEL + 'Skeleton_Minion.glb', clips: BOSS_CLIPS },

  props_world: { props: WORLD_PROPS, credit: 'KayKit Medieval Hexagon, Halloween Bits und Dungeon Remastered von Kay Lousberg (www.kaylousberg.com), CC0' },
};
