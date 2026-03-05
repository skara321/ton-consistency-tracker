# How checks work

Each relationship calls a getter on the `from` contract via [TonAPI v2](https://tonapi.io):

```
GET /v2/blockchain/accounts/{from_address}/methods/{getter}?args={...}
```

The response is interpreted based on `returnType`:
- **`address`** — the returned slice/cell is decoded as a TON address and compared to the `to` contract's address
- **`bool`** — the returned integer is checked to be non-zero (`-1` = true in TVM)

Requests are sent sequentially with a 200 ms gap to avoid rate limiting.

## Data model

**Node**
```
id, name, address, x, y, color
```

**Relationship**
```
id, from, to, type, getter, args[], returnType, notes
[runtime only: status]
```

## File layout

```
src/
├── main.js              # app entry
├── router.js            # two routes: / and /json
├── stores/diagram.js    # all state + on-chain check logic
└── views/
    ├── HomeView.vue     # diagram canvas + panels
    └── JsonView.vue     # structured editor + raw JSON textarea
public/
└── diagram.json         # default data file
```

## Persistence

State is auto-saved to `localStorage` on every change. On first load (no localStorage entry), `public/diagram.json` is fetched. "Reload file" clears localStorage and re-fetches the file.

Node positions are saved to localStorage automatically during drag. Use **↓ Save Layout** to bake the current positions into a downloadable `diagram.json`.
