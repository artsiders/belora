/** Textes et photos d'ambiance des pages métier. Les chiffres, villes, salons et prestations viennent de la base. */
export interface CategoryText {
  titlePrefix: string;
  titleHighlight: string;
  searchPlaceholder: string;
  heroImage: string;
  story: { title: string; highlight: string; lead: string; text: string; image: string };
  guide: { title: string; intro: string; sections: { title: string; content: string }[] };
  proImage: string;
}

const DEFAULT_TEXT: CategoryText = {
  titlePrefix: "Réserver en ligne",
  titleHighlight: "près de chez vous.",
  searchPlaceholder: "Nom d'une prestation ou d'un salon",
  heroImage: "/images/heroes/reassurance-salon.jpg",
  story: {
    title: "Le bon salon,",
    highlight: "au bon moment.",
    lead: "Chaque salon présente ici ses prestations, son équipe et ses horaires.",
    text: "Comparez les tarifs, regardez les photos, puis choisissez votre créneau. Vous savez où vous allez avant de réserver.",
    image: "/images/editorial/nails-salon.jpg",
  },
  guide: {
    title: "bien préparer son rendez-vous",
    intro: "Deux réflexes simples pour en profiter pleinement.",
    sections: [
      { title: "Lisez la description de la prestation", content: "La durée et le prix y sont indiqués. En cas de doute entre deux prestations, appelez le salon : il vous dira laquelle vous convient." },
      { title: "Arrivez quelques minutes en avance", content: "Vous aurez le temps de vous installer et d'expliquer ce que vous attendez, sans raccourcir votre rendez-vous." },
    ],
  },
  proImage: "/images/editorial/pro-manager.jpg",
};

/** Métiers de santé : informer, sans promettre un résultat. */
const HEALTH_TEXT: CategoryText = {
  titlePrefix: "Prendre rendez-vous",
  titleHighlight: "dans un cabinet.",
  searchPlaceholder: "Consultation, spécialité, cabinet...",
  heroImage: "/images/heroes/hero-health.jpg",
  story: {
    title: "Votre rendez-vous,",
    highlight: "sans attendre au téléphone.",
    lead: "Chaque cabinet indique ses consultations, ses tarifs et ses horaires.",
    text: "Avant de réserver, vérifiez le secteur, la carte Vitale et l'accès au cabinet. Vous indiquez seulement s'il s'agit d'une première visite ou d'un suivi : le reste se dit en consultation.",
    image: "/images/editorial/health-desk.jpg",
  },
  guide: {
    title: "bien préparer sa consultation",
    intro: "Deux gestes qui font gagner du temps à tout le monde.",
    sections: [
      { title: "Rassemblez vos documents", content: "Carte Vitale, carte de mutuelle, ordonnances et résultats récents : apportez-les le jour du rendez-vous." },
      { title: "Notez vos questions", content: "Écrivez-les avant de venir, avec la date de vos premiers symptômes. Vous n'oublierez rien une fois sur place." },
    ],
  },
  proImage: "/images/editorial/pro-health.jpg",
};

