// Relais MC4DB de développement, greffon Vite (vite.config.js). `npm run dev` et `npm run preview` relaient /api vers
// le script PHP du site, lancé à part sur le port 8000 ; sans lui (pas de PHP sur le poste), /api/mc4db.php ne
// répond pas, et ni les decks de MC4DB ni les cartes qu'on y lit en français (Elektra, Iron Fist :
// src/game/mc4dbRelay.js) ne se chargent. Ce greffon y répond alors lui-même : il lit MC4DB depuis Node (pas de CORS côté serveur), avec les
// mêmes six demandes que server/private/mc4db.php (même liste blanche de valeurs), une à la fois, espacées de
// 0,25 s (MC4DB refuse les rafales), un refus « 429 » retenté une fois, les réponses gardées en mémoire le temps de
// la session (jamais un deck privé). Ni cache disque, ni limite par connexion : un seul joueur, en local.
// Le script PHP garde la main quand il tourne (c'est lui qui part en production) : le port 8000 est vérifié avant
// chaque demande (réponse gardée 5 s). Développement seulement : rien de ce fichier n'entre dans dist/.

import { createConnection } from 'node:net'

const MC4DB_URL = 'https://mc4db.merlindumesnil.net'
const PHP_HOST = '127.0.0.1'
const PHP_PORT = 8000
/** Écart minimal entre deux demandes à MC4DB, en millisecondes (MIN_GAP du relais PHP). */
const MIN_GAP = 250
/** Attente avant de retenter une demande refusée par « 429 », en millisecondes (RETRY_WAIT du relais PHP). */
const RETRY_WAIT = 2000

/**
 * Les demandes acceptées, dans l'ordre de routes() de server/private/mc4db.php (à tenir pareilles) : paramètre →
 * [motif de sa valeur, chemin sur MC4DB, genre de la réponse, gardée en mémoire].
 */
const ROUTES = {
  decklist: [/^\d{1,9}$/, value => `/api/public/decklist/${value}.json`, 'json', true],
  deck: [/^\d{1,9}$/, value => `/api/public/deck/${value}.json`, 'json', false],
  card: [/^\d{5,8}[a-z]?$/, value => `/api/public/card/${value}.json?locale=fr`, 'json', true],
  pack: [/^[a-z0-9_]{1,60}$/, value => `/api/public/cards/${value}.json?locale=fr`, 'json', true],
  author: [/^[\p{L}\p{N}_.\- ]{1,40}$/u, value => `/api/public/decks?${new URLSearchParams({ page: 1, limit: 100, author: value })}`, 'json', true],
  image: [
    /^(fr\/)?[a-z0-9_]{1,60}\/\d{5,8}[a-z]?$/,
    value => {
      const french = /^fr\/([^/]+\/[^/]+)$/.exec(value)
      return french ? `/bundles/cards/FR/${french[1]}.webp` : `/bundles/cards/EN/${value}.webp`
    },
    'image',
    true
  ]
}

/** La demande d'après les paramètres de l'adresse : {url, kind, keep}, ou null (inconnue, ou valeur d'une forme inattendue). */
function route(searchParams) {
  for (const [name, [pattern, path, kind, keep]] of Object.entries(ROUTES)) {
    const values = searchParams.getAll(name)
    if (!values.length) continue
    return values.length === 1 && pattern.test(values[0]) ? { url: MC4DB_URL + path(values[0]), kind, keep } : null
  }
  return null
}

