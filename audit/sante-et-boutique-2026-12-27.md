# Santé et vente de produits : audit et propositions

*27 décembre 2026. Base : code de `main` (`2214839`), site d'exemple Primocreno (fiche et première étape de réservation), textes et sources listés en fin de document.*

*Limites : analyse par lecture du code, sans exécuter l'application ni les tests. La partie légale sert à cadrer le produit et doit être validée par un juriste. Les points marqués **[à confirmer]** n'ont pas été vérifiés dans un texte officiel.*

---

## 1. L'essentiel

**Santé : oui, comme annuaire et prise de rendez-vous, pas comme logiciel médical.** L'exemple envoyé par la cliente ne montre rien de plus : une fiche praticien, un numéro RPPS, des tarifs, un agenda. Il faut commencer par les ostéopathes et les chiropracteurs, sans dossier patient ni questionnaire de santé.

**Boutique : oui, mais liée au rendez-vous.** Une boutique générale mettrait la plateforme face à Amazon ou Sephora. Son avantage est de savoir qui vient, quand, et ce que le pro a conseillé. La première version doit être « réserver un produit et le récupérer au salon ».

**Avant les deux : réparer le socle.** Le paiement en ligne n'est pas branché côté client, un métier inconnu est classé en « coiffure », et la caisse applique 20 % de TVA à toutes les prestations.

| Décision | Recommandation |
|---|---|
| Métiers de santé au lancement | Ostéopathes et chiropracteurs, titre vérifié |
| Médecins, kinés, infirmiers | Plus tard, après avis juridique |
| Naturopathes, sophrologues, réflexologues | Univers « Bien-être », jamais « Santé » |
| Dossier patient, téléconsultation, ordonnances | Non |
| Revenu sur la santé | Abonnement fixe, zéro commission |
| Boutique V1 | Retrait au salon, paiement sur place, un seul vendeur par panier |
| Livraison et panier multi-vendeurs | Seulement si la V1 montre une vraie demande |

---

## 2. Ce que montre le site d'exemple

### À reprendre
- Une fiche **factuelle** : formations, langues, moyens de paiement, remboursement, horaires, numéro RPPS, accès.
- Des prestations par **type de patient** : adulte, enfant, nourrisson, future maman, sportif, senior.
- Un **référencement local** solide : pages par métier, ville, département et région, plus des questions fréquentes sur chaque fiche.

### Ce qu'on peut faire nettement mieux

| Faiblesse observée | Notre réponse |
|---|---|
| « URGENCE 30 MIN » est réservée aux patients connus, mais seulement par une phrase en majuscules. La prestation reste proposée à tous à la première étape. | Une règle réelle, vérifiée avant de proposer le créneau (§4.3) |
| 8 prestations presque identiques à trier soi-même | 2 ou 3 questions simples, puis la bonne prestation |
| Deux ostéopathes sur la même fiche de cabinet | Une page, un agenda et une patientèle par praticien |
| Aucun justificatif mutuelle visible dans le parcours public | Facture acquittée téléchargeable après la séance |

---

## 3. Audit de l'existant

### 3.1 Bloquants communs

| # | Constat | Conséquence | Où |
|---|---|---|---|
| B1 | **Le client ne peut pas payer en ligne.** Le serveur prépare le paiement, l'écran l'ignore. | Toute réservation avec acompte reste « en attente ». Rien ne la fait expirer, donc le créneau reste bloqué. L'écran annonce pourtant une confirmation et un e-mail qui ne part pas. | `booking.service.ts:233`, `book-client.tsx` |
| B2 | **Un acompte non payé est affiché comme perçu** et déduit en caisse. | Le pro encaisse trop peu. | `checkout.service.ts:103`, `checkout-sidebar.tsx:204` |
| B3 | **Aucun écran ne relie le compte bancaire du pro.** `stripeAccountId` n'est jamais rempli. | Si le paiement était branché tel quel, l'argent resterait sur le compte de la plateforme. | `lib/stripe.ts` |
| B4 | **Les remboursements ne reprennent pas l'argent au pro.** Stripe laisse par défaut les fonds au vendeur si `reverse_transfer` n'est pas demandé [1]. | Une fois B3 réglé, la plateforme paierait chaque remboursement. | `lib/stripe.ts:131` |
| B5 | **Le serveur ne revérifie ni les horaires, ni le planning, ni les congés** à la création du rendez-vous. | Une requête directe peut réserver un dimanche à 3 h. « Sans préférence » peut attribuer quelqu'un qui ne travaille pas ce jour-là. | `booking.service.ts:127-175` |
| B6 | **Double réservation possible** si deux clients valident au même instant : simple lecture puis écriture, sans verrou ni contrainte en base. | Deux patients au même créneau. | `booking.service.ts:163` |
| B7 | **Le bon cadeau est une façade.** Il crée un vrai rendez-vous à 10 h (UTC) le premier jour proposé, puis annonce un bon valable 12 mois. | Faux rendez-vous dans l'agenda, promesse non tenue. | `book-client.tsx:200-240` |
| B8 | **Les nouvelles tables n'ont pas de migration** (produits, lignes de ticket, fermetures…). Le déploiement utilise `prisma db push`. | Risque de perte de données lors d'un changement de schéma en production. | `deploy-vps.sh:26` |
| B9 | **CGU et confidentialité : liens vers des pages inexistantes.** | Bloquant pour vendre ou traiter des données sensibles. | `footer.tsx:189` |

