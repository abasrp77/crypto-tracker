<template>
  <div class="min-h-screen bg-dark-900 text-slate-100 font-sans selection:bg-primary/30 pb-16">
    <!-- Subtle ambient top glow -->
    <div class="fixed inset-x-0 top-0 h-72 bg-gradient-to-b from-primary/10 via-blue-500/5 to-transparent pointer-events-none -z-10" />

    <div class="mx-auto max-w-7xl px-3.5 sm:px-6 lg:px-8 pt-5 sm:pt-8 space-y-5 sm:space-y-6">
      <!-- Header -->
      <header class="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-dark-600/80 pb-5">
        <div>
          <div class="flex items-center gap-2.5">
            <div class="w-9 h-9 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center text-primary shadow-sm">
              <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
              </svg>
            </div>
            <div>
              <h1 class="text-lg sm:text-2xl font-bold tracking-tight text-white flex items-center gap-2">
                <span>Top 150 Vol / MCap Radar</span>
                <span class="px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                  Live
                </span>
              </h1>
              <p class="text-xs text-slate-400 mt-0.5">
                Top 150 cryptocurrencies ranked by Trading Volume to Market Cap ratio over a {{ selectedDays }}-day window
              </p>
            </div>
          </div>
        </div>

        <!-- Actions & Coverage Status -->
        <div class="flex flex-wrap items-center gap-2.5">
          <div
            v-if="data"
            class="px-3 py-1.5 rounded-xl bg-dark-800 border border-dark-600 text-[11px] font-mono text-slate-300 flex items-center gap-2"
            title="Number of top 150 coins with multi-day history stored in Neon DB"
          >
            <span
              class="w-2 h-2 rounded-full"
              :class="data.historyCoverage.coinsWithFull15d >= 140 ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'"
            />
            <span>
              History:
              <strong class="text-white">{{ data.historyCoverage.coinsWithFull15d }}</strong>/{{ data.historyCoverage.totalCoins }} (15d+)
            </span>
          </div>

          <button
            v-if="data && data.historyCoverage.coinsWithFull15d < data.historyCoverage.totalCoins"
            type="button"
            :disabled="isSyncing"
            @click="syncHistoryBatch"
            class="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-medium transition flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <svg
              class="w-3.5 h-3.5"
              :class="{ 'animate-spin': isSyncing }"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            <span>{{ isSyncing ? "Syncing batch..." : "Sync +10 Coins History" }}</span>
          </button>

          <button
            type="button"
            :disabled="pending || isRefreshingLive"
            @click="forceRefresh"
            class="px-3 py-1.5 rounded-xl bg-dark-800 hover:bg-dark-700 border border-dark-600 text-slate-200 text-xs font-medium transition flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <svg
              class="w-3.5 h-3.5"
              :class="{ 'animate-spin': pending || isRefreshingLive }"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            <span>Refresh</span>
          </button>
        </div>
      </header>

      <!-- Sync feedback banner -->
      <div
        v-if="syncMessage"
        class="px-4 py-2.5 rounded-xl bg-primary/10 border border-primary/30 text-xs text-primary-light flex items-center justify-between gap-3"
      >
        <span>{{ syncMessage }}</span>
        <button @click="syncMessage = ''" class="text-slate-400 hover:text-white text-xs cursor-pointer">
          ✕
        </button>
      </div>

      <!-- Summary KPI Cards -->
      <section v-if="computedCoins.length" class="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div class="bg-dark-800/90 border border-dark-600 rounded-2xl p-4 flex items-center justify-between gap-3">
          <div class="min-w-0">
            <div class="text-[11px] uppercase tracking-wider text-slate-400 font-mono">
              #1 Vol / MCap ({{ selectedDays }}d Avg)
            </div>
            <div class="mt-1 flex items-center gap-2">
              <img
                v-if="topRatioCoin?.image"
                :src="topRatioCoin.image"
                :alt="topRatioCoin.symbol"
                class="w-5 h-5 rounded-full shrink-0"
              />
              <span class="font-bold text-white truncate">{{ topRatioCoin?.name }}</span>
              <span class="text-xs font-mono text-slate-400">{{ topRatioCoin?.symbol }}</span>
            </div>
          </div>
          <div class="text-right shrink-0">
            <div class="text-lg font-bold font-mono text-emerald-400">
              {{ topRatioCoin ? formatPct(topRatioCoin.avgDailyRatioPct) : "—" }}
            </div>
            <div class="text-[11px] text-slate-400 font-mono">
              / day
            </div>
          </div>
        </div>

        <div class="bg-dark-800/90 border border-dark-600 rounded-2xl p-4 flex items-center justify-between gap-3">
          <div class="min-w-0">
            <div class="text-[11px] uppercase tracking-wider text-slate-400 font-mono">
              Hottest 24h Volume Spike
            </div>
            <div class="mt-1 flex items-center gap-2">
              <img
                v-if="topSpikeCoin?.image"
                :src="topSpikeCoin.image"
                :alt="topSpikeCoin.symbol"
                class="w-5 h-5 rounded-full shrink-0"
              />
              <span class="font-bold text-white truncate">{{ topSpikeCoin?.name }}</span>
              <span class="text-xs font-mono text-slate-400">{{ topSpikeCoin?.symbol }}</span>
            </div>
          </div>
          <div class="text-right shrink-0">
            <div class="text-lg font-bold font-mono text-primary-light">
              {{ topSpikeCoin ? `${topSpikeCoin.spikeMultiplier.toFixed(2)}x` : "—" }}
            </div>
            <div class="text-[11px] text-slate-400 font-mono">
              vs {{ selectedDays }}d avg
            </div>
          </div>
        </div>

        <div class="bg-dark-800/90 border border-dark-600 rounded-2xl p-4 flex items-center justify-between gap-3">
          <div>
            <div class="text-[11px] uppercase tracking-wider text-slate-400 font-mono">
              Avg Ratio (Shown {{ filteredCoins.length }} Coins)
            </div>
            <div class="mt-1 text-lg font-bold font-mono text-white">
              {{ formatPct(averageListRatio) }}
            </div>
          </div>
          <div class="text-right">
            <div class="text-[11px] text-slate-400 font-mono">Updated</div>
            <div class="text-xs text-slate-300 font-mono mt-1">
              {{ formattedUpdatedAt }}
            </div>
          </div>
        </div>
      </section>

      <!-- Controls Panel: Timeframe Range Slider + Presets + Filters -->
      <section class="bg-dark-800/90 border border-dark-600 rounded-2xl p-4 sm:p-5 space-y-4">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <!-- Preset Tabs + Range Slider -->
          <div class="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5 flex-1">
            <!-- Quick Preset Pills -->
            <div class="flex items-center gap-1.5 bg-dark-900 p-1 rounded-xl border border-dark-600 w-fit">
              <button
                v-for="preset in dayPresets"
                :key="preset"
                type="button"
                @click="selectedDays = preset"
                class="px-3 py-1.5 rounded-lg text-xs font-mono font-semibold transition cursor-pointer"
                :class="
                  selectedDays === preset
                    ? 'bg-primary text-white shadow-sm'
                    : 'text-slate-400 hover:text-white hover:bg-dark-700/70'
                "
              >
                {{ preset }}D
              </button>
            </div>

            <!-- Interactive Range Input -->
            <div class="flex items-center gap-3 flex-1 max-w-md">
              <span class="text-xs text-slate-400 whitespace-nowrap">Window:</span>
              <input
                v-model.number="selectedDays"
                type="range"
                min="1"
                max="30"
                step="1"
                aria-label="Timeframe in days"
                class="w-full h-2 bg-dark-700 rounded-lg appearance-none cursor-pointer accent-primary"
              />
              <span
                class="px-2.5 py-1 rounded-lg bg-primary/15 border border-primary/30 text-primary-light font-mono text-xs font-bold whitespace-nowrap min-w-[74px] text-center"
              >
                {{ selectedDays }} {{ selectedDays === 1 ? "Day" : "Days" }}
              </span>
            </div>
          </div>

          <!-- Search & Filter Toggles -->
          <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div class="relative flex-1 sm:w-56">
              <svg
                class="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                v-model="searchQuery"
                type="text"
                placeholder="Search symbol or name..."
                class="w-full pl-9 pr-8 py-2 rounded-xl bg-dark-900 border border-dark-600 focus:border-primary focus:outline-none text-xs text-white placeholder-slate-500 transition"
              />
              <button
                v-if="searchQuery"
                type="button"
                @click="searchQuery = ''"
                class="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs cursor-pointer"
              >
                ✕
              </button>
            </div>

            <button
              type="button"
              @click="excludeStablecoins = !excludeStablecoins"
              class="px-3.5 py-2 rounded-xl border text-xs font-medium transition flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              :class="
                excludeStablecoins
                  ? 'bg-primary/15 border-primary/40 text-primary-light'
                  : 'bg-dark-900 border-dark-600 text-slate-300 hover:border-slate-500'
              "
            >
              <span
                class="w-2 h-2 rounded-full"
                :class="excludeStablecoins ? 'bg-primary' : 'bg-slate-500'"
              />
              <span>Exclude Stablecoins</span>
            </button>
          </div>
        </div>
      </section>

      <!-- Error State -->
      <div
        v-if="error"
        class="bg-crypto-red/10 border border-crypto-red/30 rounded-2xl p-6 text-center space-y-3"
      >
        <p class="text-sm text-crypto-red font-medium">
          Failed to fetch top 150 market metrics.
        </p>
        <button
          @click="() => refresh()"
          class="px-4 py-2 rounded-xl bg-dark-800 hover:bg-dark-700 border border-dark-600 text-xs text-white cursor-pointer"
        >
          Try Again
        </button>
      </div>

      <!-- Loading Skeleton -->
      <div
        v-else-if="pending && !data"
        class="bg-dark-800/90 border border-dark-600 rounded-2xl p-6 space-y-3"
      >
        <div v-for="i in 10" :key="i" class="h-11 rounded-xl bg-dark-700/60 animate-pulse" />
      </div>

      <!-- Main Table -->
      <section
        v-else
        class="bg-dark-800/90 border border-dark-600 rounded-2xl overflow-hidden shadow-xl"
      >
        <div class="overflow-x-auto custom-scrollbar">
          <table class="w-full text-left border-collapse min-w-[820px]">
            <thead>
              <tr class="border-b border-dark-600 bg-dark-900/70 text-[11px] font-mono uppercase tracking-wider text-slate-400">
                <th class="py-3.5 pl-4 pr-2 w-12">#</th>
                <th class="py-3.5 px-3">Asset</th>

                <th
                  @click="setSort('avgDailyRatioPct')"
                  class="py-3.5 px-3 text-right cursor-pointer hover:text-white transition select-none"
                >
                  <div class="inline-flex items-center justify-end gap-1">
                    <span>{{ selectedDays === 1 ? "24h Vol / MCap" : `Avg ${selectedDays}d Vol/MCap` }}</span>
                    <span v-if="sortField === 'avgDailyRatioPct'" class="text-primary">
                      {{ sortDir === "desc" ? "▼" : "▲" }}
                    </span>
                  </div>
                </th>

                <th
                  v-if="selectedDays > 1"
                  @click="setSort('cumulativeRatioPct')"
                  class="py-3.5 px-3 text-right cursor-pointer hover:text-white transition select-none"
                >
                  <div class="inline-flex items-center justify-end gap-1">
                    <span>{{ selectedDays }}d Total Turnover</span>
                    <span v-if="sortField === 'cumulativeRatioPct'" class="text-primary">
                      {{ sortDir === "desc" ? "▼" : "▲" }}
                    </span>
                  </div>
                </th>

                <th
                  v-if="selectedDays > 1"
                  @click="setSort('spikeMultiplier')"
                  class="py-3.5 px-3 text-right cursor-pointer hover:text-white transition select-none"
                >
                  <div class="inline-flex items-center justify-end gap-1">
                    <span>24h vs Avg</span>
                    <span v-if="sortField === 'spikeMultiplier'" class="text-primary">
                      {{ sortDir === "desc" ? "▼" : "▲" }}
                    </span>
                  </div>
                </th>

                <th
                  @click="setSort('avgDailyVolume')"
                  class="py-3.5 px-3 text-right cursor-pointer hover:text-white transition select-none"
                >
                  <div class="inline-flex items-center justify-end gap-1">
                    <span>{{ selectedDays === 1 ? "24h Volume" : "Avg Daily Vol" }}</span>
                    <span v-if="sortField === 'avgDailyVolume'" class="text-primary">
                      {{ sortDir === "desc" ? "▼" : "▲" }}
                    </span>
                  </div>
                </th>

                <th
                  @click="setSort('marketCap')"
                  class="py-3.5 px-3 text-right cursor-pointer hover:text-white transition select-none"
                >
                  <div class="inline-flex items-center justify-end gap-1">
                    <span>Market Cap</span>
                    <span v-if="sortField === 'marketCap'" class="text-primary">
                      {{ sortDir === "desc" ? "▼" : "▲" }}
                    </span>
                  </div>
                </th>

                <th
                  @click="setSort('priceChange')"
                  class="py-3.5 px-3 text-right cursor-pointer hover:text-white transition select-none"
                >
                  <div class="inline-flex items-center justify-end gap-1">
                    <span>Price ({{ priceChangeLabel }})</span>
                    <span v-if="sortField === 'priceChange'" class="text-primary">
                      {{ sortDir === "desc" ? "▼" : "▲" }}
                    </span>
                  </div>
                </th>

                <th class="py-3.5 pl-2 pr-4 text-right w-20">Days</th>
              </tr>
            </thead>

            <tbody class="divide-y divide-dark-600/50 text-xs sm:text-sm">
              <tr
                v-for="(coin, index) in filteredCoins"
                :key="coin.id"
                class="hover:bg-dark-700/40 transition-colors group"
              >
                <!-- Scanner Position -->
                <td class="py-3 pl-4 pr-2 font-mono text-xs text-slate-400">
                  {{ index + 1 }}
                </td>

                <!-- Asset Name / Symbol / MCap Rank -->
                <td class="py-3 px-3">
                  <a
                    :href="`https://www.coingecko.com/en/coins/${coin.id}`"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="flex items-center gap-2.5 group-hover:text-white"
                  >
                    <img
                      v-if="coin.image"
                      :src="coin.image"
                      :alt="coin.symbol"
                      loading="lazy"
                      class="w-7 h-7 rounded-full bg-dark-700 shrink-0"
                    />
                    <div
                      v-else
                      class="w-7 h-7 rounded-full bg-dark-700 flex items-center justify-center text-[10px] font-bold text-slate-300 shrink-0"
                    >
                      {{ coin.symbol.slice(0, 3) }}
                    </div>
                    <div class="min-w-0">
                      <div class="flex items-center gap-1.5">
                        <span class="font-semibold text-slate-100 truncate max-w-[140px] sm:max-w-[190px]">
                          {{ coin.name }}
                        </span>
                        <span
                          v-if="coin.isStablecoin"
                          class="px-1.5 py-0.2 rounded text-[9px] font-mono bg-slate-700/80 text-slate-300"
                        >
                          STABLE
                        </span>
                      </div>
                      <div class="flex items-center gap-1.5 text-[11px] font-mono text-slate-400">
                        <span>{{ coin.symbol }}</span>
                        <span class="text-slate-600">•</span>
                        <span>MCap #{{ coin.rank }}</span>
                      </div>
                    </div>
                  </a>
                </td>

                <!-- Avg Daily Vol / MCap Ratio -->
                <td class="py-3 px-3 text-right">
                  <div class="flex flex-col items-end gap-1">
                    <span
                      class="font-mono font-bold text-sm"
                      :class="ratioColorClass(coin.avgDailyRatioPct)"
                    >
                      {{ formatPct(coin.avgDailyRatioPct) }}
                    </span>
                    <div class="w-20 h-1.5 rounded-full bg-dark-900 overflow-hidden">
                      <div
                        class="h-full rounded-full transition-all duration-300"
                        :class="ratioBarClass(coin.avgDailyRatioPct)"
                        :style="{ width: `${Math.min(100, (coin.avgDailyRatioPct / maxRatioForBar) * 100)}%` }"
                      />
                    </div>
                  </div>
                </td>

                <!-- Cumulative N-day Turnover -->
                <td v-if="selectedDays > 1" class="py-3 px-3 text-right font-mono text-xs text-slate-200">
                  <div>{{ formatPct(coin.cumulativeRatioPct) }}</div>
                  <div class="text-[10px] text-slate-500">
                    24h: {{ formatPct(coin.todayRatioPct) }}
                  </div>
                </td>

                <!-- Spike Factor (24h vs N-day Avg) -->
                <td v-if="selectedDays > 1" class="py-3 px-3 text-right font-mono text-xs">
                  <span
                    class="inline-flex items-center px-2 py-0.5 rounded-md font-semibold"
                    :class="
                      coin.spikeMultiplier >= 1.35
                        ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                        : coin.spikeMultiplier <= 0.7
                          ? 'bg-rose-500/10 text-rose-400'
                          : 'bg-dark-700/70 text-slate-300'
                    "
                  >
                    {{ coin.spikeMultiplier.toFixed(2) }}x
                  </span>
                </td>

                <!-- Avg Daily Volume -->
                <td class="py-3 px-3 text-right font-mono text-xs sm:text-sm text-slate-200">
                  {{ formatCompactUsd(coin.avgDailyVolume) }}
                </td>

                <!-- Market Cap -->
                <td class="py-3 px-3 text-right font-mono text-xs sm:text-sm text-slate-300">
                  {{ formatCompactUsd(coin.marketCap) }}
                </td>

                <!-- Price + Period Change -->
                <td class="py-3 px-3 text-right font-mono">
                  <div class="text-xs sm:text-sm text-white">
                    {{ formatCryptoPrice(coin.currentPrice) }}
                  </div>
                  <div
                    v-if="coin.displayChange !== null"
                    class="text-[11px]"
                    :class="coin.displayChange >= 0 ? 'text-crypto-green' : 'text-crypto-red'"
                  >
                    {{ coin.displayChange >= 0 ? "+" : "" }}{{ coin.displayChange.toFixed(2) }}%
                  </div>
                </td>

                <!-- Covered Days Badge -->
                <td class="py-3 pl-2 pr-4 text-right font-mono text-[11px]">
                  <span
                    class="px-2 py-0.5 rounded-md"
                    :class="
                      coin.daysCovered >= selectedDays
                        ? 'bg-emerald-500/10 text-emerald-400'
                        : 'bg-amber-500/10 text-amber-300'
                    "
                    :title="`${coin.daysCovered} of ${selectedDays} days available in database`"
                  >
                    {{ coin.daysCovered }}/{{ selectedDays }}d
                  </span>
                </td>
              </tr>

              <tr v-if="!filteredCoins.length">
                <td :colspan="selectedDays > 1 ? 9 : 7" class="py-12 text-center text-sm text-slate-400">
                  No coins matched your filter.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
