---
name: headroom
description: "Shape code for human working memory while writing, refactoring, or reviewing it: honest domain primitives, deep modules behind small interfaces, composed features, side effects at seams, tests through public behavior. Use when designing a module or interface, deciding where a seam or a piece of logic belongs, or reworking over-engineered code, and whenever the user says code is hard to follow, has too many layers, is getting huge, or asks to clean it up, even if they never mention architecture or cognitive load."
metadata:
  version: "1.0"
---

# headroom

Write code for human brains, not machines. Working memory holds roughly 4 chunks. When code forces a reader to hold more facts than that at once, the code is expensive even if it works. Headroom is the working memory a reader still has free, and each rule below is a way to leave some. Use this skill as a code-shaping standard while writing or refactoring, not as a report template.

Cognitive load comes in two kinds:

```txt
intrinsic   - from the problem itself; cannot be removed
extraneous  - from how the solution is presented; the author's fault
```

Target the extraneous kind. Uploading images, syncing state, and auth are real problems. A factory wrapping one implementation is not.

Familiarity is not simplicity. "I understand it" is no evidence: you wrote it. Judge every shape as a first-time reader holding it cold.

The working measure is fact-counting: at a call site, count the facts a reader must hold to trust the call (arguments, ordering, error modes, hidden state). Past ~4, restructure.

Treat these as judgment tools, not laws. The job is to solve the problem while keeping the code easy to understand, change, test, and delete.

One example, a photo-upload feature, runs through this file: the photo primitive, an uploadPhoto module, a feature composing capture -> upload -> post, storage and clock seams, tests through the public interface.

## Core model

```txt
primitive -> service/module -> feature -> ui/shell
```

A primitive is the honest domain thing (photo). A service/module does real work with primitives (uploadPhoto). A feature composes services into product behavior (post a photo). The ui/shell renders state and owns the real effects. Everything below the shell is the core.

Vocabulary, used precisely throughout:

- module: anything with an interface and an implementation. A function, class, package, feature slice, or backend area.
- interface: everything a caller must know to use the module correctly. The signature, plus invariants, ordering constraints, error modes, required configuration, performance expectations, and side effects. A good interface is small because it hides real behavior, not because it hides important facts.
- seam: a place where behavior can vary, be tested, or be replaced without editing the caller. The interface declared at a seam is its port.
- adapter: a concrete implementation plugged into a seam.
- depth: how much behavior sits behind how small an interface.
- leverage: what callers get from depth. More capability per unit of interface learned.
- locality: what maintainers get from depth. Change, bugs, and knowledge concentrate in one place: fix once, fixed everywhere.

## Readability rules

Make the reader hold fewer facts.

Hard, the reader builds a truth table:

```txt
if val > someConstant
    && (condition2 || condition3)
    && (condition4 && !condition5) {
    ...
}
```

Better, named intermediates free working memory:

```txt
isValid = val > someConstant
isAllowed = condition2 || condition3
isSecure = condition4 && !condition5

if isValid && isAllowed && isSecure {
    ...
}
```

Prefer self-descriptive values over private mappings. This gives the ui, the tests, and the next developer the same meaning:

```txt
code: image_too_large
message: image must be smaller than 10mb
```

while this makes each of them memorize a mapping:

```txt
status: 418
```

Rules:

- Extract complex expressions into named intermediate values.
- Prefer early returns over nested conditionals. Keep the happy path visually clear.
- Prefer boring, searchable names from the domain.
- Keep language features to the smallest useful subset.
- Compose behavior instead of making readers chase it across an inheritance chain (composition has its own section below).
- Do not abuse DRY. A little duplication is better than an unnecessary dependency: copy twice, abstract when the repeated shape is real.
- Comment WHY (tradeoffs, constraints, tricky behavior), not WHAT. A WHAT comment is useful only as a bird's-eye overview above a complex block. If a comment is explaining unclear code, make the code clearer first.

## Primitives

Primitives are the things the product is built around: photo, item, invoice, ping.

```txt
photo
  id
  local file
  created time
```

Give it a real type (struct, dataclass, record), not a bare dict or a loose tuple of strings.

Introduce a primitive when:

- a domain concept travels as a raw string or number: ids, money, file paths passed around bare
- the same few fields keep traveling together as loose parameters: a type wanting to be born
- one concept hides under several names in different files

Do not split by UI surface unless behavior truly differs:

```txt
PostPhoto
StoryPhoto
ChatPhoto
```

are three names for one photo. Good primitives are small enough to understand, broad enough to support several surfaces, and named from the domain rather than one temporary screen.

Interrogate the model:

- Is one name doing two jobs?
- When does one thing become another? photo -> uploadedPhoto -> post: each transition is a real domain event and often a module boundary.
- Does the code agree with the stated model? If the model says photos are immutable and the code mutates them in place, one of them is lying.
- Stress-test the boundary with one concrete scenario: what exactly happens to a photo when upload fails halfway?

If the project has a glossary (CONTEXT.md or similar), use its words instead of inventing parallel vocabulary.

## Modules

Prefer deep modules: a lot of behavior behind a small interface.

Public interface of a deep upload module:

```txt
uploadPhoto(photo) -> uploadedPhoto
  errors: image_too_large, upload_failed, not_logged_in
```

Hidden implementation:

```txt
validate
resize
strip metadata
compress
request upload url
upload bytes
save media record
```

The caller learns one function and three domain errors and gets seven steps of real behavior. That ratio is depth.

Shallow comes in two flavors. The first pushes the steps into the caller:

```txt
post ui
  -> validate, resize, strip metadata, compress,
     request upload url, upload bytes, save media record
```

