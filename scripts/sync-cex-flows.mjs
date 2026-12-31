// Standalone runner executed by GitHub Actions to compute recent CEX flows from DefiLlama
// and ingest compact aggregated rows into Neon PostgreSQL via /api/cron/ingest-flows.

const TRACKED_CEX_SLUGS = [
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

const STABLECOIN_IDS = new Set([
  "tether", "usd-coin", "usds", "ethena-usde", "dai", "ripple-usd",
  "global-dollar", "ondo-us-dollar-yield", "paypal-usd",
  "spiko-amundi-overnight-swap-fund-eur", "usd1-wlfi",
  "blackrock-usd-institutional-digital-liquidity-fund", "united-stables",
  "open-usd", "falcon-finance", "usdd", "bfusd", "usdgo", "gho",
  "usual-usd", "euro-coin", "true-usd", "sofiusd", "re-protocol-reusd",
  "first-digital-usd", "apxusd", "frax", "liquity-usd", "crvusd",
  "paxos-standard", "gemini-dollar", "binance-usd", "tether-gold", "pax-gold",
]);

const STABLECOIN_SYMBOLS = new Set([
  "USDT", "USDC", "USDS", "USDE", "DAI", "RLUSD", "USDG", "USDY",
  "PYUSD", "EURSAFO", "USD1", "BUIDL", "U", "OUSD", "USDF", "USDD",
  "BFUSD", "USDGO", "GHO", "USD0", "EURC", "TUSD", "SOFID", "REUSD",
  "FDUSD", "APXUSD", "FRAX", "LUSD", "CRVUSD", "USDP", "GUSD", "BUSD",
  "XAUT", "PAXG",
]);

function isStablecoinAsset(c) {
  const sym = c.symbol.toUpperCase();
  const idLower = c.id.toLowerCase();
  if (STABLECOIN_IDS.has(idLower) || STABLECOIN_SYMBOLS.has(sym)) return true;
  const price = Number(c.current_price ?? 0);
  if (price >= 0.88 && price <= 1.25 && (sym.includes("USD") || sym.includes("EUR"))) {
    return true;
  }
  return false;
}

function daysAgo(n) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

function daysBetween(a, b) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

async function fetchJson(url, timeoutMs = 65000) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
      if (r.ok) return await r.json();
      console.warn(`HTTP ${r.status} for ${url} (attempt ${attempt})`);
    } catch (e) {
      console.warn(`Fetch error for ${url} (attempt ${attempt}): ${e.message}`);
    }
  }
  return null;
}

async function main() {
  const appUrl = (process.env.APP_URL || "").replace(/\/+$/, "");
  const cronSecret = process.env.CRON_SECRET || "";
  if (!appUrl || !cronSecret) {
    throw new Error("Missing APP_URL or CRON_SECRET environment variable.");
  }

  const rawCoins = await fetchJson(
    "https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=160&page=1&sparkline=false",
    20000,
  );
  if (!Array.isArray(rawCoins)) {
    throw new Error("Failed to fetch top coins from CoinGecko.");
  }

  const coins = [];
  for (const c of rawCoins) {
    if (!isStablecoinAsset(c) && Number(c.market_cap ?? 0) > 0) {
      coins.push({
        id: c.id,
        symbol: c.symbol.toUpperCase(),
        name: c.name,
        currentPrice: Number(c.current_price ?? 0),
        marketCap: Number(c.market_cap ?? 0),
      });
      if (coins.length >= 100) break;
    }
  }

  const daysBack = Number(process.env.FLOW_DAYS_BACK || 5);
  const fetchSinceStr = daysAgo(daysBack + 2);
  const storeSinceStr = daysAgo(daysBack);

  const coinsBySymbol = new Map();
  const targetSymbols = new Set();
  for (const coin of coins) {
    targetSymbols.add(coin.symbol);
    const arr = coinsBySymbol.get(coin.symbol) ?? [];
    arr.push(coin);
    coinsBySymbol.set(coin.symbol, arr);
  }

  const dailyAgg = new Map();
  let exchangesLoaded = 0;

  for (let i = 0; i < TRACKED_CEX_SLUGS.length; i += 2) {
    const batch = TRACKED_CEX_SLUGS.slice(i, i + 2);
    const results = await Promise.all(
      batch.map(async (slug) => {
        const json = await fetchJson(`https://api.llama.fi/protocol/${slug}`, 65000);
        return { slug, points: json?.tokens ?? [] };
      }),
    );

    for (const { points } of results) {
      if (!points.length) continue;
      exchangesLoaded++;

      const latestByDate = new Map();
      for (const pt of points) {
        if (!pt?.date || !pt.tokens) continue;
        const dateStr = new Date(pt.date * 1000).toISOString().slice(0, 10);
        if (dateStr < fetchSinceStr) continue;
        const ex = latestByDate.get(dateStr);
        if (!ex || pt.date > ex.date) latestByDate.set(dateStr, pt);
      }

      const dateMap = new Map();
      for (const [dateStr, pt] of latestByDate.entries()) {
        const symMap = new Map();
        for (const [k, v] of Object.entries(pt.tokens || {})) {
          const val = Number(v);
          const upper = k.toUpperCase();
          if (Number.isFinite(val) && val > 0 && targetSymbols.has(upper)) {
            symMap.set(upper, (symMap.get(upper) ?? 0) + val);
          }
        }
        if (symMap.size) dateMap.set(dateStr, symMap);
      }

      const sortedDates = Array.from(dateMap.keys()).sort();
      for (const [sym, coinList] of coinsBySymbol.entries()) {
        const coin = coinList[0];
        let prevDate = null;
        let prevQty = 0;

        for (const dateStr of sortedDates) {
          const qty = dateMap.get(dateStr)?.get(sym) ?? 0;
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

            if (prevDate && prevQty > 0 && daysBetween(prevDate, dateStr) <= 2) {
              const delta = qty - prevQty;
              const deltaUsd = Math.abs(delta) * coin.currentPrice;
              const isArtifact = coin.marketCap > 0 && deltaUsd > coin.marketCap * 0.35;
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

  const rows = [];
  for (const coin of coins) {
    const coinMap = dailyAgg.get(coin.id);
    if (!coinMap) continue;
    for (const [dateStr, stats] of coinMap.entries()) {
      rows.push({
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

  console.log(`Exchanges loaded: ${exchangesLoaded}/${TRACKED_CEX_SLUGS.length} | Aggregated rows: ${rows.length}`);

  const ingestRes = await fetch(`${appUrl}/api/cron/ingest-flows`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cronSecret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ rows }),
  });

  const bodyText = await ingestRes.text();
  console.log(`Ingest status: ${ingestRes.status} | Body: ${bodyText}`);
  if (!ingestRes.ok) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
