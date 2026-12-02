# Livedrop — UX a flow mapa

Tři produkty, tři uživatelé: **veřejný web** (kupující na mobilu), **pořadatelský portál** (pořadatel a tým na notebooku i mobilu), **check-in scanner** (dveřník u vstupu, tma, fronta). Vzhled řeší `docs/DESIGN.md`, tento dokument strukturu a chování. Promotérský portál a platform admin mimo tento dokument.

## Principy
1. Nákup do 60 s na mobilu: od detailu akce k zaplacení max. 2 obrazovky, bez registrace, Apple Pay / Google Pay první.
2. Jedna hlavní akce na obrazovku (storefront: fialové CTA (accent) na tmavé liště; admin: jedno primární tlačítko vpravo nahoře).
3. Stav vždy viditelný: zbývající čas rezervace, „Živě · aktualizováno HH:MM", online/offline + počet skenů ve frontě.
4. Chyba = věta + jeden další krok, česky, bez kódů.
5. Poctivý prodej: žádné falešné odpočty ani falešná vzácnost.

## Role
| Role | Zařízení | Potřeba | Přístup |
|---|---|---|---|
| Kupující | mobil, často in-app prohlížeč Instagramu | rychle koupit, mít lístek po ruce | bez účtu, e-mail; volitelně zákaznický účet (e-mail + heslo) |
| Owner | notebook i mobil | prodeje, úprava akce, peníze | heslo / magic link |
| Staff | notebook | akce, objednávky, reporty | bez refundů a nastavení |
| Door | vlastní mobil | sken, poznat problém | jen `/scan` |

Storefront musí fungovat v in-app prohlížeči IG (žádné popupy pro platbu). Admin responzivní, ne mobile-first (na mobilu přehled, objednávky, hledání zákazníka). Scanner mobile-only, tmavý, výsledek čitelný na délku paže.

