"use client";

import { useState, useRef, useEffect } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";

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
  description?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// SHOE SELECTION CARD
// ─────────────────────────────────────────────────────────────────────────────

function ShoeSelectionCard({
  shoes,
  prompt,
  onSelect,
  onReject,
  disabled,
}: {
  shoes: ShoeOption[];
  prompt: string;
  onSelect: (shoe: ShoeOption, size: number) => void;
  onReject: () => void;
  disabled?: boolean;
}) {
  const [selectedShoe, setSelectedShoe] = useState<string | null>(null);
  const [selectedSize, setSelectedSize] = useState<number | null>(null);
  const [confirmed, setConfirmed] = useState(false);

  const shoe = shoes.find((s) => s.id === selectedShoe);

  if (confirmed && shoe && selectedSize) {
    return (
      <div style={styles.confirmedCard}>
        <div style={styles.confirmedBadge}>&#10003; Selected</div>
        <div style={styles.confirmedContent}>
          <span style={styles.confirmedBrand}>{shoe.brand}</span>
          <span style={styles.confirmedName}>{shoe.name}</span>
          <span style={styles.confirmedMeta}>
            Size {selectedSize} &middot; ${shoe.price}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div style={styles.cardContainer}>
      <div style={styles.cardHeader}>
        <div style={styles.headerIcon}>&#128095;</div>
        <div>
          <h3 style={styles.cardTitle}>Select Your Shoe</h3>
          <p style={styles.cardPrompt}>{prompt}</p>
        </div>
      </div>

      <div style={styles.shoeGrid}>
        {shoes.map((s) => (
          <button
            key={s.id}
            disabled={disabled}
            onClick={() => {
              setSelectedShoe(s.id);
              setSelectedSize(null);
            }}
            style={{
              ...styles.shoeItem,
              ...(selectedShoe === s.id ? styles.shoeItemSelected : {}),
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
            {s.description && (
              <div style={styles.shoeDescription}>{s.description}</div>
            )}
          </button>
        ))}
      </div>

      {shoe && (
        <div style={styles.sizeSection}>
          <p style={styles.sizeLabel}>
            Select size for{" "}
            <strong>
              {shoe.brand} {shoe.name}
            </strong>
          </p>
          <div style={styles.sizeGrid}>
            {shoe.sizes.map((sz) => (
              <button
                key={sz}
                disabled={disabled}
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
        <button onClick={onReject} disabled={disabled} style={styles.rejectButton}>
          None of these
        </button>
        <button
          onClick={() => {
            if (shoe && selectedSize) {
              setConfirmed(true);
              onSelect(shoe, selectedSize);
            }
          }}
          disabled={disabled || !shoe || !selectedSize}
          style={{
            ...styles.confirmButton,
            ...(!shoe || !selectedSize ? styles.confirmButtonDisabled : {}),
          }}
        >
          {shoe && selectedSize
            ? `Confirm ${shoe.brand} ${shoe.name} - Size ${selectedSize}`
            : "Pick a shoe and size"}
        </button>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// ORDER CONFIRMATION CARD
// ─────────────────────────────────────────────────────────────────────────────

function OrderConfirmCard({
  shoe,
  size,
  prompt,
  onConfirm,
  onCancel,
  disabled,
}: {
  shoe: { id: string; name: string; brand: string; price: number };
  size: number;
  prompt: string;
  onConfirm: () => void;
  onCancel: () => void;
  disabled?: boolean;
}) {
  const [decided, setDecided] = useState<"confirmed" | "cancelled" | null>(null);

  if (decided === "confirmed") {
    return (
      <div style={styles.confirmedCard}>
        <div style={styles.confirmedBadge}>&#10003;</div>
        <div style={styles.confirmedContent}>
          <span style={styles.confirmedBrand}>{shoe.brand}</span>
          <span style={styles.confirmedName}>{shoe.name}</span>
          <span style={styles.confirmedMeta}>
            Size {size} &middot; ${shoe.price} &middot; Order placed
          </span>
        </div>
      </div>
    );
  }

  if (decided === "cancelled") {
    return (
      <div style={{ ...styles.confirmedCard, borderColor: "rgba(239,68,68,0.3)" }}>
        <div
          style={{
            ...styles.confirmedBadge,
            background: "rgba(239,68,68,0.2)",
            color: "#f87171",
          }}
        >
          &#10007;
        </div>
        <div style={styles.confirmedContent}>
          <span style={styles.confirmedName}>Order cancelled</span>
        </div>
      </div>
    );
  }

  return (
    <div style={{ ...styles.cardContainer, borderColor: "rgba(34,197,94,0.3)" }}>
      <div style={styles.cardHeader}>
        <div style={{ ...styles.headerIcon, background: "rgba(34,197,94,0.15)" }}>
          &#10003;
        </div>
        <div>
          <h3 style={styles.cardTitle}>Confirm Your Order</h3>
          <p style={styles.cardPrompt}>{prompt}</p>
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
          <span style={{ fontSize: "14px", color: "rgba(255,255,255,0.6)" }}>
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
          disabled={disabled}
          style={styles.rejectButton}
        >
          Cancel
        </button>
        <button
          onClick={() => {
            setDecided("confirmed");
            onConfirm();
          }}
          disabled={disabled}
          style={{
            ...styles.confirmButton,
            background: "linear-gradient(135deg, #22c55e, #16a34a)",
          }}
        >
          Place Order - ${shoe.price}
        </button>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN CHAT UI
// ─────────────────────────────────────────────────────────────────────────────

export default function RunningShoeAgent() {
  const [threadId] = useState(() => crypto.randomUUID());
  const chatEndRef = useRef<HTMLDivElement>(null);

  const { messages, sendMessage, status, addToolResult } = useChat({
    transport: new DefaultChatTransport({
      api: "/api/chat-vai",
      body: { threadId },
    }),
  });

  // Auto-scroll to bottom
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, status]);

  const isStreaming = status === "streaming";

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <h1 style={styles.title}>Stride</h1>
        <p style={styles.subtitle}>AI Running Shoe Advisor (Vercel AI SDK)</p>
      </div>

      <div style={styles.chatArea}>
        {messages.length === 0 && (
          <div style={styles.emptyState}>
            <div style={styles.emptyIcon}>&#127939;</div>
            <p style={styles.emptyText}>
              Ask me about running shoes &mdash; I'll find the perfect pair from
              our current stock.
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
              ...(msg.role === "user" ? styles.userBubble : styles.assistantBubble),
            }}
          >
            {msg.role === "assistant" && (
              <div style={styles.avatarBadge}>&#128095;</div>
            )}
            <div style={styles.messageContent}>
              {msg.parts.map((part, i) => {
                // ── Text ──
                if (part.type === "text") {
                  return (
                    <p key={i} style={styles.messageText}>
                      {part.text}
                    </p>
                  );
                }

                // ── Tool invocations ──
                if (part.type === "tool-invocation") {
                  const inv = (part as any).toolInvocation;

                  // Auto tools: show loading indicator while running
                  if (
                    inv.state === "call" &&
                    (inv.toolName === "search_shoes_catalog" ||
                      inv.toolName === "place_order")
                  ) {
                    return (
                      <div key={i} style={styles.toolLoading}>
                        <span style={styles.spinner} />
                        {inv.toolName === "search_shoes_catalog"
                          ? "Searching catalog..."
                          : "Placing order..."}
                      </div>
                    );
                  }

                  // HITL: present shoe options
                  if (inv.toolName === "present_shoe_options") {
                    if (inv.state === "call") {
                      return (
                        <ShoeSelectionCard
                          key={i}
                          shoes={inv.args.shoes as ShoeOption[]}
                          prompt={inv.args.prompt as string}
                          onSelect={(shoe, size) =>
                            addToolResult({
                              toolCallId: inv.toolCallId,
                              result: { type: "select", shoe, size },
                            })
                          }
                          onReject={() =>
                            addToolResult({
                              toolCallId: inv.toolCallId,
                              result: { type: "reject" },
                            })
                          }
                          disabled={isStreaming}
                        />
                      );
                    }
                    // state === "result" — show compact confirmed view
                    const res = inv.result as any;
                    if (res?.type === "select" && res.shoe) {
                      return (
                        <div key={i} style={styles.confirmedCard}>
                          <div style={styles.confirmedBadge}>&#10003; Selected</div>
                          <div style={styles.confirmedContent}>
                            <span style={styles.confirmedBrand}>{res.shoe.brand}</span>
                            <span style={styles.confirmedName}>{res.shoe.name}</span>
                            <span style={styles.confirmedMeta}>
                              Size {res.size} &middot; ${res.shoe.price}
                            </span>
                          </div>
                        </div>
                      );
                    }
                    return null;
                  }

                  // HITL: confirm order
                  if (inv.toolName === "confirm_order") {
                    if (inv.state === "call") {
                      return (
                        <OrderConfirmCard
                          key={i}
                          shoe={inv.args.shoe as { id: string; name: string; brand: string; price: number }}
                          size={inv.args.size as number}
                          prompt={(inv.args.prompt as string) || "Ready to place your order?"}
                          onConfirm={() =>
                            addToolResult({
                              toolCallId: inv.toolCallId,
                              result: { confirmed: true },
                            })
                          }
                          onCancel={() =>
                            addToolResult({
                              toolCallId: inv.toolCallId,
                              result: { confirmed: false },
                            })
                          }
                          disabled={isStreaming}
                        />
                      );
                    }
                    // state === "result"
                    const res = inv.result as any;
                    if (res?.confirmed === true) {
                      return (
                        <div key={i} style={styles.confirmedCard}>
                          <div style={styles.confirmedBadge}>&#10003;</div>
                          <div style={styles.confirmedContent}>
                            <span style={styles.confirmedBrand}>{inv.args.shoe?.brand}</span>
                            <span style={styles.confirmedName}>{inv.args.shoe?.name}</span>
                            <span style={styles.confirmedMeta}>
                              Size {inv.args.size} &middot; ${inv.args.shoe?.price} &middot; Order placed
                            </span>
                          </div>
                        </div>
                      );
                    }
                    if (res?.confirmed === false) {
                      return (
                        <div key={i} style={{ ...styles.confirmedCard, borderColor: "rgba(239,68,68,0.3)" }}>
                          <div
                            style={{
                              ...styles.confirmedBadge,
                              background: "rgba(239,68,68,0.2)",
                              color: "#f87171",
                            }}
                          >
                            &#10007;
                          </div>
                          <div style={styles.confirmedContent}>
                            <span style={styles.confirmedName}>Order cancelled</span>
                          </div>
                        </div>
                      );
                    }
                    return null;
                  }

                  return null;
                }

                return null;
              })}
            </div>
          </div>
        ))}

        {/* Streaming indicator when assistant message is still empty */}
        {isStreaming &&
          messages.at(-1)?.role === "assistant" &&
          messages.at(-1)?.parts.every(
            (p) => p.type !== "text" && p.type !== "tool-invocation"
          ) && (
            <div style={styles.typingIndicator}>
              <span style={styles.dot} />
              <span style={{ ...styles.dot, animationDelay: "0.15s" }} />
              <span style={{ ...styles.dot, animationDelay: "0.3s" }} />
            </div>
          )}

        <div ref={chatEndRef} />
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
            disabled={isStreaming}
            autoComplete="off"
          />
          <button
            type="submit"
            disabled={isStreaming}
            style={{
              ...styles.sendButton,
              ...(isStreaming ? { opacity: 0.4, cursor: "not-allowed" } : {}),
            }}
          >
            &#8593;
          </button>
        </form>
      </div>

      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 0.3; transform: scale(0.8); }
          50% { opacity: 1; transform: scale(1); }
        }
        @keyframes spin {
          to { transform: rotate(360deg); }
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
    background: "#0a0a0c",
    color: "#e8e6e3",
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
    background: "linear-gradient(135deg, #f97316, #fb923c)",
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
    border: "1px solid rgba(249,115,22,0.25)",
    background: "rgba(249,115,22,0.08)",
    color: "#fb923c",
    fontSize: "13px",
    cursor: "pointer",
    transition: "all 0.15s",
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
    background: "rgba(249,115,22,0.15)",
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
    whiteSpace: "pre-wrap" as const,
  },

  toolLoading: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: "8px 14px",
    borderRadius: "10px",
    background: "rgba(249,115,22,0.06)",
    border: "1px solid rgba(249,115,22,0.15)",
    fontSize: "13px",
    color: "rgba(255,255,255,0.6)",
  },
  spinner: {
    display: "inline-block",
    width: "14px",
    height: "14px",
    border: "2px solid rgba(249,115,22,0.2)",
    borderTopColor: "#f97316",
    borderRadius: "50%",
    animation: "spin 0.6s linear infinite",
  },

  // HITL Card
  cardContainer: {
    background: "rgba(255,255,255,0.04)",
    border: "1px solid rgba(249,115,22,0.2)",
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
    background: "rgba(249,115,22,0.15)",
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
    transition: "all 0.15s",
    color: "inherit",
    display: "flex",
    flexDirection: "column",
    gap: "4px",
  },
  shoeItemSelected: {
    border: "1px solid rgba(249,115,22,0.5)",
    background: "rgba(249,115,22,0.08)",
    boxShadow: "0 0 0 1px rgba(249,115,22,0.2)",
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
  shoePrice: { fontSize: "15px", fontWeight: 700, color: "#f97316" },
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
  tagLowStock: {
    background: "rgba(239,68,68,0.12)",
    color: "#f87171",
  },
  tagInStock: {
    background: "rgba(34,197,94,0.1)",
    color: "#4ade80",
  },
  shoeDescription: {
    fontSize: "11px",
    color: "rgba(255,255,255,0.35)",
    lineHeight: 1.4,
    marginTop: "4px",
  },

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
    transition: "all 0.12s",
  },
  sizeButtonSelected: {
    border: "1px solid #f97316",
    background: "rgba(249,115,22,0.15)",
    color: "#fb923c",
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
    background: "linear-gradient(135deg, #f97316, #ea580c)",
    color: "#fff",
    fontSize: "13px",
    fontWeight: 600,
    cursor: "pointer",
    transition: "all 0.15s",
  },
  confirmButtonDisabled: {
    opacity: 0.35,
    cursor: "not-allowed",
  },

  confirmedCard: {
    display: "flex",
    gap: "10px",
    alignItems: "center",
    padding: "12px 16px",
    borderRadius: "12px",
    background: "rgba(34,197,94,0.08)",
    border: "1px solid rgba(34,197,94,0.2)",
  },
  confirmedBadge: {
    width: "28px",
    height: "28px",
    borderRadius: "50%",
    background: "rgba(34,197,94,0.2)",
    color: "#4ade80",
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
    background: "rgba(249,115,22,0.5)",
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
    background: "linear-gradient(135deg, #f97316, #ea580c)",
    color: "#fff",
    fontSize: "18px",
    fontWeight: 700,
    cursor: "pointer",
  },
};
