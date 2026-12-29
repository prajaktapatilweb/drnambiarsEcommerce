import { Fragment, type ReactNode } from "react";

export type InlineToken =
  | { type: "text"; value: string }
  | { type: "bold"; value: string }
  | { type: "italic"; value: string };

export type MarkdownBlock =
  | { type: "heading"; level: 1 | 2 | 3; text: string }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[] }
  | { type: "paragraph"; text: string };

/**
 * Pure, safe inline tokenizer for **bold** and *italic*.
 * HTML tags and scripts remain plain text tokens and are escaped by React.
 */
export function parseInlineMarkdown(input: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  const pattern = /(\*\*[^*\n]+?\*\*|\*[^*\n]+?\*)/g;
  let lastIndex = 0;

  for (const match of input.matchAll(pattern)) {
    const start = match.index ?? 0;
    const raw = match[0];

    if (start > lastIndex) {
      tokens.push({ type: "text", value: input.slice(lastIndex, start) });
    }

    if (raw.startsWith("**") && raw.endsWith("**") && raw.length > 4) {
      tokens.push({ type: "bold", value: raw.slice(2, -2) });
    } else if (raw.startsWith("*") && raw.endsWith("*") && raw.length > 2) {
      tokens.push({ type: "italic", value: raw.slice(1, -1) });
    } else {
      tokens.push({ type: "text", value: raw });
    }

    lastIndex = start + raw.length;
  }

  if (lastIndex < input.length) {
    tokens.push({ type: "text", value: input.slice(lastIndex) });
  }

  return tokens;
}

/**
 * Pure block parser supporting #, ##, ### headings, bullet lists,
 * numbered lists, and paragraphs.
 */
export function parseMarkdownBlocks(markdown: string): MarkdownBlock[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: MarkdownBlock[] = [];

  let paragraphLines: string[] = [];
  let ulItems: string[] = [];
  let olItems: string[] = [];

  const flushParagraph = () => {
    if (paragraphLines.length > 0) {
      blocks.push({ type: "paragraph", text: paragraphLines.join("\n") });
      paragraphLines = [];
    }
  };
  const flushUl = () => {
    if (ulItems.length > 0) {
      blocks.push({ type: "ul", items: ulItems });
      ulItems = [];
    }
  };
  const flushOl = () => {
    if (olItems.length > 0) {
      blocks.push({ type: "ol", items: olItems });
      olItems = [];
    }
  };
  const flushAll = () => {
    flushParagraph();
    flushUl();
    flushOl();
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushAll();
      continue;
    }

    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      flushAll();
      const level = (headingMatch[1]?.length ?? 3) as 1 | 2 | 3;
      blocks.push({ type: "heading", level, text: headingMatch[2] ?? "" });
      continue;
    }

    const ulMatch = /^[-*]\s+(.+)$/.exec(trimmed);
    if (ulMatch) {
      flushParagraph();
      flushOl();
      ulItems.push(ulMatch[1] ?? "");
      continue;
    }

    const olMatch = /^\d+\.\s+(.+)$/.exec(trimmed);
    if (olMatch) {
      flushParagraph();
      flushUl();
      olItems.push(olMatch[1] ?? "");
      continue;
    }

    flushUl();
    flushOl();
    paragraphLines.push(trimmed);
  }

  flushAll();
  return blocks;
}

function renderInline(text: string): ReactNode[] {
  return parseInlineMarkdown(text).map((token, idx) => {
    if (token.type === "bold") {
      return (
        <strong key={idx} className="font-semibold text-stone-900">
          {token.value}
        </strong>
      );
    }
    if (token.type === "italic") {
      return (
        <em key={idx} className="italic">
          {token.value}
        </em>
      );
    }
    return <Fragment key={idx}>{token.value}</Fragment>;
  });
}

function renderMultiline(text: string): ReactNode[] {
  const lines = text.split("\n");
  return lines.map((line, idx) => (
    <Fragment key={idx}>
      {idx > 0 && <br />}
      {renderInline(line)}
    </Fragment>
  ));
}

interface SafeMarkdownPreviewProps {
  content: string;
}

export function SafeMarkdownPreview({ content }: SafeMarkdownPreviewProps) {
  const blocks = parseMarkdownBlocks(content);

  if (blocks.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-stone-400">
        Nothing to preview yet. Switch to Write to add a product description.
      </p>
    );
  }

  return (
    <div className="space-y-3 text-sm leading-relaxed text-stone-700">
      {blocks.map((block, index) => {
        if (block.type === "heading") {
          if (block.level === 1) {
            return (
              <h1 key={index} className="text-lg font-semibold text-stone-900">
                {renderInline(block.text)}
              </h1>
            );
          }
          if (block.level === 2) {
            return (
              <h2 key={index} className="text-base font-semibold text-stone-900">
                {renderInline(block.text)}
              </h2>
            );
          }
          return (
            <h3 key={index} className="text-sm font-semibold text-stone-900">
              {renderInline(block.text)}
            </h3>
          );
        }

        if (block.type === "ul") {
          return (
            <ul key={index} className="list-disc space-y-1 pl-5">
              {block.items.map((item, i) => (
                <li key={i}>{renderInline(item)}</li>
              ))}
            </ul>
          );
        }

        if (block.type === "ol") {
          return (
            <ol key={index} className="list-decimal space-y-1 pl-5">
              {block.items.map((item, i) => (
                <li key={i}>{renderInline(item)}</li>
              ))}
            </ol>
          );
        }

        return <p key={index}>{renderMultiline(block.text)}</p>;
      })}
    </div>
  );
}
