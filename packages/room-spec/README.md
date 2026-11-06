# @sim/room-spec

`room-spec.schema.json` is the single source of truth for the `RoomSpec` contract.

- `fixtures/valid` must pass both JSON Schema and the API's Pydantic model.
- `fixtures/invalid` must fail both.
- `fixtures/semantic-invalid` passes JSON Schema but fails the cross-field rules enforced in Pydantic
  (unique ids, openings referencing existing walls and fitting inside them).

The API test suite (`apps/api/tests/contract`) checks the Pydantic model against these fixtures.
