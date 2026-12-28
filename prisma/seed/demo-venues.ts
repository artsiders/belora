/** Salons et produits fictifs de démonstration. Photos : voir prisma/seed-assets/CREDITS.md. */

export interface DemoProduct {
  name: string;
  category: string;
  price: number;
  image: string;
  size?: string;
  stock?: number | null;
  description: string;
  usage?: string;
  featured?: boolean;
}

export interface DemoVenue {
  slug: string;
  activity: string;
  name: string;
  tagline: string;
  description: string;
  address: string;
  postalCode: string;
  city: string;
  lat: number;
  lng: number;
  phone: string;
  images: string[];
  /** Jours ouverts (0 = dimanche), ouverture et fermeture. */
  days: number[];
  open: string;
  close: string;
  staff: { name: string; role: string; avatar?: string }[];
  services: { category: string; items: [name: string, minutes: number, price: number, description: string][] }[];
  brand: string;
  shop: { intro: string; bookingDiscountPercent?: number; prepHours?: number } | null;
  products: DemoProduct[];
  reviews: [author: string, rating: number, comment: string, reply?: string][];
}

export const EXISTING_VENUES = {
  "atelier-botanique-paris": {
    activity: "hair",
    images: ["v-hair-dark", "v-hair-styling", "v-hair-wash"],
    shop: { intro: "Les soins que nous utilisons au salon, pour prolonger le résultat chez vous.", bookingDiscountPercent: 10 },
  },
  "atelier-botanique-saint-germain": {
    activity: "hair",
    images: ["v-hair-pink", "v-hair-long", "v-hair-tools"],
    shop: null,
  },
} as const;

/** Produits de l'établissement principal : les quatre premiers noms servent aussi en caisse. */
export const ATELIER_PRODUCTS: DemoProduct[] = [
  { name: "Huile Botanique Nourrissante 50 ml", category: "Soins", price: 32, size: "50 ml", stock: 12, image: "elixir", featured: true, description: "Quelques gouttes sur les longueurs suffisent à assouplir les cheveux secs. Texture légère, sans effet gras.", usage: "Deux à trois gouttes sur cheveux humides ou secs, en évitant les racines." },
  { name: "Masque Capillaire Pureté Argile 200 ml", category: "Soins", price: 28, size: "200 ml", stock: 8, image: "body-cream", description: "Un masque à l'argile blanche pour les racines qui regraissent vite. À utiliser une fois par semaine.", usage: "Poser cinq minutes sur les racines, puis rincer longuement." },
  { name: "Cire Végétale Texturisante 75 ml", category: "Coiffage", price: 22, size: "75 ml", stock: 2, image: "styling-wax", description: "Tenue souple et fini mat. Se retire au premier shampoing.", usage: "Chauffer une noisette entre les paumes, puis travailler mèche par mèche." },
  { name: "Brume Rafraîchissante Lavande & Sauge", category: "Soins", price: 26, stock: null, image: "perfume", description: "Une brume pour raviver les boucles entre deux shampoings." },
  { name: "Shampoing Doux Quotidien", category: "Shampoings", price: 24, size: "400 ml", stock: 18, image: "pump-basin", featured: true, description: "Une base lavante douce, assez légère pour un usage quotidien. Celui de nos bacs.", usage: "Masser le cuir chevelu une minute, rincer à l'eau tiède." },
  { name: "Peigne en Bois Démêlant", category: "Accessoires", price: 14, stock: 25, image: "wooden-comb", description: "Dents larges et arrondies : il démêle sans casser, même sur cheveux mouillés." },
];

