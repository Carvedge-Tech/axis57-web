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

## Assistant downloads

After building all three v0.3.1 packages, put them and their release SHA256SUMS
in the same directory. Generate the download and update metadata together.

```sh
node scripts/assistant-manifest.mjs DIR 0.3.1 '新增电池管理和可选的输入统计，支持按键热力图、语音使用趋势和离线查看。新功能需要左手固件 v0.5.0。'
```

The command leaves assistant.json unchanged if verification fails. Verify the
files on the mic-v0.3.1 release before deploying the site. The minimum version
applies to basic assistant support. History requires left firmware v0.5.0.
