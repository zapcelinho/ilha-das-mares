// God mode (for testing the game and the map): the places it can jump to and the items it hands out.
// Pure data, tested in tests/godMode.test.ts (every place is on dry land, the ruins at low tide).
import { POI } from '../world/layout';
import { KNOWN_REGIONS, LAKE, RIVER, VOLCANO } from '../world/knownWorld';
import { ITEMS, type ItemId } from './items';

export interface GodPlace { name: string; x: number; z: number; group: 'Ilha' | 'Continente'; /** on the tidal flats: under water at high tide */ tidal?: true }

const at = (id: string) => KNOWN_REGIONS.find((r) => r.id === id)!;
const river = RIVER.path[3];

/** Where the god-mode panel can teleport to (on land, next to the thing itself). */
export const GOD_PLACES: GodPlace[] = [
  { name: 'Acampamento', x: POI.playerStart[0], z: POI.playerStart[1], group: 'Ilha' },
  { name: 'Bosque das Copas', x: POI.forest[0], z: POI.forest[1], group: 'Ilha' },
  { name: 'Penhasco do Vigia', x: POI.cliff[0] + 6, z: POI.cliff[1] + 6, group: 'Ilha' },
  { name: 'Ruínas das Marés', x: POI.plaza[0] - 8, z: POI.plaza[1], group: 'Ilha', tidal: true },
  { name: 'Ilhota do Coral', x: POI.islet[0], z: POI.islet[1], group: 'Ilha' },
  { name: 'Campos do Istmo', x: at('kw_campos').x, z: at('kw_campos').z, group: 'Continente' },
  { name: 'Lago Espelho', x: LAKE.x + LAKE.r * 1.45, z: LAKE.z, group: 'Continente' },
  { name: 'Rio da Maré', x: river[0] + 40, z: river[1] + 70, group: 'Continente' },
  { name: 'Bosque do Rio', x: at('kw_bosque').x, z: at('kw_bosque').z + 120, group: 'Continente' },
  { name: 'Floresta Antiga', x: at('kw_floresta').x, z: at('kw_floresta').z, group: 'Continente' },
  { name: 'Pradaria Dourada', x: at('kw_pradaria').x, z: at('kw_pradaria').z, group: 'Continente' },
  { name: 'Deserto das Miragens', x: at('kw_deserto').x, z: at('kw_deserto').z, group: 'Continente' },
  { name: 'Monte Brasa (cratera)', x: VOLCANO.x, z: VOLCANO.z + VOLCANO.rim + 12, group: 'Continente' },
  { name: 'Serra do Trovão', x: -350, z: -2780, group: 'Continente' },
  { name: 'Terras do Gelo Eterno', x: at('kw_gelo').x, z: at('kw_gelo').z, group: 'Continente' },
];

/** Times of day the panel can jump to (hours). */
export const GOD_HOURS: [string, number][] = [['Amanhecer', 6], ['Meio-dia', 12], ['Pôr do sol', 18], ['Noite', 23]];

/** What "receive everything" hands out: tools and one-of-a-kind things once, the rest in a big pile. */
export function godKit(): [ItemId, number][] {
  return (Object.keys(ITEMS) as ItemId[]).map((id) => {
    const k = ITEMS[id].kind;
    return [id, id === 'fragmento' ? 3 : k === 'recurso' || k === 'consumivel' ? 50 : 1];
  });
}
