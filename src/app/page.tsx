import Link from "next/link";

const approaches = [
  {
    href: "/chat-lg",
    label: "LangGraph",
    tag: "Manual Streaming",
    description:
      "LangGraph agent with custom fetch-based streaming. Full control over the stream protocol — no AI SDK on the client.",
    color: "#6366f1",
    colorMuted: "rgba(99,102,241,0.12)",
    colorBorder: "rgba(99,102,241,0.25)",
    icon: "⛓",
  },
  {
    href: "/chat-vai",
    label: "Vercel AI SDK",
    tag: "useChat",
    description:
      "Pure Vercel AI SDK route with useChat on the frontend. Simplest setup — let the SDK handle everything.",
    color: "#f97316",
    colorMuted: "rgba(249,115,22,0.12)",
    colorBorder: "rgba(249,115,22,0.25)",
    icon: "⚡",
  },
  {
    href: "/chat-lg-vai",
    label: "LangGraph + VAI",
    tag: "Hybrid + HITL",
    description:
      "LangGraph agent streamed through the Vercel AI SDK data protocol. Includes human-in-the-loop interrupts for shoe selection and order confirmation.",
    color: "#22c55e",
    colorMuted: "rgba(34,197,94,0.1)",
    colorBorder: "rgba(34,197,94,0.22)",
    icon: "🔀",
  },
];

export default function LandingPage() {
  return (
    <div style={styles.container}>
      <div style={styles.inner}>
        <header style={styles.header}>
          <div style={styles.logoRow}>
            <span style={styles.logoIcon}>👟</span>
            <h1 style={styles.logo}>Stride</h1>
          </div>
          <p style={styles.tagline}>AI Running Shoe Advisor</p>
          <p style={styles.sub}>
            Three different chat architectures, same agent. Pick one and start
            talking.
          </p>
        </header>

        <div style={styles.grid}>
          {approaches.map((a) => (
            <Link key={a.href} href={a.href} style={styles.cardLink}>
              <div
                style={{
                  ...styles.card,
                  borderColor: a.colorBorder,
                  background: a.colorMuted,
                }}
              >
                <div style={styles.cardTop}>
                  <span style={{ ...styles.icon, color: a.color }}>{a.icon}</span>
                  <span
                    style={{
                      ...styles.tag,
                      color: a.color,
                      borderColor: a.colorBorder,
                    }}
                  >
                    {a.tag}
                  </span>
                </div>
                <h2 style={{ ...styles.cardTitle, color: a.color }}>{a.label}</h2>
                <p style={styles.cardDesc}>{a.description}</p>
                <div style={{ ...styles.cta, color: a.color }}>
                  Open →
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    minHeight: "100vh",
    background: "#0a0a0c",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "40px 24px",
    fontFamily: "'DM Sans', 'Helvetica Neue', sans-serif",
    color: "#e8e6e3",
  },
  inner: {
    width: "100%",
    maxWidth: "860px",
  },
  header: {
    textAlign: "center",
    marginBottom: "48px",
  },
  logoRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "10px",
    marginBottom: "6px",
  },
  logoIcon: {
    fontSize: "32px",
  },
  logo: {
    margin: 0,
    fontSize: "36px",
    fontWeight: 800,
    letterSpacing: "-0.04em",
    background: "linear-gradient(135deg, #f97316, #fb923c)",
    WebkitBackgroundClip: "text",
    WebkitTextFillColor: "transparent",
  },
  tagline: {
    margin: "0 0 16px",
    fontSize: "13px",
    letterSpacing: "0.1em",
    textTransform: "uppercase" as const,
    color: "rgba(255,255,255,0.35)",
  },
  sub: {
    margin: 0,
    fontSize: "16px",
    color: "rgba(255,255,255,0.5)",
    lineHeight: 1.6,
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
    gap: "16px",
  },
  cardLink: {
    textDecoration: "none",
    color: "inherit",
    display: "block",
  },
  card: {
    borderRadius: "16px",
    border: "1px solid",
    padding: "24px",
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    transition: "transform 0.15s, box-shadow 0.15s",
    cursor: "pointer",
  },
  cardTop: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
  },
  icon: {
    fontSize: "24px",
  },
  tag: {
    fontSize: "11px",
    fontWeight: 600,
    letterSpacing: "0.06em",
    textTransform: "uppercase" as const,
    padding: "3px 8px",
    borderRadius: "6px",
    border: "1px solid",
    background: "rgba(0,0,0,0.2)",
  },
  cardTitle: {
    margin: 0,
    fontSize: "22px",
    fontWeight: 700,
    letterSpacing: "-0.02em",
  },
  cardDesc: {
    margin: 0,
    fontSize: "14px",
    color: "rgba(255,255,255,0.5)",
    lineHeight: 1.6,
    flex: 1,
  },
  cta: {
    fontSize: "14px",
    fontWeight: 600,
    marginTop: "4px",
  },
};
