import type { Couche, Source } from '../contrat/cartes';                // formes servies

/** Réglage neutre des couleurs : les mosaïques de NASA Trek sont montrées telles qu'elles sont publiées. */
const NEUTRE = { gamma: 1, luminosite: 1, contraste: 1, saturation: 1 };

/** Une mosaïque de NASA Trek, avec ce que son service ne dit pas de lui-même. */
interface Mosaique {
  id: string;                     // identifiant stable de la source
  nom: string;                    // nom affiché de la source
  corps: string;                  // nom de l'astre dans les adresses de Trek : « Mars »
  produit: string;                // nom de la mosaïque chez Trek
  dernier: number;                // dernier niveau servi, lu dans ses capacités WMTS
  equipes: string;                // mission et équipes à citer
  portail: string;                // portail Trek de l'astre : « mars »
}

/**
 * Source d'une mosaïque de NASA Trek (chapitre 8 : cartes des astres) : tuiles JPEG de 256 pixels en grille géographique,
 * deux tuiles au premier niveau, ouvertes et sans clé. Au-delà de son dernier niveau, CesiumJS agrandit ce niveau.
 */
function trek({ id, nom, corps, produit, dernier, equipes, portail }: Mosaique): Source {
  return {   // source servie
    id,                                                         // identifiant stable
    nom,                                                        // nom de la source
    grille: 'geographique',                                     // longitude et latitude à pas égaux
    tuiles: `https://trek.nasa.gov/tiles/${corps}/EQ/${produit}/1.0.0/default/default028mm/{z}/{y}/{x}.jpg`,   // WMTS de Trek : niveau, rangée, colonne
    bord: null,                                                 // la mosaïque couvre tout l'astre
    debit: null,                                                // aucune image du bord
    blanc: false,                                               // le blanc est une surface claire
    niveaux: [0, dernier],                                      // tous ses niveaux
    emprise: null,                                              // l'astre entier
    marges: [0, 0],                                             // sans contour, sans bande
    couleurs: NEUTRE,                                           // telle quelle
    mer: null,                                                  // une image
    credit: `${equipes} · ${corps} Trek, NASA Solar System Treks`,   // équipes de la mission, puis le service
    lien: `https://trek.nasa.gov/${portail}/`,                  // portail de l'astre
  };
}

/** Couche unique d'un astre cartographié par NASA Trek : son imagerie, nommée comme celle de la Terre. */
function imagerie(source: Source): Couche[] {
  return [{ id: 'imagerie', noms: { fr: 'Imagerie', en: 'Imagery' }, sources: [source] }];   // fond de carte par défaut (EF-204)
}

/**
 * Fonds de carte des astres solides cartographiés par NASA Trek (EF-401), un par astre : Mercure dans la mosaïque en couleurs
 * renforcées de MESSENGER, fond par défaut de l'ancienne version ; Mars dans la mosaïque en couleurs de Viking ; Cérès dans la
 * mosaïque de la caméra de Dawn. La Lune, Vénus et les satellites de Jupiter et de Saturne arrivent avec leurs PR du lot 5.
 */
export const couchesTrek: Readonly<Record<string, readonly Couche[]>> = {
  mercure: imagerie(trek({ id: 'messenger-mdis-couleurs', nom: 'MESSENGER MDIS – Couleurs renforcées', corps: 'Mercury', produit: 'Mercury_MESSENGER_MDIS_Basemap_EnhancedColor_Mosaic_Global_665m', dernier: 7, equipes: 'NASA/JHUAPL/Carnegie Institution of Washington – MESSENGER MDIS', portail: 'mercury' })),   // 665 m par pixel, niveaux 0 à 7
  mars: imagerie(trek({ id: 'viking-mdim21-couleurs', nom: 'Viking MDIM 2.1 – Couleurs', corps: 'Mars', produit: 'Mars_Viking_MDIM21_ClrMosaic_global_232m', dernier: 7, equipes: 'NASA/JPL-Caltech/USGS – Viking MDIM 2.1', portail: 'mars' })),   // 232 m par pixel, niveaux 0 à 7
  ceres: imagerie(trek({ id: 'dawn-fc-2016', nom: 'Dawn FC – Mosaïque globale 2016', corps: 'Ceres', produit: 'Ceres_Dawn_FC_DLR_global_59ppd_Feb2016', dernier: 5, equipes: 'NASA/JPL-Caltech/UCLA/MPS/DLR/IDA – Dawn Framing Camera', portail: 'ceres' })),   // 59 pixels par degré, niveaux 0 à 5
};
