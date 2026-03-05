<template>
  <div class="app">

    <!-- ── TOP BAR ───────────────────────────────────────── -->
    <header class="topbar">
      <div class="brand">
        <span class="brand-hex">⬡</span>
        <span>TON CONSISTENCY TRACKER</span>
      </div>

      <div class="tab-bar">
        <RouterLink to="/"     class="tab">Diagram</RouterLink>
        <RouterLink to="/json" class="tab">JSON</RouterLink>
      </div>

      <div class="topbar-right">
        <button class="btn-ghost" @click="reloadFromFile">↺ Reload file</button>
        <button class="btn-run"   @click="downloadJson">↓ Download JSON</button>
      </div>
    </header>

    <!-- ── COLUMNS ────────────────────────────────────────── -->
    <div class="columns">

      <!-- LEFT: structured editor -->
      <div class="structured">

        <!-- NODES -->
        <div class="section-label">
          NODES
          <span class="badge">{{ store.nodes.length }}</span>
        </div>

        <div v-for="node in store.nodes" :key="node.id" class="s-row">
          <span class="swatch" :style="{ background: node.color }"></span>
          <div class="s-fields">
            <div class="s-name">{{ node.name }}</div>
            <label class="lbl">address</label>
            <input class="inp"
              :value="node.address"
              @input="store.updateNode(node.id, { address: $event.target.value })"
              placeholder="0:abc123…" />
          </div>
        </div>

        <!-- RELATIONSHIPS -->
        <div class="section-label" style="margin-top: 12px;">
          RELATIONSHIPS
          <span class="badge">{{ store.relationships.length }}</span>
        </div>

        <div v-for="rel in store.relationships" :key="rel.id" class="s-row s-rel">
          <div class="s-rel-header">
            <span class="type-pill" :class="rel.type">{{ rel.type }}</span>
            <span class="s-rel-path">
              {{ nodeName(rel.from) }}
              <span class="arrow">→</span>
              {{ nodeName(rel.to) }}
            </span>
          </div>
          <div class="s-fields">
            <label class="lbl">getter</label>
            <input class="inp"
              :value="rel.getter"
              @input="store.updateRelationship(rel.id, { getter: $event.target.value })"
              placeholder="get_owner" />
            <label class="lbl">type</label>
            <select class="inp" :value="rel.type"
              @change="store.updateRelationship(rel.id, { type: $event.target.value })">
              <option>owned_by</option>
              <option>stores</option>
              <option>has</option>
              <option>custom</option>
            </select>
            <label class="lbl">return type</label>
            <select class="inp" :value="rel.returnType ?? 'address'"
              @change="store.updateRelationship(rel.id, { returnType: $event.target.value })">
              <option value="address">address</option>
              <option value="bool">bool (−1 / 0)</option>
            </select>
            <label class="lbl">notes</label>
            <input class="inp"
              :value="rel.notes"
              @input="store.updateRelationship(rel.id, { notes: $event.target.value })"
              placeholder="Optional note…" />
          </div>
        </div>

      </div>

      <!-- DIVIDER -->
      <div class="divider"></div>

      <!-- RIGHT: raw JSON editor -->
      <div class="json-pane">
        <div class="json-toolbar">
          <span class="json-label">diagram.json</span>
          <span v-if="jsonError" class="json-err">{{ jsonError }}</span>
          <span v-else-if="jsonDirty" class="json-dirty">unsaved changes</span>
          <span v-else class="json-ok">in sync</span>
          <button v-if="jsonDirty" class="btn-apply" :disabled="!!jsonError" @click="applyJson">
            Apply
          </button>
          <button v-if="jsonDirty" class="btn-ghost-sm" @click="discardChanges">
            Discard
          </button>
        </div>

        <textarea
          class="json-editor"
          :value="jsonText"
          spellcheck="false"
          @input="onJsonInput"
        ></textarea>
      </div>

    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { useDiagramStore } from '@/stores/diagram'

const store = useDiagramStore()

