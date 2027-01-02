# #14796: how old a GPU result may be and still count at the FINAL GATE

A published `gpu-run` result counts for 14 days from the time its file was written; an undated one never counts.

- Requiring the same commit as the full run would keep every GPU row red: the GPU checks run about weekly, master moves hourly.
- 14 days is two of those runs, so one missed run does not turn the rows red.
- `gpupublish` runs even when the GPU run failed, and then re-publishes the older file. Dating by file time lets that result age out.
