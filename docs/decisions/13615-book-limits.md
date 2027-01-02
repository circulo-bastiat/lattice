# 13615 — book and quill limits (settled from .decomp)

The issue text says "256 chars/page, title <= 16". The 1.18.2 decomp says otherwise:

- `BookEditScreen.java:70` page filter: `length() < 1024 && getWrappedLinesHeight(text, 114) <= 128` -> max 1023 chars/page.
- `BookEditScreen.java:73` title filter: `length() < 16` -> max 15 chars.
- `BookUpdateC2SPacket`: pages readString(8192), title readString(128), max 200 pages in packet; the screen caps at 100.

Engine (`src/14l_use.js` Book: MAX_PAGE_CHARS 1024 with `>=` refusal, MAX_TITLE 15) matches.
`bookeditcheck` asserts char 1023 ok / 1024 refused and the signed NBT keys (author,title,filtered_title,pages); 10 breaks caught.
Lectern comparator + pulse: `lecterncheck`; sign screen: `signeditscreen11725check`. All pass on master.
Book/sign screens are client-only UI, so there is no server-side NBT to lockstep beyond the item/block-entity keys already checked.
