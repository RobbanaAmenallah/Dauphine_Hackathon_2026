/** The child's own session (identifier + 4-digit code), kept apart from the parent/teacher session. */
const KEY = "edu_child_token";

export function getChildToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(KEY);
}

export function setChildToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) localStorage.setItem(KEY, token);
  else localStorage.removeItem(KEY);
}
