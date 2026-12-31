import prisma from "./prisma";

export interface LiveMarketCoin {
  id: string;
  symbol: string;
  name: string;
  image: string | null;
  rank: number;
  currentPrice: number;
  marketCap: number;
  totalVolume24h: number;
  change24h: number;
  change7d: number | null;
  change14d: number | null;
  change30d: number | null;
}

interface CoinGeckoMarketRow {
  id: string;
  symbol: string;
  name: string;
  image?: string;
  market_cap_rank?: number;
  current_price?: number;
  market_cap?: number;
  total_volume?: number;
  price_change_percentage_24h?: number;
  price_change_percentage_7d_in_currency?: number | null;
  price_change_percentage_14d_in_currency?: number | null;
  price_change_percentage_30d_in_currency?: number | null;
}

interface CoinPaprikaTicker {
  id: string;
  symbol: string;
  name: string;
  rank: number;
  quotes?: {
    USD?: {
      price?: number;
    };
  };
}

interface CoinPaprikaHistoricalRow {
  timestamp: string;
  price: number;
  volume_24h: number;
  market_cap: number;
}

const STABLECOIN_IDS = new Set([
  "tether",
  "usd-coin",
  "usds",
  "ethena-usde",
  "dai",
  "ripple-usd",
  "global-dollar",
  "ondo-us-dollar-yield",
  "paypal-usd",
  "spiko-amundi-overnight-swap-fund-eur",
  "usd1-wlfi",
  "blackrock-usd-institutional-digital-liquidity-fund",
  "united-stables",
  "open-usd",
  "falcon-finance",
  "usdd",
  "bfusd",
  "usdgo",
  "gho",
  "usual-usd",
  "euro-coin",
  "true-usd",
  "sofiusd",
  "re-protocol-reusd",
  "first-digital-usd",
  "apxusd",
  "frax",
  "liquity-usd",
  "crvusd",
  "paxos-standard",
  "gemini-dollar",
  "binance-usd",
  "tether-gold",
  "pax-gold",
]);

const STABLECOIN_SYMBOLS = new Set([
  "USDT",
  "USDC",
  "USDS",
  "USDE",
  "DAI",
  "RLUSD",
  "USDG",
  "USDY",
  "PYUSD",
  "EURSAFO",
  "USD1",
  "BUIDL",
  "U",
  "OUSD",
  "USDF",
  "USDD",
  "BFUSD",
  "USDGO",
  "GHO",
  "USD0",
  "EURC",
  "TUSD",
  "SOFID",
  "REUSD",
  "FDUSD",
  "APXUSD",
  "FRAX",
  "LUSD",
  "CRVUSD",
  "USDP",
  "GUSD",
  "BUSD",
  "XAUT",
  "PAXG",
]);

export function isStablecoinAsset(coin: {
  id: string;
  symbol: string;
  name: string;
  currentPrice: number;
}): boolean {
  const sym = coin.symbol.toUpperCase();
  const idLower = coin.id.toLowerCase();
  if (STABLECOIN_IDS.has(idLower) || STABLECOIN_SYMBOLS.has(sym)) {
    return true;
  }
  // Catch newly launched ~$1 USD/EUR pegged stablecoins or tokenized treasury funds
  const nearPeg = coin.currentPrice >= 0.88 && coin.currentPrice <= 1.25;
  if (nearPeg && (sym.includes("USD") || sym.includes("EUR"))) {
    return true;
  }
  return false;
}

function getCoinGeckoHeaders(): Record<string, string> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const apiKey = process.env.COINGECKO_API_KEY;
  if (apiKey) {
    headers["x-cg-demo-api-key"] = apiKey;
  }
  return headers;
}

export function getUtcDateStr(date = new Date()): string {
  return date.toISOString().split("T")[0]!;
}

export function getUtcDateDaysAgo(daysAgo: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - daysAgo);
  return getUtcDateStr(d);
}

