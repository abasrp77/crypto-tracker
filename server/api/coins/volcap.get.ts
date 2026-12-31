import prisma from "../../utils/prisma";
import {
  fetchTop100Live,
  getUtcDateDaysAgo,
  getUtcDateStr,
  isStablecoinAsset,
  type LiveMarketCoin,
} from "../../utils/marketScanner";

export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const forceRefresh = query.force === "1";
  const todayStr = getUtcDateStr();
  const start72Str = getUtcDateDaysAgo(72);

  let liveCoins: LiveMarketCoin[] = [];
  let liveSource: "coingecko" | "database-fallback" = "coingecko";

  try {
    liveCoins = await fetchTop100Live(forceRefresh);
  } catch (error) {
    console.error("Live CoinGecko fetch failed in volcap, falling back to DB:", error);
    liveSource = "database-fallback";

    const latestRow = await prisma.marketDailyMetric.findFirst({
      orderBy: { date: "desc" },
      select: { date: true },
    });

    if (latestRow) {
      const rows = await prisma.marketDailyMetric.findMany({
        where: { date: latestRow.date },
        orderBy: { rank: "asc" },
        take: 140,
      });

      liveCoins = rows
        .map((r) => ({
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
        }))
        .filter((c) => !isStablecoinAsset(c) && c.marketCap > 0)
        .slice(0, 100);
    }
  }

  if (!liveCoins.length) {
    throw createError({
      statusCode: 502,
      statusMessage: "Unable to load top 100 market data right now.",
    });
  }

  const ids = liveCoins.map((c) => c.id);
  const historicalRows = await prisma.marketDailyMetric.findMany({
    where: {
      coingeckoId: { in: ids },
      date: {
        gte: start72Str,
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
  let coinsWithFull70d = 0;

  const coins = liveCoins.map((coin) => {
    const pastHistory = historyByCoin.get(coin.id) ?? [];
    const totalDaysStored = pastHistory.length + 1;

    if (totalDaysStored >= 2) coinsWithMultiDay++;
    if (totalDaysStored >= 15) coinsWithFull15d++;
    if (totalDaysStored >= 28) coinsWithFull30d++;
    if (totalDaysStored >= 68) coinsWithFull70d++;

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
      coinsWithFull70d,
      totalCoins: coins.length,
    },
    coins,
  };
});
