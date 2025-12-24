import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

// Create a dynamic collection
export const createCollection = mutation({
  args: {
    name: v.string(),
    instructionId: v.id("instructions"),
    schema: v.array(
      v.object({
        field: v.string(),
        type: v.string(),
        required: v.boolean(),
        description: v.optional(v.string()),
      })
    ),
  },
  handler: async (ctx, args) => {
    // Check if collection already exists
    const existing = await ctx.db
      .query("collections")
      .withIndex("by_name", (q) => q.eq("name", args.name))
      .first();

    if (existing) {
      throw new Error(`Collection ${args.name} already exists`);
    }

    const now = Date.now();
    return ctx.db.insert("collections", {
      name: args.name,
      instructionId: args.instructionId,
      schema: args.schema,
      documentCount: 0,
      createdAt: now,
      updatedAt: now,
    });
  },
});

// Get collection by name
export const getCollection = query({
  args: { name: v.string() },
  handler: async (ctx, args) => {
    return ctx.db
      .query("collections")
      .withIndex("by_name", (q) => q.eq("name", args.name))
      .first();
  },
});

// List all collections
export const listCollections = query({
  handler: async (ctx) => {
    return ctx.db.query("collections").order("desc").collect();
  },
});

// Insert data into a collection
export const insertData = mutation({
  args: {
    collectionName: v.string(),
    instructionId: v.id("instructions"),
    agentId: v.optional(v.id("agents")),
    content: v.any(),
    sourceUrl: v.optional(v.string()),
    sourceScreenshot: v.optional(v.string()),
    confidence: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    // Get collection
    const collection = await ctx.db
      .query("collections")
      .withIndex("by_name", (q) => q.eq("name", args.collectionName))
      .first();

    if (!collection) {
      throw new Error(`Collection ${args.collectionName} not found`);
    }

    const now = Date.now();

    // Insert the data
    const dataId = await ctx.db.insert("data", {
      collectionName: args.collectionName,
      instructionId: args.instructionId,
      agentId: args.agentId,
      content: args.content,
      extractedAt: now,
      sourceUrl: args.sourceUrl,
      sourceScreenshot: args.sourceScreenshot,
      verified: false,
    });

    // Update document count
    await ctx.db.patch(collection._id, {
      documentCount: collection.documentCount + 1,
      updatedAt: now,
    });

    // Add to verification queue if confidence is provided
    if (args.confidence !== undefined) {
      await ctx.db.insert("verificationQueue", {
        dataId,
        instructionId: args.instructionId,
        agentId: args.agentId,
        extractedData: args.content,
        confidence: args.confidence,
        screenshot: args.sourceScreenshot,
        status: "pending",
        createdAt: now,
      });
    }

    return dataId;
  },
});

// Query data from a collection
export const queryCollection = query({
  args: {
    collectionName: v.string(),
    limit: v.optional(v.number()),
    verifiedOnly: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    let query = ctx.db
      .query("data")
      .withIndex("by_collection", (q) => q.eq("collectionName", args.collectionName))
      .order("desc");

    const results = await query.take(args.limit || 100);

    if (args.verifiedOnly) {
      return results.filter((r) => r.verified === true);
    }

    return results;
  },
});

// Subscribe to collection data (real-time)
export const subscribeToCollection = query({
  args: {
    collectionName: v.string(),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    return ctx.db
      .query("data")
      .withIndex("by_collection", (q) => q.eq("collectionName", args.collectionName))
      .order("desc")
      .take(args.limit || 50);
  },
});

// Get unverified data for a collection
export const getUnverifiedData = query({
  args: { collectionName: v.string() },
  handler: async (ctx, args) => {
    return ctx.db
      .query("data")
      .withIndex("by_unverified", (q) =>
        q.eq("collectionName", args.collectionName).eq("verified", false)
      )
      .collect();
  },
});

// Verify data
export const verifyData = mutation({
  args: {
    id: v.id("data"),
    verified: v.boolean(),
    correctedContent: v.optional(v.any()),
  },
  handler: async (ctx, args) => {
    const updates: Record<string, unknown> = {
      verified: args.verified,
      verifiedAt: Date.now(),
    };

    if (args.correctedContent !== undefined) {
      updates.content = args.correctedContent;
    }

    await ctx.db.patch(args.id, updates);

    // Update verification queue
    const queueItem = await ctx.db
      .query("verificationQueue")
      .filter((q) => q.eq(q.field("dataId"), args.id))
      .first();

    if (queueItem) {
      await ctx.db.patch(queueItem._id, {
        status: args.correctedContent ? "corrected" : args.verified ? "approved" : "rejected",
        reviewedAt: Date.now(),
      });
    }
  },
});

// Delete data
export const deleteData = mutation({
  args: { id: v.id("data") },
  handler: async (ctx, args) => {
    const data = await ctx.db.get(args.id);
    if (!data) return;

    // Update collection count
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

    await ctx.db.delete(args.id);
  },
});
