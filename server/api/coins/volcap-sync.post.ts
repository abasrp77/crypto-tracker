import { backfillMissingMarketHistory } from "../../utils/marketScanner";

let lastSyncTimestamp = 0;
const COOLDOWN_MS = 15000;

export default defineEventHandler(async (event) => {
  const now = Date.now();
  const elapsed = now - lastSyncTimestamp;

  if (elapsed < COOLDOWN_MS) {
    return {
      cooldown: true,
      waitSeconds: Math.ceil((COOLDOWN_MS - elapsed) / 1000),
      filled: 0,
      attempted: 0,
      remainingMissing: null,
      rateLimited: false,
    };
  }

  lastSyncTimestamp = now;

  const query = getQuery(event);
  const requested = Number(query.limit ?? 10);
  const maxCoins = Math.min(Math.max(Number.isFinite(requested) ? requested : 10, 1), 15);

  const result = await backfillMissingMarketHistory({
    maxCoins,
    days: 30,
  });

  return {
    cooldown: false,
    ...result,
  };
});
