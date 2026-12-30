import { Component, lazy, Suspense, type ComponentType, type ReactNode } from 'react';
import type { FigureName } from './names';
import * as K from './kit';

type C = ComponentType<any>;
const sys = (k: string) => lazy(() => import('@/viz/systems').then((m) => ({ default: (m as unknown as Record<string, C>)[k] })));
const alg = (k: string) => lazy(() => import('@/viz/algorithms').then((m) => ({ default: (m as unknown as Record<string, C>)[k] })));
const cpp = (k: string) => lazy(() => import('@/viz/cpp').then((m) => ({ default: (m as unknown as Record<string, C>)[k] })));

/** Typed against names.ts: adding a name without a component (or the reverse) is a compile error. */
export const REGISTRY: Record<FigureName, C> = {
  flow: K.Flow, bits: K.Bits, mem: K.Mem, cells: K.Cells, graph: K.Graph, tree: K.Tree, layers: K.Layers, timeline: K.Timeline, growth: K.Growth, frames: K.Frames, seq: K.Seq, list: K.List, hw: K.Hw, cachegeom: K.CacheGeom, sets: K.Sets,
  'viz-cache': sys('CacheViz'), 'viz-vm': sys('VmViz'), 'viz-int': sys('IntViz'), 'viz-float': sys('FloatViz'), 'viz-pipeline': sys('PipelineViz'), 'viz-stack': sys('StackViz'), 'viz-stride': sys('StrideViz'), 'viz-alloc': sys('AllocViz'), 'viz-race': sys('RaceViz'), 'viz-fork': sys('ForkViz'), 'viz-build': sys('BuildViz'),
  'viz-dijkstra': alg('DijkstraViz'), 'viz-traverse': alg('TraverseViz'), 'viz-treeorder': alg('TreeOrderViz'), 'viz-coins': alg('CoinsViz'), 'viz-cycle': alg('CycleViz'), 'viz-sort': alg('SortViz'), 'viz-binsearch': alg('BinSearchViz'), 'viz-bst': alg('BstViz'), 'viz-heap': alg('HeapViz'), 'viz-dsu': alg('DsuViz'), 'viz-mst': alg('MstViz'), 'viz-dp': alg('DpViz'), 'viz-segtree': alg('SegViz'),
  'viz-fenwick': alg('FenwickViz'), 'viz-trie': alg('TrieViz'), 'viz-recursion': alg('RecursionViz'), 'viz-growth': alg('GrowthViz'), 'viz-window': alg('WindowViz'), 'viz-topo': alg('TopoViz'), 'viz-kmp': alg('KmpViz'), 'viz-list': alg('ListViz'),
  'viz-vector': cpp('VectorViz'), 'viz-copymove': cpp('CopyMoveViz'), 'viz-smartptr': cpp('SmartPtrViz'), 'viz-raii': cpp('RaiiViz'), 'viz-vtable': cpp('VtableViz'),
};
/** A figure that cannot be drawn must not take the lesson with it. */
class Safe extends Component<{ children: ReactNode }, { bad: boolean }> {
  state = { bad: false }; static getDerivedStateFromError() { return { bad: true }; }
  render() { return this.state.bad ? <p className="my-5 rounded-xl border border-line bg-[#0d0d0f] p-4 text-[13px] text-ink2">This figure could not be drawn.</p> : this.props.children; }
}
export const Fig = (p: { name: string; props: Record<string, unknown> }) => <Safe><Draw {...p} /></Safe>;
function Draw({ name, props }: { name: string; props: Record<string, unknown> }) {
  const Comp = REGISTRY[name as FigureName]; if (!Comp) return null; const { caption, ...rest } = props as { caption?: string };
  if (name.startsWith('viz-')) return <Suspense fallback={<div className="my-5 h-64 rounded-xl border border-line bg-[#0d0d0f]" />}><Comp {...rest} />{caption && <p className="text-[13px] text-ink2 -mt-3 mb-5 px-1">{caption}</p>}</Suspense>;
  return <K.Figure caption={caption}><Comp {...rest} /></K.Figure>;
}
