// ─────────────────────────────────────────────────────────────────────────────
// lib/agent-graph-vai.ts
// Tools for the Vercel AI SDK HITL route (/api/chat-lg-vai).
//
// HITL mechanism: tools WITHOUT `execute` pause the stream.
// The client renders a UI card and calls addToolResult() to resume.
//
// Two HITL tools:
//   1. present_shoe_options — after catalog search, user picks shoe + size
//   2. confirm_order        — before placing order, user confirms
// ─────────────────────────────────────────────────────────────────────────────

import { tool } from "ai";
import { z } from "zod";

// ─────────────────────────────────────────────────────────────────────────────
// 1. MOCK DATABASE
// ─────────────────────────────────────────────────────────────────────────────

export interface ShoeRecord {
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

export const SHOE_CATALOG: ShoeRecord[] = [
  {
    id: "nike-pegasus-41",
    name: "Air Zoom Pegasus 41",
    brand: "Nike",
    price: 130,
    sizes: [8, 8.5, 9, 9.5, 10, 10.5, 11],
    terrain: "Road",
    cushioning: "Moderate",
    stock: 23,
    description:
      "Versatile daily trainer with responsive React foam and Zoom Air unit in the forefoot.",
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
    description:
      "Premium cushioned road shoe with PureGEL technology and FF BLAST PLUS ECO midsole.",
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
    description:
      "Lightweight max-cushion shoe with improved PEBA-based foam and breathable mesh upper.",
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
    description:
      "Smooth and soft ride with DNA LOFT v2 cushioning for everyday road running.",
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
    description:
      "Aggressive trail shoe with deep lugs for soft terrain grip and Contagrip MA outsole.",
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
    description:
      "Versatile trail runner with React foam and a rock plate for rough terrain protection.",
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
    description:
      "Plush long-distance road shoe with Fresh Foam X midsole and Hypoknit upper.",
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
    description:
      "Iconic boost-cushioned shoe made with 70% recycled content and Light BOOST midsole.",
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
    if (
      filters.terrain &&
      shoe.terrain.toLowerCase() !== filters.terrain.toLowerCase()
    )
      return false;
    if (
      filters.cushioning &&
      shoe.cushioning.toLowerCase() !== filters.cushioning.toLowerCase()
    )
      return false;
    if (filters.maxPrice && shoe.price > filters.maxPrice) return false;
    if (filters.minSize && !shoe.sizes.some((s) => s >= filters.minSize!))
      return false;
    if (filters.maxSize && !shoe.sizes.some((s) => s <= filters.maxSize!))
      return false;
    if (shoe.stock === 0) return false;
    return true;
  });
}

