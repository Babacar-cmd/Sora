export interface SenegalLawEntry {
  id: string;
  domain: string;
  title: string;
  reference: string;
  keywords: string[];
  summary: string;
  keyInstitutions: string[];
}

export const SENEGAL_LAW_CORPUS: SenegalLawEntry[] = [
  {
    id: 'constitution',
    domain: 'Droit constitutionnel & Institutions',
    title: 'Constitution de la République du Sénégal',
    reference: 'Loi constitutionnelle n° 2001-03 du 22 janvier 2001 (et révisions dont Loi n° 2016-10 du 5 avril 2016)',
    keywords: [
      'constitution',
      'président',
      'assemblée',
      'conseil constitutionnel',
      'droits fondamentaux',
      'libertés',
      'institutions',
      'séparation des pouvoirs',
      'cour suprême',
      'cour des comptes',
    ],
    summary:
      'Texte fondamental fixant l’organisation des pouvoirs exécutif, législatif et judiciaire, la Charte des droits et libertés fondamentaux, les prérogatives du Conseil constitutionnel et le statut de la Cour suprême et de la Cour des comptes.',
    keyInstitutions: [
      'Conseil constitutionnel',
      'Assemblée nationale',
      'Cour suprême',
      'Cour des comptes',
    ],
  },
  {
    id: 'cocc',
    domain: 'Droit civil & Contrats',
    title: 'Code des Obligations Civiles et Commerciales (COCC)',
    reference: 'Loi n° 63-62 du 10 juillet 1963 et textes modificatifs',
    keywords: [
      'cocc',
      'contrat',
      'obligations',
      'responsabilité civile',
      'faute',
      'dommages',
      'vente',
      'bail',
      'créance',
      'civil',
    ],
    summary:
      'Socle du droit sénégalais des contrats et de la responsabilité civile : formation et validité du contrat, inexécution, réparation du préjudice, quasi-contrats, vente et baux (sous réserve des Actes uniformes OHADA pour la matière commerciale).',
    keyInstitutions: [
      'Tribunaux de Grande Instance (TGI)',
      'Tribunaux d’Instance',
      'Cours d’appel',
      'Cour suprême',
    ],
  },
  {
    id: 'code-famille',
    domain: 'Droit des personnes & Famille',
    title: 'Code de la Famille du Sénégal',
    reference: 'Loi n° 72-61 du 12 juin 1972 (modifiée)',
    keywords: [
      'famille',
      'mariage',
      'divorce',
      'succession',
      'héritage',
      'filiation',
      'état civil',
      'régime matrimonial',
      'autorité parentale',
      'pension',
    ],
    summary:
      'Régit l’état civil, le nom, le domicile, les options de mariage (monogamie, polygamie limitée ou illimitée), le divorce, la filiation, les régimes matrimoniaux et le droit des successions (droit commun et droit musulman codifié).',
    keyInstitutions: ['Tribunaux d’Instance', 'Officiers d’état civil'],
  },
  {
    id: 'code-penal',
    domain: 'Droit pénal & Procédure pénale',
    title: 'Code pénal et Code de procédure pénale',
    reference: 'Lois n° 65-60 et n° 65-61 du 21 juillet 1965 (modifiées, dont Loi n° 2008-11 sur la cybercriminalité)',
    keywords: [
      'pénal',
      'infraction',
      'crime',
      'délit',
      'contravention',
      'garde à vue',
      'plainte',
      'cybercriminalité',
      'diffamation',
      'procédure pénale',
      'procureur',
    ],
    summary:
      'Définit les crimes, délits et contraventions, les peines applicables, les règles de garde à vue, d’instruction, de détention provisoire, de prescription et les infractions liées aux technologies de l’information et de la communication.',
    keyInstitutions: [
      'Parquet (Procureur de la République)',
      'Juge d’instruction',
      'Tribunaux correctionnels',
      'Chambres criminelles',
    ],
  },
  {
    id: 'code-travail',
    domain: 'Droit social & Travail',
    title: 'Code du Travail du Sénégal',
    reference: 'Loi n° 97-17 du 1er décembre 1997 (et textes d’application)',
    keywords: [
      'travail',
      'emploi',
      'cdd',
      'cdi',
      'licenciement',
      'salaire',
      'congés',
      'préavis',
      'inspection du travail',
      'grève',
      'syndicat',
      'ipres',
      'css',
    ],
    summary:
      'Encadre les contrats de travail (essai, CDD, CDI), la durée légale, les congés, les fautes et procédures de licenciement (motif personnel ou économique), les délégués du personnel, les conventions collectives et le règlement des différends individuels ou collectifs.',
    keyInstitutions: [
      'Inspection du Travail et de la Sécurité sociale',
      'Tribunaux du Travail',
      'IPRES',
      'Caisse de Sécurité Sociale (CSS)',
    ],
  },
  {
    id: 'foncier-domaine',
    domain: 'Droit foncier & Domanial',
    title: 'Régime foncier, Domaine national et Domaine de l’État',
    reference: 'Loi n° 64-46 du 17 juin 1964 (Domaine national), Loi n° 76-66 (Code du domaine de l’État) et Loi n° 2011-07 (Propriété foncière)',
    keywords: [
      'foncier',
      'terrain',
      'titre foncier',
      'bail',
      'domaine national',
      'délibération',
      'expropriation',
      'affectation',
      'immobilier',
    ],
    summary:
      'Distingue les terres du domaine national (gérées par les collectivités territoriales via affectation/désaffectation sans vente directe), le domaine de l’État (public et privé, baux emphytéotiques/ordinaires) et les titres fonciers immatriculés.',
    keyInstitutions: [
      'Conseils municipaux / Collectivités territoriales',
      'Direction des Impôts et des Domaines (DGID)',
      'Conservation foncière',
    ],
  },
  {
    id: 'decentralisation',
    domain: 'Droit public & Collectivités',
    title: 'Code général des Collectivités territoriales (Acte III)',
    reference: 'Loi n° 2013-10 du 28 décembre 2013',
    keywords: [
      'collectivité',
      'commune',
      'département',
      'maire',
      'décentralisation',
      'acte iii',
      'budget local',
      'préfet',
      'contrôle de légalité',
    ],
    summary:
      'Organise la communalisation intégrale et les deux ordres de collectivités territoriales (communes et départements), leurs compétences transférées, leurs organes délibérants et le contrôle de légalité exercé par les représentants de l’État.',
    keyInstitutions: [
      'Communes et Départements',
      'Préfets et Gouverneurs',
      'Cour des comptes',
    ],
  },
  {
    id: 'numerique-donnees',
    domain: 'Droit du numérique & Données personnelles',
    title: 'Protection des données personnelles & Transactions électroniques',
    reference: 'Loi n° 2008-12 du 25 janvier 2008 (Données personnelles) & Loi n° 2008-08 du 25 janvier 2008 (Transactions électroniques)',
    keywords: [
      'données personnelles',
      'cdp',
      'vie privée',
      'consentement',
      'signature électronique',
      'commerce électronique',
      'numérique',
      'confidentialité',
      'transfert de données',
    ],
    summary:
      'Encadre la collecte, le traitement, la conservation, les droits des personnes concernées (accès, rectification, opposition), les déclarations/autorisations auprès de la CDP, ainsi que la validité juridique des écrits et signatures électroniques.',
    keyInstitutions: [
      'Commission de Protection des Données Personnelles (CDP)',
      'ARTP',
    ],
  },
  {
    id: 'fiscal-cgi',
    domain: 'Droit fiscal & Douanier',
    title: 'Code général des Impôts (CGI)',
    reference: 'Loi n° 2012-31 du 31 décembre 2012 (actualisée par les lois de finances)',
    keywords: [
      'impôt',
      'fiscal',
      'tva',
      'is',
      'irpp',
      'brs',
      'vrs',
      'patente',
      'dgid',
      'ninea',
      'cgU',
      'contribution globale unique',
    ],
    summary:
      'Définit l’impôt sur les sociétés (IS), l’impôt sur le revenu, la Contribution Globale Unique (CGU) pour les PME/TPE, la TVA, les retenues à la source, les droits d’enregistrement, les procédures de contrôle et le contentieux fiscal.',
    keyInstitutions: ['Direction Générale des Impôts et des Domaines (DGID)', 'NINEA'],
  },
  {
    id: 'marches-publics',
    domain: 'Droit administratif & Commande publique',
    title: 'Code des Marchés publics et Partenariats Public-Privé',
    reference: 'Décret n° 2022-2295 du 28 décembre 2022 & Loi n° 2021-23 sur les PPP',
    keywords: [
      'marchés publics',
      'appel d’offres',
      'arcop',
      'dcmp',
      'commande publique',
      'ppp',
      'attribution',
      'recours',
      'délégation de service public',
    ],
    summary:
      'Fixe les principes de libre accès, d’égalité de traitement et de transparence dans la commande publique, les seuils de passation, les procédures d’appel d’offres, l’entente directe encadrée et les recours devant l’ARCOP.',
    keyInstitutions: [
      'ARCOP (Autorité de Régulation de la Commande Publique)',
      'DCMP (Direction Centrale des Marchés Publics)',
    ],
  },
  {
    id: 'ohada',
    domain: 'Droit des affaires (OHADA / UEMOA)',
    title: 'Actes uniformes OHADA & Réglementation UEMOA/BCEAO',
    reference: 'Traité OHADA (1993, révisé 2008) — Actes uniformes d’application directe au Sénégal',
    keywords: [
      'ohada',
      'sarl',
      'sa',
      'sas',
      'gie',
      'société commerciale',
      'rccm',
      'sûretés',
      'injonction de payer',
      'faillite',
      'arbitrage',
      'syscohada',
      'uemoa',
      'bceao',
      'entreprise',
    ],
    summary:
      'Droit supranational directement applicable au Sénégal régissant la création et gouvernance des sociétés (SARL, SA, SAS, SUARL), le statut du commerçant et bail professionnel (AUDCG), les sûretés, le recouvrement simplifié (injonction de payer), les procédures collectives, l’arbitrage et la comptabilité SYSCOHADA.',
    keyInstitutions: [
      'CCJA (Cour Commune de Justice et d’Arbitrage)',
      'Tribunaux de Commerce (dont Tribunal de Commerce Hors Classe de Dakar)',
      'RCCM / APIX',
      'BCEAO',
    ],
  },
];

