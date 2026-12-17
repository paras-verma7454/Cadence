/**
 * Thrown when a requested record does not exist. API routes map it to a 404
 * instead of matching on the error message.
 */
export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotFoundError";
  }
}
