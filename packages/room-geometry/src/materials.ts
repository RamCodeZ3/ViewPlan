import { DoubleSide, MeshStandardMaterial } from "three";

export function roomMaterials() {
  return {
    wall: new MeshStandardMaterial({ color: 0xe3e0d8, roughness: 0.9 }),
    floor: new MeshStandardMaterial({
      color: 0xb8b3a8,
      roughness: 0.95,
      side: DoubleSide,
    }),
    ceiling: new MeshStandardMaterial({
      color: 0xe3e0d8,
      roughness: 0.9,
      side: DoubleSide,
    }),
    furniture: new MeshStandardMaterial({ color: 0x8c8170, roughness: 0.8 }),
  };
}