definePageMeta({
  layout: false,
});

useHead({
  title: "Top 150 Vol/MCap Radar",
  meta: [{ name: "robots", content: "noindex, nofollow" }],
});

interface CoinHistoryPoint {
  d: string;
  v: number;
  m: number;
}

interface RawVolCapCoin {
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
  isStablecoin: boolean;
  history: CoinHistoryPoint[];
}

interface VolCapResponse {
  updatedAt: string;
  todayDate: string;
  liveSource: string;
  historyCoverage: {
    coinsWithMultiDay: number;
    coinsWithFull15d: number;
    coinsWithFull30d: number;
    totalCoins: number;
  };
  coins: RawVolCapCoin[];
}

type SortField =
  | "avgDailyRatioPct"
  | "cumulativeRatioPct"
  | "spikeMultiplier"
  | "avgDailyVolume"
  | "marketCap"
  | "priceChange";

const dayPresets = [1, 5, 10, 15, 30];
const selectedDays = ref<number>(15);
const searchQuery = ref("");
const excludeStablecoins = ref(false);
const sortField = ref<SortField>("avgDailyRatioPct");
const sortDir = ref<"desc" | "asc">("desc");
const isSyncing = ref(false);
const syncMessage = ref("");

const isRefreshingLive = ref(false);
const { data, pending, error, refresh } = await useFetch<VolCapResponse>(
  "/api/coins/volcap",
  {
    key: "radar-volcap-150",
  },
);

