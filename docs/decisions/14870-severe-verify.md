# A severe issue closes only from a later verify pass (#14870, Dan 25 Dec)
A landing or `done --already-fixed` leaves a `severe` issue open: label `verify-severe`, line `wait-for: full-run after <sha>`.
After that run is published, another worker verifies (reproduce, search the class) and closes with `done --already-fixed --msg "... class: ..."`.
Exempt: `red-check` and `master-red` (the full suite reopens them itself). A manual close on GitHub is not intercepted.
Side effect: `Depends on:` and phase gates see the issue as open until it is verified.
