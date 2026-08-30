---
title: Ricerca
description: La ricerca attiva di Kucedra su infrastrutture autonome, reti resilienti, coordinamento tra macchine e intelligenza embedded.
kind: research
template: pages/research.html
language: it
translation_key: /research/
label: Indice della ricerca / 2026
heading: Sistemi che restano coerenti sotto pressione.
lede: "La nostra ricerca parte dalle condizioni escluse dalla maggior parte delle architetture: connessioni incerte, energia limitata, stato incompleto e macchine che non possono attendere una risposta centrale."
areas:
  - id: R-01
    title: Infrastrutture autonome
    subtitle: Operazioni senza un piano di controllo continuo
    description: Sistemi runtime distribuiti per macchine che devono continuare a operare nonostante connettività intermittente, deriva degli orologi e stato parziale della flotta.
    note: Il lavoro attuale esamina ripristino deterministico, politiche di autonomia limitata e registri durevoli degli intenti locali, capaci di riconciliarsi dopo lunghe partizioni di rete.
    experiment: HALCYON / FIELD RUNTIME 04
    maturity: Valutazione sul campo
    related:
      - title: Verità locale nei sistemi disconnessi
        path: /it/journal/local-truth-disconnected-systems/
  - id: R-02
    title: Reti resilienti
    subtitle: Comunicazione modellata da canali variabili
    description: Protocolli e metodi di instradamento per ambienti ad alta latenza, con banda limitata o degrado prevedibile.
    note: Invece di nascondere la qualità della connessione, il nostro trasporto espone ritardo, affidabilità e costo energetico, così le applicazioni possono decidere quali informazioni vale ancora la pena inviare.
    experiment: VELA / ADAPTIVE MESH 11
    maturity: Implementazione attiva
    related:
      - title: Progettare reti che prevedono il guasto
        path: /it/journal/networks-that-expect-failure/
      - title: Nota sul campo sulla telemetria tollerante ai ritardi
        path: /it/journal/delay-tolerant-telemetry/
  - id: R-03
    title: Coordinamento tra macchine
    subtitle: Azione condivisa senza un'unica autorità
    description: Primitive di coordinamento per gruppi eterogenei di agenti autonomi che operano senza un controllo centrale continuo.
    note: Studiamo lo scambio compatto di intenti, l'arbitraggio dei conflitti e l'assegnazione spaziale dei compiti quando ogni macchina dispone soltanto di una visione locale e ritardata dell'insieme.
    experiment: CONCORD / COHORT TEST 07
    maturity: Simulazione + hardware
    related:
      - title: Coordinamento con conoscenza parziale
        path: /it/journal/coordination-partial-knowledge/
  - id: R-04
    title: Intelligenza embedded
    subtitle: Decisioni vicine al processo fisico
    description: Inferenza, stima ed esecuzione di politiche a basso consumo, collocate vicino a sensori, attuatori e infrastrutture critiche.
    note: L'obiettivo non è la scala del modello, ma latenza limitata, comportamento in caso di guasto verificabile, consumo energetico prevedibile e degrado graduale su hardware vincolato.
    experiment: LUMEN / EDGE MODULE 03
    maturity: Prototipo
    related:
      - title: Calcolo con un budget energetico
        path: /it/journal/computation-energy-budget/
---

Il lavoro è organizzato come un programma connesso, non come quattro discipline isolate. Il comportamento della rete informa le politiche runtime; le garanzie del runtime vincolano il coordinamento; i budget energetici dell'hardware modellano ogni livello.
