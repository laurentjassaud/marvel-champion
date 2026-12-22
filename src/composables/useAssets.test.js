// Les images des cartes lues sur MarvelCDB : le scan français de cgbuilder quand il l'a (src/data/cgbuilder.json),
// sinon celui de MC4DB par le relais pour les boîtes qu'il a en français (Elektra, Iron Fist), sinon le scan
// anglais de MarvelCDB ; avant tout, le scan gardé dans public/cards/ (Archangel).
import { existsSync } from 'node:fs'
import { describe, it, expect } from 'vitest'
import { addImportedDefinitions } from '../game/data.js'
import { cardImageUrl, cgbuilderImageUrl, frenchImageUrl, imageUrlOfDefinition, localScanUrl, CGBUILDER_IMAGES_URL } from './useAssets.js'

const MARVELCDB = 'https://fr.marvelcdb.com/bundles/cards'

describe('scans français de cgbuilder', () => {
  it('trouve le dossier de cgbuilder, qui ne suit pas toujours le préfixe MarvelCDB', () => {
    expect(cgbuilderImageUrl('06001a')).toBe(`${CGBUILDER_IMAGES_URL}/6/1A.jpg`)
    // Captain America : 03 sur MarvelCDB, dossier 2 sur cgbuilder ; Le Faucon : 53, dossier 54
    expect(cgbuilderImageUrl('03001a')).toBe(`${CGBUILDER_IMAGES_URL}/2/1A.jpg`)
    expect(cgbuilderImageUrl('53020')).toBe(`${CGBUILDER_IMAGES_URL}/54/20.jpg`)
    // une carte à une face que cgbuilder range comme une face A
    expect(cgbuilderImageUrl('26002')).toBe(`${CGBUILDER_IMAGES_URL}/26/2A.jpg`)
  })

  it('la face B d\'un héros est son alter ego, de même numéro ; un code sans lettre n\'a pas d\'autre face', () => {
    expect(cgbuilderImageUrl('06001a', 'b')).toBe(`${CGBUILDER_IMAGES_URL}/6/1B.jpg`)
    expect(cgbuilderImageUrl('54010', 'b')).toBeNull()
  })

  it('les faces A et B que cgbuilder inverse par rapport à MarvelCDB sont échangées (Tornade : 1A imprimé est Ororo Munroe)', () => {
    // MarvelCDB 36001a est Tornade (héros) ; cgbuilder suit la carte imprimée, où 1A est l'alter ego
    expect(cgbuilderImageUrl('36001a')).toBe(`${CGBUILDER_IMAGES_URL}/35/1B.jpg`)
    expect(cgbuilderImageUrl('36001a', 'b')).toBe(`${CGBUILDER_IMAGES_URL}/35/1A.jpg`)
    // de même pour Gambit, Wolverine, Phénix, Cyclope, Colossus, Shadowcat, Groot, Rocket Raccoon
    expect(cgbuilderImageUrl('37001a')).toBe(`${CGBUILDER_IMAGES_URL}/39/1B.jpg`)
    expect(cgbuilderImageUrl('16001a', 'b')).toBe(`${CGBUILDER_IMAGES_URL}/16/1A.jpg`)
    // un héros dans le bon sens ne bouge pas
    expect(cgbuilderImageUrl('38001a')).toMatch(/\/1A\.jpg$/)
  })

  it('les faces A et B d\'un même numéro : le verso d\'une carte recto verso, ou des variantes d\'une même carte', () => {
    // Intangible / Dense (Vision) : une carte recto verso sous un seul code, 2A et 2B chez cgbuilder
    expect(cgbuilderImageUrl('26002')).toBe(`${CGBUILDER_IMAGES_URL}/26/2A.jpg`)
    expect(cgbuilderImageUrl('26002', 'b')).toBe(`${CGBUILDER_IMAGES_URL}/26/2B.jpg`)
    // Feux d'Artifices (Jubilé) : deux exemplaires que MarvelCDB distingue (47007a, 47007b), une seule image chez cgbuilder
    expect(cgbuilderImageUrl('47007a')).toBe(`${CGBUILDER_IMAGES_URL}/47/7.jpg`)
    expect(cgbuilderImageUrl('47007b')).toBe(`${CGBUILDER_IMAGES_URL}/47/7.jpg`)
  })

  it('rien pour une carte que cgbuilder n\'a pas (une boîte pas encore traduite) ni pour un code inconnu', () => {
    expect(cgbuilderImageUrl('63001a')).toBeNull()
    expect(cgbuilderImageUrl('sans-code')).toBeNull()
    expect(cgbuilderImageUrl(undefined)).toBeNull()
  })

  it('une carte importée prend le scan de cgbuilder, sinon celui de MC4DB en français, sinon celui de MarvelCDB', () => {
    addImportedDefinitions([
      { id: 'cdb-54010', code: '54010', name: 'Masque de l\'Hiver', type: 'upgrade', faction: 'hero', set: 'winter_soldier', quantity: 1, imageUrl: `${MARVELCDB}/54010.png` },
      {
        id: 'cdb-63001a', code: '63001a', name: 'Elektra', type: 'hero', faction: 'hero', set: 'elektra', quantity: 1, backName: 'Elektra Natchios',
        backType: 'alter_ego', imageUrl: `${MARVELCDB}/63001a.png`, backImageUrl: `${MARVELCDB}/63001b.png`
      },
      // une boîte que ni cgbuilder ni MC4DB n'ont en français
      {
        id: 'cdb-65001a', code: '65001a', name: 'Héros Inconnu', type: 'hero', faction: 'hero', set: 'inconnu', quantity: 1, backName: 'Alter Ego Inconnu',
        backType: 'alter_ego', imageUrl: `${MARVELCDB}/65001a.png`, backImageUrl: `${MARVELCDB}/65001b.png`
      }
    ])
    expect(cardImageUrl({ definitionId: 'cdb-54010', side: 0 })).toBe(`${CGBUILDER_IMAGES_URL}/53/10.jpg`)
    expect(imageUrlOfDefinition('cdb-54010')).toBe(`${CGBUILDER_IMAGES_URL}/53/10.jpg`)
    expect(cardImageUrl({ definitionId: 'cdb-63001a', side: 0 })).toBe('/api/mc4db.php?image=fr/elektra_by_ffg/63001a')
    expect(cardImageUrl({ definitionId: 'cdb-63001a', side: 1 })).toBe('/api/mc4db.php?image=fr/elektra_by_ffg/63001b')
    expect(cardImageUrl({ definitionId: 'cdb-65001a', side: 0 })).toBe(`${MARVELCDB}/65001a.png`)
    expect(cardImageUrl({ definitionId: 'cdb-65001a', side: 1 })).toBe(`${MARVELCDB}/65001b.png`)
  })
})

