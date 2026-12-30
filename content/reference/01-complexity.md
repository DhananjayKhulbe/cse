# Algorithm complexity
> Time and space of the algorithms in the course, and what input sizes they allow

## What fits into one second

Rule of thumb: about 10⁸ simple operations per second in C++, more when the loop is cache-friendly and vectorisable.

| n | Fastest acceptable class | Typical technique |
|---|---|---|
| ≤ 11 | O(n!) | all permutations |
| ≤ 20 | O(2ⁿ · n) | bitmask DP |
| ≤ 40 | O(2^(n/2)) | meet in the middle |
| ≤ 100 | O(n⁴) | small DP over intervals |
| ≤ 500 | O(n³) | Floyd–Warshall, interval DP |
| ≤ 5,000 | O(n²) | pairs, two-dimensional DP |
| ≤ 2·10⁵ | O(n log n) | sorting, trees, heaps |
| ≤ 10⁷ | O(n) | two pointers, prefix sums, sieve |
| ≤ 10¹⁸ | O(log n) | binary search, fast power |

## Sorting

| Algorithm | Best | Average | Worst | Extra space | Stable |
|---|---|---|---|---|---|
| Insertion sort | n | n² | n² | 1 | yes |
| Merge sort | n log n | n log n | n log n | n | yes |
| Quicksort, random pivot | n log n | n log n | n² (unlikely) | log n | no |
| Heapsort | n log n | n log n | n log n | 1 | no |
| Counting sort, k values | n + k | n + k | n + k | n + k | yes |
| Radix sort, d digits | d(n + k) | d(n + k) | d(n + k) | n + k | yes |

Comparison sorting needs Ω(n log n) comparisons in the worst case.

## Data structures

| Structure | Access | Search | Insert | Delete | Notes |
|---|---|---|---|---|---|
| Dynamic array | 1 | n | 1 amortised at the end, n elsewhere | n | best locality |
| Linked list | n | n | 1 at a known node | 1 at a known node | poor locality |
| Hash table | – | 1 expected | 1 expected | 1 expected | worst case n, no order |
| Balanced BST | log n | log n | log n | log n | ordered |
| Binary heap | min: 1 | n | log n | min: log n | build in O(n) |
| Union-find | – | α(n) | – | – | amortised, size + compression |
| Fenwick tree | – | prefix: log n | point: log n | – | n cells |
| Segment tree | – | range: log n | point or range: log n | – | up to 4n cells |
| Sparse table | – | range min: 1 | – | – | n log n build, static |
| Trie | – | word length | word length | word length | independent of the number of words |

## Graphs (V vertices, E edges)

| Problem | Algorithm | Time | Condition |
|---|---|---|---|
| Fewest edges | BFS | V + E | unweighted |
| Shortest paths | 0–1 BFS | V + E | weights 0 or 1 |
| Shortest paths | Dijkstra with heap | (V + E) log V | weights ≥ 0 |
| Shortest paths | Bellman–Ford | V · E | also negative; finds negative cycles |
| All pairs | Floyd–Warshall | V³ | no negative cycle |
| Minimum spanning tree | Kruskal | E log E | |
| Minimum spanning tree | Prim with heap | E log V | |
| Topological order | Kahn or DFS | V + E | acyclic |
| Strongly connected components | Tarjan, Kosaraju | V + E | |
| Bridges, cut vertices | DFS with low values | V + E | undirected |
| Maximum flow | Edmonds–Karp | V · E² | |
| Maximum flow | Dinic | V² · E | unit-capacity bipartite: E√V |
| Bipartite matching | augmenting paths (Kuhn) | V · E | |

## Strings and mathematics

| Problem | Algorithm | Time |
|---|---|---|
| Find a pattern | KMP, Z-function | n + m |
| Compare substrings | rolling hash | 1 after O(n) |
| Greatest common divisor | Euclid | log min(a, b) |
| aᵇ mod m | fast power | log b |
| Primes up to n | sieve of Eratosthenes | n log log n |
| Factorise n | trial division | √n |
| Convex hull | monotone chain | n log n |

## Recurrences

For $T(n) = a\,T(n/b) + \Theta(n^c)$ compare c with $\log_b a$:

| Case | Result | Example |
|---|---|---|
| $c < \log_b a$ | $\Theta(n^{\log_b a})$ | T(n) = 4T(n/2) + n → n² |
| $c = \log_b a$ | $\Theta(n^c \log n)$ | T(n) = 2T(n/2) + n → n log n |
| $c > \log_b a$ | $\Theta(n^c)$ | T(n) = 2T(n/2) + n² → n² |

Not covered by it: T(n) = T(n − 1) + n → n², T(n) = 2T(n − 1) + 1 → 2ⁿ.
