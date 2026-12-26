# 13272 — SignEditScreen look
Drawn from `entity/sign.png` (added to build-gui's list; the 1.13.2 jar has one oak sheet, so every wood type shows oak
until later sheets are sourced), `widgets.png` Done button, bitmap font text. Numbers from SignEditScreen.render:
93.75 scale, 2/3 model scale, text 0.0104167*93.75, wall sign lowered 0.3125 block. Not drawn: text selection highlight
(the sign edit state has no selection yet), 3D perspective (the front face is blitted flat; the model is viewed head-on).
