import type { Modele } from '../../contrat/astres';                     // forme servie

/**
 * Modèles 3D de Phobos et de Deimos (EF-202, annexe B) : ceux de la NASA (NASA/JPL-Caltech), importés dans le projet, leur texture
 * réencodée en JPEG et leurs indices sur 16 bits. Le repère de l'UAI est posé sur leur nœud, lu sur leur texture : les deux calottes
 * polaires et la bande de l'équateur, l'est vers la droite. Phobos a le méridien d'origine au centre de sa bande, au bout de son grand
 * axe, le cratère Stickney à 49° ouest ; Deimos, dont la bande ne porte pas de repère lisible, a le sien sur son grand axe, tourné
 * vers Mars comme le veut l'UAI.
 */
export const modeles: Readonly<Record<string, Modele>> = {
  phobos: {   // Phobos
    nom: 'Phobos – Modèle 3D de la NASA',                               // nom de la source
    adresse: '/modeles/phobos.glb',                                       // 1,1 Mo : 16 449 sommets, texture de 2 048 pixels
    credit: 'NASA/JPL-Caltech',                                           // crédit de la NASA
    lien: 'https://science.nasa.gov/resource/phobos-mars-moon-3d-model/', // page de la ressource
  },
  deimos: {   // Deimos
    nom: 'Deimos – Modèle 3D de la NASA',                               // nom de la source
    adresse: '/modeles/deimos.glb',                                       // 0,8 Mo : 16 649 sommets, texture de 1 024 pixels
    credit: 'NASA/JPL-Caltech',                                           // crédit de la NASA
    lien: 'https://science.nasa.gov/resource/deimos-mars-moon-3d-model/', // page de la ressource
  },
};
