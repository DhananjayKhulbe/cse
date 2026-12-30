# Linux systems programming
> Signals, system calls, functions safe in handlers, tools

## Signals

| No. | Name | Default | Cause |
|---|---|---|---|
| 1 | `SIGHUP` | terminate | terminal closed |
| 2 | `SIGINT` | terminate | Ctrl-C |
| 3 | `SIGQUIT` | core dump | Ctrl-\\ |
| 4 | `SIGILL` | core dump | illegal instruction |
| 6 | `SIGABRT` | core dump | `abort()`, failed `assert` |
| 8 | `SIGFPE` | core dump | integer division by zero |
| 9 | `SIGKILL` | terminate | cannot be caught, blocked or ignored |
| 10 | `SIGUSR1` | terminate | free for your own use |
| 11 | `SIGSEGV` | core dump | invalid memory access |
| 13 | `SIGPIPE` | terminate | writing to a pipe or socket without a reader |
| 14 | `SIGALRM` | terminate | `alarm()` |
| 15 | `SIGTERM` | terminate | polite request to stop; default of `kill` |
| 17 | `SIGCHLD` | ignore | child stopped or terminated |
| 18 | `SIGCONT` | continue | |
| 19 | `SIGSTOP` | stop | cannot be caught, blocked or ignored |
| 20 | `SIGTSTP` | stop | Ctrl-Z |

Numbers for x86-64 and ARM. A shell reports 128 + number for a process killed by a signal: 139 = 128 + 11.

## System calls

| Call | Success | Failure | Note |
|---|---|---|---|
| `fork()` | child: 0, parent: PID | −1 | copy-on-write |
| `execve(path, argv, envp)` | does not return | −1 | PID and open files remain |
| `waitpid(pid, &st, opt)` | PID | −1 | `WNOHANG`: 0 if none has finished |
| `open(path, flags, mode)` | descriptor | −1 | the smallest free number |
| `read(fd, buf, n)` | bytes, 0 = end | −1 | may deliver less than n |
| `write(fd, buf, n)` | bytes | −1 | may write less than n |
| `close(fd)` | 0 | −1 | |
| `dup2(old, new)` | new | −1 | closes `new` first |
| `pipe(fd)` | 0 | −1 | `fd[0]` reads, `fd[1]` writes |
| `mmap(…)` | address | `MAP_FAILED` | not `NULL` |
| `kill(pid, sig)` | 0 | −1 | negative pid: process group |
| `sigprocmask(how, set, old)` | 0 | −1 | `SIG_BLOCK`, `SIG_UNBLOCK`, `SIG_SETMASK` |
| `socket`, `bind`, `listen`, `accept`, `connect` | 0 or descriptor | −1 | |

After a failure, look at `errno`. The `pthread_*` functions return the error code instead.

## In a signal handler

**Allowed** (async-signal-safe): `write`, `_exit`, `waitpid`, `kill`, `sigprocmask`, `sigaction`, `read`, `open`, `close`, `fork`, `execve`.

**Forbidden**: `printf`, `malloc`, `free`, `exit`, almost everything from the standard library.

Rules: save and restore `errno`; share only `volatile sig_atomic_t` flags; block signals around shared data structures.

## Memory layout of a process, from low to high

| Area | Content | Permissions |
|---|---|---|
| `.text`, `.rodata` | code, constants, string literals | r-x, r-- |
| `.data` | initialised global variables | rw- |
| `.bss` | global variables that are zero; no space in the file | rw- |
| heap | `malloc`; grows upwards (`brk`) | rw- |
| mappings | shared libraries, `mmap` | varies |
| stack | frames; grows downwards | rw- |
| kernel | not accessible in user mode | |

## Tools

| Question | Command |
|---|---|
| Which machine code? | `objdump -d prog` |
| Which symbols? | `nm prog.o`: T defined, U undefined, D data, B bss |
| Which sections? | `readelf -S prog` |
| Which libraries? | `ldd prog` |
| Which system calls? | `strace -f ./prog` |
| Which mappings? | `cat /proc/PID/maps` |
| Memory errors? | `valgrind ./prog`, `-fsanitize=address` |
| Where does the time go? | `perf record -g ./prog; perf report` |
| Cache misses? | `perf stat -e cache-misses ./prog` |
| Which ports are open? | `ss -tlnp` |

## gdb

| Command | Effect |
|---|---|
| `break f`, `break x.c:12 if i == 5` | breakpoint, with a condition |
| `run`, `continue`, `next`, `step`, `finish` | execute |
| `stepi`, `nexti` | single machine instructions |
| `bt`, `frame 2`, `info locals` | call stack and variables |
| `print/x x`, `x/8gx $rsp` | value in hex; 8 words of 8 bytes from the stack |
| `watch x` | stop on change |
| `disas f`, `info registers` | assembly, registers |
| `layout asm` | assembly in a window |
