# The big 5.0

Uitnodiging en aanmeldformulier voor Tomas z'n 50e (zondag 27 december).

Een kleine Node-server zonder dependencies:

- serveert de pagina uit `public/`
- `POST /api/aanmelding` mailt elke aanmelding via [Resend](https://resend.com)
- elke aanmelding staat ook in de Railway-logs (regel `AANMELDING …`) als reservekopie

## Lokaal draaien

```bash
RESEND_API_KEY=re_xxx npm start
```

Open daarna http://localhost:3000.

## Op Railway zetten

1. **Resend:** maak een gratis account op resend.com **met camilesmeets@gmail.com**.
   Zonder eigen domein mag Resend alleen mailen naar het adres van je eigen account.
   Maak daar een API-key aan (API Keys → Create API Key).
2. **Railway:** New Project → Deploy from GitHub repo → kies deze repo.
3. **Variables:** zet bij de service in Railway:
   - `RESEND_API_KEY`: de key uit stap 1
   - `MAIL_TO` (optioneel): ontvanger, standaard camilesmeets@gmail.com
4. **Domein:** Settings → Networking → Generate Domain. Die link deel je met de gasten.

Railway herkent het Node-project zelf en start het met `npm start`.

## Instellingen

| Variabele        | Standaard                                 |
| ---------------- | ----------------------------------------- |
| `RESEND_API_KEY` | (verplicht)                               |
| `MAIL_TO`        | `camilesmeets@gmail.com`                      |
| `MAIL_FROM`      | `The big 5.0 <onboarding@resend.dev>`     |
| `PORT`           | wordt door Railway gezet                  |