async function forceRefresh() {
  if (isRefreshingLive.value) return;
  isRefreshingLive.value = true;
  try {
    const fresh = await $fetch<VolCapResponse>("/api/coins/volcap?force=1");
    data.value = fresh;
  } catch {
    await refresh();
  } finally {
    isRefreshingLive.value = false;
  }
}

const cutoffDateString = computed(() => {
  const base = data.value?.todayDate
    ? new Date(`${data.value.todayDate}T00:00:00Z`)
    : new Date();
  base.setUTCDate(base.getUTCDate() - (selectedDays.value - 1));
  return base.toISOString().split("T")[0]!;
});

const priceChangeLabel = computed(() => {
  if (selectedDays.value <= 2) return "24h";
  if (selectedDays.value <= 10) return "7d";
  if (selectedDays.value <= 21) return "14d";
  return "30d";
});

const computedCoins = computed(() => {
  const list = data.value?.coins ?? [];
  const cutoff = cutoffDateString.value;
  const maxPastDays = Math.max(0, selectedDays.value - 1);

  return list.map((coin) => {
    const todayRatioPct =
      coin.marketCap > 0 ? (coin.totalVolume24h / coin.marketCap) * 100 : 0;

    const samples: { v: number; m: number }[] = [];
    if (coin.marketCap > 0) {
      samples.push({ v: coin.totalVolume24h, m: coin.marketCap });
    }

    if (maxPastDays > 0 && coin.history.length > 0) {
      for (const h of coin.history) {
        if (h.d >= cutoff && h.m > 0 && samples.length < selectedDays.value) {
          samples.push({ v: h.v, m: h.m });
        }
      }
    }

    const daysCovered = samples.length || 1;
    let sumDailyRatioPct = 0;
    let totalVol = 0;
    let totalMcap = 0;

    for (const s of samples) {
      sumDailyRatioPct += (s.v / s.m) * 100;
      totalVol += s.v;
      totalMcap += s.m;
    }

    const avgDailyRatioPct =
      samples.length > 0 ? sumDailyRatioPct / samples.length : 0;
    const avgMcap = samples.length > 0 ? totalMcap / samples.length : coin.marketCap;
    const cumulativeRatioPct = avgMcap > 0 ? (totalVol / avgMcap) * 100 : 0;
    const avgDailyVolume = samples.length > 0 ? totalVol / samples.length : coin.totalVolume24h;
    const spikeMultiplier =
      avgDailyRatioPct > 0 ? todayRatioPct / avgDailyRatioPct : 1;

    let displayChange: number | null = coin.change24h;
    if (selectedDays.value > 2 && selectedDays.value <= 10) {
      displayChange = coin.change7d ?? coin.change24h;
    } else if (selectedDays.value > 10 && selectedDays.value <= 21) {
      displayChange = coin.change14d ?? coin.change7d ?? coin.change24h;
    } else if (selectedDays.value > 21) {
      displayChange = coin.change30d ?? coin.change14d ?? coin.change24h;
    }

    return {
      ...coin,
      daysCovered,
      todayRatioPct,
      avgDailyRatioPct,
      cumulativeRatioPct,
      avgDailyVolume,
      spikeMultiplier,
      displayChange,
    };
  });
});

