# AESX v1 local validation

The canonical writer and permissive reader both use original JWE protected-header bytes as authenticated additional data. Independent OpenSSL fixtures verify key and password interchange, including reordered and spaced headers and a package with 650,000 iterations. Replacing an authenticated header with its semantically equivalent serialization fails authentication. Tests reject escaped duplicate properties, unsupported algorithms and fields, invalid UTF-8 and base64url, and noninteger or out-of-range password work before derivation.

The browser benchmark uses synthetic input, an offline browser context and a 390 px emulated viewport on a Windows desktop. The memory metric is a sampled delta in V8 used heap plus backing storage, excluding native browser-process memory. GC is requested between cases. These observations are lower bounds on peak allocation, and the viewport emulation does not measure a physical phone.

| Input | Mode | Edge seal / open | Chrome seal / open | Largest sampled allocation delta |
| --- | --- | --- | --- | --- |
| 25 MiB single file | Key | 24 / 59 ms | 23 / 68 ms | 217 MiB |
| Five 5 MiB entries in one package | Key | 23 / 51 ms | 23 / 94 ms | 217 MiB |
| 1 MiB single file | Password | 109 / 132 ms | 108 / 113 ms | 5.8 MiB |
| 25 MiB single file | Password | 134 / 183 ms | 140 / 175 ms | 158 MiB |

Every case restored all input bytes and entry names. The current reader writes base64url into the destination ciphertext buffer where supported, and the compatibility fallback passes the same independent interoperability checks. Earlier desktop sampling recorded deltas up to approximately 242 MiB. Differences between runs also reflect sampling and garbage collection. The preview keeps the existing 25 MiB aggregate and per-file limits. These measurements do not justify raising the batch limit. The writer still uses 600,000 iterations, and the provisional reader bounds are 600,000 through 1,000,000 inclusive.

Reproduce with the browser acceptance script and HEXFIELD_BENCHMARK=1. Set HEXFIELD_BROWSER_CHANNEL to msedge or chrome and optionally HEXFIELD_BENCHMARK_REPORT to a writable JSON output path. [Edge measurements](aesx-edge-benchmark.json) and [Chrome measurements](aesx-chrome-benchmark.json).

Compatibility remains provisional pending physical mobile and lower-memory performance measurements, native process memory evidence, and remaining P1 acceptance coverage.

2026-11-24 additional desktop Chrome run: all four synthetic cases restored exact bytes. The 25 MiB single-key case sealed/opened in 45/125 ms; the five-entry 25 MiB case in 49/127 ms, with a largest sampled delta of 227,262,834 bytes (about 217 MiB). This remains a sampled JavaScript heap/backing-store delta that excludes native process memory and allocations between samples, not a physical-device peak. [Current run](aesx-chrome-benchmark-current.json).

2026-11-25 desktop Edge 158.0.4370.33 restored all four cases exactly. The 25 MiB single-file key case took 26 ms to seal and 30 ms to open. The five-entry 25 MiB key case took 29 ms and 35 ms. The 25 MiB password case took 84 ms and 99 ms. The highest sampled V8 heap and backing-store delta in this run was 166,062,896 bytes. The existing higher desktop samples remain relevant, and physical-device and native-process evidence is pending.

## Windows process counters

On the ASUS Zenbook A16 UX3607OA, Windows build 28000 on ARM64 with approximately 47.6 GiB visible RAM, both runs restored all four synthetic cases exactly. Chrome ran at its normal configuration. Edge used a 128 MiB V8 old-space limit. That flag limits part of the JavaScript heap. Browser process private memory, native allocations and backing stores can exceed it.

| Browser and constraint | 25 MiB single key seal / open | 25 MiB bundle seal / open | 25 MiB password seal / open | Largest sampled private-byte growth | Largest total sampled working set |
| --- | --- | --- | --- | --- | --- |
| Chrome 158.0.8127.37, normal | 16 / 33 ms | 26 / 30 ms | 76 / 95 ms | About 158 MiB | About 923 MiB |
| Edge 158.0.4370.33, 128 MiB V8 old space | 36 / 37 ms | 23 / 47 ms | 81 / 97 ms | About 143 MiB | About 1,004 MiB |

Windows process counters are summed across the seven Chrome and eight Edge test-browser PIDs reported by Chromium CDP. Private bytes are private committed memory. Summed working set includes shared pages and all sampled browser-session processes. Each case had five to eight samples with gaps as long as 108 ms. These are observed lower bounds on the sampled peaks, and the Edge result remains a desktop memory constraint exercise. Physical mobile and representative low-memory device results are pending.

Reproduce on Windows with the browser suite and `HEXFIELD_BENCHMARK=1` plus `HEXFIELD_NATIVE_MEMORY=1`. Set `HEXFIELD_V8_HEAP_MIB=128` before launch to apply the Edge test constraint. [Normal Chrome measurements](aesx-chrome-native-windows.json) and [constrained Edge measurements](aesx-edge-native-windows-128mib.json).
