export interface BitcoinQuote {
  amount: string;
  usdAmount: number;
  usdRate: number;
  quotedAt: string;
  expiresAt: string;
}

export async function getBitcoinQuote(usdAmount: number): Promise<BitcoinQuote> {
  if (!Number.isFinite(usdAmount) || usdAmount <= 0 || usdAmount > 100_000) {
    throw new Error("A valid USD booking amount is required for a Bitcoin quote.");
  }
  const response = await fetch("https://api.coinbase.com/v2/prices/BTC-USD/spot", {
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
  const data = await response.json() as { data?: { amount?: string } };
  const usdRate = Number(data.data?.amount);
  if (!response.ok || !Number.isFinite(usdRate) || usdRate <= 0) {
    throw new Error("A live Bitcoin exchange rate is currently unavailable. Try again shortly.");
  }
  const quotedAt = new Date();
  return {
    amount: (usdAmount / usdRate).toFixed(8),
    usdAmount: Math.round(usdAmount * 100) / 100,
    usdRate,
    quotedAt: quotedAt.toISOString(),
    expiresAt: new Date(quotedAt.getTime() + 15 * 60 * 1000).toISOString(),
  };
}
