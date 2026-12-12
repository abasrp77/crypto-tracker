import prisma from "./prisma";
import {
  fetchTop100Live,
  getUtcDateDaysAgo,
  getUtcDateStr,
  type LiveMarketCoin,
} from "./marketScanner";

export const TRACKED_CEX_SLUGS = [
  "binance-cex",
  "okx",
  "bybit",
  "bitfinex",
  "robinhood",
  "gate",
  "bitget",
  "gemini",
  "mexc",
  "bitstamp",
  "htx",
  "deribit",
  "kucoin",
  "crypto-com",
  "poloniex",
  "bitkub",
  "hashkey-exchange",
  "bingx",
  "bitvavo",
  "indodax",
];

interface DefiLlamaTokenPoint {
  date: number; // unix seconds
  tokens?: Record<string, number>;
}

interface DefiLlamaProtocolResponse {
  tokens?: DefiLlamaTokenPoint[];
}

/**
 * Normalize raw DefiLlama protocol token snapshots into a map of:
 *   UTC date ('YYYY-MM-DD') -> UPPERCASE_SYMBOL -> token quantity
 * Keeps the latest timestamp if multiple snapshots exist for the same UTC day.
 */
function extractDailyReserveMap(
  points: DefiLlamaTokenPoint[],
  targetSymbols: Set<string>,
  minDateStr: string,
): Map<string, Map<string, number>> {
  const latestByDate = new Map<string, DefiLlamaTokenPoint>();

  for (const pt of points) {
    if (!pt?.date || !pt.tokens) continue;
    const dateStr = new Date(pt.date * 1000).toISOString().slice(0, 10);
    if (dateStr < minDateStr) continue;
    const existing = latestByDate.get(dateStr);
    if (!existing || pt.date > existing.date) {
      latestByDate.set(dateStr, pt);
    }
  }

  const result = new Map<string, Map<string, number>>();
  for (const [dateStr, pt] of latestByDate.entries()) {
    const symMap = new Map<string, number>();
    for (const [rawKey, rawVal] of Object.entries(pt.tokens || {})) {
      const val = Number(rawVal);
      if (!Number.isFinite(val) || val <= 0) continue;
      const upper = rawKey.toUpperCase();
      if (!targetSymbols.has(upper)) continue;
      symMap.set(upper, (symMap.get(upper) ?? 0) + val);
    }
    if (symMap.size > 0) {
      result.set(dateStr, symMap);
    }
  }

  return result;
}

function daysBetweenDates(a: string, b: string): number {
  const tA = Date.parse(`${a}T00:00:00Z`);
  const tB = Date.parse(`${b}T00:00:00Z`);
  return Math.round((tB - tA) / 86_400_000);
}

/**
 * Sync the last `daysBack` days (default 75) of CEX reserves, inflows, and outflows
 * from DefiLlama's public CEX reserve endpoints into `CoinExchangeFlowDaily`.
 * Designed to run in GitHub Actions cron or local CLI (outside Netlify's 10s request cap).
 */
