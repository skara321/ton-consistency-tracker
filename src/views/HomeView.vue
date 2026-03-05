<template>
  <div class="app">

    <!-- ── TOP BAR ─────────────────────────────────────── -->
    <header class="topbar">
      <div class="brand">
        <span class="brand-hex">⬡</span>
        <span>TON CONSISTENCY TRACKER</span>
      </div>

      <div class="tab-bar">
        <RouterLink to="/"     class="tab">Diagram</RouterLink>
        <RouterLink to="/json" class="tab">JSON</RouterLink>
      </div>

      <div class="overall-pill" :class="store.overallStatus">
        <span class="pill-dot"></span>
        {{ statusLabel }}
      </div>

      <div class="topbar-right">
        <button class="btn-ghost" @click="store.clearStorage()">＋ Clear</button>
        <button class="btn-ghost" @click="showAddNode = true">＋ Contract</button>
        <button class="btn-ghost" @click="showAddRel = true">＋ Relationship</button>
        <button class="btn-ghost" @click="saveLayout">↓ Download Layout</button>
        <button class="btn-run"   @click="store.checkAll()">▶ Check All</button>
      </div>
    </header>

    <!-- ── LOADING ──────────────────────────────────────── -->
    <div v-if="store.loading" class="loading-overlay">
      <span class="loading-dot"></span>
      Loading diagram…
    </div>

    <!-- ── MAIN THREE-COLUMN ───────────────────────────── -->
    <div v-if="!store.loading" class="columns">

      <!-- LEFT PANEL: contracts -->
      <aside class="panel">
        <div class="panel-label">CONTRACTS <span class="badge">{{ store.nodes.length }}</span></div>

        <div class="node-list">
          <div
            v-for="node in store.nodes" :key="node.id"
            class="node-row" :class="{ selected: store.selectedNodeId === node.id }"
            @click="selectNode(node.id)"
          >
            <span class="swatch" :style="{ background: node.color }"></span>
            <div class="node-row-body">
              <div class="node-row-name">{{ node.name }}</div>
              <div class="node-row-addr">{{ node.address || '— no address —' }}</div>
            </div>
            <span class="status-icon" :class="store.getNodeStatus(node.id)">
              {{ statusIcon(store.getNodeStatus(node.id)) }}
            </span>
          </div>
        </div>

        <!-- selected node detail -->
        <transition name="slide">
          <div v-if="store.selectedNode" class="detail-box">
            <div class="detail-title">
              <span>{{ store.selectedNode.name }}</span>
              <button class="btn-del" @click="store.removeNode(store.selectedNode.id)">✕</button>
            </div>
            <label class="lbl">Address</label>
            <input class="inp"
              :value="store.selectedNode.address"
              @input="store.updateNode(store.selectedNode.id, { address: $event.target.value })"
              placeholder="0:abc123…" />
            <div class="conn-section">
              <div class="conn-label">Connections</div>
              <div v-for="rel in nodeRels" :key="rel.id"
                class="mini-rel" :class="rel.status"
                @click.stop="store.selectedRelId = rel.id">
                <span class="mini-type" :class="rel.type">{{ rel.type }}</span>
                <span class="mini-arrow">{{ rel.from === store.selectedNodeId ? '→' : '←' }}</span>
                <span class="mini-name">{{ getNodeName(rel.from === store.selectedNodeId ? rel.to : rel.from) }}</span>
                <span class="mini-getter">{{ rel.getter }}()</span>
              </div>
            </div>
          </div>
        </transition>
      </aside>

      <!-- CENTER: SVG CANVAS -->
      <div class="canvas-wrap" @click="clearSelection">
        <svg ref="svgEl" class="diagram-svg"
          viewBox="0 0 1000 560"
          @mousemove.prevent="onMouseMove"
          @mouseup="onMouseUp"
          @mouseleave="onMouseUp"
        >
          <defs>
            <!-- Grid pattern -->
            <pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse">
              <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#141e2e" stroke-width="1"/>
            </pattern>
            <!-- Arrowhead markers per status -->
            <marker v-for="s in STATUSES" :key="s"
              :id="`arr-${s}`"
              markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto">
              <path d="M0,0 L0,6 L7,3 z" :fill="statusColor(s)" />
            </marker>
            <!-- Glow filter -->
            <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3" result="blur"/>
              <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
            </filter>
          </defs>

          <!-- Background grid -->
          <rect width="1000" height="560" fill="url(#grid)" />

          <!-- ── ARROWS ── -->
          <g v-for="[key, rels] in store.connectionGroups" :key="key">
            <g v-for="(rel, idx) in rels" :key="rel.id"
              @click.stop="selectRel(rel.id)">
              <path
                :d="arrowPath(rel.from, rel.to, idx, rels.length)"
                :stroke="statusColor(rel.status)"
                :stroke-width="store.selectedRelId === rel.id ? 2.5 : 1.5"
                :stroke-dasharray="dashPattern(rel.type)"
                fill="none"
                :marker-end="`url(#arr-${rel.status})`"
                class="arrow"
                :class="{ 'arrow-selected': store.selectedRelId === rel.id }"
              />
              <!-- Type label -->
              <text
                :x="arrowMid(rel.from, rel.to, idx, rels.length).x"
                :y="arrowMid(rel.from, rel.to, idx, rels.length).y"
                text-anchor="middle"
                class="arrow-lbl"
                :fill="statusColor(rel.status)"
                font-size="9"
                font-family="'DM Mono', monospace"
                letter-spacing="0.05em"
              >{{ rel.type }}</text>
            </g>
          </g>

          <!-- ── NODES ── -->
          <g v-for="node in store.nodes" :key="node.id"
            :transform="`translate(${node.x},${node.y})`"
            class="node-g"
            :class="{ 'node-dragging': dragState?.nodeId === node.id }"
            @mousedown.stop="startDrag(node.id, $event)"
            @click.stop="selectNode(node.id)"
          >
            <!-- Ambient glow -->
            <rect :x="-4" :y="-4" :width="NW+8" :height="NH+8" rx="11"
              :fill="`${node.color}18`" :stroke="`${node.color}44`" stroke-width="1"
              :filter="store.selectedNodeId === node.id ? 'url(#glow)' : ''" />
            <!-- Body -->
            <rect x="0" y="0" :width="NW" :height="NH" rx="8"
              :fill="store.selectedNodeId === node.id ? '#172033' : '#0d1826'"
              :stroke="store.selectedNodeId === node.id ? node.color : '#1e2d42'"
              stroke-width="1.5" />
            <!-- Left accent bar -->
            <rect x="0" y="0" width="4" :height="NH" rx="4" :fill="node.color" />
            <!-- Name -->
            <text x="16" y="24" font-size="11" font-weight="600"
              font-family="'DM Mono', monospace" :fill="node.color">
              {{ node.name }}
            </text>
            <!-- Address -->
            <text x="16" y="42" font-size="9"
              font-family="'DM Mono', monospace" fill="#3d5166">
              {{ node.address ? truncAddr(node.address) : 'no address set' }}
            </text>
            <!-- Status dot -->
            <circle :cx="NW - 14" :cy="NH / 2" r="5"
              :fill="statusColor(store.getNodeStatus(node.id))"
              :filter="store.getNodeStatus(node.id) !== 'unknown' ? 'url(#glow)' : ''" />
          </g>
        </svg>

        <!-- canvas hint -->
        <div class="canvas-hint">drag nodes to reposition</div>
      </div>

      <!-- RIGHT PANEL: relationships -->
      <aside class="panel panel-right">
        <div class="panel-label">RELATIONSHIPS <span class="badge">{{ store.relationships.length }}</span></div>

        <div class="rel-list">
          <div v-for="rel in store.relationships" :key="rel.id"
            class="rel-row" :class="[rel.status, { selected: store.selectedRelId === rel.id }]"
            @click="selectRel(rel.id)">
            <div class="rel-row-top">
              <span class="type-pill" :class="rel.type">{{ rel.type }}</span>
              <span class="status-icon" :class="rel.status">{{ statusIcon(rel.status) }}</span>
            </div>
            <div class="rel-row-nodes">
              <span class="rel-node-name">{{ getNodeName(rel.from) }}</span>
              <span class="rel-mid-arrow">→</span>
              <span class="rel-node-name">{{ getNodeName(rel.to) }}</span>
            </div>
            <div class="rel-getter">{{ rel.getter }}()</div>
          </div>
        </div>

        <!-- Selected rel detail -->
        <transition name="slide">
          <div v-if="store.selectedRel" class="detail-box">
            <div class="detail-title">
              <span>Edit Relationship</span>
              <button class="btn-del" @click="store.removeRelationship(store.selectedRel.id)">✕</button>
            </div>

            <label class="lbl">Type</label>
            <select class="inp" :value="store.selectedRel.type"
              @change="store.updateRelationship(store.selectedRel.id, { type: $event.target.value })">
              <option>owned_by</option><option>stores</option><option>has</option><option>custom</option>
            </select>

            <label class="lbl">Return Type</label>
            <select class="inp" :value="store.selectedRel.returnType ?? 'address'"
              @change="store.updateRelationship(store.selectedRel.id, { returnType: $event.target.value })">
              <option value="address">address</option>
              <option value="bool">bool (−1 / 0)</option>
            </select>

            <label class="lbl">Getter Function</label>
            <input class="inp" :value="store.selectedRel.getter"
              @input="store.updateRelationship(store.selectedRel.id, { getter: $event.target.value })"
              placeholder="get_owner" />

            <label class="lbl">Notes</label>
            <input class="inp" :value="store.selectedRel.notes"
              @input="store.updateRelationship(store.selectedRel.id, { notes: $event.target.value })"
              placeholder="Optional note…" />

            <div class="args-header">
              <span class="lbl" style="margin:0">Arguments</span>
              <button class="btn-add-arg" @click="addArg(store.selectedRel.id)">+ arg</button>
            </div>
            <div class="args-list">
              <div v-for="(arg, idx) in (store.selectedRel.args || [])" :key="idx" class="arg-row">
                <select class="inp arg-type"
                  :value="arg.type"
                  @change="updateArg(store.selectedRel.id, idx, 'type', $event.target.value)">
                  <option>slice</option><option>num</option><option>cell</option><option>null</option><option>nan</option>
                </select>
                <input v-if="arg.type !== 'null' && arg.type !== 'nan'"
                  class="inp arg-val"
                  :value="arg.value ?? ''"
                  @input="updateArg(store.selectedRel.id, idx, 'value', $event.target.value)"
                  :placeholder="arg.type === 'slice' ? '@to / @from / addr' : arg.type === 'num' ? '0x1' : 'base64 boc'" />
                <span v-else class="arg-empty">—</span>
                <button class="btn-del" @click="removeArg(store.selectedRel.id, idx)">✕</button>
              </div>
              <div v-if="!(store.selectedRel.args || []).length" class="args-empty">no arguments</div>
            </div>

            <label class="lbl">Manual Status Override</label>
            <div class="status-btns">
              <button v-for="s in ['unknown','consistent','inconsistent']" :key="s"
                class="btn-status" :class="[s, { active: store.selectedRel.status === s }]"
                @click="store.updateRelationship(store.selectedRel.id, { status: s })">
                {{ statusIcon(s) }} {{ s }}
              </button>
            </div>
          </div>
        </transition>
      </aside>
    </div>

    <!-- ── ADD CONTRACT MODAL ──────────────────────────── -->
    <div v-if="showAddNode" class="overlay" @click.self="showAddNode = false">
      <div class="modal">
        <div class="modal-title">Add Contract</div>
        <label class="lbl">Name *</label>
        <input class="inp" v-model="newNode.name" placeholder="MyContract" autofocus />
        <label class="lbl">Address</label>
        <input class="inp" v-model="newNode.address" placeholder="0:abc…" />
        <div class="modal-footer">
          <button class="btn-ghost" @click="showAddNode = false">Cancel</button>
          <button class="btn-run" @click="submitAddNode">Add Contract</button>
        </div>
      </div>
    </div>

    <!-- ── ADD RELATIONSHIP MODAL ──────────────────────── -->
    <div v-if="showAddRel" class="overlay" @click.self="showAddRel = false">
      <div class="modal">
        <div class="modal-title">Add Relationship</div>
        <label class="lbl">From *</label>
        <select class="inp" v-model="newRel.from">
          <option value="" disabled>Select contract…</option>
          <option v-for="n in store.nodes" :key="n.id" :value="n.id">{{ n.name }}</option>
        </select>
        <label class="lbl">To *</label>
        <select class="inp" v-model="newRel.to">
          <option value="" disabled>Select contract…</option>
          <option v-for="n in store.nodes" :key="n.id" :value="n.id">{{ n.name }}</option>
        </select>
        <label class="lbl">Relationship Type</label>
        <select class="inp" v-model="newRel.type">
          <option>owned_by</option><option>stores</option><option>has</option><option>custom</option>
        </select>
        <label class="lbl">Getter Function</label>
        <input class="inp" v-model="newRel.getter" placeholder="get_owner" />
        <div class="modal-footer">
          <button class="btn-ghost" @click="showAddRel = false">Cancel</button>
          <button class="btn-run" @click="submitAddRel">Add Relationship</button>
        </div>
      </div>
    </div>

  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { RouterLink } from 'vue-router'
