import prisma from "./prisma";
import {
  getUtcDateDaysAgo,
  getUtcDateStr,
  isStablecoinAsset,
  type LiveMarketCoin,
} from "./marketScanner";

interface CoinGeckoExtendedRow {
  id: string;
  symbol: string;
  name: string;
  image?: string;
  market_cap_rank?: number;
  current_price?: number;
  market_cap?: number;
  fully_diluted_valuation?: number | null;
  total_volume?: number;
  price_change_percentage_24h?: number;
  price_change_percentage_7d_in_currency?: number | null;
  price_change_percentage_14d_in_currency?: number | null;
  price_change_percentage_30d_in_currency?: number | null;
}

export interface AlphaMarketCoin extends LiveMarketCoin {
  fdv: number | null;
}

interface DefiLlamaRawProtocol {
  name: string;
  slug?: string;
  symbol?: string;
  gecko_id?: string | null;
  parentProtocol?: string | null;
  category?: string;
  tvl?: number | null;
  mcap?: number | null;
  change_1d?: number | null;
  change_7d?: number | null;
  chains?: string[];
}

interface DefiLlamaFeeRow {
  name?: string;
  displayName?: string;
  module?: string;
  parentProtocol?: string | null;
  category?: string;
  total24h?: number | null;
  total7d?: number | null;
  total30d?: number | null;
  change_7d?: number | null;
  change_1m?: number | null;
}

export interface DefiFundamentalItem {
  key: string;
  name: string;
  symbol: string;
  geckoId: string | null;
  image: string | null;
  category: string;
  tvl: number;
  tvlChange1d: number;
  tvlChange7d: number;
  mcap: number | null;
  fdv: number | null;
  mcapToTvl: number | null;
  fdvToTvl: number | null;
  priceUsd: number | null;
  priceChange7d: number | null;
  priceChange30d: number | null;
  rev24h: number | null;
  rev7d: number | null;
  rev30d: number | null;
  revChange7d: number | null;
  chainsCount: number;
  isBridgeOrStakingTrap: boolean;
  isPositiveDivergence: boolean;
  isHiddenGem: boolean;
}

let cg250Cache: { data: AlphaMarketCoin[]; expiresAt: number } | null = null;
const CG250_CACHE_MS = 5 * 60_000; // 5 minutes as requested

let defiCache: {
  fundamentals: DefiFundamentalItem[];
  expiresAt: number;
} | null = null;
const DEFI_CACHE_MS = 15 * 60_000; // 15 minutes as requested

function getCoinGeckoHeaders(): Record<string, string> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const apiKey = process.env.COINGECKO_API_KEY;
  if (apiKey) headers["x-cg-demo-api-key"] = apiKey;
  return headers;
}

export async function fetchTop250Extended(
  forceRefresh = false,
): Promise<AlphaMarketCoin[]> {
  const now = Date.now();
  if (!forceRefresh && cg250Cache && now < cg250Cache.expiresAt) {
    return cg250Cache.data;
  }

  const rows = await $fetch<CoinGeckoExtendedRow[]>(
    "https://api.coingecko.com/api/v3/coins/markets",
    {
      params: {
        vs_currency: "usd",
        order: "market_cap_desc",
        per_page: 250,
        page: 1,
        sparkline: false,
        price_change_percentage: "24h,7d,14d,30d",
      },
      headers: getCoinGeckoHeaders(),
      timeout: 12000,
    },
  );

  const mapped: AlphaMarketCoin[] = rows.map((coin, index) => ({
    id: coin.id,
    symbol: coin.symbol.toUpperCase(),
    name: coin.name,
    image: coin.image || null,
    rank: coin.market_cap_rank ?? index + 1,
    currentPrice: Number(coin.current_price ?? 0),
    marketCap: Number(coin.market_cap ?? 0),
    fdv:
      typeof coin.fully_diluted_valuation === "number"
        ? coin.fully_diluted_valuation
        : null,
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
  }));

  cg250Cache = { data: mapped, expiresAt: now + CG250_CACHE_MS };
  return mapped;
}

