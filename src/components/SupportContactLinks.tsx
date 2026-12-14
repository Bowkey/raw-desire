export interface SupportContactDetails {
  supportEmail?: string;
  supportTelegram?: string;
  supportWhatsApp?: string;
}

function getTelegramHref(value?: string) {
  const contact = value?.trim();
  if (!contact) return null;

  if (/^https:\/\//i.test(contact)) {
    try {
      const url = new URL(contact);
      if (url.protocol === "https:" && ["t.me", "telegram.me", "www.telegram.me"].includes(url.hostname.toLowerCase())) {
        return url.toString();
      }
    } catch {
      return null;
    }
    return null;
  }

  const username = contact.replace(/^@/, "");
  return /^[A-Za-z0-9_]{5,32}$/.test(username) ? `https://t.me/${username}` : null;
}

function getWhatsAppHref(value?: string) {
  const digits = value?.replace(/\D/g, "") ?? "";
  return digits.length >= 7 && digits.length <= 15 ? `https://wa.me/${digits}` : null;
}

export function SupportContactLinks({
  supportEmail,
  supportTelegram,
  supportWhatsApp,
}: SupportContactDetails) {
  const email = supportEmail?.trim();
  const telegramHref = getTelegramHref(supportTelegram);
  const whatsappHref = getWhatsAppHref(supportWhatsApp);

  if (!email && !telegramHref && !whatsappHref) return null;

  return (
    <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-muted-rose">
      {email && <a href={`mailto:${email}`} className="transition-colors hover:text-champagne">Email support</a>}
      {telegramHref && <a href={telegramHref} target="_blank" rel="noopener noreferrer" className="transition-colors hover:text-champagne">Telegram</a>}
      {whatsappHref && <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className="transition-colors hover:text-champagne">WhatsApp</a>}
    </div>
  );
}
