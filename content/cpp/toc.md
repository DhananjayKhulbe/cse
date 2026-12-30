# Modern C++ | What actually happens in memory
C++20 from the toolchain up, with C++23 features labelled. Every feature is explained by what the compiler emits and where the bytes live.

## 1. Compilation, Toolchains, and Program Structure | From translation units to one executable.
- 1.1 From Source to Executable
- 1.2 Declarations, Definitions and the ODR
- 1.3 Headers, Include Guards and Modules
- 1.4 Compiler Flags, Warnings and Sanitizers

## 2. Variables, Types, and Expressions | Bits with an interpretation, and the conversions between them.
- 2.1 Fundamental Types and Initialization
- 2.2 Conversions, Promotions and auto
- 2.3 Expressions, Precedence and Evaluation Order

## 3. Control Flow | Branches, loops, and what the CPU makes of them.
- 3.1 Branches and Switch
- 3.2 Loops and Range-for

## 4. Functions and Scope | Calls, overloads, linkage and lifetime of names.
- 4.1 Function Calls and Parameter Passing
- 4.2 Overloading, Default Arguments and Scope

## 5. References and Pointers | Two ways to name an object that lives somewhere else.
- 5.1 Pointers
- 5.2 References and const

## 6. Arrays, Strings, and Vectors | Contiguous storage in three forms.
- 6.1 Arrays and Decay
- 6.2 std::vector: Size, Capacity, Reallocation
- 6.3 std::string, string_view and span

## 7. Memory, Stack, and Heap | Where objects live and what it costs to put them there.
- 7.1 Storage Duration and the Address Space
- 7.2 new, delete and the Allocator

## 8. Structs and Classes | Layout, invariants and access.
- 8.1 Object Layout and Padding
- 8.2 Classes, Invariants and const Members

## 9. Constructors and Destructors | Establishing and tearing down invariants.
- 9.1 Constructors and Member Initialization
- 9.2 Destructors and Destruction Order

## 10. Object Lifetimes and RAII | The most important idea in the language.
- 10.1 Lifetime Rules
- 10.2 RAII

## 11. Operator Overloading | Making types behave like the built-ins.
- 11.1 Operators and the Spaceship

## 12. Inheritance and Polymorphism | Dynamic dispatch and its price.
- 12.1 Inheritance and Object Slicing
- 12.2 Virtual Functions and the vtable

## 13. Templates and Generic Programming | Code the compiler writes for you.
- 13.1 Function and Class Templates
- 13.2 Concepts and Constraints

## 14. STL Containers | Choosing by memory layout and operation cost.
- 14.1 Sequence Containers
- 14.2 Associative and Unordered Containers

## 15. Iterators and STL Algorithms | One interface between data and code.
- 15.1 Iterators and Invalidation
- 15.2 Algorithms and Ranges

## 16. Lambdas and Function Objects | Closures are just structs.
- 16.1 Lambdas and Captures

## 17. Smart Pointers | Ownership as a type.
- 17.1 unique_ptr
- 17.2 shared_ptr and weak_ptr

## 18. Copy and Move Semantics | Duplicating state versus transferring it.
- 18.1 Copy Semantics and the Rule of Three
- 18.2 Move Semantics and the Rule of Five

## 19. Value Categories and Perfect Forwarding | lvalues, xvalues, prvalues and why they exist.
- 19.1 Value Categories and Copy Elision
- 19.2 Forwarding References

## 20. Constexpr and Compile-Time Programming | Moving work to the compiler.
- 20.1 constexpr, consteval and constinit

## 21. Exception Handling | Error paths that respect ownership.
- 21.1 Exceptions and Safety Guarantees

## 22. Undefined Behavior and Memory Safety | What the optimizer is allowed to assume.
- 22.1 Undefined Behavior
- 22.2 Lifetime and Bounds Bugs

## 23. File I/O | Streams, buffering and binary data.
- 23.1 Streams and Files

## 24. Multithreading and Synchronization | Shared memory without data races.
- 24.1 Threads, Mutexes and Condition Variables
- 24.2 Atomics and the Memory Model

## 25. Performance and Memory Locality | Layout is an algorithmic decision.
- 25.1 Data-Oriented Layout and Measurement

## 26. Competitive Programming in C++ | Fast, correct code under time pressure.
- 26.1 Idioms, I/O and Pitfalls

## 27. Debugging, Profiling, and Build Systems | Finding out what the program actually does.
- 27.1 Debuggers, Sanitizers and Profilers
- 27.2 CMake

## 28. Advanced Modern C++ Features | Coroutines, ranges and what C++23 adds.
- 28.1 Coroutines, Ranges and C++23