### 3.2 Propres à la santé

| # | Constat | Conséquence |
|---|---|---|
| S1 | Un établissement **n'a pas de métier**. Il est deviné par mots-clés, avec « hair » par défaut (`api/venues/route.ts:152`). | Un ostéopathe serait rangé en coiffure. |
| S2 | Chaque fiche affiche en dur « Colorations 100% végétales », « Maison Recommandée » et les trois mêmes photos. | Absurde pour un cabinet, et trompeur pour tous. |
| S3 | Sans avis, la note affichée est **5.0**. | Trompeur, à corriger même sans la santé. |
| S4 | Un nouveau compte pro est **publié immédiatement**, sans contrôle, et localisé au centre de Paris (`register-pro/route.ts:113-119`). | N'importe qui pourrait se déclarer ostéopathe. |
| S5 | Aucun lien entre praticien et prestation : tout le monde fait tout. | « Nourrisson » proposé chez un praticien non formé. |
| S6 | Pas d'accès individuel pour l'équipe, et un fichier client commun à l'établissement. | Inadapté à deux praticiens indépendants tenus au secret. |
| S7 | Le nom de la prestation part dans les e-mails, et un champ libre de 500 caractères est proposé. | « Consultation future maman » circule chez des prestataires externes. |
| S8 | TVA à 20 % codée en dur sur les prestations (`checkout.service.ts:163`). | Faux pour les praticiens autorisés à user du titre d'ostéopathe, dont les soins sont exonérés [2]. |
| S9 | **Production vérifiée sur le VPS le 27/12/2026 :** la base est sur le serveur lui-même, localisé à Paris. Seule la base du `.env` local est à Londres (Supabase, `eu-west-2`). | La localisation convient au référentiel HDS v2, qui impose l'EEE [3]. La certification HDS de l'hébergeur reste à vérifier. Aucune sauvegarde planifiée trouvée dans les tâches cron. |

### 3.3 Propres à la vente

**Déjà en place :** fiches produits, taux de TVA par produit, stock avec alerte de seuil, vente en caisse, prix relu côté serveur, blocage si le stock est insuffisant.

| # | Ce qui manque |
|---|---|
| V1 | Photo, description, code-barres, contenance, ingrédients, fabricant |
| V2 | Tout envoi de fichier : aucune photo ne peut être téléversée dans l'application |
| V3 | Commande, panier, retrait, retour, facture |
| V4 | Réservation temporaire de stock et historique des mouvements |
| V5 | Page publique des produits |
| V6 | **Caisse inaltérable.** La clôture Z est réécrite si on la relance (`checkout.service.ts:465`), et on peut encore vendre après. Le code la dit « certifiée », ce qui n'est pas justifié. |

V6 est une obligation du pro envers le fisc. Depuis le 21 février 2026, l'éditeur peut de nouveau attester lui-même la conformité de son logiciel [4], mais cela **engage sa responsabilité**. Il ne faut signer aucune attestation dans l'état actuel.

---

## 4. Proposition Santé

### 4.1 Trois familles, trois traitements

| Famille | Exemples | Règle |
|---|---|---|
| **A. Titre réglementé** | Ostéopathe, chiropracteur | Ouvert au lancement, vérification obligatoire |
| **B. Profession de santé avec ordre** | Médecin, kiné, infirmier | Fermé au lancement |
| **C. Bien-être non réglementé** | Naturopathe, sophrologue, réflexologue | Univers « Bien-être », aucune promesse de soin |

