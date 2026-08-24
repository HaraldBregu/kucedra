---
title: Coordination under partial knowledge
description: Practical coordination rules for machine groups whose maps of one another are delayed and incomplete.
kind: article
template: pages/article.html
date: "2025-12-02"
category: Coordination
read_time: 8 min read
index: J-023
dek: Consensus is not a prerequisite for every useful collective action, but uncertainty must have a shape.
---

A group of machines can share a task without sharing a moment. In high-latency environments, every participant acts on an aged picture of position, capability, and intent. Requiring complete agreement before action can be less safe than permitting explicitly bounded independence.

Our coordination layer distributes compact intent envelopes: the region a machine expects to occupy, the task it is prepared to claim, the resource it may consume, and the time after which that claim should be treated as uncertain. These are promises with limits, not assertions of global truth.

## Conflicts as geometry

Many apparent consensus problems become tractable when represented spatially and temporally. Two machines need not agree on the whole plan to establish that their near-term operating envelopes do not intersect. When envelopes do intersect, priority follows a small set of stable rules that can be evaluated locally.

This does not eliminate coordination failures. It constrains their surface area. A delayed participant can identify which assumptions have expired, retreat to a safe operating envelope, and rejoin without reconstructing the entire fleet state.

The design target is measured collective progress with intelligible fallback behavior—not the appearance of perfect agreement.
