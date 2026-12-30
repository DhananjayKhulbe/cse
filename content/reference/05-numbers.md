# Numbers to know
> Powers of two, ranges, IEEE 754, latencies

## Powers of two

| n | 2ⁿ | Name |
|---|---|---|
| 7 | 128 | |
| 8 | 256 | |
| 10 | 1,024 | Ki ≈ 10³ |
| 12 | 4,096 | one page |
| 15 | 32,768 | |
| 16 | 65,536 | |
| 20 | 1,048,576 | Mi ≈ 10⁶ |
| 30 | 1,073,741,824 | Gi ≈ 10⁹ |
| 31 | 2,147,483,648 | |
| 32 | 4,294,967,296 | |
| 40 | 1,099,511,627,776 | Ti ≈ 10¹² |
| 53 | 9,007,199,254,740,992 | integers exact in `double` up to here |
| 63 | ≈ 9.22 · 10¹⁸ | |
| 64 | ≈ 1.84 · 10¹⁹ | |

Trick: 2³⁷ = 2⁷ · 2³⁰ = 128 Gi. log₂ 10 ≈ 3.32, thus 10 decimal digits ≈ 33 bits.

## Integer ranges

| Type | Minimum | Maximum |
|---|---|---|
| `int8_t` | −128 | 127 |
| `int16_t` | −32,768 | 32,767 |
| `int32_t` | −2,147,483,648 | 2,147,483,647 |
| `int64_t` | ≈ −9.22 · 10¹⁸ | ≈ 9.22 · 10¹⁸ |
| `uint32_t` | 0 | 4,294,967,295 |
| `uint64_t` | 0 | ≈ 1.84 · 10¹⁹ |

## Floating point

| | `float` | `double` |
|---|---|---|
| Sign / exponent / fraction | 1 / 8 / 23 | 1 / 11 / 52 |
| Bias | 127 | 1023 |
| Largest | ≈ 3.4 · 10³⁸ | ≈ 1.8 · 10³⁰⁸ |
| Smallest normal | ≈ 1.18 · 10⁻³⁸ | ≈ 2.2 · 10⁻³⁰⁸ |
| Machine epsilon | 2⁻²³ ≈ 1.2 · 10⁻⁷ | 2⁻⁵² ≈ 2.2 · 10⁻¹⁶ |
| Decimal digits | about 7 | about 16 |

| Exponent field | Fraction | Value |
|---|---|---|
| 0 | 0 | ±0 |
| 0 | ≠ 0 | denormalised: 0.f · 2^(1 − bias) |
| in between | any | 1.f · 2^(e − bias) |
| all ones | 0 | ±∞ |
| all ones | ≠ 0 | NaN |

## Latencies (order of magnitude, current desktop processor)

| Operation | Time | In cycles at 4 GHz |
|---|---|---|
| addition | 0.25 ns | 1 |
| multiplication | 0.75 ns | 3 |
| L1 cache | 1 ns | 4–5 |
| branch misprediction | 4 ns | 15–20 |
| L2 cache | 4 ns | 14–16 |
| integer division, 64 bits | 3–10 ns | 10–40 |
| L3 cache | 10–20 ns | 40–80 |
| uncontended mutex | 20 ns | 80 |
| main memory | 80–100 ns | 300–400 |
| system call | 0.1–0.5 µs | 400–2,000 |
| context switch | 1–5 µs | several thousand |
| read 4 KB from an NVMe SSD | 50–100 µs | |
| round trip within a data centre | 0.5 ms | |
| hard disk: seek + rotation | 10 ms | |
| round trip Europe–USA | 100 ms | |

These values vary by machine and year. The *ratios* are what to remember.

## Hexadecimal

| Hex | Binary | Hex | Binary | Hex | Binary | Hex | Binary |
|---|---|---|---|---|---|---|---|
| 0 | 0000 | 4 | 0100 | 8 | 1000 | C | 1100 |
| 1 | 0001 | 5 | 0101 | 9 | 1001 | D | 1101 |
| 2 | 0010 | 6 | 0110 | A | 1010 | E | 1110 |
| 3 | 0011 | 7 | 0111 | B | 1011 | F | 1111 |