describe('scans français gardés dans public/cards/', () => {
  it('Archangel, troisième face d\'Angel que cgbuilder n\'a pas : le scan de cards/angel, avant l\'image de MarvelCDB', () => {
    const archangel = `${import.meta.env.BASE_URL}cards/angel/42001c.jpg`
    expect(existsSync(new URL('../../public/cards/angel/42001c.jpg', import.meta.url))).toBe(true)
    expect(localScanUrl('42001c')).toBe(archangel)
    expect(frenchImageUrl('42001c')).toBe(archangel)
    expect(localScanUrl('42001a')).toBeNull()
    addImportedDefinitions([{
      id: 'cdb-42001a', code: '42001a', name: 'Angel', type: 'hero', faction: 'hero', set: 'angel', quantity: 1,
      backName: 'Warren Worthington III', backType: 'alter_ego', thirdName: 'Archangel', thirdCode: '42001c',
      imageUrl: `${MARVELCDB}/42001a.png`, backImageUrl: `${MARVELCDB}/42001b.png`, thirdImageUrl: `${MARVELCDB}/42001c.png`
    }])
    // ses faces A et B restent celles de cgbuilder ; Archangel, sa face C, le scan gardé
    expect(cardImageUrl({ definitionId: 'cdb-42001a', side: 0 })).toBe(`${CGBUILDER_IMAGES_URL}/41/1A.jpg`)
    expect(cardImageUrl({ definitionId: 'cdb-42001a', side: 1 })).toBe(`${CGBUILDER_IMAGES_URL}/41/1B.jpg`)
    expect(cardImageUrl({ definitionId: 'cdb-42001a', side: 2 })).toBe(archangel)
  })
})
