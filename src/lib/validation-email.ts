/**
 * The one email format accepted by forms, API routes and models. It allows any
 * top-level domain (".quebec", ".info") and "+" aliases, and has no nested
 * quantifiers that could be abused to stall the server.
 */
export const EMAIL_PATTERN =
  /^[A-Za-z0-9._%+'-]+@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/;