**Pourquoi séparer A et C ?** En 2022, Doctolib a décidé de retirer environ 5 700 praticiens du bien-être, faute de pouvoir vérifier leurs qualifications [5]. Mélanger les deux familles exposerait la plateforme à la même critique.

**Pourquoi attendre pour B ?** Le code de déontologie des kinés interdit jusqu'à la simple offre de partage d'honoraires et encadre strictement la publicité [6]. Une commission par rendez-vous ou un classement payant deviennent risqués.

**Un ostéopathe n'est pas un professionnel de santé** au sens du code, sauf s'il est aussi médecin ou kiné [7]. L'interface doit dire « Ostéopathe » ou « Santé et mieux-être », et éviter « médecine ».

### 4.2 Un moteur de métiers, pas une deuxième application

Chaque métier porte ses propres règles, et l'application s'y adapte :

| Réglage | Coiffeur | Ostéopathe |
|---|---|---|
| Vocabulaire | client, salon, artisan | patient, cabinet, praticien |
| Vérification | SIRET | SIRET, RPPS, contrôle humain |
| Commission | selon le forfait | **toujours zéro** |
| TVA par défaut | 20 % | exonéré |
| Notes libres à la réservation | oui | non |
| Avis étoilés | oui | non au lancement |
| Fiche technique client | coloration | masquée |
| Relances commerciales | oui, avec accord | non |

Ajouter un métier devient une ligne de configuration. C'est aussi utile pour la beauté : un barbier et une onglerie n'ont pas les mêmes besoins.

### 4.3 Les fonctions qui font la différence

**1. Le parcours guidé.** « Pour qui ? » (moi, mon enfant, un proche), puis tranche d'âge, puis « déjà venu ? ». Le système propose alors la bonne prestation et les praticiens habilités.
- On enregistre la prestation choisie, pas les réponses.
- « Patient connu » se vérifie par compte connecté ou code reçu par e-mail ou SMS. Sans cela, n'importe qui pourrait tester un numéro et savoir si cette personne consulte ici.

**2. Les créneaux d'urgence.** Le praticien garde par exemple deux créneaux par jour, invisibles en temps normal, ouverts le matin même aux patients connus. Non pris à midi, ils s'ouvrent à tous.

**3. La liste d'attente active.** Un rendez-vous s'annule : les personnes inscrites sont prévenues par ordre d'inscription, avec un délai pour accepter. Utile aussi aux salons.

**4. Le justificatif mutuelle.** Après encaissement, une facture acquittée avec l'identité du praticien, son numéro, la date et le montant. Simple à produire et utile à chaque séance. La télétransmission est un tout autre chantier, à exclure.

**5. Le cabinet à plusieurs indépendants.** Page commune, mais agenda, patientèle, encaissements et compte bancaire séparés. C'est exactement la situation de l'exemple, et le plus gros changement d'architecture : aujourd'hui, un établissement a un seul propriétaire et un seul compte.

**6. La vérification continue.** RPPS contrôlé à l'inscription puis régulièrement, avec date de contrôle affichée. Titre plus valide : la fiche est suspendue et l'équipe prévenue.

**7. Le référencement local.** Des pages comme `/osteopath/evry-courcouronnes`, créées seulement s'il existe assez de praticiens réels, pour éviter les pages vides.

**8. Des messages discrets.** Pour la santé, e-mails et SMS disent « Votre rendez-vous de mardi à 14 h » avec le lieu, sans le motif.

### 4.4 Les données : la décision la plus importante

| Niveau | Données | Verdict |
|---|---|---|
| 1 | Identité, créneau, praticien, prestation à libellé neutre | **V1** |
| 2 | Tranche d'âge, justificatif, proche représenté | V1, durée de conservation courte |
| 3 | Questionnaire, antécédents, notes de séance, documents | **Non**, sauf projet séparé |

**Même le niveau 1 est sensible.** Savoir qu'une personne consulte peut déjà révéler une information de santé.

**Hébergement.** La loi impose un hébergeur certifié HDS quand on conserve pour un tiers des données recueillies lors de soins [8]. Je n'ai pas trouvé de source officielle tranchant le cas d'une prise de rendez-vous pour ostéopathe. Je recommande donc :
1. de choisir dès maintenant un hébergeur certifié HDS, dans l'EEE, pour l'application, la base et les sauvegardes ;
2. de faire confirmer le besoin exact par un juriste.

Déplacer une petite base aujourd'hui est simple. Le faire avec des milliers de patients ne l'est plus. À prévoir aussi : analyse d'impact RGPD, contrats avec les prestataires d'e-mail et de SMS, journal des accès.