import { useDiagramStore } from '@/stores/diagram'

const store = useDiagramStore()

// ── Constants ──────────────────────────────────────────────
const NW = 186
const NH = 58
const STATUSES = ['unknown', 'consistent', 'inconsistent', 'checking']

// ── Drag ───────────────────────────────────────────────────
const svgEl    = ref(null)
const dragState = ref(null)

function svgCoords(event) {
  const pt = svgEl.value.createSVGPoint()
  pt.x = event.clientX
  pt.y = event.clientY
  return pt.matrixTransform(svgEl.value.getScreenCTM().inverse())
}

function startDrag(nodeId, event) {
  event.preventDefault()
  const node = store.getNodeById(nodeId)
  const pt   = svgCoords(event)
  dragState.value = { nodeId, ox: pt.x - node.x, oy: pt.y - node.y }
}

function onMouseMove(event) {
  if (!dragState.value) return
  const pt = svgCoords(event)
  store.updateNode(dragState.value.nodeId, {
    x: Math.max(0, pt.x - dragState.value.ox),
    y: Math.max(0, pt.y - dragState.value.oy),
  })
}

function onMouseUp() { dragState.value = null }

// ── Selection ──────────────────────────────────────────────
function selectNode(id) {
  store.selectedNodeId = store.selectedNodeId === id ? null : id
  store.selectedRelId  = null
}
function selectRel(id) {
  store.selectedRelId  = store.selectedRelId === id ? null : id
  store.selectedNodeId = null
}
function clearSelection() {
  store.selectedNodeId = null
  store.selectedRelId  = null
}

