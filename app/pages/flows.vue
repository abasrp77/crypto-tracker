<template>
  <div class="min-h-screen bg-dark-900 text-slate-100 font-sans selection:bg-primary/30 pb-16">
    <!-- Subtle ambient top glow -->
    <div class="fixed inset-x-0 top-0 h-72 bg-gradient-to-b from-emerald-500/10 via-primary/5 to-transparent pointer-events-none -z-10" />

    <div class="mx-auto max-w-7xl px-3.5 sm:px-6 lg:px-8 pt-5 sm:pt-8 space-y-5 sm:space-y-6">
      <!-- Header -->
      <header class="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-dark-600/80 pb-5">
        <div class="flex items-center gap-2.5">
          <div class="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shadow-sm">
            <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4" />
            </svg>
          </div>
          <div>
            <h1 class="text-lg sm:text-2xl font-bold tracking-tight text-white flex items-center gap-2">
              <span>Top 100 CEX Netflow Radar</span>
              <span class="px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                DefiLlama
              </span>
            </h1>
            <p class="text-xs text-slate-400 mt-0.5">
              Aggregated Exchange Inflows, Outflows &amp; Net Outflows relative to Market Cap across {{ data?.coverage.trackedExchangesCount ?? 20 }} major CEXes ({{ selectedDays }}d window)
            </p>
          </div>
        </div>

        <!-- Navigation Switcher & Actions -->
        <div class="flex flex-wrap items-center gap-2.5">
          <div class="flex items-center gap-1 bg-dark-800 p-1 rounded-xl border border-dark-600">
            <NuxtLink
              to="/radar"
              class="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-300 hover:text-white hover:bg-dark-700/70 transition"
            >
              Vol / MCap
            </NuxtLink>
            <span class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary text-white shadow-sm">
              CEX Flows
            </span>
            <NuxtLink
              to="/alpha"
              class="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-300 hover:text-white hover:bg-dark-700/70 transition"
            >
              Alpha Gems
            </NuxtLink>
          </div>

          <div
            v-if="data"
            class="px-3 py-1.5 rounded-xl bg-dark-800 border border-dark-600 text-[11px] font-mono text-slate-300 flex items-center gap-2"
            title="Top 100 coins matched with CEX reserve tracking"
          >
            <span class="w-2 h-2 rounded-full bg-emerald-400" />
            <span>
              Tracked:
              <strong class="text-white">{{ data.coverage.coinsWithFlowData }}</strong>/{{ data.coverage.totalCoins }}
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

      <!-- Summary KPI Cards -->
      <section v-if="computedCoins.length" class="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div
          v-if="topNetOutflowCoin"
          @click="openCoinModal(topNetOutflowCoin)"
          class="bg-dark-800/90 border border-dark-600 hover:border-emerald-500/40 rounded-2xl p-4 flex items-center justify-between gap-3 cursor-pointer transition"
        >
          <div class="min-w-0">
            <div class="text-[11px] uppercase tracking-wider text-slate-400 font-mono">
              #1 Net Outflow ({{ selectedDays }}d)
            </div>
            <div class="mt-1 flex items-center gap-2">
              <img
                v-if="topNetOutflowCoin.image"
                :src="topNetOutflowCoin.image"
                :alt="topNetOutflowCoin.symbol"
                class="w-5 h-5 rounded-full shrink-0"
              />
              <span class="font-bold text-white truncate">{{ topNetOutflowCoin.name }}</span>
              <span class="text-xs font-mono text-slate-400">{{ topNetOutflowCoin.symbol }}</span>
            </div>
          </div>
          <div class="text-right shrink-0">
            <div class="text-lg font-bold font-mono text-emerald-400">
              {{ formatSignedPct(topNetOutflowCoin.netOutflowPct) }}
            </div>
            <div class="text-[11px] text-slate-400 font-mono">
              {{ formatSignedUsd(topNetOutflowCoin.netOutflowUsd) }}
            </div>
          </div>
        </div>

        <div
          v-if="topTotalActivityCoin"
          @click="openCoinModal(topTotalActivityCoin)"
          class="bg-dark-800/90 border border-dark-600 hover:border-primary/40 rounded-2xl p-4 flex items-center justify-between gap-3 cursor-pointer transition"
        >
          <div class="min-w-0">
            <div class="text-[11px] uppercase tracking-wider text-slate-400 font-mono">
              #1 Total Flow (In + Out)
            </div>
            <div class="mt-1 flex items-center gap-2">
              <img
                v-if="topTotalActivityCoin.image"
                :src="topTotalActivityCoin.image"
                :alt="topTotalActivityCoin.symbol"
                class="w-5 h-5 rounded-full shrink-0"
              />
              <span class="font-bold text-white truncate">{{ topTotalActivityCoin.name }}</span>
              <span class="text-xs font-mono text-slate-400">{{ topTotalActivityCoin.symbol }}</span>
            </div>
          </div>
          <div class="text-right shrink-0">
            <div class="text-lg font-bold font-mono text-primary-light">
              {{ formatPct(topTotalActivityCoin.totalFlowPct) }}
            </div>
            <div class="text-[11px] text-slate-400 font-mono">
              {{ formatCompactUsd(topTotalActivityCoin.totalFlowUsd) }}
            </div>
          </div>
        </div>

        <div
          v-if="topInflowCoin"
          @click="openCoinModal(topInflowCoin)"
          class="bg-dark-800/90 border border-dark-600 hover:border-rose-500/40 rounded-2xl p-4 flex items-center justify-between gap-3 cursor-pointer transition"
        >
          <div class="min-w-0">
            <div class="text-[11px] uppercase tracking-wider text-slate-400 font-mono">
              #1 CEX Inflow ({{ selectedDays }}d)
            </div>
            <div class="mt-1 flex items-center gap-2">
              <img
                v-if="topInflowCoin.image"
                :src="topInflowCoin.image"
                :alt="topInflowCoin.symbol"
                class="w-5 h-5 rounded-full shrink-0"
              />
              <span class="font-bold text-white truncate">{{ topInflowCoin.name }}</span>
              <span class="text-xs font-mono text-slate-400">{{ topInflowCoin.symbol }}</span>
            </div>
          </div>
          <div class="text-right shrink-0">
            <div class="text-lg font-bold font-mono text-rose-400">
              {{ formatPct(topInflowCoin.inflowPct) }}
            </div>
            <div class="text-[11px] text-slate-400 font-mono">
              {{ formatCompactUsd(topInflowCoin.inflowUsd) }}
            </div>
          </div>
        </div>
      </section>

      <!-- Controls Panel: 1-70 Day Range Slider + Search -->
      <section class="bg-dark-800/90 border border-dark-600 rounded-2xl p-4 sm:p-5">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div class="flex items-center gap-3 flex-1 max-w-xl">
            <span class="text-xs text-slate-400 whitespace-nowrap">Window (Days):</span>
            <input
              v-model.number="selectedDays"
              type="range"
              min="1"
              max="70"
              step="1"
              aria-label="Timeframe in days"
              class="w-full h-2 bg-dark-700 rounded-lg appearance-none cursor-pointer accent-primary"
            />
            <span
              class="px-2.5 py-1 rounded-lg bg-primary/15 border border-primary/30 text-primary-light font-mono text-xs font-bold whitespace-nowrap min-w-[78px] text-center"
            >
              {{ selectedDays }} {{ selectedDays === 1 ? "Day" : "Days" }}
            </span>
          </div>

          <div class="flex items-center gap-3">
            <span class="hidden sm:inline text-[11px] text-slate-400 font-mono">
              Click any row for daily netflow chart
            </span>
            <div class="relative flex-1 sm:w-64">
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
          </div>
        </div>
      </section>

      <!-- Error State -->
      <div
        v-if="error"
        class="bg-crypto-red/10 border border-crypto-red/30 rounded-2xl p-6 text-center space-y-3"
      >
        <p class="text-sm text-crypto-red font-medium">
          Failed to fetch CEX exchange flow metrics.
        </p>
        <button
          @click="forceRefresh"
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
          <table class="w-full text-left border-collapse min-w-[900px]">
            <thead>
              <tr class="border-b border-dark-600 bg-dark-900/70 text-[11px] font-mono uppercase tracking-wider text-slate-400">
                <th class="py-3.5 pl-4 pr-2 w-12">#</th>
                <th class="py-3.5 px-3">Asset</th>

                <th
                  @click="sortField = 'netOutflowPct'"
                  class="py-3.5 px-3 text-right cursor-pointer hover:text-white transition select-none"
                  title="Sort descending by (Outflow - Inflow) / Market Cap"
                >
                  <div class="inline-flex items-center justify-end gap-1">
                    <span>Net Outflow / MCap</span>
                    <span v-if="sortField === 'netOutflowPct'" class="text-primary">▼</span>
                  </div>
                </th>

                <th
                  @click="sortField = 'totalFlowPct'"
                  class="py-3.5 px-3 text-right cursor-pointer hover:text-white transition select-none"
                  title="Sort descending by (Inflow + Outflow) / Market Cap"
                >
                  <div class="inline-flex items-center justify-end gap-1">
                    <span>(In + Out) / MCap</span>
                    <span v-if="sortField === 'totalFlowPct'" class="text-primary">▼</span>
                  </div>
                </th>

                <th
                  @click="sortField = 'inflowPct'"
                  class="py-3.5 px-3 text-right cursor-pointer hover:text-white transition select-none"
                  title="Sort descending by Exchange Inflow / Market Cap"
                >
                  <div class="inline-flex items-center justify-end gap-1">
                    <span>Inflow / MCap</span>
                    <span v-if="sortField === 'inflowPct'" class="text-primary">▼</span>
                  </div>
                </th>

                <th
                  @click="sortField = 'outflowPct'"
                  class="py-3.5 px-3 text-right cursor-pointer hover:text-white transition select-none"
                  title="Sort descending by Exchange Outflow / Market Cap"
                >
                  <div class="inline-flex items-center justify-end gap-1">
                    <span>Outflow / MCap</span>
                    <span v-if="sortField === 'outflowPct'" class="text-primary">▼</span>
                  </div>
                </th>

                <th class="py-3.5 px-3 text-right">Market Cap</th>
                <th class="py-3.5 px-3 text-right">Price</th>
                <th class="py-3.5 pl-2 pr-4 text-right w-20">Days</th>
              </tr>
            </thead>

            <tbody class="divide-y divide-dark-600/50 text-xs sm:text-sm">
              <tr
                v-for="(coin, index) in sortedCoins"
                :key="coin.id"
                @click="openCoinModal(coin)"
                class="hover:bg-dark-700/45 transition-colors cursor-pointer group"
              >
                <!-- Table Rank -->
                <td class="py-3 pl-4 pr-2 font-mono text-xs text-slate-400">
                  {{ index + 1 }}
                </td>

                <!-- Asset + #Market Cap Rank -->
                <td class="py-3 px-3">
                  <div class="flex items-center gap-2.5">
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
                      <div class="font-semibold text-slate-100 group-hover:text-white truncate max-w-[150px] sm:max-w-[190px]">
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

                <!-- Net Outflow (Outflow - Inflow) / MCap -->
                <td class="py-3 px-3 text-right font-mono">
                  <template v-if="coin.daysCovered > 0">
                    <div
                      class="font-bold text-sm"
                      :class="
                        coin.netOutflowPct > 0
                          ? 'text-emerald-400'
                          : coin.netOutflowPct < 0
                            ? 'text-rose-400'
                            : 'text-slate-300'
                      "
                    >
                      {{ formatSignedPct(coin.netOutflowPct) }}
                    </div>
                    <div class="text-[11px] text-slate-400">
                      {{ formatSignedUsd(coin.netOutflowUsd) }}
                    </div>
                  </template>
                  <span v-else class="text-xs text-slate-600">—</span>
                </td>

                <!-- Total Flow (Inflow + Outflow) / MCap -->
                <td class="py-3 px-3 text-right font-mono">
                  <template v-if="coin.daysCovered > 0">
                    <div class="font-semibold text-primary-light">
                      {{ formatPct(coin.totalFlowPct) }}
                    </div>
                    <div class="text-[11px] text-slate-400">
                      {{ formatCompactUsd(coin.totalFlowUsd) }}
                    </div>
                  </template>
                  <span v-else class="text-xs text-slate-600">—</span>
                </td>

                <!-- Inflow / MCap -->
                <td class="py-3 px-3 text-right font-mono">
                  <template v-if="coin.daysCovered > 0">
                    <div class="text-rose-300 font-medium">
                      {{ formatPct(coin.inflowPct) }}
                    </div>
                    <div class="text-[11px] text-slate-500">
                      {{ formatCompactUsd(coin.inflowUsd) }}
                    </div>
                  </template>
                  <span v-else class="text-xs text-slate-600">—</span>
                </td>

                <!-- Outflow / MCap -->
                <td class="py-3 px-3 text-right font-mono">
                  <template v-if="coin.daysCovered > 0">
                    <div class="text-emerald-300 font-medium">
                      {{ formatPct(coin.outflowPct) }}
                    </div>
                    <div class="text-[11px] text-slate-500">
                      {{ formatCompactUsd(coin.outflowUsd) }}
                    </div>
                  </template>
                  <span v-else class="text-xs text-slate-600">—</span>
                </td>

                <!-- Market Cap -->
                <td class="py-3 px-3 text-right font-mono text-xs sm:text-sm text-slate-300">
                  {{ formatCompactUsd(coin.marketCap) }}
                </td>

                <!-- Price -->
                <td class="py-3 px-3 text-right font-mono">
                  <div class="text-xs sm:text-sm text-white">
                    {{ formatCryptoPrice(coin.currentPrice) }}
                  </div>
                  <div
                    class="text-[11px]"
                    :class="coin.change24h >= 0 ? 'text-crypto-green' : 'text-crypto-red'"
                  >
                    {{ coin.change24h >= 0 ? "+" : "" }}{{ coin.change24h.toFixed(2) }}%
                  </div>
                </td>

                <!-- Days Covered -->
                <td class="py-3 pl-2 pr-4 text-right font-mono text-[11px]">
                  <span
                    v-if="coin.daysCovered > 0"
                    class="px-2 py-0.5 rounded-md"
                    :class="
                      coin.daysCovered >= selectedDays
                        ? 'bg-emerald-500/10 text-emerald-400'
                        : 'bg-amber-500/10 text-amber-300'
                    "
                  >
                    {{ coin.daysCovered }}/{{ selectedDays }}d
                  </span>
                  <span
                    v-else
                    class="px-2 py-0.5 rounded-md bg-dark-700 text-slate-500"
                    title="No CEX Proof-of-Reserves data tracked on DefiLlama for this token"
                  >
                    N/A
                  </span>
                </td>
              </tr>

              <tr v-if="!sortedCoins.length">
                <td colspan="9" class="py-12 text-center text-sm text-slate-400">
                  No coins matched your search.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>

    <!-- Daily Netflow Chart Modal -->
    <UiModal v-model="isModalOpen" max-width="max-w-3xl">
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
            <div class="text-xs text-slate-400 font-mono mt-0.5">
              {{ formatCryptoPrice(selectedCoin.currentPrice) }} · MCap {{ formatCompactUsd(selectedCoin.marketCap) }}
            </div>
          </div>
        </div>
      </template>

      <div v-if="selectedCoin" class="space-y-5">
        <!-- Window Summary KPIs -->
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div class="rounded-xl bg-dark-900 border border-dark-600 p-3">
            <div class="text-[10px] font-mono uppercase text-slate-400">Net Outflow ({{ selectedDays }}d)</div>
            <div
              class="text-sm font-bold font-mono mt-1"
              :class="selectedCoin.netOutflowPct >= 0 ? 'text-emerald-400' : 'text-rose-400'"
            >
              {{ formatSignedPct(selectedCoin.netOutflowPct) }}
            </div>
            <div class="text-[11px] font-mono text-slate-400">
              {{ formatSignedUsd(selectedCoin.netOutflowUsd) }}
            </div>
          </div>

          <div class="rounded-xl bg-dark-900 border border-dark-600 p-3">
            <div class="text-[10px] font-mono uppercase text-slate-400">(In + Out) / MCap</div>
            <div class="text-sm font-bold font-mono text-primary-light mt-1">
              {{ formatPct(selectedCoin.totalFlowPct) }}
            </div>
            <div class="text-[11px] font-mono text-slate-400">
              {{ formatCompactUsd(selectedCoin.totalFlowUsd) }}
            </div>
          </div>

          <div class="rounded-xl bg-dark-900 border border-dark-600 p-3">
            <div class="text-[10px] font-mono uppercase text-slate-400">CEX Inflow</div>
            <div class="text-sm font-bold font-mono text-rose-300 mt-1">
              {{ formatPct(selectedCoin.inflowPct) }}
            </div>
            <div class="text-[11px] font-mono text-slate-400">
              {{ formatCompactUsd(selectedCoin.inflowUsd) }}
            </div>
          </div>

          <div class="rounded-xl bg-dark-900 border border-dark-600 p-3">
            <div class="text-[10px] font-mono uppercase text-slate-400">CEX Outflow</div>
            <div class="text-sm font-bold font-mono text-emerald-300 mt-1">
              {{ formatPct(selectedCoin.outflowPct) }}
            </div>
            <div class="text-[11px] font-mono text-slate-400">
              {{ formatCompactUsd(selectedCoin.outflowUsd) }}
            </div>
          </div>
        </div>

        <!-- Daily Netflow Bar Chart -->
        <div class="rounded-xl bg-dark-900 border border-dark-600 p-4">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h4 class="text-xs font-semibold text-white">
                Daily Exchange Net Outflow (Outflow − Inflow)
              </h4>
              <p class="text-[11px] text-slate-400">
                Green = Net withdrawal from CEXes · Red = Net deposit to CEXes
              </p>
            </div>
            <span class="text-[11px] font-mono text-slate-400">
              {{ selectedCoin.windowPoints.length }} day(s)
            </span>
          </div>

          <div class="h-64 w-full relative flex items-center justify-center">
            <div
              v-if="!selectedCoin.windowPoints.length"
              class="text-xs text-slate-500 text-center"
            >
              No CEX reserve history available for this token on DefiLlama.
            </div>
            <ClientOnly v-else>
              <Bar :data="modalChartData" :options="modalChartOptions" />
            </ClientOnly>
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
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip,
  type ChartOptions,
} from "chart.js";
import { Bar } from "vue-chartjs";

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip);

