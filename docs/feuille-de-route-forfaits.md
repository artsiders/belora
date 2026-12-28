# Feuille de route : accorder l'app et les forfaits

*État au 27 décembre 2026. À relire à chaque étape terminée.*

La page tarifs et l'app doivent dire la même chose, dans les deux sens :

- **la page n'annonce que ce qui marche** : tant qu'un point n'est pas fait, il n'y figure pas ;
- **l'app rattrape ce qu'on veut vendre** : quand un point est fait, on applique sa ligne « Sur la page ».

## Ce qui est déjà accordé

| Annoncé | Dans l'app |
|---|---|
| 14 jours d'essai sans carte bancaire | Démarre à l'inscription ; durée réglable dans l'administration |
| 1 personne, 6 personnes, équipe illimitée | L'ajout est bloqué au-delà de la limite |
| Un ou plusieurs salons | L'ajout d'un salon est bloqué au-delà de la limite |
| Commission sur le premier rendez-vous d'un nouveau client | Calculée ainsi à chaque réservation |
| Mêmes fonctions pour tous | Aucune fonction n'est réservée à un forfait |

## Étape 1 : pouvoir vendre un abonnement

À finir avant d'ouvrir l'inscription aux vrais salons.

### 1.1 Payer et changer de forfait seul
- **Aujourd'hui :** le parcours est écrit, mais aucun compte de paiement n'est branché. À la fin de l'essai, les réservations en ligne se ferment, et seule l'équipe peut activer un forfait.
- **À faire :** ouvrir le compte Stripe au nom de la cliente, renseigner les clés, tester un abonnement, un changement et une résiliation.
- **Fini quand :** un salon en fin d'essai paie, change de forfait et résilie sans nous écrire.
- **Sur la page :** rien à changer, les questions fréquentes s'adaptent dès que les clés sont en place.

### 1.2 Prévenir avant la fin de l'essai
- **Fait :** un e-mail part quelques jours avant (3 par défaut, réglable dans Monétisation), un autre le dernier jour et un dernier à la fin. La cloche et le bandeau de l'espace pro préviennent aussi.
- **Reste :** quand le paiement en ligne sera branché, vérifier que l'e-mail mène bien au choix du forfait.

### 1.3 Facturer la commission
- **Aujourd'hui :** elle est calculée, mais jamais prélevée.
- **À faire :** un relevé mensuel par salon, ajouté à la facture de l'abonnement, avec le détail des rendez-vous concernés. Exclure les rendez-vous annulés ou non honorés.
- **Fini quand :** un salon peut vérifier chaque ligne de commission et la contester.
- **Sur la page :** préciser « facturée une fois par mois » dans la question sur la commission.
- **Dépend de :** 1.1.

### 1.4 Une adresse pour les demandes de devis
- **Aujourd'hui :** « Nous contacter » mène à la page d'aide.
- **À faire :** renseigner l'e-mail commercial dans l'administration. Aucun développement.

## Étape 2 : ce qui justifie de changer de forfait

### 2.1 Gérer ses cabines et ses postes
- **Fait le 28 décembre 2026 :** le salon ajoute, renomme et retire ses cabines dans Réglages › Prestations. La limite s'applique à l'ajout et au choix d'un forfait plus petit, et le forfait supérieur est proposé quand elle est atteinte.
- **Équipe :** même règle. Le gérant peut retirer un collaborateur, puis le réintégrer si le forfait le permet.
- **Fini quand :** un salon ajoute une cabine et la voit dans l'agenda ; au-delà de la limite, on lui propose le forfait supérieur.
- **Sur la page :** le nombre de cabines et postes figure sur chaque carte.

### 2.2 Des statistiques utiles
- **Fait :** page « Statistiques » par mois : encaissé comparé au mois précédent, meilleures ventes, nouveaux clients et habitués, remplissage et rendez-vous manqués par personne. L'encaissé est la somme des tickets, comme dans les clôtures de caisse.
- **Reste ouvert :** la case « Statistiques » des forfaits est sans effet, la page est ouverte à tous les forfaits.
- **Sur la page :** à décider, voir « Décisions à prendre ».

