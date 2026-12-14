// Fichier externe (la CSP refuse le script en ligne) : le squelette d'index.html dessine l'agenda, ailleurs il se réduit à la coquille.
;(() => {
  const chemin = location.pathname
  const agenda = /^\/(agenda\/?)?$|^\/e\/[^/]+\/s\/[^/]+\/?(agenda\/?)?$/.test(chemin)
  document.documentElement.classList.add(
    chemin.startsWith('/auth') ? 'sq-vide' : agenda ? 'sq-agenda' : 'sq-neutre',
  )
})()
