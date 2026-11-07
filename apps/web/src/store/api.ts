import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";

import { env } from "@/shared/lib/env";

export const api = createApi({
  reducerPath: "api",
  tagTypes: ["Project", "Room"],
  baseQuery: fetchBaseQuery({
    baseUrl: env.apiUrl,
    prepareHeaders: (headers) => {
      headers.set("X-Owner-Id", env.ownerId);
      return headers;
    },
  }),
  endpoints: () => ({}),
});
