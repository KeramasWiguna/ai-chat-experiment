// ─────────────────────────────────────────────────────────────────────────────
// /api/chat-lg — Raw LangGraph streaming (no Vercel AI SDK wrappers)
//
// Streams NDJSON events:
//   {"type":"text_delta","content":"..."}
//   {"type":"tool_start","name":"search_shoes_catalog"}
//   {"type":"interrupt","payload":{...}}
//   {"type":"done"}
//   {"type":"error","message":"..."}
// ─────────────────────────────────────────────────────────────────────────────

import { graph } from "@/lib/agent-graph";
import { Command } from "@langchain/langgraph";
import { HumanMessage } from "@langchain/core/messages";

export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { messages, threadId, resume } = body;

    if (!threadId) {
      return Response.json({ error: "threadId is required." }, { status: 400 });
    }

    const config = { configurable: { thread_id: threadId } };

    // Build graph input
    let graphInput: any;

    if (resume) {
      graphInput = new Command({ resume });
    } else {
      const last = messages?.at(-1);
      const text = last?.content;
      if (!text) {
        return Response.json(
          { error: "Could not extract user message." },
          { status: 400 }
        );
      }
      graphInput = { messages: [new HumanMessage(text)] };
    }

    // Stream NDJSON
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const send = (event: Record<string, unknown>) => {
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        };

        try {
          const lgStream = graph.stream(graphInput, {
            ...config,
            streamMode: "messages",
          });

          const seenToolStarts = new Set<string>();

          for await (const [chunk, _metadata] of await lgStream) {
            const type = chunk._getType?.();

            if (type === "ai") {
              // Stream text content
              let text = "";
              if (typeof chunk.content === "string") {
                text = chunk.content;
              } else if (Array.isArray(chunk.content)) {
                for (const block of chunk.content) {
                  if (
                    typeof block === "object" &&
                    block.type === "text" &&
                    block.text
                  ) {
                    text += block.text;
                  }
                }
              }

              if (text) {
                send({ type: "text_delta", content: text });
              }

              // Detect tool call starts
              const toolChunks = (chunk as any).tool_call_chunks;
              if (toolChunks?.length) {
                for (const tc of toolChunks) {
                  if (tc.name && !seenToolStarts.has(tc.name)) {
                    seenToolStarts.add(tc.name);
                    send({ type: "tool_start", name: tc.name });
                  }
                }
              }
            }
          }
        } catch (err: any) {
          // GraphInterrupt is expected — the graph paused at interrupt()
          const isInterrupt =
            err?.name === "GraphInterrupt" ||
            err?.constructor?.name === "GraphInterrupt" ||
            err?.message?.includes?.("GraphInterrupt");

          if (!isInterrupt) {
            console.error("[chat-lg] Stream error:", err);
            send({ type: "error", message: err.message || "Stream error" });
            controller.close();
            return;
          }
        }

        // Check state for interrupt payloads
        try {
          const state = await graph.getState(config);
          if (state.tasks?.length) {
            for (const task of state.tasks) {
              if (task.interrupts?.length) {
                for (const item of task.interrupts) {
                  send({ type: "interrupt", payload: item.value });
                }
              }
            }
          }
        } catch (stateErr) {
          console.error("[chat-lg] getState error:", stateErr);
        }

        send({ type: "done" });
        controller.close();
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "application/x-ndjson",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch (error: any) {
    console.error("[chat-lg] Error:", error);
    return Response.json(
      { error: error.message || "Internal server error" },
      { status: 500 }
    );
  }
}