export const DEMO_VENUES: DemoVenue[] = [
  {
    slug: "comptoir-du-barbier-bordeaux", activity: "barber", name: "Le Comptoir du Barbier",
    tagline: "Coupe, barbe et rasage à l'ancienne",
    description: "Brique, cuir et serviettes chaudes. Une équipe de trois barbiers dans le quartier des Chartrons, avec ou sans rendez-vous le samedi matin.",
    address: "27 Rue Notre-Dame", postalCode: "33000", city: "Bordeaux", lat: 44.8528, lng: -0.5709, phone: "05 56 00 14 27",
    images: ["v-barber-room", "v-barber-comb", "v-barber-razor"], days: [2, 3, 4, 5, 6], open: "10:00", close: "19:30",
    staff: [{ name: "Marc Sémard", role: "Maître barbier", avatar: "/images/artisans/artisan-marc.jpg" }, { name: "Idriss Benali", role: "Barbier" }, { name: "Hugo Laffont", role: "Barbier" }],
    services: [
      { category: "Cheveux", items: [["Coupe homme", 30, 28, "Coupe aux ciseaux ou à la tondeuse, shampoing et coiffage."], ["Coupe et barbe", 50, 45, "La coupe, puis la barbe taillée et hydratée."]] },
      { category: "Barbe", items: [["Taille de barbe", 25, 22, "Contours au rasoir et huile de finition."], ["Rasage traditionnel", 40, 35, "Serviette chaude, mousse au blaireau et rasage au coupe-chou."]] },
    ],
    brand: "Le Comptoir", shop: { intro: "Tout ce qu'il faut pour entretenir votre barbe entre deux passages.", bookingDiscountPercent: 10 },
    products: [
      { name: "Huile à Barbe Cèdre", category: "Barbe", price: 19, size: "30 ml", stock: 22, image: "beard-oil-label", featured: true, description: "Assouplit la barbe et calme les démangeaisons des premières semaines. Parfum boisé, discret.", usage: "Trois gouttes dans les mains, à masser sur barbe propre et encore humide." },
      { name: "Baume à Barbe Karité", category: "Barbe", price: 17, size: "60 ml", stock: 14, image: "beard-balm", description: "Discipline les barbes de plus de deux semaines et nourrit la peau en dessous.", usage: "Une noisette chauffée entre les doigts, puis brosser vers le bas." },
      { name: "Savon Noir au Charbon", category: "Visage", price: 9, size: "100 g", stock: 30, image: "soap-charcoal", description: "Un savon à froid qui nettoie barbe et visage en profondeur." },
    ],
    reviews: [["Julien P.", 5, "Rasage impeccable, on prend le temps. Je repars toujours avec l'huile au cèdre."], ["Karim T.", 5, "Accueil au top et coupe régulière depuis un an.", "Merci Karim, à dans trois semaines !"], ["Benoît L.", 4, "Très bon travail, un peu d'attente le samedi."]],
  },
  {
    slug: "maison-sequoia-lyon", activity: "massage", name: "Maison Séquoia",
    tagline: "Massages sur table, en cabine individuelle",
    description: "Trois cabines au calme, à deux pas de la place Bellecour. Chaque séance commence par quelques minutes d'échange pour adapter la pression et les zones à travailler.",
    address: "11 Rue Sala", postalCode: "69002", city: "Lyon", lat: 45.7551, lng: 4.8299, phone: "04 78 00 31 11",
    images: ["v-massage-room", "v-massage-hands", "v-massage-rest"], days: [1, 2, 3, 4, 5, 6], open: "10:00", close: "20:00",
    staff: [{ name: "Anne-Lise Morel", role: "Praticienne massage", avatar: "/images/artisans/artisan-5.jpg" }, { name: "Mei Tanaka", role: "Praticienne massage" }],
    services: [
      { category: "Massages", items: [["Massage relaxant", 60, 72, "Mouvements lents sur tout le corps, à l'huile tiède."], ["Massage profond", 60, 78, "Pression soutenue sur le dos, les épaules et les jambes."], ["Pause dos et nuque", 30, 42, "Une demi-heure ciblée, idéale à l'heure du déjeuner."]] },
      { category: "Rituels", items: [["Rituel aux huiles chaudes", 90, 105, "Massage complet et enveloppement dans une serviette chaude."]] },
    ],
    brand: "Séquoia", shop: { intro: "Les huiles et bougies de nos cabines, à retrouver chez vous." },
    products: [
      { name: "Huile de Massage Ambrée", category: "Corps", price: 29, size: "100 ml", stock: 16, image: "massage-oil", featured: true, description: "L'huile utilisée en cabine : amande douce et tournesol, parfum chaud et léger.", usage: "Tiédir quelques secondes entre les mains avant d'appliquer." },
      { name: "Bougie Blanche Grand Modèle", category: "Bien-être", price: 24, stock: 9, image: "candles", description: "Une bougie sans parfum, pour une lumière douce pendant plusieurs soirées." },
      { name: "Brosse Corps à Sec", category: "Accessoires", price: 21, stock: 12, image: "body-brush", description: "Poils naturels et poignée en bois. À passer sur peau sèche avant la douche.", usage: "Remonter des chevilles vers le cœur, sans appuyer." },
    ],
    reviews: [["Sarah K.", 5, "Meilleur massage de Lyon, la cabine est très calme."], ["Paul D.", 5, "Pression parfaitement dosée. L'huile ambrée est maintenant dans ma salle de bain."], ["Lucie R.", 5, "Très à l'écoute dès le début.", "Merci Lucie, au plaisir de vous revoir."], ["Émeline V.", 4, "Très bien, j'aurais aimé une musique plus discrète."]],
  },
  {
    slug: "studio-nacre-marseille", activity: "nails", name: "Studio Nacre",
    tagline: "Manucure soignée et nail art discret",
    description: "Un petit studio lumineux près du cours Julien. On y vient pour une pose nette qui tient, et pour un choix de teintes renouvelé à chaque saison.",
    address: "8 Rue des Trois Rois", postalCode: "13006", city: "Marseille", lat: 43.2927, lng: 5.3842, phone: "04 91 00 52 08",
    images: ["v-nails-care", "v-nails-polish", "v-nails-table"], days: [2, 3, 4, 5, 6], open: "09:30", close: "18:30",
    staff: [{ name: "Inès Garcin", role: "Prothésiste ongulaire", avatar: "/images/artisans/artisan-6.jpg" }, { name: "Clara Roux", role: "Prothésiste ongulaire" }],
    services: [
      { category: "Mains", items: [["Manucure simple", 30, 25, "Limage, cuticules et base protectrice."], ["Semi-permanent", 45, 38, "Préparation, couleur au choix et finition brillante."], ["Pose en gel", 90, 60, "Allongement ou renfort, forme au choix."]] },
      { category: "Pieds", items: [["Beauté des pieds", 50, 42, "Bain, gommage, limage et pose de vernis."]] },
    ],
    brand: "Nacre", shop: { intro: "Nos teintes et le nécessaire pour prolonger votre manucure.", bookingDiscountPercent: 15 },
    products: [
      { name: "Duo de Vernis Bois de Rose", category: "Ongles", price: 22, size: "2 x 12 ml", stock: 11, image: "nail-polish-duo", featured: true, description: "Les deux teintes les plus demandées au studio, réunies. Tenue de cinq à sept jours avec un top coat." },
      { name: "Nécessaire à Manucure", category: "Ongles", price: 34, stock: 6, image: "manicure-kit", description: "Limes, repousse-cuticules, séparateurs et coupe-ongles dans une pochette." },
      { name: "Baume à Lèvres Rosé", category: "Visage", price: 12, size: "15 ml", stock: 20, image: "lip-balm", description: "Un voile de couleur et des lèvres souples toute la journée." },
    ],
    reviews: [["Manon B.", 5, "Trois semaines sans un éclat, je recommande."], ["Yasmine O.", 5, "Studio adorable et très propre."], ["Chloé F.", 4, "Beau travail et beaucoup de couleurs."]],
  },
  {
    slug: "institut-albane-lyon", activity: "facial", name: "Institut Albane",
    tagline: "Soins du visage sur mesure",
    description: "Albane reçoit seule, une personne à la fois. Le soin est choisi après observation de la peau, jamais avant.",
    address: "46 Cours Franklin Roosevelt", postalCode: "69006", city: "Lyon", lat: 45.7693, lng: 4.8467, phone: "04 72 00 46 60",
    images: ["v-facial-brush", "v-facial-rest", "v-facial-mask"], days: [2, 3, 4, 5, 6], open: "09:00", close: "19:00",
    staff: [{ name: "Albane Fournier", role: "Esthéticienne", avatar: "/images/artisans/artisan-helene.jpg" }],
    services: [
      { category: "Visage", items: [["Soin découverte", 45, 55, "Nettoyage, gommage et masque adaptés à votre peau."], ["Soin éclat à l'argile", 60, 72, "Masque à l'argile et modelage du visage."], ["Modelage Kobido", 60, 85, "Modelage japonais, rythmé et tonique."]] },
      { category: "Regard", items: [["Restructuration des sourcils", 25, 24, "Épilation à la pince et conseils d'entretien."]] },
    ],
    brand: "Albane", shop: { intro: "Une sélection courte, testée en cabine avant d'être proposée ici." },
    products: [
      { name: "Sérum Hydratant", category: "Visage", price: 38, size: "30 ml", stock: 13, image: "serum", featured: true, description: "Un sérum fluide à l'aloe vera, à poser avant la crème. Convient aux peaux sensibles.", usage: "Une pipette matin et soir, sur peau propre." },
      { name: "Rouleau de Jade", category: "Accessoires", price: 26, stock: 10, image: "jade-roller", description: "Deux têtes en jade, pour le visage et le contour des yeux. À garder au frais pour les matins difficiles." },
      { name: "Gua Sha en Pierre Verte", category: "Accessoires", price: 18, stock: 15, image: "gua-sha", description: "Une pierre lisse pour le modelage du visage. Démonstration offerte lors du retrait." },
      { name: "Crème de Jour Légère", category: "Visage", price: 32, size: "50 ml", stock: 3, image: "day-cream", description: "Pénètre vite et laisse un fini naturel. Bonne base de maquillage." },
      { name: "Masque Noir Purifiant", category: "Visage", price: 23, size: "75 ml", stock: 0, image: "black-mask", description: "Au charbon et au kaolin, pour les zones qui brillent." },
    ],
    reviews: [["Hélène M.", 5, "Albane explique tout et ne pousse jamais à l'achat."], ["Fanny J.", 5, "Ma peau n'a jamais été aussi nette.", "Merci Fanny, continuez le sérum le soir."], ["Aurélie N.", 5, "Le Kobido est une vraie découverte."]],
  },
  {
    slug: "bains-clairs-nantes", activity: "wellness", name: "Les Bains Clairs",
    tagline: "Bains, enveloppements et silence",
    description: "Une ancienne maison du quartier Graslin, ouverte sur un patio. Quatre personnes au maximum par créneau, pour que le calme reste réel.",
    address: "5 Rue Crébillon", postalCode: "44000", city: "Nantes", lat: 47.2134, lng: -1.5613, phone: "02 40 00 05 44",
    images: ["v-spa-patio", "v-spa-stones", "v-spa-bath"], days: [3, 4, 5, 6, 0], open: "10:00", close: "20:00",
    staff: [{ name: "Solène Kerbrat", role: "Hôte des bains" }, { name: "Yann Le Goff", role: "Praticien bien-être" }],
    services: [
      { category: "Bains", items: [["Bain au sel et patio", 60, 45, "Bain chaud au sel, puis repos dans le patio avec une tisane."], ["Bain à deux", 75, 82, "Le même rituel, à deux, dans la grande salle."]] },
      { category: "Enveloppements", items: [["Enveloppement aux algues", 60, 68, "Application tiède et douche douce."]] },
    ],
    brand: "Bains Clairs", shop: { intro: "De quoi refaire un vrai bain chez vous." },
    products: [
      { name: "Boule de Bain Brume", category: "Corps", price: 8, size: "140 g", stock: 40, image: "bath-bomb", featured: true, description: "Fond en trois minutes et laisse la peau douce. Parfum de linge propre." },
      { name: "Trio de Boules de Bain", category: "Corps", price: 21, size: "3 x 140 g", stock: 17, image: "bath-bomb-trio", description: "Brume, Sable et Rose : les trois parfums de la maison." },
      { name: "Savon Lavande", category: "Corps", price: 9, size: "100 g", stock: 28, image: "soap-lavender", description: "Saponifié à froid et séché six semaines. Mousse fine, parfum léger." },
      { name: "Huile de Bain Relaxante", category: "Corps", price: 27, size: "100 ml", stock: 8, image: "body-oil", description: "Une cuillère dans l'eau du bain, et la peau n'a plus besoin de crème." },
    ],
    reviews: [["Marion G.", 5, "Le patio est une merveille, même en hiver."], ["Thibault C.", 5, "Un vrai silence, c'est rare.", "Merci Thibault, nous y tenons beaucoup."], ["Nadia S.", 4, "Très beau lieu, réservez tôt pour le week-end."]],
  },
  {
    slug: "atelier-meche-lille", activity: "hair", name: "Atelier Mèche",
    tagline: "Coupe et couleur dans le Vieux-Lille",
    description: "Un salon en noir et blanc où l'on parle d'abord de votre quotidien : temps de coiffage, texture, entretien. La coupe vient ensuite.",
    address: "19 Rue de la Monnaie", postalCode: "59800", city: "Lille", lat: 50.6413, lng: 3.0633, phone: "03 20 00 19 59",
    images: ["v-hair-mono", "v-hair-curl", "v-hair-bun"], days: [1, 2, 3, 4, 5, 6], open: "09:00", close: "19:00",
    staff: [{ name: "Camille Chen", role: "Coloriste", avatar: "/images/artisans/artisan-nour.jpg" }, { name: "Victor Dassonville", role: "Coiffeur" }, { name: "Léonie Petit", role: "Coiffeuse" }],
    services: [
      { category: "Coupe", items: [["Coupe et brushing", 50, 48, "Shampoing, coupe et mise en forme."], ["Coupe courte", 30, 30, "Shampoing, coupe et coiffage."]] },
      { category: "Couleur", items: [["Balayage", 120, 115, "Éclaircissement à main levée, patine et brushing."], ["Couleur racines", 75, 58, "Reprise des racines, soin et séchage."]] },
    ],
    brand: "Mèche", shop: { intro: "Les formats salon, pour laver et coiffer comme ici.", bookingDiscountPercent: 5 },
    products: [
      { name: "Après-Shampoing Souplesse", category: "Soins", price: 21, size: "400 ml", stock: 19, image: "pump-bottle", featured: true, description: "Démêle sans alourdir, même les cheveux fins.", usage: "Sur les longueurs seulement, deux minutes de pose." },
      { name: "Duo de Voyage Cheveux", category: "Shampoings", price: 16, size: "2 x 75 ml", stock: 24, image: "travel-duo", description: "Shampoing et après-shampoing au format cabine." },
    ],
    reviews: [["Agathe W.", 5, "Enfin une coupe que je sais recoiffer seule."], ["Simon H.", 4, "Très bon balayage pour ma compagne, équipe sympathique."], ["Pauline D.", 5, "Camille est très juste sur les couleurs."]],
  },
  {
    slug: "fil-et-lame-paris", activity: "barber", name: "Fil & Lame",
    tagline: "Barbier afro et européen, Paris 11e",
    description: "Dégradés précis, contours nets et barbes travaillées, sur tous les types de cheveux. Quatre fauteuils et une playlist qui change chaque semaine.",
    address: "63 Rue Oberkampf", postalCode: "75011", city: "Paris", lat: 48.8649, lng: 2.3772, phone: "01 43 00 63 11",
    images: ["v-barber-cut", "v-barber-tools", "v-barber-beard"], days: [1, 2, 3, 4, 5, 6], open: "10:00", close: "20:00",
    staff: [{ name: "Moussa Diarra", role: "Barbier" }, { name: "Théo Lambert", role: "Barbier" }],
    services: [
      { category: "Coupe", items: [["Dégradé", 35, 30, "Dégradé à blanc ou progressif, contours au rasoir."], ["Dégradé et barbe", 55, 46, "Le dégradé, puis la barbe dessinée et hydratée."]] },
      { category: "Barbe", items: [["Contours et barbe", 25, 20, "Dessin des contours et taille."]] },
    ],
    brand: "Fil & Lame", shop: { intro: "Trois produits, pas plus : ceux que nous utilisons tous les jours." },
    products: [
      { name: "Huile à Barbe Neutre", category: "Barbe", price: 16, size: "30 ml", stock: 26, image: "beard-oil", featured: true, description: "Sans parfum, pour les peaux qui réagissent. Fini léger.", usage: "Deux à quatre gouttes selon la longueur." },
      { name: "Savon à Raser Indigo", category: "Barbe", price: 11, size: "110 g", stock: 12, image: "soap-indigo", description: "Mousse dense au blaireau, rasoir qui glisse. Sans parfum ajouté." },
    ],
    reviews: [["Ibrahim S.", 5, "Le dégradé le plus propre du quartier."], ["Alexis R.", 5, "Ponctuels, précis, bonne ambiance."], ["Kévin M.", 4, "Rien à dire sur la coupe, pensez à réserver."]],
  },
  {
    slug: "vernis-rosee-paris", activity: "nails", name: "Vernis Rosée",
    tagline: "Onglerie calme à Montmartre",
    description: "Une onglerie sans néons ni musique forte. Matériel stérilisé entre chaque cliente et vernis choisis pour leur tenue.",
    address: "14 Rue Lepic", postalCode: "75018", city: "Paris", lat: 48.8853, lng: 2.3345, phone: "01 46 00 14 18",
    images: ["v-nails-dark", "v-nails-hands", "v-nails-soft"], days: [2, 3, 4, 5, 6, 0], open: "10:00", close: "19:00",
    staff: [{ name: "Élise Moreau", role: "Prothésiste ongulaire" }, { name: "Jade Nguyen", role: "Nail artist" }],
    services: [
      { category: "Mains", items: [["Manucure russe", 60, 48, "Travail précis des cuticules et base renforcée."], ["Semi-permanent et nail art", 75, 55, "Couleur et motif discret sur deux ongles."]] },
      { category: "Dépose", items: [["Dépose douce", 30, 18, "Dépose sans ponçage agressif et soin."]] },
    ],
    brand: "Rosée", shop: { intro: "Nos vernis et une touche de maquillage assortie." },
    products: [
      { name: "Vernis Nude Satiné", category: "Ongles", price: 13, size: "12 ml", stock: 21, image: "nail-polish-nude", featured: true, description: "Le nude qui va à tout le monde. Deux couches suffisent." },
      { name: "Gloss Rouge Brillant", category: "Visage", price: 15, size: "6 ml", stock: 18, image: "lip-gloss", description: "Couleur franche et brillance, sans effet collant." },
      { name: "Rouge à Lèvres Mat", category: "Visage", price: 19, stock: 16, image: "lipstick", description: "Six teintes, du brique au prune. Teinte à choisir lors du retrait." },
    ],
    reviews: [["Inès A.", 5, "Manucure russe impeccable, quatre semaines de tenue."], ["Margaux T.", 5, "Endroit doux, on y respire.", "Merci Margaux, c'est exactement l'idée."]],
  },
  {
    slug: "onde-calme-toulouse", activity: "massage", name: "Onde Calme",
    tagline: "Massages et modelages aux Carmes",
    description: "Un cabinet de massage bien-être ouvert jusqu'à 21 h, pour venir après le travail. Tables chauffantes et draps en coton lavé.",
    address: "22 Rue des Filatiers", postalCode: "31000", city: "Toulouse", lat: 43.5981, lng: 1.4452, phone: "05 61 00 22 31",
    images: ["v-massage-room2", "v-massage-back", "v-massage-shoulder"], days: [1, 2, 3, 4, 5], open: "11:00", close: "21:00",
    staff: [{ name: "Nour Kaddour", role: "Praticienne massage" }, { name: "Baptiste Vidal", role: "Praticien massage" }],
    services: [
      { category: "Massages", items: [["Massage du soir", 60, 68, "Un massage lent, sans parole, pour finir la journée."], ["Massage dos complet", 45, 52, "Dos, trapèzes et nuque."], ["Massage femme enceinte", 60, 72, "À partir du quatrième mois, installation sur le côté."]] },
    ],
    brand: "Onde", shop: { intro: "Des savons et soins simples, fabriqués en petites séries.", prepHours: 48 },
    products: [
      { name: "Savon Avoine et Pavot", category: "Corps", price: 8, size: "100 g", stock: 32, image: "soap-oat", description: "Un savon légèrement exfoliant, sans parfum ajouté." },
      { name: "Coffret Savon Emballé Main", category: "Corps", price: 14, size: "120 g", stock: 7, image: "soap-gift", featured: true, description: "Notre savon marbré, noué dans une ficelle. Prêt à offrir." },
      { name: "Savon et Porte-Savon en Bois", category: "Accessoires", price: 23, stock: 5, image: "soap-dish", description: "Le savon blanc de la maison et son support qui sèche vite." },
    ],
    reviews: [["Claire E.", 5, "Ouvert tard, c'est exactement ce qu'il me fallait."], ["Mathieu B.", 5, "Table chauffante en hiver, un bonheur."], ["Sonia P.", 5, "Très doux et très professionnel."]],
  },
];