const filteredCoins = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  const list = computedCoins.value.filter((c) => {
    if (excludeStablecoins.value && c.isStablecoin) return false;
    if (q && !c.name.toLowerCase().includes(q) && !c.symbol.toLowerCase().includes(q)) {
      return false;
    }
    return true;
  });

  const factor = sortDir.value === "desc" ? -1 : 1;
  return [...list].sort((a, b) => {
    let valA = 0;
    let valB = 0;
    switch (sortField.value) {
      case "avgDailyRatioPct":
        valA = a.avgDailyRatioPct;
        valB = b.avgDailyRatioPct;
        break;
      case "cumulativeRatioPct":
        valA = a.cumulativeRatioPct;
        valB = b.cumulativeRatioPct;
        break;
      case "spikeMultiplier":
        valA = a.spikeMultiplier;
        valB = b.spikeMultiplier;
        break;
      case "avgDailyVolume":
        valA = a.avgDailyVolume;
        valB = b.avgDailyVolume;
        break;
      case "marketCap":
        valA = a.marketCap;
        valB = b.marketCap;
        break;
      case "priceChange":
        valA = a.displayChange ?? -9999;
        valB = b.displayChange ?? -9999;
        break;
    }
    return (valA - valB) * factor;
  });
});

const maxRatioForBar = computed(() => {
  const top = filteredCoins.value.reduce(
    (max, c) => (c.avgDailyRatioPct > max ? c.avgDailyRatioPct : max),
    0,
  );
  return top > 0 ? top : 100;
});

