import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Size, WidgetContext } from "@richardwooding/tvshell-widget-sdk";
import { createWidget } from "../src/widget";

type Cb<T> = (v: T) => void;

function fakeCtx(settings: Record<string, unknown>, size: Partial<Size> = {}) {
  const subs = { settings: [] as Cb<Record<string, unknown>>[], vis: [] as Cb<boolean>[], size: [] as Cb<Size>[] };
  const sub = <T,>(list: Cb<T>[]) => (cb: Cb<T>) => {
    list.push(cb);
    return () => list.splice(list.indexOf(cb), 1);
  };
  const ctx = {
    id: "io.github.richardwooding.worldclock",
    instanceId: "t1",
    settings,
    theme: { accent: "#4af" },
    size: { w: 12, h: 3, width: 624, height: 150, ...size } as Size,
    interactive: false,
    onSettings: sub(subs.settings),
    onSize: sub(subs.size),
    onVisibility: sub(subs.vis),
    onFocus: () => () => {},
    onEnter: () => () => {},
    onExit: () => () => {},
    onKey: () => () => {},
    exit() {},
    fetch: () => Promise.reject(new Error("no network")),
    asset: (p: string) => p,
  } as unknown as WidgetContext & { settings: Record<string, unknown> };
  return { ctx, subs };
}

const texts = (root: HTMLElement, sel: string) =>
  [...root.querySelectorAll(sel)].map((e) => e.textContent);

let root: HTMLElement;
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-06-15T20:00:00Z"));
  root = document.createElement("div");
  document.body.append(root);
});
afterEach(() => {
  vi.useRealTimers();
  root.remove();
});

it("renders the default places relative to the TV's zone", () => {
  const { ctx } = fakeCtx({});
  const cleanup = createWidget({ localZone: "Europe/London" }).mount(root, ctx) as () => void;
  expect(texts(root, ".wc-name")).toEqual(["London", "New York", "Tokyo"]);
  expect(texts(root, ".wc-time")).toEqual(["21:00", "16:00", "05:00"]);
  expect(texts(root, ".wc-rel")).toEqual(["Same time", "Today · \u22125 h", "Tomorrow · +8 h"]);
  const night = [...root.querySelectorAll(".wc-place")].map((e) => e.classList.contains("night"));
  expect(night).toEqual([true, false, true]);
  expect(root.querySelector<HTMLElement>(".wc")!.style.gridTemplateColumns).toContain("repeat(3");
  cleanup();
});

it("shows Unknown time zone for a bad entry, 12-hour time and seconds", () => {
  const { ctx } = fakeCtx({ zones: "Asia/Kolkata\nAtlantis = Ocean/Atlantis", format24h: false, showSeconds: true });
  createWidget({ localZone: "UTC" }).mount(root, ctx);
  expect(texts(root, ".wc-name")).toEqual(["Kolkata", "Atlantis"]);
  expect(texts(root, ".wc-time")).toEqual(["1:30:00AM", "Unknown time zone"]);
  expect(texts(root, ".wc-period")).toEqual(["AM"]);
  expect(texts(root, ".wc-rel")[0]).toBe("Tomorrow · +5:30 h");
});

it("ticks on the minute, stops while hidden and follows settings", () => {
  const { ctx, subs } = fakeCtx({ zones: "UTC" });
  const cleanup = createWidget({ localZone: "UTC" }).mount(root, ctx) as () => void;
  expect(texts(root, ".wc-time")).toEqual(["20:00"]);
  vi.advanceTimersByTime(60_100);
  expect(texts(root, ".wc-time")).toEqual(["20:01"]);

  subs.vis.forEach((cb) => cb(false));
  expect(vi.getTimerCount()).toBe(0);
  vi.setSystemTime(new Date("2026-06-15T21:10:00Z"));
  subs.vis.forEach((cb) => cb(true));
  expect(texts(root, ".wc-time")).toEqual(["21:10"]);

  ctx.settings.zones = "";
  subs.settings.forEach((cb) => cb(ctx.settings));
  expect(root.textContent).toContain("Add places");

  cleanup();
  expect(vi.getTimerCount()).toBe(0);
});

it("never puts setting text into HTML", () => {
  const { ctx } = fakeCtx({ zones: "<img src=x onerror=alert(1)> = UTC" });
  createWidget({ localZone: "UTC" }).mount(root, ctx);
  expect(root.querySelector("img")).toBeNull();
  expect(texts(root, ".wc-name")[0]).toBe("<img src=x onerror=alert(1)>");
});