const CATEGORY_TEXTS: Record<string, CategoryText> = {
  hair: {
    titlePrefix: "Réserver en ligne un rendez-vous",
    titleHighlight: "chez le coiffeur.",
    searchPlaceholder: "Coupe, balayage, couleur végétale...",
    heroImage: "/images/heroes/hero-hair.jpg",
    story: {
      title: "Le cheveu vivant,",
      highlight: "l'artisanat de la coupe.",
      lead: "Une bonne coupe suit le mouvement naturel du cheveu.",
      text: "Coupe, couleur ou soin : chaque salon a sa manière de faire. Regardez les photos et l'équipe pour trouver celui qui vous ressemble.",
      image: "/images/editorial/hair-detail.jpg",
    },
    guide: {
      title: "bien préparer sa coupe ou sa couleur",
      intro: "Quelques minutes de préparation évitent bien des malentendus.",
      sections: [
        { title: "Venez avec des photos", content: "Deux ou trois images de ce que vous aimez, et une de ce que vous ne voulez pas, en disent plus qu'une longue description." },
        { title: "Parlez de vos habitudes", content: "Dites combien de temps vous passez à vous coiffer et quelles couleurs vous avez déjà faites. Le résultat sera plus facile à vivre au quotidien." },
      ],
    },
    proImage: "/images/editorial/pro-hair.jpg",
  },
  facial: {
    titlePrefix: "Réserver en ligne",
    titleHighlight: "un soin du visage.",
    searchPlaceholder: "Soin éclat, Kobido, sourcils...",
    heroImage: "/images/heroes/hero-facial.jpg",
    story: {
      title: "Prendre le temps,",
      highlight: "pour soi et pour sa peau.",
      lead: "Un soin du visage est d'abord un moment calme, entre des mains attentives.",
      text: "Nettoyage, massage, masque : le déroulé change d'un institut à l'autre. Lisez les descriptions pour choisir le soin qui vous convient.",
      image: "/images/editorial/facial-detail.jpg",
    },
    guide: {
      title: "bien choisir son soin du visage",
      intro: "Un soin réussi commence par une bonne discussion.",
      sections: [
        { title: "Dites ce que vous utilisez chez vous", content: "Vos produits habituels et vos préférences aident la personne qui vous reçoit à adapter le soin." },
        { title: "Gardez un moment calme ensuite", content: "Si vous le pouvez, évitez de réserver juste avant une soirée : vous profiterez mieux du soin et pourrez rester sans maquillage." },
      ],
    },
    proImage: "/images/editorial/pro-facial.jpg",
  },
  nails: {
    titlePrefix: "Réserver en ligne un rendez-vous",
    titleHighlight: "pour vos ongles.",
    searchPlaceholder: "Manucure, semi-permanent, nail art...",
    heroImage: "/images/heroes/hero-nails.jpg",
    story: {
      title: "L'art du détail,",
      highlight: "jusqu'au bout des doigts.",
      lead: "Une manucure soignée se joue au millimètre.",
      text: "Pose simple, couleur ou décor plus travaillé : chaque salon a son style. Leurs photos sont le meilleur moyen de choisir.",
      image: "/images/editorial/nails-detail.jpg",
    },
    guide: {
      title: "bien préparer sa manucure",
      intro: "De petites précisions font gagner du temps le jour même.",
      sections: [
        { title: "Signalez une ancienne pose", content: "Retirer un vernis semi-permanent ou un gel prend du temps. Prévenez le salon pour qu'il prévoie la bonne durée." },
        { title: "Choisissez votre idée à l'avance", content: "Pour un décor, apportez une photo : la personne pourra vous dire si la prestation réservée suffit." },
      ],
    },
    proImage: "/images/editorial/pro-nails.jpg",
  },
  barber: {
    titlePrefix: "Réserver en ligne",
    titleHighlight: "chez le barbier.",
    searchPlaceholder: "Taille de barbe, rasage, dégradé...",
    heroImage: "/images/heroes/hero-barber.jpg",
    story: {
      title: "La tradition du rasoir,",
      highlight: "le style d'aujourd'hui.",
      lead: "Serviette chaude, lame et ciseaux : des gestes anciens, un résultat actuel.",
      text: "Coupe, barbe ou les deux : comparez les formules et choisissez votre barbier dans l'équipe du salon.",
      image: "/images/editorial/barber-detail.jpg",
    },
    guide: {
      title: "bien préparer sa barbe ou sa coupe",
      intro: "Ce qu'il est utile de savoir avant de s'asseoir.",
      sections: [
        { title: "Laissez pousser quelques jours", content: "Avant une taille de barbe, un peu de longueur aide le barbier à voir les volumes et à tracer des contours nets." },
        { title: "Précisez la longueur voulue", content: "Une photo ou un numéro de sabot évite les surprises, surtout pour un dégradé." },
      ],
    },
    proImage: "/images/editorial/pro-barber.jpg",
  },
  massage: {
    titlePrefix: "Réserver en ligne",
    titleHighlight: "un massage ou un moment au spa.",
    searchPlaceholder: "Massage relaxant, pierres chaudes...",
    heroImage: "/images/heroes/hero-massage.jpg",
    story: {
      title: "L'apaisement des sens,",
      highlight: "une vraie pause.",
      lead: "Une lumière douce, une table chaude, et plus rien d'autre à faire.",
      text: "Doux ou plus appuyé, court ou long : les salons décrivent leurs massages pour vous aider à choisir celui qui vous fera du bien.",
      image: "/images/editorial/massage-detail.jpg",
    },
    guide: {
      title: "bien profiter de son massage",
      intro: "Quelques repères si c'est votre première fois.",
      sections: [
        { title: "Dites la pression que vous aimez", content: "Légère ou appuyée, vous pouvez le préciser au début et à tout moment pendant la séance." },
        { title: "Prévoyez un peu de marge", content: "Arrivez en avance et gardez un moment libre après : on profite mieux d'un massage quand on n'a pas à courir." },
      ],
    },
    proImage: "/images/editorial/pro-massage.jpg",
  },
  wellness: {
    ...DEFAULT_TEXT,
    titlePrefix: "Réserver en ligne",
    titleHighlight: "une parenthèse de bien-être.",
    searchPlaceholder: "Bain, sauna, rituel...",
    heroImage: "/images/heroes/hero-massage.jpg",
    story: {
      title: "Ralentir un instant,",
      highlight: "et souffler.",
      lead: "Des lieux pensés pour laisser le quotidien à la porte.",
      text: "Seul ou à deux, une heure ou une demi-journée : regardez les photos et les formules pour trouver votre pause.",
      image: "/images/editorial/massage-detail.jpg",
    },
    proImage: "/images/editorial/pro-massage.jpg",
  },
  home: {
    ...DEFAULT_TEXT,
    titlePrefix: "Réserver une prestation",
    titleHighlight: "chez vous.",
    searchPlaceholder: "Coiffure, manucure, massage à domicile...",
    heroImage: "/images/heroes/hero-home.jpg",
    story: {
      title: "Le confort de chez soi,",
      highlight: "le geste d'un professionnel.",
      lead: "Le professionnel vient à vous, avec son matériel.",
      text: "Chaque professionnel précise ses prestations, ses tarifs et ses horaires.",
      image: "/images/editorial/home-detail.jpg",
    },
    guide: {
      title: "bien préparer sa prestation à domicile",
      intro: "Un peu de place suffit.",
      sections: [
        { title: "Dégagez un espace", content: "Prévoyez un coin bien éclairé et une prise électrique à proximité." },
        { title: "Indiquez comment venir", content: "Code d'entrée, étage, stationnement : ces détails évitent les retards." },
      ],
    },
    proImage: "/images/editorial/pro-home.jpg",
  },
};

export const CATEGORY_TEXT_SLUGS = Object.keys(CATEGORY_TEXTS);
/** Un métier ajouté dans l'administration a tout de suite sa page, avec des textes neutres. */
export const categoryText = (slug: string, isHealth = false): CategoryText => CATEGORY_TEXTS[slug] ?? (isHealth ? HEALTH_TEXT : DEFAULT_TEXT);
