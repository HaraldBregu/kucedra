---
title: Computation with an energy budget
description: Treating inference, sensing, storage, and communication as one shared embedded energy policy.
kind: article
template: pages/article.html
date: "2025-09-14"
category: Embedded systems
read_time: 5 min read
index: J-022
dek: On a remote platform, a more accurate decision can still be the wrong decision if its energy cost shortens the useful mission.
---

Embedded intelligence is often profiled as model latency in isolation. The machine pays a broader bill. A decision may wake sensors, move data through memory, run inference, write a record, and transmit a result. Optimizing one stage can move cost into another without improving the system.

We assign decision policies an energy envelope that includes sensing and communication. The runtime can select among calibrated modes: a low-cost estimator for routine operation, a richer model when uncertainty grows, and a deferred analysis path when the conclusion is not time-critical.

## Accuracy over a mission

The relevant measure is not accuracy per inference. It is decision quality over the energy and time available to the mission. An expensive model used continuously may reduce the number of future observations enough to lower total confidence.

This framing also improves degraded behavior. When energy falls below forecast, the system does not simply become slower. It changes sensing cadence, inference depth, and reporting policy together, preserving the decisions with the highest physical consequence.
