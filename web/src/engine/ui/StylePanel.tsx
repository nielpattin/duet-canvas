import { useValue } from "@tldraw/state-react";
import type { CanvasEditor } from "../editor.ts";
import type { TLShape } from "@tldraw/tlschema";
import { DEFAULT_TOOL_STYLES } from "../interaction/tools.ts";
import { FONT_FAMILY, FONT_NAMES, type FontName } from "../render/fonts.ts";

const FILL_LABEL: Record<string, string> = {
  none: "No fill",
  semi: "Semi fill",
  solid: "Solid fill",
  pattern: "Pattern fill",
};
const DASH_LABEL: Record<string, string> = {
  draw: "Draw",
  dashed: "Dashed",
  dotted: "Dotted",
  solid: "Solid",
};
const SIZE_LABEL: Record<string, string> = {
  s: "Small",
  m: "Medium",
  l: "Large",
  xl: "Extra large",
};
const FONT_LABEL: Record<FontName, string> = {
  draw: "Draw",
  sans: "Sans",
  serif: "Serif",
  mono: "Mono",
};
const labelOf = (value: string) =>
  value
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");

const COLORS: Array<[string, string]> = [
  ["black", "#1d1d1d"],
  ["grey", "#9fa8b2"],
  ["light-violet", "#e599f7"],
  ["violet", "#7048e8"],
  ["blue", "#4465e9"],
  ["light-blue", "#4dabf7"],
  ["yellow", "#ffc078"],
  ["orange", "#e16919"],
  ["green", "#099268"],
  ["light-green", "#40c057"],
  ["light-red", "#ff8787"],
  ["red", "#e03131"],
];