// ── Arrow helpers ──────────────────────────────────────────
function edgePt(node, tx, ty) {
  const cx = node.x + NW / 2
  const cy = node.y + NH / 2
  const dx = tx - cx, dy = ty - cy
  if (!dx && !dy) return { x: cx, y: cy }
  const s = Math.min((NW / 2) / Math.abs(dx), (NH / 2) / Math.abs(dy)) * 0.92
  return { x: cx + dx * s, y: cy + dy * s }
}

function bezierParams(fromId, toId, idx, total) {
  const fn = store.getNodeById(fromId)
  const tn = store.getNodeById(toId)
  if (!fn || !tn) return null

  const fcx = fn.x + NW / 2, fcy = fn.y + NH / 2
  const tcx = tn.x + NW / 2, tcy = tn.y + NH / 2

  const from = edgePt(fn, tcx, tcy)
  const to   = edgePt(tn, fcx, fcy)

  const dx  = to.x - from.x, dy  = to.y - from.y
  const len = Math.sqrt(dx * dx + dy * dy) || 1
  const px  = -dy / len, py = dx / len

  const spread = (total - 1) / 2
  const off = (idx - spread) * 28
  const base = total > 1 ? 35 : 0

  const cpx = (from.x + to.x) / 2 + px * (off + base)
  const cpy = (from.y + to.y) / 2 + py * (off + base)

  return { from, to, cpx, cpy }
}