### 4.5 Revenu
Abonnement fixe par praticien, sans commission ni mise en avant payante. Aucun texte vérifié n'impose cette règle aux ostéopathes, mais elle évite le débat, rassure les praticiens et laisse la porte ouverte aux kinés.

---

## 5. Proposition Boutique

### 5.1 Quatre modèles

| Modèle | Intérêt | Difficulté | Avis |
|---|---|---|---|
| **1. Réserver, retirer et payer au salon** | Fort : fait revenir le client | Faible | **V1** |
| **2. Payer en ligne, retirer au salon** | Moins d'abandons | Moyenne | **V2** |
| **3. Expédition par le pro** | Vente hors zone | Forte : colis, retours, litiges | Si demande prouvée |
| **4. Expédition par la marque**, le pro touche une part | Aucun stock pour le pro | Forte : partenariats | **La vision long terme** |

Le modèle 1 a aussi un avantage juridique : si la vente se conclut au comptoir, les obligations de la vente à distance ne devraient pas s'appliquer **[à confirmer]**. L'écran doit alors dire « Réserver », jamais « Acheter ».

### 5.2 Les fonctions qui font la différence

**1. « Ajouter à mon rendez-vous ».** Pendant la réservation, deux ou trois produits du salon sont proposés. Le produit attend le client et s'ajoute seul au ticket de caisse. C'est la fonction à construire en premier.

**2. L'ordonnance beauté.** À l'encaissement, le pro coche les produits conseillés. Le client reçoit sa routine, signée par la personne qui l'a coiffé, et réserve en un geste. Un conseil personnel devrait mieux convertir qu'une publicité.

**3. Le réassort au bon moment.** Un shampoing dure environ 60 jours. Au jour 50, et avec l'accord du client : « Votre shampoing se termine, on vous en garde un pour votre rendez-vous du 12 ? » Le délai s'ajuste aux rachats réels.

**4. Le catalogue partagé.** Le pro scanne un code-barres. Photo, marque, contenance et ingrédients sont déjà remplis : il fixe son prix et son stock. Sans cela, peu de pros saisiront 80 produits à la main. C'est aussi la base du modèle 4.

**5. Un stock unique et tracé.** Caisse, boutique et usage en cabine puisent dans le même stock. Chaque mouvement est daté et expliqué. Une réservation bloque l'article, puis le libère si personne ne vient.

**6. La consommation en cabine.** Une coloration utilise 60 g de produit : le stock baisse seul, et le pro voit la **marge réelle** de la prestation. Aucun rapport avec la vente en ligne, mais un excellent argument d'abonnement.

**7. La prime du conseiller.** Le ticket enregistre déjà qui a vendu quoi. Il reste à calculer la part de chacun.

**8. Les vrais bons cadeaux et coffrets.** Code unique, solde, expiration, utilisation en caisse. Cela remplace la façade B7. La TVA et la conservation des fonds sont à valider avec un comptable.

### 5.3 Paiement
- **Un seul vendeur par panier.** Stripe recommande un paiement direct vers un vendeur unique, et réserve le montage à plusieurs vendeurs aux cas qui l'exigent, car il est plus complexe [9].
- **Pas de compte bancaire vérifié, pas de paiement en ligne.** À bloquer côté serveur.
- **Litiges.** Dans ce montage, Stripe débite d'abord la plateforme [9]. Il faut prévoir comment récupérer la somme auprès du vendeur.
- **Commission.** Zéro sur le retrait payé au salon, un taux modéré sur les ventes payées en ligne. Le taux se décide après calcul des frais Stripe réels.

### 5.4 Obligations à intégrer au produit

| Sujet | À prévoir |
|---|---|
| **Qui vend ?** | Le pro est le vendeur, affiché sur la fiche, le panier et la facture |
| **Rétractation** | Pour les ventes en ligne, une fonction de rétractation est obligatoire depuis le 19 juin 2026 [10]. Exceptions d'hygiène **[à confirmer]** |
| **Identité des vendeurs** | L'article 30 du DSA l'impose, mais l'article 29 en dispense les micro et petites entreprises [11]. À faire quand même, Stripe en collecte déjà une partie |
| **Sécurité des produits** | Point de contact, signalement et retrait des produits dangereux [12] |
| **Déclaration fiscale (DAC7)** | Revenus des vendeurs à déclarer chaque année. Peut aussi concerner les **prestations réservées** aujourd'hui, pas seulement les produits **[à confirmer en priorité]** |
| **Facturation électronique** | Émission obligatoire pour les PME et micro-entreprises au 1er septembre 2027 [13] |

