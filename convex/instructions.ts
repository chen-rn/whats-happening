import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

// Create a new instruction
export const create = mutation({
  args: {
    naturalLanguage: v.string(),
    name: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    return ctx.db.insert("instructions", {
      naturalLanguage: args.naturalLanguage,
      name: args.name,
      status: "draft",
      createdAt: now,
      updatedAt: now,
      runCount: 0,
    });
  },
});

// Get all instructions
export const list = query({
  handler: async (ctx) => {
    return ctx.db.query("instructions").order("desc").collect();
  },
});

// Get a single instruction
export const get = query({
  args: { id: v.id("instructions") },
  handler: async (ctx, args) => {
    return ctx.db.get(args.id);
  },
});

// Update instruction status
export const updateStatus = mutation({
  args: {
    id: v.id("instructions"),
    status: v.union(
      v.literal("draft"),
      v.literal("parsing"),
      v.literal("teaching"),
      v.literal("ready"),
      v.literal("active"),
      v.literal("paused"),
      v.literal("error")
    ),
    errorMessage: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      status: args.status,
      errorMessage: args.errorMessage,
      updatedAt: Date.now(),
    });
  },
});

// Update parsed instruction (from AI)
export const updateParsed = mutation({
  args: {
    id: v.id("instructions"),
    parsed: v.object({
      target: v.object({
        type: v.union(
          v.literal("application"),
          v.literal("website"),
          v.literal("system")
        ),
        identifier: v.string(),
        context: v.optional(v.string()),
      }),
      triggers: v.array(
        v.object({
          type: v.union(
            v.literal("continuous"),
            v.literal("scheduled"),
            v.literal("on_change"),
            v.literal("manual")
          ),
          config: v.any(),
        })
      ),
      extractionRules: v.array(
        v.object({
          field: v.string(),
          description: v.string(),
          type: v.string(),
          required: v.boolean(),
        })
      ),
      actions: v.optional(v.array(v.any())),
    }),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      parsed: args.parsed,
      status: "teaching",
      updatedAt: Date.now(),
    });
  },
});

// Update teaching progress
export const updateTeachingProgress = mutation({
  args: {
    id: v.id("instructions"),
    step: v.number(),
    complete: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      teachingStep: args.step,
      teachingComplete: args.complete,
      status: args.complete ? "ready" : "teaching",
      updatedAt: Date.now(),
    });
  },
});

// Set generated schema
export const setGeneratedSchema = mutation({
  args: {
    id: v.id("instructions"),
    generatedSchema: v.object({
      collectionName: v.string(),
      fields: v.array(
        v.object({
          name: v.string(),
          type: v.string(),
          validator: v.optional(v.string()),
        })
      ),
    }),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      generatedSchema: args.generatedSchema,
      updatedAt: Date.now(),
    });
  },
});

// Delete instruction
export const remove = mutation({
  args: { id: v.id("instructions") },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
  },
});

// Increment run count
export const incrementRunCount = mutation({
  args: { id: v.id("instructions") },
  handler: async (ctx, args) => {
    const instruction = await ctx.db.get(args.id);
    if (!instruction) return;
    await ctx.db.patch(args.id, {
      runCount: instruction.runCount + 1,
      lastRunAt: Date.now(),
      updatedAt: Date.now(),
    });
  },
});