function arrowPath(fromId, toId, idx, total) {
  const p = bezierParams(fromId, toId, idx, total)
  if (!p) return ''
  return `M ${p.from.x} ${p.from.y} Q ${p.cpx} ${p.cpy} ${p.to.x} ${p.to.y}`
}

function arrowMid(fromId, toId, idx, total) {
  const p = bezierParams(fromId, toId, idx, total)
  if (!p) return { x: 0, y: 0 }
  const t = 0.5
  const mx = (1-t)**2 * p.from.x + 2*(1-t)*t * p.cpx + t**2 * p.to.x
  const my = (1-t)**2 * p.from.y + 2*(1-t)*t * p.cpy + t**2 * p.to.y
  // Offset perpendicular to the arrow direction (clockwise 90°).
  // Opposite-direction arrows (e.g. owned_by tf→tfg vs stores tfg→tf)
  // land on opposite sides automatically, eliminating label overlap.
  const tdx = p.to.x - p.from.x
  const tdy = p.to.y - p.from.y
  const tlen = Math.sqrt(tdx * tdx + tdy * tdy) || 1
  return { x: mx + (tdy / tlen) * 13, y: my + (-tdx / tlen) * 13 }
}

// ── Styles & helpers ───────────────────────────────────────
const STATUS_COLORS = {
  unknown:      '#3d5166',
  consistent:   '#22c55e',
  inconsistent: '#ef4444',
  checking:     '#3b82f6',
}
function statusColor(s) { return STATUS_COLORS[s] || STATUS_COLORS.unknown }
function statusIcon(s)  { return { unknown:'○', consistent:'✓', inconsistent:'✗', checking:'◉' }[s] || '○' }