definePageMeta({
  layout: false,
});

useHead({
  title: "Top 100 CEX Netflow Radar",
  meta: [{ name: "robots", content: "noindex, nofollow" }],
});

interface FlowHistoryPoint {
  d: string;
  i: number;
  o: number;
  r: number;
}

interface RawFlowCoin {
  id: string;
  symbol: string;
  name: string;
  image: string | null;
  rank: number;
  currentPrice: number;
  marketCap: number;
  change24h: number;
  change7d: number | null;
  change14d: number | null;
  change30d: number | null;
  history: FlowHistoryPoint[];
}

interface FlowsResponse {
  updatedAt: string;
  latestFlowDate: string | null;
  liveSource: string;
  coverage: {
    coinsWithFlowData: number;
    totalCoins: number;
    trackedExchangesCount: number;
  };
  coins: RawFlowCoin[];
}

type FlowSortField =
  | "netOutflowPct"
  | "totalFlowPct"
  | "inflowPct"
  | "outflowPct";

const selectedDays = ref<number>(30);
const searchQuery = ref("");
const sortField = ref<FlowSortField>("netOutflowPct");
const isRefreshingLive = ref(false);
const isModalOpen = ref(false);
const selectedCoinId = ref<string | null>(null);

const { data, pending, error, refresh } = await useFetch<FlowsResponse>(
  "/api/coins/flows",
  {
    key: "radar-cex-flows-100",
  },
);

