import prisma from "../../utils/prisma";
import {
  fetchTop100Live,
  getUtcDateDaysAgo,
  isStablecoinAsset,
  type LiveMarketCoin,
} from "../../utils/marketScanner";
import { TRACKED_CEX_SLUGS } from "../../utils/exchangeFlows";

export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const forceRefresh = query.force === "1";
  const start72Str = getUtcDateDaysAgo(72);

  let liveCoins: LiveMarketCoin[] = [];
  let liveSource: "coingecko" | "database-fallback" = "coingecko";

  try {
    liveCoins = await fetchTop100Live(forceRefresh);
  } catch (error) {
    console.error("Live CoinGecko fetch failed in flows, falling back to DB:", error);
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
  const flowRows = await prisma.coinExchangeFlowDaily.findMany({
    where: {
      coingeckoId: { in: ids },
      date: { gte: start72Str },
    },
    select: {
      coingeckoId: true,
      date: true,
      reserveTokens: true,
      inflowTokens: true,
      outflowTokens: true,
    },
    orderBy: { date: "desc" },
  });

  let latestFlowDate: string | null = null;
  const flowsByCoin = new Map<
    string,
    { d: string; i: number; o: number; r: number }[]
  >();

  for (const row of flowRows) {
    if (!latestFlowDate || row.date > latestFlowDate) {
      latestFlowDate = row.date;
    }
    let arr = flowsByCoin.get(row.coingeckoId);
    if (!arr) {
      arr = [];
      flowsByCoin.set(row.coingeckoId, arr);
    }
    arr.push({
      d: row.date,
      i: row.inflowTokens,
      o: row.outflowTokens,
      r: row.reserveTokens,
    });
  }

  let coinsWithFlowData = 0;
  const coins = liveCoins.map((coin) => {
    const history = flowsByCoin.get(coin.id) ?? [];
    if (history.length > 0) coinsWithFlowData++;

    return {
      id: coin.id,
      symbol: coin.symbol,
      name: coin.name,
      image: coin.image,
      rank: coin.rank,
      currentPrice: coin.currentPrice,
      marketCap: coin.marketCap,
      change24h: coin.change24h,
      change7d: coin.change7d,
      change14d: coin.change14d,
      change30d: coin.change30d,
      history,
    };
  });

  return {
    updatedAt: new Date().toISOString(),
    latestFlowDate,
    liveSource,
    coverage: {
      coinsWithFlowData,
      totalCoins: coins.length,
      trackedExchangesCount: TRACKED_CEX_SLUGS.length,
    },
    coins,
  };
});
