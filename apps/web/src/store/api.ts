import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";

import { env } from "@/shared/lib/env";

export const api = createApi({
  reducerPath: "api",
  baseQuery: fetchBaseQuery({
    baseUrl: env.apiUrl,
    prepareHeaders: (headers) => {
      if (env.ownerId) headers.set("X-Owner-Id", env.ownerId);
      return headers;
    },
  }),
  endpoints: () => ({}),
});
