# Fixtures · 測試素材

Small, **fully synthetic** files used for manual testing and demonstrations.
No real people, emails, phone numbers, company data, tokens or paths.

- `malformed.csv` — a CSV with an unterminated quote (the tool handles it without crashing).

The automated test suite mostly builds its inputs inline (via in-memory streams)
and validates the runnable examples in [`../examples`](../examples).
