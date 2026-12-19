# #11928: perf-regression for 23cece158 (PR #11925) is a false positive

Merge 23cece158 (land #11925) has an empty diff against its first parent e26303852
(`git diff --stat e26303852 23cece158` prints nothing); the PR only reported an already-fixed issue.
No src/ or worker file changed, so the low/micro deltas are runner noise. No engine change needed.