Now the ui knows too much, and changing upload means editing product code. The second flavor is ceremony: an `UploadManagerFactoryProvider` forwarding to one implementation, where the name and wiring cost more to learn than the body they hide.

Depth is a property of the interface, not the implementation. A deep module may be composed of small parts (a validator, a compressor, an upload client). They are just not in the interface.

Two shape tests:

- Deletion test: delete the module. If complexity vanishes, it was a pass-through. If it reappears across callers, it was earning its keep.
- Interface test: the interface is the test surface. If tests must reach past it, the shape is wrong.

Add abstraction only for one of these reasons:

```txt
lowers cognitive load
hides real complexity
creates a test seam
protects a real boundary
supports a real second use case
```

Design for testability:

- Accept dependencies, do not create them. `uploadPhoto` receives its storage client. It does not construct one. And never smuggle a real effect in as a parameter default: `now = now or systemClock()` inside a core function defeats the seam it pretends to offer.
- Return results instead of producing side effects, where practical. `resize(photo) -> photo` is trivially testable. A `resize` that mutates in place is not.

Guardrails:

- A deep module is not a God object. It owns the complexity of one job.
- Important crux functions may be big. A long readable function costs less to follow than a cloud of tiny ones the reader must reassemble.

## Composition

Services compose into features:

```txt
photo = capturePhoto()
uploadedPhoto = uploadPhoto(photo)
post = createPost(uploadedPhoto)
```

`capturePhoto` does not know where the image goes. `uploadPhoto` does not know how the image was captured. The feature composes them.

Features compose services instead of each surface reimplementing the flow. Profile photos, story photos, and post photos are three features composing the same capturePhoto and uploadPhoto, not three custom pipelines.

Prefer composition to inheritance. Behavior chased across a class hierarchy (AdminController extends UserController extends GuestController extends BaseController) is the anti-shape: every hop is another fact held in memory.

The same reasons price a layer. One that only forwards (controller -> manager -> provider -> one real implementation) gets inlined.

## Seams and effects

Seams belong at real boundaries:

```txt
third-party services
owned remote services
storage / filesystem / platform APIs
clock and randomness
expensive, slow, or nondeterministic dependencies
```

A port with one adapter is hypothetical. Two adapters make it real, and production plus test counts as two when the dependency is remote, slow, or nondeterministic. Do not put a port in front of one implementation for imagined flexibility. The cautionary anecdote is a storage migration where swapping the adapter took hours and the behavioral incompatibilities took months, because callers depend on observed behavior, not the contract (Hyrum's law). Seams do not buy cheap replacement. They buy testability and locality.

Functional core, effects at the edges. The shell owns the real clock, the real randomness, the real file and network. The core receives them as values or parameters and never reaches for them itself, not even as defaults.

```txt
shell:
  now = clock.now()
  uploaded = uploadPhoto(photo, storage, now)

core:
  uploadPhoto(photo, storage, now) -> uploadedPhoto
```

Effects fail, and the adapter that owns the effect converts the failure. A full disk, a missing directory, a permission error: the storage module catches those where they happen and re-raises them as domain errors (upload_failed with a clean message). The shell can only catch what the seam declares, so an unconverted environmental exception reaches the user as a raw stack trace. Report success only after the effect has committed, never before. Durability is hidden behavior too: if a saved record must survive a crash, the storage module owns the atomic write (write-then-rename, a transaction), and callers never learn those words.

Business logic stays out of transport, framework, controller, and view code. The shell formats and forwards. Decisions live in the core. Use the framework like a library: your core calls it. It does not host your core.

## Tests

Test behavior through public interfaces: call `uploadPhoto` the way the feature does, assert on the uploadedPhoto and the domain errors, never on the private resize step.

Good tests:

- exercise a module through the same interface callers use
- assert observable outcomes in domain language
- survive internal refactors
- cover domain errors and dependency failures (the storage adapter that throws)

Weak tests:

- test private helpers
- mock owned internals
- assert incidental call order
- break when implementation changes but behavior does not

Pre-agree the seams under test: name them before writing any tests, so effort goes to critical paths and complex logic instead of every incidental edge.

Never write tautological tests: an assertion that recomputes the expected value the way the code does (expect add(a, b) to equal a + b) can never disagree with the code. Expected values come from an independent source of truth: a known-good literal, a worked example, the spec.

## Working procedure

Before writing a module:

1. Name the primitive it owns.
2. Sketch the interface before the implementation: inputs, outputs, domain errors, side effects.
3. If the interface matters (many callers, a public seam, hard to change later), design it twice before committing.

Read [references/deepening-and-interface-design.md](references/deepening-and-interface-design.md) when you are about to introduce a port/interface, merge shallow modules into a deeper one, or choose where a seam goes.

Read [references/repo-and-runtime-boundaries.md](references/repo-and-runtime-boundaries.md) when deciding repo layout, package boundaries, or whether to split services.

After writing:

1. Run the deletion test on every new layer and wrapper.
2. Fact-count the call sites; past ~4 facts, restructure.
3. Answer the working questions:

```txt
what is the primitive
where does the real behavior live
what must the caller know
where do side effects happen
can this be tested through the public interface
can this be deleted later
what belongs together
what should stay separate
```

When refactoring existing code, prefer the smallest improvement that compounds: clarify one primitive, merge or inline one shallow cluster, move one behavior out of transport code, define one useful seam, add one public-interface test, rename one overloaded term. Do not propose a massive rewrite unless the user asks for a migration plan.

Keep the smallest shape that makes those answers obvious.
