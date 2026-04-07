// ─────────────────────────────────────────────────────────────────────────────
// /api/chat-lg-vai — LangGraph agent → Vercel AI SDK v6 UI Message Stream
//
// Architecture:
//   - LangGraph runs the agent (tools, MemorySaver, HITL via interrupt())
//   - Route converts LangGraph output to AI SDK v6 UIMessageChunk SSE format
//   - HITL: LangGraph interrupt() → tool-input-available (no output) → addToolOutput
//   - Client uses useChat() with DefaultChatTransport, sendAutomaticallyWhen for HITL
// ─────────────────────────────────────────────────────────────────────────────

import { createUIMessageStream, createUIMessageStreamResponse } from "ai";
import { graph } from "@/lib/agent-graph";
import { Command } from "@langchain/langgraph";
import { HumanMessage } from "@langchain/core/messages";

export const maxDuration = 60;

const HITL_TOOLS = new Set(["present_shoe_options", "confirm_order"]);

/** Map a LangGraph interrupt payload → VAI HITL tool call args */
function interruptToHITL(
  payload: Record<string, unknown>
): { toolName: string; args: unknown } | null {
  if (payload.type === "browse_shoes") {
    return {
      toolName: "present_shoe_options",
      args: { shoes: payload.shoes, prompt: payload.prompt },
    };
  }
  if (payload.type === "confirm_order") {
    const orders = payload.orders as Array<{ shoe: unknown; size: number }>;
    const order = orders?.[0];
    if (!order) return null;
    return {
      toolName: "confirm_order",
      args: { shoe: order.shoe, size: order.size, prompt: payload.prompt },
    };
  }
  return null;
}

/** Map a VAI tool output → LangGraph Command resume payload */
function outputToLgResume(toolName: string, output: unknown) {
  const o = output as Record<string, unknown>;
  if (toolName === "present_shoe_options") {
    return o; // { type: "select", shoe, size } | { type: "reject" }
  }
  if (toolName === "confirm_order") {
    return o.confirmed ? { type: "confirm" } : { type: "cancel" };
  }
  return o;
}

// ─────────────────────────────────────────────────────────────────────────────

