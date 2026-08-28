import { ValidationError } from "@/server/errors/AppError";

export function validateQuery(request, schema) {
  const url = new URL(request.url);
  const params = Object.fromEntries(url.searchParams.entries());
  const parsed = schema.safeParse(params);
  if (!parsed.success) {
    throw new ValidationError("Invalid query parameters", parsed.error.issues);
  }
  return parsed.data;
}
