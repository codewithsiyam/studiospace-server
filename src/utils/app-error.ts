export class AppError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }

  static badRequest(message: string, code = "BAD_REQUEST", details?: unknown) {
    return new AppError(400, message, code, details);
  }
  static unauthorized(message = "You must be signed in to do this.") {
    return new AppError(401, message, "UNAUTHORIZED");
  }
  static forbidden(message = "You do not have permission to do this.") {
    return new AppError(403, message, "FORBIDDEN");
  }
  static notFound(message = "Resource not found.") {
    return new AppError(404, message, "NOT_FOUND");
  }
  static conflict(message: string, code = "CONFLICT") {
    return new AppError(409, message, code);
  }
}
