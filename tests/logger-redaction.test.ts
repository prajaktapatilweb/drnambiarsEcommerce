import { Writable } from "node:stream";
import { describe, expect, it } from "vitest";
import { createRedactedLogger } from "@/lib/logger";

describe("Pino Structured Logger Redaction (DPDP / Security)", () => {
  it("redacts emails, phones, addresses, tokens, payment payloads, and product names", () => {
    const lines: string[] = [];
    const stream = new Writable({
      write(chunk, _encoding, callback) {
        lines.push(chunk.toString("utf8"));
        callback();
      },
    });

    const testLogger = createRedactedLogger({ level: "info" }, stream);

    testLogger.info(
      {
        requestId: "req-123",
        route: "/api/orders",
        durationMs: 42,
        email: "alice@example.com",
        phone: "9876543210",
        address: "123 Secret Street, Kochi",
        token: "super-secret-jwt",
        authorization: "Bearer secret",
        paymentPayload: { card: "4111-1111" },
        productName: "Ortho Myline Herbal Oil",
      },
      "Order check"
    );

    const output = lines.join("");
    expect(output).toContain("req-123");
    expect(output).toContain("/api/orders");
    expect(output).not.toContain("alice@example.com");
    expect(output).not.toContain("9876543210");
    expect(output).not.toContain("123 Secret Street");
    expect(output).not.toContain("super-secret-jwt");
    expect(output).not.toContain("Bearer secret");
    expect(output).not.toContain("4111-1111");
    expect(output).not.toContain("Ortho Myline Herbal Oil");
    expect(output).toContain("[REDACTED]");
  });
});
