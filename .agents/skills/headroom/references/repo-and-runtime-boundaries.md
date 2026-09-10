# Repo and runtime boundaries

Keep source-code boundaries separate from runtime boundaries:

```txt
monorepo vs polyrepo = where source code lives
monolith vs microservices = how the system runs
```

These are independent decisions. Conflating them causes bad architecture.

## Repo layout

For small or early products, prefer a monorepo. It keeps related app, package, and backend changes visible together, and it forces shared code to stay honest because the consumers are right there:

```txt
shared model changes
  -> feature package fails to compile
  -> app shell fails to compile
  -> tests fail
  -> fix the whole slice now
```

Use polyrepo when the source boundary is real:

- separate teams
- separate permissions
- separate products
- separate release cycles
- mature libraries with many consumers

The cost of polyrepo is deferred integration: separate pull requests, version bumps, and a system that can be correct in pieces while wrong as a whole.

## Runtime shape

Prefer a modular monolith until runtime splitting is justified. Microservices add:

```txt
network calls
timeouts
retries
partial failure
deployment order
distributed logs
debugging across services
```

Split runtime services only when scale, ownership, independent deployment, or infrastructure needs are worth that cost. A well-crafted monolith with truly isolated modules is usually more flexible than a bundle of shallow services, and a premature network layer makes design decisions hard to revert.

Make runtime-split decisions as late as you can responsibly wait: that is when you have the most information at hand.
