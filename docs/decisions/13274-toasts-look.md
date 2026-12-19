# 13274 — toasts drawn from toasts.png
`gui/toasts.png` comes from the 1.18.2 jar (same source as grindstone/stonecutter/book; added to build-gui's jarNew list).
`H.drawAdvToasts` now follows ToastManager: up to 5 slots top-right, 600 ms squared slide in/out, 5000 ms shown;
frames from AdvancementToast (v0), RecipeToast (v32), SystemToast (v64, 9-slice parts), TutorialToast (v96 + 20x20 icons at 176,0 + progress bar).
Text via NS.Gui.text. `H.say` messages show as a system toast. Check: tools/toastlookcheck.mjs.
