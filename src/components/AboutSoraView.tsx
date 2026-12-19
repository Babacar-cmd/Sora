import { SoraAvatar } from './SoraAvatar';

export function AboutSoraView() {
  return (
    <div className="max-w-4xl xl:max-w-5xl mx-auto py-6 sm:py-10 px-4 sm:px-6 pb-safe space-y-8 sm:space-y-10">
      <div className="flex flex-col sm:flex-row items-center sm:items-center text-center sm:text-left gap-5 sm:gap-6 pb-7 sm:pb-8 border-b border-[#E6E5DF] dark:border-[#242C32]">
        <SoraAvatar size="xl" />
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl lg:text-[28px] font-bold tracking-tight text-[#18181B] dark:text-[#F5F4EF]">
            Sora, conseillère analytique et conversationnelle
          </h1>
          <p className="mt-2 text-sm sm:text-base text-[#52525B] dark:text-[#A1A8B0] leading-relaxed">
            Conçue pour des échanges posés, structurés et factuels — à l’écrit comme à l’oral — afin d’éclairer vos décisions techniques, institutionnelles et stratégiques autour de l’architecture logicielle, de la cybersécurité, des données et des enjeux de développement.
          </p>
        </div>
      </div>

      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 sm:gap-8">
        <div>
          <h2 className="text-base font-semibold text-[#18181B] dark:text-[#F1F0EA]">
            01. Trois modes en continuité
          </h2>
          <p className="mt-2 text-sm text-[#52525B] dark:text-[#A1A8B0] leading-relaxed">
            Passez librement du mode écrit au mode vocal bidirectionnel en temps réel, ou combinez les deux en mode mixte. Le fil de votre conversation reste intact d’un mode à l’autre.
          </p>
        </div>

        <div>
          <h2 className="text-base font-semibold text-[#18181B] dark:text-[#F1F0EA]">
            02. Français, wolof et anglais
          </h2>
          <p className="mt-2 text-sm text-[#52525B] dark:text-[#A1A8B0] leading-relaxed">
            Sora s’adapte à votre registre — français courant, professionnel ou familier — tout en comprenant et en utilisant naturellement le wolof et l’anglais.
          </p>
        </div>

        <div>
          <h2 className="text-base font-semibold text-[#18181B] dark:text-[#F1F0EA]">
            03. Mémoire transparente et consentie
          </h2>
          <p className="mt-2 text-sm text-[#52525B] dark:text-[#A1A8B0] leading-relaxed">
            Vous gardez un contrôle total sur ce que Sora retient. Vous pouvez activer ou mettre en pause la mémoire à tout moment, consulter chaque note, la corriger ou la supprimer.
          </p>
        </div>

        <div>
          <h2 className="text-base font-semibold text-[#18181B] dark:text-[#F1F0EA]">
            04. Vérifications numériques responsables
          </h2>
          <p className="mt-2 text-sm text-[#52525B] dark:text-[#A1A8B0] leading-relaxed">
            Pour les vérifications personnelles comme le contrôle d’une adresse e-mail, Sora demande toujours votre autorisation explicite avant d’analyser les données publiques disponibles.
          </p>
        </div>

        <div>
          <h2 className="text-base font-semibold text-[#18181B] dark:text-[#F1F0EA]">
            05. Architecture, cybersécurité, cloud et tests
          </h2>
          <p className="mt-2 text-sm text-[#52525B] dark:text-[#A1A8B0] leading-relaxed">
            Conception d’architectures logicielles claires, bonnes pratiques de cybersécurité défensive (OWASP, moindre privilège), déploiement cloud conteneurisé et stratégies de tests automatisés.
          </p>
        </div>

        <div>
          <h2 className="text-base font-semibold text-[#18181B] dark:text-[#F1F0EA]">
            06. Analyse de données et API intelligentes
          </h2>
          <p className="mt-2 text-sm text-[#52525B] dark:text-[#A1A8B0] leading-relaxed">
            Exploration statistique exacte, détection de tendances ou d’anomalies, structuration SQL et conception d’intégrations d’API intelligentes fiables avec streaming, outils et gestion des quotas.
          </p>
        </div>

        <div>
          <h2 className="text-base font-semibold text-[#18181B] dark:text-[#F1F0EA]">
            07. Partage multimédia, présentations et liens publics
          </h2>
          <p className="mt-2 text-sm text-[#52525B] dark:text-[#A1A8B0] leading-relaxed">
            Partagez des images et des vidéos directement dans la discussion ou demandez à Sora de préparer une présentation exportée en PDF, Word et PowerPoint avec un lien public personnalisable à tout moment.
          </p>
        </div>

        <div>
          <h2 className="text-base font-semibold text-[#18181B] dark:text-[#F1F0EA]">
            08. Comparatif de systèmes &amp; choix technologiques
          </h2>
          <p className="mt-2 text-sm text-[#52525B] dark:text-[#A1A8B0] leading-relaxed">
            Benchmark structuré des systèmes, architectures, bases de données, stacks applicatives et plateformes de déploiement avec matrice décisionnelle pondérée pour guider vos choix techniques.
          </p>
        </div>

        <div>
          <h2 className="text-base font-semibold text-[#18181B] dark:text-[#F1F0EA]">
            09. Maîtrise du droit sénégalais &amp; cadre OHADA
          </h2>
          <p className="mt-2 text-sm text-[#52525B] dark:text-[#A1A8B0] leading-relaxed">
            Connaissance structurée des grands codes et textes du Sénégal (Constitution, COCC, Code de la famille, Code du travail, Code pénal, foncier, CGI, marchés publics, protection des données CDP) ainsi que des Actes uniformes OHADA et directives UEMOA/CEDEAO.
          </p>
        </div>

        <div className="md:col-span-2 xl:col-span-1">
          <h2 className="text-base font-semibold text-[#18181B] dark:text-[#F1F0EA]">
            10. Académie de piratage éthique
          </h2>
          <p className="mt-2 text-sm text-[#52525B] dark:text-[#A1A8B0] leading-relaxed">
            Cours progressifs du niveau débutant à avancé avec comparaisons code vulnérable vs sécurisé, exercices guidés sur laboratoires légaux et quiz interactifs dans le respect de la Loi n° 2008-11.
          </p>
        </div>
      </section>
    </div>
  );
}