**Interdits au lancement :** médicaments, dispositifs médicaux, CBD, compléments alimentaires, produits avec promesse de guérison, produits réservés aux professionnels.

### 5.5 Santé et boutique : à séparer
- Boutique **désactivée par défaut** pour les métiers de santé.
- Jamais de publicité basée sur une consultation.
- Si un ostéopathe vend un coussin, l'exonération de TVA ne couvre que les biens qui prolongent directement le soin donné à ce patient [2]. Le taux se choisit donc par produit.

---

## 6. Architecture proposée

```prisma
enum Vertical { BEAUTY WELLNESS HEALTH }

model Profession {
  id                   String   @id
  slug                 String   @unique  // "osteopath"
  vertical             Vertical
  labels               Json     // patient/client, cabinet/salon...
  requiresVerification Boolean
  commissionAllowed    Boolean  // false pour la santé
  reviewsEnabled       Boolean
  freeNotesEnabled     Boolean
  shopEnabledByDefault Boolean
  defaultVatRateBps    Int      // 0 = exonéré
}

model PractitionerCredential {
  id            String    @id @default(cuid())
  staffId       String
  type          String    // RPPS, diplôme
  number        String
  status        String    // PENDING, VERIFIED, REJECTED, EXPIRED
  verifiedAt    DateTime?
  nextCheckAt   DateTime?
}

model StaffService {      // qui réalise quoi, à quel prix
  staffId         String
  serviceId       String
  priceCents      Int?
  durationMinutes Int?
  @@id([staffId, serviceId])
}

model CatalogProduct {    // fiche partagée, identifiée par code-barres
  id           String  @id @default(cuid())
  ean          String? @unique
  brand        String
  name         String
  ingredients  String?
  manufacturer Json
}

model StockMovement {     // on ajoute, on ne modifie jamais
  id        String   @id @default(cuid())
  productId String
  delta     Int
  reason    String   // SALE, RESERVATION, RELEASE, CABIN_USE, RETURN, COUNT
  orderId   String?
  createdAt DateTime @default(now())
}

model Order {
  id          String  @id @default(cuid())
  reference   String  @unique
  venueId     String  // un seul vendeur
  bookingId   String? // retrait au prochain rendez-vous
  status      String  // RESERVED, READY, COLLECTED, EXPIRED, CANCELLED, REFUNDED
  fulfillment String  // PICKUP, SHIPPING
  totalCents  Int
}
```

À compléter par : le métier sur `Venue`, `imageUrl` et `catalogProductId` sur `Product`, les lignes de commande avec prix et TVA figés, et un propriétaire par fiche patient.

