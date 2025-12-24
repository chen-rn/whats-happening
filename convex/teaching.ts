import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

// Create a teaching step
export const createStep = mutation({
  args: {
    instructionId: v.id("instructions"),
    step: v.number(),
    question: v.string(),
    answerType: v.union(
      v.literal("click"),
      v.literal("confirm"),
      v.literal("text"),
      v.literal("select")
    ),
    screenshot: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    return ctx.db.insert("teachingSessions", {
      instructionId: args.instructionId,
      step: args.step,
      question: args.question,
      answerType: args.answerType,
      screenshot: args.screenshot,
      completed: false,
      createdAt: Date.now(),
    });
  },
});

// Get current teaching step for an instruction
export const getCurrentStep = query({
  args: { instructionId: v.id("instructions") },
  handler: async (ctx, args) => {
    const steps = await ctx.db
      .query("teachingSessions")
      .withIndex("by_instruction", (q) => q.eq("instructionId", args.instructionId))
      .order("desc")
      .collect();

    // Find first incomplete step
    const incompleteStep = steps
      .sort((a, b) => a.step - b.step)
      .find((s) => !s.completed);

    return incompleteStep || null;
  },
});

// Get all teaching steps for an instruction
export const getAllSteps = query({
  args: { instructionId: v.id("instructions") },
  handler: async (ctx, args) => {
    return ctx.db
      .query("teachingSessions")
      .withIndex("by_instruction", (q) => q.eq("instructionId", args.instructionId))
      .collect()
      .then((steps) => steps.sort((a, b) => a.step - b.step));
  },
});

// Answer a teaching step
export const answerStep = mutation({
  args: {
    id: v.id("teachingSessions"),
    answer: v.any(),
    coordinates: v.optional(
      v.object({
        x: v.number(),
        y: v.number(),
      })
    ),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      answer: args.answer,
      coordinates: args.coordinates,
      completed: true,
    });

    // Get the step to update instruction progress
    const step = await ctx.db.get(args.id);
    if (step) {
      const instruction = await ctx.db.get(step.instructionId);
      if (instruction) {
        await ctx.db.patch(step.instructionId, {
          teachingStep: step.step,
          updatedAt: Date.now(),
        });
      }
    }
  },
});

// Complete teaching for an instruction
export const completeTeaching = mutation({
  args: { instructionId: v.id("instructions") },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.instructionId, {
      teachingComplete: true,
      status: "ready",
      updatedAt: Date.now(),
    });
  },
});

// Get teaching progress
export const getProgress = query({
  args: { instructionId: v.id("instructions") },
  handler: async (ctx, args) => {
    const steps = await ctx.db
      .query("teachingSessions")
      .withIndex("by_instruction", (q) => q.eq("instructionId", args.instructionId))
      .collect();

    const completed = steps.filter((s) => s.completed).length;
    const total = steps.length;

    return {
      completed,
      total,
      percentage: total > 0 ? Math.round((completed / total) * 100) : 0,
      isComplete: completed === total && total > 0,
    };
  },
});

// Store a correction (for learning)
export const storeCorrection = mutation({
  args: {
    instructionId: v.id("instructions"),
    dataId: v.optional(v.id("data")),
    type: v.union(
      v.literal("extraction_wrong"),
      v.literal("extraction_missing"),
      v.literal("location_wrong"),
      v.literal("field_wrong")
    ),
    originalValue: v.optional(v.any()),
    correctedValue: v.optional(v.any()),
    context: v.optional(v.string()),
    screenshot: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    return ctx.db.insert("corrections", {
      instructionId: args.instructionId,
      dataId: args.dataId,
      type: args.type,
      originalValue: args.originalValue,
      correctedValue: args.correctedValue,
      context: args.context,
      screenshot: args.screenshot,
      createdAt: Date.now(),
    });
  },
});

// Get corrections for learning context
export const getCorrections = query({
  args: { instructionId: v.id("instructions") },
  handler: async (ctx, args) => {
    return ctx.db
      .query("corrections")
      .withIndex("by_instruction", (q) => q.eq("instructionId", args.instructionId))
      .order("desc")
      .collect();
  },
});
