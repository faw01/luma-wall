# Deepening and interface design

SKILL.md defines the vocabulary (module, interface, seam, port, adapter, depth, leverage, locality).

## Deepening candidate

A deepening candidate is a shallow or scattered area that should become one deeper module.

Look for:

- many callers repeating the same sequence
- behavior spread across UI, route, transport, or storage code
- pass-through modules
- factories/providers/managers with one implementation
- pure helpers extracted only for testability while bugs live in orchestration
- tests that mock internal collaborators instead of exercising behavior
- repeated custom flows that should compose shared services
- callers that know details a deeper module should hide

## Dependency categories

Classify dependencies before designing the seam. The category determines how the deepened module is tested across its seam.

### 1. In-process

Pure computation or in-memory state. Merge behavior into a deeper module and test through its public interface without an adapter.

### 2. Local-substitutable

Dependency has a local test stand-in, such as an in-memory filesystem or local database substitute. Keep the seam internal and test the deepened module with the stand-in. Do not expose a port just for tests.

### 3. Remote but owned

Dependency is your own networked service. Define a port at the seam. Production uses an HTTP, gRPC, queue, SDK, or client adapter. Tests use an in-memory adapter. One deep module holds the logic even though deployment crosses a network.

### 4. True external

Dependency is a third-party system you do not control. Take the external dependency as a port. Production uses the real adapter. Tests use a fake or mock adapter.

## Seam discipline

- A deep module can have internal seams, such as the interfaces of its parts, and its own tests may use them. Do not expose them through the deep module's interface or make callers learn them.
- The port's error surface is part of its interface design, not an afterthought: decide how dependency failures surface as domain errors before writing adapters.

## Interface design checklist

Before proposing an interface, write down:

- the primitive or domain concept it owns
- callers and common use cases
- input and output
- domain errors, including how dependency failures surface
- side effects
- invariants
- ordering constraints
- dependency category
- what complexity the implementation will hide
- what tests will cross this interface

## Design alternatives

When the interface is important, design it twice. Sketch two or more of these shapes:

1. Minimal interface: 1-3 entry points, maximum leverage per entry point.
2. Common caller interface: make the most common path trivial.
3. Explicit workflow interface: expose steps only when callers need control.
4. Ports-and-adapters interface: use only when remote or external variation is real.

Compare alternatives by:

- depth: behavior per unit of interface
- locality: whether change and bugs concentrate in one place
- seam placement: whether tests and callers cross the right boundary
- deletion: whether deleting the module would scatter complexity

## Testing strategy: replace, don't layer

Good and weak test criteria are in SKILL.md. When deepening:

- Write the new tests at the deepened module's interface.
- Old unit tests on the shallow modules become waste once the deeper tests exist: delete them.
- Do not verify through unrelated storage or API state instead of the interface.

## Refactor order

1. Add or identify a behavior test at the current best seam.
2. Move repeated or scattered behavior behind the deeper interface.
3. Keep old call sites working while migrating one vertical slice.
4. Delete pass-through wrappers and obsolete tests after the deeper tests pass.
5. Run the smallest verification command that covers the change, then broaden if the module is shared.

Prefer vertical slices over horizontal rewrites. A slice should prove the primitive, service/module, feature surface, and test all connect before broadening the change.
