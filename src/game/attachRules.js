// Ce qu'une carte attache, lu dans son texte anglais (celui de MarvelCDB) : à quoi elle s'attache, et ce qu'elle
// donne en chiffres à la carte qui la porte. Sert au script qui écrit src/data/attachments.json (les cartes des
// boîtes de la table, scripts/card-attachments.mjs) et à l'import des cartes lues sur MarvelCDB (marvelcdb.js).
// Pur et sans dépendance : Node le lit tel quel.
//
// Règle {attachTo, attachBonus?} :
//   attachTo     la sorte de carte qui la reçoit (ATTACH_TARGETS ; engine/attachments.js dit quelles cartes en sont)
//   attachBonus  {hitPoints?, threshold?} : PV en plus de la carte qui la porte (« Attached minion gets +3 hit
//                points »), seuil de menace en plus de la manigance qui la porte (Sous Surveillance : +4)

/**
 * Les cibles d'un attachement : le méchant, un sbire, un ennemi (méchant ou sbire, aussi un personnage nommé :
 * « Attach to Rhino », « Attach to Crossfire »), un allié, un personnage ami (identité ou allié), n'importe quel
 * personnage, l'identité, la manigance principale, une manigance annexe, un environnement.
 */
export const ATTACH_TARGETS = ['villain', 'minion', 'enemy', 'ally', 'character', 'any_character', 'identity', 'main_scheme', 'side_scheme', 'environment']

/** Types de cartes qui peuvent s'attacher : les attachements Rencontre et les améliorations du joueur. */
const ATTACHING_TYPES = ['attachment', 'upgrade']

/**
 * « Attach to the villain. », « Attach this card to your identity », « … or attach this card to your identity »
 * (les Pièges de Kraven) : ce qui suit est la cible.
 */
const ATTACH_PHRASE = /(?:^|[.:]\s*|\n|\bor\s)attach (?:this card |it )?to (?:your |the |an? |that )?([^.\n]*)/i
const HIT_POINTS_BONUS = /\bgets? \+(\d+) hit points?/i
const THRESHOLD_BONUS = /increase the target threat value of attached scheme by (\d+)/i

/** La sorte de cible nommée par la fin de la phrase « Attach to … », ou null si la table ne sait pas l'attacher. */
function targetOf(phrase) {
  const words = phrase.toLowerCase()
  if (/main scheme/.test(words)) return 'main_scheme'
  if (/side scheme/.test(words)) return 'side_scheme'
  if (/environment/.test(words)) return 'environment'
  if (/friendly character/.test(words)) return 'character'
  if (/\bcharacter\b/.test(words)) return 'any_character'
  if (/\bally\b/.test(words)) return 'ally'
  if (/identity|\bhero\b/.test(words)) return 'identity'
  if (/\bminion\b/.test(words)) return 'minion'
  if (/\benemy\b/.test(words)) return 'enemy'
  if (/villain/.test(words)) return 'villain'
  // une autre carte du joueur (amélioration, soutien…) : la table ne l'attache pas
  if (/upgrade|support|attachment|event|player/.test(words)) return null
  // un personnage nommé : le méchant (Rhino, Kang) ou un sbire Némésis (Crossfire, Yellowjacket)
  return 'enemy'
}

/**
 * La règle d'attachement d'une carte de ce type, d'après son texte anglais (balises HTML acceptées), ou null si
 * elle ne s'attache pas. Un attachement Rencontre sans phrase « Attach to » va au méchant (règle du jeu).
 */
export function attachRuleOf(type, englishText) {
  if (!ATTACHING_TYPES.includes(type)) return null
  const text = (englishText ?? '').replace(/<[^>]+>/g, ' ')
  const phrase = ATTACH_PHRASE.exec(text)
  if (!phrase && type !== 'attachment') return null
  const attachTo = phrase ? targetOf(phrase[1]) : 'villain'
  if (!attachTo) return null
  const bonus = {}
  // une manigance ou un environnement n'a pas de PV : « Each Ultron Drone minion gets +1 hit point » (Drones
  // Améliorés, attachés à l'environnement Drones d'Ultron) parle d'autres cartes
  const hitPoints = !['main_scheme', 'side_scheme', 'environment'].includes(attachTo) && HIT_POINTS_BONUS.exec(text)
  if (hitPoints) bonus.hitPoints = Number(hitPoints[1])
  const threshold = THRESHOLD_BONUS.exec(text)
  if (threshold) bonus.threshold = Number(threshold[1])
  return Object.keys(bonus).length ? { attachTo, attachBonus: bonus } : { attachTo }
}
