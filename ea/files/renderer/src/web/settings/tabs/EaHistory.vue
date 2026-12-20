<!--
  流亡鑑價個人版:設定 › 工具 › 查價歷史(最近 50 筆 PoE2 查價的最低掛單;資料在 web/ea/history.ts)。
-->
<template>
  <section class="card" data-setting="ea-history">
    <span class="label">{{ t('ppz.ea.history.section') }}</span>
    <p class="lead">{{ t('ppz.ea.history.lead') }}</p>
    <div v-if="!list.length" class="note">{{ t('ppz.ea.history.empty') }}</div>
    <table v-else class="ea-history">
      <thead>
        <tr>
          <th>{{ t('ppz.ea.history.time') }}</th>
          <th>{{ t('ppz.ea.history.item') }}</th>
          <th class="r">{{ t('ppz.ea.history.lowest') }}</th>
          <th class="r">{{ t('ppz.ea.history.total') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="e in list" :key="e.t + e.name">
          <td class="time">{{ fmtTime(e.t) }}</td>
          <td class="name"><img v-if="e.icon" :src="e.icon" alt="">{{ e.name }}</td>
          <td class="r">{{ e.price }}</td>
          <td class="r">{{ e.total }}</td>
        </tr>
      </tbody>
    </table>
    <div v-if="list.length" class="chk-row">
      <button class="btn sm" data-action="ea-history-clear" @click="clear">{{ t('ppz.ea.history.clear') }}</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { eaClearHistory, eaHistory as list } from '../../ea/history'

const { t } = useI18n()
const clear = eaClearHistory

function fmtTime (ms: number): string {
  const d = new Date(ms)
  const p = (n: number) => String(n).padStart(2, '0')
  const sameDay = new Date().toDateString() === d.toDateString()
  return `${sameDay ? '' : `${d.getMonth() + 1}/${d.getDate()} `}${p(d.getHours())}:${p(d.getMinutes())}`
}
</script>

<style>
.settings-panel .ea-history {
  width: 100%;
  border-collapse: collapse;
  font-variant-numeric: tabular-nums;
}
.settings-panel .ea-history th,
.settings-panel .ea-history td {
  padding: 0.25em 0.5em;
  border-bottom: 1px solid var(--edge-0);
  text-align: left;
  white-space: nowrap;
}
.settings-panel .ea-history .r { text-align: right; }
.settings-panel .ea-history .time { color: var(--ink-2); }
.settings-panel .ea-history .name { white-space: normal; }
.settings-panel .ea-history .name img {
  display: inline-block;
  width: 1.5em;
  height: 1.5em;
  margin-right: 0.4em;
  vertical-align: middle;
}
</style>