### 2.3 Des accès selon le rôle
- **Fait :** le gérant invite chaque collaborateur par e-mail et choisit ce qu'il lui ouvre : agenda de l'équipe, caisse, clients, boutique, prestations, horaires, réglages. Sans rien cocher, la personne ne voit que son agenda.
- **Reste ouvert :** une adresse qui a déjà un compte Prestalinea ne peut pas être invitée.
- **Sur la page :** « Un accès pour chaque collaborateur ».

### 2.4 Piloter plusieurs salons
- **Aujourd'hui :** on passe d'un salon à l'autre, sans vue commune, et chaque salon a son propre abonnement.
- **À faire :** un tableau de bord commun, une facture unique, la copie des prestations d'un salon à l'autre.
- **Fini quand :** un gérant de trois salons suit et paie tout au même endroit.
- **Sur la page :** remplacer « Sur devis » par un prix, si on le souhaite.
- **Dépend de :** 1.1 et 2.2.

## Étape 3 : des options en plus

### 3.1 Rappels par SMS
- **Aujourd'hui :** l'envoi est écrit, mais aucun compte SMS n'est branché.
- **À faire :** ouvrir le compte, fixer un nombre de SMS inclus et le prix au-delà. Un SMS a un coût, contrairement à un e-mail.
- **Sur la page :** le mot « SMS » apparaît tout seul dès que le compte est branché.

### 3.2 Acompte à la réservation
- **Aujourd'hui :** les écrans, les remboursements et le compte de versement du salon existent, avec un mode simulé. Réglage : administration, Monétisation, « Paiement en ligne ».
- **À faire :** installer les clés Stripe (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`), déclarer l'adresse `/api/webhooks/stripe`, essayer avec les cartes de test de Stripe, puis passer en « Réel ».
- **Événements à envoyer :** `payment_intent.succeeded`, `account.updated` (comptes connectés), `checkout.session.completed`, `customer.subscription.*`, `invoice.payment_failed`.
- **Sur la page :** la question « Puis-je demander un acompte ? » change toute seule à l'ouverture.

### 3.3 Import des clients
- **Fait :** import d'un fichier Excel (.xlsx) ou CSV depuis le fichier clients, avec choix des colonnes et détection des doublons.
- **Pas encore :** annuler un import en un clic.
- **Attention :** un client importé compte comme un habitué, donc sans commission.
- **Sur la page :** la question sur l'import est réécrite.

### 3.4 Mise en avant dans la recherche
- **Aujourd'hui :** la case existe dans l'administration, sans aucun effet. Elle n'est plus affichée sur la page.
- **À faire :** soit la construire, avec la mention « Sponsorisé » visible des clients, soit supprimer la case.

## Décisions à prendre

| Question | Ma recommandation |
|---|---|
| Statistiques pour tous, ou à partir de « Maison & Équipe » ? | Les chiffres simples pour tous, le détail par personne à partir de « Maison & Équipe » |
| Remise annuelle : garder 20 % ou « 2 mois offerts » ? | « 2 mois offerts », plus parlant ; il faudrait passer à 32,50 € et 57,50 € par mois |
| Commission sur les produits ? | Aucune au lancement ; si elle est activée, l'annoncer dans les questions fréquentes |
| Mise en avant payante ? | Non : elle abîmerait la confiance dans la recherche |

## Ordre conseillé

1. Compte de paiement (1.1) et e-mail commercial (1.4)
2. Alerte de fin d'essai (1.2)
3. Cabines (2.1) : fait
4. Relevé de commission (1.3)
5. Accès par rôle (2.3), puis statistiques (2.2)
6. Acompte (3.2) et SMS (3.1)
7. Import (3.3), plusieurs salons (2.4)
