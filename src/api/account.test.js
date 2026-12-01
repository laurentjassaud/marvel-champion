// Le client de l'espace connecté (api/account.js) : les appels envoyés au script serveur, et ses réponses traduites
// en erreurs lisibles, avec un faux réseau.
import { describe, it, expect } from 'vitest'
import { callAccount, AccountError } from './account.js'

/** Une fausse réponse du serveur : son statut et son corps JSON (null : pas du JSON). */
const answer = (status, body, sent = []) => async (url, init) => {
  sent.push({ url, init })
  return { ok: status >= 200 && status < 300, status, json: async () => { if (body === null) throw new SyntaxError('pas du JSON'); return body } }
}
const failure = async promise => { try { await promise } catch (error) { return error } return null }

describe('espace connecté : le client de l’API', () => {
  it('GET sans corps, POST en JSON, avec le cookie de session du site ; la réponse sans son « ok »', async () => {
    const sent = []
    expect(await callAccount('me', null, answer(200, { ok: true, account: { id: 1 } }, sent))).toEqual({ account: { id: 1 } })
    expect(sent[0].url).toBe('/api/account.php?action=me')
    expect(sent[0].init).toMatchObject({ method: 'GET', credentials: 'same-origin', body: undefined })
    await callAccount('login', { email: 'a@b.fr', password: 'x' }, answer(200, { ok: true }, sent))
    expect(sent[1].init).toMatchObject({ method: 'POST', headers: { 'Content-Type': 'application/json' } })
    expect(JSON.parse(sent[1].init.body)).toEqual({ email: 'a@b.fr', password: 'x' })
  })

  it('les refus : le message du serveur, le genre d’erreur, les erreurs par champ', async () => {
    const invalid = await failure(callAccount('register', {}, answer(422, { ok: false, message: 'Certains champs sont à corriger.', errors: { email: 'Adresse non valide.' } })))
    expect(invalid).toBeInstanceOf(AccountError)
    expect(invalid).toMatchObject({ kind: 'validation', status: 422, message: 'Certains champs sont à corriger.', fields: { email: 'Adresse non valide.' } })
    expect(await failure(callAccount('me', null, answer(401, { ok: false, message: 'Vous n’êtes pas connecté.' })))).toMatchObject({ kind: 'unauthorized' })
    expect(await failure(callAccount('login', {}, answer(403, { ok: false, message: 'Confirmez d’abord votre adresse.', code: 'unverified' })))).toMatchObject({ kind: 'unverified', message: 'Confirmez d’abord votre adresse.' })
    expect(await failure(callAccount('login', {}, answer(429, { ok: false, message: 'Trop de demandes.' })))).toMatchObject({ kind: 'rate-limit' })
    expect(await failure(callAccount('deck-save', {}, answer(409, { ok: false, message: 'Trop de decks.' })))).toMatchObject({ kind: 'conflict' })
    expect(await failure(callAccount('register', {}, answer(503, { ok: false, message: 'Fermé.' })))).toMatchObject({ kind: 'closed' })
  })

  it('une panne : un message d’ici, jamais une page d’erreur du serveur', async () => {
    const crashed = await failure(callAccount('me', null, answer(500, null)))
    expect(crashed).toMatchObject({ kind: 'server', message: 'Le service est momentanément indisponible. Réessayez plus tard.' })
    const offline = await failure(callAccount('me', null, async () => { throw new TypeError('Failed to fetch') }))
    expect(offline).toMatchObject({ kind: 'network' })
  })
})