const TYPE_DASH = { owned_by: 'none', stores: '6 3', has: '2 4' }
function dashPattern(type) { return TYPE_DASH[type] || 'none' }

function getNodeName(id) { return store.getNodeById(id)?.name || id }
function truncAddr(a)    { return a.length > 16 ? a.slice(0,8) + '…' + a.slice(-5) : a }

const statusLabel = computed(() => ({
  unknown: 'Not checked', consistent: 'All consistent',
  inconsistent: 'Issues found', checking: 'Checking…',
})[store.overallStatus] || 'Unknown')

const nodeRels = computed(() =>
  !store.selectedNodeId ? [] :
  store.relationships.filter(r => r.from === store.selectedNodeId || r.to === store.selectedNodeId)
)

// ── Arg management ─────────────────────────────────────────
function addArg(relId) {
  const args = [...(store.selectedRel?.args || []), { type: 'slice', value: '@to' }]
  store.updateRelationship(relId, { args })
}
function removeArg(relId, idx) {
  const args = (store.selectedRel?.args || []).filter((_, i) => i !== idx)
  store.updateRelationship(relId, { args })
}
function updateArg(relId, idx, field, val) {
  const args = (store.selectedRel?.args || []).map((a, i) => i === idx ? { ...a, [field]: val } : a)
  store.updateRelationship(relId, { args })
}

// ── Add node ───────────────────────────────────────────────
const showAddNode = ref(false)
const newNode     = ref({ name: '', address: '' })
function submitAddNode() {
  if (!newNode.value.name.trim()) return
  store.addNode({ ...newNode.value })
  newNode.value = { name: '', address: '' }
  showAddNode.value = false
}

