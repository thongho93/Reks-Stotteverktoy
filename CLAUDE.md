# Reks Støtteverktøy

## Preview / dev-server

Bruk skillen `.claude/skills/dev-preview-login/` for å starte dev-serveren. Den håndterer port 5173. Det logges ikke inn i testmiljøet: `VITE_SKIP_LOGIN=true` i `stotteverktoyene/.env.local` (gitignored) hopper over innloggingen. Ikke hardkode passord her eller andre steder i repoet.

### Fake admin i dev

Brukeren vil alltid ha fake admin-tilgang i dev-miljøet, slik at alle funksjoner i hele appen kan testes. Sørg for at `stotteverktoyene/.env.local` har både `VITE_SKIP_LOGIN=true` og `VITE_DEV_ADMIN=true` hver gang dev-serveren startes, og legg til `VITE_DEV_ADMIN=true` hvis den mangler. Står en av dem eksplisitt på `false`, la den stå og si fra. Flagget leses i `stotteverktoyene/src/app/auth/useAuthUser.ts` og virker bare i dev (`import.meta.env.DEV`), aldri i produksjonsbygg.

Fake admin er også eier (`isOwner`), og profilmenyen og `/profil` vises med en fake bruker («Dev», `dev-admin@lokal`). Brukerlisten på `/profil` kommer fra mock-data i `stotteverktoyene/src/app/auth/devMockData.ts` (oppdiktede brukere med ulike roller, to som venter på godkjenning). Handlingene der (godkjenn, gjør admin, gjør rekspert, slett, lagre) endrer bare lokal state og skriver aldri til Firestore. Statistikk-siden bruker `stotteverktoyene/src/features/statistikk/lib/devMockUsage.ts` (stabile oppdiktede tall per dato). Nye sider som leser brukerdata bør få samme mock-oppførsel når `DEV_ADMIN` er på.

Begrensning: Firebase ser deg fortsatt som utlogget. Ellers avviser `firestore.rules` lagring, sletting og data som krever innlogging. Gjelder ikke rollen Rekspert (`isRekspert` er alltid false med fake admin). Trenger en test ekte skrivetilgang, må brukeren selv logge inn i nettleserpanelet.

## Plattform: Windows i produksjon, Mac og Windows i dev

Appen bygges for bruk på Windows. I produksjon er det Windows som gjelder, så hurtigtaster, snarveishint og tekster skal være tilpasset Windows (Ctrl, ikke ⌘). I dev tester brukeren både på Mac og Windows. Mac-tilpasset hurtigtast eller hint (for eksempel «⌘ + Enter») er derfor greit i dev, men ikke nødvendig i produksjon. Ikke bygg ekstra Mac-støtte i produksjon med mindre brukeren ber om det. Koden som allerede godtar både Cmd og Ctrl kan stå.

## Release notes

Når en branch endrer noe brukerne merker, legg et nytt innslag øverst i `stotteverktoyene/src/releaseNotes/releases.json` før merge. Format og regler står i `stotteverktoyene/src/releaseNotes/README.md`. Skriv for brukerne i apotekene, ikke for utviklere.
