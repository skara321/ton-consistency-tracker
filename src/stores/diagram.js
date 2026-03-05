import { defineStore } from 'pinia'
import { ref, computed, watch } from 'vue'
import { Address, Cell, beginCell } from '@ton/core'

export const useDiagramStore = defineStore('diagram', () => {
  const nodes = ref([])
  const relationships = ref([])
  const loading = ref(true)

  const selectedNodeId = ref(null)
  const selectedRelId = ref(null)

  const selectedNode = computed(() => nodes.value.find(n => n.id === selectedNodeId.value) || null)
  const selectedRel = computed(() => relationships.value.find(r => r.id === selectedRelId.value) || null)

  function getNodeById(id) {
    return nodes.value.find(n => n.id === id)
  }

  const COLORS = ['#38bdf8', '#a78bfa', '#f472b6', '#34d399', '#fbbf24', '#fb923c', '#60a5fa', '#f87171']

  // ── Load / export ──────────────────────────────────────────

  const LS_KEY = 'ton-diagram'

  function loadData(data) {
    nodes.value = (data.nodes || []).map(n => ({ ...n }))
    relationships.value = (data.relationships || []).map(r => ({
      status: 'unknown',
      notes: '',
      args: [],
      returnType: 'address',
      ...r,
    }))
    selectedNodeId.value = null
    selectedRelId.value = null
  }

  function persist() {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(asJson.value))
    } catch (_) { }
  }

  async function init() {
    loading.value = true
    try {
      const saved = localStorage.getItem(LS_KEY)
      if (saved) {
        loadData(JSON.parse(saved))
      } else {
        const res = await fetch('/diagram.json')
        const data = await res.json()
        loadData(data)
      }
    } catch (e) {
      console.error('Failed to load diagram', e)
    } finally {
      loading.value = false
    }
  }

  async function resetToFile() {
    loading.value = true
    try {
      localStorage.removeItem(LS_KEY)
      const res = await fetch('/diagram.json')
      const data = await res.json()
      loadData(data)
    } catch (e) {
      console.error('Failed to reload diagram.json', e)
    } finally {
      loading.value = false
    }
  }

  // Plain object snapshot — status is runtime state, excluded from file
  const asJson = computed(() => ({
    nodes: nodes.value.map(({ id, name, address, x, y, color }) =>
      ({ id, name, address, x, y, color })
    ),
    relationships: relationships.value.map(({ id, from, to, type, getter, args, notes, returnType }) =>
      ({ id, from, to, type, getter, args: args ?? [], notes, returnType: returnType ?? 'address' })
    ),
  }))

  // ── Nodes ──────────────────────────────────────────────────

  function addNode(data) {
    nodes.value.push({
      id: 'node_' + Date.now(),
      address: '',
      x: 80 + Math.random() * 500,
      y: 80 + Math.random() * 350,
      color: COLORS[nodes.value.length % COLORS.length],
      ...data,
    })
  }

  function removeNode(id) {
    nodes.value = nodes.value.filter(n => n.id !== id)
    relationships.value = relationships.value.filter(r => r.from !== id && r.to !== id)
    if (selectedNodeId.value === id) selectedNodeId.value = null
  }

  function updateNode(id, updates) {
    const n = nodes.value.find(n => n.id === id)
    if (n) Object.assign(n, updates)
  }

  // ── Relationships ──────────────────────────────────────────

  function addRelationship(data) {
    relationships.value.push({ id: 'rel_' + Date.now(), status: 'unknown', notes: '', ...data })
  }

  function removeRelationship(id) {
    relationships.value = relationships.value.filter(r => r.id !== id)
    if (selectedRelId.value === id) selectedRelId.value = null
  }

  function updateRelationship(id, updates) {
    const r = relationships.value.find(r => r.id === id)
    if (r) Object.assign(r, updates)
  }

  // ── Status helpers ─────────────────────────────────────────

  function getNodeStatus(nodeId) {
    const rels = relationships.value.filter(r => r.from === nodeId || r.to === nodeId)
    if (!rels.length) return 'unknown'
    if (rels.some(r => r.status === 'inconsistent')) return 'inconsistent'
    if (rels.some(r => r.status === 'checking')) return 'checking'
    if (rels.every(r => r.status === 'consistent')) return 'consistent'
    return 'unknown'
  }

  const connectionGroups = computed(() => {
    const map = new Map()
    relationships.value.forEach(r => {
      const key = `${r.from}|${r.to}`
      if (!map.has(key)) map.set(key, [])
      map.get(key).push(r)
    })
    return map
  })

  const overallStatus = computed(() => {
    const s = relationships.value.map(r => r.status)
    if (!s.length) return 'unknown'
    if (s.some(x => x === 'inconsistent')) return 'inconsistent'
    if (s.some(x => x === 'checking')) return 'checking'
    if (s.every(x => x === 'consistent')) return 'consistent'
    return 'unknown'
  })

  // ── Address helpers ────────────────────────────────────────

  function normalizeAddr(addr) {
    try {
      return Address.parse(addr).toRawString().toLowerCase()
    } catch {
      return addr.toLowerCase().trim()
    }
  }

  function addressFromBoc(hex) {
    try {
      const cell = Cell.fromHex(hex)

      // Strategy 1: address is stored directly in the cell's own bits (slice type)
      try {
        return cell.beginParse().loadAddress().toRawString().toLowerCase()
      } catch { }

      // Strategy 2: address is stored in the first cell reference
      if (cell.refs.length > 0) {
        try {
          return cell.refs[0].beginParse().loadAddress().toRawString().toLowerCase()
        } catch { }
      }

      console.warn('[TON] Could not extract address from BOC:', hex.slice(0, 32) + '…')
      return null
    } catch (e) {
      console.warn('[TON] Cell.fromHex failed:', e.message)
      return null
    }
  }

  function addrToSliceBoc(addr) {
    try {
      return beginCell()
        .storeAddress(Address.parse(addr))
        .endCell()
        .toBoc()
        .toString('base64')
    } catch {
      return null
    }
  }

  // ── Real on-chain check ────────────────────────────────────

  const TONAPI_BASE = '/tonapi/v2/blockchain/accounts'

  // Build args query param values for TonAPI.
  // Slice args are passed as user-friendly addresses (EQ…/UQ…), num as strings,
  // cell as base64 BOC. "@to" / "@from" resolve to the respective node's address.
  function buildArgsParams(rel, fromNode, toNode) {
    return (rel.args ?? []).flatMap(arg => {
      if (arg.type === 'slice') {
        let addr = arg.value ?? ''
        if (addr === '@to') addr = toNode?.address?.trim() ?? ''
        if (addr === '@from') addr = fromNode?.address?.trim() ?? ''
        try { return [Address.parse(addr).toString()] } catch { return [] }
      }
      if (arg.type === 'num') return [String(arg.value ?? '0')]
      if (arg.type === 'cell') return arg.value ? [arg.value] : []
      if (arg.type === 'null') return ['null']
      if (arg.type === 'nan') return ['nan']
      return []
    })
  }

  async function checkRelationship(rel) {
    const fromNode = getNodeById(rel.from)
    const toNode = getNodeById(rel.to)

    if (!fromNode?.address?.trim() || !toNode?.address?.trim()) {
      rel.status = 'unknown'
      return
    }

    rel.status = 'checking'

    try {
      const fromEnc = encodeURIComponent(fromNode.address.trim())
      let url = `${TONAPI_BASE}/${fromEnc}/methods/${rel.getter}`

      const argValues = buildArgsParams(rel, fromNode, toNode)
      if (argValues.length > 0) {
        url += '?' + argValues.map(v => `args=${encodeURIComponent(v)}`).join('&')
      }

      const res = await fetch(url)
      const text = await res.text()
      let data
      try { data = JSON.parse(text) }
      catch { console.error('[TON] Non-JSON response:', text.slice(0, 120)); rel.status = 'inconsistent'; return }

      if (!data.success || data.exit_code !== 0) {
        rel.status = 'inconsistent'
        return
      }

      const stack = data.stack ?? []
      const item = stack[0]

      if (rel.returnType === 'bool') {
        // getter returns -1 (true) or 0 (false) as TVM integer
        if (item?.type === 'num') {
          rel.status = item.num !== '0x0' && item.num !== '0' ? 'consistent' : 'inconsistent'
        } else {
          rel.status = 'inconsistent'
        }
      } else {
        // owns / stores / custom — getter returns an address
        // Log the raw item once so the response format is visible during dev
        console.log('[TON] stack item:', JSON.stringify(item))
        let returnedAddr = null
        if (item?.type === 'slice') returnedAddr = addressFromBoc(item.slice)
        else if (item?.type === 'cell') returnedAddr = addressFromBoc(item.cell)

        if (!returnedAddr) {
          rel.status = 'inconsistent'
          return
        }
        rel.status = returnedAddr === normalizeAddr(toNode.address) ? 'consistent' : 'inconsistent'
      }
    } catch (e) {
      console.error(`Check failed [${rel.id}]`, e)
      rel.status = 'inconsistent'
    }
  }

  async function checkAll() {
    //await Promise.all(relationships.value.map(r => checkRelationship(r)))
    for (const r of relationships.value) {
      await checkRelationship(r)
      await new Promise(resolve => setTimeout(resolve, 200))
    }
  }

  async function clearStorage() {
    localStorage.clear();
    window.location.reload();
  }

  // Save to localStorage whenever nodes or relationships change
  watch([nodes, relationships], persist, { deep: true })

  return {
    nodes, relationships, loading, selectedNodeId, selectedRelId,
    selectedNode, selectedRel, connectionGroups, overallStatus, asJson,
    getNodeById, addNode, removeNode, updateNode,
    addRelationship, removeRelationship, updateRelationship,
    getNodeStatus, checkAll, clearStorage, loadData, init, resetToFile,
  }
})
