// Le relais du site vers MC4DB (https://mc4db.merlindumesnil.net), un dérivé de MarvelCDB : son API ne se lit pas
// depuis le navigateur (MC4DB n'envoie pas d'en-tête CORS), l'appli passe par /api/mc4db.php
// (server/public/api/mc4db.php ; VITE_MC4DB_URL pour une autre adresse), absent de la version artefact. Il sert les
// decks de MC4DB et leurs cartes de fans (mc4db.js), et les boîtes officielles que MarvelCDB n'a qu'en anglais quand
// MC4DB les a en français (MC4DB_FRENCH_PACKS : Elektra, Iron Fist ; marvelcdb.js les y lit) ; les images de MC4DB
// s'affichent par lui (mc4dbDisplayUrl).
// Module à part, sans dépendance : marvelcdb.js et mc4db.js le lisent tous deux, et mc4db.js lit déjà marvelcdb.js.

export const MC4DB_SITE_URL = 'https://mc4db.merlindumesnil.net'
const RELAY_URL = import.meta.env?.VITE_MC4DB_URL || '/api/mc4db.php'
/** Le relais est un script du site (server/) : la version artefact, sans serveur, ne l'a pas. */
export const HAS_MC4DB_RELAY = import.meta.env?.MODE !== 'artifact'

/**
 * Les boîtes officielles que MarvelCDB n'a qu'en anglais, et presque sans images (Elektra, Iron Fist : seule leur
 * identité en a une), quand MC4DB les a en français (noms, traits, textes et scans) : préfixe des codes MarvelCDB de
 * leurs cartes → {pack : le code de la boîte sur MC4DB, sets : ses sets qui n'ont pas le code de MarvelCDB → celui
 * de MarvelCDB}. Leurs cartes se lisent sur MC4DB, par le relais (marvelcdb.js marvelCdbCards), avec les sets de
 * MarvelCDB (le set de l'identité est le héros de la partie : rules.js, précons) ; elles prennent ses scans français
 * (useAssets.js frenchImageUrl). Sans relais, ou s'il ne les donne pas, elles se lisent sur MarvelCDB. Les scans de
 * cgbuilder, s'il a un jour ces boîtes (src/data/cgbuilder.json), passent avant ceux de MC4DB, qui portent son
 * filigrane.
 */
export const MC4DB_FRENCH_PACKS = {
  // les noms de sets de MC4DB tels que son API les donne : « elektra_by_ffg_nemesis », et non « elektra_nemesis_by_ffg »
  63: { pack: 'elektra_by_ffg', sets: { elektra_by_ffg: 'elektra', elektra_by_ffg_nemesis: 'elektra_nemesis', ninja_by_ffg: 'elektra_ninja_deck' } },
  64: { pack: 'iron_fist' }
}

/** La boîte de MC4DB d'une carte officielle qu'il a en français (« 64002 » → 'iron_fist'), ou null. */
export const mc4dbFrenchPackOf = code => (/^\d{5}[a-z]?$/.test(code ?? '') ? MC4DB_FRENCH_PACKS[code.slice(0, 2)]?.pack ?? null : null)

/**
 * Le set de MarvelCDB d'un set d'une boîte de MC4DB_FRENCH_PACKS ('elektra_by_ffg', « ninja_by_ffg » →
 * 'elektra_ninja_deck') ; un set que MC4DB nomme comme MarvelCDB, ou une autre boîte, tel quel.
 */
export function marvelCdbSetOf(mc4dbPack, set) {
  const sets = Object.values(MC4DB_FRENCH_PACKS).find(entry => entry.pack === mc4dbPack)?.sets ?? {}
  return Object.hasOwn(sets, set ?? '') ? sets[set] : set
}

/**
 * L'adresse d'affichage d'une image de MC4DB (gardée telle quelle dans la fiche) : par le relais du site
 * (?image=<boîte>/<code> pour une image anglaise, ?image=fr/<boîte>/<code> pour une française), qui la garde un mois
 * et la sert à tous les joueurs ; MC4DB refuse les rafales de demandes (« 429 »), qu'un deck, préchargé d'un coup,
 * provoquerait. Sans relais, l'adresse de MC4DB ; une adresse d'ailleurs, telle quelle.
 */
export function mc4dbDisplayUrl(url) {
  const match = /^https:\/\/mc4db\.merlindumesnil\.net\/bundles\/cards\/(EN|FR)\/([a-z0-9_]{1,60})\/(\d{5,8}[a-z]?)\.webp$/.exec(url ?? '')
  if (!match || !HAS_MC4DB_RELAY) return url
  const [, language, pack, code] = match
  return `${RELAY_URL}?image=${language === 'FR' ? 'fr/' : ''}${pack}/${code}`
}

/**
 * Le scan français d'une carte officielle chez MC4DB, d'après son code MarvelCDB, à afficher (mc4dbDisplayUrl) ; null
 * hors des boîtes de MC4DB_FRENCH_PACKS.
 *   side  '' (face A, ou la seule), 'b' ou 'c' : l'autre face, de même numéro ("64001a", face 'b' → 64001b)
 */
export function mc4dbFrenchImageUrl(code, side = '') {
  const faceCode = side ? (code ?? '').replace(/[a-z]?$/, side) : code
  const pack = mc4dbFrenchPackOf(faceCode)
  return pack ? mc4dbDisplayUrl(`${MC4DB_SITE_URL}/bundles/cards/FR/${pack}/${faceCode}.webp`) : null
}

/** Une demande au relais : {status, data} (data : le JSON, ou null ; status 0 si le relais ne répond pas). */
export async function askRelay(query, fetchFunction) {
  try {
    const response = await fetchFunction(`${RELAY_URL}?${query}`)
    if (!response.ok) return { status: response.status, data: null }
    const text = await response.text()
    return { status: response.status, data: text ? JSON.parse(text) : null }
  } catch {
    return { status: 0, data: null }
  }
}
