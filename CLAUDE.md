# CLAUDE.md
Read `README.md` first. Rules for this repo:
- Thresholds and weights live only in `lib/config.mjs`. Keep the ASSUMED marks until Claire confirms a value.
- Never fill in missing weather; say what is missing. Never judge whether a ski tour is safe.
- Open-Meteo labels sums and gusts with the END of the hour; `hoursOf()` shifts them. Zurich time everywhere.
- The ride score is a copy of KlostersSnow's version 6 (`public/ride-core.mjs` there); a test pins its values.
- Build one phase at a time, tests before tuning. `main` is the live site (Vercel deploys it): work on another branch, and ask Claire before anything goes to `main`.
- The repo is public: no personal details beyond the place names.
- Run `npm test` before each commit and keep the README in step with the code.
