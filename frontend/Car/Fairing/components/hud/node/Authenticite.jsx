// Onglet « Authenticité » de la fenêtre Node : Data Matrix anti-contrefaçon de l'app, sur le modèle du marquage des
// produits (GS1 / « Chestny Znak »). Le serveur signe les informations pratiques de l'app (version, build, date) ;
// le code porte l'adresse de vérification : le scanner avec un lecteur Data Matrix ouvre une page « Authentique »
// seulement si la signature vient du serveur officiel.
import { useEffect, useMemo, useState } from 'react';
import { get } from '@/Computing/api/client';
import { dataMatrix, dataMatrixPath } from './dataMatrix.js';
import { Carte, Etiquette, Fiche, Note, Precision, Section } from './nodeUi.jsx';

/** Zone de silence autour du symbole, en modules (2 conseillés par la norme). */
const QUIET = 2;

/** AAAAMMJJ → JJ/MM/AAAA. */
const dateLisible = (d) => (/^\d{8}$/.test(d || '') ? `${d.slice(6, 8)}/${d.slice(4, 6)}/${d.slice(0, 4)}` : '—');

/** Le symbole en SVG : modules noirs sur fond blanc, quel que soit le thème (sinon les lecteurs échouent). */
function Symbole({ contenu }) {
  const symbole = useMemo(() => dataMatrix(contenu), [contenu]);
  const cote = symbole.size + 2 * QUIET;
  return (
    <svg
      viewBox={`0 0 ${cote} ${cote}`} role="img" aria-label="Data Matrix d’authenticité"
      className="block w-44 h-44 min-[600px]:w-52 min-[600px]:h-52 rounded-md" shapeRendering="crispEdges"
    >
      <rect width={cote} height={cote} fill="#fff" />
      <path d={dataMatrixPath(symbole, QUIET)} fill="#000" />
    </svg>
  );
}

export function Authenticite() {
  // undefined : chargement ; null : serveur injoignable ; objet : certificat signé.
  const [cert, setCert] = useState(undefined);

  useEffect(() => {
    const ctrl = new AbortController();
    get('/authenticite', { signal: ctrl.signal })
      .then((c) => setCert(typeof c?.contenu === 'string' && c.signature ? c : null))
      .catch((e) => { if (e?.name !== 'AbortError') setCert(null); });
    return () => ctrl.abort();
  }, []);

  return (
    <Section numero={1} titre="Data Matrix d’authenticité" sousTitre="Code anti-contrefaçon signé par le serveur officiel">
      <Carte className="flex flex-col min-[600px]:flex-row gap-5 items-center min-[600px]:items-start">
        {/* Le symbole, ou sa place pendant le chargement. */}
        <div className="flex-none flex flex-col items-center gap-1.5">
          {cert ? <Symbole contenu={cert.contenu} /> : <div className="w-44 h-44 min-[600px]:w-52 min-[600px]:h-52 rounded-md bg-hover" aria-hidden="true" />}
          {/* Ligne lisible sous le code, comme sur une étiquette produit. */}
          {cert && <Precision brut className="text-center">{`${cert.version}·${cert.build}·${cert.date}·${cert.signature}`}</Precision>}
        </div>
        {/* Les informations pratiques encodées. */}
        <div className="flex-1 min-w-0 w-full">
          {cert === undefined && <Note className="mt-0">Signature en cours…</Note>}
          {cert === null && <Note className="mt-0">Serveur injoignable : le code ne peut pas être signé hors ligne.</Note>}
          {cert && (
            <>
              <Etiquette couleur="success.main">Signé par le serveur</Etiquette>
              <Fiche
                fixe label="Informations encodées"
                colonnes={[{ largeur: '42%' }, {}]}
                lignes={[
                  ['Application', <span key="a" translate="no">{cert.app}</span>],
                  ['Site officiel', <Precision key="s" brut>{cert.site}</Precision>],
                  ['Version', cert.version],
                  ['Build', <Precision key="b" brut>{cert.build}</Precision>],
                  ['Mise en service', dateLisible(cert.date)],
                  ['Signature', <Precision key="g" brut>{cert.signature}</Precision>],
                ]}
                className="mt-3"
              />
            </>
          )}
        </div>
      </Carte>
      <Note>
        Scannez le code avec un lecteur Data Matrix : il ouvre la page de vérification de www.gobaispace.com, qui répond
        « Authentique » seulement si la signature (HMAC-SHA256 tronqué, clé gardée sur le serveur) correspond à la version,
        au build et à la date. Une copie du site peut recopier l’image, mais pas signer d’autres informations.
      </Note>
    </Section>
  );
}
