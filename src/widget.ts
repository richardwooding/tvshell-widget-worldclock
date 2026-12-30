import type { WidgetContext, WidgetDefinition } from "@richardwooding/tvshell-widget-sdk";
import {
  DEFAULT_ZONES,
  chooseColumns,
  describe,
  formatTime,
  parsePlaces,
  relative,
  type Place,
} from "./zones";

export interface Options {
  /** Clock source; tests pass a fixed one. */
  now?: () => Date;
  /** The TV's zone; undefined uses the system zone. */
  localZone?: string;
}

const CSS = `
.wc{box-sizing:border-box;width:100%;height:100%;padding:var(--tv-gap,4cqmin);display:grid;gap:var(--tv-gap,4cqmin);grid-auto-rows:minmax(0,1fr);overflow:hidden;color:var(--tv-text,#fff);font-family:var(--tv-font,system-ui,sans-serif)}
.wc-place{container-type:size;min-width:0;min-height:0;display:flex;flex-direction:column;justify-content:center;overflow:hidden}
.wc-label,.wc-rel,.wc-time,.wc-msg{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.15}
.wc-label{font-size:min(23cqh,12cqw);font-weight:500;display:flex;align-items:center;gap:.3em}
.wc-name{overflow:hidden;text-overflow:ellipsis}
.wc-time{font-size:min(40cqh,31cqw);font-weight:300;line-height:1.05;font-variant-numeric:tabular-nums;letter-spacing:-.01em}
.wc.secs .wc-time{font-size:min(40cqh,19cqw)}
.wc.h12 .wc-time{font-size:min(40cqh,25cqw)}
.wc.secs.h12 .wc-time{font-size:min(40cqh,16.5cqw)}
.wc-period{font-size:.4em;font-weight:500;margin-left:.2em;color:var(--tv-muted,rgb(255 255 255/68%))}
.wc-rel{font-size:min(18cqh,9.5cqw);color:var(--tv-muted,rgb(255 255 255/68%))}
.wc-place.night .wc-time{opacity:.62}
.wc-moon{display:none;flex:none;width:.62em;height:.62em;border-radius:50%;box-shadow:inset -.2em -.06em 0 0 var(--tv-muted,rgb(255 255 255/68%));transform:rotate(-20deg)}
.wc-place.night .wc-moon{display:inline-block}
.wc-place.bad .wc-time{font-size:min(17cqh,10cqw);font-weight:400;color:var(--tv-muted,rgb(255 255 255/68%));line-height:1.3}
.wc-msg{grid-column:1/-1;align-self:center;justify-self:center;font-size:min(16cqh,7cqw);color:var(--tv-muted,rgb(255 255 255/68%))}
`;

interface Row {
  place: Place;
  el: HTMLElement;
  time: HTMLElement;
  period: HTMLElement;
  rel: HTMLElement;
  lastLine?: string;
  lastTime?: string;
}

function el(tag: string, cls: string, text?: string): HTMLElement {
  const e = document.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export function createWidget(opts: Options = {}): WidgetDefinition {
  const now = opts.now ?? (() => new Date());
  return {
    mount(root: HTMLElement, ctx: WidgetContext) {
      const style = document.createElement("style");
      style.textContent = CSS;
      const grid = el("div", "wc");
      root.replaceChildren(style, grid);

      let rows: Row[] = [];
      let format24h = true;
      let showSeconds = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      let visible = true;
      let size = ctx.size;

      function layout() {
        const n = Math.max(1, rows.length);
        const w = size?.width || root.clientWidth || 0;
        const h = size?.height || root.clientHeight || 0;
        grid.style.gridTemplateColumns = `repeat(${chooseColumns(n, w, h)},minmax(0,1fr))`;
      }

      function build() {
        const s = ctx.settings ?? {};
        const zones = typeof s.zones === "string" ? s.zones : DEFAULT_ZONES;
        format24h = s.format24h !== false;
        showSeconds = s.showSeconds === true;
        grid.className = `wc${showSeconds ? " secs" : ""}${format24h ? "" : " h12"}`;
        rows = parsePlaces(zones).map((place) => {
          const box = el("div", place.valid ? "wc-place" : "wc-place bad");
          const label = el("div", "wc-label");
          label.append(el("span", "wc-moon"), el("span", "wc-name", place.label));
          const time = el("div", "wc-time");
          const period = el("span", "wc-period");
          const rel = el("div", "wc-rel");
          box.append(label, time, rel);
          return { place, el: box, time, period, rel };
        });
        if (rows.length === 0) {
          grid.replaceChildren(el("div", "wc-msg", "Add places in the widget's settings"));
        } else {
          grid.replaceChildren(...rows.map((r) => r.el));
        }
        layout();
        update();
      }

      function update() {
        const d = now();
        for (const r of rows) {
          if (!r.place.valid) {
            if (r.lastTime === undefined) {
              r.time.textContent = "Unknown time zone";
              r.rel.textContent = r.place.zone;
              r.lastTime = "";
            }
            continue;
          }
          let rel;
          try {
            rel = relative(d, r.place.zone, opts.localZone);
          } catch {
            r.time.textContent = "Unknown time zone";
            continue;
          }
          const t = formatTime(rel.wall, format24h, showSeconds);
          if (t.time + t.period !== r.lastTime) {
            r.lastTime = t.time + t.period;
            r.time.textContent = t.time;
            if (t.period) {
              r.period.textContent = t.period;
              r.time.append(r.period);
            }
          }
          const line = describe(rel);
          if (line !== r.lastLine) {
            r.lastLine = line;
            r.rel.textContent = line;
          }
          r.el.classList.toggle("night", rel.night);
        }
      }

      function schedule() {
        if (timer !== undefined) clearTimeout(timer);
        timer = undefined;
        if (!visible) return;
        const unit = showSeconds ? 1000 : 60000;
        const wait = unit - (now().getTime() % unit) + 25;
        timer = setTimeout(() => {
          update();
          schedule();
        }, wait);
      }

      build();
      schedule();

      const offs = [
        ctx.onSettings(() => {
          build();
          schedule();
        }),
        ctx.onSize((s) => {
          size = s;
          layout();
        }),
        ctx.onVisibility((v) => {
          visible = v;
          if (v) update();
          schedule();
        }),
      ];
      return () => {
        if (timer !== undefined) clearTimeout(timer);
        offs.forEach((off) => off());
      };
    },
  };
}
