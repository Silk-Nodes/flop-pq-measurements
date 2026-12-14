// Traffic: bytes, signed transactions, signature scheme mix, and the signatures
// carried inside ComputeChannel calls, over the last N blocks. Read-only.
// Usage: FLOP_RPC_WS=wss://... N=100 node blocks.mjs
import { ApiPromise, WsProvider } from '@polkadot/api';
const url = process.env.FLOP_RPC_WS;
if (!url) { console.error('set FLOP_RPC_WS to a FLOP RPC websocket'); process.exit(1); }
const N = Number(process.env.N || 100);
const api = await ApiPromise.create({ provider: new WsProvider(url), noInitWarn: true });
const head = (await api.rpc.chain.getHeader()).number.toNumber();
const c = { blocks: N, bytes: 0, extrinsics: 0, signed: 0, sr25519: 0, ed25519: 0, ecdsa: 0, eth: 0,
  opens: 0, settles: 0, verifiedTurns: 0, forceBatch: 0, batchAll: 0 };
const OPEN = /^computeChannel\.(openChannel|openChannelWithOffer|openChannelWithProfiledOffer|forceOpen)$/;
const SETTLE = /^computeChannel\.(settle|forceSettle|certificateSettle)$/;
const walk = call => {
  const n = `${call.section}.${call.method}`;
  if (n === 'utility.forceBatch') c.forceBatch++;
  if (n === 'utility.batchAll') c.batchAll++;
  if (/^utility\.(batch|batchAll|forceBatch)$/.test(n)) return call.args[0].forEach(walk);
  if (OPEN.test(n)) c.opens++;
  if (SETTLE.test(n)) { c.settles++; const vt = call.args[call.args.length - 1]; if (Array.isArray(vt) || vt?.length !== undefined) c.verifiedTurns += vt.length || 0; }
};
let t0, t1;
for (let h = head - N + 1; h <= head; h++) {
  const hash = await api.rpc.chain.getBlockHash(h);
  const [blk, now] = await Promise.all([api.rpc.chain.getBlock(hash), api.query.timestamp.now.at(hash)]);
  if (h === head - N + 1) t0 = now.toNumber(); t1 = now.toNumber();
  for (const x of blk.block.extrinsics) {
    c.extrinsics++; c.bytes += x.encodedLength;
    if (x.isSigned) { c.signed++; const tag = x.toU8a(true)[34]; ({ 0: () => c.ed25519++, 1: () => c.sr25519++, 2: () => c.ecdsa++, 3: () => c.eth++ })[tag]?.(); }
    walk(x.method);
  }
}
const v = api.runtimeVersion;
console.log(JSON.stringify({ runtime: `${v.specName} ${v.specVersion}`, from: head - N + 1, to: head,
  seconds: (t1 - t0) / 1000, ...c, measuredAt: new Date().toISOString() }, null, 2));
await api.disconnect();
