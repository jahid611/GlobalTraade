import { LegalDocument } from './Legal';

// Politique de confidentialité : textes dans les clés privacy.s<n>_title / privacy.s<n>_body.
const SECTIONS = Array.from({ length: 12 }, (_, i) => `s${i + 1}`);

export default function Privacy() {
  return <LegalDocument prefix="privacy" sections={SECTIONS} />;
}
