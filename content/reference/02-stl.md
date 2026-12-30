# C++ standard library
> Containers, invalidation rules and algorithms with their costs

## Containers

| Container | Storage | Find | Insert | Use it for |
|---|---|---|---|---|
| `vector` | one block | n (sorted: log n) | end: 1 amortised, middle: n | the default |
| `array<T, N>` | inside the object | n | – | fixed size |
| `deque` | several blocks | n | both ends: 1 | queues |
| `list` | a node per element | n | 1 at an iterator | stable iterators, `splice` |
| `map`, `set` | red–black tree | log n | log n | order, `lower_bound` |
| `unordered_map`, `unordered_set` | buckets with nodes | 1 expected | 1 expected | lookup only |
| `priority_queue` | heap in a `vector` | top: 1 | log n | always the largest next |
| `stack`, `queue` | on a `deque` | – | 1 | restricted interface |
| `string` | one block, short ones inside the object | n | end: 1 amortised | text |

## Which operation invalidates what?

| Container | Insert | Erase |
|---|---|---|
| `vector`, `string` | with reallocation: everything; otherwise from the position on | from the position on |
| `deque` | all iterators; references survive at the ends | at the ends: only the erased element |
| `list`, `map`, `set` | nothing | only the erased element |
| `unordered_*` | iterators on rehash; references never | only the erased element |

## Algorithms

`b, e` stands for a pair of iterators; with `std::ranges`, simply the container.

| Call | Cost | Condition and remark |
|---|---|---|
| `sort(b, e, cmp)` | n log n | random access; `cmp` strict |
| `stable_sort(b, e)` | n log n | keeps equal elements in order |
| `nth_element(b, m, e)` | n on average | smaller ones before m, larger ones after |
| `partial_sort(b, m, e)` | n log k | the k smallest, sorted |
| `lower_bound(b, e, x)` | log n | sorted; first element ≥ x |
| `upper_bound(b, e, x)` | log n | sorted; first element > x |
| `binary_search(b, e, x)` | log n | only yes or no |
| `find`, `find_if`, `count` | n | |
| `unique(b, e)` | n | only neighbours; `erase` afterwards |
| `remove_if(b, e, p)` | n | moves only; `erase` afterwards, or `std::erase_if` |
| `reverse`, `rotate` | n | |
| `next_permutation(b, e)` | n | start sorted for all of them |
| `accumulate(b, e, init)` | n | the type of `init` decides |
| `partial_sum`, `iota` | n | in `<numeric>` |
| `min_element`, `max_element` | n | returns an iterator |
| `merge`, `set_union`, `set_intersection` | n + m | both sorted |
| `gcd`, `lcm`, `midpoint` | log / log / 1 | in `<numeric>` |

## Bits (`<bit>`, unsigned types only)

| Call | Result for 0b0010'1000 as `uint8_t` |
|---|---|
| `popcount` | 2 |
| `countr_zero` | 3 |
| `countl_zero` | 2 |
| `bit_width` | 6 |
| `bit_floor` | 32 |
| `bit_ceil` | 64 |
| `has_single_bit` | false |

## Smart pointers

| Type | Size | Meaning |
|---|---|---|
| `unique_ptr<T>` | 1 pointer | sole owner; the default |
| `shared_ptr<T>` | 2 pointers + control block | several owners, atomic counter |
| `weak_ptr<T>` | 2 pointers | observes, breaks cycles; `lock()` |
| `T*`, `T&` | 1 pointer | access without ownership |
