/** Erreur métier de la boutique, affichable telle quelle à l'utilisateur. */
export class ShopError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}
