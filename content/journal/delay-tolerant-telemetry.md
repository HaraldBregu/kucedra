---
title: A field note on delay-tolerant telemetry
description: Observations from transmitting sparse operational telemetry through irregular contact windows.
kind: article
template: pages/article.html
date: "2026-03-18"
category: Field record
read_time: 4 min read
index: J-024
dek: When the contact window is uncertain, telemetry must explain both the machine and the gaps in its own account.
---

During a twelve-day field run, the available uplink varied by two orders of magnitude. Several windows were shorter than the transport handshake used in the baseline configuration. The most important change was not a faster codec. It was removing the assumption that reports would arrive as complete sessions.

Each telemetry segment was made independently decodable and assigned an operational lifetime. Safety transitions remained valuable for the duration of the program; high-rate vibration summaries expired within hours. Contact windows could then be used without first negotiating the full missing interval.

## Describing absence

A gap in telemetry is ambiguous. The machine may have been quiet, the sensor may have been unavailable, or the report may still be in transit. We added compact coverage maps to each segment so the receiver could distinguish measured calm from missing evidence.

The resulting stream was less visually continuous and more truthful. Operators saw exactly which conclusions the data could support. That distinction is essential when sparse telemetry informs maintenance or a change in autonomous policy.
