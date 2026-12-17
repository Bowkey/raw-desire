export const GIFT_CARD_BRANDS = [
  { id: "apple", label: "Apple / iTunes" },
  { id: "google-play", label: "Google Play" },
  { id: "amazon", label: "Amazon" },
  { id: "steam", label: "Steam" },
] as const;

export type GiftCardBrand = (typeof GIFT_CARD_BRANDS)[number]["id"];

export function isGiftCardBrand(value: unknown): value is GiftCardBrand {
  return typeof value === "string" && GIFT_CARD_BRANDS.some((brand) => brand.id === value);
}

export function getGiftCardBrandLabel(value: unknown) {
  return GIFT_CARD_BRANDS.find((brand) => brand.id === value)?.label ?? "Unknown gift card";
}