export function searchSenegalLawReference(rawQuery: unknown): {
  query: string;
  matches: SenegalLawEntry[];
  note: string;
} {
  const query = typeof rawQuery === 'string' ? rawQuery.trim() : '';
  if (!query) {
    return {
      query: '',
      matches: SENEGAL_LAW_CORPUS,
      note: 'Vue d’ensemble des principaux codes et textes applicables au Sénégal. Vérifiez les éventuelles modifications très récentes au Journal officiel si nécessaire.',
    };
  }

  const tokens = query
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 2);

  const scored = SENEGAL_LAW_CORPUS.map((entry) => {
    const haystack = [
      entry.domain,
      entry.title,
      entry.reference,
      entry.summary,
      ...entry.keywords,
      ...entry.keyInstitutions,
    ]
      .join(' ')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

    let score = 0;
    for (const token of tokens) {
      if (haystack.includes(token)) score += 1;
      if (
        entry.keywords.some((k) =>
          k
            .normalize('NFKD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .includes(token)
        )
      ) {
        score += 2;
      }
    }
    return { entry, score };
  })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((item) => item.entry);

  return {
    query,
    matches: scored.length > 0 ? scored.slice(0, 5) : SENEGAL_LAW_CORPUS.slice(0, 5),
    note:
      scored.length > 0
        ? 'Textes de référence identifiés dans le corpus juridique sénégalais. En cas de besoin d’actualisation réglementaire récente (décrets, lois de finances, arrêtés), complétez par une recherche web ciblée.'
        : 'Aucune correspondance exacte trouvée sur ce mot-clé ; principaux codes sénégalais retournés pour orientation. Utilisez web_search_osint si un texte spécifique récent est recherché.',
  };
}
