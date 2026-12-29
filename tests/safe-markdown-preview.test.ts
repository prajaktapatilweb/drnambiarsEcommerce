import { describe, expect, it } from "vitest";
import {
  parseInlineMarkdown,
  parseMarkdownBlocks,
} from "@/components/admin/products/SafeMarkdownPreview";

describe("SafeMarkdownPreview parsers", () => {
  it("parses headings, paragraphs, bullet lists, and numbered lists", () => {
    const input = [
      "# Main Heading",
      "### Benefits",
      "Herbal oil for daily massage.",
      "",
      "- Cold pressed",
      "- Traditional formula",
      "",
      "1. Warm gently",
      "2. Apply externally",
    ].join("\n");

    const blocks = parseMarkdownBlocks(input);
    expect(blocks).toEqual([
      { type: "heading", level: 1, text: "Main Heading" },
      { type: "heading", level: 3, text: "Benefits" },
      { type: "paragraph", text: "Herbal oil for daily massage." },
      { type: "ul", items: ["Cold pressed", "Traditional formula"] },
      { type: "ol", items: ["Warm gently", "Apply externally"] },
    ]);
  });

  it("parses inline bold and italic tokens", () => {
    const tokens = parseInlineMarkdown("Use **twice daily** for *best* results.");
    expect(tokens).toEqual([
      { type: "text", value: "Use " },
      { type: "bold", value: "twice daily" },
      { type: "text", value: " for " },
      { type: "italic", value: "best" },
      { type: "text", value: " results." },
    ]);
  });

  it("treats raw HTML/script tags strictly as plain escaped text", () => {
    const payload = '<script>alert("xss")</script> **safe**';
    const tokens = parseInlineMarkdown(payload);
    expect(tokens).toEqual([
      { type: "text", value: '<script>alert("xss")</script> ' },
      { type: "bold", value: "safe" },
    ]);
  });
});
