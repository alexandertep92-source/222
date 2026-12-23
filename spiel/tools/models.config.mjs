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
};
