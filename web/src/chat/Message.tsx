import { memo, useMemo, useState } from "react";
import { CheckIcon, ChevronDownIcon, CloseIcon, DashIcon } from "../icons.tsx";
import { Md } from "./Markdown.tsx";
import { useChat, type WireMessage } from "./store.ts";

const toolLabel = (name: string) => name.replace(/^mcp__duet_canvas_/, "").replaceAll("_", " ");

// Tool result messages are hidden rows in the log; cache the flattened text by message identity so the
// per-row store selector returns a stable string and does not re-render between token updates.
const resultCache = new WeakMap<WireMessage, string>();
function toolResultText(message: WireMessage): string {
  const cached = resultCache.get(message);
  if (cached !== undefined) return cached;
  const text = message.blocks
    .flatMap((block) => {
      if (block.type === "text") return block.text ? [block.text] : [];
      if (block.type === "image") return ["[image]"];
      return [];
    })
    .join("\n\n");
  resultCache.set(message, text);
  return text;
}

function useToolResult(id: string): string {
  return useChat((state) => {
    for (let index = state.items.length - 1; index >= 0; index--) {
      const message = state.items[index]!.message;
      if (message.role === "tool" && message.toolCallId === id) return toolResultText(message);
    }
    return "";
  });
}

function prettyValue(text: string): string {
  const trimmed = text.trim();
  if (!trimmed || (!trimmed.startsWith("{") && !trimmed.startsWith("["))) return text;
  try {
    return JSON.stringify(JSON.parse(trimmed), null, 2);
  } catch {
    return text;
  }
}

function ToolCall({
  id,
  name,
  args,
  state,
}: {
  id: string;
  name: string;
  args: string;
  state: string;
}) {
  const [open, setOpen] = useState(false);
  const result = useToolResult(id);
  // Tool results can be long JSON; format only when the value changes, not on every message token.
  const formattedArgs = useMemo(() => prettyValue(args), [args]);
  const formattedResult = useMemo(() => prettyValue(result), [result]);
  return (
    <div className="chat-tool" data-state={state} data-open={open ? "true" : undefined}>
      <button
        type="button"
        className="chat-tool-row"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="chat-tool-mark" role="img" aria-label={state}>
          {state === "done" && <CheckIcon />}
          {state === "error" && <CloseIcon size={12} />}
          {state === "stopped" && <DashIcon />}
        </span>
        <span className="chat-tool-name">{toolLabel(name)}</span>
        {state === "running" && <span className="chat-muted">working…</span>}
        <span className="chat-tool-chevron" aria-hidden="true">
          <ChevronDownIcon />
        </span>
      </button>
      {open && (
        <div className="chat-tool-detail">
          <div className="chat-tool-section">
            <span className="chat-tool-label">Arguments</span>
            <pre>{formattedArgs}</pre>
          </div>
          <div className="chat-tool-section">
            <span className="chat-tool-label">{state === "error" ? "Error" : "Result"}</span>
            {result ? (
              <pre>{formattedResult}</pre>
            ) : (
              <p className="chat-muted">
                {state === "running" ? "Waiting for this call to finish…" : "No result returned."}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// `tools` is one "id:state" line per tool call of this message. Passing it as a string (not a Map) keeps the
// props comparable, so memo skips every message except the one that is streaming.
export const Message = memo(function Message({
  message,
  tools,
}: {
  message: WireMessage;
  tools: string;
}) {
  if (message.role === "summary") {
    return (
      <details className="chat-summary">
        <summary>Earlier messages were summarized</summary>
        {message.blocks.map((b, i) => b.type === "text" && <Md key={i} text={b.text} />)}
      </details>
    );
  }
  if (message.role === "user") {
    return (
      <div className="chat-user">
        {message.blocks.map((b, i) => {
          if (b.type === "text") return b.text && <p key={i}>{b.text}</p>;
          if (b.type !== "image") return null;
          return b.src ? (
            <a
              key={i}
              href={b.src}
              target="_blank"
              rel="noreferrer noopener"
              className="chat-thumb"
            >
              <img src={b.src} alt="Attached" loading="lazy" />
            </a>
          ) : (
            <span key={i} className="chat-muted">
              Image
            </span>
          );
        })}
      </div>
    );
  }
  const state = new Map(
    tools
      .split("\n")
      .filter(Boolean)
      .map((s) => {
        const i = s.lastIndexOf(":"); // tool call ids may contain other punctuation, the state never does
        return [s.slice(0, i), s.slice(i + 1)] as const;
      }),
  );
  return (
    <div className="chat-assistant">
      {message.blocks.map((b, i) => {
        if (b.type === "text") return b.text && <Md key={i} text={b.text} />;
        if (b.type === "thinking") {
          // Claude Code, Codex and opencode often send thinking without readable text; an empty block is just noise.
          if (!b.text.trim()) return null;
          return (
            <details key={i} className="chat-thinking">
              <summary>Thinking</summary>
              <p>{b.text}</p>
            </details>
          );
        }
        if (b.type !== "tool") return null;
        return (
          <ToolCall
            key={i}
            id={b.id}
            name={b.name}
            args={b.args}
            state={state.get(b.id) ?? "stopped"}
          />
        );
      })}
      {message.error && <p className="chat-error">{message.error}</p>}
    </div>
  );
});
