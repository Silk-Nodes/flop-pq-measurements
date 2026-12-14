# FLOP post-quantum measurements

Read-only measurements of FLOP's public testnet, behind the post-quantum roadmap challenge filed on [flop-labs/yellowpaper](https://github.com/flop-labs/yellowpaper/issues) (builds on #344 and #351 there).

Everything here reads the chain through a public RPC. Nothing signs or sends a transaction.

## Results

| What | Value | Source |
|---|---|---|
| Runtime | flop-testnet 1014049 | all scripts |
| Calls that carry a signature or key | 31 | `census.mjs` |
| of which tagged (`MultiSignature`) | 3 | `census.mjs` |
| of which typed consensus keys | 3 | `census.mjs` |
| of which raw fixed-width bytes, no scheme tag | **25** (ComputeChannel 18, FlopPoui 3, Attest, DA audit, Ghost Tasks, `claim_ethereum`) | `census.mjs` |
| `computeChannel.disputeWindow` | 604,800 blocks | `windows.mjs` |
| `computeChannel.daRetention` | 1,209,600 blocks | `windows.mjs` |
| Dispute calls carry their own evidence | `respond_dispute`: leaf, `enclave_sig`, Merkle path; `settle` and `force_settle`: verified turns | `windows.mjs` |
| `ValidatorAttestation` | 275 B, signature a raw `[u8;64]`, threshold 666,666,666 per billion | `attestations.mjs` |
| `flopPoui` calls in sampled blocks | 0 in 360 pinned blocks: 1,398,142 to 1,398,441 plus 60 spread back to block 1, each decoded with its own runtime (7 spec versions, 0 undecoded); heights and hashes in `results/attestations-blocks-2026-12-14.ndjson` | `attestations.mjs` |

Traffic sample used in the issue (13 Dec 2026, 100 blocks, 203 s): 3,565,854 B, 10,122 signed transactions, 2,716 opens, 1,083 settles, 1,752 verified turns, 81% sr25519 and 19% ed25519 over 20 blocks. A 30-block run with `blocks.mjs` on 14 Dec shows traffic about 40 to 50% higher, so the per-day figures in the issue are a floor. See `results/`.

## Images

The images in the issue, in `img/`:

| File | Shows |
|---|---|
| `flop-pq-1-roadmap.png` | the roadmap as swimlanes, versioning first |
| `flop-pq-2-census.png` | 25 of 31 calls with no scheme tag |
| `flop-pq-3-crypt.png` | encryption gaps |
| `flop-pq-4-where.png` | signatures in 100 blocks |
| `flop-pq-5-sizes.png` | signature and key sizes per scheme |
| `flop-pq-6-storage.png` | block data per design |
| `flop-pq-7-who.png` | who pays: fees against node storage |

## Run it

Needs Node 20 or later.

```bash
npm install
export FLOP_RPC_WS=wss://your-flop-rpc
node scripts/census.mjs
node scripts/windows.mjs
N=30 node scripts/blocks.mjs
N=300 SPREAD=60 HEAD=1398441 OUT=check.ndjson node scripts/attestations.mjs
```

`FLOP_RPC_WS` is any FLOP testnet RPC websocket. Each script prints JSON with the runtime version it read.

## Method and limits

- **Census.** Walks every call's argument types in the runtime metadata. A call counts if an argument holds `MultiSignature`, a typed consensus key or proof, a raw `[u8;64]` or `[u8;65]`, or a `[u8;32]` field named as a key. Wrapper calls (`utility`, `proxy`, `sudo`, `scheduler`) and account ids are left out, since they carry other calls or addresses rather than keys.
- **Scope.** On-chain calls only. Signatures in the SDK, the gateway or DA payloads are not counted.
- **Traffic.** Public RPC connections drop on long runs, so samples are short (30 to 100 blocks). Treat them as a snapshot.
- **Per-day figures** in the issue use the measured block time (1.6 to 2.1 s). At the paper's 1 s target they double.
