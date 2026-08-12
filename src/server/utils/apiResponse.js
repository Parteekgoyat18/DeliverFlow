import { HTTP_STATUS } from "@/server/constants/httpStatus";

export function successResponse(data, { status = HTTP_STATUS.OK, meta } = {}) {
  const body = { success: true, data };
  if (meta) body.meta = meta;
  return Response.json(body, { status });
}

export function errorResponse({ httpStatus, code, message, details = [] }) {
  return Response.json(
    { success: false, error: { code, message, details } },
    { status: httpStatus }
  );
}
