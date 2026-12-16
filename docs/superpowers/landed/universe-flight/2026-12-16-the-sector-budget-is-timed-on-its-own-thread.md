# The sector budget is timed on its own thread, against a yardstick run beside it

2026-12-16 on `claude/sector-budget-by-work`. `space.test.js`’s “ten sectors it has never made in under 600 ms” failed `main`’s Deploy at 2,375 ms, and read 697, 864, 2,152 and 2,556 ms on other runs, for work that takes 300 to 444 ms here.

- **The cause was the clock.** The test read `process.cpuUsage()`, the whole process’s CPU time, and the tests run as threads of one process: every other test file running beside it was counted. It now reads `process.threadCpuUsage()`, this thread’s alone (the process’s where a Node has none).
- **A slower runner is not a slower generator.** The budget is held as a share of a fixed piece of work of the same kind (seeded draws, powers and roots, small rows made and dropped), timed before and after the sectors in the same test, the lesser taken: six yards, where a yard takes 100 ms on the machine the budget was set on (1,500,000 turns took 79.4 ms there, so it is 1,900,000). That is the same 600 ms there, and as strict about a real slowdown anywhere: ten fresh sectors take about 3.3 yards today, so a generator twice as slow fails.
- Passed three times alone, four times while 794 other test files ran beside it, and inside that run. The 600 ms itself is not raised.
