import type { Generator } from './core';
import { code, near } from './core';
import { layoutStruct, C_TYPES } from '@/algos/layout';
import { hex } from '@/algos/systems';

export const cppGenerators: Generator[] = [
  {
    id: 'gen-cpp-realloc', v: 1, title: 'When does a vector reallocate?', lesson: 'cpp-6.2', difficulty: 2, type: 'trace', time: 80, tags: ['vector-growth'],
    make: (r) => {
      const res = r.int(2, 6); const n = r.int(res + 2, res * 4 + 3); let cap = res; let re = 0; for (let s = 0; s < n; s++) if (s === cap) { cap *= 2; re++; } const c0 = (() => { let c = 0; let k = 0; for (let s = 0; s < n; s++) if (s === c) { c = c ? c * 2 : 1; k++; } return k; })();
      return {
        stem: `Assume an implementation whose \`std::vector\` exactly **doubles** its capacity when full and whose \`reserve(k)\` allocates exactly \`k\` slots. How many reallocations happen inside the loop?\n\n\`\`\`cpp\nstd::vector<int> v;\nv.reserve(${res});\nfor (int i = 0; i < ${n}; ++i) v.push_back(i);\n\`\`\``, right: [`${re}`, `Final capacity: ${cap}.`],
        wrong: [[`${c0}`, 'This is the count without the reserve call.'], [`${n - res}`, 'This assumes one reallocation per element past the reserved capacity.'], ['0', `reserve(${res}) covers only the first ${res} pushes.`], [`${re + 1}`, 'The allocation made by reserve happens before the loop.']], filler: near(re),
        explanation: `The loop starts with capacity ${res}. A push reallocates only when size equals capacity, so capacity goes ${Array.from({ length: re + 1 }, (_, i) => res * 2 ** i).join(' → ')}: **${re}** reallocation${re === 1 ? '' : 's'}. Each one invalidates every pointer, reference and iterator into \`v\`.\n\nThe standard only requires amortized O(1) \`push_back\`; the factor 2 is an assumption stated in the question (libstdc++ and libc++ use it, MSVC uses 1.5).`, params: { res, n, re, cap },
      };
    },
  },
  {
    id: 'gen-cpp-layout', v: 1, title: 'Offset of a member', lesson: 'cpp-8.1', difficulty: 2, type: 'memory', time: 75, tags: ['object-layout'],
    make: (r) => {
      const ty = r.shuffle(Object.keys(C_TYPES)).slice(0, 3); if (!ty.slice(0, 2).some((t) => C_TYPES[t] < 4)) ty[0] = r.pick(['char', 'short']); const f = ty.map((t, i) => ({ type: t, name: 'abc'[i] })); const L = layoutStruct(f); const c = L.fields[2]; const raw = C_TYPES[ty[0]] + C_TYPES[ty[1]];
      return {
        stem: `On a typical 64-bit Linux ABI, what is \`offsetof(S, c)\`?\n\n\`\`\`cpp\nstruct S {\n${f.map((x) => `    ${x.type === 'char *' ? 'char*' : x.type} ${x.name};`).join('\n')}\n};\n\`\`\``, right: [`${c.offset}`], wrong: [[`${raw}`, 'This ignores alignment padding between members.'], [`${L.size}`, 'This is sizeof(S).'], ['16', 'Each member started on its own 8-byte slot here; only 8-byte members need that.'], ['2', 'This is the member index, not a byte offset.']], filler: near(c.offset, '', 'Recheck the padding.', 4),
        explanation: `${L.fields.map((x) => `\`${x.name}\` at ${x.offset}`).join(', ')}. Every member starts at a multiple of its own alignment, and \`c\` needs alignment ${c.size}.`, params: { ty, offset: c.offset },
      };
    },
  },
  {
    id: 'gen-cpp-unsigned', v: 1, title: 'Mixed signed and unsigned arithmetic', lesson: 'cpp-2.2', difficulty: 3, type: 'output', time: 75, tags: ['integer-conversions'],
    make: (r) => {
      const a = r.int(1, 20); const b = a + r.int(1, 20); const cmp = r.bool(0.5); const w = 2 ** 32 + a - b;
      return cmp ? {
        stem: `\`unsigned\` is 32 bits. What does this print?\n\n\`\`\`cpp\nint x = -${b};\nunsigned y = ${a};\nstd::cout << (x < y) << ' ' << (x + y > 0);\n\`\`\``, right: ['0 1'], wrong: [['1 0', 'This is the mathematical answer, but `x` is converted to unsigned before both operations.'], ['1 1', 'The comparison `x < y` is done in unsigned, where x is huge.'], ['0 0', `x + y is unsigned, so it wraps to a large positive value rather than ${a - b}.`]],
        explanation: `When \`int\` meets \`unsigned int\`, the \`int\` converts to unsigned. \`x\` becomes $2^{32} - ${b} = ${2 ** 32 - b}$, so \`x < y\` is false (0). \`x + y\` is $2^{32} - ${b - a} = ${w}$, which is > 0 (1). Unsigned wraparound is well defined.`, params: { a, b, cmp },
      } : {
        stem: `\`unsigned\` is 32 bits. What does this print?\n\n\`\`\`cpp\nunsigned a = ${a}, b = ${b};\nstd::cout << a - b;\n\`\`\``, right: [`${w}`], wrong: [[`${a - b}`, 'Both operands are unsigned, so the result cannot be negative.'], ['Undefined behavior: overflow', 'Unsigned arithmetic wraps modulo 2^32 by definition. Only signed overflow is undefined.'], ['0', 'Unsigned subtraction wraps; it does not clamp at zero.']],
        explanation: `Unsigned arithmetic is modulo $2^{32}$: ${a} − ${b} = ${a - b} ≡ ${w}. This is why \`v.size() - 1\` on an empty vector is enormous.`, params: { a, b, cmp },
      };
    },
  },
  {
    id: 'gen-cpp-pointer', v: 1, title: 'Pointer arithmetic', lesson: 'cpp-5.1', difficulty: 2, type: 'calc', time: 70, tags: ['pointers'],
    make: (r) => {
      const [t, s] = r.pick([['int', 4], ['double', 8], ['short', 2], ['long long', 8]] as const); const base = r.int(256, 512) * 16; const i = r.int(3, 9); const diff = r.bool(0.4); const j = r.int(0, i - 1);
      return diff ? {
        stem: `\`${t}\` is ${s} bytes and \`a\` starts at address ${code(hex(base))}. What is the value of \`&a[${i}] - &a[${j}]\`?`, right: [`${i - j}`], wrong: [[`${(i - j) * s}`, 'Pointer subtraction counts elements, not bytes.'], [code(hex(base + (i - j) * s)), 'The difference of two pointers is an integer (ptrdiff_t), not an address.'], [`${i - j + 1}`, 'Fencepost error: subtract the indices.']], filler: near(i - j),
        explanation: `The byte distance is ${(i - j) * s}; dividing by \`sizeof(${t})\` = ${s} gives **${i - j}**.`, params: { t, i, j },
      } : {
        stem: `\`${t}\` is ${s} bytes and \`${t} a[20]\` starts at address ${code(hex(base))}. What address does \`a + ${i}\` hold?`, right: [code(hex(base + i * s))], wrong: [[code(hex(base + i)), 'Pointer arithmetic scales by the element size.'], [code(hex(base + (i + 1) * s)), 'Index 0 is at the base address, so element i is i steps away.'], [code(hex(base + (i - 1) * s)), 'Counting from 1 gives an address one element too low.'], [code(hex(base + i * (s === 8 ? 4 : 8))), `This uses the wrong element size; ${t} is ${s} bytes.`]],
        explanation: `\`a + i\` = base + i × sizeof(${t}) = ${hex(base)} + ${i} × ${s} = ${hex(base)} + ${hex(i * s)} = **${hex(base + i * s)}**.`, params: { t, base, i },
      };
    },
  },
];
