import { HTTP_STATUS } from "@/server/constants/httpStatus";

export class AppError extends Error {
  constructor(message, { httpStatus, code, details } = {}) {
    super(message);
    this.name = this.constructor.name;
    this.httpStatus = httpStatus ?? HTTP_STATUS.INTERNAL_ERROR;
    this.code = code ?? "INTERNAL_ERROR";
    this.details = details ?? [];
  }
}

export class ValidationError extends AppError {
  constructor(message = "Validation failed", details = []) {
    super(message, {
      httpStatus: HTTP_STATUS.BAD_REQUEST,
      code: "VALIDATION_ERROR",
      details,
    });
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required") {
    super(message, { httpStatus: HTTP_STATUS.UNAUTHORIZED, code: "UNAUTHORIZED" });
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "You do not have permission to perform this action") {
    super(message, { httpStatus: HTTP_STATUS.FORBIDDEN, code: "FORBIDDEN" });
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Resource not found") {
    super(message, { httpStatus: HTTP_STATUS.NOT_FOUND, code: "NOT_FOUND" });
  }
}

export class ConflictError extends AppError {
  constructor(message = "Request conflicts with current state", code = "CONFLICT") {
    super(message, { httpStatus: HTTP_STATUS.CONFLICT, code });
  }
}

export class TooManyRequestsError extends AppError {
  constructor(
    message = "Too many attempts, please try again later",
    code = "TOO_MANY_REQUESTS"
  ) {
    super(message, { httpStatus: HTTP_STATUS.TOO_MANY_REQUESTS, code });
  }
}
