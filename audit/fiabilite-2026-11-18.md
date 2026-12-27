# Audit de Fiabilité, Qualité du Code & Accessibilité — Belora
**Date** : 18 novembre 2026  
**Périmètre** : Application Web Next.js 16 (App Router), React 19, TypeScript, Prisma, TanStack Query, Tailwind CSS v4.  
**Référentiel** : Directives d'architecture et de fiabilité du projet (`AGENTS.md` & `.agents/AGENTS.md`).

---

## 1. Synthèse Exécutive

L'application Belora présente un niveau d'ingénierie globalement élevé : centralisation des requêtes via une instance Axios dédiée (`apiClient`) avec masquage des erreurs techniques, schémas de validation runtime Zod pour les routes d'API, système de verrouillage distribué anti-collision (`HoldingLock`) pour les réservations, et respect strict des règles de design (zéro zoom `hover:scale-*`, absence de popups natives `alert()`).

Néanmoins, l'audit met en évidence **4 vulnérabilités majeures de fiabilité** qui exposent la plateforme à des indisponibilités partielles ou des comportements imprévus en production :
1. **Absence d'Error Boundaries globales et de routes (`error.tsx`, `global-error.tsx`)** : tout crash de rendu non capté provoque un écran blanc / 500 générique sans possibilité de reprise.
2. **Faiblesse de sécurité dans le webhook Stripe** : en l'absence de clé secrète configurée ou de signature présente, le handler retombe sur un simple `JSON.parse` sans rejeter la requête en production.
3. **Flottement de fuseau horaire dans la réservation client** : formatage des dates en UTC brut (`toISOString()`) pouvant décaler le jour sélectionné d'une journée en soirée (Paris UTC+1/+2).
4. **Exécution des tests d'intégration sur Supabase distant** : la suite de tests frappe la base distante `aws-1-eu-west-2.pooler.supabase.com` via pgbouncer, provoquant des timeouts systématiques (> 15-20s) et des blocages de connexion.

### Matrice des Risques

