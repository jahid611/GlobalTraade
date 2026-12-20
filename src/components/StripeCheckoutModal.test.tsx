// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';

// Stripe.js ne doit être téléchargé qu'à l'ouverture d'un paiement : importer
// le modal (avec la fiche d'annonce, la page Formules…) n'ajoute aucun script.
describe('StripeCheckoutModal', () => {
  it("n'insère pas Stripe.js au simple chargement du module", async () => {
    await import('./StripeCheckoutModal');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(document.querySelector('script[src*="js.stripe.com"]')).toBeNull();
  });
});
