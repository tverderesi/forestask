import assert from "node:assert/strict";
import test from "node:test";
import { graphql, validateSchema } from "graphql";
import { schema } from "./index";

test("the production GraphQL schema validates and executes a query without a database", async () => {
  assert.deepEqual(validateSchema(schema), []);

  const result = await graphql({ schema, source: "query { __typename }" });

  assert.equal(result.errors, undefined);
  assert.equal(result.data?.__typename, "Query");
});

test("the legacy schema has no password field on user output", () => {
  const user = schema.getType("User");
  assert.ok(user && "getFields" in user);
  assert.equal(Object.prototype.hasOwnProperty.call(user.getFields(), "password"), false);
});
