<template>
  <div class="min-h-screen bg-dark-900 text-slate-100 font-sans selection:bg-primary/30 pb-16">
    <!-- Ambient Top Glow -->
    <div class="fixed inset-x-0 top-0 h-72 bg-gradient-to-b from-purple-500/10 via-primary/5 to-transparent pointer-events-none -z-10" />

    <div class="mx-auto max-w-7xl px-3.5 sm:px-6 lg:px-8 pt-5 sm:pt-8 space-y-5 sm:space-y-6">
      <!-- Header -->
      <header class="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-dark-600/80 pb-5">
        <div class="flex items-center gap-2.5">
          <div class="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shadow-sm">
            <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
            </svg>
          </div>
          <div>
            <h1 class="text-lg sm:text-2xl font-bold tracking-tight text-white flex items-center gap-2">
              <span>Cycle Alpha Screener</span>
              <span class="px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                Multi-Signal
              </span>
            </h1>
            <p class="text-xs text-slate-400 mt-0.5">
              Unified scoring across BTC Relative Strength, CEX Accumulation, Volume Momentum &amp; DefiLlama Fundamentals
            </p>
          </div>
        </div>

        <!-- 3-Way Switcher & Refresh -->
        <div class="flex flex-wrap items-center gap-2.5">
          <div class="flex items-center gap-1 bg-dark-800 p-1 rounded-xl border border-dark-600">
            <NuxtLink
              to="/radar"
              class="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-300 hover:text-white hover:bg-dark-700/70 transition"
            >
              Vol / MCap
            </NuxtLink>
            <NuxtLink
              to="/flows"
              class="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-300 hover:text-white hover:bg-dark-700/70 transition"
            >
              CEX Flows
            </NuxtLink>
            <span class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary text-white shadow-sm">
              Alpha Gems
            </span>
          </div>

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

      <!-- BTC Benchmark & Mode Tabs -->
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <!-- Main View Tabs -->
        <div class="flex items-center gap-1.5 bg-dark-800 p-1 rounded-xl border border-dark-600 w-fit">
          <button
            type="button"
            @click="activeTab = 'alpha'"
            class="px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-2"
            :class="
              activeTab === 'alpha'
                ? 'bg-primary text-white shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-dark-700/70'
            "
          >
            <span>★ Top 100 Alpha Score</span>
          </button>
          <button
            type="button"
            @click="activeTab = 'defi'"
            class="px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-2"
            :class="
              activeTab === 'defi'
                ? 'bg-primary text-white shadow-sm'
                : 'text-slate-300 hover:text-white hover:bg-dark-700/70'
            "
          >
            <span>💎 DeFi Fundamentals ({{ data?.defiFundamentals.length ?? 0 }})</span>
          </button>
        </div>

        <!-- BTC Benchmark Strip -->
        <div
          v-if="data?.btcBenchmarks"
          class="flex flex-wrap items-center gap-3 px-3.5 py-2 rounded-xl bg-dark-800/80 border border-dark-600 text-xs font-mono"
        >
          <span class="text-slate-400">BTC Benchmark:</span>
          <span class="text-white font-semibold">{{ formatCryptoPrice(data.btcBenchmarks.price) }}</span>
          <span class="text-slate-600">|</span>
          <span>
            7d:
            <strong :class="(data.btcBenchmarks.change7d ?? 0) >= 0 ? 'text-crypto-green' : 'text-crypto-red'">
              {{ formatSignedPct(data.btcBenchmarks.change7d) }}
            </strong>
          </span>
          <span>
            14d:
            <strong :class="(data.btcBenchmarks.change14d ?? 0) >= 0 ? 'text-crypto-green' : 'text-crypto-red'">
              {{ formatSignedPct(data.btcBenchmarks.change14d) }}
            </strong>
          </span>
          <span>
            30d:
            <strong :class="(data.btcBenchmarks.change30d ?? 0) >= 0 ? 'text-crypto-green' : 'text-crypto-red'">
              {{ formatSignedPct(data.btcBenchmarks.change30d) }}
            </strong>
          </span>
        </div>
      </div>

      <!-- Error / Loading States -->
      <div
        v-if="error"
        class="bg-crypto-red/10 border border-crypto-red/30 rounded-2xl p-6 text-center space-y-3"
      >
        <p class="text-sm text-crypto-red font-medium">Failed to load Alpha Screener data.</p>
        <button
          @click="forceRefresh"
          class="px-4 py-2 rounded-xl bg-dark-800 hover:bg-dark-700 border border-dark-600 text-xs text-white cursor-pointer"
        >
          Try Again
        </button>
      </div>

      <div
        v-else-if="pending && !data"
        class="bg-dark-800/90 border border-dark-600 rounded-2xl p-6 space-y-3"
      >
        <div v-for="i in 10" :key="i" class="h-11 rounded-xl bg-dark-700/60 animate-pulse" />
      </div>

      <!-- ==================== TAB 1: TOP 100 ALPHA SCREENER ==================== -->
      <template v-else-if="activeTab === 'alpha' && data">
        <!-- Filters Bar -->
        <section class="bg-dark-800/90 border border-dark-600 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-1.5">
            <button
              v-for="flt in alphaFeatureFilters"
              :key="flt.key"
              type="button"
              @click="selectedFeatureFilter = flt.key"
              class="px-3 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer"
              :class="
                selectedFeatureFilter === flt.key
                  ? 'bg-primary/20 border-primary/50 text-primary-light'
                  : 'bg-dark-900 border-dark-600 text-slate-300 hover:border-slate-500'
              "
            >
              {{ flt.label }}
            </button>
          </div>

          <div class="relative sm:w-64">
            <svg
              class="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              v-model="alphaSearch"
              type="text"
              placeholder="Search symbol or name..."
              class="w-full pl-9 pr-8 py-2 rounded-xl bg-dark-900 border border-dark-600 focus:border-primary focus:outline-none text-xs text-white placeholder-slate-500 transition"
            />
            <button
              v-if="alphaSearch"
              type="button"
              @click="alphaSearch = ''"
              class="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs cursor-pointer"
            >
              ✕
            </button>
          </div>
        </section>

        <!-- Alpha Table -->
        <section class="bg-dark-800/90 border border-dark-600 rounded-2xl overflow-hidden shadow-xl">
          <div class="overflow-x-auto custom-scrollbar">
            <table class="w-full text-left border-collapse min-w-[1040px]">
              <thead>
                <tr class="border-b border-dark-600 bg-dark-900/70 text-[11px] font-mono uppercase tracking-wider text-slate-400">
                  <th class="py-3.5 pl-4 pr-2 w-10">#</th>
                  <th class="py-3.5 px-3">Asset</th>

                  <th
                    @click="alphaSortField = 'alphaScore'"
                    class="py-3.5 px-3 text-right cursor-pointer hover:text-white transition select-none"
                  >
                    <div class="inline-flex items-center justify-end gap-1">
                      <span>Alpha Score</span>
                      <span v-if="alphaSortField === 'alphaScore'" class="text-primary">▼</span>
                    </div>
                  </th>

                  <th class="py-3.5 px-3">Matched Features</th>

                  <th
                    @click="alphaSortField = 'rs7d'"
                    class="py-3.5 px-3 text-right cursor-pointer hover:text-white transition select-none"
                  >
                    <div class="inline-flex items-center justify-end gap-1">
                      <span>RS 7d</span>
                      <span v-if="alphaSortField === 'rs7d'" class="text-primary">▼</span>
                    </div>
                  </th>

                  <th
                    @click="alphaSortField = 'rs14d'"
                    class="py-3.5 px-3 text-right cursor-pointer hover:text-white transition select-none"
                  >
                    <div class="inline-flex items-center justify-end gap-1">
                      <span>RS 14d</span>
                      <span v-if="alphaSortField === 'rs14d'" class="text-primary">▼</span>
                    </div>
                  </th>

                  <th
                    @click="alphaSortField = 'rs30d'"
                    class="py-3.5 px-3 text-right cursor-pointer hover:text-white transition select-none"
                  >
                    <div class="inline-flex items-center justify-end gap-1">
                      <span>RS 30d</span>
                      <span v-if="alphaSortField === 'rs30d'" class="text-primary">▼</span>
                    </div>
                  </th>

                  <th class="py-3.5 px-3 text-right" title="Current ALT/BTC ratio distance above 30-day low">
                    vs 30d BTC Low
                  </th>

                  <th
                    @click="alphaSortField = 'netOutflow14dPct'"
                    class="py-3.5 px-3 text-right cursor-pointer hover:text-white transition select-none"
                  >
                    <div class="inline-flex items-center justify-end gap-1">
                      <span>14d CEX NetOut</span>
                      <span v-if="alphaSortField === 'netOutflow14dPct'" class="text-primary">▼</span>
                    </div>
                  </th>

                  <th
                    @click="alphaSortField = 'volSpike14d'"
                    class="py-3.5 pl-2 pr-4 text-right cursor-pointer hover:text-white transition select-none"
                  >
                    <div class="inline-flex items-center justify-end gap-1">
                      <span>Vol Spike</span>
                      <span v-if="alphaSortField === 'volSpike14d'" class="text-primary">▼</span>
                    </div>
                  </th>
                </tr>
              </thead>

              <tbody class="divide-y divide-dark-600/50 text-xs sm:text-sm">
                <tr
                  v-for="(coin, index) in sortedAlphaCoins"
                  :key="coin.id"
                  @click="openAlphaModal(coin)"
                  class="hover:bg-dark-700/45 transition-colors cursor-pointer group"
                >
                  <td class="py-3 pl-4 pr-2 font-mono text-xs text-slate-400">
                    {{ index + 1 }}
                  </td>

                  <td class="py-3 px-3">
                    <div class="flex items-center gap-2.5">
                      <img
                        v-if="coin.image"
                        :src="coin.image"
                        :alt="coin.symbol"
                        loading="lazy"
                        class="w-7 h-7 rounded-full bg-dark-700 shrink-0"
                      />
                      <div class="min-w-0">
                        <div class="font-semibold text-slate-100 group-hover:text-white truncate max-w-[140px]">
                          {{ coin.name }}
                        </div>
                        <div class="flex items-center gap-1.5 text-[11px] font-mono text-slate-400">
                          <span>{{ coin.symbol }}</span>
                          <span class="text-slate-600">•</span>
                          <span>MCap #{{ coin.rank }}</span>
                        </div>
                      </div>
                    </div>
                  </td>

                  <!-- Score & Stars -->
                  <td class="py-3 px-3 text-right font-mono">
                    <div class="flex flex-col items-end">
                      <div class="flex items-center gap-1.5">
                        <span class="text-amber-400 text-xs tracking-tighter">
                          {{ "★".repeat(coin.stars) }}<span class="text-slate-700">{{ "★".repeat(5 - coin.stars) }}</span>
                        </span>
                        <span
                          class="font-bold text-sm"
                          :class="
                            coin.alphaScore >= 65
                              ? 'text-emerald-400'
                              : coin.alphaScore >= 45
                                ? 'text-primary-light'
                                : 'text-slate-300'
                          "
                        >
                          {{ coin.alphaScore }}
                        </span>
                      </div>
                      <span class="text-[10px] text-slate-500">
                        Tech/Flow: {{ coin.techOnChainScore }}/80
                      </span>
                    </div>
                  </td>

                  <!-- Matched Features -->
                  <td class="py-3 px-3">
                    <div class="flex flex-wrap gap-1 max-w-[270px]">
                      <span
                        v-for="feat in coin.features"
                        :key="feat.key"
                        class="px-2 py-0.5 rounded-md text-[10px] font-medium border"
                        :class="featureBadgeClass(feat.tone)"
                      >
                        {{ feat.label }}
                      </span>
                      <span
                        v-if="!coin.features.length"
                        class="text-[11px] text-slate-600 font-mono"
                      >
                        No strong signal
                      </span>
                    </div>
                  </td>

                  <!-- RS 7d / 14d / 30d -->
                  <td class="py-3 px-3 text-right font-mono text-xs">
                    <span :class="rsColor(coin.rs7d)">{{ formatSignedPct(coin.rs7d) }}</span>
                  </td>
                  <td class="py-3 px-3 text-right font-mono text-xs">
                    <span :class="rsColor(coin.rs14d)">{{ formatSignedPct(coin.rs14d) }}</span>
                  </td>
                  <td class="py-3 px-3 text-right font-mono text-xs">
                    <div :class="rsColor(coin.rs30d)">{{ formatSignedPct(coin.rs30d) }}</div>
                    <div class="text-[10px] mt-0.5">
                      <span
                        class="px-1.5 py-0.2 rounded text-[9px]"
                        :class="
                          coin.rsStatus === 'Accumulation / Strong'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : coin.rsStatus === 'Early Strength'
                              ? 'bg-blue-500/15 text-blue-300'
                              : 'text-slate-500'
                        "
                      >
                        {{ coin.rsStatus }}
                      </span>
                    </div>
                  </td>

                  <!-- vs 30d BTC Low -->
                  <td class="py-3 px-3 text-right font-mono text-xs">
                    <template v-if="coin.id === 'bitcoin'">
                      <span class="text-slate-500">BASE</span>
                    </template>
                    <template v-else-if="coin.pctAboveBtcLow30d !== null">
                      <span
                        :class="
                          coin.pctAboveBtcLow30d <= 35 && coin.pctAboveBtcLow30d >= 2
                            ? 'text-primary-light font-semibold'
                            : 'text-slate-300'
                        "
                      >
                        +{{ coin.pctAboveBtcLow30d.toFixed(1) }}%
                      </span>
                    </template>
                    <span v-else class="text-slate-600">—</span>
                  </td>

                  <!-- 14d CEX NetOut -->
                  <td class="py-3 px-3 text-right font-mono text-xs">
                    <span
                      v-if="coin.netOutflow14dPct !== null"
                      :class="
                        coin.netOutflow14dPct > 0
                          ? 'text-emerald-400 font-semibold'
                          : coin.netOutflow14dPct < 0
                            ? 'text-rose-400'
                            : 'text-slate-400'
                      "
                    >
                      {{ formatSignedPct(coin.netOutflow14dPct) }}
                    </span>
                    <span v-else class="text-slate-600">N/A</span>
                  </td>

                  <!-- Vol Spike -->
                  <td class="py-3 pl-2 pr-4 text-right font-mono text-xs">
                    <div
                      :class="
                        coin.volSpike14d >= 1.25
                          ? 'text-amber-300 font-semibold'
                          : 'text-slate-300'
                      "
                    >
                      {{ coin.volSpike14d.toFixed(2) }}x
                    </div>
                    <div class="text-[10px] text-slate-500">
                      {{ coin.volMcap24hPct.toFixed(1) }}% V/M
                    </div>
                  </td>
                </tr>

                <tr v-if="!sortedAlphaCoins.length">
                  <td colspan="10" class="py-12 text-center text-sm text-slate-400">
                    No coins match the active feature filter.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </template>

      <!-- ==================== TAB 2: DEFI FUNDAMENTALS & HIDDEN GEMS ==================== -->
      <template v-else-if="activeTab === 'defi' && data">
        <!-- Filters Bar -->
        <section class="bg-dark-800/90 border border-dark-600 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-2">
            <button
              type="button"
              @click="hiddenGemsOnly = !hiddenGemsOnly"
              class="px-3.5 py-2 rounded-xl border text-xs font-semibold transition flex items-center gap-2 cursor-pointer"
              :class="
                hiddenGemsOnly
                  ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                  : 'bg-dark-900 border-dark-600 text-slate-300 hover:border-slate-500'
              "
              title="Mcap/TVL < 1.5 and 7d TVL growth > 0% (excluding Bridges & Staking Pools)"
            >
              <span>💎 Hidden Gems</span>
            </button>

            <button
              type="button"
              @click="divergenceOnly = !divergenceOnly"
              class="px-3.5 py-2 rounded-xl border text-xs font-semibold transition flex items-center gap-2 cursor-pointer"
              :class="
                divergenceOnly
                  ? 'bg-purple-500/20 border-purple-500/50 text-purple-300'
                  : 'bg-dark-900 border-dark-600 text-slate-300 hover:border-slate-500'
              "
              title="TVL or Revenue growing (>2-5%) while 7d Price lagged (<= +5%)"
            >
              <span>⚡ Positive Divergence</span>
            </button>

            <button
              type="button"
              @click="hideBridgeStaking = !hideBridgeStaking"
              class="px-3 py-2 rounded-xl border text-xs font-medium transition cursor-pointer"
              :class="
                hideBridgeStaking
                  ? 'bg-primary/15 border-primary/40 text-primary-light'
                  : 'bg-dark-900 border-dark-600 text-slate-400 hover:text-white'
              "
              title="Hide Bridges & Staking Pools whose TVL inflates Mcap/TVL discount"
            >
              Hide Bridges / Staking
            </button>

            <select
              v-model="selectedDefiCategory"
              class="px-3 py-2 rounded-xl bg-dark-900 border border-dark-600 text-xs text-slate-200 focus:border-primary focus:outline-none"
            >
              <option value="ALL">All Categories</option>
              <option v-for="cat in defiCategories" :key="cat" :value="cat">
                {{ cat }}
              </option>
            </select>
          </div>

          <div class="relative sm:w-60">
            <svg
              class="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              v-model="defiSearch"
              type="text"
              placeholder="Search protocol or symbol..."
              class="w-full pl-9 pr-8 py-2 rounded-xl bg-dark-900 border border-dark-600 focus:border-primary focus:outline-none text-xs text-white placeholder-slate-500 transition"
            />
            <button
              v-if="defiSearch"
              type="button"
              @click="defiSearch = ''"
              class="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs cursor-pointer"
            >
              ✕
            </button>
          </div>
        </section>

        <!-- DeFi Table -->
        <section class="bg-dark-800/90 border border-dark-600 rounded-2xl overflow-hidden shadow-xl">
          <div class="overflow-x-auto custom-scrollbar">
            <table class="w-full text-left border-collapse min-w-[960px]">
              <thead>
                <tr class="border-b border-dark-600 bg-dark-900/70 text-[11px] font-mono uppercase tracking-wider text-slate-400">
                  <th class="py-3.5 pl-4 pr-2 w-10">#</th>
                  <th class="py-3.5 px-3">Protocol</th>
                  <th class="py-3.5 px-3">Category</th>

                  <th
                    @click="defiSortField = 'tvl'"
                    class="py-3.5 px-3 text-right cursor-pointer hover:text-white transition select-none"
                  >
                    <div class="inline-flex items-center justify-end gap-1">
                      <span>TVL</span>
                      <span v-if="defiSortField === 'tvl'" class="text-primary">▼</span>
                    </div>
                  </th>

                  <th
                    @click="defiSortField = 'tvlChange7d'"
                    class="py-3.5 px-3 text-right cursor-pointer hover:text-white transition select-none"
                  >
                    <div class="inline-flex items-center justify-end gap-1">
                      <span>7d TVL %</span>
                      <span v-if="defiSortField === 'tvlChange7d'" class="text-primary">▼</span>
                    </div>
                  </th>

                  <th
                    @click="defiSortField = 'mcapToTvlAsc'"
                    class="py-3.5 px-3 text-right cursor-pointer hover:text-white transition select-none"
                    title="Lowest Mcap/TVL first (cheapest valuation relative to TVL)"
                  >
                    <div class="inline-flex items-center justify-end gap-1">
                      <span>Mcap / TVL</span>
                      <span v-if="defiSortField === 'mcapToTvlAsc'" class="text-primary">▲</span>
                    </div>
                  </th>

                  <th
                    @click="defiSortField = 'rev30d'"
                    class="py-3.5 px-3 text-right cursor-pointer hover:text-white transition select-none"
                  >
                    <div class="inline-flex items-center justify-end gap-1">
                      <span>30d Revenue</span>
                      <span v-if="defiSortField === 'rev30d'" class="text-primary">▼</span>
                    </div>
                  </th>

                  <th class="py-3.5 pl-2 pr-4 text-right">Price (7d)</th>
                </tr>
              </thead>

              <tbody class="divide-y divide-dark-600/50 text-xs sm:text-sm">
                <tr
                  v-for="(item, index) in sortedDefiItems"
                  :key="item.key"
                  class="hover:bg-dark-700/40 transition-colors"
                >
                  <td class="py-3 pl-4 pr-2 font-mono text-xs text-slate-400">
                    {{ index + 1 }}
                  </td>

                  <td class="py-3 px-3">
                    <div class="flex items-center gap-2.5">
                      <img
                        v-if="item.image"
                        :src="item.image"
                        :alt="item.symbol"
                        loading="lazy"
                        class="w-7 h-7 rounded-full bg-dark-700 shrink-0"
                      />
                      <div
                        v-else
                        class="w-7 h-7 rounded-full bg-dark-700 flex items-center justify-center text-[10px] font-bold text-slate-300 shrink-0"
                      >
                        {{ item.symbol.slice(0, 3) }}
                      </div>
                      <div class="min-w-0">
                        <div class="flex items-center gap-1.5">
                          <span class="font-semibold text-slate-100 truncate max-w-[160px]">
                            {{ item.name }}
                          </span>
                          <span
                            v-if="item.isHiddenGem"
                            class="px-1.5 py-0.2 rounded text-[9px] font-mono bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                          >
                            GEM
                          </span>
                          <span
                            v-if="item.isPositiveDivergence"
                            class="px-1.5 py-0.2 rounded text-[9px] font-mono bg-purple-500/15 text-purple-300 border border-purple-500/30"
                          >
                            DIV+
                          </span>
                        </div>
                        <div class="text-[11px] font-mono text-slate-400">
                          {{ item.symbol }} · {{ item.chainsCount }} chain(s)
                        </div>
                      </div>
                    </div>
                  </td>

                  <td class="py-3 px-3">
                    <span class="px-2 py-1 rounded-lg bg-dark-900 border border-dark-600 text-[11px] text-slate-300">
                      {{ item.category }}
                    </span>
                  </td>

                  <td class="py-3 px-3 text-right font-mono text-white font-semibold">
                    {{ formatCompactUsd(item.tvl) }}
                  </td>

                  <td class="py-3 px-3 text-right font-mono">
                    <div :class="item.tvlChange7d >= 0 ? 'text-crypto-green font-semibold' : 'text-crypto-red'">
                      {{ formatSignedPct(item.tvlChange7d) }}
                    </div>
                    <div class="text-[10px] text-slate-500">
                      1d: {{ formatSignedPct(item.tvlChange1d) }}
                    </div>
                  </td>

                  <td class="py-3 px-3 text-right font-mono">
                    <div
                      class="font-bold"
                      :class="
                        item.mcapToTvl !== null && item.mcapToTvl < 1.5
                          ? 'text-emerald-400'
                          : 'text-slate-200'
                      "
                    >
                      {{ item.mcapToTvl !== null ? item.mcapToTvl.toFixed(2) : "—" }}
                    </div>
                    <div v-if="item.fdvToTvl !== null" class="text-[10px] text-slate-500">
                      FDV/TVL: {{ item.fdvToTvl.toFixed(2) }}
                    </div>
                  </td>

                  <td class="py-3 px-3 text-right font-mono">
                    <template v-if="item.rev30d !== null && item.rev30d > 0">
                      <div class="text-slate-200">{{ formatCompactUsd(item.rev30d) }}</div>
                      <div
                        v-if="item.revChange7d !== null"
                        class="text-[10px]"
                        :class="item.revChange7d >= 0 ? 'text-emerald-400' : 'text-rose-400'"
                      >
                        7d: {{ formatSignedPct(item.revChange7d) }}
                      </div>
                    </template>
                    <span v-else class="text-slate-600">—</span>
                  </td>

                  <td class="py-3 pl-2 pr-4 text-right font-mono">
                    <div v-if="item.priceUsd !== null" class="text-xs text-white">
                      {{ formatCryptoPrice(item.priceUsd) }}
                    </div>
                    <div
                      v-if="item.priceChange7d !== null"
                      class="text-[11px]"
                      :class="item.priceChange7d >= 0 ? 'text-crypto-green' : 'text-crypto-red'"
                    >
                      {{ formatSignedPct(item.priceChange7d) }}
                    </div>
                  </td>
                </tr>

                <tr v-if="!sortedDefiItems.length">
                  <td colspan="8" class="py-12 text-center text-sm text-slate-400">
                    No protocols matched your filters.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </template>
    </div>

    <!-- Score Breakdown Modal -->
    <UiModal v-model="isModalOpen" max-width="max-w-2xl">
      <template #title>
        <div v-if="selectedCoin" class="flex items-center gap-3">
          <img
            v-if="selectedCoin.image"
            :src="selectedCoin.image"
            :alt="selectedCoin.symbol"
            class="w-8 h-8 rounded-full bg-dark-700"
          />
          <div>
            <div class="flex items-center gap-2">
              <span class="text-base font-bold text-white">{{ selectedCoin.name }}</span>
              <span class="text-xs font-mono text-slate-400">{{ selectedCoin.symbol }}</span>
              <span class="px-2 py-0.5 rounded-md bg-dark-700 text-[11px] font-mono text-slate-300">
                MCap #{{ selectedCoin.rank }}
              </span>
            </div>
            <div class="text-xs font-mono text-amber-400 mt-0.5">
              {{ "★".repeat(selectedCoin.stars) }} · Score {{ selectedCoin.alphaScore }}/100 (Tech/Flow {{ selectedCoin.techOnChainScore }}/80)
            </div>
          </div>
        </div>
      </template>

      <div v-if="selectedCoin" class="space-y-4 text-xs">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div class="rounded-xl bg-dark-900 border border-dark-600 p-3.5 space-y-1.5">
            <div class="text-[11px] font-mono uppercase text-slate-400">1. Relative Strength vs BTC</div>
            <div class="flex justify-between">
              <span class="text-slate-400">7d / 14d / 30d RS:</span>
              <span class="font-mono text-white">
                {{ formatSignedPct(selectedCoin.rs7d) }} / {{ formatSignedPct(selectedCoin.rs14d) }} / {{ formatSignedPct(selectedCoin.rs30d) }}
              </span>
            </div>
            <div class="flex justify-between">
              <span class="text-slate-400">Above 30d ALT/BTC Low:</span>
              <span class="font-mono text-primary-light">
                {{ selectedCoin.pctAboveBtcLow30d !== null ? `+${selectedCoin.pctAboveBtcLow30d.toFixed(1)}%` : "—" }}
              </span>
            </div>
          </div>

          <div class="rounded-xl bg-dark-900 border border-dark-600 p-3.5 space-y-1.5">
            <div class="text-[11px] font-mono uppercase text-slate-400">2. Exchange Flows (14d)</div>
            <div class="flex justify-between">
              <span class="text-slate-400">Net Outflow / MCap:</span>
              <span
                class="font-mono font-semibold"
                :class="(selectedCoin.netOutflow14dPct ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'"
              >
                {{ formatSignedPct(selectedCoin.netOutflow14dPct) }}
              </span>
            </div>
            <div class="flex justify-between">
              <span class="text-slate-400">Net Outflow Days (14d):</span>
              <span class="font-mono text-white">{{ selectedCoin.outflowDays14d }} days</span>
            </div>
          </div>

          <div class="rounded-xl bg-dark-900 border border-dark-600 p-3.5 space-y-1.5">
            <div class="text-[11px] font-mono uppercase text-slate-400">3. Volume Momentum</div>
            <div class="flex justify-between">
              <span class="text-slate-400">24h vs 14d Vol Spike:</span>
              <span class="font-mono text-amber-300 font-semibold">{{ selectedCoin.volSpike14d.toFixed(2) }}x</span>
            </div>
            <div class="flex justify-between">
              <span class="text-slate-400">24h Vol / MCap:</span>
              <span class="font-mono text-white">{{ selectedCoin.volMcap24hPct.toFixed(2) }}%</span>
            </div>
          </div>

          <div class="rounded-xl bg-dark-900 border border-dark-600 p-3.5 space-y-1.5">
            <div class="text-[11px] font-mono uppercase text-slate-400">4. DeFi Fundamentals</div>
            <template v-if="selectedCoin.defi">
              <div class="flex justify-between">
                <span class="text-slate-400">{{ selectedCoin.defi.category }} TVL:</span>
                <span class="font-mono text-white">
                  {{ formatCompactUsd(selectedCoin.defi.tvl) }} ({{ formatSignedPct(selectedCoin.defi.tvlChange7d) }})
                </span>
              </div>
              <div class="flex justify-between">
                <span class="text-slate-400">Mcap / TVL:</span>
                <span class="font-mono text-emerald-400">
                  {{ selectedCoin.defi.mcapToTvl !== null ? selectedCoin.defi.mcapToTvl.toFixed(2) : "—" }}
                </span>
              </div>
            </template>
            <div v-else class="text-slate-500">
              Native L1 / non-TVL asset (evaluated on 80-pt Tech/Flow scale)
            </div>
          </div>
        </div>
      </div>

      <template #footer="{ close }">
        <a
          v-if="selectedCoin"
          :href="`https://www.coingecko.com/en/coins/${selectedCoin.id}`"
          target="_blank"
          rel="noopener noreferrer"
          class="px-3.5 py-2 rounded-xl bg-dark-700 hover:bg-dark-600 text-xs font-medium text-slate-200 transition"
        >
          View on CoinGecko ↗
        </a>
        <button
          type="button"
          @click="close"
          class="px-4 py-2 rounded-xl bg-primary hover:bg-primary-hover text-xs font-semibold text-white transition cursor-pointer"
        >
          Close
        </button>
      </template>
    </UiModal>
  </div>