async function placeOrder(
  shoeId: string,
  size: number
): Promise<{ orderId: string; status: string }> {
  await new Promise((r) => setTimeout(r, 150));
  return {
    orderId: `ORD-${Date.now().toString(36).toUpperCase()}`,
    status: "confirmed",
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. TOOL DEFINITIONS
// ─────────────────────────────────────────────────────────────────────────────

// Shared shoe schema used across HITL tools
const shoeOptionSchema = z.object({
  id: z.string(),
  name: z.string(),
  brand: z.string(),
  price: z.number(),
  sizes: z.array(z.number()),
  terrain: z.string(),
  cushioning: z.string(),
  stock: z.number(),
});

// ── Auto tool: search the catalog ──────────────────────────────────────────
const searchShoesCatalog = tool({
  description:
    "Search the store's running shoe catalog. Returns shoes currently in stock.",
  inputSchema: z.object({
    terrain: z
      .enum(["road", "trail"])
      .optional()
      .describe("Running surface type"),
    cushioning: z
      .enum(["moderate", "maximum", "firm"])
      .optional()
      .describe("Cushioning preference"),
    max_price: z.number().optional().describe("Maximum price in USD"),
    size: z.number().optional().describe("US shoe size"),
  }),
  execute: async ({ terrain, cushioning, max_price, size }) => {
    const results = await queryShoesByPreference({
      terrain: terrain ?? undefined,
      cushioning: cushioning ?? undefined,
      maxPrice: max_price ?? undefined,
      minSize: size ?? undefined,
      maxSize: size ?? undefined,
    });
    if (results.length === 0) {
      return { found: 0, shoes: [], message: "No shoes match the criteria." };
    }
    return {
      found: results.length,
      shoes: results.map((s) => ({
        id: s.id,
        name: s.name,
        brand: s.brand,
        price: s.price,
        sizes: s.sizes,
        terrain: s.terrain,
        cushioning: s.cushioning,
        stock: s.stock,
      })),
    };
  },
});

// ── HITL tool 1: show shoe selection card ──────────────────────────────────
// No `execute` → AI SDK pauses here. Client renders the card and calls
// addToolResult({ toolCallId, result: { type: 'select', shoe, size } | { type: 'reject' } })
const presentShoeOptions = tool({
  description:
    "Show an interactive shoe selection card to the user. Always call this after search_shoes_catalog returns results — do NOT list shoes in text.",
  inputSchema: z.object({
    shoes: z.array(shoeOptionSchema).describe("Shoes to display"),
    prompt: z
      .string()
      .describe("Short message shown above the card, e.g. 'Here's what I found!'"),
  }),
});

// ── HITL tool 2: confirm order card ────────────────────────────────────────
// No `execute` → AI SDK pauses here. Client renders confirmation and calls
// addToolResult({ toolCallId, result: { confirmed: true | false } })
const confirmOrder = tool({
  description:
    "Show an order confirmation card to the user before placing the order. Always call this before place_order.",
  inputSchema: z.object({
    shoe: z.object({
      id: z.string(),
      name: z.string(),
      brand: z.string(),
      price: z.number(),
    }),
    size: z.number(),
    prompt: z.string().optional().describe("Optional confirmation message"),
  }),
});

// ── Auto tool: place the order ─────────────────────────────────────────────
const placeOrderTool = tool({
  description:
    "Place the shoe order. Only call this AFTER the user confirmed via confirm_order.",
  inputSchema: z.object({
    shoe_id: z.string().describe("Product ID from the catalog"),
    size: z.number().describe("US shoe size"),
  }),
  execute: async ({ shoe_id, size }) => {
    const shoe = SHOE_CATALOG.find((s) => s.id === shoe_id);
    if (!shoe) return { success: false, error: "Shoe not found." };
    if (!shoe.sizes.includes(size) || shoe.stock === 0)
      return { success: false, error: "Size not available or out of stock." };
    const order = await placeOrder(shoe_id, size);
    return {
      success: true,
      order_id: order.orderId,
      shoe: `${shoe.brand} ${shoe.name}`,
      size,
      price: shoe.price,
      message: `Order placed! ${shoe.brand} ${shoe.name} size ${size} — Order #${order.orderId}`,
    };
  },
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. EXPORTS
// ─────────────────────────────────────────────────────────────────────────────

export const vaiTools = {
  search_shoes_catalog: searchShoesCatalog,
  present_shoe_options: presentShoeOptions,
  confirm_order: confirmOrder,
  place_order: placeOrderTool,
};

export const SYSTEM_PROMPT = `You are a friendly and knowledgeable running shoe advisor for an online store called "Stride".

Your workflow — follow these steps in order:
1. Ask the user about their running needs: terrain (road/trail), cushioning preference, budget, and shoe size.
2. Call search_shoes_catalog with their criteria.
3. Immediately after the search result, call present_shoe_options with the shoes returned. DO NOT list shoes in text — the interactive card handles that. Just say something brief like "Here are the options I found!"
4. After the user picks a shoe (you'll receive their selection as the tool result), call confirm_order with the shoe and size they chose.
5. After the user confirms (tool result: { confirmed: true }), call place_order to complete the purchase.
6. If the user cancels (tool result: { confirmed: false }), acknowledge politely and ask if they'd like to choose a different shoe.

Important rules:
- ALWAYS call present_shoe_options after a catalog search — never list shoes in prose.
- ALWAYS call confirm_order before calling place_order.
- Keep your text responses brief after tool calls; the UI cards do the heavy lifting.
- If search returns no results, suggest broadening the criteria.
- Be enthusiastic about running but not pushy.`;
