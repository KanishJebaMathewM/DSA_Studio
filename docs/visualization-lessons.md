# Contribute a visualization lesson

A trace lesson is an algorithm that turns bounded input into steps. Add it to
the registry and the existing Visualization Lab and topic pages will use the
same player to show those steps.

## Add the lesson

1. Pick an existing topic `slug` from
   [`src/data/dsa-topics.ts`](../src/data/dsa-topics.ts).
2. Write a pure `trace(raw): TraceStep[]` function alongside the other
   [trace generators](../src/lib/visualizations/trace-steps.ts). Emit a
   `title`, `message`, one-based pseudocode `line` and `lanes` for each
   step. Return at least one step for every valid input; reject invalid inputs
   with `invalid(message)`. Use `frame()` and `lane()` for snapshots; do
   not mutate old steps.
3. Add one entry to [`TRACE_VISUALIZATIONS`](../src/lib/visualizations/trace-registry.ts):
   - **Identity:** a globally unique `id`, the existing `topicSlug`, and a `name`.
   - **Input:** a valid default string in `input`, its bounds and format in
     `hint`, and your generator in `trace`.
   - **Teaching:** a `description`, an `insight`, a `code` array in
     pseudocode order, `time` (worst case), `space`, and a Wikipedia article
     suffix in `reference` (for example, `Euclidean_algorithm`).
4. The registry's `defineLesson()` builds the parsed default, theory and
   player hooks. `registry.ts` already includes these trace lessons; matching
   `topicSlug` is all you need for the topic page. For a lesson under
   `graphs`, `sorting`, or `trees`, update that topic’s exact count in
   [`tests/visualizations.test.mjs`](../tests/visualizations.test.mjs).

The registry rejects raw input over 200 characters. Your generator still needs
its own limits **before** tracing: bound the count and magnitude of values, or
the maximum size of any structure you build. Reuse parsers like `integers()`
(whole numbers from −999 to 999, with configurable item counts) and call
`invalid(message)` for lesson-specific invalid values. This gives the player a
useful input error rather than an exception. The default trace must have at
least three steps: it supplies the example walkthrough, which is tested
for a minimum of three steps.

## Example: the Euclidean algorithm

The existing `euclidean-gcd` lesson belongs to `math`. It accepts exactly two
integers, rejects `0, 0`, and defaults to `252, 105`. Its remainder step
passes `2` to `frame()`, which highlights the second entry in `code`.
The last step reports the result as a `GCD` fact.

Adapt this test for your lesson. Put it in
[`tests/visualizations.test.mjs`](../tests/visualizations.test.mjs), above
the summary, where `test`, `assert`, and the registry helpers are already
available. It checks the default-input round trip, active line and known result:

```js
test("The GCD lesson traces its default input correctly", () => {
  const lesson = getVisualization("euclidean-gcd");
  assert.equal(lesson.kind, "trace");
  assert.ok(getVisualizationsForTopic("math").includes(lesson));
  assert.equal(lesson.parseInput("0, 0").ok, false);

  const parsed = lesson.parseInput(lesson.defaultValueText);
  assert.equal(parsed.ok, true);
  const steps = lesson.generateSteps(parsed.input);
  assert.deepEqual(steps, lesson.generateSteps(lesson.defaultInput));
  assert.equal(steps[1].line, 2);
  assert.deepEqual(steps.at(-1).facts, [{ label: "GCD", value: 21 }]);
});
```

## Verify the lesson

From a clean checkout on Node.js 22.12 or newer:

```bash
npm ci
node --experimental-strip-types tests/visualizations.test.mjs
npm test
npm run build
```

Use `npm run dev` to view the lesson at `/visualizations/<id>` and verify
that choosing a step highlights the right pseudocode line.