// ── Add relationship ───────────────────────────────────────
const showAddRel = ref(false)
const newRel     = ref({ from: '', to: '', type: 'owned_by', getter: 'get_owner' })
function submitAddRel() {
  if (!newRel.value.from || !newRel.value.to) return
  store.addRelationship({ ...newRel.value })
  newRel.value = { from: '', to: '', type: 'owns', getter: 'get_owner' }
  showAddRel.value = false
}

// ── Save layout ─────────────────────────────────────────────
function saveLayout() {
  const blob = new Blob([JSON.stringify(store.asJson, null, 2)], { type: 'application/json' })
  const a    = document.createElement('a')
  a.href     = URL.createObjectURL(blob)
  a.download = 'diagram.json'
  a.click()
  URL.revokeObjectURL(a.href)
}
</script>

<style scoped>
@import url('https://fonts.googleapis.com/css2?family=DM+Mono:ital,wght@0,300;0,400;0,500;1,400&family=Outfit:wght@400;500;600;700&display=swap');

/* ── Loading ─────────────────────────────────────── */
.loading-overlay {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  flex: 1;
  font-size: 11px;
  letter-spacing: 0.1em;
  color: #2d4a63;
}
.loading-dot {
  width: 6px; height: 6px;
  border-radius: 50%;
  background: #38bdf8;
  animation: pulse 1s infinite;
}

/* ── Layout ─────────────────────────────────────────── */
.app {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: #080e18;
  color: #c8d8ea;
  font-family: 'DM Mono', monospace;
  overflow: hidden;
}

