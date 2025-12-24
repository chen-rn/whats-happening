import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

// Get pending verification items
export const getPending = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    return ctx.db
      .query("verificationQueue")
      .withIndex("by_status", (q) => q.eq("status", "pending"))
      .order("desc")
      .take(args.limit || 50);
  },
});

// Get verification items by instruction
export const getByInstruction = query({
  args: {
    instructionId: v.id("instructions"),
    status: v.optional(
      v.union(
        v.literal("pending"),
        v.literal("approved"),
        v.literal("rejected"),
        v.literal("corrected")
      )
    ),
  },
  handler: async (ctx, args) => {
    let query = ctx.db
      .query("verificationQueue")
      .withIndex("by_instruction", (q) => q.eq("instructionId", args.instructionId));

    const results = await query.collect();

    if (args.status) {
      return results.filter((r) => r.status === args.status);
    }

    return results;
  },
});

// Approve a verification item
export const approve = mutation({
  args: { id: v.id("verificationQueue") },
  handler: async (ctx, args) => {
    const item = await ctx.db.get(args.id);
    if (!item) throw new Error("Verification item not found");

    // Update the queue item
    await ctx.db.patch(args.id, {
      status: "approved",
      reviewedAt: Date.now(),
    });

    // Update the data item
    await ctx.db.patch(item.dataId, {
      verified: true,
      verifiedAt: Date.now(),
    });
  },
});

// Reject a verification item
export const reject = mutation({
  args: { id: v.id("verificationQueue") },
  handler: async (ctx, args) => {
    const item = await ctx.db.get(args.id);
    if (!item) throw new Error("Verification item not found");

    // Update the queue item
    await ctx.db.patch(args.id, {
      status: "rejected",
      reviewedAt: Date.now(),
    });

    // Delete the data item
    await ctx.db.delete(item.dataId);

    // Update collection count
    const data = await ctx.db.get(item.dataId);
    if (data) {
      const collection = await ctx.db
        .query("collections")
        .withIndex("by_name", (q) => q.eq("name", data.collectionName))
        .first();

      if (collection) {
        await ctx.db.patch(collection._id, {
          documentCount: Math.max(0, collection.documentCount - 1),
          updatedAt: Date.now(),
        });
      }
    }
  },
});

// Correct a verification item
export const correct = mutation({
  args: {
    id: v.id("verificationQueue"),
    correctedData: v.any(),
  },
  handler: async (ctx, args) => {
    const item = await ctx.db.get(args.id);
    if (!item) throw new Error("Verification item not found");

    const now = Date.now();

    // Update the queue item
    await ctx.db.patch(args.id, {
      status: "corrected",
      reviewedAt: now,
    });

    // Update the data item with corrected content
    await ctx.db.patch(item.dataId, {
      content: args.correctedData,
      verified: true,
      verifiedAt: now,
    });

    // Store the correction for learning
    await ctx.db.insert("corrections", {
      instructionId: item.instructionId,
      dataId: item.dataId,
      type: "extraction_wrong",
      originalValue: item.extractedData,
      correctedValue: args.correctedData,
      screenshot: item.screenshot,
      createdAt: now,
    });
  },
});

// Get verification stats
export const getStats = query({
  args: { instructionId: v.optional(v.id("instructions")) },
  handler: async (ctx, args) => {
    let items;
    const instructionId = args.instructionId;
    if (instructionId) {
      items = await ctx.db
        .query("verificationQueue")
        .withIndex("by_instruction", (q) => q.eq("instructionId", instructionId))
        .collect();
    } else {
      items = await ctx.db.query("verificationQueue").collect();
    }

    return {
      total: items.length,
      pending: items.filter((i) => i.status === "pending").length,
      approved: items.filter((i) => i.status === "approved").length,
      rejected: items.filter((i) => i.status === "rejected").length,
      corrected: items.filter((i) => i.status === "corrected").length,
    };
  },
});
