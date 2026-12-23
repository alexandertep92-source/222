// Welche Modelle aus welchen KayKit-Dateien gebaut werden, mit welchen Teilen und Animationen.
// Pfade relativ zum Ordner mit den Klonen (siehe build-assets.mjs).
//
// Alle KayKit-Figuren teilen dasselbe Skelett (41 Knochen, gleiche Namen). Deshalb stehen
// die Animationen nur einmal je Gruppe in einem eigenen Paket (anim_*), die Figuren-Pakete
// enthalten nur Gitter, Skelett und Textur. AnimationClips aus anim_* passen auf jede Figur.
const ADV = 'KayKit-Character-Pack-Adventures-1.0/addons/kaykit_character_pack_adventures/Characters/gltf/';
const SKEL = 'KayKit-Character-Pack-Skeletons-1.0/addons/kaykit_character_pack_skeletons/Characters/gltf/';
const SKEL_GEAR = 'KayKit-Character-Pack-Skeletons-1.0/addons/kaykit_character_pack_skeletons/Assets/gltf/';

// Helden: Bewegung, Sprung, Sprint, Treffer, Tod, Jubel und die Angriffe der fünf Helden
// (Stich für die Lanze, Hieb in den Boden für das Erdbeben, erhobene Hände für Meteor & Co.)
const HERO_CLIPS = [
  'Idle', 'Walking_A', 'Running_A', 'Jump_Start', 'Jump_Idle', 'Jump_Land', 'Dodge_Forward', 'Hit_A', 'Death_A',
  'Cheer', 'Spellcast_Shoot', '1H_Melee_Attack_Slice_Horizontal', '2H_Melee_Attack_Spin', '2H_Ranged_Shoot', 'Throw',
  '1H_Melee_Attack_Stab', '2H_Melee_Attack_Chop', 'Spellcast_Raise',
];
// Skelette: Laufen, Auftauchen, Angriff, Treffer, Tod, Jubel (wenn der Held fällt);
// dazu Schild-Haltung und -Treffer (Schildträger) und ein zweiter Hieb (Schattenritter).
// Werden in js/crowd.js beim Start in eine Knochen-Textur gebacken.
const SKEL_CLIPS = [
  'Idle', 'Walking_D_Skeletons', 'Walking_A', 'Running_C', 'Hit_A', 'Death_C_Skeletons', 'Spawn_Ground_Skeletons',
  '1H_Melee_Attack_Chop', '1H_Melee_Attack_Slice_Diagonal', 'Blocking', 'Block_Hit', 'Spellcast_Shoot', 'Cheer',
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
const body = (p, extra) => [`${p}_ArmLeft`, `${p}_ArmRight`, `${p}_Body`, `${p}_LegLeft`, `${p}_LegRight`, ...extra];

export const MODELS = {
  // Animationen: Ritter, Magier und Barbar teilen eine Fassung, die beiden Schurken eine zweite
  anim_adv: { src: ADV + 'Knight.glb', clips: HERO_CLIPS, meshes: [] },
  anim_rogue: { src: ADV + 'Rogue.glb', clips: HERO_CLIPS, meshes: [] },
  anim_skel: { src: SKEL + 'Skeleton_Minion.glb', clips: SKEL_CLIPS, meshes: [] },

  hero_knight: { src: ADV + 'Knight.glb', anims: 'anim_adv', meshes: body('Knight', ['Knight_Head', 'Knight_Helmet', 'Knight_Cape', '1H_Sword', 'Badge_Shield', 'Round_Shield']) },
  hero_archer: { src: ADV + 'Rogue_Hooded.glb', anims: 'anim_rogue', meshes: body('Rogue', ['Rogue_Head_Hooded', 'Rogue_Cape', '2H_Crossbow', '1H_Crossbow', 'Knife']) },
  hero_mage: { src: ADV + 'Mage.glb', anims: 'anim_adv', meshes: body('Mage', ['Mage_Head', 'Mage_Hat', 'Mage_Cape', '2H_Staff', '1H_Wand', 'Spellbook_open']) },
  hero_ninja: { src: ADV + 'Rogue.glb', anims: 'anim_rogue', meshes: body('Rogue', ['Rogue_Head', 'Rogue_Cape', 'Knife', 'Knife_Offhand', 'Throwable']) },
  hero_dwarf: { src: ADV + 'Barbarian.glb', anims: 'anim_adv', meshes: body('Barbarian', ['Barbarian_Head', 'Barbarian_Hat', 'Barbarian_Cape', '1H_Axe', '2H_Axe', 'Barbarian_Round_Shield', 'Mug']) },
  skel_minion: { src: SKEL + 'Skeleton_Minion.glb', anims: 'anim_skel' },
  skel_warrior: { src: SKEL + 'Skeleton_Warrior.glb', anims: 'anim_skel' },
  skel_rogue: { src: SKEL + 'Skeleton_Rogue.glb', anims: 'anim_skel' },
  skel_mage: { src: SKEL + 'Skeleton_Mage.glb', anims: 'anim_skel' },
  // Waffen der Skelett-Gegner: werden beim Backen fest an die Hand-Knochen gehängt (js/crowd.js)
  skel_blade: { src: SKEL_GEAR + 'Skeleton_Blade.gltf' },
  skel_axe: { src: SKEL_GEAR + 'Skeleton_Axe.gltf' },
  skel_shield: { src: SKEL_GEAR + 'Skeleton_Shield_Large_A.gltf' },
  skel_staff: { src: SKEL_GEAR + 'Skeleton_Staff.gltf' },
  props_world: { props: WORLD_PROPS, credit: 'KayKit Medieval Hexagon, Halloween Bits und Dungeon Remastered von Kay Lousberg (www.kaylousberg.com), CC0' },
};
