import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import { lessonById } from '@/content';
import type { BookId } from '@/content/types';
import type { FigureName } from '@/diagrams/names';
import { Fig } from '@/diagrams/registry';
import { BookDot, Chip, Empty, PageHead, btn } from '@/components/ui';
import { useStudyTimer } from '@/lib/hooks';

interface Sim { slug: string; name: FigureName; title: string; sub: string; book: BookId; lesson?: string; props?: Record<string, unknown> }
const x = (slug: string, name: FigureName, book: BookId, title: string, sub: string, lesson?: string, props?: Record<string, unknown>): Sim => ({ slug, name, book, title, sub, lesson, props });
export const SIMS: Sim[] = [
  x('cache', 'viz-cache', 'sys', 'Cache simulator', 'Direct-mapped, set-associative or fully associative; hits, misses and evictions per access', 'sys-6.4b'),
  x('vm', 'viz-vm', 'sys', 'Address translation', 'Virtual address through TLB and page table to physical memory', 'sys-9.6b'),
  x('integers', 'viz-int', 'sys', 'Integer bits', 'Toggle bits; watch signed and unsigned readings change', 'sys-2.2a'),
  x('float', 'viz-float', 'sys', 'Floating-point bits', 'Sign, exponent and fraction of any small format', 'sys-2.4a'),
  x('pipeline', 'viz-pipeline', 'sys', 'Pipeline', 'Stalls, forwarding, load/use and branch penalties', 'sys-4.5b'),
  x('stack', 'viz-stack', 'sys', 'Call stack', 'Stack frames grow and unwind as a recursive call runs', 'sys-3.7a'),
  x('stride', 'viz-stride', 'sys', 'Array traversal', 'Row order against column order, one cache line at a time', 'sys-6.4c'),
  x('alloc', 'viz-alloc', 'sys', 'Heap allocator', 'Splitting, coalescing and fragmentation in an implicit free list', 'sys-9.9b'),
  x('race', 'viz-race', 'sys', 'Race condition', 'Interleave two threads by hand and lose an update', 'sys-12.5a'),
  x('fork', 'viz-fork', 'sys', 'fork and processes', 'Process graph and possible output orders', 'sys-8.4'),
  x('build', 'viz-build', 'sys', 'From source to executable', 'What each stage of the toolchain produces', 'sys-1.2'),
  x('growth', 'viz-growth', 'dsa', 'Growth rates', 'Compare operation counts as n grows', 'dsa-1.1'), x('sorting', 'viz-sort', 'dsa', 'Sorting', 'Insertion, merge, quick and heap sort on your input', 'dsa-6.1'), x('binary-search', 'viz-binsearch', 'dsa', 'Binary search', 'The interval invariant, step by step', 'dsa-7.1'),
  x('window', 'viz-window', 'dsa', 'Sliding window', 'Grow right, shrink left', 'dsa-2.2'), x('list', 'viz-list', 'dsa', 'Linked list reversal', 'Three pointers, one pass', 'dsa-4.1'), x('traverse', 'viz-traverse', 'dsa', 'BFS and DFS', 'Frontier, visited set and discovery order', 'dsa-14.1', { mode: 'bfs' }),
  x('dijkstra', 'viz-dijkstra', 'dsa', 'Dijkstra', 'Priority queue, relaxations and the final tree', 'dsa-15.1'), x('mst', 'viz-mst', 'dsa', 'Minimum spanning tree', 'Kruskal with union-find', 'dsa-16.1'), x('topo', 'viz-topo', 'dsa', 'Topological sort', 'In-degrees and the ready queue', 'dsa-14.2'),
  x('dsu', 'viz-dsu', 'dsa', 'Union-find', 'Union by size and path compression', 'dsa-17.1'), x('bst', 'viz-bst', 'dsa', 'Binary search tree', 'Insert, search, delete', 'dsa-10.2', { mode: 'bst' }), x('avl', 'viz-bst', 'dsa', 'AVL rotations', 'Balance factors and the four rotation cases', 'dsa-11.1', { mode: 'avl' }), x('heap', 'viz-heap', 'dsa', 'Binary heap', 'Sift up and sift down, tree and array together', 'dsa-12.1'),
  x('segtree', 'viz-segtree', 'dsa', 'Segment tree', 'Range query and point update', 'dsa-23.1'), x('fenwick', 'viz-fenwick', 'dsa', 'Fenwick tree', 'Which cells an index touches', 'dsa-24.1'), x('trie', 'viz-trie', 'dsa', 'Trie', 'Insert and look up words', 'dsa-13.1'), x('recursion', 'viz-recursion', 'dsa', 'Recursion tree', 'Calls, returns and repeated subproblems', 'dsa-8.1', { fn: 'fib' }), x('dp', 'viz-dp', 'dsa', 'Dynamic programming table', 'Fill order and dependencies', 'dsa-20.2', { problem: 'knapsack' }), x('kmp', 'viz-kmp', 'dsa', 'KMP', 'Prefix function and the scan', 'dsa-25.2'),
  x('vector', 'viz-vector', 'cpp', 'vector growth', 'Size, capacity, reallocation and dangling pointers', 'cpp-6.2'), x('copy-move', 'viz-copymove', 'cpp', 'Copy and move', 'Who owns the buffer after each', 'cpp-12.1'), x('smart-pointers', 'viz-smartptr', 'cpp', 'Smart pointers', 'Reference counts and control blocks', 'cpp-11.1'), x('raii', 'viz-raii', 'cpp', 'RAII and destruction order', 'Constructors and destructors through scopes and exceptions', 'cpp-10.1'), x('vtable', 'viz-vtable', 'cpp', 'Virtual dispatch', 'From object to vptr to vtable to code', 'cpp-15.2'),
];
const NAMES: Record<BookId, string> = { sys: 'Computer Systems', dsa: 'Data Structures & Algorithms', cpp: 'Modern C++' };
export default function LabPage() { const [b, setB] = useState<BookId | 'all'>('all'); return <div><PageHead title="Simulations" sub="Step through, change the inputs, predict before you press next." /><div className="flex gap-2 mb-5 overflow-x-auto noscroll">{([['all', 'All'], ['sys', 'Systems'], ['dsa', 'Algorithms'], ['cpp', 'C++']] as const).map(([v, l]) => <Chip key={v} on={b === v} onClick={() => setB(v)}>{l}</Chip>)}</div>{(['sys', 'dsa', 'cpp'] as BookId[]).filter((k) => b === 'all' || b === k).map((k) => <section key={k} className="mb-6"><h2 className="flex items-center gap-2 text-[14px] font-semibold mb-3"><BookDot book={k} />{NAMES[k]}</h2><div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">{SIMS.filter((s) => s.book === k).map((s) => <Link key={s.slug} to={`/lab/${s.slug}`} className="bg-card border border-line rounded-xl px-4 py-3.5 hover:border-line2"><span className="block font-medium text-[14.5px]">{s.title}</span><span className="block text-[13px] text-ink2 mt-0.5">{s.sub}</span></Link>)}</div></section>)}</div>; }
export function SimPage() { const { slug = '' } = useParams(); const s = SIMS.find((z) => z.slug === slug); useStudyTimer('viz', s?.book, s?.lesson); if (!s) return <Empty icon={ArrowLeft} title="No such simulation" action={<Link to="/lab" className={btn()}>All simulations</Link>} />; const l = s.lesson && lessonById.get(s.lesson); return <div><Link to="/lab" className={btn('ghost', 'sm', '-ml-2 mb-2')}><ArrowLeft size={16} />Simulations</Link><PageHead title={s.title} sub={s.sub} right={l ? <Link to={`/lesson/${l.id}`} className={btn('secondary', 'sm')}>Lesson</Link> : undefined} /><Fig name={s.name} props={s.props ?? {}} /></div>; }
