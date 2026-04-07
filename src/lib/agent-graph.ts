// ─────────────────────────────────────────────────────────────────────────────
// lib/agent-graph.ts
// LangGraph agent with TWO HITL interrupts:
//   1. "browse"  — after catalog search, user picks shoe + size
//   2. "confirm" — before placing order, user confirms final selection
// ─────────────────────────────────────────────────────────────────────────────

import {
  StateGraph,
  MessagesAnnotation,
  Annotation,
  MemorySaver,
  interrupt,
  Command,
  END,
  START,
} from "@langchain/langgraph";
import { ToolNode } from "@langchain/langgraph/prebuilt";
import { ChatAnthropic } from "@langchain/anthropic";
import { AIMessage, HumanMessage, SystemMessage, ToolMessage } from "@langchain/core/messages";
import { tool } from "@langchain/core/tools";
import { z } from "zod";

// ─────────────────────────────────────────────────────────────────────────────
// 1. STATE SCHEMA
// ─────────────────────────────────────────────────────────────────────────────

const AgentState = Annotation.Root({
  ...MessagesAnnotation.spec,
  pendingRejection: Annotation<boolean>({
    reducer: (_, next) => next,
    default: () => false,
  }),
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. MOCK DATABASE — Replace with your real DB client
// ─────────────────────────────────────────────────────────────────────────────

interface ShoeRecord {
  id: string;
  name: string;
  brand: string;
  price: number;
  sizes: number[];
  terrain: string;
  cushioning: string;
  stock: number;
  description: string;
}

const SHOE_CATALOG: ShoeRecord[] = [
  {
    id: "nike-pegasus-41",
    name: "Air Zoom Pegasus 41",
    brand: "Nike",
    price: 130,
    sizes: [8, 8.5, 9, 9.5, 10, 10.5, 11],
    terrain: "Road",
    cushioning: "Moderate",
    stock: 23,
    description: "Versatile daily trainer with responsive React foam and Zoom Air unit in the forefoot.",
  },
  {
    id: "asics-gel-nimbus-26",
    name: "Gel-Nimbus 26",
    brand: "Asics",
    price: 160,
    sizes: [8, 8.5, 9, 9.5, 10, 11, 12],
    terrain: "Road",
    cushioning: "Maximum",
    stock: 15,
    description: "Premium cushioned road shoe with PureGEL technology and FF BLAST PLUS ECO midsole.",
  },
  {
    id: "hoka-clifton-10",
    name: "Clifton 10",
    brand: "Hoka",
    price: 145,
    sizes: [7, 8, 9, 9.5, 10, 10.5, 11, 12],
    terrain: "Road",
    cushioning: "Maximum",
    stock: 31,
    description: "Lightweight max-cushion shoe with an improved PEBA-based foam and a breathable mesh upper.",
  },
  {
    id: "brooks-ghost-16",
    name: "Ghost 16",
    brand: "Brooks",
    price: 140,
    sizes: [8, 9, 9.5, 10, 10.5, 11, 11.5],
    terrain: "Road",
    cushioning: "Moderate",
    stock: 8,
    description: "Smooth and soft ride with DNA LOFT v2 cushioning for everyday road running.",
  },
  {
    id: "salomon-speedcross-6",
    name: "Speedcross 6",
    brand: "Salomon",
    price: 155,
    sizes: [8, 8.5, 9, 10, 10.5, 11],
    terrain: "Trail",
    cushioning: "Firm",
    stock: 12,
    description: "Aggressive trail shoe with deep lugs for soft terrain grip and Contagrip MA outsole.",
  },
  {
    id: "nike-wildhorse-8",
    name: "Wildhorse 8",
    brand: "Nike",
    price: 120,
    sizes: [8, 9, 9.5, 10, 11, 12],
    terrain: "Trail",
    cushioning: "Moderate",
    stock: 5,
    description: "Versatile trail runner with React foam and a rock plate for protection on rough terrain.",
  },
  {
    id: "new-balance-fresh-foam-x-1080v14",
    name: "Fresh Foam X 1080v14",
    brand: "New Balance",
    price: 165,
    sizes: [8, 8.5, 9, 9.5, 10, 10.5, 11, 12, 13],
    terrain: "Road",
    cushioning: "Maximum",
    stock: 20,
    description: "Plush long-distance road shoe with Fresh Foam X midsole and Hypoknit upper.",
  },
  {
    id: "adidas-ultraboost-light",
    name: "Ultraboost Light",
    brand: "Adidas",
    price: 190,
    sizes: [7.5, 8, 8.5, 9, 9.5, 10, 10.5, 11],
    terrain: "Road",
    cushioning: "Maximum",
    stock: 18,
    description: "Iconic boost-cushioned shoe made with 70% recycled content and Light BOOST midsole.",
  },
];

async function queryShoesByPreference(filters: {
  terrain?: string;
  cushioning?: string;
  maxPrice?: number;
  minSize?: number;
  maxSize?: number;
}): Promise<ShoeRecord[]> {
  await new Promise((r) => setTimeout(r, 100));
  return SHOE_CATALOG.filter((shoe) => {
    if (filters.terrain && shoe.terrain.toLowerCase() !== filters.terrain.toLowerCase()) return false;
    if (filters.cushioning && shoe.cushioning.toLowerCase() !== filters.cushioning.toLowerCase()) return false;
    if (filters.maxPrice && shoe.price > filters.maxPrice) return false;
    if (filters.minSize && !shoe.sizes.some((s) => s >= filters.minSize!)) return false;
    if (filters.maxSize && !shoe.sizes.some((s) => s <= filters.maxSize!)) return false;
    if (shoe.stock === 0) return false;
    return true;
  });
}

async function checkShoeStock(shoeId: string, size: number): Promise<{ available: boolean; stock: number }> {
  await new Promise((r) => setTimeout(r, 50));
  const shoe = SHOE_CATALOG.find((s) => s.id === shoeId);
  if (!shoe) return { available: false, stock: 0 };
  return { available: shoe.sizes.includes(size) && shoe.stock > 0, stock: shoe.stock };
}

async function placeOrder(shoeId: string, size: number): Promise<{ orderId: string; status: string }> {
  await new Promise((r) => setTimeout(r, 150));
  return { orderId: `ORD-${Date.now().toString(36).toUpperCase()}`, status: "confirmed" };
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. TOOLS
// ─────────────────────────────────────────────────────────────────────────────

const searchShoesCatalog = tool(
  async ({ terrain, cushioning, max_price, size }) => {
    const results = await queryShoesByPreference({
      terrain: terrain || undefined,
      cushioning: cushioning || undefined,
      maxPrice: max_price || undefined,
      minSize: size || undefined,
      maxSize: size || undefined,
    });
    if (results.length === 0) {
      return JSON.stringify({ found: 0, shoes: [], message: "No shoes match the criteria." });
    }
    return JSON.stringify({
      found: results.length,
      shoes: results.map((s) => ({
        id: s.id, name: s.name, brand: s.brand, price: s.price,
        terrain: s.terrain, cushioning: s.cushioning, stock: s.stock,
        sizes: s.sizes, description: s.description,
      })),
    });
  },
  {
    name: "search_shoes_catalog",
    description: "Search the store's running shoe catalog. Returns shoes currently in stock.",
    schema: z.object({
      terrain: z.enum(["road", "trail"]).optional().describe("Running surface type"),
      cushioning: z.enum(["moderate", "maximum", "firm"]).optional().describe("Cushioning level"),
      max_price: z.number().optional().describe("Maximum price in USD"),
      size: z.number().optional().describe("Shoe size (US)"),
    }),
  }
);

const selectAndOrderShoe = tool(
  async ({ shoe_id, size, customer_note }) => {
    const stockCheck = await checkShoeStock(shoe_id, size);
    if (!stockCheck.available) {
      return JSON.stringify({ success: false, error: "Size not available or out of stock." });
    }
    const order = await placeOrder(shoe_id, size);
    const shoe = SHOE_CATALOG.find((s) => s.id === shoe_id)!;
    return JSON.stringify({
      success: true,
      order_id: order.orderId,
      shoe: `${shoe.brand} ${shoe.name}`,
      size,
      price: shoe.price,
      message: `Order placed! ${shoe.brand} ${shoe.name} size ${size} — Order #${order.orderId}`,
    });
  },
  {
    name: "select_and_order_shoe",
    description: "Place an order for a specific running shoe. REQUIRES human approval.",
    schema: z.object({
      shoe_id: z.string().describe("The shoe product ID from the catalog"),
      size: z.number().describe("US shoe size"),
      customer_note: z.string().optional().describe("Optional note from the customer"),
    }),
  }
);

const allTools = [searchShoesCatalog, selectAndOrderShoe];

// ─────────────────────────────────────────────────────────────────────────────
// 4. LLM
// ─────────────────────────────────────────────────────────────────────────────

const apiKey = process.env.ANTHROPIC_API_KEY;
if (!apiKey || apiKey.startsWith('sk-ant-your-')) {
  throw new Error(
    'ANTHROPIC_API_KEY is not configured. Set it in .env.local and restart the server.'
  );
}

const llm = new ChatAnthropic({
  model: "claude-sonnet-4-20250514",
  temperature: 0.3,
  anthropicApiKey: apiKey
}).bindTools(allTools);

// ─────────────────────────────────────────────────────────────────────────────
// 5. SYSTEM PROMPT
// ─────────────────────────────────────────────────────────────────────────────

const SYSTEM_PROMPT = `You are a friendly and knowledgeable running shoe advisor for an online store called "Stride".

Your job:
1. Ask the user about their running needs (terrain, distance, cushioning preference, budget, shoe size).
2. Use the search_shoes_catalog tool to find matching shoes from our current inventory.
3. After the search results come back, the user will be shown an interactive selection card with the shoes. DO NOT list the shoes yourself — the UI handles that. Just say something brief like "Here are the options I found for you!" and let the card do the work.
4. When the user picks a shoe and size from the card, use select_and_order_shoe with their exact selection.
5. The order will require a final confirmation from the user before it goes through.
6. After a successful order, confirm the details and wish them happy running!

Important:
- Always search the catalog first — never guess what's in stock.
- If no shoes match, suggest broadening the criteria.
- After calling search_shoes_catalog, keep your text response SHORT — the interactive card will show the shoes.
- Be enthusiastic about running but not pushy about upselling.`;

// ─────────────────────────────────────────────────────────────────────────────
// 6. GRAPH NODES
// ─────────────────────────────────────────────────────────────────────────────

// Agent node — calls the LLM
const agentNode = async (state: typeof AgentState.State) => {
  const response = await llm.invoke([
    new SystemMessage(SYSTEM_PROMPT),
    ...state.messages,
  ]);
  return { messages: [response] };
};

// ─────────────────────────────────────────────────────────────────────────────
// BROWSE HITL — fires AFTER search_shoes_catalog returns results
// Shows an interactive card with all matching shoes for the user to pick from.
// ─────────────────────────────────────────────────────────────────────────────
const browseHitlNode = async (state: typeof AgentState.State) => {
  // Find the most recent ToolMessage from search_shoes_catalog
  const catalogMsg = [...state.messages].reverse().find(
    (m) => (m as any).name === "search_shoes_catalog" && typeof m.content === "string"
  );

  if (!catalogMsg) return {};

  let shoes: any[] = [];
  try {
    const parsed = JSON.parse(catalogMsg.content as string);
    shoes = parsed.shoes || [];
  } catch {
    return {};
  }

  if (shoes.length === 0) return {};

  // ═══ INTERRUPT: Show the browse card ═══
  const userSelection = interrupt({
    type: "browse_shoes",
    prompt: "Here are the shoes that match your criteria. Pick one to try!",
    shoes: shoes.map((s: any) => ({
      id: s.id,
      name: s.name,
      brand: s.brand,
      price: s.price,
      sizes: s.sizes,
      terrain: s.terrain,
      cushioning: s.cushioning,
      stock: s.stock,
      description: s.description,
    })),
  });

  // After resume — user either selected a shoe or skipped
  if (userSelection.type === "select" && userSelection.shoe && userSelection.size) {
    // Inject the user's choice as a HumanMessage so the agent knows what they picked
    return {
      messages: [
        new HumanMessage(
          `I'd like to order the ${userSelection.shoe.brand} ${userSelection.shoe.name} in size ${userSelection.size}.`
        ),
      ],
    };
  }

  if (userSelection.type === "reject") {
    return {
      messages: [
        new HumanMessage(
          `None of these work for me. Can you suggest something different?`
        ),
      ],
    };
  }

  return {};
};

// ─────────────────────────────────────────────────────────────────────────────
// CONFIRM HITL — fires BEFORE select_and_order_shoe executes
// Shows a confirmation card with the final shoe, size, and price.
// ─────────────────────────────────────────────────────────────────────────────
const confirmHitlNode = async (state: typeof AgentState.State) => {
  const lastMsg = state.messages.at(-1) as any;
  const toolCalls = lastMsg?.tool_calls;
  if (!toolCalls?.length) return {};

  const orderCalls = toolCalls.filter((tc: any) => tc.name === "select_and_order_shoe");
  if (orderCalls.length === 0) return {};

  // Look up shoe details for the confirmation card
  const confirmations = orderCalls.map((tc: any) => {
    const shoe = SHOE_CATALOG.find((s) => s.id === tc.args.shoe_id);
    return {
      toolCallId: tc.id,
      toolName: tc.name,
      shoe: shoe
        ? { id: shoe.id, name: shoe.name, brand: shoe.brand, price: shoe.price }
        : { id: tc.args.shoe_id, name: "Unknown", brand: "Unknown", price: 0 },
      size: tc.args.size,
    };
  });

  // ═══ INTERRUPT: Show the confirm card ═══
  const decision = interrupt({
    type: "confirm_order",
    prompt: "Please confirm your order:",
    orders: confirmations,
  });

  // After resume — user either confirmed or cancelled
  if (decision.type === "confirm") {
    // Let the tool calls through — return nothing, the router sends to tools
    return { pendingRejection: false };
  }

  // Cancelled — create artificial ToolMessages for the rejected calls
  const rejectionMessages = orderCalls.map((tc: any) =>
    new ToolMessage({
      content: "User cancelled this order.",
      tool_call_id: tc.id,
    })
  );

  return {
    messages: rejectionMessages,
    pendingRejection: true,
  };
};

// ─────────────────────────────────────────────────────────────────────────────
// 7. GRAPH WIRING
// ─────────────────────────────────────────────────────────────────────────────

// New topology:
//
//   START → agent → [afterAgentRouter]
//                     ├─ "tools"  (search_shoes_catalog) → tools → [afterToolsRouter]
//                     │                                              ├─ "browse_hitl" → browse_hitl → agent
//                     │                                              └─ "agent"       → agent
//                     ├─ "confirm_hitl" (select_and_order_shoe)  → confirm_hitl → [afterConfirmRouter]
//                     │                                                            ├─ "tools" → tools
//                     │                                                            └─ "agent" → agent
//                     └─ END (no tool calls)

function afterAgentRouter(state: typeof AgentState.State): string {
  const lastMsg = state.messages.at(-1) as any;
  const toolCalls = lastMsg?.tool_calls;
  if (!toolCalls?.length) return END;

  // If the agent wants to place an order → confirm HITL first
  const hasOrderCall = toolCalls.some((tc: any) => tc.name === "select_and_order_shoe");
  if (hasOrderCall) return "confirm_hitl";

  // Any other tool call (like search_shoes_catalog) → execute immediately
  return "tools";
}

function afterToolsRouter(state: typeof AgentState.State): string {
  // Check if the most recent tool result is from search_shoes_catalog
  const lastMsg = state.messages.at(-1) as any;
  if (lastMsg?.name === "search_shoes_catalog") {
    // Route to browse HITL to show the shoe selection card
    return "browse_hitl";
  }
  // For any other tool result, go back to agent
  return "agent";
}

function afterConfirmRouter(state: typeof AgentState.State): string {
  if (state.pendingRejection) return "agent";
  return "tools";
}

const workflow = new StateGraph(AgentState)
  .addNode("agent", agentNode)
  .addNode("tools", new ToolNode(allTools))
  .addNode("browse_hitl", browseHitlNode)
  .addNode("confirm_hitl", confirmHitlNode)
  .addEdge(START, "agent")
  .addConditionalEdges("agent", afterAgentRouter, ["tools", "confirm_hitl", END])
  .addConditionalEdges("tools", afterToolsRouter, ["browse_hitl", "agent"])
  .addConditionalEdges("confirm_hitl", afterConfirmRouter, ["tools", "agent"])
  .addEdge("browse_hitl", "agent");

// ─────────────────────────────────────────────────────────────────────────────
// 8. COMPILE & EXPORT
// ─────────────────────────────────────────────────────────────────────────────

const checkpointer = new MemorySaver();
export const graph = workflow.compile({ checkpointer });
