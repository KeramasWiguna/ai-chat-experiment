import { streamText, convertToModelMessages } from "ai";
import { anthropic } from "@ai-sdk/anthropic";
import { vaiTools, SYSTEM_PROMPT } from "@/lib/agent-graph-vai";

export const maxDuration = 60;

export async function POST(req: Request) {
  const { messages } = await req.json();

  const result = streamText({
    model: anthropic("claude-sonnet-4-20250514"),
    system: SYSTEM_PROMPT,
    messages: await convertToModelMessages(messages),
    // maxSteps allows the model to auto-execute tools WITH `execute` across
    // multiple rounds within one request (e.g. search → present options).
    // Tools WITHOUT `execute` always pause the stream regardless of maxSteps.
    maxSteps: 5,
    tools: vaiTools,
  });

  return result.toUIMessageStreamResponse();
}
