# C++ language
> Special member functions, casts, operator precedence and frequent undefined behaviour

## Which special member functions does the compiler generate?

| You declare | Default constructor | Destructor | Copy | Move |
|---|---|---|---|---|
| nothing | yes | yes | yes | yes |
| any constructor | **no** | yes | yes | yes |
| destructor | yes | – | yes (deprecated) | **no** (copies instead) |
| copy constructor or copy assignment | constructor: no; assignment: yes | yes | the other one: yes (deprecated) | **no** (copies instead) |
| move constructor or move assignment | constructor: no; assignment: yes | yes | **deleted** | the other one: **no** |

Consequence: declare none of them (*rule of zero*) or all five.

## Value categories

| Expression | Category | Binds to |
|---|---|---|
| `x`, `*p`, `a[i]`, `++i`, `"text"` | lvalue | `T&`, `const T&` |
| `42`, `i++`, `a + b`, `f()` by value | prvalue | `T&&`, `const T&` |
| `std::move(x)`, `f()` returning `T&&` | xvalue | `T&&`, `const T&` |

In `template <class T> void f(T&& x)`, `T&&` is a *forwarding reference* and binds to everything.

## Casts

| Cast | For |
|---|---|
| `static_cast` | conversions between numbers, up and down a hierarchy without a check |
| `dynamic_cast` | down a hierarchy with a run-time check; `nullptr` or `bad_cast` |
| `const_cast` | removes `const`; writing to an object that is really constant is UB |
| `reinterpret_cast` | reinterprets addresses; mind strict aliasing |
| `std::bit_cast` | bit pattern of one type as another, without UB |

## Operator precedence, from strong to weak

| Level | Operators | Remark |
|---|---|---|
| 1 | `::` | |
| 2 | `a++` `a--` `f()` `a[i]` `.` `->` | `*p++` is `*(p++)` |
| 3 | `++a` `--a` `+a` `-a` `!` `~` `*p` `&a` `sizeof` `new` `(T)a` | from right to left |
| 4 | `.*` `->*` | |
| 5 | `*` `/` `%` | |
| 6 | `+` `-` | |
| 7 | `<<` `>>` | `1 << n + 1` is `1 << (n + 1)` |
| 8 | `<=>` | |
| 9 | `<` `<=` `>` `>=` | |
| 10 | `==` `!=` | `x & 1 == 0` is `x & (1 == 0)` |
| 11 | `&` | |
| 12 | `^` | |
| 13 | `\|` | |
| 14 | `&&` | |
| 15 | `\|\|` | |
| 16 | `?:` `=` `+=` … `throw` | from right to left; `cout << a ? b : c` is a trap |
| 17 | `,` | |

## Frequent undefined behaviour

| Code | Remedy |
|---|---|
| `INT_MAX + 1` | larger type, or check first |
| `x << 32` for an `int` | shift by less than the width |
| `a[n]`, `*v.end()` | `at()`, range-based loop |
| `*p` after `delete` | `unique_ptr` |
| reference to a local variable returned | return by value |
| reading an uninitialised variable | `int x{};` |
| `delete` instead of `delete[]` | `vector` |
| `*(float*)&i` | `bit_cast` |
| deleting through a base pointer without a virtual destructor | `virtual ~Base()` |
| two threads, one of them writing | mutex or `atomic` |
| `i = i++ + ++i` | separate statements |
| a comparator with `<=` in `sort` | `<` |

## Compiler switches

| Switch | Effect |
|---|---|
| `-std=c++20 -Wall -Wextra` | always |
| `-O0 -g` / `-Og -g` | debugging |
| `-O2` | normal release build |
| `-O3 -march=native` | more vectorisation, only for this processor |
| `-fsanitize=address,undefined` | memory errors and UB at run time |
| `-fsanitize=thread` | data races (not together with `address`) |
| `-DNDEBUG` | removes `assert` |
| `-S`, `-c`, `-E` | stop after compiling, assembling, preprocessing |
