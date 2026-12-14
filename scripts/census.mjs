// Census: every runtime call whose arguments carry a signature or a public key,
// and whether the scheme is tagged (MultiSignature / typed key) or raw bytes.
// Read-only. Usage: FLOP_RPC_WS=wss://... node census.mjs
import { ApiPromise, WsProvider } from '@polkadot/api';
const url = process.env.FLOP_RPC_WS;
if (!url) { console.error('set FLOP_RPC_WS to a FLOP RPC websocket'); process.exit(1); }
const api = await ApiPromise.create({ provider: new WsProvider(url), noInitWarn: true });
const lk = api.registry.lookup;
const SIGNAME = /sig|signature|key|public|enclave|witness|pubkey/i;
function scan(id, name, seen = new Set(), depth = 0) {
  const hits = [];
  if (depth > 8) return hits;
  const t = lk.getSiType(id); const path = t.path.map(String).join('::'); const d = t.def;
  if (d.isComposite || d.isVariant) { if (seen.has(`${id}`)) return hits; seen.add(`${id}`); } // loop guard for structs and enums only
  if (/RuntimeCall$|AccountId32$/.test(path)) return hits; // wrapped calls and account ids are not keys
  if (/MultiSignature$/.test(path)) return [{ kind: 'tagged', what: 'MultiSignature', field: name }];
  if (/sp_consensus_babe|sp_session|SessionKeys|aleph|authority_discovery|EquivocationProof/i.test(path) && /Proof|Keys/.test(path))
    return [{ kind: 'typed', what: path.split('::').pop(), field: name }];
  if (d.isArray) {
    const len = d.asArray.len.toNumber(); const inner = lk.getSiType(d.asArray.type).def;
    if (inner.isPrimitive && inner.asPrimitive.isU8 && [64, 65].includes(len)) return [{ kind: 'raw', what: `[u8;${len}]`, field: name }];
    if (inner.isPrimitive && inner.asPrimitive.isU8 && len === 32 && SIGNAME.test(name || '')) return [{ kind: 'raw', what: '[u8;32] key', field: name }];
    return scan(d.asArray.type, name, seen, depth + 1); // arrays of keys, e.g. [[u8;32];2]
  }
  if (d.isComposite) for (const f of d.asComposite.fields) hits.push(...scan(f.type, f.name.isSome ? f.name.unwrap().toString() : name, seen, depth + 1));
  if (d.isVariant) for (const v of d.asVariant.variants) for (const f of v.fields) hits.push(...scan(f.type, f.name.isSome ? f.name.unwrap().toString() : name, seen, depth + 1));
  if (d.isSequence) hits.push(...scan(d.asSequence.type, name, seen, depth + 1));
  if (d.isTuple) for (const x of d.asTuple) hits.push(...scan(x, name, seen, depth + 1));
  if (d.isCompact) hits.push(...scan(d.asCompact.type, name, seen, depth + 1));
  return hits;
}
const rows = [];
for (const [pallet, calls] of Object.entries(api.tx)) for (const [call, fn] of Object.entries(calls)) {
  const hits = fn.meta.fields.flatMap(f => scan(f.type, f.name.isSome ? f.name.unwrap().toString() : ''));
  if (!hits.length) continue;
  const kind = hits.some(h => h.kind === 'tagged') ? 'tagged' : hits.some(h => h.kind === 'typed') ? 'typed' : 'raw';
  rows.push({ call: `${pallet}.${call}`, kind, fields: [...new Set(hits.map(h => `${h.field}: ${h.what}`))].join(', ') });
}
const v = api.runtimeVersion;
const out = { runtime: `${v.specName} ${v.specVersion}`, total: rows.length,
  tagged: rows.filter(r => r.kind === 'tagged').length, typed: rows.filter(r => r.kind === 'typed').length,
  raw: rows.filter(r => r.kind === 'raw').length, calls: rows };
console.log(JSON.stringify(out, null, 2));
await api.disconnect();
