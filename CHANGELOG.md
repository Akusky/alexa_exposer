# Changelog

## 0.3.1
- Only the entities you tick are exposed: the filter file contains just `include_entities`.
- "Excluded domains" panel setting: hides and unticks those domains (not written to the filter).
- Existing filters with domain rules are shown as they are today and converted on first save.
- The rewritten filter file keeps the owner and permissions of the previous one.
- Panel shows its version; the JS URL changes with the file to avoid stale caches.
- Compatible with Home Assistant versions using `probatio` instead of `voluptuous`.

## 0.1.0
- First version.
