/**
 * Client de l'espace connecté : le script serveur api/account.php (server/README.md partie 9). La session est un
 * cookie HttpOnly posé par le serveur, que le navigateur renvoie seul : l'appli ne le voit jamais.
 *
 * L'URL se règle avec VITE_ACCOUNT_URL (fichier .env). Par défaut /api/account.php à la racine du site, même si
 * l'appli est servie sous un sous-chemin (BASE_PATH) ; en développement, le proxy /api de Vite (vite.config.js).
 * Pas de serveur dans la version artefact : l'espace connecté n'y est pas proposé (ACCOUNT_AVAILABLE).
 */
const ENDPOINT = import.meta.env.VITE_ACCOUNT_URL || '/api/account.php'
const TIMEOUT_MS = 15_000

/** L'espace connecté est proposé : pas dans la version artefact, d'où le script serveur n'est pas joignable. */
export const ACCOUNT_AVAILABLE = import.meta.env.MODE !== 'artifact'

export class AccountError extends Error {
  /**
   * @param {'offline'|'network'|'timeout'|'validation'|'unauthorized'|'unverified'|'rate-limit'|'conflict'|'closed'|'rejected'|'server'} kind
   * @param {string} message message prêt à afficher
   * @param {{status?: number, fields?: Record<string, string>}} [details] statut HTTP, erreurs par champ
   */
  constructor(kind, message, { status = 0, fields = {} } = {}) {
    super(message)
    this.name = 'AccountError'
    this.kind = kind
    this.status = status
    this.fields = fields
  }
}

/** Le genre d'erreur d'une réponse refusée, d'après son statut (et son code : un compte pas encore confirmé). */
function kindOf(status, data) {
  if (status === 401) return 'unauthorized'
  if (status === 403 && data?.code === 'unverified') return 'unverified'
  if (status === 422) return 'validation'
  if (status === 429) return 'rate-limit'
  if (status === 409) return 'conflict'
  if (status === 503) return 'closed'
  return status >= 400 && status < 500 ? 'rejected' : 'server'
}

/**
 * Un appel à l'API : GET sans corps, POST avec un corps JSON. Rend la réponse (sans `ok`), ou lance une
 * AccountError au message en français : celui du serveur s'il en donne un, sinon un message d'ici.
 *   fetchFunction  la fonction d'appel réseau (les tests en donnent une fausse)
 */
export async function callAccount(action, payload = null, fetchFunction = (...args) => fetch(...args)) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new AccountError('offline', 'Vous êtes hors ligne. Réessayez une fois connecté à Internet.')
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  let response
  try {
    response = await fetchFunction(`${ENDPOINT}?action=${encodeURIComponent(action)}`, {
      method: payload === null ? 'GET' : 'POST',
      headers: payload === null ? { Accept: 'application/json' } : { 'Content-Type': 'application/json', Accept: 'application/json' },
      credentials: 'same-origin',
      body: payload === null ? undefined : JSON.stringify(payload),
      signal: controller.signal
    })
  } catch (error) {
    if (error.name === 'AbortError') throw new AccountError('timeout', 'Le serveur met trop de temps à répondre. Réessayez dans un instant.')
    throw new AccountError('network', 'Impossible de joindre le serveur. Vérifiez votre connexion.')
  } finally {
    clearTimeout(timer)
  }

  let data = null
  try {
    data = await response.json()
  } catch {
    // réponse non JSON (page d'erreur Apache, proxy…) : traitée plus bas
  }
  if (response.ok && data?.ok) {
    const { ok, ...rest } = data
    return rest
  }
  const kind = kindOf(response.status, data)
  const message = typeof data?.message === 'string' && response.status < 500
    ? data.message
    : 'Le service est momentanément indisponible. Réessayez plus tard.'
  throw new AccountError(kind, message, { status: response.status, fields: data?.errors ?? {} })
}

// le compte
export const fetchMe = () => callAccount('me')
export const login = (email, password) => callAccount('login', { email, password })
export const register = payload => callAccount('register', payload)
export const logout = () => callAccount('logout', {})
export const resendVerification = email => callAccount('resend', { email })
export const forgotPassword = email => callAccount('forgot', { email })
export const updateProfile = name => callAccount('profile', { name })
export const changePassword = (current, password) => callAccount('password', { current, password })
export const deleteAccount = password => callAccount('delete', { password })

// ses données
export const fetchDecks = () => callAccount('decks')
export const saveDeck = deck => callAccount('deck-save', { deck })
export const deleteDeck = (key, deletedAt) => callAccount('deck-delete', { key, deletedAt })
export const recordGame = game => callAccount('game', game)
export const cancelGame = uid => callAccount('game-cancel', { uid })
/** Les parties jouées sans compte dans ce navigateur, ajoutées au compte : rend {added, invalid, full}. */
export const importGames = games => callAccount('games-import', { games })
export const fetchStats = () => callAccount('stats')
export const fetchCampaigns = () => callAccount('campaigns')
export const saveCampaign = campaign => callAccount('campaign-save', { campaign })
export const deleteCampaign = (id, deletedAt) => callAccount('campaign-delete', { id, deletedAt })