let liveCache: { data: LiveMarketCoin[]; expiresAt: number } | null = null;
const LIVE_CACHE_TTL_MS = 180_000; // 3 minutes

/**
 * Fetch live top 100 non-stablecoin cryptocurrencies sorted by Market Cap from CoinGecko (cached for 3 mins).
 */
export async function fetchTop100Live(forceRefresh = false): Promise<LiveMarketCoin[]> {
  const now = Date.now();
  if (!forceRefresh && liveCache && now < liveCache.expiresAt) {
    return liveCache.data;
  }

  const data = await $fetch<CoinGeckoMarketRow[]>(
    "https://api.coingecko.com/api/v3/coins/markets",
    {
      params: {
        vs_currency: "usd",
        order: "market_cap_desc",
        per_page: 160,
        page: 1,
        sparkline: false,
        price_change_percentage: "24h,7d,14d,30d",
      },
      headers: getCoinGeckoHeaders(),
      timeout: 10000,
    },
  );

  const mapped: LiveMarketCoin[] = [];
  for (let index = 0; index < data.length; index++) {
    const coin = data[index]!;
    const item: LiveMarketCoin = {
      id: coin.id,
      symbol: coin.symbol.toUpperCase(),
      name: coin.name,
      image: coin.image || null,
      rank: coin.market_cap_rank ?? index + 1,
      currentPrice: Number(coin.current_price ?? 0),
      marketCap: Number(coin.market_cap ?? 0),
      totalVolume24h: Number(coin.total_volume ?? 0),
      change24h: Number(coin.price_change_percentage_24h ?? 0),
      change7d:
        typeof coin.price_change_percentage_7d_in_currency === "number"
          ? coin.price_change_percentage_7d_in_currency
          : null,
      change14d:
        typeof coin.price_change_percentage_14d_in_currency === "number"
          ? coin.price_change_percentage_14d_in_currency
          : null,
      change30d:
        typeof coin.price_change_percentage_30d_in_currency === "number"
          ? coin.price_change_percentage_30d_in_currency
          : null,
    };

    if (!isStablecoinAsset(item) && item.marketCap > 0) {
      mapped.push(item);
      if (mapped.length >= 100) break;
    }
  }

  liveCache = {
    data: mapped,
    expiresAt: now + LIVE_CACHE_TTL_MS,
  };

  return mapped;
}

/**
 * Save or refresh today's snapshot for the top 100 non-stablecoins in Neon PostgreSQL and prune >90d history.
 */
export async function syncTodayTop100Metrics(coins?: LiveMarketCoin[]): Promise<number> {
  const list = coins ?? (await fetchTop100Live());
  const validCoins = list.filter((c) => c.id && c.marketCap > 0);
  if (!validCoins.length) return 0;

  const todayStr = getUtcDateStr();
  const cutoffStr = getUtcDateDaysAgo(90);

  await prisma.$transaction([
    prisma.marketDailyMetric.deleteMany({
      where: {
        date: todayStr,
        coingeckoId: { in: validCoins.map((c) => c.id) },
      },
    }),
    prisma.marketDailyMetric.createMany({
      data: validCoins.map((c) => ({
        coingeckoId: c.id,
        symbol: c.symbol,
        name: c.name,
        image: c.image,
        rank: c.rank,
        date: todayStr,
        priceUsd: c.currentPrice,
        marketCapUsd: c.marketCap,
        volume24hUsd: c.totalVolume24h,
      })),
      skipDuplicates: true,
    }),
    prisma.marketDailyMetric.deleteMany({
      where: {
        date: { lt: cutoffStr },
      },
    }),
  ]);

  return validCoins.length;
}

