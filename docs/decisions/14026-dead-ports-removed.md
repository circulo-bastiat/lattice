# #14026 Dead 02q/02o ports removed from the build (out-of-scope ruling)

Not ported / removed from the one-file build, because no NS.* export was called outside the set (grep of src/ and
src/workers/): ServerConfig (02q_serverconfig), UtilClasses (02q_utilclasses), UtilMath (02q_utilmath),
UtilCollection incl. PackedIntegerArray (02q_utilcollection), UtilRegistry (02q_registry), Profiling (02q_profiling),
Shape (02q_shape), WorldState incl. SaveVersionInfo (02q_worldstate), NetListener (02o_netlistener).

MC-Lite has no dedicated server config, packet listeners, profiler, or vanilla registry wrapper; chunk palettes use
their own storage. Their checks (stages.d/*11745,11751,11762-11767,11769,12910,13429) were dropped with them.
Revisit only when a feature needs the behaviour: then port it where it is called, not as an unused class.
