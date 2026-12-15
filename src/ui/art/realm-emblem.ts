import type { ElementalFamily, RealmId } from '@facet/content';

/**
 * The family whose palette and motif stand for a whole realm (pack art, Attune
 * flood, gallery rows, lab lodes). A look choice only: every realm has six
 * families (REALM_FAMILIES) and the engine treats them alike.
 */
export const REALM_EMBLEM: Readonly<Record<RealmId, ElementalFamily>> = {
  fire: 'blaze',
  water: 'torrent',
  ice: 'rime',
  nature: 'bloom',
  sand: 'mirage',
  metal: 'alloy',
};