const topRatioCoin = computed(() => {
  if (!filteredCoins.value.length) return null;
  return [...filteredCoins.value].sort(
    (a, b) => b.avgDailyRatioPct - a.avgDailyRatioPct,
  )[0];
});

const topSpikeCoin = computed(() => {
  if (!filteredCoins.value.length) return null;
  return [...filteredCoins.value].sort(
    (a, b) => b.spikeMultiplier - a.spikeMultiplier,
  )[0];
});

const averageListRatio = computed(() => {
  if (!filteredCoins.value.length) return 0;
  const total = filteredCoins.value.reduce((sum, c) => sum + c.avgDailyRatioPct, 0);
  return total / filteredCoins.value.length;
});

const formattedUpdatedAt = computed(() => {
  if (!data.value?.updatedAt) return "—";
  return new Date(data.value.updatedAt).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
});

function setSort(field: SortField) {
  if (sortField.value === field) {
    sortDir.value = sortDir.value === "desc" ? "asc" : "desc";
  } else {
    sortField.value = field;
    sortDir.value = "desc";
  }
}

function formatPct(val: number): string {
  if (!Number.isFinite(val)) return "0.00%";
  if (val >= 100) return `${val.toFixed(1)}%`;
  return `${val.toFixed(2)}%`;
}

