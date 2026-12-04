// Désinstallation des anciens caches (cahier des charges, 8.2) : le site ne garde rien sur l'appareil.
// Un navigateur qui a connu l'ancienne version redemande ce fichier ; il efface alors ses caches et se retire.

self.addEventListener('install', () => {
  self.skipWaiting();                                              // prend la place de l'ancien service sans attendre
});

self.addEventListener('activate', (evenement) => {   // quand ce service prend la main
  evenement.waitUntil(   // le navigateur attend la fin du ménage
    caches   // caches du site sur cet appareil
      .keys()                                                      // liste des caches laissés par l'ancienne version
      .then((noms) => Promise.all(noms.map((nom) => caches.delete(nom))))   // efface chacun d'eux
      .then(() => self.registration.unregister()),                 // puis ce service se désinstalle lui-même
  );
});
