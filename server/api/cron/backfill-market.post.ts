import { backfillMissingMarketHistory } from "../../utils/marketScanner";

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig();
  const authHeader = getHeader(event, "authorization");

  if (authHeader !== `Bearer ${config.cronSecret}`) {
    throw createError({ statusCode: 401, statusMessage: "Unauthorized" });
  }

  const query = getQuery(event);
  const maxCoins = Math.min(Math.max(Number(query.limit ?? 20) || 20, 1), 40);
  const days = Math.min(Math.max(Number(query.days ?? 30) || 30, 5), 45);

  const result = await backfillMissingMarketHistory({ maxCoins, days });

  return {
    success: true,
    ...result,
  };
});