function formatCompactUsd(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return "$0";
  if (val >= 1e12) return `$${(val / 1e12).toFixed(2)}T`;
  if (val >= 1e9) return `$${(val / 1e9).toFixed(2)}B`;
  if (val >= 1e6) return `$${(val / 1e6).toFixed(2)}M`;
  if (val >= 1e3) return `$${(val / 1e3).toFixed(1)}K`;
  return `$${val.toFixed(0)}`;
}

function ratioColorClass(pct: number): string {
  if (pct >= 25) return "text-emerald-400";
  if (pct >= 10) return "text-primary-light";
  if (pct >= 4) return "text-slate-100";
  return "text-slate-400";
}

function ratioBarClass(pct: number): string {
  if (pct >= 25) return "bg-emerald-400";
  if (pct >= 10) return "bg-primary";
  return "bg-slate-500";
}

async function syncHistoryBatch() {
  if (isSyncing.value) return;
  isSyncing.value = true;
  syncMessage.value = "";
  try {
    const res = await $fetch<{
      cooldown: boolean;
      waitSeconds?: number;
      filled: number;
      attempted: number;
      remainingMissing: number | null;
      rateLimited: boolean;
    }>("/api/coins/volcap-sync?limit=10", { method: "POST" });

    if (res.cooldown) {
      syncMessage.value = `Please wait ${res.waitSeconds}s before triggering another history sync.`;
    } else if (res.rateLimited && res.filled === 0) {
      syncMessage.value =
        "Upstream free API rate limit reached temporarily. Try again in a few minutes or wait for the nightly cron.";
    } else {
      syncMessage.value = `Synced historical data for ${res.filled} coin(s). Remaining: ${res.remainingMissing ?? 0}.`;
      await refresh();
    }
  } catch {
    syncMessage.value = "Sync failed due to network or API rate limit.";
  } finally {
    isSyncing.value = false;
  }
}
</script>
