import LegalShell from "./LegalShell";
import { LEGAL_UPDATED_AT } from "../content/legal/LegalParts";
import TerminosContent from "../content/legal/TerminosContent";

export default function Terminos() {
  return (
    <LegalShell
      badge="TÉRMINOS"
      title="Términos y Condiciones"
      updatedAt={LEGAL_UPDATED_AT}
    >
      <TerminosContent />
    </LegalShell>
  );
}