## Veřejný web
| Cesta | Obrazovka | Obsah | Fáze |
|---|---|---|---|
| `/` | Katalog akcí | mřížka plakátů 4:5, filtr město / datum, řazení podle data, 1 zvýrazněná akce | 2 |
| `/{org}` | Profil pořadatele | logo, popis, nadcházející a proběhlé akce | 2 |
| `/{org}/{akce}` | Detail akce | plakát, hlavička, fakta, line-up, popis, výběr vstupenek, kód, Dobré vědět, sticky nákupní lišta | 2 |
| `/checkout/{rezervace}` | Pokladna | odpočet 10 min, e-mail, jména, 18+, souhlasy, Payment Element | 2 |
| `/objednavka/{id}` | Potvrzení a vstupenky | stav platby, QR, Wallet, PDF, doklad, převod, nabídka účtu; přístup podepsaným odkazem | 2–3 |
| `/ucet` | Účet zákazníka | jméno, e-mail, vstupenky (prázdný stav „Vstupenky budou tady"), odhlášení, smazání účtu (potvrzení napsáním e-mailu); bez session → `/ucet/prihlaseni` | ACC (vstupenky 3) |
| `/ucet/prihlaseni` | Přihlášení zákazníka | e-mail + heslo, odkazy Zapomenuté heslo a „Ještě nemáš účet? Zaregistruj se"; chyba vždy obecná | ACC |
| `/ucet/registrace` | Registrace | jméno, e-mail, souhlas s VOP a zásadami (bez hesla, bez marketingového souhlasu) → „Zkontroluj e-mail" | ACC |
| `/ucet/zapomenute-heslo` | Obnova hesla | e-mail → vždy „Zkontroluj e-mail" | ACC |
| `/ucet/potvrzeni` | Potvrzení odkazu z e-mailu | mezikrok s tlačítkem (POST na `/ucet/potvrzeni/verify`), obecné upozornění + varování, je-li přihlášen jiný účet; registrace → `/ucet/nove-heslo?prvni=1` („vytvoř si heslo"), obnova → `/ucet/nove-heslo` | ACC |
| `/ucet/nove-heslo` | Vytvoření / nové heslo | po potvrzení registrace (vytvoření hesla) nebo po odkazu pro obnovu; jen přihlášený zákazník; ostatní session se odhlásí | ACC |
| `/moje-vstupenky` | — | přesměrování na `/ucet` | ACC |
| `/vstupenka/prevzit/{token}` | Převzetí převodu | nový držitel potvrdí jméno, dostane QR | 3 |
| `/obchodni-podminky`, `/ochrana-udaju`, `/cookies`, `/kontakt` | Právní | text z `docs/legal/` s verzí | 2 |

Hlavička: logo, pilulka „Přihlásit" (nepřihlášený) / „Účet" (přihlášený) → `/ucet`. Patička: přihlášení zákazníka, právní stránky, kontakt, sloupec Pořadatel („Pro pořadatele", „Přihlášení pořadatele" → `/login`).

## Pořadatelský portál
| Cesta | Obrazovka | Obsah | Fáze |
|---|---|---|---|
| `/admin/{org}` | Přehled | KPI dnes / 7 dní, nejbližší akce s kapacitou, feed objednávek, upozornění | 2 |
| `/admin/{org}/events` | Události | Aktivní / Proběhlé / Koncepty, plakát, datum, prodáno z kapacity, obrat, stav | 1 |
| `/admin/{org}/events/new` | Průvodce akcí | Základ → Vstupenky → Nastavení → Kontrola, průběžně koncept | 1 |
| `/admin/{org}/events/{id}` | Detail akce | Přehled, Údaje, Vstupenky, Objednávky, Statistiky, Promotéři, Check-in, Historie | 1–6 |
| `/admin/{org}/orders` | Objednávky | hledání e-mail / jméno / číslo, detail v postranním panelu | 2 |
| `/admin/{org}/customers` | Zákazníci | adresář, souhlas, export | 6 |
| `/admin/{org}/stats` | Statistiky, Porovnání | tabulka akcí, porovnání 2–4 akcí podle dnů do akce | 6 |
| `/admin/{org}/marketing` | Marketing | Pixel / CAPI, UTM odkazy, QR, opuštěné košíky | 5 |
| `/admin/{org}/settlements` | Vyúčtování | průběžné a finální, provizní faktury, výplaty, export | 6 |
| `/admin/{org}/settings` | Nastavení | organizace, branding, tým, Stripe, smlouvy | 0–1 |

Desktop: levé menu. Mobil: spodní lišta (Přehled, Události, Objednávky, Scanner, Více). Globální hledání akce / objednávky / zákazníka. Scanner dostupný i ownerovi a staffu.

## Scanner
| Cesta | Obrazovka | Obsah | Fáze |
|---|---|---|---|
| `/scan` | Výběr akce | přiřazené akce (dnes nahoře), stav stažení, Stáhnout pro offline; jedna akce = rovnou sken | 4 |
| `/scan/{akce}` | Skenování | kamera na celou plochu; nahoře akce, online/offline, fronta; dole odbaveno / prodáno, Hledat, Světlo; výsledek přes celou obrazovku 1,5 s | 4 |
| `/scan/{akce}/hledat` | Ruční hledání | jméno, e-mail, kód; tlačítko Odbavit | 4 |
| `/scan/{akce}/historie` | Moje skeny | posledních 50, stav sync, vrácení omylu (jen owner) | 4 |

Instalovatelná PWA, Wake Lock, tmavé pozadí.

## Flow: nákup
1. Vstup (IG, odkaz promotéra, katalog; UTM a kód se uloží) → Detail akce → výběr vstupenek v nákupní liště.
2. Pokračovat → atomická rezervace. Vyprodáno → kategorie zhasne, ostatní zůstanou, zpět na výběr.
3. Pokladna `/checkout/{rezervace}`, rezervace 10 min. Vypršení → kapacita se uvolní, zpět na výběr s větou.
4. Platba (Apple Pay, Google Pay, karta). Zamítnuta → rezervace drží, „zkus jinou kartu", zpět na platbu.
5. Úspěch → `/objednavka/{id}` + e-mail do 1 min.
6. E-mail zadán a nezaplaceno → po 1 h e-mail s odkazem zpět na stejnou pokladnu.

## Flow: po nákupu
- Doručení: `/objednavka/{id}` („Máš to!", QR pod sebou, Wallet, PDF, doklad) + e-mail s PDF a dokladem; pod vstupenkami jedna nenásilná nabídka účtu; den před akcí transakční připomínka s QR a časem dveří.
- Ztracená vstupenka: „Účet" → přihlášení e-mailem a heslem (nebo obnova hesla) → všechny objednávky na ověřený e-mail (fáze 3); neznámý e-mail → kontakt na pořadatele.

## Flow: zákaznický účet
1. Registrace `/ucet/registrace` → vždy obrazovka „Zkontroluj e-mail" (neprozradí, zda účet existuje). Nový nebo nepotvrzený e-mail dostane potvrzovací odkaz, potvrzený existující e-mail (zákazník i člen týmu) e-mail „Účet už existuje → přihlásit / obnovit heslo".
2. Odkaz z e-mailu → `/ucet/potvrzeni` (tlačítko „Potvrdit") → `/ucet/nove-heslo?prvni=1` „vytvoř si heslo" → `/ucet`. Do té doby má účet náhodné heslo, které nikdo nezná.
3. Přihlášení `/ucet/prihlaseni`; nesprávné údaje i nepotvrzený e-mail = jedna obecná věta.
4. Zapomenuté heslo → vždy „Zkontroluj e-mail" → odkaz → `/ucet/potvrzeni` → `/ucet/nove-heslo` → `/ucet`.
5. Smazání účtu v `/ucet`: zákazníkovi se smaže přihlašovací účet; člen týmu jen odpojí zákaznický profil, týmový účet zůstane.
- Převod (jen když akce povolí, do uzávěrky): Převést → jméno + e-mail → varování „Tvůj QR přestane platit" → nový držitel přes `/vstupenka/prevzit/{token}` → původní vidí „Převedeno na Jan N., datum"; po uzávěrce tlačítko šedé s větou do kdy.
- Refund self-service není ve v1: „Napiš pořadateli" + pravidla z VOP; zrušená akce = e-mail všem + banner se stavem refundu.

## Flow: pořadatel
- Jednou: pozvánka → heslo → Přehled s checklistem (Fakturační údaje, Napojit Stripe, Logo, První akce). Bez Stripe jde akce uložit, ne zveřejnit.
- Průvodce: (1) Základ: název, časy, místo, plakát 4:5 s ořezem, popis, line-up; (2) Vstupenky: kategorie (DPH 12 % předvyplněno) a vlny (cena, od–do nebo do X ks), souhrn kapacity a max. tržby; (3) Nastavení: jména, 18+, převody + uzávěrka, max. ks, promo kódy; (4) Kontrola: náhled mobil i desktop, seznam chyb s odkazy, Uložit koncept / Zveřejnit / Naplánovat. Po zveřejnění: odkaz, Kopírovat, QR, UTM odkaz.
- Během prodeje: živý přehled; „nemám lístek" → hledání e-mailu → Znovu poslat (1 klik); změna ceny/kapacity nemění prodané, kapacita pod prodané se odmítne s větou; refund jen owner (celá objednávka / vybrané vstupenky, potvrzení s částkou a dopadem na provizi).
- Po akci: přesun do Proběhlé, odbaveno vs. prodáno, vyúčtování s fakturou a datem výplaty, export CSV + ZIP jedním tlačítkem.

## Flow: check-in
Dveřník čte barvu, ne text.
1. Sken QR → ověření podpisu. Neplatný podpis → ČERVENÁ.
2. Stav vstupenky (online server, offline místní seznam). Ruční hledání vede do stejného kroku.
3. Výsledek přes celou obrazovku: ZELENÁ vstup (vibrace, zvuk) · ORANŽOVÁ už uvnitř (čas a zařízení 1. skenu, např. „odbaveno 21:43, Vstup B") · ČERVENÁ zrušená / převedená / cizí.
4. Offline: horní lišta oranžová s počtem čekajících skenů, po připojení se odešlou, konflikty dvou zařízení vidí owner v detailu akce → Check-in.
5. Bez staženého seznamu scanner varuje, že offline pozná jen podpis, ne duplicitu.
