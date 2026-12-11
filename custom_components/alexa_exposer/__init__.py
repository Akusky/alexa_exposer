"""Alexa Exposer: scegli dall'interfaccia quali entità esporre ad Alexa.

Modello semplice: viene esposto SOLO ciò che spunti. Il file del filtro
(`alexa_filter.yaml`) contiene solo `include_entities`. I "domini esclusi"
sono un'impostazione del pannello (nascondono e deselezionano quei domini) e
NON vengono scritti nel file: `exclude_domains` nel filtro di HA farebbe
esporre tutte le altre entità.
"""
from __future__ import annotations

import logging
import os
import stat
from pathlib import Path
from typing import Any

import yaml

from homeassistant.components import panel_custom, websocket_api
from homeassistant.components.http import StaticPathConfig
from homeassistant.core import HomeAssistant
from homeassistant.helpers import area_registry as ar
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.entityfilter import generate_filter
from homeassistant.helpers.storage import Store
from homeassistant.helpers.typing import ConfigType

try:  # versioni recenti di HA usano probatio al posto di voluptuous
    import probatio as vol
except ImportError:  # pragma: no cover
    import voluptuous as vol

_LOGGER = logging.getLogger(__name__)

DOMAIN = "alexa_exposer"
CONF_FILE = "file"
DEFAULT_FILE = "alexa_filter.yaml"
STORAGE_VERSION = 1
STATIC_URL = "/alexa_exposer_static"
PANEL_URL = "alexa-exposer"
PANEL_VERSION = "0.3.1"

# Domini che Alexa può gestire (elenco indicativo: modificalo se serve).
ALEXA_DOMAINS = {
    "alarm_control_panel", "alert", "automation", "binary_sensor", "button",
    "camera", "climate", "cover", "fan", "group", "humidifier",
    "image_processing", "input_boolean", "input_button", "input_number",
    "light", "lock", "media_player", "number", "remote", "scene", "script",
    "sensor", "switch", "timer", "vacuum", "water_heater",
}

FILTER_KEYS = {
    "include_domains", "include_entities", "include_entity_globs",
    "exclude_domains", "exclude_entities", "exclude_entity_globs",
}

CONFIG_SCHEMA = vol.Schema(
    {
        DOMAIN: vol.Schema(
            {vol.Optional(CONF_FILE, default=DEFAULT_FILE): cv.string}
        )
    },
    extra=vol.ALLOW_EXTRA,
)


def _js_version() -> str:
    """Versione per il cache-busting: cambia quando cambia il file JS."""
    try:
        js = Path(__file__).parent / "frontend" / "alexa-exposer-panel.js"
        return str(int(js.stat().st_mtime))
    except OSError:
        return PANEL_VERSION