export async function syncExchangeFlowsFromDefiLlama(options?: {
  daysBack?: number;
  liveCoins?: LiveMarketCoin[];
}): Promise<{
  exchangesLoaded: number;
  coinsMatched: number;
  rowsUpserted: number;
}> {
  const daysBack = options?.daysBack ?? 75;
  const coins = options?.liveCoins ?? (await fetchTop100Live());
  // Fetch +2 extra days before window start so the first day in window has a valid previous day
  const fetchSinceStr = getUtcDateDaysAgo(daysBack + 2);
  const storeSinceStr = getUtcDateDaysAgo(daysBack);
  const cutoffPruneStr = getUtcDateDaysAgo(90);

  const coinsBySymbol = new Map<string, LiveMarketCoin[]>();
  const targetSymbols = new Set<string>();
  for (const coin of coins) {
    const sym = coin.symbol.toUpperCase();
    targetSymbols.add(sym);
    const arr = coinsBySymbol.get(sym) ?? [];
    arr.push(coin);
    coinsBySymbol.set(sym, arr);
  }

  // Per coinId -> date -> accumulators
  const dailyAgg = new Map<
    string,
    Map<
      string,
      {
        reserveTokens: number;
        inflowTokens: number;
        outflowTokens: number;
        exchangeCount: number;
      }
    >
  >();

  let exchangesLoaded = 0;

  // Fetch CEXes in small parallel batches of 4 to stay polite and fast
  for (let i = 0; i < TRACKED_CEX_SLUGS.length; i += 4) {
    const batch = TRACKED_CEX_SLUGS.slice(i, i + 4);
    const responses = await Promise.all(
      batch.map(async (slug) => {
        try {
          const data = await $fetch<DefiLlamaProtocolResponse>(
            `https://api.llama.fi/protocol/${slug}`,
            { timeout: 60000, retry: 2, retryDelay: 1500 },
          );
          return { slug, points: data?.tokens ?? [] };
        } catch (err) {
          console.error(`DefiLlama fetch error for ${slug}:`, err);
          return { slug, points: [] };
        }
      }),
    );

    for (const { points } of responses) {
      if (!points.length) continue;
      exchangesLoaded++;

      const dateMap = extractDailyReserveMap(points, targetSymbols, fetchSinceStr);
      const sortedDates = Array.from(dateMap.keys()).sort();

      for (const [sym, coinList] of coinsBySymbol.entries()) {
        // Only map unique symbols cleanly (take top-ranked coin if duplicate ticker)
        const coin = coinList[0]!;
        let prevDate: string | null = null;
        let prevQty = 0;

        for (const dateStr of sortedDates) {
          const qty = dateMap.get(dateStr)?.get(sym) ?? 0;

          // Reject obvious ticker collisions (e.g., an unrelated token whose qty * price > 125% of Market Cap)
          if (
            qty > 0 &&
            coin.currentPrice > 0 &&
            coin.marketCap > 0 &&
            qty * coin.currentPrice > coin.marketCap * 1.25
          ) {
            continue;
          }

          if (dateStr >= storeSinceStr && qty > 0) {
            let coinMap = dailyAgg.get(coin.id);
            if (!coinMap) {
              coinMap = new Map();
              dailyAgg.set(coin.id, coinMap);
            }
            const entry = coinMap.get(dateStr) ?? {
              reserveTokens: 0,
              inflowTokens: 0,
              outflowTokens: 0,
              exchangeCount: 0,
            };
            entry.reserveTokens += qty;

            // Compute flow only across consecutive days where both days have tracked balance
            if (prevDate && prevQty > 0 && daysBetweenDates(prevDate, dateStr) <= 2) {
              const delta = qty - prevQty;
              // Guard against artificial wallet-onboarding jumps (>35% of total circulating supply in 1 day)
              const deltaUsd = Math.abs(delta) * coin.currentPrice;
              const isArtifact =
                coin.marketCap > 0 && deltaUsd > coin.marketCap * 0.35;

              if (!isArtifact) {
                if (delta > 0) entry.inflowTokens += delta;
                else if (delta < 0) entry.outflowTokens += Math.abs(delta);
                entry.exchangeCount += 1;
              }
            }

            coinMap.set(dateStr, entry);
          }

          if (qty > 0) {
            prevDate = dateStr;
            prevQty = qty;
          } else {
            prevDate = null;
            prevQty = 0;
          }
        }
      }
    }
  }

  const rowsToInsert: {
    coingeckoId: string;
    symbol: string;
    name: string;
    date: string;
    reserveTokens: number;
    inflowTokens: number;
    outflowTokens: number;
    exchangeCount: number;
  }[] = [];

  for (const coin of coins) {
    const coinMap = dailyAgg.get(coin.id);
    if (!coinMap) continue;
    for (const [dateStr, stats] of coinMap.entries()) {
      rowsToInsert.push({
        coingeckoId: coin.id,
        symbol: coin.symbol,
        name: coin.name,
        date: dateStr,
        reserveTokens: stats.reserveTokens,
        inflowTokens: stats.inflowTokens,
        outflowTokens: stats.outflowTokens,
        exchangeCount: stats.exchangeCount,
      });
    }
  }

  if (rowsToInsert.length > 0) {
    await prisma.$transaction([
      prisma.coinExchangeFlowDaily.deleteMany({
        where: {
          date: { gte: storeSinceStr },
          coingeckoId: { in: coins.map((c) => c.id) },
        },
      }),
      prisma.coinExchangeFlowDaily.createMany({
        data: rowsToInsert,
        skipDuplicates: true,
      }),
      prisma.coinExchangeFlowDaily.deleteMany({
        where: {
          date: { lt: cutoffPruneStr },
        },
      }),
    ]);
  }

  return {
    exchangesLoaded,
    coinsMatched: dailyAgg.size,
    rowsUpserted: rowsToInsert.length,
  };
}

/**
 * Lightweight daily sync of ONLY the last 3 days from top CEXes (for quick updates).
 */
export async function syncRecentExchangeFlows(
  liveCoins?: LiveMarketCoin[],
): Promise<{ exchangesLoaded: number; coinsMatched: number; rowsUpserted: number }> {
  return syncExchangeFlowsFromDefiLlama({ daysBack: 3, liveCoins });
}

export function getFlowWindowStartDate(days: number): string {
  return getUtcDateDaysAgo(days);
}

export function getFlowTodayDate(): string {
  return getUtcDateStr();
}
