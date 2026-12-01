// La synchronisation de ce que l'appli garde dans le navigateur avec l'espace connecté : les decks (stores/decks.js)
// et les campagnes (stores/campaigns.js). Chaque élément porte sa clé et l'heure de son dernier changement (heures ISO
// de Date.toISOString, comparables comme du texte) ; un élément effacé laisse sur le compte une trace {clé, deletedAt}.
// Fonction pure, sans Vue ni réseau.

/**
 * Les éléments du navigateur et ceux du compte, réunis : le plus récent de chaque clé l'emporte (timeField) ; un élément
 * que le compte a effacé après l'avoir vu ici (deleted : {[keyField], deletedAt}) est retiré. Rend {items : la liste
 * réunie, du plus récent au plus ancien ; upload : les éléments d'ici que le compte n'a pas, ou dans une version plus
 * ancienne, à lui envoyer}.
 */
export function mergeRecords(local = [], remote = [], deleted = [], keyField = 'key', timeField = 'savedAt') {
  const deletedAt = Object.fromEntries(deleted.map(entry => [entry[keyField], entry.deletedAt]))
  const remoteByKey = Object.fromEntries(remote.map(item => [item[keyField], item]))
  const merged = new Map()
  const upload = []
  for (const item of local) {
    const key = item[keyField]
    const time = item[timeField] ?? ''
    if (deletedAt[key] && deletedAt[key] >= time) continue // effacé ailleurs, après
    const other = remoteByKey[key]
    if (other && (other[timeField] ?? '') >= time) continue // le compte a le même, ou plus récent
    merged.set(key, item)
    upload.push(item)
  }
  for (const item of remote) if (!merged.has(item[keyField])) merged.set(item[keyField], item)
  const items = [...merged.values()].sort((first, second) => (second[timeField] ?? '').localeCompare(first[timeField] ?? ''))
  return { items, upload }
}