export async function POST(req: Request) {
  const body = await req.json();
  const { messages, threadId } = body as {
    messages: Array<{
      role: string;
      parts?: Array<{
        type: string;
        text?: string;
        toolName?: string;
        toolCallId?: string;
        state?: string;
        input?: unknown;
        output?: unknown;
      }>;
    }>;
    threadId?: string;
  };

  if (!threadId) {
    return Response.json({ error: "threadId is required" }, { status: 400 });
  }

  const config = { configurable: { thread_id: threadId } };
  const msgs = messages ?? [];

  // ── Detect HITL resume ─────────────────────────────────────────────────────
  // The last assistant message will have a dynamic-tool part in 'output-available'
  // state when the user has provided input via addToolOutput.
  let graphInput: Command | { messages: HumanMessage[] };

  const lastAssistant = msgs.slice().reverse().find((m) => m.role === "assistant");
  const hitlPart = lastAssistant?.parts?.find(
    (p) =>
      p.type === "dynamic-tool" &&
      p.toolName &&
      HITL_TOOLS.has(p.toolName) &&
      p.state === "output-available"
  );

  if (hitlPart?.toolName && hitlPart.output !== undefined) {
    graphInput = new Command({ resume: outputToLgResume(hitlPart.toolName, hitlPart.output) });
  } else {
    const lastUser = msgs.slice().reverse().find((m) => m.role === "user");
    const textPart = lastUser?.parts?.find((p) => p.type === "text");
    const text = textPart?.text;
    if (!text) {
      return Response.json({ error: "No user message found" }, { status: 400 });
    }
    graphInput = { messages: [new HumanMessage(text)] };
  }

  // ── Stream ─────────────────────────────────────────────────────────────────

  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      // Track tool calls from this run's AIMessages
      type TC = { id: string; name: string; argsJson: string };
      const trackedCalls = new Map<string, TC>();
      const indexToId = new Map<number, string>();

      // ToolMessage results received in this run
      const toolResults = new Map<string, unknown>();

      // ToolMessages for calls from prior checkpoint (executed in this resume run)
      const orphaned: Array<{ id: string; name: string; result: unknown }> = [];

      // Pre-load pending tool call IDs from LangGraph state (for orphan naming)
      const pendingFromState = new Map<string, string>();
      try {
        const s = await graph.getState(config);
        const stateMessages: unknown[] =
          (s.values as Record<string, unknown>)?.messages as unknown[] ?? [];
        for (let i = stateMessages.length - 1; i >= 0; i--) {
          const m = stateMessages[i] as Record<string, unknown>;
          if ((m._getType as (() => string) | undefined)?.() === "ai") {
            const toolCalls = m.tool_calls as Array<{ id: string; name: string }> | undefined;
            if (toolCalls?.length) {
              for (const tc of toolCalls) pendingFromState.set(tc.id, tc.name);
            }
            break;
          }
        }
      } catch {
        // Thread may not exist yet
      }

      let wasInterrupted = false;
      const textId = crypto.randomUUID();
      let textStarted = false;
      const emittedToolStarts = new Set<string>();

      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const lgStream = graph.stream(graphInput as any, {
          ...config,
          streamMode: "messages",
        });

        for await (const [chunk, _meta] of await lgStream) {
          const msgType = chunk._getType?.();

          // ── AIMessage: stream text in real-time, track tool calls ────────
          if (msgType === "ai") {
            let text = "";
            if (typeof chunk.content === "string") {
              text = chunk.content;
            } else if (Array.isArray(chunk.content)) {
              for (const b of chunk.content) {
                if (
                  typeof b === "object" &&
                  b !== null &&
                  "type" in b &&
                  b.type === "text" &&
                  "text" in b
                ) {
                  text += b.text;
                }
              }
            }

            if (text) {
              if (!textStarted) {
                writer.write({ type: "text-start", id: textId });
                textStarted = true;
              }
              writer.write({ type: "text-delta", id: textId, delta: text });
            }

            // Emit tool-input-start for loading indicator
            const completeCalls: Array<{ id: string; name: string; args: unknown }> =
              (chunk as unknown as Record<string, unknown>).tool_calls as Array<{ id: string; name: string; args: unknown }> ?? [];
            for (const tc of completeCalls) {
              if (tc.id && tc.name && !emittedToolStarts.has(tc.id)) {
                emittedToolStarts.add(tc.id);
                writer.write({ type: "tool-input-start", toolCallId: tc.id, toolName: tc.name, dynamic: true });
                trackedCalls.set(tc.id, {
                  id: tc.id,
                  name: tc.name,
                  argsJson: JSON.stringify(tc.args ?? {}),
                });
              }
            }

            // Handle streaming tool call chunks
            const chunkCalls: Array<{ id?: string; name?: string; args?: string; index?: number }> =
              (chunk as unknown as Record<string, unknown>).tool_call_chunks as Array<{ id?: string; name?: string; args?: string; index?: number }> ?? [];
            for (const tc of chunkCalls) {
              const tcId =
                tc.id ??
                (tc.index !== undefined ? indexToId.get(tc.index) : undefined);
              if (tc.id && tc.name && !emittedToolStarts.has(tc.id)) {
                emittedToolStarts.add(tc.id);
                writer.write({ type: "tool-input-start", toolCallId: tc.id, toolName: tc.name, dynamic: true });
                trackedCalls.set(tc.id, { id: tc.id, name: tc.name, argsJson: tc.args ?? "" });
                if (tc.index !== undefined) indexToId.set(tc.index, tc.id);
              } else if (tcId && tc.args) {
                const ex = trackedCalls.get(tcId);
                if (ex) ex.argsJson += tc.args;
              }
            }
          }

          // ── ToolMessage: collect results ─────────────────────────────────
          else if (msgType === "tool") {
            const toolCallId: string =
              (chunk as unknown as Record<string, unknown>).tool_call_id as string ?? "";
            const toolName: string =
              (chunk as unknown as Record<string, unknown>).name as string ??
              pendingFromState.get(toolCallId) ??
              "unknown";

            let result: unknown;
            try {
              result =
                typeof chunk.content === "string"
                  ? JSON.parse(chunk.content)
                  : chunk.content;
            } catch {
              result = chunk.content;
            }

            if (trackedCalls.has(toolCallId)) {
              toolResults.set(toolCallId, result);
            } else {
              orphaned.push({ id: toolCallId, name: toolName, result });
            }
          }
        }
      } catch (err: unknown) {
        const e = err as { name?: string; constructor?: { name?: string }; message?: string };
        const isInterrupt =
          e?.name === "GraphInterrupt" ||
          e?.constructor?.name === "GraphInterrupt" ||
          (e?.message ?? "").includes("GraphInterrupt");

        if (isInterrupt) {
          wasInterrupted = true;
        } else {
          console.error("[chat-lg-vai] stream error:", err);
          if (textStarted) writer.write({ type: "text-end", id: textId });
          throw err;
        }
      }

      // End text stream
      if (textStarted) writer.write({ type: "text-end", id: textId });

      // ── Emit completed tool calls (have matching ToolMessages) ───────────
      for (const [id, tc] of trackedCalls) {
        const result = toolResults.get(id);
        if (result !== undefined) {
          let args: unknown;
          try {
            args = JSON.parse(tc.argsJson);
          } catch {
            args = {};
          }
          writer.write({ type: "tool-input-available", toolCallId: id, toolName: tc.name, input: args, dynamic: true });
          writer.write({ type: "tool-output-available", toolCallId: id, output: result, dynamic: true });
        }
        // No result → tool was intercepted before execution (HITL); don't emit
      }

      // ── Emit orphaned tool results (from resumed runs executing prior checkpoint) ──
      for (const orphan of orphaned) {
        const syntheticId = `resumed_${crypto.randomUUID().slice(0, 8)}`;
        writer.write({ type: "tool-input-start", toolCallId: syntheticId, toolName: orphan.name, dynamic: true });
        writer.write({ type: "tool-input-available", toolCallId: syntheticId, toolName: orphan.name, input: {}, dynamic: true });
        writer.write({ type: "tool-output-available", toolCallId: syntheticId, output: orphan.result, dynamic: true });
      }

      // ── If interrupted: emit HITL tool call from interrupt payload ───────
      if (wasInterrupted) {
        try {
          const state = await graph.getState(config);
          for (const task of (state.tasks as Array<{ interrupts?: Array<{ value: Record<string, unknown> }> }>) ?? []) {
            for (const item of task.interrupts ?? []) {
              const hitl = interruptToHITL(item.value);
              if (!hitl) continue;
              const toolCallId = `hitl_${crypto.randomUUID().slice(0, 8)}`;
              writer.write({ type: "tool-input-start", toolCallId, toolName: hitl.toolName, dynamic: true });
              writer.write({ type: "tool-input-available", toolCallId, toolName: hitl.toolName, input: hitl.args, dynamic: true });
            }
          }
        } catch (stateErr) {
          console.error("[chat-lg-vai] getState error:", stateErr);
        }
      }
    },

    onError: (err) => {
      console.error("[chat-lg-vai]", err);
      return (err as Error)?.message ?? "Stream error";
    },
  });

  return createUIMessageStreamResponse({ stream });
}