async function forceRefresh() {
  if (isRefreshingLive.value) return;
  isRefreshingLive.value = true;
  try {
    const fresh = await $fetch<FlowsResponse>("/api/coins/flows?force=1");
    data.value = fresh;
  } catch {
    await refresh();
  } finally {
    isRefreshingLive.value = false;
  }
}

const cutoffDateString = computed(() => {
  const anchor = data.value?.latestFlowDate
    ? new Date(`${data.value.latestFlowDate}T00:00:00Z`)
    : new Date();
  anchor.setUTCDate(anchor.getUTCDate() - (selectedDays.value - 1));
  return anchor.toISOString().split("T")[0]!;
});

const computedCoins = computed(() => {
  const list = data.value?.coins ?? [];
  const cutoff = cutoffDateString.value;

  return list.map((coin) => {
    const windowPoints = coin.history
      .filter((pt) => pt.d >= cutoff)
      .sort((a, b) => a.d.localeCompare(b.d));

    let inflowTokens = 0;
    let outflowTokens = 0;
    for (const pt of windowPoints) {
      inflowTokens += pt.i;
      outflowTokens += pt.o;
    }

    const inflowUsd = inflowTokens * coin.currentPrice;
    const outflowUsd = outflowTokens * coin.currentPrice;
    const netOutflowUsd = outflowUsd - inflowUsd;
    const totalFlowUsd = inflowUsd + outflowUsd;

    const mcap = coin.marketCap > 0 ? coin.marketCap : 0;
    const inflowPct = mcap > 0 ? (inflowUsd / mcap) * 100 : 0;
    const outflowPct = mcap > 0 ? (outflowUsd / mcap) * 100 : 0;
    const netOutflowPct = mcap > 0 ? (netOutflowUsd / mcap) * 100 : 0;
    const totalFlowPct = mcap > 0 ? (totalFlowUsd / mcap) * 100 : 0;

    return {
      ...coin,
      daysCovered: windowPoints.length,
      windowPoints,
      inflowUsd,
      outflowUsd,
      netOutflowUsd,
      totalFlowUsd,
      inflowPct,
      outflowPct,
      netOutflowPct,
      totalFlowPct,
    };
  });
});