</template>

<script setup lang="ts">
definePageMeta({
  layout: false,
});

useHead({
  title: "Cycle Alpha & Fundamentals Radar",
  meta: [{ name: "robots", content: "noindex, nofollow" }],
});

interface AlphaFeature {
  key: string;
  label: string;
  tone: "green" | "blue" | "amber" | "purple";
}

interface AlphaCoinSummary {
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
  rsStatus: string;
  pctAboveBtcLow30d: number | null;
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
  features: AlphaFeature[];
}

interface DefiFundamentalItem {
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

interface AlphaResponse {
  updatedAt: string;
  btcBenchmarks: {
    price: number;
    change7d: number | null;
    change14d: number | null;
    change30d: number | null;
  } | null;
  alphaCoins: AlphaCoinSummary[];
  defiFundamentals: DefiFundamentalItem[];
}

const activeTab = ref<"alpha" | "defi">("alpha");
const isRefreshingLive = ref(false);

const { data, pending, error, refresh } = await useFetch<AlphaResponse>(
  "/api/coins/alpha",
  {
    key: "radar-alpha-screener",
  },
);

async function forceRefresh() {
  if (isRefreshingLive.value) return;
  isRefreshingLive.value = true;
  try {
    const fresh = await $fetch<AlphaResponse>("/api/coins/alpha?force=1");
    data.value = fresh;
  } catch {
    await refresh();
  } finally {
    isRefreshingLive.value = false;
  }
}

// ===== TAB 1: ALPHA SCREENER CONTROLS =====
const alphaSearch = ref("");
const selectedFeatureFilter = ref<string>("all");
const alphaSortField = ref<
  "alphaScore" | "rs7d" | "rs14d" | "rs30d" | "netOutflow14dPct" | "volSpike14d"
>("alphaScore");

const alphaFeatureFilters = [
  { key: "all", label: "All Top 100" },
  { key: "rs_strong", label: "RS Strong" },
  { key: "btc_low", label: "Near 30d BTC Low" },
  { key: "cex_outflow", label: "CEX Outflow" },
  { key: "vol_spike", label: "Vol Spike" },
  { key: "tvl_div", label: "TVL/Rev Divergence" },
];

const sortedAlphaCoins = computed(() => {
  const list = data.value?.alphaCoins ?? [];
  const q = alphaSearch.value.trim().toLowerCase();
  const filt = selectedFeatureFilter.value;

  const filtered = list.filter((c) => {
    if (q && !c.name.toLowerCase().includes(q) && !c.symbol.toLowerCase().includes(q)) {
      return false;
    }
    if (filt !== "all") {
      return c.features.some((f) => f.key === filt);
    }
    return true;
  });

  const field = alphaSortField.value;
  return [...filtered].sort((a, b) => {
    const valA = a[field] ?? -99999;
    const valB = b[field] ?? -99999;
    if (valB !== valA) return valB - valA;
    return b.alphaScore - a.alphaScore;
  });
});

const isModalOpen = ref(false);
const selectedCoinId = ref<string | null>(null);
const selectedCoin = computed(() => {
  if (!selectedCoinId.value) return null;
  return data.value?.alphaCoins.find((c) => c.id === selectedCoinId.value) ?? null;
});

function openAlphaModal(coin: AlphaCoinSummary) {
  selectedCoinId.value = coin.id;
  isModalOpen.value = true;
}

// ===== TAB 2: DEFI FUNDAMENTALS CONTROLS =====
const defiSearch = ref("");
const hiddenGemsOnly = ref(false);
const divergenceOnly = ref(false);
const hideBridgeStaking = ref(true);
const selectedDefiCategory = ref("ALL");
const defiSortField = ref<"tvl" | "tvlChange7d" | "mcapToTvlAsc" | "rev30d">("tvl");

const defiCategories = computed(() => {
  const cats = new Set<string>();
  for (const d of data.value?.defiFundamentals ?? []) {
    cats.add(d.category);
  }
  return Array.from(cats).sort();
});

const sortedDefiItems = computed(() => {
  const list = data.value?.defiFundamentals ?? [];
  const q = defiSearch.value.trim().toLowerCase();

  const filtered = list.filter((d) => {
    if (hiddenGemsOnly.value && !d.isHiddenGem) return false;
    if (divergenceOnly.value && !d.isPositiveDivergence) return false;
    if (hideBridgeStaking.value && d.isBridgeOrStakingTrap) return false;
    if (selectedDefiCategory.value !== "ALL" && d.category !== selectedDefiCategory.value) {
      return false;
    }
    if (q && !d.name.toLowerCase().includes(q) && !d.symbol.toLowerCase().includes(q)) {
      return false;
    }
    return true;
  });

  return [...filtered].sort((a, b) => {
    switch (defiSortField.value) {
      case "tvlChange7d":
        return b.tvlChange7d - a.tvlChange7d;
      case "mcapToTvlAsc":
        return (a.mcapToTvl ?? 99999) - (b.mcapToTvl ?? 99999);
      case "rev30d":
        return (b.rev30d ?? -1) - (a.rev30d ?? -1);
      default:
        return b.tvl - a.tvl;
    }
  });
});

function featureBadgeClass(tone: AlphaFeature["tone"]): string {
  switch (tone) {
    case "green":
      return "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
    case "blue":
      return "bg-blue-500/15 text-blue-300 border-blue-500/30";
    case "amber":
      return "bg-amber-500/15 text-amber-300 border-amber-500/30";
    case "purple":
      return "bg-purple-500/15 text-purple-300 border-purple-500/30";
  }
}

function rsColor(val: number | null): string {
  if (val === null) return "text-slate-500";
  if (val > 0) return "text-emerald-400 font-semibold";
  if (val < 0) return "text-rose-400";
  return "text-slate-400";
}

function formatSignedPct(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  const sign = val > 0 ? "+" : "";
  if (Math.abs(val) >= 100) return `${sign}${val.toFixed(1)}%`;
  return `${sign}${val.toFixed(2)}%`;
}

function formatCompactUsd(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return "$0";
  if (val >= 1e12) return `$${(val / 1e12).toFixed(2)}T`;
  if (val >= 1e9) return `$${(val / 1e9).toFixed(2)}B`;
  if (val >= 1e6) return `$${(val / 1e6).toFixed(2)}M`;
  if (val >= 1e3) return `$${(val / 1e3).toFixed(1)}K`;
  return `$${val.toFixed(0)}`;
}
</script>
