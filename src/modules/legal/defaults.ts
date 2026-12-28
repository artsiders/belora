/**
 * Textes de départ, modifiables dans l'administration et à faire valider par un juriste.
 * « ## » : titre, « - » : puce. Une ligne dont un {champ} n'est pas renseigné ne s'affiche pas.
 * Ils décrivent ce que l'application fait réellement : à relire quand elle change (paiement en ligne, SMS, cartes...).
 */
export const DEFAULT_NOTICE = `## Éditeur du site
Le site prestalinea.com est édité par {societe}.
- Forme juridique : {forme}
- Capital social : {capital}
- Siège social : {adresse}
- Immatriculation : {immatriculation}
- TVA intracommunautaire : {tva}
- Directeur ou directrice de la publication : {directeur}
- E-mail : {email}
- Téléphone : {telephone}

## Hébergement
- Hébergeur : {hebergeur}
- Adresse : {adresse_hebergeur}
- Téléphone : {telephone_hebergeur}

## Contenus
Les textes, le logo et la présentation du site appartiennent à {societe}. Les photos, descriptions et tarifs des fiches sont fournis par les salons, qui en sont responsables.

## Signaler un contenu
Pour signaler un contenu illicite ou une erreur, écrivez à {email} en précisant l'adresse de la page et le motif.`;

export const DEFAULT_TERMS = `## 1. Objet
Prestalinea met en relation des clients et des salons indépendants. Le site permet de prendre rendez-vous et de réserver des produits à retirer au salon. Il est édité par {societe}.
Utiliser le site suppose d'accepter ces conditions.

## 2. Rôle de Prestalinea et des salons
Chaque salon est un professionnel indépendant. Il fixe ses tarifs, ses horaires et ses prestations, et il en est seul responsable.
Le contrat de prestation ou de vente est conclu entre le client et le salon. Prestalinea n'y est pas partie.

## 3. Compte
Un rendez-vous peut être pris sans compte. Les informations données doivent être exactes. Le titulaire d'un compte garde son mot de passe secret et prévient Prestalinea en cas d'utilisation anormale.

## 4. Rendez-vous
- Le rendez-vous est enregistré dès sa confirmation à l'écran.
- Le prix affiché est celui communiqué par le salon. Il se règle au salon, sauf si le salon demande un paiement en ligne à la réservation : le montant est alors affiché avant la confirmation. Le client est remboursé s'il annule dans le délai fixé par le salon, ou si le salon annule.
- Le délai d'annulation gratuite dépend du salon. Il est indiqué avant la confirmation.
- En cas d'empêchement, le client annule le plus tôt possible ou prévient le salon.

## 5. Produits
- Les produits sont réservés en ligne, puis retirés et payés au salon. Il n'y a pas de livraison.
- Le salon garde la commande pendant la durée indiquée. Passé ce délai, elle peut être annulée.
- Le client bénéficie des garanties légales de conformité et des vices cachés, à faire valoir auprès du salon vendeur.
- Lorsque la loi prévoit un droit de rétractation, le client l'exerce auprès du salon vendeur.

## 6. Avis
Seul un client dont le rendez-vous a été honoré peut laisser un avis, une seule fois par rendez-vous. Les avis sont publiés sans contrôle préalable. L'équipe peut retirer un avis injurieux, diffamatoire ou sans rapport avec la prestation. Aucun avis n'est rémunéré.

## 7. Classement des salons
Dans la recherche, les salons sont classés selon leur nombre d'avis, puis selon l'ancienneté de leur inscription. Les filtres choisis par le client s'appliquent avant ce classement. Aucun salon ne paie pour être mieux placé.

## 8. Conditions propres aux salons
- Le salon garantit l'exactitude de sa fiche et dispose des qualifications, assurances et autorisations exigées pour son activité.
- Il honore les rendez-vous et les commandes acceptés, et répond aux réclamations de ses clients.
- Le prix des forfaits, la durée de l'essai et la commission sont indiqués sur la page Prestalinea Pro.
- À la fin de l'essai, sans forfait actif, les réservations en ligne sont suspendues. L'agenda reste accessible.
- Le salon utilise les données de ses clients seulement pour gérer ses rendez-vous, ses ventes et sa relation avec eux.

## 9. Suspension
Prestalinea peut suspendre une fiche ou un compte en cas de fraude, de fausses informations ou de manquement à ces conditions. La personne concernée est informée du motif et peut le contester par e-mail à {email}.

## 10. Responsabilité
Prestalinea répond du fonctionnement du site, avec les limites normales d'un service en ligne : maintenance, panne ou coupure de réseau. Le salon répond de ses prestations et de ses produits.

## 11. Réclamations et médiation
Pour une prestation ou un produit, le client s'adresse d'abord au salon. Pour le site, il écrit à {email}.
Si aucune solution n'est trouvée, un consommateur peut saisir gratuitement le médiateur : {mediateur}.
Contact du médiateur : {contact_mediateur}

## 12. Droit applicable
Ces conditions sont soumises au droit français. Un consommateur garde la protection des règles impératives de son pays de résidence.`;

