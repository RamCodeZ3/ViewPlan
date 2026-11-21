import { Box3, Mesh, Raycaster, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import rectangle from "../../../room-spec/fixtures/valid/rectangular-room.json";
import triangle from "../../../room-spec/fixtures/valid/minimal-triangle.json";
import { buildRoom, disposeRoom, type RoomSpecLike } from "../index";

for (const [name, spec] of Object.entries({ rectangle, triangle })) {
  describe(name, () => {
    it("matches every wall's extended bounds in its local frame", () => {
      const room = buildRoom(spec as unknown as RoomSpecLike);
      for (const wall of spec.walls) {
        const mesh = room.getObjectByName(`wall:${wall.id}`);
        expect(mesh).toBeInstanceOf(Mesh);
        if (!(mesh instanceof Mesh)) throw new Error("Missing wall");
        mesh.geometry.computeBoundingBox();
        const box = mesh.geometry.boundingBox!;
        const half = ("thickness" in wall ? wall.thickness : 0.15) / 2;
        expect(box.min.x).toBeCloseTo(-half);
        expect(box.max.x).toBeCloseTo(
          Math.hypot(
            wall.end[0]! - wall.start[0]!,
            wall.end[1]! - wall.start[1]!,
          ) + half,
        );
        expect(box.min.y).toBeCloseTo(0);
        expect(box.max.y).toBeCloseTo(spec.dimensions.height);
        expect(box.min.z).toBeCloseTo(-half);
        expect(box.max.z).toBeCloseTo(half);
        expect(mesh.position.toArray()).toEqual([
          wall.start[0],
          0,
          wall.start[1],
        ]);
        expect(mesh.rotation.y).toBeCloseTo(
          -Math.atan2(
            wall.end[1]! - wall.start[1]!,
            wall.end[0]! - wall.start[0]!,
          ),
        );
      }
      disposeRoom(room);
    });

    it("uses the wall polygon for floor and ceiling", () => {
      const room = buildRoom(spec as unknown as RoomSpecLike);
      room.updateMatrixWorld(true);
      for (const kind of ["floor", "ceiling"]) {
        const mesh = room.getObjectByName(kind)!;
        const box = new Box3().setFromObject(mesh);
        expect(box.min.x).toBeCloseTo(0);
        expect(box.max.x).toBeCloseTo(spec.dimensions.width);
        expect(box.min.z).toBeCloseTo(0);
        expect(box.max.z).toBeCloseTo(spec.dimensions.length);
        expect(box.min.y).toBeCloseTo(
          kind === "floor" ? 0 : spec.dimensions.height,
        );
        expect(box.max.y).toBeCloseTo(box.min.y);
      }
      disposeRoom(room);
    });
  });
}

it("cuts every opening at exactly its specified bounds, through the entire wall", () => {
  const room = buildRoom(rectangle as unknown as RoomSpecLike);
  room.updateMatrixWorld(true);
  for (const opening of rectangle.openings) {
    const wall = room.getObjectByName(`wall:${opening.wall}`)!;
    const sill = opening.sill;
    if (!(wall instanceof Mesh)) throw new Error("Missing wall");
    const vertices = wall.geometry.getAttribute("position");
    const border: Vector3[] = [];
    for (let index = 0; index < vertices.count; index += 1) {
      const vertex = new Vector3().fromBufferAttribute(vertices, index);
      if (
        vertex.x >= opening.offset - 1e-6 &&
        vertex.x <= opening.offset + opening.width + 1e-6 &&
        vertex.y >= sill - 1e-6 &&
        vertex.y <= sill + opening.height + 1e-6
      )
        border.push(vertex);
    }
    const gap = new Box3().setFromPoints(border);
    expect(gap.min.x).toBeCloseTo(opening.offset);
    expect(gap.max.x).toBeCloseTo(opening.offset + opening.width);
    expect(gap.min.y).toBeCloseTo(sill);
    expect(gap.max.y).toBeCloseTo(sill + opening.height);
    const thickness = rectangle.walls.find(
      (candidate) => candidate.id === opening.wall,
    )!.thickness;
    expect(gap.min.z).toBeCloseTo(-thickness / 2);
    expect(gap.max.z).toBeCloseTo(thickness / 2);
    const epsilon = 0.001;
    const hit = (x: number, y: number, reverse = false) => {
      const start = wall.localToWorld(new Vector3(x, y, reverse ? -1 : 1));
      const end = wall.localToWorld(new Vector3(x, y, 0));
      return (
        new Raycaster(start, end.sub(start).normalize()).intersectObject(wall)
          .length > 0
      );
    };
    const centerX = opening.offset + opening.width / 2;
    const centerY = sill + opening.height / 2;
    for (const reverse of [false, true]) {
      expect(hit(opening.offset + epsilon, centerY, reverse)).toBe(false);
      expect(
        hit(opening.offset + opening.width - epsilon, centerY, reverse),
      ).toBe(false);
      expect(hit(centerX, sill + epsilon, reverse)).toBe(false);
      expect(hit(centerX, sill + opening.height - epsilon, reverse)).toBe(
        false,
      );
      expect(hit(opening.offset - epsilon, centerY, reverse)).toBe(true);
      expect(
        hit(opening.offset + opening.width + epsilon, centerY, reverse),
      ).toBe(true);
      expect(hit(centerX, sill + opening.height + epsilon, reverse)).toBe(true);
      if (sill > 0) expect(hit(centerX, sill - epsilon, reverse)).toBe(true);
    }
  }
  disposeRoom(room);
});

it.each(["table", "chair", "sofa", "bed", "cabinet", "unknown"])(
  "keeps %s furniture within its spec bounds",
  (type) => {
    const spec: RoomSpecLike = {
      ...(rectangle as unknown as RoomSpecLike),
      objects: [
        {
          id: "object",
          type,
          position: [2, 2],
          size: [1.2, 0.8, 1],
          rotation: 0,
        },
      ],
    };
    const room = buildRoom(spec);
    const object = room.getObjectByName("furniture:object")!;
    const bounds = new Box3().setFromObject(object);
    const size = bounds.getSize(new Vector3());
    expect(size.x).toBeCloseTo(1.2);
    expect(size.y).toBeCloseTo(1);
    expect(size.z).toBeCloseTo(0.8);
    expect(bounds.min.y).toBeCloseTo(0);
    disposeRoom(room);
  },
);
