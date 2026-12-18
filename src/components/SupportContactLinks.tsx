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
    <div className="flex flex-wrap gap-3 text-sm text-muted-rose">
      {email && <a href={`mailto:${email}`} className="group inline-flex items-center gap-2.5 rounded-full border silk-border bg-velvet/70 py-1.5 pl-1.5 pr-4 transition-all hover:-translate-y-0.5 hover:border-champagne/45 hover:text-champagne">
        <SupportIcon platform="email" />
        Email support
      </a>}
      {telegramHref && <a href={telegramHref} target="_blank" rel="noopener noreferrer" className="group inline-flex items-center gap-2.5 rounded-full border silk-border bg-velvet/70 py-1.5 pl-1.5 pr-4 transition-all hover:-translate-y-0.5 hover:border-champagne/45 hover:text-champagne">
        <SupportIcon platform="telegram" />
        Telegram
      </a>}
      {whatsappHref && <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className="group inline-flex items-center gap-2.5 rounded-full border silk-border bg-velvet/70 py-1.5 pl-1.5 pr-4 transition-all hover:-translate-y-0.5 hover:border-champagne/45 hover:text-champagne">
        <SupportIcon platform="whatsapp" />
        WhatsApp
      </a>}
    </div>
  );
}

function SupportIcon({ platform }: { platform: "email" | "telegram" | "whatsapp" }) {
  const styles = {
    email: "bg-champagne text-white",
    telegram: "bg-[#229ED9] text-white",
    whatsapp: "bg-[#25D366] text-white",
  }[platform];

  return (
    <span aria-hidden="true" className={`grid size-8 shrink-0 place-items-center rounded-full transition-transform group-hover:scale-105 ${styles}`}>
      <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" xmlns="http://www.w3.org/2000/svg">
        {platform === "email" && <>
          <rect x="3.25" y="5" width="17.5" height="14" rx="2.25" stroke="currentColor" strokeWidth="1.8" />
          <path d="m4.5 7 7.5 6 7.5-6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </>}
        {platform === "telegram" && <path
          fill="currentColor"
          d="m21.4 4.6-3.2 15c-.2 1.1-.8 1.4-1.7.9l-4.6-3.4-2.2 2.1c-.2.2-.4.4-.8.4l.3-4.7 8.6-7.8c.4-.4-.1-.6-.6-.2L6.5 13.7 2 12.3c-1-.3-1-1 .2-1.4l17.6-6.8c.9-.3 1.7.2 1.6.5Z"
        />}
        {platform === "whatsapp" && <>
          <path
            d="M19.2 4.8A9.8 9.8 0 0 0 3.8 16.6l-1.3 4.7 4.8-1.3A9.8 9.8 0 1 0 19.2 4.8Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M8.1 7.2c-.2-.4-.4-.4-.6-.4h-.5c-.2 0-.4.1-.6.3-.2.2-.8.8-.8 1.9s.8 2.2.9 2.3c.1.2 1.6 2.5 3.9 3.4.5.2 1 .4 1.3.4.5.2 1 .1 1.3.1.4-.1 1.3-.5 1.5-1.1.2-.5.2-1 .1-1.1-.1-.1-.2-.2-.5-.3l-1.7-.8c-.2-.1-.4-.1-.5.1-.2.3-.6.8-.8 1-.1.2-.3.2-.5.1-.2-.1-1-.4-1.9-1.2-.7-.6-1.2-1.4-1.3-1.6-.1-.2 0-.4.1-.5l.4-.4c.1-.1.2-.3.3-.4.1-.2 0-.3 0-.4L8.1 7.2Z"
            fill="currentColor"
          />
        </>}
      </svg>
    </span>
  );
}
