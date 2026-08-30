---
title: Nota sul campo sulla telemetria tollerante ai ritardi
description: Osservazioni sulla trasmissione di telemetria operativa essenziale attraverso finestre di contatto irregolari.
kind: article
template: pages/article.html
language: it
translation_key: /journal/delay-tolerant-telemetry/
date: "2026-03-18"
category: Documento sul campo
read_time: 4 min di lettura
index: J-024
dek: Quando la finestra di contatto è incerta, la telemetria deve descrivere sia la macchina sia i vuoti nel proprio racconto.
---

Durante una prova sul campo di dodici giorni, la capacità disponibile in uplink è variata di due ordini di grandezza. Diverse finestre erano più brevi dell'handshake di trasporto usato nella configurazione di base. Il cambiamento più importante non è stato un codec più veloce, ma l'eliminazione dell'ipotesi che i rapporti sarebbero arrivati come sessioni complete.

Ogni segmento di telemetria è stato reso decodificabile in modo indipendente e associato a una durata operativa. Le transizioni di sicurezza restavano utili per l'intera durata del programma; i riepiloghi delle vibrazioni ad alta frequenza scadevano in poche ore. Le finestre di contatto potevano così essere utilizzate senza prima negoziare l'intero intervallo mancante.

## Descrivere l'assenza

Un vuoto nella telemetria è ambiguo. La macchina può essere rimasta inattiva, il sensore può non essere stato disponibile oppure il rapporto può essere ancora in transito. Abbiamo aggiunto mappe di copertura compatte a ogni segmento, così il ricevitore poteva distinguere la quiete misurata dall'assenza di prove.

Il flusso risultante era meno continuo alla vista e più veritiero. Gli operatori vedevano con precisione quali conclusioni erano sostenute dai dati. Questa distinzione è essenziale quando una telemetria scarsa informa la manutenzione o una modifica della politica autonoma.
