import { z } from "zod";

export const workspaceNameSchema = z
  .string()
  .trim()
  .min(2, "Use at least 2 characters.")
  .max(60, "Keep it under 60 characters.");

export const visibilitySchema = z.enum(["public", "private"]);

export const fileTypeSchema = z.enum(["file", "folder"]);

export const fileNameSchema = z
  .string()
  .trim()
  .min(1, "Give it a name.")
  .max(80, "Keep it under 80 characters.")
  .refine((value) => !/[\\/]/.test(value), "Names cannot contain slashes.")
  .refine((value) => value !== "." && value !== "..", "That name is not allowed.");

export const roleSchema = z.enum(["editor", "viewer"]);

export const requestMessageSchema = z
  .string()
  .trim()
  .max(280, "Keep the note under 280 characters.")
  .optional();

export const createWorkspaceSchema = z.object({
  name: workspaceNameSchema,
  visibility: visibilitySchema.default("private"),
});

export const updateWorkspaceSchema = z.object({
  name: workspaceNameSchema.optional(),
  visibility: visibilitySchema.optional(),
});

export const createFileSchema = z.object({
  name: fileNameSchema,
  type: fileTypeSchema,
  parentId: z.string().uuid().nullable().optional(),
});

export const updateFileSchema = z.object({
  name: fileNameSchema.optional(),
  parentId: z.string().uuid().nullable().optional(),
});

export const saveFileSchema = z.object({
  content: z.string().max(2_000_000, "This file is too large for the editor."),
});

export const joinRequestSchema = z.object({
  message: requestMessageSchema,
});

export const resolveRequestSchema = z.object({
  action: z.enum(["approve", "reject"]),
});

export const updateMemberSchema = z.object({
  role: roleSchema,
});