function cleanParentDisplayName(parentId: string, fallbackName: string): string {
  const slug = parentId.replace(/^parent#/, "");
  if (!slug) return fallbackName;
  return slug
    .split("-")
    .map((w) => (w.length ? w[0]!.toUpperCase() + w.slice(1) : w))
    .join(" ");
}

const DISTORTION_CATEGORIES = new Set(["Bridge", "Staking Pool", "Cross Chain"]);

export async function fetchDefiLlamaFundamentals(
  cgCoins: AlphaMarketCoin[],
  forceRefresh = false,
): Promise<DefiFundamentalItem[]> {
  const now = Date.now();
  if (!forceRefresh && defiCache && now < defiCache.expiresAt) {
    return defiCache.fundamentals;
  }

  const [protocolsRes, revenueRes] = await Promise.allSettled([
    $fetch<DefiLlamaRawProtocol[]>("https://api.llama.fi/protocols", {
      timeout: 20000,
    }),
    $fetch<{ protocols?: DefiLlamaFeeRow[] }>(
      "https://api.llama.fi/overview/fees?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true&dataType=dailyRevenue",
      { timeout: 20000 },
    ),
  ]);

  const rawProtocols =
    protocolsRes.status === "fulfilled" && Array.isArray(protocolsRes.value)
      ? protocolsRes.value
      : [];
  const rawRevenues =
    revenueRes.status === "fulfilled" && Array.isArray(revenueRes.value?.protocols)
      ? revenueRes.value.protocols
      : [];

  // Index CoinGecko lookup maps
  const cgById = new Map<string, AlphaMarketCoin>();
  const cgBySymbol = new Map<string, AlphaMarketCoin>();
  for (const c of cgCoins) {
    cgById.set(c.id.toLowerCase(), c);
    if (!cgBySymbol.has(c.symbol)) {
      cgBySymbol.set(c.symbol, c);
    }
  }

  // Aggregate Revenue by parentProtocol or normalized name/module
  const revByKey = new Map<
    string,
    { rev24h: number; rev7d: number; rev30d: number; change7dWeighted: number; weight: number }
  >();
  for (const r of rawRevenues) {
    const key = (r.parentProtocol || r.module || r.name || "").toLowerCase();
    if (!key) continue;
    const rev24h = Number(r.total24h ?? 0);
    const rev7d = Number(r.total7d ?? 0);
    const rev30d = Number(r.total30d ?? 0);
    const ch7 = Number(r.change_7d ?? 0);
    const cur = revByKey.get(key) ?? {
      rev24h: 0,
      rev7d: 0,
      rev30d: 0,
      change7dWeighted: 0,
      weight: 0,
    };
    cur.rev24h += Number.isFinite(rev24h) ? rev24h : 0;
    cur.rev7d += Number.isFinite(rev7d) ? rev7d : 0;
    cur.rev30d += Number.isFinite(rev30d) ? rev30d : 0;
    if (Number.isFinite(ch7) && rev7d > 0) {
      cur.change7dWeighted += ch7 * rev7d;
      cur.weight += rev7d;
    }
    revByKey.set(key, cur);
  }

  // Group DefiLlama protocols by parentProtocol (or gecko_id / slug) so Aave V2+V3 merge cleanly
  interface GroupAcc {
    key: string;
    name: string;
    symbol: string;
    geckoId: string | null;
    category: string;
    maxSubTvl: number;
    tvl: number;
    dlMcap: number;
    ch1dWeighted: number;
    ch7dWeighted: number;
    chains: Set<string>;
    isParent: boolean;
  }

  const groups = new Map<string, GroupAcc>();

  for (const p of rawProtocols) {
    if (p.category === "CEX" || !p.symbol || p.symbol === "-") continue;
    const tvl = Number(p.tvl ?? 0);
    if (!Number.isFinite(tvl) || tvl <= 0) continue;

    const sym = p.symbol.toUpperCase();
    const key = (p.parentProtocol || p.gecko_id || p.slug || p.name).toLowerCase();
    const existing = groups.get(key);
    const ch1 = Number.isFinite(Number(p.change_1d)) ? Number(p.change_1d) : 0;
    const ch7 = Number.isFinite(Number(p.change_7d)) ? Number(p.change_7d) : 0;

    if (!existing) {
      const displayName = p.parentProtocol
        ? cleanParentDisplayName(p.parentProtocol, p.name)
        : p.name;
      groups.set(key, {
        key,
        name: displayName,
        symbol: sym,
        geckoId: p.gecko_id || null,
        category: p.category || "DeFi",
        maxSubTvl: tvl,
        tvl,
        dlMcap: Number(p.mcap ?? 0),
        ch1dWeighted: ch1 * tvl,
        ch7dWeighted: ch7 * tvl,
        chains: new Set(p.chains ?? []),
        isParent: Boolean(p.parentProtocol),
      });
    } else {
      existing.tvl += tvl;
      existing.ch1dWeighted += ch1 * tvl;
      existing.ch7dWeighted += ch7 * tvl;
      if (!existing.geckoId && p.gecko_id) existing.geckoId = p.gecko_id;
      if (Number(p.mcap ?? 0) > existing.dlMcap) {
        existing.dlMcap = Number(p.mcap ?? 0);
      }
      if (tvl > existing.maxSubTvl) {
        existing.maxSubTvl = tvl;
        existing.category = p.category || existing.category;
        existing.symbol = sym;
      }
      for (const ch of p.chains ?? []) existing.chains.add(ch);
    }
  }

  const fundamentals: DefiFundamentalItem[] = [];

  for (const g of groups.values()) {
    if (g.tvl < 50_000_000) continue; // Requirement: TVL >= $50M

    const parentSlug = g.key.replace(/^parent#/, "");
    const cgMatch =
      (g.geckoId ? cgById.get(g.geckoId.toLowerCase()) : undefined) ||
      cgById.get(parentSlug) ||
      cgBySymbol.get(g.symbol);

    // Exclude stablecoins and gold-pegged tokens
    if (
      isStablecoinAsset({
        id: cgMatch?.id || g.geckoId || g.key,
        symbol: g.symbol,
        name: g.name,
        currentPrice: cgMatch?.currentPrice ?? 0,
      })
    ) {
      continue;
    }

    const mcap = cgMatch?.marketCap || (g.dlMcap > 0 ? g.dlMcap : null);
    if (!mcap || mcap <= 0) continue; // Tradable token with known Market Cap

    const fdv = cgMatch?.fdv ?? null;
    const tvlChange1d = g.tvl > 0 ? g.ch1dWeighted / g.tvl : 0;
    const tvlChange7d = g.tvl > 0 ? g.ch7dWeighted / g.tvl : 0;
    const mcapToTvl = g.tvl > 0 ? mcap / g.tvl : null;
    const fdvToTvl = fdv && g.tvl > 0 ? fdv / g.tvl : null;

    const revMatch = revByKey.get(g.key) || revByKey.get(parentSlug);
    const rev24h = revMatch ? revMatch.rev24h : null;
    const rev7d = revMatch ? revMatch.rev7d : null;
    const rev30d = revMatch ? revMatch.rev30d : null;
    const revChange7d =
      revMatch && revMatch.weight > 0
        ? revMatch.change7dWeighted / revMatch.weight
        : null;

    const priceChange7d = cgMatch?.change7d ?? null;
    const isBridgeOrStakingTrap = DISTORTION_CATEGORIES.has(g.category);

    // Positive divergence: TVL or Revenue growing while price lagged/flat (<= +5%)
    const isPositiveDivergence =
      (tvlChange7d > 2 || (revChange7d !== null && revChange7d > 5)) &&
      (priceChange7d === null || priceChange7d <= 5);

    const isHiddenGem =
      mcapToTvl !== null &&
      mcapToTvl > 0 &&
      mcapToTvl < 1.5 &&
      tvlChange7d > 0 &&
      !isBridgeOrStakingTrap;

    fundamentals.push({
      key: g.key,
      name: g.name,
      symbol: g.symbol,
      geckoId: cgMatch?.id || g.geckoId || null,
      image: cgMatch?.image || null,
      category: g.category,
      tvl: g.tvl,
      tvlChange1d,
      tvlChange7d,
      mcap,
      fdv,
      mcapToTvl,
      fdvToTvl,
      priceUsd: cgMatch?.currentPrice ?? null,
      priceChange7d,
      priceChange30d: cgMatch?.change30d ?? null,
      rev24h,
      rev7d,
      rev30d,
      revChange7d,
      chainsCount: g.chains.size,
      isBridgeOrStakingTrap,
      isPositiveDivergence,
      isHiddenGem,
    });
  }

  fundamentals.sort((a, b) => b.tvl - a.tvl);
  defiCache = { fundamentals, expiresAt: now + DEFI_CACHE_MS };
  return fundamentals;
}

export interface AlphaCoinSummary {
  id: string;
  symbol: string;
  name: string;
  image: string | null;
  rank: number;
  currentPrice: number;
  marketCap: number;
  totalVolume24h: number;
  change7d: number | null;
  change14d: number | null;
  change30d: number | null;
  rs7d: number | null;
  rs14d: number | null;
  rs30d: number | null;
  rsStatus: "Accumulation / Strong" | "Early Strength" | "Neutral" | "Lagging BTC";
  pctAboveBtcLow30d: number | null;
  btcRatioHistoryDays: number;
  netOutflow14dPct: number | null;
  totalFlow14dPct: number | null;
  outflowDays14d: number;
  volMcap24hPct: number;
  volSpike14d: number;
  defi: {
    category: string;
    tvl: number;
    tvlChange7d: number;
    mcapToTvl: number | null;
    rev30d: number | null;
    revChange7d: number | null;
    isPositiveDivergence: boolean;
    isBridgeOrStakingTrap: boolean;
  } | null;
  alphaScore: number;
  techOnChainScore: number;
  stars: number;
  features: { key: string; label: string; tone: "green" | "blue" | "amber" | "purple" }[];
}

export async function buildAlphaPayload(forceRefresh = false) {
  const start30Str = getUtcDateDaysAgo(30);
  const start14Str = getUtcDateDaysAgo(14);
  const todayStr = getUtcDateStr();

  let cg250: AlphaMarketCoin[] = [];
  try {
    cg250 = await fetchTop250Extended(forceRefresh);
  } catch (err) {
    console.error("CoinGecko 250 fetch failed in alpha:", err);
    const latestRow = await prisma.marketDailyMetric.findFirst({
      orderBy: { date: "desc" },
      select: { date: true },
    });
    if (latestRow) {
      const dbRows = await prisma.marketDailyMetric.findMany({
        where: { date: latestRow.date },
        orderBy: { rank: "asc" },
        take: 140,
      });
      cg250 = dbRows.map((r) => ({
        id: r.coingeckoId,
        symbol: r.symbol,
        name: r.name,
        image: r.image,
        rank: r.rank,
        currentPrice: r.priceUsd,
        marketCap: r.marketCapUsd,
        fdv: null,
        totalVolume24h: r.volume24hUsd,
        change24h: 0,
        change7d: null,
        change14d: null,
        change30d: null,
      }));
    }
  }

  const top100 = cg250
    .filter((c) => !isStablecoinAsset(c) && c.marketCap > 0)
    .slice(0, 100);

  const btc = cg250.find((c) => c.id === "bitcoin") ?? null;
  const top100Ids = Array.from(new Set([...top100.map((c) => c.id), "bitcoin"]));

  const [marketHistRows, flowHistRows, defiFundamentals] = await Promise.all([
    prisma.marketDailyMetric.findMany({
      where: {
        coingeckoId: { in: top100Ids },
        date: { gte: start30Str },
      },
      select: {
        coingeckoId: true,
        date: true,
        priceUsd: true,
        marketCapUsd: true,
        volume24hUsd: true,
      },
      orderBy: { date: "asc" },
    }),
    prisma.coinExchangeFlowDaily.findMany({
      where: {
        coingeckoId: { in: top100.map((c) => c.id) },
        date: { gte: start14Str },
      },
      select: {
        coingeckoId: true,
        date: true,
        inflowTokens: true,
        outflowTokens: true,
      },
    }),
    fetchDefiLlamaFundamentals(cg250, forceRefresh),
  ]);

  // Index BTC daily prices by date
  const btcPriceByDate = new Map<string, number>();
  for (const r of marketHistRows) {
    if (r.coingeckoId === "bitcoin" && r.priceUsd > 0) {
      btcPriceByDate.set(r.date, r.priceUsd);
    }
  }

  // Group daily market metrics by coin
  const marketByCoin = new Map<
    string,
    { date: string; price: number; mcap: number; vol: number }[]
  >();
  for (const r of marketHistRows) {
    const arr = marketByCoin.get(r.coingeckoId) ?? [];
    arr.push({
      date: r.date,
      price: r.priceUsd,
      mcap: r.marketCapUsd,
      vol: r.volume24hUsd,
    });
    marketByCoin.set(r.coingeckoId, arr);
  }

  // Group 14d CEX flows by coin
  const flowByCoin = new Map<
    string,
    { inflowTokens: number; outflowTokens: number; outflowDays: number; days: number }
  >();
  for (const r of flowHistRows) {
    const cur = flowByCoin.get(r.coingeckoId) ?? {
      inflowTokens: 0,
      outflowTokens: 0,
      outflowDays: 0,
      days: 0,
    };
    cur.inflowTokens += r.inflowTokens;
    cur.outflowTokens += r.outflowTokens;
    if (r.outflowTokens > r.inflowTokens) cur.outflowDays++;
    cur.days++;
    flowByCoin.set(r.coingeckoId, cur);
  }

  // Map DefiLlama fundamentals by geckoId or symbol
  const defiById = new Map<string, DefiFundamentalItem>();
  const defiBySymbol = new Map<string, DefiFundamentalItem>();
  for (const d of defiFundamentals) {
    if (d.geckoId && !defiById.has(d.geckoId.toLowerCase())) {
      defiById.set(d.geckoId.toLowerCase(), d);
    }
    if (!defiBySymbol.has(d.symbol)) {
      defiBySymbol.set(d.symbol, d);
    }
  }

  const btcCh7 = btc?.change7d ?? null;
  const btcCh14 = btc?.change14d ?? null;
  const btcCh30 = btc?.change30d ?? null;
  const btcPrice = btc?.currentPrice ?? 0;

  const alphaCoins: AlphaCoinSummary[] = top100.map((coin) => {
    const rs7d =
      coin.change7d !== null && btcCh7 !== null ? coin.change7d - btcCh7 : null;
    const rs14d =
      coin.change14d !== null && btcCh14 !== null ? coin.change14d - btcCh14 : null;
    const rs30d =
      coin.change30d !== null && btcCh30 !== null ? coin.change30d - btcCh30 : null;

    let rsStatus: AlphaCoinSummary["rsStatus"] = "Lagging BTC";
    if (rs14d !== null && rs30d !== null && rs14d > 0 && rs30d > 0) {
      rsStatus = "Accumulation / Strong";
    } else if (rs7d !== null && rs7d > 0) {
      rsStatus = "Early Strength";
    } else if (
      (rs7d !== null && rs7d > -2) ||
      (rs14d !== null && rs14d > -2)
    ) {
      rsStatus = "Neutral";
    }

    // Distance above 30d ALT/BTC Low
    const mRows = marketByCoin.get(coin.id) ?? [];
    let minRatio = Infinity;
    let ratioDays = 0;
    for (const row of mRows) {
      const bPrice = btcPriceByDate.get(row.date);
      if (row.price > 0 && bPrice && bPrice > 0) {
        const ratio = row.price / bPrice;
        if (ratio < minRatio) minRatio = ratio;
        ratioDays++;
      }
    }
    const currentBtcRatio =
      coin.currentPrice > 0 && btcPrice > 0 ? coin.currentPrice / btcPrice : 0;
    if (currentBtcRatio > 0 && currentBtcRatio < minRatio) {
      minRatio = currentBtcRatio;
    }
    const pctAboveBtcLow30d =
      currentBtcRatio > 0 && minRatio < Infinity && minRatio > 0
        ? ((currentBtcRatio - minRatio) / minRatio) * 100
        : null;

    // 14d Volume Spike & 24h Turnover
    const volMcap24hPct =
      coin.marketCap > 0 ? (coin.totalVolume24h / coin.marketCap) * 100 : 0;
    const recent14VolRatios: number[] = [];
    for (const row of mRows) {
      if (row.date >= start14Str && row.date < todayStr && row.mcap > 0) {
        recent14VolRatios.push((row.vol / row.mcap) * 100);
      }
    }
    if (volMcap24hPct > 0) recent14VolRatios.push(volMcap24hPct);
    const avg14dRatio =
      recent14VolRatios.length > 0
        ? recent14VolRatios.reduce((a, b) => a + b, 0) / recent14VolRatios.length
        : volMcap24hPct;
    const volSpike14d = avg14dRatio > 0 ? volMcap24hPct / avg14dRatio : 1;

    // 14d CEX Flows
    const fl = flowByCoin.get(coin.id);
    const netOutflow14dPct =
      fl && fl.days > 0 && coin.marketCap > 0
        ? (((fl.outflowTokens - fl.inflowTokens) * coin.currentPrice) /
            coin.marketCap) *
          100
        : null;
    const totalFlow14dPct =
      fl && fl.days > 0 && coin.marketCap > 0
        ? (((fl.outflowTokens + fl.inflowTokens) * coin.currentPrice) /
            coin.marketCap) *
          100
        : null;
    const outflowDays14d = fl?.outflowDays ?? 0;

    // DefiLlama Fundamentals match
    const defiMatch = defiById.get(coin.id.toLowerCase()) || defiBySymbol.get(coin.symbol);

    // ===== 100-Point Scoring Model =====
    let techOnChainScore = 0;
    let defiScore = 0;
    const features: AlphaCoinSummary["features"] = [];

    // 1. RS vs BTC (35 pts max)
    if (rs7d !== null && rs7d > 0) {
      techOnChainScore += 10;
    }
    if (rs14d !== null && rs14d > 0) {
      techOnChainScore += 10;
    }
    if (rs30d !== null && rs30d > 0) {
      techOnChainScore += 10;
    }
    if (rs14d !== null && rs30d !== null && rs14d > 0 && rs30d > 0) {
      features.push({ key: "rs_strong", label: "RS Strong", tone: "green" });
    } else if (rs7d !== null && rs7d > 0) {
      features.push({ key: "rs_early", label: "Early RS 7d", tone: "blue" });
    }

    if (pctAboveBtcLow30d !== null && coin.id !== "bitcoin") {
      if (pctAboveBtcLow30d >= 2 && pctAboveBtcLow30d <= 35) {
        techOnChainScore += 5;
        features.push({ key: "btc_low", label: "Near 30d BTC Low", tone: "blue" });
      } else if (pctAboveBtcLow30d >= 0 && pctAboveBtcLow30d < 2) {
        techOnChainScore += 3;
      }
    }

    // 2. CEX Flows (25 pts max)
    if (netOutflow14dPct !== null && netOutflow14dPct > 0) {
      if (netOutflow14dPct >= 1.0) techOnChainScore += 15;
      else if (netOutflow14dPct >= 0.25) techOnChainScore += 10;
      else techOnChainScore += 6;
      features.push({ key: "cex_outflow", label: "CEX Net Outflow", tone: "green" });
    }
    if (outflowDays14d >= 8 || (totalFlow14dPct !== null && totalFlow14dPct >= 2.0)) {
      techOnChainScore += 10;
      if (!features.some((f) => f.key === "cex_outflow")) {
        features.push({ key: "cex_active", label: "Active CEX Flow", tone: "amber" });
      }
    }

    // 3. Volume Momentum (20 pts max)
    if (volSpike14d >= 1.6) {
      techOnChainScore += 10;
      features.push({ key: "vol_spike", label: `Vol Spike ${volSpike14d.toFixed(1)}x`, tone: "amber" });
    } else if (volSpike14d >= 1.25) {
      techOnChainScore += 6;
      features.push({ key: "vol_spike", label: `Vol Spike ${volSpike14d.toFixed(1)}x`, tone: "amber" });
    }

    if (volMcap24hPct >= 8) {
      techOnChainScore += 10;
      features.push({ key: "high_turnover", label: "High Vol/MCap", tone: "blue" });
    } else if (volMcap24hPct >= 4) {
      techOnChainScore += 6;
    }

    // 4. Fundamentals (20 pts max)
    if (defiMatch) {
      if (defiMatch.isPositiveDivergence) {
        defiScore += 10;
        features.push({ key: "tvl_div", label: "TVL/Rev Divergence", tone: "purple" });
      }
      if (
        defiMatch.mcapToTvl !== null &&
        defiMatch.mcapToTvl < 1.5 &&
        !defiMatch.isBridgeOrStakingTrap
      ) {
        defiScore += 10;
        features.push({ key: "cheap_mcap_tvl", label: "Mcap/TVL < 1.5", tone: "purple" });
      } else if (
        defiMatch.rev30d !== null &&
        defiMatch.rev30d >= 500_000 &&
        (defiMatch.revChange7d ?? 0) > 0
      ) {
        defiScore += 6;
        features.push({ key: "rev_growth", label: "Revenue Growth", tone: "purple" });
      }
    }

    const alphaScore = Math.min(100, techOnChainScore + defiScore);
    const stars =
      alphaScore >= 70
        ? 5
        : alphaScore >= 55
          ? 4
          : alphaScore >= 40
            ? 3
            : alphaScore >= 25
              ? 2
              : 1;

    return {
      id: coin.id,
      symbol: coin.symbol,
      name: coin.name,
      image: coin.image,
      rank: coin.rank,
      currentPrice: coin.currentPrice,
      marketCap: coin.marketCap,
      totalVolume24h: coin.totalVolume24h,
      change7d: coin.change7d,
      change14d: coin.change14d,
      change30d: coin.change30d,
      rs7d,
      rs14d,
      rs30d,
      rsStatus,
      pctAboveBtcLow30d,
      btcRatioHistoryDays: ratioDays,
      netOutflow14dPct,
      totalFlow14dPct,
      outflowDays14d,
      volMcap24hPct,
      volSpike14d,
      defi: defiMatch
        ? {
            category: defiMatch.category,
            tvl: defiMatch.tvl,
            tvlChange7d: defiMatch.tvlChange7d,
            mcapToTvl: defiMatch.mcapToTvl,
            rev30d: defiMatch.rev30d,
            revChange7d: defiMatch.revChange7d,
            isPositiveDivergence: defiMatch.isPositiveDivergence,
            isBridgeOrStakingTrap: defiMatch.isBridgeOrStakingTrap,
          }
        : null,
      alphaScore,
      techOnChainScore,
      stars,
      features,
    };
  });

  alphaCoins.sort((a, b) => b.alphaScore - a.alphaScore);

  return {
    updatedAt: new Date().toISOString(),
    btcBenchmarks: btc
      ? {
          price: btc.currentPrice,
          change7d: btc.change7d,
          change14d: btc.change14d,
          change30d: btc.change30d,
        }
      : null,
    alphaCoins,
    defiFundamentals,
  };
}