/** Le type d'une image d'après ses premiers octets (WebP, PNG, JPEG), ou null si ce n'en est pas une. */
function imageType(body) {
  if (body.subarray(0, 4).toString('latin1') === 'RIFF' && body.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp'
  if (body.subarray(0, 4).toString('latin1') === '\x89PNG') return 'image/png'
  return body[0] === 0xff && body[1] === 0xd8 && body[2] === 0xff ? 'image/jpeg' : null
}

/** Le type d'une réponse utilisable de MC4DB (un JSON, ou une image selon la demande), ou null. */
function contentTypeOf(body, kind) {
  if (kind === 'image') return imageType(body)
  try {
    return typeof JSON.parse(body.toString('utf8')) === 'object' ? 'application/json; charset=utf-8' : null
  } catch {
    return null
  }
}

const sleep = milliseconds => new Promise(resolve => setTimeout(resolve, Math.max(0, milliseconds)))

async function fetchOnce(url) {
  const response = await fetch(url, { redirect: 'manual', headers: { 'User-Agent': 'MarvelChampionsTable (dev)' } })
  return { status: response.status, body: Buffer.from(await response.arrayBuffer()) }
}

let queue = Promise.resolve()
let lastRequestAt = 0
/** Une demande à MC4DB, après les précédentes et au moins MIN_GAP plus tard ; un « 429 » retenté une fois. */
function fetchPolitely(url) {
  const turn = queue.then(async () => {
    await sleep(lastRequestAt + MIN_GAP - Date.now())
    try {
      const first = await fetchOnce(url)
      if (first.status !== 429) return first
      await sleep(RETRY_WAIT)
      return await fetchOnce(url)
    } finally {
      lastRequestAt = Date.now()
    }
  })
  queue = turn.catch(() => {})
  return turn
}

let phpCheck = null // {at, up} : la dernière vérification du port 8000
/** Le script PHP écoute sur le port 8000 (vérifié au plus toutes les 5 s). */
function phpRelayIsUp() {
  if (phpCheck && Date.now() - phpCheck.at < 5000) return phpCheck.up
  const up = new Promise(resolve => {
    const socket = createConnection({ host: PHP_HOST, port: PHP_PORT })
    const done = listening => {
      socket.destroy()
      resolve(listening)
    }
    socket.setTimeout(300, () => done(false))
    socket.once('connect', () => done(true))
    socket.once('error', () => done(false))
  })
  phpCheck = { at: Date.now(), up }
  return up
}

function send(response, status, contentType, body, cacheState) {
  response.statusCode = status
  response.setHeader('Content-Type', contentType)
  response.setHeader('Cache-Control', 'no-store')
  response.setHeader('X-Content-Type-Options', 'nosniff')
  if (cacheState) response.setHeader('X-Cache', cacheState)
  response.end(body)
}
const fail = (response, status, message) => send(response, status, 'application/json; charset=utf-8', JSON.stringify({ ok: false, message }))

/** Le greffon : /api/mc4db.php servi par Node quand le script PHP ne tourne pas. */
export function mc4dbDevRelay() {
  const kept = new Map() // adresse sur MC4DB → {contentType, body}
  let announced = false
  // ne rien rendre : une fonction rendue par configureServer serait prise pour un crochet à appeler après les autres
  const install = server => void server.middlewares.use(async (request, response, next) => {
    const address = new URL(request.url ?? '/', 'http://localhost')
    if (address.pathname !== '/api/mc4db.php' || (await phpRelayIsUp())) return next()
    if (!announced) {
      announced = true
      server.config.logger.info(`[mc4db] rien sur le port ${PHP_PORT} : /api/mc4db.php lit MC4DB depuis Vite (scripts/mc4db-dev-relay.mjs)`, { timestamp: true })
    }
    if (request.method !== 'GET') return fail(response, 405, 'Méthode non autorisée.')
    const asked = route(address.searchParams)
    if (!asked) return fail(response, 400, 'Demande inconnue : decklist, deck, card, pack, author ou image attendu.')
    const copy = kept.get(asked.url)
    if (copy) return send(response, 200, copy.contentType, copy.body, 'HIT')
    try {
      const { status, body } = await fetchPolitely(asked.url)
      if (status === 404) return fail(response, 404, 'Introuvable sur MC4DB.')
      if (status === 403) return fail(response, 403, 'Accès refusé par MC4DB.')
      if (status === 429) return fail(response, 503, 'MC4DB demande de ralentir : réessayez dans un moment.')
      const contentType = status === 200 ? contentTypeOf(body, asked.kind) : null
      if (!contentType) return fail(response, 502, 'MC4DB ne répond pas. Réessayez plus tard.')
      if (asked.keep) kept.set(asked.url, { contentType, body })
      return send(response, 200, contentType, body, 'MISS')
    } catch (error) {
      server.config.logger.warn(`[mc4db] ${asked.url} : ${error.message}`, { timestamp: true })
      return fail(response, 502, 'MC4DB ne répond pas. Réessayez plus tard.')
    }
  })
  return { name: 'mc4db-dev-relay', configureServer: install, configurePreviewServer: install }
}