function normalizeName(str: string): string {
  return str.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function matchCoinPaprikaTicker(
  coin: LiveMarketCoin,
  cpTickers: CoinPaprikaTicker[],
): CoinPaprikaTicker | null {
  const candidates = cpTickers.filter(
    (t) => t.symbol.toUpperCase() === coin.symbol.toUpperCase(),
  );
  if (!candidates.length) return null;

  const cgNormName = normalizeName(coin.name);
  const cgNormId = normalizeName(coin.id);

  let best: CoinPaprikaTicker | null = null;
  let bestScore = -1;

  for (const cand of candidates) {
    const cpPrice = cand.quotes?.USD?.price ?? 0;
    if (coin.currentPrice > 0 && cpPrice > 0) {
      const priceDiff = Math.abs(cpPrice - coin.currentPrice) / coin.currentPrice;
      if (priceDiff > 0.25) continue;
    }

    let score = 0;
    const cpNormName = normalizeName(cand.name);
    if (cpNormName === cgNormName) score += 100;
    if (normalizeName(cand.id).includes(cgNormId)) score += 50;
    score += Math.max(0, 30 - Math.abs((cand.rank || 999) - coin.rank));

    if (score > bestScore) {
      bestScore = score;
      best = cand;
    }
  }

  return best;
}

async function fetchHistoryFromCoinPaprika(
  cpTicker: CoinPaprikaTicker,
  days: number,
): Promise<{ date: string; priceUsd: number; marketCapUsd: number; volume24hUsd: number }[]> {
  const start = getUtcDateDaysAgo(days);
  const rows = await $fetch<CoinPaprikaHistoricalRow[]>(
    `https://api.coinpaprika.com/v1/tickers/${cpTicker.id}/historical`,
    {
      params: { start, interval: "1d" },
      timeout: 8000,
    },
  );

  const todayStr = getUtcDateStr();
  const byDate = new Map<
    string,
    { date: string; priceUsd: number; marketCapUsd: number; volume24hUsd: number }
  >();

  for (const row of rows) {
    const date = row.timestamp?.slice(0, 10);
    if (!date || date >= todayStr) continue;
    if (row.market_cap > 0 && row.volume_24h >= 0) {
      byDate.set(date, {
        date,
        priceUsd: Number(row.price ?? 0),
        marketCapUsd: Number(row.market_cap ?? 0),
        volume24hUsd: Number(row.volume_24h ?? 0),
      });
    }
  }

  return Array.from(byDate.values());
}

async function fetchHistoryFromCoinGecko(
  coin: LiveMarketCoin,
  days: number,
): Promise<{ date: string; priceUsd: number; marketCapUsd: number; volume24hUsd: number }[]> {
  const chart = await $fetch<{
    prices?: [number, number][];
    market_caps?: [number, number][];
    total_volumes?: [number, number][];
  }>(`https://api.coingecko.com/api/v3/coins/${coin.id}/market_chart`, {
    params: {
      vs_currency: "usd",
      days,
      interval: "daily",
    },
    headers: getCoinGeckoHeaders(),
    timeout: 8000,
  });

  const todayStr = getUtcDateStr();
  const priceByDate = new Map<string, number>();
  const mcapByDate = new Map<string, number>();
  const volByDate = new Map<string, number>();

  for (const [ts, val] of chart.prices ?? []) {
    const date = new Date(ts).toISOString().slice(0, 10);
    if (date < todayStr) priceByDate.set(date, val);
  }
  for (const [ts, val] of chart.market_caps ?? []) {
    const date = new Date(ts).toISOString().slice(0, 10);
    if (date < todayStr) mcapByDate.set(date, val);
  }
  for (const [ts, val] of chart.total_volumes ?? []) {
    const date = new Date(ts).toISOString().slice(0, 10);
    if (date < todayStr) volByDate.set(date, val);
  }

  const results: {
    date: string;
    priceUsd: number;
    marketCapUsd: number;
    volume24hUsd: number;
  }[] = [];

  for (const [date, marketCapUsd] of mcapByDate.entries()) {
    const volume24hUsd = volByDate.get(date);
    if (marketCapUsd > 0 && typeof volume24hUsd === "number") {
      results.push({
        date,
        priceUsd: priceByDate.get(date) ?? 0,
        marketCapUsd,
        volume24hUsd,
      });
    }
  }

  return results;
}

/**
 * Incrementally backfill up to `maxCoins` top-100 coins that have <65 days of stored history.
 * Designed to stay well under serverless 10s timeouts and upstream API rate limits.
 */
export async function backfillMissingMarketHistory(options?: {
  maxCoins?: number;
  days?: number;
  liveCoins?: LiveMarketCoin[];
}): Promise<{
  filled: number;
  attempted: number;
  remainingMissing: number;
  rateLimited: boolean;
}> {
  const maxCoins = options?.maxCoins ?? 12;
  const days = options?.days ?? 75;
  const coins = options?.liveCoins ?? (await fetchTop100Live());

  await syncTodayTop100Metrics(coins);

  const windowStart = getUtcDateDaysAgo(days);
  const existingCounts = await prisma.marketDailyMetric.groupBy({
    by: ["coingeckoId"],
    where: {
      coingeckoId: { in: coins.map((c) => c.id) },
      date: { gte: windowStart },
    },
    _count: { date: true },
  });

  const countMap = new Map<string, number>();
  for (const row of existingCounts) {
    countMap.set(row.coingeckoId, row._count.date);
  }

  const missingCoins = coins
    .filter((c) => (countMap.get(c.id) ?? 0) < 65)
    .sort((a, b) => a.rank - b.rank);

  if (!missingCoins.length) {
    return {
      filled: 0,
      attempted: 0,
      remainingMissing: 0,
      rateLimited: false,
    };
  }

  const batch = missingCoins.slice(0, maxCoins);
  let cpTickers: CoinPaprikaTicker[] = [];
  let cpBlocked = false;
  let cgBlocked = false;

  try {
    cpTickers = await $fetch<CoinPaprikaTicker[]>(
      "https://api.coinpaprika.com/v1/tickers?limit=350",
      { timeout: 8000 },
    );
  } catch {
    cpBlocked = true;
  }

  let filled = 0;
  let attempted = 0;
  let cgAttempts = 0;
  const startedAt = Date.now();

  for (const coin of batch) {
    if (cpBlocked && cgBlocked) break;
    if (Date.now() - startedAt > 6500) break;
    attempted++;

    let historyRows: {
      date: string;
      priceUsd: number;
      marketCapUsd: number;
      volume24hUsd: number;
    }[] = [];

    if (!cpBlocked && cpTickers.length > 0) {
      const cpMatch = matchCoinPaprikaTicker(coin, cpTickers);
      if (cpMatch) {
        try {
          historyRows = await fetchHistoryFromCoinPaprika(cpMatch, days);
        } catch (err: any) {
          const status = err?.statusCode || err?.response?.status;
          if (status === 402 || status === 429) {
            cpBlocked = true;
          }
        }
      }
    }

    if (!historyRows.length && !cgBlocked && cgAttempts < 4) {
      cgAttempts++;
      try {
        historyRows = await fetchHistoryFromCoinGecko(coin, days);
      } catch (err: any) {
        const status = err?.statusCode || err?.response?.status;
        if (status === 429) {
          cgBlocked = true;
        }
      }
    }

    if (historyRows.length > 0) {
      await prisma.marketDailyMetric.createMany({
        data: historyRows.map((h) => ({
          coingeckoId: coin.id,
          symbol: coin.symbol,
          name: coin.name,
          image: coin.image,
          rank: coin.rank,
          date: h.date,
          priceUsd: h.priceUsd,
          marketCapUsd: h.marketCapUsd,
          volume24hUsd: h.volume24hUsd,
        })),
        skipDuplicates: true,
      });
      filled++;
    }
  }

  return {
    filled,
    attempted,
    remainingMissing: Math.max(0, missingCoins.length - filled),
    rateLimited: cpBlocked && cgBlocked,
  };
}
