// Reject malformed input before constructing an HTTP header. Groq verifies credentials.
export function isGroqKey(value: string) {
  return /^gsk_[A-Za-z0-9_-]{1,252}$/.test(value);
}
