import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // User instructions - what to track
  instructions: defineTable({
    // User input
    naturalLanguage: v.string(),
    name: v.optional(v.string()),

    // Parsed structure (filled by AI)
    parsed: v.optional(
      v.object({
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
      })
    ),

    // Generated schema for data storage
    generatedSchema: v.optional(
      v.object({
        collectionName: v.string(),
        fields: v.array(
          v.object({
            name: v.string(),
            type: v.string(),
            validator: v.optional(v.string()),
          })
        ),
      })
    ),

    // Status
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

    // Teaching progress
    teachingStep: v.optional(v.number()),
    teachingComplete: v.optional(v.boolean()),

    // Metadata
    createdAt: v.number(),
    updatedAt: v.number(),
    lastRunAt: v.optional(v.number()),
    runCount: v.number(),
  }).index("by_status", ["status"]),

  // Active agents
  agents: defineTable({
    instructionId: v.id("instructions"),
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
    backendType: v.union(
      v.literal("claude"),
      v.literal("playwright"),
      v.literal("remote-vm")
    ),
    config: v.optional(v.any()),
    startedAt: v.optional(v.number()),
    lastHeartbeat: v.optional(v.number()),
    errorMessage: v.optional(v.string()),
    metrics: v.optional(
      v.object({
        screenshotCount: v.number(),
        actionsPerformed: v.number(),
        dataExtracted: v.number(),
        duration: v.number(),
      })
    ),
  })
    .index("by_instruction", ["instructionId"])
    .index("by_status", ["status"]),

  // Agent execution logs
  logs: defineTable({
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
    timestamp: v.number(),
  })
    .index("by_agent", ["agentId"])
    .index("by_agent_timestamp", ["agentId", "timestamp"]),

  // Dynamic collection registry
  collections: defineTable({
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
    documentCount: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_name", ["name"])
    .index("by_instruction", ["instructionId"]),

  // Generic data storage for dynamic collections
  data: defineTable({
    collectionName: v.string(),
    instructionId: v.id("instructions"),
    agentId: v.optional(v.id("agents")),
    content: v.any(),
    extractedAt: v.number(),
    sourceUrl: v.optional(v.string()),
    sourceScreenshot: v.optional(v.string()),
    metadata: v.optional(v.any()),
    // Verification status
    verified: v.optional(v.boolean()),
    verifiedAt: v.optional(v.number()),
  })
    .index("by_collection", ["collectionName"])
    .index("by_instruction", ["instructionId"])
    .index("by_extracted_at", ["collectionName", "extractedAt"])
    .index("by_unverified", ["collectionName", "verified"]),

  // User corrections for teaching the AI
  corrections: defineTable({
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
    createdAt: v.number(),
  }).index("by_instruction", ["instructionId"]),

  // Teaching sessions - user guiding AI to find things
  teachingSessions: defineTable({
    instructionId: v.id("instructions"),
    step: v.number(),
    question: v.string(),
    answerType: v.union(
      v.literal("click"),
      v.literal("confirm"),
      v.literal("text"),
      v.literal("select")
    ),
    answer: v.optional(v.any()),
    screenshot: v.optional(v.string()),
    coordinates: v.optional(
      v.object({
        x: v.number(),
        y: v.number(),
      })
    ),
    completed: v.boolean(),
    createdAt: v.number(),
  })
    .index("by_instruction", ["instructionId"])
    .index("by_instruction_step", ["instructionId", "step"]),

  // Verification queue - data waiting for user approval
  verificationQueue: defineTable({
    dataId: v.id("data"),
    instructionId: v.id("instructions"),
    agentId: v.optional(v.id("agents")),
    extractedData: v.any(),
    confidence: v.number(),
    screenshot: v.optional(v.string()),
    status: v.union(
      v.literal("pending"),
      v.literal("approved"),
      v.literal("rejected"),
      v.literal("corrected")
    ),
    createdAt: v.number(),
    reviewedAt: v.optional(v.number()),
  })
    .index("by_status", ["status"])
    .index("by_instruction", ["instructionId"]),
});