/* ── Topbar ─────────────────────────────────────────── */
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
.tab:hover { color: #7896ad; }
.tab.router-link-active {
  background: #0d1826;
  color: #9bb8cc;
  border: 1px solid #1e2d42;
}

.topbar-right { display: flex; gap: 8px; margin-left: auto; }

.overall-pill {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 14px;
  border-radius: 99px;
  font-size: 11px;
  letter-spacing: 0.06em;
  border: 1px solid #1e2d42;
  background: #0d1826;
  transition: all .3s;
}
.overall-pill .pill-dot {
  width: 7px; height: 7px; border-radius: 50%;
  background: currentColor;
}
.overall-pill.consistent   { color: #22c55e; border-color: #14532d; }
.overall-pill.inconsistent { color: #ef4444; border-color: #7f1d1d; }
.overall-pill.checking     { color: #3b82f6; border-color: #1e3a5f; animation: pulse 1s infinite; }
.overall-pill.unknown      { color: #3d5166; }

@keyframes pulse { 0%,100%{opacity:1} 50%{opacity:.5} }

/* ── Buttons ─────────────────────────────────────────── */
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

/* ── Columns ────────────────────────────────────────── */
.columns {
  display: flex;
  flex: 1;
  overflow: hidden;
}

/* ── Side Panel ─────────────────────────────────────── */
.panel {
  width: 260px;
  flex-shrink: 0;
  background: #0a1120;
  border-right: 1px solid #111e30;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  overflow-x: hidden;
}
.panel-right { border-right: none; border-left: 1px solid #111e30; }

.panel-label {
  padding: 12px 14px 8px;
  font-size: 9px;
  letter-spacing: 0.2em;
  color: #2d4a63;
  display: flex;
  align-items: center;
  gap: 6px;
  border-bottom: 1px solid #0f1d2e;
}

.badge {
  background: #111e30;
  color: #3d5166;
  font-size: 9px;
  padding: 1px 6px;
  border-radius: 99px;
}

/* ── Node list ──────────────────────────────────────── */
.node-list, .rel-list { flex-shrink: 0; }

.node-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 14px;
  cursor: pointer;
  border-bottom: 1px solid #0d1826;
  transition: background .1s;
}
.node-row:hover    { background: #0d1826; }
.node-row.selected { background: #0f2038; }

.swatch { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }

.node-row-body { flex: 1; min-width: 0; }
.node-row-name {
  font-size: 11px; font-weight: 500; color: #9bb8cc;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.node-row-addr { font-size: 9px; color: #2d4a63; margin-top: 1px; }

/* ── Relationship list ──────────────────────────────── */
.rel-row {
  padding: 9px 14px;
  cursor: pointer;
  border-bottom: 1px solid #0d1826;
  border-left: 2px solid transparent;
  transition: all .15s;
}
.rel-row:hover       { background: #0d1826; }
.rel-row.selected    { background: #0f2038; }
.rel-row.consistent   { border-left-color: #22c55e44; }
.rel-row.inconsistent { border-left-color: #ef444444; }
.rel-row.checking     { border-left-color: #3b82f644; }

.rel-row-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; }

.rel-row-nodes {
  display: flex; align-items: center; gap: 4px;
  font-size: 10px; color: #7896ad;
  white-space: nowrap; overflow: hidden;
}
.rel-node-name { overflow: hidden; text-overflow: ellipsis; max-width: 80px; }
.rel-mid-arrow { color: #2d4a63; flex-shrink: 0; }
.rel-getter    { font-size: 9px; color: #2d4a63; margin-top: 3px; }

/* ── Type pills ─────────────────────────────────────── */
.type-pill, .mini-type {
  font-size: 9px;
  padding: 1px 7px;
  border-radius: 99px;
  letter-spacing: 0.05em;
  font-weight: 500;
}
.type-pill.owned_by, .mini-type.owned_by { background: #1a3040; color: #38bdf8; }
.type-pill.stores,   .mini-type.stores   { background: #1f1a40; color: #a78bfa; }
.type-pill.has,      .mini-type.has      { background: #0f2e20; color: #34d399; }
.type-pill.custom,   .mini-type.custom   { background: #2a1f10; color: #fbbf24; }

/* ── Status icons ───────────────────────────────────── */
.status-icon { font-size: 11px; }
.status-icon.consistent   { color: #22c55e; }
.status-icon.inconsistent { color: #ef4444; }
.status-icon.checking     { color: #3b82f6; animation: pulse 1s infinite; }
.status-icon.unknown      { color: #2d4a63; }

/* ── Detail box ─────────────────────────────────────── */
.detail-box {
  margin: 8px;
  padding: 12px;
  background: #0d1826;
  border: 1px solid #111e30;
  border-radius: 8px;
  flex-shrink: 0;
}

.detail-title {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 11px;
  font-weight: 500;
  color: #7896ad;
  margin-bottom: 10px;
}

.btn-del {
  background: none; border: none;
  color: #3d5166; cursor: pointer; font-size: 12px;
  padding: 0 2px; line-height: 1;
  transition: color .15s;
}
.btn-del:hover { color: #ef4444; }

.lbl {
  display: block;
  font-size: 9px;
  letter-spacing: 0.12em;
  color: #2d4a63;
  margin-bottom: 4px;
  margin-top: 8px;
}

.inp {
  width: 100%;
  background: #080e18;
  border: 1px solid #111e30;
  border-radius: 5px;
  padding: 7px 10px;
  color: #9bb8cc;
  font-family: 'DM Mono', monospace;
  font-size: 11px;
  outline: none;
  box-sizing: border-box;
  transition: border-color .15s;
}
.inp:focus { border-color: #38bdf8; }
.inp option { background: #0d1826; }

/* ── Connections in node detail ─────────────────────── */
.conn-section { margin-top: 10px; }
.conn-label   { font-size: 9px; letter-spacing: 0.12em; color: #2d4a63; margin-bottom: 5px; }

.mini-rel {
  display: flex; align-items: center; gap: 5px;
  padding: 5px 8px; border-radius: 5px;
  background: #080e18; border: 1px solid #111e30;
  margin-bottom: 4px; cursor: pointer;
  font-size: 9px; transition: border-color .1s;
}
.mini-rel:hover          { border-color: #1e2d42; }
.mini-rel.consistent     { border-left: 2px solid #22c55e; }
.mini-rel.inconsistent   { border-left: 2px solid #ef4444; }
.mini-rel.checking       { border-left: 2px solid #3b82f6; }

.mini-arrow { color: #2d4a63; }
.mini-name  { color: #7896ad; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mini-getter{ color: #2d4a63; }

/* ── Args editor ────────────────────────────────────── */
.args-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 8px;
  margin-bottom: 4px;
}
.btn-add-arg {
  background: none;
  border: 1px solid #1e2d42;
  border-radius: 4px;
  color: #3d5166;
  font-family: 'DM Mono', monospace;
  font-size: 9px;
  padding: 2px 8px;
  cursor: pointer;
  transition: all .15s;
}
.btn-add-arg:hover { border-color: #38bdf8; color: #38bdf8; }
.args-list { display: flex; flex-direction: column; gap: 4px; }
.arg-row { display: flex; align-items: center; gap: 4px; }
.arg-type { width: 64px; flex-shrink: 0; padding: 5px 6px; font-size: 10px; }
.arg-val  { flex: 1; min-width: 0; font-size: 10px; }
.arg-empty { flex: 1; font-size: 9px; color: #2d4a63; text-align: center; }
.args-empty { font-size: 9px; color: #2d4a63; padding: 4px 0; letter-spacing: 0.05em; }

/* ── Status buttons ─────────────────────────────────── */
.status-btns { display: flex; gap: 5px; margin-top: 4px; }
.btn-status {
  flex: 1; padding: 5px 4px;
  background: #080e18; border: 1px solid #111e30;
  border-radius: 5px; color: #3d5166;
  font-family: 'DM Mono', monospace; font-size: 9px;
  cursor: pointer; transition: all .15s;
}
.btn-status.active.consistent   { background:#0a2a14; border-color:#22c55e; color:#22c55e; }
.btn-status.active.inconsistent { background:#2a0a0a; border-color:#ef4444; color:#ef4444; }
.btn-status.active.unknown      { background:#111e30; border-color:#3d5166; color:#7896ad; }
.btn-status:hover               { border-color: #1e2d42; color: #9bb8cc; }

/* ── Canvas ─────────────────────────────────────────── */
.canvas-wrap {
  flex: 1;
  position: relative;
  overflow: auto;
  background: #080e18;
}

.diagram-svg {
  width: 100%;
  height: 100%;
  min-height: 400px;
  display: block;
  cursor: default;
}

.canvas-hint {
  position: absolute;
  bottom: 10px;
  left: 50%;
  transform: translateX(-50%);
  font-size: 9px;
  letter-spacing: 0.1em;
  color: #1a2d40;
  pointer-events: none;
}

/* ── SVG elements ───────────────────────────────────── */
.node-g { cursor: grab; }
.node-g:active, .node-dragging { cursor: grabbing; }

.arrow { cursor: pointer; transition: stroke-width .15s; }
.arrow:hover { stroke-width: 2.5 !important; }
.arrow-selected { stroke-width: 2.5 !important; }

.arrow-lbl {
  paint-order: stroke;
  stroke: #080e18;
  stroke-width: 5px;
  stroke-linejoin: round;
}

/* ── Modal ──────────────────────────────────────────── */
.overlay {
  position: fixed; inset: 0;
  background: #000000bb;
  display: flex; align-items: center; justify-content: center;
  z-index: 100;
  backdrop-filter: blur(2px);
}

.modal {
  background: #0a1120;
  border: 1px solid #1e2d42;
  border-radius: 10px;
  padding: 24px;
  width: 340px;
  box-shadow: 0 20px 60px #00000088;
}

.modal-title {
  font-family: 'Outfit', sans-serif;
  font-size: 14px; font-weight: 600;
  color: #9bb8cc; margin-bottom: 14px;
  letter-spacing: 0.04em;
}

.modal-footer {
  display: flex; justify-content: flex-end;
  gap: 8px; margin-top: 18px;
}

/* ── Transitions ────────────────────────────────────── */
.slide-enter-active, .slide-leave-active { transition: all .2s ease; }
.slide-enter-from  { opacity: 0; transform: translateY(-6px); }
.slide-leave-to    { opacity: 0; transform: translateY(-6px); }
</style>
