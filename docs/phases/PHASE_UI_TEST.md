# Fáze UI: testovací scénář pro člověka (Vercel preview)

Pro: Luigi. Čas: asi 40 minut. Technické znalosti nejsou potřeba. Každý krok má „Udělej" a „Očekávané". Když se výsledek liší, zapiš číslo kroku, co jsi viděl, a pošli screenshot.

Potřebuješ: prohlížeč s DevTools (F12), mobil nebo v DevTools režim zařízení (ikona telefonu), přístup do schránek účtů owner, staff, door a platform admin. Adresa preview = PREVIEW: `________________`.

## 1. Storefront (veřejný web)

- [ ] Otevři `PREVIEW/`. Očekávané: hlavička s logem a odkazem „Moje vstupenky"; prázdný stav „Brzy tu budou akce." s odkazem „Pro pořadatele".
- [ ] Klikni na každý odkaz v patičce: Obchodní podmínky, Ochrana osobních údajů, Cookies, Kontakt, Pro pořadatele. Očekávané: žádný nevede na 404.
- [ ] `PREVIEW/moje-vstupenky`. Očekávané: stránka s textem „Brzy".
- [ ] `PREVIEW/kontakt`. Očekávané: „Bude doplněno" (kontakt provozovatele je zatím placeholder).
- [ ] `PREVIEW/obchodni-podminky` a `/ochrana-udaju`. Očekávané: viditelná verze a štítek „Návrh".
- [ ] `PREVIEW/cookies`. Očekávané: text pro návštěvníky, žádná poznámka „pro vývoj".
- [ ] Fonty: F12 → Network, obnov stránku (Ctrl+R), do filtru napiš `fonts.googleapis`. Očekávané: žádný požadavek. Celé písmo je Inter (nadpisy tučné, logo „livedrop" s fialovou tečkou).

## 2. Přihlášení

- [ ] `PREVIEW/login`. Očekávané: jen pole e-mail a tlačítko pro odeslání odkazu; pole pro heslo není vidět.
- [ ] Klikni „Přihlásit heslem". Očekávané: objeví se pole pro heslo; jde se vrátit k odkazu.
- [ ] Zadej e-mail existujícího uživatele, odešli odkaz. Očekávané: obrazovka „Zkontroluj e-mail" s tvojí adresou; „Poslat znovu" je neaktivní a aktivní se až po 60 s.
- [ ] Otevři `PREVIEW/login?error=expired`, `?error=callback`, `?error=no_account`. Očekávané: u každého jiná srozumitelná hláška. `?error=xyz` ukáže obecnou hlášku.
- [ ] Použij odkaz z e-mailu podruhé (nebo starý). Očekávané: „Odkaz vypršel", nabídka poslat nový.
- [ ] Přihlas se heslem účtem, který existuje jen jako přihlašovací účet bez řádku v tabulce `users` (např. zákazník). Očekávané: hláška „Tenhle e-mail nemá přístup do administrace", nejsi přihlášen/a. (Uživatel s řádkem v `users`, ale bez členství v organizaci, se přihlásí a na `/admin` uvidí hlášku „Nemáte přístup k žádné organizaci".)
- [ ] Otevři odkaz z e-mailu v jiném prohlížeči než tam, kde jsi o něj žádal/a (nebo v prohlížeči uvnitř Instagramu). Očekávané: přesměrování na `/login?error=expired` s hláškou „Odkaz vypršel nebo už byl použit".
- [ ] Po každém úspěšném přihlášení (odkaz i heslo) Očekávané: nikdy nezůstaneš na `/`; skončíš v adminu nebo na `/scan` podle role.

## 3. Admin: owner (desktop šířka 1440 a mobil 390)

- [ ] Desktop: levé menu má 10 položek: Přehled, Události, Objednávky, Statistiky, Scanner, Promotéři, Marketing, Zákazníci, Vyúčtování, Nastavení. Aktivní položka je zvýrazněná.
- [ ] Klikni na každou položku. Očekávané: placeholder „Přijde ve fázi X", nikdy 404.
- [ ] Nahoře dropdown organizace: otevři, přepni organizaci. Očekávané: změní se název v nadpisu a adrese.
- [ ] Vpravo nahoře e-mail uživatele a „Odhlásit". Klikni Odhlásit. Očekávané: návrat na přihlášení.
- [ ] Nastavení → Organizace a Členové. Očekávané: obě stránky fungují.
- [ ] Otevři ručně `PREVIEW/admin/<org>/members`. Očekávané: přesměruje na novou adresu Členů.
- [ ] Mobil: dole lišta s 5 položkami (Přehled, Události, Objednávky, Scanner, Více). Klepni na „Více". Očekávané: panel se zbylými sekcemi (Statistiky, Promotéři, Marketing, Zákazníci, Vyúčtování, Nastavení), jde zavřít křížkem.

## 4. Admin: staff

- [ ] Přihlas se jako staff. Očekávané: v menu není Nastavení.
- [ ] Otevři `PREVIEW/admin/<org>/settings`. Očekávané: 403.

## 5. Door

- [ ] Jako door otevři `PREVIEW/admin/<org>`. Očekávané: 403.
- [ ] Otevři `PREVIEW/scan`. Očekávané: funguje.

## 6. Platform admin

- [ ] Přihlas se. Očekávané: stejný vzhled shellu, menu má Organizace a Uživatelé; obě stránky se otevřou.

## 7. Scanner (/scan)

- [ ] Očekávané: tmavé pozadí, vpravo nahoře „Online" se zelenou tečkou.
- [ ] F12 → Network → přepni „No throttling" na „Offline". Očekávané: stav se změní na offline. Přepni zpět, vrátí se Online.

## 8. Vývojářský náhled

- [ ] `PREVIEW/_dev/ui`. Očekávané: přehled komponent, sekce „Zkontroluj e-mail".
- [ ] `https://livedrop.cz/_dev/ui`. Očekávané: 404.

## 9. Pro vývojáře (lokálně)

- [ ] `E2E=1 pnpm e2e` s testovacím Supabase: invite-flow projde, včetně kliknutí na „Přihlásit heslem".
- [ ] UI e2e bez databáze (stačí běžící `next dev`): `E2E=1 E2E_PORT=3100 pnpm exec playwright test e2e/ui-foundation.spec.ts` (15 testů; test přihlášeného ownera se bez testovacího Supabase přeskočí).
- [ ] Screenshoty: `E2E=1 SCREENSHOTS=1 pnpm exec playwright test e2e/screenshots.spec.ts` (výstup v `docs/phases/ui-screens/`).

## Co zkusit rozbít

- Zúžit okno na 320 px: nesmí přetékat text ani se překrývat prvky (hlavička adminu na mobilu: přepínač organizace vs. e-mail).
- Přibližit stránku na 200 %.
- Procházet formulář jen klávesnicí (Tab, Enter): viditelný focus.
- Vložit do e-mailu nesmysl (`abc`): srozumitelná chyba.

## Známá omezení

- Screenshoty adminu a scanneru jsou z `/_dev` náhledů s mock daty, ne z reálného přihlášení.
- Kontakt provozovatele je placeholder („Bude doplněno").
- Právní texty obsahují doménu `tickets.3lwave.cz`; opraví právník.
- Rate limit odesílání magic linku přijde až ve fázi 7.
