import type { SerializedEditorState } from "lexical";
import React from "react";
import { isSafeHref } from "@/lib/safe-url";

// ---------------------------------------------------------------------------
// Tailwind class constants — no import from Lexical theme
// ---------------------------------------------------------------------------
const CLS = {
  container: "max-w-prose leading-relaxed",
  p: "mb-3 leading-relaxed",
  h2: "text-xl font-semibold mt-5 mb-2",
  h3: "text-lg font-semibold mt-4 mb-2",
  ul: "list-disc pl-6 mb-3",
  ol: "list-decimal pl-6 mb-3",
  li: "mb-1",
  a: "underline underline-offset-2",
} as const;

// ---------------------------------------------------------------------------
// Serialized node shapes (structural — no Lexical runtime)
// ---------------------------------------------------------------------------

interface SerializedBase {
  type: string;
  version: number;
}

interface SerializedText extends SerializedBase {
  type: "text";
  text: string;
  format: number;
}

interface SerializedParagraph extends SerializedBase {
  type: "paragraph";
  children: SerializedNode[];
}

interface SerializedHeading extends SerializedBase {
  type: "heading";
  tag: string;
  children: SerializedNode[];
}

interface SerializedList extends SerializedBase {
  type: "list";
  listType: "bullet" | "number" | "check";
  children: SerializedNode[];
}

interface SerializedListItem extends SerializedBase {
  type: "listitem";
  children: SerializedNode[];
}

interface SerializedLink extends SerializedBase {
  type: "link";
  url: string;
  children: SerializedNode[];
}

interface SerializedLineBreak extends SerializedBase {
  type: "linebreak";
}

// The nodes our editor writes. Stored content may hold others; renderNode skips
// them in its default case.
type SerializedNode =
  | SerializedText
  | SerializedParagraph
  | SerializedHeading
  | SerializedList
  | SerializedListItem
  | SerializedLink
  | SerializedLineBreak;

// ---------------------------------------------------------------------------
// Node renderers
// ---------------------------------------------------------------------------

function renderText(node: SerializedText, key: number): React.ReactNode {
  const { text, format } = node;
  // Lexical text-format bitmask: bold=1, italic=2, underline=8. The editor's
  // default keybindings allow Cmd+U (underline) even without a toolbar button,
  // so the read path must honor it or that content would silently vanish.
  const bold = (format & 1) !== 0;
  const italic = (format & 2) !== 0;
  const underline = (format & 8) !== 0;

  let content: React.ReactNode = text;
  if (underline) content = <u key={`u-${key}`}>{content}</u>;
  if (italic) content = <em key={`em-${key}`}>{content}</em>;
  if (bold) content = <strong key={`strong-${key}`}>{content}</strong>;
  return content;
}

function renderChildren(children: SerializedNode[]): React.ReactNode {
  return children.map((child, idx) => renderNode(child, idx));
}

function renderNode(node: SerializedNode, key: number): React.ReactNode {
  switch (node.type) {
    case "text":
      return renderText(node, key);

    case "linebreak":
      // Shift+Enter in the editor inserts a LineBreakNode.
      return <br key={key} />;

    case "paragraph":
      return (
        <p key={key} className={CLS.p}>
          {renderChildren(node.children)}
        </p>
      );

    case "heading": {
      const Tag = node.tag === "h2" ? "h2" : "h3";
      const cls = Tag === "h2" ? CLS.h2 : CLS.h3;
      return (
        <Tag key={key} className={cls}>
          {renderChildren(node.children)}
        </Tag>
      );
    }

    case "list": {
      const Tag = node.listType === "number" ? "ol" : "ul";
      const cls = Tag === "ol" ? CLS.ol : CLS.ul;
      return (
        <Tag key={key} className={cls}>
          {renderChildren(node.children)}
        </Tag>
      );
    }

    case "listitem": {
      return (
        <li key={key} className={CLS.li}>
          {renderChildren(node.children)}
        </li>
      );
    }

    case "link": {
      const childContent = renderChildren(node.children);
      if (!isSafeHref(node.url)) {
        // Unsafe scheme — render children with no anchor wrapper
        return <React.Fragment key={key}>{childContent}</React.Fragment>;
      }
      const isMailto =
        new URL(node.url, "https://x.invalid").protocol === "mailto:";
      if (isMailto) {
        return (
          <a key={key} href={node.url} className={CLS.a}>
            {childContent}
          </a>
        );
      }
      return (
        <a
          key={key}
          href={node.url}
          className={CLS.a}
          target="_blank"
          rel="noopener noreferrer"
        >
          {childContent}
        </a>
      );
    }

    default:
      // Unknown node type — skip
      return null;
  }
}

// ---------------------------------------------------------------------------
// Public component
// ---------------------------------------------------------------------------

/** Stored `jsonb`, so any level of the declared editor state can be missing. */
type StoredEditorState =
  | { root?: Partial<SerializedEditorState["root"]> | null }
  | null
  | undefined;

export function RichTextRenderer({
  state,
  className,
}: {
  state: StoredEditorState;
  /** Overrides the default container class (`max-w-prose leading-relaxed`).
   * Font styling on the container inherits down to every paragraph/heading. */
  className?: string;
}): React.ReactElement {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Lexical types children only as its base node
  const children = (state?.root?.children ?? []) as SerializedNode[];
  const nodes = children.map((child, idx) => renderNode(child, idx));
  return <div className={className ?? CLS.container}>{nodes}</div>;
}