def _read_filter_file(path: Path) -> dict[str, Any]:
    """Legge il file del filtro (dizionario vuoto se manca o non è valido)."""
    try:
        data = yaml.safe_load(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {}
    except (OSError, yaml.YAMLError) as err:
        _LOGGER.warning("Impossibile leggere %s: %s", path, err)
        return {}
    return data if isinstance(data, dict) else {}


def _write_filter_file(path: Path, entity_ids: list[str]) -> None:
    """Scrive il file in modo atomico, mantenendo proprietario e permessi."""
    body = yaml.safe_dump(
        {"include_entities": entity_ids}, sort_keys=False, allow_unicode=True
    )
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(
        "# Generato da alexa_exposer: modifica le entità dal pannello Alexa.\n"
        + body,
        encoding="utf-8",
    )
    # Il file nuovo eredita proprietario, gruppo e permessi di quello vecchio,
    # così resta modificabile anche da altri utenti (es. code-server).
    try:
        st = path.stat()
        os.chmod(tmp, stat.S_IMODE(st.st_mode))
        try:
            os.chown(tmp, st.st_uid, st.st_gid)
        except (OSError, AttributeError):
            pass  # senza privilegi non si può cambiare il proprietario
    except FileNotFoundError:
        os.chmod(tmp, 0o664)
    os.replace(tmp, path)


def _check_conf(conf: dict[str, Any]) -> str | None:
    """Il file deve contenere solo le chiavi del filtro, senza wrapper."""
    extra = sorted(set(conf) - FILTER_KEYS)
    if not extra:
        return None
    return (
        f"Il file contiene chiavi non valide per il filtro: {', '.join(extra)}. "
        "Deve avere solo chiavi come include_entities al primo livello, senza "
        "'smart_home:' né 'filter:', che restano in alexa.yaml."
    )


def _current_exposure(conf: dict[str, Any]) -> tuple[Any, bool]:
    """Funzione "entità -> esposta?" per il file attuale, e se ha regole vecchie.

    Se il file ha ancora regole di dominio/glob/exclude (formato precedente),
    mostro l'esposizione effettiva calcolata come fa HA: al primo salvataggio
    diventa un elenco esplicito di entità.
    """
    lists = {k: list(conf.get(k) or []) for k in FILTER_KEYS}
    legacy = any(v for k, v in lists.items() if k != "include_entities")
    if legacy:
        flt = generate_filter(
            lists["include_domains"], lists["include_entities"],
            lists["exclude_domains"], lists["exclude_entities"],
            lists["include_entity_globs"], lists["exclude_entity_globs"],
        )
        return (lambda e: bool(flt(e))), True
    included = set(lists["include_entities"])
    return (lambda e: e in included), False


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Imposta l'integrazione."""
    conf = config.get(DOMAIN, {})
    path = Path(hass.config.path(conf.get(CONF_FILE, DEFAULT_FILE)))
    hass.data[DOMAIN] = {"path": path, "store": Store(hass, STORAGE_VERSION, DOMAIN)}

    websocket_api.async_register_command(hass, ws_list)
    websocket_api.async_register_command(hass, ws_save)

    await hass.http.async_register_static_paths(
        [
            StaticPathConfig(
                STATIC_URL,
                str(Path(__file__).parent / "frontend"),
                cache_headers=False,
            )
        ]
    )
    version = await hass.async_add_executor_job(_js_version)
    await panel_custom.async_register_panel(
        hass,
        webcomponent_name="alexa-exposer-panel",
        frontend_url_path=PANEL_URL,
        module_url=f"{STATIC_URL}/alexa-exposer-panel.js?v={version}",
        sidebar_title="Alexa",
        sidebar_icon="mdi:amazon-alexa",
        require_admin=True,
        config={},
    )
    return True


@websocket_api.require_admin
@websocket_api.websocket_command({vol.Required("type"): "alexa_exposer/list"})
@websocket_api.async_response
async def ws_list(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Restituisce tutte le entità con lo stato di esposizione."""
    data = hass.data[DOMAIN]
    path: Path = data["path"]
    conf = await hass.async_add_executor_job(_read_filter_file, path)
    problem = _check_conf(conf)
    if problem:
        connection.send_error(msg["id"], "bad_file", problem)
        return
    exposed_fn, legacy = _current_exposure(conf)
    stored = await data["store"].async_load() or {}

    ent_reg = er.async_get(hass)
    dev_reg = dr.async_get(hass)
    area_reg = ar.async_get(hass)

    entities: list[dict[str, Any]] = []
    seen: set[str] = set()

    for state in hass.states.async_all():
        entity_id = state.entity_id
        seen.add(entity_id)
        entry = ent_reg.async_get(entity_id)
        platform = entry.platform if entry else None
        area_id = entry.area_id if entry else None
        device_name = None
        if entry and entry.device_id:
            device = dev_reg.async_get(entry.device_id)
            if device:
                device_name = device.name_by_user or device.name
                area_id = area_id or device.area_id
        area = area_reg.async_get_area(area_id) if area_id else None
        domain = entity_id.split(".", 1)[0]
        entities.append(
            {
                "entity_id": entity_id,
                "name": state.name,
                "domain": domain,
                "platform": platform,
                "area": area.name if area else None,
                "device": device_name,
                "hidden": bool(entry and entry.hidden_by),
                "supported": domain in ALEXA_DOMAINS,
                "exposed": exposed_fn(entity_id),
                "missing": False,
            }
        )

    # Entità elencate nel file ma non più in HA: le mostro, così non spariscono
    # in silenzio.
    for entity_id in sorted(set(conf.get("include_entities") or []) - seen):
        entities.append(
            {
                "entity_id": entity_id,
                "name": entity_id,
                "domain": entity_id.split(".", 1)[0],
                "platform": None,
                "area": None,
                "device": None,
                "hidden": False,
                "supported": True,
                "exposed": True,
                "missing": True,
            }
        )

    connection.send_result(
        msg["id"],
        {
            "entities": entities,
            "file": path.name,
            "legacy": legacy,
            "excluded_domains": sorted(stored.get("excluded_domains", [])),
        },
    )


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        vol.Required("type"): "alexa_exposer/save",
        vol.Required("entity_ids"): [cv.entity_id],
        vol.Optional("excluded_domains", default=[]): [cv.string],
    }
)
@websocket_api.async_response
async def ws_save(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Salva la selezione e rigenera il file del filtro."""
    data = hass.data[DOMAIN]
    path: Path = data["path"]
    excluded = sorted(set(msg["excluded_domains"]))

    old = await hass.async_add_executor_job(_read_filter_file, path)
    problem = _check_conf(old)
    if problem:
        connection.send_error(msg["id"], "bad_file", problem)
        return

    desired = sorted(
        e for e in set(msg["entity_ids"]) if e.split(".", 1)[0] not in excluded
    )
    if not desired:
        # Un filtro senza nessuna regola farebbe esporre TUTTO: lo evito.
        connection.send_error(
            msg["id"],
            "empty_selection",
            "Seleziona almeno un'entità: un filtro vuoto esporrebbe tutto.",
        )
        return

    try:
        await hass.async_add_executor_job(_write_filter_file, path, desired)
    except OSError as err:
        connection.send_error(msg["id"], "write_failed", str(err))
        return

    await data["store"].async_save({"excluded_domains": excluded})
    connection.send_result(msg["id"], {"count": len(desired), "file": path.name})
