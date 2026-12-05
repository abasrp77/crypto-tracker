import prisma from "../../utils/prisma";
import {
  fetchTop150Live,
  getUtcDateDaysAgo,
  getUtcDateStr,
  type LiveMarketCoin,
} from "../../utils/marketScanner";

const STABLECOIN_IDS = new Set([
  "tether",
  "usd-coin",
  "dai",
  "first-digital-usd",
  "ethena-usde",
  "usds",
  "true-usd",
  "paypal-usd",
  "ripple-usd",
  "usd1-wlfi",
  "usdd",
  "frax",
  "paxos-standard",
  "gemini-dollar",
  "liquity-usd",
  "crvusd",
  "gho",
  "eurc",
  "tether-gold",
  "pax-gold",
]);

const STABLECOIN_SYMBOLS = new Set([
  "USDT",
  "USDC",
  "DAI",
  "FDUSD",
  "USDE",
  "USDS",
  "TUSD",
  "PYUSD",
  "RLUSD",
  "USD1",
  "USDD",
  "FRAX",
  "USDP",
  "GUSD",
  "LUSD",
  "CRVUSD",
  "GHO",
  "EURC",
  "USDG",
  "USDY",
  "USD0",
  "BUSD",
]);

export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const forceRefresh = query.force === "1";
  const todayStr = getUtcDateStr();
  const start30Str = getUtcDateDaysAgo(30);

  let liveCoins: LiveMarketCoin[] = [];
  let liveSource: "coingecko" | "database-fallback" = "coingecko";

  try {
    liveCoins = await fetchTop150Live(forceRefresh);
    } catch (error) {
      console.error("Live CoinGecko fetch failed in volcap, falling back to DB:", error);
      liveSource = "database-fallback";

      // Fallback: use the latest recorded date in Neon DB
      const latestRow = await prisma.marketDailyMetric.findFirst({
        orderBy: { date: "desc" },
        select: { date: true },
      });

      if (latestRow) {
        const rows = await prisma.marketDailyMetric.findMany({
          where: { date: latestRow.date },
          orderBy: { rank: "asc" },
          take: 150,
        });

        liveCoins = rows.map((r) => ({
          id: r.coingeckoId,
          symbol: r.symbol,
          name: r.name,
          image: r.image,
          rank: r.rank,
          currentPrice: r.priceUsd,
          marketCap: r.marketCapUsd,
          totalVolume24h: r.volume24hUsd,
          change24h: 0,
          change7d: null,
          change14d: null,
          change30d: null,
        }));
      }
    }

    if (!liveCoins.length) {
      throw createError({
        statusCode: 502,
        statusMessage: "Unable to load top 150 market data right now.",
      });
    }

    const ids = liveCoins.map((c) => c.id);
    const historicalRows = await prisma.marketDailyMetric.findMany({
      where: {
        coingeckoId: { in: ids },
        date: {
          gte: start30Str,
          lt: todayStr,
        },
      },
      select: {
        coingeckoId: true,
        date: true,
        marketCapUsd: true,
        volume24hUsd: true,
      },
      orderBy: { date: "desc" },
    });

    const historyByCoin = new Map<string, { d: string; v: number; m: number }[]>();
    for (const row of historicalRows) {
      if (row.marketCapUsd <= 0) continue;
      let arr = historyByCoin.get(row.coingeckoId);
      if (!arr) {
        arr = [];
        historyByCoin.set(row.coingeckoId, arr);
      }
      arr.push({
        d: row.date,
        v: row.volume24hUsd,
        m: row.marketCapUsd,
      });
    }

    let coinsWithMultiDay = 0;
    let coinsWithFull15d = 0;
    let coinsWithFull30d = 0;

    const coins = liveCoins.map((coin) => {
      const pastHistory = historyByCoin.get(coin.id) ?? [];
      const totalDaysStored = pastHistory.length + 1; // +1 for today live

      if (totalDaysStored >= 2) coinsWithMultiDay++;
      if (totalDaysStored >= 15) coinsWithFull15d++;
      if (totalDaysStored >= 28) coinsWithFull30d++;

      const isStablecoin =
        STABLECOIN_IDS.has(coin.id) || STABLECOIN_SYMBOLS.has(coin.symbol);

      return {
        id: coin.id,
        symbol: coin.symbol,
        name: coin.name,
        image: coin.image,
        rank: coin.rank,
        currentPrice: coin.currentPrice,
        marketCap: coin.marketCap,
        totalVolume24h: coin.totalVolume24h,
        change24h: coin.change24h,
        change7d: coin.change7d,
        change14d: coin.change14d,
        change30d: coin.change30d,
        isStablecoin,
        history: pastHistory,
      };
    });

    return {
      updatedAt: new Date().toISOString(),
      todayDate: todayStr,
      liveSource,
      historyCoverage: {
        coinsWithMultiDay,
        coinsWithFull15d,
        coinsWithFull30d,
        totalCoins: coins.length,
      },
      coins,
    };
});
