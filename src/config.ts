

const env = import.meta.env;

export const CONTACT_EMAIL: string = env.VITE_CONTACT_EMAIL?.trim() ?? '';

export const LEGAL_CONTACT_EMAIL: string = env.VITE_LEGAL_CONTACT_EMAIL?.trim() ?? '';

export const LEGAL_RUC: string = env.VITE_LEGAL_RUC?.trim() ?? '';

export const LEGAL_ADDRESS: string = env.VITE_LEGAL_ADDRESS?.trim() ?? '';

export const WHATSAPP_NUMBER: string = env.VITE_WHATSAPP_NUMBER?.trim() ?? '';

export const WHATSAPP_LABEL: string = env.VITE_WHATSAPP_LABEL?.trim() ?? '';

export const YAPE_TITULAR: string = env.VITE_YAPE_TITULAR?.trim() || 'Johan Carrión';

export const DEFAULT_OWNER_EMAIL = 'carrionvegajohanedinson@gmail.com';

export const OWNER_EMAILS: string[] = [...new Set([DEFAULT_OWNER_EMAIL, ...parseEmails(env.VITE_OWNER_EMAILS)])];

export const ADMIN_EMAILS: string[] = [...new Set([DEFAULT_OWNER_EMAIL, ...parseEmails(env.VITE_ADMIN_EMAILS)])];

export const OWNER_EMAIL: string = parseEmails(env.VITE_OWNER_EMAILS)[0] ?? DEFAULT_OWNER_EMAIL;

export function parseEmails(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export const PLANES_ACTIVOS: boolean = env.VITE_PLANES_ACTIVOS === 'true';