| Sévérité | Nombre | Description synthétique |
|---|---|---|
| **Critique (P0)** | 1 | Webhook Stripe avec fallback `JSON.parse` sans signature obligatoire |
| **Majeur (P1)** | 3 | Absence d'Error Boundaries (`error.tsx`), Décalage fuseau horaire UTC/Local, Tests d'intégration sur base distante |
| **Moyen (P2)** | 3 | Traitement asymétrique des erreurs (`hasError` sur seulement 18 queries sur 70), 38 occurrences de `: any`, absence de monitoring Sentry |
| **Mineur (P3)** | 2 | Nettoyage passif des `HoldingLock` (uniquement au moment de l'acquisition), absence de rate-limiting explicite sur les routes de lock |

---

## 2. Axe 1 — Fiabilité & Résilience

### 2.1. Gestion des Erreurs et Error Boundaries
- **Constat** : Seul [`src/app/not-found.tsx`](file:///home/salim/apps/belora/src/app/not-found.tsx) existe. Aucun fichier [`error.tsx`](file:///home/salim/apps/belora/src/app/error.tsx) ni [`global-error.tsx`](file:///home/salim/apps/belora/src/app/global-error.tsx) n'est implémenté dans l'arborescence Next.js App Router.
- **Impact** : Si une exception inattendue survient lors du rendu d'un composant serveur ou client (ex: parsing d'horaires corrompus, données nulles), Next.js rend l'erreur système 500 par défaut. L'utilisateur se retrouve bloqué sans UI de repli ni bouton « Réessayer ».
- **Recommandation** :
  - Créer `src/app/error.tsx` avec affichage élégant de l'erreur, bouton `reset()` et lien de retour à l'accueil.
  - Créer `src/app/global-error.tsx` pour capturer les erreurs critiques dans le layout racine.
  - Ajouter des `error.tsx` chirurgicaux pour les segments critiques : `src/app/book/[venueSlug]/error.tsx` et `src/app/pro/(dashboard)/error.tsx`.

### 2.2. Respect de la Règle 16 (Distinguo État d'Erreur vs État Vide)
- **Constat** : Sur **70 appels à `useQuery`** répertoriés dans le codebase, seules **18 occurrences** implémentent le pattern composite `hasError = isError || Boolean(data?.error)` exigé par `.agents/AGENTS.md`. Dans ~30 composants (notamment dans l'espace Pro et Admin), l'interface se contente de tester `data?.length === 0` sans vérifier si la requête est tombée en erreur.
- **Impact** : En cas de coupure réseau ou de réponse HTTP 500 de l'API, l'utilisateur voit s'afficher « Aucun client » ou « Aucun rendez-vous », ce qui est une fausse information métier grave.
- **Recommandation** :
  - Généraliser le hook personnalisé ou le helper `hasError` sur toutes les requêtes de listes.
  - Afficher systématiquement un état d'erreur dédié avec message bienveillant et bouton `refetch()`.

### 2.3. Sécurité & Robustesse du Webhook Stripe
- **Fichier** : [`src/app/api/webhooks/stripe/route.ts#L17-L31`](file:///home/salim/apps/belora/src/app/api/webhooks/stripe/route.ts#L17-L31)
- **Constat** :
  ```typescript
  if (isStripeConfigured() && webhookSecret && signature) {
    try {
      event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
    } catch (err: any) {
      return NextResponse.json({ error: "Signature de webhook invalide." }, { status: 400 });
    }
  } else {
    // Mode simulation / fallback développement
    try {
      event = JSON.parse(rawBody) as Stripe.Event;
    } catch {
      return NextResponse.json({ error: "Corps de requête invalide." }, { status: 400 });
    }
  }
  ```
- **Impact** : Si en production la variable `STRIPE_WEBHOOK_SECRET` n'est pas renseignée ou si l'en-tête `stripe-signature` est omis, la branche passe dans le `else` et traite le corps JSON brut. Un attaquant pourrait forger un événement `payment_intent.succeeded` arbitraire et valider des réservations sans paiement réel.
- **Recommandation** :
  ```typescript
  if (process.env.NODE_ENV === "production") {
    if (!webhookSecret || !signature) {
      return NextResponse.json({ error: "Webhook non autorisé en production." }, { status: 401 });
    }
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } else {
    // Fallback simulation réservé à l'environnement local/test
  }
  ```

### 2.4. Crash Reporting & Observabilité
- **Constat** : Aucun service de crash reporting (Sentry, Datadog) n'est actif. Les erreurs d'API sont envoyées vers `console.error` (16 occurrences brutes).
- **Impact** : Impossibilité d'être alerté en temps réel lorsqu'un flux métier (ex: échec d'écriture d'un ticket de caisse, incident de réservation) casse en production.
- **Recommandation** :
  - Intégrer `@sentry/nextjs` avec masquage automatique des données personnelles (PII) et capture des erreurs non gérées côté client et serveur.

---

## 3. Axe 2 — Cas Limites, Fuseaux Horaires & Données

### 3.1. Calcul des Dates de Réservation et Fuseau Horaire
- **Fichier** : [`src/app/book/[venueSlug]/book-client.tsx#L48-L56`](file:///home/salim/apps/belora/src/app/book/%5BvenueSlug%5D/book-client.tsx#L48-L56)
- **Constat** :
  ```typescript
  const d = new Date(now.getTime() + i * 24 * 60 * 60 * 1000);
  const dayCode = d.toISOString().split("T")[0];
  ```
  `toISOString()` projette l'heure en temps universel (UTC). En France métropolitaine (UTC+1 en hiver, UTC+2 en été), si un utilisateur réserve entre 22h00 et 23h59, la date UTC correspond encore à la date précédente ou suivante selon le décalage.
- **Impact** : Décalage d'un jour sur le `dayCode` envoyé à l'API de disponibilité.
- **Recommandation** :
  Utiliser les méthodes locales de date ou formater avec `Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" }).format(d)` pour obtenir un code `YYYY-MM-DD` fiable.

### 3.2. Verrouillage Temporaire des Créneaux (`LockService`)
- **Fichier** : [`src/modules/availability/lock.service.ts`](file:///home/salim/apps/belora/src/modules/availability/lock.service.ts)
- **Points forts** :
  - Utilisation d'un modèle Prisma dédié (`HoldingLock`) avec clé unique `lock:${venueId}:${staffId}:${startTime}`.
  - Empêche deux clients de réserver la même minute simultanément.
- **Point d'attention** :
  - La purge des verrous expirés (`cleanupExpiredLocks()`) n'est appelée que lors d'une tentative d'acquisition d'un nouveau verrou. En cas de faible trafic, des enregistrements orphelins persistent inutilement.
- **Recommandation** :
  - Inclure un appel à `LockService.cleanupExpiredLocks()` dans la route cron planifiée (`/api/cron/reminders`).

---

## 4. Axe 3 — Qualité du Code, Typage & Tests

### 4.1. Strictness TypeScript & Usage de `any`
- **Constat** : **38 occurrences de `: any`** identifiées dans le code applicatif.
  - Exemple critique 1 : `src/modules/pro/clients.service.ts:6` (`formatTechSheet(raw: any)`)
  - Exemple critique 2 : `src/app/pro/(dashboard)/checkout/page.tsx:133` (`mutationFn: async (payload: any) =>`)
  - Exemple critique 3 : `src/app/venue/[slug]/page.tsx:515` (`{openingHours.map((slot: any) =>`)
- **Impact** : Perte de la sécurité de type à la frontière entre le client et l'API, risque de `TypeError: undefined is not a function` en cas d'évolution de schéma Prisma.
- **Recommandation** :
  - Remplacer tous les `: any` par des types explicites dérivés de Prisma ou des schémas Zod (`z.infer<typeof ...>`).

### 4.2. Environnement de Test & Base de Données
- **Fichier** : [`.env`](file:///home/salim/apps/belora/.env)
- **Constat** : `DATABASE_URL` pointe sur le pooler cloud Supabase :  
  `postgresql://postgres...:6543/postgres?pgbouncer=true`
  La commande `npm test` lance 19 suites de tests d'intégration directement contre cette base distante partagée.
- **Impact** :
  1. Latence réseau accumulée provoquant des timeouts de test Vitest (`15038ms`, `20005ms` sur `pro-settings.test.ts` et `admin-platform.test.ts`).
  2. Risque de pollution ou de purge de données si plusieurs développeurs ou la CI exécutent `cleanupTestData()` simultanément.
- **Recommandation** :
  - Configurer `DATABASE_URL_TEST` avec un PostgreSQL local (ou conteneurisé Docker/Testcontainers) pour les tests d'intégration.
  - Séparer strictement `npm run test:unit` (100% autonome et immédiat, 1.4s) et `npm run test:integration` (avec base locale dédiée).

### 4.3. Architecture et Centralisation Réseau (`apiClient`)
- **Point fort remarquable** :
  - [`src/lib/api-client.ts`](file:///home/salim/apps/belora/src/lib/api-client.ts) applique rigoureusement la règle 17 et la règle 14 du projet :
    - Timeout de 15 secondes contre les blocages infinis.
    - Intercepteur de réponse normalisant les codes 401, 403, 404, 409, 422, timeout.
    - Liste noire de mots-clés techniques (`prisma`, `postgres`, `sql`, `cloudinary`, `database`) systématiquement remplacés par un message utilisateur courtois.

---

## 5. Axe 4 — Accessibilité (a11y) & Conformité DA

### 5.1. Navigation Clavier & Lecteurs d'Écran
- **Points forts** :
  - Les modales personnalisées (ex: `AppointmentModal`, `ConfirmModal`) gèrent le focus trap et l'événement `Escape`.
  - Pas d'utilisation de popups natives bloquantes (`alert()`, `confirm()`).
  - Boutons iconiques dotés d'`aria-label` descriptifs.
- **Points à corriger** :
  - Sur certaines grilles de sélection de créneaux, les boutons horaires n'indiquent pas leur état sélectionné via `aria-pressed="true"`.
  - Quelques cartes interactives imbriquent un `<button>` dans un conteneur cliquable sans arrêter la propagation d'événements de façon homogène.

### 5.2. Conformité aux Directives de Style Belora
- **Vérifications effectuées** :
  - **`hover:scale-*`** : **0 occurrence trouvée** dans les composants récents. L'interdiction formelle est rigoureusement respectée.
  - **Icône Sparkles (`LuSparkles`)** : **0 occurrence trouvée**. Règle respectée.
  - **Dégradés CSS** : Aucun dégradé intempestif ; aplats unis conformes.
  - **Gestion typographique** : Utilisation prédominante des classes standards Tailwind (`text-xs`, `text-sm`, `text-base`, `text-lg`).

---

## 6. Plan d'Action Priorisé (Roadmap de Fiabilité)

```mermaid
flowchart TD
    P0["P0 : Bloquant / Sécurité (Immédiat)"] --> P1["P1 : Majeur / Résilience (Sous 48h)"]
    P1 --> P2["P2 : Qualité & Typage (Sous 1 semaine)"]
    P2 --> P3["P3 : Confort & Maintenance"]

    P0_1["Sécuriser le webhook Stripe (refus en prod si signature absente)"]
    P0 --> P0_1

    P1_1["Créer src/app/error.tsx et global-error.tsx"]
    P1_2["Corriger la gestion de timezone dans book-client.tsx"]
    P1_3["Configurer une base de test locale pour Vitest"]
    P1 --> P1_1
    P1 --> P1_2
    P1 --> P1_3

    P2_1["Harmoniser hasError sur les 70 useQuery"]
    P2_2["Éliminer les 38 : any en TypeScript"]
    P2_3["Ajouter Sentry pour l'observabilité"]
    P2 --> P2_1
    P2 --> P2_2
    P2 --> P2_3

    P3_1["Purger les HoldingLock expirés via cron"]
    P3_2["Compléter aria-pressed sur la sélection des créneaux"]
    P3 --> P3_1
    P3 --> P3_2
```

### Détail des Chantiers

#### Priorité 0 (Immédiat)
1. **Verrouillage strict du Webhook Stripe** :
   - Fichier : [`src/app/api/webhooks/stripe/route.ts`](file:///home/salim/apps/belora/src/app/api/webhooks/stripe/route.ts)
   - Action : Lever une erreur 401/400 immédiate en environnement hors-développement si `stripe-signature` ou `webhookSecret` fait défaut.

#### Priorité 1 (Sous 48h)
2. **Implémentation des Error Boundaries** :
   - Fichiers : [`src/app/error.tsx`](file:///home/salim/apps/belora/src/app/error.tsx), [`src/app/global-error.tsx`](file:///home/salim/apps/belora/src/app/global-error.tsx)
   - Action : Offrir une interface utilisateur de repli soignée avec bouton de réessai.
3. **Fiabilisation des Dates Client** :
   - Fichier : [`src/app/book/[venueSlug]/book-client.tsx`](file:///home/salim/apps/belora/src/app/book/%5BvenueSlug%5D/book-client.tsx)
   - Action : Calculer le code de jour `YYYY-MM-DD` sur le fuseau local `Europe/Paris` plutôt qu'en UTC brut.
4. **Isolation de la base de données de test** :
   - Action : Isoler `DATABASE_URL_TEST` en local pour éliminer les timeouts de tests d'intégration.

#### Priorité 2 (Sous 1 semaine)
5. **Généralisation du distinguo Erreur / État Vide (Règle 16)** :
   - Action : Traiter systématiquement `hasError` sur les requêtes React Query.
6. **Typage strict sans `any`** :
   - Action : Éradiquer les 38 occurrences de `: any` restantes.