type ComputedFlowCoin = (typeof computedCoins.value)[number];

const sortedCoins = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  const list = computedCoins.value.filter((c) => {
    if (!q) return true;
    return c.name.toLowerCase().includes(q) || c.symbol.toLowerCase().includes(q);
  });

  return [...list].sort((a, b) => {
    // Keep tracked coins above coins with no DefiLlama CEX coverage
    if (a.daysCovered === 0 && b.daysCovered > 0) return 1;
    if (b.daysCovered === 0 && a.daysCovered > 0) return -1;
    return b[sortField.value] - a[sortField.value];
  });
});

const trackedCoins = computed(() =>
  computedCoins.value.filter((c) => c.daysCovered > 0),
);

const topNetOutflowCoin = computed(() => {
  if (!trackedCoins.value.length) return null;
  return [...trackedCoins.value].sort((a, b) => b.netOutflowPct - a.netOutflowPct)[0] ?? null;
});

const topTotalActivityCoin = computed(() => {
  if (!trackedCoins.value.length) return null;
  return [...trackedCoins.value].sort((a, b) => b.totalFlowPct - a.totalFlowPct)[0] ?? null;
});

const topInflowCoin = computed(() => {
  if (!trackedCoins.value.length) return null;
  return [...trackedCoins.value].sort((a, b) => b.inflowPct - a.inflowPct)[0] ?? null;
});

