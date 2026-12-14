// Validator attestations: the ValidatorAttestation layout, the approval threshold, and
// every flopPoui call in a pinned block sample. Each block is decoded with the runtime
// that produced it, and each sampled block is written as one line (height, hash, spec,
// extrinsic count, flopPoui calls) so the result can be re-checked block by block.
// Resumable: rerun with the same OUT and HEAD to continue after a disconnect.
// Read-only. Usage: FLOP_RPC_WS=wss://... N=300 SPREAD=60 HEAD=<height> OUT=file.ndjson node attestations.mjs
import { ApiPromise, WsProvider } from '@polkadot/api';
import fs from 'node:fs';
const url = process.env.FLOP_RPC_WS;
if (!url) { console.error('set FLOP_RPC_WS to a FLOP RPC websocket'); process.exit(1); }
const N = Number(process.env.N || 300), SPREAD = Number(process.env.SPREAD || 60);
const OUT = process.env.OUT || 'attestations-blocks.ndjson';
const api = await ApiPromise.create({ provider: new WsProvider(url), noInitWarn: true });
const head = Number(process.env.HEAD || (await api.rpc.chain.getHeader()).number.toNumber());
const heights = [];
for (let h = head - N + 1; h <= head; h++) heights.push(h);
const step = Math.floor(head / SPREAD);
for (let i = 1; i <= SPREAD; i++) heights.push(Math.max(1, head - i * step));
const done = new Set(fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l).height) : []);
const regs = new Map();
for (const h of heights) {
  if (done.has(h)) continue;
  const hash = (await api.rpc.chain.getBlockHash(h)).toHex();
  const blk = await api._rpcCore.provider.send('chain_getBlock', [hash]);
  const rv = await api.rpc.state.getRuntimeVersion(hash);
  const spec = rv.specVersion.toNumber();
  if (!regs.has(spec)) regs.set(spec, (await api.getBlockRegistry((await api.rpc.chain.getBlockHash(h)).toU8a())).registry);
  const reg = regs.get(spec);
  const hasPoui = reg.metadata.pallets.some(p => p.name.toString() === 'FlopPoui');
  const calls = {}; let undecoded = 0;
  const walk = c => { const n = `${c.section}.${c.method}`;
    if (/^utility\.(batch|batchAll|forceBatch)$/.test(n)) return c.args[0].forEach(walk);
    if (c.section === 'flopPoui') calls[n] = (calls[n] || 0) + 1; };
  for (const x of blk.block.extrinsics) {
    try { walk(reg.createType('Extrinsic', x).method); } catch { undecoded++; }
  }
  fs.appendFileSync(OUT, JSON.stringify({ height: h, hash, spec, extrinsics: blk.block.extrinsics.length, flopPouiPallet: hasPoui, flopPoui: calls, undecoded }) + '\n');
}
const lk = api.registry.lookup;
const t = lk.getSiType(api.tx.flopPoui.submitValidatorAttestation.meta.fields[0].type);
const layout = t.def.asComposite.fields.map(f => `${f.name.toString()}: ${lk.getTypeDef(f.type).type}`);
const threshold = (await api.query.flopPoui.validatorAttestationThreshold()).toString();
const rows = fs.readFileSync(OUT, 'utf8').trim().split('\n').map(l => JSON.parse(l)).filter(r => heights.includes(r.height));
const total = {}; rows.forEach(r => Object.entries(r.flopPoui).forEach(([k, n]) => total[k] = (total[k] || 0) + n));
const v = api.runtimeVersion;
console.log(JSON.stringify({ runtime: `${v.specName} ${v.specVersion}`, head, layout, thresholdPerBillion: threshold,
  blocksPlanned: heights.length, blocksSampled: rows.length,
  blocksWithPouiPallet: rows.filter(r => r.flopPouiPallet).length,
  undecodedExtrinsics: rows.reduce((a, r) => a + r.undecoded, 0),
  specs: [...new Set(rows.map(r => r.spec))].sort(), flopPouiCalls: total, perBlock: OUT }, null, 2));
await api.disconnect();