export function StylePanel({ editor }: { editor: CanvasEditor }) {
  const selectedIds = useValue(editor.selection.selectedIds);
  const tool = useValue(editor.currentToolId);
  const preferences = useValue(editor.stylePreferences);
  const styleOpacity = useValue(editor.styleOpacity);
  const scheme = useValue(editor.colorScheme);
  const records = useValue("style-panel-records", () => editor.store.allRecords(), [
    editor.store,
    editor,
  ]);
  const shapes = selectedIds
    .map(
      (id) =>
        records.find((record) => record.typeName === "shape" && record.id === id) as
          | TLShape
          | undefined,
    )
    .filter(Boolean) as TLShape[];
  const first = shapes[0];
  const arrows = shapes.filter((shape) => shape.type === "arrow");
  const styleKind = tool.startsWith("geo:") ? "geo" : tool;
  const toolDefaults = DEFAULT_TOOL_STYLES[styleKind];
  const selectedProps = first?.props as Record<string, unknown> | undefined;
  const supports = selectedProps
    ? ["color", "fill", "dash", "size", "font"].some((key) => key in selectedProps)
    : !!toolDefaults;
  const props = (selectedProps ?? { ...toolDefaults, ...preferences[styleKind] }) as Record<
    string,
    unknown
  >;
  const dark =
    scheme === "dark" ||
    (scheme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  const apply = (key: string, value: string) => {
    if (!shapes.length) {
      if (!toolDefaults) return;
      editor.stylePreferences.set({
        ...preferences,
        [styleKind]: { ...preferences[styleKind], [key]: value },
      });
      return;
    }
    editor.run(() => {
      editor.store.put(
        shapes
          .filter((shape) => !shape.isLocked && key in (shape.props as object))
          .map(
            (shape) =>
              ({ ...shape, props: { ...(shape.props as object), [key]: value } }) as TLShape,
          ),
      );
    });
  };
  // Only arrows carry a route kind: media cards also have a "kind" prop.
  const showLine = arrows.length > 0 || tool === "arrow";
  const lineKind = String(
    (arrows[0]?.props as { kind?: string } | undefined)?.kind ??
      (props.kind as string | undefined) ??
      "arc",
  );
  const applyLine = (value: string) => {
    if (arrows.length === 0) {
      if (tool !== "arrow") return;
      editor.stylePreferences.set({
        ...preferences,
        arrow: { ...preferences.arrow, kind: value },
      });
      return;
    }
    editor.run(() => {
      editor.store.put(
        arrows
          .filter((shape) => !shape.isLocked)
          .map(
            (shape) =>
              ({ ...shape, props: { ...(shape.props as object), kind: value } }) as TLShape,
          ),
      );
    });
  };
  const applyOpacity = (value: number) => {
    if (!shapes.length) {
      editor.styleOpacity.set(value);
      return;
    }
    editor.run(() => {
      editor.store.put(
        shapes
          .filter((shape) => !shape.isLocked)
          .map((shape) => ({ ...shape, opacity: value }) as TLShape),
      );
    });
  };
  const ink = dark ? "#f1f3f5" : "#1d1d1d";
  const activeBg = dark ? "#2b2b2b" : "#f1f3f5";
  const divider = dark ? "#343a40" : "#e9ecef";
  const has = (key: string) =>
    selectedProps ? key in selectedProps : !!toolDefaults && key in toolDefaults;
  if (!supports) return null;
  const square = (
    key: string,
    children: React.ReactNode,
    active: boolean,
    onClick: () => void,
    attrs: Record<string, string>,
  ) => (
    <button
      key={key}
      {...attrs}
      onClick={onClick}
      aria-label={attrs["aria-label"]}
      style={{
        width: 36,
        height: 36,
        border: "none",
        background: active ? activeBg : "transparent",
        borderRadius: 9,
        display: "grid",
        placeItems: "center",
        cursor: "pointer",
        padding: 0,
        color: ink,
      }}
    >
      {children}
    </button>
  );
  const fillIcon = (value: string) => (
    <svg
      width="18"
      height="18"
      viewBox="0 0 20 20"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
      style={{ display: "block" }}
    >
      {value === "pattern" && (
        <>
          <clipPath id="style-fill-pattern-clip">
            <rect x="3.5" y="3.5" width="13" height="13" rx="2.5" />
          </clipPath>
          <path
            d="M0 10 10 0M0 16 16 0M3 19 19 3M9 19 19 9"
            strokeWidth="1.3"
            clipPath="url(#style-fill-pattern-clip)"
          />
        </>
      )}
      <rect
        x="3.5"
        y="3.5"
        width="13"
        height="13"
        rx="2.5"
        fill={value === "solid" || value === "semi" ? "currentColor" : "none"}
        fillOpacity={value === "semi" ? 0.3 : 1}
      />
    </svg>
  );
  const lineIcon = (value: string) => (
    <svg
      width="18"
      height="18"
      viewBox="0 0 20 20"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ display: "block" }}
    >
      {value === "elbow" ? (
        <>
          <path d="M3 16V7h14" />
          <path d="M13.8 4.4 17 7l-3.2 2.6" />
        </>
      ) : (
        <>
          <path d="M3 16c.6-7.6 7-12.8 14-12" />
          <path d="M14 1.8 17 4l-2.6 3.2" />
        </>
      )}
    </svg>
  );
  const dashIcon = (value: string) => (
    <svg
      width="18"
      height="18"
      viewBox="0 0 20 20"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      style={{ display: "block" }}
    >
      {value === "draw" ? (
        <path
          d="M10.6 3.6c3.4.3 6 3 5.8 6.6-.2 3.4-3 6-6.5 5.9C6.4 16 3.7 13.3 3.8 9.9 3.9 6.4 6.8 3.5 10.4 3.8c.9.1 1.6.4 2.2.8"
          strokeWidth="2.2"
        />
      ) : (
        <circle
          cx="10"
          cy="10"
          r="6.25"
          strokeWidth={1.8}
          strokeDasharray={
            value === "dashed" ? "4.2 2.35" : value === "dotted" ? "0.01 3.27" : undefined
          }
        />
      )}
    </svg>
  );
  return (
    <div
      data-style-panel
      data-dark={dark}
      onPointerDown={(event) => event.stopPropagation()}
      onPointerUp={(event) => event.stopPropagation()}
      onContextMenu={(event) => event.stopPropagation()}
      // Keep focus in a text being edited, so styling it does not end editing.
      onMouseDown={(event) => {
        if (!(event.target as HTMLElement).closest("input")) event.preventDefault();
      }}
      style={{
        position: "absolute",
        top: 57,
        right: 8,
        zIndex: 6,
        width: 148,
        height: "auto",
        paddingBottom: 8,
        boxSizing: "border-box",
        overflow: "visible",
        background: "#ffffff",
        border: "1px solid #e5e7eb",
        borderRadius: 10,
        boxShadow: "0 8px 24px rgba(15,23,31,0.12)",
        font: "12px IBM Plex Sans, sans-serif",
      }}
    >
      <div
        style={{ display: "grid", gridTemplateColumns: "repeat(4, 36px)", padding: "1px 1px 0" }}
      >
        {COLORS.map(([name, color]) => (
          <button
            key={name}
            data-style-color={name}
            data-tooltip={labelOf(name)}
            aria-label={name}
            onClick={() => apply("color", name)}
            style={{
              width: 36,
              height: 36,
              border: "none",
              background: props.color === name ? activeBg : "transparent",
              borderRadius: 9,
              display: "grid",
              placeItems: "center",
              cursor: "pointer",
              padding: 0,
            }}
          >
            <span
              style={{
                width: 21,
                height: 21,
                borderRadius: "50%",
                background: dark && name === "black" ? "#f1f3f5" : color,
                boxShadow: "inset 0 0 0 1px rgba(0,0,0,.08)",
              }}
            />
          </button>
        ))}
      </div>
      <div
        data-tooltip="Opacity"
        style={{ height: 36, padding: "6px 12px 0", display: "flex", alignItems: "center" }}
      >
        <input
          data-style-opacity
          aria-label="Opacity"
          type="range"
          min="0"
          max="1"
          step="0.05"
          value={first?.opacity ?? styleOpacity}
          onChange={(event) => applyOpacity(Number(event.target.value))}
          style={{ width: "100%", accentColor: "#4263eb", cursor: "pointer" }}
        />
      </div>
      <div
        style={{
          borderTop: `1px solid ${divider}`,
          paddingTop: 4,
          display: "flex",
          flexDirection: "column",
          gap: 4,
        }}
      >
        {has("fill") && (
          <div
            style={{ display: "grid", gridTemplateColumns: "repeat(4, 36px)", padding: "0 1px" }}
          >
            {["none", "semi", "solid", "pattern"].map((value) =>
              square(value, fillIcon(value), props.fill === value, () => apply("fill", value), {
                "data-style": "fill",
                "data-value": value,
                "data-tooltip": FILL_LABEL[value] ?? labelOf(value),
                "aria-label": `Fill ${value}`,
              }),
            )}
          </div>
        )}
        {has("dash") && (
          <div
            style={{ display: "grid", gridTemplateColumns: "repeat(4, 36px)", padding: "0 1px" }}
          >
            {["draw", "dashed", "dotted", "solid"].map((value) =>
              square(value, dashIcon(value), props.dash === value, () => apply("dash", value), {
                "data-style": "dash",
                "data-value": value,
                "data-tooltip": DASH_LABEL[value] ?? labelOf(value),
                "aria-label": `Dash ${value}`,
              }),
            )}
          </div>
        )}
        {has("size") && (
          <div
            style={{ display: "grid", gridTemplateColumns: "repeat(4, 36px)", padding: "0 1px" }}
          >
            {["s", "m", "l", "xl"].map((value) =>
              square(
                value,
                <span
                  style={{ font: "600 13px IBM Plex Sans, sans-serif", textTransform: "uppercase" }}
                >
                  {value}
                </span>,
                props.size === value,
                () => apply("size", value),
                {
                  "data-style": "size",
                  "data-value": value,
                  "data-tooltip": SIZE_LABEL[value] ?? labelOf(value),
                  "aria-label": `Size ${value}`,
                },
              ),
            )}
          </div>
        )}
        {has("font") && (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, 36px)",
              padding: "4px 1px 0",
              borderTop: `1px solid ${divider}`,
            }}
          >
            {FONT_NAMES.map((value: FontName) =>
              square(
                value,
                <span style={{ fontFamily: FONT_FAMILY[value], fontSize: 15, lineHeight: 1 }}>
                  Aa
                </span>,
                props.font === value,
                () => apply("font", value),
                {
                  "data-style": "font",
                  "data-value": value,
                  "data-tooltip": FONT_LABEL[value],
                  "aria-label": `Font ${value}`,
                },
              ),
            )}
          </div>
        )}
        {showLine && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              padding: "4px 6px 0",
              borderTop: `1px solid ${divider}`,
            }}
          >
            <span
              style={{
                fontSize: 11,
                fontWeight: 600,
                letterSpacing: "0.04em",
                textTransform: "uppercase",
                opacity: 0.6,
              }}
            >
              Line
            </span>
            <div style={{ marginLeft: "auto", display: "flex", gap: 2 }}>
              {["arc", "elbow"].map((value) =>
                square(value, lineIcon(value), lineKind === value, () => applyLine(value), {
                  "data-style": "line",
                  "data-value": value,
                  "data-tooltip": `Line — ${labelOf(value)}`,
                  "aria-label": `Line ${value}`,
                }),
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