// ── JSON editor state ───────────────────────────────────────
const jsonText  = ref('')
const jsonDirty = ref(false)
const jsonError = ref('')

const storeJson = computed(() => JSON.stringify(store.asJson, null, 2))

// Keep textarea in sync with store when not being edited
watch(storeJson, (val) => {
  if (!jsonDirty.value) jsonText.value = val
}, { immediate: true })

function onJsonInput(e) {
  jsonText.value  = e.target.value
  jsonDirty.value = true
  jsonError.value = ''
  try { JSON.parse(jsonText.value) }
  catch (err) { jsonError.value = err.message }
}

function applyJson() {
  try {
    const data = JSON.parse(jsonText.value)
    store.loadData(data)
    jsonDirty.value = false
    jsonError.value = ''
  } catch (err) {
    jsonError.value = err.message
  }
}

function discardChanges() {
  jsonText.value  = storeJson.value
  jsonDirty.value = false
  jsonError.value = ''
}

// ── File actions ────────────────────────────────────────────
function downloadJson() {
  const blob = new Blob([storeJson.value], { type: 'application/json' })
  const a    = document.createElement('a')
  a.href     = URL.createObjectURL(blob)
  a.download = 'diagram.json'
  a.click()
  URL.revokeObjectURL(a.href)
}

async function reloadFromFile() {
  await store.resetToFile()
  jsonDirty.value = false
  jsonError.value = ''
}

// ── Helpers ─────────────────────────────────────────────────
function nodeName(id) {
  return store.getNodeById(id)?.name || id
}
</script>

<style scoped>
@import url('https://fonts.googleapis.com/css2?family=DM+Mono:ital,wght@0,300;0,400;0,500;1,400&family=Outfit:wght@400;500;600;700&display=swap');

.app {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: #080e18;
  color: #c8d8ea;
  font-family: 'DM Mono', monospace;
  overflow: hidden;
}

/* ── Topbar ───────────────────────────────────────────── */
.topbar {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 0 20px;
  height: 52px;
  background: #0a1120;
  border-bottom: 1px solid #111e30;
  flex-shrink: 0;
}

.brand {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.15em;
  color: #38bdf8;
  white-space: nowrap;
}
.brand-hex { font-size: 18px; }

.tab-bar {
  display: flex;
  gap: 2px;
  background: #080e18;
  padding: 4px;
  border-radius: 7px;
  border: 1px solid #111e30;
}

