// Windows and dispute evidence: ComputeChannel / DA retention constants, and the
// arguments of the dispute and settle calls (to see what evidence they carry). Read-only.
// Usage: FLOP_RPC_WS=wss://... node windows.mjs
import { ApiPromise, WsProvider } from '@polkadot/api';
const url = process.env.FLOP_RPC_WS;
if (!url) { console.error('set FLOP_RPC_WS to a FLOP RPC websocket'); process.exit(1); }
const api = await ApiPromise.create({ provider: new WsProvider(url), noInitWarn: true });
const want = /window|timeout|deadline|dispute|retention|custody|unbonding/i;
const constants = {};
for (const [p, cs] of Object.entries(api.consts)) for (const [k, v] of Object.entries(cs))
  if (want.test(k)) constants[`${p}.${k}`] = v.toString();
const calls = {};
for (const c of ['respondDispute', 'settle', 'forceSettle', 'certificateSettle', 'reportToplocMismatch', 'resolveToplocEscalation'])
  calls[`computeChannel.${c}`] = api.tx.computeChannel[c].meta.args.map(a => `${a.name}: ${a.type}`);
const v = api.runtimeVersion;
console.log(JSON.stringify({ runtime: `${v.specName} ${v.specVersion}`, constants, calls }, null, 2));
await api.disconnect();
