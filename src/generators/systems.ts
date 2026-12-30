import type { Generator } from './core';
import { code, near } from './core';
import { bin, blockSize, decodeFloat, hex, simulateCache, simulatePipeline, toSigned, toUnsigned, translate, type Instr, type VmConfig } from '@/algos/systems';
import { layoutStruct, C_TYPES } from '@/algos/layout';

export const systemsGenerators: Generator[] = [
  {
    id: 'gen-sys-cache-misses', v: 1, title: 'Count cache misses', lesson: 'sys-6.4b', difficulty: 3, type: 'calc', time: 150, tags: ['cache-simulation', 'cache-organization'],
    make: (r) => {
      const S = r.pick([2, 4]); const E = r.pick([1, 1, 2]); const B = r.pick([4, 8, 16]); const C = S * E * B; const hot = Array.from({ length: 3 }, () => r.int(0, 3 * C - 1));
      const addrs = Array.from({ length: 8 }, (_, i) => { const p = r.next(); if (i && p < 0.3) return hot[r.int(0, 2)]; if (p < 0.55) return (hot[r.int(0, 2)] + S * B * r.int(1, 2)) % (4 * C); return hot[r.int(0, 2)] ^ r.int(0, B - 1); });
      const st = simulateCache({ S, E, B }, addrs); const m = st.filter((s) => !s.hit).length; const blocks = new Set(addrs.map((a) => Math.floor(a / B))).size; const dm = simulateCache({ S: S * E, E: 1, B }, addrs).filter((s) => !s.hit).length; const noSpatial = new Set(addrs).size;
      return {
        stem: `A cache starts empty. It has **${S} sets**, **${E} line${E > 1 ? 's' : ''} per set** and **${B}-byte blocks**, with LRU replacement. The CPU reads one byte at each of these addresses, in order:\n\n${addrs.map((a) => code(a)).join(', ')}\n\nHow many of the 8 accesses miss?`,
        right: [`${m}`], wrong: [[`${blocks}`, `${blocks} is the number of distinct blocks. That counts only cold misses and overlooks blocks that were evicted and fetched again, if any.`], [`${dm}`, `This is the result for a direct-mapped cache with ${S * E} sets. Check how many sets and ways this cache has.`], [`${noSpatial}`, `This treats every distinct address as a miss, ignoring that a miss loads all ${B} bytes of the block.`], [`${8 - m}`, 'This is the number of hits.']], filler: near(m, '', 'Retrace the sequence; one access has been classified wrongly.'),
        explanation: `Block number = address ÷ ${B}; set = block mod ${S}; tag = block ÷ ${S}.\n\n| addr | set | tag | result |\n|---|---|---|---|\n${st.map((s) => `| ${s.addr} | ${s.set} | ${s.tag} | ${s.hit ? 'hit' : s.evicted !== undefined ? `miss, evicts tag ${s.evicted}` : 'miss'} |`).join('\n')}\n\nTotal misses: **${m}**.`,
        hint: `Convert every address to a block number first (divide by ${B}), then see which blocks share a set.`, diagram: { name: 'cachegeom', props: { S, E, B } }, params: { S, E, B, addrs, misses: m },
      };
    },
  },
  {
    id: 'gen-sys-cache-fields', v: 1, title: 'Split an address into tag, set and offset', lesson: 'sys-6.4a', difficulty: 2, type: 'calc', time: 90, tags: ['cache-organization'],
    make: (r) => {
      const b = r.int(3, 6); const s = r.int(3, 7); const E = r.pick([1, 2, 4, 8]); const addr = r.int(2 ** 14, 2 ** 20 - 1); const set = Math.floor(addr / 2 ** b) % 2 ** s; const tag = Math.floor(addr / 2 ** (b + s)); const size = 2 ** (b + s) * E;
      return {
        stem: `A **${size >= 1024 ? `${size / 1024} KB` : `${size}-byte`}**, ${E === 1 ? 'direct-mapped' : `${E}-way set associative`} cache uses **${2 ** b}-byte blocks**. Which set does the byte at address ${code(hex(addr))} map to?`,
        right: [`Set ${set}`], wrong: [[`Set ${Math.floor(addr / 2 ** b) % (2 ** s * E)}`, E === 1 ? 'Recheck the number of sets.' : `This uses ${2 ** s * E} sets, the total number of lines. Associativity divides the set count: S = C / (E·B).`], [`Set ${addr % 2 ** s}`, `This takes the low ${s} bits of the address, but the lowest ${b} bits are the block offset. The set index sits just above them.`], [`Set ${tag % 2 ** s}`, 'These bits belong to the tag, above the set index.'], [`Set ${addr % 2 ** b}`, 'This is the block offset.']], filler: (k) => [`Set ${(set + k) % 2 ** s}`, 'Off by a bit position: recount b and s.'],
        explanation: `$S = C/(E \\cdot B) = ${size}/(${E} \\cdot ${2 ** b}) = ${2 ** s}$ sets, so $s = ${s}$ and $b = ${b}$.\n\nBlock number = \`${hex(addr)} >> ${b}\` = ${Math.floor(addr / 2 ** b)}. Set = ${Math.floor(addr / 2 ** b)} mod ${2 ** s} = **${set}**; tag = ${code(hex(tag))}, offset = ${addr % 2 ** b}.`,
        hint: 'Find the number of sets first: S = C / (E × B).', params: { s, b, E, addr, set },
      };
    },
  },
  {
    id: 'gen-sys-vpn', v: 1, title: 'Virtual page number and offset', lesson: 'sys-9.6a', difficulty: 1, type: 'calc', time: 60, tags: ['address-translation', 'pages'],
    make: (r) => {
      const p = r.pick([12, 12, 13, 14, 16]); const va = r.int(2 ** 24, 2 ** 32 - 1); const vpn = Math.floor(va / 2 ** p); const vpo = va % 2 ** p; const f = (a: number, b: number) => `VPN ${code(hex(a))}, VPO ${code(hex(b))}`; const np = p === 12 ? 13 : 12;
      return {
        stem: `Virtual addresses are 32 bits and pages are **${2 ** p / 1024} KB**. Split the virtual address ${code(hex(va, 8))} into its virtual page number and page offset.`,
        right: [f(vpn, vpo)], wrong: [[f(Math.floor(va / 2 ** np), va % 2 ** np), `This splits at bit ${np}, which would be right for ${2 ** np / 1024} KB pages.`], [f(vpo, vpn), 'The fields are swapped: the page number is the high part.'], [f(Math.floor(va / 2 ** (p - 4)), va % 2 ** (p - 4)), `This uses ${p - 4} offset bits, one hex digit too few.`], [f(Math.floor(va / 2 ** (32 - p)), va % 2 ** (32 - p)), `This gives the page number ${p} bits; it is the offset that has ${p} bits.`]], filler: (k) => [f(Math.floor(va / 2 ** (p + k)), va % 2 ** (p + k)), `This splits at bit ${p + k}, not at bit ${p}.`],
        explanation: `${2 ** p / 1024} KB = $2^{${p}}$ bytes, so the low ${p} bits are the offset and the high ${32 - p} bits are the VPN.\n\n\`VPO = va & ${hex(2 ** p - 1)}\` = ${code(hex(vpo))}\n\n\`VPN = va >> ${p}\` = ${code(hex(vpn))}`, hint: 'The offset must be able to name every byte in one page.', params: { p, va, vpn, vpo },
      };
    },
  },
  {
    id: 'gen-sys-translate', v: 1, title: 'Translate through a TLB and page table', lesson: 'sys-9.6b', difficulty: 4, type: 'calc', time: 180, tags: ['tlb', 'address-translation'],
    make: (r) => {
      const c: VmConfig = { vaBits: 12, paBits: 10, pageBits: 6, tlbSets: 4, tlb: [], pt: {} }; const vpns = r.shuffle(Array.from({ length: 16 }, (_, i) => i + r.int(0, 2) * 16)).slice(0, 8); const ppns = r.shuffle(Array.from({ length: 16 }, (_, i) => i));
      vpns.forEach((v, i) => { c.pt[v] = { ppn: ppns[i], valid: i < 6 }; }); // Direct-mapped TLB: a later fill replaces whatever was in the set.
      vpns.slice(0, 3).forEach((v) => { c.tlb = c.tlb.filter((x) => x.set !== v % 4); c.tlb.push({ set: v % 4, tag: Math.floor(v / 4), ppn: c.pt[v].ppn, valid: true }); });
      const vpn = vpns[r.pick([0, 1, 3, 4, 6])]; const va = vpn * 64 + r.int(1, 63); const t = translate(c, va); const pte = c.pt[vpn];
      const opt = (hit: boolean, pa?: number) => (pa === undefined ? 'TLB miss, then a page fault' : `TLB ${hit ? 'hit' : 'miss'}, physical address ${code(hex(pa, 3))}`);
      const wrong: [string, string][] = t.fault ? [[opt(false, pte.ppn * 64 + t.vpo), 'The PTE exists but its valid bit is 0, so its PPN must not be used.'], [opt(true, pte.ppn * 64 + t.vpo), 'No TLB entry matches both the set and the tag.'], [opt(false, va % 1024), 'Truncating the virtual address is not translation.']]
        : [[opt(!t.tlbHit, t.pa), t.tlbHit ? 'A valid TLB entry in the right set has a matching tag, so this is a hit.' : 'No valid TLB entry in that set has a matching tag. The page table supplies the PPN.'], [opt(t.tlbHit, t.vpo * 16 + t.ppn!), 'The PPN and page offset are concatenated in the wrong order.'], [opt(false), 'The PTE is valid, so there is no fault.']];
      return {
        stem: `A machine has 12-bit virtual addresses, 10-bit physical addresses, **64-byte pages** and a direct-mapped **4-entry TLB**.\n\n**TLB**\n\n| set | tag | PPN | valid |\n|---|---|---|---|\n${[0, 1, 2, 3].map((s) => { const e = c.tlb.filter((x) => x.set === s).at(-1); return e ? `| ${s} | ${hex(e.tag)} | ${hex(e.ppn)} | 1 |` : `| ${s} | – | – | 0 |`; }).join('\n')}\n\n**Page table (relevant entries)**\n\n| VPN | PPN | valid |\n|---|---|---|\n${vpns.slice().sort((a, b) => a - b).map((v) => `| ${hex(v)} | ${hex(c.pt[v].ppn)} | ${c.pt[v].valid ? 1 : 0} |`).join('\n')}\n\nWhat happens on a read of virtual address ${code(hex(va, 3))}?`,
        right: [opt(t.tlbHit, t.pa)], wrong, filler: (k) => [opt(k % 2 === 0, ((t.ppn ?? pte.ppn) ^ k) * 64 + t.vpo), 'This uses the PPN of a different page.'],
        explanation: `Offset = low 6 bits = ${code(hex(t.vpo))}; VPN = ${code(hex(t.vpn))}.\n\nTLB set = VPN mod 4 = ${t.tlbi}; TLB tag = VPN ÷ 4 = ${code(hex(t.tlbt))}. ${t.tlbHit ? 'The entry in that set is valid and its tag matches: **hit**.' : 'No valid entry with that tag: **miss**, so consult the page table.'}\n\n${t.fault ? 'The PTE has valid = 0, so the MMU raises a **page fault**.' : `PPN = ${code(hex(t.ppn!))}, so PA = PPN × 64 + offset = ${code(hex(t.pa!, 3))}.`}`,
        hint: 'Split the address at bit 6, then split the VPN again at bit 2 for the TLB.', params: { ...t },
      };
    },
  },
  {
    id: 'gen-sys-twos', v: 1, title: "Decode two's complement", lesson: 'sys-2.2a', difficulty: 1, type: 'calc', time: 45, tags: ['twos-complement'],
    make: (r) => {
      const w = r.pick([6, 8, 8]); const u = r.int(2 ** (w - 1) + 1, 2 ** w - 2); const x = toSigned(u, w); const sm = -(u - 2 ** (w - 1)); const oc = -(2 ** w - 1 - u);
      return {
        stem: `The ${w}-bit pattern ${code(bin(u, w))} is read as a **two's-complement** integer. What is its value?`, right: [`${x}`],
        wrong: [[`${u}`, 'This is the unsigned interpretation. In two\'s complement the leading bit has negative weight.'], [`${sm}`, 'This is sign-magnitude: the leading bit is not merely a minus sign.'], [`${oc}`, `This is ones' complement: after inverting you still need to add 1.`], [`${-u}`, 'The magnitude is not the unsigned value.']], filler: (k) => [`${x - k}`, 'Recheck the place values.'],
        explanation: `The top bit has weight $-2^{${w - 1}} = ${-(2 ** (w - 1))}$; the other bits sum to ${u - 2 ** (w - 1)}. So the value is ${-(2 ** (w - 1))} + ${u - 2 ** (w - 1)} = **${x}**.\n\nShortcut: ${u} − $2^{${w}}$ = ${x}.`, diagram: { name: 'bits', props: { groups: [{ bits: bin(u, w)[0], label: `−2^${w - 1}` }, { bits: bin(u, w).slice(1), label: `sum = ${u - 2 ** (w - 1)}` }] } }, params: { w, u, x },
      };
    },
  },
  {
    id: 'gen-sys-add', v: 1, title: 'Fixed-width addition', lesson: 'sys-2.3a', difficulty: 2, type: 'calc', time: 70, tags: ['integer-overflow', 'twos-complement'],
    make: (r) => {
      const w = 8; const pos = r.bool(); const x = pos ? r.int(70, 120) : -r.int(70, 120); const y = pos ? r.int(60, 120) : -r.int(60, 120); const t = x + y; const res = toSigned(toUnsigned(t, w), w); const lim = pos ? 127 : -128;
      return {
        stem: `Two 8-bit two's-complement registers hold ${x} and ${y}. The hardware adds them and keeps the low 8 bits. What value does the 8-bit result represent?`, right: [`${res}`],
        wrong: [[`${t}`, `The true sum, ${t}, is outside [−128, 127], so 8 bits cannot represent it.`], [`${lim}`, 'Hardware addition wraps; it does not saturate at the limit.'], [`${toUnsigned(t, w)}`, 'This is the unsigned reading of the result bits.'], [`${-t}`, 'Overflow does not simply negate the result.']], filler: near(res),
        explanation: `True sum = ${t}. ${pos ? 'Positive overflow subtracts' : 'Negative overflow adds'} $2^8$: ${t} ${pos ? '−' : '+'} 256 = **${res}**. Two operands of the same sign gave a result of the opposite sign${res === 0 ? ' (or zero)' : ''}, the signature of overflow.`, hint: 'The representable range is −128…127. Wrap modulo 256.', params: { x, y, res },
      };
    },
  },
  {
    id: 'gen-sys-float', v: 1, title: 'Decode a tiny float', lesson: 'sys-2.4a', difficulty: 3, type: 'calc', time: 120, tags: ['ieee-float'],
    make: (r) => {
      const [k, n] = r.pick([[4, 3], [3, 4], [4, 3]] as const); const den = r.next() < 0.3; const exp = den ? 0 : r.int(1, 2 ** k - 2); const frac = r.int(1, 2 ** n - 1); const sign = r.int(0, 1); const bits = sign * 2 ** (k + n) + exp * 2 ** n + frac; const d = decodeFloat(bits, k, n); const s = sign ? '−' : ''; const show = (M: number, E: number) => `$${s}${fracTex(M, n)} \\times 2^{${E}}$`;
      return {
        stem: `${k + n + 1 === 8 ? 'An' : 'A'} ${k + n + 1}-bit IEEE-style float has 1 sign bit, **${k} exponent bits** and **${n} fraction bits**. What value does ${code(`${bin(sign, 1)} ${bin(exp, k)} ${bin(frac, n)}`)} encode?`, right: [show(d.M, d.E)],
        wrong: [den ? [show(d.M + 1, d.E), 'With an all-zero exponent field the value is denormalized: there is no implicit leading 1.'] : [show(frac / 2 ** n, d.E), 'A normalized number has an implicit leading 1 in the significand.'], den ? [show(d.M, -d.bias), `For denormalized values E = 1 − bias = ${1 - d.bias}, not 0 − bias.`] : [show(d.M, exp), `The exponent field is biased: subtract ${d.bias}.`], [show(d.M, d.E - 1), `The bias is $2^{${k}-1} - 1 = ${d.bias}$, not ${d.bias + 1}.`]], filler: (i) => [show(d.M, d.E + i), 'Recheck the bias.'],
        explanation: `Bias = $2^{${k - 1}} - 1 = ${d.bias}$. ${den ? `The exponent field is all zeros, so the number is **denormalized**: $E = 1 - ${d.bias} = ${d.E}$ and $M = ${fracTex(d.M, n)}$ with no implicit 1.` : `The field is ${exp}, so $E = ${exp} - ${d.bias} = ${d.E}$ and $M = 1 + ${frac}/${2 ** n} = ${fracTex(d.M, n)}$.`}\n\nValue = $${s}${fracTex(d.M, n)} \\times 2^{${d.E}}$ = ${d.value}.`, hint: 'First look at the exponent field: all zeros, all ones, or in between?',
        diagram: { name: 'bits', props: { groups: [{ bits: bin(sign, 1), label: 'sign' }, { bits: bin(exp, k), label: 'exp' }, { bits: bin(frac, n), label: 'frac' }] } }, params: { k, n, bits, value: d.value },
      };
    },
  },
  {
    id: 'gen-sys-endian', v: 1, title: 'Read bytes in either order', lesson: 'sys-2.1a', difficulty: 2, type: 'memory', time: 60, tags: ['byte-order'],
    make: (r) => {
      const b = Array.from({ length: 4 }, (_, i) => (i === 3 ? r.int(16, 126) : r.int(17, 250))); if (new Set(b).size < 4) { b[0] = 0x1f; b[1] = 0x2e; b[2] = 0x3d; b[3] = 0x4c; } const h = b.map((x) => x.toString(16).padStart(2, '0')); const base = r.int(16, 200) * 16; const little = r.bool(0.7); const rev = [...h].reverse(); const v = (a: string[]) => code('0x' + a.join(''));
      return {
        stem: `Memory holds these bytes:\n\n| address | ${h.map((_, i) => code(hex(base + i))).join(' | ')} |\n|---|---|---|---|---|\n| byte | ${h.map((x) => code(x)).join(' | ')} |\n\nA **${little ? 'little' : 'big'}-endian** machine loads a 4-byte \`int\` from ${code(hex(base))}. What value is loaded?`, right: [v(little ? rev : h)],
        wrong: [[v(little ? h : rev), `This is the ${little ? 'big' : 'little'}-endian reading.`], [v([h[1], h[0], h[3], h[2]]), 'This swaps bytes within each 16-bit half only.'], [v([h[2], h[3], h[0], h[1]]), 'This swaps the 16-bit halves but not the bytes inside them.'], [code('0x' + rev.map((x) => x[1] + x[0]).join('')), 'Endianness reorders whole bytes, never the hex digits inside a byte.']],
        explanation: `${little ? 'Little-endian: the byte at the lowest address is the **least** significant.' : 'Big-endian: the byte at the lowest address is the **most** significant.'} So ${code(h[0])} becomes the ${little ? 'last' : 'first'} pair of hex digits, giving ${v(little ? rev : h)}.`, params: { bytes: b, little },
      };
    },
  },
  {
    id: 'gen-sys-pipeline', v: 1, title: 'Pipeline cycles with hazards', lesson: 'sys-4.5a', difficulty: 4, type: 'trace', time: 170, tags: ['pipeline-hazards', 'forwarding'],
    make: (r) => {
      const regs = r.shuffle(['%rax', '%rbx', '%rcx', '%rdx', '%rsi']); const pool = (i: number): Instr => { const d = regs[i]; const s = i ? regs[i - 1] : '%rdi'; const x = r.next(); if (x < 0.45) return { text: `mrmovq 0(${s}), ${d}`, reads: [s], writes: d, load: true }; if (x < 0.85) return { text: `addq ${s}, ${d}`, reads: [s, d], writes: d }; return { text: `irmovq $${r.int(1, 9)}, ${d}`, reads: [], writes: d }; };
      const prog = [pool(0), pool(1), pool(2), pool(3)]; const fwd = r.bool(0.6); const a = simulatePipeline(prog, fwd); const o = simulatePipeline(prog, !fwd);
      return {
        stem: `A five-stage pipeline (F, D, E, M, W) issues in order and reads registers in **D**. ${fwd ? 'It has **full forwarding**: an ALU result reaches D in the same cycle the producer is in E, and a loaded value in the same cycle the producer is in M.' : 'It has **no forwarding**: a register written in W can be read in D from the *next* cycle on, and an instruction waits in D until it has read all its operands.'}\n\n\`\`\`asm\n${prog.map((p) => p.text).join('\n')}\n\`\`\`\n\nIf the first fetch is cycle 1, in which cycle does the last instruction complete W?`, right: [`Cycle ${a.cycles}`],
        wrong: [[`Cycle ${prog.length + 4}`, 'This is the ideal count, with no stalls.'], [`Cycle ${o.cycles}`, `This is the count ${fwd ? 'without' : 'with'} forwarding.`], [`Cycle ${prog.length * 5}`, 'This would be a machine with no pipelining at all.']], filler: (k) => [`Cycle ${a.cycles + (k % 2 ? k : -k + 1)}`, 'Recount the stall cycles.'],
        explanation: `With no stalls, ${prog.length} instructions take ${prog.length} + 4 = ${prog.length + 4} cycles. The hazards here add **${a.stalls}** stall cycle${a.stalls === 1 ? '' : 's'}${fwd ? ' (only load-use pairs stall)' : ''}, so the last W is in cycle **${a.cycles}**.\n\n| instruction | stages from cycle 1 |\n|---|---|\n${a.rows.map((x) => `| \`${x.instr.text}\` | ${'· '.repeat(x.start - 1)}${x.cells.join(' ')} |`).join('\n')}`,
        hint: fwd ? 'Only a load immediately followed by a user of the loaded register costs a cycle.' : 'Adjacent dependent instructions stall 3 cycles.', params: { prog: prog.map((p) => p.text), fwd, cycles: a.cycles },
      };
    },
  },
  {
    id: 'gen-sys-struct', v: 1, title: 'Size of a struct', lesson: 'sys-3.9', difficulty: 2, type: 'memory', time: 80, tags: ['struct-alignment'],
    make: (r) => {
      const ty = r.shuffle([...Object.keys(C_TYPES)]).slice(0, 4); if (r.bool(0.6) && !ty.includes('char')) ty[r.int(0, 3)] = 'char'; const names = ['a', 'b', 'c', 'd']; const f = ty.map((t, i) => ({ type: t, name: names[i] })); const L = layoutStruct(f); const raw = f.reduce((s, x) => s + C_TYPES[x.type], 0); const noTail = L.fields.at(-1)!.offset + L.fields.at(-1)!.size; const best = layoutStruct([...f].sort((a, b) => C_TYPES[b.type] - C_TYPES[a.type])).size;
      return {
        stem: `On x86-64 Linux, what is \`sizeof(struct S)\`?\n\n\`\`\`c\nstruct S {\n${f.map((x) => `    ${x.type} ${x.name};`).join('\n')}\n};\n\`\`\``, right: [`${L.size}`],
        wrong: [[`${raw}`, 'This is the sum of the member sizes with no padding. Each member must start at a multiple of its own alignment.'], [`${noTail}`, `This omits the tail padding: the size must be a multiple of ${L.align} so arrays of S stay aligned.`], [`${best}`, 'This is the size after reordering members largest-first. The compiler must keep declaration order.'], [`${Math.ceil(raw / 16) * 16}`, 'Struct size is rounded to the strictest member alignment, not to 16.']], filler: near(L.size, '', 'Recheck the padding before each member.', L.align),
        explanation: `${L.fields.map((x) => `\`${x.name}\` (${x.size} byte${x.size > 1 ? 's' : ''}) at offset ${x.offset}`).join(', ')}. The members end at ${noTail}; rounding up to the alignment ${L.align} gives **${L.size}** bytes, ${L.size - raw} of them padding.`, hint: 'Place each member at the next multiple of its size, then round the total up.', params: { types: ty, size: L.size },
      };
    },
  },
  {
    id: 'gen-sys-amdahl', v: 1, title: "Amdahl's law", lesson: 'sys-1.9a', difficulty: 2, type: 'calc', time: 75, tags: ['amdahl'],
    make: (r) => {
      const a = r.pick([0.4, 0.5, 0.6, 0.75, 0.8, 0.9]); const k = r.pick([2, 3, 4, 5, 8, 10]); const S = 1 / (1 - a + a / k); const f = (x: number) => `${x.toFixed(2)}×`;
      return {
        stem: `Profiling shows that **${Math.round(a * 100)}%** of a program's run time is spent in one function. You make that function **${k}×** faster and change nothing else. What is the overall speedup?`, right: [f(S)],
        wrong: [[f(k), 'Only the enhanced part gets this speedup; the rest still takes its original time.'], [f(1 + a * (k - 1)), 'Speedups do not average linearly. Add up the new times, then take the ratio.'], [f(1 / (1 - a)), 'This is the limit as k → ∞, when the function takes no time at all.'], [f(1 / (a + (1 - a) / k)), 'The fractions are swapped: the enhanced part is the one divided by k.']], filler: (i) => [f(S + i * 0.17), 'Recompute 1 / ((1 − α) + α/k).'],
        explanation: `$$S = \\frac{1}{(1-\\alpha) + \\alpha/k} = \\frac{1}{${(1 - a).toFixed(2)} + ${a}/${k}} = \\frac{1}{${(1 - a + a / k).toFixed(4)}} \\approx ${S.toFixed(2)}$$\n\nEven with $k \\to \\infty$ the speedup could not exceed ${(1 / (1 - a)).toFixed(2)}×.`, hint: 'Write the new time as a fraction of the old.', params: { a, k, S },
      };
    },
  },
  {
    id: 'gen-sys-amat', v: 1, title: 'Average memory access time', lesson: 'sys-6.4c', difficulty: 2, type: 'calc', time: 80, tags: ['cache-performance'],
    make: (r) => {
      const h1 = r.pick([1, 2, 4]); const m1 = r.pick([2, 3, 4, 5, 10]); const h2 = r.pick([10, 12, 14, 20]); const m2 = r.pick([10, 20, 25, 40, 50]); const mem = r.pick([100, 150, 200]); const l2 = h2 + (m2 / 100) * mem; const t = h1 + (m1 / 100) * l2; const f = (x: number) => `${Number(x.toFixed(3))} cycles`;
      return {
        stem: `L1 hits take **${h1} cycle${h1 > 1 ? 's' : ''}** and ${m1}% of accesses miss L1. An L1 miss costs **${h2} more cycles** to look in L2, where **${m2}% of those lookups** also miss and cost **${mem} more cycles** in memory. What is the average access time?`, right: [f(t)],
        wrong: [[f(h1 + (m1 / 100) * h2 + (m2 / 100) * mem), 'The L2 miss rate given is local: it applies only to accesses that already missed L1.'], [f((1 - m1 / 100) * h1 + (m1 / 100) * l2), 'Every access pays the L1 lookup, including those that miss.'], [f(h1 + (m1 / 100) * (h2 + mem)), 'This assumes every L2 lookup misses.'], [f(h1 + h2 + mem), 'This is the cost of the worst case, not the average.']], filler: (k) => [f(t + k * 0.5), 'Recompute from the innermost level outward.'],
        explanation: `Work from the inside out. An L1 miss costs $${h2} + ${m2 / 100} \\times ${mem} = ${Number(l2.toFixed(2))}$ cycles on average.\n\nAverage time $= ${h1} + ${m1 / 100} \\times ${Number(l2.toFixed(2))} = ${Number(t.toFixed(3))}$ cycles.`, params: { h1, m1, h2, m2, mem, t },
      };
    },
  },
  {
    id: 'gen-sys-block', v: 1, title: 'malloc block size', lesson: 'sys-9.9a', difficulty: 2, type: 'memory', time: 70, tags: ['heap-blocks'],
    make: (r) => {
      const n = r.pick([1, 5, 13, 20, 24, 25, 40, 41, 56, 57, 72, 90, 100, 120, 121]); const s = blockSize(n); const f = (x: number) => `${x} bytes`;
      return {
        stem: `An allocator puts an **8-byte header** on every allocated block (no footer), keeps block sizes multiples of **16**, and never makes a block smaller than **32 bytes**. How large is the block created by \`malloc(${n})\`?`, right: [f(s)],
        wrong: [[f(n + 8), 'This adds the header but skips rounding to a multiple of 16.'], [f(Math.ceil(n / 16) * 16), 'This rounds the payload but forgets the header.'], [f(Math.ceil((n + 16) / 16) * 16), 'This charges for a header and a footer; allocated blocks here have no footer.'], [f(Math.ceil((n + 8) / 16) * 16), 'This is below the 32-byte minimum.']], filler: (k) => [f(s + 16 * k), 'Larger than necessary.'],
        explanation: `${n} + 8 = ${n + 8}, rounded up to a multiple of 16 is ${Math.ceil((n + 8) / 16) * 16}${Math.ceil((n + 8) / 16) * 16 < 32 ? ', raised to the 32-byte minimum' : ''}: **${s} bytes**. Internal fragmentation: ${s - n} bytes.`, params: { n, s },
      };
    },
  },
  {
    id: 'gen-sys-leaq', v: 1, title: 'What does leaq compute?', lesson: 'sys-3.5', difficulty: 2, type: 'asm', time: 75, tags: ['leaq'],
    make: (r) => {
      const s1 = r.pick([1, 2, 4, 8]); const k = r.pick([1, 2, 3]); const base = r.bool(0.7); const d = r.pick([0, 3, 7, 12]); const m = (s1 + (base ? 1 : 0)) * 2 ** k; const l1 = `leaq ${d || ''}(${base ? '%rdi' : ''},%rdi,${s1}), %rax`; const add = d * 2 ** k; const f = (a: number, b: number) => code(`${a === 1 ? 'x' : `${a} * x`}${b ? ` + ${b}` : ''}`);
      return {
        stem: `\`x\` is in \`%rdi\`. What does this function return?\n\n\`\`\`asm\n${l1}\nsalq $${k}, %rax\nret\n\`\`\``, right: [f(m, add)],
        wrong: [[f(m, d), `The shift multiplies the whole sum by ${2 ** k}, including the displacement.`], [f((s1 + (base ? 1 : 0)) * k, d * k), `Shifting left by ${k} multiplies by 2^${k} = ${2 ** k}, not by ${k}.`], [f(s1 * 2 ** k, add), base ? 'The base register contributes another x.' : 'Recheck the scale.'], [f((s1 + (base ? 1 : 0)), add), 'The shift also applies to the x term.']], filler: (i) => [f(m + i, add), 'Recheck the scale factor and base.'],
        explanation: `\`leaq D(Rb,Ri,s)\` computes $D + R_b + s \\cdot R_i$ without touching memory: here ${s1 + (base ? 1 : 0)}x${d ? ` + ${d}` : ''}. \`salq $${k}\` multiplies by ${2 ** k}, giving **${m}x${add ? ` + ${add}` : ''}**.`, params: { s1, k, base, d, m, add },
      };
    },
  },
  {
    id: 'gen-sys-disk', v: 1, title: 'Disk access time', lesson: 'sys-6.1', difficulty: 2, type: 'calc', time: 90, tags: ['disk-storage'],
    make: (r) => {
      const rpm = r.pick([5400, 7200, 10000, 15000]); const seek = r.pick([4, 5, 8, 9]); const spt = r.pick([400, 500, 800, 1000]); const rot = 60000 / rpm; const lat = rot / 2; const xfer = rot / spt; const t = seek + lat + xfer; const f = (x: number) => `${x.toFixed(2)} ms`;
      return {
        stem: `A disk spins at **${rpm.toLocaleString('en-US')} RPM**, has an average seek time of **${seek} ms** and averages **${spt} sectors per track**. Estimate the average time to read one randomly chosen sector.`, right: [f(t)],
        wrong: [[f(seek + rot + xfer), 'On average the head waits half a rotation, not a full one.'], [f(seek + lat + rot), 'Transferring one sector takes 1/spt of a rotation, not all of it.'], [f(lat + xfer), 'The seek is missing.'], [f(seek + xfer), 'Rotational latency is missing; it is usually comparable to the seek.']], filler: (k) => [f(t + k * 0.6), 'Recompute the rotation time.'],
        explanation: `One rotation = 60000/${rpm} = ${rot.toFixed(2)} ms.\n\n$T = ${seek} + ${lat.toFixed(2)} + ${rot.toFixed(2)}/${spt} \\approx ${t.toFixed(2)}$ ms. The transfer itself is ${xfer.toFixed(3)} ms: almost all the time goes to positioning.`, params: { rpm, seek, spt, t },
      };
    },
  },
  {
    id: 'gen-sys-shift', v: 1, title: 'Logical and arithmetic right shifts', lesson: 'sys-2.1b', difficulty: 2, type: 'calc', time: 60, tags: ['shifts', 'bitwise-ops'],
    make: (r) => {
      const u = r.int(129, 254); const k = r.int(2, 4); const ar = r.bool(0.65); const lo = Math.floor(u / 2 ** k); const a = toUnsigned(toSigned(u, 8) >> k, 8); const res = ar ? a : lo; const rot = (lo | ((u << (8 - k)) & 255)) & 255; const f = (x: number) => code(bin(x, 8));
      return {
        stem: `Apply ${ar ? 'an **arithmetic**' : 'a **logical**'} right shift by **${k}** to the 8-bit value ${f(u)}. What is the result?`, right: [f(res)],
        wrong: [[f(ar ? lo : a), `This is the ${ar ? 'logical' : 'arithmetic'} shift, which fills with ${ar ? 'zeros' : 'copies of the sign bit'}.`], [f((u << k) & 255), 'This shifts left.'], [f(rot), 'This is a rotation: bits shifted off the right end are discarded, not moved to the left.']], filler: (i) => [f((res + i) & 255), 'Recount the shift distance.'],
        explanation: `Dropping the low ${k} bits leaves ${code(bin(lo, 8 - k))}. ${ar ? `An arithmetic shift fills the top with the sign bit (1)` : 'A logical shift fills the top with zeros'}: ${f(res)}.${ar ? `\n\nAs signed numbers: ⌊${toSigned(u, 8)} / ${2 ** k}⌋ = ${toSigned(a, 8)}.` : ''}`, params: { u, k, ar, res },
      };
    },
  },
];

function fracTex(x: number, n: number): string { let num = Math.round(x * 2 ** n); let den = 2 ** n; while (num % 2 === 0 && den > 1) { num /= 2; den /= 2; } return den === 1 ? `${num}` : `\\tfrac{${num}}{${den}}`; }
