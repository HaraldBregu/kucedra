---
title: Calcolo con un budget energetico
description: Considerare inferenza, rilevamento, archiviazione e comunicazione come un'unica politica energetica embedded condivisa.
kind: article
template: pages/article.html
language: it
translation_key: /journal/computation-energy-budget/
date: "2025-09-14"
category: Sistemi embedded
read_time: 5 min di lettura
index: J-022
dek: Su una piattaforma remota, una decisione più accurata può comunque essere quella sbagliata se il suo costo energetico accorcia la vita utile della missione.
---

L'intelligenza embedded viene spesso profilata considerando isolatamente la latenza del modello. La macchina paga un conto più ampio. Una decisione può attivare i sensori, spostare dati nella memoria, eseguire l'inferenza, scrivere un registro e trasmettere un risultato. Ottimizzare una singola fase può trasferire il costo su un'altra senza migliorare il sistema.

Assegniamo alle politiche decisionali un limite energetico che include rilevamento e comunicazione. Il runtime può scegliere tra modalità calibrate: uno stimatore a basso costo per le operazioni ordinarie, un modello più ricco quando cresce l'incertezza e un percorso di analisi differita quando la conclusione non è urgente.

## Accuratezza lungo una missione

La misura rilevante non è l'accuratezza per singola inferenza, ma la qualità delle decisioni rispetto all'energia e al tempo disponibili per la missione. Un modello costoso usato continuamente può ridurre il numero delle osservazioni future al punto da diminuire la fiducia complessiva.

Questa impostazione migliora anche il comportamento degradato. Quando l'energia scende sotto le previsioni, il sistema non diventa semplicemente più lento: modifica insieme la frequenza di rilevamento, la profondità dell'inferenza e la politica di comunicazione, preservando le decisioni con le conseguenze fisiche più importanti.
