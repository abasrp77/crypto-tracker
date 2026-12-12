import prisma from "../../utils/prisma";
import { getUtcDateDaysAgo } from "../../utils/marketScanner";

interface FlowRowInput {
  coingeckoId: string;
  symbol: string;
  name: string;
  date: string;
  reserveTokens: number;
  inflowTokens: number;
  outflowTokens: number;
  exchangeCount: number;
}

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig();
  const authHeader = getHeader(event, "authorization");

  if (authHeader !== `Bearer ${config.cronSecret}`) {
    throw createError({ statusCode: 401, statusMessage: "Unauthorized" });
  }

  const body = await readBody<{ rows?: FlowRowInput[] }>(event);
  const rows = Array.isArray(body?.rows) ? body.rows : [];

  if (!rows.length) {
    return { success: true, rowsUpserted: 0 };
  }

  const validRows = rows.filter(
    (r) =>
      r.coingeckoId &&
      r.date &&
      Number.isFinite(r.reserveTokens) &&
      Number.isFinite(r.inflowTokens) &&
      Number.isFinite(r.outflowTokens),
  );

  const dates = Array.from(new Set(validRows.map((r) => r.date)));
  const coinIds = Array.from(new Set(validRows.map((r) => r.coingeckoId)));
  const cutoffPruneStr = getUtcDateDaysAgo(90);

  await prisma.$transaction([
    prisma.coinExchangeFlowDaily.deleteMany({
      where: {
        date: { in: dates },
        coingeckoId: { in: coinIds },
      },
    }),
    prisma.coinExchangeFlowDaily.createMany({
      data: validRows.map((r) => ({
        coingeckoId: r.coingeckoId,
        symbol: r.symbol,
        name: r.name,
        date: r.date,
        reserveTokens: r.reserveTokens,
        inflowTokens: r.inflowTokens,
        outflowTokens: r.outflowTokens,
        exchangeCount: Number(r.exchangeCount ?? 0),
      })),
      skipDuplicates: true,
    }),
    prisma.coinExchangeFlowDaily.deleteMany({
      where: {
        date: { lt: cutoffPruneStr },
      },
    }),
  ]);

  return {
    success: true,
    rowsUpserted: validRows.length,
    datesUpdated: dates.sort(),
  };
});
