---
title: Local truth in disconnected systems
description: A note on durable intent, reconciliation, and the limits of global state for autonomous machines.
kind: article
template: pages/article.html
date: "2026-05-21"
category: Distributed systems
read_time: 6 min read
index: J-025
dek: A machine that cannot reach the fleet still needs a precise account of what it believes, what it attempted, and what remains reversible.
---

The useful question during a partition is not whether a machine has the latest global state. It does not. The question is whether its local state is internally coherent enough to support a bounded decision.

We separate observation, intent, and effect. Observations describe what the machine could establish at a particular time. Intent records the action selected under that knowledge. Effect records what the physical system appears to have done. Keeping these streams distinct prevents a later synchronization event from rewriting the basis of an earlier decision.

## Reconciliation without fiction

After contact returns, there is a temptation to merge records into a single, clean timeline. That timeline can be operationally convenient and diagnostically false. Concurrent actions, clock uncertainty, and delayed effects must remain visible.

Our runtime uses causal markers and bounded clock intervals rather than assuming a total order. Conflicts are resolved according to domain policy: some commands commute, some expire, and some require human review. The log remains append-only so the resolution does not obscure the conflict that caused it.

This approach uses more explicit state than a conventional command queue. In return, it gives operators and machines a shared language for partial knowledge—one that continues to work when the control plane does not.
