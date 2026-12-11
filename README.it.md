# Alexa Exposer

[English](README.md)

Integrazione custom per Home Assistant che aggiunge un pannello nella barra laterale per scegliere quali entità esporre ad Alexa quando usi un **filtro YAML** (`alexa: smart_home: filter:`), per esempio con [haaska](https://github.com/mike-grant/haaska) o una tua skill Alexa Smart Home.

Con un filtro YAML la scheda "Expose" in *Impostazioni → Assistenti vocali* è di sola lettura. Questo pannello sostituisce la modifica a mano dell'elenco di entità.

> Se usi Home Assistant Cloud (Nabu Casa) non ti serve: la scheda Expose integrata fa già il lavoro.

Progetto non ufficiale, non affiliato ad Amazon né a Home Assistant.

## Funzioni

- Elenco ricercabile di tutte le entità, filtrabile per dominio, stanza, integrazione ed esposte / non esposte.
- Viene esposto solo ciò che spunti. Il file del filtro contiene solo `include_entities`.
- **Domini esclusi**: nasconde e deseleziona interi domini (es. `sensor`, `switch`), così non finiscono nel filtro per sbaglio.
- "Seleziona visibili" / "Deseleziona visibili" per le modifiche in blocco sull'elenco filtrato.
- **Salva**, oppure **Salva e riavvia** (controlla la configurazione prima di riavviare).
- Se il filtro usa ancora `include_domains` / `exclude_*`, il pannello mostra ciò che è esposto oggi e lo converte in un elenco esplicito al primo salvataggio.
- Il file riscritto mantiene proprietario e permessi di quello precedente (utile con editor come code-server).

## Installazione

### HACS (repository personalizzato)

1. HACS → ⋮ → *Repository personalizzati* → aggiungi `https://github.com/TUOUTENTE/alexa_exposer`, categoria *Integrazione*.
2. Installa **Alexa Exposer** e riavvia Home Assistant.

### Manuale

Copia `custom_components/alexa_exposer` in `/config/custom_components/` e riavvia.

## Configurazione

1. Crea `/config/alexa_filter.yaml` con almeno un'entità (segnaposto, poi la cambi dal pannello). Il file deve esistere **prima** del riavvio, altrimenti la configurazione non si carica:

   ```yaml
   include_entities:
     - light.esempio
   ```

2. In `configuration.yaml`:

   ```yaml
   alexa_exposer:          # opzionale: file: altro_nome.yaml

   alexa:
     smart_home:
       filter: !include alexa_filter.yaml
       # lascia qui il resto della tua configurazione (entity_config, ...)
   ```

   Se tieni Alexa in un file separato (`alexa: !include alexa.yaml`), il blocco `smart_home:` va in quel file.

   `alexa_filter.yaml` deve contenere solo chiavi del filtro (`include_entities`, ...) al primo livello: niente `smart_home:` e niente `filter:`.

3. Riavvia Home Assistant. Nella barra laterale compare la voce **Alexa** (solo admin).
4. Dopo aver salvato una selezione, riavvia Home Assistant e di' ad Alexa: *«scopri dispositivi»*.

## Note e limiti

- Le nuove entità non vengono esposte in automatico: vanno spuntate nel pannello.
- I domini esclusi sono un'impostazione del pannello salvata da Home Assistant, **non** scritta nel filtro. `exclude_domains` nel filtro di HA farebbe esporre tutte le altre entità.
- Protegge solo ciò che salvi dal pannello. Se modifichi il YAML a mano, Home Assistant usa quello che c'è nel file.
- Non si può salvare una selezione vuota: un filtro senza regole esporrebbe tutto.
- Cambiare il filtro richiede un riavvio: il filtro Alexa non si ricarica a caldo.
- L'elenco dei domini supportati da Alexa (`ALEXA_DOMAINS` in `__init__.py`) è indicativo.

## Stato

Versione iniziale (0.3.x). La logica del filtro è stata verificata con il codice del filtro entità di Home Assistant. Se noti qualcosa di strano, segnalalo indicando la versione del pannello e le righe di log con `alexa_exposer`.

## Licenza

[MIT](LICENSE)
