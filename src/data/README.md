# Keyboard data

Copied from the hardware repository `axis57/keycaps/` (do not edit here; copy
again when the hardware changes):

| File            | Source                  | Content                                                                                 |
| --------------- | ----------------------- | --------------------------------------------------------------------------------------- |
| `keys.json`     | `keycaps/keys.json`     | switch centres in mm from the left / right switch PCBs (`hand`, `row`, `col`, `x`, `y`) |
| `legends.json`  | `keycaps/keymap.json`   | printed legends per key (`l0` base, `l1` FN, `l2` SYS), syntax in its `_doc`            |
| `palettes.json` | `keycaps/palettes.json` | keycap / case colours                                                                   |

The keycaps are printed with the `red_blue` accents (`keycaps/factory`): layer 1
red, layer 2 blue, the same colours as `--fn` / `--sys` in `src/index.css`.
`legends.test.ts` checks that every printed layer 1 / 2 legend has a binding in
the default keymap.

`layout.ts` turns `keys.json` into firmware positions
(`half * 30 + row * 6 + col`) and places the two halves side by side like
`tools/keycaps/render.py` does.
