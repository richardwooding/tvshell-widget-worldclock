# tvshell world clocks widget

The time in several places side by side, for the
[tvshell](https://github.com/richardwooding/tvshell) TV home screen. Each place
shows its name, the time in large numbers and a small line such as
"Tomorrow · +9 h" or "Yesterday · −2 h", relative to the TV's own time.
Places where it's night (before 07:00 or from 19:00) are dimmed and get a
small moon. Up to 6 places, in a row or a grid depending on the tile's shape.

It works entirely offline: it needs no network access and no API key.

## Install

On the TV's admin page (`http://tvshell.local/admin/`), go to **Widgets** and
install:

```
richardwooding/tvshell-widget-worldclock
```

Add `@v0.1.0` to pin a version. Then add it to the layout. Sizes: 12×3
(default), 8×3, 6×6 and 16×3.

## Settings

| Setting | Default | Notes |
| --- | --- | --- |
| Places | London, New York, Tokyo | One per line as `Label = Area/City`, e.g. `Sydney = Australia/Sydney`. A line with just `Area/City` uses the city as the label (`America/New_York` → "New York"). Lines starting with `#` are ignored. |
| 24-hour clock | on | Off shows 12-hour time with AM/PM. |
| Show seconds | off | Ticks every second instead of every minute. |

Zone names are IANA time zones, as listed on
[Wikipedia](https://en.wikipedia.org/wiki/List_of_tz_database_time_zones).
A name the TV doesn't recognise shows "Unknown time zone" for that place.
Daylight saving and half-hour zones (such as `Asia/Kolkata`) are handled by
the browser's time-zone data.

## Privacy

The widget makes no network requests. Your list of places stays in the
TV's settings.

## Develop

`npm install`, then:

- `npm test` runs the unit and rendering tests (vitest, happy-dom);
- `npm run pack` builds `widget.zip` and its checksum;
- `npx vite`, then open `/preview/`, shows the widget at every size.

Releases are published by pushing a tag that matches `version` in
`tvshell-widget.json` (for example `v0.1.0`).

This repo started from
[tvshell-widget-template](https://github.com/richardwooding/tvshell-widget-template);
see [docs/widgets.md](https://github.com/richardwooding/tvshell/blob/main/docs/widgets.md)
for the manifest reference and the sandbox rules.

MIT licence.
