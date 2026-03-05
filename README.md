# TON Consistency Tracker

A visual tool to verify that your TON smart contract system is wired up correctly. Draw a diagram of your contracts, define which getter each relationship uses, then hit **Check All** to confirm the on-chain state matches.

![diagram view showing nodes and arrows colored by status]

## Why

When you deploy or upgrade contracts, ownership and reference pointers can silently break. Instead of manually calling getters one by one, this tool makes every relationship explicit and checkable at a glance.

## Quick start

```sh
npm install
npm run dev
```

Open `http://localhost:5173`. The example diagram loads automatically.

## How to use

**Diagram tab**
- `+ Contract` — add a contract node (name + address)
- `+ Relationship` — connect two contracts, pick a getter and return type
- Click any node or arrow to edit it, or drag nodes to rearrange
- `▶ Check All` — calls each getter on-chain and colors arrows green/red
- `↓ Save Layout` — downloads `diagram.json` with current node positions

**JSON tab**
- Edit addresses, getters, and relationship types in the structured panel or raw JSON textarea
- `↺ Reload file` — discards changes and reloads from `public/diagram.json`
- `↓ Download JSON` — exports the current state

## diagram.json

All contracts and relationships live in `public/diagram.json`. Edit it directly or use the JSON tab. The file is loaded on first run; after that the state is persisted in `localStorage`.

```json
{
  "nodes": [
    { "id": "tf", "name": "TokenFactory", "address": "EQA...", "x": 407, "y": 210, "color": "#a78bfa" }
  ],
  "relationships": [
    {
      "id": "r1", "from": "tf", "to": "tfg",
      "type": "owned_by", "getter": "get_owner",
      "args": [], "returnType": "address", "notes": ""
    }
  ]
}
```

**Relationship fields**

| Field | Values | Description |
|-------|--------|-------------|
| `type` | `owned_by` / `stores` / `has` / `custom` | Visual style only |
| `getter` | any string | Method name called on the `from` contract |
| `returnType` | `address` \| `bool` | How the response is interpreted |
| `args` | array | Arguments passed to the getter |

**Getter args** — each arg has a `type` and optional `value`:

| type | value | Description |
|------|-------|-------------|
| `slice` | address, `@to`, or `@from` | Passed as a user-friendly TON address |
| `num` | integer string | Passed as a number |
| `cell` | base64 BOC | Passed as a cell |
| `null` / `nan` | — | TVM null / NaN |

Use `@to` to automatically pass the target contract's address (useful for `is_*` methods).

## Status colors

| Color | Meaning |
|-------|---------|
| Gray | Not checked yet |
| Blue | Checking… |
| Green | Consistent |
| Red | Inconsistent |

## Tech stack

Vue 3 · Pinia · Vue Router · Vite · [@ton/core](https://github.com/ton-org/ton-core) · [TonAPI](https://tonapi.io) (testnet)
