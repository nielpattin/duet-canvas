import type { CSSProperties, ReactNode } from "react";

type RichNode = {
  type?: string;
  text?: string;
  content?: RichNode[];
  marks?: Array<{ type?: string; attrs?: Record<string, unknown> }>;
  attrs?: Record<string, unknown>;
};

// Read-only ProseMirror renderer. The stored richText is the same document the
// editor will hand to TipTap, so marks and blocks stay in one source of truth.
export function RichText({ value }: { value: unknown }) {
  const doc = value as RichNode | undefined;
  if (!doc || doc.type !== "doc" || !Array.isArray(doc.content)) return null;
  return (
    <>
      {doc.content.map((node, index) => (
        <Block key={index} node={node} />
      ))}
    </>
  );
}

function Block({ node }: { node: RichNode }) {
  const children = () => node.content?.map((child, index) => <Inline key={index} node={child} />);
  switch (node.type) {
    case "paragraph":
      return (
        <p style={{ margin: 0, textAlign: node.attrs?.textAlign as CSSProperties["textAlign"] }}>
          {node.content?.length ? children() : <br />}
        </p>
      );
    case "heading": {
      const level = Math.min(6, Math.max(1, Number(node.attrs?.level ?? 1)));
      const style: CSSProperties = {
        margin: 0,
        fontWeight: 700,
        fontSize: "1.25em",
        lineHeight: 1.25,
        textAlign: node.attrs?.textAlign as CSSProperties["textAlign"],
      };
      if (level === 1) return <h1 style={style}>{children()}</h1>;
      if (level === 2) return <h2 style={style}>{children()}</h2>;
      if (level === 3) return <h3 style={style}>{children()}</h3>;
      return <h4 style={style}>{children()}</h4>;
    }
    case "blockquote":
      return (
        <blockquote style={{ margin: 0, paddingLeft: 12, borderLeft: "2px solid #ced4da" }}>
          {children()}
        </blockquote>
      );
    case "bulletList":
      return <ul style={{ margin: 0, paddingLeft: 24 }}>{children()}</ul>;
    case "orderedList":
      return <ol style={{ margin: 0, paddingLeft: 24 }}>{children()}</ol>;
    case "listItem":
      return <li>{children()}</li>;
    case "codeBlock":
      return (
        <pre
          style={{ margin: 0, fontFamily: "monospace", fontSize: "0.9em", whiteSpace: "pre-wrap" }}
        >
          {children()}
        </pre>
      );
    case "horizontalRule":
      return <hr style={{ border: 0, borderTop: "1px solid #dee2e6", margin: "4px 0" }} />;
    case "hardBreak":
      return <br />;
    default:
      return <>{children()}</>;
  }
}

function Inline({ node }: { node: RichNode }) {
  if (node.type === "hardBreak") return <br />;
  if (node.type === "text") return <>{applyMarks(node.text ?? "", node.marks ?? [])}</>;
  if (node.type === "image") return null;
  return (
    <>
      {node.content?.map((child, index) => (
        <Inline key={index} node={child} />
      ))}
    </>
  );
}

function applyMarks(text: string, marks: NonNullable<RichNode["marks"]>): ReactNode {
  let result: ReactNode = text;
  for (const mark of marks) {
    const attrs = mark.attrs ?? {};
    switch (mark.type) {
      case "bold":
        result = <strong>{result}</strong>;
        break;
      case "italic":
        result = <em>{result}</em>;
        break;
      case "underline":
        result = <u>{result}</u>;
        break;
      case "strike":
        result = <s>{result}</s>;
        break;
      case "code":
        result = (
          <code
            style={{
              fontFamily: "monospace",
              background: "#f1f3f5",
              padding: "1px 4px",
              borderRadius: 3,
            }}
          >
            {result}
          </code>
        );
        break;
      case "highlight":
        result = <mark style={{ background: "#fff3bf", color: "inherit" }}>{result}</mark>;
        break;
      case "link":
        result = (
          <a
            href={String(attrs.href ?? "")}
            target="_blank"
            rel="noreferrer"
            style={{ color: "inherit", textDecoration: "underline" }}
          >
            {result}
          </a>
        );
        break;
      default:
        break;
    }
  }
  return result;
}
