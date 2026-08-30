---
title: Verità locale nei sistemi disconnessi
description: Una nota su intenti durevoli, riconciliazione e limiti dello stato globale per le macchine autonome.
kind: article
template: pages/article.html
language: it
translation_key: /journal/local-truth-disconnected-systems/
date: "2026-05-21"
category: Sistemi distribuiti
read_time: 6 min di lettura
index: J-025
dek: Una macchina che non riesce a raggiungere la flotta ha comunque bisogno di un resoconto preciso di ciò che crede, di ciò che ha tentato e di ciò che resta reversibile.
---

La domanda utile durante una partizione non è se una macchina possieda lo stato globale più recente: non lo possiede. La domanda è se il suo stato locale sia abbastanza coerente da sostenere una decisione limitata.

Separiamo osservazione, intento ed effetto. Le osservazioni descrivono ciò che la macchina ha potuto accertare in un determinato momento. L'intento registra l'azione scelta sulla base di quella conoscenza. L'effetto registra ciò che il sistema fisico sembra aver fatto. Mantenere distinti questi flussi impedisce a una sincronizzazione successiva di riscrivere la base di una decisione precedente.

## Riconciliazione senza finzioni

Quando il contatto ritorna, si è tentati di unire i registri in un'unica cronologia ordinata. Questa cronologia può essere utile operativamente e falsa sul piano diagnostico. Azioni concorrenti, incertezza degli orologi ed effetti ritardati devono rimanere visibili.

Il nostro runtime usa marcatori causali e intervalli temporali limitati invece di presumere un ordine totale. I conflitti vengono risolti secondo la politica del dominio: alcuni comandi sono commutativi, alcuni scadono e altri richiedono una revisione umana. Il registro resta append-only, così la risoluzione non nasconde il conflitto che l'ha provocata.

Questo approccio usa uno stato più esplicito rispetto a una coda di comandi convenzionale. In cambio offre a operatori e macchine un linguaggio condiviso per la conoscenza parziale, capace di continuare a funzionare quando il piano di controllo non è disponibile.
