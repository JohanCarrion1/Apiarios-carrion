import LegalShell from "./LegalShell";
import { LEGAL_UPDATED_AT } from "../content/legal/LegalParts";
import PrivacidadContent from "../content/legal/PrivacidadContent";

export default function Privacidad() {
  return (
    <LegalShell
      badge="PRIVACIDAD"
      title="Política de Privacidad"
      updatedAt={LEGAL_UPDATED_AT}
    >
      <PrivacidadContent />
    </LegalShell>
  );
}
