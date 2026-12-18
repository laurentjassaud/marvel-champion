// Une bulle posée sur une carte de la table, mais hors de la table : la table (z-index 1, isolée, main.css) reste
// sous la barre du haut (z-index 3), et une bulle qui déborde au-dessus d'une carte doit passer par-dessus le bandeau
// rouge du titre. Posée sur la page (enfant direct de .app, en position absolue), elle suit la carte à chaque image :
// sa place à l'écran (glissée, inclinée, distribuée, rejouée, rétrécie par « Taille ») et son opacité (cachée avant
// sa distribution, estompée pendant un glisser). La bulle « YEAH! » du méchant actif (ActiveVillainMark).
import { watch, onBeforeUnmount } from 'vue'

/**
 * Garde `element` (une ref) sur le coin haut droit de la carte `cardId` (une ref ou un computed ; null : rien à
 * suivre). `placement`, en largeurs de carte : `width`, la largeur de la bulle ; `right` et `top`, ses débords à
 * droite et au-dessus de la carte. Sur une carte inclinée, c'est le coin du rectangle qu'elle occupe à l'écran. Une
 * carte sélectionnée a ses boutons + et − contre son bord droit (CardCounterSteps) : la bulle ne déborde plus à droite.
 * `held` (une ref, facultative) : tant qu'il est vrai, la bulle reste où l'a mise celui qui la glisse.
 */
export function useFollowCard(element, cardId, { width, right, top, held = null }) {
  let frame = 0
  let cardElement = null
  // ce qui est déjà dessiné : rien n'est récrit tant que la carte ne bouge pas
  let drawn = ''

  function follow() {
    frame = requestAnimationFrame(follow)
    const bubble = element.value
    if (!bubble || held?.value) return
    if (!cardElement?.isConnected || cardElement.dataset.id !== cardId.value) {
      cardElement = document.querySelector(`.table > .card[data-id="${cardId.value}"]`)
    }
    const page = bubble.offsetParent
    let box = null
    let state = 'hidden'
    if (cardElement && page) {
      // le rectangle à l'écran : celui de la carte inclinée, en vol pendant sa distribution… ; sa largeur, droite
      const card = cardElement.getBoundingClientRect()
      const origin = page.getBoundingClientRect()
      const cardWidth = cardElement.offsetWidth
      const bubbleWidth = cardWidth * width
      const overflowRight = cardElement.classList.contains('sel') ? 0 : right
      box = {
        x: card.right + cardWidth * overflowRight - bubbleWidth - origin.left,
        y: card.top - cardWidth * top - origin.top,
        width: bubbleWidth,
        opacity: getComputedStyle(cardElement).opacity
      }
      state = `${box.x.toFixed(1)} ${box.y.toFixed(1)} ${box.width.toFixed(1)} ${box.opacity}`
    }
    if (state === drawn) return
    drawn = state
    // invisible, elle ne capte rien non plus (la bulle « YEAH! » se glisse) ; visible, main.css décide (cachée sous
    // l'accueil pendant un changement de scène)
    if (!box) { Object.assign(bubble.style, { opacity: '0', visibility: 'hidden' }); return }
    Object.assign(bubble.style, {
      width: `${box.width}px`, transform: `translate(${box.x}px, ${box.y}px)`, opacity: box.opacity,
      visibility: Number(box.opacity) > 0 ? '' : 'hidden'
    })
  }

  watch(cardId, id => {
    cancelAnimationFrame(frame)
    cardElement = null
    drawn = ''
    if (id) frame = requestAnimationFrame(follow)
  }, { immediate: true })
  // lâchée, la bulle retourne sur sa carte (ou sur la nouvelle)
  if (held) watch(held, isHeld => { if (!isHeld) drawn = '' })
  onBeforeUnmount(() => cancelAnimationFrame(frame))
}
