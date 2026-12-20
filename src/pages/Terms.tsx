import { LegalDocument } from './Legal';

// Conditions générales d'utilisation : textes dans les clés terms.s<n>_title / terms.s<n>_body.
const SECTIONS = Array.from({ length: 17 }, (_, i) => `s${i + 1}`);

export default function Terms() {
  return <LegalDocument prefix="terms" sections={SECTIONS} />;
}
