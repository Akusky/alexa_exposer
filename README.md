# Alexa Exposer

[Italiano](README.it.md)

A Home Assistant custom integration that adds a sidebar panel to choose which entities are exposed to Alexa when you use a **YAML filter** (`alexa: smart_home: filter:`), for example with [haaska](https://github.com/mike-grant/haaska) or your own Alexa Smart Home skill.

With a YAML filter, the "Expose" tab in *Settings → Voice assistants* is read-only. This panel replaces the manual editing of the entity list.

> If you use Home Assistant Cloud (Nabu Casa), you don't need this: the built-in Expose tab already does the job.

Unofficial project, not affiliated with Amazon or Home Assistant.

## Features

- Searchable list of all entities, filterable by domain, area, integration and exposed / not exposed.
- Only the entities you tick are exposed. The filter file contains just `include_entities`.
- **Excluded domains**: hide and untick whole domains (e.g. `sensor`, `switch`) so they can't end up in the filter by mistake.
- "Select visible" / "Deselect visible" for bulk changes on the filtered list.
- **Save**, or **Save and restart** (runs a configuration check before restarting).
- If your filter still uses `include_domains` / `exclude_*` rules, the panel shows what is exposed today and converts it to an explicit entity list on first save.
- The rewritten file keeps the owner and permissions of the previous one (useful with editors such as code-server).

## Installation

### HACS (custom repository)

1. HACS → ⋮ → *Custom repositories* → add `https://github.com/TUOUTENTE/alexa_exposer`, category *Integration*.
2. Install **Alexa Exposer** and restart Home Assistant.

### Manual

Copy `custom_components/alexa_exposer` into `/config/custom_components/` and restart.

## Configuration

1. Create `/config/alexa_filter.yaml` with at least one entity (placeholder, you'll change it from the panel). The file must exist **before** the restart, otherwise the configuration fails to load:

   ```yaml
   include_entities:
     - light.example
   ```

2. In `configuration.yaml`:

   ```yaml
   alexa_exposer:          # optional: file: other_name.yaml

   alexa:
     smart_home:
       filter: !include alexa_filter.yaml
       # keep the rest of your config here (entity_config, ...)
   ```

   If you keep Alexa in a separate file (`alexa: !include alexa.yaml`), put the `smart_home:` block in that file.

   `alexa_filter.yaml` must contain only filter keys (`include_entities`, ...) at the top level: no `smart_home:` and no `filter:`.

3. Restart Home Assistant. The **Alexa** entry appears in the sidebar (admins only).
4. After saving a selection, restart Home Assistant and tell Alexa: *"discover devices"*.

## Notes and limitations

- New entities are not exposed automatically: tick them in the panel.
- Excluded domains are a panel setting stored by Home Assistant, **not** written to the filter. Putting `exclude_domains` in the HA filter would expose every other entity.
- It only protects what you save from the panel. If you edit the YAML by hand, Home Assistant uses what's in the file.
- An empty selection can't be saved: a filter without rules would expose everything.
- Changing the filter requires a restart; the Alexa filter can't be reloaded live.
- The list of domains Alexa supports (`ALEXA_DOMAINS` in `__init__.py`) is indicative.

## Status

Early version (0.3.x). The filter logic was checked against Home Assistant's own entity filter code, but please report anything odd, with the panel version and the log lines containing `alexa_exposer`.

## License

[MIT](LICENSE)
