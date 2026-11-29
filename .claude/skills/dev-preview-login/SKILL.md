---
name: dev-preview-login
description: Start Reks-Støtteverktøy dev-serveren på port 5173 uten innlogging. Bruk når brukeren ber om å "starte dev", "start preview", "åpne appen", "kjør prosjektet", eller liknende — alt der målet er å få appen i gang i Claude Preview. Skipper ikke selv om dev-serveren allerede kjører på feil port; da skal den ryddes opp først.
---

# dev-preview-login

Mål: Reks-Støtteverktøy skal starte på **port 5173** og være **åpen uten innlogging** før du gir kontrollen tilbake.

## Innlogging

Det logges ikke inn i testmiljøet. Ikke fyll ut login-skjemaet, ikke les passord fra `.env.local`, og ikke spør brukeren om passord.

I stedet slipper `VITE_SKIP_LOGIN=true` i `stotteverktoyene/.env.local` (gitignored) deg forbi innloggingen, se [RequireAuth.tsx](../../../stotteverktoyene/src/app/auth/RequireAuth.tsx). Flagget virker bare på dev-serveren, ikke i produksjonsbygg.

Uten innlogging lastes ikke data som `firestore.rules` krever innlogging for, og Rekspert-menyene vises ikke. Trenger oppgaven dette, må brukeren selv logge inn i nettleserpanelet.

## Steg

### 1. Forhåndssjekker (fersk klone)

Disse bør kjøres én gang per maskin. På maskiner der prosjektet allerede har kjørt, vil de fleste returnere tomt og være raske.

**a) Vite-config (`.env`) finnes:**
```powershell
if (-not (Test-Path "stotteverktoyene/.env")) {
    Write-Output "STOP: stotteverktoyene/.env mangler — VITE_FIREBASE_* kreves. Hent .env fra teamet."
}
```
Hvis filen mangler: stopp og be brukeren skaffe den (den er committet under normale omstendigheter; manglende fil betyr klone-problem).

**b) `node_modules` finnes og er ikke utdatert:**
```powershell
$nm = "stotteverktoyene/node_modules"
$lock = "stotteverktoyene/package-lock.json"
$needsInstall = (-not (Test-Path $nm))
if (-not $needsInstall -and (Test-Path $lock)) {
    $lockMtime = (Get-Item $lock).LastWriteTime
    $nmMtime = (Get-Item $nm).LastWriteTime
    if ($lockMtime -gt $nmMtime) { $needsInstall = $true }
}
Write-Output "needsInstall=$needsInstall"
```
Hvis `needsInstall=True`: kjør `npm --prefix stotteverktoyene install`. Dette løser også feil som "Failed to resolve import" som vi har sett før.

**c) Datafiler for Produkt-og-råd:**
```powershell
$dataFiles = @(
    "stotteverktoyene/public/data/pimProducts.json",
    "stotteverktoyene/public/data/pharmacistAdviceData.json"
)
$missing = $dataFiles | Where-Object { -not (Test-Path $_) }
if ($missing) { Write-Output "missingData=$($missing -join ',')" }
```
Hvis noen mangler: kjør `npm --prefix stotteverktoyene run pim:sync` og/eller `npm --prefix stotteverktoyene run raad:sync` for å generere dem. Disse er gitignored men whitelistet i `.gitignore` (linje 45–46) — de skal eksistere lokalt, ikke i git. Hvis sync-scriptene feiler (typisk fordi de trenger Excel/CSV-kildefiler som ikke ligger i klonen), rapporter til brukeren og fortsett uten — appen kjører fortsatt, men Produkt-og-råd-/Interaksjon-sidene vil ikke laste data.

**d) Flagget for å hoppe over innlogging:**
```powershell
$envFile = "stotteverktoyene/.env.local"
if (-not ((Test-Path $envFile) -and (Select-String -Path $envFile -Pattern '^\s*VITE_SKIP_LOGIN\s*=\s*(true|false)\s*$' -Quiet))) {
    Add-Content -Path $envFile -Value "`nVITE_SKIP_LOGIN=true" -Encoding utf8
}
```
Står det `VITE_SKIP_LOGIN=false`, har brukeren slått innloggingen på med vilje. La linjen stå.

### 2. Frigjør port 5173

Sjekk om noen lytter på 5173. Hvis det er en gammel `node`-prosess (typisk en glemt Vite-instans), drep den. Hvis det er noe annet — stopp og spør brukeren før du dreper.

```powershell
$conn = Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue
if ($conn) {
    $proc = Get-Process -Id $conn.OwningProcess -ErrorAction SilentlyContinue
    if ($proc -and $proc.ProcessName -eq 'node') {
        Stop-Process -Id $conn.OwningProcess -Force
        Write-Output "Killed stale node on 5173 (PID $($conn.OwningProcess))"
    } else {
        Write-Output "Port 5173 occupied by $($proc.ProcessName) (PID $($conn.OwningProcess)) — STOP and ask user"
    }
}
```

### 3. Start Vite på port 5173

Bruk `preview_start` med den navngitte konfigurasjonen `"Stotteverktoyene Dev"` fra [.claude/launch.json](../../launch.json). Den er allerede satt opp med `port: 5173` og `autoPort: false`, så den feiler synlig hvis porten ikke er ledig (i stedet for å falle til 5174):

```
preview_start({ name: "Stotteverktoyene Dev" })
```

Hvis du får en feil om at porten er opptatt: gå tilbake til steg 2.

### 4. Vent på serveren

Bruk `preview_logs` (eller `read_page`) til Vite rapporterer "ready" og appen mounter. Vanligvis tar det 1–2 sekunder. Hvis du fortsatt ser "Failed to resolve import" på en pakke etter forhåndssjekkene — kjør `npm --prefix stotteverktoyene install` på nytt og restart serveren med `preview_stop` + `preview_start`.

### 5. Bekreft og rapporter

Åpne http://localhost:5173/ og sjekk med `read_page` at hovedmenyen vises (sidebar med "OMEQ-beregning", "Standardtekster" osv.). Står fanen allerede på `/login`, naviger til `/` på nytt.

Gi brukeren én kort linje med URL-en og om appen åpnet uten innlogging.

Ikke ta skjermbilde med mindre brukeren ba om det.

## Feilmodi

- **`.env` mangler:** Stopp. Bruker må skaffe `stotteverktoyene/.env` (Firebase-config).
- **Port 5173 opptatt av ikke-node-prosess:** Stopp, spør brukeren før du dreper.
- **Pakke ikke funnet (`Failed to resolve import`):** Kjør `npm --prefix stotteverktoyene install`, restart server.
- **Datafiler mangler og sync-script feiler:** Rapporter, fortsett — appen kjører, men noen sider mangler data.
- **Havner på `/login`:** Sjekk at `.env.local` har `VITE_SKIP_LOGIN=true` og at `RequireAuth.tsx` på denne branchen leser flagget. Restart serveren. Hjelper ikke det, rapporter og la brukeren logge inn selv.
- **Siden er blank:** Sjekk `read_console_messages` for runtime errors og rapporter.
