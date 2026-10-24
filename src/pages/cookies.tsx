import LegalShell from "./LegalShell";
import { LEGAL_UPDATED_AT } from "../content/legal/LegalParts";
import CookiesContent from "../content/legal/CookiesContent";

export default function Cookies() {
  return (
    <LegalShell
      badge="COOKIES"
      title="Política de Cookies"
      updatedAt={LEGAL_UPDATED_AT}
    >
      <CookiesContent />
    </LegalShell>
  );
}
