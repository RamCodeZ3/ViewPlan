import type { RoomSpec } from "@sim/api-client";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { expect, it } from "vitest";

import rectangular from "../../../../../../packages/room-spec/fixtures/valid/rectangular-room.json";
import { SpecTables } from "../components/spec-tables";

function ReviewForm() {
  const [draft, setDraft] = useState(rectangular as RoomSpec);
  return <SpecTables spec={draft} issues={[]} readOnly={false} onChange={setDraft} />;
}

it("keeps both floor coordinates when changing the furniture rotation", async () => {
  const user = userEvent.setup();
  render(<ReviewForm />);
  for (const [label, value] of [
    ["X obj1 (m)", "1"],
    ["Z obj1 (m)", "2.5"],
    ["rot obj1 (°)", "90"],
  ] as const) {
    const field = screen.getByLabelText(label);
    await user.clear(field);
    await user.type(field, value);
    await user.tab();
  }

  expect(screen.getByLabelText("X obj1 (m)")).toHaveValue("1.00");
  expect(screen.getByLabelText("Z obj1 (m)")).toHaveValue("2.50");
  expect(screen.getByLabelText("rot obj1 (°)")).toHaveValue("90");
});