**Trois règles :**
1. Les règles de métier s'appliquent **côté serveur**. Masquer un bouton ne suffit pas.
2. Les réservations en double sont bloquées par la **base** (contrainte d'exclusion sur praticien et plage horaire).
3. Les événements Stripe sont enregistrés une seule fois. Aujourd'hui, un événement reçu deux fois renvoie les e-mails et peut reconfirmer une réservation annulée.

---

## 7. Ordre de réalisation

| Étape | Contenu | Terminé quand |
|---|---|---|
| **0. Socle** | B1 à B9, S2, S3, envoi de photos, clôture de caisse verrouillée | Un acompte est payé, confirmé, encaissé et remboursé sans intervention |
| **1. Métiers** | Table des métiers, vocabulaire, TVA, praticien ↔ prestation, validation avant publication | Un ostéopathe apparaît au bon endroit, avec les bons mots |
| **2. Boutique V1** | Fiche publique, « Ajouter à mon rendez-vous », retrait, stock tracé | Un produit réservé en ligne sort du stock en caisse |
| **3. Santé pilote** | Vérification, parcours guidé, messages discrets, justificatif, hébergement réglé | 5 à 10 praticiens l'utilisent réellement |
| **4. Fidélisation** | Ordonnance beauté, réassort, liste d'attente, créneaux d'urgence | On mesure les rachats et les créneaux récupérés |
| **5. Extension** | Paiement en ligne des produits, cabinets d'indépendants, catalogue partagé | Selon les chiffres des étapes 2 à 4 |
| **6. Pari** | Expédition par les marques, professions avec ordre | Après avis juridique et partenaires signés |

**La boutique V1 passe avant la santé** : elle réutilise l'existant, sert les pros déjà inscrits et n'attend aucun avis juridique lourd.

**Seuils proposés pour continuer, à ajuster avec la cliente :**
- Boutique : au moins 30 % des salons pilotes publient 5 produits, et 5 % des réservations en contiennent un.
- Santé : au moins 5 praticiens vérifiés dans une même ville avant d'ouvrir la page de cette ville.

---

## 8. Questions à poser à la cliente

1. Quels métiers exactement ? A-t-elle déjà des praticiens intéressés ?
2. Accepte-t-elle de renoncer à la commission sur la santé ?
3. Accepte-t-elle de ne stocker aucun dossier patient ?
4. Les pros vendent-ils déjà des produits au comptoir ? Lesquels, et combien par mois ?
5. Veut-elle vraiment de la livraison, ou le retrait suffit-il ?
6. Qui vérifiera les diplômes et traitera les litiges au quotidien ?
7. Quel budget pour l'avis juridique et l'hébergement certifié ?

### Message prêt à envoyer

> Bonjour, j'ai étudié les deux idées et elles sont réalisables.
>
> Pour la santé, je propose de commencer par les ostéopathes et chiropracteurs : fiche vérifiée, prise de rendez-vous guidée et justificatif pour la mutuelle. Nous ne stockerions aucun dossier médical, car cela entraîne des obligations lourdes.
>
> Pour les produits, je propose de commencer par la réservation avec retrait au salon, directement liée au rendez-vous. La livraison viendrait ensuite si la demande est là.
>
> Avant cela, il faut finaliser le paiement en ligne, indispensable aux deux projets. Pouvez-vous me dire quels métiers vous visez en priorité, et si vos professionnels vendent déjà des produits sur place ?

---

## Sources

1. [Stripe, destination charges](https://docs.stripe.com/connect/destination-charges)
2. [BOFiP, BOI-TVA-CHAMP-30-10-20-10, §1 à 20](https://bofip.impots.gouv.fr/node/365547) (texte lu)
3. [Google Cloud, page HDS](https://cloud.google.com/security/compliance/hds?hl=fr) ; [Agence du numérique en santé, HDS](https://esante.gouv.fr/produits-services/cybersecurite/hds). Une version 2.1 du référentiel était annoncée pour octobre 2026, statut à vérifier.
4. [BOFiP, rétablissement de l'attestation de l'éditeur](https://bofip.impots.gouv.fr/bofip/15035-PGP.html/ACTU-2026-00073)
5. [Le Quotidien du médecin, exclusion des 5 700 praticiens](https://www.lequotidiendumedecin.fr/actus-medicales/esante/naturopathes-hypnotherapeutes-sophrologues-doctolib-fait-le-menage-et-exclut-les-5-700-praticiens)
6. [Code de déontologie des kinésithérapeutes, copie d'un conseil départemental de l'ordre](https://loireatlantique.ordremk.fr/files/2025/03/CODE.pdf)
7. [Question écrite, Assemblée nationale](https://questions.assemblee-nationale.fr/dyn/17/questions/QANR5L17QE6640.pdf) ; [Bpifrance Création, ostéopathe](https://bpifrance-creation.fr/activites-reglementees/osteopathe)
8. [Anders Avocats, hébergement de données de santé](https://anders-avocats.com/droit-numerique/hebergement-donnees-de-sante-hds-logiciels/) (source secondaire ; Légifrance n'était pas accessible)
9. [Stripe, types de paiement Connect](https://docs.stripe.com/connect/charges)
10. [Ministère de l'Économie, droit de rétractation](https://www.economie.gouv.fr/particuliers/mes-droits-conso/bien-consommer/vente-distance-tout-savoir-sur-le-droit-de)
11. [DSA, article 29](https://prighter.com/resources/laws/dsa/articles/article-29) ; [DSA, article 30](https://www.springlex.eu/en/packages/dsa/dsa-regulation/article-30/) (textes lus)
12. [Osborne Clarke, GPSR et places de marché](https://www.osborneclarke.com/insights/navigating-eus-new-gpsr-obligations-are-introduced-online-marketplaces)
13. [Service-Public Entreprendre, facturation électronique](https://entreprendre.service-public.gouv.fr/actualites/A17450)

DAC7 : [Atias Avocats](https://atiasavocats.com/verification-vendeurs-marketplace-dsa-dac7/) (source secondaire). Les sources 5 à 10, 12 et 13 ont été consultées par extraits de recherche, pas en texte intégral.
