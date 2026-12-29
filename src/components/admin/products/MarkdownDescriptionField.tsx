"use client";

import { useRef, useState } from "react";
import { SafeMarkdownPreview } from "@/components/admin/products/SafeMarkdownPreview";

const MAX_DESCRIPTION_CHARS = 4000;

interface MarkdownDescriptionFieldProps {
  value: string;
  onChange: (nextValue: string) => void;
}

export function MarkdownDescriptionField({
  value,
  onChange,
}: MarkdownDescriptionFieldProps) {
  const [tab, setTab] = useState<"write" | "preview">("write");
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const charCount = value.length;
  const wordCount = value.trim() ? value.trim().split(/\s+/).length : 0;

  function applyWrap(prefix: string, suffix: string, fallbackText: string) {
    const el = textareaRef.current;
    if (!el) return;

    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = value.slice(start, end) || fallbackText;
    const next = `${value.slice(0, start)}${prefix}${selected}${suffix}${value.slice(end)}`;
    if (next.length > MAX_DESCRIPTION_CHARS) return;

    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      const cursorStart = start + prefix.length;
      const cursorEnd = cursorStart + selected.length;
      el.setSelectionRange(cursorStart, cursorEnd);
    });
  }

  function applyLinePrefix(prefix: string, fallbackText: string) {
    const el = textareaRef.current;
    if (!el) return;

    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = value.slice(start, end) || fallbackText;
    const prefixed = selected
      .split("\n")
      .map((line, idx) =>
        prefix === "1. " ? `${idx + 1}. ${line}` : `${prefix}${line}`
      )
      .join("\n");

    const needsLeadingNewline = start > 0 && value[start - 1] !== "\n";
    const insert = `${needsLeadingNewline ? "\n" : ""}${prefixed}`;
    const next = `${value.slice(0, start)}${insert}${value.slice(end)}`;
    if (next.length > MAX_DESCRIPTION_CHARS) return;

    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + insert.length, start + insert.length);
    });
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label
          htmlFor="product-description"
          className="text-sm font-medium text-stone-800"
        >
          Description <span className="text-red-600">*</span>
        </label>
        <span className="text-xs text-stone-400">Supports basic Markdown</span>
      </div>

      <div className="overflow-hidden rounded-xl border border-stone-200 bg-white transition-colors focus-within:border-emerald-700 focus-within:ring-1 focus-within:ring-emerald-700/20">
        {/* Toolbar + Write/Preview Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 bg-stone-50/80 px-2.5 py-1.5">
          <div className="flex flex-wrap items-center gap-1">
            {tab === "write" ? (
              <>
                <button
                  type="button"
                  title="Bold"
                  onClick={() => applyWrap("**", "**", "bold text")}
                  className="rounded px-2 py-1 text-xs font-bold text-stone-700 hover:bg-stone-200/70"
                >
                  B
                </button>
                <button
                  type="button"
                  title="Italic"
                  onClick={() => applyWrap("*", "*", "italic text")}
                  className="rounded px-2 py-1 text-xs italic text-stone-700 hover:bg-stone-200/70"
                >
                  I
                </button>
                <span className="mx-1 h-4 w-px bg-stone-200" aria-hidden="true" />
                <button
                  type="button"
                  title="Heading"
                  onClick={() => applyLinePrefix("### ", "Section heading")}
                  className="rounded px-2 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-200/70"
                >
                  H3
                </button>
                <button
                  type="button"
                  title="Bullet list"
                  onClick={() => applyLinePrefix("- ", "Key benefit")}
                  className="rounded px-2 py-1 text-xs text-stone-700 hover:bg-stone-200/70"
                >
                  • List
                </button>
                <button
                  type="button"
                  title="Numbered list"
                  onClick={() => applyLinePrefix("1. ", "Step")}
                  className="rounded px-2 py-1 text-xs text-stone-700 hover:bg-stone-200/70"
                >
                  1. List
                </button>
              </>
            ) : (
              <span className="px-1.5 py-1 text-xs font-medium text-stone-500">
                Safe Markdown Preview
              </span>
            )}
          </div>

          <div
            role="tablist"
            aria-label="Description editor mode"
            className="flex rounded-lg border border-stone-200 bg-white p-0.5 text-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === "write"}
              onClick={() => setTab("write")}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                tab === "write"
                  ? "bg-emerald-800 text-white"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              Write
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "preview"}
              onClick={() => setTab("preview")}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                tab === "preview"
                  ? "bg-emerald-800 text-white"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              Preview
            </button>
          </div>
        </div>

        {/* Body */}
        {tab === "write" ? (
          <textarea
            ref={textareaRef}
            id="product-description"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            maxLength={MAX_DESCRIPTION_CHARS}
            rows={8}
            placeholder="Start writing a clear, compliant product description..."
            className="w-full resize-y border-0 bg-white px-3.5 py-3 text-sm leading-relaxed text-stone-800 placeholder:text-stone-400 focus:outline-none"
          />
        ) : (
          <div className="min-h-[196px] max-h-[420px] overflow-y-auto px-4 py-3">
            <SafeMarkdownPreview content={value} />
          </div>
        )}

        {/* Footer matching Crema's CHARS / WORDS bar */}
        <div className="flex items-center justify-between border-t border-stone-100 bg-stone-50/60 px-3 py-1.5 text-[11px] font-medium uppercase tracking-wide text-stone-500">
          <span>Avoid restricted health claims (Drugs &amp; Magic Remedies Act)</span>
          <div className="flex items-center gap-3 tabular-nums">
            <span>
              CHARS: {charCount} / {MAX_DESCRIPTION_CHARS}
            </span>
            <span>WORDS: {wordCount}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
