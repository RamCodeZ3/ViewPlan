export const env = {
  apiUrl: process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1",
  ownerId: process.env.NEXT_PUBLIC_OWNER_ID || "local-owner",
} as const;