const selectedCoin = computed<ComputedFlowCoin | null>(() => {
  if (!selectedCoinId.value) return null;
  return computedCoins.value.find((c) => c.id === selectedCoinId.value) ?? null;
});

function openCoinModal(coin: ComputedFlowCoin) {
  selectedCoinId.value = coin.id;
  isModalOpen.value = true;
}

const modalChartData = computed(() => {
  const coin = selectedCoin.value;
  if (!coin) return { labels: [], datasets: [] };

  const labels = coin.windowPoints.map((pt) => pt.d.slice(5)); // MM-DD
  const netUsdSeries = coin.windowPoints.map(
    (pt) => (pt.o - pt.i) * coin.currentPrice,
  );
  const colors = netUsdSeries.map((val) =>
    val >= 0 ? "rgba(16, 185, 129, 0.85)" : "rgba(239, 68, 68, 0.85)",
  );

  return {
    labels,
    datasets: [
      {
        label: "Net Outflow (USD)",
        data: netUsdSeries,
        backgroundColor: colors,
        borderRadius: 4,
      },
    ],
  };
});

const modalChartOptions = computed<ChartOptions<"bar">>(() => {
  const coin = selectedCoin.value;
  return {
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
      mode: "index",
      intersect: false,
    },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: "#151922",
        borderColor: "#2b3345",
        borderWidth: 1,
        titleColor: "#ffffff",
        bodyColor: "#cbd5e1",
        padding: 10,
        callbacks: {
          title(items) {
            const idx = items[0]?.dataIndex ?? 0;
            return coin?.windowPoints[idx]?.d ?? "";
          },
          label(ctx) {
            const pt = coin?.windowPoints[ctx.dataIndex];
            if (!coin || !pt) return "";
            const netUsd = (pt.o - pt.i) * coin.currentPrice;
            const netPct = coin.marketCap > 0 ? (netUsd / coin.marketCap) * 100 : 0;
            const inUsd = pt.i * coin.currentPrice;
            const outUsd = pt.o * coin.currentPrice;
            return [
              `Net Outflow: ${formatSignedUsd(netUsd)} (${formatSignedPct(netPct)})`,
              `Outflow: ${formatCompactUsd(outUsd)} (${formatCompactAmount(pt.o)} ${coin.symbol})`,
              `Inflow: ${formatCompactUsd(inUsd)} (${formatCompactAmount(pt.i)} ${coin.symbol})`,
            ];
          },
        },
      },
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: {
          color: "#94a3b8",
          font: { size: 10, family: "monospace" },
          maxTicksLimit: 10,
        },
      },
      y: {
        grid: { color: "rgba(43, 51, 69, 0.45)" },
        ticks: {
          color: "#94a3b8",
          font: { size: 10, family: "monospace" },
          callback(value) {
            return formatSignedUsd(Number(value));
          },
        },
      },
    },
  };
});

