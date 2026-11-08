import { render, type RenderOptions } from "@testing-library/react";
import type { ReactElement } from "react";
import { Provider } from "react-redux";
import { vi } from "vitest";

import { makeStore } from "@/store";

export function renderWithStore(ui: ReactElement, options?: RenderOptions) {
  const store = makeStore();
  return { store, ...render(<Provider store={store}>{ui}</Provider>, options) };
}

export interface FakeRoute {
  method?: string;
  path: string;
  status?: number;
  body: unknown;
}

export interface RecordedRequest {
  method: string;
  path: string;
  headers: Headers;
  body: unknown;
}

export function stubApi(routes: FakeRoute[]) {
  const requests: RecordedRequest[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init);
    const url = new URL(request.url);
    const path = url.pathname.replace(/^\/api\/v1/, "");
    const isJson = request.headers.get("content-type")?.includes("json") ?? false;
    const text = await request.text();
    requests.push({
      method: request.method,
      path,
      headers: request.headers,
      body: text ? (isJson ? (JSON.parse(text) as unknown) : text) : undefined,
    });
    const route = routes.find(
      (candidate) => candidate.path === path && (candidate.method ?? "GET") === request.method,
    );
    if (!route) return new Response(JSON.stringify({ code: "not_found" }), { status: 404 });
    return new Response(JSON.stringify(route.body), {
      status: route.status ?? 200,
      headers: { "Content-Type": "application/json" },
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  return { requests, fetchMock };
}