.tab {
  padding: 4px 16px;
  border-radius: 4px;
  font-size: 11px;
  letter-spacing: 0.08em;
  color: #3d5166;
  text-decoration: none;
  transition: all .15s;
}
.tab:hover           { color: #7896ad; }
.tab.router-link-active {
  background: #0d1826;
  color: #9bb8cc;
  border: 1px solid #1e2d42;
}

.topbar-right { display: flex; gap: 8px; margin-left: auto; }

.btn-ghost {
  padding: 6px 14px;
  background: transparent;
  border: 1px solid #1e2d42;
  border-radius: 6px;
  color: #7896ad;
  font-family: 'DM Mono', monospace;
  font-size: 11px;
  cursor: pointer;
  transition: all .15s;
}
.btn-ghost:hover { border-color: #38bdf8; color: #38bdf8; }

.btn-run {
  padding: 6px 18px;
  background: #0e3a5e;
  border: 1px solid #1d6fa0;
  border-radius: 6px;
  color: #7dd3fc;
  font-family: 'DM Mono', monospace;
  font-size: 11px;
  cursor: pointer;
  transition: all .15s;
  letter-spacing: 0.05em;
}
.btn-run:hover { background: #1e5070; color: #bae6fd; }

/* ── Columns ─────────────────────────────────────────── */
.columns {
  display: flex;
  flex: 1;
  overflow: hidden;
}

.divider {
  width: 1px;
  background: #111e30;
  flex-shrink: 0;
}

/* ── Structured panel ────────────────────────────────── */
.structured {
  width: 340px;
  flex-shrink: 0;
  overflow-y: auto;
  padding: 12px 0;
  background: #0a1120;
}

.section-label {
  padding: 8px 14px;
  font-size: 9px;
  letter-spacing: 0.2em;
  color: #2d4a63;
  display: flex;
  align-items: center;
  gap: 6px;
  border-bottom: 1px solid #0f1d2e;
  margin-bottom: 4px;
}

.badge {
  background: #111e30;
  color: #3d5166;
  font-size: 9px;
  padding: 1px 6px;
  border-radius: 99px;
}

.s-row {
  padding: 10px 14px;
  border-bottom: 1px solid #0d1826;
  display: flex;
  gap: 10px;
  align-items: flex-start;
}

.swatch {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
  margin-top: 4px;
}

.s-fields { flex: 1; min-width: 0; }

.s-name {
  font-size: 11px;
  font-weight: 500;
  color: #9bb8cc;
  margin-bottom: 6px;
}

.s-rel { flex-direction: column; gap: 6px; }

.s-rel-header {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.s-rel-path {
  font-size: 10px;
  color: #7896ad;
  display: flex;
  align-items: center;
  gap: 4px;
}
.arrow { color: #2d4a63; }

.lbl {
  display: block;
  font-size: 9px;
  letter-spacing: 0.12em;
  color: #2d4a63;
  margin-bottom: 3px;
  margin-top: 7px;
}

.inp {
  width: 100%;
  background: #080e18;
  border: 1px solid #111e30;
  border-radius: 5px;
  padding: 6px 10px;
  color: #9bb8cc;
  font-family: 'DM Mono', monospace;
  font-size: 11px;
  outline: none;
  box-sizing: border-box;
  transition: border-color .15s;
}
.inp:focus { border-color: #38bdf8; }
.inp option { background: #0d1826; }

.type-pill {
  font-size: 9px;
  padding: 1px 7px;
  border-radius: 99px;
  letter-spacing: 0.05em;
  font-weight: 500;
  flex-shrink: 0;
}
.type-pill.owned_by { background: #1a3040; color: #38bdf8; }
.type-pill.stores   { background: #1f1a40; color: #a78bfa; }
.type-pill.has      { background: #0f2e20; color: #34d399; }
.type-pill.custom   { background: #2a1f10; color: #fbbf24; }

/* ── JSON pane ───────────────────────────────────────── */
.json-pane {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.json-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 14px;
  background: #080e18;
  border-bottom: 1px solid #111e30;
  flex-shrink: 0;
}

.json-label {
  font-size: 10px;
  letter-spacing: 0.1em;
  color: #7896ad;
  flex: 1;
}

.json-ok    { font-size: 9px; color: #22c55e; letter-spacing: 0.05em; }
.json-dirty { font-size: 9px; color: #fbbf24; letter-spacing: 0.05em; }
.json-err   { font-size: 9px; color: #ef4444; letter-spacing: 0.03em; max-width: 380px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.btn-apply {
  padding: 4px 14px;
  background: #0a2a14;
  border: 1px solid #22c55e;
  border-radius: 5px;
  color: #22c55e;
  font-family: 'DM Mono', monospace;
  font-size: 10px;
  cursor: pointer;
  transition: all .15s;
}
.btn-apply:disabled { opacity: 0.4; cursor: not-allowed; }
.btn-apply:not(:disabled):hover { background: #0f3a1e; }

.btn-ghost-sm {
  padding: 4px 10px;
  background: transparent;
  border: 1px solid #1e2d42;
  border-radius: 5px;
  color: #3d5166;
  font-family: 'DM Mono', monospace;
  font-size: 10px;
  cursor: pointer;
  transition: all .15s;
}
.btn-ghost-sm:hover { border-color: #ef4444; color: #ef4444; }

.json-editor {
  flex: 1;
  width: 100%;
  background: #080e18;
  color: #9bb8cc;
  font-family: 'DM Mono', monospace;
  font-size: 12px;
  line-height: 1.7;
  border: none;
  outline: none;
  padding: 16px 20px;
  resize: none;
  box-sizing: border-box;
  tab-size: 2;
}
</style>
