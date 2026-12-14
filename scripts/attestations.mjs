// Validator attestations: the ValidatorAttestation layout, the approval threshold,
// and how many flopPoui calls appear in the last N blocks plus a sample across history.
// Read-only. Usage: FLOP_RPC_WS=wss://... N=300 SPREAD=60 node attestations.mjs
import { ApiPromise, WsProvider } from '@polkadot/api';
const url = process.env.FLOP_RPC_WS;
if (!url) { console.error('set FLOP_RPC_WS to a FLOP RPC websocket'); process.exit(1); }
const N = Number(process.env.N || 300), SPREAD = Number(process.env.SPREAD || 60);
const api = await ApiPromise.create({ provider: new WsProvider(url), noInitWarn: true });
const lk = api.registry.lookup;
const t = lk.getSiType(api.tx.flopPoui.submitValidatorAttestation.meta.fields[0].type);
const layout = t.def.asComposite.fields.map(f => `${f.name.toString()}: ${lk.getTypeDef(f.type).type}`);
const threshold = (await api.query.flopPoui.validatorAttestationThreshold()).toString();
const head = (await api.rpc.chain.getHeader()).number.toNumber();
const count = {};
const walk = call => { const n = `${call.section}.${call.method}`;
  if (/^utility\.(batch|batchAll|forceBatch)$/.test(n)) return call.args[0].forEach(walk);
  if (call.section === 'flopPoui') count[n] = (count[n] || 0) + 1; };
const heights = [];
for (let h = head - N + 1; h <= head; h++) heights.push(h);
const step = Math.floor(head / SPREAD);
for (let i = 1; i <= SPREAD; i++) heights.push(Math.max(1, head - i * step));
for (const h of heights) {
  const b = await api.rpc.chain.getBlock(await api.rpc.chain.getBlockHash(h));
  b.block.extrinsics.forEach(x => walk(x.method));
}
const v = api.runtimeVersion;
console.log(JSON.stringify({ runtime: `${v.specName} ${v.specVersion}`, head, layout,
  thresholdPerBillion: threshold, blocksSampled: heights.length, flopPouiCalls: count }, null, 2));
await api.disconnect();
