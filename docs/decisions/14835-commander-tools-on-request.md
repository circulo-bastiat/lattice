# Commander tools on request (#14835)

Dan, 25 Dec 2026: tools are on request only, for the commanders. This replaces the part of #4992 that kept the commander's full tool set.
`roles.commander.trim` starts it with Bash, Read, Edit, Write and ToolSearch. The fixer is unchanged.
Not measured yet: whether the CLI loads other built-in tools through ToolSearch under `--tools`, and the per-call context saved.
