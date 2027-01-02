# 13275 advancements screen look

Sheets adv_window/adv_tabs/adv_widgets/adv_bg_{adventure,end,husbandry,nether,stone} come from the 1.18.2 jar (gui/advancements/*), same source as grindstone/stonecutter. Draw ported from AdvancementsScreen/Tab/Widget/TabType; hit rects unchanged. The black pan fill and the connecting lines are vanilla `fill()` calls and go through fl(). Description colour is the frame title format (style beats -5592406).