function formatPct(val: number): string {
  if (!Number.isFinite(val)) return "0.00%";
  if (val >= 100) return `${val.toFixed(1)}%`;
  return `${val.toFixed(2)}%`;
}

function formatSignedPct(val: number): string {
  if (!Number.isFinite(val)) return "0.00%";
  const sign = val > 0 ? "+" : "";
  if (Math.abs(val) >= 100) return `${sign}${val.toFixed(1)}%`;
  return `${sign}${val.toFixed(2)}%`;
}

function formatCompactUsd(val: number): string {
  const abs = Math.abs(val);
  if (!Number.isFinite(abs) || abs < 1) return "$0";
  if (abs >= 1e12) return `$${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `$${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `$${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `$${(abs / 1e3).toFixed(1)}K`;
  return `$${abs.toFixed(0)}`;
}

function formatSignedUsd(val: number): string {
  if (!Number.isFinite(val) || Math.abs(val) < 1) return "$0";
  const prefix = val > 0 ? "+" : "-";
  return `${prefix}${formatCompactUsd(Math.abs(val))}`;
}

function formatCompactAmount(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return "0";
  if (val >= 1e9) return `${(val / 1e9).toFixed(2)}B`;
  if (val >= 1e6) return `${(val / 1e6).toFixed(2)}M`;
  if (val >= 1e3) return `${(val / 1e3).toFixed(1)}K`;
  return val.toFixed(2);
}
</script>
