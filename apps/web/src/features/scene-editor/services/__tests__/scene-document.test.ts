import { describe, expect, it } from "vitest";

import { fromApiScene } from "../scene-document";

describe("fromApiScene", () => {
  it("fills missing lists", () => {
    expect(fromApiScene({})).toEqual({ devices: [], cables: [] });
  });

  it("drops null optics and keeps the rest", () => {
    expect(
      fromApiScene({
        devices: [
          { id: "C1", catalogId: "cam", position: [1, 2, 3], rotation: [10, 20, 0], fov: null },
        ],
        cables: [
          {
            id: "K1",
            from: "C1",
            to: "R1",
            path: [
              [0, 0, 0],
              [1, 0, 0],
            ],
          },
        ],
      }),
    ).toEqual({
      devices: [{ id: "C1", catalogId: "cam", position: [1, 2, 3], rotation: [10, 20, 0] }],
      cables: [
        {
          id: "K1",
          from: "C1",
          to: "R1",
          path: [
            [0, 0, 0],
            [1, 0, 0],
          ],
        },
      ],
    });
  });
});
