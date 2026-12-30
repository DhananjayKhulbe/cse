/** Every figure name usable from content via `::fig <name> {…}`. The registry is typed against this list. */
export const FIGURES = [
  // declarative kit
  'flow', 'bits', 'mem', 'cells', 'graph', 'tree', 'layers', 'timeline', 'growth', 'frames', 'seq', 'list', 'hw', 'cachegeom', 'sets',
  // interactive: systems
  'viz-cache', 'viz-vm', 'viz-int', 'viz-float', 'viz-pipeline', 'viz-stack', 'viz-stride', 'viz-alloc', 'viz-race', 'viz-fork', 'viz-build',
  // interactive: algorithms
  'viz-dijkstra', 'viz-traverse', 'viz-sort', 'viz-binsearch', 'viz-bst', 'viz-heap', 'viz-dsu', 'viz-mst', 'viz-dp', 'viz-segtree',
  'viz-fenwick', 'viz-trie', 'viz-recursion', 'viz-growth', 'viz-window', 'viz-topo', 'viz-kmp', 'viz-list', 'viz-treeorder', 'viz-coins', 'viz-cycle',
  // interactive: C++
  'viz-vector', 'viz-copymove', 'viz-smartptr', 'viz-raii', 'viz-vtable',
] as const;
export type FigureName = (typeof FIGURES)[number];
