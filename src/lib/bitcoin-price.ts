export interface BitcoinQuote {
  amount: string;
  usdAmount: number;
  usdRate: number;
  quotedAt: string;
}

async function getCoinbaseUsdRate() {
  const response = await fetch("https://api.coinbase.com/v2/prices/BTC-USD/spot", {
    cache: "no-store",
    signal: AbortSignal.timeout(4_000),
  });
  const data = await response.json() as { data?: { amount?: string } };
  const usdRate = Number(data.data?.amount);
  if (!response.ok || !Number.isFinite(usdRate) || usdRate <= 0) {
    throw new Error("Coinbase did not return a valid Bitcoin rate.");
  }
  return usdRate;
}

async function getKrakenUsdRate() {
  const response = await fetch("https://api.kraken.com/0/public/Ticker?pair=XBTUSD", {
    cache: "no-store",
    signal: AbortSignal.timeout(4_000),
  });
  const data = await response.json() as {
    error?: string[];
    result?: Record<string, { c?: string[] }>;
  };
  const usdRate = Number(Object.values(data.result ?? {})[0]?.c?.[0]);
  if (!response.ok || data.error?.length || !Number.isFinite(usdRate) || usdRate <= 0) {
    throw new Error("Kraken did not return a valid Bitcoin rate.");
  }
  return usdRate;
}

export async function getBitcoinQuote(usdAmount: number): Promise<BitcoinQuote> {
  if (!Number.isFinite(usdAmount) || usdAmount <= 0 || usdAmount > 100_000) {
    throw new Error("A valid USD booking amount is required for a Bitcoin quote.");
  }

  let usdRate: number;
  try {
    usdRate = await getCoinbaseUsdRate();
  } catch {
    try {
      usdRate = await getKrakenUsdRate();
    } catch {
      throw new Error("Live Bitcoin rates are temporarily unavailable. Please try again shortly.");
    }
  }

  const quotedAt = new Date();
  return {
    amount: (usdAmount / usdRate).toFixed(8),
    usdAmount: Math.round(usdAmount * 100) / 100,
    usdRate,
    quotedAt: quotedAt.toISOString(),
  };
}