export const DEFAULT_PRIVACY = `## Qui est responsable de vos données
{societe} est responsable des données de votre compte et du fonctionnement du site.
Chaque salon ou cabinet est responsable des données de ses propres clients ou patients. Prestalinea les héberge pour lui.
Pour toute question : {email}

## Données utilisées
- Compte : nom, prénom, e-mail, téléphone et mot de passe chiffré.
- Rendez-vous : prestation, date, salon, coordonnées et message éventuel au salon.
- Commandes : produits, montant, date de retrait et coordonnées.
- Avis : note, commentaire et nom affiché.
- Salons : informations de l'établissement, équipe, ventes et abonnement.
- Cabinets de santé : première visite ou suivi, et nom du proche si le rendez-vous est pour lui.
Prestalinea n'enregistre aucun dossier médical. Ne mentionnez pas d'information de santé dans les messages.

## Pourquoi
- Gérer votre compte, vos rendez-vous et vos commandes : nécessaire au service que vous demandez.
- Envoyer les confirmations et les rappels : nécessaire à ce même service.
- Protéger le site et traiter les réclamations : intérêt légitime.
- Conserver les pièces de vente : obligation légale.
Vos données ne sont pas vendues et ne servent pas à de la publicité.

## Qui y a accès
- Le salon chez qui vous réservez ou commandez.
- L'équipe Prestalinea, pour l'assistance et la gestion du site.
- Nos prestataires techniques : l'hébergeur du site et le service d'envoi des e-mails.
- Notre prestataire de paiement, seulement si vous payez en ligne. Il reçoit votre carte ; Prestalinea et le salon ne la voient pas.
- Google, seulement si vous choisissez de vous connecter avec votre compte Google.
- OpenStreetMap France, qui reçoit votre adresse IP quand une carte s'affiche.
- Le service public d'adresses de l'IGN, qui reçoit l'adresse des salons pour les placer sur la carte. Il ne reçoit rien sur les clients.
Certains prestataires peuvent traiter des données hors de l'Union européenne. Dans ce cas, des garanties prévues par la réglementation s'appliquent.

## Combien de temps
- Les données de compte sont gardées tant que le compte existe.
- Vous pouvez demander leur effacement à tout moment.
- Les pièces de vente sont gardées dix ans, durée imposée par la loi.

## Vos droits
Vous pouvez demander l'accès à vos données, leur correction, leur effacement, leur copie ou la limitation de leur usage, et vous opposer à certains traitements. Écrivez à {email}.
Vous pouvez aussi saisir la CNIL : https://www.cnil.fr

## Cookies
Le site n'utilise pas de cookie publicitaire ni de mesure d'audience. Il utilise seulement ce qui est nécessaire à son fonctionnement :
- la connexion à votre compte ;
- le salon affiché dans l'espace professionnel ;
- le contenu de votre panier, gardé sur votre appareil.`;
