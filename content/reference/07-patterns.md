# Problem patterns
> From a clue in the problem statement to a technique

| Clue | First idea | Alternative |
|---|---|---|
| "minimise the maximum", "largest x such that …" | binary search on the answer | |
| contiguous subarray, numbers ≥ 0 | two pointers | prefix sums + binary search |
| contiguous subarray, also negative numbers | prefix sums + hash map | |
| many range sums, no changes | prefix sums | |
| range queries **with** changes | Fenwick or segment tree | sqrt decomposition |
| many range updates, reading at the end | difference array | |
| next larger or smaller element | monotone stack | |
| minimum in a sliding window | monotone deque | heap with lazy deletion |
| "k largest", "always the smallest next" | heap | `nth_element` |
| intervals: maximum number, minimum points | greedy by right end | |
| intervals: maximum overlap | events, sweep line | difference array |
| fewest steps, equal costs | BFS | |
| fewest steps, costs ≥ 0 | Dijkstra | 0–1 BFS |
| dependencies, "before" | topological sort | |
| "connected?", edges are only added | union-find | |
| edges are removed, all queries known | union-find in reverse order | |
| connect everything at the lowest cost | minimum spanning tree | |
| assign pairs, two groups | bipartite matching | maximum flow |
| "number of ways", "minimum cost" with choices | dynamic programming | |
| n ≤ 20, order or subset | bitmask DP | |
| n ≤ 40 | meet in the middle | |
| tree, value for every vertex as a root | rerooting DP | |
| queries on tree paths | LCA + prefix values | binary lifting |
| exactly k | at most k − at most (k − 1) | |
| many patterns, common prefixes | trie | hashing |
| occurrences of a pattern | KMP or Z-function | rolling hash |
| "modulo 10⁹ + 7" | count by DP or combinatorics | |
| largest XOR | binary trie | |
| values up to 10⁹, only n matter | coordinate compression | |

## Before coding

1. Limits → possible complexity class.
2. Examples by hand, including n = 0, n = 1, all equal, largest values.
3. State the idea in one sentence, and why it is right.
4. Largest intermediate value → `long long`?

## Before submitting

- Sums and products in 64 bits, `1LL << k`
- `v.size() - 1` for an empty v
- Reset everything per test case
- Array indices from 0 or 1, consistently
- Recursion depth for a path of n vertices
- Fast input, `'\n'` instead of `endl`
