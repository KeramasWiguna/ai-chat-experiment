"use client";

import { useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";

// ─────────────────────────────────────────────────────────────────────────────
// HITL tool names (must match route.ts)
// ─────────────────────────────────────────────────────────────────────────────

const HITL_TOOLS = new Set(["present_shoe_options", "confirm_order"]);

// AI SDK v6 dynamic-tool part shape
interface DynamicToolPart {
  type: "dynamic-tool";
  toolName: string;
  toolCallId: string;
  state: "input-streaming" | "input-available" | "output-available";
  input: Record<string, unknown>;
  output?: unknown;
}

// ─────────────────────────────────────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────────────────────────────────────

interface ShoeOption {
  id: string;
  name: string;
  brand: string;
  price: number;
  sizes: number[];
  terrain: string;
  cushioning: string;
  stock: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// SHOE SELECTION CARD
// Rendered when present_shoe_options tool call is pending (state === 'call')
// ─────────────────────────────────────────────────────────────────────────────

function ShoeSelectionCard({
  shoes,
  prompt,
  onSelect,
  onReject,
}: {
  shoes: ShoeOption[];
  prompt: string;
  onSelect: (shoe: ShoeOption, size: number) => void;
  onReject: () => void;
}) {
  const [selectedShoeId, setSelectedShoeId] = useState<string | null>(null);
  const [selectedSize, setSelectedSize] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const shoe = shoes.find((s) => s.id === selectedShoeId);

  if (submitted && shoe && selectedSize) {
    return (
      <div style={styles.confirmedCard}>
        <div style={styles.confirmedBadge}>✓</div>
        <div style={styles.confirmedContent}>
          <span style={styles.confirmedBrand}>{shoe.brand}</span>
          <span style={styles.confirmedName}>{shoe.name}</span>
          <span style={styles.confirmedMeta}>
            Size {selectedSize} · ${shoe.price}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div style={styles.cardContainer}>
      <div style={styles.cardHeader}>
        <div style={styles.headerIcon}>👟</div>
        <div>
          <h3 style={styles.cardTitle}>Select Your Shoe</h3>
          <p style={styles.cardPrompt}>{prompt}</p>
        </div>
      </div>

      <div style={styles.shoeGrid}>
        {shoes.map((s) => (
          <button
            key={s.id}
            onClick={() => {
              setSelectedShoeId(s.id);
              setSelectedSize(null);
            }}
            style={{
              ...styles.shoeItem,
              ...(selectedShoeId === s.id ? styles.shoeItemSelected : {}),
            }}
          >
            <div style={styles.shoeBrand}>{s.brand}</div>
            <div style={styles.shoeName}>{s.name}</div>
            <div style={styles.shoeMeta}>
              <span style={styles.shoePrice}>${s.price}</span>
              <span style={styles.shoeTerrain}>{s.terrain}</span>
            </div>
            <div style={styles.shoeTags}>
              <span style={styles.tag}>{s.cushioning} cushion</span>
              <span
                style={{
                  ...styles.tag,
                  ...(s.stock < 10 ? styles.tagLowStock : styles.tagInStock),
                }}
              >
                {s.stock < 10 ? `Only ${s.stock} left` : `${s.stock} in stock`}
              </span>
            </div>
          </button>
        ))}
      </div>

      {shoe && (
        <div style={styles.sizeSection}>
          <p style={styles.sizeLabel}>
            Size for{" "}
            <strong>
              {shoe.brand} {shoe.name}
            </strong>
          </p>
          <div style={styles.sizeGrid}>
            {shoe.sizes.map((sz) => (
              <button
                key={sz}
                onClick={() => setSelectedSize(sz)}
                style={{
                  ...styles.sizeButton,
                  ...(selectedSize === sz ? styles.sizeButtonSelected : {}),
                }}
              >
                {sz}
              </button>
            ))}
          </div>
        </div>
      )}

      <div style={styles.actionRow}>
        <button onClick={onReject} style={styles.rejectButton}>
          None of these
        </button>
        <button
          onClick={() => {
            if (shoe && selectedSize) {
              setSubmitted(true);
              onSelect(shoe, selectedSize);
            }
          }}
          disabled={!shoe || !selectedSize}
          style={{
            ...styles.confirmButton,
            ...(!shoe || !selectedSize ? styles.confirmButtonDisabled : {}),
          }}
        >
          {shoe && selectedSize
            ? `Confirm ${shoe.brand} ${shoe.name} — Size ${selectedSize}`
            : "Pick a shoe and size"}
        </button>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// ORDER CONFIRM CARD
// Rendered when confirm_order tool call is pending (state === 'call')
// ─────────────────────────────────────────────────────────────────────────────

function OrderConfirmCard({
  shoe,
  size,
  prompt,
  onConfirm,
  onCancel,
}: {
  shoe: { id: string; name: string; brand: string; price: number };
  size: number;
  prompt?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const [decided, setDecided] = useState<"confirmed" | "cancelled" | null>(
    null
  );

  if (decided === "confirmed") {
    return (
      <div
        style={{
          ...styles.confirmedCard,
          background: "rgba(34,197,94,0.08)",
          border: "1px solid rgba(34,197,94,0.2)",
        }}
      >
        <div
          style={{
            ...styles.confirmedBadge,
            background: "rgba(34,197,94,0.2)",
            color: "#4ade80",
          }}
        >
          ✓
        </div>
        <div style={styles.confirmedContent}>
          <span style={styles.confirmedBrand}>{shoe.brand}</span>
          <span style={styles.confirmedName}>{shoe.name}</span>
          <span style={styles.confirmedMeta}>
            Size {size} · ${shoe.price} · Order confirmed
          </span>
        </div>
      </div>
    );
  }

  if (decided === "cancelled") {
    return (
      <div style={{ ...styles.confirmedCard, opacity: 0.5 }}>
        <div style={styles.confirmedContent}>
          <span style={styles.confirmedName}>Order cancelled</span>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        ...styles.cardContainer,
        borderColor: "rgba(34,197,94,0.3)",
      }}
    >
      <div style={styles.cardHeader}>
        <div
          style={{
            ...styles.headerIcon,
            background: "rgba(34,197,94,0.15)",
          }}
        >
          ✓
        </div>
        <div>
          <h3 style={styles.cardTitle}>Confirm Your Order</h3>
          <p style={styles.cardPrompt}>
            {prompt ?? "Please review your order before confirming."}
          </p>
        </div>
      </div>
      <div
        style={{
          padding: "16px",
          borderRadius: "10px",
          background: "rgba(255,255,255,0.03)",
          border: "1px solid rgba(255,255,255,0.06)",
          marginBottom: "16px",
        }}
      >
        <div style={styles.shoeBrand}>{shoe.brand}</div>
        <div style={styles.shoeName}>{shoe.name}</div>
        <div style={{ display: "flex", gap: "12px", marginTop: "8px" }}>
          <span style={styles.shoePrice}>${shoe.price}</span>
          <span
            style={{ fontSize: "14px", color: "rgba(255,255,255,0.6)" }}
          >
            Size {size}
          </span>
        </div>
      </div>
      <div style={styles.actionRow}>
        <button
          onClick={() => {
            setDecided("cancelled");
            onCancel();
          }}
          style={styles.rejectButton}
        >
          Cancel
        </button>
        <button
          onClick={() => {
            setDecided("confirmed");
            onConfirm();
          }}
          style={{
            ...styles.confirmButton,
            background: "linear-gradient(135deg, #22c55e, #16a34a)",
          }}
        >
          Place Order — ${shoe.price}
        </button>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN CHAT PAGE
// ─────────────────────────────────────────────────────────────────────────────

export default function StrideChatHybrid() {
  // Stable thread ID for this session — scopes LangGraph's MemorySaver state
  const [threadId] = useState(() => crypto.randomUUID());

  // useChat (AI SDK v6): transport replaces the `api` option.
  // sendAutomaticallyWhen auto-resumes after addToolOutput so the user doesn't
  // need to press send — this drives the HITL → LangGraph resume flow.
  const { messages, sendMessage, addToolResult, status } = useChat({
    transport: new DefaultChatTransport({
      api: "/api/chat-lg-vai",
      body: { threadId },
    }),
    sendAutomaticallyWhen: ({ messages: msgs }) => {
      const last = msgs.at(-1);
      if (!last || last.role !== "assistant") return false;
      // Auto-send when the last assistant message has a HITL tool output ready
      return last.parts.some(
        (p) =>
          p.type === "dynamic-tool" &&
          HITL_TOOLS.has((p as DynamicToolPart).toolName) &&
          (p as DynamicToolPart).state === "output-available"
      );
    },
  });

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <h1 style={styles.title}>Stride</h1>
        <p style={styles.subtitle}>AI Running Shoe Advisor · LangGraph + VAI</p>
      </div>

      <div style={styles.chatArea}>
        {messages.length === 0 && (
          <div style={styles.emptyState}>
            <div style={styles.emptyIcon}>🏃‍♂️</div>
            <p style={styles.emptyText}>
              Ask me about running shoes — I'll find the perfect pair from our
              current stock.
            </p>
            <div style={styles.suggestionRow}>
              {[
                "I need road running shoes under $150",
                "What trail shoes do you have in size 10?",
                "Best cushioned shoes for long distance",
              ].map((s) => (
                <button
                  key={s}
                  onClick={() => sendMessage({ text: s })}
                  style={styles.suggestion}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            style={{
              ...styles.messageBubble,
              ...(msg.role === "user"
                ? styles.userBubble
                : styles.assistantBubble),
            }}
          >
            {msg.role === "assistant" && (
              <div style={styles.avatarBadge}>👟</div>
            )}
            <div style={styles.messageContent}>
              {msg.parts.map((part, i) => {
                // ── Plain text ──────────────────────────────────────────────
                if (part.type === "text" && part.text.trim()) {
                  return (
                    <p key={i} style={styles.messageText}>
                      {part.text}
                    </p>
                  );
                }

                // ── Dynamic tool parts (AI SDK v6) ──────────────────────────
                if (part.type === "dynamic-tool") {
                  const dp = part as unknown as DynamicToolPart;

                  // HITL 1: Shoe selection card (input-available = waiting for user)
                  if (dp.toolName === "present_shoe_options") {
                    if (dp.state === "input-available") {
                      const inp = dp.input as {
                        shoes: ShoeOption[];
                        prompt: string;
                      };
                      return (
                        <ShoeSelectionCard
                          key={i}
                          shoes={inp.shoes}
                          prompt={inp.prompt}
                          onSelect={(shoe, size) =>
                            // v6: addToolResult uses `output` not `result`
                            (addToolResult as (args: { toolCallId: string; output: unknown }) => void)({
                              toolCallId: dp.toolCallId,
                              output: { type: "select", shoe, size },
                            })
                          }
                          onReject={() =>
                            (addToolResult as (args: { toolCallId: string; output: unknown }) => void)({
                              toolCallId: dp.toolCallId,
                              output: { type: "reject" },
                            })
                          }
                        />
                      );
                    }
                    // output-available = user responded, show compact summary
                    if (dp.state === "output-available") {
                      const r = dp.output as { type?: string; shoe?: ShoeOption; size?: number };
                      if (r?.type === "select" && r.shoe) {
                        return (
                          <div key={i} style={styles.confirmedCard}>
                            <div style={styles.confirmedBadge}>✓</div>
                            <div style={styles.confirmedContent}>
                              <span style={styles.confirmedBrand}>
                                {r.shoe.brand}
                              </span>
                              <span style={styles.confirmedName}>
                                {r.shoe.name}
                              </span>
                              <span style={styles.confirmedMeta}>
                                Size {r.size} · ${r.shoe.price}
                              </span>
                            </div>
                          </div>
                        );
                      }
                      return (
                        <div key={i} style={styles.toolBadge}>
                          👟 No shoe selected
                        </div>
                      );
                    }
                  }

                  // HITL 2: Order confirmation card
                  if (dp.toolName === "confirm_order") {
                    if (dp.state === "input-available") {
                      const inp = dp.input as {
                        shoe: { id: string; name: string; brand: string; price: number };
                        size: number;
                        prompt?: string;
                      };
                      return (
                        <OrderConfirmCard
                          key={i}
                          shoe={inp.shoe}
                          size={inp.size}
                          prompt={inp.prompt}
                          onConfirm={() =>
                            (addToolResult as (args: { toolCallId: string; output: unknown }) => void)({
                              toolCallId: dp.toolCallId,
                              output: { confirmed: true },
                            })
                          }
                          onCancel={() =>
                            (addToolResult as (args: { toolCallId: string; output: unknown }) => void)({
                              toolCallId: dp.toolCallId,
                              output: { confirmed: false },
                            })
                          }
                        />
                      );
                    }
                    // output-available = decided, handled by OrderConfirmCard's own state
                    if (dp.state === "output-available") return null;
                  }

                  // search_shoes_catalog: subtle loading / done badge
                  if (dp.toolName === "search_shoes_catalog") {
                    return (
                      <div key={i} style={styles.toolBadge}>
                        {dp.state === "output-available"
                          ? "🔍 Catalog searched"
                          : "🔍 Searching catalog…"}
                      </div>
                    );
                  }

                  // place_order: order placed badge
                  if (dp.toolName === "place_order") {
                    if (dp.state === "output-available") {
                      const r = dp.output as { success?: boolean; order_id?: string };
                      if (r?.success) {
                        return (
                          <div
                            key={i}
                            style={{ ...styles.toolBadge, color: "#4ade80" }}
                          >
                            ✓ Order #{r.order_id}
                          </div>
                        );
                      }
                    }
                  }

                  // Catch-all: loading badge for other tools
                  if (dp.state === "input-streaming" || dp.state === "input-available") {
                    return (
                      <div key={i} style={styles.toolBadge}>
                        ⚙ {dp.toolName}…
                      </div>
                    );
                  }
                }

                return null;
              })}
            </div>
          </div>
        ))}

        {status === "streaming" && (
          <div style={styles.typingIndicator}>
            <span style={styles.dot} />
            <span style={{ ...styles.dot, animationDelay: "0.15s" }} />
            <span style={{ ...styles.dot, animationDelay: "0.3s" }} />
          </div>
        )}
      </div>

      <div style={styles.inputArea}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.target as HTMLFormElement;
            const input = form.elements.namedItem("msg") as HTMLInputElement;
            if (input.value.trim()) {
              sendMessage({ text: input.value });
              input.value = "";
            }
          }}
          style={styles.inputForm}
        >
          <input
            name="msg"
            placeholder="Ask about running shoes..."
            style={styles.input}
            disabled={status === "streaming"}
            autoComplete="off"
          />
          <button
            type="submit"
            disabled={status === "streaming"}
            style={styles.sendButton}
          >
            ↑
          </button>
        </form>
      </div>

      {/* Keyframe animations */}
      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 0.3; transform: scale(0.8); }
          50% { opacity: 1; transform: scale(1); }
        }
      `}</style>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// STYLES
// ─────────────────────────────────────────────────────────────────────────────

const styles: Record<string, React.CSSProperties> = {
  container: {
    display: "flex",
    flexDirection: "column",
    height: "100vh",
    background: "var(--bg-primary, #0a0a0c)",
    color: "var(--text-primary, #e8e6e3)",
    fontFamily: "'DM Sans', 'Helvetica Neue', sans-serif",
  },
  header: {
    padding: "16px 24px",
    borderBottom: "1px solid rgba(255,255,255,0.06)",
    background: "rgba(255,255,255,0.02)",
  },
  title: {
    margin: 0,
    fontSize: "20px",
    fontWeight: 700,
    letterSpacing: "-0.03em",
    background: "linear-gradient(135deg, #818cf8, #6366f1)",
    WebkitBackgroundClip: "text",
    WebkitTextFillColor: "transparent",
  },
  subtitle: {
    margin: "2px 0 0",
    fontSize: "12px",
    color: "rgba(255,255,255,0.4)",
    letterSpacing: "0.05em",
    textTransform: "uppercase" as const,
  },
  chatArea: {
    flex: 1,
    overflowY: "auto" as const,
    padding: "24px",
    display: "flex",
    flexDirection: "column",
    gap: "16px",
  },
  emptyState: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "12px",
    textAlign: "center" as const,
  },
  emptyIcon: { fontSize: "48px" },
  emptyText: {
    color: "rgba(255,255,255,0.5)",
    fontSize: "15px",
    maxWidth: "360px",
    lineHeight: 1.5,
  },
  suggestionRow: {
    display: "flex",
    flexWrap: "wrap" as const,
    gap: "8px",
    justifyContent: "center",
    marginTop: "8px",
  },
  suggestion: {
    padding: "8px 14px",
    borderRadius: "20px",
    border: "1px solid rgba(129,140,248,0.25)",
    background: "rgba(99,102,241,0.08)",
    color: "#818cf8",
    fontSize: "13px",
    cursor: "pointer",
  },
  messageBubble: {
    display: "flex",
    gap: "10px",
    maxWidth: "85%",
    alignItems: "flex-start",
  },
  userBubble: {
    alignSelf: "flex-end",
    flexDirection: "row-reverse" as const,
  },
  assistantBubble: { alignSelf: "flex-start" },
  avatarBadge: {
    width: "28px",
    height: "28px",
    borderRadius: "8px",
    background: "rgba(99,102,241,0.15)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "14px",
    flexShrink: 0,
    marginTop: "2px",
  },
  messageContent: { display: "flex", flexDirection: "column", gap: "8px" },
  messageText: {
    margin: 0,
    padding: "10px 14px",
    borderRadius: "14px",
    fontSize: "14px",
    lineHeight: 1.55,
    background: "rgba(255,255,255,0.06)",
  },
  toolBadge: {
    fontSize: "12px",
    color: "rgba(255,255,255,0.4)",
    padding: "4px 0",
  },
  cardContainer: {
    background: "rgba(255,255,255,0.04)",
    border: "1px solid rgba(99,102,241,0.2)",
    borderRadius: "16px",
    padding: "20px",
    maxWidth: "520px",
  },
  cardHeader: {
    display: "flex",
    gap: "12px",
    alignItems: "center",
    marginBottom: "16px",
  },
  headerIcon: {
    fontSize: "24px",
    width: "40px",
    height: "40px",
    borderRadius: "10px",
    background: "rgba(99,102,241,0.15)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitle: {
    margin: 0,
    fontSize: "16px",
    fontWeight: 600,
    color: "#f5f5f5",
  },
  cardPrompt: {
    margin: "2px 0 0",
    fontSize: "13px",
    color: "rgba(255,255,255,0.5)",
  },
  shoeGrid: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "8px",
    marginBottom: "16px",
  },
  shoeItem: {
    padding: "12px",
    borderRadius: "10px",
    border: "1px solid rgba(255,255,255,0.08)",
    background: "rgba(255,255,255,0.03)",
    cursor: "pointer",
    textAlign: "left" as const,
    color: "inherit",
    display: "flex",
    flexDirection: "column",
    gap: "4px",
  },
  shoeItemSelected: {
    border: "1px solid rgba(99,102,241,0.5)",
    background: "rgba(99,102,241,0.08)",
    boxShadow: "0 0 0 1px rgba(99,102,241,0.2)",
  },
  shoeBrand: {
    fontSize: "11px",
    fontWeight: 600,
    textTransform: "uppercase" as const,
    letterSpacing: "0.06em",
    color: "rgba(255,255,255,0.45)",
  },
  shoeName: { fontSize: "14px", fontWeight: 600, color: "#f5f5f5" },
  shoeMeta: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: "4px",
  },
  shoePrice: { fontSize: "15px", fontWeight: 700, color: "#818cf8" },
  shoeTerrain: {
    fontSize: "11px",
    padding: "2px 8px",
    borderRadius: "6px",
    background: "rgba(255,255,255,0.06)",
    color: "rgba(255,255,255,0.5)",
  },
  shoeTags: {
    display: "flex",
    gap: "4px",
    flexWrap: "wrap" as const,
    marginTop: "6px",
  },
  tag: {
    fontSize: "10px",
    padding: "2px 6px",
    borderRadius: "4px",
    background: "rgba(255,255,255,0.06)",
    color: "rgba(255,255,255,0.45)",
  },
  tagLowStock: { background: "rgba(239,68,68,0.12)", color: "#f87171" },
  tagInStock: { background: "rgba(34,197,94,0.1)", color: "#4ade80" },
  sizeSection: {
    padding: "14px",
    borderRadius: "10px",
    background: "rgba(255,255,255,0.03)",
    border: "1px solid rgba(255,255,255,0.06)",
    marginBottom: "16px",
  },
  sizeLabel: {
    margin: "0 0 10px",
    fontSize: "13px",
    color: "rgba(255,255,255,0.6)",
  },
  sizeGrid: { display: "flex", gap: "6px", flexWrap: "wrap" as const },
  sizeButton: {
    width: "44px",
    height: "36px",
    borderRadius: "8px",
    border: "1px solid rgba(255,255,255,0.1)",
    background: "transparent",
    color: "rgba(255,255,255,0.7)",
    fontSize: "13px",
    fontWeight: 500,
    cursor: "pointer",
  },
  sizeButtonSelected: {
    border: "1px solid #818cf8",
    background: "rgba(99,102,241,0.15)",
    color: "#818cf8",
    fontWeight: 700,
  },
  actionRow: {
    display: "flex",
    gap: "8px",
    justifyContent: "flex-end",
  },
  rejectButton: {
    padding: "8px 16px",
    borderRadius: "8px",
    border: "1px solid rgba(255,255,255,0.1)",
    background: "transparent",
    color: "rgba(255,255,255,0.5)",
    fontSize: "13px",
    cursor: "pointer",
  },
  confirmButton: {
    padding: "8px 18px",
    borderRadius: "8px",
    border: "none",
    background: "linear-gradient(135deg, #6366f1, #4f46e5)",
    color: "#fff",
    fontSize: "13px",
    fontWeight: 600,
    cursor: "pointer",
  },
  confirmButtonDisabled: { opacity: 0.35, cursor: "not-allowed" },
  confirmedCard: {
    display: "flex",
    gap: "10px",
    alignItems: "center",
    padding: "12px 16px",
    borderRadius: "12px",
    background: "rgba(99,102,241,0.08)",
    border: "1px solid rgba(99,102,241,0.2)",
  },
  confirmedBadge: {
    width: "28px",
    height: "28px",
    borderRadius: "50%",
    background: "rgba(99,102,241,0.2)",
    color: "#818cf8",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "13px",
    fontWeight: 700,
    flexShrink: 0,
  },
  confirmedContent: {
    display: "flex",
    flexDirection: "column",
    gap: "1px",
  },
  confirmedBrand: {
    fontSize: "10px",
    fontWeight: 600,
    textTransform: "uppercase" as const,
    letterSpacing: "0.06em",
    color: "rgba(255,255,255,0.4)",
  },
  confirmedName: { fontSize: "14px", fontWeight: 600, color: "#f5f5f5" },
  confirmedMeta: { fontSize: "12px", color: "rgba(255,255,255,0.45)" },
  typingIndicator: {
    display: "flex",
    gap: "4px",
    padding: "12px 16px",
    alignSelf: "flex-start",
  },
  dot: {
    width: "6px",
    height: "6px",
    borderRadius: "50%",
    background: "rgba(99,102,241,0.5)",
    animation: "pulse 1s ease-in-out infinite",
  },
  inputArea: {
    padding: "16px 24px",
    borderTop: "1px solid rgba(255,255,255,0.06)",
    background: "rgba(255,255,255,0.02)",
  },
  inputForm: { display: "flex", gap: "8px" },
  input: {
    flex: 1,
    padding: "12px 16px",
    borderRadius: "12px",
    border: "1px solid rgba(255,255,255,0.1)",
    background: "rgba(255,255,255,0.04)",
    color: "#e8e6e3",
    fontSize: "14px",
    outline: "none",
  },
  sendButton: {
    width: "44px",
    height: "44px",
    borderRadius: "12px",
    border: "none",
    background: "linear-gradient(135deg, #6366f1, #4f46e5)",
    color: "#fff",
    fontSize: "18px",
    fontWeight: 700,
    cursor: "pointer",
  },
};
