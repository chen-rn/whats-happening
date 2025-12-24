import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

// Create a new agent
export const create = mutation({
  args: {
    instructionId: v.id("instructions"),
    backendType: v.union(
      v.literal("claude"),
      v.literal("playwright"),
      v.literal("remote-vm")
    ),
    config: v.optional(v.any()),
  },
  handler: async (ctx, args) => {
    return ctx.db.insert("agents", {
      instructionId: args.instructionId,
      status: "pending",
      backendType: args.backendType,
      config: args.config,
    });
  },
});

// Get agent by ID with real-time logs
export const get = query({
  args: { id: v.id("agents") },
  handler: async (ctx, args) => {
    const agent = await ctx.db.get(args.id);
    if (!agent) return null;

    // Get recent logs
    const recentLogs = await ctx.db
      .query("logs")
      .withIndex("by_agent_timestamp", (q) => q.eq("agentId", args.id))
      .order("desc")
      .take(50);

    return {
      ...agent,
      recentLogs: recentLogs.reverse(),
    };
  },
});

// List agents by instruction
export const listByInstruction = query({
  args: { instructionId: v.id("instructions") },
  handler: async (ctx, args) => {
    return ctx.db
      .query("agents")
      .withIndex("by_instruction", (q) => q.eq("instructionId", args.instructionId))
      .order("desc")
      .collect();
  },
});

// List all running agents
export const listRunning = query({
  handler: async (ctx) => {
    return ctx.db
      .query("agents")
      .withIndex("by_status", (q) => q.eq("status", "running"))
      .collect();
  },
});

// Update agent status
export const updateStatus = mutation({
  args: {
    id: v.id("agents"),
    status: v.union(
      v.literal("pending"),
      v.literal("starting"),
      v.literal("running"),
      v.literal("waiting_verification"),
      v.literal("paused"),
      v.literal("completing"),
      v.literal("completed"),
      v.literal("error"),
      v.literal("terminated")
    ),
    errorMessage: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const updates: Record<string, unknown> = { status: args.status };
    if (args.errorMessage) updates.errorMessage = args.errorMessage;
    if (args.status === "running") updates.startedAt = Date.now();
    await ctx.db.patch(args.id, updates);
  },
});

// Update agent heartbeat
export const heartbeat = mutation({
  args: { id: v.id("agents") },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      lastHeartbeat: Date.now(),
    });
  },
});

// Update agent metrics
export const updateMetrics = mutation({
  args: {
    id: v.id("agents"),
    metrics: v.object({
      screenshotCount: v.number(),
      actionsPerformed: v.number(),
      dataExtracted: v.number(),
      duration: v.number(),
    }),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      metrics: args.metrics,
    });
  },
});

// Log an event
export const log = mutation({
  args: {
    agentId: v.id("agents"),
    level: v.union(
      v.literal("debug"),
      v.literal("info"),
      v.literal("warn"),
      v.literal("error")
    ),
    message: v.string(),
    data: v.optional(v.any()),
    screenshot: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    return ctx.db.insert("logs", {
      agentId: args.agentId,
      level: args.level,
      message: args.message,
      data: args.data,
      screenshot: args.screenshot,
      timestamp: Date.now(),
    });
  },
});
